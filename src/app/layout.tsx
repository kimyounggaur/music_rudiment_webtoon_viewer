import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title:'툰서랍',
  icons: { icon: { url:'/icon.svg', type:'image/svg+xml' } },
  appleWebApp: { capable:true, statusBarStyle:'default' },
};
export default function RootLayout({ children }: {children: React.ReactNode}) {
  return <html lang="ko"><body>{children}</body></html>;
}
