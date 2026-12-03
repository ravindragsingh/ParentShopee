from sqlalchemy import Column, String, Float, Integer, JSON

from database import Base


class DBUser(Base):
    __tablename__ = "users"
    id            = Column(String, primary_key=True)
    name          = Column(String, nullable=False)
    username      = Column(String, unique=True, nullable=False, index=True)
    password      = Column(String, nullable=False)
    google_id     = Column(String, unique=True, nullable=True, index=True)  # set for guardians who signed up/in via Google
    firebase_uid  = Column(String, unique=True, nullable=True, index=True)  # Firebase Auth uid -- guardians only; see firebase_app.py
    role          = Column(String, nullable=False)   # guardian | kid | admin
    admin_scope   = Column(String, nullable=True)   # admins only: NULL/"full" = unrestricted,
    # "content" = can only reach the Future-Ready/Quests admin panel (routers/admin_content.py),
    # never routers/admin.py's families/users/tickets endpoints -- see deps.require_full_admin.
    email         = Column(String, nullable=True)
    date_of_birth = Column(String, nullable=True)
    gender        = Column(String, nullable=True)
    guardian_id     = Column(String, nullable=True)    # for kids: their guardian's id
    co_guardian_of  = Column(String, nullable=True)    # for co-guardians: primary guardian's id
    avatar        = Column(String, nullable=True)
    birth_month   = Column(Integer, nullable=True)   # kids: month of birth (1-12), used for approximate age
    birth_year    = Column(Integer, nullable=True)   # kids: year of birth, used for approximate age
    country            = Column(String, nullable=True)  # best-effort, from IP at registration
    city               = Column(String, nullable=True)  # best-effort, from IP at registration
    last_login_country = Column(String, nullable=True)  # best-effort, from IP on most recent login
    last_login_city    = Column(String, nullable=True)  # best-effort, from IP on most recent login
    last_login_at      = Column(String, nullable=True)  # ISO timestamp of most recent login
    last_login_platform = Column(String, nullable=True)  # "web" / "android" / "ios", from the most recent login
    timezone = Column(String, nullable=True)  # IANA tz name (e.g. "Asia/Kolkata") of the
    # device this profile most recently entered from -- see geolocation.get_client_timezone
    # and routers/family.enter_profile. Drives day-boundary logic for this kid specifically
    # (see daily_chore_logic.resolve_daily_chores); NULL means "never reported, assume UTC."
    # Live count of custom (non-sample) chores/shop items currently in use,
    # shared by co-guardian -- recomputed from what's actually in the DB on
    # every server startup (see seed.reconcile_custom_item_counts) and kept
    # in sync incrementally the rest of the time (create/delete/rename).
    chores_added_count     = Column(Float, default=0)
    shop_items_added_count = Column(Float, default=0)
    # NULL means "use the global default" (config.LIMIT_EXTRA_CHORES /
    # LIMIT_EXTRA_SHOP_ITEMS) -- an admin sets these to raise the cap for one
    # specific family that's outgrown it, without changing it for everyone.
    chores_limit_override     = Column(Float, nullable=True)
    shop_items_limit_override = Column(Float, nullable=True)
    is_active               = Column(String, default="1")  # "1"/"0" — "0" only for guardians pending email activation
    activation_token        = Column(String, nullable=True)
    activation_token_expires = Column(String, nullable=True)  # ISO timestamp
    reset_token              = Column(String, nullable=True)
    reset_token_expires      = Column(String, nullable=True)  # ISO timestamp
    daily_deduction_enabled  = Column(String, default="1")  # kids: "1"/"0" — deduct points for unchecked daily chores at day's end
    shop_approval_enabled    = Column(String, default="0")  # family owner: "1"/"0" — kid purchases need guardian approval
    created_at    = Column(String, nullable=True)  # ISO timestamp of signup; NULL for accounts that predate this field
    last_active_at = Column(String, nullable=True)  # ISO timestamp of most recent authenticated request (any activity, not just login)
    is_suspended  = Column(String, default="0")     # "1"/"0" — admin moderation flag; blocks login and API access
    pin                = Column(String, nullable=True)   # 6-digit PIN — kid/co-guardian profiles unlock with this instead of a password
    pin_attempts       = Column(Integer, default=0)      # consecutive failed PIN attempts, for lockout
    pin_locked_until   = Column(String, nullable=True)    # ISO timestamp; PIN entry blocked until this passes
    pin_auto_generated = Column(String, default="0")      # "1" = system-generated during migration, guardian hasn't set their own yet
    push_token         = Column(String, nullable=True)    # FCM token for the device this profile was last active on (native apps only)
    # ── Referral program ─────────────────────────────────────────────────────
    # Primary guardians only (never kids/co-guardians) -- shared at the family
    # level like chores_added_count above. referral_count is a lifetime total
    # that never decreases; referral_credits_redeemed tracks how much of it has
    # already been cashed out, so (referral_count - referral_credits_redeemed)
    # is always "how many $1 credits are available to cash out right now."
    referral_code             = Column(String, unique=True, nullable=True, index=True)  # shareable code, generated lazily on first view
    referred_by                = Column(String, nullable=True)   # the referrer's (primary guardian's) user id, set at signup
    referral_count             = Column(Integer, default=0)       # lifetime count of referred signups that activated
    referral_credits_redeemed  = Column(Integer, default=0)       # lifetime count already paid out via cash-outs
    # ── "New" feature badges ─────────────────────────────────────────────────
    # Drives the guardian-facing "New" label on Reading Log (home screen tile
    # + Learn & Grow section) -- see helpers.reading_log_is_new_for. Set on
    # this profile's first-ever enter_profile call after the feature shipped;
    # NULL means "hasn't been through that yet," so the badge still shows.
    reading_log_badge_first_seen_at = Column(String, nullable=True)
    reading_log_badge_logins        = Column(Integer, default=0)
    # ── Marketing/product-update email consent ───────────────────────────────
    # Two separate opt-ins, captured at registration (never pre-checked) and
    # never bundled with User Agreement acceptance -- "product updates" covers
    # how-to-use-the-app and new-feature emails, "marketing" covers broader
    # promotional email. Any guardian role -- primary or co-guardian -- can
    # carry these; kids are never emailed either kind directly. unsubscribe_token
    # is a stable, unique, no-login-required token embedded in every such
    # email's unsubscribe link (see routers/email_preferences.py) -- generated
    # once and never rotated, so the link in an old email never breaks.
    product_updates_opt_in = Column(String, default="0")   # "1"/"0"
    marketing_opt_in       = Column(String, default="0")   # "1"/"0"
    unsubscribe_token      = Column(String, unique=True, nullable=True, index=True)
    # Set the one time a guardian actually clicks an unsubscribe link (see
    # routers/email_preferences.py) -- there's no in-app way to opt back in
    # once unsubscribed, so this is a one-way timestamp, not kept in sync
    # with the opt_in flag above on every change. NULL means either still
    # opted in, or never opted in to begin with (both look like "0" above;
    # this is what tells an admin which one it actually is).
    product_updates_unsubscribed_at = Column(String, nullable=True)
    marketing_unsubscribed_at       = Column(String, nullable=True)


