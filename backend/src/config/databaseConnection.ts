// src/config/databaseConnection.ts
import { createClient } from '@supabase/supabase-js';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '../db/schema.js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL as string;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY as string;

// Initialize the Supabase client with the Secret Key for administrative tasks
export const supabaseClient = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false, // The server does not need to maintain a persistent user session
  },
});

// Initialize Drizzle ORM client for type-safe queries and transactions
// Lazy connection: connects on first query, not at import time
const client = postgres(process.env.DATABASE_URL ?? '');
export const db = drizzle(client, { schema });
