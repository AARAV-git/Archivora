import { apiClient, toBackendPaging, toPaginationMeta } from './client';
import { normalizePostSummary, type BackendContentSummary } from './content';
import type {
  CreateDomainRequest,
  CreateTopicRequest,
  DomainNode,
  DomainPostsData,
  PaginationMeta,
  PostSummary,
  RepositoryTreeData,
  TopicNode,
  TopicPostsData,
} from '@/types';

interface BackendTopicOut {
  id: string;
  domain_id: string;
  slug: string;
  name: string;
  description?: string | null;
  is_system?: boolean;
  post_count: number;
}

interface BackendDomainTree {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  is_system?: boolean;
  post_count: number;
  topic_count?: number;
  topics?: BackendTopicOut[];
}

interface BackendPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

function normalizeDomainNode(raw: BackendDomainTree): DomainNode {
  const topics: TopicNode[] = (raw.topics ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    description: t.description,
    domain_id: t.domain_id,
    post_count: t.post_count ?? 0,
  }));
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    description: raw.description,
    post_count: raw.post_count ?? 0,
    topics_count: raw.topic_count ?? topics.length,
    topics,
  };
}

export const repositoryApi = {
  async getTree(includeEmpty = false): Promise<RepositoryTreeData> {
    const { data } = await apiClient.get<BackendDomainTree[]>('/repository/tree');
    const allNodes = (data ?? []).map(normalizeDomainNode);
    const tree = includeEmpty
      ? allNodes
      : allNodes.filter((d) => d.post_count > 0 || d.topics.some((t) => t.post_count > 0));

    return {
      total_posts: allNodes.reduce((acc, d) => acc + d.post_count, 0),
      total_domains: tree.length,
      total_topics: tree.reduce((acc, d) => acc + d.topics.length, 0),
      tree,
    };
  },

  async getDomainPosts(
    slug: string,
    params?: { page?: number; per_page?: number; sort_by?: string; sort_order?: string },
  ): Promise<{ data: DomainPostsData; pagination: PaginationMeta }> {
    const treeData = await this.getTree(true);
    const domain =
      treeData.tree.find((d) => d.slug === slug || d.id === slug) ??
      (() => {
        throw new Error(`Domain "${slug}" not found.`);
      })();

    const paging = toBackendPaging(params?.page, params?.per_page);
    const { data } = await apiClient.get<BackendPage<BackendContentSummary>>(
      `/repository/domains/${domain.id}/content`,
      { params: { limit: paging.limit, offset: paging.offset } },
    );

    const posts: PostSummary[] = (data.items ?? []).map(normalizePostSummary);
    return {
      data: {
        domain: {
          id: domain.id,
          name: domain.name,
          slug: domain.slug,
          description: domain.description,
          post_count: domain.post_count,
        },
        posts,
      },
      pagination: toPaginationMeta(data.total ?? 0, data.limit ?? paging.limit, data.offset ?? paging.offset),
    };
  },

  async getTopicPosts(
    domainSlug: string,
    topicSlug: string,
    params?: { page?: number; per_page?: number; sort_by?: string; sort_order?: string },
  ): Promise<{ data: TopicPostsData; pagination: PaginationMeta }> {
    const treeData = await this.getTree(true);
    const domain =
      treeData.tree.find((d) => d.slug === domainSlug || d.id === domainSlug) ??
      (() => {
        throw new Error(`Domain "${domainSlug}" not found.`);
      })();
    const topic =
      domain.topics.find((t) => t.slug === topicSlug || t.id === topicSlug) ??
      (() => {
        throw new Error(`Topic "${topicSlug}" not found.`);
      })();

    const paging = toBackendPaging(params?.page, params?.per_page);
    const { data } = await apiClient.get<BackendPage<BackendContentSummary>>(
      `/repository/topics/${topic.id}/content`,
      { params: { limit: paging.limit, offset: paging.offset } },
    );

    const posts: PostSummary[] = (data.items ?? []).map(normalizePostSummary);
    return {
      data: {
        domain: {
          id: domain.id,
          name: domain.name,
          slug: domain.slug,
        },
        topic: {
          id: topic.id,
          name: topic.name,
          slug: topic.slug,
          description: topic.description,
          post_count: topic.post_count,
        },
        posts,
      },
      pagination: toPaginationMeta(data.total ?? 0, data.limit ?? paging.limit, data.offset ?? paging.offset),
    };
  },

  async listTaxonomyDomains(): Promise<DomainNode[]> {
    const { data } = await apiClient.get<BackendDomainTree[]>('/repository/domains');
    return (data ?? []).map(normalizeDomainNode);
  },

  async createDomain(payload: CreateDomainRequest): Promise<DomainNode> {
    const { data } = await apiClient.post<BackendDomainTree>('/repository/domains', payload);
    return normalizeDomainNode(data);
  },

  async createTopic(domainId: string, payload: CreateTopicRequest): Promise<TopicNode> {
    const { data } = await apiClient.post<BackendTopicOut>(
      `/repository/domains/${domainId}/topics`,
      payload,
    );
    return {
      id: data.id,
      name: data.name,
      slug: data.slug,
      description: data.description,
      domain_id: data.domain_id,
      post_count: data.post_count ?? 0,
    };
  },
};
