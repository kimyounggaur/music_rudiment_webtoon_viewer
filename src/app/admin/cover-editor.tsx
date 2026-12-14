'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CoverPicker } from '@/lib/upload/crop';
import { replaceCoverAction } from './work-actions';

export function CoverEditor({ id, rev, driver }: {
  id: string; rev: string; driver: 'local' | 'blob' | 'none';
}) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  return (
    <div>
      <CoverPicker workId={id} driver={driver} onSave={async cover => {
        setMessage('');
        const res = await replaceCoverAction(id, rev, cover);
        if (res.stale) router.refresh();
        if (res.error) throw new Error(res.error);
        setMessage(res.success ?? '');
      }} />
      {driver === 'none' && <p className="adm-error">저장소가 연결되지 않았어요.</p>}
      <div aria-live="polite" className="adm-result">{message}</div>
    </div>
  );
}
