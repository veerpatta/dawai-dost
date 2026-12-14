"""Baseline offline date finder (v1), written from Indian medicine-strip habits only,
BEFORE looking at the internet photos. Kept unchanged for the 'before' score."""
import re
MONTHS = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
PATTERNS = [
    (re.compile(r"\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b"), "dmy"),
    (re.compile(r"\b(\d{1,2})[./-](\d{4}|\d{2})\b"), "my"),
    (re.compile(r"\b([A-Z]{3})[A-Z]*[ .,/-]*(\d{4}|\d{2})\b", re.I), "Mon-y"),
]

def dates_in_lines(lines):
    found = []
    for k, text in enumerate(lines):
        used = []
        for pat, kind in PATTERNS:
            for m in pat.finditer(text):
                if any(a < m.end() and m.start() < b for a, b in used):
                    continue
                g = m.groups()
                if kind == "dmy":
                    month, year = int(g[1]), int(g[2])
                elif kind == "my":
                    month, year = int(g[0]), int(g[1])
                else:
                    if g[0].upper() not in MONTHS:
                        continue
                    month, year = MONTHS[g[0].upper()], int(g[1])
                used.append((m.start(), m.end()))
                label = text[:m.start()] or (lines[k - 1] if k else "")
                found.append({"month": month, "year": year, "label": label})
    return found
