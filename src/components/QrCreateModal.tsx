import { Loader2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import {
  CATEGORY_LABELS,
  PLATFORM_LABELS,
  QR_CATEGORIES,
  SOCIAL_PLATFORMS,
  type QrCategory,
  type SocialPlatform,
} from '../lib/validation/qr.ts';
import type { QrCodeDto, UserProfileDto } from '../types/domain.ts';

export function QrCreateModal(props: {
  open: boolean;
  isAdmin: boolean;
  defaultCategory?: QrCategory;
  users?: UserProfileDto[];
  onClose: () => void;
  onCreated: (result: { qrCode: QrCodeDto; oneTimeActivationSecret: string | null }) => void;
}) {
  const { open, isAdmin, defaultCategory = 'google_review', users = [], onClose, onCreated } = props;
  const [category, setCategory] = useState<QrCategory>(defaultCategory);
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [businessName, setBusinessName] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [ownerUid, setOwnerUid] = useState('');
  const [hubMode, setHubMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        category,
        platform: category === 'social_media' ? platform : null,
        businessName: businessName.trim() || null,
        destinationLabel: destinationLabel.trim() || null,
        destinationUrl: destinationUrl.trim() || null,
        ownerUid: isAdmin && ownerUid ? ownerUid : null,
        hubMode,
      };
      const res = await apiFetch<{ qrCode: QrCodeDto; oneTimeActivationSecret: string | null }>(
        '/api/qr-codes',
        {
          method: 'POST',
          requireAuth: true,
          body: JSON.stringify(payload),
        }
      );
      setBusinessName('');
      setDestinationLabel('');
      setDestinationUrl('');
      setOwnerUid('');
      setHubMode(false);
      onCreated(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create QR code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-qr-title"
    >
      <div className="bg-[#0D0D10] border border-white/[0.14] rounded-3xl w-full max-w-lg p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.10]">
          <h2 id="create-qr-title" className="text-lg font-semibold text-white">
            Create Dynamic QR Code
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-white/55 hover:text-white p-1.5 rounded-xl hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-white/75 mb-1.5">QR Category</label>
            <div className="grid grid-cols-3 gap-2">
              {QR_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'border-[#68EF3F] bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                      : 'border-white/[0.14] bg-[#141418] text-white/75 hover:bg-white/[0.08]'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {category === 'social_media' && (
            <div>
              <label htmlFor="qr-platform" className="block text-xs font-medium text-white/75 mb-1.5">
                Social Platform
              </label>
              <select
                id="qr-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              >
                {SOCIAL_PLATFORMS.map((p) => (
                  <option key={p} value={p} className="bg-[#141418] text-white">
                    {PLATFORM_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="qr-business-name" className="block text-xs font-medium text-white/75 mb-1.5">
                Business / Brand Name (optional)
              </label>
              <input
                id="qr-business-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g., Harbor Bistro"
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              />
            </div>

            <div>
              <label htmlFor="qr-dest-label" className="block text-xs font-medium text-white/75 mb-1.5">
                Link Purpose / Label (optional)
              </label>
              <input
                id="qr-dest-label"
                type="text"
                value={destinationLabel}
                onChange={(e) => setDestinationLabel(e.target.value)}
                placeholder={category === 'custom_url' ? 'e.g., Dinner Menu' : 'e.g., Front Counter'}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              />
            </div>
          </div>

          {isAdmin && users.length > 0 && (
            <div>
              <label htmlFor="qr-owner" className="block text-xs font-medium text-white/75 mb-1.5">
                Assign to Customer Account (optional)
              </label>
              <select
                id="qr-owner"
                value={ownerUid}
                onChange={(e) => setOwnerUid(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              >
                <option value="" className="bg-[#141418] text-white">
                  Unassigned Inventory (Claim via Activation Code)
                </option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid} className="bg-[#141418] text-white">
                    {u.displayName ? `${u.displayName} (${u.email})` : u.email}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="qr-dest-url" className="block text-xs font-medium text-white/75 mb-1.5">
              Destination HTTPS URL (leave blank to configure on first scan)
            </label>
            <input
              id="qr-dest-url"
              type="url"
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder={
                category === 'google_review'
                  ? 'https://g.page/r/your-business/review'
                  : category === 'social_media'
                    ? 'https://instagram.com/yourhandle'
                    : 'https://yourdomain.com/menu'
              }
              className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
            />
            <p className="text-xs text-white/50 mt-1.5">
              {destinationUrl.trim()
                ? 'Setting a destination now activates and locks it for customers.'
                : 'Leaving the URL blank generates an unconfigured QR and a one-time activation code.'}
            </p>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#141418] border border-white/[0.12] cursor-pointer">
            <input
              type="checkbox"
              checked={hubMode}
              onChange={(e) => setHubMode(e.target.checked)}
              className="mt-0.5 rounded border-white/30 bg-black text-[#68EF3F] focus:ring-[#68EF3F]"
            />
            <span className="text-xs leading-relaxed">
              <span className="font-semibold text-white block">Enable Smart Hub Mode</span>
              <span className="text-white/55">
                Scanners open a multi-link business landing page with Google Review AI drafting instead of a single URL redirect.
              </span>
            </span>
          </label>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-white/[0.10]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Generate QR Code</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
