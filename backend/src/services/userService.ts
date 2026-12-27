import { randomInt } from 'node:crypto';
import { sql, eq } from 'drizzle-orm';
import { userRoles } from '../db/schema.js';
import { ApplicationError } from '../utils/applicationError.js';
import { db, supabaseClient } from '../config/databaseConnection.js';
import type { ProvisionedAccount, UserProvisioningPayload, UserResponse, UserUpdatePayload } from '../models/userModel.js';
import { LogLevels, logService } from "../utils/logger.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("UserService", method, level, message, data)
};

const generateTemporaryPassword = (): string => {
    const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+';
    let password: string;
    do {
        password = Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join('');
    } while (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^a-zA-Z0-9]/.test(password));
    return password;
};

export const provisionUser = async ({ email, role }: UserProvisioningPayload): Promise<ProvisionedAccount> => {
    const password = generateTemporaryPassword();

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
        user: { id: newUserId, email, role },
        temporaryPassword: password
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

const applyUserUpdate = async (id: string | string[], payload: UserUpdatePayload): Promise<UserResponse> => {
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

const removeUser = async (id: string | string[]): Promise<void> => {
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

const superAdminMessages = {
    reassign: 'There must be at least 1 UMZWC Super Admin role in the system. Assign another account as UMZWC Super Admin before reassigning this account role.',
    delete: 'The system must have at least one UMZWC Super Admin. Assign the UMZWC Super Admin role to another account before deleting this account.',
};

async function protectLastSuperAdmin<T>(
    id: string | string[],
    operation: keyof typeof superAdminMessages,
    mutate: () => Promise<T>,
): Promise<T> {
    return db.transaction(async tx => {
        // Serialize removals across API instances until the Supabase write completes.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('user_roles.last_super_admin'))`);
        const admins = await tx.select({ isTarget: sql<boolean>`${userRoles.id} = ${String(id)}::uuid` }).from(userRoles)
            .where(eq(userRoles.role, 'super_admin')).limit(2);
        if (admins.length === 1 && admins[0]?.isTarget) {
            throw new ApplicationError('LAST_SUPER_ADMIN', superAdminMessages[operation], 409);
        }
        return await mutate();
    });
}

export const updateUser = (id: string | string[], payload: UserUpdatePayload) => {
    const update = () => applyUserUpdate(id, payload);
    return payload.role && payload.role !== 'super_admin'
        ? protectLastSuperAdmin(id, 'reassign', update)
        : update();
};

export const deleteUser = (id: string | string[]) =>
    protectLastSuperAdmin(id, 'delete', () => removeUser(id));
