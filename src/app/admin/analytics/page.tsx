import { AnalyticsPanel } from '@/components/AnalyticsPanel.tsx';
import { WorkspaceShell } from '@/components/WorkspaceShell.tsx';

export default function Page() {
  return (
    <WorkspaceShell mode="admin" breadcrumb="Admin / Analytics">
      <AnalyticsPanel mode="admin" />
    </WorkspaceShell>
  );
}
