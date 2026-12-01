from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from helpers import now
from models import DBCustomEmailRecipient, DBUser
from responses import fail, ok

router = APIRouter()

_CATEGORY_LABELS = {
    "product_updates": "how-to-use-the-app and new-feature emails",
    "marketing": "marketing emails",
}


def _resolve_unsubscribe_target(token: str, db: Session):
    """Checks DBUser first (every registered guardian, and any admin-typed
    custom email that happened to match one -- see admin_send_bulk_email),
    then DBCustomEmailRecipient (a hand-typed address with no account at
    all) -- a token only ever matches one of the two tables, never both."""
    user = db.query(DBUser).filter(DBUser.unsubscribe_token == token).first()
    custom_recipient = None if user else db.query(DBCustomEmailRecipient).filter(DBCustomEmailRecipient.unsubscribe_token == token).first()
    return user, custom_recipient


@router.get("/api/email-preferences/unsubscribe")
def check_unsubscribe_link(token: str, category: str = "all", db: Session = Depends(get_db)):
    """Read-only -- validates the token/category so the frontend can show a
    confirmation prompt, but doesn't unsubscribe anyone by itself. This has
    to stay side-effect-free: email security scanners and corporate proxies
    routinely pre-fetch every link in an incoming email (including this
    one) to check for phishing, and a GET that actually unsubscribed
    someone would get silently triggered by that automated prefetch --
    someone who never clicked anything in the email at all ends up
    unsubscribed. See the POST below for the actual action, which only
    ever fires from an explicit button click on the confirmation page."""
    if category not in ("product_updates", "marketing", "all"):
        fail("Unknown email category.", 400)
    user, custom_recipient = _resolve_unsubscribe_target(token, db)
    if not user and not custom_recipient:
        fail("This unsubscribe link is invalid or has already been used.", 404)
    return ok({"category": category})


@router.post("/api/email-preferences/unsubscribe")
def unsubscribe_from_emails(token: str, category: str = "all", db: Session = Depends(get_db)):
    """Public, no auth -- the whole point of a one-click unsubscribe link is
    that it works without signing in. Only ever called from the confirm
    button on the unsubscribe page (see frontend's UnsubscribePage), after
    the GET above has already validated the link -- never automatically on
    page load, see that function's docstring for why. `category` lets a
    specific email's footer link turn off just that category (the two
    opt-ins are collected separately at registration, so revoking one
    shouldn't silently revoke the other); "all" turns off both, for a link
    that doesn't want to make that distinction."""
    if category not in ("product_updates", "marketing", "all"):
        fail("Unknown email category.", 400)
    user, custom_recipient = _resolve_unsubscribe_target(token, db)
    if not user and not custom_recipient:
        fail("This unsubscribe link is invalid or has already been used.", 404)

    ts = now()
    if category in ("product_updates", "all"):
        if user:
            user.product_updates_opt_in = "0"
            user.product_updates_unsubscribed_at = ts
        else:
            custom_recipient.product_updates_suppressed = "1"
    if category in ("marketing", "all"):
        if user:
            user.marketing_opt_in = "0"
            user.marketing_unsubscribed_at = ts
        else:
            custom_recipient.marketing_suppressed = "1"
    db.commit()

    if category == "all":
        message = "You've been unsubscribed from all product-update and marketing emails."
    else:
        message = f"You've been unsubscribed from {_CATEGORY_LABELS[category]}."
    return ok({"message": message, "category": category})
