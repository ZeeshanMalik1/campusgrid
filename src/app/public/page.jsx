'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarRange, BookOpen, DoorOpen, Users, AlertTriangle, CheckCircle2,
  Search, Filter, Eye, ArrowRight, ShieldCheck, Download, RefreshCw
} from 'lucide-react';
import { publicAPI } from '@/services/api.js';
import { Card, CardHeader, Button, Chip, Alert, Empty, Stat, Segmented, cls } from '@/components/ui.jsx';
import { DAYS, DAY_FULL } from '@/lib/domain.js';
import Link from 'next/link';

export default function PublicPortal() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ entries: [], conflicts: [], sections: [], teachers: [], rooms: [] });
  const [courses, setCourses] = useState([]);
  const [allRooms, setAllRooms] = useState([]);

  const [tab, setTab] = useState('timetable'); // timetable | courses | rooms
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [searchTeacher, setSearchTeacher] = useState('');
  const [searchRoom, setSearchRoom] = useState('');
  const [query, setQuery] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [ttRes, crRes, rmRes] = await Promise.all([
        publicAPI.getTimetable({
          section: selectedSection || undefined,
          day: selectedDay || undefined,
          teacher: searchTeacher || undefined,
          room: searchRoom || undefined,
        }),
        publicAPI.getCourses(),
        publicAPI.getRooms(),
      ]);

      if (ttRes.success) setData(ttRes);
      if (crRes.success) setCourses(crRes.courses || []);
      if (rmRes.success) setAllRooms(rmRes.rooms || []);
    } catch (err) {
      console.warn('Public fetch error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedSection, selectedDay, searchTeacher, searchRoom]);

  const filteredEntries = useMemo(() => {
    if (!query) return data.entries;
    const q = query.toLowerCase();
    return data.entries.filter(
      (e) =>
        e.courseCode?.toLowerCase().includes(q) ||
        e.courseTitle?.toLowerCase().includes(q) ||
        e.teacherName?.toLowerCase().includes(q) ||
        e.roomNumber?.toLowerCase().includes(q) ||
        e.section?.toLowerCase().includes(q)
    );
  }, [data.entries, query]);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Banner */}
      <div className="flex flex-col gap-4 rounded-2xl bg-paper-raised p-6 shadow-card border border-paper-line sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-spruce-tint text-spruce-ink">
              <Eye size={18} />
            </span>
            <h1 className="font-display text-2xl font-bold text-ink">Public University Portal</h1>
            <Chip tone="free">Read-Only Access</Chip>
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            Explore official published university schedules, lecture rooms, and course catalogs without signing in.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/signin">
            <Button variant="primary" icon={ArrowRight}>Sign In</Button>
          </Link>
        </div>
      </div>

      {/* Stats Overview */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Published Classes" value={data.entries.length} sub="Active schedule sessions" icon={CalendarRange} tone="spruce" />
        <Stat label="Course Catalog" value={courses.length} sub="University courses" icon={BookOpen} tone="info" />
        <Stat label="Lecture Rooms & Labs" value={allRooms.length} sub="Spaces & capacities" icon={DoorOpen} tone="hold" />
        <Stat
          label="Time Clashes"
          value={data.conflicts.length}
          sub={data.conflicts.length ? 'Overlaps in schedule' : 'Zero clashes in master plan'}
          icon={AlertTriangle}
          tone={data.conflicts.length ? 'busy' : 'free'}
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-paper-line pb-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'timetable', label: 'Master Timetable', icon: CalendarRange },
            { value: 'courses', label: `Courses (${courses.length})`, icon: BookOpen },
            { value: 'rooms', label: `Rooms & Labs (${allRooms.length})`, icon: DoorOpen },
          ]}
        />
        <Button size="sm" variant="ghost" icon={RefreshCw} onClick={loadData} loading={loading}>
          Refresh
        </Button>
      </div>

      {/* TAB 1: TIMETABLE */}
      {tab === 'timetable' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-faint mb-1">Section</label>
                <select
                  className="field w-full text-xs"
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                >
                  <option value="">All Sections ({data.sections.length})</option>
                  {data.sections.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-faint mb-1">Day</label>
                <select
                  className="field w-full text-xs"
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                >
                  <option value="">All Days</option>
                  {DAYS.map((d) => (
                    <option key={d} value={d}>{DAY_FULL[d]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-faint mb-1">Teacher</label>
                <input
                  type="text"
                  placeholder="Filter by teacher..."
                  className="field w-full text-xs"
                  value={searchTeacher}
                  onChange={(e) => setSearchTeacher(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-faint mb-1">Room</label>
                <input
                  type="text"
                  placeholder="Filter by room..."
                  className="field w-full text-xs"
                  value={searchRoom}
                  onChange={(e) => setSearchRoom(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-faint mb-1">Search Keyword</label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-2.5 text-ink-faint" />
                  <input
                    type="text"
                    placeholder="Course or title..."
                    className="field w-full pl-8 text-xs"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Timetable Table */}
          <Card>
            <CardHeader
              title="Published Master Timetable"
              icon={CalendarRange}
              hint={`Showing ${filteredEntries.length} scheduled class session(s)`}
            />
            {filteredEntries.length === 0 ? (
              <div className="p-8">
                <Empty icon={CalendarRange} title="No classes found" hint="Try adjusting your filters or search query." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-paper-line bg-paper-sunken text-xs font-bold uppercase tracking-wider text-ink-faint">
                    <tr>
                      <th className="px-4 py-3">Course</th>
                      <th className="px-4 py-3">Section</th>
                      <th className="px-4 py-3">Day</th>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Teacher</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {filteredEntries.map((e, i) => (
                      <tr key={i} className="transition-colors hover:bg-paper-sunken">
                        <td className="px-4 py-3">
                          <span className="font-bold">{e.courseCode}</span>
                          {e.courseTitle && <span className="block text-xs text-ink-soft">{e.courseTitle}</span>}
                        </td>
                        <td className="px-4 py-3">
                          <Chip tone="spruce">{e.section || 'General'}</Chip>
                        </td>
                        <td className="px-4 py-3 font-semibold">{e.day}</td>
                        <td className="px-4 py-3 font-mono text-xs">{e.startTime} – {e.endTime}</td>
                        <td className="px-4 py-3">
                          <Chip tone="ink">{e.roomNumber}</Chip>
                        </td>
                        <td className="px-4 py-3 text-ink-soft">{e.teacherName || 'Staff'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: COURSES */}
      {tab === 'courses' && (
        <Card>
          <CardHeader title="Course Catalog" icon={BookOpen} hint="All courses offered across academic programs" />
          {courses.length === 0 ? (
            <div className="p-8"><Empty icon={BookOpen} title="No courses available" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-paper-line bg-paper-sunken text-xs font-bold uppercase tracking-wider text-ink-faint">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Credits</th>
                    <th className="px-4 py-3">Required Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {courses.map((c, i) => (
                    <tr key={i} className="transition-colors hover:bg-paper-sunken">
                      <td className="px-4 py-3 font-bold font-mono">{c.code}</td>
                      <td className="px-4 py-3 font-semibold">{c.title}</td>
                      <td className="px-4 py-3">{c.credits || 3} Credits</td>
                      <td className="px-4 py-3">
                        <Chip tone="info">{c.requiredType || 'Lecture Hall'}</Chip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: ROOMS */}
      {tab === 'rooms' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {allRooms.map((r, i) => (
            <Card key={i} className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-ink">{r.number}</h3>
                  <p className="text-xs text-ink-soft">{r.building || 'Main Building'}</p>
                </div>
                <Chip tone="spruce">{r.type || 'Lecture Hall'}</Chip>
              </div>
              <div className="mt-4 flex items-center gap-2 border-t border-paper-line pt-3 text-xs text-ink-soft">
                <span>Capacity: <strong className="text-ink">{r.capacity || 50} seats</strong></span>
                {r.projector !== false && <Chip tone="free" dot>Projector</Chip>}
                {r.computers && <Chip tone="info" dot>Computers</Chip>}
                {r.floor && <Chip tone="ink">Floor {r.floor}</Chip>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
