import '@fontsource-variable/inter';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { theme } from './theme.js';

export function FrostrideProvider({ children }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
