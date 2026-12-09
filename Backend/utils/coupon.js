/**
 * Calculates integer-paise coupon discount from a Coupon document and server-side subtotal.
 */
const calculateCouponDiscount = (coupon, subtotal) => {
    if (!coupon || subtotal <= 0) return 0;

    let discount = 0;

    if (coupon.discountType === "percentage") {
        discount = Math.floor((subtotal * coupon.discountValue) / 100);
        if (coupon.maxDiscount != null) {
            discount = Math.min(discount, coupon.maxDiscount);
        }
    } else if (coupon.discountType === "fixed") {
        discount = coupon.discountValue;
    }

    return Math.max(0, Math.min(discount, subtotal));
};

module.exports = { calculateCouponDiscount };
