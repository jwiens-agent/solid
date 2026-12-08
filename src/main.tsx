import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { registerAll } from './core/registerAll';
import { createInitialState } from './core/state';
import { initStore } from './core/store';
import { installTestHook } from './testing/hook';
import './index.css';

registerAll();
initStore(createInitialState());
installTestHook();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
