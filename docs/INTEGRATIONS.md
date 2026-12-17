# 공급자 연결과 모듈 재사용

## Supabase와 Vercel

1. COURTLY 전용 Supabase 프로젝트를 확보한다.
2. GitHub 저장소를 Vercel의 COURTLY 프로젝트에 연결하고 Production URL을 확정한다.
3. Supabase CLI를 전용 프로젝트에 연결하고 마이그레이션과 가상 시설 시드를 적용한다. 시드 일정은 실행 시점의 상대 날짜를 사용한다.
4. Vercel Production에 사이트 URL, Supabase URL·공개 키·서버 키, 토스 테스트 키 두 개, 선택적 CRON_SECRET을 추가한다. 서버 키와 CRON_SECRET은 서버 환경변수로 관리한다.
5. Supabase Auth URL Configuration의 Site URL을 Production URL로 지정한다. 앱 복귀 URI는 사이트의 /auth/callback이고, 복귀 쿼리의 허용 범위를 제한한다.
6. 제작자의 별도 계정으로 가입한 후 SQL Editor에서 facility_admins에 전용 시설과 회원 UUID를 연결한다. 공개 포트폴리오에는 공개 관리자 체험을 제공한다.

## Google · 카카오

공급자 콘솔에는 https://<COURTLY-프로젝트-ref>.supabase.co/auth/v1/callback을 Authorized redirect URI로 등록한다. 포트폴리오 도메인은 Supabase Auth의 앱 복귀 주소와 공급자 콘솔의 도메인 설정에 사용한다.

- Google Cloud에서 웹 애플리케이션 OAuth 클라이언트를 만든다. 동의 화면이 테스트 상태라면 검증용 Google 계정을 테스트 사용자로 등록한다. Supabase Google Provider에 Client ID와 Client Secret을 저장한다. [Google 설정](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- Kakao Developers에서 카카오 로그인을 활성화하고 프로젝트 콜백을 추가한다. REST API 키와 발급·활성화한 Client Secret을 Supabase Kakao Provider에 저장한다. Biz App이 없어 이메일 동의 항목을 요청할 수 없는 경우 Supabase의 Allow users without an email을 사용한다. [카카오 설정](https://supabase.com/docs/guides/auth/social-sign-in/auth-kakao)
- 공급자 설정 후 Vercel에서 NEXT_PUBLIC_ENABLE_GOOGLE 또는 NEXT_PUBLIC_ENABLE_KAKAO를 true로 지정하고 재배포한다. 각 공급자에 대해 실제 계정 로그인·콜백·새로고침·로그아웃을 확인한다.

## 이메일

Supabase Auth에서 이메일 확인을 활성화한다. SMTP의 발신 주소·호스트·포트·사용자·시크릿을 Supabase 대시보드에서 설정하고 도메인 인증을 마친다. 이메일 템플릿에는 supabase/templates 아래 confirmation과 recovery HTML을 등록한다. 로컬 Mailpit 결과와 외부 SMTP 결과는 검증 보고서에서 구분한다. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

고객 체험에서는 Supabase Auth 익명 가입과 앱의 ENABLE_CUSTOMER_DEMO를 함께 켠다. 공개 운영 전 익명 사용자 수명과 남용 제어를 설정한다. 공개 관리자 체험은 계정 생성 없이 이용할 수 있다.

## Toss Payments API

개발 연동 체험 상점의 API 개별 연동 테스트 키 세트를 사용한다. NEXT_PUBLIC_TOSS_CLIENT_KEY는 test_ck_, TOSS_SECRET_KEY는 test_sk_로 시작한다. 결제창, 승인 조회, 전액·부분 취소를 샌드박스 거래 번호로 확인한다. 카드 입력과 공급자 인증은 토스 결제창에서 진행한다. [테스트 키](https://docs.tosspayments.com/reference/using-api/api-keys) · [결제창](https://docs.tosspayments.com/guides/v2/payment-window/integration) · [코어 API](https://docs.tosspayments.com/reference)

## 다른 SaaS에서 재사용

- src/lib/auth/config.ts, server.ts, src/proxy.ts, src/app/auth/callback을 복사하고 호스트·세션·공급자 설정을 바꾼다. 프로필 필드와 계정 삭제 전 확인 조건은 새 스키마에 맞춰 정의한다.
- src/lib/payments/toss.ts가 결제 승인·조회·취소를 수행한다. src/lib/payments/orders.ts가 주문 소유권과 금액을 확인하고 공급자 응답을 적용한다. 다른 도메인에는 이 모듈이 호출하는 SQL RPC, 주문 ID, 금액 스냅샷, 이력 보존 규칙을 교체한다.
- /api/internal/reconcile은 CRON_SECRET으로 보호한다. 기본 Vercel 일정은 일 1회다. 사용자 화면의 수동 상태 확인과 함께 제공한다. 운영 규모와 허용 지연에 따라 수집, 작업 큐, 알림을 추가한다.
