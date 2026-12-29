// DAWAI DOST - today's timetable, "क्या आपने दवाई ले ली?", and talking to Dawai Dost.
// The rules are in talk.js. This file draws the screen and runs the live voice.
let taken = JSON.parse(store.dd_taken || "{}");
const keepTaken = () => { store.dd_taken = JSON.stringify(taken); if(typeof syncSoon === "function") syncSoon(); };

// ---------- the timetable ----------
// Dadaji's copy has no buttons to learn: it only shows. Tapping a medicine asks "क्या आपने दवाई ले ली?".
function ttHtml(forSetup){
  const rows = plan(meds, taken), s = slotNow();
  if(!rows.length) return `<p class="small">No medicine has a time yet. Choose times in Setup.</p>`;
  return SLOTS.map((slot)=>{
    const r = rows.filter((x)=>x.slot===slot).sort((p,q)=>(q.m.food==="Before food")-(p.m.food==="Before food")); if(!r.length) return ""; // before-food medicines first
    const past = SLOTS.indexOf(slot) < SLOTS.indexOf(s);
    return `<div class="slot ${slot===s?"now":""}"><b>${SLOT_HI[slot]} · ${slot}</b>${r.map((x)=>{
      const food = foodAt(x.m, slot) ? `<span class="small"> · ${foodAt(x.m, slot)}</span>` : "", week = (x.m.days||[]).length ? ` <span class="chip grey">${DAY_HI[x.m.days[0]]}</span>` : "";
      const state = x.expired ? `<span class="small">⛔ मत लीजिए</span>` : x.at ? `<span class="tk done">✔ ले ली · ${x.at}</span>` : `<span class="tk">${slot===s ? "⏳ अभी लेनी है" : past ? "⏳ बाकी" : "बाद में"}</span>`;
      const fix = forSetup && !x.expired ? `<button data-fix="${x.m.id}" data-slot="${slot}">${x.at ? "Remove tick" : "Tick"}</button>` : state;
      return `<div class="ttrow ${x.at?"done":""} ${x.expired?"exp":""}" ${forSetup ? "" : `data-id="${x.m.id}" data-slot="${slot}"`}><span>${esc(x.m.name)} <span class="small">${esc(x.m.strength||"")}</span>${food}${week}${x.expired?` <span class="chip bad">EXPIRED</span>`:""}${store.dd_sample === "1" ? ` <span class="chip">नमूना · sample</span>` : ""}</span>${fix}</div>`; }).join("")}</div>`;
  }).join("");
}
function drawToday(){
  const w = document.getElementById("welcome"); if(w) w.style.display = meds.length ? "none" : "block";
  const s = slotNow(), now = new Date();
  $("#todayWhen").textContent = new Date().toLocaleDateString("hi-IN", {weekday:"long", day:"numeric", month:"long"});
  $("#tt").innerHTML = ttHtml(false); drawSetTT();
  // The top card: one line Dadaji can read from far away.
  const rows = plan(meds, taken), here = rows.filter((r)=>r.slot===s && !r.expired), left = here.filter((r)=>!r.at);
  const later = rows.filter((r)=>!r.at && !r.expired && SLOTS.indexOf(r.slot) > SLOTS.indexOf(s));
  const nb = typeof nextBell === "function" ? nextBell() : "";
  $("#now").className = "card nowcard " + (left.length ? "due" : here.length ? "done" : "");
  $("#now").innerHTML = (store.dd_sample === "1" ? `<div class="small"><b>📋 नमूना टाइमटेबल · Sample timetable</b> (Setup → Keep it / Start empty)</div>` : "") + `<div class="hello">🙏 नमस्ते ${esc(who)} · ${SLOT_HI[s]} ${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}</div>`
    + (left.length ? `<div class="big1">⏳ अभी ${left.length} दवा लेनी है</div><div class="small">${esc(left.map((r)=>r.m.name).join(", "))}</div>`
      : here.length ? `<div class="big1">✔ ${SLOT_HI[s]} की सब दवा ले ली</div>` : `<div class="big1">अभी कोई दवा नहीं</div>`)
    + `<div class="small">${later.length ? "बाद में: " + later.length + " दवा" : ""}${nb ? " · 🔔 " + nb : ""}</div>`;
}
function drawSetTT(){ if($("#setTT")) $("#setTT").innerHTML = ttHtml(true); }
$("#tt").onclick = (e) => {
  const row = e.target.closest(".ttrow[data-id]"); if(!row) return; unlock();
  const m = meds.find((x)=>x.id===row.dataset.id); if(!m) return;
  const slot = row.dataset.slot, at = ((taken[dayKey()]||{})[m.id+"|"+slot]);
  const box = $("#answer"); box.style.display = "block";
  if(at){ const t = `${who}, ${m.name} ${SLOT_HI[slot]} की ${at} बजे ले ली गई थी।`; box.textContent = t; return say(t); }
  box.innerHTML = `<b>${esc(m.name)}</b> · ${SLOT_HI[slot]}<div></div>`;
  askTaken(m, slot, box.lastElementChild, true);
};
$("#setup").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-fix]"); if(!b) return;
  const id = b.dataset.fix, slot = b.dataset.slot;
  if((taken[dayKey()]||{})[id+"|"+slot]){ untick(taken, id, slot); keepTaken(); drawToday(); return toast("Tick removed"); }
  const r = tick(meds, taken, id, slot, who); keepTaken(); drawToday(); toast(r.ok ? "Ticked" : r.say);
});
// Offline buttons: same rules, no internet, the phone's own voice if nothing is saved.
$("#askDue").onclick = () => { unlock(); const t = answerDue(meds, taken, who); show(t); say(t); };
$("#askLeft").onclick = () => { unlock(); const t = answerLeft(meds, taken, who); show(t); say(t); };
$("#askExp").onclick = () => { unlock(); const t = answerExpired(meds, who); show(t); say(t); };
function show(t){ $("#answer").textContent = t; $("#answer").style.display = "block"; }

