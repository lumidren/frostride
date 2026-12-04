import { Component } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { t } from '@frostride/data/i18n';

/** Shows a short message and a reload button instead of a blank screen. */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Frostride crashed', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box role="alert" sx={{ minHeight: 'var(--fr-vh)', display: 'grid', placeItems: 'center', p: 3, textAlign: 'center' }}>
        <Box>
          <Typography variant="h3" component="h1" sx={{ mb: 1 }}>
            {t('Something went wrong')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
            {t('Reload the page to carry on. Your bookings are safe.')}
          </Typography>
          <Button variant="contained" onClick={() => window.location.reload()}>
            {t('Reload')}
          </Button>
        </Box>
      </Box>
    );
  }
}
