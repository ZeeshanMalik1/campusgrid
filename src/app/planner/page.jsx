'use client';

import React, { useMemo, useState } from 'react';
import { Sparkles, Play, CheckCircle2, AlertTriangle, Cpu, Target, Timer, Gauge, Wand2, ArrowRight } from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Bar, Button, Card, CardHeader, Chip, Empty, Stat, cls } from '@/components/ui.jsx';
import TimetableGrid from '@/components/TimetableGrid.jsx';
import { findConflicts, utilization, durationHrs } from '@/lib/domain.js';
import { generate } from '@/lib/solver.js';

const PIPELINE = [
  ['1 Â· Load demand', 'Every unlocked session becomes a demand unit with its course, teacher, sections, length and required room type.'],
  ['2 Â· Order by difficulty', 'Long blocks, scarce room types and multi-section classes are placed first â€” the greedy step that matters most.'],
  ['3 Â· Filter hard rules', 'A candidate slot is rejected unless teacher, room and all sections are free, the room fits and the hour is inside campus hours.'],
  ['4 Â· Score soft goals', 'Adjacency for sections, tight capacity fit, fewer idle gaps, same-building travel, no 08:00 or Friday-afternoon slots.'],
  ['5 Â· Restart & repair', 'Several randomised runs compete on the objective; leftovers get a repair pass that relaxes room type but never a hard rule.'],
];

