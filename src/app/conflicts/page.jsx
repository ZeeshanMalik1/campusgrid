'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Wrench, ArrowRight, DoorOpen, ShieldCheck, Sparkles, Filter, CalendarX2, UserPlus, Undo2, ClipboardCheck } from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Button, Card, CardHeader, Chip, Empty, KeyValue, Segmented, Stat, cls } from '@/components/ui.jsx';
import { DAYS, overlap, toMin, freeRooms } from '@/lib/domain.js';

const LABELS = {
  teacher: { label: 'Teacher double-booking', tone: 'busy', hint: 'One teacher, two classes at the same time.' },
  room: { label: 'Room double-booking', tone: 'busy', hint: 'A room holds two classes at once.' },
  group: { label: 'Section clash', tone: 'hold', hint: 'A section is booked for two classes at once.' },
  capacity: { label: 'Capacity', tone: 'hold', hint: 'The class is bigger than the room.' },
  'room-type': { label: 'Room type', tone: 'info', hint: 'The course normally runs in a different kind of space.' },
};

export default function Conflicts() {
  const app = useApp();
  const nav = useRouter();
  const { conflicts, lookups } = app;
  const sessions = app.occupied;                     // a class marked â€œnot heldâ€ frees its slot
  const [fixing, setFixing] = useState(null);
  const [arranging, setArranging] = useState(null);
  const [filter, setFilter] = useState('all');

  /* the same free-slot search, used for classes that need re-arranging */
  const slotsFor = useMemo(() => (s) => {
    if (!s) return [];
    const len = toMin(s.end) - toMin(s.start);
    const out = [];
    for (const day of DAYS) {
      for (let m = 8 * 60; m + len <= 17 * 60 + 30; m += 30) {
        const start = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        const end = `${String(Math.floor((m + len) / 60)).padStart(2, '0')}:${String((m + len) % 60).padStart(2, '0')}`;
        if (s.teacherId && sessions.some((x) => x.id !== s.id && x.day === day && x.teacherId === s.teacherId && overlap(m, m + len, toMin(x.start), toMin(x.end)))) continue;
        if (s.groupIds?.length && sessions.some((x) => x.id !== s.id && x.day === day && x.groupIds?.some((g) => s.groupIds.includes(g)) && overlap(m, m + len, toMin(x.start), toMin(x.end)))) continue;
        const rooms = freeRooms(sessions.filter((x) => x.id !== s.id), {
          day, start, end, seats: lookups.courses[s.courseId]?.enrollment || 20,
          type: s.combined ? undefined : lookups.courses[s.courseId]?.requiredType,
          rooms: app.SEED.rooms,
        });
        if (!rooms.length) continue;
        const cost = (day === s.day ? 0 : 6) + Math.abs(m - toMin(s.start)) / 60;
        out.push({ day, start, end, room: rooms[0], cost });
      }
    }
    return out.sort((a, b) => a.cost - b.cost).slice(0, 5);
  }, [sessions, lookups]);

  const shown = useMemo(() => (filter === 'all' ? conflicts : conflicts.filter((c) => c.type === filter)), [conflicts, filter]);

  const suggestions = useMemo(() => {
    if (!fixing) return [];
    const s = fixing;
    const len = toMin(s.end) - toMin(s.start);
    const out = [];
    for (const day of DAYS) {
      for (let m = 8 * 60; m + len <= 17 * 60 + 30; m += 30) {
        const start = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        const end = `${String(Math.floor((m + len) / 60)).padStart(2, '0')}:${String((m + len) % 60).padStart(2, '0')}`;
        const clashTeacher = sessions.some((x) => x.id !== s.id && x.day === day && x.teacherId === s.teacherId && overlap(m, m + len, toMin(x.start), toMin(x.end)));
        if (clashTeacher) continue;
        const clashGroup = sessions.some((x) => x.id !== s.id && x.day === day && x.groupIds?.some((g) => s.groupIds?.includes(g)) && overlap(m, m + len, toMin(x.start), toMin(x.end)));
        if (clashGroup) continue;
        const rooms = freeRooms(sessions.filter((x) => x.id !== s.id), {
          day, start, end, seats: lookups.courses[s.courseId]?.enrollment || 20, type: s.combined ? undefined : lookups.courses[s.courseId]?.requiredType,
          rooms: app.SEED.rooms,
        });
        const keepRoom = rooms.find((r) => r.id === s.roomId) || rooms[0];
        if (!keepRoom) continue;
        const cost = (day === s.day ? 0 : 6) + Math.abs(m - toMin(s.start)) / 60 + (keepRoom.id === s.roomId ? 0 : 4);
        out.push({ day, start, end, room: keepRoom, cost });
      }
    }
    return out.sort((a, b) => a.cost - b.cost).slice(0, 5);
  }, [fixing, sessions, lookups]);

  const hard = conflicts.filter((c) => c.severity === 'high').length;
  const byType = (t) => conflicts.filter((c) => c.type === t).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Hard conflicts" value={hard} sub={hard ? 'must be resolved' : 'none â€” plan is legal'} icon={AlertTriangle} tone={hard ? 'busy' : 'free'} />
        <Stat label="Advisories" value={conflicts.length - hard} sub="capacity & room-type notes" icon={ShieldCheck} tone="hold" />
        <Stat label="Sessions checked" value={sessions.length} sub="teacher Â· room Â· section rules" icon={Filter} tone="info" />
        <Stat label="Freed slots" value={app.needsArranging.length} sub={app.needsArranging.length ? 'waiting to be re-arranged' : 'no unscheduled slots'} icon={DoorOpen} tone={app.needsArranging.length ? 'hold' : 'free'} />
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <Segmented value={filter} onChange={setFilter} options={[
          { value: 'all', label: `All (${conflicts.length})` },
          { value: 'teacher', label: `Teacher (${byType('teacher')})` },
          { value: 'room', label: `Room (${byType('room')})` },
          { value: 'group', label: `Section (${byType('group')})` },
          { value: 'capacity', label: `Capacity (${byType('capacity')})` },
        ]} className="flex-wrap" />
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" size="sm" icon={Sparkles} onClick={() => nav.push('/planner')}>Re-plan with the solver</Button>
          <Button variant="ghost" size="sm" icon={DoorOpen} onClick={() => nav.push('/rooms')}>Room board</Button>
        </div>
      </Card>

      {app.needsArranging.length > 0 && (
        <Card>
          <CardHeader icon={CalendarX2} tone="busy" title="Free slots waiting to be arranged"
            hint={`${app.needsArranging.length} class${app.needsArranging.length === 1 ? '' : 'es'} not held â€” the room and the hour are open again`}
            action={<Chip tone="busy">{app.needsArranging.reduce((a, x) => a + Math.max(1, x.session.groupIds?.length || 1), 0)} sections waiting</Chip>} />
          <div className="space-y-2 p-3">
            {app.needsArranging.map(({ session: s, reason }) => {
              const suggestions = slotsFor(s);
              const open = arranging === s.id;
              return (
                <div key={s.id} className="rounded-xl border border-busy/30 bg-busy-tint/40 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip tone="busy" dot>room free</Chip>
                    <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">
                      {lookups.courses[s.courseId]?.code} Â· {s.day} {s.start}â€“{s.end} Â· {lookups.rooms[s.roomId]?.number || 'online'}
                      {s.teacherId ? ` Â· ${lookups.teachers[s.teacherId]?.name}` : ' Â· no teacher yet'}
                    </p>
                    <span className="text-[11px] text-ink-soft">{(s.groupIds || []).map((g) => lookups.groups[g]?.label).join(' + ')}</span>
                    {app.can.editTimetable && (
                      <Button size="sm" variant={open ? 'subtle' : 'ghost'} icon={ArrowRight} onClick={() => setArranging(open ? null : s.id)}>
                        {open ? 'Hide slots' : 'Find a new slot'}
                      </Button>
                    )}
                    {app.can.editTimetable && (
                      <Button size="sm" variant="ghost" icon={Undo2} onClick={() => app.clearAttendance(s.id)}>Restore class</Button>
                    )}
                  </div>
                  <p className="mt-1 text-[11.5px] text-ink-soft">Reason: {reason}</p>

                  {open && app.can.editTimetable && (
                    <div className="mt-2 space-y-1.5">
                      {suggestions.length === 0 && <p className="text-[12px] text-ink-soft">No legal slot left this week â€” free a room first or shorten the class.</p>}
                      {suggestions.map((slot, k) => (
                        <button key={k}
                          onClick={() => {
                            app.tryMove(s.id, { day: slot.day, start: slot.start, end: slot.end, roomId: slot.room.id });
                            app.clearAttendance(s.id);
                            setArranging(null);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg border border-paper-line bg-paper-raised px-3 py-2 text-left transition-colors hover:border-spruce hover:bg-spruce-tint/40">
                          <ArrowRight size={14} className="shrink-0 text-spruce" />
                          <span className="tnum shrink-0 text-[13px] font-bold">{slot.day} {slot.start}â€“{slot.end}</span>
                          <span className="truncate text-[12px] text-ink-soft">{slot.room.number} Â· {slot.room.capacity} seats Â· {slot.room.type}</span>
                          {slot.room.id === s.roomId && <Chip tone="free" className="ml-auto shrink-0">same room</Chip>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {app.role === 'teacher' && (
        <Alert tone="info" icon={ClipboardCheck} title="Your clashes only">
          This list is scoped to your own classes. Mark a class not held from Live Campus and it lands here as a free slot for the admin to re-arrange.
        </Alert>
      )}

      {shown.length === 0 ? (
        <Card className="p-4">
          <Empty icon={Wrench} tone={conflicts.length ? 'hold' : 'free'}
            title={conflicts.length ? 'No issues of this type' : 'The timetable is clean'}
            hint={conflicts.length ? 'Pick another category to see the remaining items.' : 'Move a class in the grid or import a file and anything that breaks a rule shows up here instantly.'}
            action={<Button size="sm" variant="ghost" onClick={() => nav.push('/timetable')}>Open the timetable</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {shown.map((c, i) => {
            const meta = LABELS[c.type] || LABELS.capacity;
            const involved = [c.a, c.b].filter(Boolean);
            const fixingThis = fixing?.id === c.a?.id;
            return (
              <Card key={i} className="overflow-hidden">
                <CardHeader
                  icon={c.severity === 'high' ? AlertTriangle : ShieldCheck}
                  tone={c.severity === 'high' ? 'busy' : 'hold'}
                  title={meta.label}
                  hint={meta.hint}
                  action={<div className="flex shrink-0 items-center gap-2">
                    <Chip tone={c.severity === 'high' ? 'busy' : 'hold'}>{c.severity === 'high' ? 'hard' : 'advisory'}</Chip>
                    {c.day && <Chip tone="ink">{c.day}</Chip>}
                  </div>} />

                <div className="space-y-3 p-4">
                  <p className={cls('text-[13px] font-semibold', c.severity === 'high' ? 'text-busy-ink' : 'text-hold-ink')}>{c.message}</p>

                  <div className={cls('grid gap-2', involved.length > 1 && 'sm:grid-cols-2')}>
                    {involved.map((s) => (
                      <div key={s.id} className="rounded-lg border border-paper-line bg-paper-sunken p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[13px] font-bold">{lookups.courses[s.courseId]?.code}</p>
                          <span className="tnum shrink-0 text-[11px] font-semibold text-ink-soft">{s.start}â€“{s.end}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-ink-soft">{lookups.courses[s.courseId]?.title}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          <Chip tone="spruce">{lookups.rooms[s.roomId]?.number}</Chip>
                          <Chip tone="ink">{lookups.teachers[s.teacherId]?.name}</Chip>
                        </div>
                        <p className="mt-2 truncate text-[11px] text-ink-faint">{(s.groupIds || []).map((g) => lookups.groups[g]?.label).join(' + ')}</p>
                      </div>
                    ))}
                  </div>

                  {c.type === 'capacity' && (
                    <KeyValue columns={2} items={[
                      ['Class size', `${(lookups.courses[c.a.courseId]?.enrollment || 0) * Math.max(1, c.a.groupIds?.length || 1)} students`],
                      ['Room seats', `${lookups.rooms[c.a.roomId]?.capacity}`],
                    ]} />
                  )}

                  {app.role === 'admin' && c.a && (
                    fixingThis ? (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Suggested free slots</p>
                        {suggestions.length === 0 && <p className="text-sm text-ink-soft">No empty slot keeps this class intact â€” try another day, a shorter session or a bigger room.</p>}
                        {suggestions.map((s, k) => (
                          <button key={k} onClick={() => { app.tryMove(c.a.id, { day: s.day, start: s.start, end: s.end, roomId: s.room.id }); setFixing(null); }}
                            className="flex w-full items-center gap-2.5 rounded-lg border border-paper-line px-3 py-2 text-left transition-colors hover:border-spruce hover:bg-spruce-tint/40">
                            <ArrowRight size={14} className="shrink-0 text-spruce" />
                            <span className="tnum shrink-0 text-[13px] font-bold">{s.day} {s.start}â€“{s.end}</span>
                            <span className="truncate text-[12px] text-ink-soft">{s.room.number} Â· {s.room.capacity} seats Â· {s.room.type}</span>
                            {s.room.id === c.a.roomId && <Chip tone="free" className="ml-auto shrink-0">same room</Chip>}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="ghost" size="sm" icon={Wrench} onClick={() => setFixing(c.a)}>Suggest a fix for {lookups.courses[c.a.courseId]?.code}</Button>
                        <Button variant="subtle" size="sm" onClick={() => nav.push(`/timetable?room=${c.a.roomId}`)}>Open in grid</Button>
                      </div>
                    )
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Alert tone="info" title="How these are detected">
        The same rule set runs in three places: the UI before a drag lands, the importer for every uploaded row, and the
        planner as placement filters â€” teacher, room and section double-booking, seat capacity, required room type and campus hours.
      </Alert>
    </div>
  );
}

