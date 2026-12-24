"""
DAWAI DOST - THE BRAIN (backend)

This file does all the thinking. It has no buttons and no screens.
The screens are in app.py, and app.py calls the functions written here.

What the brain can do:
  1. Remember medicines        (save them in a file)
  2. Check the expiry date     (compare with today's date)
  3. Make the Hindi sentence   (what Dadaji will hear)
  4. Ask AI to read a photo    (Gemini, needs internet)
  5. Make and read QR stickers (works without internet)
  6. Keep the voice files      (recorded, or made by a voice service)
  7. Keep a report card of the AI's mistakes
"""

import calendar
import datetime
import difflib
import io
import json
import os
import re

import cv2
import numpy as np
import qrcode
import requests
from dotenv import load_dotenv
from google import genai
from google.genai import types
from PIL import Image, ImageDraw, ImageFont, ImageOps

# ---------------------------------------------------------------
# WHERE THINGS ARE KEPT
# ---------------------------------------------------------------
HERE = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(HERE, "my_keys.env"))  # secret keys live in this file

DATA = os.environ.get("DAWAI_DATA", os.path.join(HERE, "data"))
PHOTOS = os.path.join(DATA, "photos")
AUDIO = os.path.join(DATA, "audio")
QR = os.path.join(DATA, "qr")
MEDICINES_FILE = os.path.join(DATA, "medicines.json")
AI_LOG_FILE = os.path.join(DATA, "ai_log.json")
SETTINGS_FILE = os.path.join(DATA, "settings.json")

for folder in [DATA, PHOTOS, AUDIO, QR]:
    os.makedirs(folder, exist_ok=True)

# ---------------------------------------------------------------
# THE WORDS WE USE (English on screen -> Hindi in the voice)
# ---------------------------------------------------------------
USES = {
    "Blood pressure": "ब्लड प्रेशर",
    "Sugar (diabetes)": "शुगर",
    "Fever": "बुखार",
    "Pain": "दर्द",
    "Gas / acidity": "गैस और एसिडिटी",
    "Cough and cold": "खांसी-जुकाम",
    "Infection (antibiotic)": "इन्फेक्शन",
    "Heart": "दिल",
    "Thyroid": "थायराइड",
    "Allergy": "एलर्जी",
    "Vitamin / strength": "ताकत और विटामिन",
}

TIMES = {"Morning": "सुबह", "Afternoon": "दोपहर", "Night": "रात"}

FOOD = {
    "After food": "खाने के बाद",
    "Before food": "खाने से पहले",
    "Any time": "",
}

DOSES = {
    "1 tablet": "एक गोली लेनी है",
    "2 tablets": "दो गोली लेनी हैं",
    "Half tablet": "आधी गोली लेनी है",
    "1 spoon (syrup)": "एक चम्मच लेना है",
}

WHO_CHOICES = ["दादाजी", "दादीजी", "नानाजी", "नानीजी"]

# The small warning we show wherever the AI has read something.
AI_NOTE = "🤖 Read by AI. AI can be wrong, so always check with the real pack and your doctor."

HINDI_MONTHS = [
    "जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून",
    "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर",
]


# ---------------------------------------------------------------
# 1. REMEMBER MEDICINES
# ---------------------------------------------------------------
def read_json(path, default):
    """Open a JSON file. If it is not there yet, give back the default."""
    if not os.path.exists(path):
        return default
    with open(path, "r", encoding="utf-8") as file:
        return json.load(file)


def write_json(path, data):
    """Save data into a JSON file so it is still there tomorrow."""
    with open(path, "w", encoding="utf-8") as file:
        json.dump(data, file, ensure_ascii=False, indent=2)


def load_medicines():
    return read_json(MEDICINES_FILE, [])


def save_medicines(medicines):
    write_json(MEDICINES_FILE, medicines)


def find_medicine(med_id):
    for med in load_medicines():
        if med["id"] == med_id:
            return med
    return None


def next_id(medicines):
    """Medicines are called D1, D2, D3 ... Find the next free number."""
    biggest = 0
    for med in medicines:
        number = int(med["id"][1:])
        if number > biggest:
            biggest = number
    return "D" + str(biggest + 1)


