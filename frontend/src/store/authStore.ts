import { create } from "zustand";
import { persist } from "zustand/middleware";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,

      login: async (email, password) => {
        const form = new FormData();
        form.append("username", email);
        form.append("password", password);

        const res = await axios.post(`${API_BASE}/api/v1/auth/login`, form);
        const { access_token, user } = res.data;

        axios.defaults.headers.common["Authorization"] = `Bearer ${access_token}`;
        set({ token: access_token, user });
      },

      logout: () => {
        delete axios.defaults.headers.common["Authorization"];
        set({ token: null, user: null });
      },
    }),
    { name: "fin-ai-auth" }
  )
);

// Initialize axios auth header on page load
const token = useAuthStore.getState().token;
if (token) {
  axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
}

export const api = axios.create({ baseURL: API_BASE });
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
