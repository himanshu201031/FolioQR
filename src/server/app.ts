import express, { type Request, type Response } from 'express';
import {
  activateQrSchema,
  adminAssignQrSchema,
  adminBusinessLinksSchema,
  adminPatchBusinessSchema,
  adminUpdateDestinationSchema,
  adminUpdateStatusSchema,
  CHANGE_REQUEST_STATUSES,
  createBatchSchema,
  createBusinessLinkSchema,
  createCategorySchema,
  createCategoryTagSchema,
  createChangeRequestSchema,
  createPromptTemplateSchema,
  createQrSchema,
  createTemplateSchema,
  generateBatchUserSchema,
  generateReviewSchema,
  hubClickEventSchema,
  insertSheetPdfSchema,
  n8nReviewCallbackSchema,
  QR_CATEGORIES,
  QR_STATUSES,
  reorderBusinessLinksSchema,
  reviewChangeRequestSchema,
  testPromptTemplateSchema,
  updateBatchTemplateSchema,
  updateBusinessLinkSchema,
  updateCategoryTagSchema,
  updateProfileSchema,
  updateQrTemplateSelectionSchema,
  updateTemplateSchema,
  upsertBusinessSchema,
  type ChangeRequestStatus,
  type QrCategory,
  type QrStatus,
} from '../lib/validation/qr.ts';
import { z } from 'zod';
import { optionalAuth, requireAdmin, requireAuth, type AuthRequest } from './middleware/auth.ts';
import {
  activationRateLimiter,
  batchCreationRateLimiter,
  qrCreationRateLimiter,
} from './security/rate-limit.ts';
import { getAnalyticsSummary } from './services/analytics.ts';
import { listAuditLogs, listDestinationChangeLogs } from './services/audit.ts';
import {
  listAllChangeRequests,
  listChangeRequestsForQr,
  reviewChangeRequest,
  submitDestinationChangeRequest,
} from './services/change-requests.ts';
import {
  generateA4SheetPdf,
  generateActivationInsertSheetPdf,
  generateBatchInventoryCsv,
  generateBatchZipBuffer,
  generateSingleTemplatePdf,
} from './services/print-export.ts';
import {
  activateQrCode,
  adminAssignOwner,
  adminReissueActivationCredential,
  adminRevokeActivationCredentials,
  adminUpdateDestination,
  adminUpdateStatus,
  createBatchQrCodes,
  createSingleQrCode,
  DomainError,
  generateDynamicQrBatch,
  getAdminOverviewStats,
  getBatchDetailForUser,
  getCustomerOverviewStats,
  getPublicQrByCode,
  getQrByIdForUser,
  listBatchesForAdmin,
  listBatchesForUser,
  listQrCodes,
  recordScanEvent,
  updateBatchTemplateForUser,
  updateQrTemplateSelection,
  verifyQrCodesOwnership,
} from './services/qr-codes.ts';
import {
  buildPermanentQrUrl,
  generateQrPngBuffer,
  generateQrSvg,
  generateTemplateCompositeSvg,
} from './services/qr-render.ts';
import {
  activatePromptTemplateVersionAdmin,
  completeReviewJobFromCallback,
  createAndDispatchReviewJob,
  createPromptTemplateVersionAdmin,
  getAdminAiOperationsOverview,
  getReviewJobStatus,
  listPromptTemplatesAdmin,
  testPromptTemplateAdmin,
} from './services/review-ai.ts';
import {
  adminCreateOrUpdateBusiness,
  createBusinessLinkAdmin,
  createCategoryTagAdmin,
  deleteBusinessLinkAdmin,
  generateQrForBusinessAdmin,
  getBusinessAdminDetail,
  getBusinessAdminPreview,
  getBusinessForOwner,
  getBusinessHubAnalytics,
  getPublicSmartHubByCode,
  linkQrCodesToBusinessAdmin,
  listAllBusinessesAdmin,
  listCategoriesWithTags,
  recordPublicHubLinkClick,
  reorderBusinessLinksAdmin,
  replaceBusinessLinksAdmin,
  updateBusinessLinkAdmin,
  updateCategoryTagAdmin,
  upsertBusinessForOwner,
  upsertCategoryAdmin,
} from './services/smart-hub.ts';
import {
  createTemplate,
  getDefaultTemplateForCategory,
  getTemplateById,
  listTemplates,
  updateTemplate,
} from './services/templates.ts';
import { listAllUsers, updateUserDisplayName } from './services/users.ts';

export function resolvePublicOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const rawProto =
    typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim().toLowerCase() : req.protocol || 'http';
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const firstHost = (Array.isArray(rawHostHeader) ? rawHostHeader[0] : rawHostHeader)
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(firstHost) ? firstHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

function safeDownloadFilename(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, '-');
  return cleaned.length > 0 ? cleaned : 'download';
}

