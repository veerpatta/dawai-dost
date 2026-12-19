const $ = (s) => document.querySelector(s);
const TIMES = {Morning:"सुबह", Afternoon:"दोपहर", Night:"रात"};
const FOOD = {"After food":"खाने के बाद", "Before food":"खाने से पहले"};
const DOSE = {"1 tablet":"एक गोली लेनी है", "2 tablets":"दो गोली लेनी हैं", "Half tablet":"आधी गोली लेनी है", "1 spoon":"एक चम्मच लेना है"};
const MONTHS = ["जनवरी","फरवरी","मार्च","अप्रैल","मई","जून","जुलाई","अगस्त","सितंबर","अक्टूबर","नवंबर","दिसंबर"];
const IDLE = $("#result").innerHTML;
const TINT = {"Blood pressure":"#b3261e", "Sugar (diabetes)":"#6a4fb3", "Heart":"#c2185b", "Cholesterol":"#b26a00", "Thyroid":"#00796b", "Gas / acidity":"#2e7d32", "Fever and pain":"#1565c0", "Pain and swelling":"#4e6ab8", "Bones (calcium)":"#5d6d7e", "Vitamin / strength":"#ef6c00", "Allergy / cold":"#00838f", "Infection (antibiotic)":"#6d4c41"};
let cfg = {ai:false, voice:"browser", starter:[], uses:{}};
let meds = JSON.parse(localStorage.dd_meds || "[]");
let who = localStorage.dd_who || "दादाजी";
let photos = [], when = [], stream = null, cams = [], camAt = -1, busy = false;
const keep = () => localStorage.dd_meds = JSON.stringify(meds);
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
  const time = [(m.when||[]).map((t)=>TIMES[t]).join(" और "), FOOD[m.food]||""].filter(Boolean).join(" ");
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
const notAdded = () => `${who}, ये दवा अभी जोड़ी नहीं गई है। पहले इस दवा को जोड़िए।`;
const unsure = () => `मुझे पक्का नहीं है। दवा का नाम और नंबर कैमरे के पास लाकर फिर दिखाइए।`;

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
    const r = await fetch("/api/speak?v=" + cfg.voice + "&t=" + encodeURIComponent(text));
    if(r.ok && (r.headers.get("content-type")||"").startsWith("audio")){ blob = await r.blob(); dbPut(key, blob); return blob; }
  }catch(e){}
  return null;
}
function phoneVoice(text){ try{ speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang="hi-IN"; u.rate=.9; speechSynthesis.speak(u); }catch(e){} }
async function say(text){
  const blob = await voiceFor(text);
  if(!blob) return phoneVoice(text);
  player.src = URL.createObjectURL(blob);
  player.play().catch(()=>phoneVoice(text));
}
async function warm(label){
  let ready = 0;
  for(const m of [...meds]){
    await voiceFor(sentence(m)); ready++;
    if(label) label.textContent = "Preparing voices: " + ready + " of " + meds.length;
  }
  if(label) label.textContent = "All " + ready + " voices are ready. They will now play at once.";
}

