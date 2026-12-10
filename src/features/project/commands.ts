// Project settings: north angle and site (PLAN §3.14, R6.4, D31, D32).
import { registry } from '../../core/registry';
import { getState } from '../../core/store';
import { setSiteSettings } from '../../model/ops';
import { validateNorthAngle, validateSite } from '../../model/site';
import type { Site } from '../../model/types';

export interface ApplySettingsArgs {
  northAngle?: number;
  /** Fields to change; fields left out keep their value, `null` clears one. */
  site?: Partial<Site>;
}

const SITE_KEYS = ['name', 'latitude', 'longitude', 'timeZone', 'elevation'] as const;

function parseApplySettings(raw: unknown): ApplySettingsArgs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('project.applySettings needs { northAngle?, site? }');
  }
  const o = raw as Record<string, unknown>;
  for (const key of Object.keys(o)) {
    if (key !== 'northAngle' && key !== 'site') {
      throw new Error(`project.applySettings: unknown field "${key}"`);
    }
  }
  const out: ApplySettingsArgs = {};
  if (Object.hasOwn(o, 'northAngle') && o.northAngle !== undefined) {
    const r = validateNorthAngle(o.northAngle);
    if (!r.ok) throw new Error(`northAngle: ${r.error}`);
    out.northAngle = r.value;
  }
  if (Object.hasOwn(o, 'site') && o.site !== undefined) {
    const patch = o.site;
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new Error('site must be an object');
    }
    for (const key of Object.keys(patch)) {
      if (!(SITE_KEYS as readonly string[]).includes(key)) {
        throw new Error(`site: unknown field "${key}"`);
      }
    }
    // Validate the whole result, so a bad value is named with its range.
    const merged = { ...getState().project.model.site, ...(patch as object) };
    const r = validateSite(merged);
    if (!r.ok) throw new Error(`site: ${r.errors.join('; ')}`);
    out.site = { ...(patch as Partial<Site>) };
  }
  return out;
}

registry.register({
  id: 'project.openSettings',
  name: 'Project settings',
  description: 'Open the Project settings dialog (north angle and site).',
  category: 'Project',
  defaultKeys: ['p s'],
  isEnabled: () => true,
  run: (ctx) => {
    ctx.ui.openDialog('project');
  },
  toolbar: { group: 'project', order: 10 },
});

registry.register<ApplySettingsArgs>({
  id: 'project.applySettings',
  name: 'Apply project settings',
  description:
    'Set the north angle (degrees, clockwise from true north to +y) and site (name, latitude, longitude, timeZone, elevation in metres) as one undo step. Without arguments, opens the Project settings dialog.',
  category: 'Project',
  parseArgs: parseApplySettings,
  isEnabled: () => true,
  run: (ctx, args) => {
    if (args === undefined) {
      ctx.ui.openDialog('project');
      return;
    }
    ctx.transact('Project settings', (m) => setSiteSettings(m, args));
  },
});
