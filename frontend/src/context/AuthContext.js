import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api, { getStoredToken, setStoredToken } from "../services/api";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [admin, setAdmin] = useState(null);
  const [defaults, setDefaults] = useState({
    defaultTeaPrice: 10,
    defaultCoffeePrice: 20,
  });
  const [loading, setLoading] = useState(true);

  const verifySession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return;
    }

    try {
      const { data } = await api.get("/auth/me");
      if (data?.success && data.admin) {
        setAdmin(data.admin);
        if (data.defaults) setDefaults(data.defaults);
      } else {
        setStoredToken("");
        setAdmin(null);
      }
    } catch {
      setStoredToken("");
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setAdmin(null);
      setLoading(false);
    };
    window.addEventListener("mcl:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("mcl:unauthorized", handleUnauthorized);
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    setStoredToken(data.token);
    setAdmin(data.admin);
    if (data.defaults) setDefaults(data.defaults);
    return data;
  };

  const registerAdmin = async (name, email, password) => {
    const { data } = await api.post("/auth/register", { name, email, password });
    setStoredToken(data.token);
    setAdmin(data.admin);
    if (data.defaults) setDefaults(data.defaults);
    return data;
  };

  const logout = async () => {
    try {
      if (getStoredToken()) {
        await api.post("/auth/logout");
      }
    } catch {
      // Proceed with local logout even if network call fails
    } finally {
      setStoredToken("");
      setAdmin(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        admin,
        defaults,
        loading,
        isAuthenticated: Boolean(admin),
        login,
        registerAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
