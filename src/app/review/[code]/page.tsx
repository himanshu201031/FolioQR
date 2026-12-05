import { pageMetadata } from '@/lib/seo.ts';
import { ReviewChoicePage } from '@/views/ReviewChoicePage.tsx';

export const metadata = pageMetadata({
  title: 'Google Review Assistant — FolioQR',
  description: 'Write your Google review directly or get AI drafting assistance.',
});

export default function Page() {
  return <ReviewChoicePage />;
}
