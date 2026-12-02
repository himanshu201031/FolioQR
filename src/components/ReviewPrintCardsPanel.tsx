import {
  Download,
  ImagePlus,
  Loader2,
  Move,
  Palette,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  Sticker,
  Trash2,
  Type,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildStickerDataUri,
  CARD_STICKERS,
  type CardStickerId,
} from '../lib/cardStickers.ts';
import {
  buildClientPermanentQrUrl,
  CARD_FONT_OPTIONS,
  createDefaultCardCustomization,
  DEFAULT_CARD_COPY,
  getCardFontCss,
  REVIEW_PRINT_CARD_LIST,
  type CardCustomization,
  type CardElement,
  type CardFontKey,
  type CardImageElement,
  type PrintCardTheme,
  type QrFrameStyle,
  type ReviewCardSpec,
  type ReviewCardVariant,
} from '../lib/reviewPrintCards.ts';
import type { QrCodeDto } from '../types/domain.ts';
import {
  getContrastTextHex,
  getDefaultQrPlacement,
  loadSavedQrPlacement,
  PrintCardTemplate,
  saveQrPlacementPreference,
  type QrPlacement,
} from './PrintCardTemplate.tsx';

type PrintChoice = 'both' | ReviewCardVariant;
type StudioTab = 'copy' | 'colors' | 'qrs' | 'images' | 'stickers';

const QR_INK_PRESETS = [
  { hex: '#000000', label: 'Pure Black' },
  { hex: '#0F172A', label: 'Slate Ink' },
  { hex: '#1D4ED8', label: 'Google Blue' },
  { hex: '#065F46', label: 'Deep Emerald' },
  { hex: '#7C2D12', label: 'Espresso' },
];

const QR_BG_PRESETS = [
  { hex: '#FFFFFF', label: 'Pure White' },
  { hex: '#F8FAFC', label: 'Cool Paper' },
  { hex: '#FFFBEB', label: 'Warm Ivory' },
];

const CTA_COLOR_PRESETS = [
  { hex: '', label: 'Card Default' },
  { hex: '#1D4ED8', label: 'Royal Blue' },
  { hex: '#059669', label: 'Emerald' },
  { hex: '#0F172A', label: 'Charcoal' },
  { hex: '#DC2626', label: 'Crimson' },
];

const CANVAS_BG_PRESETS = [
  { hex: '#FFFFFF', label: 'White' },
  { hex: '#F8FAFC', label: 'Paper' },
  { hex: '#FFFBEB', label: 'Cream' },
  { hex: '#EFF6FF', label: 'Ice Blue' },
  { hex: '#0F172A', label: 'Slate Dark' },
];

const BORDER_COLOR_PRESETS = [
  { hex: '', label: 'None' },
  { hex: '#1D4ED8', label: 'Blue' },
  { hex: '#EAB308', label: 'Gold' },
  { hex: '#059669', label: 'Emerald' },
  { hex: '#0F172A', label: 'Ink' },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const safeR = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + safeR, y);
  ctx.lineTo(x + w - safeR, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + safeR);
  ctx.lineTo(x + w, y + h - safeR);
  ctx.quadraticCurveTo(x + w, y + h, x + w - safeR, y + h);
  ctx.lineTo(x + safeR, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - safeR);
  ctx.lineTo(x, y + safeR);
  ctx.quadraticCurveTo(x, y, x + safeR, y);
  ctx.closePath();
}

function drawWrappedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  const visibleLines = lines.slice(0, 4);
  const totalHeight = visibleLines.length * lineHeight;
  let y = cy - totalHeight / 2 + lineHeight * 0.78;
  for (const line of visibleLines) {
    ctx.fillText(line, cx, y, maxWidth);
    y += lineHeight;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Unable to load card image: ${src}`));
    img.src = src;
  });
}

async function downloadCompositeCardPng(
  spec: ReviewCardSpec,
  qrDataUrl: string,
  publicCode: string,
  placement: QrPlacement,
  customization: CardCustomization,
  elements: CardElement[]
): Promise<void> {
  const [cardImg, qrImg] = await Promise.all([loadImage(spec.imageUrl), loadImage(qrDataUrl)]);
  const canvas = document.createElement('canvas');
  canvas.width = spec.imageWidthPx;
  canvas.height = spec.imageHeightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable for export.');
  }

  const stageBg = customization.canvasBgColor.trim() || '#FFFFFF';
  const activeFontCss = getCardFontCss(customization.fontFamily);
  const primaryTextHex = customization.primaryTextColor.trim() || spec.primaryTextHex;
  const accentTextHex = customization.accentTextColor.trim() || spec.accentTextHex;

  ctx.fillStyle = stageBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(cardImg, 0, 0, canvas.width, canvas.height);

  // Optional custom card border frame
  if (customization.cardBorderColor.trim() !== '') {
    ctx.save();
    drawRoundedRect(
      ctx,
      spec.cardBounds.x - 4,
      spec.cardBounds.y - 4,
      spec.cardBounds.w + 8,
      spec.cardBounds.h + 8,
      28
    );
    ctx.lineWidth = 8;
    ctx.strokeStyle = customization.cardBorderColor;
    ctx.stroke();
    ctx.restore();
  }

  // Business name nameplate above card frame
  if (customization.businessName.trim() !== '') {
    ctx.save();
    ctx.fillStyle = getContrastTextHex(stageBg);
    ctx.font = `700 34px ${activeFontCss}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(customization.businessName.trim(), 512, 74, 880);
    ctx.restore();
  }

  // Custom Top-Right Note
  const hasCustomTopNote =
    (customization.topNote.trim() !== '' &&
      customization.topNote.trim() !== DEFAULT_CARD_COPY.topNote) ||
    customization.accentTextColor.trim() !== '' ||
    customization.fontFamily !== 'jakarta';

  if (hasCustomTopNote) {
    const r = spec.topNoteRegion;
    ctx.save();
    ctx.fillStyle = spec.surfaceBgHex;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = accentTextHex;
    ctx.font = `italic 600 29px ${activeFontCss}`;
    ctx.textAlign = 'center';
    drawWrappedCenteredText(
      ctx,
      customization.topNote.trim() || DEFAULT_CARD_COPY.topNote,
      r.x + r.w / 2,
      r.y + r.h / 2,
      r.w - 16,
      36
    );
    ctx.restore();
  }

  // Custom Quote
  const hasCustomQuote =
    (customization.quoteText.trim() !== '' &&
      customization.quoteText.trim() !== DEFAULT_CARD_COPY.quoteText) ||
    customization.primaryTextColor.trim() !== '' ||
    customization.fontFamily !== 'jakarta';

  if (hasCustomQuote) {
    const r = spec.quoteRegion;
    ctx.save();
    ctx.fillStyle = spec.surfaceBgHex;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = primaryTextHex;
    ctx.font = `600 31px ${activeFontCss}`;
    ctx.textAlign = 'center';
    drawWrappedCenteredText(
      ctx,
      `"${customization.quoteText.trim() || DEFAULT_CARD_COPY.quoteText}"`,
      r.x + r.w / 2,
      r.y + r.h / 2,
      r.w - 24,
      38
    );
    ctx.restore();
  }

  // Custom CTA button
  const hasCustomCta =
    (customization.ctaText.trim() !== '' &&
      customization.ctaText.trim() !== DEFAULT_CARD_COPY.ctaText) ||
    customization.ctaColor.trim() !== '' ||
    customization.fontFamily !== 'jakarta';

  if (hasCustomCta) {
    const r = spec.ctaRegion;
    const fillHex = customization.ctaColor.trim() || spec.defaultCtaFillHex;
    const textHex = getContrastTextHex(fillHex);
    ctx.save();
    ctx.fillStyle = spec.surfaceBgHex;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    drawRoundedRect(ctx, r.x + 6, r.y + 6, r.w - 12, r.h - 12, (r.h - 12) / 2);
    ctx.fillStyle = fillHex;
    ctx.fill();
    ctx.fillStyle = textHex;
    ctx.font = `700 25px ${activeFontCss}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      (customization.ctaText.trim() || DEFAULT_CARD_COPY.ctaText).toUpperCase(),
      r.x + r.w / 2,
      r.y + r.h / 2,
      r.w - 40
    );
    ctx.restore();
  }

  // Custom Footer text
  const hasCustomFooter =
    (customization.footerText.trim() !== '' &&
      customization.footerText.trim() !== DEFAULT_CARD_COPY.footerText) ||
    customization.fontFamily !== 'jakarta';

  if (hasCustomFooter) {
    const r = spec.footerRegion;
    ctx.save();
    ctx.fillStyle = spec.surfaceBgHex;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = spec.mutedTextHex;
    ctx.font = `500 21px ${activeFontCss}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      customization.footerText.trim() || DEFAULT_CARD_COPY.footerText,
      r.x + r.w / 2,
      r.y + r.h / 2,
      r.w - 16
    );
    ctx.restore();
  }

  // Mask out the placeholder QR code baked into the base artwork
  ctx.save();
  drawRoundedRect(ctx, spec.maskX, spec.maskY, spec.maskW, spec.maskH, spec.maskRadius);
  ctx.fillStyle = spec.maskFill;
  ctx.fill();
  ctx.restore();

  // Draw primary dynamic QR plate + code at edited coordinates
  const pad = Math.round(placement.size * 0.015);
  const plateRadius = Math.round(placement.size * 0.03);
  ctx.save();
  drawRoundedRect(ctx, placement.x, placement.y, placement.size, placement.size, plateRadius);
  ctx.fillStyle = customization.qrBgColor || '#FFFFFF';
  ctx.fill();
  if (customization.qrFrameStyle === 'bordered') {
    ctx.lineWidth = 4;
    ctx.strokeStyle = spec.theme === 'white' ? '#94A3B8' : '#D4AF37';
    ctx.stroke();
  } else if (customization.qrFrameStyle === 'accent') {
    ctx.lineWidth = 6;
    ctx.strokeStyle = customization.qrColor || '#0F172A';
    ctx.stroke();
  }
  ctx.restore();

  ctx.drawImage(
    qrImg,
    placement.x + pad,
    placement.y + pad,
    placement.size - pad * 2,
    placement.size - pad * 2
  );

  // Draw all extra custom layers in order
  for (const el of elements) {
    if (el.type === 'text') {
      ctx.save();
      if (el.bgColor) {
        drawRoundedRect(ctx, el.x, el.y, el.width, el.height, 10);
        ctx.fillStyle = el.bgColor;
        ctx.fill();
      }
      ctx.fillStyle = el.color;
      ctx.font = `700 ${el.fontSize}px ${getCardFontCss(el.fontFamily)}`;
      ctx.textAlign = 'center';
      drawWrappedCenteredText(
        ctx,
        el.text,
        el.x + el.width / 2,
        el.y + el.height / 2,
        el.width - 16,
        el.fontSize * 1.18
      );
      ctx.restore();
    } else if (el.type === 'qr') {
      const extraQrUrl = await QRCode.toDataURL(el.url || 'https://folioqr.app', {
        width: 400,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: el.color || '#000000', light: el.bgColor || '#FFFFFF' },
      });
      const extraImg = await loadImage(extraQrUrl);
      ctx.save();
      drawRoundedRect(ctx, el.x, el.y, el.size, el.size, Math.round(el.size * 0.06));
      ctx.fillStyle = el.bgColor || '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();
      const qPad = Math.round(el.size * 0.05);
      const labelH = el.label.trim() ? Math.round(el.size * 0.16) : 0;
      const imgSize = el.size - qPad * 2 - labelH;
      ctx.drawImage(extraImg, el.x + (el.size - imgSize) / 2, el.y + qPad, imgSize, imgSize);
      if (el.label.trim()) {
        ctx.fillStyle = '#0F172A';
        ctx.font = `600 17px "DM Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(el.label.trim(), el.x + el.size / 2, el.y + el.size - qPad, el.size - 12);
      }
      ctx.restore();
    } else if (el.type === 'image') {
      const uploadedImg = await loadImage(el.src);
      ctx.save();
      const r =
        el.shape === 'circle'
          ? Math.min(el.width, el.height) / 2
          : el.shape === 'rounded'
            ? Math.round(Math.min(el.width, el.height) * 0.08)
            : 0;
      if (r > 0) {
        drawRoundedRect(ctx, el.x, el.y, el.width, el.height, r);
        ctx.clip();
      }
      ctx.drawImage(uploadedImg, el.x, el.y, el.width, el.height);
      ctx.restore();
    } else if (el.type === 'sticker') {
      const stickerImg = await loadImage(buildStickerDataUri(el.stickerId, el.color));
      ctx.drawImage(stickerImg, el.x, el.y, el.size, el.size);
    }
  }

  // Optional bottom publicCode footer
  if (customization.showPublicCode) {
    ctx.save();
    ctx.fillStyle = getContrastTextHex(stageBg) === '#FFFFFF' ? '#CBD5E1' : '#64748B';
    ctx.font = '500 19px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`/q/${publicCode}`, 42, 998);
    ctx.textAlign = 'right';
    ctx.fillText(spec.shortLabel, 982, 998);
    ctx.restore();
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('Unable to encode composite card image.');
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `folioqr-${publicCode}-${spec.theme}-card.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ReviewPrintCardsPanel({
  qrCode,
  batchItems,
  onSelectQrCode,
  id = 'print-cards',
}: {
  qrCode: QrCodeDto;
  batchItems?: QrCodeDto[];
  onSelectQrCode?: (qrId: number) => void;
  id?: string;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loadingQr, setLoadingQr] = useState(true);
  const [printChoice, setPrintChoice] = useState<PrintChoice>('both');
  const [editEnabled, setEditEnabled] = useState(true);
  const [showStudio, setShowStudio] = useState(true);
  const [studioTab, setStudioTab] = useState<StudioTab>('copy');

  const [customization, setCustomization] = useState<CardCustomization>(() =>
    createDefaultCardCustomization(qrCode.businessName)
  );
  const [placements, setPlacements] = useState<Record<PrintCardTheme, QrPlacement>>(() => ({
    white: loadSavedQrPlacement('white'),
    black: loadSavedQrPlacement('black'),
  }));
  const [elements, setElements] = useState<CardElement[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  // New Element Composer Inputs
  const [newTextValue, setNewTextValue] = useState('Thank you for visiting!');
  const [newTextFont, setNewTextFont] = useState<CardFontKey>('caveat');
  const [newTextFontSize, setNewTextFontSize] = useState(34);
  const [newTextColor, setNewTextColor] = useState('#1D4ED8');
  const [newTextBg, setNewTextBg] = useState('#FFFFFF');

  const [extraQrUrl, setExtraQrUrl] = useState('https://instagram.com/');
  const [extraQrLabel, setExtraQrLabel] = useState('Follow Us');
  const [extraQrColor, setExtraQrColor] = useState('#0F172A');

  const [stickerColor, setStickerColor] = useState('#1D4ED8');
  const [imageDropShape, setImageDropShape] = useState<CardImageElement['shape']>('rounded');

  const [downloadingVariant, setDownloadingVariant] = useState<ReviewCardVariant | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const permanentUrl = buildClientPermanentQrUrl(qrCode.publicCode);

  useEffect(() => {
    let active = true;
    setLoadingQr(true);
    setError(null);

    QRCode.toDataURL(permanentUrl, {
      width: 640,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: customization.qrColor || '#000000',
        light: customization.qrBgColor || '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to generate QR artwork.');
        }
      })
      .finally(() => {
        if (active) setLoadingQr(false);
      });

    return () => {
      active = false;
    };
  }, [permanentUrl, customization.qrColor, customization.qrBgColor]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-qr-cards');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  const triggerPrint = (choice: PrintChoice) => {
    setPrintChoice(choice);
    document.body.classList.add('printing-qr-cards');
    requestAnimationFrame(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-qr-cards');
      }, 400);
    });
  };

  const handleDownloadCard = async (spec: ReviewCardSpec) => {
    if (!qrDataUrl) return;
    setDownloadingVariant(spec.variant);
    setError(null);
    try {
      await downloadCompositeCardPng(
        spec,
        qrDataUrl,
        qrCode.publicCode,
        placements[spec.theme],
        customization,
        elements
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export card PNG.');
    } finally {
      setDownloadingVariant(null);
    }
  };

  const handleAddTextElement = () => {
    if (!newTextValue.trim()) return;
    const idStr = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const el: CardElement = {
      id: idStr,
      type: 'text',
      text: newTextValue.trim(),
      x: 280,
      y: 260,
      width: 340,
      height: 74,
      fontSize: newTextFontSize,
      fontFamily: newTextFont,
      color: newTextColor,
      bgColor: newTextBg,
    };
    setElements((prev) => [...prev, el]);
    setSelectedElementId(idStr);
  };

  const handleAddExtraQr = () => {
    const cleanUrl = extraQrUrl.trim();
    if (!cleanUrl) return;
    const idStr = `qr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const el: CardElement = {
      id: idStr,
      type: 'qr',
      url: cleanUrl,
      label: extraQrLabel.trim(),
      x: 100,
      y: 660,
      size: 160,
      color: extraQrColor,
      bgColor: '#FFFFFF',
    };
    setElements((prev) => [...prev, el]);
    setSelectedElementId(idStr);
  };

  const handleAddSticker = (stickerId: CardStickerId) => {
    const idStr = `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const el: CardElement = {
      id: idStr,
      type: 'sticker',
      stickerId,
      x: 470,
      y: 690,
      size: 136,
      color: stickerColor,
    };
    setElements((prev) => [...prev, el]);
    setSelectedElementId(idStr);
  };

  const handleImageFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .forEach((file) => {
        const reader = new FileReader();
        reader.onload = () => {
          const src = typeof reader.result === 'string' ? reader.result : '';
          if (!src) return;
          const probe = new Image();
          probe.onload = () => {
            const aspect = probe.height / Math.max(1, probe.width);
            const width = 180;
            const height = Math.round(Math.min(260, Math.max(70, width * aspect)));
            const idStr = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const el: CardElement = {
              id: idStr,
              type: 'image',
              src,
              name: file.name,
              x: 420,
              y: 230,
              width,
              height,
              shape: imageDropShape,
            };
            setElements((prev) => [...prev, el]);
            setSelectedElementId(idStr);
          };
          probe.src = src;
        };
        reader.readAsDataURL(file);
      });
  };

  const handleResetAll = () => {
    const whiteDefault = getDefaultQrPlacement('white');
    const blackDefault = getDefaultQrPlacement('black');
    saveQrPlacementPreference('white', whiteDefault);
    saveQrPlacementPreference('black', blackDefault);
    setPlacements({ white: whiteDefault, black: blackDefault });
    setCustomization(createDefaultCardCustomization(qrCode.businessName));
    setElements([]);
    setSelectedElementId(null);
  };

  const selectedElement = elements.find((e) => e.id === selectedElementId) ?? null;

  const cardsToPrint =
    printChoice === 'both'
      ? REVIEW_PRINT_CARD_LIST
      : REVIEW_PRINT_CARD_LIST.filter((c) => c.variant === printChoice);

  return (
    <>
      <section
        id={id}
        data-animate="panel"
        className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-5"
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.10]">
          <div>
            <h2 className="text-base font-semibold text-white">
              Customizable Print Cards — White &amp; Black Studio
            </h2>
            <p className="text-xs text-white/60 mt-1">
              Drag the primary QR (<span className="font-mono font-semibold text-white">/q/{qrCode.publicCode}</span>) anywhere inside the card bounds, change colors &amp; fonts, add text or extra QR codes, drop images directly onto the cards, and stamp stickers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {batchItems && batchItems.length > 1 && onSelectQrCode && (
              <select
                value={qrCode.id}
                onChange={(e) => onSelectQrCode(Number(e.target.value))}
                aria-label="Select generated QR code for print cards"
                className="px-3 py-1.5 text-xs font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white"
              >
                {batchItems.map((item, idx) => (
                  <option key={item.id} value={item.id} className="bg-[#141418] text-white">
                    #{idx + 1} · {item.publicCode}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowStudio((prev) => !prev)}
              aria-expanded={showStudio}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap ${
                showStudio
                  ? 'border-[#68EF3F] bg-[#0B1A09] text-[#68EF3F]'
                  : 'border-white/[0.14] bg-white/[0.06] text-white/75 hover:bg-white/[0.12]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Card Studio</span>
            </button>

            <button
              type="button"
              onClick={() => setEditEnabled((prev) => !prev)}
              aria-pressed={editEnabled}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap ${
                editEnabled
                  ? 'border-[#68EF3F] bg-[#0B1A09] text-[#68EF3F]'
                  : 'border-white/[0.14] bg-white/[0.06] text-white/75 hover:bg-white/[0.12]'
              }`}
            >
              <Move className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{editEnabled ? 'Drag & Edit On' : 'Drag Locked'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white/80 bg-white/[0.06] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Card</span>
            </button>

            <div
              role="group"
              aria-label="Select print card edition"
              className="inline-flex items-center gap-1 p-1 bg-white/[0.06] border border-white/[0.08] rounded-xl"
            >
              {[
                { key: 'both' as const, label: 'Both' },
                { key: 'white_review_card' as const, label: 'White' },
                { key: 'black_review_card' as const, label: 'Black' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPrintChoice(opt.key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    printChoice === opt.key
                      ? 'bg-white text-[#0B0B0C] font-semibold'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={loadingQr || !qrDataUrl}
              onClick={() => triggerPrint(printChoice)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {printChoice === 'both'
                  ? 'Print Both Cards'
                  : printChoice === 'white_review_card'
                    ? 'Print White Card'
                    : 'Print Black Card'}
              </span>
            </button>
          </div>
        </div>

        {/* Full Card Studio Toolbar */}
        {showStudio && (
          <div className="bg-[#141418] border border-white/[0.12] rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.10] pb-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0D0D10] border border-white/[0.10] rounded-xl">
                {(
                  [
                    { key: 'copy', label: 'Text & Fonts', Icon: Type },
                    { key: 'colors', label: 'Colors & Frame', Icon: Palette },
                    { key: 'qrs', label: 'Add QR Codes', Icon: QrCode },
                    { key: 'images', label: 'Images', Icon: ImagePlus },
                    { key: 'stickers', label: 'Stickers', Icon: Sticker },
                  ] as Array<{ key: StudioTab; label: string; Icon: typeof Type }>
                ).map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStudioTab(key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      studioTab === key
                        ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4">
                <span className="text-xs font-mono text-white/55 tabular-nums">
                  {elements.length} custom layer{elements.length === 1 ? '' : 's'}
                </span>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-white/80 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={customization.showPublicCode}
                    onChange={(e) =>
                      setCustomization((prev) => ({
                        ...prev,
                        showPublicCode: e.target.checked,
                      }))
                    }
                    className="rounded border-white/25 bg-[#0D0D10] accent-[#68EF3F]"
                  />
                  <span>Show /q/{qrCode.publicCode}</span>
                </label>
              </div>
            </div>

            {/* Tab 1: Text & Fonts */}
            {studioTab === 'copy' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div>
                    <label
                      htmlFor="card-font-select"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Card Font Family
                    </label>
                    <select
                      id="card-font-select"
                      value={customization.fontFamily}
                      onChange={(e) =>
                        setCustomization((prev) => ({
                          ...prev,
                          fontFamily: e.target.value as CardFontKey,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    >
                      {CARD_FONT_OPTIONS.map((f) => (
                        <option key={f.key} value={f.key} className="bg-[#0D0D10] text-white">
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="card-biz-name"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Business Name Header
                    </label>
                    <input
                      id="card-biz-name"
                      type="text"
                      maxLength={36}
                      value={customization.businessName}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, businessName: e.target.value }))
                      }
                      placeholder="e.g., Harbor Bistro"
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-top-note"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Top-Right Note
                    </label>
                    <input
                      id="card-top-note"
                      type="text"
                      maxLength={44}
                      value={customization.topNote}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, topNote: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-quote"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Review Quote
                    </label>
                    <input
                      id="card-quote"
                      type="text"
                      maxLength={54}
                      value={customization.quoteText}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, quoteText: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-cta"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Button Label
                    </label>
                    <input
                      id="card-cta"
                      type="text"
                      maxLength={24}
                      value={customization.ctaText}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, ctaText: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-footer"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Footer Tagline
                    </label>
                    <input
                      id="card-footer"
                      type="text"
                      maxLength={32}
                      value={customization.footerText}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, footerText: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                </div>

                {/* Add Floating Custom Text Layer */}
                <div className="pt-3 border-t border-white/[0.10] flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[180px]">
                    <label
                      htmlFor="add-text-input"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Add Floating Text Block on Card
                    </label>
                    <input
                      id="add-text-input"
                      type="text"
                      maxLength={48}
                      value={newTextValue}
                      onChange={(e) => setNewTextValue(e.target.value)}
                      placeholder="e.g., Ask for 10% off!"
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="add-text-font"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Font
                    </label>
                    <select
                      id="add-text-font"
                      value={newTextFont}
                      onChange={(e) => setNewTextFont(e.target.value as CardFontKey)}
                      className="px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    >
                      {CARD_FONT_OPTIONS.map((f) => (
                        <option key={f.key} value={f.key} className="bg-[#0D0D10] text-white">
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="w-28">
                    <label
                      htmlFor="add-text-size"
                      className="block text-[11px] font-medium text-white/70 mb-1"
                    >
                      Size ({newTextFontSize}px)
                    </label>
                    <input
                      id="add-text-size"
                      type="range"
                      min={16}
                      max={72}
                      value={newTextFontSize}
                      onChange={(e) => setNewTextFontSize(Number(e.target.value))}
                      className="w-full accent-[#68EF3F]"
                    />
                  </div>

                  <div>
                    <span className="block text-[11px] font-medium text-white/70 mb-1">
                      Ink / Fill
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        aria-label="New text ink color"
                        value={newTextColor}
                        onChange={(e) => setNewTextColor(e.target.value)}
                        className="size-7 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                      />
                      <input
                        type="color"
                        aria-label="New text badge background"
                        value={newTextBg || '#FFFFFF'}
                        onChange={(e) => setNewTextBg(e.target.value)}
                        className="size-7 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                      />
                      <button
                        type="button"
                        onClick={() => setNewTextBg((prev) => (prev ? '' : '#FFFFFF'))}
                        className="px-2.5 py-1 text-[11px] border border-white/[0.16] rounded-lg bg-[#0D0D10] text-white/80 hover:bg-white/[0.08]"
                      >
                        {newTextBg ? 'Badge On' : 'No Fill'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddTextElement}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Text</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Colors & Frame */}
            {studioTab === 'colors' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <span className="block text-[11px] font-medium text-white/70 mb-1.5">
                    Card Sheet Background
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CANVAS_BG_PRESETS.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, canvasBgColor: swatch.hex }))
                        }
                        style={{ backgroundColor: swatch.hex }}
                        className={`size-6 rounded-md border transition-transform ${
                          customization.canvasBgColor.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'ring-2 ring-[#68EF3F] ring-offset-1 ring-offset-[#141418] scale-105 border-white'
                            : 'border-white/25 hover:scale-105'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom sheet background color"
                      value={customization.canvasBgColor}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, canvasBgColor: e.target.value }))
                      }
                      className="size-6 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-white/70 mb-1.5">
                    Card Frame Border
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BORDER_COLOR_PRESETS.map((swatch) => (
                      <button
                        key={swatch.label}
                        type="button"
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, cardBorderColor: swatch.hex }))
                        }
                        className={`px-2 py-1 text-[11px] rounded-lg border transition-colors ${
                          customization.cardBorderColor.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'border-[#68EF3F] bg-[#0B1A09] text-[#68EF3F] font-medium'
                            : 'border-white/[0.14] bg-[#0D0D10] text-white/75 hover:text-white'
                        }`}
                      >
                        {swatch.label}
                      </button>
                    ))}
                    <input
                      type="color"
                      aria-label="Custom card border color"
                      value={customization.cardBorderColor || '#1D4ED8'}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, cardBorderColor: e.target.value }))
                      }
                      className="size-6 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-white/70 mb-1.5">
                    CTA Button Color
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CTA_COLOR_PRESETS.map((swatch) => (
                      <button
                        key={swatch.label}
                        type="button"
                        title={swatch.label}
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, ctaColor: swatch.hex }))
                        }
                        style={{ backgroundColor: swatch.hex || '#F5B71A' }}
                        className={`size-6 rounded-md border transition-transform ${
                          customization.ctaColor.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'ring-2 ring-[#68EF3F] ring-offset-1 ring-offset-[#141418] scale-105 border-white'
                            : 'border-white/25 hover:scale-105'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom CTA button color"
                      value={customization.ctaColor || '#F5B71A'}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, ctaColor: e.target.value }))
                      }
                      className="size-6 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-white/70 mb-1.5">
                    QR Ink Color
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QR_INK_PRESETS.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, qrColor: swatch.hex }))
                        }
                        style={{ backgroundColor: swatch.hex }}
                        className={`size-6 rounded-md border transition-transform ${
                          customization.qrColor.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'ring-2 ring-[#68EF3F] ring-offset-1 ring-offset-[#141418] scale-105 border-white'
                            : 'border-white/25 hover:scale-105'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom QR ink color"
                      value={customization.qrColor}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, qrColor: e.target.value }))
                      }
                      className="size-6 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-white/70 mb-1.5">
                    QR Plate &amp; Frame Style
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1">
                      {QR_BG_PRESETS.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          title={swatch.label}
                          onClick={() =>
                            setCustomization((prev) => ({ ...prev, qrBgColor: swatch.hex }))
                          }
                          style={{ backgroundColor: swatch.hex }}
                          className={`size-6 rounded-md border ${
                            customization.qrBgColor.toLowerCase() === swatch.hex.toLowerCase()
                              ? 'ring-2 ring-[#68EF3F] border-white'
                              : 'border-white/25'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="inline-flex items-center gap-1 p-0.5 bg-[#0D0D10] border border-white/[0.12] rounded-lg">
                      {(
                        [
                          { key: 'clean', label: 'Clean' },
                          { key: 'bordered', label: 'Border' },
                          { key: 'accent', label: 'Accent' },
                        ] as Array<{ key: QrFrameStyle; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() =>
                            setCustomization((prev) => ({ ...prev, qrFrameStyle: opt.key }))
                          }
                          className={`px-2 py-1 text-[11px] font-medium rounded-md ${
                            customization.qrFrameStyle === opt.key
                              ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                              : 'text-white/65 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-white/70 mb-1.5">
                    Quote &amp; Accent Text Colors
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-white/70">
                      <input
                        type="color"
                        aria-label="Quote text color"
                        value={customization.primaryTextColor || '#0F172A'}
                        onChange={(e) =>
                          setCustomization((prev) => ({
                            ...prev,
                            primaryTextColor: e.target.value,
                          }))
                        }
                        className="size-6 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                      />
                      <span>Quote</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-white/70">
                      <input
                        type="color"
                        aria-label="Top note accent color"
                        value={customization.accentTextColor || '#1D4ED8'}
                        onChange={(e) =>
                          setCustomization((prev) => ({
                            ...prev,
                            accentTextColor: e.target.value,
                          }))
                        }
                        className="size-6 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                      />
                      <span>Note</span>
                    </label>
                    {(customization.primaryTextColor || customization.accentTextColor) && (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomization((prev) => ({
                            ...prev,
                            primaryTextColor: '',
                            accentTextColor: '',
                          }))
                        }
                        className="text-[11px] text-[#68EF3F] hover:underline"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Add QR Codes */}
            {studioTab === 'qrs' && (
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[210px]">
                  <label
                    htmlFor="extra-qr-url"
                    className="block text-[11px] font-medium text-white/70 mb-1"
                  >
                    Secondary QR Code URL (Instagram, Menu, Wi-Fi, Payment)
                  </label>
                  <input
                    id="extra-qr-url"
                    type="url"
                    value={extraQrUrl}
                    onChange={(e) => setExtraQrUrl(e.target.value)}
                    placeholder="https://instagram.com/yourhandle"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>
                <div className="w-40">
                  <label
                    htmlFor="extra-qr-label"
                    className="block text-[11px] font-medium text-white/70 mb-1"
                  >
                    Caption Below QR
                  </label>
                  <input
                    id="extra-qr-label"
                    type="text"
                    maxLength={18}
                    value={extraQrLabel}
                    onChange={(e) => setExtraQrLabel(e.target.value)}
                    placeholder="Follow Us"
                    className="w-full px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-white/70 mb-1">Ink</span>
                  <input
                    type="color"
                    aria-label="Secondary QR ink color"
                    value={extraQrColor}
                    onChange={(e) => setExtraQrColor(e.target.value)}
                    className="size-7 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddExtraQr}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add QR Code</span>
                </button>
              </div>
            )}

            {/* Tab 4: Drag & Drop or Upload Images */}
            {studioTab === 'images' && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      handleImageFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap"
                  >
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload Logo / Image</span>
                  </button>
                  <span className="text-xs text-white/65">
                    Or drag and drop any PNG/JPG/SVG file directly onto either card below.
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-white/70">Crop Shape:</span>
                  <div className="inline-flex items-center gap-1 p-0.5 bg-[#0D0D10] border border-white/[0.12] rounded-lg">
                    {(['square', 'rounded', 'circle'] as const).map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => setImageDropShape(shape)}
                        className={`px-2.5 py-1 text-[11px] font-medium capitalize rounded-md ${
                          imageDropShape === shape
                            ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                            : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {shape}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 5: Stickers */}
            {studioTab === 'stickers' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-white/65">
                    Click any sticker to place it on both cards, then drag or resize it.
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-white/75">
                    <span>Sticker Color:</span>
                    <input
                      type="color"
                      aria-label="Sticker accent color"
                      value={stickerColor}
                      onChange={(e) => setStickerColor(e.target.value)}
                      className="size-6 p-0 border border-white/25 rounded cursor-pointer bg-[#0D0D10]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {CARD_STICKERS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleAddSticker(st.id)}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0D0D10] border border-white/[0.14] hover:border-[#68EF3F] hover:bg-white/[0.06] rounded-xl transition-colors"
                    >
                      <span className="size-6 rounded bg-white/90 p-0.5 flex items-center justify-center">
                        <img
                          src={buildStickerDataUri(st.id, stickerColor)}
                          alt=""
                          className="size-5 object-contain"
                        />
                      </span>
                      <span>{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Layer Quick Editor */}
            {selectedElement && (
              <div className="pt-3 border-t border-white/[0.10] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="font-semibold text-white capitalize">
                    Selected {selectedElement.type}:
                  </span>
                  {selectedElement.type === 'text' && (
                    <>
                      <input
                        type="text"
                        value={selectedElement.text}
                        onChange={(e) =>
                          setElements((prev) =>
                            prev.map((item) =>
                              item.id === selectedElement.id && item.type === 'text'
                                ? { ...item, text: e.target.value }
                                : item
                            )
                          )
                        }
                        className="px-2.5 py-1 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-lg text-white"
                      />
                      <select
                        value={selectedElement.fontFamily}
                        onChange={(e) =>
                          setElements((prev) =>
                            prev.map((item) =>
                              item.id === selectedElement.id && item.type === 'text'
                                ? { ...item, fontFamily: e.target.value as CardFontKey }
                                : item
                            )
                          )
                        }
                        className="px-2.5 py-1 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-lg text-white"
                      >
                        {CARD_FONT_OPTIONS.map((f) => (
                          <option key={f.key} value={f.key} className="bg-[#0D0D10] text-white">
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-xs text-white/70">
                        <span className="tabular-nums">{selectedElement.fontSize}px</span>
                        <input
                          type="range"
                          aria-label="Selected text font size"
                          min={16}
                          max={72}
                          value={selectedElement.fontSize}
                          onChange={(e) =>
                            setElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id && item.type === 'text'
                                  ? { ...item, fontSize: Number(e.target.value) }
                                  : item
                              )
                            )
                          }
                          className="w-20 accent-[#68EF3F]"
                        />
                      </label>
                      <input
                        type="color"
                        aria-label="Selected text color"
                        value={selectedElement.color}
                        onChange={(e) =>
                          setElements((prev) =>
                            prev.map((item) =>
                              item.id === selectedElement.id && item.type === 'text'
                                ? { ...item, color: e.target.value }
                                : item
                            )
                          )
                        }
                        className="size-6 p-0 border border-white/25 rounded bg-[#0D0D10]"
                      />
                    </>
                  )}
                  {selectedElement.type === 'qr' && (
                    <>
                      <input
                        type="url"
                        value={selectedElement.url}
                        onChange={(e) =>
                          setElements((prev) =>
                            prev.map((item) =>
                              item.id === selectedElement.id && item.type === 'qr'
                                ? { ...item, url: e.target.value }
                                : item
                            )
                          )
                        }
                        className="px-2.5 py-1 text-xs font-mono bg-[#0D0D10] border border-white/[0.16] rounded-lg text-white w-52"
                      />
                      <input
                        type="text"
                        value={selectedElement.label}
                        onChange={(e) =>
                          setElements((prev) =>
                            prev.map((item) =>
                              item.id === selectedElement.id && item.type === 'qr'
                                ? { ...item, label: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Label"
                        className="px-2.5 py-1 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-lg text-white w-28"
                      />
                    </>
                  )}
                  {selectedElement.type === 'image' && (
                    <div className="inline-flex items-center gap-1">
                      {(['square', 'rounded', 'circle'] as const).map((shape) => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() =>
                            setElements((prev) =>
                              prev.map((item) =>
                                item.id === selectedElement.id && item.type === 'image'
                                  ? { ...item, shape }
                                  : item
                              )
                            )
                          }
                          className={`px-2 py-1 text-[11px] capitalize rounded-lg border ${
                            selectedElement.shape === shape
                              ? 'bg-[#68EF3F] text-[#0B0B0C] border-[#68EF3F] font-semibold'
                              : 'bg-[#0D0D10] text-white/75 border-white/[0.14]'
                          }`}
                        >
                          {shape}
                        </button>
                      ))}
                    </div>
                  )}
                  {selectedElement.type === 'sticker' && (
                    <input
                      type="color"
                      aria-label="Selected sticker color"
                      value={selectedElement.color}
                      onChange={(e) =>
                        setElements((prev) =>
                          prev.map((item) =>
                            item.id === selectedElement.id && item.type === 'sticker'
                              ? { ...item, color: e.target.value }
                              : item
                          )
                        )
                      }
                      className="size-6 p-0 border border-white/25 rounded bg-[#0D0D10]"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setElements((prev) => prev.filter((item) => item.id !== selectedElement.id));
                    setSelectedElementId(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 hover:bg-[#331323] rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete Layer</span>
                </button>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-2.5">
            {error}
          </div>
        )}

        {/* Dual Card Previews */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {REVIEW_PRINT_CARD_LIST.map((spec) => {
            const isDimmed = printChoice !== 'both' && printChoice !== spec.variant;
            const isDownloading = downloadingVariant === spec.variant;

            return (
              <div
                key={spec.variant}
                className={`border rounded-2xl p-4 transition-colors flex flex-col gap-4 ${
                  isDimmed
                    ? 'border-white/[0.08] bg-[#141418]/70 opacity-60'
                    : 'border-white/[0.12] bg-[#141418]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{spec.label}</h3>
                    <p className="text-xs text-white/60 mt-0.5">{spec.subtitle}</p>
                  </div>
                  <span className="text-xs font-mono text-white/55 tabular-nums shrink-0">
                    {qrCode.publicCode}
                  </span>
                </div>

                {loadingQr && !qrDataUrl ? (
                  <div className="w-full aspect-square bg-white border border-white/20 rounded-xl flex items-center justify-center gap-2 text-xs text-slate-600">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Placing QR onto card…</span>
                  </div>
                ) : (
                  <PrintCardTemplate
                    qrDetails={qrCode}
                    theme={spec.theme}
                    qrDataUrl={qrDataUrl}
                    placement={placements[spec.theme]}
                    customization={customization}
                    elements={elements}
                    selectedElementId={selectedElementId}
                    editable={editEnabled}
                    showControls={editEnabled}
                    onSelectElement={setSelectedElementId}
                    onPlacementChange={(next) =>
                      setPlacements((prev) => ({ ...prev, [spec.theme]: next }))
                    }
                    onElementsChange={setElements}
                    onDropImageElement={(newEl) => {
                      setElements((prev) => [...prev, newEl]);
                      setSelectedElementId(newEl.id);
                    }}
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={loadingQr || !qrDataUrl}
                    onClick={() => triggerPrint(spec.variant)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print {spec.shortLabel}</span>
                  </button>

                  <button
                    type="button"
                    disabled={loadingQr || !qrDataUrl || downloadingVariant !== null}
                    onClick={() => handleDownloadCard(spec)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Download {spec.shortLabel} PNG</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {typeof document !== 'undefined' &&
        createPortal(
          <div className="qr-print-portal" aria-hidden="true">
            {cardsToPrint.map((spec) => (
              <PrintCardTemplate
                key={`print-${spec.variant}`}
                qrDetails={qrCode}
                theme={spec.theme}
                qrDataUrl={qrDataUrl}
                placement={placements[spec.theme]}
                customization={customization}
                elements={elements}
                forPrint
              />
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
