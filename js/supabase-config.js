const SUPABASE_URL = "https://plvxfnjonvobwckwsdiy.supabase.co";

const SUPABASE_KEY = "sb_publishable_t6WeoGLgrHxzEkqxTke6Fw_HZlMcBuY";

export const supabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            storageKey: "sohome-auth-v1",
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false
        }
    }
);
