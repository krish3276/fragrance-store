const { sendError } = require("../utils/apiResponse");

/**
 * Restricts route access to authenticated administrator accounts.
 */
const adminMiddleware = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return sendError(res, {
            statusCode: 403,
            message: "Access denied. Admin privileges required.",
            errorCode: "ADMIN_REQUIRED"
        });
    }

    return next();
};

module.exports = adminMiddleware;
