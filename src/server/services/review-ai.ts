import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  businesses,
  businessUsage,
  categoryCatalog,
  categoryTags,
  outboxEvents,
  promptTemplates,
  qrCodes,
  reviewGenerationJobs,
} from '../../db/schema.ts';
import {
  aiAssistantOutputSchema,
  BUSINESS_CATEGORIES,
  BUSINESS_CATEGORY_LABELS,
  getPromptKeyForCategory,
  REVIEW_LANGUAGE_LABELS,
  type BusinessCategorySlug,
  type ReviewLanguage,
} from '../../lib/validation/qr.ts';
import {
  acquireReviewSessionLock,
  checkAndStartSessionCooldown,
  releaseReviewSessionLock,
  reviewIpRateLimiter,
  reviewSessionWindowLimiter,
} from '../security/rate-limit.ts';
import { recordAuditLog } from './audit.ts';
import { DomainError } from './qr-codes.ts';
import { ensureCatalogSeeded, getCurrentPeriodKey } from './smart-hub.ts';
import type { UserProfile } from './users.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new DomainError(
      'AI review drafting is temporarily unavailable because GEMINI_API_KEY is not configured.',
      503
    );
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

export type AiAssistantOutput = {
  status: 'ready' | 'needs_more_detail';
  reviewDraft: string;
  followUpQuestion: string;
};

export function buildReviewAssistantPrompt(params: {
  businessName: string;
  categorySlug: BusinessCategorySlug;
  rating: number;
  selectedTags: Array<{ label: string; sentiment: string }>;
  otherDetail?: string | null;
  comments?: string | null;
  language: ReviewLanguage;
}): string {
  const tagLines =
    params.selectedTags.length > 0
      ? params.selectedTags.map((t) => `- ${t.label} (${t.sentiment})`).join('\n')
      : '- None selected';

  const parts = [
    `Business Name: ${params.businessName}`,
    `Verified Business Category: ${BUSINESS_CATEGORY_LABELS[params.categorySlug]} (${params.categorySlug})`,
    `Star Rating Selected by Customer: ${params.rating} / 5`,
    `Requested Output Language: ${REVIEW_LANGUAGE_LABELS[params.language]} (${params.language})`,
    '',
    'Selected Experience Tags:',
    tagLines,
  ];

  if (params.otherDetail && params.otherDetail.trim().length > 0) {
    parts.push('', `Other Highlight: ${params.otherDetail.trim()}`);
  }
  if (params.comments && params.comments.trim().length > 0) {
    parts.push('', `Customer Comment: ${params.comments.trim()}`);
  } else {
    parts.push('', 'Customer Comment: None');
  }

  parts.push(
    '',
    'Instruction:',
    '- Return JSON strictly matching the response schema.',
    '- If there are selected tags, an other highlight, or a comment, write a helpful reviewDraft in the requested language and set status="ready" with followUpQuestion="".',
    '- If there are NO tags, NO other highlight, and NO comment, set status="needs_more_detail", reviewDraft="", and ask one short polite followUpQuestion.'
  );

  return parts.join('\n');
}

export async function runGeminiReviewDraft(params: {
  systemPrompt: string;
  businessName: string;
  categorySlug: BusinessCategorySlug;
  rating: number;
  selectedTags: Array<{ label: string; sentiment: string }>;
  otherDetail?: string | null;
  comments?: string | null;
  language: ReviewLanguage;
}): Promise<AiAssistantOutput> {
  const ai = getGeminiClient();
  const userPrompt = buildReviewAssistantPrompt(params);

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: userPrompt,
    config: {
      systemInstruction: params.systemPrompt,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          status: {
            type: Type.STRING,
            enum: ['ready', 'needs_more_detail'],
          },
          reviewDraft: {
            type: Type.STRING,
            description: 'Generated first-person review draft grounded strictly in user inputs.',
          },
          followUpQuestion: {
            type: Type.STRING,
            description: 'Short follow-up prompt when status is needs_more_detail, else empty string.',
          },
        },
        required: ['status', 'reviewDraft', 'followUpQuestion'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new DomainError('AI assistant returned an empty response.', 502);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new DomainError('AI assistant returned malformed JSON.', 502);
  }

  const validated = aiAssistantOutputSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new DomainError(
      validated.error.issues[0]?.message ?? 'AI response failed output contract validation.',
      502
    );
  }

  return validated.data;
}

