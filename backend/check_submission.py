"""Run before packaging the repository for MAGMA Hackathon submission."""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import zipfile
from pathlib import Path
from pathlib import PurePosixPath


ROOT = Path(__file__).resolve().parent.parent
BULKY_DIRS = {"node_modules", ".venv", ".next", ".next-prod", "__pycache__", ".git"}
JWT = re.compile(rb"eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}")
TEXT_SUFFIXES = {".py", ".ts", ".tsx", ".js", ".mjs", ".json", ".md", ".txt", ".yml", ".yaml", ".toml", ".example", ".env", ".html", ".css"}
MAX_SCAN_BYTES = 2 * 1024 * 1024


def is_bulky(name: str) -> bool:
    parts = PurePosixPath(name.replace("\\", "/")).parts
    if any(part in BULKY_DIRS for part in parts):
        return True
    return len(parts) >= 3 and parts[:2] == ("data", "datasets") and parts[-1] != "MANIFEST.md"


def has_jwt(data: bytes) -> bool:
    return bool(JWT.search(data))


def is_sensitive(name: str) -> bool:
    filename = PurePosixPath(name.replace("\\", "/")).name.lower()
    return (
        filename == ".env"
        or (filename.startswith(".env.") and filename != ".env.example")
        or filename.endswith((".postman_collection.json", ".postman_environment.json"))
        or filename.endswith((".sqlite3", ".sqlite3-wal", ".sqlite3-shm", ".sqlite3-journal"))
        or filename.endswith(".log")
        or ".log." in filename
    )


parser = argparse.ArgumentParser(description="Check the SuaraBumi submission for sensitive files")
parser.add_argument("--archive", type=Path, help="Final submission ZIP to inspect")
args = parser.parse_args()
SENSITIVE = []
BULKY = []
SECRETS = []
if args.archive:
    with zipfile.ZipFile(args.archive) as archive:
        for member in archive.infolist():
            if member.is_dir():
                continue
            if is_sensitive(member.filename):
                SENSITIVE.append(member.filename)
            if is_bulky(member.filename):
                BULKY.append(member.filename)
            elif (PurePosixPath(member.filename).suffix.lower() in TEXT_SUFFIXES
                  and member.file_size <= MAX_SCAN_BYTES and has_jwt(archive.read(member))):
                SECRETS.append(member.filename)
else:
    for directory, dirs, files in os.walk(ROOT):
        dirs[:] = [name for name in dirs if name not in BULKY_DIRS]
        for name in files:
            path = Path(directory) / name
            relative = str(path.relative_to(ROOT))
            if is_sensitive(name):
                SENSITIVE.append(relative)
            if is_bulky(relative):
                BULKY.append(relative)
            elif (path.suffix.lower() in TEXT_SUFFIXES and path.stat().st_size <= MAX_SCAN_BYTES
                  and name != ".env" and has_jwt(path.read_bytes())):
                SECRETS.append(relative)

tracked = subprocess.run(
    ["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True
).stdout.splitlines()
tracked_sensitive = [
    name for name in tracked
    if is_sensitive(name)
]

if SENSITIVE or tracked_sensitive or SECRETS:
    print("BLOCKED: Remove sensitive files from the submission package:")
    for path in SENSITIVE:
        print(" -", path)
    for name in tracked_sensitive:
        print(" - tracked:", name)
    for path in SECRETS:
        print(" - possible token/secret key inside:", path)
    raise SystemExit(1)

if BULKY:
    print(f"WARNING: {len(BULKY)} dependency/dataset files should not be in the archive (node_modules, .venv, data/datasets, build output). First few:")
    for path in BULKY[:5]:
        print(" -", path)

print("OK: No local credential, Postman export, token database, secret key, or log file found.")
