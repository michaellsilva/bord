import type { Metadata } from "next";
import ModulePlaceholder from "@/components/panel/module-placeholder";

export const metadata: Metadata = { title: "Gmail" };

export default function GmailPage() {
  return <ModulePlaceholder moduleId="gmail" />;
}