async function resolveActivePromptTemplate(categorySlug: BusinessCategorySlug) {
  await ensureCatalogSeeded();
  const templateKey = getPromptKeyForCategory(categorySlug);
  if (!templateKey) {
    throw new DomainError(`Unsupported business category "${categorySlug}".`, 400);
  }

  const [activeTpl] = await db
    .select()
    .from(promptTemplates)
    .where(and(eq(promptTemplates.templateKey, templateKey), eq(promptTemplates.isActive, true)))
    .orderBy(desc(promptTemplates.version))
    .limit(1);

  if (!activeTpl) {
    throw new DomainError(`No active prompt template configured for ${templateKey}.`, 500);
  }
  return activeTpl;
}

function timingSafeBearerEquals(authHeader: string | undefined, expectedSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice('Bearer '.length).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expectedSecret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function finalizeJobResult(params: {
  jobUuid: string;
  outboxId?: number | null;
  status: 'completed' | 'failed';
  output?: AiAssistantOutput;
  errorCode?: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const updatedJobs = await tx
      .update(reviewGenerationJobs)
      .set({
        status: params.status,
        assistantStatus: params.output?.status ?? null,
        reviewDraft: params.output?.reviewDraft ?? null,
        followUpQuestion: params.output?.followUpQuestion ?? null,
        errorCode: params.errorCode ?? null,
        attemptCount: sql`${reviewGenerationJobs.attemptCount} + 1`,
        completedAt: new Date(),
      })
      .where(
        and(
          eq(reviewGenerationJobs.jobUuid, params.jobUuid),
          inArray(reviewGenerationJobs.status, ['queued', 'processing'])
        )
      )
      .returning({ id: reviewGenerationJobs.id });

    if (updatedJobs.length > 0 && params.outboxId) {
      await tx
        .update(outboxEvents)
        .set({
          status: params.status === 'completed' ? 'completed' : 'failed',
          attempts: sql`${outboxEvents.attempts} + 1`,
          lastError: params.errorCode ?? null,
          dispatchedAt: new Date(),
        })
        .where(eq(outboxEvents.id, params.outboxId));
    }
  });
}

