# Keysmith

**Live site: [keysmith.deadlymind.com](https://keysmith.deadlymind.com)**

A free password and passphrase generator that runs entirely in the browser. There is no backend, database, authentication, analytics or paid API: every secret is generated on the user's device with `crypto.getRandomValues`, and nothing a user generates or types is sent anywhere.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/keysmith/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Random passwords**: 4 to 128 characters. Toggles for lowercase, uppercase, digits and symbols, an editable symbol set (with presets), "exclude look-alike characters" (`0 O o 1 l I |`), "at least one of each selected set" and "no repeated characters". Settings that cannot work (for example 30 different characters from a pool of 24) are explained instead of silently changed.
- **Passphrases**: 3 to 12 words from the bundled EFF Large Wordlist (7,776 words), with a choice of separator, four capitalisation styles, and an optional digit and symbol.
- **PINs**: 3 to 32 digits, optionally skipping the obvious ones (one repeated digit, or a straight run such as `1234` or `9876`).
- **Pronounceable passwords**: alternating consonants and vowels, 6 to 64 characters, with optional capitals, two digits and a symbol.
- **Unbiased randomness**: every character, word and digit is picked with `crypto.getRandomValues` and rejection sampling, so there is no modulo bias. `Math.random` is never used (a unit test scans the source for it). Rules such as "at least one of each" are met by drawing uniformly and discarding results that break the rule, never by forcing characters into fixed positions.
- **Strength panel**: entropy in bits computed exactly from the generation settings (including the effect of each rule, by inclusion–exclusion), a plain-language rating, and the average time to crack under three stated attackers: online and throttled (100 guesses an hour), offline against a slow hash (10,000 guesses a second) and offline against a fast hash (100 billion guesses a second). "How this is calculated" shows the working.
- **Check a password**: a separate tab that estimates the strength of a typed password locally. It recognises very common passwords, dictionary words and names (also capitalised, reversed, or with letters swapped for look-alike digits and symbols), keyboard runs, sequences, repeats, years and dates, and shows the pieces it found. The value is never sent, stored or logged, and it is discarded when the tab is left.
- **Bulk generation**: up to 500 at once, with copy all and download as `.txt` or `.csv`.
- **Copy with clipboard auto-clear**: the clipboard can be emptied 15 seconds to 2 minutes after copying, with a visible countdown that can be cancelled. Where the browser allows reading the clipboard without a prompt, something else the user copied in the meantime is left alone.
- **Show and hide**, and keyboard shortcuts: `R` (or `Ctrl`/`⌘` + `Enter` from anywhere) generates a new one, `C` copies.
- **Nothing kept**: generated passwords are never written to `localStorage`; only the settings are remembered. The session history lives in memory, has a clear button, and is gone on reload.
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · Web Crypto API · Vitest · Lucide icons · next-themes · Sonner

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The generator is at http://localhost:3000/generator/ and the checker at http://localhost:3000/generator/?tab=check.

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/` (then runs the export fix below)  |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm test`          | Runs the unit tests (Vitest)                                         |
| `npm run check`     | Runs lint, type check, unit tests and build together                 |

`node scripts/make-og.mjs` redraws the Open Graph image (`public/og.png`).

### Tests

The generators, the strength maths and the checker are covered by unit tests in `src/lib/keysmith/*.test.ts`:

- **Bias**: rejection sampling is checked exhaustively with an 8-bit word (every possible input, for thirteen range sizes, lands on each result exactly equally often), plus a chi-square test on the real generator, and a chi-square test showing that passwords made under the "at least one of each" rule are uniformly distributed.
- **Rules**: "at least one of each selected set", "no repeated characters", look-alike exclusion and custom symbol sets, including the tightest cases (four sets in four characters, every character of the pool used once).
- **Entropy**: the closed-form figure is compared with a brute-force count of valid passwords for every combination of rules.
- **Privacy**: the checker is run with `fetch`, storage and `console` replaced by spies, and none of them is called.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://keysmith.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/generator/` maps to `/generator/index.html`), so no rewrites are needed. Serve it over HTTPS: browsers only expose the clipboard API on secure origins.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/keysmith`, add `basePath: "/keysmith"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute paths in `src/app/manifest.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

### Building on Windows

Next.js 16.5 writes the per-page prefetch files of a static export with Windows path separators, which breaks client-side navigation (the next page stays empty). `scripts/fix-export.mjs` runs automatically after `npm run build` and renames those files. It does nothing on macOS and Linux, where the export is already correct.

## Project structure

```
src/
  app/
    (site)/               Landing page, generator (/generator), FAQ and privacy
    layout.tsx            Root layout, metadata, fonts, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    tool/
      workspace.tsx       Generate / Check tabs
      generator.tsx       Output, mode switch, shortcuts, session history state
      settings-panel.tsx  Settings for each mode
      strength-panel.tsx  Entropy, rating and crack times
      checker.tsx         "Check a password" tab
      bulk-panel.tsx      Bulk generation and export
      history-panel.tsx   In-memory session history
      clipboard.ts        Copy and clipboard auto-clear
    landing/              Live example on the landing page
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    keysmith/
      random.ts           crypto.getRandomValues, rejection sampling, shuffle, sampling
      generate.ts         The four generators and their exact entropy
      strength.ts         Ratings, attacker models, crack-time formatting
      analyze.ts          Pattern-aware estimate for typed passwords
      common.ts           Small dictionaries used by the checker
      eff-wordlist.ts     The EFF Large Wordlist
      settings.ts         Defaults, validation and localStorage (settings only)
      export.ts           .txt and .csv for bulk lists
      *.test.ts           Unit tests
scripts/
  fix-export.mjs          Post-build fix for static exports built on Windows
  make-og.mjs             Draws the Open Graph image
public/
  og.png                  Open Graph image
```

A generator is described by a plan: the validated settings, the entropy in bits and a `generate(rng)` function. The same plan produces the password on screen, the bulk list and the figure in the strength panel, so the number shown always belongs to the method that made the password.

## How the numbers are calculated

- **Entropy** is log2 of the number of equally likely results. A random password of length L from N characters has L × log2(N) bits. "No repeated characters" replaces N^L with N × (N − 1) × … × (N − L + 1), and "at least one of each set" removes the passwords that miss a set, counted by inclusion–exclusion. A passphrase has log2(7,776) ≈ 12.92 bits per word, plus the bits of any random capitals, digit or symbol.
- **Time to crack** is the average: half of all possibilities divided by the attacker's guessing rate. It assumes the attacker knows exactly how the secret was generated.
- **The checker** finds the cheapest way to split a typed password into recognised patterns and leftover characters and adds up the cost of guessing each part. Leftover characters are costed against the character classes they use.

## Privacy

Nothing a user generates or types is sent anywhere. The app is static HTML, CSS and JavaScript with no analytics and no third-party scripts; fonts and the word list are bundled. Generated passwords, bulk lists, the session history and the checker's input exist only in the tab's memory. The only things saved are the light or dark theme preference and the generator settings, in `localStorage`.

## Word list licence

Passphrases use the [EFF Large Wordlist for Passphrases](https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases) by the Electronic Frontier Foundation, licensed under the [Creative Commons Attribution 3.0 United States licence](https://creativecommons.org/licenses/by/3.0/us/). The words are included unchanged in `src/lib/keysmith/eff-wordlist.ts`; only the dice numbers were removed.

## Limitations

- The checker is an estimate. Its dictionaries are small (a few hundred common passwords, names and words, plus the EFF list), so an unusual dictionary word can be rated higher than it deserves, and it cannot know whether a password has appeared in a data breach.
- Crack times depend entirely on the stated guessing rates. Real attackers may be faster or slower, and a password that is reused, phished or stored in plain text can be lost whatever its strength.
- The passphrase entropy figure is an upper bound in two rare cases: four words in the EFF list contain a hyphen, and with no separator some word pairs can be read two ways. The difference is a tiny fraction of a bit.
- Clipboard auto-clear depends on the browser. Chromium browsers clear on time while the tab is active. Firefox and Safari only allow a clipboard write straight after a click or key press, so there the clipboard is cleared on the next interaction with the page. Clipboard history tools (such as the one in Windows) keep their own copies, which a web page cannot remove.
- Passwords in a downloaded `.csv` are written exactly as generated. A spreadsheet may treat one that starts with `=`, `+`, `-` or `@` as a formula; import the column as text.
- The browser, its extensions and the operating system are trusted. A malicious extension that can read page content can read anything shown on screen.
