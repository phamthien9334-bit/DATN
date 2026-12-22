"""Download the cassava gene annotation from Ensembl Plants BioMart.

Run from backend/:
    python scripts/import_ensembl_annotation.py

It fills annotation.db (override with ANNOTATION_DB_PATH) with what a gene
report needs: gene location, the NCBI Gene ID that links a Manes locus to this
site's gene records, transcripts with exons, protein sequences, InterPro and
Pfam domains, GO terms and orthologs. The source is the Manihot esculenta v8.1
annotation by DOE-JGI as served by Ensembl Plants. Run it again to refresh.
"""
import csv
import io
import os
import sqlite3
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services import annotation_store  # noqa: E402

MART = "https://plants.ensembl.org/biomart/martservice"
DATASET = "mesculenta_eg_gene"
SPECIES = {
    "athaliana": "Arabidopsis thaliana",
    "osativa": "Oryza sativa Japonica",
    "zmays": "Zea mays",
    "gmax": "Glycine max",
}


def query(attributes):
    attrs = "".join(f'<Attribute name="{a}"/>' for a in attributes)
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE Query>'
        '<Query virtualSchemaName="plants_mart" formatter="TSV" header="0" uniqueRows="1" '
        f'count="" datasetConfigurationVersion="0.6"><Dataset name="{DATASET}" interface="default">{attrs}</Dataset></Query>'
    )
    url = MART + "?" + urllib.parse.urlencode({"query": xml})
    print("Downloading", ", ".join(attributes), flush=True)
    with urllib.request.urlopen(url, timeout=600) as response:
        text = response.read().decode("utf-8")
    if text.lstrip().startswith("Query ERROR"):
        raise RuntimeError(text[:300])
    rows = list(csv.reader(io.StringIO(text), delimiter="\t", quoting=csv.QUOTE_NONE))
    print(f"  {len(rows):,} rows", flush=True)
    return rows


def integer(value):
    return int(value) if value not in ("", None) else None


def load_proteins(conn):
    """Sequence queries return no ID columns in TSV, so they come as FASTA with the IDs in the header."""
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE Query>'
        '<Query virtualSchemaName="plants_mart" formatter="FASTA" header="0" uniqueRows="1" count="" '
        f'datasetConfigurationVersion="0.6"><Dataset name="{DATASET}" interface="default">'
        '<Attribute name="peptide"/><Attribute name="ensembl_gene_id"/><Attribute name="ensembl_transcript_id"/>'
        '</Dataset></Query>'
    )
    print("Downloading protein sequences", flush=True)
    rows, header, parts = [], None, []

    def flush():
        sequence = "".join(parts).replace("*", "")
        if header and sequence and "unavailable" not in sequence:
            gene_id, transcript = header
            rows.append((annotation_store.normalize_gene_id(gene_id), transcript, sequence))

    with urllib.request.urlopen(MART + "?" + urllib.parse.urlencode({"query": xml}), timeout=1800) as response:
        for raw in response:
            line = raw.decode("utf-8").strip()
            if line.startswith(">"):
                flush()
                ids = line[1:].split("|")
                header, parts = (ids[0], ids[1]) if len(ids) >= 2 else None, []
            else:
                parts.append(line)
    flush()
    print(f"  {len(rows):,} proteins", flush=True)
    conn.execute("DELETE FROM protein")
    conn.executemany("INSERT OR IGNORE INTO protein VALUES (?,?,?)", rows)
    conn.commit()


def main():
    if "--proteins-only" in sys.argv:
        with sqlite3.connect(annotation_store.db_path()) as conn:
            load_proteins(conn)
        return

    path = annotation_store.db_path()
    tmp = path + ".new"
    if os.path.exists(tmp):
        os.remove(tmp)
    conn = sqlite3.connect(tmp)
    annotation_store.create_schema(conn)

    genes = {}
    for gene_id, chromosome, start, end, strand, description, transcripts in query(
        ["ensembl_gene_id", "chromosome_name", "start_position", "end_position", "strand", "description", "transcript_count"]
    ):
        genes[gene_id] = (annotation_store.normalize_gene_id(gene_id), gene_id, chromosome, integer(start), integer(end), integer(strand), description, integer(transcripts))
    conn.executemany("INSERT INTO gene VALUES (?,?,?,?,?,?,?,?,NULL)", genes.values())

    entrez = {}
    for gene_id, uid in query(["ensembl_gene_id", "entrezgene_id"]):
        if uid and gene_id in genes:
            entrez.setdefault(gene_id, uid)
    conn.executemany("UPDATE gene SET ncbi_uid = ? WHERE gene_id = ?", [(uid, genes[g][1]) for g, uid in entrez.items()])

    conn.executemany("INSERT OR IGNORE INTO pfam VALUES (?,?)", [
        (genes[g][0], p) for g, p in query(["ensembl_gene_id", "pfam"]) if p and g in genes
    ])
    conn.executemany("INSERT OR IGNORE INTO interpro VALUES (?,?,?,?)", [
        (genes[g][0], i, short, desc) for g, i, short, desc in query(
            ["ensembl_gene_id", "interpro", "interpro_short_description", "interpro_description"]
        ) if i and g in genes
    ])
    conn.executemany("INSERT OR IGNORE INTO go VALUES (?,?,?,?)", [
        (genes[g][0], go, name, domain) for g, go, name, domain in query(
            ["ensembl_gene_id", "go_id", "name_1006", "namespace_1003"]
        ) if go and g in genes
    ])

    for code, label in SPECIES.items():
        try:
            rows = query(["ensembl_gene_id", f"{code}_eg_homolog_ensembl_gene", f"{code}_eg_homolog_associated_gene_name",
                          f"{code}_eg_homolog_orthology_type", f"{code}_eg_homolog_perc_id"])
        except (RuntimeError, OSError) as error:
            print(f"  skipped {label}: {error}")
            continue
        conn.executemany("INSERT OR IGNORE INTO ortholog VALUES (?,?,?,?,?,?)", [
            (genes[g][0], label, target, name, kind, float(pid) if pid else None)
            for g, target, name, kind, pid in rows if target and g in genes
        ])

    # The canonical flag lives on another BioMart attribute page, so it is fetched apart.
    canonical = {tx for _, tx, flag in query(["ensembl_gene_id", "ensembl_transcript_id", "transcript_is_canonical"]) if flag == "1"}
    conn.executemany("INSERT OR IGNORE INTO exon VALUES (?,?,?,?,?,?,?,?)", [
        (genes[g][0], tx, int(tx in canonical), integer(start), integer(end), integer(rank), integer(cds_start), integer(cds_end))
        for g, tx, start, end, rank, cds_start, cds_end in query(
            ["ensembl_gene_id", "ensembl_transcript_id", "exon_chrom_start", "exon_chrom_end",
             "rank", "genomic_coding_start", "genomic_coding_end"]
        ) if g in genes
    ])
    load_proteins(conn)

    conn.execute("INSERT INTO meta VALUES ('source', 'Ensembl Plants, Manihot esculenta v8.1 annotation by DOE-JGI')")
    conn.execute("INSERT INTO meta VALUES ('assembly', 'M.esculenta_v8')")
    conn.commit()
    for table in ("gene", "pfam", "interpro", "go", "ortholog", "exon", "protein"):
        print(f"{table}: {conn.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]:,}")
    conn.close()
    os.replace(tmp, path)
    print("Wrote", path)


if __name__ == "__main__":
    main()
