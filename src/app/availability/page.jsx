'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  UserCheck, UserX, Clock3, Search, GraduationCap, Building2, Radio, Mail, CalendarDays, DoorOpen, ShieldCheck,
} from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Avatar, Button, Card, CardHeader, Chip, Empty, Segmented, Select, Stat, cls } from '@/components/ui.jsx';
import { DAY_FULL, toMin, durationHrs } from '@/lib/domain.js';

const STATUS = {
  away: { label: 'away today', tone: 'busy', icon: UserX, hint: 'Marked unavailable â€” their classes are being covered or re-arranged.' },
  covering: { label: 'covering a class', tone: 'hold', icon: ShieldCheck, hint: 'Standing in for an absent colleague today.' },
  teaching: { label: 'in class now', tone: 'free', icon: Radio, hint: 'Currently teaching â€” please do not disturb.' },
  'free-then-class': { label: 'free now', tone: 'info', icon: Clock3, hint: 'Available until their next class.' },
  free: { label: 'free all day', tone: 'info', icon: UserCheck, hint: 'No classes scheduled today.' },
};

export default function Availability() {
  const app = useApp();
  const nav = useRouter();
  const { lookups, availabilityToday, now } = app;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);

  const shown = useMemo(() => availabilityToday
    .filter((r) => (filter === 'all' ? true : filter === 'available' ? ['free', 'free-then-class', 'teaching'].includes(r.status) : r.status === filter))
    .filter((r) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${r.teacher.name} ${r.teacher.email} ${r.teacher.dept}`.toLowerCase().includes(q);
    }), [availabilityToday, filter, query]);

  const away = availabilityToday.filter((r) => r.status === 'away');
  const teaching = availabilityToday.filter((r) => r.status === 'teaching');
  const freeNow = availabilityToday.filter((r) => r.status === 'free' || r.status === 'free-then-class');
  const onDuty = teaching.length + freeNow.length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="On duty today" value={onDuty} sub={`${availabilityToday.length} staff on the roster`} icon={UserCheck} tone="free" />
        <Stat label="In class right now" value={teaching.length} sub={`${DAY_FULL[now.day]} ${app.clock.time}`} icon={Radio} tone="info" />
        <Stat label="Free at this hour" value={freeNow.length} sub="available for a consultation" icon={Clock3} tone="spruce" />
        <Stat label="Away today" value={away.length} sub={away.length ? 'classes being covered' : 'nobody is absent'} icon={UserX} tone={away.length ? 'busy' : 'free'} />
      </div>

      {away.length > 0 && (
        <Alert tone="busy" icon={UserX} title={`${away.length} teacher${away.length === 1 ? '' : 's'} unavailable on ${DAY_FULL[now.day]}`}>
          {away.map((r) => r.teacher.name).join(', ')} â€” their affected sections have already been messaged, and their classes are covered or waiting to be re-arranged.
        </Alert>
      )}

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <div className="relative w-full min-w-0 sm:min-w-[240px] sm:flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a teacher by name, e-mail or departmentâ€¦" className="field pl-9" />
        </div>
        <Segmented value={filter} onChange={setFilter} options={[
          { value: 'all', label: `Everyone (${availabilityToday.length})` },
          { value: 'available', label: `Available (${freeNow.length + teaching.length})` },
          { value: 'teaching', label: `In class (${teaching.length})` },
          { value: 'free', label: `Free all day (${availabilityToday.filter((r) => r.status === 'free').length})` },
          { value: 'away', label: `Away (${away.length})` },
        ]} className="flex-wrap" />
      </Card>

      {shown.length === 0 ? (
        <Card className="p-4"><Empty icon={Search} title="No teacher matches that search" hint="Try a surname, a department or clear the filter." /></Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {shown.map(({ teacher, status, classes, next, covering, away }) => {
            const meta = STATUS[status];
            const Icon = meta.icon;
            const expanded = open === teacher.id;
            return (
              <Card key={teacher.id} className={cls('overflow-hidden', status === 'away' && 'ring-1 ring-busy/30')}>
                <div className="flex items-start gap-3 p-4">
                  <Avatar name={teacher.name} size={42} tone={status === 'away' ? 'busy' : status === 'teaching' ? 'free' : status === 'covering' ? 'hold' : 'info'} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[15px] font-bold">{teacher.name}</p>
                    <p className="truncate text-[11.5px] text-ink-soft">{teacher.dept} Â· {lookups.buildings[teacher.homeBuilding]?.code || 'campus'} Â· {teacher.maxHours}h cap</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Chip tone={meta.tone} icon={Icon} dot>{meta.label}</Chip>
                      {covering > 0 && <Chip tone="hold">{covering} cover</Chip>}
                      <Chip tone="ink">{classes} class{classes === 1 ? '' : 'es'} today</Chip>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setOpen(expanded ? null : teacher.id)}>{expanded ? 'Hide' : 'Details'}</Button>
                </div>

                {expanded && (
                  <div className="space-y-3 border-t border-paper-line bg-paper-sunken px-4 py-3">
                    <p className="text-[12px] text-ink-soft">{meta.hint}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg border border-paper-line bg-paper-raised px-3 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">Next class</p>
                        <p className="mt-0.5 text-[12.5px] font-semibold">
                          {next ? `${lookups.courses[next.courseId]?.code} Â· ${next.start}â€“${next.end}` : 'nothing left today'}
                        </p>
                        {next && <p className="text-[11px] text-ink-soft">{lookups.rooms[next.roomId]?.number || 'online'} Â· {next.groupIds.map((g) => lookups.groups[g]?.label).join(' + ')}</p>}
                      </div>
                      <div className="rounded-lg border border-paper-line bg-paper-raised px-3 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">Availability</p>
                        <p className="mt-0.5 text-[12.5px] font-semibold">{away ? `Away â€” ${away.reason}` : 'On campus'}</p>
                        <p className="text-[11px] text-ink-soft">{away ? 'Classes are being covered.' : 'Free hours are shown on the room board.'}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="ghost" size="sm" icon={Mail} onClick={() => nav.push(`/timetable?teacher=${teacher.id}`)}>Weekly timetable</Button>
                      <Button variant="ghost" size="sm" icon={DoorOpen} onClick={() => nav.push('/rooms')}>Free rooms now</Button>
                      {app.can.classActions && <Button variant="ghost" size="sm" icon={CalendarDays} onClick={() => nav.push('/substitutes')}>Absence & cover</Button>}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Alert tone="info" icon={GraduationCap} title="What students see here">
        Students use this board to find out whether a teacher is in class, free, or away today â€” no login and no changes:
        the whole student view is read-only, covering their own section timetable, the messages sent to their section and this availability board.
      </Alert>
    </div>
  );
}

