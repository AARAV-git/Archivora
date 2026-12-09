"""Create (or promote) the first administrator.
    ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' python -m scripts.create_initial_admin
"""
from __future__ import annotations

import os
import sys

from app.core.security import hash_password
from app.db.session import session_scope
from app.models.enums import UserRole
from app.repositories import user_repository as users


def main() -> int:
    email, password = os.environ.get("ADMIN_EMAIL", "").strip().lower(), os.environ.get("ADMIN_PASSWORD", "")
    if not email or len(password) < 12:
        print("Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters).", file=sys.stderr)
        return 1
    with session_scope() as db:
        user = users.get_by_email(db, email)
        if user:
            user.role = UserRole.ADMIN
            print(f"Promoted existing user {email} to admin.")
        else:
            users.create(db, email=email, password_hash=hash_password(password), display_name="Administrator", role=UserRole.ADMIN)
            print(f"Created admin {email}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
