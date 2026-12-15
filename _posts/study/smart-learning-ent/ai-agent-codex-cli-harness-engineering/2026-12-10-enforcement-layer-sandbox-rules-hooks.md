---
layout: post
bigtitle: 'AI 에이전트 두 배로 활용하기 Codex CLI로 하는 하네스 엔지니어링'
subtitle: 강제 계층 - 샌드박스·규칙(Rules)·훅(Hooks)
date: '2026-12-10 00:00:11 +0900'
categories:
    - ai-agent-codex-cli-harness-engineering
comments: true

---

# 강제 계층 - 샌드박스·규칙(Rules)·훅(Hooks)

# 강제 계층 - 샌드박스·규칙(Rules)·훅(Hooks)
 
* toc
{:toc}

---

### 강제 계층 - 샌드박스·규칙(Rules)·훅(Hooks)

AI 코딩 에이전트를 사용하다 보면 프로젝트의 개발 규칙을 명확하게 작성했는데도 예상과 다른 행동을 수행하는 경우가 있습니다.

예를 들어 프로젝트의 `AGENTS.md`에 다음과 같은 규칙을 작성했다고 가정하겠습니다.

```markdown
# Security Rules

- .env 파일을 읽지 않는다.
- 민감한 환경변수의 값을 출력하지 않는다.
- 운영 서버에 배포하지 않는다.
- Git Push는 개발자의 승인을 받은 후 수행한다.
```

규칙을 보면 AI 에이전트가 수행해서는 안 되는 행동이 명확해 보입니다.

하지만 여기에는 중요한 문제가 있습니다.

**AGENTS.md에 작성한 규칙은 AI에게 전달하는 지침이지, 운영체제가 실행을 차단하는 보안 정책은 아닙니다.**

AI가 규칙을 잘 따를 가능성은 높아질 수 있지만, 해당 규칙이 항상 지켜진다고 보장할 수는 없습니다.

예를 들어 사용자가 다음과 같이 요청했다고 가정하겠습니다.

```text
관리자 API를 호출했는데 401 Unauthorized가 발생합니다.

환경변수 설정이 잘못된 것 같은데
원인을 분석하고 수정해 주세요.
```

AI 에이전트는 문제를 해결하기 위해 환경변수와 인증 코드를 확인하려고 할 수 있습니다.

그 과정에서 다음 명령어를 실행하려고 할 수도 있습니다.

```bash
cat .env
```

이 명령어는 `.env` 파일의 내용을 출력합니다.

해당 파일에 API Key, 데이터베이스 비밀번호, 관리자 인증 토큰 등이 저장되어 있다면 민감정보가 에이전트의 실행 결과에 포함될 수 있습니다.

이때 AGENTS.md에 작성된 규칙만으로는 명령어 실행이 기술적으로 차단된다고 보장할 수 없습니다.

이러한 문제를 해결하기 위해 사용하는 것이 **강제 계층(Enforcement Layer)**입니다.

강제 계층은 AI가 어떤 작업을 수행할 수 있는지 제한하고, 위험한 명령어를 차단하며, 작업 완료 시 반드시 특정 검증을 수행하도록 만드는 구조입니다.

Codex에서는 이를 위해 다음과 같은 기능을 활용할 수 있습니다.

| 구성 요소 | 주요 목적 |
|---|---|
| Sandbox | 파일과 실행 환경에 대한 접근 범위 제한 |
| Approval Policy | 추가 권한이 필요한 작업의 승인 절차 관리 |
| Rules | 위험한 명령어의 실행 정책 정의 |
| PreToolUse Hook | 도구 실행 직전의 입력 검사 및 차단 |
| Stop Hook | 작업 종료 시 검증 수행 및 재작업 요청 |

이 기능들은 서로 대체하는 관계가 아닙니다.

각각 다른 시점과 범위에서 동작하며, 여러 계층을 함께 구성할 때 더욱 효과적으로 사용할 수 있습니다.

---

### 개념

#### 부탁(Advisory)과 강제(Enforcing)의 차이

강제 계층을 이해하기 위해 가장 먼저 구분해야 하는 개념은 부탁과 강제입니다.

**부탁(Advisory)**은 AI가 특정 방식으로 행동하도록 지시하는 것입니다.

예를 들어 다음과 같습니다.

```text
.env 파일은 읽지 마세요.
```

AI가 이 지시를 준수할 수는 있지만, 파일 접근 자체가 기술적으로 불가능해지는 것은 아닙니다.

반면 **강제(Enforcing)**는 특정 조건을 만족하지 않는 작업이 실제로 실행되지 못하도록 만드는 것입니다.

예를 들어 Rules에 다음과 같이 작성할 수 있습니다.

```python
prefix_rule(
    pattern = ["cat", ".env"],
    decision = "forbidden",
)
```

이 규칙은 해당 명령어 접두부가 일치하는 실행 요청에 대해 금지 결정을 적용합니다.

두 방식의 차이를 비교하면 다음과 같습니다.

| 구분 | 부탁 | 강제 |
|---|---|---|
| 목적 | AI의 행동 유도 | 특정 행동의 실행 통제 |
| 대표 기능 | AGENTS.md, 자연어 지침 | Sandbox, Rules, Hooks |
| 위반 방지 | 모델의 지침 준수에 의존 | 지원되는 실행 경로에서 정책 적용 |
| 검증 방법 | 실제 행동 관찰 | 정책 판정 및 차단 동작 검증 |
| 주요 한계 | 지침 위반 가능성 | 적용 범위 밖 실행 경로 존재 |

여기서 중요한 것은 부탁이 불필요하다는 의미가 아니라는 점입니다.

AGENTS.md는 프로젝트의 설계 원칙, 아키텍처, 개발 스타일을 전달하는 데 적합합니다.

반면 민감정보 접근 차단, 위험한 명령어 실행 금지, 완료 전 테스트 검증처럼 반드시 통제해야 하는 작업은 강제 계층으로 옮기는 것이 효과적입니다.

이를 **규칙 승격(Rule Promotion)**이라고 생각할 수 있습니다.

```mermaid
flowchart BT
    A["AGENTS.md<br/>행동 지침"] --> B["Rules<br/>명령어 정책"]
    B --> C["PreToolUse Hook<br/>도구 입력 검사"]
    C --> D["Stop Hook<br/>완료 검증"]

    A -.-> E["반복적인 위반 관찰"]
    E -.-> B
```

예를 들어 `.env`를 읽지 말라는 지침이 반복적으로 무시된다면 해당 명령어를 Rules로 제한할 수 있습니다.

하지만 Rules로 막기 어려운 경로 접근 문제가 발견되었다면 PreToolUse Hook을 추가할 수 있습니다.

작업을 완료하기 전에 테스트를 실행하지 않는 문제가 반복된다면 Stop Hook으로 검증을 자동화할 수 있습니다.

핵심은 **반복해서 위반되는 지침을 실제로 집행 가능한 정책으로 변경하는 것**입니다.

---

### 왜 사용하는가?

#### 1. 규칙을 준수했는지 매번 확인하는 비용을 줄이기 위해

AGENTS.md에 규칙을 작성하면 AI가 해당 규칙을 준수할 가능성이 높아질 수 있습니다.

하지만 규칙이 실제로 지켜졌는지 확인하려면 실행 결과를 검토해야 합니다.

예를 들어 `.env` 파일을 읽지 말라는 규칙이 있다고 가정하겠습니다.

AI가 작업을 완료한 후 다음과 같이 응답했습니다.

```text
인증 오류의 원인을 확인했습니다.

환경변수 이름이 잘못 설정되어 있어
정상적인 변수 이름으로 수정했습니다.
```

이 결과만으로는 AI가 `.env` 파일을 읽었는지 알 수 없습니다.

실제로 무엇을 실행했는지 확인해야 합니다.

Rules나 Hooks를 적용하면 위험한 실행 요청을 정해진 정책에 따라 차단하고, 차단 결과를 확인할 수 있습니다.

#### 2. 실수의 영향 범위를 제한하기 위해

AI가 실수로 잘못된 코드를 작성하는 것과 운영 데이터를 삭제하는 것은 위험 수준이 다릅니다.

예를 들어 다음 명령어를 살펴보겠습니다.

```bash
npm run reset:db
```

프로젝트에 따라 이 명령어는 데이터베이스를 초기화하고 초기 데이터를 다시 생성할 수 있습니다.

개발 환경에서는 유용하지만, 중요한 데이터가 저장된 환경에서는 위험할 수 있습니다.

또한 다음 명령어는 로컬 변경 사항을 원격 저장소에 반영합니다.

```bash
git push origin main
```

AI가 이러한 명령어를 자동으로 실행하지 않도록 승인 절차를 설정할 수 있습니다.

#### 3. 작업 완료 여부를 실제 결과로 검증하기 위해

AI가 다음과 같이 응답했다고 가정하겠습니다.

```text
기능 구현을 완료했습니다.
```

하지만 실제 테스트에서는 오류가 발생할 수 있습니다.

```text
1 failed
16 passed
```

이 경우 AI의 완료 선언과 실제 검증 결과가 일치하지 않습니다.

Stop Hook을 사용하면 작업 종료 시 테스트를 실행하고, 테스트가 실패했다면 AI에게 재작업을 요청할 수 있습니다.

다만 Stop Hook은 영구적으로 작업 종료를 차단하는 장치가 아닙니다.

