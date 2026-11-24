import axios from "axios";
import { apiConfig } from "@/config/api";
import { toApiError } from "./errors";

/** The backend requires this header on every state-changing request (CSRF defence). */
const CSRF_HEADER = "X-CSRF-Protection";
const SAFE_METHODS = new Set(["get", "head", "options"]);

export const apiClient = axios.create({
  baseURL: apiConfig.baseUrl,
  timeout: apiConfig.timeoutMs,
  headers: { Accept: "application/json" },
  // Arrays become repeated parameters: brand=a&brand=b
  paramsSerializer: { indexes: null },
});

apiClient.interceptors.request.use(
  (config) => {
    // Requests normally set the language explicitly; this is only a fallback.
    if (typeof document !== "undefined" && !config.headers.has("Accept-Language")) {
      config.headers.set("Accept-Language", document.documentElement.lang);
    }
    if (!SAFE_METHODS.has((config.method ?? "get").toLowerCase())) {
      config.headers.set(CSRF_HEADER, "1");
    }
    return config;
  },
  (error: unknown) => Promise.reject(toApiError(error)),
);

apiClient.interceptors.response.use(
  (response) => response,
  // Every failure leaves the client as an `ApiError`, so callers never inspect Axios internals.
  (error: unknown) => Promise.reject(toApiError(error)),
);