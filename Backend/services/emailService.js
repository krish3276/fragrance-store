const User = require("../Models/user");
const { getFrontendUrl } = require("../config/env");
const { sendEmail } = require("../utils/email");

const escapeHtml = (val) =>
    String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const formatInr = (paise) => {
    const rupees = Math.round(Number(paise || 0)) / 100;
    return `₹${rupees.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};

const getClientBase = () => getFrontendUrl();

const wrapAureliaLayout = ({ title, preheader, bodyHtml }) => `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:#FAF8F5;font-family:Georgia,'Times New Roman',serif;color:#171513;">
  <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader || "")}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF8F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border:1px solid #E8E2D7;">
          <tr>
            <td style="background-color:#171513;padding:24px 32px;text-align:center;border-bottom:2px solid #C9A968;">
              <div style="font-size:24px;letter-spacing:0.28em;color:#FAF8F5;font-weight:600;">AURELIA</div>
              <div style="font-size:9px;letter-spacing:0.35em;color:#C9A968;margin-top:4px;font-family:Arial,sans-serif;">MAISON DE PARFUM</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px 0;font-size:22px;font-weight:600;color:#171513;">${escapeHtml(title)}</h1>
              <div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#3D3833;">
                ${bodyHtml}
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAF8F5;padding:20px 32px;border-top:1px solid #E8E2D7;font-family:Arial,sans-serif;font-size:11px;color:#6E675F;text-align:center;">
              Aurelia Maison de Parfum • India<br/>
              <a href="${getClientBase()}/shop" style="color:#9A7B3E;text-decoration:none;">Explore Collection</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

const resolveRecipientUser = async (order, providedUser) => {
    if (providedUser?.email) return providedUser;
    if (order?.user?.email) return order.user;
    if (!order?.user) return null;
    return User.findById(order.user).select("name email").lean();
};

const sendWelcomeEmail = async (user) => {
    if (!user?.email) return;
    try {
        const shopUrl = `${getClientBase()}/shop`;
        await sendEmail({
            to: user.email,
            subject: "Welcome to Aurelia Maison de Parfum",
            text: `Welcome ${user.name || ""}, thank you for joining Aurelia Maison de Parfum. Explore our collection: ${shopUrl}`,
            html: wrapAureliaLayout({
                title: `Welcome, ${user.name || "Collector"}`,
                preheader: "Your Aurelia Maison de Parfum account is ready.",
                bodyHtml: `
                  <p>Thank you for creating an account with <strong>Aurelia Maison de Parfum</strong>.</p>
                  <p>Discover small-batch Eau de Parfums, Extraits, and curated Discovery Sets crafted for enduring sillage.</p>
                  <p style="margin-top:24px;">
                    <a href="${shopUrl}" style="display:inline-block;padding:12px 24px;background-color:#171513;color:#FAF8F5;text-decoration:none;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;">Explore Fragrances</a>
                  </p>
                `
            })
        });
    } catch (err) {
        console.error("sendWelcomeEmail failed:", err.message);
    }
};

const sendOrderConfirmationEmail = async ({ order, user }) => {
    try {
        const recipient = await resolveRecipientUser(order, user);
        if (!recipient?.email) return;

        const ordersUrl = `${getClientBase()}/orders`;
        const itemsRows = (order.items || [])
            .map(
                (item) => `
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #E8E2D7;">${escapeHtml(item.productName)} (${escapeHtml(item.size)}) × ${item.quantity}</td>
                  <td align="right" style="padding:8px 0;border-bottom:1px solid #E8E2D7;">${formatInr(item.totalPrice)}</td>
                </tr>`
            )
            .join("");

        const addr = order.shippingAddress || {};
        await sendEmail({
            to: recipient.email,
            subject: `Order Confirmed: ${order.orderNumber} — Aurelia`,
            text: `Thank you for your order ${order.orderNumber}. Total: ${formatInr(order.totalAmount)}. Track your order at ${ordersUrl}`,
            html: wrapAureliaLayout({
                title: "Thank You for Your Order",
                preheader: `Order ${order.orderNumber} has been placed.`,
                bodyHtml: `
                  <p>Dear ${escapeHtml(recipient.name || addr.fullName || "Customer")},</p>
                  <p>We have received your order <strong>${escapeHtml(order.orderNumber)}</strong> (${escapeHtml(order.paymentMethod)} • ${escapeHtml(order.paymentStatus)}).</p>
                  <table width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;font-size:13px;">
                    ${itemsRows}
                    <tr>
                      <td style="padding:8px 0;color:#6E675F;">Subtotal</td>
                      <td align="right" style="padding:8px 0;">${formatInr(order.subtotal)}</td>
                    </tr>
                    ${order.discount > 0 ? `<tr><td style="padding:4px 0;color:#6E675F;">Discount</td><td align="right" style="padding:4px 0;">-${formatInr(order.discount)}</td></tr>` : ""}
                    <tr>
                      <td style="padding:4px 0;color:#6E675F;">Shipping</td>
                      <td align="right" style="padding:4px 0;">${order.shippingCharge > 0 ? formatInr(order.shippingCharge) : "Free"}</td>
                    </tr>
                    <tr>
                      <td style="padding:10px 0;font-weight:bold;border-top:1px solid #171513;">Total</td>
                      <td align="right" style="padding:10px 0;font-weight:bold;border-top:1px solid #171513;">${formatInr(order.totalAmount)}</td>
                    </tr>
                  </table>
                  <p style="font-size:12px;color:#6E675F;">
                    <strong>Delivery Address:</strong><br/>
                    ${escapeHtml(addr.fullName || "")}, ${escapeHtml(addr.addressLine1 || "")}${addr.addressLine2 ? `, ${escapeHtml(addr.addressLine2)}` : ""}, ${escapeHtml(addr.city || "")}, ${escapeHtml(addr.state || "")} — ${escapeHtml(addr.postalCode || "")}
                  </p>
                  <p style="margin-top:20px;">
                    <a href="${ordersUrl}" style="display:inline-block;padding:12px 24px;background-color:#171513;color:#FAF8F5;text-decoration:none;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;">View Order Status</a>
                  </p>
                `
            })
        });
    } catch (err) {
        console.error("sendOrderConfirmationEmail failed:", err.message);
    }
};

