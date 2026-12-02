import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users } from '../../db/schema.ts';
import type { UserRole } from '../../lib/validation/qr.ts';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

const DEFAULT_SUPER_ADMIN_EMAIL = 'himanshu.bisai7075@gmail.com';

export function resolveSuperAdminEmail(): string {
  const configured = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  return configured && configured.length > 0 ? configured : DEFAULT_SUPER_ADMIN_EMAIL;
}

function toProfile(row: typeof users.$inferSelect): UserProfile {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: row.role === 'admin' ? 'admin' : 'customer',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null
): Promise<UserProfile> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const superAdminEmail = resolveSuperAdminEmail();
    const shouldBeAdmin = normalizedEmail === superAdminEmail;

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      const targetRole: UserRole = shouldBeAdmin ? 'admin' : 'customer';
      const needsUpdate =
        existing[0].email !== normalizedEmail ||
        existing[0].role !== targetRole ||
        (displayName && !existing[0].displayName);

      if (!needsUpdate) {
        return toProfile(existing[0]);
      }

      const updated = await db
        .update(users)
        .set({
          email: normalizedEmail,
          role: targetRole,
          displayName: existing[0].displayName ?? displayName ?? null,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid))
        .returning();
      return toProfile(updated[0]);
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName ?? null,
        role: shouldBeAdmin ? 'admin' : 'customer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          role: shouldBeAdmin ? 'admin' : 'customer',
          updatedAt: new Date(),
        },
      })
      .returning();

    return toProfile(inserted[0]);
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function getUserByUid(uid: string): Promise<UserProfile | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ? toProfile(rows[0]) : null;
  } catch (error) {
    console.error('Database query failed in getUserByUid:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function listAllUsers(): Promise<UserProfile[]> {
  try {
    const rows = await db.select().from(users).orderBy(desc(users.createdAt));
    return rows.map(toProfile);
  } catch (error) {
    console.error('Database query failed in listAllUsers:', error);
    throw new Error('Failed to list users.', { cause: error });
  }
}

export async function updateUserDisplayName(
  uid: string,
  displayName: string
): Promise<UserProfile | null> {
  try {
    const updated = await db
      .update(users)
      .set({ displayName, updatedAt: new Date() })
      .where(eq(users.uid, uid))
      .returning();
    return updated[0] ? toProfile(updated[0]) : null;
  } catch (error) {
    console.error('Database query failed in updateUserDisplayName:', error);
    throw new Error('Failed to update profile.', { cause: error });
  }
}
