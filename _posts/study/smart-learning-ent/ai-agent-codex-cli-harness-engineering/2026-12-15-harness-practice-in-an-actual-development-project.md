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

AI 코딩 에이전트를 개발 프로젝트에 도입할 때 가장 먼저 고려해야 하는 것은 어떤 모델을 사용할 것인지가 아닙니다.

**AI가 기존 프로젝트를 정확하게 이해하고, 정해진 개발 절차에 따라 변경 사항을 구현하고 검증할 수 있는 환경을 만드는 것**이 중요합니다.

예를 들어 Spring Boot 기반의 결제 서비스를 운영하고 있다고 가정하겠습니다.

이 서비스에는 결제 승인, 결제 취소, 정산, 쿠폰 발급 및 사용 등 다양한 기능이 존재합니다.

개발자는 AI 에이전트에게 다음과 같이 요청할 수 있습니다.

```text
쿠폰 사용 API에서 발생할 수 있는 동시성 문제를 해결해 주세요.

기존 API 규격은 유지하고,
동일한 쿠폰을 여러 사용자가 동시에 사용할 수 없도록 수정해 주세요.
```

일반적인 AI 코딩 에이전트라면 프로젝트 파일을 탐색하고 코드를 수정한 뒤 테스트를 실행할 수 있습니다.

하지만 이러한 작업을 AI에게 모두 맡기는 것만으로는 충분하지 않습니다.

다음과 같은 문제가 발생할 수 있기 때문입니다.

- 기존 프로젝트의 아키텍처와 다른 구조로 구현할 수 있습니다.
- 비즈니스 요구사항을 잘못 이해할 수 있습니다.
- 기존 코드와 관련 없는 부분까지 수정할 수 있습니다.
- 동시성 문제를 해결했다고 판단했지만 실제로는 해결되지 않았을 수 있습니다.
- 테스트 코드를 작성했지만 중요한 예외 상황을 누락할 수 있습니다.
- 검증되지 않은 코드를 최종 결과로 보고할 수 있습니다.

이러한 문제를 줄이기 위해서는 AI의 작업을 하나의 개발 프로세스로 관리해야 합니다.

이를 가능하게 하는 구조가 AI 개발 하네스(Agent Harness)입니다.

이번에는 실제 프로젝트에 하네스를 구성하고 적용하는 방법을 살펴보겠습니다.

---

### 개념

#### 개발 하네스란?

개발 하네스는 AI 에이전트가 소프트웨어 개발 작업을 수행할 수 있도록 실행 환경, 작업 지침, 도구, 검증 절차, 승인 정책을 통합한 구조입니다.

AI 모델이 코드를 생성하는 역할을 담당한다면, 하네스는 AI가 어떤 환경에서 어떤 절차를 거쳐 작업할 것인지를 관리합니다.

예를 들어 일반적인 개발 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["개발 요구사항"] --> B["AI 에이전트"]
    B --> C["코드 분석"]
    C --> D["코드 수정"]
    D --> E["결과 보고"]
```

이 구조에서는 코드 수정 이후의 품질 검증을 AI 에이전트의 자체 판단에 의존할 수 있습니다.

반면 하네스를 구성하면 다음과 같은 구조로 확장할 수 있습니다.

```mermaid
flowchart TD
    A["개발 요구사항"] --> B["Main Agent"]

    B --> C["프로젝트 규칙 확인"]
    C --> D["개발 계획 수립"]

    D --> E["Implementation Agent"]

    E --> F["코드 구현"]
    F --> G["단위 및 통합 테스트"]

    G --> H["Independent Reviewer"]
    G --> I["Test Auditor"]

    H --> J["검증 결과 통합"]
    I --> J

    J --> K{"검증 통과?"}

    K -->|No| L["오류 분석 및 수정"]
    L --> F

    K -->|Yes| M["CI/CD 검증"]

    M --> N["개발자 최종 검토"]
    N --> O["변경 사항 반영"]
```

여기서 중요한 점은 구현과 검증이 분리된다는 것입니다.

구현 에이전트는 기능 개발에 집중하고, 독립 리뷰어는 구현 결과에서 결함을 찾는 데 집중합니다.

또한 실제 테스트 결과와 정적 분석 결과를 별도로 검증하므로 AI의 판단만으로 작업 완료를 결정하지 않습니다.

Codex는 이러한 개발 워크플로를 구성할 수 있도록 프로젝트 지침, Skills, Subagents, Sandbox, Hooks, 비대화형 실행 기능을 제공합니다.

---

### 왜 사용하는가?

#### 기존 프로젝트에 AI를 바로 투입하면 발생하는 문제

새로운 프로젝트에서는 AI가 원하는 구조를 자유롭게 제안하도록 할 수 있습니다.

하지만 이미 운영 중인 프로젝트에서는 상황이 다릅니다.

기존 프로젝트에는 개발자가 오랫동안 유지해 온 설계 기준과 비즈니스 규칙이 존재합니다.

예를 들어 결제 서비스에서는 다음과 같은 조건이 중요할 수 있습니다.

| 영역 | 반드시 고려해야 하는 요소 |
|---|---|
| 결제 승인 | 중복 승인 방지 |
| 결제 취소 | 결제 상태 및 취소 금액 정합성 |
| 쿠폰 | 중복 사용 방지 |
| 정산 | 정산 금액의 정확성 |
| 데이터베이스 | 트랜잭션 및 동시성 제어 |
| 외부 API | 타임아웃 및 실패 복구 |
| 메시징 | 중복 메시지 및 재처리 |
| 배포 | 기존 서비스와의 호환성 |

AI가 이러한 규칙을 이해하지 못하고 코드를 수정하면 기능 자체는 정상적으로 동작하더라도 시스템 전체의 정합성이 훼손될 수 있습니다.

예를 들어 쿠폰 사용 API의 중복 호출 문제를 해결하기 위해 단순히 Java의 `synchronized` 키워드를 사용했다고 가정하겠습니다.

```java
public synchronized void useCoupon(Long couponId) {
    // 쿠폰 사용 처리
}
```

단일 JVM 인스턴스에서는 특정 동시 실행을 제어할 수 있습니다.

하지만 서버가 여러 인스턴스로 구성되어 있다면 각 JVM의 모니터 락은 서로 공유되지 않습니다.

따라서 여러 서버 인스턴스에서 동시에 발생하는 요청까지 제어할 수는 없습니다.

이러한 설계 오류는 프로젝트의 실행 환경과 요구사항을 함께 이해해야 발견할 수 있습니다.

하네스를 구성하면 AI가 구현을 시작하기 전에 프로젝트 구조, 비즈니스 규칙, 테스트 기준을 확인하도록 만들 수 있습니다.

더 나아가 구현 완료 이후에는 별도의 검증 절차를 통해 설계와 구현의 문제를 발견하도록 구성할 수 있습니다.

---

### 주요 특징

실제 개발 프로젝트에 하네스를 적용할 때는 여러 구성 요소를 하나의 거대한 설정 파일로 만드는 것보다 책임에 따라 분리하는 것이 효과적입니다.

| 구성 요소 | 역할 | 실제 프로젝트 적용 |
|---|---|---|
| AGENTS.md | 공통 개발 지침 | 아키텍처, 코딩 규칙, 테스트 기준 |
| Skills | 재사용 가능한 절차 | 기능 구현 및 검증 워크플로 |
| Subagents | 작업 역할 분리 | 구현, 리뷰, 테스트 검증 |
| Sandbox | 실행 권한 제한 | 프로젝트 내부 변경 허용 |
| Rules | 명령어 실행 정책 | Push 및 배포 명령어 통제 |
| Hooks | 생명주기 이벤트 처리 | 위험한 도구 호출 검사 |
| Tests | 실제 동작 검증 | 단위 및 통합 테스트 |
| CI/CD | 최종 검증 자동화 | 빌드, 테스트, 코드 리뷰 |

각각의 기능을 독립적으로 구성하면 하나의 구성 요소가 변경되더라도 전체 하네스를 다시 설계할 필요가 없습니다.

예를 들어 프로젝트의 테스트 도구가 변경되었다면 Skills와 테스트 실행 스크립트를 수정하면 됩니다.

반면 개발팀의 코드 리뷰 정책이 변경되었다면 리뷰어 설정과 검증 기준을 수정할 수 있습니다.

이러한 구조는 하네스를 프로젝트별로 확장하거나 여러 개발팀에 재사용하는 데 유리합니다.

---

### 예제 - Spring Boot 프로젝트에 하네스 적용

#### 1. 개발 프로젝트 선정

이번에는 다음과 같은 Spring Boot 프로젝트를 가정하겠습니다.

| 항목 | 구성 |
|---|---|
| Language | Java 21 |
| Framework | Spring Boot 4.2.0 |
| Build Tool | Gradle |
| Persistence | Spring Data JPA |
| Database | PostgreSQL |
| Test | JUnit 5, Testcontainers |
| AI Coding Agent | Codex |
| Version Control | Git |
| CI/CD | GitHub Actions |

Spring Boot 4.2.0은 2026년 11월 19일 정식 출시된 버전입니다. Spring Boot 4.x에서는 일부 Starter 구성이 변경되었으므로 기존 3.x 프로젝트에 적용할 때는 의존성 구성을 구분해야 합니다.

이번 예제에서는 다음과 같은 요구사항을 해결하겠습니다.

**요구사항: 쿠폰 중복 사용 방지**

```text
1. 쿠폰은 한 번만 사용할 수 있습니다.

