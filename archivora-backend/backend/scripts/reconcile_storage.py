"""Repair Neon <-> R2 drift. Use --dry-run first.
    python -m scripts.reconcile_storage [--dry-run] [--grace-minutes 60]
"""
import argparse
import json

from app.db.session import session_scope
from app.services.storage_reconciliation import reconcile

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--grace-minutes", type=int, default=60)
    args = ap.parse_args()
    with session_scope() as db:
        print(json.dumps(reconcile(db, grace_minutes=args.grace_minutes, dry_run=args.dry_run), indent=2))
