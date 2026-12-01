from sqlalchemy.orm import Session

from helpers import now
from models import DBLearningModule
from seed import _insert_topic_if_missing

# Starter catalog for the Bedtime Stories section (see routers/bedtime_stories.py).
# Same insert-only-if-missing convention as moral_stories_seed.py -- never
# touches a row that already exists, so it's safe to run on every boot. More
# topics/stories from here on are meant to be added through the admin
# Content panel, not by growing this file -- this just seeds enough real
# content for the section to be useful on day one.
#
# Reuses the exact same {"slides": [...]} shape Moral Stories/Future-Ready
# use, but with an empty "quiz" -- a bedtime story is for winding down, not
# testing, so there's no quiz phase at all (see routers/bedtime_stories.py's
# complete endpoint, which pays out a flat point value on just finishing the
# read, no score involved). No "discussion" prompt either, for the same
# reason -- it's a calm read, not a conversation starter.

_TOPICS = [
    # (topic_id, title, emoji)
    ("sleepy-adventures", "Sleepy Adventures", "🌙"),
    ("starlight-dreams", "Starlight & Dreams", "✨"),
]


def _bedtime_story(emoji, pages):
    return {
        "slides": [{"emoji": emoji, "title": t, "text": txt} for t, txt in pages],
        "quiz": [],
    }


# ── Sleepy Adventures · "The Sleepy Little Star" ─────────────────────────────

_SLEEPY_STAR_4_6 = _bedtime_story("⭐", [
    ("The last one awake", "High up in the velvet-dark sky, a little star named Pip was the only one still twinkling. One by one, her star friends had closed their eyes and gone to sleep, and now the whole sky felt very big and very quiet."),
    ("A worried twinkle", "Pip wiggled her points and blinked hard, trying to stay bright. \"What if I'm not sleepy enough?\" she wondered. \"What if everyone sleeps and I'm all alone up here?\""),
    ("The moon says hello", "A soft, round voice floated over. It was the Moon, glowing gently beside her. \"You look like you have a worried twinkle,\" the Moon said kindly. \"Want to tell me about it?\""),
    ("Sharing the worry", "Pip told the Moon everything -- about being the last one awake, about feeling small in the big quiet sky. The Moon listened the whole way through, not rushing her at all."),
    ("A gentle lullaby", "\"Being the last one awake doesn't mean you're alone,\" the Moon said softly. \"I'm right here. And look --\" The Moon pointed down at the sleeping town below, where one by one, warm little lights in windows were going dark too."),
    ("Everyone, getting cozy", "\"See? Everyone is doing just what you're doing. Children are snuggling into blankets. Kittens are curling into cozy balls. The whole world is getting ready for the same soft, quiet rest.\""),
    ("Not scary, just sleepy", "Pip looked down at all those tiny windows going dark, and up at her sleeping star friends, and suddenly the quiet didn't feel big and scary anymore. It felt warm, like a blanket made of nighttime."),
    ("Drifting off", "\"I think... I am a little sleepy,\" Pip admitted, her twinkle growing softer and slower. The Moon smiled. \"That's alright. I'll watch over everyone while you rest.\" And with one last, soft twinkle, Pip closed her eyes and drifted off to sleep."),
])

_SLEEPY_STAR_7_9 = _bedtime_story("⭐", [
    ("Quiet, but not peaceful", "Pip had always loved being a star -- the twinkling, the watching over the sleeping world below. But tonight, with every other star already dimmed and dreaming, the quiet didn't feel peaceful. It felt enormous, like the whole dark sky was pressing in."),
    ("Isn't a star supposed to shine?", "\"Isn't a star supposed to like the dark?\" Pip thought, a little embarrassed. \"I shouldn't be the one afraid of it.\" But the thought didn't make the uneasy feeling in her chest go away."),
    ("The Moon notices", "The Moon, who noticed most things that happened in the night sky, drifted closer. \"You've been twinkling awfully fast for someone who's supposed to be winding down,\" the Moon observed, not unkindly."),
    ("Admitting it", "Pip hesitated, then let it out: \"The quiet feels so big tonight. I keep thinking something might happen while everyone's asleep, and no one would notice.\""),
    ("A different way to see it", "The Moon considered this. \"I used to think the quiet meant empty,\" she said. \"But watch, for a moment.\" Below, a porch light clicked off. A dog curled up by a fireplace. A window went dark as a child finally stopped reading just one more page."),
    ("Woven together, not alone", "\"The quiet isn't empty,\" the Moon said. \"It's full -- just full of soft, small, resting things, all happening at once, all woven together. You're not watching over silence. You're watching over a thousand little moments of peace.\""),
    ("A held breath, released", "Pip turned that thought over. The quiet was still quiet. But it didn't feel like holding her breath anymore -- it felt like finally letting it out, slow and easy."),
    ("Resting watch", "\"I think I understand,\" Pip said, her twinkle finally settling into a slow, steady rhythm. \"I'm not alone in the quiet. I'm part of it.\" And with that thought settled warm in her chest, Pip let her light dim into a peaceful, resting glow."),
])

