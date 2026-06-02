import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AvailableCategory = {
  id: string;
  name: string;
  slug: string;
};

export async function findAvailableCategory(
  admin: SupabaseClient,
  userId: string,
  slug: string,
) {
  const { data, error } = await admin
    .from("categories")
    .select("id, name, slug, user_id")
    .eq("slug", slug)
    .or(`user_id.is.null,user_id.eq.${userId}`);

  if (error) {
    throw new Error(`Category query failed for slug: ${slug}`);
  }

  const category = (data ?? []).find((item) => item.user_id === userId) ?? data?.[0];

  if (!category) {
    throw new Error(`Category is not available: ${slug}`);
  }

  return {
    id: String(category.id),
    name: String(category.name),
    slug: String(category.slug),
  } satisfies AvailableCategory;
}
