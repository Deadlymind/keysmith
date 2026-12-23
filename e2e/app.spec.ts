// The main journeys through Keysmith: cutting a key, changing it, taking it along, and what is
// kept afterwards. The secrets are random, so the tests compare what is on screen with what comes out.
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import AxeBuilder from "@axe-core/playwright";
import { type Download, expect, type Locator, type Page, test } from "@playwright/test";
import { overflow, settle, shoot, sizes, watch } from "./site";
import { traces } from "./traces";

// What cannot be pressed is reported with the reason, not after a minute without one.
test.use({ actionTimeout: 15_000 });

const secretOf = async (page: Page) => (await page.getByTestId("secret").locator(".secret").textContent()) ?? "";
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const stored = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
const stop = (page: Page) => page.getByRole("slider");
const dock = (page: Page) => page.locator(".dock");
/** A kind of key on the rail. The radio itself is invisible, its label is not. */
const take = (page: Page, name: string) => page.locator(".hook").filter({ hasText: new RegExp(`^${name}$`) }).click();
const contents = async (download: Download) => readFileSync(await download.path(), "utf8");

/** Top and bottom edge of an element in the window. */
const edges = async (part: Locator) => {
  const box = await part.boundingBox();
  if (!box) throw new Error("not on the page");
  return { top: box.y, bottom: box.y + box.height };
};
const scrollPage = (page: Page, top: number) => page.evaluate((place) => window.scrollTo({ top: place, behavior: "instant" }), top);

/** Words that are cut off, or that run out of the button they stand in. */
const cutWords = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
      if (element.closest("[data-user-content], [aria-hidden=true], svg, textarea, select, code, pre, .aloud")) continue;
      const text = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim());
      if (!text || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true } as CheckVisibilityOptions)) continue;
      const { width, height } = element.getBoundingClientRect();
      if (width <= 2 || height <= 2) continue;
      const words = element.innerText.trim().slice(0, 40);
      if (/hidden|clip/.test(getComputedStyle(element).overflowX) && element.scrollWidth > element.clientWidth + 1) found.push(`cut off: ${words}`);
      const frame = element.closest<HTMLElement>("button, a, summary, label");
      if (!frame || getComputedStyle(frame).display === "inline") continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const [inner, outer] = [range.getBoundingClientRect(), frame.getBoundingClientRect()];
      if (inner.right > outer.right + 1 || inner.left < outer.left - 1) found.push(`runs out of its frame: ${words}`);
    }
    const pen = document.createElement("canvas").getContext("2d");
    for (const field of document.querySelectorAll<HTMLInputElement>("input:placeholder-shown")) {
      if (!pen || field.placeholder === "" || !field.checkVisibility()) continue;
      const [example, own] = [getComputedStyle(field, "::placeholder"), getComputedStyle(field)];
      pen.font = `${example.fontWeight} ${example.fontSize} ${example.fontFamily}`;
      const room = field.clientWidth - Number.parseFloat(own.paddingLeft) - Number.parseFloat(own.paddingRight);
      if (pen.measureText(field.placeholder).width > room + 1) found.push(`cut off in its field: ${field.placeholder}`);
    }
    return found;
  });

/** What lies over something that can be pressed, all the way down the page. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const found = new Set<string>();
    const named = (part: Element) => `${part.tagName.toLowerCase()}.${part.className} "${(part.getAttribute("aria-label") ?? part.textContent ?? "").trim().slice(0, 30)}"`;
    const parts = [...document.querySelectorAll<HTMLElement>("a, button, label, input, select, textarea, summary, [role=slider]")].filter((part) => part.checkVisibility({ opacityProperty: true, visibilityProperty: true } as CheckVisibilityOptions));
    for (let place = 0; place < document.documentElement.scrollHeight; place += innerHeight / 2) {
      scrollTo({ top: place, behavior: "instant" });
      for (const part of parts) {
        const { left, top, width, height } = part.getBoundingClientRect();
        if (width <= 4 || height <= 4) continue;
        for (const [across, down] of [[0.5, 0.5], [0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]]) {
          // Nothing is found outside the window, and the page may run under the bar at its foot.
          const over = document.elementFromPoint(left + width * across, top + height * down);
          if (!over || part.contains(over) || over.contains(part) || (over.closest(".dock") && !part.closest(".dock"))) continue;
          found.add(`${named(over)} lies over ${named(part)}`);
        }
      }
    }
    scrollTo({ top: 0, behavior: "instant" });
    return [...found];
  });

/** Closes the messages and goes back up, for a picture of the bench itself. */
async function clear(page: Page) {
  await page.evaluate(() => {
    for (const button of document.querySelectorAll<HTMLElement>(".k-toast button")) button.click();
    scrollTo({ top: 0, behavior: "instant" });
  });
  await expect(page.locator(".k-toast")).toHaveCount(0);
  await settle(page, 400);
}

async function open(page: Page, address = "/generator/") {
  await page.goto(address);
  await settle(page);
  await expect(page.locator(".stage").first()).toBeVisible();
}
async function saving(page: Page, press: () => Promise<void>): Promise<Download> {
  const [download] = await Promise.all([page.waitForEvent("download"), press()]);
  return download;
}
const serious = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter(({ impact }) => impact === "serious" || impact === "critical").map((found) => `${found.id}: ${found.nodes[0]?.target.join(" ")} ${found.nodes[0]?.any[0]?.message ?? ""}`);
};

