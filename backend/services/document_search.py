"""
document_search.py - Full-text search over the library's PDFs.

The index (document_index.db) is built by scripts/build_document_index.py. It
holds passages of a few sentences with their document and page, ranked with
BM25. The AI assistant reads the best passages and cites them.
"""

import os
import re
import sqlite3
from contextlib import closing
from pathlib import Path

SCHEMA = """
CREATE VIRTUAL TABLE IF NOT EXISTS passage USING fts5(
    text, title, file_id UNINDEXED, page UNINDEXED,
    tokenize = 'porter unicode61 remove_diacritics 2'
);
CREATE TABLE IF NOT EXISTS document (
    file_id TEXT PRIMARY KEY, title TEXT, publication TEXT, year INTEGER, pages INTEGER, passages INTEGER
);
"""

# Words that match nearly every passage and so say nothing about the topic.
STOPWORDS = frozenset(
    "a an and are as at be by can do does for from how i in is it of on or the to what when where which who why with "
    "about than that this these those there their was were will your you my me we our "
    "và của là có cho các một những được trong với khi để này đó thì hay hoặc như về từ cần nên không".split()
)

MAX_PER_DOCUMENT = 2


def db_path() -> str:
    # Next to the PDFs, so one mounted folder carries both.
    documents = os.getenv("DOCUMENTS_DIR", "").strip() or Path(__file__).resolve().parents[1] / "documents"
    return os.getenv("DOCUMENT_INDEX_PATH", "").strip() or str(Path(documents) / "document_index.db")


def is_available() -> bool:
    return os.path.exists(db_path())


def match_expression(query: str) -> str:
    """Turn free text into an FTS5 query that finds passages with any of its words."""
    words = []
    for word in re.findall(r"\w+", (query or "").lower()):
        if len(word) > 1 and word not in STOPWORDS and word not in words:
            words.append(word)
    return " OR ".join(f'"{word}"' for word in words[:24])


def search(query: str, limit: int = 5):
    """Best passages for a query, at most two from any one document."""
    expression = match_expression(query)
    if not expression or not is_available():
        return []
    with closing(sqlite3.connect(db_path())) as conn:
        conn.row_factory = sqlite3.Row
        try:
            rows = conn.execute(
                "SELECT p.file_id, p.page, p.text, d.title, d.publication, d.year "
                "FROM passage p JOIN document d ON d.file_id = p.file_id "
                "WHERE passage MATCH ? ORDER BY bm25(passage, 1.0, 3.0) LIMIT ?",
                (expression, limit * 6),
            ).fetchall()
        except sqlite3.OperationalError:
            return []
    results, per_document = [], {}
    for row in rows:
        if per_document.get(row["file_id"], 0) >= MAX_PER_DOCUMENT:
            continue
        per_document[row["file_id"]] = per_document.get(row["file_id"], 0) + 1
        results.append({
            "file_id": row["file_id"], "page": row["page"], "text": row["text"],
            "title": row["title"], "publication": row["publication"], "year": row["year"],
        })
        if len(results) >= limit:
            break
    return results
