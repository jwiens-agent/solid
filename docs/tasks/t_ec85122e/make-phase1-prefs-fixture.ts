import { serializePrefs, parsePrefs } from './src/prefs/schema';
const prefs = { units: 'SI' as const, gridSize: 0.5, snap: false, gestures: { orbit: ['Alt+Right'] } };
const text = serializePrefs(prefs as never);
console.log(text);
console.log(JSON.stringify(parsePrefs(text)));
