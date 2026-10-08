import { faker } from '@faker-js/faker';
import type { WasteSubmission } from '../../src/types/wasteSubmission.js';

export const generateWasteDatasetByRange = (startYear: number = 2020, endYear: number = 2026): WasteSubmission[] => {
    const dataset: WasteSubmission[] = [];
    const zones = [
        // --- RESIDENTIAL COLLEGES (1 - 12) ---
        '1st Residential College (Kolej Kediaman Tuanku Abdul Rahman)',
        '2nd Residential College (Kolej Kediaman Tuanku Bahiyah)',
        '3rd Residential College (Kolej Kediaman Tuanku Kurshiah)',
        '4th Residential College (Kolej Kediaman Bestari)',
        '5th Residential College (Kolej Kediaman Dayasari)',
        '6th Residential College (Kolej Kediaman Ibnu Sina)',
        '7th Residential College (Kolej Kediaman Za\'ba)',
        '8th Residential College (Kolej Kediaman Kinabalu)',
        '9th Residential College (Kolej Kediaman Tun Syed Zahiruddin)',
        '10th Residential College (Kolej Kediaman Tun Ahmad Zaidi)',
        '11th Residential College (Kolej Kediaman Ungku Aziz)',
        '12th Residential College (Kolej Kediaman Raja Dr. Nazrin Shah)',
        '13th Residential College (KK13)',

        // --- FACULTIES ---
        'Faculty of Computer Science and Information Technology (FCSIT/FSKTM)',
        'Faculty of Engineering',
        'Faculty of Science',
        'Faculty of Medicine',
        'Faculty of Dentistry',
        'Faculty of Pharmacy',
        'Faculty of Law',
        'Faculty of Business and Economics',
        'Faculty of Built Environment',
        'Faculty of Arts and Social Sciences',
        'Faculty of Languages and Linguistics',
        'Faculty of Education',

        // --- ACADEMIES & ACADEMIC CENTRES ---
        'Academy of Islamic Studies',
        'Academy of Malay Studies',
        'Centre for Foundation Studies (PASUM)',
        'Sports and Exercise Sciences Centre',
        'Cultural Centre (Pusat Kebudayaan)',
        'Universiti Malaya Centre for Continuing Education (UMCCeD)',

        // --- MAIN INSTITUTIONS & ADMINISTRATION BUILDINGS ---
        'Chancellery (Pansor)',
        'Universiti Malaya Medical Centre (UMMC/PPUM)',
        'Main Library (Universiti Malaya Library)',
        'Institute for Advanced Studies (IAS)',
        'Asia-Europe Institute (AEI)',
        'International Institute of Public Policy and Management (INPUMA)',
        'Perdanasiswa Complex (Student Affairs Department/HEP)',
        'Dewan Tunku Canselor (DTC)',
        'UM Arena Complex / Varsity Stadium'
    ];
    const methods = ['Composting', 'Anaerobic Digestion', 'Recycling', 'Landfill'];

    const startDate = new Date(`${startYear}-01-01T00:00:00Z`);
    const endDate = new Date(`${endYear}-12-31T23:59:59Z`);
    let trackingDate = new Date(startDate);

    while (trackingDate <= endDate) {
        const dateString = trackingDate.toISOString().split('T')[0];
        const area = zones[Math.floor(Math.random() * zones.length)];

        // Logical mass balances matching your system guidelines
        const wetWaste = parseFloat((Math.random() * 50 + 15).toFixed(2));
        const dryWaste = parseFloat((Math.random() * 20 + 2).toFixed(2));
        const foodOpenAir = parseFloat((wetWaste * 0.4).toFixed(2));
        const foodAnaerobic = parseFloat((wetWaste * 0.4).toFixed(2));
        const greenCompost = parseFloat((dryWaste * 0.6).toFixed(2));
        const textileRecycled = parseFloat((Math.random() * 4).toFixed(2));
        const cookingOil = parseFloat((Math.random() * 10).toFixed(2));
        const aerobic = parseFloat((foodOpenAir + greenCompost).toFixed(2));
        const anaerobic = foodAnaerobic;
        const totalComposted = parseFloat((aerobic + anaerobic).toFixed(2));
        const separatedCollected = parseFloat((foodOpenAir + foodAnaerobic + greenCompost + textileRecycled).toFixed(2));
        const toLandfill = parseFloat(Math.max(0, (wetWaste + dryWaste) - totalComposted).toFixed(2));

        const timestamp = trackingDate.toISOString().replace('T', ' ').substring(0, 23) + '+00';

        dataset.push({
            id: faker.string.uuid(),
            created_at: timestamp,
            updated_at: timestamp,
            date: dateString,
            wet_waste_mix: wetWaste,
            dry_waste_landscape: dryWaste,
            food_waste_compost_open_air: foodOpenAir,
            food_waste_anaerobic_digestion: foodAnaerobic,
            green_waste_compost_open_air: greenCompost,
            textile_waste_recycled_reused: textileRecycled,
            waste_separated_collected: separatedCollected,
            used_cooking_oil: cookingOil,
            aerobic_composting: aerobic,
            anaerobic_composting: anaerobic,
            waste_composted: totalComposted,
            waste_to_landfill: toLandfill,
            main_disposal_method: methods[Math.floor(Math.random() * methods.length)] as string,
            main_collection_area: area,
            data_resource: Math.random() > 0.3 ? 'Manual Entry' : 'Automated',
            status: 'Approved',
            reviewed_by: `Admin_${faker.string.numeric(2)}`,
            submitted_by: `User_${faker.string.numeric(2)}`
        } as any); // Using any because of potential internal timestamp property name mismatch if your DB uses created_at vs others

        trackingDate.setDate(trackingDate.getDate() + 1);
    }
    return dataset;
};

export const chunkDataset = <T>(array: T[], size: number): T[][] => {
    const chunked: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
        chunked.push(array.slice(i, i + size));
    }
    return chunked;
};
