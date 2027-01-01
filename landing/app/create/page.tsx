import type { Metadata } from "next";
import Playground from "./playground";

export const metadata: Metadata = { title: "Try your backend · tojikit" };

type Props = { searchParams: Promise<{ target?: string; google?: string }> };

export default async function CreatePage({ searchParams }: Props) {
  // Set when the person comes back from Google.
  const { target, google } = await searchParams;
  return <Playground returned={{ target, google }} />;
}
