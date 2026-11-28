'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toMin, durationHrs, index, validatePlacement, findConflicts } from '../lib/domain.js';
import { clearLegacyState, campusNow, loadSession, saveSession } from '../lib/store.js';
import { parseGroupLabel } from '../lib/group-label.js';
import { authAPI, adminAPI, teacherAPI, publicAPI } from '../services/api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const EMPTY_CATALOGUE = { source: '', buildings: [], courses: [], teachers: [], rooms: [], groups: [] };

function buildCatalogFromBackend({ entries = [], courses = [], rooms = [], users = [] }) {
  const buildingMap = new Map();
  let bId = 1;
  const ensureBuilding = (name = '') => {
    const cleanName = (name || '').trim() || 'Main Campus';
    if (!buildingMap.has(cleanName)) {
      const code = cleanName
        .split(/\s+/)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('')
        .slice(0, 5) || 'MAIN';
      buildingMap.set(cleanName, {
        id: bId++,
        key: code,
        name: cleanName,
        code,
        floors: 1,
        x: (bId - 2) % 4,
        y: Math.floor((bId - 2) / 4),
      });
    }
    return buildingMap.get(cleanName);
  };

  let rId = 1;
  const normRooms = [];
  const roomByNum = new Map();
  const addRoom = (r) => {
    const num = (r.number || '').trim();
    if (!num) return null;
    const key = num.toLowerCase();
    if (roomByNum.has(key)) return roomByNum.get(key);
    const b = ensureBuilding(r.building);
    const obj = {
      id: rId++,
      _id: r._id || null,
      buildingId: b.id,
      building: b.name,
      number: num,
      capacity: Number(r.capacity) || 60,
      type: r.type || 'Lecture Hall',
      floor: Number(r.floor) || 1,
      dept: r.department || '',
      projector: r.projector !== undefined ? Boolean(r.projector) : true,
      computers: Boolean(r.computers),
      sessions: 0,
    };
    normRooms.push(obj);
    roomByNum.set(key, obj);
    return obj;
  };
  for (const r of rooms) addRoom(r);

  let cId = 1;
  const normCourses = [];
  const courseByCode = new Map();
  const addCourse = (c) => {
    const code = (c.code || '').trim().toUpperCase();
    if (!code) return null;
    if (courseByCode.has(code)) return courseByCode.get(code);
    const obj = {
      id: cId++,
      _id: c._id || null,
      code,
      title: c.title || code,
      dept: c.department || '',
      credits: Number(c.credits) || 3,
      enrollment: Number(c.enrollment) || 40,
      requiredType: c.requiredType || 'Lecture Hall',
      roomTypes: c.roomTypes?.length ? c.roomTypes : [c.requiredType || 'Lecture Hall'],
      sessions: 0,
    };
    normCourses.push(obj);
    courseByCode.set(code, obj);
    return obj;
  };
  for (const c of courses) addCourse(c);

  let tId = 1;
  const normTeachers = [];
  const teacherByKey = new Map();
  const addTeacher = (t) => {
    const name = (t.name || '').trim();
    const email = (t.email || '').trim().toLowerCase();
    const key = email || name.toLowerCase();
    if (!key) return null;
    if (teacherByKey.has(key)) return teacherByKey.get(key);
    if (name && teacherByKey.has(name.toLowerCase())) return teacherByKey.get(name.toLowerCase());
    const obj = {
      id: tId++,
      _id: t._id || null,
      name: name || email,
      email: email || '',
      employeeId: t.employeeId || null,
      dept: t.department || '',
      hours: 0,
      maxHours: Number(t.maxHours) || 18,
      homeBuilding: normRooms[0]?.buildingId || 1,
      courses: [],
      sessions: 0,
    };
    normTeachers.push(obj);
    if (email) teacherByKey.set(email, obj);
    if (name) teacherByKey.set(name.toLowerCase(), obj);
    return obj;
  };
  for (const u of users.filter((x) => x.role === 'teacher')) addTeacher(u);

  let gId = 1;
  const normGroups = [];
  const groupByLabel = new Map();
  const addGroup = (rawSection) => {
    const label = (rawSection || '').trim();
    if (!label) return null;
    if (groupByLabel.has(label.toLowerCase())) return groupByLabel.get(label.toLowerCase());
    const meta = parseGroupLabel(label);
    const obj = {
      id: gId++,
      label,
      program: meta.program,
      track: meta.track,
      intake: meta.intake,
      semester: meta.semester,
      studentCount: 20,
      courses: [],
      sessions: 0,
    };
    normGroups.push(obj);
    groupByLabel.set(label.toLowerCase(), obj);
    return obj;
  };

  let sId = 1;
  const normSessions = [];
  const initialAttendance = {};
  for (const e of entries) {
    const course = addCourse({ code: e.courseCode, title: e.courseTitle });
    const room = addRoom({ number: e.roomNumber, type: e.sessionType === 'Practical' ? 'Lab' : 'Lecture Hall' });
    const teacher = addTeacher({ name: e.teacherName, email: e.teacherEmail });
    const group = addGroup(e.section);

    if (course) course.sessions += 1;
    if (room) room.sessions += 1;
    if (teacher) {
      teacher.sessions += 1;
      if (course && !teacher.courses.includes(course.code)) teacher.courses.push(course.code);
    }
    if (group) {
      group.sessions += 1;
      if (course && !group.courses.includes(course.code)) group.courses.push(course.code);
    }

    const sessionId = sId++;
    const session = {
      id: sessionId,
      _id: e._id || null,
      courseId: course?.id ?? null,
      teacherId: teacher?.id ?? null,
      roomId: room?.id ?? null,
      day: e.day || 'Mon',
      start: e.startTime || e.start || '08:00',
      end: e.endTime || e.end || '09:00',
      kind: e.sessionType || e.kind || 'Theory',
      groupIds: group ? [group.id] : [],
      combined: e.combined || null,
      locked: Boolean(e.locked),
      status: e.status || 'scheduled',
    };
    normSessions.push(session);
    if (e.status && e.status !== 'scheduled') {
      initialAttendance[sessionId] = {
        status: e.status,
        reason: e.leaveReason || '',
        at: e.updatedAt || new Date().toISOString(),
      };
    }
  }

  return {
    catalog: {
      source: 'Backend API',
      buildings: Array.from(buildingMap.values()),
      rooms: normRooms,
      teachers: normTeachers,
      courses: normCourses,
      groups: normGroups,
    },
    sessions: normSessions,
    attendance: initialAttendance,
  };
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(() => loadSession());
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [catalog, setCatalog] = useState(EMPTY_CATALOGUE);
  const [sessions, setSessions] = useState([]);
  const [imported, setImported] = useState({ courses: [], teachers: [], rooms: [], groups: [] });
  const [absences, setAbsences] = useState([]);
  const [substitutions, setSubstitutions] = useState([]);
  const [notices, setNotices] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [hiddenTeacherIds, setHiddenTeacherIds] = useState([]);
  const [readIds, setReadIds] = useState([]);
  const [clock, setClock] = useState(() => {
    const now = new Date();
    return {
      day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][now.getDay()],
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      real: true,
    };
  });
  const [toasts, setToasts] = useState([]);
  const [history, setHistory] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(() => new Date().toISOString());
  const toastId = useRef(0);
  const noticeId = useRef(Date.now());

  const push = useCallback((text, tone = 'info', detail = '') => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, text, tone, detail }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5200);
  }, []);

  const refreshData = useCallback(async (activeUser = user) => {
    setLoadingData(true);
    try {
      let entries = [];
      let courses = [];
      let rooms = [];
      let users = [];

      if (activeUser?.role === 'admin' && localStorage.getItem('campusgrid.token')) {
        const [ttRes, cRes, rRes, uRes] = await Promise.all([
          adminAPI.getMasterTimetable().catch(() => ({ entries: [] })),
          adminAPI.getCourses().catch(() => ({ courses: [] })),
          adminAPI.getRooms().catch(() => ({ rooms: [] })),
          adminAPI.getUsers().catch(() => ({ users: [] })),
        ]);
        entries = ttRes.entries || [];
        courses = cRes.courses || [];
        rooms = rRes.rooms || [];
        users = uRes.users || [];
      } else if (activeUser?.role === 'teacher' && localStorage.getItem('campusgrid.token')) {
        const [ttRes, pubRes, cRes, rRes] = await Promise.all([
          teacherAPI.getTimetable().catch(() => ({ entries: [] })),
          publicAPI.getTimetable().catch(() => ({ entries: [] })),
          publicAPI.getCourses().catch(() => ({ courses: [] })),
          publicAPI.getRooms().catch(() => ({ rooms: [] })),
        ]);
        entries = pubRes.entries?.length ? pubRes.entries : (ttRes.entries || []);
        courses = cRes.courses || [];
        rooms = rRes.rooms || [];
      } else {
        const [pubRes, cRes, rRes] = await Promise.all([
          publicAPI.getTimetable().catch(() => ({ entries: [] })),
          publicAPI.getCourses().catch(() => ({ courses: [] })),
          publicAPI.getRooms().catch(() => ({ rooms: [] })),
        ]);
        entries = pubRes.entries || [];
        courses = cRes.courses || [];
        rooms = rRes.rooms || [];
      }

      const built = buildCatalogFromBackend({ entries, courses, rooms, users });
      setCatalog(built.catalog);
      setSessions(built.sessions);
      setAttendance(built.attendance);
      setImported({ courses: [], teachers: [], rooms: [], groups: [] });
      setHiddenTeacherIds([]);
      setUpdatedAt(new Date().toISOString());

      // Synchronize teacherId / groupId onto activeUser once catalog is built
      if (activeUser && !activeUser.guest) {
        if (activeUser.role === 'teacher') {
          const tMatch = built.catalog.teachers.find(
            (t) =>
              (activeUser.email && t.email.toLowerCase() === activeUser.email.toLowerCase()) ||
              (activeUser.name && t.name.toLowerCase() === activeUser.name.toLowerCase())
          );
          if (tMatch && tMatch.id !== activeUser.teacherId) {
            setUser((u) => (u ? { ...u, teacherId: tMatch.id } : u));
          }
        } else if (activeUser.role === 'student' && activeUser.section) {
          const gMatch = built.catalog.groups.find(
            (g) => g.label.toLowerCase() === activeUser.section.toLowerCase()
          );
          if (gMatch && gMatch.id !== activeUser.groupId) {
            setUser((u) => (u ? { ...u, groupId: gMatch.id } : u));
          }
        }
      }
    } catch (err) {
      console.warn('[AppContext] Failed to load backend data:', err.message);
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    clearLegacyState();
    let mounted = true;
    const bootstrap = async () => {
      try {
        const statusRes = await authAPI.getStatus().catch(() => null);
        if (mounted && statusRes?.success) {
          setNeedsSetup(Boolean(statusRes.needsSetup));
        }

        const token = localStorage.getItem('campusgrid.token');
        let currentUser = loadSession();
        if (token) {
          try {
            const meRes = await authAPI.getMe();
            if (meRes?.success && meRes.user) {
              currentUser = {
                ...currentUser,
                id: meRes.user._id || meRes.user.id,
                role: meRes.user.role,
                name: meRes.user.name,
                email: meRes.user.email,
                rollNo: meRes.user.rollNo || null,
                employeeId: meRes.user.employeeId || null,
                section: meRes.user.section || null,
                department: meRes.user.department || '',
                guest: false,
              };
              if (mounted) setUser(currentUser);
            }
          } catch {
            localStorage.removeItem('campusgrid.token');
            if (currentUser && !currentUser.guest) {
              currentUser = null;
              if (mounted) setUser(null);
            }
          }
        } else if (currentUser && !currentUser.guest) {
          currentUser = null;
          if (mounted) setUser(null);
        }
        await refreshData(currentUser);
      } catch {
        if (mounted) setLoadingData(false);
      }
    };
    bootstrap();
    return () => {
      mounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* -------------------------------------------------- catalogue (backend + imports) */
  const SEED = useMemo(() => ({
    ...catalog,
    courses: [...catalog.courses, ...imported.courses],
    teachers: [...catalog.teachers, ...imported.teachers].filter((t) => !hiddenTeacherIds.includes(t.id) && !t.hidden),
    rooms: [...catalog.rooms, ...imported.rooms],
    groups: [...catalog.groups, ...imported.groups],
    importedCounts: {
      courses: imported.courses.length,
      teachers: imported.teachers.length,
      rooms: imported.rooms.length,
      groups: imported.groups.length,
    },
  }), [catalog, imported, hiddenTeacherIds]);

  const lookups = useMemo(() => ({
    teachers: index(SEED.teachers),
    rooms: index(SEED.rooms),
    courses: index(SEED.courses),
    groups: index(SEED.groups),
    buildings: index(SEED.buildings),
    teachersBy: Object.fromEntries(SEED.teachers.map((t) => [t.name, t])),
    groupsBy: Object.fromEntries(SEED.groups.map((g) => [g.label, g])),
  }), [SEED]);

  useEffect(() => {
    saveSession(user);
  }, [user]);

  const commit = useCallback((next, message, tone = 'success') => {
    setSessions((prev) => {
      setHistory((h) => [...h.slice(-24), prev]);
      return typeof next === 'function' ? next(prev) : next;
    });
    setUpdatedAt(new Date().toISOString());
    if (message) push(message, tone);
  }, [push]);

  /* -------------------------------------------------------------------- auth */
  const login = useCallback(async (identifier, password) => {
    try {
      const res = await authAPI.login(identifier, password);
      if (res && res.success && res.token) {
        localStorage.setItem('campusgrid.token', res.token);
        const loggedUser = {
          id: res.user.id,
          role: res.user.role,
          name: res.user.name,
          email: res.user.email,
          rollNo: res.user.rollNo || null,
          employeeId: res.user.employeeId || null,
          section: res.user.section || null,
          department: res.user.department || '',
          teacherId: null,
          groupId: null,
          guest: false,
        };
        setUser(loggedUser);
        setNeedsSetup(false);
        await refreshData(loggedUser);
        push(`Signed in as ${loggedUser.name} (${loggedUser.role}).`, 'success');
        return true;
      }
      push(res?.error || 'Sign in failed.', 'error');
      return false;
    } catch (apiErr) {
      push(apiErr.response?.data?.error || 'Unable to sign in. Check credentials and server connection.', 'error');
      return false;
    }
  }, [push, refreshData]);

  const setupAdmin = useCallback(async ({ name, email, password, department = '' }) => {
    try {
      const res = await authAPI.setupAdmin({ name, email, password, department });
      if (res && res.success && res.token) {
        localStorage.setItem('campusgrid.token', res.token);
        const adminUser = {
          id: res.user.id,
          role: res.user.role,
          name: res.user.name,
          email: res.user.email,
          department: res.user.department || '',
          teacherId: null,
          groupId: null,
          guest: false,
        };
        setUser(adminUser);
        setNeedsSetup(false);
        await refreshData(adminUser);
        push(`Administrator account created for ${adminUser.name}.`, 'success');
        return true;
      }
      push(res?.error || 'Setup failed.', 'error');
      return false;
    } catch (err) {
      push(err.response?.data?.error || err.message, 'error');
      return false;
    }
  }, [push, refreshData]);

  const enterAsStudent = useCallback((groupId) => {
    const g = groupId ? lookups.groups[groupId] : SEED.groups[0];
    setUser({
      role: 'student',
      name: 'Public Student View',
      email: '',
      teacherId: null,
      groupId: g?.id ?? null,
      section: g?.label ?? null,
      guest: true,
    });
    push(
      g ? `Viewing public timetable â€” ${g.label}.` : 'Entered public student view.',
      'info'
    );
  }, [lookups, SEED.groups, push]);

  const setMyGroup = useCallback((groupId) => {
    setUser((u) => {
      if (!u || u.role !== 'student') return u;
      const g = lookups.groups[Number(groupId)];
      return { ...u, groupId: Number(groupId), section: g?.label || u.section };
    });
  }, [lookups.groups]);

  const logout = useCallback(() => {
    localStorage.removeItem('campusgrid.token');
    setUser(null);
  }, []);

  /* --------------------------------------------------------------- mutations */
  const tryMove = useCallback((id, patch) => {
    if (user?.role !== 'admin') return ['Only the admin can move classes.'];
    const slot = sessions.find((s) => s.id === id);
    if (!slot) return ['Class not found.'];
    const candidate = { ...slot, ...patch };
    if (patch.hour !== undefined) {
      candidate.start = `${String(Math.floor(patch.hour / 60)).padStart(2, '0')}:${String(patch.hour % 60).padStart(2, '0')}`;
      candidate.end = `${String(Math.floor((patch.hour + (toMin(slot.end) - toMin(slot.start))) / 60)).padStart(2, '0')}:${String((patch.hour + (toMin(slot.end) - toMin(slot.start))) % 60).padStart(2, '0')}`;
    }
    const issues = validatePlacement(sessions, candidate, lookups);
    if (issues.length) return issues;
    commit((prev) => prev.map((s) => (s.id === id ? { ...s, ...candidate } : s)), 'Timetable updated.');
    if (slot._id) {
      const room = lookups.rooms[candidate.roomId];
      adminAPI.updateEntry(slot._id, {
        day: candidate.day,
        startTime: candidate.start,
        endTime: candidate.end,
        roomNumber: room?.number,
      }).catch((err) => console.warn('[API] Failed to sync move:', err.message));
    }
    return [];
  }, [sessions, lookups, commit, user]);

  const staffWrite = useCallback((fn, ...args) => {
    if (user?.role !== 'admin') {
      push('Only the admin can change the timetable structure.', 'error');
      return false;
    }
    fn(...args);
    return true;
  }, [user, push]);

  const updateSession = useCallback((id, patch) => staffWrite((a, b) => {
    const existing = sessions.find((s) => s.id === a);
    commit((prev) => prev.map((s) => (s.id === a ? { ...s, ...b } : s)), 'Class updated.');
    if (existing?._id) {
      const room = b.roomId ? lookups.rooms[b.roomId] : null;
      adminAPI.updateEntry(existing._id, {
        day: b.day,
        startTime: b.start,
        endTime: b.end,
        roomNumber: room?.number,
        locked: b.locked,
      }).catch((err) => console.warn('[API] Failed to sync update:', err.message));
    }
  }, id, patch), [commit, staffWrite, sessions, lookups]);

  const removeSession = useCallback((id) => staffWrite((a) => {
    const existing = sessions.find((s) => s.id === a);
    commit((prev) => prev.filter((s) => s.id !== a), 'Class removed from the timetable.');
    if (existing?._id) {
      adminAPI.deleteEntry(existing._id).catch((err) => console.warn('[API] Failed to delete entry:', err.message));
    }
  }, id), [commit, staffWrite, sessions]);

  const addSessions = useCallback((list, message) => staffWrite((l, m) => commit((prev) => [...prev, ...l], m), list, message), [commit, staffWrite]);
  const replaceSessions = useCallback((list, message) => staffWrite((l, m) => commit(l, m), list, message), [commit, staffWrite]);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) {
        push('Nothing left to undo.', 'info');
        return h;
      }
      const prev = h[h.length - 1];
      setSessions(prev);
      setUpdatedAt(new Date().toISOString());
      push('Last change undone.', 'info');
      return h.slice(0, -1);
    });
  }, [push]);

  /** Import: apply the session list, merge new catalogue records, and persist to backend when admin. */
  const applyImport = useCallback(async ({ sessions: next, created, message, mode = 'add' }) => {
    const mergedCourses = dedupe([...catalog.courses, ...imported.courses, ...(created?.courses || [])]);
    const mergedTeachers = dedupe([...catalog.teachers, ...imported.teachers, ...(created?.teachers || [])]);
    const mergedRooms = dedupe([...catalog.rooms, ...imported.rooms, ...(created?.rooms || [])]);
    const mergedGroups = dedupe([...catalog.groups, ...imported.groups, ...(created?.groups || [])]);

    setImported((prev) => ({
      courses: dedupe([...prev.courses, ...(created?.courses || [])]),
      teachers: dedupe([...prev.teachers, ...(created?.teachers || [])]),
      rooms: dedupe([...prev.rooms, ...(created?.rooms || [])]),
      groups: dedupe([...prev.groups, ...(created?.groups || [])]),
    }));
    commit(next, message);
    const total = Object.values(created || {}).reduce((a, list) => a + list.length, 0);
    if (total) push(`${total} new record${total === 1 ? '' : 's'} added to the catalogue.`, 'info');

    if (user?.role === 'admin' && localStorage.getItem('campusgrid.token')) {
      try {
        const cMap = index(mergedCourses);
        const tMap = index(mergedTeachers);
        const rMap = index(mergedRooms);
        const gMap = index(mergedGroups);

        for (const c of (created?.courses || [])) {
          await adminAPI.createCourse({
            code: c.code,
            title: c.title,
            department: c.dept || '',
            enrollment: c.enrollment || 40,
            requiredType: c.requiredType || 'Lecture Hall',
          }).catch(() => null);
        }
        for (const r of (created?.rooms || [])) {
          await adminAPI.createRoom({
            number: r.number,
            type: r.type || 'Lecture Hall',
            capacity: r.capacity || 60,
            building: r.building || 'Main Campus',
            floor: r.floor || 1,
            projector: r.projector,
            computers: r.computers,
          }).catch(() => null);
        }

        const toSync = next.filter((s) => !s._id);
        if (mode === 'replace') {
          const oldIds = sessions.filter((s) => s._id).map((s) => s._id);
          await Promise.all(oldIds.map((oid) => adminAPI.deleteEntry(oid).catch(() => null)));
        }
        for (const s of toSync) {
          const course = cMap[s.courseId];
          const teacher = tMap[s.teacherId];
          const room = rMap[s.roomId];
          const section = (s.groupIds || []).map((gid) => gMap[gid]?.label).filter(Boolean).join(' + ') || 'General';
          if (!course || !teacher || !room) continue;
          await adminAPI.createEntry({
            courseCode: course.code,
            courseTitle: course.title,
            teacherName: teacher.name,
            teacherEmail: teacher.email,
            roomNumber: room.number,
            day: s.day,
            startTime: s.start,
            endTime: s.end,
            section,
            sessionType: s.kind === 'Lab' ? 'Practical' : (s.kind || 'Theory'),
          }).catch(() => null);
        }
        await refreshData(user);
      } catch (err) {
        console.warn('[API] Import persistence warning:', err.message);
      }
    }
  }, [catalog, imported, commit, push, user, sessions, refreshData]);

  /* --------------------------------------------------- absences, cover, notices */
  const buildNotices = useCallback((teacherId, day, reason = '', existing = null) => {
    const teacher = lookups.teachers[teacherId];
    const sub = (sessionId) => substitutions.find((x) => x.sessionId === sessionId);
    return sessions
      .filter((s) => s.teacherId === teacherId && s.day === day)
      .sort((a, b) => toMin(a.start) - toMin(b.start))
      .map((s) => {
        const course = lookups.courses[s.courseId];
        const room = lookups.rooms[s.roomId];
        const cover = sub(s.id);
        const coverTeacher = cover ? lookups.teachers[cover.teacherId] : null;
        const prior = existing?.find((n) => n.sessionId === s.id);
        return {
          id: prior?.id ?? ++noticeId.current,
          createdAt: prior?.createdAt ?? new Date().toISOString(),
          sessionId: s.id,
          day,
          start: s.start,
          end: s.end,
          courseCode: course?.code,
          courseTitle: course?.title,
          roomNumber: room?.number,
          groupIds: [...(s.groupIds || [])],
          groupLabels: (s.groupIds || []).map((g) => lookups.groups[g]?.label).filter(Boolean),
          teacherId,
          teacherName: teacher?.name,
          substituteId: cover?.teacherId ?? null,
          substituteName: coverTeacher?.name ?? null,
          reason: reason || prior?.reason || 'Not available',
          status: prior?.status === 'delivered' ? 'delivered' : (prior?.status ?? 'queued'),
          channel: prior?.channel ?? 'app',
        };
      });
  }, [sessions, substitutions, lookups]);

  const queueNotices = useCallback((list, { autoSend = true } = {}) => {
    if (!list.length) return 0;
    setNotices((prev) => {
      const ids = new Set(list.map((n) => n.sessionId));
      const unaffected = prev.filter((n) => !(n.day === list[0].day && ids.has(n.sessionId)));
      return [...list, ...unaffected];
    });
    if (autoSend) {
      setTimeout(() => setNotices((prev) => prev.map((n) => (list.some((x) => x.id === n.id) && n.status === 'queued' ? { ...n, status: 'sent' } : n))), 700);
      setTimeout(() => setNotices((prev) => prev.map((n) => (list.some((x) => x.id === n.id) ? { ...n, status: 'delivered' } : n))), 2200);
    }
    return list.length;
  }, []);

  const setAbsence = useCallback((teacherId, day, reason = 'Not available') => {
    if (user?.role === 'student') { push('Students have a read-only view.', 'error'); return; }
    if (user?.role === 'teacher' && teacherId !== user.teacherId) { push('You can only report your own absence.', 'error'); return; }
    setAbsences((a) => [...a.filter((x) => !(x.teacherId === teacherId && x.day === day)), { teacherId, day, reason }]);
    const list = buildNotices(teacherId, day, reason);
    queueNotices(list);
    const sections = new Set(list.flatMap((n) => n.groupIds));
    push(
      `${lookups.teachers[teacherId]?.name || 'Teacher'} marked unavailable on ${day}.`,
      list.length ? 'warning' : 'info',
      list.length ? `${list.length} class${list.length === 1 ? '' : 'es'} affected â€” notices sent to ${sections.size} section${sections.size === 1 ? '' : 's'}.` : 'No classes scheduled that day.'
    );
  }, [lookups, buildNotices, queueNotices, push, user]);

  const clearAbsence = useCallback((teacherId, day) => {
    setAbsences((a) => a.filter((x) => !(x.teacherId === teacherId && x.day === day)));
    setSubstitutions((s) => s.filter((x) => !(x.forTeacherId === teacherId && x.day === day)));
    setNotices((n) => n.map((x) => (x.teacherId === teacherId && x.day === day ? { ...x, status: 'cancelled', reason: 'Teacher available again' } : x)));
    push('Absence cleared â€” students notified that classes are back on.', 'info');
  }, [push]);

  const assignSubstitute = useCallback((slot, teacherId) => {
    if (user?.role === 'student') { push('Students have a read-only view.', 'error'); return; }
    setSubstitutions((s) => [...s.filter((x) => x.sessionId !== slot.id), { sessionId: slot.id, teacherId, forTeacherId: slot.teacherId, day: slot.day }]);
    const coverName = lookups.teachers[teacherId]?.name;
    setNotices((prev) => prev.map((n) => (n.sessionId === slot.id ? { ...n, substituteId: teacherId, substituteName: coverName, status: 'queued', channel: 'app' } : n)));
    setTimeout(() => setNotices((prev) => prev.map((n) => (n.sessionId === slot.id ? { ...n, status: 'delivered' } : n))), 1600);
    push(`${coverName} will cover ${lookups.courses[slot.courseId]?.code} on ${slot.day}.`, 'success', 'Students received an updated message with the substituteâ€™s name.');
  }, [lookups, push, user]);

  const clearSubstitute = useCallback((sessionId) => {
    if (user?.role === 'student') return;
    setSubstitutions((s) => s.filter((x) => x.sessionId !== sessionId));
  }, [user]);

  const sendNotice = useCallback((id) => {
    setNotices((prev) => prev.map((n) => (n.id === id ? { ...n, status: 'sent', channel: n.channel || 'app' } : n)));
    setTimeout(() => setNotices((prev) => prev.map((n) => (n.id === id ? { ...n, status: 'delivered' } : n))), 1200);
  }, []);

  const sendAllQueued = useCallback(() => {
    const queued = notices.filter((n) => n.status === 'queued');
    queued.forEach((n, i) => setTimeout(() => sendNotice(n.id), i * 120));
    if (queued.length) push(`Sending ${queued.length} student notice${queued.length === 1 ? '' : 's'}.`);
    return queued.length;
  }, [notices, sendNotice, push]);

  const setChannel = useCallback((id, channel) => setNotices((prev) => prev.map((n) => (n.id === id ? { ...n, channel } : n))), []);
  const clearNotices = useCallback(() => { setNotices([]); setReadIds([]); push('Notice log cleared.', 'info'); }, [push]);
  const markNoticesRead = useCallback((ids = []) => {
    setReadIds((prev) => [...new Set([...prev, ...ids])]);
  }, []);

  const resetAll = useCallback(async () => {
    clearLegacyState();
    setAbsences([]);
    setSubstitutions([]);
    setNotices([]);
    setReadIds([]);
    setHistory([]);
    await refreshData(user);
    push('Reloaded latest data from the server.', 'info');
  }, [push, refreshData, user]);

  /* ------------------------------------------------- class lifecycle (attendance) */
  const setSlotState = useCallback((sessionId, status, extra = {}) => {
    const { status: _ignored, ...rest } = extra;
    setAttendance((prev) => ({
      ...prev,
      [sessionId]: { ...(prev[sessionId] || {}), ...rest, status, at: new Date().toISOString(), by: user?.name || 'staff' },
    }));
  }, [user]);

  const slotOf = (id) => sessions.find((s) => s.id === id);
  const guardClass = (id) => {
    if (!user) { push('Sign in first.', 'error'); return 'auth'; }
    if (user.role === 'student') { push('Students have a read-only view â€” nothing can be changed here.', 'error'); return 'readonly'; }
    const slot = slotOf(id);
    if (!slot) { push('That class is no longer in the timetable.', 'error'); return 'missing'; }
    if (user.role === 'teacher' && slot.teacherId !== user.teacherId) { push('That is not one of your classes.', 'error'); return 'foreign'; }
    return null;
  };

  const startClass = useCallback((sessionId) => {
    if (guardClass(sessionId)) return false;
    setSlotState(sessionId, 'started');
    const s = slotOf(sessionId);
    if (s?._id) teacherAPI.updateClassStatus(s._id, { status: 'started' }).catch(() => null);
    push(
      `${lookups.courses[s.courseId]?.code} started at ${clock.time} â€” ${lookups.rooms[s.roomId]?.number}.`,
      'success',
      `Marked by ${user.name}. It counts as taken once ${s.end} passes.`
    );
    return true;
  }, [guardClass, setSlotState, lookups, clock.time, push, user, sessions]);

  const finishClass = useCallback((sessionId) => {
    if (guardClass(sessionId)) return false;
    setSlotState(sessionId, 'taken');
    const s = slotOf(sessionId);
    if (s?._id) teacherAPI.updateClassStatus(s._id, { status: 'taken' }).catch(() => null);
    push(`${lookups.courses[s.courseId]?.code} marked as taken.`, 'success');
    return true;
  }, [guardClass, setSlotState, lookups, push, sessions]);

  const markNotHeld = useCallback((sessionId, reason = 'Class not held â€” teacher on leave') => {
    if (guardClass(sessionId)) return false;
    const s = slotOf(sessionId);
    if (!s) return false;
    setSlotState(sessionId, 'not-held', { reason });
    if (s._id) teacherAPI.updateClassStatus(s._id, { status: 'not-held', reason }).catch(() => null);
    const course = lookups.courses[s.courseId];
    const groupLabels = (s.groupIds || []).map((g) => lookups.groups[g]?.label).filter(Boolean);
    const notice = {
      id: ++noticeId.current,
      sessionId: s.id,
      day: s.day,
      start: s.start,
      end: s.end,
      courseCode: course?.code || '',
      courseTitle: course?.title || '',
      roomNumber: lookups.rooms[s.roomId]?.number || '',
      groupIds: s.groupIds || [],
      groupLabels,
      teacherName: lookups.teachers[s.teacherId]?.name || user.name,
      substituteId: null,
      substituteName: null,
      reason,
      status: 'queued',
      channel: 'app',
      createdAt: new Date().toISOString(),
    };
    setNotices((prev) => [notice, ...prev.filter((n) => n.sessionId !== s.id)]);
    setTimeout(() => setNotices((prev) => prev.map((n) => (n.id === notice.id ? { ...n, status: 'sent' } : n))), 700);
    setTimeout(() => setNotices((prev) => prev.map((n) => (n.id === notice.id ? { ...n, status: 'delivered' } : n))), 2200);
    push(
      `${course?.code} marked not held â€” ${lookups.rooms[s.roomId]?.number} is free at ${s.start}.`,
      'warning',
      `${groupLabels.length} section${groupLabels.length === 1 ? '' : 's'} told the class is off and will be re-arranged.`
    );
    return true;
  }, [guardClass, setSlotState, lookups, push, user, sessions]);

  const clearAttendance = useCallback((sessionId) => {
    if (guardClass(sessionId)) return false;
    const s = slotOf(sessionId);
    if (s?._id) teacherAPI.updateClassStatus(s._id, { status: 'scheduled' }).catch(() => null);
    setAttendance((prev) => {
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
    push('Class state cleared.', 'info');
    return true;
  }, [guardClass, push, sessions]);

  /* ------------------------------------------------------- teacher management */
  const addTeacher = useCallback(async (draft) => {
    if (user?.role !== 'admin') { push('Only the admin can add teachers.', 'error'); return null; }
    const name = (draft.name || '').trim();
    const email = (draft.email || '').trim();
    const password = draft.password || '';
    if (!name || !email || !password) {
      push('Name, email, and password are required to create a teacher account.', 'error');
      return null;
    }
    try {
      const res = await adminAPI.createUser({
        name,
        email,
        password,
        role: 'teacher',
        department: draft.dept || '',
        employeeId: draft.employeeId || undefined,
      });
      if (res.success) {
        await refreshData(user);
        push(`${name} added to the staff.`, 'success');
        return res.user;
      }
    } catch (err) {
      push(err.response?.data?.error || err.message, 'error');
    }
    return null;
  }, [user, push, refreshData]);

  const removeTeacher = useCallback(async (teacherId) => {
    if (user?.role !== 'admin') { push('Only the admin can remove teachers.', 'error'); return false; }
    const t = lookups.teachers[teacherId];
    if (!t) return false;
    if (t._id) {
      try {
        await adminAPI.deleteUser(t._id);
      } catch (err) {
        push(err.response?.data?.error || err.message, 'error');
        return false;
      }
    }
    const mine = sessions.filter((s) => s.teacherId === teacherId);
    setImported((prev) => ({ ...prev, teachers: prev.teachers.filter((x) => x.id !== teacherId) }));
    setHiddenTeacherIds((prev) => [...new Set([...prev, teacherId])]);
    if (mine.length) {
      commit(
        (prev) => prev.map((s) => (s.teacherId === teacherId ? { ...s, teacherId: null, needsStaff: true } : s)),
        `${t.name} removed â€” ${mine.length} class${mine.length === 1 ? '' : 'es'} now need a teacher.`,
        'warning'
      );
      setAttendance((prev) => {
        const next = { ...prev };
        for (const s of mine) next[s.id] = { ...(next[s.id] || {}), status: 'needs-staff', reason: 'Teacher removed', at: new Date().toISOString(), by: user.name };
        return next;
      });
    } else {
      push(`${t.name} removed from the staff list.`, 'success');
    }
    return true;
  }, [user, lookups, sessions, commit, push]);

  /* ----------------------------------------------------------------- derived */
  const now = useMemo(() => campusNow(clock), [clock]);

  const can = useMemo(() => ({
    editTimetable: user?.role === 'admin',
    manageTeachers: user?.role === 'admin',
    plan: user?.role === 'admin',
    importFiles: user?.role === 'admin',
    markAbsence: user?.role === 'admin' || user?.role === 'teacher',
    classActions: user?.role === 'admin' || user?.role === 'teacher',
    readOnly: !user || user?.role === 'student',
  }), [user]);

  const scopeSessions = useMemo(() => {
    if (user?.role === 'teacher' && user.teacherId) {
      return sessions.filter((s) => s.teacherId === user.teacherId || substitutions.some((x) => x.sessionId === s.id && x.teacherId === user.teacherId));
    }
    if (user?.role === 'student' && user.groupId) {
      return sessions.filter((s) => s.groupIds?.includes(user.groupId));
    }
    return sessions;
  }, [sessions, user, substitutions]);

  const occupied = useMemo(() => sessions.filter((x) => attendance[x.id]?.status !== 'not-held'), [sessions, attendance]);
  const conflicts = useMemo(
    () => findConflicts(scopeSessions.filter((x) => attendance[x.id]?.status !== 'not-held'), lookups),
    [scopeSessions, attendance, lookups]
  );

  const slotState = useCallback((s) => {
    const rec = attendance[s.id];
    if (!rec) {
      if (s.day === now.day && now.minutes >= toMin(s.end)) return { key: 'missed', label: 'not confirmed', tone: 'ink' };
      if (s.day === now.day && toMin(s.start) <= now.minutes && now.minutes < toMin(s.end)) return { key: 'running', label: 'in progress', tone: 'info' };
      return { key: 'scheduled', label: 'scheduled', tone: 'ink' };
    }
    if (rec.status === 'started' && (s.day !== now.day || now.minutes >= toMin(s.end))) return { key: 'taken', label: 'taken', tone: 'free' };
    if (rec.status === 'started') return { key: 'started', label: 'started', tone: 'info' };
    if (rec.status === 'taken') return { key: 'taken', label: 'taken', tone: 'free' };
    if (rec.status === 'not-held') return { key: 'not-held', label: 'not held Â· room free', tone: 'busy' };
    if (rec.status === 'needs-staff') return { key: 'needs-staff', label: 'needs a teacher', tone: 'hold' };
    return { key: rec.status, label: rec.status, tone: 'ink' };
  }, [attendance, now]);

  const needsArranging = useMemo(() => sessions
    .filter((s) => ['not-held', 'needs-staff'].includes(attendance[s.id]?.status) || (s.needsStaff && !s.teacherId))
    .map((s) => ({ session: s, reason: attendance[s.id]?.reason || (s.needsStaff ? 'No teacher assigned' : 'Not held') })),
    [sessions, attendance]);

  const live = useMemo(() => {
    const mine = (s) => s.day === now.day && toMin(s.start) <= now.minutes && now.minutes < toMin(s.end) && attendance[s.id]?.status !== 'not-held';
    const soon = (s) => s.day === now.day && toMin(s.start) > now.minutes && toMin(s.start) - now.minutes <= 60 && attendance[s.id]?.status !== 'not-held';
    return {
      inProgress: sessions.filter(mine),
      upNext: sessions.filter(soon).sort((a, b) => toMin(a.start) - toMin(b.start)),
    };
  }, [sessions, now, attendance]);

  const liveMine = useMemo(() => {
    const ids = new Set(scopeSessions.map((s) => s.id));
    return {
      inProgress: live.inProgress.filter((s) => ids.has(s.id)),
      upNext: live.upNext.filter((s) => ids.has(s.id)),
    };
  }, [live, scopeSessions]);

  const availabilityToday = useMemo(() => {
    const day = now.day;
    return SEED.teachers.map((t) => {
      const today = sessions.filter((s) => s.teacherId === t.id && s.day === day)
        .filter((s) => attendance[s.id]?.status !== 'not-held');
      const away = absences.find((a) => a.teacherId === t.id && a.day === day);
      const covering = substitutions.filter((x) => x.day === day && x.teacherId === t.id).length;
      const teachingNow = today.some((s) => toMin(s.start) <= now.minutes && now.minutes < toMin(s.end));
      const next = today.filter((s) => toMin(s.start) > now.minutes).sort((a, b) => toMin(a.start) - toMin(b.start))[0];
      const status = away ? 'away' : covering ? 'covering' : teachingNow ? 'teaching' : next ? 'free-then-class' : 'free';
      return { teacher: t, classes: today.length, next, covering, away, status };
    }).sort((a, b) => a.teacher.name.localeCompare(b.teacher.name));
  }, [SEED.teachers, sessions, now, absences, substitutions, attendance]);

  const myNotices = useMemo(() => {
    if (user?.role === 'student' && user.groupId) return notices.filter((n) => n.groupIds?.includes(user.groupId));
    if (user?.role === 'teacher' && user.teacherId) {
      const own = new Set(sessions.filter((s) => s.teacherId === user.teacherId).map((s) => s.id));
      return notices.filter((n) => n.substituteId === user.teacherId || own.has(n.sessionId));
    }
    return notices;
  }, [notices, user, sessions]);

  const notifications = useMemo(() => {
    const out = [];
    for (const c of conflicts) out.push({ id: `c${c.type}${c.a.id}${c.b?.id ?? ''}`, tone: c.severity === 'high' ? 'busy' : 'hold', title: c.type === 'teacher' ? 'Teacher double-booked' : c.type === 'room' ? 'Room double-booked' : c.type === 'group' ? 'Section clash' : c.type === 'capacity' ? 'Room too small' : 'Room type', body: c.message, day: c.day, slot: c.a });
    for (const n of notices.filter((x) => x.status === 'queued')) {
      out.push({ id: `n${n.id}`, tone: 'hold', title: `Notice waiting to send Â· ${n.courseCode}`, body: `${n.teacherName} is unavailable ${n.day} ${n.start}. ${n.groupLabels.join(', ')} will be messaged.` });
    }
    for (const a of absences) {
      const list = sessions.filter((s) => s.teacherId === a.teacherId && s.day === a.day);
      const covered = list.filter((s) => substitutions.some((x) => x.sessionId === s.id)).length;
      if (list.length) out.push({ id: `a${a.teacherId}${a.day}`, tone: covered === list.length ? 'free' : 'busy', title: 'Absence needs cover', body: `${list.length - covered} of ${list.length} classes on ${a.day} still uncovered for ${lookups.teachers[a.teacherId]?.name}.`, day: a.day });
    }
    for (const s of liveMine.inProgress) {
      const late = now.minutes - toMin(s.start) >= 10;
      if (late) out.push({ id: `u${s.id}`, tone: 'hold', title: 'Unattended room', body: `${lookups.rooms[s.roomId]?.number} Â· ${lookups.courses[s.courseId]?.code} started ${now.minutes - toMin(s.start)} min ago with no check-in on record.`, slot: s });
    }
    for (const t of SEED.teachers) {
      const hrs = sessions.filter((s) => s.teacherId === t.id).reduce((a, s) => a + durationHrs(s), 0);
      if (hrs > t.maxHours) out.push({ id: `o${t.id}`, tone: 'hold', title: 'Teacher over weekly cap', body: `${t.name} is at ${hrs}h of a ${t.maxHours}h weekly cap.` });
    }
    return out;
  }, [conflicts, notices, absences, substitutions, sessions, liveMine, now, lookups, SEED.teachers]);

  const value = {
    SEED,
    lookups,
    user,
    needsSetup,
    loadingData,
    sessions,
    scopeSessions,
    occupied,
    absences,
    substitutions,
    notices,
    myNotices,
    readIds,
    imported,
    clock,
    now,
    live,
    liveMine,
    conflicts,
    notifications,
    toasts,
    updatedAt,
    attendance,
    slotState,
    needsArranging,
    availabilityToday,
    can,
    canUndo: history.length > 0,
    refreshData,
    login,
    setupAdmin,
    enterAsStudent,
    setMyGroup,
    logout,
    tryMove,
    updateSession,
    removeSession,
    addSessions,
    replaceSessions,
    applyImport,
    undo,
    addTeacher,
    removeTeacher,
    startClass,
    finishClass,
    markNotHeld,
    clearAttendance,
    setAbsence,
    clearAbsence,
    assignSubstitute,
    clearSubstitute,
    sendNotice,
    sendAllQueued,
    setChannel,
    clearNotices,
    queueNotices,
    markNoticesRead,
    resetAll,
    setClock,
    setToasts,
    role: user?.role ?? 'guest',
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const dedupe = (list) => {
  const seen = new Set();
  return list.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)));
};
