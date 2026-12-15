import type { Metadata } from "next";
import { Workspace } from "@/components/workspace";

export const metadata: Metadata = { title: "Review" };

export default function ReviewPage() {
  return <Workspace />;
}
