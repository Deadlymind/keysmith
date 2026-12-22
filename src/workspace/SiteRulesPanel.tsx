"use client";

import { useState } from "react";
import type { PasswordOptions } from "@/engine/password";
import { describeSite, follow, MAX_RULES, readRules, withoutRules } from "@/engine/rules";
import { t } from "@/i18n";
import { MarkedText } from "@/bench/MarkedText";
import { Facts, Understood } from "@/bench/Understood";
import { useLocale } from "@/use-locale";

/** Paste what a website demands, and the settings follow. The text itself is not kept. */
export function SiteRulesPanel({ options, onChange }: { options: PasswordOptions; onChange: (next: PasswordOptions, label?: string) => void }) {
  useLocale();
  const [text, setText] = useState("");
  /** The settings from before the rules, and what the rules made of them. Editing the text never piles one reading on another. */
  const [basis, setBasis] = useState<{ before: PasswordOptions; followed: PasswordOptions } | null>(null);
  const reading = readRules(text);
  const { site } = options;
  const free = () => (site && basis ? withoutRules(basis.before, basis.followed, options) : { ...options, site: null });

  const write = (next: string) => {
    setText(next);
    const { found } = readRules(next);
    const before = free();
    if (found) {
      const followed = follow(found, before);
      setBasis({ before, followed });
      onChange(followed, "site-rules");
    } else if (site && basis) onChange(before, "site-rules");
  };

  return (
    <section className="panel" aria-labelledby="site-rules">
      <h2 id="site-rules">What does the site accept?</h2>
      <MarkedText
        label={t("Paste the site’s password rules")}
        value={text}
        spans={site ? reading.followed.flatMap((fact) => fact.spans) : []}
        placeholder={t("8 to 16 characters, at least one digit, no spaces")}
        max={MAX_RULES}
        onChange={write}
        describedBy="site-rules-hint"
      />
      <p id="site-rules-hint" className="hint">
        Understands sentences in seven languages, passwordrules and regular expressions.
      </p>
      {text.trim() === "" ? (
        site ? (
          <div className="understood" translate="no">
            <Facts title={t("Rules in force")} facts={describeSite(site)} />
          </div>
        ) : null
      ) : reading.found || reading.unread.length > 0 ? (
        site || !reading.found ? (
          <Understood reading={reading} />
        ) : (
          // Undo took the rules back, but their text is still here.
          <button type="button" className="btn small" onClick={() => write(text)}>
            Use these rules
          </button>
        )
      ) : (
        <p className="note" role="status">
          No rule found in this text. Try the sentence that names the length.
        </p>
      )}
      {site ? (
        <button
          type="button"
          className="btn small"
          onClick={() => {
            setText("");
            setBasis(null);
            onChange(free());
          }}
        >
          Drop these rules
        </button>
      ) : null}
    </section>
  );
}
