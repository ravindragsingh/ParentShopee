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


# A couple of newer bedtime stories (the "-p2" entries below) do carry a
# light, non-scored-sounding quiz -- still just a gentle recap of the story,
# not a test -- plus end on an explicit "The End." in the narration itself so
# the pre-generated audio actually says it, instead of only the reader UI's
# own "The End" button/label doing so. Kept as a separate helper rather than
# changing `_bedtime_story` above, so the original quiz-less stories stay
# byte-for-byte unchanged (and keep their already-generated audio).
def _bedtime_story_with_quiz(emoji, pages, quiz):
    return {
        "slides": [{"emoji": emoji, "title": t, "text": txt} for t, txt in pages],
        "quiz": [
            {"question": q, "choices": choices, "correctIndex": correct, "explanation": expl}
            for q, choices, correct, expl in quiz
        ],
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

# ── Sleepy Adventures · "A Mind Too Busy to Rest" ────────────────────────────

_BUSY_MIND_4_6 = _bedtime_story_with_quiz("🪲", [
    ("A Zooming Kind of Happy", "Buzzy the firefly had the best day ever at the meadow party. She zoomed and zipped and blinked her little light so fast it looked like tiny fireworks. Now it was bedtime, but Buzzy's light just would not slow down."),
    ("Too Wiggly to Sleep", "Buzzy curled up on her favorite leaf, but her light kept blink-blink-blinking, fast as a hiccup. \"My blinks won't stop!\" she said. \"How am I supposed to sleep if I'm still blinking this fast?\""),
    ("Grandma Glow Arrives", "Grandma Glow, the oldest and gentlest firefly in the meadow, landed softly beside her. \"I heard a very excited little light,\" she said with a warm smile. \"Tell me about your wonderful day.\""),
    ("All the Fun Things", "Buzzy told her everything -- the games, the dancing, the giggling -- blinking faster and faster with every happy memory. Grandma Glow listened to every bit of it, nodding kindly."),
    ("Slow Like a Lullaby", "\"What a wonderful day,\" Grandma Glow said. \"Now, let's blink together, slower and slower, like a lullaby.\" She blinked once, nice and slow. Buzzy tried to match her."),
    ("One Blink Slower", "Blink... blink... blink. Each one a tiny bit slower than the last. Buzzy's fast, zippy blinks began to settle into a soft, gentle glow, like a tiny nightlight."),
    ("A Soft, Sleepy Glow", "\"There,\" Grandma Glow whispered. \"Your light doesn't need to be fast to be happy. A soft glow is just as wonderful -- and much better for sleeping.\""),
    ("Drifting Off", "Buzzy's glow grew softer and softer, until it was just a gentle, sleepy shimmer on her leaf. With Grandma Glow watching over her, Buzzy closed her eyes and drifted happily to sleep. The End."),
], [
    ("Why couldn't Buzzy fall asleep?", ["Her light kept blinking too fast", "She wasn't tired at all"], 0, "Buzzy was so excited from her fun day that her light kept blinking fast, like a hiccup."),
    ("Who helped Buzzy calm down?", ["Grandma Glow", "A frog"], 0, "Grandma Glow gently helped Buzzy blink slower and slower until she felt sleepy."),
    ("What helped Buzzy's light settle down?", ["Blinking slower and slower, like a lullaby", "Blinking even faster"], 0, "Blinking slower, one gentle blink at a time, helped Buzzy's excited light turn into a soft, sleepy glow."),
])

_BUSY_MIND_7_9 = _bedtime_story_with_quiz("🦉", [
    ("Old Enough, Finally", "Otto had waited his whole short life to be old enough for Night Watch -- the job where one owl stays awake, keeping an eye on the sleeping forest while everyone else rests. Tonight, for the very first time, it was his turn."),
    ("The Weight of the Job", "As the forest grew dark and quiet, Otto perched on his branch, eyes wide open, trying to watch every shadow at once. \"What if something happens and I miss it?\" he thought. \"What if I'm not a good enough watcher?\""),
    ("Elder Hoot's Branch", "Elder Hoot, the oldest owl in the forest, settled onto the branch beside him. She'd done a thousand Night Watches before. \"You're gripping that branch awfully tight for someone just watching,\" she observed."),
    ("Admitting the Worry", "Otto let out a long breath. \"I don't want to mess up my first watch,\" he admitted. \"I keep thinking I have to catch everything, every second, all night long.\""),
    ("What Watching Really Means", "Elder Hoot gave a low, kind hoot. \"Watching over the forest doesn't mean never blinking,\" she said. \"It means being here, steady and calm. The forest has slept safely for a thousand nights before you. It knows how to rest, too.\""),
    ("Resting Between Swoops", "\"You're allowed to settle your feathers between swoops,\" Elder Hoot continued. \"A watcher who's too tense to breathe isn't actually watching well at all -- just worrying loudly.\" Otto felt his tight grip on the branch loosen, just a little."),
    ("A Calmer Kind of Watching", "Otto tried it -- letting his shoulders drop, his breathing slow, his eyes stay open but easy, not strained. The forest didn't fall apart. It just kept sleeping, exactly as it always had."),
    ("A Watch Well Kept", "By the time the sky began to lighten, Otto realized he'd kept his very first watch -- not perfectly alert every single second, but steady, calm, and present the whole night through. That, Elder Hoot told him, was exactly enough. The End."),
], [
    ("What was Otto worried about on his first Night Watch?", ["That he had to catch every single thing, every second", "That he'd fall asleep by accident"], 0, "Otto thought watching meant never missing a single second, which made him tense and worried."),
    ("What did Elder Hoot teach Otto about watching?", ["It means being steady and calm, not tense every second", "It means never blinking at all"], 0, "Elder Hoot explained that calm, steady watching works better than straining to catch everything."),
    ("How did Otto feel by the end of his first watch?", ["Steady and calm, even though it wasn't perfect", "Exhausted and like he had failed"], 0, "Otto learned that staying steady and present all night was exactly enough, even without being perfectly tense the whole time."),
])

_BUSY_MIND_10_13 = _bedtime_story_with_quiz("🦊", [
    ("The Night Before the Trials", "Tomorrow was the Autumn Trials -- the day every young fox in the valley raced, climbed, and tracked scents in front of the whole pack's elders. Kestrel had trained for months. Tonight, she should have been resting. Instead, she lay wide awake, running through her mental checklist for the hundredth time."),
    ("The Racing List", "Pace the first climb. Don't rush the scent trail. Watch your footing on the loose rocks. The list looped over and over in her mind, each repetition somehow making her feel less ready, not more."),
    ("Grandfather Birch", "Her grandfather, Birch, found her still awake near midnight, staring at the ceiling of their den. He didn't ask what was wrong -- he'd raised enough young foxes to recognize the particular stillness of someone who couldn't stop thinking."),
    ("Listen to the River", "He settled beside her instead and said, \"Listen.\" Outside, the river that ran past their den murmured steadily in the dark, the same sound it had made every night of Kestrel's life. \"Do you know why the river never runs dry from rushing too hard?\" he asked."),
    ("It Doesn't Hurry", "Kestrel shook her head. \"Because it doesn't try to rush the whole journey down the mountain in one night,\" Birch said. \"It just keeps moving, steady, one stretch at a time, trusting the next bend will come when it comes.\""),
    ("What Repeating Doesn't Fix", "\"You've already trained for months,\" he continued. \"Running the list again and again tonight won't make tomorrow's climb any easier -- it'll just keep the river of your mind from ever settling enough to rest.\""),
    ("Breathing with the Current", "Birch suggested something simple: breathe in time with the river's sound, slow and steady, instead of her racing list. Kestrel tried it -- one breath per gentle rush of water, then another, then another."),
    ("Trusting the Bend Ahead", "Slowly, the looping checklist in her mind began to loosen its grip, replaced by the river's steady, unhurried rhythm. \"I don't have to solve tomorrow tonight,\" Kestrel realized. \"I just have to rest, so I'm ready when it actually comes.\" Breathing with the current, she finally, fully, let herself sleep. The End."),
], [
    ("Why couldn't Kestrel fall asleep the night before the Trials?", ["She kept repeating her checklist over and over in her mind", "She wasn't nervous at all and just wasn't tired"], 0, "Kestrel's mind kept looping through her checklist, which made her more anxious, not more prepared."),
    ("What did Grandfather Birch compare Kestrel's racing thoughts to?", ["A river that rushes and runs dry versus one that flows steadily", "A race she needed to win as fast as possible"], 0, "Birch used the steady, unhurried river outside as an example of pacing yourself instead of rushing."),
    ("What helped Kestrel finally fall asleep?", ["Breathing slowly in time with the river's steady rhythm", "Running through her checklist one more time, faster"], 0, "Matching her breathing to the river's steady sound helped quiet her racing thoughts so she could rest."),
])

# ── Starlight & Dreams · "Counting Little Lights" ────────────────────────────

_LITTLE_LIGHTS_4_6 = _bedtime_story_with_quiz("🫙", [
    ("A Jar Full of Twinkles", "Every night before bed, Mei did something special. She had a little jar on her windowsill, and for every nice thing that happened during her day, she imagined dropping one tiny glowing star inside."),
    ("Today's First Star", "Tonight, snuggled in her blankets, Mei closed her eyes and thought back over her day. \"Drip\" -- in went the first star, for the warm hug Daddy gave her this morning."),
    ("A Funny Star", "\"Drip\" -- in went another star, for the silly joke her friend Lila told at lunch that made milk almost come out of her nose. Mei giggled just remembering it."),
    ("A Yummy Star", "\"Drip\" -- a star for the crunchy apple slices Mommy cut into funny little smiley shapes for her snack."),
    ("Even Small Things Count", "Mei thought the day had felt pretty ordinary when it started. But counting it up, star by star, it turned out to be full of lovely little moments she almost hadn't noticed."),
    ("A Sky Full of Today", "By the time she finished counting, her imaginary jar glowed with five soft little stars -- a whole tiny sky made from just one ordinary day."),
    ("Cozier Than Sheep", "Mei smiled, feeling warm and cozy, like she was wrapped in all those happy little moments at once. Counting stars, she decided, was so much nicer than counting sheep."),
    ("Goodnight, Little Stars", "\"Goodnight, hug star. Goodnight, giggle star. Goodnight, apple star,\" Mei whispered sleepily to her glowing jar. And with her little sky of today twinkling softly in her mind, Mei drifted off to sleep. The End."),
], [
    ("What did Mei imagine putting into her jar every night?", ["One tiny star for every nice thing that happened that day", "A toy from her room"], 0, "Mei collected a tiny imaginary star for each nice moment from her day before bed."),
    ("Did Mei think her day was special before she started counting?", ["No, it felt pretty ordinary at first", "Yes, she knew right away it was a great day"], 0, "The day felt ordinary until Mei counted up all its small, lovely moments one by one."),
    ("What did Mei decide was cozier than counting sheep?", ["Counting her happy little stars", "Counting her toys"], 0, "Mei found that remembering happy little moments felt warmer and cozier than counting sheep."),
])

_LITTLE_LIGHTS_7_9 = _bedtime_story_with_quiz("🧚", [
    ("A Sky-Sprite's Work", "Fen was a small sky-sprite whose only job was collecting \"little lights\" -- the soft glow left behind whenever someone, somewhere, experienced a small good moment in their day -- and tucking each one into the night sky as a star."),
    ("A Harder Night", "Most nights, little lights were easy to find, drifting up from windows all over the valley. But tonight, after a long, bumpy day of her own -- a dropped lunch tray, a forgotten umbrella, a grumpy mood that never quite lifted -- Fen felt oddly short on lights to collect."),
    ("Running Low", "She flew her usual route, but her collecting pouch felt lighter than usual. \"Maybe today just didn't have enough good in it,\" she thought glumly, \"for anyone, including me.\""),
    ("The Moon Checks In", "The Moon, noticing Fen's drooping flight path, floated closer. \"You're collecting awfully slowly tonight,\" she said. \"What's on your mind?\""),
    ("A Day That Felt Empty", "Fen explained -- the dropped tray, the lost umbrella, her own grumpy mood all day. \"I don't think today made much light worth collecting,\" she admitted."),
    ("Looking Smaller", "The Moon considered this. \"Perhaps you're only looking for big, bright lights,\" she said gently. \"Try looking smaller. Not every good moment announces itself loudly.\""),
    ("Finding the Small Ones", "Fen looked again, more carefully this time -- and noticed them: a stranger who'd helped pick up her dropped tray, a classmate who'd shared their umbrella, the exact moment her grumpy mood had cracked into a small laugh at something silly. Small. Quiet. Still real."),
    ("A Sky Worth Keeping", "By the time Fen finished her route, her pouch wasn't as full as her best nights -- but it wasn't empty either. She placed her small, quiet lights carefully among the stars, realizing that even a hard day holds a little light, if you're willing to look small enough to find it. The End."),
], [
    ("What was Fen's job every night?", ["Collecting small good moments and turning them into stars", "Painting the moon different colors"], 0, "Fen collected the soft glow left by small good moments and placed them in the sky as stars."),
    ("Why did Fen think she had little to collect that night?", ["She'd had a rough day and assumed there wasn't much good in it", "She ran out of her special pouch"], 0, "After a bumpy day, Fen assumed there simply wasn't much good left to find."),
    ("What did the Moon suggest Fen try?", ["Looking for smaller, quieter good moments instead of only big ones", "Giving up and going home early"], 0, "The Moon suggested Fen look for smaller, quieter good moments, not just big obvious ones."),
])

_LITTLE_LIGHTS_10_13 = _bedtime_story_with_quiz("📓", [
    ("The Ledger", "Every night before bed, Theo opened the same worn notebook and wrote down everything he'd gotten wrong that day -- a fumbled answer in class, a joke that landed badly, a rep he'd failed on his training schedule. He called it keeping himself honest. Really, it was keeping himself up."),
    ("Tonight's Entry", "Tonight's list was already three lines long, and his pen hovered over a fourth: he'd frozen up during his telescope presentation and completely forgotten the name of a crater he'd studied for weeks."),
    ("Grandfather Wren's Question", "His grandfather, an amateur astronomer who'd taught Theo everything he knew about the night sky, noticed the familiar hunch of his shoulders over that notebook. \"Still keeping your ledger?\" he asked, not unkindly."),
    ("Being Honest, Or Something Else", "\"I have to track my mistakes,\" Theo said, a little defensively. \"How else am I supposed to get better?\" His grandfather sat down slowly beside him. \"There's a difference,\" he said, \"between tracking mistakes to learn from them, and just collecting them to feel bad about.\""),
    ("Counting Shadows, Not Lights", "\"Look at the sky,\" Grandfather Wren said, gesturing out the window. \"If you spent every night only cataloging which stars had burned out or dimmed, you'd miss that the whole rest of the sky is still bright. You're doing the same thing with your own days.\""),
    ("A Different Page", "He turned to a fresh page in Theo's notebook. \"Tonight, try writing three things that went fine, or even well, instead. Not to ignore the crater you forgot -- just to put it next to the truth of everything else that happened today too.\""),
    ("Finding the Rest of the Sky", "Theo hesitated, then wrote: explained the rings of Saturn clearly when a classmate asked. Finished his training run on time. Helped his little sister with her homework without getting annoyed. Three small, true, overlooked lights, right next to the one dim spot he'd been staring at all evening."),
    ("A Sky, Not Just a Shadow", "Looking at both lists side by side, Theo realized his day hadn't been a single mistake -- it had been an ordinary mix, like every night sky is, bright stars and a few dim patches both. For the first time in a while, he closed the ledger feeling settled instead of heavy, and let himself finally rest. The End."),
], [
    ("What did Theo usually write in his notebook every night?", ["A list of everything he'd gotten wrong that day", "A list of stars he wanted to see"], 0, "Theo kept a running ledger of his daily mistakes, which was keeping him up rather than helping him rest."),
    ("What did Grandfather Wren compare Theo's habit to?", ["Only cataloging a sky's dim or burned-out stars while ignoring the bright ones", "Mapping every star in the galaxy"], 0, "Grandfather Wren pointed out that focusing only on mistakes is like only noticing a sky's dim spots, not its bright stars."),
    ("What did Theo do differently by the end of the story?", ["Wrote down a few things that had gone well, alongside the mistake", "Tore out the whole notebook page and threw it away"], 0, "Theo added things that went well next to his mistake, seeing his day as a fuller, more balanced picture."),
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

    ("sleepy-adventures", 4, 6, 2, "Buzzy's Blinking Lights", 8, _BUSY_MIND_4_6),
    ("sleepy-adventures", 7, 9, 2, "Otto's First Night Watch", 10, _BUSY_MIND_7_9),
    ("sleepy-adventures", 10, 13, 2, "What the River Knows", 12, _BUSY_MIND_10_13),

    ("starlight-dreams", 4, 6, 2, "Mei's Star Jar", 8, _LITTLE_LIGHTS_4_6),
    ("starlight-dreams", 7, 9, 2, "The Collector of Little Lights", 10, _LITTLE_LIGHTS_7_9),
    ("starlight-dreams", 10, 13, 2, "The Night Sky Ledger", 12, _LITTLE_LIGHTS_10_13),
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
