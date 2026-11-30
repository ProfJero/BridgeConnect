import type { Metadata } from "next";

import { DocumentView } from "@/components/content/document-view";
import { HELP } from "@/content/documents";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: HELP.title, description: HELP.summary, path: "/help" });

export default function Page() {
  return <DocumentView doc={HELP} />;
}
