/**
 * Sends a standardized success response envelope.
 */
const sendSuccess = (res, { statusCode = 200, message = "Success", data = null, meta = undefined } = {}) => {
    const payload = {
        success: true,
        message,
        data
    };

    if (meta !== undefined) {
        payload.meta = meta;
    }

    return res.status(statusCode).json(payload);
};

/**
 * Sends a standardized error response envelope.
 */
const sendError = (res, { statusCode = 500, message = "Internal server error", errorCode = "INTERNAL_ERROR", errors = undefined } = {}) => {
    const payload = {
        success: false,
        message,
        errorCode
    };

    if (Array.isArray(errors) && errors.length > 0) {
        payload.errors = errors;
    }

    return res.status(statusCode).json(payload);
};

module.exports = {
    sendSuccess,
    sendError
};
