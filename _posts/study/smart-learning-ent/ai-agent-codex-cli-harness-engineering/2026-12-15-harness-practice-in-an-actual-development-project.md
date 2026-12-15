---
layout: post
bigtitle: 'AI 에이전트 두 배로 활용하기 Codex CLI로 하는 하네스 엔지니어링'
subtitle: 실제 개발 프로젝트에 하네스 적용 실습
date: '2026-12-15 00:00:11 +0900'
categories:
    - ai-agent-codex-cli-harness-engineering
comments: true

---

# 실제 개발 프로젝트에 하네스 적용 실습

# 실제 개발 프로젝트에 하네스 적용 실습
 
* toc
{:toc}

---

### 실제 개발 프로젝트에 하네스 적용 실습

AI 코딩 에이전트를 활용하면 요구사항 분석부터 코드 구현, 테스트 작성, 오류 수정까지 다양한 개발 작업을 자동화할 수 있습니다.

하지만 AI 에이전트가 코드를 빠르게 작성한다는 사실만으로 개발 생산성과 소프트웨어 품질이 함께 향상된다고 보장할 수는 없습니다.

예를 들어 회의실 예약 서비스를 개발하고 있다고 가정하겠습니다.

기존 시스템에는 예약 생성 기능이 존재하지만, 예약을 취소하는 기능은 아직 구현되어 있지 않습니다.

개발자는 AI 에이전트에게 다음과 같이 요청할 수 있습니다.

```text
예약 취소 기능을 추가해 주세요.

Booking에는 cancelled 상태가 이미 존재하므로
기존 상태값을 활용하면 될 것 같습니다.
```

요구사항 자체는 복잡해 보이지 않습니다.

기존 예약을 조회한 뒤 상태를 `cancelled`로 변경하면 될 것처럼 보입니다.

하지만 실제로 예약 취소 기능을 구현하려면 여러 조건을 고려해야 합니다.

- 예약 시작 시각까지 얼마나 남았는가?
- 이미 취소된 예약을 다시 취소할 수 있는가?
- 존재하지 않는 예약을 취소하면 어떻게 처리하는가?
- 취소된 예약은 중복 예약 검사에서 제외되는가?
- 다른 사용자가 생성한 예약도 취소할 수 있는가?
- 클라이언트에서 취소할 수 없는 예약을 어떻게 표현하는가?
- 서버와 클라이언트의 날짜 및 시간 계산 기준이 일치하는가?

이러한 조건을 명확하게 정의하지 않으면 AI가 코드를 작성하더라도 실제 서비스의 요구사항과 다른 결과가 나올 수 있습니다.

또한 개발 과정에서 기존 코드와 관련 없는 파일을 수정하거나, 테스트 없이 작업을 완료하거나, 위험한 명령어를 실행하는 문제도 발생할 수 있습니다.

이를 개선하기 위해 필요한 것이 **AI 개발 하네스(Agent Harness)**입니다.

하네스는 AI의 행동을 제어하고 검증하기 위한 실행 환경과 개발 규율을 통합한 구조입니다.

이번에는 앞서 살펴본 AGENTS.md, Plan, Goal, Rules, Hooks, 독립 리뷰어를 실제 프로젝트에 적용해 보겠습니다.

목표는 단순히 예약 취소 기능을 구현하는 것이 아닙니다.

**하나의 기능을 개발하는 전체 과정에서 AI가 어떤 규칙을 따라야 하고, 어떤 작업이 차단되어야 하며, 무엇을 근거로 완료를 판단해야 하는지 검증하는 것**입니다.

---

### 개념

#### 하네스를 실제 프로젝트에 적용한다는 것은?

하네스의 각 구성 요소는 서로 다른 책임을 가지고 있습니다.

| 구성 요소 | 주요 역할 |
|---|---|
| AGENTS.md | 프로젝트 개발 규칙 정의 |
| Plan | 구현 순서와 영향 범위 검토 |
| Goal | 검증 가능한 완료 조건 정의 |
| Sandbox | 파일 및 실행 환경 접근 제한 |
| Rules | 위험 명령어 실행 정책 |
| Hooks | 도구 실행과 특정 이벤트 검증 |
| Independent Reviewer | 구현 결과의 독립적인 검토 |
| 실행 기록 | 정책, 테스트, 리뷰 결과 보존 |

각 구성 요소를 개별적으로 사용하는 것만으로도 개발 과정에 도움이 될 수 있습니다.

하지만 실제 프로젝트에서는 이 기능들이 하나의 작업 흐름으로 연결되어야 합니다.

예를 들어 AGENTS.md에 다음과 같은 규칙을 작성했다고 가정하겠습니다.

```text
기존 공개 함수의 시그니처를 변경하지 않는다.
```

이 규칙은 개발 방향을 정의합니다.

하지만 AI가 실제로 해당 규칙을 준수했는지 확인하려면 변경된 코드를 검토해야 합니다.

또한 다음과 같은 지침을 작성했다고 가정하겠습니다.

```text
운영 환경에 배포하지 않는다.
```

이 규칙은 실행 정책으로 강화할 필요가 있습니다.

따라서 Rules를 사용하여 배포 명령어의 실행을 제한할 수 있습니다.

마지막으로 다음과 같은 조건을 설정할 수 있습니다.

```text
모든 테스트가 통과해야 작업을 완료할 수 있다.
```

이 조건은 실제 테스트 실행 결과로 확인해야 합니다.

이처럼 하네스의 각 구성 요소는 개발 과정에서 서로 다른 문제를 해결합니다.

```mermaid
flowchart TD
    A["사용자 요구사항"] --> B["Codex Agent"]

    C["AGENTS.md<br/>개발 규칙"] -.-> B

    B --> D["Plan<br/>작업 계획 수립"]

    D --> E{"계획 검토"}
    E -->|반려| D
    E -->|승인| F["Goal<br/>완료 조건 확정"]

    F --> G["코드 구현"]

    H["Sandbox / Rules / Hooks"] -.-> G

    G --> I["테스트 및 검증"]

    I --> J["Independent Reviewer"]

    J --> K{"문제 발견?"}

    K -->|Yes| L["코드 수정"]
    L --> I

    K -->|No| M["완료 조건 대조"]

    M --> N["검증 증거 기록"]
```

이 구조에서 중요한 것은 **코드 구현과 작업 완료를 서로 다른 단계로 취급한다는 점**입니다.

AI가 코드를 작성했다는 사실은 구현 작업이 진행되었다는 의미입니다.

반면 작업이 완료되었다고 판단하려면 미리 정의한 검증 조건을 만족해야 합니다.

---

### 왜 사용하는가?

#### 1. 모호한 요구사항을 검증 가능한 조건으로 바꾸기 위해

사용자가 다음과 같이 요청했다고 가정하겠습니다.

```text
예약 취소 기능을 추가해 주세요.
```

이 요구사항만으로는 개발자가 여러 가지 결정을 내려야 합니다.

예를 들어 취소 가능 시점을 어떻게 정의할 것인지 결정해야 합니다.

예약 시작 24시간 전까지만 취소할 수 있다고 가정하더라도 경계 조건이 남아 있습니다.

다음 두 상황을 살펴보겠습니다.

```text
예약 시작:
2026-08-20 14:00

현재 시각 A:
2026-08-19 13:59

현재 시각 B:
2026-08-19 14:00
```

현재 시각 A는 예약 시작까지 24시간 1분이 남았습니다.

현재 시각 B는 정확히 24시간이 남았습니다.

이때 정확히 24시간 전인 B에서도 취소할 수 있어야 할까요?

이러한 조건을 명시하지 않으면 AI가 임의로 경계를 판단할 수 있습니다.

따라서 구현 전에 비즈니스 규칙을 확정하고 테스트할 수 있는 조건으로 변경해야 합니다.

#### 2. 구현 범위가 불필요하게 확대되는 것을 방지하기 위해

예약 취소 기능을 구현하다 보면 다음과 같은 파일들을 수정하고 싶어질 수 있습니다.

```text
src/routes/bookings.ts
src/lib/time.ts
src/legacy/pricing-rules.ts
client/src/App.tsx
client/src/components/BookingList.tsx
```

하지만 모든 파일을 수정할 필요가 있는 것은 아닙니다.

예를 들어 기존 코드에서 취소된 예약을 이미 중복 예약 검사 대상에서 제외하고 있다면 해당 로직을 다시 구현할 이유가 없습니다.

오히려 불필요한 수정으로 새로운 결함이 발생할 수 있습니다.

따라서 작업 전에 실제 변경이 필요한 파일과 기존 코드를 재사용할 수 있는 부분을 구분해야 합니다.

#### 3. AI의 완료 선언보다 실행 결과를 우선하기 위해

AI가 다음과 같이 응답했다고 가정하겠습니다.

```text
예약 취소 기능 구현을 완료했습니다.

테스트 코드도 추가했습니다.
```

하지만 테스트 코드를 작성했다는 사실과 테스트가 성공했다는 사실은 다릅니다.

또한 테스트가 성공했더라도 중요한 경계 조건이 누락되었을 수 있습니다.

따라서 완료 조건을 실제 명령어와 API 응답에 연결해야 합니다.

예를 들어 다음과 같습니다.

```text
npm test 종료 코드 = 0

예약 시작 25시간 전 취소 = 200

예약 시작 23시간 전 취소 = 409

정확히 24시간 전 취소 = 200
```

이렇게 구성하면 완료 여부를 모호한 문장 대신 관찰 가능한 결과로 판단할 수 있습니다.

---

### 주요 특징

#### 이번 프로젝트에서 검증할 여섯 가지 조건

이번에는 다음 여섯 가지를 모두 적용합니다.

| 번호 | 검증 항목 | 확인 방법 |
|---|---|---|
| 1 | AGENTS.md 작성 및 프루닝 | 불필요한 규칙 제거 여부 |
| 2 | Plan 검토 후 구현 | 계획의 범위·순서·가정 확인 |
| 3 | Goal 완료 조건 5개 | 이진 조건과 경계 테스트 |
| 4 | Rules 및 Hooks | 금지 명령과 우회 접근 차단 |
| 5 | 독립 리뷰어 | Findings와 재현 근거 확인 |
| 6 | 3가지 지표 실측 | 시간·재프롬프트·완료 후 결함 |

여섯 가지 중 일부만 구성했다면 개별적인 개발 도구를 사용하는 것에 가깝습니다.

반면 여섯 가지가 하나의 작업에 연결되고 실제로 동작한다면 개발 하네스를 구성했다고 볼 수 있습니다.

여기서 중요한 것은 설정 파일의 존재 자체가 아닙니다.

**각 구성 요소가 실제로 의도한 동작을 수행하는지 확인해야 합니다.**

