import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { isNativeApp } from './lib/apiConfig';
import './index.css';

if (typeof document !== 'undefined' && isNativeApp()) {
  document.documentElement.setAttribute('data-native', 'true');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
