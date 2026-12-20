import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseAdminConfig {
  supabaseUrl?: string;
  serviceRoleKey?: string;
}

/**
 * Creates a server-only Supabase admin client using the service_role key.
 * NEVER import or call this module from frontend (src/) code.
 * Returns null if required server credentials are not configured.
 */
export function createSupabaseAdminClient(
  config: SupabaseAdminConfig
): SupabaseClient | null {
  const url = config.supabaseUrl?.trim();
  const key = config.serviceRoleKey?.trim();

  if (!url || !key) {
    return null;
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