2. 동일한 쿠폰에 여러 사용 요청이 동시에 발생하더라도
   실제 사용 처리는 한 번만 성공해야 합니다.

3. 이미 사용된 쿠폰을 다시 사용하려고 하면
   예외를 반환해야 합니다.

4. 기존 API의 요청 및 응답 규격은 유지해야 합니다.

5. 기존 운영 설정 파일은 변경하지 않습니다.

6. 동시성 문제가 해결되었는지 테스트해야 합니다.
```

단순히 쿠폰 상태를 변경하는 기능이 아니라, 여러 요청이 동시에 처리되더라도 데이터 정합성이 유지되도록 만드는 것이 목표입니다.

#### 2. 프로젝트 구조 확인

먼저 기존 프로젝트의 구조를 확인합니다.

```text
coupon-service/
│
├── src/
│   ├── main/
│   │   ├── java/
│   │   │   └── com/example/coupon/
│   │   │       ├── CouponApplication.java
│   │   │       ├── controller/
│   │   │       ├── service/
│   │   │       ├── repository/
│   │   │       └── domain/
│   │   │
│   │   └── resources/
│   │       ├── application.yml
│   │       └── application-prod.yml
│   │
│   └── test/
│       └── java/
│           └── com/example/coupon/
│
├── build.gradle
├── settings.gradle
├── gradlew
└── gradle/
```

하네스를 도입하기 전에 기존 프로젝트의 상태를 확인하는 것이 중요합니다.

예를 들어 현재 Git 상태를 확인합니다.

```bash
git status
```

출력 예시는 다음과 같습니다.

```text
On branch main
nothing to commit, working tree clean
```

이 결과는 현재 작업 트리에 커밋되지 않은 변경 사항이 없다는 것을 의미합니다.

이어서 기존 테스트를 실행합니다.

```bash
./gradlew test
```

테스트가 성공하면 일반적으로 다음과 같은 결과를 확인할 수 있습니다.

```text
BUILD SUCCESSFUL
```

여기서 중요한 것은 하네스 도입 전의 상태를 기록하는 것입니다.

기존 프로젝트에서 이미 실패하는 테스트가 존재한다면, AI가 코드를 수정한 뒤 발생한 문제인지 기존에 존재하던 문제인지 구분하기 어렵기 때문입니다.

따라서 기능 변경 이전에 다음 사항을 확인해야 합니다.

- 현재 Git 상태
- 기존 테스트 성공 여부
- 프로젝트의 Java 및 Spring Boot 버전
- 데이터베이스 연결 구조
- 주요 비즈니스 로직
- 코드 수정이 허용되는 범위

이 과정은 이후 변경 사항의 영향을 판단하는 기준이 됩니다.

#### 3. 작업 브랜치 생성

AI가 기존 메인 브랜치에서 직접 작업하도록 하기보다 별도의 작업 브랜치를 생성합니다.

```bash
git switch -c feature/coupon-concurrency
```

이 명령은 현재 브랜치를 기준으로 새로운 작업 브랜치를 생성하고 해당 브랜치로 이동합니다.

이후 작업 과정에서 AI가 파일을 수정하더라도 기존 메인 브랜치에 직접 영향을 주지 않습니다.

다만 Git 브랜치는 파일 시스템을 격리하지 않습니다.

동일한 작업 디렉터리를 여러 에이전트가 함께 사용한다면 여전히 파일 충돌이 발생할 수 있습니다.

독립적인 작업 공간이 필요한 경우에는 Git Worktree를 활용할 수 있습니다.

---

### 구조 - 하네스 디렉터리 구성

기존 Spring Boot 프로젝트에 다음 구조를 추가하겠습니다.

```text
coupon-service/
│
├── AGENTS.md
│
├── .agents/
│   └── skills/
│       └── coupon-development/
│           └── SKILL.md
│
├── .codex/
│   ├── config.toml
│   │
│   ├── agents/
│   │   ├── implementer.toml
│   │   └── reviewer.toml
│   │
│   ├── rules/
│   │   └── default.rules
│   │
│   ├── hooks.json
│   │
│   ├── hooks/
│   │   └── protect_files.py
│   │
│   └── review-schema.json
│
├── scripts/
│   ├── check-protected-files.sh
│   └── check-review.py
│
├── .github/
│   └── workflows/
│       └── codex-harness.yml
│
├── src/
├── build.gradle
└── settings.gradle
```

하네스 설정과 실제 애플리케이션 코드를 분리한 구조입니다.

`AGENTS.md`에는 프로젝트 전체의 규칙을 정의합니다.

`.agents/skills/`에는 작업 유형별 절차를 작성합니다.

`.codex/agents/`에는 구현 에이전트와 리뷰어의 역할을 정의합니다.

`.codex/rules/`와 `.codex/hooks/`에는 실행 통제 정책을 구성합니다.

마지막으로 `scripts/`와 GitHub Actions를 사용하여 자동 검증을 구성합니다.

이 구조를 통해 개발 프로세스의 각 단계를 독립적으로 관리할 수 있습니다.

---

### 1단계 - AGENTS.md 작성

먼저 프로젝트 최상위 경로에 `AGENTS.md`를 작성합니다.

```markdown
# Coupon Service Guidelines

## Project Overview

This project is a Spring Boot backend service.

Technology stack:
- Java 21
- Spring Boot 4.2
- Spring Data JPA
- PostgreSQL
- Gradle

## Architecture

Follow the existing package structure.

- Controller: HTTP request and response handling
- Service: Business logic and transaction boundaries
- Repository: Database access
- Domain: Business entities and domain behavior

Do not introduce a new architectural pattern
without a clear requirement.

## Development Rules

1. Analyze the existing implementation before editing.
2. Preserve existing API contracts.
3. Make the smallest change that satisfies the requirement.
4. Avoid unrelated refactoring.
5. Do not modify production configuration.
6. Do not modify existing database migration files.
7. Do not commit, push, or deploy automatically.

## Transaction Rules

1. Define transaction boundaries explicitly.
2. Verify concurrent access behavior.
3. Preserve database consistency.
4. Check the behavior of bulk updates.
5. Review rollback and exception handling.

## Testing Rules

1. Add tests for changed business behavior.
2. Cover normal and failure scenarios.
3. Use PostgreSQL-backed tests for database concurrency.
4. Do not claim tests passed unless they were executed.
5. Report tests that could not be executed.

## Review Workflow

For business logic changes:

1. Analyze the current implementation.
2. Define acceptance criteria.
3. Implement the change.
4. Execute relevant tests.
5. Delegate review to the reviewer agent.
6. Fix confirmed defects.
7. Re-run tests after fixes.
8. Summarize remaining risks.

## Completion Report

Always report:

- Changed files
- Implementation summary
- Executed tests
- Test results
- Review findings
- Remaining risks
```

이 설정에서 중요한 부분은 개발 규칙과 완료 기준을 구분했다는 것입니다.

예를 들어 다음 지침은 개발 과정에 적용됩니다.

```text
Make the smallest change that satisfies the requirement.
```

AI가 문제를 해결하는 과정에서 불필요한 리팩터링을 수행하지 않도록 유도합니다.

반면 다음 지침은 작업 완료 기준입니다.

```text
Do not claim tests passed unless they were executed.
```

테스트 코드를 작성한 사실과 테스트가 실제 성공했다는 사실을 구분하도록 합니다.

또한 다음 지침을 통해 구현 이후 검토 절차를 정의합니다.

```text
Delegate review to the reviewer agent.
```

다만 AGENTS.md는 실행 정책을 기술적으로 강제하는 보안 장치가 아닙니다.

중요한 변경 제한은 이후 Rules, Hooks, CI에서 추가로 적용하겠습니다.

---

### 2단계 - Codex 실행 환경 설정

프로젝트의 `.codex/config.toml`을 작성합니다.

```toml
[agents]
enabled = true
max_concurrent_threads_per_session = 3

[features]
hooks = true

