import cron from 'node-cron';
import { supabaseAdmin } from './config/supabase.js';

export const setupCleanupCron = () => {
    // Schedule to run every day at midnight
    cron.schedule('0 0 * * *', async () => {
        console.log(`[${new Date().toISOString()}] Starting daily cleanup of recovery data...`);
        
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const { error } = await supabaseAdmin
            .from('waste_submissions_recovery')
            .delete()
            .lt('created_at', thirtyDaysAgo.toISOString());

        if (error) {
            console.error(`[${new Date().toISOString()}] Error cleaning up recovery data:`, error);
        } else {
            console.log(`[${new Date().toISOString()}] Cleanup of recovery data complete.`);
        }
    });
};