def add_medicine(name, strength, use, when, food, dose, exp_month, exp_year, photo_bytes, salt=""):
    """Put one new medicine on the shelf and return it."""
    medicines = load_medicines()
    med = {
        "id": next_id(medicines),
        "name": name.strip(),
        "strength": strength.strip(),
        "salt": salt.strip(),
        "use": use,
        "when": when,
        "food": food,
        "dose": dose,
        "exp_month": int(exp_month),
        "exp_year": int(exp_year),
        "photo": "",
        "voice": "",
        "added": datetime.date.today().isoformat(),
    }
    if photo_bytes:
        med["photo"] = med["id"] + ".jpg"
        with open(os.path.join(PHOTOS, med["photo"]), "wb") as file:
            file.write(photo_bytes)
    medicines.append(med)
    save_medicines(medicines)
    return med


def update_medicine(changed):
    """Save a medicine again after something in it changed."""
    medicines = load_medicines()
    for position, med in enumerate(medicines):
        if med["id"] == changed["id"]:
            medicines[position] = changed
    save_medicines(medicines)


def delete_medicine(med_id):
    """Remove a medicine and its photo, voice and QR files."""
    med = find_medicine(med_id)
    if med is None:
        return
    for path in [photo_path(med), voice_path(med), qr_path(med)]:
        if path and os.path.exists(path):
            os.remove(path)
    save_medicines([m for m in load_medicines() if m["id"] != med_id])


def photo_path(med):
    return os.path.join(PHOTOS, med["photo"]) if med.get("photo") else ""


def voice_path(med):
    return os.path.join(AUDIO, med["voice"]) if med.get("voice") else ""


def qr_path(med):
    return os.path.join(QR, med["id"] + ".png")


def load_settings():
    settings = read_json(SETTINGS_FILE, {})
    settings.setdefault("who", "दादाजी")
    return settings


def save_settings(settings):
    write_json(SETTINGS_FILE, settings)


# ---------------------------------------------------------------
# 2. CHECK THE EXPIRY DATE
# ---------------------------------------------------------------
def expiry_status(med, today=None):
    """
    Medicines print only month and year, like 03/2027.
    That means the medicine is good until the LAST day of that month.
    Returns a word ("expired", "soon" or "ok") and the days left.
    """
    if today is None:
        today = datetime.date.today()
    last_day = calendar.monthrange(med["exp_year"], med["exp_month"])[1]
    expiry_date = datetime.date(med["exp_year"], med["exp_month"], last_day)
    days_left = (expiry_date - today).days

    if days_left < 0:
        return "expired", days_left
    if days_left <= 30:
        return "soon", days_left
    return "ok", days_left


# ---------------------------------------------------------------
# 3. MAKE THE HINDI SENTENCE
# ---------------------------------------------------------------
def build_sentence(med, who):
    """Join small Hindi pieces into the sentence Dadaji will hear."""
    use = USES.get(med["use"], med["use"])  # typed-in uses stay as typed
    when = " और ".join(TIMES[t] for t in med["when"])
    food = FOOD.get(med["food"], "")
    dose = DOSES.get(med["dose"], med["dose"])

    how = " ".join(piece for piece in [when, food, dose] if piece)
    good_till = HINDI_MONTHS[med["exp_month"] - 1] + " " + str(med["exp_year"])

    return (
        f"{who}, ये {med['name']} है। "
        f"ये {use} की दवा है। "
        f"{how}। "
        f"ये दवा {good_till} तक ठीक है।"
    )


def warning_sentence(who):
    return f"रुकिए {who}! ये दवा एक्सपायर हो गई है। इसे मत लीजिए।"


# ---------------------------------------------------------------
# 4. ASK AI TO READ A PHOTO  (needs internet)
# ---------------------------------------------------------------
AI_MODEL = os.environ.get("GEMINI_MODEL", "").strip() or "gemini-flash-latest"

