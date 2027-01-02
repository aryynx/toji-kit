import type { Metadata } from "next";
import Code from "../code";
import styles from "../docs.module.css";
import Table from "../table";

export const metadata: Metadata = { title: "Install and options" };

export default function Install() {
  return (
    <>
      <h1>Install and options</h1>
      <p className={styles.lead}>Run it without installing, with whichever tool you already use.</p>

      <h2>Create an app</h2>
      <Code title="npm, pnpm, yarn, bun">{`npm create tojikit
pnpm create tojikit
yarn create tojikit
bun create tojikit`}</Code>
      <Code title="npx">{`npx tojikit`}</Code>
      <Code title="uv">{`uvx tojikit`}</Code>
      <Code title="pip">{`pip install tojikit
tojikit`}</Code>

      <h2>What you need</h2>
      <ul>
        <li>To run the command: Node.js 22.12 or newer, or Python 3.10 or newer.</li>
        <li>To run an Express app: Node.js 24.7 or newer.</li>
        <li>
          To run a FastAPI app: Python 3.12 or newer and <a href="https://docs.astral.sh/uv/">uv</a>.
        </li>
        <li>Docker, or your own PostgreSQL or MongoDB.</li>
      </ul>

      <h2>Questions it asks</h2>
      <ol>
        <li>Project name (the folder to create).</li>
        <li>What you are building: authentication only, or a CRM with login and linked records.</li>
        <li>Framework: Express or FastAPI.</li>
        <li>Database: PostgreSQL or MongoDB.</li>
        <li>Login methods. Space picks, Enter confirms.</li>
      </ol>
      <p>An existing folder is never overwritten.</p>

      <h2>Flags</h2>
      <p>Anything you pass is not asked again.</p>
      <Code>{`npx tojikit my-app --framework fastapi --database mongodb --auth email-password,google
npx tojikit my-app --yes`}</Code>
      <Table
        head={["Flag", "Values", "Default"]}
        rows={[
          ["`[name]`", "Folder to create", "`my-app`"],
          ["`--type`", "`auth`, `crm`", "`auth`"],
          ["`--framework`", "`express`, `fastapi`", "`express`"],
          ["`--database`", "`postgres`, `mongodb`", "`postgres`"],
          ["`--auth`", "Any of `email-password`, `google`, `magic-link`, separated by commas", "`email-password`"],
          ["`-y`, `--yes`", "Ask nothing and use the defaults", "off"],
          ["`-V`, `--version`", "Print the version", ""],
        ]}
      />
      <p>
        Without a terminal to ask in (in a script or CI), the defaults are used. With <code>npm create</code>, put{" "}
        <code>--</code> before the flags so npm passes them on.
      </p>

      <h2>From the repository</h2>
      <Code>{`git clone https://github.com/aryynx/toji-kit.git
cd toji-kit
pnpm install
pnpm generate --framework express --database postgres
pnpm generate --type crm --framework fastapi --database mongodb --out ./sales`}</Code>
      <p>
        The first example creates <code>.generated/express-postgres/</code>. The second creates a CRM in <code>sales/</code>.
      </p>
    </>
  );
}
