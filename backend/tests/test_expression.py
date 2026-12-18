"""Run from backend/: python -m unittest discover tests"""

import os
import sys
import tempfile
import unittest
from pathlib import Path

_TMP = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP.name}/users.db"
os.environ["EXPRESSION_DB_PATH"] = f"{_TMP.name}/expression.db"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.routers import expression
from core.security import create_access_token
from db.database import Base, SessionLocal, engine
from db.models import User
from scripts.import_expression import load_rows
from services import expression_store

HEADER = "gene,FEC,fibrous root,lateral bud,leaf,mid vein,OES,petiole,ram,SAM,stem,storage root\n"
URL = "/api/expression/Manes.99G000001"


class ExpressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        with SessionLocal() as db:
            for name in ("approved", "other"):
                db.add(User(id=name, email=f"{name}@example.com", hashed_password="x", is_verified="true"))
            db.commit()
        expression_store.grant_access("approved", "approved@example.com")
        app = FastAPI()
        app.include_router(expression.router)
        cls.client = TestClient(app)

    def setUp(self):
        expression_store.replace_all(self.load("Manes.99G000001,1,2,3,4,5,6,7,8,9,10,\n"), "TPM")

    def load(self, body, header=HEADER):
        path = Path(_TMP.name) / "input.csv"
        path.write_text(header + body, encoding="utf-8")
        return load_rows(str(path))

    def get(self, url=URL, name=None):
        headers = {"Authorization": f"Bearer {create_access_token({'sub': f'{name}@example.com'})}"} if name else {}
        return self.client.get(url, headers=headers)

    def test_requires_login_and_grant(self):
        self.assertEqual(self.get().status_code, 401)
        self.assertEqual(self.get(name="other").status_code, 403)
        # Unknown genes answer the same way, so gene presence does not leak.
        self.assertEqual(self.get("/api/expression/nope", "other").status_code, 403)

    def test_returns_every_tissue_for_id_variants(self):
        for gene in ("Manes.99G000001", "manes_99g000001", "Manes.99G000001.1"):
            res = self.get(f"/api/expression/{gene}", "approved")
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.headers["cache-control"], "no-store")
            values = {item["tissue"]: item["value"] for item in res.json()["values"]}
            self.assertEqual(list(values), list(expression_store.TISSUES))
            self.assertEqual((values["FEC"], values["RAM"], values["storage root"]), (1, 8, None))
        self.assertEqual(self.get("/api/expression/Manes.99G000002", "approved").status_code, 404)

    def test_revoke(self):
        expression_store.grant_access("other", "other@example.com")
        self.assertEqual(self.get(name="other").status_code, 200)
        self.assertTrue(expression_store.revoke_access("OTHER@example.com"))
        self.assertEqual(self.get(name="other").status_code, 403)

    def test_import_errors_do_not_print_data(self):
        row = "Manes.99G000003,1,2,3,4,5,6,7,8,9,10,11\n"
        for body in (row + row, row.replace(",5,", ",secret,"), row.replace("Manes.99G000003", "")):
            with self.assertRaises(ValueError) as caught:
                self.load(body)
            self.assertNotIn("secret", str(caught.exception))
            self.assertNotIn("99G000003", str(caught.exception))
        with self.assertRaises(ValueError):
            self.load("x,1\n", "gene,FEC\n")


if __name__ == "__main__":
    unittest.main()
