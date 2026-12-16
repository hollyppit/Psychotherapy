import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { errorText } from '../lib/authErrors';

export function AuthScreen({ sb }: { sb: SupabaseClient }) {
  // 구글 로그인이 실패하면 Supabase 가 주소에 error_description 을 붙여 돌려보낸다
  const [error, setError] = useState(() => {
    const failed = new URLSearchParams(window.location.hash.slice(1) || window.location.search).get('error_description');
    return failed ? errorText(failed) : '';
  });

  async function google() {
    setError('');
    const res = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/` } });
    if (res.error) setError(errorText(res.error.message));
  }

  return (
    <main className="wrap narrow">
      <h2>사례개념화 보드</h2>
      <div className="form">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="prim" onClick={() => void google()}>Google 계정으로 로그인</button>
      </div>
    </main>
  );
}
