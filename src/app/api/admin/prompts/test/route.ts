import { testPromptTemplateSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody } from '@/server/http.ts';
import { testPromptTemplateAdmin } from '@/server/services/review-ai.ts';

export const POST = adminRoute(async ({ request, profile }) => {
  const data = await parseBody(request, testPromptTemplateSchema, 'Invalid test prompt input.');
  return json(await testPromptTemplateAdmin(profile, data));
});
