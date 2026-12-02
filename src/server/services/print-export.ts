import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import { REVIEW_PRINT_CARDS } from '../../lib/reviewPrintCards.ts';
import type { QrCodeRow } from './qr-codes.ts';
import {
  buildPermanentQrUrl,
  generateQrPngBuffer,
  generateQrSvg,
  loadReviewCardPngBuffer,
} from './qr-render.ts';
import type { QrTemplateRecord } from './templates.ts';

const MM_TO_PT = 72 / 25.4;

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function drawCropMarks(page: PDFPage, widthPt: number, heightPt: number, bleedPt: number): void {
  const markLen = 4 * MM_TO_PT;
  const color = rgb(0.45, 0.5, 0.58);
  const corners = [
    [bleedPt, bleedPt],
    [widthPt - bleedPt, bleedPt],
    [bleedPt, heightPt - bleedPt],
    [widthPt - bleedPt, heightPt - bleedPt],
  ];

  for (const [cx, cy] of corners) {
    const xDir = cx < widthPt / 2 ? -1 : 1;
    const yDir = cy < heightPt / 2 ? -1 : 1;
    page.drawLine({
      start: { x: cx + xDir * 2, y: cy },
      end: { x: cx + xDir * (markLen + 2), y: cy },
      thickness: 0.4,
      color,
    });
    page.drawLine({
      start: { x: cx, y: cy + yDir * 2 },
      end: { x: cx, y: cy + yDir * (markLen + 2) },
      thickness: 0.4,
      color,
    });
  }
}

