import { supabaseClient } from '../config/databaseConnection.js';
import type { UserProvisioningPayload, UserResponse, UserUpdatePayload } from '../models/userModel.js';
import { LogLevels, logService } from "../utils/logger.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("UserService", method, level, message, data)
};

export const provisionUser = async (payload: Required<UserProvisioningPayload>): Promise<UserResponse> => {
    const { email, password, role } = payload;

    // 1. Create the user in Supabase Auth via the Admin API
    const { data: authData, error: authError } = await supabaseClient.auth.admin.createUser({
        email: email,
        password: password,
        email_confirm: true,
        user_metadata: { requires_password_change: true }
    });

    if (authError) {
        log("provisionUser", LogLevels.ERROR, "Failed to create user in Supabase Auth", authError);
        throw authError;
    }

    const newUserId = authData.user.id;

    // 2. Map the newly generated Auth UUID to their designated application role
    const { error: dbError } = await supabaseClient
        .from('user_roles')
        .insert([
            { id: newUserId, email: email, role: role }
        ]);

    // 3. Transaction Safety Rollback
    if (dbError) {
        await supabaseClient.auth.admin.deleteUser(newUserId);
        log("provisionUser", LogLevels.ERROR, "Failed to insert user role, rolled back auth user", dbError);
        throw dbError;
    }

    log("provisionUser", LogLevels.INFO, "User provisioned successfully", { id: newUserId, email, role });

    return {
        id: newUserId,
        email,
        role
    };
};

export const getAllUsers = async (): Promise<UserResponse[]> => {
    const { data, error } = await supabaseClient
        .from('user_roles')
        .select('id, email, role');

    if (error) {
        log("getAllUsers", LogLevels.ERROR, "Failed to fetch users", error);
        throw error;
    }

    log("getAllUsers", LogLevels.DEBUG, "Users fetched successfully", { count: data?.length || 0 });

    return data || [];
};

export const getPtjCount = async (): Promise<number> => {
    const { count, error } = await supabaseClient
        .from('user_roles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'ptj');

    if (error) throw error;
    if (count === null) throw new Error('Failed to count PTJ accounts');

    return count;
};

export const updateUser = async (id: string | string[], payload: UserUpdatePayload): Promise<UserResponse> => {
    const { email, role } = payload;

    // 1. Update Auth if email is provided
    if (email) {
        const { error: authError } = await supabaseClient.auth.admin.updateUserById(<string>id, { email });
        if (authError) {
            log("updateUser", LogLevels.ERROR, "Failed to update user email in Supabase Auth", authError);
            throw authError;
        }
    }

    // 2. Update user_roles table
    const updateData: any = {};
    if (email) updateData.email = email;
    if (role) updateData.role = role;

    const { data: dbData, error: dbError } = await supabaseClient
        .from('user_roles')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

    if (dbError) {
        log("updateUser", LogLevels.ERROR, "Failed to update user in database", dbError);
        throw dbError;
    }

    log("updateUser", LogLevels.INFO, "User updated successfully", { id: dbData.id, email: dbData.email, role: dbData.role });

    return {
        id: dbData.id,
        email: dbData.email,
        role: dbData.role
    };
};

export const deleteUser = async (id: string | string[]): Promise<void> => {
    // 1. Delete from Auth (this usually triggers cascaded delete if RLS/Triggers are set,
    // but in Supabase it's safer to delete both manually or rely on Auth delete)
    const { error: authError } = await supabaseClient.auth.admin.deleteUser(<string>id);
    if (authError) {
        log("deleteUser", LogLevels.ERROR, "Failed to delete user from Supabase Auth", authError);
        throw authError;
    }

    // 2. Explicitly delete from user_roles just in case
    const { error: dbError } = await supabaseClient
        .from('user_roles')
        .delete()
        .eq('id', id);

    if (dbError) {
        log("deleteUser", LogLevels.ERROR, "Failed to delete user from database", dbError);
        throw dbError;
    }

    log("deleteUser", LogLevels.INFO, "User deleted successfully", { id });
};
