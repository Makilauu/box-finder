// The browser's storage, made safe: it can be full, blocked or hold anything.
type Area = 'local' | 'session';

const area = (name: Area): Storage | null => {
  try {
    return name === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
};

/** The value saved under this key, or null when there is none or when it cannot be read. */
export const load = (key: string, from: Area = 'local'): unknown => {
  try {
    const text = area(from)?.getItem(key);
    return text === null || text === undefined ? null : JSON.parse(text);
  } catch {
    return null;
  }
};

export const loadText = (key: string, from: Area = 'local'): string | null => {
  try {
    return area(from)?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

/** false when the browser refused: say it to the user, never pretend that it is saved. */
export const save = (key: string, value: unknown, to: Area = 'local'): boolean =>
  saveText(key, JSON.stringify(value), to);

export const saveText = (key: string, value: string, to: Area = 'local'): boolean => {
  const storage = area(to);
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

/** Calls back when another tab changes this key. Returns the way to stop. */
export const onOtherTab = (key: string, callback: () => void): (() => void) => {
  const listener = (event: StorageEvent) => {
    if (event.key === key || event.key === null) callback();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
};
