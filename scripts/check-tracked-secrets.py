"""Check Git-tracked text and filenames without printing possible credential values."""

import re
import subprocess
from pathlib import Path

patterns = (
    re.compile(rb"-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----"),
    re.compile(rb"\b(?:ghp_|github_pat_|rzp_live_)[A-Za-z0-9_]{12,}\b"),
    re.compile(rb'"private_key"\s*:\s*"-----BEGIN'),
)

paths = subprocess.check_output(["git", "ls-files", "-z"]).split(b"\0")
failed = False
for raw_path in filter(None, paths):
    path = Path(raw_path.decode("utf-8"))
    filename = path.name.lower()
    if ((filename == ".env" or filename.startswith(".env.")) and filename != ".env.example") or (
        path.suffix.lower() in {".pem", ".p12", ".pfx", ".key"} or
        (path.suffix.lower() == ".json" and re.search(r"service[-_]?account|firebase-adminsdk", filename))
    ):
        print(f"Credential filename tracked: {path.as_posix()}")
        failed = True
        continue
    content = path.read_bytes() if path.exists() else subprocess.check_output(["git", "show", f":{path.as_posix()}"])
    if b"\0" not in content and any(pattern.search(content) for pattern in patterns):
        print(f"Credential marker in tracked file: {path.as_posix()}")
        failed = True
raise SystemExit(1 if failed else 0)
