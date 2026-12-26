import axios from 'axios';
import { getAuthToken } from './authStorage';

const API_URL = (process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://127.0.0.1:3001').replace(/\/+$/, '');

const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 20000,
});

api.interceptors.request.use(
  async (config) => {
    const token = await getAuthToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export { API_URL };
export default api;

