export interface ValidationErrorResponse {
    error: string;
    details?: Record<string, string[]>;
}

export class ApiValidationError extends Error {
    details?: Record<string, string[]>;

    constructor(payload: ValidationErrorResponse) {
        super(payload.error || "Validation failed");
        this.name = "ApiValidationError";
        this.details = payload.details;
    }
}
