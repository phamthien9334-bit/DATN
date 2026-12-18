"""
Manage which accounts may read the private expression data.

    python scripts/expression_access.py grant user@example.com
    python scripts/expression_access.py revoke user@example.com
    python scripts/expression_access.py list
"""

import argparse
import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.security import load_env_files

load_env_files()

from sqlalchemy import func

from db.database import SessionLocal
from db.models import User
from services import expression_store


def grant(email: str) -> int:
    with SessionLocal() as db:
        user = db.query(User).filter(func.lower(User.email) == email.lower()).first()
        # Only verified accounts: an unverified one may not belong to the email's owner.
        if user is None or user.is_verified != "true":
            print("Lỗi: email này chưa đăng ký hoặc chưa xác thực OTP trên web.")
            return 1
        expression_store.grant_access(user.id, user.email)
    print("Đã cấp quyền.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Quản lý quyền xem dữ liệu biểu hiện gen.")
    parser.add_argument("action", choices=("grant", "revoke", "list"))
    parser.add_argument("email", nargs="?")
    args = parser.parse_args()

    if args.action == "list":
        print("\n".join(expression_store.list_access()) or "Chưa cấp quyền cho tài khoản nào.")
        return 0
    if not args.email:
        parser.error("cần nhập email")
    if args.action == "grant":
        return grant(args.email.strip())
    revoked = expression_store.revoke_access(args.email.strip())
    print("Đã thu hồi quyền." if revoked else "Email này chưa được cấp quyền.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
