---
layout: post
bigtitle: 'Hermes · Codex · LLM Wiki로 만드는 하네스 엔지니어링'
subtitle: 2. LLM Wiki로 구축하는 나만의 업무 지식 공간
date: '2026-12-22 00:00:11 +0900'
categories:
    - hermes-codex-llm-wiki-harness-engineering
comments: true

---

# 2. LLM Wiki로 구축하는 나만의 업무 지식 공간

# 2. LLM Wiki로 구축하는 나만의 업무 지식 공간
 
* toc
{:toc}

---

### LLM Wiki로 구축하는 나만의 업무 지식 공간

AI 에이전트를 설치하고 첫 번째 질문에 정상적으로 답변을 받았다면 기본적인 실행 환경이 준비된 것입니다.

하지만 AI를 실제 업무에 활용하려면 단순히 질문하고 답변받는 것만으로는 충분하지 않습니다.

예를 들어 Hermes를 활용하여 다음과 같은 업무를 수행했다고 가정하겠습니다.

- 월요일에는 개발팀 회의록을 정리했습니다.
- 화요일에는 서비스 장애 원인을 분석했습니다.
- 수요일에는 새로운 기술 도입을 위한 비교 보고서를 작성했습니다.
- 목요일에는 기존 프로젝트의 API 변경 사항을 정리했습니다.
- 금요일에는 일주일 동안 발생한 주요 이슈를 요약했습니다.

각각의 작업은 정상적으로 완료되었습니다.

하지만 일주일 뒤 다음과 같은 상황이 발생할 수 있습니다.

```text
지난주에 정리했던 장애 분석 결과가 어디에 있었지?

새로운 기술을 도입하지 않기로 결정했던 이유가 뭐였지?

지난번 회의에서 확정한 내용과
이번 회의의 결정이 충돌하지는 않을까?

어제 실행한 자동화 작업의 결과 파일은 어디에 저장됐지?
```

이러한 문제가 반복되면 AI를 사용하는 과정에서 새로운 비효율이 발생합니다.

작업 자체는 빠르게 수행하지만, **이전에 수행한 결과를 다시 찾고 그때의 판단 기준을 복원하는 데 시간이 소요되기 때문**입니다.

더 큰 문제는 동일한 업무를 반복하면서도 이전에 확인했던 사실과 결정 사항을 다시 조사하게 된다는 것입니다.

예를 들어 특정 기술을 도입하지 않기로 결정했던 이유를 기록하지 않았다면 몇 주 뒤 같은 기술에 대해 다시 조사하고 동일한 결론을 내릴 수 있습니다.

결국 AI를 잘 활용하려면 작업을 수행하는 능력뿐 아니라 **수행한 작업의 결과와 판단 근거를 다음 작업에서 재사용할 수 있는 구조**가 필요합니다.

이를 위해 사용하는 것이 LLM Wiki입니다.

LLM Wiki는 단순한 메모 저장소가 아닙니다.

AI와 사람이 함께 업무의 원문, 질문, 판단, 결정 사항, 결과물을 체계적으로 관리하고 연결하는 지식 공간입니다.

이번에는 Hermes와 LLM Wiki의 역할을 구분하고, Obsidian을 활용하여 자신만의 업무 지식 공간을 구축하는 방법을 살펴보겠습니다.

---

### 개념

#### LLM Wiki란?

LLM Wiki는 AI가 참고하고 갱신할 수 있도록 구성한 구조화된 지식 저장소입니다.

일반적으로 Markdown 파일을 기반으로 구성하며, 관련 문서들을 링크로 연결하고 각 문서의 출처와 변경 이력을 관리합니다.

예를 들어 다음과 같은 문서들이 있다고 가정하겠습니다.

```text
서비스 장애 분석

Redis 캐시 운영 정책

데이터베이스 트랜잭션 설계

API 응답 규칙

개발팀 회의 결정 사항
```

일반적인 메모 방식에서는 각각의 문서가 독립적으로 존재할 수 있습니다.

하지만 실제 업무에서는 서로 관련이 있습니다.

예를 들어 Redis 캐시 장애를 분석한 결과가 데이터베이스 부하와 연결될 수 있습니다.

이후 캐시 운영 정책을 변경했다면 해당 변경은 장애 분석 문서와 연결되어야 합니다.

```mermaid
flowchart TD
    A["Redis 장애 원문"] --> B["장애 원인 분석"]

    B --> C["Redis 캐시 운영 정책"]

    C --> D["캐시 무효화 규칙"]

    D --> E["개발팀 결정 사항"]

    E --> F["향후 개발 시 참고"]

    B -.-> G["관련 DB 부하 분석"]
    G -.-> C
```

이처럼 문서 사이의 관계를 기록하면 단순히 정보를 저장하는 것을 넘어 관련 지식을 함께 탐색할 수 있습니다.

LLM Wiki의 목적은 모든 정보를 하나의 거대한 문서에 저장하는 것이 아닙니다.

**정보를 다시 찾을 수 있는 위치에 저장하고, 관련된 지식과 연결하며, 어떤 근거로 판단했는지 추적할 수 있도록 만드는 것**입니다.

#### 일반적인 메모와 LLM Wiki의 차이

| 구분 | 일반적인 메모 | LLM Wiki |
|---|---|---|
| 주요 목적 | 정보 기록 | 정보의 재사용과 연결 |
| 저장 단위 | 개별 문서 | 역할이 정의된 지식 노드 |
| 문서 관계 | 사용자가 직접 탐색 | 링크와 메타데이터로 연결 |
| 출처 관리 | 선택적으로 기록 | 판단의 근거를 명시 |
| 변경 이력 | 파일 수정 시각 중심 | 별도 작업 로그 활용 |
| AI 활용 | 문서 단위 입력 | 지식 구조를 기반으로 참조 |
| 반복 업무 | 기존 자료를 다시 찾아야 함 | 정해진 경로에서 자료 검색 |
| 품질 관리 | 작성자 개인 기준 | 공통 문서 규칙 활용 |

예를 들어 일반적인 메모는 다음과 같이 작성할 수 있습니다.

```markdown
# Redis 캐시 정책

캐시 TTL을 10분으로 설정하기로 했다.
```

이 문서에는 중요한 정보가 포함되어 있습니다.

하지만 다음 사항은 알 수 없습니다.

- 언제 결정했는가?
- 누가 결정했는가?
- 어떤 문제를 해결하기 위한 결정인가?
- 기존에는 어떤 설정을 사용했는가?
- 관련 장애가 있었는가?
- 이 결정이 아직 유효한가?

반면 LLM Wiki에서는 이러한 정보를 별도의 속성과 관련 문서 링크로 관리할 수 있습니다.

```yaml
---
title: Redis 캐시 운영 정책
type: concept
created: 2026-12-22
updated: 2026-12-22
tags: [backend, redis, cache]
keywords: [TTL, 캐시무효화, 장애대응]
signals: [운영정책, 성능개선]
sources:
  - ops/projects/redis-cache-review/decision.md
point_count: 3
---
```

이처럼 메타데이터를 함께 저장하면 문서의 성격과 출처를 더 명확하게 관리할 수 있습니다.

다만 메타데이터를 추가한다고 해서 자동으로 문서의 정확성이 보장되는 것은 아닙니다.

문서에 기록된 사실과 출처가 실제로 일치하는지 확인하는 과정이 필요합니다.

---

### Hermes와 LLM Wiki의 역할

#### Hermes는 실행 환경이다

Hermes는 AI 모델과 실행 도구를 연결하여 실제 업무를 수행하는 에이전트입니다.

예를 들어 다음과 같은 작업을 수행할 수 있습니다.

```text
파일 읽기

파일 생성 및 수정

터미널 명령어 실행

작업 상태 확인

예약 작업 실행

Skills 활용

작업 결과 정리
```

Hermes에는 이러한 작업을 수행하기 위한 설정과 실행 기록이 존재합니다.

Windows 네이티브 설치에서는 일반적으로 다음 위치를 사용합니다.

```powershell
$env:LOCALAPPDATA\hermes
```

일반적인 실제 경로는 다음과 비슷합니다.

```text
C:\Users\<사용자>\AppData\Local\hermes
```

이 경로에는 Hermes 실행에 필요한 정보들이 저장될 수 있습니다.

