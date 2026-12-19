import { createHash } from "node:crypto";
import { STARTER, USES, status, readers, readPhotos, matchMedicine, speak, ping } from "../../../lib/brain.js";
import { SAMPLE_STRIP } from "../../../lib/sample.js";
import { metered } from "../../../lib/meter.js";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const json = (data, code = 200) => Response.json(data, { status: code });
const goodPhoto = (p) => typeof p === "string" && p.length > 100 && p.length < 1_500_000;
const YEAR = "31536000";

export const GET = metered(async function GET(request, context) {
  const { action } = await context.params;
  const query = new URL(request.url).searchParams;
  if (action === "config") return json({ ...status(), starter: STARTER, uses: USES });

  // The same sentence always gives the same sound, so the network keeps a copy:
  // only the first person to ask has to wait for the voice to be made.
  if (action === "speak") {
    const text = String(query.get("t") || "").slice(0, 300);
    if (!text) return json({ error: "no text" }, 400);
    const voice = await speak(text);
    if (!voice.audio) return json({ error: "no voice", problems: voice.problems }, 503);
    return new Response(voice.audio, { headers: {
      "content-type": voice.type, "x-voice": voice.provider,
      "cache-control": "public, max-age=86400",
      "cdn-cache-control": "public, max-age=" + YEAR,
      "vercel-cdn-cache-control": "public, max-age=" + YEAR,
    } });
  }

  if (action === "selftest") {
    if (query.get("run") !== "1") return json({ hint: "add ?run=1" });
    const result = { ...status() };
    // Each reader on its own: Gemini gets a tiny text ping; with &scan=1 every reader also reads a drawn test strip.
    result.readers_test = {};
    for (const reader of readers()) {
      const entry = await ping(reader);
      if (query.get("scan") === "1") {
        const t0 = Date.now();
        try {
          const read = await readPhotos([SAMPLE_STRIP], undefined, reader);
          entry.scan = { name: read.guess.name, strength: read.guess.strength, expiry: `${read.guess.expiry_month}/${read.guess.expiry_year}`, use: read.guess.use, model: read.model, ms: Date.now() - t0 };
        } catch (problem) { entry.scan = { problem: problem.message.slice(0, 200), ms: Date.now() - t0 }; }
      }
      result.readers_test[reader] = entry;
    }
    // The real chain, as the app uses it.
    if (query.get("scan") === "1") {
      const t0 = Date.now();
      try { const read = await readPhotos([SAMPLE_STRIP]); result.chain_scan = { name: read.guess.name, model: read.model, tried: read.tried, ms: Date.now() - t0 }; }
      catch (problem) { result.chain_scan = { problem: problem.message.slice(0, 300), ms: Date.now() - t0 }; }
    }
    try {
      const page = await (await fetch(new URL("/app.js", request.url))).text();
      result.page_sha1 = createHash("sha1").update(page).digest("hex");
    } catch { result.page_sha1 = "could not fetch"; }
    const t0 = Date.now();
    const voice = await speak("नमस्ते दादाजी");
    result.voice_test = voice.audio ? { ok: true, provider: voice.provider, bytes: voice.audio.length, ms: Date.now() - t0 } : { ok: false, problems: voice.problems };
    return json(result);
  }
  return json({ error: "not found" }, 404);
});

export const POST = metered(async function POST(request, context) {
  const { action } = await context.params;
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }

  if (action === "read" || action === "recognise") {
    if (!status().ai) return json({ status: "error", message: "The AI key is not set on the server yet." });
    const photos = (action === "read" ? body.photos : [body.photo]) || [];
    if (!photos.length || photos.length > 4 || !photos.every(goodPhoto)) return json({ error: "send 1 to 4 photos" }, 400);
    // Optional: try a particular Gemini "flash" model (used for speed tests).
    const wanted = /^gemini-[\w.-]*flash[\w.-]*$/.test(String(body.model || "")) ? body.model : undefined;
    let read;
    try { read = await readPhotos(photos, wanted); }
    catch (problem) { return json({ status: "error", message: "The AI could not be reached. Try again.", detail: problem.message }); }
    const { guess, model, ms, tried } = read;
    if (!guess || !guess.name) return json({ status: "unread", message: "The AI could not read a medicine name. Hold the pack closer.", model, ms });
    if (action === "read") return json({ status: "ok", guess, model, ms, tried });
    const shelf = Array.isArray(body.shelf) ? body.shelf.slice(0, 300) : [];
    return json({ ...matchMedicine(guess, shelf), guess, model, ms, tried });
  }
  return json({ error: "not found" }, 404);
});
