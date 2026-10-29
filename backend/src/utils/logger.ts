import type {Request, Response} from 'express';
import RemoteConfigService, {CONFIG_KEYS} from "../services/remoteConfigService.js";
export enum LogLevels {
    INFO = "INFO",
    WARN = "WARN",
    ERROR = "ERROR",
    DEBUG = "DEBUG"
}

const LOG_PRIORITIES: Record<LogLevels, number> = {
    [LogLevels.DEBUG]: 10,
    [LogLevels.INFO]: 20,
    [LogLevels.WARN]: 30,
    [LogLevels.ERROR]: 40
};

const needToLog = (levelLog: LogLevels): boolean => {
    // 2. Read the minimum allowed level from environment variables (default to INFO if not set)
    const envLevel = (RemoteConfigService.get<string>(CONFIG_KEYS.LOG_LEVEL, LogLevels.INFO).toUpperCase() as LogLevels) || LogLevels.INFO;


    const currentPriority = LOG_PRIORITIES[envLevel] ?? LOG_PRIORITIES[LogLevels.INFO];
    const targetPriority = LOG_PRIORITIES[levelLog] ?? 0;

    // 3. Only log if the target level meets or exceeds the configured threshold
    return targetPriority >= currentPriority;
};
// Universal standard ANSI escape sequences for terminal colors & reset
const Colors = {
    Reset: "\x1b[0m",
    Green: "\x1b[32m",   // INFO (Standard Green)
    Yellow: "\x1b[33m",  // WARN (Standard Yellow/Orange - universally supported)
    Red: "\x1b[31m",     // ERROR
    Blue: "\x1b[34m"     // DEBUG
};

function getColoredLevel(level: LogLevels): string {
    switch (level) {
        case LogLevels.INFO:
            return `${Colors.Green}[${level}]${Colors.Reset}`;
        case LogLevels.WARN:
            return `${Colors.Yellow}[${level}]${Colors.Reset}`;
        case LogLevels.ERROR:
            return `${Colors.Red}[${level}]${Colors.Reset}`;
        case LogLevels.DEBUG:
            return `${Colors.Blue}[${level}]${Colors.Reset}`;
        default:
            return `[${level}]`;
    }
}

export const formatData = (data: unknown): string => {
    if (data === undefined || data === null) return '';
    if (typeof data === 'object') {
        try {
            return JSON.stringify(data, null, 2);
        } catch {
            return '[Unserializable Object]';
        }
    }
    return String(data);
}

export const logService = (script: string, method: string, level: LogLevels, message: string, data?: any) => {
    if(!needToLog(level))
        return
    const coloredLevel = getColoredLevel(level);
    const formattedData = formatData(data);
    const dataClause = formattedData ? ` | Data: ${formattedData}` : '';

    console.log(
        `[${new Date().toISOString()}] [${script}.${method}] ${coloredLevel} ${message}${dataClause}`
    );
}
export const logController = (req: Request, res: Response, level: LogLevels, message: string, durationMs?: number, data?: any, baseUrl?: string, path?: string) => {
    if(!needToLog(level))
        return

    const timestamp = new Date().toISOString();
    const routeContext = `[HTTP:${req.method} ${baseUrl ?? req.baseUrl}${path ?? req.path}]`;
    const coloredLevel = getColoredLevel(level);
    const statusCode = res.statusCode ? `[Status: ${res.statusCode}]` : '';
    const duration = durationMs !== undefined ? `[${durationMs}ms]` : '';
    const payload = data !== undefined ? `| Details: ${JSON.stringify(data)}` : '';

    console.log(`[${timestamp}] ${routeContext} ${coloredLevel} ${statusCode} ${duration} - ${message} ${payload}`);
};