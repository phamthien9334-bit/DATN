"""
document_store.py - Library PDFs stored on this server.

The files are fetched by scripts/download_drive_documents.py and named after
their Google Drive ID, which is also how the catalogue refers to them.
"""

import os
import re
from pathlib import Path

# Drive IDs are letters, digits, "-" and "_". Anything else is never a file here.
_FILE_ID = re.compile(r"^[A-Za-z0-9_-]{20,80}$")


def directory() -> Path:
    default = Path(__file__).resolve().parents[1] / "documents"
    return Path(os.getenv("DOCUMENTS_DIR", "").strip() or default)


def path_for(file_id: str) -> Path:
    if not _FILE_ID.match(file_id):
        raise ValueError("invalid document id")
    return directory() / f"{file_id}.pdf"


def find(file_id: str):
    """Return the stored file for this ID, or None when it is invalid or not downloaded."""
    try:
        path = path_for(file_id)
    except ValueError:
        return None
    return path if path.is_file() else None
