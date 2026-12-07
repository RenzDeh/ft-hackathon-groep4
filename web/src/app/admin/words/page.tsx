import type { Metadata } from "next";
import { WordsView } from "./WordsView";

export const metadata: Metadata = { title: "Words" };

export default function WordsPage() {
  return <WordsView />;
}
