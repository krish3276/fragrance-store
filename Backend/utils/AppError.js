class AppError extends Error {
    /**
     * Operational error carrying HTTP status, machine-readable code, and optional field errors.
     */
    constructor(message, statusCode = 500, errorCode = "INTERNAL_ERROR", errors = undefined) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        this.errorCode = errorCode;
        this.errors = errors;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

module.exports = AppError;
