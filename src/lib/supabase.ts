import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// 환경변수가 없으면 데모 모드(샘플 데이터, 저장 없음)로 동작
export const supabase = url && key ? createClient(url, key) : null;
export const isDemo = !supabase;
