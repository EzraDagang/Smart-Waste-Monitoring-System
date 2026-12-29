import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Analysis, DisplayRow } from '../../types/assistant';
import { useAuth } from '../../context/AuthContext';
import { PERMISSIONS } from '../../constants/permissions';
import { amount } from './format';

function Chart({ visualisation, name }: Analysis) {
    const { type, rows, unit } = visualisation;
    const line = type === 'LINE';
    const kpi = name === 'getKpiPerformance';
    const data = name === 'compareWaste' ? rows.map((row, i) => ({ ...row, label: i ? 'Comparison' : 'Baseline' })) : rows;
    const tooltip = <Tooltip isAnimationActive={false} formatter={value => amount(Number(value), unit)}
        contentStyle={{ maxWidth: 280, whiteSpace: 'normal', overflowWrap: 'anywhere', borderRadius: 8 }}/>;
    return <figure className="wa-chart">
        <figcaption>{line ? 'Recorded values' : 'Group values'} ({unit}){kpi && ' · Dashed line shows the target'}</figcaption>
        <div>
            <ResponsiveContainer width="100%" height={line ? 230 : Math.max(126, data.length * 36 + 48)}>
                {line ? <LineChart data={data} margin={{ top: 12, right: 16, bottom: 4 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="#dce6e0"/>
                    <XAxis dataKey="label" minTickGap={24} tickLine={false} axisLine={false}/>
                    <YAxis width="auto" tickLine={false} axisLine={false}/>
                    {tooltip}
                    {kpi && <Line dataKey="target" name="Target" stroke="#a26917" strokeDasharray="5 4" dot={false} isAnimationActive={false}/>}
                    <Line dataKey="value" name="Recorded" stroke="#118554" strokeWidth={2.5} dot={{ r: 2 }}
                        isAnimationActive={false} connectNulls={false}/>
                </LineChart> : <BarChart layout="vertical" data={data} margin={{ right: 18, top: 6 }}>
                    <CartesianGrid horizontal={false} strokeDasharray="3 4" stroke="#dce6e0"/>
                    <XAxis type="number" tickLine={false} axisLine={false}/>
                    <YAxis type="category" dataKey="label" width={114} tickLine={false} axisLine={false}
                        interval={0} tickFormatter={(text: string) => text.length > 15 ? text.slice(0, 14) + '…' : text}/>
                    {tooltip}
                    <Bar dataKey="value" name="Recorded" fill="#15945c" maxBarSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}/>
                </BarChart>}
            </ResponsiveContainer>
        </div>
    </figure>;
}

const fields = {
    rank: 'Rank', label: 'Group', value: 'Value', percentage: 'Share', baseline: 'Baseline',
    comparison: 'Comparison', absoluteChange: 'Change', percentageChange: 'Change (%)',
    target: 'Target', achieved: 'Target met', recordCount: 'Records', partial: 'Partial',
};

function cell(row: DisplayRow, key: keyof typeof fields, unit: string) {
    const value = row[key];
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'string') return value;
    if (value == null) return key === 'value' ? 'No data' : 'Unavailable';
    if (key === 'rank' || key === 'recordCount') return value.toLocaleString('en-US');
    if (key === 'percentage' || key === 'percentageChange') return amount(value, '%');
    return amount(value, key === 'value' ? unit : row.comparisonUnit ?? unit);
}

export default function Visualisation({ analysis }: { analysis: Analysis }) {
    const { permissions } = useAuth();
    const [table, setTable] = useState(false);
    const { rows, unit, type } = analysis.visualisation;
    if (!rows.length || type === 'NONE') return null;
    if (type === 'CARD') return <div className="wa-number"><strong>{amount(rows[0].value, unit)}</strong>
        <span>{rows[0].label}</span></div>;
    const chart = type === 'LINE' || type === 'BAR';
    const review = analysis.result.applyTo === 'submission' && permissions.includes(PERMISSIONS.SUBMISSION_REVIEW);
    const columns = (Object.keys(fields) as (keyof typeof fields)[]).filter(key => rows.some(row => key in row));
    return <>
        {chart && <div className="wa-switch" role="group" aria-label="Result display">
            <button aria-pressed={!table} onClick={() => setTable(false)}>Chart</button>
            <button aria-pressed={table} onClick={() => setTable(true)}>Table</button>
        </div>}
        {chart && !table ? <Chart {...analysis}/> :
            <div className="wa-scroll" tabIndex={0}>
                <table aria-label="Analysis results"><thead><tr>
                    {columns.map(key => <th key={key}>{key === 'label' && type === 'LINE' ? 'Period' : fields[key]}</th>)}
                    {review && <th>Current record</th>}
                </tr></thead><tbody>
                    {rows.map((row, i) => {
                        const id = review && analysis.result.entries?.[i]?.id;
                        return <tr key={i}>{columns.map(key => <td key={key}>{cell(row, key, unit)}</td>)}
                            {review && <td>{id && <Link to={'/approve/' + encodeURIComponent(id)} target="_blank" rel="noopener">View record</Link>}</td>}
                        </tr>;
                    })}
                </tbody></table>
            </div>}
        {analysis.result.highest?.length ? <small>Highest — {analysis.result.highest.join(', ')} · Lowest — {analysis.result.lowest?.join(', ')}</small> : null}
    </>;
}
