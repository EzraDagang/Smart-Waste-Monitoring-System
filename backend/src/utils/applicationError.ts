import {LogLevels, logService} from "./logger.js";

export class ApplicationError extends Error {
    public readonly success = false;
    public readonly errorType: string;
    public readonly statusCode: number;
    public readonly details?: any;
    public readonly message: string

    constructor(errorType: string, message: string, statusCode: number = 500, details?: any) {
        super(message);
        this.errorType = errorType;
        this.statusCode = statusCode;
        this.details = details;
        this.message = message;

        // Ensures prototype chain is correct when extending native Error in TypeScript
        Object.setPrototypeOf(this, new.target.prototype);
    }

    /**
     * Factory 1: Converts a failed external fetch response into an ApplicationError
     */
    static async fromExternalResponse(response: Response, defaultMessage: string): Promise<ApplicationError> {
        let errorType = "UPSTREAM_ERROR";
        let message = defaultMessage;
        let errorDetails = null;

        try {
            const errorData = await response.json();
            errorType = errorData.code || "EXTERNAL_VALIDATION_ERROR";
            message = errorData.message || defaultMessage;
            errorDetails = errorData;
        } catch {
            message = response.statusText || defaultMessage;
        }

        return new ApplicationError(errorType, message, response.status, errorDetails);
    }

    /**
     * Factory 2: Converts caught database errors (Postgres, Supabase), network errors, or strings into an ApplicationError
     */
    static fromCaughtError(error: any, defaultMsg: string): ApplicationError {
        if (error instanceof ApplicationError) {
            return error;
        }

        // 2. Early string / null checks
        if (!error) {
            return new ApplicationError("INTERNAL_ERROR", defaultMsg, 500);
        }

        if (typeof error === 'string') {
            return new ApplicationError("INTERNAL_ERROR", error, 400);
        }

        // 3. Extract error code across Drizzle, node-postgres, postgres.js, and Supabase wrappers
        const errorCode =
            error.code ||
            error.cause?.code ||
            error.originalError?.code ||
            error.cause?.originalError?.code;

        // Safe logging object preserving non-enumerable Error details
        const logDetails = {
            name: error.name,
            message: error.message,
            code: errorCode,
            detail: error.detail || error.cause?.detail,
            constraint: error.constraint || error.cause?.constraint_name || error.cause?.constraint,
            cause: error.cause
        };

        logService(
            "utils/applicationError",
            "fromCaughtError",
            LogLevels.DEBUG,
            "An error is being converted",
            JSON.stringify(logDetails, null, 2)
        );

        let errorType = "INTERNAL_ERROR";
        let message = error.details || error.message || defaultMsg;
        let statusCode;

        switch (errorCode) {
            // Postgres / Database Driver Error Codes
            case '23505': // Unique Violation
                errorType = "VALIDATION_ERROR";
                message = "A record or column with this name already exists.";
                statusCode = 400;
                break;
            case '23502': // Not Null Violation
                errorType = "VALIDATION_ERROR";
                message = "Required fields cannot be empty.";
                statusCode = 400;
                break;
            case '23503': // Foreign Key Violation
                errorType = "VALIDATION_ERROR";
                message = "Referenced record or relationship does not exist.";
                statusCode = 400;
                break;
            case '22001': // String Data Right Truncation
                errorType = "VALIDATION_ERROR";
                message = "Input value is too long.";
                statusCode = 400;
                break;
            case '42703': // Undefined Column / Invalid Identifier
                errorType = "VALIDATION_ERROR";
                message = "Invalid column selection or parameter format.";
                statusCode = 400;
                break;
            case '23514': { // Check Constraint Violation
                errorType = "VALIDATION_ERROR";
                statusCode = 400;
                const constraintName =
                    error.constraint ||
                    error.cause?.constraint_name ||
                    error.message?.match(/violates check constraint "([^"]+)"/)?.[1] || "";

                message = constraintName
                    ? `A field value violates the "${constraintName}" constraint. Please check that all values are valid.`
                    : error.message || "One or more field values violate the required constraints.";
                break;
            }

            // Supabase / PostgREST Error Codes
            case 'PGRST116': // Single row query matched no rows
                errorType = "NOT_FOUND";
                message = "Requested record not found.";
                statusCode = 404;
                break;

            // Node.js / Fetch Network Error Codes
            case 'ECONNREFUSED':
            case 'ETIMEDOUT':
            case 'UND_ERR_CONNECT_TIMEOUT':
                errorType = "SERVICE_UNAVAILABLE";
                message = "The external service is currently offline or unreachable. Please try again later.";
                statusCode = 503;
                break;

            default:
                // Catch Drizzle ORM pre-execution validation errors or custom HTTP statuses
                if (error.name === 'DrizzleError' || error.constructor?.name?.includes('Drizzle')) {
                    errorType = "VALIDATION_ERROR";
                    statusCode = 400;
                } else {
                    statusCode = error.statusCode || 500;
                }
                break;
        }

        const applicationError = new ApplicationError(errorType, message, statusCode, error);
        logService("utils/applicationError", "fromCaughtError", LogLevels.DEBUG, "An error has been converted", applicationError);
        return applicationError;
    }
}