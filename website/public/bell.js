// DAWAI DOST - the bell (reminders), 19 Dec 2026.
// At each dose time the app rings, shows the medicines on the whole screen, says them in Hindi
// and asks "क्या आपने दवाई ले ली?". "Haan" (said or tapped) ticks them; "10 minute baad" rings again.
// A web page can only ring while it is open (even in the background). For alarms when the app is
// closed, Setup makes a calendar file: the phone's own calendar then rings at the same times.

const BELL_DEFAULT = {Morning:"08:00", Afternoon:"13:30", Evening:"18:00", Night:"21:00"};
let bellCfg = (()=>{ try{ const b = JSON.parse(store.dd_bell || "null"); if(b && b.t) return {on: b.on !== false, t: {...BELL_DEFAULT, ...b.t}}; }catch(e){} return {on:true, t:{...BELL_DEFAULT}}; })();
function saveBell(b, quiet){ bellCfg = {on: b.on !== false, t: {...BELL_DEFAULT, ...(b.t||{})}}; store.dd_bell = JSON.stringify(bellCfg); if(!quiet && typeof syncSoon === "function") syncSoon(); }
let rung = JSON.parse(store.dd_rung || "{}");       // {"2027-01-08|Morning": time it rang, or "snooze until" ms}
const keepRung = () => store.dd_rung = JSON.stringify(rung);
const toMin = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; };

// "दोपहर 13:30" for the top card: the next bell that has medicines.
function nextBell(){
  if(!bellCfg.on) return "";
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), rows = plan(meds, taken);
  for(const s of SLOTS) if(toMin(bellCfg.t[s]) > mins && rows.some((r)=>r.slot === s && !r.at && !r.expired)) return SLOT_HI[s] + " " + bellCfg.t[s];
  return "";
}

// ---------- the sound: a soft two-tone bell made in the browser (no file to download) ----------
let bellCtx = null, bellLoop = null;
function ding(){
  try{
    bellCtx = bellCtx || new AudioContext(); if(bellCtx.state === "suspended") bellCtx.resume();
    const t0 = bellCtx.currentTime;
    [[880, 0], [660, 0.35], [880, 0.7]].forEach(([f, at]) => {
      const o = bellCtx.createOscillator(), g = bellCtx.createGain();
      o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(bellCtx.destination);
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.6, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.32);
      o.start(t0 + at); o.stop(t0 + at + 0.34);
    });
  }catch(e){}
  try{ navigator.vibrate && navigator.vibrate([300, 150, 300]); }catch(e){}
}
function stopDing(){ clearInterval(bellLoop); bellLoop = null; }
document.addEventListener("pointerdown", () => { try{ bellCtx = bellCtx || new AudioContext(); bellCtx.resume(); }catch(e){} }, {once:true});

// ---------- ringing ----------
let ringing = null;
function ring(slot, rows, demo){
  if(ringing) return;
  rows = [...rows].sort((p,q)=>(q.m.food==="Before food")-(p.m.food==="Before food")); // before-food medicines first
  ringing = {slot, rows, demo, rounds:0};
  $("#bellTitle").textContent = `${who}, ${SLOT_HI[slot]} की दवा का समय!`;
  $("#bellList").innerHTML = rows.map((r)=>`<div class="bellmed"><b>${esc(r.m.name)}</b><span>${esc([foodAt(r.m, slot), DOSE_EN[r.m.dose]].filter(Boolean).join(" · "))}</span></div>`).join("");
  $("#bellHeard").textContent = "";
  $("#bell").style.display = "flex";
  if(document.hidden) notify(slot, rows);
  const speak = `${who}, ${SLOT_HI[slot]} की दवा का समय हो गया। ` + rows.map((r)=>[r.m.name, foodAt(r.m, slot)].filter(Boolean).join(" ")).join(", ") + "। " + ASK_TAKEN;
  const round = async () => {
    if(!ringing) return; ringing.rounds++;
    ding(); await new Promise((d)=>setTimeout(d, 1300)); if(!ringing) return; ding(); await new Promise((d)=>setTimeout(d, 1300)); if(!ringing) return;
    await say(speak); if(!ringing) return;
    listenYesNo($("#bell"), (ans)=>{ if(ans === "yes") bellYes(); else bellLater(true); });
    if(ringing.rounds < 3) ringing.again = setTimeout(round, 45000); // no answer: ring again, three times at most
    else ringing.again = setTimeout(()=>{ endRing(); drawToday(); }, 60000); // still no answer: close, so the next dose time can ring (the top card still shows what is left)
  };
  round();
}
function endRing(){ if(!ringing) return; clearTimeout(ringing.again); stopDing(); stopListening(); $("#bell").style.display = "none"; ringing = null; }
function bellYes(){
  if(!ringing) return; const {slot, rows, demo} = ringing;
  const done = rows.map((r)=>tick(meds, taken, r.m.id, slot, who)).filter((r)=>r.ok);
  keepTaken(); rung[dayKey() + "|" + slot] = "done"; keepRung(); endRing(); drawToday();
  say(done.length ? `शाबाश ${who}! ${SLOT_HI[slot]} की दवा लिख ली।` : `ठीक है ${who}।`);
  toast(done.length ? "✔ " + done.map((r)=>r.medicine).join(", ") : "OK");
  if(demo) setTimeout(()=>toast("This was the test bell. It rings by itself at the times set in Setup."), 3500);
}
function bellLater(spoken){
  if(!ringing) return; const {slot} = ringing;
  rung[dayKey() + "|" + slot] = Date.now() + 10 * 60000; keepRung(); endRing();
  say(`ठीक है ${who}, मैं दस मिनट बाद फिर याद दिलाऊँगा।`);
}
$("#bellYes").onclick = () => { unlock(); bellYes(); };
$("#bellLater").onclick = () => { unlock(); bellLater(false); };

