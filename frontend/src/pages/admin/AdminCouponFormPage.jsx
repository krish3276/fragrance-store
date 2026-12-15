import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import API from "../../api/api";
import CouponForm from "../../components/admin/CouponForm";

export default function AdminCouponFormPage() {
    const { couponId } = useParams();
    const navigate = useNavigate();
    const isEdit = Boolean(couponId);

    const [initialCoupon, setInitialCoupon] = useState(null);
    const [loading, setLoading] = useState(isEdit);
    const [loadError, setLoadError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState("");

    useEffect(() => {
        if (!isEdit) return;
        let mounted = true;
        setLoading(true);
        setLoadError("");
        const loadCoupon = async () => {
            try {
                let pageNum = 1;
                let totalPages = 1;
                let found = null;

                while (pageNum <= totalPages && !found) {
                    const res = await API.get(`/admin/coupons?page=${pageNum}&limit=50`);
                    const list = res.data?.data?.coupons || [];
                    totalPages = res.data?.meta?.totalPages || 1;
                    found = list.find((c) => String(c._id) === String(couponId)) || null;
                    pageNum += 1;
                }

                if (!mounted) return;
                if (!found) {
                    setLoadError("Coupon not found or may have been deleted.");
                } else {
                    setInitialCoupon(found);
                }
            } catch (err) {
                if (mounted) {
                    setLoadError(err.response?.data?.message || "Failed to load coupon.");
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };

        loadCoupon();
        return () => {
            mounted = false;
        };
    }, [isEdit, couponId]);

    const handleSubmit = async (payload) => {
        setSubmitting(true);
        setServerError("");
        try {
            if (isEdit) {
                await API.put(`/admin/coupons/${couponId}`, payload);
            } else {
                await API.post("/admin/coupons", payload);
            }
            navigate("/admin/coupons", { replace: true });
        } catch (err) {
            setServerError(err.response?.data?.message || "Failed to save coupon.");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-4xl h-64 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
        );
    }

    if (isEdit && (loadError || !initialCoupon)) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-3" />
                <h2 className="font-headline text-2xl font-semibold text-on-surface mb-1.5">
                    Coupon Not Available
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mb-5">{loadError}</p>
                <Link
                    to="/admin/coupons"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Coupons</span>
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <Link
                to="/admin/coupons"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
            >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Coupons</span>
            </Link>

            <CouponForm
                key={initialCoupon?._id || "new-coupon"}
                mode={isEdit ? "edit" : "create"}
                initialCoupon={initialCoupon}
                onSubmit={handleSubmit}
                onCancel={() => navigate("/admin/coupons")}
                submitting={submitting}
                serverError={serverError}
            />
        </div>
    );
}
