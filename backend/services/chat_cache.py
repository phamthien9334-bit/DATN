import os
import re
import sqlite3
import unicodedata
from contextlib import closing

from pydantic import BaseModel

DB_PATH = os.getenv('QA_DB_PATH', '').strip() or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'qa_cache.db'
)

# Saved answers are reused for this long, then asked again, so a wrong or
# outdated answer does not stay forever.
MAX_AGE_DAYS = int(os.getenv("QA_CACHE_MAX_AGE_DAYS", "30"))

_VIETNAMESE_LETTERS = re.compile(
    r"[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]",
    re.IGNORECASE,
)


def language_of(language: str) -> str:
    return "vi" if (language or "").lower().startswith("vi") else "en"


def _guess_language(answer: str) -> str:
    # An English answer can still quote Vietnamese words such as "Sắn", so a few
    # Vietnamese letters are not enough: they must make up a real share of the text.
    answer = answer or ""
    letters = sum(ch.isalpha() for ch in answer)
    vietnamese = len(_VIETNAMESE_LETTERS.findall(answer))
    return "vi" if letters and vietnamese / letters > 0.03 else "en"


def init_db():
    with closing(sqlite3.connect(DB_PATH)) as conn, conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS qa_cache (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                question TEXT NOT NULL,
                answer TEXT NOT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        columns = {row[1] for row in conn.execute("PRAGMA table_info(qa_cache)")}
        if "language" not in columns:
            # Answers saved before the cache knew languages: tell them apart by
            # their Vietnamese letters.
            conn.execute("ALTER TABLE qa_cache ADD COLUMN language TEXT")
            rows = conn.execute("SELECT id, answer FROM qa_cache").fetchall()
            conn.executemany(
                "UPDATE qa_cache SET language = ? WHERE id = ?",
                [(_guess_language(answer), row_id) for row_id, answer in rows],
            )

class QAPair(BaseModel):
    question: str
    answer: str

def save_qa(question: str, answer: str, language: str = "vi"):
    language = language_of(language)
    with closing(sqlite3.connect(DB_PATH)) as conn, conn:
        # One answer per question and language: a newer answer replaces an expired one.
        conn.execute(
            "DELETE FROM qa_cache WHERE question = ? AND language = ?",
            (question, language),
        )
        conn.execute(
            "INSERT INTO qa_cache (question, answer, language) VALUES (?, ?, ?)",
            (question, answer, language),
        )

def _normalize(question: str) -> str:
    """Ignore case, spacing and punctuation; keep every word and number."""
    return " ".join(re.findall(r"\w+", unicodedata.normalize("NFC", question).casefold()))


def search_qa(query: str, language: str = "vi"):
    """Return the saved answer to the same question in the same language, or None.

    Similar wording is not enough: "giống HN1" and "giống HN3" differ by one
    character but need different answers.
    """
    wanted = _normalize(query)
    if not wanted:
        return None
    with closing(sqlite3.connect(DB_PATH)) as conn:
        rows = conn.execute(
            "SELECT question, answer FROM qa_cache WHERE language = ? "
            "AND timestamp >= datetime('now', ?) ORDER BY id DESC",
            (language_of(language), f"-{MAX_AGE_DAYS} days"),
        ).fetchall()
    for question, answer in rows:
        if _normalize(question) == wanted:
            return {"question": question, "answer": answer, "score": 100}
    return None

init_db()
