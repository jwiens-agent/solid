import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createAppUiPort } from './core/appUiPort';
import { installUiPort } from './core/context';
import { registerAll } from './core/registerAll';
import { getState, initStore, subscribe } from './core/store';
import { pointerTracker } from './canvas/pointer';
import { bindings } from './keyboard/bindings';
import { startDispatcher } from './keyboard/dispatcher';
import { setFeedback } from './keyboard/feedback';
import { initialStateFromPrefs } from './prefs/project';
import { loadPrefs, reportProblems, startPrefsSaver } from './prefs/storage';
import { installTestHook } from './testing/hook';
import './index.css';

declare global {
  interface Window {
    /** Messages sent through ui.notify so far (the status bar shows the latest). */
    __solidNotices?: string[];
  }
}

registerAll();

// Notices go to the status bar and to a list that tests can read.
const notices: string[] = [];
window.__solidNotices = notices;
const notify = (message: string) => {
  notices.push(message);
  setFeedback({ message });
};
// The cursor's snapped ground point comes from the viewport (paste at cursor reads it).
installUiPort({
  ...createAppUiPort({ notify }),
  pointerGroundPoint: () => pointerTracker.current(),
});

// Start from the stored preferences (R6.3, D24): the new project takes its settings from them.
const { prefs, problems } = loadPrefs();
initStore(initialStateFromPrefs(prefs));
reportProblems(problems, notify);
startPrefsSaver({ getPrefs: () => getState().prefs, subscribe, notify });
const keymapProblem = bindings.loadProblem();
if (keymapProblem) {
  notify(`Saved shortcuts were not loaded: ${keymapProblem.message ?? 'unreadable'}`);
}
for (const message of bindings.loadNotices()) notify(message);
startDispatcher();
installTestHook();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
