import { authStore } from "./auth-store";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api";

interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
}

interface ApiErrorEnvelope {
  success: false;
  // The global ValidationPipe reports each failed field as its own string.
  message: string | string[];
  error: string;
  statusCode: number;
  /** Present on 429s (login/signup/refresh rate limiting) — seconds to wait. */
  retryAfter?: number;
}

export class ApiError extends Error {
  status: number;
  retryAfter?: number;

  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

interface ApiFetchOptions extends Omit<RequestInit, "headers"> {
  /** Attach the stored access token as a Bearer header. Default true. */
  auth?: boolean;
  headers?: Record<string, string>;
  /** Interno: se pone en el reintento tras renovar la sesión, para no renovar en bucle. */
  skipRefresh?: boolean;
}

interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
}

/**
 * Qué pasó al intentar renovar la sesión tras un 401:
 * - `retry`: ya hay un token nuevo (lo renovó esta llamada u otra), hay que repetir la petición.
 * - `expired`: la API rechazó el token de renovación (venció, se deshabilitó la cuenta…): la sesión terminó.
 * - `unavailable`: no se pudo renovar por otra causa (sin red, API caída, límite de intentos):
 *   la sesión sigue buena y NO se cierra, solo falla esta petición.
 */
type RenewOutcome = "retry" | "expired" | "unavailable";

// Una sola renovación a la vez: al vencer el token, una pantalla suele lanzar
// varias peticiones juntas y todas reciben 401; todas esperan esta misma
// promesa en vez de pedir cada una su par de tokens (el límite de la API para
// /auth/refresh es de 30 por 15 min).
let renewInFlight: Promise<"renewed" | "expired" | "unavailable"> | null = null;

async function requestNewTokens(): Promise<"renewed" | "expired" | "unavailable"> {
  const refreshToken = authStore.getRefreshToken();
  if (!refreshToken) return "expired";

  let response: Response;
  try {
    // El token de renovación va en el header Authorization, no en el body.
    response = await fetch(`${API_BASE_URL}/v1/auth/refresh`, {
      method: "POST",
      headers: { Authorization: `Bearer ${refreshToken}` },
    });
  } catch {
    return "unavailable";
  }

  // Solo un 401 significa «este token de renovación ya no sirve»; un 429 o un
  // 5xx no deben sacar a nadie de su sesión.
  if (response.status === 401) return "expired";

  const body = (await response.json().catch(() => null)) as
    | ApiSuccessEnvelope<RefreshResponse>
    | ApiErrorEnvelope
    | null;
  if (
    !response.ok ||
    !body ||
    body.success === false ||
    !body.data?.accessToken ||
    !body.data?.refreshToken
  ) {
    return "unavailable";
  }

  const saved = authStore.updateTokens({
    accessToken: body.data.accessToken,
    refreshToken: body.data.refreshToken,
  });
  return saved ? "renewed" : "expired";
}

/**
 * Tras un 401 en una petición que llevaba token: renueva la sesión en
 * silencio con el token de renovación (7 días) para que el de acceso (15 min)
 * vencido no saque a la persona del panel a media tarea.
 */
async function renewSessionAfter401(sentToken: string): Promise<RenewOutcome> {
  // Otra petición ya renovó mientras esta esperaba su respuesta: el token
  // guardado es más nuevo que el que mandó, basta con repetir.
  const current = authStore.getAccessToken();
  if (current && current !== sentToken) return "retry";

  if (!renewInFlight) {
    renewInFlight = requestNewTokens().finally(() => {
      renewInFlight = null;
    });
  }
  const outcome = await renewInFlight;
  return outcome === "renewed" ? "retry" : outcome;
}

const RENEW_UNAVAILABLE_MESSAGE =
  "No se pudo renovar la sesión. Revisa tu conexión e intenta de nuevo.";

/**
 * Talks to the real Carmessie API and unwraps its `{ success, data }`
 * envelope (`ResponseInterceptor`) / `{ success: false, message }` error
 * shape (`HttpExceptionFilter`) into a plain value or a thrown `ApiError`.
 */
