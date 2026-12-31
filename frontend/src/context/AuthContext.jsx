import { createContext, useContext, useEffect, useRef, useState } from "react";
import API from "../api/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(() => localStorage.getItem("token"));
    const [loading, setLoading] = useState(Boolean(localStorage.getItem("token")));
    const skipHydrateTokenRef = useRef(null);

    useEffect(() => {
        let isMounted = true;

        const hydrateProfile = async () => {
            if (!token) {
                setLoading(false);
                return;
            }
            if (skipHydrateTokenRef.current === token) {
                skipHydrateTokenRef.current = null;
                setLoading(false);
                return;
            }
            try {
                const res = await API.get("/auth/profile");
                if (isMounted) {
                    setUser(res.data?.data?.user || null);
                }
            } catch (err) {
                const status = err?.response?.status;
                if (isMounted && (status === 401 || status === 403)) {
                    localStorage.removeItem("token");
                    setToken(null);
                    setUser(null);
                }
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        hydrateProfile();
        return () => {
            isMounted = false;
        };
    }, [token]);

    useEffect(() => {
        const handleAuthExpired = () => {
            localStorage.removeItem("token");
            setToken(null);
            setUser(null);
            setLoading(false);
        };

        window.addEventListener("aurelia:auth-expired", handleAuthExpired);
        return () => window.removeEventListener("aurelia:auth-expired", handleAuthExpired);
    }, []);

    const login = async (credentials) => {
        const res = await API.post("/auth/login", credentials);
        const { token: nextToken, user: loggedInUser } = res.data.data;
        skipHydrateTokenRef.current = nextToken;
        localStorage.setItem("token", nextToken);
        setToken(nextToken);
        setUser(loggedInUser);
        setLoading(false);
        return loggedInUser;
    };

    const signup = async (payload) => {
        const res = await API.post("/auth/signup", payload);
        const { token: nextToken, user: createdUser } = res.data.data;
        skipHydrateTokenRef.current = nextToken;
        localStorage.setItem("token", nextToken);
        setToken(nextToken);
        setUser(createdUser);
        setLoading(false);
        return createdUser;
    };

    const logout = async () => {
        try {
            if (localStorage.getItem("token")) {
                await API.post("/auth/logout");
            }
        } catch {
            // Best-effort server revocation; always clear local auth state
        } finally {
            localStorage.removeItem("token");
            setToken(null);
            setUser(null);
        }
    };

    const updateToken = (nextToken) => {
        if (!nextToken) return;
        localStorage.setItem("token", nextToken);
        setToken(nextToken);
    };

    return (
        <AuthContext.Provider value={{ user, token, loading, login, signup, logout, setUser, updateToken }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
    return ctx;
};
