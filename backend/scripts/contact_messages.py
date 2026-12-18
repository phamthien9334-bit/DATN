"""Print the messages sent through the contact form, newest first.

    python scripts/contact_messages.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.stdout.reconfigure(encoding="utf-8")

from core.security import load_env_files

load_env_files()

from db.database import Base, SessionLocal, engine
from db.models import ContactMessage

Base.metadata.create_all(bind=engine)
with SessionLocal() as db:
    messages = db.query(ContactMessage).order_by(ContactMessage.id.desc()).all()
    for item in messages:
        print(f"[{item.created_at:%Y-%m-%d %H:%M}] {item.name} <{item.email}>\n{item.subject}\n{item.message}\n" + "-" * 60)
    print(f"{len(messages)} messages")
