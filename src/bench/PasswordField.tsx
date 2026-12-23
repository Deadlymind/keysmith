"use client";

import { Eye, EyeOff, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useId, useSyncExternalStore } from "react";
import { MAX_ANALYSED_LENGTH } from "@/engine/limits";
import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";

const never = () => () => {};
/**
 * Some browsers offer to save, fill or "improve" anything typed into a password field. A text
 * field that is masked with CSS avoids all of that. Where the CSS is unsupported the field falls
 * back to a real password input, so the text is never shown by accident.
 */
const canMaskWithCss = () => typeof CSS !== "undefined" && CSS.supports("-webkit-text-security", "disc");

export function PasswordField({ value, onChange, reveal, onReveal, verdict, note }: { value: string; onChange: (value: string) => void; reveal: boolean; onReveal: (reveal: boolean) => void; /** The result in a few words, where the result itself is out of sight. */ verdict?: ReactNode; note?: ReactNode }) {
  useLocale();
  const id = useId();
  const cssMask = useSyncExternalStore(never, canMaskWithCss, () => false);
  return (
    <div className="typed">
      <div className="typed-head">
        <label htmlFor={id}>Password to check</label>
        {verdict}
      </div>
      <div className="typed-row">
        <input
          id={id}
          type={reveal || cssMask ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={MAX_ANALYSED_LENGTH}
          dir={value === "" && rtl() ? "rtl" : "ltr"}
          translate="no"
          placeholder={t("Type or paste a password")}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          data-1p-ignore=""
          data-lpignore="true"
          data-bwignore=""
          data-form-type="other"
          aria-describedby={note ? `${id}-note` : undefined}
          style={!reveal && cssMask ? ({ WebkitTextSecurity: "disc" } as CSSProperties) : undefined}
        />
        {value === "" ? null : (
          <button type="button" className="typed-button" aria-label={t("Clear the field")} title={t("Clear the field")} onClick={() => onChange("")}>
            <X size={20} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="typed-button" aria-label={reveal ? t("Hide what you typed") : t("Show what you typed")} title={reveal ? t("Hide what you typed") : t("Show what you typed")} onClick={() => onReveal(!reveal)}>
          {reveal ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
        </button>
      </div>
      {note ? (
        <p id={`${id}-note`} className="typed-note" translate="no">
          {note}
        </p>
      ) : null}
    </div>
  );
}