[sandbox_workspace_write]
network_access = false
```

각 설정을 살펴보겠습니다.

#### Subagent 활성화

```toml
[agents]
enabled = true
max_concurrent_threads_per_session = 3
```

Subagent 기능을 활성화하고 동시에 실행할 수 있는 Subagent 스레드 수를 제한합니다.

이를 통해 구현 에이전트와 리뷰어 등 여러 역할을 활용할 수 있습니다.

#### Hooks 활성화

```toml
[features]
hooks = true
```

Hooks 기능을 활성화합니다.

현재 Codex에서는 Hooks가 기본적으로 활성화되지만 명시적으로 설정할 수도 있습니다.

#### 네트워크 접근 제한

```toml
[sandbox_workspace_write]
network_access = false
```

기존 `workspace-write` Sandbox를 사용하는 경우 Sandbox 내부 명령어의 네트워크 접근을 제한합니다.

다만 네트워크 제한이 모든 외부 도구와 MCP 서버에 동일하게 적용되는 것은 아닙니다.

외부 시스템에 대한 접근 권한은 별도로 관리해야 합니다.

이번 구성에서는 프로젝트 설정 파일에 `sandbox_mode`를 고정하지 않았습니다.

로컬 개발에서는 CLI 실행 옵션으로 Sandbox를 선택하고, CI에서는 별도의 읽기 전용 권한 프로필을 사용하기 위해서입니다.

Codex 공식 문서에서는 Sandbox 설정과 권한 프로필을 구분하고 있으며, 두 방식을 혼합할 때 발생하는 설정 충돌에 주의하도록 설명하고 있습니다.

---

### 3단계 - 구현 에이전트와 리뷰어 구성

#### 구현 에이전트

`.codex/agents/implementer.toml`

```toml
name = "implementer"

description = """
Implements Java and Spring Boot business features.
"""

sandbox_mode = "workspace-write"

model_reasoning_effort = "medium"

developer_instructions = """
You are a senior Java backend engineer.

Responsibilities:
- Analyze existing code.
- Implement requested behavior.
- Preserve API compatibility.
- Write appropriate tests.
- Run available verification commands.

Rules:
- Make minimal changes.
- Avoid unrelated refactoring.
- Follow AGENTS.md.
- Do not modify production configuration.
- Do not commit or push automatically.

Completion:
- Report changed files.
- Report executed tests.
- Explain implementation decisions.
- Report known limitations.
"""
```

구현 에이전트는 실제 소스 코드를 수정하는 역할입니다.

따라서 프로젝트 내부 변경이 가능한 실행 환경을 기본값으로 설정합니다.

#### 독립 리뷰어

`.codex/agents/reviewer.toml`

```toml
name = "reviewer"

description = """
Independent reviewer for Java and Spring Boot changes.
Focuses on correctness, concurrency, transactions,
security, and missing tests.
"""

sandbox_mode = "read-only"

model_reasoning_effort = "high"

developer_instructions = """
You are an independent senior backend reviewer.

Do not modify source code.

Review:
1. Functional correctness
2. Transaction boundaries
3. Concurrency and race conditions
4. Database consistency
5. API compatibility
6. Security vulnerabilities
7. Exception handling
8. Missing tests

For each finding, report:
- Severity
- File and line
- Evidence
- Reproduction condition
- Recommended fix

Do not report speculative issues as confirmed defects.

Do not claim tests passed unless you observed execution.

Report remaining risks even when no defects are found.
"""
```

리뷰어는 기본적으로 읽기 전용 환경을 사용합니다.

구현 에이전트가 작성한 코드를 직접 수정하지 않고 문제점과 개선 방향을 보고하도록 구성합니다.

다만 부모 세션에서 적용한 권한 설정이 Subagent에 영향을 줄 수 있으므로, 중요한 검토에서는 실제 실행 권한도 확인해야 합니다.

---

### 4단계 - 개발 Skill 구성

Skills는 반복되는 개발 절차를 재사용하기 위한 기능입니다.

이번에는 쿠폰 서비스 변경 작업에 특화된 Skill을 정의하겠습니다.

`.agents/skills/coupon-development/SKILL.md`

```markdown
---
name: coupon-development
description: Implement and review coupon-related business changes in a Spring Boot service, including concurrency, transactions, data consistency, and regression testing.
---

# Coupon Development Workflow

## Step 1. Analyze

Inspect:
- CouponController
- CouponService
- CouponRepository
- Coupon entity
- Existing tests

Identify current business invariants.

Do not modify code during analysis.

## Step 2. Define Acceptance Criteria

Document:
- Expected behavior
- Failure behavior
- Concurrency requirements
- API compatibility
- Required tests

## Step 3. Implement

Use the implementer agent.

Requirements:
- Make minimal changes.
- Follow the current architecture.
- Preserve existing API contracts.
- Avoid unrelated refactoring.

## Step 4. Verify

Run relevant tests.

For concurrency changes:
- Test simultaneous requests.
- Verify only one successful state transition.
- Verify final database state.
- Verify failure behavior.

## Step 5. Review

Use the reviewer agent.

Review:
- Correctness
- Concurrency
- Transactions
- Database consistency
- Security
- Missing tests

## Step 6. Fix

Address confirmed defects.

Re-run relevant tests after modifying code.

## Step 7. Report

Include:
- Changed files
- Test results
- Review findings
- Remaining risks

Never fabricate successful execution results.
```

이 Skill은 쿠폰 도메인의 개발 절차를 정의합니다.

AGENTS.md에는 공통 개발 원칙을 작성하고, Skill에는 특정 작업의 실행 순서를 정의하는 방식입니다.

이러한 역할 분리를 통해 모든 작업에서 불필요하게 많은 지침을 읽는 문제를 줄일 수 있습니다.

Codex는 Skill의 이름과 설명을 바탕으로 필요한 경우 해당 Skill을 선택하며, 명시적으로 `$coupon-development`를 호출할 수도 있습니다.

---

### 5단계 - 실제 비즈니스 로직 분석

이제 쿠폰 사용 API를 살펴보겠습니다.

#### 기존 구현

```java
@Service
@RequiredArgsConstructor
public class CouponService {

    private final CouponRepository couponRepository;

    @Transactional
    public void useCoupon(Long couponId) {

        Coupon coupon = couponRepository.findById(couponId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Coupon not found"
                        )
                );

        if (coupon.getStatus() != CouponStatus.AVAILABLE) {
            throw new IllegalStateException(
                    "Coupon already used"
            );
        }

        coupon.use();
    }
}
```

기존 구현은 다음 순서로 동작합니다.

1. 쿠폰을 조회합니다.
2. 쿠폰 상태가 `AVAILABLE`인지 확인합니다.
3. 사용 가능한 쿠폰이라면 상태를 변경합니다.
4. 트랜잭션 종료 시 변경 사항을 저장합니다.

일반적인 단일 요청에서는 정상 동작할 수 있습니다.

하지만 여러 요청이 동시에 발생하면 문제가 발생할 수 있습니다.

```mermaid
sequenceDiagram
    participant A as Request A
    participant B as Request B
    participant DB as Database

    A->>DB: 쿠폰 조회
    B->>DB: 쿠폰 조회

    DB-->>A: AVAILABLE
    DB-->>B: AVAILABLE

    A->>A: 사용 가능 판단
    B->>B: 사용 가능 판단

    A->>DB: USED 상태 변경
    B->>DB: USED 상태 변경

    DB-->>A: 처리 완료
    DB-->>B: 처리 완료
```

두 요청이 모두 사용 가능한 상태를 조회한 뒤 쿠폰 사용 처리를 진행할 가능성이 있습니다.

이때 단순히 `@Transactional`을 사용했다는 사실만으로 동시성 문제가 해결되지는 않습니다.

트랜잭션 격리 수준과 데이터베이스의 잠금 동작을 함께 고려해야 합니다.

이번에는 조건부 UPDATE를 활용하여 문제를 해결하겠습니다.

---

### 6단계 - 조건부 UPDATE로 동시성 문제 해결

#### 핵심 아이디어

기존 방식에서는 쿠폰의 상태를 조회한 뒤 별도의 단계에서 변경합니다.

```text
SELECT
   |
   v
상태 검증
   |
   v
UPDATE
```

두 작업 사이에 다른 트랜잭션이 개입할 수 있습니다.

이를 개선하기 위해 쿠폰 상태 검증과 변경을 하나의 UPDATE 문으로 처리합니다.

```sql
UPDATE coupons
SET status = 'USED'
WHERE id = ?
  AND status = 'AVAILABLE';
```

이 SQL은 쿠폰이 사용 가능한 상태일 때만 변경을 수행합니다.

변경된 행의 수를 확인하면 실제 사용 처리 성공 여부를 판단할 수 있습니다.

#### Coupon 엔티티

```java
package com.example.coupon.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "coupons")
public class Coupon {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CouponStatus status = CouponStatus.AVAILABLE;

    protected Coupon() {
    }

    public static Coupon available() {
        return new Coupon();
    }

    public Long getId() {
        return id;
    }

    public CouponStatus getStatus() {
        return status;
    }
}
```

`CouponStatus.java`

```java
package com.example.coupon.domain;

