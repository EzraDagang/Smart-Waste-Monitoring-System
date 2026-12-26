import { supabaseClient } from '../config/databaseConnection.js';
import type { SubmissionAnomaly } from '../types/submissionAnomaly.js';

export function insert(anomalyData: Partial<SubmissionAnomaly>) {
    return supabaseClient.from('submission_anomalies').insert([anomalyData]).select().single();
}

export function getAll() {
    return supabaseClient.from('submission_anomalies').select('*').order('created_at', { ascending: false });
}

export function getBySubmissionId(submissionId: string) {
    return supabaseClient
        .from('submission_anomalies')
        .select('*')
        .eq('submission_id', submissionId)
        .order('created_at', { ascending: false });
}

export function getById(id: number) {
    return supabaseClient.from('submission_anomalies').select('*').eq('id', id).single();
}

export function update(id: number, updateData: Partial<SubmissionAnomaly>) {
    return supabaseClient.from('submission_anomalies').update(updateData).eq('id', id).select().single();
}

export function remove(id: number) {
    return supabaseClient.from('submission_anomalies').delete({ count: 'exact' }).eq('id', id);
}
