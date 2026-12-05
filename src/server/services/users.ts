import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { admins, sessions, users } from '../../db/schema.ts';
import type { UserRole } from '../../lib/validation/qr.ts';
import { HttpError } from '../errors.ts';
import { hashPassword, verifyPassword } from '../security/password.ts';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export function toProfile(row: typeof users.$inferSelect): UserProfile {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: 'customer',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toAdminProfile(row: typeof admins.$inferSelect): UserProfile {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: 'admin',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// Well-formed hash that matches no password, so unknown emails cost the same scrypt work as known ones.
const DUMMY_PASSWORD_HASH = `${'00'.repeat(16)}:${'00'.repeat(64)}`;

async function findAdminByEmail(email: string): Promise<typeof admins.$inferSelect | undefined> {
  const [admin] = await db.select().from(admins).where(eq(admins.email, email)).limit(1);
  return admin;
}

export async function createPasswordUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<UserProfile> {
  const passwordHash = await hashPassword(input.password);
  try {
    // Admin addresses are reserved: a customer account must never shadow one.
    const inserted = (await findAdminByEmail(input.email))
      ? []
      : await db
          .insert(users)
          .values({ uid: crypto.randomUUID(), email: input.email, displayName: input.name, passwordHash })
          .onConflictDoNothing({ target: users.email })
          .returning();
    if (!inserted[0]) {
      throw new HttpError('An account with this email already exists. Try signing in instead.', 409);
    }
    return toProfile(inserted[0]);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database query failed in createPasswordUser:', error);
    throw new Error('Failed to create user account.', { cause: error });
  }
}

// Admin credentials come from the `admins` table; everyone else is a customer in `users`.
export async function verifyPasswordLogin(email: string, password: string): Promise<UserProfile | null> {
  let admin: typeof admins.$inferSelect | undefined;
  let user: typeof users.$inferSelect | undefined;
  try {
    admin = await findAdminByEmail(email);
    if (!admin) {
      [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    }
  } catch (error) {
    console.error('Database query failed in verifyPasswordLogin:', error);
    throw new Error('Failed to verify credentials.', { cause: error });
  }
  const storedHash = admin?.passwordHash ?? user?.passwordHash;
  const matches = await verifyPassword(password, storedHash ?? DUMMY_PASSWORD_HASH);
  if (!storedHash || !matches) return null;
  return admin ? toAdminProfile(admin) : toProfile(user!);
}

export async function upsertAdmin(input: {
  email: string;
  password: string;
  name: string | null;
}): Promise<UserProfile> {
  const passwordHash = await hashPassword(input.password);
  const [admin] = await db
    .insert(admins)
    .values({ uid: crypto.randomUUID(), email: input.email, displayName: input.name, passwordHash })
    .onConflictDoUpdate({
      target: admins.email,
      set: { passwordHash, ...(input.name ? { displayName: input.name } : {}), updatedAt: new Date() },
    })
    .returning();
  return toAdminProfile(admin);
}

export async function upsertGoogleUser(identity: {
  sub: string;
  email: string;
  name: string | null;
}): Promise<UserProfile> {
  const email = identity.email.trim().toLowerCase();
  try {
    // Google has verified this address, so a matching `admins` row signs in as that admin.
    const admin = await findAdminByEmail(email);
    if (admin) return toAdminProfile(admin);

    return await db.transaction(async (tx) => {
      const [linked] = await tx.select().from(users).where(eq(users.googleSub, identity.sub)).limit(1);
      if (linked) {
        if (linked.displayName || !identity.name) return toProfile(linked);
        const [updated] = await tx
          .update(users)
          .set({ displayName: identity.name, updatedAt: new Date() })
          .where(eq(users.id, linked.id))
          .returning();
        return toProfile(updated);
      }

      const [existing] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
      if (existing) {
        // The password on this account was set without proof of email ownership, so drop it and
        // any sessions it opened before handing the account to the verified Google identity.
        await tx.delete(sessions).where(eq(sessions.userUid, existing.uid));
        const [updated] = await tx
          .update(users)
          .set({
            googleSub: identity.sub,
            passwordHash: null,
            displayName: existing.displayName ?? identity.name,
            updatedAt: new Date(),
          })
          .where(eq(users.id, existing.id))
          .returning();
        return toProfile(updated);
      }

      const [created] = await tx
        .insert(users)
        .values({ uid: crypto.randomUUID(), email, displayName: identity.name, googleSub: identity.sub })
        .returning();
      return toProfile(created);
    });
  } catch (error) {
    console.error('Database query failed in upsertGoogleUser:', error);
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

export async function updateAdminDisplayName(uid: string, displayName: string): Promise<UserProfile | null> {
  try {
    const updated = await db
      .update(admins)
      .set({ displayName, updatedAt: new Date() })
      .where(eq(admins.uid, uid))
      .returning();
    return updated[0] ? toAdminProfile(updated[0]) : null;
  } catch (error) {
    console.error('Database query failed in updateAdminDisplayName:', error);
    throw new Error('Failed to update profile.', { cause: error });
  }
}
