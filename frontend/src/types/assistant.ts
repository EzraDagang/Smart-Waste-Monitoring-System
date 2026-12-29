// Wire fields used by the chat. Numeric evidence and chart rows come from the backend.
export interface Conversation {
    id: string;
    title: string;
    turnCount: number;
    updatedAt: string;
}

export type Period = { startDate: string; endDate: string };
export type Filters = { collectionArea?: string; disposalMethod?: string; dataResource?: string };
export type EditScope = Filters & { period: Period & { kind: 'range' }; metric?: string };
export type FilterEdit = { index: number; scope: EditScope; baseline?: EditScope };

export interface Evidence {
    period: Period & { timeZone: string };
    filters: Filters;
    metric?: string;
    metrics?: string[];
    metricKey?: string;
    aggregation?: string | { method: string; per?: string };
    recordCount: number;
    submissionStatus: string;
    unit: string;
    fetchedAt: string;
    coverage?: { observedMonths: string[]; requestedMonthCount: number };
    targetPeriod?: Period;
    latest?: { date: string } | null;
}

export interface DisplayRow {
    label: string;
    value: number | null;
    recordCount?: number;
    percentage?: number | null;
    rank?: number;
    partial?: boolean;
    baseline?: number;
    comparison?: number;
    comparisonUnit?: string;
    absoluteChange?: number | null;
    percentageChange?: number | null;
    target?: number;
    achieved?: boolean;
}

export const tools = {
    getWasteSummary: 'Summary', compareWaste: 'Comparison', rankWaste: 'Ranking',
    getWasteTrend: 'Trend', getWasteDistribution: 'Distribution', getWasteComposition: 'Composition',
    filterWasteByThreshold: 'Threshold', getKpiPerformance: 'KPI performance',
};

export type Calculation = {
    label: string; formula: string; inputs: Record<string, number | null>; result: number | null; unit: string;
};

export interface Analysis {
    name: keyof typeof tools;
    args: Record<string, unknown>;
    message: string;
    warnings: string[];
    result: {
        status: 'SUCCESS' | 'NO_DATA';
        applyTo?: 'submission' | 'group' | 'percentageChange';
        entries?: { id?: string }[];
        highest?: string[];
        lowest?: string[];
    } & (Evidence | { baseline: Evidence; comparison: Evidence });
    visualisation: { type: 'BAR' | 'LINE' | 'CARD' | 'TABLE' | 'NONE'; unit: string; rows: DisplayRow[] };
    calculationDetails: Calculation[];
}

export type Reply = {
    message: string;
    model: string;
    generatedAt: string;
    edited?: boolean;
} & (
    | { status: 'SUCCESS' | 'NO_DATA'; analyses: Analysis[] }
    | { status: 'CLARIFICATION_REQUIRED'; matches?: string[] }
    | { status: 'UNSUPPORTED' }
);

export type SavedReply = Reply & { messageId: string; turn: number; conversationId: string; rerunOf: string | null };
export type ChatMessage = { id: string; turn: number } & (
    | { role: 'user'; question: string }
    | { role: 'assistant'; reply: Reply; rerunOf: string | null }
);
export type History = { conversation: Conversation; messages: ChatMessage[]; nextBeforeTurn: number | null };
export type ConversationList = { conversations: Conversation[]; nextOffset: number | null };
