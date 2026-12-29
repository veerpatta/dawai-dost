const $ = (s) => document.querySelector(s);
const TIMES = {Morning:"सुबह", Afternoon:"दोपहर", Evening:"शाम", Night:"रात"};
const FOOD = {"Before food":"खाने से पहले", "After food":"खाने के बाद", "Empty stomach":"खाली पेट", "Bedtime":"सोने से पहले"};
const DOSE_EN = {"1 tablet":"1 गोली", "2 tablets":"2 गोली", "Half tablet":"आधी गोली", "1 spoon":"1 चम्मच"};
const DOSE = {"1 tablet":"एक गोली लेनी है", "2 tablets":"दो गोली लेनी हैं", "Half tablet":"आधी गोली लेनी है", "1 spoon":"एक चम्मच लेना है"};
const MONTHS = ["जनवरी","फरवरी","मार्च","अप्रैल","मई","जून","जुलाई","अगस्त","सितंबर","अक्टूबर","नवंबर","दिसंबर"];
const IDLE = $("#result").innerHTML;
const TINT = {"Blood pressure":"#b3261e", "Sugar (diabetes)":"#6a4fb3", "Heart":"#c2185b", "Cholesterol":"#b26a00", "Thyroid":"#00796b", "Gas / acidity":"#2e7d32", "Fever and pain":"#1565c0", "Pain and swelling":"#4e6ab8", "Bones (calcium)":"#5d6d7e", "Vitamin / strength":"#ef6c00", "Allergy / cold":"#00838f", "Infection (antibiotic)":"#6d4c41"};
let cfg = {ai:false, voice:"browser", starter:[], uses:{}};
let meds = JSON.parse(store.dd_meds || "[]");
let who = store.dd_who || "दादाजी";
let photos = [], when = [], stream = null, cams = [], camAt = -1, busy = false;
const keep = () => { store.dd_meds = JSON.stringify(meds); if(typeof syncSoon === "function") syncSoon(); }; // and online, if this family saves online (family.js)
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function toast(t){ const el=$("#toast"); el.textContent=t; el.style.display="block"; clearTimeout(toast.t); toast.t=setTimeout(()=>el.style.display="none",3500); }

