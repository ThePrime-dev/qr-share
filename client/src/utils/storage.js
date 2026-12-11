// Small helpers around sessionStorage (it lasts as long as the browser tab).
// try/catch because some browsers can throw errors, for example in private mode.
const PREFIX = "qrshare:";

export function saveItem(name, value) {
  try {
    sessionStorage.setItem(PREFIX + name, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function loadItem(name) {
  try {
    const raw = sessionStorage.getItem(PREFIX + name);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function removeItem(name) {
  try {
    sessionStorage.removeItem(PREFIX + name);
  } catch {
    /* ignore */
  }
}