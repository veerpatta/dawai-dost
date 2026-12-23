// DAWAI DOST - what is INSIDE the medicine (our own table, written by us).
// Companies must print the real medicine name (the "salt") on every pack. The AI only reads it.
// This table says what each one is for, in everyday words. Nothing here is a dose: the dose
// always comes from the doctor. A medicine that is not in this table gets "I don't know", never a guess.
// Left out on purpose: medicines for the mind, sleep, pregnancy, HIV and sexual health. They are private,
// and this app speaks aloud.

// [name as printed, other spellings..., what it is for]
const T = [
  // Blood pressure
  ["telmisartan", "Blood pressure"], ["amlodipine", "Blood pressure"], ["metoprolol", "Blood pressure"],
  ["losartan", "Blood pressure"], ["olmesartan", "Blood pressure"], ["ramipril", "Blood pressure"],
  ["enalapril", "Blood pressure"], ["atenolol", "Blood pressure"], ["cilnidipine", "Blood pressure"],
  ["nebivolol", "Blood pressure"], ["bisoprolol", "Blood pressure"], ["hydrochlorothiazide", "Blood pressure"],
  ["chlorthalidone", "chlortalidone", "Blood pressure"], ["torsemide", "torasemide", "Blood pressure"],
  ["furosemide", "frusemide", "Blood pressure"], ["spironolactone", "Blood pressure"],
  ["valsartan", "Blood pressure"], ["azilsartan", "Blood pressure"], ["lisinopril", "Blood pressure"],
  ["carvedilol", "Blood pressure"], ["propranolol", "Blood pressure"], ["nifedipine", "Blood pressure"],
  ["prazosin", "Blood pressure"],
  // Sugar
  ["metformin", "Sugar (diabetes)"], ["glimepiride", "Sugar (diabetes)"], ["gliclazide", "Sugar (diabetes)"],
  ["sitagliptin", "Sugar (diabetes)"], ["vildagliptin", "Sugar (diabetes)"], ["teneligliptin", "Sugar (diabetes)"],
  ["linagliptin", "Sugar (diabetes)"], ["dapagliflozin", "Sugar (diabetes)"], ["empagliflozin", "Sugar (diabetes)"],
  ["voglibose", "Sugar (diabetes)"], ["pioglitazone", "Sugar (diabetes)"], ["glibenclamide", "Sugar (diabetes)"],
  // Heart and blood thinners
  ["aspirin", "acetylsalicylic", "Heart"], ["clopidogrel", "Heart"], ["ticagrelor", "Heart"],
  ["isosorbide", "Heart"], ["nitroglycerin", "glyceryl trinitrate", "Heart"], ["ranolazine", "Heart"],
  ["nicorandil", "Heart"], ["diltiazem", "Heart"], ["digoxin", "Heart"], ["warfarin", "Heart"],
  ["rivaroxaban", "Heart"], ["apixaban", "Heart"],
  // Cholesterol
  ["atorvastatin", "Cholesterol"], ["rosuvastatin", "Cholesterol"], ["pitavastatin", "Cholesterol"],
  ["fenofibrate", "Cholesterol"], ["ezetimibe", "Cholesterol"],
  // Thyroid
  ["levothyroxine", "thyroxine", "Thyroid"], ["carbimazole", "Thyroid"],
  // Gas and acidity
  ["pantoprazole", "Gas / acidity"], ["omeprazole", "Gas / acidity"], ["rabeprazole", "Gas / acidity"],
  ["esomeprazole", "Gas / acidity"], ["lansoprazole", "Gas / acidity"], ["famotidine", "Gas / acidity"],
  ["ranitidine", "Gas / acidity"], ["levosulpiride", "Gas / acidity"], ["itopride", "Gas / acidity"],
  ["aluminium hydroxide", "dried aluminium", "aluminum hydroxide", "Gas / acidity"], ["simethicone", "dimethicone", "dimeticone", "Gas / acidity"],
  // Stomach
  ["domperidone", "Vomiting"], ["ondansetron", "Vomiting"],
  ["drotaverine", "Stomach cramps"], ["dicyclomine", "dicycloverine", "Stomach cramps"],
  ["albendazole", "Stomach worms"], ["ivermectin", "Stomach worms"],
  ["loperamide", "Loose motions"], ["bisacodyl", "Constipation"], ["ursodeoxycholic", "Liver"],
  // Fever, pain and swelling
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
  // Bones and vitamins
  ["calcium", "Bones (calcium)"], ["cholecalciferol", "colecalciferol", "vitamin d3", "vitamin d", "Bones (calcium)"],
  ["calcitriol", "Bones (calcium)"],
  ["methylcobalamin", "mecobalamin", "Vitamin / strength"], ["b-complex", "b complex", "vitamin b", "thiamine", "riboflavin", "niacinamide", "nicotinamide", "cyanocobalamin", "biotin", "Vitamin / strength"],
  ["pyridoxine", "vitamin b6", "Vitamin / strength"], ["calcium pantothenate", "Vitamin / strength"],
  ["vitamin c", "ascorbic", "Vitamin / strength"], ["folic", "Vitamin / strength"], ["ferrous", "iron", "Vitamin / strength"],
  ["vitamin a", "Vitamin / strength"], ["vitamin e", "tocopher", "Vitamin / strength"], ["zinc", "Vitamin / strength"],
  ["calcium dobesilate", ""],                                     // starts with "calcium", but it is not for bones
  // Allergy, cough, breathing, dizziness
  ["cetirizine", "Allergy / cold"], ["levocetirizine", "Allergy / cold"], ["fexofenadine", "Allergy / cold"],
  ["chlorpheniramine", "Allergy / cold"], ["loratadine", "Allergy / cold"], ["desloratadine", "Allergy / cold"],
  ["bilastine", "Allergy / cold"], ["phenylephrine", "Allergy / cold"], ["hydroxyzine", "Itching"],
  ["ambroxol", "Cough"], ["bromhexine", "Cough"], ["acetylcysteine", "Cough"], ["dextromethorphan", "Cough"],
  ["montelukast", "Breathing"], ["salbutamol", "Breathing"], ["doxofylline", "Breathing"],
  ["theophylline", "Breathing"], ["acebrophylline", "Breathing"],
  ["betahistine", "Dizziness"], ["cinnarizine", "Dizziness"],
  // Infection
  ["amoxicillin", "amoxycillin", "Infection (antibiotic)"], ["clavulanic", "clavulanate", "Infection (antibiotic)"],
  ["ampicillin", "Infection (antibiotic)"], ["cloxacillin", "Infection (antibiotic)"], ["dicloxacillin", "Infection (antibiotic)"],
  ["azithromycin", "Infection (antibiotic)"], ["roxithromycin", "Infection (antibiotic)"], ["cefixime", "Infection (antibiotic)"],
  ["cefpodoxime", "Infection (antibiotic)"], ["cefuroxime", "Infection (antibiotic)"], ["cefalexin", "cephalexin", "Infection (antibiotic)"],
  ["cefadroxil", "Infection (antibiotic)"], ["ciprofloxacin", "Infection (antibiotic)"], ["ofloxacin", "Infection (antibiotic)"],
  ["levofloxacin", "Infection (antibiotic)"], ["norfloxacin", "Infection (antibiotic)"], ["doxycycline", "Infection (antibiotic)"],
  ["linezolid", "Infection (antibiotic)"], ["metronidazole", "Infection (antibiotic)"], ["ornidazole", "Infection (antibiotic)"],
  ["tinidazole", "Infection (antibiotic)"],
  ["itraconazole", "Fungal infection"], ["fluconazole", "Fungal infection"], ["terbinafine", "Fungal infection"],
  // Urine and prostate
  ["tamsulosin", "Urine / prostate"], ["silodosin", "Urine / prostate"], ["dutasteride", "Urine / prostate"], ["finasteride", "Urine / prostate"],
];

