import { authRoute, json } from '@/server/http.ts';
import { listQrCodes } from '@/server/services/qr-codes.ts';

export const GET = authRoute(async ({ profile }) => json({ qrCodes: await listQrCodes({ requester: profile }) }));