class DBChore(Base):
    __tablename__ = "chores"
    id                  = Column(String, primary_key=True)
    title               = Column(String, nullable=False)
    description         = Column(String, default="")
    points              = Column(Float,  default=0)
    image_emoji         = Column(String, default="📋")
    status              = Column(String, default="open", index=True)
    assigned_kid_id     = Column(String, nullable=True)
    completed_by_kid_id = Column(String, nullable=True)
    due_date            = Column(String, nullable=True)
    expired_at          = Column(String, nullable=True)
    completed_at        = Column(String, nullable=True)
    created_at          = Column(String, nullable=False)
    family_id           = Column(String, nullable=True, index=True)
    template_id         = Column(String, nullable=True, index=True)
    scheduled_date      = Column(String, nullable=True)
    # Which SAMPLE_CHORES entry this was created from, if any -- fixed at
    # creation and never touched again (see routers/chores.py). NULL means
    # the guardian typed their own title, which is what actually makes a
    # chore "custom": permanent from the moment it's created, unaffected by
    # later title edits either way.
    sample_id           = Column(String, nullable=True)


class DBRecurringTemplate(Base):
    __tablename__ = "recurring_templates"
    id              = Column(String, primary_key=True)
    title           = Column(String, nullable=False)
    description     = Column(String, default="")
    points          = Column(Float,  default=0)
    image_emoji     = Column(String, default="📋")
    assigned_kid_id = Column(String, nullable=True)
    recurrence_type = Column(String, nullable=False)   # daily | weekly | monthly
    recurrence_days = Column(String, nullable=True)    # CSV of weekday ints e.g. "0,2,4"
    recurrence_dom  = Column(String, nullable=True)    # day-of-month for monthly
    family_id       = Column(String, nullable=True, index=True)
    is_active       = Column(String, default="1")      # "1" or "0"
    created_at      = Column(String, nullable=False)
    sample_id       = Column(String, nullable=True)   # see DBChore.sample_id


