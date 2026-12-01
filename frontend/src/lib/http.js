import axios from "axios";

export const API_BASE = "/api/v1";

axios.defaults.withCredentials = true;

export const authHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
});
