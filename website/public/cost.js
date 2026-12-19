// DAWAI DOST - Kharcha: how much the AI costs, in rupees.
// Every paid AI call is noted on this device (localStorage "dd_cost"):
//  - server calls (reading a pack, voices) send what they used in the "x-ai-cost" header,
//  - live calls (Gemini Live, OpenAI GPT-Live) are noted by live.js when they end.
// We store what was USED (tokens, minutes, characters). Rupees are worked out
// from the price list below when the screen is drawn, so a new price fixes old rows too.

// US$ per 1 million tokens (or per minute / per 1,000 characters where it says so).
// src "page" = from the company's price page, Dec 2026. "estimate" = not on the page, our guess.
const PRICES = [
  { co:"google", test:/2\.5-flash-native-audio/, label:"Gemini 2.5 native audio", src:"page",
    in_text:.50, in_image:3.00, in_audio:3.00, out_text:2.00, out_audio:12.00 },
  { co:"google", test:/live|native-audio/, label:"Gemini Live", src:"page",
    in_text:.75, in_image:1.00, in_audio:3.00, out_text:4.50, out_audio:12.00 },
  { co:"google", test:/flash-lite.*tts/, label:"Gemini Flash-Lite voice", src:"page", in_text:.50, out_audio:6.00, y2027:{ in_text:1.00, out_audio:12.00 } },
  { co:"google", test:/tts/, label:"Gemini Flash voice", src:"page", in_text:.50, out_audio:9.00, y2027:{ in_text:1.00, out_audio:18.00 } },
  { co:"google", test:/flash-lite/, label:"Gemini Flash-Lite", src:"estimate", in_text:.25, in_image:.25, in_audio:.50, out_text:1.50 },
  { co:"google", test:/flash|gemini/, label:"Gemini Flash", src:"page", in_text:.75, in_image:.75, in_audio:1.50, out_text:3.75, y2027:{ in_text:1.50, in_image:1.50, in_audio:3.00, out_text:7.50 } },
  { co:"anthropic", test:/opus-5-5|opus-5\.5/, label:"Claude Opus 5.5", src:"page", in_text:4, out_text:20 },
  { co:"anthropic", test:/opus/, label:"Claude Opus", src:"estimate", in_text:5, out_text:25 },
  { co:"anthropic", test:/./, label:"Claude", src:"estimate", in_text:4, out_text:20 },
  { co:"openai", test:/gpt-live/, label:"GPT-Live voice", src:"page", per_min:.05 },
  { co:"openai", test:/tts/, label:"OpenAI voice", src:"estimate", per_1k_chars:.015 },
  { co:"openai", test:/nano/, label:"GPT-5 nano", src:"estimate", in_text:.05, out_text:.40 },
  { co:"openai", test:/./, label:"GPT-5 mini", src:"estimate", in_text:.25, out_text:2.00 },
  { co:"elevenlabs", test:/./, label:"ElevenLabs voice", src:"estimate", per_1k_chars:.22 },
];
const COMPANY = { google:"Google (Gemini)", anthropic:"Anthropic (Claude)", openai:"OpenAI", elevenlabs:"ElevenLabs" };
const NEW_PRICES = new Date(2027, 0, 1).getTime();
const KINDS = ["in_text","in_image","in_audio","out_text","out_audio"];

const costRate = () => parseFloat(localStorage.dd_usd_inr) || 96;   // 1 US$ in rupees (change on the screen)
function costLedger(){ try{ return JSON.parse(localStorage.dd_cost || "[]"); }catch(e){ return []; } }
function costSave(rows){ localStorage.dd_cost = JSON.stringify(rows.slice(-3000)); }
const priceFor = (e) => PRICES.find((p)=>p.co===e.co && p.test.test(String(e.model||"").toLowerCase())) || { label:e.model, src:"estimate" };

function usd(e){
  if(e.free) return 0;
  let p = priceFor(e); let d = 0;
  if(p.y2027 && (e.at||Date.now()) >= NEW_PRICES) p = { ...p, ...p.y2027 }; // Google doubles these on 1 Jan 2027
  for(const k of KINDS) d += (e[k]||0) * (p[k] ?? p.in_text ?? 0) / 1e6;
  if(e.min) d += e.min * (p.per_min||0);
  if(e.chars) d += e.chars / 1000 * (p.per_1k_chars||0);
  return d;
}
const inr = (e) => usd(e) * costRate();

// Add one call (or a server bill of several). Skips repeats and old bills replayed from a cache.
function costAdd(entries){
  const rows = costLedger(), seen = new Set(rows.slice(-300).map((r)=>r.id));
  for(const e of [].concat(entries||[])){
    if(!e || !e.co) continue;
    if(e.id && seen.has(e.id)) continue;
    if(e.at && Math.abs(Date.now()-e.at) > 5*60*1000) continue;
    rows.push({ ...e, at: e.at || Date.now(), id: e.id || Math.random().toString(36).slice(2,10) });
  }
  costSave(rows);
  if(document.querySelector("#cost.on")) drawCost();
}

// Read the bill on every reply from our own server.
(function(){
  const plain = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const r = await plain(...args);
    try{ const h = r.headers.get("x-ai-cost"); if(h) costAdd(JSON.parse(h)); }catch(e){}
    return r;
  };
})();

