// DAWAI DOST - the brain (runs on the server, keys never reach the phone)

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

export const status = () => ({
  ai: !!env("GEMINI_API_KEY"),
  voice: env("ELEVENLABS_API_KEY") ? "elevenlabs" : env("GEMINI_API_KEY") ? "gemini" : "browser",
});

async function gemini(model, body) {
  const reply = await fetch(`${GEMINI_URL()}/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") },
    body: JSON.stringify(body),
  });
  if (!reply.ok) throw new Error(`Gemini ${model} said ${reply.status}: ${(await reply.text()).slice(0, 160)}`);
  return reply.json();
}

// Reading a label needs no long "thinking", and thinking is what makes the AI slow.
// Models switch it off in different ways, so we try each way once and remember
// the one that worked for that model.
const THINK = [{ thinkingConfig: { thinkingBudget: 0 } }, { thinkingConfig: { thinkingLevel: "minimal" } }, { thinkingConfig: { thinkingLevel: "low" } }, {}];
const thinkChoice = {};
async function quick(model, contents) {
  for (let i = thinkChoice[model] ?? 0; i < THINK.length; i++) {
    try {
      const answer = await gemini(model, { contents, generationConfig: { responseMimeType: "application/json", temperature: 0, ...THINK[i] } });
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
"name": the brand name printed biggest on the pack (with its number if printed, like "Telma 40"),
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

export async function ping() {
  const answer = await quick(READ_MODELS()[0], [{ parts: [{ text: 'Reply with exactly this JSON: {"name":"ok"}' }] }]);
  return parseReply(textOf(answer))?.name === "ok";
}

export async function readPhotos(photos, wanted) {
  const started = Date.now();
  const parts = photos.map((data) => ({ inline_data: { mime_type: "image/jpeg", data } }));
  const contents = [{ parts: [...parts, { text: QUESTION }] }];
  let best = null, lastProblem = null;
  for (const model of READ_MODELS(wanted)) {
    try {
      const guess = parseReply(textOf(await quick(model, contents)));
      if (guess) best = { guess, model };
      if (guess && guess.name) break; // a name was read: no need to ask a second model
    } catch (problem) { lastProblem = problem; }
  }
  if (!best) throw lastProblem || new Error("the AI reply could not be understood");
  return { ...best, ms: Date.now() - started };
}

// ---------- 2. WHICH MEDICINE ON THE SHELF IS IT? ----------
// Rule 1: the letters of the name must be the same (one misread letter is allowed
//         in long names, but an added letter is not: Pan and Pan D are different).
// Rule 2: a number in the name must match exactly: Telma 40 is not Telma 80.
// Rule 3: if more than one medicine fits, or the number is missing, say "unsure".
const NOISE = /\b(tablets?|tabs?|capsules?|caps?|syrup|suspension|mg|mcg|ml|ip)\b/g;
const letters = (s) => String(s).toLowerCase().replace(NOISE, " ").replace(/[^a-z]/g, "");
const numbers = (s) => new Set(String(s).match(/\d+(\.\d+)?/g) || []);
const overlap = (a, b) => [...a].some((x) => b.has(x));
const within = (a, b) => [...a].every((x) => b.has(x));

function lettersAlike(a, b) {
  if (a === b) return a.length > 0;
  if (a.length !== b.length || a.length < 6) return false;
  let different = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) different++;
  return different <= 1;
}

export function matchMedicine(guess, shelf) {
  if (!guess || !guess.name) return { status: "none" };
  const aiLetters = letters(guess.name);
  const aiNameNumbers = numbers(guess.name);
  const aiAll = numbers(guess.name + " " + (guess.strength || ""));
  const fits = [];
  let needsNumber = false;

  for (const med of shelf) {
    if (!lettersAlike(aiLetters, letters(med.name))) continue;
    const needed = numbers(med.name);
    const medAll = numbers(med.name + " " + (med.strength || ""));
    if (needed.size && !aiAll.size) { needsNumber = true; continue; }
    if (!within(needed, aiAll) || !within(aiNameNumbers, medAll)) continue;
    if (aiAll.size && medAll.size && !overlap(aiAll, medAll)) continue;
    fits.push(med);
  }
  if (fits.length === 1) return { status: "match", id: fits[0].id };
  if (fits.length > 1 || needsNumber) return { status: "unsure" };
  return { status: "none" };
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
    method: "POST",
    headers: { "content-type": "application/json", "xi-api-key": env("ELEVENLABS_API_KEY") },
    body: JSON.stringify({ text, model_id: env("ELEVENLABS_MODEL", "eleven_multilingual_v2") }),
  });
  if (!reply.ok) throw new Error(`ElevenLabs said ${reply.status}: ${(await reply.text()).slice(0, 160)}`);
  return { audio: Buffer.from(await reply.arrayBuffer()), type: "audio/mpeg", provider: "elevenlabs" };
}

let ttsAt = 0; // the first voice model that worked is used first next time
async function geminiVoice(text) {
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
      });
      const part = (answer.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
      const sound = part && (part.inlineData || part.inline_data);
      if (!sound?.data) throw new Error(`Gemini ${model} sent no audio`);
      ttsAt = i;
      const kind = sound.mimeType || sound.mime_type || "";
      const raw = Buffer.from(sound.data, "base64");
      if (/wav|mpeg|mp3|ogg/.test(kind)) return { audio: raw, type: kind.split(";")[0], provider: "gemini:" + model };
      const rate = parseInt((kind.match(/rate=(\d+)/) || [])[1] || "24000", 10);
      return { audio: wavFromPcm(raw, rate), type: "audio/wav", provider: "gemini:" + model };
    } catch (problem) { lastProblem = problem; }
  }
  throw lastProblem || new Error("no Gemini voice model");
}

// Try ElevenLabs first, then Gemini. If both fail the phone uses its own voice.
export async function speak(text) {
  const problems = [];
  if (env("ELEVENLABS_API_KEY")) {
    try { return await elevenLabsVoice(text); } catch (p) { problems.push(p.message); }
  }
  if (env("GEMINI_API_KEY")) {
    try { return await geminiVoice(text); } catch (p) { problems.push(p.message); }
  }
  return { audio: null, problems };
}