export async function apiFetch<T>(
  path: string,
  { auth = true, headers, skipRefresh = false, ...init }: ApiFetchOptions = {}
): Promise<T> {
  // A FormData body (image upload) needs the browser to set its own
  // multipart Content-Type with boundary — setting it manually breaks parsing.
  const requestHeaders: Record<string, string> = {
    ...(init.body instanceof FormData
      ? {}
      : { "Content-Type": "application/json" }),
    ...headers,
  };

  let sentToken: string | null = null;
  if (auth) {
    sentToken = authStore.getAccessToken();
    if (sentToken) requestHeaders.Authorization = `Bearer ${sentToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: requestHeaders,
    });
  } catch {
    throw new ApiError(
      `No se pudo conectar con la API en ${API_BASE_URL}. ¿Está corriendo?`,
      0
    );
  }

  const body = (await response.json().catch(() => null)) as
    | ApiSuccessEnvelope<T>
    | ApiErrorEnvelope
    | null;

  if (!response.ok || !body || body.success === false) {
    const rawMessage = body?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(", ")
      : (rawMessage ?? `Error ${response.status}`);
    const retryAfter = body && !body.success ? body.retryAfter : undefined;

    // El token de acceso dura 15 min: antes de dar la sesión por terminada se
    // intenta renovarla en silencio y se repite la petición una sola vez. Las
    // llamadas sin sesión (el propio login) nunca renuevan.
    if (response.status === 401 && sentToken && !skipRefresh) {
      const outcome = await renewSessionAfter401(sentToken);
      if (outcome === "retry") {
        return apiFetch<T>(path, { auth, headers, skipRefresh: true, ...init });
      }
      if (outcome === "unavailable") {
        throw new ApiError(RENEW_UNAVAILABLE_MESSAGE, 0);
      }
      // "expired": cae al cierre de sesión de abajo.
    }

    // A 401 means the stored token is gone/expired/invalid — clear it here,
    // once, so every caller's "redirect to /login on 401" doesn't bounce
    // straight back: without this, the login page's own "already
    // authenticated, redirect to /" check (auth-context.tsx only looks at
    // whether a session is stored, not whether its token is still valid)
    // saw the stale session and sent the user right back, forever.
    if (response.status === 401) {
      authStore.clearSession();
    }

    throw new ApiError(message, response.status, retryAfter);
  }

  return body.data;
}

/**
 * Same envelope-unwrapping/401-handling as `apiFetch`, but for an endpoint
 * that returns a raw binary body (the PDF shipping label) instead of the
 * `{ success, data }` JSON envelope — a normal `.json()` parse would fail
 * on a successful response here.
 */
export async function apiFetchBlob(
  path: string,
  { auth = true, skipRefresh = false }: { auth?: boolean; skipRefresh?: boolean } = {}
): Promise<Blob> {
  const requestHeaders: Record<string, string> = {};
  let sentToken: string | null = null;
  if (auth) {
    sentToken = authStore.getAccessToken();
    if (sentToken) requestHeaders.Authorization = `Bearer ${sentToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: requestHeaders,
    });
  } catch {
    throw new ApiError(
      `No se pudo conectar con la API en ${API_BASE_URL}. ¿Está corriendo?`,
      0
    );
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | ApiErrorEnvelope
      | null;
    if (response.status === 401 && sentToken && !skipRefresh) {
      const outcome = await renewSessionAfter401(sentToken);
      if (outcome === "retry") {
        return apiFetchBlob(path, { auth, skipRefresh: true });
      }
      if (outcome === "unavailable") {
        throw new ApiError(RENEW_UNAVAILABLE_MESSAGE, 0);
      }
    }

    const rawMessage = body?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(", ")
      : (rawMessage ?? `Error ${response.status}`);

    if (response.status === 401) {
      authStore.clearSession();
    }

    throw new ApiError(message, response.status, body?.retryAfter);
  }

  return response.blob();
}
