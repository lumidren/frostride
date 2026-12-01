// Apple-style glass for surfaces that float over other content: top bars,
// sheets, cards over the map, dialogs. The white is opaque enough (0.86) that
// even muted text keeps AA contrast whatever sits underneath.

export const glass = {
  backgroundColor: 'rgba(255, 255, 255, 0.86)',
  backdropFilter: 'saturate(180%) blur(20px)',
  WebkitBackdropFilter: 'saturate(180%) blur(20px)',
  border: '1px solid rgba(255, 255, 255, 0.7)',
  boxShadow: '0 0 0 1px rgba(13, 71, 161, 0.06), 0 12px 32px rgba(11, 31, 51, 0.12), 0 2px 6px rgba(11, 31, 51, 0.06)',
};

// Lighter variant for bars that sit at the very top or bottom of the screen.
export const glassBar = {
  backgroundColor: 'rgba(255, 255, 255, 0.86)',
  backdropFilter: 'saturate(180%) blur(20px)',
  WebkitBackdropFilter: 'saturate(180%) blur(20px)',
};