class DBShopItem(Base):
    __tablename__ = "shop_items"
    id          = Column(String, primary_key=True)
    name        = Column(String, nullable=False)
    description = Column(String, default="")
    cost        = Column(Float,  nullable=False)
    image_emoji = Column(String, default="🎁")
    created_at  = Column(String, nullable=False)
    family_id   = Column(String, nullable=True, index=True)


class DBMessage(Base):
    __tablename__ = "messages"
    id            = Column(String, primary_key=True)
    sender_id     = Column(String, nullable=False, index=True)
    receiver_id   = Column(String, nullable=False, index=True)
    content       = Column(String, nullable=False)
    timestamp     = Column(String, nullable=False)
    is_read       = Column(String, default="false")
    quote_content = Column(String, nullable=True)   # quoted message for replies


class DBWallet(Base):
    __tablename__ = "wallets"
    kid_id          = Column(String, primary_key=True)
    balance         = Column(Float,  default=0)   # spendable -- only this funds shop/game purchases
    savings_balance = Column(Float,  default=0)   # set aside by the kid; not spendable until moved back
    goal_name       = Column(String, nullable=True)  # what the kid is saving savings_balance toward
    goal_target     = Column(Float,  nullable=True)  # points needed to reach goal_name; null = no goal set


class DBTransaction(Base):
    __tablename__ = "transactions"
    id          = Column(String, primary_key=True)
    kid_id      = Column(String, nullable=False, index=True)
    type        = Column(String, nullable=False)   # earned | spent
    amount      = Column(Float,  nullable=False)
    description = Column(String, nullable=False)
    timestamp   = Column(String, nullable=False)


class DBDailyChoreItem(Base):
    __tablename__ = "daily_chore_items"
    id          = Column(String, primary_key=True)
    kid_id      = Column(String, nullable=False, index=True)
    title       = Column(String, nullable=False)
    image_emoji = Column(String, default="✅")
    points      = Column(Float, default=2)
    order_index = Column(Integer, default=0)
    is_active   = Column(String, default="1")   # "1"/"0" — soft delete
    status      = Column(String, default="open")  # open | pending | complete — for `reset_date`
    reset_date  = Column(String, nullable=True)  # YYYY-MM-DD the `status` cycle applies to
    created_at  = Column(String, nullable=False)


class DBShopPurchase(Base):
    __tablename__ = "shop_purchases"
    id          = Column(String, primary_key=True)
    kid_id      = Column(String, nullable=False, index=True)
    shop_item_id = Column(String, nullable=True)   # best-effort link; item may later be edited/deleted
    item_name   = Column(String, nullable=False)   # snapshot at request time
    image_emoji = Column(String, default="🎁")
    cost        = Column(Float, nullable=False)
    status      = Column(String, default="pending")  # pending | approved | rejected
    created_at  = Column(String, nullable=False)
    resolved_at = Column(String, nullable=True)


