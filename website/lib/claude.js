// Claude (Anthropic) reads the pack when Gemini and OpenAI cannot.
// Uses the official Anthropic SDK. The key stays on the server.
import Anthropic from "@anthropic-ai/sdk";
import { chargeClaude } from "./meter.js";

let client = null;
const claude = () => (client ||= new Anthropic({ apiKey: (process.env.ANTHROPIC_API_KEY || "").trim(), timeout: parseInt(process.env.AI_TIME_LIMIT_MS || "15000", 10) || 15000, maxRetries: 0 }));

export const claudeModel = () => (process.env.ANTHROPIC_MODEL || "").trim() || "claude-opus-5-5";

// photos: base64 JPEG strings (no "data:" prefix). question: the same question Gemini gets.
export async function claudeRead(photos, question) {
  const response = await claude().beta.messages.create({
    model: claudeModel(),
    max_tokens: 4000,
    // Reading a label is easy work: low effort keeps it fast.
    output_config: { effort: "low" },
    // If Claude declines, the server retries on another Claude model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{
      role: "user",
      content: [
        ...photos.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })),
        { type: "text", text: question + "\nReply with the JSON object only." },
      ],
    }],
  });
  chargeClaude(claudeModel(), "read pack", response);
  if (response.stop_reason === "refusal") throw new Error("Claude declined to read this photo");
  return response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}
