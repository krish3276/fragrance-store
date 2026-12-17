/**
 * Fetches Indian city (district/locality) and state for a 6-digit PIN code.
 * Tries India Post Postal Pincode API first (with a short timeout) and falls
 * back to Zippopotam.us when Postal Pincode is unreachable.
 */
async function fetchWithTimeout(url, signal, timeoutMs = 3500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onParentAbort = () => controller.abort();
    if (signal) {
        if (signal.aborted) {
            clearTimeout(timer);
            throw new DOMException("Aborted", "AbortError");
        }
        signal.addEventListener("abort", onParentAbort, { once: true });
    }
    try {
        return await fetch(url, { signal: controller.signal });
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onParentAbort);
    }
}

export async function lookupIndianPincode(pincode, signal) {
    const cleaned = String(pincode || "").replace(/\D/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
        return null;
    }

    // 1. Primary: India Post API (provides clean District + State)
    try {
        const response = await fetchWithTimeout(
            `https://api.postalpincode.in/pincode/${cleaned}`,
            signal,
            3500
        );
        if (response.ok) {
            const payload = await response.json();
            const record = Array.isArray(payload) ? payload[0] : null;
            if (record?.Status === "Success" && record?.PostOffice?.[0]) {
                const po = record.PostOffice[0];
                return {
                    found: true,
                    city: po.District || po.Block || po.Name || "",
                    state: po.State || ""
                };
            }
            if (record?.Status === "Error") {
                return { found: false, city: "", state: "" };
            }
        }
    } catch (err) {
        if (signal?.aborted) throw err;
        // Fall through to secondary provider
    }

    // 2. Fallback: Zippopotam.us India endpoint
    const fallbackRes = await fetchWithTimeout(
        `https://api.zippopotam.us/in/${cleaned}`,
        signal,
        5000
    );

    if (fallbackRes.status === 404) {
        return { found: false, city: "", state: "" };
    }
    if (!fallbackRes.ok) {
        throw new Error("Unable to verify PIN code");
    }

    const fallbackData = await fallbackRes.json();
    const place = Array.isArray(fallbackData?.places) ? fallbackData.places[0] : null;
    if (!place) {
        return { found: false, city: "", state: "" };
    }

    return {
        found: true,
        city: place["place name"] || "",
        state: place.state || ""
    };
}
