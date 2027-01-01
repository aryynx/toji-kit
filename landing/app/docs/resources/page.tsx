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
        This is newer than version 0.3.0 on npm and PyPI. It works for Express and FastAPI.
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
        ]}
      />
      <p>Every field is required when a record is created. Names use small letters, digits and underscores.</p>

      <h2>Routes</h2>
      <Table
        head={["Route", "Does"]}
        rows={[
          ["`GET /notes`", "Lists your newest 100"],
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

      <h2>Make it yours</h2>
      <p>
        The rules are in the resource&apos;s service file, the checks on input in its validator, and the queries in its
        repository. It is ordinary code in your app, so change anything.
      </p>
    </>
  );
}
