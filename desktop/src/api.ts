const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8080";

export type Grade = { id: number; name: string };
export type Student = { id: number; name: string; grade_id: number; mobiles: string[] };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Kept in memory only, so staff log in again after closing the app.
let token = "";
export const setToken = (t: string) => { token = t; };
export const getToken = () => token;

export async function api<T>(
  path: string, body?: unknown, method = body === undefined ? "GET" : "POST",
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.error ?? res.statusText);
  }
  const text = await res.text(); // 201 and 204 replies can be empty
  return (text ? JSON.parse(text) : undefined) as T;
}