// ---------- camera ----------
function stopCam(){ if(stream){ stream.getTracks().forEach((t)=>t.stop()); stream=null; } }
async function startCam(video){
  stopCam();
  const which = camAt >= 0 && cams[camAt] ? {deviceId:{exact:cams[camAt].deviceId}} : {facingMode:"environment"};
  try{
    stream = await navigator.mediaDevices.getUserMedia({video:{...which, width:{ideal:1280}}, audio:false});
    video.srcObject = stream; await video.play();
    if(!cams.length) cams = (await navigator.mediaDevices.enumerateDevices()).filter((d)=>d.kind==="videoinput");
    if(camAt < 0){ const now = stream.getVideoTracks()[0].getSettings().deviceId; camAt = Math.max(0, cams.findIndex((d)=>d.deviceId===now)); }
    document.querySelectorAll(".flip").forEach((b)=>b.style.display = cams.length > 1 ? "block" : "none");
    return true;
  }catch(e){ video.parentElement.style.display="none"; return false; }
}
document.querySelectorAll(".flip").forEach((b)=>b.onclick = () => { if(cams.length > 1){ camAt = (camAt + 1) % cams.length; startCam($("#" + b.dataset.v)); } });
function shrink(source, w, h, max){ const s=Math.min(1,max/Math.max(w,h)), c=document.createElement("canvas"); c.width=Math.round(w*s); c.height=Math.round(h*s); c.getContext("2d").drawImage(source,0,0,c.width,c.height); return c.toDataURL("image/jpeg",.8); }
function fromFile(input){ return new Promise((done)=>{ input.onchange=()=>{ const f=input.files[0]; if(!f) return done(null); const img=new Image(); img.onload=()=>done(shrink(img,img.width,img.height,960)); img.onerror=()=>done(null); img.src=URL.createObjectURL(f); input.value=""; }; input.click(); }); }
async function takePhoto(video, input){ return stream && video.videoWidth ? shrink(video, video.videoWidth, video.videoHeight, 960) : await fromFile(input); }
async function post(path, body){ const r = await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}); return r.json(); }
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
  $("#result").innerHTML = `<div class="card result">${medCard(m)}<div class="say">${esc(sentence(m))}</div><button id="again">🔊 Sunao phir se</button></div>`;
  $("#again").onclick = () => say(sentence(m));
  if(!quiet) say(sentence(m)); // quiet: the live voice says it instead
}
async function scan(){
  if(busy) return;
  unlock();
  const video = $("#v1"), photo = await takePhoto(video, $("#f1")); if(!photo) return;
  if(await fromSticker(photo)) return;          // a "Scan me" sticker: no AI, no internet needed
  busy = true;
  const btn = $("#scanBtn"); btn.disabled = true; btn.textContent = "🤖 Dekh raha hoon…";
  $("#c1").classList.add("busy"); video.pause();
  const shelf = meds.map((m)=>({id:m.id,name:m.name,strength:m.strength||""}));
  let r; try{ r = await post("/api/look",{mode:"scan", photos: await allSides([photo]), shelf}); }catch(e){ r = null; }
  if(!r || r.status === "error"){ // the careful reader failed: use the older one
    try{ r = await post("/api/recognise",{photo:photo.split(",")[1], shelf}); }catch(e){ r = {status:"error",message:"No internet. Tap the medicine in Almaari instead."}; }
  }
  busy = false; btn.disabled = false; btn.textContent = "🔍 Yeh kaun si dawai hai?";
  $("#c1").classList.remove("busy"); video.play().catch(()=>{});
  const read = r.guess ? `<div class="small">The AI read: <b>${esc(r.guess.name)}</b> ${esc(r.guess.strength)}</div>` + datesLine(r.guess) : "";
  const m = r.status === "match" && meds.find((x)=>x.id === r.id);
  if(m){
    // A starter medicine has no expiry saved: use the date the AI just read from this pack.
    // Saved without a use? Remember the use the AI worked out from the printed composition.
    if(!m.use && r.guess.use){ m.use = r.guess.use; m.useByAi = true; keep(); }
    // The pack in the hand matters most: if the AI is SURE of its expiry date, use it (a new strip can have a new date).
    const g = r.guess, careful = g.date_sure !== undefined;
    const packSure = careful && g.date_sure && g.expiry_month && g.expiry_year;
    const seen = packSure ? {...m, expM: g.expiry_month, expY: g.expiry_year}
      : {...m, expM: m.expM || (careful ? 0 : g.expiry_month) || 0, expY: m.expY || (careful ? 0 : g.expiry_year) || 0};
    showMed(seen); $("#result").firstChild.insertAdjacentHTML("beforeend", read);
    if(!m.photo){ const im = new Image(); im.onload = () => { m.photo = shrink(im, im.width, im.height, 240); keep(); }; im.src = photo; } // remember what this pack looks like
    return;
  }
  if(r.status === "none"){
    $("#result").innerHTML = `<div class="card result"><span class="chip bad">NOT ADDED</span><h3>${esc(r.guess.name)}</h3><div class="say">${esc(notAdded())}</div>${read}<button class="main" id="addThis" style="width:100%;margin-top:10px">➕ Add this medicine now</button></div>`;
    $("#addThis").onclick = () => { go("add"); photos=[photo]; drawThumbs(); fill(r.guess); };
    return say(notAdded());
  }
  if(r.status === "unsure"){ $("#result").innerHTML = `<div class="card result"><span class="chip soon">NOT SURE</span><div class="say">${esc(unsure())}</div>${read}</div>`; return say(unsure()); }
  $("#result").innerHTML = `<div class="card"><span class="chip grey">TRY AGAIN</span><p>${esc(r.message||"Something went wrong.")}</p></div>`;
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
    return `<div class="s"><div class="q">${q.createSvgTag({cellSize:4,margin:2,scalable:true})}</div><b>${esc(m.name)}</b><span>${esc(m.strength||"")}${e.state==="bad"?" · EXPIRED":""}</span><i>📱 Scan me with any phone camera</i><small>Dawai Dost · Pujit Kothari</small></div>`; }).join("");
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
  if((e.key === " " || e.key === "Enter") && $("#scan").classList.contains("on") && !/INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)){ e.preventDefault(); scan(); }
});

