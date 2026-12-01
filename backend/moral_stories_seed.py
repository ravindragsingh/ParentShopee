from sqlalchemy.orm import Session

from helpers import now
from models import DBLearningModule
from seed import AGE_BANDS, _insert_topic_if_missing

# Starter catalog for the Moral Stories section (see routers/moral_stories.py).
# Same insert-only-if-missing convention as seed.migrate_legacy_learning_content
# -- never touches a row that already exists (including one an admin has since
# edited through the Content panel), so it's safe to run on every boot. More
# topics/stories from here on are meant to be added through the admin Content
# panel, not by growing this file -- this just seeds enough real content for
# the section to be useful on day one.
#
# Each story reuses Future-Ready's exact {"slides": [...], "quiz": [...]}
# content shape -- a story page is a "slide" (just emoji/title/text, no
# interactive widget needed), the post-story questions are its "quiz". A
# topic is a theme (e.g. "Honesty"), not a single story -- each topic holds
# several distinct, separately-titled stories per age band (same "-p1"/"-p2"
# id convention Future-Ready uses for multiple parts under one topic), so a
# kid sees a shelf of different stories under "Honesty", not one story split
# into numbered chapters. Three age bands per topic for now (4-6, 7-9,
# 10-13); 13-17 is left for an admin to add later, same as any other
# topic/age-band gap.

_TOPICS = [
    # (topic_id, title, emoji)
    ("honesty", "Honesty", "🤝"),
    ("sharing-kindness", "Sharing & Kindness", "💝"),
    ("courage", "Courage & Perseverance", "🦁"),
]


def _story(emoji, pages, quiz, discussion):
    return {
        "slides": [{"emoji": emoji, "title": t, "text": txt} for t, txt in pages],
        "quiz": [
            {"question": q, "choices": choices, "correctIndex": correct, "explanation": expl}
            for q, choices, correct, expl in quiz
        ],
        # Shown in an optional "Talk about the story" box in the reader
        # (StoryReader.jsx) -- a reflection question for a guardian to ask,
        # not quizzed or scored. Missing entirely on an admin-authored story
        # just hides that box; never a required field.
        "discussion": discussion,
    }


# ── Honesty · Story 1: "The Broken Vase" (same incident, three reading levels) ──

_HONESTY_P1_4_6 = _story("🏺", [
    ("A sunny afternoon", "Max was bouncing his bright red ball in the living room, even though Mommy always said \"No ball games inside!\" He loved the way it went boing, boing, boing across the rug."),
    ("Crash!", "One big bounce sent the ball flying up, up, up... and CRASH! It knocked Mommy's favorite vase right off the shelf. It broke into a hundred tiny pieces on the floor."),
    ("A prickly feeling", "Max's tummy went all prickly and hot. His heart was beating so fast. \"Mommy is going to be so upset,\" he whispered to the empty room."),
    ("A sneaky idea", "For just a second, Max thought about hiding the pieces under the couch and saying nothing at all. Maybe she would never even notice..."),
    ("The little voice", "But a little voice inside him, the same one that always helped him do the right thing, whispered: \"Telling the truth is the brave thing to do, even when it's scary.\""),
    ("Walking to find Mommy", "Max took a deep breath, the kind that fills your whole tummy, and walked to find his mommy in the kitchen."),
    ("I broke it", "\"Mommy,\" he said, his voice a little wobbly, \"I broke your vase. I was playing ball inside, and I know I shouldn't have.\""),
    ("A big, warm hug", "Mommy looked at the broken pieces and sighed. But then she knelt down and pulled Max into a big, warm hug. \"I'm sad about the vase,\" she said, \"but I am so proud of you for telling me the truth. That took real courage.\""),
    ("Being a hero", "That night, tucked into bed, Max smiled to himself. He had done something hard, and it had turned out okay. Telling the truth, even when it's scary, is what makes you a hero."),
], [
    ("What did Max break?", ["Mommy's vase", "His toy car"], 0, "Max broke mommy's favorite vase while playing ball inside."),
    ("What did Max do after he broke the vase?", ["He hid and said nothing", "He told his mommy the truth"], 1, "Max was brave and told his mommy what happened, even though he was scared."),
    ("How did Mommy feel when Max told the truth?", ["Proud of him for being honest", "Angry that he told her"], 0, "Mommy was sad about the vase but proud that Max was honest."),
], "What would you do if you broke something by accident? Would it be hard to tell the truth?")

_HONESTY_P1_7_9 = _story("🏺", [
    ("Not allowed, but...", "Priya loved playing catch with her older brother Dev in the living room, even though Mom's rule was crystal clear: ball games happen outside, not inside. But it was raining, and just one quick throw wouldn't hurt... right?"),
    ("The wild throw", "Dev's throw went wide. The ball sailed past Priya's outstretched hands and smashed straight into Grandma's antique vase sitting on the side table."),
    ("Shattered", "The vase toppled and shattered into a dozen jagged pieces across the floor. Priya's heart started pounding so hard she could feel it in her ears -- that vase had been in the family for fifty years."),
    ("A tempting idea", "\"What if I just swept up the pieces and said the cat did it?\" Priya thought. Their cat was always knocking things over. Nobody would ever question it. Nobody would ever know... except her."),
    ("That twisty feeling", "She sat with the thought for a long minute, turning it over in her mind. But the more she imagined saying \"the cat did it,\" the more her stomach twisted into a tight little knot. Blaming an innocent cat felt worse, somehow, than breaking the vase ever could."),
    ("Telling Mom", "When Mom's key turned in the front door, Priya took the deepest breath of her life. \"Mom, I need to tell you something. I was playing ball inside, even though you said not to, and I broke Grandma's vase. I'm really, really sorry.\""),
    ("Proud, not just upset", "Mom was quiet for a moment, her eyes clearly sad about the vase. Then she said something Priya didn't expect: \"I'm proud of you for telling me, even knowing I might be upset. That matters more to me than the vase ever could.\""),
    ("Picking up the pieces", "Together, they swept up the shards. A few of the larger pieces were saved, and that weekend, they glued them into a small, lopsided flowerpot for the windowsill."),
    ("Something stronger", "Priya realized something as she watered the little plant each morning: the vase itself couldn't be fixed, but the truth, even when it costs something, always builds something stronger in its place -- trust."),
], [
    ("What almost tempted Priya to lie?", ["Blaming the family cat for breaking the vase", "Blaming her brother for breaking the vase"], 0, "Priya considered saying the cat had knocked the vase over, so no one would know it was her."),
    ("Why did Priya decide to tell the truth instead?", ["Lying felt worse than the mistake itself", "She thought she'd get a reward"], 0, "The thought of lying made her stomach twist -- it felt worse than owning up to the mistake."),
    ("What did Priya and her mom do with the broken vase in the end?", ["Threw all the pieces away and forgot about it", "Turned some of the pieces into a little flowerpot together"], 1, "They couldn't fix the vase, but they made something new out of some of its pieces together."),
    ("What's the main lesson of this story?", ["Honesty builds trust, even when it's hard", "You should never play ball indoors"], 0, "Telling the truth, even when it costs something, builds trust."),
], "Have you ever been tempted to blame someone or something else for a mistake you made? What would you do instead?")

