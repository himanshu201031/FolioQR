import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';

export function CustomerProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/api/me', {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      await refreshProfile();
      setMessage('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceShell mode="customer" breadcrumb="Dashboard / Profile">
      <div className="max-w-xl bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
        <h1 className="text-lg font-bold text-white">Account Profile</h1>
        <p className="text-xs text-white/60 mt-1">
          Signed in with Google Authentication. Roles are enforced by the server.
        </p>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          {message && (
            <div className="text-sm text-[#58B58C] bg-[#0F241B] border border-[#58B58C]/35 rounded-2xl px-3.5 py-2.5">
              {message}
            </div>
          )}
          {error && (
            <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-white/75 mb-1.5">Email Address</label>
            <input
              type="text"
              readOnly
              value={profile?.email ?? ''}
              className="w-full px-3 py-2 text-sm bg-white/[0.04] border border-white/[0.10] rounded-xl text-white/60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-white/75 mb-1.5">Account Role</label>
            <input
              type="text"
              readOnly
              value={profile?.role === 'admin' ? 'Super Admin' : 'Registered Customer'}
              className="w-full px-3 py-2 text-sm bg-white/[0.04] border border-white/[0.10] rounded-xl text-white/60"
            />
          </div>

          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-white/75 mb-1.5">
              Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name or business name"
              className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save Profile</span>
          </button>
        </form>
      </div>
    </WorkspaceShell>
  );
}
