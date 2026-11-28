'use client';

import React, { useMemo, useState } from 'react';
import { GraduationCap, Users2, Search, CalendarRange, BookOpen } from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Avatar, Bar, Card, CardHeader, Chip, Drawer, Empty, Segmented, Stat, cls } from '@/components/ui.jsx';
import TimetableGrid, { SessionRow } from '@/components/TimetableGrid.jsx';
import { DAYS, durationHrs, toMin } from '@/lib/domain.js';

const PROGRAM_TONE = { 'BSCS-SE': 'info', 'BSCS-DS': 'hold', BSSE: 'spruce', MSSE: 'free', 'MSSE-W': 'busy' };

export default function Groups() {
  const app = useApp();
  const { SEED, sessions, lookups } = app;
  const [program, setProgram] = useState('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);

  const groups = useMemo(() => SEED.groups
    .filter((g) => (program === 'all' || g.program === program) && (!query || `${g.label} ${g.program} ${g.track} ${g.intake} sem${g.semester}`.toLowerCase().includes(query.toLowerCase())))
    .map((g) => {
      const mine = sessions.filter((s) => s.groupIds?.includes(g.id));
      const hours = mine.reduce((a, s) => a + durationHrs(s), 0);
      const days = new Set(mine.map((s) => s.day)).size;
      const teachers = new Set(mine.map((s) => s.teacherId));
      const firstStart = mine.length ? mine.reduce((a, s) => Math.min(a, toMin(s.start)), 24 * 60) : null;
      const lastEnd = mine.length ? mine.reduce((a, s) => Math.max(a, toMin(s.end)), 0) : null;
      return { g, mine, hours: Math.round(hours), days, teachers: teachers.size, firstStart, lastEnd };
    }), [SEED.groups, sessions, program, query]);

  const programs = ['all', ...new Set(SEED.groups.map((g) => g.program))];
  const totalStudents = SEED.groups.reduce((a, g) => a + g.studentCount, 0);
  const busiest = DAYS.map((d) => ({ day: d, count: sessions.filter((s) => s.day === d).length }))
    .sort((a, b) => b.count - a.count)[0];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Class groups" value={SEED.groups.length} sub={`${Math.max(0, programs.length - 1)} programmes`} icon={GraduationCap} />
        <Stat label="Students" value={totalStudents} sub="across active sections" icon={Users2} tone="info" />
        <Stat label="Courses delivered" value={SEED.courses.length} sub={`${sessions.length} sessions a week`} icon={BookOpen} tone="hold" />
        <Stat label="Busiest day" value={busiest?.count ? busiest.day : 'â€”'} sub={`${busiest?.count || 0} sessions across all sections`} icon={CalendarRange} tone="free" />
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Segmented value={program} onChange={setProgram} options={programs.map((p) => ({ value: p, label: p === 'all' ? `All (${SEED.groups.length})` : p }))} className="flex-wrap" />
          <label className="relative w-full sm:ml-auto sm:w-auto">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input className="field w-full pl-8 sm:w-60" placeholder="Section, intake or semester…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.map(({ g, mine, hours, days, teachers, firstStart, lastEnd }) => {
          const tone = PROGRAM_TONE[g.program] || 'spruce';
          return (
            <Card key={g.id} className="cursor-pointer p-4 transition-shadow hover:shadow-pop" onClick={() => setOpen(g)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Chip tone={tone}>{g.program}</Chip>
                    <span className="text-[11px] font-semibold text-ink-soft">Sem #{g.semester}</span>
                  </div>
                  <p className="mt-2 truncate font-display text-[15px] font-bold leading-tight">{g.track}</p>
                  <p className="truncate text-[11.5px] text-ink-soft">{g.intake} intake Â· {g.studentCount} students</p>
                </div>
                <div className="text-right">
                  <p className="tnum font-display text-lg font-bold">{mine.length}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">sessions</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {g.courses.slice(0, 5).map((c) => <Chip key={c} tone="ink">{c}</Chip>)}
                {g.courses.length > 5 && <Chip tone="spruce">+{g.courses.length - 5}</Chip>}
              </div>

              <div className="mt-3.5 space-y-1.5">
                <Bar value={Math.min(1, mine.length / 20)} tone={tone === 'busy' ? 'busy' : tone === 'hold' ? 'hold' : 'spruce'} />
                <div className="flex items-center justify-between text-[11px] text-ink-soft">
                  <span className="tnum">{hours}h contact Â· {teachers} teachers</span>
                  <span className="tnum">{days} days{firstStart != null ? ` Â· ${String(Math.floor(firstStart / 60)).padStart(2, '0')}:${String(firstStart % 60).padStart(2, '0')}â€“${String(Math.floor(lastEnd / 60)).padStart(2, '0')}:${String(lastEnd % 60).padStart(2, '0')}` : ''}</span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {groups.length === 0 && <Card className="p-4"><Empty icon={GraduationCap} title="No sections match" hint="Change the programme tab or clear the search." /></Card>}

      <Drawer open={!!open} onClose={() => setOpen(null)}
        title={open ? `${open.program} ${open.track}` : ''} subtitle={open ? `${open.intake} Â· Semester #${open.semester} Â· ${open.studentCount} students` : ''}>
        {open && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[['Sessions', sessions.filter((s) => s.groupIds?.includes(open.id)).length],
                ['Contact', `${Math.round(sessions.filter((s) => s.groupIds?.includes(open.id)).reduce((a, s) => a + durationHrs(s), 0))}h`],
                ['Courses', open.courses.length]].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-paper-line bg-paper-sunken px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">{k}</p>
                  <p className="tnum mt-0.5 font-display text-lg font-bold">{v}</p>
                </div>
              ))}
            </div>

            <Card>
              <CardHeader title="Weekly grid" icon={CalendarRange} hint={`${DAYS.length}-day view`} />
              <div className="p-2">
                <TimetableGrid dense sessions={sessions.filter((s) => s.groupIds?.includes(open.id))}
                  onSelect={(s) => app.setToasts((t) => [...t, { id: Date.now(), tone: 'info', text: `${lookups.courses[s.courseId].code} Â· ${s.day} ${s.start}` }])} />
              </div>
            </Card>

            <Card>
              <CardHeader title="Courses & teachers" icon={BookOpen} hint={`${open.courses.length} courses this semester`} />
              <div className="divide-row">
                {open.courses.map((code) => {
                  const course = Object.values(lookups.courses).find((x) => x.code === code);
                  const taught = sessions.filter((s) => s.courseId === course?.id && s.groupIds?.includes(open.id));
                  const names = [...new Set(taught.map((s) => s.teacherId))].map((id) => lookups.teachers[id]);
                  return (
                    <div key={code} className="flex items-center gap-3 px-4 py-2.5">
                      {names[0] && <Avatar name={names[0].name} size={28} />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold">{code} Â· {course?.title}</p>
                        <p className="truncate text-[11px] text-ink-soft">{names.map((n) => n?.name).join(', ') || 'â€”'} Â· {taught.length} session{taught.length === 1 ? '' : 's'}</p>
                      </div>
                      <Chip tone="ink">{Math.round(taught.reduce((a, s) => a + durationHrs(s), 0))}h</Chip>
                    </div>
                  );
                })}
              </div>
            </Card>

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">Timetable</p>
              {sessions.filter((s) => s.groupIds?.includes(open.id))
                .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start.localeCompare(b.start))
                .map((s) => <SessionRow key={s.id} s={s} />)}
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
}

