# 작업 인계와 자동 재개

AccountFlow와 LumeraLab의 PowerShell 스크립트를 검토했다. COURTLY는 AccountFlow의 Windows 프로세스, 체크포인트, 이름 있는 뮤텍스와 단일 실행 claim을 사용한다. 대화의 상태는 HANDOFF.md와 Git 변경 상태로 보관한다. 실행 기록은 버전 관리에서 제외한 .resume에 남긴다.

~~~powershell
.\scripts\resume.ps1 -Mode Capture -Run shift-1 -Provider claude
.\scripts\resume.ps1 -Mode Start -Run shift-1
~~~

위 예시에서 Claude의 한도가 확인되면 Codex 후보로 인계한다. Codex 한도 시 Provider를 codex로 지정한다. 두 플랫폼에서 제한이 확인되면 BothLimited와 확인 가능한 CodexReset, ClaudeReset의 ISO 8601 시각을 전달한다. 두 값 중 확인 가능한 가장 이른 시각을 사용한다. 재시도는 한 run에서 한 번으로 제한하며, 시각 미확인·실행 실패·시간 초과는 기록하고 종료한다. 이 경로는 기존 구독 인증으로만 동작한다.

테스트는 Start의 Worker에 Mock 또는 Probe를 지정한다. Mock은 실제 AI 호출 없이 프로세스, 대기, 인계 선택과 재실행 방지를 시험한다. Probe는 지정한 프로바이더에 읽기 전용 확인 메시지를 1번 보낸다. .resume/<run>/stop 파일을 만들면 실행 중지 신호가 된다.

현재 데스크톱 Codex 대화의 서비스 제한 이벤트를 외부 PowerShell에 넘기는 자동 연결은 확인되지 않았다. 확인된 신호를 Capture로 넘긴 후의 재개와 데스크톱 대화 자체의 자동 재개를 구분한다. Windows 재시작은 실행 중인 독립 프로세스를 종료한다.

scripts/limit-event.ps1은 관리되는 CLI 실행에서 확인된 사용량 제한을 받을 수 있다. Codex는 공식 CLI의 차단된 한도 창과 리셋 시각을, Claude Code는 stream-json의 rejected 이벤트와 리셋 시각을 확인한다. StartWorker는 캡처 뒤 독립 프로세스를 시작한다. 테스트용 가짜 신호와 실제 제한에서의 자동 전환은 검증 보고서에서 구분한다.
