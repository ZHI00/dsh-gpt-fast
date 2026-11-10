import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function createModelSettings(dir, defaults) {
  const path = join(dir, 'dsh-gpt-fast-models.json');
  let settings;
  try {
    settings = JSON.parse(readFileSync(path, 'utf8'));
    if (!validSettings(settings)) throw new Error('Invalid saved Fast model settings');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    settings = { models: [...defaults], keywords: [] };
  }
  return {
    get: () => settings,
    save(next) {
      if (!validSettings(next)) throw new TypeError('Invalid Fast model settings');
      const temporary = `${path}.${process.pid}.tmp`;
      writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 });
      renameSync(temporary, path);
      settings = next;
    }
  };
}

export function validSettings(value) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === 2 && ['models', 'keywords'].every((key) =>
      Array.isArray(value[key]) && value[key].every((item) => typeof item === 'string' && item.trim() === item && item.length > 0));
}
