import express from "express";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";

// Dummy initial data
let dataManagementList: WasteSubmission[] = [
    {
        id: "SUB_001",
        date: '2026-06-01',
        wet_waste_mix: 30,
        dry_waste_landscape: 10,
        food_waste_compost_open_air: 5,
        food_waste_anaerobic_digestion: 5,
        green_waste_compost_open_air: 2,
        textile_waste_recycled_reused: 0,
        waste_separated_collected: 15,
        used_cooking_oil: 1,
        aerobic_composting: 3,
        anaerobic_composting: 3,
        waste_composted: 6,
        waste_to_landfill: 9,
        main_disposal_method: 'Landfill',
        main_collection_area: 'Zone B',
        data_resource: 'Manual Entry',
        status: "Approved",
        reviewed_by: 'Admin_01',
        submitted_by: 'User_02',
    },
    {
        id: "SUB_002",
        date: '2026-06-02',
        wet_waste_mix: 45,
        dry_waste_landscape: 12,
        food_waste_compost_open_air: 15,
        food_waste_anaerobic_digestion: 10,
        green_waste_compost_open_air: 8,
        textile_waste_recycled_reused: 2,
        waste_separated_collected: 20,
        used_cooking_oil: 5,
        aerobic_composting: 10,
        anaerobic_composting: 8,
        waste_composted: 18,
        waste_to_landfill: 5,
        main_disposal_method: 'Composting',
        main_collection_area: 'Cafeteria',
        data_resource: 'Manual Entry',
        status: "Approved",
        reviewed_by: 'Admin_02',
        submitted_by: 'User_05',
    },
    {
        id: "SUB_003",
        date: '2026-06-03',
        wet_waste_mix: 20,
        dry_waste_landscape: 25,
        food_waste_compost_open_air: 2,
        food_waste_anaerobic_digestion: 0,
        green_waste_compost_open_air: 15,
        textile_waste_recycled_reused: 5,
        waste_separated_collected: 22,
        used_cooking_oil: 0,
        aerobic_composting: 5,
        anaerobic_composting: 0,
        waste_composted: 5,
        waste_to_landfill: 12,
        main_disposal_method: 'Recycling',
        main_collection_area: 'Zone A',
        data_resource: 'Manual Entry',
        status: "Approved",
        reviewed_by: '',
        submitted_by: 'User_01',
    },
    {
        id: "SUB_004",
        date: '2026-06-04',
        wet_waste_mix: 55,
        dry_waste_landscape: 5,
        food_waste_compost_open_air: 20,
        food_waste_anaerobic_digestion: 25,
        green_waste_compost_open_air: 0,
        textile_waste_recycled_reused: 1,
        waste_separated_collected: 30,
        used_cooking_oil: 8,
        aerobic_composting: 12,
        anaerobic_composting: 20,
        waste_composted: 32,
        waste_to_landfill: 2,
        main_disposal_method: 'Anaerobic Digestion',
        main_collection_area: 'Residential Block',
        data_resource: 'Manual Entry',
        status: "Approved",
        reviewed_by: 'Admin_01',
        submitted_by: 'User_08',
    }
];

class DataManagementServices {
    getAllData() {
        return dataManagementList.filter(item => item.status === 'Approved');
    }

    addData(newData: WasteSubmission) {
        dataManagementList.push(newData);
        return newData;
    }

    updateData(id: string, updatedData: Partial<WasteSubmission>) {
        const index = dataManagementList.findIndex(item => item.id === id);
        if (index !== -1) {
            dataManagementList[index] = { ...dataManagementList[index], ...updatedData } as WasteSubmission;
            return dataManagementList[index];
        }
        return null;
    }

    deleteData(id: string) {
        dataManagementList = dataManagementList.filter(item => item.id !== id);
        return true;
    }
}

export default new DataManagementServices();