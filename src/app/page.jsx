'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarRange, DoorOpen, GraduationCap, TriangleAlert, UserCheck, Clock3, Radio, Users,
  ArrowRight, Activity, Layers, Building2, Sparkles, BellRing,
} from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Card, CardHeader, Chip, Stat, Bar, Empty, Avatar, NavRow, Alert, cls } from '@/components/ui.jsx';
import { SessionRow, subjectClass } from '@/components/TimetableGrid.jsx';
import { DAYS, DAY_FULL, toMin, durationHrs, utilization, roomLoad, peakHours } from '@/lib/domain.js';

/* ------------------------------------------------- notice banner (absences) */
function AbsenceBanner({ limit = 1 }) {
  const app = useApp();
  const nav = useRouter();
  const live = app.myNotices.filter((n) => n.status !== 'cancelled');
  if (!live.length) return null;
  const [first, ...rest] = live;
  return (
    <Alert tone={first.substituteName ? 'free' : 'hold'} icon={BellRing}
      title={first.substituteName
        ? `${first.courseCode} on ${first.day} is covered by ${first.substituteName}`
        : `${first.teacherName} is unavailable â€” ${first.courseCode} on ${DAY_FULL[first.day]} is affected`}
      action={<button onClick={() => nav.push('/notices')} className="btn-ghost btn-sm shrink-0">
        {app.role === 'student' ? 'Read message' : `All ${live.length} notices`} <ArrowRight size={13} />
      </button>}>
      {DAY_FULL[first.day]} {first.start}â€“{first.end}{first.roomNumber ? ` Â· ${first.roomNumber}` : ''} Â· {first.groupLabels.join(' + ')}
      {rest.length ? ` â€” and ${rest.length} more class${rest.length === 1 ? '' : 'es'} affected.` : '.'}
    </Alert>
  );
}

