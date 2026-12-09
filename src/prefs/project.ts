import {
  createInitialState,
  type AppState,
  type ProjectSettings,
  type UserPrefs,
} from '../core/state';

/** The settings of a new project: units, grid size and snap from the preferences (R6.3, D24). */
export function settingsFromPrefs(prefs: UserPrefs): ProjectSettings {
  return { units: prefs.units, gridSize: prefs.gridSize, snap: prefs.snap };
}

/** The app's first state: built-in state with these preferences and a project that follows them. */
export function initialStateFromPrefs(prefs: UserPrefs): AppState {
  const base = createInitialState();
  return {
    ...base,
    prefs: {
      ...prefs,
      gestures: Object.fromEntries(Object.entries(prefs.gestures).map(([k, v]) => [k, [...v]])),
    },
    project: { ...base.project, settings: settingsFromPrefs(prefs) },
  };
}
