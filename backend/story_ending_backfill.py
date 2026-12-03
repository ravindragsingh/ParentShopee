from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from models import DBLearningModule

# Stories written before every Moral/Bedtime story was expected to end its
# narration on a literal "The End." -- without it, someone listening with
# their phone screen off (the whole point of pre-generated audio) gets no
# audio cue that the story -- and for Moral Stories, the quiz to follow --
# has actually finished. Appends it to each story's final slide if it isn't
# already there. Insert-if-missing's sibling: same every-boot-is-safe
# convention as seed_moral_stories/seed_bedtime_stories and
# migrate_legacy_learning_content, just fixing existing rows' content
# instead of adding new ones. Idempotent and cheap once every story's been
# touched once; runs before story_audio.start_story_audio_backfill() so the
# content change is committed before that sweep checks for stale audio.
_SECTIONS = ("moral-story", "bedtime-story")


def backfill_story_endings(db: Session) -> None:
    modules = db.query(DBLearningModule).filter(DBLearningModule.section.in_(_SECTIONS)).all()
    touched = 0
    for m in modules:
        content = m.content
        if not content or not content.get("slides"):
            continue
        last_slide = content["slides"][-1]
        text = (last_slide.get("text") or "").rstrip()
        if text.endswith("The End.") or text.endswith("The End"):
            continue
        last_slide["text"] = f"{text} The End."
        flag_modified(m, "content")
        touched += 1
    if touched:
        db.commit()
