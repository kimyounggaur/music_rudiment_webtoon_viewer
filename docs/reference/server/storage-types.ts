// 저장소를 가리는 약속 (7-2). 화면과 서버 액션은 이 약속만 부른다. 그 뒤가 Blob인지 R2인지, 내 컴퓨터의 폴더인지 모른다.
//
// 설계서의 "여섯 가지 약속" 가운데
//  - 파일 지우기 → deleteKeys,  경로 훑기 → listKeys,  이미지 주소 만들기 → imageUrl
//  - 목록의 새 판 쓰기 / 최신 판 읽기 → listKeys·readText·writeText 위에 manifest-io.ts가 만든다
//  - 올리기 허가 만들기 → 브라우저가 직접 올리는 일이라 이 약속 밖에 따로 있다(examples/ 참고)
// 이 파일은 서버에서만 쓴다(브라우저 코드에서 가져오지 않는다).

export class AlreadyExistsError extends Error {
  constructor(key: string) {
    super(`이미 있는 파일이에요: ${key}`);
    this.name = 'AlreadyExistsError';
  }
}

export interface Storage {
  /** prefix(글자 그대로의 앞부분)로 시작하는 경로를 오름차순(글자 코드 순)으로 돌려준다. 없으면 빈 목록. */
  listKeys(prefix: string): Promise<string[]>;
  /** 글 파일을 읽는다. 없으면 null. */
  readText(key: string): Promise<string | null>;
  /** 새 글 파일을 만든다. 덮어쓰지 않는다: 이미 있으면 AlreadyExistsError. */
  writeText(key: string, text: string): Promise<void>;
  /** 이미지 같은 바이트 파일을 만든다(시험과 개발용). 덮어쓰지 않는다. */
  writeBytes(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** 여러 경로를 지운다. 없는 경로는 무시한다. */
  deleteKeys(keys: readonly string[]): Promise<void>;
  /** 이미지 주소 = 바탕 주소 + 경로 */
  imageUrl(key: string): string;
}
