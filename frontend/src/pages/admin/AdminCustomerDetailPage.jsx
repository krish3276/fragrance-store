import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    MapPin,
    Power,
    ShoppingBag,
    User
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";

const formatDateTime = (iso) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

export default function AdminCustomerDetailPage() {
    const { customerId } = useParams();
    const navigate = useNavigate();
    const { user: currentUser, logout } = useAuth();

    const [customer, setCustomer] = useState(null);
    const [orders, setOrders] = useState([]);
    const [ordersMeta, setOrdersMeta] = useState({ total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [confirmOpen, setConfirmOpen] = useState(false);
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [feedback, setFeedback] = useState({ type: "", text: "" });

    const fetchCustomerDetails = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [userRes, ordersRes] = await Promise.all([
                API.get(`/admin/users/${customerId}`),
                API.get(`/admin/orders?userId=${encodeURIComponent(customerId)}&limit=10`)
            ]);
            setCustomer(userRes.data?.data?.user || null);
            setOrders(ordersRes.data?.data?.orders || []);
            setOrdersMeta(ordersRes.data?.meta || { total: 0 });
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load customer details.");
        } finally {
            setLoading(false);
        }
    }, [customerId, logout, navigate]);

    useEffect(() => {
        fetchCustomerDetails();
    }, [fetchCustomerDetails]);

    const handleToggleStatus = async () => {
        if (!customer || updatingStatus) return;
        const nextIsActive = !customer.isActive;
        setUpdatingStatus(true);
        setFeedback({ type: "", text: "" });
        try {
            const res = await API.patch(`/admin/users/${customer._id}/status`, {
                isActive: nextIsActive
            });
            setCustomer(res.data?.data?.user || { ...customer, isActive: nextIsActive });
            setConfirmOpen(false);
            setFeedback({
                type: "success",
                text: res.data?.message || `Account ${nextIsActive ? "activated" : "deactivated"}.`
            });
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Failed to update account status."
            });
            setConfirmOpen(false);
        } finally {
            setUpdatingStatus(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-5xl space-y-4">
                <div className="h-36 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                <div className="h-56 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
            </div>
        );
    }

    if (error || !customer) {
        return (
            <div className="max-w-xl bg-surface-container-lowest border border-red-200 rounded-sm p-8 text-center space-y-3">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto" />
                <h2 className="font-headline text-xl font-semibold text-on-surface">
                    Customer Not Available
                </h2>
                <p className="text-sm text-on-surface-variant">{error || "Customer not found."}</p>
                <Link
                    to="/admin/customers"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Customers</span>
                </Link>
            </div>
        );
    }

    const isSelf = String(customer._id) === String(currentUser?._id);

    return (
        <div className="max-w-5xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                    to="/admin/customers"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Customers</span>
                </Link>

                <button
                    type="button"
                    disabled={isSelf || updatingStatus}
                    onClick={() => setConfirmOpen(true)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-sm border text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        customer.isActive
                            ? "border-red-200 text-[#991B1B] hover:bg-red-50"
                            : "border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                    }`}
                >
                    <Power className="w-3.5 h-3.5" />
                    <span>
                        {isSelf
                            ? "Current Admin Session"
                            : customer.isActive
                              ? "Deactivate Account"
                              : "Activate Account"}
                    </span>
                </button>
            </div>

            {feedback.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm border text-xs flex items-center gap-2 ${
                        feedback.type === "success"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-red-50 border-red-200 text-[#991B1B]"
                    }`}
                >
                    {feedback.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* Profile Card */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-outline-variant/60 pb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-charcoal text-on-charcoal flex items-center justify-center">
                            <User className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="font-headline text-2xl font-semibold text-on-surface">
                                {customer.name}
                            </h2>
                            <p className="text-xs text-on-surface-variant">{customer.email}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <span
                            className={`px-2.5 py-1 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                customer.role === "admin"
                                    ? "bg-amber-50 text-amber-900 border-amber-200"
                                    : "bg-stone-100 text-stone-700 border-stone-300"
                            }`}
                        >
                            {customer.role}
                        </span>
                        <span
                            className={`px-2.5 py-1 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                customer.isActive
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    : "bg-red-50 text-[#991B1B] border-red-200"
                            }`}
                        >
                            {customer.isActive ? "Active" : "Deactivated"}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                        <span className="block text-[11px] font-label uppercase tracking-wider text-on-surface-variant">
                            Phone
                        </span>
                        <span className="font-medium text-on-surface tabular-nums">
                            {customer.phone || "Not provided"}
                        </span>
                    </div>
                    <div>
                        <span className="block text-[11px] font-label uppercase tracking-wider text-on-surface-variant">
                            Registered
                        </span>
                        <span className="font-medium text-on-surface">
                            {formatDateTime(customer.createdAt)}
                        </span>
                    </div>
                    <div>
                        <span className="block text-[11px] font-label uppercase tracking-wider text-on-surface-variant">
                            Total Orders
                        </span>
                        <span className="font-medium text-on-surface tabular-nums">
                            {ordersMeta.total ?? orders.length}
                        </span>
                    </div>
                </div>
            </section>

            {/* Saved Addresses */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-primary-text" />
                    <h3 className="font-headline text-lg font-semibold text-on-surface">
                        Saved Addresses ({customer.addresses?.length || 0})
                    </h3>
                </div>

                {!customer.addresses || customer.addresses.length === 0 ? (
                    <p className="text-sm text-on-surface-variant">No saved addresses on this account.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {customer.addresses.map((addr) => (
                            <div
                                key={addr._id}
                                className="p-4 rounded-sm border border-outline-variant/80 bg-surface space-y-1 text-xs"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold uppercase tracking-wider text-primary-text">
                                        {addr.label || "Address"}
                                    </span>
                                    {addr.isDefault && (
                                        <span className="px-2 py-0.5 rounded-[2px] bg-charcoal text-on-charcoal text-[10px] font-semibold uppercase">
                                            Default
                                        </span>
                                    )}
                                </div>
                                {addr.fullName && (
                                    <p className="font-semibold text-on-surface text-sm">{addr.fullName}</p>
                                )}
                                <p className="text-on-surface-variant">
                                    {addr.addressLine1}
                                    {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                                </p>
                                <p className="text-on-surface-variant">
                                    {addr.city}, {addr.state} — {addr.postalCode}
                                </p>
                                <p className="text-on-surface-variant">
                                    {addr.country || "India"}
                                    {addr.phone ? ` • ${addr.phone}` : ""}
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Recent Orders */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-primary-text" />
                        <h3 className="font-headline text-lg font-semibold text-on-surface">
                            Order History ({ordersMeta.total ?? orders.length})
                        </h3>
                    </div>
                </div>

                {orders.length === 0 ? (
                    <p className="text-sm text-on-surface-variant">This account has not placed any orders yet.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-outline-variant text-[11px] font-label uppercase tracking-wider text-on-surface-variant">
                                    <th className="py-2.5 pr-4">Order</th>
                                    <th className="py-2.5 px-4">Date</th>
                                    <th className="py-2.5 px-4">Total</th>
                                    <th className="py-2.5 px-4">Payment</th>
                                    <th className="py-2.5 px-4">Order Status</th>
                                    <th className="py-2.5 pl-4 text-right">Details</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/60">
                                {orders.map((ord) => (
                                    <tr key={ord._id}>
                                        <td className="py-3 pr-4 font-mono text-xs font-semibold">
                                            {ord.orderNumber}
                                        </td>
                                        <td className="py-3 px-4 text-xs text-on-surface-variant">
                                            {formatDateTime(ord.createdAt)}
                                        </td>
                                        <td className="py-3 px-4 font-semibold tabular-nums">
                                            {formatPaise(ord.totalAmount)}
                                        </td>
                                        <td className="py-3 px-4 text-xs">
                                            {ord.paymentMethod} • {ord.paymentStatus}
                                        </td>
                                        <td className="py-3 px-4 text-xs font-semibold">{ord.orderStatus}</td>
                                        <td className="py-3 pl-4 text-right">
                                            <Link
                                                to={`/admin/orders/${ord._id}`}
                                                className="text-xs font-semibold text-primary-text hover:underline"
                                            >
                                                View Order →
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Confirmation Modal */}
            {confirmOpen && (
                <div className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4">
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm max-w-md w-full p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            {customer.isActive ? "Deactivate Account?" : "Activate Account?"}
                        </h3>
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                            {customer.isActive
                                ? `Deactivating ${customer.name} will invalidate active sessions and block sign-in.`
                                : `Activating ${customer.name} will restore sign-in access.`}
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                disabled={updatingStatus}
                                onClick={() => setConfirmOpen(false)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={updatingStatus}
                                onClick={handleToggleStatus}
                                className={`px-4 py-2 rounded-sm text-xs font-semibold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50 ${
                                    customer.isActive
                                        ? "bg-[#991B1B] hover:bg-red-900"
                                        : "bg-emerald-800 hover:bg-emerald-900"
                                }`}
                            >
                                {updatingStatus
                                    ? "Updating..."
                                    : customer.isActive
                                      ? "Confirm Deactivate"
                                      : "Confirm Activate"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