test("cuts a key, changes it, takes it back, saves it and keeps only the settings", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  const first = await secretOf(page);
  expect(first).toHaveLength(20);

  await stop(page).focus();
  for (let press = 0; press < 4; press += 1) await page.keyboard.press("ArrowRight");
  await expect(stop(page)).toHaveAttribute("aria-valuenow", "24");
  const longer = await secretOf(page);
  expect(longer).toHaveLength(24);

  await page.keyboard.press("ControlOrMeta+z");
  expect(await secretOf(page)).toBe(first);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  expect(await secretOf(page)).toBe(longer);

  await page.locator(".plate").filter({ hasText: "Symbols" }).click();
  await expect.poll(() => secretOf(page)).toMatch(/^[A-Za-z0-9]{24}$/);
  const plain = await secretOf(page);

  await dock(page).getByRole("button", { name: /^Copy/ }).click();
  await expect(page.locator(".k-toast")).toContainText("Copied to clipboard");
  expect(await clipboard(page)).toBe(plain);
  await expect(page.locator(".clipboard-bar")).toContainText(/Clears the clipboard in \d+ s, or later when you are back/);
  await settle(page, 400);
  await shoot(page, "generator-copied");

  const file = await saving(page, () => page.keyboard.press("ControlOrMeta+s"));
  expect(file.suggestedFilename()).toMatch(/^keysmith-\d{8}-\d{4}\.txt$/);
  expect(await contents(file)).toBe(`${plain}\n`);

  expect(await stored(page)).not.toContain(plain);
  await page.reload();
  await settle(page);
  await expect(stop(page)).toHaveAttribute("aria-valuenow", "24");
  await expect(page.locator(".plate").filter({ hasText: "Symbols" }).getByRole("checkbox")).not.toBeChecked();
  const next = await secretOf(page);
  expect(next).toMatch(/^[A-Za-z0-9]{24}$/);
  expect(next).not.toBe(plain);
  expect(problems).toEqual([]);
});

test("follows the rules of a website", async ({ page }) => {
  await open(page);
  const field = page.getByLabel("Paste the site’s password rules");
  await field.fill("8 to 16 characters, at least one digit, no spaces");
  await expect(stop(page)).toHaveAttribute("aria-valuemax", "16");
  await expect(stop(page)).toHaveAttribute("aria-valuemin", "8");
  await expect(page.getByTestId("understood")).toContainText("8 to 16");
  expect(await secretOf(page)).toMatch(/^(?=.*\d)\S{16}$/);
  await shoot(page, "generator-rules");

  // The end of the ruler is where the site draws the line.
  await stop(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(stop(page)).toHaveAttribute("aria-valuenow", "16");

  // The text of the rules is not kept, what follows from them is.
  await page.reload();
  await settle(page);
  await expect(stop(page)).toHaveAttribute("aria-valuemax", "16");
  expect(await stored(page)).not.toContain("no spaces");
  await page.getByRole("button", { name: "Drop these rules" }).click();
  await expect(stop(page)).toHaveAttribute("aria-valuemax", "128");
});

test("makes secrets that other programs accept", async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, "/generator/?make=env");
  await expect(page).toHaveURL(/\/generator\/$/);
  await expect(page.locator(".file pre")).toContainText("SESSION_SECRET=");
  await shoot(page, "generator-env");
  const env = await saving(page, () => dock(page).getByRole("button", { name: /^Save/ }).click());
  expect(env.suggestedFilename()).toBe("secrets.env");
  const lines = parseEnv(await contents(env));
  expect(Object.keys(lines).sort()).toEqual(["API_TOKEN", "DATABASE_PASSWORD", "SESSION_SECRET"]);
  expect(lines.SESSION_SECRET).toMatch(/^[0-9a-f]{64}$/);
  expect(await stored(page)).not.toContain(lines.SESSION_SECRET);

  await page.locator(".kinds label").filter({ hasText: "API token" }).click();
  await expect.poll(() => secretOf(page)).toMatch(/^acme_live_[0-9A-Za-z]{42}$/);
  await clear(page);
  await shoot(page, "generator-token");

  await page.locator(".kinds label").filter({ hasText: "SSH key pair" }).click();
  await expect(page.locator(".file pre").first()).toContainText("ssh-ed25519 ");
  await page.getByLabel("Comment").fill("teapot-server");
  await expect(page.locator(".file pre").first()).toContainText("teapot-server");
  await clear(page);
  await page.mouse.wheel(0, 260);
  await settle(page, 300);
  await shoot(page, "generator-ssh");
  const keyFile = await saving(page, () => dock(page).getByRole("button", { name: /^Save/ }).click());
  expect(keyFile.suggestedFilename()).toBe("id_ed25519");
  const shown = ((await page.locator(".file pre").first().textContent()) ?? "").trim();
  // OpenSSH itself has the last word: it works out the public half from the private one.
  const own = path.join(mkdtempSync(path.join(tmpdir(), "keysmith-")), "id_ed25519");
  await keyFile.saveAs(own);
  chmodSync(own, 0o600);
  expect(execFileSync("ssh-keygen", ["-y", "-f", own], { encoding: "utf8" }).trim()).toBe(shown);

  for (const [name, start] of [["WireGuard keys", ""], ["age key pair", "age1"]]) {
    await page.locator(".kinds label").filter({ hasText: name }).click();
    await expect(page.locator(".file pre").first()).toHaveText(new RegExp(`^${start}\\S+\\s*$`));
    await clear(page);
    await shoot(page, `generator-${name.split(" ")[0].toLowerCase()}`);
  }
  await page.getByRole("tab", { name: "Wi-Fi card" }).click();
  await expect(page.locator(".wifi-card")).toContainText("Files and key pairs do not work as a Wi-Fi password.");
});

