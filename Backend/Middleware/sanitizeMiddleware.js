const querystring = require("node:querystring");

const BLOCKED_PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Recursively strips MongoDB operator keys (starting with "$" or containing ".")
 * and prototype-pollution keys in-place.
 */
const sanitizeInPlace = (value) => {
    if (!value || typeof value !== "object" || Buffer.isBuffer(value)) {
        return;
    }

    if (Array.isArray(value)) {
        for (const item of value) {
            sanitizeInPlace(item);
        }
        return;
    }

    for (const key of Object.keys(value)) {
        if (BLOCKED_PROTOTYPE_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
            delete value[key];
            continue;
        }
        sanitizeInPlace(value[key]);
    }
};

/**
 * Express 5 custom "simple" query parser.
 * Because Express 5 defines req.query as a getter returning a freshly parsed object
 * on every access, mutating req.query inside middleware is discarded. Sanitizing
 * inside the query parser ensures every read of req.query receives a clean object.
 */
const parseSanitizedQuery = (str) => {
    const parsed = querystring.parse(str);
    sanitizeInPlace(parsed);
    return parsed;
};

const sanitizeMiddleware = (req, res, next) => {
    sanitizeInPlace(req.body);
    sanitizeInPlace(req.params);
    return next();
};

module.exports = {
    sanitizeInPlace,
    parseSanitizedQuery,
    sanitizeMiddleware
};
