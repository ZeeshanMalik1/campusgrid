'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload, FileSpreadsheet, FileText, FileJson, CalendarDays, FileType2, File as FileIcon,
  CheckCircle2, AlertTriangle, ShieldCheck, Table2, ArrowRight, Sparkles, Trash2, Download,
  Paperclip, RefreshCw, Layers, Users, DoorOpen, GraduationCap,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { Alert, Button, Card, CardHeader, Chip, Empty, Select, Segmented, Toggle, cls } from './ui.jsx';
import {
  ACCEPT, EXTENSIONS, FORMAT_NOTES, buildTimetable, toCSV, SAMPLE_CSV, parseAnyFile, detectExtension, sniffExt,
} from '../lib/importer.js';
import { deleteFile, getFileBlob, humanSize, listFiles, saveFile, totalSize, MAX_BYTES } from '../lib/filestore.js';

const ICONS = {
  csv: FileSpreadsheet, tsv: FileSpreadsheet, xls: FileSpreadsheet, xlsx: FileSpreadsheet, ods: FileSpreadsheet,
  pdf: FileText, docx: FileType2, json: FileJson, ics: CalendarDays, txt: FileText,
};
const title = (rows) => Object.keys(rows?.[0] ?? {});
const PREVIEW_COLS = ['course_code', 'course_title', 'teacher_email', 'teacher_name', 'room_number', 'day', 'start_time', 'end_time', 'group', 'session_type', 'combined_id'];

