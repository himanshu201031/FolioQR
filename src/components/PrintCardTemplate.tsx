import { Move, Pencil, Plus, RotateCcw, Trash2, Type, Upload, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';
import { buildStickerDataUri } from '../lib/cardStickers.ts';
import {
  buildClientPermanentQrUrl,
  CARD_FONT_OPTIONS,
  createDefaultCardCustomization,
  DEFAULT_CARD_COPY,
  getCardFontCss,
  getCardSpecByTheme,
  type CardCustomization,
  type CardElement,
  type CardExtraQrElement,
  type CardFontKey,
  type CardTextElement,
  type PrintCardTheme,
} from '../lib/reviewPrintCards.ts';

export interface QrCardDetails {
  id?: number;
  publicCode: string;
  businessName?: string | null;
  destinationLabel?: string | null;
  destinationUrl?: string | null;
  category?: string;
  permanentUrl?: string;
}

export interface QrPlacement {
  x: number;
  y: number;
  size: number;
}

export interface PrintCardTemplateProps {
  qrDetails: QrCardDetails;
  theme: PrintCardTheme;
  qrDataUrl?: string | null;
  placement?: Partial<QrPlacement>;
  customization?: Partial<CardCustomization>;
  elements?: CardElement[];
  selectedElementId?: string | null;
  editable?: boolean;
  showControls?: boolean;
  onPlacementChange?: (next: QrPlacement) => void;
  onElementsChange?: (next: CardElement[]) => void;
  onSelectElement?: (id: string | null) => void;
  onDropImageElement?: (el: CardElement) => void;
  forPrint?: boolean;
  className?: string;
}

export const QR_MIN_SIZE = 100;
export const QR_MAX_SIZE = 440;

const STORAGE_KEY_PREFIX = 'folioqr:card_qr_placement:';

export function getDefaultQrPlacement(theme: PrintCardTheme): QrPlacement {
  const spec = getCardSpecByTheme(theme);
  return {
    x: spec.qrX,
    y: spec.qrY,
    size: spec.qrSize,
  };
}

export function loadSavedQrPlacement(theme: PrintCardTheme): QrPlacement {
  const fallback = getDefaultQrPlacement(theme);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${theme}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<QrPlacement>;
    if (
      typeof parsed.x === 'number' &&
      typeof parsed.y === 'number' &&
      typeof parsed.size === 'number'
    ) {
      return clampQrPlacement(
        { x: parsed.x, y: parsed.y, size: parsed.size },
        theme
      );
    }
  } catch {
    // Ignore invalid storage values
  }
  return fallback;
}

export function saveQrPlacementPreference(theme: PrintCardTheme, next: QrPlacement): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${theme}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function clampQrPlacement(
  next: QrPlacement,
  theme: PrintCardTheme = 'white'
): QrPlacement {
  const bounds = getCardSpecByTheme(theme).cardBounds;
  const maxAllowedSize = Math.min(QR_MAX_SIZE, bounds.w, bounds.h);
  const size = Math.round(Math.min(maxAllowedSize, Math.max(QR_MIN_SIZE, next.size)));
  const minX = bounds.x;
  const minY = bounds.y;
  const maxX = Math.max(minX, bounds.x + bounds.w - size);
  const maxY = Math.max(minY, bounds.y + bounds.h - size);
  const x = Math.round(Math.min(maxX, Math.max(minX, next.x)));
  const y = Math.round(Math.min(maxY, Math.max(minY, next.y)));
  return { x, y, size };
}

export function getContrastTextHex(bgHex: string): string {
  const clean = bgHex.replace('#', '');
  if (clean.length !== 6) return '#0F172A';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#0F172A' : '#FFFFFF';
}

function pct(value: number, total: number): string {
  return `${(value / total) * 100}%`;
}

export function clampElementToCardBounds(
  el: CardElement,
  theme: PrintCardTheme
): CardElement {
  const b = getCardSpecByTheme(theme).cardBounds;
  if (el.type === 'text') {
    const w = Math.round(Math.min(b.w, Math.max(120, el.width)));
    const h = Math.round(Math.min(b.h, Math.max(44, el.height)));
    const x = Math.round(Math.min(b.x + b.w - w, Math.max(b.x, el.x)));
    const y = Math.round(Math.min(b.y + b.h - h, Math.max(b.y, el.y)));
    const fontSize = Math.round(Math.min(72, Math.max(16, el.fontSize)));
    return { ...el, width: w, height: h, x, y, fontSize };
  }
  if (el.type === 'image') {
    const width = Math.round(Math.min(b.w, Math.max(64, el.width)));
    const height = Math.round(Math.min(b.h, Math.max(64, el.height)));
    const x = Math.round(Math.min(b.x + b.w - width, Math.max(b.x, el.x)));
    const y = Math.round(Math.min(b.y + b.h - height, Math.max(b.y, el.y)));
    return { ...el, width, height, x, y };
  }
  const size = Math.round(Math.min(Math.min(b.w, b.h), Math.max(72, el.size)));
  const x = Math.round(Math.min(b.x + b.w - size, Math.max(b.x, el.x)));
  const y = Math.round(Math.min(b.y + b.h - size, Math.max(b.y, el.y)));
  return { ...el, size, x, y };
}

