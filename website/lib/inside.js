// DAWAI DOST - what is INSIDE the medicine (our own table, written by us).
// Companies must print the real medicine name (the "salt") on every pack. The AI only reads it.
// This table says what each one is for, in everyday words. Nothing here is a dose: the dose
// always comes from the doctor. A medicine that is not in this table gets "I don't know", never a guess.

// [name as printed, other spellings..., what it is for]
const T = [
  // Blood pressure
  ["telmisartan", "Blood pressure"], ["amlodipine", "Blood pressure"], ["metoprolol", "Blood pressure"],
  ["losartan", "Blood pressure"], ["olmesartan", "Blood pressure"], ["ramipril", "Blood pressure"],
  ["enalapril", "Blood pressure"], ["atenolol", "Blood pressure"], ["cilnidipine", "Blood pressure"],
  ["nebivolol", "Blood pressure"], ["bisoprolol", "Blood pressure"], ["hydrochlorothiazide", "Blood pressure"],
  ["chlorthalidone", "chlorthalidon", "Blood pressure"], ["torsemide", "torasemide", "Blood pressure"],
  ["furosemide", "frusemide", "Blood pressure"], ["spironolactone", "Blood pressure"],
  // Sugar
  ["metformin", "Sugar (diabetes)"], ["glimepiride", "Sugar (diabetes)"], ["gliclazide", "Sugar (diabetes)"],
  ["sitagliptin", "Sugar (diabetes)"], ["vildagliptin", "Sugar (diabetes)"], ["teneligliptin", "Sugar (diabetes)"],
  ["dapagliflozin", "Sugar (diabetes)"], ["empagliflozin", "Sugar (diabetes)"], ["voglibose", "Sugar (diabetes)"],
  ["pioglitazone", "Sugar (diabetes)"],
  // Heart and blood thinners
  ["aspirin", "acetylsalicylic", "Heart"], ["clopidogrel", "Heart"], ["ticagrelor", "Heart"],
  ["isosorbide", "Heart"], ["ranolazine", "Heart"], ["warfarin", "Heart"],
  // Cholesterol
  ["atorvastatin", "Cholesterol"], ["rosuvastatin", "Cholesterol"], ["fenofibrate", "Cholesterol"],
  // Thyroid
  ["levothyroxine", "thyroxine", "Thyroid"], ["carbimazole", "Thyroid"],
  // Gas and acidity
  ["pantoprazole", "Gas / acidity"], ["omeprazole", "Gas / acidity"], ["rabeprazole", "Gas / acidity"],
  ["esomeprazole", "Gas / acidity"], ["famotidine", "Gas / acidity"], ["ranitidine", "Gas / acidity"],
  // Vomiting
  ["domperidone", "Vomiting"], ["ondansetron", "Vomiting"],
  // Fever and pain
  ["paracetamol", "acetaminophen", "Fever and pain"],
  ["ibuprofen", "Pain and swelling"], ["diclofenac", "Pain and swelling"], ["aceclofenac", "Pain and swelling"],
  ["nimesulide", "Pain and swelling"], ["etoricoxib", "Pain and swelling"], ["serratiopeptidase", "Pain and swelling"],
  ["tramadol", "Pain and swelling"],
  // Bones and vitamins
  ["calcium", "Bones (calcium)"], ["cholecalciferol", "vitamin d3", "vitamin d", "Bones (calcium)"],
  ["methylcobalamin", "mecobalamin", "Vitamin / strength"], ["b-complex", "b complex", "vitamin b", "Vitamin / strength"],
  ["vitamin c", "ascorbic", "Vitamin / strength"], ["folic", "Vitamin / strength"], ["ferrous", "iron", "Vitamin / strength"],
  // Allergy, itching, breathing
  ["cetirizine", "Allergy / cold"], ["levocetirizine", "Allergy / cold"], ["fexofenadine", "Allergy / cold"],
  ["chlorpheniramine", "Allergy / cold"], ["hydroxyzine", "Itching"],
  ["montelukast", "Breathing"], ["salbutamol", "Breathing"], ["doxofylline", "Breathing"], ["theophylline", "Breathing"],
  // Infection
  ["amoxicillin", "amoxycillin", "Infection (antibiotic)"], ["clavulanic", "clavulanate", "Infection (antibiotic)"],
  ["azithromycin", "Infection (antibiotic)"], ["cefixime", "Infection (antibiotic)"], ["ciprofloxacin", "Infection (antibiotic)"],
  ["ofloxacin", "Infection (antibiotic)"], ["doxycycline", "Infection (antibiotic)"], ["metronidazole", "Infection (antibiotic)"],
  // Sleep, prostate
  ["alprazolam", "Sleep / worry"], ["clonazepam", "Sleep / worry"], ["tamsulosin", "Urine / prostate"],
];

export const INSIDE = T.map((row) => ({ name: row[0], spellings: row.slice(0, -1), use: row[row.length - 1] }));
// Longest spelling first, so "levocetirizine" is found before "cetirizine".
const SPELLINGS = INSIDE.flatMap((i) => i.spellings.map((s) => [s, i])).sort((a, b) => b[0].length - a[0].length);

// "Atorvastatin Calcium IP 10 mg + Aspirin" -> ["aspirin", "atorvastatin"]
// Each part between "+" , "/" or "and" is ONE medicine: the first known name in it wins
// (so the "calcium" in "Atorvastatin Calcium" is not counted as a second medicine).
// A part we don't know is kept as its plain letters, so two unknown medicines are never called the same.
function parse(text) {
  const parts = String(text || "").toLowerCase().split(/\+|,|\/|&|\band\b|\bwith\b/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    let best = null, at = Infinity;
    for (const [s, item] of SPELLINGS) { const i = p.indexOf(s); if (i >= 0 && i < at) { best = item; at = i; } }
    if (best) out.push(best.name);
    else { const w = p.replace(/\b(ip|bp|usp|tablets?|capsules?|mg|mcg|iu|sodium|potassium|hydrochloride|hcl)\b/g, "").replace(/[^a-z]/g, ""); if (w.length >= 4) out.push("?" + w); }
  }
  return out;
}
export const insideOf = (text) => [...new Set(parse(text))].sort();
// What it is for: from OUR table only, using the first medicine printed (the main one). "" = we don't know.
export const useOfInside = (text) => { const first = parse(text)[0]; return first && !first.startsWith("?") ? INSIDE.find((i) => i.name === first).use : ""; };
export const knownInside = (names) => names.length > 0 && names.every((n) => !n.startsWith("?"));
export const nice = (n) => n.startsWith("?") ? n.slice(1) : n[0].toUpperCase() + n.slice(1);
