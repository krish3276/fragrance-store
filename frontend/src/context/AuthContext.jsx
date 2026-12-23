import { createContext, useContext, useEffect, useState } from "react";
import API from "../api/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(() => localStorage.getItem("token"));
    const [loading, setLoading] = useState(Boolean(localStorage.getItem("token")));

    useEffect(() => {
        let isMounted = true;

        const hydrateProfile = async () => {
            if (!token) {
                setLoading(false);
                return;
            }
            try {
                const res = await API.get("/auth/profile");
                if (isMounted) {
                    setUser(res.data?.data?.user || null);
                }
            } catch {
                if (isMounted) {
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
        localStorage.setItem("token", nextToken);
        setToken(nextToken);
        setUser(loggedInUser);
        return loggedInUser;
    };

    const signup = async (payload) => {
        const res = await API.post("/auth/signup", payload);
        const { token: nextToken, user: createdUser } = res.data.data;
        localStorage.setItem("token", nextToken);
        setToken(nextToken);
        setUser(createdUser);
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
