'use client';

import React, { useMemo, useState } from 'react';
import { CalendarX2, DoorOpen, Projector, MonitorPlay, Users2, Building2, Clock3, Search, Grid2x2 } from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Bar, Card, CardHeader, Chip, Empty, Segmented, Select, Stat, cls } from '@/components/ui.jsx';
import { DAYS, DAY_START, toMin, toHM, overlap, roomLoad, durationHrs } from '@/lib/domain.js';

const TYPE_ICON = { Lab: MonitorPlay, Seminar: Users2, Studio: Grid2x2 };

export default function Rooms() {
  const app = useApp();
  const { lookups, SEED } = app;
  /* a class marked â€œnot heldâ€ frees its room, so occupancy is read from the held plan */
  const sessions = app.occupied;
  const [day, setDay] = useState(app.now.day);
  const [hour, setHour] = useState(Math.round(app.now.minutes / 30) * 30);
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');

  const occupancyAt = (room) => sessions.find((x) => x.roomId === room.id && x.day === day && toMin(x.start) <= hour && hour < toMin(x.end));

  const rooms = useMemo(() => SEED.rooms.filter((r) => (type === 'all' || r.type === type) && (!query || r.number.toLowerCase().includes(query.toLowerCase()))), [SEED.rooms, type, query]);
  const busyNow = SEED.rooms.filter((r) => occupancyAt(r)).length;
  const freeNow = SEED.rooms.length - busyNow;
  const openHours = (17 * 60 + 30 - DAY_START) / 60;

  const byBuilding = useMemo(() => {
    const m = {};
    for (const r of rooms) {
      const bName = lookups.buildings[r.buildingId]?.name || r.building || 'Campus';
      (m[bName] ||= []).push(r);
    }
    return m;
  }, [rooms, lookups.buildings]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Spaces tracked" value={SEED.rooms.length} sub={`${SEED.rooms.filter((r) => r.type === 'Lab').length} labs Â· ${SEED.rooms.filter((r) => r.type === 'Lecture Hall').length} halls`} icon={DoorOpen} />
        <Stat label={`Busy at ${toHM(hour)}`} value={busyNow} sub={`${day} Â· ${freeNow} free`} icon={Clock3} tone={busyNow > SEED.rooms.length * 0.7 ? 'busy' : 'hold'} />
        <Stat label="Sessions placed" value={sessions.filter((s) => !s.combined).length} sub={`${Math.round(sessions.reduce((a, s) => a + durationHrs(s), 0))}h of teaching`} icon={Grid2x2} tone="info" />
        <Stat label="Open week" value={`${Math.round(openHours)}h Ã— ${DAYS.length}d`} sub="08:00â€“17:30, Monâ€“Sun" icon={Building2} tone="free" />
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-ink-faint"><Clock3 size={14} /> Occupancy map</span>
          <Segmented value={day} onChange={setDay} options={DAYS.map((d) => ({ value: d, label: d }))} className="flex-wrap" />
          <input type="range" min={DAY_START} max={17 * 60} step={30} value={hour} onChange={(e) => setHour(+e.target.value)} className="w-full accent-[rgb(var(--brand))] sm:w-56" />
          <span className="tnum rounded-md border border-paper-line bg-paper-sunken px-2 py-1 text-[13px] font-bold">{toHM(hour)}</span>
          <Select size="sm" className="w-full sm:w-40" value={type} onChange={(e) => setType(e.target.value)}
            options={[{ value: 'all', label: 'All space types' }, { value: 'Lecture Hall', label: 'Lecture halls' }, { value: 'Lab', label: 'Labs' }, { value: 'Seminar', label: 'Seminars' }]} />
          <label className="relative w-full sm:w-auto">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input className="field w-full pl-8 sm:w-40" placeholder="Room no." value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <span className="ml-auto flex gap-2">
            <Chip tone="busy" dot>{busyNow} in use</Chip>
            <Chip tone="free" dot>{freeNow} free</Chip>
          </span>
        </div>
      </Card>

      {Object.entries(byBuilding).map(([building, list]) => (
        <div key={building} className="space-y-3">
          <div className="flex items-center gap-3">
            <Building2 size={16} className="text-ink-faint" />
            <h3 className="font-display text-[15px] font-bold">{building}</h3>
            <span className="text-xs text-ink-soft">{list.length} spaces Â· {list.filter((r) => r.type === 'Lab').length} labs</span>
            <span className="h-px flex-1 bg-paper-line" />
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((room) => {
              const occ = occupancyAt(room);
              const load = roomLoad(sessions, room.id);
              const freedHere = app.needsArranging.filter((x) => x.session.roomId === room.id).map((x) => x.session);
              const today = sessions.filter((x) => x.roomId === room.id && x.day === day).sort((a, b) => toMin(a.start) - toMin(b.start));
              const TypeIcon = TYPE_ICON[room.type] || DoorOpen;
              const status = occ ? (occ.kind.includes('Practical') ? 'lab' : 'busy') : 'free';
              return (
                <Card key={room.id} className={cls('overflow-hidden transition-shadow hover:shadow-pop', occ && 'ring-1 ring-busy/30')}>
                  <div className="flex items-start gap-3 p-4 pb-3">
                    <span className={cls('grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                      occ ? 'bg-busy-tint text-busy-ink' : 'bg-free-tint text-free-ink')}>
                      <TypeIcon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[15px] font-bold">{room.number}</p>
                      <p className="truncate text-[11.5px] text-ink-soft">{room.type} Â· floor {room.floor} Â· {room.dept}</p>
                    </div>
                    <Chip tone={occ ? 'busy' : 'free'} dot>{occ ? 'in use' : 'free'}</Chip>
                  </div>

                  {/* day timeline strip */}
                  <div className="px-4">
                    <div className="relative h-7 overflow-hidden rounded-md border border-paper-line bg-paper-sunken">
                      {today.map((x) => {
                        const left = ((toMin(x.start) - DAY_START) / (openHours * 60)) * 100;
                        const width = ((toMin(x.end) - toMin(x.start)) / (openHours * 60)) * 100;
                        const live = x.id === occ?.id;
                        return (
                          <div key={x.id} title={`${lookups.courses[x.courseId]?.code} ${x.start}â€“${x.end} Â· ${lookups.teachers[x.teacherId]?.name}`}
                            className={cls('absolute bottom-0 top-0 border-r border-paper-raised/60 text-[9px] font-semibold text-white', live ? 'bg-busy' : 'bg-spruce/70')}
                            style={{ left: `${left}%`, width: `calc(${Math.max(2, width)}% - 1px)` }}>
                            <span className="block truncate px-1 leading-7">{lookups.courses[x.courseId]?.code}</span>
                          </div>
                        );
                      })}
                      <div className="absolute bottom-0 top-0 border-l-2 border-busy" style={{ left: `${((hour - DAY_START) / (openHours * 60)) * 100}%` }} />
                    </div>
                    {today.length === 0 && <p className="mt-1.5 text-[11px] text-ink-soft">No classes scheduled on {day}.</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-[11px] text-ink-soft">
                    <span className="inline-flex items-center gap-1"><Users2 size={12} /> {room.capacity} seats</span>
                    {room.projector && <span className="inline-flex items-center gap-1"><Projector size={12} /> projector</span>}
                    {room.computers && <span className="inline-flex items-center gap-1"><MonitorPlay size={12} /> computers</span>}
                    <span className="tnum ml-auto font-semibold text-ink">{Math.round(load.utilisation * 100)}% weekly</span>
                  </div>

                  {occ && (
                    <div className="border-t border-busy/20 bg-busy-tint px-4 py-2.5">
                      <p className="truncate text-[12px] font-semibold text-busy-ink">{lookups.courses[occ.courseId]?.code} Â· {occ.start}â€“{occ.end}</p>
                      <p className="truncate text-[11px] text-busy-ink/85">{lookups.teachers[occ.teacherId]?.name} Â· {(occ.groupIds || []).map((g) => lookups.groups[g]?.label).join(' + ')}</p>
                    </div>
                  )}

                  <div className="border-t border-paper-line px-4 py-3">
                    <Bar value={load.utilisation} tone={load.utilisation > 0.7 ? 'busy' : load.utilisation > 0.45 ? 'hold' : 'free'} />
                    <p className="tnum mt-1.5 text-[11px] text-ink-soft">{load.sessions} sessions Â· {Math.round(load.busy)}h busy Â· {Math.round(load.free)}h free</p>
                    {freedHere.length > 0 && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-busy-tint px-1.5 py-0.5 text-[10.5px] font-semibold text-busy-ink">
                        <CalendarX2 size={11} /> {freedHere.length} slot{freedHere.length === 1 ? '' : 's'} freed â€” not held
                      </p>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ))}

      {rooms.length === 0 && <Card className="p-4"><Empty icon={DoorOpen} title="No rooms match" hint="Reset the type or search filter." /></Card>}
    </div>
  );
}

