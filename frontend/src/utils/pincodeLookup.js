/**
 * Fetches Indian city (district) and state for a 6-digit PIN code
 * using the public India Post Postal Pincode API.
 */
export async function lookupIndianPincode(pincode, signal) {
    const cleaned = String(pincode || "").replace(/\D/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
        return null;
    }

    const response = await fetch(`https://api.postalpincode.in/pincode/${cleaned}`, {
        signal
    });

    if (!response.ok) {
        throw new Error("Unable to verify PIN code");
    }

    const payload = await response.json();
    const record = Array.isArray(payload) ? payload[0] : null;
    const postOffice = record?.Status === "Success" ? record?.PostOffice?.[0] : null;

    if (!postOffice) {
        return { found: false, city: "", state: "" };
    }

    return {
        found: true,
        city: postOffice.District || postOffice.Block || postOffice.Name || "",
        state: postOffice.State || ""
    };
}
