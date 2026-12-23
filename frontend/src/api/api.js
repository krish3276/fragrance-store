import axios from "axios";

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
    timeout: 20000,
    timeoutErrorMessage: "Request timed out. Please check your connection and try again.",
    headers: {
        "Content-Type": "application/json"
    }
});

API.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

API.interceptors.response.use(
    (response) => response,
    (error) => {
        const errorCode = error.response?.data?.errorCode;
        if (
            error.response?.status === 401 &&
            ["TOKEN_INVALIDATED", "INVALID_TOKEN", "UNAUTHORIZED"].includes(errorCode)
        ) {
            const hadToken = Boolean(localStorage.getItem("token"));
            localStorage.removeItem("token");
            if (hadToken && typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("aurelia:auth-expired"));
            }
        }
        if (
            (error.code === "ECONNABORTED" ||
                String(error.message || "").toLowerCase().includes("timeout")) &&
            !error.response?.data?.message
        ) {
            error.message = "Request timed out. Please check your connection and try again.";
        }
        return Promise.reject(error);
    }
);

/**
 * Formats integer paise (e.g. 149900) into INR display text (e.g. "₹1,499").
 */
export const formatPaise = (paise = 0) => {
    const rupees = Math.round(Number(paise || 0)) / 100;
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: rupees % 1 === 0 ? 0 : 2
    }).format(rupees);
};

export default API;
