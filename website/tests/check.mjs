// node check.mjs <path to website/lib/brain.js>
// Runs every case in cases.json through the real rule. Prints only what is wrong, then the count.
import fs from "fs"; import path from "path"; import { pathToFileURL } from "url";
const { matchMedicine } = await import(pathToFileURL(path.resolve(process.argv[2] || "lib/brain.js")));
const cases = JSON.parse(fs.readFileSync(new URL("./cases.json", import.meta.url)));
let bad = 0;
for (const c of cases) {
  const shelf = c.list.map((m, i) => ({ id: "m" + i, listed: true, name: m[0], strength: m[1], salt: m[2] }));
  const r = matchMedicine({ name: c.pack[0], strength: c.pack[1], salt: c.pack[2] }, shelf);
  const problems = Object.entries(c.want).filter(([k, v]) => r[k] !== v).map(([k, v]) => `${k}: wanted ${v}, got ${r[k]}`);
  if (problems.length) { bad++; console.log("BAD ", c.why, "|", c.pack.join(" | "), "|", problems.join("; "), "|", JSON.stringify(r.inside)); }
}
console.log(`${cases.length - bad} of ${cases.length} right`); process.exit(bad ? 1 : 0);
