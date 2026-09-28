// Shared helper to format DB codes and unexpected exceptions into safe, friendly messages
const getFriendlyErrorMessage = (error: any, defaultMsg: string): string => {
    if (!error) return defaultMsg;

    // Direct string passed from service or custom throw
    if (typeof error === 'string') return error;

    // Postgres / Database Driver Error Codes
    switch (error.code) {
        case '23505': // Unique Violation
            return "A record or column with this name already exists.";
        case '23502': // Not Null Violation
            return "Required fields cannot be empty.";
        case '23503': // Foreign Key Violation
            return "Referenced record or relationship does not exist.";
        case '22001': // String Data Right Truncation
            return "Input value is too long.";
        case '42703': // Undefined Column / Invalid Identifier
            return "Invalid column selection or parameter format.";
        case 'PGRST116': // Single row query matched no rows
            return "Requested record not found.";
        default:
            return error.details || error.message || defaultMsg;
    }
};

export default getFriendlyErrorMessage;
