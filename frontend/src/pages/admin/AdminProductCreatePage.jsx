import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import API from "../../api/api";
import ProductForm from "../../components/admin/ProductForm";

export default function AdminProductCreatePage() {
    const navigate = useNavigate();
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState("");

    const handleCreate = async (payload) => {
        setSubmitting(true);
        setServerError("");
        try {
            const res = await API.post("/admin/products", payload);
            const createdId = res.data?.data?.product?._id;
            navigate(createdId ? `/admin/products/${createdId}/edit` : "/admin/products", {
                replace: true
            });
        } catch (err) {
            setServerError(
                err.response?.data?.message || "Failed to create product. Please check your inputs."
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
                <Link
                    to="/admin/products"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Products</span>
                </Link>
            </div>

            <ProductForm
                mode="create"
                onSubmitProduct={handleCreate}
                onCancel={() => navigate("/admin/products")}
                submitting={submitting}
                serverError={serverError}
            />
        </div>
    );
}
