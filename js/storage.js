// localStorage can be full or blocked. The game works without it.
export function load(key) {
  try {
    return localStorage.getItem(`campo-minado:${key}`);
  } catch {
    return null;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(`campo-minado:${key}`, value);
  } catch {
    // Nothing to do: only the record or the preference is lost.
  }
}
