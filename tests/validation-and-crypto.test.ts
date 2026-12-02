import { describe, expect, it } from 'vitest';
import { validateDestinationUrl } from '../src/lib/validation/qr.ts';
import {
  formatSecretHint,
  generateActivationSecret,
  generatePublicCode,
  hashActivationSecret,
  verifyActivationSecret,
} from '../src/server/security/crypto.ts';
import { generateBatchInventoryCsv } from '../src/server/services/print-export.ts';
import { buildPermanentQrUrl, generateQrSvg } from '../src/server/services/qr-render.ts';

describe('Destination URL validation (no SSRF, strict HTTPS)', () => {
  it('rejects unsafe schemes, local/private hosts, and non-HTTPS URLs', () => {
    expect(validateDestinationUrl('http://example.com', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('javascript:alert(1)', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('data:text/html,<script>', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://localhost:3000/test', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://127.0.0.1/admin', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://169.254.169.254/latest', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://192.168.1.10/menu', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://127.0.0.2/internal', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://0.0.0.0/internal', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://100.64.0.1/cgnat', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://[::ffff:127.0.0.1]/loopback', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://[fe80::1]/link-local', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://app.localhost/admin', 'custom_url').valid).toBe(false);
    expect(validateDestinationUrl('https://user:pass@example.com', 'custom_url').valid).toBe(false);
  });

  it('validates google_review domains strictly', () => {
    expect(
      validateDestinationUrl('https://g.page/r/CdE12345/review', 'google_review').valid
    ).toBe(true);
    expect(
      validateDestinationUrl('https://search.google.com/local/writereview?placeid=abc', 'google_review').valid
    ).toBe(true);
    expect(
      validateDestinationUrl('https://maps.app.goo.gl/xyz123', 'google_review').valid
    ).toBe(true);
    expect(
      validateDestinationUrl('https://evil-review-phish.com/google', 'google_review').valid
    ).toBe(false);
  });

  it('validates social_media platform-specific hosts and allows other HTTPS', () => {
    expect(
      validateDestinationUrl('https://instagram.com/foliocafe', 'social_media', 'instagram').valid
    ).toBe(true);
    expect(
      validateDestinationUrl('https://facebook.com/foliocafe', 'social_media', 'instagram').valid
    ).toBe(false);
    expect(
      validateDestinationUrl('https://wa.me/15551234567', 'social_media', 'whatsapp').valid
    ).toBe(true);
    expect(
      validateDestinationUrl('https://threads.net/@foliocafe', 'social_media', 'other').valid
    ).toBe(true);
  });

  it('accepts valid HTTPS custom_url destinations', () => {
    const res = validateDestinationUrl('  https://harborbistro.example/menu  ', 'custom_url');
    expect(res.valid).toBe(true);
    expect(res.normalizedUrl).toBe('https://harborbistro.example/menu');
  });
});

describe('Cryptographic QR codes & activation secret hashing', () => {
  it('generates non-sequential random public codes and activation secrets', () => {
    const codes = new Set(Array.from({ length: 20 }, () => generatePublicCode(8)));
    expect(codes.size).toBe(20);
    for (const c of codes) {
      expect(c).toMatch(/^[A-Z2-9]{8}$/);
    }

    const secret = generateActivationSecret();
    expect(secret).toMatch(/^ACT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(formatSecretHint(secret)).toMatch(/^••••-[A-Z2-9]{4}$/);
  });

  it('verifies salted scrypt activation hashes case-insensitively and rejects wrong secrets', () => {
    const secret = generateActivationSecret();
    const hash = hashActivationSecret(secret);
    expect(hash).not.toContain(secret);
    expect(verifyActivationSecret(secret, hash)).toBe(true);
    expect(verifyActivationSecret(secret.toLowerCase(), hash)).toBe(true);
    expect(verifyActivationSecret('ACT-WRONG-CODE-1234', hash)).toBe(false);
  });
});

describe('Shared QR rendering & secret-free CSV inventory', () => {
  it('encodes permanent /q/[code] URL into SVG with quiet zone', async () => {
    const permanentUrl = buildPermanentQrUrl('https://folioqr.example', 'A8F2K9M4');
    expect(permanentUrl).toBe('https://folioqr.example/q/A8F2K9M4');
    const svg = await generateQrSvg(permanentUrl);
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox=');
  });

  it('excludes activation secrets from exported batch CSV inventory and neutralizes formula cells', () => {
    const csv = generateBatchInventoryCsv({
      origin: 'https://folioqr.example',
      batchCode: 'B-123456',
      items: [
        {
          id: 1,
          publicCode: 'A8F2K9M4',
          category: 'google_review',
          platform: null,
          ownerUid: null,
          createdByUid: 'admin-uid',
          businessId: null,
          hubMode: false,
          batchId: 1,
          templateId: 1,
          status: 'unconfigured',
          destinationUrl: null,
          destinationLabel: null,
          businessName: null,
          configuredByUid: null,
          configuredAt: null,
          scanCount: 0,
          createdAt: new Date('2026-11-21T00:00:00Z'),
          updatedAt: new Date('2026-11-21T00:00:00Z'),
        },
      ],
    });
    expect(csv).toContain('A8F2K9M4');
    expect(csv).toContain('https://folioqr.example/q/A8F2K9M4');
    expect(csv.toLowerCase()).not.toContain('secret');
    expect(csv).not.toContain('ACT-');

    const formulaCsv = generateBatchInventoryCsv({
      origin: 'https://folioqr.example',
      batchCode: '+SUM(1,2)',
      items: [
        {
          id: 2,
          publicCode: 'B9G3L8N5',
          category: 'custom_url',
          platform: null,
          ownerUid: '=CMD|"/C calc"!A0',
          createdByUid: 'admin-uid',
          businessId: null,
          hubMode: false,
          batchId: 1,
          templateId: 1,
          status: 'active',
          destinationUrl: 'https://example.com',
          destinationLabel: null,
          businessName: null,
          configuredByUid: null,
          configuredAt: null,
          scanCount: 0,
          createdAt: new Date('2026-11-21T00:00:00Z'),
          updatedAt: new Date('2026-11-21T00:00:00Z'),
        },
      ],
    });
    expect(formulaCsv).toContain("'+SUM(1,2)");
    expect(formulaCsv).toContain("'=CMD|");
  });
});
