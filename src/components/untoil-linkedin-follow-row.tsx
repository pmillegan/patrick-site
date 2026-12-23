import Image from "next/image";
import QuestLink from "@/components/quest-link";

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
      <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M8.34 18.34V10.82H5.84V18.34H8.34M7.09 9.79A1.45 1.45 0 1 0 7.09 6.89A1.45 1.45 0 1 0 7.09 9.79M18.34 18.34V14.22C18.34 12 17.14 10.66 15.35 10.66C13.9 10.66 13.26 11.46 12.89 12.02V10.82H10.39V18.34H12.89V14.17C12.89 13.07 13.1 12 14.47 12C15.82 12 15.84 13.26 15.84 14.24V18.34H18.34Z" />
    </svg>
  );
}

function UntoilMark() {
  return (
    <Image
      src="/untoil-logo.png"
      alt=""
      width={16}
      height={16}
      className="size-4 shrink-0 rounded-[4px] rounded-br-none dark:invert"
    />
  );
}

export default function UntoilLinkedInFollowRow() {
  return (
    <div className="space-y-1.5">
      <QuestLink href="https://www.linkedin.com/company/untoil" action="Follow">
        <span className="text-accent"><LinkedInIcon /></span>
        company/untoil
      </QuestLink>
      <QuestLink href="https://untoil.com" action="Visit">
        <UntoilMark />
        Visit Untoil
      </QuestLink>
    </div>
  );
}
