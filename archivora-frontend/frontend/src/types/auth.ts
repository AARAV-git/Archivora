export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_admin?: boolean;
  created_at?: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface AuthResponse {
  data: User;
  token: AuthTokens;
}

export interface RefreshTokenResponse {
  token: AuthTokens;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
}
