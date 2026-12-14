import { describe, expect, it } from 'vitest';
import { bulkNumberErrors, checkBulkBytes, folderNumber, groupBulk } from './bulk';
import { UPLOAD_LIMITS } from './upload-rules';

const item = (path: string) => ({ path, size: 123 });

describe('여러 화 가져오기', () => {
  it.each([
    ['제0012화 - 2부', '12'], ['98', '98'], ['원고', ''], ['000', ''], ['1000000', ''],
  ])('폴더 %s에서 첫 번째 숫자를 뽑는다', (folder, expected) => {
    expect(folderNumber(folder)).toBe(expected);
  });

  it('바깥 폴더를 걷어 내고 각 화와 컷을 숫자 순으로 묶는다', () => {
    const { groups, ignored } = groupBulk([
      '웹툰/10화/b.PNG', '웹툰/2화/10.webp', '웹툰/2화/2.jpg', '웹툰/2화/01.jpeg',
      '웹툰/.DS_Store', '웹툰/2화/._1.jpg', '__MACOSX/2화/a.jpg', '웹툰/.trash/a.jpg',
      '웹툰/2화/', '웹툰/readme.md', '웹툰/기타/1.gif',
    ].map(item));
    expect(ignored).toBe(7);
    expect(groups.map(g => g.number)).toEqual(['2', '10']);
    expect(groups[0].files.map(f => f.path)).toEqual(['웹툰/2화/01.jpeg', '웹툰/2화/2.jpg', '웹툰/2화/10.webp']);
  });

  it('이미지가 바로 든 폴더는 한 화로, 번호 없는 최상위는 빈칸으로 만든다', () => {
    expect(groupBulk(['./01.jpg', '2.jpg'].map(item)).groups).toMatchObject([{ folder: '', number: '' }]);
    expect(groupBulk(['04/1.png', '04/2.png'].map(item)).groups).toMatchObject([{ folder: '04', number: '4' }]);
    expect(groupBulk([{ ...item('file.png'), symlink: true }])).toEqual({ groups: [], ignored: 1 });
  });

  it.each(['../file.jpg', '/file.jpg', 'foo/../a.jpg', 'C:\\temp\\p.jpg', 'a\\..\\p.jpg', '\\\\server\\x.png', 'a\0.jpeg'])(
    '상위·절대·비정상 경로 %s 거절', path => {
      expect(() => groupBulk([item(path)])).toThrow('경로');
    },
  );

  it('풀기 전, 풀면서 모두 크기를 제한한다', () => {
    const limit = UPLOAD_LIMITS.maxFileBytes;
    expect(() => checkBulkBytes(limit, limit)).not.toThrow();
    expect(() => checkBulkBytes(limit, limit + 1)).toThrow();
    expect(() => checkBulkBytes(1, 2)).toThrow();
    for (const size of [limit + 1, 0, -1, NaN]) {
      expect(() => groupBulk([{ path: '1.jpg', size }])).toThrow();
    }
  });

  it('한 화의 원고는 최대 30장, 암호화된 원고도 거절', () => {
    expect(() => groupBulk(Array.from({ length: 31 }, (_, i) => item(`${i}.png`)))).toThrow('30장');
    expect(() => groupBulk([{ ...item('file.png'), encrypted: true }])).toThrow('암호');
  });

  it('작품에 있는 번호와 미리 보기에서 겹친 번호를 각각 표시', () => {
    expect(bulkNumberErrors(['', '2', '3', '3', '4'], [2])).toEqual([
      expect.stringContaining('번호'), expect.stringContaining('이미'),
      expect.stringContaining('겹쳐'), expect.stringContaining('겹쳐'), '',
    ]);
  });
});
