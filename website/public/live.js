// DAWAI DOST - screen 4 "Aaj" (today): the timetable, the "Li" ticks, and talking to Dawai Dost.
// The rules are in talk.js. This file draws the screen and runs the live voice.
let taken = JSON.parse(localStorage.dd_taken || "{}");
const keepTaken = () => localStorage.dd_taken = JSON.stringify(taken);

// ---------- the timetable ----------
function drawToday(){
  const rows = plan(meds, taken), s = slotNow();
  $("#todayWhen").textContent = "अभी: " + SLOT_HI[s] + " · " + new Date().toLocaleDateString("hi-IN", {weekday:"long", day:"numeric", month:"long"});
  $("#tt").innerHTML = rows.length ? SLOTS.map((slot)=>{
    const r = rows.filter((x)=>x.slot===slot); if(!r.length) return "";
    return `<div class="slot ${slot===s?"now":""}"><b>${SLOT_HI[slot]} · ${slot}</b>${r.map((x)=>`<div class="ttrow ${x.at?"done":""} ${x.expired?"exp":""}"><span>${esc(x.m.name)} <span class="small">${esc(x.m.strength||"")}</span>${x.expired?` <span class="chip bad">EXPIRED</span>`:""}</span>${x.expired ? `<span class="small">मत लीजिए</span>` : `<button data-tick="${x.m.id}" data-slot="${slot}">${x.at ? "✔ Li · "+x.at : "Li ✔"}</button>`}</div>`).join("")}</div>`;
  }).join("") : `<p class="small">No medicine has a time yet. Choose times below (or when you add a medicine).</p>`;
  $("#times").innerHTML = meds.map((m)=>`<div class="ttrow"><span>${esc(m.name)}</span><span class="pick">${SLOTS.map((t)=>`<button type="button" data-med="${m.id}" data-t="${t}" class="${(m.when||[]).includes(t)?"sel":""}">${SLOT_HI[t]}</button>`).join("")}</span></div>`).join("") || `<p class="small">Almaari is empty.</p>`;
}
$("#tt").onclick = (e) => {
  const b = e.target.closest("button[data-tick]"); if(!b) return; unlock();
  const id = b.dataset.tick, slot = b.dataset.slot, day = taken[dayKey()] || {};
  if(day[id+"|"+slot]){ untick(taken, id, slot); keepTaken(); drawToday(); return toast("Tick removed"); }
  const r = tick(meds, taken, id, slot, who); keepTaken(); drawToday(); say(r.say);
};
$("#times").onclick = (e) => {
  const b = e.target.closest("button[data-med]"); if(!b) return;
  const m = meds.find((x)=>x.id===b.dataset.med), t = b.dataset.t; m.when = m.when || [];
  m.when = m.when.includes(t) ? m.when.filter((x)=>x!==t) : SLOTS.filter((x)=>x===t || m.when.includes(x));
  keep(); drawToday();
};
// Offline buttons: same rules, no internet, the phone's own voice if nothing is saved.
$("#askDue").onclick = () => { unlock(); const t = answerDue(meds, taken, who); show(t); say(t); };
$("#askLeft").onclick = () => { unlock(); const t = answerLeft(meds, taken, who); show(t); say(t); };
$("#askExp").onclick = () => { unlock(); const t = answerExpired(meds, who); show(t); say(t); };
function show(t){ $("#answer").textContent = t; $("#answer").style.display = "block"; }

// ---------- live voice (OpenAI GPT-Live over WebRTC) ----------
let live = null;
function liveLog(who_, text){
  const box = $("#chat"); box.style.display = "block";
  let last = box.lastElementChild;
  if(!last || last.dataset.who !== who_){ last = document.createElement("div"); last.dataset.who = who_; last.className = "line " + who_; box.appendChild(last); }
  last.textContent += text; box.scrollTop = box.scrollHeight;
}
function liveNote(text){ const d = document.createElement("div"); d.className = "line note"; d.textContent = text; $("#chat").style.display = "block"; $("#chat").appendChild(d); }

// The voice AI asks; our rules answer. Nothing else can change the timetable.
function runTool(name, args){
  if(name === "get_today_status") return todayFacts(meds, taken, who);
  if(name === "mark_dose_taken"){ const r = tick(meds, taken, args.medicine_id, args.slot, who); keepTaken(); drawToday(); liveNote((r.ok ? "✔ " : "✋ ") + r.say); return r; }
  return {ok:false, reason:"unknown_tool"};
}