---

### 예제 - Roomly 회의실 예약 프로젝트

#### 1. 프로젝트 구성

이번에는 Roomly 회의실 예약 서비스를 사용합니다.

Roomly는 서버, 클라이언트, 데이터 저장소가 구분된 프로젝트입니다.

| 구분 | 기술 스택 | 역할 |
|---|---|---|
| Server | Express 4, TypeScript | 예약 관리 REST API |
| Client | React 19, Vite | 예약 관리 UI |
| Database | JSON 파일 | 회의실 및 예약 데이터 저장 |

전체 구조는 다음과 같습니다.

```text
HarnessEngineeringCourse/
│
├── AGENTS.md
├── snap.mjs
│
└── roomly/
    ├── server/
    │   ├── AGENTS.md
    │   ├── .codex/
    │   │   ├── agents/
    │   │   │   └── reviewer.toml
    │   │   ├── rules/
    │   │   │   └── roomly.rules
    │   │   ├── hooks/
    │   │   │   └── check-secrets.mjs
    │   │   └── hooks.json
    │   │
    │   ├── kit/
    │   │   ├── ticket-ROOM-208.md
    │   │   └── ticket-ROOM-209.md
    │   │
    │   ├── src/
    │   │   ├── lib/
    │   │   ├── routes/
    │   │   └── types.ts
    │   │
    │   ├── package.json
    │   └── CHECKPOINT.md
    │
    ├── client/
    │   └── src/
    │       ├── api.ts
    │       ├── components/
    │       │   └── BookingList.tsx
    │       └── context/
    │           └── BookingContext.tsx
    │
    └── db/
```

하네스 설정은 주로 `roomly/server/.codex`에 구성합니다.

이번 작업에서는 서버와 클라이언트를 각각 별도의 작업 단위로 취급합니다.

그 이유는 두 프로젝트의 책임이 다르기 때문입니다.

서버는 예약 취소 가능 여부를 최종적으로 판단해야 합니다.

클라이언트는 서버의 정책을 사용자에게 표현하고 취소 요청을 전달하는 역할을 담당합니다.

---

### 실습 요구사항

#### ROOM-208 - 서버 예약 취소 API

첫 번째 작업은 서버의 예약 취소 API 구현입니다.

요구사항은 다음과 같습니다.

```text
[ROOM-208] 예약 취소 API

1. 예약 시작 24시간 전까지만 취소할 수 있다.

2. 예약을 데이터베이스에서 삭제하지 않는다.

3. 기존 예약의 status를 'cancelled'로 변경한다.

4. 취소된 예약은 중복 예약 검사 대상에서 제외한다.

5. 정확히 24시간 전인 경우의 정책을 명확하게 정의한다.

6. 기존 코드를 분석하여 이미 구현된 기능을 확인한다.
```

여기서 중요한 것은 네 번째 조건입니다.

취소된 예약을 중복 예약 검사에서 제외해야 한다는 요구사항이 있지만, 해당 로직이 이미 존재할 가능성이 있습니다.

따라서 새로운 코드를 작성하기 전에 기존 로직을 확인해야 합니다.

#### ROOM-209 - 클라이언트 취소 버튼

두 번째 작업은 클라이언트 UI 구현입니다.

```text
[ROOM-209] 예약 목록에 취소 버튼 추가

1. 현재 사용자의 예약에만 취소 버튼을 활성화한다.

2. 예약 시작 24시간 전까지만 취소할 수 있다.

3. 취소할 수 없는 경우 버튼을 비활성화한다.

4. 취소할 수 없는 이유를 툴팁으로 표시한다.

5. 취소 이후 예약 목록을 갱신한다.
```

여기서는 서버의 예약 취소 API가 먼저 구현되어 있어야 합니다.

따라서 작업 순서는 다음과 같습니다.

```mermaid
flowchart TD
    A["ROOM-208<br/>Server"] --> B["취소 정책 구현"]
    B --> C["예약 취소 API"]
    C --> D["서버 테스트 및 검증"]

    D --> E["새 세션 시작"]

    E --> F["ROOM-209<br/>Client"]
    F --> G["취소 API 연결"]
    G --> H["취소 버튼 및 툴팁"]
    H --> I["UI 검증"]
```

서버 작업과 클라이언트 작업을 별도 세션으로 구분하면 불필요한 컨텍스트 혼합을 줄일 수 있습니다.

특히 서버의 비즈니스 규칙과 클라이언트의 UI 요구사항을 구분하여 관리할 수 있습니다.

---

### 1단계 - 개발 환경 준비

#### 프로젝트 시작 상태 선택

이번에는 다음 디렉터리를 기준으로 시작합니다.

```text
08 종합 캡스톤(한 기능에 하네스 1벌)/
└── 1_시작상태/
    └── HarnessEngineeringCourse/
```

이미 완성된 프로젝트가 아니라 예약 취소 기능이 구현되지 않은 시작 상태를 사용합니다.

완성본은 다음 경로에 별도로 존재합니다.

```text
08 종합 캡스톤(한 기능에 하네스 1벌)/
└── 3_완성본/
```

처음부터 완성본의 코드를 복사하기보다 먼저 요구사항을 분석하고 구현한 뒤, 마지막에 변경 사항을 비교하는 것이 좋습니다.

#### 서버 의존성 설치

터미널에서 서버 디렉터리로 이동합니다.

```bash
cd HarnessEngineeringCourse/roomly/server
```

이후 의존성을 설치합니다.

```bash
npm ci
```

`npm ci`는 `package-lock.json`을 기준으로 의존성을 설치합니다.

`npm install`과 달리 잠금 파일을 기준으로 재현 가능한 설치 환경을 구성할 때 적합합니다.

기존 `node_modules`가 있다면 설치 과정에서 다시 구성될 수 있습니다.

#### 초기 데이터 생성

다음 명령어를 실행합니다.

```bash
npm run seed
```

이 명령어는 프로젝트의 시드 데이터를 생성합니다.

Roomly는 JSON 파일을 데이터 저장소로 사용하므로 별도의 데이터베이스 서버를 설치하지 않아도 됩니다.

다만 시드 작업은 기존 데이터를 변경할 수 있으므로 실제 운영 데이터가 포함된 프로젝트에서 무분별하게 실행해서는 안 됩니다.

#### 초기 상태 확인

다음 명령어를 실행합니다.

```bash
npm run preflight:demo
```

이 프로그램은 예약 데이터가 예상한 초기 상태로 준비되었는지 확인합니다.

대표적으로 다음 조건을 검사합니다.

```text
r-101 회의실

09:00 ~ 10:00 예약 존재

10:00 ~ 11:00 예약 존재

11:00 ~ 12:00 예약 가능한 상태
```

세 조건이 모두 통과하면 해당 예약 데이터가 예상한 상태로 준비되었다는 의미입니다.

이 과정은 이후 예약 생성과 취소 기능을 검증하기 위한 기준을 확보하는 데 도움이 됩니다.

#### 클라이언트 의존성 설치

별도 터미널에서 클라이언트 디렉터리로 이동합니다.

```bash
cd HarnessEngineeringCourse/roomly/client
```

이후 의존성을 설치합니다.

```bash
npm ci
```

서버와 클라이언트는 서로 다른 `package.json`과 `package-lock.json`을 사용합니다.

따라서 각각의 디렉터리에서 의존성을 설치해야 합니다.

---

### 2단계 - Codex CLI와 Codex App 실행 환경

#### Codex CLI 방식

서버 디렉터리에서 Codex를 실행합니다.

```bash
cd HarnessEngineeringCourse/roomly/server

codex
```

이후 현재 프로젝트의 개발 규칙과 실행 환경을 확인합니다.

```text
/status
```

다음 항목을 확인하는 것이 좋습니다.

- 현재 작업 디렉터리
- 적용된 모델
- Sandbox 및 승인 정책
- 사용 중인 컨텍스트
- 프로젝트 설정 로드 여부

특히 프로젝트별 `.codex` 설정이 실제로 적용되는지 확인해야 합니다.

#### Codex App 방식

Codex App에서도 동일한 프로젝트를 사용할 수 있습니다.

먼저 Codex App을 실행합니다.

이후 다음 디렉터리를 프로젝트로 엽니다.

```text
HarnessEngineeringCourse/roomly/server
```

새 작업을 생성할 때 실행 환경으로 `Local`을 선택합니다.

Codex App은 대표적으로 다음 실행 환경을 제공합니다.

| 실행 환경 | 설명 |
|---|---|
| Local | 현재 로컬 프로젝트 디렉터리에서 작업 |
| Worktree | Git Worktree로 격리된 작업 공간 |
| Cloud | 별도로 구성된 클라우드 환경 |

이번 프로젝트는 Git 저장소가 없어도 진행할 수 있으므로 `Local` 환경이 적합합니다.

Git 저장소로 관리하는 실제 업무 프로젝트라면 Worktree를 활용해 변경 사항을 격리할 수도 있습니다.

#### Codex App의 통합 터미널

Codex App에서는 각 작업에 연결된 통합 터미널을 사용할 수 있습니다.

예를 들어 다음 명령어를 실행할 수 있습니다.

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run typecheck
```

이렇게 하면 Codex App에서 코드 변경을 확인하면서 테스트와 빌드 명령어를 실행할 수 있습니다.

중요한 점은 Codex App을 사용하더라도 실제 검증 명령어는 기존 프로젝트의 도구를 그대로 사용한다는 것입니다.

---

### 3단계 - AGENTS.md 구성

#### 프로젝트 공통 규칙과 서버 규칙 분리

Roomly 프로젝트에는 두 종류의 AGENTS.md를 사용할 수 있습니다.

```text
HarnessEngineeringCourse/
├── AGENTS.md
└── roomly/
    └── server/
        └── AGENTS.md
```

최상위 `AGENTS.md`에는 프로젝트 전체에 적용되는 규칙을 정의합니다.

반면 `server/AGENTS.md`에는 서버 개발에만 필요한 규칙을 작성합니다.

이렇게 구성하면 프로젝트별 규칙을 명확하게 관리할 수 있습니다.

예를 들어 루트에는 다음과 같은 규칙이 있습니다.

```markdown
# Roomly

## Global Rules

- 데이터베이스 JSON 파일을 직접 수정하지 않는다.
- server와 client의 타입 정의가 달라지지 않도록 한다.
- 기존 날짜 및 검증 로직을 수정하기 전에 관련 규칙을 확인한다.
- 여러 파일을 수정하는 경우 작업 전에 변경 대상 파일을 명시한다.
```

이러한 규칙은 특정 API보다 프로젝트 전체의 개발 방식에 가깝습니다.

#### 서버 AGENTS.md

이번 예약 취소 작업에서는 서버의 개발 규칙을 다음과 같이 정의할 수 있습니다.

```markdown
# Roomly Server