const sendOrderStatusEmail = async ({ order, user }) => {
    try {
        const recipient = await resolveRecipientUser(order, user);
        if (!recipient?.email) return;

        const ordersUrl = `${getClientBase()}/orders`;
        const isCancelled = order.orderStatus === "Cancelled";
        const subject = isCancelled
            ? `Order Cancelled: ${order.orderNumber} — Aurelia`
            : `Order ${order.orderStatus}: ${order.orderNumber} — Aurelia`;

        const refundStatus = order.paymentDetails?.refundStatus || "Pending";
        let refundNote = "";
        if (isCancelled && (order.paymentStatus === "Refunded" || refundStatus === "Processed")) {
            refundNote = `<p>Because this order was paid online, your refund of <strong>${formatInr(order.totalAmount)}</strong> has been processed (${escapeHtml(refundStatus)}).</p>`;
        } else if (isCancelled && order.paymentStatus === "Paid" && refundStatus === "Failed") {
            refundNote = `<p>Because this order was paid online, your refund of <strong>${formatInr(order.totalAmount)}</strong> could not be completed automatically (${escapeHtml(refundStatus)}). Please contact our support team with your order number <strong>${escapeHtml(order.orderNumber)}</strong> so we can assist you.</p>`;
        } else if (isCancelled && order.paymentStatus === "Paid") {
            refundNote = `<p>Because this order was paid online, your refund of <strong>${formatInr(order.totalAmount)}</strong> is being processed (${escapeHtml(refundStatus)}).</p>`;
        }

        await sendEmail({
            to: recipient.email,
            subject,
            text: `Your order ${order.orderNumber} status is now ${order.orderStatus}. View details at ${ordersUrl}`,
            html: wrapAureliaLayout({
                title: `Order ${order.orderStatus}`,
                preheader: `Update for order ${order.orderNumber}.`,
                bodyHtml: `
                  <p>Dear ${escapeHtml(recipient.name || "Customer")},</p>
                  <p>Your order <strong>${escapeHtml(order.orderNumber)}</strong> has been updated to: <strong>${escapeHtml(order.orderStatus)}</strong>.</p>
                  ${isCancelled && order.cancellationReason ? `<p>Reason: ${escapeHtml(order.cancellationReason)}</p>` : ""}
                  ${refundNote}
                  <p style="margin-top:20px;">
                    <a href="${ordersUrl}" style="display:inline-block;padding:12px 24px;background-color:#171513;color:#FAF8F5;text-decoration:none;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;">Track Order</a>
                  </p>
                `
            })
        });
    } catch (err) {
        console.error("sendOrderStatusEmail failed:", err.message);
    }
};

const sendContactAckEmail = async ({ name, email, subject }) => {
    if (!email) return;
    try {
        await sendEmail({
            to: email,
            subject: `We received your message: ${subject}`,
            text: `Dear ${name}, thank you for contacting Aurelia Maison de Parfum regarding "${subject}". Our concierge will reply shortly.`,
            html: wrapAureliaLayout({
                title: "Concierge Inquiry Received",
                preheader: "Thank you for reaching out to Aurelia Maison de Parfum.",
                bodyHtml: `
                  <p>Dear ${escapeHtml(name)},</p>
                  <p>Thank you for contacting <strong>Aurelia Maison de Parfum</strong> regarding <strong>${escapeHtml(subject)}</strong>.</p>
                  <p>Our concierge team has received your message and will respond shortly.</p>
                `
            })
        });
    } catch (err) {
        console.error("sendContactAckEmail failed:", err.message);
    }
};

const getSafeErrorCategory = (err) => {
    const candidate = err?.code || err?.name;
    return typeof candidate === "string" && /^[A-Za-z0-9_]+$/.test(candidate)
        ? candidate
        : "UNKNOWN_ERROR";
};

const sendNewsletterWelcomeEmail = async ({ email, unsubscribeUrl }) => {
    if (!email || !unsubscribeUrl) return;
    try {
        const safeUnsubscribeUrl = escapeHtml(unsubscribeUrl);
        await sendEmail({
            to: email,
            subject: "Welcome to our Fragrance Newsletter",
            text: `Thank you for subscribing to Aurelia Maison de Parfum! You can unsubscribe anytime at: ${unsubscribeUrl}`,
            html: wrapAureliaLayout({
                title: "Welcome to the Inner Circle",
                preheader: "You are now subscribed to Aurelia Maison de Parfum updates.",
                bodyHtml: `
                  <p>Thank you for subscribing to <strong>Aurelia Maison de Parfum</strong>.</p>
                  <p>You will receive early access to private releases, seasonal editions, and house notes.</p>
                  <p style="margin-top:20px;font-size:12px;color:#6E675F;">
                    You can <a href="${safeUnsubscribeUrl}" style="color:#9A7B3E;">unsubscribe anytime</a>.
                  </p>
                `
            })
        });
    } catch (err) {
        console.error(`[ERROR] Newsletter welcome email dispatch failed (${getSafeErrorCategory(err)})`);
    }
};

module.exports = {
    sendWelcomeEmail,
    sendOrderConfirmationEmail,
    sendOrderStatusEmail,
    sendContactAckEmail,
    sendNewsletterWelcomeEmail
};