_HONESTY_P1_10_13 = _story("🏺", [
    ("A quiet afternoon, interrupted", "Arjun was home alone, elbows deep in math homework, when his cousin Dev texted: \"coming over, bored.\" Ten minutes later they were tossing a cricket ball back and forth in the hallway -- just for fun, just to kill ten minutes before Dev had to leave."),
    ("A throw too wide", "Dev's throw sailed wide, bounced off the wall, and smashed straight into the glass cabinet where Arjun's grandmother kept her prized ceramic vase -- the one she had carried, wrapped in three layers of cloth, all the way from her village forty years ago."),
    ("The sound of it breaking", "The sound seemed to hang in the air long after the vase had already shattered. Neither boy moved for a few seconds."),
    ("An easy excuse", "Dev found his voice first. \"Your parents will never know it was us,\" he said quickly. \"Let's just say it fell on its own -- the shelf wasn't stable anyway, look, it even wobbles.\""),
    ("Who he wanted to be", "Arjun's mind raced through the possibilities. A convincing lie was right there, practically ready-made, and the shelf really did wobble a little. No one would question it. But something about the idea didn't sit right in his chest -- this wasn't only about whether they'd get caught. It was about who he wanted to be when nobody was watching."),
    ("Saying it out loud", "\"I don't think I can do that,\" Arjun said finally, surprising himself with how steady his voice sounded. \"Even if no one ever finds out, I'll know. And Grandma deserves to know the truth about something that mattered to her.\""),
    ("Dev's doubt", "Dev stared at him like he'd grown a second head. \"Seriously? You're going to just... tell them?\" Arjun nodded, even though his stomach was doing somersaults."),
    ("The whole story", "When Arjun's parents got home that evening, he told them everything -- the ball, the crash, and honestly, that Dev had wanted to cover it up and that he himself had almost gone along with it."),
    ("What it really costs", "His dad was quiet for a moment, clearly upset about the vase. Then he said something Arjun never forgot: \"Anyone can tell the truth when it's easy, when there's nothing to lose. It only really counts when it costs you something.\""),
    ("Worth more than before", "Dev texted later that night, a little sheepish: \"ngl I respect that you didn't cave.\" The vase was gone for good -- there was no fixing forty years of history glued back together. But Arjun's word, going forward, was worth more than it had been that morning."),
], [
    ("What excuse did Dev suggest they use?", ["Blame it on an unstable shelf", "Blame it on a neighbor's cat"], 0, "Dev suggested they say the vase fell on its own because the shelf wasn't stable."),
    ("What ultimately convinced Arjun to tell the truth?", ["Fear of being grounded", "Caring about who he wanted to be, regardless of being caught"], 1, "Arjun realized the decision mattered beyond just avoiding punishment -- it was about his own character."),
    ("What did Arjun's dad mean by \"it only really counts when it costs you something\"?", ["Honesty is only meaningful when it's easy", "Real honesty is proven in moments when lying would actually benefit you"], 1, "Telling the truth is most meaningful exactly when a lie would have been easier or more convenient."),
    ("How did Dev react afterward?", ["He stopped being friends with Arjun", "He respected Arjun for not taking the easy way out"], 1, "Dev admitted he respected Arjun's choice, even though it was awkward for him."),
], "Would you tell the truth even if you knew for certain no one would ever find out? Why or why not?")

# ── Honesty · Story 2: a found item, three different scenarios ──────────────

_HONESTY_P2_4_6 = _story("🚂", [
    ("At the Park", "Leo was swinging as high as he could at the park, his sneakers nearly touching the clouds, when something shiny caught his eye under the bench. A toy train!"),
    ("So cool!", "He hopped off and picked it up. It was bright red with gold wheels, nicer than any toy train he owned. It wasn't his, but it looked SO cool."),
    ("Finder's keepers?", "\"Maybe I could just take it home,\" Leo thought, turning it over in his hands. \"No one's looking. No one would even know.\""),
    ("A funny feeling", "But as he held the train close, Leo thought about how sad HE would feel if he lost his favorite toy and nobody ever gave it back. The thought made his tummy feel funny."),
    ("Telling Mom", "He ran over to his mom on the bench. \"Look what I found! Can we find out whose it is?\""),
    ("Asking around", "Mom asked the other families at the park, one by one. Just when Leo was starting to think nobody would claim it, a little girl named Sofia came running, tears on her cheeks."),
    ("My train!", "\"My train! I lost it!\" Sofia cried, her whole face lighting up when Leo held it out to her. She gave him a high five so hard it nearly knocked him over."),
    ("A happy ending", "Leo felt warm and proud inside the whole walk home. Doing the right thing, it turned out, felt even better than keeping the toy ever would have."),
], [
    ("What did Leo find at the park?", ["A toy train", "A toy car"], 0, "Leo found a shiny toy train under a bench at the park."),
    ("What did Leo decide to do with it?", ["Try to find who it belonged to", "Take it home and keep it"], 0, "Leo told his mom and they found the owner together."),
    ("How did Leo feel after giving the train back?", ["Warm and proud", "Sad that he gave it up"], 0, "Doing the right thing felt even better than keeping the toy would have."),
], "If you found a toy that wasn't yours, what would you do?")

