import { useState, type FormEvent } from 'react';
import { ApiError, cleanKey } from '../lib/api';
import { getApiKey, setApiKey } from '../lib/store';

export const errorText = (err: unknown) => (err instanceof ApiError ? err.message : '불러오지 못했습니다. 잠시 뒤 다시 시도하세요.');

/** 캐릭터명과 API 키 입력. onSearch가 던진 오류를 아래에 보여 준다. */
export function SearchForm({ initial, action, busy, onSearch }: { initial: string; action: string; busy: string; onSearch: (name: string, key: string) => Promise<void> }) {
  const [name, setName] = useState(initial);
  const [key, setKey] = useState(getApiKey);
  const [keyOpen, setKeyOpen] = useState(!key);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    const k = cleanKey(key);
    if (!k) { setKeyOpen(true); setError('먼저 API 키를 붙여 넣으세요.'); return; }
    if (!n) { setError('캐릭터명을 입력하세요.'); return; }
    setError('');
    setApiKey(k);
    try {
      await onSearch(n, k);
      setKeyOpen(false);
    } catch (err) {
      setError(errorText(err));
      if (err instanceof ApiError && err.message.includes('API 키')) setKeyOpen(true);
    }
  }

  return (
    <>
      <form className="search" onSubmit={submit}>
        <label className="grow">캐릭터명
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" enterKeyHint="search" />
        </label>
        <button className="primary" disabled={!!busy}>{busy || action}</button>
        <button type="button" onClick={() => setKeyOpen(!keyOpen)} aria-expanded={keyOpen}>API 키</button>
      </form>
      {keyOpen && (
        <div className="keybox">
          <label>로스트아크 API 키
            <input type="password" value={key} autoComplete="off" onChange={(e) => setKey(e.target.value)} onBlur={() => setApiKey(cleanKey(key))} />
          </label>
          <p><a href="https://developer-lostark.game.onstove.com" target="_blank" rel="noreferrer">공식 개발자 사이트</a>에 로그인해 클라이언트를 만들면 키가 나옵니다. 키는 이 브라우저에만 저장되고 로스트아크 서버로만 보냅니다.</p>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