async function dispatchJobExecution(params: {
  jobUuid: string;
  outboxId: number;
  sessionId: string;
  systemPrompt: string;
  promptTemplateKey: string;
  promptTemplateVersion: number;
  businessName: string;
  categorySlug: BusinessCategorySlug;
  rating: number;
  selectedTags: Array<{ label: string; sentiment: string }>;
  otherDetail: string | null;
  comments: string | null;
  language: ReviewLanguage;
}): Promise<void> {
  try {
    await db
      .update(reviewGenerationJobs)
      .set({ status: 'processing' })
      .where(
        and(
          eq(reviewGenerationJobs.jobUuid, params.jobUuid),
          eq(reviewGenerationJobs.status, 'queued')
        )
      );

    const n8nWebhookUrl = process.env.N8N_REVIEW_WEBHOOK_URL?.trim();
    const n8nSecret = process.env.N8N_REVIEW_WEBHOOK_SECRET?.trim();

    if (n8nWebhookUrl && /^https?:\/\//i.test(n8nWebhookUrl)) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (n8nSecret) {
          headers.Authorization = `Bearer ${n8nSecret}`;
        }
        const webhookRes = await fetch(n8nWebhookUrl, {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(6000),
          body: JSON.stringify({
            jobUuid: params.jobUuid,
            promptTemplateKey: params.promptTemplateKey,
            promptTemplateVersion: params.promptTemplateVersion,
            businessName: params.businessName,
            categorySlug: params.categorySlug,
            rating: params.rating,
            tags: params.selectedTags,
            otherDetail: params.otherDetail,
            comments: params.comments,
            language: params.language,
          }),
        });

        if (webhookRes.ok) {
          const body = (await webhookRes.json().catch(() => ({}))) as Record<string, unknown>;
          const directCheck = aiAssistantOutputSchema.safeParse(body.result ?? body);
          if (directCheck.success) {
            await finalizeJobResult({
              jobUuid: params.jobUuid,
              outboxId: params.outboxId,
              status: 'completed',
              output: directCheck.data,
            });
            return;
          }
          // Accepted asynchronously by n8n — mark outbox dispatched and wait for callback
          await db
            .update(outboxEvents)
            .set({
              status: 'dispatched',
              attempts: sql`${outboxEvents.attempts} + 1`,
              dispatchedAt: new Date(),
            })
            .where(eq(outboxEvents.id, params.outboxId));
          return;
        }
      } catch (webhookErr) {
        console.warn('n8n webhook dispatch fell back to direct server Gemini call:', webhookErr);
      }
    }

    // Direct server-side Gemini execution (default or seamless fallback)
    const output = await runGeminiReviewDraft({
      systemPrompt: params.systemPrompt,
      businessName: params.businessName,
      categorySlug: params.categorySlug,
      rating: params.rating,
      selectedTags: params.selectedTags,
      otherDetail: params.otherDetail,
      comments: params.comments,
      language: params.language,
    });

    await finalizeJobResult({
      jobUuid: params.jobUuid,
      outboxId: params.outboxId,
      status: 'completed',
      output,
    });
  } catch (err) {
    const errorCode =
      err instanceof DomainError ? `DOMAIN_${err.statusCode}` : 'AI_GENERATION_FAILED';
    console.error('Review generation job failed:', err);
    await finalizeJobResult({
      jobUuid: params.jobUuid,
      outboxId: params.outboxId,
      status: 'failed',
      errorCode,
    });
  } finally {
    releaseReviewSessionLock(params.sessionId);
  }
}

