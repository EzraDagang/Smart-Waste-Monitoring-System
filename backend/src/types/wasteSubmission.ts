export type SubmissionStatus = 'Pending' | 'Approved' | 'Rejected';

export interface WasteSubmission {
    id: string; // Assuming ID is a string, change to number if needed
    date: string; // ISO format 'YYYY-MM-DD'
    updated_at: Date;

    // Waste metrics in
    wet_waste_mix: number;
    dry_waste_landscape: number;
    food_waste_compost_open_air: number;
    food_waste_anaerobic_digestion: number;
    green_waste_compost_open_air: number;
    textile_waste_recycled_reused: number;
    waste_separated_collected: number;
    used_cooking_oil: number;

    // Composting stats
    aerobic_composting: number;
    anaerobic_composting: number;
    waste_composted: number;
    waste_to_landfill: number;

    // Metadata
    main_disposal_method: string | null;
    main_collection_area: string;
    batch_id?: string | null;
    data_resource: 'Form Submission' | 'Manual Entry' | 'Batch Upload';
    status: SubmissionStatus;
    reviewed_by: string | null;
    submitted_by: string;
}

export type SubmissionDisplayItem = WasteSubmission & {
    is_batch: boolean;
    record_count?: number;
};