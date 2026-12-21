import axios from 'axios';
import { getAuthToken } from "./authStorage";

const API_URL = 'http://192.168.1.38:3001';

const api = axios.create({
  baseURL:`${API_URL}/api`,
  timeout: 20000,
});

api.interceptors.request.use(async (config) => {
  const token = await getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`; 
  }
  return config;
}, (error) => {
  
  return Promise.reject(error);
});

export { API_URL };
export default api;





