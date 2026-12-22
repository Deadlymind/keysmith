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
  /** Whether the rules in force came from this text, or are left from an earlier visit. */
  const [fromText, setFromText] = useState(false);
  const reading = readRules(text);
  const { site } = options;

  const write = (next: string) => {
    setText(next);
    const { found } = readRules(next);
    // Always from the settings before the rules: editing the text never piles one reading on another.
    const before = withoutRules(options);
    if (found) onChange(follow(found, before), "site-rules");
    else if (site && fromText) onChange(before, "site-rules");
    setFromText(found !== null);
  };

  return (
    <section className="panel" aria-labelledby="site-rules">
      <h2 id="site-rules">What does the site accept?</h2>
      <MarkedText
        label={t("Paste the site’s password rules")}
        value={text}
        spans={site ? reading.followed.flatMap((fact) => fact.spans) : []}
        wrong={reading.clash.flatMap((fact) => fact.spans)}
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
            setFromText(false);
            onChange(withoutRules(options));
          }}
        >
          Drop these rules
        </button>
      ) : null}
    </section>
  );
}
