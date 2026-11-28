'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Download, SlidersHorizontal, Trash2, Save, Printer, AlertTriangle, Lock, Search, X, UserCheck, Info, CalendarRange,
  BellRing, ArrowRight, Eye,
} from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import TimetableGrid from '@/components/TimetableGrid.jsx';
import { Alert, Button, Card, Chip, Drawer, Empty, Segmented, Select, Toggle, KeyValue } from '@/components/ui.jsx';
import { DAYS, DAY_FULL, durationHrs, validatePlacement } from '@/lib/domain.js';
import { toCSV } from '@/lib/importer.js';

const TIME_OPTIONS = (() => {
  const out = [];
  for (let m = 8 * 60; m <= 17 * 60; m += 15) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
})();

/* ------------------------------------------------- notice banner (absences) */
function AbsenceBanner() {
  const app = useApp();
  const router = useRouter();
  const live = app.myNotices.filter((n) => n.status !== 'cancelled');
  if (!live.length) return null;
  const [first, ...rest] = live;
  return (
    <Alert tone={first.substituteName ? 'free' : 'hold'} icon={BellRing}
      title={first.substituteName
        ? `${first.courseCode} on ${first.day} is covered by ${first.substituteName}`
        : `${first.teacherName} is unavailable — ${first.courseCode} on ${DAY_FULL[first.day]} is affected`}
      action={<button onClick={() => router.push('/notices')} className="btn-ghost btn-sm shrink-0">
        {app.role === 'student' ? 'Read message' : `All ${live.length} notices`} <ArrowRight size={13} />
      </button>}>
      {DAY_FULL[first.day]} {first.start}–{first.end}{first.roomNumber ? ` · ${first.roomNumber}` : ''} · {first.groupLabels.join(' + ')}
      {rest.length ? ` — and ${rest.length} more class${rest.length === 1 ? '' : 'es'} affected.` : '.'}
    </Alert>
  );
}