```text
hermes/
├── config.yaml
├── .env
├── sessions/
├── skills/
├── cron/
└── logs/
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| `config.yaml` | Hermes 실행 설정 |
| `.env` | 인증 정보 및 환경변수 |
| `sessions/` | 대화와 작업 세션 기록 |
| `skills/` | 재사용 가능한 실행 절차 |
| `cron/` | 예약 작업 설정 및 상태 |
| `logs/` | 실행 및 오류 기록 |

여기서 중요한 점은 **Hermes의 내부 실행 경로를 업무 지식 저장소로 사용하지 않는다는 것**입니다.

Hermes가 저장하는 세션 기록과 실행 로그는 에이전트를 운영하기 위한 정보입니다.

반면 실제 업무에서 지속적으로 참고할 결정 사항과 문서는 별도의 공간에 보관하는 것이 적절합니다.

#### LLM Wiki는 기록 환경이다

이번에는 다음 경로를 업무 지식 저장소로 사용하겠습니다.

```text
$HOME\wiki
```

Windows PowerShell에서 `$HOME`은 현재 사용자의 홈 디렉터리를 의미합니다.

예를 들어 다음과 같은 경로가 됩니다.

```text
C:\Users\<사용자>\wiki
```

macOS와 Linux에서는 일반적으로 다음과 같이 표현합니다.

```bash
~/wiki
```

중요한 것은 `wiki`가 Hermes의 내부 설정 폴더가 아니라는 점입니다.

이 경로는 사용자가 직접 정하고 관리하는 업무 기록 공간입니다.

Hermes가 실행을 담당하고 Wiki가 기록을 담당하도록 구분합니다.

#### 실행 환경과 기록 환경 비교

| 구분 | Hermes 실행 환경 | LLM Wiki |
|---|---|---|
| Windows 경로 | `$env:LOCALAPPDATA\hermes` | `$HOME\wiki` |
| 목적 | AI 에이전트 실행 | 업무 지식 보관 |
| 관리 대상 | 설정, 인증, 세션, Skills | 원문, 판단, 결정, 결과 |
| 변경 주체 | Hermes 및 사용자 | 사람과 승인된 AI 작업 |
| 정보 성격 | 실행 및 운영 정보 | 재사용할 업무 지식 |
| 공유 주의사항 | 인증정보 포함 가능 | 고객정보 및 비밀값 제외 |
| 대표 파일 | `config.yaml` | `SCHEMA.md`, `index.md`, `log.md` |

이를 구조로 표현하면 다음과 같습니다.

```mermaid
flowchart LR
    A["사용자 요청"] --> B["Hermes Agent"]

    B --> C["LLM 모델"]
    B --> D["실행 도구"]

    E["Hermes 실행 환경"] -.-> B

    E --> F["설정 및 인증"]
    E --> G["세션 및 Skills"]
    E --> H["Cron 및 로그"]

    B <--> I["LLM Wiki"]

    I --> J["원문과 출처"]
    I --> K["질문과 판단"]
    I --> L["업무 결과"]
    I --> M["결정 사항"]
```

이 구조의 핵심은 다음과 같습니다.

**Hermes는 현재의 일을 실행하고, LLM Wiki는 다음 작업에서 다시 사용할 지식을 남깁니다.**

---

### 왜 사용하는가?

#### 1. 이전 작업을 다시 찾기 위해

AI와의 대화가 길어지면 특정 결과를 찾기 어려워질 수 있습니다.

예를 들어 지난주에 작성했던 회의록을 다시 사용하려면 대화 목록을 검색해야 할 수 있습니다.

하지만 업무별 저장 경로가 있다면 필요한 문서를 직접 찾을 수 있습니다.

```text
wiki/
└── ops/
    └── meetings/
        └── 2026-12/
            └── 2026-12-22_배포 일정과 장애 대응 담당자 확정.md
```

파일 경로만 확인해도 다음 정보를 파악할 수 있습니다.

- 회의록이라는 사실
- 회의가 진행된 월
- 정확한 회의 날짜
- 주요 논의 내용

#### 2. 이전 판단을 다시 활용하기 위해

단순한 결과뿐 아니라 해당 결과를 도출한 이유를 함께 보관할 수 있습니다.

예를 들어 특정 기술을 도입하지 않기로 결정했다면 다음 정보를 남길 수 있습니다.

```text
검토한 기술

도입 목적

비교 대상

주요 장점

확인된 제약

최종 결정

결정 근거

재검토 조건
```

이러한 기록이 존재하면 몇 개월 뒤 동일한 기술을 다시 검토하더라도 처음부터 조사를 반복하지 않아도 됩니다.

물론 기술 환경이 바뀌었다면 기존 결론을 그대로 사용하기보다 재검토해야 합니다.

#### 3. 자동화 결과를 일관되게 관리하기 위해

Hermes를 사용하여 매일 특정 업무를 실행한다고 가정하겠습니다.

예를 들어 매일 오전 서비스 오류를 요약하는 작업입니다.

실행할 때마다 파일을 임의의 이름으로 생성하면 다음과 같은 상황이 발생할 수 있습니다.

```text
error-report.md
error-report-final.md
error-report-new.md
error-report-2.md
today-error.md
```

이러한 구조에서는 최신 파일을 구분하기 어렵습니다.

반면 날짜와 업무 기준을 적용하면 다음과 같이 관리할 수 있습니다.

```text
ops/
└── projects/
    └── service-error-report/
        └── 2026-12/
            ├── service-error-report-2026-12-21.md
            └── service-error-report-2026-12-22.md
```

업무명과 날짜를 기준으로 파일을 찾을 수 있습니다.

#### 4. 원문과 해석을 구분하기 위해

AI가 작성한 요약이나 분석은 원문에 대한 해석입니다.

따라서 원문과 AI의 판단을 구분하여 보관하는 것이 중요합니다.

예를 들어 장애 로그를 분석한다고 가정하겠습니다.

원본 로그에는 다음과 같은 내용이 있습니다.

```text
2026-12-22 10:13:21
Database connection timeout

2026-12-22 10:13:22
Connection pool exhausted
```

이 로그를 바탕으로 AI가 다음과 같이 분석할 수 있습니다.

```text
데이터베이스 연결 풀이 고갈되어
API 요청이 실패했을 가능성이 있습니다.
```

하지만 이것은 원문 자체가 아니라 분석 결과입니다.

따라서 다음과 같이 분리합니다.

```text
raw/
  실제 로그와 원문

queries/
  분석 질문과 가설

concepts/
  확인된 기술적 개념

ops/
  장애 대응 및 최종 결정
```

이렇게 하면 이후 다른 사람이 분석 결과를 검토할 때 원문까지 확인할 수 있습니다.

---

### 주요 특징

#### LLM Wiki의 기본 구조

이번에는 다음과 같은 폴더 구조를 사용하겠습니다.

```text
wiki/
│
├── SCHEMA.md
├── index.md
├── log.md
│
├── 00_home/
│
├── raw/
│
├── queries/
│
├── entities/
│
├── concepts/
│
├── content/
│
└── ops/
    ├── inbox/
    └── projects/
```

각 폴더는 서로 다른 역할을 가집니다.

| 폴더 | 저장하는 정보 | 주요 목적 |
|---|---|---|
| `00_home/` | 대시보드, 날짜별 색인 | Wiki 탐색 |
| `raw/` | 원문, 수집 자료, 출처 | 원본 보존 |
| `queries/` | 질문, 분류, 미해결 문제 | 판단 대기 |
| `entities/` | 사람, 조직, 제품 등의 정보 | 대상별 지식 |
| `concepts/` | 개념과 주제별 지식 | 장기적인 지식 축적 |
| `content/` | 보고서, 글, 영상 등의 산출물 | 결과물 관리 |
| `ops/inbox/` | 확인과 후속 조치가 필요한 입력 | 운영 업무 처리 |
| `ops/projects/` | 프로젝트, 회의, 결정, 실행 계획 | 업무 이력 관리 |

여기서 중요한 점은 폴더를 입력 채널별로 구분하지 않는다는 것입니다.

예를 들어 Gmail에서 받은 정보라고 해서 모든 문서를 `gmail/` 폴더에 보관하지 않습니다.

Gmail로 받은 자료라도 그 성격에 따라 서로 다른 곳에 저장합니다.

```text
Gmail 원문
    ↓
raw/

검토가 필요한 문의
    ↓
ops/inbox/

반복적으로 등장하는 기술적 질문
    ↓
queries/

확정된 업무 규칙
    ↓
concepts/ 또는 ops/projects/
```

즉, **정보가 어디에서 들어왔는지가 아니라 어떤 역할을 하는 정보인지를 기준으로 저장 위치를 결정합니다.**

---

### Wiki의 핵심 파일

폴더 구조만큼 중요한 것이 다음 세 파일입니다.

```text
SCHEMA.md
index.md
log.md
```

#### SCHEMA.md

`SCHEMA.md`는 Wiki의 운영 규칙을 정의하는 파일입니다.

예를 들어 다음과 같은 내용을 관리합니다.

- 폴더별 저장 기준
- 파일명 규칙
- 문서 메타데이터 규칙
- 출처 작성 방식
- 문서 간 링크 규칙
- 기존 파일 수정 정책

이를 일종의 문서 계약(Document Contract)으로 이해할 수 있습니다.

AI가 Wiki에 파일을 작성할 때도 이 규칙을 기준으로 작업하도록 지시할 수 있습니다.

#### index.md

`index.md`는 Wiki의 주요 진입점입니다.

문서가 많아지면 모든 파일을 직접 탐색하기 어렵습니다.

따라서 주요 문서의 링크와 간단한 설명을 관리합니다.

예를 들어 다음과 같습니다.

```markdown
# LLM Wiki Index

## 주요 개념

- [[concepts/redis-cache-policy]]
  - Redis 캐시 운영 정책과 관련 결정

- [[concepts/database-transaction]]
  - 트랜잭션 경계와 동시성 제어 개념

## 운영 기록

- [[ops/projects/service-incident]]
  - 서비스 장애 분석 및 대응 내역
```

이처럼 index를 통해 Wiki의 주요 문서를 탐색할 수 있습니다.

#### log.md

`log.md`는 Wiki에서 발생한 변경 사항을 기록합니다.

예를 들어 다음과 같습니다.

```markdown
# Wiki Change Log

## 2026-12-22

- 생성: [[queries/daily-request/2026-12/daily-request-2026-12-22]]
- 원문: [[raw/requests/daily-request/2026-12/daily-request-2026-12-22]]
- 작업: 일일 기술 문의 기록 생성
- 상태: 검수 필요
```

`index.md`와 `log.md`의 차이는 다음과 같습니다.

| 파일 | 주요 질문 |
|---|---|
| `SCHEMA.md` | 어떤 규칙으로 관리할 것인가? |
| `index.md` | 어떤 지식이 어디에 존재하는가? |
| `log.md` | 언제 어떤 작업이 수행되었는가? |

세 파일을 함께 사용하면 Wiki의 구조와 변경 이력을 더 체계적으로 관리할 수 있습니다.

---

### 예제

이번에는 실제로 LLM Wiki를 생성하고 Hermes와 연결하겠습니다.

전체 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["Hermes 설치 상태 확인"]
    --> B["실행 환경과 Wiki 경로 분리"]

    B --> C["Obsidian Vault 연결"]

    C --> D["Wiki 폴더 구조 생성"]

    D --> E["날짜 및 파일명 규칙 설정"]

    E --> F["Hermes Wiki Skill 확인"]

    F --> G["첫 raw/query 기록 생성"]

    G --> H["파일 구조 검증"]

    H --> I["Cron 테스트 등록"]

    I --> J["실제 결과 파일 확인"]

    J --> K["테스트 작업 정리"]
```

