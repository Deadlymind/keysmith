import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  ClipboardX,
  Dices,
  EyeOff,
  Gauge,
  Hash,
  History,
  Keyboard,
  KeyRound,
  ListPlus,
  Lock,
  MessageSquareText,
  Scale,
  ShieldCheck,
  ShieldQuestion,
  SlidersHorizontal,
  Timer,
  WifiOff,
} from "lucide-react";
import { HeroGenerator } from "@/components/landing/hero-generator";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { ALL_SYMBOLS, planPassphrase, planPassword, planPin, type Plan } from "@/lib/keysmith/generate";
import { ExampleBits, ExampleDuration } from "@/components/landing/example-values";
import { crackEstimates, rateBits } from "@/lib/keysmith/strength";
import { siteConfig } from "@/lib/site";

const features = [
  { icon: SlidersHorizontal, title: "Random passwords, your rules", text: "4 to 128 characters. Choose letters, digits and symbols, type your own symbol set, and drop look-alike characters." },
  { icon: MessageSquareText, title: "Passphrases", text: "3 to 12 words from the EFF large word list, with your choice of separator, capitals, and an optional digit and symbol." },
  { icon: Hash, title: "PINs", text: "3 to 32 digits, with obvious ones such as 0000 and 1234 skipped." },
  { icon: BookOpenText, title: "Pronounceable", text: "Alternating consonants and vowels you can read out over the phone." },
  { icon: Gauge, title: "Exact entropy", text: "Bits of entropy worked out from the settings themselves, including the effect of every rule." },
  { icon: Timer, title: "Time to crack", text: "Estimates for three stated attackers, from a throttled login form to a GPU rig on a leaked database." },
  { icon: ShieldQuestion, title: "Check a password", text: "A local, pattern-aware estimate that spots words, names, keyboard runs, sequences, repeats and dates." },
  { icon: ListPlus, title: "Bulk generation", text: "Up to 500 at once. Copy the list or download it as .txt or .csv." },
  { icon: ClipboardX, title: "Clipboard auto-clear", text: "Empty the clipboard 15 seconds to 2 minutes after copying, with a countdown you can cancel." },
  { icon: EyeOff, title: "Show and hide", text: "Mask the password on screen when someone is looking over your shoulder." },
  { icon: Keyboard, title: "Keyboard friendly", text: "Press R for a new password and C to copy. Every control works without a mouse." },
  { icon: History, title: "Nothing kept", text: "Only your settings are remembered. Session history stays in memory and can be cleared with one click." },
];

const steps = [
  {
    icon: Dices,
    title: "Secure random numbers",
    text: "Every choice starts with crypto.getRandomValues, the cryptographic generator built into your browser. Math.random is never used.",
  },
  {
    icon: Scale,
    title: "No bias",
    text: "Turning a random number into one of 94 characters with a plain remainder favours some of them. Keysmith uses rejection sampling, so every character and word is exactly equally likely.",
  },
  {
    icon: Lock,
    title: "Rules without shortcuts",
    text: "When you ask for at least one of each set, candidates that miss a set are thrown away and drawn again. Nothing is forced into a fixed position, so no pattern is added.",
  },
];

const allSets = { lower: true, upper: true, digits: true, symbols: true, symbolSet: ALL_SYMBOLS, excludeLookalikes: false, requireEach: false, noRepeats: false };
const phrase = { separator: "-", capitalisation: "lower", addNumber: false, addSymbol: false } as const;

/** Worked examples for the comparison table, computed with the same code the generator uses. */
const examples: { name: string; plan: Plan }[] = [
  { name: "4-digit PIN", plan: planPin({ length: 4, avoidObvious: false }) },
  { name: "8 lowercase letters", plan: planPassword({ ...allSets, upper: false, digits: false, symbols: false, length: 8 }) },
  { name: "8 characters, all sets", plan: planPassword({ ...allSets, length: 8 }) },
  { name: "4-word passphrase", plan: planPassphrase({ ...phrase, words: 4 }) },
  { name: "12 characters, all sets", plan: planPassword({ ...allSets, length: 12 }) },
  { name: "6-word passphrase", plan: planPassphrase({ ...phrase, words: 6 }) },
  { name: "16 characters, all sets", plan: planPassword({ ...allSets, length: 16 }) },
  { name: "20 characters, all sets", plan: planPassword({ ...allSets, length: 20 }) },
];

const rows = examples.flatMap(({ name, plan }) => {
  if (!plan.ok) return [];
  const [, slow, fast] = crackEstimates(plan.bits);
  return [{ name, bits: plan.bits, rating: rateBits(plan.bits), slow: slow.log10Seconds, fast: fast.log10Seconds }];
});

