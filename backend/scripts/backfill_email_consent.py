"""One-time backfill: opt every existing guardian (primary or co-guardian)
into BOTH product-update and marketing emails, and give anyone missing an
unsubscribe_token one -- a deliberate retroactive subscribe, requested
directly by the product owner for the current (small) user base, done
before the consent checkboxes existed. Every registration from here on
captures a real, unchecked-by-default choice (see register_finalize /
google_complete) -- this script only touches accounts that predate that.

Never generates a fake email -- an account with no email on file is opted
in but simply can't be reached (every send already filters on
DBUser.email.isnot(None)), so nothing breaks either way.

Safe to re-run -- already-opted-in rows with a token are skipped.

Run from the backend/ directory so sibling imports resolve:

    cd backend
    python scripts/backfill_email_consent.py            # local dev DB
    DATABASE_URL=... python scripts/backfill_email_consent.py   # production
"""
import os
import sys
from uuid import uuid4

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import SessionLocal  # noqa: E402
from models import DBUser  # noqa: E402


def backfill():
    db = SessionLocal()
    updated = 0
    try:
        guardians = db.query(DBUser).filter(DBUser.role == "guardian").all()
        print(f"Found {len(guardians)} guardian/co-guardian account(s).")

        for u in guardians:
            changed = False
            if u.product_updates_opt_in != "1":
                u.product_updates_opt_in = "1"
                changed = True
            if u.marketing_opt_in != "1":
                u.marketing_opt_in = "1"
                changed = True
            if not u.unsubscribe_token:
                u.unsubscribe_token = str(uuid4())
                changed = True
            if changed:
                db.commit()
                updated += 1
                print(f"  subscribed {u.username} <{u.email or 'no email on file'}>")
    finally:
        db.close()

    print(f"\nDone. updated={updated}")


if __name__ == "__main__":
    backfill()
