import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA service worker for offline audio sample caching and mobile installation
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
