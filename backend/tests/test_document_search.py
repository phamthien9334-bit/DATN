import sqlite3

import pytest

from api.routers import chat
from services import document_search


@pytest.fixture
def index(tmp_path, monkeypatch):
    path = tmp_path / "index.db"
    monkeypatch.setenv("DOCUMENT_INDEX_PATH", str(path))
    conn = sqlite3.connect(path)
    conn.executescript(document_search.SCHEMA)
    rows = [
        ("Whiteflies spread cassava mosaic disease between plants.", "Pests A", "f" * 20 + "a", 5),
        ("Whiteflies are controlled with clean planting material.", "Pests A", "f" * 20 + "a", 6),
        ("Whiteflies were counted at three sites.", "Pests A", "f" * 20 + "a", 7),
        ("Starch is extracted from the roots by washing and sieving.", "Starch B", "f" * 20 + "b", 2),
    ]
    for text, title, file_id, page in rows:
        conn.execute("INSERT INTO passage (text, title, file_id, page) VALUES (?,?,?,?)", (text, title, file_id, page))
    conn.execute("INSERT INTO document VALUES (?,?,?,?,?,?)", ("f" * 20 + "a", "Pests A", "Pests", 2002, 10, 3))
    conn.execute("INSERT INTO document VALUES (?,?,?,?,?,?)", ("f" * 20 + "b", "Starch B", "Starch", 2008, 10, 1))
    conn.commit()
    conn.close()


def test_search_ranks_by_topic_and_limits_each_document(index):
    hits = document_search.search("how are whiteflies controlled", limit=5)
    assert hits[0]["page"] == 6
    # Three passages match in the first document, but only two are returned.
    assert sum(1 for hit in hits if hit["title"] == "Pests A") == document_search.MAX_PER_DOCUMENT

    assert document_search.search("starch roots")[0]["title"] == "Starch B"


def test_search_ignores_empty_stopword_and_operator_queries(index):
    assert document_search.search("") == []
    assert document_search.search("the of and") == []
    # FTS5 operators in user text are plain words, not syntax.
    assert document_search.search('"unbalanced NEAR( AND') == []


def test_only_cited_passages_become_sources():
    found = {
        ("a", 1, "x"): {"n": 1, "file_id": "a", "page": 1, "title": "A", "year": 2000, "text": "x"},
        ("b", 4, "y"): {"n": 2, "file_id": "b", "page": 4, "title": "B", "year": 2001, "text": "y"},
    }
    sources = chat._cited_sources("Claim one [2]. Claim two [2].", found)
    assert [(s["n"], s["file_id"], s["page"]) for s in sources] == [(2, "b", 4)]
    assert chat._cited_sources("No citations here.", found) == []
    # Several numbers in one pair of brackets are all cited.
    assert [s["n"] for s in chat._cited_sources("Both agree [1, 2].", found)] == [1, 2]
    # Numbers outside brackets are not citations.
    assert chat._cited_sources("Planted 2 fields in 1 year.", found) == []


def test_without_a_model_the_assistant_shows_library_passages(index, client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    res = client.post("/api/chat/generate", json={"message": "starch extraction roots", "language": "en"})
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "local_knowledge"
    assert body["sources"] and body["sources"][0]["file_id"].endswith("b")
