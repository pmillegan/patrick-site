import type { Metadata, Viewport } from "next";
import YulelogExperience from "@/components/yulelog/yulelog-experience";
import { siteUrl } from "@/lib/seo";

const title = "Yule Log";
const description =
  "A 3D Christmas living room with a burning yule log. Look around the scene, play holiday music, and see how long you have been watching.";
const shareTitle = "Help save Christmas!";
const shareDescription =
  "Play as Rudolph. Rescue Santa, blast through the North Pole, and lead the sleigh in a Christmas Eve dogfight. Can you top the leaderboard?";
const canonicalPath = "/yulelog";
const previewImage = {
  url: "/yulelog/scene.jpg?v=3",
  width: 1200,
  height: 630,
  alt: "Rudolph and the reindeer dodge explosions and fire lasers over a snowy village as a present drops.",
};

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: canonicalPath,
  },
  openGraph: {
    type: "website",
    siteName: "Patrick Millegan",
    locale: "en_US",
    url: canonicalPath,
    title: shareTitle,
    description: shareDescription,
    images: [previewImage],
  },
  twitter: {
    card: "summary_large_image",
    site: "@pmillegan",
    creator: "@pmillegan",
    title: shareTitle,
    description: shareDescription,
    images: [{ url: previewImage.url, alt: previewImage.alt }],
  },
};

export const viewport: Viewport = {
  themeColor: "#090503",
  colorScheme: "dark",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Yule Log",
  url: `${siteUrl}${canonicalPath}`,
  description,
  isAccessibleForFree: true,
  inLanguage: "en",
  author: {
    "@type": "Person",
    name: "Patrick Millegan",
    url: siteUrl,
  },
};

export default function YulelogPage() {
  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#090503]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <h1 className="sr-only">Yule Log</h1>
      <YulelogExperience />
    </main>
  );
}
