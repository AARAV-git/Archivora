import type { PostSummary } from './post';

export interface TopicNode {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  domain_id?: string;
  post_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface DomainNode {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  post_count: number;
  topics_count?: number;
  topics: TopicNode[];
  created_at?: string;
  updated_at?: string;
}

export interface RepositoryTreeData {
  total_posts: number;
  total_domains: number;
  total_topics: number;
  tree: DomainNode[];
}

export interface DomainPostsData {
  domain: {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
    post_count: number;
  };
  posts: PostSummary[];
}

export interface TopicPostsData {
  domain: {
    id: string;
    name: string;
    slug: string;
  };
  topic: {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
    post_count: number;
  };
  posts: PostSummary[];
}

export interface CreateDomainRequest {
  name: string;
  description?: string;
}

export interface CreateTopicRequest {
  name: string;
  description?: string;
}