export default function Dashboard() {
  const app = useApp();
  const nav = useRouter();
  const { sessions, role, user } = app;

  const visible = useMemo(() => {
    if (role === 'student' && user.groupId) return sessions.filter((s) => s.groupIds?.includes(user.groupId));
    if (role === 'teacher' && user.teacherId) return sessions.filter((s) => s.teacherId === user.teacherId);
    return sessions;
  }, [sessions, role, user]);

  const util = useMemo(() => utilization(visible, app.SEED.rooms.length), [visible, app.SEED.rooms.length]);
  const peaks = useMemo(() => peakHours(sessions), [sessions]);
  const peakVal = Math.max(1, ...Object.values(peaks));
  const perDay = DAYS.map((d) => ({ day: d, n: visible.filter((s) => s.day === d).length }));
  const maxDay = Math.max(1, ...perDay.map((d) => d.n));

  const roomUse = useMemo(() => app.SEED.rooms.map((r) => ({ room: r, ...roomLoad(sessions, r.id) })).sort((a, b) => b.utilisation - a.utilisation), [sessions, app.SEED.rooms]);
  const teacherHours = useMemo(() => app.SEED.teachers
    .map((t) => ({ t, h: sessions.filter((s) => s.teacherId === t.id).reduce((a, s) => a + durationHrs(s), 0) }))
    .sort((a, b) => b.h - a.h), [sessions, app.SEED.teachers]);

  const highConflicts = app.conflicts.filter((c) => c.severity === 'high');
  const scopeLabel = role === 'student' ? app.lookups.groups[user.groupId]?.label : role === 'teacher' ? user.name : 'the whole department';
  const nowLive = app.liveMine || app.live;            // scoped: a student never sees another sectionâ€™s class
  const nextClass = nowLive.upNext[0];

  return (
    <div className="space-y-5">
      {/* hero */}
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-spruce/10 blur-2xl" />
        <div className="flex flex-wrap items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={highConflicts.length ? 'busy' : 'free'} dot>{highConflicts.length ? 'action needed' : 'schedule healthy'}</Chip>
              <Chip tone="ink" icon={Activity}>{DAY_FULL[app.now.day]} Â· {app.now.real ? 'live clock' : app.clock.time}</Chip>
            </div>
            <h2 className="mt-2 font-display text-[22px] font-bold leading-snug lg:text-[26px]">
              {role === 'admin' ? 'Timetable control room' : role === 'teacher' ? `Your teaching day, ${user.name.split(' ').slice(-1)[0]}` : 'Your class schedule'}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-ink-soft">
              {sessions.length} weekly sessions across {app.SEED.groups.length} sections, {app.SEED.courses.length} courses,
              {' '}{app.SEED.teachers.length} teachers and {app.SEED.rooms.length} rooms.
              {' '}Scope: <strong className="font-semibold text-ink">{scopeLabel || 'department'}</strong>.
            </p>
          </div>

          <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
            <div className="rounded-xl border border-paper-line bg-paper-sunken p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">In class right now</p>
              <p className="tnum mt-1 font-display text-xl font-bold">{nowLive.inProgress.length}</p>
              <p className="mt-0.5 truncate text-[11px] text-ink-soft">
                {nowLive.inProgress[0] ? `${app.lookups.courses[nowLive.inProgress[0].courseId]?.code} Â· ${app.lookups.rooms[nowLive.inProgress[0].roomId]?.number}` : 'no class in session'}
              </p>
            </div>
            <div className="rounded-xl border border-paper-line bg-paper-sunken p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">Up next</p>
              <p className="tnum mt-1 font-display text-xl font-bold">{nextClass ? nextClass.start : 'â€”'}</p>
              <p className="mt-0.5 truncate text-[11px] text-ink-soft">
                {nextClass ? `${app.lookups.courses[nextClass.courseId]?.code} Â· ${app.lookups.rooms[nextClass.roomId]?.number}` : 'nothing else today'}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <AbsenceBanner />

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={role === 'admin' ? 'Weekly sessions' : 'My weekly sessions'} value={visible.length}
          sub={`${app.SEED.courses.length} courses Â· ${app.SEED.groups.length} sections`} icon={CalendarRange}
          onClick={() => nav.push('/timetable')} />
        <Stat label="Room utilisation" value={`${Math.round(util * 100)}%`} sub={`${app.SEED.rooms.length} rooms & labs Â· 08:00â€“17:30`} icon={DoorOpen} tone="free" onClick={() => nav.push('/rooms')} />
        <Stat label="Teaching staff" value={app.SEED.teachers.length} sub={`${Math.round(teacherHours.reduce((a, x) => a + x.h, 0))}h scheduled Â· ${teacherHours.filter((x) => x.h > x.t.maxHours).length} over cap`} icon={Users} tone="hold" onClick={() => nav.push('/teachers')} />
        <Stat label="Conflicts" value={app.conflicts.length} sub={app.conflicts.length ? `${highConflicts.length} hard Â· ${app.conflicts.length - highConflicts.length} advisory` : 'no violations'} icon={TriangleAlert} tone={app.conflicts.length ? 'busy' : 'free'} onClick={() => nav.push('/conflicts')} />
      </div>

      {highConflicts.length > 0 && (
        <Alert tone="busy" title={`${highConflicts.length} hard-constraint conflict${highConflicts.length > 1 ? 's' : ''} need a decision`}
          action={<button onClick={() => nav.push('/conflicts')} className="btn-ghost btn-sm shrink-0">Resolve <ArrowRight size={13} /></button>}>
          {highConflicts.slice(0, 2).map((c) => c.message).join(' Â· ')}{highConflicts.length > 2 ? ' â€¦' : ''}
        </Alert>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Right now" icon={Clock3} tone={nowLive.inProgress.length ? 'free' : 'neutral'}
              hint={`${DAY_FULL[app.now.day]} ${app.now.real ? 'â€” real time' : app.clock.time} Â· ${scopeLabel}`}
              action={<Chip tone={nowLive.inProgress.length ? 'free' : 'ink'}>{nowLive.inProgress.length} in class</Chip>} />
            <div className="space-y-2 p-3">
              {nowLive.inProgress.length === 0 && nowLive.upNext.length === 0 ? (
                <Empty icon={Clock3} tone="free" title="Nothing scheduled at this hour"
                  hint="Scrub the campus clock in the top bar to any teaching hour to see the live picture." />
              ) : (
                <>
                  {nowLive.inProgress.slice(0, 5).map((s) => <SessionRow key={s.id} s={s} right={<Chip tone="free" dot>in progress</Chip>} />)}
                  {nowLive.inProgress.length > 5 && (
                    <button onClick={() => nav.push('/live')} className="w-full rounded-lg border border-dashed border-paper-strong py-2 text-[12px] font-semibold text-ink-soft hover:border-spruce hover:text-spruce">
                      +{nowLive.inProgress.length - 5} more classes in session Â· open Live Campus
                    </button>
                  )}
                  {nowLive.upNext.slice(0, 3).map((s) => (
                    <SessionRow key={s.id} s={s} tone="info" right={<Chip tone="info">starts {s.start}</Chip>} />
                  ))}
                </>
              )}
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Weekly footprint" icon={Layers} hint="Sessions per day" />
              <div className="flex items-end gap-2 p-4 pt-2">
                {perDay.map((d) => {
                  const today = d.day === app.now.day;
                  return (
                    <div key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="tnum text-[11px] font-bold text-ink-soft">{d.n}</span>
                      <div className="relative w-full overflow-hidden rounded-md bg-paper-sunken" style={{ height: 96 }}>
                        <div className={cls('absolute bottom-0 w-full rounded-md transition-all', today ? 'bg-spruce' : 'bg-spruce/45')}
                          style={{ height: `${(d.n / maxDay) * 96}px` }} />
                      </div>
                      <span className={cls('text-[11px] font-semibold', today ? 'text-spruce' : 'text-ink-faint')}>{d.day}</span>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card>
              <CardHeader title="Room heat" icon={Radio} hint="Classes per half-hour slot" />
              <div className="grid grid-cols-[46px_repeat(7,1fr)] gap-1 p-4 pt-2">
                <div />
                {DAYS.map((d) => <div key={d} className="text-center text-[10px] font-bold text-ink-faint">{d}</div>)}
                {Array.from({ length: 9 }, (_, i) => 8 + i).map((h) => (
                  <React.Fragment key={h}>
                    <div className="tnum pr-1 text-right text-[10px] font-semibold text-ink-faint">{String(h).padStart(2, '0')}:00</div>
                    {DAYS.map((d) => {
                      const v = (peaks[`${String(h).padStart(2, '0')}:00`] || 0) + (peaks[`${String(h).padStart(2, '0')}:30`] || 0);
                      const alpha = v / peakVal;
                      return (
                        <div key={d + h} title={`${d} ${h}:00 â€” ${v} classes`}
                          className="h-5 rounded-[4px] border border-paper-line transition-transform hover:scale-110"
                          style={{ background: v ? `rgb(var(--brand) / ${(0.1 + alpha * 0.75).toFixed(2)})` : 'transparent' }} />
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </Card>
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Busiest rooms" icon={DoorOpen} hint="Utilisation of the 08:00â€“17:30 week"
              action={<button className="btn-subtle btn-sm" onClick={() => nav.push('/rooms')}>All rooms <ArrowRight size={13} /></button>} />
            <div className="space-y-3 p-4">
              {roomUse.length === 0 ? (
                <p className="text-xs text-ink-soft">No rooms configured yet.</p>
              ) : roomUse.slice(0, 6).map(({ room, sessions: n, busy, utilisation: u }) => (
                <div key={room.id}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
                    <span className="truncate font-semibold">{room.number} <span className="font-normal text-ink-soft">Â· {room.type}</span></span>
                    <span className="tnum shrink-0 text-[11px] text-ink-soft">{n} classes Â· {Math.round(busy)}h Â· <strong className="font-semibold text-ink">{Math.round(u * 100)}%</strong></span>
                  </div>
                  <Bar value={u} tone={u > 0.7 ? 'busy' : u > 0.45 ? 'hold' : 'free'} />
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Teaching load" icon={GraduationCap} hint="Weekly hours against each teacher's cap"
              action={<button className="btn-subtle btn-sm" onClick={() => nav.push('/teachers')}>All teachers <ArrowRight size={13} /></button>} />
            <div className="space-y-3 p-4">
              {teacherHours.length === 0 ? (
                <p className="text-xs text-ink-soft">No teachers added yet.</p>
              ) : teacherHours.slice(0, 6).map(({ t, h }) => (
                <div key={t.id} className="flex items-center gap-3">
                  <Avatar name={t.name} size={30} tone={h > t.maxHours ? 'busy' : 'spruce'} />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold">{t.name}</span>
                      <span className="tnum shrink-0 text-[11px] text-ink-soft">{h}h / {t.maxHours}h</span>
                    </div>
                    <Bar value={h / t.maxHours} height={8} tone={h > t.maxHours ? 'busy' : h / t.maxHours > 0.8 ? 'hold' : 'spruce'} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Needs attention" icon={TriangleAlert} tone={app.notifications.length ? 'hold' : 'free'}
              hint="Derived from the live rules engine"
              action={<button className="btn-subtle btn-sm" onClick={() => nav.push('/conflicts')}>Resolver <ArrowRight size={13} /></button>} />
            <div className="space-y-2 p-3">
              {app.notifications.length === 0 ? (
                <Empty icon={UserCheck} tone="free" title="Nothing to resolve" hint="No clashes, no uncovered absences and no unattended rooms at this hour." />
              ) : app.notifications.slice(0, 5).map((n) => (
                <NavRow key={n.id} title={n.title} meta={n.body} tone={n.tone === 'busy' ? 'busy' : n.tone === 'hold' ? 'hold' : 'free'}
                  onClick={() => nav.push(n.title.includes('Room') || n.title.includes('double') ? '/conflicts' : '/substitutes')} />
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Buildings" icon={Building2} hint="Rooms by block" />
            <div className="grid grid-cols-2 gap-2 p-4 pt-1">
              {app.SEED.buildings.filter((b) => b.floors > 0).map((b) => {
                const rooms = app.SEED.rooms.filter((r) => r.buildingId === b.id);
                const hrs = sessions.filter((s) => rooms.some((r) => r.id === s.roomId)).reduce((a, s) => a + durationHrs(s), 0);
                return (
                  <div key={b.id} className="rounded-lg border border-paper-line bg-paper-sunken px-3 py-2">
                    <p className="truncate text-[12px] font-semibold">{b.name}</p>
                    <p className="tnum mt-0.5 text-[11px] text-ink-soft">{rooms.length} spaces Â· {Math.round(hrs)}h</p>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Sparkles size={16} className="text-spruce" />
        <p className="mr-auto text-sm text-ink-soft">
          <strong className="font-semibold text-ink">Shortcuts:</strong> drag classes in the weekly grid, re-solve the whole week with the planner, or export any filtered view to CSV.
        </p>
        <button className="btn-ghost btn-sm" onClick={() => nav.push('/timetable')}>Open timetable</button>
        <button className="btn-primary btn-sm" onClick={() => nav.push('/planner')}>Run AI planner</button>
      </Card>
    </div>
  );
}

