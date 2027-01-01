"use client";

import Link from "next/link";
import { useState, type CSSProperties, type SyntheticEvent } from "react";
import Logo from "../create/logo";
import styles from "./home.module.css";

const REPO = "https://github.com/aryynx/toji-kit";
const LINKS = [
  ["Docs", `${REPO}#readme`],
  ["GitHub", REPO],
];

export default function Navbar({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  // The highlight slides to whichever link has the mouse or the keyboard.
  const [spot, setSpot] = useState({ x: 0, width: 0, shown: false });
  const point = (e: SyntheticEvent<HTMLElement>) =>
    setSpot({ x: e.currentTarget.offsetLeft, width: e.currentTarget.offsetWidth, shown: true });
  const hide = () => setSpot((s) => ({ ...s, shown: false }));
  const spotStyle: CSSProperties = { transform: `translateX(${spot.x}px)`, width: spot.width, opacity: spot.shown ? 1 : 0 };

  return (
    <header className={styles.bar}>
      <Link href="/" className={styles.brand}>
        <Logo className={styles.mark} />
        tojikit
      </Link>
      <nav className={styles.links} onPointerLeave={hide} onBlur={hide}>
        <span className={styles.spot} style={spotStyle} aria-hidden="true" />
        {LINKS.map(([label, href]) => (
          <a key={label} href={href} onPointerEnter={point} onFocus={point}>
            {label}
          </a>
        ))}
      </nav>
      <button type="button" className={styles.theme} onClick={onToggle} aria-label={dark ? "Use light theme" : "Use dark theme"}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
        </svg>
      </button>
    </header>
  );
}