// ---------- live voice: Gemini Live first, OpenAI GPT-Live if Gemini will not start ----------
let live = null;
function liveLog(who_, text){
  const box = chatBox(); box.style.display = "block";
  let last = box.lastElementChild;
  if(!last || last.dataset.who !== who_){ last = document.createElement("div"); last.dataset.who = who_; last.className = "line " + who_; box.appendChild(last); }
  last.textContent += text; box.scrollTop = box.scrollHeight;
}
function liveNote(text){ const d = document.createElement("div"); d.className = "line note"; d.textContent = text; const box = chatBox(); box.style.display = "block"; box.appendChild(d); box.scrollTop = box.scrollHeight; }
const CHAT = {talk:"#chat", liveCam:"#camChat", setupVoice:"#setupChat"};
const chatBox = () => $(CHAT[typeof liveBtn !== "undefined" ? liveBtn : "talk"] || "#chat");

// The voice AI asks; our rules answer. Nothing else can change the timetable.
async function runTool(name, args){
  args = args || {};
  if(name === "medicine_in_view") return await seeMedicine(args);
  if(name === "get_today_status") return todayFacts(meds, taken, who);
  if(SETUP_TOOLS[name]) return await SETUP_TOOLS[name](args);
  if(name === "mark_dose_taken"){ const r = tick(meds, taken, args.medicine_id, args.slot, who); keepTaken(); drawToday(); liveNote((r.ok ? "✔ " : "✋ ") + r.say);
    if(r.ok && $("#askBox")) $("#askBox").innerHTML = `<div class="ask ok"><b>✔ ले ली · ${esc(r.at)}</b></div>`; return r; }
  return {ok:false, reason:"unknown_tool"};
}
// Camera mode: the AI read a pack. Our match rules decide which medicine it is, and our sentence is said.
let lastSeen = {id:"", at:0};
async function seeMedicine(a){
  let r; try{ r = await api({provider:"match", name:a.name, strength:a.strength, salt:a.salt, shelf:shelfForRules()}); }catch(e){ return {status:"error", say:unsure()}; }
  const read = `<div class="small">🎥 Live camera · the AI read: <b>${esc(a.name)}</b> ${esc(a.strength||"")}${a.salt ? " · inside: " + esc(a.salt) : ""} · our rules checked it</div>`;
  const warn = insideWarning({...r, guessName:a.name, guessStrength:a.strength}, read);
  if(warn) return {status:r.status, say:warn.join(" "), next: r.status === "turn" && !warn.join(" ").includes("पढ़ नहीं पाया") ? "Say the sentence, then wait for the other side of the pack and call medicine_in_view again with the composition." : "Say the warning word for word. Never tell the person to take it."};
  const m = (r.status === "match" || r.status === "turn") && meds.find((x)=>x.id === r.id);
  if(m){
    const t = showMed(m, true); $("#result").firstChild.insertAdjacentHTML("beforeend", read + (r.status === "turn" && m.insideAt ? insideNote(m) : ""));
    const repeat = lastSeen.id === m.id && Date.now() - lastSeen.at < 8000; lastSeen = {id:m.id, at:Date.now()};
    const due = t.timing.state === "due";
    return {status:"match", medicine_id:m.id, name:m.name, expired:t.timing.state === "expired", timing:t.timing.state, slot:t.timing.slot || "", same_as_before:repeat,
      say: t.parts.join(" "), ask_taken: due ? ASK_TAKEN : "",
      next: due ? "Say the sentence, then ask ask_taken. If the person says yes (haan, le li), call mark_dose_taken with this medicine_id and slot now." : "Say the sentence only. Do not ask if it was taken."};
  }
  if(r.status === "none"){
    const g = {name:String(a.name||"").slice(0,40), strength:String(a.strength||"").slice(0,30), salt:String(a.salt||"").slice(0,400), use: r.use || "", inside: r.inside || []}; // use from OUR table only
    const parts = showUnknown(g, read); rememberUnknown(g, null);
    return {status:"not_on_list", name:g.name, say:parts.join(" "), next: g.inside.length ? "Say the say sentence word for word. Do not ask if it was taken." : "Say the sentence word for word, then wait for the other side of the pack and call medicine_in_view again with the small print. Ask only once."};
  }
  if(r.status === "unsure" && r.near){
    const g = {name:String(a.name||"").slice(0,40), strength:String(a.strength||"").slice(0,30), salt:String(a.salt||"").slice(0,400)};
    return {status:"unsure", say:showNear(r, g, read, null).join(" "), next:"Say the say sentence word for word. Never tell the person to take it."};
  }
  $("#result").innerHTML = `<div class="card result"><span class="chip soon">NOT SURE</span><div class="say">${esc(unsure())}</div>${read}</div>`;
  return {status:"unsure", say:unsure()};
}
const shelfList = () => meds.map((m)=>({id:m.id, name:m.name}));
async function api(body){ const r = await fetch("/api/live", {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body), signal: timeLimit(20000)}); const d = await r.json().catch(()=>({})); if(!r.ok) throw new Error(d.error || ("server " + r.status)); return d; }

