def test_local_ai_status_endpoint(client):
    res = client.get("/api/chat/ai-status")
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "local"
    assert body["local_ai"]["api_free"] is True
    assert body["local_ai"]["ready"] is True
    assert body["local_ai"]["varieties"] >= 40
    assert body["local_ai"]["diseases"] >= 15
    assert body["local_ai"]["vocabulary_size"] > 500


def test_local_ai_variety_comparison_vi(client):
    res = client.post("/api/chat/generate", json={"message": "So sánh giống KM94 và KM140", "language": "vi"})
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == "local_knowledge"
    assert "KM 94" in data["answer"]
    assert "KM 140" in data["answer"]
    assert "|" in data["answer"]


def test_local_ai_variety_recommendation_cmd(client):
    res = client.post("/api/chat/generate", json={"message": "Giống sắn nào kháng bệnh khảm lá?", "language": "vi"})
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert "Khảm lá" in answer or "CMD" in answer
    assert "|" in answer


def test_local_ai_disease_cwbd_ceratobasidium(client):
    res = client.post("/api/chat/generate", json={"message": "Bệnh chổi rồng trên cây sắn là gì và phòng trừ thế nào?", "language": "vi"})
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert "Ceratobasidium theobromae" in answer
    assert "Chổi rồng" in answer


def test_local_ai_gene_lookup_megbss1(client):
    res = client.post("/api/chat/generate", json={"message": "Gen MeGBSS1 có chức năng gì?", "language": "vi"})
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert "MeGBSS1" in answer
    assert "amylose" in answer.lower() or "tinh bột" in answer.lower()


def test_local_ai_english_response(client):
    res = client.post("/api/chat/generate", json={"message": "Compare KM94 and Rayong 9", "language": "en"})
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert "KM 94" in answer
    assert "Rayong 9" in answer
    assert "Starch" in answer


def test_local_ai_multiturn_followup(client):
    res = client.post(
        "/api/chat/generate",
        json={
            "message": "phòng trừ thế nào?",
            "language": "vi",
            "history": [
                {"role": "user", "content": "Bệnh khảm lá sắn CMD là gì?"},
                {"role": "model", "content": "Bệnh khảm lá sắn do virus SLCMV gây ra."},
            ],
        },
    )
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert "Khảm lá" in answer or "SLCMV" in answer


def test_local_ai_proactive_suggestions_and_symptom_diagnosis(client):
    res = client.post(
        "/api/chat/generate",
        json={"message": "Cây sắn nhà tôi có triệu chứng lá bị xoăn vàng biến dạng và lùn còi", "language": "vi"},
    )
    assert res.status_code == 200
    body = res.json()
    assert "Khảm lá" in body["answer"]
    assert isinstance(body.get("suggestions"), list) and len(body["suggestions"]) >= 2


def test_local_ai_agronomy_and_ppd_deep_knowledge(client):
    res = client.post(
        "/api/chat/generate",
        json={"message": "Hiện tượng chỉ xanh sau thu hoạch PPD là gì và bảo quản củ thế nào?", "language": "vi"},
    )
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert "PPD" in answer
    assert "24" in answer or "scopoletin" in answer.lower()


def test_local_ai_gene_family_mining(client):
    res = client.post(
        "/api/chat/generate",
        json={"message": "Có bao nhiêu gen thuộc họ kháng bệnh thực vật NBS-LRR ở sắn?", "language": "vi"},
    )
    assert res.status_code == 200
    answer = res.json()["answer"]
    assert "gen" in answer.lower()
    assert len(res.json().get("suggestions", [])) >= 2


def test_local_ai_bioinformatics_python_code_generation(client):
    res = client.post(
        "/api/chat/generate",
        json={"message": "Viết code Python Biopython tải trình tự FASTA và tính %GC cho gen sắn", "language": "vi"},
    )
    assert res.status_code == 200
    body = res.json()
    assert "```python" in body["answer"]
    assert "Bio.Seq" in body["answer"]
    assert len(body.get("thinking", [])) >= 1


def test_local_ai_reimann_and_hectare_calculators(client):
    r1 = client.post(
        "/api/chat/generate",
        json={"message": "Cân Reimann 5 kg củ ngoài không khí, cân trong nước được 0.56 kg thì chữ bột bao nhiêu?", "language": "vi"},
    )
    assert r1.status_code == 200
    assert "1.1261" in r1.json()["answer"]

    r2 = client.post(
        "/api/chat/generate",
        json={"message": "Trồng 2.5 ha sắn cần bao nhiêu hom giống và phân bón?", "language": "vi"},
    )
    assert r2.status_code == 200
    assert "27,500" in r2.json()["answer"] or "34,375" in r2.json()["answer"]


def test_local_ai_live_dna_sequence_analyzer_and_chr12(client):
    dna = client.post(
        "/api/chat/generate",
        json={"message": "Phân tích trình tự GGTGATGTTCTTGGAGGACTCCCCCCTGCCATGGCC", "language": "vi"},
    )
    assert dna.status_code == 200
    assert "36 bp" in dna.json()["answer"]
    assert "GC" in dna.json()["answer"]

    chr12 = client.post(
        "/api/chat/generate",
        json={"message": "Nhiễm sắc thể số 12 của cây sắn có bao nhiêu gen?", "language": "vi"},
    )
    assert chr12.status_code == 200
    assert "1,718" in chr12.json()["answer"]
    assert "CMD2" in chr12.json()["answer"]

    gibberish = client.post(
        "/api/chat/generate",
        json={"message": "asdfghjkl qwerty zxcvbn", "language": "vi"},
    )
    assert gibberish.status_code == 200
    assert "chưa tìm thấy" in gibberish.json()["answer"].lower()


def test_cognitive_brain_math_and_open_domain(client, monkeypatch):
    math_res = client.post(
        "/api/chat/generate",
        json={"message": "Tính 158.1 * 1.13 - 136.4", "language": "vi"},
    )
    assert math_res.status_code == 200
    assert "42.253" in math_res.json()["answer"]
    assert "$$" in math_res.json()["answer"]

    # Verify open-domain Wikipedia synthesis & episodic memory without depending on network in CI
    import services.ai_brain as brain_mod

    monkeypatch.setattr(
        brain_mod,
        "_search_wikipedia",
        lambda q, lang="vi": [
            {
                "title": "Quang hợp",
                "extract": "Quang hợp là quá trình thực vật sử dụng năng lượng ánh sáng mặt trời để tổng hợp chất hữu cơ từ CO2 và nước.",
                "url": "https://vi.wikipedia.org/wiki/Quang_hợp",
                "source": "Wikipedia (VI)",
            }
        ],
    )
    monkeypatch.setattr(brain_mod, "_search_europepmc", lambda q: [])

    open_res = client.post(
        "/api/chat/generate",
        json={"message": "Quá trình quang hợp ở thực vật hoạt động như thế nào?", "language": "vi"},
    )
    assert open_res.status_code == 200
    assert "Quang hợp" in open_res.json()["answer"]
    assert "Wikipedia" in open_res.json()["answer"]
