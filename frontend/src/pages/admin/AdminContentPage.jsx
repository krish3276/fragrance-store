import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import API from "../../api/api";
import { useAuth } from "../../context/AuthContext";
import AnnouncementBarEditor from "../../components/admin/AnnouncementBarEditor";
import HeroBannerManager from "../../components/admin/HeroBannerManager";
import PromotionalOffersManager from "../../components/admin/PromotionalOffersManager";
import DiscoverySectionEditor from "../../components/admin/DiscoverySectionEditor";

export default function AdminContentPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [isActive, setIsActive] = useState(true);
    const [announcementBar, setAnnouncementBar] = useState({
        enabled: false,
        text: "",
        linkText: "",
        link: ""
    });
    const [heroBanners, setHeroBanners] = useState([]);
    const [promotionalOffers, setPromotionalOffers] = useState([]);
    const [featuredSections, setFeaturedSections] = useState({});

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState({ type: "", text: "" });
    const [isDirty, setIsDirty] = useState(false);
    const [hasOpenBannerDraft, setHasOpenBannerDraft] = useState(false);
    const [hasOpenOfferDraft, setHasOpenOfferDraft] = useState(false);

    const fetchContent = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            const res = await API.get("/admin/content");
            const c = res.data?.data?.content;
            if (c) {
                setIsActive(c.isActive !== undefined ? Boolean(c.isActive) : true);
                setAnnouncementBar({
                    enabled: Boolean(c.announcementBar?.enabled),
                    text: c.announcementBar?.text || "",
                    linkText: c.announcementBar?.linkText || "",
                    link: c.announcementBar?.link || ""
                });
                const sorted = [...(c.heroBanners || [])].sort(
                    (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
                );
                setHeroBanners(sorted);
                const sortedOffers = [...(c.promotionalOffers || [])].sort(
                    (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
                );
                setPromotionalOffers(sortedOffers);
                setFeaturedSections(c.featuredSections || {});
            }
            setIsDirty(false);
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setLoadError(err.response?.data?.message || "Failed to load homepage content.");
        } finally {
            setLoading(false);
        }
    }, [logout, navigate]);

    useEffect(() => {
        fetchContent();
    }, [fetchContent]);

    useEffect(() => {
        if (!isDirty) return;
        const onBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }, [isDirty]);

    const handleSaveAll = async (e) => {
        e.preventDefault();
        if (saving) return;

        if (hasOpenBannerDraft) {
            setFeedback({
                type: "error",
                text: "You have an unapplied banner draft open. Click 'Add to Banner List' (or 'Apply Banner Edit' / 'Cancel') in Hero Banners before saving."
            });
            return;
        }
        if (hasOpenOfferDraft) {
            setFeedback({
                type: "error",
                text: "You have an unapplied promotional offer draft open. Click 'Add to Offers List' (or 'Apply Offer Edit' / 'Cancel') in Promotional Offers before saving."
            });
            return;
        }

        setSaving(true);
        setFeedback({ type: "", text: "" });
        try {
            const payload = {
                isActive,
                announcementBar,
                heroBanners,
                promotionalOffers,
                featuredSections
            };
            const res = await API.put("/admin/content", payload);
            const saved = res.data?.data?.content;
            if (saved) {
                const sorted = [...(saved.heroBanners || [])].sort(
                    (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
                );
                setHeroBanners(sorted);
                const sortedOffers = [...(saved.promotionalOffers || [])].sort(
                    (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
                );
                setPromotionalOffers(sortedOffers);
                setAnnouncementBar(saved.announcementBar || announcementBar);
                setFeaturedSections(saved.featuredSections || {});
                setIsActive(saved.isActive !== undefined ? Boolean(saved.isActive) : true);
            }
            setIsDirty(false);
            setFeedback({
                type: "success",
                text: "Homepage content saved and published."
            });
        } catch (err) {
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Failed to save homepage content."
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-5xl space-y-4">
                <div className="h-44 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
                <div className="h-64 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-2" />
                <p className="text-xs sm:text-sm text-on-surface-variant mb-4">{loadError}</p>
                <button
                    type="button"
                    onClick={fetchContent}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                </button>
            </div>
        );
    }

    return (
        <form onSubmit={handleSaveAll} className="space-y-6 max-w-5xl">
            {feedback.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm text-xs font-medium flex items-center gap-2 ${feedback.type === "success"
                        ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                        : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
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

            {isDirty && (
                <div
                    role="status"
                    className="px-4 py-3 rounded-sm bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex flex-wrap items-center justify-between gap-3"
                >
                    <span>You have unsaved homepage content changes. Click Save before leaving this page.</span>
                    <button
                        type="submit"
                        disabled={saving}
                        className="px-3.5 py-1.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-55 text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        {saving ? "Saving..." : "Save Now"}
                    </button>
                </div>
            )}

            <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-on-surface cursor-pointer">
                    <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => {
                            setIsDirty(true);
                            setIsActive(e.target.checked);
                        }}
                        className="w-4 h-4 accent-[#1B1B1B]"
                    />
                    <span>Publish Custom Homepage Content (Uncheck to fall back to defaults)</span>
                </label>

                <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-55 text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                >
                    {saving ? "Saving..." : "Save Homepage Content"}
                </button>
            </div>

            <AnnouncementBarEditor
                value={announcementBar}
                onChange={(nextBar) => {
                    setIsDirty(true);
                    setAnnouncementBar(nextBar);
                }}
            />

            <HeroBannerManager
                banners={heroBanners}
                onDraftOpenChange={setHasOpenBannerDraft}
                onChange={(nextBanners) => {
                    setIsDirty(true);
                    setHeroBanners(nextBanners);
                }}
            />

            <PromotionalOffersManager
                offers={promotionalOffers}
                onDraftOpenChange={setHasOpenOfferDraft}
                onChange={(nextOffers) => {
                    setIsDirty(true);
                    setPromotionalOffers(nextOffers);
                }}
            />

            <DiscoverySectionEditor
                value={featuredSections.discovery || {}}
                onChange={(nextDiscovery) => {
                    setIsDirty(true);
                    setFeaturedSections((prev) => ({
                        ...prev,
                        discovery: nextDiscovery
                    }));
                }}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <span className="text-xs text-on-surface-variant">
                    {isDirty ? "You have unsaved homepage content changes." : "All content saved."}
                </span>
                <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-55 text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                >
                    {saving ? "Saving..." : "Save Homepage Content"}
                </button>
            </div>
        </form>
    );
}
