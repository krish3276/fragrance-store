import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
    CheckCircle2,
    CreditCard,
    Lock,
    MapPin,
    Plus,
    ShieldCheck,
    Tag,
    Truck
} from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { lookupIndianPincode } from "../utils/pincodeLookup";

const EMPTY_ADDRESS = {
    fullName: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
    label: "Home",
    isDefault: false
};

export default function CheckoutPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { user } = useAuth();
    const { items, subtotal, refreshCart } = useCart();

    const [addresses, setAddresses] = useState([]);
    const [selectedAddressId, setSelectedAddressId] = useState("new");
    const [newAddress, setNewAddress] = useState(EMPTY_ADDRESS);
    const [saveNewAddress, setSaveNewAddress] = useState(true);
    const [pincodeInfo, setPincodeInfo] = useState({ loading: false, text: "", isError: false });

    const [settings, setSettings] = useState({
        defaultShippingCharge: 4900,
        freeShippingThreshold: 99900,
        codEnabled: true
    });

    const [paymentMethod, setPaymentMethod] = useState("COD");
    const [couponCode, setCouponCode] = useState(searchParams.get("coupon") || "");
    const [appliedCoupon, setAppliedCoupon] = useState(null);
    const autoAppliedCouponRef = useRef(null);
    const [availableCoupons, setAvailableCoupons] = useState([]);
    const [couponError, setCouponError] = useState("");
    const [validatingCoupon, setValidatingCoupon] = useState(false);

    const [placingOrder, setPlacingOrder] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const [addressSaveWarning, setAddressSaveWarning] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    useEffect(() => {
        if (!user) return;
        Promise.allSettled([API.get("/users/addresses"), API.get("/settings")]).then(
            ([addrRes, settingsRes]) => {
                if (addrRes.status === "fulfilled") {
                    const list = addrRes.value.data?.data?.addresses || [];
                    setAddresses(list);
                    const def = list.find((a) => a.isDefault) || list[0];
                    if (def) setSelectedAddressId(def._id);
                }
                if (settingsRes.status === "fulfilled" && settingsRes.value.data?.data?.settings) {
                    const s = settingsRes.value.data.data.settings;
                    setSettings(s);
                    if (s.codEnabled === false) {
                        setPaymentMethod("Razorpay");
                    }
                }
            }
        );
    }, [user]);

    useEffect(() => {
        if (!user || items.length === 0) {
            setAvailableCoupons([]);
            return;
        }
        let active = true;
        API.get("/coupons/available")
            .then((res) => {
                if (active) {
                    setAvailableCoupons(res.data?.data?.coupons || []);
                }
            })
            .catch(() => {
                if (active) setAvailableCoupons([]);
            });
        return () => {
            active = false;
        };
    }, [user, items.length, subtotal]);

    useEffect(() => {
        const cleanedPin = newAddress.postalCode.replace(/\D/g, "");
        if (cleanedPin.length !== 6) {
            setPincodeInfo({ loading: false, text: "", isError: false });
            return;
        }

        const controller = new AbortController();
        setPincodeInfo({ loading: true, text: "Fetching city & state...", isError: false });

        lookupIndianPincode(cleanedPin, controller.signal)
            .then((result) => {
                if (!result) return;
                if (result.found) {
                    setNewAddress((prev) => ({
                        ...prev,
                        city: result.city || prev.city,
                        state: result.state || prev.state
                    }));
                    setPincodeInfo({
                        loading: false,
                        text: `Detected: ${result.city}, ${result.state}`,
                        isError: false
                    });
                } else {
                    setPincodeInfo({
                        loading: false,
                        text: "PIN code not found — enter city & state manually.",
                        isError: true
                    });
                }
            })
            .catch((err) => {
                if (err.name === "AbortError") return;
                setPincodeInfo({
                    loading: false,
                    text: "Could not verify PIN — enter city & state manually.",
                    isError: true
                });
            });

        return () => controller.abort();
    }, [newAddress.postalCode]);

    useEffect(() => {
        const preCoupon = String(searchParams.get("coupon") || "").trim().toUpperCase();
        if (!preCoupon || !user || items.length === 0) return;
        if (autoAppliedCouponRef.current === preCoupon) return;
        autoAppliedCouponRef.current = preCoupon;
        API.post("/coupons/validate", { code: preCoupon })
            .then((res) => setAppliedCoupon(res.data?.data || null))
            .catch(() => {});
    }, [searchParams, user, items.length]);

    const threshold = settings.freeShippingThreshold ?? 99900;
    const defaultShipping = settings.defaultShippingCharge ?? 4900;
    const discount = appliedCoupon?.discount || 0;
    const netMerchandise = Math.max(0, subtotal - discount);
    const shippingCharge = items.length === 0 ? 0 : netMerchandise >= threshold ? 0 : defaultShipping;
    const totalAmount = netMerchandise + shippingCharge;

    const applyCouponByCode = async (rawCode) => {
        const normalized = String(rawCode || "").trim().toUpperCase();
        if (!normalized) return;
        setValidatingCoupon(true);
        setCouponError("");
        setCouponCode(normalized);
        try {
            const res = await API.post("/coupons/validate", { code: normalized });
            setAppliedCoupon(res.data?.data || null);
        } catch (err) {
            setAppliedCoupon(null);
            setCouponError(err.response?.data?.message || "Invalid or inapplicable coupon.");
        } finally {
            setValidatingCoupon(false);
        }
    };

    const handleApplyCoupon = async (e) => {
        e.preventDefault();
        await applyCouponByCode(couponCode);
    };

    const resolveShippingAddress = () => {
        if (selectedAddressId !== "new") {
            const chosen = addresses.find((a) => String(a._id) === String(selectedAddressId));
            if (chosen) {
                return {
                    isNewAddress: false,
                    shippingAddress: {
                        fullName: chosen.fullName || user?.name || "",
                        phone: chosen.phone || user?.phone || "",
                        addressLine1: chosen.addressLine1,
                        addressLine2: chosen.addressLine2 || "",
                        city: chosen.city,
                        state: chosen.state,
                        postalCode: chosen.postalCode,
                        country: chosen.country || "India"
                    }
                };
            }
        }

        const nextErrors = {};
        const phoneClean = newAddress.phone.replace(/\D/g, "");
        if (!newAddress.fullName.trim()) {
            nextErrors.fullName = "Please enter the recipient's full name.";
        }
        if (!/^\d{10}$/.test(phoneClean)) {
            nextErrors.phone = "Please enter a valid 10-digit Indian mobile number.";
        }
        if (!newAddress.addressLine1.trim()) {
            nextErrors.addressLine1 = "Please enter the house, flat, or street address.";
        }
        if (!newAddress.city.trim()) {
            nextErrors.city = "Please enter the city.";
        }
        if (!newAddress.state.trim()) {
            nextErrors.state = "Please enter the state.";
        }
        if (!/^\d{6}$/.test(newAddress.postalCode.trim())) {
            nextErrors.postalCode = "Please enter a valid 6-digit Indian PIN code.";
        }

        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            const firstMessage =
                nextErrors.phone ||
                nextErrors.postalCode ||
                "Please fill in all required shipping address fields.";
            throw new Error(firstMessage);
        }
        setFieldErrors({});

        const payload = {
            fullName: newAddress.fullName.trim(),
            phone: phoneClean,
            addressLine1: newAddress.addressLine1.trim(),
            addressLine2: newAddress.addressLine2.trim(),
            city: newAddress.city.trim(),
            state: newAddress.state.trim(),
            postalCode: newAddress.postalCode.trim(),
            country: "India",
            label: newAddress.label || "Home",
            isDefault: Boolean(newAddress.isDefault)
        };

        return { isNewAddress: true, shippingAddress: payload };
    };

    const handlePlaceOrder = async () => {
        setErrorMessage("");
        setAddressSaveWarning("");
        setPlacingOrder(true);

        try {
            const { shippingAddress, isNewAddress } = resolveShippingAddress();

            const checkoutRes = await API.post("/orders/checkout", {
                shippingAddress,
                paymentMethod,
                ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {})
            });

            const order = checkoutRes.data?.data?.order;
            if (!order) {
                throw new Error("Order creation failed.");
            }

            if (isNewAddress && saveNewAddress) {
                try {
                    await API.post("/users/addresses", shippingAddress);
                } catch {
                    setAddressSaveWarning(
                        "Your order is proceeding, but we could not save this address to your profile."
                    );
                }
            }

            // COD or Zero-Total orders confirm immediately
            if (paymentMethod === "COD" || order.totalAmount === 0) {
                await refreshCart();
                navigate(`/orders?placed=${encodeURIComponent(order.orderNumber)}`);
                return;
            }

            // Razorpay flow: create gateway order -> open Razorpay modal -> verify
            const gwRes = await API.post("/payments/razorpay/create-order", {
                orderNumber: order.orderNumber
            });
            const { razorpayOrderId, amount, currency, keyId } = gwRes.data.data;

            if (!window.Razorpay) {
                throw new Error("Razorpay Checkout SDK failed to load. Please refresh and try again.");
            }

            const rzp = new window.Razorpay({
                key: keyId,
                amount,
                currency: currency || "INR",
                name: "AURELIA — Maison de Parfum",
                description: `Order ${order.orderNumber}`,
                order_id: razorpayOrderId,
                prefill: {
                    name: shippingAddress.fullName,
                    email: user?.email || "",
                    contact: shippingAddress.phone
                },
                theme: { color: "#B8964F" },
                handler: async (response) => {
                    setErrorMessage("");
                    try {
                        await API.post("/payments/razorpay/verify", {
                            orderNumber: order.orderNumber,
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature
                        });
                        await refreshCart();
                        navigate(`/orders?placed=${encodeURIComponent(order.orderNumber)}`);
                    } catch (verifyErr) {
                        setErrorMessage(
                            verifyErr.response?.data?.message ||
                                "Payment verification failed. Check My Orders for status."
                        );
                        setPlacingOrder(false);
                    }
                },
                modal: {
                    ondismiss: () => {
                        setPlacingOrder(false);
                        setErrorMessage(
                            `Payment window closed. Order ${order.orderNumber} is saved in My Orders if you wish to retry.`
                        );
                    }
                }
            });

            rzp.on?.("payment.failed", (failedEvent) => {
                const reason =
                    failedEvent?.error?.description ||
                    failedEvent?.error?.reason ||
                    "Payment failed. Please try another payment method.";
                setPlacingOrder(false);
                setErrorMessage(
                    `${reason} Order ${order.orderNumber} is still saved in My Orders — you can retry in this window or from My Orders.`
                );
            });

            rzp.open();
        } catch (err) {
            setErrorMessage(err.response?.data?.message || err.message || "Checkout failed. Please try again.");
            setPlacingOrder(false);
        }
    };

    if (!user) {
        return (
            <div className="max-w-lg mx-auto px-4 py-20 text-center flex flex-col items-center gap-3">
                <Lock className="w-8 h-8 text-primary-text" />
                <h1 className="font-headline text-3xl font-semibold">Sign in to Checkout</h1>
                <Link
                    to="/login"
                    className="mt-2 px-7 py-3 rounded-sm bg-primary text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em]"
                >
                    Sign In
                </Link>
            </div>
        );
    }

    if (items.length === 0) {
        return (
            <div className="max-w-lg mx-auto px-4 py-20 text-center flex flex-col items-center gap-3">
                <h1 className="font-headline text-3xl font-semibold">Your bag is empty</h1>
                <Link
                    to="/shop"
                    className="mt-2 px-7 py-3 rounded-sm bg-charcoal text-on-charcoal font-label text-xs font-semibold uppercase tracking-[0.14em]"
                >
                    Shop Fragrances
                </Link>
            </div>
        );
    }

    return (
        <div className="bg-surface text-on-surface py-10 lg:py-14">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="mb-8">
                    <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        Secure India Checkout
                    </span>
                    <h1 className="font-display text-4xl sm:text-5xl font-semibold mt-1">Checkout</h1>
                </div>

                {errorMessage && (
                    <div
                        role="alert"
                        className="mb-6 px-4 py-3 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs sm:text-sm font-medium"
                    >
                        {errorMessage}
                    </div>
                )}

                {addressSaveWarning && (
                    <div
                        role="status"
                        className="mb-6 px-4 py-3 rounded-sm bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium"
                    >
                        {addressSaveWarning}
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    {/* Left: Address & Payment Method */}
                    <div className="lg:col-span-7 flex flex-col gap-8">
                        {/* Step 1: Delivery Address */}
                        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 sm:p-7 flex flex-col gap-5">
                            <div className="flex items-center justify-between">
                                <h2 className="font-headline text-2xl font-semibold flex items-center gap-2">
                                    <MapPin className="w-5 h-5 text-primary-text" />
                                    <span>1. Delivery Address (India)</span>
                                </h2>
                                {addresses.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedAddressId("new")}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline cursor-pointer"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> New Address
                                    </button>
                                )}
                            </div>

                            {addresses.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {addresses.map((addr) => {
                                        const active = String(selectedAddressId) === String(addr._id);
                                        return (
                                            <button
                                                key={addr._id}
                                                type="button"
                                                onClick={() => setSelectedAddressId(addr._id)}
                                                className={`p-4 rounded-lg border text-left transition-all cursor-pointer ${
                                                    active
                                                        ? "border-champagne-gold bg-surface-container-low/70"
                                                        : "border-outline-variant hover:border-champagne-gold/60"
                                                }`}
                                            >
                                                <div className="flex items-center justify-between mb-1">
                                                    <span className="font-label text-[10px] font-semibold uppercase tracking-wider text-primary-text">
                                                        {addr.label || "Address"}
                                                    </span>
                                                    {active && <CheckCircle2 className="w-4 h-4 text-primary-text" />}
                                                </div>
                                                <p className="text-xs font-semibold text-on-surface">
                                                    {addr.fullName || user.name}
                                                </p>
                                                <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                                                    {addr.addressLine1}
                                                    {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}, {addr.city},{" "}
                                                    {addr.state} - {addr.postalCode}
                                                </p>
                                                <p className="text-[11px] text-on-surface-variant mt-1">
                                                    Phone: {addr.phone || user.phone || "—"}
                                                </p>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {(selectedAddressId === "new" || addresses.length === 0) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 items-start gap-4 pt-2 border-t border-outline-variant/60">
                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-fullName"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            Full Name <span className="text-[#991B1B]">*</span>
                                        </label>
                                        <input
                                            id="checkout-fullName"
                                            type="text"
                                            required
                                            aria-required="true"
                                            aria-invalid={Boolean(fieldErrors.fullName)}
                                            aria-describedby={fieldErrors.fullName ? "checkout-fullName-error" : undefined}
                                            placeholder="Full Name *"
                                            value={newAddress.fullName}
                                            onChange={(e) => {
                                                setNewAddress({ ...newAddress, fullName: e.target.value });
                                                if (fieldErrors.fullName) setFieldErrors({ ...fieldErrors, fullName: "" });
                                            }}
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne-gold focus:border-champagne-gold"
                                        />
                                        {fieldErrors.fullName && (
                                            <span id="checkout-fullName-error" role="alert" className="text-[11px] text-[#991B1B]">
                                                {fieldErrors.fullName}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-phone"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            10-Digit Mobile Number <span className="text-[#991B1B]">*</span>
                                        </label>
                                        <input
                                            id="checkout-phone"
                                            type="tel"
                                            required
                                            aria-required="true"
                                            aria-invalid={Boolean(fieldErrors.phone)}
                                            aria-describedby={fieldErrors.phone ? "checkout-phone-error" : undefined}
                                            placeholder="10-Digit Mobile Number *"
                                            value={newAddress.phone}
                                            onChange={(e) => {
                                                setNewAddress({ ...newAddress, phone: e.target.value });
                                                if (fieldErrors.phone) setFieldErrors({ ...fieldErrors, phone: "" });
                                            }}
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne-gold focus:border-champagne-gold"
                                        />
                                        {fieldErrors.phone && (
                                            <span id="checkout-phone-error" role="alert" className="text-[11px] text-[#991B1B]">
                                                {fieldErrors.phone}
                                            </span>
                                        )}
                                    </div>

                                    <div className="sm:col-span-2 flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-addressLine1"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            House / Flat / Street Address <span className="text-[#991B1B]">*</span>
                                        </label>
                                        <input
                                            id="checkout-addressLine1"
                                            type="text"
                                            required
                                            aria-required="true"
                                            aria-invalid={Boolean(fieldErrors.addressLine1)}
                                            aria-describedby={fieldErrors.addressLine1 ? "checkout-addressLine1-error" : undefined}
                                            placeholder="House / Flat / Street Address *"
                                            value={newAddress.addressLine1}
                                            onChange={(e) => {
                                                setNewAddress({ ...newAddress, addressLine1: e.target.value });
                                                if (fieldErrors.addressLine1) setFieldErrors({ ...fieldErrors, addressLine1: "" });
                                            }}
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne-gold focus:border-champagne-gold"
                                        />
                                        {fieldErrors.addressLine1 && (
                                            <span id="checkout-addressLine1-error" role="alert" className="text-[11px] text-[#991B1B]">
                                                {fieldErrors.addressLine1}
                                            </span>
                                        )}
                                    </div>

                                    <div className="sm:col-span-2 flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-addressLine2"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            Landmark / Apartment <span className="text-on-surface-variant">(Optional)</span>
                                        </label>
                                        <input
                                            id="checkout-addressLine2"
                                            type="text"
                                            placeholder="Landmark / Apartment (Optional)"
                                            value={newAddress.addressLine2}
                                            onChange={(e) => setNewAddress({ ...newAddress, addressLine2: e.target.value })}
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne-gold focus:border-champagne-gold"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-city"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            City <span className="text-[#991B1B]">*</span>
                                        </label>
                                        <input
                                            id="checkout-city"
                                            type="text"
                                            required
                                            aria-required="true"
                                            aria-invalid={Boolean(fieldErrors.city)}
                                            aria-describedby={fieldErrors.city ? "checkout-city-error" : undefined}
                                            placeholder="City *"
                                            value={newAddress.city}
                                            onChange={(e) => {
                                                setNewAddress({ ...newAddress, city: e.target.value });
                                                if (fieldErrors.city) setFieldErrors({ ...fieldErrors, city: "" });
                                            }}
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne-gold focus:border-champagne-gold"
                                        />
                                        {fieldErrors.city && (
                                            <span id="checkout-city-error" role="alert" className="text-[11px] text-[#991B1B]">
                                                {fieldErrors.city}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-state"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            State <span className="text-[#991B1B]">*</span>
                                        </label>
                                        <input
                                            id="checkout-state"
                                            type="text"
                                            required
                                            aria-required="true"
                                            aria-invalid={Boolean(fieldErrors.state)}
                                            aria-describedby={fieldErrors.state ? "checkout-state-error" : undefined}
                                            placeholder="State (e.g. Maharashtra) *"
                                            value={newAddress.state}
                                            onChange={(e) => {
                                                setNewAddress({ ...newAddress, state: e.target.value });
                                                if (fieldErrors.state) setFieldErrors({ ...fieldErrors, state: "" });
                                            }}
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne-gold focus:border-champagne-gold"
                                        />
                                        {fieldErrors.state && (
                                            <span id="checkout-state-error" role="alert" className="text-[11px] text-[#991B1B]">
                                                {fieldErrors.state}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-postalCode"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            6-Digit PIN Code <span className="text-[#991B1B]">*</span>
                                        </label>
                                        <input
                                            id="checkout-postalCode"
                                            type="text"
                                            maxLength={6}
                                            required
                                            aria-required="true"
                                            aria-invalid={Boolean(fieldErrors.postalCode || pincodeInfo.isError)}
                                            aria-describedby={
                                                fieldErrors.postalCode
                                                    ? "checkout-postalCode-error"
                                                    : pincodeInfo.text
                                                      ? "checkout-postalCode-info"
                                                      : undefined
                                            }
                                            placeholder="6-Digit PIN Code *"
                                            value={newAddress.postalCode}
                                            onChange={(e) => {
                                                setNewAddress({
                                                    ...newAddress,
                                                    postalCode: e.target.value.replace(/\D/g, "")
                                                });
                                                if (fieldErrors.postalCode) setFieldErrors({ ...fieldErrors, postalCode: "" });
                                            }}
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne-gold focus:border-champagne-gold"
                                        />
                                        {fieldErrors.postalCode && (
                                            <span id="checkout-postalCode-error" role="alert" className="text-[11px] text-[#991B1B]">
                                                {fieldErrors.postalCode}
                                            </span>
                                        )}
                                        {pincodeInfo.text && (
                                            <span
                                                id="checkout-postalCode-info"
                                                className={`text-[11px] ${
                                                    pincodeInfo.isError
                                                        ? "text-[#991B1B]"
                                                        : "text-emerald-700"
                                                }`}
                                            >
                                                {pincodeInfo.text}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="checkout-country"
                                            className="font-label text-[11px] font-medium text-on-surface"
                                        >
                                            Country
                                        </label>
                                        <input
                                            id="checkout-country"
                                            type="text"
                                            disabled
                                            value="India"
                                            className="px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface-container-low text-sm text-on-surface-variant"
                                        />
                                    </div>
                                    <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={saveNewAddress}
                                            onChange={(e) => setSaveNewAddress(e.target.checked)}
                                            className="rounded border-outline-variant text-primary focus:ring-champagne-gold"
                                        />
                                        <span>Save this address to my account</span>
                                    </label>
                                </div>
                            )}
                        </section>

                        {/* Step 2: Payment Method */}
                        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 sm:p-7 flex flex-col gap-4">
                            <h2 className="font-headline text-2xl font-semibold flex items-center gap-2">
                                <CreditCard className="w-5 h-5 text-primary-text" />
                                <span>2. Payment Method</span>
                            </h2>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <button
                                    type="button"
                                    disabled={settings.codEnabled === false}
                                    onClick={() => setPaymentMethod("COD")}
                                    className={`p-4 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-45 ${
                                        paymentMethod === "COD"
                                            ? "border-champagne-gold bg-surface-container-low/70"
                                            : "border-outline-variant hover:border-champagne-gold/60"
                                    }`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold text-sm">Cash on Delivery (COD)</span>
                                        <Truck className="w-4 h-4 text-primary-text" />
                                    </div>
                                    <p className="text-xs text-on-surface-variant mt-1">
                                        {settings.codEnabled === false
                                            ? "Currently unavailable"
                                            : "Pay in cash or UPI upon delivery"}
                                    </p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPaymentMethod("Razorpay")}
                                    className={`p-4 rounded-lg border text-left transition-all cursor-pointer ${
                                        paymentMethod === "Razorpay"
                                            ? "border-champagne-gold bg-surface-container-low/70"
                                            : "border-outline-variant hover:border-champagne-gold/60"
                                    }`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold text-sm">Razorpay Online</span>
                                        <ShieldCheck className="w-4 h-4 text-primary-text" />
                                    </div>
                                    <p className="text-xs text-on-surface-variant mt-1">
                                        UPI, Credit/Debit Cards, NetBanking
                                    </p>
                                </button>
                            </div>
                        </section>
                    </div>

                    {/* Right: Order Summary */}
                    <aside className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 sm:p-7 flex flex-col gap-5 sticky top-28">
                        <h2 className="font-headline text-2xl font-semibold">Order Summary</h2>

                        <div className="flex flex-col gap-3 max-h-60 overflow-y-auto pr-1">
                            {items.map((item) => (
                                <div
                                    key={`${item.productId}:${item.variantId}`}
                                    className="flex items-center justify-between gap-3 text-xs pb-3 border-b border-outline-variant/50"
                                >
                                    <div>
                                        <p className="font-semibold text-on-surface">{item.name}</p>
                                        <p className="text-on-surface-variant">
                                            {item.size} × {item.quantity}
                                        </p>
                                    </div>
                                    <span className="font-semibold tabular-nums">{formatPaise(item.lineTotal)}</span>
                                </div>
                            ))}
                        </div>

                        {/* Eligible Coupons */}
                        {availableCoupons.length > 0 && (
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-on-surface">
                                        {availableCoupons.length > 1
                                            ? `Choose an Eligible Offer (${availableCoupons.length})`
                                            : "Eligible Offer Available"}
                                    </span>
                                    <span className="text-[10px] text-primary font-medium">
                                        Tap to apply
                                    </span>
                                </div>

                                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                    {availableCoupons.map((coupon, index) => {
                                        const isSelected = appliedCoupon?.code === coupon.code;
                                        const offerLabel =
                                            coupon.discountType === "percentage"
                                                ? `${coupon.discountValue}% OFF${
                                                      coupon.maxDiscount
                                                          ? ` (up to ${formatPaise(coupon.maxDiscount)})`
                                                          : ""
                                                  }`
                                                : `${formatPaise(coupon.discountValue)} OFF`;

                                        return (
                                            <button
                                                key={coupon._id || coupon.code}
                                                type="button"
                                                disabled={validatingCoupon}
                                                onClick={() => {
                                                    if (isSelected) {
                                                        setAppliedCoupon(null);
                                                        setCouponCode("");
                                                        setCouponError("");
                                                    } else {
                                                        applyCouponByCode(coupon.code);
                                                    }
                                                }}
                                                className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                                    isSelected
                                                        ? "border-champagne-gold bg-[#E6F4EE]/55"
                                                        : "border-outline-variant bg-surface hover:border-champagne-gold/70"
                                                }`}
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono text-xs font-bold tracking-wider text-on-surface">
                                                            {coupon.code}
                                                        </span>
                                                        {index === 0 && availableCoupons.length > 1 && (
                                                            <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[9px] font-semibold uppercase tracking-wider">
                                                                Best Savings
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                                                        {offerLabel} • Save{" "}
                                                        <strong className="text-secondary">
                                                            {formatPaise(coupon.discount)}
                                                        </strong>
                                                    </p>
                                                </div>

                                                <span
                                                    className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-sm ${
                                                        isSelected
                                                            ? "bg-[#0F3D33] text-white"
                                                            : "bg-charcoal text-on-charcoal"
                                                    }`}
                                                >
                                                    {isSelected ? "Applied" : "Apply"}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Coupon */}
                        <form onSubmit={handleApplyCoupon} className="flex gap-2">
                            <div className="relative flex-1">
                                <Tag className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={couponCode}
                                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                                    placeholder="Coupon code"
                                    className="w-full pl-8 pr-3 py-2.5 rounded-sm border border-outline-variant bg-surface text-xs uppercase focus:outline-none focus:border-champagne-gold"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={validatingCoupon}
                                className="px-4 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                {validatingCoupon ? "..." : "Apply"}
                            </button>
                        </form>
                        {couponError && <p className="text-xs text-[#991B1B]">{couponError}</p>}
                        {appliedCoupon && (
                            <div className="px-3 py-2 rounded-sm bg-[#E6F4EE] text-[#0F3D33] text-xs flex items-center justify-between">
                                <span>
                                    Coupon <strong>{appliedCoupon.code}</strong> applied
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAppliedCoupon(null);
                                        setCouponCode("");
                                    }}
                                    className="underline cursor-pointer"
                                >
                                    Remove
                                </button>
                            </div>
                        )}

                        <div className="flex flex-col gap-2 text-sm border-t border-outline-variant/60 pt-4 tabular-nums">
                            <div className="flex justify-between text-on-surface-variant">
                                <span>Subtotal</span>
                                <span>{formatPaise(subtotal)}</span>
                            </div>
                            {discount > 0 && (
                                <div className="flex justify-between text-secondary font-medium">
                                    <span>Discount</span>
                                    <span>-{formatPaise(discount)}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-on-surface-variant">
                                <span>Shipping (India)</span>
                                <span>{shippingCharge === 0 ? "Free" : formatPaise(shippingCharge)}</span>
                            </div>
                            <div className="flex justify-between font-semibold text-base text-on-surface pt-3 border-t border-outline-variant/60">
                                <span>Total Payable</span>
                                <span className="font-headline text-2xl">{formatPaise(totalAmount)}</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            disabled={placingOrder}
                            onClick={handlePlaceOrder}
                            className="w-full py-3.5 px-6 rounded-sm bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer transition-colors"
                        >
                            {placingOrder
                                ? "Processing Order..."
                                : paymentMethod === "COD"
                                  ? `Place COD Order • ${formatPaise(totalAmount)}`
                                  : `Pay ${formatPaise(totalAmount)} with Razorpay`}
                        </button>
                    </aside>
                </div>
            </div>
        </div>
    );
}
