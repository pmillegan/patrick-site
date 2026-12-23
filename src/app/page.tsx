import type { Metadata } from "next";
import Image from "next/image";
import HomeFollowRows from "@/components/home-follow-rows";
import UntoilLinkedInFollowRow from "@/components/untoil-linkedin-follow-row";
import { defaultSiteDescription, socialMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    absolute: "Patrick Millegan",
  },
  description: defaultSiteDescription,
  alternates: {
    canonical: "/",
  },
  ...socialMetadata("/"),
};

const cardClass = "w-full rounded-2xl border border-rule bg-white/60 p-4 shadow-sm sm:p-6 dark:bg-white/5";

export default function Home() {
  return (
    <main className="site-width space-y-4 pb-8">
      <section className={`${cardClass} grid items-center gap-4 text-center md:grid-cols-[35%_1fr] md:gap-[6%] md:text-left`}>
        <div className="relative mx-auto grid aspect-square w-[min(46vw,12rem)] place-items-center md:w-full">
          <svg
            aria-hidden="true"
            viewBox="0 0 360 360"
            fill="none"
            stroke="currentColor"
            className="absolute inset-0 size-full text-rings"
          >
            {Array.from({ length: 7 }, (_, i) => (
              <circle
                key={i}
                cx={187 - i * 1.2}
                cy={178 + i * 0.4}
                r={137 + i * 7}
                opacity={0.65 - i * 0.085}
              />
            ))}
          </svg>
          <Image
            src="/profile.jpg"
            alt="Portrait of Patrick Millegan"
            width={512}
            height={512}
            sizes="(max-width: 767px) 184px, (max-width: 1155px) 23vw, 261px"
            className="relative h-auto w-[72%] translate-x-[2.7%] -translate-y-[0.8%] rounded-full"
            loading="eager"
            fetchPriority="high"
          />
        </div>
        <div>
          <h1 className="text-[clamp(2.25rem,11vw,4rem)] leading-[1.05] font-bold tracking-[-0.06em] md:text-[min(6.5vw,4.5rem)]">
            Patrick Millegan
          </h1>
          <p className="mt-2 text-xl font-medium tracking-[-0.035em] text-accent sm:text-2xl">
            Founder &amp; CEO of{" "}
            <a
              href="https://untoil.com"
              target="_blank"
              rel="noreferrer"
              className="underline decoration-highlight decoration-[0.28em] underline-offset-[-0.15em] transition-colors [text-decoration-skip-ink:none] hover:decoration-rings dark:decoration-2 dark:underline-offset-4"
            >
              Untoil
            </a>
          </p>
          <p className="mx-auto mt-3 mb-5 text-base leading-relaxed text-pretty text-copy md:mx-0 lg:text-lg">
            👋 Hi, nice to meet you. I&apos;m a product developer in San Mateo, CA
            with 16+ years of hands-on product management experience.
            My work spans Shopify, Keap Athletics, guest lectures at USC Marshall,
            and more.
          </p>
          <HomeFollowRows />
        </div>
      </section>

      <section className={cardClass}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h2 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
            <Image
              src="/untoil-logo.png"
              alt=""
              width={28}
              height={28}
              className="size-7 rounded-lg rounded-br-none dark:invert"
            />
            Untoil
          </h2>
          <p className="flex items-center gap-2.5 text-sm text-muted">
            <span className="size-2 rounded-full bg-[#659830] ring-4 ring-highlight dark:bg-accent" />
            Currently building
          </p>
        </div>
        <p className="mt-3 mb-4 text-base leading-relaxed text-pretty text-copy">
          Untoil&apos;s agents find organizational toil, price what it costs in hours and
          dollars, and surface the most expensive problems so a team knows what to fix
          next.
        </p>
        <UntoilLinkedInFollowRow />
      </section>
    </main>
  );
}
