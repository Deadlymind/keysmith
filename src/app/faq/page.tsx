import Link from "next/link";
import { metaOf } from "../meta";
import { subjects } from "./questions";
import "../reading.css";

export const metadata = metaOf(
  "/faq/",
  "FAQ · Keysmith",
  "Answers about Keysmith, the free in-browser password generator: privacy, where the randomness comes from, entropy, crack-time estimates, passphrases, the EFF word list and the local password checker.",
);

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: subjects.flatMap(({ questions }) => questions.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))),
};

export default function FaqPage() {
  return (
    <div className="wide page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="page-head">
        <h1>Frequently asked questions</h1>
        <p>How Keysmith generates passwords, what the strength numbers mean, and what happens to your data.</p>
      </div>
      {subjects.map(({ id, title, questions }) => (
        <section key={id} className="subject" aria-labelledby={id}>
          <h2 id={id}>{title}</h2>
          <div>
            {questions.map(({ q, a }) => (
              <details key={q}>
                <summary>
                  <h3>{q}</h3>
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <p className="page-end">
        <Link href="/generator/" className="tag">
          Open the generator
        </Link>
      </p>
    </div>
  );
}
