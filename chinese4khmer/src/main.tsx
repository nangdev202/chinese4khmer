import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initTelegram } from './lib/telegram';
import { applyTextSize, loadTextSize } from './lib/textSize';
import './styles.css';

initTelegram();
applyTextSize(loadTextSize());
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
