"""
DAWAI DOST - WHAT IS INSIDE THE MEDICINE

Companies must print the real medicine name (the "salt") on every pack.
The AI only reads it. This table, written by us, says what each one is for.
Nothing here is a dose: the dose always comes from the doctor.
A medicine that is not in this table gets "I don't know", never a guess.

Left out on purpose: medicines for the mind, sleep, pregnancy, HIV and
sexual health. They are private, and this app speaks aloud.

The website has the same table and the same rules in website/lib/inside.js.
"""

import re

# What it is for (English on the screen -> Hindi in the voice)
USE_HINDI = {
    "Blood pressure": "ब्लड प्रेशर",
    "Sugar (diabetes)": "शुगर",
    "Heart": "दिल",
    "Cholesterol": "कोलेस्ट्रॉल",
    "Thyroid": "थायराइड",
    "Gas / acidity": "गैस और एसिडिटी",
    "Vomiting": "उल्टी और जी मिचलाने",
    "Stomach cramps": "पेट की मरोड़",
    "Stomach worms": "पेट के कीड़ों",
    "Loose motions": "दस्त",
    "Constipation": "कब्ज",
    "Liver": "लिवर",
    "Fever and pain": "बुखार और दर्द",
    "Pain and swelling": "दर्द और सूजन",
    "Muscle pain": "मांसपेशियों के दर्द",
    "Nerve pain": "नसों के दर्द",
    "Joint pain": "जोड़ों के दर्द",
    "Uric acid": "यूरिक एसिड",
    "Swelling and allergy (steroid)": "सूजन और एलर्जी",
    "Bones (calcium)": "हड्डियों की मज़बूती",
    "Vitamin / strength": "ताकत और विटामिन",
    "Allergy / cold": "एलर्जी और जुकाम",
    "Itching": "खुजली",
    "Cough": "खांसी और बलगम",
    "Breathing": "सांस",
    "Dizziness": "चक्कर",
    "Infection (antibiotic)": "इन्फेक्शन",
    "Fungal infection": "फंगल इन्फेक्शन",
    "Urine / prostate": "पेशाब और प्रोस्टेट",
}

