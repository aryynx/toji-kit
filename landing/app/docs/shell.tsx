"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import Logo from "../create/logo";
import styles from "./docs.module.css";

const PAGES = [
  ["/docs", "Introduction"],
  ["/docs/install", "Install and options"],
  ["/docs/project", "What you get"],
  ["/docs/configuration", "Configuration"],
  ["/docs/login", "Login and routes"],
  ["/docs/resources", "Your own data"],
  ["/docs/admin", "Admin role"],
  ["/docs/bots", "Bot users"],
  ["/docs/docker", "Docker"],
];

// Light unless the person picked dark. The choice is shared with the home page and /create.
const listeners = new Set<() => void>();
function watchTheme(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const readTheme = () => localStorage.getItem("tojikit-theme") === "dark";

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const dark = useSyncExternalStore(watchTheme, readTheme, () => false);
  const at = PAGES.findIndex(([href]) => href === path);
  const previous = PAGES[at - 1];
  const next = PAGES[at + 1];

  function toggle() {
    localStorage.setItem("tojikit-theme", dark ? "light" : "dark");
    listeners.forEach((listener) => listener());
  }

  return (
    <div className={styles.page} data-theme={dark ? "dark" : "light"}>
      <header className={styles.bar}>
        <Link href="/" className={styles.brand}>
          <Logo className={styles.mark} />
          tojikit
        </Link>
        <a className={styles.github} href="https://github.com/aryynx/toji-kit">
          GitHub
        </a>
        <button type="button" className={styles.theme} onClick={toggle} aria-label={dark ? "Use light theme" : "Use dark theme"}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
          </svg>
        </button>
      </header>
      <div className={styles.columns}>
        <nav className={styles.side} aria-label="Documentation">
          {PAGES.map(([href, label]) => (
            <Link key={href} href={href} aria-current={href === path ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <main className={styles.content}>
          {children}
          <div className={styles.pager}>
            {previous && <Link href={previous[0]}>← {previous[1]}</Link>}
            {next && (
              <Link href={next[0]} className={styles.next}>
                {next[1]} →
              </Link>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
