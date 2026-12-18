"""Run from backend/: python -m unittest discover tests"""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

_TMP = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_TMP.name}/users.db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.routers import auth, contact
from db.database import Base, SessionLocal, engine
from db.models import ContactMessage


class AccountTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        app = FastAPI()
        app.include_router(auth.router)
        app.include_router(contact.router)
        cls.client = TestClient(app)

    def setUp(self):
        for limit in (auth._failed_logins, auth._failed_logins_by_ip, auth._failed_otps,
                      auth._codes_per_email, auth._codes_per_ip, contact._messages_per_visitor):
            limit.clear()

    def register(self, email, password):
        with patch.object(auth, "send_otp_email", return_value=True) as sent:
            response = self.client.post("/api/auth/register", json={"email": email, "password": password})
        return response, sent.call_args.args[1] if sent.called else None

    def verify(self, email, code, password):
        return self.client.post("/api/auth/verify", json={"email": email, "otp_code": code, "password": password})

    def login(self, email, password):
        return self.client.post("/api/auth/login", data={"username": email, "password": password})

    def test_short_password_is_rejected(self):
        self.assertEqual(self.register("short@example.com", "")[0].status_code, 422)
        self.assertEqual(self.register("short@example.com", "12345")[0].status_code, 422)

    def test_password_given_with_the_code_is_the_one_that_works(self):
        self.register("owner@example.com", "stranger-password")
        _, code = self.register("owner@example.com", "owner-password")
        self.assertEqual(self.verify("owner@example.com", code, "owner-password").status_code, 200)
        self.assertEqual(self.login("owner@example.com", "stranger-password").status_code, 401)
        self.assertEqual(self.login("owner@example.com", "owner-password").status_code, 200)

    def test_code_stops_working_after_five_wrong_guesses(self):
        _, code = self.register("guess@example.com", "secret-password")
        for _ in range(auth.MAX_OTP_ATTEMPTS):
            self.assertEqual(self.verify("guess@example.com", "000000", "secret-password").status_code, 400)
        self.assertEqual(self.verify("guess@example.com", code, "secret-password").status_code, 400)

    def test_repeated_wrong_passwords_are_blocked(self):
        statuses = [self.login("nobody@example.com", "wrong").status_code for _ in range(9)]
        self.assertEqual(statuses, [401] * 8 + [429])

    def forgot(self, email):
        with patch.object(auth, "send_otp_email", return_value=True) as sent:
            response = self.client.post("/api/auth/forgot-password", json={"email": email})
        return response, sent.call_args.args[1] if sent.called else None

    def reset(self, email, code, password):
        return self.client.post("/api/auth/reset-password", json={"email": email, "otp_code": code, "password": password})

    def test_email_case_does_not_matter(self):
        _, code = self.register("Mixed.Case@Example.com", "case-password")
        self.assertEqual(self.verify("mixed.case@example.com", code, "case-password").status_code, 200)
        self.assertEqual(self.login("MIXED.CASE@EXAMPLE.COM", "case-password").status_code, 200)
        self.assertEqual(self.register("mixed.case@example.com", "other-password")[0].status_code, 400)

    def test_forgotten_password_can_be_reset_with_the_emailed_code(self):
        _, code = self.register("forgetful@example.com", "old-password")
        self.verify("forgetful@example.com", code, "old-password")
        response, code = self.forgot("forgetful@example.com")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.reset("forgetful@example.com", "000000", "new-password").status_code, 400)
        self.assertEqual(self.reset("forgetful@example.com", code, "new-password").status_code, 200)
        self.assertEqual(self.login("forgetful@example.com", "old-password").status_code, 401)
        self.assertEqual(self.login("forgetful@example.com", "new-password").status_code, 200)
        # A code works once.
        self.assertEqual(self.reset("forgetful@example.com", code, "third-password").status_code, 400)

    def test_forgot_password_does_not_reveal_who_is_registered(self):
        _, code = self.register("known@example.com", "known-password")
        self.verify("known@example.com", code, "known-password")
        known, sent_known = self.forgot("known@example.com")
        unknown, sent_unknown = self.forgot("unknown@example.com")
        self.assertEqual(known.json(), unknown.json())
        self.assertIsNotNone(sent_known)
        self.assertIsNone(sent_unknown)

    def test_unverified_account_cannot_use_password_reset(self):
        self.register("pending@example.com", "pending-password")
        self.assertIsNone(self.forgot("pending@example.com")[1])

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
