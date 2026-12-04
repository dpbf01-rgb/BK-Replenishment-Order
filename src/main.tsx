import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

document.getElementById('vite-source-fallback')?.remove();
createRoot(document.getElementById('root')!).render(<App />);
