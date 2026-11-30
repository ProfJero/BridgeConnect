import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { PeopleList } from "@/features/people/components/people-list";
import { followedAmong, getPerson, listPersonFollowing } from "@/features/people/queries";
import { getViewer } from "@/lib/auth/session";
import { uuidParam } from "@/lib/search-params";

export const metadata: Metadata = { title: "Following", robots: { index: false } };

export default async function PersonFollowingPage({ params }: PageProps<"/people/[id]/following">) {
  const id = uuidParam((await params).id);
  if (!id) notFound();
  const [person, viewer] = await Promise.all([getPerson(id), getViewer()]);
  if (!person) notFound();
  const people = await listPersonFollowing(person.id);
  const followed = await followedAmong(people.map((p) => p.id), viewer?.id);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader eyebrow={person.display_name} title="Following" description={`${people.length} ${people.length === 1 ? "person" : "people"}`} />
      <PeopleList people={people} followed={followed} viewerId={viewer?.id} empty="Not following anyone yet" />
    </div>
  );
}
