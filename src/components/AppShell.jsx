'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { Button, Card, Toasts } from './ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { applyTheme, watchSystemTheme } from '../lib/theme.js';
import SignInPage from '../app/signin/page.jsx';

const TITLES = {
  '/': ['Dashboard', 'Live timetable & space overview'],
  '/timetable': ['Timetable', 'Weekly grid with clash-checked drag & drop'],
  '/conflicts': ['Solver & Conflicts', 'Every hard-constraint violation found in the current plan'],
  '/rooms': ['Rooms & Labs', 'Capacity, equipment and live occupancy'],
  '/teachers': ['Teachers', 'Weekly load, subjects and duty status'],
  '/groups': ['Class Groups', 'Every section in the department, with weekly load and clashes'],
  '/live': ['Live campus', 'Who is teaching where, right now'],
  '/notices': ['Student notices', 'Absence messages sent to every affected section'],
  '/availability': ['Staff availability', 'Who is teaching, who is free and who is away today'],
  '/substitutes': ['Absence cover', 'Mark a teacher away and rank the best stand-ins'],
  '/import': ['Import timetable', 'Any file — PDF, Excel, CSV, JSON, Word or calendar'],
  '/planner': ['AI planner', 'Re-solve the week from scratch with the constraint engine'],
  '/settings': ['Settings', 'Appearance, database & session controls'],
  '/admin/users': ['User Management', 'Add, edit and manage teachers and students'],
  '/student/portal': ['Student Timetable & Clashes', 'Upload schedule, extract classes, and highlight conflicts'],
  '/teacher/messages': ['Class Messaging', 'Send announcements and direct messages to assigned classes'],
  '/public': ['Public Portal', 'Read-only access to published timetables, courses and rooms — no sign-in'],
};

const ADMIN_ONLY = ['/import', '/planner', '/settings', '/substitutes', '/admin/users'];

function NotAllowed({ path }) {
  const app = useApp();
  const router = useRouter();
  return (
    <Card className="mx-auto mt-6 max-w-xl p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-busy-tint text-busy-ink"><ShieldAlert size={18} /></span>
        <div>
          <p className="font-display text-[17px] font-bold">Admin only — {TITLES[path]?.[0] || 'this page'}</p>
          <p className="mt-1 text-[13px] text-ink-soft">
            You are signed in as <strong className="font-semibold">{app.user?.name}</strong> ({app.role}).
            {app.role === 'student'
              ? ' Students can view the timetable, rooms, teachers, availability and their own messages — nothing can be changed from a student view.'
              : ' Teachers can see their own classes and mark them started, taken, not held or absent. Everything else stays with the admin.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => router.push('/')}>Back to dashboard</Button>
            <Button size="sm" variant="ghost" onClick={() => router.push('/timetable')}>My timetable</Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function AppShell({ children }) {
  const app = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    applyTheme();
    return watchSystemTheme();
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (mounted && app.user && pathname === '/signin') {
      router.replace('/');
    }
  }, [mounted, app.user, pathname, router]);

  if (!mounted) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-paper text-ink-soft">
        <p className="text-sm font-semibold">Loading CampusGrid…</p>
      </div>
    );
  }

  if (!app.user) {
    if (pathname === '/public') {
      const [pubTitle, pubSub] = TITLES['/public'];
      return (
        <div className="flex h-[100dvh] flex-col overflow-hidden bg-paper text-ink">
          <header className="no-print flex items-center justify-between gap-3 border-b border-paper-line bg-paper-raised px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-spruce font-display text-lg font-bold text-white">C</div>
              <div className="min-w-0">
                <p className="truncate font-display text-[15px] font-bold leading-tight">{pubTitle}</p>
                <p className="hidden truncate text-[11px] text-ink-soft sm:block">{pubSub}</p>
              </div>
            </div>
            <Button size="sm" icon={ShieldAlert} onClick={() => router.push('/signin')}>Sign In</Button>
          </header>
          <main className="print-full flex-1 overflow-y-auto px-3 py-4 sm:px-5">
            <ErrorBoundary>
              <div className="animate-fade-in mx-auto w-full max-w-[1280px]">{children}</div>
            </ErrorBoundary>
          </main>
          <Toasts
            toasts={app.toasts}
            onClose={(id) => app.setToasts((t) => t.filter((x) => x.id !== id))}
          />
        </div>
      );
    }
    return (
      <>
        <SignInPage />
        <Toasts toasts={app.toasts} onClose={(id) => app.setToasts((t) => t.filter((x) => x.id !== id))} />
      </>
    );
  }

  const guarded = ADMIN_ONLY.includes(pathname) && app.role !== 'admin';
  const [title, subtitle] = TITLES[pathname] || TITLES['/'];

  return (
    <div className="flex h-[100dvh] overflow-hidden">
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar title={title} subtitle={subtitle} onOpenMobile={() => setMobileNavOpen(true)} />
        <main className="print-full flex-1 overflow-y-auto px-3 py-3 sm:px-4 sm:py-4 lg:px-5">
          <ErrorBoundary>
            <div key={pathname} className="animate-fade-in mx-auto w-full max-w-[1560px]">
              {guarded ? <NotAllowed path={pathname} /> : children}
            </div>
          </ErrorBoundary>
        </main>
      </div>
      <Toasts
        toasts={app.toasts}
        onClose={(id) => app.setToasts((t) => t.filter((x) => x.id !== id))}
        onUndo={app.undo}
        canUndo={app.canUndo}
      />
    </div>
  );
}
