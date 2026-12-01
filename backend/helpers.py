import random
import re
from datetime import date, datetime, timedelta, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from config import CONTACT_EMAIL, REFERRAL_CURRENCY_BY_COUNTRY, REFERRAL_CURRENCY_RATES, REFERRAL_DEFAULT_CURRENCY
from email_utils import send_admin_message_email, send_email
from models import (
    DBChore, DBDailyChoreItem, DBMessage, DBReferralPayout, DBRecurringTemplate, DBShopItem,
    DBShopPurchase, DBSupportTicket, DBSupportTicketReply, DBTransaction, DBUser, DBWallet,
)
from responses import fail
from sample_items import is_sample_shop_item


def now() -> str:
    return datetime.now(timezone.utc).isoformat()

# Guardian-facing "New" badge on Reading Log (home screen tile + Learn &
# Grow section) -- fades out after whichever of these comes first, per
# profile, so a guardian who logs in constantly doesn't see it for a whole
# month, and one who logs in rarely still gets a handful of real looks at it.
READING_LOG_BADGE_MAX_LOGINS = 5
READING_LOG_BADGE_MAX_DAYS = 30

def register_reading_log_badge_login(user: DBUser) -> None:
    """Call once per profile-login (routers/family.enter_profile) to advance
    this profile's Reading Log "New" badge countdown."""
    if not user.reading_log_badge_first_seen_at:
        user.reading_log_badge_first_seen_at = now()
    user.reading_log_badge_logins = (user.reading_log_badge_logins or 0) + 1

def reading_log_is_new_for(user: DBUser) -> bool:
    if not user.reading_log_badge_first_seen_at:
        return True
    if (user.reading_log_badge_logins or 0) > READING_LOG_BADGE_MAX_LOGINS:
        return False
    try:
        first_seen = datetime.fromisoformat(user.reading_log_badge_first_seen_at)
    except ValueError:
        return False
    if first_seen.tzinfo is None:
        first_seen = first_seen.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - first_seen) < timedelta(days=READING_LOG_BADGE_MAX_DAYS)

def today_str_for_timezone(tz_name: str | None) -> str:
    """"Today" in the given IANA timezone name (e.g. "Asia/Kolkata"), falling
    back to UTC for a missing or invalid one. Shared by daily_chore_logic.py
    (per-kid, via DBUser.timezone) and chore_logic.py (per-family, via the
    primary guardian's own stored timezone) so every day-boundary decision
    in the app resolves "today" the same safe way instead of the server's
    own date.today(), which previously only ever reflected UTC (Render's
    container timezone) -- unrelated to where any given family actually is."""
    tz = None
    if tz_name:
        try:
            tz = ZoneInfo(tz_name)
        except (ZoneInfoNotFoundError, ValueError):
            tz = None
    if tz is None:
        tz = ZoneInfo("UTC")
    return datetime.now(tz).date().isoformat()

def calculate_age(dob_str: str) -> int:
    dob = date.fromisoformat(dob_str)
    t   = date.today()
    return t.year - dob.year - ((t.month, t.day) < (dob.month, dob.day))

def calculate_approx_age(birth_month: int, birth_year: int) -> int:
    """Approximate age from birth month/year only (kids don't give an exact day)."""
    t = date.today()
    return t.year - birth_year - (t.month < birth_month)

def get_family_id(user: DBUser) -> str:
    return user.co_guardian_of or user.id

def get_family_owner(db: Session, user: DBUser) -> DBUser:
    """The primary guardian's row — where shared lifetime add-counters live."""
    family_id = user.guardian_id if user.role == "kid" else get_family_id(user)
    return db.query(DBUser).filter(DBUser.id == family_id).first()

def generate_username_from_email(db: Session, email: str) -> str:
    """First-time Google sign-in has no chosen username — derive a reasonable
    default from the email's local part so signup stays one-click; the guardian
    can change it later from Settings same as any other username."""
    base = re.sub(r'[^a-z0-9]', '', email.split("@")[0].lower()) or "guardian"
    candidate = base
    suffix = 0
    while db.query(DBUser).filter(func.lower(DBUser.username) == candidate).first():
        suffix += 1
        candidate = f"{base}{suffix}"
    return candidate

def generate_inert_credentials() -> tuple:
    """Kid/co-guardian profiles no longer log in with a username+password — they're
    entered via PIN under the family's device session. `username`/`password`
    stay NOT NULL/unique columns though, so give them harmless, never-shown,
    never-usable placeholder values rather than risking a schema rebuild."""
    return f"profile-{uuid4().hex[:12]}", str(uuid4())