// ---------- sentences ----------
function expiry(m){
  if(!m.expM || !m.expY) return {state:"none", label:"Expiry not saved"};
  const last = new Date(m.expY, m.expM, 0, 23, 59, 59), days = Math.floor((last - new Date())/864e5);
  const date = String(m.expM).padStart(2,"0") + "/" + m.expY;
  if(days < 0) return {state:"bad", label:"⛔ EXPIRED ("+date+")"};
  if(days <= 30) return {state:"soon", label:"⚠️ Expires in "+days+" days ("+date+")"};
  return {state:"ok", label:"✅ Good till "+date};
}
function howToTake(m){
  const time = whenText(m);
  return DOSE[m.dose] ? `${time} ${DOSE[m.dose]}`.trim() : `${time ? time+", " : ""}डॉक्टर के बताए अनुसार लीजिए`;
}
function sentence(m){
  const e = expiry(m);
  if(m.sticker && e.state !== "bad"){ const d = m.sticker, end = e.state === "none" ? "एक्सपायरी डेट पैक पर देख लीजिए।" : e.state === "soon" ? "ध्यान दीजिए, ये दवा जल्दी एक्सपायर होने वाली है।" : `ये दवा ${MONTHS[d.m-1]} ${d.y} तक ठीक है।`;
    return `${d.w}, ये ${d.n} है। ${d.u ? "ये "+d.u+" की दवा है। " : ""}${d.h}। ${end}`; }
  if(e.state === "bad") return `रुकिए ${who}! ये ${m.name} एक्सपायर हो गई है। इसे मत लीजिए।`;
  const use = cfg.uses[m.use] || m.use, how = howToTake(m);
  const end = e.state === "none" ? "एक्सपायरी डेट पैक पर देख लीजिए।" : e.state === "soon" ? "ध्यान दीजिए, ये दवा जल्दी एक्सपायर होने वाली है।" : `ये दवा ${MONTHS[m.expM-1]} ${m.expY} तक ठीक है।`;
  return `${who}, ये ${m.name} है। ${use ? "ये "+use+" की दवा है। " : ""}${how}। ${end}`;
}
// What is said after a pack is shown, in short parts (each part's voice is kept, so it plays at once):
// its name and use, WHEN to take it (talk.js timingFor), the dose if it is due now, and the expiry.
function packTalk(m){
  const e = expiry(m), tm = timingFor(m, taken, who);
  if(m.sticker || e.state === "bad") return {parts:[sentence(m)], timing: e.state === "bad" ? {state:"expired"} : {state:"sticker"}};
  const use = cfg.uses[m.use] || m.use;
  const end = e.state === "none" ? "पहले पैक पर एक्सपायरी डेट देख लीजिए, फिर लीजिए।" : e.state === "soon" ? "ध्यान दीजिए, ये दवा जल्दी एक्सपायर होने वाली है।" : `ये दवा ${MONTHS[m.expM-1]} ${m.expY} तक ठीक है।`;
  const dose = tm.state === "due" && DOSE[m.dose] ? DOSE[m.dose] + "।" : "";
  return {parts:[`${who}, ये ${m.name} है।${use ? " ये "+use+" की दवा है।" : ""}`, tm.say, dose, end].filter(Boolean), timing:tm};
}
// For anyone who does not read Hindi (judges too): the same message in plain English, small, under the Hindi.
const SLOT_EN = {Morning:"morning", Afternoon:"afternoon", Evening:"evening", Night:"night"};
const MEAL_EN = {Morning:"breakfast", Afternoon:"lunch", Evening:"evening snack", Night:"dinner"};
function foodEn(m, s){ return m.food === "Before food" ? "before " + MEAL_EN[s] : m.food === "After food" ? "after " + MEAL_EN[s] : m.food === "Empty stomach" ? "on an empty stomach" : m.food === "Bedtime" ? "at bedtime" : ""; }
function enTalk(m, tm){
  const head = `In English: "This is ${m.name}${m.use ? ", for " + m.use.toLowerCase() : ""}.`;
  const st = tm && tm.state, s = slotNow();
  const plans = (m.when||[]).map((t)=>[SLOT_EN[t], foodEn(m, t)].filter(Boolean).join(" ")).join(" and ");
  const days = (m.days||[]).length ? "only on " + m.days.map((d)=>DAY_EN[d]).join(", ") : "";
  const tail = st === "due" && tm.check_expiry ? ` It is the ${SLOT_EN[s]} medicine${foodEn(m, s) ? ", " + foodEn(m, s) : ""}. No expiry date is saved: check the date on the pack first."` : st === "due" ? ` Take it now, ${foodEn(m, s) || "as the doctor said"}."` : st === "later" ? ` Not now: take it ${days ? days + ", " : ""}${plans}."`
    : st === "not_today" ? ` Take it ${days}. Today is ${DAY_EN[new Date(Date.now() - (new Date().getHours() < 5 ? 864e5 : 0)).getDay()]}, so not today."` : st === "done" ? ` You already took it today. Do not take it again."`
    : st === "expired" ? ` It has EXPIRED. Do not take it."` : st === "no_time" ? ` It is NOT on your list. Do not take it without asking the doctor or family."` : `"`;
  return head + tail;
}
const notAdded = () => `${who}, ये दवा अभी जोड़ी नहीं गई है। पहले इस दवा को जोड़िए।`;
// A medicine that is NOT on Dadaji's list: still say its name and what it is for (the use comes only
// from our fixed list, worked out from the composition printed on the pack), then say clearly it is not his.
// Stop comes first, then the name, then the use. The use is from OUR ingredient table (lib/inside.js) only, never the AI's guess.
function unknownTalk(g){
  const use = cfg.uses[g.use] || "";
  if(!(g.inside||[]).length) return [`रुकिए ${who}। ये आपकी लिस्ट में नहीं है।`, `ये ${g.name} है। पैक पलटकर छोटे अक्षर दिखाइए, तो बताऊँ ये किस चीज़ की दवा है।`, "अपने आप मत लीजिए।"];
  return [`रुकिए ${who}। ये आपकी लिस्ट में नहीं है।`, use ? `ये ${g.name} है, ${use} की दवा।` : `ये ${g.name} है। ये किस चीज़ की दवा है, मुझे पक्का नहीं पता।`, "अपने आप मत लीजिए, घर वालों या डॉक्टर से पूछिए।"];
}
const shelfForRules = () => meds.map((m)=>({id:m.id, name:m.name, strength:m.strength||"", salt:m.salt||"", listed:(m.when||[]).length > 0}));
// The medicine INSIDE was checked: three warnings. Returns the sentence parts, or null when it is a plain match.
// A good inside check is remembered 10 days: a half-used strip often has its small print cut off.
const CHECK_DAYS = 10;
const insideOkRecently = (m) => m.insideAt && Date.now() - m.insideAt < CHECK_DAYS * 864e5;
const insideNote = (m) => `<div class="small">🔍 Inside checked on ${new Date(m.insideAt).toLocaleDateString("en-IN", {day:"numeric", month:"short"})}</div>`;
// Ask to turn the pack only ONCE. If the small print is still unreadable after that, stop asking: ask the family.
let lastTurn = {id:"", at:0};
function turnedOnce(id){ const again = lastTurn.id === id && Date.now() - lastTurn.at < 3 * 60000; if(!again) lastTurn = {id, at:Date.now()}; return again; }
function insideWarning(r, note){
  const m = meds.find((x)=>x.id === r.id); if(!m) return null;
  if(r.status === "match" && r.inside_checked){ m.insideAt = Date.now(); keep(); }
  if(r.status === "turn" && insideOkRecently(m)) return null; // checked in the last 10 days: counts as a match
  const inside = (r.inside||[]).join(" + ");
  const packName = r.guessName || "", packFull = /\d/.test(packName) ? packName : (packName + " " + (r.guessStrength||"")).trim();
  const w = r.status === "same_inside" ? {chip:"SAME MEDICINE INSIDE", parts: [`रुकिए ${who}।`, r.difference === "name" ? `ये आपकी ${m.name} जैसी ही दवा है, बस नाम अलग है।` : r.difference === "number" ? `इसमें वही दवा है जो आपकी ${m.name} में है, पर नंबर अलग है।` : `इसमें वही दवा है जो आपकी ${m.name} में है: ${(r.shared||[]).join(", ")}।`, "दोनों साथ मत लीजिए। पहले घर वालों से पूछिए।"],
      en: `"This has the same medicine inside as your ${m.name} (${(r.shared||[]).join(", ")}). Do not take both. Ask the family first."`}
    : r.status === "other_number" ? {chip:"OTHER STRENGTH", parts: [`रुकिए ${who}।`, `नाम ${r.near ? "मिलता-जुलता" : "वही"} है, पर नंबर अलग है। लिस्ट में ${m.name}${/\d/.test(m.name) ? "" : " " + (m.strength||"")} है, और ये ${packFull} है।`, "इसे मत लीजिए। पहले घर वालों से पूछिए।"],
      en: `"${r.near ? "Almost the same name" : "Same name"}, other strength: the list has ${m.name}${/\d/.test(m.name) ? "" : " " + (m.strength||"")}, this is ${packFull}. Do not take it. Ask the family first."`}
    : r.status === "wrong_inside" ? {chip:"DIFFERENT MEDICINE INSIDE", parts: [`रुकिए ${who}।`, "नाम वही है, पर अंदर की दवा अलग है।", "इसे मत लीजिए। घर वालों को दिखाइए।"],
      en: `"Same name as your ${m.name}, but a different medicine inside (${inside || "?"} instead of ${(r.list_inside||[]).join(" + ")}). Do not take it."`}
    : r.status === "turn" && turnedOnce(r.id) ? {chip:"COULD NOT READ INSIDE", parts: [`${who}, नाम मिल रहा है, पर अंदर की दवा पढ़ नहीं पाया।`, "घर वालों से पूछिए।"],
      en: `"The name matches your ${m.name}, but I could not read the medicine inside. Ask the family."`}
    : r.status === "turn" ? {chip:"TURN THE PACK", soft:true, parts: [`${who}, पैक पलटकर दिखाइए।`, "पीछे छोटे अक्षरों में अंदर की दवा का नाम लिखा होता है, वो पढ़ना है।"],
      en: `"Looks like your ${m.name}. Turn the pack: I must read the medicine name printed in small letters before I can say anything."`}
    : null;
  if(!w) return null;
  $("#result").innerHTML = `<div class="card result"><span class="chip ${w.soft ? "soon" : "bad"}">${w.chip}</span><h3>${esc(r.guessName||"")}</h3>${inside ? `<div class="unk"><span class="small">Inside (read from the pack): <b>${esc(inside)}</b></span></div>` : ""}<div class="say">${esc(w.parts.join(" "))}</div><div class="en">In English: ${esc(w.en)}</div>${note||""}</div>`;
  return w.parts;
}
// A pack that is not on the list: Dadaji cannot add it. It waits in Setup for the grandson.
let lastUnknown = null;
function rememberUnknown(g, photo){ lastUnknown = {g, photo}; drawLastSeen(); }
function drawLastSeen(){
  const box = $("#lastSeen"); if(!box) return;
  if(!lastUnknown){ box.innerHTML = ""; return; }
  const g = lastUnknown.g, near = g.near && meds.find((x)=>x.id === g.near);
  box.innerHTML = `<div class="card"><b>Last pack shown, not on the list:</b> ${esc(g.name)} ${esc(g.strength||"")}${g.salt ? ` <span class="small">(${esc(g.salt)})</span>` : ""}
    ${near ? `<br>The list has <b>${esc(near.name)}</b>: one letter is different. Look at the real pack.<br><button class="main" id="fixName" style="margin-top:8px">✔ Same medicine: correct the name in the list</button>` : ""}
    <br><button class="main" id="addLast" style="margin-top:8px">➕ ${near ? "Another medicine: add it" : `Add it to ${esc(who)}'s medicines`}</button></div>`;
  if(near) $("#fixName").onclick = () => { near.name = g.name; near.salt = near.salt || g.salt || ""; near.use = near.use || g.use || ""; keep(); lastUnknown = null; drawLastSeen(); refreshAll(); toast("✔ " + near.name); };
  $("#addLast").onclick = () => { openAdd(); if(lastUnknown.photo){ photos=[lastUnknown.photo]; drawThumbs(); } fill(g); lastUnknown = null; drawLastSeen(); };
}
const USE_EN = (u) => ({"Sugar (diabetes)":"sugar (diabetes)", "Gas / acidity":"gas and acidity", "Fever and pain":"fever and pain", "Bones (calcium)":"bones (calcium)", "Vitamin / strength":"vitamins", "Allergy / cold":"allergy and cold", "Infection (antibiotic)":"infection (antibiotic)", "Vomiting":"vomiting", "Itching":"itching", "Breathing":"breathing", "Sleep / worry":"sleep and worry", "Urine / prostate":"urine and prostate"})[u] || String(u||"").toLowerCase();
function showUnknown(g, note){
  const parts = unknownTalk(g);
  const en = !(g.inside||[]).length ? `In English: "Stop. It is NOT on your list. This is ${g.name}. Turn the pack and show the small letters, then I can say what it is for. Do not take it by yourself."`
    : `In English: "Stop. It is NOT on your list. This is ${g.name}${g.use ? ", a medicine for " + USE_EN(g.use) : ", and I don't know for sure what it is for"}. Do not take it by yourself: ask the family or the doctor."`;
  $("#result").innerHTML = `<div class="card result"><span class="chip bad">NOT ON YOUR LIST</span><h3>${esc(g.name)} <span class="small">${esc(g.strength||"")}</span></h3>
    ${g.use || g.salt ? `<div class="unk">${g.use ? `💡 <b>${esc(cfg.uses[g.use] || g.use)}</b> · ${esc(g.use)}` : ""}${g.salt ? `<br><span class="small">Printed on the pack: ${esc(g.salt)}</span>` : ""}</div>` : ""}
    <div class="say">${esc(parts.join(" "))}</div><div class="en">${esc(en)}</div>${note || ""}
    <div class="small">To add it, the family uses ⚙️ Setup.</div></div>`;
  return parts;
}
const unsure = () => `मुझे पक्का नहीं है। दवा का नाम और नंबर कैमरे के पास लाकर फिर दिखाइए।`;
// One letter is different from a name on the list, and nothing is saved inside to check it with: only the family can decide.
function showNear(r, g, note, photo){
  const m = meds.find((x)=>x.id === r.id), parts = [`रुकिए ${who}। मुझे पक्का नहीं है।`, `लिस्ट में ${m ? m.name : ""} है, पर इस पर ${g.name} लिखा है।`, "पहले घर वालों को दिखाइए।"];
  $("#result").innerHTML = `<div class="card result"><span class="chip soon">ONE LETTER IS DIFFERENT</span><h3>${esc(g.name)} <span class="small">${esc(g.strength||"")}</span></h3><div class="say">${esc(parts.join(" "))}</div>
    <div class="en">In English: "Stop. I am not sure. The list says ${esc(m ? m.name : "")}, but this says ${esc(g.name)}. Show it to the family first."</div>${note||""}<div class="small">The family can correct the name in ⚙️ Setup.</div></div>`;
  rememberUnknown({...g, use: r.use || "", inside: r.inside || [], near: r.id}, photo);
  return parts;
}

