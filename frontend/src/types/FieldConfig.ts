export interface FieldConfigAPIResponse{
    id: number;
    column_name: string;
    label: string;
    type: string;
    is_active: boolean;
    is_in_form: boolean;
    is_deletable: boolean;
    is_editable: boolean;
    is_public:boolean;
    unit?: string | null;
}

export interface FieldConfig {
    id?: number;
    key: string;
    label: string;
    type?: ColumnType
    formattedType?: FormattedColumnType
    isInForm?: boolean;
    isDeletable?: boolean;
    isEditable?: boolean;
    isPublic?: boolean;
    isActive?: boolean;
    unit?: string;
}

export type ColumnType = 'date' | 'numeric' | 'text' |'integer' | 'boolean'
export type FormattedColumnType = 'date' | 'text' | 'number'
export type FormFieldValue = string | number | boolean | null | undefined;

export const fieldConfigAPIListTODataList = (config: FieldConfigAPIResponse[]): FieldConfig[] => {
    if (!Array.isArray(config)) return [];
    return config.map((d: FieldConfigAPIResponse) => ({
        id: d.id,
        key: d.column_name,
        label: d.label,
        type: d.type as FieldConfig['type'],
        formattedType: formatFieldType(d.type as FieldConfig['type']),
        isInForm: d.is_in_form,
        isDeletable: d.is_deletable,
        isEditable: d.is_editable,
        isPublic: d.is_public,
        isActive: d.is_active,
        unit: d.unit ?? '',
    }));
};

//Required because boolean types are not supported by html
//Boolean types need to be filtered out first before using the format method
export const formatFieldType = (type: ColumnType | undefined): FormattedColumnType =>{
    return (type === 'numeric' || type === 'integer') ? 'number' : (type === 'date' ? 'date' : 'text');
}
