import type { Metadata } from 'next';
import { RegisterForm } from '@/components/common/RegisterForm';

export const metadata: Metadata = {
  title: 'Create Account',
};

export default function RegisterPage() {
  return <RegisterForm />;
}
