import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { connectDB, getDbStatus } from '@/server/config/db';
import User from '@/server/models/User';
import { jsonStore } from '@/server/utils/jsonStore';
import { JWT_SECRET } from '@/server/utils/auth';

export async function POST(req) {
  try {
    const { email, password, identifier } = await req.json();
    const loginId = (email || identifier || '').trim().toLowerCase();

    if (!loginId || !password) {
      return NextResponse.json({ success: false, error: 'Email/Identifier and password are required.' }, { status: 400 });
    }

    await connectDB();
    const dbStatus = getDbStatus();
    let user = null;

    if (dbStatus.isMongoConnected) {
      user = await User.findOne({
        $or: [
          { email: loginId },
          { rollNo: loginId },
          { employeeId: loginId },
          { name: new RegExp(`^${loginId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        ],
      });
    }

    if (!user) {
      const allUsers = jsonStore.getCollection('users');
      user = allUsers.find(
        (u) =>
          u.email?.toLowerCase() === loginId ||
          u.rollNo?.toLowerCase() === loginId ||
          u.employeeId?.toLowerCase() === loginId ||
          u.name?.toLowerCase() === loginId
      );
    }

    if (!user) {
      return NextResponse.json({ success: false, error: 'Invalid credentials. User not found.' }, { status: 401 });
    }

    const isMatch = await bcrypt.compare(password, user.password).catch(() => false);
    if (!isMatch) {
      return NextResponse.json({ success: false, error: 'Invalid credentials. Incorrect password.' }, { status: 401 });
    }

    const payload = {
      id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      section: user.section || null,
      rollNo: user.rollNo || null,
      employeeId: user.employeeId || null,
      department: user.department || '',
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

    return NextResponse.json({
      success: true,
      message: `Signed in successfully as ${user.name}`,
      token,
      user: payload,
    });
  } catch (error) {
    console.error('[Login Route Error]:', error);
    return NextResponse.json({ success: false, error: 'Internal server error during login.' }, { status: 500 });
  }
}
