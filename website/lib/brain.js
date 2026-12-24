// DAWAI DOST - the brain (runs on the server, keys never reach the phone)
import { chargeGemini, chargeOpenAI, chargeChars } from "./meter.js";
import { claudeRead, claudeModel } from "./claude.js";
import { insideOf, useOfInside, nice, lettersAlike, checkInside, sharedInside } from "./inside.js";

export const USES = {
  "Blood pressure": "ब्लड प्रेशर",
  "Sugar (diabetes)": "शुगर",
  "Heart": "दिल",
  "Cholesterol": "कोलेस्ट्रॉल",
  "Thyroid": "थायराइड",
  "Gas / acidity": "गैस और एसिडिटी",
  "Fever and pain": "बुखार और दर्द",
  "Pain and swelling": "दर्द और सूजन",
  "Bones (calcium)": "हड्डियों की मज़बूती",
  "Vitamin / strength": "ताकत और विटामिन",
  "Allergy / cold": "एलर्जी और जुकाम",
  "Infection (antibiotic)": "इन्फेक्शन",
  "Vomiting": "उल्टी और जी मिचलाने",
  "Itching": "खुजली",
  "Breathing": "सांस",
  "Sleep / worry": "नींद और घबराहट",
  "Urine / prostate": "पेशाब और प्रोस्टेट",
  "Stomach cramps": "पेट की मरोड़",
  "Stomach worms": "पेट के कीड़ों",
  "Loose motions": "दस्त",
  "Constipation": "कब्ज",
  "Liver": "लिवर",
  "Muscle pain": "मांसपेशियों के दर्द",
  "Nerve pain": "नसों के दर्द",
  "Joint pain": "जोड़ों के दर्द",
  "Uric acid": "यूरिक एसिड",
  "Swelling and allergy (steroid)": "सूजन और एलर्जी",
  "Cough": "खांसी और बलगम",
  "Dizziness": "चक्कर",
  "Fungal infection": "फंगल इन्फेक्शन",
};

// Starter shelf: medicines often found in Indian homes with people above 60.
// Name, strength and composition are as printed on the pack. No dose is given:
// the dose is different for every person and comes only from the doctor.
const S = (name, strength, salt, use) => ({ name, strength, salt, use });
export const STARTER = [
  S("Telma 40", "40 mg", "Telmisartan", "Blood pressure"),
  S("Telma H", "40 mg + 12.5 mg", "Telmisartan + Hydrochlorothiazide", "Blood pressure"),
  S("Amlong 5", "5 mg", "Amlodipine", "Blood pressure"),
  S("Met XL 25", "25 mg", "Metoprolol", "Blood pressure"),
  S("Glycomet 500", "500 mg", "Metformin", "Sugar (diabetes)"),
  S("Glycomet GP 1", "1 mg + 500 mg", "Glimepiride + Metformin", "Sugar (diabetes)"),
  S("Ecosprin 75", "75 mg", "Aspirin", "Heart"),
  S("Clopilet 75", "75 mg", "Clopidogrel", "Heart"),
  S("Atorva 10", "10 mg", "Atorvastatin", "Cholesterol"),
  S("Rosuvas 10", "10 mg", "Rosuvastatin", "Cholesterol"),
  S("Thyronorm 50", "50 mcg", "Levothyroxine", "Thyroid"),
  S("Pan 40", "40 mg", "Pantoprazole", "Gas / acidity"),
  S("Pan D", "40 mg + 30 mg", "Pantoprazole + Domperidone", "Gas / acidity"),
  S("Dolo 650", "650 mg", "Paracetamol", "Fever and pain"),
  S("Calpol 500", "500 mg", "Paracetamol", "Fever and pain"),
  S("Zerodol SP", "", "Aceclofenac + Paracetamol + Serratiopeptidase", "Pain and swelling"),
  S("Shelcal 500", "500 mg", "Calcium + Vitamin D3", "Bones (calcium)"),
  S("Becosules", "", "B-complex + Vitamin C", "Vitamin / strength"),
  S("Montair LC", "10 mg + 5 mg", "Montelukast + Levocetirizine", "Allergy / cold"),
].map((m, i) => ({ id: "s" + (i + 1), starter: true, ...m }));

