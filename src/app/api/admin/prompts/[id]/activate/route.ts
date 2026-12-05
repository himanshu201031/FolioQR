import { adminRoute, json, requireId } from '@/server/http.ts';
import { activatePromptTemplateVersionAdmin } from '@/server/services/review-ai.ts';

export const POST = adminRoute<{ id: string }>(async ({ params, profile }) => {
  const id = requireId(params.id, 'Invalid prompt ID.');
  return json({ prompt: await activatePromptTemplateVersionAdmin(profile, id) });
});