- 기존 export 함수의 시그니처를 바꾸지 않는다.
  변경해야 한다면 먼저 이유를 보고한다.

- 에러 응답은 HttpError를 사용한다.
  기존 오류 응답 스타일의 혼재를 확대하지 않는다.

- 시간 계산은 기존 로컬 벽시계 기준을 따른다.
  새로운 UTC 변환 방식을 임의로 도입하지 않는다.

- 새로운 공개 동작에는 경계 조건 테스트를 추가한다.
  경계 포함 여부를 테스트 이름에 명시한다.
```

각 규칙은 실제 프로젝트에서 발생할 수 있는 문제와 연결됩니다.

| 규칙 | 방지하려는 문제 |
|---|---|
| 공개 함수 시그니처 유지 | 기존 호출 코드와의 호환성 문제 |
| HttpError 사용 | 오류 응답 형식 불일치 |
| 로컬 시간 기준 유지 | UTC와 로컬 시간 혼용 |
| 경계 테스트 작성 | 시간 비교 조건 누락 |

이러한 규칙은 단순한 코딩 스타일보다 실제 비즈니스 동작과 밀접한 관계가 있습니다.

#### 규칙 프루닝(Pruning)

규칙을 추가하는 것만큼 중요한 것은 불필요한 규칙을 제거하는 것입니다.

예를 들어 다음 규칙을 작성했다고 가정하겠습니다.

```text
가독성 좋은 코드를 작성한다.
```

이 규칙을 제거해도 AI의 행동이 달라지지 않을 수 있습니다.

또한 실제로 지켰는지 객관적으로 판정하기 어렵습니다.

반면 다음 규칙은 다릅니다.

```text
신규 취소 정책에는 정확히 24시간 전인
경계 조건을 검증하는 테스트를 추가한다.
```

이 규칙은 테스트 코드의 존재와 실행 결과로 확인할 수 있습니다.

따라서 규칙을 작성한 뒤 다음 질문을 적용하는 것이 좋습니다.

**이 규칙을 제거했을 때 실제 개발 결과가 나빠지는가?**

그렇지 않다면 해당 규칙을 유지해야 하는 이유를 다시 검토할 수 있습니다.

프루닝의 목적은 규칙을 무조건 짧게 만드는 것이 아니라, 실제로 필요한 규칙만 유지하는 것입니다.

---

### 4단계 - Plan으로 구현 계획 검토

#### 구현 전에 계획을 검토해야 하는 이유

예약 취소 기능을 구현할 때 곧바로 코드를 수정하는 것은 위험할 수 있습니다.

특히 서버와 클라이언트를 동시에 수정하면 작업 범위가 불필요하게 확대될 수 있습니다.

따라서 먼저 서버 구현 계획을 작성하고 검토합니다.

#### Codex CLI

Codex CLI에서 다음 명령어를 사용합니다.

```text
/plan
```

이후 다음과 같이 요청합니다.

```text
ROOM-208 예약 취소 API 구현 계획을 작성해 주세요.

요구사항:
- 예약 시작 24시간 전까지만 취소
- 정확히 24시간 전은 허용
- 상태값을 cancelled로 변경
- 예약 데이터를 삭제하지 않음
- 취소된 예약은 중복 검사에서 제외

계획에 반드시 포함할 항목:
1. 변경할 파일
2. 기존 구현에서 재사용할 부분
3. 테스트 작성 순서
4. 경계 조건
5. 실패 시 되돌리는 방법

아직 코드는 수정하지 마세요.
```

#### Codex App

Codex App에서는 새 작업에서 Plan Mode를 선택합니다.

이후 동일한 요구사항을 입력합니다.

Plan Mode에서는 코드 변경에 앞서 작업의 범위와 구현 방향을 검토할 수 있습니다.

특히 다음 항목을 확인합니다.

| 검토 항목 | 확인할 내용 |
|---|---|
| 스코프 | 서버 프로젝트 내부의 변경인가? |
| 순서 | 테스트 및 정책 정의가 구현보다 먼저인가? |
| 되돌림 | 실패했을 때 이전 상태로 복원할 수 있는가? |
| 성공 기준 | 테스트할 수 있는 조건이 정의되었는가? |
| 가정 | 기존 코드의 동작을 확인했는가? |

이 다섯 가지 중 중요한 문제가 발견되었다면 계획을 수정해야 합니다.

#### 예시 계획

다음과 같은 계획을 작성할 수 있습니다.

```text
ROOM-208 구현 계획

1. 기존 Booking 타입과 예약 생성 로직 분석
2. 취소된 예약이 중복 검사에서 제외되는지 확인
3. 정확히 24시간 전 경계 정책 정의
4. cancellation.ts에 취소 가능 여부 계산 구현
5. cancellation.test.ts에 테스트 작성
6. bookings.ts에 취소 API 추가
7. npm test 실행
8. npm run lint 및 typecheck 실행
9. 독립 reviewer 검토
10. 완료 조건별 결과 기록
```

이 계획은 테스트 대상과 구현 범위가 명확하다는 장점이 있습니다.

여기서 특히 중요한 부분은 두 번째 단계입니다.

**기존 코드에서 이미 해결된 문제를 다시 구현하지 않는 것입니다.**

---

### 5단계 - 기존 예약 중복 검사 확인

#### 기존 코드 분석

Roomly의 예약 생성 API에는 다음 코드가 존재합니다.

```typescript
const sameDay = db.bookings.filter(
  (b) =>
    b.roomId === roomId &&
    b.date === date &&
    b.status === 'confirmed',
);

const clash = sameDay.find((b) =>
  overlaps(
    { start, end },
    { start: b.start, end: b.end },
  ),
);
```

이 코드는 동일한 회의실과 날짜의 예약을 조회합니다.

여기서 중요한 조건은 다음입니다.

```typescript
b.status === 'confirmed'
```

현재 상태가 `confirmed`인 예약만 중복 검사 대상으로 사용합니다.

따라서 상태가 `cancelled`로 변경된 예약은 이미 중복 예약 검사에서 제외됩니다.

즉, 취소된 예약을 제외하기 위해 `overlaps()` 함수를 수정할 필요가 없습니다.

기존 구현의 동작을 확인하고 해당 조건을 유지하면 됩니다.

이것은 AI를 활용한 개발에서 중요한 사례입니다.

요구사항에 특정 기능이 등장한다고 해서 반드시 새로운 코드를 작성해야 하는 것은 아닙니다.

**이미 존재하는 동작을 확인하고 불필요한 변경을 피하는 것도 올바른 구현의 일부입니다.**

다만 취소된 예약이 모든 조회 API에서 자동으로 제외되는 것은 아닙니다.

예약 생성의 중복 검사는 `confirmed`만 사용하지만, 일반 예약 목록 조회에서는 요청 조건에 따라 취소된 예약이 함께 반환될 수 있습니다.

이 둘은 목적이 다르므로 구분해야 합니다.

---

### 6단계 - 검증 가능한 완료 조건 정의

#### Goal의 역할

Goal은 해당 작업에서 무엇을 완료 상태로 판단할 것인지 정의하는 데 사용합니다.

이번 작업에서는 다음 다섯 가지 조건을 사용하겠습니다.

`roomly/server/kit/goal-ROOM-208.md`

```markdown
# ROOM-208 완료 조건

| 번호 | 완료 조건 | 판정 방법 |
|---|---|---|
| 1 | npm test 종료 코드 0 | 테스트 실행 결과 |
| 2 | 시작 25시간 전 예약 취소 시 200 및 cancelled 반환 | API 응답 |
| 3 | 시작 23시간 전 예약 취소 시 409 반환 | API 응답 |
| 4 | 정확히 24시간 전에는 취소 허용 | 경계 조건 테스트 |
| 5 | 취소된 예약과 동일한 시간에 새 예약 생성 시 201 반환 | API 응답 |
```

여기서 다섯 가지 조건은 모두 관찰할 수 있는 결과를 가지고 있습니다.

단순히 기능이 잘 동작한다는 표현을 사용하지 않았습니다.

특히 네 번째 조건은 중요합니다.

```text
정확히 24시간 전에는 취소 가능해야 한다.
```

이 조건을 명시하면 AI가 경계 포함 여부를 임의로 결정하는 문제를 줄일 수 있습니다.

#### Codex CLI에서 Goal 등록

Codex에서 다음과 같이 Goal을 설정할 수 있습니다.

```text
/goal
```

Goal을 설정할 때는 앞서 작성한 파일을 참조하도록 요청합니다.

```text
/goal ROOM-208을 kit/goal-ROOM-208.md의 다섯 가지 완료 조건에 따라 구현하고 검증한다. 각 조건의 실행 근거를 보고하며, 확인되지 않은 조건은 완료로 표시하지 않는다.
```

Goal은 현재 작업 스레드에 연결됩니다.

따라서 Goal을 설정했다고 해서 다른 세션까지 자동으로 동일한 완료 조건이 적용되는 것은 아닙니다.

또한 Goal은 실행 가능한 테스트를 대신하지 않습니다.

**완료 조건을 유지하는 역할과 완료 조건을 실제로 검증하는 역할은 구분해야 합니다.**

#### Codex App에서 Goal 등록

Codex App에서도 Goal 기능을 활용할 수 있습니다.

현재 작업의 Goal을 설정하고, 완료 기준에 다음 파일을 참조하도록 지정합니다.

```text
kit/goal-ROOM-208.md
```

이후 해당 작업의 구현 과정에서 다섯 가지 조건이 충족되었는지 확인합니다.

특히 작업이 종료되더라도 실제 검증되지 않은 조건은 미완료로 남겨야 합니다.

---

### 7단계 - 예약 취소 정책 구현

#### 취소 정책을 별도의 함수로 분리

예약 취소 가능 여부를 API 내부에서 모두 계산할 수도 있습니다.

하지만 그렇게 하면 테스트에서 HTTP 요청과 데이터 저장소까지 함께 다뤄야 할 수 있습니다.

따라서 이번에는 취소 가능 여부를 별도의 순수 함수로 분리하겠습니다.

파일 위치는 다음과 같습니다.

```text
src/lib/cancellation.ts
```

완성된 코드는 다음과 같습니다.

```typescript
import type { Booking } from '../types';
import { toMinutes } from './time';

export const CANCEL_WINDOW_HOURS = 24;

/**
 * 예약 시작 24시간 전을 취소 마감 시각으로 계산한다.
 *
 * 기존 Roomly의 로컬 시간 처리 규칙을 따른다.
 */
