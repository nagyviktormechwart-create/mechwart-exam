export function publicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Új név: publishable key (sb_publishable_...). A régi anon kulcs is működik átmenetileg.
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Hiányzó Supabase környezeti változók (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).");
  return { url, anon: key };
}
