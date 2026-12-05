import { createPromptTemplateSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody } from '@/server/http.ts';
import { createPromptTemplateVersionAdmin, listPromptTemplatesAdmin } from '@/server/services/review-ai.ts';

export const GET = adminRoute(async () => json({ prompts: await listPromptTemplatesAdmin() }));

export const POST = adminRoute(async ({ request, profile }) => {
  const data = await parseBody(request, createPromptTemplateSchema, 'Invalid prompt payload.');
  return json({ prompt: await createPromptTemplateVersionAdmin(profile, data) }, 201);
});
