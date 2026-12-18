"""
expression_store.py - Private per-tissue gene expression data.

Kept in its own SQLite file (never in gene_cache.db) so the confidential values
can be stored, backed up and excluded from builds separately. Access is granted
per account with scripts/expression_access.py.
"""

import json
import os
import re
import sqlite3
from contextlib import closing

TISSUES = (
    "FEC",
    "fibrous root",
    "lateral bud",
    "leaf",
    "mid vein",
    "OES",
    "petiole",
    "RAM",
    "SAM",
    "stem",
    "storage root",
)

_MANES_ID = re.compile(r"^MANES[._]([A-Z0-9]+)(?:\..*)?$")


def db_path() -> str:
    default = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "expression.db")
    return os.getenv("EXPRESSION_DB_PATH", "").strip() or default


def normalize_gene_id(gene_id: str) -> str:
    """Match Manes.01G000000, MANES_01G000000 and Manes.01G000000.1 to one key."""
    key = str(gene_id).strip().upper()
    match = _MANES_ID.match(key)
    return f"MANES.{match.group(1)}" if match else key


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(db_path())
    conn.execute("CREATE TABLE IF NOT EXISTS expression (gene_key TEXT PRIMARY KEY, gene TEXT NOT NULL, values_json TEXT NOT NULL)")
    conn.execute("CREATE TABLE IF NOT EXISTS expression_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    conn.execute("CREATE TABLE IF NOT EXISTS expression_access (user_id TEXT PRIMARY KEY, email TEXT NOT NULL)")
    return conn


def replace_all(rows: list, unit: str = "", source: str = "") -> None:
    """Replace the whole dataset atomically. `rows` holds (gene, [value or None, ...])."""
    records = [(normalize_gene_id(gene), gene, json.dumps(values)) for gene, values in rows]
    with closing(_connect()) as conn, conn:
        conn.execute("DELETE FROM expression")
        conn.execute("DELETE FROM expression_meta")
        conn.executemany("INSERT INTO expression VALUES (?, ?, ?)", records)
        conn.executemany("INSERT INTO expression_meta VALUES (?, ?)", [("unit", unit), ("source", source)])


def get_expression(gene_id: str):
    with closing(_connect()) as conn:
        row = conn.execute(
            "SELECT gene, values_json FROM expression WHERE gene_key = ?",
            (normalize_gene_id(gene_id),),
        ).fetchone()
        if not row:
            return None
        meta = dict(conn.execute("SELECT key, value FROM expression_meta").fetchall())
    return {
        "gene": row[0],
        "unit": meta.get("unit", ""),
        "source": meta.get("source", ""),
        "values": [
            {"tissue": tissue, "value": value}
            for tissue, value in zip(TISSUES, json.loads(row[1]), strict=True)
        ],
    }


def has_access(user_id: str) -> bool:
    with closing(_connect()) as conn:
        return conn.execute("SELECT 1 FROM expression_access WHERE user_id = ?", (user_id,)).fetchone() is not None


def grant_access(user_id: str, email: str) -> None:
    with closing(_connect()) as conn, conn:
        conn.execute("INSERT OR REPLACE INTO expression_access VALUES (?, ?)", (user_id, email))


def revoke_access(email: str) -> bool:
    with closing(_connect()) as conn, conn:
        return conn.execute("DELETE FROM expression_access WHERE email = ? COLLATE NOCASE", (email,)).rowcount > 0


def list_access() -> list:
    with closing(_connect()) as conn:
        return [row[0] for row in conn.execute("SELECT email FROM expression_access ORDER BY email")]
