import {useCallback, useEffect, useState} from 'react';
import FormInput from '../components/form/FormInput.tsx';
import FormDropdown from '../components/form/FormDropdown.tsx';
import FilterDropdown from '../components/filter/FilterDropdown.tsx';
import FormModal from '../components/form/FormModal.tsx';
import {addData, deleteData, deleteMultipleData, getAllData, updateData, addColumn, deleteColumn} from '../services/dataManagementService.ts';
import {toggleFormConfig} from '../services/configService.ts';
import {useNotification} from '../context/NotificationContext';
import {type FieldConfig, type ColumnType, formatFieldType, type FormFieldValue} from "../types/FieldConfig.ts";
import {useColumnConfig} from '../hooks/useColumnConfig.js';
import {useSessionStorageState} from '../hooks/useSessionStorageState';
import {useCollectionPoints} from "../hooks/useCollectionPoint.ts";
import {CollectionPointUtil} from "../utils/collectionPointsUtil.ts";

const FILTERS_STORAGE_KEY = 'dm.filters';

const DataManagement = () => {
    const WARNING_COUNTDOWN = 0

    const { showToast, showModal } = useNotification();
    const [activeTab, setActiveTab] = useState<'data' | 'config'>('data');
    const [data, setData] = useState<any[]>([]);
    const [filteredData, setFilteredData] = useState<any[]>([]);
    const [filters, setFilters] = useSessionStorageState<{ field: string; operator: string; value: string }[]>(FILTERS_STORAGE_KEY, []);
    const [editingCell, setEditingCell] = useState<{ id: string; field: FieldConfig } | null>(null);
    const [editValue, setEditValue] = useState<string>('');
    const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [modalConfig, setModalConfig] = useState<{ isOpen: boolean, action: 'edit' | 'delete' | 'deleteMultiple' | 'deleteColumn', data?: any, message: string } | null>(null);
    const [countdown, setCountdown] = useState(WARNING_COUNTDOWN);
    const [isInsertModalOpen, setIsInsertModalOpen] = useState(false);
    const [newRowData, setNewRowData] = useState<any>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [pendingFormField, setPendingFormField] = useState<string | null>(null);
    const {data: fieldConfigs = [], isLoading, refetchColumnConfig } = useColumnConfig();
    const [isAddColumnModalOpen, setIsAddColumnModalOpen] = useState(false);
    const [isDeleteColumnModalOpen, setIsDeleteColumnModalOpen] = useState(false);
    const [newColumnConfig, setNewColumnConfig] = useState({colLabel: '', colType: 'text' as ColumnType , defaultValue: "", unit: ""});
    const [selectedColumnToDelete, setSelectedColumnToDelete] = useState('');
    const collectionPoints= useCollectionPoints();

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [totalItems, setTotalItems] = useState(0);
    const totalPages = Math.ceil(totalItems / pageSize);

    const openInsertModal = () => {
        const defaults: any = {};
        const currentDate = new Date().toISOString().split('T')[0];
        fieldConfigs.filter(c => c.isPublic).forEach(field => {
            if (field.type === 'boolean') defaults[field.key] = "True";
            else if(field.formattedType == "date") defaults[field.key] = currentDate;
            else if (field.formattedType === 'number') defaults[field.key] = 0;
            else defaults[field.key] = '';
        });
        setNewRowData(defaults);
        setIsInsertModalOpen(true);
    };

    const openAddColumnModal = () => {
        setNewColumnConfig({colLabel: '', colType: 'text', defaultValue: "", unit: ""});
        setIsAddColumnModalOpen(true);
    };

// 3. Open Delete Column Modal with default selection set to the first column
    const openDeleteColumnModal = () => {
        setSelectedColumnToDelete('');
        setIsDeleteColumnModalOpen(true);
    };

    // 4. Action Handlers to finalize changes
    const handleAddColumn = async () => {
        try {
            if (!newColumnConfig.colLabel.trim()){
                throw new Error("Please fill the column name")
            }
            await addColumn(newColumnConfig.colLabel, newColumnConfig.colType, newColumnConfig.defaultValue, newColumnConfig.unit);
            await refetchColumnConfig();
            await refreshAfterColumnChange();
            setIsAddColumnModalOpen(false);
            showToast(`Successfully added a new column: ${newColumnConfig.colLabel}`);
            setNewColumnConfig({colLabel: '', colType: "text", defaultValue: "", unit: ""})
        }catch(error){
            showModal({
                title: "Fail to create column",
                message: (error as Error).message,
                type: "error"
            })
            return false;
        }

    };

    const doDeleteColumn = async() => {
        if (!selectedColumnToDelete)
            throw new Error("No column selected");

        await deleteColumn(selectedColumnToDelete);
        await refetchColumnConfig()
        await refreshAfterColumnChange(selectedColumnToDelete);
        setIsDeleteColumnModalOpen(false);
    };



    // Prune filters that reference a column which no longer exists
    useEffect(() => {
        if (isLoading) return;
        const doSetFilters = () => {
            setFilters(prev => {
                const remaining = prev.filter(f => !f.field || fieldConfigs.some(c => c.key === f.field));
                return remaining.length === prev.length ? prev : remaining;
            });
        }
        doSetFilters()
    }, [fieldConfigs, isLoading]);

    useEffect(() => {
        let timer: any;
        if (modalConfig?.isOpen && countdown > 0) {
            timer = setTimeout(() => setCountdown(countdown - 1), 1000);
        }
        return () => clearTimeout(timer);
    }, [modalConfig, countdown]);

    const getAllFields = () => {
        return [
            { key: 'index', label: '#' },
                ...fieldConfigs,
            { key: 'actions', label: 'Actions' },
        ];
    }
    const fetchData = useCallback(async () => {

        if(!isLoading) {
            const result = await getAllData(currentPage, pageSize, filters);
            setData(result.data);
            setTotalItems(result.total);
            setFilteredData(result.data);
        }
    }, [currentPage, pageSize, filters, isLoading]);

    // A local schema mutation needs a table refresh even when filters stay unchanged.
    // When a deleted column was filtered, changing filters triggers the existing fetch effect instead.
    const refreshAfterColumnChange = async (removedColumnKey?: string) => {
        if (removedColumnKey && filters.some(filter => filter.field === removedColumnKey)) {
            setFilters(prev => prev.filter(filter => filter.field !== removedColumnKey));
        } else {
            await fetchData();
        }
    };


    useEffect(() => {
        const doFetchData = async () => {
            await fetchData();
        };
        doFetchData();
    }, [fetchData]);

    const handleInsert = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        try {
            const dataToSubmit = {
                ...newRowData,
                date: new Date().toISOString().split('T')[0],
                data_resource: "Manual Entry"
            };
            await addData(dataToSubmit);
            setNewRowData({});
            setIsInsertModalOpen(false);
            showToast('Data inserted successfully!');
            await fetchData();
        } catch (error) {
            console.error("Error inserting data:", error);
            showModal({
                title: 'Insertion Failed',
                message: 'Failed to insert data. Please try again.',
                type: 'error'
            });
            return false;
        } finally {
            setIsSubmitting(false);
        }
    };

    const toggleField = async (colName: string) => {
        if (pendingFormField !== null) return;
        setPendingFormField(colName);
        try {
            await toggleFormConfig(colName);
            await refetchColumnConfig();
            showToast('Configuration updated successfully!');
        } catch (error) {
            console.error("Error updating config:", error);
            showModal({
                title: 'Update Failed',
                message: 'Failed to update configuration. Please try again.',
                type: 'error'
            });
        } finally {
            setPendingFormField(null);
        }
    };

    const toggleSelect = (id: string) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    const toggleSelectAll = () => {
        setSelectedIds(selectedIds.length === filteredData.length ? [] : filteredData.map(item => item.id));
    };

    const handleConfirm = async () => {
        if (!modalConfig || isSubmitting) return;
        setIsSubmitting(true);
        try {
            switch (modalConfig.action) {
                case 'edit': await updateData(modalConfig.data.id, modalConfig.data.updatedData); await fetchData(); break;
                case 'delete': await deleteData(modalConfig.data.id); await fetchData(); break;
                case 'deleteMultiple': await deleteMultipleData(modalConfig.data.ids); setSelectedIds([]); await fetchData(); break;
                case 'deleteColumn' : await doDeleteColumn()
            }
            showToast(`${modalConfig.action.charAt(0).toUpperCase() + modalConfig.action.slice(1)} completed successfully`);
            setModalConfig(null);
            setCountdown(WARNING_COUNTDOWN);
        } catch (error) {
            console.error("Error confirming action:", error);
            showModal({
                title: 'Action Failed',
                message: `Failed to perform ${modalConfig.action}. ${(error as Error).message}`,
                type: 'error'
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancel = () => { if (!isSubmitting) { setModalConfig(null); setCountdown(WARNING_COUNTDOWN); } };
    const handleDelete = (id: string) => setModalConfig({ isOpen: true, action: 'delete', data: { id }, message: `Are you sure you want to delete record ${id}?` });
    const handleDeleteSelected = () => setModalConfig({ isOpen: true, action: 'deleteMultiple', data: { ids: selectedIds }, message: `Are you sure you want to delete ${selectedIds.length} records?` });
    const handleDeleteColumn = async() => {
        const columnLabel = fieldConfigs.find(f => f.key == selectedColumnToDelete)?.label;
        setModalConfig({ isOpen: true, action: 'deleteColumn', message: `Are you sure you want to delete column with name ${columnLabel}?`
        });}

    const handleEditSave = async (id: string, field: string) => {
        if (isSubmitting || !editingCell) return;

        const itemToUpdate = data.find(item => item.id === id);
        if (!itemToUpdate) {
            setEditingCell(null);
            return;
        }

        // Determine if value actually changed (handling potential type mismatches)
        const oldValue = itemToUpdate[field];
        const fieldConfig = fieldConfigs.find(f => f.key === field);
        const isNumber = fieldConfig?.formattedType === 'number';
        const newValue = isNumber ? parseFloat(editValue) : editValue;

        if (oldValue !== newValue && !(isNumber && isNaN(newValue as number) && isNaN(oldValue as number))) {
            setIsSubmitting(true);
            try {
                await updateData(id, { ...itemToUpdate, [field]: newValue });

                // Update local state directly to prevent re-fetch and maintain row order
                const updatedData = data.map(item => item.id === id ? { ...item, [field]: newValue } : item);
                setData(updatedData);
                setFilteredData(updatedData);
            } catch (error) {
                console.error("Error saving edit:", error);
                await fetchData(); // Refresh on error
            } finally {
                setIsSubmitting(false);
            }
        }

        setEditingCell(null);
        setEditValue('');
    };

    const handleCellDoubleClick = (id: string, field: FieldConfig, value: string) => {
        if (!field.isEditable || isSubmitting) return;
        setEditingCell({ id, field });
        setEditValue(value);
    };

    const addFilter = () => setFilters([...filters, { field: '', operator: '', value: '' }]);

    //Method to update the filters basad on the type, Field, Operator, Value
    const updateFilter = (index: number, filterInputType: string, input: string) => {
        const newFilters = [...filters];
        (newFilters[index] as any)[filterInputType] = input;
        //Resets the filter if the user change the field name
        if (filterInputType === 'field') {
            newFilters[index].operator = '';
            newFilters[index].value = '';
        }
        setFilters(newFilters);
        if (filterInputType === 'value'){
            setCurrentPage(1);
        }
    };

    const removeFilter = (index: number) => setFilters(filters.filter((_, i) => i !== index));

    const isoStringFormattedDateTime = (isoString : string) => {
        const date = new Date(isoString);
        // Readable Date + Time (e.g., "Sep 12, 2026, 4:28 AM")
        return new Intl.DateTimeFormat('en-US', {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(date)
    }

    const mainCollectionAreaOptions = () => {
        return (
            <>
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
            </>
        )
    }
    const mainDisposalAreaOptions = () => {
        return (
            <>
                <option value="">Select Method</option>
                <option value="Composting">Composting</option>
                <option value="Anaerobic Digestion">Anaerobic Digestion</option>
                <option value="Recycling">Recycling</option>
                <option value="Landfill">Landfill</option>
            </>
        )
    }


    const mainCollectionPointOptions = () => {
        return (
            <>
                <option value="">Select Collection Point</option>
                {collectionPoints.allPoints.map(point => {
                    return (
                        <option key={point.id} value={point.id}>
                            {CollectionPointUtil.getDisplayNameById(collectionPoints.allPoints, point.id)}
                        </option>
                    )
                })}
            </>
        )
    }

    const renderCellContent = (item: any, column: typeof fieldConfigs[0], index: number) => {
        if (column.key === 'index') return (currentPage - 1) * pageSize + index + 1;
        if (column.key === 'actions') return <button className="btn-action btn-reject" onClick={() => handleDelete(item.id)} disabled={isSubmitting}>Delete</button>;

        if (editingCell?.id === item.id && editingCell?.field.key === column.key) {
            const type = editingCell?.field.formattedType ?? 'text'

            if (editingCell?.field.type === "boolean") {
                return (
                    <select
                        name={editingCell?.field.key}
                        value={editValue}
                        onChange={(e) => {
                            const isTrue = e.target.value === 'true';
                            setEditValue(String(isTrue));
                        }}
                        onBlur={() => {
                            if (!isSubmitting) {
                                handleEditSave(item.id, column.key);
                            }
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleEditSave(item.id, column.key);
                            }
                            if (e.key === 'Escape') {
                                setEditingCell(null);
                                setEditValue('');
                            }
                        }}
                        autoFocus
                        disabled={isSubmitting}
                    >
                        <option value="true">True</option>
                        <option value="false">False</option>
                    </select>
                );
            } else if (editingCell?.field.key === "main_collection_area") {
                return (
                    <select
                        name={column.key}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => {
                            if (!isSubmitting) handleEditSave(item.id, column.key);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleEditSave(item.id, column.key);
                            }
                            if (e.key === 'Escape') {
                                setEditingCell(null);
                                setEditValue('');
                            }
                        }}
                        autoFocus
                        disabled={isSubmitting}
                    >
                        {mainCollectionAreaOptions()}
                    </select>
                );
            } else if (editingCell?.field.key === "main_disposal_method") {
                return (
                    <select
                        name={column.key}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => {
                            if (!isSubmitting) handleEditSave(item.id, column.key);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleEditSave(item.id, column.key);
                            }
                            if (e.key === 'Escape') {
                                setEditingCell(null);
                                setEditValue('');
                            }
                        }}
                        autoFocus
                        disabled={isSubmitting}
                    >
                        {mainDisposalAreaOptions()}
                    </select>
                );
            } else if(editingCell?.field.key == "collection_point_id"){
                return (
                    <select
                        name={column.key}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => {
                            if (!isSubmitting) handleEditSave(item.id, column.key);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleEditSave(item.id, column.key);
                            }
                            if (e.key === 'Escape') {
                                setEditingCell(null);
                                setEditValue('');
                            }
                        }}
                        autoFocus
                        disabled={isSubmitting}
                    >
                        {mainCollectionPointOptions()}
                    </select>
                );
            } else {
                return (
                    <input
                        value={editValue}
                        type={type}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => !isSubmitting && handleEditSave(item.id, column.key)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleEditSave(item.id, column.key);
                            }
                            if (e.key === 'Escape') {
                                setEditingCell(null);
                                setEditValue('');
                            }
                        }}
                        autoFocus
                        disabled={isSubmitting}
                        style={{
                            width: "100%"
                        }}
                    />
                );
            }
        }

        const cellValue = item[column.key];
        let displayValue = cellValue !== null && cellValue !== undefined && cellValue !== ''
            ? String(cellValue)
            : '\u00A0'; // Fallback to non-breaking space for empty values
        if(column.key=="updated_at" || column.key=="created_at"){
            displayValue = isoStringFormattedDateTime(displayValue);
        }
        else if(column.key=="collection_point_id"){
            displayValue = CollectionPointUtil.getDisplayNameById(collectionPoints.allPoints, displayValue)
        }
        return (
            <div
                onDoubleClick={() => handleCellDoubleClick(item.id, column, cellValue ?? '')}
                style={{
                    minHeight: '1.5rem',
                    width: '100%',
                    display: 'block',
                    cursor: column.isEditable ? 'pointer' : "default"
                }}
            >
                {displayValue}
            </div>
        );
    };

    const startResizing = (e: React.MouseEvent, key: string) => {
        const startX = e.pageX, startWidth = columnWidths[key] || 150;
        const onMouseMove = (moveEvent: MouseEvent) => setColumnWidths(prev => ({ ...prev, [key]: Math.max(50, startWidth + moveEvent.pageX - startX) }));
        const onMouseUp = () => { document.removeEventListener('mousemove', onMouseMove); document.removeEventListener('mouseup', onMouseUp); };
        document.addEventListener('mousemove', onMouseMove); document.addEventListener('mouseup', onMouseUp);
    };

    const tabStyle = (tab: 'data' | 'config') => ({
        padding: '0.75rem 1.5rem', cursor: 'pointer', borderBottom: activeTab === tab ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: activeTab === tab ? 'var(--sidebar-primary)' : 'var(--text)', fontWeight: activeTab === tab ? 600 : 400, backgroundColor: 'transparent',
        borderTop: 'none', borderLeft: 'none', borderRight: 'none', fontSize: '1rem', transition: 'all 0.2s ease'
    });

    const renderInsertFormField = (
        field: FieldConfig,
        value: FormFieldValue,
        onChange: (val: FormFieldValue) => void
    ) => {
        // Safely normalize value to a string for inputs/selects
        const displayValue = value != null ? String(value) : '';

        if (field.key === 'main_disposal_method') {
            return (
                <FormDropdown
                    id={`insert-${field.key}`}
                    label={`${field.label}${field.unit ? ` (${field.unit})` : ''}`}
                    value={displayValue}
                    onChange={(e) => onChange(e.target.value)}
                    options={[
                        { value: '', label: 'Select Method' },
                        { value: 'Composting', label: 'Composting' },
                        { value: 'Anaerobic Digestion', label: 'Anaerobic Digestion' },
                        { value: 'Recycling', label: 'Recycling' },
                        { value: 'Landfill', label: 'Landfill' },
                    ]}
                />
            );
        }

        if (field.key === 'main_collection_area') {
            return (
                <select
                    id={`insert-${field.key}`}
                    value={displayValue}
                    onChange={(e) => onChange(e.target.value)}
                    className="form-input"
                >
                    {mainCollectionAreaOptions()}
                </select>
            );
        }

        if (field.key === 'collection_point_id'){
            return (
                <FormDropdown
                    id={`insert-${field.key}`}
                    label={`${field.label}${field.unit ? ` (${field.unit})` : ''}`}
                    value={displayValue}
                    onChange={(e) => onChange(e.target.value)}
                    options={CollectionPointUtil.getDropdownList(collectionPoints.allPoints)}
                />
            )
        }

        if (field.type === 'boolean') {
            return (
                <select
                    id={`insert-${field.key}`}
                    value={displayValue}
                    onChange={(e) => onChange(e.target.value)}
                    className="form-input"
                >
                    <option value="true">True</option>
                    <option value="false">False</option>
                </select>
            );
        }

        return (
            <FormInput
                id={`insert-${field.key}`}
                label={`${field.label}${field.unit ? ` (${field.unit})` : ''}`}
                type={field.type}
                value={displayValue}
                onChange={(e) => {
                    if (field.formattedType === 'number') {
                        const parsed = parseFloat(e.target.value);
                        onChange(isNaN(parsed) ? 0 : parsed);
                    } else {
                        onChange(e.target.value);
                    }
                }}
            />
        );
    };

    // Shared style for filter controls
    const inputStyle: React.CSSProperties = {
        padding: '0.25rem 0.5rem',
        borderRadius: '0.5rem',
        border: '1px solid var(--border)',
        boxSizing: 'border-box',
        height: '2.5rem',
        fontSize: '1rem'
    };

    return (
        <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
            {isInsertModalOpen && (
                <FormModal
                    title="Insert New Row"
                    busy={isSubmitting}
                    onCancel={() => setIsInsertModalOpen(false)}
                    onSubmit={handleInsert}
                    submitLabel="Insert"
                    submitActionName="Insert row"
                    showSuccess={false}
                >
                        {fieldConfigs
                            .filter((c) => c.isPublic)
                            .map((field) => (
                                field.key === 'main_collection_area' || field.type === 'boolean'
                                ? <div key={field.key} className="form-group">
                                    {renderInsertFormField(
                                        field,
                                        newRowData[field.key],
                                        (updatedValue) =>
                                            setNewRowData((prev: Record<string, unknown>) => ({
                                                ...prev,
                                                [field.key]: updatedValue,
                                            }))
                                    )}
                                </div>
                                : <div key={field.key}>{renderInsertFormField(
                                    field,
                                    newRowData[field.key],
                                    (updatedValue) => setNewRowData((prev: Record<string, unknown>) => ({
                                        ...prev,
                                        [field.key]: updatedValue,
                                    }))
                                )}</div>
                            ))
                        }
                </FormModal>
            )}
            {/* Add Column Popup Modal */}
            {isAddColumnModalOpen && (
                <FormModal
                    title="Add New Column"
                    busy={isSubmitting}
                    onCancel={() => setIsAddColumnModalOpen(false)}
                    onSubmit={handleAddColumn}
                    submitLabel="Add"
                    submitActionName="Add column"
                    showSuccess={false}
                >
                        <FormInput
                            id="add-column-label"
                            label="Column Name"
                            type="text"
                            required
                            value={newColumnConfig.colLabel}
                            onChange={(e) => setNewColumnConfig(prev => ({ ...prev, colLabel: e.target.value }))}
                            placeholder="e.g. Dry Waste Landscape"
                        />

                        <FormDropdown
                            id="select-column-type"
                            label="Data Type"
                            value={newColumnConfig.colType}
                            onChange={(e) => setNewColumnConfig(prev => ({ ...prev, colType: e.target.value as ColumnType }))}
                            options={[
                                { value: 'text', label: 'Text' },
                                { value: 'numeric', label: 'Number' },
                                { value: 'boolean', label: 'Boolean' },
                                { value: 'date', label: 'Date' },
                            ]}
                        />
                        <FormInput
                            id="add-column-unit"
                            label="Unit (optional)"
                            type="text"
                            maxLength={20}
                            value={newColumnConfig.unit}
                            onChange={(e) => setNewColumnConfig(prev => ({ ...prev, unit: e.target.value }))}
                            placeholder="e.g. kg"
                        />
                        {newColumnConfig.colType && (
                             <div style={{ marginBottom: '1rem' }}>
                                 { newColumnConfig.colType == "boolean" ? (
                                         <>
                                         <label htmlFor="column-default-value" className="form-label">Default Value</label>
                                         <select
                                            id = "column-default-value"
                                            value={newColumnConfig.defaultValue}
                                            onChange={(e) => setNewColumnConfig(prev => ({ ...prev, defaultValue: e.target.value }))}
                                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', boxSizing: 'border-box', height: '2.5rem', fontSize: '1rem' }}
                                        >
                                            <option value="">Select Value</option>
                                            <option value="true">True</option>
                                             <option value="false">False</option>
                                         </select>
                                         </>
                                     ) : (
                                         <FormInput
                                             id="column-default-value"
                                             label="Default Value"
                                             type={formatFieldType(newColumnConfig.colType)}
                                             value={newColumnConfig.defaultValue}
                                             onChange={(e) => setNewColumnConfig(prev => ({ ...prev, defaultValue: e.target.value }))}
                                         />
                                    )
                                }
                            </div>
                        )}

                </FormModal>
            )}

            {/* Delete Column Popup Modal */}
            {isDeleteColumnModalOpen && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '0.5rem', minWidth: '400px', maxHeight: '80vh', overflowY: 'auto' }}>
                        <h3 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Delete Column</h3>
                        <p style={{ marginBottom: '1rem', color: '#666' }}>Select the column you want to remove:</p>

                        <div style={{ marginBottom: '1rem' }}>
                            <select
                                value={selectedColumnToDelete}
                                onChange={(e) => {
                                    setSelectedColumnToDelete(e.target.value)}
                                }
                                style={{ width: '100%', padding: '0.5rem' }}
                            >
                                <option value="" key = "">
                                    Columns
                                </option>
                                {fieldConfigs.filter(f => f.isDeletable).map(field => (
                                    <option key={field.key} value={field.key}>
                                        {field.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                            <button onClick={handleDeleteColumn} className="btn-action btn-reject">Delete</button>
                            <button onClick={() => setIsDeleteColumnModalOpen(false)} className="btn-action">Cancel</button>
                        </div>
                    </div>
                </div>
            )}
            {modalConfig?.isOpen && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '0.5rem', minWidth: '400px' }}>
                        <h3>Confirm Action</h3>
                        <p>{modalConfig.message}</p>
                        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                            <button
                                onClick={handleConfirm}
                                className="btn-action btn-approve"
                                disabled={countdown > 0 || isSubmitting}
                            >
                                {isSubmitting ? 'Processing...' : (countdown > 0 ? `Wait (${countdown}s)` : 'Confirm')}
                            </button>
                            <button onClick={handleCancel} className="btn-action" disabled={isSubmitting}>Cancel</button>
                        </div>
                    </div>
                </div>
            )}
            <h2 className="green-header">Data Management</h2>
            <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '2rem' }}>
                <button style={tabStyle('data')} onClick={() => setActiveTab('data')}>Data</button>
                <button style={tabStyle('config')} onClick={() => setActiveTab('config')}>Form Configuration</button>
            </div>
            {activeTab === 'config' && (
                <div style={{ padding: '1rem' }}>
                    <h3 className="green-header">Select Fields for Submission Form</h3>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {Object.values(fieldConfigs).filter(d=> d.isPublic).map(c => (
                            <li key={c.key} style={{ padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={c.isInForm} disabled={pendingFormField !== null} onChange={() => toggleField(c.key)} />
                                    {c.label}{c.unit ? ` (${c.unit})` : ''}
                                </label>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {activeTab === 'data' && (
                <>
                    <div style={{ marginBottom: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        {/* Row & Data Controls Group */}
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <button onClick={openInsertModal} className="btn-action btn-approve">Insert Row</button>
                            <button onClick={addFilter} className="btn-action btn-approve">Add Filter</button>
                            <button
                                onClick={handleDeleteSelected}
                                className="btn-action btn-reject"
                                disabled={selectedIds.length === 0}
                                style={{ opacity: selectedIds.length === 0 ? 0.5 : 1 }}
                            >
                                Delete Selected ({selectedIds.length})
                            </button>
                        </div>

                        {/* Prominent Vertical Separator Bar */}
                        <div
                            style={{
                                width: '2px',
                                height: '2rem',
                                backgroundColor: 'var(--border)',
                                opacity: 0.8,
                                borderRadius: '1px'
                            }}
                        />

                        {/* Column / Schema Management Group */}
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <button onClick={openAddColumnModal} className="btn-action btn-approve">
                                Add Column
                            </button>
                            <button onClick={openDeleteColumnModal} className="btn-action btn-reject">
                                Delete Column
                            </button>
                        </div>
                    </div>
                    {filters.map((filter, index) => {
                        const field = fieldConfigs.find(f => f.key === filter.field);
                        const fieldType = field?.type;
                        const formattedFieldType = field?.formattedType;
                        const isNumericalOrDate = formattedFieldType === 'number' || formattedFieldType === 'date';
                        const showValueInput = filter.field && (!isNumericalOrDate || filter.operator);

                        return (
                            <div key={index} style={{ marginBottom: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                {/* Column Select */}
                                <select
                                    value={filter.field}
                                    onChange={(e) => updateFilter(index, 'field', e.target.value)}
                                    style={inputStyle}
                                >
                                    <option value="">Select Column</option>
                                    {fieldConfigs.map(f => (
                                        <option key={f.key} value={f.key}>{f.label}</option>
                                    ))}
                                </select>

                                {/* Operator Select */}
                                {filter.field && isNumericalOrDate && (
                                    <select
                                        value={filter.operator}
                                        onChange={(e) => updateFilter(index, 'operator', e.target.value)}
                                        style={inputStyle}
                                    >
                                        <option value="">Select Operation</option>
                                        {formattedFieldType === 'date' ? (
                                            <>
                                                <option value=">">After</option>
                                                <option value="<">Before</option>
                                                <option value="=">On</option>
                                            </>
                                        ) : (
                                            <>
                                                <option value=">">Greater Than</option>
                                                <option value="<">Smaller Than</option>
                                                <option value="=">Equal</option>
                                            </>
                                        )}
                                    </select>
                                )}

                                {/* Value Input */}
                                {showValueInput && (
                                    fieldType === 'boolean' ? (
                                        <select value={filter.value} onChange={(e) => updateFilter(index, 'value', e.target.value)} style={inputStyle}>
                                            <option value="">Select Value</option>
                                            <option value="true">True</option>
                                            <option value="false">False</option>
                                        </select>
                                    ) : filter.field === 'main_collection_area' ? (
                                        <select value={filter.value} onChange={(e) => updateFilter(index, 'value', e.target.value)} style={inputStyle}>
                                            {mainCollectionAreaOptions()}
                                        </select>
                                    ) : filter.field === 'main_disposal_method' ? (
                                        <select value={filter.value} onChange={(e) => updateFilter(index, 'value', e.target.value)} style={inputStyle}>
                                            {mainDisposalAreaOptions()}
                                        </select>

                                    ) : filter.field === "collection_point_id" ? (
                                        <FilterDropdown
                                            value={filter.value}
                                            onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                            style={inputStyle}
                                            options={CollectionPointUtil.getDropdownList(collectionPoints.allPoints)}
                                        />
                                    ) : (
                                        <input
                                            type={formattedFieldType === 'date' ? 'date' : formattedFieldType === 'number' ? 'number' : 'text'}
                                            value={filter.value}
                                            onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                            placeholder="Value"
                                            style={inputStyle}
                                        />
                                    )
                                )}

                                {/* Remove Button */}
                                <img
                                    src="/circle-minus.png"
                                    alt="Remove"
                                    onClick={() => removeFilter(index)}
                                    style={{ width: '1.5rem', height: '1.5rem', cursor: 'pointer', transition: 'filter 0.2s' }}
                                />
                            </div>
                        );
                    })}
                    <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '600px', maxWidth: '100%', position: 'relative' }}>
                        <table className="data-table" style={{ tableLayout: 'fixed', width: '100%' }}>
                            <thead>
                                <tr>
                                    <th style={{ width: '50px' }}><input type="checkbox" onChange={toggleSelectAll} checked={selectedIds.length === filteredData.length && filteredData.length > 0} /></th>
                                    {getAllFields().map(column => (
                                        <th key={column.key} style={{ width: columnWidths[column.key] || '150px' }}>
                                             {column.label}{column.unit ? ` (${column.unit})` : ''}
                                            <div onMouseDown={(e) => startResizing(e, column.key)} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '5px', cursor: 'col-resize', background: 'transparent' }} />
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {filteredData.map((item, index) => (
                                    <tr key={item.id}>
                                        <td><input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} /></td>
                                        {getAllFields().map(column => (
                                            <td key={column.key} style={{ width: columnWidths[column.key] || '150px', overflowWrap: 'break-word', wordWrap: 'break-word', whiteSpace: 'normal' }}>
                                                {renderCellContent(item, column, index)}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    
                    {/* Pagination Controls */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem', padding: '0 1rem' }}>
                        <div style={{ color: 'var(--text)', opacity: 0.7 }}>
                            Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, totalItems)} of {totalItems} entries
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <button 
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))} 
                                disabled={currentPage === 1}
                                className="btn-action"
                                style={{ opacity: currentPage === 1 ? 0.5 : 1 }}
                            >
                                Previous
                            </button>
                            
                            <div style={{ display: 'flex', gap: '0.25rem' }}>
                                {[...Array(totalPages)].map((_, i) => {
                                    const pageNum = i + 1;
                                    // Only show a limited number of page buttons
                                    if (pageNum === 1 || pageNum === totalPages || (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)) {
                                        return (
                                            <button
                                                key={pageNum}
                                                onClick={() => setCurrentPage(pageNum)}
                                                className={`btn-action ${currentPage === pageNum ? 'btn-approve' : ''}`}
                                                style={{ minWidth: '2.5rem' }}
                                            >
                                                {pageNum}
                                            </button>
                                        );
                                    } else if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                                        return <span key={pageNum} style={{ padding: '0 0.5rem' }}>...</span>;
                                    }
                                    return null;
                                })}
                            </div>

                            <button 
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} 
                                disabled={currentPage === totalPages || totalPages === 0}
                                className="btn-action"
                                style={{ opacity: (currentPage === totalPages || totalPages === 0) ? 0.5 : 1 }}
                            >
                                Next
                            </button>

                            <select 
                                value={pageSize} 
                                onChange={(e) => { setPageSize(parseInt(e.target.value)); setCurrentPage(1); }}
                                style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem' }}
                            >
                                <option value={10}>10 per page</option>
                                <option value={25}>25 per page</option>
                                <option value={50}>50 per page</option>
                                <option value={100}>100 per page</option>
                            </select>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};
export default DataManagement
