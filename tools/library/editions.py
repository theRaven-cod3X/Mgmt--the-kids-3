"""Stage an offline BOOKS_DIR candidate on a trusted POSIX workstation, Python 3.9+.

Use library.py prepare to make STAGE. Include --existing unless a source in
that inventory already has the published English fingerprint of Pip and the Not-So-Scary AI.
Choose a fresh destination outside Git, releases, web roots and shared folders.

  python3 -I tools/library/editions.py "$STAGE" "$FRESH_BOOKS_DIR"
  python3 -I tools/library/editions.py "$STAGE" "$OTHER_FRESH_DIR" --include maya --approvals "$OWNER_FILE"

Pip is always included. Repeat --include for each requested private edition
(maya, maya-2, tayo). First follow contracts/book-nft/README.md. Get the
owner's independent approval of each title, exact inventory source and final
PDF bytes. Verify the approval's origin privately. Keep it separate from
STAGE in a mode 0600 file with exactly the requested entries, for example

  {"version":1,"approved":{"maya":{"source":"<exact sources key>","sha256":"<64 lowercase hex digits>"}}}

An adult numeric quiz makes a book publicly downloadable. Never use an
original. After content, metadata and rights review, import each cleared
reader export as 1-EN/PRIVATE-READERS/<key>.pdf. The same bytes must not
occur under another source in this inventory. Get explicit owner permission
for public quiz release of those exact bytes. For each such title, add
--quiz alongside --include and set quizRelease to the JSON boolean true.
Omit both the switch and field for invitation-only titles.

  python3 -I tools/library/editions.py "$STAGE" "$FRESH_DIR" --include maya --quiz maya --approvals "$OWNER_FILE"
  {"version":1,"approved":{"maya":{"source":"1-EN/PRIVATE-READERS/maya.pdf","sha256":"<approved reader digest>","quizRelease":true}}}

Never derive approval from the inventory. This tool checks agreement only.
Keep paths, files and fingerprints private. It neither uploads nor activates
editions. Only use a complete directory after a successful exit.
"""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import runpy
import stat
import sys

if os.name != "posix":
    sys.exit("Use a POSIX workstation with private file permissions.")
try:
    library = runpy.run_path(str(Path(__file__).with_name("library.py")))
    # The server also reserves historical catalogue pins outside published.json.
    # Exclude every literal digest here. Never use public names to assign titles.
    config = (library["REPO"] / "public/config.js").read_text(encoding="utf-8")
    CATALOGUE_PINS = set(re.findall(r"""['"]([0-9a-f]{64})['"]""", config))
except (OSError, ValueError, RuntimeError):
    sys.exit("Cannot read the library tooling and public catalogue.")
PIP = "Pip-and-the-Not-So-Scary-AI-EN.pdf"
PRIVATE = ("maya", "maya-2", "tayo")
JSON_LIMIT = 1024 * 1024
DIRECTORY = os.O_DIRECTORY | os.O_NOFOLLOW


class Stopped(Exception):
    """Only fixed, non-identifying messages may reach the console."""


def check(ok, message):
    if not ok:
        raise Stopped(message)


def private_path(path):
    path = path.absolute()
    public = {"public", "public_html", "www", "htdocs", "published", "releases"}
    check(path.anchor == os.sep and not public.intersection(part.lower() for part in path.parts)
          and not path.is_relative_to("/opt/game"), "Choose a private location outside web roots.")
    if os.environ.get("PIP_DOWNLOADS"):
        check(not path.is_relative_to(Path(os.environ["PIP_DOWNLOADS"]).resolve()),
              "Keep editions outside the public cache.")
    check(library["outside"](path) == path, "Use paths without symbolic links or parent references.")
    return path


@contextmanager
def directory(path):
    # Open from the root without following links in any component.
    fd = os.open(path.anchor, DIRECTORY)
    try:
        for component in path.parts[1:]:
            child = os.open(component, DIRECTORY, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


def read(folder, name, limit, owner_file=False):
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=folder)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(fd)
        check(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and 0 < info.st_size <= limit,
              "Expected a regular file within the size limit.")
        if owner_file:
            check(stat.S_IMODE(info.st_mode) in (0o400, 0o600), "Keep owner approvals private with mode 0600.")
        data = stream.read(info.st_size + 1)
        check(len(data) == info.st_size, "Input changed during staging.")
        return data


def document(data):
    def unique(pairs):
        obj = dict(pairs)
        check(len(obj) == len(pairs), "Duplicate document fields.")
        return obj
    obj = json.loads(data.decode("utf-8"), object_pairs_hook=unique)
    check(isinstance(obj, dict), "Expected a JSON object.")
    return obj


