// Languages: Arabic (Egypt) and English.
//
// Text is written in English in the code and looked up when the language is Arabic:
//   t('Book a truck')                      -> احجز عربية
//   t('Sent to {phone}', { phone })        -> values fill {placeholders}
//   t('{n} pallets', { n: 3 })             -> a dictionary entry can be { one, two, few, many, other }:
//                                             the form is picked for n (Arabic has six forms)
// A text missing from the Arabic dictionary shows in English. A test reads every t('…') in the
// apps and fails on any that has no Arabic (packages/data/test/i18n.test.js).
//
// The apps pick the language once at start (initLang) and reload to change it, so nothing on
// screen is left in the old language. The server uses withLang() around one text at a time.

import { AR } from './ar.js';

export const LANGS = ['ar', 'en'];

// Left-to-right isolate: keeps a phone number, a plate or a temperature in one piece, in its
// own order, inside Arabic text ("0100 555 0101" would otherwise show its groups reversed).
export const LRI = '⁦';
export const PDI = '⁩';

const dicts = { ar: Object.assign(Object.create(null), AR), en: Object.create(null) };
let current = 'en';

/** Adds texts to a language's dictionary: { 'English text': 'translation' }. */
export function addStrings(lang, dict) {
  Object.assign(dicts[lang], dict);
}

export function getLang() {
  return current;
}

export function setLang(lang) {
  current = LANGS.includes(lang) ? lang : 'en';
}

export function isRtl(lang = current) {
  return lang === 'ar';
}

/** Runs `fn` with `lang` as the language and puts the old one back. For one text on the server. */
export function withLang(lang, fn) {
  const before = current;
  setLang(lang);
  try {
    return fn();
  } finally {
    current = before;
  }
}

/** Wraps left-to-right text (a phone number, a plate) so it reads right inside Arabic. */
export function ltr(text) {
  return current === 'ar' && text !== '' && text != null ? `${LRI}${text}${PDI}` : text;
}

const rules = {};
function form(entry, n, lang) {
  if (typeof entry === 'string') return entry;
  const rule = (rules[lang] ??= new Intl.PluralRules(lang === 'ar' ? 'ar-EG' : 'en'));
  return entry[rule.select(Number(n) || 0)] ?? entry.other;
}

/** The text in the current language, with {name} filled from `vars`. */
export function t(text, vars) {
  const entry = dicts[current][text] ?? dicts.en[text] ?? text;
  const out = form(entry, vars?.n, entry === dicts[current][text] ? current : 'en');
  if (!vars) return out;
  return out.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name]) : all));
}

/** True when `text` has an entry for `lang` (for the tests). */
export function hasText(lang, text) {
  return text in dicts[lang];
}

/** The whole dictionary of a language (for the tests). */
export function strings(lang) {
  return dicts[lang];
}

/**
 * Picks the app's language at start: the person's last choice on this phone, else `fallback`.
 * Sets <html lang dir> so the browser lays the page out from the right in Arabic.
 * `app` keeps each app's choice apart (the admin panel never calls this and stays English).
 */
export function initLang(app, fallback = 'ar') {
  let saved = null;
  try {
    saved = localStorage.getItem(`frostride.lang.${app}`);
  } catch {
    // storage blocked: use the fallback
  }
  setLang(saved ?? fallback);
  // The Android app's own screens and notifications follow (android/common/.../Lang.kt).
  try {
    globalThis.FrostrideShell?.setLanguage?.(current);
  } catch {
    // an older Android app without it: its screens stay as they were
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current === 'ar' ? 'ar-EG' : 'en';
    document.documentElement.dir = isRtl() ? 'rtl' : 'ltr';
  }
  return current;
}

/** Saves a new language for `app` and reloads, so every screen redraws in it. */
export function changeLang(app, lang) {
  try {
    localStorage.setItem(`frostride.lang.${app}`, lang);
  } catch {
    // storage blocked: the change lasts until the page reloads
  }
  window.location.reload();
}
