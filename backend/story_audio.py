import asyncio
import hashlib
import json
import logging
import threading
from pathlib import Path

import edge_tts

from database import SessionLocal
from models import DBLearningModule

logger = logging.getLogger(__name__)

AUDIO_DIR = Path(__file__).parent / "static" / "story_audio"

# Microsoft's free, no-API-key-needed neural voice service (the same engine
# behind Edge's "Read aloud") -- noticeably more natural than the Web Speech
# API voice a device happens to have installed, which is what StoryReader.jsx
# used before this and is still its fallback when a story has no audio yet.
VOICE = "en-US-JennyNeural"
RATE = "-8%"  # a touch slower than default, matching the pace a kid can follow along with

_SECTIONS_WITH_AUDIO = ("moral-story", "bedtime-story")


def _content_hash(content: dict) -> str:
    raw = json.dumps(content, sort_keys=True).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:16]


def _story_text(content: dict) -> str:
    # Every page's text, in order, as one continuous narration -- the same
    # text the old browser-TTS read-aloud spoke, just pre-rendered once
    # instead of synthesized live on every tap.
    return "\n\n".join(slide["text"] for slide in content.get("slides", []) if slide.get("text"))


def _audio_filename(module_id: str, content: dict) -> str:
    return f"{module_id}-{_content_hash(content)}.mp3"


def audio_url_for(module_id: str, content: dict) -> str | None:
    """None if this story's audio hasn't been generated yet for its
    *current* content -- the frontend falls back to the browser's own
    speechSynthesis for that one story until the background job catches up
    (freshly edited content, or a brand new story the startup backfill
    hasn't reached yet)."""
    if not content:
        return None
    filename = _audio_filename(module_id, content)
    if (AUDIO_DIR / filename).exists():
        return f"/static/story_audio/{filename}"
    return None


async def ensure_story_audio(module_id: str, content: dict) -> None:
    """Idempotent -- a no-op if this exact content already has its audio
    file. Generates via edge-tts, then deletes any older audio file left
    over from this module's previous content so edits don't pile up
    orphaned mp3s forever."""
    if not content or not content.get("slides"):
        return
    filename = _audio_filename(module_id, content)
    target = AUDIO_DIR / filename
    if target.exists():
        return

    text = _story_text(content)
    if not text.strip():
        return

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    tmp_path = target.with_suffix(".tmp.mp3")
    try:
        communicate = edge_tts.Communicate(text, VOICE, rate=RATE)
        await communicate.save(str(tmp_path))
        tmp_path.replace(target)
    except Exception:
        logger.exception("Failed to generate story audio for %s", module_id)
        tmp_path.unlink(missing_ok=True)
        return

    for old in AUDIO_DIR.glob(f"{module_id}-*.mp3"):
        if old.name != filename:
            old.unlink(missing_ok=True)


def regenerate_story_audio_sync(module_id: str) -> None:
    """Sync entry point for FastAPI's BackgroundTasks (admin_content.py's
    content-update endpoint) -- re-reads the module fresh since this runs
    after the request's own DB session has already closed."""
    db = SessionLocal()
    try:
        module = db.query(DBLearningModule).get(module_id)
        if not module or module.section not in _SECTIONS_WITH_AUDIO or not module.content:
            return
        asyncio.run(ensure_story_audio(module_id, module.content))
    finally:
        db.close()


def _backfill_all_story_audio() -> None:
    db = SessionLocal()
    try:
        modules = db.query(DBLearningModule).filter(
            DBLearningModule.section.in_(_SECTIONS_WITH_AUDIO), DBLearningModule.is_active == "1",
        ).all()
        pending = [(m.id, m.content) for m in modules if m.content]
    finally:
        db.close()

    async def _run():
        for module_id, content in pending:
            await ensure_story_audio(module_id, content)

    asyncio.run(_run())


def start_story_audio_backfill() -> None:
    """One-time-per-boot sweep for every Bedtime/Moral Stories module that
    doesn't have audio for its current content yet -- covers stories that
    existed before this feature shipped, and anything whose audio file got
    lost. Runs in a background thread so a slow TTS backlog never delays the
    app accepting requests; each story is skipped near-instantly once its
    audio already exists, so every boot after the first is cheap."""
    threading.Thread(target=_backfill_all_story_audio, daemon=True).start()
