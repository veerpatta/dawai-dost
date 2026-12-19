// DAWAI DOST - where things are kept.
// Real use: on this device only (localStorage). There is no database and no account.
// Try mode (/try, the QR shown at the keynote): sample medicines, kept only until the tab is
// closed (sessionStorage), and at most a few AI calls, so a hall full of phones stays cheap.
const TRY = location.pathname.replace(/\/+$/, "") === "/try";
const store = TRY ? sessionStorage : localStorage;
const TRY_AI_LIMIT = 10;          // AI scans per phone in try mode
const TRY_LIVE_MS = 60000;        // a live call in try mode lasts at most 1 minute
// A real elderly timetable, so a judge sees it at once (the handout lists the same packs).
// Uprise-D3 60K is the weekly one: only on Thursday.
const TRY_EXTRA = [{id:"t1", name:"Uprise-D3 60K", strength:"60000 IU", salt:"Cholecalciferol (Vitamin D3)", use:"Bones (calcium)"}];
const TRY_PLAN = {
  s12: {when:["Morning"], food:"Before food"},            // Pan 40
  s1:  {when:["Morning"], food:"After food"},             // Telma 40
  s5:  {when:["Morning","Night"], food:"After food"},     // Glycomet 500
  s7:  {when:["Afternoon"], food:"After food"},           // Ecosprin 75
  s17: {when:["Evening"], food:"After food"},             // Shelcal 500
  s9:  {when:["Night"], food:"After food"},               // Atorva 10
  t1:  {when:["Morning"], food:"After food", days:[4]},   // Uprise-D3 60K, Thursday only
};
function tryAllowed(){
  if(!TRY) return true;
  const n = +(store.dd_try_ai || 0);
  if(n >= TRY_AI_LIMIT) return false;
  store.dd_try_ai = n + 1; return true;
}
