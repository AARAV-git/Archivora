import { apiClient } from './client';
import type { BackendSettingsStatus } from '@/types';

export interface BackendPreferences {
  default_search_mode: 'hybrid' | 'keyword' | 'semantic';
  theme: 'system' | 'light' | 'dark';
  auto_classify: boolean;
  items_per_page: number;
}

export interface BackendProfileResponse {
  user: {
    id: string;
    email: string;
    display_name: string | null;
    role: 'user' | 'admin';
    created_at: string;
    last_login_at?: string | null;
  };
  preferences: BackendPreferences;
}

export interface BackendUsageStats {
  posts: number;
  storage_bytes: number;
  domains_used: number;
  daily_ingestions_used: number;
  daily_ingestions_limit: number;
}

export const settingsApi = {
  getContractStatus(): BackendSettingsStatus {
    return {
      supported: false,
      reason:
        'Backend settings endpoints (/api/v1/settings/profile, /password, /usage, /account) are available.',
      expectedEndpoints: [
        'GET /api/v1/settings/profile',
        'PATCH /api/v1/settings/profile',
        'POST /api/v1/settings/password',
        'GET /api/v1/settings/usage',
        'DELETE /api/v1/settings/account',
      ],
    };
  },

  async getProfile(): Promise<BackendProfileResponse> {
    const { data } = await apiClient.get<BackendProfileResponse>('/settings/profile');
    return data;
  },

  async updateProfile(payload: {
    display_name?: string | null;
    preferences?: BackendPreferences;
  }): Promise<BackendProfileResponse> {
    const { data } = await apiClient.patch<BackendProfileResponse>('/settings/profile', payload);
    return data;
  },

  async changePassword(payload: {
    current_password: string;
    new_password: string;
  }): Promise<void> {
    await apiClient.post('/settings/password', payload);
  },

  async getUsage(): Promise<BackendUsageStats> {
    const { data } = await apiClient.get<BackendUsageStats>('/settings/usage');
    return data;
  },

  async deleteAccount(password: string): Promise<void> {
    await apiClient.delete('/settings/account', { data: { password } });
  },
};
