import express from "express";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";

// Dummy initial data
let dataManagementList: WasteSubmission[] = [{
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
}];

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
            dataManagementList[index] = { ...dataManagementList[index], ...updatedData };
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