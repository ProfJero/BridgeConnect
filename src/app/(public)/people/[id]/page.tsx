import { CalendarDays, MapPin, MessageSquareText, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { UserAvatar } from "@/components/shared/avatars";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/page-header";
import { ShareButton } from "@/components/widgets/share-button";
import { Button } from "@/components/ui/button";
import { PostCard } from "@/features/community/components/post-card";
import { getMyReactions, getPolls, listFeed } from "@/features/community/queries";
import { PersonFollowButton } from "@/features/people/components/person-follow-button";
import { getPerson, isFollowingPerson } from "@/features/people/queries";
import { getViewer } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { uuidParam } from "@/lib/search-params";
import { pageMetadata } from "@/lib/seo";
import { publicMediaUrl } from "@/lib/storage";

export async function generateMetadata({ params }: PageProps<"/people/[id]">): Promise<Metadata> {
  const id = uuidParam((await params).id);
  const person = id ? await getPerson(id) : null;
  if (!person) return { title: "Person not found", robots: { index: false } };
  return { ...pageMetadata({ title: person.display_name, description: person.bio ?? `${person.display_name} on BridgeConnect`, path: `/people/${person.id}` }), robots: { index: false, follow: true } };
}

export default async function PersonPage({ params }: PageProps<"/people/[id]">) {
  const id = uuidParam((await params).id);
  if (!id) notFound();
  const [person, viewer] = await Promise.all([getPerson(id), getViewer()]);
  if (!person) notFound();
  const isMe = viewer?.id === person.id;
  const [following, posts] = await Promise.all([isFollowingPerson(person.id, viewer?.id), listFeed({ authorId: person.id, pageSize: 10 })]);
  const [reactions, polls] = await Promise.all([getMyReactions(posts.items.map((p) => p.id), viewer?.id), getPolls(posts.items, viewer?.id)]);
  const cover = publicMediaUrl(person.cover_path, 1200);
  const counts = [
    { label: "Followers", value: person.follower_count, href: `/people/${person.id}/followers` },
    { label: "Following", value: person.following_count, href: `/people/${person.id}/following` },
    { label: "Posts", value: posts.total ?? posts.items.length, href: `#posts` },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className="-mx-4 overflow-hidden bg-card sm:mx-0 sm:rounded-3xl sm:border sm:shadow-xs">
        <div className="relative h-36 bg-gradient-to-br from-hero-1 via-hero-2 to-hero-3 sm:h-44">
          {cover ? <Image src={cover} alt="" fill priority sizes="(min-width: 768px) 700px, 100vw" className="object-cover" /> : null}
        </div>
        <div className="space-y-3 px-4 pb-5 sm:px-6">
          <div className="-mt-12 flex items-end justify-between gap-3">
            <UserAvatar name={person.display_name} path={person.avatar_path} className="size-24 border-4 border-card bg-card text-xl shadow-md" />
            <div className="flex flex-wrap justify-end gap-2 pb-1">
              {isMe ? (
                <Button asChild variant="soft" size="sm" className="rounded-full"><Link href="/profile/edit"><Pencil aria-hidden /> Edit profile</Link></Button>
              ) : (
                <PersonFollowButton personId={person.id} name={person.display_name} following={following} signedIn={Boolean(viewer)} />
              )}
            </div>
          </div>
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-extrabold tracking-tight break-words">{person.display_name}</h1>
            {person.username ? <p className="text-sm text-muted-foreground">@{person.username}</p> : null}
            {person.bio ? <p className="text-sm whitespace-pre-line">{person.bio}</p> : null}
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {person.communities?.name ? <span className="inline-flex items-center gap-1"><MapPin aria-hidden className="size-4 text-price" /> {person.communities.name}</span> : null}
              <span className="inline-flex items-center gap-1"><CalendarDays aria-hidden className="size-4" /> Joined {formatDate(person.created_at)}</span>
            </p>
          </div>
          <div className="grid grid-cols-3 divide-x rounded-2xl border bg-background/60 py-2.5">
            {counts.map((c) => (
              <Link key={c.label} href={c.href} className="flex flex-col items-center gap-0.5 rounded-xl hover:bg-accent">
                <span className="text-lg font-extrabold tabular-nums text-heading">{c.value}</span>
                <span className="text-xs text-muted-foreground">{c.label}</span>
              </Link>
            ))}
          </div>
          <ShareButton path={`/people/${person.id}`} title={`${person.display_name} on BridgeConnect`} />
        </div>
      </section>

      <Section title={isMe ? "Your posts" : "Posts"} id="posts">
        {posts.items.length ? (
          <div className="space-y-3">
            {posts.items.map((p) => (
              <PostCard key={p.id} post={p} viewerId={viewer?.id} reacted={reactions.has(p.id)} poll={polls.get(p.id)} linkToDetail />
            ))}
          </div>
        ) : (
          <EmptyState icon={MessageSquareText} title="No posts yet" description={isMe ? "Share something with your community." : `${person.display_name} hasn't posted yet.`} />
        )}
      </Section>
    </div>
  );
}
