import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Mail, MapPin, Phone, Send } from "lucide-react";
import API from "../api/api";

export default function ContactPage() {
    const [searchParams] = useSearchParams();
    const isBespokeGifting = searchParams.get("topic") === "bespoke-gifting";
    const [settings, setSettings] = useState(null);
    const [settingsLoading, setSettingsLoading] = useState(true);
    const [form, setForm] = useState({
        name: "",
        email: "",
        subject: isBespokeGifting ? "Wedding & Bespoke Gifting Inquiry" : "",
        message: ""
    });
    const [submitting, setSubmitting] = useState(false);
    const [status, setStatus] = useState({ type: "", text: "" });

    useEffect(() => {
        if (isBespokeGifting) {
            setForm((prev) => ({
                ...prev,
                subject: prev.subject || "Wedding & Bespoke Gifting Inquiry"
            }));
        }
    }, [isBespokeGifting]);

    useEffect(() => {
        API.get("/settings")
            .then((res) => setSettings(res.data?.data?.settings || null))
            .catch(() => {})
            .finally(() => setSettingsLoading(false));
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setStatus({ type: "", text: "" });
        try {
            const res = await API.post("/contact", form);
            setStatus({
                type: "success",
                text: res.data?.message || "Your inquiry has been submitted. Our concierge will reply shortly."
            });
            setForm({ name: "", email: "", subject: "", message: "" });
        } catch (err) {
            setStatus({
                type: "error",
                text: err.response?.data?.message || "Please fill all fields and try again."
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="bg-surface text-on-surface py-14 lg:py-20">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
                <div className="lg:col-span-5 flex flex-col gap-5">
                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        {isBespokeGifting ? "Bespoke Gifting Concierge" : "Concierge"}
                    </span>
                    <h1 className="font-display text-4xl sm:text-5xl font-semibold text-on-surface">
                        {isBespokeGifting
                            ? "Wedding & Bespoke Gifting"
                            : "We'd Love to Hear From You"}
                    </h1>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                        {isBespokeGifting
                            ? "Planning wedding favours, bridal trousseau boxes, or corporate gifting? Share your quantity and fragrance preferences with our Mumbai concierge team."
                            : "Need help choosing a signature scent, tracking an order, or curating wedding trousseau gift boxes? Reach out to our Mumbai concierge team."}
                    </p>
                    {isBespokeGifting && (
                        <div>
                            <Link
                                to="/shop?category=gift-sets"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary-text hover:text-on-surface underline underline-offset-4"
                            >
                                Browse Ready-to-Ship Gift Sets →
                            </Link>
                        </div>
                    )}

                    <div className="flex flex-col gap-4 pt-4 border-t border-outline-variant/70 text-sm">
                        <div className="flex items-start gap-3">
                            <Mail className="w-4 h-4 text-primary-text mt-1 shrink-0" />
                            <div>
                                <p className="font-semibold text-on-surface">Email</p>
                                {settingsLoading ? (
                                    <div className="h-3.5 w-40 bg-surface-container-low rounded-sm animate-pulse mt-1" />
                                ) : (
                                    <p className="text-xs text-on-surface-variant">
                                        {settings?.supportEmail || "concierge@aurelia.in"}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <Phone className="w-4 h-4 text-primary-text mt-1 shrink-0" />
                            <div>
                                <p className="font-semibold text-on-surface">Phone (Mon–Sat, 10am–7pm IST)</p>
                                {settingsLoading ? (
                                    <div className="h-3.5 w-32 bg-surface-container-low rounded-sm animate-pulse mt-1" />
                                ) : (
                                    <p className="text-xs text-on-surface-variant">
                                        {settings?.supportPhone || "+91 98201 00000"}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <MapPin className="w-4 h-4 text-primary-text mt-1 shrink-0" />
                            <div>
                                <p className="font-semibold text-on-surface">Flagship Atelier</p>
                                {settingsLoading ? (
                                    <div className="h-3.5 w-52 bg-surface-container-low rounded-sm animate-pulse mt-1" />
                                ) : (
                                    <p className="text-xs text-on-surface-variant">
                                        {settings?.storeAddress || "Kala Ghoda, Fort, Mumbai, Maharashtra 400001"}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-xl p-7 sm:p-9">
                    <h2 className="font-headline text-2xl sm:text-3xl font-semibold mb-5">
                        Send a Message
                    </h2>

                    {status.text && (
                        <div
                            className={`mb-5 px-4 py-3 rounded-sm text-xs font-medium ${
                                status.type === "success"
                                    ? "bg-[#E6F4EE] text-[#0F3D33] border border-[#0F3D33]/25"
                                    : "bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]"
                            }`}
                        >
                            {status.text}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="flex flex-col gap-1.5">
                                <span className="font-label text-xs font-medium">Your Name</span>
                                <input
                                    type="text"
                                    required
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    placeholder="Priya Sharma"
                                    className="px-4 py-3 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus:border-champagne-gold"
                                />
                            </label>
                            <label className="flex flex-col gap-1.5">
                                <span className="font-label text-xs font-medium">Email Address</span>
                                <input
                                    type="email"
                                    required
                                    value={form.email}
                                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                                    placeholder="priya@example.com"
                                    className="px-4 py-3 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus:border-champagne-gold"
                                />
                            </label>
                        </div>

                        <label className="flex flex-col gap-1.5">
                            <span className="font-label text-xs font-medium">Subject</span>
                            <input
                                type="text"
                                required
                                value={form.subject}
                                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                                placeholder="Order inquiry / Bespoke gifting"
                                className="px-4 py-3 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus:border-champagne-gold"
                            />
                        </label>

                        <label className="flex flex-col gap-1.5">
                            <span className="font-label text-xs font-medium">Message</span>
                            <textarea
                                rows={4}
                                required
                                value={form.message}
                                onChange={(e) => setForm({ ...form, message: e.target.value })}
                                placeholder="How can our fragrance specialists assist you?"
                                className="px-4 py-3 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus:border-champagne-gold"
                            />
                        </label>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="mt-1 py-3.5 px-6 rounded-sm bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                            <Send className="w-3.5 h-3.5" />
                            <span>{submitting ? "Sending..." : "Send Inquiry"}</span>
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