const cRs = (x) => x < 1 ? "₹" + x.toFixed(3) : x < 100 ? "₹" + x.toFixed(2) : "₹" + Math.round(x).toLocaleString("en-IN");
const cUnits = (e) => {
  const t = KINDS.reduce((a,k)=>a+(e[k]||0),0), out = [];
  if(t) out.push(t.toLocaleString("en-IN") + " tokens");
  if(e.min) out.push(e.min.toFixed(1) + " min");
  if(e.chars) out.push(e.chars.toLocaleString("en-IN") + " chars");
  return out.join(" + ");
};
const cEsc = (s) => String(s).replace(/[&<>"']/g, (c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rateText = (p) => {
  const r = costRate(), bits = [];
  if(p.in_text!=null) bits.push("in ₹" + (p.in_text*r).toFixed(0));
  if(p.in_audio!=null && p.in_audio!==p.in_text) bits.push("audio in ₹" + (p.in_audio*r).toFixed(0));
  if(p.out_text!=null) bits.push("out ₹" + (p.out_text*r).toFixed(0));
  if(p.out_audio!=null) bits.push("audio out ₹" + (p.out_audio*r).toFixed(0));
  let s = bits.length ? bits.join(" · ") + " per 10 lakh tokens" : "";
  if(p.per_min) s = "₹" + (p.per_min*r).toFixed(2) + " per minute";
  if(p.per_1k_chars) s = "₹" + (p.per_1k_chars*r).toFixed(2) + " per 1,000 letters";
  return s + (p.src==="estimate" ? " (estimate)" : "");
};

function drawCost(){
  const box = document.getElementById("costBox"); if(!box) return;
  const rows = costLedger(), now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const sum = (list) => list.reduce((a,e)=>a+inr(e),0);
  const today = rows.filter((e)=>e.at>=dayStart), month = rows.filter((e)=>e.at>=monthStart);

  const byCo = {}, byModel = {};
  for(const e of rows){
    const c = byCo[e.co] ||= { calls:0, inr:0 }; c.calls++; c.inr += inr(e);
    const p = priceFor(e), key = e.co + "|" + e.model;
    const m = byModel[key] ||= { co:e.co, model:e.model, label:p.label, p, jobs:new Set(), calls:0, inr:0, use:{}, free:0 };
    m.calls++; m.inr += inr(e); m.jobs.add(e.job || "?"); if(e.free) m.free++;
    for(const k of [...KINDS,"min","chars"]) m.use[k] = (m.use[k]||0) + (e[k]||0);
  }
  const coRows = Object.entries(byCo).sort((a,b)=>b[1].inr-a[1].inr)
    .map(([co,c])=>`<tr><td>${cEsc(COMPANY[co]||co)}</td><td>${c.calls}</td><td><b>${cRs(c.inr)}</b></td></tr>`).join("");
  const modelRows = Object.values(byModel).sort((a,b)=>b.inr-a.inr)
    .map((m)=>`<tr><td><b>${cEsc(m.label)}</b><br><span class="small">${cEsc(COMPANY[m.co]||m.co)} · ${cEsc(m.model)}<br>${cEsc([...m.jobs].join(", "))}${m.free?` · ${m.free} on free key`:""}</span></td>
      <td>${m.calls}</td><td class="small">${cUnits(m.use)}</td><td><b>${cRs(m.inr)}</b><br><span class="small">${rateText(m.p)}</span></td></tr>`).join("");
  const last = rows.slice(-8).reverse()
    .map((e)=>`<tr><td class="small">${new Date(e.at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</td><td>${cEsc(priceFor(e).label)}<br><span class="small">${cEsc(e.job||"")}</span></td><td class="small">${cUnits(e)}</td><td>${e.free?"free":cRs(inr(e))}</td></tr>`).join("");

  box.innerHTML = `
    <div class="costTop">
      <div class="card"><span class="small">Today</span><b>${cRs(sum(today))}</b><span class="small">${today.length} calls</span></div>
      <div class="card"><span class="small">This month</span><b>${cRs(sum(month))}</b><span class="small">${month.length} calls</span></div>
      <div class="card"><span class="small">All on this device</span><b>${cRs(sum(rows))}</b><span class="small">${rows.length} calls</span></div>
    </div>
    ${rows.length ? `
    <div class="card"><h3>By company</h3><table class="ct"><tr><th>Company</th><th>Calls</th><th>₹</th></tr>${coRows}</table></div>
    <div class="card"><h3>By model</h3><table class="ct"><tr><th>Model · used for</th><th>Calls</th><th>Used</th><th>₹ · price</th></tr>${modelRows}</table></div>
    <div class="card"><h3>Last calls</h3><table class="ct">${last}</table></div>`
    : `<div class="card hint">No AI calls noted on this device yet. Scan a medicine or talk to Dawai Dost, then come back.</div>`}
    <div class="card"><h3>Price list</h3><table class="ct">${PRICES.filter((p,i,a)=>a.findIndex((q)=>q.label===p.label)===i)
      .map((p)=>`<tr><td>${cEsc(p.label)}<br><span class="small">${cEsc(COMPANY[p.co])}</span></td><td class="small">${rateText(p)}</td></tr>`).join("")}</table>
      <p class="small">1 US$ = ₹ <input id="usdInr" type="number" step="0.1" min="50" max="200" value="${costRate()}" style="width:80px"> (Dec 2026 approx; change it if the rate moves)</p>
      <p class="small">Counted on this phone or laptop only, from what each AI said it used. Live calls are counted by tokens when Gemini reports them, otherwise by minutes. The real bill is on Google AI Studio, the Anthropic Console and the OpenAI usage page. Free-key calls cost ₹0.</p>
      <button class="main" id="costClear">Clear this list</button></div>`;
  document.getElementById("usdInr").onchange = (ev)=>{ const v = parseFloat(ev.target.value); if(v>=50 && v<=200){ localStorage.dd_usd_inr = v; drawCost(); } };
  const clr = document.getElementById("costClear");
  clr.onclick = ()=>{ if(clr.dataset.sure){ costSave([]); drawCost(); } else { clr.dataset.sure = 1; clr.textContent = "Tap again to clear"; } };
}
