import { Users } from "lucide-react";
import Link from "next/link";

import { UserAvatar } from "@/components/shared/avatars";
import { EmptyState } from "@/components/shared/empty-state";

import type { PersonRow } from "../queries";
import { PersonFollowButton } from "./person-follow-button";

export function PeopleList({ people, followed, viewerId, empty }: { people: PersonRow[]; followed: Set<string>; viewerId?: string; empty: string }) {
  if (!people.length) return <EmptyState icon={Users} title={empty} description="Follow people to see their posts and updates." />;
  return (
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3 p-3">
          <Link href={`/people/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <UserAvatar name={p.display_name} path={p.avatar_path} className="size-11" />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{p.display_name}</span>
              {p.bio ? <span className="block truncate text-sm text-muted-foreground">{p.bio}</span> : null}
            </span>
          </Link>
          {viewerId && viewerId !== p.id ? (
            <PersonFollowButton size="sm" personId={p.id} name={p.display_name} following={followed.has(p.id)} signedIn />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
