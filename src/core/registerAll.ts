// Loads every src/features/<area>/commands.ts. Each file registers its commands on import,
// so no shared list file is edited by many tasks (PLAN §3.1).
const modules = import.meta.glob('../features/*/commands.ts', { eager: true });

/** Returns the number of command modules loaded. */
export function registerAll(): number {
  return Object.keys(modules).length;
}
