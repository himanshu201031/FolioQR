// Creates an admin, or resets the password of an existing one, in the `admins` table.
// Usage: npm run admin:create -- <email> [display name]
// The password is read from ADMIN_PASSWORD or prompted for.
import 'dotenv/config';
import readline from 'node:readline/promises';
import { signUpSchema } from '../src/lib/validation/auth.ts';
import { upsertAdmin } from '../src/server/services/users.ts';

const [email, ...nameParts] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run admin:create -- <email> [display name]');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to .env first.');
  process.exit(1);
}

let password = process.env.ADMIN_PASSWORD;
if (!password) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question('Password for the admin (input is visible): ');
  rl.close();
}

const name = nameParts.join(' ').trim();
const parsed = signUpSchema.safeParse({ name: name || 'Admin', email, password });
if (!parsed.success) {
  console.error(parsed.error.issues[0]?.message ?? 'Invalid admin details.');
  process.exit(1);
}

const admin = await upsertAdmin({ email: parsed.data.email, password: parsed.data.password, name: name || null });
console.log(`Admin ready: ${admin.email}. Sign in at /login?next=/admin`);
process.exit(0);
