'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Radio, CheckCircle2, Clock3, PlayCircle, Users2, DoorOpen, TriangleAlert, ArrowRight,
  UserCheck, UserX, CalendarX2, Undo2, Wrench, Eye,
} from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Button, Card, CardHeader, Chip, Empty, Segmented, Select, Stat, cls } from '@/components/ui.jsx';
import { DAYS, DAY_FULL, toMin, durationHrs, overlap } from '@/lib/domain.js';

const LEAVE_REASONS = [
  'Teacher on leave', 'Class cancelled â€” teacher on duty elsewhere', 'Room unavailable',
  'Section on study leave', 'Departmental event', 'Other â€” see note',
];

export default function Live() {
  const app = useApp();
  const nav = useRouter();
  const { lookups, now, attendance } = app;
  const sessions = app.scopeSessions;
  const [day, setDay] = useState(now.day);
  const [leaveFor, setLeaveFor] = useState(null);
  const [reason, setReason] = useState(LEAVE_REASONS[0]);

  /* rolling the campus clock to another day should move the board with it â€”
     browsing the day picker by hand still works until the clock changes again */
  const clockDay = now.day;
  const lastClockDay = useRef(clockDay);
  useEffect(() => {
    if (lastClockDay.current !== clockDay) { lastClockDay.current = clockDay; setDay(clockDay); }
  }, [clockDay]);

  const todays = useMemo(() => sessions.filter((s) => s.day === day).sort((a, b) => toMin(a.start) - toMin(b.start)), [sessions, day]);
  const inProgress = todays.filter((s) => toMin(s.start) <= now.minutes && now.minutes < toMin(s.end) && day === now.day);
  const upcoming = todays.filter((s) => toMin(s.start) > now.minutes);
  const finished = todays.filter((s) => toMin(s.end) <= now.minutes).reverse();
  const stateOf = (s) => app.slotState(s);
  const unattended = inProgress.filter((s) => stateOf(s).key !== 'started' && now.minutes - toMin(s.start) >= 10);
  const taken = todays.filter((s) => stateOf(s).key === 'taken').length;
  const notHeld = todays.filter((s) => stateOf(s).key === 'not-held').length;
  const currentRooms = new Set(sessions.filter((s) => s.day === now.day && overlap(now.minutes, now.minutes + 1, toMin(s.start), toMin(s.end)))
    .filter((s) => attendance[s.id]?.status !== 'not-held').map((s) => s.roomId));

  const who = app.role === 'teacher' ? 'your classes' : app.role === 'student' ? 'your section' : 'the whole department';

  const Actions = ({ s, compact = false }) => {
    const state = stateOf(s);
    if (!app.can.classActions) return null;
    if (state.key === 'not-held' || state.key === 'taken') {
      return (
        <div className="flex items-center gap-2">
          <Chip tone={state.tone} dot>{state.label}</Chip>
          <Button variant="ghost" size="sm" icon={Undo2} onClick={() => app.clearAttendance(s.id)}>Undo</Button>
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-2">
        {state.key !== 'started' ? (
          <Button size="sm" icon={PlayCircle} onClick={() => app.startClass(s.id)}>Class started</Button>
        ) : (
          <Button size="sm" variant="subtle" icon={CheckCircle2} onClick={() => app.finishClass(s.id)}>Mark taken</Button>
        )}
        <Button size="sm" variant="ghost" icon={UserX} onClick={() => setLeaveFor(leaveFor === s.id ? null : s.id)}>Mark leave</Button>
        <Chip tone={state.tone} dot>{state.label}</Chip>
      </div>
    );
  };

  const Row = ({ s, tone = 'paper' }) => {
    const state = stateOf(s);
    const leaving = leaveFor === s.id;
    const border = state.key === 'not-held' ? 'border-busy/40 bg-busy-tint/60'
      : state.key === 'taken' ? 'border-free/40 bg-free-tint/60'
        : state.key === 'started' ? 'border-info/40 bg-info-tint/60'
          : 'border-paper-line bg-paper-raised';
    return (
      <div className={cls('rounded-xl border px-3 py-2.5', border)}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="tnum w-24 shrink-0 text-[12.5px] font-semibold text-ink-soft">{s.start}â€“{s.end}</span>
          <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">
            {lookups.courses[s.courseId]?.code} Â· {lookups.teachers[s.teacherId]?.name || <span className="text-hold-ink">needs a teacher</span>}
          </p>
          <Actions s={s} />
          {!app.can.classActions && <Chip tone={state.tone} dot>{state.label}</Chip>}
        </div>
        <p className="mt-1 truncate text-[11.5px] text-ink-soft">
          <DoorOpen size={10} className="mr-1 inline" />{lookups.rooms[s.roomId]?.number || 'online'}
          {s.roomId && state.key === 'not-held' ? <strong className="ml-1 font-semibold text-busy-ink">â€” free at this hour</strong> : null}
          {' Â· '}<Users2 size={10} className="mx-1 inline" />{(s.groupIds || []).map((g) => lookups.groups[g]?.label).join(' + ') || 'shared session'}
          {' Â· '}{s.kind}
        </p>

        {leaving && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-paper-line bg-paper-raised px-2.5 py-2">
            <Select size="sm" value={reason} onChange={(e) => setReason(e.target.value)}
              options={LEAVE_REASONS.map((r) => ({ value: r, label: r }))} />
            <Button size="sm" variant="danger" icon={CalendarX2}
              onClick={() => { app.markNotHeld(s.id, reason); setLeaveFor(null); }}>
              Mark class not held
            </Button>
            <span className="text-[11px] text-ink-soft">The room frees up immediately and the class joins the re-arranging queue.</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="In class now" value={inProgress.length} sub={`${who} Â· ${DAY_FULL[now.day]} ${app.clock.time}`} icon={Radio} tone={inProgress.length ? 'free' : 'info'} />
        <Stat label="Marked taken" value={taken} sub="classes that ran today" icon={CheckCircle2} tone="free" />
        <Stat label="Not held" value={notHeld} sub={notHeld ? 'rooms freed Â· re-arrange these' : 'nothing dropped'} icon={CalendarX2} tone={notHeld ? 'busy' : 'free'} />
        <Stat label={app.can.classActions ? 'Waiting for your start' : 'Unattended'} value={app.role === 'teacher' || app.role === 'admin' ? inProgress.filter((s) => stateOf(s).key !== 'started').length : unattended.length}
          sub="past the 10-minute grace" icon={TriangleAlert} tone={unattended.length ? 'hold' : 'free'} />
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-3">
          <Radio size={16} className={inProgress.length ? 'text-busy' : 'text-ink-faint'} />
          <div className="mr-auto">
            <p className="font-display text-[15px] font-bold">{DAY_FULL[app.now.day]} Â· {app.now.real ? 'real clock' : app.clock.time}</p>
            <p className="text-[11.5px] text-ink-soft">
              {app.can.classActions
                ? <>Press <strong className="font-semibold">Class started</strong> when you walk in â€” the class is marked taken once it ends. <strong className="font-semibold">Mark leave</strong> frees the room and queues it for re-arranging.</>
                : <>Read-only view: you can see which classes are running, taken or called off â€” {app.role === 'student' ? 'nothing here changes the timetable' : 'sign in to act on them'}.</>}
            </p>
          </div>
          <Segmented value={day} onChange={setDay} options={DAYS.map((d) => ({ value: d, label: d }))} className="flex-wrap" />
        </div>
      </Card>

      {app.role === 'student' && (
        <Alert tone="info" icon={Eye} title="Student view â€” read only">
          These are the classes of your section today. Your teacherâ€™s own â€œclass started / taken / not heldâ€ marks appear here as they happen,
          you get a message whenever a class is called off, and you can never change anything in this view.
        </Alert>
      )}

      {unattended.length > 0 && app.can.classActions && (
        <Alert tone="hold" icon={TriangleAlert} title={`${unattended.length} class${unattended.length === 1 ? '' : 'es'} past the 10-minute grace with no start marked`}
          action={<button className="btn-ghost btn-sm shrink-0" onClick={() => unattended.forEach((s) => app.startClass(s.id))}>Mark all started</button>}>
          {unattended.slice(0, 5).map((s) => `${lookups.courses[s.courseId]?.code} in ${lookups.rooms[s.roomId]?.number}`).join(' Â· ')}
          {unattended.length > 5 ? ' â€¦' : ''}
        </Alert>
      )}

      {app.needsArranging.length > 0 && (
        <Card>
          <CardHeader icon={Wrench} tone="busy" title="Slots free for arranging"
            hint="Classes marked not held â€” the room and hour are open again"
            action={<button className="btn-subtle btn-sm" onClick={() => nav.push('/conflicts')}>Re-arrange <ArrowRight size={13} /></button>} />
          <div className="space-y-2 p-3">
            {app.needsArranging.map(({ session: s, reason }) => (
              <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-busy/30 bg-busy-tint/50 px-3 py-2.5">
                <Chip tone="busy" dot>free slot</Chip>
                <p className="min-w-0 flex-1 truncate text-[12.5px] font-semibold">
                  {s.day} {s.start}â€“{s.end} Â· {lookups.rooms[s.roomId]?.number} Â· {lookups.courses[s.courseId]?.code} â€” {reason}
                </p>
                <span className="text-[11px] text-ink-soft">{(s.groupIds || []).map((g) => lookups.groups[g]?.label).join(' + ')}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="In progress" icon={Radio} tone={inProgress.length ? 'free' : 'neutral'}
            hint={app.can.classActions ? 'Start, finish or call off a class' : 'Watch the department at this hour'} />
          <div className="space-y-2 p-3">
            {inProgress.length === 0
              ? <Empty icon={Clock3} title="No class at this hour" hint="Move the campus clock in the top bar to any teaching slot to see live sessions." />
              : inProgress.map((s) => <Row key={s.id} s={s} />)}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Up next" icon={Clock3} tone="info" hint={`${upcoming.length} still to come on ${DAY_FULL[day]}`} />
            <div className="space-y-2 p-3">
              {upcoming.length === 0
                ? <Empty icon={CheckCircle2} tone="free" title="Nothing left in the day" hint="Every remaining class has either run or been called off." />
                : upcoming.slice(0, 6).map((s) => (
                  <div key={s.id} className="flex items-center gap-3 rounded-xl border border-paper-line bg-paper-raised px-3 py-2.5">
                    <span className="tnum w-12 shrink-0 font-display text-[13px] font-bold text-spruce">{s.start}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{lookups.courses[s.courseId]?.code} Â· {lookups.rooms[s.roomId]?.number}</p>
                      <p className="truncate text-[11px] text-ink-soft">{lookups.teachers[s.teacherId]?.name || 'teacher needed'} Â· {durationHrs(s)}h {s.kind}</p>
                    </div>
                    <Chip tone="info">{Math.max(0, Math.round(toMin(s.start) - now.minutes))} min</Chip>
                  </div>
                ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Earlier today" icon={CheckCircle2} tone="free" hint="Class-by-class outcome of the day so far" />
            <div className="space-y-2 p-3">
              {finished.length === 0
                ? <Empty icon={Clock3} title="The day has just started" hint="Classes appear here as they finish â€” with their taken / not-held mark." />
                : finished.slice(0, 6).map((s) => <Row key={s.id} s={s} />)}
            </div>
          </Card>
        </div>
      </div>

      {app.can.classActions && (
        <Alert tone="info" icon={UserCheck} title="How the class marks work">
          <strong className="font-semibold">Class started</strong> records the check-in at the printed start time and clears the unattended-room watch.
          When the end time passes the class shows as <strong className="font-semibold">taken</strong> automatically.
          <strong className="font-semibold"> Mark leave</strong> marks it <strong className="font-semibold">not held</strong>: the room is free for that hour,
          every affected section gets a message, and the class waits in the re-arranging queue for the admin to move it.
        </Alert>
      )}
    </div>
  );
}

