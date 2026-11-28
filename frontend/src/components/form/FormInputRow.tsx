import type { ReactNode } from 'react';
import './FormInputRow.css';

type FormInputRowProps = {
    children: ReactNode;
    columns?: '1:1' | '2:1';
};

export default function FormInputRow({ children, columns = '1:1' }: Readonly<FormInputRowProps>) {
    return <div className={`input-row input-row--${columns === '2:1' ? 'two-one' : 'equal'}`}>
        {children}
    </div>;
}