def generate_temp_pin() -> str:
    """A fresh 6-digit PIN that always passes check_pin_complexity (not all one
    digit, not a straight sequential run), for admin-issued temporary PINs."""
    while True:
        pin = f"{random.randint(0, 999999):06d}"
        if len(set(pin)) == 1 or pin in "0123456789" or pin in "9876543210":
            continue
        return pin

def delete_kid(db: Session, kid: DBUser):
    db.query(DBWallet).filter(DBWallet.kid_id == kid.id).delete(synchronize_session=False)
    db.query(DBTransaction).filter(DBTransaction.kid_id == kid.id).delete(synchronize_session=False)
    db.query(DBMessage).filter(or_(DBMessage.sender_id == kid.id, DBMessage.receiver_id == kid.id)).delete(synchronize_session=False)
    db.query(DBChore).filter(DBChore.assigned_kid_id == kid.id).update({"assigned_kid_id": None}, synchronize_session=False)
    db.query(DBChore).filter(DBChore.completed_by_kid_id == kid.id).update({"completed_by_kid_id": None}, synchronize_session=False)
    db.query(DBRecurringTemplate).filter(DBRecurringTemplate.assigned_kid_id == kid.id).update({"assigned_kid_id": None}, synchronize_session=False)
    db.delete(kid)

def delete_lone_user(db: Session, u: DBUser):
    db.query(DBMessage).filter(or_(DBMessage.sender_id == u.id, DBMessage.receiver_id == u.id)).delete(synchronize_session=False)
    db.delete(u)

def delete_family(db: Session, guardian: DBUser):
    """Deleting the primary guardian removes the whole family — every kid, the
    co-guardian (if any), and all chores/recurring templates/shop items they own."""
    family_id = guardian.id
    for kid in db.query(DBUser).filter(DBUser.role == "kid", DBUser.guardian_id == family_id).all():
        delete_kid(db, kid)
    co_guardian = db.query(DBUser).filter(DBUser.co_guardian_of == family_id).first()
    if co_guardian:
        delete_lone_user(db, co_guardian)
    db.query(DBChore).filter(DBChore.family_id == family_id).delete(synchronize_session=False)
    db.query(DBRecurringTemplate).filter(DBRecurringTemplate.family_id == family_id).delete(synchronize_session=False)
    db.query(DBShopItem).filter(DBShopItem.family_id == family_id).delete(synchronize_session=False)
    delete_lone_user(db, guardian)

def effective_add_limit(owner: DBUser, default_limit: int, override_field: str = None) -> int:
    """The family's actual cap: their own override if an admin has set one
    for them (see routers/admin.py), otherwise the site-wide default."""
    override = getattr(owner, override_field, None) if override_field else None
    return int(override) if override is not None else default_limit

def check_add_limit(db: Session, user: DBUser, field: str, extra: int, default_limit: int, item_label: str, override_field: str = None) -> DBUser:
    """Raises 403 if adding `extra` more items would exceed the family's
    custom-item limit (their own admin-set override if they have one,
    otherwise default_limit)."""
    owner = get_family_owner(db, user)
    limit = effective_add_limit(owner, default_limit, override_field)
    current = getattr(owner, field) or 0
    if current + extra > limit:
        fail(
            f"You've reached the limit of {limit} custom {item_label} for your family. "
            f"To add more, please contact our support team at {CONTACT_EMAIL}.",
            403,
        )
    return owner

def release_add_limit(db: Session, user: DBUser, field: str, amount: int = 1) -> None:
    """Counterpart to check_add_limit -- deleting a custom item frees up its
    slot again, so the count reflects what's currently in use rather than a
    lifetime total. Floors at 0 so it can never go negative (e.g. from a
    field that predates this ever running)."""
    owner = get_family_owner(db, user)
    current = getattr(owner, field) or 0
    setattr(owner, field, max(0, current - amount))

