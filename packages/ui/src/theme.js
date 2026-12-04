import { createTheme } from '@mui/material/styles';
import { colors, fontFamily, radius } from './tokens.js';
import { glass } from './glass.js';

// Arabic letters join up, so they get no letter spacing, and a little more line height for
// their taller shapes.
const tight = (spacing, lineHeight, ar) => (ar ? { letterSpacing: 0, lineHeight: lineHeight + 0.2 } : { letterSpacing: spacing, lineHeight });

/**
 * The theme for a language: 'ar' lays out from the right (with the RTL style cache in provider.jsx).
 * `font` replaces the font stack (the brand site sets its own).
 */
export function makeTheme(lang = 'en', { font = fontFamily } = {}) {
  const ar = lang === 'ar';
  return createTheme({
  direction: ar ? 'rtl' : 'ltr',
  palette: {
    mode: 'light',
    primary: { main: colors.primary, dark: colors.primaryDark, light: colors.accent, contrastText: '#FFFFFF' },
    secondary: { main: colors.primaryDark, contrastText: '#FFFFFF' },
    info: { main: colors.accent },
    error: { main: colors.danger },
    background: { default: colors.background, paper: colors.background },
    text: { primary: colors.text, secondary: colors.muted },
    divider: colors.line,
    action: { selected: colors.ice, hover: 'rgba(21, 101, 192, 0.06)' },
  },
  shape: { borderRadius: radius.control },
  typography: {
    fontFamily: font,
    h1: { fontSize: '2rem', fontWeight: 700, ...tight('-0.02em', 1.15, ar) },
    h2: { fontSize: '1.5rem', fontWeight: 700, ...tight('-0.015em', 1.2, ar) },
    h3: { fontSize: '1.25rem', fontWeight: 650, ...tight('-0.01em', 1.25, ar) },
    h4: { fontSize: '1.0625rem', fontWeight: 650, lineHeight: ar ? 1.45 : 1.3 },
    body1: { fontSize: '1rem', lineHeight: 1.5 },
    body2: { fontSize: '0.9375rem', lineHeight: 1.45 },
    caption: { fontSize: '0.8125rem', lineHeight: 1.4 },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
    overline: { textTransform: 'none', letterSpacing: 0, fontWeight: 600, fontSize: '0.8125rem' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: { WebkitTextSizeAdjust: '100%' },
        // The screen height that follows the phone's own bars and keyboard (dvh) where the
        // browser has it, else the plain height: without this, a 2021 WebView drew a white page.
        ':root': { '--fr-vh': '100vh' },
        '@supports (height: 100dvh)': { ':root': { '--fr-vh': '100dvh' } },
        body: { backgroundColor: colors.background, WebkitFontSmoothing: 'antialiased', MozOsxFontSmoothing: 'grayscale' },
        '::selection': { backgroundColor: colors.ice },
        // Arrows and chevrons point the way the page reads: add className="fr-flip".
        '[dir="rtl"] .fr-flip': { transform: 'scaleX(-1)' },
      },
    },
    MuiButtonBase: { defaultProps: { disableRipple: false } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: radius.control, minHeight: 44, paddingInline: 18 },
        sizeLarge: { minHeight: 54, fontSize: '1.0625rem', borderRadius: 14 },
        sizeSmall: { minHeight: 34, paddingInline: 12 },
        containedPrimary: { '&:active': { backgroundColor: colors.primaryDark } },
        outlined: { borderColor: colors.line, '&:hover': { borderColor: colors.primary, backgroundColor: 'rgba(21,101,192,0.04)' } },
      },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: radius.control } } },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: radius.control, fontWeight: 500, height: 36 },
        sizeSmall: { height: 26, borderRadius: 8 },
        outlined: { borderColor: colors.line, backgroundColor: colors.background },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { rounded: { borderRadius: radius.card } },
    },
    MuiCard: {
      styleOverrides: { root: { border: `1px solid ${colors.line}`, borderRadius: radius.card } },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { ...glass, borderRadius: radius.sheet, backgroundImage: 'none' },
      },
    },
    MuiBackdrop: {
      styleOverrides: { root: { backgroundColor: 'rgba(11, 31, 51, 0.28)' } },
    },
    MuiTextField: { defaultProps: { variant: 'outlined', fullWidth: true } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: radius.control,
          backgroundColor: colors.background,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: colors.line },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#B7C6D8' },
        },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { color: colors.muted } } },
    MuiDivider: { styleOverrides: { root: { borderColor: colors.line } } },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: radius.control,
          '&.Mui-selected': { backgroundColor: colors.ice },
          '&.Mui-selected:hover': { backgroundColor: colors.ice },
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: { root: { borderRadius: 4, height: 6, backgroundColor: colors.ice } },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { backgroundColor: colors.text, fontSize: '0.8125rem' } },
    },
    MuiSnackbarContent: {
      styleOverrides: { root: { backgroundColor: colors.text, borderRadius: radius.control } },
    },
    MuiLink: { defaultProps: { underline: 'hover' }, styleOverrides: { root: { color: colors.primary, fontWeight: 500 } } },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: colors.line },
        head: { color: colors.muted, fontWeight: 600, fontSize: '0.8125rem' },
      },
    },
  },
});
}

/** The English theme (the admin panel and older imports). */
export const theme = makeTheme('en');
