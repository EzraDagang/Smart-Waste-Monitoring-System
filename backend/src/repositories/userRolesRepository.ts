import { and, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db, supabaseClient } from '../config/databaseConnection.js';
import { userRoles } from '../db/schema.js';
import type { UserProvisioningPayload, UserUpdatePayload } from '../models/userModel.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

class UserRolesRepository {
    getRoleById(id: string) {
        return supabaseClient.from('user_roles').select('role').eq('id', id).single();
    }

    async getByIds(ids: string[], executor: typeof db | Transaction = db) {
        if (!ids.length) return [];
        return executor.select({ id: userRoles.id, email: userRoles.email, role: userRoles.role })
            .from(userRoles).where(inArray(userRoles.id, ids));
    }

    searchPtjUsers(query: string) {
        const users = db.select({ id: userRoles.id, email: userRoles.email })
            .from(userRoles)
            .where(and(eq(userRoles.role, 'ptj'), query ? or(
                ilike(userRoles.email, `%${query}%`),
                sql`${userRoles.id}::text ILIKE ${`%${query}%`}`,
            ) : undefined))
            .orderBy(userRoles.email);
        return query ? users.limit(20) : users;
    }
    insertRole(id: string, email: string, role: UserProvisioningPayload['role']) {
        return supabaseClient.from('user_roles').insert([{ id, email, role }]);
    }

    listRoles() {
        return supabaseClient.from('user_roles').select('id, email, role');
    }

    updateRole(id: string | string[], updateData: UserUpdatePayload) {
        return supabaseClient.from('user_roles').update(updateData).eq('id', id).select().single();
    }

    deleteRole(id: string | string[]) {
        return supabaseClient.from('user_roles').delete().eq('id', id);
    }
}

export default new UserRolesRepository();