export const INSIDE = T.map((row) => ({ name: row[0], spellings: row.slice(0, -1), use: row[row.length - 1] }));
const byName = Object.fromEntries(INSIDE.map((i) => [i.name, i]));
const isVitamin = (n) => ["Vitamin / strength", "Bones (calcium)"].includes(byName[n]?.use);
const isReal = (n) => !!byName[n] && !isVitamin(n);              // a medicine in our table that is not a vitamin
// Longest spelling first, and only from the START of a word: "ofloxacin" is not inside "levofloxacin".
const SPELLINGS = INSIDE.flatMap((i) => i.spellings.map((s) => ({ find: new RegExp("\\b" + s), s, name: i.name })))
  .sort((a, b) => b.s.length - a.s.length);

// The same letters, or ONE letter different in a long name (Pantaprazole, Telmisarten: people type it like that).
export function lettersAlike(a, b) {
  if (a === b) return a.length > 0;
  if (a.length !== b.length || a.length < 6) return false;
  let different = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) different++;
  return different <= 1;
}

// A pack prints more than the medicine: "Each film coated tablet contains ... Excipients q.s. Colour: Titanium Dioxide".
const AFTER = /\b(excipients?|(approved )?colou?rs?|flavou?r(s|ed)?|preservatives?|(appropriate )?overages?)\b[^]*$/;
const PACKING = /\b(each|film|enteric|sugar|gastro|resistant|uncoated|coated|hard|soft|gelatin|sustained|extended|prolonged|modified|delayed|controlled|release|dispersible|disintegrating|chewable|effervescent|tablets?|capsules?|contains?|containing|equivalent|elemental|anhydrous|granules|pellets|units?|sodium|potassium|acid|from|form)\b/g;

