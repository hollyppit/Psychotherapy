// Supabase Auth·RPC 오류를 상담자가 읽을 수 있는 문장으로 바꾼다.
const MESSAGES: [RegExp, string][] = [
  [/signups? (is |are )?(not allowed|disabled)/i, '이 앱은 새 가입을 받지 않습니다. 등록된 계정으로 로그인해 주세요.'],
  [/provider is not enabled/i, 'Google 로그인이 아직 켜지지 않았습니다.'],
  [/rate limit/i, '요청이 많습니다. 잠시 뒤 다시 시도해 주세요.'],
  [/cs_clients_center_id_code_key/, '이미 있는 코드명입니다.'],
  [/row-level security.*cs_assessments/, '평가 동의가 없어 저장할 수 없습니다.'],
  [/not_owner/, '이 계정은 사용할 수 없습니다. 등록된 계정으로 로그인해 주세요.'],
  [/failed to fetch|networkerror/i, '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.'],
];

export function errorText(message: string): string {
  return MESSAGES.find(([re]) => re.test(message))?.[1] ?? `처리하지 못했습니다. (${message})`;
}
