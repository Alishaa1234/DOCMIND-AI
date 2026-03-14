import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  timeout: 60000,
});

// Request interceptor - attach token
api.interceptors.request.use((config) => {
  const stored = JSON.parse(localStorage.getItem("auth-storage") || "{}");
  const token = stored?.state?.token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor - handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("auth-storage");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export default api;
