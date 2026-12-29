import type { runAssistantQuery } from '../services/aiAssistantService.js';

// Keep each tool name paired with its validated arguments and exact result (including
// resolved filters, coverage, timestamps and per-side evidence for comparisons).
export type QueryOutcome = Awaited<ReturnType<typeof runAssistantQuery>>;
type Batch = Extract<QueryOutcome, { status: 'SUCCESS' | 'NO_DATA' }>;
export type Analysis = Batch['analyses'][number];
export type ResultOf<Name extends Analysis['name']> = Extract<Analysis, { name: Name }>['result'];

export interface DisplayRow {
    label: string;
    value: number | null;
    recordCount?: number;
    rank?: number;
    percentage?: number | null;
    partial?: boolean;
    baseline?: number | null;
    comparison?: number | null;
    absoluteChange?: number | null;
    percentageChange?: number | null;
    // Percentage thresholds plot a percentage but compare two weights.
    comparisonUnit?: string;
    target?: number;
    achieved?: boolean;
}

export interface Calculation {
    label: string;
    formula: string;
    inputs: Record<string, number | null>;
    result: number | null;
    unit: string;
}

export interface Presentation {
    message: string;
    warnings: string[];
    // The table and the chart share the same unrounded values. Nulls are gaps.
    visualisation: {
        type: 'CARD' | 'BAR' | 'LINE' | 'TABLE' | 'NONE';
        unit: string;
        rows: DisplayRow[];
    };
    calculationDetails: Calculation[];
}

type PresentedBatch = Omit<Batch, 'analyses' | 'status'> & {
    analyses: (Analysis & Presentation)[];
};
type PresentedOutcome = Exclude<QueryOutcome, Batch>
    | (PresentedBatch & { status: 'SUCCESS' })
    | (PresentedBatch & { status: 'NO_DATA' });

export interface AssistantError {
    success: false;
    status: 'ERROR';
    code: string;
    message: string;
}

export type AssistantReply = PresentedOutcome & { success: true; message: string; generatedAt: string; edited?: boolean };
export type SavedAssistantReply = AssistantReply & {
    conversationId: string;
    messageId: string;
    turn: number;
    rerunOf: string | null;
};
export type AssistantResponse = SavedAssistantReply | AssistantError;