// ---------- voice ----------
// Every sentence is fetched once and then kept on this device, so it plays at once next time.
const player = new Audio(); let unlocked = false, db = null;
function unlock(){ if(unlocked) return; unlocked = true; player.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA="; player.play().catch(()=>{}); }
function openDb(){ return new Promise((done)=>{ try{ const r = indexedDB.open("dawai",1); r.onupgradeneeded=()=>r.result.createObjectStore("voice"); r.onsuccess=()=>{db=r.result;done();}; r.onerror=()=>done(); }catch(e){ done(); } }); }
function dbGet(k){ return new Promise((done)=>{ if(!db) return done(null); const r=db.transaction("voice").objectStore("voice").get(k); r.onsuccess=()=>done(r.result||null); r.onerror=()=>done(null); }); }
function dbPut(k,v){ if(db) try{ db.transaction("voice","readwrite").objectStore("voice").put(v,k); }catch(e){} }
async function voiceFor(text){
  if(cfg.voice === "browser") return null;
  const key = cfg.voice + "|" + text;
  let blob = await dbGet(key);
  if(blob) return blob;
  try{
    const r = await fetch("/api/speak?v=" + cfg.voice + "&t=" + encodeURIComponent(text), {signal: timeLimit(15000)});
    if(r.ok && (r.headers.get("content-type")||"").startsWith("audio")){ blob = await r.blob(); dbPut(key, blob); return blob; }
  }catch(e){}
  return null;
}
function phoneVoiceWait(text){ return new Promise((done)=>{ try{ speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang="hi-IN"; u.rate=.9; u.onend = u.onerror = () => done(); speechSynthesis.speak(u); setTimeout(done, 400 + text.length * 120); }catch(e){ done(); } }); }
let sayId = 0, talkId = 0;
// A small line at the bottom says when the voice is still coming and when it is speaking,
// so a quiet moment never looks like a broken app.
function voiceState(s){
  const el = $("#voice"); if(!el) return;
  clearTimeout(voiceState.t);
  if(!s){ voiceState.t = setTimeout(()=>{ el.className = "voice"; }, 300); return; } // a short gap between two sentences does not blink
  el.innerHTML = s === "loading" ? `<span class="spin"></span> आवाज़ आ रही है… <small>getting the voice</small>` : `🔊 बोल रहा हूँ… <small>speaking</small>`;
  el.className = "voice on";
}
// Plays one sentence. The promise ends when the voice has finished (or after a safe wait).
const say = (text) => { talkId++; return play(text); };
async function play(text, got){   // got: the voice already fetched (null = it could not be, so use this device's voice)
  const id = ++sayId, slow = setTimeout(()=>{ if(id === sayId) voiceState("loading"); }, 200);
  const blob = got !== undefined ? got : await voiceFor(text); clearTimeout(slow);
  if(id !== sayId) return;                    // something newer is being said
  voiceState("playing");
  const quiet = () => { if(id === sayId) voiceState(""); };
  if(!blob) return phoneVoiceWait(text).then(quiet);
  player.src = URL.createObjectURL(blob);
  return new Promise((done)=>{ const t = setTimeout(done, 20000); player.onended = player.onerror = () => { clearTimeout(t); done(); };
    player.play().catch(()=>{ clearTimeout(t); phoneVoiceWait(text).then(done); }); }).then(quiet);
}
// Several parts one after the other. All voices are fetched at once first, so there is no gap.
async function sayAll(parts){
  const id = ++talkId, slow = setTimeout(()=>{ if(id === talkId) voiceState("loading"); }, 200);
  const blobs = await Promise.all(parts.map(voiceFor)); clearTimeout(slow);
  for(let i = 0; i < parts.length; i++){ if(id !== talkId) return; await play(parts[i], blobs[i]); } // never fetch twice: a hanging line waits once
}
async function warm(label){
  let ready = 0;
  for(const m of [...meds]){
    await Promise.all([sentence(m), ...packTalk(m).parts].map(voiceFor)); ready++;
    if(label) label.textContent = "Preparing voices: " + ready + " of " + meds.length;
  }
  if(label) label.textContent = "All " + ready + " voices are ready. They will now play at once.";
}

// ---------- camera ----------
function stopCam(){ if(stream){ stream.getTracks().forEach((t)=>t.stop()); stream=null; } }
// Why the camera did not start, in words the family can act on (laptops: blocked in the browser, or busy in another app).
function camTrouble(e){
  const n = e && e.name;
  if(!window.isSecureContext || !navigator.mediaDevices) return "This browser cannot use the camera here. Open the app in Chrome or Edge.";
  if(n === "NotAllowedError" || n === "SecurityError") return "The camera is blocked for this website. Click the 🔒 lock (or camera icon) next to the web address → Camera → Allow, then press Try again.";
  if(n === "NotReadableError" || n === "AbortError" || n === "TrackStartError") return "The camera is busy. Close other apps or tabs that use it (Zoom, Meet, Teams, Camera app), then press Try again.";
  if(n === "NotFoundError" || n === "OverconstrainedError" || n === "DevicesNotFoundError") return "No camera was found. Plug in a webcam (or turn on the laptop's camera switch), then press Try again.";
  return "The camera did not start. Press Try again.";
}
function camNote(video, text){
  const box = video.parentElement; let n = box.querySelector(".camnote");
  if(!text){ if(n) n.remove(); return; }
  if(!n){ n = document.createElement("div"); n.className = "camnote"; box.appendChild(n); }
  n.innerHTML = `<p>📷 ${text}</p><button type="button">🔄 Try again</button>`;
  n.querySelector("button").onclick = () => startCam(video);
}
async function openCamera(which){
  try{ return await navigator.mediaDevices.getUserMedia({video:{...which, width:{ideal:1280}}, audio:false}); }
  catch(e){ if(e.name === "NotAllowedError" || e.name === "SecurityError") throw e; // a laptop may refuse the asked camera: take any camera
    return await navigator.mediaDevices.getUserMedia({video:true, audio:false}); }
}
async function startCam(video){
  stopCam();
  const which = camAt >= 0 && cams[camAt] ? {deviceId:{exact:cams[camAt].deviceId}} : {facingMode:"environment"};
  video.parentElement.style.display = "";
  camNote(video, ""); video.parentElement.classList.add("starting");
  try{
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("none");
    stream = await openCamera(which);
    video.srcObject = stream; await video.play(); camNote(video, ""); video.parentElement.classList.remove("starting");
    if(!cams.length) cams = (await navigator.mediaDevices.enumerateDevices()).filter((d)=>d.kind==="videoinput");
    if(camAt < 0){ const now = stream.getVideoTracks()[0].getSettings().deviceId; camAt = Math.max(0, cams.findIndex((d)=>d.deviceId===now)); }
    document.querySelectorAll(".flip").forEach((b)=>b.style.display = cams.length > 1 ? "block" : "none");
    return true;
  }catch(e){ video.parentElement.classList.remove("starting"); camNote(video, camTrouble(e)); return false; }
}
document.querySelectorAll(".flip").forEach((b)=>b.onclick = () => { if(cams.length > 1){ camAt = (camAt + 1) % cams.length; startCam($("#" + b.dataset.v)); } });
function shrink(source, w, h, max){ const s=Math.min(1,max/Math.max(w,h)), c=document.createElement("canvas"); c.width=Math.round(w*s); c.height=Math.round(h*s); c.getContext("2d").drawImage(source,0,0,c.width,c.height); return c.toDataURL("image/jpeg",.8); }
function fromFile(input){ return new Promise((done)=>{ input.onchange=()=>{ const f=input.files[0]; if(!f) return done(null); const img=new Image(); img.onload=()=>done(shrink(img,img.width,img.height,960)); img.onerror=()=>done(null); img.src=URL.createObjectURL(f); input.value=""; }; input.click(); }); }
async function takePhoto(video, input){ return stream && video.videoWidth ? shrink(video, video.videoWidth, video.videoHeight, 960) : await fromFile(input); }
// Weak internet can leave a request hanging for ever: give up after a while, so the screen never waits for ever.
function timeLimit(ms){ return typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined; }
async function post(path, body, ms){ const r = await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body), signal: timeLimit(ms || 45000)}); return r.json(); }
// The same photo turned 4 ways (0, 90, 180, 270 degrees), so an upside-down or sideways pack can still be read.
function turned(dataUrl, ways){
  return new Promise((done)=>{ const img = new Image(); img.onload = () => {
    const out = ways.map((deg)=>{ const c=document.createElement("canvas"), side = deg % 180 !== 0;
      c.width = side ? img.height : img.width; c.height = side ? img.width : img.height;
      const g = c.getContext("2d"); g.translate(c.width/2, c.height/2); g.rotate(deg*Math.PI/180); g.drawImage(img, -img.width/2, -img.height/2);
      return c.toDataURL("image/jpeg",.8).split(",")[1]; });
    done(out); }; img.onerror = () => done([dataUrl.split(",")[1]]); img.src = dataUrl; });
}
async function allSides(list){ const ways = list.length <= 2 ? [0,90,180,270] : [0,180]; return (await Promise.all(list.map((p)=>turned(p, ways)))).flat(); }
const two = (n) => String(n).padStart(2,"0");
function datesLine(g){
  if(!g || g.date_sure === undefined) return "";
  const mfg = g.mfg ? `MFG ${two(g.mfg.month)}/${g.mfg.year}` : "";
  if(g.date_sure) return `<div class="small">📅 Pack dates read: ${mfg ? mfg+" · " : ""}<b>EXP ${two(g.expiry_month)}/${g.expiry_year}</b>${g.checked_twice ? " ✔ two AIs agree" : ""}</div>`;
  return `<div class="small" style="color:#b26a00">📅 <b>Could not read the EXPIRY date for sure.</b> ${esc(g.date_note||"")} Turn the pack so the EXP date faces the camera and try again.</div>`;
}