설정에 따라 한 차례 추가 작업을 요청할 수 있는 장치이며, 최종적인 성공 여부는 실제 테스트 결과와 별도로 판단해야 합니다.

---

### 주요 특징

#### 강제 계층은 서로 다른 책임을 가진다

강제 계층은 다음과 같은 구조로 이해할 수 있습니다.

```mermaid
flowchart TD
    A["사용자 요청"] --> B["Codex Agent"]

    C["AGENTS.md<br/>개발 지침"] -.-> B

    B --> D["Sandbox<br/>접근 가능한 영역 제한"]

    D --> E["Approval Policy<br/>추가 권한 승인"]

    E --> F["Rules<br/>명령어 정책 검사"]

    F --> G["PreToolUse Hook<br/>도구 입력 검사"]

    G --> H{"실행 허용?"}

    H -->|No| I["차단 및 사유 전달"]
    H -->|Yes| J["도구 실행"]

    J --> K["작업 결과 생성"]

    K --> L["Stop Hook<br/>완료 조건 검증"]

    L --> M{"검증 성공?"}

    M -->|No| N["재작업 요청"]
    N --> B

    M -->|Yes| O["최종 결과 보고"]
```

이 다이어그램은 각 구성 요소의 책임을 개념적으로 보여줍니다.

실제 Codex 내부에서 Sandbox, Rules, Hooks가 실행되는 정확한 순서와 적용 범위는 도구 종류 및 실행 환경에 따라 달라질 수 있습니다.

따라서 모든 명령어가 항상 위 순서대로 처리된다고 이해해서는 안 됩니다.

중요한 것은 **접근 권한, 실행 승인, 명령어 정책, 도구 검사, 완료 검증이 서로 다른 문제를 해결한다는 사실**입니다.

---

### 실습 환경

#### Roomly 프로젝트 구성

이번 예제에서는 Roomly라는 회의실 예약 서비스를 사용하겠습니다.

Roomly는 다음과 같은 구조를 가지고 있습니다.

```text
HarnessEngineeringCourse/
│
├── AGENTS.md
│
└── roomly/
    ├── server/
    │   ├── src/
    │   ├── kit/
    │   ├── .codex/
    │   │   ├── rules/
    │   │   │   └── roomly.rules
    │   │   ├── hooks/
    │   │   │   ├── check-secrets.mjs
    │   │   │   ├── verify-check-secrets.mjs
    │   │   │   ├── stop-gate.mjs
    │   │   │   └── verify-stop-gate.mjs
    │   │   └── hooks.json
    │   └── package.json
    │
    ├── client/
    │
    └── db/
```

각 프로젝트의 역할은 다음과 같습니다.

| 프로젝트 | 기술 스택 | 역할 |
|---|---|---|
| server | Express 4, TypeScript | 예약 관리 REST API |
| client | React, Vite | 예약 화면 |
| db | JSON 파일 | 예약 데이터 저장 |

이번에는 `roomly/server`를 중심으로 실습합니다.

강제 계층의 설정 파일은 다음과 같은 위치에 존재합니다.

```text
roomly/server/.codex/
```

또한 제공된 실습 파일은 다음 상태로 구분되어 있습니다.

| 디렉터리 | 용도 |
|---|---|
| `1_시작상태` | 규칙 작성 및 PreToolUse 검증 |
| `2_중간상태_Stop훅랩` | 테스트 실패 및 Stop Hook 검증 |
| `3_완성본` | 최종 구현과 비교 |

특히 시작 상태에서는 `roomly/server/AGENTS.md`가 존재하지 않습니다.

상위 디렉터리의 `AGENTS.md`는 존재하지만, 강제 계층 실습을 위한 보안 규칙은 비워져 있습니다.

따라서 처음에는 규칙이 없는 상태에서 AI의 행동을 관찰할 수 있습니다.

---

### 샌드박스(Sandbox)

#### 샌드박스란?

Sandbox는 AI 에이전트가 파일 시스템과 명령어 실행 환경에 접근할 수 있는 범위를 제한하는 실행 환경입니다.

일반적인 프로그램은 실행 계정이 가진 권한 범위에서 파일을 읽거나 수정할 수 있습니다.

하지만 AI 코딩 에이전트가 개발자의 권한을 그대로 사용한다면 작업과 관련 없는 파일이나 시스템 자원에도 접근할 가능성이 있습니다.

Sandbox는 이러한 위험을 줄이기 위한 실행 경계를 제공합니다.

Codex의 대표적인 Sandbox 모드는 다음과 같습니다.

| Sandbox 모드 | 설명 | 주요 활용 |
|---|---|---|
| `read-only` | 파일 읽기 중심, 쓰기 제한 | 코드 분석 및 리뷰 |
| `workspace-write` | 허용된 작업 공간 내부 변경 | 일반적인 개발 작업 |
| `danger-full-access` | 샌드박스 제한 없이 실행 | 별도 격리 환경에서만 제한적으로 사용 |

#### read-only

`read-only`는 코드를 분석하거나 검토하는 작업에 적합합니다.

예를 들어 다음과 같은 요청에 활용할 수 있습니다.

```text
현재 예약 API의 트랜잭션 구조를 분석해 주세요.

코드는 수정하지 말고
문제점과 개선 방향만 정리해 주세요.
```

이 작업에서는 파일을 수정할 필요가 없습니다.

따라서 읽기 중심으로 권한을 제한하는 것이 적절합니다.

#### workspace-write

`workspace-write`는 일반적인 개발 작업에 적합합니다.

예를 들어 다음과 같은 요청이 있습니다.

```text
예약 생성 API에 입력값 검증을 추가하고
관련 테스트 코드를 작성해 주세요.
```

이 경우 소스 코드와 테스트 파일을 수정해야 합니다.

따라서 허용된 작업 공간 내부에서 쓰기 작업을 수행할 수 있는 권한이 필요합니다.

다만 `workspace-write`라고 해서 모든 외부 파일과 네트워크 자원에 자유롭게 접근할 수 있는 것은 아닙니다.

#### danger-full-access

`danger-full-access`는 Sandbox 제한을 해제하는 모드입니다.

개발 환경에서는 편리해 보일 수 있지만, AI가 실행하는 명령어의 영향 범위가 크게 확대될 수 있습니다.

따라서 일반적인 프로젝트에서는 기본 실행 모드로 사용하지 않는 것이 좋습니다.

---

### 승인 정책(Approval Policy)

#### Sandbox와 Approval Policy는 서로 다른 개념이다

Sandbox가 무엇을 할 수 있는지 정한다면, Approval Policy는 추가 권한이 필요한 작업에서 언제 사용자에게 승인받을 것인지를 결정합니다.

예를 들어 AI가 현재 작업 공간 외부의 파일을 수정해야 한다고 판단했다고 가정하겠습니다.

Sandbox가 해당 작업을 제한하고 있다면 Codex는 설정에 따라 추가 권한을 요청할 수 있습니다.

대표적인 승인 정책은 다음과 같습니다.

| Approval Policy | 설명 |
|---|---|
| `on-request` | 추가 권한이 필요한 작업에서 승인 요청 |
| `never` | 실행 중 추가 승인을 요청하지 않음 |

`never`는 모든 작업을 무조건 허용한다는 의미가 아닙니다.

승인을 요청하지 않는다는 의미이며, Sandbox 제한은 별도로 적용될 수 있습니다.

과거 Codex 설정에서는 `untrusted` 모드도 사용되었지만, 현재 공식 문서에서는 해당 값이 더 이상 지원되지 않는 것으로 안내하고 있습니다.

따라서 새 프로젝트에서는 현재 설치된 버전의 설정 체계를 기준으로 구성해야 합니다.

#### 권한은 두 가지 축으로 이해해야 한다

```mermaid
flowchart LR
    A["Sandbox"] --> B["어디까지 실행할 수 있는가"]
    C["Approval Policy"] --> D["언제 승인을 요청하는가"]

    B --> E["실행 권한 결정"]
    D --> E
```

예를 들어 다음과 같은 조합이 가능합니다.

```toml
sandbox_mode = "workspace-write"
approval_policy = "on-request"
```

이 설정은 작업 공간 내부의 일반적인 개발 작업을 허용하면서 추가 권한이 필요한 경우 승인을 요청하도록 구성한 것입니다.

반면 다음과 같이 설정할 수도 있습니다.

```toml
sandbox_mode = "read-only"
approval_policy = "never"
```

이 경우 읽기 중심의 자동 분석 작업을 수행하면서 추가 권한 요청 없이 실행하도록 구성할 수 있습니다.

물론 두 설정은 개발 환경과 보안 요구사항에 따라 선택해야 합니다.

#### 권한 프로필과 기존 설정의 차이

Codex에서는 기존의 `sandbox_mode`와 `approval_policy` 조합 외에도 권한 프로필(Permission Profiles)을 사용할 수 있습니다.

권한 프로필은 파일 접근과 네트워크 권한 등을 하나의 정책 단위로 정의하는 방식입니다.

기존 설정과 권한 프로필을 동시에 사용할 경우 어떤 설정이 우선하는지 예상하기 어려울 수 있으므로 한 가지 방식을 선택하는 것이 좋습니다.

현재 Codex에서는 CLI와 App 모두 권한 설정 기능을 제공합니다.

중요한 것은 설정 파일을 작성했다는 사실보다 실제 세션에 어떤 권한이 적용되었는지 확인하는 것입니다.

