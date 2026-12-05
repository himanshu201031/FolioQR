import { authRoute, json } from '@/server/http.ts';
import { listBatchesForUser } from '@/server/services/qr-codes.ts';

// Dynamic QR Code Generator (Customer & Admin Batch Creation + Print Template Placement + Combined Export)
export const GET = authRoute(async ({ profile }) => json({ batches: await listBatchesForUser(profile) }));
