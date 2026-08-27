export interface FieldConfigAPIResponse{
    column_name: string;
    label: string;
    type: string;
    is_in_form: boolean;
    is_deletable: boolean;
}

export interface FieldConfig {
    key: string;
    label: string;
    type?: 'date' | 'numeric' | 'text' |'integer' | 'boolean';
    isInForm?: boolean;
    isDeletable?: boolean;
}

export const fieldConfigAPIListTODataList = (config: FieldConfigAPIResponse[]): FieldConfig[] => {
    if (!Array.isArray(config)) return [];
    return config.map((d: FieldConfigAPIResponse) => ({
        key: d.column_name,
        label: d.label,
        type: d.type as FieldConfig['type'],
        isInForm: d.is_in_form,
        isDeletable: d.is_deletable,
    }));
};

export const formatFieldType = (type: string) =>{
    return (type === 'numeric' || type === 'integer') ? 'number' : (type === 'date' ? 'date' : 'text');
}