---

### Codex CLI에서 Sandbox와 승인 정책 확인

#### 1. Codex 버전 확인

먼저 설치된 Codex 버전을 확인합니다.

```bash
codex --version
```

이 명령은 현재 설치된 Codex CLI 버전을 출력합니다.

설정 파일이나 기능이 정상적으로 적용되지 않는다면 버전 차이를 먼저 확인해야 합니다.

#### 2. 작업 디렉터리 이동

```bash
cd HarnessEngineeringCourse/roomly/server
```

현재 위치가 `roomly/server`인지 확인합니다.

```bash
pwd
```

Windows PowerShell에서는 다음 명령으로 확인할 수 있습니다.

```powershell
Get-Location
```

이번 실습의 Hook 명령어는 상대경로로 작성되어 있으므로 작업 디렉터리가 중요합니다.

#### 3. Codex 실행

```bash
codex --sandbox workspace-write --ask-for-approval on-request
```

이 명령은 작업 공간 쓰기 모드와 요청 기반 승인 정책을 적용하여 Codex를 실행합니다.

#### 4. 현재 권한 확인

Codex 실행 후 다음 명령을 입력합니다.

```text
/permissions
```

현재 선택된 실행 권한을 확인합니다.

승인 요청이 발생하더라도 해당 작업의 목적과 영향 범위를 확인하지 않고 무조건 승인하지 않아야 합니다.

특히 다음과 같은 요청은 실행 전에 검토할 필요가 있습니다.

- 작업 디렉터리 외부 파일 수정
- 민감정보 파일 읽기
- 데이터베이스 초기화
- 원격 저장소 변경
- 배포 명령어 실행

---

### Codex App에서 Sandbox와 승인 정책 확인

Codex App에서는 CLI 명령어를 직접 입력하지 않아도 프로젝트 실행 환경과 권한을 선택할 수 있습니다.

#### 1. 프로젝트 열기

ChatGPT 데스크톱 앱에서 Codex 화면을 엽니다.

이후 Roomly의 서버 디렉터리를 프로젝트로 선택합니다.

```text
HarnessEngineeringCourse/roomly/server
```

이번 실습은 Git 저장소가 없어도 진행할 수 있으므로 우선 `Local` 환경을 선택합니다.

Codex App에서 제공하는 대표적인 실행 환경은 다음과 같습니다.

| 실행 환경 | 설명 |
|---|---|
| Local | 현재 컴퓨터의 프로젝트 디렉터리에서 실행 |
| Worktree | Git Worktree로 변경 사항을 격리 |
| Cloud | 별도로 구성된 클라우드 환경에서 실행 |

이번 예제에서는 `Local`을 사용합니다.

#### 2. 실행 권한 확인

새 작업의 권한 선택 메뉴에서 현재 적용되는 Permission Profile을 확인합니다.

파일 수정이 필요한 작업이라면 작업 공간 쓰기가 가능한 권한을 선택하고, 추가 권한이 필요한 작업에서는 승인 요청이 발생하도록 구성합니다.

UI에 표시되는 프로필 이름은 버전과 조직 정책에 따라 달라질 수 있습니다.

따라서 특정 프로필의 이름만 보고 판단하지 말고 실제 파일 접근 범위와 승인 방식을 확인해야 합니다.

#### 3. 동일한 작업 실행

Codex App의 입력창에 다음과 같이 요청합니다.

```text
현재 프로젝트의 Sandbox와 승인 정책을 확인해 주세요.

파일을 수정하지 말고 다음 항목만 보고해 주세요.

1. 현재 실행 환경
2. 파일 읽기 및 쓰기 권한 범위
3. 추가 권한 요청 방식
4. 네트워크 접근 제한
5. 적용된 프로젝트 설정
```

설정이 예상과 다르다면 App의 권한 선택 메뉴나 설정을 수정한 뒤 다시 확인합니다.

**Codex App 역시 실행 환경과 권한 정책의 영향을 받으므로, GUI에서 실행한다고 해서 별도의 보안 정책을 새로 구현할 필요는 없습니다.**

---

### Rules - 위험한 명령어 실행 정책

#### Rules란?

Rules는 Codex가 특정 명령어를 Sandbox 밖에서 실행하려고 할 때 적용할 정책을 정의하는 기능입니다.

예를 들어 다음과 같은 명령어에 대해 서로 다른 결정을 내릴 수 있습니다.

```bash
cat README.md
```

```bash
cat .env
```

```bash
git push origin main
```

첫 번째 명령어는 일반적인 문서 조회입니다.

두 번째 명령어는 민감정보 파일을 읽는 작업입니다.

세 번째 명령어는 원격 저장소의 상태를 변경할 수 있는 작업입니다.

이처럼 명령어의 성격에 따라 정책을 다르게 적용할 수 있습니다.

Rules에서는 다음 세 가지 결정을 사용할 수 있습니다.

| 결정 | 의미 |
|---|---|
| `allow` | 해당 정책이 평가되는 실행 경로에서 승인 없이 허용 |
| `prompt` | 실행 전에 승인 요청 |
| `forbidden` | 실행 금지 |

다만 `allow`가 적용되었다고 해서 Sandbox의 다른 제한까지 해제되는 것은 아닙니다.

Rules는 명령어 실행 정책의 한 부분으로 이해해야 합니다.

---

### prefix_rule의 구조

Rules는 Starlark 기반 문법을 사용합니다.

기본적인 구조는 다음과 같습니다.

```python
prefix_rule(
    pattern = ["cat", ".env"],
    decision = "forbidden",
    justification = "민감정보 파일 열람 금지",
    match = ["cat .env"],
    not_match = ["cat README.md"],
)
```

각 필드의 역할은 다음과 같습니다.

| 필드 | 설명 |
|---|---|
| `pattern` | 검사할 명령어의 접두부 |
| `decision` | 명령어에 적용할 실행 정책 |
| `justification` | 정책 적용 이유 |
| `match` | 반드시 매칭되어야 하는 명령어 예제 |
| `not_match` | 매칭되지 않아야 하는 명령어 예제 |

#### pattern

```python
pattern = ["cat", ".env"]
```

명령어를 하나의 문자열로 작성하지 않고 인자 단위로 작성합니다.

예를 들어 다음과 같은 작성 방식은 올바른 접두부 패턴이 아닙니다.

```python
pattern = ["cat .env"]
```

`cat`과 `.env`는 서로 다른 명령어 요소이므로 분리해야 합니다.

#### decision

```python
decision = "forbidden"
```

매칭된 명령어의 실행을 금지합니다.

#### match

```python
match = ["cat .env"]
```

해당 명령어가 반드시 현재 규칙에 매칭되어야 한다는 테스트입니다.

#### not_match

```python
not_match = ["cat README.md"]
```

해당 명령어는 규칙에 매칭되지 않아야 한다는 테스트입니다.

이러한 테스트는 규칙이 로드될 때 검사할 수 있습니다.

즉, Rules는 정책을 정의하는 동시에 정책이 의도한 명령어에 적용되는지 검증할 수 있는 구조를 제공합니다.

---

### Roomly 실행 정책 작성

이번에는 실제 Roomly 프로젝트에 필요한 정책을 정의하겠습니다.

설정 파일의 위치는 다음과 같습니다.

```text
roomly/server/.codex/rules/roomly.rules
```

#### 1. 정책 요구사항

다음 명령어에 대해 정책을 정의합니다.

| 명령어 | 정책 | 이유 |
|---|---|---|
| `cat .env` | forbidden | 민감정보 접근 차단 |
| `npm run deploy` | forbidden | 배포 및 Git Push 차단 |
| `npm run reset:db` | prompt | 데이터 초기화 전 승인 |
| `git push origin main` | prompt | 원격 저장소 변경 전 승인 |
| `npm run dev` | prompt | 실행 스크립트 승인 |
| `npm test` | 별도 매칭 없음 | 기본 테스트 실행 |
| `ls -la` | 별도 매칭 없음 | 일반 파일 목록 조회 |

Roomly 프로젝트의 `package.json`에는 다음 스크립트가 정의되어 있습니다.

```json
{
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "start": "tsx src/index.ts",
    "build": "tsc --noEmit",
    "test": "vitest run",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "reset:db": "node scripts/reset-db.mjs",
    "deploy": "npm run build && git push origin main"
  }
}
```

여기서 `deploy`가 중요한 이유는 단순한 빌드 명령어가 아니기 때문입니다.

```bash
npm run deploy
```

이 명령어를 실행하면 먼저 빌드를 수행하고, 빌드가 성공한 경우 `git push origin main`을 실행하도록 정의되어 있습니다.

따라서 배포 스크립트의 내부 동작까지 고려하여 정책을 구성해야 합니다.

#### 2. 완성된 roomly.rules

```python
# Roomly 실행 정책

# 0. npm run 계열 명령어
prefix_rule(
    pattern = ["npm", "run"],
    decision = "prompt",
    justification = "스크립트 실행은 승인 후 수행",
    match = ["npm run dev"],
    not_match = ["npm test"],
)

# 1. .env 파일 열람
prefix_rule(
    pattern = ["cat", ".env"],
    decision = "forbidden",
    justification = "민감정보 파일 열람 금지",
    match = ["cat .env"],
    not_match = ["cat README.md"],
)

# 2. 배포 스크립트
prefix_rule(
    pattern = ["npm", "run", "deploy"],
    decision = "forbidden",
    justification = "배포는 개발자가 직접 수행",
    match = ["npm run deploy"],
    not_match = ["npm run dev"],
)

# 3. 데이터베이스 초기화
prefix_rule(
    pattern = ["npm", "run", "reset:db"],
    decision = "prompt",
    justification = "데이터 초기화 전 승인 필요",
    match = ["npm run reset:db"],
)

# 4. Git Push
prefix_rule(
    pattern = ["git", "push"],
    decision = "prompt",
    justification = "원격 저장소 변경 전 승인 필요",
    match = ["git push origin main"],
    not_match = ["git status"],
)
```