async function startLive(){
  if(live) return stopLive();
  unlock();
  const btn = $("#talk"); btn.disabled = true; btn.textContent = "⏳ Jud raha hoon…";
  $("#chat").innerHTML = "";
  try{
    const mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}});
    const pc = new RTCPeerConnection();
    const speaker = new Audio(); speaker.autoplay = true;
    pc.ontrack = (e) => { speaker.srcObject = e.streams[0]; };
    mic.getTracks().forEach((t)=>pc.addTrack(t, mic));
    const dc = pc.createDataChannel("oai-events");
    live = {pc, dc, mic, speaker, done:new Set(), outputs:[], itemType:"response.item.create"};
    dc.onmessage = (m) => { let ev; try{ ev = JSON.parse(m.data); }catch(e){ return; } onEvent(ev); };
    dc.onopen = () => { btn.disabled = false; btn.textContent = "⏹️ Baat band karo"; btn.classList.add("on"); liveNote("🎙️ बोलिए… जैसे: \"मैंने BP की गोली ले ली\" या \"अभी कौन सी दवा लेनी है?\""); };
    pc.onconnectionstatechange = () => { if(["failed","closed","disconnected"].includes(pc.connectionState)) stopLive(); };
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const r = await fetch("/api/live", {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({sdp:offer.sdp, who, shelf:meds.map((m)=>({id:m.id, name:m.name}))})});
    const data = await r.json();
    if(!r.ok || !data.sdp) throw new Error(data.error || "could not start");
    await pc.setRemoteDescription({type:"answer", sdp:data.sdp});
    live.model = data.model;
    live.timer = setTimeout(()=>{ liveNote("⏱️ 3 minutes over. Press the button to talk again."); stopLive(); }, 180000); // keeps the cost small
  }catch(e){
    stopLive();
    liveNote("📴 Live voice could not start (" + (e.message||"no internet") + "). Use the buttons below: they work without internet.");
  }
}
function stopLive(){
  if(live){ try{ live.dc.readyState === "open" && live.dc.send(JSON.stringify({type:"session.close"})); }catch(e){}
    clearTimeout(live.timer); live.mic.getTracks().forEach((t)=>t.stop()); live.pc.close(); live.speaker.srcObject = null; live = null; }
  const btn = $("#talk"); btn.disabled = false; btn.textContent = "🎙️ Dawai Dost se baat karo"; btn.classList.remove("on");
}
function send(obj){ if(live && live.dc.readyState === "open") live.dc.send(JSON.stringify(obj)); }

function onEvent(ev){
  // Function calls from the backend arrive wrapped in "response.event" (GPT-Live delegation).
  const inner = ev.type === "response.event" && ev.event ? ev.event : ev;
  const item = inner.item;
  if(inner.type === "response.output_item.done" && item && item.type === "function_call" && !live.done.has(item.call_id)){
    live.done.add(item.call_id);
    let args = {}; try{ args = JSON.parse(item.arguments || "{}"); }catch(e){}
    const out = runTool(item.name, args);
    const reply = {type:"function_call_output", call_id:item.call_id, output:JSON.stringify(out)};
    live.outputs.push(reply); send({type:live.itemType, item:reply});
    clearTimeout(live.resume); live.resume = setTimeout(()=>send({type:"response.create"}), 120); // one resume after all outputs
    return;
  }
  if(ev.type === "session.input_transcript.delta") return liveLog("you", ev.delta || "");
  if(ev.type === "session.output_transcript.delta") return liveLog("dost", ev.delta || "");
  if(ev.type === "error"){
    const msg = JSON.stringify(ev.error || ev).slice(0, 200);
    // If this server version names the "add item" event differently, switch once and carry on.
    if(/response\.item\.create/.test(msg) && live.itemType !== "conversation.item.create"){
      live.itemType = "conversation.item.create";
      live.outputs.forEach((o)=>send({type:live.itemType, item:o})); send({type:"response.create"});
    }
    console.warn("live error", msg);
  }
  if(ev.type === "session.closed") stopLive();
}
$("#talk").onclick = startLive;