# [name as printed, other spellings..., what it is for]
TABLE = [
    # Blood pressure
    ["telmisartan", "Blood pressure"], ["amlodipine", "Blood pressure"], ["metoprolol", "Blood pressure"],
    ["losartan", "Blood pressure"], ["olmesartan", "Blood pressure"], ["ramipril", "Blood pressure"],
    ["enalapril", "Blood pressure"], ["atenolol", "Blood pressure"], ["cilnidipine", "Blood pressure"],
    ["nebivolol", "Blood pressure"], ["bisoprolol", "Blood pressure"], ["hydrochlorothiazide", "Blood pressure"],
    ["chlorthalidone", "chlortalidone", "Blood pressure"], ["torsemide", "torasemide", "Blood pressure"],
    ["furosemide", "frusemide", "Blood pressure"], ["spironolactone", "Blood pressure"],
    ["valsartan", "Blood pressure"], ["azilsartan", "Blood pressure"], ["lisinopril", "Blood pressure"],
    ["carvedilol", "Blood pressure"], ["propranolol", "Blood pressure"], ["nifedipine", "Blood pressure"],
    ["prazosin", "Blood pressure"],
    # Sugar
    ["metformin", "Sugar (diabetes)"], ["glimepiride", "Sugar (diabetes)"], ["gliclazide", "Sugar (diabetes)"],
    ["sitagliptin", "Sugar (diabetes)"], ["vildagliptin", "Sugar (diabetes)"], ["teneligliptin", "Sugar (diabetes)"],
    ["linagliptin", "Sugar (diabetes)"], ["dapagliflozin", "Sugar (diabetes)"], ["empagliflozin", "Sugar (diabetes)"],
    ["voglibose", "Sugar (diabetes)"], ["pioglitazone", "Sugar (diabetes)"], ["glibenclamide", "Sugar (diabetes)"],
    # Heart and blood thinners
    ["aspirin", "acetylsalicylic", "Heart"], ["clopidogrel", "Heart"], ["ticagrelor", "Heart"],
    ["isosorbide", "Heart"], ["nitroglycerin", "glyceryl trinitrate", "Heart"], ["ranolazine", "Heart"],
    ["nicorandil", "Heart"], ["diltiazem", "Heart"], ["digoxin", "Heart"], ["warfarin", "Heart"],
    ["rivaroxaban", "Heart"], ["apixaban", "Heart"],
    # Cholesterol
    ["atorvastatin", "Cholesterol"], ["rosuvastatin", "Cholesterol"], ["pitavastatin", "Cholesterol"],
    ["fenofibrate", "Cholesterol"], ["ezetimibe", "Cholesterol"],
    # Thyroid
    ["levothyroxine", "thyroxine", "Thyroid"], ["carbimazole", "Thyroid"],
    # Gas and acidity
    ["pantoprazole", "Gas / acidity"], ["omeprazole", "Gas / acidity"], ["rabeprazole", "Gas / acidity"],
    ["esomeprazole", "Gas / acidity"], ["lansoprazole", "Gas / acidity"], ["famotidine", "Gas / acidity"],
    ["ranitidine", "Gas / acidity"], ["levosulpiride", "Gas / acidity"], ["itopride", "Gas / acidity"],
    ["aluminium hydroxide", "dried aluminium", "aluminum hydroxide", "Gas / acidity"], ["simethicone", "dimethicone", "dimeticone", "Gas / acidity"],
    # Stomach
    ["domperidone", "Vomiting"], ["ondansetron", "Vomiting"],
    ["drotaverine", "Stomach cramps"], ["dicyclomine", "dicycloverine", "Stomach cramps"],
    ["albendazole", "Stomach worms"], ["ivermectin", "Stomach worms"],
    ["loperamide", "Loose motions"], ["bisacodyl", "Constipation"], ["ursodeoxycholic", "Liver"],
    # Fever, pain and swelling
    ["paracetamol", "acetaminophen", "Fever and pain"],
    ["ibuprofen", "Pain and swelling"], ["diclofenac", "Pain and swelling"], ["aceclofenac", "Pain and swelling"],
    ["nimesulide", "Pain and swelling"], ["etoricoxib", "Pain and swelling"], ["mefenamic", "Pain and swelling"],
    ["naproxen", "Pain and swelling"], ["ketorolac", "Pain and swelling"], ["lornoxicam", "Pain and swelling"],
    ["piroxicam", "Pain and swelling"], ["etodolac", "Pain and swelling"], ["tramadol", "Pain and swelling"],
    ["serratiopeptidase", "Pain and swelling"], ["trypsin", "Pain and swelling"], ["bromelain", "Pain and swelling"],
    ["thiocolchicoside", "Muscle pain"], ["chlorzoxazone", "Muscle pain"], ["tizanidine", "Muscle pain"],
    ["pregabalin", "Nerve pain"], ["gabapentin", "Nerve pain"],
    ["glucosamine", "Joint pain"], ["diacerein", "Joint pain"],
    ["febuxostat", "Uric acid"], ["allopurinol", "Uric acid"],
    ["deflazacort", "Swelling and allergy (steroid)"], ["prednisolone", "Swelling and allergy (steroid)"],
    ["methylprednisolone", "Swelling and allergy (steroid)"], ["betamethasone", "Swelling and allergy (steroid)"],
    ["dexamethasone", "Swelling and allergy (steroid)"],
    # Bones and vitamins
    ["calcium", "Bones (calcium)"], ["cholecalciferol", "colecalciferol", "vitamin d3", "vitamin d", "Bones (calcium)"],
    ["calcitriol", "Bones (calcium)"],
    ["methylcobalamin", "mecobalamin", "Vitamin / strength"], ["b-complex", "b complex", "vitamin b", "thiamine", "riboflavin", "niacinamide", "nicotinamide", "cyanocobalamin", "biotin", "Vitamin / strength"],
    ["pyridoxine", "vitamin b6", "Vitamin / strength"], ["calcium pantothenate", "Vitamin / strength"],
    ["vitamin c", "ascorbic", "Vitamin / strength"], ["folic", "Vitamin / strength"], ["ferrous", "iron", "Vitamin / strength"],
    ["vitamin a", "Vitamin / strength"], ["vitamin e", "tocopher", "Vitamin / strength"], ["zinc", "Vitamin / strength"],
    ["calcium dobesilate", ""],  # starts with "calcium", but it is not for bones
    # Allergy, cough, breathing, dizziness
    ["cetirizine", "Allergy / cold"], ["levocetirizine", "Allergy / cold"], ["fexofenadine", "Allergy / cold"],
    ["chlorpheniramine", "Allergy / cold"], ["loratadine", "Allergy / cold"], ["desloratadine", "Allergy / cold"],
    ["bilastine", "Allergy / cold"], ["phenylephrine", "Allergy / cold"], ["hydroxyzine", "Itching"],
    ["ambroxol", "Cough"], ["bromhexine", "Cough"], ["acetylcysteine", "Cough"], ["dextromethorphan", "Cough"],
    ["montelukast", "Breathing"], ["salbutamol", "Breathing"], ["doxofylline", "Breathing"],
    ["theophylline", "Breathing"], ["acebrophylline", "Breathing"],
    ["betahistine", "Dizziness"], ["cinnarizine", "Dizziness"],
    # Infection
    ["amoxicillin", "amoxycillin", "Infection (antibiotic)"], ["clavulanic", "clavulanate", "Infection (antibiotic)"],
    ["ampicillin", "Infection (antibiotic)"], ["cloxacillin", "Infection (antibiotic)"], ["dicloxacillin", "Infection (antibiotic)"],
    ["azithromycin", "Infection (antibiotic)"], ["roxithromycin", "Infection (antibiotic)"], ["cefixime", "Infection (antibiotic)"],
    ["cefpodoxime", "Infection (antibiotic)"], ["cefuroxime", "Infection (antibiotic)"], ["cefalexin", "cephalexin", "Infection (antibiotic)"],
    ["cefadroxil", "Infection (antibiotic)"], ["ciprofloxacin", "Infection (antibiotic)"], ["ofloxacin", "Infection (antibiotic)"],
    ["levofloxacin", "Infection (antibiotic)"], ["norfloxacin", "Infection (antibiotic)"], ["doxycycline", "Infection (antibiotic)"],
    ["linezolid", "Infection (antibiotic)"], ["metronidazole", "Infection (antibiotic)"], ["ornidazole", "Infection (antibiotic)"],
    ["tinidazole", "Infection (antibiotic)"],
    ["itraconazole", "Fungal infection"], ["fluconazole", "Fungal infection"], ["terbinafine", "Fungal infection"],
    # Urine and prostate
    ["tamsulosin", "Urine / prostate"], ["silodosin", "Urine / prostate"], ["dutasteride", "Urine / prostate"], ["finasteride", "Urine / prostate"],
]