export async function createAndDispatchReviewJob(params: {
  publicCode: string;
  sessionId: string;
  idempotencyKey: string;
  rating: number;
  tagIds: number[];
  otherDetail?: string;
  comments?: string;
  language: ReviewLanguage;
  clientIp: string;
}) {
  await ensureCatalogSeeded();
  const normalizedCode = params.publicCode.trim().toUpperCase();

  // Check idempotency first — return existing job without re-charging quota or rate limits
  const [existingJob] = await db
    .select()
    .from(reviewGenerationJobs)
    .where(eq(reviewGenerationJobs.idempotencyKey, params.idempotencyKey))
    .limit(1);

  if (existingJob) {
    return existingJob;
  }

  // Enforce IP rate limit, session window, cooldown, and concurrency lock
  const ipLimit = reviewIpRateLimiter.consume(params.clientIp);
  if (!ipLimit.allowed) {
    throw new DomainError(
      `Too many requests. Please try again in ${ipLimit.retryAfterSeconds} seconds.`,
      429
    );
  }

  const sessionLimit = reviewSessionWindowLimiter.consume(`${params.clientIp}:${params.sessionId}`);
  if (!sessionLimit.allowed) {
    throw new DomainError(
      `You have reached the review draft limit for this session. Try again in ${sessionLimit.retryAfterSeconds} seconds.`,
      429
    );
  }

  const cooldown = checkAndStartSessionCooldown(params.sessionId, 10_000);
  if (!cooldown.allowed) {
    throw new DomainError(
      `Please wait ${cooldown.retryAfterSeconds} seconds before requesting another draft.`,
      429
    );
  }

  const lock = acquireReviewSessionLock(params.sessionId);
  if (!lock.allowed) {
    throw new DomainError(lock.reason ?? 'A review draft is already running.', 429);
  }

  try {
    const [qr] = await db
      .select()
      .from(qrCodes)
      .where(eq(qrCodes.publicCode, normalizedCode))
      .limit(1);

    if (!qr) {
      throw new DomainError('QR code not found.', 404);
    }
    if (qr.status !== 'active') {
      throw new DomainError('This QR code is not currently active.', 410);
    }

    let businessRow: typeof businesses.$inferSelect | null = null;
    if (qr.businessId) {
      const [foundBiz] = await db
        .select()
        .from(businesses)
        .where(eq(businesses.id, qr.businessId))
        .limit(1);
      businessRow = foundBiz ?? null;
    }

    if (businessRow && !businessRow.aiAssistantEnabled) {
      throw new DomainError('AI review assistant is disabled for this business.', 403);
    }

    const rawCategorySlug = businessRow ? businessRow.categorySlug : 'other';
    if (!(BUSINESS_CATEGORIES as readonly string[]).includes(rawCategorySlug)) {
      throw new DomainError('Business category is misconfigured; cannot safely draft review.', 400);
    }
    const categorySlug = rawCategorySlug as BusinessCategorySlug;
    const promptTpl = await resolveActivePromptTemplate(categorySlug);

    // Strictly validate that all selected tags belong to THIS business category and are active
    const uniqueTagIds = Array.from(new Set(params.tagIds));
    let selectedTagRows: Array<{ id: number; label: string; sentiment: string }> = [];

    if (uniqueTagIds.length > 0) {
      const [catRow] = await db
        .select({ id: categoryCatalog.id })
        .from(categoryCatalog)
        .where(eq(categoryCatalog.slug, categorySlug))
        .limit(1);

      if (!catRow) {
        throw new DomainError('Business category catalog record missing.', 500);
      }

      const foundTags = await db
        .select({
          id: categoryTags.id,
          label: categoryTags.label,
          sentiment: categoryTags.sentiment,
        })
        .from(categoryTags)
        .where(
          and(
            eq(categoryTags.categoryId, catRow.id),
            eq(categoryTags.isActive, true),
            inArray(categoryTags.id, uniqueTagIds)
          )
        );

      if (foundTags.length !== uniqueTagIds.length) {
        throw new DomainError(
          'One or more selected experience tags do not belong to this business category.',
          400
        );
      }
      selectedTagRows = foundTags;
    }

    const periodKey = getCurrentPeriodKey();
    const jobUuid = crypto.randomUUID();
    const businessName =
      businessRow?.name ?? qr.businessName ?? qr.destinationLabel ?? 'Local Business';

    const created = await db.transaction(async (tx) => {
      if (businessRow) {
        const [usage] = await tx
          .select()
          .from(businessUsage)
          .where(
            and(
              eq(businessUsage.businessId, businessRow.id),
              eq(businessUsage.periodKey, periodKey)
            )
          )
          .limit(1);

        if (!usage) {
          if (businessRow.monthlyAiQuota <= 0) {
            throw new DomainError('Monthly AI review quota exhausted for this business.', 429);
          }
          await tx.insert(businessUsage).values({
            businessId: businessRow.id,
            periodKey,
            generationCount: 1,
          });
        } else {
          const updatedUsage = await tx
            .update(businessUsage)
            .set({
              generationCount: sql`${businessUsage.generationCount} + 1`,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(businessUsage.id, usage.id),
                sql`${businessUsage.generationCount} < ${businessRow.monthlyAiQuota}`
              )
            )
            .returning();

          if (updatedUsage.length === 0) {
            throw new DomainError('Monthly AI review quota exhausted for this business.', 429);
          }
        }
      }

      const [job] = await tx
        .insert(reviewGenerationJobs)
        .values({
          jobUuid,
          businessId: businessRow?.id ?? null,
          qrCodeId: qr.id,
          sessionId: params.sessionId,
          idempotencyKey: params.idempotencyKey,
          rating: params.rating,
          experienceTagIds: uniqueTagIds,
          otherDetail: params.otherDetail?.trim() || null,
          comments: params.comments?.trim() || null,
          language: params.language,
          status: 'queued',
          promptTemplateKey: promptTpl.templateKey,
          promptTemplateVersion: promptTpl.version,
        })
        .returning();

      const [outbox] = await tx
        .insert(outboxEvents)
        .values({
          eventType: 'review.generate.requested',
          payload: {
            jobUuid: job.jobUuid,
            businessId: businessRow?.id ?? null,
            categorySlug,
            promptTemplateKey: promptTpl.templateKey,
            promptTemplateVersion: promptTpl.version,
          },
          status: 'pending',
        })
        .returning();

      return { job, outbox };
    });

    // Fire asynchronous execution & release lock cleanly when finished
    setImmediate(() => {
      void dispatchJobExecution({
        jobUuid: created.job.jobUuid,
        outboxId: created.outbox.id,
        sessionId: params.sessionId,
        systemPrompt: promptTpl.systemPrompt,
        promptTemplateKey: promptTpl.templateKey,
        promptTemplateVersion: promptTpl.version,
        businessName,
        categorySlug,
        rating: params.rating,
        selectedTags: selectedTagRows,
        otherDetail: params.otherDetail?.trim() || null,
        comments: params.comments?.trim() || null,
        language: params.language,
      });
    });

    return created.job;
  } catch (err) {
    releaseReviewSessionLock(params.sessionId);
    throw err;
  }
}

