export type PrivacySnapshot = {
  analytics_enabled: boolean;
  analytics_configured: boolean;
  collection_active: boolean;
  analytics_retention_days: number;
  audit_retention_days: number;
  external_analytics_enabled: boolean;
  external_provider: string;
  data_categories: string[];
  not_collected: string[];
  updated_at: string;
};

export type AnalyticsOverview = {
  available: boolean;
  collection_enabled: boolean;
  has_data: boolean;
  range_days: number;
  generated_at: string;
  total_views: number;
  total_events: number;
  series: { day: string; views: number }[];
  top_articles: { slug: string; title: string; views: number }[];
  top_projects: { slug: string; title: string; views: number }[];
};

export type AuditEntry = {
  id: string;
  actor_username: string;
  action: string;
  object_type: string;
  object_id: string;
  timestamp: string;
  metadata: { status_code?: number; outcome?: string };
};

export type AuditPage = { count: number; page: number; page_size: number; results: AuditEntry[] };
