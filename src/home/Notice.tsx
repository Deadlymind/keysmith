"use client";

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { type PasswordOptions, planPassword } from "@/engine/password";
import { type ReadyPlan, textOf } from "@/engine/plan";
import { cryptoRng } from "@/engine/random";
import { follow, followedFrom, MAX_RULES, readRules } from "@/engine/rules";
import { DEFAULT_SETTINGS } from "@/engine/settings";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { cutOf } from "@/bench/cut";
import { MarkedText } from "@/bench/MarkedText";
import { loadSettings } from "@/bench/remembered";
import { lengthOf, Secret } from "@/bench/Secret";
import { Understood } from "@/bench/Understood";
import { useAlive } from "@/bench/useAlive";
import { handOver } from "@/bench/visit";

const SAMPLE = `Choose a password of 8 to 16 characters. It must start with a letter and contain at least one capital letter and two digits. No spaces, and none of these: <\u00a0>\u00a0&\u00a0"

Do not use your birthday, a dictionary word or the name of your parrot.`;

function optionsFor(text: string): PasswordOptions | null {
  const { found } = readRules(text);
  return found ? follow(found, DEFAULT_SETTINGS.password) : null;
}

/** A key cut to the rules on the notice. Every change of the text makes a new one. */
function Made({ options, plan }: { options: PasswordOptions; plan: ReadyPlan }) {
  const [pieces, setPieces] = useState(() => plan.make(cryptoRng));
  const text = textOf(pieces);
  const take = () => {
    const own = loadSettings();
    handOver({ settings: { ...own, mode: "password", password: followedFrom(own.password, options) }, cut: cutOf(pieces, plan.bits) });
  };
  return (
    <>
      <p className="made" data-testid="made">
        <Secret text={text} reveal />
      </p>
      <p className="hint" translate="no">
        {lengthOf(text)}
      </p>
      <div className="row">
        <Link href="/generator/" className="tag" onClick={take}>
          Use these rules in the generator
        </Link>
        <button type="button" className="btn" onClick={() => setPieces(plan.make(cryptoRng))}>
          <RotateCw size={19} aria-hidden="true" />
          <span>Another one</span>
        </button>
      </div>
    </>
  );
}

/** The rules of a website, read and followed. */
export function Notice() {
  const lang = useLocale();
  const alive = useAlive();
  const [text, setText] = useState(SAMPLE);
  const reading = readRules(text);
  const options = useMemo(() => optionsFor(text), [text]);
  const plan = useMemo(() => options && planPassword(options, lang), [options, lang]);

  return (
    <section className="notice" aria-labelledby="notice">
      <div className="wide">
        <div className="notice-head">
          <h2 id="notice">Paste the rules, get a password that fits</h2>
          <p>Some sites are particular about passwords. Keysmith reads the notice and cuts the key to it. Change the text and watch.</p>
        </div>
        <div className="notice-sheet">
          <p className="notice-from" translate="no">
            Grumble &amp; Sons Savings Bank
          </p>
          <MarkedText label={t("Password rules of the site")} value={text} spans={reading.followed.flatMap((fact) => fact.spans)} wrong={reading.clash.flatMap((fact) => fact.spans)} max={MAX_RULES} onChange={setText} />
        </div>
        <div className="notice-read">
          {reading.found || reading.unread.length > 0 ? <Understood reading={reading} /> : <p className="note">No rule found in this text. Try the sentence that names the length.</p>}
        </div>
        <div className="notice-made">
          <h3>Cut to these rules</h3>
          {reading.clash.length > 0 ? (
            <p className="note">No password can keep rules that contradict each other.</p>
          ) : plan?.ok && options ? (
            alive ? (
              <Made key={text} options={options} plan={plan} />
            ) : (
              <p className="made" aria-hidden="true">
                {"•".repeat(options.length)}
              </p>
            )
          ) : plan ? (
            <p className="note" translate="no" role="alert">
              {plan.ok ? null : plan.error}
            </p>
          ) : (
            <p className="hint">As soon as there is a rule, the password appears here.</p>
          )}
        </div>
      </div>
    </section>
  );
}
