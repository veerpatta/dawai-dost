// DAWAI DOST - "Aaj ki dawai" (today's medicine timetable), 19 Dec 2026.
// This file is the RULES only: no buttons, no internet. The same rules answer the
// voice AI's questions and the offline buttons, so the answer is always the same.
// The AI never decides if a dose was taken or if a medicine is expired: this code does.

const SLOTS = ["Morning", "Afternoon", "Evening", "Night"];
const SLOT_HI = {Morning:"सुबह", Afternoon:"दोपहर", Evening:"शाम", Night:"रात"};
const DAY_HI = ["रविवार","सोमवार","मंगलवार","बुधवार","गुरुवार","शुक्रवार","शनिवार"];
const FOOD_HI = {"After food":"खाने के बाद", "Before food":"खाने से पहले", "Empty stomach":"खाली पेट", "Bedtime":"सोने से पहले"};
// Which meal a time goes with: सुबह = breakfast (नाश्ता), दोपहर = lunch, शाम = evening snack, रात = dinner.
const MEAL_HI = {Morning:"नाश्ते", Afternoon:"खाने", Evening:"नाश्ते", Night:"खाने"};
const DAY_EN = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
// "नाश्ते के बाद", "खाने से पहले", "खाली पेट", "सोने से पहले" for one time of day.
function foodAt(m, slot){
  if(m.food === "Before food") return MEAL_HI[slot] + " से पहले";
  if(m.food === "After food") return MEAL_HI[slot] + " के बाद";
  return FOOD_HI[m.food] || "";
}
// The whole plan in words: "हर गुरुवार, सुबह नाश्ते के बाद" or "सुबह नाश्ते के बाद और रात खाने के बाद".
function whenText(m){
  const times = (m.when || []).filter((t)=>SLOTS.includes(t)).sort((a,b)=>SLOTS.indexOf(a)-SLOTS.indexOf(b)).map((t)=>[SLOT_HI[t], foodAt(m, t)].filter(Boolean).join(" "));
  if(!times.length) return "";
  return (daily(m) ? "" : "हर " + list(m.days.map((d)=>DAY_HI[d])) + ", ") + list(times);
}

// Morning 5 am to 1 pm, afternoon until 5 pm, evening until 8 pm, then night until 5 am.
// Before 5 am it is still last night: same day, same night dose (so 12:10 am is not "morning").
function slotNow(now){ const h = (now || new Date()).getHours(); return h < 5 ? "Night" : h < 13 ? "Morning" : h < 17 ? "Afternoon" : h < 20 ? "Evening" : "Night"; }
const doseDay = (now) => { const d = new Date(now || new Date()); if(d.getHours() < 5) d.setDate(d.getDate() - 1); return d; };
// m.days = [4] means "only on Thursday" (0 = Sunday). No days = every day.
const daily = (m) => !(m.days && m.days.length);
const todayOk = (m, now) => daily(m) || m.days.includes(doseDay(now).getDay());
function dayKey(now){ const d = doseDay(now); return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); }
function clock(d){ return String(d.getHours()).padStart(2,"0") + ":" + String(d.getMinutes()).padStart(2,"0"); }

// Medicines print only month and year: good till the last day of that month.
function expiryState(m, now){
  if(!m.expM || !m.expY) return "none";
  const days = Math.floor((new Date(m.expY, m.expM, 0, 23, 59, 59) - (now || new Date())) / 864e5);
  return days < 0 ? "bad" : days <= 30 ? "soon" : "ok";
}

// taken = {"2026-12-19": {"s1|Morning": "08:10"}}. Only today's day is looked at.
function plan(meds, taken, now){
  const day = (taken || {})[dayKey(now)] || {};
  const rows = [];
  for(const s of SLOTS) for(const m of meds){
    if(!(m.when || []).includes(s) || !todayOk(m, now)) continue;
    rows.push({m, slot:s, at: day[m.id + "|" + s] || "", expired: expiryState(m, now) === "bad"});
  }
  return rows;
}
const nameOf = (m) => m.name;
const list = (a) => a.length <= 1 ? a.join("") : a.slice(0,-1).join(", ") + " और " + a[a.length-1];

