"use client";

import { useState } from "react";
import type { Target } from "@/lib/backend";
import type { Table } from "@/lib/database";
import styles from "./create.module.css";

export default function Database({ target }: { target: Target }) {
  const [tables, setTables] = useState<Table[]>();
  const [problem, setProblem] = useState("");

  async function load() {
    setProblem("");
    try {
      const response = await fetch(`/api/data/${target}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      setTables(data.tables);
    } catch (error) {
      setTables(undefined);
      setProblem(error instanceof Error ? error.message : "Something failed.");
    }
  }

  return (
    <section className={styles.card}>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={load}>
          {tables ? "Refresh" : "Show stored data"}
        </button>
      </div>
      <p className={styles.muted}>
        The newest 10 rows of each. Passwords, session tokens and reset codes are only stored as hashes.
      </p>
      {problem && (
        <p role="alert" className={styles.bad}>
          {problem}
        </p>
      )}
      {tables?.map((table) => {
        const columns = [...new Set(table.rows.flatMap((row) => Object.keys(row)))];
        return (
          <div key={table.name}>
            <h2>
              {table.name} <small>{table.rows.length}</small>
            </h2>
            {table.rows.length > 0 && (
              <div className={styles.scroll} tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      {columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, index) => (
                      <tr key={index}>
                        {columns.map((column) => (
                          <td key={column}>{row[column]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
