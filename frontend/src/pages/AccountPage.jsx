import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    CheckCircle2,
    Edit3,
    Eye,
    EyeOff,
    KeyRound,
    LogOut,
    MapPin,
    Package,
    Plus,
    ShieldCheck,
    Star,
    Trash2,
    User
} from "lucide-react";
import API from "../api/api";
import { useAuth } from "../context/AuthContext";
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

const TABS = [
    { id: "profile", label: "Profile Details", icon: User },
    { id: "addresses", label: "Saved Addresses", icon: MapPin },
    { id: "security", label: "Password & Security", icon: KeyRound }
];

export default function AccountPage() {
    const navigate = useNavigate();
    const { user, loading: authLoading, setUser, updateToken, logout } = useAuth();

    const [activeTab, setActiveTab] = useState("profile");

    // Profile state
    const [profileForm, setProfileForm] = useState({ name: "", phone: "" });
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileStatus, setProfileStatus] = useState({ type: "", text: "" });

    // Addresses state
    const [addresses, setAddresses] = useState([]);
    const [loadingAddresses, setLoadingAddresses] = useState(false);
    const [addressFormOpen, setAddressFormOpen] = useState(false);
    const [editingAddressId, setEditingAddressId] = useState(null);
    const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS);
    const [savingAddress, setSavingAddress] = useState(false);
    const [addressActionId, setAddressActionId] = useState("");
    const [addressStatus, setAddressStatus] = useState({ type: "", text: "" });
    const [pincodeInfo, setPincodeInfo] = useState({ loading: false, text: "", isError: false });
    const pincodeAbortRef = useRef(null);

    // Password state
    const [passwordForm, setPasswordForm] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });
    const [showPasswords, setShowPasswords] = useState({
        current: false,
        next: false,
        confirm: false
    });
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordStatus, setPasswordStatus] = useState({ type: "", text: "" });

    useEffect(() => {
        if (!user) return;
        setProfileForm({
            name: user.name || "",
            phone: user.phone || ""
        });
    }, [user]);

    useEffect(() => {
        if (!user) return;
        let active = true;
        const fetchAddresses = async () => {
            setLoadingAddresses(true);
            try {
                const res = await API.get("/users/addresses");
                if (active) {
                    setAddresses(res.data?.data?.addresses || []);
                }
            } catch {
                if (active) {
                    setAddressStatus({
                        type: "error",
                        text: "Unable to load saved addresses right now."
                    });
                }
            } finally {
                if (active) setLoadingAddresses(false);
            }
        };
        fetchAddresses();
        return () => {
            active = false;
        };
    }, [user]);

    const handleProfileSubmit = async (e) => {
        e.preventDefault();
        setProfileStatus({ type: "", text: "" });

        const trimmedName = profileForm.name.trim();
        const trimmedPhone = profileForm.phone.trim();

        if (!trimmedName) {
            setProfileStatus({ type: "error", text: "Full name is required." });
            return;
        }

        if (trimmedPhone && !/^\d{10}$/.test(trimmedPhone)) {
            setProfileStatus({
                type: "error",
                text: "Please enter a valid 10-digit Indian mobile number."
            });
            return;
        }

        setSavingProfile(true);
        try {
            const res = await API.patch("/users/profile", {
                name: trimmedName,
                phone: trimmedPhone
            });
            const updatedUser = res.data?.data?.user;
            if (updatedUser) {
                setUser(updatedUser);
            }
            setProfileStatus({
                type: "success",
                text: "Your profile details have been updated."
            });
        } catch (error) {
            setProfileStatus({
                type: "error",
                text: error.response?.data?.message || "Failed to update profile."
            });
        } finally {
            setSavingProfile(false);
        }
    };

    const openNewAddressForm = () => {
        if (pincodeAbortRef.current) pincodeAbortRef.current.abort();
        setPincodeInfo({ loading: false, text: "", isError: false });
        setEditingAddressId(null);
        setAddressForm({
            ...EMPTY_ADDRESS,
            fullName: user?.name || "",
            phone: user?.phone || "",
            isDefault: addresses.length === 0
        });
        setAddressStatus({ type: "", text: "" });
        setAddressFormOpen(true);
    };

    const openEditAddressForm = (addr) => {
        if (pincodeAbortRef.current) pincodeAbortRef.current.abort();
        setPincodeInfo({ loading: false, text: "", isError: false });
        setEditingAddressId(addr._id);
        setAddressForm({
            fullName: addr.fullName || user?.name || "",
            phone: addr.phone || user?.phone || "",
            addressLine1: addr.addressLine1 || "",
            addressLine2: addr.addressLine2 || "",
            city: addr.city || "",
            state: addr.state || "",
            postalCode: addr.postalCode || "",
            country: addr.country || "India",
            label: addr.label || "Home",
            isDefault: Boolean(addr.isDefault)
        });
        setAddressStatus({ type: "", text: "" });
        setAddressFormOpen(true);
    };

    const handleAccountPincodeChange = (rawValue) => {
        const cleaned = rawValue.replace(/\D/g, "").slice(0, 6);
        setAddressForm((p) => ({ ...p, postalCode: cleaned }));

        if (pincodeAbortRef.current) {
            pincodeAbortRef.current.abort();
        }

        if (cleaned.length !== 6) {
            setPincodeInfo({ loading: false, text: "", isError: false });
            return;
        }

        const controller = new AbortController();
        pincodeAbortRef.current = controller;
        setPincodeInfo({ loading: true, text: "Fetching city & state...", isError: false });

        lookupIndianPincode(cleaned, controller.signal)
            .then((result) => {
                if (!result) return;
                if (result.found) {
                    setAddressForm((p) => ({
                        ...p,
                        city: result.city || p.city,
                        state: result.state || p.state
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
    };

    const handleAddressSubmit = async (e) => {
        e.preventDefault();
        setAddressStatus({ type: "", text: "" });

        if (
            !addressForm.addressLine1.trim() ||
            !addressForm.city.trim() ||
            !addressForm.state.trim() ||
            !addressForm.postalCode.trim()
        ) {
            setAddressStatus({
                type: "error",
                text: "Address line 1, city, state, and 6-digit PIN code are required."
            });
            return;
        }

        if (addressForm.phone.trim() && !/^\d{10}$/.test(addressForm.phone.trim())) {
            setAddressStatus({
                type: "error",
                text: "Phone number must be 10 digits."
            });
            return;
        }

        if (!/^\d{6}$/.test(addressForm.postalCode.trim())) {
            setAddressStatus({
                type: "error",
                text: "PIN code must be 6 digits."
            });
            return;
        }

        setSavingAddress(true);
        try {
            const payload = {
                fullName: addressForm.fullName.trim() || user?.name || "",
                phone: addressForm.phone.trim() || user?.phone || "",
                addressLine1: addressForm.addressLine1.trim(),
                addressLine2: addressForm.addressLine2.trim(),
                city: addressForm.city.trim(),
                state: addressForm.state.trim(),
                postalCode: addressForm.postalCode.trim(),
                country: "India",
                label: addressForm.label || "Home",
                isDefault: Boolean(addressForm.isDefault)
            };

            const res = editingAddressId
                ? await API.put(`/users/addresses/${editingAddressId}`, payload)
                : await API.post("/users/addresses", payload);

            setAddresses(res.data?.data?.addresses || []);
            setAddressFormOpen(false);
            setEditingAddressId(null);
            setAddressForm(EMPTY_ADDRESS);
            setAddressStatus({
                type: "success",
                text: editingAddressId
                    ? "Address updated successfully."
                    : "New address added to your address book."
            });
        } catch (error) {
            setAddressStatus({
                type: "error",
                text: error.response?.data?.message || "Unable to save address."
            });
        } finally {
            setSavingAddress(false);
        }
    };

    const handleSetDefaultAddress = async (addressId) => {
        setAddressStatus({ type: "", text: "" });
        setAddressActionId(addressId);
        try {
            const res = await API.put(`/users/addresses/${addressId}`, { isDefault: true });
            setAddresses(res.data?.data?.addresses || []);
            setAddressStatus({
                type: "success",
                text: "Default delivery address updated."
            });
        } catch (error) {
            setAddressStatus({
                type: "error",
                text: error.response?.data?.message || "Failed to update default address."
            });
        } finally {
            setAddressActionId("");
        }
    };

    const handleDeleteAddress = async (addressId) => {
        setAddressStatus({ type: "", text: "" });
        setAddressActionId(addressId);
        try {
            const res = await API.delete(`/users/addresses/${addressId}`);
            setAddresses(res.data?.data?.addresses || []);
            setAddressStatus({
                type: "success",
                text: "Address removed."
            });
        } catch (error) {
            setAddressStatus({
                type: "error",
                text: error.response?.data?.message || "Failed to remove address."
            });
        } finally {
            setAddressActionId("");
        }
    };

    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        setPasswordStatus({ type: "", text: "" });

        if (!passwordForm.currentPassword || !passwordForm.newPassword) {
            setPasswordStatus({
                type: "error",
                text: "Please enter your current password and a new password."
            });
            return;
        }

        if (passwordForm.newPassword.length < 6) {
            setPasswordStatus({
                type: "error",
                text: "New password must be at least 6 characters."
            });
            return;
        }

        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            setPasswordStatus({
                type: "error",
                text: "New password and confirmation do not match."
            });
            return;
        }

        setSavingPassword(true);
        try {
            const res = await API.put("/auth/change-password", {
                currentPassword: passwordForm.currentPassword,
                newPassword: passwordForm.newPassword
            });
            const newToken = res.data?.data?.token;
            if (newToken) {
                updateToken(newToken);
            }
            setPasswordForm({
                currentPassword: "",
                newPassword: "",
                confirmPassword: ""
            });
            setPasswordStatus({
                type: "success",
                text: "Password updated successfully. Your active session has been refreshed."
            });
        } catch (error) {
            setPasswordStatus({
                type: "error",
                text: error.response?.data?.message || "Failed to update password."
            });
        } finally {
            setSavingPassword(false);
        }
    };

    if (authLoading) {
        return (
            <div className="min-h-[60vh] bg-surface flex items-center justify-center px-6">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!user) {
        return (
            <div className="min-h-[65vh] bg-surface flex items-center justify-center px-6 py-16">
                <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-8 text-center">
                    <User className="w-9 h-9 text-primary mx-auto mb-3" />
                    <h1 className="font-headline text-3xl text-on-surface mb-2">My Account</h1>
                    <p className="text-sm text-on-surface-variant mb-6">
                        Sign in to manage your profile, saved Indian delivery addresses, and password.
                    </p>
                    <Link
                        to="/login"
                        className="inline-flex items-center justify-center px-7 py-3.5 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 transition-colors"
                    >
                        Sign In
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-surface min-h-screen py-10 sm:py-14">
            <div className="max-w-6xl mx-auto px-5 sm:px-8">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-outline-variant/60">
                    <div>
                        <p className="text-[11px] uppercase tracking-[0.22em] text-primary font-semibold mb-1">
                            Maison Aurelia Member
                        </p>
                        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface">
                            Welcome, {user.name}
                        </h1>
                        <p className="text-sm text-on-surface-variant mt-1">{user.email}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Link
                            to="/orders"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-[0.1em] text-on-surface hover:border-primary transition-colors"
                        >
                            <Package className="w-4 h-4 text-primary" />
                            <span>My Orders</span>
                        </Link>
                        <button
                            type="button"
                            onClick={async () => {
                                await logout();
                                navigate("/");
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-[0.1em] text-on-surface-variant hover:text-[#991B1B] hover:border-[#FCA5A5] transition-colors cursor-pointer"
                        >
                            <LogOut className="w-4 h-4" />
                            <span>Sign Out</span>
                        </button>
                    </div>
                </div>

                {/* Main Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8">
                    {/* Sidebar Navigation */}
                    <aside className="lg:col-span-4 space-y-2">
                        <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-2">
                            {TABS.map((tab) => {
                                const Icon = tab.icon;
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left text-xs font-semibold uppercase tracking-[0.1em] transition-all cursor-pointer ${
                                            isActive
                                                ? "bg-charcoal text-on-charcoal"
                                                : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                                        }`}
                                    >
                                        <Icon
                                            className={`w-4 h-4 ${
                                                isActive ? "text-gold-on-dark" : "text-primary"
                                            }`}
                                        />
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="bg-surface-container-low border border-outline-variant/50 rounded-2xl p-5 hidden lg:block">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-on-surface mb-2">
                                <ShieldCheck className="w-4 h-4 text-primary" />
                                <span>India Concierge Support</span>
                            </div>
                            <p className="text-xs text-on-surface-variant leading-relaxed">
                                All saved addresses default to India with 6-digit PIN verification
                                for express dispatch across metro and tier-2 cities.
                            </p>
                        </div>
                    </aside>

                    {/* Content Panel */}
                    <div className="lg:col-span-8">
                        {/* TAB 1: PROFILE */}
                        {activeTab === "profile" && (
                            <section className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-6 sm:p-8">
                                <div className="mb-6">
                                    <h2 className="font-headline text-2xl text-on-surface">
                                        Profile Details
                                    </h2>
                                    <p className="text-xs text-on-surface-variant mt-1">
                                        Update your personal name and Indian contact number.
                                    </p>
                                </div>

                                {profileStatus.text && (
                                    <div
                                        role="alert"
                                        className={`mb-5 px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                                            profileStatus.type === "success"
                                                ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                                                : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                                        }`}
                                    >
                                        {profileStatus.type === "success" && (
                                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                                        )}
                                        <span>{profileStatus.text}</span>
                                    </div>
                                )}

                                <form onSubmit={handleProfileSubmit} className="space-y-5">
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-on-surface mb-1.5">
                                            Email Address
                                        </label>
                                        <input
                                            type="email"
                                            value={user.email || ""}
                                            disabled
                                            className="w-full px-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant/60 text-sm text-on-surface-variant cursor-not-allowed"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-on-surface mb-1.5">
                                                Full Name
                                            </label>
                                            <input
                                                type="text"
                                                value={profileForm.name}
                                                onChange={(e) =>
                                                    setProfileForm((prev) => ({
                                                        ...prev,
                                                        name: e.target.value
                                                    }))
                                                }
                                                placeholder="Aarav Sharma"
                                                className="w-full px-4 py-3 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-on-surface mb-1.5">
                                                Mobile Number (India)
                                            </label>
                                            <div className="flex">
                                                <span className="inline-flex items-center px-3.5 rounded-l-xl border border-r-0 border-outline-variant bg-surface-container-low text-xs font-semibold text-on-surface-variant">
                                                    +91
                                                </span>
                                                <input
                                                    type="tel"
                                                    maxLength={10}
                                                    value={profileForm.phone}
                                                    onChange={(e) =>
                                                        setProfileForm((prev) => ({
                                                            ...prev,
                                                            phone: e.target.value.replace(/\D/g, "")
                                                        }))
                                                    }
                                                    placeholder="9876543210"
                                                    className="w-full px-4 py-3 rounded-r-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pt-2">
                                        <button
                                            type="submit"
                                            disabled={savingProfile}
                                            className="px-7 py-3.5 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 disabled:opacity-60 transition-colors cursor-pointer"
                                        >
                                            {savingProfile ? "Saving..." : "Save Profile"}
                                        </button>
                                    </div>
                                </form>
                            </section>
                        )}

                        {/* TAB 2: ADDRESSES */}
                        {activeTab === "addresses" && (
                            <section className="space-y-6">
                                <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-6 sm:p-8">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                                        <div>
                                            <h2 className="font-headline text-2xl text-on-surface">
                                                Saved Addresses
                                            </h2>
                                            <p className="text-xs text-on-surface-variant mt-1">
                                                Manage your default and saved delivery addresses across India.
                                            </p>
                                        </div>
                                        {!addressFormOpen && (
                                            <button
                                                type="button"
                                                onClick={openNewAddressForm}
                                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.12em] hover:bg-charcoal/90 transition-colors cursor-pointer"
                                            >
                                                <Plus className="w-4 h-4" />
                                                <span>Add Address</span>
                                            </button>
                                        )}
                                    </div>

                                    {addressStatus.text && (
                                        <div
                                            role="alert"
                                            className={`mb-5 px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                                                addressStatus.type === "success"
                                                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                                                    : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                                            }`}
                                        >
                                            {addressStatus.type === "success" && (
                                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                            )}
                                            <span>{addressStatus.text}</span>
                                        </div>
                                    )}

                                    {/* Add / Edit Address Form */}
                                    {addressFormOpen && (
                                        <form
                                            onSubmit={handleAddressSubmit}
                                            className="mb-8 p-5 sm:p-6 rounded-2xl bg-surface-container-low border border-outline-variant/70 space-y-4"
                                        >
                                            <div className="flex items-center justify-between">
                                                <h3 className="font-headline text-lg text-on-surface">
                                                    {editingAddressId ? "Edit Address" : "New Indian Delivery Address"}
                                                </h3>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setAddressFormOpen(false);
                                                        setEditingAddressId(null);
                                                    }}
                                                    className="text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                                                >
                                                    Cancel
                                                </button>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-xs font-medium text-on-surface mb-1">
                                                        Recipient Name
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={addressForm.fullName}
                                                        onChange={(e) =>
                                                            setAddressForm((p) => ({
                                                                ...p,
                                                                fullName: e.target.value
                                                            }))
                                                        }
                                                        placeholder="Full Name"
                                                        className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-medium text-on-surface mb-1">
                                                        10-Digit Mobile Number
                                                    </label>
                                                    <input
                                                        type="tel"
                                                        maxLength={10}
                                                        value={addressForm.phone}
                                                        onChange={(e) =>
                                                            setAddressForm((p) => ({
                                                                ...p,
                                                                phone: e.target.value.replace(/\D/g, "")
                                                            }))
                                                        }
                                                        placeholder="9876543210"
                                                        className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-medium text-on-surface mb-1">
                                                    Flat / House No., Building, Street *
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={addressForm.addressLine1}
                                                    onChange={(e) =>
                                                        setAddressForm((p) => ({
                                                            ...p,
                                                            addressLine1: e.target.value
                                                        }))
                                                    }
                                                    placeholder="402, Emerald Heights, Linking Road"
                                                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-xs font-medium text-on-surface mb-1">
                                                    Area / Landmark (Optional)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={addressForm.addressLine2}
                                                    onChange={(e) =>
                                                        setAddressForm((p) => ({
                                                            ...p,
                                                            addressLine2: e.target.value
                                                        }))
                                                    }
                                                    placeholder="Near Bandra West"
                                                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                <div>
                                                    <label className="block text-xs font-medium text-on-surface mb-1">
                                                        City *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={addressForm.city}
                                                        onChange={(e) =>
                                                            setAddressForm((p) => ({
                                                                ...p,
                                                                city: e.target.value
                                                            }))
                                                        }
                                                        placeholder="Mumbai"
                                                        className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-medium text-on-surface mb-1">
                                                        State *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={addressForm.state}
                                                        onChange={(e) =>
                                                            setAddressForm((p) => ({
                                                                ...p,
                                                                state: e.target.value
                                                            }))
                                                        }
                                                        placeholder="Maharashtra"
                                                        className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-medium text-on-surface mb-1">
                                                        PIN Code (6 Digits) *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        maxLength={6}
                                                        value={addressForm.postalCode}
                                                        onChange={(e) => handleAccountPincodeChange(e.target.value)}
                                                        placeholder="400050"
                                                        className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                    />
                                                    {pincodeInfo.text && (
                                                        <p
                                                            className={`mt-1 text-[11px] ${
                                                                pincodeInfo.isError
                                                                    ? "text-[#991B1B]"
                                                                    : "text-emerald-700"
                                                            }`}
                                                        >
                                                            {pincodeInfo.text}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                                                <div>
                                                    <label className="block text-xs font-medium text-on-surface mb-1">
                                                        Address Label
                                                    </label>
                                                    <div className="flex gap-2">
                                                        {["Home", "Office", "Other"].map((lbl) => (
                                                            <button
                                                                key={lbl}
                                                                type="button"
                                                                onClick={() =>
                                                                    setAddressForm((p) => ({
                                                                        ...p,
                                                                        label: lbl
                                                                    }))
                                                                }
                                                                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                                                    addressForm.label === lbl
                                                                        ? "bg-charcoal text-on-charcoal border-charcoal"
                                                                        : "bg-surface text-on-surface-variant border-outline-variant"
                                                                }`}
                                                            >
                                                                {lbl}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                <label className="flex items-center gap-2.5 text-xs font-medium text-on-surface cursor-pointer pt-2 sm:pt-5">
                                                    <input
                                                        type="checkbox"
                                                        checked={addressForm.isDefault}
                                                        onChange={(e) =>
                                                            setAddressForm((p) => ({
                                                                ...p,
                                                                isDefault: e.target.checked
                                                            }))
                                                        }
                                                        className="w-4 h-4 accent-[#171513]"
                                                    />
                                                    <span>Set as default delivery address</span>
                                                </label>
                                            </div>

                                            <div className="pt-2 flex items-center gap-3">
                                                <button
                                                    type="submit"
                                                    disabled={savingAddress}
                                                    className="px-6 py-3 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 disabled:opacity-60 transition-colors cursor-pointer"
                                                >
                                                    {savingAddress
                                                        ? "Saving..."
                                                        : editingAddressId
                                                        ? "Update Address"
                                                        : "Save Address"}
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    {/* Address List */}
                                    {loadingAddresses ? (
                                        <div className="py-10 flex justify-center">
                                            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                        </div>
                                    ) : addresses.length === 0 ? (
                                        <div className="text-center py-10 border border-dashed border-outline-variant rounded-2xl">
                                            <MapPin className="w-8 h-8 text-primary mx-auto mb-2 opacity-80" />
                                            <p className="text-sm font-medium text-on-surface">
                                                No saved addresses yet
                                            </p>
                                            <p className="text-xs text-on-surface-variant mt-1">
                                                Add an Indian delivery address for faster checkout.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {addresses.map((addr) => (
                                                <div
                                                    key={addr._id}
                                                    className={`p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                                                        addr.isDefault
                                                            ? "border-primary bg-surface-container-low/50"
                                                            : "border-outline-variant/70 bg-surface"
                                                    }`}
                                                >
                                                    <div>
                                                        <div className="flex items-center justify-between gap-2 mb-2">
                                                            <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-[10px] font-semibold uppercase tracking-[0.1em] text-on-surface">
                                                                {addr.label || "Home"}
                                                            </span>
                                                            {addr.isDefault && (
                                                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-primary">
                                                                    <Star className="w-3 h-3 fill-current" />
                                                                    Default
                                                                </span>
                                                            )}
                                                        </div>

                                                        <p className="text-sm font-semibold text-on-surface">
                                                            {addr.fullName || user.name}
                                                        </p>
                                                        {addr.phone && (
                                                            <p className="text-xs text-on-surface-variant mt-0.5">
                                                                +91 {addr.phone}
                                                            </p>
                                                        )}
                                                        <p className="text-xs text-on-surface-variant leading-relaxed mt-2">
                                                            {addr.addressLine1}
                                                            {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                                                            <br />
                                                            {addr.city}, {addr.state} — {addr.postalCode}
                                                            <br />
                                                            {addr.country || "India"}
                                                        </p>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-outline-variant/50">
                                                        {!addr.isDefault && (
                                                            <button
                                                                type="button"
                                                                disabled={addressActionId === addr._id}
                                                                onClick={() => handleSetDefaultAddress(addr._id)}
                                                                className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary hover:underline cursor-pointer disabled:opacity-50"
                                                            >
                                                                Set Default
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditAddressForm(addr)}
                                                            className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface hover:text-primary cursor-pointer"
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={addressActionId === addr._id}
                                                            onClick={() => handleDeleteAddress(addr._id)}
                                                            className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#991B1B] hover:underline ml-auto cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            Delete
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </section>
                        )}

                        {/* TAB 3: PASSWORD & SECURITY */}
                        {activeTab === "security" && (
                            <section className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-6 sm:p-8">
                                <div className="mb-6">
                                    <h2 className="font-headline text-2xl text-on-surface">
                                        Change Password
                                    </h2>
                                    <p className="text-xs text-on-surface-variant mt-1">
                                        Updating your password signs out older sessions and refreshes your current token.
                                    </p>
                                </div>

                                {passwordStatus.text && (
                                    <div
                                        role="alert"
                                        className={`mb-5 px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                                            passwordStatus.type === "success"
                                                ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                                                : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                                        }`}
                                    >
                                        {passwordStatus.type === "success" && (
                                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                                        )}
                                        <span>{passwordStatus.text}</span>
                                    </div>
                                )}

                                <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg">
                                    {[
                                        {
                                            key: "currentPassword",
                                            visKey: "current",
                                            label: "Current Password",
                                            placeholder: "Enter current password",
                                            autoComplete: "current-password"
                                        },
                                        {
                                            key: "newPassword",
                                            visKey: "next",
                                            label: "New Password",
                                            placeholder: "Minimum 6 characters",
                                            autoComplete: "new-password"
                                        },
                                        {
                                            key: "confirmPassword",
                                            visKey: "confirm",
                                            label: "Confirm New Password",
                                            placeholder: "Re-enter new password",
                                            autoComplete: "new-password"
                                        }
                                    ].map((field) => (
                                        <div key={field.key}>
                                            <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-on-surface mb-1.5">
                                                {field.label}
                                            </label>
                                            <div className="relative">
                                                <input
                                                    type={showPasswords[field.visKey] ? "text" : "password"}
                                                    autoComplete={field.autoComplete}
                                                    value={passwordForm[field.key]}
                                                    onChange={(e) =>
                                                        setPasswordForm((prev) => ({
                                                            ...prev,
                                                            [field.key]: e.target.value
                                                        }))
                                                    }
                                                    placeholder={field.placeholder}
                                                    className="w-full px-4 py-3 pr-11 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setShowPasswords((prev) => ({
                                                            ...prev,
                                                            [field.visKey]: !prev[field.visKey]
                                                        }))
                                                    }
                                                    aria-label="Toggle password visibility"
                                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
                                                >
                                                    {showPasswords[field.visKey] ? (
                                                        <EyeOff className="w-4 h-4" />
                                                    ) : (
                                                        <Eye className="w-4 h-4" />
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    ))}

                                    <div className="pt-2">
                                        <button
                                            type="submit"
                                            disabled={savingPassword}
                                            className="px-7 py-3.5 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 disabled:opacity-60 transition-colors cursor-pointer"
                                        >
                                            {savingPassword ? "Updating..." : "Update Password"}
                                        </button>
                                    </div>
                                </form>
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
