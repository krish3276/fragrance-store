const AppError = require("./AppError");

/**
 * Parses and validates pagination query params (page >= 1, 1 <= limit <= 50).
 */
const parsePagination = (query = {}) => {
    const rawPage = query.page === undefined ? 1 : Number(query.page);
    const rawLimit = query.limit === undefined ? 12 : Number(query.limit);

    if (!Number.isInteger(rawPage) || rawPage < 1) {
        throw new AppError("page must be an integer >= 1", 400, "INVALID_PAGINATION");
    }

    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) {
        throw new AppError("limit must be an integer between 1 and 50", 400, "INVALID_PAGINATION");
    }

    return {
        page: rawPage,
        limit: rawLimit,
        skip: (rawPage - 1) * rawLimit
    };
};

/**
 * Builds standard pagination metadata object.
 */
const buildMeta = (page, limit, total) => ({
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1
});

/**
 * Validates sort query parameter against an explicit whitelist map.
 */
const resolveSort = (sortParam, sortMap, defaultKey) => {
    if (!sortParam) {
        return sortMap[defaultKey];
    }

    const key = String(sortParam).trim();
    if (!Object.prototype.hasOwnProperty.call(sortMap, key)) {
        throw new AppError(
            `Invalid sort value. Allowed values: ${Object.keys(sortMap).join(", ")}`,
            400,
            "INVALID_SORT"
        );
    }

    return sortMap[key];
};

/**
 * Escapes special regex characters in user search strings.
 */
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

module.exports = {
    parsePagination,
    buildMeta,
    resolveSort,
    escapeRegex
};
