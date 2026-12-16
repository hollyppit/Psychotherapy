import { SampleBoard } from './components/SampleBoard';
import { Workspace } from './components/Workspace';
import { supabase } from './lib/supabase';

export default function App() {
  return supabase ? <Workspace sb={supabase} /> : <Demo />;
}

function Demo() {
  return (
    <>
      <header className="app">
        <div className="wrap">
          <h1 style={{ fontSize: 20, color: 'var(--deep)' }}>사례개념화 보드</h1>
          <span className="demo">데모 모드 · 샘플 데이터, 저장 안 됨 (.env 설정 시 Supabase 연결)</span>
        </div>
      </header>
      <main className="wrap"><SampleBoard /></main>
    </>
  );
}
