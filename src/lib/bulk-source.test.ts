import { expect, it } from 'vitest';
import { Uint8ArrayReader, ZipWriter, BlobWriter } from '@zip.js/zip.js';
import { readBulk } from './bulk-source';

it('ZIP의 필요한 항목만 미리 보기와 업로드 때 각각 꺼낼 수 있다', async () => {
  const writer = new ZipWriter(new BlobWriter('application/zip'), { useWebWorkers: false });
  for (const name of ['웹툰/11화/01.jpg', '웹툰/1화/1.png', '__MACOSX/._1.png']) {
    await writer.add(name, new Uint8ArrayReader(new Uint8Array([1, 2, 3])));
  }
  const zip = new File([await writer.close()], 'zip.zip');
  const signal = new AbortController().signal;
  const plan = await readBulk([zip], 'zip', signal);
  expect(plan.ignored).toBe(1);
  expect(plan.groups.map(g => g.number)).toEqual(['1', '11']);
  const source = plan.groups[0].files[0];
  expect((await source.read(signal)).type).toBe('image/png');
  expect(await (await source.read(signal)).bytes()).toEqual(new Uint8Array([1, 2, 3]));
});

it('고른 파일이 유효한 ZIP이 아니면 한국어로 안내한다', async () => {
  await expect(readBulk([new File(['invalid'], 'broken.zip')], 'zip', new AbortController().signal)).rejects.toThrow('ZIP');
});
