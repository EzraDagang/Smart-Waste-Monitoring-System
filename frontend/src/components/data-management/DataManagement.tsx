import { useState, useEffect, useCallback } from 'react';
import { getAllData, deleteData } from '../../services/dataManagementService.ts';

export const DataManagement = () => {
    const [data, setData] = useState<any[]>([]);

    const fetchData = useCallback(async () => {
        const result = await getAllData();
        setData(result);
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleDelete = async (id: string) => {
        await deleteData(id);
        await fetchData();
    };

    return (
        <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
            <h2 className="green-header">Data Management</h2>
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
                <table className="data-table" style={{ minWidth: '1000px', borderCollapse: 'collapse' }}>
                    <thead>
                    <tr>
                        <th>ID</th>
                        <th>Date</th>
                        <th>Wet Waste Mix</th>
                        <th>Dry Waste Landscape</th>
                        <th>Food Waste (Compost)</th>
                        <th>Food Waste (Anaerobic)</th>
                        <th>Green Waste (Compost)</th>
                        <th>Textile Waste</th>
                        <th>Waste Separated</th>
                        <th>Used Cooking Oil</th>
                        <th>Aerobic Compost</th>
                        <th>Anaerobic Compost</th>
                        <th>Waste Composted</th>
                        <th>Waste to Landfill</th>
                        <th>Disposal Method</th>
                        <th>Collection Area</th>
                        <th>Resource</th>
                        <th>Reviewed By</th>
                        <th>Submitted By</th>
                        <th>Actions</th>
                    </tr>
                    </thead>
                    <tbody>
                    {data.map(item => (
                        <tr key={item.id}>
                            <td>{item.id}</td>
                            <td>{item.date}</td>
                            <td>{item.wet_waste_mix}</td>
                            <td>{item.dry_waste_landscape}</td>
                            <td>{item.food_waste_compost_open_air}</td>
                            <td>{item.food_waste_anaerobic_digestion}</td>
                            <td>{item.green_waste_compost_open_air}</td>
                            <td>{item.textile_waste_recycled_reused}</td>
                            <td>{item.waste_separated_collected}</td>
                            <td>{item.used_cooking_oil}</td>
                            <td>{item.aerobic_composting}</td>
                            <td>{item.anaerobic_composting}</td>
                            <td>{item.waste_composted}</td>
                            <td>{item.waste_to_landfill}</td>
                            <td>{item.main_disposal_method}</td>
                            <td>{item.main_collection_area}</td>
                            <td>{item.data_resource}</td>
                            <td>{item.reviewed_by}</td>
                            <td>{item.submitted_by}</td>
                            <td>
                                <button className="btn-action">Edit</button>
                                <button className="btn-action" onClick={() => handleDelete(item.id)} style={{ marginLeft: '0.5rem' }}>Delete</button>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};