public enum CouponStatus {
    AVAILABLE,
    USED
}
```

쿠폰은 발급 시 `AVAILABLE` 상태를 가집니다.

사용 이후에는 `USED` 상태로 변경됩니다.

이번 예제에서는 상태 변경에 필요한 최소 필드만 사용합니다.

실제 서비스라면 쿠폰 소유자, 사용 기한, 사용 이력, 주문 정보 등이 추가될 수 있습니다.

#### CouponRepository

```java
package com.example.coupon.repository;

import com.example.coupon.domain.Coupon;
import com.example.coupon.domain.CouponStatus;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CouponRepository
        extends JpaRepository<Coupon, Long> {

    @Modifying(
        flushAutomatically = true,
        clearAutomatically = true
    )
    @Query("""
        UPDATE Coupon c
           SET c.status = :used
         WHERE c.id = :couponId
           AND c.status = :available
    """)
    int useIfAvailable(
            @Param("couponId") Long couponId,
            @Param("available") CouponStatus available,
            @Param("used") CouponStatus used
    );
}
```

중요한 부분은 다음과 같습니다.

```java
int useIfAvailable(...)
```

UPDATE 결과로 변경된 행의 수를 반환합니다.

쿠폰 상태가 `AVAILABLE`이라면 한 행이 변경됩니다.

이미 `USED` 상태이거나 쿠폰이 존재하지 않는다면 변경된 행이 없습니다.

또한 `@Modifying`의 다음 옵션을 사용했습니다.

```java
flushAutomatically = true,
clearAutomatically = true
```

JPQL 벌크 UPDATE는 JPA 영속성 컨텍스트를 직접 거치지 않습니다.

따라서 동일한 영속성 컨텍스트에 기존 Coupon 엔티티가 존재한다면 데이터베이스와 메모리 상태가 불일치할 수 있습니다.

위 옵션은 UPDATE 전 Flush와 이후 Clear를 수행하도록 설정합니다.

다만 Clear는 쿠폰 엔티티뿐 아니라 영속성 컨텍스트 전체에 영향을 줄 수 있습니다.

따라서 실제 프로젝트에서는 해당 Repository 호출 전후의 엔티티 관리 방식까지 검토해야 합니다.

#### CouponService

```java
package com.example.coupon.service;

import com.example.coupon.domain.CouponStatus;
import com.example.coupon.repository.CouponRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CouponService {

    private final CouponRepository couponRepository;

    @Transactional
    public void useCoupon(Long couponId) {

        int updatedCount = couponRepository.useIfAvailable(
                couponId,
                CouponStatus.AVAILABLE,
                CouponStatus.USED
        );

        if (updatedCount != 1) {
            throw new CouponUnavailableException(
                    "Coupon is unavailable"
            );
        }
    }
}
```

예외 클래스도 작성합니다.

```java
package com.example.coupon.service;

public class CouponUnavailableException
        extends RuntimeException {

    public CouponUnavailableException(String message) {
        super(message);
    }
}
```

이제 쿠폰 사용 로직은 상태 조회와 변경을 별도의 단계로 처리하지 않습니다.

대신 데이터베이스에서 조건부 UPDATE를 수행하고 변경 건수를 확인합니다.

PostgreSQL에서는 동일한 행을 변경하는 동시 UPDATE가 행 잠금에 의해 조정됩니다.

따라서 일반적인 `READ COMMITTED` 환경에서 두 요청이 동일한 쿠폰을 사용하려고 하면 한 요청만 `AVAILABLE` 조건을 만족하는 변경에 성공하도록 구성할 수 있습니다.

다만 실제 서비스에서는 쿠폰 사용 이력, 포인트 지급, 주문 처리 등 다른 작업이 하나의 트랜잭션에 포함될 수 있습니다.

그 경우 쿠폰 상태 변경 하나만으로 전체 비즈니스 정합성이 보장되지는 않습니다.

이러한 추가적인 검증은 이후 독립 리뷰어가 담당하도록 하겠습니다.

---

### 7단계 - 동시성 통합 테스트 작성

하네스를 적용할 때 가장 중요한 과정 중 하나는 구현 결과를 실제로 검증하는 것입니다.

단순히 테스트 코드를 작성하는 것으로는 충분하지 않습니다.

이번에는 PostgreSQL과 Testcontainers를 활용하여 동시 요청을 검증하겠습니다.

#### Gradle 의존성

예제에 필요한 주요 의존성은 다음과 같습니다.

`build.gradle`

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.0'
    id 'io.spring.dependency-management' version '1.1.7'
}

group = 'com.example'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter'
    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'

    compileOnly 'org.projectlombok:lombok'
    annotationProcessor 'org.projectlombok:lombok'

    runtimeOnly 'org.postgresql:postgresql'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
    testImplementation 'org.springframework.boot:spring-boot-testcontainers'

    testImplementation 'org.testcontainers:testcontainers-postgresql'
    testImplementation 'org.testcontainers:testcontainers-junit-jupiter'

    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

기존 프로젝트에 적용하는 경우 위 파일로 무조건 교체해서는 안 됩니다.

기존에 사용하고 있는 Spring Boot 버전과 의존성 관리 방식을 유지하면서 필요한 테스트 의존성만 추가해야 합니다.

또한 Spring Boot 4.2.0은 Gradle 8.14 이상 또는 Gradle 9.x를 지원하므로 기존 Gradle Wrapper 버전도 확인해야 합니다.

#### Testcontainers 설정

테스트에서 사용할 PostgreSQL 컨테이너를 정의합니다.

`PostgresTestConfig.java`

```java
package com.example.coupon;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

@TestConfiguration(proxyBeanMethods = false)
public class PostgresTestConfig {

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer("postgres:17-alpine");
    }
}
```

`@ServiceConnection`을 사용하면 Spring Boot가 Testcontainers의 연결 정보를 이용하여 데이터베이스 연결을 구성할 수 있습니다.

테스트를 위해 별도의 PostgreSQL 서버를 수동으로 설정하지 않아도 됩니다.

Spring Boot 4.2와 Testcontainers 2.x의 API 구성을 기준으로 작성했습니다.

#### 동시성 테스트

`CouponConcurrencyTest.java`

```java
package com.example.coupon;

import com.example.coupon.domain.Coupon;
import com.example.coupon.domain.CouponStatus;
import com.example.coupon.repository.CouponRepository;
import com.example.coupon.service.CouponService;
import com.example.coupon.service.CouponUnavailableException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@Import(PostgresTestConfig.class)
class CouponConcurrencyTest {

    @Autowired
    private CouponService couponService;

    @Autowired
    private CouponRepository couponRepository;

    @BeforeEach
    void setUp() {
        couponRepository.deleteAll();
    }

