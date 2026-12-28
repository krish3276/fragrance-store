const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// Mock ../utils/email before requiring ../services/emailService (no SMTP, no DB)
const sentEmails = [];
const emailUtilPath = require.resolve(path.join(__dirname, "../utils/email.js"));
require.cache[emailUtilPath] = {
    id: emailUtilPath,
    filename: emailUtilPath,
    loaded: true,
    exports: {
        sendEmail: async (payload) => {
            sentEmails.push(payload);
        }
    }
};

const {
    sendOrderConfirmationEmail,
    sendOrderStatusEmail
} = require("../services/emailService");

describe("emailService order confirmation & cancellation templates (mocked)", () => {
    beforeEach(() => {
        sentEmails.length = 0;
    });

    it("renders order.discount in confirmation email when discount > 0", async () => {
        await sendOrderConfirmationEmail({
            user: { name: "Asha", email: "asha@example.com" },
            order: {
                orderNumber: "ORD-101",
                paymentMethod: "COD",
                paymentStatus: "Pending",
                subtotal: 150000,
                discount: 30000,
                shippingCharge: 0,
                totalAmount: 120000,
                items: [{ name: "Royal Oud", size: "50ml", quantity: 1, price: 150000 }],
                shippingAddress: {
                    fullName: "Asha",
                    addressLine1: "12 MG Road",
                    city: "Mumbai",
                    state: "Maharashtra",
                    postalCode: "400001"
                }
            }
        });

        assert.equal(sentEmails.length, 1);
        assert.match(sentEmails[0].html, /Discount/);
        assert.match(sentEmails[0].html, /-₹300/);
    });

    it("uses order.paymentDetails.refundStatus and 'is being processed' for Cancelled + Paid", async () => {
        await sendOrderStatusEmail({
            user: { name: "Asha", email: "asha@example.com" },
            order: {
                orderNumber: "ORD-102",
                orderStatus: "Cancelled",
                paymentStatus: "Paid",
                totalAmount: 120000,
                paymentDetails: { refundStatus: "Initiated" },
                cancellationReason: "Changed mind"
            }
        });

        assert.equal(sentEmails.length, 1);
        assert.match(sentEmails[0].html, /is being processed \(Initiated\)/);
    });

    it("shows 'has been processed' refund note for Cancelled + Refunded", async () => {
        await sendOrderStatusEmail({
            user: { name: "Asha", email: "asha@example.com" },
            order: {
                orderNumber: "ORD-103",
                orderStatus: "Cancelled",
                paymentStatus: "Refunded",
                totalAmount: 120000,
                paymentDetails: { refundStatus: "Processed" },
                cancellationReason: "Changed mind"
            }
        });

        assert.equal(sentEmails.length, 1);
        assert.match(sentEmails[0].html, /has been processed \(Processed\)/);
    });

    it("uses accurate failure wording instead of 'is being processed' for Cancelled + Paid + Failed refund", async () => {
        await sendOrderStatusEmail({
            user: { name: "Asha", email: "asha@example.com" },
            order: {
                orderNumber: "ORD-104",
                orderStatus: "Cancelled",
                paymentStatus: "Paid",
                totalAmount: 120000,
                paymentDetails: { refundStatus: "Failed" },
                cancellationReason: "Changed mind"
            }
        });

        assert.equal(sentEmails.length, 1);
        assert.match(sentEmails[0].html, /could not be completed automatically \(Failed\)/);
        assert.match(sentEmails[0].html, /Please contact our support team with your order number/);
        assert.doesNotMatch(sentEmails[0].html, /is being processed/);
        assert.doesNotMatch(sentEmails[0].html, /will follow up/);
    });
});
