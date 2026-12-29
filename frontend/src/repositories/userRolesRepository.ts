import { supabase } from '../config/supabaseClient';

export function getRoleById(userId: string) {
    return supabase.from('user_roles').select('role').eq('id', userId).single();
}