function TimetableContent() {
  const app = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState('all');
  const [pick, setPick] = useState('');
  const [query, setQuery] = useState('');
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState(null);

  const { sessions, lookups, role } = app;
  const editable = role === 'admin';

  // deep links from global search: /timetable?group=3 / ?teacher=1 / ?room=5 / ?course=12
  useEffect(() => {
    const map = { group: 'group', teacher: 'teacher', room: 'room', course: 'course' };
    for (const [key, m] of Object.entries(map)) {
      const v = params.get(key);
      if (v) { setMode(m); setPick(v); setConflictsOnly(false); setQuery(''); return; }
    }
  }, [params]);

  const clearUrlParams = () => router.replace('/timetable');

  const filtered = useMemo(() => {
    let list = app.scopeSessions || sessions;
    if (mode === 'group' && pick) list = list.filter((s) => s.groupIds?.includes(Number(pick)));
    if (mode === 'teacher' && pick) list = list.filter((s) => s.teacherId === Number(pick));
    if (mode === 'room' && pick) list = list.filter((s) => s.roomId === Number(pick));
    if (mode === 'course' && pick) list = list.filter((s) => s.courseId === Number(pick));
    if (mode === 'program' && pick) list = list.filter((s) => s.groupIds?.some((g) => lookups.groups[g]?.program === pick));
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((s) => {
        const c = lookups.courses[s.courseId], t = lookups.teachers[s.teacherId], r = lookups.rooms[s.roomId];
        return [c?.code, c?.title, t?.name, r?.number, ...(s.groupIds || []).map((g) => lookups.groups[g]?.label)].join(' ').toLowerCase().includes(q);
      });
    }
    if (conflictsOnly) {
      const ids = new Set(app.conflicts.flatMap((c) => [c.a?.id, c.b?.id]).filter(Boolean));
      list = list.filter((s) => ids.has(s.id));
    }
    return list;
  }, [app.scopeSessions, sessions, mode, pick, query, conflictsOnly, app.conflicts, lookups]);

  const stats = useMemo(() => {
    const hours = filtered.reduce((a, s) => a + durationHrs(s), 0);
    const days = new Set(filtered.map((s) => s.day)).size;
    const rooms = new Set(filtered.map((s) => s.roomId)).size;
    return { n: filtered.length, hours: Math.round(hours), days, rooms };
  }, [filtered]);

  const openSession = (s) => { setSelected(s); setDraft({ ...s }); };

  const saveDraft = () => {
    const moved = draft.day !== selected.day || draft.start !== selected.start || draft.end !== selected.end || draft.roomId !== selected.roomId;
    if (moved) {
      const issues = validatePlacement(sessions, draft, lookups);
      if (issues.length) { app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: 'Not saved', detail: issues[0] }]); return; }
    }
    app.updateSession(selected.id, { day: draft.day, start: draft.start, end: draft.end, roomId: draft.roomId, locked: draft.locked });
    setSelected(null);
  };

  const exportCsv = () => {
    const csv = toCSV(filtered, lookups);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'campusgrid-timetable.csv'; a.click();
    URL.revokeObjectURL(url);
    app.setToasts((t) => [...t, { id: Date.now(), tone: 'success', text: `Exported ${filtered.length} sessions to CSV.` }]);
  };

  const modeOptions = [
    { value: 'all', label: 'Everything' },
    { value: 'group', label: 'Class group' },
    { value: 'teacher', label: 'Teacher' },
    { value: 'room', label: 'Room' },
    { value: 'course', label: 'Course' },
    { value: 'program', label: 'Programme' },
  ];
  const pickOptions = mode === 'group' ? app.SEED.groups.map((g) => ({ value: g.id, label: g.label }))
    : mode === 'teacher' ? app.SEED.teachers.map((t) => ({ value: t.id, label: t.name }))
    : mode === 'room' ? app.SEED.rooms.map((r) => ({ value: r.id, label: `${r.number} · ${r.type}` }))
    : mode === 'course' ? app.SEED.courses.map((c) => ({ value: c.id, label: `${c.code} · ${c.title}` }))
    : mode === 'program' ? [...new Set(app.SEED.groups.map((g) => g.program).filter(Boolean))].map((p) => ({ value: p, label: p }))
    : [];

  const activeFilter = mode !== 'all' && pick
    ? (pickOptions.find((o) => String(o.value) === String(pick))?.label || '')
    : '';
  const selectionConflicts = selected ? app.conflicts.filter((c) => c.a?.id === selected.id || c.b?.id === selected.id) : [];
  const absent = selected ? app.absences.some((a) => a.teacherId === selected.teacherId && a.day === selected.day) : false;
  const substitute = selected ? app.substitutions.find((x) => x.sessionId === selected.id) : null;

  return (
    <div className="space-y-4">
      {/* toolbar */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-ink-faint">
            <SlidersHorizontal size={14} /> Filter
          </span>
          <Segmented value={mode} onChange={(v) => { setMode(v); setPick(''); clearUrlParams(); }} options={modeOptions} className="flex-wrap" />

          {mode !== 'all' && (
            <Select value={pick} onChange={(e) => setPick(e.target.value)} className="w-full sm:w-64"
              options={[{ value: '', label: 'Choose…' }, ...pickOptions]} />
          )}

          <label className="relative w-full sm:w-auto">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input className="field w-full pl-8 sm:w-56" placeholder="Refine results…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>

          <Toggle checked={conflictsOnly} onChange={setConflictsOnly} label="Conflicts" />
          <Toggle checked={compact} onChange={setCompact} label="Compact" />

          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:ml-auto sm:w-auto">
            <span className="tnum hidden text-[11px] text-ink-soft sm:block">
              <strong className="font-semibold text-ink">{stats.n}</strong> sessions · {stats.hours}h · {stats.days} days · {stats.rooms} rooms
            </span>
            <Button variant="ghost" size="sm" icon={Printer} onClick={() => window.print()} className="no-print">Print</Button>
            <Button variant="ghost" size="sm" icon={Download} onClick={exportCsv} className="no-print">CSV</Button>
          </div>
        </div>

        {(activeFilter || query || conflictsOnly) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-paper-line pt-2.5">
            <span className="text-[11px] font-semibold text-ink-soft">Active:</span>
            {activeFilter && (
              <button className="chip tone-spruce" onClick={() => { setMode('all'); setPick(''); clearUrlParams(); }}>
                {activeFilter} <X size={11} />
              </button>
            )}
            {query && <button className="chip tone-info" onClick={() => setQuery('')}>“{query}” <X size={11} /></button>}
            {conflictsOnly && <button className="chip tone-busy" onClick={() => setConflictsOnly(false)}>conflicts only <X size={11} /></button>}
          </div>
        )}
      </Card>

      <AbsenceBanner />

      {app.conflicts.length > 0 && !conflictsOnly && (
        <Alert tone="busy" icon={AlertTriangle}
          title={`${app.conflicts.length} conflict${app.conflicts.length > 1 ? 's' : ''} ${role === 'admin' ? 'in the current plan' : role === 'teacher' ? 'in your classes' : 'in your section'}`}
          action={<button className="btn-ghost btn-sm shrink-0" onClick={() => router.push('/conflicts')}>Open resolver</button>}>
          {role === 'admin'
            ? 'Drag a class in the grid below, or let the resolver suggest a free slot.'
            : 'The admin resolves these — the card below shows which class is affected.'}
        </Alert>
      )}

      {role !== 'admin' && (
        <Alert tone={role === 'student' ? 'free' : 'info'} icon={role === 'student' ? Eye : Lock}
          title={role === 'student' ? `Read-only — ${app.lookups.groups[app.user?.groupId]?.label || 'Public Student View'}` : `Your own classes only — ${app.user?.name}`}>
          {role === 'student'
            ? 'This grid cannot be changed from the student view. Use Live campus to see who is teaching right now, and My Messages for anything that changed.'
            : 'Classes you cover appear here too. Open Live campus during your class to press “Class started”, then “Mark taken” — or “Mark leave” if it is not held.'}
        </Alert>
      )}

      <TimetableGrid sessions={filtered} editable={editable} onSelect={openSession} dense={compact} showLegend />

      {filtered.length === 0 && (
        <Card className="p-4">
          <Empty icon={CalendarRange} title="No sessions match these filters"
            hint="Clear a filter or pick a different group, teacher or room."
            action={<Button size="sm" onClick={() => { setMode('all'); setPick(''); setQuery(''); setConflictsOnly(false); clearUrlParams(); }}>Clear filters</Button>} />
        </Card>
      )}

      {/* detail drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${lookups.courses[selected.courseId]?.code} · ${lookups.courses[selected.courseId]?.title}` : ''}
        subtitle={selected ? `${durationHrs(selected)}h ${selected.kind} · ${DAY_FULL[selected.day]} ${selected.start}–${selected.end}` : ''}
        actions={editable && selected ? (
          <>
            <Button icon={Save} onClick={saveDraft}>Save change</Button>
            <Button variant="ghost" onClick={() => { app.updateSession(selected.id, { locked: !selected.locked }); setSelected(null); }}>
              <Lock size={14} /> {selected.locked ? 'Unlock' : 'Lock slot'}
            </Button>
            <Button variant="danger" icon={Trash2} className="ml-auto" onClick={() => { app.removeSession(selected.id); setSelected(null); }}>Remove</Button>
          </>
        ) : null}>
        {selected && (
          <>
            {selectionConflicts.map((c, i) => <Alert key={i} tone="busy" title={c.type === 'teacher' ? 'Teacher double-booked' : c.type === 'room' ? 'Room double-booked' : c.type === 'group' ? 'Group clash' : 'Rule advisory'}>{c.message}</Alert>)}
            {absent && <Alert tone="hold" icon={UserCheck} title={`${lookups.teachers[selected.teacherId]?.name} is marked absent on ${selected.day}`}>Assign cover from the Absence Cover page.</Alert>}
            {substitute && <Alert tone="free" title={`Covered by ${lookups.teachers[substitute.teacherId]?.name}`}>Substitute recorded for this session.</Alert>}

            <KeyValue items={[
              ['Teacher', lookups.teachers[selected.teacherId]?.name],
              ['Room', `${lookups.rooms[selected.roomId]?.number} · ${lookups.rooms[selected.roomId]?.type}`],
              ['Time', `${selected.start} – ${selected.end}`],
              ['Type', selected.kind],
              ['Course', `${lookups.courses[selected.courseId]?.code}`],
              ['Department', lookups.courses[selected.courseId]?.dept],
            ]} />

            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-faint">Class groups · {selected.groupIds.length}</p>
              <div className="flex flex-wrap gap-1.5">
                {(selected.groupIds || []).map((g) => <Chip key={g} tone="spruce">{lookups.groups[g]?.label}</Chip>)}
              </div>
            </div>

            {selected.combined && (
              <Alert tone="info" icon={Info} title="Combined class">
                Several sections are taught together in this session (combined-group id {selected.combined}) — moving it moves every section at once.
              </Alert>
            )}

            {editable && (
              <Card className="p-3.5">
                <p className="mb-3 text-[12px] font-bold uppercase tracking-wider text-ink-faint">Move or edit</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-[11px] font-semibold text-ink-soft">Day
                    <Select size="sm" className="mt-1" value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })} options={DAYS} />
                  </label>
                  <label className="text-[11px] font-semibold text-ink-soft">Room
                    <Select size="sm" className="mt-1" value={draft.roomId} onChange={(e) => setDraft({ ...draft, roomId: Number(e.target.value) })}
                      options={app.SEED.rooms.map((r) => ({ value: r.id, label: `${r.number} · ${r.capacity} seats` }))} />
                  </label>
                  <label className="text-[11px] font-semibold text-ink-soft">Start
                    <Select size="sm" className="mt-1" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} options={TIME_OPTIONS} />
                  </label>
                  <label className="text-[11px] font-semibold text-ink-soft">End
                    <Select size="sm" className="mt-1" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} options={TIME_OPTIONS} />
                  </label>
                </div>
                <div className="mt-3"><Toggle checked={!!draft.locked} onChange={(v) => setDraft({ ...draft, locked: v })} label="Lock this slot (planner keeps it where it is)" /></div>
                {(() => {
                  const issues = validatePlacement(sessions, draft, lookups);
                  const moved = draft.day !== selected.day || draft.start !== selected.start || draft.end !== selected.end || draft.roomId !== selected.roomId;
                  if (!moved) return null;
                  return issues.length
                    ? <Alert tone="busy" className="mt-3" title="This move would break a rule">{issues[0]}</Alert>
                    : <Alert tone="free" className="mt-3" title="Move is valid">No teacher, room or section clashes — safe to save.</Alert>;
                })()}
              </Card>
            )}
          </>
        )}
      </Drawer>
    </div>
  );
}

export default function TimetablePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-ink-soft">Loading timetable…</div>}>
      <TimetableContent />
    </Suspense>
  );
}
