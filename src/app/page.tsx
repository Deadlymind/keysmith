import { Cabinet } from "@/home/Cabinet";
import { Hero } from "@/home/Hero";
import { Lock } from "@/home/Lock";
import { Notice } from "@/home/Notice";
import { Try } from "@/home/Try";
import { site } from "./meta";
import "@/home/home.css";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: site.name,
  url: site.url,
  description: site.description,
  applicationCategory: "SecurityApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero />
      <Lock />
      <Notice />
      <Try />
      <Cabinet />
    </>
  );
}
