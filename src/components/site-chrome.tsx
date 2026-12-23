import Link from "next/link";
import ThemeModeSelect from "@/components/theme-mode-select";

export default function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-shell flex flex-1 flex-col">
      <header className="site-width py-3 sm:py-4">
        <Link
          href="/"
          aria-label="Patrick Millegan home"
          className="inline-flex items-baseline text-[1.75rem] font-extrabold tracking-[-0.095em]"
        >
          PM<span className="ml-1 size-[0.22em] rounded-full bg-[#85b644] dark:bg-accent" />
        </Link>
      </header>
      {children}
      <footer className="site-width mt-auto flex items-center justify-between gap-3 border-t border-rule py-4 text-sm text-muted">
        <div className="flex gap-4 sm:gap-6">
          <a href="https://linkedin.com/in/pmillegan" target="_blank" rel="noreferrer" className="py-2 hover:text-foreground">
            LinkedIn <span aria-hidden="true">↗</span>
          </a>
          <a href="https://x.com/pmillegan" target="_blank" rel="noreferrer" className="py-2 hover:text-foreground">
            X <span aria-hidden="true">↗</span>
          </a>
        </div>
        <ThemeModeSelect segmented />
      </footer>
    </div>
  );
}
