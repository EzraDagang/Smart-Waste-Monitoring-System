// src/services/authService.ts
import { supabase } from '../config/supabaseClient';

export const loginUser = async (email: string, password: string) => {
    // 1. Authenticate the user with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
    });

    if (authError) throw new Error(authError.message);
    if (!authData.user) throw new Error('Login failed');

    // 2. Fetch their role from your secure public.user_roles table
    const { data: roleData, error: roleError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('id', authData.user.id)
        .single();

    if (roleError) throw new Error('Could not fetch user role. Contact Admin.');

    return {
        user: authData.user,
        role: roleData.role, // Will be 'super_admin', 'admin', or 'ptj'
    };
};

export const getAuthHeaders = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;

    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };
};