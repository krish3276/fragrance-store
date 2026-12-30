const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../Models/user");
const { getFrontendUrl } = require("../config/env");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { sendEmail, validateEmailWithMx } = require("../utils/email");
const { sendWelcomeEmail } = require("../services/emailService");

// Fixed cost-10 bcrypt hash used for constant-time login comparison on nonexistent emails
const DUMMY_BCRYPT_HASH = "$2b$10$QUptIieR7MNZdejZ7Rz9uOA2rqXNK69VA0yynoL.rylDfYp.J/f8.";

const signAuthToken = (user) =>
    jwt.sign(
        {
            id: user._id,
            tokenVersion: user.tokenVersion ?? 0
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
    );

/**
 * POST /api/auth/signup
 * Registers a new customer account (role is always hardcoded to "customer").
 */
const signup = async (req, res, next) => {
    try {
        const { name, email, password, phone } = req.body;

        if (!name || !email || !password) {
            return sendError(res, {
                statusCode: 400,
                message: "Name, email, and password are required",
                errorCode: "VALIDATION_ERROR"
            });
        }

        const normalizedEmail = await validateEmailWithMx(email);

        if (String(password).length < 6) {
            return sendError(res, {
                statusCode: 400,
                message: "Password must be at least 6 characters",
                errorCode: "VALIDATION_ERROR",
                errors: [{ field: "password", message: "Password must be at least 6 characters" }]
            });
        }

        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
            return sendError(res, {
                statusCode: 409,
                message: "Email already registered",
                errorCode: "EMAIL_EXISTS"
            });
        }

        const hashedPassword = await bcrypt.hash(String(password), 10);

        const newUser = await User.create({
            name: String(name).trim(),
            email: normalizedEmail,
            password: hashedPassword,
            phone: phone ? String(phone).trim() : undefined,
            role: "customer"
        });

        const token = signAuthToken(newUser);
        void sendWelcomeEmail(newUser);

        return sendSuccess(res, {
            statusCode: 201,
            message: "User registered successfully",
            data: {
                token,
                user: {
                    id: newUser._id,
                    name: newUser.name,
                    email: newUser.email,
                    role: newUser.role
                }
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/auth/login
 * Authenticates an active user and returns a tokenVersion-bound JWT.
 */
const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return sendError(res, {
                statusCode: 400,
                message: "Email and password are required",
                errorCode: "VALIDATION_ERROR"
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();

        const user = await User.findOne({ email: normalizedEmail })
            .select("+password -resetPasswordToken -resetPasswordExpires");

        const hashToCompare = user ? user.password : DUMMY_BCRYPT_HASH;
        const isPasswordCorrect = await bcrypt.compare(String(password), hashToCompare);

        if (!user || !isPasswordCorrect || !user.isActive) {
            return sendError(res, {
                statusCode: 401,
                message: "Invalid email or password",
                errorCode: "INVALID_CREDENTIALS"
            });
        }

        const token = signAuthToken(user);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Login successful",
            data: {
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                }
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/auth/profile
 * Returns the authenticated user's profile (without secrets).
 */
const getProfile = async (req, res) => {
    return sendSuccess(res, {
        statusCode: 200,
        message: "Profile fetched successfully",
        data: { user: req.user }
    });
};

/**
 * PUT /api/auth/change-password
 * Verifies currentPassword, atomically updates password + tokenVersion,
 * invalidates any pending reset tokens, and returns a fresh JWT.
 */
const changePassword = async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return sendError(res, {
                statusCode: 400,
                message: "Current password and new password are required",
                errorCode: "VALIDATION_ERROR"
            });
        }

        if (String(newPassword).length < 6) {
            return sendError(res, {
                statusCode: 400,
                message: "New password must be at least 6 characters",
                errorCode: "VALIDATION_ERROR",
                errors: [{ field: "newPassword", message: "New password must be at least 6 characters" }]
            });
        }

        const userWithSecret = await User.findById(req.userId).select("+password tokenVersion isActive");

        if (!userWithSecret) {
            return sendError(res, {
                statusCode: 401,
                message: "User account not found",
                errorCode: "UNAUTHORIZED"
            });
        }

        if (!userWithSecret.isActive) {
            return sendError(res, {
                statusCode: 403,
                message: "Your account has been deactivated",
                errorCode: "ACCOUNT_DISABLED"
            });
        }

        const isMatch = await bcrypt.compare(String(currentPassword), userWithSecret.password);
        if (!isMatch) {
            return sendError(res, {
                statusCode: 400,
                message: "Current password is incorrect",
                errorCode: "INVALID_CURRENT_PASSWORD"
            });
        }

        const hashedPassword = await bcrypt.hash(String(newPassword), 10);

        const updatedUser = await User.findOneAndUpdate(
            {
                _id: req.userId,
                isActive: true,
                password: userWithSecret.password,
                tokenVersion: userWithSecret.tokenVersion ?? 0
            },
            {
                $set: { password: hashedPassword },
                $inc: { tokenVersion: 1 },
                $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 }
            },
            { returnDocument: "after" }
        ).select("-password -resetPasswordToken -resetPasswordExpires");

        if (!updatedUser) {
            return sendError(res, {
                statusCode: 409,
                message: "Password was modified concurrently. Please log in and try again.",
                errorCode: "CONCURRENT_PASSWORD_UPDATE"
            });
        }

        const newToken = signAuthToken(updatedUser);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Password updated successfully",
            data: { token: newToken }
        });
    } catch (error) {
        return next(error);
    }
};

const getSafeErrorCategory = (err) => {
    const candidate = err?.code || err?.name;
    return typeof candidate === "string" && /^[A-Za-z0-9_]+$/.test(candidate)
        ? candidate
        : "UNKNOWN_ERROR";
};

/**
 * POST /api/auth/forgot-password
 * Generates a single-use SHA-256-hashed reset token (15-min expiry) and emails the reset link.
 */
const forgotPassword = async (req, res, next) => {
    try {
        const { email } = req.body;

        if (!email) {
            return sendError(res, {
                statusCode: 400,
                message: "Email is required",
                errorCode: "VALIDATION_ERROR"
            });
        }

        const normalizedEmail = await validateEmailWithMx(email);
        const user = await User.findOne({ email: normalizedEmail, isActive: { $ne: false } });

        // Generate token material on both paths to keep CPU work comparable
        // (Note: DB updateOne still differentiates existing accounts; Stage 1 does not claim full timing elimination.)
        const rawToken = crypto.randomBytes(32).toString("hex");
        const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

        if (user) {
            let stage = "reset_token_update";
            try {
                const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

                await User.updateOne(
                    { _id: user._id },
                    {
                        $set: {
                            resetPasswordToken: hashedToken,
                            resetPasswordExpires: expiresAt
                        }
                    }
                );

                stage = "reset_email_preparation";
                const frontendBaseUrl = getFrontendUrl();
                const resetUrl = `${frontendBaseUrl}/reset-password/${rawToken}`;

                // Stage 1: Dispatch asynchronously so SMTP latency/failure never blocks or alters HTTP 200.
                // Limitation: non-durable across process restarts and no automatic retry (deferred to Stage 2).
                Promise.resolve()
                    .then(() =>
                        sendEmail({
                            to: user.email,
                            subject: "Password Reset Request",
                            text: `You requested a password reset. Open this link within 15 minutes to set a new password: ${resetUrl}`,
                            html: `<p>You requested a password reset.</p><p>Click <a href="${resetUrl}">here</a> within 15 minutes to set a new password.</p>`
                        })
                    )
                    .catch((mailErr) => {
                        const errTag = getSafeErrorCategory(mailErr);
                        console.error(`[ERROR] Password reset email dispatch failed (${errTag})`);
                    });
            } catch (accountErr) {
                const errTag = getSafeErrorCategory(accountErr);
                console.error(`[ERROR] Password reset ${stage} failed (${errTag})`);
            }
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "If an account with that email exists, a password reset link has been sent.",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/auth/reset-password/:token
 * Atomically consumes a valid reset token, updates password, and increments tokenVersion.
 */
const resetPassword = async (req, res, next) => {
    try {
        const { token } = req.params;
        const { newPassword } = req.body;

        if (!token || !newPassword) {
            return sendError(res, {
                statusCode: 400,
                message: "Reset token and new password are required",
                errorCode: "VALIDATION_ERROR"
            });
        }

        if (String(newPassword).length < 6) {
            return sendError(res, {
                statusCode: 400,
                message: "New password must be at least 6 characters",
                errorCode: "VALIDATION_ERROR",
                errors: [{ field: "newPassword", message: "New password must be at least 6 characters" }]
            });
        }

        const hashedToken = crypto.createHash("sha256").update(String(token)).digest("hex");
        const hashedPassword = await bcrypt.hash(String(newPassword), 10);

        const updatedUser = await User.findOneAndUpdate(
            {
                resetPasswordToken: hashedToken,
                resetPasswordExpires: { $gt: new Date() },
                isActive: { $ne: false }
            },
            {
                $set: { password: hashedPassword },
                $inc: { tokenVersion: 1 },
                $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 }
            },
            { returnDocument: "after" }
        );

        if (!updatedUser) {
            return sendError(res, {
                statusCode: 400,
                message: "Reset token is invalid or has expired",
                errorCode: "INVALID_OR_EXPIRED_RESET_TOKEN"
            });
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Password has been reset successfully. Please log in with your new password.",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/auth/logout
 * Increments tokenVersion to revoke all previously issued JWTs for the authenticated user.
 */
const logout = async (req, res, next) => {
    try {
        await User.findByIdAndUpdate(req.userId, { $inc: { tokenVersion: 1 } });

        return sendSuccess(res, {
            statusCode: 200,
            message: "Logged out successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    signup,
    login,
    logout,
    getProfile,
    changePassword,
    forgotPassword,
    resetPassword
};
