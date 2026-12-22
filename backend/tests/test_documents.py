def test_document_is_served_inline_or_as_download(client, tmp_path, monkeypatch):
    monkeypatch.setenv("DOCUMENTS_DIR", str(tmp_path))
    file_id = "1Zqgw6Ae45ZPhV31qx-hHdbXIY1-Vl3sI"
    (tmp_path / f"{file_id}.pdf").write_bytes(b"%PDF-1.4 test")

    inline = client.get(f"/api/documents/{file_id}")
    assert inline.status_code == 200
    assert inline.headers["content-type"] == "application/pdf"
    assert inline.headers["content-disposition"].startswith("inline")
    assert inline.content == b"%PDF-1.4 test"

    assert client.head(f"/api/documents/{file_id}").status_code == 200

    download = client.get(f"/api/documents/{file_id}?download=true&name=Cassava%20in%20Asia")
    assert download.headers["content-disposition"].startswith("attachment")
    # Starlette percent-encodes the name, so a title with spaces survives intact.
    assert "Cassava%20in%20Asia.pdf" in download.headers["content-disposition"]


def test_document_rejects_unknown_and_unsafe_ids(client, tmp_path, monkeypatch):
    monkeypatch.setenv("DOCUMENTS_DIR", str(tmp_path))
    (tmp_path / "secret.pdf").write_bytes(b"%PDF-1.4 secret")

    assert client.get("/api/documents/1Zqgw6Ae45ZPhV31qx-hHdbXIY1-Vl3sI").status_code == 404
    assert client.get("/api/documents/secret").status_code == 404
    assert client.head("/api/documents/1Zqgw6Ae45ZPhV31qx-hHdbXIY1-Vl3sI").status_code == 404
    assert client.get("/api/documents/..%2F..%2Fsecret").status_code == 404
