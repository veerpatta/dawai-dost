# Dawai Dost 💊 (Medicine Friend)

**Dadaji shows a medicine to the camera. Dawai Dost tells him in Hindi which medicine it is, what it is for, and whether it has expired. If it was never added, it says so – it never guesses.**

🌐 **Live app:** https://dawai-dost-delta.vercel.app  
🐍 **Python code (my project):** [`python/`](python)  
🧩 **Website code:** [`website/`](website)

LEAD Championship 2026 · Coding Champs (Senior, Python) · Theme: *Healthy India – Digital Health*  
Made by **Pujit Kothari**, Shri Veer Patta Sr. Sec. School, Amet (Rajasthan)

## Two versions, one brain

- **Python version** – my main project, in [`python/`](python). [`app.py`](python/app.py) is the *face* (screens and buttons, made with Streamlit). [`dawai_brain.py`](python/dawai_brain.py) is the *brain* (all the thinking, no buttons).
- **Website version** – the same app, so anyone can open it on a phone without installing Python. The website is a small Next.js app: the screen is plain HTML + JavaScript in [`website/public/`](website/public), and the server parts in [`website/app/api/`](website/app/api) call the AI. The same rules (match, expiry, dates) are rewritten in JavaScript.

## Press a button → see the code behind it

| On the app you press / see | Python (my code) | Same thing on the website |
|---|---|---|
| 📷 **Yeh kaun si dawai hai?** (Dadaji screen) | [`read_medicine_photos()`](python/dawai_brain.py#L491) | [`scan()`](website/public/app.js#L119) → [`api/look`](website/app/api/look/route.js#L129) |
| Which medicine on our shelf is it? | [`match_medicine()`](python/dawai_brain.py#L534) | [`match()`](website/app/api/look/route.js#L117) |
| Is it expired? | [`expiry_status()`](python/dawai_brain.py#L207) | [`expiry()`](website/public/app.js#L17) |
| The Hindi sentence Dadaji hears | [`build_sentence()`](python/dawai_brain.py#L229) | [`sentence()`](website/public/app.js#L25) |
| Speak it aloud | [`make_voice()`](python/dawai_brain.py#L652) | [`say()`](website/public/app.js#L56) |
| 🤖 **Read with AI** (Dawai Jodo screen) | [`read_medicine_photos()`](python/dawai_brain.py#L491) · [`all_sides()`](python/dawai_brain.py#L439) | [`Read with AI button`](website/public/app.js#L185) · [`allSides()`](website/public/app.js#L99) |
| Careful date reader: MFG or EXPIRY? | [`decide_dates()`](python/dawai_brain.py#L334) | [`decideDates()`](website/lib/dates.js#L56) |
| 💾 **Save this medicine** / 🗄️ Almaari | [`add_medicine()`](python/dawai_brain.py#L136) · [`load_medicines()`](python/dawai_brain.py#L111) | [`Save button`](website/public/app.js#L192) · [`drawShelf()`](website/public/app.js#L162) |

Click any blue name to jump straight to that line of code.

## The heart of the code

Medicines print only month and year, so the medicine is good until the LAST day of that month. ([see it in the file](python/dawai_brain.py#L207))

```python
def expiry_status(med, today=None):
    """
    Medicines print only month and year, like 03/2027.
    That means the medicine is good until the LAST day of that month.
    Returns a word ("expired", "soon" or "ok") and the days left.
    """
    if today is None:
        today = datetime.date.today()
    last_day = calendar.monthrange(med["exp_year"], med["exp_month"])[1]
    expiry_date = datetime.date(med["exp_year"], med["exp_month"], last_day)
    days_left = (expiry_date - today).days

    if days_left < 0:
        return "expired", days_left
    if days_left <= 30:
        return "soon", days_left
    return "ok", days_left
```

## How AI is used (and where it is not)

The AI (Google Gemini, and on the website also Claude) only **reads the printed words** on the pack. **Our own rules decide everything else**: [`match_medicine()`](python/dawai_brain.py#L534) must match the letters **and** the strength (Telma 40 ≠ Telma 80), and [`decide_dates()`](python/dawai_brain.py#L334) fills the expiry only when it is sure.

## Safe and responsible

- If zero or two medicines fit, it says **“not sure”**. It never guesses a medicine.
- The family adds each medicine and its use from the doctor's prescription. The app never suggests a dose.
- Medicines are saved only on this device. Keys are never in the code (they live in a private `my_keys.env` file / Vercel settings).

## Run the Python version yourself

Needs Python 3.11 or newer. Inside the `python` folder:

```
pip install -r requirements.txt
streamlit run app.py
```

Copy `my_keys.example.env` to `my_keys.env` and add your own Gemini key for “Read with AI”. Without a key you type the name yourself; everything else works.
 On Windows you can also double-click `1_install.bat` and then `2_start.bat`.

_The live site deploys automatically from the `website/` folder of this repo (Vercel)._

## New (14 Dec 2026): read the expiry date without internet
`read_dates_offline` in `python/dawai_brain.py`: a free offline reading model (RapidOCR) reads the
text, our own code finds the dates and the EXP/MFG word next to each one, and the same
`decide_dates` rules choose the expiry. Tested on 655 real pack photos it had never seen
(ExpDate dataset, CC BY 4.0): wrong expiry filled in 3.8% before, 0.2% after; the real expiry
was among the dates found in 85% of photos. Details: `python/testing/TEST_RESULTS.md`.
The website version still reads with Gemini + Claude online.
