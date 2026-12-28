import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// ?preview=animations plays each 3D animation on its own, without a case.
const AnimationPreview = lazy(() => import('./components/patient/animation/AnimationPreview'));
const preview = new URLSearchParams(window.location.search).get('preview') === 'animations';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {preview ? <Suspense fallback={null}><AnimationPreview /></Suspense> : <App />}
  </StrictMode>
);