AI_QUESTION = """
These photos show ONE medicine pack (a strip, bottle or box) from India.
Some photos are the SAME picture turned around (rotated 90, 180 or 270 degrees),
because the pack may have been held upside down or sideways. Read the text from
whichever view shows it the right way up. The strip may be cut or opened, so
some text may be missing. Read ONLY what is printed. Never guess.

A pack usually prints TWO dates. Do NOT mix them up:
- MANUFACTURING date: labelled MFG, Mfg. Dt., MFD, Mfd., Manufactured, Mfg Date,
  DOM, D.O.M., PKD, Packed on. It is the OLDER date.
- EXPIRY date: labelled EXP, Exp. Dt., Expiry, Use before, Use by, Best before,
  Valid upto. It is the LATER date.
On strips both dates are often printed together with the batch number, like
"B.No. AB123  MFG.03/2025  EXP.02/2027", often embossed or faint.
The batch number (B.No., Batch, Lot) is NOT a date. MRP and prices are not dates.

Reply in JSON with exactly these keys:
  "name": the brand name printed biggest on the pack, or "",
  "strength": like "500 mg", or "" if not printed,
  "salt": the composition / generic name if printed, or "",
  "use": what this medicine is mainly used for, decided from the printed
         composition. Choose ONLY from this list: {uses}. If not sure, "".
  "dates": a list with EVERY date you can see, each as
       {"label": the exact word(s) printed just before or above the date, or "" if none,
        "kind": "MFG" or "EXP" or "UNKNOWN",
        "month": 1-12 or null, "year": 4 digits or null},
  "best_before_months": a number if the pack says something like
       "Best before 24 months from manufacture", else null,
  "upside_down": true if the text in the FIRST photo was upside down or sideways,
  "dates_clear": true only if you could clearly read the label next to every date.
Do not give any dose.
""".replace("{uses}", "; ".join(USES))


# ---------------------------------------------------------------
# 4b. WHICH DATE IS THE EXPIRY?  (our own rules, not the AI's)
# The AI only tells us every date it SEES and the word printed next to it.
# These rules decide which one is the expiry, so MFG is never read as EXP.
# ---------------------------------------------------------------
EXP_WORDS = re.compile(r"\b(exp|expiry|expires?|e\.?\s?d\.?|use\s*(before|by)|best\s*before|bb|"
                       r"valid\s*(up\s*)?(to|till)|u\.?b\.?)\b", re.I)
MFG_WORDS = re.compile(r"\b(mfg|mfd|mf|mft|manuf\w*|mfg\.?\s*d\w*|d\.?\s?o\.?\s?m\.?|pkd|packed|"
                       r"p\.?\s?d\.?|date\s*of\s*(mfg|manuf\w*))\b", re.I)


def month_number(date):
    """Count months from year 0, so two dates are easy to compare."""
    return date["year"] * 12 + date["month"] - 1