for (const [name, pattern] of [
  ["Passphrase", /^[a-z-]+(-[a-z-]+){5,}$/],
  ["PIN", /^\d{6}$/],
  ["Pronounceable", /^[A-Z][a-z]{13}\d\d$/],
  ["Pattern", /^[A-Z][a-z]{2}-\d{3}-[^A-Za-z0-9\s]{2}-/],
] as const) {
  test(`shows a key of the kind ${name}`, async ({ page }) => {
    await open(page);
    await take(page, name);
    await expect.poll(() => secretOf(page)).toMatch(pattern);
    await settle(page, 400);
    await shoot(page, `generator-${name.toLowerCase()}`);
    expect(await serious(page), name).toEqual([]);
  });
}

test("explains a pattern that leaves nothing to chance", async ({ page }) => {
  await open(page);
  await take(page, "Pattern");
  await page.getByLabel("One sign for every place").fill("---");
  await expect(page.getByRole("alert").first()).toContainText("Nothing in this pattern is left to chance");
  await expect(dock(page).getByRole("button", { name: /^Copy/ })).toBeDisabled();
  await clear(page);
  await shoot(page, "generator-problem");
});

test("looks up words for real dice", async ({ page }) => {
  await open(page, "/generator/?make=dice");
  await page.getByLabel("Or type the numbers").fill("11111 66666");
  await expect(page.locator(".standing").first()).toContainText("abacus");
  expect(await secretOf(page)).toBe("abacus-zoom");
  await expect(dock(page).getByRole("button", { name: /^Copy/ })).toBeDisabled();
  await page.getByRole("button", { name: "3", exact: true }).click();
  await settle(page, 400);
  await shoot(page, "generator-dice");
  for (let roll = 0; roll < 19; roll += 1) await page.getByRole("button", { name: "3", exact: true }).click();
  await expect(dock(page).getByRole("button", { name: /^Copy/ })).toBeEnabled();
  expect((await secretOf(page)).split("-")).toHaveLength(6);
});

test("opens its drawers", async ({ page }) => {
  await open(page);
  const text = await secretOf(page);
  const drawers = page.locator(".drawers");
  await expect(drawers.locator(".spelled li")).toHaveCount(text.length);
  await drawers.scrollIntoViewIfNeeded();
  await expect(dock(page).locator(".dock-secret")).toContainText(text);
  await shoot(page, "drawer-read");

  await page.getByRole("tab", { name: "Read it out" }).press("ArrowRight");
  // Enter makes as many as the field shows, and that is never more than the drawer holds.
  await page.getByLabel("How many").fill("700");
  await page.getByLabel("How many").press("Enter");
  await expect(page.getByLabel("How many")).toHaveValue("500");
  await expect(page.getByTestId("bulk-count")).toContainText("500 generated");
  const table = await contents(await saving(page, () => page.getByRole("button", { name: "Save .csv" }).click()));
  expect(table.trim().split("\r\n")).toHaveLength(501);
  // Among 500 with "=", "+", "-" and "@" some begin with one of them, and a spreadsheet reads a formula.
  await expect(drawers).toContainText("A spreadsheet changes them when it opens the .csv file");
  // The list stays as it is when the settings change, and says so.
  const list = page.getByLabel("Generated list");
  const made = await list.inputValue();
  await expect(list).toHaveAttribute("autocomplete", "off");
  await expect(drawers).not.toContainText("You have changed the settings since");
  await page.locator(".plate").filter({ hasText: "Digits" }).click();
  await expect(drawers).toContainText("You have changed the settings since");
  await page.getByRole("tab", { name: "Session history" }).click();
  await page.getByRole("tab", { name: "Bulk generate" }).click();
  await expect(list).toHaveValue(made);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(drawers).not.toContainText("You have changed the settings since");
  // At the end of the page neither the message nor the footer lies under the dock.
  await scrollPage(page, 100_000);
  await settle(page, 400);
  const dockTop = (await edges(dock(page))).top;
  expect((await edges(page.locator(".k-toast").first())).bottom).toBeLessThanOrEqual(dockTop);
  expect((await edges(page.locator(".bottom-credit"))).bottom).toBeLessThanOrEqual(dockTop);
  await shoot(page, "drawer-bulk");

  await page.getByRole("tab", { name: "Wi-Fi card" }).click();
  await page.getByLabel("Name of the network").fill("Pretty Fly for a Wi-Fi");
  const code = page.getByRole("img", { name: "QR code for the Wi-Fi network" });
  await expect(code).toBeVisible();
  await shoot(page, "drawer-wifi");
  const picture = await contents(await saving(page, () => page.getByRole("button", { name: "Save SVG" }).click()));
  expect(picture).toContain("<svg");
  await expect(page.locator(".k-toast")).toContainText("Whoever sees it can join the network");
  await page.getByRole("tab", { name: "Read it out" }).click();
  await page.getByRole("tab", { name: "Wi-Fi card" }).click();
  await expect(page.getByLabel("Name of the network")).toHaveValue("Pretty Fly for a Wi-Fi");
  // The code is the password for everyone who holds a phone up to it.
  await dock(page).getByRole("button", { name: "Hide the password" }).click();
  await expect(code).toHaveCount(0);
  await drawers.getByRole("button", { name: "Show the password" }).click();
  await expect(code).toBeVisible();
});

test("keeps a list of what was made", async ({ page }) => {
  await open(page);
  const text = await secretOf(page);
  const copy = dock(page).getByRole("button", { name: /^Cop/ });
  // What was copied is on the list at once. What was taken off it does not come back.
  await copy.click();
  await page.getByRole("tab", { name: "Session history" }).click();
  const made = page.getByTestId("visit").getByRole("listitem");
  await expect(made).toHaveCount(1);
  await expect(made).toContainText(text);
  await page.getByRole("button", { name: "Remove from history" }).click();
  await take(page, "Passphrase");
  await expect(made).toHaveCount(0);
  for (const kind of ["PIN", "Pattern", "Password"]) {
    await copy.click();
    await expect(made.first()).toContainText(await secretOf(page));
    await take(page, kind);
  }
  await expect(made).toHaveCount(3);
  await page.locator(".drawers").scrollIntoViewIfNeeded();
  await settle(page, 300);
  await shoot(page, "drawer-visit");
  expect(await serious(page)).toEqual([]);
});