async function drawTemplateCardOnPage(params: {
  pdfDoc: PDFDocument;
  page: PDFPage;
  offsetXPt: number;
  offsetYPt: number;
  template: QrTemplateRecord;
  qr: QrCodeRow;
  permanentUrl: string;
}): Promise<void> {
  const { pdfDoc, page, offsetXPt, offsetYPt, template, qr, permanentUrl } = params;
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const monoFont = await pdfDoc.embedFont(StandardFonts.Courier);

  const widthPt = template.widthMm * MM_TO_PT;
  const heightPt = template.heightMm * MM_TO_PT;

  const variant = template.themeConfig.cardImageVariant;
  if (variant && REVIEW_PRINT_CARDS[variant]) {
    const spec = REVIEW_PRINT_CARDS[variant];
    const cardPngBytes = loadReviewCardPngBuffer(variant);
    const embeddedCard = await pdfDoc.embedPng(cardPngBytes);
    page.drawImage(embeddedCard, {
      x: offsetXPt,
      y: offsetYPt,
      width: widthPt,
      height: heightPt,
    });

    const scaleX = widthPt / spec.imageWidthPx;
    const scaleY = heightPt / spec.imageHeightPx;

    const maskXPt = offsetXPt + spec.maskX * scaleX;
    const maskYPt = offsetYPt + heightPt - (spec.maskY + spec.maskH) * scaleY;
    page.drawRectangle({
      x: maskXPt,
      y: maskYPt,
      width: spec.maskW * scaleX,
      height: spec.maskH * scaleY,
      color: rgb(1, 1, 1),
    });

    const qrPng = await generateQrPngBuffer(permanentUrl, 1024, 1, '#000000');
    const embeddedQr = await pdfDoc.embedPng(qrPng);
    const qrXPt = offsetXPt + spec.qrX * scaleX;
    const qrYPt = offsetYPt + heightPt - (spec.qrY + spec.qrSize) * scaleY;
    page.drawImage(embeddedQr, {
      x: qrXPt,
      y: qrYPt,
      width: spec.qrSize * scaleX,
      height: spec.qrSize * scaleY,
    });

    const codeWidth = monoFont.widthOfTextAtSize(qr.publicCode, 6);
    page.drawText(qr.publicCode, {
      x: offsetXPt + widthPt - codeWidth - 3 * MM_TO_PT,
      y: offsetYPt + 2.2 * MM_TO_PT,
      size: 6,
      font: monoFont,
      color: rgb(0.39, 0.45, 0.55),
    });
    return;
  }

  const bgColor = hexToRgb(template.themeConfig.backgroundHex);
  const accentColor = hexToRgb(template.themeConfig.accentHex);
  const textColor = hexToRgb(template.themeConfig.textHex);
  const mutedColor = hexToRgb(template.themeConfig.mutedTextHex);
  const borderColor = hexToRgb(template.themeConfig.borderHex);

  page.drawRectangle({
    x: offsetXPt,
    y: offsetYPt,
    width: widthPt,
    height: heightPt,
    color: bgColor,
    borderColor,
    borderWidth: 0.75,
  });

  const isCompactCard = template.themeConfig.layoutVariant === 'card';
  const titleText =
    qr.businessName && qr.businessName.trim().length > 0
      ? `${qr.businessName.trim()} — ${template.titleText}`
      : template.titleText;
  const safeTitle = titleText.slice(0, 44);

  const titleFontSize = isCompactCard ? 10.5 : 12.5;
  const subtitleFontSize = 7.8;

  if (isCompactCard) {
    const leftX = offsetXPt + 7 * MM_TO_PT;
    page.drawText(safeTitle, {
      x: leftX,
      y: offsetYPt + heightPt - 16 * MM_TO_PT,
      size: titleFontSize,
      font: boldFont,
      color: textColor,
      maxWidth: 36 * MM_TO_PT,
    });
    page.drawText(template.subtitleText.slice(0, 56), {
      x: leftX,
      y: offsetYPt + heightPt - 25 * MM_TO_PT,
      size: subtitleFontSize,
      font: regularFont,
      color: mutedColor,
      maxWidth: 36 * MM_TO_PT,
    });
    page.drawText(template.ctaText, {
      x: leftX,
      y: offsetYPt + 9 * MM_TO_PT,
      size: 8.5,
      font: boldFont,
      color: accentColor,
    });
  } else {
    const titleWidth = boldFont.widthOfTextAtSize(safeTitle, titleFontSize);
    page.drawText(safeTitle, {
      x: offsetXPt + Math.max(6 * MM_TO_PT, (widthPt - titleWidth) / 2),
      y: offsetYPt + heightPt - 12 * MM_TO_PT,
      size: titleFontSize,
      font: boldFont,
      color: textColor,
    });

    const sub = template.subtitleText.slice(0, 58);
    const subWidth = regularFont.widthOfTextAtSize(sub, subtitleFontSize);
    page.drawText(sub, {
      x: offsetXPt + Math.max(6 * MM_TO_PT, (widthPt - subWidth) / 2),
      y: offsetYPt + heightPt - 18.5 * MM_TO_PT,
      size: subtitleFontSize,
      font: regularFont,
      color: mutedColor,
    });

    const ctaSize = 9;
    const ctaWidth = boldFont.widthOfTextAtSize(template.ctaText, ctaSize);
    const ctaTopFromBottom = Math.max(
      7 * MM_TO_PT,
      heightPt - (template.qrYMm + template.qrSizeMm + 8.5) * MM_TO_PT
    );
    page.drawText(template.ctaText, {
      x: offsetXPt + Math.max(6 * MM_TO_PT, (widthPt - ctaWidth) / 2),
      y: offsetYPt + ctaTopFromBottom,
      size: ctaSize,
      font: boldFont,
      color: accentColor,
    });
  }

  // Embed high-resolution PNG QR image preserving quiet zone & exact mm placement
  const qrPng = await generateQrPngBuffer(permanentUrl, 1024);
  const embeddedQr = await pdfDoc.embedPng(qrPng);
  const qrSizePt = template.qrSizeMm * MM_TO_PT;
  const qrXPt = offsetXPt + template.qrXMm * MM_TO_PT;
  const qrYPt = offsetYPt + heightPt - (template.qrYMm + template.qrSizeMm) * MM_TO_PT;

  page.drawRectangle({
    x: qrXPt,
    y: qrYPt,
    width: qrSizePt,
    height: qrSizePt,
    color: rgb(1, 1, 1),
    borderColor,
    borderWidth: 0.5,
  });

  page.drawImage(embeddedQr, {
    x: qrXPt,
    y: qrYPt,
    width: qrSizePt,
    height: qrSizePt,
  });

  const codeWidth = monoFont.widthOfTextAtSize(qr.publicCode, 6.5);
  page.drawText(qr.publicCode, {
    x: offsetXPt + widthPt - codeWidth - 4 * MM_TO_PT,
    y: offsetYPt + 3 * MM_TO_PT,
    size: 6.5,
    font: monoFont,
    color: mutedColor,
  });
}

