import type { InputHTMLAttributes } from 'react';

export default function FilterValueInput(props: Readonly<InputHTMLAttributes<HTMLInputElement>>) {
    return <input {...props} />;
}
