"""Private book import and same-origin download preparation. Python 3.9+, standard library."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import build_opener, HTTPRedirectHandler, Request
from zipfile import ZipFile, BadZipFile

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
PUBLISHED = json.loads((HERE / "published.json").read_text())
RULES = (REPO / "firebase/storage.rules").read_text()
LIMIT = 32 * 1024 * 1024



def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def outside(path):
    path = path.resolve()
    require(not path.is_relative_to(REPO) and
            not any((p / ".git").exists() for p in (path, *path.parents)),
            "Use a private directory outside every Git checkout.")
    return path


def published():
    for name, sha in PUBLISHED.items():
        require(re.fullmatch(r"[A-Za-z0-9_-]+\.pdf", name) and re.fullmatch("[0-9a-f]{64}", sha),
                "Invalid published book entry.")
        yield name, sha


def read_pdf(path):
    require(not path.is_symlink() and path.is_file() and path.stat().st_size <= LIMIT,
            "Missing or invalid local PDF.")
    data = path.read_bytes()
    require(data.startswith(b"%PDF-"), "Invalid PDF header.")
    return data


def prepare(out, archives, existing=None):
    """No extraction by ZIP filename. A private inventory preserves the original language and edition."""
    out = outside(out)
    inventory = {}
    blobs = {}
    for archive in archives:
        outside(archive)
        require(re.fullmatch(r"books-\d+-[A-Z]{2}\.zip", archive.name), "Unexpected archive name.")
        with ZipFile(archive) as source:
            for entry in source.infolist():
                if entry.is_dir() or entry.filename == "0-READ-ME.txt":
                    continue
                require(re.fullmatch(r"\d+-[A-Z]{2}/(?:Pip|PRIVATE-[^/\\]+)/[^/\\]+\.pdf", entry.filename)
                        and entry.filename.split("/")[0] == archive.stem[6:]
                        and entry.filename not in inventory, "Unexpected or duplicate archive entry.")
                require(entry.file_size <= LIMIT and len(inventory) < 100 and
                        sum(map(len, blobs.values())) + entry.file_size <= 256 * 1024 * 1024,
                        "Archive exceeds the import limit.")
                data = source.read(entry)
                require(data.startswith(b"%PDF-"), "Invalid PDF header.")
                sha = digest(data)
                inventory[entry.filename] = sha
                blobs[sha] = data
    require(inventory or existing, "No PDFs supplied.")
    if existing:
        for name, sha in published():
            data = read_pdf(existing / name)
            require(digest(data) == sha, "Existing download differs from its approved fingerprint.")
            blobs[sha] = data
    out.mkdir(mode=0o700)
    for sha, data in blobs.items():
        (out / (sha + ".pdf")).write_bytes(data)
    index = {"sources": inventory, "downloads": PUBLISHED if existing else {}}
    (out / "library-inventory.json").write_text(json.dumps(index, indent=2, sort_keys=True) + "\n")
    print(f"Prepared {len(inventory)} archive PDFs, {len(index['downloads'])} downloads, "
          f"{len(blobs)} distinct PDFs. No network requests.")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def google():
    # Keep the short-lived token out of command arguments, configuration, URLs and logs.
    try:
        token = subprocess.run(["gcloud", "auth", "print-access-token", "--quiet"], check=True,
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        raise ValueError("An authorized Google Cloud CLI session is required.") from None
    require(token, "No active Google Cloud session.")
    opener = build_opener(NoRedirect())

    def request(url, body=None, content_type=None, raw=False):
        headers = {"Authorization": "Bearer " + token}
        if content_type:
            headers["Content-Type"] = content_type
        try:
            with opener.open(Request(url, data=body, headers=headers), timeout=90) as response:
                data = response.read(LIMIT + 1)
        except HTTPError as err:
            if err.code == 412 and body is not None:
                return None  # Already present. Verify the actual bytes below.
            raise ValueError(f"Cloud request refused (HTTP {err.code}).") from None
        require(len(data) <= LIMIT, "Cloud response too large.")
        return data if raw else json.loads(data)
    return request


def bucket_plan(project):
    """An offline proposal. Never reuse an existing bucket or modify a default bucket."""
    require(re.fullmatch("[a-z][a-z0-9-]{4,28}[a-z0-9]", project), "Invalid project ID.")
    return {
        "name": project + "-pip-library-eu",
        "location": "EUROPE-WEST1",
        "storageClass": "STANDARD",
        "iamConfiguration": {
            "publicAccessPrevention": "enforced",
            "uniformBucketLevelAccess": {"enabled": True},
        },
        "softDeletePolicy": {"retentionDurationSeconds": "604800"},
        "labels": {"purpose": "pip-private-library"},
    }


def firebase_bucket(project, bucket):
    return f"https://firebasestorage.googleapis.com/v1beta/projects/{project}/buckets/{bucket}"


def confirm_link(project, bucket, number, linked):
    require(linked and linked["name"] in {f"projects/{key}/buckets/{bucket}" for key in (project, number)},
            "Unexpected Firebase Storage link.")


def verify_bucket(project, bucket, request, create=False):
    plan = bucket_plan(project)
    require(bucket == plan["name"], "Use the reviewed project-specific library bucket.")
    project_info = request("https://firebase.googleapis.com/v1beta1/projects/" + project)
    require(project_info["projectId"] == project, "Wrong Firebase project.")
    number = str(int(project_info["projectNumber"]))
    endpoint = "https://storage.googleapis.com/storage/v1/b"
    if create:
        # insert, never patch. A name conflict stops here, before any Firebase operation.
        created = request(endpoint + "?project=" + project, json.dumps(plan).encode(), "application/json")
        require(created and created["name"] == bucket, "Bucket creation failed.")
    info = request(endpoint + "/" + bucket)
    require(info["name"] == bucket and number == str(info["projectNumber"]), "Wrong bucket or project.")
    iam = info["iamConfiguration"]
    require(info["location"] == plan["location"] and info["locationType"].lower() == "region"
            and not info.get("customPlacementConfig") and info["storageClass"] == plan["storageClass"]
            and info["labels"]["purpose"] == plan["labels"]["purpose"]
            and str(info["softDeletePolicy"]["retentionDurationSeconds"]) == plan["softDeletePolicy"]["retentionDurationSeconds"]
            and iam["publicAccessPrevention"] == "enforced" and iam["uniformBucketLevelAccess"]["enabled"] is True,
            "The bucket does not match the reviewed private EU configuration.")
    link = firebase_bucket(project, bucket)
    if create:
        linked = request(link + ":addFirebase", b"{}", "application/json")
    else:
        linked = request(link)
    confirm_link(project, bucket, number, linked)
    return number


def verify_target(project, bucket, request, directory=REPO / "firebase"):
    # Firebase target:apply can accumulate more than one bucket on the same target.
    config = json.loads((directory / ".firebaserc").read_text())
    require(config["targets"][project]["storage"]["library"] == [bucket],
            "Stop. The library target must refer to exactly one approved bucket.")
    verify_bucket(project, bucket, request)
    listing = request(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o?maxResults=1")
    require(not listing.get("items") and not listing.get("nextPageToken"),
            "Stop. The initial rules deployment requires a new empty bucket.")


class Library:
    def __init__(self, project, bucket, request):
        number = verify_bucket(project, bucket, request)
        self.request = request
        self.base = f"https://storage.googleapis.com/storage/v1/b/{bucket}"
        self.upload = f"https://storage.googleapis.com/upload/storage/v1/b/{bucket}/o"
        rules = "https://firebaserules.googleapis.com/v1/"
        release = request(rules + f"projects/{project}/releases/firebase.storage/{bucket}")
        name = release["rulesetName"]
        require(re.fullmatch(f"projects/(?:{project}|{number})/rulesets/[a-zA-Z0-9-]+", name),
                "Wrong Storage ruleset.")
        files = request(rules + name)["source"]["files"]
        require(len(files) == 1 and files[0]["content"].strip() == RULES.strip(),
                "The dedicated bucket must have the reviewed deny-all Storage rules.")

    def get(self, name, sha):
        url = self.base + "/o/" + quote(name, safe="")
        meta = self.request(url)
        require(not meta.get("metadata", {}).get("firebaseStorageDownloadTokens")
                and not meta.get("contentEncoding"), "Unexpected object metadata.")
        data = self.request(url + "?alt=media&generation=" + str(int(meta["generation"])), raw=True)
        require(digest(data) == sha, "Cloud fingerprint mismatch.")
        return data

    def put(self, name, data, mime):
        self.request(self.upload + "?uploadType=media&ifGenerationMatch=0&name=" + quote(name, safe=""),
                     data, mime)
        self.get(name, digest(data))


def object_name(sha):
    return f"library/v1/pdf/{sha}.pdf"


def upload(source, library):
    source = outside(source)
    manifest = source / "library-inventory.json"
    require(not manifest.is_symlink() and manifest.stat().st_size <= 1024 * 1024, "Invalid inventory.")
    raw = manifest.read_bytes()
    index = json.loads(raw)
    require(set(index) == {"sources", "downloads"} and isinstance(index["sources"], dict)
            and index["downloads"] in ({}, PUBLISHED), "Unknown inventory format.")
    hashes = set(index["sources"].values()) | set(index["downloads"].values())
    require(hashes, "Empty inventory.")
    for sha in sorted(hashes):
        require(re.fullmatch("[0-9a-f]{64}", sha), "Invalid fingerprint.")
        data = read_pdf(source / (sha + ".pdf"))
        require(digest(data) == sha, "Staged PDF changed.")
        library.put(object_name(sha), data, "application/pdf")
    library.put(f"library/v1/inventory/{digest(raw)}.json", raw, "application/json")
    print(f"Verified {len(hashes)} private PDFs and one inventory by SHA-256 readback.")


def cache(destination, load):
    """Only the Git-reviewed name/hash pairs can enter the web root. No bucket listings."""
    destination = outside(destination)
    require(not destination.exists(), "Use a fresh cache destination.")
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        folder = Path(tmp) / "books"
        folder.mkdir()
        for name, sha in published():
            data = load(sha)
            require(digest(data) == sha, "Refusing an unapproved download.")
            (folder / name).write_bytes(data)
        folder.rename(destination)
    print(f"Verified {len(PUBLISHED)} approved downloads.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    stage = commands.add_parser("prepare")
    stage.add_argument("directory", type=Path)
    stage.add_argument("archives", type=Path, nargs="*")
    stage.add_argument("--existing", type=Path)
    local = commands.add_parser("cache")
    local.add_argument("directory", type=Path)
    local.add_argument("destination", type=Path)
    plan = commands.add_parser("plan", help="Print the proposed bucket settings without contacting Google")
    plan.add_argument("--project", default="demo-violet-night")
    for command in ["create", "verify-target", "check", "upload", "restore"]:
        remote = commands.add_parser(command)
        remote.add_argument("--project", required=True)
        remote.add_argument("--bucket", required=True)
        if command in {"upload", "restore"}:
            remote.add_argument("directory", type=Path)
    args = parser.parse_args()
    if args.action == "plan":
        print(json.dumps(bucket_plan(args.project), indent=2))
    elif args.action == "create":
        verify_bucket(args.project, args.bucket, google(), create=True)
        print("Created and linked the empty dedicated bucket. Review IAM before deploying rules.")
    elif args.action == "verify-target":
        verify_target(args.project, args.bucket, google())
        print("Verified a single, empty, linked library bucket.")
    elif args.action == "prepare":
        prepare(args.directory, args.archives, args.existing)
    elif args.action == "cache":
        cache(args.destination, lambda sha: read_pdf(args.directory / (sha + ".pdf")))
    else:
        library = Library(args.project, args.bucket, google())
        if args.action == "upload":
            upload(args.directory, library)
        elif args.action == "restore":
            cache(args.directory, lambda sha: library.get(object_name(sha), sha))
        else:
            print("Firebase project, region, access configuration and Storage rules verified.")


if __name__ == "__main__":
    os.umask(0o077)
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, BadZipFile, URLError, RuntimeError) as error:
        sys.exit(str(error) if type(error) is ValueError else "Import stopped. Check local files and cloud access.")
