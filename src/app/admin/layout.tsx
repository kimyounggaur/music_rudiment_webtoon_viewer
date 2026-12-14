import type { Metadata } from 'next';
import './admin.css';
import { ThemeSwitch } from '@/reader/theme-switch';

export const metadata: Metadata = {
  title: '툰서랍 관리',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="admin-shell"><header className="adm-appearance"><ThemeSwitch /></header>{children}</div>;
}