---

### Step 1. Hermes 실행 환경 확인

먼저 Hermes가 정상적으로 설치되어 있는지 확인합니다.

Windows PowerShell을 실행합니다.

#### 설치 경로 확인

```powershell
where.exe hermes
```

정상적으로 설치되어 있다면 Hermes 실행 파일의 경로가 출력됩니다.

예를 들어 다음과 같은 형태입니다.

```text
C:\Users\<사용자>\AppData\Local\hermes\hermes-agent\venv\Scripts\hermes.exe
```

실제 설치 위치는 설치 방식에 따라 달라질 수 있습니다.

#### Hermes 버전 확인

```powershell
hermes --version
```

이 명령어는 현재 설치된 Hermes 버전을 출력합니다.

#### 현재 설정 확인

```powershell
hermes status
```

현재 모델과 프로바이더, 실행 환경 등의 정보를 확인합니다.

보다 자세한 상태를 확인하려면 다음 명령어를 사용할 수 있습니다.

```powershell
hermes status --deep
```

기본적인 상태 확인과 상세 진단을 구분하는 것이 중요합니다.

#### Hermes 환경 진단

```powershell
hermes doctor
```

설치 및 설정에 문제가 있는지 확인합니다.

#### 설정 파일 위치 확인

```powershell
hermes config path
```

현재 Hermes가 사용하는 설정 파일 경로를 확인합니다.

환경변수 파일의 경로는 다음 명령어로 확인할 수 있습니다.

```powershell
hermes config env-path
```

여기서 주의해야 할 점이 있습니다.

**환경변수 파일의 위치를 확인하는 것과 환경변수 파일의 내용을 출력하는 것은 다릅니다.**

인증 관련 문제가 발생하더라도 API Key나 토큰 값을 그대로 출력하거나 다른 문서에 저장하지 않아야 합니다.

#### 도구 및 Skills 확인

```powershell
hermes tools --summary
```

현재 사용 가능한 도구의 요약 정보를 확인합니다.

```powershell
hermes skills list
```

설치된 Skills 목록을 확인합니다.

#### 이전 세션 확인

```powershell
hermes sessions list
```

기존 작업 세션의 목록을 확인합니다.

각 명령어의 목적을 정리하면 다음과 같습니다.

| 명령어 | 확인 대상 |
|---|---|
| `where.exe hermes` | 실행 파일 경로 |
| `hermes --version` | 설치 버전 |
| `hermes status` | 현재 실행 설정 |
| `hermes status --deep` | 상세 연결 및 구성 상태 |
| `hermes doctor` | 설치와 설정 문제 |
| `hermes config path` | 설정 파일 경로 |
| `hermes config env-path` | 환경변수 파일 경로 |
| `hermes tools --summary` | 사용 가능한 도구 |
| `hermes skills list` | 설치된 Skills |
| `hermes sessions list` | 저장된 세션 |

이러한 점검을 통해 Hermes가 정상적으로 실행되는지 확인할 수 있습니다.

---

### Step 2. LLM Wiki 폴더 생성

이제 업무 기록을 보관할 공간을 만들겠습니다.

Windows PowerShell에서는 다음 명령어를 사용합니다.

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

New-Item `
  -ItemType Directory `
  -Path $WikiRoot `
  -Force
```

각 명령어의 의미를 살펴보겠습니다.

#### Join-Path

```powershell
$WikiRoot = Join-Path $HOME 'wiki'
```

현재 사용자의 홈 디렉터리와 `wiki`라는 폴더 이름을 결합합니다.

예를 들어 다음과 같은 경로가 생성됩니다.

```text
C:\Users\<사용자>\wiki
```

#### New-Item

```powershell
New-Item -ItemType Directory -Path $WikiRoot -Force
```

지정한 경로에 디렉터리를 생성합니다.

`-Force` 옵션을 사용하면 동일한 디렉터리가 이미 존재하는 경우에도 폴더 생성 작업을 처리할 수 있습니다.

다만 기존 Wiki가 있다면 내용을 덮어쓰지 않아야 합니다.

특히 다음 파일이 이미 존재하는지 확인하는 것이 중요합니다.

```text
SCHEMA.md
index.md
log.md
```

기존 Wiki가 존재한다면 해당 구조를 먼저 확인하고 필요한 부분만 확장해야 합니다.

#### 생성 결과 확인

```powershell
Test-Path $WikiRoot
```

폴더가 존재하면 다음과 같이 출력됩니다.

```text
True
```

`True`는 해당 경로가 존재한다는 의미입니다.

현재 Wiki의 내용을 확인하려면 다음 명령어를 실행합니다.

```powershell
Get-ChildItem $WikiRoot
```

---

### macOS 및 Linux에서 Wiki 생성

macOS와 Linux에서는 다음 명령어를 사용할 수 있습니다.

```bash
mkdir -p ~/wiki
```

`mkdir`는 디렉터리를 생성하는 명령어입니다.

`-p` 옵션은 상위 디렉터리가 필요한 경우 함께 생성하며, 이미 디렉터리가 존재하더라도 오류 없이 처리할 수 있도록 합니다.

생성 결과는 다음 명령으로 확인합니다.

```bash
ls -la ~/wiki
```

Windows와 macOS/Linux에서 사용하는 명령어는 다르지만 최종 목적은 동일합니다.

```text
사용자의 홈 디렉터리 아래에
독립적인 wiki 작업 공간을 생성한다.
```

---

### Step 3. Obsidian에서 Wiki 열기

#### Obsidian이란?

Obsidian은 Markdown 파일을 기반으로 노트를 관리할 수 있는 애플리케이션입니다.

각 노트는 일반적인 Markdown 파일로 저장됩니다.

따라서 Obsidian에서 작성한 문서를 다른 Markdown 편집기에서도 열 수 있습니다.

또한 다음과 같은 기능을 제공합니다.

- Markdown 문서 편집
- 문서 간 내부 링크
- Backlinks
- Graph View
- YAML Properties
- 파일 검색

LLM Wiki와 Obsidian이 잘 어울리는 이유는 둘 다 Markdown 파일을 기반으로 하기 때문입니다.

중요한 것은 **Obsidian이 Hermes 전용 데이터베이스가 아니라는 점**입니다.

Obsidian은 사용자가 Wiki 파일을 탐색하고 편집하기 위한 도구입니다.

Hermes는 동일한 폴더의 Markdown 파일을 읽거나 수정할 수 있습니다.

#### Vault란?

Obsidian에서는 노트를 보관하는 폴더를 Vault라고 부릅니다.

Vault는 특수한 데이터베이스가 아니라 일반적인 파일 시스템 디렉터리입니다.

이번에는 다음 경로를 Vault로 사용합니다.

```text
$HOME\wiki
```

#### 기존 폴더를 Vault로 열기

Obsidian을 실행합니다.

이후 다음 순서로 진행합니다.

```text
Obsidian 실행
    ↓
Open folder as vault
    ↓
기존 wiki 폴더 선택
    ↓
Open
```

이미 `wiki` 디렉터리가 존재한다면 새로운 Vault를 만들어 별도의 폴더를 생성할 필요가 없습니다.

기존 폴더를 그대로 열면 됩니다.

#### Obsidian과 터미널의 경로 일치 확인

PowerShell에서 다음 명령을 실행합니다.

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

Get-ChildItem $WikiRoot
```

Obsidian의 파일 탐색기에서도 동일한 파일들이 보이는지 확인합니다.

여기서 중요한 것은 두 프로그램이 같은 디렉터리를 바라보고 있는지입니다.

예를 들어 다음처럼 서로 다른 위치를 사용하면 문제가 발생합니다.

```text
Hermes 작업 경로:
C:\Users\User\wiki

