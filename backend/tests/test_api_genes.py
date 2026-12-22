import io


def test_status_endpoint(client):
    res = client.get("/api/status")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_gene_stats_and_chromosomes(client):
    stats = client.get("/api/genes/stats")
    assert stats.status_code == 200
    assert stats.json()["total_genes_indexed"] >= 36000

    chroms = client.get("/api/genes/chromosomes")
    assert chroms.status_code == 200
    assert len(chroms.json()) >= 18


def test_genes_pagination_and_search(client):
    page = client.get("/api/genes/all?page=1&limit=10")
    assert page.status_code == 200
    body = page.json()
    assert len(body["genes"]) == 10
    assert body["total"] >= 36000

    search = client.get("/api/genes/search?q=MeGBSS1&field=all&limit=5")
    assert search.status_code == 200
    results = search.json()
    assert len(results) >= 1
    assert results[0]["uid"] == "110609003"  # MeGBSS1 is an alias of LOC110609003


def test_gene_details_fasta_analyze_and_domains(client):
    detail = client.get("/api/genes/MeGBSS1")
    assert detail.status_code == 200
    assert detail.json()["chromosome"] == "2"

    missing = client.get("/api/genes/NON_EXISTENT_GENE_XYZ_999")
    assert missing.status_code == 404

    fasta = client.get("/api/genes/MeGBSS1/fasta")
    assert fasta.status_code == 200
    assert fasta.json()["fasta"].startswith(">")

    analyzed = client.get("/api/genes/MeGBSS1/analyze")
    assert analyzed.status_code == 200
    data = analyzed.json()
    assert data["type"] == "DNA"
    assert data["length"] > 0
    assert 0 < data["gc_content"] < 100

    domains = client.get("/api/genes/MeGBSS1/domains")
    # Domains come from NCBI live, so an upstream outage (502) is acceptable here.
    assert domains.status_code in (200, 502)
    if domains.status_code == 200:
        assert "domains" in domains.json()


def test_duplicate_gene_routes_removed(client):
    assert client.get("/api/genes/ncbi/MeGBSS1").status_code == 404
    assert client.get("/api/genes/MeGBSS1/ncbi").status_code == 404
    assert client.get("/api/genes/domains/MeGBSS1").status_code == 404
    assert client.post("/api/sequence/analyze", json={"sequence": "ATGC"}).status_code == 404
    assert client.post("/api/genes/sequence/analyze", json={"sequence": "ATGC"}).status_code in (404, 405)
    assert client.post("/api/genes/analyze", json={"sequence": "ATGC"}).status_code in (404, 405)


def test_custom_sequence_analysis_and_bulk_fasta(client):
    dna = client.post("/api/genes/analyze-sequence", json={"sequence": "ATGGCAGCGACAGAGGTGGCTAAT"})
    assert dna.status_code == 200
    body = dna.json()
    assert body["type"] == "DNA"
    assert body["length"] == 24
    assert body["rna_transcript"] == "AUGGCAGCGACAGAGGUGGCUAAU"

    bulk = client.post("/api/workspace/bulk-fasta", json={"gene_ids": ["MeGBSS1", "MeCMD2"]})
    assert bulk.status_code == 200
    assert len(bulk.json()["results"]) == 2
    assert all(item["fasta"].startswith(">") for item in bulk.json()["results"])


def test_analyze_gene_file_upload(client):
    csv_bytes = b"gene_id,expression\n110616119,12.5\n110615873,8.1\n"
    res = client.post(
        "/api/genes/analyze-file",
        files={"file": ("sample.csv", io.BytesIO(csv_bytes), "text/csv")},
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["total_rows"] == 2
    assert payload["detected_count"] >= 2

    bad = client.post(
        "/api/genes/analyze-file",
        files={"file": ("notes.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert bad.status_code == 400


def test_batch_lookup_resolves_mixed_identifiers(client):
    res = client.post("/api/genes/batch-lookup", json={"queries": ["MeGBSS1", "110609003", "NOT_A_GENE_XYZ", "megbss1", " "]})
    assert res.status_code == 200
    body = res.json()
    # The duplicate and the blank entry are dropped.
    assert body["total"] == 3
    assert body["found"] == 2
    by_query = {row["query"]: row for row in body["rows"]}
    assert by_query["MeGBSS1"]["uid"] == by_query["110609003"]["uid"] == "110609003"
    assert by_query["NOT_A_GENE_XYZ"]["found"] is False


def test_batch_lookup_rejects_empty_and_oversized_lists(client):
    assert client.post("/api/genes/batch-lookup", json={"queries": []}).status_code == 422
    assert client.post("/api/genes/batch-lookup", json={"queries": ["a"] * 201}).status_code == 422


def test_gene_report_combines_summary_annotation_and_structure(client):
    from services import annotation_store
    import pytest

    if not annotation_store.is_available():
        pytest.skip("annotation.db is not installed")

    # An NCBI Gene ID and its Manes locus must open the same report.
    by_ncbi = client.get("/api/genes/110609003/report")
    assert by_ncbi.status_code == 200
    annotation = by_ncbi.json()["annotation"]
    assert annotation["gene_id"] == "Manes.02G001000"
    assert annotation["chromosome"] == "2"
    assert annotation["transcripts"] and annotation["transcripts"][0]["exons"]
    assert annotation["start"] < annotation["end"]

    by_locus = client.get("/api/genes/Manes.02G001000/report")
    assert by_locus.status_code == 200
    assert by_locus.json()["annotation"]["ncbi_uid"] == "110609003"

    assert client.get("/api/genes/NOT_A_GENE_XYZ_999/report").status_code == 404


def test_suggest_matches_names_ids_and_loci(client):
    names = client.get("/api/genes/suggest?q=SWEET")
    assert names.status_code == 200
    found = names.json()["suggestions"]
    assert found and all(item["kind"] == "gene" for item in found)

    by_id = client.get("/api/genes/suggest?q=1106090").json()["suggestions"]
    assert any(item["uid"] == "110609003" for item in by_id)

    # One character is too little to suggest anything, and wildcards are plain text.
    assert client.get("/api/genes/suggest?q=g").json()["suggestions"] == []
    assert client.get("/api/genes/suggest?q=%25%25").json()["suggestions"] == []

    from services import annotation_store
    if annotation_store.is_available():
        loci = client.get("/api/genes/suggest?q=Manes.02G0010").json()["suggestions"]
        assert loci and loci[0]["kind"] == "locus" and loci[0]["value"].startswith("Manes.02G0010")