export async function generateSingleTemplatePdf(params: {
  origin: string;
  qr: QrCodeRow;
  template: QrTemplateRecord;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`FolioQR-${params.qr.publicCode}`);
  pdfDoc.setCreator('FolioQR Dynamic QR Platform');

  const bleedMm = params.template.hasBleedMarks ? 3 : 0;
  const pageWidthPt = (params.template.widthMm + bleedMm * 2) * MM_TO_PT;
  const pageHeightPt = (params.template.heightMm + bleedMm * 2) * MM_TO_PT;
  const page = pdfDoc.addPage([pageWidthPt, pageHeightPt]);

  const permanentUrl = buildPermanentQrUrl(params.origin, params.qr.publicCode);

  await drawTemplateCardOnPage({
    pdfDoc,
    page,
    offsetXPt: bleedMm * MM_TO_PT,
    offsetYPt: bleedMm * MM_TO_PT,
    template: params.template,
    qr: params.qr,
    permanentUrl,
  });

  if (params.template.hasBleedMarks) {
    drawCropMarks(page, pageWidthPt, pageHeightPt, bleedMm * MM_TO_PT);
  }

  return pdfDoc.save();
}

export async function generateA4SheetPdf(params: {
  origin: string;
  items: QrCodeRow[];
  template: QrTemplateRecord;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('FolioQR A4 Print Sheet');
  const a4WidthPt = 210 * MM_TO_PT;
  const a4HeightPt = 297 * MM_TO_PT;
  const marginMm = 10;
  const gapMm = 6;

  const usableWidthMm = 210 - marginMm * 2;
  const usableHeightMm = 297 - marginMm * 2;

  const cols = Math.max(1, Math.floor((usableWidthMm + gapMm) / (params.template.widthMm + gapMm)));
  const rows = Math.max(1, Math.floor((usableHeightMm + gapMm) / (params.template.heightMm + gapMm)));
  const perPage = cols * rows;

  const cards = params.items.length > 0 ? params.items : [];
  for (let i = 0; i < cards.length; i += perPage) {
    const page = pdfDoc.addPage([a4WidthPt, a4HeightPt]);
    const slice = cards.slice(i, i + perPage);

    for (let idx = 0; idx < slice.length; idx++) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const xMm = marginMm + col * (params.template.widthMm + gapMm);
      const yTopMm = marginMm + row * (params.template.heightMm + gapMm);
      const yBottomPt = a4HeightPt - (yTopMm + params.template.heightMm) * MM_TO_PT;

      await drawTemplateCardOnPage({
        pdfDoc,
        page,
        offsetXPt: xMm * MM_TO_PT,
        offsetYPt: yBottomPt,
        template: params.template,
        qr: slice[idx],
        permanentUrl: buildPermanentQrUrl(params.origin, slice[idx].publicCode),
      });
    }
  }

  return pdfDoc.save();
}

function csvCell(value: string | null | undefined): string {
  const raw = value ?? '';
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (
    neutralized.includes(',') ||
    neutralized.includes('"') ||
    neutralized.includes('\n') ||
    neutralized.includes('\r')
  ) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }
  return neutralized;
}

export function generateBatchInventoryCsv(params: {
  origin: string;
  items: QrCodeRow[];
  batchCode?: string | null;
}): string {
  const header = [
    'public_code',
    'permanent_url',
    'category',
    'platform',
    'status',
    'batch_code',
    'owner_uid',
    'created_at',
  ].join(',');

  const lines = params.items.map((item) =>
    [
      csvCell(item.publicCode),
      csvCell(buildPermanentQrUrl(params.origin, item.publicCode)),
      csvCell(item.category),
      csvCell(item.platform ?? ''),
      csvCell(item.status),
      csvCell(params.batchCode ?? ''),
      csvCell(item.ownerUid ?? ''),
      csvCell(item.createdAt.toISOString()),
    ].join(',')
  );

  return [header, ...lines].join('\n');
}

