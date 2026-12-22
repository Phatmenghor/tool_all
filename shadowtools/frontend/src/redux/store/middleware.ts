/** Redux store setup: middleware. */
import { Middleware, UnknownAction } from "@reduxjs/toolkit";

const isProduction = process.env.NODE_ENV === "production";
const enableLogging =
  process.env.NEXT_PUBLIC_REDUX_LOGGING === "true" || !isProduction;

interface ActionWithPayload extends UnknownAction {
  payload?: unknown;
}

const asAction = (action: unknown): ActionWithPayload =>
  typeof action === "object" && action !== null && "type" in action
    ? (action as ActionWithPayload)
    : { type: "unknown" };

export const loggingMiddleware: Middleware =
  (storeAPI) => (next) => (action) => {
    if (!enableLogging) {
      return next(action);
    }

    const typed = asAction(action);
    const previousState = storeAPI.getState();

    console.group(`📦 Redux Action: ${typed.type}`);
    console.log("🔹 Action:", typed);

    const result = next(action);
    const nextState = storeAPI.getState();

    console.log("📊 State Changed:", {
      previous: previousState,
      next: nextState,
    });
    console.groupEnd();

    return result;
  };

export const authLoggingMiddleware: Middleware =
  () => (next) => (action) => {
    if (!enableLogging) {
      return next(action);
    }

    const typed = asAction(action);
    if (typed.type.startsWith("auth/")) {
      console.log("🔐 [AUTH]", typed.type, typed.payload);
    }

    return next(action);
  };

export const userLoggingMiddleware: Middleware =
  () => (next) => (action) => {
    if (!enableLogging) {
      return next(action);
    }

    const typed = asAction(action);
    if (typed.type.startsWith("users/")) {
      const icons: Record<string, string> = {
        "users/fetchAll": "🔍",
        "users/fetchById": "🔎",
        "users/create": "➕",
        "users/update": "✏️",
        "users/delete": "🗑️",
        "users/toggleStatus": "🔄",
      };

      const icon = icons[typed.type] ?? "👤";
      console.log(`${icon} [USERS]`, typed.type, typed.payload);
    }

    return next(action);
  };

export const errorLoggingMiddleware: Middleware =
  () => (next) => (action) => {
    if (!enableLogging) {
      return next(action);
    }

    const typed = asAction(action);
    if (typed.type.endsWith("/rejected")) {
      console.warn("⚠️ [API REJECTED]", typed.type, typed.payload);
    }

    return next(action);
  };
