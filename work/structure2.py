import json, re, collections, csv, pymupdf

doc = pymupdf.open('/home/user/uploads/Class Timetable SE 28.09.26.pdf')
DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
DAY3 = {'Monday':'Mon','Tuesday':'Tue','Wednesday':'Wed','Thursday':'Thu','Friday':'Fri','Saturday':'Sat','Sunday':'Sun'}

ROOM_OF_PAGE = {3:('CR-224','NAB','Software Engineering'), 4:('CR-225','NAB','Software Engineering'),
  5:('CR-226','NAB','Software Engineering'), 6:('CR-227','NAB','Software Engineering'),
  7:('', 'NAB','Communication and Media Studies'), 8:('L-03','MAB','Software Engineering'),
  9:('L-02','NAB','Software Engineering'), 10:('CR-240','NAB','Software Engineering'),
  11:('Hall-2','NAB','Software Engineering'), 12:('AB-CR-NO-75','AB','Islamic Studies'),
  13:('Online','Online','Software Engineering')}
# page 7 carries two sections: CR-236 (upper) and CR-237 (lower)
def room_for(pi, y):
    if pi == 7: return ('CR-236' if y < 290 else 'CR-237', 'NAB', 'Communication and Media Studies')
    if pi in ROOM_OF_PAGE: return ROOM_OF_PAGE[pi]
    return ('Multi-room', 'Combined', 'Software Engineering')

COMBINED_ROOM = 'Multi-room (combined)'

def column_bounds(p):
    heads = {}
    for w in p.get_text('words'):
        if w[1] < 32 and w[4] in DAYS: heads[w[4]] = (w[0]+w[2])/2
    xs = sorted(heads.items(), key=lambda kv: kv[1])
    c = [v for _, v in xs]
    out = {}
    for i,(d,v) in enumerate(xs):
        lo = (c[i-1]+v)/2 if i else 74
        hi = (c[i+1]+v)/2 if i < len(xs)-1 else 826
        out[d] = (lo, hi)
    return out

def lines_in(p, lo, hi):
    """words in a column, grouped into text lines then into class blocks by y-gaps"""
    ws = [w for w in p.get_text('words') if lo < (w[0]+w[2])/2 < hi and w[1] > 33]
    rows = collections.defaultdict(list)
    for w in ws: rows[round(w[1]/2)*2].append(w)
    ys = sorted(rows)
    merged = []      # merge lines whose baselines are within 3pt
    for y in ys:
        if merged and y - merged[-1][0] <= 3: merged[-1][1].extend(rows[y])
        else: merged.append([y, list(rows[y])])
    blocks, cur = [], []
    for idx, (y, words) in enumerate(merged):
        if cur:
            prev = merged[idx-1][0]
            if y - prev > 12: blocks.append(cur); cur = []
        cur.append((y, sorted(words, key=lambda w: w[0])))
    if cur: blocks.append(cur)
    # a block without a (time) is a wrapped continuation of the next block
    times = re.compile(r'\(\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\)')
    fixed, carry = [], []
    for b in blocks:
        txt = ' '.join(w[4] for _, words in b for w in words)
        if not times.search(txt): carry.extend(b)
        else:
            if carry: b = carry + b; carry = []
            fixed.append(b)
    if carry and fixed: fixed[-1] = fixed[-1] + carry
    blocks = fixed
    out = []
    for b in blocks:
        text = ' '.join(w[4] for _, words in b for w in words)
        out.append({'y0': b[0][0], 'y1': b[-1][0], 'lines': [re.sub(r'\s+',' ',' '.join(w[4] for w in words)).strip() for _, words in b]})
    return out

