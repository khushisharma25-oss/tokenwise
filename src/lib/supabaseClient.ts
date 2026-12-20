import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Frontend-safe Supabase configuration using ONLY publishable environment variables.
 * NEVER add service_role keys, Resend keys, or LLM provider keys to browser code.
 */
const supabaseUrl =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_URL?.trim()
    : undefined;

const supabaseAnonKey =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
    : undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let cachedClient: SupabaseClient | null = null;

/**
 * Returns a reusable Supabase JavaScript client initialized with VITE_SUPABASE_URL
 * and VITE_SUPABASE_ANON_KEY. Returns null when environment variables are absent
 * (for example, in SSR/unit tests or unconfigured local checkouts) instead of crashing.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }

  return cachedClient;
}

export const supabase = getSupabaseClient();
