import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { connectDB, getDbStatus } from '@/server/config/db';
import User from '@/server/models/User';
import { jsonStore } from '@/server/utils/jsonStore';
import { JWT_SECRET } from '@/server/utils/auth';

export async function POST(req) {
  try {
    const { name, email, password, department = '' } = await req.json();
    if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Name, valid email, and password (min 6 chars) are required.' },
        { status: 400 }
      );
    }

    await connectDB();
    const dbStatus = getDbStatus();
    const userCount = dbStatus.isMongoConnected
      ? await User.countDocuments()
      : jsonStore.getCollection('users').length;

    if (userCount > 0) {
      return NextResponse.json(
        { success: false, error: 'Initial admin setup is already complete. Sign in with an existing account.' },
        { status: 403 }
      );
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const adminDoc = {
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      role: 'admin',
      department: department.trim(),
      employeeId: null,
      rollNo: null,
      section: null,
    };

    const created = dbStatus.isMongoConnected
      ? await User.create(adminDoc)
      : jsonStore.create('users', adminDoc);

    const payload = {
      id: created._id,
      email: created.email,
      name: created.name,
      role: created.role,
      section: null,
      rollNo: null,
      employeeId: null,
      department: created.department || '',
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

    return NextResponse.json(
      {
        success: true,
        message: `Administrator account created for ${created.name}.`,
        token,
        user: payload,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