// ---------- screen 2: shelf ----------
function drawShelf(){
  $("#count").textContent = meds.length + " medicines";
  $("#list").innerHTML = meds.map((m)=>`<div class="card">${medCard(m)}<div class="row" style="margin-top:12px"><button data-say="${m.id}">🔊 Sunao</button><button class="danger" data-del="${m.id}">🗑️ Remove</button></div></div>`).join("") || `<div class="card">The shelf is empty. Add a medicine in Dawai Jodo.</div>`;
}
$("#list").onclick = (ev) => {
  const b = ev.target.closest("button"); if(!b) return; unlock();
  if(b.dataset.say) return say(sentence(meds.find((m)=>m.id===b.dataset.say)));
  if(b.dataset.del){ if(b.dataset.sure){ meds = meds.filter((m)=>m.id!==b.dataset.del); keep(); drawShelf(); toast("Removed"); } else { b.dataset.sure=1; b.textContent="Tap again to remove"; } }
};
function addStarter(){ const have = new Set(meds.map((m)=>m.id)); cfg.starter.forEach((s)=>{ if(!have.has(s.id)) meds.push({...s}); }); keep(); }
$("#stickers").onclick = printStickers;
$("#restore").onclick = () => { addStarter(); drawShelf(); toast("Starter medicines are back"); };
$("#warm").onclick = () => { unlock(); warm($("#warmMsg")); };
$("#who").onchange = (e) => { who = localStorage.dd_who = e.target.value; drawShelf(); };

