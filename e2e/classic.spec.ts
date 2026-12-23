// Settings that people choose in one design and look for in the other, and passwords, which stay where they were
// made. Runs with both designs behind the real web server.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { button, type Design, listen, open, other, shows, stored } from "./both/steps";
import { traces } from "./traces";

const kind = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
/** In the new design the radio itself is invisible. Its label is not. */
const take = (page: Page, name: string) => page.locator(".hook").filter({ has: kind(page, name) }).click();

test("settings of the classic design are there in the new one, and stay in both", async ({ page }) => {
  const faults = listen(page);
  const saved = async () => (await stored(page))["local keysmith:settings:v1"] ?? "";
  const chooseInClassic = async (words: number) => {
    await open(page, "/generator/", "classic");
    await kind(page, "Passphrase").click();
    await page.getByRole("spinbutton", { name: "Words" }).fill(String(words));
    await expect.poll(saved).toContain(`"words":${words},`);
  };
  const words = page.getByRole("slider");
  const pattern = page.getByLabel("One sign for every place");
  await chooseInClassic(8);
  const first = await saved();

  await open(page, "/generator/", "new");
  await expect(kind(page, "Passphrase")).toBeChecked();
  await expect(words).toHaveAttribute("aria-valuenow", "8");
  // A pattern is something that only this design knows.
  await take(page, "Pattern");
  await pattern.fill("Aaa-999");
  await take(page, "Passphrase");
  await words.press("ArrowRight");
  await expect(words).toHaveAttribute("aria-valuenow", "9");
  await page.reload();
  await expect(words).toHaveAttribute("aria-valuenow", "9");
  // The classic design keeps its own settings, letter by letter, and opens with them.
  expect(await saved()).toBe(first);
  await open(page, "/generator/", "classic");
  await expect(page.getByRole("spinbutton", { name: "Words" })).toHaveValue("8");

  // A later choice there arrives here as well, without taking away what only this design has.
  await chooseInClassic(10);
  const second = await saved();
  await open(page, "/generator/", "new");
  await expect(words).toHaveAttribute("aria-valuenow", "10");
  await take(page, "Pattern");
  await expect(pattern).toHaveValue("Aaa-999");
  // It arrives once. After that the choice made here counts again.
  await take(page, "Passphrase");
  await words.press("ArrowLeft");
  await expect(words).toHaveAttribute("aria-valuenow", "9");
  await page.reload();
  await expect(words).toHaveAttribute("aria-valuenow", "9");
  expect(await saved()).toBe(second);
  expect(faults).toEqual([]);
});

test("no password goes from one design to the other", async ({ page, context }) => {
  const secrets: string[] = [];
  const sent: string[] = [];
  context.on("request", (request) => sent.push([request.url(), request.postData(), ...Object.values(request.headers())].join(" ")));
  /** The next secret on the screen, once it is another one than before. */
  const note = async (secret: Locator) => {
    await expect.poll(async () => secrets.includes((await secret.textContent()) ?? "")).toBe(false);
    secrets.push((await secret.textContent()) ?? "");
  };
  const noteList = async (page: Page) => {
    await page.getByRole("button", { name: /^Generate \d+$/ }).click();
    secrets.push(...(await page.getByLabel("Generated list").inputValue()).split("\n"));
  };
  const check = page.getByLabel("Password to check");
  /** The button of somebody who has made something here. The other design opens in a tab of its own, and nothing is lost. */
  const change = async (from: Page, here: Design) => {
    const [beside] = await Promise.all([context.waitForEvent("page"), button(from, here).filter({ visible: true }).first().click()]);
    await shows(beside, other(here));
    await expect(beside.getByRole("heading", { level: 1 })).toHaveText("Check a password");
    await expect(beside.getByLabel("Password to check")).toHaveValue("");
    for (const tab of [from, beside]) expect(await traces(tab, secrets)).toEqual([]);
    return beside;
  };

  await open(page, "/generator/", "classic");
  const shown = page.getByTestId("output").locator(".secret");
  await note(shown);
  await page.getByRole("button", { name: "Regenerate" }).click();
  await note(shown);
  await noteList(page);
  await kind(page, "Passphrase").click();
  await note(shown);
  await page.getByRole("tab", { name: "Check a password" }).click();
  await check.fill("Zwei Esel im Tresor 77");
  secrets.push("Zwei Esel im Tresor 77");

  const beside = await change(page, "classic");
  const key = beside.getByTestId("secret").locator(".secret");
  await take(beside, "Passphrase");
  await note(key);
  await take(beside, "Password");
  await note(key);
  await take(beside, "Secrets for code");
  await note(key);
  await beside.getByRole("tab", { name: "Bulk generate" }).click();
  await noteList(beside);
  await beside.locator(".hook").filter({ hasText: "Check a password" }).click();
  await beside.getByLabel("Password to check").fill("Ein Kamel im Keller 88");
  secrets.push("Ein Kamel im Keller 88");

  await change(beside, "new");
  // Everything stayed where it was made, and nothing was seen twice.
  await expect(check).toHaveValue("Zwei Esel im Tresor 77");
  expect(secrets.length).toBeGreaterThan(20);
  expect(new Set(secrets).size).toBe(secrets.length);
  expect(secrets.filter((secret) => secret.length < 12)).toEqual([]);
  const forms = secrets.flatMap((secret) => [secret, encodeURI(secret), encodeURIComponent(secret), secret.replaceAll(" ", "+")]);
  expect(sent.filter((request) => forms.some((form) => request.includes(form)))).toEqual([]);
});

test("the classic design saves the symbols of what somebody pastes there, not the password", async ({ page }) => {
  const saved = async () => (await stored(page))["local keysmith:settings:v1"] ?? "";
  const symbols = page.getByRole("textbox", { name: "Symbols to use" });
  await open(page, "/generator/", "classic");
  await symbols.fill("Tiger-Enten-Club#9");
  await expect.poll(saved).toContain('"symbolSet":"-#"');
  expect(await saved()).not.toContain("Tiger");
  // Earlier versions saved the whole text. It goes at the next visit.
  await page.evaluate(() => localStorage.setItem("keysmith:settings:v1", (localStorage.getItem("keysmith:settings:v1") ?? "").replace('"-#"', '"hunter2!"')));
  await page.reload();
  await expect(symbols).toHaveValue("!");
  expect(await saved()).toContain('"symbolSet":"!"');
  expect(await saved()).not.toContain("hunter");
});

test("a password copied on the classic home page leaves the clipboard again, as the page promises", async ({ page, context }) => {
  const faults = listen(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/", "classic");
  await page.getByRole("button", { name: "Copy this password", exact: true }).click();
  await expect(page.getByText("The clipboard will be cleared in 30 seconds.")).toBeVisible();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  expect((await clipboard()).length).toBeGreaterThan(8);
  await expect.poll(clipboard, { timeout: 45_000 }).toMatch(/^ ?$/);
  expect(faults).toEqual([]);
});

test("the copy button of the classic design stays wide on a phone, whatever the language", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const copy = page.locator('[aria-keyshortcuts="C"]');
  for (const language of ["es", "it", "pt", "ru"]) {
    await open(page, `/generator/?lang=${language}`, "classic");
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(copy).not.toHaveText("Copy");
    const { width = 0, height = 0 } = (await copy.boundingBox()) ?? {};
    expect(width, language).toBeGreaterThan(110);
    expect(height, language).toBeLessThan(48);
  }
});
