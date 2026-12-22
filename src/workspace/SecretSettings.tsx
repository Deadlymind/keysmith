"use client";

import { Plus, X } from "lucide-react";
import { LIMITS } from "@/engine/limits";
import { cleanPrefix, ENCODINGS, ENV_KINDS, type Encoding, type EnvKind, type EnvLine, isEnvName, MAX_ENV_LINES, newEnvName } from "@/engine/secrets";
import { SECRET_KINDS, type SecretKind, type SecretOptions, type Settings } from "@/engine/settings";
import { t } from "@/i18n";
import { Bolt, Choice, type Option } from "@/bench/controls";
import { SECRET_NAMES } from "@/bench/cut";

const PURPOSE: Record<SecretKind, string> = {
  token: "For your own API, in the form that secret scanners recognise.",
  bytes: "Session keys, signing keys and salts, in the notation you need.",
  uuid: "Names for things. Version 7 sorts by time.",
  env: "A whole file of secrets, one for every line.",
  ssh: "Ed25519, for servers and Git.",
  wireguard: "Private, public and preshared key for one peer.",
  age: "For encrypting files and backups with age.",
};
const ENCODING_NAMES: Record<Encoding, string> = { hex: "Hex", base64: "Base64", base64url: "Base64 for URLs", base32: "Base32" };
const ENV_NAMES: Record<EnvKind, string> = {
  hex: "32 bytes, hex",
  base64url: "48 bytes, base64url",
  password: "32 letters and digits",
  token: "40-character token",
  uuid: "UUID",
  passphrase: "7 words",
};
const encodings: Option<Encoding>[] = ENCODINGS.map((value) => ({ value, label: ENCODING_NAMES[value] }));
const envKinds: Option<EnvKind>[] = ENV_KINDS.map((value) => ({ value, label: ENV_NAMES[value] }));

function EnvLines({ lines, onChange }: { lines: readonly EnvLine[]; onChange: (lines: EnvLine[], label?: string) => void }) {
  return (
    <div className="env">
      <ul>
        {lines.map((line, index) => {
          const twice = lines.findIndex((other) => other.name === line.name) !== index;
          return (
            <li key={index}>
              <input
                className="mono"
                dir="ltr"
                translate="no"
                aria-label={t("Name")}
                placeholder="SECRET_NAME"
                value={line.name}
                maxLength={64}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="characters"
                aria-invalid={!isEnvName(line.name) || twice}
                onChange={(event) => onChange(lines.map((one, at) => (at === index ? { ...one, name: event.target.value.replace(/[\s-]+/g, "_") } : one)), `name-${index}`)}
              />
              <select aria-label={t("Kind of secret")} value={line.kind} onChange={(event) => onChange(lines.map((one, at) => (at === index ? { ...one, kind: event.target.value as EnvKind } : one)))}>
                {envKinds.map((kind) => (
                  <option key={kind.value} value={kind.value}>
                    {kind.label}
                  </option>
                ))}
              </select>
              <button type="button" className="icon-button" aria-label={t("Remove this line")} title={t("Remove this line")} disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, at) => at !== index))}>
                <X size={18} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="btn small" disabled={lines.length >= MAX_ENV_LINES} onClick={() => onChange([...lines, { name: newEnvName(lines), kind: "hex" }])}>
        <Plus size={18} aria-hidden="true" />
        <span>Add a line</span>
      </button>
    </div>
  );
}

export function SecretSettings({ settings, onChange }: { settings: Settings; onChange: (next: Settings, label?: string) => void }) {
  const { secret } = settings;
  const { kind } = secret;
  const set = (patch: Partial<SecretOptions>, label?: string) => onChange({ ...settings, secret: { ...secret, ...patch } }, label);
  return (
    <>
      <section className="panel" aria-labelledby="kinds">
        <h2 id="kinds">What is it for?</h2>
        <div className="kinds" role="radiogroup" aria-labelledby="kinds">
          {SECRET_KINDS.map((one) => (
            <label key={one}>
              <input type="radio" name="secret-kind" value={one} checked={kind === one} onChange={() => set({ kind: one })} />
              <strong>{SECRET_NAMES[one]}</strong>
              <span>{PURPOSE[one]}</span>
            </label>
          ))}
        </div>
      </section>
      <section className="panel" aria-labelledby="kind-options">
        <h2 id="kind-options">{SECRET_NAMES[kind]}</h2>
        {kind === "token" ? (
          <>
            <div className="field">
              <label htmlFor="prefix">Prefix</label>
              <input
                id="prefix"
                className="mono"
                dir="ltr"
                translate="no"
                value={secret.token.prefix}
                maxLength={24}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                aria-describedby="prefix-hint"
                onChange={(event) => set({ token: { ...secret.token, prefix: event.target.value.replace(/[^A-Za-z0-9_]+/g, "_") } }, "prefix")}
                onBlur={(event) => {
                  const clean = cleanPrefix(event.target.value);
                  if (clean !== secret.token.prefix) set({ token: { ...secret.token, prefix: clean } }, "prefix");
                }}
              />
              <p id="prefix-hint" className="hint">
                Says which service and environment the token belongs to, so that a leaked one can be found and traced.
              </p>
            </div>
            <Bolt label="End with a checksum" hint="Six characters that reveal typing mistakes without a look into the database." checked={secret.token.checksum} onChange={(checksum) => set({ token: { ...secret.token, checksum } })} />
          </>
        ) : null}
        {kind === "bytes" ? (
          <>
            <Choice label="Written as" name="encoding" value={secret.bytes.encoding} options={encodings} onChange={(encoding) => set({ bytes: { ...secret.bytes, encoding } })} />
            <Choice
              label="Usual lengths"
              name="usual-bytes"
              value={String(secret.bytes.bytes)}
              options={[
                { value: "16", label: "16 bytes, AES-128" },
                { value: "32", label: "32 bytes, AES-256 and SHA-256" },
                { value: "64", label: "64 bytes, SHA-512" },
              ]}
              onChange={(bytes) => set({ bytes: { ...secret.bytes, bytes: Math.min(LIMITS.bytes.max, Number(bytes)) } })}
            />
          </>
        ) : null}
        {kind === "uuid" ? (
          <Choice
            label="Version"
            name="uuid"
            value={String(secret.uuid)}
            options={[
              { value: "4", label: "Version 4, all random" },
              { value: "7", label: "Version 7, starts with the time" },
            ]}
            onChange={(version) => set({ uuid: version === "7" ? 7 : 4 })}
          />
        ) : null}
        {kind === "env" ? <EnvLines lines={secret.env} onChange={(env, label) => set({ env }, label)} /> : null}
        {kind === "ssh" ? (
          <div className="field">
            <label htmlFor="comment">Comment</label>
            <input id="comment" dir="ltr" data-user-content="" value={secret.comment} maxLength={80} spellCheck={false} autoComplete="off" placeholder="teapot-server" aria-describedby="comment-hint" onChange={(event) => set({ comment: event.target.value }, "comment")} />
            <p id="comment-hint" className="hint">
              Stands at the end of the public key, so that you can tell your keys apart. The private key has no passphrase: add one with ssh-keygen -p.
            </p>
          </div>
        ) : null}
        {kind === "wireguard" ? <p className="note">The private key goes into your own [Interface] section, the public key into the [Peer] section of the other side. The preshared key is optional and goes into both.</p> : null}
        {kind === "age" ? <p className="note">Give the public key to anyone who should encrypt files for you. Save the private key as key.txt and decrypt with age -d -i key.txt.</p> : null}
      </section>
    </>
  );
}
