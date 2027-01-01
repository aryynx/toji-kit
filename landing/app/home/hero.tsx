"use client";

import { useState, useSyncExternalStore } from "react";
import Logo from "../create/logo";
import InkShader from "./ink-shader";
import Navbar from "./navbar";
import styles from "./home.module.css";

// Light unless the person picked dark. The choice is shared with /create.
const listeners = new Set<() => void>();
function watchTheme(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const readTheme = () => localStorage.getItem("tojikit-theme") === "dark";

export default function Hero() {
  const dark = useSyncExternalStore(watchTheme, readTheme, () => false);
  const [cuts, setCuts] = useState(0);

  function toggle() {
    localStorage.setItem("tojikit-theme", dark ? "light" : "dark");
    listeners.forEach((listener) => listener());
  }

  return (
    <div className={styles.page} data-theme={dark ? "dark" : "light"}>
      <InkShader dark={dark} />
      <Navbar dark={dark} onToggle={toggle} />
      <main className={styles.hero}>
        {/* A new key replays the sword cut when the mouse comes back. */}
        <div className={styles.emblem} onPointerEnter={(e) => e.pointerType === "mouse" && setCuts(cuts + 1)}>
          <Logo className={styles.logo} />
          <span key={cuts} className={styles.slash} aria-hidden="true" />
        </div>
        <p className={styles.soon}>Coming soon</p>
        <h1>
          Cut the boilerplate.
          <br />
          Keep the code.
        </h1>
        <p className={styles.sub}>
          tojikit will write a working backend, login and database included, then get out of your way. We&apos;re still
          building it.
        </p>
        <a className={styles.follow} href="https://github.com/aryynx/toji-kit">
          Follow the build on GitHub
        </a>
      </main>
    </div>
  );
}
