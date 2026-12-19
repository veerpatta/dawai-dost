// /api/look - the careful reader (added 28 Nov).
// Two AIs (Gemini and Claude) read the same pack at the same time, from
// every side (the phone sends the photo turned 4 ways). Our own rules then
// decide which printed date is the EXPIRY, and both AIs must agree on it.
import { USES } from "../../../lib/brain.js";
import { claudeRead } from "../../../lib/claude.js";
import { metered, chargeGemini } from "../../../lib/meter.js";
import { DATE_QUESTION, decideDates, agree } from "../../../lib/dates.js";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const json = (data, code = 200) => Response.json(data, { status: code });
const goodPhoto = (p) => typeof p === "string" && p.length > 100 && p.length < 1_500_000;
const QUESTION = DATE_QUESTION.replace("{uses}", Object.keys(USES).join("; "));
const LIMIT = parseInt(process.env.AI_TIME_LIMIT_MS || "20000", 10) || 20000;

function geminiKeys() {
  const names = Object.keys(process.env).filter((k) => /GEMINI|GOOGLE/.test(k) && /KEY/.test(k) && (process.env[k] || "").trim().length > 20);
  names.sort((a, b) => /FREE/.test(a) - /FREE/.test(b));            // paid key first
  return [...new Set(names.map((n) => process.env[n].trim()))];
}

function parse(text) {
  if (!text) return null;
  let t = String(text).trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { const r = JSON.parse(t.slice(a, b + 1)); return r && typeof r === "object" ? r : null; } catch { return null; }
}

const timeout = (ms) => new Promise((_, no) => setTimeout(() => no(new Error("too slow")), ms));

async function geminiOnce(photos, key, model) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [...photos.map((data) => ({ inlineData: { mimeType: "image/jpeg", data } })), { text: QUESTION }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 },
    }),
  });
  if (!r.ok) throw new Error(`Gemini ${model} ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  chargeGemini(model, "careful read", j, key === (process.env.GEMINI_API_KEY_FREE || "").trim());
  return (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
}

// Try each Gemini key and model until one answers.
async function geminiRead(photos) {
  const keys = geminiKeys();
  if (!keys.length) throw new Error("no Gemini key");
  const env = (process.env.GEMINI_MODEL || "").trim();
  const models = [...new Set([env && !/tts|image|live/i.test(env) ? env : "", "gemini-flash-latest", "gemini-3.8-flash"].filter(Boolean))];
  const errors = [];
  for (const key of keys) for (const model of models) {
    try { return await geminiOnce(photos, key, model); } catch (e) { errors.push(e.message); }
  }
  throw new Error(errors.join(" | "));
}

const READERS = {
  gemini: (photos) => geminiRead(photos),
  claude: (photos) => (process.env.ANTHROPIC_API_KEY || "").trim() ? claudeRead(photos, QUESTION) : Promise.reject(new Error("no Claude key")),
};

// Ask every AI at once. Use the first good answer; wait a little longer
// for the second one so it can check the expiry date.
async function readAll(photos) {
  const answers = {}, problems = [];
  const jobs = Object.entries(READERS).map(([name, read]) =>
    Promise.race([read(photos), timeout(LIMIT)]).then((text) => {
      const reply = parse(text);
      if (!reply) throw new Error("unclear reply");
      answers[name] = reply;
    }).catch((e) => problems.push(name + ": " + (e.message || e))));
  const first = Promise.any(jobs.map((j) => j.then(() => { if (!Object.keys(answers).length) throw 0; })));
  try { await first; } catch { /* all failed */ }
  if (Object.keys(answers).length) await Promise.race([Promise.allSettled(jobs), new Promise((ok) => setTimeout(ok, 6000))]);
  return { answers, problems };
}

function combine(answers) {
  const names = Object.keys(answers);
  if (!names.length) return null;
  const main = answers.claude && String(answers.claude.name || "").trim() ? answers.claude : answers[names[0]];
  let dates = null;
  for (const n of names) dates = agree(dates, decideDates(answers[n]));
  const use = USES[main.use] ? main.use : (names.map((n) => answers[n].use).find((u) => USES[u]) || "");
  return {
    name: String(main.name || "").trim(),
    strength: String(main.strength || "").trim(),
    salt: String(main.salt || "").trim(),
    use,
    // Only a date we are SURE about is filled in; otherwise the person checks the pack.
    expiry_month: dates.sure && dates.expiry ? dates.expiry.month : null,
    expiry_year: dates.sure && dates.expiry ? dates.expiry.year : null,
    seen_expiry: dates.expiry,
    mfg: dates.mfg,
    date_sure: !!(dates.sure && dates.expiry),
    date_note: dates.note,
    checked_twice: !!dates.checkedTwice,
    upside_down: names.some((n) => answers[n].upside_down === true),
    readers: names,
  };
}

// The same matching rules as the Python app (dawai_brain.match_medicine).
const NOISE = /\b(tablets?|tabs?|capsules?|caps?|syrup|suspension|mg|mcg|ml|ip)\b/g;
const letters = (t) => String(t || "").toLowerCase().replace(NOISE, " ").replace(/[^a-z]/g, "");
const numbers = (t) => new Set(String(t || "").match(/\d+(?:\.\d+)?/g) || []);
const sub = (a, b) => [...a].every((x) => b.has(x));
function alike(a, b) {
  if (a === b) return a.length > 0;
  if (a.length !== b.length || a.length < 6) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff <= 1;
}
function match(guess, shelf) {
  const aiL = letters(guess.name), aiNameN = numbers(guess.name), aiN = numbers(guess.name + " " + guess.strength);
  return shelf.filter((m) => {
    if (!alike(aiL, letters(m.name))) return false;
    const needed = numbers(m.name), medN = numbers(m.name + " " + (m.strength || ""));
    if (needed.size && !aiN.size) return false;
    if (!sub(needed, aiN) || !sub(aiNameN, medN)) return false;
    if (aiN.size && medN.size && ![...aiN].some((x) => medN.has(x))) return false;
    return true;
  });
}

export const POST = metered(async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return json({ status: "error", message: "Bad request." }, 400); }
  const photos = (Array.isArray(body.photos) ? body.photos : []).filter(goodPhoto).slice(0, 8);
  if (!photos.length) return json({ status: "error", message: "No photo." }, 400);

  const { answers, problems } = await readAll(photos);
  const guess = combine(answers);
  if (!guess) return json({ status: "error", message: "The AI could not be reached. Type the details yourself.", problems });
  guess.problems = problems;

  if (body.mode !== "scan") {
    if (!guess.name && !guess.seen_expiry) return json({ status: "error", message: "The AI could not read this photo. Take a clearer photo.", guess });
    return json({ status: "ok", guess });
  }
  if (!guess.name) return json({ status: "unsure", guess });
  const shelf = (Array.isArray(body.shelf) ? body.shelf : []).slice(0, 200);
  const fits = match(guess, shelf);
  if (fits.length === 1) return json({ status: "match", id: fits[0].id, guess });
  return json({ status: fits.length ? "unsure" : "none", guess });
});
