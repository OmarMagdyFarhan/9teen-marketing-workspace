import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import './styles/extras.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('The root element is missing.');

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
