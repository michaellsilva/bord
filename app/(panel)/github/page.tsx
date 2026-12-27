import type { Metadata } from "next";
import ModulePlaceholder from "@/components/panel/module-placeholder";

export const metadata: Metadata = { title: "GitHub" };

export default function GithubPage() {
  return <ModulePlaceholder moduleId="github" />;
}