Obsidian Vault:
D:\Documents\wiki
```

이러한 경우 Hermes가 파일을 생성하더라도 Obsidian에서는 해당 파일을 찾지 못할 수 있습니다.

따라서 처음부터 같은 경로를 사용하는 것이 중요합니다.

---

### Step 4. 기본 폴더 구조 생성

이제 Wiki에 기본 디렉터리를 생성하겠습니다.

처음부터 모든 종류의 폴더를 만들 필요는 없습니다.

다만 현재 작업을 시작하는 데 필요한 상위 디렉터리는 준비할 수 있습니다.

#### PowerShell 명령어

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Folders = @(
    'raw',
    'queries',
    'ops\inbox',
    'ops\projects',
    'content'
)

$Folders | ForEach-Object {
    New-Item `
      -ItemType Directory `
      -Path (Join-Path $WikiRoot $_) `
      -Force | Out-Null
}
```

이 명령어는 여러 폴더를 한 번에 생성합니다.

#### 배열 정의

```powershell
$Folders = @(
    'raw',
    'queries',
    'ops\inbox',
    'ops\projects',
    'content'
)
```

생성할 폴더 목록을 정의합니다.

#### 반복 실행

```powershell
$Folders | ForEach-Object {
    ...
}
```

배열의 각 항목을 순서대로 처리합니다.

#### Out-Null

```powershell
| Out-Null
```

디렉터리 생성 결과가 터미널에 반복적으로 출력되는 것을 방지합니다.

실행 후 다음과 같은 구조가 만들어집니다.

```text
wiki/
├── raw/
├── queries/
├── ops/
│   ├── inbox/
│   └── projects/
└── content/
```

`entities/`, `concepts/`, `00_home/` 등은 이후 필요한 시점에 추가할 수 있습니다.

#### macOS/Linux

```bash
mkdir -p ~/wiki/raw
mkdir -p ~/wiki/queries
mkdir -p ~/wiki/ops/inbox
mkdir -p ~/wiki/ops/projects
mkdir -p ~/wiki/content
```

생성 결과를 확인합니다.

```bash
find ~/wiki -maxdepth 3 -type d
```

이 명령어는 지정한 깊이까지 디렉터리 목록을 출력합니다.

---

### Step 5. 날짜와 파일명 규칙 정의

Wiki에서 중요한 것은 문서를 저장하는 것뿐 아니라 나중에 다시 찾을 수 있도록 만드는 것입니다.

따라서 날짜와 파일명 규칙을 통일하는 것이 좋습니다.

#### 기본 명명 규칙

이번에는 다음 규칙을 사용하겠습니다.

| 항목 | 규칙 |
|---|---|
| 업무 폴더 | 업무를 나타내는 slug |
| 월별 폴더 | `YYYY-MM` |
| 일반 파일명 | `업무명-YYYY-MM-DD.md` |
| 일반 문서 제목 | `업무명 YYYY-MM-DD` |
| 회의록 파일명 | `YYYY-MM-DD_회의내용요약.md` |
| 실행 시각 | YAML timestamp 또는 본문 기록 |

#### slug란?

Slug는 파일명이나 URL 등에 사용하기 쉽도록 정리한 문자열입니다.

예를 들어 다음과 같은 업무가 있다고 가정하겠습니다.

```text
매일 접수된 기술 문의 확인
```

이를 다음과 같은 slug로 표현할 수 있습니다.

```text
daily-request
```

다른 예시도 살펴보겠습니다.

| 업무 | Slug |
|---|---|
| 긴급 메일 확인 | `gmail-urgent-triage` |
| 기술 문의 분석 | `daily-request` |
| 장애 보고서 | `service-incident-report` |
| 개발팀 회의록 | `engineering-meeting` |
| 기술 도입 검토 | `technology-review` |

Slug를 사용하면 폴더명과 자동화 작업 이름을 일관되게 관리할 수 있습니다.

#### 월별 폴더를 사용하는 이유

예를 들어 매일 기술 문의를 정리한다고 가정하겠습니다.

모든 파일을 하나의 디렉터리에 저장할 수도 있습니다.

```text
queries/
├── daily-request-2026-01-01.md
├── daily-request-2026-01-02.md
├── daily-request-2026-01-03.md
└── ...
```

하지만 장기간 운영하면 하나의 폴더에 수백 개의 파일이 쌓일 수 있습니다.

이를 다음처럼 구분합니다.

```text
queries/
└── daily-request/
    ├── 2026-11/
    │   ├── daily-request-2026-11-29.md
    │   └── daily-request-2026-11-30.md
    │
    └── 2026-12/
        ├── daily-request-2026-12-21.md
        └── daily-request-2026-12-22.md
```

이렇게 구성하면 업무와 월, 날짜를 기준으로 파일을 탐색할 수 있습니다.

#### 회의록 파일명 규칙

회의록은 일반적인 업무 기록과 다르게 관리할 수 있습니다.

```text
YYYY-MM-DD_내용을 한 문장으로 요약.md
```

예를 들어 다음과 같습니다.

```text
2026-12-22_배포 일정과 장애 대응 담당자 확정.md
```

이 방식의 장점은 파일명만으로도 해당 회의의 핵심 내용을 확인할 수 있다는 것입니다.

같은 날짜에 여러 회의가 진행되었다면 제목을 서로 다르게 작성하면 됩니다.

---

### Step 6. 같은 날 재실행할 때의 저장 규칙

반복 작업에서는 같은 날 여러 번 실행되는 상황을 고려해야 합니다.

예를 들어 긴급 메일 확인 작업이 두 시간마다 실행된다고 가정하겠습니다.

```text
09:00 실행

11:00 실행

13:00 실행

15:00 실행
```

이때 실행마다 새로운 파일을 만들 수도 있습니다.

```text
gmail-urgent-0900.md
gmail-urgent-1100.md
gmail-urgent-1300.md
gmail-urgent-1500.md
```

하지만 날짜 단위로 상태를 관리하는 업무라면 하나의 파일에 실행 결과를 누적하는 편이 더 편리할 수 있습니다.

```text
gmail-urgent-triage-2026-12-22.md
```

파일의 내용은 다음과 같이 구성할 수 있습니다.

```markdown
# 긴급 메일 확인 2026-12-22

## 09:00 실행

- 신규 긴급 메일: 2건
- 확인 필요: 1건

## 11:00 실행

- 신규 긴급 메일: 0건
- 변경 사항 없음

## 13:00 실행

- 신규 긴급 메일: 1건
- 담당자 확인 필요
```

이러한 방식을 Append라고 합니다.

기존 파일을 덮어쓰지 않고 새로운 내용을 끝에 추가합니다.

#### Append와 새 파일 생성의 선택 기준

| 상황 | 권장 방식 |
|---|---|
| 같은 날 반복되는 상태 점검 | 날짜별 파일에 Append |
| 매일 생성하는 보고서 | 날짜별 새 파일 |
| 서로 다른 회의 | 회의별 새 파일 |
| 독립적인 장애 사건 | 사건별 새 파일 |
| 원본 자료 재수집 | 원본 보존 정책에 따른 별도 버전 |
| 기존 지식 노트 개선 | 기존 문서 갱신 및 로그 기록 |

여기서 한 가지 중요한 예외가 있습니다.

**`raw/`의 원문 보존 규칙과 일반적인 일일 기록의 Append 규칙은 구분해야 합니다.**

예를 들어 원본 문서를 불변 자료로 관리하기로 했다면 이미 수집된 원문을 AI가 임의로 수정해서는 안 됩니다.

반면 운영 상태를 기록하는 일일 요약 문서는 정책에 따라 Append할 수 있습니다.

따라서 파일이 위치한 폴더의 역할을 먼저 확인해야 합니다.

---

### Step 7. Raw와 Query 경로 생성

이번에는 실제로 하나의 업무를 선택하여 원문과 판단 기록을 분리하겠습니다.

예제로 사용할 업무는 다음과 같습니다.

```text
매일 접수된 기술 문의 정리
```

이 업무에는 두 종류의 정보가 존재합니다.

**Raw**

실제로 들어온 문의 내용과 출처입니다.

**Query**

해당 문의를 분석하고 분류한 결과입니다.

이를 다음과 같이 분리합니다.

```mermaid
flowchart TD
    A["기술 문의 접수"] --> B["Raw 원문 저장"]

    B --> C["질문 및 판단"]

    C --> D["Query 기록 생성"]

    D --> E{"반복적으로 활용할 지식인가?"}

    E -->|Yes| F["Concepts / Entities"]
    E -->|No| G["Query 유지"]

    F --> H["업무에서 재사용"]
```

#### PowerShell 명령어

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Month = Get-Date -Format 'yyyy-MM'
$Today = Get-Date -Format 'yyyy-MM-dd'

$RawDirectory = Join-Path `
  $WikiRoot "raw\requests\daily-request\$Month"

$QueryDirectory = Join-Path `
  $WikiRoot "queries\daily-request\$Month"

New-Item `
  -ItemType Directory `
  -Path $RawDirectory `
  -Force | Out-Null

New-Item `
  -ItemType Directory `
  -Path $QueryDirectory `
  -Force | Out-Null

$RawFile = Join-Path `
  $RawDirectory "daily-request-$Today.md"

$QueryFile = Join-Path `
  $QueryDirectory "daily-request-$Today.md"

Write-Output "raw: $RawFile"
Write-Output "query: $QueryFile"
```

이 명령어는 현재 날짜를 기준으로 저장 경로를 생성합니다.

예를 들어 실행 날짜가 2026년 12월 22일이라면 다음과 같은 경로가 생성됩니다.

```text
wiki/
├── raw/
│   └── requests/
│       └── daily-request/
│           └── 2026-12/
│               └── daily-request-2026-12-22.md
│
└── queries/
    └── daily-request/
        └── 2026-12/
            └── daily-request-2026-12-22.md
```

이 구조에서 중요한 것은 두 파일의 이름이 같더라도 역할이 다르다는 점입니다.

Raw는 원문을 보존합니다.

Query는 원문을 바탕으로 작성한 질문과 판단을 보관합니다.

#### 실행 결과 확인

위 명령어는 디렉터리를 생성하고 파일 경로를 계산합니다.

**파일 내용까지 자동으로 생성하는 것은 아닙니다.**

따라서 다음 단계에서 Hermes가 실제 Markdown 파일을 생성하도록 요청하겠습니다.

---

### Step 8. YAML Frontmatter 구성

LLM Wiki에서는 문서의 시작 부분에 YAML Frontmatter를 사용할 수 있습니다.

Frontmatter는 문서의 메타데이터를 기록하는 영역입니다.

일반적으로 다음과 같이 작성합니다.

```yaml
---
title: 일일 기술 문의 2026-12-22
type: query
created: 2026-12-22
updated: 2026-12-22
timestamp: 2026-12-22T10:00:00+09:00
tags: [workflow, technical-support]
keywords: [기술문의, API, 오류분석]
signals: [반복문의, 해결필요]
sources:
  - raw/requests/daily-request/2026-12/daily-request-2026-12-22.md
point_count: 2
---
```

각 속성의 의미는 다음과 같습니다.

