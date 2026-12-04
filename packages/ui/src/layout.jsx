import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { t } from '@frostride/data/i18n';
import { BottomNavigation, BottomNavigationAction, Box, IconButton, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { glass, glassBar } from './glass.js';
import { colors, radius } from './tokens.js';

export const TAB_BAR_HEIGHT = 64;
export const TOP_BAR_HEIGHT = 56;
const SAFE_BOTTOM = 'env(safe-area-inset-bottom, 0px)';
const SAFE_TOP = 'env(safe-area-inset-top, 0px)';

// ------------------------------------------------------------ the phone keyboard

// On a phone the keyboard pushes the bottom of the page up. The tab bar then sat on
// top of the keyboard and covered whatever was just above it, such as a step's
// Confirm button. While a text field has focus on a touch screen, the tab bar
// steps aside and bottom sheets take its place.
const keyboardListeners = new Set();
let keyboardOpen = false;
const isTextField = (el) =>
  el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['button', 'checkbox', 'radio', 'submit', 'file', 'range', 'color'].includes(el.type)));
function setKeyboard(open) {
  if (open === keyboardOpen) return;
  keyboardOpen = open;
  for (const l of keyboardListeners) l();
}
if (typeof document !== 'undefined' && typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) {
  document.addEventListener('focusin', (e) => setKeyboard(isTextField(e.target)));
  document.addEventListener('focusout', () => setTimeout(() => setKeyboard(isTextField(document.activeElement)), 0));
  // A tap on a button would first take the focus from the text field, the keyboard
  // would close and the page would jump down under the finger, and the tap missed the
  // button. Keeping the focus where it is until the click lands keeps everything still.
  document.addEventListener(
    'mousedown',
    (e) => {
      if (!keyboardOpen || !(e.target instanceof Element)) return;
      const control = e.target.closest('button, [role="button"], a[href]');
      if (control && !isTextField(control)) e.preventDefault();
    },
    true,
  );
}
const subscribeKeyboard = (l) => (keyboardListeners.add(l), () => keyboardListeners.delete(l));

/** True while the phone's keyboard is likely open: a text field has focus on a touch screen. */
export function useKeyboardOpen() {
  return useSyncExternalStore(subscribeKeyboard, () => keyboardOpen, () => false);
}

/** A surface that floats above other content. */
export function Glass({ children, sx, radius: r = radius.card, component = 'div', ...rest }) {
  return (
    <Box component={component} sx={{ ...glass, borderRadius: `${r}px`, ...sx }} {...rest}>
      {children}
    </Box>
  );
}

/**
 * Phone-first frame. Full screen on phones; a centred column on wider screens.
 * `tabs` renders the bottom tab bar.
 */
export function MobileShell({ children, tabs }) {
  return (
    <Box sx={{ minHeight: 'var(--fr-vh)', display: 'flex', justifyContent: 'center', bgcolor: { xs: 'background.default', sm: colors.surface } }}>
      <Box
        sx={{
          position: 'relative',
          width: '100%',
          maxWidth: 480,
          height: 'var(--fr-vh)',
          overflow: 'hidden',
          bgcolor: 'background.default',
          boxShadow: { sm: `0 0 0 1px ${colors.line}` },
        }}
      >
        <Box
          component="main"
          id="main"
          sx={{
            position: 'absolute',
            inset: 0,
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            pb: tabs ? `calc(${TAB_BAR_HEIGHT}px + ${SAFE_BOTTOM})` : SAFE_BOTTOM,
          }}
        >
          {children}
        </Box>
        {tabs}
      </Box>
    </Box>
  );
}