def from_month_number(number):
    return {"month": number % 12 + 1, "year": number // 12}


def show_date(date):
    return f"{date['month']:02d}/{date['year']}" if date else "?"


def kind_of(date):
    """MFG or EXP? The printed word decides first, the AI's answer second."""
    label = str(date.get("label") or "")
    exp = bool(EXP_WORDS.search(label))
    mfg = bool(MFG_WORDS.search(label))
    if exp and not mfg:
        return "EXP"
    if mfg and not exp:
        return "MFG"
    ai = str(date.get("kind") or "").upper()
    return ai if ai in ("EXP", "MFG") else "UNKNOWN"


def to_int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def decide_dates(reply, today=None):
    """
    Look at every date the AI saw and decide the MFG and EXPIRY dates.
    Returns {"expiry", "mfg", "sure", "note"}. If we are not sure, the
    expiry is NOT filled in, and the person reads it from the pack.
    """
    if today is None:
        today = datetime.date.today()
    this_month = today.year * 12 + today.month - 1
    dates = []
    for item in reply.get("dates") or []:
        if not isinstance(item, dict):
            continue
        month, year = to_int(item.get("month")), to_int(item.get("year"))
        if year is not None and year < 100:  # "27" means 2027
            year += 2000
        if not month or not 1 <= month <= 12 or not year or not 2010 <= year <= 2045:
            continue
        date = {"month": month, "year": year, "kind": kind_of(item),
                "label": str(item.get("label") or "")[:30]}
        if not any(month_number(d) == month_number(date) and d["kind"] == date["kind"] for d in dates):
            dates.append(date)

    def of(kind):
        return sorted([d for d in dates if d["kind"] == kind], key=month_number)

    mfg = (of("MFG") or [None])[0]
    exp = (of("EXP") or [None])[-1]
    unknown = of("UNKNOWN")
    notes = []
    sure = True

    if not exp and not mfg and len(unknown) >= 2:  # two dates, no labels: later one is expiry
        mfg, exp = unknown[0], unknown[-1]
        notes.append("No labels seen, so the later date was taken as expiry.")
        sure = False
    elif not exp and unknown:
        later = [d for d in unknown if not mfg or month_number(d) > month_number(mfg)]
        if mfg and later:
            exp = later[-1]
        elif not mfg:
            notes.append(f"Only one date ({show_date(unknown[0])}) was seen without a label. It may be the MFG date.")
    elif exp and not mfg and unknown:
        earlier = [d for d in unknown if month_number(d) < month_number(exp)]
        if earlier:
            mfg = earlier[0]

    months = to_int(reply.get("best_before_months"))  # "Best before 24 months from manufacture"
    if not exp and mfg and months and 0 < months <= 120:
        exp = from_month_number(month_number(mfg) + months - 1)
        notes.append(f"Expiry worked out as MFG {show_date(mfg)} + {months} months.")

    if exp and mfg and month_number(exp) < month_number(mfg):  # expiry can never come before MFG
        exp, mfg = mfg, exp
        notes.append("The two dates were swapped (expiry must come after MFG).")
        sure = False
    if exp and mfg and month_number(exp) == month_number(mfg):
        notes.append("MFG and expiry look the same. Please check.")
        exp, sure = None, False
    if exp and mfg:  # medicines last between 3 months and 6 years
        life = month_number(exp) - month_number(mfg)
        if life < 3 or life > 72:
            notes.append(f"MFG {show_date(mfg)} and EXP {show_date(exp)} look wrong together.")
            sure = False
    if mfg and month_number(mfg) > this_month + 1:  # MFG cannot be in the future
        notes.append(f"MFG {show_date(mfg)} is in the future, so a date was misread.")
        sure = False
    if exp and not mfg and not EXP_WORDS.search(exp.get("label", "")) and reply.get("dates_clear") is False:
        sure = False

    if not exp and mfg and not notes:
        notes.append(f"Only the MFG date ({show_date(mfg)}) was seen. The expiry part may be cut off.")
    if not exp and not dates:
        notes.append("No date was seen.")
    if not exp:
        sure = False
    return {
        "expiry": {"month": exp["month"], "year": exp["year"]} if exp else None,
        "mfg": {"month": mfg["month"], "year": mfg["year"]} if mfg else None,
        "sure": sure,
        "note": " ".join(notes),
    }


def prepare_photo(raw_bytes, biggest_side=1600):
    """Turn any photo into a normal-sized JPEG so it is quick to send and save."""
    picture = Image.open(io.BytesIO(raw_bytes))
    picture = ImageOps.exif_transpose(picture).convert("RGB")
    picture.thumbnail((biggest_side, biggest_side))
    out = io.BytesIO()
    picture.save(out, format="JPEG", quality=90)
    return out.getvalue()


def turned_copies(photo_bytes, ways):
    """The same photo turned around (90, 180, 270 degrees), so an upside-down pack can be read."""
    picture = Image.open(io.BytesIO(photo_bytes)).convert("RGB")
    copies = []
    for degrees in ways:
        out = io.BytesIO()
        picture.rotate(-degrees, expand=True).save(out, format="JPEG", quality=85)
        copies.append(out.getvalue())
    return copies


def all_sides(photos):
    """1 or 2 photos: send each one turned 4 ways. 3 photos: send each one twice (normal + upside down)."""
    ways = [0, 90, 180, 270] if len(photos) <= 2 else [0, 180]
    every = []
    for photo in photos:
        every += turned_copies(photo, ways)
    return every


def parse_ai_reply(text):
    """
    The AI replies with text. Turn it into a clean Python dictionary.
    If the reply is rubbish, return None - we never trust it blindly.
    """
    if not text:
        return None
    text = text.strip()
    if text.startswith("```"):  # sometimes the AI wraps its answer in ``` marks
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    try:
        reply = json.loads(text)
    except json.JSONDecodeError:
        return None
    if not isinstance(reply, dict):
        return None

    guess = {
        "name": str(reply.get("name") or "").strip(),
        "strength": str(reply.get("strength") or "").strip(),
        "salt": str(reply.get("salt") or "").strip(),
        "expiry_month": None,
        "expiry_year": None,
        # the AI may only SUGGEST a use, and only one from our own list
        "use": reply.get("use") if reply.get("use") in USES else "",
    }
    dates = decide_dates(reply)
    # One AI read a date that is already past: often a misread year (2022 for 2027). Check it, never "sure".
    today = datetime.date.today()
    if dates["sure"] and dates["expiry"] and dates["expiry"]["year"] * 12 + dates["expiry"]["month"] - 1 < today.year * 12 + today.month - 1:
        dates = {**dates, "sure": False, "note": (dates["note"] + " Only one AI read this expiry and it is already past. Please check the pack.").strip()}
    if dates["sure"] and dates["expiry"]:  # only a date we are SURE about is filled in
        guess["expiry_month"] = dates["expiry"]["month"]
        guess["expiry_year"] = dates["expiry"]["year"]
    guess["mfg"] = dates["mfg"]
    guess["seen_expiry"] = dates["expiry"]
    guess["date_sure"] = bool(dates["sure"] and dates["expiry"])
    guess["date_note"] = dates["note"]
    return guess


def ai_ready():
    return bool(os.environ.get("GEMINI_API_KEY", "").strip())


def read_medicine_photos(photos):
    """
    Send 1, 2 or 3 photos of the same pack to Gemini and ask what is printed.
    (The name is usually on the front and the expiry date on the back,
    so more than one photo helps.)
    Returns (guess, message). guess is None when the AI could not help.
    """
    if not ai_ready():
        return None, "No Gemini key found in my_keys.env. Type the details yourself."
    try:
        client = genai.Client(api_key=os.environ["GEMINI_API_KEY"].strip())
        reply = client.models.generate_content(
            model=AI_MODEL,
            contents=[
                types.Part.from_bytes(data=photo, mime_type="image/jpeg")
                for photo in all_sides(photos)
            ] + [AI_QUESTION],
            config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0),
        )
        guess = parse_ai_reply(reply.text)
    except Exception as problem:  # no internet, wrong key, AI is busy ...
        return None, f"The AI could not be reached ({type(problem).__name__}). Type the details yourself."

    if guess is None or not guess["name"]:
        return None, "The AI could not read this photo. Type the details yourself."
    return guess, "The AI has filled the boxes below. CHECK every box with the real pack!"