const RATING_TONE: Record<string, string> = {
  "very-weak": "bg-red-500/15 text-red-800 dark:text-red-200",
  weak: "bg-orange-500/15 text-orange-800 dark:text-orange-200",
  fair: "bg-amber-500/20 text-amber-900 dark:text-amber-100",
  strong: "bg-lime-500/20 text-lime-900 dark:text-lime-100",
  excellent: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "SecurityApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: features.map((f) => f.title),
};

const brandButton = "h-11 bg-brand px-5 text-base text-brand-foreground hover:bg-brand/85";

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:pt-24">
          <div className="space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
              <ShieldCheck className="size-3.5 text-brand-ink" /> Free · No sign-up · Nothing leaves your device
            </div>
            <h1 className="text-4xl leading-[1.04] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Passwords cut to order, <span className="text-brand-ink">never copied.</span>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              Keysmith makes random passwords, passphrases and PINs right in your browser, and shows exactly how strong each one is: bits of entropy and how
              long it would take to crack.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className={brandButton}>
                <Link href="/generator/">
                  <KeyRound /> Open the generator
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <Link href="/generator/?tab=check">Check a password</Link>
              </Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Dices className="size-4" /> Cryptographic randomness
              </li>
              <li className="flex items-center gap-1.5">
                <WifiOff className="size-4" /> Works offline
              </li>
              <li className="flex items-center gap-1.5">
                <EyeOff className="size-4" /> No tracking
              </li>
            </ul>
          </div>
          <div className="rounded-3xl border bg-background/70 p-3 shadow-xl shadow-black/5 backdrop-blur-sm dark:shadow-black/40">
            <HeroGenerator />
          </div>
        </div>
      </section>

      {/* Strength table */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.5fr] lg:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Strength you can measure</h2>
            <p className="mt-3 text-muted-foreground">
              A password is as strong as the number of equally likely possibilities behind it. Keysmith calculates that number from your settings and turns it
              into time: how long an attacker would need, on average, to find it.
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              Slow hash: 10,000 guesses a second against bcrypt, scrypt or Argon2. Fast hash: 100 billion guesses a second against MD5, SHA-1 or NTLM. Both
              assume the attacker has a stolen password database and knows how the password was made.
            </p>
          </div>
          <div className="min-w-0 overflow-x-auto rounded-2xl border bg-card shadow-sm">
            <table className="w-full min-w-[34rem] text-start text-sm">
              <caption className="sr-only">Entropy and average time to crack for typical generated secrets</caption>
              <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Generated secret</th>
                  <th scope="col" className="px-3 py-2.5 text-end font-medium">Bits</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Rating</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Offline, slow hash</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Offline, fast hash</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.name}>
                    <th scope="row" className="px-4 py-2.5 font-medium">{row.name}</th>
                    <td className="px-3 py-2.5 text-end font-mono tabular"><ExampleBits bits={row.bits} /></td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${RATING_TONE[row.rating.id]}`}>{row.rating.label}</span>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground"><ExampleDuration secondsLog={row.slow} /></td>
                    <td className="px-4 py-2.5 text-muted-foreground"><ExampleDuration secondsLog={row.fast} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-brand-ink">Features</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Everything a password generator should do</h2>
            <p className="mt-3 text-lg text-muted-foreground">And nothing it should not: no account, no upload, no tracking.</p>
          </div>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="bg-card p-6">
                <div className="flex size-10 items-center justify-center rounded-xl bg-brand-soft">
                  <f.icon className="size-5 text-brand-ink" />
                </div>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Randomness */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-brand-ink">How it works</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Randomness done properly</h2>
          </div>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl border bg-card p-6">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-full bg-brand font-heading text-sm font-bold text-brand-foreground">{i + 1}</span>
                  <s.icon className="size-5 text-brand-ink" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* FAQ preview */}
      <section>
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-3xl font-bold tracking-tight">Common questions</h2>
            <Link href="/faq/" className="flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
              All questions <ArrowRight className="size-4" />
            </Link>
          </div>
          <dl className="mt-8 grid gap-6 md:grid-cols-2">
            {faqs.slice(1, 5).map((f) => (
              <div key={f.q} className="rounded-2xl border p-6">
                <dt className="font-semibold">{f.q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-[#1b2130] px-6 py-14 text-center text-white sm:px-12">
          <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight text-balance sm:text-4xl">One strong password for every account</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/70">Generate it here, store it in a password manager, and never reuse one again.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="h-11 bg-[#f2bd3c] px-5 text-base text-[#2a2008] hover:bg-[#f2bd3c]/85">
              <Link href="/generator/">
                <KeyRound /> Generate a password
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 border-white/25 bg-transparent px-5 text-base text-white hover:bg-white/10 hover:text-white dark:border-white/25 dark:bg-transparent dark:hover:bg-white/10">
              <Link href="/privacy/">Read the privacy policy</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
