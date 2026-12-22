from services import advanced_seq_service, primer_designer


GBSS1_SEQ = (
    "ATGGCAGCGACAGAGGTGGCTAATGGAGCAGCAGGAGCAGCATCTCCAGCGGCTGTGGCAACTGCAGCAGCAGCTGCTGG"
    "AGGAACAGTTAGATCAGCTGCAGCTGCAGCAGCAACAGCAGCAGCAGGAGCAGCAGGTTGCTGCTGCAGCTGCATCCTGA"
)


def test_advanced_sequence_service_dna_and_protein():
    dna = advanced_seq_service.analyze_sequence(GBSS1_SEQ, "MeGBSS1", ">MeGBSS1")
    assert dna["type"] == "DNA"
    assert dna["length"] == len(GBSS1_SEQ)
    assert dna["gc_content"] > 50
    assert dna["reverse_complement"].startswith("TCAGGATGC")

    prot = advanced_seq_service.analyze_sequence("MKKLLVVALVLAAGASVQA", "PROT1", ">PROT1")
    assert prot["type"] == "PROTEIN"
    assert prot["molecular_weight"] > 0
    assert prot["isoelectric_point"] > 0


def test_primer_design_service_and_endpoint(client):
    matches = primer_designer.design_primers(
        sequence=GBSS1_SEQ,
        product_min_size=100,
        product_max_size=160,
        primer_min_size=18,
        primer_max_size=24,
        primer_opt_size=20,
        primer_min_tm=55.0,
        primer_max_tm=68.0,
        primer_opt_tm=60.0,
        primer_min_gc=40.0,
        primer_max_gc=65.0,
        max_tm_diff=5.0,
    )
    assert len(matches) > 0

    res = client.post(
        "/api/genes/primer-design",
        json={
            "sequence": GBSS1_SEQ,
            "productMinSize": 100,
            "productMaxSize": 160,
            "primerMinSize": 18,
            "primerMaxSize": 24,
            "primerOptSize": 20,
            "primerMinTm": 55.0,
            "primerMaxTm": 68.0,
            "primerOptTm": 60.0,
            "primerMinGC": 40.0,
            "primerMaxGC": 65.0,
            "maxTmDiff": 5.0,
        },
    )
    assert res.status_code == 200
    assert len(res.json()["matches"]) > 0


def test_blast_and_primer_specificity_endpoints(client):
    # A real fragment of LOC110609003 (MeGBSS1) keeps the test valid for the installed data.
    real = client.get("/api/genes/110609003/fasta").json()["fasta"].split("\n", 1)[1].replace("\n", "")
    blast = client.post("/api/genes/blast", json={"sequence": real[200:320], "max_hits": 5})
    assert blast.status_code == 200
    hits = blast.json()["hits"]
    assert len(hits) >= 1
    assert "LOC110609003" in [hit["gene_name"] for hit in hits]

    spec = client.post(
        "/api/genes/primer-specificity",
        json={
            "forwardPrimer": real[100:122],
            "reversePrimer": real[600:622].translate(str.maketrans("ACGT", "TGCA"))[::-1],
            "targetGeneId": "110609003",
        },
    )
    assert spec.status_code == 200
    assert spec.json()["total_amplicons"] >= 1
    assert spec.json()["on_target_count"] >= 1

    # Duplicate /primer-blast alias should be removed
    legacy = client.post(
        "/api/genes/primer-blast",
        json={
            "forwardPrimer": "ATGGCAGCGACAGAGGTGGCTAAT",
            "reversePrimer": "TCAGGATGCAGCTGCAGCAGCAAC",
        },
    )
    assert legacy.status_code in (404, 405)
