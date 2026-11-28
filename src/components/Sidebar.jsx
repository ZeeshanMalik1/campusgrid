'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, CalendarRange, TriangleAlert, DoorOpen, Users, GraduationCap, UserCheck,
  Upload, Sparkles, Settings, LogOut, Radio, PanelLeftClose, PanelLeftOpen, MessageSquare, Eye, X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { cls, Avatar } from './ui.jsx';

const NAV = [
  { section: 'Overview', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'teacher', 'student'] },
    { to: '/timetable', label: 'Timetable', icon: CalendarRange, roles: ['admin', 'teacher', 'student'] },
    { to: '/student/portal', label: 'My Timetable & Clashes', icon: Sparkles, roles: ['student', 'admin'] },
    { to: '/conflicts', label: 'Clashes & arranging', icon: TriangleAlert, roles: ['admin', 'teacher'],
      badge: (a) => (a.conflicts.filter((c) => c.severity === 'high').length + a.needsArranging.length) || null },
  ]},
  { section: 'Public', items: [
    { to: '/public', label: 'Public Portal (no sign-in)', icon: Eye, roles: ['admin', 'teacher', 'student'] },
  ]},
  { section: 'Resources', items: [
    { to: '/rooms', label: 'Rooms & Labs', icon: DoorOpen, roles: ['admin', 'teacher', 'student'] },
    { to: '/availability', label: 'Staff Availability', icon: UserCheck, roles: ['admin', 'teacher', 'student'],
      badge: (a) => a.availabilityToday.filter((x) => x.status === 'away').length || null },
    { to: '/teachers', label: 'Teachers', icon: Users, roles: ['admin', 'teacher', 'student'] },
    { to: '/groups', label: 'Class Groups', icon: GraduationCap, roles: ['admin', 'teacher', 'student'] },
  ]},
  { section: 'Operations', items: [
    { to: '/live', label: 'Live Campus', icon: Radio, roles: ['admin', 'teacher', 'student'] },
    { to: '/teacher/messages', label: 'Class Messages', icon: MessageSquare, roles: ['teacher', 'admin'] },
    { to: '/notices', label: 'My Messages', icon: MessageSquare, roles: ['student'],
      badge: (a) => a.myNotices.filter((n) => !a.readIds.includes(n.id)).length || null },
    { to: '/notices', label: 'Student Notices', icon: MessageSquare, roles: ['admin', 'teacher'],
      badge: (a) => a.notices.filter((n) => n.status === 'queued').length || null },
    { to: '/substitutes', label: 'Absence Cover', icon: UserCheck, roles: ['admin'], badge: (a) => a.absences.length || null },
  ]},
  { section: 'Admin only', items: [
    { to: '/admin/users', label: 'Manage Users', icon: Users, roles: ['admin'] },
    { to: '/import', label: 'Import Timetable', icon: Upload, roles: ['admin'] },
    { to: '/planner', label: 'AI Planner', icon: Sparkles, roles: ['admin'] },
    { to: '/settings', label: 'Settings & Accounts', icon: Settings, roles: ['admin'] },
  ]},
];