export async function getReviewJobStatus(jobUuid: string) {
  const [job] = await db
    .select({
      jobUuid: reviewGenerationJobs.jobUuid,
      status: reviewGenerationJobs.status,
      assistantStatus: reviewGenerationJobs.assistantStatus,
      reviewDraft: reviewGenerationJobs.reviewDraft,
      followUpQuestion: reviewGenerationJobs.followUpQuestion,
      errorCode: reviewGenerationJobs.errorCode,
      promptTemplateKey: reviewGenerationJobs.promptTemplateKey,
      promptTemplateVersion: reviewGenerationJobs.promptTemplateVersion,
      createdAt: reviewGenerationJobs.createdAt,
      completedAt: reviewGenerationJobs.completedAt,
    })
    .from(reviewGenerationJobs)
    .where(eq(reviewGenerationJobs.jobUuid, jobUuid))
    .limit(1);

  if (!job) {
    throw new DomainError('Review generation job not found.', 404);
  }
  return job;
}

export async function completeReviewJobFromCallback(
  authHeader: string | undefined,
  payload: {
    jobUuid: string;
    status: 'completed' | 'failed';
    result?: AiAssistantOutput;
    errorCode?: string;
  }
) {
  const expectedSecret = process.env.N8N_REVIEW_WEBHOOK_SECRET?.trim();
  if (!expectedSecret || !timingSafeBearerEquals(authHeader, expectedSecret)) {
    throw new DomainError('Unauthorized callback signature.', 401);
  }

  const [job] = await db
    .select()
    .from(reviewGenerationJobs)
    .where(eq(reviewGenerationJobs.jobUuid, payload.jobUuid))
    .limit(1);
  if (!job) {
    throw new DomainError('Job not found.', 404);
  }

  if (job.status === 'completed' || job.status === 'failed') {
    return job;
  }

  const [outbox] = await db
    .select()
    .from(outboxEvents)
    .where(sql`${outboxEvents.payload}->>'jobUuid' = ${payload.jobUuid}`)
    .orderBy(desc(outboxEvents.id))
    .limit(1);

  await finalizeJobResult({
    jobUuid: payload.jobUuid,
    outboxId: outbox?.id ?? null,
    status: payload.status,
    output: payload.result,
    errorCode: payload.errorCode,
  });

  return getReviewJobStatus(payload.jobUuid);
}

export async function listPromptTemplatesAdmin() {
  await ensureCatalogSeeded();
  return db
    .select()
    .from(promptTemplates)
    .orderBy(asc(promptTemplates.categorySlug), desc(promptTemplates.version));
}

