import type { Metadata, Viewport } from "next";
import YulelogExperience from "@/components/yulelog/yulelog-experience";
import { readChallenge } from "@/lib/solstice-receipts";
import { formatPoints } from "@/lib/solstice-score";
import { siteUrl } from "@/lib/seo";

const title = "Yule Log";
const description =
  "A 3D Christmas living room with a burning yule log. Look around the scene, play holiday music, and see how long you have been watching.";
const shareTitle = "Help save Christmas!";
const shareDescription =
  "Play as Rudolph. Rescue Santa, blast through the North Pole, and lead the sleigh in a Christmas Eve dogfight. Can you top the leaderboard?";
const canonicalPath = "/yulelog";
const previewUrl = `${siteUrl}/yulelog/rescue-santa.jpg`;
const previewImage = {
  url: previewUrl,
  secureUrl: previewUrl,
  type: "image/jpeg",
  width: 1200,
  height: 630,
  alt: "Rudolph blasts the locks off Santa’s cell with a laser as sparks fly across the North Pole detention hall.",
};

type Props = { searchParams: Promise<{ beat?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { beat } = await searchParams;
  const target = readChallenge(beat);
  const headline = target
    ? `I scored ${formatPoints(target)} saving Christmas. Can you beat me?`
    : shareTitle;
  const invitation = target
    ? "Play as Rudolph, rescue Santa and lead the sleigh. Beat my score and send your own challenge!"
    : shareDescription;
  const url = target ? `${canonicalPath}?beat=${beat}` : canonicalPath;
  return {
    title: target ? { absolute: headline } : title,
    description: invitation,
    alternates: {
      canonical: url,
    },
    openGraph: {
      type: "website",
      siteName: "Patrick Millegan",
      locale: "en_US",
      url,
      title: headline,
      description: invitation,
      images: [previewImage],
    },
    twitter: {
      card: "summary_large_image",
      site: "@pmillegan",
      creator: "@pmillegan",
      title: headline,
      description: invitation,
      images: [{ url: previewImage.url, alt: previewImage.alt }],
    },
  };
}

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

export default async function YulelogPage({ searchParams }: Props) {
  const target = readChallenge((await searchParams).beat);
  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#090503]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <h1 className="sr-only">Yule Log</h1>
      <YulelogExperience target={target} />
    </main>
  );
}
