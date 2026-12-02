import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { validateBusinessLogoInput } from '../lib/validation/qr.ts';

async function compressLogoFile(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Only PNG, JPEG, or WebP images are supported for business logos.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Source logo file must be under 5 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read selected image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  if (file.size <= 160_000) {
    const check = validateBusinessLogoInput(rawDataUrl);
    if (check.valid && check.normalizedUrl) return check.normalizedUrl;
  }

  // Downscale cleanly to 512x512 max so persisted data URL stays compact (< 200 KB)
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode selected image.'));
    el.src = rawDataUrl;
  });

  const maxSide = 512;
  const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image processing is unavailable in this browser.');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const webp = canvas.toDataURL('image/webp', 0.85);
  const candidate = webp.startsWith('data:image/webp')
    ? webp
    : canvas.toDataURL('image/jpeg', 0.85);

  const check = validateBusinessLogoInput(candidate);
  if (!check.valid || !check.normalizedUrl) {
    throw new Error(check.error ?? 'Compressed logo still exceeds the 256 KB limit.');
  }
  return check.normalizedUrl;
}

export function BusinessLogoUploader({
  value,
  onChange,
  label = 'Business Logo',
}: {
  value: string;
  onChange: (nextUrl: string) => void;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    setUploadError(null);
    try {
      const optimized = await compressLogoFile(file);
      onChange(optimized);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process logo.');
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-white/75">{label}</label>
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-2xl bg-[#141418] border border-white/[0.14]">
        <div className="w-14 h-14 rounded-xl bg-[#0D0D10] border border-white/[0.12] flex items-center justify-center overflow-hidden shrink-0">
          {value ? (
            <img
              src={value}
              alt="Business logo preview"
              width={56}
              height={56}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImagePlus className="w-5 h-5 text-white/35" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 min-w-0 w-full space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
            >
              {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
              <span>{processing ? 'Optimizing…' : 'Upload PNG/JPG/WebP'}</span>
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  setUploadError(null);
                  onChange('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#FF77B4] bg-white/[0.06] hover:bg-white/[0.12] rounded-xl"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
          <input
            type="text"
            value={value.startsWith('data:image/') ? '' : value}
            onChange={(e) => {
              setUploadError(null);
              onChange(e.target.value);
            }}
            placeholder={
              value.startsWith('data:image/')
                ? 'Uploaded image stored securely (paste HTTPS URL to replace)'
                : 'Or paste public HTTPS logo URL (https://...)'
            }
            className="w-full px-3 py-1.5 text-xs font-mono bg-[#0D0D10] border border-white/[0.12] rounded-xl text-white placeholder:text-white/35"
          />
          {uploadError && <p className="text-xs text-[#FF77B4]">{uploadError}</p>}
        </div>
      </div>
    </div>
  );
}