    @Test
    void concurrentCouponUseAllowsOnlyOneSuccess() throws Exception {

        Coupon coupon = couponRepository.saveAndFlush(
                Coupon.available()
        );

        Long couponId = coupon.getId();

        int requestCount = 10;

        ExecutorService executor =
                Executors.newFixedThreadPool(requestCount);

        CountDownLatch startLatch =
                new CountDownLatch(1);

        try {
            List<Future<Boolean>> futures =
                    IntStream.range(0, requestCount)
                            .mapToObj(i -> executor.submit(() -> {

                                startLatch.await();

                                try {
                                    couponService.useCoupon(couponId);
                                    return true;
                                } catch (CouponUnavailableException e) {
                                    return false;
                                }

                            }))
                            .toList();

            startLatch.countDown();

            int successCount = 0;

            for (Future<Boolean> future : futures) {
                if (future.get(20, TimeUnit.SECONDS)) {
                    successCount++;
                }
            }

            assertThat(successCount).isEqualTo(1);

            Coupon updatedCoupon =
                    couponRepository.findById(couponId)
                            .orElseThrow();

            assertThat(updatedCoupon.getStatus())
                    .isEqualTo(CouponStatus.USED);

        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void alreadyUsedCouponCannotBeUsedAgain() {

        Coupon coupon = couponRepository.saveAndFlush(
                Coupon.available()
        );

        Long couponId = coupon.getId();

        couponService.useCoupon(couponId);

        assertThatThrownBy(
                () -> couponService.useCoupon(couponId)
        ).isInstanceOf(CouponUnavailableException.class);
    }
}
```

이 테스트는 두 가지 상황을 검증합니다.

**첫 번째는 동일한 쿠폰에 대한 동시 요청입니다.**

10개의 스레드에서 동일한 쿠폰 사용을 시도합니다.

```java
int requestCount = 10;
```

`CountDownLatch`를 사용하여 요청이 최대한 비슷한 시점에 실행되도록 합니다.

```java
CountDownLatch startLatch =
        new CountDownLatch(1);
```

모든 작업을 제출한 뒤 다음 코드를 실행합니다.

```java
startLatch.countDown();
```

대기 중인 작업들이 실행을 시작합니다.

그 후 성공한 요청의 개수를 확인합니다.

```java
assertThat(successCount).isEqualTo(1);
```

동일한 쿠폰에 대해 하나의 요청만 성공해야 한다는 비즈니스 조건을 검증합니다.

마지막으로 DB의 쿠폰 상태가 `USED`인지 확인합니다.

**두 번째는 이미 사용된 쿠폰의 중복 사용입니다.**

처음 사용 요청이 성공한 뒤 다시 사용을 시도하면 예외가 발생해야 합니다.

```java
assertThatThrownBy(
        () -> couponService.useCoupon(couponId)
).isInstanceOf(CouponUnavailableException.class);
```

다만 `CountDownLatch`가 모든 스레드의 데이터베이스 접근을 완전히 같은 순간에 발생시키는 것은 아닙니다.

따라서 이 테스트는 동시성 문제를 검증하는 중요한 수단이지만, 모든 실행 순서를 증명하는 방식은 아닙니다.

실무에서는 반복 실행, 다양한 동시 요청 수, 트랜잭션 격리 수준, 실제 DB 설정을 함께 검증하는 것이 좋습니다.

또한 테스트 메서드 자체에 `@Transactional`을 적용하지 않았습니다.

각 스레드에서 호출되는 서비스 메서드가 별도의 트랜잭션으로 실행되도록 하기 위해서입니다.

#### 테스트 실행

```bash
./gradlew test --tests "*CouponConcurrencyTest"
```

이 명령어는 해당 테스트 클래스에 포함된 테스트를 실행합니다.

테스트가 성공하면 일반적으로 다음과 같은 결과를 확인할 수 있습니다.

```text
BUILD SUCCESSFUL
```

위 결과는 예상 출력 형태입니다. 실제 테스트 성공 여부는 직접 실행한 결과를 기준으로 판단해야 합니다.

---

### 8단계 - Codex에 실제 개발 작업 요청

이제 하네스 설정을 활용하여 개발 작업을 실행하겠습니다.

먼저 프로젝트 디렉터리로 이동합니다.

```bash
cd coupon-service
```

Codex를 실행합니다.

```bash
codex --sandbox workspace-write --ask-for-approval on-request
```

이 명령어는 프로젝트 내부 수정 작업을 허용하면서 필요한 경우 추가 승인을 요청하도록 Codex를 실행합니다.

이후 다음과 같이 요청할 수 있습니다.

```text
$coupon-development

현재 CouponService의 동시성 문제를 해결해 주세요.

요구사항:

1. 기존 코드와 트랜잭션 구조를 먼저 분석합니다.
2. 구현 전에 수정 대상과 테스트 계획을 정리합니다.
3. implementer 에이전트를 사용하여 코드를 수정합니다.
4. 동일 쿠폰에 대한 동시 사용을 방지해야 합니다.
5. 기존 API 규격을 유지해야 합니다.
6. PostgreSQL 기반 동시성 테스트를 작성합니다.
7. 테스트를 실제로 실행합니다.
8. 구현 이후 reviewer 에이전트로 독립 검토를 수행합니다.
9. 발견된 문제를 수정하고 테스트를 다시 실행합니다.
10. 최종 변경 파일, 테스트 결과, 남은 위험을 보고합니다.

운영 설정 파일과 기존 마이그레이션 파일은 수정하지 마세요.

Git Commit, Push, 배포는 수행하지 마세요.
```

이 요청은 단순히 기능 구현만 요구하지 않습니다.

구현 전 분석과 구현 후 검증까지 포함한 전체 개발 절차를 정의합니다.

#### 예상 실행 흐름

```mermaid
sequenceDiagram
    participant U as Developer
    participant M as Main Agent
    participant I as Implementer
    participant R as Reviewer
    participant T as Test Runner

    U->>M: 쿠폰 동시성 문제 해결 요청

    M->>M: AGENTS.md 확인
    M->>M: Skill 로드
    M->>M: 기존 코드 분석

    M->>I: 구현 작업 위임
    I->>I: Repository 및 Service 수정
    I->>T: 테스트 실행
    T-->>I: 테스트 결과
    I-->>M: 구현 결과 보고

    M->>R: 독립 코드 리뷰 요청
    R->>R: 트랜잭션 및 동시성 검토
    R-->>M: 검토 결과 보고

    alt 결함 발견
        M->>I: 수정 요청
        I->>T: 테스트 재실행
        T-->>M: 재검증 결과
    end

    M-->>U: 최종 결과 보고
```

여기서 주의해야 할 점이 있습니다.

AGENTS.md와 Skill에 개발 절차를 정의했다고 해서 모든 단계가 반드시 실행된다고 보장되지는 않습니다.

에이전트가 해당 지침을 제대로 수행했는지 확인해야 합니다.

특히 테스트 실행 결과와 리뷰어의 검토 결과는 별도로 확인하는 것이 중요합니다.

---

### 9단계 - Rules 및 Hooks 적용

하네스를 실제 프로젝트에 도입할 때는 AI가 수행할 수 있는 작업 범위를 제한하는 것이 중요합니다.

이번에는 Git Push와 인프라 변경 명령어를 통제하고, 운영 설정 파일 변경을 검사하겠습니다.

#### Rules 설정

`.codex/rules/default.rules`

```python
prefix_rule(
    pattern = ["git", "push"],
    decision = "prompt",
    justification = "Remote repository updates require approval.",
    match = [
        "git push origin main",
        "git push origin develop",
    ],
)

prefix_rule(
    pattern = ["kubectl", ["apply", "delete"]],
    decision = "forbidden",
    justification = "Use the approved deployment pipeline.",
)

prefix_rule(
    pattern = ["terraform", "apply"],
    decision = "forbidden",
    justification = "Infrastructure changes require a separate process.",
)
```

이 설정은 특정 명령어가 Sandbox 밖에서 실행되려고 할 때 정책을 적용합니다.

`git push`는 승인을 요구하고, Kubernetes 및 Terraform의 특정 변경 명령어는 실행을 금지합니다.

Rules는 모든 실행 경로를 통제하는 범용 보안 장치가 아닙니다.

따라서 실제 인프라 접근 권한은 Kubernetes RBAC, 클라우드 IAM, CI 배포 권한과 함께 관리해야 합니다.

#### Hooks 설정

`.codex/hooks.json`

```json
{
  "description": "Protect production configuration changes",
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "^apply_patch$",
        "hooks": [
          {
            "type": "command",
            "command": "python3 \"$(git rev-parse --show-toplevel)/.codex/hooks/protect_files.py\"",
            "timeout": 10,
            "statusMessage": "Checking protected files"
          }
        ]
      }
    ]
  }
}
```

이 Hook은 `apply_patch` 도구가 실행되기 전에 검증 프로그램을 호출합니다.

실제 검증 프로그램을 작성하겠습니다.

`.codex/hooks/protect_files.py`

```python
#!/usr/bin/env python3

import json
import sys


PROTECTED_FILES = [
    "application-prod.yml",
    "application-prod.yaml"
]


def main():
    payload = json.load(sys.stdin)

    tool_name = payload.get("tool_name", "")

    if tool_name != "apply_patch":
        print("{}")
        return

    tool_input = payload.get("tool_input", {})

    command = tool_input.get("command", "")

    protected = any(
        filename in command
        for filename in PROTECTED_FILES
    )

    if protected:
        response = {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason":
                    "Production configuration modification is blocked."
            }
        }

        print(json.dumps(response))
        return

    print("{}")


if __name__ == "__main__":
    main()
```

이 프로그램은 패치 요청에 운영 설정 파일 이름이 포함되어 있는지 검사합니다.

보호 대상 파일이 포함되어 있다면 도구 실행을 거부하도록 응답합니다.

하지만 이 방식만으로 파일 보호가 완성되는 것은 아닙니다.

예를 들어 다른 명령어를 통해 파일을 수정하거나, 경로 표현 방식이 변경되면 검사가 누락될 수 있습니다.

따라서 Hook은 개발 중 발생할 수 있는 실수를 방지하기 위한 보조 장치로 활용하고, 최종 변경 사항은 CI에서 다시 검사해야 합니다.

또한 프로젝트 Hook은 신뢰된 프로젝트에서 로드되며, Codex CLI의 `/hooks`를 통해 등록 및 신뢰 상태를 확인할 수 있습니다.

---

### 10단계 - CI에서 보호 파일 변경 검사

앞서 작성한 Hook은 특정 도구 호출에 대해서만 검사를 수행합니다.

따라서 실제 Git 변경 사항을 별도로 검사하는 스크립트를 작성하겠습니다.

`scripts/check-protected-files.sh`

```bash
#!/usr/bin/env bash

set -euo pipefail

BASE_REF="${1:?Base reference is required}"

echo "[INFO] Checking protected files"

if ! git rev-parse --verify "$BASE_REF" >/dev/null 2>&1; then
    echo "[ERROR] Invalid base reference: $BASE_REF"
    exit 2
