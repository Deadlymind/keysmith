/** The one place on the device where Keysmith keeps something: the settings, never a secret. */
export const STORAGE_KEY = "keysmith:settings:v1";

export function clearSettings(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