| 속성 | 의미 |
|---|---|
| `title` | 문서 제목 |
| `type` | 문서 유형 |
| `created` | 생성 날짜 |
| `updated` | 마지막 수정 날짜 |
| `timestamp` | 실행 또는 기록 시각 |
| `tags` | 문서 분류 |
| `keywords` | 검색에 사용할 주요 키워드 |
| `signals` | 반복적으로 관찰된 패턴 |
| `sources` | 문서의 근거 |
| `point_count` | 주요 내용의 개수 |

이러한 메타데이터를 사용하면 문서의 성격을 더 명확하게 관리할 수 있습니다.

특히 중요한 속성은 `sources`입니다.

#### sources의 역할

예를 들어 Query 문서에서 다음과 같이 기록했다고 가정하겠습니다.

```text
API 응답 지연의 원인은
외부 서비스의 타임아웃으로 추정됩니다.
```

이 판단을 검증하려면 원문을 확인할 수 있어야 합니다.

따라서 다음과 같이 출처를 기록합니다.

```yaml
sources:
  - raw/requests/daily-request/2026-12/daily-request-2026-12-22.md
```

이렇게 하면 해당 판단이 어떤 원문을 기반으로 작성되었는지 추적할 수 있습니다.

다만 경로를 기록했다는 사실만으로 내용의 정확성이 보장되지는 않습니다.

실제 파일이 존재하고 해당 판단을 뒷받침하는 내용이 포함되어 있어야 합니다.

---

### Step 9. Hermes의 LLM Wiki Skill 확인

이제 Hermes와 Wiki를 연결하겠습니다.

Hermes에서는 LLM Wiki 관련 Skill을 활용할 수 있습니다.

먼저 설치된 Skills 목록을 확인합니다.

```powershell
hermes skills list
```

목록에서 `llm-wiki`가 있는지 확인합니다.

현재 Hermes의 공식 Skill 배포 구조에서는 LLM Wiki가 선택적으로 설치하는 Skill로 제공됩니다.

설치되어 있지 않다면 다음 명령어를 사용할 수 있습니다.

```powershell
hermes skills install official/research/llm-wiki
```

설치 후 다시 확인합니다.

```powershell
hermes skills list
```

목록에서 해당 Skill을 확인합니다.

#### LLM Wiki 기본 경로

공식 LLM Wiki Skill에서는 기본적으로 다음 경로를 사용합니다.

```text
~/wiki
```

환경변수 `WIKI_PATH`를 사용하여 다른 경로를 지정할 수도 있습니다.

하지만 이번에는 기본 경로를 사용할 것입니다.

따라서 별도의 설정 키를 임의로 추가하지 않고 다음 경로를 기준으로 작업합니다.

```text
$HOME\wiki
```

중요한 점은 **Hermes가 Wiki 경로를 알고 있다고 해서 모든 작업에서 자동으로 해당 문서를 읽는 것은 아니라는 사실**입니다.

필요한 작업에서는 Wiki 경로와 읽어야 하는 파일을 명확하게 전달해야 합니다.

---

### Step 10. Hermes로 LLM Wiki 초기화

Hermes를 실행합니다.

```powershell
hermes
```

이후 Hermes 대화 화면에서 다음과 같이 요청할 수 있습니다.

```text
/llm-wiki

LLM Wiki를 만들고,
앞으로 Hermes가 주요 업무 지식 공간으로 활용하도록 설정해 줘.

Wiki 경로:
$HOME\wiki

원하는 구조:

wiki/
├── SCHEMA.md
├── index.md
├── log.md
├── 00_home/
├── raw/
├── queries/
├── entities/
├── concepts/
├── content/
└── ops/
    ├── inbox/
    └── projects/

조건:

1. 기존 Wiki가 있으면 먼저 구조를 확인한다.
2. 기존 파일은 임의로 덮어쓰지 않는다.
3. SCHEMA.md, index.md, log.md의 역할을 구분한다.
4. raw 원문과 query 판단을 분리한다.
5. 실제 개인정보와 비밀정보는 저장하지 않는다.
6. 새 파일을 만들기 전에 작업 범위를 보고한다.
7. 작업 완료 후 생성하거나 변경한 파일을 정리한다.
```

여기서 `/llm-wiki`는 LLM Wiki Skill을 호출하는 명령입니다.

설치된 Hermes 환경에서 해당 Skill을 인식해야 정상적으로 동작합니다.

따라서 `llm-wiki`가 설치되지 않았거나 호출이 인식되지 않는 경우에는 Skill 설치 상태부터 확인해야 합니다.

#### 전체 경로보다 작업 범위를 먼저 확인해야 하는 이유

예를 들어 기존에 다음과 같은 파일들이 있다고 가정하겠습니다.

```text
wiki/
├── SCHEMA.md
├── index.md
├── log.md
└── concepts/
    └── redis.md
```

이때 Hermes에게 단순히 Wiki를 만들어 달라고 요청하면 기존 파일을 변경할 가능성이 있습니다.

따라서 기존 구조를 먼저 확인하고 필요한 파일만 생성하도록 요청해야 합니다.

특히 `SCHEMA.md`는 Wiki의 문서 규칙을 정의하는 파일이므로 변경 시 다른 문서에 영향을 줄 수 있습니다.

---

### Step 11. Hermes로 첫 Wiki 기록 생성

이제 실제 기술 문의 샘플을 사용하여 Raw와 Query를 생성하겠습니다.

이번에는 개인정보가 포함되지 않은 가상 문의를 사용합니다.

#### 샘플 문의

```text
문의 유형:
API 응답 오류

내용:
상품 조회 API를 호출하면
일부 요청에서 504 Gateway Timeout이 발생합니다.

발생 조건:
특정 시간대에 요청이 집중될 때 발생합니다.

확인된 정보:
API Gateway에서 504 응답이 관찰되었습니다.

미확인 정보:
실제 원인과 영향 범위
```

중요한 것은 확인된 사실과 확인되지 않은 정보를 구분하는 것입니다.

이제 Hermes가 두 개의 Markdown 파일을 생성하도록 요청하겠습니다.

#### PowerShell 실행

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Month = Get-Date -Format 'yyyy-MM'
$Today = Get-Date -Format 'yyyy-MM-dd'

Set-Location -Path $WikiRoot

$Prompt = @"
현재 작업 디렉터리 $WikiRoot를 기준으로 작업해 줘.

기존 SCHEMA.md, index.md, log.md가 있다면
먼저 읽고 절대 덮어쓰지 마.

개인정보가 없는 다음 샘플 문의를 사용해
raw 원문과 query 기록을 각각 만들어 줘.

샘플 문의:
상품 조회 API에서 간헐적으로
504 Gateway Timeout이 발생한다.
특정 시간대에 요청이 집중될 때 관찰되었다.
실제 원인은 아직 확인되지 않았다.

Raw 파일:
raw/requests/daily-request/$Month/daily-request-$Today.md

Query 파일:
queries/daily-request/$Month/daily-request-$Today.md

작성 규칙:

1. raw 파일은 type: raw로 작성한다.
2. raw 파일에는 원문과 출처만 기록하고 해석을 섞지 않는다.
3. query 파일은 type: query로 작성한다.
4. query 파일의 sources에 raw 파일의 상대 경로를 기록한다.
5. 확인되지 않은 원인을 확정된 사실처럼 작성하지 않는다.
6. 두 파일 모두 다음 속성을 포함한다.
   - title
   - created
   - updated
   - timestamp
   - tags
   - keywords
   - signals
   - sources
   - point_count
7. 기존 파일이 있다면 덮어쓰지 말고 먼저 상태를 보고한다.
8. 파일 생성 이후 실제 경로와 각 파일의 첫 10줄을 보여 준다.
"@

hermes chat -q $Prompt
```

이 명령어는 Hermes에 하나의 요청을 전달합니다.

#### hermes chat -q

```powershell
hermes chat -q $Prompt
```

`-q`는 질의 내용을 전달하는 옵션입니다.

대화형 화면을 직접 조작하지 않고 특정 요청을 실행하는 방식으로 사용할 수 있습니다.

#### 예상 실행 흐름

```mermaid
flowchart TD
    A["PowerShell에서 프롬프트 생성"]
    --> B["Hermes 실행"]

    B --> C["기존 Wiki 확인"]

    C --> D["SCHEMA / index / log 확인"]

    D --> E["Raw 파일 생성"]

    E --> F["Query 파일 생성"]

    F --> G["출처 경로 연결"]

    G --> H["생성 결과 보고"]
```

이때 실제 파일이 생성되었는지 확인해야 합니다.

AI가 파일을 만들었다고 응답한 사실만으로 완료를 판단해서는 안 됩니다.

---

### Step 12. 생성된 Wiki 파일 확인

Hermes의 작업이 완료되었다면 PowerShell에서 실제 파일을 확인합니다.

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Month = Get-Date -Format 'yyyy-MM'
$Today = Get-Date -Format 'yyyy-MM-dd'

$RawTarget = Join-Path `
  $WikiRoot "raw\requests\daily-request\$Month\daily-request-$Today.md"

$QueryTarget = Join-Path `
  $WikiRoot "queries\daily-request\$Month\daily-request-$Today.md"

foreach ($Target in @($RawTarget, $QueryTarget)) {

    if (Test-Path -LiteralPath $Target -PathType Leaf) {
        Write-Output "created: $Target"
    }
    else {
        Write-Output "missing: $Target"
    }
}
```

이 프로그램은 두 파일의 존재 여부를 확인합니다.

#### 정상 결과 예시

```text
created: C:\Users\User\wiki\raw\requests\daily-request\2026-12\daily-request-2026-12-22.md

created: C:\Users\User\wiki\queries\daily-request\2026-12\daily-request-2026-12-22.md
```