fi

CHANGED_FILES="$(git diff --name-only "$BASE_REF"...HEAD)"

if printf '%s\n' "$CHANGED_FILES" |
    grep -E '(^|/)application-prod\.ya?ml$|(^|/)db/migration/'; then

    echo "[FAIL] Protected files were changed"
    exit 1
fi

echo "[PASS] No protected files changed"
```

이 스크립트는 지정한 기준 커밋과 현재 HEAD 사이의 변경 파일을 검사합니다.

다음 파일이 변경되었다면 검증을 실패하도록 구성했습니다.

- `application-prod.yml`
- `application-prod.yaml`
- `db/migration/` 하위 파일

이번 작업에서는 DB 마이그레이션 변경을 허용하지 않는다는 요구사항을 적용한 것입니다.

향후 실제 스키마 변경이 필요한 작업에서는 별도의 승인 절차를 거쳐 정책을 변경할 수 있습니다.

스크립트에 실행 권한을 부여합니다.

```bash
chmod +x scripts/check-protected-files.sh
```

기준 브랜치를 대상으로 실행합니다.

```bash
./scripts/check-protected-files.sh origin/main
```

변경된 보호 파일이 없다면 다음과 같은 형태로 출력됩니다.

```text
[INFO] Checking protected files
[PASS] No protected files changed
```

보호 파일이 변경되었다면 검증이 실패합니다.

이 스크립트는 커밋된 변경 사항을 대상으로 사용하도록 작성했습니다.

커밋되지 않은 로컬 변경 사항까지 검사하려면 Working Tree와 Staging Area를 별도로 확인해야 합니다.

---

### 11단계 - 독립 코드 리뷰 자동화

개발 에이전트가 구현한 코드를 별도의 Codex 실행에서 검토하도록 구성하겠습니다.

이 방식은 구현 과정에서 사용한 대화 컨텍스트와 리뷰 컨텍스트를 분리하는 데 유용합니다.

#### JSON Schema 정의

`.codex/review-schema.json`

```json
{
  "type": "object",
  "properties": {
    "status": {
      "type": "string",
      "enum": [
        "complete",
        "incomplete"
      ]
    },
    "summary": {
      "type": "string"
    },
    "findings": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "severity": {
            "type": "string",
            "enum": [
              "critical",
              "high",
              "medium",
              "low"
            ]
          },
          "file": {
            "type": "string"
          },
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "severity",
          "file",
          "reason"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "status",
    "summary",
    "findings"
  ],
  "additionalProperties": false
}
```

이 구조는 코드 리뷰 결과를 기계적으로 처리하기 위한 형식입니다.

리뷰 상태, 요약, 발견된 문제의 심각도를 JSON으로 반환하도록 정의합니다.

#### 독립 리뷰 실행

```bash
codex exec \
  --sandbox read-only \
  --output-schema .codex/review-schema.json \
  --output-last-message review-result.json \
  "Review the changes in this repository against main.
   Focus on correctness, concurrency, transactions,
   database consistency, security, and missing tests.
   Do not modify files.
   Return findings according to the provided schema."
```

이 명령어는 Codex를 비대화형 모드로 실행하고, 리뷰 결과를 JSON 파일로 저장합니다.

사용된 옵션의 역할은 다음과 같습니다.

| 옵션 | 역할 |
|---|---|
| `exec` | 비대화형 실행 |
| `--sandbox read-only` | 읽기 전용 작업 |
| `--output-schema` | 결과 형식 지정 |
| `--output-last-message` | 최종 응답 저장 |

`codex exec`는 자동화 스크립트와 CI 환경에서 사용하도록 제공되는 기능이며 JSON Schema 기반 구조화 출력도 지원합니다.

#### 검토 결과 예시

다음과 같은 결과가 생성될 수 있습니다.

```json
{
  "status": "complete",
  "summary": "Coupon concurrency changes reviewed.",
  "findings": [
    {
      "severity": "medium",
      "file": "CouponRepository.java",
      "reason": "Review persistence context clearing behavior after bulk updates."
    }
  ]
}
```

이 결과는 예시이며 실제 실행 결과가 아닙니다.

독립 리뷰어는 구현의 정확성뿐 아니라 기존 기능에 미치는 영향도 검토해야 합니다.

특히 조건부 UPDATE 적용 이후 JPA 영속성 컨텍스트 관리 방식과 기존 API의 오류 응답이 달라지지 않았는지 확인하는 것이 중요합니다.

---

### 12단계 - GitHub Actions 통합

마지막으로 하네스를 GitHub Actions에 연결하겠습니다.

이 과정에서는 두 가지 검증을 분리합니다.

첫 번째는 실제 빌드 및 테스트 실행입니다.

두 번째는 AI를 활용한 독립 코드 리뷰입니다.

두 검증은 서로 다른 역할을 담당합니다.

#### GitHub Actions 워크플로

`.github/workflows/codex-harness.yml`

```yaml
name: Codex Harness Validation

on:
  pull_request:
    branches:
      - main

permissions:
  contents: read

jobs:
  verify:
    name: Build and Test

    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v5
        with:
          fetch-depth: 0

      - name: Set up Java
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'
          cache: gradle

      - name: Grant Gradle permission
        run: chmod +x ./gradlew

      - name: Check protected files
        run: |
          ./scripts/check-protected-files.sh \
            "${{ github.event.pull_request.base.sha }}"

      - name: Run tests
        run: ./gradlew clean test --no-daemon

  review:
    name: Independent Code Review

    needs: verify

    if: >-
      github.event.pull_request.head.repo.full_name
      == github.repository

    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v5
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0

      - name: Run independent review
        id: codex_review
        uses: openai/codex-action@v1
        with:
          openai-api-key: ${{ secrets.OPENAI_API_KEY }}

          permission-profile: ":read-only"

          output-schema-file: .codex/review-schema.json

          output-file: review-result.json

          prompt: |
            You are an independent Java backend reviewer.

            Review the current HEAD against:
            ${{ github.event.pull_request.base.sha }}

            Focus on:
            - Functional correctness
            - Concurrency
            - Transaction boundaries
            - Database consistency
            - Security
            - API compatibility
            - Missing tests

            Do not modify files.

            Return the review result according to
            the provided JSON schema.

      - name: Check review findings
        run: |
          python3 scripts/check-review.py review-result.json
```

이 워크플로는 Pull Request가 생성되거나 업데이트되면 실행됩니다.

`verify` 작업은 실제 테스트를 실행합니다.

테스트가 성공하면 `review` 작업이 실행됩니다.

리뷰 작업에서는 `openai/codex-action`을 사용하여 변경된 코드를 검토합니다.

이때 다음 설정을 사용했습니다.

```yaml
permission-profile: ":read-only"
```

리뷰어가 저장소의 코드를 직접 수정하지 않도록 읽기 전용 권한을 적용합니다.

이 설정은 Codex GitHub Action에서 지원하는 권한 프로필을 사용합니다.

#### 리뷰 결과 검사 프로그램

`scripts/check-review.py`

```python
#!/usr/bin/env python3

import json
import sys
from pathlib import Path


BLOCKING_SEVERITIES = {
    "critical",
    "high"
}


def main():
    if len(sys.argv) != 2:
        print("[ERROR] Review file is required")
        return 2

    report_path = Path(sys.argv[1])

    if not report_path.is_file():
        print("[ERROR] Review result not found")
        return 2

    try:
        report = json.loads(
            report_path.read_text(encoding="utf-8")
        )
    except (OSError, json.JSONDecodeError) as exc:
        print(f"[ERROR] Invalid review result: {exc}")
        return 2

    if report.get("status") != "complete":
        print("[FAIL] Review is incomplete")
        return 1

    findings = report.get("findings")

    if not isinstance(findings, list):
        print("[ERROR] Invalid findings")
        return 2

    blocking_findings = [
        finding
        for finding in findings
        if finding.get("severity") in BLOCKING_SEVERITIES
    ]

    print(f"[INFO] Findings: {len(findings)}")

    if blocking_findings:
        for finding in blocking_findings:
            print(
                f"[{finding['severity'].upper()}] "
                f"{finding['file']}: {finding['reason']}"
            )

        print("[FAIL] Blocking findings detected")
        return 1

    print("[PASS] No blocking findings reported")
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

이 프로그램은 리뷰 결과에 `critical` 또는 `high` 수준의 문제가 존재하는지 확인합니다.

문제가 발견되면 종료 코드 `1`을 반환합니다.

GitHub Actions에서는 일반적으로 명령어가 0이 아닌 종료 코드를 반환하면 해당 Step을 실패로 처리합니다.

따라서 AI 코드 리뷰 결과를 CI의 품질 게이트에 활용할 수 있습니다.

다만 다음 사항을 반드시 구분해야 합니다.

