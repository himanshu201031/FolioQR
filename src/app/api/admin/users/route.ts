import { adminRoute, json } from '@/server/http.ts';
import { listAllUsers } from '@/server/services/users.ts';

export const GET = adminRoute(async () => json({ users: await listAllUsers() }));