def safe_user(u: DBUser) -> dict:
    return {"id": u.id, "name": u.name, "username": u.username, "role": u.role,
            "email": u.email, "guardianId": u.guardian_id, "avatar": u.avatar,
            "gender": u.gender, "coGuardianOf": u.co_guardian_of,
            "country": u.country, "city": u.city,
            "lastLoginCountry": u.last_login_country, "lastLoginCity": u.last_login_city,
            "lastLoginAt": u.last_login_at, "lastLoginPlatform": u.last_login_platform,
            "birthMonth": u.birth_month, "birthYear": u.birth_year,
            "age": calculate_approx_age(u.birth_month, u.birth_year) if (u.birth_month and u.birth_year) else None,
            "createdAt": u.created_at, "lastActiveAt": u.last_active_at,
            "isSuspended": u.is_suspended == "1",
            "requiresPin": u.pin is not None, "pinAutoGenerated": u.pin_auto_generated == "1",
            # Admins only -- "full" (unrestricted) unless explicitly "content"
            # (see DBUser.admin_scope / deps.require_full_admin). Irrelevant
            # for guardians/kids but harmless to include unconditionally.
            "adminScope": u.admin_scope or "full",
            # Lets the site admin panel (and anywhere else that renders a
            # guardian's account) distinguish Google sign-up from a normal
            # username/password registration -- see google_complete, which
            # gives a Google-only guardian an inert random password they
            # never saw, vs RegisterBody's real one.
            "isGoogleAccount": bool(u.google_id),
            # Whether this account can sign in independently via email+password
            # (or Google) rather than only through the family device's PIN
            # picker -- always true for a primary guardian/admin, and now also
            # true for a co-guardian once they've set up their own email
            # sign-in (see /api/family/co-guardian/set-password). Drives the
            # Settings UI's choice between "set up email sign-in" and the
            # existing change-password/change-PIN cards for a co-guardian.
            "hasPasswordAuth": bool(u.firebase_uid),
            # Referral program (see routers/referrals.py) -- only ever set on a
            # primary guardian's own row, NULL/0 for kids, co-guardians, and any
            # guardian who hasn't visited Refer & Earn yet. referredBy is the
            # referrer's user id (admin.py resolves it to a display name).
            "referralCode": u.referral_code,
            "referralCount": u.referral_count or 0,
            "referralCreditsRedeemed": u.referral_credits_redeemed or 0,
            "referredBy": u.referred_by,
            "readingLogIsNew": reading_log_is_new_for(u),
            # Email consent, captured at registration (see register_finalize /
            # google_complete) -- surfaced so a future Settings page can show
            # and let a guardian change their own preference without needing
            # the unsubscribe-link flow.
            "productUpdatesOptIn": u.product_updates_opt_in == "1",
            "marketingOptIn": u.marketing_opt_in == "1"}

def chore_dict(c: DBChore) -> dict:
    return {"id": c.id, "title": c.title, "description": c.description,
            "points": c.points, "imageEmoji": c.image_emoji, "status": c.status,
            "assignedKidId": c.assigned_kid_id, "completedByKidId": c.completed_by_kid_id,
            "dueDate": c.due_date, "expiredAt": c.expired_at,
            "completedAt": c.completed_at, "createdAt": c.created_at,
            "templateId": c.template_id, "scheduledDate": c.scheduled_date,
            "sampleId": c.sample_id,
            # Which suggested-list item, if any, this was picked from -- fixed
            # at creation (see routers/chores.py) and never recomputed from the
            # title afterward, so renaming a chore (however far from its
            # starting point) never flips whether it counts. A recurring
            # occurrence copies its template's sample_id purely for this badge
            # (see chore_logic.generate_instances) -- only the template's own
            # creation/deletion ever actually moves the slot count.
            "isCustom": c.sample_id is None}

def recurring_dict(t: DBRecurringTemplate) -> dict:
    days = [int(x) for x in t.recurrence_days.split(',') if x.strip()] if t.recurrence_days else []
    return {
        "id": t.id, "title": t.title, "description": t.description,
        "points": t.points, "imageEmoji": t.image_emoji,
        "assignedKidId": t.assigned_kid_id,
        "recurrenceType": t.recurrence_type,
        "recurrenceDays": days,
        "recurrenceDom": int(t.recurrence_dom) if t.recurrence_dom else None,
        "createdAt": t.created_at,
        "sampleId": t.sample_id,
        "isCustom": t.sample_id is None,
    }

def shop_dict(s: DBShopItem) -> dict:
    return {"id": s.id, "name": s.name, "description": s.description,
            "cost": s.cost, "imageEmoji": s.image_emoji, "createdAt": s.created_at,
            "isCustom": not is_sample_shop_item(s.name)}

def daily_chore_dict(item: DBDailyChoreItem) -> dict:
    return {"id": item.id, "kidId": item.kid_id, "title": item.title,
            "imageEmoji": item.image_emoji, "points": item.points,
            "orderIndex": item.order_index, "status": item.status}

def purchase_dict(p: DBShopPurchase) -> dict:
    return {"id": p.id, "kidId": p.kid_id, "shopItemId": p.shop_item_id,
            "itemName": p.item_name, "imageEmoji": p.image_emoji, "cost": p.cost,
            "status": p.status, "createdAt": p.created_at, "resolvedAt": p.resolved_at}

