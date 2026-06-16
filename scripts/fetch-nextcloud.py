#!/usr/bin/env python3
"""Download a folder tree from a Nextcloud public share into data/originals/.

Mirrors the folder structure. Re-runnable: skips files already present with a
matching size, so a second run only fetches what failed the first time.

Configuration comes from environment variables (NOT committed — see .env.example):

  NC_HOST         Base URL of the Nextcloud host, e.g. https://nc.example.org
  NC_SHARE_TOKEN  Public share token (the part after /s/ in the share link)
  NC_ROOT_PATH    Subfolder inside the share to download (default "/").
                  e.g. "/閲覧用2Mサイズ". Use "/" for the whole share.

Usage:
  NC_HOST=... NC_SHARE_TOKEN=... NC_ROOT_PATH=... python3 scripts/fetch-nextcloud.py
"""
import base64
import os
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

HOST = os.environ.get("NC_HOST", "").rstrip("/")
TOKEN = os.environ.get("NC_SHARE_TOKEN", "")
ROOT_PATH = "/" + os.environ.get("NC_ROOT_PATH", "/").strip("/")  # normalised, leading "/"

if not HOST or not TOKEN:
    sys.exit(
        "Missing config. Set NC_HOST and NC_SHARE_TOKEN (and optionally "
        "NC_ROOT_PATH). See .env.example / README.md."
    )

WEBDAV_PATH = "/public.php/webdav"
WEBDAV = f"{HOST}{WEBDAV_PATH}"
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "originals")
AUTH = "Basic " + base64.b64encode(f"{TOKEN}:".encode()).decode()

# Decoded href prefix to strip so we get a path relative to NC_ROOT_PATH.
# ROOT_PATH is "/" (whole share) or "/Sub/Folder"; rstrip avoids a trailing "//".
REL_PREFIX = f"{WEBDAV_PATH}{ROOT_PATH.rstrip('/')}/"


def _req(method, url):
    r = urllib.request.Request(url, method=method)
    r.add_header("Authorization", AUTH)
    return r


def list_files():
    """PROPFIND Depth: infinity -> list of (href, rel_path) for files only."""
    enc = urllib.parse.quote(ROOT_PATH.rstrip("/"))
    req = _req("PROPFIND", f"{WEBDAV}{enc}/")
    req.add_header("Depth", "infinity")
    with urllib.request.urlopen(req, timeout=120) as resp:
        body = resp.read().decode("utf-8", "replace")
    hrefs = re.findall(r"<d:href>([^<]+)</d:href>", body)
    files = []
    for h in hrefs:
        dec = urllib.parse.unquote(h)
        if dec.endswith("/"):  # skip collections (folders)
            continue
        if not dec.startswith(REL_PREFIX):
            continue
        rel = dec[len(REL_PREFIX):]
        files.append((h, rel))
    return files


def download(href, rel):
    out = os.path.join(OUT_DIR, rel)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    url = HOST + href  # href is already URL-encoded
    req = _req("GET", url)
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    if os.path.exists(out) and os.path.getsize(out) == len(data):
        return ("skip", rel)
    with open(out, "wb") as f:
        f.write(data)
    return ("ok", rel)


def main():
    files = list_files()
    total = len(files)
    print(f"found {total} files", flush=True)
    done = 0
    errors = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(download, h, r): r for h, r in files}
        for fut in as_completed(futs):
            rel = futs[fut]
            try:
                fut.result()
            except Exception as e:  # noqa
                errors.append((rel, str(e)))
            done += 1
            if done % 100 == 0 or done == total:
                print(f"{done}/{total} ({len(errors)} errors)", flush=True)
    if errors:
        print(f"FAILED {len(errors)} files:", flush=True)
        for rel, e in errors[:20]:
            print(f"  {rel}: {e}", flush=True)
        sys.exit(1)
    print("DONE", flush=True)


if __name__ == "__main__":
    main()
