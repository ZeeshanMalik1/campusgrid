import json, re, collections, csv

pages = json.load(open('/home/user/work/raw_pages.json'))

# page -> list of (centre_y, room_code, building, dept)
SECTION = {
  3:  [(266, 'CR-224', 'NAB', 'Software Engineering')],
  4:  [(266, 'CR-225', 'NAB', 'Software Engineering')],
  5:  [(266, 'CR-226', 'NAB', 'Software Engineering')],
  6:  [(266, 'CR-227', 'NAB', 'Software Engineering')],
  7:  [(170, 'CR-236', 'NAB', 'Communication and Media Studies'), (410, 'CR-237', 'NAB', 'Communication and Media Studies')],
  8:  [(289, 'L-03',   'MAB', 'Software Engineering')],
  9:  [(266, 'L-02',   'NAB', 'Software Engineering')],
  10: [(266, 'CR-240', 'NAB', 'Software Engineering')],
  11: [(266, 'Hall-2', 'NAB', 'Software Engineering')],
  12: [(147, 'AB-CR-NO-75', 'AB', 'Islamic Studies')],
  13: [(45,  'Online', 'Online', 'Software Engineering')],
}
COMBINED_ROOMS = [('OKM CR-90','OKM'), ('SSB CR-106','SSB'), ('JB-CR-No-3','JB'), ('SSB L-01','SSB'),
                  ('Committee Room (Staff Room)','—'), ('JB-CR-No-17','JB'), ('JB-CR-No-19','JB'), ('JB-CR-No-46','JB'), ('Online-2','Online')]

prog_short = [
  ('BS in Computer Science - Specialization in Software Engineering', 'BSCS-SE'),
  ('BS in Computer Science - Specialization in Data Science',        'BSCS-DS'),
  ('BS in Software Engineering',                                     'BSSE'),
  ('MS Software Engineering (Weekend)',                              'MSSE-W'),
  ('MS Software Engineering',                                        'MSSE'),
]
def parse_group(g):
    g = re.sub(r'\s+', ' ', g).strip()
    prog = next((s for full, s in prog_short if g.startswith(full)), None)
    track = re.search(r'(Regular|Self Support)\s*(\d)?', g)
    intake = re.search(r'\(\s*(Fall|Spring)\s*(\d{4})', g)
    sem = re.search(r'Semester#?(\d+)', g)
    kind = 'Practical' if re.search(r'Practical', g) else ('Lab' if re.search(r'\bLab\b', g) else 'Theory')
    track_name = (track.group(1) + ((' ' + track.group(2)) if track and track.group(2) else '')) if track else 'Regular'
    return {
      'full': g, 'program': prog or 'Other', 'track': track_name,
      'intake': f'{intake.group(1)} {intake.group(2)}' if intake else '', 'semester': int(sem.group(1)) if sem else 0,
      'kind': kind,
      'label': f'{prog or "Other"} {track_name} · {(intake.group(1) + " " + intake.group(2)) if intake else ""} · Sem#{sem.group(1) if sem else "?"}'
    }

TIME = re.compile(r'\((\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\)')
def parse_block(lines):
    text = re.sub(r'\s+', ' ', ' '.join(lines)).strip()
    m = TIME.search(text)
    if not m: return None
    start = f'{int(m.group(1)):02d}:{m.group(2)}'
    end   = f'{int(m.group(3)):02d}:{m.group(4)}'
    # everything before the (time) that starts the last sentence = teacher
    pre = text[:m.start()].strip()
    teacher = re.split(r'(?<=[a-z])\s(?=[A-Z])', pre)[-1] if pre else ''
    # combined class id
    cm = re.search(r'Combined Class \((\d+)\)', text)
    # course code
    cmatch = re.search(r'#\s*([A-Za-z]{2,6})\s*-\s*(\d{2,4})', text)
    if not cmatch: return None
    code = f'{cmatch.group(1).upper()}-{cmatch.group(2)}'
    title = text[:cmatch.start()].strip(' -–')
    after = text[cmatch.end():]
    after = re.sub(r'Combined Class \(\d+\)', '', after)
    gm = re.search(r'(BS in|MS in|MS )[^()]*?(?=\)|$|\s*\(?\s*(Fall|Spring))', after) # fallback
    # group = text from after-code up to teacher name
    group = after
    if teacher and teacher in after: group = after.split(teacher)[0]
    group = re.sub(r'\s+', ' ', group).strip()
    if not group: group = 'Unassigned group'
    return {'course': code, 'title': re.sub(r'\s+', ' ', title), 'teacher': teacher,
            'start': start, 'end': end, 'combined': int(cm.group(1)) if cm else None, 'group_raw': group}

