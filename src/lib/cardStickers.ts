export type CardStickerId =
  | 'five-stars'
  | 'thank-you-heart'
  | 'verified-seal'
  | 'nfc-tap'
  | 'top-rated'
  | 'thumbs-up'
  | 'new-spark'
  | 'coffee-badge';

export interface CardStickerDef {
  id: CardStickerId;
  label: string;
  defaultColor: string;
}

export const CARD_STICKERS: CardStickerDef[] = [
  { id: 'five-stars', label: '5 Stars', defaultColor: '#EAB308' },
  { id: 'thank-you-heart', label: 'Thank You', defaultColor: '#DC2626' },
  { id: 'verified-seal', label: 'Verified', defaultColor: '#1D4ED8' },
  { id: 'nfc-tap', label: 'NFC Ready', defaultColor: '#059669' },
  { id: 'top-rated', label: 'Top Rated', defaultColor: '#D97706' },
  { id: 'thumbs-up', label: 'Love Us', defaultColor: '#2563EB' },
  { id: 'new-spark', label: 'Featured', defaultColor: '#7C3AED' },
  { id: 'coffee-badge', label: 'Hospitality', defaultColor: '#7C2D12' },
];

export function buildStickerSvgString(id: CardStickerId, color: string): string {
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#1D4ED8';

  switch (id) {
    case 'five-stars':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 64">
        <rect x="2" y="2" width="176" height="60" rx="14" fill="#FFFFFF" stroke="${safeColor}" stroke-width="3.5"/>
        <g fill="${safeColor}" transform="translate(16,14)">
          <polygon points="12,1 15,8 23,8 17,13 19,21 12,16 5,21 7,13 1,8 9,8"/>
          <polygon transform="translate(30,0)" points="12,1 15,8 23,8 17,13 19,21 12,16 5,21 7,13 1,8 9,8"/>
          <polygon transform="translate(60,0)" points="12,1 15,8 23,8 17,13 19,21 12,16 5,21 7,13 1,8 9,8"/>
          <polygon transform="translate(90,0)" points="12,1 15,8 23,8 17,13 19,21 12,16 5,21 7,13 1,8 9,8"/>
          <polygon transform="translate(120,0)" points="12,1 15,8 23,8 17,13 19,21 12,16 5,21 7,13 1,8 9,8"/>
        </g>
        <text x="90" y="52" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" font-weight="700" fill="#0F172A">RATE US 5 STARS</text>
      </svg>`;

    case 'thank-you-heart':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 120">
        <rect x="4" y="4" width="132" height="112" rx="18" fill="${safeColor}"/>
        <path d="M70 84 C70 84 32 60 32 40 C32 29 41 22 51 22 C59 22 66 27 70 34 C74 27 81 22 89 22 C99 22 108 29 108 40 C108 60 70 84 70 84 Z" fill="#FFFFFF"/>
        <text x="70" y="104" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">THANK YOU!</text>
      </svg>`;

    case 'verified-seal':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="54" fill="${safeColor}"/>
        <circle cx="60" cy="60" r="46" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-dasharray="5 3"/>
        <polyline points="42,61 54,73 80,45" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="60" y="96" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="10" font-weight="700" fill="#FFFFFF">VERIFIED</text>
      </svg>`;

    case 'nfc-tap':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 120">
        <rect x="4" y="4" width="132" height="112" rx="16" fill="#FFFFFF" stroke="${safeColor}" stroke-width="4"/>
        <path d="M52 46 A18 18 0 0 1 52 74" fill="none" stroke="${safeColor}" stroke-width="5" stroke-linecap="round"/>
        <path d="M64 36 A30 30 0 0 1 64 84" fill="none" stroke="${safeColor}" stroke-width="5" stroke-linecap="round"/>
        <path d="M76 26 A42 42 0 0 1 76 94" fill="none" stroke="${safeColor}" stroke-width="5" stroke-linecap="round"/>
        <text x="70" y="106" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="12" font-weight="700" fill="#0F172A">TAP NFC</text>
      </svg>`;

    case 'top-rated':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 130">
        <polygon points="65,6 79,22 100,16 105,37 124,47 116,67 124,87 105,97 100,118 79,112 65,126 51,112 30,118 25,97 6,87 14,67 6,47 25,37 30,16 51,22" fill="${safeColor}"/>
        <circle cx="65" cy="65" r="40" fill="#FFFFFF"/>
        <text x="65" y="61" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14" font-weight="800" fill="#0F172A">TOP</text>
        <text x="65" y="79" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14" font-weight="800" fill="${safeColor}">RATED</text>
      </svg>`;

    case 'thumbs-up':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 120">
        <rect x="4" y="4" width="122" height="112" rx="18" fill="${safeColor}"/>
        <rect x="30" y="50" width="16" height="36" rx="4" fill="#FFFFFF"/>
        <path d="M50 50 L62 24 C65 18 74 20 74 28 L72 44 L92 44 C98 44 102 50 100 56 L94 80 C92 84 88 86 84 86 L50 86 Z" fill="#FFFFFF"/>
        <text x="65" y="106" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" font-weight="700" fill="#FFFFFF">LOVED IT!</text>
      </svg>`;

    case 'new-spark':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 90">
        <rect x="4" y="4" width="132" height="82" rx="14" fill="#FFFFFF" stroke="${safeColor}" stroke-width="4"/>
        <polygon points="34,20 39,34 53,39 39,44 34,58 29,44 15,39 29,34" fill="${safeColor}"/>
        <text x="86" y="42" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14" font-weight="800" fill="#0F172A">SCAN</text>
        <text x="86" y="60" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14" font-weight="800" fill="${safeColor}">&amp; WIN</text>
      </svg>`;

    case 'coffee-badge':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 120">
        <circle cx="65" cy="60" r="54" fill="${safeColor}"/>
        <rect x="38" y="42" width="44" height="34" rx="6" fill="#FFFFFF"/>
        <path d="M82 48 H90 C94 48 96 52 96 56 C96 60 94 64 90 64 H82" fill="none" stroke="#FFFFFF" stroke-width="5"/>
        <rect x="34" y="80" width="56" height="6" rx="3" fill="#FFFFFF"/>
        <text x="65" y="30" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="10" font-weight="700" fill="#FFFFFF">LOCAL FAVORITE</text>
      </svg>`;
  }
}

export function buildStickerDataUri(id: CardStickerId, color: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildStickerSvgString(id, color))}`;
}