// ---------- the answers (Hindi), all decided by our rules ----------
function answerDue(meds, taken, who, now){
  const s = slotNow(now), rows = plan(meds, taken, now).filter((r)=>r.slot === s);
  if(!rows.length) return `${who}, अभी ${SLOT_HI[s]} की कोई दवा टाइमटेबल में नहीं है।`;
  const bad = rows.filter((r)=>r.expired).map((r)=>nameOf(r.m));
  const left = rows.filter((r)=>!r.at && !r.expired).map((r)=>nameOf(r.m));
  let t = left.length ? `${who}, अभी ${SLOT_HI[s]} की ये दवा लेनी बाकी है: ${list(left)}।` : `${who}, ${SLOT_HI[s]} की सारी दवा ले ली गई है।`;
  if(bad.length) t += ` ${list(bad)} एक्सपायर हो गई है, इसे मत लीजिए।`;
  return t;
}
function answerLeft(meds, taken, who, now){
  const rows = plan(meds, taken, now).filter((r)=>!r.at && !r.expired);
  if(!plan(meds, taken, now).length) return `${who}, टाइमटेबल में अभी कोई दवा नहीं है। Almaari में दवा का समय चुनिए।`;
  if(!rows.length) return `${who}, आज की सारी दवा ले ली गई है। शाबाश!`;
  const parts = SLOTS.map((s)=>{ const n = rows.filter((r)=>r.slot===s).map((r)=>nameOf(r.m)); return n.length ? `${SLOT_HI[s]}: ${list(n)}` : ""; }).filter(Boolean);
  return `${who}, आज ये दवा अभी बाकी है। ${parts.join("। ")}।`;
}
function answerExpired(meds, who, now){
  const bad = meds.filter((m)=>expiryState(m, now)==="bad").map(nameOf);
  const soon = meds.filter((m)=>expiryState(m, now)==="soon").map(nameOf);
  let t = bad.length ? `${who}, ये दवा एक्सपायर हो गई है, इन्हें मत लीजिए: ${list(bad)}।` : `${who}, कोई दवा एक्सपायर नहीं हुई है।`;
  if(soon.length) t += ` ${list(soon)} जल्दी एक्सपायर होने वाली है।`;
  return t;
}

