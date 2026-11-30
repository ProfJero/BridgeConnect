import type { Metadata } from "next";

import { DocumentView } from "@/components/content/document-view";
import { PRIVACY } from "@/content/documents";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: PRIVACY.title, description: PRIVACY.summary, path: "/privacy" });

export default function Page() {
  return <DocumentView doc={PRIVACY} />;
}
