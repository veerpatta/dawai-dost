// DAWAI DOST - medicines saved online, so the family sees the same list on every device.
// Each family has one code (like ABCD-EFGH-JKLM). Any device that has the code shows and changes the same list.
// The code is made on this phone the first time a medicine is saved. Keep it private: whoever has it can see the list.
const FAMILY_KEYS = ["id","name","strength","salt","use","when","days","food","dose","expM","expY","insideAt"];
const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const niceCode = (c) => c ? c.match(/.{1,4}/g).join("-") : "";
function newCode(){ const r = crypto.getRandomValues(new Uint8Array(12)); return [...r].map((n)=>CODE_ABC[n % 32]).join(""); }
function familyData(){
  return {app:"dawai-dost", v:1, who, bell: typeof bellCfg !== "undefined" ? bellCfg : null, taken: typeof taken !== "undefined" ? taken : {},
    meds: meds.map((m)=>Object.fromEntries(FAMILY_KEYS.filter((k)=>m[k] !== undefined && m[k] !== "").map((k)=>[k, m[k]])))};
}
async function familyCall(body, ms){
  const r = await fetch("/api/family", {method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify(body), ...(ms ? {signal: timeLimit(ms)} : {})});
  const d = await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(d.error || "failed"), {status: r.status}); return d;
}
// Save a moment after the last change. If the internet is off, try again when it comes back.
let syncTimer = null, retryTimer = null, syncing = false, familyErr = 0;
// An answer from online is used only if nothing moved while it was on its way:
// still the same family (dd_family) and no newer change on this phone (syncRev).
let syncRev = 0;
const moved = (code, rev) => code !== store.dd_family || rev !== syncRev || practice();
function resetSync(){ clearTimeout(syncTimer); clearTimeout(retryTimer); syncRev++; familyErr = 0; }
// Practice / stage mode (24 Dec): nothing is saved online and nothing is loaded from online,
// so a practice tick or a switched-off bell on the laptop never reaches Dadaji's phone at home.
const practice = () => store.dd_stage === "1";
function setPractice(on){
  resetSync();
  store.dd_stage = on ? "1" : "";
  if(!on && store.dd_family){ store.dd_dirty = ""; store.dd_synced = "0"; pullFamily(); } // forget the practice: the real list comes back from online
  markPractice(); drawFamily();
  toast(on ? "Practice mode: nothing is saved online, and the bell does not ring by itself." : store.dd_family ? "Practice over. The real list is loading from online." : "Practice over.");
}
function markPractice(){ const c = document.getElementById("stageChip"); if(c) c.style.display = practice() ? "inline-block" : "none"; }
function syncSoon(){
  if(practice()) return;
  if(!store.dd_family){ if(!meds.length) return; store.dd_family = newCode(); }
  syncRev++; store.dd_dirty = "1"; clearTimeout(syncTimer); syncTimer = setTimeout(pushFamily, 1500); drawFamily();
}
async function pushFamily(){
  const code = store.dd_family, rev = syncRev;
  if(!code || !store.dd_dirty || syncing || practice()) return; syncing = true; clearTimeout(retryTimer);
  let again = 1500;
  try{ const d = await familyCall({op:"save", code, data: familyData()}, 15000);
    if(code === store.dd_family){ store.dd_synced = d.at; familyErr = 0; if(rev === syncRev) store.dd_dirty = ""; } }
  catch(e){ if(!moved(code, rev)){ familyErr = e.status || -1; again = e.status === 400 || e.status === 413 ? 0 : e.status === 503 ? 120000 : 20000; } }
  finally{ syncing = false; clearTimeout(retryTimer); if(again && store.dd_family && store.dd_dirty) retryTimer = setTimeout(pushFamily, again); drawFamily(); }
}
function useFamilyData(d){
  const photos = Object.fromEntries(meds.map((x)=>[x.id, x.photo]));
  meds = (d.meds||[]).filter((m)=>m && m.id && m.name).map((m)=>({...m, photo: photos[m.id]})); store.dd_meds = JSON.stringify(meds);
  if(d.bell && typeof saveBell === "function") saveBell(d.bell, true);
  if(d.taken && typeof taken !== "undefined"){ taken = d.taken; store.dd_taken = JSON.stringify(taken); }
  if(d.who){ who = store.dd_who = d.who; if($("#who")) $("#who").value = who; }
  store.dd_seeded = 1; store.dd_sample = "0";
  if(typeof refreshAll === "function") refreshAll();
  if(screen === "setup"){ drawSetTT(); drawBells(); }
}
// Get the newest list from online, unless this phone has changes that are not saved yet (then this phone wins).
async function pullFamily(){
  if(!store.dd_family || practice()) return;
  if(store.dd_dirty) return pushFamily();
  const code = store.dd_family, rev = syncRev;
  try{ const d = await familyCall({op:"load", code}, 15000);
    if(!moved(code, rev) && d.at > Number(store.dd_synced || 0)){ useFamilyData(d.data); store.dd_synced = d.at; }
  }catch(e){ if(!moved(code, rev) && e.status === 404 && meds.length) syncSoon(); }
  drawFamily();
}
// ---------- joining a family: one screen that always says what is happening and what to do next ----------
let joinRun = 0; // closing the screen, or a newer scan, makes older answers stay silent
function endScan(){
  if($("#joinScan").style.display === "none") return;
  $("#joinScan").style.display = "none"; stopCam();
  if(screen === "scan") startCam($("#v1")); else if($("#add").style.display !== "none") startCam($("#v2"));
}
function joinShow(html, buttons){
  endScan(); $("#joinMsg").innerHTML = html;
  const row = $("#joinButtons"); row.innerHTML = "";
  for(const [label, run, cls] of buttons || []){ const b = document.createElement("button"); b.textContent = label; b.className = cls || "full"; b.onclick = run; row.appendChild(b); }
  $("#joinBox").style.display = "flex";
  const first = row.querySelector("button"); if(first) first.focus();
}
function joinClose(){
  joinRun++; endScan(); $("#joinBox").style.display = "none";
}
const listWords = () => `${meds.length} medicine${meds.length === 1 ? "" : "s"} for ${esc(who)}`;
function showList(){ joinClose(); go("scan"); }
function joinDone(title, undo){
  joinShow(`<b class="jt ok-t">✅ ${title}</b><p><b>${listWords()}</b> on this phone.</p><p class="small">A change on one phone reaches the other when the app is opened there.</p>`,
    [["👀 Show the medicines", showList, "big"], ...(undo ? [["✖ Not my family? Remove them", undo]] : [])]);
}
async function joinFamily(code){
  code = String(code||"").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const run = ++joinRun, ok = ["OK", joinClose, "big"];
  if(code.length !== 12) return joinShow(`<b class="jt">⚠ That code is not complete</b><p>A family code has 12 letters and numbers. Check it and try again.</p>`, [ok]);
  if(practice()) return joinShow(`<b class="jt">🎭 Practice mode is on</b><p>Nothing is loaded from online in practice mode. Leave practice mode in ⚙️ Setup, then scan again.</p>`, [ok]);
  joinShow(`<b class="jt"><span class="spin"></span> Connecting…</b><p>Getting the family's medicines. Please wait.</p>`, [["Cancel", joinClose]]);
  let d;
  try{ d = await familyCall({op:"load", code}, 15000); }
  catch(e){
    if(run !== joinRun) return;
    if(e.status === 400) return joinShow(`<b class="jt">⚠ Check the code</b><p>That is not a family code. It never has the letters O or I, or the numbers 0 or 1.</p>`, [ok]);
    if(e.status === 503) return joinShow(`<b class="jt">⚠ Online saving is off</b><p>The list cannot be loaded right now. Nothing on this phone has changed.</p>`, [ok]);
    if(e.status === 404) return joinShow(`<b class="jt">⚠ Nothing found for this code</b><p>On the first phone press <b>📲 Show family QR</b> again, wait for the square, and scan that one.</p>`, [ok]);
    return joinShow(`<b class="jt">⚠ Could not connect</b><p>Check the internet (Wi-Fi or mobile data) on this phone, then try again. Nothing on this phone has changed.</p>`, [["🔄 Try again", () => joinFamily(code), "big"], ["Cancel", joinClose]]);
  }
  if(run !== joinRun) return;
  if(store.dd_family === code){
    if(!store.dd_dirty && d.at > Number(store.dd_synced || 0)){ useFamilyData(d.data); store.dd_synced = d.at; }
    return joinDone("This phone is already connected");
  }
  const connect = () => {
    resetSync(); store.dd_family = code; store.dd_dirty = "";
    useFamilyData(d.data); store.dd_synced = d.at; drawFamily();
  };
  if(meds.length || store.dd_family){
    const theirs = (d.data.meds || []).length;
    return joinShow(`<b class="jt">Replace the list on this phone?</b><p>This phone has <b>${listWords()}</b>. The family's list has <b>${theirs} medicine${theirs === 1 ? "" : "s"}</b> for ${esc(d.data.who || who)}.</p><p class="small">Joining removes this phone's list and shows the family's list.</p>`,
      [["✔ Replace and connect", () => { connect(); joinDone("Connected!"); }, "big"], ["Keep my list", joinClose]]);
  }
  // An empty phone has nothing to lose, so it connects at once, with a way back.
  const before = {who, bell: typeof bellCfg !== "undefined" ? JSON.parse(JSON.stringify(bellCfg)) : null, taken: typeof taken !== "undefined" ? taken : {}};
  connect();
  joinDone("Connected!", () => {
    resetSync(); store.dd_family = ""; store.dd_synced = ""; store.dd_dirty = "";
    meds = []; store.dd_meds = "[]"; taken = before.taken; store.dd_taken = JSON.stringify(taken);
    if(before.bell) saveBell(before.bell, true); who = store.dd_who = before.who; $("#who").value = who;
    drawFamily(); refreshAll(); joinClose(); go("scan"); toast("Removed. This phone is empty again.");
  });
}
// Scan the other phone's QR with this app's own camera (the phone's camera app works too).
async function scanFamilyQr(){
  if(practice()) return joinFamily("000000000000"); // says why
  const run = ++joinRun;
  if(typeof live !== "undefined" && live) stopLive();
  joinShow(`<p><span class="spin"></span> Starting the camera…</p>`, [["Cancel", joinClose]]);
  $("#joinScan").style.display = "block";
  const video = $("#v4"), say = (t) => { if($("#joinMsg").innerHTML !== t) $("#joinMsg").innerHTML = t; };
  await loadScript(CDN.read);
  if(run !== joinRun) return;
  if(!window.jsQR){ $("#joinScan").style.display = "none"; return say(`<p>⚠ No internet: the scanner could not load. Use the phone's camera app on the QR instead, or try again.</p>`); }
  const started = await startCam(video); // if it fails, the camera box says why and has its own Try again button
  if(run !== joinRun) return;
  if(!started) say(`<p>⚠ The camera did not start. You can also use the phone's camera app on the QR.</p>`);
  const canvas = document.createElement("canvas");
  (function look(){
    if(run !== joinRun) return;
    if(video.videoWidth && stream){
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      const g = canvas.getContext("2d", {willReadFrequently:true}); g.drawImage(video, 0, 0);
      const hit = jsQR(g.getImageData(0,0,canvas.width,canvas.height).data, canvas.width, canvas.height);
      const m = hit && hit.data.match(/#family=([A-Za-z0-9-]+)/);
      if(m){ joinClose(); return joinFamily(m[1]); }
      say(hit && hit.data ? `<p>⚠ That is a different QR. Scan the one from <b>📲 Show family QR</b>.</p>` : `<p>🔍 Looking for the QR…</p>`);
    }
    setTimeout(look, 250);
  })();
}
// ---------- showing this family's QR ----------
let qrTimer = null, codeTimer = null, qrRun = 0;
const SECRET_SECONDS = 20; // the screen may be seen by others (on stage: by the hall's cameras), and the code opens the list
function hideFamilySecrets(){
  qrRun++; clearInterval(qrTimer); clearTimeout(codeTimer);
  $("#familyQr").innerHTML = ""; $("#familyCode").textContent = "•••• •••• ••••"; $("#familyLink").disabled = false; drawFamily();
}
// The other phone can only load what is already online, so save (or check) first.
async function saveForSharing(){
  if(!store.dd_family){ store.dd_family = newCode(); store.dd_dirty = "1"; }
  clearTimeout(syncTimer);
  if(!store.dd_dirty){
    const code = store.dd_family, rev = syncRev;
    try{ const d = await familyCall({op:"load", code}, 15000); if(!moved(code, rev) && d.at > Number(store.dd_synced || 0)){ useFamilyData(d.data); store.dd_synced = d.at; } return true; }
    catch(e){ if(e.status !== 404 || moved(code, rev)) return false; store.dd_dirty = "1"; }
  }
  for(let i = 0; syncing && i < 75; i++) await new Promise((r)=>setTimeout(r, 200));
  await pushFamily();
  return !store.dd_dirty;
}
async function showFamilyQr(){
  hideFamilySecrets();
  const run = qrRun, box = $("#familyQr"), btn = $("#familyLink");
  const failed = (text) => { btn.disabled = false; box.innerHTML = `<p class="practice">⚠ ${text}</p>`; };
  btn.disabled = true; box.innerHTML = `<p><span class="spin"></span> Saving the list online…</p>`;
  const saved = await saveForSharing(); drawFamily(); if(run !== qrRun) return;
  if(!saved) return failed(familyErr === 503 ? "Online saving is not switched on yet, so there is no QR. Use Save to a file below." : "Could not save the list online. Check the internet, then press Show family QR again.");
  await loadScript(CDN.qr); if(run !== qrRun) return;
  if(!window.qrcode) return failed("No internet: the QR could not be made. Check the internet, then press Show family QR again.");
  const q = qrcode(0, "M"); q.addData(location.origin + "/#family=" + store.dd_family, "Byte"); q.make();
  $("#toast").style.display = "none"; // a message bubble must not cover the square
  let left = SECRET_SECONDS;
  box.innerHTML = `<p><b>✅ Ready. Now take the other phone:</b></p><ol class="steps"><li>Open its <b>Camera</b>.</li><li>Point it at this square.</li><li>Tap the link that appears.</li></ol><p class="small">It connects and shows <b>✅ Connected</b>.</p><div class="qrbox">${q.createSvgTag({cellSize:5, margin:2, scalable:true})}</div><p class="small">Hides in <b id="qrLeft">${left}</b> seconds, to keep it private.</p>`;
  btn.disabled = false;
  box.scrollIntoView({behavior:"smooth", block:"nearest"});
  qrTimer = setInterval(() => {
    if(--left > 0){ $("#qrLeft").textContent = left; return; }
    clearInterval(qrTimer); box.innerHTML = `<p class="small">QR hidden. Press <b>📲 Show family QR</b> to see it again.</p>`;
  }, 1000);
}
function drawFamily(){
  if(!$("#familyState")) return;
  const c = store.dd_family, p = practice();
  $("#familyState").textContent = p ? "Practice mode: the family QR is off."
    : !c && !meds.length ? "First add a medicine here. Then show the QR to the other phone. If the family already has a list, scan their QR instead."
    : (!c ? "" : !store.dd_dirty ? "✔ Saved online. " : familyErr === 503 ? "⚠ Online saving is not switched on yet. The medicines are safe on this phone. " : familyErr ? "⏳ Not saved online yet (no internet?). It tries again by itself. " : "⏳ Saving… ")
      + "The other phone scans one QR and gets the same medicines. Only show it to your family.";
  if(p || (!c && !meds.length)) $("#familyLink").disabled = true; else if(!$("#familyQr .spin")) $("#familyLink").disabled = false;
  $("#familyCodeRow").style.display = c ? "" : "none";
  $("#familyForget").style.display = c ? "" : "none";
  $("#practiceOn").style.display = p ? "" : "none";
  $("#practiceBtn2").style.display = p ? "none" : "";
}
function confirmTwice(b){ if(b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = "Tap again to stop"; setTimeout(()=>{ delete b.dataset.sure; b.textContent = "✖ Stop on this phone"; }, 4000); return false; }
$("#familyLink").onclick = showFamilyQr;
$("#familyScan").onclick = () => { unlock(); scanFamilyQr(); };
$("#familyOpen").onclick = () => joinFamily($("#familyIn").value);
$("#familyShow").onclick = () => { if(!store.dd_family) return; $("#familyCode").textContent = niceCode(store.dd_family); clearTimeout(codeTimer);
  codeTimer = setTimeout(() => { $("#familyCode").textContent = "•••• •••• ••••"; }, SECRET_SECONDS * 1000); };
$("#familyForget").onclick = () => { const b = $("#familyForget"); if(!confirmTwice(b)) return; delete b.dataset.sure; b.textContent = "✖ Stop on this phone"; resetSync(); store.dd_family = ""; store.dd_synced = ""; store.dd_dirty = ""; hideFamilySecrets(); toast("This phone no longer saves online. The medicines stay on this phone."); };
$("#practiceBtn").onclick = () => setPractice(false);
$("#practiceBtn2").onclick = () => { hideFamilySecrets(); setPractice(true); };
function checkFamilyLink(){
  const m = location.hash.match(/#family=([A-Za-z0-9-]+)/); if(!m) return false;
  history.replaceState(null, "", location.pathname);
  joinFamily(m[1]);
  return true;
}
addEventListener("hashchange", checkFamilyLink); // the app may already be open in the tab the camera uses
addEventListener("online", () => { if(store.dd_dirty) pushFamily(); });
markPractice();
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") pullFamily(); });
