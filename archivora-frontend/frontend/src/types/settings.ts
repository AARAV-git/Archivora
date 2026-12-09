export interface DashboardStats {
  posts: {
    total: number;
    completed: number;
    processing: number;
    failed: number;
    review_required: number;
    submitted_this_week: number;
    submitted_this_month: number;
  };
  domains: {
    total: number;
    total_topics?: number;
    top_domains: Array<{
      name: string;
      slug: string;
      post_count: number;
    }>;
  };
  attachments: {
    total: number;
    total_size_bytes: number;
    by_type: Record<string, number>;
  };
  processing: {
    average_duration_seconds: number;
    total_llm_cost_usd: number;
    total_analyses: number;
    models_used: string[];
  };
  storage: {
    total_objects: number;
    total_size_bytes: number;
    total_documents_generated: number;
  };
  activity: {
    last_submission_at: string | null;
    posts_per_week_avg: number;
    streak_days: number;
  };
}

export interface LocalUiPreferences {
  defaultSearchMode: 'hybrid' | 'keyword' | 'semantic';
  defaultIngestionTab: 'link' | 'screenshot';
  compactDensity: boolean;
  showInlineHints: boolean;
}

export interface BackendSettingsStatus {
  supported: false;
  reason: string;
  expectedEndpoints: string[];
}
