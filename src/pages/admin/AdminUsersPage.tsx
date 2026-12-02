import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch } from '../../lib/api.ts';
import type { UserProfileDto } from '../../types/domain.ts';

export function AdminUsersPage() {
  const [users, setUsers] = useState<UserProfileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ users: UserProfileDto[] }>('/api/admin/users', { requireAuth: true })
      .then((res) => setUsers(res.users))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load users.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkspaceShell mode="admin" breadcrumb="Admin / Registered Users">
      <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.10] flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-white">Customers & Administrators</h1>
            <p className="text-xs text-white/60 mt-0.5">
              Roles are strictly controlled on the server. Public registration creates customer accounts only.
            </p>
          </div>
          <span className="text-xs font-mono text-white/55 tabular-nums">
            {users.length} accounts
          </span>
        </div>

        {error && (
          <div className="m-4 text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-2.5">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-white/60">
            <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
            <span>Loading users…</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.10] bg-white/[0.04] text-xs font-medium text-white/55">
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Display Name</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">UID</th>
                  <th className="py-3 px-4 text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08] text-xs">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-white/[0.04]">
                    <td className="py-3 px-4 font-medium text-white">{u.email}</td>
                    <td className="py-3 px-4 text-white/75">{u.displayName ?? '—'}</td>
                    <td className="py-3 px-4 font-medium">
                      <span
                        className={
                          u.role === 'admin'
                            ? 'text-[#68EF3F]'
                            : 'text-white/80'
                        }
                      >
                        {u.role === 'admin' ? 'Super Admin' : 'Customer'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-white/50">{u.uid}</td>
                    <td className="py-3 px-4 text-right font-mono text-white/50 tabular-nums">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
