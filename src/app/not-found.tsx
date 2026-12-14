import Link from 'next/link';
export default function NotFound(){
  return <main style={{padding:'12vh 18px',textAlign:'center'}}>
    <h1 style={{font:'400 30px var(--display)'}}>찾을 수 없는 페이지예요</h1>
    <Link href="/" style={{display:'inline-block',padding:'14px',color:'var(--accent)'}}>서재로 돌아가기</Link>
  </main>;
}
