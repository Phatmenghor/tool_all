#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/random-generator-tools.json (26 tools, en + kh).

Random & Generator Tools: IDs, tokens, keys and passphrases (GUID, Nano ID, API keys, passphrases, PINs, MAC addresses), names, people, handles and identities (usernames, names, fake profiles,
e-mail addresses, brand names, addresses), games, draws, teams and decisions (dice, coins, lottery, cards, teams, spin wheel, bingo) and colours, network, strings and QA seeds (colours, IP addresses,
dates, strings, words, hex bytes, weighted choice). Everything runs on the server with the Python standard library only (secrets, random, uuid, ipaddress, datetime, colorsys, math, re): no network,
no AI, no files. Unseeded randomness is always secrets.SystemRandom; people, e-mail and address data is synthetic.
Usage: python3 gen_random_catalog.py <destination.json>"""
import json
import sys


def sel(name, label, default, choices, help=None):
    o = {"name": name, "label": label, "type": "select", "default": default, "options": [{"value": v, "label": l} for v, l in choices]}
    if help:
        o["help"] = help
    return o


def num(name, label, default, lo, hi, help=None):
    o = {"name": name, "label": label, "type": "number", "min": lo, "max": hi, "default": default}
    if help:
        o["help"] = help
    return o


def boolean(name, label, default=True, help=None):
    o = {"name": name, "label": label, "type": "boolean", "default": default}
    if help:
        o["help"] = help
    return o


def text(name, label, default=None, placeholder=None, example=None, help=None, required=False):
    o = {"name": name, "label": label, "type": "text", "required": required}
    if default is not None:
        o["default"] = default
    if placeholder:
        o["placeholder"] = placeholder
    if example is not None:
        o["example"] = example
    if help:
        o["help"] = help
    return o


def area(name, label, placeholder, example, help=None):
    o = {"name": name, "label": label, "type": "textarea", "required": True, "placeholder": placeholder, "example": example}
    if help:
        o["help"] = help
    return o


def count(default=10, hi=1000, label="How many"):
    return num("count", label, default, 1, hi, f"Between 1 and {hi:,}.")


SEED = text("seed", "Seed (optional)", None, "Leave empty for secure random", "demo-1", "The same seed always gives the same result. For repeatable tests and demos only, never for passwords or keys.")
GL = {
    "tokens": "Made with the operating system's secure random source (Python secrets.SystemRandom). Nothing is stored or sent anywhere, and there is no seed option, so results cannot be repeated. Counts are limited (at most 1,000 values, 4,096 characters).",
    "identities": "All people, e-mail addresses, phone numbers and addresses are invented test data, never real. E-mail uses reserved example domains and phone numbers use the fictional 555-01xx range. Unseeded results use secure random; a seed makes them repeatable for testing only. At most 1,000 items.",
    "games": "Unseeded results use the operating system's secure random source; a seed makes results repeatable for tests and demos only. Limits: 100 dice, 1,000 coin flips, 20 bingo cards, 500 names or options per list.",
    "qa": "Pure standard-library generators with no network and no AI. Unseeded results use secure random; the string and byte tools never accept a seed. Counts are limited (at most 1,000 values, 4,096 characters or bytes).",
}
T = []


def add(slug, group, en, kh, den, dkh, options, limits=None):
    T.append({"slug": slug, "group": group, "en": en, "kh": kh, "den": den, "dkh": dkh, "options": options, "limits": limits})


# ============================================================================== 1. IDs, tokens, keys and passphrases (6)
add("guid-generator", "tokens", "GUID / UUID Generator", "ឧបករណ៍បង្កើត GUID / UUID",
    "Make random GUIDs (UUID v4), time-ordered UUID v7 or the empty nil UUID in several formats, one or many at once.",
    "បង្កើត GUID ចៃដន្យ (UUID v4) UUID v7 តាមលំដាប់ពេល ឬ UUID ទទេ ក្នុងទម្រង់ជាច្រើន មួយ ឬច្រើនក្នុងពេលតែមួយ។",
    [count(5, 1000), sel("version", "Version", "v4", [("v4", "v4 - fully random"), ("v7", "v7 - time-ordered"), ("nil", "Nil - all zeros")]),
     sel("format", "Format", "standard", [("standard", "Standard (lowercase)"), ("uppercase", "UPPERCASE"), ("no-hyphens", "No hyphens"), ("braces", "In braces {}"), ("urn", "URN (urn:uuid:)")])],
    GL["tokens"] + " v4 has 122 random bits; v7 has a millisecond timestamp plus 74 random bits.")
add("nanoid-generator", "tokens", "Nano ID Generator", "ឧបករណ៍បង្កើត Nano ID",
    "Make short, URL-safe unique IDs in the Nano ID style, with the length and the character set you choose.",
    "បង្កើតលេខសម្គាល់ខ្លី មានសុវត្ថិភាពសម្រាប់ URL តាមបែប Nano ID ជាមួយនឹងប្រវែង និងសំណុំតួអក្សរតាមការជ្រើសរើសរបស់អ្នក។",
    [count(5, 1000), num("size", "Length", 21, 2, 256, "Characters per ID. 21 is the usual default."),
     sel("alphabet", "Characters", "url", [("url", "URL-safe (A-Z a-z 0-9 _ -)"), ("alphanumeric", "Letters and numbers"), ("lowercase", "Lowercase letters"), ("uppercase", "Uppercase letters"), ("numbers", "Numbers only"), ("hex", "Hex (0-9 a-f)"), ("nolookalike", "No look-alikes (no 0 O 1 I)"), ("custom", "Custom (type below)")]),
     text("custom_alphabet", "Custom characters", None, "For example ABC123", "ABC123", "Used only when Characters is Custom. 2 to 256 different visible characters.")],
    GL["tokens"] + " Each ID is checked to be different from the others in the same batch. Entropy is shown in bits.")
add("api-key-secret-generator", "tokens", "API Key & Secret Generator", "ឧបករណ៍បង្កើត API Key និងអាថ៌កំបាំង",
    "Make strong random API keys, tokens and secrets in hex, base64url or base62, with an optional prefix such as sk_live_.",
    "បង្កើត API key តូខឹន និងអាថ៌កំបាំងចៃដន្យដ៏រឹងមាំ ជាទម្រង់ hex base64url ឬ base62 ជាមួយបុព្វបទជាជម្រើស ដូចជា sk_live_។",
    [count(3, 50), num("bytes", "Strength (bytes)", 32, 8, 128, "32 bytes = 256 bits, a good default for secrets."), sel("format", "Format", "hex", [("hex", "Hex"), ("base64url", "Base64 URL-safe"), ("base62", "Base62 (letters and numbers)")]),
     text("prefix", "Prefix (optional)", None, "For example sk_live_", "sk_live_", "Letters, numbers, underscore, dash and dot only (40 max).")],
    GL["tokens"] + " Keys are shown once on your screen and never saved. Store them in a secret manager and keep only a hash on the server.")
add("passphrase-generator", "tokens", "Passphrase Generator", "ឧបករណ៍បង្កើតឃ្លាសម្ងាត់",
    "Make easy-to-remember passphrases from random words, with the strength in bits of entropy.",
    "បង្កើតឃ្លាសម្ងាត់ងាយចងចាំពីពាក្យចៃដន្យ ជាមួយកម្លាំងជាប៊ីតនៃ entropy។",
    [count(5, 50), num("words", "Number of words", 7, 3, 12, "Seven or more words is strong."), sel("separator", "Separator", "dash", [("dash", "Dash -"), ("space", "Space"), ("dot", "Dot ."), ("underscore", "Underscore _"), ("none", "None")]),
     boolean("capitalize", "Capitalize each word", False), boolean("add_number", "Add a 2-digit number", False)],
    GL["tokens"] + " The built-in word list is shown with its size, and the strength is calculated honestly from it (words x log2 of list size).")
add("pin-code-generator", "tokens", "PIN Code Generator", "ឧបករណ៍បង្កើតលេខកូដ PIN",
    "Make random numeric PINs of 3 to 12 digits, and skip easy patterns such as 1111 or 1234.",
    "បង្កើតលេខកូដ PIN ចៃដន្យពី ៣ ដល់ ១២ ខ្ទង់ ហើយរំលងលំនាំងាយៗដូចជា 1111 ឬ 1234។",
    [count(5, 100), num("length", "PIN length", 6, 3, 12), boolean("avoid_patterns", "Skip easy patterns", True, "Skips three in a row that repeat or count up or down (111, 123, 321).")],
    GL["tokens"] + " A PIN is weak by nature (only 10 to the power of its length). Always combine it with an attempt limit.")
add("mac-address-generator", "tokens", "MAC Address Generator", "ឧបករណ៍បង្កើតអាសយដ្ឋាន MAC",
    "Make random MAC addresses for labs and virtual machines, in colon, hyphen, Cisco or plain format.",
    "បង្កើតអាសយដ្ឋាន MAC ចៃដន្យសម្រាប់មន្ទីរពិសោធន៍ និងម៉ាស៊ីនិម្មិត ជាទម្រង់ colon hyphen Cisco ឬធម្មតា។",
    [count(5, 1000), sel("format", "Format", "colon", [("colon", "AA:BB:CC:DD:EE:FF"), ("hyphen", "AA-BB-CC-DD-EE-FF"), ("cisco", "AABB.CCDD.EEFF"), ("plain", "AABBCCDDEEFF")]),
     boolean("uppercase", "Uppercase letters", True), sel("administration", "Address type", "local", [("local", "Locally administered (safe for labs)"), ("universal", "Universal (may clash with real devices)")]),
     sel("cast", "Cast", "unicast", [("unicast", "Unicast"), ("multicast", "Multicast")])],
    GL["tokens"] + " Addresses are random, not taken from any real manufacturer.")

# ============================================================================== 2. names, people, handles and identities (6)
add("username-generator", "identities", "Username Generator", "ឧបករណ៍បង្កើតឈ្មោះអ្នកប្រើ",
    "Make friendly random usernames such as lively_otter or bright.falcon42, with length and style options.",
    "បង្កើតឈ្មោះអ្នកប្រើចៃដន្យដែលងាយស្រួលចងចាំ ដូចជា lively_otter ឬ bright.falcon42 ជាមួយជម្រើសប្រវែង និងរចនាប័ទ្ម។",
    [count(10, 1000), sel("style", "Style", "adjective_noun", [("adjective_noun", "Adjective + noun"), ("noun_verb", "Noun + verb"), ("adjective_noun_number", "Adjective + noun + number"), ("single_word", "Word + number")]),
     sel("separator", "Separator", "underscore", [("underscore", "Underscore _"), ("dot", "Dot ."), ("dash", "Dash -"), ("none", "None")]), num("max_length", "Longest username", 20, 12, 32), boolean("lowercase", "Lowercase", True), SEED],
    GL["identities"])
add("random-name-generator", "identities", "Random Name Generator", "ឧបករណ៍បង្កើតឈ្មោះចៃដន្យ",
    "Make random first and last names for testing, stories and games, in international or Khmer style.",
    "បង្កើតនាមខ្លួន និងនាមត្រកូលចៃដន្យសម្រាប់ការសាកល្បង រឿង និងល្បែង ជាបែបអន្តរជាតិ ឬខ្មែរ។",
    [count(10, 1000), sel("origin", "Style", "international", [("international", "International"), ("khmer", "Khmer")]), sel("gender", "Gender", "any", [("any", "Any"), ("male", "Male"), ("female", "Female"), ("neutral", "Neutral")]),
     sel("format", "Format", "full", [("full", "First Last"), ("first", "First only"), ("last", "Last only"), ("first_middle_last", "First Middle Last"), ("last_first", "Last First")]), SEED],
    GL["identities"] + " Names are picked from a built-in list of common names. A match with a real person is a coincidence.")
add("fake-profile-generator", "identities", "Fake Profile Generator", "ឧបករណ៍បង្កើតប្រវត្តិរូបក្លែងក្លាយ",
    "Make complete fake test profiles (name, username, e-mail, phone, address, job, birth date) with a ready-to-copy JSON.",
    "បង្កើតប្រវត្តិរូបក្លែងក្លាយពេញលេញសម្រាប់ការសាកល្បង (ឈ្មោះ ឈ្មោះអ្នកប្រើ អ៊ីមែល ទូរស័ព្ទ អាសយដ្ឋាន ការងារ ថ្ងៃកំណើត) ជាមួយ JSON ដែលអាចចម្លងបាន។",
    [count(5, 100), sel("origin", "Name style", "international", [("international", "International"), ("khmer", "Khmer")]), sel("gender", "Gender", "any", [("any", "Any"), ("male", "Male"), ("female", "Female"), ("neutral", "Neutral")]),
     sel("domain", "E-mail domain", "example.com", [("example.com", "example.com"), ("example.org", "example.org"), ("example.net", "example.net"), ("mail.example.com", "mail.example.com"), ("test.invalid", "test.invalid")], "Reserved domains: mail can never reach a real person."), SEED],
    GL["identities"] + " Up to 100 profiles at once. Never use these profiles to create real accounts or to mislead anyone.")
add("random-email-address-generator", "identities", "Random Email Address Generator", "ឧបករណ៍បង្កើតអាសយដ្ឋានអ៊ីមែលចៃដន្យ",
    "Make fake e-mail addresses on reserved test domains such as example.com, for forms, databases and demos.",
    "បង្កើតអាសយដ្ឋានអ៊ីមែលក្លែងក្លាយលើដែនសាកល្បងដែលបានកក់ទុក ដូចជា example.com សម្រាប់ទម្រង់បែបបទ មូលដ្ឋានទិន្នន័យ និងការបង្ហាញ។",
    [count(10, 1000), sel("domain", "Domain", "example.com", [("example.com", "example.com"), ("example.org", "example.org"), ("example.net", "example.net"), ("mail.example.com", "mail.example.com"), ("test.invalid", "test.invalid")], "Only reserved test domains are offered, so nobody real receives mail."),
     sel("style", "Style", "name", [("name", "first.last12"), ("username", "adjective+noun12"), ("random_id", "user + random letters"), ("plus_tag", "first.last+tag")]), SEED],
    GL["identities"])
add("random-company-brand-name-generator", "identities", "Random Company & Brand Name Generator", "ឧបករណ៍បង្កើតឈ្មោះក្រុមហ៊ុន និងម៉ាកចៃដន្យ",
    "Get random company and brand name ideas, from compound words to invented names, for any industry.",
    "ទទួលបានគំនិតឈ្មោះក្រុមហ៊ុន និងម៉ាកចៃដន្យ ពីពាក្យផ្សំ ដល់ឈ្មោះបង្កើតថ្មី សម្រាប់គ្រប់វិស័យ។",
    [count(10, 1000), sel("industry", "Industry", "any", [("any", "Any"), ("tech", "Technology"), ("food", "Food"), ("finance", "Finance"), ("health", "Health"), ("retail", "Retail")]),
     sel("style", "Style", "mixed", [("mixed", "Mixed"), ("compound", "Compound word (Cedarbeacon)"), ("word_suffix", "Word + suffix (Summit Labs)"), ("invented", "Invented (Novaora)")]), SEED],
    GL["identities"] + " These are random ideas only. Check trademarks and domain names before you use one.")
add("random-address-generator", "identities", "Random Address Generator", "ឧបករណ៍បង្កើតអាសយដ្ឋានចៃដន្យ",
    "Make fictional street addresses for testing forms and databases, in a generic or Cambodia-style layout.",
    "បង្កើតអាសយដ្ឋានផ្លូវប្រឌិតសម្រាប់សាកល្បងទម្រង់បែបបទ និងមូលដ្ឋានទិន្នន័យ ជាបែបទូទៅ ឬបែបកម្ពុជា។",
    [count(10, 1000), sel("country", "Layout", "generic", [("generic", "Generic"), ("cambodia", "Cambodia-style")]), SEED],
    GL["identities"] + " Streets, cities and postal codes are invented and are marked fictional. Do not use them to ship or register anything.")

# ============================================================================== 3. games, draws, teams and decisions (7)
add("dice-roller", "games", "Dice Roller", "ឧបករណ៍ទម្លាក់កូនគុជ",
    "Roll dice with standard notation such as 2d6, 3d8+2 or 2d20kh1+5 (keep highest), with every die shown.",
    "ទម្លាក់កូនគុជតាមសញ្ញាណស្តង់ដារ ដូចជា 2d6 3d8+2 ឬ 2d20kh1+5 (រក្សាខ្ពស់បំផុត) ព្រមទាំងបង្ហាញកូនគុជនីមួយៗ។",
    [text("notation", "Dice", "2d6", "For example 2d6 or 2d20kh1+5", "2d20kh1+5", "NdM, add + or - and numbers or more dice. kh1 keeps the highest 1, kl1 the lowest 1.", True),
     num("rolls", "Roll it this many times", 1, 1, 100), SEED],
    GL["games"] + " At most 100 dice per roll (2 to 1,000 sides). Bad notation is refused with INVALID_DICE.")
add("coin-flip-simulator", "games", "Coin Flip Simulator", "ឧបករណ៍ក្លែងធ្វើការបោះកាក់",
    "Flip a coin once or up to 1,000 times and see heads, tails, percentages and the longest streak.",
    "បោះកាក់ម្តង ឬរហូតដល់ ១០០០ ដង ហើយមើលក្បាល កន្ទុយ ភាគរយ និងរង្វាស់ជាប់គ្នាវែងបំផុត។",
    [num("flips", "Number of flips", 1, 1, 1000), text("heads_label", "Heads label", "Heads", None, None, "Rename the sides, for example Yes and No."), text("tails_label", "Tails label", "Tails"),
     num("heads_chance", "Chance of heads (%)", 50, 0, 100, "50 is a fair coin."), SEED],
    GL["games"])
add("lottery-number-generator", "games", "Lottery Number Generator", "ឧបករណ៍បង្កើតលេខឆ្នោត",
    "Pick random lottery numbers for any game: how many to pick, the highest number, bonus balls and many tickets.",
    "ជ្រើសរើសលេខឆ្នោតចៃដន្យសម្រាប់ល្បែងណាមួយ៖ ចំនួនត្រូវជ្រើស លេខខ្ពស់បំផុត លេខបន្ថែម និងសន្លឹកច្រើន។",
    [num("pick", "Numbers to pick", 6, 1, 50), num("pool", "Highest number", 49, 2, 1000, "Numbers go from 1 to this."), num("tickets", "Tickets", 5, 1, 100),
     num("bonus_pick", "Bonus numbers", 0, 0, 10, "0 means no bonus."), num("bonus_pool", "Highest bonus number", 10, 1, 1000), SEED],
    GL["games"] + " You cannot pick more numbers than the pool. Random numbers do not improve your odds and nothing here predicts a draw.")
add("playing-card-shuffler-drawer", "games", "Playing Card Shuffler & Drawer", "ឧបករណ៍ក្រឡុក និងចាប់ជ្រើសបៀរ",
    "Shuffle a deck (or several) and deal hands of cards, with optional jokers.",
    "ក្រឡុកបៀរមួយឈុត (ឬច្រើនឈុត) ហើយចែកបៀរជាកណ្តាប់ ជាមួយជូកឺជាជម្រើស។",
    [num("draw", "Cards per hand", 5, 1, 432), num("hands", "Number of hands", 1, 1, 10), num("decks", "Number of decks", 1, 1, 8), boolean("jokers", "Include 2 jokers per deck", False), SEED],
    GL["games"] + " You cannot draw more cards than the deck holds.")
add("random-team-generator", "games", "Random Team Generator", "ឧបករណ៍បែងចែកក្រុមចៃដន្យ",
    "Split a list of names into fair random teams whose sizes differ by at most one person.",
    "បែងចែកបញ្ជីឈ្មោះទៅជាក្រុមចៃដន្យដោយយុត្តិធម៌ ដែលទំហំក្រុមខុសគ្នាមិនលើសមួយនាក់។",
    [area("names", "Names (one per line)", "One name per line", "Dara\nSophea\nVisal\nChenda\nRithy\nMony\nSokha", "Duplicates are ignored. At least 2 names."), num("teams", "Number of teams", 2, 2, 100),
     text("team_prefix", "Team name", "Team", None, None, "For example Team gives Team 1, Team 2."), SEED],
    GL["games"] + " At most 500 names. You need at least as many names as teams.")
add("spin-wheel-decision-maker", "games", "Spin Wheel Decision Maker", "ឧបករណ៍ជ្រើសរើសដោយវិលកង់",
    "Let a random wheel pick from your options. Spin once, many times, or remove each winner until all are picked.",
    "ឱ្យកង់ចៃដន្យជ្រើសរើសពីជម្រើសរបស់អ្នក។ វិលម្តង ច្រើនដង ឬដកអ្នកឈ្នះចេញម្តងមួយៗរហូតអស់។",
    [area("options", "Options (one per line)", "One option per line", "Pizza\nNoodles\nRice\nSalad", "At least 2 options."), num("spins", "Number of spins", 1, 1, 100), boolean("eliminate", "Remove each winner from the wheel", False), SEED],
    GL["games"] + " Every option has the same chance. For uneven chances use the Weighted Random Selector.")
add("bingo-card-generator", "games", "Bingo Card Generator", "ឧបករណ៍បង្កើតកាតប៊ីងហ្គោ",
    "Make valid 5x5 bingo cards (B-I-N-G-O, numbers 1-75) with a free centre square and an optional ball-call order.",
    "បង្កើតកាតប៊ីងហ្គោ 5x5 ត្រឹមត្រូវ (B-I-N-G-O លេខ ១-៧៥) ជាមួយប្រអប់កណ្តាលឥតគិតថ្លៃ និងលំដាប់ហៅបាល់ជាជម្រើស។",
    [num("cards", "Number of cards", 4, 1, 20), boolean("free_space", "Free centre square", True), boolean("call_sequence", "Include a shuffled ball-call order", False), SEED],
    GL["games"] + " At most 20 cards. Each column uses its own range (B 1-15, I 16-30, N 31-45, G 46-60, O 61-75) with no repeats on a card.")

# ============================================================================== 4. colours, network, strings and QA seeds (7)
add("random-color-generator", "qa", "Random Color Generator", "ឧបករណ៍បង្កើតពណ៌ចៃដន្យ",
    "Make random colours with HEX, RGB and HSL codes, swatches, and styles from pastel to vivid or dark.",
    "បង្កើតពណ៌ចៃដន្យជាមួយកូដ HEX RGB និង HSL ប្រអប់ពណ៌ និងរចនាប័ទ្មពីពណ៌ស្រាល ដល់ភ្លឺ ឬងងឹត។",
    [count(10, 200), sel("scheme", "Style", "any", [("any", "Any"), ("pastel", "Pastel"), ("vivid", "Vivid"), ("dark", "Dark"), ("light", "Light"), ("grayscale", "Grayscale")]), SEED],
    GL["qa"] + " At most 200 colours.")
add("random-ip-address-generator", "qa", "Random IP Address Generator", "ឧបករណ៍បង្កើតអាសយដ្ឋាន IP ចៃដន្យ",
    "Make random IPv4 or IPv6 addresses from safe documentation ranges, private ranges or the public range.",
    "បង្កើតអាសយដ្ឋាន IPv4 ឬ IPv6 ចៃដន្យពីជួរឯកសារដែលមានសុវត្ថិភាព ជួរឯកជន ឬជួរសាធារណៈ។",
    [count(10, 1000), sel("version", "Version", "4", [("4", "IPv4"), ("6", "IPv6")]), sel("range", "Range", "documentation", [("documentation", "Documentation (safe, reserved)"), ("private", "Private (10.x, 172.16.x, 192.168.x)"), ("public", "Public (may be real)")]),
     boolean("compressed", "Short IPv6 form", True), SEED],
    GL["qa"] + " The documentation ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24, 2001:db8::/32) are reserved and never routed. Public addresses may belong to real servers: do not scan or connect to them.")
add("random-date-time-generator", "qa", "Random Date & Time Generator", "ឧបករណ៍បង្កើតកាលបរិច្ឆេទ និងពេលវេលាចៃដន្យ",
    "Make random dates and times between two dates, in ISO, US, European, long or Unix format, weekdays only if you like.",
    "បង្កើតកាលបរិច្ឆេទ និងពេលវេលាចៃដន្យរវាងកាលបរិច្ឆេទពីរ ជាទម្រង់ ISO អាមេរិក អឺរ៉ុប វែង ឬ Unix ហើយអាចយកតែថ្ងៃធ្វើការ។",
    [count(10, 1000), text("start_date", "From date", "2020-01-01", "YYYY-MM-DD", "2020-01-01", "Year-month-day."), text("end_date", "To date", "2030-12-31", "YYYY-MM-DD", "2030-12-31"),
     sel("format", "Format", "iso", [("iso", "2026-12-31"), ("us", "12/31/2026"), ("eu", "31/12/2026"), ("long", "31 Dec 2026"), ("unix", "Unix seconds")]), boolean("include_time", "Include a random time", True), boolean("weekdays_only", "Weekdays only (Mon-Fri)", False), SEED],
    GL["qa"] + " Dates must be YYYY-MM-DD (INVALID_DATE otherwise), the end must not be before the start, and the range is at most 200 years. Times have no time zone.")
add("random-string-generator", "qa", "Random String Generator", "ឧបករណ៍បង្កើតខ្សែអក្សរចៃដន្យ",
    "Make secure random strings and passwords-style text from the character sets you choose, up to 4,096 characters.",
    "បង្កើតខ្សែអក្សរចៃដន្យដ៏មានសុវត្ថិភាព ពីសំណុំតួអក្សរដែលអ្នកជ្រើស រហូតដល់ ៤០៩៦ តួអក្សរ។",
    [num("length", "Length", 16, 1, 4096), num("count", "How many", 5, 1, 500), boolean("lowercase", "Lowercase a-z", True), boolean("uppercase", "Uppercase A-Z", True), boolean("digits", "Numbers 0-9", True), boolean("symbols", "Symbols", False),
     text("extra_characters", "Extra characters", None, "For example äöü", "äöü", "Added to the character set (100 max, no spaces)."), boolean("exclude_ambiguous", "Skip look-alikes (O 0 l 1 I)", False), boolean("ensure_each_set", "Include at least one of each set", True)],
    GL["qa"] + " There is no seed option: results cannot be repeated. The total output is limited to 200,000 characters.")
add("random-word-generator", "qa", "Random Word Generator", "ឧបករណ៍បង្កើតពាក្យចៃដន្យ",
    "Get random English words (nouns, adjectives, verbs), filtered by first letters and minimum length.",
    "ទទួលបានពាក្យអង់គ្លេសចៃដន្យ (នាម គុណនាម កិរិយាសព្ទ) ដោយចម្រោះតាមអក្សរដំបូង និងប្រវែងអប្បបរមា។",
    [count(10, 200), sel("type", "Type", "any", [("any", "Any"), ("noun", "Nouns"), ("adjective", "Adjectives"), ("verb", "Verbs")]), text("starts_with", "Starts with (optional)", None, "For example s", "s", "Letters only, up to 5."),
     num("min_length", "Shortest word", 3, 1, 20), boolean("capitalize", "Capitalize", False), boolean("unique", "No repeated words", True), SEED],
    GL["qa"] + " Words come from a built-in list, not the internet.")
add("random-hex-bytes-generator", "qa", "Random Hex Bytes Generator", "ឧបករណ៍បង្កើតបៃ Hex ចៃដន្យ",
    "Make secure random bytes as hex, spaced hex, a C array or base64, for keys, IVs, salts and test data.",
    "បង្កើតបៃចៃដន្យដ៏មានសុវត្ថិភាព ជា hex hex មានចន្លោះ អារេ C ឬ base64 សម្រាប់កូនសោ IV salt និងទិន្នន័យសាកល្បង។",
    [num("bytes", "Number of bytes", 16, 1, 4096), num("count", "How many", 3, 1, 100), sel("format", "Format", "hex", [("hex", "hex (lowercase)"), ("HEX", "HEX (uppercase)"), ("spaced", "Spaced (AA BB CC)"), ("c_array", "C array (0xAA, 0xBB)"), ("base64", "Base64")])],
    GL["qa"] + " Always secure and never seeded. Bytes are shown once and not stored.")
add("weighted-random-selector", "qa", "Weighted Random Selector", "ឧបករណ៍ជ្រើសរើសចៃដន្យតាមទម្ងន់",
    "Pick items where some are more likely than others. Give each line a weight and see expected versus actual results.",
    "ជ្រើសរើសធាតុដែលខ្លះមានលទ្ធភាពខ្ពស់ជាងខ្លះ។ ដាក់ទម្ងន់ក្នុងបន្ទាត់នីមួយៗ ហើយមើលលទ្ធផលរំពឹង និងពិតប្រាកដ។",
    [area("items", "Items and weights (one per line)", "name, weight", "Common, 70\nRare, 25\nEpic, 5", "Write name, weight on each line. A line with no weight counts as 1."), num("draws", "Number of draws", 1, 1, 10000),
     boolean("with_replacement", "Allow the same item twice", True), SEED],
    GL["qa"] + " Weights must be finite numbers greater than 0 (INVALID_WEIGHT otherwise). Without repeats you can draw at most as many items as you listed.")

assert len(T) == 26 and len({t["slug"] for t in T}) == 26, len(T)
out = []
for i, t in enumerate(T, 1):
    out.append({
        "code": f"rand_{i:03d}", "slug": t["slug"], "categoryCode": "cat_random", "name": t["en"], "khName": t["kh"], "shortDescription": t["den"], "khShortDesc": t["dkh"],
        "limitations": t["limits"] or GL[t["group"]], "group": t["group"], "strategy": "SERVER_PYTHON", "engineCode": t["slug"], "status": "READY", "sortOrder": i,
        "definition": {"files": None, "options": t["options"], "output": "json"},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
