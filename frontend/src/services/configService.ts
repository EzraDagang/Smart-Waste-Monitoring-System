import { apiFetch } from "./apiFetch.ts";
import {fieldConfigAPIListTODataList, type FieldConfigAPIResponse} from "../types/FieldConfig.ts";

export const getConfig = async (key: string) => {
    return apiFetch(`/config/${key}`);
};

export const updateConfig = async (key: string, value: any) => {
    return apiFetch(`/config/${key}`, {
        method: 'POST',
        body: JSON.stringify({ value }),
    });
};

export const getColumnConfig = async () => {
    const data = await (apiFetch('/config/column') as Promise<FieldConfigAPIResponse[]>);
    return fieldConfigAPIListTODataList(data)
};

export const toggleFormConfig = async (colName: string) => {
    return apiFetch('/config/form', {
        method: 'POST',
        body: JSON.stringify({ colName }),
    });
};