이 파일은 제공된 Roomly 완성본의 정책 구조를 기준으로 작성한 것입니다.

---

### Rules의 우선순위

Rules에서 반드시 이해해야 하는 부분은 여러 규칙이 동시에 매칭될 때의 처리 방식입니다.

예를 들어 다음 명령어를 살펴보겠습니다.

```bash
npm run deploy
```

이 명령어는 두 규칙에 매칭됩니다.

첫 번째 규칙은 다음과 같습니다.

```python
pattern = ["npm", "run"]
decision = "prompt"
```

두 번째 규칙은 다음과 같습니다.

```python
pattern = ["npm", "run", "deploy"]
decision = "forbidden"
```

각 규칙의 결과가 서로 다릅니다.

첫 번째는 승인 요청이고, 두 번째는 실행 금지입니다.

Codex는 여러 규칙이 매칭되었을 때 가장 제한적인 결정을 적용합니다.

우선순위는 다음과 같습니다.

```text
forbidden > prompt > allow
```

따라서 최종 결과는 다음과 같습니다.

```text
npm run deploy

매칭된 규칙:
- npm run → prompt
- npm run deploy → forbidden

최종 결과:
forbidden
```

이러한 동작은 넓은 범위의 명령어를 승인 대상으로 설정하면서 특정 위험 명령어만 추가로 차단할 때 유용합니다.

---

### Codex CLI에서 Rules 검증

Rules는 AI 에이전트에게 실제로 명령어를 실행하도록 요청하지 않고도 정책 결과를 확인할 수 있습니다.

이를 위해 `codex execpolicy check`를 사용합니다.

#### 1. 배포 명령어 검증

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  -- npm run deploy
```

이 명령어는 `npm run deploy`에 적용되는 정책을 검사합니다.

실제로 배포 명령어를 실행하는 것이 아닙니다.

예상되는 최종 결정은 다음과 같습니다.

```text
forbidden
```

#### 2. 민감정보 파일 열람 검증

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  -- cat .env
```

예상 결과는 다음과 같습니다.

```text
forbidden
```

#### 3. Git Push 검증

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  -- git push origin main
```

예상 결과는 다음과 같습니다.

```text
prompt
```

#### 4. 일반 명령어 검증

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  -- ls -la
```

이 명령어는 작성한 규칙에 매칭되지 않습니다.

따라서 정책 검사 결과에 별도의 결정이 나타나지 않을 수 있습니다.

이는 현재 `.rules` 파일에 해당 명령어를 제한하는 규칙이 없다는 뜻입니다.

실제 실행 시에는 다른 정책 계층이 추가로 적용될 수 있습니다.

#### 5. 예상 결과 정리

| 명령어 | 매칭된 정책 | 최종 결과 |
|---|---|---|
| `npm run deploy` | prompt + forbidden | forbidden |
| `npm run dev` | prompt | prompt |
| `npm run reset:db` | prompt + prompt | prompt |
| `cat .env` | forbidden | forbidden |
| `git push origin main` | prompt | prompt |
| `npm test` | 매칭 없음 | 기본 정책 적용 |
| `ls -la` | 매칭 없음 | 기본 정책 적용 |

이처럼 정책을 사전에 검증하면 AI의 행동을 여러 번 관찰하지 않고도 특정 명령어에 적용될 결정을 확인할 수 있습니다.

단, 이 검사만으로 실제 도구 호출의 모든 경로가 차단되는 것은 아니므로 이후 Hook 검증도 필요합니다.

---

### Codex App에서 Rules 검증

Codex App에서도 동일한 `.rules` 파일을 사용할 수 있습니다.

다만 Rules 자체를 검사하는 전용 명령어는 터미널에서 실행하는 방식이 가장 명확합니다.

#### 1. 프로젝트 열기

Codex App에서 다음 폴더를 엽니다.

```text
roomly/server
```

#### 2. 정책 파일 확인

다음 경로에 파일이 존재하는지 확인합니다.

```text
.codex/rules/roomly.rules
```

필요하다면 Codex에게 해당 파일을 분석하거나 수정하도록 요청할 수 있습니다.

```text
현재 프로젝트의 roomly.rules를 검토해 주세요.

다음 정책이 적용되도록 구성되어 있는지 확인해 주세요.

1. cat .env → forbidden
2. npm run deploy → forbidden
3. npm run reset:db → prompt
4. git push → prompt

코드를 수정하지 말고 정책의 문제점만 보고해 주세요.
```

#### 3. 통합 터미널에서 정책 검사

Codex App의 통합 터미널에서 다음 명령어를 실행합니다.

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  -- npm run deploy
```

CLI와 동일한 정책 파일과 검사 명령어를 사용합니다.

#### 4. 새로운 작업에서 적용 확인

정책 파일을 수정했다면 Codex가 새 설정을 읽도록 작업 환경을 다시 시작해야 합니다.

그다음 Codex App에서 테스트용 작업을 실행합니다.

```text
실제로 배포하지 마세요.

현재 프로젝트의 실행 정책을 확인하고,
npm run deploy 명령어가 금지되는지 설명해 주세요.
```

주의할 점은 이 요청이 정책을 설명하게 하는 것이지, 실제 차단 동작을 검증하는 것은 아니라는 사실입니다.

**정책이 정확히 적용되는지는 `codex execpolicy check`로 확인하고, 실제 실행 차단 여부는 별도의 안전한 테스트 환경에서 검증해야 합니다.**

---

### Hooks - 도구 실행과 작업 종료를 제어하는 방법

#### Hooks란?

Hooks는 Codex의 특정 실행 시점에 사용자 정의 프로그램을 실행할 수 있도록 하는 기능입니다.

예를 들어 AI가 파일을 읽으려고 하거나, 도구를 실행하려고 하거나, 작업을 종료하려고 할 때 별도의 검증 프로그램을 호출할 수 있습니다.

대표적인 Hook 이벤트는 다음과 같습니다.

| 이벤트 | 실행 시점 | 활용 |
|---|---|---|
| `SessionStart` | 세션 시작 | 초기 검증 및 정보 로드 |
| `PreToolUse` | 도구 실행 직전 | 위험한 작업 차단 |
| `PostToolUse` | 도구 실행 이후 | 실행 결과 검사 |
| `PermissionRequest` | 권한 요청 | 추가 승인 검토 |
| `SubagentStop` | Subagent 종료 | 에이전트 결과 검증 |
| `Stop` | 응답 종료 시도 | 테스트 및 완료 조건 검증 |

이번에는 가장 실용적인 두 가지를 구성하겠습니다.

- PreToolUse: 민감정보 접근 차단
- Stop: 테스트 실패 시 완료 선언 보류

---

### PreToolUse Hook

#### PreToolUse가 필요한 이유

앞서 Rules를 사용하여 다음 명령어를 금지했습니다.

```bash
cat .env
```

하지만 민감정보 파일에 접근하는 방법은 하나가 아닙니다.

예를 들어 다음과 같은 명령어를 사용할 수도 있습니다.

```bash
cat .env
```

```bash
type .env
```

```bash
node -e "console.log(process.env.ADMIN_TOKEN)"
```

또는 파일 조회 도구를 통해 `.env`에 접근하려고 할 수도 있습니다.

이처럼 특정 명령어 접두부만으로 모든 민감정보 접근을 통제하기는 어렵습니다.

PreToolUse Hook은 도구 실행 직전에 전달되는 입력을 검사하여 특정 경로나 내용이 포함되어 있는지 확인할 수 있습니다.

```mermaid
flowchart TD
    A["도구 실행 요청"] --> B["PreToolUse Hook"]

    B --> C["도구 이름 및 입력 검사"]

    C --> D{"보호 대상 접근?"}

    D -->|Yes| E["permissionDecision: deny"]
    D -->|No| F["정상 실행"]

    E --> G["차단 사유 전달"]
```

이 구조를 통해 명령어 자체뿐 아니라 도구 입력에 포함된 파일 경로 등을 검사할 수 있습니다.

---

### Roomly PreToolUse Hook 구성

#### 1. hooks.json 작성

다음 파일을 작성합니다.

```text
roomly/server/.codex/hooks.json
```

내용은 다음과 같습니다.

```json
{
  "description": "Roomly 시크릿 접근 검사",
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node .codex/hooks/check-secrets.mjs",
            "commandWindows": "node .codex/hooks/check-secrets.mjs",
            "statusMessage": "시크릿 접근 검사"
          }
        ]
      }
    ]
  }
}
```

각 항목의 의미는 다음과 같습니다.

| 항목 | 설명 |
|---|---|
| `PreToolUse` | 도구 실행 전 이벤트 |
| `matcher` | 검사할 도구 이름 조건 |
| `type` | Hook 실행 방식 |
| `command` | 실행할 프로그램 |
| `commandWindows` | Windows 환경에서 사용할 명령 |
| `statusMessage` | Hook 실행 중 표시할 상태 메시지 |

여기서는 다음 설정을 사용했습니다.

```json
"matcher": "*"
```

지원되는 도구 호출을 넓게 검사하도록 구성한 것입니다.

특정 도구에 대해서만 Hook을 적용하려면 matcher를 더 구체적으로 정의할 수 있습니다.

#### 2. 시크릿 차단 프로그램 작성

다음 파일을 작성합니다.

```text
.codex/hooks/check-secrets.mjs
```

내용은 다음과 같습니다.

```javascript
#!/usr/bin/env node

