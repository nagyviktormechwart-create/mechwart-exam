import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Secret key (service_role jogkör) kliens – kizárólag szerveroldali route-ok/actionök használhatják
 *  (diák-műveletek: belépés, mentés, beadás). Megkerüli az RLS-t, ezért minden
 *  hívás előtt a hívó jogosultságát és a bemenetet kézzel kell ellenőrizni. */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Hiányzó SUPABASE_SECRET_KEY vagy NEXT_PUBLIC_SUPABASE_URL.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
