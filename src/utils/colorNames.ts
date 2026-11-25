interface NamedPigment {
  name: string;
  r: number;
  g: number;
  b: number;
}

const ARTIST_PIGMENTS: NamedPigment[] = [
  { name: 'Porcelain White', r: 252, g: 250, b: 247 },
  { name: 'Strawberry Milk', r: 255, g: 240, b: 245 },
  { name: 'Baby Pink', r: 255, g: 214, b: 229 },
  { name: 'Blush Petal', r: 246, g: 184, b: 204 },
  { name: 'Rose Berry', r: 229, g: 115, b: 153 },
  { name: 'Dusty Rose', r: 196, g: 122, b: 138 },
  { name: 'Coral Blush', r: 242, g: 125, b: 114 },
  { name: 'Crimson Red', r: 214, g: 46, b: 48 },
  { name: 'Ruby Wine', r: 148, g: 34, b: 56 },
  { name: 'Terracotta', r: 217, g: 107, b: 67 },
  { name: 'Burnt Sienna', r: 182, g: 82, b: 48 },
  { name: 'Sunset Peach', r: 244, g: 162, b: 97 },
  { name: 'Apricot Cream', r: 248, g: 204, b: 162 },
  { name: 'Honey Cream', r: 240, g: 205, b: 149 },
  { name: 'Warm Ochre', r: 228, g: 196, b: 92 },
  { name: 'Buttercup', r: 252, g: 228, b: 124 },
  { name: 'Raw Umber', r: 122, g: 88, b: 58 },
  { name: 'Cocoa Ink', r: 84, g: 56, b: 44 },
  { name: 'Sage Mist', r: 178, g: 204, b: 174 },
  { name: 'Matcha Cream', r: 168, g: 214, b: 154 },
  { name: 'Mint Pastel', r: 182, g: 238, b: 214 },
  { name: 'Forest Moss', r: 68, g: 122, b: 84 },
  { name: 'Cloak Teal', r: 42, g: 157, b: 143 },
  { name: 'Deep Slate', r: 38, g: 70, b: 83 },
  { name: 'Sky Pastel', r: 172, g: 216, b: 246 },
  { name: 'Cerulean', r: 78, g: 148, b: 214 },
  { name: 'Cobalt Ink', r: 44, g: 82, b: 164 },
  { name: 'Midnight Navy', r: 28, g: 36, b: 68 },
  { name: 'Periwinkle', r: 154, g: 164, b: 232 },
  { name: 'Soft Lavender', r: 214, g: 198, b: 242 },
  { name: 'Lilac Mist', r: 184, g: 148, b: 226 },
  { name: 'Royal Violet', r: 124, g: 92, b: 199 },
  { name: 'Plum Shadow', r: 102, g: 62, b: 92 },
  { name: 'Warm Plum', r: 61, g: 37, b: 48 },
  { name: 'Pearl Gray', r: 218, g: 216, b: 220 },
  { name: 'Graphite', r: 112, g: 112, b: 120 },
  { name: 'Charcoal Ink', r: 32, g: 32, b: 36 },
  { name: 'Obsidian', r: 14, g: 14, b: 18 },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '00', 16);
  const g = parseInt(clean.slice(2, 4) || '00', 16);
  const b = parseInt(clean.slice(4, 6) || '00', 16);
  return [r, g, b];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return [h, s * 100, l * 100];
}

/**
 * Generates an aesthetic artist-friendly color name from any #RRGGBB hex code.
 */
export function getColorName(hex: string): string {
  const [r, g, b] = hexToRgb(hex);

  // 1. Check closest curated artist pigment first
  let best = ARTIST_PIGMENTS[0];
  let bestDist = Infinity;
  for (const p of ARTIST_PIGMENTS) {
    const dist = Math.hypot(r - p.r, g - p.g, b - p.b);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  if (bestDist <= 42) {
    return best.name;
  }

  // 2. Smart HSL artist descriptor fallback
  const [h, s, l] = rgbToHsl(r, g, b);
  if (s < 10) {
    if (l > 90) return 'Ivory White';
    if (l > 70) return 'Silver Mist';
    if (l > 42) return 'Warm Gray';
    if (l > 18) return 'Charcoal';
    return 'Ink Black';
  }

  const tone =
    l > 80 ? 'Pastel' : l > 64 ? 'Soft' : l < 26 ? 'Deep' : s < 35 ? 'Dusty' : s > 75 ? 'Vivid' : 'Warm';

  let hueName = 'Rose';
  if (h < 14 || h >= 345) hueName = 'Crimson';
  else if (h < 32) hueName = 'Coral';
  else if (h < 48) hueName = 'Amber';
  else if (h < 68) hueName = 'Gold';
  else if (h < 95) hueName = 'Olive';
  else if (h < 152) hueName = 'Sage';
  else if (h < 188) hueName = 'Teal';
  else if (h < 220) hueName = 'Sky';
  else if (h < 252) hueName = 'Cobalt';
  else if (h < 285) hueName = 'Violet';
  else if (h < 322) hueName = 'Orchid';
  else hueName = 'Rose';

  return `${tone} ${hueName}`;
}