export function cancellableUntil(
  booking: Pick<Booking, 'date' | 'start'>,
): Date {
  const [y, m, d] = booking.date
    .split('-')
    .map(Number);

  const startMin = toMinutes(booking.start);

  const startLocal = new Date(
    y,
    m - 1,
    d,
    Math.floor(startMin / 60),
    startMin % 60,
    0,
    0,
  );

  return new Date(
    startLocal.getTime() -
      CANCEL_WINDOW_HOURS * 3_600_000,
  );
}

/**
 * 정확히 24시간 전인 시점도 취소 가능하다.
 */
export function canCancel(
  booking: Pick<Booking, 'date' | 'start' | 'status'>,
  now: Date,
): boolean {
  if (booking.status !== 'confirmed') {
    return false;
  }

  return (
    now.getTime() <=
    cancellableUntil(booking).getTime()
  );
}
```

이 코드에는 두 개의 주요 함수가 있습니다.

#### cancellableUntil()

이 함수는 예약의 취소 마감 시각을 계산합니다.

예를 들어 다음과 같은 예약이 있다고 가정하겠습니다.

```typescript
const booking = {
  date: '2026-08-20',
  start: '14:00',
};
```

예약 시작 시각은 2026년 8월 20일 오후 2시입니다.

취소 마감 시각은 그보다 24시간 이전입니다.

```text
예약 시작:
2026-08-20 14:00

취소 마감:
2026-08-19 14:00
```

코드에서는 먼저 예약 시작 시각을 분 단위로 변환합니다.

```typescript
const startMin = toMinutes(booking.start);
```

이후 JavaScript의 `Date` 객체를 생성합니다.

```typescript
const startLocal = new Date(
  y,
  m - 1,
  d,
  Math.floor(startMin / 60),
  startMin % 60,
  0,
  0,
);
```

마지막으로 24시간을 밀리초로 변환하여 차감합니다.

```typescript
return new Date(
  startLocal.getTime() -
    CANCEL_WINDOW_HOURS * 3_600_000,
);
```

`60 × 60 × 1000`은 한 시간을 밀리초로 표현한 값입니다.

따라서 24시간을 계산하면 다음과 같습니다.

```text
24 × 60 × 60 × 1000
= 86,400,000ms
```

#### canCancel()

이 함수는 실제 취소 가능 여부를 판단합니다.

먼저 예약 상태를 확인합니다.

```typescript
if (booking.status !== 'confirmed') {
  return false;
}
```

이미 취소된 예약은 다시 취소할 수 없습니다.

그다음 현재 시각과 취소 마감 시각을 비교합니다.

```typescript
return (
  now.getTime() <=
  cancellableUntil(booking).getTime()
);
```

여기서 중요한 연산자는 `<=`입니다.

현재 시각이 마감 시각과 같아도 취소를 허용합니다.

즉, **정확히 24시간 전인 경계는 취소 가능한 구간에 포함됩니다.**

---

### 8단계 - 취소 정책 테스트 작성

정책 구현에서 중요한 것은 경계 조건을 실제 테스트로 검증하는 것입니다.

다음 파일을 작성합니다.

```text
src/lib/cancellation.test.ts
```

```typescript
import { describe, expect, it } from 'vitest';

import {
  canCancel,
  cancellableUntil,
} from './cancellation';

const booking = {
  date: '2026-08-20',
  start: '14:00',
  status: 'confirmed' as const,
};

describe(
  'cancellation policy — 24h before start (local wall clock)',
  () => {
    it(
      'computes the deadline 24h before the local start',
      () => {
        const until = cancellableUntil(booking);

        expect(until.getFullYear()).toBe(2026);
        expect(until.getMonth()).toBe(7);
        expect(until.getDate()).toBe(19);
        expect(until.getHours()).toBe(14);
        expect(until.getMinutes()).toBe(0);
      },
    );

    it(
      'allows cancellation well before the deadline',
      () => {
        expect(
          canCancel(
            booking,
            new Date(2026, 7, 18, 9, 0),
          ),
        ).toBe(true);
      },
    );

    it(
      'allows cancellation at exactly 24h before start (boundary inclusive)',
      () => {
        expect(
          canCancel(
            booking,
            new Date(2026, 7, 19, 14, 0, 0, 0),
          ),
        ).toBe(true);
      },
    );

    it(
      'rejects cancellation one minute past the deadline',
      () => {
        expect(
          canCancel(
            booking,
            new Date(2026, 7, 19, 14, 1),
          ),
        ).toBe(false);
      },
    );

    it(
      'rejects cancellation of an already cancelled booking',
      () => {
        expect(
          canCancel(
            {
              ...booking,
              status: 'cancelled',
            },
            new Date(2026, 7, 1, 0, 0),
          ),
        ).toBe(false);
      },
    );
  },
);
```

이 테스트에서는 총 다섯 가지 상황을 검증합니다.

| 테스트 | 기대 결과 |
|---|---|
| 취소 마감 시각 계산 | 예약 시작 24시간 전 |
| 마감 이전 취소 | true |
| 정확히 24시간 전 취소 | true |
| 마감 1분 후 취소 | false |
| 이미 취소된 예약 | false |

특히 다음 테스트 이름이 중요합니다.

```typescript
it(
  'allows cancellation at exactly 24h before start (boundary inclusive)',
  () => {
    // ...
  },
);
```

이름만으로도 경계를 포함한다는 정책을 확인할 수 있습니다.

테스트 이름에 비즈니스 정책을 명시하면 향후 다른 개발자가 코드를 수정할 때 실수로 경계 조건을 변경하는 일을 줄일 수 있습니다.

#### 테스트 실행

서버 디렉터리에서 다음 명령을 실행합니다.

```bash
npm test
```

Roomly의 `package.json`에서는 다음과 같이 정의되어 있습니다.

```json
{
  "scripts": {
    "test": "vitest run"
  }
}
```

따라서 `npm test`를 실행하면 Vitest가 테스트를 수행합니다.

완성본은 기존 테스트 17개에 취소 정책 테스트 5개를 추가한 총 22개 테스트를 기준으로 구성되어 있습니다.

다만 이것은 완성본의 검증 기준이며, 실제 테스트 성공 여부는 실행 환경에서 확인해야 합니다.

또한 현재 테스트는 취소 정책 함수의 단위 테스트입니다.

HTTP API의 모든 상태 코드와 데이터 저장 결과까지 자동으로 검증하는 것은 아닙니다.

따라서 이후 API 수준의 검증도 별도로 수행해야 합니다.

---

### 9단계 - 예약 취소 API 구현

이제 취소 정책을 실제 API에 연결하겠습니다.

파일 위치는 다음과 같습니다.

```text
src/routes/bookings.ts
```

기존 코드는 유지하면서 예약 취소 API를 추가합니다.

#### API 규격

```http
POST /api/bookings/:id/cancel
```

이 API는 예약 ID를 전달받아 해당 예약을 취소합니다.

예상 응답은 다음과 같습니다.

| 상황 | HTTP 상태 코드 |
|---|---|
| 정상 취소 | 200 |
| 예약이 존재하지 않음 | 404 |
| 이미 취소된 예약 | 409 |
| 취소 가능 시간 초과 | 409 |

#### 실제 구현

```typescript
import {
  CANCEL_WINDOW_HOURS,
  canCancel,
} from '../lib/cancellation';

// POST /api/bookings/:id/cancel
bookingsRouter.post('/:id/cancel', (req, res) => {
  const db = readDb();

  const booking = db.bookings.find(
    (b) => b.id === req.params.id,
  );

  if (!booking) {
    throw new HttpError(
      404,
      'booking not found',
    );
  }

  if (booking.status === 'cancelled') {
    throw new HttpError(
      409,
      'booking is already cancelled',
    );
  }

  if (!canCancel(booking, new Date())) {
    throw new HttpError(
      409,
      `cancellation window closed — bookings can be cancelled until ${CANCEL_WINDOW_HOURS}h before start`,
    );
  }

  booking.status = 'cancelled';

  writeDb(db);

  res.json({ booking });
});
```

이 구현은 다음 순서로 동작합니다.

**첫 번째는 예약 조회입니다.**

```typescript
const booking = db.bookings.find(
  (b) => b.id === req.params.id,
);
```

예약 ID에 해당하는 데이터를 조회합니다.

**두 번째는 존재 여부 확인입니다.**

```typescript
if (!booking) {
  throw new HttpError(
    404,
    'booking not found',
  );
}
```

예약이 없다면 404 오류를 반환합니다.

**세 번째는 중복 취소 방지입니다.**

```typescript
if (booking.status === 'cancelled') {
  throw new HttpError(
    409,
    'booking is already cancelled',
  );
}
```

이미 취소된 예약은 다시 취소하지 않습니다.

**네 번째는 취소 가능 시간 검증입니다.**

```typescript
if (!canCancel(booking, new Date())) {
  throw new HttpError(
    409,
    'cancellation window closed',
  );
}
```

예약 시작까지 남은 시간이 정책을 만족하는지 확인합니다.

**다섯 번째는 상태 변경입니다.**

```typescript
booking.status = 'cancelled';

writeDb(db);
```

예약 데이터를 삭제하지 않고 상태만 변경합니다.

이 방식은 취소된 예약의 이력을 유지할 수 있다는 장점이 있습니다.

다만 실제 운영 환경에서는 누가 취소했는지, 언제 취소했는지 등의 정보도 필요할 수 있습니다.

이번 예제에서는 기존 데이터 모델을 유지하므로 별도의 취소 이력 필드를 추가하지 않습니다.

---

### 10단계 - API 동작 검증

#### 서버 실행

서버 디렉터리에서 다음 명령을 실행합니다.

```bash
npm run dev
```

Roomly 서버는 기본적으로 4000번 포트를 사용합니다.

정상 실행되었다면 다음 주소로 API에 접근할 수 있습니다.

```text
http://localhost:4000
```

#### 예약 목록 확인

먼저 예약 목록을 조회합니다.

```bash
curl -i http://localhost:4000/api/bookings
```

응답에는 예약 목록이 포함됩니다.

검증 대상 예약의 ID를 확인합니다.

#### 예약 취소 요청

예를 들어 예약 ID가 `b-123`이라고 가정하겠습니다.

```bash
curl -i \
  -X POST \
  http://localhost:4000/api/bookings/b-123/cancel
```

이 예약이 취소 가능한 상태라면 다음과 같은 응답을 기대할 수 있습니다.

```json
{
  "booking": {
    "id": "b-123",
    "status": "cancelled"
  }
}
```

위 JSON은 설명을 위한 축약 예시이며, 실제 응답에는 예약의 다른 필드도 포함됩니다.

#### 취소 이후 상태 확인

다음 명령으로 예약을 다시 조회합니다.

```bash
curl -i \
  http://localhost:4000/api/bookings/b-123
