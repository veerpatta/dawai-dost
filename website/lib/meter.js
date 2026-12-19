// Meter: notes every paid AI call made while answering one request.
// The bill goes back to the phone in the "x-ai-cost" header; the phone's
// Kharcha screen (public/cost.js) turns it into rupees. We send what was
// used (tokens, characters), not money, so prices can change in one place.
import { AsyncLocalStorage } from "node:async_hooks";

const store = new AsyncLocalStorage();

// Wrap a route handler so its AI calls are counted.
export const metered = (handler) => async (...args) => {
  const bill = [];
  const res = await store.run(bill, () => handler(...args));
  if (!bill.length || !(res instanceof Response)) return res;
  const headers = new Headers(res.headers);
  headers.set("x-ai-cost", JSON.stringify(bill.slice(0, 20)));
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};

// "at" and "id" let the phone count a bill once: a voice clip replayed from the
// network cache carries the old header, and the phone skips bills older than 5 minutes.
const add = (entry) => { const bill = store.getStore(); if (bill) bill.push({ ...entry, at: Date.now(), id: Math.random().toString(36).slice(2, 10) }); };
const n = (x) => (Number.isFinite(+x) && +x > 0 ? Math.round(+x) : 0);

// Gemini generateContent reply -> tokens split by kind.
export function chargeGemini(model, job, answer, free = false) {
  const u = answer?.usageMetadata;
  if (!u) return;
  const e = { co: "google", model: String(answer.modelVersion || model), job, in_text: 0, in_image: 0, in_audio: 0, out_text: 0, out_audio: 0 };
  const ins = u.promptTokensDetails || [];
  if (ins.length) for (const d of ins) {
    const m = String(d.modality || "").toUpperCase();
    if (m === "IMAGE" || m === "VIDEO") e.in_image += n(d.tokenCount); else if (m === "AUDIO") e.in_audio += n(d.tokenCount); else e.in_text += n(d.tokenCount);
  } else e.in_text = n(u.promptTokenCount);
  const outs = u.candidatesTokensDetails || [];
  if (outs.length) for (const d of outs) {
    if (String(d.modality || "").toUpperCase() === "AUDIO") e.out_audio += n(d.tokenCount); else e.out_text += n(d.tokenCount);
  } else e.out_text = n(u.candidatesTokenCount);
  e.out_text += n(u.thoughtsTokenCount); // thinking is billed as output
  if (free) e.free = true; // the free key costs nothing
  add(e);
}

export function chargeClaude(model, job, response) {
  const u = response?.usage;
  if (!u) return;
  add({ co: "anthropic", model: String(response.model || model), job,
    in_text: n(u.input_tokens) + n(u.cache_creation_input_tokens) + n(u.cache_read_input_tokens), out_text: n(u.output_tokens) });
}

export function chargeOpenAI(model, job, answer) {
  const u = answer?.usage;
  if (!u) return;
  add({ co: "openai", model: String(answer.model || model), job, in_text: n(u.prompt_tokens ?? u.input_tokens), out_text: n(u.completion_tokens ?? u.output_tokens) });
}

// Voices billed by characters spoken.
export function chargeChars(co, model, job, text) {
  add({ co, model, job, chars: String(text || "").length });
}
