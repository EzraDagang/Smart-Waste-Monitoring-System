import { describe, it, expect, vi, beforeEach } from "vitest";
import {ApplicationError} from "../../utils/applicationError.js";
import {LogLevels, logService} from "../../utils/logger.js";

// Mock the logService utility to verify side-effects
vi.mock("../../utils/logger.js", () => ({
    LogLevels: {
        DEBUG: "DEBUG",
        INFO: "INFO",
        WARN: "WARN",
        ERROR: "ERROR",
    },
    logService: vi.fn(),
}));

describe("ApplicationError Conversion & Construction Test Suite", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    // =========================================================================
    // 1. Constructor & Core Contract
    // =========================================================================
    describe("1. Constructor & Core Contract", () => {
        it("TC-01: Defaults statusCode to 500 when omitted", () => {
            const err = new ApplicationError("TEST_ERROR", "Test message");
            expect(err.statusCode).toBe(500);
        });

        it("TC-02: details property is undefined when omitted", () => {
            const err = new ApplicationError("TEST_ERROR", "Test message", 400);
            expect(err.details).toBeUndefined();
        });

        it("TC-03: success property is strictly false", () => {
            const err = new ApplicationError("TEST_ERROR", "Test message");
            expect(err.success).toBe(false);
        });

        it("TC-04: instanceof Error and instanceof ApplicationError both hold", () => {
            const err = new ApplicationError("TEST_ERROR", "Test message");
            expect(err).toBeInstanceOf(Error);
            expect(err).toBeInstanceOf(ApplicationError);
        });

        it("TC-05: Error.message mirrors the constructor message argument", () => {
            const message = "Custom error message";
            const err = new ApplicationError("TEST_ERROR", message);
            expect(err.message).toBe(message);
        });

        it("TC-06: Public fields are correctly populated and accessible", () => {
            const detailsObj = { foo: "bar" };
            const err = new ApplicationError("CUSTOM_TYPE", "Detail error", 422, detailsObj);

            expect(err.errorType).toBe("CUSTOM_TYPE");
            expect(err.message).toBe("Detail error");
            expect(err.statusCode).toBe(422);
            expect(err.details).toEqual(detailsObj);
            expect(err.success).toBe(false);
        });
    });

    // =========================================================================
    // 2. fromExternalResponse (External Fetch Conversion)
    // =========================================================================
    describe("2. fromExternalResponse", () => {
        it("TC-07: Uses body code as errorType when present in valid JSON", async () => {
            const mockResponse = new Response(
                JSON.stringify({ code: "INVALID_PAYLOAD", message: "Bad data" }),
                { status: 400 }
            );

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.errorType).toBe("INVALID_PAYLOAD");
        });

        it("TC-08: Falls back errorType to EXTERNAL_VALIDATION_ERROR when code is missing or falsy", async () => {
            const mockResponse = new Response(
                JSON.stringify({ message: "Bad data" }),
                { status: 400 }
            );

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.errorType).toBe("EXTERNAL_VALIDATION_ERROR");
        });

        it("TC-09: Uses body message instead of defaultMessage when present", async () => {
            const mockResponse = new Response(
                JSON.stringify({ code: "ERR", message: "API error message" }),
                { status: 400 }
            );

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.message).toBe("API error message");
        });

        it("TC-10: Falls back message to defaultMessage when body message is missing or falsy", async () => {
            const mockResponse = new Response(
                JSON.stringify({ code: "ERR" }),
                { status: 400 }
            );

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.message).toBe("Default msg");
        });

        it("TC-11: Full valid JSON body object attached as details", async () => {
            const bodyPayload = { code: "ERR", message: "Failed", extra: 123 };
            const mockResponse = new Response(JSON.stringify(bodyPayload), { status: 400 });

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.details).toEqual(bodyPayload);
        });

        it("TC-12: Uses response.statusText as message when JSON parsing fails", async () => {
            const mockResponse = {
                json: async () => {
                    throw new SyntaxError("Unexpected token");
                },
                status: 502,
                statusText: "Bad Gateway",
            } as unknown as Response;

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.message).toBe("Bad Gateway");
        });

        it("TC-13: Preserves errorType as UPSTREAM_ERROR when JSON parsing fails with statusText", async () => {
            const mockResponse = {
                json: async () => {
                    throw new SyntaxError("Invalid JSON");
                },
                status: 502,
                statusText: "Bad Gateway",
            } as unknown as Response;

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.errorType).toBe("UPSTREAM_ERROR");
        });

        it("TC-14: Sets details strictly to null when JSON parsing fails with statusText", async () => {
            const mockResponse = {
                json: async () => {
                    throw new SyntaxError("Invalid JSON");
                },
                status: 502,
                statusText: "Bad Gateway",
            } as unknown as Response;

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.details).toBeNull();
        });

        it("TC-15: Falls back message to defaultMessage when statusText is empty on JSON parse failure", async () => {
            const mockResponse = {
                json: async () => {
                    throw new SyntaxError("Invalid JSON");
                },
                status: 500,
                statusText: "",
            } as unknown as Response;

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.message).toBe("Default msg");
        });

        it("TC-16: Preserves errorType as UPSTREAM_ERROR when statusText is empty on JSON parse failure", async () => {
            const mockResponse = {
                json: async () => {
                    throw new SyntaxError("Invalid JSON");
                },
                status: 500,
                statusText: "",
            } as unknown as Response;

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.errorType).toBe("UPSTREAM_ERROR");
        });

        it("TC-17: Sets details strictly to null when statusText is empty on JSON parse failure", async () => {
            const mockResponse = {
                json: async () => {
                    throw new SyntaxError("Invalid JSON");
                },
                status: 500,
                statusText: "",
            } as unknown as Response;

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.details).toBeNull();
        });

        it("TC-18: statusCode mirrors response.status across various status codes", async () => {
            const mockResponse = new Response("Internal Error", { status: 503, statusText: "Service Unavailable" });

            const err = await ApplicationError.fromExternalResponse(mockResponse, "Default msg");
            expect(err.statusCode).toBe(503);
        });
    });

    // =========================================================================
    // 3. fromCaughtError — Input Guarding (Pre-Switch)
    // =========================================================================
    describe("3. fromCaughtError — Input Guarding", () => {
        it("TC-19: Returns identical ApplicationError instance unchanged without re-wrapping or logging", () => {
            const originalErr = new ApplicationError("EXISTING_TYPE", "Already wrapped", 400);

            const result = ApplicationError.fromCaughtError(originalErr, "Default msg");

            expect(result).toBe(originalErr);
            expect(logService).not.toHaveBeenCalled();
        });

        it("TC-20: Wraps string primitive as INTERNAL_ERROR / 400 with string as message", () => {
            const result = ApplicationError.fromCaughtError("Something went wrong string", "Default msg");

            expect(result.errorType).toBe("INTERNAL_ERROR");
            expect(result.statusCode).toBe(400);
            expect(result.message).toBe("Something went wrong string");
            expect(result.details).toBeUndefined();
        });

        it("TC-21: Wraps falsy error inputs (null, undefined, 0, false, empty string) as INTERNAL_ERROR / 500", () => {
            const falsyValues = [undefined, null, 0, false, ""];

            for (const val of falsyValues) {
                const result = ApplicationError.fromCaughtError(val, "Default fallback message");

                expect(result.errorType).toBe("INTERNAL_ERROR");
                expect(result.statusCode).toBe(500);
                expect(result.message).toBe("Default fallback message");
                expect(result.details).toBeUndefined();
            }
        });
    });

    // =========================================================================
    // 4. fromCaughtError — Error Code Extraction & Precedence Chain
    // =========================================================================
    describe("4. Error Code Extraction & Precedence Chain", () => {
        it("TC-22: Extracts code from top-level error.code", () => {
            const err = { code: "23505", message: "Conflict" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
        });

        it("TC-23: Extracts code from error.cause.code when top-level code missing", () => {
            const err = { cause: { code: "23502" } };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.message).toBe("Required fields cannot be empty.");
        });

        it("TC-24: Extracts code from error.originalError.code when top and cause codes missing", () => {
            const err = { originalError: { code: "23503" } };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.message).toBe("Referenced record or relationship does not exist.");
        });

        it("TC-25: Extracts code from error.cause.originalError.code when deeply nested", () => {
            const err = { cause: { originalError: { code: "22001" } } };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.message).toBe("Input value is too long.");
        });

        it("TC-26: High-level error.code takes precedence over nested error.cause.code", () => {
            const err = { code: "23505", cause: { code: "23502" } };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.message).toBe("A record or column with this name already exists.");
        });

        it("TC-27: Undefined code routed to default branch", () => {
            const err = { message: "Uncoded failure" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("INTERNAL_ERROR");
            expect(result.statusCode).toBe(500);
        });
    });

    // =========================================================================
    // 5. fromCaughtError — Postgres / Driver Codes
    // =========================================================================
    describe("5. Postgres / Driver Codes", () => {
        it("TC-28: 23505 Unique Violation -> VALIDATION_ERROR / 400", () => {
            const err = { code: "23505" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.statusCode).toBe(400);
            expect(result.message).toBe("A record or column with this name already exists.");
        });

        it("TC-29: 23502 Not Null Violation -> VALIDATION_ERROR / 400", () => {
            const err = { code: "23502" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.statusCode).toBe(400);
            expect(result.message).toBe("Required fields cannot be empty.");
        });

        it("TC-30: 23503 Foreign Key Violation -> VALIDATION_ERROR / 400", () => {
            const err = { code: "23503" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.statusCode).toBe(400);
            expect(result.message).toBe("Referenced record or relationship does not exist.");
        });

        it("TC-31: 22001 String Data Right Truncation -> VALIDATION_ERROR / 400", () => {
            const err = { code: "22001" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.statusCode).toBe(400);
            expect(result.message).toBe("Input value is too long.");
        });

        it("TC-32: 42703 Undefined Column -> VALIDATION_ERROR / 400", () => {
            const err = { code: "42703" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.statusCode).toBe(400);
            expect(result.message).toBe("Invalid column selection or parameter format.");
        });

        describe("23514 Check Constraint Violation Variations", () => {
            it("TC-33: Embeds constraint name from error.constraint", () => {
                const err = { code: "23514", constraint: "users_age_check" };
                const result = ApplicationError.fromCaughtError(err, "Default");
                expect(result.message).toBe(
                    'A field value violates the "users_age_check" constraint. Please check that all values are valid.'
                );
            });

            it("TC-34: Embeds constraint name from error.cause.constraint_name", () => {
                const err = { code: "23514", cause: { constraint_name: "chk_price_positive" } };
                const result = ApplicationError.fromCaughtError(err, "Default");
                expect(result.message).toBe(
                    'A field value violates the "chk_price_positive" constraint. Please check that all values are valid.'
                );
            });

            it("TC-35: Parses constraint name from regex in error.message", () => {
                const err = {
                    code: "23514",
                    message: 'new row for relation "products" violates check constraint "products_stock_min"',
                };
                const result = ApplicationError.fromCaughtError(err, "Default");
                expect(result.message).toBe(
                    'A field value violates the "products_stock_min" constraint. Please check that all values are valid.'
                );
            });

            it("TC-36: Falls back to raw error.message when constraint name is unresolvable", () => {
                const err = { code: "23514", message: "Generic database check failed" };
                const result = ApplicationError.fromCaughtError(err, "Default");
                expect(result.message).toBe("Generic database check failed");
            });

            it("TC-37: Falls back to generic constraint message when error.message is also missing", () => {
                const err = { code: "23514" };
                const result = ApplicationError.fromCaughtError(err, "Default");
                expect(result.message).toBe("One or more field values violate the required constraints.");
            });
        });

        it("TC-38: Matched Postgres error codes overwrite custom error.details / error.message", () => {
            const err = { code: "23505", details: "Custom detail string", message: "Custom raw message" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.message).toBe("A record or column with this name already exists.");
        });
    });

    // =========================================================================
    // 6. fromCaughtError — Supabase / PostgREST Codes
    // =========================================================================
    describe("6. Supabase / PostgREST Codes", () => {
        it("TC-39: PGRST116 -> NOT_FOUND / 404", () => {
            const err = { code: "PGRST116" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("NOT_FOUND");
            expect(result.statusCode).toBe(404);
            expect(result.message).toBe("Requested record not found.");
        });
    });

    // =========================================================================
    // 7. fromCaughtError — Network / Fetch Codes
    // =========================================================================
    describe("7. Network / Fetch Codes", () => {
        const networkCodes = ["ECONNREFUSED", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"];

        networkCodes.forEach((code, index) => {
            it(`TC-${40 + index}: ${code} -> SERVICE_UNAVAILABLE / 503`, () => {
                const err = { code };
                const result = ApplicationError.fromCaughtError(err, "Default");
                expect(result.errorType).toBe("SERVICE_UNAVAILABLE");
                expect(result.statusCode).toBe(503);
            });
        });

        it("TC-43: Returns standard network unreachable message for all connection errors", () => {
            const err = { code: "ECONNREFUSED" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.message).toBe(
                "The external service is currently offline or unreachable. Please try again later."
            );
        });
    });

    // =========================================================================
    // 8. fromCaughtError — Default Branch Fallbacks
    // =========================================================================
    describe("8. Default Branch Fallbacks", () => {
        it("TC-44: Matches error.name === 'DrizzleError' -> VALIDATION_ERROR / 400", () => {
            const err = { name: "DrizzleError", message: "Drizzle failed pre-execution" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.statusCode).toBe(400);
        });

        it("TC-45: Matches constructor.name containing 'Drizzle' -> VALIDATION_ERROR / 400", () => {
            class DrizzleQueryError extends Error {}
            const err = new DrizzleQueryError("Query builder invalid");

            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.errorType).toBe("VALIDATION_ERROR");
            expect(result.statusCode).toBe(400);
        });

        it("TC-46: Drizzle match overrides error.statusCode to 400", () => {
            const err = { name: "DrizzleError", statusCode: 422, message: "Validation error" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.statusCode).toBe(400);
        });

        it("TC-47: Preserves custom statusCode on unmatched generic error", () => {
            const err = { statusCode: 418, message: "I'm a teapot" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.statusCode).toBe(418);
            expect(result.errorType).toBe("INTERNAL_ERROR");
        });

        it("TC-48: Defaults statusCode to 500 when no statusCode present on unmatched error", () => {
            const err = { message: "Unspecified failure" };
            const result = ApplicationError.fromCaughtError(err, "Default");
            expect(result.statusCode).toBe(500);
            expect(result.errorType).toBe("INTERNAL_ERROR");
        });

        describe("Default Message Resolution Hierarchy", () => {
            it("TC-49: Prefers error.details over error.message and defaultMsg on unmatched error", () => {
                const err = { details: "Detailed explanation", message: "Generic message" };
                const result = ApplicationError.fromCaughtError(err, "Default fallback");
                expect(result.message).toBe("Detailed explanation");
            });

            it("TC-50: Uses error.message when error.details is missing on unmatched error", () => {
                const err = { message: "Error message" };
                const result = ApplicationError.fromCaughtError(err, "Default fallback");
                expect(result.message).toBe("Error message");
            });

            it("TC-51: Falls back to defaultMsg when both details and message are missing", () => {
                const err = {};
                const result = ApplicationError.fromCaughtError(err, "Default fallback");
                expect(result.message).toBe("Default fallback");
            });
        });
    });

    // =========================================================================
    // 9. fromCaughtError — Side Effects, Logging & Result Contract
    // =========================================================================
    describe("9. Side Effects, Logging & Result Contract", () => {
        it("TC-52: Triggers pre-conversion DEBUG log with logDetails payload", () => {
            const err = new Error("Custom error message");
            ApplicationError.fromCaughtError(err, "Default");

            expect(logService).toHaveBeenNthCalledWith(
                1,
                "utils/applicationError",
                "fromCaughtError",
                LogLevels.DEBUG,
                "An error is being converted",
                expect.any(String)
            );
        });

        it("TC-53: Handles serialization of non-enumerable Error properties in pre-conversion log", () => {
            const err = new Error("Standard error");
            err.name = "CustomName";

            expect(() => ApplicationError.fromCaughtError(err, "Default")).not.toThrow();

            const logCallPayload = (logService as any).mock.calls[0][4];
            const parsedLogDetails = JSON.parse(logCallPayload);

            expect(parsedLogDetails.name).toBe("CustomName");
            expect(parsedLogDetails.message).toBe("Standard error");
        });

        it("TC-54: Triggers post-conversion DEBUG log passing the output ApplicationError instance", () => {
            const err = { message: "Test" };
            const result = ApplicationError.fromCaughtError(err, "Default");

            expect(logService).toHaveBeenNthCalledWith(
                2,
                "utils/applicationError",
                "fromCaughtError",
                LogLevels.DEBUG,
                "An error has been converted",
                result
            );
        });

        it("TC-55: Attaches original raw error directly as details property on returned instance", () => {
            const originalErr = { code: "23505", rawField: "foo" };
            const result = ApplicationError.fromCaughtError(originalErr, "Default");

            expect(result.details).toBe(originalErr);
        });

        it("TC-56: Converted instance strictly satisfies instanceof Error and ApplicationError", () => {
            const rawErr = new TypeError("Type fail");
            const result = ApplicationError.fromCaughtError(rawErr, "Default");

            expect(result).toBeInstanceOf(Error);
            expect(result).toBeInstanceOf(ApplicationError);
        });
    });
});