// Live voice (19 Dec 2026): Dadaji talks to Dawai Dost in Hindi.
// 1st choice: Google Gemini Live. This server makes a one-time pass (an "ephemeral token", good for
//    one session that must start within 1 minute) and the phone talks to Gemini directly with it.
// 2nd choice: OpenAI GPT-Live. The phone sends its WebRTC "offer", this server asks OpenAI for a
//    voice session and sends back the "answer".
// The real keys never leave the server.
//
// The voice AI can only TALK. To tick a dose or to know what is due, it must call our two
// functions, which run in the browser (public/talk.js): our rules decide, the AI only speaks.

import { matchMedicine, USES } from "../../../lib/brain.js";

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
2. Say which medicines are due now (times go with meals: morning = breakfast, night = dinner), which are still left today, and which have expired: call get_today_status and use its say_ sentences.
3. When a medicine is due now, ask "क्या आपने दवाई ले ली?". If the person says yes (haan, le li, kha li), call mark_dose_taken with that medicine_id and slot "now". If no, say kindly to take it and tell you after.
- Some medicines are weekly (only_on_days, like only Thursday) and some are taken before or after food (with_food). Say these from get_today_status; never change them.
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
      slot: { type: "string", enum: ["Morning", "Afternoon", "Evening", "Night", "now"], description: "Which dose. Use now if the person did not say." },
    }, required: ["medicine_id", "slot"], additionalProperties: false }, strict: true },
];

// Gemini Live models, newest first. The phone tries the next one if a model will not start.
const GEMINI_MODELS = () => [...new Set([env("GEMINI_LIVE_MODEL"), "gemini-live-1", "gemini-3.8-live", "gemini-2.5-flash-native-audio-preview-12-2025"].filter(Boolean))];
const GEMINI_KEYS = () => [env("GEMINI_API_KEY"), env("GEMINI_API_KEY_FREE")].filter(Boolean);

// Camera mode (Gemini only, it can see): one more tool. The AI only READS the pack; our match rules
// (lib/brain.js matchMedicine: letters AND strength must fit) decide which medicine it is.
const SEE_TOOL = { type: "function", name: "medicine_in_view",
  description: "Call this each time a NEW medicine pack is held up to the camera. Give the brand name and strength exactly as printed. The app finds it on the shelf and returns the sentence to say.",
  parameters: { type: "object", properties: {
    name: { type: "string", description: "Brand name printed biggest on the pack, with its number, like Telma 40" },
    strength: { type: "string", description: "Strength as printed, like 40 mg, or empty" },
    salt: { type: "string", description: "The real medicine name printed in smaller letters (the composition), with its strength, like Atorvastatin 10 mg. Copy ONLY letters you can actually see in the picture now. Never fill it in from memory of the brand: if the small print is not visible or not sharp, leave it EMPTY, and the app asks to turn the pack." },
    use: { type: "string", enum: [...Object.keys(USES), "Not sure"], description: "What it is mainly for, decided from the printed composition. Not sure if you are not sure." },
  }, required: ["name", "strength", "salt", "use"], additionalProperties: false }, strict: true };
const CAMERA_RULES = `
CAMERA MODE: you can see the person's camera (about one picture a second).
- Each time a NEW medicine pack comes into view, read the brand name, strength and composition printed on it, choose what it is for from the list, and call medicine_in_view at once. Do this for ANY medicine, also one that is not in this home's list. Then say ONLY the "say" sentence it returns, word for word. It names the medicine, says what it is for, and says when to take it, or that it is NOT on the person's list.
- If it returns ask_taken, ask that question right after. On "haan" call mark_dose_taken with its medicine_id and slot "now". If it returns no ask_taken, do not ask.
- The app checks the medicine INSIDE (the composition), not only the name. If it returns status turn, say its sentence and wait for the other side of the pack. If it returns same_inside or wrong_inside, say its warning sentence slowly; never soften it.
- Never say a medicine's use, time or expiry in your own words. Only the app's sentence counts. If status is not_on_list, never tell the person to take it.
- If the name is blurry or hidden, say once: "दवा का नाम कैमरे के पास लाइए।" Do not guess.
- If the same pack stays in view, stay quiet. Do not repeat yourself.
- The app sends you the note "[CAMERA CHANGED]" when the picture changes. Then look at the newest picture: if a medicine pack is in it, call medicine_in_view; if there is no pack, say nothing at all.
- Start with one short line: "कैमरे में दवा दिखाइए, मैं बताऊँगा।"`;

