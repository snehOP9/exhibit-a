"use client";
import { useQuery } from "@tanstack/react-query";
import type { components } from "./openapi";
export type Data = Record<string, any>;
export type TrialStart = components["schemas"]["Start"];
export const base = "/api/v1";
export class Failure extends Error {
  constructor(
    public data: Data,
    public wait = 0,
    public status = 0,
  ) {
    super(data.detail || "Connection unavailable. Try again.");
  }
}
export async function api<T = Data>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  key?: string,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(base + path, {
    method,
    signal: signal ?? null,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-Language": document.documentElement.lang,
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (res.status === 204) return {} as T;
  const data = await res
    .json()
    .catch(() => ({ detail: "Request failed. Check your connection." }));
  if (!res.ok)
    throw new Failure(data, Number(res.headers.get("Retry-After")), res.status);
  return data;
}
export function useData<T = Data>(path: string, staleTime = 30000) {
  return useQuery({
    queryKey: [path],
    enabled: !!path,
    queryFn: ({ signal }) => api<T>(path, undefined, "GET", undefined, signal),
    ...(path.startsWith("/public/cases/") ? { gcTime: 0 } : {}),
    staleTime,
    // Only the GET query above retries gateway failures during a cold start.
    retry: (attempt, error) =>
      attempt < 5 &&
      error instanceof Failure &&
      [502, 503, 504].includes(error.status) &&
      !error.data.code &&
      !(error.wait > 45),
    retryDelay: (attempt, error) =>
      Math.max(
        Math.min(3000 * 2 ** attempt, 45000),
        error instanceof Failure && error.wait > 0 ? error.wait * 1000 : 0,
      ),
  });
}
