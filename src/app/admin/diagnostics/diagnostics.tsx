'use client';

import { useState } from 'react';
import { sumOps, type SelfTestResult } from '@/core/selftest-report';
import { checkStorageAction, probeStorageAction } from './actions';

type Probe = 'waiting' | 'checking' | 'match' | 'different' | 'unavailable';
const probeLabels = {
  waiting: '점검 시작을 누르면 실제 주소와 비교해요.',
  checking: '주소 확인 중…',
  match: '일치',
  different: '다름 · IMAGE_BASE_URL로 바로잡으세요.',
  unavailable: '비교 실패 · 저장소 연결과 읽기·쓰기 권한을 확인해 주세요.',
};

export default function Diagnostics({ checks, blob }: { checks: { id: string; name: string }[]; blob: boolean }) {
  const [results, setResults] = useState<SelfTestResult[]>([]);
  const [probe, setProbe] = useState<Probe>('waiting');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  async function run() {
    if (running) return;
    setRunning(true);
    setResults([]);
    setError('');
    try {
      if (blob) {
        setProbe('checking');
        const comparison = await probeStorageAction();
        if (comparison === 'denied') {
          setProbe('waiting');
          setError('로그인이 만료됐어요. 다시 로그인해 주세요.');
          return;
        }
        setProbe(comparison);
      }
      for (const check of checks) {
        const response = await checkStorageAction(check.id);
        if ('error' in response) {
          setError(response.error);
          return;
        }
        setResults(previous => [...previous, response.result]);
      }
    } catch {
      setProbe(value => value === 'checking' ? 'unavailable' : value);
      setError('연결이 끊겨 점검을 마치지 못했어요. 네트워크와 로그인 상태를 확인해 주세요.');
    } finally {
      setRunning(false);
    }
  }

  const ops = sumOps(results);
  const complete = results.length === checks.length;
  const passed = results.filter(row => row.ok).length;
  const failedCritical = results.some(row => row.id === 'save-then-read' && !row.ok);
  const badProbe = probe === 'different' || probe === 'unavailable';
  return (
    <section className="adm-stack" aria-labelledby="diagnostic-heading">
      <div className="adm-row is-between">
        <h2 id="diagnostic-heading">파일과 목록 확인</h2>
        <button type="button" className="adm-btn is-primary" onClick={run} disabled={running} data-testid="diagnostics-start">
          {running ? '점검 중…' : '점검 시작'}
        </button>
      </div>
      <p className="adm-note">
        점검 한 번에 저장소를 약 90번 호출해요. Blob에서는 고급 작업 월 2,000회의 약 3%를 써요.
        점검 전용 폴더만 사용하며, 작품과 실제 목록에는 손대지 않아요.
      </p>
      {blob && <p className={badProbe ? 'adm-error' : 'adm-result'}>이미지 바탕 주소 · {probeLabels[probe]}</p>}
      <div role="status" aria-live="polite">
        {error && <p className="adm-error">{error}</p>}
        {running && <p className="adm-note">{results.length} / {checks.length}개 확인</p>}
        {complete && (
          <div className="adm-card" data-testid="diagnostics-complete">
            <p className={passed === checks.length && !badProbe ? 'adm-result' : 'adm-error'}>
              {checks.length}개 항목 중 {passed}개 통과{badProbe ? ' · 이미지 주소 확인 필요' : ''}
            </p>
            <p className="adm-note">
              저장소 호출 {ops.write + ops.list + ops.read + ops.delete}회{blob && ' (주소 비교 제외)'} ·
              쓰기 {ops.write} · 훑기 {ops.list} · 읽기 {ops.read} · 지우기 {ops.delete}
            </p>
          </div>
        )}
      </div>
      {failedCritical && (
        <strong className="adm-card adm-error" role="alert">
          목록을 저장한 직후 새 판을 확인하지 못했어요. 개발을 멈추고 이 결과를 Project 대화에 알려 주세요.
        </strong>
      )}
      <ol className="diag-checks" aria-label="저장소 점검 결과">
        {checks.map((check, i) => {
          const result = results[i];
          const checking = running && results.length === i && probe !== 'checking';
          const state = result ? (result.ok ? '통과' : '실패') : checking ? '점검 중' : '대기';
          return (
            <li key={check.id} data-testid={'diagnostic-' + check.id} data-result={state}>
              <span className={result && !result.ok ? 'adm-error' : 'adm-result'} aria-label={state}>
                {result ? (result.ok ? '✓' : '✗') : checking ? '…' : String(i + 1).padStart(2, '0')}
              </span>
              <div>
                {check.name}
                {result?.detail && <p className="adm-error">{result.detail}</p>}
              </div>
              <span className="adm-note">{result ? result.ms + ' ms' : state}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
