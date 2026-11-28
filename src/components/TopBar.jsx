'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell, Search, Sun, Moon, Monitor, Clock3, CalendarRange, Users, DoorOpen, GraduationCap,
  Command, Menu, X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { DAYS, DAY_FULL } from '../lib/domain.js';
import { getTheme, setTheme } from '../lib/theme.js';
import { Chip, cls } from './ui.jsx';

const THEME_OPTIONS = [
  { value: 'light', icon: Sun, label: 'Light' },
  { value: 'dark', icon: Moon, label: 'Dark' },
  { value: 'system', icon: Monitor, label: 'System' },
];

export function ThemeToggle({ compact = false }) {
  const [pref, setPref] = useState('system');
  useEffect(() => {
    setPref(getTheme());
  }, []);
  const pick = (v) => { setPref(v); setTheme(v); };
  const current = compact ? null : pref;
  return (
    <div className="seg">
      {THEME_OPTIONS.map(({ value, icon: Icon, label }) => (
        <button key={value} type="button" title={`${label} theme`} onClick={() => pick(value)}
          className={cls('seg-item !px-2', current === value && 'seg-item-active')}>
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ search */
function useSearchResults(q, seed) {
  return useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const hits = [];
    for (const c of seed.courses) {
      if (`${c.code} ${c.title}`.toLowerCase().includes(term)) hits.push({ kind: 'Course', icon: CalendarRange, title: `${c.code} · ${c.title}`, meta: `${c.dept} · ${c.sessions} sessions`, to: `/timetable?course=${c.id}` });
    }
    for (const t of seed.teachers) {
      if (t.name.toLowerCase().includes(term) || t.email.includes(term)) hits.push({ kind: 'Teacher', icon: Users, title: t.name, meta: `${t.dept} · ${t.sessions} sessions`, to: `/timetable?teacher=${t.id}` });
    }
    for (const r of seed.rooms) {
      if (`${r.number} ${r.type}`.toLowerCase().includes(term)) hits.push({ kind: 'Room', icon: DoorOpen, title: `${r.number} · ${r.type}`, meta: `${r.capacity} seats · ${r.sessions} sessions`, to: `/timetable?room=${r.id}` });
    }
    for (const g of seed.groups) {
      if (g.label.toLowerCase().includes(term) || g.program.toLowerCase().includes(term)) hits.push({ kind: 'Group', icon: GraduationCap, title: g.label, meta: `${g.track} · Sem#${g.semester} · ${g.sessions} sessions`, to: `/timetable?group=${g.id}` });
    }
    return hits.slice(0, 8);
  }, [q, seed]);
}

function GlobalSearch() {
  const app = useApp();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.current?.focus(); setOpen(true); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const results = useSearchResults(q, app.SEED);
  const go = (hit) => { router.push(hit.to); setOpen(false); setQ(''); };

  return (
    <div className="relative hidden md:block">
      <label className="relative block">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input
          ref={box}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search courses, teachers, rooms, groups…"
          className="field w-[240px] pl-9 pr-16 lg:w-[340px]"
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded border border-paper-line bg-paper-sunken px-1.5 py-0.5 text-[10px] font-semibold text-ink-faint lg:flex">
          <Command size={10} />K
        </span>
      </label>
      {open && q.trim().length >= 2 && (
        <div className="popover absolute left-0 top-[calc(100%+6px)] z-50 w-[420px] overflow-hidden rounded-xl border border-paper-line bg-paper-raised shadow-pop">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-ink-soft">No matches for “{q}”.</p>
          ) : results.map((hit, i) => (
            <button key={i} onMouseDown={(e) => { e.preventDefault(); go(hit); }}
              className="flex w-full items-center gap-3 border-b border-paper-line/60 px-3.5 py-2.5 text-left last:border-0 hover:bg-paper-sunken">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-spruce-tint text-spruce-ink"><hit.icon size={14} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{hit.title}</span>
                <span className="block truncate text-[11px] text-ink-soft">{hit.meta}</span>
              </span>
              <Chip tone="ink">{hit.kind}</Chip>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------- clock */
function ClockMenu() {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const minutes = Number(app.clock.time.slice(0, 2)) * 60 + Number(app.clock.time.slice(3));
  return (
    <div className="relative">
      <button className="btn-ghost btn-sm sm:!px-3" onClick={() => setOpen((v) => !v)} title="Campus clock">
        <Clock3 size={15} className="text-spruce" />
        <span className="hidden sm:inline">{DAY_FULL[app.now.day]} {app.now.real ? '· live' : app.clock.time}</span>
      </button>
      {open && (
        <div className="popover absolute right-0 z-50 mt-2 w-[calc(100vw-1.5rem)] max-w-[288px] rounded-xl border border-paper-line bg-paper-raised p-3 shadow-pop">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">Campus clock</p>
            <Chip tone={app.now.real ? 'free' : 'hold'}>{app.now.real ? 'real time' : 'custom'}</Chip>
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {DAYS.map((d) => (
              <button key={d} onClick={() => app.setClock((c) => ({ ...c, day: d, real: false }))}
                className={cls('rounded-md px-2 py-1 text-xs font-semibold transition-colors', app.clock.day === d && !app.clock.real ? 'bg-spruce text-white' : 'bg-paper-sunken text-ink-soft hover:text-ink')}>{d}</button>
            ))}
          </div>
          <input type="range" min={8 * 60} max={17 * 60} step={5} value={minutes}
            onChange={(e) => { const m = +e.target.value; app.setClock({ day: app.clock.day, time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, real: false }); }}
            className="w-full accent-[rgb(var(--brand))]" />
          <div className="mt-2 flex items-center justify-between">
            <button className="btn-ghost btn-sm" onClick={() => app.setClock((c) => ({ ...c, real: !c.real }))}>
              <Sun size={13} /> {app.now.real ? 'Pick custom time' : 'Use real time'}
            </button>
            <span className="tnum text-xs font-semibold text-ink-soft">{app.clock.day} {app.clock.time}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------- notifications */
function Notifications() {
  const app = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const n = app.notifications;
  const high = n.filter((x) => x.tone === 'busy').length;
  const queued = app.notices.filter((x) => x.status === 'queued');
  const goto = (to) => { router.push(to); setOpen(false); };
  return (
    <div className="relative">
      <button className="btn-icon relative" onClick={() => setOpen((v) => !v)} aria-label="Notifications">
        <Bell size={16} />
        {n.length > 0 && (
          <span className={cls('absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white', high ? 'bg-busy' : 'bg-hold')}>{n.length}</span>
        )}
      </button>
      {open && (
        <div className="popover absolute right-0 z-50 mt-2 w-[calc(100vw-1.5rem)] max-w-[380px] overflow-hidden rounded-xl border border-paper-line bg-paper-raised shadow-pop">
          <div className="flex items-center justify-between border-b border-paper-line px-3.5 py-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Live signals · {n.length}</p>
            <button className="text-[11px] font-semibold text-spruce hover:underline" onClick={() => { router.push('/conflicts'); setOpen(false); }}>Open resolver</button>
          </div>
          {queued.length > 0 && (
            <div className="flex items-center gap-2 border-b border-paper-line bg-hold-tint px-3.5 py-2">
              <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-hold-ink">
                {queued.length} student notice{queued.length === 1 ? '' : 's'} waiting to go out
              </span>
              <button className="btn-ghost btn-sm" onClick={() => { app.sendAllQueued(); }}>Send now</button>
            </div>
          )}
          <div className="max-h-[380px] overflow-auto">
            {n.length === 0 && <p className="px-3.5 py-6 text-center text-sm text-ink-soft">All clear — no clashes, no uncovered absences and nobody late.</p>}
            {n.map((item) => (
              <button key={item.id} onClick={() => goto(item.id.startsWith('n') ? '/notices' : '/conflicts')}
                className="flex w-full items-start gap-3 border-b border-paper-line/60 px-3.5 py-2.5 text-left last:border-0 hover:bg-paper-sunken">
                <span className={cls('mt-1 h-2 w-2 shrink-0 rounded-full', item.tone === 'busy' ? 'bg-busy' : item.tone === 'hold' ? 'bg-hold' : 'bg-free')} />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold">{item.title}</p>
                  <p className="mt-0.5 text-xs text-ink-soft">{item.body}</p>
                </div>
              </button>
            ))}
          </div>
          <div className="border-t border-paper-line bg-paper-sunken px-3.5 py-2">
            <button className="text-[11.5px] font-semibold text-spruce hover:underline" onClick={() => goto('/notices')}>
              {app.role === 'student' ? 'Open my messages' : 'Open student notice log'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------- bar */
export default function TopBar({ title, subtitle, actions, onOpenMobile }) {
  const app = useApp();
  const router = useRouter();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mq, setMq] = useState('');
  const mobileResults = useSearchResults(mq, app.SEED);
  const inProgress = app.live.inProgress.length;

  return (
    <header className="no-print sticky top-0 z-30 border-b border-paper-line bg-paper/85 backdrop-blur-md">
      <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-2.5 sm:px-4 lg:px-5">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation"
          className="btn-icon shrink-0 lg:hidden"
        >
          <Menu size={17} />
        </button>

        <div className="mr-auto min-w-0">
          <h1 className="truncate font-display text-[17px] font-bold leading-tight sm:text-[19px]">{title}</h1>
          <p className="mt-0.5 flex items-center gap-2 truncate text-[11px] text-ink-soft sm:text-xs">
            <span className="truncate">{subtitle}</span>
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-paper-line bg-paper-raised px-2 py-0.5 font-semibold sm:inline-flex">
              <span className="relative flex h-1.5 w-1.5">
                <span className={cls('absolute inline-flex h-full w-full rounded-full opacity-75', inProgress ? 'animate-pulse-ring bg-free' : 'bg-ink-faint')} />
                <span className={cls('relative inline-flex h-1.5 w-1.5 rounded-full', inProgress ? 'bg-free' : 'bg-ink-faint')} />
              </span>
              {inProgress ? `${inProgress} in class now` : 'campus idle'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMobileSearchOpen((v) => !v)}
          aria-label="Toggle search"
          className="btn-icon shrink-0 md:hidden"
        >
          {mobileSearchOpen ? <X size={16} /> : <Search size={16} />}
        </button>

        <GlobalSearch />
        {actions}
        <ClockMenu />
        <div className="hidden sm:block">
          <ThemeToggle />
        </div>
        <Notifications />
      </div>

      {mobileSearchOpen && (
        <div className="border-t border-paper-line bg-paper-raised px-3 py-2.5 md:hidden">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              autoFocus
              value={mq}
              onChange={(e) => setMq(e.target.value)}
              placeholder="Search courses, teachers, rooms, groups…"
              className="field pl-9"
            />
          </div>
          {mq.trim().length >= 2 && (
            <div className="mt-2 max-h-64 overflow-auto rounded-xl border border-paper-line bg-paper-raised">
              {mobileResults.length === 0 ? (
                <p className="px-3 py-2.5 text-xs text-ink-soft">No matches for “{mq}”.</p>
              ) : mobileResults.map((hit, i) => (
                <button
                  key={i}
                  onClick={() => { router.push(hit.to); setMobileSearchOpen(false); setMq(''); }}
                  className="flex w-full items-center gap-2.5 border-b border-paper-line/60 px-3 py-2 text-left last:border-0 hover:bg-paper-sunken"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-spruce-tint text-spruce-ink"><hit.icon size={13} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{hit.title}</span>
                    <span className="block truncate text-[10.5px] text-ink-soft">{hit.meta}</span>
                  </span>
                  <Chip tone="ink">{hit.kind}</Chip>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