class DBSupportTicket(Base):
    __tablename__ = "support_tickets"
    id          = Column(String, primary_key=True)
    user_id     = Column(String, nullable=False, index=True)
    user_name   = Column(String, nullable=False)   # snapshot at submission time
    username    = Column(String, nullable=False)   # snapshot at submission time
    user_role   = Column(String, nullable=False)
    category    = Column(String, nullable=False)
    subject     = Column(String, nullable=False)
    message     = Column(String, nullable=False)
    status      = Column(String, default="open")   # open | resolved
    created_at  = Column(String, nullable=False)
    resolved_at = Column(String, nullable=True)


class DBSupportTicketReply(Base):
    __tablename__ = "support_ticket_replies"
    id          = Column(String, primary_key=True)
    ticket_id   = Column(String, nullable=False, index=True)
    is_admin    = Column(String, default="0")   # "1" = support team reply, "0" = ticket owner's follow-up
    sender_name = Column(String, nullable=False)
    message     = Column(String, nullable=False)
    created_at  = Column(String, nullable=False)


class DBReferralPayout(Base):
    """One cash-out request for the referral program -- created when a guardian
    has >=10 unredeemed referral credits and asks to cash out. Fulfilled by hand
    (admin buys and sends the gift card, then marks it fulfilled), same
    manual-review pattern as DBSupportTicket."""
    __tablename__ = "referral_payouts"
    id            = Column(String, primary_key=True)
    guardian_id   = Column(String, nullable=False, index=True)
    guardian_name = Column(String, nullable=False)   # snapshot at request time
    guardian_email = Column(String, nullable=True)   # snapshot at request time -- where the gift card gets sent
    # The number of referral credits this request redeemed -- NOT a currency
    # amount (see payout_amount/currency below for what's actually owed).
    # admin_reject_referral_payout restores exactly this many credits, so its
    # meaning must stay "credit count" regardless of currency.
    amount         = Column(Integer, nullable=False)
    # What `amount` credits were actually worth, frozen at request time from
    # the guardian's country (see config.REFERRAL_CURRENCY_RATES) -- a
    # guardian's country can change between requests, so later payouts aren't
    # recomputed off an old rate. NULL on rows created before this existed;
    # callers treat that as USD $1/credit (see helpers.referral_payout_dict).
    currency       = Column(String, nullable=True)
    payout_amount  = Column(Float, nullable=True)
    status        = Column(String, default="pending")  # pending | fulfilled | rejected
    admin_note    = Column(String, nullable=True)     # e.g. gift card confirmation code, or rejection reason
    created_at    = Column(String, nullable=False)
    resolved_at   = Column(String, nullable=True)


class DBLearningModule(Base):
    """Catalog of bite-sized interactive lessons under the "Future-Ready" section
    -- one row per age-group module within a topic (e.g. "Investing for Kids"
    has four rows, one per age band). Same opt-in pattern as DBGame: a row
    existing doesn't mean kids can see it, a family setting does."""
    __tablename__ = "learning_modules"
    id          = Column(String, primary_key=True)   # slug, e.g. "investing-4-6"
    section     = Column(String, nullable=False)      # "future-ready"
    section_title = Column(String, nullable=False)    # "Future-Ready"
    section_emoji = Column(String, default="🚀")
    topic       = Column(String, nullable=False)       # "investing-for-kids"
    topic_title = Column(String, nullable=False)        # "Investing for Kids"
    topic_emoji = Column(String, default="📈")
    age_min     = Column(Integer, nullable=False)
    age_max     = Column(Integer, nullable=False)
    title       = Column(String, nullable=False)        # "Ages 4-6"
    points      = Column(Float, nullable=False)
    order_index = Column(Integer, default=0)
    is_active   = Column(String, default="1")           # "1"/"0"
    status      = Column(String, default="draft")       # "draft"/"published" -- separate axis
    # from is_active: is_active is the soft-delete flag, status is whether an
    # admin has finished authoring it yet. Only "published" rows are ever
    # served to kids/guardians (see future_ready.py / quests.py filters).
    is_premium  = Column(String, default="0")           # "1"/"0" -- groundwork for a
    # future subscription tier; no entitlement/payment gating implemented yet.
    content     = Column(JSON, nullable=True)            # {"slides": [...], "quiz": [...]}
    # ^ served live via GET /api/future-ready/{id}/content instead of being
    # bundled into the frontend, so a content-only change (new topic, edited
    # slides/quiz) is just a backend change -- no app rebuild or store
    # submission, even for the native mobile app. Authored through the admin
    # Content panel (routers/admin_content.py), which writes straight into
    # this row -- no redeploy needed. backend/future_ready_content/*.json is
    # legacy, one-time migration input only (see seed.migrate_legacy_learning_content).
    created_at  = Column(String, nullable=True)  # ISO timestamp, set once when the
    # row is first created (not touched on later catalog re-syncs) -- powers the
    # "New" badge; NULL for rows that predate this column, correctly read as "not new".


