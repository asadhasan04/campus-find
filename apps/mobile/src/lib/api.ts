import * as SecureStore from 'expo-secure-store';
import type { ApiErrorResponse, ApiResponse } from '@campus-find/types';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const ACCESS_KEY = 'cf_access_token';
const REFRESH_KEY = 'cf_refresh_token';

export async function saveTokens(accessToken: string, refreshToken: string) {
  await SecureStore.setItemAsync(ACCESS_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_KEY, refreshToken);
}

export async function clearTokens() {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

async function tryRefreshTokens(): Promise<boolean> {
  try {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!refreshToken) return false;

    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;

    const json = (await res.json()) as ApiResponse<{
      accessToken: string;
      refreshToken: string;
    }>;
    if (json.success && json.data.accessToken && json.data.refreshToken) {
      await saveTokens(json.data.accessToken, json.data.refreshToken);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export class MobileApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function mobileApiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  const token = await SecureStore.getItemAsync(ACCESS_KEY);
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (res.status === 401 && retryOnUnauthorized && !path.startsWith('/auth/')) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      return mobileApiRequest<T>(path, options, false);
    }
  }

  const json = (await res.json().catch(() => null)) as
    | ApiResponse<T>
    | ApiErrorResponse
    | null;

  if (!res.ok || !json || !json.success) {
    const errObj = json && 'error' in json ? json.error : null;
    throw new MobileApiError(
      res.status,
      errObj?.code || 'REQUEST_FAILED',
      errObj?.message || `Request failed (${res.status})`
    );
  }

  return json.data;
}

export async function mobileUploadImages(
  path: string,
  assets: Array<{ uri: string; mimeType?: string | null; fileName?: string | null }>,
  extraFields?: Record<string, string>
): Promise<unknown> {
  const formData = new FormData();
  if (extraFields) {
    for (const [key, val] of Object.entries(extraFields)) {
      formData.append(key, val);
    }
  }

  assets.forEach((asset, index) => {
    const type = asset.mimeType || 'image/jpeg';
    const name = asset.fileName || `photo_${index}.jpg`;
    formData.append('images', {
      uri: asset.uri,
      name,
      type,
    } as unknown as Blob);
  });

  return mobileApiRequest(path, {
    method: 'POST',
    body: formData,
  });
}