이 출력은 파일이 존재할 때의 예상 형태입니다.

실제 파일이 생성되지 않았다면 `missing`이 출력됩니다.

#### 파일 내용 확인

다음 명령어로 파일의 처음 10줄을 확인할 수 있습니다.

```powershell
Get-Content $RawTarget -TotalCount 10
```

```powershell
Get-Content $QueryTarget -TotalCount 10
```

이때 다음 사항을 확인해야 합니다.

| 검증 항목 | 확인 내용 |
|---|---|
| 파일 존재 | 두 파일이 생성되었는가? |
| 날짜 | 폴더와 파일명 날짜가 일치하는가? |
| Raw Type | `type: raw`인가? |
| Query Type | `type: query`인가? |
| 출처 | Query에서 Raw를 참조하는가? |
| 사실과 추정 | 확인되지 않은 원인을 단정하지 않았는가? |
| 기존 파일 | 기존 파일을 덮어쓰지 않았는가? |

---

### Step 13. 생성 결과를 다시 검토하기

이번에는 Hermes에게 생성된 파일을 검토하도록 요청하겠습니다.

중요한 점은 **검토 단계에서 파일을 수정하지 않도록 하는 것**입니다.

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Month = Get-Date -Format 'yyyy-MM'
$Today = Get-Date -Format 'yyyy-MM-dd'

$RawDirectory = Join-Path `
  $WikiRoot "raw\requests\daily-request\$Month"

$QueryDirectory = Join-Path `
  $WikiRoot "queries\daily-request\$Month"

Set-Location -Path $WikiRoot

$ReviewPrompt = @"
$RawDirectory와 $QueryDirectory 아래에서
$Today 날짜의 파일을 찾아 줘.

다음 항목을 검증해 줘.

1. 파일명의 날짜
2. frontmatter의 created와 updated
3. title에 포함된 날짜
4. query의 sources 경로
5. 실제 raw 파일의 존재 여부
6. raw 원문과 query 판단의 분리 여부

문제가 있다면 수정하지 말고
불일치 목록만 보고해 줘.
"@

hermes chat -q $ReviewPrompt
```

이렇게 하면 파일 작성과 검증을 구분할 수 있습니다.

다만 동일한 AI가 검토하므로 모든 오류를 발견한다고 보장할 수는 없습니다.

따라서 중요한 문서는 사람이 출처와 내용을 직접 확인해야 합니다.

#### 검토 결과 예시

```text
검토 대상:
- raw/requests/daily-request/2026-12/daily-request-2026-12-22.md
- queries/daily-request/2026-12/daily-request-2026-12-22.md

검토 결과:

파일명 날짜:
PASS

created / updated:
PASS

Query sources:
PASS

Raw와 Query 분리:
PASS

추가 확인:
API 오류의 실제 원인은 아직 확인되지 않음
```

위 결과는 출력 형식을 설명하기 위한 예시입니다.

실제로 동일한 결과가 생성된다는 의미는 아닙니다.

---

### Step 14. Cron으로 첫 자동화 작업 실행

지금까지는 사용자가 직접 Hermes에 요청하여 Wiki 파일을 생성했습니다.

하지만 실제 업무에서는 반복해서 실행해야 하는 작업이 존재합니다.

예를 들어 다음과 같습니다.

```text
매일 오전 9시 기술 문의 확인

두 시간마다 긴급 메일 확인

매주 월요일 회의 일정 요약

매주 금요일 프로젝트 진행 상황 정리
```

이러한 작업을 자동으로 실행하려면 예약 작업이 필요합니다.

Hermes에서는 Cron 기능을 활용할 수 있습니다.

#### Cron이란?

Cron은 정해진 시간이나 주기에 따라 작업을 실행하는 기능입니다.

예를 들어 다음과 같은 작업을 등록할 수 있습니다.

```text
매일 오전 9시
    ↓
기술 문의 확인
    ↓
새로운 문의 분석
    ↓
Wiki에 결과 저장
```

하지만 Cron을 설정할 때 단순히 실행 시간만 정의해서는 안 됩니다.

다음과 같은 조건도 필요합니다.

- 언제 실행할 것인가?
- 어떤 정보를 읽을 것인가?
- 어디에 결과를 저장할 것인가?
- 변화가 없으면 어떻게 처리할 것인가?
- 실패하면 어떻게 기록할 것인가?
- 언제 중지할 것인가?

이번에는 실제 외부 시스템을 연결하지 않고 간단한 테스트용 Cron을 생성하겠습니다.

---

### Step 15. Cron 테스트 경로 생성

먼저 테스트용 결과를 저장할 폴더를 생성합니다.

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Month = Get-Date -Format 'yyyy-MM'

$CronDirectory = Join-Path `
  $WikiRoot "raw\cron-smoke\$Month"

New-Item `
  -ItemType Directory `
  -Path $CronDirectory `
  -Force | Out-Null
```

이 명령어는 다음과 같은 디렉터리를 생성합니다.

```text
wiki/
└── raw/
    └── cron-smoke/
        └── 2026-12/
```

여기서 `cron-smoke`는 테스트 작업을 나타내는 이름입니다.

Smoke Test는 시스템의 핵심 기능이 최소한 정상적으로 동작하는지 확인하는 테스트를 의미합니다.

이번에는 Cron 등록과 실행, 결과 파일 생성이 가능한지만 확인합니다.

---

### Step 16. One-shot Cron 등록

이번에는 1분 뒤 한 번 실행되는 테스트 작업을 등록하겠습니다.

#### PowerShell 명령어

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Month = Get-Date -Format 'yyyy-MM'

$CronDirectory = Join-Path `
  $WikiRoot "raw\cron-smoke\$Month"

$CronPrompt = @"
테스트 작업이다.

$CronDirectory 아래에
현재 날짜가 포함된 Markdown 파일 하나를 만들어 줘.

파일에는 다음 내용을 기록해 줘.

1. 실행 날짜
2. 실행 시각
3. smoke test라는 문장

실제 개인정보는 넣지 마.

파일을 생성한 뒤
결과 파일의 절대 경로를 응답에 포함해 줘.
"@

hermes cron create `
  '1m' `
  $CronPrompt `
  --name 'wiki-date-smoke' `
  --deliver local
```

각 옵션을 살펴보겠습니다.

#### 1m

```powershell
'1m'
```

현재 Hermes의 자연어 기반 일정 표현에서 1분 뒤 실행할 작업을 지정하는 값입니다.

#### --name

```powershell
--name 'wiki-date-smoke'
```

Cron 작업에 이름을 지정합니다.

#### --deliver

```powershell
--deliver local
```

작업 결과의 전달 방식을 로컬로 설정합니다.

여기서 주의해야 할 점이 있습니다.

**`--deliver local`을 사용했다고 해서 지정한 Wiki 디렉터리에 원하는 Markdown 파일이 자동 생성되는 것은 아닙니다.**

Wiki 파일 생성은 Cron 작업에 전달한 프롬프트에서 별도로 요청한 작업입니다.

따라서 Cron 등록 여부와 실제 Wiki 파일 생성 여부를 각각 확인해야 합니다.

---

### Step 17. Cron 등록 상태 확인

Cron을 등록했다면 다음 명령어를 실행합니다.

```powershell
hermes cron list
```

이 명령어는 등록된 Cron 작업 목록을 확인합니다.

이후 다음 명령어를 실행합니다.

```powershell
hermes cron status
```

현재 Cron 실행 환경과 작업 상태를 확인합니다.

#### 확인해야 할 항목

| 항목 | 확인 내용 |
|---|---|
| 작업 이름 | `wiki-date-smoke` |
| 실행 일정 | 1분 후 실행 |
| 반복 여부 | 한 번만 실행 |
| 실행 상태 | 예약 또는 실행 완료 |
| 결과 경로 | `raw/cron-smoke/YYYY-MM/` |
| 작업 식별자 | 실제 Job ID |

여기서 중요한 것은 **Cron 목록에 작업이 등록되었다는 사실이 실행 성공을 의미하지 않는다는 점**입니다.

작업이 등록되었더라도 실제 실행 과정에서 오류가 발생할 수 있습니다.

따라서 다음 단계에서는 파일이 생성되었는지 확인해야 합니다.

---

### Step 18. Cron 실행 결과 확인

예약된 작업의 실행 시점이 지난 뒤 결과 디렉터리를 확인합니다.

```powershell
$WikiRoot = Join-Path $HOME 'wiki'

$Month = Get-Date -Format 'yyyy-MM'

$CronDirectory = Join-Path `
  $WikiRoot "raw\cron-smoke\$Month"

Get-ChildItem $CronDirectory
```

정상적으로 실행되었다면 오늘 날짜가 포함된 Markdown 파일이 생성되어 있어야 합니다.

예를 들어 다음과 같습니다.

```text
2026-12-22-cron-smoke.md
```

파일 내용을 확인합니다.

```powershell
Get-Content `
  (Join-Path $CronDirectory '2026-12-22-cron-smoke.md')
```

실제 파일명은 Hermes가 생성한 결과를 기준으로 확인해야 합니다.

#### 예상 파일 내용

```markdown
# Cron Smoke Test 2026-12-22

실행 날짜: 2026-12-22

실행 시각: 10:00 KST

결과: smoke test
```

위 내용은 정상적인 결과의 예시입니다.

실제 실행 시각과 파일명은 작업이 실행된 환경에 따라 달라집니다.

#### Cron 결과 확인 기준

```text
Cron 작업이 등록되었는가?

예정된 시각에 실행되었는가?

결과 파일이 실제로 생성되었는가?

파일명에 날짜가 포함되어 있는가?

본문에 실행 시각이 존재하는가?

smoke test라는 문장이 포함되어 있는가?
```