export async function createPromptTemplateVersionAdmin(
  admin: UserProfile,
  input: {
    categorySlug: BusinessCategorySlug;
    systemPrompt: string;
    activate: boolean;
  }
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can edit prompt templates.', 403);
  }
  await ensureCatalogSeeded();

  const templateKey = getPromptKeyForCategory(input.categorySlug);
  if (!templateKey) {
    throw new DomainError('Invalid business category.', 400);
  }

  const latest = await db
    .select({ version: promptTemplates.version })
    .from(promptTemplates)
    .where(eq(promptTemplates.templateKey, templateKey))
    .orderBy(desc(promptTemplates.version))
    .limit(1);

  const nextVersion = (latest[0]?.version ?? 0) + 1;

  const created = await db.transaction(async (tx) => {
    if (input.activate) {
      await tx
        .update(promptTemplates)
        .set({ isActive: false })
        .where(eq(promptTemplates.templateKey, templateKey));
    }

    const [row] = await tx
      .insert(promptTemplates)
      .values({
        categorySlug: input.categorySlug,
        templateKey,
        version: nextVersion,
        systemPrompt: input.systemPrompt,
        isActive: input.activate,
        createdByUid: admin.uid,
      })
      .returning();

    return row;
  });

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'prompt_template.create',
    targetType: 'prompt_template',
    targetId: `${templateKey}@v${nextVersion}`,
    metadata: { activate: input.activate },
  });

  return created;
}

export async function activatePromptTemplateVersionAdmin(admin: UserProfile, templateId: number) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can activate or rollback prompt versions.', 403);
  }

  const [target] = await db
    .select()
    .from(promptTemplates)
    .where(eq(promptTemplates.id, templateId))
    .limit(1);

  if (!target) {
    throw new DomainError('Prompt template version not found.', 404);
  }

  const activated = await db.transaction(async (tx) => {
    await tx
      .update(promptTemplates)
      .set({ isActive: false })
      .where(eq(promptTemplates.templateKey, target.templateKey));

    const [row] = await tx
      .update(promptTemplates)
      .set({ isActive: true })
      .where(eq(promptTemplates.id, target.id))
      .returning();

    return row;
  });

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'prompt_template.activate',
    targetType: 'prompt_template',
    targetId: `${activated.templateKey}@v${activated.version}`,
    metadata: { templateId: activated.id },
  });

  return activated;
}

export async function testPromptTemplateAdmin(
  admin: UserProfile,
  input: {
    categorySlug: BusinessCategorySlug;
    businessName: string;
    rating: number;
    tagLabels: string[];
    comments?: string;
    language: ReviewLanguage;
    systemPromptOverride?: string;
  }
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can test prompt templates.', 403);
  }
  const activeTpl = await resolveActivePromptTemplate(input.categorySlug);
  const systemPrompt = input.systemPromptOverride?.trim() || activeTpl.systemPrompt;

  const output = await runGeminiReviewDraft({
    systemPrompt,
    businessName: input.businessName,
    categorySlug: input.categorySlug,
    rating: input.rating,
    selectedTags: input.tagLabels.map((label) => ({ label, sentiment: 'positive' })),
    comments: input.comments ?? null,
    language: input.language,
  });

  return {
    templateKey: activeTpl.templateKey,
    version: activeTpl.version,
    output,
  };
}

export async function getAdminAiOperationsOverview(admin: UserProfile) {
  if (admin.role !== 'admin') {
    throw new DomainError('Administrator privileges required.', 403);
  }
  await ensureCatalogSeeded();

  const [jobs, outbox] = await Promise.all([
    db
      .select()
      .from(reviewGenerationJobs)
      .orderBy(desc(reviewGenerationJobs.createdAt))
      .limit(80),
    db.select().from(outboxEvents).orderBy(desc(outboxEvents.createdAt)).limit(80),
  ]);

  const counts = {
    total: jobs.length,
    completed: jobs.filter((j) => j.status === 'completed').length,
    processing: jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length,
    failed: jobs.filter((j) => j.status === 'failed').length,
  };

  return {
    counts,
    jobs,
    outbox,
    webhookConfigured: Boolean(process.env.N8N_REVIEW_WEBHOOK_URL?.trim()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}
