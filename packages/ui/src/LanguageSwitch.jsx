import { Button } from '@mui/material';
import TranslateRounded from '@mui/icons-material/TranslateRounded';
import { changeLang, getLang } from '@frostride/data/i18n';

/**
 * One tap to the other language, written in that language (العربية / English) so it can be
 * found by someone who cannot read the current one. Reloads the app in the new language.
 */
export function LanguageSwitch({ app, size = 'small', sx }) {
  const ar = getLang() === 'ar';
  return (
    <Button
      size={size}
      variant="outlined"
      startIcon={<TranslateRounded />}
      onClick={() => changeLang(app, ar ? 'en' : 'ar')}
      lang={ar ? 'en' : 'ar'}
      sx={{ flexShrink: 0, fontWeight: 600, ...sx }}
    >
      {ar ? 'English' : 'العربية'}
    </Button>
  );
}
