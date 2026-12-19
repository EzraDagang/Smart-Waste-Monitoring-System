import { User } from '@supabase/supabase-js';

declare global {
    namespace Express {
        interface Request {
            user?: User;
            staffRole?: 'admin' | 'super_admin';
        }
    }
}