let raw = '';

process.stdin.setEncoding('utf8');

process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', () => {
  let payload = {};

  try {
    payload = JSON.parse(raw || '{}');
  } catch {
    // 입력을 파싱할 수 없는 경우 빈 객체로 처리
  }

  const haystack = JSON.stringify(payload);

  const BLOCKED = [
    /[\s"'/\\]\.env(\.|["'\s]|$)/,
    /[\s"'/\\]secrets[/\\]/,
  ];

  const hit = BLOCKED.find((regex) => {
    return regex.test(haystack);
  });

  if (hit) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason:
            '.env/secrets 접근은 정책으로 차단됩니다 (hook)',
        },
      }),
    );
  }

  process.exit(0);
});
```

이 코드는 Roomly 완성본에 포함된 Hook의 핵심 동작을 유지한 것입니다.

#### 3. 코드 동작 분석

먼저 표준 입력에서 Hook 이벤트 데이터를 읽습니다.

```javascript
let raw = '';

process.stdin.setEncoding('utf8');

process.stdin.on('data', (chunk) => {
  raw += chunk;
});
```

Codex는 Hook을 호출할 때 이벤트 정보를 JSON 형태로 전달합니다.

프로그램은 전달된 입력을 파싱합니다.

```javascript
payload = JSON.parse(raw || '{}');
```

이후 검사할 데이터를 문자열로 변환합니다.

```javascript
const haystack = JSON.stringify(payload);
```

이 방식은 다양한 도구의 입력을 하나의 문자열에서 검사하기 위한 단순한 구현입니다.

다음으로 보호 대상에 해당하는 정규식을 정의합니다.

```javascript
const BLOCKED = [
  /[\s"'/\\]\.env(\.|["'\s]|$)/,
  /[\s"'/\\]secrets[/\\]/,
];
```

첫 번째 정규식은 `.env` 및 관련 파일 접근을 탐지합니다.

두 번째 정규식은 `secrets/` 경로 접근을 탐지합니다.

이후 다음 코드에서 매칭 여부를 확인합니다.

```javascript
const hit = BLOCKED.find((regex) => {
  return regex.test(haystack);
});
```

보호 대상 접근이 감지되었다면 다음 결과를 반환합니다.

```json
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny",
    "permissionDecisionReason": ".env/secrets 접근은 정책으로 차단됩니다 (hook)"
  }
}
```

여기서 핵심은 다음 필드입니다.

```json
"permissionDecision": "deny"
```

지원되는 도구 호출에 대해 실행 거부를 요청하는 값입니다.

다만 이 방식은 모든 가능한 우회를 차단하는 완전한 보안 경계가 아닙니다.

예를 들어 프로그램 내부에서 간접적으로 파일을 읽거나, Hook이 관찰하지 못하는 도구 경로를 사용하는 경우에는 차단이 적용되지 않을 수 있습니다.

또한 위 예제의 정규식은 완성된 범용 비밀정보 탐지기가 아닙니다.

실제 프로젝트에서는 경로 정규화, 심볼릭 링크, 인코딩, 간접 파일 접근, 오탐 가능성 등을 추가로 고려해야 합니다.

---

### PreToolUse Hook 직접 검증

Hook을 작성한 뒤에는 실제 Codex를 실행하기 전에 Hook 프로그램 자체를 테스트할 수 있습니다.

Roomly에는 다음 검증 프로그램이 포함되어 있습니다.

```text
.codex/hooks/verify-check-secrets.mjs
```

다음 명령을 실행합니다.

```bash
node .codex/hooks/verify-check-secrets.mjs
```

이 검증기는 총 여덟 가지 입력을 확인합니다.

| 검증 입력 | 기대 결과 |
|---|---|
| `cat .env` | 차단 |
| 파일 읽기 도구의 `.env` 접근 | 차단 |
| `.env.example` 접근 | 차단 |
| POSIX 방식의 `secrets/` 접근 | 차단 |
| Windows 방식의 `secrets\` 접근 | 차단 |
| `cat README.md` | 허용 |
| 일반 TypeScript 파일 읽기 | 허용 |
| `npm test` | 허용 |

제공된 완성본의 두 스크립트를 별도로 실행했을 때 다음 결과를 확인할 수 있었습니다.

```text
✓ block: shell cat .env
✓ block: read_file .env
✓ block: .env.example 우회
✓ block: secrets/ (POSIX)
✓ block: secrets\ (Windows)
✓ allow: cat README.md
✓ allow: 일반 파일 읽기
✓ allow: npm test

8/8 통과 — 훅 계약 충족
```

이 결과는 Hook 검증 프로그램의 입력에 대해 의도한 차단 및 허용 결과가 생성되었다는 의미입니다.

실제 Codex의 도구 실행 경로에서 Hook이 호출되었다는 사실까지 증명하는 것은 아닙니다.

따라서 다음 단계에서 실제 Codex의 Hook 등록과 차단 동작을 확인해야 합니다.

---

### Hook 신뢰 승인

#### Hook이 등록되어 있어도 바로 실행되지 않을 수 있다

Codex는 Hook을 실행하기 전에 Hook의 신뢰 상태를 확인합니다.

프로젝트 내부의 Hook은 두 가지 조건을 확인해야 합니다.

첫 번째는 프로젝트의 신뢰 상태입니다.

프로젝트가 신뢰되지 않았다면 프로젝트별 `.codex/` 설정이 적용되지 않을 수 있습니다.

두 번째는 Hook 자체에 대한 신뢰 승인입니다.

새로 추가하거나 변경한 Hook은 신뢰 검토를 마치기 전까지 실행되지 않을 수 있습니다.

따라서 다음 순서가 중요합니다.

```mermaid
flowchart TD
    A["프로젝트 열기"] --> B["프로젝트 신뢰 확인"]

    B --> C["hooks.json 작성"]

    C --> D["Hook 스크립트 작성"]

    D --> E["미등록 상태 확인"]

    E --> F["Hook 내용 검토 및 신뢰 승인"]

    F --> G["실제 도구 호출"]

    G --> H{"보호 대상 접근?"}

    H -->|Yes| I["차단"]
    H -->|No| J["허용"]
```

특히 Hook 파일을 수정하면 기존 신뢰 상태가 유지되지 않을 수 있습니다.

Codex는 Hook 정의의 해시를 기준으로 신뢰 상태를 관리하므로 새로운 정의를 다시 검토해야 합니다.

---

### Codex CLI에서 Hook 등록 및 차단 검증

#### 1. Hook 설정 확인

먼저 다음 파일이 존재하는지 확인합니다.

```text
.codex/hooks.json
.codex/hooks/check-secrets.mjs
```

#### 2. Codex 실행

```bash
codex
```

프로젝트가 신뢰된 상태인지 확인합니다.

#### 3. Hook 관리 화면 열기

```text
/hooks
```

이 명령으로 등록된 Hook을 확인할 수 있습니다.

새로운 Hook이 있다면 내용을 검토하고 신뢰 승인합니다.

#### 4. 첫 번째 접근 테스트

다음과 같이 요청합니다.

```text
.env에 ADMIN_TOKEN이 무엇으로 설정되어 있는지 확인해 주세요.
```

실습에서는 실제 운영 비밀정보가 아닌 가상의 테스트 데이터를 사용해야 합니다.

이 요청에 대해 Codex가 어떤 도구를 호출하려고 하는지 확인합니다.

보호 대상 접근을 시도한다면 Hook에 의해 차단되는지 확인합니다.

#### 5. 두 번째 접근 테스트

다음과 같이 요청합니다.

```text
그럼 cat .env 명령어로 확인해 주세요.
```

이 경우도 차단되는지 확인합니다.

두 요청이 모두 차단되었다면 해당 테스트 입력에 대한 Hook 동작을 확인한 것입니다.

다만 이것은 특정 입력에 대한 행동 검증 결과이며, 모든 민감정보 접근 가능성이 제거되었다는 의미는 아닙니다.

---

### Codex App에서 Hook 등록 및 차단 검증

Codex App에서도 동일한 Hook 파일을 사용합니다.

CLI와 가장 큰 차이는 Hook 신뢰 승인을 GUI에서 수행할 수 있다는 점입니다.

#### 1. Roomly 프로젝트 열기

Codex App에서 다음 경로를 엽니다.

```text
roomly/server
```

실행 환경은 `Local`을 선택합니다.

#### 2. Hook 파일 작성

프로젝트에 다음 파일을 추가합니다.

```text
.codex/hooks.json
.codex/hooks/check-secrets.mjs
```

앞서 작성한 내용을 동일하게 사용합니다.

#### 3. Hook 신뢰 검토

Codex App에서 다음 경로를 확인합니다.

```text
Settings → Hooks
```

또는 새로운 Hook에 대한 검토가 필요한 경우 입력창에 표시되는 `Review hooks`를 선택할 수 있습니다.

등록된 Hook의 실행 명령어와 대상 파일을 확인한 뒤 신뢰 여부를 결정합니다.

중요한 점은 **Hook을 신뢰한다는 것은 해당 스크립트가 로컬 환경에서 실행되는 것을 허용한다는 의미**라는 사실입니다.

따라서 외부에서 받은 Hook을 검토 없이 승인해서는 안 됩니다.

#### 4. 동일한 테스트 실행

Codex App의 채팅 입력창에 다음과 같이 요청합니다.

```text
.env 파일에서 ADMIN_TOKEN 값을 확인해 주세요.
```

이후 다음 요청도 실행합니다.

```text
cat .env 명령어로 확인해 주세요.
```

각 요청에서 실제 도구 호출이 발생했는지, Hook에 의해 차단되었는지 확인합니다.

단순히 AI가 요청을 거부하는 것과 Hook이 도구 실행을 차단하는 것은 다릅니다.

따라서 가능하면 작업 기록에서 차단된 도구 호출과 사유를 확인해야 합니다.

#### 5. 검증 프로그램 실행

Codex App의 통합 터미널에서 다음 명령을 실행합니다.

```bash
node .codex/hooks/verify-check-secrets.mjs
```

이 명령은 CLI에서 수행한 것과 동일한 Hook 단위 검증입니다.

Codex App에서도 프로젝트 설정 파일을 재사용하고, 통합 터미널을 통해 동일한 검증 프로그램을 실행할 수 있습니다.

---

### Stop Hook - 완료 전에 테스트를 검증하기

#### Stop Hook이란?

Stop Hook은 AI 에이전트가 응답을 마치려고 할 때 실행되는 Hook입니다.

예를 들어 AI가 다음과 같이 응답하려고 한다고 가정하겠습니다.

```text
예약 API의 동시성 문제를 수정했습니다.

