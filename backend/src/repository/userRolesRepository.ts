import { and, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { userRoles } from '../db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

class UserRolesRepository {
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
}

export default new UserRolesRepository();
