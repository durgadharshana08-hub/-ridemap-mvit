import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/600.css';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import App from './App.jsx';
import { LiveProvider } from './lib/live.jsx';
import { AppProvider } from './context/AppContext.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LiveProvider>
        <AppProvider>
          <App />
        </AppProvider>
      </LiveProvider>
    </BrowserRouter>
  </React.StrictMode>
);