_HONESTY_P2_7_9 = _story("👛", [
    ("A find on the way home", "Walking home from school, kicking a pebble along the sidewalk, Noah spotted something half-hidden in the grass by the bus stop. A wallet."),
    ("Opening it", "He picked it up and peeked inside: a crisp twenty-dollar bill, a few coins, and a worn library card with a name he didn't recognize."),
    ("A tempting thought", "\"Nobody saw me find this,\" Noah thought, glancing around the empty street. \"I could just keep the money and toss the rest in a trash can. No one would ever know.\" Twenty dollars was a lot for a kid who got two dollars a week allowance."),
    ("Whose would it be?", "But then he thought about whoever had lost it -- probably patting their pockets right now, panicking, maybe needing that exact money for something important."),
    ("Running home", "Noah ran the rest of the way home without stopping, out of breath by the time he burst through the door. \"Mom! Look what I found -- can we find out whose it is?\""),
    ("Making a call", "They examined the library card together. It belonged to a Mr. Alvarez. A quick call to the library confirmed it -- he was an elderly regular who came in every Tuesday."),
    ("A grateful smile", "When they returned the wallet, Mr. Alvarez's hands trembled with relief. \"That money was for my granddaughter's birthday gift,\" he said, eyes a little misty. \"Thank you, young man. You have no idea what this means.\""),
    ("Worth more than the cash", "Walking home, Noah realized that the warm, proud feeling of doing the right thing was worth way more than twenty dollars ever could have been."),
    ("A story to tell", "He told the story at dinner three times that week, and every time, it felt just as good as the first."),
], [
    ("What did Noah find in the park?", ["A wallet with money and a library card", "A backpack"], 0, "Noah found a wallet with cash and a library card inside."),
    ("What almost tempted Noah?", ["Keeping the cash and throwing away the rest", "Asking his teacher for help"], 0, "Noah considered keeping the money since no one had seen him find it."),
    ("How did they find the wallet's owner?", ["Calling the library using the card inside", "Posting on social media"], 0, "They used the library card to identify and contact the owner."),
    ("What was the money for?", ["A birthday gift for Mr. Alvarez's granddaughter", "New shoes"], 0, "The money was meant for his granddaughter's birthday gift."),
], "Why do you think it felt better for Noah to return the wallet than to keep the money?")

_HONESTY_P2_10_13 = _story("🏪", [
    ("At the checkout", "Maya was buying snacks for her sleepover -- chips, soda, the good kind of cookies -- when the cashier counted out her change. She shoved it in her pocket without looking, eager to get home and start setting up."),
    ("An unexpected bill", "Back home, dumping the loose change onto her bed to count it for the vending machine fund, she noticed something off. There was an extra twenty-dollar bill folded in with the ones. The cashier had made a mistake."),
    ("An easy mistake to keep", "No receipt would show it. No camera would catch it specifically -- cashiers made small change errors all the time. She could just... keep it. It wasn't like she'd stolen it; he'd handed it to her himself."),
    ("Was it really wrong?", "\"He made the mistake, not me,\" she told herself, tucking the bill into her wallet. But a nagging thought stuck with her through the evening: if the register came up short at the end of his shift, would HE have to cover the difference out of his own paycheck?"),
    ("A sleepless question", "She lay awake that night turning the question over. It wasn't a law-breaking kind of wrong, not really. But it felt like a different kind of wrong -- the kind where someone else quietly pays for your convenience."),
    ("Going back", "The next afternoon, instead of heading straight to her friend's house, Maya walked back to the store, the twenty folded carefully in her pocket. \"I think you gave me too much change yesterday,\" she said, holding it out to the same cashier."),
    ("More than she expected", "The cashier looked stunned, then exhaled like he'd been holding his breath. \"Thank you -- seriously. If my register comes up short tonight, it comes straight out of my pay. You just saved me a bad day, maybe a bad week.\""),
    ("A clearer view", "Walking out, Maya thought about how close she'd come to never finding out what that twenty dollars would have actually cost. It wasn't abstract -- it was someone's rent money, someone's groceries, someone's actual paycheck."),
    ("Naming it honestly", "She realized something she hadn't fully understood before: a \"mistake in my favor\" can still cost someone else something real, even when it never shows up as a crime anywhere, even when nobody would ever find out."),
    ("Carrying it forward", "It became a kind of rule for her after that -- not just \"don't steal,\" but \"notice when something free might actually be costing somebody else.\""),
], [
    ("What mistake did the cashier make?", ["Gave Maya too much change", "Charged Maya twice"], 0, "The cashier accidentally gave Maya an extra twenty-dollar bill in her change."),
    ("What justification did Maya consider for keeping the money?", ["It was his mistake, not her fault", "She needed the money badly"], 0, "Maya told herself it wasn't technically her fault since the cashier made the error."),
    ("Why did returning the money actually matter to the cashier?", ["A register shortage could come out of his own pay", "He needed the exact bill for himself"], 0, "If his register came up short, the cashier would have to cover it from his own paycheck."),
    ("What's the deeper lesson here?", ["An error in your favor can still cost someone else something real", "You should always count your change carefully"], 0, "Even an honest mistake that benefits you can have a real cost for someone else."),
], "Can you think of a time when keeping something that wasn't really yours might hurt someone else, even if it seems like 'no big deal'?")

# ── Sharing & Kindness · Story 1: "The Shared Umbrella" ──────────────────────

