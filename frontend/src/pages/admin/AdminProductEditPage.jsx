import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import API from "../../api/api";
import ProductForm from "../../components/admin/ProductForm";

export default function AdminProductEditPage() {
    const { productId } = useParams();
    const navigate = useNavigate();

    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState("");
    const [saveSuccess, setSaveSuccess] = useState("");

    const fetchProduct = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            const res = await API.get(`/admin/products/${productId}`);
            setProduct(res.data?.data?.product || null);
        } catch (err) {
            setLoadError(err.response?.data?.message || "Product could not be found.");
        } finally {
            setLoading(false);
        }
    }, [productId]);

    useEffect(() => {
        fetchProduct();
    }, [fetchProduct]);

    const handleUpdateProduct = async (payload) => {
        setSubmitting(true);
        setServerError("");
        setSaveSuccess("");
        try {
            await API.put(`/admin/products/${productId}`, payload);
            await fetchProduct();
            setSaveSuccess("Product changes saved successfully.");
        } catch (err) {
            setServerError(err.response?.data?.message || "Failed to update product.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleUpdateVariantStock = async (variantId, stock) => {
        await API.patch(`/admin/products/${productId}/variants/${variantId}/stock`, { stock });
        await fetchProduct();
    };

    if (loading) {
        return (
            <div className="space-y-4 max-w-5xl">
                <div className="h-6 w-36 bg-surface-container-high rounded animate-pulse" />
                <div className="h-80 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
            </div>
        );
    }

    if (loadError || !product) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-3" />
                <h2 className="font-headline text-2xl font-semibold text-on-surface mb-1.5">
                    Product Not Available
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mb-5">
                    {loadError || "This product may have been deleted or the ID is invalid."}
                </p>
                <Link
                    to="/admin/products"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Return to Products</span>
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                    to="/admin/products"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Products</span>
                </Link>

                <Link
                    to={`/product/${product.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-primary-text hover:text-on-surface underline underline-offset-4"
                >
                    View on Storefront ↗
                </Link>
            </div>

            {saveSuccess && (
                <div className="max-w-5xl px-4 py-3 rounded-sm bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{saveSuccess}</span>
                </div>
            )}

            <ProductForm
                key={product.updatedAt || product._id}
                mode="edit"
                initialProduct={product}
                onSubmitProduct={handleUpdateProduct}
                onUpdateVariantStock={handleUpdateVariantStock}
                onCancel={() => navigate("/admin/products")}
                submitting={submitting}
                serverError={serverError}
            />
        </div>
    );
}