def select(index, include, approvals, quiz=()):
    published = dict(library["published"]())
    sources = index.get("sources")
    check(set(index) == {"downloads", "sources"} and index["downloads"] in ({}, published)
          and isinstance(sources, dict) and len(sources) <= 100
          and all(re.fullmatch(r"\d+-[A-Z]{2}/(?:Pip|PRIVATE-[^/\\]+)/[^/\\]+\.pdf", name)
                  and isinstance(sha, str) and re.fullmatch("[0-9a-f]{64}", sha)
                  for name, sha in sources.items()), "Invalid library inventory.")
    check(index["downloads"].get(PIP) == published[PIP] or published[PIP] in sources.values(),
          "The inventory must include the approved English Not-So-Scary AI book.")
    check(len(include) == len(set(include)) and set(include).issubset(PRIVATE)
          and bool(include) == bool(approvals), "Match each requested title to a separate approval.")
    check(len(quiz) == len(set(quiz)) and set(quiz).issubset(include),
          "Request quiz access once per included title.")
    if not include:
        return {}
    with directory(approvals.parent) as folder:
        owner = document(read(folder, approvals.name, JSON_LIMIT, owner_file=True))
    records = owner.get("approved")
    check(set(owner) == {"version", "approved"} and type(owner["version"]) is int and owner["version"] == 1
          and isinstance(records, dict) and set(records) == set(include), "Approval set differs from request.")
    approved = {}
    for key in include:
        record = records[key]
        fields = {"source", "sha256", "quizRelease"} if key in quiz else {"source", "sha256"}
        check(isinstance(record, dict) and set(record) == fields
              and isinstance(record["source"], str) and record["source"] in sources
              and sources[record["source"]] == record["sha256"], "Title approval differs from the request or inventory.")
        sha = record["sha256"]
        if key in quiz:
            check(record["quizRelease"] is True and record["source"] == f"1-EN/PRIVATE-READERS/{key}.pdf"
                  and list(sources.values()).count(sha) == 1, "Quiz release requires a separately approved reader export.")
        check(sha not in published.values() and sha not in CATALOGUE_PINS and sha not in approved.values(),
              "Choose distinct private editions.")
        approved[key] = sha
    return approved


def stage(source, destination, include=(), approvals=None, quiz=()):
    source, destination = private_path(source), private_path(destination)
    check(not destination.is_relative_to(source), "Use a separate, fresh destination.")
    if approvals is not None:
        approvals = private_path(approvals)
        check(not approvals.is_relative_to(source), "Keep owner approvals separate.")
    with directory(source) as folder, directory(destination.parent) as parent:
        check(not os.fstat(folder).st_mode & 0o077, "Keep the library stage private with mode 0700.")
        approved = select(document(read(folder, "library-inventory.json", JSON_LIMIT)), include, approvals, quiz)
        os.mkdir(destination.name, mode=0o700, dir_fd=parent)
        out = os.open(destination.name, DIRECTORY, dir_fd=parent)
        created = []

        def write(name, data):
            fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=out)
            created.append(name)
            with os.fdopen(fd, "wb") as stream:
                os.fchmod(fd, 0o600)
                stream.write(data)

        try:
            os.fchmod(out, 0o700)
            for key, sha in {"pip-christmas": library["PUBLISHED"][PIP], **approved}.items():
                data = read(folder, sha + ".pdf", library["LIMIT"])
                check(len(data) >= 10 and data.startswith(b"%PDF-") and library["digest"](data) == sha,
                      "Edition differs from the verified PDF.")
                write(key + ".pdf", data)
            manifest = {"version": 1, "approved": approved}
            if quiz:
                manifest["quiz"] = sorted(quiz)
            write("book-editions.json", json.dumps(manifest, separators=(",", ":")).encode())
        except BaseException:
            for name in reversed(created):
                os.unlink(name, dir_fd=out)
            os.rmdir(destination.name, dir_fd=parent)
            raise
        finally:
            os.close(out)


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.exit(2, "Invalid arguments. See --help.\n")


def main():
    parser = Parser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter, allow_abbrev=False)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--include", action="append", choices=PRIVATE, default=[])
    parser.add_argument("--quiz", action="append", choices=PRIVATE, default=[])
    parser.add_argument("--approvals", action="append", type=Path, default=[])
    args = parser.parse_args()
    check(len(args.approvals) <= 1, "Supply one owner approval document.")
    stage(args.source, args.destination, args.include, args.approvals[0] if args.approvals else None, args.quiz)
    print("Verified and staged the selected editions offline. Nothing was published.")


if __name__ == "__main__":
    os.umask(0o077)
    try:
        main()
    except Stopped as error:
        sys.exit(str(error))
    except KeyboardInterrupt:
        sys.exit("Staging interrupted. Do not use partial output.")
    except (OSError, ValueError, RuntimeError, KeyError, TypeError):
        sys.exit("Staging stopped. Check local files, format, permissions and fresh destination.")
