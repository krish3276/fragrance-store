const BLOCKED_PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Recursively strips MongoDB operator keys (starting with "$" or containing ".")
 * and prototype-pollution keys in-place so Express 5 getter properties (req.query)
 * remain intact without throwing.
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

const sanitizeMiddleware = (req, res, next) => {
    sanitizeInPlace(req.body);
    sanitizeInPlace(req.query);
    sanitizeInPlace(req.params);
    return next();
};

module.exports = {
    sanitizeInPlace,
    sanitizeMiddleware
};