def dates_line(guess):
    """One English line about the dates the AI read, for the screen."""
    if not guess or "date_sure" not in guess:
        return ""
    mfg = f"MFG {show_date(guess['mfg'])} · " if guess.get("mfg") else ""
    if guess["date_sure"]:
        return f"📅 Pack dates read: {mfg}EXP {guess['expiry_month']:02d}/{guess['expiry_year']}"
    return ("📅 Could not read the EXPIRY date for sure. " + guess.get("date_note", "")
            + " Turn the pack so the EXP date faces the camera and try again.")


# Words printed on packs that are not part of the name.
NOISE_WORDS = r"\b(tablets?|tabs?|capsules?|caps?|syrup|suspension|mg|mcg|ml|ip)\b"


def name_letters(text):
    """Only the letters of a medicine name: "Telma 40 Tablet" -> "telma"."""
    text = re.sub(NOISE_WORDS, " ", text.lower())
    return re.sub(r"[^a-z]", "", text)


def match_medicine(guess, medicines):
    """
    The AI read a name from a pack. Which medicine on our shelf is it?
    Rule 1: the letters of the name must be the same. (In a long name one
            misread letter is allowed, but an extra letter is not:
            Pan and Pan D are different medicines.)
    Rule 2: the numbers must match exactly, because Telma 40 and
            Telma 80 are different medicines.
    Rule 3: if zero or more than one medicine fits, or the number is
            missing, we say "not sure" (None). We never guess.
    """
    letters = name_letters

    def numbers(text):
        return set(re.findall(r"\d+(?:\.\d+)?", text))

    def letters_alike(a, b):
        if a == b:
            return len(a) > 0
        if len(a) != len(b) or len(a) < 6:
            return False
        different = sum(1 for x, y in zip(a, b) if x != y)
        return different <= 1

    ai_letters = letters(guess["name"])
    ai_name_numbers = numbers(guess["name"])
    ai_numbers = numbers(guess["name"] + " " + guess["strength"])

    fits = []
    for med in medicines:
        if not letters_alike(ai_letters, letters(med["name"])):
            continue
        needed = numbers(med["name"])                       # like the 40 in "Telma 40"
        med_numbers = numbers(med["name"] + " " + med["strength"])
        if needed and not ai_numbers:
            continue                                        # the AI saw no number: not sure
        if not needed <= ai_numbers or not ai_name_numbers <= med_numbers:
            continue                                        # a number is different
        name_only = needed and not str(guess.get("strength") or "").strip() and needed <= ai_name_numbers
        if ai_numbers != med_numbers and not (name_only and ai_numbers <= med_numbers):
            continue                                        # every strength number must be the same
        fits.append(med)

    if len(fits) == 1:
        return fits[0]
    return None


