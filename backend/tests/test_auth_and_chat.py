from datetime import timedelta

from core import security


def test_security_hashing_jwt_and_otp():
    hashed = security.get_password_hash("StrongPass!2026")
    assert security.verify_password("StrongPass!2026", hashed) is True
    assert security.verify_password("WrongPass", hashed) is False
    assert security.verify_password("anything", "not-a-valid-bcrypt-hash") is False

    token = security.create_access_token({"sub": "user@example.com"}, timedelta(minutes=5))
    assert isinstance(token, str) and len(token) > 20

    otp = security.generate_otp()
    assert len(otp) == 6 and otp.isdigit()


def test_chat_search_and_generate_offline_fallback(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")

    search = client.post("/api/chat/search", json={"query": "KM94"})
    assert search.status_code == 200
    assert "found" in search.json()

    gen = client.post(
        "/api/chat/generate",
        json={"message": "MeGBSS1", "history": [], "language": "vi"},
    )
    assert gen.status_code == 200
    body = gen.json()
    assert "MeGBSS1" in body["answer"]
    assert body["source"] == "local_knowledge"

    empty = client.post("/api/chat/generate", json={"message": "   ", "history": []})
    assert empty.status_code == 422