// ---------- screen 1: scan ----------
function medCard(m){
  const e = expiry(m);
  const pic = m.photo ? `<img class="tile" src="${m.photo}" alt="">` : `<div class="tile" style="background:${TINT[m.use] || "#0f4c4a"}">${esc(m.name.slice(0,2).toUpperCase())}</div>`;
  return `<div class="med">${pic}<div class="info"><b>${esc(m.name)}</b> <span class="small">${esc(m.strength||"")}</span><br><span class="small">${esc(cfg.uses[m.use]||m.use||"")}${m.useByAi ? " (AI)" : ""}${m.salt ? " · "+esc(m.salt) : ""}</span><br><span class="chip ${e.state==="none"?"grey":e.state}">${e.label}</span></div></div>`;
}
function showMed(m, quiet){
  const t = packTalk(m), text = t.parts.join(" ");
  $("#result").innerHTML = `<div class="card result">${t.timing.state === "no_time" ? `<span class="chip bad">NOT ON YOUR LIST</span>` : ""}${medCard(m)}<div class="say">${esc(text)}</div><div class="en">${esc(enTalk(m, t.timing))}</div><div id="askBox"></div><button id="again">🔊 Sunao phir se</button></div>`;
  $("#again").onclick = () => sayAll(t.parts);
  const real = !m.sticker && meds.some((x)=>x.id===m.id);
  if(quiet){ if(t.timing.state === "due" && real) askTaken(m, t.timing.slot, $("#askBox"), false); return t; } // the live voice says it and asks
  sayAll(t.parts).then(()=>{ if(t.timing.state === "due" && real) askTaken(m, t.timing.slot, $("#askBox"), true); });
  return t;
}
// ---------- "क्या आपने दवाई ले ली?" (no buttons to learn: Dadaji just answers) ----------
// The app asks out loud and listens for "haan" / "nahin". Two big buttons are there too, in case the mic cannot hear.
let asking = null;
function askTaken(m, slot, box, listen){
  if(!box) return; stopListening();
  const mid = meds.find((x)=>x.id===m.id) || m;
  box.innerHTML = `<div class="ask"><b>${esc(ASK_TAKEN)}</b><span class="en">"Did you take your medicine?" Say हाँ (haan) or tap.</span><div class="row"><button class="yes">✔ हाँ, ले ली</button><button class="no">✖ अभी नहीं</button></div><span class="small heard"></span></div>`;
  const done = (ans) => { stopListening(); answerTaken(mid, slot, box, ans); };
  box.querySelector(".yes").onclick = () => { unlock(); done("yes"); };
  box.querySelector(".no").onclick = () => { unlock(); done("no"); };
  if(!listen) return;
  say(ASK_TAKEN).then(()=>{ if(box.querySelector(".ask")) listenYesNo(box, done); });
}
function listenYesNo(box, done){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if(!SR) return;
  const heard = box.querySelector(".heard");
  try{
    const r = new SR(); r.lang = "hi-IN"; r.interimResults = true; r.maxAlternatives = 3; asking = r;
    heard.textContent = "🎤 सुन रहा हूँ… बोलिए: हाँ या नहीं";
    r.onresult = (e) => { const all = [...e.results].map((x)=>[...x].map((a)=>a.transcript).join(" ")).join(" ");
      heard.textContent = "🎤 " + all; const a = heardYesNo(all); if(a) done(a); };
    r.onend = () => { if(asking === r){ asking = null; heard.textContent = "बटन दबाइए, या 🔊 दबाकर फिर पूछिए।"; } };
    r.start(); setTimeout(()=>{ if(asking === r) r.stop(); }, 8000);
  }catch(e){ asking = null; }
}
function stopListening(){ if(asking){ const r = asking; asking = null; try{ r.abort(); }catch(e){} } }
function answerTaken(m, slot, box, ans){
  if(ans === "yes"){
    const r = tick(meds, taken, m.id, slot, who); keepTaken(); drawToday();
    box.innerHTML = `<div class="ask ${r.ok?"ok":""}"><b>${r.ok ? "✔ ले ली · " + esc(r.at) : "✋ " + esc(r.say)}</b></div>`;
    return say(r.ok ? `ठीक है ${who}, लिख लिया।` : r.say);
  }
  const t = `कोई बात नहीं ${who}। दवा लेकर हरा बटन दबाइए, या मुझसे बोलिए: ले ली।`;
  box.querySelector(".heard").textContent = t; say(t);
}
// While the pack is being read: the photo, what is happening, and how long it has been.
let waitTimer = null;
function showWait(photo){
  $("#result").innerHTML = `<div class="card wait" role="status">
    <div class="waitpic"><img src="${photo}" alt="The photo just taken"><span class="spin"></span></div>
    <b class="waittitle">दवा पढ़ रहा हूँ…</b><span class="en">Reading your medicine…</span>
    <ul><li class="done">फोटो ले ली <small>Photo taken</small></li><li class="now">AI पैक के अक्षर पढ़ रहा है <small>AI is reading the words on the pack</small></li><li>फिर हमारे नियम जाँचेंगे <small>Then our own rules check it</small></li></ul>
    <div class="slide"><i></i></div><div class="small" id="waitNote"></div></div>`;
  const t0 = Date.now(), note = () => {
    const el = $("#waitNote"); if(!el) return clearInterval(waitTimer);
    const s = Math.floor((Date.now() - t0) / 1000);
    el.textContent = s + " s · " + (s < 30 ? "इसमें 30 सेकंड तक लग सकते हैं · it can take up to 30 seconds" : "इंटरनेट धीमा है, थोड़ा और रुकिए · slow internet, still reading");
  };
  clearInterval(waitTimer); waitTimer = setInterval(note, 500); note();
  $("#result").scrollIntoView({behavior:"smooth", block:"nearest"});
}
let grabbing = false;                           // a second press while the first photo is being looked at does nothing
async function scan(){
  if(busy || grabbing) return;
  unlock();
  const video = $("#v1"), photo = await takePhoto(video, $("#f1")); if(!photo) return;
  grabbing = true;
  let sticker = false; try{ sticker = await fromSticker(photo); } finally { grabbing = false; }
  if(sticker) return;                           // a "Scan me" sticker: no AI, no internet needed
  if(!aiAllowed()) return aiLimit();
  busy = true;
  const btn = $("#scanBtn"); btn.disabled = true; btn.innerHTML = `<span class="spin"></span> Dekh raha hoon…`;
  $("#c1").classList.add("busy"); video.pause(); showWait(photo);
  const shelf = shelfForRules();
  let r; try{ r = await post("/api/look",{mode:"scan", photos: await allSides([photo]), shelf}); }catch(e){ r = null; }
  if(!r || r.status === "error"){ // the careful reader failed: use the older one
    try{ r = await post("/api/recognise",{photo:photo.split(",")[1], shelf}, 30000); }catch(e){ r = {status:"error",message:"No internet. Tap the medicine in the Aaj ki dawai list instead."}; }
  }
  busy = false; btn.disabled = false; btn.textContent = "🔍 Yeh kaun si dawai hai?";
  $("#c1").classList.remove("busy"); video.play().catch(()=>{}); clearInterval(waitTimer);
  if(screen !== "scan" || (typeof live !== "undefined" && live)){ if($("#result .wait")) $("#result").innerHTML = IDLE; return; } // they moved on: do not speak over the next screen
  const read = r.guess ? `<div class="small">The AI read: <b>${esc(r.guess.name)}</b> ${esc(r.guess.strength)}</div>` + datesLine(r.guess) : "";
  const warn = insideWarning({...r, guessName: r.guess && r.guess.name, guessStrength: r.guess && r.guess.strength}, read);
  if(warn) return sayAll(warn);
  const m = (r.status === "match" || r.status === "turn") && meds.find((x)=>x.id === r.id);
  if(m){
    if(!m.salt && r.guess.salt){ m.salt = r.guess.salt; keep(); } // remember what is inside, to check it next time
    // A starter medicine has no expiry saved: use the date the AI just read from this pack.
    // Saved without a use? Remember the use the AI worked out from the printed composition.
    if(!m.use && r.use){ m.use = r.use; keep(); } // the use from OUR table, never the AI's guess
    // The pack in the hand matters most: if the AI is SURE of its expiry date, use it (a new strip can have a new date).
    const g = r.guess, careful = g.date_sure !== undefined;
    const packSure = careful && g.date_sure && g.expiry_month && g.expiry_year;
    const seen = packSure ? {...m, expM: g.expiry_month, expY: g.expiry_year}
      : {...m, expM: m.expM || (careful ? 0 : g.expiry_month) || 0, expY: m.expY || (careful ? 0 : g.expiry_year) || 0};
    showMed(seen); $("#result").firstChild.insertAdjacentHTML("beforeend", read + (r.status === "turn" && m.insideAt ? insideNote(m) : ""));
    if(!m.photo){ const im = new Image(); im.onload = () => { m.photo = shrink(im, im.width, im.height, 240); keep(); }; im.src = photo; } // remember what this pack looks like
    return;
  }
  if(r.status === "none"){
    const g = {...r.guess, use: r.use || "", inside: r.inside || []}; // the use from OUR table, not the AI's guess
    const parts = showUnknown(g, read); rememberUnknown(g, photo);
    return sayAll(parts);
  }
  if(r.status === "unsure" && r.near) return sayAll(showNear(r, r.guess, read, photo));
  if(r.status === "unsure"){ $("#result").innerHTML = `<div class="card result"><span class="chip soon">NOT SURE</span><div class="say">${esc(unsure())}</div>${read}</div>`; return say(unsure()); }
  $("#result").innerHTML = `<div class="card result"><span class="chip grey">TRY AGAIN</span><div class="say">फोटो पढ़ नहीं पाया।</div><p>${esc(r.message||"Something went wrong.")}</p><button class="main" id="retry">📷 फिर से कोशिश · Try again</button></div>`;
  $("#retry").onclick = scan;
}
// ---------- "Scan me" stickers (15 Dec 2026) ----------
// The whole medicine card is packed into the link after "#", so ANY phone camera can open it
// (page /m), with no app, no login and no AI. Nothing is sent to the server: the part after # never leaves the phone.
const CDN = {qr:"https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js", read:"https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js"};
function loadScript(src){ return new Promise((done)=>{ if(document.querySelector(`script[src="${src}"]`)) return done(); const t=document.createElement("script"); t.src=src; t.onload=done; t.onerror=done; document.head.appendChild(t); }); }
function stickerData(m){ return {i:m.id, w:who, n:m.name, s:m.strength||"", u:cfg.uses[m.use]||m.use||"", h:howToTake(m), m:m.expM||0, y:m.expY||0, c:TINT[m.use]||"#0f4c4a"}; }
function stickerUrl(m){
  const bytes = new TextEncoder().encode(JSON.stringify(stickerData(m)));
  let bin = ""; bytes.forEach((b)=>bin += String.fromCharCode(b));
  return location.origin + "/m#d=" + btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function readStickerUrl(text){
  const i = String(text||"").indexOf("/m#d="); if(i < 0) return null;
  try{ const b = text.slice(i+5).replace(/-/g,"+").replace(/_/g,"/"); const bytes = Uint8Array.from(atob(b + "===".slice((b.length+3)%4)), (c)=>c.charCodeAt(0)); return JSON.parse(new TextDecoder().decode(bytes)); }catch(e){ return null; }
}
async function printStickers(){
  await loadScript(CDN.qr); if(!window.qrcode) return toast("No internet: the sticker maker could not load.");
  if(!meds.length) return toast("Almaari is empty.");
  const cells = meds.map((m)=>{ const q = qrcode(0,"L"); q.addData(stickerUrl(m),"Byte"); q.make();
    const e = expiry(m);
    return `<div class="s"><div class="q">${q.createSvgTag({cellSize:4,margin:2,scalable:true})}</div><b>${esc(m.name)}</b><span>${esc(m.strength||"")}${e.state==="bad"?" · EXPIRED":""}</span><i>📱 Scan me with any phone camera</i><small>Dawai Dost</small></div>`; }).join("");
  const w = window.open("", "_blank"); if(!w) return toast("Allow pop-ups to print stickers.");
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Dawai Dost · Scan me stickers</title><style>body{margin:8mm;font-family:system-ui,sans-serif}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.s{border:1.5px dashed #888;border-radius:10px;padding:4mm;text-align:center;break-inside:avoid;display:flex;flex-direction:column;gap:1mm}.q svg{width:45mm;height:45mm}b{font-size:16px}span,i{font-size:12px}small{font-size:10px;color:#666}</style><div class="g">${cells}</div><script>onload=()=>setTimeout(()=>print(),300)<\/script>`);
  w.document.close();
}
async function fromSticker(photo){
  if(!window.jsQR) return false;
  const im = await new Promise((done)=>{ const i=new Image(); i.onload=()=>done(i); i.onerror=()=>done(null); i.src=photo; }); if(!im) return false;
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im,0,0);
  const hit = jsQR(g.getImageData(0,0,c.width,c.height).data, c.width, c.height);
  const d = hit && readStickerUrl(hit.data); if(!d) return false;
  const m = meds.find((x)=>x.id===d.i && x.name===d.n) || {id:d.i, name:d.n, strength:d.s, use:"", when:[], expM:d.m, expY:d.y};
  if(!meds.includes(m)) m.sticker = d;
  showMed(m); $("#result").firstChild.insertAdjacentHTML("beforeend", `<div class="small">📱 Read from the "Scan me" sticker. No AI, no internet needed.</div>`);
  return true;
}

// On a laptop the space bar (or Enter) scans, so nobody has to find the mouse on stage.
document.addEventListener("keydown", (e) => {
  if((e.key === " " || e.key === "Enter") && $("#scan").classList.contains("on") && !/INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)){ e.preventDefault(); if(!e.repeat) scan(); }
});

