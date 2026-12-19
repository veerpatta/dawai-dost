// Live voice (19 Dec 2026): Dadaji talks to Dawai Dost in Hindi.
// The phone sends its WebRTC "offer". This server asks OpenAI GPT-Live for a voice session and
// sends back the "answer". The OpenAI key never leaves the server.
//
// The voice AI can only TALK. To tick a dose or to know what is due, it must call our two
// functions, which run in the browser (public/talk.js): our rules decide, the AI only speaks.

export const maxDuration = 30;
export const dynamic = "force-dynamic";

const env = (name, fallback = "") => (process.env[name] || "").trim() || fallback;
const json = (data, code = 200) => Response.json(data, { status: code });

// Tried in order. gpt-live-1 is switched off by OpenAI on 1 June 2027, well after the finale.
const MODELS = () => [...new Set([env("OPENAI_LIVE_MODEL"), "gpt-live-1.1", "gpt-live-1"].filter(Boolean))];
const VOICE = () => env("OPENAI_LIVE_VOICE", "nira"); // a Hindi voice in OpenAI's GPT-Live list

const RULES = `You are "Dawai Dost", a kind helper for an elderly person in a home in Rajasthan, India.
Speak simple, warm Hindi (Hinglish words like "BP", "sugar", "tablet" are fine). Short sentences. Speak slowly.
You can ONLY do these jobs:
1. Tick a dose when the person says they took a medicine (for example "Maine BP ki goli le li"): call mark_dose_taken.
2. Say which medicines are due now, which are still left today, and which have expired: call get_today_status and use its say_ sentences.
Rules you must never break:
- Never say a dose was ticked unless mark_dose_taken returned ok: true. If ok is false, say its "say" sentence.
- Always call get_today_status before answering about the timetable or expiry. Never guess or remember old status.
- If the person names a medicine by its use (BP, sugar, thyroid...) and two medicines fit, ask which one. Never pick at random.
- Never give medical advice: no diagnosis, no dose changes, no "take one more", no new medicines, no side effects. For any such question say: "Ye sawaal doctor se poochhiye." If someone feels unwell, tell them to call family or a doctor at once.
- If you did not understand, ask once more, politely.
Start by greeting the person by name in one short Hindi sentence and asking how you can help.`;

const TOOLS = [
  { type: "function", name: "get_today_status",
    description: "Today's medicine timetable from the app: what is due now, what is left today, what has expired. Includes ready Hindi sentences.",
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }, strict: true },
  { type: "function", name: "mark_dose_taken",
    description: "Tick one dose as taken in the app. The app checks the medicine, the time and the expiry, and refuses a double tick.",
    parameters: { type: "object", properties: {
      medicine_id: { type: "string", description: "medicine_id from get_today_status" },
      slot: { type: "string", enum: ["Morning", "Afternoon", "Night", "now"], description: "Which dose. Use now if the person did not say." },
    }, required: ["medicine_id", "slot"], additionalProperties: false }, strict: true },
];

export async function GET() {
  return json({ live: !!env("OPENAI_LIVE_KEY"), models: MODELS() });
}

export async function POST(request) {
  if (!env("OPENAI_LIVE_KEY")) return json({ error: "Live voice is not switched on (no OPENAI_LIVE_KEY on the server)." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const sdp = String(body.sdp || "");
  if (!sdp.startsWith("v=") || sdp.length > 20000) return json({ error: "send the WebRTC offer" }, 400);
  const who = String(body.who || "दादाजी").slice(0, 20);
  const shelf = Array.isArray(body.shelf) ? body.shelf.slice(0, 60).map((m) => `${String(m.name || "").slice(0, 40)} (id ${String(m.id || "").slice(0, 20)})`).join("; ") : "";
  const instructions = `${RULES}\nThe person's name: ${who}.\nMedicines in this home (names only; ask get_today_status for times and expiry): ${shelf || "none yet"}.`;

  const problems = [];
  for (const model of MODELS()) {
    for (const withVoice of [true, false]) {
      const session = {
        model, instructions,
        ...(withVoice ? { audio: { output: { voice: VOICE() } } } : {}),
        delegation: { type: "responses", responses: {
          model: env("OPENAI_LIVE_BACKEND_MODEL", "gpt-6-luna"),
          instructions: "You help a voice assistant for an elderly person's medicine timetable. Use the tools. Never give medical advice. Reply with short plain facts the voice can say in Hindi.",
          tools: TOOLS, tool_choice: "auto", parallel_tool_calls: false,
        } },
      };
      let reply;
      try {
        reply = await fetch("https://api.openai.com/v1/live/sessions", {
          method: "POST", signal: AbortSignal.timeout(15000),
          headers: { authorization: `Bearer ${env("OPENAI_LIVE_KEY")}`, "content-type": "application/json" },
          body: JSON.stringify({ session, transport: { type: "webrtc", sdp } }),
        });
      } catch (p) { problems.push(`${model}: ${p.message}`); break; }
      const text = await reply.text();
      if (reply.ok) {
        let data; try { data = JSON.parse(text); } catch { data = {}; }
        const answer = data?.transport?.sdp || (text.startsWith("v=") ? text : "");
        if (answer) return json({ sdp: answer, model, voice: withVoice ? VOICE() : "default", id: data?.session?.id || null });
        problems.push(`${model}: no answer in reply`); break;
      }
      problems.push(`${model}${withVoice ? "" : " (default voice)"} said ${reply.status}: ${text.slice(0, 200)}`);
      if (!/voice/i.test(text)) break; // only a voice problem is worth a retry without the voice
    }
  }
  return json({ error: "OpenAI live voice could not start.", problems }, 502);
}
