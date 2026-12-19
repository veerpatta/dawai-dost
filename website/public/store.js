// DAWAI DOST - where things are kept.
// Real use: on this device only (localStorage). There is no database and no account.
// Try mode (/try, the QR shown at the keynote): sample medicines, kept only until the tab is
// closed (sessionStorage), and at most a few AI calls, so a hall full of phones stays cheap.
const TRY = location.pathname.replace(/\/+$/, "") === "/try";
const store = TRY ? sessionStorage : localStorage;
const TRY_AI_LIMIT = 10;          // AI scans per phone in try mode
const TRY_LIVE_MS = 60000;        // a live call in try mode lasts at most 1 minute
// Medicines with times, so a judge sees a full timetable at once.
const TRY_TIMES = { s1: ["Morning", "Night"], s5: ["Morning", "Night"], s7: ["Afternoon"], s12: ["Morning"] };
function tryAllowed(){
  if(!TRY) return true;
  const n = +(store.dd_try_ai || 0);
  if(n >= TRY_AI_LIMIT) return false;
  store.dd_try_ai = n + 1; return true;
}