export function createTextBoxElement(
  theme: PrintCardTheme,
  overrides: Partial<Omit<CardTextElement, 'type'>> = {}
): CardTextElement {
  const defaultColor = theme === 'black' ? '#FFFFFF' : '#0F172A';
  const defaultBg = theme === 'black' ? '#27272A' : '#FFFFFF';
  const base: CardTextElement = {
    id: overrides.id ?? `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'text',
    text: overrides.text ?? 'Custom Text',
    x: overrides.x ?? 280,
    y: overrides.y ?? 250,
    width: overrides.width ?? 340,
    height: overrides.height ?? 74,
    fontSize: overrides.fontSize ?? 32,
    fontFamily: overrides.fontFamily ?? 'jakarta',
    color: overrides.color ?? defaultColor,
    bgColor: overrides.bgColor !== undefined ? overrides.bgColor : defaultBg,
  };
  return clampElementToCardBounds(base, theme) as CardTextElement;
}

function ExtraQrOverlay({ element }: { element: CardExtraQrElement }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(element.url || 'https://folioqr.app', {
      width: 400,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: element.color || '#000000',
        light: element.bgColor || '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        if (active) setSrc(dataUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [element.url, element.color, element.bgColor]);

  return (
    <div
      style={{ backgroundColor: element.bgColor || '#FFFFFF' }}
      className="w-full h-full rounded-[6%] p-[4%] flex flex-col items-center justify-center shadow-xs border border-slate-200"
    >
      {src && (
        <img
          src={src}
          alt={element.label || 'Additional QR code'}
          draggable={false}
          className="w-full flex-1 min-h-0 object-contain block pointer-events-none select-none"
        />
      )}
      {element.label.trim() !== '' && (
        <span className="mt-[2%] font-sans font-semibold text-[1.7cqw] leading-none text-slate-800 truncate max-w-full">
          {element.label.trim()}
        </span>
      )}
    </div>
  );
}

export function PrintCardTemplate({
  qrDetails,
  theme,
  qrDataUrl: controlledQrDataUrl,
  placement,
  customization,
  elements: controlledElements,
  selectedElementId,
  editable = false,
  showControls = false,
  onPlacementChange,
  onElementsChange,
  onSelectElement,
  onDropImageElement,
  forPrint = false,
  className = '',
}: PrintCardTemplateProps) {
  const spec = getCardSpecByTheme(theme);
  const defaults = getDefaultQrPlacement(theme);

  const mergedCustom: CardCustomization = {
    ...createDefaultCardCustomization(qrDetails.businessName),
    ...customization,
  };

  const [internalPlacement, setInternalPlacement] = useState<QrPlacement>(() =>
    loadSavedQrPlacement(theme)
  );
  const [internalElements, setInternalElements] = useState<CardElement[]>([]);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [generatedQrDataUrl, setGeneratedQrDataUrl] = useState<string | null>(null);
  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null);
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragSessionRef = useRef<{
    target: 'primary-qr' | string;
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    startFontSize?: number;
    scaleX: number;
    scaleY: number;
  } | null>(null);

  useEffect(() => {
    setInternalPlacement(loadSavedQrPlacement(theme));
  }, [theme]);

  const activePlacement: QrPlacement = clampQrPlacement(
    {
      x: placement?.x ?? internalPlacement.x,
      y: placement?.y ?? internalPlacement.y,
      size: placement?.size ?? internalPlacement.size,
    },
    theme
  );

  const activeElements = controlledElements ?? internalElements;
  const activeSelectedId =
    selectedElementId !== undefined ? selectedElementId : internalSelectedId;

  const commitSelectElement = useCallback(
    (id: string | null) => {
      if (selectedElementId === undefined) {
        setInternalSelectedId(id);
      }
      if (id === null || id !== editingTextId) {
        setEditingTextId(null);
      }
      onSelectElement?.(id);
    },
    [editingTextId, onSelectElement, selectedElementId]
  );

  const commitPlacement = useCallback(
    (next: QrPlacement) => {
      const clamped = clampQrPlacement(next, theme);
      if (placement === undefined) {
        setInternalPlacement(clamped);
      }
      saveQrPlacementPreference(theme, clamped);
      onPlacementChange?.(clamped);
    },
    [onPlacementChange, placement, theme]
  );

  const commitElements = useCallback(
    (next: CardElement[]) => {
      if (controlledElements === undefined) {
        setInternalElements(next);
      }
      onElementsChange?.(next);
    },
    [controlledElements, onElementsChange]
  );

  const updateTextElement = useCallback(
    (id: string, patch: Partial<CardTextElement>) => {
      commitElements(
        activeElements.map((item) =>
          item.id === id && item.type === 'text'
            ? clampElementToCardBounds({ ...item, ...patch }, theme)
            : item
        )
      );
    },
    [activeElements, commitElements, theme]
  );

  const handleAddStandaloneTextBox = useCallback(() => {
    const newEl = createTextBoxElement(theme, {
      y: 240 + ((activeElements.filter((e) => e.type === 'text').length * 36) % 240),
    });
    commitElements([...activeElements, newEl]);
    commitSelectElement(newEl.id);
    setEditingTextId(newEl.id);
  }, [activeElements, commitElements, commitSelectElement, theme]);

  const permanentUrl =
    qrDetails.permanentUrl ?? buildClientPermanentQrUrl(qrDetails.publicCode);

  useEffect(() => {
    if (controlledQrDataUrl !== undefined) {
      return;
    }
    let active = true;
    QRCode.toDataURL(permanentUrl, {
      width: 640,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: mergedCustom.qrColor || '#000000',
        light: mergedCustom.qrBgColor || '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setGeneratedQrDataUrl(url);
      })
      .catch(() => {
        if (active) setGeneratedQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [
    controlledQrDataUrl,
    permanentUrl,
    mergedCustom.qrColor,
    mergedCustom.qrBgColor,
  ]);

  const resolvedQrDataUrl =
    controlledQrDataUrl !== undefined ? controlledQrDataUrl : generatedQrDataUrl;

  useEffect(() => {
    if (!activeDragLabel) return;

    const handlePointerMove = (event: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      const deltaX = (event.clientX - session.startClientX) * session.scaleX;
      const deltaY = (event.clientY - session.startClientY) * session.scaleY;

      if (session.target === 'primary-qr') {
        if (session.mode === 'move') {
          commitPlacement({
            x: session.startX + deltaX,
            y: session.startY + deltaY,
            size: session.startW,
          });
        } else {
          const deltaSize = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
          commitPlacement({
            x: session.startX,
            y: session.startY,
            size: session.startW + deltaSize,
          });
        }
        return;
      }

      const nextElements = activeElements.map((el) => {
        if (el.id !== session.target) return el;
        if (session.mode === 'move') {
          return clampElementToCardBounds(
            { ...el, x: session.startX + deltaX, y: session.startY + deltaY },
            theme
          );
        }
        if (el.type === 'text') {
          const newW = session.startW + deltaX;
          const newH = session.startH + deltaY;
          const ratio = Math.max(0.6, newW / Math.max(120, session.startW));
          const nextFontSize = Math.round(
            Math.min(72, Math.max(18, (session.startFontSize ?? el.fontSize) * ratio))
          );
          return clampElementToCardBounds(
            { ...el, width: newW, height: newH, fontSize: nextFontSize },
            theme
          );
        }
        if (el.type === 'image') {
          const aspect = session.startH / Math.max(1, session.startW);
          const nextW = Math.max(64, session.startW + deltaX);
          return clampElementToCardBounds(
            { ...el, width: nextW, height: Math.round(nextW * aspect) },
            theme
          );
        }
        const deltaSize = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
        return clampElementToCardBounds(
          { ...el, size: session.startW + deltaSize },
          theme
        );
      });
      commitElements(nextElements);
    };

    const handlePointerUp = () => {
      dragSessionRef.current = null;
      setActiveDragLabel(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [activeDragLabel, activeElements, commitElements, commitPlacement, theme]);

  const startDragPrimaryQr = (mode: 'move' | 'resize', event: React.PointerEvent) => {
    if (!editable || forPrint) return;
    event.preventDefault();
    event.stopPropagation();
    commitSelectElement(null);

    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    dragSessionRef.current = {
      target: 'primary-qr',
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: activePlacement.x,
      startY: activePlacement.y,
      startW: activePlacement.size,
      startH: activePlacement.size,
      scaleX: spec.imageWidthPx / rect.width,
      scaleY: spec.imageHeightPx / rect.height,
    };
    setActiveDragLabel(`primary-${mode}`);
  };

  const startDragElement = (
    el: CardElement,
    mode: 'move' | 'resize',
    event: React.PointerEvent
  ) => {
    if (!editable || forPrint) return;
    if (el.type === 'text' && editingTextId === el.id && mode === 'move') return;
    event.preventDefault();
    event.stopPropagation();
    commitSelectElement(el.id);

    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const w = el.type === 'text' || el.type === 'image' ? el.width : el.size;
    const h = el.type === 'text' || el.type === 'image' ? el.height : el.size;

    dragSessionRef.current = {
      target: el.id,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: el.x,
      startY: el.y,
      startW: w,
      startH: h,
      startFontSize: el.type === 'text' ? el.fontSize : undefined,
      scaleX: spec.imageWidthPx / rect.width,
      scaleY: spec.imageHeightPx / rect.height,
    };
    setActiveDragLabel(`${el.id}-${mode}`);
  };

  const handleKeyDownPrimaryQr = (event: React.KeyboardEvent) => {
    if (!editable || forPrint) return;
    const step = event.shiftKey ? 10 : 2;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      commitPlacement({ ...activePlacement, x: activePlacement.x - step });
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      commitPlacement({ ...activePlacement, x: activePlacement.x + step });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      commitPlacement({ ...activePlacement, y: activePlacement.y - step });
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      commitPlacement({ ...activePlacement, y: activePlacement.y + step });
    }
  };

  const handleDropFile = (event: React.DragEvent) => {
    if (!editable || forPrint) return;
    event.preventDefault();
    setIsDragOverFile(false);

    const files = Array.from(event.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length === 0) return;

    const rect = stageRef.current?.getBoundingClientRect();
    const dropX = rect
      ? ((event.clientX - rect.left) / Math.max(1, rect.width)) * spec.imageWidthPx
      : 420;
    const dropY = rect
      ? ((event.clientY - rect.top) / Math.max(1, rect.height)) * spec.imageHeightPx
      : 420;

    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        const src = typeof reader.result === 'string' ? reader.result : '';
        if (!src) return;

        const imgProbe = new Image();
        imgProbe.onload = () => {
          const aspect = imgProbe.height / Math.max(1, imgProbe.width);
          const width = 180;
          const height = Math.round(Math.min(260, Math.max(70, width * aspect)));
          const newEl = clampElementToCardBounds(
            {
              id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'image',
              src,
              name: file.name,
              x: dropX - width / 2,
              y: dropY - height / 2,
              width,
              height,
              shape: 'rounded',
            },
            theme
          );
          if (onDropImageElement) {
            onDropImageElement(newEl);
          } else {
            commitElements([...activeElements, newEl]);
          }
          commitSelectElement(newEl.id);
        };
        imgProbe.src = src;
      };
      reader.readAsDataURL(file);
    }
  };

  const isModified =
    activePlacement.x !== defaults.x ||
    activePlacement.y !== defaults.y ||
    activePlacement.size !== defaults.size;

  const activeFontCss = getCardFontCss(mergedCustom.fontFamily);
  const resolvedPrimaryText = mergedCustom.primaryTextColor.trim() || spec.primaryTextHex;
  const resolvedAccentText = mergedCustom.accentTextColor.trim() || spec.accentTextHex;

  const hasCustomTopNote =
    (mergedCustom.topNote.trim() !== '' &&
      mergedCustom.topNote.trim() !== DEFAULT_CARD_COPY.topNote) ||
    mergedCustom.accentTextColor.trim() !== '' ||
    mergedCustom.fontFamily !== 'jakarta';
  const hasCustomQuote =
    (mergedCustom.quoteText.trim() !== '' &&
      mergedCustom.quoteText.trim() !== DEFAULT_CARD_COPY.quoteText) ||
    mergedCustom.primaryTextColor.trim() !== '' ||
    mergedCustom.fontFamily !== 'jakarta';
  const hasCustomCta =
    (mergedCustom.ctaText.trim() !== '' &&
      mergedCustom.ctaText.trim() !== DEFAULT_CARD_COPY.ctaText) ||
    mergedCustom.ctaColor.trim() !== '' ||
    mergedCustom.fontFamily !== 'jakarta';
  const hasCustomFooter =
    (mergedCustom.footerText.trim() !== '' &&
      mergedCustom.footerText.trim() !== DEFAULT_CARD_COPY.footerText) ||
    mergedCustom.fontFamily !== 'jakarta';

  const resolvedCtaFill = mergedCustom.ctaColor.trim() || spec.defaultCtaFillHex;
  const resolvedCtaText = getContrastTextHex(resolvedCtaFill);

  const qrPlateBorderStyle =
    mergedCustom.qrFrameStyle === 'bordered'
      ? `2px solid ${theme === 'white' ? '#94A3B8' : '#D4AF37'}`
      : mergedCustom.qrFrameStyle === 'accent'
        ? `3px solid ${mergedCustom.qrColor || '#0F172A'}`
        : 'none';

  const stageBg = mergedCustom.canvasBgColor.trim() || '#FFFFFF';

  return (
    <div className={className}>
      <div
        className={
          forPrint
            ? 'qr-print-card-sheet flex flex-col items-center'
            : `relative w-full aspect-square border rounded-lg overflow-hidden transition-colors ${
                isDragOverFile ? 'border-blue-700 ring-2 ring-blue-600' : 'border-slate-200'
              }`
        }
        style={{ backgroundColor: stageBg }}
      >
        <div
          ref={stageRef}
          onClick={() => editable && !forPrint && commitSelectElement(null)}
          onDragOver={(e) => {
            if (!editable || forPrint) return;
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              setIsDragOverFile(true);
            }
          }}
          onDragLeave={() => setIsDragOverFile(false)}
          onDrop={handleDropFile}
          style={{ containerType: 'inline-size', backgroundColor: stageBg }}
          className="relative w-full aspect-square select-none"
        >
          <img
            src={spec.imageUrl}
            alt={`${spec.label} with dynamic QR ${qrDetails.publicCode}`}
            draggable={false}
            className="w-full h-full object-contain block select-none pointer-events-none"
          />

          {/* Optional custom solid frame border around card */}
          {mergedCustom.cardBorderColor.trim() !== '' && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: pct(spec.cardBounds.x - 4, spec.imageWidthPx),
                top: pct(spec.cardBounds.y - 4, spec.imageHeightPx),
                width: pct(spec.cardBounds.w + 8, spec.imageWidthPx),
                height: pct(spec.cardBounds.h + 8, spec.imageHeightPx),
                borderRadius: '3%',
                border: `4px solid ${mergedCustom.cardBorderColor}`,
              }}
              className="pointer-events-none"
            />
          )}

          {/* Optional Business / Store Nameplate centered cleanly above the card frame */}
          {mergedCustom.businessName.trim() !== '' && (
            <div
              style={{
                position: 'absolute',
                left: '6%',
                right: '6%',
                top: '4.2%',
                height: '6.2%',
                fontFamily: activeFontCss,
                color: getContrastTextHex(stageBg),
              }}
              className="flex items-center justify-center pointer-events-none"
            >
              <span className="font-bold text-[3.3cqw] tracking-tight truncate max-w-full">
                {mergedCustom.businessName.trim()}
              </span>
            </div>
          )}

          {/* Custom Top-Right Note override */}
          {hasCustomTopNote && (
            <div
              style={{
                position: 'absolute',
                left: pct(spec.topNoteRegion.x, spec.imageWidthPx),
                top: pct(spec.topNoteRegion.y, spec.imageHeightPx),
                width: pct(spec.topNoteRegion.w, spec.imageWidthPx),
                height: pct(spec.topNoteRegion.h, spec.imageHeightPx),
                backgroundColor: spec.surfaceBgHex,
                color: resolvedAccentText,
                fontFamily: activeFontCss,
              }}
              className="flex items-center justify-center text-center px-[1cqw] pointer-events-none"
            >
              <span className="font-semibold italic text-[2.9cqw] leading-[1.2] break-words">
                {mergedCustom.topNote.trim() || DEFAULT_CARD_COPY.topNote}
              </span>
            </div>
          )}

          {/* Custom Quote / Tagline override */}
          {hasCustomQuote && (
            <div
              style={{
                position: 'absolute',
                left: pct(spec.quoteRegion.x, spec.imageWidthPx),
                top: pct(spec.quoteRegion.y, spec.imageHeightPx),
                width: pct(spec.quoteRegion.w, spec.imageWidthPx),
                height: pct(spec.quoteRegion.h, spec.imageHeightPx),
                backgroundColor: spec.surfaceBgHex,
                color: resolvedPrimaryText,
                fontFamily: activeFontCss,
              }}
              className="flex items-center justify-center text-center px-[1.5cqw] pointer-events-none"
            >
              <span className="font-semibold text-[3.05cqw] leading-[1.22] break-words">
                &ldquo;{mergedCustom.quoteText.trim() || DEFAULT_CARD_COPY.quoteText}&rdquo;
              </span>
            </div>
          )}

          {/* Custom CTA Button Text / Color override */}
          {hasCustomCta && (
            <div
              style={{
                position: 'absolute',
                left: pct(spec.ctaRegion.x, spec.imageWidthPx),
                top: pct(spec.ctaRegion.y, spec.imageHeightPx),
                width: pct(spec.ctaRegion.w, spec.imageWidthPx),
                height: pct(spec.ctaRegion.h, spec.imageHeightPx),
                backgroundColor: spec.surfaceBgHex,
              }}
              className="flex items-center justify-center p-[0.6cqw] pointer-events-none"
            >
              <div
                style={{
                  backgroundColor: resolvedCtaFill,
                  color: resolvedCtaText,
                  fontFamily: activeFontCss,
                }}
                className="w-full h-full rounded-full flex items-center justify-center px-[2cqw] font-bold text-[2.45cqw] tracking-wide uppercase truncate shadow-xs"
              >
                {mergedCustom.ctaText.trim() || DEFAULT_CARD_COPY.ctaText}
              </div>
            </div>
          )}

          {/* Custom Footer Line override */}
          {hasCustomFooter && (
            <div
              style={{
                position: 'absolute',
                left: pct(spec.footerRegion.x, spec.imageWidthPx),
                top: pct(spec.footerRegion.y, spec.imageHeightPx),
                width: pct(spec.footerRegion.w, spec.imageWidthPx),
                height: pct(spec.footerRegion.h, spec.imageHeightPx),
                backgroundColor: spec.surfaceBgHex,
                color: spec.mutedTextHex,
                fontFamily: activeFontCss,
              }}
              className="flex items-center justify-center text-center px-[1cqw] pointer-events-none"
            >
              <span className="font-medium text-[2.1cqw] leading-tight truncate">
                {mergedCustom.footerText.trim() || DEFAULT_CARD_COPY.footerText}
              </span>
            </div>
          )}

          {/* Mask covering the placeholder QR code baked into the base card artwork */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: pct(spec.maskX, spec.imageWidthPx),
              top: pct(spec.maskY, spec.imageHeightPx),
              width: pct(spec.maskW, spec.imageWidthPx),
              height: pct(spec.maskH, spec.imageHeightPx),
              borderRadius: `${(spec.maskRadius / spec.imageWidthPx) * 100}%`,
              backgroundColor: spec.maskFill,
            }}
          />

          {/* Primary User-Generated Dynamic QR Code (draggable within card bounds + saved to local state) */}
          {resolvedQrDataUrl && (
            <div
              role={editable && !forPrint ? 'application' : undefined}
              tabIndex={editable && !forPrint ? 0 : undefined}
              aria-label={
                editable && !forPrint
                  ? `Editable QR placement for ${qrDetails.publicCode}. Drag within card bounds or use arrow keys.`
                  : undefined
              }
              onPointerDown={(e) => startDragPrimaryQr('move', e)}
              onKeyDown={handleKeyDownPrimaryQr}
              style={{
                position: 'absolute',
                left: pct(activePlacement.x, spec.imageWidthPx),
                top: pct(activePlacement.y, spec.imageHeightPx),
                width: pct(activePlacement.size, spec.imageWidthPx),
                height: pct(activePlacement.size, spec.imageHeightPx),
                backgroundColor: mergedCustom.qrBgColor || '#FFFFFF',
                border: qrPlateBorderStyle,
                touchAction: editable && !forPrint ? 'none' : undefined,
              }}
              className={`group p-[1.5%] rounded-[3%] ${
                editable && !forPrint
                  ? `cursor-grab active:cursor-grabbing focus:outline-none ${
                      activeDragLabel?.startsWith('primary-')
                        ? 'ring-2 ring-blue-700 shadow-md'
                        : 'ring-1 ring-blue-600/35 hover:ring-2 hover:ring-blue-600'
                    }`
                  : ''
              }`}
            >
              <img
                src={resolvedQrDataUrl}
                alt={`Generated QR code for ${qrDetails.publicCode}`}
                draggable={false}
                className="w-full h-full block select-none pointer-events-none"
              />

              {editable && !forPrint && (
                <>
                  <span
                    aria-hidden="true"
                    className={`absolute top-1 left-1 grid size-5 place-items-center rounded bg-slate-900/80 text-white transition-opacity ${
                      activeDragLabel === 'primary-move'
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                    }`}
                  >
                    <Move className="size-3" />
                  </span>
                  <button
                    type="button"
                    aria-label={`Resize QR code on ${spec.shortLabel}`}
                    onPointerDown={(e) => startDragPrimaryQr('resize', e)}
                    style={{ touchAction: 'none' }}
                    className={`absolute -bottom-1.5 -right-1.5 size-3.5 rounded-xs bg-[#68EF3F] border-2 border-[#0B0B0C] shadow-xs cursor-nwse-resize transition-opacity ${
                      activeDragLabel?.startsWith('primary-')
                        ? 'opacity-100'
                        : 'opacity-80 group-hover:opacity-100 group-focus-visible:opacity-100'
                    }`}
                  />
                </>
              )}
            </div>
          )}

          {/* Extra Customizable Layers (Text, Additional QR Codes, Dropped Images, Stickers) */}
          {activeElements.map((el) => {
            const isSelected = editable && !forPrint && activeSelectedId === el.id;
            const isEditingText = editable && !forPrint && el.type === 'text' && editingTextId === el.id;
            const w = el.type === 'text' || el.type === 'image' ? el.width : el.size;
            const h = el.type === 'text' || el.type === 'image' ? el.height : el.size;

            return (
              <div
                key={el.id}
                role={editable && !forPrint ? 'group' : undefined}
                tabIndex={editable && !forPrint && el.type === 'text' && !isEditingText ? 0 : undefined}
                aria-label={el.type === 'text' ? `Custom text box: ${el.text}` : undefined}
                onPointerDown={(e) => startDragElement(el, 'move', e)}
                onDoubleClick={(e) => {
                  if (!editable || forPrint || el.type !== 'text') return;
                  e.stopPropagation();
                  commitSelectElement(el.id);
                  setEditingTextId(el.id);
                }}
                onKeyDown={(e) => {
                  if (!editable || forPrint || el.type !== 'text' || isEditingText) return;
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setEditingTextId(el.id);
                  } else if (e.key === 'Delete' || e.key === 'Backspace') {
                    e.preventDefault();
                    commitElements(activeElements.filter((item) => item.id !== el.id));
                    if (activeSelectedId === el.id) commitSelectElement(null);
                  } else if (
                    e.key === 'ArrowLeft' ||
                    e.key === 'ArrowRight' ||
                    e.key === 'ArrowUp' ||
                    e.key === 'ArrowDown'
                  ) {
                    e.preventDefault();
                    const step = e.shiftKey ? 10 : 2;
                    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
                    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
                    updateTextElement(el.id, { x: el.x + dx, y: el.y + dy });
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  left: pct(el.x, spec.imageWidthPx),
                  top: pct(el.y, spec.imageHeightPx),
                  width: pct(w, spec.imageWidthPx),
                  height: pct(h, spec.imageHeightPx),
                  touchAction: editable && !forPrint ? 'none' : undefined,
                }}
                className={`group ${
                  editable && !forPrint
                    ? `${isEditingText ? 'cursor-text' : 'cursor-grab active:cursor-grabbing'} ${
                        isSelected
                          ? 'ring-2 ring-[#68EF3F] shadow-sm'
                          : 'hover:ring-1 hover:ring-[#68EF3F]/70'
                      }`
                    : ''
                }`}
              >
                {el.type === 'text' && (
                  isEditingText ? (
                    <textarea
                      autoFocus
                      value={el.text}
                      aria-label="Edit custom text box"
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateTextElement(el.id, { text: e.target.value })}
                      onBlur={() => setEditingTextId(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                          e.preventDefault();
                          setEditingTextId(null);
                        }
                      }}
                      style={{
                        fontFamily: getCardFontCss(el.fontFamily),
                        fontSize: `${(el.fontSize / spec.imageWidthPx) * 100}cqw`,
                        color: el.color,
                        backgroundColor: el.bgColor || 'transparent',
                      }}
                      className="w-full h-full resize-none text-center font-bold leading-tight px-[0.8cqw] py-[0.4cqw] rounded-[0.6cqw] outline-none border border-[#68EF3F]"
                    />
                  ) : (
                    <div
                      title={editable && !forPrint ? 'Drag to move, double-click to edit text' : undefined}
                      style={{
                        fontFamily: getCardFontCss(el.fontFamily),
                        fontSize: `${(el.fontSize / spec.imageWidthPx) * 100}cqw`,
                        color: el.color,
                        backgroundColor: el.bgColor || 'transparent',
                      }}
                      className="w-full h-full flex items-center justify-center text-center font-bold leading-tight px-[0.8cqw] rounded-[0.6cqw] break-words pointer-events-none"
                    >
                      {el.text}
                    </div>
                  )
                )}

                {el.type === 'qr' && <ExtraQrOverlay element={el} />}

                {el.type === 'image' && (
                  <img
                    src={el.src}
                    alt={el.name}
                    draggable={false}
                    className={`w-full h-full object-cover block pointer-events-none select-none ${
                      el.shape === 'circle'
                        ? 'rounded-full'
                        : el.shape === 'rounded'
                          ? 'rounded-[8%]'
                          : 'rounded-none'
                    }`}
                  />
                )}

                {el.type === 'sticker' && (
                  <img
                    src={buildStickerDataUri(el.stickerId, el.color)}
                    alt={`Sticker ${el.stickerId}`}
                    draggable={false}
                    className="w-full h-full object-contain block pointer-events-none select-none"
                  />
                )}

                {editable && !forPrint && (
                  <>
                    {el.type === 'text' && !isEditingText && (
                      <button
                        type="button"
                        aria-label="Edit text inline"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          commitSelectElement(el.id);
                          setEditingTextId(el.id);
                        }}
                        className={`absolute -top-2 -left-2 size-4 rounded-full bg-slate-900 text-white grid place-items-center shadow-xs transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <Pencil className="size-2.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Remove element"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        commitElements(activeElements.filter((item) => item.id !== el.id));
                        if (activeSelectedId === el.id) commitSelectElement(null);
                      }}
                      className={`absolute -top-2 -right-2 size-4 rounded-full bg-rose-600 text-white grid place-items-center shadow-xs transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <X className="size-2.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize element"
                      onPointerDown={(e) => startDragElement(el, 'resize', e)}
                      style={{ touchAction: 'none' }}
                      className={`absolute -bottom-1.5 -right-1.5 size-3.5 rounded-xs bg-[#68EF3F] border-2 border-[#0B0B0C] shadow-xs cursor-nwse-resize transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    />
                  </>
                )}
              </div>
            );
          })}

          {/* Drag-and-drop image file indicator */}
          {isDragOverFile && editable && !forPrint && (
            <div className="absolute inset-0 bg-[#68EF3F]/15 flex items-center justify-center pointer-events-none">
              <div className="bg-[#0D0D10] border border-[#68EF3F] rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-[#68EF3F] shadow-sm">
                <Upload className="size-4" />
                <span>Drop image to place on {spec.shortLabel}</span>
              </div>
            </div>
          )}

          {/* Optional Printed Code Identifier in bottom margin */}
          {mergedCustom.showPublicCode && (
            <div
              style={{
                position: 'absolute',
                left: '4%',
                right: '4%',
                bottom: '1.8%',
                color: getContrastTextHex(stageBg) === '#FFFFFF' ? '#CBD5E1' : '#64748B',
              }}
              className="flex items-center justify-between text-[1.9cqw] font-mono tabular-nums pointer-events-none"
            >
              <span>/q/{qrDetails.publicCode}</span>
              <span>{spec.shortLabel}</span>
            </div>
          )}
        </div>
      </div>

      {editable && showControls && !forPrint && (() => {
        const selectedTextEl = activeElements.find(
          (item): item is CardTextElement =>
            item.type === 'text' && item.id === activeSelectedId
        );

        return (
          <div className="mt-3 bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-white/80">
                Primary QR Bounds ({spec.shortLabel})
              </span>
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-mono text-white/55 tabular-nums">
                  X:{activePlacement.x} Y:{activePlacement.y} · {activePlacement.size}px
                </span>
                {isModified && (
                  <button
                    type="button"
                    onClick={() => commitPlacement(defaults)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#68EF3F] hover:underline"
                  >
                    <RotateCcw className="size-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddStandaloneTextBox}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-lg transition-colors"
                >
                  <Plus className="size-3" aria-hidden="true" />
                  <span>Add Text Box</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block">
                <span className="block text-[10px] text-white/55 mb-0.5">X Position</span>
                <input
                  type="range"
                  min={spec.cardBounds.x}
                  max={spec.cardBounds.x + spec.cardBounds.w - activePlacement.size}
                  value={activePlacement.x}
                  onChange={(e) =>
                    commitPlacement({ ...activePlacement, x: Number(e.target.value) })
                  }
                  className="w-full accent-[#68EF3F]"
                />
              </label>
              <label className="block">
                <span className="block text-[10px] text-white/55 mb-0.5">Y Position</span>
                <input
                  type="range"
                  min={spec.cardBounds.y}
                  max={spec.cardBounds.y + spec.cardBounds.h - activePlacement.size}
                  value={activePlacement.y}
                  onChange={(e) =>
                    commitPlacement({ ...activePlacement, y: Number(e.target.value) })
                  }
                  className="w-full accent-[#68EF3F]"
                />
              </label>
              <label className="block">
                <span className="block text-[10px] text-white/55 mb-0.5">Size</span>
                <input
                  type="range"
                  min={QR_MIN_SIZE}
                  max={QR_MAX_SIZE}
                  value={activePlacement.size}
                  onChange={(e) =>
                    commitPlacement({ ...activePlacement, size: Number(e.target.value) })
                  }
                  className="w-full accent-[#68EF3F]"
                />
              </label>
            </div>

            {selectedTextEl && (
              <div className="pt-2.5 border-t border-white/[0.12] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                    <Type className="size-3.5 text-[#68EF3F]" aria-hidden="true" />
                    <span>Text Box Style</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingTextId(selectedTextEl.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#68EF3F] hover:underline"
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                      <span>Edit on Card</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        commitElements(
                          activeElements.filter((item) => item.id !== selectedTextEl.id)
                        );
                        commitSelectElement(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF77B4] hover:underline"
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="block sm:col-span-2">
                    <span className="block text-[10px] text-white/55 mb-0.5">Text Content</span>
                    <input
                      type="text"
                      value={selectedTextEl.text}
                      onChange={(e) =>
                        updateTextElement(selectedTextEl.id, { text: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-white/[0.16] rounded-lg bg-[#141418] text-white focus:outline-none focus:border-[#68EF3F]"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-[10px] text-white/55 mb-0.5">Font Family</span>
                    <select
                      value={selectedTextEl.fontFamily}
                      onChange={(e) =>
                        updateTextElement(selectedTextEl.id, {
                          fontFamily: e.target.value as CardFontKey,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-white/[0.16] rounded-lg bg-[#141418] text-white focus:outline-none focus:border-[#68EF3F]"
                    >
                      {CARD_FONT_OPTIONS.map((f) => (
                        <option key={f.key} value={f.key} className="bg-[#141418] text-white">
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex items-end gap-2">
                    <label className="flex-1 block">
                      <span className="block text-[10px] text-white/55 mb-0.5">
                        Size ({selectedTextEl.fontSize}px)
                      </span>
                      <input
                        type="range"
                        min={16}
                        max={72}
                        value={selectedTextEl.fontSize}
                        onChange={(e) =>
                          updateTextElement(selectedTextEl.id, {
                            fontSize: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#68EF3F]"
                      />
                    </label>
                    <label className="block shrink-0">
                      <span className="block text-[10px] text-white/55 mb-0.5">Color</span>
                      <input
                        type="color"
                        aria-label="Text layer color"
                        value={selectedTextEl.color}
                        onChange={(e) =>
                          updateTextElement(selectedTextEl.id, { color: e.target.value })
                        }
                        className="size-7 p-0 border border-white/[0.16] rounded cursor-pointer bg-[#141418]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateTextElement(selectedTextEl.id, {
                          bgColor: selectedTextEl.bgColor ? '' : '#FFFFFF',
                        })
                      }
                      className="px-2 py-1 text-[10px] font-medium border border-white/[0.16] rounded-lg bg-[#141418] text-white/80 hover:border-white/30 shrink-0"
                    >
                      {selectedTextEl.bgColor ? 'Fill On' : 'No Fill'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

export default PrintCardTemplate;