export default function ImportWizard() {
  const app = useApp();
  const { lookups } = app;
  const fileRef = useRef(null);

  const [mode, setMode] = useState('add');
  const [autoCreate, setAutoCreate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('');
  const [drag, setDrag] = useState(false);
  const [staged, setStaged] = useState(null);        // { file, format, note, rows, fromBytes }
  const [report, setReport] = useState(null);
  const [shelf, setShelf] = useState([]);
  const [shelfNote, setShelfNote] = useState('');

  const refreshShelf = useCallback(async () => setShelf(await listFiles()), []);
  useEffect(() => { refreshShelf(); }, [refreshShelf]);

  /* ------------------------------------------------------------ read a file */
  const ingest = async (file) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setReport({ fatal: `${file.name} is ${humanSize(file.size)} â€” the importer stops at ${humanSize(MAX_BYTES)} per file. Split the timetable or export it as CSV.` });
      return;
    }
    setBusy(true); setReport(null); setStageFile(file);
    try {
      setStep(`Reading ${detectExtension(file.name) || 'file'}â€¦`);
      const { rows, format, note } = await parseAnyFile(file);
      setStaged({ file, format, note, rows });
      setStep(`Parsed ${rows.length} rows`);
      if (!rows.length) {
        setReport({ fatal: 'No timetable rows were recognised in this file. If it is a scan or a photo, export it as text/Excel first â€” every other format is supported.' });
      }
    } catch (e) {
      setReport({ fatal: `Could not read ${file.name}: ${e.message}` });
    } finally { setBusy(false); setDrag(false); }
  };

  const setStageFile = (f) => setStaged((s) => ({ ...(s || {}), file: f }));

  /* ------------------------------------------------------ apply the import */
  const apply = async () => {
    if (!staged?.rows?.length) return;
    setBusy(true); setStep('Validating against the live timetableâ€¦');
    try {
      const result = buildTimetable(staged.rows, app.sessions, lookups, mode, { autoCreate });
      setReport({ ...result, rows: staged.rows.length, format: staged.format, file: staged.file });
      setStep('');
      if (result.added > 0) {
        app.applyImport({
          sessions: result.sessions,
          created: result.created,
          mode,
          message: `Imported ${result.added} class${result.added === 1 ? '' : 'es'} from ${staged.file.name} â€” every value kept exactly as written.`,
        });
        try {
          const rec = await saveFile(staged.file, { format: staged.format, rows: staged.rows.length, added: result.added, created: result.created });
          setShelfNote(rec.oversized ? `${staged.file.name} is above the ${humanSize(MAX_BYTES)} shelf limit â€” kept for this session only.` : `${staged.file.name} archived with the import.`);
        } catch {
          setShelfNote('Source file could not be archived in this browser, the timetable was still imported.');
        }
        refreshShelf();
      }
    } catch (e) {
      setReport({ fatal: e.message });
    } finally { setBusy(false); }
  };

  const download = (name, text, type = 'text/csv') => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  };

  const downloadStored = async (rec) => {
    const blob = await getFileBlob(rec.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = rec.name; a.click(); URL.revokeObjectURL(url);
  };

  const preview = useMemo(() => (staged?.rows ?? []).slice(0, 8), [staged]);
  const previewCols = useMemo(() => {
    const present = new Set();
    for (const r of (staged?.rows ?? []).slice(0, 40)) for (const k of Object.keys(r)) present.add(k);
    const ordered = PREVIEW_COLS.filter((c) => present.has(c));
    return ordered.length ? ordered : title(staged?.rows).slice(0, 10);
  }, [staged]);

  const Ext = ICONS[staged?.format] || FileIcon;
  const changed = (report?.created ? Object.values(report.created).flat().length : 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          {/* ---------------------------------------------------------- dropzone */}
          <Card>
            <CardHeader icon={Upload} title="Bring in any timetable file" hint="Nothing inside the file is rewritten"
              action={<Chip tone="info">{EXTENSIONS.length} formats</Chip>} />
            <div className="p-4">
              <div
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); ingest(e.dataTransfer.files?.[0]); }}
                onClick={() => fileRef.current?.click()}
                className={cls('flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all',
                  drag ? 'border-spruce bg-spruce-tint' : 'border-paper-strong bg-paper-sunken hover:border-spruce hover:bg-spruce-tint/40')}>
                <span className={cls('grid h-12 w-12 place-items-center rounded-full', busy ? 'bg-hold-tint text-hold-ink' : 'bg-spruce-tint text-spruce-ink')}>
                  {busy ? <RefreshCw size={20} className="animate-spin" /> : <Upload size={20} />}
                </span>
                <span className="font-semibold">{busy ? step || 'Workingâ€¦' : drag ? 'Drop it â€” any format' : 'Choose a file or drop it here'}</span>
                <span className="max-w-lg text-xs text-ink-soft">
                  PDF Â· Excel (.xlsx/.xls/.ods) Â· CSV/TSV Â· JSON Â· ICS Â· Word (.docx) Â· plain text â€” the format is detected from the file itself,
                  not just its name, and a mislabelled extension still imports.
                </span>
                <input ref={fileRef} type="file" accept={ACCEPT} className="hidden"
                  onChange={(e) => { ingest(e.target.files?.[0]); e.target.value = ''; }} />
              </div>

              {staged?.file && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-paper-line bg-paper-raised px-3.5 py-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-spruce-tint text-spruce-ink"><Ext size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold">{staged.file.name}</p>
                    <p className="truncate text-[11.5px] text-ink-soft">
                      {humanSize(staged.file.size)} Â· read as <strong className="font-semibold text-ink">{staged.format?.toUpperCase() || 'text'}</strong>
                      {staged.rows?.length ? ` Â· ${staged.rows.length} rows recognised` : ''}
                      {` Â· ${FORMAT_NOTES[staged.format] || 'generic table'}`}
                    </p>
                  </div>
                  <Chip tone={staged.rows?.length ? 'free' : 'busy'}>{staged.rows?.length ? 'parsed' : 'empty'}</Chip>
                  <Button variant="ghost" size="sm" icon={Trash2} onClick={() => { setStaged(null); setReport(null); }}>Discard</Button>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-end gap-3">
                <div>
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-faint">Apply as</p>
                  <Segmented value={mode} onChange={setMode} options={[
                    { value: 'add', label: 'Add to current' },
                    { value: 'replace', label: 'Replace everything' },
                  ]} />
                </div>
                <div className="min-w-[210px]">
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-faint">Unknown records</p>
                  <Toggle checked={autoCreate} onChange={setAutoCreate}
                    label={autoCreate ? 'Create missing courses, teachers, rooms, sections' : 'Reject rows with unknown records'} />
                </div>
                <div className="ml-auto flex gap-2">
                  <Button icon={Sparkles} onClick={apply} disabled={!staged?.rows?.length || busy} loading={busy && !!step && step.startsWith('Validat')}>
                    Import {staged?.rows?.length ? `${staged.rows.length} rows` : ''}
                  </Button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ink-soft">
                <Button variant="ghost" size="sm" icon={Download} onClick={() => download('sample-timetable.csv', SAMPLE_CSV)}>Sample CSV</Button>
                <Button variant="ghost" size="sm" icon={FileSpreadsheet} onClick={() => download('current-timetable-export.csv', toCSV(app.sessions, lookups))}>Export current plan</Button>
                <span className="inline-flex items-center gap-1.5"><ShieldCheck size={12} /> Sessions are never rescheduled on import â€” times, durations, rooms and section names enter the plan exactly as the file spells them.</span>
              </div>
            </div>
          </Card>

          {/* ------------------------------------------------------------ report */}
          {report && (
            <Card>
              <CardHeader
                icon={report.fatal ? AlertTriangle : report.errors?.length ? AlertTriangle : CheckCircle2}
                tone={report.fatal || report.errors?.length ? 'busy' : 'free'}
                title={report.fatal ? 'Nothing was imported' : `${report.added} class${report.added === 1 ? '' : 'es'} applied`}
                hint={report.fatal ? 'The file was left untouched, and the timetable is unchanged.'
                  : `${report.rows} rows read from ${report.file?.name || 'file'} Â· ${report.errors?.length || 0} skipped${report.duplicates?.length ? ` Â· ${report.duplicates.length} already in the plan` : ''}${report.collapsed ? ` Â· ${report.collapsed} combined listings folded together` : ''} Â· mode: ${mode === 'add' ? 'add to current' : 'replace all'}`}
                action={<Chip tone={report.added ? 'free' : 'busy'}>{report.added || 0} / {report.rows || 0}</Chip>} />
              <div className="space-y-3 p-4">
                {report.fatal ? (
                  <Alert tone="busy" title="Unreadable file">{report.fatal}</Alert>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-4">
                      <Tile tone="free" label="Classes added" value={report.added} />
                      <Tile tone="busy" label="Rows skipped" value={report.errors?.length || 0} />
                      <Tile tone="hold" label="Shared blocks built" value={report.combinedUnits || 0} />
                      <Tile tone="info" label="Plan size now" value={report.sessions.length} />
                      {report.duplicates?.length > 0 && <Tile tone="spruce" label="Already in the plan" value={report.duplicates.length} />}
                    </div>

                    {changed > 0 && (
                      <div className="rounded-xl border border-paper-line bg-paper-sunken p-3.5">
                        <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink-faint">
                          <Layers size={12} /> New catalogue records created automatically
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Chip tone="spruce" icon={FileSpreadsheet}>{report.created.courses.length} courses</Chip>
                          <Chip tone="hold" icon={Users}>{report.created.teachers.length} teachers</Chip>
                          <Chip tone="info" icon={DoorOpen}>{report.created.rooms.length} rooms</Chip>
                          <Chip tone="free" icon={GraduationCap}>{report.created.groups.length} sections</Chip>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-ink-soft">
                          {report.created.courses.slice(0, 4).map((c) => <span key={c.id}>{c.code} Â· {c.title}</span>)}
                          {report.created.teachers.slice(0, 3).map((t) => <span key={t.id}>{t.name}</span>)}
                          {report.created.rooms.slice(0, 3).map((r) => <span key={r.id}>{r.number} (capacity {r.capacity})</span>)}
                        </div>
                      </div>
                    )}

                    {report.duplicates?.length ? (
                      <Alert tone="spruce" icon={CheckCircle2} title={`${report.duplicates.length} row${report.duplicates.length === 1 ? '' : 's'} already in the plan`}>
                        Recognised by course, day, time, room and teacher â€” re-importing a file never duplicates a class.
                      </Alert>
                    ) : null}

                    {report.clashes?.length ? (
                      <div>
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-faint">Clashes in the file itself â€” imported as printed</p>
                        <div className="max-h-48 space-y-1.5 overflow-auto pr-1">
                          {report.clashes.map((e, i) => (
                            <div key={i} className="flex items-start gap-2.5 rounded-lg border border-hold/25 bg-hold-tint px-3 py-2">
                              <span className="tnum shrink-0 rounded bg-hold/15 px-1.5 py-0.5 text-[11px] font-bold text-hold-ink">line {e.line}</span>
                              <p className="text-[12px] text-hold-ink">{e.message}</p>
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 text-[11px] text-ink-soft">
                          â€œReplace everythingâ€ keeps the file exactly as written, so these stayed in the plan and now show up in the
                          conflict list where you can move them deliberately.
                        </p>
                      </div>
                    ) : null}

                    {report.errors?.length ? (
                      <div>
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-faint">Rows that could not be placed</p>
                        <div className="max-h-64 space-y-1.5 overflow-auto pr-1">
                          {report.errors.map((e, i) => (
                            <div key={i} className="flex items-start gap-2.5 rounded-lg border border-busy/20 bg-busy-tint px-3 py-2">
                              <span className="tnum shrink-0 rounded bg-busy/10 px-1.5 py-0.5 text-[11px] font-bold text-busy-ink">line {e.line || i + 1}</span>
                              <p className="text-[12px] text-busy-ink">{e.message}</p>
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 text-[11px] text-ink-soft">
                          Fix the row in the original file and import it again â€” re-importing skips anything already in the plan.
                        </p>
                      </div>
                    ) : report.clashes?.length ? (
                      <Alert tone="hold" icon={CheckCircle2} title="Every row was placed â€” the file itself keeps its clashes">
                        {report.added} classes carry the printed times, rooms and sections; the {report.clashes.length} overlapping booking{report.clashes.length === 1 ? '' : 's'} above
                        came with the file and are now watchable in the conflict list rather than being dropped on import.
                      </Alert>
                    ) : (
                      <Alert tone="free" icon={CheckCircle2} title="Every row passed every rule">
                        Teacher, room, section, capacity and room-type checks all cleared, and the block lengths are exactly as printed.
                      </Alert>
                    )}
                  </>
                )}
              </div>
            </Card>
          )}

          {!report && !staged?.rows?.length && (
            <Card className="p-4">
              <Empty icon={FileSpreadsheet} title="Nothing imported yet"
                hint="Drop the department's PDF, an Excel sheet, a CSV export, a Word table or a calendar file â€” the wizard reads it, shows you the rows, and only then applies them."
                action={<Button size="sm" variant="ghost" icon={Download} onClick={() => download('sample-timetable.csv', SAMPLE_CSV)}>Get the sample CSV</Button>} />
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {/* ----------------------------------------------------------- preview */}
          <Card>
            <CardHeader icon={Table2} title="Parsed preview" hint="Exactly what the importer read â€” no rewriting"
              action={staged?.rows?.length ? <Chip tone="ink">{preview.length} of {staged.rows.length} rows</Chip> : null} />
            <div className="p-3">
              {!staged?.rows?.length ? (
                <p className="px-1 py-6 text-center text-[12.5px] text-ink-soft">Load a file to see the rows the parser found, with the raw text it used.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-paper-line">
                  <table className="w-full min-w-[620px] border-collapse text-[11.5px]">
                    <thead>
                      <tr className="bg-paper-sunken text-left text-[10px] uppercase tracking-wider text-ink-faint">
                        {previewCols.map((c) => <th key={c} className="whitespace-nowrap px-2.5 py-2 font-bold">{c.replace(/_/g, ' ')}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((r, i) => (
                        <tr key={i} className="border-t border-paper-line/60">
                          {previewCols.map((c) => (
                            <td key={c} className="max-w-[190px] truncate px-2.5 py-1.5" title={String(r[c] ?? '')}>
                              {r[c] === '' || r[c] == null ? <span className="text-ink-faint">â€”</span> : String(r[c])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {staged?.rows?.length > 8 && (
                <p className="mt-2 px-1 text-[11px] text-ink-soft">â€¦and {staged.rows.length - 8} more rows, all included in the import.</p>
              )}
            </div>
          </Card>

          {/* ------------------------------------------------------------- shelf */}
          <Card>
            <CardHeader icon={Paperclip} title="Source files kept" hint={`${shelf.length} archived Â· ${humanSize(totalSize(shelf))}`}
              action={shelf.length ? <Button variant="ghost" size="sm" icon={Download} onClick={() => refreshShelf()}>Refresh</Button> : null} />
            <div className="divide-row">
              {shelf.length === 0 && <p className="px-4 py-5 text-[12.5px] text-ink-soft">Every file you import is archived here, so the original document stays attached to the timetable it produced.</p>}
              {shelf.map((f) => {
                const Icon = ICONS[f.format] || FileIcon;
                return (
                  <div key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-paper-sunken text-ink-soft"><Icon size={15} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold">{f.name}</p>
                      <p className="truncate text-[11px] text-ink-soft">
                        {humanSize(f.size)} Â· {f.format?.toUpperCase()} Â· {f.rows} rows Â· {f.added} applied Â· {new Date(f.at).toLocaleString()}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => downloadStored(f)}>Download</Button>
                    <Button variant="ghost" size="sm" icon={Trash2} onClick={async () => { await deleteFile(f.id); refreshShelf(); }} />
                  </div>
                );
              })}
              {shelfNote && <p className="border-t border-paper-line px-4 py-2 text-[11px] text-ink-soft">{shelfNote}</p>}
            </div>
          </Card>

          {/* ------------------------------------------------------------ rules */}
          <Card>
            <CardHeader icon={ShieldCheck} title="What happens to your file" hint="Read-only import" />
            <div className="space-y-2.5 p-4 text-[12.5px] text-ink-soft">
              <p><strong className="font-semibold text-ink">Nothing inside the file is rewritten.</strong> Start and end times keep the printed minutes (08:00â€“09:30 stays 08:00â€“09:30, a three-hour lab stays three hours), room numbers and section names are stored verbatim, and a second label is kept when a row names its section differently.</p>
              <p>Rows sharing a combined id become one shared block, so a combined lecture occupies the room once while both sections see it.</p>
              <p>If a course, teacher, room or section is not in the catalogue yet and auto-create is on, the record is added with inferred room type, capacity and an e-mail address â€” never by renaming the row.</p>
              <p>Rows that would create a hard clash are reported with their line number and left out, so the live plan is never corrupted.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Tile({ tone, label, value }) {
  const map = {
    free: 'border-free/30 bg-free-tint text-free-ink',
    busy: 'border-busy/30 bg-busy-tint text-busy-ink',
    hold: 'border-hold/30 bg-hold-tint text-hold-ink',
    info: 'border-info/30 bg-info-tint text-info-ink',
  };
  return (
    <div className={cls('rounded-xl border px-3 py-2.5', map[tone])}>
      <p className="text-[10px] font-bold uppercase tracking-wider">{label}</p>
      <p className="tnum mt-0.5 font-display text-xl font-bold">{value}</p>
    </div>
  );
}
