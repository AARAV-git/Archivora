'use client';

import { CheckCircle2, Info, LogOut, Monitor, Server } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { getApiBaseUrl } from '@/lib/api/client';
import { settingsApi } from '@/lib/api/settings';
import { useAuth } from '@/lib/hooks/useAuth';
import { useUiStore } from '@/stores/uiStore';

export function SettingsView() {
  const { user, logout, devPreviewEnabled, exitDevPreview } = useAuth();
  const { preferences, updatePreferences, addToast } = useUiStore();
  const contractStatus = settingsApi.getContractStatus();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Account Overview */}
      <Card>
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Account Profile</CardTitle>
              <CardDescription>
                Authenticated identity from your active Archivora session.
              </CardDescription>
            </div>
            <Badge variant={user?.is_active ? 'emerald' : 'default'}>
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {user?.is_active ? 'Active account' : 'Inactive'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500">Full name</dt>
              <dd className="mt-1 font-semibold text-[#001D35]">{user?.full_name ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Email address</dt>
              <dd className="mt-1 font-semibold text-[#001D35] break-all">{user?.email ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Account ID</dt>
              <dd className="mt-1 font-mono text-xs text-slate-600 break-all">{user?.id ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Configured Backend API</dt>
              <dd className="mt-1 font-mono text-xs text-slate-600 break-all">
                {getApiBaseUrl()}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">
              Sign out to clear JWT tokens from this browser.
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => (devPreviewEnabled ? exitDevPreview() : logout())}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {devPreviewEnabled ? 'Exit Preview Mode' : 'Sign out'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Browser-Local Interface Preferences */}
      <Card>
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
                Workspace Preferences
              </CardTitle>
              <CardDescription>
                Saved locally in this browser for your workflow convenience.
              </CardDescription>
            </div>
            <Badge variant="outline">Browser-local only</Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Default Search Mode"
              value={preferences.defaultSearchMode}
              onChange={(e) => {
                updatePreferences({
                  defaultSearchMode: e.target.value as 'hybrid' | 'keyword' | 'semantic',
                });
                addToast({ variant: 'success', title: 'Local preference updated' });
              }}
            >
              <option value="hybrid">Hybrid (Keyword + Meaning)</option>
              <option value="semantic">Semantic (By Meaning)</option>
              <option value="keyword">Keyword (Exact Match)</option>
            </Select>

            <Select
              label="Default Add Content Mode"
              value={preferences.defaultIngestionTab}
              onChange={(e) => {
                updatePreferences({
                  defaultIngestionTab: e.target.value as 'link' | 'screenshot',
                });
                addToast({ variant: 'success', title: 'Local preference updated' });
              }}
            >
              <option value="link">LinkedIn URL / Text</option>
              <option value="screenshot">Screenshot Upload</option>
            </Select>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[#001D35]">Show inline helper hints</p>
                <p className="text-xs text-slate-500">
                  Display guidance text under submission and search inputs.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.showInlineHints}
                onChange={(e) =>
                  updatePreferences({ showInlineHints: e.target.checked })
                }
                className="h-4 w-4 accent-[#00A67E]"
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Isolated Backend Contract Gap Notice */}
      <Card className="border-slate-200 bg-slate-50/70">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Server className="h-4 w-4 text-[#001D35]" aria-hidden="true" />
              Server-Synced Account &amp; Notification Settings
            </CardTitle>
            <Badge variant="amber">Pending backend API contract</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-slate-600">
          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#001D35]" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-medium text-[#001D35]">{contractStatus.reason}</p>
              <p>
                This boundary is isolated in <code className="font-mono">src/lib/api/settings.ts</code>{' '}
                and does not fabricate server writes. Once confirmed in the backend API contract,
                profile editing and notification settings will connect directly to:
              </p>
              <ul className="list-disc pl-5 font-mono text-[11px] text-slate-700">
                {contractStatus.expectedEndpoints.map((ep) => (
                  <li key={ep}>{ep}</li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
