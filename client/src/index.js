import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import reportWebVitals from './reportWebVitals';
import 'bootstrap/dist/css/bootstrap.min.css';

const root = ReactDOM.createRoot(document.getElementById('root'), {
  // Catch React 19 internal layout errors from cross-origin scripts (YouTube/WASM)
  onUncaughtError(error, errorInfo) {
    if (error?.message === 'Script error.') return;
    console.error(error, errorInfo);
  },
  onCaughtError(error, errorInfo) {
    if (error?.message === 'Script error.') return;
    console.error(error, errorInfo);
  },
});

// Render without StrictMode to prevent iframe destruction during initial load
root.render(<App />);

reportWebVitals();