export async function generateBatchZipBuffer(params: {
  origin: string;
  items: QrCodeRow[];
  template: QrTemplateRecord;
  batchCode: string;
}): Promise<Buffer> {
  const zip = new JSZip();

  for (const item of params.items) {
    const permanentUrl = buildPermanentQrUrl(params.origin, item.publicCode);
    const pdfBytes = await generateSingleTemplatePdf({
      origin: params.origin,
      qr: item,
      template: params.template,
    });
    const svgText = await generateQrSvg(permanentUrl);
    zip.file(`pdf/${item.publicCode}.pdf`, pdfBytes);
    zip.file(`svg/${item.publicCode}.svg`, svgText);
  }

  const a4Pdf = await generateA4SheetPdf({
    origin: params.origin,
    items: params.items,
    template: params.template,
  });
  zip.file(`${params.batchCode}-a4-sheet.pdf`, a4Pdf);
  zip.file(
    `${params.batchCode}-inventory.csv`,
    generateBatchInventoryCsv({
      origin: params.origin,
      items: params.items,
      batchCode: params.batchCode,
    })
  );

  return zip.generateAsync({ type: 'nodebuffer' });
}

export async function generateActivationInsertSheetPdf(params: {
  origin: string;
  batchCode: string;
  items: Array<{ publicCode: string; oneTimeActivationSecret: string }>;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`FolioQR-Activation-Inserts-${params.batchCode}`);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const monoFont = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const a4WidthPt = 210 * MM_TO_PT;
  const a4HeightPt = 297 * MM_TO_PT;
  const marginMm = 10;
  const gapMm = 5;
  const cols = 2;
  const rows = 4;
  const perPage = cols * rows;
  const cardWidthMm = (210 - marginMm * 2 - gapMm) / cols;
  const cardHeightMm = (297 - marginMm * 2 - gapMm * (rows - 1)) / rows;

  for (let i = 0; i < params.items.length; i += perPage) {
    const page = pdfDoc.addPage([a4WidthPt, a4HeightPt]);
    const slice = params.items.slice(i, i + perPage);

    for (let idx = 0; idx < slice.length; idx++) {
      const item = slice[idx];
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const xMm = marginMm + col * (cardWidthMm + gapMm);
      const yTopMm = marginMm + row * (cardHeightMm + gapMm);
      const cardXPt = xMm * MM_TO_PT;
      const cardYPt = a4HeightPt - (yTopMm + cardHeightMm) * MM_TO_PT;
      const cardWPt = cardWidthMm * MM_TO_PT;
      const cardHPt = cardHeightMm * MM_TO_PT;

      page.drawRectangle({
        x: cardXPt,
        y: cardYPt,
        width: cardWPt,
        height: cardHPt,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.8, 0.84, 0.88),
        borderWidth: 0.75,
      });

      const permanentUrl = buildPermanentQrUrl(params.origin, item.publicCode);
      const qrPng = await generateQrPngBuffer(permanentUrl, 512);
      const embeddedQr = await pdfDoc.embedPng(qrPng);
      const qrSizePt = 28 * MM_TO_PT;

      page.drawImage(embeddedQr, {
        x: cardXPt + 5 * MM_TO_PT,
        y: cardYPt + (cardHPt - qrSizePt) / 2,
        width: qrSizePt,
        height: qrSizePt,
      });

      const textX = cardXPt + 37 * MM_TO_PT;
      page.drawText('FolioQR Activation Insert', {
        x: textX,
        y: cardYPt + cardHPt - 10 * MM_TO_PT,
        size: 9.5,
        font: boldFont,
        color: rgb(0.06, 0.09, 0.16),
      });

      page.drawText(`Batch: ${params.batchCode} · Code: ${item.publicCode}`, {
        x: textX,
        y: cardYPt + cardHPt - 16 * MM_TO_PT,
        size: 7.5,
        font: regularFont,
        color: rgb(0.35, 0.42, 0.5),
      });

      page.drawText('One-Time Activation Code:', {
        x: textX,
        y: cardYPt + cardHPt - 25 * MM_TO_PT,
        size: 7.5,
        font: boldFont,
        color: rgb(0.11, 0.31, 0.85),
      });

      page.drawText(item.oneTimeActivationSecret, {
        x: textX,
        y: cardYPt + cardHPt - 32 * MM_TO_PT,
        size: 9.5,
        font: monoFont,
        color: rgb(0.06, 0.09, 0.16),
      });

      page.drawText('1. Scan QR  2. Enter code  3. Lock URL', {
        x: textX,
        y: cardYPt + 8 * MM_TO_PT,
        size: 7,
        font: regularFont,
        color: rgb(0.35, 0.42, 0.5),
      });
    }
  }

  return pdfDoc.save();
}
