import { useRef, useState } from 'react';
import { t } from '@frostride/data/i18n';
import { Box, Button, Typography } from '@mui/material';
import PhotoCameraOutlined from '@mui/icons-material/PhotoCameraOutlined';
import { colors } from './tokens.js';

/** Shrinks a photo so it stays small enough to keep and send. */
export async function shrinkPhoto(file, maxSide = 640, quality = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(t('This file is not a photo.')));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Opens the camera on phones (file picker elsewhere) and shows the photo taken. */
export function PhotoInput({ value, onChange, label = t('Take photo'), name }) {
  const ref = useRef(null);
  const [error, setError] = useState('');

  async function handle(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setError('');
      onChange(await shrinkPhoto(file));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Box>
      <input ref={ref} type="file" accept="image/*" capture="environment" hidden onChange={handle} name={name} data-testid={name} />
      {value ? (
        <Box sx={{ position: 'relative', borderRadius: '12px', overflow: 'hidden', border: `1px solid ${colors.line}` }}>
          <Box component="img" src={value} alt={label} sx={{ display: 'block', width: '100%', maxHeight: 220, objectFit: 'cover' }} />
          <Button
            size="small"
            variant="contained"
            onClick={() => ref.current?.click()}
            sx={{ position: 'absolute', right: 8, bottom: 8, bgcolor: 'rgba(255,255,255,0.9)', color: 'text.primary', '&:hover': { bgcolor: '#fff' } }}
          >
            {t('Retake')}
          </Button>
        </Box>
      ) : (
        <Button
          fullWidth
          variant="outlined"
          startIcon={<PhotoCameraOutlined />}
          onClick={() => ref.current?.click()}
          sx={{ minHeight: 88, borderStyle: 'dashed', borderWidth: 1.5, color: 'primary.main', bgcolor: 'background.paper' }}
        >
          {label}
        </Button>
      )}
      {error && (
        <Typography variant="caption" sx={{ color: 'error.main', mt: 0.5, display: 'block' }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}
