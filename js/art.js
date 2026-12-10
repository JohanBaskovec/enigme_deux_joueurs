// Shared shapes and colors, drawn as SVG in a 100x100 box.
import { s, cap } from './ui.js';

export const PALETTE = {
  red: '#ef6b5f',
  orange: '#f59a4a',
  yellow: '#f5cd4b',
  green: '#55c27f',
  blue: '#5e93f0',
  purple: '#b083ea',
  pink: '#f28dbb',
  white: '#f1ece0',
};

export const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond', 'moon', 'cross'];

function starPoints(cx, cy, R, r, n = 5) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 ? r : R;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** The raw shape element (path/circle/...) in a 100x100 box. */
export function shapeNode(shape, fill, extra = {}) {
  const a = { fill, ...extra };
  switch (shape) {
    case 'circle': return s('circle', { cx: 50, cy: 50, r: 38, ...a });
    case 'square': return s('rect', { x: 15, y: 15, width: 70, height: 70, rx: 8, ...a });
    case 'triangle': return s('path', { d: 'M50 10 L91 84 L9 84 Z', 'stroke-linejoin': 'round', ...a });
    case 'star': return s('polygon', { points: starPoints(50, 54, 46, 19), ...a });
    case 'heart': return s('path', { d: 'M50 88 C22 68 6 50 14 30 C21 13 42 12 50 28 C58 12 79 13 86 30 C94 50 78 68 50 88 Z', ...a });
    case 'diamond': return s('path', { d: 'M50 6 L88 50 L50 94 L12 50 Z', ...a });
    case 'moon': return s('path', { d: 'M62 8 A43 43 0 1 0 92 70 A35 35 0 0 1 62 8 Z', ...a });
    case 'cross': return s('path', { d: 'M37 10 H63 V37 H90 V63 H63 V90 H37 V63 H10 V37 H37 Z', ...a });
    default: return s('circle', { cx: 50, cy: 50, r: 30, ...a });
  }
}

/** Standalone inline SVG icon of a colored shape. */
export function shapeSvg(shape, color, { size = 40, cls = '' } = {}) {
  return s('svg', { viewBox: '0 0 100 100', width: size, height: size, class: `icon ${cls}` },
    shapeNode(shape, PALETTE[color] || color, { stroke: '#00000040', 'stroke-width': 3 }));
}

/** A shape placed inside a larger SVG, centred at (x, y). */
export function shapeAt(shape, color, x, y, size, extra = {}) {
  const k = size / 100;
  return s('g', { transform: `translate(${x - size / 2} ${y - size / 2}) scale(${k})` },
    shapeNode(shape, PALETTE[color] || color, extra));
}

export const signName = (sign) => `${cap(sign.color)} ${cap(sign.shape)}`;