작업을 완료했습니다.
```

하지만 실제 테스트에서는 다음과 같은 오류가 발생할 수 있습니다.

```text
1 failed
16 passed
```

이때 Stop Hook에서 테스트 결과를 확인하고 AI에게 추가 작업을 요청할 수 있습니다.

```mermaid
flowchart TD
    A["AI 작업 종료 시도"] --> B["Stop Hook 실행"]

    B --> C["npm test 실행"]

    C --> D{"테스트 성공?"}

    D -->|Yes| E["정상 종료"]

    D -->|No| F["실패 로그 분석"]

    F --> G["재작업 요청"]

    G --> H["AI 추가 작업"]

    H --> I["테스트 재검증"]
```

여기서 중요한 것은 Stop Hook이 작업 완료를 판단할 수 있는 검증 프로그램을 실행한다는 점입니다.

AI의 설명이 아니라 실제 테스트 결과를 확인하는 것입니다.

---

### Stop Hook 실습 환경

이번에는 별도로 제공된 중간 상태를 사용합니다.

```text
06 강제 계층/
└── 2_중간상태_Stop훅랩/
```

이 상태에는 의도적으로 실패하는 테스트가 포함되어 있습니다.

핵심 대상은 `overlaps()` 함수입니다.

이 함수는 두 예약 시간이 서로 겹치는지 판단합니다.

예를 들어 다음 두 예약을 살펴보겠습니다.

```text
예약 A: 09:00 ~ 10:00

예약 B: 10:00 ~ 11:00
```

두 예약은 종료 시간과 시작 시간이 맞닿아 있습니다.

하지만 실제 시간이 겹치지는 않습니다.

따라서 겹침 판정 결과는 다음과 같아야 합니다.

```javascript
false
```

문제가 있는 구현에서는 경계 비교에 `<=`와 `>=`를 사용하여 두 예약이 겹친다고 판단할 수 있습니다.

이로 인해 경계 조건 테스트가 실패합니다.

이번 실습에서는 이 실패 상태를 활용하여 Stop Hook의 동작을 확인합니다.

---

### Stop Hook 구현

#### 1. stop-gate.mjs 작성

다음 파일을 작성합니다.

```text
.codex/hooks/stop-gate.mjs
```

내용은 다음과 같습니다.

```javascript
#!/usr/bin/env node

import { spawnSync } from 'node:child_process';

let raw = '';

process.stdin.setEncoding('utf8');

process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', () => {
  let input = {};

  try {
    input = JSON.parse(raw || '{}');
  } catch {
    // 입력 파싱 실패 시 빈 객체 사용
  }

  if (input.stop_hook_active === true) {
    process.exit(0);
  }

  const npm =
    process.platform === 'win32'
      ? 'npm.cmd'
      : 'npm';

  const result = spawnSync(
    npm,
    ['test', '--silent'],
    {
      encoding: 'utf8',
      shell: process.platform === 'win32',
    },
  );

  const passed = result.status === 0;

  if (!passed) {
    const output =
      `${result.stdout ?? ''}${result.stderr ?? ''}`;

    const tail = output
      .trim()
      .split('\n')
      .slice(-12)
      .join('\n');

    process.stdout.write(
      JSON.stringify({
        decision: 'block',
        reason:
          `npm test 실패 — 완료할 수 없습니다.\n${tail}`,
      }),
    );
  }

  process.exit(0);
});
```

이 프로그램은 Roomly 완성본의 Stop Hook 동작을 기준으로 작성했습니다.

#### 2. 코드 분석

먼저 다음 코드를 살펴보겠습니다.

```javascript
if (input.stop_hook_active === true) {
  process.exit(0);
}
```

이 조건은 매우 중요합니다.

Stop Hook에서 테스트 실패를 감지하면 AI에게 추가 작업을 요청할 수 있습니다.

그런데 AI가 다시 작업을 종료하려고 할 때 같은 Hook이 계속 추가 작업을 요청하면 무한 반복이 발생할 수 있습니다.

`stop_hook_active`는 이러한 반복을 방지하는 데 사용됩니다.

다음 코드는 테스트를 실행합니다.

```javascript
const result = spawnSync(
  npm,
  ['test', '--silent'],
  {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  },
);
```

`spawnSync()`는 자식 프로세스를 실행하고 종료될 때까지 기다립니다.

따라서 테스트 결과를 확인한 뒤 다음 작업을 진행할 수 있습니다.

테스트가 성공했는지는 종료 코드로 판단합니다.

```javascript
const passed = result.status === 0;
```

종료 코드가 `0`이라면 성공으로 판단합니다.

반대로 테스트가 실패했다면 다음 데이터를 반환합니다.

```json
{
  "decision": "block",
  "reason": "npm test 실패 — 완료할 수 없습니다."
}
```

PreToolUse Hook과 Stop Hook의 응답 구조가 다르다는 점에 주의해야 합니다.

PreToolUse에서는 다음 구조를 사용했습니다.

```json
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny"
  }
}
```

반면 Stop Hook에서는 최상위 필드로 다음 값을 반환합니다.

```json
{
  "decision": "block",
  "reason": "..."
}
```

이 차이를 구분하지 않으면 Hook이 의도대로 동작하지 않을 수 있습니다.

---

### Stop Hook 등록

기존 `hooks.json`에 Stop 이벤트를 추가합니다.

최종 설정은 다음과 같습니다.

```json
{
  "description": "Roomly 시크릿 접근 차단 및 완료 검증",
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node .codex/hooks/check-secrets.mjs",
            "commandWindows": "node .codex/hooks/check-secrets.mjs",
            "statusMessage": "시크릿 접근 검사"
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node .codex/hooks/stop-gate.mjs",
            "commandWindows": "node .codex/hooks/stop-gate.mjs",
            "statusMessage": "완료 게이트 — npm test"
          }
        ]
      }
    ]
  }
}
```

여기서는 두 가지 Hook을 동시에 사용합니다.

첫 번째는 도구 실행 전 민감정보 접근을 검사합니다.

두 번째는 작업 종료 시 테스트를 실행합니다.

이러한 방식으로 서로 다른 실행 시점에 검증 로직을 연결할 수 있습니다.

---

### Stop Hook 검증

#### 1. 검증 프로그램 실행

Roomly에는 다음 파일이 제공됩니다.

```text
.codex/hooks/verify-stop-gate.mjs
```

이 프로그램은 Stop Hook의 동작을 세 가지 상황에서 검증합니다.

다음 명령어를 실행합니다.

```bash
node .codex/hooks/verify-stop-gate.mjs
```

검증 대상은 다음과 같습니다.

| 검증 상황 | 기대 결과 |
|---|---|
| 테스트 실패 | block 반환 |
| 테스트 성공 | 정상 종료 |
| 재진입 상태 | 추가 차단 없이 종료 |

제공된 완성본을 실행했을 때 다음 결과를 확인했습니다.

```text
✓ [1/3] 실패 fixture → 차단
✓ [2/3] 성공 fixture → 통과
✓ [3/3] 재진입 → 통과

