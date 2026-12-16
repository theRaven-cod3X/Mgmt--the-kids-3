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
        self.project = "demo-library"
        self.bucket = "demo-library-pip-library-eu"
        self.rules = [{"content": lib["RULES"]}]
        self.iam = {"publicAccessPrevention": "enforced", "uniformBucketLevelAccess": {"enabled": True}}
        self.info = {**lib["bucket_plan"](self.project), "projectNumber": "123", "locationType": "region"}
        self.link = {"name": f"projects/123/buckets/{self.bucket}"}
        self.items = {}
        self.objects = {}

    def request(self, url, body=None, mime=None, raw=False):
        if url.startswith("https://firebase.googleapis.com/"):
            return {"projectId": self.project, "projectNumber": "123"}
        if url == f"https://firebasestorage.googleapis.com/v1beta/projects/{self.project}/buckets/{self.bucket}":
            return self.link
        if url.endswith("/o?maxResults=1"):
            return self.items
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
                           ("customPlacementConfig", {"dataLocations": ["EUROPE-WEST2"]}),
                           ("locationType", "dual-region"), ("labels", {"purpose": "other"}),
                           ("softDeletePolicy", {"retentionDurationSeconds": "0"}),
                           ("iamConfiguration", {**self.iam, "publicAccessPrevention": "inherited"}),
                           ("iamConfiguration", {**self.iam, "uniformBucketLevelAccess": {"enabled": False}})]:
            with patch.dict(self.info, {key: value}), self.assertRaises(ValueError):
                self.remote()
        self.rules.append({"content": "unexpected"})
        with self.assertRaises(ValueError):
            self.remote()
        self.assertFalse(self.objects)

    def test_create_inserts_one_empty_bucket_and_links_only_on_success(self):
        writes = []
        def create(url, body=None, mime=None):
            if body is None:
                return self.request(url)
            writes.append(url)
            self.assertEqual(mime, "application/json")
            if len(writes) == 1:
                self.assertEqual(url, "https://storage.googleapis.com/storage/v1/b?project=" + self.project)
                plan = json.loads(body)
                self.assertEqual(plan["name"], self.bucket)
                self.assertEqual(plan["location"], "EUROPE-WEST1")
                self.assertEqual(plan["iamConfiguration"], self.iam)
                self.assertEqual(plan["storageClass"], "STANDARD")
                self.assertEqual(plan["softDeletePolicy"]["retentionDurationSeconds"], "604800")
                return self.info
            self.assertEqual(url, f"https://firebasestorage.googleapis.com/v1beta/projects/{self.project}/buckets/{self.bucket}:addFirebase")
            return self.link
        lib["verify_bucket"](self.project, self.bucket, create, create=True)
        self.assertEqual(len(writes), 2)
        with self.assertRaises(ValueError):
            lib["verify_bucket"](self.project, "unrelated", create, create=True)
        self.assertEqual(len(writes), 2)
        def conflict(url, body=None, mime=None):
            if body is None:
                return self.request(url)
            self.assertNotIn("addFirebase", url)
            raise ValueError("conflict")
        with self.assertRaisesRegex(ValueError, "conflict"):
            lib["verify_bucket"](self.project, self.bucket, conflict, create=True)

    def test_initial_deploy_requires_a_single_linked_empty_bucket(self):
        def target(buckets):
            config = {"targets": {self.project: {"storage": {"library": buckets}}}}
            (self.root / ".firebaserc").write_text(json.dumps(config))
            lib["verify_target"](self.project, self.bucket, self.request, self.root)
        for group in ([], ["other"], [self.bucket, "other"]):
            with self.assertRaises(ValueError):
                target(group)
        target([self.bucket])
        with patch.dict(self.link, {"name": "projects/123/buckets/other"}), self.assertRaises(ValueError):
            self.remote()
        self.items = {"items": [{"name": "existing"}]}
        with self.assertRaises(ValueError):
            target([self.bucket])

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
