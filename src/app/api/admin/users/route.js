import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB, getDbStatus } from '@/server/config/db';
import User from '@/server/models/User';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function GET(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { searchParams } = new URL(req.url);
    const role = searchParams.get('role');
    const search = searchParams.get('search');

    await connectDB();
    const dbStatus = getDbStatus();
    let users = [];

    if (dbStatus.isMongoConnected) {
      const query = {};
      if (role) query.role = role;
      if (search) {
        query.$or = [
          { name: new RegExp(search, 'i') },
          { email: new RegExp(search, 'i') },
          { rollNo: new RegExp(search, 'i') },
          { employeeId: new RegExp(search, 'i') },
        ];
      }
      users = await User.find(query).select('-password').sort({ createdAt: -1 }).lean();
    } else {
      let list = jsonStore.getCollection('users');
      if (role) list = list.filter((u) => u.role === role);
      if (search) {
        const q = search.toLowerCase();
        list = list.filter(
          (u) =>
            u.name?.toLowerCase().includes(q) ||
            u.email?.toLowerCase().includes(q) ||
            u.rollNo?.toLowerCase().includes(q) ||
            u.employeeId?.toLowerCase().includes(q)
        );
      }
      users = list.map(({ password: _, ...safe }) => safe);
    }

    return NextResponse.json({ success: true, count: users.length, users });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { name, email, password, role, rollNo, employeeId, department, section } = await req.json();
    if (!name || !email || !password || !role) {
      return NextResponse.json({ success: false, error: 'Name, email, password, and role are required.' }, { status: 400 });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    await connectDB();
    const dbStatus = getDbStatus();

    if (dbStatus.isMongoConnected) {
      const exists = await User.findOne({ email: email.toLowerCase().trim() });
      if (exists) return NextResponse.json({ success: false, error: 'Email already registered.' }, { status: 400 });

      const newUser = await User.create({
        name: name.trim(),
        email: email.toLowerCase().trim(),
        password: hashedPassword,
        role,
        rollNo: rollNo?.trim() || null,
        employeeId: employeeId?.trim() || null,
        department: department?.trim() || '',
        section: section?.trim() || null,
      });

      const { password: _, ...safeUser } = newUser.toObject();
      return NextResponse.json({ success: true, message: 'User created successfully.', user: safeUser }, { status: 201 });
    }

    const exists = jsonStore.findOne('users', { email: email.toLowerCase().trim() });
    if (exists) return NextResponse.json({ success: false, error: 'Email already registered.' }, { status: 400 });

    const newUser = jsonStore.create('users', {
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      role,
      rollNo: rollNo?.trim() || null,
      employeeId: employeeId?.trim() || null,
      department: department?.trim() || '',
      section: section?.trim() || null,
    });

    const { password: _, ...safeUser } = newUser;
    return NextResponse.json({ success: true, message: 'User created successfully.', user: safeUser }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
