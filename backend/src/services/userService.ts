import { supabaseAdmin } from '../config/supabase.js';
import type { UserProvisioningPayload, UserResponse } from '../models/userModel.js';

export const provisionUser = async (payload: Required<UserProvisioningPayload>): Promise<UserResponse> => {
    const { email, password, role } = payload;

    // 1. Create the user in Supabase Auth via the Admin API
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: email,
        password: password,
        email_confirm: true
    });

    if (authError) throw authError;

    const newUserId = authData.user.id;

    // 2. Map the newly generated Auth UUID to their designated application role
    const { error: dbError } = await supabaseAdmin
        .from('user_roles')
        .insert([
            { id: newUserId, email: email, role: role }
        ]);

    // 3. Transaction Safety Rollback
    if (dbError) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        throw dbError;
    }

    return {
        id: newUserId,
        email,
        role
    };
};
