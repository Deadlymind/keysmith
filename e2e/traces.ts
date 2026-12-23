// Looks for secrets in everything a page can leave behind.
import type { Page } from "@playwright/test";

/**
 * The secrets that can be found somewhere: in the storage of this address, in its cookies, databases and kept
 * files, or in the address, the title, the history and the name of the tab. None of them should be.
 */
export async function traces(page: Page, secrets: readonly string[]): Promise<string[]> {
  const all = await page.evaluate(async () => {
    const found: unknown[] = [Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, location.href, decodeURIComponent(location.href), document.title, history.state, window.name];
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    for (const { name = "" } of await indexedDB.databases()) {
      const db = await wait(indexedDB.open(name));
      for (const table of db.objectStoreNames) found.push(name, table, await wait(db.transaction(table).objectStore(table).getAllKeys()), await wait(db.transaction(table).objectStore(table).getAll()));
      db.close();
    }
    for (const name of await caches.keys()) for (const { url } of await (await caches.open(name)).keys()) found.push(url);
    return JSON.stringify(found);
  });
  // Quotation marks and backslashes look different inside of JSON, and settings are JSON inside of JSON.
  const once = (text: string) => JSON.stringify(text).slice(1, -1);
  return secrets.filter((secret) => [secret, once(secret), once(once(secret))].some((form) => all.includes(form)));
}
