# 만 개의 가게 — 공부용 재현판

예비 창업자가 임대차 계약 전에 가게를 가상으로 1만 번 열어보는 창업 리허설 시뮬레이터를 공부용으로 재현한 프로젝트입니다.
원작은 김태현 님의 「만 개의 가게」(구글 딥마인드 AI 해커톤 1위, 2026.10)이고, 이 저장소는 공개된 설명과 화면을 바탕으로 구조를 다시 만든 것입니다. 원작 코드가 아니며, 상권 수치는 가상 샘플입니다.

## 실행

`index.html`을 브라우저로 열면 됩니다. 3D(three.js)와 글꼴은 CDN에서 불러오므로 인터넷 연결이 필요해요.
GitHub Pages(Settings → Pages → Branch: main / root)를 켜면 링크로 공유할 수 있어요.

## 구성

| 파일 | 내용 |
| --- | --- |
| `src/engine.js` | 계산 엔진 — 대기행렬(Erlang C), 좌석(리틀의 법칙), 동선, 36개월 재무, 위기 20개, 1만 개 스윕, 규칙 기반 적대적 루프 |
| `src/app.js` | 화면 — 3D 매장(three.js), 웨이퍼 매트릭스, 상권·ROI 비교, 전후 비교·임계점·검증 테스트 16개 |
| `src/index.src.html` | 페이지 뼈대와 스타일 |
| `build.py` | 위 세 파일을 합쳐 `index.html` 하나로 만듦 (`python3 build.py`) |
| `index.html` | 빌드 결과물 (바로 열리는 파일) |

## 모델 요약

- **대기열**: 시간대별 도착률로 주문대·바리스타를 M/M/c로 계산, 과부하 시 유체 근사, 대기가 길면 로지스틱 이탈
- **좌석**: 필요 좌석 = 도착률 × 매장 이용 비율 × 체류시간, 부족분은 테이크아웃 전환 또는 이탈
- **동선**: 홀 여유 면적 → 서비스 지연 계수, 픽업 대기 인원 > 픽업 바 수용 → 혼잡
- **재무**: 월 손익 → 누적 현금 < 0이면 파산, 36개월 생존·한계·파산 판정
- **시나리오**: 설계안 500 × 위기 20 = 10,000, 위기별 공통 난수
- **적대적 루프**: 파산 설계자(버틸 수 있는 위기 조합 중 가장 치명적인 것) vs 가게 설계자(국소 탐색, 피크 대기 3분 기준)

## 참고

- Robinson 외, *Modelling without queues: adapting discrete-event simulation for service operations*, Journal of Simulation (2015)
- SimPy 카페 이산사건 시뮬레이션 예제
- Luo & Stark, 레스토랑 생존분석 (arXiv 1410.8603)
- 김지연 외, 딥러닝 기반 서울시 행정동별 외식업종 상권 변화 예측 (2024)
- ScenGE (arXiv 2508.14527)

## Claude 에이전트를 실제 사이트에서 쓰기 (Vercel)

claude.ai 안에서 열면 Claude 에이전트가 바로 동작해요. 다른 주소(내 사이트)에서도 쓰려면 API 키를 숨겨줄 서버 함수 `api/agent.js`가 필요해서 Vercel에 배포해요. GitHub Pages는 서버 함수를 못 돌려요.

1. console.anthropic.com 에서 API 키를 만들고, Billing에서 크레딧 충전·월 사용 한도를 설정해요.
2. vercel.com 에 GitHub로 로그인 → Add New → Project → 이 저장소 Import → Deploy.
3. 프로젝트 Settings → Environment Variables 에 추가하고 다시 배포(Redeploy)해요.
   - `ANTHROPIC_API_KEY` (필수): API 키
   - `ANTHROPIC_MODEL` (선택): 기본 `claude-sonnet-5-5`
   - `AGENT_PASSWORD` (선택): 설정하면 대결 버튼을 누를 때 비밀번호를 물어봐요
   - `DAILY_LIMIT` (선택): IP당 하루 호출 수, 기본 60
4. 배포된 주소에서 4번 탭 → "Claude 에이전트로 대결하기"를 누르면 돼요.

키는 저장소나 페이지 코드에 절대 넣지 마세요. 페이지는 `api/agent`만 부르고, 키는 서버 함수가 환경변수에서 읽어요.