// ---------- ticking a dose ----------
// Returns {ok, say, ...}. Refuses: unknown medicine, an expired medicine, a time it is not
// in the timetable for, or a dose already ticked (so nobody takes it twice by mistake).
function tick(meds, taken, id, slot, who, now){
  now = now || new Date();
  const m = meds.find((x)=>x.id === id);
  if(!m) return {ok:false, reason:"not_on_shelf", say:`${who}, ये दवा Almaari में नहीं है।`};
  if(!slot || slot === "now") slot = slotNow(now);
  if(!SLOTS.includes(slot)) return {ok:false, reason:"bad_time", say:"समय समझ नहीं आया।"};
  if(expiryState(m, now) === "bad") return {ok:false, reason:"expired", say:`रुकिए ${who}! ${m.name} एक्सपायर हो गई है। इसे मत लीजिए, घर वालों को बताइए।`};
  if(!todayOk(m, now)) return {ok:false, reason:"not_today", say:`${who}, ${m.name} सिर्फ ${list(m.days.map((d)=>DAY_HI[d]))} को लेनी है, आज नहीं। मैंने टिक नहीं किया।`};
  if(!(m.when || []).includes(slot)){
    const times = (m.when || []).map((t)=>SLOT_HI[t]);
    return {ok:false, reason:"not_this_time", say: times.length ? `${m.name} टाइमटेबल में ${list(times)} की है, ${SLOT_HI[slot]} की नहीं। मैंने टिक नहीं किया।` : `${m.name} का समय टाइमटेबल में नहीं है। मैंने टिक नहीं किया।`};
  }
  const k = dayKey(now), day = taken[k] || (taken[k] = {}), key = m.id + "|" + slot;
  if(day[key]) return {ok:false, reason:"already_ticked", at:day[key], say:`${who}, ${m.name} ${SLOT_HI[slot]} की ${day[key]} बजे ही ले ली गई थी। दोबारा मत लीजिए।`};
  day[key] = clock(now);
  const oldest = dayKey(new Date(now - 30 * 864e5)); // keep 30 days (the home test runs 24 Dec to 6 Jan)
  for(const old of Object.keys(taken)) if(old < oldest) delete taken[old];
  return {ok:true, medicine:m.name, slot, at:day[key], say:`ठीक है ${who}, ${m.name} ${SLOT_HI[slot]} की दवा ले ली, लिख लिया।`};
}
// ---------- when should this medicine be taken? (said after a pack is shown) ----------
// state: due (take it now) · done (already taken now) · later (not this time) · not_today · no_time · expired
function timingFor(m, taken, who, now){
  now = now || new Date();
  const s = slotNow(now), food = foodAt(m, s) ? ", " + foodAt(m, s) : "";
  const times = (m.when || []).map((t)=>SLOT_HI[t]);
  if(expiryState(m, now) === "bad") return {state:"expired", say:""};
  if(!times.length) return {state:"no_time", say:NOT_ON_LIST};
  if(!todayOk(m, now)) return {state:"not_today", say:`ये दवा सिर्फ ${list(m.days.map((d)=>DAY_HI[d]))} को लेनी है। आज ${DAY_HI[doseDay(now).getDay()]} है, आज नहीं लेनी।`};
  if(!(m.when || []).includes(s)) return {state:"later", say:`ये दवा ${whenText(m)} लेनी है। अभी नहीं।`};
  const at = ((taken || {})[dayKey(now)] || {})[m.id + "|" + s];
  if(at) return {state:"done", slot:s, at, say:`आप ये दवा आज ${SLOT_HI[s]} ${at} बजे ले चुके हैं। दोबारा मत लीजिए।`};
  if(expiryState(m, now) === "none") return {state:"due", slot:s, check_expiry:true, say:`ये ${SLOT_HI[s]} की दवा है${food}।`}; // "take it now" only once the expiry is known; the pack line asks to check it
  return {state:"due", slot:s, say:`ये ${SLOT_HI[s]} की दवा है, अभी लेनी है${food}।`};
}
const ASK_TAKEN = "क्या आपने दवाई ले ली?";
const NOT_ON_LIST = "ये दवा आपकी दवाओं की लिस्ट में नहीं है। डॉक्टर या घर वालों से पूछे बिना मत लीजिए।";
// Dadaji's answer, said out loud. "yes", "no", or "" when it is not clear.
function heardYesNo(text){
  const t = String(text || "").toLowerCase();
  if(/नहीं|नही|nahi|nahin|\bno\b|अभी नहीं/.test(t)) return "no";
  if(/हाँ|हां|हा\b|ले ली|लेली|ले लिया|खा ली|खा लिया|haan|\bha\b|yes|ji|जी/.test(t)) return "yes";
  return "";
}

