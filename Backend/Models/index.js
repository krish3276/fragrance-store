const User = require("./user");
const Product = require("./product");
const Category = require("./category");
const Collection = require("./collection");
const Cart = require("./cart");
const Wishlist = require("./wishlist");
const Order = require("./order");
const Review = require("./review");
const Coupon = require("./coupon");
const Counter = require("./counter");
const CouponUsage = require("./couponUsage");
const PaymentAnomaly = require("./paymentAnomaly");
const WebhookEvent = require("./webhookEvent");
const SiteContent = require("./siteContent");
const StoreSettings = require("./storeSettings");
const ContactMessage = require("./contactMessage");
const NewsletterSubscriber = require("./newsletterSubscriber");
const StockAlert = require("./stockAlert");

module.exports = {
    User,
    Product,
    Category,
    Collection,
    Cart,
    Wishlist,
    Order,
    Review,
    Coupon,
    Counter,
    CouponUsage,
    PaymentAnomaly,
    WebhookEvent,
    SiteContent,
    StoreSettings,
    ContactMessage,
    NewsletterSubscriber,
    StockAlert
};
