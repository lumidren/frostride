import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { FrostrideProvider } from '@frostride/ui';
import { api } from '@frostride/data';
import { App } from './App.jsx';

api.handleResetLink();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <FrostrideProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </FrostrideProvider>
  </StrictMode>,
);
