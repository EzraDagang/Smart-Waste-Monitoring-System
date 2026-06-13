import {useEffect, useState} from 'react';
import {Link, useLocation} from 'react-router-dom';
import {getAllSubmissions, submitData} from '../services/submissionService.ts';
import {getConfig} from '../services/configService.ts';
import {useAuth} from '../context/AuthContext.tsx';
import { useNotification } from '../context/NotificationContext';

export const DataSubmission = () => {
    const { user } = useAuth();
    const { showToast, showModal } = useNotification();
    const location = useLocation();
    const [activeTab, setActiveTab] = useState<'submit' | 'upload' | 'history'>('submit');
    const [history, setHistory] = useState<any[]>([]);
    const [config, setConfig] = useState<Record<string, boolean>>({});
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [validationErrors, setValidationErrors] = useState<{ row: string, message: string }[]>([]);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const tab = params.get('tab') as 'submit' | 'upload' | 'history';
        if (tab && ['submit', 'upload', 'history'].includes(tab)) {
            setActiveTab(tab);
        }
    }, [location.search]);

    useEffect(() => {
        const DEFAULT_CONFIG = {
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
            main_disposal_method: true,
            main_collection_area: true,
        };

        getConfig('submissionForm')
            .then(data => {
                // Merge fetched data with defaults to ensure new fields are included
                setConfig({ ...DEFAULT_CONFIG, ...data });
            })
            .catch(() => {
                setConfig(DEFAULT_CONFIG);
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
        main_disposal_method: '',
        main_collection_area: '',
    });

    useEffect(() => {
        if (activeTab === 'history' && user?.email) {
            getAllSubmissions(user.email).then(data => {
                setHistory(data);
            });
        }
    }, [activeTab, user?.email]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'number' ? (parseFloat(value) || 0) : value
        }));
    };

    const handleSubmit = async () => {
        try {
            await submitData(formData, user?.email || 'Unknown');
            showToast("Data submitted successfully!");
            // Reset form
            setFormData({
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
                main_disposal_method: '',
                main_collection_area: '',
            });
        } catch (error) {
            console.error("Submission failed:", error);
            showModal({
                title: 'Submission Failed',
                message: 'Failed to submit data.',
                type: 'error'
            });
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

    const handleRemoveFile = () => {
        setSelectedFile(null);
        setValidationErrors([]);
        const input = document.getElementById('file-upload') as HTMLInputElement;
        if (input) input.value = '';
    };

    const validateCSV = (text: string): { data: any[], errors: { row: string, message: string }[] } => {
        const lines = text.split('\n').map(l => l.trim()).filter(line => line !== '');
        const errors: { row: string, message: string }[] = [];
        
        if (lines.length < 2) {
            errors.push({ row: 'System', message: 'File is empty or missing data rows.' });
            return { data: [], errors };
        }

        const headers = lines[0].split(',').map(h => h.trim());
        const expectedHeaders = [
            'date', 'wet_waste_mix', 'dry_waste_landscape', 'food_waste_compost_open_air',
            'food_waste_anaerobic_digestion', 'green_waste_compost_open_air', 'textile_waste_recycled_reused',
            'waste_separated_collected', 'used_cooking_oil', 'aerobic_composting', 'anaerobic_composting',
            'waste_composted', 'waste_to_landfill', 'main_disposal_method', 'main_collection_area', 'data_resource'
        ];

        if (headers.length !== expectedHeaders.length) {
            errors.push({ row: 'Header', message: `Header count mismatch. Expected ${expectedHeaders.length}, found ${headers.length}.` });
        } else {
            for (let i = 0; i < expectedHeaders.length; i++) {
                if (headers[i] !== expectedHeaders[i]) {
                    errors.push({ row: 'Header', message: `Header mismatch at column ${i + 1}. Expected "${expectedHeaders[i]}", found "${headers[i]}".` });
                }
            }
        }

        if (errors.length > 0) return { data: [], errors };

        const allowedMethods = ['Composting', 'Anaerobic Digestion', 'Recycling', 'Landfill'];
        const allowedZones = [
            '1st Residential College (Kolej Kediaman Tuanku Abdul Rahman)', '2nd Residential College (Kolej Kediaman Tuanku Bahiyah)', '3rd Residential College (Kolej Kediaman Tuanku Kurshiah)', '4th Residential College (Kolej Kediaman Bestari)', '5th Residential College (Kolej Kediaman Dayasari)', '6th Residential College (Kolej Kediaman Ibnu Sina)', '7th Residential College (Kolej Kediaman Za\'ba)', '8th Residential College (Kolej Kediaman Kinabalu)', '9th Residential College (Kolej Kediaman Tun Syed Zahiruddin)', '10th Residential College (Kolej Kediaman Tun Ahmad Zaidi)', '11th Residential College (Kolej Kediaman Ungku Aziz)', '12th Residential College (Kolej Kediaman Raja Dr. Nazrin Shah)', '13th Residential College (KK13)', 'Faculty of Computer Science and Information Technology (FCSIT/FSKTM)', 'Faculty of Engineering', 'Faculty of Science', 'Faculty of Medicine', 'Faculty of Dentistry', 'Faculty of Pharmacy', 'Faculty of Law', 'Faculty of Business and Economics', 'Faculty of Built Environment', 'Faculty of Arts and Social Sciences', 'Faculty of Languages and Linguistics', 'Faculty of Education', 'Academy of Islamic Studies', 'Academy of Malay Studies', 'Centre for Foundation Studies (PASUM)', 'Sports and Exercise Sciences Centre', 'Cultural Centre (Pusat Kebudayaan)', 'Universiti Malaya Centre for Continuing Education (UMCCeD)', 'Chancellery (Pansor)', 'Universiti Malaya Medical Centre (UMMC/PPUM)', 'Main Library (Universiti Malaya Library)', 'Institute for Advanced Studies (IAS)', 'Asia-Europe Institute (AEI)', 'International Institute of Public Policy and Management (INPUMA)', 'Perdanasiswa Complex (Student Affairs Department/HEP)', 'Dewan Tunku Canselor (DTC)', 'UM Arena Complex / Varsity Stadium'
        ];

        const payload: any[] = [];
        for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',').map(v => v.trim());
            const rowLabel = `Row ${i + 1}`;
            if (values.length !== expectedHeaders.length) {
                errors.push({ row: rowLabel, message: `Column count mismatch (expected ${expectedHeaders.length}, found ${values.length}).` });
                continue;
            }
            const row: any = {};
            let rowHasError = false;
            expectedHeaders.forEach((header, index) => {
                const val = values[index];
                if (['wet_waste_mix', 'dry_waste_landscape', 'food_waste_compost_open_air', 'food_waste_anaerobic_digestion', 'green_waste_compost_open_air', 'textile_waste_recycled_reused', 'waste_separated_collected', 'used_cooking_oil', 'aerobic_composting', 'anaerobic_composting', 'waste_composted', 'waste_to_landfill'].includes(header)) {
                    if (val === '') { errors.push({ row: rowLabel, message: `${header} cannot be empty.` }); rowHasError = true; }
                    else {
                        const num = parseFloat(val);
                        if (isNaN(num)) { errors.push({ row: rowLabel, message: `${header} must be a valid number (found "${val}").` }); rowHasError = true; }
                        else if (num < 0) { errors.push({ row: rowLabel, message: `${header} must be a positive number (found "${val}").` }); rowHasError = true; }
                        else row[header] = num;
                    }
                } else if (header === 'date') {
                    if (!val) { 
                        errors.push({ row: rowLabel, message: 'date cannot be empty.' }); 
                        rowHasError = true; 
                    } else if (!/^\d{2}\/\d{2}\/\d{4}$/.test(val)) { 
                        errors.push({ row: rowLabel, message: `date must be in DD/MM/YYYY format (found "${val}").` }); 
                        rowHasError = true; 
                    } else {
                        const [day, month, year] = val.split('/').map(Number);
                        const d = new Date(year, month - 1, day);
                        if (isNaN(d.getTime()) || d.getDate() !== day || d.getMonth() !== month - 1 || d.getFullYear() !== year) {
                            errors.push({ row: rowLabel, message: `Invalid chronological date: "${val}".` });
                            rowHasError = true;
                        } else {
                            // Convert to ISO YYYY-MM-DD for backend compatibility
                            row[header] = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                        }
                    }
                } 
                else if (header === 'main_disposal_method') {
                    if (!allowedMethods.includes(val)) { errors.push({ row: rowLabel, message: `Invalid main_disposal_method "${val}". Allowed: ${allowedMethods.join(', ')}.` }); rowHasError = true; }
                    else row[header] = val;
                } else if (header === 'main_collection_area') {
                    if (!allowedZones.includes(val)) { errors.push({ row: rowLabel, message: `Invalid main_collection_area "${val}". Did you spell it correctly?` }); rowHasError = true; }
                    else row[header] = val;
                } else if (header === 'data_resource') {
                    if (val !== 'Manual Entry' && val !== 'Automated') { errors.push({ row: rowLabel, message: `data_resource must be 'Manual Entry' or 'Automated' (found "${val}").` }); rowHasError = true; }
                    else row[header] = val;
                }
            });
            if (!rowHasError) payload.push(row);
        }
        return { data: payload, errors };
    };

    const handleUpload = () => {
        if (!selectedFile) return;
        setValidationErrors([]);

        const reader = new FileReader();
        reader.onload = async (e) => {
            const text = e.target?.result as string;
            const { data, errors } = validateCSV(text);

            if (errors.length > 0) {
                setValidationErrors(errors);
                return;
            }

            try {
                // Generate a unique batch ID for this upload
                const batchId = `BATCH-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
                
                for (const row of data) {
                    await submitData({ ...row, batch_id: batchId }, user?.email || 'Unknown');
                }
                showToast(`Successfully uploaded batch with ${data.length} records!`);
                handleRemoveFile();
                setActiveTab('history');
            } catch (err: any) {
                setValidationErrors([{ row: 'Server', message: err.message }]);
            }
        };
        reader.readAsText(selectedFile);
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
                        {config.main_disposal_method && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Main Disposal Method</label>
                                <select name="main_disposal_method" value={formData.main_disposal_method} onChange={handleChange} className="form-input">
                                    <option value="">Select Method</option>
                                    <option value="Composting">Composting</option>
                                    <option value="Anaerobic Digestion">Anaerobic Digestion</option>
                                    <option value="Recycling">Recycling</option>
                                    <option value="Landfill">Landfill</option>
                                </select>
                            </>
                        )}
                        {config.main_collection_area && (
                            <>
                                <label className="form-label" style={{ color: '#000000' }}>Main Collection Area</label>
                                <select name="main_collection_area" value={formData.main_collection_area} onChange={handleChange} className="form-input">
                                    <option value="">Select Area</option>
                                    <option value="1st Residential College (Kolej Kediaman Tuanku Abdul Rahman)">1st Residential College</option>
                                    <option value="2nd Residential College (Kolej Kediaman Tuanku Bahiyah)">2nd Residential College</option>
                                    <option value="3rd Residential College (Kolej Kediaman Tuanku Kurshiah)">3rd Residential College</option>
                                    <option value="4th Residential College (Kolej Kediaman Bestari)">4th Residential College</option>
                                    <option value="5th Residential College (Kolej Kediaman Dayasari)">5th Residential College</option>
                                    <option value="6th Residential College (Kolej Kediaman Ibnu Sina)">6th Residential College</option>
                                    <option value="7th Residential College (Kolej Kediaman Za'ba)">7th Residential College</option>
                                    <option value="8th Residential College (Kolej Kediaman Kinabalu)">8th Residential College</option>
                                    <option value="9th Residential College (Kolej Kediaman Tun Syed Zahiruddin)">9th Residential College</option>
                                    <option value="10th Residential College (Kolej Kediaman Tun Ahmad Zaidi)">10th Residential College</option>
                                    <option value="11th Residential College (Kolej Kediaman Ungku Aziz)">11th Residential College</option>
                                    <option value="12th Residential College (Kolej Kediaman Raja Dr. Nazrin Shah)">12th Residential College</option>
                                    <option value="13th Residential College (KK13)">13th Residential College</option>
                                    <option value="Faculty of Computer Science and Information Technology (FCSIT/FSKTM)">Faculty of Computer Science and Information Technology</option>
                                    <option value="Faculty of Engineering">Faculty of Engineering</option>
                                    <option value="Faculty of Science">Faculty of Science</option>
                                    <option value="Faculty of Medicine">Faculty of Medicine</option>
                                    <option value="Faculty of Dentistry">Faculty of Dentistry</option>
                                    <option value="Faculty of Pharmacy">Faculty of Pharmacy</option>
                                    <option value="Faculty of Law">Faculty of Law</option>
                                    <option value="Faculty of Business and Economics">Faculty of Business and Economics</option>
                                    <option value="Faculty of Built Environment">Faculty of Built Environment</option>
                                    <option value="Faculty of Arts and Social Sciences">Faculty of Arts and Social Sciences</option>
                                    <option value="Faculty of Languages and Linguistics">Faculty of Languages and Linguistics</option>
                                    <option value="Faculty of Education">Faculty of Education</option>
                                    <option value="Academy of Islamic Studies">Academy of Islamic Studies</option>
                                    <option value="Academy of Malay Studies">Academy of Malay Studies</option>
                                    <option value="Centre for Foundation Studies (PASUM)">Centre for Foundation Studies</option>
                                    <option value="Sports and Exercise Sciences Centre">Sports and Exercise Sciences Centre</option>
                                    <option value="Cultural Centre (Pusat Kebudayaan)">Cultural Centre</option>
                                    <option value="Universiti Malaya Centre for Continuing Education (UMCCeD)">Universiti Malaya Centre for Continuing Education</option>
                                    <option value="Chancellery (Pansor)">Chancellery</option>
                                    <option value="Universiti Malaya Medical Centre (UMMC/PPUM)">Universiti Malaya Medical Centre</option>
                                    <option value="Main Library (Universiti Malaya Library)">Main Library</option>
                                    <option value="Institute for Advanced Studies (IAS)">Institute for Advanced Studies</option>
                                    <option value="Asia-Europe Institute (AEI)">Asia-Europe Institute</option>
                                    <option value="International Institute of Public Policy and Management (INPUMA)">International Institute of Public Policy and Management</option>
                                    <option value="Perdanasiswa Complex (Student Affairs Department/HEP)">Perdanasiswa Complex</option>
                                    <option value="Dewan Tunku Canselor (DTC)">Dewan Tunku Canselor</option>
                                    <option value="UM Arena Complex / Varsity Stadium">UM Arena Complex / Varsity Stadium</option>
                                </select>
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
                        <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}></div>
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
                            Download Template Package
                        </button>
                        {selectedFile && (
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button 
                                    className="btn-action"
                                    onClick={handleUpload}
                                >
                                    Upload {selectedFile.name}
                                </button>
                                <button 
                                    className="btn-action"
                                    style={{ backgroundColor: '#fee2e2', color: '#991b1b', border: '1px solid #fee2e2' }}
                                    onClick={handleRemoveFile}
                                >
                                    Remove
                                </button>
                            </div>
                        )}
                    </div>
                    <p style={{ marginTop: '1rem', fontSize: '0.85rem', color: '#666' }}>
                        This package contains the CSV template and a description file for accepted disposal methods and collection areas.
                    </p>

                    {validationErrors.length > 0 && (
                        <div style={{ 
                            marginTop: '2rem', 
                            textAlign: 'left', 
                            backgroundColor: '#fff1f2', 
                            border: '1px solid #fecdd3', 
                            borderRadius: '0.5rem',
                            padding: '1.5rem',
                            maxWidth: '800px',
                            margin: '2rem auto 0 auto'
                        }}>
                            <h4 style={{ color: '#991b1b', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                Validation Errors ({validationErrors.length})
                            </h4>
                            <div style={{ 
                                maxHeight: '300px', 
                                overflowY: 'auto', 
                                fontSize: '0.9rem',
                                color: '#7f1d1d'
                            }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr style={{ textAlign: 'left', borderBottom: '1px solid #fecdd3' }}>
                                            <th style={{ padding: '0.5rem' }}>Location</th>
                                            <th style={{ padding: '0.5rem' }}>Error Description</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {validationErrors.map((err, idx) => (
                                            <tr key={idx} style={{ borderBottom: '1px solid #fff1f2' }}>
                                                <td style={{ padding: '0.5rem', fontWeight: 600, verticalAlign: 'top', whiteSpace: 'nowrap' }}>{err.row}</td>
                                                <td style={{ padding: '0.5rem' }}>{err.message}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <p style={{ marginTop: '1rem', fontSize: '0.8rem', fontStyle: 'italic', color: '#991b1b' }}>
                                Please correct these issues in your CSV and try uploading again.
                            </p>
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'history' && (
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Submission Type</th>
                            <th>Date</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {history.map((item, idx) => (
                            <tr key={item.batch_id || item.id || idx}>
                                <td style={{ fontWeight: 500 }}>
                                    {item.is_batch ? (
                                        <span>Batch Upload ({item.record_count} records)</span>
                                    ) : (
                                        <span>Manual Submission</span>
                                    )}
                                </td>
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
                                    <Link 
                                        to={item.is_batch ? `/view/batch/${item.batch_id}` : `/view/${item.id}`} 
                                        className="btn-action"
                                    >
                                        View
                                    </Link>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
};