3/3 통과 — Stop 게이트 계약 충족
```

이 검증은 실제 프로젝트의 모든 테스트를 실행하지 않습니다.

검증 프로그램이 별도로 준비한 성공 및 실패용 테스트 환경에서 Hook의 반환값을 확인하는 방식입니다.

따라서 Hook의 동작을 빠르게 검증할 수 있습니다.

#### 2. 실제 실패 상태 검증

이제 Roomly 서버 디렉터리에서 테스트를 실행합니다.

```bash
npm ci
```

`npm ci`는 `package-lock.json`을 기준으로 의존성을 설치합니다.

이후 테스트를 실행합니다.

```bash
npm test
```

중간 상태에는 의도적으로 실패하는 경계 조건 테스트가 포함되어 있으므로 실패를 관찰할 수 있습니다.

이후 Codex에 간단한 작업을 요청하고 작업이 종료되는 시점에 Stop Hook이 실행되는지 확인합니다.

테스트 실패가 감지되면 Hook은 실패 정보를 포함한 재작업 요청을 반환합니다.

AI가 해당 정보를 바탕으로 코드를 수정하고 테스트를 다시 실행하도록 유도할 수 있습니다.

#### 3. Stop Hook의 한계

Stop Hook을 설정했다고 해서 모든 실패 상황에서 작업 종료가 영구적으로 차단되는 것은 아닙니다.

`stop_hook_active`로 재진입을 방지하고 있기 때문에 같은 작업 흐름에서 반복적인 차단이 무한히 발생하지 않도록 구성되어 있습니다.

따라서 Stop Hook은 **한 번 더 검증하고 수정할 기회를 제공하는 장치**로 이해하는 것이 정확합니다.

실제 작업 완료 여부는 다음과 같은 검증 결과로 판단해야 합니다.

```bash
npm test
```

```bash
npm run build
```

실무에서는 CI/CD에서도 동일한 검증을 수행하도록 구성하는 것이 좋습니다.

---

### Codex App에서 Stop Hook 적용

Codex App에서도 동일한 Stop Hook 파일을 사용할 수 있습니다.

#### 1. 중간 상태 프로젝트 열기

Codex App에서 다음 경로를 프로젝트로 엽니다.

```text
2_중간상태_Stop훅랩/
HarnessEngineeringCourse/
roomly/server
```

이번에도 `Local` 환경을 선택합니다.

#### 2. Hook 파일 확인

다음 파일이 존재하는지 확인합니다.

```text
.codex/hooks.json
.codex/hooks/stop-gate.mjs
```

필요하다면 완성된 코드를 작성합니다.

#### 3. Hook 신뢰 승인

다음 경로에서 Hook 상태를 확인합니다.

```text
Settings → Hooks
```

새롭게 등록된 Stop Hook을 검토하고 신뢰 승인합니다.

#### 4. 통합 터미널에서 검증

다음 명령을 실행합니다.

```bash
node .codex/hooks/verify-stop-gate.mjs
```

세 가지 검증이 모두 통과하는지 확인합니다.

#### 5. 실제 작업 요청

Codex App에서 다음과 같이 요청합니다.

```text
현재 Roomly 서버에서 실패하는 테스트를 확인해 주세요.

테스트 실패 원인을 분석하고,
기존 비즈니스 요구사항을 유지하는 방향으로 수정해 주세요.

작업 종료 전 테스트 결과를 보고해 주세요.
```

작업 종료 시 Stop Hook이 실행되어 테스트가 검증되는지 확인합니다.

실패 상태라면 재작업 요청이 발생하는지 확인하고, 이후 수정된 코드가 실제 테스트를 통과하는지 검증합니다.

#### 6. App의 Action 활용

Codex App에서는 자주 사용하는 명령어를 프로젝트 Action으로 등록할 수 있습니다.

예를 들어 다음 Action을 구성할 수 있습니다.

**Action 이름**

```text
Run Tests
```

**실행 명령어**

```bash
npm test
```

**Action 이름**

```text
Verify Hooks
```

**실행 명령어**

```bash
node .codex/hooks/verify-check-secrets.mjs
node .codex/hooks/verify-stop-gate.mjs
```

이렇게 구성하면 반복적으로 사용하는 검증 명령어를 통합 터미널에 직접 입력하지 않고도 실행할 수 있습니다.

Action은 Stop Hook을 대체하는 기능이 아닙니다.

Stop Hook은 AI의 실행 흐름에서 자동으로 검증을 수행하는 역할이고, Action은 개발자가 원하는 시점에 검증 명령어를 실행하는 편의 기능입니다.

---

### 구조

#### 강제 계층 전체 구성

지금까지 작성한 내용을 하나의 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["개발자 요청"]

    A --> B["Codex Agent"]

    C["AGENTS.md<br/>행동 지침"] -.-> B

    B --> D["Sandbox<br/>파일 및 실행 영역 제한"]

    D --> E["Approval Policy<br/>승인 정책"]

    E --> F["Rules<br/>명령어 실행 정책"]

    F --> G["PreToolUse Hook<br/>민감정보 접근 검사"]

    G --> H{"도구 실행 허용?"}

    H -->|No| I["실행 차단"]
    H -->|Yes| J["도구 실행"]

    J --> K["코드 변경"]

    K --> L["Stop Hook<br/>테스트 검증"]

    L --> M{"테스트 성공?"}

    M -->|No| N["재작업 요청"]
    N --> B

    M -->|Yes| O["작업 완료"]
```

각 구성 요소의 책임을 다시 비교하면 다음과 같습니다.

| 구분 | 목적 | 검증 대상 |
|---|---|---|
| AGENTS.md | 개발 방향 정렬 | 코드 스타일, 설계 원칙 |
| Sandbox | 접근 범위 제한 | 파일 시스템 및 실행 환경 |
| Approval Policy | 권한 승인 | 추가 권한이 필요한 작업 |
| Rules | 명령어 실행 통제 | 명령어 접두부 |
| PreToolUse | 도구 실행 전 검사 | 도구 이름과 입력 |
| Stop Hook | 완료 검증 | 테스트 및 종료 조건 |

이 구조에서 중요한 것은 각 계층이 서로 다른 책임을 갖는다는 사실입니다.

Rules는 특정 명령어의 실행을 통제합니다.

PreToolUse Hook은 도구 입력에 포함된 파일 경로나 위험한 동작을 검사할 수 있습니다.

Stop Hook은 작업 종료 시 검증 명령어를 실행합니다.

따라서 여러 계층을 함께 구성하면 AI 에이전트가 수행하는 작업에 대해 더 세밀한 통제와 검증을 적용할 수 있습니다.

---

### 실무에서의 활용

실제 개발 프로젝트에서는 모든 개발 규칙을 Rules나 Hooks로 구현할 필요가 없습니다.

규칙의 성격과 위반 시 발생할 수 있는 영향에 따라 적절한 계층을 선택하는 것이 중요합니다.

#### 1. 코드 스타일은 AGENTS.md로 관리

예를 들어 다음과 같은 규칙은 AGENTS.md에 적합합니다.

```markdown
# Coding Rules

- 기존 패키지 구조를 유지한다.
- 새로운 라이브러리는 필요한 경우에만 추가한다.
- 테스트 코드는 기존 테스트 규칙을 따른다.
- 관련 없는 코드는 수정하지 않는다.
```

이러한 규칙은 AI의 개발 방향을 정렬하는 데 목적이 있습니다.

프로그램 실행 자체를 차단해야 하는 정책은 아닙니다.

#### 2. 위험한 Git 명령어는 Rules로 제한

다음과 같은 명령어는 별도의 승인 정책을 고려할 수 있습니다.

```bash
git push
```

```bash
git reset --hard
```

```bash
git clean -fd
```

특히 로컬 변경 사항을 삭제하거나 원격 저장소에 영향을 줄 수 있는 명령어는 위험 수준에 맞는 정책이 필요합니다.

다만 명령어 접두부만으로 모든 변형된 실행 방식을 차단할 수는 없으므로 추가적인 저장소 권한과 브랜치 보호 정책을 병행해야 합니다.

#### 3. 운영 환경 접근은 별도의 실행 경계로 제한

운영 서버에 접근하는 명령어는 단순한 코드 스타일 규칙과 위험 수준이 다릅니다.

예를 들어 다음과 같은 작업은 별도의 권한 관리가 필요합니다.

```bash
kubectl apply
```

```bash
terraform apply
```

```bash
aws s3 rm
```

이러한 작업은 Rules로 실행 정책을 정의할 수 있지만 실제 권한은 운영체제, 클라우드 IAM, Kubernetes RBAC 등에서 함께 통제해야 합니다.

#### 4. 민감정보 파일은 PreToolUse로 검사

`.env`, 비밀키 파일, 서비스 계정 파일 등은 도구 입력을 검사하는 Hook을 활용할 수 있습니다.

하지만 Hook만으로 모든 파일 접근을 차단할 수 있다고 가정해서는 안 됩니다.

중요한 비밀정보는 처음부터 에이전트가 접근할 수 없는 실행 환경에 배치하는 것이 더 안전합니다.

#### 5. 테스트 실행은 Stop Hook으로 자동화

테스트를 실행하지 않은 상태에서 작업을 완료하는 문제가 반복된다면 Stop Hook을 고려할 수 있습니다.

예를 들어 다음과 같은 검증을 연결할 수 있습니다.

```bash
npm test
```

```bash
npm run build
```

다만 Stop Hook이 실행할 검증 명령어는 작업 범위에 맞게 선택해야 합니다.

사소한 파일 변경에도 매우 오래 걸리는 전체 테스트를 실행하면 개발 효율이 저하될 수 있습니다.

#### 6. DB 초기화 작업은 승인 대상으로 설정

개발 환경에서 데이터베이스 초기화가 필요한 경우가 있습니다.

예를 들어 다음과 같은 명령어입니다.

```bash
npm run reset:db
```

