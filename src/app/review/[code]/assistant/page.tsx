import { pageMetadata } from '@/lib/seo.ts';
import { ReviewAssistantPage } from '@/views/ReviewAssistantPage.tsx';

export const metadata = pageMetadata({
  title: 'Google Review Assistant — FolioQR',
  description: 'Write your Google review directly or get AI drafting assistance.',
});

export default function Page() {
  return <ReviewAssistantPage />;
}
