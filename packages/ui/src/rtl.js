// Right to left: mirrors the CSS that MUI and our own `sx` write, for Arabic.
//
// A plugin for stylis (the CSS compiler inside Emotion), used only by the Arabic style cache
// (provider.jsx). The browser already lays out text, flex rows and grids from the right once
// <html dir="rtl"> is set; what it cannot know is which physical side a style meant, so this
// swaps them: margin-left becomes margin-right, left: 8px becomes right: 8px, the 2nd and 4th
// of four margins trade places, a shadow or a translateX moves the other way.
// It follows the rules of CSSJanus (used by Wikipedia), for the properties this code base uses.

const SIDE = /(^|-)(left|right)(?=-|$)/g;
const WORD = /(?<![-\w])(left|right)(?![-\w])/g;
const swapWord = (s) => s.replace(WORD, (w) => (w === 'left' ? 'right' : 'left'));
const swapSide = (prop) => prop.replace(SIDE, (all, dash, side) => `${dash}${side === 'left' ? 'right' : 'left'}`);

/** Splits on `sep` (a space or a comma) outside brackets. */
function split(value, sep) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    const cut = depth === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep);
    if (cut) {
      if (cur.trim() || sep !== ' ') out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim() || (sep !== ' ' && out.length)) out.push(cur.trim());
  return out;
}

function negate(v) {
  if (/^[+-]?0(\.0+)?[a-z%]*$/i.test(v)) return v;
  if (v.startsWith('-')) return v.slice(1);
  if (v.startsWith('+')) return `-${v.slice(1)}`;
  if (/^(calc|var|min|max|clamp)\(/i.test(v)) return `calc(-1 * ${v})`;
  return `-${v}`;
}

const isLength = (v) => /^[+-]?\.?\d/.test(v);

/** Keeps a trailing !important aside while `fn` changes the value. */
function important(value, fn) {
  const m = value.match(/\s*!important\s*$/i);
  return m ? fn(value.slice(0, m.index)) + m[0] : fn(value);
}

function fourSides(value) {
  return important(value, (v) => {
    const p = split(v, ' ');
    return p.length === 4 ? [p[0], p[3], p[2], p[1]].join(' ') : v;
  });
}

function radius(value) {
  return important(value, (v) =>
    split(v, '/')
      .map((side) => {
        const p = split(side, ' ');
        if (p.length === 2) return [p[1], p[0]].join(' ');
        if (p.length === 3) return [p[1], p[0], p[1], p[2]].join(' ');
        if (p.length === 4) return [p[1], p[0], p[3], p[2]].join(' ');
        return side;
      })
      .join(' / '),
  );
}

function shadow(value) {
  return important(value, (v) =>
    split(v, ',')
      .map((one) => {
        const p = split(one, ' ');
        const i = p.findIndex(isLength);
        if (i >= 0) p[i] = negate(p[i]);
        return p.join(' ');
      })
      .join(', '),
  );
}

function transform(value) {
  return value.replace(/\b(translateX|translate|translate3d)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (all, fn, args) => {
    const p = split(args, ',');
    p[0] = negate(p[0]);
    return `${fn}(${p.join(', ')})`;
  });
}

const FOUR = new Set(['margin', 'padding', 'border-width', 'border-color', 'border-style', 'inset', 'scroll-margin', 'scroll-padding']);
const KEYWORDS = new Set(['float', 'clear', 'text-align', 'text-align-last', 'transform-origin', 'background-position', 'object-position', 'perspective-origin', 'transition', 'transition-property', 'will-change', 'background', 'background-image', 'mask-image']);

/** The mirrored [property, value] of one declaration, or null when it reads the same both ways. */
export function flipDeclaration(prop, value) {
  if (prop.startsWith('--')) return null;
  let p = swapSide(prop);
  let v = value;
  if (FOUR.has(p)) v = fourSides(v);
  else if (p === 'border-radius') v = radius(v);
  else if (p === 'box-shadow' || p === 'text-shadow') v = shadow(v);
  else if (p === 'transform') v = transform(v);
  if (KEYWORDS.has(p)) v = swapWord(v);
  return p === prop && v === value ? null : [p, v];
}

/** The stylis plugin. Changes each declaration in place, before the prefixer runs. */
export function rtlPlugin(element) {
  if (element.type !== 'decl') return;
  const next = flipDeclaration(element.props, element.children);
  if (!next) return;
  const [prop, value] = next;
  element.props = prop;
  element.children = value;
  element.value = `${prop}:${value};`;
  element.length = prop.length;
}