// Setup mode: the grandson (or a judge) sets up the timetable by talking. Short yes/no questions.
const SETUP_RULES = `You are "Dawai Dost Setup". You help a grandson (or a visitor) set up an elderly person's medicine timetable by voice, fast.
Speak short, simple Hindi (Hinglish is fine). Ask ONE short question at a time. Prefer yes/no questions, so the person can just say "haan" or "nahin".
The screen shows a card for the medicine being set up. It fills in as soon as you call set_schedule, so call set_schedule after EVERY answer, with only the parts you just learned. Never wait until the end.
For each medicine:
1. Get the medicine: the person says its name, or holds the pack to the camera. Call add_medicine with name and strength. Use the medicine_id it returns. Say its name back in a few words.
2. Times: if the person has not said them, ask one by one: "सुबह लेनी है?", "दोपहर?", "शाम?", "रात?". After each answer call set_schedule: a yes goes in times, a no goes in not_times. Morning goes with breakfast (नाश्ता), afternoon with lunch, night with dinner.
3. Food: ask "खाने से पहले या खाने के बाद?" Other answers: खाली पेट (Empty stomach), सोने से पहले (Bedtime), or Not sure. Call set_schedule with food.
4. Days: ask "रोज़ लेनी है?" Yes means days "every day". If no, ask which day of the week. Call set_schedule with days.
5. Dose: ask "एक गोली?" If no, ask how much: 2 tablets, half tablet, 1 spoon, or As the doctor said. Call set_schedule with dose.
set_schedule returns still_missing: ask only the first missing thing. When still_missing is empty, say its "say" sentence and ask "और कोई दवा?"
If the person says many things at once ("Telma 40 subah nashte ke baad roz ek goli"), call add_medicine, then ONE set_schedule with everything said, and ask only what is still missing.
If the person says "haan" to "और कोई दवा?", ask "दवा का नाम बताइए, या कैमरे में दिखाइए।" Do not pick a medicine yourself.
Other jobs: change a bell time ("सुबह की घंटी सात बजे") with set_bell (24-hour HH:MM). Take a medicine out with remove_from_timetable. To hear what is set up, call list_medicines.
Rules you must never break:
- The times and doses come only from the person (the doctor's prescription). Never suggest a time, a dose or a medicine. If the person is not sure, say "पर्चे में देखकर बताइए" and go on.
- No medical advice of any kind. For such questions say "Ye sawaal doctor se poochhiye."
- Never say something was saved unless the tool returned ok: true.
- Camera: read a pack only when the person shows one or the app sends "[CAMERA CHANGED]". Before add_medicine from the camera, say the name you read and ask "यही दवा?". If there is no clear name, say "दवा का नाम कैमरे के पास लाइए". If no pack is in view, stay quiet.
Start with: "नमस्ते! चलिए टाइमटेबल बनाते हैं। दवा का नाम बताइए, या कैमरे में दिखाइए।"`;
const SETUP_TOOLS = [
  { type: "function", name: "list_medicines", description: "All medicines in the app, with their timetable plan.", parameters: { type: "object", properties: {}, required: [], additionalProperties: false }, strict: true },
  { type: "function", name: "add_medicine", description: "Find this medicine in the app, or add it if it is new. Returns medicine_id.",
    parameters: { type: "object", properties: {
      name: { type: "string", description: "Brand name with its number, like Telma 40" },
      strength: { type: "string", description: "Strength like 40 mg, or empty" },
    }, required: ["name", "strength"], additionalProperties: false }, strict: true },
  { type: "function", name: "set_schedule", description: "Write down what the person just said about this medicine. Call after EVERY answer, with only the parts you learned; leave the others out. Returns still_missing.",
    parameters: { type: "object", properties: {
      medicine_id: { type: "string", description: "medicine_id from add_medicine" },
      times: { type: "string", description: "Times the person said YES to, comma list from: Morning, Afternoon, Evening, Night" },
      not_times: { type: "string", description: "Times the person said NO to, same words" },
      food: { type: "string", enum: ["Before food", "After food", "Empty stomach", "Bedtime", "Not sure"], description: "Before or after the meal of that time" },
      days: { type: "string", description: "every day, or one English weekday like Thursday" },
      dose: { type: "string", enum: ["1 tablet", "2 tablets", "Half tablet", "1 spoon", "As the doctor said"], description: "How much each time" },
    }, required: ["medicine_id"], additionalProperties: false } },
  { type: "function", name: "remove_from_timetable", description: "Take a medicine out of the timetable.",
    parameters: { type: "object", properties: { medicine_id: { type: "string", description: "medicine_id" } }, required: ["medicine_id"], additionalProperties: false }, strict: true },
  { type: "function", name: "set_bell", description: "Change the reminder bell time for one time of day.",
    parameters: { type: "object", properties: {
      slot: { type: "string", enum: ["Morning", "Afternoon", "Evening", "Night"], description: "Which bell" },
      time: { type: "string", description: "24-hour time HH:MM, like 07:30" },
    }, required: ["slot", "time"], additionalProperties: false }, strict: true },
];