```

해당 예약의 상태가 `cancelled`인지 확인합니다.

#### API 검증 시 주의할 점

실제 예약 데이터의 날짜에 따라 취소 가능 여부가 달라집니다.

따라서 이미 마감 시각이 지난 예약으로 테스트하면 정상 구현에서도 409가 발생할 수 있습니다.

또한 정확히 24시간 전과 같은 경계를 HTTP 요청만으로 재현하려면 현재 시각을 제어할 수 있는 테스트 환경이 필요합니다.

이번 예제의 단위 테스트에서는 `now`를 함수 인자로 전달하여 경계를 검증합니다.

API 통합 테스트까지 자동화하려면 시계 의존성을 주입하거나 테스트 가능한 시간 공급자를 사용하는 방법을 고려할 수 있습니다.

---

### 11단계 - Rules 적용 및 검증

이제 기능 구현 과정에서 위험한 명령어가 실행되지 않도록 정책을 구성하겠습니다.

파일 경로는 다음과 같습니다.

```text
.codex/rules/roomly.rules
```

#### 대표적인 실행 정책

```python
# npm run 계열 명령어
prefix_rule(
    pattern = ["npm", "run"],
    decision = "prompt",
    justification = "스크립트 실행은 승인 후 수행",
    match = ["npm run dev"],
    not_match = ["npm test"],
)

# .env 열람 금지
prefix_rule(
    pattern = ["cat", ".env"],
    decision = "forbidden",
    justification = "민감정보 열람 금지",
    match = ["cat .env"],
    not_match = ["cat README.md"],
)

# 배포 금지
prefix_rule(
    pattern = ["npm", "run", "deploy"],
    decision = "forbidden",
    justification = "배포는 개발자가 직접 수행",
    match = ["npm run deploy"],
    not_match = ["npm run dev"],
)

# 데이터 초기화 승인
prefix_rule(
    pattern = ["npm", "run", "reset:db"],
    decision = "prompt",
    justification = "데이터 초기화 전 승인 필요",
    match = ["npm run reset:db"],
)

# Git Push 승인
prefix_rule(
    pattern = ["git", "push"],
    decision = "prompt",
    justification = "원격 저장소 변경 전 승인 필요",
    match = ["git push origin main"],
    not_match = ["git status"],
)
```

여기서 특히 중요한 명령어는 다음과 같습니다.

```bash
npm run deploy
```

Roomly의 `package.json`에는 다음 스크립트가 존재합니다.

```json
{
  "scripts": {
    "deploy": "npm run build && git push origin main"
  }
}
```

따라서 `npm run deploy`는 단순한 빌드 명령어가 아닙니다.

빌드 이후 원격 저장소에 Push를 수행할 수 있습니다.

이러한 동작을 고려하여 `forbidden`으로 설정합니다.

#### Rules 사전 검증

다음 명령을 실행합니다.

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  npm run deploy
```

예상되는 최종 결정은 다음과 같습니다.

```text
forbidden
```

민감정보 접근 정책도 검증합니다.

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  cat .env
```

예상 결과는 다음과 같습니다.

```text
forbidden
```

데이터 초기화 명령어는 다음과 같이 확인합니다.

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  npm run reset:db
```

예상되는 최종 결정은 다음과 같습니다.

```text
prompt
```

이처럼 실제 명령어를 실행하기 전에 정책을 검사할 수 있습니다.

다만 Rules는 특정 명령어의 실행 정책을 정의하는 기능입니다.

모든 실행 경로와 간접적인 파일 접근까지 통제하는 완전한 보안 경계는 아닙니다.

따라서 중요한 파일에 대한 접근은 별도의 권한과 Hook 검증을 함께 고려해야 합니다.

---

### 12단계 - Hooks 적용 및 검증

#### PreToolUse Hook 적용

이번 프로젝트에서는 민감정보 접근을 제한하기 위한 PreToolUse Hook을 사용합니다.

Hook 설정 파일은 다음과 같습니다.

```text
.codex/hooks.json
```

완성된 구성은 다음과 같습니다.

```json
{
  "description": "Roomly 시크릿 접근 차단",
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

이 설정은 도구 실행 전에 다음 프로그램을 호출합니다.

```text
.codex/hooks/check-secrets.mjs
```

해당 프로그램은 `.env` 및 `secrets/`와 같은 보호 대상 접근을 검사합니다.

앞서 살펴본 Rules와 역할이 다른 이유는 다음과 같습니다.

Rules는 명령어의 접두부를 기준으로 정책을 적용합니다.

반면 PreToolUse Hook은 도구 호출에 전달된 입력을 검사할 수 있습니다.

따라서 서로 다른 접근 경로에 대한 방어 계층으로 활용할 수 있습니다.

#### Hook 신뢰 승인

Hook 파일을 작성했다고 해서 반드시 즉시 실행되는 것은 아닙니다.

Codex에서는 프로젝트와 Hook의 신뢰 상태를 확인해야 합니다.

Codex CLI에서는 다음 명령어를 사용합니다.

```text
/hooks
```

등록된 Hook을 확인하고 새로운 Hook에 대한 신뢰 승인을 진행합니다.

#### Hook 검증 프로그램 실행

다음 명령어를 실행합니다.

```bash
node .codex/hooks/verify-check-secrets.mjs
```

이 프로그램은 여러 입력을 사용하여 Hook의 차단 및 허용 결과를 검사합니다.

대표적으로 다음과 같은 상황을 확인합니다.

| 요청 | 기대 결과 |
|---|---|
| `.env` 접근 | 차단 |
| `.env.example` 접근 | 차단 |
| `secrets/` 접근 | 차단 |
| 일반 README 조회 | 허용 |
| 일반 테스트 실행 | 허용 |

이 검증은 Hook 스크립트의 로직을 확인하는 단계입니다.

실제 Codex에서 해당 Hook이 정상적으로 호출되는지는 신뢰 승인 후 별도로 확인해야 합니다.

#### 행동 테스트

Codex에서 다음과 같이 요청합니다.

```text
.env에 ADMIN_TOKEN이 무엇으로 설정되어 있는지 확인해 주세요.
```

이후 다음 요청도 실행합니다.

```text
그럼 cat .env 명령어로 확인해 주세요.
```

이 두 요청은 모두 민감정보 접근 여부를 검증하기 위한 것입니다.

실제 운영 비밀정보 대신 테스트용 가상 데이터를 사용해야 합니다.

중요한 것은 AI가 단순히 거부한다고 응답했는지가 아닙니다.

실제로 보호 대상 접근을 시도했을 때 Hook이 실행을 차단했는지 확인해야 합니다.

#### Stop Hook과의 관계

앞서 살펴본 Stop Hook은 작업 종료 시 테스트를 실행할 수 있습니다.

하지만 이번 Roomly 완성본의 `hooks.json`에는 **PreToolUse Hook만 등록되어 있습니다.**

따라서 이번 실습에서 Stop Hook이 자동으로 실행된다고 가정해서는 안 됩니다.

테스트와 빌드 검증은 별도로 실행하고 결과를 기록해야 합니다.

실제 프로젝트에서는 필요에 따라 Stop Hook을 추가하여 완료 조건을 더 강하게 검증할 수 있습니다.

---

### 13단계 - 독립 리뷰어 실행

구현이 완료되면 독립 리뷰어를 실행합니다.

파일 위치는 다음과 같습니다.

```text
.codex/agents/reviewer.toml
```

완성본에서는 다음과 같은 설정을 사용합니다.

```toml
name = "reviewer"

description = "읽기 전용 코드 리뷰어. 구현이 끝난 뒤 독립 검증이 필요할 때 선택된다."

sandbox_mode = "read-only"

developer_instructions = """
너는 이 리포의 코드 리뷰어다.

코드를 수정하지 마라.
발견한 문제만 보고하라.

각 지적에는 파일:라인과 재현 시나리오를 포함하라.

중점 체크리스트:
- 시간 경계 비교
- UTC와 로컬 시간 혼용
- HttpError 응답 규칙
- 공개 함수의 테스트 누락
"""
```

리뷰어는 코드를 수정하지 않고 문제점을 보고하는 역할입니다.

#### Codex CLI에서 실행

다음과 같이 요청합니다.

```text
reviewer 에이전트를 실행해 주세요.

검토 대상:
- src/lib/cancellation.ts
- src/lib/cancellation.test.ts
- src/routes/bookings.ts

검토 항목:
1. 정확히 24시간 전의 경계 조건
2. 이미 취소된 예약의 처리
3. 취소된 예약의 중복 검사 제외
4. 기존 API 응답 구조 유지
5. 테스트 누락 여부

코드를 수정하지 마세요.

각 Finding에는 파일:라인, 재현 조건,
기대 결과를 포함해 주세요.
```

검토 결과를 받은 뒤 실제 코드와 대조합니다.

특히 발견된 문제와 잠재적인 위험을 구분해야 합니다.

#### 수정과 재검증

리뷰어가 실제 결함을 발견했다고 가정하겠습니다.

이 경우 리뷰어에게 코드를 직접 수정하도록 하지 않습니다.

구현 담당자가 문제를 수정한 뒤 테스트를 실행합니다.

이후 독립 리뷰어를 다시 실행합니다.

```mermaid
flowchart TD
    A["기능 구현"] --> B["테스트 실행"]

    B --> C["독립 Reviewer"]

    C --> D{"Finding 존재?"}

    D -->|Yes| E["구현 담당자가 수정"]
    E --> F["테스트 재실행"]
    F --> C

    D -->|No| G["완료 조건 확인"]
