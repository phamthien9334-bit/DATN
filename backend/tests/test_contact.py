"""Run from backend/: python -m unittest discover tests"""

import os
import sys
import tempfile
import unittest
from pathlib import Path

_TMP = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_TMP.name}/contact.db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.routers import contact
from db.database import Base, SessionLocal, engine
from db.models import ContactMessage


class ContactTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        app = FastAPI()
        app.include_router(contact.router)
        cls.client = TestClient(app)

    def setUp(self):
        contact._messages_per_visitor.clear()

    def test_contact_message_is_stored_and_limited(self):
        body = {"name": "Lan", "email": "lan@example.com", "subject": "Hỏi giống", "message": "HN5 ở đâu?"}
        self.assertEqual(self.client.post("/api/contact", json=body).status_code, 201)
        with SessionLocal() as db:
            self.assertEqual(db.query(ContactMessage).filter_by(email="lan@example.com").one().message, "HN5 ở đâu?")
        self.assertEqual(self.client.post("/api/contact", json={**body, "message": "  "}).status_code, 422)
        statuses = [self.client.post("/api/contact", json=body).status_code for _ in range(5)]
        self.assertEqual(statuses, [201] * 4 + [429])


if __name__ == "__main__":
    unittest.main()