class DBContentTopic(Base):
    """Admin-managed catalog of Future-Ready topics / Quest categories --
    replaces the old hardcoded TOPICS/CATEGORIES tuples in main.py. A
    DBLearningModule.topic is a loose string reference to this table's id,
    same no-FK-constraint convention used everywhere else in this schema."""
    __tablename__ = "content_topics"
    id          = Column(String, primary_key=True)   # slug, e.g. "investing-for-kids"
    section     = Column(String, nullable=False)      # "future-ready" / "quest"
    title       = Column(String, nullable=False)
    emoji       = Column(String, default="📘")
    order_index = Column(Integer, default=0)
    is_active   = Column(String, default="1")          # "1"/"0"


class DBFamilyLearningSetting(Base):
    """Per-family visibility (and optional point override) for a learning
    module, mirroring DBFamilyGameSetting -- no row (or enabled='0') means
    hidden from that family's kids. `points_override` is NULL by default,
    meaning "use the catalog's default points" -- a guardian only needs a
    row here at all once they've either enabled the module or customized
    its point value."""
    __tablename__ = "family_learning_settings"
    family_id      = Column(String, primary_key=True)
    module_id      = Column(String, primary_key=True)
    enabled        = Column(String, default="0")
    points_override = Column(Float, nullable=True)
    enabled_kid_ids = Column(String, nullable=True)  # CSV of kid ids this module
    # is restricted to; NULL/empty means "every kid in the family" (the original,
    # still-default behavior) -- a guardian only narrows this when they want a
    # topic on for just one child rather than all of them.


class DBLearningCompletion(Base):
    """One row per kid per module, created the first time they pass its quiz.
    Points are awarded once, when this row is created -- retaking the quiz
    afterwards doesn't pay out again."""
    __tablename__ = "learning_completions"
    kid_id          = Column(String, primary_key=True)
    module_id       = Column(String, primary_key=True)
    score           = Column(Integer, nullable=False)
    total           = Column(Integer, nullable=False)
    points_awarded  = Column(Float, nullable=False)
    completed_at    = Column(String, nullable=False)


class DBQuestLog(Base):
    """A kid's write-up of trying one Quest module -- unlike Future-Ready's
    instant quiz-based DBLearningCompletion, this sits "pending" until the
    guardian reviews the note and approves it, same accountability model as
    a chore. Approving creates the matching DBLearningCompletion row (and
    pays out points) exactly once; rejecting just leaves this row rejected
    so the kid can submit a fresh log."""
    __tablename__ = "quest_logs"
    id           = Column(String, primary_key=True)
    kid_id       = Column(String, nullable=False, index=True)
    module_id    = Column(String, nullable=False, index=True)
    # Which entry in this module's content.activities[] this log is about --
    # each activity is independently loggable/approvable/payable (see
    # DBQuestActivityCompletion) so a kid doesn't have to do all of a
    # category's activities in one sitting to earn anything. NULL only for
    # logs created before this column existed (a module-wide log from the
    # old one-submission-per-module model); those are simply orphaned, not
    # migrated, since there's no single activity to attribute them to.
    activity_index = Column(Integer, nullable=True)
    note         = Column(String, nullable=False)
    status       = Column(String, default="pending")  # "pending" / "approved" / "rejected"
    submitted_at = Column(String, nullable=False)
    reviewed_at  = Column(String, nullable=True)


