import { Suspense } from 'react';
import type { Metadata } from 'next';
import { RegisterForm } from '@/components/common/RegisterForm';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = {
  title: 'Create Account',
};

export default function RegisterPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full rounded-xl" />}>
      <RegisterForm />
    </Suspense>
  );
}
