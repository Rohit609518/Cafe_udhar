import axios from "axios";

const TOKEN_KEY = "mcl_auth_token";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 20000,
  headers: {
    "Content-Type": "application/json",
  },
});

export const getStoredToken = () => {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

export const setStoredToken = (token) => {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
};

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || "";
    const isAuthAttempt = url.includes("/auth/login") || url.includes("/auth/register");

    if (status === 401 && !isAuthAttempt) {
      setStoredToken("");
      window.dispatchEvent(new CustomEvent("mcl:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (error, fallback = "Something went wrong. Please try again.") => {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.response?.status === 404) {
    return "API endpoint not found (404). Verify the backend is deployed and frontend/vercel.json (or VITE_API_URL) points to its live URL.";
  }
  if (error?.code === "ECONNABORTED") return "Request timed out. Please check your connection.";
  if (error?.message === "Network Error") {
    return "Cannot reach the server. Make sure the backend API is running.";
  }
  return fallback;
};

export default api;
