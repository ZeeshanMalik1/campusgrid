import pymupdf, re, json

doc = pymupdf.open('/home/user/uploads/Class Timetable SE 28.09.26.pdf')
DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']

def col_bounds(p):
    ws = p.get_text('words')
    heads = {}
    for w in ws:
        if w[1] < 32 and w[4] in DAYS:
            heads[w[4]] = (w[0]+w[2])/2
    xs = sorted(heads.items(), key=lambda kv: kv[1])
    centers = [c for _, c in xs]
    bounds = {}
    for i,(d,c) in enumerate(xs):
        lo = (centers[i-1]+c)/2 if i > 0 else 74
        hi = (centers[i+1]+c)/2 if i < len(xs)-1 else 826
        bounds[d] = (lo, hi)
    return bounds

def blocks_in_col(p, lo, hi):
    rects = []
    for dr in p.get_drawings():
        r = dr['rect']
        if not (18 < r.height < 200 and 40 < r.width < 112): continue
        cx = (r.x0+r.x1)/2
        if lo < cx < hi and r.y0 > 30 and r.y1 < 570:
            rects.append((round(r.y0,1), round(r.y1,1)))
    merged = []
    for y0,y1 in sorted(set(rects)):
        if merged and y0 <= merged[-1][1]-2 and y1 <= merged[-1][1]+2: continue
        merged.append((y0,y1))
    return merged

pages = []
for pi in range(len(doc)):
    p = doc[pi]
    ws = p.get_text('words')
    heads = [w[4] for w in ws if w[1] < 32 and w[4] in DAYS]
    if not heads or (len(heads) < 5):
        pages.append({'page': pi+1, 'kind': 'nav', 'classes': []}); continue
    label = ' '.join(w[4] for w in sorted([w for w in ws if w[0] < 74 and w[1] > 34], key=lambda w:(w[1],w[0])))
    entry = {'page': pi+1, 'kind': 'grid', 'label': label, 'classes': []}
    for day,(lo,hi) in col_bounds(p).items():
        for (y0,y1) in blocks_in_col(p, lo, hi):
            txt = p.get_text('text', clip=pymupdf.Rect(lo+1, y0+1, hi-1, y1-1))
            txt = re.sub(r'[\uf1f8\uf1f6\uf00c\uf00d\uf1f9\uf0d7\u200b]', '', txt)
            lines = [re.sub(r'\s+',' ',l).strip() for l in txt.split('\n')]
            lines = [l for l in lines if l]
            if lines: entry['classes'].append({'day': day, 'y': [y0,y1], 'lines': lines})
    pages.append(entry)

json.dump(pages, open('/home/user/work/raw_pages.json','w'), indent=1)
tot = 0
for e in pages:
    n = len(e['classes']); tot += n
    print(f"page {e['page']:>2} | {e.get('label','NAV')[:55]:<55} | blocks {n}")
print('TOTAL BLOCKS', tot)
