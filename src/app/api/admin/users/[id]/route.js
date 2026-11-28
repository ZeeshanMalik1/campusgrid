import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB, getDbStatus } from '@/server/config/db';
import User from '@/server/models/User';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function PUT(req, { params }) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { id } = await params;
    const { name, email, password, role, rollNo, employeeId, department, section } = await req.json();

    const updates = {};
    if (name) updates.name = name.trim();
    if (email) updates.email = email.toLowerCase().trim();
    if (role) updates.role = role;
    if (rollNo !== undefined) updates.rollNo = rollNo;
    if (employeeId !== undefined) updates.employeeId = employeeId;
    if (department !== undefined) updates.department = department;
    if (section !== undefined) updates.section = section;
    if (password) {
      const salt = await bcrypt.genSalt(10);
      updates.password = await bcrypt.hash(password, salt);
    }

    await connectDB();
    const dbStatus = getDbStatus();
    let updated = null;

    if (dbStatus.isMongoConnected) {
      updated = await User.findByIdAndUpdate(id, updates, { new: true }).select('-password').lean();
    } else {
      const resDoc = jsonStore.findByIdAndUpdate('users', id, updates);
      if (resDoc) {
        const { password: _, ...safe } = resDoc;
        updated = safe;
      }
    }

    if (!updated) return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    return NextResponse.json({ success: true, message: 'User updated successfully.', user: updated });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { id } = await params;
    await connectDB();
    const dbStatus = getDbStatus();

    if (dbStatus.isMongoConnected) {
      await User.findByIdAndDelete(id);
    } else {
      jsonStore.findByIdAndDelete('users', id);
    }

    return NextResponse.json({ success: true, message: 'User deleted successfully.' });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
