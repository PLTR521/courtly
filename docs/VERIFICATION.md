# 검증 기록

## 외부 서비스

| 항목 | 상태 |
| --- | --- |
| Vercel | 연결 확인 및 courtly 프로젝트 생성. 데모 사이트 공개에는 전용 DB와 환경변수 설정이 필요하다. |
| Supabase Cloud | 연결 확인. 무료 계정의 활성 프로젝트 한도 사용 중. COURTLY 전용 클라우드 프로젝트 필요. |
| Google OAuth | 공급자 설정 및 실제 계정 검증 대기. |
| Kakao OAuth | 공급자 설정 및 실제 계정 검증 대기. |
| 외부 SMTP | 발신 도메인 및 실제 수신 검증 대기. 로컬 Mailpit 테스트와 별개다. |
| Toss Payments | 카드 결제, 승인 및 전액·부분 취소의 공급자 샌드박스 검증 대기. API 요청 모의 테스트와 DB 상태 검증은 아래에 별도 기록한다. |
| Claude Code | 구독 로그인 확인. Claude API 인증서 신뢰 오류로 디자인 협업과 독립 리뷰를 받지 못했다. |

## 로컬 검증

Windows, Node.js 24.17.0, Next.js 16.5.3, 로컬 Supabase/PostgreSQL 17 기준이다.

| 실행 | 결과 | 범위 |
| --- | --- | --- |
| npm run build | 성공 | 최적화 빌드, TypeScript 검사, 라우트 생성, 프로덕션 서버 HTTP 200 |
| npm run lint | 성공 | 애플리케이션과 테스트 소스 검사 |
| npm test | 9개 통과 | 서울 날짜 및 경계값, 인증 복귀 경로, 토스 요청 계약 모의 및 라이브 키 차단 |
| npm run test:db | 8개 통과 | 실제 PostgreSQL의 대관 경합과 오픈플레이·레슨 각각의 정원 경합, 만료·결제 실패 복구, 중복 승인, 전액·부분 환불 상태 전이, 관리자와 회원 경합, RLS 및 결제 키 열 권한 |
| supabase db lint --schema public,courtly_internal --fail-on warning | 통과 | COURTLY 스키마 검사. 전체 스키마 검사에서 별도로 발견한 Supabase 번들 pg_net 보조 함수 문제는 앱 코드 검사 범위 밖이다. |
| npm audit --omit=dev --audit-level=high | 보고된 취약점 0건 | npm에 등록된 런타임 의존성 검사 |
| 운영자 수동 Playwright 확인 | 성공 | 운영자 로그인, 시설별 주간 예약, 회원 목록, 요금 변경 저장 및 원복. 화면의 결제 거래는 로컬 DB에 넣은 모의 거래다. |
| 임시 고객 계정 Playwright 확인 | 성공 | 이메일 없는 임시 계정 생성, 이름 변경 저장, 다른 브라우저의 접근 제한, 계정 탈퇴 |
| npm run test:e2e | 14개 통과, 3개 계획된 건너뜀 | Chromium 데스크톱·모바일, Firefox, WebKit. 가용성 재시도, 새로고침, 관리자 체험 격리, 화면 넘침을 확인했다. 이메일 인증·예약 확보·암호 변경·탈퇴와 PWA 오프라인 탐색은 데스크톱 Chromium에서 실행했다. |
| Windows 재개 Mock | 성공 | 독립 PowerShell 시작, 확인된 리셋 시각 선택, 중복 실행 방지 |
| Windows 재개 Codex Probe | 성공 | 기존 구독 로그인 및 공식 CLI 사용 가능 상태 확인 후, 체크포인트를 받아 실제 CLI 응답 반환 |

검증 중 예약 RPC가 auth.users에 직접 접근하다 역할 권한에 걸리는 문제를 확인했다. 외부에 노출하지 않는 전용 함수로 회원 행 잠금을 제한한 뒤 DB 테스트를 다시 실행했다. 브라우저 검증은 개발 서버의 첫 컴파일 영향을 배제하기 위해 프로덕션 빌드로 재실행했다.

양쪽 구독이 실제로 소진된 상태에서 자동 전환하는 시험과 Codex 데스크톱 한도 이벤트의 자동 연결은 검증 대기다. 독립 프로세스와 실 CLI 응답을 확인했으며, Claude Code는 TLS 신뢰 오류가 발생했다.
