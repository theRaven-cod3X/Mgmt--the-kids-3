"""Offline checks with synthetic files only."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import runpy
import unittest
from unittest.mock import patch
from zipfile import ZipFile

lib = runpy.run_path(str(Path(__file__).with_name("library.py")))
PDF = b"%PDF-1.6\nsynthetic test document"
SHA = lib["digest"](PDF)


class LibraryChecks(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.stage = self.root / "private"
        self.archive = self.root / "books-1-EN.zip"
        self.bucket = "demo-library.example"
        self.project = "demo-library"
        self.rules = [{"content": lib["RULES"]}]
        self.iam = {"publicAccessPrevention": "enforced", "uniformBucketLevelAccess": {"enabled": True}}
        self.info = {"name": self.bucket, "projectNumber": "123", "location": "EU", "iamConfiguration": self.iam}
        self.objects = {}

    def request(self, url, body=None, mime=None, raw=False):
        if url.startswith("https://firebase.googleapis.com/"):
            return {"projectId": self.project, "projectNumber": "123"}
        if url.endswith("/b/" + self.bucket):
            return self.info
        if url.endswith("releases/firebase.storage/" + self.bucket):
            return {"rulesetName": "projects/demo-library/rulesets/test"}
        if url.endswith("/rulesets/test"):
            return {"source": {"files": self.rules}}
        if body is not None:
            self.assertIn("ifGenerationMatch=0&name=", url)
            self.assertIn(mime, ["application/pdf", "application/json"])
            self.objects.setdefault(url.split("name=")[1], body)
            return
        if raw:
            self.assertTrue(url.endswith("?alt=media&generation=7"))
            return self.objects[url.split("/o/")[1].split("?")[0]]
        return {"generation": "7"}

    def remote(self):
        return lib["Library"](self.project, self.bucket, self.request)

    def test_wrong_project_region_and_permissions_stop_before_any_upload(self):
        for key, value in [("projectNumber", "321"), ("location", "US"), ("location", "EUROPE-WEST2"),
                           ("iamConfiguration", {**self.iam, "publicAccessPrevention": "inherited"}),
                           ("iamConfiguration", {**self.iam, "uniformBucketLevelAccess": {"enabled": False}})]:
            with patch.dict(self.info, {key: value}), self.assertRaises(ValueError):
                self.remote()
        self.rules.append({"content": "unexpected"})
        with self.assertRaises(ValueError):
            self.remote()
        self.assertFalse(self.objects)

    def test_private_stage_deduplicates_and_readback_detects_conflicts(self):
        with ZipFile(self.archive, "w") as archive:
            archive.writestr("1-EN/PRIVATE-test/draft.pdf", PDF)
            archive.writestr("1-EN/PRIVATE-test/copy.pdf", PDF)
        lib["prepare"](self.stage, [self.archive])
        self.assertEqual(len(list(self.stage.glob("*.pdf"))), 1)
        lib["upload"](self.stage, self.remote())
        self.assertEqual(len(self.objects), 2)
        self.assertFalse(any("draft" in name for name in self.objects))
        self.objects[next(iter(self.objects))] = b"wrong bytes"
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            lib["upload"](self.stage, self.remote())

    def test_traversal_mislabeled_files_and_checkout_output_fail_closed(self):
        for path, data in [("../other.pdf", PDF), ("1-EN/Pip/test.pdf", b"not a PDF")]:
            with ZipFile(self.archive, "w") as archive:
                archive.writestr(path, data)
            with self.assertRaises(ValueError):
                lib["prepare"](self.stage, [self.archive])
            self.assertFalse(self.stage.exists())
        with self.assertRaisesRegex(ValueError, "outside"):
            lib["outside"](lib["REPO"] / "playground")

    def test_only_approved_bytes_can_enter_a_fresh_cache(self):
        output = self.root / "books"
        with patch.dict(lib["PUBLISHED"], {"test.pdf": SHA}, clear=True):
            with self.assertRaisesRegex(ValueError, "unapproved"):
                lib["cache"](output, lambda sha: b"bad")
            self.assertFalse(output.exists())
            lib["cache"](output, lambda sha: PDF)
            self.assertEqual((output / "test.pdf").read_bytes(), PDF)
            with self.assertRaisesRegex(ValueError, "fresh"):
                lib["cache"](output, lambda sha: PDF)

    def test_changed_input_not_uploaded(self):
        self.stage.mkdir()
        (self.stage / "library-inventory.json").write_text(json.dumps({"sources": {"test": SHA}, "downloads": {}}))
        (self.stage / (SHA + ".pdf")).write_bytes(PDF + b"bad")
        with self.assertRaisesRegex(ValueError, "changed"):
            lib["upload"](self.stage, self.remote())
        self.assertFalse(self.objects)


if __name__ == "__main__":
    unittest.main()