const env = (name, fallback = "") => (process.env[name] || "").trim() || fallback;
const GEMINI_URL = () => env("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com");
// Fast model first. If it cannot read the pack, the stronger model gets a try.
const READ_MODELS = (wanted) => [...new Set([wanted, env("GEMINI_MODEL"), "gemini-flash-lite-latest", "gemini-flash-latest"].filter(Boolean))];
const TTS_MODELS = () => [env("GEMINI_TTS_MODEL"), "gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts"].filter(Boolean);
const EL_VOICE = () => env("ELEVENLABS_VOICE_ID", "Sxk6njaoa7XLsAFT7WcN"); // "Amit Gupta": young male, Hindi

// ---------- WHO CAN READ A PACK ----------
// Tried in this order. If one fails or has run out of credit, the next one gets a try:
// Gemini first (paid key, then free key: about 1 second), then OpenAI, then Claude.
// (24 Dec: OpenAI's old reader model was switched off and Claude's credit ran out.)
// A provider with no key is skipped.
const GEMINI_KEYS = () => [env("GEMINI_API_KEY"), env("GEMINI_API_KEY_FREE")].filter(Boolean);
export const readers = () => [
  env("GEMINI_API_KEY") && "gemini",
  env("GEMINI_API_KEY_FREE") && "gemini-free",
  env("OPENAI_API_KEY") && "openai",
  env("ANTHROPIC_API_KEY") && "claude",
].filter(Boolean);

export const status = () => ({
  ai: readers().length > 0,
  readers: readers(),
  voice: env("ELEVENLABS_API_KEY") ? "elevenlabs" : GEMINI_KEYS().length ? "gemini" : env("OPENAI_API_KEY") ? "openai" : "browser",
});

// Each AI call gets at most 15 seconds. A call that hangs gives up, and the next reader takes over,
// so a scan never freezes in front of the user.
const LIMIT_MS = () => parseInt(env("AI_TIME_LIMIT_MS", "15000"), 10) || 15000;
const limit = () => AbortSignal.timeout(LIMIT_MS());
const TIMED_OUT = /TimeoutError|aborted due to timeout|timed out/i;

async function gemini(model, body, key = env("GEMINI_API_KEY")) {
  const reply = await fetch(`${GEMINI_URL()}/v1beta/models/${model}:generateContent`, {
    method: "POST", signal: limit(),
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
  });
  if (!reply.ok) throw new Error(`Gemini ${model} said ${reply.status}: ${(await reply.text()).slice(0, 160)}`);
  const answer = await reply.json();
  chargeGemini(model, (body.generationConfig?.responseModalities || []).includes("AUDIO") ? "voice" : "read pack", answer, !!key && key === env("GEMINI_API_KEY_FREE"));
  return answer;
}

