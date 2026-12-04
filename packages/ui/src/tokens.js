// Brand colours. White and blues only; red is kept for errors.
// Contrast (WCAG): text 16.7:1 on white; muted 6.1:1 on white, 5.4:1 on ice and
// at least 4.8:1 on glass even over the darkest blue; primary 5.8:1 on white.
// Accent (#42A5F5) is 2.6:1, so it is never used for text.
// Muted was #5B6B7F in the brief; darkened slightly to stay AA on glass.

export const colors = {
  background: '#FFFFFF',
  surface: '#F5F8FC',
  primary: '#1565C0',
  primaryDark: '#0D47A1',
  accent: '#42A5F5',
  ice: '#E3F2FD',
  text: '#0B1F33',
  muted: '#536377',
  line: '#DCE4EE',
  danger: '#C62828',
  dangerSoft: '#FDECEC',
};

export const radius = {
  card: 14,
  sheet: 24,
  control: 12,
  pill: 999,
};

// Inter has no Arabic letters: the browser takes those from IBM Plex Sans Arabic (fonts/arabic.css).
export const fontFamily =
  '"Inter Variable", Inter, "IBM Plex Sans Arabic", system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
