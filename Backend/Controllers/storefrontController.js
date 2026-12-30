const crypto = require("crypto");
const mongoose = require("mongoose");
const SiteContent = require("../Models/siteContent");
const StoreSettings = require("../Models/storeSettings");
const ContactMessage = require("../Models/contactMessage");
const NewsletterSubscriber = require("../Models/newsletterSubscriber");
const AppError = require("../utils/AppError");
const { getFrontendUrl } = require("../config/env");
const { validateMediaUrl } = require("../utils/mediaValidation");
const { sendSuccess } = require("../utils/apiResponse");
const { parsePagination, buildMeta, parseBooleanParam } = require("../utils/pagination");
const { validateEmailWithMx } = require("../utils/email");
const { sendContactAckEmail, sendNewsletterWelcomeEmail } = require("../services/emailService");

const CONTACT_STATUS_MAP = {
    new: "New",
    New: "New",
    in_progress: "InProgress",
    InProgress: "InProgress",
    resolved: "Resolved",
    Resolved: "Resolved"
};

const DEFAULT_HOMEPAGE_CONTENT = {
    key: "homepage",
    announcementBar: { enabled: false, text: "", linkText: "", link: "" },
    heroBanners: [],
    promotionalOffers: [],
    featuredSections: {},
    isActive: true
};

const isSafeLinkUrl = (value) => {
    if (value === undefined || value === null || String(value).trim() === "") return true;
    const trimmed = String(value).trim();
    if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
};

const validateSafeLink = (value, fieldName) => {
    if (!isSafeLinkUrl(value)) {
        throw new AppError(
            `${fieldName} must be a relative path (starting with /) or an http/https URL`,
            400,
            "VALIDATION_ERROR"
        );
    }
};

const DEFAULT_STORE_SETTINGS = {
    key: "global",
    defaultShippingCharge: 4900,
    freeShippingThreshold: 99900,
    codEnabled: true,
    storeName: "Fragrance Store",
    supportEmail: "",
    supportPhone: "",
    storeAddress: ""
};

/**
 * GET /api/content
 */
