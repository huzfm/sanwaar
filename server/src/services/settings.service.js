import { SETTINGS, SYSTEM_SETTING_KEYS } from '#src/config/settings.js';
import { settingModel } from '#src/models/setting.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { auditService, AUDIT } from './audit.service.js';

const TTL_MS = 30_000;
/** @type {Map<string, { value: any, at: number }>} */
const cache = new Map();

export const settingsService = {
  /** Typed setting (stored value merged over defaults). Cached briefly per process. */
  async get(/** @type {keyof typeof SETTINGS} */ key) {
    const def = SETTINGS[key];
    if (!def) throw new Error(`Unknown setting ${key}`);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
    const row = await settingModel.findByKey(key);
    const merged = {
      ...def.default,
      ...(row?.value && typeof row.value === 'object' ? row.value : {}),
    };
    const parsed = def.schema.safeParse(merged);
    const value = parsed.success ? parsed.data : def.default;
    cache.set(key, { value, at: Date.now() });
    return value;
  },

  async getAll() {
    const out = {};
    for (const key of Object.keys(SETTINGS)) out[key] = await this.get(key);
    return out;
  },

  /**
   * @param {string} key @param {unknown} value @param {{ actorId: string, actorRole: string }} actor
   */
  async update(key, value, actor, ctx) {
    const def = SETTINGS[key];
    if (!def) throw ApiError.notFound('Unknown setting');
    if (SYSTEM_SETTING_KEYS.has(key) && actor.actorRole !== 'SUPER_ADMIN') {
      throw ApiError.forbidden('Only a super admin can change this setting');
    }
    const parsed = def.schema.safeParse(value);
    if (!parsed.success) {
      throw ApiError.validation(
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }
    const before = await this.get(key);
    await settingModel.upsert(key, parsed.data, actor.actorId);
    cache.delete(key);
    await auditService.record({
      ...ctx,
      action: AUDIT.SETTINGS_CHANGED,
      entityType: 'setting',
      entityId: key,
      metadata: { before, after: parsed.data },
    });
    return parsed.data;
  },

  clearCache: () => cache.clear(),
};
