import { categoryParam, json, publicRoute } from '@/server/http.ts';
import { listTemplates } from '@/server/services/templates.ts';

// Public Published Templates Catalog
export const GET = publicRoute(async ({ request }) => {
  const templates = await listTemplates({ publishedOnly: true, category: categoryParam(request) });
  return json({ templates });
});
