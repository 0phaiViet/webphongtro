import * as SecureStore from 'expo-secure-store';

import { API_BASE_URL } from '@/services/config';

const TOKEN_KEY = 'trovui.mobile.access-token';

export interface AuthUser {
  id: number;
  role: 'tenant' | 'landlord' | 'admin';
  name: string;
  email: string;
}

interface LoginResponse {
  accessToken: string;
  expiresAt: string;
  user: AuthUser;
}

async function errorMessage(response: Response) {
  const body = (await response.json().catch(() => ({}))) as { message?: string };
  return body.message || 'Máy chủ trả về lỗi ' + response.status + '.';
}

export async function getAccessToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function login(email: string, password: string) {
  let response: Response;
  try {
    response = await fetch(API_BASE_URL + '/auth/mobile/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    });
  } catch {
    throw new Error('Không thể kết nối máy chủ. Hãy kiểm tra Internet rồi thử lại.');
  }
  if (!response.ok) throw new Error(await errorMessage(response));

  const result = (await response.json()) as LoginResponse;
  await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken);
  return result.user;
}

export async function getCurrentUser() {
  const token = await getAccessToken();
  if (!token) return null;
  const response = await fetch(API_BASE_URL + '/auth/me', {
    headers: { Authorization: 'Bearer ' + token },
  });
  if (response.status === 401) {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    return null;
  }
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()) as AuthUser;
}

export async function logout() {
  const token = await getAccessToken();
  try {
    if (token) {
      await fetch(API_BASE_URL + '/auth/mobile/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
      });
    }
  } finally {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

export async function authenticatedFetch(url: string, init: RequestInit = {}) {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', 'Bearer ' + token);
  return fetch(url, { ...init, headers });
}
