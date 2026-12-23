// DAWAI DOST - where things are kept.
// On this device (localStorage), and online with a family code (family.js, /api/family). No account.
// One app for everyone (23 Dec 2026): the old /try address now opens this same app.
const store = localStorage;
// The old sample timetable (removed 23 Dec 2026). Kept only to clear it from phones that still have it.

const SAMPLE_EXTRA = [{id:"t1", name:"Uprise-D3 60K", strength:"60000 IU", salt:"Cholecalciferol (Vitamin D3)", use:"Bones (calcium)"}];
const SAMPLE_PLAN = {
  s12: {when:["Morning"], food:"Before food", dose:"1 tablet"},            // Pan 40
  s1:  {when:["Morning"], food:"After food", dose:"1 tablet"},             // Telma 40
  s5:  {when:["Morning","Night"], food:"After food", dose:"1 tablet"},     // Glycomet 500
  s7:  {when:["Afternoon"], food:"After food", dose:"1 tablet"},           // Ecosprin 75
  s17: {when:["Evening"], food:"After food", dose:"1 tablet"},             // Shelcal 500
  s9:  {when:["Night"], food:"After food", dose:"1 tablet"},               // Atorva 10
  t1:  {when:["Morning"], food:"After food", days:[4], dose:"1 tablet"},   // Uprise-D3 60K, Thursday only
};
// A hall full of phones must stay cheap: at most this many AI photo reads per phone per day.
const AI_PER_DAY = 60;
function aiAllowed(){
  const d = new Date().toDateString(), c = JSON.parse(store.dd_ai_day || "{}");
  const n = c.d === d ? c.n : 0; if(n >= AI_PER_DAY) return false;
  store.dd_ai_day = JSON.stringify({d, n: n + 1}); return true;
}
