import { Viewport } from './canvas/Viewport';
import { ComboPanel } from './ui/ComboPanel';
import { DialogHost } from './ui/DialogHost';
import { Inspector } from './ui/Inspector';
import { StatusBar } from './ui/StatusBar';
import { Toolbar } from './ui/Toolbar';

/** Layout regions: toolbar (top), viewport (centre), Inspector (right), status bar (bottom). */
export function App() {
  return (
    <div className="app">
      <Toolbar />
      <main className="viewport-area">
        <Viewport />
        <ComboPanel />
      </main>
      <Inspector />
      <StatusBar />
      <DialogHost />
    </div>
  );
}
