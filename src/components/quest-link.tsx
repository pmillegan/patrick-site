"use client";

import { useState, type ReactNode } from "react";

export default function QuestLink({
  href,
  action,
  children,
}: {
  href: string;
  action: "Visit" | "Follow";
  children: ReactNode;
}) {
  const [clicked, setClicked] = useState(false);

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={() => setClicked(true)}
      className="checklist-row"
    >
      <span className="inline-flex items-center gap-2">{children}</span>
      <span className="checklist-action" data-done={clicked || undefined}>
        {clicked ? "✓ Done" : action}
      </span>
    </a>
  );
}
