import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import User from '../models/User.js';
import { jsonStore } from './jsonStore.js';
import { connectDB, getDbStatus } from '../config/db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_campusgrid_2026_se';

export async function authenticateRequest(req) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 'Authentication required. No token provided.', status: 401 };
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    return { error: 'Invalid or expired token.', status: 401 };
  }

  await connectDB();
  const dbStatus = getDbStatus();
  let user = null;

  if (dbStatus.isMongoConnected) {
    user = await User.findById(decoded.id).select('-password').lean();
    // Stable fallback: user _ids change on every re-seed, so resolve by the
    // email embedded in the token before declaring the user gone.
    if (!user && decoded.email) {
      user = await User.findOne({ email: decoded.email }).select('-password').lean();
    }
  }

  if (!user) {
    const found = jsonStore.findById('users', decoded.id) || jsonStore.findOne('users', { email: decoded.email });
    if (found) {
      const { password: _, ...safeUser } = found;
      user = safeUser;
    }
  }

  if (!user) {
    return { error: 'User no longer exists.', status: 401 };
  }

  return { user };
}

export async function requireRole(req, ...allowedRoles) {
  const auth = await authenticateRequest(req);
  if (auth.error) {
    return {
      response: NextResponse.json({ success: false, error: auth.error }, { status: auth.status }),
    };
  }
  if (allowedRoles.length && !allowedRoles.includes(auth.user.role)) {
    return {
      response: NextResponse.json(
        {
          success: false,
          error: `Forbidden: Access restricted to [${allowedRoles.join(', ')}]. Current role: ${auth.user.role}`,
        },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}

export async function optionalAuth(req) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const auth = await authenticateRequest(req);
  return auth.user || null;
}
