'use client';

import React, { useMemo } from 'react';
import {
  Table2, ShieldCheck, CheckCircle2, Layers, Upload, FileSpreadsheet, ArrowRight, Sparkles, TriangleAlert,
} from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Card, CardHeader, Chip, Stat } from '@/components/ui.jsx';
import ImportWizard from '@/components/ImportWizard.jsx';
import { EXTENSIONS, FORMAT_NOTES } from '@/lib/importer.js';

const RULES = [
  ['Campus hours', 'Everything must sit between 08:00 and 17:30.'],
  ['Teacher clash', 'A teacher cannot be in two classes at the same time.'],
  ['Room clash', 'A room or lab cannot host two classes at once.'],
  ['Section clash', 'A class group cannot attend two classes at once.'],
  ['Capacity', 'Section size Ã— sections must fit the roomâ€™s seats.'],
  ['Room type', 'Lectures need halls, practicals may use labs â€” per course.'],
  ['Known codes', 'Unknown course, teacher, room or section â†’ created or reported, never renamed.'],
];

export default function ImportPage() {
  const app = useApp();
  const totals = useMemo(() => ({
    sessions: app.sessions.length,
    courses: app.SEED.courses.length,
    teachers: app.SEED.teachers.length,
    rooms: app.SEED.rooms.length,
    groups: app.SEED.groups.length,
    imported: app.imported ? Object.values(app.imported).reduce((a, l) => a + l.length, 0) : 0,
  }), [app.sessions, app.SEED, app.imported]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sessions in plan" value={totals.sessions} sub="current live timetable" icon={Table2} />
        <Stat label="Formats accepted" value={EXTENSIONS.length} sub="PDF Â· Excel Â· CSV Â· JSON Â· ICS Â· Word Â· text" icon={Upload} tone="info" />
        <Stat label="Catalogue" value={`${totals.courses}/${totals.teachers}/${totals.rooms}/${totals.groups}`} sub="courses Â· teachers Â· rooms Â· sections" icon={Layers} tone="hold" />
        <Stat label="Added since the seed file" value={totals.imported} sub={totals.imported ? 'records created by imports' : 'nothing imported yet'} icon={CheckCircle2} tone={totals.imported ? 'free' : 'spruce'} />
      </div>

      {totals.imported > 0 && (
        <Alert tone="info" icon={Sparkles} title="Imported data is live everywhere">
          Courses, teachers, rooms and sections introduced by a file flow into the timetable grid, conflict checker, solver, search and the student notices â€”
          the plan you see is the plan that was imported.
        </Alert>
      )}

      <ImportWizard />

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader icon={ShieldCheck} title="Validation rules" hint="Applied to every row, in order" />
          <div className="divide-row">
            {RULES.map(([k, v], i) => (
              <div key={k} className="flex items-start gap-3 px-4 py-2.5">
                <span className="tnum grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper-sunken text-[11px] font-bold text-ink-soft">{i + 1}</span>
                <div>
                  <p className="text-[12.5px] font-semibold">{k}</p>
                  <p className="text-[11.5px] text-ink-soft">{v}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader icon={FileSpreadsheet} title="Supported formats" hint="Detected from the bytes, not the extension" />
            <div className="divide-row">
              {EXTENSIONS.map((ext) => (
                <div key={ext} className="flex items-start gap-3 px-4 py-2">
                  <Chip tone="ink">{ext.toUpperCase()}</Chip>
                  <p className="min-w-0 flex-1 text-[11.5px] text-ink-soft">{FORMAT_NOTES[ext]}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader icon={ArrowRight} title="How rows become sessions" hint="One row = one block, duration preserved" />
            <div className="space-y-2.5 p-4 text-[12.5px] text-ink-soft">
              <p><code className="rounded bg-paper-sunken px-1.5 py-0.5 text-ink">CMPC-5204, Data Structures, â€¦, 10:00, 12:00</code> creates a single two-hour session â€” the printed timetable also uses 90-minute and three-hour blocks.</p>
              <p>Rows sharing a <code className="rounded bg-paper-sunken px-1.5 py-0.5 text-ink">combined_id</code> become one shared session for several sections, so a combined lecture only occupies a room once and students in both sections see it.</p>
              <p>A PDF of printed room grids is read positionally: room names down the left, day columns across the top, block lengths taken from the printed times.</p>
              <p>No <code className="rounded bg-paper-sunken px-1.5 py-0.5 text-ink">group</code>? The class is imported as a shared/elective session and only teacher + room rules apply.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