class DBQuestActivityCompletion(Base):
    """One row per kid per (quest module, activity) -- the per-activity
    analogue of DBLearningCompletion. Kept as its own table rather than
    reusing DBLearningCompletion because that table's primary key is
    (kid_id, module_id), with no room for "which activity," and Future-Ready
    still uses it exactly that way (one module = one completion)."""
    __tablename__ = "quest_activity_completions"
    kid_id         = Column(String, primary_key=True)
    module_id      = Column(String, primary_key=True)
    activity_index = Column(Integer, primary_key=True)
    points_awarded = Column(Float, nullable=False)
    completed_at   = Column(String, nullable=False)


class DBSession(Base):
    """A login session's Bearer token, keyed on the token itself (it's already
    an unguessable UUID, so it doubles as the primary key). DB-backed rather
    than the old in-memory dict on purpose -- an in-memory session table gets
    wiped on every server restart, which on Render means every deploy signs
    every logged-in user out. `last_used_at` is refreshed at most once a day
    (see deps.py's SESSION_REFRESH_THROTTLE) and drives the TTL that expires
    a session nobody's used in SESSION_TTL_DAYS, so a stolen/leaked token
    doesn't stay valid forever just because storage survives restarts now."""
    __tablename__ = "sessions"
    token        = Column(String, primary_key=True)
    user_id      = Column(String, nullable=False, index=True)
    created_at   = Column(String, nullable=False)
    last_used_at = Column(String, nullable=False)


class DBCoGuardianInvite(Base):
    """A pending email invite for a co-guardian to self-register, as an
    alternative to the guardian creating that profile directly (see
    add_co_guardian in routers/family.py). One row per family at a time --
    enforced in the router, not here. The co-guardian's actual DBUser row
    only gets created once they accept; this is deleted at that point (or
    when the guardian cancels it, or it's replaced by a resend)."""
    __tablename__ = "coguardian_invites"
    id         = Column(String, primary_key=True)
    family_id  = Column(String, nullable=False, index=True)  # primary guardian's id
    email      = Column(String, nullable=False)
    token      = Column(String, unique=True, nullable=False, index=True)
    created_at = Column(String, nullable=False)
    expires_at = Column(String, nullable=False)
    # Set only for a "resend device access" link (see resend_coguardian_access
    # in routers/family.py) -- the id of the co-guardian profile that ALREADY
    # exists and just needs a fresh session, as opposed to a normal invite
    # (NULL here) which creates a brand-new profile on accept.
    existing_user_id = Column(String, nullable=True)


class DBReadingLog(Base):
    """One book a kid is reading/has read -- either assigned by a guardian or
    self-started by the kid, found via live Google Books search rather than
    an admin-curated catalog (unlike Future-Ready/Quests' DBLearningModule).
    Book metadata is snapshotted here at assign/start time so it still
    displays even if Google's data changes or the API is briefly down later.
    status: assigned -> in_progress (first daily entry) -> pending_approval
    (kid marks complete + writes a summary) -> approved (points credited) --
    a guardian's reject sends pending_approval back to in_progress so the kid
    can add more entries and resubmit, never a dead end."""
    __tablename__ = "reading_logs"
    id                = Column(String, primary_key=True)
    kid_id            = Column(String, nullable=False, index=True)
    family_id         = Column(String, nullable=False, index=True)  # primary guardian's id, for guardian-side queries
    assigned_by       = Column(String, nullable=False)   # "parent" | "kid"
    google_volume_id  = Column(String, nullable=True)
    title             = Column(String, nullable=False)
    author            = Column(String, nullable=True)
    thumbnail_url     = Column(String, nullable=True)
    description       = Column(String, nullable=True)
    points            = Column(Float, default=10)
    status            = Column(String, default="assigned", index=True)
    summary           = Column(String, nullable=True)   # kid's up-to-1000-char summary, written at completion
    # Open Library's number_of_pages_median at assign/start time (a median
    # across editions, so approximate) -- drives the pages-read progress bar.
    # NULL when Open Library had no page count for this book; the progress
    # bar just doesn't render then rather than showing a bogus total.
    total_pages       = Column(Integer, nullable=True)
    # Classified from Open Library's subject tags at assign/start time (see
    # reading_level.classify_genre) and an optional crowdsourced grade-level
    # hint (reading_level.extract_grade_hint) -- both feed the Reading Level
    # algorithm's quality score once this book is approved. Snapshotted here
    # rather than reclassified later so a kid's level history doesn't shift
    # retroactively if Open Library's tags change.
    genre             = Column(String, nullable=True)
    grade_level_hint  = Column(Integer, nullable=True)
    # "standard" | "picture_book" | "board_book" | "easy_reader" | "graphic_novel"
    # (see reading_level.detect_format) -- a low-text-density format dampens
    # the page-based difficulty fallback used when grade_level_hint is NULL,
    # so a long graphic novel doesn't out-score a short, dense novel.
    reading_format    = Column(String, nullable=True)
    created_at        = Column(String, nullable=False)
    submitted_at      = Column(String, nullable=True)    # when the kid marked it complete
    resolved_at       = Column(String, nullable=True)    # when a guardian approved it


