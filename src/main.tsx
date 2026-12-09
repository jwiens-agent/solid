import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createNullUiPort, installUiPort } from './core/context';
import { registerAll } from './core/registerAll';
import { getState, initStore, subscribe } from './core/store';
import { initialStateFromPrefs } from './prefs/project';
import { loadPrefs, reportProblems, startPrefsSaver } from './prefs/storage';
import { installTestHook } from './testing/hook';
import './index.css';

declare global {
  interface Window {
    /** Messages sent through ui.notify so far, until the status bar (T8) shows them. */
    __solidNotices?: string[];
  }
}

registerAll();

// Notices go to a list that tests can read. T8 installs the real port with the status bar.
const notices: string[] = [];
window.__solidNotices = notices;
const notify = (message: string) => {
  notices.push(message);
};
installUiPort({ ...createNullUiPort(), notify });

// Start from the stored preferences (R6.3, D24): the new project takes its settings from them.
const { prefs, problems } = loadPrefs();
initStore(initialStateFromPrefs(prefs));
reportProblems(problems, notify);
startPrefsSaver({ getPrefs: () => getState().prefs, subscribe, notify });
installTestHook();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
