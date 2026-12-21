'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/lib/hooks/useAuth';
import { ROUTES } from '@/lib/utils/constants';
import { registerSchema, type RegisterFormValues } from '@/lib/validators/auth';

export function RegisterForm() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || ROUTES.dashboard;
  const loginHref =
    nextPath && nextPath !== ROUTES.dashboard
      ? `${ROUTES.login}?next=${encodeURIComponent(nextPath)}`
      : ROUTES.login;

  const { register: registerAccount, isSubmitting, authError } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    await registerAccount(
      {
        full_name: values.full_name,
        email: values.email,
        password: values.password,
      },
      nextPath,
    );
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader>
        <CardTitle className="text-xl">Create your Archivora account</CardTitle>
        <CardDescription>
          Start organizing LinkedIn posts, screenshots, and documents in one private repository.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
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
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Jane Doe"
            leftAdornment={<User className="h-4 w-4" />}
            error={errors.full_name?.message}
            {...register('full_name')}
          />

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
            autoComplete="new-password"
            placeholder="At least 10 characters"
            hint="Use 10+ chars including uppercase, lowercase, a digit, and a symbol."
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

          <Input
            label="Confirm password"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            leftAdornment={<Lock className="h-4 w-4" />}
            error={errors.confirmPassword?.message}
            rightAdornment={
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                className="rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            {...register('confirmPassword')}
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            isLoading={isSubmitting}
            loadingText="Creating account…"
          >
            Create account
          </Button>
        </form>

        <div className="pt-2 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link
            href={loginHref}
            className="font-semibold text-[#008E6B] hover:text-[#007358] hover:underline"
          >
            Sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