// Voice setup: what did the person just answer? Our own rules read it from the words (the AI may forget to
// save it). question = what Dawai Dost just asked, answer = what the person said. Returns only what is clear.
const SLOT_WORDS = {Morning:/सुबह|subah|morning/, Afternoon:/दोपहर|dopahar|afternoon|lunch/, Evening:/शाम|sham|evening/, Night:/रात|raat|night|dinner/};
function readAnswer(question, answer){
  const q = String(question || "").toLowerCase(), a = String(answer || "").toLowerCase(), out = {}, yn = heardYesNo(a);
  const qFood = /पहले या|pehle ya|before or after|खाने से पहले|खाने के बाद/.test(q), qDose = /गोली|goli|कितनी|kitni|tablet|चम्मच/.test(q);
  const qDays = /रोज़|रोज|roz|daily|किस दिन|kis din/.test(q), qSlots = SLOTS.filter((t)=>SLOT_WORDS[t].test(q));
  const said = SLOTS.filter((t)=>SLOT_WORDS[t].test(a));
  if(said.length){ out.times = said; if(yn === "no" && qSlots.length === 1 && !said.includes(qSlots[0])) out.not_times = qSlots; }
  if(/खाली पेट|khali pet|empty stomach/.test(a)) out.food = "Empty stomach";
  else if(/सोने से पहले|सोते समय|sone se pehle|bedtime/.test(a)) out.food = "Bedtime";
  else if(qFood || /खाने|नाश्ते|नाश्ता|khane|khana|nashte|food|meal/.test(a)){
    if(/पहले|pehle|before/.test(a)) out.food = "Before food"; else if(/बाद|baad|after/.test(a)) out.food = "After food"; }
  const day = DAY_HI.findIndex((d)=>a.includes(d.replace("वार", ""))), dayEn = DAY_EN.findIndex((d)=>a.includes(d.toLowerCase()));
  if(day >= 0 || dayEn >= 0) out.days = DAY_EN[day >= 0 ? day : dayEn];
  else if(/रोज़|रोज|roz|daily|हर दिन|every day/.test(a) && yn !== "no") out.days = "every day";
  if(/आधी|आधा|aadhi|half/.test(a)) out.dose = "Half tablet";
  else if(/चम्मच|chammach|spoon/.test(a)) out.dose = "1 spoon";
  else if(/(दो|2|do)\s*(गोली|गोलियां|goli|tablet)/.test(a)) out.dose = "2 tablets";
  else if(/(एक|1|ek)\s*(गोली|goli|tablet)/.test(a)) out.dose = "1 tablet";
  else if(qDose && /डॉक्टर|doctor/.test(a)) out.dose = "As the doctor said";
  if(yn && !Object.keys(out).length){ // a plain "haan" or "nahin": it answers the question that was asked
    if(qSlots.length === 1 && !qFood) out[yn === "yes" ? "times" : "not_times"] = qSlots;
    else if(qDays && !/किस दिन|kis din/.test(q)){ if(yn === "yes") out.days = "every day"; }
    else if(qDose && /एक|ek|1/.test(q) && yn === "yes") out.dose = "1 tablet";
  }
  return out;
}

function untick(taken, id, slot, now){ const day = taken[dayKey(now)]; if(day) delete day[id + "|" + slot]; }

// Everything the voice AI may know, as plain facts. No dose advice is in here.
function todayFacts(meds, taken, who, now){
  now = now || new Date();
  return {
    person: who, time_now: clock(now), slot_now: slotNow(now),
    timetable: plan(meds, taken, now).map((r)=>({medicine_id:r.m.id, name:r.m.name, strength:r.m.strength||"", for:r.m.use||"", slot:r.slot, taken: !!r.at, taken_at:r.at || null, expired:r.expired})),
    day_today: DAY_HI[now.getDay()],
    shelf: meds.map((m)=>({medicine_id:m.id, name:m.name, strength:m.strength||"", for:m.use||"", times:m.when||[], only_on_days: daily(m) ? "every day" : m.days.map((d)=>DAY_HI[d]), with_food: m.food||"", expiry: expiryState(m, now)})),
    say_due_now: answerDue(meds, taken, who, now),
    say_left_today: answerLeft(meds, taken, who, now),
    say_expired: answerExpired(meds, who, now),
  };
}

if(typeof module !== "undefined") module.exports = {readAnswer, NOT_ON_LIST, foodAt, whenText, SLOTS, SLOT_HI, DAY_HI, timingFor, heardYesNo, ASK_TAKEN, slotNow, dayKey, expiryState, plan, answerDue, answerLeft, answerExpired, tick, untick, todayFacts};
