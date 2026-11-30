import "server-only";

import { createClient } from "@/lib/supabase/server";

export type Person = {
  id: string;
  display_name: string;
  username: string | null;
  avatar_path: string | null;
  cover_path: string | null;
  bio: string | null;
  follower_count: number;
  following_count: number;
  created_at: string;
  communities: { name: string } | null;
};

/** Public card of an active person (RLS hides suspended accounts). */
export async function getPerson(id: string): Promise<Person | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, username, avatar_path, cover_path, bio, follower_count, following_count, created_at, communities(name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as Person | null;
}

export async function isFollowingPerson(followeeId: string, viewerId: string | undefined) {
  if (!viewerId || viewerId === followeeId) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("user_follows")
    .select("followee_id")
    .eq("follower_id", viewerId)
    .eq("followee_id", followeeId)
    .maybeSingle();
  return Boolean(data);
}

export type PersonRow = { id: string; display_name: string; avatar_path: string | null; bio: string | null };

/** People who follow `userId`. */
export async function listPersonFollowers(userId: string): Promise<PersonRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_follows")
    .select("created_at, profiles!user_follows_follower_id_fkey(id, display_name, avatar_path, bio)")
    .eq("followee_id", userId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []).flatMap((r) => (r.profiles ? [r.profiles as PersonRow] : []));
}

/** People `userId` follows. Organisations they follow are listed separately (visible to them only). */
export async function listPersonFollowing(userId: string): Promise<PersonRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_follows")
    .select("created_at, profiles!user_follows_followee_id_fkey(id, display_name, avatar_path, bio)")
    .eq("follower_id", userId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []).flatMap((r) => (r.profiles ? [r.profiles as PersonRow] : []));
}

/** Ids among `ids` that the viewer follows (for list buttons). */
export async function followedAmong(ids: string[], viewerId: string | undefined): Promise<Set<string>> {
  if (!viewerId || !ids.length) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("user_follows").select("followee_id").eq("follower_id", viewerId).in("followee_id", ids);
  return new Set((data ?? []).map((r) => r.followee_id));
}