const getPublicContent = async (req, res, next) => {
    try {
        const contentDoc = await SiteContent.findOne({ key: "homepage", isActive: true }).lean();
        if (!contentDoc) {
            return sendSuccess(res, {
                statusCode: 200,
                message: "Site content fetched successfully",
                data: { content: DEFAULT_HOMEPAGE_CONTENT }
            });
        }

        const activeBanners = (contentDoc.heroBanners || [])
            .filter((b) => b.isActive !== false)
            .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

        const activeOffers = (contentDoc.promotionalOffers || [])
            .filter((o) => o.isActive !== false)
            .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

        return sendSuccess(res, {
            statusCode: 200,
            message: "Site content fetched successfully",
            data: {
                content: {
                    ...contentDoc,
                    heroBanners: activeBanners,
                    promotionalOffers: activeOffers
                }
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/content
 * Returns complete homepage content (including inactive) for admin editing.
 */
const adminGetContent = async (req, res, next) => {
    try {
        const content = await SiteContent.findOne({ key: "homepage" });
        return sendSuccess(res, {
            statusCode: 200,
            message: "Site content fetched successfully",
            data: {
                content: content || DEFAULT_HOMEPAGE_CONTENT
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PUT /api/admin/content
 */
const adminUpdateContent = async (req, res, next) => {
    try {
        const update = {};
        if (req.body.announcementBar !== undefined) {
            const bar = req.body.announcementBar || {};
            validateSafeLink(bar.link, "announcementBar.link");
            update.announcementBar = {
                enabled: Boolean(bar.enabled),
                text: bar.text !== undefined ? String(bar.text).trim() : "",
                linkText: bar.linkText !== undefined ? String(bar.linkText).trim() : "",
                link: bar.link !== undefined ? String(bar.link).trim() : ""
            };
        }

        if (req.body.heroBanners !== undefined) {
            if (!Array.isArray(req.body.heroBanners)) {
                throw new AppError("heroBanners must be an array", 400, "VALIDATION_ERROR");
            }
            update.heroBanners = req.body.heroBanners.map((b, idx) => {
                if (!b || typeof b !== "object") {
                    throw new AppError(`heroBanners[${idx}] must be an object`, 400, "VALIDATION_ERROR");
                }
                const title = b.title !== undefined ? String(b.title).trim() : "";
                const image = b.image !== undefined ? String(b.image).trim() : "";
                if (!title && !image) {
                    throw new AppError(
                        `heroBanners[${idx}] must include at least a title or image`,
                        400,
                        "VALIDATION_ERROR"
                    );
                }
                validateSafeLink(b.ctaLink, `heroBanners[${idx}].ctaLink`);
                if (image) validateMediaUrl(image, `heroBanners[${idx}].image`);

                const orderVal = Number(b.displayOrder);
                return {
                    ...(b._id && mongoose.Types.ObjectId.isValid(b._id) ? { _id: b._id } : {}),
                    title,
                    subtitle: b.subtitle !== undefined ? String(b.subtitle).trim() : "",
                    image,
                    ctaText: b.ctaText !== undefined ? String(b.ctaText).trim() : "",
                    ctaLink: b.ctaLink !== undefined ? String(b.ctaLink).trim() : "",
                    displayOrder: Number.isFinite(orderVal) ? orderVal : idx,
                    isActive: b.isActive !== undefined ? Boolean(b.isActive) : true
                };
            });
        }

        if (req.body.promotionalOffers !== undefined) {
            if (!Array.isArray(req.body.promotionalOffers)) {
                throw new AppError("promotionalOffers must be an array", 400, "VALIDATION_ERROR");
            }
            update.promotionalOffers = req.body.promotionalOffers.map((o, idx) => {
                if (!o || typeof o !== "object") {
                    throw new AppError(
                        `promotionalOffers[${idx}] must be an object`,
                        400,
                        "VALIDATION_ERROR"
                    );
                }
                const eyebrow = o.eyebrow !== undefined ? String(o.eyebrow).trim() : "";
                const title = o.title !== undefined ? String(o.title).trim() : "";
                const description = o.description !== undefined ? String(o.description).trim() : "";
                const image = o.image !== undefined ? String(o.image).trim() : "";
                const mobileImage = o.mobileImage !== undefined ? String(o.mobileImage).trim() : "";
                const ctaText = o.ctaText !== undefined ? String(o.ctaText).trim() : "";
                const ctaLink = o.ctaLink !== undefined ? String(o.ctaLink).trim() : "";

                if (!title) {
                    throw new AppError(`promotionalOffers[${idx}].title is required`, 400, "VALIDATION_ERROR");
                }
                if (!description) {
                    throw new AppError(`promotionalOffers[${idx}].description is required`, 400, "VALIDATION_ERROR");
                }
                if (!image) {
                    throw new AppError(`promotionalOffers[${idx}].image is required`, 400, "VALIDATION_ERROR");
                }
                if (!ctaText) {
                    throw new AppError(`promotionalOffers[${idx}].ctaText is required`, 400, "VALIDATION_ERROR");
                }
                if (!ctaLink) {
                    throw new AppError(`promotionalOffers[${idx}].ctaLink is required`, 400, "VALIDATION_ERROR");
                }

                validateMediaUrl(image, `promotionalOffers[${idx}].image`);
                if (mobileImage) validateMediaUrl(mobileImage, `promotionalOffers[${idx}].mobileImage`);
                validateSafeLink(ctaLink, `promotionalOffers[${idx}].ctaLink`);

                const orderVal = o.displayOrder !== undefined ? Number(o.displayOrder) : idx;
                if (!Number.isInteger(orderVal) || orderVal < 0) {
                    throw new AppError(
                        `promotionalOffers[${idx}].displayOrder must be a non-negative integer`,
                        400,
                        "VALIDATION_ERROR"
                    );
                }

                return {
                    ...(o._id && mongoose.Types.ObjectId.isValid(o._id) ? { _id: o._id } : {}),
                    eyebrow,
                    title,
                    description,
                    image,
                    mobileImage,
                    ctaText,
                    ctaLink,
                    displayOrder: orderVal,
                    isActive: o.isActive !== undefined ? Boolean(o.isActive) : true
                };
            });
        }

        if (req.body.featuredSections !== undefined) {
            const sections = req.body.featuredSections || {};
            if (sections.discovery && typeof sections.discovery === "object") {
                const disc = sections.discovery;
                validateMediaUrl(disc.image, "featuredSections.discovery.image");
                validateSafeLink(disc.primaryCtaLink, "featuredSections.discovery.primaryCtaLink");
                validateSafeLink(disc.secondaryCtaLink, "featuredSections.discovery.secondaryCtaLink");
            }
            update.featuredSections = sections;
        }

        if (req.body.isActive !== undefined) update.isActive = Boolean(req.body.isActive);

        const content = await SiteContent.findOneAndUpdate(
            { key: "homepage" },
            { $set: { key: "homepage", ...update } },
            { upsert: true, returnDocument: "after", runValidators: true }
        );

        return sendSuccess(res, {
            statusCode: 200,
            message: "Site content updated successfully",
            data: { content }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/settings
 */
const getPublicSettings = async (req, res, next) => {
    try {
        const settings = await StoreSettings.findOne({ key: "global" });
        return sendSuccess(res, {
            statusCode: 200,
            message: "Store settings fetched successfully",
            data: {
                settings: settings || DEFAULT_STORE_SETTINGS
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/settings
 * Returns editable store settings for admin configuration.
 */
const adminGetSettings = async (req, res, next) => {
    try {
        const settings = await StoreSettings.findOne({ key: "global" });
        return sendSuccess(res, {
            statusCode: 200,
            message: "Store settings fetched successfully",
            data: {
                settings: settings || DEFAULT_STORE_SETTINGS
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PUT /api/admin/settings
 */
const adminUpdateSettings = async (req, res, next) => {
    try {
        const update = {};

        if (req.body.defaultShippingCharge !== undefined) {
            if (!Number.isSafeInteger(req.body.defaultShippingCharge) || req.body.defaultShippingCharge < 0) {
                throw new AppError(
                    "defaultShippingCharge must be a non-negative safe integer in paise",
                    400,
                    "VALIDATION_ERROR"
                );
            }
            update.defaultShippingCharge = req.body.defaultShippingCharge;
        }

        if (req.body.freeShippingThreshold !== undefined) {
            if (!Number.isSafeInteger(req.body.freeShippingThreshold) || req.body.freeShippingThreshold < 0) {
                throw new AppError(
                    "freeShippingThreshold must be a non-negative safe integer in paise",
                    400,
                    "VALIDATION_ERROR"
                );
            }
            update.freeShippingThreshold = req.body.freeShippingThreshold;
        }

        if (req.body.codEnabled !== undefined) {
            if (typeof req.body.codEnabled !== "boolean") {
                throw new AppError("codEnabled must be a boolean", 400, "VALIDATION_ERROR");
            }
            update.codEnabled = req.body.codEnabled;
        }

        if (req.body.storeName !== undefined) update.storeName = String(req.body.storeName).trim();
        if (req.body.supportEmail !== undefined) update.supportEmail = String(req.body.supportEmail).trim().toLowerCase();
        if (req.body.supportPhone !== undefined) update.supportPhone = String(req.body.supportPhone).trim();
        if (req.body.storeAddress !== undefined) update.storeAddress = String(req.body.storeAddress).trim();

        const settings = await StoreSettings.findOneAndUpdate(
            { key: "global" },
            { $set: { key: "global", ...update } },
            { upsert: true, returnDocument: "after", runValidators: true }
        );

        return sendSuccess(res, {
            statusCode: 200,
            message: "Store settings updated successfully",
            data: { settings }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/contact
 */
const submitContact = async (req, res, next) => {
    try {
        const { name, email, subject, message } = req.body;
        if (!name || !email || !subject || !message) {
            throw new AppError("name, email, subject, and message are required", 400, "VALIDATION_ERROR");
        }

        const normalizedEmail = await validateEmailWithMx(email);

        await ContactMessage.create({
            name: String(name).trim(),
            email: normalizedEmail,
            subject: String(subject).trim(),
            message: String(message).trim()
        });

        void sendContactAckEmail({
            name: String(name).trim(),
            email: normalizedEmail,
            subject: String(subject).trim()
        });

        return sendSuccess(res, {
            statusCode: 201,
            message: "Your inquiry has been submitted. We will get back to you shortly.",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/contact
 */
const adminListContacts = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = {};

        if (req.query.status) {
            const mapped = CONTACT_STATUS_MAP[req.query.status];
            if (!mapped) {
                throw new AppError("Invalid contact status filter", 400, "VALIDATION_ERROR");
            }
            filter.status = mapped;
        }

        const [messages, total] = await Promise.all([
            ContactMessage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
            ContactMessage.countDocuments(filter)
        ]);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Contact messages fetched successfully",
            data: { messages },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/admin/contact/:id
 */
const adminUpdateContactStatus = async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError("Invalid contact message id", 400, "INVALID_ID");
        }

        const mappedStatus = CONTACT_STATUS_MAP[req.body?.status];
        if (!mappedStatus) {
            throw new AppError("status must be New, InProgress, or Resolved", 400, "VALIDATION_ERROR");
        }

        const contactMessage = await ContactMessage.findByIdAndUpdate(
            id,
            { $set: { status: mappedStatus } },
            { returnDocument: "after" }
        );

        if (!contactMessage) {
            throw new AppError("Contact message not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Contact message status updated",
            data: { contactMessage }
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

const isDuplicateEmailError = (err) => {
    if (!err || err.code !== 11000) return false;
    if (err.keyPattern && typeof err.keyPattern === "object") {
        const keys = Object.keys(err.keyPattern);
        return keys.length === 1 && keys[0] === "email";
    }
    if (err.keyValue && typeof err.keyValue === "object") {
        const keys = Object.keys(err.keyValue);
        return keys.length === 1 && keys[0] === "email";
    }
    return false;
};

/**
 * POST /api/newsletter/subscribe
 */
const subscribeNewsletter = async (req, res, next) => {
    try {
        const { email } = req.body;
        if (!email || !String(email).trim()) {
            throw new AppError("Valid email is required", 400, "VALIDATION_ERROR");
        }

        const normalizedEmail = await validateEmailWithMx(email);
        const rawToken = crypto.randomBytes(32).toString("hex");
        const unsubscribeTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

        let shouldSendWelcomeEmail = false;
        try {
            const subscribedDoc = await NewsletterSubscriber.findOneAndUpdate(
                { email: normalizedEmail, isSubscribed: false },
                {
                    $set: {
                        email: normalizedEmail,
                        isSubscribed: true,
                        unsubscribeTokenHash,
                        subscribedAt: new Date()
                    }
                },
                { upsert: true, returnDocument: "after" }
            );
            shouldSendWelcomeEmail = Boolean(subscribedDoc);
        } catch (dbErr) {
            if (!isDuplicateEmailError(dbErr)) {
                throw dbErr;
            }
            // Already actively subscribed (or a concurrent request won the insert/reactivation race).
            // Preserve existing unsubscribeTokenHash and subscribedAt; do not send a duplicate email.
            shouldSendWelcomeEmail = false;
        }

        if (shouldSendWelcomeEmail) {
            try {
                const frontendBaseUrl = getFrontendUrl();
                const unsubscribeUrl = `${frontendBaseUrl}/newsletter/unsubscribe?token=${rawToken}`;

                // Stage 1: Dispatch asynchronously so SMTP latency/failure never blocks or alters HTTP 201.
                // Limitation: non-durable across process restarts and no automatic retry (deferred to Stage 2).
                Promise.resolve()
                    .then(() =>
                        sendNewsletterWelcomeEmail({
                            email: normalizedEmail,
                            unsubscribeUrl
                        })
                    )
                    .catch((mailErr) => {
                        console.error(
                            `[ERROR] Newsletter welcome email dispatch failed (${getSafeErrorCategory(mailErr)})`
                        );
                    });
            } catch (prepErr) {
                console.error(
                    `[ERROR] Newsletter welcome email preparation failed (${getSafeErrorCategory(prepErr)})`
                );
            }
        }

        return sendSuccess(res, {
            statusCode: 201,
            message: "Subscribed to newsletter successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/newsletter/unsubscribe
 */
const unsubscribeNewsletter = async (req, res, next) => {
    try {
        const token = req.body?.token || req.query?.token;
        if (!token || !String(token).trim()) {
            throw new AppError("Unsubscribe token is required", 400, "VALIDATION_ERROR");
        }

        const unsubscribeTokenHash = crypto
            .createHash("sha256")
            .update(String(token).trim())
            .digest("hex");

        const updated = await NewsletterSubscriber.findOneAndUpdate(
            { unsubscribeTokenHash, isSubscribed: true },
            { $set: { isSubscribed: false } },
            { returnDocument: "after" }
        );

        if (!updated) {
            throw new AppError("Invalid or already used unsubscribe token", 400, "INVALID_UNSUBSCRIBE_TOKEN");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Unsubscribed from newsletter successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/newsletter
 */
const adminListSubscribers = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = {};

        if (req.query.isSubscribed !== undefined && req.query.isSubscribed !== "") {
            filter.isSubscribed = parseBooleanParam(req.query.isSubscribed, "isSubscribed");
        }

        const [subscribers, total] = await Promise.all([
            NewsletterSubscriber.find(filter)
                .select("-unsubscribeTokenHash")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            NewsletterSubscriber.countDocuments(filter)
        ]);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Newsletter subscribers fetched successfully",
            data: { subscribers },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    getPublicContent,
    adminGetContent,
    adminUpdateContent,
    getPublicSettings,
    adminGetSettings,
    adminUpdateSettings,
    submitContact,
    adminListContacts,
    adminUpdateContactStatus,
    subscribeNewsletter,
    unsubscribeNewsletter,
    adminListSubscribers
};
