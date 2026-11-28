'use client';

import React, { useState, useEffect } from 'react';
import {
  MessageSquare, Send, Users, User, CheckCheck, Clock3, AlertCircle, BookOpen,
  Mail, Sparkles, Filter, ChevronRight,
} from 'lucide-react';
import { teacherAPI } from '@/services/api.js';
import { useApp } from '@/context/AppContext.jsx';
import { Card, CardHeader, Button, Chip, Select, Stat, Alert, Empty, cls } from '@/components/ui.jsx';

export default function TeacherMessages() {
  const app = useApp();
  const [sections, setSections] = useState([]);
  const [students, setStudents] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // Form
  const [targetType, setTargetType] = useState('section'); // 'section' or 'student'
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await teacherAPI.getStudents();
      if (res.success) {
        setSections(res.sections || []);
        setStudents(res.students || []);
        if (res.sections?.length > 0) setSelectedSection(res.sections[0]);
      }
      const msgRes = await teacherAPI.getMessages();
      if (msgRes.success) {
        setMessages(msgRes.messages || []);
      }
    } catch (err) {
      console.warn('Teacher API warning:', err.message);
      const mySessions = app.sessions.filter((s) => s.teacherId === app.user?.teacherId);
      const mySections = [...new Set(mySessions.flatMap((s) => (s.groupIds || []).map((g) => app.lookups.groups[g]?.label)).filter(Boolean))];
      setSections(mySections);
      if (mySections.length) setSelectedSection(mySections[0]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!body.trim()) {
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: 'Message body cannot be empty.' }]);
      return;
    }

    setSending(true);
    try {
      const payload = {
        section: targetType === 'section' ? selectedSection : null,
        studentId: targetType === 'student' ? selectedStudentId : null,
        subject: subject.trim() || (targetType === 'section' ? `Class Notice: ${selectedSection}` : 'Direct Teacher Message'),
        body: body.trim(),
        channel: 'app',
      };

      const res = await teacherAPI.sendMessage(payload);
      if (res.success) {
        app.setToasts((t) => [
          ...t,
          { id: Date.now(), tone: 'success', text: 'Message delivered to students successfully.' },
        ]);
        setBody('');
        setSubject('');
        loadData();
      }
    } catch (err) {
      app.setToasts((t) => [
        ...t,
        { id: Date.now(), tone: 'error', text: err.response?.data?.error || err.message },
      ]);
    } finally {
      setSending(false);
    }
  };

  const filteredStudents = selectedSection
    ? students.filter((s) => s.section === selectedSection)
    : students;

  return (
    <div className="space-y-4">
      {/* Scope Alert */}
      <Alert tone="info" icon={Users} title="Teacher Messaging Rules">
        You can send announcements to an entire class section you teach, or direct messages to individual students enrolled in your classes.
      </Alert>

      {/* KPI Stats */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Assigned Sections" value={sections.length} sub="Classes taught by you" icon={BookOpen} tone="spruce" />
        <Stat label="Accessible Students" value={students.length || 'In Assigned Classes'} sub="Enrolled students in your classes" icon={Users} tone="hold" />
        <Stat label="Sent Messages" value={messages.length} sub="Total broadcast history" icon={Send} tone="info" />
        <Stat label="Status" value="Live Delivery" sub="Direct in-app delivery" icon={CheckCheck} tone="free" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        {/* Compose Form */}
        <Card>
          <CardHeader title="Compose Message" icon={Send} hint="Direct or broadcast message to your students" />
          <form onSubmit={handleSend} className="space-y-4 p-5">
            <div className="flex gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <input
                  type="radio"
                  name="targetType"
                  checked={targetType === 'section'}
                  onChange={() => setTargetType('section')}
                  className="accent-spruce"
                />
                Whole Class (Section)
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <input
                  type="radio"
                  name="targetType"
                  checked={targetType === 'student'}
                  onChange={() => setTargetType('student')}
                  className="accent-spruce"
                />
                Individual Student
              </label>
            </div>

            {targetType === 'section' ? (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink">Select Class Section</span>
                <Select
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  options={sections.map((s) => ({ value: s, label: s }))}
                />
              </label>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-ink">Filter by Section</span>
                  <Select
                    value={selectedSection}
                    onChange={(e) => setSelectedSection(e.target.value)}
                    options={[{ value: '', label: 'All My Sections' }, ...sections.map((s) => ({ value: s, label: s }))]}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-ink">Select Student</span>
                  <Select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    options={[
                      { value: '', label: 'Choose studentâ€¦' },
                      ...filteredStudents.map((s) => ({
                        value: s._id,
                        label: `${s.name} (${s.rollNo || s.email})`,
                      })),
                    ]}
                    required
                  />
                </label>
              </div>
            )}

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink">Subject</span>
              <input
                className="field"
                placeholder="e.g. Lab 3 Submission Reminder"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink">Message Body</span>
              <textarea
                className="field min-h-[120px]"
                rows={4}
                placeholder="Type your message to students hereâ€¦"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </label>

            <div className="flex justify-end">
              <Button type="submit" loading={sending} icon={Send}>
                Send Message
              </Button>
            </div>
          </form>
        </Card>

        {/* Message Log */}
        <Card>
          <CardHeader title="Sent Messages" icon={MessageSquare} hint={`${messages.length} message(s) sent`} />
          <div className="max-h-[500px] overflow-y-auto divide-y divide-paper-line">
            {messages.length === 0 ? (
              <div className="p-6">
                <Empty icon={MessageSquare} title="No messages sent yet" hint="Send your first announcement to students." />
              </div>
            ) : (
              messages.map((m, i) => (
                <div key={i} className="p-4 transition-colors hover:bg-paper-sunken">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-ink">{m.subject}</p>
                    <Chip tone="free" dot>{m.status || 'delivered'}</Chip>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">
                    {m.section ? `Audience: Section ${m.section}` : `To: ${m.toName || m.toEmail}`} Â· {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                  <p className="mt-2 text-sm text-ink leading-relaxed">{m.body}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

