'use client';

import React, { useState, useEffect } from 'react';
import {
  Upload, Download, AlertTriangle, CheckCircle2, CalendarRange, Clock, DoorOpen, Users,
  FileSpreadsheet, Sparkles, ShieldAlert, BookOpen, Layers,
} from 'lucide-react';
import { studentAPI, publicAPI } from '@/services/api.js';
import { useApp } from '@/context/AppContext.jsx';
import { Card, CardHeader, Button, Chip, Alert, Empty, Stat, Segmented, cls } from '@/components/ui.jsx';

export default function StudentPortal() {
  const app = useApp();
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [timetableData, setTimetableData] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);

  const isGuest = !app.user || app.user.role !== 'student' || app.user.guest;

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await studentAPI.getTimetable();
      if (res.success) {
        setTimetableData(res.personalTimetable || { entries: res.sectionEntries || [] });
        setConflicts(res.conflicts || []);
      }
      const msgRes = await studentAPI.getMessages();
      if (msgRes.success) {
        setMessages(msgRes.messages || []);
      }
    } catch (err) {
      console.warn('API fetch warning:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: 'Please select a CSV or Excel file to upload.' }]);
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await studentAPI.uploadTimetable(formData);
      if (res.success) {
        setTimetableData(res.timetable || { entries: res.entries });
        setConflicts(res.conflicts || []);
        app.setToasts((t) => [
          ...t,
          {
            id: Date.now(),
            tone: res.hasConflicts ? 'warning' : 'success',
            text: res.hasConflicts
              ? `Extracted ${res.entries.length} classes. Found ${res.conflicts.length} time conflict(s)!`
              : `Extracted ${res.entries.length} classes with 0 conflicts!`,
          },
        ]);
      }
    } catch (err) {
      app.setToasts((t) => [
        ...t,
        { id: Date.now(), tone: 'error', text: err.response?.data?.error || err.message },
      ]);
    } finally {
      setUploading(false);
    }
  };

  const downloadSampleTemplate = () => {
    const csvContent = 'course_code,course_title,teacher_name,room_number,day,start_time,end_time,section\n';
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'student_timetable_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const entries = timetableData?.entries || [];

  return (
    <div className="space-y-4">
      {/* Role and Mode Banner */}
      <Alert
        tone={isGuest ? 'info' : 'free'}
        icon={isGuest ? BookOpen : CheckCircle2}
        title={isGuest ? 'Public Student Access' : `Signed in as ${app.user.name}`}
      >
        {isGuest
          ? 'Students have open access to view university schedules and check their individual timetables for time conflicts without requiring credentials.'
          : `Enrolled Section: ${app.user.section || 'General'} Â· Roll No: ${app.user.rollNo || 'N/A'}. Your schedule and teacher notices are synchronized.`}
      </Alert>

      {/* Stats Overview */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total Classes" value={entries.length} sub="Scheduled sessions" icon={CalendarRange} tone="spruce" />
        <Stat
          label="Time Conflicts"
          value={conflicts.length}
          sub={conflicts.length ? 'Overlapping classes detected!' : 'Clean schedule â€” no overlaps'}
          icon={AlertTriangle}
          tone={conflicts.length ? 'busy' : 'free'}
        />
        <Stat label="Section Messages" value={messages.length} sub="Notices from teachers" icon={BookOpen} tone="info" />
        <Stat label="Access Level" value={isGuest ? 'Public Guest' : 'Student'} sub="Read-only timetable access" icon={Sparkles} tone="hold" />
      </div>

      {/* Upload and Conflict Checker Card */}
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader
            title="Upload / Share Own Timetable"
            icon={Upload}
            hint="Upload your personal timetable (CSV, Excel, or text) to extract classes and detect clashes"
            action={
              <Button size="sm" variant="ghost" icon={Download} onClick={downloadSampleTemplate}>
                Sample Template
              </Button>
            }
          />
          <form onSubmit={handleUpload} className="space-y-4 p-5">
            <div className="rounded-xl border-2 border-dashed border-paper-line p-6 text-center hover:border-spruce/60">
              <FileSpreadsheet size={32} className="mx-auto text-spruce/80" />
              <p className="mt-2 text-sm font-semibold">Select your timetable document</p>
              <p className="mt-1 text-xs text-ink-soft">
                Supports CSV, XLSX, XLS with columns: course, day, start, end, room.
              </p>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,.txt"
                className="mt-3 block w-full text-xs text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-spruce-tint file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-spruce-ink hover:file:bg-spruce/20"
                onChange={(e) => setFile(e.target.files[0])}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-ink-soft">
                {file ? `Selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)` : 'No file chosen yet'}
              </span>
              <Button type="submit" loading={uploading} icon={Upload}>
                Extract & Check Conflicts
              </Button>
            </div>
          </form>
        </Card>

        {/* Conflict Inspector */}
        <Card>
          <CardHeader
            title="Automated Conflict Detector"
            icon={AlertTriangle}
            tone={conflicts.length ? 'busy' : 'free'}
            hint={conflicts.length ? `${conflicts.length} overlapping time slot(s) found` : 'All scheduled classes are free of clashes'}
          />
          <div className="space-y-3 p-4">
            {conflicts.length === 0 ? (
              <div className="rounded-xl border border-free/20 bg-free-tint p-4 text-center">
                <CheckCircle2 size={24} className="mx-auto text-free-ink" />
                <p className="mt-1 text-sm font-bold text-free-ink">No Conflicts Detected</p>
                <p className="mt-0.5 text-xs text-free-ink/80">
                  None of your classes overlap in time on any day. Your schedule is perfectly valid.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {conflicts.map((c, i) => (
                  <div key={i} className="rounded-xl border border-busy/30 bg-busy-tint p-3 text-busy-ink">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-bold leading-tight">{c.message}</p>
                        <p className="mt-1 text-[11px] text-busy-ink/80">
                          {c.day}: {c.a?.courseCode} ({c.a?.startTime || c.a?.start}â€“{c.a?.endTime || c.a?.end}) vs {c.b?.courseCode} ({c.b?.startTime || c.b?.start}â€“{c.b?.endTime || c.b?.end})
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Extracted Timetable Grid */}
      <Card>
        <CardHeader
          title="Extracted Classes"
          icon={CalendarRange}
          hint="Course, Room, Day, and Start/End times extracted by the system"
        />
        {entries.length === 0 ? (
          <div className="p-6">
            <Empty
              icon={CalendarRange}
              title="No classes loaded"
              hint="Upload your timetable above or view the master timetable."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-paper-line bg-paper-sunken text-xs font-bold uppercase tracking-wider text-ink-faint">
                <tr>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Day</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-line">
                {entries.map((entry, i) => {
                  const isConflicted = conflicts.some(
                    (c) =>
                      c.day === entry.day &&
                      (c.a?.courseCode === entry.courseCode || c.b?.courseCode === entry.courseCode)
                  );
                  return (
                    <tr
                      key={i}
                      className={cls(
                        'transition-colors hover:bg-paper-sunken',
                        isConflicted && 'bg-busy-tint/40 font-semibold text-busy-ink'
                      )}
                    >
                      <td className="px-4 py-3">
                        <span className="font-bold">{entry.courseCode}</span>
                        {entry.courseTitle && entry.courseTitle !== entry.courseCode && (
                          <span className="block text-xs text-ink-soft">{entry.courseTitle}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Chip tone="spruce">{entry.day}</Chip>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {entry.startTime} â€“ {entry.endTime}
                      </td>
                      <td className="px-4 py-3">
                        <Chip tone="ink">{entry.roomNumber}</Chip>
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{entry.teacherName || 'Staff'}</td>
                      <td className="px-4 py-3">
                        {isConflicted ? (
                          <Chip tone="busy" dot>Conflict</Chip>
                        ) : (
                          <Chip tone="free" dot>Valid</Chip>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Messages received */}
      {messages.length > 0 && (
        <Card>
          <CardHeader title="Messages from Teachers" icon={BookOpen} hint="Notices and announcements for your class" />
          <div className="divide-y divide-paper-line">
            {messages.map((m, i) => (
              <div key={i} className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-ink">{m.subject || 'Class Notice'}</p>
                  <span className="text-xs text-ink-soft">From: {m.fromName}</span>
                </div>
                <p className="mt-1 text-sm text-ink-soft">{m.body}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

