const mongoose = require("mongoose");

const newsletterSubscriberSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        isSubscribed: {
            type: Boolean,
            default: true
        },
        unsubscribeTokenHash: {
            type: String,
            required: true,
            unique: true,
            select: false
        },
        subscribedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        collection: "newsletter_subscribers",
        timestamps: true
    }
);

const NewsletterSubscriber = mongoose.model("NewsletterSubscriber", newsletterSubscriberSchema);

module.exports = NewsletterSubscriber;