# ---------------------------------------------------------------
# 4b. CHECK THE MEDICINE INSIDE, NOT ONLY THE NAME OUTSIDE
# ---------------------------------------------------------------
# Every pack must print the real medicine name (the salt) in small letters.
# The AI only reads it. Our own table (inside.py, same as the website's lib/inside.js) says what it is for.
from inside import inside_of, use_of_inside, check_inside, shared_inside, USE_HINDI


def looks_like(a, b):
    """Share of letter pairs in common, 0.4 or more = the names look alike (same as the website's looksLike)."""
    pa = [a[i:i + 2] for i in range(len(a) - 1)]
    pb = [b[i:i + 2] for i in range(len(b) - 1)]
    if not pa or not pb:
        return False
    left, same = list(pb), 0
    for x in pa:
        if x in left:
            same += 1
            left.remove(x)
    return 2 * same / (len(pa) + len(pb)) >= 0.4


def check_medicine(guess, medicines, who):
    """Returns (status, medicine, sentence). The AI only reads. These rules decide."""
    inside = inside_of(guess.get("salt", ""))
    # ONE letter is different AND another medicine is inside: it is another medicine, not a misread letter
    # (Okamet is for sugar, Okacet is for allergy).
    def another(m):
        on_list = inside_of(m.get("salt", ""))
        return bool(on_list) and check_inside(inside, on_list) == "wrong"
    exact = lambda m: name_letters(m["name"]) == name_letters(guess["name"])
    med = match_medicine(guess, [m for m in medicines if exact(m) or not another(m)])
    if med:
        on_list = inside_of(med.get("salt", ""))
        if not on_list and not exact(med):                  # one letter is different, and nothing to check it with
            return "unsure", None, (f"रुकिए {who}। मुझे पक्का नहीं है। लिस्ट में {med['name']} है, "
                                    f"पर इस पर {guess['name']} लिखा है। पहले घर वालों को दिखाइए।")
        if not on_list:
            return "match", med, ""                         # nothing saved to compare with
        result = check_inside(inside, on_list)
        if result == "turn":
            return "turn", med, f"{who}, पैक पलटकर दिखाइए। अंदर की दवा का नाम पढ़ना है।"
        if result == "wrong":
            return "wrong_inside", med, f"रुकिए {who}। नाम वही है, पर अंदर की दवा अलग है। इसे मत लीजिए।"
        return "match", med, ""
    plain = lambda t: re.sub(r"[^a-z]", "", re.sub(r"\d.*", "", t.lower()))
    if any(plain(m["name"]) == plain(guess["name"]) for m in medicines) and not re.search(r"\d", guess["name"] + guess.get("strength", "")):
        return "unsure", None, "मुझे पक्का नहीं है। दवा का नाम और नंबर कैमरे के पास लाकर फिर दिखाइए।"
    for other in medicines:                                 # same name, other number: Telma 80, list says Telma 40
        if plain(other["name"]) and plain(other["name"]) == plain(guess["name"]):
            if another(other):                              # not only the number is different
                return "wrong_inside", other, f"रुकिए {who}। नाम वही है, पर अंदर की दवा अलग है। इसे मत लीजिए।"
            pack_name = guess["name"] if re.search(r"\d", guess["name"]) else (guess["name"] + " " + guess.get("strength", "")).strip()
            return "other_number", other, (f"रुकिए {who}। नाम वही है, पर नंबर अलग है। लिस्ट में {other['name']} है, "
                                           f"और ये {pack_name} है। इसे मत लीजिए। पहले घर वालों से पूछिए।")
    nums = lambda t: set(re.findall(r"\d+(?:\.\d+)?", t))
    pack_nums = nums(guess["name"] + " " + guess.get("strength", ""))
    for other in medicines:                                 # another name, same medicine inside?
        shared = shared_inside(inside, inside_of(other.get("salt", "")))
        if shared:
            # Exactly the same inside, no other mg, and a name that looks a lot like the list name (ZITAZON-D for
            # Sitason-D): a blurred or cut-off strip of the SAME medicine. Ask again, never "take it".
            on_list = inside_of(other.get("salt", ""))
            same_only = len(shared_inside(inside, inside)) == len(shared) == len(shared_inside(on_list, on_list))
            list_nums = nums(other["name"] + " " + other.get("strength", ""))
            if same_only and (not pack_nums or not list_nums or pack_nums == list_nums) and looks_like(name_letters(guess["name"]), name_letters(other["name"])):
                return "unsure", None, f"रुकिए {who}। मुझे पक्का नहीं है। पूरा नाम कैमरे के पास लाकर फिर दिखाइए।"
            return "same_inside", other, (f"रुकिए {who}। इसमें वही दवा है जो आपकी {other['name']} में है। "
                                          "दोनों साथ मत लीजिए। पहले घर वालों से पूछिए।")
    words = lambda t: [w for w in re.split(r"[^a-z0-9]+", t.lower()) if w and w not in ("tablet", "tablets", "tab", "tabs", "capsule", "capsules", "mg", "ip")]
    starts = lambda a, b: 0 < len(a) < len(b) and b[:len(a)] == a
    if any(starts(words(guess["name"]), words(m["name"])) or starts(words(m["name"]), words(guess["name"])) for m in medicines):
        return "unsure", None, f"रुकिए {who}। मुझे पक्का नहीं है। पूरा नाम कैमरे के पास लाकर फिर दिखाइए।"   # a cut-off name
    sentence = f"रुकिए {who}। ये आपकी लिस्ट में नहीं है। ये {guess['name']} है"
    use = USE_HINDI.get(use_of_inside(guess.get("salt", "")), "")
    if not inside:
        sentence += "। पैक पलटकर छोटे अक्षर दिखाइए, तो बताऊँ ये किस चीज़ की दवा है।"
    else:
        sentence += f", {use} की दवा।" if use else "। ये किस चीज़ की दवा है, मुझे पक्का नहीं पता।"
    return "none", None, sentence + " अपने आप मत लीजिए, घर वालों या डॉक्टर से पूछिए।"


