import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import './styles/hero.css';
import './styles/mcss.css';
import './styles/portal.css';
import './styles/ui.css';
import { installBookCursor } from './lib/bookCursor';

installBookCursor();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