// ---------- Setup: Dadaji's medicines ----------
// The list shows only the medicines Dadaji takes, each in one line of plain words.
// Tap one to change it (the sheet). Other medicines wait in "Add from the list".
const planLine = (m) => { const w = whenText(m); return w ? w + (DOSE_EN[m.dose] ? " · " + DOSE_EN[m.dose] : "") : ""; };
function drawShelf(){
  const mine = meds.filter((m)=>(m.when||[]).length);
  $("#count").textContent = mine.length + " in the timetable";
  $("#list").innerHTML = mine.map((m)=>{ const e = expiry(m);
    return `<button class="medrow" data-edit="${m.id}"><span class="dotc" style="background:${TINT[m.use] || "#0f4c4a"}"></span><span class="mr"><b>${esc(m.name)}</b> <span class="small">${esc(m.strength||"")}</span><br><span class="plan">${esc(planLine(m))}</span>${e.state==="bad"?` <span class="chip bad">EXPIRED</span>`:""}${m.salt ? "" : `<br><span class="small warnline">🔍 Inside not saved: scan this pack once</span>`}</span><span class="edit">✏️</span></button>`; }).join("")
    || `<p class="small">No medicine in the timetable yet. Press <b>🎙️ Bol kar setup karo</b>, or add one below.</p>`;
  drawPick();
}
$("#list").onclick = (ev) => { const b = ev.target.closest("[data-edit]"); if(b){ unlock(); openSheet(b.dataset.edit); } };
function drawPick(){
  const q = ($("#pickFind").value || "").toLowerCase().trim();
  const rest = meds.filter((m)=>!(m.when||[]).length && (!q || m.name.toLowerCase().includes(q) || (m.salt||"").toLowerCase().includes(q)));
  $("#pickList").innerHTML = rest.map((m)=>`<button class="medrow" data-edit="${m.id}"><span class="dotc" style="background:${TINT[m.use] || "#0f4c4a"}"></span><span class="mr"><b>${esc(m.name)}</b> <span class="small">${esc(m.strength||"")} · ${esc(cfg.uses[m.use]||m.use||"")}</span></span><span class="edit">➕</span></button>`).join("") || `<p class="small">Not in the list? Use 📸 New medicine.</p>`;
}
$("#openPick").onclick = () => { const box = $("#pickBox"), on = box.style.display === "none"; box.style.display = on ? "block" : "none"; if(on){ drawPick(); $("#pickFind").focus(); } };
$("#pickFind").oninput = drawPick;
$("#pickList").onclick = (ev) => { const b = ev.target.closest("[data-edit]"); if(b){ unlock(); openSheet(b.dataset.edit); } };
function addStarter(){ const have = new Set(meds.map((m)=>m.id)); cfg.starter.forEach((s)=>{ if(!have.has(s.id)) meds.push({...s}); }); keep(); }
$("#stickers").onclick = printStickers;
$("#warm").onclick = () => { unlock(); warm($("#warmMsg")); };
$("#who").onchange = (e) => { who = store.dd_who = e.target.value; drawShelf(); };

