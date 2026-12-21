import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginForm } from '@/components/common/LoginForm';
import { RegisterForm } from '@/components/common/RegisterForm';
import { ProtectedRoute } from '@/components/common/ProtectedRoute';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/stores/authStore';

const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockSearchParams = new URLSearchParams();
let mockPathname = '/dashboard';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => mockSearchParams,
  usePathname: () => mockPathname,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Authentication Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    mockPathname = '/dashboard';
    useAuthStore.getState().clearSession();
  });

  it('toggles password visibility and validates email on LoginForm', async () => {
    const user = userEvent.setup();
    renderWithQuery(<LoginForm />);

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput.type).toBe('text');

    await user.type(emailInput, 'not-an-email');
    await user.type(passwordInput, 'secret');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText(/valid email address/i)).toBeInTheDocument();
  });

  it('shows expired session banner and signs in via authApi.login', async () => {
    const user = userEvent.setup();
    mockSearchParams = new URLSearchParams('expired=1&next=/repository');

    const loginSpy = vi.spyOn(authApi, 'login').mockResolvedValueOnce({
      data: {
        id: 'user-1',
        email: 'jane@example.com',
        full_name: 'Jane Doe',
        is_active: true,
      },
      token: {
        access_token: 'access-123',
        refresh_token: 'refresh-456',
        token_type: 'Bearer',
        expires_in: 3600,
      },
    });

    renderWithQuery(<LoginForm />);

    expect(screen.getByText(/session has expired/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), 'jane@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1!');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: 'jane@example.com',
        password: 'StrongPass1!',
      });
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(mockReplace).toHaveBeenCalledWith('/repository');
    });
  });

  it('validates strong password rules and confirmation match on RegisterForm', async () => {
    const user = userEvent.setup();
    renderWithQuery(<RegisterForm />);

    await user.type(screen.getByLabelText(/full name/i), 'Jane Doe');
    await user.type(screen.getByLabelText(/email address/i), 'jane@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'weakpassword');
    await user.type(screen.getByLabelText(/^confirm password$/i), 'different');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/uppercase letter/i)).toBeInTheDocument();
    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated users in ProtectedRoute and allows authenticated users', async () => {
    mockPathname = '/search';
    const { rerender } = renderWithQuery(
      <ProtectedRoute>
        <div>Secret Workspace</div>
      </ProtectedRoute>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login?next=%2Fsearch');
    });
    expect(screen.queryByText('Secret Workspace')).not.toBeInTheDocument();

    act(() => {
      useAuthStore.getState().setSession(
        { id: 'u1', email: 'a@b.com', full_name: 'Alice', is_active: true },
        { access_token: 'tok', refresh_token: 'ref', token_type: 'Bearer', expires_in: 3600 },
      );
    });

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ProtectedRoute>
          <div>Secret Workspace</div>
        </ProtectedRoute>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Secret Workspace')).toBeInTheDocument();
  });
});