class DBReadingLogEntry(Base):
    """One day's free-text reading note for a DBReadingLog -- the "what did
    you read today" trail a guardian can review before approving. `pages` is
    optional (a kid may just not know/bother) -- summed across entries for
    the per-book progress bar and across all of a kid's books for their
    lifetime pages-read stat."""
    __tablename__ = "reading_log_entries"
    id              = Column(String, primary_key=True)
    reading_log_id  = Column(String, nullable=False, index=True)
    note            = Column(String, nullable=False)
    pages           = Column(Integer, nullable=True)
    created_at      = Column(String, nullable=False)


class DBEmailCampaign(Base):
    """One past admin-sent bulk marketing/product-update email -- written
    right before the actual per-recipient sends are queued (see
    routers/admin.admin_send_bulk_email), purely a log an admin can review
    or delete later. Deleting this row only removes the log entry; it can
    never un-send an email that's already gone out."""
    __tablename__ = "email_campaigns"
    id               = Column(String, primary_key=True)
    category         = Column(String, nullable=False)   # "product_updates" | "marketing"
    subject          = Column(String, nullable=False)
    message          = Column(String, nullable=False)
    image_url        = Column(String, nullable=True)
    recipient_emails = Column(String, nullable=False)   # comma-separated snapshot at send time
    recipient_count  = Column(Integer, nullable=False)
    sent_by_name     = Column(String, nullable=False)   # snapshot of which admin sent it
    sent_at          = Column(String, nullable=False)


class DBCustomEmailRecipient(Base):
    """Identity row for a hand-typed email address an admin has sent a
    campaign to via customEmails (see routers/admin.admin_send_bulk_email)
    that doesn't match any registered DBUser -- created the first time that
    address is used, so later sends to the same address, and the
    unsubscribe link in its footer, both land on this same stable row
    instead of a dead-end every time. The *_suppressed columns mirror
    DBUser's own product_updates_opt_in/marketing_opt_in, just inverted (no
    row for an address = never opted out) -- this table only ever matters
    for addresses with no account at all; a custom email that happens to
    match a real user keeps using that user's own opt-in columns instead,
    never this table."""
    __tablename__ = "custom_email_recipients"
    email                      = Column(String, primary_key=True)  # always lowercased
    unsubscribe_token          = Column(String, nullable=False, unique=True)
    product_updates_suppressed = Column(String, default="0")
    marketing_suppressed       = Column(String, default="0")
    created_at                 = Column(String, nullable=False)


class DBAppSetting(Base):
    """Generic admin-editable key/value store for small app-wide config that
    doesn't warrant its own table -- first use is the "latest app version"
    values routers/app_version.py checks the native app against, but any
    future one-off setting can reuse this instead of a new migration."""
    __tablename__ = "app_settings"
    key   = Column(String, primary_key=True)
    value = Column(String, nullable=True)