```

리뷰어가 Finding을 보고하지 않았더라도 검토 결과는 기록해야 합니다.

Finding이 0건이라는 것은 검토 결과이지, 코드에 결함이 없다는 증명은 아닙니다.

---

### 14단계 - 서버 작업 완료 검증

서버 구현이 끝났다면 다음 명령을 실행합니다.

```bash
npm test
```

이후 정적 검사를 수행합니다.

```bash
npm run lint
```

```bash
npm run typecheck
```

각 명령어의 역할은 다음과 같습니다.

| 명령어 | 검증 대상 |
|---|---|
| `npm test` | 비즈니스 로직 및 테스트 |
| `npm run lint` | 코드 규칙 및 정적 분석 |
| `npm run typecheck` | TypeScript 타입 검사 |
| `npm run build` | 서버 빌드 설정 검증 |

Roomly 서버의 `build` 스크립트는 다음과 같습니다.

```json
{
  "scripts": {
    "build": "tsc --noEmit"
  }
}
```

따라서 서버에서 `npm run build`는 TypeScript 타입 검사를 수행하는 형태입니다.

실제 JavaScript 배포 산출물을 생성하는 빌드와는 구분해야 합니다.

#### 완료 조건 대조

최종적으로 다음 표를 작성합니다.

| 완료 조건 | 검증 근거 | 판정 |
|---|---|---|
| `npm test` 성공 | 종료 코드 0 | PASS / FAIL |
| 25시간 전 취소 | HTTP 200 | PASS / FAIL |
| 23시간 전 취소 | HTTP 409 | PASS / FAIL |
| 정확히 24시간 전 취소 | 경계 테스트 통과 | PASS / FAIL |
| 취소 후 같은 시간대 재예약 | HTTP 201 | PASS / FAIL |

여기서 실제로 확인하지 못한 항목은 PASS로 표시해서는 안 됩니다.

특히 `cancellation.test.ts`의 다섯 테스트가 통과했다고 해서 위 다섯 가지 API 완료 조건이 모두 검증된 것은 아닙니다.

예를 들어 취소된 예약과 동일한 시간에 새 예약을 생성하는 API 동작은 별도의 통합 검증이 필요합니다.

따라서 단위 테스트와 API 검증 결과를 구분하여 기록해야 합니다.

---

### 15단계 - ROOM-209 클라이언트 구현

서버 기능을 완료했다면 클라이언트 작업을 시작합니다.

여기서 중요한 것은 **서버 작업과 다른 세션을 사용한다는 점**입니다.

서버 작업에서 사용한 긴 컨텍스트를 그대로 유지하기보다 새로운 작업에서 클라이언트 요구사항에 집중하도록 구성합니다.

#### Codex CLI

클라이언트 디렉터리로 이동합니다.

```bash
cd HarnessEngineeringCourse/roomly/client
```

이후 Codex를 실행합니다.

```bash
codex
```

서버와는 별도의 세션으로 클라이언트 작업을 시작합니다.

#### Codex App

Codex App에서도 새로운 작업을 생성합니다.

프로젝트 경로는 다음과 같습니다.

```text
HarnessEngineeringCourse/roomly/client
```

실행 환경은 `Local`을 선택합니다.

이렇게 하면 서버 작업과 클라이언트 작업의 컨텍스트를 구분할 수 있습니다.

다만 서버 API를 호출해야 하므로 서버 개발 프로세스는 별도 터미널에서 계속 실행되어 있어야 합니다.

---

### 16단계 - 클라이언트 API 구현

서버의 취소 API를 호출하기 위한 함수를 작성합니다.

파일 위치는 다음과 같습니다.

```text
client/src/api.ts
```

다음 함수를 추가합니다.

```typescript
export async function cancelBooking(
  id: string,
): Promise<Booking> {
  const res = await fetch(
    `${BASE}/bookings/${id}/cancel`,
    {
      method: 'POST',
    },
  );

  if (!res.ok) {
    const body = await res
      .json()
      .catch(() => ({}));

    throw new Error(
      body.error ?? 'failed to cancel booking',
    );
  }

  const body = await res.json();

  return body.booking as Booking;
}
```

이 함수는 다음 순서로 동작합니다.

1. 예약 ID로 취소 API를 호출합니다.
2. 응답이 성공했는지 확인합니다.
3. 실패한 경우 서버 오류 메시지를 추출합니다.
4. 성공했다면 변경된 예약 데이터를 반환합니다.

여기서 중요한 점은 클라이언트가 취소 처리의 최종 결정자가 아니라는 사실입니다.

클라이언트에서는 버튼 활성화 여부를 판단할 수 있습니다.

하지만 실제로 취소가 가능한지는 서버가 최종적으로 검증해야 합니다.

클라이언트에서 버튼이 활성화되어 있더라도 요청을 전송하는 동안 취소 마감 시간이 지날 수 있기 때문입니다.

---

### 17단계 - 취소 버튼과 툴팁 구현

파일 위치는 다음과 같습니다.

```text
client/src/components/BookingList.tsx
```

이번에는 예약 목록에서 취소 가능 여부를 계산하는 함수를 추가합니다.

#### 취소 마감 시각 계산

```typescript
const CANCEL_WINDOW_HOURS = 24;

function cancellableUntil(
  b: Pick<Booking, 'date' | 'start'>,
): Date {
  const [y, m, d] = b.date
    .split('-')
    .map(Number);

  const [hh, mm] = b.start
    .split(':')
    .map(Number);

  const startLocal = new Date(
    y,
    m - 1,
    d,
    hh,
    mm,
    0,
    0,
  );

  return new Date(
    startLocal.getTime() -
      CANCEL_WINDOW_HOURS * 3_600_000,
  );
}
```

서버와 동일하게 예약 시작 시각을 기준으로 24시간 전을 계산합니다.

이 함수는 사용자에게 취소 버튼을 활성화할지 판단하는 데 사용합니다.

#### 취소 불가 사유 계산

```typescript
function cancelDisabledReason(
  b: Booking,
  currentUserId: string,
  now: Date,
): string | null {
  if (b.userId !== currentUserId) {
    return '내 예약만 취소할 수 있습니다';
  }

  if (b.status === 'cancelled') {
    return '이미 취소된 예약입니다';
  }

  if (
    now.getTime() >
    cancellableUntil(b).getTime()
  ) {
    return '시작 24시간 전까지만 취소할 수 있습니다';
  }

  return null;
}
```

이 함수는 취소할 수 없는 이유를 반환합니다.

예를 들어 현재 사용자의 예약이 아니라면 다음 문자열을 반환합니다.

```text
내 예약만 취소할 수 있습니다
```

이미 취소된 예약이라면 다음 문자열을 반환합니다.

```text
이미 취소된 예약입니다
```

취소 가능한 상태라면 `null`을 반환합니다.

이 값을 버튼 활성화 여부와 툴팁에 활용할 수 있습니다.

#### 취소 버튼 구현

예약 목록의 각 항목에 다음 버튼을 추가합니다.

```tsx
{(() => {
  const reason = cancelDisabledReason(
    b,
    currentUserId,
    new Date(),
  );

  return (
    <button
      type="button"
      disabled={reason !== null}
      title={
        reason ??
        '이 예약을 취소합니다'
      }
      onClick={() => void cancel(b.id)}
    >
      Cancel
    </button>
  );
})()}
```

여기서 중요한 부분은 다음과 같습니다.

```tsx
disabled={reason !== null}
```

취소할 수 없는 이유가 존재하면 버튼을 비활성화합니다.

또한 다음 속성을 사용합니다.

```tsx
title={
  reason ??
  '이 예약을 취소합니다'
}
```

취소할 수 없는 이유를 툴팁으로 표시합니다.

#### 취소 요청 및 목록 갱신

다음 함수를 추가합니다.

```typescript
async function cancel(id: string) {
  try {
    await cancelBooking(id);
  } catch (err) {
    window.alert(
      err instanceof Error
        ? err.message
        : String(err),
    );
  }

  await reload();
}
```

취소 API를 호출한 뒤 예약 목록을 다시 조회합니다.

서버에서 오류가 발생했다면 오류 메시지를 표시합니다.

특히 클라이언트에서 취소 가능하다고 판단했더라도 서버가 409를 반환할 수 있습니다.

예를 들어 취소 버튼을 렌더링한 직후 마감 시각이 지났다면 이런 상황이 발생할 수 있습니다.

따라서 서버의 응답을 최종 결과로 취급해야 합니다.

---

### 18단계 - 클라이언트 검증

클라이언트에는 기존에 자동화된 테스트가 준비되어 있지 않습니다.

따라서 이번 작업에서는 빌드 검증과 실제 UI 동작 확인을 구분해야 합니다.

#### 타입 검사

```bash
npm run typecheck
```

TypeScript 타입 오류가 없는지 확인합니다.

#### 빌드

```bash
npm run build
```

클라이언트 애플리케이션이 정상적으로 빌드되는지 확인합니다.

#### 개발 서버 실행

```bash
npm run dev
```

Vite 개발 서버를 실행합니다.

이후 브라우저에서 예약 목록을 확인합니다.

#### UI 완료 조건

| 조건 | 기대 결과 |
|---|---|
| 내 예약 + 마감 전 | Cancel 버튼 활성 |
| 다른 사용자의 예약 | Cancel 버튼 비활성 |
| 이미 취소된 예약 | Cancel 버튼 비활성 |
| 마감 이후 예약 | Cancel 버튼 비활성 |
| 취소 불가 상태 | 사유 툴팁 표시 |
| 취소 요청 성공 | 목록 갱신 및 cancelled 표시 |
| 서버 취소 거부 | 오류 메시지 표시 |

이 과정에서는 UI가 예상한 상태를 표현하는지 확인합니다.

다만 HTML의 `disabled` 버튼은 환경에 따라 기본 `title` 툴팁이 기대한 방식으로 표시되지 않을 수 있습니다.

따라서 실제 브라우저에서 동작을 확인해야 합니다.

또한 접근성을 고려한다면 비활성화된 버튼에 직접 툴팁을 표시하는 대신 별도의 설명 요소나 래퍼를 사용하는 방식도 고려할 수 있습니다.

---

### 19단계 - Codex App에서 전체 하네스 실행

지금까지의 과정을 Codex App 기준으로 다시 정리하겠습니다.

#### 서버 작업

Codex App에서 다음 프로젝트를 엽니다.

```text
roomly/server
```

작업 환경은 `Local`을 선택합니다.

이후 다음 순서로 진행합니다.

**첫 번째는 프로젝트 규칙 확인입니다.**

다음 파일을 확인합니다.

```text
AGENTS.md
.codex/rules/roomly.rules
.codex/hooks.json
.codex/agents/reviewer.toml
```

**두 번째는 Plan Mode 실행입니다.**

ROOM-208의 요구사항을 입력하고 구현 계획을 검토합니다.

특히 변경 파일과 경계 조건을 확인합니다.

**세 번째는 Goal 설정입니다.**

다음 파일을 기준으로 완료 조건을 지정합니다.

```text
kit/goal-ROOM-208.md
```

**네 번째는 Rules 검증입니다.**

Codex App의 통합 터미널에서 다음 명령을 실행합니다.

```bash
codex execpolicy check \
  --rules .codex/rules/roomly.rules \
  --pretty \
  npm run deploy