이 조건을 모두 확인한 뒤 테스트 성공 여부를 판단합니다.

---

### Step 19. 테스트 Cron 삭제

테스트가 완료되었다면 임시 Cron 작업을 정리하겠습니다.

먼저 실제 Job ID를 확인합니다.

```powershell
hermes cron list
```

이후 다음 명령어를 실행합니다.

```powershell
$JobId = 'YOUR_JOB_ID'

hermes cron remove $JobId
```

`YOUR_JOB_ID`에는 실제 Cron 목록에서 확인한 값을 입력해야 합니다.

임의로 Job ID를 만들어 입력하지 않아야 합니다.

삭제가 완료되었는지 확인합니다.

```powershell
hermes cron list
```

목록에 해당 작업이 남아 있지 않은지 확인합니다.

이 과정이 중요한 이유는 테스트용 작업을 계속 남겨두면 의도하지 않은 실행이 발생할 수 있기 때문입니다.

이번에는 단발성 작업이므로 일반적인 반복 Cron과 차이가 있지만, 테스트 완료 이후 작업 상태를 확인하고 정리하는 습관을 유지하는 것이 좋습니다.

---

### Step 20. 실제 반복 작업을 위한 Cron 계약 작성

지금까지는 단순한 Smoke Test를 수행했습니다.

실제 업무에서는 Cron 작업을 등록하기 전에 더 구체적인 운영 기준이 필요합니다.

이번에는 긴급 메일 확인 작업을 예로 들어 보겠습니다.

#### Cron 계약 카드

```text
=== Cron 계약 카드 ===

작업 이름:
gmail-urgent-triage

업무 주제:
gmail-urgent-triage

실행 주기:
2시간마다

시간대:
Asia/Seoul

입력:
Gmail 읽지 않은 메일

원문 저장 경로:
~/wiki/raw/feeds/gmail-urgent-triage/YYYY-MM/

운영 기록 경로:
~/wiki/ops/inbox/gmail-urgent-triage/YYYY-MM/

파일명:
gmail-urgent-triage-YYYY-MM-DD.md

정상 결과:
신규 긴급 메일 목록 및 대응 필요 여부

변화 없음:
불필요한 알림 전송하지 않음

사람에게 알릴 조건:
새로운 긴급 메일
중요한 변경
인증 오류

실패 시 보존:
마지막 성공 기록
오류 원인
재시도 필요 여부

중지 방법:
pause 또는 remove
```

여기서 중요한 부분은 작업 이름과 저장 경로를 구분했다는 사실입니다.

Cron 이름은 실행 작업을 식별합니다.

반면 Wiki 폴더는 업무의 주제를 나타냅니다.

따라서 Cron 작업 이름이 변경되더라도 기존 업무 기록의 저장 경로까지 반드시 변경할 필요는 없습니다.

#### 변화 없음과 실패의 차이

Cron을 운영할 때 자주 발생하는 실수 중 하나는 변화가 없는 상황과 실행 실패를 구분하지 않는 것입니다.

예를 들어 다음 두 결과를 살펴보겠습니다.

**변화 없음**

```text
정상적으로 메일을 조회했습니다.

새로운 긴급 메일은 없습니다.
```

**실행 실패**

```text
Gmail 인증 오류로 메일 목록을 조회하지 못했습니다.
```

두 결과는 완전히 다릅니다.

첫 번째는 작업을 정상적으로 수행했지만 새로운 데이터가 없는 상황입니다.

두 번째는 작업 자체가 실패한 상황입니다.

따라서 실패를 단순히 새로운 데이터가 없는 상태로 기록해서는 안 됩니다.

실제 운영에서는 이 차이를 명확하게 구분해야 합니다.

---

### 구조

#### LLM Wiki의 전체 데이터 흐름

지금까지 구성한 Wiki의 데이터 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["외부 입력"]

    A --> B["Raw"]
    B --> C["원문 및 출처 보존"]

    C --> D["Queries / Ops Inbox"]

    D --> E["질문과 판단"]
    E --> F{"재사용할 가치가 있는가?"}

    F -->|Yes| G["Concepts / Entities"]
    F -->|No| H["기존 기록 유지"]

    G --> I["Content / Ops Projects"]

    I --> J["업무 산출물"]

    J --> K["Index 및 Log 관리"]

    K --> L["다음 작업에서 재사용"]
```

이 구조에서는 정보가 수집된 이후 여러 단계로 발전할 수 있습니다.

첫 번째는 원문을 보존하는 단계입니다.

두 번째는 원문을 분석하고 질문과 판단을 기록하는 단계입니다.

세 번째는 반복해서 참고할 가치가 있는 내용을 지식 노드로 정리하는 단계입니다.

네 번째는 해당 지식을 실제 업무 산출물에 활용하는 단계입니다.

#### Raw, Query, Wiki의 차이

예를 들어 API 장애 분석 업무를 생각해 보겠습니다.

**Raw**

```text
2026-12-22 10:13
API Gateway 504 발생

2026-12-22 10:14
Backend request timeout 발생
```

**Query**

```text
API Gateway의 504와 Backend Timeout은
같은 원인으로 발생했는가?

DB 연결 풀 부족과 연관성이 있는가?

외부 API 응답 지연 가능성은 없는가?
```

**Concept 또는 Entity**

```text
API Gateway Timeout 발생 원인과
확인 방법 정리

관련 타임아웃 설정과
실제 장애 사례 연결
```

**Ops**

```text
장애 대응 결과

적용한 수정 사항

재발 방지 계획

후속 조치 담당자
```

이처럼 동일한 사건과 관련된 정보라도 역할에 따라 저장 위치가 달라질 수 있습니다.

---

### 실무에서의 활용

LLM Wiki를 실제 업무에 적용할 때는 폴더를 많이 만드는 것보다 반복해서 발생하는 문제를 중심으로 구조를 확장하는 것이 좋습니다.

다음은 백엔드 개발 및 운영 업무에 적용할 수 있는 대표적인 활용 방법입니다.

#### 1. 장애 분석 기록 관리

서비스 운영 과정에서 발생한 장애를 Wiki에 체계적으로 기록할 수 있습니다.

예를 들어 다음과 같은 구조를 사용할 수 있습니다.

```text
wiki/
├── raw/
│   └── incidents/
│       └── 2026-12/
│           └── incident-2026-12-22.md
│
└── ops/
    └── projects/
        └── incident-analysis/
            └── 2026-12/
                └── incident-analysis-2026-12-22.md
```

Raw에는 실제 로그와 관찰된 현상을 기록합니다.

Ops에는 장애 분석과 대응 결과를 정리합니다.

이렇게 하면 나중에 비슷한 장애가 발생했을 때 이전 대응 사례를 참고할 수 있습니다.

#### 2. 기술 도입 검토 기록 관리

새로운 기술을 도입할 때는 여러 대안을 비교합니다.

예를 들어 메시지 브로커를 선택한다고 가정하겠습니다.

다음과 같은 내용을 기록할 수 있습니다.

```text
Kafka 검토

RabbitMQ 검토

Azure Service Bus 검토

도입 목적

운영 비용

처리량 요구사항

장애 복구 전략

최종 결정
```

이러한 정보를 Wiki에 보관하면 나중에 기술 선택의 이유를 다시 확인할 수 있습니다.

특히 의사결정이 바뀌었다면 이전 결정을 삭제하지 않고 변경 이유를 기록하는 것이 중요합니다.

#### 3. API 변경 이력 관리

API 변경 사항을 날짜별로 관리할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
ops/
└── projects/
    └── api-change-history/
        └── 2026-12/
            └── api-change-history-2026-12-22.md
```

변경 사항에는 다음 정보를 포함할 수 있습니다.

- 변경된 API
- 요청 및 응답 구조
- 하위 호환성 영향
- 변경 이유
- 관련 테스트
- 적용 시점

이러한 기록은 장애 분석과 클라이언트 호환성 문제를 확인할 때 도움이 됩니다.

#### 4. 반복되는 기술 질문 관리

개발 과정에서 동일한 질문이 반복되는 경우가 있습니다.

예를 들어 다음과 같은 질문입니다.

```text
JPA에서 벌크 UPDATE 이후
영속성 컨텍스트를 초기화해야 하는 이유는?

@Transactional이 적용되어도
동시성 문제가 발생하는 이유는?

Redis 캐시 무효화는
어떤 시점에 수행해야 하는가?
```

처음에는 이러한 질문을 `queries/`에 저장할 수 있습니다.

이후 충분한 근거가 모이고 반복적으로 활용할 가치가 있다면 `concepts/`로 정리할 수 있습니다.

중요한 것은 질문이 등장했다는 이유만으로 모든 질문을 장기 지식 노드로 만드는 것이 아니라는 점입니다.

재사용 가치와 근거의 충분성을 고려해야 합니다.

#### 5. 개발팀 회의 결정 사항 관리

개발팀 회의에서는 다양한 기술적 결정이 이루어집니다.

하지만 시간이 지나면 왜 특정 방향을 선택했는지 기억하기 어려울 수 있습니다.

이를 위해 다음과 같은 구조를 활용할 수 있습니다.

```text
ops/
└── meetings/
    └── 2026-12/
        └── 2026-12-22_서비스 캐시 정책과 배포 일정 확정.md
```

회의록에는 다음 사항을 구분하여 기록합니다.

```text
논의한 내용

결정된 사항

보류된 사항

담당자

마감일

후속 조치
```

확정되지 않은 내용을 결정된 사항으로 기록하지 않도록 주의해야 합니다.

#### 6. Cron 실행 결과의 장기 보관

반복 자동화 작업은 성공 여부뿐 아니라 실행 결과의 변화도 중요합니다.

