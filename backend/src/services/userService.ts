import { supabaseAdmin } from '../config/supabase.js';
import type { UserProvisioningPayload, UserResponse, UserUpdatePayload } from '../models/userModel.js';

export const provisionUser = async (payload: Required<UserProvisioningPayload>): Promise<UserResponse> => {
    const { email, password, role } = payload;

    // 1. Create the user in Supabase Auth via the Admin API
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: email,
        password: password,
        email_confirm: true,
        user_metadata: { requires_password_change: true }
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

export const getAllUsers = async (): Promise<UserResponse[]> => {
    const { data, error } = await supabaseAdmin
        .from('user_roles')
        .select('id, email, role');

    if (error) throw error;
    return data || [];
};

export const updateUser = async (id: string | string[], payload: UserUpdatePayload): Promise<UserResponse> => {
    const { email, role } = payload;

    // 1. Update Auth if email is provided
    if (email) {
        const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(<string>id, { email });
        if (authError) throw authError;
    }

    // 2. Update user_roles table
    const updateData: any = {};
    if (email) updateData.email = email;
    if (role) updateData.role = role;

    const { data: dbData, error: dbError } = await supabaseAdmin
        .from('user_roles')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

    if (dbError) throw dbError;

    return {
        id: dbData.id,
        email: dbData.email,
        role: dbData.role
    };
};

export const deleteUser = async (id: string | string[]): Promise<void> => {
    // 1. Delete from Auth (this usually triggers cascaded delete if RLS/Triggers are set, 
    // but in Supabase it's safer to delete both manually or rely on Auth delete)
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(<string>id);
    if (authError) throw authError;

    // 2. Explicitly delete from user_roles just in case
    const { error: dbError } = await supabaseAdmin
        .from('user_roles')
        .delete()
        .eq('id', id);

    if (dbError) throw dbError;
};
