'use client';

import React, { useMemo, useState } from 'react';
import { Mail, Building2, CalendarX2, Search, Users, TrendingUp, Clock3, GraduationCap, UserPlus, Trash2, ShieldCheck, Lock, X } from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Avatar, Bar, Button, Card, CardHeader, Chip, Drawer, Empty, Segmented, Select, Stat, cls } from '@/components/ui.jsx';
import TimetableGrid, { SessionRow } from '@/components/TimetableGrid.jsx';
import { DAYS, teacherLoad, durationHrs } from '@/lib/domain.js';

export default function Teachers() {
  const app = useApp();
  const { SEED, sessions, lookups } = app;
  const [open, setOpen] = useState(null);
  const [absentDay, setAbsentDay] = useState(DAYS[0]);
  const [sort, setSort] = useState('hours');
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [adding, setAdding] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [draft, setDraft] = useState({ name: '', email: '', password: '', employeeId: '', dept: '', maxHours: 18, homeBuilding: app.SEED.buildings[0]?.id || 1 });

  const mineOnly = app.role === 'teacher' && app.user?.teacherId;

  const rows = useMemo(() => SEED.teachers
    .filter((t) => !mineOnly || t.id === app.user.teacherId)
    .map((t) => {
      const load = teacherLoad(sessions, t.id);
      return {
        t, ...load, courses: (t.courses || []).map((c) => lookups.courses[Object.values(lookups.courses).find((x) => x.code === c)?.id]).filter(Boolean),
        absent: app.absences.filter((a) => a.teacherId === t.id),
      };
    })
    .filter(({ t, hours, courses }) => {
      if (query && !`${t.name} ${t.dept} ${courses.map((c) => c.code).join(' ')}`.toLowerCase().includes(query.toLowerCase())) return false;
      if (scope === 'over' && hours <= t.maxHours) return false;
      if (scope === 'idle' && hours !== 0) return false;
      return true;
    })
    .sort((a, b) => (sort === 'hours' ? b.hours - a.hours : sort === 'name' ? a.t.name.localeCompare(b.t.name) : b.sessions - a.sessions)),
    [SEED.teachers, sessions, lookups, sort, query, scope, app.absences, mineOnly, app.user]);

  const totalHours = rows.reduce((a, r) => a + r.hours, 0);
  const overCap = rows.filter((r) => r.hours > r.t.maxHours).length;
  const absenceCount = app.absences.length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Teaching staff" value={SEED.teachers.length} sub={`${new Set(SEED.teachers.map((t) => t.dept)).size} departments`} icon={Users} />
        <Stat label="Scheduled hours" value={`${Math.round(totalHours)}h`} sub={`avg ${SEED.teachers.length ? (totalHours / SEED.teachers.length).toFixed(1) : '0.0'}h per teacher`} icon={Clock3} tone="info" />
        <Stat label="Over cap" value={overCap} sub={overCap ? 'needs rebalancing' : 'all inside weekly caps'} icon={TrendingUp} tone={overCap ? 'busy' : 'free'} />
        <Stat label="Away today" value={absenceCount} sub={absenceCount ? 'cover required' : 'full attendance'} icon={CalendarX2} tone={absenceCount ? 'hold' : 'free'} />
      </div>

      {app.role === 'teacher' && (
        <Alert tone="info" icon={Lock} title="Your staff record">
          This is your own card â€” hours, classes and absence. Sign in as the admin to change the timetable or manage other teachers.
        </Alert>
      )}
      {app.role === 'student' && (
        <Alert tone="free" icon={ShieldCheck} title="Read-only staff list">
          Students can look up who teaches what and how loaded each teacher is; nothing on this page can be changed from a student view.
        </Alert>
      )}

      {app.can.manageTeachers && (
        <Card className="flex flex-wrap items-center gap-3 p-3">
          <UserPlus size={16} className="text-spruce" />
          <p className="mr-auto text-[12.5px] text-ink-soft">
            {SEED.teachers.length} teachers on the payroll â€” add a new member of staff, or remove one who has left.
            Removing a teacher keeps their classes on the plan and queues them for a new teacher.
          </p>
          <Button icon={UserPlus} onClick={() => setAdding(true)}>Add teacher</Button>
        </Card>
      )}

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Segmented value={scope} onChange={setScope} options={[
            { value: 'all', label: `All (${SEED.teachers.length})` },
            { value: 'over', label: `Over cap (${SEED.teachers.filter((t) => sessions.filter((s) => s.teacherId === t.id).reduce((a, s) => a + durationHrs(s), 0) > t.maxHours).length})` },
          ]} />
          <label className="relative w-full sm:w-auto">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input className="field w-full pl-8 sm:w-56" placeholder="Name, department or course…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <Select size="sm" className="w-full sm:ml-auto sm:w-48" value={sort} onChange={(e) => setSort(e.target.value)}
            options={[{ value: 'hours', label: 'Sort: weekly hours' }, { value: 'sessions', label: 'Sort: session count' }, { value: 'name', label: 'Sort: name' }]} />
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ t, hours, sessions: n, gaps, courses, absent }) => {
          const util = hours / t.maxHours;
          const state = absent.length ? 'absent' : hours > t.maxHours ? 'over' : util > 0.8 ? 'busy' : 'ok';
          const tone = { absent: 'hold', over: 'busy', busy: 'hold', ok: 'free' }[state];
          const label = { absent: `absent ${absent.map((a) => a.day).join(', ')}`, over: 'over cap', busy: 'loaded', ok: 'available' }[state];
          return (
            <Card key={t.id} className="cursor-pointer p-4 transition-shadow hover:shadow-pop" onClick={() => setOpen(t)}>
              <div className="flex items-start gap-3">
                <Avatar name={t.name} size={40} tone={tone === 'busy' ? 'busy' : tone === 'hold' ? 'hold' : 'spruce'} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[15px] font-bold leading-tight">{t.name}</p>
                  <p className="mt-0.5 truncate text-[11.5px] text-ink-soft">{t.dept} Â· {lookups.buildings[t.homeBuilding]?.code}</p>
                </div>
                <Chip tone={tone} dot>{label}</Chip>
              </div>

              <div className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-soft">
                  <span className="tnum"><strong className="font-semibold text-ink">{hours}h</strong> of {t.maxHours}h cap</span>
                  <span className="tnum">{n} sessions Â· {Math.round(gaps)}h gaps</span>
                </div>
                <Bar value={util} tone={hours > t.maxHours ? 'busy' : util > 0.8 ? 'hold' : 'spruce'} />
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {courses.slice(0, 4).map((c) => <Chip key={c.code} tone="spruce">{c.code}</Chip>)}
                {courses.length > 4 && <Chip tone="ink">+{courses.length - 4}</Chip>}
              </div>
            </Card>
          );
        })}
      </div>

      {rows.length === 0 && <Card className="p-4"><Empty icon={Users} title="No teachers match" hint="Try a different name or clear the filter." /></Card>}

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name} subtitle={open ? `${open.dept} Â· ${lookups.buildings[open.homeBuilding]?.name}` : ''}
        actions={open ? (
          <>
            <Button variant="ghost" icon={Mail} onClick={() => { navigator.clipboard?.writeText(open.email); app.setToasts((x) => [...x, { id: Date.now(), tone: 'success', text: 'E-mail copied to clipboard.' }]); }}>Copy e-mail</Button>
            <Button variant="ghost" icon={Building2}>{lookups.buildings[open.homeBuilding]?.code}</Button>
            {app.can.manageTeachers && (
              <Button variant="danger" icon={Trash2} onClick={() => setConfirmRemove(open)}>Remove teacher</Button>
            )}
          </>
        ) : null}>
        {open && (
          <>
            {(() => {
              const load = teacherLoad(sessions, open.id);
              return (
                <div className="grid grid-cols-3 gap-2">
                  {[['Sessions', load.sessions], ['Hours', `${load.hours}h`], ['Idle gaps', `${Math.round(load.gaps)}h`]].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-paper-line bg-paper-sunken px-3 py-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">{k}</p>
                      <p className="tnum mt-0.5 font-display text-lg font-bold">{v}</p>
                    </div>
                  ))}
                </div>
              );
            })()}

            <Card>
              <CardHeader title="Weekly grid" icon={GraduationCap} hint={`${sessions.filter((s) => s.teacherId === open.id).length} sessions placed`} />
              <div className="p-2">
                <TimetableGrid dense sessions={sessions.filter((s) => s.teacherId === open.id)} days={DAYS}
                  onSelect={(s) => app.setToasts((t) => [...t, { id: Date.now(), tone: 'info', text: `${lookups.courses[s.courseId].code} Â· ${s.day} ${s.start}â€“${s.end}` }])} />
              </div>
            </Card>

            <Card>
              <CardHeader title="Sign-in account" icon={Lock} hint="Managed via User Management" />
              <div className="space-y-1.5 p-3.5 text-[12.5px]">
                <p><span className="text-ink-soft">Name / e-mail:</span> <strong className="font-semibold">{open.name}</strong> Â· {open.email || 'Not set'}</p>
                {open.employeeId && <p><span className="text-ink-soft">Employee ID:</span> <code className="rounded bg-paper-sunken px-1.5 py-0.5 font-semibold">{open.employeeId}</code></p>}
                <p className="text-[11.5px] text-ink-soft">Teacher rights: report own absence, start/finish their classes, message their classes, and mark a class not held.</p>
              </div>
            </Card>

            <Card>
              <CardHeader title="Absence" icon={CalendarX2} tone="hold" hint="Mark a day away to open cover planning" />
              <div className="flex gap-2 p-3.5">
                <Select value={absentDay} onChange={(e) => setAbsentDay(e.target.value)} options={DAYS} />
                <Button icon={CalendarX2} disabled={!app.can.markAbsence || (app.role === 'teacher' && open.id !== app.user.teacherId)}
                  onClick={() => app.setAbsence(open.id, absentDay, 'Marked from teacher card')}>Mark absent</Button>
              </div>
              {app.absences.filter((a) => a.teacherId === open.id).map((a) => (
                <div key={a.day} className="mx-3.5 mb-3 flex items-center justify-between rounded-lg border border-busy/30 bg-busy-tint px-3 py-2 text-[13px] text-busy-ink">
                  Absent {a.day}
                  <button className="font-semibold underline" onClick={() => app.clearAbsence(open.id, a.day)}>clear</button>
                </div>
              ))}
            </Card>

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">All sessions Â· {sessions.filter((s) => s.teacherId === open.id).length}</p>
              {sessions.filter((s) => s.teacherId === open.id)
                .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start.localeCompare(b.start))
                .map((s) => <SessionRow key={s.id} s={s} />)}
            </div>
          </>
        )}
      </Drawer>

      {/* ---------------------------------------------------------- add teacher */}
      <Drawer open={adding} onClose={() => setAdding(false)} title="Add a teacher" subtitle="Creates a teacher account in the database"
        actions={<>
          <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
          <Button icon={UserPlus} onClick={async () => { const t = await app.addTeacher(draft); if (t) { setAdding(false); setDraft({ name: '', email: '', password: '', employeeId: '', dept: '', maxHours: 18, homeBuilding: app.SEED.buildings[0]?.id || 1 }); } }}>Create account</Button>
        </>}>
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Full name</span>
            <input className="field" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Full name" required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">E-mail</span>
            <input className="field" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} placeholder="teacher@example.edu" required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Password</span>
            <input className="field" type="password" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} placeholder="Set initial password" required />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Department</span>
              <input className="field" value={draft.dept} onChange={(e) => setDraft({ ...draft, dept: e.target.value })} placeholder="Department" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Employee ID</span>
              <input className="field" value={draft.employeeId} onChange={(e) => setDraft({ ...draft, employeeId: e.target.value })} placeholder="Optional ID" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Weekly cap (h)</span>
              <input className="field" type="number" min="1" max="30" value={draft.maxHours} onChange={(e) => setDraft({ ...draft, maxHours: e.target.value })} />
            </label>
          </div>
          <Alert tone="info" icon={Lock} title="What the new account can do">
            Teachers sign in with their email or employee ID and assigned password. They see their own timetable, manage class status, and message enrolled students.
          </Alert>
        </div>
      </Drawer>

      {/* ------------------------------------------------------- remove teacher */}
      {confirmRemove && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setConfirmRemove(null)}>
          <Card className="w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-busy-tint text-busy-ink"><Trash2 size={16} /></span>
              <div>
                <p className="font-display text-[16px] font-bold">Remove {confirmRemove.name}?</p>
                <p className="mt-1 text-[12.5px] text-ink-soft">
                  {sessions.filter((s) => s.teacherId === confirmRemove.id).length} class
                  {sessions.filter((s) => s.teacherId === confirmRemove.id).length === 1 ? '' : 'es'} on the plan stay put and are queued for a new teacher â€”
                  their account stops working immediately.
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmRemove(null)}>Keep teacher</Button>
              <Button variant="danger" icon={Trash2} onClick={() => { app.removeTeacher(confirmRemove.id); setConfirmRemove(null); setOpen(null); }}>Remove</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

