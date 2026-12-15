import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import API from "../../api/api";
import TaxonomyForm from "../../components/admin/TaxonomyForm";

export default function AdminCategoryFormPage() {
    const { categoryId } = useParams();
    const navigate = useNavigate();
    const isEdit = Boolean(categoryId);

    const [initialData, setInitialData] = useState(null);
    const [loading, setLoading] = useState(isEdit);
    const [loadError, setLoadError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState("");

    useEffect(() => {
        if (!isEdit) return;
        let mounted = true;
        setLoading(true);
        setLoadError("");
        API.get("/admin/categories")
            .then((res) => {
                if (!mounted) return;
                const list = res.data?.data?.categories || [];
                const found = list.find((c) => String(c._id) === String(categoryId));
                if (!found) {
                    setLoadError("Category not found or may have been deleted.");
                } else {
                    setInitialData(found);
                }
            })
            .catch((err) => {
                if (mounted) {
                    setLoadError(err.response?.data?.message || "Failed to load category.");
                }
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });
        return () => {
            mounted = false;
        };
    }, [isEdit, categoryId]);

    const handleSubmit = async (payload) => {
        setSubmitting(true);
        setServerError("");
        try {
            if (isEdit) {
                await API.put(`/admin/categories/${categoryId}`, payload);
            } else {
                await API.post("/admin/categories", payload);
            }
            navigate("/admin/categories", { replace: true });
        } catch (err) {
            setServerError(err.response?.data?.message || "Failed to save category.");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-3xl h-64 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
        );
    }

    if (isEdit && (loadError || !initialData)) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-3" />
                <h2 className="font-headline text-2xl font-semibold text-on-surface mb-1.5">
                    Category Not Available
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mb-5">{loadError}</p>
                <Link
                    to="/admin/categories"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Categories</span>
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <Link
                to="/admin/categories"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
            >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Categories</span>
            </Link>

            <TaxonomyForm
                key={initialData?._id || "new-category"}
                entityLabel="Category"
                uploadType="category"
                mode={isEdit ? "edit" : "create"}
                initialData={initialData}
                onSubmit={handleSubmit}
                onCancel={() => navigate("/admin/categories")}
                submitting={submitting}
                serverError={serverError}
            />
        </div>
    );
}
