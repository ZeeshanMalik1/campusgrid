'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BellRing, Send, CheckCheck, Clock3, MessageSquare, Mail, Smartphone, Megaphone, UserX,
  UserCheck, RefreshCw, Trash2, Users2, ArrowRight, Eye,
} from 'lucide-react';
import { useApp } from '@/context/AppContext.jsx';
import { Alert, Avatar, Button, Card, CardHeader, Chip, Empty, Segmented, Stat, cls } from '@/components/ui.jsx';
import { DAYS, DAY_FULL, toMin } from '@/lib/domain.js';

const STATUS = {
  queued: { tone: 'hold', label: 'queued', icon: Clock3 },
  sent: { tone: 'info', label: 'sent', icon: Send },
  delivered: { tone: 'free', label: 'delivered', icon: CheckCheck },
  cancelled: { tone: 'ink', label: 'cancelled', icon: UserCheck },
};
const CHANNELS = [
  { value: 'app', label: 'In-app', icon: BellRing },
  { value: 'email', label: 'E-mail', icon: Mail },
  { value: 'sms', label: 'SMS', icon: Smartphone },
];

export function noticeText(n, { compact = false } = {}) {
  const audience = n.groupLabels.length ? n.groupLabels.join(', ') : 'students';
  if (compact) {
    return `${n.courseCode} Â· ${n.day} ${n.start}â€“${n.end}${n.roomNumber ? ` Â· ${n.roomNumber}` : ''}`;
  }
  return [
    `Dear students of ${audience},`,
    `${n.teacherName} is unavailable on ${DAY_FULL[n.day]} (${n.reason}).`,
    n.substituteName
      ? `Your ${n.courseCode} class at ${n.start}â€“${n.end}${n.roomNumber ? ` in ${n.roomNumber}` : ''} will be taken by ${n.substituteName} â€” please attend as normal.`
      : `Your ${n.courseCode} class at ${n.start}â€“${n.end}${n.roomNumber ? ` in ${n.roomNumber}` : ''} is affected while cover is arranged. Please watch for an update.`,
    'â€” CampusGrid, Department of Software Engineering',
  ].join('\n');
}