TIME = re.compile(r'\((\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\)')
prog_short = [
  ('BS in Computer Science - Specialization in Software Engineering','BSCS-SE'),
  ('BS in Computer Science - Specialization in Data Science','BSCS-DS'),
  ('BS in Software Engineering','BSSE'),
  ('MS Software Engineering (Weekend)','MSSE-W'),
  ('MS Software Engineering','MSSE'),
]
def parse_group(g):
    g = re.sub(r'\s+',' ',g).strip(' ·-')
    prog = next((s for full,s in prog_short if g.startswith(full)), 'Other')
    tr = re.search(r'(Regular|Self Support)\s*(\d)?', g)
    intake = re.search(r'\(\s*(Fall|Spring)\s*(\d{4})', g)
    sem = re.search(r'Semester\s*#?\s*(\d+)', g)
    kind = 'Practical' if 'Practical' in g else ('Lab' if re.search(r'\bLab\b', g) else 'Theory')
    track = (tr.group(1) + (f' {tr.group(2)}' if tr and tr.group(2) else '')) if tr else 'Regular'
    label = f"{prog} {track} · {intake.group(1)+' '+intake.group(2) if intake else '?'} · Sem#{sem.group(1) if sem else '?'}"
    return {'full': g, 'program': prog, 'track': track, 'intake': f'{intake.group(1)} {intake.group(2)}' if intake else '',
            'semester': int(sem.group(1)) if sem else 0, 'kind': kind, 'label': label}

def parse_block(lines):
    text = re.sub(r'\s+',' ',' '.join(lines)).strip()
    ids = [int(m) for m in re.findall(r'Combined Class \((\d+)\)', text)]
    clean = re.sub(r'Combined Class \(\d+\)','',text)
    m = TIME.search(clean)
    if not m: return None
    start, end = f'{int(m.group(1)):02d}:{m.group(2)}', f'{int(m.group(3)):02d}:{m.group(4)}'
    head = clean[:m.start()].strip()
    code = re.search(r'#\s*([A-Za-z]{2,6})\s*-?\s*(\d{2,4})', head)
    if code:
        course = f'{code.group(1).upper()}-{code.group(2)}'
        title = head[:code.start()].strip(' -–')
        rest = head[code.end():].strip()
    else:
        course, title, rest = None, '', head
    g = re.match(r'(.*?Semester\s*#?\s*\d+\s*(?:Practical|Lab|Theoretical)?)\s*(.*)$', rest)
    if g: group_txt, teacher = g.group(1), g.group(2)
    else:
        split = re.split(r'(?<=[a-z.])\s(?=[A-Z])', rest)
        group_txt, teacher = ' '.join(split[:-1]), split[-1]
    teacher = re.sub(r'\s+',' ', teacher).strip(' -')
    # teacher name may still carry a trailing marker
    return {'course': course, 'title': title, 'teacher': teacher, 'group_raw': group_txt.strip(),
            'start': start, 'end': end, 'combined': ids[0] if ids else None, 'combined_all': ids}

records = []
for pi in range(len(doc)):
    p = doc[pi]
    bounds = column_bounds(p)
    if not bounds: continue
    for day,(lo,hi) in bounds.items():
        for b in lines_in(p, lo, hi):
            r = parse_block(b['lines'])
            if not r: continue
            room, bld, dept = room_for(pi+1, b['y0'])
            if r['combined']: room, bld = COMBINED_ROOM, 'Combined'
            r.update(page=pi+1, day=DAY3[day], room=room, building=bld, dept=dept, y=b['y0'])
            if r['course'] is None:
                r['course'] = f"COMB-{r['combined']}" if r['combined'] else 'UNKNOWN'
                r['title'] = f"Combined Class ({r['combined']})" if r['combined'] else 'Unnamed session'
                r['no_title'] = True
            records.append(r)

# merge repeated combined-class listings (one physical session, many groups)
merged, out = {}, []
for r in records:
    if r['combined']:
        key = (r['combined'], r['course'], r['day'], r['start'], r['end'])
        if key in merged:
            merged[key]['groups'].append(parse_group(r['group_raw'])); continue
        r['groups'] = [parse_group(r['group_raw'])]; merged[key] = r
    else:
        r['groups'] = [parse_group(r['group_raw'])]
    out.append(r)
