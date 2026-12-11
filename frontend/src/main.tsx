import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import DemoApp from './demo/DemoApp';
import { API_MODE } from './services/api';
import './styles/globals.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{API_MODE ? <App /> : <DemoApp />}</React.StrictMode>,
);
