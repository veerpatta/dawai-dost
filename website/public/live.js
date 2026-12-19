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

// ---------- live voice: Gemini Live first, OpenAI GPT-Live if Gemini will not start ----------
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
  args = args || {};
  if(name === "get_today_status") return todayFacts(meds, taken, who);
  if(name === "mark_dose_taken"){ const r = tick(meds, taken, args.medicine_id, args.slot, who); keepTaken(); drawToday(); liveNote((r.ok ? "✔ " : "✋ ") + r.say); return r; }
  return {ok:false, reason:"unknown_tool"};
}
const shelfList = () => meds.map((m)=>({id:m.id, name:m.name}));
async function api(body){ const r = await fetch("/api/live", {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body)}); const d = await r.json().catch(()=>({})); if(!r.ok) throw new Error(d.error || ("server " + r.status)); return d; }

async function startLive(){
  if(live) return stopLive();
  unlock();
  const btn = $("#talk"); btn.disabled = true; btn.textContent = "⏳ Jud raha hoon…";
  $("#chat").innerHTML = "";
  const problems = [];
  let mic;
  try{ mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true, channelCount:1}}); }
  catch(e){ stopLive(); return liveNote("🎤 The microphone is not allowed. Use the buttons below."); }
  for(const start of [startGemini, startOpenAI]){
    try{ await start(mic); break; }
    catch(e){ problems.push(e.message || String(e)); if(live){ live.close(true); live = null; } }
  }
  if(!live){ mic.getTracks().forEach((t)=>t.stop()); stopLive(); console.warn("live voice", problems); return liveNote("📴 Live voice could not start (" + (problems.join(" · ").slice(0,160) || "no internet") + "). Use the buttons below: they work without internet."); }
  live.mic = mic;
  btn.disabled = false; btn.textContent = "⏹️ Baat band karo"; btn.classList.add("on");
  liveNote(`🎙️ (${live.name}) बोलिए… जैसे: "मैंने BP की गोली ले ली" या "अभी कौन सी दवा लेनी है?"`);
  live.timer = setTimeout(()=>{ liveNote("⏱️ 3 minutes over. Press the button to talk again."); stopLive(); }, 180000); // keeps the cost small
}
function stopLive(){
  if(live){ clearTimeout(live.timer); try{ live.close(); }catch(e){} if(live.mic) live.mic.getTracks().forEach((t)=>t.stop()); live = null; }
  const btn = $("#talk"); btn.disabled = false; btn.textContent = "🎙️ Dawai Dost se baat karo"; btn.classList.remove("on");
}
$("#talk").onclick = startLive;

// ---------- 1. Gemini Live (WebSocket, 16 kHz voice in, 24 kHz voice out) ----------
const GEMINI_WS = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=";
const MIC_WORKLET = `class Mic extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor("mic",Mic);`;
function b64(bytes){ let s = ""; for(let i=0;i<bytes.length;i+=0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i+0x8000)); return btoa(s); }
function pcm16(floats){ const out = new Int16Array(floats.length); for(let i=0;i<floats.length;i++){ const v = Math.max(-1, Math.min(1, floats[i])); out[i] = v < 0 ? v*0x8000 : v*0x7fff; } return new Uint8Array(out.buffer); }

async function startGemini(mic){
  let last = "";
  for(let attempt = 0; attempt < 3; attempt++){
    const pass = await api({provider:"gemini", who, shelf:shelfList()});
    const model = pass.models[attempt]; if(!model) break;
    try{ await geminiSession(mic, pass, model); return; }
    catch(e){ last = model + ": " + e.message; if(live){ live.close(true); live = null; } }
  }
  throw new Error("Gemini " + last);
}
function geminiSession(mic, pass, model){
  return new Promise((ready, fail) => {
    const ws = new WebSocket(GEMINI_WS + encodeURIComponent(pass.token));
    const out = new AudioContext({sampleRate:24000}); let playAt = 0; const playing = new Set();
    let inCtx = null, node = null, src = null, started = false;
    const g = {name:"Gemini · " + model, ws, close(quiet){ try{ ws.close(); }catch(e){} try{ node && node.disconnect(); src && src.disconnect(); inCtx && inCtx.close(); out.close(); }catch(e){} }};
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
      if(ev.setupComplete){
        started = true; clearTimeout(failTimer);
        inCtx = new AudioContext({sampleRate:16000});
        await inCtx.audioWorklet.addModule(URL.createObjectURL(new Blob([MIC_WORKLET], {type:"application/javascript"})));
        src = inCtx.createMediaStreamSource(mic); node = new AudioWorkletNode(inCtx, "mic");
        let buf = [], n = 0;
        node.port.onmessage = (e) => { buf.push(e.data); n += e.data.length; if(n >= 1600){ const all = new Float32Array(n); let o = 0; buf.forEach((b)=>{ all.set(b,o); o += b.length; }); buf = []; n = 0;
          send({realtimeInput:{audio:{data:b64(pcm16(all)), mimeType:"audio/pcm;rate=16000"}}}); } };
        src.connect(node);
        // Say hello first, so Dadaji knows it is listening.
        send({realtimeInput:{text:"नमस्ते, शुरू करो।"}});
        return ready();
      }
      if(ev.toolCall){
        const functionResponses = (ev.toolCall.functionCalls || []).map((fc)=>({id:fc.id, name:fc.name, response:{result: runTool(fc.name, fc.args)}}));
        return send({toolResponse:{functionResponses}});
      }
      const sc = ev.serverContent; if(!sc) return;
      if(sc.interrupted){ playing.forEach((s)=>{ try{ s.stop(); }catch(e){} }); playing.clear(); playAt = 0; }
      if(sc.inputTranscription && sc.inputTranscription.text) liveLog("you", sc.inputTranscription.text);
      if(sc.outputTranscription && sc.outputTranscription.text) liveLog("dost", sc.outputTranscription.text);
      for(const part of (sc.modelTurn && sc.modelTurn.parts) || []){
        const d = part.inlineData; if(!d || !d.data) continue;
        const bin = atob(d.data), bytes = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
        const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1), f = new Float32Array(pcm.length); for(let i=0;i<pcm.length;i++) f[i] = pcm[i] / 32768;
        const ab = out.createBuffer(1, f.length, 24000); ab.copyToChannel(f, 0);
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
}
function send(obj){ if(live && live.dc && live.dc.readyState === "open") live.dc.send(JSON.stringify(obj)); }
function onEvent(ev){
  // Function calls from the backend arrive wrapped in "response.event" (GPT-Live delegation).
  const inner = ev.type === "response.event" && ev.event ? ev.event : ev;
  const item = inner.item;
  if(inner.type === "response.output_item.done" && item && item.type === "function_call" && !live.done.has(item.call_id)){
    live.done.add(item.call_id);
    let args = {}; try{ args = JSON.parse(item.arguments || "{}"); }catch(e){}
    const reply = {type:"function_call_output", call_id:item.call_id, output:JSON.stringify(runTool(item.name, args))};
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