// ---------- screen 3: add ----------
function drawThumbs(){ $("#thumbs").innerHTML = photos.map((p)=>`<img src="${p}" alt="">`).join(""); $("#shot").textContent = `📸 Take photo (${photos.length} of 4)`; $("#shot").disabled = photos.length>=4; $("#readBtn").disabled = !photos.length || !cfg.ai; }
function fill(g){ $("#aName").value=g.name||""; $("#aStrength").value=g.strength||""; if(g.expiry_month) $("#aM").value=g.expiry_month; if(g.expiry_year && [...$("#aY").options].some((o)=>o.value==g.expiry_year)) $("#aY").value=g.expiry_year; if(g.use && cfg.uses[g.use]) $("#aUse").value = g.use; $("#readMsg").innerHTML = `The AI filled the boxes. <b>Check every box with the real pack.</b>` + (g.salt ? ` Printed composition: ${esc(g.salt)}.` : "") + (g.use && cfg.uses[g.use] ? ` The AI thinks it is for: <b>${esc(g.use)}</b>. Confirm this with the prescription.` : "") + (g.expiry_month && g.expiry_year ? "" : ` <b>It could not read the expiry date for sure. Look at the pack and fill it in.</b>`) + datesLine(g); }
function resetAdd(){ photos=[]; when=[]; drawThumbs(); ["aName","aStrength","aOther"].forEach((i)=>$("#"+i).value=""); ["aM","aY","aFood","aDose"].forEach((i)=>$("#"+i).value=""); $("#aUse").selectedIndex=0; $("#aOther").style.display="none"; $("#readMsg").textContent = cfg.ai ? "" : "AI reading is not switched on yet. Type the details yourself."; drawWhen(); }
function drawWhen(){ $("#aWhen").innerHTML = Object.keys(TIMES).map((t)=>`<button type="button" data-t="${t}" class="${when.includes(t)?"sel":""}">${t}</button>`).join(""); }
$("#aWhen").onclick = (e) => { const t=e.target.dataset.t; if(!t) return; when = when.includes(t) ? when.filter((x)=>x!==t) : [...when,t]; drawWhen(); };
$("#aUse").onchange = (e) => $("#aOther").style.display = e.target.value==="Other" ? "block" : "none";
$("#shot").onclick = async () => { const p = await takePhoto($("#v2"), $("#f2")); if(p && photos.length<4){ photos.push(p); drawThumbs(); } };
$("#clearBtn").onclick = resetAdd;
$("#readBtn").onclick = async () => {
  const b=$("#readBtn"); b.disabled=true; b.textContent="🤖 Reading…";
  let r; try{ r = await post("/api/look",{mode:"read", photos: await allSides(photos)}); }catch(e){ r = null; }
  if(!r || (r.status !== "ok" && !r.guess)){ try{ r = await post("/api/read",{photos:photos.map((p)=>p.split(",")[1])}); }catch(e){ r={message:"No internet. Type the details yourself."}; } }
  b.textContent="🤖 Read with AI"; b.disabled=false;
  if(r.status==="ok") fill(r.guess); else $("#readMsg").textContent = r.message || "The AI could not read it. Type the details yourself.";
};
$("#saveBtn").onclick = () => {
  unlock();
  const name=$("#aName").value.trim(), use = $("#aUse").value==="Other" ? $("#aOther").value.trim() : $("#aUse").value;
  if(!photos.length) return toast("Take at least one photo first");
  if(!name) return toast("Type the medicine name");
  const thumb = new Image(); thumb.onload = () => {
    const m = {id:"u"+Date.now(), name, strength:$("#aStrength").value.trim(), use, when:[...when], food:$("#aFood").value, dose:$("#aDose").value, expM:+$("#aM").value||0, expY:+$("#aY").value||0, photo:shrink(thumb,thumb.width,thumb.height,240)};
    meds.unshift(m); keep(); voiceFor(sentence(m)); resetAdd(); go("scan"); toast("Saved! Now show "+name+" to the camera.");
  }; thumb.src = photos[0];
};

// ---------- moving between screens ----------
function go(name){
  document.querySelectorAll("section").forEach((s)=>s.classList.toggle("on", s.id===name));
  document.querySelectorAll("nav button").forEach((b)=>b.classList.toggle("on", b.dataset.go===name));
  if(typeof live !== "undefined" && live) stopLive(); // leaving a screen ends its live call
  stopCam(); window.scrollTo(0,0);
  if(name==="scan"){ $("#result").innerHTML = IDLE; startCam($("#v1")); }
  if(name==="add") startCam($("#v2"));
  if(name==="shelf") drawShelf();
  if(name==="today") drawToday();
  if(name==="cost") drawCost();
}
document.querySelector("nav").onclick = (e) => { const b=e.target.closest("button"); if(b){ unlock(); go(b.dataset.go); } };
$("#scanBtn").onclick = scan;

(async function start(){
  $("#aM").innerHTML = `<option value="">—</option>` + MONTHS.map((_,i)=>`<option value="${i+1}">${String(i+1).padStart(2,"0")}</option>`).join("");
  const y = new Date().getFullYear(); let years = `<option value="">—</option>`; for(let i=y-3;i<=y+8;i++) years += `<option>${i}</option>`; $("#aY").innerHTML = years;
  $("#who").value = who;
  await openDb();
  try{ cfg = await (await fetch("/api/config")).json(); }catch(e){}
  $("#dot").textContent = cfg.ai ? "AI ready" : "AI off";
  $("#aUse").innerHTML = `<option value="">Choose…</option>` + Object.keys(cfg.uses).map((u)=>`<option>${u}</option>`).join("") + `<option>Other</option>`;
  if(!localStorage.dd_seeded){ addStarter(); localStorage.dd_seeded = 1; }
  resetAdd(); go("scan"); loadScript(CDN.read);
  if(cfg.ai){
    await voiceFor(notAdded()); await voiceFor(unsure());
    if(matchMedia("(min-width: 900px)").matches) warm(); // a laptop on Wi-Fi: get every voice ready in the background
  }
})();
