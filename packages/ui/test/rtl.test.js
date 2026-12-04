import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, middleware, prefixer, serialize, stringify } from 'stylis';
import { flipDeclaration, rtlPlugin } from '../src/rtl.js';

const css = (text) => serialize(compile(text), middleware([rtlPlugin, prefixer, stringify]));

test('RTL: sides swap in property names', () => {
  assert.equal(css('.a{margin-left:8px;padding-right:2px;left:0;border-top-left-radius:4px;border-left:1px solid red}'),
    '.a{margin-right:8px;padding-left:2px;right:0;border-top-right-radius:4px;border-right:1px solid red;}');
});

test('RTL: four values and corners trade places, two-value shorthands stay', () => {
  assert.equal(css('.a{margin:1px 2px 3px 4px;padding:0 16px;border-radius:1px 2px 3px 4px}'), '.a{margin:1px 4px 3px 2px;padding:0 16px;border-radius:2px 1px 4px 3px;}');
  assert.deepEqual(flipDeclaration('border-radius', '10px 20px / 5px'), ['border-radius', '20px 10px / 5px']);
  assert.deepEqual(flipDeclaration('margin', '1px 2px 3px 4px !important'), ['margin', '1px 4px 3px 2px !important']);
});

test('RTL: keywords, shadows and moves flip; colours and variables do not', () => {
  assert.deepEqual(flipDeclaration('text-align', 'left'), ['text-align', 'right']);
  assert.deepEqual(flipDeclaration('float', 'right'), ['float', 'left']);
  assert.deepEqual(flipDeclaration('box-shadow', '2px 4px 8px rgba(0, 0, 0, 0.2), inset -1px 0 0 #fff'), ['box-shadow', '-2px 4px 8px rgba(0, 0, 0, 0.2), inset 1px 0 0 #fff']);
  assert.equal(flipDeclaration('box-shadow', '0 0 0 3px var(--x)'), null);
  assert.deepEqual(flipDeclaration('transform', 'translate(-50%, -100%)'), ['transform', 'translate(50%, -100%)']);
  assert.deepEqual(flipDeclaration('transform', 'translateX(32px) scale(1.1)'), ['transform', 'translateX(-32px) scale(1.1)']);
  assert.deepEqual(flipDeclaration('transform', 'translateX(calc(100% - 4px))'), ['transform', 'translateX(calc(-1 * calc(100% - 4px)))']);
  assert.deepEqual(flipDeclaration('transition', 'left 200ms, transform 200ms'), ['transition', 'right 200ms, transform 200ms']);
  assert.deepEqual(flipDeclaration('background', 'linear-gradient(to right, #fff, #000)'), ['background', 'linear-gradient(to left, #fff, #000)']);
  assert.equal(flipDeclaration('color', 'red'), null);
  assert.equal(flipDeclaration('--side', 'left'), null);
  assert.equal(flipDeclaration('margin-inline-start', '4px'), null);
});

test('RTL: rules inside media queries and keyframes flip too', () => {
  assert.equal(css('@media (min-width:600px){.a{left:4px}}'), '@media (min-width:600px){.a{right:4px;}}');
  assert.ok(css('@keyframes k{0%{left:-35%}100%{left:100%}}').endsWith('@keyframes k{0%{right:-35%;}100%{right:100%;}}'));
});