_SHARING_P1_4_6 = _story("☔", [
    ("Rainy recess", "Fat raindrops started falling hard and fast right in the middle of recess, drumming on the playground slide like tiny drums."),
    ("Shivering alone", "Mia had brought her big polka-dot umbrella, just like her mom always made her. But her friend Sam hadn't -- he stood shivering under a dripping tree, watching the other kids dash for the buses."),
    ("Noticing", "Mia noticed him from across the playground, his shoulders hunched up around his ears, his shirt already soaked through."),
    ("Come on over!", "She walked right over, holding her umbrella high so it wouldn't poke him. \"Come under my umbrella! We can both fit if we squish close.\""),
    ("A big smile", "Sam's whole face lit up. He ducked under, and the two of them walked together, laughing every time a gust of wind tried to flip the umbrella inside out."),
    ("A little wet, a lot happy", "Mia got a little wet on her side where the umbrella didn't quite cover her -- but she didn't mind one single bit."),
    ("Warm on a cold day", "Even though the rain was cold, something about sharing made the whole walk feel warm."),
    ("A simple truth", "That night, drying off at home, Mia thought about it and decided: being kind doesn't cost anything, but it means everything."),
], [
    ("Why was Sam getting wet?", ["He didn't have an umbrella", "He wanted to get wet"], 0, "Sam didn't have an umbrella of his own, so he was getting soaked in the rain."),
    ("What did Mia do to help?", ["She shared her umbrella with Sam", "She ran home without Sam"], 0, "Mia invited Sam to walk under her umbrella with her."),
    ("How did sharing make Mia feel?", ["Happy and warm inside", "Annoyed that she got wet"], 0, "Even though she got a little wet, Mia felt happy that she had helped her friend."),
], "Have you ever shared something with a friend who needed it? How did it make you feel?")

_SHARING_P1_7_9 = _story("☔", [
    ("Dark clouds rolling in", "On the walk home from school, dark clouds rolled in fast, and the sky opened up without any warning at all. Leah had grabbed her umbrella that morning -- her mom always made her, rain or shine -- but most kids hadn't bothered."),
    ("Soaked and alone", "Through the downpour, she noticed Tom, a quiet kid from her class who mostly kept to himself, standing alone at the bus stop with his backpack pulled up over his head, completely soaked."),
    ("A moment of doubt", "Leah hesitated, rain dripping off the edge of her umbrella. She didn't know Tom very well -- they'd never really talked. What if it was weird to just walk over out of nowhere?"),
    ("But he looked so cold", "But he looked so cold, arms wrapped tight around himself, that hesitating felt worse than the awkwardness would."),
    ("Room for two", "She crossed the street anyway. \"Hey, want to share? There's room for two.\" Tom looked up, startled, then grinned and ducked under before she could change her mind."),
    ("Not strangers anymore", "They talked the whole walk home -- turned out they both loved the same video game, had both beaten the same impossible boss level. By the time they reached Tom's street, they weren't strangers anymore. They were friends."),
    ("Worth the wet shoes", "Leah's shoes were soaked through from the puddles on her exposed side, squelching with every step, but she genuinely didn't mind."),
    ("A new seat at lunch", "The next day at lunch, Tom waved her over to sit with him and his friends, like it was the most natural thing in the world."),
    ("A small kindness, a bigger thing", "Leah realized a small kindness -- just one umbrella, just one invitation -- can be the start of something much bigger than either person expects."),
], [
    ("Why did Leah hesitate before helping Tom?", ["She didn't know him very well and felt unsure", "She didn't like him"], 0, "Leah wasn't sure if it would be weird to approach someone she didn't know well, even though he needed help."),
    ("What happened after Leah shared her umbrella?", ["They became friends on the walk home", "They argued the whole way"], 0, "Sharing the umbrella gave them a chance to talk and become friends."),
    ("What's the lesson of this story?", ["A small act of kindness can turn a stranger into a friend", "You should never talk to people you don't know well"], 0, "A simple kind gesture opened the door to a new friendship."),
], "Would you help someone you don't know very well if they needed it? What might stop you?")

_SHARING_P1_10_13 = _story("☔", [
    ("An unexpected storm", "Zara had just finished a grueling two-hour debate practice, her brain still buzzing with rebuttals, when the storm hit without warning -- no forecast had mentioned it."),
    ("Spotting Imran", "As she opened her umbrella, she spotted Imran near the gate -- a boy from her class who mostly kept to himself, and who some kids teased for being \"weird\" because of his obsessive interest in old sci-fi novels. He was drenched already, clearly debating whether to just make a run for it."),
    ("What would they think?", "A part of her hesitated, umbrella handle gripped tight. What would her friends think if she walked over to the \"weird kid\"? It felt so much easier to just look away and keep walking, like everyone else was doing."),
    ("Standing alone", "But then she pictured how it would feel to be the one standing alone in the rain while a hundred people just walked past, pretending not to notice."),
    ("Crossing over", "She crossed over before she could second-guess herself again. \"Hey, I'm heading your way -- want to share?\" Imran blinked, visibly surprised that anyone had even noticed him, let alone offered."),
    ("More in common than she thought", "They ended up talking the entire walk -- turned out he was deep into the exact same sci-fi series she secretly loved but never mentioned to her friends, who thought it was childish."),
    ("A longer conversation than expected", "By the time they reached her street, Zara had missed her usual turn twice because she didn't want the conversation to end."),
    ("The look the next day", "The next morning, a couple of her friends gave her a funny look in the hallway. \"Since when do you hang out with him?\" one asked, not quite joking."),
    ("Caring more about the right thing", "Zara just shrugged. \"He's actually really cool once you talk to him.\" She didn't owe anyone an explanation, but she gave one anyway, because it was true."),
    ("What kindness costs", "Walking to class, she realized kindness sometimes costs something small -- a weird look, an awkward question -- and that the cost is almost always worth it."),
    ("A new lunch table", "By the end of the month, Imran had a standing invitation to sit with her group at lunch, sci-fi books and all."),
], [
    ("Why did Zara almost not help Imran?", ["She worried what her friends would think", "She didn't have an umbrella herself"], 0, "Zara hesitated because she was worried about how it would look to her friends to be seen with Imran."),
    ("What did Zara and Imran have in common?", ["They both loved the same sci-fi books", "They were both on the debate team"], 0, "They discovered a shared love of sci-fi books while walking together."),
    ("What does Zara's response to her friends show?", ["She valued doing the right thing over fitting in", "She regretted helping Imran"], 0, "Zara didn't back down from her choice, even when her friends questioned it."),
    ("What's the deeper lesson here?", ["Real kindness sometimes means going against what's socially \"easy\"", "You should only be kind to people who are popular"], 0, "True kindness can mean doing the right thing even when it's not the popular choice."),
], "Has worrying about what others might think ever stopped you from being kind to someone? What happened?")

