import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { FrostrideProvider, registerServiceWorker } from '@frostride/ui';
import { initLang } from '@frostride/data';
import './ar.js';
import { App } from './App.jsx';

// Arabic unless this phone chose English (the switch on the sign-in and account screens).
initLang('shipper', 'ar');
registerServiceWorker();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <FrostrideProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </FrostrideProvider>
  </StrictMode>,
);
