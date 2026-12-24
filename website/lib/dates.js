// DAWAI DOST - reading the two dates on a pack without mixing them up.
// The AI only says what it SEES (every date + the word printed next to it).
// These rules, written by us, decide which date is the expiry.

export const DATE_QUESTION = `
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

Reply with JSON only, with exactly these keys:
  "name": the brand name printed biggest on the pack, or "", never the maker's company name (like Unison, Cipla, Sun). If the name is cut off at the edge, give only the letters you can see; never guess the missing ones,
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
Do not give any dose.`;

const EXP_WORDS = /\b(exp|expiry|expires?|e\.?\s?d\.?|use\s*(before|by)|best\s*before|bb|valid\s*(up\s*)?(to|till)|u\.?b\.?)\b/i;
const MFG_WORDS = /\b(mfg|mfd|mf|mft|manuf\w*|mfg\.?\s*d\w*|d\.?\s?o\.?\s?m\.?|pkd|packed|p\.?\s?d\.?|date\s*of\s*(mfg|manuf\w*))\b/i;

const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
const index = (d) => d.year * 12 + (d.month - 1);              // months since year 0
const fromIndex = (i) => ({ month: (i % 12) + 1, year: Math.floor(i / 12) });
export const show = (d) => (d ? String(d.month).padStart(2, "0") + "/" + d.year : "?");

// Decide MFG or EXP from the printed label first, the AI's word second.
function kindOf(date) {
  const label = String(date.label || "");
  const exp = EXP_WORDS.test(label), mfg = MFG_WORDS.test(label);
  if (exp && !mfg) return "EXP";
  if (mfg && !exp) return "MFG";
  const ai = String(date.kind || "").toUpperCase();
  return ai === "EXP" || ai === "MFG" ? ai : "UNKNOWN";
}

// raw = the AI's reply. today = Date. Returns the dates WE decided, plus a note.
export function decideDates(raw, today = new Date()) {
  const thisMonth = today.getFullYear() * 12 + today.getMonth();
  const dates = [];
  for (const d of Array.isArray(raw && raw.dates) ? raw.dates : []) {
    let month = num(d && d.month), year = num(d && d.year);
    if (year !== null && year < 100) year += 2000;           // "27" means 2027
    if (!month || month < 1 || month > 12 || !year || year < 2010 || year > 2045) continue;
    const date = { month, year, kind: kindOf(d), label: String(d.label || "").slice(0, 30) };
    if (!dates.some((x) => index(x) === index(date) && x.kind === date.kind)) dates.push(date);
  }
  const of = (k) => dates.filter((d) => d.kind === k).sort((a, b) => index(a) - index(b));
  let mfg = of("MFG")[0] || null;
  let exp = of("EXP").slice(-1)[0] || null;
  const unknown = of("UNKNOWN");
  const notes = [];
  let sure = true;

  // Two dates with no labels: the later one is the expiry.
  if (!exp && !mfg && unknown.length >= 2) {
    mfg = unknown[0]; exp = unknown[unknown.length - 1];
    notes.push("No labels seen, so the later date was taken as expiry.");
    sure = false;
  } else if (!exp && unknown.length) {
    const later = unknown.filter((d) => !mfg || index(d) > index(mfg)).slice(-1)[0];
    if (mfg && later) exp = later;
    else if (!mfg) notes.push(`Only one date (${show(unknown[0])}) was seen without a label. It may be the MFG date.`);
  } else if (exp && !mfg && unknown.length) {
    const earlier = unknown.filter((d) => index(d) < index(exp))[0];
    if (earlier) mfg = earlier;
  }

  // "Best before 24 months from manufacture"
  const months = num(raw && raw.best_before_months);
  if (!exp && mfg && months && months > 0 && months <= 120) {
    exp = fromIndex(index(mfg) + months - 1);
    notes.push(`Expiry worked out as MFG ${show(mfg)} + ${months} months.`);
  }

  // The expiry can never be before the manufacturing date: the AI swapped them.
  if (exp && mfg && index(exp) < index(mfg)) {
    [exp, mfg] = [mfg, exp];
    notes.push("The two dates were swapped (expiry must come after MFG).");
    sure = false;
  }
  if (exp && mfg && index(exp) === index(mfg)) {
    notes.push("MFG and expiry look the same. Please check.");
    exp = null; sure = false;
  }
  // Medicines last between 3 months and 6 years.
  if (exp && mfg) {
    const life = index(exp) - index(mfg);
    if (life < 3 || life > 72) { notes.push(`MFG ${show(mfg)} and EXP ${show(exp)} look wrong together.`); sure = false; }
  }
  // A manufacturing date cannot be in the future.
  if (mfg && index(mfg) > thisMonth + 1) { notes.push(`MFG ${show(mfg)} is in the future, so a date was misread.`); sure = false; }
  // An expiry with no MFG next to it, from a label we could not check, is a risk.
  if (exp && !mfg && !EXP_WORDS.test(exp.label) && raw && raw.dates_clear === false) sure = false;

  if (!exp && mfg && !notes.length) notes.push(`Only the MFG date (${show(mfg)}) was seen. The expiry part may be cut off.`);
  if (!exp && !dates.length) notes.push("No date was seen.");
  if (!exp) sure = false;
  return {
    expiry: exp ? { month: exp.month, year: exp.year } : null,
    mfg: mfg ? { month: mfg.month, year: mfg.year } : null,
    sure,
    note: notes.join(" "),
  };
}

// Two AIs read the same pack. If both read an expiry and they differ, we trust neither.
export function agree(a, b) {
  if (!a) return b;
  if (!b) return a;
  const ea = a.expiry, eb = b.expiry;
  if (ea && eb && (ea.month !== eb.month || ea.year !== eb.year)) {
    return { ...a, expiry: null, sure: false, note: `The two AIs read different expiry dates (${show(ea)} and ${show(eb)}). Please check the pack.` };
  }
  if (ea && eb) return { ...a, sure: true, checkedTwice: true };  // two AIs agree
  return ea ? a : eb ? b : a;
}