// ---------- the sheet: one medicine's plan ----------
let sheet = null; // a copy being changed
const FOOD_BTN = {"Before food":"खाने से पहले", "After food":"खाने के बाद", "Empty stomach":"खाली पेट", "Bedtime":"सोने से पहले", "":"पता नहीं"};
const DOSE_BTN = {"1 tablet":"1 गोली", "2 tablets":"2 गोली", "Half tablet":"आधी", "1 spoon":"1 चम्मच", "":"डॉक्टर के अनुसार"};
function openSheet(id){
  const m = meds.find((x)=>x.id===id); if(!m) return;
  sheet = {id, when:[...(m.when||[])], food:m.food||"", days:[...(m.days||[])], dose:m.dose||""};
  if(!sheet.when.length) sheet.when = []; // new to the timetable: nothing chosen yet
  $("#shName").textContent = m.name + (m.strength ? " · " + m.strength : "");
  $("#shDays").innerHTML = `<option value="">रोज़ · every day</option>` + DAY_HI.map((n,i)=>`<option value="${i}">सिर्फ ${n} · only ${DAY_EN[i]}</option>`).join("");
  $("#shOff").style.display = (m.when||[]).length ? "" : "none";
  drawSheet(); $("#sheet").style.display = "flex";
}
function drawSheet(){
  const m = {...meds.find((x)=>x.id===sheet.id), ...sheet};
  $("#shWhen").innerHTML = SLOTS.map((t)=>`<button data-t="${t}" class="${sheet.when.includes(t)?"sel":""}">${SLOT_HI[t]}<small>${t}</small></button>`).join("");
  $("#shFood").innerHTML = Object.keys(FOOD_BTN).map((f)=>`<button data-f="${f}" class="${sheet.food===f?"sel":""}">${FOOD_BTN[f]}</button>`).join("");
  $("#shDose").innerHTML = Object.keys(DOSE_BTN).map((d)=>`<button data-d="${d}" class="${sheet.dose===d?"sel":""}">${DOSE_BTN[d]}</button>`).join("");
  $("#shDays").value = sheet.days.length === 1 ? String(sheet.days[0]) : "";
  $("#shSay").textContent = sheet.when.length ? "Dadaji will hear: " + m.name + " " + whenText(m) + " लेनी है।" : "Choose at least one time.";
  $("#shSave").disabled = !sheet.when.length;
}
$("#shWhen").onclick = (e) => { const b = e.target.closest("[data-t]"); if(!b) return; const t = b.dataset.t;
  sheet.when = sheet.when.includes(t) ? sheet.when.filter((x)=>x!==t) : SLOTS.filter((x)=>x===t || sheet.when.includes(x)); drawSheet(); };
$("#shFood").onclick = (e) => { const b = e.target.closest("[data-f]"); if(b){ sheet.food = b.dataset.f; drawSheet(); } };
$("#shDose").onclick = (e) => { const b = e.target.closest("[data-d]"); if(b){ sheet.dose = b.dataset.d; drawSheet(); } };
$("#shDays").onchange = (e) => { sheet.days = e.target.value === "" ? [] : [+e.target.value]; drawSheet(); };
function closeSheet(){ $("#sheet").style.display = "none"; sheet = null; }
$("#shClose").onclick = closeSheet;
$("#sheet").onclick = (e) => { if(e.target.id === "sheet") closeSheet(); };
$("#shSave").onclick = () => { const m = meds.find((x)=>x.id===sheet.id); Object.assign(m, {when:sheet.when, food:sheet.food, days:sheet.days, dose:sheet.dose}); keep(); closeSheet(); $("#pickBox").style.display = "none"; $("#pickFind").value = ""; refreshAll(); toast("✔ " + m.name + ": " + whenText(m)); };
$("#shOff").onclick = () => { const m = meds.find((x)=>x.id===sheet.id); m.when = []; keep(); closeSheet(); refreshAll(); toast(m.name + " taken out of the timetable"); };
$("#shDel").onclick = () => { const b = $("#shDel"); if(!b.dataset.sure){ b.dataset.sure = 1; b.textContent = "Tap again to delete"; return; }
  delete b.dataset.sure; b.textContent = "🗑️ Delete"; meds = meds.filter((m)=>m.id!==sheet.id); keep(); closeSheet(); refreshAll(); toast("Deleted"); };
function refreshAll(){ drawShelf(); if(typeof drawToday === "function") drawToday(); }

