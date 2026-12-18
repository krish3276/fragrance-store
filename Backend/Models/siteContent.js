const mongoose = require("mongoose");

const siteContentSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            default: "homepage"
        },
        announcementBar: {
            enabled: { type: Boolean, default: true },
            text: { type: String, trim: true, default: "" },
            linkText: { type: String, trim: true, default: "" },
            link: { type: String, trim: true, default: "" }
        },
        heroBanners: {
            type: [
                {
                    title: { type: String, trim: true },
                    subtitle: { type: String, trim: true },
                    image: { type: String, trim: true },
                    ctaText: { type: String, trim: true },
                    ctaLink: { type: String, trim: true },
                    displayOrder: { type: Number, default: 0 },
                    isActive: { type: Boolean, default: true }
                }
            ],
            default: []
        },
        promotionalOffers: {
            type: [
                {
                    eyebrow: { type: String, trim: true, default: "" },
                    title: { type: String, trim: true, required: true },
                    description: { type: String, trim: true, required: true },
                    image: { type: String, trim: true, required: true },
                    mobileImage: { type: String, trim: true, default: "" },
                    ctaText: { type: String, trim: true, required: true },
                    ctaLink: { type: String, trim: true, required: true },
                    displayOrder: { type: Number, default: 0 },
                    isActive: { type: Boolean, default: true }
                }
            ],
            default: []
        },
        featuredSections: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },
        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        collection: "site_contents",
        timestamps: true
    }
);

const SiteContent = mongoose.model("SiteContent", siteContentSchema);

module.exports = SiteContent;
