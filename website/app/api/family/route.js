// One family's medicines, saved online so every device with the family code sees the same list.
// The code is the key: we keep only its fingerprint (sha256), never the code itself.
// Nothing else is stored: no name, no phone number, no account.
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

export const dynamic = "force-dynamic";
const json = (data, code = 200) => Response.json(data, { status: code, headers: { "cache-control": "no-store" } });
const CODE = /^[A-HJ-NP-Z2-9]{12}$/; // 12 letters and digits, no 0/O/1/I
const MAX = 300_000;                  // bytes: a timetable is a few KB
const fingerprint = (code) => createHash("sha256").update("dawai-dost:" + code).digest("hex");

export async function POST(request) {
  if (!process.env.DATABASE_URL) return json({ error: "online saving is not set up" }, 503);
  let body; try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const code = String(body.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!CODE.test(code)) return json({ error: "bad code" }, 400);
  const sql = neon(process.env.DATABASE_URL), key = fingerprint(code);

  if (body.op === "load") {
    const rows = await sql`SELECT data, updated_at FROM family WHERE code_hash = ${key}`;
    if (!rows.length) return json({ error: "not found" }, 404);
    return json({ data: rows[0].data, at: new Date(rows[0].updated_at).getTime() });
  }
  if (body.op === "save") {
    const d = body.data;
    if (!d || !Array.isArray(d.meds)) return json({ error: "no medicines" }, 400);
    const text = JSON.stringify(d);
    if (text.length > MAX) return json({ error: "too big" }, 413);
    const rows = await sql`INSERT INTO family (code_hash, data) VALUES (${key}, ${text}::jsonb)
      ON CONFLICT (code_hash) DO UPDATE SET data = EXCLUDED.data, updated_at = now() RETURNING updated_at`;
    return json({ at: new Date(rows[0].updated_at).getTime() });
  }
  if (body.op === "delete") {
    await sql`DELETE FROM family WHERE code_hash = ${key}`;
    return json({ deleted: true });
  }
  return json({ error: "unknown op" }, 400);
}
