const mongoose = require("mongoose");

const isRetryableTransactionError = (error) => {
    if (!error) return false;
    if (error.code === 112 || error.code === 11000) return true;
    if (typeof error.hasErrorLabel === "function") {
        return (
            error.hasErrorLabel("TransientTransactionError") ||
            error.hasErrorLabel("UnknownTransactionCommitResult")
        );
    }
    return false;
};

/**
 * Executes an async database workflow inside a single MongoDB session transaction
 * with bounded retries on TransientTransactionError / WriteConflict.
 */
const runInTransaction = async (workFn, { maxRetries = 3 } = {}) => {
    let attempt = 0;

    while (attempt < maxRetries) {
        attempt += 1;
        const session = await mongoose.startSession();
        try {
            let result;
            await session.withTransaction(async () => {
                result = await workFn(session);
            });
            return result;
        } catch (error) {
            if (isRetryableTransactionError(error) && attempt < maxRetries) {
                continue;
            }
            throw error;
        } finally {
            await session.endSession();
        }
    }
};

module.exports = { runInTransaction };
