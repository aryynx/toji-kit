"use client";

import { useState } from "react";
import styles from "./docs.module.css";

export default function Code({ children, title }: { children: string; title?: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(children).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }

  return (
    <figure className={styles.code}>
      <figcaption>
        <span>{title ?? "Terminal"}</span>
        <button type="button" onClick={copy}>
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </figcaption>
      <pre>
        <code>{children}</code>
      </pre>
    </figure>
  );
}
