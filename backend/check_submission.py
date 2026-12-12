"""Run before packaging the repository for MAGMA Hackathon submission."""

from __future__ import annotations

import argparse
import os
import subprocess
import zipfile
from pathlib import Path
from pathlib import PurePosixPath


ROOT = Path(__file__).resolve().parent.parent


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
if args.archive:
    with zipfile.ZipFile(args.archive) as archive:
        SENSITIVE = [member.filename for member in archive.infolist()
                     if not member.is_dir() and is_sensitive(member.filename)]
else:
    for directory, dirs, files in os.walk(ROOT):
        dirs[:] = [name for name in dirs if name not in {"node_modules", ".next", ".next-prod", ".git", "__pycache__", ".venv"}]
        for name in files:
            path = Path(directory) / name
            if is_sensitive(name):
                SENSITIVE.append(str(path.relative_to(ROOT)))

tracked = subprocess.run(
    ["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True
).stdout.splitlines()
tracked_sensitive = [
    name for name in tracked
    if is_sensitive(name)
]

if SENSITIVE or tracked_sensitive:
    print("BLOCKED: Remove sensitive files from the submission package:")
    for path in SENSITIVE:
        print(" -", path)
    for name in tracked_sensitive:
        print(" - tracked:", name)
    raise SystemExit(1)

print("OK: No local credential, Postman export, token database, or log file found.")