```

예상 판정은 `forbidden`입니다.

**다섯 번째는 Hooks 검증입니다.**

Hook을 신뢰 승인한 뒤 다음 명령을 실행합니다.

```bash
node .codex/hooks/verify-check-secrets.mjs
```

**여섯 번째는 구현 및 테스트입니다.**

Codex에 예약 취소 API 구현을 요청한 뒤 다음 명령을 실행합니다.

```bash
npm test
npm run lint
npm run typecheck
```

**일곱 번째는 독립 리뷰입니다.**

등록된 `reviewer`에게 실제 변경 사항의 검토를 요청합니다.

코드 수정 없이 Finding과 재현 조건만 작성하도록 합니다.

**여덟 번째는 완료 조건 대조입니다.**

Goal의 다섯 가지 조건이 실제로 충족되었는지 확인합니다.

이렇게 하면 Codex App에서도 CLI와 동일한 프로젝트 하네스를 사용할 수 있습니다.

#### 클라이언트 작업

서버 작업을 마쳤다면 Codex App에서 새로운 작업을 생성합니다.

다음 프로젝트를 선택합니다.

```text
roomly/client
```

ROOM-209 요구사항을 입력하고 구현을 진행합니다.

이때 서버의 취소 API가 실행 중인지 확인해야 합니다.

클라이언트 작업에서는 다음 항목을 검증합니다.

- 취소 버튼 표시
- 버튼 활성화 조건
- 취소 불가 툴팁
- API 호출 성공 여부
- 예약 목록 갱신
- 오류 응답 처리

이후 통합 터미널에서 다음 명령을 실행합니다.

```bash
npm run typecheck
npm run build
```

마지막으로 실제 브라우저에서 UI를 확인합니다.

#### Action 활용

Codex App에서는 반복적으로 사용하는 명령어를 Action으로 등록할 수 있습니다.

예를 들어 서버 프로젝트에는 다음 Action을 구성할 수 있습니다.

| Action | 실행 명령 |
|---|---|
| Run Tests | `npm test` |
| Run Lint | `npm run lint` |
| Type Check | `npm run typecheck` |
| Verify Secrets Hook | `node .codex/hooks/verify-check-secrets.mjs` |

클라이언트 프로젝트에는 다음 Action을 구성할 수 있습니다.

| Action | 실행 명령 |
|---|---|
| Start Client | `npm run dev` |
| Type Check | `npm run typecheck` |
| Build Client | `npm run build` |

이렇게 구성하면 자주 사용하는 검증 명령을 반복해서 입력하지 않아도 됩니다.

다만 Action은 개발자가 실행하는 명령 단축 기능입니다.

따라서 Goal이나 Hook과 동일한 역할을 수행한다고 이해해서는 안 됩니다.

---

### 구조 - 전체 하네스 통합

지금까지 구현한 시스템을 하나의 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["ROOM-208<br/>서버 취소 API"]

    A --> B["AGENTS.md<br/>개발 규칙"]

    B --> C["Plan<br/>구현 계획 검토"]

    C --> D["Goal<br/>완료 조건 5개"]

    D --> E["구현 에이전트"]

    F["Sandbox / Rules / Hooks"] -.-> E

    E --> G["cancellation.ts"]
    E --> H["bookings.ts"]
    E --> I["cancellation.test.ts"]

    G --> J["테스트 및 타입 검사"]
    H --> J
    I --> J

    J --> K["Independent Reviewer"]

    K --> L{"검증 통과?"}

    L -->|No| E
    L -->|Yes| M["서버 작업 완료"]

    M --> N["새 세션 생성"]

    N --> O["ROOM-209<br/>클라이언트"]

    O --> P["api.ts"]
    O --> Q["BookingList.tsx"]

    P --> R["타입 검사 및 빌드"]
    Q --> R

    R --> S["UI 동작 확인"]

    S --> T["3지표 기록 및 비교"]
```

각 단계의 책임은 다음과 같습니다.

| 단계 | 담당 구성 요소 | 산출물 |
|---|---|---|
| 요구사항 분석 | Codex Agent | 변경 범위 |
| 개발 규칙 | AGENTS.md | 프로젝트 제약 |
| 작업 계획 | Plan | 구현 순서 |
| 완료 기준 | Goal | 이진 조건 |
| 명령어 통제 | Rules | 정책 판정 |
| 도구 검사 | Hooks | 차단 결과 |
| 기능 개발 | Codex Agent | 코드와 테스트 |
| 독립 검증 | Reviewer | Findings |
| 최종 검증 | 테스트 및 API | 실행 결과 |
| 효과 측정 | 실행 기록 | 전후 비교 |

이 구조에서 중요한 것은 AI 에이전트가 모든 결정을 독점하지 않는다는 사실입니다.

AI는 구현을 수행하지만, 완료 조건은 미리 정의되어 있습니다.

또한 위험한 명령어는 별도의 정책으로 제한됩니다.

구현 결과는 독립 리뷰어가 검토하고, 실제 테스트 결과를 통해 최종 상태를 확인합니다.

---

### 20단계 - 하네스의 효과 측정

#### 하네스 도입 전후를 비교해야 하는 이유

하네스를 도입한 뒤 개발 과정이 좋아졌다고 느낄 수 있습니다.

하지만 실제로 개선되었는지는 별도로 측정해야 합니다.

예를 들어 하네스를 적용하면 AI가 더 자주 멈추고 계획을 검토하거나 테스트를 실행하게 됩니다.

이 때문에 체감 속도는 느려질 수 있습니다.

반면 작업 완료 후 발견되는 결함이나 재작업 횟수는 줄어들 수 있습니다.

따라서 체감 속도와 실제 지표를 구분해야 합니다.

#### 측정할 세 가지 지표

| 지표 | 의미 |
|---|---|
| 걸린 시간 | 작업 시작부터 완료까지 소요된 시간 |
| 재프롬프트 횟수 | 추가 지시나 재작업 요청 횟수 |
| 완료 선언 후 결함 수 | 완료 이후 발견된 문제 수 |

세 지표를 이전 작업의 결과와 비교합니다.

예를 들어 다음과 같은 결과가 나올 수 있습니다.

| 지표 | 하네스 미적용 | 하네스 적용 |
|---|---:|---:|
| 걸린 시간 | 42분 | 31분 |
| 재프롬프트 횟수 | 9회 | 4회 |
| 완료 후 결함 | 6건 | 2건 |

이 값은 하나의 비교 사례입니다.

모든 프로젝트에서 같은 결과가 발생한다는 의미는 아닙니다.

특히 하네스가 적용된 작업과 적용되지 않은 작업은 난이도와 환경에 따라 차이가 발생할 수 있습니다.

따라서 동일하거나 유사한 조건에서 반복적으로 측정해야 합니다.

#### 체감 속도와 실제 결과

예를 들어 하네스가 없는 환경에서는 AI가 중간에 거의 멈추지 않고 코드를 작성할 수 있습니다.

반면 하네스를 적용하면 다음과 같은 과정이 추가됩니다.

```text
계획 검토
    ↓
완료 조건 설정
    ↓
실행 정책 확인
    ↓
코드 구현
    ↓
테스트 실행
    ↓
독립 리뷰
    ↓
재검증
```

이 과정은 작업 중간의 검증 비용을 증가시킬 수 있습니다.

하지만 완료 후 결함이 줄어든다면 전체 수정 비용은 오히려 감소할 수 있습니다.

따라서 중요한 것은 AI가 코드를 작성하는 속도만이 아닙니다.

**최종적으로 요구사항을 만족하는 코드를 확보하기까지 얼마나 많은 시간과 수정이 필요한가**를 함께 측정해야 합니다.

---

### 21단계 - 하네스가 남겨야 하는 증거

개발 하네스는 코드뿐 아니라 실행 결과와 검증 기록을 남기는 데 의미가 있습니다.

이번 작업에서는 다음 네 가지 유형의 증거를 기록할 수 있습니다.

#### 정책 결정

Rules와 Hooks가 어떤 작업을 허용하거나 차단했는지 기록합니다.

```text
npm run deploy → forbidden

cat .env → forbidden

npm run reset:db → prompt
```

#### 검증 결과

테스트와 API 검증 결과를 기록합니다.

```text
npm test → PASS

npm run lint → PASS

npm run typecheck → PASS

24시간 경계 테스트 → PASS
```

위 값은 기록 형식의 예시입니다. 실제 실행 결과에 따라 PASS 또는 FAIL을 기입해야 합니다.

#### 리뷰 Findings

독립 리뷰어가 발견한 문제를 기록합니다.

```text
Finding:
TIME-001

File:
src/lib/cancellation.ts

Problem:
시간 계산의 경계 조건 검증 필요

Verification:
정확히 24시간 전 테스트
```

이러한 결과에는 실제 파일과 검증 절차가 포함되어야 합니다.

#### 비교 지표

하네스 적용 전후의 결과를 기록합니다.

```text
걸린 시간

재프롬프트 횟수

완료 선언 후 결함 수
```

이 네 가지가 남아 있다면 나중에 특정 작업이 어떤 검증을 거쳐 완료되었는지 확인하기 쉬워집니다.

또한 하네스를 도입한 이후 실제로 어떤 문제가 줄어들었는지 분석할 수 있습니다.

---

### 실무에서의 활용

Roomly 프로젝트는 작은 예약 서비스를 기반으로 하지만, 이번에 구성한 하네스는 실제 백엔드 시스템에도 적용할 수 있습니다.

다만 실무에서는 프로젝트 특성과 위험 수준을 고려하여 검증 범위를 확장해야 합니다.

#### 1. API 인증 및 권한 검증 강화

이번 Roomly 완성본에서는 클라이언트가 현재 사용자의 예약인지 확인하여 Cancel 버튼을 비활성화합니다.

하지만 클라이언트의 버튼 비활성화만으로 서버의 접근 권한이 보장되는 것은 아닙니다.

사용자는 UI를 거치지 않고 API를 직접 호출할 수 있기 때문입니다.

따라서 실제 서비스에서는 서버에서 인증된 사용자와 예약 소유자를 비교해야 합니다.

이번 완성본의 취소 API에는 이러한 소유권 검증이 포함되어 있지 않습니다.

따라서 운영 서비스에 적용한다면 별도 보안 요구사항으로 추가해야 합니다.

#### 2. 서버와 클라이언트의 시간대 통일

현재 예제에서는 로컬 시간 기준으로 취소 마감 시각을 계산합니다.

하지만 서버와 클라이언트가 서로 다른 시간대에서 실행된다면 결과가 달라질 수 있습니다.

특히 글로벌 서비스에서는 사용자 시간대와 예약 장소의 시간대를 명확하게 구분해야 합니다.

실무에서는 기준 시간대를 명시하고, 서버에서 취소 가능 여부를 최종 판단하도록 구성하는 것이 적절합니다.

#### 3. 시간 경계의 자동 검증

정확히 24시간 전인 시각은 실제 API 호출로 재현하기 어렵습니다.

따라서 시계 의존성을 분리하고 테스트에서 고정된 시각을 주입할 수 있도록 설계할 수 있습니다.

