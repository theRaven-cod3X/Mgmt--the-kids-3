"""Synthetic, offline checks. Run with python3 -I tools/library/test_editions.py."""
from contextlib import redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
import runpy
import stat
import subprocess
import sys
from tempfile import gettempdir, TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

TOOL = Path(__file__).with_name("editions.py")
editions = runpy.run_path(str(TOOL))
library = editions["library"]
digest = library["digest"]
stage = editions["stage"]
PIP = editions["PIP"]
PDF = b"%PDF-1.6\nsynthetic document"
BOOKS = {"maya": ("1-EN/PRIVATE-fixture/one.pdf", PDF + b"1"),
         "maya-2": ("1-EN/Pip/two.pdf", PDF + b"2"),
         "tayo": ("1-EN/PRIVATE-fixture/three.pdf", PDF + b"3")}
READERS = {key: (f"1-EN/PRIVATE-READERS/{key}.pdf", data + b" reader") for key, (_, data) in BOOKS.items()}


class EditionChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Some development machines have a checkout in the default temp root.
        try:
            cls.scratch = library["outside"](Path(gettempdir()))
        except ValueError:
            cls.scratch = library["outside"](Path("/var/tmp"))

    def setUp(self):
        private = TemporaryDirectory(dir=self.scratch)
        self.addCleanup(private.cleanup)
        self.root = Path(private.name).resolve()
        self.source = self.root / "stage"
        self.destination = self.root / "fresh"
        self.approvals = self.root / "approvals.json"
        published = patch.dict(library["PUBLISHED"], {PIP: digest(PDF)}, clear=True)
        published.start()
        self.addCleanup(published.stop)
        existing = self.root / "existing"
        existing.mkdir()
        (existing / PIP).write_bytes(PDF)
        archive = self.root / "books-1-EN.zip"
        with ZipFile(archive, "w") as z:
            for name, data in (*BOOKS.values(), *READERS.values()):
                z.writestr(name, data)
        with redirect_stdout(StringIO()):
            library["prepare"](self.source, [archive], existing)
        self.inventory = self.source / "library-inventory.json"
        self.index = json.loads(self.inventory.read_text())
        self.pip = self.source / (digest(PDF) + ".pdf")

    def approve(self, *keys, quiz=()):
        records = {}
        for key in keys:
            name, data = READERS[key] if key in quiz else BOOKS[key]
            records[key] = {"source": name, "sha256": digest(data)}
            if key in quiz:
                records[key]["quizRelease"] = True
        self.approvals.write_text(json.dumps({"version": 1, "approved": records}))
        self.approvals.chmod(0o600)
        return records

    def reject(self, *keys, quiz=()):
        with self.assertRaises((editions["Stopped"], ValueError, OSError)):
            stage(self.source, self.destination, keys, self.approvals if keys else None, quiz)
        self.assertFalse(self.destination.exists())

    def verify(self, *keys, quiz=()):
        expected = {"pip-christmas.pdf", "book-editions.json"} | {key + ".pdf" for key in keys}
        self.assertEqual({p.name for p in self.destination.iterdir()}, expected)
        self.assertEqual(stat.S_IMODE(self.destination.stat().st_mode), 0o700)
        for path in self.destination.iterdir():
            self.assertTrue(stat.S_ISREG(path.lstat().st_mode))
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        self.assertEqual((self.destination / "pip-christmas.pdf").read_bytes(), PDF)
        manifest = {"version": 1, "approved": {}}
        for key in keys:
            data = READERS[key][1] if key in quiz else BOOKS[key][1]
            self.assertEqual((self.destination / (key + ".pdf")).read_bytes(), data)
            manifest["approved"][key] = digest(data)
        if quiz:
            manifest["quiz"] = sorted(quiz)
        self.assertEqual((self.destination / "book-editions.json").read_text(), json.dumps(manifest, separators=(",", ":")))

    def test_pip_only_by_default_ignores_unselected_objects(self):
        self.approve("maya")
        (self.source / (digest(BOOKS["maya"][1]) + ".pdf")).unlink()
        stage(self.source, self.destination)
        self.verify()

    def test_exact_owner_approval_per_private_edition(self):
        self.approve(*BOOKS)
        stage(self.source, self.destination, list(BOOKS), self.approvals)
        self.verify(*BOOKS)

    def test_operator_arguments_select_only_the_requested_subset(self):
        self.approve("tayo", "maya")
        args = [str(TOOL), str(self.source), str(self.destination), "--include", "maya",
                "--include", "tayo", "--approvals", str(self.approvals)]
        with patch.object(sys, "argv", args), redirect_stdout(StringIO()) as output:
            editions["main"]()
        self.assertEqual(output.getvalue(), "Verified and staged the selected editions offline. Nothing was published.\n")
        self.verify("maya", "tayo")

    def test_quiz_cli_stages_cleared_readers_and_sorted_quiz_list(self):
        keys = ["tayo", "maya-2", "maya"]
        self.approve(*keys, quiz=keys)
        args = [str(TOOL), str(self.source), str(self.destination), "--approvals", str(self.approvals)]
        for key in keys:
            args.extend(["--include", key, "--quiz", key])
        with patch.object(sys, "argv", args), redirect_stdout(StringIO()):
            editions["main"]()
        self.verify(*keys, quiz=keys)

    def test_quiz_staging_does_not_change_other_titles_access(self):
        self.approve(*BOOKS, quiz=["maya-2"])
        stage(self.source, self.destination, list(BOOKS), self.approvals, quiz=["maya-2"])
        self.verify(*BOOKS, quiz=["maya-2"])

    def test_quiz_requires_matching_switch_selection_and_independent_owner_file(self):
        self.reject(quiz=["maya"])
        self.approve("maya", quiz=["maya"])
        for selection in [[], ["maya", "maya"], ["maya-2"], ["maya", "tayo"], ["pip-christmas"], ["other"]]:
            self.reject("maya", quiz=selection)
        with self.assertRaises(editions["Stopped"]):
            stage(self.source, self.destination, ["maya"], quiz=["maya"])
        self.approve("maya")
        self.reject("maya", quiz=["maya"])

    def test_quiz_release_flag_is_literal_true_only_for_explicit_requests(self):
        records = self.approve("maya", quiz=["maya"])
        duplicate = self.approvals.read_text().replace('"quizRelease": true', '"quizRelease": false, "quizRelease": true')
        self.approvals.write_text(duplicate)
        self.reject("maya", quiz=["maya"])
        for value in (False, None, "true", 1, [], {}):
            records["maya"]["quizRelease"] = value
            self.approvals.write_text(json.dumps({"version": 1, "approved": records}))
            self.reject("maya", quiz=["maya"])
            self.reject("maya")
        del records["maya"]["quizRelease"]
        self.approvals.write_text(json.dumps({"version": 1, "approved": records}))
        self.reject("maya", quiz=["maya"])
        # A reserved path alone grants no public access.
        stage(self.source, self.destination, ["maya"], self.approvals)
        self.assertNotIn("quiz", json.loads((self.destination / "book-editions.json").read_text()))

    def test_quiz_refuses_originals_other_titles_and_copied_original_bytes(self):
        records = self.approve("maya", quiz=["maya"])
        for name, data in [BOOKS["maya"], READERS["maya-2"]]:
            records["maya"].update(source=name, sha256=digest(data))
            self.approvals.write_text(json.dumps({"version": 1, "approved": records}))
            self.reject("maya", quiz=["maya"])
        original = digest(BOOKS["maya"][1])
        self.index["sources"][READERS["maya"][0]] = original
        self.inventory.write_text(json.dumps(self.index))
        records["maya"].update(source=READERS["maya"][0], sha256=original)
        self.approvals.write_text(json.dumps({"version": 1, "approved": records}))
        self.reject("maya", quiz=["maya"])

    def test_quiz_checks_reader_bytes_and_removes_partial_output_on_failure(self):
        self.approve("maya", "tayo", quiz=["tayo"])
        (self.source / (digest(READERS["tayo"][1]) + ".pdf")).write_bytes(BOOKS["tayo"][1])
        self.reject("maya", "tayo", quiz=["tayo"])

    def test_canonical_public_digest_required_in_verified_inventory(self):
        self.index["downloads"] = {PIP: digest(PDF + b"different")}
        self.inventory.write_text(json.dumps(self.index))
        self.reject()
        self.index["downloads"] = {}
        self.inventory.write_text(json.dumps(self.index))
        self.reject()
        self.index["sources"]["1-EN/Pip/copy.pdf"] = digest(PDF)
        self.inventory.write_text(json.dumps(self.index))
        stage(self.source, self.destination)
        self.verify()

    def test_wrong_title_or_selection_never_activates_an_edition(self):
        self.approve("maya")
        for keys in [(), ("maya-2",), ("maya", "maya"), ("maya", "tayo"), ("pip-christmas",), ("other",)]:
            with self.assertRaises(editions["Stopped"]):
                stage(self.source, self.destination, keys, self.approvals)
        with self.assertRaises(editions["Stopped"]):
            stage(self.source, self.destination, ["maya"])
        self.assertFalse(self.destination.exists())

    def test_no_fuzzy_paths_reassigned_bytes_or_extra_fields(self):
        original = self.approve("maya")["maya"]
        for change in [{"source": "one.pdf"}, {"source": original["source"].upper()},
                       {"sha256": digest(BOOKS["tayo"][1])}, {"name": "extra"}]:
            self.approvals.write_text(json.dumps({"version": 1, "approved": {"maya": {**original, **change}}}))
            self.reject("maya")
        self.approve("maya")
        self.index["sources"][original["source"]] = digest(BOOKS["tayo"][1])
        self.inventory.write_text(json.dumps(self.index))
        self.reject("maya")

    def test_private_books_must_be_distinct_from_each_other_and_public_bytes(self):
        self.approve("maya")
        with patch.dict(editions["select"].__globals__, {"CATALOGUE_PINS": {digest(BOOKS["maya"][1])}}):
            self.reject("maya")
        for alias in (BOOKS["maya"][1], PDF):
            records = self.approve("maya", "tayo")
            records["tayo"]["sha256"] = digest(alias)
            self.index["sources"][records["tayo"]["source"]] = digest(alias)
            self.inventory.write_text(json.dumps(self.index))
            self.approvals.write_text(json.dumps({"version": 1, "approved": records}))
            self.reject("maya", "tayo")

    def test_reject_duplicate_fields_malformed_documents_and_exposed_approvals(self):
        self.approve("maya")
        original = self.approvals.read_text()
        for contents in ("[]", "{", '{"version":1,' + original[1:], original.replace(": 1,", ": true,")):
            self.approvals.write_text(contents)
            self.reject("maya")
        self.approvals.write_text(original)
        self.approvals.chmod(0o644)
        self.reject("maya")
        self.inventory.write_text('{"sources":{},' + self.inventory.read_text()[1:])
        self.reject()

    def test_changed_pdf_fails_and_partial_output_is_removed(self):
        self.approve("tayo")
        (self.source / (digest(BOOKS["tayo"][1]) + ".pdf")).write_bytes(PDF)
        self.reject("tayo")
        self.pip.write_bytes(PDF + b"wrong")
        self.reject()

    def test_no_linked_inputs_or_approval_inside_source(self):
        self.approve("maya")
        original = self.approvals.rename(self.source / "approval.json")
        self.approvals.symlink_to(original)
        self.reject("maya")
        self.approvals = original
        self.reject("maya")
        index = self.inventory.rename(self.root / "other.json")
        self.inventory.symlink_to(index)
        self.reject()

    def test_reject_wrong_header_large_files_named_pipes_and_links(self):
        for invalid in [b"wrong header", b"%PDF-"]:
            with patch.dict(library["PUBLISHED"], {PIP: digest(invalid)}):
                self.index["downloads"][PIP] = digest(invalid)
                self.inventory.write_text(json.dumps(self.index))
                (self.source / (digest(invalid) + ".pdf")).write_bytes(invalid)
                self.reject()
        self.index["downloads"][PIP] = digest(PDF)
        self.inventory.write_text(json.dumps(self.index))
        with self.pip.open("ab") as stream:
            stream.truncate(32 * 1024 * 1024 + 1)
        self.reject()
        self.pip.unlink()
        os.mkfifo(self.pip)
        self.reject()
        self.pip.unlink()
        self.pip.symlink_to(self.root / "existing" / PIP)
        self.reject()

    def test_no_existing_files_checkout_public_root_or_linked_parent(self):
        self.destination.mkdir()
        marker = self.destination / "pip-christmas.pdf"
        marker.write_bytes(b"untouched")
        with self.assertRaises(FileExistsError):
            stage(self.source, self.destination)
        self.assertEqual(marker.read_bytes(), b"untouched")
        (self.root / "checkout" / ".git").mkdir(parents=True)
        (self.root / "published").mkdir()
        (self.root / "link").symlink_to(self.root)
        for parent in ["checkout", "published", "link", "stage"]:
            self.destination = self.root / parent / "new"
            self.reject()
        with patch.dict(os.environ, {"PIP_DOWNLOADS": str(self.root / "existing")}):
            self.destination = self.root / "existing" / "new"
            self.reject()

    def test_failure_messages_never_echo_inputs(self):
        for args in ([self.source, self.destination], ["--include", digest(PDF)]):
            run = subprocess.run([sys.executable, "-I", str(TOOL), *args], env={}, capture_output=True, text=True)
            self.assertNotEqual(run.returncode, 0)
            for value in [str(self.root), digest(PDF), BOOKS["maya"][0], "Traceback"]:
                self.assertNotIn(value, run.stdout + run.stderr)
        self.assertFalse(self.destination.exists())


if __name__ == "__main__":
    unittest.main()
