import React, { Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/opsz.css';
import '@fontsource-variable/inter/opsz-italic.css';
import App from './App.jsx';
import './styles.css';

// #how shows how the app is put together; it loads only when opened.
const HowItWorks = lazy(() => import('./how/HowItWorks.jsx'));

function Root() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return hash === '#how' ? <Suspense fallback={null}><HowItWorks /></Suspense> : <App />;
}

createRoot(document.getElementById('root')).render(<Root />);