**AI가 문제를 발견하지 못했다는 사실은 코드에 문제가 없다는 증명이 아닙니다.**

AI 리뷰는 추가적인 검증 수단입니다.

실제 빌드, 통합 테스트, 보안 검사, 개발자 검토를 대체하지 않습니다.

또한 API Key를 사용하는 CI 작업은 신뢰할 수 없는 외부 Pull Request에서 실행하지 않는 것이 중요합니다.

위 예제는 동일 저장소의 Pull Request를 대상으로 제한했지만, 실제 조직에서는 PR 작성자의 권한과 저장소의 신뢰 정책도 함께 검토해야 합니다.

특히 API Key가 사용되는 작업에서는 신뢰할 수 없는 저장소 코드를 실행하지 않도록 작업을 격리해야 합니다.

---

### 하네스 적용 이후 전체 실행 흐름

지금까지 구성한 내용을 하나의 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["개발자 요구사항"]

    A --> B["Codex Main Agent"]

    C["AGENTS.md"] --> B
    D["Skills"] --> B

    B --> E["요구사항 및 코드 분석"]
    E --> F["개발 계획 수립"]

    F --> G["Implementation Agent"]

    G --> H["코드 구현"]
    H --> I["테스트 작성 및 실행"]

    I --> J["Independent Reviewer"]

    J --> K{"결함 발견?"}

    K -->|Yes| L["코드 수정"]
    L --> I

    K -->|No| M["Git Pull Request"]

    M --> N["GitHub Actions"]

    N --> O["보호 파일 검사"]
    O --> P["Gradle Build / Test"]
    P --> Q["Independent AI Review"]

    Q --> R{"검증 성공?"}

    R -->|No| S["변경 사항 수정"]
    S --> G

    R -->|Yes| T["개발자 최종 승인"]

    T --> U["Merge"]
```

이 구조는 AI 에이전트가 코드를 작성하는 과정에서 여러 검증 단계를 거치도록 설계되었습니다.

각 단계의 책임은 다음과 같습니다.

| 단계 | 담당 | 검증 대상 |
|---|---|---|
| 요구사항 분석 | Main Agent | 변경 범위 및 요구사항 |
| 개발 계획 | Main Agent | 구현 순서와 영향 범위 |
| 코드 구현 | Implementer | 기능 구현 |
| 로컬 테스트 | Gradle / JUnit | 실제 기능 동작 |
| 독립 코드 리뷰 | Reviewer | 설계 및 구현 결함 |
| 보호 파일 검사 | CI Script | 금지된 파일 변경 |
| 통합 검증 | GitHub Actions | 테스트 및 빌드 |
| 독립 AI 리뷰 | Codex Action | 코드 회귀 위험 |
| 최종 승인 | 개발자 | 변경 사항 최종 검토 |

중요한 점은 각 단계의 결과가 다음 단계의 입력으로 사용된다는 것입니다.

예를 들어 구현 에이전트가 테스트에 실패했다면 독립 리뷰 전에 해당 문제를 해결하는 것이 적절합니다.

반대로 테스트가 통과했더라도 독립 리뷰어가 중요한 결함을 발견했다면 수정 작업으로 돌아가야 합니다.

이러한 구조를 통해 AI 개발 과정을 반복적으로 검증하고 개선할 수 있습니다.

---

### 실무에서의 활용

하네스를 실제 프로젝트에 적용한 이후에는 단순히 개발 자동화 수준을 높이는 것보다 **프로젝트의 특성에 따라 검증 체계를 어떻게 발전시킬 것인가**가 중요합니다.

다음은 Java/Spring Boot 백엔드 프로젝트에 적용할 수 있는 고도화 방향입니다.

#### 1. 작업 위험도에 따라 검증 수준 구분

모든 코드 변경에 동일한 검증 절차를 적용하면 오히려 개발 속도가 느려질 수 있습니다.

따라서 변경 유형에 따라 검증 수준을 구분할 수 있습니다.

| 변경 유형 | 검증 수준 |
|---|---|
| 문서 수정 | 기본 검증 |
| DTO 수정 | 컴파일 및 API 호환성 검토 |
| 조회 API 수정 | 테스트 및 SQL 검토 |
| 비즈니스 로직 수정 | 테스트 및 독립 코드 리뷰 |
| 결제 승인 로직 | 통합 테스트 및 정합성 리뷰 |
| 정산 로직 | 데이터 정합성 및 재처리 검증 |
| 운영 환경 변경 | 별도 승인 및 배포 절차 |

이러한 구조는 위험이 낮은 작업에는 자동화의 장점을 활용하고, 위험이 높은 작업에는 검증을 강화한다는 장점이 있습니다.

#### 2. 변경 영향도 기반 리뷰어 선택

변경된 파일의 경로와 실제 변경 내용을 기준으로 적절한 리뷰어를 선택할 수 있습니다.

예를 들어 `PaymentService`를 수정했다면 결제 정합성 전문 리뷰어를 실행합니다.

반면 `Repository`를 변경했다면 데이터베이스 접근 및 성능 전문 리뷰어를 실행할 수 있습니다.

다만 파일 이름만으로 변경 위험을 판단해서는 안 됩니다.

작은 DTO 변경이 외부 API 호환성에 영향을 줄 수도 있기 때문입니다.

#### 3. 동시성 테스트를 별도 검증 단계로 분리

일반적인 단위 테스트와 동시성 테스트는 검증 목적이 다릅니다.

동시성 테스트에서는 실제 데이터베이스의 잠금 동작과 트랜잭션 격리 수준이 중요합니다.

따라서 동시성 테스트를 별도 Test Task로 분리하고, 변경 위험도가 높은 작업에서 반드시 실행하도록 구성할 수 있습니다.

예를 들어 다음과 같이 테스트 대상을 지정할 수 있습니다.

```bash
./gradlew test --tests "*ConcurrencyTest"
```

이 명령어는 이름이 `ConcurrencyTest`로 끝나는 테스트 클래스를 대상으로 실행합니다.

실제 프로젝트에서는 테스트 패키지나 Gradle Source Set을 분리하여 더 명확하게 관리할 수도 있습니다.

#### 4. 실패한 테스트를 기반으로 자동 수정 루프 구성

테스트가 실패하면 해당 결과를 구현 에이전트에게 전달하고 수정하도록 구성할 수 있습니다.

```text
테스트 실행
    |
    v
실패 로그 분석
    |
    v
원인 파악
    |
    v
코드 수정
    |
    v