function handleError(res: Response, error: unknown): void {
  if (error instanceof DomainError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error('Unhandled API error:', error);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
}

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export interface ApiAppOptions {
  serveSpaShell?: (req: Request, res: Response, statusCode: number) => Promise<void>;
}

export function createApiRouter(options?: ApiAppOptions): express.Router {
  const router = express.Router();

  // SEO Crawlability Endpoints
  router.get('/robots.txt', (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /login',
        'Allow: /signup',
        'Disallow: /api/',
        'Disallow: /dashboard/',
        'Disallow: /admin/',
        'Disallow: /q/',
        'Disallow: /hub/',
        'Disallow: /review/',
        'Disallow: /activate/',
        `Sitemap: ${origin}/sitemap.xml`,
      ].join('\n')
    );
  });

  router.get('/sitemap.xml', (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    const urls = [
      { loc: `${origin}/`, changefreq: 'weekly', priority: '1.0' },
      { loc: `${origin}/login`, changefreq: 'monthly', priority: '0.6' },
      { loc: `${origin}/signup`, changefreq: 'monthly', priority: '0.7' },
    ];
    const body = urls
      .map(
        (u) =>
          `  <url>\n    <loc>${u.loc}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`
    );
  });

  // Permanent Public QR Resolver: /q/:code (Smart Hub SPA or 307 Direct Redirect)
  router.get('/q/:code', async (req: Request, res: Response, next) => {
    try {
      const code = req.params.code;
      const resolution = await getPublicQrByCode(code);

      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      if (resolution.found && resolution.status === 'active') {
        void (async () => {
          const publicCode = resolution.publicCode;
          const { db } = await import('../db/index.ts');
          const { qrCodes } = await import('../db/schema.ts');
          const { eq } = await import('drizzle-orm');
          const rows = await db
            .select({ id: qrCodes.id, category: qrCodes.category })
            .from(qrCodes)
            .where(eq(qrCodes.publicCode, publicCode))
            .limit(1);
          if (rows[0]) {
            await recordScanEvent(rows[0].id, rows[0].category, req.headers['user-agent']);
          }
        })();

        if (resolution.hubMode) {
          if (options?.serveSpaShell) {
            await options.serveSpaShell(req, res, 200);
            return;
          }
          res.status(200).json({
            found: true,
            publicCode: resolution.publicCode,
            status: resolution.status,
            hubMode: true,
          });
          return;
        }

        if (resolution.destinationUrl) {
          res.redirect(307, resolution.destinationUrl);
          return;
        }
      }

      const unavailableStatuses = new Set(['disabled', 'archived', 'revoked', 'expired']);
      const statusCode = !resolution.found
        ? 404
        : resolution.status && unavailableStatuses.has(resolution.status)
          ? 410
          : 200;

      if (options?.serveSpaShell) {
        await options.serveSpaShell(req, res, statusCode);
        return;
      }

      res.status(statusCode).json({
        found: resolution.found,
        publicCode: resolution.publicCode,
        status: resolution.status ?? 'not_found',
      });
    } catch (error) {
      next(error);
    }
  });

  // Public Smart Hub & Review Flow SPA Shell Routes
  router.get(['/hub/:code', '/review/:code', '/review/:code/assistant'], async (req: Request, res: Response, next) => {
    try {
      const resolution = await getPublicQrByCode(req.params.code);
      res.setHeader('Cache-Control', 'no-store');
      const unavailableStatuses = new Set(['disabled', 'archived', 'revoked', 'expired']);
      const statusCode = !resolution.found
        ? 404
        : resolution.status && unavailableStatuses.has(resolution.status)
          ? 410
          : 200;

      if (options?.serveSpaShell) {
        await options.serveSpaShell(req, res, statusCode);
        return;
      }

      res.status(statusCode).json({
        found: resolution.found,
        publicCode: resolution.publicCode,
        status: resolution.status ?? 'not_found',
      });
    } catch (error) {
      next(error);
    }
  });

  // Public QR Lookup for Setup / Fallback Views
  router.get('/api/public/qr/:code', async (req: Request, res: Response) => {
    try {
      const resolution = await getPublicQrByCode(req.params.code);
      if (!resolution.found) {
        res.status(404).json({ found: false, publicCode: resolution.publicCode });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        found: true,
        publicCode: resolution.publicCode,
        category: resolution.category,
        platform: resolution.platform,
        status: resolution.status,
        businessName: resolution.businessName,
        destinationLabel: resolution.destinationLabel,
        hubMode: Boolean(resolution.hubMode),
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Public Smart Hub & Review Assistant Metadata Lookup
  router.get('/api/public/business/:code', async (req: Request, res: Response) => {
    try {
      const hub = await getPublicSmartHubByCode(req.params.code);
      res.setHeader('Cache-Control', 'no-store');
      if (!hub.found) {
        res.status(404).json(hub);
        return;
      }
      if (hub.status !== 'active') {
        const httpStatus = hub.status === 'unconfigured' || hub.status === 'unclaimed' ? 409 : 410;
        res.status(httpStatus).json(hub);
        return;
      }
      res.json(hub);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Public Smart Hub Destination Button Click Tracking
  router.post('/api/public/business/:code/click', async (req: Request, res: Response) => {
    try {
      const parsed = hubClickEventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid click event.' });
        return;
      }
      const result = await recordPublicHubLinkClick({
        code: req.params.code,
        linkId: parsed.data.linkId,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
        clientIp: req.ip || 'unknown',
      });
      res.json(result);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Public Star-Rating AI Review Assistant Job Endpoints
  router.post('/api/reviews/generate', async (req: Request, res: Response) => {
    try {
      const parsed = generateReviewSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review input.' });
        return;
      }
      const job = await createAndDispatchReviewJob({
        ...parsed.data,
        clientIp: req.ip || 'unknown',
      });
      res.status(202).json({
        job: {
          jobUuid: job.jobUuid,
          status: job.status,
          assistantStatus: job.assistantStatus,
          reviewDraft: job.reviewDraft,
          followUpQuestion: job.followUpQuestion,
          errorCode: job.errorCode,
          promptTemplateKey: job.promptTemplateKey,
          promptTemplateVersion: job.promptTemplateVersion,
        },
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/reviews/jobs/:jobUuid', async (req: Request, res: Response) => {
    try {
      const job = await getReviewJobStatus(req.params.jobUuid);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ job });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Internal Webhook Callback from n8n Review Orchestrator
  router.post('/api/internal/reviews/complete', async (req: Request, res: Response) => {
    try {
      const parsed = n8nReviewCallbackSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid callback payload.' });
        return;
      }
      const job = await completeReviewJobFromCallback(req.headers.authorization, parsed.data);
      res.json({ job });
    } catch (error) {
      handleError(res, error);
    }
  });

  // First-Time Activation & Atomic Save (Single URL or Smart Hub)
  router.post('/api/public/qr/:code/activate', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const clientKey = `${req.ip}:${req.params.code.toUpperCase()}`;
      const limit = activationRateLimiter.consume(clientKey);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        res.status(429).json({
          error: `Too many activation attempts. Please try again in ${limit.retryAfterSeconds} seconds.`,
        });
        return;
      }

      const parsed = activateQrSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
        return;
      }

      const updated = await activateQrCode({
        publicCode: req.params.code,
        destinationUrl: parsed.data.destinationUrl,
        platform: parsed.data.platform ?? null,
        businessName: parsed.data.businessName ?? null,
        destinationLabel: parsed.data.destinationLabel ?? null,
        activationCode: parsed.data.activationCode,
        businessCategory: parsed.data.businessCategory,
        branchName: parsed.data.branchName ?? null,
        description: parsed.data.description ?? null,
        logoUrl: parsed.data.logoUrl ?? null,
        hubLinks: parsed.data.hubLinks,
        requester: req.profile,
      });

      res.json({ qrCode: updated });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Public Published Templates Catalog
  router.get('/api/public/templates', async (req: Request, res: Response) => {
    try {
      const catParam = typeof req.query.category === 'string' ? req.query.category : undefined;
      const category =
        catParam && (QR_CATEGORIES as readonly string[]).includes(catParam)
          ? (catParam as QrCategory)
          : undefined;
      const templates = await listTemplates({ publishedOnly: true, category });
      res.json({ templates });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Current Authenticated Profile
  router.get('/api/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({ profile: req.profile });
  });

  router.patch('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = updateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
        return;
      }
      const updated = await updateUserDisplayName(req.profile!.uid, parsed.data.displayName);
      res.json({ profile: updated });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Customer Overview
  router.get('/api/overview', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const stats = await getCustomerOverviewStats(req.profile!.uid);
      res.json(stats);
    } catch (error) {
      handleError(res, error);
    }
  });

  // QR Codes CRUD & Exports (Ownership Enforced)
  router.get('/api/qr-codes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const catParam = typeof req.query.category === 'string' ? req.query.category : undefined;
      const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
      const searchParam = typeof req.query.search === 'string' ? req.query.search : undefined;
      const batchIdParam =
        typeof req.query.batchId === 'string' ? parsePositiveInt(req.query.batchId) : null;

      const category =
        catParam && (QR_CATEGORIES as readonly string[]).includes(catParam)
          ? (catParam as QrCategory)
          : undefined;
      const status: QrStatus | 'inactive' | undefined =
        statusParam === 'inactive'
          ? 'inactive'
          : statusParam && (QR_STATUSES as readonly string[]).includes(statusParam)
            ? (statusParam as QrStatus)
            : undefined;

      const items = await listQrCodes({
        requester: req.profile!,
        category,
        status,
        batchId: batchIdParam ?? undefined,
        search: searchParam,
      });

      res.json({ qrCodes: items });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/qr-codes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const limit = qrCreationRateLimiter.consume(req.profile!.uid);
      if (!limit.allowed) {
        res.status(429).json({
          error: `QR creation rate limit reached. Retry in ${limit.retryAfterSeconds}s.`,
        });
        return;
      }

      const parsed = createQrSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid QR request.' });
        return;
      }

      const created = await createSingleQrCode({
        actor: req.profile!,
        ...parsed.data,
      });

      res.status(201).json(created);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/qr-codes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const numericId = parsePositiveInt(req.params.id);
      const detail = await getQrByIdForUser(numericId ?? req.params.id, req.profile!);
      res.json({
        ...detail,
        permanentUrl: buildPermanentQrUrl(resolvePublicOrigin(req), detail.qrCode.publicCode),
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch('/api/qr-codes/:id/template', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const parsed = updateQrTemplateSelectionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid template ID.' });
        return;
      }

      const updated = await updateQrTemplateSelection({
        id,
        requester: req.profile!,
        templateId: parsed.data.templateId,
      });

      res.json({ qrCode: updated });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/qr-codes/:id/qr.svg', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const detail = await getQrByIdForUser(id, req.profile!);
      const permanentUrl = buildPermanentQrUrl(resolvePublicOrigin(req), detail.qrCode.publicCode);
      const svg = await generateQrSvg(permanentUrl);
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:"
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadFilename(`qr-${detail.qrCode.publicCode}.svg`)}"`
      );
      res.send(svg);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/qr-codes/:id/qr.png', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const detail = await getQrByIdForUser(id, req.profile!);
      const permanentUrl = buildPermanentQrUrl(resolvePublicOrigin(req), detail.qrCode.publicCode);
      const png = await generateQrPngBuffer(permanentUrl, 1024);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadFilename(`qr-${detail.qrCode.publicCode}.png`)}"`
      );
      res.send(png);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/qr-codes/:id/preview.svg', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const detail = await getQrByIdForUser(id, req.profile!);
      const templateIdQuery =
        typeof req.query.templateId === 'string' ? parsePositiveInt(req.query.templateId) : null;
      const tpl = templateIdQuery
        ? await getTemplateById(templateIdQuery)
        : detail.template ?? (await getDefaultTemplateForCategory(detail.qrCode.category as QrCategory));

      if (!tpl || (req.profile!.role !== 'admin' && !tpl.isPublished)) {
        res.status(404).json({ error: 'No compatible published template found.' });
        return;
      }
      if (!tpl.compatibleCategories.includes(detail.qrCode.category)) {
        res.status(400).json({ error: 'Template is not compatible with this QR category.' });
        return;
      }

      const permanentUrl = buildPermanentQrUrl(resolvePublicOrigin(req), detail.qrCode.publicCode);
      const svg = await generateTemplateCompositeSvg({
        permanentUrl,
        publicCode: detail.qrCode.publicCode,
        template: tpl,
        businessName: detail.qrCode.businessName ?? detail.qrCode.destinationLabel,
      });

      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:"
      );
      res.send(svg);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/qr-codes/:id/export.pdf', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const detail = await getQrByIdForUser(id, req.profile!);
      const templateIdQuery =
        typeof req.query.templateId === 'string' ? parsePositiveInt(req.query.templateId) : null;
      const tpl = templateIdQuery
        ? await getTemplateById(templateIdQuery)
        : detail.template ?? (await getDefaultTemplateForCategory(detail.qrCode.category as QrCategory));

      if (
        !tpl ||
        (req.profile!.role !== 'admin' && !tpl.isPublished) ||
        !tpl.compatibleCategories.includes(detail.qrCode.category)
      ) {
        res.status(400).json({ error: 'Compatible published print template not found.' });
        return;
      }

      const pdfBytes = await generateSingleTemplatePdf({
        origin: resolvePublicOrigin(req),
        qr: detail.qrCode,
        template: tpl,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadFilename(`folioqr-${detail.qrCode.publicCode}-${tpl.slug}.pdf`)}"`
      );
      res.send(Buffer.from(pdfBytes));
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/qr-codes/:id/export-a4.pdf', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const detail = await getQrByIdForUser(id, req.profile!);
      const templateIdQuery =
        typeof req.query.templateId === 'string' ? parsePositiveInt(req.query.templateId) : null;
      const tpl = templateIdQuery
        ? await getTemplateById(templateIdQuery)
        : detail.template ?? (await getDefaultTemplateForCategory(detail.qrCode.category as QrCategory));

      if (
        !tpl ||
        (req.profile!.role !== 'admin' && !tpl.isPublished) ||
        !tpl.compatibleCategories.includes(detail.qrCode.category)
      ) {
        res.status(400).json({ error: 'Compatible published print template not found.' });
        return;
      }

      const copies = Math.min(12, Math.max(1, parsePositiveInt(String(req.query.copies ?? '6')) ?? 6));
      const items = Array.from({ length: copies }, () => detail.qrCode);

      const pdfBytes = await generateA4SheetPdf({
        origin: resolvePublicOrigin(req),
        items,
        template: tpl,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadFilename(`folioqr-${detail.qrCode.publicCode}-a4-sheet.pdf`)}"`
      );
      res.send(Buffer.from(pdfBytes));
    } catch (error) {
      handleError(res, error);
    }
  });

  // Dynamic QR Code Generator (Customer & Admin Batch Creation + Print Template Placement + Combined Export)
  router.get('/api/batches', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const batches = await listBatchesForUser(req.profile!);
      res.json({ batches });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/batches/generate', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const limit = batchCreationRateLimiter.consume(req.profile!.uid);
      if (!limit.allowed) {
        res.status(429).json({
          error: `Batch generation rate limit reached. Retry in ${limit.retryAfterSeconds}s.`,
        });
        return;
      }

      const parsed = generateBatchUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid generator input.' });
        return;
      }

      const created = await generateDynamicQrBatch({
        actor: req.profile!,
        ...parsed.data,
      });

      res.status(201).json(created);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/batches/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const detail = await getBatchDetailForUser(id, req.profile!);
      res.json(detail);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch('/api/batches/:id/template', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const parsed = updateBatchTemplateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid template ID.' });
        return;
      }
      const result = await updateBatchTemplateForUser({
        batchId: id,
        requester: req.profile!,
        templateId: parsed.data.templateId,
      });
      res.json(result);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/batches/:id/export.zip', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const { batch, items } = await getBatchDetailForUser(id, req.profile!);
      if (items.length === 0) {
        res.status(404).json({ error: 'No QR codes found in this batch.' });
        return;
      }
      const templateIdQuery =
        typeof req.query.templateId === 'string' ? parsePositiveInt(req.query.templateId) : null;
      const resolvedTplId = templateIdQuery ?? items[0].templateId;
      const tpl = resolvedTplId
        ? await getTemplateById(resolvedTplId)
        : await getDefaultTemplateForCategory(batch.category as QrCategory);

      if (
        !tpl ||
        (req.profile!.role !== 'admin' && !tpl.isPublished) ||
        !tpl.compatibleCategories.includes(batch.category)
      ) {
        res.status(400).json({ error: 'No compatible published print template found for export.' });
        return;
      }

      const zipBuf = await generateBatchZipBuffer({
        origin: resolvePublicOrigin(req),
        items,
        template: tpl,
        batchCode: batch.batchCode,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadFilename(`batch-${batch.batchCode}.zip`)}"`
      );
      res.send(zipBuf);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/batches/:id/export-a4.pdf', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const { batch, items } = await getBatchDetailForUser(id, req.profile!);
      if (items.length === 0) {
        res.status(404).json({ error: 'No QR codes found in this batch.' });
        return;
      }
      const templateIdQuery =
        typeof req.query.templateId === 'string' ? parsePositiveInt(req.query.templateId) : null;
      const resolvedTplId = templateIdQuery ?? items[0].templateId;
      const tpl = resolvedTplId
        ? await getTemplateById(resolvedTplId)
        : await getDefaultTemplateForCategory(batch.category as QrCategory);

      if (
        !tpl ||
        (req.profile!.role !== 'admin' && !tpl.isPublished) ||
        !tpl.compatibleCategories.includes(batch.category)
      ) {
        res.status(400).json({ error: 'No compatible published print template found for A4 sheet.' });
        return;
      }

      const pdfBytes = await generateA4SheetPdf({
        origin: resolvePublicOrigin(req),
        items,
        template: tpl,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadFilename(`batch-${batch.batchCode}-a4-sheet.pdf`)}"`
      );
      res.send(Buffer.from(pdfBytes));
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/batches/:id/inventory.csv', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const { batch, items } = await getBatchDetailForUser(id, req.profile!);
      const csv = generateBatchInventoryCsv({
        origin: resolvePublicOrigin(req),
        items,
        batchCode: batch.batchCode,
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadFilename(`batch-${batch.batchCode}-inventory.csv`)}"`
      );
      res.send(csv);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post(
    '/api/batches/insert-sheet.pdf',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = insertSheetPdfSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid insert sheet payload.' });
          return;
        }
        await verifyQrCodesOwnership(
          parsed.data.items.map((item) => item.publicCode),
          req.profile!
        );
        const pdfBytes = await generateActivationInsertSheetPdf({
          origin: resolvePublicOrigin(req),
          batchCode: parsed.data.batchCode,
          items: parsed.data.items,
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeDownloadFilename(`batch-${parsed.data.batchCode}-activation-inserts.pdf`)}"`
        );
        res.send(Buffer.from(pdfBytes));
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  // ==================== SUPER ADMIN ROUTES ====================
  router.get('/api/admin/overview', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const stats = await getAdminOverviewStats();
      const recentChanges = await listDestinationChangeLogs(undefined, 10);
      res.json({ ...stats, recentChanges });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch(
    '/api/admin/qr-codes/:id/destination',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid QR code ID.' });
          return;
        }
        const parsed = adminUpdateDestinationSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update input.' });
          return;
        }

        const updated = await adminUpdateDestination({
          id,
          admin: req.profile!,
          ...parsed.data,
        });
        res.json({ qrCode: updated });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.patch('/api/admin/qr-codes/:id/status', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const parsed = adminUpdateStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status input.' });
        return;
      }

      const updated = await adminUpdateStatus({
        id,
        admin: req.profile!,
        status: parsed.data.status,
        reason: parsed.data.reason,
      });
      res.json({ qrCode: updated });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch('/api/admin/qr-codes/:id/owner', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid QR code ID.' });
        return;
      }
      const parsed = adminAssignQrSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid owner input.' });
        return;
      }

      const updated = await adminAssignOwner({
        id,
        admin: req.profile!,
        ownerUid: parsed.data.ownerUid,
      });
      res.json({ qrCode: updated });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post(
    '/api/admin/qr-codes/:id/reissue-activation',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid QR code ID.' });
          return;
        }
        const reissued = await adminReissueActivationCredential({
          id,
          admin: req.profile!,
        });
        res.json(reissued);
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.post(
    '/api/admin/qr-codes/:id/revoke-activation',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid QR code ID.' });
          return;
        }
        await adminRevokeActivationCredentials({
          id,
          admin: req.profile!,
        });
        res.json({ revoked: true });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.get('/api/admin/batches', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const batches = await listBatchesForAdmin();
      res.json({ batches });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/batches', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const limit = batchCreationRateLimiter.consume(req.profile!.uid);
      if (!limit.allowed) {
        res.status(429).json({
          error: `Batch generation rate limit reached. Retry in ${limit.retryAfterSeconds}s.`,
        });
        return;
      }

      const parsed = createBatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid batch payload.' });
        return;
      }

      const created = await createBatchQrCodes({
        actor: req.profile!,
        ...parsed.data,
      });

      res.status(201).json(created);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/batches/:id/export.zip', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const batches = await listBatchesForAdmin();
      const batch = batches.find((b) => b.id === id);
      if (!batch) {
        res.status(404).json({ error: 'Batch not found.' });
        return;
      }
      const items = await listQrCodes({ requester: req.profile!, batchId: id });
      if (items.length === 0) {
        res.status(404).json({ error: 'No QR codes found in this batch.' });
        return;
      }
      const tpl =
        (items[0].templateId ? await getTemplateById(items[0].templateId) : null) ??
        (await getDefaultTemplateForCategory(batch.category as QrCategory));
      if (!tpl) {
        res.status(400).json({ error: 'No template available for batch export.' });
        return;
      }

      const zipBuf = await generateBatchZipBuffer({
        origin: resolvePublicOrigin(req),
        items,
        template: tpl,
        batchCode: batch.batchCode,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="batch-${batch.batchCode}.zip"`);
      res.send(zipBuf);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get(
    '/api/admin/batches/:id/export-a4.pdf',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid batch ID.' });
          return;
        }
        const batches = await listBatchesForAdmin();
        const batch = batches.find((b) => b.id === id);
        if (!batch) {
          res.status(404).json({ error: 'Batch not found.' });
          return;
        }
        const items = await listQrCodes({ requester: req.profile!, batchId: id });
        const tpl =
          (items[0]?.templateId ? await getTemplateById(items[0].templateId) : null) ??
          (await getDefaultTemplateForCategory(batch.category as QrCategory));
        if (!tpl) {
          res.status(400).json({ error: 'No template available for A4 sheet export.' });
          return;
        }

        const pdfBytes = await generateA4SheetPdf({
          origin: resolvePublicOrigin(req),
          items,
          template: tpl,
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="batch-${batch.batchCode}-a4-sheet.pdf"`
        );
        res.send(Buffer.from(pdfBytes));
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.get(
    '/api/admin/batches/:id/inventory.csv',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid batch ID.' });
          return;
        }
        const batches = await listBatchesForAdmin();
        const batch = batches.find((b) => b.id === id);
        if (!batch) {
          res.status(404).json({ error: 'Batch not found.' });
          return;
        }
        const items = await listQrCodes({ requester: req.profile!, batchId: id });
        const csv = generateBatchInventoryCsv({
          origin: resolvePublicOrigin(req),
          items,
          batchCode: batch.batchCode,
        });

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="batch-${batch.batchCode}-inventory.csv"`
        );
        res.send(csv);
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.get('/api/admin/users', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const users = await listAllUsers();
      res.json({ users });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/templates', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const templates = await listTemplates({ publishedOnly: false });
      res.json({ templates });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/templates', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createTemplateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid template payload.' });
        return;
      }
      const created = await createTemplate(parsed.data, req.profile!.uid, req.profile!.email);
      res.status(201).json({ template: created });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch('/api/admin/templates/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid template ID.' });
        return;
      }
      const parsed = updateTemplateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid template update.' });
        return;
      }
      const updated = await updateTemplate(id, parsed.data, req.profile!.uid, req.profile!.email);
      if (!updated) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      res.json({ template: updated });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/audit-logs', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const [auditLogs, destinationChanges] = await Promise.all([
        listAuditLogs(100),
        listDestinationChangeLogs(undefined, 100),
      ]);
      res.json({ auditLogs, destinationChanges });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Customer Analytics & Change Requests
  router.get('/api/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const daysParam = typeof req.query.days === 'string' ? parsePositiveInt(req.query.days) : null;
      const summary = await getAnalyticsSummary({
        scope: 'customer',
        uid: req.profile!.uid,
        days: daysParam ?? 14,
      });
      res.json(summary);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get(
    '/api/qr-codes/:id/change-requests',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid QR code ID.' });
          return;
        }
        const requests = await listChangeRequestsForQr(id, req.profile!);
        res.json({ requests });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.post(
    '/api/qr-codes/:id/change-requests',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid QR code ID.' });
          return;
        }
        const parsed = createChangeRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid change request.' });
          return;
        }
        const created = await submitDestinationChangeRequest({
          qrCodeId: id,
          requester: req.profile!,
          ...parsed.data,
        });
        res.status(201).json({ request: created });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  // Admin Analytics, Change Request Queue & Printable Insert Sheet
  router.get('/api/admin/analytics', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const daysParam = typeof req.query.days === 'string' ? parsePositiveInt(req.query.days) : null;
      const summary = await getAnalyticsSummary({
        scope: 'admin',
        days: daysParam ?? 14,
      });
      res.json(summary);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/change-requests', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
      const statusFilter =
        statusParam && (CHANGE_REQUEST_STATUSES as readonly string[]).includes(statusParam)
          ? (statusParam as ChangeRequestStatus)
          : undefined;
      const requests = await listAllChangeRequests(req.profile!, statusFilter);
      res.json({ requests });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post(
    '/api/admin/change-requests/:id/review',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid request ID.' });
          return;
        }
        const parsed = reviewChangeRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review payload.' });
          return;
        }
        const reviewed = await reviewChangeRequest({
          requestId: id,
          admin: req.profile!,
          ...parsed.data,
        });
        res.json({ request: reviewed });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.post(
    '/api/admin/batches/insert-sheet.pdf',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = insertSheetPdfSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid insert sheet payload.' });
          return;
        }
        const pdfBytes = await generateActivationInsertSheetPdf({
          origin: resolvePublicOrigin(req),
          batchCode: parsed.data.batchCode,
          items: parsed.data.items,
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="batch-${parsed.data.batchCode}-activation-inserts.pdf"`
        );
        res.send(Buffer.from(pdfBytes));
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  // ==================== BUSINESS OWNER WORKSPACE ROUTES ====================
  router.get('/api/business/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const [ownerData, categories] = await Promise.all([
        getBusinessForOwner(req.profile!.uid),
        listCategoriesWithTags(false),
      ]);
      res.json({
        business: ownerData?.business ?? null,
        links: ownerData?.links ?? [],
        usage: ownerData?.usage ?? null,
        qrCodes: ownerData?.qrCodes ?? [],
        categories,
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.put('/api/business/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = upsertBusinessSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid business profile.' });
        return;
      }
      const business = await upsertBusinessForOwner(req.profile!, parsed.data);
      res.json({ business });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/business/usage', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const ownerData = await getBusinessForOwner(req.profile!.uid);
      res.json({ usage: ownerData?.usage ?? null });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/business/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const daysParam = typeof req.query.days === 'string' ? parsePositiveInt(req.query.days) : null;
      const analytics = await getBusinessHubAnalytics(req.profile!, null, daysParam ?? 14);
      res.json(analytics);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/business/qr-codes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const items = await listQrCodes({ requester: req.profile! });
      res.json({ qrCodes: items });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/business/change-requests', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const bodySchema = createChangeRequestSchema.extend({
        qrCodeId: z.number().int().positive(),
      });
      const parsed = bodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid change request.' });
        return;
      }
      const created = await submitDestinationChangeRequest({
        qrCodeId: parsed.data.qrCodeId,
        requester: req.profile!,
        requestedUrl: parsed.data.requestedUrl,
        requestedPlatform: parsed.data.requestedPlatform ?? null,
        reason: parsed.data.reason,
      });
      res.status(201).json({ request: created });
    } catch (error) {
      handleError(res, error);
    }
  });

  // ==================== SUPER ADMIN SMART HUB, CATEGORIES & AI OPS ====================
  router.get('/api/admin/businesses', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const businessesList = await listAllBusinessesAdmin();
      res.json({ businesses: businessesList });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/businesses', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = upsertBusinessSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid business input.' });
        return;
      }
      const business = await adminCreateOrUpdateBusiness(req.profile!, null, parsed.data);
      res.status(201).json({ business });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/businesses/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const detail = await getBusinessAdminDetail(req.profile!, id);
      res.json(detail);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/businesses/:id/preview', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const preview = await getBusinessAdminPreview(req.profile!, id);
      res.setHeader('Cache-Control', 'no-store');
      res.json(preview);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/businesses/:id/analytics', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const daysParam = typeof req.query.days === 'string' ? parsePositiveInt(req.query.days) : null;
      const analytics = await getBusinessHubAnalytics(req.profile!, id, daysParam ?? 14);
      res.json(analytics);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch('/api/admin/businesses/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const parsed = adminPatchBusinessSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid business update.' });
        return;
      }
      const business = await adminCreateOrUpdateBusiness(req.profile!, id, parsed.data);
      res.json({ business });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.put('/api/admin/businesses/:id/links/reorder', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const parsed = reorderBusinessLinksSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reorder payload.' });
        return;
      }
      const links = await reorderBusinessLinksAdmin(req.profile!, id, parsed.data.linkIds);
      res.json({ links });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.put('/api/admin/businesses/:id/links', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const parsed = adminBusinessLinksSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid links payload.' });
        return;
      }
      const links = await replaceBusinessLinksAdmin(req.profile!, id, parsed.data.links);
      res.json({ links });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/businesses/:id/links', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid business ID.' });
        return;
      }
      const parsed = createBusinessLinkSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid link input.' });
        return;
      }
      const link = await createBusinessLinkAdmin(req.profile!, id, parsed.data);
      res.status(201).json({ link });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch(
    '/api/admin/businesses/:id/links/:linkId',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        const linkId = parsePositiveInt(req.params.linkId);
        if (!id || !linkId) {
          res.status(400).json({ error: 'Invalid business or link ID.' });
          return;
        }
        const parsed = updateBusinessLinkSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid link update.' });
          return;
        }
        const link = await updateBusinessLinkAdmin(req.profile!, id, linkId, parsed.data);
        res.json({ link });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.delete(
    '/api/admin/businesses/:id/links/:linkId',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        const linkId = parsePositiveInt(req.params.linkId);
        if (!id || !linkId) {
          res.status(400).json({ error: 'Invalid business or link ID.' });
          return;
        }
        const result = await deleteBusinessLinkAdmin(req.profile!, id, linkId);
        res.json(result);
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.post(
    '/api/admin/businesses/:id/generate-qr',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid business ID.' });
          return;
        }
        const schema = z.object({
          category: z.enum(QR_CATEGORIES).optional(),
          destinationLabel: z.string().trim().max(120).nullable().optional(),
        });
        const parsed = schema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid QR options.' });
          return;
        }
        const qrCode = await generateQrForBusinessAdmin(req.profile!, id, parsed.data);
        res.status(201).json({
          qrCode,
          permanentUrl: buildPermanentQrUrl(resolvePublicOrigin(req), qrCode.publicCode),
        });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.post(
    '/api/admin/businesses/:id/link-qrs',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid business ID.' });
          return;
        }
        const schema = z.object({
          qrCodeIds: z.array(z.number().int().positive()).min(1).max(100),
          hubMode: z.boolean().default(true),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid QR link payload.' });
          return;
        }
        const updated = await linkQrCodesToBusinessAdmin(
          req.profile!,
          id,
          parsed.data.qrCodeIds,
          parsed.data.hubMode
        );
        res.json({ qrCodes: updated });
      } catch (error) {
        handleError(res, error);
      }
    }
  );

  router.get('/api/admin/categories', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const categories = await listCategoriesWithTags(true);
      res.json({ categories });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/categories', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createCategorySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid category payload.' });
        return;
      }
      const category = await upsertCategoryAdmin(req.profile!, parsed.data);
      res.json({ category });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/tags', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createCategoryTagSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid tag payload.' });
        return;
      }
      const tag = await createCategoryTagAdmin(req.profile!, parsed.data);
      res.status(201).json({ tag });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.patch('/api/admin/tags/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid tag ID.' });
        return;
      }
      const parsed = updateCategoryTagSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid tag update.' });
        return;
      }
      const tag = await updateCategoryTagAdmin(req.profile!, id, parsed.data);
      res.json({ tag });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/prompts', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const prompts = await listPromptTemplatesAdmin();
      res.json({ prompts });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/prompts', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createPromptTemplateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid prompt payload.' });
        return;
      }
      const prompt = await createPromptTemplateVersionAdmin(req.profile!, parsed.data);
      res.status(201).json({ prompt });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/prompts/:id/activate', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid prompt ID.' });
        return;
      }
      const prompt = await activatePromptTemplateVersionAdmin(req.profile!, id);
      res.json({ prompt });
    } catch (error) {
      handleError(res, error);
    }
  });

  router.post('/api/admin/prompts/test', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = testPromptTemplateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid test prompt input.' });
        return;
      }
      const result = await testPromptTemplateAdmin(req.profile!, parsed.data);
      res.json(result);
    } catch (error) {
      handleError(res, error);
    }
  });

  router.get('/api/admin/operations/jobs', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const overview = await getAdminAiOperationsOverview(req.profile!);
      res.json(overview);
    } catch (error) {
      handleError(res, error);
    }
  });

  return router;
}