# ── Sharing & Kindness · Story 2: making room for someone else ───────────────

_SHARING_P2_4_6 = _story("🍪", [
    ("One cookie left", "Mom set the cookie plate down on the table after dinner, warm chocolate chip smell still rising off it. Only one cookie was left, and both Ty and his little sister Mia reached for it at the exact same second."),
    ("Mine first!", "\"I saw it first!\" Ty said quickly, snatching it up before Mia's fingers could even get close."),
    ("Mia's sad face", "Mia's face crumpled. She didn't say a word, but her eyes went watery and her bottom lip stuck out."),
    ("A funny feeling", "Ty looked down at the cookie in his hand, whole and perfect, and then back at his sister's face. Something about holding the whole thing suddenly didn't feel as good as he'd expected."),
    ("A better idea", "He broke it carefully down the middle, trying to make the halves even. \"Here. We can both have some.\""),
    ("Sharing is better", "Mia's whole face lit up like a lamp turning on. They sat together on the kitchen floor eating their halves, giggling about something silly that had happened at school."),
    ("A full heart", "Ty realized, crumbs on his chin, that a shared cookie somehow tasted even better than a whole one eaten alone would have."),
    ("Remembering it later", "That night, brushing his teeth, Ty thought about Mia's face lighting up and decided that was the best part of the whole day."),
], [
    ("What happened when only one cookie was left?", ["Ty and Mia both wanted it", "They didn't want any cookies"], 0, "Only one cookie was left and both Ty and Mia reached for it."),
    ("What did Ty decide to do?", ["Break it in half to share", "Eat the whole thing himself"], 0, "Ty broke the cookie in half so they could both have some."),
    ("How did sharing make the moment better?", ["They got to enjoy it together", "Ty got to eat more"], 0, "Sharing the cookie let them enjoy the moment together instead of one of them feeling left out."),
], "If you only had one treat left and a sibling or friend wanted some too, what would you do?")

_SHARING_P2_7_9 = _story("🥪", [
    ("Forgotten lunch", "At the lunch table, surrounded by the usual clatter of trays and chatter, Carlos noticed his friend Dylan hadn't opened a lunch box at all -- he just sat there, quiet, not eating anything."),
    ("What's wrong?", "\"Forgot it at home,\" Dylan admitted when Carlos asked, looking embarrassed, like it was somehow his fault."),
    ("Not my problem?", "Carlos had a full lunch -- sandwich, chips, the good kind of granola bar -- and could've just eaten it all himself without a second thought. Dylan wasn't even looking his way, just quietly not eating, trying not to make it a big deal."),
    ("Scooting over", "Carlos slid half his sandwich and a handful of chips across the table without making a show of it. \"Here, split this with me. I never finish it all anyway.\""),
    ("A relieved laugh", "Dylan looked surprised for a second, then grinned, some of the tension leaving his shoulders. \"Thanks, man. I owe you one.\""),
    ("Lunch, again and again", "The next day, and the day after that, they just started sitting together, splitting whatever either of them had extra."),
    ("A new lunch buddy", "Weeks later, Carlos realized that the one small gesture -- half a sandwich on a forgettable Tuesday -- had quietly turned into an actual friendship, one neither of them had planned."),
    ("What he'd learned", "He didn't think of it as a big deal at the time. It was just lunch. But looking back, it was the start of something that mattered."),
], [
    ("Why didn't Dylan have lunch?", ["He forgot it at home", "He wasn't hungry"], 0, "Dylan had accidentally left his lunch at home that day."),
    ("What did Carlos do about it?", ["Shared part of his own lunch with Dylan", "Told a teacher and walked away"], 0, "Carlos offered to split his sandwich and chips with Dylan."),
    ("What did this small act of kindness lead to?", ["A new friendship", "Carlos went hungry for the rest of the week"], 0, "The small gesture grew into Carlos and Dylan becoming regular lunch buddies."),
], "What's a small way you could help a friend who's having a hard day?")

_SHARING_P2_10_13 = _story("🏆", [
    ("The science fair", "Priyanka's science fair project -- a robotic arm that could pick up an egg without cracking it -- won first place after weeks of late nights and burnt-out soldering irons."),
    ("Praised alone", "The judges praised her individually as the project's sole creator, shaking her hand, asking her to explain the code for the awards photo."),
    ("The quiet helper", "What the judges didn't know: her classmate Rohan had spent hours after school, several nights a week, helping her debug the trickiest part of the code -- the part that had almost made her give up entirely -- and he'd never once asked for credit or wanted the spotlight."),
    ("A choice at the ceremony", "When Priyanka was called up to accept the prize and say a few words, she stood at the microphone with a choice in front of her: accept the praise as entirely hers, or mention Rohan's help and risk looking like the win wasn't fully hers."),
    ("Sharing the spotlight", "\"This project wouldn't have worked without my friend Rohan's help with the code,\" she said, her voice carrying across the auditorium. \"He deserves just as much credit as I do.\""),
    ("A moment that mattered more than the trophy", "Rohan, sitting in the third row, looked genuinely stunned for a second -- then proud, sitting up a little straighter as a few heads turned toward him."),
    ("What people said after", "Afterward, a few classmates came up to shake Rohan's hand too, something that would never have happened if Priyanka had stayed quiet."),
    ("Still hers, but bigger", "The prize was still Priyanka's -- her name on the certificate, her trophy on her shelf -- but the moment of public recognition for Rohan meant more to both of them than the trophy itself ever could."),
    ("A lesson about credit", "Priyanka realized that sharing credit doesn't make your own achievement smaller. If anything, it makes the whole thing feel more true."),
], [
    ("Who helped Priyanka with her project but didn't ask for credit?", ["Rohan", "A teacher"], 0, "Rohan quietly helped Priyanka debug her code without asking for recognition."),
    ("What choice did Priyanka face at the ceremony?", ["Whether to mention Rohan's help or take all the credit herself", "Whether to give the trophy to someone else"], 0, "She had to decide whether to acknowledge Rohan's contribution publicly."),
    ("What did Priyanka decide to do?", ["Publicly credit Rohan for his help", "Stay quiet about Rohan's contribution"], 0, "She chose to tell everyone that Rohan deserved credit too."),
    ("What's the lesson here?", ["Sharing credit with someone who helped you means more than keeping the spotlight", "You should never work with a partner on projects"], 0, "Sharing recognition with someone who helped you is a meaningful act of kindness."),
], "Why do you think it mattered so much to Rohan that Priyanka gave him credit, even though she still kept the prize?")