/** Bottom tabs. Three at most. */
export function TabBar({ items, value, onChange }) {
  if (import.meta.env?.DEV && items.length > 3) console.warn('TabBar: use three tabs at most.');
  const keyboard = useKeyboardOpen();
  return (
    <Box
      component="nav"
      aria-label={t('Main')}
      hidden={keyboard}
      sx={{
        ...glassBar,
        display: keyboard ? 'none' : 'block',
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 20,
        borderTop: '1px solid rgba(220, 228, 238, 0.8)',
        pb: SAFE_BOTTOM,
      }}
    >
      <BottomNavigation
        showLabels
        value={value}
        onChange={(_, v) => onChange(v)}
        sx={{
          height: TAB_BAR_HEIGHT,
          bgcolor: 'transparent',
          '& .MuiBottomNavigationAction-root': { color: colors.muted, minWidth: 0, gap: '2px' },
          '& .MuiBottomNavigationAction-root.Mui-selected': { color: colors.primary },
          '& .MuiBottomNavigationAction-label': { fontSize: '0.75rem', fontWeight: 600 },
          '& .MuiBottomNavigationAction-label.Mui-selected': { fontSize: '0.75rem' },
        }}
      >
        {items.map((it) => (
          <BottomNavigationAction key={it.value} value={it.value} label={it.label} icon={it.icon} />
        ))}
      </BottomNavigation>
    </Box>
  );
}

/** Top bar for scrolling pages. Sticks to the top as glass. */
export function TopBar({ title, onBack, action, sx }) {
  return (
    <Box
      component="header"
      sx={{
        ...glassBar,
        position: 'sticky',
        top: 0,
        zIndex: 10,
        pt: SAFE_TOP,
        borderBottom: '1px solid rgba(220, 228, 238, 0.8)',
        ...sx,
      }}
    >
      <Box sx={{ height: TOP_BAR_HEIGHT, display: 'flex', alignItems: 'center', gap: 0.5, px: onBack ? 0.5 : 2 }}>
        {onBack && (
          <IconButton aria-label={t('Back')} onClick={onBack} sx={{ color: 'text.primary' }}>
            <ArrowBackRounded className="fr-flip" />
          </IconButton>
        )}
        <Typography component="h1" variant="h3" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {title}
        </Typography>
        {action && <Box sx={{ pr: onBack ? 1 : 0 }}>{action}</Box>}
      </Box>
    </Box>
  );
}

/** A scrolling page with a top bar. */
export function Page({ title, onBack, action, children, sx }) {
  return (
    <>
      <TopBar title={title} onBack={onBack} action={action} />
      <Box sx={{ px: 2, pt: 2, pb: 4, ...sx }}>{children}</Box>
    </>
  );
}

/**
 * Glass sheet over a full-screen map. Tap the handle to fold it down so the
 * map shows; `peek` is what stays visible when folded.
 */
export function BottomSheet({ children, peek, bottom: aboveTabs = 0, maxHeight = 'calc(var(--fr-vh) * 0.72)', foldable = true, onHeight, label, sx }) {
  const [folded, setFolded] = useState(false);
  // With the keyboard open the tab bar is gone: use its space, and all the height there is.
  const keyboard = useKeyboardOpen();
  const bottom = keyboard ? 0 : aboveTabs;
  if (keyboard) maxHeight = 'calc(var(--fr-vh) - 16px)';
  const canFold = foldable && peek != null;
  const ref = useRef(null);
  const heightCb = useRef(onHeight);
  heightCb.current = onHeight;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => heightCb.current?.(el.offsetHeight + bottom + 8));
    ro.observe(el);
    return () => ro.disconnect();
  }, [bottom]);

  return (
    <Glass
      ref={ref}
      component="section"
      aria-label={label}
      radius={radius.sheet}
      sx={{
        position: 'absolute',
        left: 8,
        right: 8,
        bottom: `calc(${bottom}px + 8px)`,
        zIndex: 15,
        display: 'flex',
        flexDirection: 'column',
        maxHeight,
        overflow: 'hidden',
        ...sx,
      }}
    >
      {canFold ? (
        <Box
          component="button"
          type="button"
          onClick={() => setFolded((f) => !f)}
          aria-label={folded ? t('Show details') : t('Hide details')}
          aria-expanded={!folded}
          sx={{ all: 'unset', cursor: 'pointer', display: 'flex', justifyContent: 'center', py: 1.25, '&:focus-visible': { outline: `2px solid ${colors.primary}`, borderRadius: 2 } }}
        >
          <Box sx={{ width: 40, height: 5, borderRadius: 3, bgcolor: '#C3CFDD' }} />
        </Box>
      ) : (
        <Box sx={{ height: 14 }} />
      )}
      <Box sx={{ overflowY: 'auto', px: 2, pb: 2, overscrollBehavior: 'contain' }}>{folded && canFold ? peek : children}</Box>
    </Glass>
  );
}