테스트 재실행
```

다만 무제한 반복은 피해야 합니다.

예를 들어 최대 수정 횟수를 제한하고 동일한 문제가 반복되면 개발자의 검토를 요청하도록 구성하는 것이 좋습니다.

또한 테스트를 통과시키기 위해 검증 자체를 제거하거나 요구사항을 변경하지 못하도록 해야 합니다.

#### 5. 변경 전후 API 호환성 자동 검증

기존 서비스에서는 API 하위 호환성이 매우 중요합니다.

예를 들어 다음과 같은 변경이 발생할 수 있습니다.

- 응답 필드 삭제
- 요청 파라미터 변경
- HTTP 상태 코드 변경
- 예외 응답 형식 변경

따라서 OpenAPI 스키마를 생성하고 변경 전후 차이를 비교하는 검증을 추가할 수 있습니다.

AI 리뷰어는 변경 의도를 검토하고, 스키마 비교 도구는 실제 API 계약이 달라졌는지 확인하도록 역할을 나누는 것이 효과적입니다.

#### 6. 데이터베이스 스키마 변경 자동 검증

Flyway나 Liquibase를 사용하는 프로젝트에서는 기존 마이그레이션 파일의 변경을 제한하는 것이 중요합니다.

또한 신규 마이그레이션 파일에 대해서도 별도의 검증이 필요합니다.

예를 들어 다음을 확인할 수 있습니다.

- 기존 마이그레이션 파일 수정 여부
- 신규 스키마 변경의 하위 호환성
- 인덱스 생성이 데이터베이스에 미치는 영향
- 대용량 테이블 변경 시 잠금 가능성
- 애플리케이션 배포 순서와 스키마 변경 순서

이러한 검증은 단순한 코드 리뷰보다 운영 안정성에 직접적인 영향을 줄 수 있습니다.

#### 7. 결제 멱등성 검증 자동화

결제 시스템에서는 동일한 요청이 여러 번 전달될 수 있습니다.

네트워크 타임아웃이나 Webhook 재전송 등 다양한 상황에서 중복 처리가 발생할 수 있기 때문입니다.

따라서 결제 관련 코드가 변경되면 다음 시나리오를 자동 검증하도록 구성할 수 있습니다.

```text
동일 요청 1회 실행
동일 요청 재실행
동시 중복 요청
결제 성공 후 응답 실패
Webhook 중복 수신
```

각 시나리오에서 최종 결제 상태와 거래 이력이 일관되게 유지되는지 확인합니다.

이러한 검증은 결제 승인 로직뿐 아니라 구독 결제와 환불 처리에도 적용할 수 있습니다.

#### 8. 배치 재시작 및 중복 처리 검증

Spring Batch 기반의 정산 시스템에서는 중간 실패 후 재실행 시나리오가 중요합니다.

예를 들어 정산 작업이 전체 데이터의 일부만 처리한 뒤 실패했다고 가정하겠습니다.

이때 재실행하면 이미 처리한 데이터를 다시 저장하거나 정산 금액을 중복 계산할 가능성이 있습니다.

따라서 배치 관련 변경 사항에 대해서는 다음 항목을 검증하도록 구성할 수 있습니다.

- 실패 지점 이후 재시작
- 동일 JobParameters 재실행
- 중복 데이터 처리
- Retry 및 Skip 동작
- 부분 실패 이후 데이터 정합성

이러한 검증을 통해 정상 실행뿐 아니라 장애 복구 과정의 안정성을 확인할 수 있습니다.

#### 9. 메시징 시스템의 중복 이벤트 검증

Kafka, RabbitMQ, Azure Service Bus 등을 사용하는 서비스에서는 메시지가 중복 전달될 수 있다는 가정을 고려해야 합니다.

따라서 이벤트 처리 코드가 변경되면 메시지 중복 수신과 재처리 시나리오를 검증하도록 구성할 수 있습니다.

특히 다음 사항이 중요합니다.

- 메시지 처리 멱등성
- 재시도 정책
- DLQ 처리
- 메시지 순서에 대한 의존성
- DB 상태 변경과 이벤트 발행의 정합성

이러한 검증을 통해 분산 시스템에서 발생하는 데이터 불일치 위험을 줄일 수 있습니다.

#### 10. 성능 회귀 자동 검증

AI가 작성한 코드가 기능적으로 정상 동작하더라도 성능이 저하될 수 있습니다.

예를 들어 기존에는 한 번의 SQL로 처리하던 작업이 변경 이후 여러 번의 SQL을 실행할 수 있습니다.

이러한 문제를 발견하기 위해 다음 지표를 활용할 수 있습니다.

- API 응답 시간
- SQL 실행 횟수
- 데이터베이스 연결 사용량
- 메모리 사용량
- GC 발생 빈도
- 외부 API 호출 횟수

코드 리뷰어는 성능 문제가 발생할 가능성이 있는 변경을 식별하고, 실제 성능 검증 도구는 측정된 결과를 제공하도록 역할을 분리하는 것이 좋습니다.

#### 11. 하네스 실행 결과 기록

AI가 어떤 파일을 수정했고 어떤 테스트를 실행했는지 기록하면 문제 발생 시 원인을 추적하기 쉬워집니다.

예를 들어 다음과 같은 정보를 기록할 수 있습니다.

```text
작업 식별자
Git Commit
변경 파일 목록
테스트 실행 명령어
테스트 성공 및 실패 여부
독립 리뷰 결과
수정된 결함
남아 있는 위험
최종 승인 여부
```

이 기록을 바탕으로 특정 변경 사항이 어떤 검증 과정을 거쳤는지 확인할 수 있습니다.

다만 민감정보나 불필요한 대화 내용을 그대로 저장하지 않도록 주의해야 합니다.

#### 12. 하네스 자체에 대한 검증 체계 구성

하네스는 개발 코드를 검증하는 시스템이지만 하네스 자체에도 오류가 존재할 수 있습니다.

예를 들어 보호 파일 검사 스크립트에 문제가 있다면 금지된 파일의 변경을 발견하지 못할 수 있습니다.

따라서 하네스 설정이나 검증 프로그램이 변경되었을 때도 테스트를 실행하도록 구성할 수 있습니다.

예를 들어 다음과 같은 상황을 검증합니다.

```text
운영 설정 파일 변경 → 차단되어야 함

일반 Java 파일 변경 → 허용되어야 함

리뷰 결과 누락 → 실패해야 함

High 결함 발견 → 실패해야 함

테스트 실패 → CI 실패해야 함
```

이렇게 하면 하네스가 실제로 의도한 정책을 적용하고 있는지 지속적으로 확인할 수 있습니다.

---

### 하네스 운영 시 주의할 점

#### 1. 하네스와 실제 보안 권한을 구분해야 한다

AGENTS.md, Skills, Hooks는 개발 프로세스를 통제하는 데 유용합니다.

하지만 모든 접근 경로를 완전히 차단하는 것은 아닙니다.

중요한 보안 요구사항은 운영체제 권한, 클라우드 IAM, 데이터베이스 권한, CI 승인 정책과 함께 적용해야 합니다.

#### 2. AI 리뷰 결과를 최종 정답으로 간주해서는 안 된다

독립 리뷰어가 문제를 발견하지 못했다고 해서 코드에 결함이 없다는 의미는 아닙니다.

특히 결제나 정산처럼 데이터 정합성이 중요한 시스템에서는 실제 테스트 결과와 사람의 검토를 함께 사용해야 합니다.

#### 3. 검증 비용을 고려해야 한다

모든 코드 변경에 여러 에이전트를 실행하면 토큰 사용량과 검증 비용이 증가합니다.

따라서 변경 위험도에 따라 적절한 검증 수준을 선택하는 것이 중요합니다.

#### 4. AI에게 검증 기준 변경 권한을 무제한 부여하지 않아야 한다

테스트 실패를 해결하는 과정에서 AI가 테스트를 삭제하거나 검증 조건을 완화한다면 잘못된 코드가 통과할 수 있습니다.

따라서 검증 프로그램과 중요한 테스트의 변경은 별도의 검토 대상으로 관리해야 합니다.

#### 5. 기존 프로젝트 구조를 우선해야 한다

하네스 도입을 위해 기존 프로젝트 전체를 재설계할 필요는 없습니다.

기존 개발 규칙과 테스트 환경을 유지하면서 필요한 자동화 요소부터 단계적으로 추가하는 것이 효과적입니다.

---

### 정리

실제 개발 프로젝트에 AI 하네스를 적용한다는 것은 단순히 AGENTS.md나 Skills를 추가하는 작업이 아닙니다.

AI가 기존 프로젝트를 이해하고, 제한된 범위에서 코드를 수정하며, 실제 검증을 거쳐 결과를 보고하도록 개발 절차를 구성하는 것입니다.

이번 예제에서는 Spring Boot 기반의 쿠폰 사용 API를 대상으로 하네스를 구성했습니다.

먼저 AGENTS.md를 통해 프로젝트의 개발 규칙과 완료 기준을 정의했습니다.

이후 Skills를 활용하여 분석, 구현, 테스트, 리뷰 절차를 재사용할 수 있도록 구성했습니다.

Subagents를 사용하여 구현과 검토의 역할을 분리했고, Sandbox와 Rules, Hooks를 활용하여 실행 환경과 작업 범위를 통제했습니다.

또한 PostgreSQL 기반 동시성 테스트를 통해 실제 비즈니스 로직의 정합성을 검증하는 방법을 살펴보았습니다.

마지막으로 GitHub Actions에 테스트와 독립 코드 리뷰를 연결하여 변경 사항을 자동으로 검증하는 구조를 만들었습니다.

이러한 하네스는 코드 작성 속도를 높이는 것뿐 아니라, 개발 과정의 일관성을 확보하고 반복적인 검증 작업을 자동화하는 데 의미가 있습니다.

특히 여러 개발자가 동일한 프로젝트에서 AI 코딩 에이전트를 사용하는 환경에서는 개발 규칙과 검증 절차를 공통화할 수 있다는 장점이 있습니다.

다만 모든 작업을 처음부터 완전히 자동화할 필요는 없습니다.

기존 프로젝트에 간단한 AGENTS.md와 테스트 실행 절차를 추가하는 것부터 시작하고, 실제로 반복되는 작업을 중심으로 Skills와 리뷰어를 확장하는 것이 현실적인 접근 방식입니다.

궁극적으로 중요한 것은 AI가 얼마나 많은 코드를 작성할 수 있는지가 아닙니다.

**AI가 작성한 코드가 기존 시스템의 요구사항을 만족하는지, 어떤 검증을 통과했는지, 어떤 위험이 남아 있는지를 확인할 수 있는 개발 환경을 만드는 것**입니다.

이러한 구조를 기반으로 AI 코딩 에이전트를 단순한 코드 생성 도구가 아닌, 개발팀의 작업 방식과 품질 기준을 따르는 자동화 시스템으로 활용할 수 있습니다.

#### 한 줄 요약

실제 개발 프로젝트에 하네스를 적용하는 것은 AGENTS.md, Skills, Subagents, Sandbox, Rules, Hooks, 테스트, CI/CD를 하나의 워크플로로 통합하여 AI의 코드 구현부터 검증과 최종 승인까지 체계적으로 관리하는 개발 자동화 환경을 구축하는 것입니다.