// Reading a label needs no long "thinking", and thinking is what makes the AI slow.
// Models switch it off in different ways, so we try each way once and remember
// the one that worked for that model.
const THINK = [{ thinkingConfig: { thinkingBudget: 0 } }, { thinkingConfig: { thinkingLevel: "minimal" } }, { thinkingConfig: { thinkingLevel: "low" } }, {}];
const thinkChoice = {};
async function quick(model, contents, key) {
  for (let i = thinkChoice[model] ?? 0; i < THINK.length; i++) {
    try {
      const answer = await gemini(model, { contents, generationConfig: { responseMimeType: "application/json", temperature: 0, ...THINK[i] } }, key);
      thinkChoice[model] = i;
      return answer;
    } catch (problem) {
      if (!/ said 400/.test(problem.message) || i === THINK.length - 1) throw problem;
    }
  }
}
const textOf = (answer) => (answer?.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");

// ---------- 1. READ A PACK ----------
const QUESTION = `These are photos of ONE medicine strip or box from India, taken from different sides.
Read ONLY what is printed on it. Do not guess anything.
Reply in JSON with exactly these keys:
"name": the brand name printed biggest on the pack (with its number if printed, like "Telma 40"), never the maker's company name (like Unison, Cipla, Sun). If the name is cut off at the edge, give only the letters you can see; never guess the missing ones,
"strength": the strength such as "500 mg", or "" if not printed,
"salt": the composition / generic name if printed, or "",
"expiry_month": the expiry month as a number 1-12, or null if you cannot read it,
"expiry_year": the expiry year as 4 digits, or null if you cannot read it,
"use": what this medicine is mainly used for. Decide it from the composition printed on the pack, and from the brand only if you are sure which medicine it is. Choose ONLY from this list: ${Object.keys(USES).join("; ")}. If you are not sure, or nothing in the list fits, use "".
If this is not a medicine pack or you cannot read a name, use "" for name.
Do not give any dose.`;

export function parseReply(text) {
  if (!text) return null;
  let clean = String(text).trim().replace(/^```(json)?/i, "").replace(/```$/, "").trim();
  let reply;
  try { reply = JSON.parse(clean); } catch { return null; }
  if (!reply || typeof reply !== "object" || Array.isArray(reply)) return null;
  const month = parseInt(reply.expiry_month, 10);
  let year = parseInt(reply.expiry_year, 10);
  if (year < 100) year += 2000; // "27" means 2027
  return {
    name: String(reply.name || "").trim(),
    strength: String(reply.strength || "").trim(),
    salt: String(reply.salt || "").trim(),
    expiry_month: month >= 1 && month <= 12 ? month : null,
    expiry_year: year >= 2000 && year <= 2100 ? year : null,
    use: Object.keys(USES).includes(reply.use) ? reply.use : "", // only a use from our own list is accepted
  };
}

// Gemini: the fast model first, then the stronger one if no name was read.
async function geminiRead(contents, key, wanted) {
  let best = null, lastProblem = null;
  for (const model of READ_MODELS(wanted)) {
    try {
      const guess = parseReply(textOf(await quick(model, contents, key)));
      if (guess) best = { guess, model };
      if (guess && guess.name) break; // a name was read: no need to ask a second model
    } catch (problem) {
      lastProblem = problem;
      if (/ said (401|402|403|429)/.test(problem.message) || TIMED_OUT.test(problem.name + " " + problem.message)) break; // key or credit problem, or a hang: hand over to the next reader
    }
  }
  if (!best) throw lastProblem || new Error("the AI reply could not be understood");
  return best;
}

// OpenAI: used only when OPENAI_API_KEY is set.
// The key's project may allow only some models, so a model it refuses (403/404) passes to the next.
// Some models refuse extra settings; if they do (a 400), ask once more without them.
const OPENAI_MODELS = () => [...new Set([env("OPENAI_MODEL"), "gpt-5-mini-2025-08-07", "gpt-5-nano", "gpt-5-mini"].filter(Boolean))];
async function openaiRead(photos) {
  let lastProblem;
  for (const model of OPENAI_MODELS()) {
    const base = {
      model, response_format: { type: "json_object" },
      messages: [{ role: "user", content: [
        ...photos.map((data) => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${data}` } })),
        { type: "text", text: QUESTION + "\nReply with the JSON object only." },
      ] }],
    };
    let reply;
    for (const extra of [{ reasoning_effort: "minimal" }, {}]) {
      reply = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST", signal: limit(),
        headers: { "content-type": "application/json", authorization: `Bearer ${env("OPENAI_API_KEY")}` },
        body: JSON.stringify({ ...base, ...extra }),
      });
      if (reply.status !== 400) break;
    }
    if (reply.status === 403 || reply.status === 404) { lastProblem = new Error(`OpenAI ${model} said ${reply.status}: ${(await reply.text()).slice(0, 160)}`); continue; }
    if (!reply.ok) throw new Error(`OpenAI ${model} said ${reply.status}: ${(await reply.text()).slice(0, 160)}`);
    const answer = await reply.json();
    chargeOpenAI(model, "read pack", answer);
    const guess = parseReply(answer?.choices?.[0]?.message?.content);
    if (!guess) throw new Error("the OpenAI reply could not be understood");
    return { guess, model: "openai:" + model };
  }
  throw lastProblem || new Error("no OpenAI model answered");
}

async function claudeReadPack(photos) {
  const guess = parseReply(await claudeRead(photos, QUESTION));
  if (!guess) throw new Error("the Claude reply could not be understood");
  return { guess, model: "claude:" + claudeModel() };
}

async function readWith(reader, photos, wanted) {
  const parts = photos.map((data) => ({ inline_data: { mime_type: "image/jpeg", data } }));
  const contents = [{ parts: [...parts, { text: QUESTION }] }];
  if (reader === "gemini") return geminiRead(contents, env("GEMINI_API_KEY"), wanted);
  if (reader === "gemini-free") {
    const r = await geminiRead(contents, env("GEMINI_API_KEY_FREE"), wanted);
    return { ...r, model: "free:" + r.model };
  }
  if (reader === "openai") return openaiRead(photos);
  if (reader === "claude") return claudeReadPack(photos);
  throw new Error("unknown reader " + reader);
}

// A reader that just ran out of credit is skipped for 10 minutes, so the demo stays fast.
const resting = {};
const OUT_OF_CREDIT = /said (402|429)|credit|quota|billing|insufficient/i;

export async function readPhotos(photos, wanted, only) {
  const started = Date.now();
  const tried = [];
  const list = only ? [only] : readers();
  for (const reader of list) {
    const someoneAwake = list.slice(list.indexOf(reader) + 1).some((r) => !(resting[r] > Date.now()));
    if (!only && resting[reader] > Date.now() && someoneAwake) { tried.push(reader + ": resting (out of credit)"); continue; }
    try {
      // A reader that answered is the answer, even if it saw no name (then the pack must come closer).
      return { ...(await readWith(reader, photos, wanted)), tried, ms: Date.now() - started };
    } catch (problem) {
      tried.push(reader + ": " + problem.message.slice(0, 120));
      if (OUT_OF_CREDIT.test(problem.message)) resting[reader] = Date.now() + 10 * 60_000;
    }
  }
  const failure = new Error(tried.join(" | ") || "no AI key is set");
  failure.tried = tried;
  throw failure;
}

// Quick check that each reader answers (used by /api/selftest).
export async function ping(reader) {
  const t0 = Date.now();
  try {
    if (reader === "gemini" || reader === "gemini-free") {
      const key = reader === "gemini" ? env("GEMINI_API_KEY") : env("GEMINI_API_KEY_FREE");
      const answer = await quick(READ_MODELS()[0], [{ parts: [{ text: 'Reply with exactly this JSON: {"name":"ok"}' }] }], key);
      return { ok: parseReply(textOf(answer))?.name === "ok", ms: Date.now() - t0 };
    }
    return { ok: false, note: "use the sample scan test for " + reader };
  } catch (problem) { return { ok: false, problem: problem.message.slice(0, 160), ms: Date.now() - t0 }; }
}

// ---------- 2. WHICH MEDICINE ON THE SHELF IS IT? ----------
// The AI only READS the pack. These rules decide. Two checks: the name outside, and the medicine inside.
// Rule 1: the letters of the name must be the same (one misread letter is allowed
//         in long names, but an added letter is not: Pan and Pan D are different).
// Rule 2: every strength number must be the same: Telma 40 is not Telma 80, 40+12.5 is not 80+12.5.
// Rule 3: same name, but a different medicine inside -> "stop" (Olmax 20 is sold for BP AND for acidity).
// Rule 4: name fits but the inside could not be read -> "show me the other side", never "take it".
// Rule 5: another name, but the same medicine inside as one on the list -> "same medicine, don't take both".
// Rule 6: more than one medicine fits, or a number is missing -> "unsure".
// Rule 7: ONE letter is different and another medicine is inside -> it is another medicine, not a misread letter
//         (Okamet is for sugar, Okacet is for allergy). Nothing saved inside to check with -> "unsure", near: true.
const NOISE = /\b(tablets?|tabs?|capsules?|caps?|syrup|suspension|mg|mcg|ml|ip)\b/g;
const letters = (s) => String(s).toLowerCase().replace(NOISE, " ").replace(/[^a-z]/g, "");
const numbers = (s) => new Set(String(s).match(/\d+(\.\d+)?/g) || []);
const within = (a, b) => [...a].every((x) => b.has(x));

const pairs = (s) => { const out = []; for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2)); return out; };
function looksLike(a, b) { // share of letter pairs in common (0..1); 0.4 or more = looks alike
  const pa = pairs(a), pb = pairs(b); if (!pa.length || !pb.length) return false;
  const left = [...pb]; let same = 0;
  for (const x of pa) { const i = left.indexOf(x); if (i >= 0) { same++; left.splice(i, 1); } }
  return (2 * same) / (pa.length + pb.length) >= 0.4;
}

export function matchMedicine(guess, shelf) {
  if (!guess || !guess.name) return { status: "none" };
  const aiLetters = letters(guess.name);
  const aiNameNumbers = numbers(guess.name);
  const aiAll = numbers(guess.name + " " + (guess.strength || ""));
  const aiInside = insideOf(guess.salt);
  const extra = { inside: aiInside.map(nice), use: useOfInside(`${guess.salt || ""} ${guess.strength || ""}`) };
  const fits = [];
  let needsNumber = false, otherNumber = null;

  const another = (med) => checkInside(aiInside, insideOf(med.salt)) === "wrong" && insideOf(med.salt).length > 0;
  for (const med of shelf) {
    if (!lettersAlike(aiLetters, letters(med.name))) continue;
    if (aiLetters !== letters(med.name) && another(med)) continue;   // Rule 7
    const needed = numbers(med.name);
    const medAll = numbers(med.name + " " + (med.strength || ""));
    if (needed.size && !aiAll.size) { needsNumber = true; continue; }
    if (!within(needed, aiAll) || !within(aiNameNumbers, medAll)) { if (medAll.size && med.listed !== false) otherNumber = med; continue; }
    if (aiAll.size && !medAll.size) { needsNumber = true; continue; }
    if (!within(aiAll, medAll)) { if (med.listed !== false) otherNumber = med; continue; }
    // The pack's name carries the number (Glimison-M1) and no other mg was read: the name is enough to go on,
    // and the inside check below still asks to see the back (front of a strip shows only the name).
    const nameOnly = needed.size && !String(guess.strength || "").trim() && within(needed, aiNameNumbers);
    if (!within(medAll, aiAll) && !nameOnly) { needsNumber = true; continue; }
    fits.push(med);
  }
  if (fits.length > 1 || (!fits.length && needsNumber)) return { status: "unsure", ...extra };
  if (fits.length === 1) {
    const med = fits[0], medInside = insideOf(med.salt);
    if (!medInside.length && aiLetters !== letters(med.name)) return { status: "unsure", id: med.id, near: true, ...extra }; // Rule 7
    if (!medInside.length) return { status: "match", id: med.id, inside_checked: false, ...extra }; // nothing saved to compare with
    const inside = checkInside(aiInside, medInside);
    if (inside === "turn") return { status: "turn", id: med.id, ...extra };
    if (inside === "wrong") return { status: "wrong_inside", id: med.id, ...extra, list_inside: medInside.map(nice) };
    return { status: "match", id: med.id, inside_checked: true, ...extra };
  }
  if (otherNumber && another(otherNumber)) return { status: "wrong_inside", id: otherNumber.id, ...extra, list_inside: insideOf(otherNumber.salt).map(nice) }; // same name, but not only the number is different
  if (otherNumber) return { status: "other_number", id: otherNumber.id, near: aiLetters !== letters(otherNumber.name), ...extra };   // the pack is Telma 80, the list says Telma 40
  // Not on the list by name. Is the same medicine inside one that IS on the list?
  for (const med of shelf.filter((m) => m.listed !== false)) {
    const medInside = insideOf(med.salt), shared = sharedInside(aiInside, medInside);
    if (!shared.length) continue;
    // What is different? Only the "name", or the "number" (mg), or "more" (another medicine is in one of them, or no mg was read).
    const medAll = numbers(med.name + " " + (med.strength || ""));
    const nothingElse = [aiInside, medInside].every((x) => sharedInside(x, x).length === shared.length);
    // Exactly the same medicine inside, no other mg, AND a name that looks a lot like the list name (ZITAZON-D for Sitason-D):
    // a cut-off or blurred strip of the SAME medicine, not another brand. Ask to see it again, never "take it".
    const sameNumbers = !aiAll.size || !medAll.size || (within(aiAll, medAll) && within(medAll, aiAll));
    if (nothingElse && sameNumbers && looksLike(aiLetters, letters(med.name))) return { status: "unsure", id: med.id, near: true, ...extra };
    const difference = !nothingElse || !aiAll.size || !medAll.size ? "more" : within(aiAll, medAll) && within(medAll, aiAll) ? "name" : "number";
    return { status: "same_inside", id: med.id, shared: shared.map(nice), difference, ...extra };
  }
  // The name read is the start of a list name, or the other way round (Supradyn / Supradyn Daily): the pack may be cut off.
  // Never say "not on your list" then: ask to see the whole name.
  const words = (s) => String(s).toLowerCase().replace(NOISE, " ").split(/[^a-z0-9]+/).filter(Boolean);
  const starts = (a, b) => a.length && a.length < b.length && a.every((w, i) => w === b[i]);
  const part = shelf.find((m) => m.listed !== false && (starts(words(guess.name), words(m.name)) || starts(words(m.name), words(guess.name))));
  if (part) return { status: "unsure", id: part.id, near: true, ...extra };
  return { status: "none", ...extra };
}

// ---------- 3. VOICE ----------
function wavFromPcm(pcm, rate) {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

async function elevenLabsVoice(text) {
  const reply = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICE()}?output_format=mp3_44100_128`, {
    method: "POST", signal: limit(),
    headers: { "content-type": "application/json", "xi-api-key": env("ELEVENLABS_API_KEY") },
    body: JSON.stringify({ text, model_id: env("ELEVENLABS_MODEL", "eleven_multilingual_v2") }),
  });
  if (!reply.ok) throw new Error(`ElevenLabs said ${reply.status}: ${(await reply.text()).slice(0, 160)}`);
  chargeChars("elevenlabs", env("ELEVENLABS_MODEL", "eleven_multilingual_v2"), "voice", text);
  return { audio: Buffer.from(await reply.arrayBuffer()), type: "audio/mpeg", provider: "elevenlabs" };
}

let ttsAt = 0; // the first voice model that worked is used first next time
async function geminiVoice(text, key) {
  const models = TTS_MODELS();
  let lastProblem;
  for (let i = Math.min(ttsAt, models.length - 1); i < models.length; i++) {
    const model = models[i];
    try {
      const answer = await gemini(model, {
        contents: [{ parts: [{ text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: env("GEMINI_VOICE", "Puck") } } },
        },
      }, key);
      const part = (answer.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
      const sound = part && (part.inlineData || part.inline_data);
      if (!sound?.data) throw new Error(`Gemini ${model} sent no audio`);
      ttsAt = i;
      const kind = sound.mimeType || sound.mime_type || "";
      const raw = Buffer.from(sound.data, "base64");
      if (/wav|mpeg|mp3|ogg/.test(kind)) return { audio: raw, type: kind.split(";")[0], provider: "gemini:" + model };
      const rate = parseInt((kind.match(/rate=(\d+)/) || [])[1] || "24000", 10);
      return { audio: wavFromPcm(raw, rate), type: "audio/wav", provider: "gemini:" + model };
    } catch (problem) {
      lastProblem = problem;
      if (/ said (401|402|403)/.test(problem.message) || TIMED_OUT.test(problem.name + " " + problem.message)) break; // key or credit problem, or a hang: try the next voice
    }
  }
  throw lastProblem || new Error("no Gemini voice model");
}

async function openaiVoice(text) {
  const reply = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST", signal: limit(),
    headers: { "content-type": "application/json", authorization: `Bearer ${env("OPENAI_API_KEY")}` },
    body: JSON.stringify({ model: env("OPENAI_TTS_MODEL", "gpt-4o-mini-tts"), voice: env("OPENAI_VOICE", "ash"), input: text, response_format: "mp3" }),
  });
  if (!reply.ok) throw new Error(`OpenAI voice said ${reply.status}: ${(await reply.text()).slice(0, 160)}`);
  chargeChars("openai", env("OPENAI_TTS_MODEL", "gpt-4o-mini-tts"), "voice", text);
  return { audio: Buffer.from(await reply.arrayBuffer()), type: "audio/mpeg", provider: "openai" };
}

// Try ElevenLabs, then Gemini (paid, then free key), then OpenAI. If all fail the phone uses its own voice.
export async function speak(text) {
  const problems = [];
  if (env("ELEVENLABS_API_KEY")) {
    try { return await elevenLabsVoice(text); } catch (p) { problems.push(p.message); }
  }
  for (const key of GEMINI_KEYS()) {
    try { return await geminiVoice(text, key); } catch (p) { problems.push(p.message); }
  }
  if (env("OPENAI_API_KEY")) {
    try { return await openaiVoice(text); } catch (p) { problems.push(p.message); }
  }
  return { audio: null, problems };
}
