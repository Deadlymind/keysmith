"use client";

import type { Fact, Reading } from "@/engine/rules";
import { t } from "@/i18n";

export function Facts({ title, facts, hint }: { title: string; facts: readonly Fact[]; /** What to do about them. Makes them stand out. */ hint?: string }) {
  if (facts.length === 0) return null;
  return (
    <div className="facts" data-tone={hint ? "bad" : undefined}>
      <h3>{title}</h3>
      {hint ? <p>{hint}</p> : null}
      <dl>
        {facts.map((fact) => (
          <div key={fact.id}>
            <dt>{fact.label}</dt>
            {/* A list of signs has no direction of its own. */}
            <dd>{/[\p{L}\p{N}]/u.test(fact.value) ? fact.value : <bdi dir="ltr">{fact.value}</bdi>}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** What was read out of a site's rules, and what was not. */
export function Understood({ reading }: { reading: Reading }) {
  const { followed, kept, open, clash, unread } = reading;
  return (
    <div className="understood" translate="no" role="status" data-testid="understood">
      <Facts title={t("These rules contradict each other")} facts={clash} hint={t("Nobody can keep both, so Keysmith keeps neither. Find out which one is right and set it by hand.")} />
      <Facts title={t("Set for you")} facts={followed} />
      <Facts title={t("Random characters do this anyway")} facts={kept} />
      <Facts title={t("Check this yourself")} facts={open} />
      {unread.length > 0 ? (
        <div className="facts" data-tone="bad">
          <h3>{t("Not understood")}</h3>
          <ul data-user-content="">
            {unread.map((passage) => (
              <li key={passage}>{passage}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