export default function Planner() {
  const app = useApp();
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [attempts, setAttempts] = useState(8);
  const [elapsed, setElapsed] = useState(null);

  const run = () => {
    setRunning(true); setResult(null);
    setTimeout(() => {
      const t0 = performance.now();
      const r = generate(app.sessions, app.lookups, { attempts });
      setElapsed(Math.round(performance.now() - t0));
      setResult(r); setRunning(false);
    }, 50);
  };

  const before = useMemo(() => ({
    conflicts: app.conflicts.length,
    util: utilization(app.sessions, app.SEED.rooms.length),
    hours: app.sessions.reduce((a, s) => a + durationHrs(s), 0),
  }), [app.conflicts, app.sessions, app.SEED.rooms.length]);

  const after = useMemo(() => result ? {
    conflicts: findConflicts(result.sessions, app.lookups).length,
    util: utilization(result.sessions, app.SEED.rooms.length),
    hours: result.sessions.reduce((a, s) => a + durationHrs(s), 0),
  } : null, [result, app.lookups, app.SEED.rooms.length]);

  const delta = (a, b, invert = false) => {
    if (b == null) return null;
    const d = Math.round((b - a) * 100) / 100;
    return invert ? -d : d;
  };

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-spruce/10 blur-2xl" />
        <div className="flex flex-wrap items-end gap-4 p-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Chip tone="spruce" icon={Cpu}>constraint solver</Chip>
              <Chip tone="ink">{app.sessions.length} sessions Â· {app.SEED.rooms.length} rooms Â· {app.SEED.teachers.length} teachers</Chip>
            </div>
            <h2 className="mt-2.5 font-display text-[22px] font-bold leading-snug">Rebuild the whole week from scratch</h2>
            <p className="mt-1 max-w-2xl text-sm text-ink-soft">
              Greedy construction with randomised restarts and a repair pass. Hard constraints are placement filters,
              never penalties â€” a plan this solver returns can always be committed. Deterministic: the same session list
              and restart count always produce the same timetable.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Restarts
              <input type="number" min={1} max={40} value={attempts} onChange={(e) => setAttempts(Math.max(1, Math.min(40, Number(e.target.value))))} className="field mt-1.5 w-24" />
            </label>
            <Button icon={Play} onClick={run} loading={running} disabled={app.role !== 'admin'}>
              {running ? 'Solvingâ€¦' : 'Re-plan the week'}
            </Button>
            {result && (
              <Button variant="ghost" icon={CheckCircle2} onClick={() => { app.replaceSessions(result.sessions, 'Solver plan applied to the live timetable.'); setResult(null); }}>
                Apply this plan
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-3 border-t border-paper-line p-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Hard constraints" value="6" sub="teacher Â· room Â· section Â· capacity Â· type Â· hours" icon={Target} />
          <Stat label="Soft objectives" value="5" sub="adjacency Â· gaps Â· fit Â· travel Â· load" icon={Gauge} tone="info" />
          <Stat label="Current conflicts" value={before.conflicts} sub={before.conflicts ? 'the solver tries to remove these' : 'already clean'} icon={AlertTriangle} tone={before.conflicts ? 'busy' : 'free'} />
          <Stat label="Contact hours" value={`${Math.round(before.hours)}h`} sub={`to place in ${before.util ? Math.round(before.util * 100) : 0}% of the room week`} icon={Timer} tone="hold" />
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-5">
        {PIPELINE.map(([step, text]) => (
          <Card key={step} className="p-4">
            <p className="font-display text-[12.5px] font-bold text-spruce-ink">{step}</p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">{text}</p>
          </Card>
        ))}
      </div>

      {running && (
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Sparkles size={16} className="animate-pulse text-spruce" />
            <p className="text-sm text-ink-soft">Placing sessions across {app.SEED.rooms.length} rooms and {attempts} restartsâ€¦</p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-line">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-spruce" />
          </div>
        </Card>
      )}

      {result && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Placed" value={`${result.stats.planned}`} sub={`of ${app.sessions.length} sessions`} icon={CheckCircle2} tone={result.stats.unplaced ? 'hold' : 'free'} />
            <Stat label="Conflicts after" value={after.conflicts} sub={after.conflicts === 0 ? 'clean plan' : 'inspect before applying'} icon={AlertTriangle} tone={after.conflicts ? 'busy' : 'free'} delta={delta(before.conflicts, after.conflicts, true)} />
            <Stat label="Idle gaps" value={`${result.stats.idleGaps}h`} sub="teacher dead time" icon={Timer} tone="hold" />
            <Stat label="Room utilisation" value={`${Math.round(after.util * 100)}%`} sub={`was ${Math.round(before.util * 100)}%`} icon={Gauge} tone="info" delta={delta(before.util, after.util)} />
            <Stat label="Objective score" value={result.stats.score} sub={`${attempts} restarts Â· ${elapsed ?? 'â€”'} ms`} icon={Sparkles} tone="free" />
          </div>

          {result.unplaced.length > 0 ? (
            <Alert tone="hold" title={`${result.unplaced.length} sessions had no legal slot`}
              action={<button className="btn-ghost btn-sm shrink-0" onClick={() => { setAttempts(Math.min(40, attempts + 8)); }}>Increase restarts</button>}>
              Free a room or relax a room-type rule, then solve again.
            </Alert>
          ) : (
            <Alert tone="free" icon={CheckCircle2} title="Every session found a legal slot">
              {result.stats.relaxed === 0 ? 'No rule had to be relaxed â€” all room types and capacities are satisfied.' : `${result.stats.relaxed} sessions were placed in a room type they do not normally use.`}
            </Alert>
          )}

          <Card>
            <CardHeader title="Proposed week" icon={Wand2} tone="spruce"
              hint="Preview only â€” the live timetable changes when you press Apply"
              action={<div className="flex gap-2"><Chip tone="spruce">{after.hours.toFixed(1)}h placed</Chip><Chip tone="info">score {result.stats.score}</Chip></div>} />
            <div className="p-3">
              <TimetableGrid sessions={result.sessions} dense showLegend />
            </div>
          </Card>

          <Card className="p-4">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-ink-faint">Before / after</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                ['Conflicts', before.conflicts, after.conflicts, 'lower is better'],
                ['Utilisation', `${Math.round(before.util * 100)}%`, `${Math.round(after.util * 100)}%`, 'higher fills rooms better'],
                ['Contact hours', `${Math.round(before.hours)}h`, `${after.hours.toFixed(1)}h`, 'must stay equal'],
              ].map(([label, a, b, hint]) => (
                <div key={label} className="rounded-xl border border-paper-line bg-paper-sunken p-3">
                  <p className="text-[11px] font-semibold text-ink-soft">{label}</p>
                  <div className="mt-1.5 flex items-center gap-2 font-display text-lg font-bold">
                    <span className="text-ink-faint">{a}</span>
                    <ArrowRight size={14} className="text-ink-faint" />
                    <span className="text-spruce-ink">{b}</span>
                  </div>
                  <p className="mt-1 text-[10.5px] text-ink-faint">{hint}</p>
                  <Bar className="mt-2" value={label === 'Conflicts' ? 0.05 : 0.55} tone="spruce" />
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {!result && !running && (
        <Card className="p-4">
          <Empty icon={Sparkles} title="No plan generated yet"
            hint="Press â€œRe-plan the weekâ€ to rebuild all sessions with the constraint engine. The live timetable is untouched until you apply the result." />
        </Card>
      )}
    </div>
  );
}

