const jwt = require("jsonwebtoken");
const User = require("../Models/user");
const { sendError } = require("../utils/apiResponse");

/**
 * Verifies Bearer JWT, ensures user is active, validates tokenVersion,
 * and attaches req.user (without secrets) and req.userId.
 */
const authMiddleware = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return sendError(res, {
                statusCode: 401,
                message: "Access denied. No token provided.",
                errorCode: "NO_TOKEN"
            });
        }

        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.id).select(
            "-password -resetPasswordToken -resetPasswordExpires"
        );

        if (!user) {
            return sendError(res, {
                statusCode: 401,
                message: "User account no longer exists.",
                errorCode: "UNAUTHORIZED"
            });
        }

        if (!user.isActive) {
            return sendError(res, {
                statusCode: 403,
                message: "Your account has been deactivated.",
                errorCode: "ACCOUNT_DISABLED"
            });
        }

        const currentTokenVersion = user.tokenVersion ?? 0;
        if (typeof decoded.tokenVersion !== "number" || decoded.tokenVersion !== currentTokenVersion) {
            return sendError(res, {
                statusCode: 401,
                message: "Session expired or invalidated. Please log in again.",
                errorCode: "TOKEN_INVALIDATED"
            });
        }

        req.user = user;
        req.userId = user._id;

        return next();
    } catch (error) {
        return sendError(res, {
            statusCode: 401,
            message: "Invalid or expired token.",
            errorCode: "INVALID_TOKEN"
        });
    }
};

module.exports = authMiddleware;
