import type {Request, Response} from 'express';

export enum LogLevels {
    INFO = "INFO",
    WARN = "WARN",
    ERROR = "ERROR",
    DEBUG = "DEBUG"
}

export const logService = (script: string, method:string, level:LogLevels, message: string, data?: any) => {
    console.log(`[${new Date().toISOString()}] [${script}.${method}] [${level}] - ${message} ${data ? '| Data: ' + JSON.stringify(data) : ''}`);
}

export const logController = (req: Request, res: Response, level: LogLevels, message: string, durationMs?: number, data?: any) => {
    const timestamp = new Date().toISOString();
    const routeContext = `[HTTP:${req.method} ${req.baseUrl}${req.path}]`;
    const statusCode = res.statusCode ? `[Status: ${res.statusCode}]` : '';
    const duration = durationMs !== undefined ? `[${durationMs}ms]` : '';
    const payload = data !== undefined ? `| Params/Query: ${JSON.stringify(data)}` : '';

    console.log(`[${timestamp}] ${routeContext} [${level}] ${statusCode} ${duration} - ${message} ${payload}`);
};