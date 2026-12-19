// DAWAI DOST - the judges' guided demo (/try only), 19 Dec 2026.
// Three steps, one thing on the screen at a time: 1) show a medicine, 2) hear the reminder bell,
// 3) set up a medicine by talking. Then "Explore the whole app". Sample packs work with no camera or AI.

const TOUR = [
  { title: "Show a medicine", where: "scan",
    text: "Hold a medicine pack to the camera and press the yellow button. Dawai Dost names it and tells Dadaji <b>when</b> to take it (in Hindi, with English below). No pack? Tap a sample.",
    action: () => `<div class="samples">${[["s1","Telma 40"],["s9","Atorva 10"],["t1","Uprise-D3 60K"]].map(([id,n])=>`<button data-sample="${id}">💊 ${n}</button>`).join("")}</div>` },
  { title: "Hear the reminder", where: "scan",
    text: "At each dose time the phone rings, shows the medicines and asks <b>\"क्या आपने दवाई ले ली?\"</b> (Did you take your medicine?). Dadaji just says <b>हाँ</b> or taps the green button, and it is ticked below.",
    action: () => `<button class="big" id="tRing">🔔 Ring the bell now</button>` },
  { title: "Set up by talking", where: "setup",
    text: "The grandson sets up every medicine by voice. Press the button and say, for example: <b>\"Dolo 650, raat ko khaane ke baad, roz ek goli\"</b>. Dawai Dost asks short haan / nahin questions and fills the timetable. Or tap a medicine to change it.",
    action: () => "" },
  { title: "That's Dawai Dost!", where: "scan",
    text: "Camera reads the pack · our rules decide when to take it · the bell reminds · Dadaji only says हाँ. Nothing you did here is saved.",
    action: () => `<div class="row two"><button class="main" id="tFree">Explore the whole app</button><button id="tAgain">↺ Start again</button></div>` },
];
let tourAt = 0;
function startTour(){
  document.body.classList.add("touring"); $("#tour").style.display = "block";
  tourAt = Math.min(+(store.dd_tour || 0), TOUR.length - 1); showStep();
}
function showStep(){
  const st = TOUR[tourAt]; store.dd_tour = tourAt;
  for(let i = 0; i < TOUR.length; i++) document.body.classList.toggle("tour" + (i + 1), i === tourAt);
  $("#tDots").innerHTML = TOUR.map((_, i)=>`<span class="${i === tourAt ? "on" : i < tourAt ? "done" : ""}"></span>`).join("");
  $("#tStep").textContent = tourAt < TOUR.length - 1 ? `Step ${tourAt + 1} of ${TOUR.length - 1}` : "Done";
  $("#tTitle").textContent = st.title; $("#tText").innerHTML = st.text; $("#tAction").innerHTML = st.action();
  $("#tBack").style.visibility = tourAt ? "visible" : "hidden";
  $("#tNext").style.display = tourAt < TOUR.length - 1 ? "" : "none";
  if(screen !== st.where) go(st.where); else if(st.where === "scan") drawToday();
  window.scrollTo(0, 0);
  const ring = $("#tRing"); if(ring) ring.onclick = () => demoRing();
  const free = $("#tFree"); if(free) free.onclick = endTour;
  const again = $("#tAgain"); if(again) again.onclick = () => { sessionStorage.clear(); location.reload(); };
}
function endTour(){
  document.body.classList.remove("touring", ...TOUR.map((_, i)=>"tour" + (i + 1)));
  $("#tour").style.display = "none"; go("scan");
  toast("Everything is open now. ⚙️ Setup is at the top.");
}
$("#tNext").onclick = () => { unlock(); if(tourAt < TOUR.length - 1){ tourAt++; showStep(); } };
$("#tBack").onclick = () => { unlock(); if(tourAt > 0){ tourAt--; showStep(); } };
// A sample pack: the same as a real scan, but no camera and no AI needed.
$("#tAction").addEventListener("click", (e) => {
  const b = e.target.closest("[data-sample]"); if(!b) return; unlock();
  const m = meds.find((x)=>x.id === b.dataset.sample); if(!m) return;
  showMed(m); $("#result").firstChild.insertAdjacentHTML("beforeend", `<div class="small">💊 Sample pack. With a real pack, press the yellow button.</div>`);
  $("#result").scrollIntoView({behavior:"smooth", block:"start"});
});