// The tools, in Gemini's shape.
const GEMINI_TOOLS = (camera, setup) => (setup ? SETUP_TOOLS : [...TOOLS, ...(camera ? [SEE_TOOL] : [])]).map((t) => ({ name: t.name, description: t.description,
  parameters: Object.keys(t.parameters.properties).length ? { type: "OBJECT", properties: Object.fromEntries(Object.entries(t.parameters.properties).map(([k, v]) => [k, { type: "STRING", description: v.description, ...(v.enum ? { enum: v.enum } : {}) }])), required: t.parameters.required } : undefined,
}));

function instructionsFor(body) {
  const who = String(body.who || "दादाजी").slice(0, 20);
  const shelf = Array.isArray(body.shelf) ? body.shelf.slice(0, 60).map((m) => `${String(m.name || "").slice(0, 40)} (id ${String(m.id || "").slice(0, 20)})`).join("; ") : "";
  if (body.mode === "setup") return `${SETUP_RULES}\nThe elderly person is: ${who}.\nMedicines already in the app (name and id): ${shelf || "none yet"}.`;
  return `${RULES}${body.camera ? CAMERA_RULES : ""}\nThe person's name: ${who}.\nMedicines in this home (names only; ask get_today_status for times and expiry): ${shelf || "none yet"}.`;
}

export async function GET() {
  return json({ gemini: GEMINI_KEYS().length > 0, openai: !!env("OPENAI_LIVE_KEY"), gemini_models: GEMINI_MODELS(), openai_models: MODELS() });
}

async function geminiPass(body) {
  if (!GEMINI_KEYS().length) return json({ error: "No Gemini key on the server." }, 503);
  const now = Date.now(), problems = [];
  for (const key of GEMINI_KEYS()) {
    try {
      const reply = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
        method: "POST", signal: AbortSignal.timeout(10000),
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ uses: 1, expireTime: new Date(now + 10 * 60000).toISOString(), newSessionExpireTime: new Date(now + 60000).toISOString() }),
      });
      const text = await reply.text();
      if (!reply.ok) { problems.push(`token said ${reply.status}: ${text.slice(0, 160)}`); continue; }
      const token = JSON.parse(text).name;
      if (token) return json({ provider: "gemini", token, models: GEMINI_MODELS(), instructions: instructionsFor(body), tools: GEMINI_TOOLS(!!body.camera, body.mode === "setup") });
      problems.push("no token in reply");
    } catch (p) { problems.push(p.message); }
  }
  return json({ error: "Gemini Live could not start.", problems }, 502);
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (body.provider === "gemini") return geminiPass(body);
  if (body.provider === "match") { // camera mode: which shelf medicine is this? Our rules, no AI.
    const shelf = Array.isArray(body.shelf) ? body.shelf.slice(0, 300) : [];
    return json(matchMedicine({ name: String(body.name || "").slice(0, 60), strength: String(body.strength || "").slice(0, 40), salt: String(body.salt || "").slice(0, 400) }, shelf));
  }
  if (!env("OPENAI_LIVE_KEY")) return json({ error: "OpenAI live voice is not switched on." }, 503);
  const sdp = String(body.sdp || "");
  if (!sdp.startsWith("v=") || sdp.length > 20000) return json({ error: "send the WebRTC offer" }, 400);
  const instructions = instructionsFor(body);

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
