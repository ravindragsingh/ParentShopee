from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from deps import require_auth, require_guardian, require_kid
from helpers import get_family_id, now
from models import DBFamilyLearningSetting, DBLearningCompletion, DBLearningModule, DBTransaction, DBUser, DBWallet
from responses import fail, ok
from schemas import LearningPointsUpdate, LearningVisibilityUpdate
from story_audio import audio_url_for

router = APIRouter()

# Bedtime Stories is Moral Stories' sibling -- same DBLearningModule/
# DBFamilyLearningSetting/DBLearningCompletion tables, just a fourth
# `section` value (see routers/moral_stories.py for the original three-way
# split). The one real difference: a bedtime story's quiz, when it has one
# (most don't -- content.quiz is an empty list by default, see
# bedtime_stories_seed.py), is purely a cosmetic recap, never a pass/fail
# gate -- it's for winding down, not testing, so finishing the read always
# pays out a flat point value immediately, no score involved. `complete`
# below never takes or needs a score/total body at all.
SECTION = "bedtime-story"

NEW_BADGE_DAYS = 14


def _is_new(m: DBLearningModule) -> bool:
    if not m.created_at:
        return False
    try:
        created = datetime.fromisoformat(m.created_at)
    except ValueError:
        return False
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - created) < timedelta(days=NEW_BADGE_DAYS)


def _family_id_for(user: DBUser) -> str:
    if user.role == "kid":
        return user.guardian_id
    return get_family_id(user)


def _family_settings(db: Session, family_id: str) -> dict:
    rows = db.query(DBFamilyLearningSetting).filter(DBFamilyLearningSetting.family_id == family_id).all()
    return {r.module_id: r for r in rows}


def _effective_points(module: DBLearningModule, setting: DBFamilyLearningSetting = None) -> float:
    if setting is not None and setting.points_override is not None:
        return setting.points_override
    return module.points


def _kid_allowed(setting: DBFamilyLearningSetting, kid_id: str) -> bool:
    if not setting or setting.enabled != "1":
        return False
    if setting.enabled_kid_ids:
        return kid_id in setting.enabled_kid_ids.split(",")
    return True


def module_dict(m: DBLearningModule, points: float, enabled: bool = None, completed: bool = None,
                 enabled_kid_ids: list = None, completions: list = None) -> dict:
    d = {
        "id": m.id, "section": m.section, "sectionTitle": m.section_title, "sectionEmoji": m.section_emoji,
        "topic": m.topic, "topicTitle": m.topic_title, "topicEmoji": m.topic_emoji,
        "ageMin": m.age_min, "ageMax": m.age_max, "title": m.title, "points": points,
        "isNew": _is_new(m),
    }
    if enabled is not None:
        d["enabled"] = enabled
        d["enabledKidIds"] = enabled_kid_ids
        d["completions"] = completions or []
    if completed is not None:
        d["completed"] = completed
    return d


@router.get("/api/bedtime-stories")
def get_bedtime_stories(db: Session = Depends(get_db), user: DBUser = Depends(require_auth)):
    modules = db.query(DBLearningModule).filter(
        DBLearningModule.is_active == "1", DBLearningModule.status == "published",
        DBLearningModule.section == SECTION
    ).order_by(DBLearningModule.order_index).all()
    family_id = _family_id_for(user)
    settings = _family_settings(db, family_id)
    if user.role == "kid":
        completed_ids = {
            c.module_id for c in db.query(DBLearningCompletion).filter(DBLearningCompletion.kid_id == user.id).all()
        }
        return ok([
            module_dict(m, _effective_points(m, settings.get(m.id)), completed=m.id in completed_ids)
            for m in modules
            if _kid_allowed(settings.get(m.id), user.id)
        ])
    kids = db.query(DBUser).filter(DBUser.role == "kid", DBUser.guardian_id == family_id).all()
    kid_names = {k.id: k.name for k in kids}
    completions_by_module = {}
    if kids:
        for c in db.query(DBLearningCompletion).filter(DBLearningCompletion.kid_id.in_(kid_names.keys())).all():
            completions_by_module.setdefault(c.module_id, []).append({
                "kidId": c.kid_id, "kidName": kid_names.get(c.kid_id, "?"),
                "score": c.score, "total": c.total, "pointsAwarded": c.points_awarded, "completedAt": c.completed_at,
            })
    return ok([
        module_dict(
            m, _effective_points(m, settings.get(m.id)),
            enabled=settings.get(m.id) is not None and settings[m.id].enabled == "1",
            enabled_kid_ids=settings[m.id].enabled_kid_ids.split(",") if (settings.get(m.id) and settings[m.id].enabled_kid_ids) else None,
            completions=completions_by_module.get(m.id),
        )
        for m in modules
    ])


@router.get("/api/bedtime-stories/{module_id}/content")
def get_bedtime_story_content(module_id: str, db: Session = Depends(get_db), user: DBUser = Depends(require_auth)):
    module = db.query(DBLearningModule).filter(
        DBLearningModule.id == module_id, DBLearningModule.is_active == "1", DBLearningModule.status == "published",
    ).first()
    if not module: fail("Story not found", 404)
    if not module.content: fail("This story isn't ready yet.", 404)
    if user.role == "kid":
        family_id = _family_id_for(user)
        setting = db.query(DBFamilyLearningSetting).filter(
            DBFamilyLearningSetting.family_id == family_id, DBFamilyLearningSetting.module_id == module_id
        ).first()
        if not _kid_allowed(setting, user.id):
            fail("This isn't available yet -- ask your guardian to enable it", 403)
    # audioUrl is None until the pre-generated narration backfill/regen job
    # (see story_audio.py) catches up with this story's current content --
    # StoryReader.jsx falls back to the browser's own speechSynthesis until then.
    return ok({**module.content, "audioUrl": audio_url_for(module.id, module.content)})


