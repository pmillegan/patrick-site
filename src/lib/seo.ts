import type { Metadata } from "next";

/** Canonical site origin (no trailing slash). */
export const siteUrl = "https://patrickmillegan.com";

/**
 * Primary description for search results and JSON-LD.
 * Kept as one complete thought so Google is less likely to stitch in other page text.
 */
export const defaultSiteDescription =
  "Patrick Millegan is the founder and CEO of Untoil. He is a product developer in San Mateo, CA. His work spans Shopify, Keap Athletics, guest lectures at USC Marshall, and more. Connect to LinkedIn, X, or book time with me.";

const previewImage = {
  url: "/patrick-millegan.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "Patrick Millegan, founder and CEO of Untoil",
};

// Next.js replaces the whole openGraph or twitter object when a page defines it.
export function socialMetadata(
  url?: string,
  title = "Patrick Millegan",
  description = "Founder and CEO of Untoil. Product developer in San Mateo, CA. Explore my work at Shopify, Keap Athletics, and USC Marshall.",
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      siteName: "Patrick Millegan",
      locale: "en_US",
      url,
      title,
      description,
      images: [previewImage],
    },
    twitter: {
      card: "summary_large_image",
      site: "@pmillegan",
      creator: "@pmillegan",
      title,
      description,
      images: [{ url: "/patrick-millegan-x.jpg", alt: previewImage.alt }],
    },
  };
}
