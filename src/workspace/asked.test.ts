import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../engine/settings";
import { asked } from "./asked";

describe("asked", () => {
  it("opens the generator at a mode or a kind of secret", () => {
    expect(asked(DEFAULT_SETTINGS, "pin").mode).toBe("pin");
    const ssh = asked(DEFAULT_SETTINGS, "ssh");
    expect([ssh.mode, ssh.secret.kind]).toEqual(["secret", "ssh"]);
    expect(asked(DEFAULT_SETTINGS, "dice")).toMatchObject({ mode: "passphrase", dice: true });
  });

  it("puts the dice away when words from the browser are asked for", () => {
    expect(asked({ ...DEFAULT_SETTINGS, dice: true }, "passphrase").dice).toBe(false);
  });

  it("leaves the settings alone without a wish it knows", () => {
    expect(asked(DEFAULT_SETTINGS, null)).toBe(DEFAULT_SETTINGS);
    expect(asked(DEFAULT_SETTINGS, "__proto__")).toBe(DEFAULT_SETTINGS);
  });
});
