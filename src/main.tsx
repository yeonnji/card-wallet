/// <reference types="vite/client" />
import { createRoot } from 'react-dom/client';
import App from './App';
import './style.css';

createRoot(document.getElementById('root')!).render(<App />);

// 홈 화면 설치·오프라인 실행용. 개발 서버에서는 캐시가 방해되므로 배포본에서만 켠다
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