# ── Courage & Perseverance · Story 1: trying again after failing ─────────────

_COURAGE_P1_4_6 = _story("🚲", [
    ("First try", "Ben had been begging for weeks to try riding his bike without the training wheels, and today was finally the day. He climbed on, wobbled forward three whole feet, and then -- thump -- fell right over onto the grass."),
    ("Ouch!", "His knee stung where it had scraped the ground, and his eyes got hot and prickly, the kind that come right before tears."),
    ("Feeling like giving up", "\"I can't do it,\" Ben said, sitting in the grass, not even trying to get back up. \"I'm just going to use training wheels forever.\""),
    ("A reminder", "His dad crouched down next to him. \"Remember the turtle in your bedtime story? Slow and steady. Want to try again?\""),
    ("Back up again", "Ben thought about the turtle, took a breath, and climbed back on. He wobbled hard this time, arms flailing -- but he pedaled a little further before tipping over."),
    ("A little better each time", "He tried again. And again. Each fall hurt a little less, and each try went a little further than the last."),
    ("All the way across!", "By the time the sun was starting to set, Ben pedaled all the way across the whole yard without falling even once. \"I didn't give up!\" he cheered, pumping his fist in the air."),
    ("Telling everyone", "At dinner that night, he told the story three times, getting a little more dramatic about the falls each time."),
], [
    ("What happened when Ben first tried to ride without training wheels?", ["He fell down", "He rode perfectly"], 0, "Ben fell down on his very first try without training wheels."),
    ("What did Ben's dad remind him to do?", ["Keep trying, slow and steady", "Give up and use training wheels forever"], 0, "Ben's dad reminded him of the slow-and-steady turtle and encouraged him to keep trying."),
    ("How did Ben feel at the end?", ["Proud that he didn't give up", "Upset that it took so long"], 0, "Ben felt proud and cheered because he didn't give up."),
], "What's something that felt hard the first time you tried it? Did trying again help?")

_COURAGE_P1_7_9 = _story("🏊", [
    ("Halfway, again", "Aisha had been trying to swim across the pool without stopping for three whole weeks. Every single time, she'd get about halfway and have to grab the lane rope, gasping for air like she'd just run a mile."),
    ("Maybe I'm just not good", "\"Maybe I'm just not a good swimmer,\" she told her coach one afternoon, wiping chlorine out of her eyes after yet another attempt fell short."),
    ("Twice as far", "Her coach shook her head and crossed her arms. \"You're swimming twice as far as you were two weeks ago. That's not 'not good' -- that's improving, and improving fast.\""),
    ("A different way to look at it", "Aisha thought about it on the walk home, replaying the coach's words. She HAD gotten further each week, even though in the moment it never felt like enough -- it just felt like failing, over and over."),
    ("One more stroke", "The next practice, instead of staring at the whole length of the pool and feeling overwhelmed, she decided to just focus on one more stroke than last time. Just one."),
    ("Three-quarters", "She made it three-quarters of the way before her arms gave out -- further than ever before, and this time it actually felt like progress instead of failure."),
    ("A hundred small tries", "Two weeks later, on a totally ordinary Tuesday practice, she touched the far wall without stopping even once."),
    ("It wasn't instant", "It wasn't one big breakthrough moment like in the movies. It was a hundred small \"one more strokes,\" stacked up quietly over weeks, that finally added up to something real."),
    ("What she told her little brother", "Months later, when her little brother was learning to ride a skateboard and wanted to quit, Aisha told him the exact same thing her coach had told her."),
], [
    ("Why did Aisha think she wasn't a good swimmer?", ["She kept stopping halfway across the pool", "She didn't like swimming"], 0, "Aisha kept having to stop halfway across the pool, which made her doubt herself."),
    ("What did her coach point out?", ["She was actually improving each week", "She should quit swim team"], 0, "Her coach pointed out that she was swimming further each week, which was real progress."),
    ("What strategy helped Aisha finally make it across?", ["Focusing on just one more stroke at a time", "Giving up and trying a different sport"], 0, "Aisha focused on small, achievable goals -- just one more stroke at a time -- instead of the whole pool."),
    ("What's the lesson here?", ["Small, steady improvement adds up to big success", "You should only try things you're already good at"], 0, "Consistent small improvements eventually add up to a big achievement."),
], "Instead of thinking about a whole big goal, how could focusing on just 'one more try' help with something you're working on?")

