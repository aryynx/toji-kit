import type { Metadata } from "next";
import Playground from "./playground";

export const metadata: Metadata = { title: "Try your backend · tojikit" };

export default function CreatePage() {
  return <Playground />;
}
