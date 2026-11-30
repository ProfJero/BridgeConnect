import type { Metadata } from "next";

import { DocumentView } from "@/components/content/document-view";
import { GUIDELINES } from "@/content/documents";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: GUIDELINES.title, description: GUIDELINES.summary, path: "/guidelines" });

export default function Page() {
  return <DocumentView doc={GUIDELINES} />;
}
