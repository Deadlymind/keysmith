import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from "@/engine/settings";
import { fromClassic } from "@/kit/classic";
import { habitsOf } from "./habits";

/** The one place where this design writes something down: the settings, never a secret. */
const OWN = "keysmith:bench:v1";
/** Where the classic design writes them, and this one too while it was the only one. It is read here and left as it is. */
const CLASSIC = "keysmith:settings:v1";

function read(place: string): Settings | null {
  try {
    const text = window.localStorage.getItem(place);
    return text ? sanitizeSettings(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

const withoutSite = (password: Settings["password"]) => ({ ...password, site: null });
/** What both designs can set. */
const shared = (settings: Settings) => {
  const { mode, password, passphrase, pin, pronounceable } = settings;
  return { mode, password: withoutSite(password), passphrase, pin, pronounceable, ...habitsOf(settings) };
};
/** Told apart by what both can set, so that the same settings in another order are not news. */
const fromThere = (classic: Settings | null) => fromClassic("settings", classic ? [classic] : [], (settings) => JSON.stringify(shared(settings)));

/** The settings of the last visit, in whichever design they were changed last. */
export function loadSettings(): Settings {
  const own = read(OWN);
  const classic = read(CLASSIC);
  if (!own) return classic ?? DEFAULT_SETTINGS;
  const [changed] = fromThere(classic).news;
  if (!changed) return own;
  const { password, ...others } = shared(changed);
  // The rules of a website belong to the choices they were made for.
  const same = JSON.stringify(password) === JSON.stringify(withoutSite(own.password));
  return { ...own, ...others, password: { ...password, site: same ? own.password.site : null } };
}

/** Whether the choice was kept. Storage can be full or blocked (private mode). The app works without it. */
export function saveSettings(settings: Settings): boolean {
  try {
    // Checked on the way in as well: what is no symbol must not be written down, it may be a password in the wrong field.
    window.localStorage.setItem(OWN, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    return false;
  }
  fromThere(read(CLASSIC)).taken();
  return true;
}

export function settingsAreSaved(): boolean {
  try {
    return [OWN, CLASSIC].some((place) => window.localStorage.getItem(place) !== null);
  } catch {
    return false;
  }
}

/** Forgets the settings of both designs, because the button for it says so. */
export function forgetSettings(): void {
  try {
    for (const place of [OWN, CLASSIC]) window.localStorage.removeItem(place);
  } catch {
    // Nothing to forget.
  }
}
