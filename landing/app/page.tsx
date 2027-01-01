import type { Metadata } from "next";
import Hero from "./home/hero";

export const metadata: Metadata = {
  title: "tojikit · Cut the boilerplate, keep the code",
  description: "Coming soon: an open-source CLI that writes a working backend with login and a database.",
};

export default function Home() {
  return <Hero />;
}
