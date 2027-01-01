import type { Metadata } from "next";
import Shell from "./shell";

export const metadata: Metadata = {
  title: { default: "Docs · tojikit", template: "%s · tojikit docs" },
  description: "How to create, configure and run a backend with tojikit.",
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