_SLEEPY_STAR_10_13 = _bedtime_story("☄️", [
    ("Always rushing", "Of all the lights in the night sky, the comet Vela was the fastest -- always streaking somewhere, always racing toward the next horizon. While the stars twinkled calmly in place, Vela never quite stopped moving."),
    ("No time to rest", "Tonight was no different. Vela blazed across the sky at her usual breakneck pace, trailing light behind her, thinking about the next place she needed to be, and the place after that, and after that."),
    ("The Moon, waiting", "The Moon had been watching Vela fly past for centuries, always in a hurry, never lingering. Tonight, as Vela streaked by yet again, the Moon simply said, \"You've circled this sky eleven times tonight, Vela. Where exactly are you rushing to?\""),
    ("Caught off guard", "Vela slowed, startled by the question. \"I... I'm not sure,\" she admitted. \"I suppose I've just always moved fast. It's what comets do.\" But saying it out loud, the answer suddenly felt thin."),
    ("What rushing costs", "\"Maybe,\" the Moon said gently. \"But I wonder what you've missed, moving that quickly. The stars below you have been quietly keeping watch over the same square of sky for thousands of years. Do you know any of their stories?\""),
    ("An honest answer", "Vela realized, with some discomfort, that she didn't. She'd passed thousands of stars at incredible speed, but never once actually seen one -- really seen one, the way you see something you've paused beside."),
    ("Slowing down, for once", "Hesitantly, for the first time in longer than she could remember, Vela slowed her blazing trail to something closer to a drift. It felt strange -- almost uncomfortable, like a muscle unused to resting."),
    ("What stillness held", "But as she slowed, she noticed things she'd always streaked past before: the quiet patience of the stars, the way the Moon's light didn't need to rush to be noticed, the particular stillness of a world finally settling into sleep. \"I think,\" Vela said slowly, \"I've been moving so fast I forgot how to simply be somewhere. Tonight, I think I'll just... stay a while.\" And for the first time in her long life, Vela let herself drift to a gentle stop, and rest."),
])

# ── Starlight & Dreams · "The Dream Weaver's Garden" ─────────────────────────

_DREAM_GARDEN_4_6 = _bedtime_story("🪲", [
    ("A tiny gardener", "In a quiet meadow, just as the sun went down, a small firefly named Glo began her nightly work. She wasn't gathering nectar like the daytime bugs -- she was collecting something much more special: the very last golden bits of sunset light."),
    ("Gathering the light", "Glo flew from flower to flower, gently tucking tiny glowing bits of leftover daylight into a soft pouch she carried. \"Just enough for one more garden,\" she hummed to herself."),
    ("Planting dream seeds", "In a hidden corner of the meadow, Glo had a secret garden -- not for flowers, but for dreams. She planted her gathered light like seeds, humming a soft tune as she tucked each one into the warm earth."),
    ("What grows at night", "As the moon rose higher, tiny glowing dream-seeds began to sprout -- soft, swirling shapes of color that drifted gently up into the night sky like dandelion fluff, floating toward sleeping windows all over town."),
    ("Delivering dreams", "One little dream drifted all the way to a cozy bedroom window, slipping quietly inside where a child was already snuggled deep under their blanket, eyes drooping with sleepiness."),
    ("A gift of sweetness", "The little dream settled softly over the pillow, filling the room with the gentlest, happiest kind of sleepy feeling -- the kind that makes you smile without quite knowing why."),
    ("Her work is done", "Glo watched from the windowsill for just a moment, glowing warmly, proud of her tiny garden's gentle magic. Then, her work finished for the night, she flew home to her own soft bed of moss to rest."),
    ("Sweet dreams for everyone", "And all across the sleepy town, one by one, little glowing dreams drifted down from Glo's secret garden, tucking in every child with the sweetest, softest dreams -- just like the one tucking in for sleep right now."),
])

_DREAM_GARDEN_7_9 = _bedtime_story("🏮", [
    ("The lantern walker", "Every night, once the streetlamps dimmed and the town grew quiet, an old man named Nim walked slowly through the sleeping streets carrying a single, softly glowing lantern. Most people had never seen him -- he came only after bedtime."),
    ("What the lantern caught", "Nim's lantern wasn't ordinary. As he walked beneath each dark window, it gently gathered up any worries still floating restlessly in the night air -- a half-finished argument, a nervous thought about tomorrow's test, a small sadness nobody had quite said out loud."),
    ("Not erasing, just holding", "Nim didn't make the worries disappear completely -- that wasn't how it worked. He simply held them safely in his lantern overnight, so they wouldn't keep tugging at anyone's sleep until morning came and there was time to deal with them properly."),
    ("A particular window", "Tonight, Nim paused beneath a window where a girl named Mira lay awake, replaying an argument with her best friend over and over in her mind, unable to let it rest."),
    ("The weight lifting", "As Nim's lantern glowed gently below her window, Mira felt the tight, circling thought in her chest loosen just slightly -- not gone, but no longer spinning quite so fast. \"You can think about it again tomorrow,\" the lantern-light seemed to whisper. \"Right now, it's time to rest.\""),
    ("Tomorrow is for thinking", "Mira didn't understand exactly why, but the heavy feeling eased enough that her eyes finally grew heavy too. The argument would still be there in the morning -- but so would she, rested and ready to figure it out."),
    ("Nim's quiet promise", "Nim continued on his rounds, lantern glowing softly, gathering up the night's worries one window at a time, holding them gently until the sun came up and each person was ready to carry their own again."),
    ("A town at rest", "By the time Nim reached the edge of town, nearly every window had gone dark and still, worries tucked safely away for the night. He smiled, blew out his lantern just a little, and continued his quiet walk into the dark, content that everyone could finally, truly rest."),
])