// The secret stands close to the rail and to the ruler. Nothing of it may lie over what can be pressed.
for (const [name, size] of Object.entries({ ...sizes, laptop: { width: 1280, height: 720 }, narrow: { width: 360, height: 740 } })) {
  test(`keeps everything within reach: ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    const found = new Set<string>();
    for (const [address, kinds] of [
      ["/", ["Passphrase", "PIN", "Password"]],
      ["/generator/", ["Passphrase", "PIN", "Pronounceable", "Pattern", "Secrets for code", "Password"]],
    ] as const) {
      await open(page, address);
      for (const kind of kinds) {
        await take(page, kind);
        await expect(page.locator(".hook:has(input:checked)")).toHaveText(kind);
        for (const length of kind === "Pattern" ? ["as it is"] : ["as it is", "Home", "End"]) {
          if (length !== "as it is") await stop(page).press(length);
          await settle(page, 50);
          for (const one of await covered(page)) found.add(`${address} ${kind}, ${length}: ${one}`);
        }
      }
    }
    expect([...found]).toEqual([]);
  });
}

test("keeps up with quick hands", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  const visible = () => page.locator('.drawing[data-size="wide"] .standing');
  for (let press = 0; press < 25; press += 1) await page.keyboard.press("r");
  await take(page, "Passphrase");
  for (let press = 0; press < 6; press += 1) await page.keyboard.press("r");
  const last = await secretOf(page);
  await settle(page, 1200);
  // Whatever was still moving when the next key came has found its place.
  expect(await visible().textContent()).toBe(last);
  expect(await visible().locator("[data-unit]").evaluateAll((all) => all.filter((one) => getComputedStyle(one).translate !== "none" || getComputedStyle(one).opacity !== "1").length)).toBe(0);
  for (let press = 0; press < 40; press += 1) await page.keyboard.press("ControlOrMeta+z");
  await expect(dock(page).getByRole("button", { name: "Undo" })).toBeDisabled();
  await settle(page, 900);
  const first = await secretOf(page);
  expect(first).toHaveLength(20);
  expect(await visible().textContent()).toBe(first);

  // One click marks all of it, for people who copy with their own keys.
  await visible().click();
  await page.keyboard.press("ControlOrMeta+c");
  expect(await clipboard(page)).toBe(first);

  // What is kept for the next visit went back as well.
  await page.reload();
  await settle(page);
  await expect(page.locator(".hook").filter({ hasText: /^Password$/ }).getByRole("radio")).toBeChecked();
  expect(problems).toEqual([]);
});

test("hides everything at once", async ({ page }) => {
  await open(page);
  const text = await secretOf(page);
  await page.keyboard.press("h");
  await expect(page.getByTestId("secret")).toContainText("Hidden, 20 characters");
  expect(await page.locator("main").innerText()).not.toContain(text);
  await shoot(page, "generator-hidden");
  await page.keyboard.press("h");
  expect(await secretOf(page)).toBe(text);

  // What was covered on the home page is still covered in the generator.
  await open(page, "/");
  await page.keyboard.press("h");
  await page.getByRole("link", { name: "Open in the generator" }).click();
  await expect(page).toHaveURL(/\/generator\//);
  await expect(page.getByTestId("secret")).toContainText("Hidden, 20 characters");
  const clearing = page.getByLabel("Clear clipboard after copying");
  await clearing.selectOption({ label: "Never" });
  await page.getByRole("button", { name: "Reset all" }).click();
  await expect(clearing).toHaveValue("30");
  expect(await secretOf(page)).toHaveLength(20);
});

test("gives the whole key to people who copy with their own keys", async ({ page }) => {
  await open(page);
  const copied = async (size: "wide" | "slim") => {
    await settle(page, 400);
    await page.locator(`.drawing[data-size="${size}"] .standing`).click();
    await page.keyboard.press("ControlOrMeta+c");
    return clipboard(page);
  };
  await take(page, "Passphrase");
  await page.getByLabel("Separator").selectOption({ label: "Space" });
  await expect.poll(() => secretOf(page)).toMatch(/^[a-z-]+( [a-z-]+){5}$/);
  expect(await copied("wide")).toBe(await secretOf(page));
  // On a phone the words hang below each other, and a password has two sides.
  await page.setViewportSize(sizes.phone);
  expect(await copied("slim")).toBe(await secretOf(page));
  await take(page, "Password");
  expect(await copied("slim")).toBe(await secretOf(page));
});

test("clears the clipboard after a copy by hand too, but not what came after it", async ({ page }) => {
  await open(page);
  await page.getByLabel("Clear clipboard after copying").selectOption({ label: "15 seconds" });
  await scrollPage(page, 0);
  const text = await secretOf(page);
  const bar = page.locator(".clipboard-bar");
  const copyKey = async () => {
    await page.locator('.drawing[data-size="wide"] .standing').click();
    await page.keyboard.press("ControlOrMeta+c");
    expect(await clipboard(page)).toBe(text);
    await expect(bar).toContainText(/Clears the clipboard in \d+ s/);
  };
  await copyKey();
  // Something else from this page takes its place, and nobody wants that erased.
  await page.getByRole("heading", { level: 1 }).dblclick({ position: { x: 24, y: 24 } });
  await page.keyboard.press("ControlOrMeta+c");
  expect((await clipboard(page)).trim()).toBe("Password");
  await expect(bar).toHaveCount(0);
  await copyKey();
  await expect(page.locator(".k-toast")).toContainText("Clipboard cleared", { timeout: 25_000 });
  expect(await clipboard(page)).toBe("");
  await expect(bar).toHaveCount(0);
});

/** Keysmith in a browser like Firefox and Safari: no such permission to ask about, and nothing is written without a click. */
async function clearsWithNextClick(page: Page, press: (part: Locator) => Promise<void>) {
  await page.addInitScript(() => {
    // Not navigator.userActivation: every look of this test at the page counts as a click there.
    let last = Number.NEGATIVE_INFINITY;
    for (const name of ["mousedown", "mouseup", "click", "touchend", "keydown"]) {
      window.addEventListener(name, (event) => (last = event.isTrusted ? performance.now() : last), true);
    }
    const clicked = () => performance.now() - last < 1000;
    navigator.permissions.query = () => Promise.reject(new TypeError("no such permission"));
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (text) => (clicked() ? write(text) : Promise.reject(new DOMException("no click", "NotAllowedError")));
    const command = document.execCommand.bind(document);
    document.execCommand = (name) => clicked() && command(name);
  });
  await open(page);
  await page.getByLabel("Clear clipboard after copying").selectOption({ label: "15 seconds" });
  const text = await secretOf(page);
  await press(dock(page).getByRole("button", { name: /^Copy/ }));
  const bar = page.locator(".clipboard-bar");
  await expect(bar).toContainText(/After \d+ s, your next click on this page clears the clipboard/);
  await expect(bar).toContainText("Time is up. Your browser only allows this after a click", { timeout: 25_000 });
  expect(await clipboard(page)).toBe(text);
  await press(page.getByRole("heading", { name: "Rules", exact: true }));
  await expect(page.locator(".k-toast")).toContainText("Clipboard cleared");
  await expect(bar).toHaveCount(0);
  expect(await clipboard(page)).toBe("");
}

test("says beforehand when the browser waits for a click to clear the clipboard", async ({ page }) => {
  await clearsWithNextClick(page, (part) => part.click());
});

test("leaves nothing behind when a tab is closed in the middle of the work", async ({ page, context }) => {
  await open(page);
  const secrets = [await secretOf(page)];
  await take(page, "Passphrase");
  secrets.push(await secretOf(page));
  await take(page, "Secrets for code");
  secrets.push(await secretOf(page));
  await take(page, "Password");
  // A password pasted into the wrong field. Only its last sign is a symbol.
  await page.locator(".symbol-set input").fill("meinPasswort77!");
  secrets.push("meinPasswort77", await secretOf(page));
  await page.getByRole("tab", { name: "Bulk generate" }).click();
  await page.getByLabel("How many").fill("5");
  await page.getByLabel("How many").press("Enter");
  secrets.push(...(await page.getByLabel("Generated list").inputValue()).split("\n"));
  await page.getByRole("tab", { name: "Wi-Fi card" }).click();
  await page.getByLabel("Name of the network").fill("Zum wilden Router");
  secrets.push("Zum wilden Router");
  await dock(page).getByRole("button", { name: /^Copy/ }).click();
  await page.locator(".hook").filter({ hasText: "Check a password" }).click();
  await page.getByLabel("Password to check").fill("Tr0ub4dor&3 aus dem Tresor");
  await page.getByRole("button", { name: "Show what you typed" }).click();
  secrets.push("Tr0ub4dor");
  expect(secrets.filter((one) => one.length < 8)).toEqual([]);
  const found = (where: Page) => traces(where, secrets);
  // In the middle of the work, seen from another tab, after the tab was left, and back in it.
  expect(await found(page)).toEqual([]);
  const beside = await context.newPage();
  await beside.goto("/faq/");
  await settle(beside);
  expect(await found(beside)).toEqual([]);
  await page.goto("about:blank");
  await beside.waitForTimeout(500);
  expect(await found(beside)).toEqual([]);
  await page.goto("/privacy/");
  await settle(page);
  expect(await found(page)).toEqual([]);
  // The way back opens the check, empty.
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check a password");
  await expect(page.getByLabel("Password to check")).toHaveValue("");
});

test("checks a password without keeping it", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  const before = await secretOf(page);
  const exact = (await page.getByTestId("bits").filter({ visible: true }).textContent()) ?? "";
  await page.locator(".hook").filter({ hasText: "Check a password" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check a password");
  await expect(page).toHaveTitle("Check a password · Keysmith");
  await expect(page.getByTestId("checker-empty")).toBeVisible();
  await shoot(page, "check-empty");
  const field = page.getByLabel("Password to check");
  await field.fill("Tr0ub4dor1999qwerty");
  await expect(page.getByTestId("checker-segments")).toContainText("Hidden");
  await page.getByRole("button", { name: "Show what you typed" }).click();
  await expect(page.getByTestId("checker-segments")).toContainText("qwerty");
  // The result stands beside the field too: on many screens the large one is further down.
  await expect(page.getByTestId("check-word")).toContainText(/^\S.* ≈ [\d.]+ bits$/);
  await settle(page, 300);
  await shoot(page, "check-typed");
  expect(await serious(page)).toEqual([]);
  expect(await stored(page)).not.toContain("Tr0ub4dor");

  // The key on the bench is still there, the typed one is not.
  await take(page, "Password");
  await expect.poll(() => secretOf(page)).toBe(before);
  await expect(page).toHaveTitle("Password, passphrase and PIN generator · Keysmith");
  await page.locator(".hook").filter({ hasText: "Check a password" }).click();
  await expect(field).toHaveValue("");
  // The key of the bench is no riddle: the figure is the one of the generator.
  await field.fill(before);
  await expect(page.getByTestId("made-here")).toBeVisible();
  await expect(page.getByTestId("bits").filter({ visible: true })).toHaveText(exact);
  await expect(page.getByTestId("check-word")).not.toContainText("≈");
  await field.fill(`${before}x`);
  await expect(page.getByTestId("made-here")).toHaveCount(0);
  await expect(page.getByTestId("check-word")).toContainText("≈");
  expect(problems).toEqual([]);
});

test("gives the check a title of its own, however people get there", async ({ page }) => {
  const [check, generator] = ["Check a password · Keysmith", "Password, passphrase and PIN generator · Keysmith"];
  await open(page, "/");
  await page.locator("a[href='/generator/?tab=check']").filter({ visible: true }).first().click();
  await expect(page).toHaveTitle(check);
  await take(page, "PIN");
  await expect(page).toHaveTitle(generator);
  await page.goBack();
  await expect(page).toHaveTitle(check);
  await page.locator("a[href='/faq/']").filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/faq\/$/);
  await expect(page).not.toHaveTitle(/Check a password|PIN generator/);
  await page.goto("/generator/?tab=check");
  await settle(page, 500);
  await expect(page).toHaveTitle(check);
  // The same in another language, where the title of the file is translated first.
  await page.goto("/generator/?lang=fr");
  await expect(page).toHaveTitle(/^Générateur/);
  await page.goto("/generator/?tab=check&lang=fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await settle(page, 500);
  await expect(page).toHaveTitle(/^(Vérifier un mot de passe|Check a password) · Keysmith$/);
});

test("works by keyboard from the home page to the generator", async ({ page }) => {
  await open(page, "/");
  await stop(page).focus();
  await page.keyboard.press("Home");
  await expect(stop(page)).toHaveAttribute("aria-valuenow", "4");
  await page.keyboard.press("PageUp");
  await page.keyboard.press("ArrowUp");
  const count = Number(await stop(page).getAttribute("aria-valuenow"));
  const text = await secretOf(page);
  expect(text).toHaveLength(count);
  await shoot(page, "home-short");
  const link = page.getByRole("link", { name: "Open in the generator" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/generator\//);
  await expect(stop(page)).toHaveAttribute("aria-valuenow", String(count));
  expect(await secretOf(page)).toBe(text);
});

test("draws the longest and the shortest key", async ({ page }) => {
  await open(page);
  const field = page.getByRole("spinbutton", { name: "Length" });
  await field.fill("64");
  await expect.poll(async () => (await secretOf(page)).length).toBe(64);
  await settle(page, 400);
  await shoot(page, "generator-64");
  await stop(page).press("End");
  await expect.poll(async () => (await secretOf(page)).length).toBe(128);
  await settle(page, 400);
  await shoot(page, "generator-128");
  await stop(page).press("Home");
  await expect.poll(async () => (await secretOf(page)).length).toBe(4);
  await settle(page, 400);
  await shoot(page, "generator-4");
  await page.locator(".band").scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 160);
  await page.getByText("What is assumed about the attackers").click();
  await settle(page, 300);
  await shoot(page, "generator-strength");
});

test("cuts to length by dragging", async ({ page }) => {
  await open(page, "/");
  await stop(page).scrollIntoViewIfNeeded();
  const box = await stop(page).locator(".stop-tag").boundingBox();
  if (!box) throw new Error("no stop");
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 180, from.y, { steps: 6 });
  await page.mouse.up();
  const count = Number(await stop(page).getAttribute("aria-valuenow"));
  expect(count).toBeGreaterThan(22);
  expect(await secretOf(page)).toHaveLength(count);
  await settle(page, 400);
  await shoot(page, "home-dragged");
});

test("reads the rules of a website the right way round", async ({ page }) => {
  await open(page);
  const rules = page.getByLabel("Paste the site’s password rules");
  await rules.fill("8 to 12 characters. Must not contain spaces, your name or symbols. Cannot be only numbers.");
  const read = page.getByTestId("understood");
  await expect(read).toContainText("8 to 12");
  await expect(read.locator("div").filter({ hasText: /^Symbols/ }).first()).toContainText("not allowed");
  await expect(page.getByTestId("secret-length")).toHaveText("12 characters");
  expect(await secretOf(page)).toMatch(/^(?=.*[a-z])[A-Za-z0-9]{12}$/);
  const lookalikes = page.getByRole("switch", { name: "Exclude look-alike characters" });
  await page.getByText("Exclude look-alike characters").click();
  await expect(lookalikes).toBeChecked();

  // More than the generator can make: it says so instead of making something the site refuses.
  await rules.fill("Use at least 200 characters");
  await expect(page.locator(".mat-note")).toHaveText("The site wants at least 200 characters. Keysmith makes up to 128.");
  await expect(dock(page).getByRole("button", { name: /^Copy/ })).toBeDisabled();
  // Nothing has earned a rating. Next to the button stands why, unless that can be read above the key.
  await expect(page.locator('.drawing[data-size="wide"] .rule-zone[data-now]')).toHaveCount(0);
  await scrollPage(page, 0);
  await expect(dock(page).locator(".dock-reason")).toHaveCount(0);
  await scrollPage(page, 400);
  await expect(dock(page).locator(".dock-reason")).toContainText("at least 200 characters");
  await settle(page, 200);
  await shoot(page, "generator-too-long");

  // Without the rules everything is as it was before them, except for what was changed by hand.
  await page.getByRole("button", { name: "Drop these rules" }).click();
  await expect(stop(page)).toHaveAttribute("aria-valuenow", "20");
  await expect(page.locator(".plate").filter({ hasText: "Symbols" }).getByRole("checkbox")).toBeChecked();
  await expect(lookalikes).toBeChecked();
});

test("points out rules that contradict each other, and still knows the way back after a reload", async ({ page }) => {
  await open(page);
  const rules = page.getByLabel("Paste the site’s password rules");
  const symbols = page.locator(".plate").filter({ hasText: "Symbols" }).getByRole("checkbox");
  await rules.fill("At least 14 characters, one digit, at most 10 characters. No special characters allowed. At least one symbol.");
  const clash = page.getByTestId("understood").locator('.facts[data-tone="bad"]');
  await expect(clash).toContainText("These rules contradict each other");
  await expect(clash).toContainText("at least 14, but at most 10");
  await expect(clash).toContainText("asked for, but not allowed");
  await expect(page.locator('.marked-field mark[data-tone="bad"]')).toHaveCount(4);
  // Neither side is followed.
  await expect(page.getByTestId("secret-length")).toHaveText("20 characters");
  await expect(symbols).toBeChecked();
  await rules.scrollIntoViewIfNeeded();
  await shoot(page, "generator-clash");

  await rules.fill("8 to 12 characters, letters and digits only");
  await expect(page.getByTestId("secret-length")).toHaveText("12 characters");
  await expect(symbols).not.toBeChecked();
  await page.reload();
  await settle(page);
  await expect(page.getByTestId("secret-length")).toHaveText("12 characters");
  await page.getByRole("button", { name: "Drop these rules" }).click();
  await expect(page.getByTestId("secret-length")).toHaveText("20 characters");
  await expect(symbols).toBeChecked();
});

test("explains itself on the home page", async ({ page }) => {
  // Somebody who has been here before, with settings of their own.
  await open(page, "/generator/?make=env");
  await page.getByRole("button", { name: "Add a line" }).click();
  await open(page, "/");
  const lock = page.locator(".lock");
  await expect(lock.getByTestId("lock-count")).toHaveText((94n ** 8n * 7776n).toLocaleString("en-US"));
  await lock.locator("label").filter({ hasText: "One more symbol" }).click();
  await expect(lock.getByTestId("lock-count")).toHaveText((94n ** 9n).toLocaleString("en-US"));
  await lock.scrollIntoViewIfNeeded();
  await shoot(page, "home-lock-symbol");

  const notice = page.locator(".notice");
  await notice.getByLabel("Password rules of the site").fill("Exactly 12 characters. Letters and digits only.");
  await expect(notice.getByTestId("made")).toHaveText(/^[A-Za-z0-9]{12}$/);
  const made = await notice.getByTestId("made").textContent();
  await notice.scrollIntoViewIfNeeded();
  await shoot(page, "home-notice-changed");
  await notice.getByRole("link", { name: "Use these rules in the generator" }).click();
  await expect(page).toHaveURL(/\/generator\//);
  expect(await secretOf(page)).toBe(made);
  expect(await stored(page)).toContain("SECRET_4");

  await page.goto("/");
  await settle(page);
  await page.locator(".try").getByRole("button", { name: "qwertyuiop" }).click();
  await expect(page.getByTestId("try-word")).toHaveText("Very weak");
  await page.locator(".try").getByRole("link", { name: "See the whole check" }).click();
  await expect(page.getByLabel("Password to check")).toHaveValue("qwertyuiop");
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  test("cuts, copies and keeps the settings", async ({ page }) => {
    const problems = watch(page);
    await open(page);
    await shoot(page, "phone-generator");
    expect(await secretOf(page)).toHaveLength(20);
    const box = await page.locator('.drawing[data-size="slim"] .stop-tag').boundingBox();
    if (!box) throw new Error("no stop");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x - 60, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    const count = Number(await page.getByRole("slider").getAttribute("aria-valuenow"));
    expect(count).toBeLessThan(18);
    const text = await secretOf(page);
    expect(text).toHaveLength(count);
    await dock(page).getByRole("button", { name: /^Copy/ }).tap();
    expect(await clipboard(page)).toBe(text);
    await page.getByRole("button", { name: "Keep it" }).tap();
    await dock(page).getByRole("button", { name: "Undo" }).tap();
    await expect(page.getByRole("slider")).toHaveAttribute("aria-valuenow", "20");
    const file = await saving(page, () => dock(page).getByRole("button", { name: /^Save/ }).tap());
    expect(await contents(file)).toBe(`${await secretOf(page)}\n`);

    await page.locator(".panels").scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 700);
    await settle(page, 500);
    await expect(dock(page).locator(".dock-secret")).toBeVisible();
    await shoot(page, "phone-generator-settings");
    await page.getByRole("tab", { name: "Wi-Fi card" }).tap();
    await page.getByLabel("Name of the network").fill("Pretty Fly for a Wi-Fi");
    await settle(page, 300);
    await shoot(page, "phone-drawer-wifi");
    expect(await overflow(page)).toEqual([]);

    await take(page, "Passphrase");
    await clear(page);
    await shoot(page, "phone-passphrase");
    expect(await overflow(page)).toEqual([]);
    await page.reload();
    await settle(page);
    expect((await secretOf(page)).length).toBeGreaterThan(20);
    await shoot(page, "phone-passphrase-whole", true);
    expect(problems).toEqual([]);
  });

  test("clears the clipboard with a finger too", async ({ page }) => {
    await clearsWithNextClick(page, (part) => part.tap());
  });

  test("fits a narrow phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const [address, name] of [["/", "narrow-home"], ["/generator/", "narrow-generator"], ["/generator/?make=ssh", "narrow-ssh"], ["/generator/?tab=check", "narrow-check"]]) {
      await page.goto(address);
      await settle(page, 700);
      await shoot(page, name);
      expect(await overflow(page), address).toEqual([]);
    }
  });
});

test("keeps the name whole and the chosen key in sight on the smallest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ["en", "de", "ar", "ru"]) {
    await page.goto(`/generator/?tab=check&lang=${lang}`);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await settle(page, 600);
    const { x, width } = (await page.locator(".hook[aria-current]").boundingBox()) ?? { x: -1, width: 0 };
    expect(x, lang).toBeGreaterThanOrEqual(0);
    expect(x + width, lang).toBeLessThanOrEqual(320);
    const lines = await page.locator(".brand").evaluate((name) => {
      const range = document.createRange();
      range.selectNodeContents(name.lastChild ?? name);
      return range.getClientRects().length;
    });
    expect(lines, lang).toBe(1);
    expect(await overflow(page), lang).toEqual([]);
    if (lang === "ar") await shoot(page, "smallest-check-ar");
  }
});

test("says so when a page does not exist", async ({ page }) => {
  await page.goto("/no-such-key/");
  await settle(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shoot(page, "not-found");
  expect(await serious(page)).toEqual([]);
});

test("prints large letters and a card for the network", async ({ page }) => {
  // There is no printer here. What would go to it stays on the page until the dialog is closed.
  await page.addInitScript(() => {
    window.print = () => {};
  });
  await open(page);
  const text = await secretOf(page);
  const closed = () => page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.getByRole("button", { name: "Print in large letters" }).click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-sheet .spelled li")).toHaveCount(text.length);
  await expect(page.locator("main")).toBeHidden();
  await shoot(page, "print-letters");
  await page.emulateMedia({ media: "screen" });
  await closed();
  await expect(page.locator(".print-sheet")).toHaveCount(0);

  await page.getByRole("tab", { name: "Wi-Fi card" }).click();
  await page.getByLabel("Name of the network").fill("Pretty Fly for a Wi-Fi");
  await page.getByRole("button", { name: "Print the card" }).click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-sheet .wifi-password")).toHaveText(text);
  await shoot(page, "print-wifi");
});

for (const lang of ["de", "ar", "ru"]) {
  for (const size of ["desktop", "phone"] as const) {
    test(`has room for the words of ${lang} on a ${size}`, async ({ page }) => {
      await page.setViewportSize(sizes[size]);
      for (const [address, name] of [["/", "home"], ["/generator/", "generator"], ["/generator/?tab=check", "check"]]) {
        await page.goto(`${address}${address.includes("?") ? "&" : "?"}lang=${lang}`);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
        await settle(page, 900);
        await shoot(page, `${lang}-${size}-${name}`, size === "desktop" && name === "home");
        expect(await overflow(page), address).toEqual([]);
        expect(await cutWords(page), address).toEqual([]);
        // Long words make the rating smaller, never two lines high, and no button gives way to its neighbours.
        for (const word of await page.locator(".rating-word").all()) {
          const { height, line } = await word.evaluate((element) => ({ height: element.getBoundingClientRect().height, line: Number.parseFloat(getComputedStyle(element).lineHeight) }));
          expect(height, `${address}: ${await word.textContent()}`).toBeLessThan(line * 1.5);
        }
        for (const button of await page.locator(".desk-tools button, .dock button").all()) expect((await button.boundingBox())?.width ?? 44, address).toBeGreaterThanOrEqual(44);
      }
      if (size !== "phone") return;
      // "Kopieren" stands in the same row as the buttons beside it, also on a narrow phone.
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(`/generator/?lang=${lang}`);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await settle(page, 900);
      await shoot(page, `${lang}-narrow-generator`);
      if (lang !== "ru") expect((await edges(dock(page).locator(".tag"))).top).toBeLessThan((await edges(dock(page).locator(".dock-new"))).bottom);
      for (let kind = 0; kind < 6; kind += 1) {
        await page.locator(".hook").nth(kind).click();
        await settle(page, 300);
        expect(await cutWords(page), String(kind)).toEqual([]);
        expect(await overflow(page), String(kind)).toEqual([]);
      }
    });
  }
}

test("has room for every rating in every language", async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize(sizes.desktop);
  const broken: string[] = [];
  for (const lang of ["en", ...readdirSync("public/locales").map((file) => path.basename(file, ".json"))]) {
    await page.goto(`/generator/?tab=check&lang=${lang}`);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    for (const typed of ["parrot", "k7Qz2x", "k7Qz2xV9p", "k7Qz2xV9pLm4", "k7Qz2xV9pLm4Rt8wB3"]) {
      await page.locator(".typed input").fill(typed);
      // One frame for every word: a word in two lines has two. What it needs helps to set --letter right.
      const found = await page.getByTestId("rating").filter({ visible: true }).evaluate((element) => {
        const text = element.firstChild as Text;
        const size = Number.parseFloat(getComputedStyle(element).fontSize);
        return [...text.data.matchAll(/\S+/g)].flatMap((word) => {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          const lines = [...range.getClientRects()].filter((line) => line.width > 1);
          const width = lines.reduce((sum, line) => sum + line.width, 0);
          return lines.length > 1 || width > element.clientWidth + 1 ? [`${word[0]} needs ${(width / size).toFixed(2)} em, has ${(element.clientWidth / size).toFixed(2)}`] : [];
        });
      });
      broken.push(...found.map((one) => `${lang}: ${one}`));
    }
  }
  expect(broken).toEqual([]);
});

test("fits a small laptop", async ({ page }) => {
  for (const [name, width, height] of [["laptop", 1024, 720], ["low", 1366, 650], ["usual", 1536, 730]] as const) {
    await page.setViewportSize({ width, height });
    for (const [address, room] of [["/", "home"], ["/generator/", "generator"]] as const) {
      await page.goto(address);
      await settle(page, 1200);
      await shoot(page, `${name}-${room}`);
      expect(await overflow(page), address).toEqual([]);
    }
    // The whole ruler and the first setting can be seen above the dock.
    const floor = (await edges(dock(page))).top;
    expect((await edges(page.locator('.drawing[data-size="wide"] .rule'))).bottom, name).toBeLessThanOrEqual(floor);
    expect((await edges(page.locator(".panel h2").first())).bottom, name).toBeLessThanOrEqual(floor);
  }
});
