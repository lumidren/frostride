import '@fontsource-variable/inter';
import './fonts/arabic.css';
import { useMemo } from 'react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { CacheProvider } from '@emotion/react';
import createCache from '@emotion/cache';
import { prefixer } from 'stylis';
import { getLang } from '@frostride/data/i18n';
import { makeTheme } from './theme.js';
import { rtlPlugin } from './rtl.js';
import { ErrorBoundary } from './ErrorBoundary.jsx';

/** An Emotion style cache that mirrors every style for a right-to-left page (rtl.js). */
export function createRtlCache(key = 'fr-rtl') {
  return createCache({ key, stylisPlugins: [rtlPlugin, prefixer] });
}

let rtlCache = null;

/**
 * Theme, base styles and a crash screen for every Frostride page, in the app's language
 * (initLang). In Arabic the styles are mirrored through the RTL cache, unless `ownCache` says
 * the page already set up a cache of its own (the brand site does, to render ahead of time).
 */
export function FrostrideProvider({ children, lang = getLang(), ownCache = false, font }) {
  const theme = useMemo(() => makeTheme(lang, font ? { font } : undefined), [lang, font]);
  const tree = (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary>{children}</ErrorBoundary>
    </ThemeProvider>
  );
  if (lang !== 'ar' || ownCache) return tree;
  rtlCache ??= createRtlCache();
  return <CacheProvider value={rtlCache}>{tree}</CacheProvider>;
}