_COURAGE_P1_10_13 = _story("🎻", [
    ("Three weeks to go", "Kabir had been learning violin for eight months, and he still sounded, in his own blunt words, \"like a dying cat.\" His first recital was in three weeks, and he was seriously considering faking being sick that day -- maybe even that whole week."),
    ("The same frustration, every time", "Every practice session felt the same: squeaky notes, frustrated sighs, and the nagging thought that some of his classmates had picked it up so much faster, like it came naturally to everyone but him."),
    ("Slumping at practice", "His teacher noticed him slumping lower and lower in his chair during a Tuesday lesson, barely lifting the bow with any enthusiasm."),
    ("Chapter one versus chapter twenty", "\"You're comparing your chapter one to someone else's chapter twenty,\" she said, setting down her own instrument. \"That's not a fair fight. And honestly, it's not even the point.\""),
    ("What he'd been missing", "Kabir sat with that for a moment. He realized he'd been so focused on sounding \"good\" that he'd completely stopped noticing he actually COULD now play things that would've been impossible for him two months earlier -- scales he used to fumble through now came out clean."),
    ("Tracking himself instead", "He stopped comparing himself to his classmates and started tracking his own progress instead -- recording a short video on his phone after every practice, listening back later, noticing small improvements he'd have missed in the moment."),
    ("A hard week, still", "It wasn't magic. He still hit squeaky notes. He still wanted to quit on at least two more occasions before recital day. But the recordings didn't lie -- week four sounded noticeably better than week one."),
    ("Recital day", "On the day itself, backstage, his hands were cold and a little shaky, and his stomach felt like it had swallowed a swarm of moths."),
    ("Playing anyway", "He walked out, lifted his bow, and played the whole piece -- mistakes and all. A note cracked near the end. He kept going anyway."),
    ("Not the best, but proud", "He wasn't the best player in the room, not by a long shot. But walking offstage, he felt something he hadn't expected at all: proud."),
    ("Why it mattered", "Not because he'd played perfectly -- because three weeks earlier, giving up had felt so much easier than this moment did now, and he'd chosen this moment anyway."),
], [
    ("What was Kabir seriously considering before his recital?", ["Faking being sick to avoid performing", "Quitting violin forever"], 0, "Kabir considered faking being sick so he wouldn't have to perform at the recital."),
    ("What mistake was Kabir making in how he judged his progress?", ["Comparing himself to classmates further along than him", "Practicing too much"], 0, "He was comparing his own early progress to classmates who had been playing longer or picked it up faster."),
    ("What did Kabir start doing instead of comparing himself to others?", ["Tracking his own progress week to week", "Avoiding practice altogether"], 0, "He started recording himself weekly to track his own improvement instead of comparing to others."),
    ("Why did Kabir feel proud after the recital, even with mistakes?", ["Because he didn't give up, compared to how he felt three weeks earlier", "Because he played better than everyone else"], 0, "He felt proud because he pushed through and performed despite wanting to quit three weeks earlier."),
], "Have you ever compared yourself to someone who's been doing something longer than you? How did that make you feel?")

# ── Courage & Perseverance · Story 2: facing a fear head-on ──────────────────

_COURAGE_P2_4_6 = _story("🛝", [
    ("So tall!", "At the playground, Zoe stood at the bottom of the big kids' slide and tilted her head all the way back just to see the top. It looked SO much taller than the little slide she usually used."),
    ("A scared feeling", "Her tummy felt fluttery just looking at it, like a dozen little butterflies had moved in all at once. \"What if I fall? What if it's too fast and I can't stop?\""),
    ("Watching others", "She stood there for a while, watching other kids climb the ladder, whoosh down, and land laughing at the bottom, again and again."),
    ("They look like they're having fun", "They looked like they were having so much fun, not scared at all -- or maybe just brave enough to do it anyway."),
    ("One step at a time", "Taking the deepest breath her small lungs could manage, Zoe put one foot on the bottom rung, then the next, climbing one rung at a time even though her legs felt wobbly as jelly."),
    ("At the top", "At the very top, the playground looked tiny below her. She almost climbed back down right then."),
    ("Whoosh!", "But she took one more breath instead, and pushed off. WHOOSH! Down she went, the wind rushing past her ears, laughing the whole way without meaning to."),
    ("Braver than she knew", "At the bottom, Zoe grinned so wide her cheeks hurt. She felt a little bit taller too -- she'd done the scary thing, and it had turned out to be amazing. She climbed the ladder again before anyone could even ask if she wanted to."),
], [
    ("Why was Zoe scared of the big slide?", ["It looked tall and fast", "She didn't like slides at all"], 0, "The big slide looked much taller and faster than the one Zoe usually used."),
    ("What did Zoe do even though she was scared?", ["She climbed up and went down anyway", "She went home instead"], 0, "Despite feeling scared, Zoe climbed up and went down the slide."),
    ("How did Zoe feel after going down the slide?", ["Proud and happy she tried", "Upset that she tried"], 0, "Zoe felt proud and happy that she had faced her fear."),
], "What's something that looks a little scary but might be fun once you try it?")

_COURAGE_P2_7_9 = _story("✋", [
    ("Lost in math class", "Ben had been completely lost since the teacher started the new fractions lesson ten minutes ago. Everyone around him seemed to understand, nodding along like it all made perfect sense."),
    ("Too embarrassed to ask", "\"If I raise my hand, everyone will know I don't get it,\" Ben thought, sinking a little lower in his chair. It felt safer to just nod along and pretend, the way everyone else seemed to be doing."),
    ("Maybe they're pretending too", "He glanced around, wondering for just a second if anyone else was faking it too, but nobody's face gave anything away."),
    ("The worksheet proved it", "When the practice worksheet came out, Ben stared down at the blank boxes, understanding absolutely nothing. Pretending to understand, it turned out, hadn't actually taught him a single thing."),
    ("A shaky hand goes up", "Taking a breath that felt way bigger than it should have, Ben raised his hand, fingers trembling slightly. \"Um -- can you explain that part again? I'm lost.\""),
    ("Not alone after all", "To his surprise, two other kids immediately said \"Yeah, me too!\" almost at the same time, relief washing over their faces."),
    ("It clicked", "The teacher explained it a completely different way this time, using pizza slices instead of numbers, and suddenly it clicked -- for all three of them at once."),
    ("Braver than staying quiet", "Walking out of class, Ben realized that admitting \"I don't get it\" had taken more courage than pretending ever did -- and it was the only thing that had actually helped him learn anything at all."),
], [
    ("Why didn't Ben want to ask for help at first?", ["He was embarrassed others would know he didn't understand", "He didn't care about the lesson"], 0, "Ben worried that raising his hand would reveal he didn't understand the lesson."),
    ("What happened when Ben finally raised his hand?", ["Other kids admitted they were lost too", "The teacher got annoyed at him"], 0, "Two other kids admitted they were confused too, and the teacher re-explained the lesson."),
    ("What's the lesson of this story?", ["Admitting you don't understand takes courage but helps you actually learn", "You should always pretend to understand in class"], 0, "Admitting confusion takes courage but is the only way to actually learn."),
], "Why can it feel hard to admit you don't understand something? What might happen if you ask anyway?")

