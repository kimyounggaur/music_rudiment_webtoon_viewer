import { describe, expect, it } from 'vitest';
import { catalogUrls, siteUrl } from './seo';
import { addEpisode, addWork, emptyLibrary, emptyWork, type VisibleWork } from './manifest';

const host = 'https://example.com';
const now = '2026-12-14T00:00:00Z';
const id = 'w_abcdefgh';
const work = addWork(emptyLibrary(), {id,slug:'abc',title:'시험',status:'public'},now).works[0];
const image = {key:'temporary',w:1,h:1,bytes:10};
const ep = addEpisode(emptyWork(id),{id:'e_abcdefgh',status:'public',thumb:image,cuts:[image]},now).episodes[0];
describe('검색 도메인과 공개 범위',()=>{
  it('별도 도메인, 운영 도메인, 개발 주소 순',()=>{
    const vercel = { VERCEL_PROJECT_PRODUCTION_URL:'toon.vercel.app' };
    expect(siteUrl({...vercel,SITE_URL:host+'/'})).toBe(host);
    expect(siteUrl({...vercel,SITE_URL:'ftp://bad'})).toBe('https://toon.vercel.app');
    expect(siteUrl({SITE_URL:'bad'})).toBe('http://localhost:3000');
    expect(siteUrl({SITE_URL:'https://user:pass@example.org'})).toBe('http://localhost:3000');
  });
  it('비공개 화, 공개 화가 없는 작품, 비공개 작품을 제거한다',()=>{
    const draft = {...ep,no:2,status:'draft' as const};
    const catalog:VisibleWork[]=[
      {work,episodes:[ep,draft]},
      {work:{...work,slug:'empty'},episodes:[draft]},
      {work:{...work,slug:'secret',status:'draft'},episodes:[ep]},
    ];
    expect(catalogUrls(host,false,catalog)).toEqual([]);
    expect(catalogUrls(host,true,catalog)).toEqual([{url:host+'/'},{url:host+'/w/abc',lastModified:now},{url:host+'/w/abc/1',lastModified:now}]);
  });
});