for r in out:
    r['group'] = r['groups'][0]
    # dedupe identical group entries
    seen, gs = set(), []
    for g in r['groups']:
        if g['full'] in seen: continue
        seen.add(g['full']); gs.append(g)
    r['groups'] = gs

# registries
courses, teachers, rooms, groups = {}, {}, {}, {}
for r in out:
    c = courses.setdefault(r['course'], {'code': r['course'], 'title': r['title'], 'dept': r['dept'], 'sessions': 0, 'groups': set(), 'noTitle': bool(r.get('no_title'))})
    c['sessions'] += 1; c['groups'] |= {g['label'] for g in r['groups']}
    if not c['title']: c['title'] = r['title']
    t = teachers.setdefault(r['teacher'], {'name': r['teacher'], 'sessions': 0, 'courses': set()})
    t['sessions'] += 1; t['courses'].add(r['course'])
    rm = rooms.setdefault(r['room'], {'code': r['room'], 'building': r['building'], 'dept': r['dept'], 'sessions': 0})
    rm['sessions'] += 1
    for g in r['groups']:
        gr = groups.setdefault(g['label'], {'label': g['label'], 'sessions': 0, 'courses': set(), 'program': g['program'], 'intake': g['intake'], 'semester': g['semester'], 'track': g['track']})
        gr['sessions'] += 1; gr['courses'].add(r['course'])

def hm(s): h,m = s.split(':'); return int(h)*60+int(m)
def find_clashes(rs, keyf):
    by = collections.defaultdict(list)
    for r in rs: by[(keyf(r), r['day'])].append(r)
    res = []
    for k, v in by.items():
        v.sort(key=lambda r: hm(r['start']))
        for a,b in zip(v, v[1:]):
            if hm(b['start']) < hm(a['end']): res.append((a,b))
    return res

print(f"sessions {len(out)} | courses {len(courses)} | teachers {len(teachers)} | rooms {len(rooms)} | groups {len(groups)}")
print('combined sessions:', sum(1 for r in out if r['combined']), '| no-title:', sum(1 for r in out if r.get('no_title')))
print('per day:', dict(collections.Counter(r['day'] for r in out)))
print('per room:', {k: v['sessions'] for k,v in sorted(rooms.items(), key=lambda kv:-kv[1]['sessions'])})
tc = find_clashes(out, lambda r: r['teacher'])
rc = find_clashes([r for r in out if not r['combined']], lambda r: r['room'])
print(f'teacher clashes {len(tc)} | room clashes {len(rc)}')
for a,b in tc[:10]: print('  T:', a['teacher'], a['day'], a['course'], a['start'],'-',a['end'], '||', b['course'], b['start'],'-',b['end'])
for a,b in rc[:10]: print('  R:', a['room'], a['day'], a['course'], a['start'],'-',a['end'], '||', b['course'], b['start'],'-',b['end'])
print('teachers w/o courses:', sum(1 for t in teachers.values() if not t['courses']))
bad = [r for r in out if not r['teacher'] or not r['group_raw']]
print('records with empty teacher/group:', len(bad))
for r in bad[:6]: print('   ', r['page'], r['day'], r['course'], repr(r['teacher']), repr(r['group_raw']), r['lines'] if 'lines' in r else '')

json.dump({'sessions': out,
  'courses': sorted([{**v, 'groups': sorted(v['groups'])} for v in courses.values()], key=lambda c: c['code']),
  'teachers': sorted([{**v, 'courses': sorted(v['courses'])} for v in teachers.values()], key=lambda t: t['name']),
  'rooms': sorted(rooms.values(), key=lambda r: (r['building'], r['code'])),
  'groups': sorted([{**v, 'courses': sorted(v['courses'])} for v in groups.values()], key=lambda g: (g['program'], g['intake'], g['semester'], g['track']))},
  open('/home/user/work/timetable.json','w'), indent=1)

# drop page-break artifacts (no course code, no group, no id)
before = len(out)
out = [r for r in out if not (r['course'] == 'UNKNOWN' and 'BS in' not in r['group_raw'])]
print('artifacts dropped:', before - len(out))