const BTN = {talk:"🎙️ Baat karo", liveCam:"🎥 Live dikhao", setupVoice:"🎙️ Bol kar setup karo"};
let liveBtn = "talk";
// mode: "talk" (Dadaji talks), "cam" (Dadaji shows packs), "setup" (the grandson sets up by talking).
async function startLive(mode){
  if(mode === true) mode = "cam"; if(!mode || mode === false) mode = "talk";
  if(live) return stopLive();
  unlock();
  liveBtn = mode === "cam" ? "liveCam" : mode === "setup" ? "setupVoice" : "talk";
  let video = null;
  if(mode === "cam"){ video = $("#v1"); if(!(stream && video.videoWidth)) return toast("The camera is not on. Allow the camera first."); }
  if(mode === "setup"){ $("#c3").style.display = "block"; if(await startCam($("#v3"))) video = $("#v3"); }
  if(mode === "cam") $("#result").innerHTML = `<div class="card hint"><b>🎥 Live camera is on</b><br>Hold one medicine at a time in the dashed frame. Dawai Dost will name it.</div>`;
  const btn = $("#" + liveBtn); btn.disabled = true; btn.innerHTML = `<span class="spin"></span> Jud raha hoon…`;
  chatBox().innerHTML = ""; if(mode === "setup"){ draft = null; drawDraft(""); }
  const problems = [];
  let mic;
  try{ mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true, channelCount:1}}); }
  catch(e){ stopLive(); return liveNote("🎤 The microphone is not allowed. Use the buttons instead."); }
  for(const start of mode === "talk" ? [startGemini, startOpenAI] : [startGemini]){ // only Gemini can see and set up
    try{ await start(mic, video, mode); break; }
    catch(e){ problems.push(e.message || String(e)); if(live){ live.close(true); live = null; } }
  }
  if(!live){ mic.getTracks().forEach((t)=>t.stop()); stopLive(); console.warn("live voice", problems);
    if(mode === "cam"){ $("#result").innerHTML = `<div class="card"><span class="chip grey">LIVE OFF</span><p>📴 Live camera could not start (${esc(problems.join(" · ").slice(0,140) || "no internet")}). Press the yellow button: it reads one photo, and "Scan me" stickers work with no internet.</p></div>`; return; }
    return liveNote("📴 Live voice could not start (" + (problems.join(" · ").slice(0,160) || "no internet") + ")." + (mode === "setup" ? " Tap a medicine below to set it up by hand." : " Use the buttons: they work without internet.")); }
  live.mic = mic; live.screen = mode === "setup" ? "setup" : "scan";
  btn.disabled = false; btn.textContent = "⏹️ Band karo"; btn.classList.add("on");
  liveNote(mode === "cam" ? `🎥 (${live.name}) दवा कैमरे में दिखाइए। आप पूछ भी सकते हैं: "ये कौन सी दवा है?"`
    : mode === "setup" ? `🎙️ (${live.name}) बोलिए, जैसे: "Telma 40 सुबह नाश्ते के बाद, रोज़ एक गोली"। या दवा कैमरे में दिखाइए।`
    : `🎙️ (${live.name}) बोलिए… जैसे: "मैंने BP की गोली ले ली" या "अभी कौन सी दवा लेनी है?"`);
  const limit = mode === "setup" ? 600000 : 180000;
  live.timer = setTimeout(()=>{ liveNote("⏱️ Time over. Press the button to talk again."); stopLive(); }, limit); // keeps the cost small
}
function stopLive(){
  if(live){ clearTimeout(live.timer); try{ live.close(); }catch(e){} if(live.mic) live.mic.getTracks().forEach((t)=>t.stop()); live = null; }
  for(const id of Object.keys(BTN)){ const b = $("#" + id); if(b){ b.disabled = false; b.textContent = BTN[id]; b.classList.remove("on"); } }
  if($("#c3") && $("#c3").style.display !== "none"){ $("#c3").style.display = "none"; if(screen === "setup") stopCam(); }
}
$("#talk").onclick = () => startLive("talk");
$("#liveCam").onclick = () => startLive("cam");
$("#setupVoice").onclick = () => startLive("setup");

