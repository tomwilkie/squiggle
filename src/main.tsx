import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './view/App';
import { loadWebFonts } from './view/fonts';
import './styles/global.css';

const container = document.getElementById('root');
if (!container) throw new Error('missing #root');

loadWebFonts();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
