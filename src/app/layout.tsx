import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title:'툰서랍',
  icons: { icon: { url:'/icon.svg', type:'image/svg+xml' } },
  appleWebApp: { capable:true, statusBarStyle:'default' },
};
export default function RootLayout({ children }: {children: React.ReactNode}) {
  // 저장된 선택을 첫 화면을 그리기 전에 적용한다. 선택 전에는 기기 설정을 따른다.
  const themeInit = `try{var t=localStorage.getItem('toonseorap-theme-v1');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;
  return <html lang="ko" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head><body>{children}</body></html>;
}
