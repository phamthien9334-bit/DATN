"""Build the full-text index the AI assistant searches.

Run from backend/ after download_drive_documents.py:
    python scripts/build_document_index.py

It needs PyMuPDF (pip install pymupdf), which the running site does not.
It reads every PDF in documents/, cuts each page into passages and writes
documents/document_index.db (override with DOCUMENT_INDEX_PATH). Titles come from the
catalogue in frontend/src/data/documents.json. Scanned PDFs that hold no
text layer cannot be read without OCR, so they are listed and left out.
"""
import json
import re
import sqlite3
import sys
from pathlib import Path

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services import document_search, document_store  # noqa: E402

CATALOG = Path(__file__).resolve().parents[2] / "frontend" / "src" / "data" / "documents.json"
PASSAGE_CHARS = 1100
PASSAGE_MAX = PASSAGE_CHARS * 13 // 10
MIN_PAGE_CHARS = 60


def clean(text):
    """The catalogue keeps a stray replacement character after some titles."""
    return (text or "").replace("\ufffd", "").strip()


def catalogue_titles():
    """File ID -> (title, publication title, year) the way the library shows them."""
    titles = {}
    for pub in json.loads(CATALOG.read_text(encoding="utf-8"))["publications"]:
        raw = pub.get("title")
        pub_title = raw if isinstance(raw, str) else (raw or {}).get("en") or (raw or {}).get("vi") or pub.get("original") or ""
        if pub.get("file"):
            titles[pub["file"]] = (clean(pub.get("original") or pub_title), clean(pub_title), pub.get("year"))
        for part in pub.get("parts", []):
            titles[part["id"]] = (clean(part.get("title") or part.get("authors") or pub_title), clean(pub_title), pub.get("year"))
    return titles


def passages_of(text):
    """Cut a page into passages of about PASSAGE_CHARS, breaking at sentence ends."""
    text = re.sub(r"-\n(?=[a-z])", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    out = []
    while len(text) > PASSAGE_MAX:
        cut = text.rfind(". ", PASSAGE_CHARS // 2, PASSAGE_MAX)
        cut = cut + 1 if cut != -1 else PASSAGE_CHARS
        out.append(text[:cut].strip())
        text = text[cut:].strip()
    if text:
        out.append(text)
    return out


def main():
    titles = catalogue_titles()
    path = Path(document_search.db_path())
    tmp = path.with_suffix(".db.new")
    tmp.unlink(missing_ok=True)
    conn = sqlite3.connect(tmp)
    conn.executescript(document_search.SCHEMA)

    files = sorted(document_store.directory().glob("*.pdf"))
    print(f"{len(files)} PDFs", flush=True)
    unreadable, total = [], 0
    for number, file in enumerate(files, 1):
        file_id = file.stem
        title, publication, year = titles.get(file_id, (file_id, "", None))
        count, pages = 0, 0
        try:
            with pymupdf.open(file) as pdf:
                pages = len(pdf)
                for index, page in enumerate(pdf, 1):
                    text = page.get_text()
                    if len(text.strip()) < MIN_PAGE_CHARS:
                        continue
                    for passage in passages_of(text):
                        conn.execute("INSERT INTO passage (text, title, file_id, page) VALUES (?,?,?,?)", (passage, f"{title} {publication}", file_id, index))
                        count += 1
        except (pymupdf.FileDataError, RuntimeError, ValueError) as error:
            print(f"  cannot read {file_id}: {error}", flush=True)
        if count == 0:
            unreadable.append((file_id, title))
        conn.execute("INSERT INTO document VALUES (?,?,?,?,?,?)", (file_id, title, publication, year, pages, count))
        total += count
        if number % 20 == 0:
            conn.commit()
            print(f"  {number}/{len(files)}", flush=True)
    conn.execute("INSERT INTO passage(passage) VALUES ('optimize')")
    conn.commit()
    conn.close()
    tmp.replace(path)
    print(f"{total:,} passages from {len(files) - len(unreadable)} documents, {path.stat().st_size / 2**20:.0f} MB")
    for file_id, title in unreadable:
        print(f"  no text layer: {file_id} {title[:70]}")


if __name__ == "__main__":
    main()
