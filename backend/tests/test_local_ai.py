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