_COURAGE_P2_10_13 = _story("😬", [
    ("The joke that wasn't funny", "At lunch, a group of kids at the next table started mocking Priya's friend Aarav for his accent, doing loud, exaggerated impressions of the way he pronounced certain words."),
    ("Forcing a smile", "Aarav sat there forcing a smile, the way people do when they're trying to seem like it doesn't bother them, even though it clearly did."),
    ("Staying quiet felt safer", "Priya felt sick watching it from across the table, her sandwich forgotten in her hand. But speaking up meant possibly becoming the group's next target. Staying quiet was so much easier, and nobody would blame her for it."),
    ("Looking at Aarav's face", "But she caught Aarav's eyes for just a second across the table -- he looked small, embarrassed, completely alone even surrounded by people. Staying silent suddenly felt like a different kind of wrong, one she hadn't fully named before."),
    ("The moment stretched", "The mocking kept going, a little louder now, a little more pleased with itself. Someone did another impression and the table laughed."),
    ("Finding her voice", "\"That's not actually funny,\" Priya said, louder than she meant to, loud enough for the whole table to hear. \"Can we stop?\""),
    ("An awkward silence", "The table went quiet for a second that felt much longer. A couple of kids rolled their eyes and muttered something about her being dramatic, but the mocking actually stopped, and somebody changed the subject to the weekend's game."),
    ("Walking away shaky", "Priya's hands were shaking a little as she packed up her tray, adrenaline draining out of her all at once."),
    ("A quiet thank you", "Later that day, Aarav caught up with her in the hallway between classes. \"Thanks for that,\" he said quietly, not quite meeting her eyes. \"Nobody usually says anything.\""),
    ("What courage actually felt like", "Priya realized, walking to her next class, that courage wasn't about not being scared -- she'd been plenty scared, her heart pounding the whole time. It was saying something anyway, because staying silent would have felt worse afterward."),
    ("A small shift", "She noticed, in the weeks after, that she wasn't the only one who started speaking up when something like that happened again. It turned out one voice made the next one a little easier."),
], [
    ("What was happening to Aarav at lunch?", ["Kids were mocking his accent", "He was being left out of a game"], 0, "A group of kids was mocking Aarav's accent with exaggerated impressions."),
    ("Why did Priya hesitate to speak up?", ["She worried she'd become the next target", "She didn't notice what was happening"], 0, "Priya was afraid that speaking up would make her the group's next target."),
    ("What finally made her speak up?", ["Seeing how embarrassed and alone Aarav looked", "A teacher telling her to"], 0, "Seeing Aarav's embarrassed, lonely expression pushed her to say something."),
    ("What did Priya realize courage actually means?", ["Doing the right thing despite being scared, not the absence of fear", "Never feeling afraid of anything"], 0, "Courage isn't the absence of fear -- it's acting despite it."),
], "If you saw someone being teased, what would it take for you to speak up?")

# (topic_id, age_min, age_max, part_num, story_name, points, story)
# Every story_name is unique even within the same topic+part across age
# bands -- a few of these started out reusing one name for the same incident
# retold at a harder reading level (e.g. "The Broken Vase" at all three
# bands), but that left a kid seeing identically-named entries whenever more
# than one band was enabled for them, and a guardian with no way to tell rows
# apart except the age-band suffix. Each age band now gets its own distinct
# title; the "· Ages X–Y" suffix below is still appended for the guardian's
# own benefit (which exact version is this), same convention Future-Ready
# uses for its own "Part N" suffix, but no longer the only thing telling two
# rows apart. Kid-facing UI strips that suffix back off (age bands are a
# guardian-only concept).
_STORIES = [
    ("honesty", 4, 6, 1, "The Broken Vase", 10, _HONESTY_P1_4_6),
    ("honesty", 7, 9, 1, "Priya's Big Decision", 12, _HONESTY_P1_7_9),
    ("honesty", 10, 13, 1, "Worth More Than Before", 15, _HONESTY_P1_10_13),
    ("honesty", 4, 6, 2, "The Lost Toy", 10, _HONESTY_P2_4_6),
    ("honesty", 7, 9, 2, "The Lost Wallet", 12, _HONESTY_P2_7_9),
    ("honesty", 10, 13, 2, "The Overpayment", 15, _HONESTY_P2_10_13),

    ("sharing-kindness", 4, 6, 1, "The Shared Umbrella", 10, _SHARING_P1_4_6),
    ("sharing-kindness", 7, 9, 1, "Room for Two", 12, _SHARING_P1_7_9),
    ("sharing-kindness", 10, 13, 1, "Crossing Over", 15, _SHARING_P1_10_13),
    ("sharing-kindness", 4, 6, 2, "The Last Cookie", 10, _SHARING_P2_4_6),
    ("sharing-kindness", 7, 9, 2, "Lunch for Two", 12, _SHARING_P2_7_9),
    ("sharing-kindness", 10, 13, 2, "Splitting the Prize", 15, _SHARING_P2_10_13),

    ("courage", 4, 6, 1, "Try Again", 10, _COURAGE_P1_4_6),
    ("courage", 7, 9, 1, "One More Stroke", 12, _COURAGE_P1_7_9),
    ("courage", 10, 13, 1, "The Recital", 15, _COURAGE_P1_10_13),
    ("courage", 4, 6, 2, "The Big Slide", 10, _COURAGE_P2_4_6),
    ("courage", 7, 9, 2, "Raising My Hand", 12, _COURAGE_P2_7_9),
    ("courage", 10, 13, 2, "Standing Up for a Friend", 15, _COURAGE_P2_10_13),
]


def seed_moral_stories(db: Session) -> None:
    topic_meta = {t_id: (title, emoji) for t_id, title, emoji in _TOPICS}
    for order_index, (topic_id, title, emoji) in enumerate(_TOPICS, start=1):
        _insert_topic_if_missing(db, topic_id, "moral-story", title, emoji, order_index)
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
            id=module_id, section="moral-story", section_title="Moral Stories", section_emoji="📖",
            topic=topic_id, topic_title=topic_title, topic_emoji=topic_emoji,
            age_min=age_min, age_max=age_max, title=title, points=points, order_index=order_index,
            is_active="1", status="published", is_premium="0",
            content=story, created_at=ts_now,
        ))
    db.commit()
