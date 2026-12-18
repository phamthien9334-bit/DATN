"""Import real cassava coding sequences from NCBI RefSeq into gene_sequences.db.

    python scripts/import_cds.py                 # download from NCBI, then import
    python scripts/import_cds.py --dir D:/ncbi   # use files already downloaded

The files are checked against the MD5 sums published by NCBI.
"""

import argparse
import gzip
import hashlib
import os
import re
import sqlite3
import sys
import tempfile
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from services import sequence_store

ASSEMBLY = "GCF_001659605.2_M.esculenta_v8"
BASE_URL = f"https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/001/659/605/{ASSEMBLY}"
CDS_FILE = f"{ASSEMBLY}_cds_from_genomic.fna.gz"
FIRST_CHROMOSOME = 35161  # NC_035161 is chromosome 1 and NC_035178 chromosome 18


def fetch(name: str, folder: Path) -> Path:
    path = folder / name
    if not path.exists():
        print(f"Downloading {name} ...")
        with requests.get(f"{BASE_URL}/{name}", stream=True, timeout=60) as response:
            response.raise_for_status()
            with open(path, "wb") as out:
                for chunk in response.iter_content(1 << 20):
                    out.write(chunk)
    return path


def check_md5(path: Path, sums: Path) -> None:
    expected = next(
        (line.split()[0] for line in sums.read_text().splitlines() if line.endswith(f"/{path.name}")), None
    )
    actual = hashlib.md5(path.read_bytes()).hexdigest()
    if actual != expected:
        raise SystemExit(f"{path.name} is damaged or incomplete; delete it and run again.")


def read_fasta(path: Path):
    header, parts = None, []
    with gzip.open(path, "rt", encoding="ascii") as handle:
        for line in handle:
            if line.startswith(">"):
                if header:
                    yield header, "".join(parts)
                header, parts = line[1:].strip(), []
            else:
                parts.append(line.strip().upper())
    if header:
        yield header, "".join(parts)


def chromosome_of(accession: str) -> str:
    match = re.match(r"NC_0*(\d+)\.", accession)
    number = int(match.group(1)) - FIRST_CHROMOSOME + 1 if match else 0
    return str(number) if 1 <= number <= 18 else "Unplaced"


def parse(header: str, sequence: str):
    fields = dict(re.findall(r"\[(\w+)=(.*?)\](?= \[|$)", header))
    gene = re.search(r"GeneID:(\d+)", fields.get("db_xref", ""))
    accession = re.match(r"lcl\|(.+?)_cds_", header)
    if not gene or not accession or not sequence or "pseudo" in fields:
        return None
    positions = [int(n) for n in re.findall(r"\d+", fields["location"])]
    return (
        gene.group(1),
        fields.get("gene", f"LOC{gene.group(1)}"),
        fields.get("protein_id", ""),
        fields.get("protein", ""),
        accession.group(1),
        chromosome_of(accession.group(1)),
        "-" if fields["location"].startswith("complement") else "+",
        min(positions),
        max(positions),
        sequence,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, help="folder that holds, or will receive, the NCBI files")
    args = parser.parse_args()

    with tempfile.TemporaryDirectory() as temp:
        folder = args.dir or Path(temp)
        folder.mkdir(parents=True, exist_ok=True)
        cds_path = fetch(CDS_FILE, folder)
        check_md5(cds_path, fetch("md5checksums.txt", folder))

        longest = {}
        for header, sequence in read_fasta(cds_path):
            row = parse(header, sequence)
            if row and (row[0] not in longest or len(sequence) > len(longest[row[0]][-1])):
                longest[row[0]] = row

    if not longest:
        raise SystemExit("No coding sequences were found in the file.")

    target = Path(sequence_store.DB_PATH)
    temporary = target.with_suffix(".tmp.db")
    temporary.unlink(missing_ok=True)
    conn = sqlite3.connect(temporary)
    conn.execute(
        "CREATE TABLE cds (gene_id TEXT PRIMARY KEY, symbol TEXT, protein_id TEXT, protein TEXT, "
        "accession TEXT, chromosome TEXT, strand TEXT, start INTEGER, stop INTEGER, sequence TEXT NOT NULL)"
    )
    conn.executemany("INSERT INTO cds VALUES (?,?,?,?,?,?,?,?,?,?)", longest.values())
    conn.commit()
    conn.close()
    os.replace(temporary, target)
    print(f"Imported {len(longest)} genes into {target}")


if __name__ == "__main__":
    main()