// ---------- add a new medicine (photo) ----------
function drawThumbs(){ $("#thumbs").innerHTML = photos.map((p)=>`<img src="${p}" alt="">`).join(""); $("#shot").textContent = `📸 Take photo (${photos.length} of 4)`; $("#shot").disabled = photos.length>=4; $("#readBtn").disabled = !photos.length || !cfg.ai; }
function fill(g){ $("#aName").value=g.name||""; $("#aStrength").value=g.strength||""; if(g.expiry_month) $("#aM").value=g.expiry_month; if(g.expiry_year && [...$("#aY").options].some((o)=>o.value==g.expiry_year)) $("#aY").value=g.expiry_year; if(g.use && cfg.uses[g.use]) $("#aUse").value = g.use; $("#aSalt").value = g.salt || ""; $("#readMsg").innerHTML = `The AI filled the boxes. <b>Check every box with the real pack.</b>` + (g.salt ? ` Printed composition: ${esc(g.salt)}.` : "") + (g.use && cfg.uses[g.use] ? ` The AI thinks it is for: <b>${esc(g.use)}</b>. Confirm this with the prescription.` : "") + (g.expiry_month && g.expiry_year ? "" : ` <b>It could not read the expiry date for sure. Look at the pack and fill it in.</b>`) + datesLine(g); }
function resetAdd(){ photos=[]; drawThumbs(); ["aName","aStrength","aSalt","aOther"].forEach((i)=>$("#"+i).value=""); ["aM","aY"].forEach((i)=>$("#"+i).value=""); $("#aUse").selectedIndex=0; $("#aOther").style.display="none"; $("#readMsg").textContent = cfg.ai ? "" : "AI reading is not switched on yet. Type the details yourself."; }
$("#aUse").onchange = (e) => $("#aOther").style.display = e.target.value==="Other" ? "block" : "none";
$("#shot").onclick = async () => { const p = await takePhoto($("#v2"), $("#f2")); if(p && photos.length<4){ photos.push(p); drawThumbs(); } };
$("#clearBtn").onclick = resetAdd;
$("#cancelAdd").onclick = () => { resetAdd(); closeAdd(); };
$("#readBtn").onclick = async () => {
  if(!aiAllowed()) return aiLimit();
  const b=$("#readBtn"); b.disabled=true; b.innerHTML=`<span class="spin"></span> Reading…`;
  $("#readMsg").textContent = "The AI is reading your photos. This can take up to 30 seconds.";
  let r; try{ r = await post("/api/look",{mode:"read", photos: await allSides(photos)}); }catch(e){ r = null; }
  if(!r || (r.status !== "ok" && !r.guess)){ try{ r = await post("/api/read",{photos:photos.map((p)=>p.split(",")[1])}, 30000); }catch(e){ r={message:"No internet. Type the details yourself."}; } }
  b.textContent="🤖 Read with AI"; b.disabled=false;
  if(r.status==="ok") fill(r.guess); else $("#readMsg").textContent = r.message || "The AI could not read it. Type the details yourself.";
};
$("#saveBtn").onclick = () => {
  unlock();
  const name=$("#aName").value.trim(), use = $("#aUse").value==="Other" ? $("#aOther").value.trim() : $("#aUse").value;
  if(!photos.length) return toast("Take at least one photo first");
  if(!name) return toast("Type the medicine name");
  const thumb = new Image(); thumb.onload = () => {
    const m = {id:"u"+Date.now(), name, strength:$("#aStrength").value.trim(), salt:$("#aSalt").value.trim(), use, when:[], food:"", dose:"", days:[], expM:+$("#aM").value||0, expY:+$("#aY").value||0, photo:shrink(thumb,thumb.width,thumb.height,240)};
    meds.unshift(m); keep(); voiceFor(sentence(m)); resetAdd(); closeAdd(); drawShelf(); openSheet(m.id); toast("Saved " + name + ". Now choose when Dadaji takes it.");
  }; thumb.src = photos[0];
};

// ---------- moving between screens ----------
// Two places only: Dadaji's screen ("scan") and the grandson's Setup page.
let screen = "scan";
function go(name){
  screen = name;
  $("#opening").style.display = "none"; if(!window.lostFile) sessionStorage.removeItem("dd_tries"); // open, with every file
  document.querySelectorAll("section").forEach((s)=>s.classList.toggle("on", s.id===name));
  $("#modeBtn").textContent = name === "setup" ? "👴 Dadaji" : "⚙️ Setup";
  if(typeof live !== "undefined" && live) stopLive(); // leaving a screen ends its live call
  stopCam(); window.scrollTo(0,0);
  if(name==="scan"){ $("#result").innerHTML = IDLE; startCam($("#v1")); drawToday(); }
  if(name==="setup"){ closeAdd(); drawShelf(); drawSetTT(); drawCost(); drawBells(); drawFamily(); $("#shareBox").innerHTML = ""; }
}
function openAdd(){ $("#add").style.display = "block"; startCam($("#v2")); $("#add").scrollIntoView({behavior:"smooth"}); }
function closeAdd(){ $("#add").style.display = "none"; if(screen==="setup") stopCam(); }
$("#modeBtn").onclick = () => { unlock(); go(screen === "setup" ? "scan" : "setup"); };
$("#backBtn").onclick = () => { unlock(); go("scan"); };
if($("#welcomeGo")) $("#welcomeGo").onclick = () => { unlock(); go("setup"); };
$("#openAdd").onclick = openAdd;
function aiLimit(){ toast("Today's " + AI_PER_DAY + " AI reads on this phone are used up. Tap the medicine in Setup, or use a Scan-me sticker."); }

