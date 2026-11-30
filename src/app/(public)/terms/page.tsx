import type { Metadata } from "next";

import { DocumentView } from "@/components/content/document-view";
import { TERMS } from "@/content/documents";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: TERMS.title, description: TERMS.summary, path: "/terms" });

export default function Page() {
  return <DocumentView doc={TERMS} />;
}