records = []
for e in pages:
    if e['kind'] != 'grid': continue
    pi = e['page']
    blocks = e['classes']
    if pi in SECTION:
        secs = SECTION[pi]
        for c in blocks:
            y0 = c['y'][0]
            if len(secs) == 1: room, bld, dept = secs[0][1], secs[0][2], secs[0][3]
            else:
                # nearest label centre
                room, bld, dept = min(secs, key=lambda s: abs(s[0]-y0))[1:]
            p = parse_block(c['lines'])
            if not p: print('PARSE FAIL page', pi, c['y'], c['lines']); continue
            p.update(page=pi, day=c['day'], room=room, building=bld, dept=dept)
            records.append(p)
    else:  # combined pages 14 & 15
        for c in blocks:
            p = parse_block(c['lines'])
            if not p: print('PARSE FAIL page', pi, c['y'], c['lines']); continue
            p.update(page=pi, day=c['day'], room=None, building=None, dept='Software Engineering')
            records.append(p)

# de-duplicate repeated combined sessions (same session listed once per group)
uniq, groups_of = [], {}
for r in records:
    if r['combined']:
        key = (r['course'], r['combined'], r['day'], r['start'], r['end'], r['teacher'])
        groups_of.setdefault(key, {'groups': [], 'rec': r})
        groups_of[key]['groups'].append(parse_group(r['group_raw']))
        continue
    r['group'] = parse_group(r['group_raw']); r['groups'] = [r['group']]
    uniq.append(r)
for i, (key, v) in enumerate(sorted(groups_of.items())):
    r = v['rec'].copy()
    r['room'], r['building'] = COMBINED_ROOMS[i % len(COMBINED_ROOMS)]
    r['room'] = f"{r['room']} (combined)"
    r['groups'] = v['groups']; r['group'] = v['groups'][0]
    uniq.append(r)

# courses, teachers, rooms, groups registries
courses, teachers, rooms, groups = {}, {}, {}, {}
for r in uniq:
    c = courses.setdefault(r['course'], {'code': r['course'], 'title': r['title'], 'dept': r['dept'], 'sessions': 0, 'groups': set(), 'kind': r['group']['kind']})
    c['sessions'] += 1
    c['groups'] |= {g['label'] for g in r['groups']}
    t = teachers.setdefault(r['teacher'], {'name': r['teacher'], 'sessions': 0, 'courses': set(), 'combined': bool(r['combined'])})
    t['sessions'] += 1; t['courses'].add(r['course'])
    rn = r['room']
    rm = rooms.setdefault(rn, {'code': rn, 'building': r['building'], 'sessions': 0, 'combined': bool(r['combined'])})
    rm['sessions'] += 1
    for g in r['groups']:
        gr = groups.setdefault(g['label'], {'label': g['label'], 'meta': g, 'sessions': 0, 'courses': set()})
        gr['sessions'] += 1; gr['courses'].add(r['course'])

def hm(s): h,m = s.split(':'); return int(h)*60+int(m)
def clash(records, keyf, name):
    by = collections.defaultdict(list)
    for r in records:
        by[(keyf(r), r['day'])].append(r)
    n = 0
    for k, rs in by.items():
        rs.sort(key=lambda r: r['start'])
        for a, b in zip(rs, rs[1:]):
            if hm(b['start']) < hm(a['end']):
                n += 1
                if n <= 5: print(f'  {name} clash: {a["course"]} {a["start"]}-{a["end"]} vs {b["course"]} {b["start"]}-{b["end"]} on {a["day"]}')
    return n

print(f'\nSessions: {len(uniq)} | courses {len(courses)} | teachers {len(teachers)} | rooms {len(rooms)} | groups {len(groups)}')
tc = clash(uniq, lambda r: r['teacher'], 'TEACHER')
rc = clash([r for r in uniq if not r['combined']], lambda r: r['room'], 'ROOM')
print('teacher clashes:', tc, '| room clashes (non-combined):', rc)
days = collections.Counter(r['day'] for r in uniq)
print('by day:', dict(days))
hrs = sorted(set(r['start'] for r in uniq))
print('start times:', hrs)
kinds = collections.Counter(r['group']['kind'] for r in uniq)
print('kinds:', dict(kinds))
print('\nGroups:')
for g in sorted(groups.values(), key=lambda g: (g['meta']['program'], g['meta']['intake'], g['meta']['semester'], g['meta']['track'])):
    print(f"  {g['label']:<50} {g['sessions']:>3} sessions  {len(g['courses'])} courses")
json.dump({'sessions': uniq,
           'courses': [{**v, 'groups': sorted(v['groups'])} for v in courses.values()],
           'teachers': [{**v, 'courses': sorted(v['courses'])} for v in teachers.values()],
           'rooms': list(rooms.values()),
           'groups': [{**v, 'courses': sorted(v['courses'])} for v in groups.values()]},
          open('/home/user/work/timetable.json','w'), indent=1)