예를 들어 매일 서비스 상태를 확인한다고 가정하겠습니다.

단순히 성공 메시지만 저장하기보다 다음과 같은 항목을 기록할 수 있습니다.

```text
실행 시각

조회한 데이터 범위

새로운 이상 징후

이전 실행 대비 변화

확인하지 못한 항목

다음 점검 필요 여부
```

이렇게 하면 매일 생성된 실행 기록을 비교하여 변화를 확인할 수 있습니다.

#### 7. 업무별 저장 경로 라우팅

입력 채널이 여러 개더라도 저장 경로는 업무 기준으로 구분하는 것이 좋습니다.

예를 들어 Telegram과 Gmail, CLI에서 모두 기술 문의가 들어올 수 있습니다.

하지만 입력 채널이 다르다는 이유만으로 별도의 지식 공간을 만들 필요는 없습니다.

```mermaid
flowchart TD
    A["Telegram"] --> D["업무 유형 분류"]

    B["Gmail"] --> D

    C["Hermes CLI"] --> D

    D --> E{"업무 유형"}

    E -->|기술 문의| F["queries/daily-request"]
    E -->|운영 이슈| G["ops/inbox"]
    E -->|프로젝트 결정| H["ops/projects"]
    E -->|콘텐츠 작성| I["content"]
```

이러한 방식은 입력 채널이 변경되어도 기존 업무 기록을 유지할 수 있다는 장점이 있습니다.

#### 8. Wiki 링크를 통한 지식 연결

Obsidian에서는 다음과 같은 내부 링크를 사용할 수 있습니다.

```markdown
[[concepts/redis-cache-policy]]
```

이 링크를 사용하면 관련 문서를 연결할 수 있습니다.

예를 들어 장애 분석 문서에서 Redis 캐시 정책 문서를 참조할 수 있습니다.

```markdown
이번 장애는 Redis 연결 오류와 연관되어 있습니다.

관련 운영 기준:
[[concepts/redis-cache-policy]]
```

이렇게 연결된 문서들은 Obsidian의 Backlinks와 Graph View에서도 활용할 수 있습니다.

단순히 문서가 존재하는 것보다 관련 문서가 적절하게 연결되어 있는지가 중요합니다.

#### 9. 문서 변경 이력과 검수 상태 관리

AI가 작성한 문서를 바로 확정된 지식으로 취급하지 않는 것이 좋습니다.

예를 들어 다음과 같은 상태를 관리할 수 있습니다.

```text
DRAFT

NEEDS_REVIEW

APPROVED

SUPERSEDED
```

이러한 상태는 프로젝트에서 추가로 정의한 운영 규칙의 예시입니다.

원문에 자동으로 제공되는 Hermes의 고정 상태값은 아닙니다.

필요하다면 `SCHEMA.md`에서 사용 가능한 상태와 변경 조건을 정의할 수 있습니다.

#### 10. 오래된 지식의 재검토

Wiki에 저장된 정보도 시간이 지나면 유효하지 않을 수 있습니다.

예를 들어 특정 라이브러리의 설정 방법이 변경되거나 서비스 운영 정책이 수정될 수 있습니다.

따라서 다음 정보를 관리하면 도움이 됩니다.

```text
최초 작성일

마지막 확인일

정보의 출처

사용 중인 버전

재검토가 필요한 조건
```

예를 들어 Spring Boot 3.x에서 작성한 설정 문서를 Spring Boot 4.x 프로젝트에 그대로 적용하면 문제가 발생할 수 있습니다.

따라서 관련 버전과 확인 시점을 함께 기록하는 것이 중요합니다.

#### 11. 동일한 원문의 중복 저장 방지

같은 원문이 여러 경로에서 들어올 수 있습니다.

예를 들어 하나의 기술 문서를 웹 링크로 수집하고 PDF로도 보관할 수 있습니다.

이때 중복된 원문을 무분별하게 저장하면 서로 다른 버전의 내용이 혼재할 수 있습니다.

따라서 원문을 수집할 때는 다음 사항을 확인하는 것이 좋습니다.

```text
원문 URL

수집 날짜

문서 버전

파일 해시

기존 원문 존재 여부
```

필요하다면 파일 해시를 사용하여 동일한 자료를 중복 저장하는 문제를 줄일 수 있습니다.

#### 12. 업무 하네스와 Wiki의 관계 명확화

Wiki가 잘 구성되어 있다고 해서 모든 업무가 자동화되는 것은 아닙니다.

Wiki는 업무 지식과 근거를 관리하는 공간입니다.

실제 작업을 자동으로 수행하려면 Hermes의 실행 기능이나 Skills, Cron 등이 필요합니다.

따라서 다음과 같이 역할을 구분해야 합니다.

| 구성 요소 | 역할 |
|---|---|
| Hermes | 실제 작업 실행 |
| Skills | 반복 절차 정의 |
| Cron | 정기 실행 |
| Wiki | 업무 지식과 결과 보관 |
| SCHEMA.md | 문서 작성 규칙 |
| 사람 | 중요한 결정과 최종 승인 |

이러한 책임을 구분하면 특정 도구가 변경되더라도 전체 업무 기록을 유지하기 쉬워집니다.

---

### LLM Wiki 운영 시 주의할 점

#### 1. Hermes와 Wiki 경로를 혼동하지 않아야 한다

Hermes의 내부 실행 경로와 Wiki의 업무 기록 경로는 목적이 다릅니다.

특히 인증 정보가 포함된 Hermes 설정 파일을 Wiki에 복사하지 않아야 합니다.

#### 2. 원문과 판단을 섞지 않아야 한다

Raw에는 확인된 원문과 출처를 저장합니다.

AI가 해석하거나 추정한 내용은 Query 또는 다른 지식 노드에 기록해야 합니다.

#### 3. 기존 Wiki를 임의로 덮어쓰지 않아야 한다

이미 운영 중인 Wiki가 있다면 먼저 구조와 문서 규칙을 확인해야 합니다.

특히 `SCHEMA.md`, `index.md`, `log.md`의 기존 내용을 임의로 교체하지 않아야 합니다.

#### 4. 날짜 규칙을 일관되게 적용해야 한다

파일명과 제목, Frontmatter의 날짜가 서로 다르면 검색과 자동화에서 혼란이 발생할 수 있습니다.

따라서 날짜 생성 방식을 통일해야 합니다.

#### 5. Cron 등록과 실행 성공을 구분해야 한다

Cron 목록에 작업이 표시된다고 해서 실제 결과 파일이 생성되었다는 의미는 아닙니다.

실제 저장 경로와 파일 내용을 확인해야 합니다.

#### 6. 개인정보와 비밀정보를 저장하지 않아야 한다

실제 고객 정보나 API Key, 인증 토큰을 Wiki에 저장하지 않아야 합니다.

특히 외부 메신저나 이메일에서 수집한 자료는 개인정보가 포함되어 있을 수 있으므로 저장 전에 검토해야 합니다.

#### 7. 처음부터 복잡한 폴더 구조를 만들 필요는 없다

Wiki를 처음 구축할 때 모든 업무를 예상하여 수십 개의 폴더를 만들 필요는 없습니다.

대표 반복 업무 하나를 선택하고 필요한 구조부터 만드는 것이 효과적입니다.

---

### 정리

LLM Wiki는 AI가 수행한 업무 결과를 다음 작업에서도 다시 활용할 수 있도록 만드는 지식 저장소입니다.

Hermes는 AI 모델과 도구를 연결하여 현재의 작업을 수행하는 실행 환경입니다.

반면 LLM Wiki는 업무 규칙, 원문, 판단, 결정 사항, 결과물을 지속적으로 관리하는 기록 환경입니다.

두 구성 요소의 역할을 분리하면 AI 실행 환경이 변경되더라도 업무 지식을 독립적으로 관리할 수 있습니다.

이번에는 먼저 Hermes의 설치 상태와 실행 환경을 확인했습니다.

이후 `$HOME\wiki` 디렉터리를 생성하고 Obsidian에서 동일한 폴더를 Vault로 열었습니다.

Wiki의 기본 폴더 구조를 정의하고 Raw, Query, Entity, Concept, Content, Ops의 역할을 구분했습니다.

또한 날짜와 파일명 규칙을 설정하여 반복 업무 결과를 다시 찾기 쉬운 형태로 저장하도록 구성했습니다.

Hermes의 LLM Wiki Skill을 확인한 뒤 실제 기술 문의 샘플을 바탕으로 Raw와 Query 파일을 생성하는 방법을 살펴보았습니다.

이 과정에서 AI가 파일을 생성했다고 응답하는 것과 실제 파일이 존재하는 것은 별개의 검증이라는 점도 확인했습니다.

마지막으로 Hermes Cron을 활용하여 간단한 예약 작업을 등록하고 실제 결과 파일의 생성 여부를 검증하는 구조를 살펴보았습니다.

이러한 구조에서 중요한 것은 단순히 많은 문서를 저장하는 것이 아닙니다.

**어떤 원문을 바탕으로 어떤 판단이 이루어졌으며, 그 판단을 다음 작업에서 어떻게 다시 활용할 수 있는지 관리하는 것**입니다.

LLM Wiki가 이러한 역할을 수행한다면 AI와의 대화에서 생성된 유용한 정보가 일회성 결과로 사라지지 않고 지속적으로 활용할 수 있는 업무 지식으로 축적될 수 있습니다.

#### 한 줄 요약

LLM Wiki는 Hermes의 실행 환경과 분리된 Markdown 기반 업무 지식 공간으로, 원문·질문·판단·결과물을 정해진 규칙과 경로에 저장하고 연결하여 AI가 수행한 작업을 다음 업무에서도 재사용할 수 있도록 만드는 구조입니다.