export default function Notices() {
  const app = useApp();
  const nav = useRouter();
  const { role, myNotices, markNoticesRead, readIds } = app;
  const student = role === 'student';
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);

  useEffect(() => { if (student) markNoticesRead(myNotices.map((n) => n.id)); }, [student, myNotices, markNoticesRead]);

  const visible = useMemo(() => {
    if (filter === 'all') return myNotices;
    return myNotices.filter((n) => n.status === filter);
  }, [myNotices, filter]);

  const counts = {
    all: myNotices.length,
    queued: myNotices.filter((n) => n.status === 'queued').length,
    delivered: myNotices.filter((n) => n.status === 'delivered').length,
    cancelled: myNotices.filter((n) => n.status === 'cancelled').length,
  };
  const sections = new Set(myNotices.flatMap((n) => n.groupIds));
  const unread = myNotices.filter((n) => !readIds.includes(n.id)).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={student ? 'My messages' : 'Student messages'} value={myNotices.length} sub={`${sections.size} section${sections.size === 1 ? '' : 's'} affected`} icon={MessageSquare} tone="info" />
        <Stat label="Waiting to send" value={counts.queued} sub={counts.queued ? 'press send to deliver' : 'nothing pending'} icon={Clock3} tone={counts.queued ? 'hold' : 'free'} />
        <Stat label="Delivered" value={counts.delivered} sub="reached the audience" icon={CheckCheck} tone="free" />
        <Stat label={student ? 'Unread' : 'Cancelled'} value={student ? unread : counts.cancelled} sub={student ? 'new since you last opened' : 'teacher available again'} icon={student ? BellRing : UserCheck} tone={student && unread ? 'busy' : 'spruce'} />
      </div>

      {!student && (
        <Card className="flex flex-wrap items-center gap-3 p-3">
          <Megaphone size={16} className="text-ink-faint" />
          <span className="text-[13px] text-ink-soft">
            Messages are generated automatically the moment a teacher is marked unavailable â€” one per affected class, addressed to every section in it.
          </span>
          <div className="ml-auto flex gap-2">
            {counts.queued > 0 && <Button icon={Send} onClick={() => app.sendAllQueued()}>Send {counts.queued} queued</Button>}
            <Button variant="ghost" icon={RefreshCw} onClick={() => nav.push('/substitutes')}>Absence cover</Button>
            <Button variant="subtle" icon={Trash2} onClick={() => app.clearNotices()}>Clear log</Button>
          </div>
        </Card>
      )}

      <Card className="p-3">
        <Segmented value={filter} onChange={setFilter} className="flex-wrap"
          options={[
            { value: 'all', label: `All (${counts.all})` },
            { value: 'queued', label: `Queued (${counts.queued})` },
            { value: 'sent', label: `Sent (${myNotices.filter((n) => n.status === 'sent').length})` },
            { value: 'delivered', label: `Delivered (${counts.delivered})` },
            { value: 'cancelled', label: `Cancelled (${counts.cancelled})` },
          ]} />
      </Card>

      {visible.length === 0 ? (
        <Card className="p-4">
          <Empty icon={BellRing} tone={myNotices.length ? 'free' : 'neutral'}
            title={myNotices.length ? 'Nothing in this state' : student ? 'No messages for your section' : 'No student messages yet'}
            hint={student
              ? 'If a teacher becomes unavailable, a message about each affected class lands here automatically.'
              : 'Mark a teacher unavailable on the Absence Cover page and the notices appear here, addressed to every section they teach on that day.'}
            action={!student && <Button size="sm" variant="ghost" onClick={() => nav.push('/substitutes')}>Open absence cover</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {visible.map((n) => {
            const meta = STATUS[n.status] || STATUS.queued;
            const StatusIcon = meta.icon;
            const Channel = CHANNELS.find((c) => c.value === n.channel) || CHANNELS[0];
            const fresh = student && !readIds.includes(n.id);
            return (
              <Card key={n.id} className={cls('overflow-hidden', fresh && 'ring-1 ring-info/40')}>
                <CardHeader
                  icon={MessageSquare}
                  tone={n.status === 'cancelled' ? 'neutral' : n.substituteName ? 'free' : 'hold'}
                  title={`${n.courseCode} Â· ${n.courseTitle}`}
                  hint={`${DAY_FULL[n.day]} ${n.start}â€“${n.end}${n.roomNumber ? ` Â· ${n.roomNumber}` : ''}`}
                  action={<div className="flex shrink-0 items-center gap-1.5">
                    {fresh && <Chip tone="info" dot>new</Chip>}
                    <Chip tone={meta.tone} icon={StatusIcon}>{meta.label}</Chip>
                  </div>} />

                <div className="space-y-3 p-4">
                  <div className="flex items-start gap-3 rounded-xl border border-paper-line bg-paper-sunken px-3 py-2.5">
                    <Avatar name={n.teacherName} size={32} tone="busy" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-busy-ink">
                        <UserX size={12} className="mr-1 inline" />{n.teacherName} unavailable â€” {n.reason}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-ink-soft">
                        {n.groupLabels.join(' + ') || 'unassigned section'} Â· {n.groupIds.length} section{n.groupIds.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  {n.substituteName ? (
                    <div className="flex items-center gap-3 rounded-xl border border-free/30 bg-free-tint px-3 py-2.5">
                      <Avatar name={n.substituteName} size={32} tone="free" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-free-ink"><UserCheck size={12} className="mr-1 inline" />Covered by {n.substituteName}</p>
                        <p className="truncate text-[11.5px] text-free-ink/85">Students were told to attend as normal.</p>
                      </div>
                    </div>
                  ) : n.status !== 'cancelled' && (
                    <Alert tone="hold" title="No substitute yet">Students are being told the class is affected while cover is arranged.</Alert>
                  )}

                  {open === n.id ? (
                    <pre className="whitespace-pre-wrap rounded-xl border border-paper-line bg-paper-sunken px-3.5 py-3 font-sans text-[12.5px] leading-relaxed text-ink-soft">{noticeText(n)}</pre>
                  ) : (
                    <p className="truncate text-[12.5px] text-ink-soft">{noticeText(n, { compact: true })}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="ghost" icon={Eye} onClick={() => setOpen(open === n.id ? null : n.id)}>
                      {open === n.id ? 'Hide message' : 'Read message'}
                    </Button>
                    {!student && (
                      <>
                        <Segmented value={n.channel} onChange={(c) => app.setChannel(n.id, c)}
                          options={CHANNELS.map((c) => ({ value: c.value, label: c.label, icon: c.icon }))} />
                        {n.status !== 'delivered' && n.status !== 'cancelled' && (
                          <Button size="sm" icon={Send} onClick={() => app.sendNotice(n.id)}>Send</Button>
                        )}
                      </>
                    )}
                    {student && <Chip tone="ink" icon={Channel.icon}>{Channel.label}</Chip>}
                    <span className="ml-auto text-[11px] text-ink-faint">
                      {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Alert tone="info" title={student ? 'Why you got this' : 'How the fan-out works'}>
        {student
          ? 'These messages come from the timetable office: when your teacher is marked unavailable, every section that has a class with them that day is messaged with the class, time, room and either a substituteâ€™s name or a notice that cover is pending.'
          : 'One message per affected class, addressed to every section in that combined session. Delivery flips to â€œcoveredâ€ the moment a substitute is assigned, and to â€œcancelledâ€ if the teacher becomes available again.'}
      </Alert>
    </div>
  );
}