NAMES = {row[0]: row[-1] for row in TABLE}
VITAMINS = ("Vitamin / strength", "Bones (calcium)")
# Longest spelling first, and only from the START of a word: "ofloxacin" is not inside "levofloxacin".
SPELLINGS = sorted(((word, row[0]) for row in TABLE for word in row[:-1]), key=lambda pair: -len(pair[0]))

# A pack prints more than the medicine: "Each film coated tablet contains ... Excipients q.s. Colour: Titanium Dioxide".
AFTER = re.compile(r"\b(excipients?|(approved )?colou?rs?|flavou?r(s|ed)?|preservatives?|(appropriate )?overages?)\b.*$", re.S)
PACKING = re.compile(
    r"\b(each|film|enteric|sugar|gastro|resistant|uncoated|coated|hard|soft|gelatin|sustained|extended|prolonged|"
    r"modified|delayed|controlled|release|dispersible|disintegrating|chewable|effervescent|tablets?|capsules?|"
    r"contains?|containing|equivalent|elemental|anhydrous|granules|pellets|units?|sodium|potassium|acid|from|form)\b")


def letters_alike(a, b):
    """The same letters, or ONE letter different in a long name (Pantaprazole, Telmisarten)."""
    if a == b:
        return len(a) > 0
    if len(a) != len(b) or len(a) < 6:
        return False
    return sum(1 for x, y in zip(a, b) if x != y) <= 1


def is_vitamin(name):
    return NAMES.get(name) in VITAMINS


def is_real(name):
    """A medicine in our table that is not a vitamin."""
    return name in NAMES and not is_vitamin(name)


def read_inside(text):
    """'Atorvastatin Calcium IP 10 mg + Aspirin 75 mg, Excipients q.s.' -> ['atorvastatin', 'aspirin']"""
    text = re.sub(r"(\d),(?=\d)", r"\1", str(text or "").lower())       # 30,000 -> 30000
    text = AFTER.sub("", text)
    found = []
    for part in re.split(r"[+,/&;\n]|\band\b|\bwith\b", text):
        part = re.sub(r"[^a-z0-9 -]", " ", PACKING.sub(" ", part))
        part = re.sub(r"\s+", " ", part).strip()
        best, at = "", len(part) + 1
        for word, name in SPELLINGS:
            place = re.search(r"\b" + re.escape(word), part)
            if not place or (place.start() > 0 and name == "calcium"):   # "Rosuvastatin Calcium" is not calcium
                continue
            if place.start() < at:
                best, at = name, place.start()
        if not best:                                                     # no name found: take the first long word
            word = next((w for w in part.split(" ") if re.fullmatch(r"[a-z-]{5,}", w)), "")
            if word:                                                     # "?" = not in our table
                best = next((name for spelling, name in SPELLINGS if letters_alike(word, spelling)), "?" + word)
        if best:
            found.append(best)
    return found


def inside_of(text):
    return sorted(set(read_inside(text)))


def use_of_inside(text):
    """What it is for, from OUR table only. The first real medicine counts;
    a vitamin counts only when nothing else is inside."""
    names = read_inside(text)
    main = next((n for n in names if is_real(n)), "")
    if not main and names and all(is_vitamin(n) for n in names):
        main = names[0]
    # Aspirin has two jobs: 75 or 150 mg is for the heart, 300 mg and more is for pain and fever.
    if main == "aspirin" and re.search(r"aspirin\D*[3-9]\d\d\b", str(text).lower()):
        return "Fever and pain"
    return NAMES.get(main, "")


def check_inside(pack, on_list):
    """Same name on the pack: is the right medicine inside?
    'wrong' = another medicine is inside, 'turn' = the listed medicine could not be read, 'ok' = it is there."""
    if any(is_real(n) and n not in on_list for n in pack):
        return "wrong"
    if not any(n in on_list for n in pack):
        return "turn"
    if any(is_real(n) and n not in pack for n in on_list):
        return "turn"
    return "ok"


def shared_inside(pack, on_list):
    """Another name on the pack: which medicine do both have?
    A shared vitamin counts only when there is nothing else in them."""
    real = any(is_real(n) for n in pack + on_list)
    return [n for n in pack if n in on_list and (not real or is_real(n))]
