export const TIMELINE_STAGES = [
    {
        key: "Pending",
        title: "Order Placed",
        description: "Your order has been successfully received."
    },
    {
        key: "Confirmed",
        title: "Order Confirmed",
        description: "Your order has been confirmed and is being prepared."
    },
    {
        key: "Processing",
        title: "Processing",
        description: "Your fragrance order is being carefully prepared for dispatch."
    },
    {
        key: "Shipped",
        title: "Shipped",
        description: "Your order has been dispatched."
    },
    {
        key: "Delivered",
        title: "Delivered",
        description: "Your order has been successfully delivered."
    }
];

export const IN_PROGRESS_STATUSES = ["Pending", "Confirmed", "Processing", "Shipped"];

export const isOrderCancellable = (orderStatus) =>
    orderStatus === "Pending" || orderStatus === "Confirmed";

export const ORDER_STATUS_STYLES = {
    Pending: "bg-[#F2EEE4] text-[#5C4920] border-[#D5C19A]",
    Confirmed: "bg-[#EFE8D5] text-[#6E5319] border-[#B89A52]/60",
    Processing: "bg-[#E9E4D8] text-[#171615] border-[#B89A52]",
    Shipped: "bg-[#E4EFEA] text-[#0F3D33] border-[#0F3D33]/30",
    Delivered: "bg-[#E6F4EE] text-[#0F3D33] border-[#0F3D33]/35",
    Cancelled: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]"
};

export const PAYMENT_STATUS_STYLES = {
    Pending: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]",
    Paid: "bg-[#E6F4EE] text-[#0F3D33] border-[#0F3D33]/30",
    Failed: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
    Refunded: "bg-[#F2EEE4] text-[#5C4920] border-[#D5C19A]"
};

export const REFUND_STATUS_META = {
    None: {
        label: "Refund Not Applicable",
        description: "No online payment was captured for this order.",
        className: "bg-[#F2EEE4] text-[#5B564D] border-[#D5C19A]"
    },
    Pending: {
        label: "Refund Pending",
        description: "Your refund has been queued and will be initiated shortly.",
        className: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]"
    },
    Initiated: {
        label: "Refund Processing",
        description: "Your refund has been initiated with the payment provider.",
        className: "bg-[#EFE8D5] text-[#6E5319] border-[#B89A52]"
    },
    Processed: {
        label: "Refund Completed",
        description: "Your refund has been processed back to your original payment method.",
        className: "bg-[#E6F4EE] text-[#0F3D33] border-[#0F3D33]/35"
    },
    Failed: {
        label: "Refund Failed",
        description: "We encountered an issue processing your refund. Our concierge team can assist.",
        className: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]"
    }
};

export const formatOrderDate = (iso) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
};

export const formatOrderDateTime = (iso) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};
