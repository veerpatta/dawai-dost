# Dawai Dost: reading the expiry date WITHOUT internet (14 Dec 2026)

## Why
Gemini (and Claude online) read the pack well, but they need internet and paid credits.
In November the Gemini credits ran out and reading stopped. So we added a
**"📅 Read the date without internet"** button that works on the laptop alone.

## How it works (3 steps)
1. **Offline eye:** RapidOCR, a free reading model (about 30 MB, Apache 2.0), turns the photo into lines of text. It runs on this laptop.
2. **Our date finder** (`dates_in_line`, `label_nearby` in `dawai_brain.py`): finds every date in the text, in 12 printed styles (03/2027, EXP.MAR.27, 2021.08.03, 29 NOV 2021 ...), fixes look-alike letters (1O/2026 → 10/2026), and finds the word next to each date (EXP or MFG), even when "EXP." is printed above the date.
3. **Our same safety rules** (`decide_dates`): expiry must be after MFG, MFG cannot be in the future, and if anything is unclear the box is NOT filled. A date like 21.05.26 (2021 or 2026?) is never guessed.

## The test: 655 real pack photos it had never seen
Photos: **ExpDate "Products-Real"** dataset (Seker & Ahn, KIST, 2022, CC BY 4.0): 1,767 real
photos of food, drink and medicine packs. We tuned our date finder on the 1,102 "train" photos and tested on the
655 "evaluation" photos (10 photos without a usable answer key were skipped).

| | Before (simple date finder) | **After (tuned on real photos)** |
|---|---|---|
| The real expiry date was among the dates found | 26.0% | **85.0%** |
| Filled the box with the RIGHT expiry | 6.4% | **11.8%** |
| Filled the box with a WRONG expiry (the dangerous mistake) | 3.8% (25 photos) | **0.2% (1 photo)** |
| Left the box empty for the person to fill | 89.8% | 88.1% |

**Honest reading of these numbers:**
- Most of these photos are Korean and European food packs that print only one date with no "EXP" word next to it. Our rule says: a date without a label might be MFG, so do not fill it. That is why the box is often left empty. Instead the app shows "Dates I can see: 08/2021 ... please choose", which helps the person in 85% of photos.
- Indian medicine strips almost always print "EXP." next to the date. On 80 made-up Indian strip labels that we drew ourselves (not real photos), it read 80 of 80 correctly. That is a drawing test, not a real-world test.
- 1 photo in 655 got a wrong date. So a human must still check the box. The app says so.
- One small fix (the "2022/JUN/14" style) was added after we saw it fail in the test photos. All other tuning used only the train photos.

## Files
`test_on_real_photos.py` (the test), `old_reader_v1_before.py` (the "before" finder),
`ocr_evaluation_*.json` (what the offline eye read in each test photo) and `expdate_evaluation_answers.json` (the right answers, from ExpDate), so the test re-runs in seconds: `python test_on_real_photos.py`.
The photos themselves (650 MB) are not included: https://felizang.github.io/expdate