_DREAM_GARDEN_10_13 = _bedtime_story("🌱", [
    ("The nightly spiral", "Asha lay in bed, staring at the ceiling, her mind looping through tomorrow's problems one after another: the presentation she hadn't finished, the friend she needed to apologize to, the decision about the summer program due by Friday. Each thought led straight into the next, with no space to breathe between them."),
    ("A figure in the garden", "Through her window, she noticed something odd -- a soft light moving through the community garden behind her house, where an elderly woman knelt in the dirt, planting something by lantern-light at this impossibly late hour."),
    ("Curiosity over sleep", "Unable to sleep anyway, Asha slipped outside to see what the woman was doing. Up close, she recognized her as Mrs. Oduya, who tended the garden most days -- though never usually at night."),
    ("What are you planting?", "\"What are you planting? It's the middle of the night,\" Asha asked. Mrs. Oduya didn't look up from her work. \"Worries,\" she said simply. \"Mine grow loud if I let them sit in my head overnight. So I plant them here instead, where the ground can hold them until morning.\""),
    ("An odd kind of sense", "Asha almost laughed -- except it didn't sound silly, exactly. \"Does that actually work?\" she asked. Mrs. Oduya finally looked up. \"The worry's still there in the morning. But it's not circling round and round in my head all night, keeping me from the rest I need to actually deal with it well.\""),
    ("Trying it herself", "Half out of curiosity, half out of exhaustion, Asha knelt down beside her and, without quite knowing the ritual, said each worry out loud as she pressed her fingers into the cool soil -- the presentation, the apology, the decision -- one at a time, like planting seeds of her own."),
    ("Setting it down", "Something about saying each worry out loud, once, and then physically setting her hands down in the earth, made each one feel less like something she had to hold onto every single second. They were still hers. They just didn't need carrying all night."),
    ("Ready for tomorrow", "Asha walked back inside feeling lighter than she had in hours -- not because her problems were solved, but because she'd finally set them down somewhere safe enough to actually rest. Tomorrow, she'd pick each one back up, one at a time, with a clearer head. Tonight, for the first time in days, she fell asleep almost as soon as her head touched the pillow."),
])

# (topic_id, age_min, age_max, part_num, story_name, points, story)
# Each age band has its own distinct story_name even within the same part --
# see moral_stories_seed.py's _STORIES comment for why (a kid with more than
# one band enabled would otherwise see identically-named entries).
_STORIES = [
    ("sleepy-adventures", 4, 6, 1, "The Sleepy Little Star", 8, _SLEEPY_STAR_4_6),
    ("sleepy-adventures", 7, 9, 1, "Part of the Quiet", 10, _SLEEPY_STAR_7_9),
    ("sleepy-adventures", 10, 13, 1, "The Racing Comet's Rest", 12, _SLEEPY_STAR_10_13),

    ("starlight-dreams", 4, 6, 1, "The Dream Weaver's Garden", 8, _DREAM_GARDEN_4_6),
    ("starlight-dreams", 7, 9, 1, "The Lantern Walker", 10, _DREAM_GARDEN_7_9),
    ("starlight-dreams", 10, 13, 1, "The Worry Garden", 12, _DREAM_GARDEN_10_13),
]


def seed_bedtime_stories(db: Session) -> None:
    topic_meta = {t_id: (title, emoji) for t_id, title, emoji in _TOPICS}
    for order_index, (topic_id, title, emoji) in enumerate(_TOPICS, start=1):
        _insert_topic_if_missing(db, topic_id, "bedtime-story", title, emoji, order_index)
    db.commit()

    ts_now = now()
    order_index = 0
    for topic_id, age_min, age_max, part_num, story_name, points, story in _STORIES:
        order_index += 1
        module_id = f"{topic_id}-{age_min}-{age_max}-p{part_num}"
        if db.query(DBLearningModule).get(module_id):
            continue  # already seeded (or admin-created with this id) -- never touch it
        topic_title, topic_emoji = topic_meta[topic_id]
        title = f"{story_name} · Ages {age_min}–{age_max}"
        db.add(DBLearningModule(
            id=module_id, section="bedtime-story", section_title="Bedtime Stories", section_emoji="🌙",
            topic=topic_id, topic_title=topic_title, topic_emoji=topic_emoji,
            age_min=age_min, age_max=age_max, title=title, points=points, order_index=order_index,
            is_active="1", status="published", is_premium="0",
            content=story, created_at=ts_now,
        ))
    db.commit()
