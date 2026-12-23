![The bench on the home page of Keysmith: a brass key with a password standing on its teeth, a ruler below it, and three kinds of keys hanging on a rail](.github/screenshot.jpg)

# Keysmith

**[keysmith.deadlymind.com](https://keysmith.deadlymind.com)**

A password generator that cuts every password into a key. The teeth come from the password, their depth from its strength, and the length of the key is something you drag. It runs in your browser: no account, no server, no analytics.

It is one of the free [Loadout](https://deadlymind.com/en/loadout) apps.

## What it does

- **Six kinds of keys.** Passwords, passphrases from the EFF word list, PINs, passwords you can pronounce, patterns of your own, and secrets for code.
- **The rules of a website.** Paste "8 to 16 characters, at least one digit, no spaces" and the settings follow. Keysmith lists what it understood, what random characters do anyway, and what you have to check yourself. It reads sentences in seven languages, the `passwordrules` notation and common regular expressions.
- **Secrets for code.** API tokens with a prefix and a checksum, random bytes in hex, Base64 or Base32, UUIDs of version 4 and 7, whole `.env` files, and key pairs for SSH, WireGuard and age.
- **Real dice.** Roll five times for every word and Keysmith looks it up, for those who would rather not trust a browser with it.
- **Strength you can check.** The exact number of possible results, a rating in plain words, and the average time that three named kinds of attacker need. "How this is calculated" shows the working.
- **A check for your own password.** It looks for common passwords, words, names, phrases, dates, keyboard runs and repeats, and cuts the key accordingly: what a guessing program knows already hardly leaves a mark.
- **Ways to hand it over.** The spelling alphabet with large print, a Wi-Fi card with a QR code, up to 500 at once as text or CSV, and a clipboard that is emptied after a time, as far as browsers let a page do that.
- **Undo.** Every key can be brought back, together with its settings.

Twenty languages, light and dark, on phones too, and without a connection.

## Privacy

Secrets live in the memory of the tab and nowhere else. So do the text of a website's rules, the name of a Wi-Fi network and everything typed into the check: they are gone with the tab. Only settings are stored, and the privacy page says which ones and clears them. The one cookie there is remembers the design if you change it.

Reading aloud only uses voices that work on the device. Browsers also offer voices that send the text to a server, and those are left out.

## How it is built

A static [Next.js](https://nextjs.org) site in strict TypeScript, without any library for randomness, cryptography or QR codes.

- **One number, one password.** [`count.ts`](src/engine/count.ts) counts every password that the settings allow, with whole numbers of any size, and can name the one at any position. Generating means drawing one position with `crypto.getRandomValues`. So each allowed password is exactly equally likely, however tight the rules are, and the entropy is the logarithm of a number that is really known.
- **No bias.** Draws use rejection sampling. A test goes through every possible input for thirteen range sizes, and another one scans the source to make sure that the other random function is never used.
- **Teeth that give nothing away.** [`teeth.ts`](src/key/teeth.ts) mixes the password with a random number that only exists in the tab and runs both through SHA-256. The same password looks different after a reload.
- **Rules in seven languages.** [`rules-sentences.ts`](src/engine/rules-sentences.ts) turns a sentence into a row of signs, one for each meaning, and looks for patterns in that row. A new language is a list of words in [`site-words.ts`](src/engine/site-words.ts). One test puts together 1,500 texts at random and compares what was read with what went in.
- **Files that other programs open.** The browser makes the Ed25519 and X25519 keys, and [`pairs.ts`](src/engine/pairs.ts) writes them the way OpenSSH, WireGuard and age expect. The tests compare with the published examples of these formats, and a browser test hands a private key to `ssh-keygen`.
- **A key made of paths.** [`shape.ts`](src/key/shape.ts) draws six kinds of keys from depths between 0 and 1. The password above the teeth is ordinary text, so it can be selected.

`src/engine` is the arithmetic and knows nothing about React. `src/key` draws, `src/bench` is what the home page and the generator share, `src/workspace` the generator, `src/home` the front page, `src/kit` what all Loadout apps share.

### What the numbers assume

The attacker knows that you used Keysmith and with which settings. The times are averages: half of all possibilities, divided by 100 guesses an hour (a login form with a limit), 10,000 a second (a stolen database with a slow hash) or 100 billion a second (a fast hash). The figures of the check are an estimate: letters that read like a word cost what a word costs in a dictionary of four million, and only what is left counts as random. It cannot tell whether a password has appeared in a data breach.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/keysmith/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

Both share the storage of the address. Settings of the classic design are read here and never written: see [`remembered.ts`](src/bench/remembered.ts). A secret never goes from one design to the other, and `e2e/classic.spec.ts` checks that.

## Development

Needs Node.js 26.

```sh
npm ci
npm run dev      # http://localhost:3000
npm run check    # lint, types, unit tests and a production build
npm run e2e      # browser tests against the built site
```

`npm run build` writes the site to `out/`.

To host it yourself, set the address first: `NEXT_PUBLIC_SITE_URL=https://example.com npm run build`. Serve `out/` over HTTPS, because browsers only offer their cryptography and the clipboard there.

Texts are written in English in the source. The translations are in `public/locales`, one file per language, with the English text as the key.

## Credits

The passphrases use the [EFF Large Wordlist](https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases) by the Electronic Frontier Foundation, [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/), unchanged. Typefaces: Rokkitt, Inclusive Sans and Atkinson Hyperlegible Mono under the [SIL Open Font License](https://openfontlicense.org), and Roboto Slab for Cyrillic headings under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0).