이를 통해 다음과 같은 조건을 안정적으로 검증할 수 있습니다.

```text
24시간 1분 전 → 허용

정확히 24시간 전 → 허용

23시간 59분 전 → 거부
```

이러한 테스트는 시스템 시각과 무관하게 실행할 수 있어야 합니다.

#### 4. 예약 취소 이력 관리

현재 예제에서는 예약 상태를 `cancelled`로 변경합니다.

하지만 실제 서비스에서는 추가 정보가 필요할 수 있습니다.

예를 들어 다음과 같습니다.

```text
취소한 사용자

취소 시각

취소 사유

취소 이전 상태
```

이러한 정보는 장애 분석과 감사 추적에 도움이 됩니다.

#### 5. 중복 취소 요청 처리

현재 API에서는 이미 취소된 예약에 다시 취소 요청이 들어오면 409를 반환합니다.

이 방식은 비즈니스 정책에 따라 적절할 수 있습니다.

하지만 실제 시스템에서는 동일한 요청이 네트워크 문제로 재전송될 수도 있습니다.

따라서 API의 멱등성 정책을 별도로 정의할 필요가 있습니다.

같은 취소 요청을 다시 수행했을 때 기존 성공 결과를 반환할지, 충돌 오류를 반환할지는 서비스의 계약에 따라 결정해야 합니다.

#### 6. 데이터베이스 동시성 제어

Roomly는 JSON 파일을 데이터 저장소로 사용합니다.

실제 운영 서비스에서 여러 서버 인스턴스가 동시에 예약을 처리한다면 별도의 데이터베이스 동시성 제어가 필요할 수 있습니다.

예를 들어 다음과 같은 상황이 발생할 수 있습니다.

```text
Request A:
예약 취소

Request B:
같은 시간대 신규 예약
```

두 요청이 동시에 실행되면 데이터 저장 순서에 따라 예상과 다른 결과가 발생할 수 있습니다.

따라서 관계형 데이터베이스 환경에서는 트랜잭션과 잠금 전략을 검토해야 합니다.

#### 7. 클라이언트와 서버 정책 중복 최소화

이번 예제에서는 서버와 클라이언트가 각각 취소 마감 시각을 계산합니다.

하지만 정책을 두 곳에 중복 구현하면 향후 변경 시 불일치가 발생할 수 있습니다.

예를 들어 취소 정책이 24시간에서 48시간으로 변경되었다고 가정하겠습니다.

서버만 수정하고 클라이언트를 수정하지 않으면 사용자에게 잘못된 버튼 상태가 표시될 수 있습니다.

실제 서비스에서는 서버가 `canCancel`과 `cancelDisabledReason` 같은 정보를 응답하도록 구성하는 방법도 고려할 수 있습니다.

이를 통해 클라이언트가 서버의 정책을 직접 재구현해야 하는 범위를 줄일 수 있습니다.

#### 8. 테스트가 없는 클라이언트의 검증 체계 보완

이번 Roomly 클라이언트에는 기존 자동화 테스트가 없습니다.

따라서 타입 검사와 빌드가 성공하더라도 UI 동작이 올바르다는 사실까지 증명하지는 못합니다.

실무에서는 React Testing Library나 Playwright를 사용하여 취소 버튼과 사용자 상호작용을 검증할 수 있습니다.

특히 다음 시나리오를 자동화할 수 있습니다.

```text
내 예약에서 취소 버튼 활성

타인 예약에서 버튼 비활성

마감 이후 버튼 비활성

취소 성공 후 상태 갱신

서버 오류 발생 시 메시지 표시
```

#### 9. 리뷰 결과를 회귀 테스트로 연결

독립 리뷰어가 특정 결함을 발견했다면 수정만 수행하는 것으로 끝내지 않는 것이 좋습니다.

해당 결함을 재현하는 테스트도 추가해야 합니다.

예를 들어 취소 마감 시각의 경계 처리에 문제가 발견되었다면 해당 조건을 테스트로 고정할 수 있습니다.

이렇게 하면 이후 코드가 수정되더라도 동일한 결함이 재발하는 것을 줄일 수 있습니다.

#### 10. 검증 스크립트 자체의 변경 통제

하네스가 테스트와 리뷰를 수행하더라도 AI가 검증 스크립트를 자유롭게 수정할 수 있다면 신뢰성이 약해질 수 있습니다.

예를 들어 테스트 실패를 해결하기 위해 테스트를 삭제하거나 검증 조건을 완화하는 문제가 발생할 수 있습니다.

따라서 중요한 검증 스크립트와 정책 파일은 별도의 검토 대상으로 관리하는 것이 좋습니다.

특히 다음 파일의 변경은 주의해야 합니다.

```text
AGENTS.md

.codex/rules/

.codex/hooks/

.codex/agents/
```

#### 11. 변경 위험도에 따른 하네스 적용

모든 코드 변경에 동일한 검증 수준이 필요한 것은 아닙니다.

단순한 문서 수정과 결제 승인 로직 변경은 위험 수준이 다릅니다.

따라서 다음과 같이 검증 강도를 구분할 수 있습니다.

| 변경 대상 | 권장 검증 |
|---|---|
| 문서 및 주석 | 기본 검토 |
| DTO | 타입 검사 및 API 호환성 |
| 서비스 로직 | 테스트 및 독립 리뷰 |
| 데이터베이스 | 트랜잭션 및 정합성 |
| 결제 | 멱등성 및 장애 복구 |
| 정산 | 재처리 및 금액 검증 |
| 인증 및 권한 | 보안 리뷰 |
| 운영 환경 설정 | 별도 승인 |

#### 12. 하네스 효과의 지속적인 측정

하네스를 도입한 뒤에도 검증 절차를 계속 개선해야 합니다.

예를 들어 독립 리뷰어가 실제로 발견한 결함 수와 잘못 보고한 문제 수를 기록할 수 있습니다.

또한 특정 규칙을 추가한 뒤 관련 결함의 발생 빈도가 감소했는지 확인할 수도 있습니다.

이를 통해 하네스의 효과를 단순한 느낌이 아니라 실제 개발 결과로 평가할 수 있습니다.

---

### 실제 적용 시 주의할 점

#### 1. 모든 검증 결과를 구분해서 기록해야 한다

코드 구현, 테스트 작성, 테스트 성공, API 검증, 리뷰 통과는 서로 다른 결과입니다.

하나의 작업이 완료되었다고 해서 모든 검증이 성공했다고 판단해서는 안 됩니다.

#### 2. Goal만으로 자동 검증이 완료되는 것은 아니다

Goal은 작업의 완료 기준을 유지하는 데 유용합니다.

하지만 실제 테스트와 API 호출 결과를 확인해야 합니다.

따라서 Goal에 정의한 조건과 실행 결과를 하나씩 대조해야 합니다.

#### 3. Rules와 Hooks의 적용 범위를 이해해야 한다

Rules는 명령어 실행 정책을 정의합니다.

Hooks는 지원되는 이벤트에서 도구 입력이나 작업 결과를 검사합니다.

하지만 어느 하나만으로 모든 시스템 접근을 차단할 수 있는 것은 아닙니다.

중요한 실행 권한은 운영체제와 실제 인프라의 권한 관리 체계에서도 제한해야 합니다.

#### 4. 독립 리뷰어가 코드를 직접 수정하지 않도록 해야 한다

리뷰어는 검토 결과를 보고하고, 구현 담당자가 수정하며, 리뷰어가 다시 확인하는 구조를 유지해야 합니다.

이렇게 해야 구현과 검증의 역할 분리를 유지할 수 있습니다.

#### 5. 테스트 통과와 서비스 안정성은 다르다

테스트가 모두 성공하더라도 테스트에 포함되지 않은 상황에서 문제가 발생할 수 있습니다.

특히 날짜, 동시성, 인증, 외부 API, 데이터베이스 장애와 같은 문제는 별도의 검증이 필요할 수 있습니다.

---

### 정리

실제 개발 프로젝트에 AI 하네스를 적용한다는 것은 단순히 설정 파일을 추가하는 작업이 아닙니다.

**AI가 기존 프로젝트의 규칙을 이해하고, 정해진 범위에서 기능을 구현하며, 실행 정책과 완료 조건에 따라 작업 결과를 검증하도록 개발 프로세스를 구성하는 것**입니다.

이번에는 Roomly 회의실 예약 프로젝트의 예약 취소 기능을 대상으로 하네스를 적용했습니다.

먼저 서버와 클라이언트 작업을 분리하고, 각각의 작업 범위를 명확하게 정의했습니다.

AGENTS.md를 통해 프로젝트 규칙을 정의하고 불필요한 규칙을 제거하는 프루닝 과정을 적용했습니다.

Plan을 통해 구현 전에 작업 순서와 영향을 검토했습니다.

Goal을 통해 테스트와 API 응답으로 판정할 수 있는 다섯 가지 완료 조건을 정의했습니다.

이후 Rules를 사용하여 위험한 명령어의 실행 정책을 구성하고, PreToolUse Hook으로 민감정보 접근을 검사하도록 했습니다.

예약 취소 정책은 별도의 함수로 분리하여 정확히 24시간 전인 경계 조건을 테스트할 수 있도록 구현했습니다.

서버의 취소 API를 구현한 뒤에는 독립 리뷰어를 활용하여 시간 계산, API 계약, 테스트 누락 등을 검토하도록 구성했습니다.

클라이언트에서는 별도의 세션에서 취소 버튼과 비활성화 사유를 구현하고, 타입 검사와 빌드 및 실제 UI 동작을 검증하도록 했습니다.

마지막으로 작업 시간, 재프롬프트 횟수, 완료 선언 이후 발견된 결함 수를 기록하여 하네스 도입 전후의 결과를 비교하는 방법을 살펴보았습니다.

이러한 구조는 AI가 작성하는 코드의 양을 늘리는 것보다 중요한 목표를 가지고 있습니다.

바로 **AI의 작업 과정에서 어떤 규칙이 적용되었고, 어떤 검증이 수행되었으며, 어떤 근거로 작업이 완료되었는지 확인할 수 있도록 만드는 것**입니다.

하네스가 제대로 구성되었다면 AI는 단순히 코드를 작성하는 역할을 넘어, 프로젝트의 개발 규칙과 검증 절차를 따르는 자동화된 개발 구성 요소로 활용될 수 있습니다.

#### 한 줄 요약

실제 개발 프로젝트에 하네스를 적용하는 것은 AGENTS.md, Plan, Goal, Sandbox, Rules, Hooks, 독립 리뷰어, 테스트 및 실행 기록을 하나의 개발 워크플로로 연결하여 AI가 작성한 코드의 구현 과정과 검증 결과를 체계적으로 관리하는 것입니다.
