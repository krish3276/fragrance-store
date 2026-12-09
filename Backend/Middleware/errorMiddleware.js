const { sendError } = require("../utils/apiResponse");

/**
 * Global Express error-handling middleware using the standardized error envelope.
 */
const errorMiddleware = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    if (err.isOperational) {
        return sendError(res, {
            statusCode: err.statusCode,
            message: err.message,
            errorCode: err.errorCode,
            errors: err.errors
        });
    }

    // Handle malformed JSON body from express.json()
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return sendError(res, {
            statusCode: 400,
            message: "Invalid JSON request body",
            errorCode: "INVALID_JSON"
        });
    }

    // Handle Mongoose validation errors
    if (err.name === "ValidationError") {
        const errors = Object.values(err.errors || {}).map((e) => ({
            field: e.path,
            message: e.message
        }));
        return sendError(res, {
            statusCode: 400,
            message: "Validation failed",
            errorCode: "VALIDATION_ERROR",
            errors
        });
    }

    // Handle invalid MongoDB ObjectId casts
    if (err.name === "CastError") {
        return sendError(res, {
            statusCode: 400,
            message: `Invalid ${err.path || "identifier"}`,
            errorCode: "INVALID_ID"
        });
    }

    // Handle MongoDB duplicate-key errors
    if (err.code === 11000) {
        const duplicateFields = Object.keys(err.keyPattern || err.keyValue || {});
        return sendError(res, {
            statusCode: 409,
            message: duplicateFields.length
                ? `${duplicateFields.join(", ")} already exists`
                : "Duplicate resource conflict",
            errorCode: "DUPLICATE_RESOURCE"
        });
    }

    // Handle JWT errors
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
        return sendError(res, {
            statusCode: 401,
            message: "Invalid or expired token",
            errorCode: "INVALID_TOKEN"
        });
    }

    console.error("Unhandled Error:", err);

    return sendError(res, {
        statusCode: 500,
        message: "Internal server error",
        errorCode: "INTERNAL_ERROR"
    });
};

module.exports = errorMiddleware;
