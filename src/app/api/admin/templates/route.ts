import { createTemplateSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody } from '@/server/http.ts';
import { createTemplate, listTemplates } from '@/server/services/templates.ts';

export const GET = adminRoute(async () => json({ templates: await listTemplates({ publishedOnly: false }) }));

export const POST = adminRoute(async ({ request, profile }) => {
  const data = await parseBody(request, createTemplateSchema, 'Invalid template payload.');
  return json({ template: await createTemplate(data, profile.uid, profile.email) }, 201);
});