export default function Sidebar({ mobileOpen = false, onCloseMobile }) {
  const app = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem('campusgrid.sidebar') === 'mini') setCollapsed(true);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('campusgrid.sidebar', collapsed ? 'mini' : 'full');
    } catch { /* ignore */ }
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  const role = app.role;
  const highConflicts = app.conflicts.filter((c) => c.severity === 'high').length;
  const isMini = collapsed && !mobileOpen;

  return (
    <>
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={cls(
          'no-print fixed inset-y-0 left-0 z-50 flex h-full shrink-0 flex-col text-white transition-[transform,width] duration-200 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0 shadow-pop' : '-translate-x-full',
          isMini ? 'w-[76px]' : 'w-[264px]'
        )}
        style={{ background: 'linear-gradient(180deg, rgb(var(--side-a)) 0%, rgb(var(--side-b)) 100%)' }}
      >
        {/* brand */}
        <div className={cls('flex items-center gap-2.5 pb-3 pt-4', isMini ? 'flex-col justify-center gap-2 px-0' : 'px-3')}>
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.14] font-display text-lg font-bold ring-1 ring-white/10">C</div>
          {!isMini && (
            <div className="min-w-0 flex-1">
              <p className="font-display text-[15px] font-bold leading-tight">CampusGrid</p>
              <p className="truncate text-[11px] text-white/60">Timetable · Space Ops</p>
            </div>
          )}
          <button
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-md p-1.5 text-white/55 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={16} />}
          </button>
          <button
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="rounded-md p-1.5 text-white/65 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X size={17} />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-2 pb-4">
          {NAV.map((group) => {
            const items = group.items.filter((i) => i.roles.includes(role));
            if (!items.length) return null;
            return (
              <div key={group.section}>
                {!isMini && <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/45">{group.section}</p>}
                <div className="space-y-0.5">
                  {items.map(({ to, label, icon: Icon, badge }) => {
                    const count = badge ? badge(app) : null;
                    const isActive = to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`);
                    return (
                      <Link
                        key={to}
                        href={to}
                        onClick={() => onCloseMobile?.()}
                        title={isMini ? label : undefined}
                        className={cls('side-link', isMini && 'justify-center px-0', isActive && 'side-link-active')}
                      >
                        <span className="relative">
                          <Icon size={17} />
                          {isMini && count ? <span className="absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full bg-busy ring-2 ring-[rgb(var(--side-a))]" /> : null}
                        </span>
                        {!isMini && (
                          <>
                            <span className="flex-1 truncate">{label}</span>
                            {count ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-busy px-1.5 text-[10px] font-bold text-white">{count}</span> : null}
                          </>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* status + user */}
        <div className={cls('border-t border-white/10 p-3', isMini && 'px-2')}>
          {!isMini && (
            <div className="mb-3 rounded-lg bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/45">System</span>
                <span className={cls('chip !py-0', highConflicts ? 'tone-busy' : 'tone-free')}>
                  <span className={cls('h-1.5 w-1.5 rounded-full', highConflicts ? 'bg-busy' : 'bg-free')} />
                  {highConflicts ? `${highConflicts} clash` : 'healthy'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-white/70">{app.sessions.length} sessions · {app.lookups ? Object.keys(app.lookups.rooms).length : 0} rooms</p>
            </div>
          )}

          {!isMini && app.role === 'student' && (
            <>
              <p className="mb-2 flex items-start gap-1.5 rounded-lg bg-free-tint/15 px-2.5 py-2 text-[10.5px] leading-snug text-white/75 ring-1 ring-white/10">
                <Eye size={12} className="mt-px shrink-0" /> Student view — you can look and switch your section, nothing else can be changed.
              </p>
              <div className="mb-2 rounded-lg bg-white/[0.06] px-2.5 py-2 ring-1 ring-white/10">
                <label className="mb-1 block text-[9.5px] font-bold uppercase tracking-wider text-white/45">My section</label>
                <select value={app.user?.groupId || ''} onChange={(e) => app.setMyGroup(e.target.value)}
                  className="w-full rounded-md border border-white/15 bg-transparent px-1.5 py-1 text-[11.5px] font-semibold text-white/90 outline-none">
                  {app.SEED.groups.map((g) => <option key={g.id} value={g.id} className="text-ink">{g.label}</option>)}
                </select>
              </div>
            </>
          )}
          <div className={cls('flex items-center gap-2.5 rounded-lg bg-white/[0.06] py-2 ring-1 ring-white/10', isMini ? 'justify-center px-0' : 'px-2.5')}>
            <Avatar name={app.user?.name || 'Guest User'} size={isMini ? 30 : 32} tone={role === 'admin' ? 'info' : role === 'teacher' ? 'hold' : 'free'} />
            {!isMini && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight">{app.user?.name}</p>
                <p className="truncate text-[11px] text-white/65">
                  {app.role === 'admin' ? 'Administrator · full control'
                    : app.role === 'teacher' ? 'Teaching staff · own classes'
                      : 'Student · read-only'}
                </p>
              </div>
            )}
          </div>
          <button
            onClick={() => { onCloseMobile?.(); app.logout(); router.push('/signin'); }}
            title={app.role === 'student' ? 'Leave the student view' : 'Sign out'}
            className={cls('side-link mt-1 w-full', isMini && 'justify-center px-0')}
          >
            <LogOut size={15} /> {!isMini && (app.role === 'student' ? 'Leave student view' : 'Sign out')}
          </button>
        </div>
      </aside>
    </>
  );
}
