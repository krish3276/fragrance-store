import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, MailX } from "lucide-react";
import API from "../api/api";

export default function NewsletterUnsubscribePage() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token") || "";
    const [status, setStatus] = useState({ loading: Boolean(token), success: false, message: "" });

    useEffect(() => {
        if (!token) {
            setStatus({
                loading: false,
                success: false,
                message: "No unsubscribe token was provided in the link."
            });
            return;
        }

        API.post("/newsletter/unsubscribe", { token })
            .then((res) => {
                setStatus({
                    loading: false,
                    success: true,
                    message: res.data?.message || "You have been unsubscribed from Aurelia newsletters."
                });
            })
            .catch((err) => {
                setStatus({
                    loading: false,
                    success: false,
                    message: err.response?.data?.message || "Invalid or already used unsubscribe link."
                });
            });
    }, [token]);

    return (
        <div className="min-h-[65vh] flex items-center justify-center px-4 py-16 bg-surface text-on-surface">
            <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center flex flex-col items-center gap-4">
                {status.loading ? (
                    <p className="font-headline text-2xl">Updating preferences...</p>
                ) : status.success ? (
                    <>
                        <CheckCircle2 className="w-9 h-9 text-secondary" />
                        <h1 className="font-headline text-3xl font-semibold">Unsubscribed</h1>
                        <p className="text-sm text-on-surface-variant">{status.message}</p>
                    </>
                ) : (
                    <>
                        <MailX className="w-9 h-9 text-[#991B1B]" />
                        <h1 className="font-headline text-3xl font-semibold">Unable to Unsubscribe</h1>
                        <p className="text-sm text-on-surface-variant">{status.message}</p>
                    </>
                )}
                <Link
                    to="/"
                    className="mt-2 px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal font-label text-xs font-semibold uppercase tracking-[0.14em]"
                >
                    Return Home
                </Link>
            </div>
        </div>
    );
}
