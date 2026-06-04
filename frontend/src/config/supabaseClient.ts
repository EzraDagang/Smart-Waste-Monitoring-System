// src/config/supabaseClient.ts
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// This client automatically manages browser sessions and local storage
export const supabase = createClient(supabaseUrl, supabasePublishKey);