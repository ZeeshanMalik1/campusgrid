'use client';

import React, { useMemo, useState } from 'react';
import { UserCheck, CalendarX2, Star, GraduationCap, Building2, Clock3, UserMinus } from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Avatar, Button, Card, CardHeader, Chip, Empty, Segmented, Select, Stat, cls } from '@/components/ui.jsx';
import { DAYS, DAY_FULL, rankSubstitutes, toMin, overlap } from '@/lib/domain.js';

export default function Substitutes() {
  const app = useApp();
  const { sessions, lookups, absences, substitutions, SEED } = app;
  const [teacherId, setTeacherId] = useState(SEED.teachers[0]?.id ?? '');
  const [day, setDay] = useState(app.now.day);
  const [ranking, setRanking] = useState(null);

  const missing = useMemo(() => sessions.filter((s) => s.teacherId === teacherId && s.day === day).sort((a, b) => a.start.localeCompare(b.start)), [sessions, teacherId, day]);
  const absentIds = absences.map((a) => a.teacherId);
  const teacher = lookups.teachers[teacherId];

  const rows = useMemo(() => SEED.teachers
    .map((t) => {
      const daySessions = sessions.filter((s) => s.teacherId === t.id && s.day === day);
      const minutes = sessions.filter((s) => s.teacherId === t.id).reduce((a, s) => a + (toMin(s.end) - toMin(s.start)), 0);
      return { t, daySessions, hours: minutes / 60, absent: absentIds.includes(t.id) };
    })
    .sort((a, b) => (a.absent === b.absent ? b.hours - a.hours : a.absent ? 1 : -1)), [SEED.teachers, sessions, day, absentIds]);

  const covered = missing.filter((s) => substitutions.some((x) => x.sessionId === s.id)).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Marked away" value={absences.length} sub={absences.length ? absences.map((a) => `${lookups.teachers[a.teacherId]?.name.split(' ').slice(-1)[0]} (${a.day})`).join(' Â· ') : 'everybody available'} icon={CalendarX2} tone={absences.length ? 'busy' : 'free'} />
        <Stat label={`Classes on ${day}`} value={missing.length} sub={teacher ? teacher.name : 'select a teacher'} icon={Clock3} tone="info" />
        <Stat label="Cover assigned" value={covered} sub={`${Math.max(0, missing.length - covered)} still open`} icon={UserCheck} tone={covered === missing.length ? 'free' : 'hold'} />
        <Stat label="Candidate pool" value={SEED.teachers.length - absentIds.length} sub="ranked per session" icon={GraduationCap} />
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="w-full text-[11px] font-bold uppercase tracking-wider text-ink-faint sm:w-auto">Teacher
            <Select className="mt-1.5 w-full sm:w-64" value={teacherId} onChange={(e) => { setTeacherId(Number(e.target.value)); setRanking(null); }}
              options={SEED.teachers.length ? SEED.teachers.map((t) => ({ value: t.id, label: `${t.name}${absences.some((a) => a.teacherId === t.id) ? ' · away' : ''}` })) : [{ value: '', label: 'No teachers available' }]} />
          </label>
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-faint">Day</p>
            <Segmented value={day} onChange={(d) => { setDay(d); setRanking(null); }} options={DAYS.map((d) => ({ value: d, label: d }))} className="flex-wrap" />
          </div>
          <div className="ml-auto flex gap-2">
            <Button icon={UserMinus} onClick={() => app.setAbsence(teacherId, day, 'Reported from absence-cover screen')}>Mark absent</Button>
            <Button variant="ghost" onClick={() => app.clearAbsence(teacherId, day)}>Clear</Button>
          </div>
        </div>
        <p className="mt-3 text-[12px] text-ink-soft">
          {teacher?.name} teaches <strong className="font-semibold text-ink">{missing.length}</strong> session{missing.length === 1 ? '' : 's'} on {DAY_FULL[day]}.
          Mark the day away, then pick a substitute from the ranked candidates â€” the ranking weighs subject expertise, building proximity and spare weekly capacity.
        </p>
      </Card>

      {missing.length === 0 ? (
        <Card className="p-4">
          <Empty icon={UserCheck} tone="free" title="No classes to cover"
            hint={`${teacher?.name || 'That teacher'} has no sessions on ${DAY_FULL[day]}. Choose another day, or drag sessions into the week on the Timetable page.`} />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {missing.map((s) => {
            const sub = substitutions.find((x) => x.sessionId === s.id);
            const cover = sub ? lookups.teachers[sub.teacherId] : null;
            const ranks = ranking === s.id ? rankSubstitutes(sessions, s, absentIds, lookups).slice(0, 5) : [];
            const teacherClash = sessions.filter((x) => x.id !== s.id && x.day === s.day && x.teacherId === s.teacherId && overlap(toMin(s.start), toMin(s.end), toMin(x.start), toMin(x.end))).length;
            return (
              <Card key={s.id} className={cls('overflow-hidden', cover && 'ring-1 ring-free/40')}>
                <CardHeader
                  icon={cover ? UserCheck : CalendarX2}
                  tone={cover ? 'free' : 'busy'}
                  title={`${lookups.courses[s.courseId]?.code} Â· ${lookups.courses[s.courseId]?.title}`}
                  hint={`${s.start}â€“${s.end} Â· ${lookups.rooms[s.roomId]?.number} Â· ${(s.groupIds || []).map((g) => lookups.groups[g]?.label).join(' + ')}`}
                  action={<Chip tone={cover ? 'free' : 'busy'} dot>{cover ? `covered by ${cover.name.split(' ').slice(-1)[0]}` : 'needs cover'}</Chip>} />

                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap gap-2">
                    <Chip tone="ink">{s.kind}</Chip>
                    <Chip tone="ink">{lookups.courses[s.courseId]?.dept}</Chip>
                    {teacherClash > 0 && <Chip tone="hold">clashing session in the source PDF</Chip>}
                  </div>

                  {cover ? (
                    <div className="flex items-center gap-3 rounded-xl border border-free/30 bg-free-tint px-3 py-2.5">
                      <Avatar name={cover.name} size={34} tone="free" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-free-ink">{cover.name}</p>
                        <p className="truncate text-[11px] text-free-ink/85">{cover.dept} Â· {lookups.buildings[cover.homeBuilding]?.code} Â· covering {lookups.teachers[s.teacherId]?.name}</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => app.clearSubstitute(s.id)}>Remove</Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="ghost" size="sm" icon={Star} onClick={() => setRanking(ranking === s.id ? null : s.id)}>
                        {ranking === s.id ? 'Hide suggestions' : 'Suggest substitutes'}
                      </Button>
                    </div>
                  )}

                  {ranking === s.id && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">Ranked candidates Â· subject â†’ proximity â†’ spare capacity</p>
                      {ranks.length === 0 && <p className="text-sm text-ink-soft">Every candidate is already teaching at that time.</p>}
                      {ranks.map(({ teacher: cand, score, subject, sameBuilding, remaining, load }) => (
                        <button key={cand.id} onClick={() => { app.assignSubstitute(s, cand.id); setRanking(null); }}
                          className="flex w-full items-center gap-3 rounded-xl border border-paper-line px-3 py-2.5 text-left transition-colors hover:border-spruce hover:bg-spruce-tint/40">
                          <Avatar name={cand.name} size={34} tone={score >= 60 ? 'free' : score >= 35 ? 'hold' : 'spruce'} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold">{cand.name}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-soft">
                              {subject ? <span className="inline-flex items-center gap-1"><GraduationCap size={10} /> teaches this subject</span> : <span className="inline-flex items-center gap-1"><GraduationCap size={10} /> related department</span>}
                              <span className="inline-flex items-center gap-1"><Building2 size={10} /> {sameBuilding ? 'same building' : 'other block'}</span>
                              <span className="tnum inline-flex items-center gap-1"><Clock3 size={10} /> {remaining}h spare Â· {load}h load</span>
                            </span>
                          </span>
                          <Chip tone={score >= 60 ? 'free' : score >= 35 ? 'hold' : 'ink'}>{score}</Chip>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader title="Staff availability" icon={UserCheck} hint={`${DAY_FULL[day]} Â· sorted by spare capacity`} />
        <div className="divide-row max-h-[420px] overflow-auto">
          {rows.map(({ t, daySessions, hours, absent }) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-2.5">
              <Avatar name={t.name} size={30} tone={absent ? 'busy' : daySessions.length ? 'hold' : 'free'} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{t.name}</p>
                <p className="truncate text-[11px] text-ink-soft">{t.dept} Â· {lookups.buildings[t.homeBuilding]?.code}</p>
              </div>
              <span className="tnum hidden text-[11px] text-ink-soft sm:block">{hours}h weekly Â· {daySessions.length} on {day}</span>
              {absent ? <Chip tone="busy">away</Chip> : daySessions.length ? <Chip tone="hold">teaching</Chip> : <Chip tone="free">free</Chip>}
            </div>
          ))}
        </div>
      </Card>

      <Alert tone="info" title="How cover is scored">
        Subject expertise (50) + same building as the room (25) + spare weekly capacity (25). Teachers already booked in that
        slot, or marked away, are removed from the list before ranking.
      </Alert>
    </div>
  );
}

