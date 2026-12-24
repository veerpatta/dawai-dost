# Dawai Dost 💊 (Medicine Friend)

**Dadaji shows a medicine to the camera. Dawai Dost tells him in Hindi which medicine it is, what it is for, when to take it, and whether it has expired. It also reads the small print on the back, so a pack with the right name but the wrong medicine inside is stopped. If a medicine is not on his list, it says so – it never guesses.**

🌐 **Live app:** https://dawai-dost-delta.vercel.app  
🐍 **Python code (main project):** [`python/`](python)  
🧩 **Website code:** [`website/`](website)

LEAD Championship 2026 · Coding Champs (Senior, Python) · Theme: *Healthy India – Digital Health*  
Shri Veer Patta Sr. Sec. School, Amet (Rajasthan)

## Two versions, one brain

- **Python version** – the main project, in [`python/`](python). [`app.py`](python/app.py) is the *face* (screens and buttons, made with Streamlit). [`dawai_brain.py`](python/dawai_brain.py) is the *brain* (all the thinking, no buttons). [`inside.py`](python/inside.py) is our own table of 166 medicines: what is inside each one and what it is for.
- **Website version** – the same app on any phone, no install. One Dadaji screen and one Setup page. The screen is plain HTML + JavaScript in [`website/public/`](website/public); the server parts in [`website/app/api/`](website/app/api) call the AI. The same rules live in [`website/lib/brain.js`](website/lib/brain.js) and [`website/lib/inside.js`](website/lib/inside.js) (the same table as `inside.py`).

## Press a button → see the code behind it

| On the app you press / see | Python | Same thing on the website |
|---|---|---|
| 📷 **Yeh kaun si dawai hai?** | [`read_medicine_photos()`](python/dawai_brain.py#L492) | [`scan()`](website/public/app.js#L256) → [`api/look`](website/app/api/look/route.js) |
| Is it on the list, and is the inside right? | [`check_medicine()`](python/dawai_brain.py#L592) · [`match_medicine()`](python/dawai_brain.py#L535) | [`matchMedicine()`](website/lib/brain.js#L279) · [`checkInside()`](website/lib/inside.js#L142) |
| The stop warnings (wrong inside, other strength, same medicine twice) | [`check_medicine()`](python/dawai_brain.py#L592) | [`insideWarning()`](website/public/app.js#L81) |
| Not on the list: name it and say what it is for | [`check_medicine()`](python/dawai_brain.py#L592) | [`unknownTalk()`](website/public/app.js#L67) |
| Is it expired? | [`expiry_status()`](python/dawai_brain.py#L208) | [`expiry()`](website/public/app.js#L18) |
| When to take it, before or after food | – | [`timingFor()`](website/public/talk.js#L105) |
| 🎥 Live camera and 🎙️ voice (Gemini Live) | – | [`seeMedicine()`](website/public/live.js#L81) · [`api/live`](website/app/api/live/route.js) |
| Careful date reader: MFG or EXPIRY? | [`decide_dates()`](python/dawai_brain.py#L335) | [`decideDates()`](website/lib/dates.js#L56) |
| 💾 Save a medicine | [`add_medicine()`](python/dawai_brain.py#L136) | Setup page in [`app.js`](website/public/app.js) |

## How AI is used (and where it is not)

The AI only **reads the printed words** on the pack. **Our own code decides everything else**:

- The name **and** every number must match (Telma 40 ≠ Telma 80).
- The medicine written in small print must be the one on the list. Packing words like "Excipients q.s." and colours are ignored.
- What a medicine is for comes only from **our own table**, never from the AI.
- Dates are filled only when the rules are sure.

## Safe and responsible

- If it is not sure, it says **“not sure”** and asks to show the pack again. It never guesses a medicine.
- The family adds each medicine, its time and its dose from the doctor's prescription. The app never suggests a dose.
- The Streamlit version keeps medicines on that computer. The website keeps them on the phone and, with a private family code, in our own online database, so the same list opens on any phone or laptop. Only a fingerprint of the code is stored, with no phone numbers and no accounts. Keys are never in the code (they live in a private `my_keys.env` file / Vercel settings).
- The sample timetable is a typical example, not a real person's medicines.

## Run the Python version yourself

Needs Python 3.11 or newer. Inside the `python` folder:

```
pip install -r requirements.txt
streamlit run app.py
```

Copy `my_keys.example.env` to `my_keys.env` and add your own Gemini key for “Read with AI”. Without a key you type the name yourself; everything else works.
On Windows you can also double-click `1_install.bat` and then `2_start.bat`.

## Tests

- Website rules: `cd website && node tests/check.mjs` (76 cases).
- The website and Python give the same answer for the same pack.

_The live site deploys automatically from the `website/` folder of this repo (Vercel)._