// ---------- setting up by voice: the AI asks, these tools change the timetable ----------
// The card under the button shows the medicine being set up. Every answer is written into it at once:
// green = yes, struck out = no, dashed "?" = not asked yet. What you said is shown under it.
let draft = null, heardNow = "";
function startDraft(m){ const has = (m.when||[]).length > 0; draft = {id:m.id, no:[], food:has, days:has, dose:has, done:false}; heardNow = ""; drawDraft(""); }
function drawDraft(fresh){
  const box = $("#setupNow"); if(!box) return;
  const m = draft && meds.find((x)=>x.id === draft.id); if(!m){ box.innerHTML = ""; return; }
  const pill = (cls, txt, part) => `<span class="pill ${cls}${fresh === part ? " fresh" : ""}">${txt}</span>`;
  const all = (m.when||[]).length && draft.food && draft.days && draft.dose; // finished: a time not asked is simply "no"
  const times = SLOTS.map((t)=> (m.when||[]).includes(t) ? pill("yes", "✔ " + SLOT_HI[t], "times") : draft.no.includes(t) || all ? pill("no", "✖ " + SLOT_HI[t], "times") : pill("", SLOT_HI[t] + " ?", "")).join("");
  const food = draft.food ? pill("val", FOOD_BTN[m.food || ""], "food") : pill("", "खाने से पहले / बाद ?", "");
  const days = draft.days ? pill("val", (m.days||[]).length ? "सिर्फ " + DAY_HI[m.days[0]] : "रोज़", "days") : pill("", "रोज़ ?", "");
  const dose = draft.dose ? pill("val", DOSE_BTN[m.dose || ""], "dose") : pill("", "कितनी ?", "");
  box.innerHTML = `<div class="draft ${all ? "done" : ""}"><div class="dname">💊 ${esc(m.name)} <span class="small">${esc(m.strength||"")}</span></div>
    <div class="drow"><span class="dlab">कब · when</span>${times}</div>
    <div class="drow"><span class="dlab">खाना · food</span>${food}</div>
    <div class="drow"><span class="dlab">दिन · days</span>${days}</div>
    <div class="drow"><span class="dlab">कितनी · dose</span>${dose}</div>
    ${heardNow ? `<div class="dsaid">🗣️ आपने कहा: “${esc(heardNow.trim().slice(-120))}”</div>` : ""}
    ${all ? `<div class="dok">✔ लिख लिया · saved in the timetable</div>` : ""}</div>`;
}
function heardYou(text){ if(!draft) return; heardNow += text; drawDraft(""); }
// Our own rules read each answer from the words (talk.js readAnswer) and write it on the card at once,
// so nothing is lost if the voice AI forgets to save it. heard = {q: what Dawai Dost asked, a: what was said}.
let heard = null;
async function applyHeard(){
  if(!heard || !heard.a.trim() || !draft) return;
  const got = readAnswer(heard.q, heard.a); heard = null;
  if(!Object.keys(got).length) return;
  await SETUP_TOOLS.set_schedule({medicine_id:draft.id, ...got, times:(got.times||[]).join(","), not_times:(got.not_times||[]).join(",")});
}
const BELL_SLOTS = {morning:"Morning", afternoon:"Afternoon", evening:"Evening", night:"Night"};
const SETUP_TOOLS = {
  list_medicines: async () => ({medicines: meds.map((m)=>({medicine_id:m.id, name:m.name, strength:m.strength||"", for:m.use||"", in_timetable:(m.when||[]).length > 0, plan: whenText(m) || "not in the timetable", dose:m.dose||""}))}),
  add_medicine: async (a) => {
    const name = String(a.name||"").trim().slice(0,40), strength = String(a.strength||"").trim().slice(0,30);
    if(!name) return {ok:false, say:"दवा का नाम फिर से बताइए।"};
    let r = {status:"none"}; try{ r = await api({provider:"match", name, strength, shelf:meds.map((m)=>({id:m.id, name:m.name, strength:m.strength||""}))}); }catch(e){} // by name only: no pack in the hand
    let m = (r.status === "match" || (r.status === "unsure" && r.near)) && meds.find((x)=>x.id === r.id); // spoken names: one letter may be heard wrong
    const isNew = !m;
    if(!m){ m = {id:"u"+Date.now(), name, strength, use:"", when:[], food:"", dose:"", days:[], expM:0, expY:0}; meds.unshift(m); keep(); }
    startDraft(m); await applyHeard(); refreshAll(); liveNote((isNew ? "➕ " : "✔ ") + m.name + (m.strength ? " " + m.strength : ""));
    const has = (m.when||[]).length > 0;
    return {ok:true, medicine_id:m.id, name:m.name, strength:m.strength||"", new_medicine:isNew, plan_now: has ? planLine(m) : "not in the timetable yet",
      next: has ? "It already has a plan. Say the plan_now and ask: कुछ बदलना है?" : "Ask the first missing thing (times)."};
  },
  // Called after EVERY answer, with only what was just said. Each answer is written at once and shows on the card.
  set_schedule: async (a) => {
    const m = meds.find((x)=>x.id === a.medicine_id); if(!m) return {ok:false, say:"ये दवा नहीं मिली। नाम फिर से बताइए।"};
    if(!draft || draft.id !== m.id) startDraft(m);
    const slots = (v) => String(v||"").split(/[,\s]+/).map((t)=>BELL_SLOTS[t.toLowerCase()]).filter(Boolean);
    let fresh = "";
    const yes = slots(a.times), no = slots(a.not_times);
    if(yes.length){ m.when = SLOTS.filter((t)=>yes.includes(t) || ((m.when||[]).includes(t) && !no.includes(t))); fresh = "times"; }
    if(no.length){ m.when = (m.when||[]).filter((t)=>!no.includes(t)); draft.no = [...new Set([...draft.no, ...no])].filter((t)=>!m.when.includes(t)); fresh = fresh || "times"; }
    if(a.food){ m.food = ["Before food","After food","Empty stomach","Bedtime"].includes(a.food) ? a.food : ""; draft.food = true; fresh = "food"; }
    if(a.days){ const di = DAY_EN.findIndex((d)=>d.toLowerCase() === String(a.days).trim().toLowerCase()); m.days = di >= 0 ? [di] : []; draft.days = true; fresh = "days"; }
    if(a.dose){ m.dose = ["1 tablet","2 tablets","Half tablet","1 spoon"].includes(a.dose) ? a.dose : ""; draft.dose = true; fresh = "dose"; }
    keep(); refreshAll(); drawDraft(fresh);
    const missing = [!(m.when||[]).length && "times (सुबह / दोपहर / शाम / रात)", !draft.food && "food (खाने से पहले या बाद)", !draft.days && "days (रोज़ या हफ़्ते में एक दिन)", !draft.dose && "dose (कितनी गोली)"].filter(Boolean);
    if(missing.length) return {ok:true, written: planLine(m) || "nothing yet", still_missing: missing, next:"Do not repeat what is written. Ask ONLY the first still_missing thing, in one short question."};
    const say = `ठीक है। ${m.name} ${whenText(m)}${DOSE_EN[m.dose] ? ", " + DOSE_EN[m.dose] : ""}। लिख लिया।`;
    if(!draft.done){ draft.done = true; drawDraft(fresh); liveNote("✔ " + m.name + ": " + planLine(m)); }
    return {ok:true, written: planLine(m), still_missing: [], say, next:"Say the say sentence, then ask: और कोई दवा?"};
  },
  remove_from_timetable: async (a) => {
    const m = meds.find((x)=>x.id === a.medicine_id); if(!m) return {ok:false, say:"ये दवा नहीं मिली।"};
    m.when = []; keep(); refreshAll(); liveNote("✖ " + m.name + " taken out of the timetable");
    return {ok:true, say:`${m.name} टाइमटेबल से हटा दी।`};
  },
  set_bell: async (a) => {
    const slot = BELL_SLOTS[String(a.slot||"").toLowerCase()], t = String(a.time||"").match(/^(\d{1,2}):(\d{2})$/);
    if(!slot || !t || +t[1] > 23 || +t[2] > 59) return {ok:false, say:"घंटी का समय फिर से बताइए, जैसे सात बजे।"};
    bellCfg.t[slot] = t[1].padStart(2,"0") + ":" + t[2]; saveBell(bellCfg); drawBells(); refreshAll();
    liveNote("🔔 " + SLOT_HI[slot] + " " + bellCfg.t[slot]);
    return {ok:true, say:`${SLOT_HI[slot]} की घंटी ${bellCfg.t[slot]} बजे बजेगी।`};
  },
};

