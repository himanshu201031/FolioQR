import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { getOrCreateUser, type UserProfile } from '../services/users.ts';

export interface AuthRequest extends Request {
  profile?: UserProfile;
}

async function resolveProfileFromHeader(req: Request): Promise<UserProfile | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }
  const decoded = await adminAuth.verifyIdToken(token);
  const email = decoded.email ?? `${decoded.uid}@firebase.local`;
  return getOrCreateUser(decoded.uid, email, decoded.name ?? null);
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const profile = await resolveProfileFromHeader(req);
    if (profile) {
      req.profile = profile;
    }
  } catch {
    // Public endpoints proceed anonymously if token is invalid or missing
  }
  next();
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const profile = await resolveProfileFromHeader(req);
    if (!profile) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    req.profile = profile;
    next();
  } catch (error) {
    console.error('Authentication verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAuth(req, res, () => {
    if (!req.profile || req.profile.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  });
}