def _get_or_create_setting(db: Session, family_id: str, module_id: str) -> DBFamilyLearningSetting:
    setting = db.query(DBFamilyLearningSetting).filter(
        DBFamilyLearningSetting.family_id == family_id, DBFamilyLearningSetting.module_id == module_id
    ).first()
    if not setting:
        setting = DBFamilyLearningSetting(family_id=family_id, module_id=module_id)
        db.add(setting)
    return setting


@router.put("/api/bedtime-stories/{module_id}/visibility")
def set_bedtime_story_visibility(module_id: str, body: LearningVisibilityUpdate, db: Session = Depends(get_db), user: DBUser = Depends(require_guardian)):
    module = db.query(DBLearningModule).filter(DBLearningModule.id == module_id, DBLearningModule.section == SECTION).first()
    if not module: fail("Story not found", 404)

    family_id = get_family_id(user)
    setting = _get_or_create_setting(db, family_id, module_id)
    setting.enabled = "1" if body.enabled else "0"
    setting.enabled_kid_ids = ",".join(body.kidIds) if body.kidIds else None
    db.commit()
    return ok(module_dict(module, _effective_points(module, setting), enabled=body.enabled, enabled_kid_ids=body.kidIds or None))


@router.put("/api/bedtime-stories/{module_id}/points")
def set_bedtime_story_points(module_id: str, body: LearningPointsUpdate, db: Session = Depends(get_db), user: DBUser = Depends(require_guardian)):
    module = db.query(DBLearningModule).filter(DBLearningModule.id == module_id, DBLearningModule.section == SECTION).first()
    if not module: fail("Story not found", 404)
    if body.points <= 0: fail("Points must be greater than 0")

    family_id = get_family_id(user)
    setting = _get_or_create_setting(db, family_id, module_id)
    setting.points_override = body.points
    db.commit()
    return ok(module_dict(module, body.points, enabled=setting.enabled == "1"))


@router.delete("/api/bedtime-stories/{module_id}/completion/{kid_id}")
def reset_bedtime_story_completion(module_id: str, kid_id: str, db: Session = Depends(get_db), user: DBUser = Depends(require_guardian)):
    """Lets a guardian clear a kid's completion of a story so they can read
    it again -- the points already earned the first time stay in the kid's
    wallet; reading it again earns a fresh payout, same as if they'd never
    read it. Doesn't touch enabled/visibility at all."""
    family_id = get_family_id(user)
    kid = db.query(DBUser).filter(DBUser.id == kid_id, DBUser.role == "kid", DBUser.guardian_id == family_id).first()
    if not kid: fail("Kid not found", 404)

    completion = db.query(DBLearningCompletion).filter(
        DBLearningCompletion.kid_id == kid_id, DBLearningCompletion.module_id == module_id
    ).first()
    if not completion: fail("This kid hasn't read that story yet", 404)

    db.delete(completion)
    db.commit()
    return ok({"reset": True})


@router.post("/api/bedtime-stories/{module_id}/complete")
def complete_bedtime_story(module_id: str, db: Session = Depends(get_db), user: DBUser = Depends(require_kid)):
    """No required score -- reaching the end of the story (and, if it has
    one, tapping through its quiz) is enough regardless of how the quiz
    went. Pays out once per kid per story, same never-double-pays rule
    every other Learn & Grow section follows."""
    module = db.query(DBLearningModule).filter(
        DBLearningModule.id == module_id, DBLearningModule.is_active == "1", DBLearningModule.status == "published",
    ).first()
    if not module: fail("Story not found", 404)
    family_id = _family_id_for(user)
    setting = db.query(DBFamilyLearningSetting).filter(
        DBFamilyLearningSetting.family_id == family_id, DBFamilyLearningSetting.module_id == module_id
    ).first()
    if not _kid_allowed(setting, user.id):
        fail("This isn't available yet -- ask your guardian to enable it", 403)

    existing = db.query(DBLearningCompletion).filter(
        DBLearningCompletion.kid_id == user.id, DBLearningCompletion.module_id == module_id
    ).first()
    if existing:
        return ok({"alreadyCompleted": True, "pointsAwarded": 0, "passed": True})

    points = _effective_points(module, setting)
    wallet = db.query(DBWallet).filter(DBWallet.kid_id == user.id).first()
    if not wallet:
        wallet = DBWallet(kid_id=user.id, balance=0)
        db.add(wallet)
        db.flush()

    wallet.balance += points
    db.add(DBLearningCompletion(
        kid_id=user.id, module_id=module_id, score=0, total=0,
        points_awarded=points, completed_at=now(),
    ))
    db.add(DBTransaction(id=str(uuid4()), kid_id=user.id, type="earned",
                         amount=points, description=f"Read bedtime story: {module.topic_title} ({module.title})", timestamp=now()))
    db.commit()
    db.refresh(wallet)
    # A story's quiz (where one exists -- see bedtime_stories_seed.py's "-p2"
    # entries) is always just a cosmetic recap here, never a gate: points pay
    # out on finishing the read alone, so `passed` is always true regardless
    # of score. This keeps StoryReader.jsx's shared result screen (which
    # branches on `passed`) showing the success/celebration state instead of
    # the "so close, try again" one Moral Stories uses for an actual failed
    # quiz.
    return ok({"alreadyCompleted": False, "pointsAwarded": points, "newBalance": wallet.balance, "passed": True})
