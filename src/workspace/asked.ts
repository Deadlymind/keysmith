import { MODES, SECRET_KINDS, type Mode, type SecretKind, type Settings } from "@/engine/settings";

/**
 * `/generator/?make=ssh` opens the generator at one kind of key: a mode, a kind of secret, or
 * "dice". Everything else stays as it was left.
 */
export function asked(stored: Settings, wish: string | null): Settings {
  if (!wish) return stored;
  if (wish === "dice") return { ...stored, mode: "passphrase", dice: true };
  if (MODES.includes(wish as Mode)) return { ...stored, mode: wish as Mode, dice: wish === "passphrase" ? false : stored.dice };
  if (SECRET_KINDS.includes(wish as SecretKind)) return { ...stored, mode: "secret", secret: { ...stored.secret, kind: wish as SecretKind } };
  return stored;
}
