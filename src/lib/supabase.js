import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
let demoOverride = false;

export const hasSupabaseCredentials = Boolean(url && key && !url.includes('tu-proyecto') && !key.includes('tu-publishable'));
export const isSupabaseConfigured = () => hasSupabaseCredentials && !demoOverride;
export const enableDemoMode = () => { demoOverride = true; };
export const disableDemoMode = () => { demoOverride = false; };
export const supabase = hasSupabaseCredentials
  ? createClient(url, key, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
      },
    })
  : null;

export const dataMode = () => isSupabaseConfigured() ? 'supabase' : 'demo';
