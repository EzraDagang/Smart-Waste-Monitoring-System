import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { submitData, getAllSubmissions } from '../services/submissionService.ts';
import { getConfig } from '../services/configService.ts';
import { useAuth } from '../context/AuthContext.tsx';

export const DataSubmission = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState<'submit' | 'upload' | 'history'>('submit');
    const [history, setHistory] = useState<any[]>([]);
    const [config, setConfig] = useState<Record<string, boolean>>({});
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    useEffect(() => {
        getConfig('submissionForm').then(data => setConfig(data)).catch(() => {
            // Default if fetch fails
            setConfig({
                wet_waste_mix: true,
                dry_waste_landscape: true,
                food_waste_compost_open_air: true,
                food_waste_anaerobic_digestion: true,
                green_waste_compost_open_air: true,
                textile_waste_recycled_reused: true,
                waste_separated_collected: true,
                used_cooking_oil: true,
                aerobic_composting: true,
                anaerobic_composting: true,
                waste_composted: true,
                waste_to_landfill: true,
            });
        });
    }, []);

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

    useEffect(() => {
        if (activeTab === 'history' && user?.email) {
            getAllSubmissions(user.email).then(data => {
                setHistory(data);
            });
        }
    }, [activeTab, user?.email]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: parseFloat(value) || 0
        }));
    };

    const handleSubmit = async () => {
        try {
            await submitData(formData, user?.email || 'Unknown');
            alert("Data submitted successfully!");
        } catch (error) {
            console.error("Submission failed:", error);
            alert("Failed to submit data.");
        }
    };

    const handleDownloadTemplate = () => {
        const a = document.createElement('a');
        a.href = '/template.zip';
        a.download = 'waste_submission_template.zip';
        a.click();
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            setSelectedFile(files[0]);
            console.log("File dropped:", files[0].name);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setSelectedFile(e.target.files[0]);
            console.log("File selected:", e.target.files[0].name);
        }
    };

    const tabStyle = (tab: 'submit' | 'upload' | 'history') => ({
        padding: '0.75rem 1.5rem',
        cursor: 'pointer',
        borderBottom: activeTab === tab ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: activeTab === tab ? 'var(--sidebar-primary)' : 'var(--text)',
        fontWeight: activeTab === tab ? 600 : 400,
        backgroundColor: 'transparent',
        borderTop: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        fontSize: '1rem',
        transition: 'all 0.2s ease'
    });

    return (
        <div className="dashboard-card">
            <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '2rem' }}>
                <button style={tabStyle('submit')} onClick={() => setActiveTab('submit')}>Submission Form</button>
                <button style={tabStyle('upload')} onClick={() => setActiveTab('upload')}>Upload CSV</button>
                <button style={tabStyle('history')} onClick={() => setActiveTab('history')}>Previous Submissions</button>
            </div>

            {activeTab === 'submit' && (
                <div className="form-grid">
                    <div className="form-box">
                        {config.wet_waste_mix && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Wet Waste Mix (kg)</label>
                                <input type="number" name="wet_waste_mix" value={formData.wet_waste_mix} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.dry_waste_landscape && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Dry Waste Landscape (kg)</label>
                                <input type="number" name="dry_waste_landscape" value={formData.dry_waste_landscape} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.food_waste_compost_open_air && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Food Waste Compost (Open Air) (kg)</label>
                                <input type="number" name="food_waste_compost_open_air" value={formData.food_waste_compost_open_air} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.food_waste_anaerobic_digestion && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Food Waste Anaerobic Digestion (kg)</label>
                                <input type="number" name="food_waste_anaerobic_digestion" value={formData.food_waste_anaerobic_digestion} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.green_waste_compost_open_air && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Green Waste Compost (Open Air) (kg)</label>
                                <input type="number" name="green_waste_compost_open_air" value={formData.green_waste_compost_open_air} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.textile_waste_recycled_reused && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Textile Waste Recycled/Reused (kg)</label>
                                <input type="number" name="textile_waste_recycled_reused" value={formData.textile_waste_recycled_reused} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.waste_separated_collected && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Waste Separated Collected (kg)</label>
                                <input type="number" name="waste_separated_collected" value={formData.waste_separated_collected} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.used_cooking_oil && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Used Cooking Oil (kg)</label>
                                <input type="number" name="used_cooking_oil" value={formData.used_cooking_oil} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.aerobic_composting && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Aerobic Composting (kg)</label>
                                <input type="number" name="aerobic_composting" value={formData.aerobic_composting} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.anaerobic_composting && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Anaerobic Composting (kg)</label>
                                <input type="number" name="anaerobic_composting" value={formData.anaerobic_composting} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.waste_composted && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Waste Composted (kg)</label>
                                <input type="number" name="waste_composted" value={formData.waste_composted} onChange={handleChange} className="form-input" />
                            </>
                        )}
                        {config.waste_to_landfill && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Waste to Landfill (kg)</label>
                                <input type="number" name="waste_to_landfill" value={formData.waste_to_landfill} onChange={handleChange} className="form-input" />
                            </>
                        )}

                        <button 
                            onClick={handleSubmit} 
                            className="btn-action"
                            style={{ marginTop: '1rem' }}
                        >
                            Submit
                        </button>
                    </div>
                </div>
            )}

            {activeTab === 'upload' && (
                <div style={{ textAlign: 'center' }}>
                    <div 
                        className={`upload-box ${isDragging ? 'dragging' : ''}`} 
                        style={{ 
                            width: '100%', 
                            maxWidth: '600px', 
                            margin: '0 auto 1.5rem auto',
                            border: isDragging ? '2px dashed var(--sidebar-primary)' : '2px dashed var(--border)',
                            backgroundColor: isDragging ? 'var(--accent-bg)' : 'transparent',
                            transition: 'all 0.2s ease',
                            cursor: 'pointer',
                            position: 'relative',
                            padding: '3rem 2rem'
                        }}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => document.getElementById('file-upload')?.click()}
                    >
                        <input 
                            type="file" 
                            id="file-upload" 
                            accept=".csv" 
                            style={{ display: 'none' }} 
                            onChange={handleFileSelect}
                        />
                        <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>📄</div>
                        <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 500 }}>
                            {selectedFile ? `Selected: ${selectedFile.name}` : 'Drag and drop your CSV here'}
                        </p>
                        <p style={{ margin: '0.5rem 0 0 0', opacity: 0.6, fontSize: '0.9rem' }}>
                            or click to browse files
                        </p>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', alignItems: 'center' }}>
                        <button 
                            onClick={handleDownloadTemplate} 
                            className="btn-action"
                            style={{ backgroundColor: '#ffffff', color: 'var(--sidebar-primary)', border: '1px solid var(--sidebar-primary)' }}
                        >
                            📥 Download Template Package
                        </button>
                        {selectedFile && (
                            <button 
                                className="btn-action"
                                onClick={() => alert("Upload logic to be implemented later.")}
                            >
                                🚀 Upload {selectedFile.name}
                            </button>
                        )}
                    </div>
                    <p style={{ marginTop: '1rem', fontSize: '0.85rem', color: '#666' }}>
                        This package contains the CSV template and a description file for accepted disposal methods and collection areas.
                    </p>
                </div>
            )}

            {activeTab === 'history' && (
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Date</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {history.map(item => (
                            <tr key={item.id}>
                                <td>{item.id}</td>
                                <td>{item.date}</td>
                                <td>
                                    <span style={{
                                        padding: '0.25rem 0.5rem',
                                        borderRadius: '0.25rem',
                                        backgroundColor: item.status === 'Pending' ? '#fef9c3' :
                                                         item.status === 'Approved' ? '#dcfce7' :
                                                         item.status === 'Rejected' ? '#fee2e2' : 'transparent',
                                        color: item.status === 'Pending' ? '#854d0e' :
                                               item.status === 'Approved' ? '#166534' :
                                               item.status === 'Rejected' ? '#991b1b' : 'inherit',
                                        fontWeight: 500,
                                        fontSize: '0.875rem'
                                    }}>
                                        {item.status}
                                    </span>
                                </td>
                                <td>
                                    <Link to={`/view/${item.id}`} className="btn-action">View</Link>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
    };