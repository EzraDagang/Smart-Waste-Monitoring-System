import type { InputHTMLAttributes } from 'react';

type FormInputProps = InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    id: string;
};

export default function FormInput({ label, id, className, ...inputProps }: Readonly<FormInputProps>) {
    return <div className="form-group">
        <label className="form-label" htmlFor={id} style={{ color: '#000000' }}>{label}</label>
        <input id={id} {...inputProps} className={`form-input form-value-text${className ? ` ${className}` : ''}`} />
    </div>;
}
