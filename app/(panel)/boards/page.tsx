import type { Metadata } from "next";
import ModulePlaceholder from "@/components/panel/module-placeholder";

export const metadata: Metadata = { title: "Quadros" };

export default function BoardsPage() {
  return <ModulePlaceholder moduleId="boards" />;
}
