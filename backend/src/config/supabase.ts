// src/config/supabase.ts
import {createClient} from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL as string;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY as string;
console.log("url: " + supabaseUrl)
console.log("key: " + supabaseSecretKey);
// Initialize the client with the Secret Key for administrative tasks
export const supabaseAdmin = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false // The server does not need to maintain a persistent user session
    }
});