// Vercel 서버 함수: 페이지 → (이 함수) → Claude API
// API 키는 Vercel 환경변수 ANTHROPIC_API_KEY 에만 두고, 저장소·페이지에는 절대 넣지 않아요.
// 선택 환경변수: ANTHROPIC_MODEL(기본 claude-sonnet-5-5), AGENT_PASSWORD(설정하면 비밀번호가 맞아야 호출), DAILY_LIMIT(IP당 하루 호출 수, 기본 60)

const hits = new Map(); // IP별 호출 수(서버 인스턴스 메모리, 대략적인 남용 방지용)

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    // 페이지가 서버 사용 가능 여부를 확인할 때 쓰는 응답
    return res.status(200).json({ ok: !!process.env.ANTHROPIC_API_KEY, password: !!process.env.AGENT_PASSWORD });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST만 받아요' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: '서버에 ANTHROPIC_API_KEY가 설정되지 않았어요' });

  if (process.env.AGENT_PASSWORD && req.headers['x-agent-password'] !== process.env.AGENT_PASSWORD) {
    return res.status(401).json({ error: '비밀번호가 맞지 않아요' });
  }

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const day = new Date().toISOString().slice(0, 10), key = ip + '|' + day, limit = +process.env.DAILY_LIMIT || 60;
  const n = (hits.get(key) || 0) + 1; hits.set(key, n);
  if (n > limit) return res.status(429).json({ error: `오늘 호출 한도(${limit}번)를 넘었어요` });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const { system, messages, tools } = body;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 40) return res.status(400).json({ error: 'messages 형식이 맞지 않아요' });
  if (JSON.stringify(body).length > 200000) return res.status(413).json({ error: '요청이 너무 커요' });

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', // 모델은 서버에서 고정(페이지가 바꿀 수 없음)
        max_tokens: 1500,
        system: typeof system === 'string' ? system.slice(0, 8000) : undefined,
        messages,
        tools: Array.isArray(tools) ? tools.slice(0, 4) : undefined
      })
    });
    const data = await r.json();
    return res.status(r.status).json(data);
  } catch (e) {
    return res.status(502).json({ error: 'Claude API 호출 실패: ' + (e && e.message) });
  }
};
