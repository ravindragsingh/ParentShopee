import os
import re

EMAIL_RE = re.compile(r'^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$')

CONTACT_EMAIL = os.getenv("CONTACT_EMAIL", "info@rewardurkids.com")
FRONTEND_URL  = os.getenv("FRONTEND_URL", "http://localhost:5173")

# The backend's own public URL -- needed to embed an absolute <img src> in a
# marketing email (see email_utils.send_marketing_email). A relative
# /static/... path means nothing to an email client opened on a recipient's
# own device, unlike every other use of FRONTEND_URL above, which always
# links back to the app itself rather than to an asset the backend hosts directly.
API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:4001")

SMTP_HOST     = os.getenv("SMTP_HOST", "smtp.gmail.com")
try:
    SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
except ValueError:
    SMTP_PORT = 587
    print("[email] SMTP_PORT env var is not a valid integer, defaulting to 587")
SMTP_USER     = os.getenv("SMTP_USER")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")
# The address recipients see as "From". Defaults to SMTP_USER for providers like
# Gmail where the login and the sender are the same mailbox. Transactional senders
# (Resend, SendGrid, Mailgun, SES...) authenticate with a fixed username or API key
# that ISN'T a real mailbox, so EMAIL_FROM lets you send as e.g. help@rewardurkids.com
# while SMTP_USER/PASSWORD stay whatever the provider issued you.
EMAIL_FROM    = os.getenv("EMAIL_FROM", SMTP_USER)

if not SMTP_USER or not SMTP_PASSWORD:
    print("[email] WARNING: SMTP_USER and/or SMTP_PASSWORD are not set — outgoing emails will not be sent")

# Required by CAN-SPAM (and good practice generally) in the footer of every
# marketing/product-update email -- see email_utils.build_marketing_footer.
# Must be a real postal address this business can be reached at; left blank
# until someone sets it, since a placeholder here would be worse than an
# obvious gap.
COMPANY_MAILING_ADDRESS = os.getenv("COMPANY_MAILING_ADDRESS", "")
if not COMPANY_MAILING_ADDRESS:
    print("[email] WARNING: COMPANY_MAILING_ADDRESS env var is not set — required before sending any marketing/product-update email")

# ── Custom chore / shop item limits ─────────────────────────────────────────────
# Families can add as many chores/rewards as they want by picking from the built-in
# sample list (title/name kept as-is). Only items with a title/name that doesn't
# match a sample — i.e. genuinely custom ones — count against the cap (one-off
# chores + recurring templates counted together, shop items separately). This is
# a live count of items currently in use, not a lifetime total: deleting a custom
# item frees its slot back up (see helpers.release_add_limit). Families that still
# hit the cap with everything in active use should contact support. Keep these two
# sets in sync with SAMPLE_CHORES / SAMPLE_SHOP_ITEMS in
# frontend/src/components/GuardianDashboard.jsx.
LIMIT_EXTRA_CHORES     = 10
LIMIT_EXTRA_SHOP_ITEMS = 10

ACTIVATION_TOKEN_TTL_HOURS = 24
RESET_TOKEN_TTL_HOURS = 1
COGUARDIAN_INVITE_TTL_HOURS = 24 * 7

# ── Referral payouts ─────────────────────────────────────────────────────────
# Per-referral value and minimum cash-out amount, localized by currency. Every
# currency here is deliberately set so minCashout / perReferral == 10 -- the
# same referral count (see routers/referrals.py's MIN_CASHOUT_CREDITS) cashes
# out everywhere, only the money differs. REFERRAL_CURRENCY_BY_COUNTRY maps a
# guardian's country (see models.DBUser.country/last_login_country, which
# store ipapi.co's `country_name`, e.g. "India") to one of these codes; a
# country with no entry (or no known country at all) falls back to USD.
REFERRAL_CURRENCY_RATES = {
    "USD": {"symbol": "$",  "perReferral": 1,  "minCashout": 10},
    "INR": {"symbol": "₹",  "perReferral": 50, "minCashout": 500},
    "CAD": {"symbol": "C$", "perReferral": 1,  "minCashout": 10},
}
REFERRAL_CURRENCY_BY_COUNTRY = {
    "India":  "INR",
    "Canada": "CAD",
}
REFERRAL_DEFAULT_CURRENCY = "USD"

# ── Google Sign-In ───────────────────────────────────────────────────────────
# Public-facing Client ID from Google Cloud Console (OAuth consent screen ->
# Credentials -> "Web application" client). This value is not secret — it's
# also embedded in the frontend bundle — but the backend still verifies every
# token's signature and audience against it before trusting anything.
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
if not GOOGLE_CLIENT_ID:
    print("[auth] WARNING: GOOGLE_CLIENT_ID env var is not set — Google sign-in will be unavailable")

# Android's native sign-in uses a browser-based OAuth redirect flow (see
# frontend/src/utils/nativeGoogleAuth.js) instead of the Credential Manager
# flow iOS/web use, so its ID tokens are audienced to this separate "Android"
# OAuth client rather than GOOGLE_CLIENT_ID above. Both are accepted.
GOOGLE_ANDROID_CLIENT_ID = os.getenv("GOOGLE_ANDROID_CLIENT_ID")

# ── Push notifications ───────────────────────────────────────────────────────
# Full contents of a Firebase service-account JSON key (Project Settings ->
# Service Accounts -> Generate new private key), pasted as a single env var.
# Used server-side only, to send pushes via the Firebase Admin SDK -- never
# exposed to the frontend (unlike GOOGLE_CLIENT_ID above).
FIREBASE_SERVICE_ACCOUNT_JSON = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
if not FIREBASE_SERVICE_ACCOUNT_JSON:
    print("[push] WARNING: FIREBASE_SERVICE_ACCOUNT_JSON env var is not set — push notifications will be unavailable")
