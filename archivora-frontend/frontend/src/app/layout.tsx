import type { Metadata } from 'next';
import { Providers } from '@/components/common/Providers';
import '../styles/globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Archivora — AI-Powered Personal Knowledge Library',
    template: '%s | Archivora',
  },
  description:
    'Save LinkedIn posts via URLs or screenshots, generate structured AI summaries, organize by domain and topic, and search by keyword or meaning.',
  icons: {
    icon: [
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#F8FAFC] text-slate-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
