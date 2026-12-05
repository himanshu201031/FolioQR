import { AnalyticsPanel } from '@/components/AnalyticsPanel.tsx';
import { WorkspaceShell } from '@/components/WorkspaceShell.tsx';

export default function Page() {
  return (
    <WorkspaceShell mode="customer" breadcrumb="Dashboard / Analytics">
      <AnalyticsPanel mode="customer" />
    </WorkspaceShell>
  );
}
