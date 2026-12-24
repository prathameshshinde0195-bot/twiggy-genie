import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'Twiggy Genie – AI Food Ordering Platform over MCP',
  description:
    'Safety-first AI food ordering assistant powered by Gemini, Official Model Context Protocol (MCP), deterministic dietary/allergen guardrails, and live order tracking.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#fafaf9] text-stone-900">
        <AuthProvider>
          <Navbar />
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
