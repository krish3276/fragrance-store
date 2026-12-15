export const ORDER_STATUS_STYLES = {
    Pending: "bg-amber-50 text-amber-800 border-amber-200",
    Confirmed: "bg-sky-50 text-sky-800 border-sky-200",
    Processing: "bg-indigo-50 text-indigo-800 border-indigo-200",
    Shipped: "bg-purple-50 text-purple-800 border-purple-200",
    Delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Cancelled: "bg-red-50 text-[#991B1B] border-red-200"
};

export const PAYMENT_STATUS_STYLES = {
    Pending: "bg-amber-50 text-amber-800 border-amber-200",
    Paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Failed: "bg-red-50 text-[#991B1B] border-red-200",
    Refunded: "bg-stone-100 text-stone-700 border-stone-300"
};

export const REFUND_STATUS_STYLES = {
    None: "bg-stone-50 text-stone-600 border-stone-200",
    Pending: "bg-amber-50 text-amber-800 border-amber-200",
    Initiated: "bg-sky-50 text-sky-800 border-sky-200",
    Processed: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Failed: "bg-red-50 text-[#991B1B] border-red-200"
};

export const REFUND_STATUS_LABELS = {
    None: "None",
    Pending: "Refund Pending",
    Initiated: "Refund Initiated",
    Processed: "Refunded",
    Failed: "Refund Failed"
};