// "Each tablet contains: Atorvastatin Calcium IP 10 mg + Aspirin 75 mg, Excipients q.s." -> ["atorvastatin", "aspirin"]
function parse(text) {
  const t = String(text || "").toLowerCase().replace(/(\d),(?=\d)/g, "$1").replace(AFTER, "");   // 30,000 -> 30000
  const out = [];
  for (const part of t.split(/[+,/&;\n]|\band\b|\bwith\b/)) {
    const p = part.replace(PACKING, " ").replace(/[^a-z0-9 -]/g, " ").replace(/\s+/g, " ").trim();
    let best = "", at = Infinity;
    for (const { find, name } of SPELLINGS) {
      const i = p.search(find);
      if (i > 0 && name === "calcium") continue;                  // "Rosuvastatin Calcium" is not calcium
      if (i >= 0 && i < at) { best = name; at = i; }
    }
    const word = p.split(" ").find((w) => /^[a-z-]{5,}$/.test(w)); // no name found: take the first long word
    if (!best && word) best = SPELLINGS.find((x) => lettersAlike(word, x.s))?.name || "?" + word;   // "?" = not in our table
    if (best) out.push(best);
  }
  return out;
}
export const insideOf = (text) => [...new Set(parse(text))].sort();
export const nice = (n) => n.startsWith("?") ? n[1].toUpperCase() + n.slice(2) : n[0].toUpperCase() + n.slice(1);

// What it is for, from OUR table only. The first real medicine counts; a vitamin counts only when nothing else is inside.
export function useOfInside(text) {
  const names = parse(text);
  const main = names.find(isReal) || (names.every(isVitamin) ? names[0] : "");
  // Aspirin has two jobs: 75 or 150 mg is for the heart, 300 mg and more is for pain and fever.
  if (main === "aspirin" && /aspirin\D*[3-9]\d\d\b/.test(String(text).toLowerCase())) return "Fever and pain";
  return main ? byName[main].use : "";
}

// Same name on the pack: is the right medicine inside? pack = read just now, list = saved for this medicine.
// "wrong": another medicine is inside. "turn": the listed medicine could not be read. "ok": it is there.
export function checkInside(pack, list) {
  if (pack.some((n) => isReal(n) && !list.includes(n))) return "wrong";
  if (!pack.some((n) => list.includes(n))) return "turn";
  if (list.some((n) => isReal(n) && !pack.includes(n))) return "turn";
  return "ok";
}

// Another name on the pack: which medicine do both have? A shared vitamin counts only when there is nothing else in them.
export function sharedInside(pack, list) {
  const real = pack.some(isReal) || list.some(isReal);
  return pack.filter((n) => list.includes(n) && (!real || isReal(n)));
}
