import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fagjbhhmbpdsmoyjcood.supabase.co";
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_9akcQKdMBZYFvwCbNvnW-A_n0rYOudi";

export const supabase = createClient(supabaseUrl, supabasePublishableKey);
