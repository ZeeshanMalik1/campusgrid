'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, Download, Database, Info, ShieldCheck, Palette, Sun, Moon, Monitor, Keyboard, Plug } from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { publicAPI } from '@/services/api.js';
import { Alert, Button, Card, CardHeader, Chip, KeyValue, Modal, Segmented, cls } from '@/components/ui.jsx';
import { getTheme, setTheme } from '@/lib/theme.js';

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export default function Settings() {
  const app = useApp();
  const [confirm, setConfirm] = useState(false);
  const [theme, setThemeState] = useState(getTheme());
  const [health, setHealth] = useState(null);

  useEffect(() => {
    publicAPI.getHealth().then(setHealth).catch(() => setHealth({ status: 'unreachable' }));
  }, []);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      source: app.SEED.source,
      buildings: app.SEED.buildings,
      rooms: app.SEED.rooms,
      teachers: app.SEED.teachers,
      courses: app.SEED.courses,
      groups: app.SEED.groups,
      sessions: app.sessions,
      absences: app.absences,
      substitutions: app.substitutions,
    }, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'campusgrid-data.json';
    a.click();
    URL.revokeObjectURL(url);
    app.setToasts((t) => [...t, { id: Date.now(), tone: 'success', text: 'Exported the current dataset as JSON.' }]);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Appearance" icon={Palette} hint="Light and dark are both fully themed â€” contrast re-tunes every surface" />
          <div className="space-y-3 p-4">
            <Segmented value={theme} onChange={(v) => { setThemeState(v); setTheme(v); }} options={THEMES.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))} />
            <div className="grid grid-cols-5 gap-2">
              {[['spruce', 'bg-spruce'], ['busy', 'bg-busy'], ['hold', 'bg-hold'], ['free', 'bg-free'], ['info', 'bg-info']].map(([name, c]) => (
                <div key={name} className="rounded-lg border border-paper-line p-2 text-center">
                  <div className={cls('mx-auto h-6 w-6 rounded-md', c)} />
                  <p className="mt-1 text-[10px] font-semibold capitalize text-ink-soft">{name}</p>
                </div>
              ))}
            </div>
            <p className="text-[11.5px] text-ink-soft">
              Status colours carry meaning everywhere: <strong className="text-free-ink">green</strong> available / healthy,
              {' '}<strong className="text-hold-ink">amber</strong> watch, <strong className="text-busy-ink">red</strong> action needed,
              {' '}<strong className="text-info-ink">blue</strong> information, <strong className="text-spruce-ink">teal</strong> brand &amp; neutral actions.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Live Dataset" icon={Database} hint="Synchronized with the backend database" />
          <div className="space-y-3 p-4">
            <Alert tone="info" icon={Info} title="Database-backed schedule">
              All sessions, courses, rooms, teachers, and sections shown in the application are loaded from your active backend database or imported files.
            </Alert>
            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              {[
                ['Sessions', app.sessions.length], ['Courses', app.SEED.courses.length],
                ['Teachers', app.SEED.teachers.length], ['Groups', app.SEED.groups.length],
                ['Rooms', app.SEED.rooms.length], ['Absences', app.absences.length],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between rounded-lg border border-paper-line bg-paper-sunken px-3 py-2">
                  <span className="text-ink-soft">{k}</span><span className="tnum font-semibold">{v}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" icon={Download} onClick={exportJson}>Export JSON</Button>
              <Button variant="ghost" icon={RefreshCw} onClick={() => setConfirm(true)}>Reload from server</Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Session" icon={ShieldCheck} hint="Current signed-in user and app state" />
          <div className="p-4">
            <KeyValue items={[
              ['Signed in as', app.user?.name], ['Role', app.user?.role],
              ['Conflicts', app.conflicts.length], ['Absences', app.absences.length],
              ['Substitute assignments', app.substitutions.length], ['Undo steps', app.canUndo ? 'available' : 'none'],
              ['Last change', new Date(app.updatedAt).toLocaleString()], ['Storage', health?.database?.type || 'backend'],
            ]} />
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Keyboard" icon={Keyboard} hint="Work the week without leaving the keyboard" />
            <div className="divide-row">
              {[['âŒ˜ / Ctrl + K', 'Focus global search'], ['Esc', 'Close drawers, modals and popovers'], ['Drag & drop', 'Move a class â€” validated on every drop'], ['Undo button', 'Roll back the last timetable change']].map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="rounded-md border border-paper-line bg-paper-sunken px-2 py-1 text-[11px] font-bold">{k}</span>
                  <span className="text-[12px] text-ink-soft">{v}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Backend Connection" icon={Plug} tone={health?.status === 'ok' ? 'free' : 'hold'} hint="Live API and storage status" />
            <div className="space-y-2.5 p-4 text-[12.5px] text-ink-soft">
              <KeyValue items={[
                ['API Status', health?.status === 'ok' ? 'Connected' : (health?.status || 'Checkingâ€¦')],
                ['Database Mode', health?.database?.type || 'Unknown'],
                ['MongoDB', health?.database?.isMongoConnected ? 'Connected' : 'Inactive (using data.json)'],
              ]} />
              <div className="flex flex-wrap gap-2 pt-1">
                <Chip tone={health?.status === 'ok' ? 'free' : 'busy'}>{health?.status === 'ok' ? 'online' : 'offline'}</Chip>
                <Chip tone="info">{health?.database?.type || 'api'}</Chip>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Reload timetable from server?"
        subtitle="Unsaved in-memory edits will be replaced with the latest saved database state."
        footer={(
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button onClick={() => { app.resetAll(); setConfirm(false); }}>Reload data</Button>
          </>
        )}
      >
        <p className="text-sm text-ink-soft">
          This clears temporary local edits, undo history, and in-memory notices, then fetches the latest data stored on the server.
        </p>
      </Modal>
    </div>
  );
}

