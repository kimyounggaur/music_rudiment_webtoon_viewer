'use client';
import Link from 'next/link';
export default function AppError({ retry }: { error: unknown; retry:()=>void }) {
  return <main style={{margin:'14vh auto',padding:'20px',maxWidth:480}}>
    <h1 style={{font:'400 28px var(--display)'}}>화면을 불러오지 못했어요</h1>
    <p style={{marginBlock:16}}>잠시 후 다시 시도해 주세요. 문제가 계속되면 관리자가 저장소 연결을 확인해야 해요.</p>
    <button style={{background:'var(--accent)', color:'var(--on-accent)', borderRadius:10, padding:'12px 16px'}} onClick={retry}>다시 시도</button>
    <Link href="/" style={{display:'inline-block',padding:'12px 16px'}}>서재로 돌아가기</Link>
  </main>;
}
