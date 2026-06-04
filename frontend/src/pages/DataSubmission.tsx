import { useState } from 'react';
import { submitData } from '../services/submissionService.ts';

export const DataSubmission = () => {
    const [formData, setFormData] = useState({
        wet_waste_mix: 0,
        dry_waste_landscape: 0,
        food_waste_compost_open_air: 0,
        food_waste_anaerobic_digestion: 0,
        green_waste_compost_open_air: 0,
        textile_waste_recycled_reused: 0,
        waste_separated_collected: 0,
        used_cooking_oil: 0,
        aerobic_composting: 0,
        anaerobic_composting: 0,
        waste_composted: 0,
        waste_to_landfill: 0,
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: parseFloat(value) || 0
        }));
    };

    const handleSubmit = async () => {
        try {
            await submitData(formData);
            alert("Data submitted successfully!");
        } catch (error) {
            console.error("Submission failed:", error);
            alert("Failed to submit data.");
        }
    };

    return (
        <div className="dashboard-card">
            <h2 className="green-header">Data Submission (Weighing)</h2>

            {/* Submission Form */}
            <div className="form-grid">
                <div className="form-box">
                    <label className="form-label" style={{ color: '#000000' }}>Wet Waste Mix (kg)</label>
                    <input type="number" name="wet_waste_mix" value={formData.wet_waste_mix} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Dry Waste Landscape (kg)</label>
                    <input type="number" name="dry_waste_landscape" value={formData.dry_waste_landscape} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Food Waste Compost (Open Air) (kg)</label>
                    <input type="number" name="food_waste_compost_open_air" value={formData.food_waste_compost_open_air} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Food Waste Anaerobic Digestion (kg)</label>
                    <input type="number" name="food_waste_anaerobic_digestion" value={formData.food_waste_anaerobic_digestion} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Green Waste Compost (Open Air) (kg)</label>
                    <input type="number" name="green_waste_compost_open_air" value={formData.green_waste_compost_open_air} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Textile Waste Recycled/Reused (kg)</label>
                    <input type="number" name="textile_waste_recycled_reused" value={formData.textile_waste_recycled_reused} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Waste Separated Collected (kg)</label>
                    <input type="number" name="waste_separated_collected" value={formData.waste_separated_collected} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Used Cooking Oil (kg)</label>
                    <input type="number" name="used_cooking_oil" value={formData.used_cooking_oil} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Aerobic Composting (kg)</label>
                    <input type="number" name="aerobic_composting" value={formData.aerobic_composting} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Anaerobic Composting (kg)</label>
                    <input type="number" name="anaerobic_composting" value={formData.anaerobic_composting} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Waste Composted (kg)</label>
                    <input type="number" name="waste_composted" value={formData.waste_composted} onChange={handleChange} className="form-input" />
                    <label className="form-label" style={{ color: '#000000' }}>Waste to Landfill (kg)</label>
                    <input type="number" name="waste_to_landfill" value={formData.waste_to_landfill} onChange={handleChange} className="form-input" />
                    
                    <button 
                        onClick={handleSubmit} 
                        className="btn-action"
                        style={{ marginTop: '1rem' }}
                    >
                        Submit
                    </button>
                </div>
                <div className="upload-box">
                    <p>Click to upload CSV</p>
                </div>
            </div>
        </div>
    );
};