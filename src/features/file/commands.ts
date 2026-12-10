// New, Open and Save (PLAN T17, §3.8). Loading a project replaces the whole project state and
// clears the history (R6.2), which only the store and history modules can do, so this file (a
// commands.ts, exempt from rule B) calls them directly.
import type { CommandContext } from '../../core/command';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import type { ProjectState } from '../../core/state';
import { emptyModel } from '../../core/state';
import { getState, replaceState } from '../../core/store';
import { fromProjectJson, toProjectJson } from '../../model/project';
import { settingsFromPrefs } from '../../prefs/project';
import { installDirtyGuard, isDirty, markClean } from './dirty';

export const SAVE_FILE_NAME = 'project.solid.json';
const OPEN_ACCEPT = '.json,application/json';

installDirtyGuard();

/** New and Open: the project is replaced, the history and the selection are cleared. */
function loadProject(project: ProjectState): void {
  history.clear();
  replaceState({ ...getState(), project, selection: [], mode: { kind: 'idle' } });
  markClean(getState().project);
}

/** Loads project-file text. On a problem the project is untouched and the status bar says why. */
function openText(ctx: CommandContext, text: string, discard: boolean): void {
  const result = fromProjectJson(text);
  if ('error' in result) {
    ctx.ui.notify(`Could not open the file: ${result.error}`);
    return;
  }
  // A good file over unsaved changes: ask now (after the choice and the read, before the load).
  // Cancel changes nothing and says nothing, as New does (R6.2, D41).
  if (!discard && isDirty() && !confirmDiscard()) return;
  loadProject(result);
  ctx.ui.notify('Opened project');
}

function confirmDiscard(): boolean {
  return typeof window.confirm === 'function'
    ? window.confirm('Discard the changes to the current project?')
    : true;
}

async function pickAndOpen(ctx: CommandContext): Promise<void> {
  // The picker comes first and synchronously, so the browser still sees the user's key press.
  const file = await ctx.ui.pickFile(OPEN_ACCEPT);
  if (!file) return;
  let text: string;
  try {
    text = await file.text();
  } catch {
    ctx.ui.notify('Could not open the file: it could not be read');
    return;
  }
  // Back through the registry, so the load passes the mode guard (D23) and gets its own run event.
  registry.run('file.open', { text }, 'dialog');
}

registry.register<{ discard?: boolean }>({
  id: 'file.new',
  name: 'New project',
  description: 'Start an empty project, after asking if the current one has unsaved changes.',
  category: 'File',
  defaultKeys: ['Alt+N'],
  parseArgs: (raw) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new Error('file.new takes { discard?: boolean }');
    }
    const { discard } = raw as { discard?: unknown };
    if (discard !== undefined && typeof discard !== 'boolean') {
      throw new Error('discard must be true or false');
    }
    return discard === undefined ? {} : { discard };
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    if (!args?.discard && isDirty() && !confirmDiscard()) return;
    loadProject({ model: emptyModel(), settings: settingsFromPrefs(ctx.state.prefs) });
    ctx.ui.notify('New project');
  },
  toolbar: { group: 'file', order: 10 },
});

registry.register<{ text: string; discard?: boolean }>({
  id: 'file.open',
  name: 'Open project',
  description: 'Open a project file. Without arguments it opens the file chooser.',
  category: 'File',
  defaultKeys: ['Ctrl+O'],
  parseArgs: (raw) => {
    const { text, discard } = (raw ?? {}) as { text?: unknown; discard?: unknown };
    if (typeof text !== 'string')
      throw new Error('file.open takes { text: string; discard?: boolean }');
    if (discard !== undefined && typeof discard !== 'boolean') {
      throw new Error('discard must be true or false');
    }
    return discard === undefined ? { text } : { text, discard };
  },
  isEnabled: () => true,
  run: (ctx, args) => {
    if (args) return openText(ctx, args.text, args.discard === true);
    return pickAndOpen(ctx);
  },
  toolbar: { group: 'file', order: 20 },
});

registry.register({
  id: 'file.save',
  name: 'Save project',
  description: `Save the project: download it as ${SAVE_FILE_NAME}.`,
  category: 'File',
  defaultKeys: ['Ctrl+S'],
  isEnabled: () => true,
  run: (ctx) => {
    const project = ctx.state.project;
    ctx.ui.download(SAVE_FILE_NAME, toProjectJson(project), 'application/json');
    markClean(project);
    ctx.ui.notify(`Saved ${SAVE_FILE_NAME}`);
  },
  toolbar: { group: 'file', order: 30 },
});
