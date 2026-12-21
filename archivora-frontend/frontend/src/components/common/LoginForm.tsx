'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, FlaskConical, Lock, Mail } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/lib/hooks/useAuth';
import { ROUTES } from '@/lib/utils/constants';
import { loginSchema, type LoginFormValues } from '@/lib/validators/auth';

export function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || ROUTES.dashboard;
  const expired = searchParams.get('expired') === '1';

  const { login, isSubmitting, authError, enterDevPreview } = useAuth();
  const devPreviewAllowed = process.env.NEXT_PUBLIC_ENABLE_DEV_PREVIEW === 'true';
  const registerHref =
    nextPath && nextPath !== ROUTES.dashboard
      ? `${ROUTES.register}?next=${encodeURIComponent(nextPath)}`
      : ROUTES.register;
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    await login(values, nextPath);
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader>
        <CardTitle className="text-xl">Sign in to Archivora</CardTitle>
        <CardDescription>
          Access your personal LinkedIn knowledge library and saved analyses.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {expired && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>Your session has expired. Please sign in again to continue.</span>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{authError.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            leftAdornment={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter your password"
            leftAdornment={<Lock className="h-4 w-4" />}
            error={errors.password?.message}
            rightAdornment={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            {...register('password')}
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            isLoading={isSubmitting}
            loadingText="Signing in…"
          >
            Sign in
          </Button>
        </form>

        <div className="pt-2 text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link
            href={registerHref}
            className="font-semibold text-[#008E6B] hover:text-[#007358] hover:underline"
          >
            Create account
          </Link>
        </div>

        {devPreviewAllowed && (
          <div className="border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full text-slate-600"
              onClick={() => enterDevPreview(nextPath)}
            >
              <FlaskConical className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              Explore UI in Offline Dev Preview (Sample Data)
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
