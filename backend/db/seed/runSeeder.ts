import { supabaseClient } from '../../src/config/databaseConnection.js';
import { generateWasteDatasetByRange, chunkDataset } from './mockData.js';

const runSeeder = async () => {
    try {
        console.log('⏳ Compiling mock records for chronological range (2020 - 2026)...');
        const rawData = generateWasteDatasetByRange(2020, 2026);

        // Chunking down to 500 records per batch to satisfy plan constraints safely
        const batches = chunkDataset(rawData, 500);
        console.log(`🚀 Ready to push ${rawData.length} rows split across ${batches.length} sequential operations.`);

        for (let i = 0; i < batches.length; i++) {
            console.log(`   Sending batch ${i + 1}/${batches.length} (${batches[i].length} records)...`);

            const { error } = await supabaseClient
                .from('waste_submissions') // Matches your table name in services
                .insert(batches[i]);

            if (error) {
                throw new Error(`Database rejected insert on package batch ${i + 1}: ${error.message}`);
            }
        }

        console.log('✅ Seeding execution pipeline completed cleanly! Your database is fully populated.');
        process.exit(0);

    } catch (error: any) {
        console.error('❌ Critical failure running database seeder engine:', error.message);
        process.exit(1);
    }
};

runSeeder();
