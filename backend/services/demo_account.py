"""Shared demo account that visitors can use to try the site without registering.

Outside production it is on by default with the credentials below. In production
it is created only when DEMO_ACCOUNT_EMAIL and DEMO_ACCOUNT_PASSWORD are both set.
Set DEMO_ACCOUNT_ENABLED=false to turn it off everywhere.

The demo account may also view the private gene expression data, so visitors
can try that panel. Its password is shown on the login page, which makes that
data readable by anyone. Set DEMO_ACCOUNT_EXPRESSION_ACCESS=false to keep it
private again: the access is then removed at the next start.
"""
import logging
import os
import uuid

from core.security import get_password_hash, verify_password
from db.database import SessionLocal
from db.models import User
from services import expression_store

logger = logging.getLogger(__name__)

DEFAULT_EMAIL = "demo@cassavahub.vn"
DEFAULT_PASSWORD = "CassavaDemo2026"


def _is_off(name: str, default: str) -> bool:
    return os.getenv(name, default).strip().lower() in ("0", "false", "no", "off")


def get_demo_credentials() -> dict | None:
    """Return {"email", "password"} when the demo account is enabled, else None."""
    if _is_off("DEMO_ACCOUNT_ENABLED", "true"):
        return None

    email = os.getenv("DEMO_ACCOUNT_EMAIL", "").strip()
    password = os.getenv("DEMO_ACCOUNT_PASSWORD", "").strip()
    is_production = os.getenv("ENV", "development").strip().lower() == "production"

    if not (email and password):
        if is_production:
            return None
        email, password = DEFAULT_EMAIL, DEFAULT_PASSWORD

    return {"email": email.lower(), "password": password}


def ensure_demo_account() -> None:
    """Create the demo user, or reset it to the configured password, verified."""
    credentials = get_demo_credentials()
    if credentials is None:
        return

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == credentials["email"]).first()
        if user is None:
            db.add(User(
                id=str(uuid.uuid4()),
                email=credentials["email"],
                hashed_password=get_password_hash(credentials["password"]),
                is_verified="true",
                role="trial",
            ))
            logger.info("Created demo account %s", credentials["email"])
        else:
            if not verify_password(credentials["password"], user.hashed_password):
                user.hashed_password = get_password_hash(credentials["password"])
            user.is_verified = "true"
        db.commit()
        user = db.query(User).filter(User.email == credentials["email"]).first()
        if _is_off("DEMO_ACCOUNT_EXPRESSION_ACCESS", "true"):
            expression_store.revoke_access(credentials["email"])
        else:
            expression_store.grant_access(user.id, user.email)
    except Exception:
        db.rollback()
        logger.exception("Could not create the demo account")
    finally:
        db.close()