# ---------------------------------------------------------------
# 5. QR STICKERS  (works without internet)
# ---------------------------------------------------------------
def make_qr(med):
    """Make a QR sticker picture for one medicine and save it."""
    code = qrcode.make("DAWAI:" + med["id"], box_size=10, border=3).convert("RGB")
    width, height = code.size

    sticker = Image.new("RGB", (width, height + 50), "white")
    sticker.paste(code, (0, 0))
    pen = ImageDraw.Draw(sticker)
    label = (med["id"] + "  " + med["name"])[:28]
    pen.text((15, height + 8), label, fill="black", font=ImageFont.load_default(size=24))

    sticker.save(qr_path(med))
    return qr_path(med)


def read_qr(photo_bytes):
    """Look for a Dawai Dost sticker in a photo. Returns the medicine id or None."""
    picture = cv2.imdecode(np.frombuffer(photo_bytes, np.uint8), cv2.IMREAD_COLOR)
    if picture is None:
        return None
    reader = cv2.QRCodeDetector()
    bigger = cv2.resize(picture, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    for attempt in [picture, bigger]:  # try normal size, then zoomed in
        text = reader.detectAndDecode(attempt)[0]
        if text.startswith("DAWAI:"):
            return text[len("DAWAI:"):]
    return None


# ---------------------------------------------------------------
# 6. VOICE
# ---------------------------------------------------------------
WARNING_NAME = "expired_warning"


def save_recorded_voice(med, wav_bytes):
    """Keep the clip the grandchild recorded for this medicine."""
    med["voice"] = med["id"] + ".wav"
    with open(voice_path(med), "wb") as file:
        file.write(wav_bytes)
    update_medicine(med)


def warning_voice_path():
    """The 'this medicine is expired' clip, if one has been made."""
    for ending in [".wav", ".mp3"]:
        path = os.path.join(AUDIO, WARNING_NAME + ending)
        if os.path.exists(path):
            return path
    return ""


def save_warning_voice(wav_bytes):
    old = warning_voice_path()
    if old:
        os.remove(old)
    with open(os.path.join(AUDIO, WARNING_NAME + ".wav"), "wb") as file:
        file.write(wav_bytes)


def cloud_voice_ready():
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    voice = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
    return bool(key and voice)


def make_voice(text, out_path):
    """
    OPTIONAL: turn text into speech with a voice service (needs internet).
    The sound is saved as a file, so later it plays without internet.
    Returns True if it worked.
    """
    if not cloud_voice_ready():
        return False
    voice_id = os.environ["ELEVENLABS_VOICE_ID"].strip()
    model = os.environ.get("ELEVENLABS_MODEL", "").strip() or "eleven_multilingual_v2"
    try:
        answer = requests.post(
            "https://api.elevenlabs.io/v1/text-to-speech/" + voice_id,
            headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"].strip()},
            json={"text": text, "model_id": model},
            timeout=60,
        )
    except requests.RequestException:
        return False
    if answer.status_code != 200:
        return False
    with open(out_path, "wb") as file:
        file.write(answer.content)
    return True


def make_cloud_voice(med, text):
    """Make the medicine's sentence with the voice service and remember the file."""
    name = med["id"] + ".mp3"
    if not make_voice(text, os.path.join(AUDIO, name)):
        return False
    med["voice"] = name
    update_medicine(med)
    return True


def make_cloud_warning(who):
    old = warning_voice_path()
    new = os.path.join(AUDIO, WARNING_NAME + ".mp3")
    worked = make_voice(warning_sentence(who), new)
    if worked and old and old != new:
        os.remove(old)
    return worked


# ---------------------------------------------------------------
# 7. THE AI'S REPORT CARD
# ---------------------------------------------------------------
def same(a, b):
    """Compare two words without caring about capitals or spaces."""
    return str(a).lower().replace(" ", "") == str(b).lower().replace(" ", "")


def log_ai_check(guess, med):
    """Write down what the AI said and what the human finally saved."""
    log = read_json(AI_LOG_FILE, [])
    log.append({
        "date": datetime.date.today().isoformat(),
        "medicine": med["id"],
        "ai_said": guess,
        "human_saved": {
            "name": med["name"],
            "strength": med["strength"],
            "expiry_month": med["exp_month"],
            "expiry_year": med["exp_year"],
        },
        "name_right": same(guess["name"], med["name"]),
        "strength_right": same(guess["strength"], med["strength"]),
        "expiry_right": (
            guess["expiry_month"] == med["exp_month"]
            and guess["expiry_year"] == med["exp_year"]
        ),
    })
    write_json(AI_LOG_FILE, log)


def ai_report():
    """Count how often the AI was right about name, strength and expiry."""
    log = read_json(AI_LOG_FILE, [])
    report = {"photos": len(log), "name": 0, "strength": 0, "expiry": 0, "mistakes": []}
    for entry in log:
        for thing in ["name", "strength", "expiry"]:
            if entry[thing + "_right"]:
                report[thing] += 1
            else:
                if thing == "expiry":
                    said = f"{entry['ai_said']['expiry_month']}/{entry['ai_said']['expiry_year']}"
                    if "None" in said:
                        said = "(could not read)"
                    real = f"{entry['human_saved']['expiry_month']}/{entry['human_saved']['expiry_year']}"
                else:
                    said = entry["ai_said"][thing]
                    real = entry["human_saved"][thing]
                report["mistakes"].append({
                    "Medicine": entry["human_saved"]["name"],
                    "What": thing,
                    "AI said": said or "(nothing)",
                    "Correct": real or "(nothing)",
                })
    return report
