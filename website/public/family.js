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
async function familyCall(body){
  const r = await fetch("/api/family", {method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify(body)});
  const d = await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(d.error || "failed"), {status: r.status}); return d;
}
// Save a moment after the last change. If the internet is off, try again when it comes back.
let syncTimer = null, syncing = false, familyErr = 0;
// Practice / stage mode (24 Dec): nothing is saved online and nothing is loaded from online,
// so a practice tick or a switched-off bell on the laptop never reaches Dadaji's phone at home.
const practice = () => store.dd_stage === "1";
function setPractice(on){
  store.dd_stage = on ? "1" : "";
  if(!on && store.dd_family){ store.dd_dirty = ""; store.dd_synced = "0"; pullFamily(); } // forget the practice: the real list comes back from online
  markPractice(); drawFamily();
  toast(on ? "Practice mode: nothing is saved online, and the bell does not ring by itself." : store.dd_family ? "Practice over. The real list is loading from online." : "Practice over.");
}
function markPractice(){ const c = document.getElementById("stageChip"); if(c) c.style.display = practice() ? "inline-block" : "none"; }
function syncSoon(){
  if(practice()) return;
  if(!store.dd_family){ if(!meds.length) return; store.dd_family = newCode(); }
  store.dd_dirty = "1"; clearTimeout(syncTimer); syncTimer = setTimeout(pushFamily, 1500); drawFamily();
}
async function pushFamily(){
  if(!store.dd_family || syncing || practice()) return; syncing = true;
  try{ const d = await familyCall({op:"save", code: store.dd_family, data: familyData()}); store.dd_synced = d.at; store.dd_dirty = ""; familyErr = 0; }
  catch(e){ familyErr = e.status || -1; if(e.status !== 400 && e.status !== 413) setTimeout(pushFamily, e.status === 503 ? 120000 : 20000); }
  finally{ syncing = false; drawFamily(); }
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
  try{ const d = await familyCall({op:"load", code: store.dd_family});
    if(d.at > Number(store.dd_synced || 0)){ useFamilyData(d.data); store.dd_synced = d.at; }
  }catch(e){ if(e.status === 404 && meds.length) syncSoon(); }
  drawFamily();
}
async function openFamily(code){
  code = String(code||"").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if(code.length !== 12) return toast("The family code has 12 letters and numbers.");
  toast("⏳ Opening the family's medicines…");
  try{ const d = await familyCall({op:"load", code}); store.dd_family = code; useFamilyData(d.data); store.dd_synced = d.at; store.dd_dirty = "";
    toast(`Opened ${meds.length} medicines for ${who}.`); }
  catch(e){ toast(e.status === 404 ? "No medicines are saved with that code." : "Could not reach the internet. Try again."); }
  drawFamily();
}
function drawFamily(){
  const box = $("#familyBox"); if(!box) return;
  const c = store.dd_family;
  box.innerHTML = c
    ? `<p>Family code: <b class="code" id="familyCode">•••• •••• ••••</b> <button id="familyShow" class="codeshow">👁 Show</button></p><p class="small">${!store.dd_dirty ? "✔ Saved online" : familyErr === 503 ? "⚠ Online saving is not switched on yet. The medicines are safe on this phone" : familyErr ? "⏳ Not saved online yet (no internet?). It tries again by itself" : "⏳ Saving…"}. On any other phone or laptop: open Dawai Dost → Setup → type this code. Keep it private: whoever has it can see the medicines.</p>
       <div class="row two"><button id="familyLink">🔗 Show as QR code</button><button id="familyForget">✖ Stop on this phone</button></div><div id="familyQr"></div>`
    : `<p class="small">Saved online as soon as you add a medicine. You get a family code to open the same list on any phone or laptop.</p>`;
  box.insertAdjacentHTML("afterbegin", practice()
    ? `<p class="practice">🎭 <b>Practice mode is on.</b> Ticks and changes stay on this device only and are not saved online. Leaving it brings back the real list from online.</p><button id="practiceBtn">✔ Leave practice mode</button>`
    : "");
  box.insertAdjacentHTML("beforeend", `<button id="practiceBtn2" class="small" style="margin-top:8px;${practice() ? "display:none" : ""}">🎭 Practice / stage mode (nothing saved online, no auto bell)</button>`);
  if($("#practiceBtn")) $("#practiceBtn").onclick = () => setPractice(false);
  $("#practiceBtn2").onclick = () => setPractice(true);
  box.insertAdjacentHTML("beforeend", `<div class="row two" style="margin-top:8px"><input id="familyIn" placeholder="Family code" autocomplete="off" autocapitalize="characters"><button id="familyOpen">📥 Open</button></div>`);
  $("#familyOpen").onclick = () => openFamily($("#familyIn").value);
  if(c){
    // Hidden by default: on stage the screen is seen by the hall's cameras, and the code opens the list.
    $("#familyShow").onclick = () => { $("#familyCode").textContent = niceCode(c); clearTimeout(window.familyHide);
      window.familyHide = setTimeout(() => { const e = $("#familyCode"); if(e) e.textContent = "•••• •••• ••••"; const q = $("#familyQr"); if(q) q.innerHTML = ""; }, 20000); };
    $("#familyLink").onclick = async () => { clearTimeout(window.familyHide); window.familyHide = setTimeout(() => { const q = $("#familyQr"); if(q) q.innerHTML = ""; const e = $("#familyCode"); if(e) e.textContent = "•••• •••• ••••"; }, 20000); await loadScript(CDN.qr); if(!window.qrcode) return toast("No internet: the code maker could not load.");
      const q = qrcode(0, "M"); q.addData(location.origin + "/#family=" + c, "Byte"); q.make();
      $("#familyQr").innerHTML = `<div class="qrbox">${q.createSvgTag({cellSize:5, margin:2, scalable:true})}</div><p class="small">Scan with the other phone's camera.</p>`; };
    $("#familyForget").onclick = () => { if(!confirmTwice($("#familyForget"))) return; store.dd_family = ""; store.dd_synced = ""; store.dd_dirty = ""; drawFamily(); toast("This phone no longer saves online. The medicines stay on this phone."); };
  }
}
function confirmTwice(b){ if(b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = "Tap again to stop"; setTimeout(()=>{ delete b.dataset.sure; drawFamily(); }, 4000); return false; }
function checkFamilyLink(){
  const m = location.hash.match(/#family=([A-Za-z0-9-]+)/); if(!m) return false;
  history.replaceState(null, "", location.pathname);
  const bar = $("#shareBar"); bar.style.display = "block";
  bar.innerHTML = `☁️ Open the family's medicines saved online on this device? <button id="famYes">✔ Yes, open them</button> <button id="famNo">No</button>`;
  $("#famYes").onclick = async () => { bar.style.display = "none"; await openFamily(m[1]); go("scan"); };
  $("#famNo").onclick = () => { bar.style.display = "none"; };
  return true;
}
addEventListener("online", () => { if(store.dd_dirty) pushFamily(); });
markPractice();
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") pullFamily(); });
