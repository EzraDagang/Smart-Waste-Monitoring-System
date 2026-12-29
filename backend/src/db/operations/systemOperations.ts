import { supabaseClient } from '../../config/databaseConnection.js';

export function checkSystemRole() {
    return supabaseClient.rpc('check_system_role');
}