// A notification when the page is in the background (needs the person's OK once, asked in Setup).
async function notify(slot, rows){
  try{
    if(!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    const body = rows.map((r)=>r.m.name).join(", ") + " · क्या आपने दवाई ले ली?";
    if(reg) reg.showNotification(`💊 ${SLOT_HI[slot]} की दवा का समय`, {body, tag:"dawai-" + slot, renotify:true, requireInteraction:true});
    else new Notification(`💊 ${SLOT_HI[slot]} की दवा का समय`, {body});
  }catch(e){}
}

// Every 20 seconds: has a bell time come, with medicines not yet taken? Ring once (or after a snooze).
// A phone opened for the first time today does not ring at once for a time that had already passed.
function checkBell(){
  if(!bellCfg.on || ringing || !$("#bell")) return;
  if(store.dd_stage === "1") return; // practice / stage mode: never takes over the screen by itself
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), rows = plan(meds, taken);
  for(const s of SLOTS){
    const at = toMin(bellCfg.t[s]); if(mins < at || mins > at + 180) continue;  // ring for up to 3 hours after the time
    const born = new Date(+store.dd_new || 0); if(dayKey(born) === dayKey() && born.getHours() * 60 + born.getMinutes() > at) continue;
    const k = dayKey() + "|" + s, r = rung[k];
    if(r === "done" || (typeof r === "number" && Date.now() < r) || r === "rang") continue;
    const left = rows.filter((x)=>x.slot === s && !x.at && !x.expired); if(!left.length) continue;
    for(const old of Object.keys(rung)) if(!old.startsWith(dayKey())) delete rung[old];
    rung[k] = typeof r === "number" ? "rang" : "rang"; keepRung();
    return ring(s, left, false);
  }
}
setInterval(checkBell, 20000); setTimeout(checkBell, 4000);
setInterval(()=>{ if($("#scan").classList.contains("on") && !ringing) drawToday(); }, 60000); // the clock on the top card

// Try mode: ring at once with the medicines due now (or the next ones), so a judge hears it.
function demoRing(){
  unlock();
  const rows = plan(meds, taken), s = slotNow();
  let slot = s, left = rows.filter((r)=>r.slot === s && !r.at && !r.expired);
  if(!left.length){ const n = SLOTS.find((x)=>rows.some((r)=>r.slot === x && !r.at && !r.expired)); if(n){ slot = n; left = rows.filter((r)=>r.slot === n && !r.at && !r.expired); } }
  if(!left.length) return toast("All medicines are ticked for today. Press ↺ Start fresh to try again.");
  ring(slot, left, true);
}

// ---------- Setup: bell times, test, calendar ----------
function drawBells(){
  $("#bellOn").checked = bellCfg.on;
  $("#bells").innerHTML = SLOTS.map((s)=>`<label class="bellt"><span>${SLOT_HI[s]}</span><input type="time" data-bell="${s}" value="${bellCfg.t[s]}"></label>`).join("");
}
$("#bells").onchange = (e) => { const s = e.target.dataset.bell; if(!s || !e.target.value) return; bellCfg.t[s] = e.target.value; saveBell(bellCfg); toast("🔔 " + SLOT_HI[s] + " " + e.target.value); };
$("#bellOn").onchange = async (e) => {
  bellCfg.on = e.target.checked; saveBell(bellCfg);
  if(bellCfg.on && "Notification" in window && Notification.permission === "default"){ try{ await Notification.requestPermission(); }catch(x){} }
  toast(bellCfg.on ? "🔔 Bells on" : "Bells off");
};
$("#bellTest").onclick = () => { demoRing(); };
// A calendar file: one alarm a day per time (weekly medicines on their own day). Works with no internet.
$("#bellCal").onclick = () => {
  const pad = (n) => String(n).padStart(2, "0"), d = new Date(), day = `${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}`;
  const BY = ["SU","MO","TU","WE","TH","FR","SA"], ev = [];
  const icsText = (t) => String(t).replace(/[\\;,]/g, (c)=>"\\" + c);
  for(const s of SLOTS){
    const all = meds.filter((m)=>(m.when||[]).includes(s));
    const groups = [{rule:"FREQ=DAILY", list:all.filter(daily)}, ...[0,1,2,3,4,5,6].map((i)=>({rule:"FREQ=WEEKLY;BYDAY=" + BY[i], list:all.filter((m)=>!daily(m) && m.days.includes(i))}))];
    for(const g of groups){ if(!g.list.length) continue;
      const [h, mi] = bellCfg.t[s].split(":");
      ev.push(["BEGIN:VEVENT", `UID:dawai-${s}-${g.rule.replace(/\W/g,"")}-${day}@dawai-dost`, `DTSTAMP:${day}T000000Z`, `DTSTART:${day}T${h}${mi}00`, `DURATION:PT15M`, `RRULE:${g.rule}`,
        `SUMMARY:${icsText("💊 " + SLOT_HI[s] + " की दवा: " + g.list.map((m)=>m.name).join(", "))}`,
        `DESCRIPTION:${icsText(g.list.map((m)=>m.name + " - " + whenText(m)).join(" | ") + " | क्या आपने दवाई ले ली? (Dawai Dost)")}`,
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(SLOT_HI[s] + " की दवा का समय")}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"].join("\r\n"));
    }
  }
  if(!ev.length) return toast("No medicine has a time yet.");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dawai Dost//EN", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], {type:"text/calendar"})); a.download = "dawai-dost-alarms.ics"; document.body.appendChild(a); a.click(); a.remove();
  toast("📅 Open the file to add " + ev.length + " daily alarms to the phone's calendar.");
};
if("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(()=>{});
drawToday();
