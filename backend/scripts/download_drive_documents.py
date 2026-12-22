"""Download the library's PDFs from Google Drive so the site can serve them itself.

Run from backend/ after import_drive_documents.py:
    python scripts/download_drive_documents.py

Files land in documents/ (override with DOCUMENTS_DIR), named <drive id>.pdf.
Files already there are kept, so a rerun only fetches what is missing. The
folder is not part of the repository, and the site falls back to Google
Drive's reader for any file that is not in it. Files that are not PDFs, such as
Word documents, are skipped for that reason and keep opening through Drive.
"""
import concurrent.futures as futures
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services import document_store  # noqa: E402

CATALOG = Path(__file__).resolve().parents[2] / "frontend" / "src" / "data" / "documents.json"
URL = "https://drive.usercontent.google.com/download?id={id}&export=download&confirm=t"


def file_ids():
    ids = []
    for publication in json.loads(CATALOG.read_text(encoding="utf-8"))["publications"]:
        if publication.get("file"):
            ids.append(publication["file"])
        ids.extend(part["id"] for part in publication.get("parts", []))
    return sorted(set(ids))


def fetch(file_id):
    target = document_store.path_for(file_id)
    if target.exists():
        return file_id, "kept", target.stat().st_size
    partial = target.with_suffix(".part")
    last_error = ""
    for attempt in range(3):
        try:
            with urllib.request.urlopen(URL.format(id=file_id), timeout=120) as response, open(partial, "wb") as out:
                while chunk := response.read(1 << 20):
                    out.write(chunk)
            with open(partial, "rb") as check:
                is_pdf = check.read(5) == b"%PDF-"
            if not is_pdf:
                # Closed first: Windows will not delete a file that is still open.
                partial.unlink(missing_ok=True)
                return file_id, "skipped: not a PDF", 0
            partial.replace(target)
            return file_id, "downloaded", target.stat().st_size
        except (urllib.error.URLError, OSError, ValueError) as error:
            last_error = str(error)
            time.sleep(2 * (attempt + 1))
    partial.unlink(missing_ok=True)
    return file_id, f"failed: {last_error}", 0


def main():
    document_store.directory().mkdir(parents=True, exist_ok=True)
    ids = file_ids()
    print(f"{len(ids)} files in the catalogue", flush=True)
    counts = {"kept": 0, "downloaded": 0, "skipped": 0, "failed": 0}
    total = 0
    with futures.ThreadPoolExecutor(4) as pool:
        for done, (file_id, status, size) in enumerate(pool.map(fetch, ids), 1):
            counts[status.split(":")[0]] += 1
            total += size
            if status.startswith(("failed", "skipped")):
                print(f"  {file_id} {status}", flush=True)
            if done % 25 == 0:
                print(f"  {done}/{len(ids)}", flush=True)
    print(f"downloaded {counts['downloaded']}, kept {counts['kept']}, skipped {counts['skipped']}, failed {counts['failed']}, {total / 2**20:.0f} MB on disk")
    sys.exit(1 if counts["failed"] else 0)


if __name__ == "__main__":
    main()
