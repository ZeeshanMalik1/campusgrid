'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarRange, DoorOpen, Sparkles, TriangleAlert, KeyRound, Mail, ArrowRight, ShieldCheck,
  UserPlus, Eye, User, Building2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Button, Chip, Alert } from '@/components/ui.jsx';
import { ThemeToggle } from '@/components/TopBar.jsx';

export default function SignIn() {
  const app = useApp();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupDepartment, setSetupDepartment] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const ok = await app.login(identifier, password);
    setBusy(false);
    if (ok) router.push('/');
  };

  const submitSetup = async (e) => {
    e.preventDefault();
    setBusy(true);
    const ok = await app.setupAdmin({
      name: setupName,
      email: setupEmail,
      password: setupPassword,
      department: setupDepartment,
    });
    setBusy(false);
    if (ok) router.push('/');
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.06fr_1fr]">
      {/* brand panel */}
      <section
        className="relative flex flex-col justify-between overflow-hidden px-7 py-9 text-white lg:px-14"
        style={{ background: 'linear-gradient(160deg, rgb(var(--side-a)) 0%, rgb(var(--side-b)) 100%)' }}
      >
        <div className="pointer-events-none absolute -right-24 top-10 h-80 w-80 rounded-full bg-white/[0.06] blur-3xl" />
        <div className="pointer-events-none absolute -left-20 bottom-0 h-72 w-72 rounded-full bg-spruce/20 blur-3xl" />

        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.14] font-display text-xl font-bold ring-1 ring-white/15">C</div>
            <div>
              <p className="font-display text-lg font-bold leading-tight">CampusGrid</p>
              <p className="text-[11px] text-white/55">Timetable &amp; Spatial Management</p>
            </div>
          </div>
          <div className="hidden lg:block"><ThemeToggle /></div>
        </div>

        <div className="relative max-w-xl py-10">
          <Chip className="!bg-white/10 !text-white/80" dot>Academic Timetable Operations</Chip>
          <h1 className="mt-3 font-display text-[32px] font-bold leading-[1.15] lg:text-[40px]">
            Plan, clash-check, and publish your campus timetable.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-white/70">
            Import schedules from CSV, Excel, or PDF, manage faculty and student accounts, detect time and room
            conflicts automatically, and share live updates across the department.
          </p>

          <div className="mt-7 grid gap-2 sm:grid-cols-2">
            {[
              [CalendarRange, 'Clash-checked drag & drop across the week'],
              [TriangleAlert, 'Live conflict + unattended-room detection'],
              [Sparkles, 'Constraint solver & automated conflict highlighter'],
              [DoorOpen, 'Capacity, room-type and occupancy rules'],
            ].map(([Icon, text]) => (
              <div key={text} className="flex items-center gap-2.5 rounded-xl bg-white/[0.07] px-3 py-2.5 text-[13px] text-white/85 ring-1 ring-white/10">
                <Icon size={16} className="shrink-0 text-white/70" /> {text}
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-white/45">
          <span>CampusGrid · Next.js · MongoDB / data.json</span>
          <span className="hidden sm:inline">React · Tailwind CSS</span>
        </div>
      </section>

      {/* form panel */}
      <section className="flex items-center justify-center px-5 py-10 lg:px-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[26px] font-bold">
                {app.needsSetup ? 'Initial Administrator Setup' : 'Sign in'}
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                {app.needsSetup
                  ? 'No accounts exist yet. Create the first administrator account to configure the system.'
                  : 'Sign in with your assigned credentials — or enter with public student access.'}
              </p>
            </div>
            <div className="lg:hidden"><ThemeToggle /></div>
          </div>

          {app.needsSetup ? (
            <form onSubmit={submitSetup} className="space-y-3.5">
              <Alert tone="info" icon={ShieldCheck} title="First-time setup">
                This form creates the initial Administrator account. Teachers and students can then be added from User Management.
              </Alert>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Full Name</span>
                <span className="relative block">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    className="field pl-9"
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Administrator name"
                    required
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Email Address</span>
                <span className="relative block">
                  <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    className="field pl-9"
                    type="email"
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="admin@example.edu"
                    required
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Department (Optional)</span>
                <span className="relative block">
                  <Building2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    className="field pl-9"
                    value={setupDepartment}
                    onChange={(e) => setSetupDepartment(e.target.value)}
                    placeholder="Department name"
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Password</span>
                <span className="relative block">
                  <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    className="field pl-9"
                    type="password"
                    minLength={6}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                  />
                </span>
              </label>

              <Button type="submit" loading={busy} icon={UserPlus} className="w-full">
                Create Administrator Account
              </Button>
            </form>
          ) : (
            <form onSubmit={submit} className="space-y-3.5">
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Email, Roll No, or Employee ID</span>
                <span className="relative block">
                  <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    className="field pl-9"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                    placeholder="Enter your email, roll number, or ID"
                    required
                  />
                </span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-faint">Password</span>
                <span className="relative block">
                  <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    className="field pl-9"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                  />
                </span>
              </label>
              <Button type="submit" loading={busy} className="w-full">Sign in <ArrowRight size={15} /></Button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-paper-line" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">public access</span>
            <span className="h-px flex-1 bg-paper-line" />
          </div>

          <button
            type="button"
            onClick={() => { app.enterAsStudent(); router.push('/'); }}
            className="flex w-full items-center justify-between rounded-xl border border-free/40 bg-free-tint px-3.5 py-2.5 text-left text-free-ink transition-all hover:bg-free/20"
          >
            <div className="flex items-center gap-2.5">
              <Eye size={16} className="text-free-ink" />
              <div>
                <p className="text-xs font-bold leading-tight">Public Student Access (No sign-in required)</p>
                <p className="text-[11px] text-free-ink/80">Browse published timetables, room schedules &amp; test personal conflicts</p>
              </div>
            </div>
            <ArrowRight size={14} className="text-free-ink" />
          </button>
        </div>
      </section>
    </div>
  );
}
