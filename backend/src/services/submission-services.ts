import express from "express";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";

class SubmissionServices {

    getAllSubmissions() {
        const submissionList: WasteSubmission[] = [{
            id: "SUB_002",
            date: '2021-06-03',
            wet_waste_mix: 40,
            dry_waste_landscape: 5,
            food_waste_compost_open_air: 2,
            food_waste_anaerobic_digestion: 3,
            green_waste_compost_open_air: 1,
            textile_waste_recycled_reused: 0,
            waste_separated_collected: 21,
            used_cooking_oil: 1.5,
            aerobic_composting: 2,
            anaerobic_composting: 2,
            waste_composted: 5,
            waste_to_landfill: 16,
            main_disposal_method: 'Landfill',
            main_collection_area: 'Zone A',
            data_resource: 'Manual Entry',
            status: "Pending",
            reviewed_by: null,
            submitted_by: 'User_01',
        },
            {
                id: "SUB_003",
                date: '2026-06-03',
                wet_waste_mix: 10,
                dry_waste_landscape: 5,
                food_waste_compost_open_air: 2,
                food_waste_anaerobic_digestion: 3,
                green_waste_compost_open_air: 1,
                textile_waste_recycled_reused: 0,
                waste_separated_collected: 21,
                used_cooking_oil: 1.5,
                aerobic_composting: 2,
                anaerobic_composting: 2,
                waste_composted: 5,
                waste_to_landfill: 16,
                main_disposal_method: 'Landfill',
                main_collection_area: 'Zone A',
                data_resource: 'Manual Entry',
                status: "Pending",
                reviewed_by: null,
                submitted_by: 'User_01',
            }
        ];
        return submissionList;
    }

    getSubmissions(id: string) {
        console.log("getSubmissions with id ", id);


        const submissionList: WasteSubmission[] = [{
            id: "SUB_002",
            date: '2021-06-03',
            wet_waste_mix: 40,
            dry_waste_landscape: 5,
            food_waste_compost_open_air: 2,
            food_waste_anaerobic_digestion: 3,
            green_waste_compost_open_air: 1,
            textile_waste_recycled_reused: 0,
            waste_separated_collected: 21,
            used_cooking_oil: 1.5,
            aerobic_composting: 2,
            anaerobic_composting: 2,
            waste_composted: 5,
            waste_to_landfill: 16,
            main_disposal_method: 'Landfill',
            main_collection_area: 'Zone A',
            data_resource: 'Manual Entry',
            status: "Pending",
            reviewed_by: null,
            submitted_by: 'User_01',
        },
            {
                id: "SUB_003",
                date: '2026-06-03',
                wet_waste_mix: 10,
                dry_waste_landscape: 5,
                food_waste_compost_open_air: 2,
                food_waste_anaerobic_digestion: 3,
                green_waste_compost_open_air: 1,
                textile_waste_recycled_reused: 0,
                waste_separated_collected: 21,
                used_cooking_oil: 1.5,
                aerobic_composting: 2,
                anaerobic_composting: 2,
                waste_composted: 5,
                waste_to_landfill: 16,
                main_disposal_method: 'Landfill',
                main_collection_area: 'Zone A',
                data_resource: 'Manual Entry',
                status: "Pending",
                reviewed_by: null,
                submitted_by: 'User_01',
            }
        ];

        let submission = submissionList.find(s => s.id === id);

        console.log("Submission fetched successfully: ", submission)
        return submission;
    }
}

export default new SubmissionServices();