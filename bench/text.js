// Mesure et dessin du texte, avec les règles de M5GFX (LGFXBase::text_width, draw_string et drawChar).
import { FONTS } from "./fonts.js";

const pixels = FONTS.map((font) => Uint8Array.from(atob(font.bits), (c) => c.charCodeAt(0)));

// Un caractère absent de la police, comme « é », laisse un vide : c'est ce que fait la carte.
function glyph(id, code) {
  const { first, glyphs } = FONTS[id];
  let at = (code - first) * 6;
  const known = at >= 0 && at < glyphs.length;
  if (!known) at = 0;
  const [offset, width, height, x, y, advance] = glyphs.slice(at, at + 6);
  return { offset, width, height: known ? height : 0, x, y, advance };
}
const visible = (text) => [...text].map((char) => char.codePointAt(0)).filter((code) => code >= 32);

// « cursor » : avance du curseur après le texte. Sinon, largeur occupée, qui peut dépasser un peu l'avance.
export function textWidth(id, text, size, cursor = false) {
  let left = 0, right = 0;
  visible(text).forEach((code, i) => {
    const { width, x, advance } = glyph(id, code), shift = Math.floor(x * size), step = Math.floor(advance * size);
    if (!i && x < 0) left = right = -shift;
    right = left + Math.max(step, Math.floor(width * size) + shift);
    left += step;
  });
  return cursor ? left : right;
}

// Appelle fill(x, y, largeur, hauteur, encre) pour chaque rectangle. « background » : le fond est peint aussi.
export function drawText(fill, id, text, x, y, datum, size, background) {
  const font = FONTS[id], codes = visible(text), width = textWidth(id, text, size), height = Math.floor(font.height * size);
  if (datum & 4) y -= height >> 1;
  else if (datum & 8) y -= height;
  else if (datum & 16) y -= Math.floor(font.baseline * size);
  if (datum & 1) x -= width >> 1;
  else if (datum & 2) x -= width;
  if (codes.length) x -= Math.min(0, Math.floor(glyph(id, codes[0]).x * size));
  let filled = -Infinity;
  for (const code of codes) {
    const g = glyph(id, code), shift = Math.floor(g.x * size), step = Math.floor(g.advance * size);
    if (background) {
      const from = Math.max(filled, x + Math.min(0, shift));
      filled = x + Math.max(Math.floor(g.width * size) + shift, step);
      if (filled > from) fill(from, y, filled - from, height, false);
    }
    for (let row = 0; row < g.height; row++) {
      const top = Math.floor((g.y + row) * size), high = Math.max(1, Math.floor((g.y + row + 1) * size) - top);
      const lit = (column) => { const bit = row * g.width + column; return pixels[id][g.offset + (bit >> 3)] & (128 >> (bit & 7)); };
      for (let column = 0; column < g.width; column++) {
        if (!lit(column)) continue;
        const start = column;
        while (column + 1 < g.width && lit(column + 1)) column++;
        const a = Math.floor(start * size);
        fill(x + shift + a, y + top, Math.max(1, Math.floor((column + 1) * size) - a), high, true);
      }
    }
    x += step;
  }
}
