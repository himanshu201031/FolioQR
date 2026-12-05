import { authRoute, json } from '@/server/http.ts';
import { getCustomerOverviewStats } from '@/server/services/qr-codes.ts';

// Customer Overview
export const GET = authRoute(async ({ profile }) => json(await getCustomerOverviewStats(profile.uid)));
