import { and, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { userRoles } from '../db/schema.js';

class UserRolesRepository {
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
