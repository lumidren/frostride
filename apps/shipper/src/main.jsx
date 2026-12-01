import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { FrostrideProvider, registerServiceWorker } from '@frostride/ui';
import { api, startDispatcher } from '@frostride/data';
import { App } from './App.jsx';

api.handleResetLink();
startDispatcher();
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