// ---------- 1. Gemini Live (WebSocket, 16 kHz voice in, 24 kHz voice out) ----------
const GEMINI_WS = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=";
const MIC_WORKLET = `class Mic extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor("mic",Mic);`;
function b64(bytes){ let s = ""; for(let i=0;i<bytes.length;i+=0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i+0x8000)); return btoa(s); }
function pcm16(floats){ const out = new Int16Array(floats.length); for(let i=0;i<floats.length;i++){ const v = Math.max(-1, Math.min(1, floats[i])); out[i] = v < 0 ? v*0x8000 : v*0x7fff; } return new Uint8Array(out.buffer); }

async function startGemini(mic, video, mode){
  let last = "";
  for(let attempt = 0; attempt < 3; attempt++){
    const pass = await api({provider:"gemini", who, shelf:shelfList(), camera:!!video, mode: mode === "setup" ? "setup" : "dadaji"});
    const model = pass.models[attempt]; if(!model) break;
    try{ await geminiSession(mic, pass, model, video, mode); return; }
    catch(e){ last = model + ": " + e.message; if(live){ live.close(true); live = null; } }
  }
  throw new Error("Gemini " + last);
}
// Note what one Gemini Live call used, for the Kharcha screen.
// Gemini sends usageMetadata as the call goes on: each message counts one model turn.
// If it sends none, we estimate from time: about 32 tokens a second of voice, 258 a picture.
window.__liveUsage = [];
function geminiBill(g){
  const c = g.cost; if(!c || !c.t0 || g.billed || typeof costAdd !== "function") return; g.billed = true;
  window.__liveUsage = c.usage;
  const e = {co:"google", model:c.model, job:c.job, in_text:0, in_image:0, in_audio:0, out_text:0, out_audio:0};
  const add = (list, side) => { for(const d of list || []){ const m = String(d.modality||"").toUpperCase(), t = d.tokenCount||0;
    if(side === "in") (m === "IMAGE" || m === "VIDEO") ? e.in_image += t : m === "AUDIO" ? e.in_audio += t : e.in_text += t;
    else m === "AUDIO" ? e.out_audio += t : e.out_text += t; } };
  for(const u of c.usage){
    if(u.promptTokensDetails && u.promptTokensDetails.length) add(u.promptTokensDetails, "in"); else e.in_text += u.promptTokenCount||0;
    const outs = u.responseTokensDetails || u.candidatesTokensDetails;
    if(outs && outs.length) add(outs, "out"); else e.out_text += (u.responseTokenCount||u.candidatesTokenCount||0);
    e.out_text += u.thoughtsTokenCount||0;
  }
  if(!c.usage.length){ const sec = (Date.now()-c.t0)/1000; e.in_audio = Math.round(sec*32); e.in_image = c.frames*258; e.out_audio = Math.round(c.outSec*32); e.job += " (estimate)"; }
  e.min = 0; costAdd(e);
}
function geminiSession(mic, pass, model, camera, mode){
  return new Promise((ready, fail) => {
    const ws = new WebSocket(GEMINI_WS + encodeURIComponent(pass.token));
    const out = new AudioContext({sampleRate:24000}); let playAt = 0; const playing = new Set();
    let inCtx = null, node = null, src = null, started = false, newYou = true, asked = "", saying = "";
    const g = {name:"Gemini · " + model, ws, close(quiet){ clearInterval(g.frames); geminiBill(g); try{ ws.close(); }catch(e){} try{ node && node.disconnect(); src && src.disconnect(); inCtx && inCtx.close(); out.close(); }catch(e){} }};
    g.cost = {model, job: mode === "setup" ? "live setup" : camera ? "live camera" : "live talk", usage:[], t0:0, outSec:0, frames:0};
    live = g;
    const send = (o) => { if(ws.readyState === 1) ws.send(JSON.stringify(o)); };
    const failTimer = setTimeout(()=>{ if(!started) fail(new Error("no answer in 10 s")); }, 10000);
    ws.onopen = () => send({setup:{
      model: "models/" + model,
      generationConfig: {responseModalities:["AUDIO"], speechConfig:{languageCode:"hi-IN"}},
      systemInstruction: {parts:[{text: pass.instructions}]},
      tools: [{functionDeclarations: pass.tools}],
      inputAudioTranscription: {}, outputAudioTranscription: {},
    }});
    ws.onclose = (e) => { clearTimeout(failTimer); if(!started) fail(new Error("closed " + e.code + " " + (e.reason||"").slice(0,120))); else if(live === g) { liveNote("🔌 Gemini closed the call (" + e.code + ")."); stopLive(); } };
    ws.onerror = () => {};
    ws.onmessage = async (m) => {
      let ev; try{ ev = JSON.parse(typeof m.data === "string" ? m.data : await m.data.text()); }catch(e){ return; }
      if(ev.usageMetadata) g.cost.usage.push(ev.usageMetadata);
      if(ev.setupComplete){
        started = true; clearTimeout(failTimer); g.cost.t0 = Date.now();
        inCtx = new AudioContext({sampleRate:16000});
        await inCtx.audioWorklet.addModule(URL.createObjectURL(new Blob([MIC_WORKLET], {type:"application/javascript"})));
        src = inCtx.createMediaStreamSource(mic); node = new AudioWorkletNode(inCtx, "mic");
        let buf = [], n = 0;
        node.port.onmessage = (e) => { buf.push(e.data); n += e.data.length; if(n >= 1600){ const all = new Float32Array(n); let o = 0; buf.forEach((b)=>{ all.set(b,o); o += b.length; }); buf = []; n = 0;
          send({realtimeInput:{audio:{data:b64(pcm16(all)), mimeType:"audio/pcm;rate=16000"}}}); } };
        src.connect(node);
        // Camera mode: one small picture a second (640 px, JPEG) is enough to read a pack and keeps it cheap.
        if(camera){ const v = camera, c = document.createElement("canvas"), t = document.createElement("canvas"); t.width = 32; t.height = 24;
          let seen = null, prev = null, steady = 0, lastNudge = 0;
          g.frames = setInterval(()=>{ if(!v.videoWidth) return; const k = Math.min(1, 640/Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth*k); c.height = Math.round(v.videoHeight*k);
            c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); g.cost.frames++; send({realtimeInput:{video:{data:c.toDataURL("image/jpeg", .7).split(",")[1], mimeType:"image/jpeg"}}});
            // Gemini only answers when someone speaks. So when the picture changes and then holds still
            // for a second, we tell it "[CAMERA CHANGED]" and it reads the new pack without being asked.
            const tx = t.getContext("2d"); tx.drawImage(c, 0, 0, 32, 24); const px = tx.getImageData(0, 0, 32, 24).data, sig = [];
            for(let i=0;i<px.length;i+=4) sig.push((px[i]+px[i+1]+px[i+2])/3);
            const diff = (a, b) => a ? a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0)/a.length : 255;          // average change
            const moved = (a, b) => a ? a.filter((x,i)=>Math.abs(x-b[i]) > 18).length/a.length : 1;     // share of spots that changed
            const step = diff(prev, sig); steady = step < 8 ? steady + 1 : 0; prev = sig;
            if(steady >= 1 && moved(seen, sig) > 0.06 && Date.now() - lastNudge > 4000){ seen = sig; lastNudge = Date.now(); send({realtimeInput:{text:"[CAMERA CHANGED]"}}); }
          }, 1000); }
        // Say hello first, so Dadaji knows it is listening.
        send({realtimeInput:{text: mode === "setup" ? "नमस्ते, setup शुरू करो।" : "नमस्ते, शुरू करो।"}});
        return ready();
      }
      if(ev.toolCall){
        const functionResponses = await Promise.all((ev.toolCall.functionCalls || []).map(async (fc)=>({id:fc.id, name:fc.name, response:{result: await runTool(fc.name, fc.args)}})));
        send({toolResponse:{functionResponses}}); if(mode === "setup") await applyHeard(); return;
      }
      const sc = ev.serverContent; if(!sc) return;
      if(sc.interrupted){ playing.forEach((s)=>{ try{ s.stop(); }catch(e){} }); playing.clear(); playAt = 0; }
      if(sc.inputTranscription && sc.inputTranscription.text){ if(newYou){ heardNow = ""; newYou = false; if(mode === "setup") heard = {q: asked, a: ""}; } liveLog("you", sc.inputTranscription.text);
        if(mode === "setup"){ heardYou(sc.inputTranscription.text); if(heard) heard.a += sc.inputTranscription.text; } }
      if(sc.outputTranscription && sc.outputTranscription.text){ if(mode === "setup" && heard) await applyHeard(); saying += sc.outputTranscription.text; }
      if(sc.turnComplete){ const b = chatBox(), l = b && b.lastElementChild; if(l) l.dataset.who = "-"; newYou = true; if(saying.trim()){ asked = saying.slice(-120); saying = ""; } }
      if(sc.outputTranscription && sc.outputTranscription.text) liveLog("dost", sc.outputTranscription.text);
      for(const part of (sc.modelTurn && sc.modelTurn.parts) || []){
        const d = part.inlineData; if(!d || !d.data) continue;
        const bin = atob(d.data), bytes = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
        const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1), f = new Float32Array(pcm.length); for(let i=0;i<pcm.length;i++) f[i] = pcm[i] / 32768;
        const ab = out.createBuffer(1, f.length, 24000); ab.copyToChannel(f, 0); g.cost.outSec += f.length / 24000;
        const s = out.createBufferSource(); s.buffer = ab; s.connect(out.destination);
        playAt = Math.max(playAt, out.currentTime + 0.05); s.start(playAt); playAt += ab.duration;
        playing.add(s); s.onended = () => playing.delete(s);
      }
    };
  });
}

