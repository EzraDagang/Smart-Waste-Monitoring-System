// src/services/authService.ts
import { supabase } from '../config/supabaseClient';
import { getRoleById } from '../repositories/userRolesRepository';

export const loginUser = async (email: string, password: string) => {
    // 1. Authenticate the user with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
    });

    if (authError) throw new Error(authError.message);
    if (!authData.user) throw new Error('Login failed');

    // 2. Fetch their role from your secure public.user_roles table
    const { data: roleData, error: roleError } = await getRoleById(authData.user.id);

    if (roleError) throw new Error('Could not fetch user role. Contact Admin.');

    return {
        user: authData.user,
        role: roleData.role, // Will be 'super_admin', 'admin', or 'ptj'
    };
};

