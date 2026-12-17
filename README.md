# COURTLY

가상의 서울 성수 실내 테니스장을 위한 자체 개발 예약·결제 포트폴리오. 두 코트의 대관, 오픈플레이, 아카데미, 내 예약과 시설 운영 화면을 제공한다. 토스페이먼츠는 테스트 환경을 사용한다.

## 로컬 실행

Node.js 24, npm, Docker Desktop을 사용한다. Windows PowerShell에서 검증했다.

~~~powershell
npm ci
npx supabase start
npx supabase status
Copy-Item .env.example .env.local
~~~

로컬 CLI의 Project URL, Publishable key, Secret key를 .env.local의 대응 변수에 넣는다. 로컬 이메일은 http://localhost:54324에서 확인한다. 결제 검증에는 토스 개발 연동 체험 상점의 테스트 키를 추가한다.

~~~powershell
npm run dev
~~~

http://localhost:3000에서 새 회원을 등록할 수 있다. 로컬 환경에 ENABLE_CUSTOMER_DEMO=true를 설정하면 로그인 화면에서 방문자별 임시 계정을 시작할 수 있다. 로컬 관리자 역할은 검증용 계정 UUID와 시설 UUID를 facility_admins에 연결한다. 공개 운영 체험은 /admin/demo를 사용한다.

## 테스트

~~~powershell
npm run typecheck
npm run lint
npm test
npm run test:db
npx playwright install chromium firefox webkit
npm run build
npm run test:e2e
~~~

DB와 인증 테스트에는 전용 로컬 Supabase가 필요하다. 브라우저 테스트는 빌드한 앱을 사용하며 같은 포트의 실행 중인 앱을 재사용할 수 있다.

- [개발 계획](docs/PLAN.md)
- [디자인 및 레퍼런스](DESIGN.md)
- [아키텍처, ERD, 예약·결제 흐름](docs/ARCHITECTURE.md)
- [인증·결제 재사용 및 배포](docs/INTEGRATIONS.md)
- [테스트 실행 결과](docs/VERIFICATION.md)
- [포트폴리오 소개문, 운영비, 상용화 검증 항목](docs/PORTFOLIO.md)
- [Windows 재개 동작](docs/RESUME.md)
