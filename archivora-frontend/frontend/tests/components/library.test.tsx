import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RepositoryOverview } from '@/components/repository/RepositoryOverview';
import { PostDetailView } from '@/components/content/PostDetailView';
import { SearchView } from '@/components/search/SearchView';
import { SettingsView } from '@/components/common/SettingsView';
import { contentApi } from '@/lib/api/content';
import { filesApi } from '@/lib/api/files';
import { repositoryApi } from '@/lib/api/repository';
import { searchApi } from '@/lib/api/search';
import { DEV_PREVIEW_POSTS, getPreviewRepositoryTree } from '@/lib/adapters/devPreviewAdapter';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';

let mockSearchParams = new URLSearchParams();
const mockReplace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplace }),
  useSearchParams: () => mockSearchParams,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Repository, Post Detail, Search & Settings Views', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    useUiStore.getState().setDevPreviewEnabled(false);
    useAuthStore.getState().setSession(
      { id: 'u-1', email: 'user@archivora.ai', full_name: 'Himanshu', is_active: true },
      { access_token: 'jwt-1', refresh_token: 'ref-1', token_type: 'Bearer', expires_in: 3600 },
    );
  });

  it('renders repository domains & topics and supports filtering', async () => {
    const user = userEvent.setup();
    vi.spyOn(repositoryApi, 'getTree').mockResolvedValueOnce(getPreviewRepositoryTree());

    renderWithQuery(<RepositoryOverview />);

    expect(await screen.findByText('Artificial Intelligence')).toBeInTheDocument();
    expect(screen.getByText('Cloud & Architecture')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/filter domains and topics/i), 'FinOps');
    expect(screen.queryByText('Artificial Intelligence')).not.toBeInTheDocument();
    expect(screen.getByText('Cloud & Architecture')).toBeInTheDocument();
  });

  it('renders saved post details, downloads attachments, and confirms before deleting', async () => {
    const user = userEvent.setup();
    const post = DEV_PREVIEW_POSTS[0];
    vi.spyOn(repositoryApi, 'listTaxonomyDomains').mockResolvedValueOnce([]);
    const downloadSpy = vi
      .spyOn(filesApi, 'getAttachmentDownloadUrl')
      .mockResolvedValueOnce({
        id: 'att-preview-001',
        attachment_number: 'ATT-001',
        original_filename: 'sample-architecture-brief.pdf',
        download_url: 'https://r2.example.com/signed',
        expires_at: '2026-12-01T00:00:00Z',
        content_type: 'application/pdf',
        file_size_bytes: 1245184,
      });
    const deleteSpy = vi
      .spyOn(contentApi, 'deletePost')
      .mockResolvedValueOnce({ id: post.id, deleted: true, deleted_at: '2026-12-01T00:00:00Z' });
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    renderWithQuery(<PostDetailView post={post} />);

    expect(screen.getByText(post.title!)).toBeInTheDocument();
    expect(screen.getByText(post.post_summary!)).toBeInTheDocument();

    // Attachments tab download
    await user.click(screen.getByRole('tab', { name: /attachments/i }));
    await user.click(screen.getByRole('button', { name: /download/i }));
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith('att-preview-001');
      expect(openSpy).toHaveBeenCalledWith('https://r2.example.com/signed', '_blank', 'noopener,noreferrer');
    });

    // Actions tab delete confirmation
    await user.click(screen.getByRole('tab', { name: /manage & export/i }));
    await user.click(screen.getByRole('button', { name: /delete post/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /delete permanently/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(post.id);
    });
  });

  it('communicates semantic search and safely renders highlighted matches', async () => {
    const user = userEvent.setup();
    vi.spyOn(repositoryApi, 'listTaxonomyDomains').mockResolvedValueOnce([]);
    const searchSpy = vi.spyOn(searchApi, 'search').mockResolvedValue({
      data: {
        query: 'cloud costs',
        results: [
          {
            id: 'p-10',
            post_number: 'POST-0010',
            title: 'Reducing Database Memory Footprint',
            author_name: 'Alex',
            publication_date: '2026-11-20',
            post_summary: 'Practical ways to cut cloud storage and RAM costs.',
            relevance_score: 0.91,
            highlights: [
              {
                field: 'post_summary',
                snippet: 'Practical ways to cut <mark>cloud</mark> <mark>costs</mark> in production.',
              },
            ],
            domain: { id: 'd1', name: 'Cloud', slug: 'cloud' },
            topic: { id: 't1', name: 'FinOps', slug: 'finops' },
            attachments_count: 0,
            created_at: '2026-11-20T00:00:00Z',
          },
        ],
      },
      pagination: {
        page: 1,
        per_page: 20,
        total_items: 1,
        total_pages: 1,
        has_next: false,
        has_prev: false,
      },
    });

    renderWithQuery(<SearchView />);

    expect(screen.getByText(/search by meaning or exact keywords/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/search saved knowledge/i), 'cloud costs');

    await waitFor(
      () => {
        expect(searchSpy).toHaveBeenCalled();
        expect(screen.getByText('Reducing Database Memory Footprint')).toBeInTheDocument();
      },
      { timeout: 2500 },
    );

    const markEls = document.querySelectorAll('mark.archivora-highlight');
    expect(markEls.length).toBe(2);
  });

  it('shows profile details and isolates unconfirmed backend settings contract', () => {
    renderWithQuery(<SettingsView />);

    expect(screen.getByText('Himanshu')).toBeInTheDocument();
    expect(screen.getByText('user@archivora.ai')).toBeInTheDocument();
    expect(screen.getByText(/pending backend api contract/i)).toBeInTheDocument();
  });
});