// ---------- 2. OpenAI GPT-Live (WebRTC) ----------
async function startOpenAI(mic){
  const pc = new RTCPeerConnection();
  const speaker = new Audio(); speaker.autoplay = true;
  pc.ontrack = (e) => { speaker.srcObject = e.streams[0]; };
  mic.getTracks().forEach((t)=>pc.addTrack(t, mic));
  const dc = pc.createDataChannel("oai-events");
  const o = {name:"OpenAI", pc, dc, done:new Set(), outputs:[], itemType:"response.item.create",
    close(){ try{ dc.readyState === "open" && dc.send(JSON.stringify({type:"session.close"})); }catch(e){} pc.close(); speaker.srcObject = null; }};
  live = o;
  dc.onmessage = (m) => { let ev; try{ ev = JSON.parse(m.data); }catch(e){ return; } onEvent(ev); };
  pc.onconnectionstatechange = () => { if(["failed","closed"].includes(pc.connectionState) && live === o) stopLive(); };
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
  const data = await api({sdp:offer.sdp, who, shelf:shelfList()});
  if(!data.sdp) throw new Error("OpenAI: no answer");
  await pc.setRemoteDescription({type:"answer", sdp:data.sdp});
  o.name = "OpenAI · " + data.model;
  await new Promise((ok, no) => { if(dc.readyState === "open") return ok(); dc.onopen = ok; setTimeout(()=>no(new Error("OpenAI: no connection in 10 s")), 10000); });
  // GPT-Live is billed by the minute the call is open.
  const t0 = Date.now(), shut = o.close;
  o.close = () => { if(!o.billed && typeof costAdd === "function"){ o.billed = true; costAdd({co:"openai", model:data.model || "gpt-live", job:"live talk", min:(Date.now()-t0)/60000}); } shut(); };
}
function send(obj){ if(live && live.dc && live.dc.readyState === "open") live.dc.send(JSON.stringify(obj)); }
async function onEvent(ev){
  // Function calls from the backend arrive wrapped in "response.event" (GPT-Live delegation).
  const inner = ev.type === "response.event" && ev.event ? ev.event : ev;
  const item = inner.item;
  if(inner.type === "response.output_item.done" && item && item.type === "function_call" && !live.done.has(item.call_id)){
    live.done.add(item.call_id);
    let args = {}; try{ args = JSON.parse(item.arguments || "{}"); }catch(e){}
    const reply = {type:"function_call_output", call_id:item.call_id, output:JSON.stringify(await runTool(item.name, args))};
    live.outputs.push(reply); send({type:live.itemType, item:reply});
    clearTimeout(live.resume); live.resume = setTimeout(()=>send({type:"response.create"}), 120); // one resume after all outputs
    return;
  }
  if(ev.type === "session.input_transcript.delta") return liveLog("you", ev.delta || "");
  if(ev.type === "session.output_transcript.delta") return liveLog("dost", ev.delta || "");
  if(ev.type === "error"){
    const msg = JSON.stringify(ev.error || ev).slice(0, 200);
    // If this server version names the "add item" event differently, switch once and send again.
    if(/response\.item\.create/.test(msg) && live.itemType !== "conversation.item.create"){
      live.itemType = "conversation.item.create";
      live.outputs.forEach((o)=>send({type:live.itemType, item:o})); send({type:"response.create"});
    }
    console.warn("live error", msg);
  }
  if(ev.type === "session.closed") stopLive();
}