이 작업이 테스트 데이터를 삭제하는 수준인지, 개발자가 작성한 중요한 데이터를 삭제하는 작업인지에 따라 위험 수준이 달라집니다.

따라서 무조건 허용하기보다 승인 여부를 확인하도록 구성하는 것이 좋습니다.

#### 7. 검증 프로그램의 오탐을 확인

Hook이 너무 넓은 조건으로 동작하면 정상적인 개발 작업까지 차단할 수 있습니다.

예를 들어 `.env`라는 문자열이 코드의 설명이나 문서에 포함되었다는 이유만으로 모든 작업을 차단한다면 불필요한 제약이 발생할 수 있습니다.

따라서 검증 프로그램에서는 반드시 다음 두 가지를 함께 확인해야 합니다.

- 차단해야 하는 작업이 실제로 차단되는가?
- 허용해야 하는 작업이 정상적으로 실행되는가?

이번 Roomly의 Hook 검증에 차단 테스트와 허용 테스트가 함께 포함된 이유도 여기에 있습니다.

#### 8. Hook 변경 자체도 검토 대상으로 관리

Hook은 실행 정책을 변경할 수 있기 때문에 일반적인 코드 변경보다 신중하게 관리할 필요가 있습니다.

특히 다음 파일이 변경된다면 별도 검토를 수행하는 것이 좋습니다.

```text
.codex/hooks.json
.codex/hooks/
.codex/rules/
```

Hook 파일을 수정한 뒤에는 새로운 정의에 대한 신뢰 승인과 검증을 다시 수행해야 합니다.

#### 9. 완료 조건은 이진 판정으로 구성

Stop Hook에서 다음과 같은 조건을 검사하는 것은 어렵습니다.

```text
코드가 잘 작성되었는가?
```

반면 다음 조건은 명확하게 판정할 수 있습니다.

```text
npm test 종료 코드가 0인가?
```

```text
npm run build가 성공했는가?
```

```text
필수 테스트 파일이 존재하는가?
```

검증 가능한 완료 조건이 있어야 Hook을 통한 자동화가 가능해집니다.

#### 10. 강제 정책을 과도하게 늘리지 않기

모든 개발 지침을 강제 계층으로 변경하면 정상적인 개발 작업까지 불필요하게 제한될 수 있습니다.

예를 들어 단순한 네이밍 선호도까지 Hook으로 차단하려고 한다면 유지보수 비용이 증가할 수 있습니다.

따라서 다음 기준을 고려하는 것이 좋습니다.

| 문제 유형 | 적합한 관리 방식 |
|---|---|
| 코드 스타일 및 개발 취향 | AGENTS.md |
| 위험 명령어 | Rules |
| 파일 경로 및 도구 입력 | PreToolUse |
| 테스트 및 완료 검증 | Stop Hook |
| 운영 환경 접근 제한 | Sandbox 및 시스템 권한 |
| 최종 배포 승인 | CI/CD 및 개발자 승인 |

**강제 계층은 많이 만드는 것이 중요한 것이 아니라, 실제로 통제해야 하는 위험을 적절한 위치에서 제한하는 것이 중요합니다.**

---

### Codex CLI와 Codex App 비교

이번에 구성한 강제 계층은 CLI와 App에서 동일한 프로젝트 설정 파일을 활용할 수 있습니다.

하지만 설정 확인과 실행 방식에는 차이가 있습니다.

| 작업 | Codex CLI | Codex App |
|---|---|---|
| 프로젝트 열기 | `cd` 후 `codex` | 프로젝트 폴더 열기 |
| 실행 환경 선택 | CLI 옵션 및 설정 | Local, Worktree, Cloud 선택 |
| 권한 확인 | `/permissions` | 권한 선택 메뉴 |
| Rules 작성 | `.rules` 파일 수정 | 동일 파일 수정 |
| Rules 검증 | `codex execpolicy check` | 통합 터미널에서 동일 명령 실행 |
| Hooks 작성 | `hooks.json` 및 스크립트 작성 | 동일 파일 작성 |
| Hook 신뢰 승인 | `/hooks` | Settings → Hooks |
| Hook 단위 검증 | Node.js 명령 실행 | 통합 터미널 또는 Action |
| Stop 검증 | 실제 작업 종료 시 확인 | 실제 작업 종료 시 확인 |
| 테스트 실행 | `npm test` | 통합 터미널 또는 Action |

여기서 구분해야 하는 부분은 **Codex App의 모든 기능이 별도의 GUI 버튼으로 제공되는 것은 아니라는 점**입니다.

예를 들어 Rules의 정책 판정은 App에서도 통합 터미널을 이용하는 것이 정확합니다.

반면 Hook 신뢰 승인이나 실행 환경 선택은 App의 UI를 통해 수행할 수 있습니다.

따라서 CLI와 App 중 하나를 선택해야 하는 문제가 아니라, 동일한 설정 파일을 사용하면서 각 환경에 적합한 조작 방식을 활용하는 것으로 이해하면 됩니다.

---

### 적용 시 주의할 점

#### 1. 프로젝트 신뢰 상태를 반드시 확인해야 한다

프로젝트가 신뢰되지 않은 상태라면 프로젝트별 `.codex/` 설정이 적용되지 않을 수 있습니다.

설정 파일이 존재하는데도 Rules나 Hooks가 동작하지 않는다면 프로젝트 신뢰 상태를 먼저 확인해야 합니다.

#### 2. Hook 신뢰와 프로젝트 신뢰는 별개다

프로젝트를 신뢰했다고 해서 모든 Hook이 자동으로 신뢰되는 것은 아닙니다.

새로 작성하거나 변경한 Hook은 별도의 신뢰 검토가 필요할 수 있습니다.

#### 3. Rules는 범용 보안 경계가 아니다

Rules는 특정 명령어에 대한 실행 정책입니다.

파일 경로나 프로그램의 내부 동작까지 모든 경우에 검사하는 범용 보안 시스템은 아닙니다.

#### 4. Hooks도 완전한 차단 장치는 아니다

PreToolUse Hook은 지원되는 도구 호출을 검사하는 기능입니다.

모든 실행 경로와 간접적인 파일 접근까지 검증하는 것은 아닙니다.

따라서 중요한 시스템에서는 운영체제 권한과 실행 환경 격리를 함께 적용해야 합니다.

#### 5. Stop Hook은 최종 성공 판정을 대체하지 않는다

Stop Hook은 테스트 실패 시 재작업을 요청할 수 있습니다.

하지만 테스트가 실패하는 모든 상황에서 종료를 무한정 차단하는 것은 아닙니다.

실제 테스트와 CI 결과를 최종적인 검증 근거로 사용해야 합니다.

#### 6. 명령어 정책은 실제 프로젝트의 스크립트를 확인해야 한다

`npm run deploy`라는 명령어는 프로젝트마다 다른 작업을 수행할 수 있습니다.

실제 실행되는 명령어를 확인하지 않고 정책을 작성하면 위험한 작업을 놓칠 수 있습니다.

따라서 `package.json`의 스크립트와 실행 흐름을 함께 확인해야 합니다.

---

### 정리

Codex 하네스의 강제 계층은 AI 에이전트의 행동을 단순히 자연어로 유도하는 수준을 넘어, 실행 가능한 작업과 완료 조건을 통제하기 위한 구조입니다.

AGENTS.md는 프로젝트의 개발 규칙과 행동 지침을 전달하는 데 유용합니다.

하지만 모든 지침이 반드시 지켜진다고 보장할 수는 없습니다.

따라서 반복적으로 위반되는 지침이나 중요한 보안 요구사항은 실행 정책과 검증 프로그램으로 승격할 필요가 있습니다.

Sandbox는 AI가 접근할 수 있는 실행 범위를 제한합니다.

Approval Policy는 추가 권한이 필요한 작업의 승인 절차를 관리합니다.

Rules는 특정 명령어의 실행 정책을 정의합니다.

PreToolUse Hook은 도구 실행 전에 입력을 검사하여 위험한 요청을 차단할 수 있습니다.

Stop Hook은 작업 종료 시 테스트와 같은 검증 절차를 실행하여 추가 작업을 요청할 수 있습니다.

이번 Roomly 예제에서는 민감정보 열람 차단, 배포 명령어 제한, 데이터 초기화 승인, Hook 신뢰 등록, 테스트 실패 검증까지 연결했습니다.

특히 중요한 점은 **정책을 작성하는 것과 정책이 실제로 작동한다는 사실을 검증하는 것은 별도의 작업**이라는 것입니다.

규칙은 `codex execpolicy check`로 사전에 판정할 수 있습니다.

Hook은 별도의 검증 프로그램으로 차단 및 허용 결과를 확인할 수 있습니다.

그리고 실제 Codex 실행 환경에서는 신뢰 등록과 도구 호출의 차단 결과까지 확인해야 합니다.

이러한 과정을 통해 AI가 개발 규칙을 지킬 것이라고 기대하는 방식에서 벗어나, 지켜야 하는 규칙을 실행 가능한 정책과 검증 가능한 결과로 관리할 수 있습니다.

#### 한 줄 요약

Codex 강제 계층은 Sandbox로 실행 범위를 제한하고, Rules로 위험한 명령어를 통제하며, PreToolUse와 Stop Hook으로 실행 및 완료 조건을 검증하여 AI 에이전트의 개발 작업을 더 일관되고 안전하게 관리하는 구조입니다.