// ---------- send everything to Dadaji's phone (the list travels inside the QR code) ----------
const b64url = (str) => { const bytes = new TextEncoder().encode(str); let bin = ""; bytes.forEach((b)=>bin += String.fromCharCode(b)); return btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); };
const unb64url = (b) => { b = b.replace(/-/g,"+").replace(/_/g,"/"); return new TextDecoder().decode(Uint8Array.from(atob(b + "===".slice((b.length+3)%4)), (c)=>c.charCodeAt(0))); };
function shareUrl(){
  // A starter medicine is sent as its id only (both phones know the starter list), so the code stays small.
  const isStarter = (m) => (cfg.starter||[]).concat(SAMPLE_EXTRA).some((x)=>x.id===m.id && x.name===m.name && (x.strength||"")===(m.strength||"") && (x.use||"")===(m.use||""));
  const tail = (m) => [(m.when||[]).map((t)=>t[0]).join(""), m.food||"", m.dose||"", m.expM||0, m.expY||0, (m.days||[]).join("")];
  const list = meds.map((m)=> isStarter(m) ? [m.id, ...tail(m)] : [m.id, m.name, m.strength||"", m.use||"", ...tail(m), ...(m.salt ? [String(m.salt).slice(0,120)] : [])]);
  return location.origin + "/#set=" + b64url(JSON.stringify({w:who, m:list, b:SLOTS.map((t)=>bellCfg.t[t]).join(","), o:bellCfg.on ? 1 : 0}));
}
function readShare(hash){
  // A starter row is [id, ...6 tail values] (7 long; 6 in older codes); a full row has name, strength, use too.
  try{ const d = JSON.parse(unb64url(hash)); const W = {M:"Morning", A:"Afternoon", E:"Evening", N:"Night"};
    return {who:d.w, bell: d.b ? {on: d.o !== 0, t: Object.fromEntries(SLOTS.map((t,i)=>[t, d.b.split(",")[i] || BELL_DEFAULT[t]]))} : null, meds:d.m.map((r)=>{ const starter = r.length <= 7;
      const base = starter ? {...((cfg.starter||[]).concat(SAMPLE_EXTRA).find((x)=>x.id===r[0]) || {id:r[0], name:r[0]})} : {id:r[0], name:r[1], strength:r[2], use:r[3], ...(r[10] ? {salt:r[10]} : {})};
      const t = starter ? r.slice(1) : r.slice(4);
      return {...base, when:[...t[0]].map((c)=>W[c]).filter(Boolean), food:t[1], dose:t[2], expM:t[3], expY:t[4], days:[...String(t[5]||"")].map(Number)}; })}; }catch(e){ return null; }
}
$("#shareBtn").onclick = async () => {
  $("#shareBox").innerHTML = `<p class="small"><span class="spin"></span> Making the code…</p>`;
  await loadScript(CDN.qr); if(!window.qrcode) $("#shareBox").innerHTML = ""; if(!window.qrcode) return toast("No internet: the code maker could not load.");
  const q = qrcode(0, "L"); q.addData(shareUrl(), "Byte"); q.make();
  $("#shareBox").innerHTML = `<div class="qrbox">${q.createSvgTag({cellSize:5, margin:2, scalable:true})}</div><p class="small">${meds.length} medicines for ${esc(who)}. Scan with Dadaji's phone camera, then tap "Yes, put them on this phone".</p>`;
};
// Save the whole timetable to a file on this phone, and open it on another device (the finale laptop).
// The file stays with the family: it is never sent to our server.
const FILE_KEYS = ["id","name","strength","salt","use","when","days","food","dose","expM","expY","insideAt"];
$("#fileSave").onclick = () => {
  const data = {app:"dawai-dost", v:1, saved:new Date().toISOString(), who, bell:bellCfg,
    meds: meds.map((m)=>Object.fromEntries(FILE_KEYS.filter((k)=>m[k] !== undefined && m[k] !== "").map((k)=>[k, m[k]])))};
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], {type:"application/json"}));
  a.download = "dawai-dost-" + new Date().toISOString().slice(0,10) + ".json"; document.body.appendChild(a); a.click(); a.remove();
  toast(`Saved ${meds.length} medicines to a file (in Downloads).`);
};
$("#fileOpen").onclick = () => $("#fileIn").click();
$("#fileIn").onchange = async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ""; if(!f) return;
  let d = null; try{ d = JSON.parse(await f.text()); }catch(e){}
  if(!d || d.app !== "dawai-dost" || !Array.isArray(d.meds)) return toast("That is not a Dawai Dost file.");
  if(d.stage === true && !practice()) setPractice(true); // a stage example file never touches the real list online
  const keepPhotos = Object.fromEntries(meds.map((x)=>[x.id, x.photo]));
  meds = d.meds.filter((m)=>m && m.id && m.name).map((m)=>({...Object.fromEntries(FILE_KEYS.filter((k)=>m[k] !== undefined).map((k)=>[k, m[k]])), photo: keepPhotos[m.id]}));
  keep(); if(d.bell) saveBell(d.bell); if(d.who){ who = store.dd_who = d.who; $("#who").value = who; }
  store.dd_seeded = 1; store.dd_sample = "0"; drawSample(); refreshAll(); drawSetTT(); drawBells();
  toast(`Opened ${meds.length} medicines for ${who}.`);
};
function checkShare(){
  const m = location.hash.match(/#set=([\w-]+)/); if(!m) return;
  const d = readShare(m[1]); history.replaceState(null, "", location.pathname);
  if(!d) return toast("That code could not be read.");
  const bar = $("#shareBar"); bar.style.display = "block";
  bar.innerHTML = `📲 Put <b>${d.meds.length} medicines</b> for <b>${esc(d.who)}</b> on this phone? <button id="shareYes">✔ Yes, put them on this phone</button> <button id="shareNo">No</button>`;
  $("#shareYes").onclick = () => { const photos = Object.fromEntries(meds.map((x)=>[x.id, x.photo])); meds = d.meds.map((x)=>({...x, photo: photos[x.id]})); keep(); if(d.bell) saveBell(d.bell); who = store.dd_who = d.who; $("#who").value = who; store.dd_seeded = 1; bar.style.display = "none"; go("scan"); toast("Done! Dawai Dost is ready for " + who + "."); };
  $("#shareNo").onclick = () => { bar.style.display = "none"; };
}

window.addEventListener("hashchange", checkShare);

// ---------- a QR card that opens Dawai Dost on any phone (for the keynote and the judges' table) ----------
$("#qrCard").onclick = async () => {
  await loadScript(CDN.qr); if(!window.qrcode) return toast("No internet: the code maker could not load.");
  const q = qrcode(0, "M"); q.addData(location.origin + "/", "Byte"); q.make();
  const w = window.open("", "_blank"); if(!w) return toast("Allow pop-ups to print the card.");
  const card = `<div class="c"><h1>💊 Dawai Dost</h1><div class="q">${q.createSvgTag({cellSize:6,margin:2,scalable:true})}</div><b>📱 Scan to open it on your phone</b><span>Show any medicine to the camera. It names it in Hindi and says when to take it.</span><small>Shri Veer Patta Sr Sec School, Amet</small></div>`;
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Dawai Dost · QR card</title><style>body{margin:10mm;font-family:system-ui,sans-serif}.g{display:grid;grid-template-columns:1fr 1fr;gap:10mm}.c{border:2px solid #0f4c4a;border-radius:14px;padding:6mm;text-align:center;display:flex;flex-direction:column;gap:2mm;break-inside:avoid}h1{margin:0;color:#0f4c4a;font-size:22px}.q svg{width:60mm;height:60mm}b{font-size:17px}span{font-size:13px}small{font-size:10px;color:#666}</style><div class="g">${card.repeat(4)}</div><script>onload=()=>setTimeout(()=>print(),300)<\/script>`);
  w.document.close();
};
// ---------- the sample timetable a new phone starts with ----------
function drawSample(){} // the sample timetable is gone (23 Dec 2026)
// An old sample row: a starter medicine, unchanged, with the sample's own times (or none at all).
function isOldSample(m){
  const s = (cfg.starter||[]).concat(SAMPLE_EXTRA).find((x)=>x.id===m.id && x.name===m.name);
  if(!s || (s.strength||"") !== (m.strength||"")) return false;
  const p = SAMPLE_PLAN[m.id] || {when:[]}, same = (a,b) => JSON.stringify(a||[]) === JSON.stringify(b||[]);
  return same(m.when, p.when) && (!(m.when||[]).length || ((m.food||"") === (p.food||"") && (m.dose||"") === (p.dose||"") && same(m.days, p.days)));
}
$("#scanBtn").onclick = scan;

// The server's settings: the first medicines, what each one is for, and if the AI is ready.
// Weak internet can lose an answer or make it slow. So ask again after 2, 4 and 8 seconds, and use the first good answer.
// A copy stays on this phone, so next time the app opens at once.
function askSettings(){
  return new Promise((done)=>{
    let got = false, pause = 2000;
    (function ask(){
      if(got) return;
      if(pause > 16000) return done(null);
      fetch("/api/config").then((r)=>r.json()).then((c)=>{ if(got || !c.uses) return; got = true; store.dd_cfg = JSON.stringify(c); done(c); }).catch(()=>{});
      setTimeout(ask, pause); pause *= 2;
    })();
  });
}
function useSettings(c){
  cfg = c; $("#dot").textContent = cfg.ai ? "AI ready" : "AI off";
  const chosen = $("#aUse").value; // keep what the family has already chosen
  $("#aUse").innerHTML = `<option value="">Choose…</option>` + Object.keys(cfg.uses).map((u)=>`<option>${u}</option>`).join("") + `<option>Other</option>`;
  $("#aUse").value = chosen;
}
// Start only once every script (live.js, bell.js, family.js) has loaded: on a slow network they can still be on their way.
async function start(){
  $("#aM").innerHTML = `<option value="">—</option>` + MONTHS.map((_,i)=>`<option value="${i+1}">${String(i+1).padStart(2,"0")}</option>`).join("");
  const y = new Date().getFullYear(); let years = `<option value="">—</option>`; for(let i=y-3;i<=y+8;i++) years += `<option>${i}</option>`; $("#aY").innerHTML = years;
  $("#who").value = who;
  await openDb();
  const copy = store.dd_cfg ? JSON.parse(store.dd_cfg) : null, settings = copy || await askSettings();
  if(!settings) return weakNet(); // a new phone with no internet: say so, never start with an almost empty list
  useSettings(settings);
  if(copy) askSettings().then((c)=>{ if(c) useSettings(c); }); // this phone opened at once; now get the newest settings
  // No sample medicines (23 Dec 2026): a new phone starts empty, and the family adds the real ones in Setup.
  // A phone that still has the old untouched sample loses those sample rows; anything the family added or changed stays.
  if(store.dd_sample === "1"){ meds = meds.filter((m)=>!isOldSample(m)); store.dd_meds = JSON.stringify(meds); if(!meds.length){ taken = {}; store.dd_taken = "{}"; } }
  store.dd_sample = "0"; store.dd_seeded = 1;
  resetAdd(); go("scan"); loadScript(CDN.read);
  if(!checkFamilyLink()) checkShare();
  if(store.dd_family) pullFamily(); else if(meds.length) syncSoon(); // a phone that already has medicines starts saving them online
  if(cfg.ai){
    await voiceFor(notAdded()); await voiceFor(unsure());
    if(matchMedia("(min-width: 900px)").matches) warm(); // a laptop on Wi-Fi: get every voice ready in the background
  }
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
