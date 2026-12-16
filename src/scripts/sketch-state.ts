type ControlValue = number | boolean | string;

let storageKey: string;
let durable: boolean;
let ready = false;
let stored: string | null;
let saved: Record<string, unknown>;
const registered = new Set<string>();
const overrides = new Map<string, ControlValue>();

function storage() {
  return durable ? localStorage : sessionStorage;
}

function keyFor(slug: string) {
  return `sketchbook:controls:v1:${slug}`;
}

export function renameSketchState(slug: string, next: string) {
  if (slug === next) return;
  const from = keyFor(slug);
  const to = keyFor(next);
  if (storageKey === from) storageKey = to;
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      const store = globalThis[name];
      const value = store.getItem(from);
      if (value === null) store.removeItem(to);
      else store.setItem(to, value);
      store.removeItem(from);
    } catch {
      // Keep the old copy if the destination cannot be written.
    }
  }
}

export function clearSketchState(slug: string) {
  const key = keyFor(slug);
  if (key === storageKey) {
    ready = false;
    overrides.clear();
  }
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      globalThis[name].removeItem(key);
    } catch {
      // Storage may be blocked independently in either scope.
    }
  }
}

export function beginSketchState(slug: string, development: boolean) {
  storageKey = keyFor(slug);
  durable = development;
  ready = false;
  registered.clear();
  overrides.clear();
  stored = null;
  saved = {};

  try {
    stored = storage().getItem(storageKey);
    const data = stored && JSON.parse(stored);
    if (data && typeof data === "object" && !Array.isArray(data)) {
      saved = data;
    }
  } catch {
    // Invalid JSON or blocked storage. Start with the sketch defaults.
  }
}

function persist(value: string | null) {
  if (stored === value) return;

  try {
    if (value === null) {
      storage().removeItem(storageKey);
    } else {
      storage().setItem(storageKey, value);
    }
    stored = value;
  } catch {
    // Controls still work in memory when storage is unavailable.
  }
}

function saveOverrides() {
  persist(
    overrides.size ? JSON.stringify(Object.fromEntries(overrides)) : null,
  );
}

export function registerControl(key: string) {
  if (registered.has(key)) {
    if (durable) {
      console.warn(
        `Duplicate control "${key}". Use a unique id to persist it.`,
      );
    }
    return;
  }

  registered.add(key);
  return {
    saved: saved[key],
    update(value: ControlValue | undefined) {
      if (overrides.get(key) === value) return;
      if (value === undefined) {
        overrides.delete(key);
      } else {
        overrides.set(key, value);
      }
      if (ready && durable) saveOverrides();
    },
  };
}

// Commit only after setup succeeds, including setters and obsolete key removal.
export function finishSketchState() {
  ready = true;
  saved = {};
  if (durable) saveOverrides();
  else persist(null);
  return registered.size > 0;
}

export function restartSketch() {
  saveOverrides();
  location.reload();
}

export function resetParameters() {
  overrides.clear();
  persist(null);
  location.reload();
}
