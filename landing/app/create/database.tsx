"use client";

import { useState } from "react";
import type { Target } from "@/lib/backend";
import type { Table } from "@/lib/database";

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
    <section className="mt-16">
      <h2 className="text-xl font-semibold">What is in the database</h2>
      <p className="mt-2 text-neutral-600 dark:text-neutral-400">
        The newest 10 entries of each. Passwords, session tokens and reset codes are only ever stored as hashes.
      </p>
      <button
        type="button"
        onClick={load}
        className="mt-6 rounded-lg border border-neutral-300 px-4 py-2.5 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
      >
        {tables ? "Refresh" : "Show stored data"}
      </button>
      {problem && (
        <p role="alert" className="mt-4 text-red-700 dark:text-red-400">
          {problem}
        </p>
      )}
      {tables?.map((table) => (
        <details key={table.name} className="mt-4" open={table.name === "users"}>
          <summary className="cursor-pointer font-medium">
            {table.name} ({table.rows.length})
          </summary>
          {table.rows.map((row, index) => (
            <dl
              key={index}
              className="mt-3 rounded-lg bg-neutral-100 p-4 font-mono text-sm leading-6 dark:bg-neutral-900"
            >
              {Object.entries(row).map(([key, value]) => (
                <div key={key} className="flex gap-3">
                  <dt className="w-32 shrink-0 text-neutral-500">{key}</dt>
                  <dd className="break-all">{value}</dd>
                </div>
              ))}
            </dl>
          ))}
        </details>
      ))}
    </section>
  );
}
