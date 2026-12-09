import { apiClient } from './client';
import type {
  AuthResponse,
  AuthTokens,
  LoginRequest,
  RefreshTokenResponse,
  RegisterRequest,
  User,
} from '@/types';

interface BackendUserOut {
  id: string;
  email: string;
  display_name?: string | null;
  role?: 'user' | 'admin';
  created_at?: string;
}

interface BackendTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in: number;
  user: BackendUserOut;
}

function mapBackendUser(user: BackendUserOut): User {
  return {
    id: user.id,
    email: user.email,
    full_name: user.display_name?.trim() || user.email.split('@')[0] || 'User',
    is_active: true,
    is_admin: user.role === 'admin',
    created_at: user.created_at,
  };
}

function toAuthResponse(raw: BackendTokenResponse | AuthResponse): AuthResponse {
  if ('data' in raw && 'token' in raw) {
    return raw;
  }
  const token: AuthTokens = {
    access_token: raw.access_token,
    refresh_token: raw.refresh_token,
    token_type: raw.token_type ?? 'bearer',
    expires_in: raw.expires_in,
  };
  return {
    data: mapBackendUser(raw.user),
    token,
  };
}

export const authApi = {
  async login(payload: LoginRequest): Promise<AuthResponse> {
    const { data } = await apiClient.post<BackendTokenResponse | AuthResponse>(
      '/auth/login',
      payload,
    );
    return toAuthResponse(data);
  },

  async register(payload: RegisterRequest): Promise<AuthResponse> {
    const { data } = await apiClient.post<BackendTokenResponse | AuthResponse>('/auth/register', {
      email: payload.email,
      password: payload.password,
      display_name: payload.full_name,
    });
    return toAuthResponse(data);
  },

  async refresh(refreshToken: string): Promise<RefreshTokenResponse> {
    const { data } = await apiClient.post<BackendTokenResponse | RefreshTokenResponse>(
      '/auth/refresh',
      { refresh_token: refreshToken },
    );
    if ('token' in data) {
      return data;
    }
    return {
      token: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        token_type: data.token_type ?? 'bearer',
        expires_in: data.expires_in,
      },
    };
  },

  async logout(refreshToken: string): Promise<void> {
    await apiClient.post('/auth/logout', { refresh_token: refreshToken });
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get<BackendUserOut>('/auth/me');
    return mapBackendUser(data);
  },
};
