'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, UserPlus, Trash2, Edit2, Search, Filter, ShieldCheck, GraduationCap,
  Mail, Building2, Hash, BookOpen, KeyRound, AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { adminAPI } from '@/services/api.js';
import { useApp } from '@/context/AppContext.jsx';
import { Card, CardHeader, Button, Chip, Modal, Segmented, Select, Stat, Alert, Empty, cls } from '@/components/ui.jsx';

export default function AdminUsers() {
  const app = useApp();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'teacher',
    rollNo: '',
    employeeId: '',
    department: '',
    section: '',
  });

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await adminAPI.getUsers();
      if (res.success) {
        setUsers(res.users || []);
      }
    } catch (err) {
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: err.response?.data?.error || err.message }]);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const openCreateModal = (presetRole = 'teacher') => {
    setEditingUser(null);
    setForm({
      name: '',
      email: '',
      password: '',
      role: presetRole,
      rollNo: '',
      employeeId: '',
      department: '',
      section: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setForm({
      name: u.name || '',
      email: u.email || '',
      password: '',
      role: u.role || 'student',
      rollNo: u.rollNo || '',
      employeeId: u.employeeId || '',
      department: u.department || '',
      section: u.section || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email) {
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: 'Name and email are required.' }]);
      return;
    }
    if (!editingUser && !form.password) {
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: 'Password is required for new accounts.' }]);
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await adminAPI.updateUser(editingUser._id, form);
        app.setToasts((t) => [...t, { id: Date.now(), tone: 'success', text: `Updated ${form.name}.` }]);
      } else {
        await adminAPI.createUser(form);
        app.setToasts((t) => [...t, { id: Date.now(), tone: 'success', text: `Added ${form.name} (${form.role}).` }]);
      }
      setModalOpen(false);
      loadUsers();
    } catch (err) {
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: err.response?.data?.error || err.message }]);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await adminAPI.deleteUser(deleteConfirm._id);
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'success', text: `Removed ${deleteConfirm.name}.` }]);
      setDeleteConfirm(null);
      loadUsers();
    } catch (err) {
      app.setToasts((t) => [...t, { id: Date.now(), tone: 'error', text: err.response?.data?.error || err.message }]);
    }
  };

  const filtered = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          u.name?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.rollNo?.toLowerCase().includes(q) ||
          u.employeeId?.toLowerCase().includes(q) ||
          u.section?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, roleFilter, search]);

  const teacherCount = users.filter((u) => u.role === 'teacher').length;
  const studentCount = users.filter((u) => u.role === 'student').length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total Registered" value={users.length} sub="All active system accounts" icon={Users} tone="spruce" />
        <Stat label="Teachers" value={teacherCount} sub="Faculty members with login" icon={Building2} tone="hold" />
        <Stat label="Students" value={studentCount} sub="Enrolled students" icon={GraduationCap} tone="free" />
        <Stat label="Authority" value="Admin" sub="Full user & access management" icon={ShieldCheck} tone="info" />
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            value={roleFilter}
            onChange={setRoleFilter}
            className="flex-wrap"
            options={[
              { value: 'all', label: `All Users (${users.length})` },
              { value: 'teacher', label: `Teachers (${teacherCount})` },
              { value: 'student', label: `Students (${studentCount})` },
            ]}
          />
          <label className="relative w-full sm:w-auto">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              className="field w-full pl-8 sm:w-64"
              placeholder="Search name, email, roll no, section…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            <Button size="sm" icon={UserPlus} onClick={() => openCreateModal('teacher')}>Add Teacher</Button>
            <Button size="sm" variant="ghost" icon={GraduationCap} onClick={() => openCreateModal('student')}>Add Student</Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((u) => (
          <Card key={u._id} className="p-4 transition-shadow hover:shadow-pop">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-display text-[15px] font-bold">{u.name}</p>
                  <Chip tone={u.role === 'admin' ? 'info' : u.role === 'teacher' ? 'hold' : 'free'}>
                    {u.role}
                  </Chip>
                </div>
                <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-ink-soft">
                  <Mail size={12} className="shrink-0" /> {u.email}
                </p>
                {u.role === 'teacher' && (
                  <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-ink-soft">
                    <Hash size={12} className="shrink-0" /> ID: {u.employeeId || 'N/A'} Â· {u.department}
                  </p>
                )}
                {u.role === 'student' && (
                  <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-ink-soft">
                    <BookOpen size={12} className="shrink-0" /> Roll: {u.rollNo || 'N/A'} Â· Section: {u.section || 'General'}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" icon={Edit2} onClick={() => openEditModal(u)} />
                {u.role !== 'admin' && (
                  <Button size="sm" variant="danger" icon={Trash2} onClick={() => setDeleteConfirm(u)} />
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      {filtered.length === 0 && !loading && (
        <Card className="p-6">
          <Empty icon={Users} title="No users found" hint="Try adjusting your filter or search query." />
        </Card>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit ${editingUser.name}` : `Add New ${form.role === 'teacher' ? 'Teacher' : 'Student'}`}
        subtitle="Manage user credentials, role and departmental assignment"
      >
        <form onSubmit={handleSave} className="space-y-3.5 p-5">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink">Role</span>
            <Select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              options={[
                { value: 'teacher', label: 'Teacher (Faculty)' },
                { value: 'student', label: 'Student' },
              ]}
              disabled={!!editingUser}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink">Full Name</span>
            <input
              className="field"
              placeholder="e.g. Dr. Asim Naseer"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink">Email Address</span>
            <input
              className="field"
              type="email"
              placeholder="e.g. asim.naseer@se.campus.edu"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink">
              Password {editingUser && '(leave blank to keep current password)'}
            </span>
            <input
              className="field"
              type="password"
              placeholder={editingUser ? 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢' : 'Enter password'}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required={!editingUser}
            />
          </label>

          {form.role === 'teacher' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink">Employee ID</span>
                <input
                  className="field"
                  placeholder="e.g. TCH-204"
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink">Department</span>
                <input
                  className="field"
                  placeholder="Software Engineering"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                />
              </label>
            </div>
          )}

          {form.role === 'student' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink">Roll Number</span>
                <input
                  className="field"
                  placeholder="e.g. SE-2022-25"
                  value={form.rollNo}
                  onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink">Class / Section</span>
                <input
                  className="field"
                  placeholder="e.g. BSSE Regular 1"
                  value={form.section}
                  onChange={(e) => setForm({ ...form, section: e.target.value })}
                />
              </label>
            </div>
          )}

          <div className="mt-4 flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editingUser ? 'Save Changes' : 'Create User'}</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        title="Confirm User Deletion"
        subtitle={`Are you sure you want to delete ${deleteConfirm?.name}?`}
      >
        <div className="space-y-4 p-5">
          <Alert tone="busy" icon={AlertTriangle} title="Irreversible action">
            Deleting this user will permanently remove their login credentials and associated permissions.
          </Alert>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
            <Button variant="danger" icon={Trash2} onClick={handleDelete}>Delete Account</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

