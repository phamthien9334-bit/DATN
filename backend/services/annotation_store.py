"""
annotation_store.py - Gene annotation behind the gene report.

Kept in its own SQLite file (annotation.db, never in gene_cache.db) so it can
be rebuilt by scripts/import_ensembl_annotation.py without touching the rest.
A gene is keyed like the expression data: Manes.02G001000.1.v8.1 and
MANES_02G001000 both become MANES.02G001000.
"""

import os
import re
import sqlite3
from contextlib import closing

from services.expression_store import normalize_gene_id

_MANES_CHROMOSOME = re.compile(r"^MANES\.(\d{2})G")

SCHEMA = """
CREATE TABLE IF NOT EXISTS gene (
    key TEXT PRIMARY KEY, gene_id TEXT NOT NULL, chromosome TEXT, start INTEGER, end INTEGER,
    strand INTEGER, description TEXT, transcript_count INTEGER, ncbi_uid TEXT
);
CREATE INDEX IF NOT EXISTS gene_ncbi_uid ON gene (ncbi_uid);
CREATE TABLE IF NOT EXISTS pfam (key TEXT, pfam TEXT, PRIMARY KEY (key, pfam));
CREATE TABLE IF NOT EXISTS interpro (key TEXT, interpro TEXT, short_description TEXT, description TEXT, PRIMARY KEY (key, interpro));
CREATE TABLE IF NOT EXISTS go (key TEXT, go_id TEXT, name TEXT, domain TEXT, PRIMARY KEY (key, go_id));
CREATE TABLE IF NOT EXISTS ortholog (
    key TEXT, species TEXT, target TEXT, name TEXT, kind TEXT, percent_identity REAL,
    PRIMARY KEY (key, species, target)
);
CREATE TABLE IF NOT EXISTS exon (
    key TEXT, transcript TEXT, canonical INTEGER, start INTEGER, end INTEGER, rank INTEGER,
    cds_start INTEGER, cds_end INTEGER, PRIMARY KEY (transcript, rank)
);
CREATE INDEX IF NOT EXISTS exon_key ON exon (key);
CREATE TABLE IF NOT EXISTS protein (key TEXT, transcript TEXT PRIMARY KEY, sequence TEXT);
CREATE INDEX IF NOT EXISTS protein_key ON protein (key);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


def db_path() -> str:
    default = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "annotation.db")
    return os.getenv("ANNOTATION_DB_PATH", "").strip() or default


def create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)


def _connect():
    path = db_path()
    if not os.path.exists(path):
        return None
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


def is_available() -> bool:
    return os.path.exists(db_path())


def find_key(identifier: str, ncbi_uid: str = ""):
    """Return the annotation key for a Manes locus ID or an NCBI Gene ID, else None."""
    ident = str(identifier or "").strip()
    conn = _connect()
    if conn is None or not ident:
        return None
    with closing(conn):
        key = normalize_gene_id(ident)
        if _MANES_CHROMOSOME.match(key) or key.startswith("MANES."):
            row = conn.execute("SELECT key FROM gene WHERE key = ?", (key,)).fetchone()
            return row["key"] if row else None
        for candidate in (ncbi_uid, re.sub(r"^LOC", "", ident, flags=re.IGNORECASE)):
            if candidate and str(candidate).isdigit():
                row = conn.execute("SELECT key FROM gene WHERE ncbi_uid = ?", (str(candidate),)).fetchone()
                if row:
                    return row["key"]
    return None


def _chromosome(key: str, scaffold: str) -> str:
    match = _MANES_CHROMOSOME.match(key)
    return str(int(match.group(1))) if match else (scaffold or "Unplaced")


def get_report(key: str):
    conn = _connect()
    if conn is None:
        return None
    with closing(conn):
        gene = conn.execute("SELECT * FROM gene WHERE key = ?", (key,)).fetchone()
        if gene is None:
            return None
        meta = dict(conn.execute("SELECT key, value FROM meta").fetchall())

        transcripts = {}
        for row in conn.execute("SELECT * FROM exon WHERE key = ? ORDER BY transcript, rank", (key,)):
            tx = transcripts.setdefault(row["transcript"], {"id": row["transcript"], "canonical": bool(row["canonical"]), "exons": []})
            tx["exons"].append({"rank": row["rank"], "start": row["start"], "end": row["end"],
                                "cds_start": row["cds_start"], "cds_end": row["cds_end"]})
        for row in conn.execute("SELECT transcript, sequence FROM protein WHERE key = ?", (key,)):
            if row["transcript"] in transcripts:
                transcripts[row["transcript"]]["protein"] = row["sequence"]
        ordered = sorted(transcripts.values(), key=lambda t: (not t["canonical"], t["id"]))
        for tx in ordered:
            exons = tx["exons"]
            tx["start"] = min(e["start"] for e in exons)
            tx["end"] = max(e["end"] for e in exons)
            tx["transcript_length"] = sum(e["end"] - e["start"] + 1 for e in exons)
            tx["cds_length"] = sum(e["cds_end"] - e["cds_start"] + 1 for e in exons if e["cds_start"] is not None)
            tx["protein_length"] = len(tx["protein"]) if tx.get("protein") else None

        go_terms = {}
        for row in conn.execute("SELECT go_id, name, domain FROM go WHERE key = ? ORDER BY domain, go_id", (key,)):
            go_terms.setdefault(row["domain"] or "other", []).append({"id": row["go_id"], "name": row["name"]})

        orthologs = {}
        for row in conn.execute(
            "SELECT species, target, name, kind, percent_identity FROM ortholog WHERE key = ? "
            "ORDER BY species, percent_identity DESC", (key,)
        ):
            orthologs.setdefault(row["species"], []).append({
                "id": row["target"], "name": row["name"], "type": row["kind"],
                "percent_identity": row["percent_identity"],
            })

        return {
            "key": key,
            "gene_id": gene["gene_id"].replace(".v8.1", ""),
            "ncbi_uid": gene["ncbi_uid"],
            "chromosome": _chromosome(key, gene["chromosome"]),
            "scaffold": gene["chromosome"],
            "start": gene["start"],
            "end": gene["end"],
            "length": gene["end"] - gene["start"] + 1,
            "strand": "+" if gene["strand"] == 1 else "-",
            "description": gene["description"],
            "transcript_count": gene["transcript_count"],
            "transcripts": ordered,
            "pfam": [r["pfam"] for r in conn.execute("SELECT pfam FROM pfam WHERE key = ? ORDER BY pfam", (key,))],
            "interpro": [dict(r) for r in conn.execute(
                "SELECT interpro AS id, short_description, description FROM interpro WHERE key = ? ORDER BY interpro", (key,))],
            "go": go_terms,
            "orthologs": orthologs,
            "source": meta.get("source", ""),
            "assembly": meta.get("assembly", ""),
        }


def suggest_loci(query: str, limit: int = 8):
    """Manes locus IDs that start with what was typed, such as "manes.02g" or "Manes_02G0010"."""
    typed = re.sub(r"^manes[._]?", "", str(query or "").strip(), flags=re.IGNORECASE)
    if not re.fullmatch(r"[0-9A-Za-z]{0,12}", typed) or not re.match(r"^manes", str(query or "").strip(), re.IGNORECASE):
        return []
    conn = _connect()
    if conn is None:
        return []
    with closing(conn):
        rows = conn.execute(
            "SELECT gene_id, ncbi_uid, description FROM gene WHERE key LIKE ? ORDER BY key LIMIT ?",
            (f"MANES.{typed.upper()}%", limit),
        ).fetchall()
    return [{"gene_id": r["gene_id"].replace(".v8.1", ""), "ncbi_uid": r["ncbi_uid"], "description": r["description"]} for r in rows]
