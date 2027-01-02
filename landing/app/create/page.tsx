import type { Metadata } from "next";
import { Suspense } from "react";
import Playground from "./playground";
import CrmReport from "./crm-report";

export const metadata: Metadata = { title: "Try your backend · tojikit" };

type Props = { searchParams: Promise<{ target?: string; google?: string; page?: string; code?: string; tab?: string }> };

async function FromAddress({ searchParams }: Props) {
  // Set when the person comes back from Google, or from a link in an email.
  const { target, google, page, code, tab } = await searchParams;
  return <Playground returned={{ target, google, page, code }} showChecks={tab === "checks" && !page && !google} crmReport={<CrmReport />} />;
}

export default function CreatePage({ searchParams }: Props) {
  // Reading the address has to wait for the request, so it sits inside Suspense.
  return (
    <Suspense>
      <FromAddress searchParams={searchParams} />
    </Suspense>
  );
}
