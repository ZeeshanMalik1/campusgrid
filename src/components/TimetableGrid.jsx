'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Lock, Coffee, AlertTriangle, UserCheck, CalendarX2, CheckCircle2, PlayCircle } from 'lucide-react';
import { DAYS, DAY_START, DAY_END, SLOT, toMin, toHM, durationHrs } from '../lib/domain.js';
import { useApp } from '../context/AppContext.jsx';
import { cls } from './ui.jsx';

const ROW = 30;                        // px per 30-minute row
const ROWS = Math.round((DAY_END - DAY_START) / SLOT);
const WEEKEND = ['Sat', 'Sun'];
const LUNCH = [13 * 60, 13 * 60 + 30];

/** Deterministic subject palette index (0â€“7) from the course code. */
export function subjectClass(code = '') {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) % 997;
  return `subj-${h % 8}`;
}

export default function TimetableGrid({
  sessions, days = DAYS, editable = false, onSelect, dense = false, showLegend = false, row = ROW,
}) {
  const app = useApp();
  const wrap = useRef(null);
  const [drag, setDrag] = useState(null);
  const [hover, setHover] = useState(null);

  const lanes = useMemo(() => {
    const out = {};
    for (const day of days) {
      const list = sessions.filter((s) => s.day === day).sort((a, b) => toMin(a.start) - toMin(b.start));
      const active = [];
      const placed = [];
      for (const s of list) {
        for (let i = active.length - 1; i >= 0; i--) if (toMin(active[i].end) <= toMin(s.start)) active.splice(i, 1);
        placed.push({ s, lane: active.length });
        active.push(s);
      }
      out[day] = { placed, width: Math.max(1, ...placed.map((p) => p.lane + 1)) };
    }
    return out;
  }, [sessions, days]);

  const lanes0 = (d) => lanes[d]?.width || 1;
  const now = app.now;
  const nowTop = ((now.minutes - DAY_START) / SLOT) * ROW;
  const conflictSessionIds = useMemo(() => new Set(app.conflicts.filter((c) => c.severity === 'high').flatMap((c) => [c.a?.id, c.b?.id]).filter(Boolean)), [app.conflicts]);

  const drop = (ev, day, minutes) => {
    ev.preventDefault();
    const id = Number(ev.dataTransfer.getData('text/campusgrid'));
    setDrag(null); setHover(null);
    if (!id) return;
    const issues = app.tryMove(id, { day, hour: minutes });
    if (issues.length) app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: 'Move blocked', detail: issues[0] }]);
  };

  // Width maths: each day column is wide enough for its busiest half-hour.
  // Below ~64px a class block stops being readable, so the grid scrolls instead of squeezing.
  const MIN_LANE = 64;
  const MIN_COL = 132;
  const colWidth = {};
  let total = 0;
  for (const d of days) {
    const lanes = lanes0(d);
    const w = Math.max(MIN_COL, Math.min(420, lanes * MIN_LANE + 8));
    colWidth[d] = w;
    total += w;
  }
  const gridCols = `58px repeat(${days.length}, ${days.map((d) => `${colWidth[d]}px`).join(' ')})`;

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-paper-line bg-paper-raised shadow-card">
        <div style={{ minWidth: 58 + days.reduce((a, d) => a + colWidth[d], 0) }}>
          {/* day headers */}
          <div className="sticky top-0 z-10 grid border-b border-paper-line bg-paper-raised/95 backdrop-blur" style={{ gridTemplateColumns: gridCols }}>
            <div className="sticky left-0 z-20 bg-paper-raised/95 px-2 py-2.5 text-[10px] font-bold uppercase tracking-wider text-ink-faint backdrop-blur">Time</div>
            {days.map((d) => (
              <div key={d} className={cls('flex items-center justify-center gap-1.5 border-l border-paper-line px-1 py-2.5 text-[12px] font-bold', WEEKEND.includes(d) && 'bg-paper-sunken', d === now.day && 'text-spruce')}>
                {d}
                {d === now.day && (
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-busy opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-busy" />
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="grid" style={{ gridTemplateColumns: gridCols }} ref={wrap}>
            {/* time gutter */}
            <div className="sticky left-0 z-20 border-r border-paper-line bg-paper-raised">
              {Array.from({ length: ROWS / 2 + 1 }, (_, i) => {
                const minutes = DAY_START + i * 60;
                return (
                  <div key={i} className="tnum flex items-start justify-end border-b border-paper-line/60 px-2 pt-0.5 text-[10px] font-semibold text-ink-faint" style={{ height: ROW * 2 }}>
                    {toHM(minutes)}
                  </div>
                );
              })}
            </div>

            {days.map((day) => (
              <div key={day} className={cls('relative border-r border-paper-line last:border-r-0', WEEKEND.includes(day) && 'bg-paper-sunken/60')}
                style={{ height: ROWS * ROW, backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${ROW}px, rgb(var(--line) / .5) ${ROW}px ${ROW + 1}px), repeating-linear-gradient(to bottom, transparent 0 ${ROW * 2}px, rgb(var(--line)) ${ROW * 2}px ${ROW * 2 + 1}px)` }}>
                {/* lunch band */}
                <div className="pointer-events-none absolute inset-x-0 z-0" style={{ top: ((LUNCH[0] - DAY_START) / SLOT) * ROW, height: ((LUNCH[1] - LUNCH[0]) / SLOT) * ROW }}>
                  <div className="h-full border-y border-dashed border-paper-strong/70 bg-paper-sunken/40" />
                </div>

                {/* drop targets */}
                {editable && Array.from({ length: ROWS }, (_, r) => {
                  const minutes = DAY_START + r * SLOT;
                  const isHover = hover && hover.day === day && hover.minutes === minutes;
                  return (
                    <div key={r} className={cls('absolute left-0 right-0 z-0 transition-colors', isHover && 'bg-spruce/10 ring-1 ring-inset ring-spruce/40')}
                      style={{ top: r * ROW, height: ROW }}
                      onDragOver={(e) => { e.preventDefault(); setHover({ day, minutes }); }}
                      onDragLeave={() => setHover((h) => (h && h.day === day && h.minutes === minutes ? null : h))}
                      onDrop={(e) => drop(e, day, minutes)} />
                  );
                })}

                {lanes[day]?.placed.map(({ s, lane }) => {
                  const top = ((toMin(s.start) - DAY_START) / SLOT) * ROW;
                  const h = ((toMin(s.end) - toMin(s.start)) / SLOT) * ROW - 3;
                  const w = 100 / lanes[day].width;
                  const course = app.lookups.courses[s.courseId];
                  const teacher = app.lookups.teachers[s.teacherId];
                  const room = app.lookups.rooms[s.roomId];
                  const sub = app.substitutions.find((x) => x.sessionId === s.id);
                  const absent = app.absences.some((a) => a.teacherId === s.teacherId && a.day === s.day);
                  const running = day === now.day && toMin(s.start) <= now.minutes && now.minutes < toMin(s.end);
                  const conflict = conflictSessionIds.has(s.id);
                  const state = app.slotState ? app.slotState(s) : { key: 'scheduled', label: 'scheduled', tone: 'ink' };
                  const notHeld = state.key === 'not-held';
                  const isTaken = state.key === 'taken';
                  const isStarted = state.key === 'started';
                  const isPractical = s.kind.includes('Practical');
                  const lanePx = colWidth[day] / lanes[day].width;
                  const narrow = lanePx < 78;
                  const tiny = h < 44;
                  return (
                    <button
                      key={s.id}
                      draggable={editable}
                      onDragStart={(e) => { e.dataTransfer.setData('text/campusgrid', String(s.id)); setDrag(s.id); }}
                      onDragEnd={() => setDrag(null)}
                      onClick={() => onSelect?.(s)}
                      title={`${course?.code} Â· ${course?.title}\n${teacher?.name || 'teacher needed'} Â· ${room?.number}\n${s.day} ${s.start}â€“${s.end} (${durationHrs(s)}h ${s.kind})${s.combined ? `\ncombined class Â· ${s.groupIds.length} sections` : ''}\nstatus: ${state.label}`}
                      className={cls(
                        'session group absolute z-[1] overflow-hidden border px-1.5 py-1 text-left transition-shadow',
                        tiny ? 'rounded-md' : 'rounded-lg',
                        subjectClass(course?.code),
                        isPractical && !conflict && 'border-dashed',
                        absent && !notHeld && 'ring-2 ring-busy/60',
                        running && !notHeld && 'session-live',
                        conflict && !notHeld && '!border-busy ring-2 ring-busy',
                        notHeld && '!border-dashed !border-busy/60 opacity-60 grayscale-[0.35]',
                        isTaken && 'ring-1 ring-free/50',
                        isStarted && 'ring-2 ring-info/50',
                        drag === s.id && 'opacity-40',
                        editable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                      )}
                      style={{ top, height: h, left: `calc(${lane * w}% + 2px)`, width: `calc(${w}% - 4px)` }}>
                      <div className="flex items-start gap-1">
                        <p className={cls('truncate font-bold leading-tight text-ink', dense ? 'text-[10px]' : 'text-[11px]')}>{course?.code}</p>
                        {notHeld ? <CalendarX2 size={11} className="ml-auto shrink-0 text-busy" />
                          : isTaken ? <CheckCircle2 size={11} className="ml-auto shrink-0 text-free" />
                            : isStarted ? <PlayCircle size={11} className="ml-auto shrink-0 text-info" />
                              : conflict ? <AlertTriangle size={11} className="ml-auto shrink-0 text-busy" />
                                : sub ? <UserCheck size={11} className="ml-auto shrink-0 text-free" />
                                  : s.locked ? <Lock size={10} className="ml-auto shrink-0 text-ink-faint" /> : null}
                      </div>
                      {!tiny && !narrow && <p className="truncate text-[10.5px] leading-tight text-ink-soft">{course?.title}</p>}
                      {h > 40 && <p className="tnum truncate text-[10px] leading-tight text-ink-soft">{narrow ? room?.number : `${s.start}â€“${s.end} Â· ${room?.number}`}</p>}
                      {h > 62 && !narrow && <p className="truncate text-[10px] leading-tight text-ink-faint">{sub ? `${app.lookups.teachers[sub.teacherId]?.name} Â· cover` : teacher?.name}</p>}
                      {h > 86 && s.combined && !narrow && <p className="truncate text-[10px] leading-tight text-ink-faint">combined Â· {s.groupIds.length} sections</p>}
                      {notHeld && h > 60 && <p className="truncate text-[10px] font-semibold leading-tight text-busy-ink">not held Â· room free</p>}
                    </button>
                  );
                })}

                {day === now.day && nowTop >= 0 && nowTop <= ROWS * ROW && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-busy" style={{ top: nowTop }}>
                    <span className="tnum absolute -left-px -top-2 rounded-r bg-busy px-1.5 text-[9px] font-bold text-white">{toHM(now.minutes)}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {editable && (
          <p className="no-print border-t border-paper-line bg-paper-sunken px-3 py-2 text-[11px] text-ink-soft">
            Drag a class to any 30-minute cell â€” every drop is validated for teacher, room and group clashes, capacity, room type and campus hours before it sticks.
          </p>
        )}
      </div>

      {showLegend && (
        <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-[11px] text-ink-soft">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[4px] border border-dashed border-paper-strong bg-paper-sunken" /> practical / lab</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[4px] border-2 border-busy bg-busy-tint" /> conflict</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[4px] bg-free-tint ring-2 ring-free/60" /> in progress</span>
          <span className="inline-flex items-center gap-1.5"><UserCheck size={12} className="text-free" /> substitute assigned</span>
          <span className="inline-flex items-center gap-1.5"><PlayCircle size={12} className="text-info" /> class started</span>
          <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={12} className="text-free" /> taken</span>
          <span className="inline-flex items-center gap-1.5"><CalendarX2 size={12} className="text-busy" /> not held â€” room free</span>
          <span className="inline-flex items-center gap-1.5"><Coffee size={12} /> 13:00 break band</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[4px] bg-paper-sunken" /> weekend</span>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- row item */
export function SessionRow({ s, onSelect, right, showDay = true, tone }) {
  const app = useApp();
  const course = app.lookups.courses[s.courseId];
  const teacher = app.lookups.teachers[s.teacherId];
  const room = app.lookups.rooms[s.roomId];
  const sub = app.substitutions.find((x) => x.sessionId === s.id);
  const absent = app.absences.some((a) => a.teacherId === s.teacherId && a.day === s.day);
  const conflict = app.conflicts.some((c) => c.severity === 'high' && (c.a?.id === s.id || c.b?.id === s.id));
  const state = app.slotState ? app.slotState(s) : { key: 'scheduled', label: 'scheduled', tone: 'ink' };
  const rail = tone || (state.key === 'not-held' ? 'busy' : state.key === 'taken' ? 'free' : state.key === 'started' ? 'info'
    : conflict ? 'busy' : runningNow(app, s) ? 'free' : absent ? 'hold' : 'spruce');
  return (
    <button onClick={() => onSelect?.(s)}
      className="flex w-full items-center gap-3 rounded-lg border border-paper-line bg-paper-raised px-3 py-2.5 text-left transition-colors hover:border-paper-strong hover:bg-paper-sunken">
      <span className={cls('h-9 w-1 shrink-0 rounded-full', { spruce: 'bg-spruce', busy: 'bg-busy', hold: 'bg-hold', free: 'bg-free', info: 'bg-info' }[rail])} />
      <span className="tnum w-12 shrink-0 font-display text-[13px] font-bold text-spruce">{s.start}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[13px] font-semibold">{course?.code} Â· {course?.title}</span>
          {s.kind.includes('Practical') && <span className="chip tone-spruce">lab</span>}
          {s.combined && <span className="chip tone-hold">combined</span>}
          {conflict && state.key !== 'not-held' && <span className="chip tone-busy">conflict</span>}
          {state.key !== 'scheduled' && state.key !== 'running' && <span className={cls('chip', state.key === 'not-held' ? 'tone-busy' : state.key === 'taken' ? 'tone-free' : 'tone-info')}>{state.label}</span>}
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-ink-soft">
          {showDay && `${s.day} Â· `}{s.start}â€“{s.end} Â· {room?.number} Â· {sub ? `${app.lookups.teachers[sub.teacherId]?.name} (cover)` : teacher?.name}
        </span>
      </span>
      {right}
    </button>
  );
}

const runningNow = (app, s) => app.now.day === s.day && toMin(s.start) <= app.now.minutes && app.now.minutes < toMin(s.end);
