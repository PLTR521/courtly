# 기술 아키텍처

Next.js App Router가 웹 UI, 서버 액션, 인증과 결제 결과 라우트를 제공한다. Supabase Auth가 계정 및 인증 쿠키를 관리한다. PostgreSQL이 재고, 원화 금액, 예약·결제 상태를 결정한다. API 키는 환경변수로 관리한다.

~~~mermaid
flowchart LR
    Browser["고객 · 운영자 · PWA"] --> Web["Next.js · Vercel"]
    Web <--> Auth["Supabase Auth"]
    Auth <--> Providers["Google · 카카오 · SMTP"]
    Web <--> PG["Supabase PostgreSQL · RLS"]
    Browser --> GW["토스 테스트 결제창"]
    GW --> Web
    Web <--> GWAPI["토스 승인 · 조회 · 취소 API"]
    Job["Vercel 정기 확인"] --> Web
~~~

## ERD

~~~mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : owns
    AUTH_USERS o|--o{ BOOKINGS : places
    AUTH_USERS ||--o{ FACILITY_ADMINS : manages
    FACILITIES ||--o{ FACILITY_ADMINS : grants
    FACILITIES ||--o{ COURTS : has
    FACILITIES ||--o{ CLOSURES : schedules
    FACILITIES ||--o{ BOOKINGS : hosts
    COURTS o|--o{ CLOSURES : restricts
    COURTS ||--o{ PROGRAMS : hosts
    COURTS ||--o{ BOOKINGS : allocates
    PROGRAMS o|--o{ BOOKINGS : fills
    BOOKINGS ||--|| PAYMENTS : settles
~~~

Supabase 사용자를 삭제하면 프로필과 관리자 연결이 삭제되고 주문 회원 FK가 비워진다. 진행 중인 이용 예약이나 미해결 승인·환불이 있으면 삭제가 거부된다.

## 예약과 결제

~~~mermaid
sequenceDiagram
    actor U as 회원
    participant W as Next.js
    participant D as PostgreSQL
    participant T as 토스 테스트
    U->>W: 코트나 프로그램 선택
    W->>D: reserve
    D-->>W: 서버 가격, 주문 UUID, 10분 기한
    W-->>U: 주문서
    U->>T: 카드 테스트 인증
    T-->>W: 주문 UUID, 금액, 결제 키
    W->>D: 주문 소유권과 금액 확인, confirming 전환
    W->>T: 승인 요청 / 고정 멱등키
    T-->>W: 승인 거래 또는 실패
    W->>D: 검증한 결과 저장과 예약 확정 또는 만료
    U->>W: 예약 취소
    W->>D: 환불액 결정 및 저장
    W->>T: 승인 조회 및 전액·부분 취소
    W->>D: 검증한 취소 거래 저장 및 자리 반환
~~~

| 상황 | PostgreSQL 처리 |
| --- | --- |
| 두 회원이 같은 코트 예약 | 시설 공유 잠금 후 코트 행 잠금. 활성 예약에 GiST 배제 제약이 겹치는 시간 범위를 거절한다. |
| 프로그램 좌석 경합 | 코트와 프로그램을 잠근 뒤 활성 좌석을 계산한다. 회원·프로그램 활성 예약에 유일 인덱스가 적용된다. |
| 승인 진행 중 | 예약을 held로 유지하고 결제를 confirming으로 바꾼다. 조회 실패 시 재시도 및 정기 확인에서 복구를 시도한다. |
| 결제 시간 초과 | pending 홀드는 조회 결과에서 즉시 제외하고 다음 대관 트랜잭션에서 만료 상태를 반영한다. |
| 관리 변경 | 동일한 시설·코트 순서로 잠금을 잡고 기존 예약이나 프로그램이 충돌하면 변경을 거절한다. |
| 환불 | DB에서 환불액을 계산한 후 상태와 금액을 저장한다. 확인된 취소 거래를 저장하는 트랜잭션에서 예약도 취소한다. |

예약 상태는 held, confirmed, expired, cancelled다. 결제 상태는 pending, confirming, paid, failed, refunding, partially_refunded, refunded다. 미환급 시간대에는 예약이 취소되고 원결제는 paid로 남는다. 취소 재시도는 토스의 잔액과 취소 내역을 우선 확인한다.

관리자 권한은 사이트 세션과 시설별 역할에서 확인한다. 회원 조회는 RLS와 열 권한을 통과해야 한다. 결제 키와 원거래 키는 서버에 저장한다. 공개 관리자 체험은 현재 탭에만 가상 예약을 저장한다.

PWA 서비스 워커는 오프라인 안내 페이지를 캐시한다. 로그인, 가용성, 거래 응답은 항상 네트워크에서 확인한다.
