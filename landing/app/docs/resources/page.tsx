import type { Metadata } from "next";
import Code from "../code";
import styles from "../docs.module.css";
import Table from "../table";

export const metadata: Metadata = { title: "Your own data" };

export default function Resources() {
  return (
    <>
      <h1>Your own data</h1>
      <p className={styles.lead}>One command adds routes, database code and tests for a new kind of record.</p>
      <p className={styles.note}>
        Added in 0.4.0. It works for Express and FastAPI.
      </p>

      <h2>Add a resource</h2>
      <p>Run this inside your app, with the name in the singular.</p>
      <Code>{`npx tojikit add resource note title:string body:text done:boolean
# or
uvx tojikit add resource note title:string body:text done:boolean`}</Code>
      <p>Restart the app afterwards. The table or collection is created for you.</p>

      <h2>Field types</h2>
      <Table
        head={["Type", "Holds"]}
        rows={[
          ["`string`", "1 to 200 characters. Used when you give no type"],
          ["`text`", "Up to 5000 characters"],
          ["`number`", "Any finite number"],
          ["`boolean`", "`true` or `false`"],
          ["`string?`", "An optional string; omit it or send null"],
          ["`choice:lead,won,lost`", "One of the listed values"],
          ["`ref:company`", "An optional link to a company owned by the same user"],
        ]}
      />
      <p>Fields are required unless optional or a reference. Add the target resource before adding a reference to it.</p>

      <h2>Routes</h2>
      <Table
        head={["Route", "Does"]}
        rows={[
          ["`GET /notes`", "Lists up to 100, newest first. Pass `limit` and use `next` as the next page’s `after`."],
          ["`POST /notes`", "Creates one"],
          ["`GET /notes/:id`", "Reads one"],
          ["`PATCH /notes/:id`", "Changes the fields you send"],
          ["`DELETE /notes/:id`", "Deletes one"],
        ]}
      />
      <p>
        Every route needs a logged-in user, who sees and changes only their own records. Someone else&apos;s record answers
        404. Requests that change data also need the <code>x-csrf-protection</code> header.
      </p>

      <h2>GraphQL for the Express/PostgreSQL CRM</h2>
      <p>The CRM preset exposes its four resources through REST and GraphQL. Sign in through REST, then send the same cookie
        and <code>x-csrf-protection: 1</code> header with a JSON POST to <code>/graphql</code>.</p>
      <Code title="Request body">{`{"query":"{ companies(limit: 5) { companies { id name } next } }"}`}</Code>
      <p>GraphQL mutations change the same records as REST. Other presets, and custom resources added later, do not automatically get a GraphQL schema.</p>

      <h2>Make it yours</h2>
      <p>
        The rules are in the resource&apos;s service file, the checks on input in its validator, and the queries in its
        repository. It is ordinary code in your app, so change anything.
      </p>
    </>
  );
}
