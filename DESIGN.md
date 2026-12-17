# COURTLY 디자인 시스템

따뜻한 크림 배경, 잉크 그린, 테라코타를 사용한다. 사진은 실내 라켓 코트의 재료와 공간을 보여준다. 제목은 단단한 고딕, 예약 시간과 수치는 탭룰러 숫자를 쓴다.

홈은 가상 시설 사진과 코트 가용성을, 예약은 날짜·시간·코트·금액을 가장 먼저 드러낸다. 오픈플레이와 레슨 목록에는 대상과 시간, 남은 자리, 참가비를 표시한다. 관리 화면은 날짜 필터와 예약 목록을 기준으로 구성한다. 오류·선택·완료 상태는 색과 텍스트를 함께 사용한다.

- 실내 코트 두 면과 대관·오픈플레이·레슨을 한 시설 소개에서 찾을 수 있는 구조를 참고했다. [SPOMOTIVE](https://www.spomotive.com/)
- 대관과 공개 모집을 별도 진입점으로 배치했다. [Playtomic](https://playerhelp.playtomic.com/hc/en-gb/articles/19831958258193-Private-Bookings-vs-Open-Matches)
- 날짜를 고른 뒤 가용한 재고를 확인한다. [Airbnb](https://www.airbnb.com/help/article/3593)
- 관리자 목록의 날짜·구역 필터 배치를 참고했다. [Linear](https://linear.app/docs/filters)
- 결제와 환불 금액, 상태를 함께 표시한다. [Stripe](https://docs.stripe.com/refunds)

내장 ImageGen으로 제작한 코트 사진은 public/assets/courtly-seongsu.webp에 있다. 프롬프트는 서울의 실내 테니스장, 녹색과 테라코타 바닥, 우측 창의 늦은 오후 채광, 금속 트러스, 베이스라인 시점, 인물과 로고 없는 파노라마 사진을 지정했다.
