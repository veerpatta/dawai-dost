import sys, json, glob, datetime
sys.path.insert(0, '..'); import dawai_brain as b
ann = json.load(open('expdate_evaluation_answers.json'))
ocr = {}
for f in glob.glob('ocr_evaluation_*.json'): ocr.update(json.load(open(f)))
MON = b.MONTH_NAMES
def truth(a):
    for x in a['ann']:
        if x['cls'] == 'exp' and x.get('dmy_ann'):
            d = {y['cls']: y['transcription'] for y in x['dmy_ann']}; m = d.get('month', ''); yv = d.get('year', '')
            m = MON.get(m[:3].upper()) if not m.isdigit() else int(m)
            if not yv.isdigit() or not m or m > 12: return None
            yv = int(yv); return (m, yv + 2000 if yv < 100 else yv)
res = dict(right=0, wrong=0, blank=0, seen=0); n = 0
for name, a in ann.items():
    t = truth(a)
    if t is None or name not in ocr: continue
    n += 1
    found = b.find_dates_offline([(i[0], i[2]) for i in ocr[name]])
    ans = b.decide_dates({'dates': found}, datetime.date(2021, 6, 1)); exp = ans['expiry']
    if exp and any(d['unsure_year'] and d['month'] == exp['month'] and d['year'] % 100 == exp['year'] % 100 for d in found): ans['sure'] = False
    if any((d['month'], d['year'] + (2000 if d['year'] < 100 else 0)) == t for d in found): res['seen'] += 1
    if ans['sure'] and exp: res['right' if (exp['month'], exp['year']) == t else 'wrong'] += 1
    else: res['blank'] += 1
print(n, {k: f'{v} ({100*v/n:.1f}%)' for k, v in res.items()})
