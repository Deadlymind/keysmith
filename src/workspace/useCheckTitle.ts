import { useEffect } from "react";
import { titles } from "@/app/meta";
import { t } from "@/i18n";

/** The title the way LanguageRuntime writes it: as a whole if there are words for that, or else part by part. */
function inWords(title: string): string {
  const whole = t(title);
  return whole === title
    ? title
        .split(" · ")
        .map((part) => t(part))
        .join(" · ")
    : whole;
}

/** The check shares its page with the generator, and with it the title in the file. While it is open, its own stands there. */
export function useCheckTitle(checking: boolean) {
  useEffect(() => {
    if (!checking) return;
    document.title = titles.check;
    // When the page is opened directly, React writes the title of the file once more, and later than this.
    const watch = new MutationObserver(() => {
      if (document.title === titles.generator || document.title === inWords(titles.generator)) document.title = titles.check;
    });
    watch.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => {
      watch.disconnect();
      // The next page brings a title of its own.
      if (window.location.pathname.startsWith("/generator")) document.title = titles.generator;
    };
  }, [checking]);
}
