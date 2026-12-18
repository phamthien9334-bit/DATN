"""Local store of real cassava coding sequences (NCBI RefSeq, M.esculenta_v8).

Filled by scripts/import_cds.py. One sequence, the longest isoform, is kept per
gene. Every lookup returns None when a gene is not in the store: sequences are
never generated.
"""

import os
import sqlite3
import threading

import numpy as np

_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.getenv("SEQUENCE_DB_PATH", "").strip() or os.path.join(_BACKEND_DIR, "gene_sequences.db")

SOURCE_LABEL = "NCBI RefSeq GCF_001659605.2 (M.esculenta_v8)"

# Chromosome lengths of the same assembly, in base pairs.
CHROMOSOME_LENGTHS = {
    "1": 42998274, "2": 38567855, "3": 33309257, "4": 35938211, "5": 33681570, "6": 30819343,
    "7": 34668054, "8": 41806886, "9": 37838006, "10": 32070051, "11": 33098381, "12": 37136911,
    "13": 36952686, "14": 29308386, "15": 32923186, "16": 34171075, "17": 35156893, "18": 33477107,
}

# Codes 0-3 are bases; 4 is any ambiguous base or the gap between two genes.
_CODE_TABLE = np.full(256, 4, dtype=np.uint8)
for _code, _base in enumerate(b"ACGT"):
    _CODE_TABLE[_base] = _code

_index = None
_index_lock = threading.Lock()


def encode(sequence: str) -> np.ndarray:
    return _CODE_TABLE[np.frombuffer(sequence.encode("ascii"), dtype=np.uint8)]


def get_cds(gene_id: str):
    """Return the stored coding sequence of a numeric NCBI gene ID, or None."""
    if not os.path.exists(DB_PATH):
        return None
    conn = sqlite3.connect(DB_PATH)
    try:
        row = conn.execute(
            "SELECT symbol, protein_id, accession, chromosome, strand, start, stop, sequence "
            "FROM cds WHERE gene_id = ?",
            (str(gene_id),),
        ).fetchone()
    finally:
        conn.close()
    if not row:
        return None

    symbol, protein_id, accession, chromosome, strand, start, stop, sequence = row
    lines = "\n".join(sequence[i:i + 60] for i in range(0, len(sequence), 60))
    return {
        "fasta": (
            f">{symbol} CDS | Manihot esculenta | GeneID:{gene_id} | {protein_id} | "
            f"{accession}:{start}-{stop}({strand})\n{lines}"
        ),
        "gene_name": symbol,
        "organism": "Manihot esculenta",
        "chromosome": chromosome,
        "accession": accession,
        "chr_start": start,
        "chr_stop": stop,
        "strand": strand,
        "chromosome_length": CHROMOSOME_LENGTHS.get(chromosome),
        "sequence_length": len(sequence),
        "sequence_type": "CDS",
        "source": SOURCE_LABEL,
    }


def count() -> int:
    if not os.path.exists(DB_PATH):
        return 0
    conn = sqlite3.connect(DB_PATH)
    try:
        return conn.execute("SELECT COUNT(*) FROM cds").fetchone()[0]
    finally:
        conn.close()


class SequenceIndex:
    """All coding sequences joined into one array, for whole-database scans."""

    def __init__(self, rows):
        self.genes = [
            {"uid": r[0], "symbol": r[1], "protein": r[2], "chromosome": r[3]} for r in rows
        ]
        self.text = "-".join(r[4] for r in rows)
        self.codes = encode(self.text)
        lengths = np.array([len(r[4]) for r in rows], dtype=np.int64)
        self.lengths = lengths
        self.starts = np.concatenate(([0], np.cumsum(lengths + 1)[:-1]))
        self.total_bases = int(lengths.sum())

    def gene_at(self, positions):
        return np.searchsorted(self.starts, positions, side="right") - 1


def get_index():
    """Return the in-memory index, or None when no sequences were imported."""
    global _index
    if _index is None:
        with _index_lock:
            if _index is None and os.path.exists(DB_PATH):
                conn = sqlite3.connect(DB_PATH)
                try:
                    rows = conn.execute(
                        "SELECT gene_id, symbol, protein, chromosome, sequence FROM cds ORDER BY gene_id"
                    ).fetchall()
                finally:
                    conn.close()
                if rows:
                    _index = SequenceIndex(rows)
    return _index
