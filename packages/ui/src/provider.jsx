import '@fontsource-variable/inter';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { theme } from './theme.js';
import { ErrorBoundary } from './ErrorBoundary.jsx';

export function FrostrideProvider({ children }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary>{children}</ErrorBoundary>
    </ThemeProvider>
  );
}