def ticket_dict(t: DBSupportTicket, replies: list = None) -> dict:
    return {"id": t.id, "userId": t.user_id, "userName": t.user_name, "username": t.username,
            "userRole": t.user_role, "category": t.category, "subject": t.subject,
            "message": t.message, "status": t.status,
            "createdAt": t.created_at, "resolvedAt": t.resolved_at,
            "replies": [reply_dict(r) for r in replies] if replies is not None else []}

def reply_dict(r: DBSupportTicketReply) -> dict:
    return {"id": r.id, "ticketId": r.ticket_id, "isAdmin": r.is_admin == "1",
            "senderName": r.sender_name, "message": r.message, "createdAt": r.created_at}

def get_ticket_replies(db: Session, ticket_id: str) -> list:
    return db.query(DBSupportTicketReply).filter(
        DBSupportTicketReply.ticket_id == ticket_id
    ).order_by(DBSupportTicketReply.created_at.asc()).all()

def notify_user_via_ticket(db: Session, target: DBUser, subject: str, message: str) -> DBSupportTicket:
    """Admin-initiated message to a specific user (any role), delivered as a new
    support ticket so it shows up in that user's own "My Tickets" -- the same
    place they'd already look for a support reply, and the one surface every
    role (including kids, who have no email) can actually read. For anyone
    with an email on file, the outbound email (send_admin_message_email)
    carries the actual message content too -- including anything sensitive
    within it, like a gift card code in a referral payout notification -- a
    deliberate choice so an admin message is actually useful by email, not
    just a "go check the app" nudge."""
    ticket = DBSupportTicket(
        id=str(uuid4()), user_id=target.id, user_name=target.name, username=target.username,
        user_role=target.role, category="Message from Support",
        subject=subject, message=message, status="open", created_at=now(),
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)

    to_addr = get_ticket_notification_email(db, ticket)
    if to_addr:
        send_admin_message_email(target.name, subject, message, to_addr)
    return ticket


def get_ticket_notification_email(db: Session, ticket: DBSupportTicket):
    """The email a reply notification should go to for this ticket's owner --
    the address the account was actually registered with. Kids and
    co-guardians don't have their own email, so this resolves up to the
    primary guardian who created the family's login."""
    owner = db.query(DBUser).filter(DBUser.id == ticket.user_id).first()
    if not owner:
        return None
    if owner.role == "kid" or owner.co_guardian_of:
        owner = get_family_owner(db, owner)
    return owner.email if owner else None


# ── Referral program ─────────────────────────────────────────────────────────

# Excludes visually ambiguous characters (0/O, 1/I/L) since this gets typed by
# hand off a friend's phone screen as often as it gets shared via link.
_REFERRAL_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_referral_code(db: Session) -> str:
    """A short, shareable, collision-free code for a guardian's referral link.
    Generated lazily (first time their referral info is requested) rather than
    for every guardian up front, so existing accounts from before this feature
    shipped don't all need a backfill migration."""
    while True:
        code = "".join(random.choices(_REFERRAL_CODE_ALPHABET, k=7))
        if not db.query(DBUser).filter(DBUser.referral_code == code).first():
            return code


def referral_currency_for(user: DBUser) -> dict:
    """Which currency a guardian's referral credits pay out in, based on their
    most-recently-known country (falls back to their registration-time
    country, then USD if neither is known) -- see config.REFERRAL_CURRENCY_RATES."""
    country = user.last_login_country or user.country
    code = REFERRAL_CURRENCY_BY_COUNTRY.get(country, REFERRAL_DEFAULT_CURRENCY)
    return {"code": code, **REFERRAL_CURRENCY_RATES[code]}


def referral_payout_dict(p: DBReferralPayout) -> dict:
    # currency/payout_amount are NULL on payouts from before per-country
    # currencies existed -- those were all $1/credit USD (see main.py's
    # backfill, which already sets this for every pre-existing row; NULL
    # here only matters for the in-memory object between db.add() and the
    # next db.commit()/refresh within the same request).
    currency = p.currency or "USD"
    rate = REFERRAL_CURRENCY_RATES.get(currency, REFERRAL_CURRENCY_RATES["USD"])
    return {"id": p.id, "guardianId": p.guardian_id, "guardianName": p.guardian_name,
            "guardianEmail": p.guardian_email, "amount": p.amount,
            "currency": currency, "currencySymbol": rate["symbol"],
            "payoutAmount": p.payout_amount if p.payout_amount is not None else p.amount,
            "status": p.status, "adminNote": p.admin_note,
            "createdAt": p.created_at, "resolvedAt": p.resolved_at}