# --- post-fix: merge duplicate listings (same teacher/day/time) & orphan titles ---
by_key = collections.defaultdict(list)
for r in out: by_key[(r['teacher'], r['day'], r['start'], r['end'])].append(r)
final, dropped = [], 0
for key, rs in by_key.items():
    if len(rs) == 1: final.append(rs[0]); continue
    titled = [r for r in rs if not r.get('no_title')]
    keep = titled[0] if titled else rs[0]
    for r in rs:
        if r is keep: continue
        for g in r['groups']:
            if g['full'] not in {x['full'] for x in keep['groups']}: keep['groups'].append(g)
        if r.get('no_title'): keep['no_title'] = False
        if not keep['combined'] and r['combined']: keep['combined'] = r['combined']
        dropped += 1
    final.append(keep)
out = sorted(final, key=lambda r: (DAYS.index([d for d in DAYS if d.startswith(r['day'])][0]), hm(r['start']), r['room'], r['course']))
print(f'\nAFTER MERGE: {len(out)} sessions (dropped {dropped} duplicate listings)')
print('no-title left:', [r['course'] for r in out if r.get('no_title')])
print('rooms:', sorted({r['room'] for r in out}))
print('clash check:', len(find_clashes(out, lambda r: r['teacher'])), 'teacher,',
      len(find_clashes([r for r in out if not r['combined']], lambda r: r['room'])), 'room')
# rebuild registries on final data
courses, teachers, rooms, groups = {}, {}, {}, {}
for r in out:
    c = courses.setdefault(r['course'], {'code': r['course'], 'title': r['title'], 'dept': r['dept'], 'sessions': 0, 'groups': [], 'noTitle': bool(r.get('no_title'))})
    c['sessions'] += 1
    for g in r['groups']:
        if g['label'] not in c['groups']: c['groups'].append(g['label'])
    t = teachers.setdefault(r['teacher'], {'name': r['teacher'], 'sessions': 0, 'courses': []})
    t['sessions'] += 1
    if r['course'] not in t['courses']: t['courses'].append(r['course'])
    rm = rooms.setdefault(r['room'], {'code': r['room'], 'building': r['building'], 'dept': r['dept'], 'sessions': 0})
    rm['sessions'] += 1
    for g in r['groups']:
        gr = groups.setdefault(g['label'], {'label': g['label'], 'sessions': 0, 'courses': [], 'program': g['program'], 'intake': g['intake'], 'semester': g['semester'], 'track': g['track'], 'kind': g['kind']})
        gr['sessions'] += 1
        if r['course'] not in gr['courses']: gr['courses'].append(r['course'])
data = {'sessions': out,
  'courses': sorted(courses.values(), key=lambda c: c['code']),
  'teachers': sorted(teachers.values(), key=lambda t: t['name']),
  'rooms': sorted(rooms.values(), key=lambda r: (r['building'], r['code'])),
  'groups': sorted(groups.values(), key=lambda g: (g['program'], g['intake'], g['semester'], g['track']))}
json.dump(data, open('/home/user/work/timetable.json','w'), indent=1)
print(f"FINAL: {len(out)} sessions · {len(courses)} courses · {len(teachers)} teachers · {len(rooms)} rooms · {len(groups)} groups")
with open('/home/user/work/timetable.csv','w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['course_code','course_title','teacher','day','start_time','end_time','room','building','group','program','track','intake','semester','session_type','combined_id'])
    for r in out:
        for g in r['groups']:
            w.writerow([r['course'], r['title'], r['teacher'], r['day'], r['start'], r['end'], r['room'], r['building'],
                        g['label'], g['program'], g['track'], g['intake'], g['semester'], g['kind'], r['combined'] or ''])
print('\nGroups:')
for g in data['groups']: print(f"  {g['label']:<45} {g['sessions']:>2} sessions  {len(g['courses'])} courses")
