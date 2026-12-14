---
layout: post
bigtitle: 'AI 에이전트 두 배로 활용하기 Codex CLI로 하는 하네스 엔지니어링'
subtitle: 독립 리뷰어 구성과 하네스 통합 실습
date: '2026-12-14 00:00:11 +0900'
categories:
    - ai-agent-codex-cli-harness-engineering
comments: true

---

# 독립 리뷰어 구성과 하네스 통합 실습

# 독립 리뷰어 구성과 하네스 통합 실습
 
* toc
{:toc}

---

### 독립 리뷰어 구성과 하네스 통합 실습

AI 코딩 에이전트를 활용하면 요구사항 분석부터 코드 작성, 테스트 생성, 리팩터링까지 다양한 개발 작업을 자동화할 수 있습니다.

하지만 AI가 코드를 작성하고 스스로 검증하는 방식에는 구조적인 한계가 존재합니다.

예를 들어 다음과 같은 요청을 한다고 가정하겠습니다.

```text
쿠폰 사용 API에 동시성 문제가 발생하지 않도록 수정하고,
테스트 코드까지 작성해 주세요.
```

AI 에이전트는 기존 코드를 분석하고, 동시성 문제를 해결하기 위한 로직을 구현할 수 있습니다.

이후 테스트 코드를 작성하고 테스트가 성공하면 다음과 같이 응답할 수 있습니다.

```text
쿠폰 사용 API의 동시성 문제를 수정했습니다.

- 쿠폰 상태 검증 로직 추가
- 트랜잭션 처리 적용
- 단위 테스트 작성
- 테스트 성공

작업을 완료했습니다.
```

겉으로 보면 정상적인 개발 과정처럼 보입니다.

하지만 여기에는 중요한 문제가 있습니다.

**코드를 작성한 에이전트가 자신의 구현이 올바르다는 사실까지 스스로 판단하고 있다는 것입니다.**

AI가 작성한 테스트 자체에 결함이 있을 수도 있고, 요구사항을 잘못 이해한 상태에서 코드를 구현했을 수도 있습니다.

특히 동시성 문제처럼 특정 조건에서만 발생하는 오류는 일반적인 단위 테스트만으로 발견하기 어렵습니다.

이를 해결하기 위한 방법 중 하나가 **독립 리뷰어(Independent Reviewer)**를 구성하는 것입니다.

독립 리뷰어는 코드를 작성하는 에이전트와 역할을 분리하고, 구현 결과를 별도의 관점에서 검토하도록 설계한 에이전트입니다.

Codex에서는 Subagent 기능을 활용하여 이러한 구조를 구성할 수 있습니다.

이번에는 독립 리뷰어의 개념부터 실제 구성 방법까지 살펴보고, AGENTS.md, Skills, Subagents, Sandbox, Rules, Hooks를 하나의 하네스 아키텍처로 통합해 보겠습니다.

---

### 개념

#### 독립 리뷰어(Independent Reviewer)란?

독립 리뷰어는 다른 에이전트가 작성한 코드나 설계 결과를 검토하는 역할을 수행하는 별도의 에이전트입니다.

일반적인 AI 개발 방식은 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 요구사항"] --> B["AI 개발 에이전트"]
    B --> C["코드 작성"]
    C --> D["테스트 작성"]
    D --> E["자체 검증"]
    E --> F["작업 완료"]
```

하나의 에이전트가 모든 작업을 수행합니다.

이 방식은 단순한 기능을 개발할 때 효율적일 수 있지만, 복잡한 비즈니스 로직에서는 검토의 독립성이 부족해질 수 있습니다.

반면 독립 리뷰어를 사용하는 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 요구사항"] --> B["Main Agent"]

    B --> C["Implementation Agent"]
    C --> D["코드 구현 및 테스트"]

    D --> E["Independent Reviewer"]
    E --> F["코드 변경 사항 분석"]

    F --> G{"문제 발견?"}

    G -->|Yes| H["문제점 및 근거 전달"]
    H --> C

    G -->|No| I["검증 결과 정리"]

    I --> J["최종 결과 보고"]
```

구현을 담당하는 에이전트와 검토를 담당하는 에이전트가 구분됩니다.

구현 에이전트는 요구사항을 만족하는 코드를 작성하는 데 집중합니다.

반면 리뷰어는 코드가 잘못되었을 가능성을 적극적으로 탐색합니다.

두 에이전트의 목적이 다르기 때문에 동일한 코드를 바라보더라도 서로 다른 결론을 도출할 수 있습니다.

#### 왜 별도의 리뷰어가 필요한가?

독립 리뷰어가 필요한 이유는 단순히 AI를 하나 더 실행하기 위해서가 아닙니다.

**구현 과정에서 형성된 가정과 판단을 다른 관점에서 재검증하기 위해서입니다.**

예를 들어 구현 에이전트가 다음과 같이 판단했다고 가정하겠습니다.

```text
@Transactional을 적용했으므로
쿠폰 사용 과정의 데이터 정합성이 보장될 것이다.
```

하지만 실제로는 트랜잭션을 적용했다는 사실만으로 동시성 문제가 해결되는 것은 아닙니다.

두 요청이 동일한 쿠폰 정보를 조회한 뒤 동시에 상태를 변경한다면, 데이터베이스의 격리 수준과 잠금 전략에 따라 문제가 발생할 수 있습니다.

이때 독립 리뷰어는 다음과 같은 질문을 할 수 있습니다.

```text
1. 두 요청이 동시에 AVAILABLE 상태를 조회하면 어떻게 되는가?

2. 트랜잭션 격리 수준은 무엇인가?

3. 낙관적 락 또는 비관적 락이 적용되어 있는가?

4. 상태 변경 결과를 조건부 UPDATE로 검증하는가?

5. 실제 병렬 요청을 발생시키는 테스트가 존재하는가?
```

이처럼 구현 에이전트가 놓친 가정을 검증하는 것이 독립 리뷰어의 핵심 역할입니다.

#### 독립성은 무엇을 의미하는가?

독립 리뷰어를 구성할 때는 독립성을 여러 수준으로 구분해야 합니다.

| 독립성 | 설명 |
|---|---|
| 역할 독립성 | 구현과 검토를 서로 다른 역할로 분리 |
| 컨텍스트 독립성 | 검토용 에이전트가 별도 컨텍스트에서 판단 |
| 판단 독립성 | 구현 결과를 정당화하지 않고 반례 탐색 |
| 실행 권한 독립성 | 리뷰어에게 읽기 전용 권한 부여 |
| 프로세스 독립성 | 구현 과정과 별도의 세션 또는 실행 단계에서 검토 |

Codex Subagent는 별도의 에이전트 스레드와 컨텍스트를 활용할 수 있습니다.

하지만 Subagent를 구성했다고 해서 모든 측면의 독립성이 자동으로 확보되는 것은 아닙니다.

예를 들어 Subagent는 부모 에이전트의 실행 권한이나 설정을 상속할 수 있습니다.

또한 동일한 모델이 구현과 검토를 모두 담당하면 비슷한 실수를 반복할 가능성도 있습니다.

따라서 중요한 작업에서는 **역할 분리뿐 아니라 입력 정보, 실행 권한, 검증 기준까지 분리하는 것이 좋습니다.**

Codex 공식 문서에서도 코드 검토, 테스트 분석, 코드베이스 탐색처럼 읽기 중심의 작업을 Subagent 활용 사례로 제시하고 있습니다.

---

### 왜 사용하는가?

#### 1. 구현 결과에 대한 확증 편향을 줄이기 위해

개발자는 자신이 구현한 코드가 올바르게 동작한다고 생각하기 쉽습니다.

AI 에이전트 역시 자신이 선택한 구현 방향을 중심으로 검증을 수행할 가능성이 있습니다.

예를 들어 다음 코드를 살펴보겠습니다.

```java
@Service
@RequiredArgsConstructor
public class CouponService {

    private final CouponRepository couponRepository;

    @Transactional
    public void useCoupon(Long couponId) {

        Coupon coupon = couponRepository.findById(couponId)
                .orElseThrow(() ->
                        new IllegalArgumentException("쿠폰이 존재하지 않습니다.")
                );

        if (coupon.getStatus() != CouponStatus.AVAILABLE) {
            throw new IllegalStateException("사용할 수 없는 쿠폰입니다.");
        }

        coupon.use();
    }
}
```

코드만 보면 다음과 같은 검증이 수행됩니다.

1. 쿠폰을 조회합니다.
2. 쿠폰 상태를 확인합니다.
3. 사용 가능한 상태라면 사용 처리합니다.
4. 트랜잭션을 통해 변경 사항을 저장합니다.

하지만 두 요청이 동시에 실행되면 문제가 발생할 수 있습니다.

```text
Transaction A                   Transaction B
      |                               |
      v                               v
Coupon 조회                     Coupon 조회
AVAILABLE                       AVAILABLE
      |                               |
      v                               v
상태 검증 성공                  상태 검증 성공
      |                               |
      v                               v
Coupon 사용 처리                Coupon 사용 처리
      |                               |
      v                               v
Commit                          Commit
```

두 트랜잭션 모두 사용 가능한 쿠폰이라고 판단할 수 있습니다.

결과적으로 쿠폰이 한 번만 사용되었다는 비즈니스 불변식이 보장되지 않을 수 있습니다.

특히 쿠폰 사용과 동시에 다른 주문 처리나 혜택 지급이 진행된다면 중복 처리 문제가 발생할 수 있습니다.

독립 리뷰어는 이처럼 정상적인 요청 흐름뿐 아니라 실패하거나 충돌하는 상황을 분석합니다.

#### 2. 코드 작성과 코드 검토의 목적을 분리하기 위해

구현 에이전트의 목적은 기능 완성입니다.

반면 리뷰어의 목적은 결함 발견입니다.

두 역할은 평가 기준이 다릅니다.

| 구분 | 구현 에이전트 | 독립 리뷰어 |
|---|---|---|
| 목적 | 기능 구현 | 결함 및 위험 발견 |
| 주요 관심사 | 요구사항 만족 | 정확성 및 안정성 |
| 접근 방식 | 해결책 탐색 | 반례 및 실패 조건 탐색 |
| 코드 수정 | 허용 | 기본적으로 금지 |
| 테스트 | 작성 및 실행 | 누락된 테스트 검토 |
| 완료 기준 | 기능 구현 및 검증 | 검토 범위와 발견 사항 보고 |

이러한 역할 분리는 실제 개발 조직에서 개발자와 코드 리뷰어의 역할을 구분하는 것과 유사합니다.

#### 3. 검증 결과의 추적 가능성을 확보하기 위해

AI가 단순히 다음과 같이 응답한다면 검토 결과를 신뢰하기 어렵습니다.

```text
코드를 검토했으며 특별한 문제는 없습니다.
```

어떤 파일을 확인했고, 어떤 기준으로 검토했으며, 어떤 위험을 분석했는지 알 수 없기 때문입니다.

반면 다음과 같은 결과는 검증에 활용할 수 있습니다.

```text
[HIGH] 쿠폰 중복 사용 가능성

파일:
CouponService.java

문제:
쿠폰 상태 조회와 변경 사이에
동시성 제어가 존재하지 않습니다.

재현 조건:
동일한 쿠폰에 대해 두 요청이 동시에 실행됩니다.

영향:
두 요청이 모두 쿠폰 사용에 성공할 수 있습니다.

개선 방향:
낙관적 락, 비관적 락 또는 조건부 UPDATE 검토

필요한 테스트:
동일 쿠폰에 대한 병렬 사용 요청 검증
```

이처럼 검토 결과에 명확한 근거와 재현 조건을 포함하면 개발자가 실제로 문제를 확인하고 수정할 수 있습니다.

---

### 주요 특징

#### Codex Subagent를 활용한 역할 분리

Codex에서는 여러 에이전트를 활용하는 Multi-Agent 워크플로를 지원합니다.

기본적으로 다음 역할을 제공하며, 필요에 따라 사용자 정의 에이전트를 추가할 수 있습니다.

| Agent | 역할 |
|---|---|
| `default` | 일반적인 작업 수행 |
| `worker` | 구현 및 수정 중심 |
| `explorer` | 코드 탐색 및 분석 |
| Custom Agent | 사용자가 지정한 전문 작업 |

사용자 정의 에이전트는 프로젝트의 `.codex/agents/` 디렉터리에서 정의할 수 있습니다.

각 에이전트는 별도의 TOML 파일로 구성하며, 최소한 다음 필드를 정의해야 합니다.

- `name`
- `description`
- `developer_instructions`

필요하면 `sandbox_mode`, `model`, `model_reasoning_effort` 등의 설정도 추가할 수 있습니다.

현재 Codex에서는 Subagent 기능이 기본 활성화되어 있으며, `/agent` 명령으로 에이전트 스레드를 확인할 수 있습니다.

---

### 독립 리뷰어 구성

#### 1. 프로젝트 구조

Spring Boot 프로젝트를 기준으로 다음과 같은 구조를 구성하겠습니다.

```text
spring-payment-service/
│
├── AGENTS.md
│
├── .agents/
│   └── skills/
│       └── payment-review/
│           └── SKILL.md
│
├── .codex/
│   ├── config.toml
│   ├── agents/
│   │   ├── implementer.toml
│   │   ├── independent-reviewer.toml
│   │   └── test-auditor.toml
│   │
│   ├── rules/
│   │   └── default.rules
│   │
│   ├── hooks.json
│   ├── hooks/
│   │   └── verify_reviewer_output.py
│   │
│   └── review-schema.json
│
├── scripts/
│   ├── review-gate.sh
│   └── check-review.py
│
├── src/
│   ├── main/
│   │   └── java/
│   └── test/
│       └── java/
│
├── build.gradle
└── settings.gradle
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| AGENTS.md | 프로젝트 공통 개발 지침 |
| Skills | 작업 유형별 재사용 가능한 절차 |
| implementer.toml | 코드 구현 담당 |
| independent-reviewer.toml | 구현 결과 검토 |
| test-auditor.toml | 테스트 검증 |
| config.toml | 하네스 실행 설정 |
| Rules | 명령어 실행 정책 |
| Hooks | 에이전트 생명주기 검증 |
| review-schema.json | 자동 리뷰 결과 구조 정의 |
| review-gate.sh | 독립 검토 실행 |
| check-review.py | 결과에 따른 통과 여부 판단 |

이 구조의 핵심은 각 구성 요소에 책임을 분리하는 것입니다.

하나의 설정 파일에 모든 규칙을 작성하는 것보다 각 역할을 독립적으로 관리하면 유지보수와 검증이 쉬워집니다.

#### 2. Codex 설정

`.codex/config.toml`을 작성합니다.

```toml
sandbox_mode = "workspace-write"
approval_policy = "on-request"

[agents]
enabled = true
max_concurrent_threads_per_session = 3

[features]
hooks = true

[sandbox_workspace_write]
network_access = false
```

각 설정을 살펴보겠습니다.

**sandbox_mode**

```toml
sandbox_mode = "workspace-write"
```

기본 개발 에이전트가 작업 공간 내부에서 파일을 수정할 수 있도록 설정합니다.

**approval_policy**

```toml
approval_policy = "on-request"
```

필요한 경우 추가 권한을 요청하도록 설정합니다.

**agents**

```toml
[agents]
enabled = true
max_concurrent_threads_per_session = 3
```

Subagent 기능을 활성화하고 동시에 실행되는 Subagent 스레드 수를 제한합니다.

**features**

```toml
[features]
hooks = true
```

Hooks 기능을 활성화합니다.

**network_access**

```toml
[sandbox_workspace_write]
network_access = false
```

workspace-write Sandbox 내부의 네트워크 접근을 제한합니다.

네트워크가 필요한 테스트나 패키지 다운로드에는 별도의 정책이 필요할 수 있습니다.

또한 프로젝트 수준의 `.codex/config.toml`은 신뢰된 프로젝트에서 적용됩니다.

#### 3. 구현 에이전트 정의

`.codex/agents/implementer.toml`을 작성합니다.

```toml
name = "implementer"

description = """
Java/Spring Boot 기능 구현 및 수정 작업을 담당하는 에이전트.
"""

model_reasoning_effort = "medium"

sandbox_mode = "workspace-write"

developer_instructions = """
You are a senior Java/Spring Boot implementation engineer.

Responsibilities:
- Analyze requirements.
- Implement requested features.
- Follow the existing project architecture.
- Write appropriate tests.
- Run available validation commands.

Rules:
1. Make minimal and focused changes.
2. Preserve existing API contracts unless explicitly requested.
3. Do not modify unrelated files.
4. Do not modify production configuration without authorization.
5. Do not commit or push changes automatically.
6. Report tests that were not executed.

Completion:
- Summarize changed files.
- Explain implementation decisions.
- Report executed tests.
- Report known limitations.

Do not claim that your implementation is defect-free.
"""
```

구현 에이전트는 코드를 작성하는 역할에 집중합니다.

여기서 중요한 부분은 다음 지침입니다.

```text
Do not claim that your implementation is defect-free.
```

구현이 완료되었다는 사실과 결함이 없다는 사실은 다릅니다.

구현 에이전트는 자신이 수행한 작업과 검증 결과를 보고하지만, 최종 품질을 단독으로 보증하지 않도록 설계합니다.

#### 4. 독립 리뷰어 정의

`.codex/agents/independent-reviewer.toml`을 작성합니다.

```toml
name = "independent_reviewer"

description = """
Independent code reviewer for Java/Spring Boot changes.
Focuses on correctness, concurrency, transactions,
security, regressions, and missing tests.
"""

model_reasoning_effort = "high"

sandbox_mode = "read-only"

developer_instructions = """
You are an independent senior backend code reviewer.

Your responsibility is to find real defects in the implementation.

Review priorities:
1. Functional correctness
2. Transaction boundaries
3. Concurrency and race conditions
4. Database consistency
5. Security vulnerabilities
6. API compatibility
7. Error handling
8. Missing tests
9. Performance regressions

Review rules:
- Do not modify source code.
- Do not assume the implementation is correct.
- Inspect changed code and relevant surrounding code.
- Verify claims using actual repository evidence.
- Prefer reproducible bugs over speculative concerns.
- Do not report style-only issues without meaningful impact.
- Do not invent test execution results.
- Clearly distinguish confirmed defects from potential risks.

For every finding include:
- Severity
- File and location
- Problem description
- Evidence
- Reproduction condition
- Recommended fix

If evidence is insufficient, state what information is missing.

Required final output:
REVIEW_STATUS: COMPLETE or NEEDS_CONTEXT

Then include:
1. Findings
2. Evidence
3. Missing Tests
4. Remaining Risks
"""
```

이 설정에서는 구현 에이전트와 중요한 차이가 존재합니다.

첫 번째는 역할입니다.

구현 에이전트가 해결책을 만드는 역할이라면 독립 리뷰어는 해결책의 결함을 찾는 역할입니다.

두 번째는 실행 권한입니다.

```toml
sandbox_mode = "read-only"
```

리뷰어의 기본 실행 환경을 읽기 전용으로 구성합니다.

이를 통해 리뷰어가 검토 과정에서 소스 코드를 직접 수정하는 상황을 줄일 수 있습니다.

다만 부모 세션에서 선택한 실행 권한이나 런타임 재정의가 Subagent에 상속될 수 있으므로, 이 설정만으로 완전한 보안 격리를 보장해서는 안 됩니다.

세 번째는 추론 수준입니다.

```toml
model_reasoning_effort = "high"
```

동시성, 트랜잭션, 분산 시스템처럼 복잡한 문제를 검토하기 위해 상대적으로 높은 추론 수준을 설정합니다.

실제 지원되는 추론 수준과 모델 조합은 사용하는 Codex 버전에 따라 확인해야 합니다.

#### 5. 테스트 검증 에이전트 정의

`.codex/agents/test-auditor.toml`을 작성합니다.

```toml
name = "test_auditor"

description = """
Reviews Java and Spring Boot test coverage,
test quality, and missing edge cases.
"""

model_reasoning_effort = "medium"

sandbox_mode = "read-only"

developer_instructions = """
You are a test quality auditor.

Responsibilities:
- Inspect existing tests.
- Identify missing edge cases.
- Review test isolation.
- Check transaction-related test behavior.
- Check concurrency test coverage.
- Identify tests that may pass despite incorrect behavior.

Focus on:
1. Unit tests
2. Integration tests
3. Concurrent execution scenarios
4. Transaction rollback behavior
5. Exception handling
6. Data consistency
7. Boundary conditions

Do not modify code.

Do not claim a test passed unless you actually observed
a successful test execution.

Return:
- Existing test coverage
- Missing test scenarios
- Test design problems
- Recommended additional tests
"""
```

테스트 검증 에이전트를 별도로 구성하는 이유는 코드의 정확성과 테스트의 충분성을 구분하기 위해서입니다.

예를 들어 테스트 코드가 100개 존재하더라도 중요한 동시성 시나리오가 누락되었다면 해당 기능은 여전히 위험할 수 있습니다.

테스트 개수보다 중요한 것은 **실패할 수 있는 비즈니스 조건을 얼마나 정확하게 검증하고 있는가**입니다.

---

### AGENTS.md와 Skills 통합

#### AGENTS.md 구성

프로젝트의 최상위 경로에 `AGENTS.md`를 작성합니다.

```markdown
# Project Guidelines

## Technology Stack

- Java 21
- Spring Boot
- Spring Data JPA
- PostgreSQL
- Gradle

## Architecture

- Controller handles HTTP requests and responses.
- Service handles business logic.
- Repository handles persistence.
- Transaction boundaries belong to the service layer.

## Implementation Rules

- Preserve existing API contracts.
- Write tests for business logic changes.
- Avoid unrelated refactoring.
- Follow existing exception handling conventions.
- Do not modify production configuration without approval.

## Review Workflow

For non-trivial backend changes:

1. Delegate implementation to implementer.
2. Wait for implementation to complete.
3. Delegate code review to independent_reviewer.
4. Delegate test review to test_auditor.
5. Wait for both review results.
6. Summarize findings with file references.
7. Address confirmed high-severity findings.
8. Re-run relevant tests and review the changed code.

## Review Principles

- Implementation and review must be separate activities.
- Reviewers should not edit implementation files.
- Findings require concrete evidence.
- Missing test coverage must be reported.
- Never treat a review with zero findings as proof of correctness.

## Security

- Do not expose secrets.
- Do not change production database credentials.
- Do not deploy to production.
- Do not push commits without explicit approval.
```

이 설정은 Codex가 프로젝트에서 작업할 때 참고하는 공통 지침입니다.

특히 다음 부분이 중요합니다.

```text
1. Delegate implementation to implementer.
2. Wait for implementation to complete.
3. Delegate code review to independent_reviewer.
4. Delegate test review to test_auditor.
```

이를 통해 구현과 검토를 분리하는 작업 절차를 정의합니다.

하지만 AGENTS.md는 자연어 기반 지침입니다.

따라서 이 내용만으로 Subagent 실행이 매번 반드시 보장되거나, 검증을 통과해야만 커밋이 가능한 강제 정책이 구성되는 것은 아닙니다.

이후 별도의 실행 스크립트와 CI 검증을 추가하여 자동화 수준을 높이겠습니다.

#### Skills 구성

Skills는 특정 작업을 수행하는 절차를 재사용할 수 있도록 정의하는 기능입니다.

AGENTS.md가 프로젝트 전체에 적용되는 공통 지침이라면, Skills는 특정 작업의 실행 절차를 보다 구체적으로 정의하는 데 적합합니다.

예를 들어 결제 및 쿠폰 시스템의 변경 사항을 검토하기 위한 Skill을 만들어 보겠습니다.

`.agents/skills/payment-review/SKILL.md`

```markdown
---
name: payment-review
description: Review payment, coupon, and settlement backend changes for transaction safety, concurrency, data consistency, and missing tests.
---

# Payment Review

Use this skill when reviewing payment, coupon, or settlement code.

## Step 1. Identify Changed Code

Inspect the Git diff.

Determine:
- Changed classes
- Changed business logic
- Transaction boundaries
- Database operations
- External API interactions

## Step 2. Check Transaction Safety

Verify:
- Transaction boundaries
- Isolation assumptions
- Rollback behavior
- Exception handling
- Database consistency

## Step 3. Check Concurrency

Verify:
- Race conditions
- Duplicate processing
- Locking strategy
- Idempotency
- Concurrent request behavior

## Step 4. Check Payment Consistency

Verify:
- Duplicate payment prevention
- Payment cancellation consistency
- Settlement amount calculations
- Webhook idempotency
- Failure recovery

## Step 5. Check Tests

Identify missing:
- Unit tests
- Integration tests
- Concurrent request tests
- Failure recovery tests
- Boundary condition tests

## Step 6. Report Findings

For each issue include:
- Severity
- File
- Evidence
- Reproduction condition
- Recommended fix

Do not modify source files.

Do not fabricate test results.
```

이렇게 구성하면 결제 도메인의 특성을 반영한 검증 절차를 반복적으로 사용할 수 있습니다.

Codex에서는 Skill 이름을 명시하여 호출할 수 있습니다.

```text
$payment-review
```

또는 작업 내용이 Skill의 설명과 일치하면 Codex가 해당 Skill을 선택할 수 있습니다.

Skills는 `.agents/skills/` 디렉터리를 통해 프로젝트 단위로 관리할 수 있으며, `SKILL.md`의 `name`과 `description`이 Skill 검색과 선택에 중요한 역할을 합니다.

---

### 독립 리뷰어 실행

#### 1. Codex 시작

프로젝트 디렉터리로 이동합니다.

```bash
cd spring-payment-service
```

Codex를 실행합니다.

```bash
codex
```

이후 다음과 같이 요청할 수 있습니다.

```text
CouponService의 동시성 문제를 해결해 주세요.

작업 절차:

1. implementer 에이전트가 기존 코드를 분석하고 수정합니다.
2. 테스트 코드를 작성합니다.
3. 구현이 완료되면 independent_reviewer가 변경 사항을 검토합니다.
4. test_auditor가 테스트 누락과 테스트 설계를 검토합니다.
5. 두 리뷰어의 작업이 완료될 때까지 기다립니다.
6. 발견된 문제를 심각도와 근거에 따라 정리합니다.
7. HIGH 이상의 문제는 수정한 뒤 다시 검토합니다.

리뷰어는 소스 코드를 직접 수정하지 않아야 합니다.
```

이 요청에 따라 Codex는 설정된 Subagent를 활용하여 작업을 분담할 수 있습니다.

#### 2. 실행 구조

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 요청"] --> B["Main Agent"]

    B --> C["Implementer"]
    C --> D["기능 구현"]
    D --> E["테스트 작성"]

    E --> F["Independent Reviewer"]
    E --> G["Test Auditor"]

    F --> H["코드 결함 검토"]
    G --> I["테스트 누락 검토"]

    H --> J["검토 결과 통합"]
    I --> J

    J --> K{"문제 발견?"}

    K -->|Yes| L["구현 수정"]
    L --> F

    K -->|No| M["최종 결과 보고"]
```

여기서 두 리뷰어는 서로 다른 관점에서 작업합니다.

Independent Reviewer는 코드의 정확성과 보안, 동시성, 데이터 정합성을 검토합니다.

Test Auditor는 테스트가 충분한지, 실패 조건이 누락되지 않았는지 검토합니다.

두 작업은 주로 읽기 중심이기 때문에 병렬 처리하기에 적합합니다.

반대로 여러 에이전트가 동일한 파일을 동시에 수정하도록 만드는 것은 충돌 위험이 높으므로 주의해야 합니다.

#### 3. Subagent 상태 확인

Codex CLI에서는 다음 명령을 사용할 수 있습니다.

```text
/agent
```

이 명령은 에이전트 스레드를 확인하거나 전환하는 데 사용됩니다.

이를 통해 각 Subagent의 진행 상태와 작업 결과를 확인할 수 있습니다.

주의할 점은 Subagent를 많이 실행한다고 반드시 결과의 품질이 높아지는 것은 아니라는 사실입니다.

에이전트마다 별도의 토큰과 도구 실행 비용이 발생합니다.

따라서 단순한 코드 수정은 하나의 에이전트로 처리하고, 복잡한 변경에 대해서만 전문 리뷰어를 활용하는 것이 효율적입니다.

---

### 실습 - 동시성 문제가 존재하는 쿠폰 서비스 검토

#### 1. 기존 코드

다음과 같은 쿠폰 사용 서비스를 가정하겠습니다.

```java
@Service
@RequiredArgsConstructor
public class CouponService {

    private final CouponRepository couponRepository;

    @Transactional
    public void useCoupon(Long couponId) {

        Coupon coupon = couponRepository.findById(couponId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Coupon not found")
                );

        if (coupon.getStatus() != CouponStatus.AVAILABLE) {
            throw new IllegalStateException("Coupon already used");
        }

        coupon.use();
    }
}
```

이 코드는 일반적인 단일 요청에서는 정상 동작할 수 있습니다.

하지만 여러 요청이 동시에 실행되면 쿠폰 상태를 중복으로 검증할 수 있습니다.

#### 2. 구현 에이전트의 수정 방향

구현 에이전트는 문제를 해결하기 위해 여러 전략을 선택할 수 있습니다.

대표적으로 다음 방법을 고려할 수 있습니다.

| 방법 | 특징 |
|---|---|
| 낙관적 락 | 버전 충돌을 통해 동시 수정 감지 |
| 비관적 락 | DB 락으로 동시 접근 제어 |
| 조건부 UPDATE | 상태 조건을 만족하는 경우에만 변경 |
| 분산 락 | 여러 인스턴스 간 접근 조정 |
| 멱등성 키 | 동일한 비즈니스 요청의 중복 처리 방지 |

이 중 어떤 방법을 선택해야 하는지는 서비스 요구사항에 따라 달라집니다.

예를 들어 단순한 쿠폰 상태 전환이라면 조건부 UPDATE가 효과적인 대안이 될 수 있습니다.

다음은 그 예제입니다.

```java
public interface CouponRepository
        extends JpaRepository<Coupon, Long> {

    @Modifying
    @Query("""
        UPDATE Coupon c
           SET c.status = :usedStatus
         WHERE c.id = :couponId
           AND c.status = :availableStatus
    """)
    int useIfAvailable(
            @Param("couponId") Long couponId,
            @Param("availableStatus") CouponStatus availableStatus,
            @Param("usedStatus") CouponStatus usedStatus
    );
}
```

서비스에서는 변경된 행의 수를 확인합니다.

```java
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
            throw new IllegalStateException(
                    "Coupon is unavailable or does not exist"
            );
        }
    }
}
```

이 방식에서는 쿠폰 상태 확인과 변경을 하나의 조건부 UPDATE로 처리합니다.

동일한 행에 대한 동시 변경은 데이터베이스의 잠금 및 동시성 제어를 통해 조정됩니다.

따라서 일반적인 관계형 데이터베이스 환경에서는 두 요청이 동시에 실행되더라도 `AVAILABLE` 조건을 만족하는 변경은 한 번만 성공하도록 구성할 수 있습니다.

다만 다음 사항은 별도로 고려해야 합니다.

- 상태 변경 이외의 비즈니스 처리가 같은 트랜잭션에 포함되는가?
- JPA 영속성 컨텍스트에 이미 조회된 Coupon 엔티티가 존재하는가?
- 벌크 UPDATE 이후 엔티티 상태와 DB 상태가 불일치하지 않는가?
- 쿠폰 사용 이력도 함께 저장해야 하는가?
- 쿠폰 사용과 외부 시스템 호출 사이의 정합성은 어떻게 보장하는가?

특히 JPQL 벌크 UPDATE는 영속성 컨텍스트를 우회하므로, 동일한 트랜잭션에서 관리 중인 엔티티가 있다면 상태 불일치에 주의해야 합니다.

이러한 부분이 독립 리뷰어의 검토 대상입니다.

#### 3. 독립 리뷰어의 검토

이제 리뷰어에게 다음과 같은 작업을 맡깁니다.

```text
independent_reviewer를 사용하여
CouponService의 변경 사항을 검토해 주세요.

다음 항목을 중점적으로 확인하세요.

1. 동시성 문제가 실제로 해결되었는가?
2. 조건부 UPDATE의 변경 건수를 올바르게 검증하는가?
3. 트랜잭션 경계가 적절한가?
4. JPA 영속성 컨텍스트 문제가 발생할 수 있는가?
5. 쿠폰 사용 이력과 상태 변경의 정합성이 보장되는가?
6. 실패 시 예외 처리가 적절한가?
7. 추가적인 테스트가 필요한가?

추측만으로 결함을 확정하지 말고
실제 코드와 실행 경로를 근거로 설명해 주세요.
```

리뷰어는 구현 결과를 검토한 뒤 문제점과 근거를 보고하도록 구성되어 있습니다.

예를 들어 다음과 같은 검토 결과가 나올 수 있습니다.

```text
REVIEW_STATUS: COMPLETE

Findings:

[MEDIUM] JPA 영속성 컨텍스트 불일치 가능성

File:
CouponRepository.java

Evidence:
JPQL 벌크 UPDATE를 수행하지만
영속성 컨텍스트에 이미 로딩된 Coupon 엔티티가
존재하는 경우를 고려하지 않았습니다.

Risk:
동일한 트랜잭션 내에서 이전 상태를 조회할 수 있습니다.

Recommendation:
벌크 UPDATE 이후 영속성 컨텍스트 관리 전략을
명확하게 정의해야 합니다.

Missing Tests:
- 동일 쿠폰에 대한 병렬 요청 테스트
- 이미 사용된 쿠폰 재사용 테스트
- 존재하지 않는 쿠폰 사용 테스트
- 트랜잭션 롤백 테스트
```

위 결과는 동작을 설명하기 위한 예시입니다.

실제 검토 결과는 프로젝트 코드, 데이터베이스 설정, 트랜잭션 구조에 따라 달라집니다.

#### 4. 테스트 검증

Test Auditor에게는 다음과 같이 요청할 수 있습니다.

```text
test_auditor를 사용하여
CouponService 테스트 코드를 검토해 주세요.

특히 다음 상황을 확인하세요.

- 동일 쿠폰에 대한 동시 요청
- 이미 사용된 쿠폰
- 존재하지 않는 쿠폰
- 데이터베이스 트랜잭션 롤백
- 쿠폰 사용 이력 저장 실패

각 테스트가 실제로 어떤 오류를 검증할 수 있는지 설명해 주세요.
```

여기서 중요한 점은 단순히 테스트 메서드가 존재하는지 확인하는 것이 아니라는 것입니다.

**해당 테스트가 실제 실패 조건을 재현할 수 있는지 검토해야 합니다.**

예를 들어 동시성 테스트를 작성했다고 하더라도 두 요청이 순차적으로 실행된다면 실질적인 동시성 검증이라고 보기 어렵습니다.

병렬 요청을 검증하려면 별도 스레드와 트랜잭션에서 요청을 실행하고, 가능한 한 실행 시점을 맞춘 뒤 결과를 확인해야 합니다.

또한 테스트 데이터베이스와 운영 데이터베이스의 동시성 동작이 다를 수 있으므로 실제 운영 환경과 유사한 데이터베이스에서 검증하는 것이 중요합니다.

---

### Hooks와 독립 리뷰어 통합

독립 리뷰어가 작업을 완료했을 때 반드시 정해진 형식으로 결과를 보고하도록 검증 절차를 추가할 수 있습니다.

이를 위해 `SubagentStop` Hook을 활용하겠습니다.

#### 1. hooks.json 작성

`.codex/hooks.json`

```json
{
  "description": "Validate independent reviewer output",
  "hooks": {
    "SubagentStop": [
      {
        "matcher": "^independent_reviewer$",
        "hooks": [
          {
            "type": "command",
            "command": "python3 \"$(git rev-parse --show-toplevel)/.codex/hooks/verify_reviewer_output.py\"",
            "timeout": 30,
            "statusMessage": "Validating reviewer output"
          }
        ]
      }
    ]
  }
}
```

`SubagentStop`은 Subagent가 작업을 종료할 때 호출되는 이벤트입니다.

여기서는 다음 조건을 사용합니다.

```json
"matcher": "^independent_reviewer$"
```

독립 리뷰어 역할에 해당하는 Subagent의 종료 이벤트만 검사합니다.

#### 2. 검증 프로그램 작성

`.codex/hooks/verify_reviewer_output.py`

```python
#!/usr/bin/env python3

import json
import sys


REQUIRED_SECTIONS = [
    "REVIEW_STATUS:",
    "Findings",
    "Evidence",
    "Missing Tests",
    "Remaining Risks"
]


def main():
    payload = json.load(sys.stdin)

    agent_type = payload.get("agent_type", "")
    message = payload.get("last_assistant_message") or ""

    if agent_type != "independent_reviewer":
        print("{}")
        return

    missing_sections = [
        section
        for section in REQUIRED_SECTIONS
        if section not in message
    ]

    if not missing_sections:
        print("{}")
        return

    # Prevent repeated continuation requests.
    if payload.get("stop_hook_active", False):
        print("{}")
        return

    response = {
        "decision": "block",
        "reason": (
            "Reviewer output is missing required sections: "
            + ", ".join(missing_sections)
            + ". Complete the review report without modifying code."
        )
    }

    print(json.dumps(response, ensure_ascii=False))


if __name__ == "__main__":
    main()
```

이 프로그램은 다음과 같이 동작합니다.

1. Codex에서 전달한 Hook 이벤트 데이터를 읽습니다.
2. 종료된 Subagent가 독립 리뷰어인지 확인합니다.
3. 최종 응답에 필수 항목이 포함되어 있는지 검사합니다.
4. 누락된 항목이 있다면 검토 결과를 보완하도록 요청합니다.
5. 이미 추가 검토가 요청된 상황이라면 무한 반복을 방지합니다.

핵심은 다음 코드입니다.

```python
response = {
    "decision": "block",
    "reason": "Reviewer output is missing required sections..."
}
```

`SubagentStop`에서 이 응답은 단순히 결과를 폐기하는 것이 아니라, Subagent 작업을 추가로 진행하도록 요청하는 데 사용됩니다.

다만 이것은 검토 보고서의 형식을 검증하는 방법입니다.

**필수 항목이 존재한다는 사실이 검토 내용의 정확성을 보장하지는 않습니다.**

또한 프로젝트 Hook은 신뢰된 설정에서 로드되어야 하며, Codex CLI의 `/hooks`를 통해 등록 및 신뢰 상태를 확인할 수 있습니다.

Codex 공식 문서에서는 `SubagentStop` 이벤트의 입력 필드와 종료 후 추가 작업을 요청하는 응답 형식을 정의하고 있습니다.

#### 3. Hook 직접 검증

다음 명령어를 사용하면 Python 프로그램의 동작을 독립적으로 확인할 수 있습니다.

```bash
printf '%s\n' '{
  "agent_type": "independent_reviewer",
  "last_assistant_message": "Review completed.",
  "stop_hook_active": false
}' | python3 .codex/hooks/verify_reviewer_output.py
```

필수 항목이 누락되었으므로 다음과 같은 형태의 결과가 생성됩니다.

```json
{
  "decision": "block",
  "reason": "Reviewer output is missing required sections: REVIEW_STATUS:, Findings, Evidence, Missing Tests, Remaining Risks. Complete the review report without modifying code."
}
```

이 검사는 Hook 스크립트의 로직을 확인하는 것입니다.

실제 Codex에서 해당 Hook이 실행되는지 확인하려면 프로젝트 신뢰 상태와 Hook 등록 상태를 확인한 뒤 Subagent를 실행해야 합니다.

---

### Codex 내장 코드 리뷰 기능 활용

독립 리뷰어를 직접 구성하는 방법 외에도 Codex의 내장 코드 리뷰 기능을 활용할 수 있습니다.

Codex에서는 `/review` 명령을 통해 변경된 코드를 검토할 수 있습니다.

```text
/review
```

또는 CLI에서 다음과 같이 실행할 수 있습니다.

```bash
codex review --uncommitted
```

이 명령어는 커밋되지 않은 변경 사항을 검토합니다.

특정 브랜치를 기준으로 검토하려면 다음과 같이 실행합니다.

```bash
codex review --base main
```

특정 커밋을 검토하려면 다음 명령을 사용할 수 있습니다.

```bash
codex review --commit <COMMIT_SHA>
```

각 명령어의 차이는 다음과 같습니다.

| 명령어 | 검토 범위 |
|---|---|
| `codex review --uncommitted` | Staged, Unstaged, Untracked 변경 |
| `codex review --base main` | main 브랜치 대비 변경 |
| `codex review --commit <SHA>` | 특정 커밋의 변경 |
| `/review` | 대화형 코드 리뷰 |

`codex review`는 변경된 코드에서 실제 결함이나 회귀 위험, 누락된 테스트 등을 탐색하는 데 사용할 수 있습니다.

내장 코드 리뷰는 검토 결과를 보고하지만 작업 트리의 코드를 직접 수정하지 않습니다.

사용자 정의 Subagent와 비교하면 다음과 같은 차이가 있습니다.

| 구분 | Custom Reviewer | 내장 Code Review |
|---|---|---|
| 구성 | 직접 TOML 작성 | Codex 내장 기능 |
| 검토 기준 | 프로젝트별 세부 설정 | 기본 코드 리뷰 기준 및 프로젝트 지침 |
| 실행 | Subagent 위임 | `/review`, `codex review` |
| 결과 통합 | Main Agent가 담당 | 리뷰 결과 제공 |
| 주요 목적 | 전문적인 역할 분리 | 변경 사항의 독립 검토 |
| 적용 | 복합 하네스 | 간편한 코드 리뷰 |

특정 도메인의 전문적인 검토가 필요하다면 Custom Reviewer가 유용합니다.

반면 일반적인 변경 사항을 빠르게 검토하려면 내장 Code Review가 더 간단합니다.

공식 문서에서도 내장 Code Review를 개발 과정에서 사용할 수 있는 별도의 검토 수단으로 설명하고 있습니다.

---

### 하네스 통합 자동화

지금까지의 방식은 사용자가 Codex와 상호작용하면서 구현과 리뷰를 진행하는 구조였습니다.

하지만 실제 팀에서는 반복적인 검증 절차를 스크립트나 CI에 통합할 필요가 있습니다.

이때 중요한 점은 두 가지입니다.

첫 번째는 AI가 코드 리뷰를 수행하도록 만드는 것입니다.

두 번째는 **리뷰 결과를 기반으로 다음 단계의 진행 여부를 결정할 수 있는 구조를 만드는 것**입니다.

단순히 AI에게 리뷰를 요청하는 것과 검토 결과를 배포 절차에 반영하는 것은 다릅니다.

#### 1. 구조화된 리뷰 결과 정의

AI 리뷰 결과를 사람이 읽는 Markdown 문서로만 관리하면 자동화하기 어렵습니다.

따라서 JSON Schema를 사용해 결과 구조를 정의하겠습니다.

`.codex/review-schema.json`

```json
{
  "type": "object",
  "properties": {
    "status": {
      "type": "string",
      "enum": [
        "complete",
        "needs_context"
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
          "line": {
            "type": "integer"
          },
          "problem": {
            "type": "string"
          },
          "evidence": {
            "type": "string"
          },
          "recommendation": {
            "type": "string"
          }
        },
        "required": [
          "severity",
          "file",
          "line",
          "problem",
          "evidence",
          "recommendation"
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

리뷰 결과에는 다음 정보가 포함됩니다.

| 필드 | 설명 |
|---|---|
| status | 검토 완료 여부 |
| summary | 검토 결과 요약 |
| findings | 발견된 문제 목록 |
| severity | 문제의 심각도 |
| file | 문제가 발생하는 파일 |
| line | 문제가 발생하는 위치 |
| problem | 문제 설명 |
| evidence | 문제를 뒷받침하는 근거 |
| recommendation | 개선 방향 |

이 예제에서는 `line`을 필수 정수로 정의했습니다.

정확한 위치를 확인할 수 없는 경우에는 임의의 줄 번호를 만들어내지 않고, `0`을 사용하며 근거에 위치를 특정할 수 없는 이유를 명시하도록 요청하는 것이 좋습니다.

#### 2. Codex 비대화형 실행

Codex에서는 `codex exec`를 사용하여 대화형 인터페이스 없이 작업을 실행할 수 있습니다.

예를 들어 다음과 같습니다.

```bash
codex exec \
  --sandbox read-only \
  --output-schema .codex/review-schema.json \
  --output-last-message review-result.json \
  "Review the repository for correctness and concurrency issues."
```

각 옵션의 의미는 다음과 같습니다.

| 옵션 | 설명 |
|---|---|
| `exec` | 비대화형 Codex 실행 |
| `--sandbox read-only` | 읽기 전용 실행 환경 |
| `--output-schema` | 최종 결과 JSON Schema 지정 |
| `--output-last-message` | 최종 응답을 파일로 저장 |

이 방식은 독립적인 Codex 실행으로 검토 작업을 수행합니다.

따라서 구현 에이전트와 동일한 대화 컨텍스트를 공유하지 않고 Git 변경 사항과 저장소 상태를 중심으로 검토하도록 구성할 수 있습니다.

다만 프로젝트의 AGENTS.md나 Codex 설정은 함께 적용될 수 있으므로, 완전히 아무런 공통 지침이 없는 상태를 의미하지는 않습니다.

`codex exec`는 CI나 스크립트에서 사용하도록 제공되는 비대화형 실행 기능이며, JSON Schema 기반 구조화 출력도 지원합니다.

#### 3. 검토 자동화 스크립트 작성

`scripts/review-gate.sh`

```bash
#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(git rev-parse --show-toplevel)"

cd "$ROOT_DIR"

BASE_REF="${1:-origin/main}"

SCHEMA_FILE="$ROOT_DIR/.codex/review-schema.json"

OUTPUT_DIR="$ROOT_DIR/build/codex-review"

REPORT_FILE="$OUTPUT_DIR/review-result.json"

mkdir -p "$OUTPUT_DIR"

echo "[INFO] Starting independent code review"

echo "[INFO] Base reference: $BASE_REF"

if ! git rev-parse --verify "$BASE_REF" > /dev/null 2>&1; then
    echo "[ERROR] Base reference not found: $BASE_REF"
    exit 2
fi

codex exec \
    --sandbox read-only \
    --output-schema "$SCHEMA_FILE" \
    --output-last-message "$REPORT_FILE" \
    "
    You are an independent senior backend reviewer.

    Review the current branch against $BASE_REF.

    Inspect the actual changes using Git.

    Focus on:
    - Functional correctness
    - Concurrency
    - Transaction boundaries
    - Data consistency
    - Security
    - API compatibility
    - Missing tests

    Do not modify files.

    Do not report speculative issues as confirmed bugs.

    Set status to needs_context if the review cannot
    be completed with the available repository evidence.

    Set status to complete only after examining
    the intended changes and relevant surrounding code.

    For findings without an exact line number, use line 0
    and explain the limitation in evidence.

    Return only the JSON result required by the schema.
    "

echo "[INFO] Review completed"

python3 \
    "$ROOT_DIR/scripts/check-review.py" \
    "$REPORT_FILE"
```

이 스크립트는 다음 순서로 동작합니다.

1. Git 저장소의 최상위 경로를 확인합니다.
2. 비교 대상 브랜치를 확인합니다.
3. 리뷰 결과 저장 디렉터리를 생성합니다.
4. Codex를 읽기 전용 모드로 실행합니다.
5. 변경 사항을 검토하도록 요청합니다.
6. 구조화된 결과를 저장합니다.
7. 별도의 Python 프로그램으로 결과를 검사합니다.

이 예제는 현재 브랜치의 커밋된 변경 사항을 기준 브랜치와 비교하는 용도입니다.

커밋되지 않은 작업까지 검토하려면 리뷰 프롬프트에 Working Tree 검사를 추가하거나, 별도로 `codex review --uncommitted`를 실행해야 합니다.

또한 CI에서 사용하는 Git Checkout에는 비교 대상 브랜치의 커밋 이력이 존재해야 합니다.

#### 4. 리뷰 결과 검사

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
        print("[ERROR] Usage: check-review.py <report.json>")
        return 2

    report_path = Path(sys.argv[1])

    if not report_path.is_file():
        print("[ERROR] Review report not found")
        return 2

    try:
        report = json.loads(
            report_path.read_text(encoding="utf-8")
        )
    except (OSError, json.JSONDecodeError) as exc:
        print(f"[ERROR] Invalid review report: {exc}")
        return 2

    status = report.get("status")

    if status != "complete":
        print("[FAIL] Review is incomplete")
        return 1

    findings = report.get("findings", [])

    if not isinstance(findings, list):
        print("[ERROR] Invalid findings format")
        return 2

    blocking_findings = [
        finding
        for finding in findings
        if finding.get("severity") in BLOCKING_SEVERITIES
    ]

    print(f"[INFO] Total findings: {len(findings)}")

    print(
        f"[INFO] Blocking findings: "
        f"{len(blocking_findings)}"
    )

    for finding in blocking_findings:
        severity = finding.get("severity", "unknown")
        file_path = finding.get("file", "unknown")
        line = finding.get("line", 0)
        problem = finding.get("problem", "")

        print(
            f"[{severity.upper()}] "
            f"{file_path}:{line} - {problem}"
        )

    if blocking_findings:
        print("[FAIL] Review gate rejected the change")
        return 1

    print("[PASS] No blocking findings reported")
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

이 프로그램에서는 다음 두 가지 기준을 적용합니다.

**검토가 완료되지 않은 경우**

```python
if status != "complete":
    return 1
```

검토에 필요한 정보가 부족하거나 리뷰 자체가 완료되지 않았다면 다음 단계로 진행하지 않습니다.

**심각도가 높은 문제가 발견된 경우**

```python
BLOCKING_SEVERITIES = {
    "critical",
    "high"
}
```

Critical 또는 High 문제가 보고되면 검증 단계가 실패하도록 처리합니다.

이 방식은 AI의 판단을 기반으로 하는 자동화된 품질 게이트입니다.

그러나 중요한 한계가 있습니다.

AI가 실제 결함을 발견하지 못했거나 심각도를 잘못 평가할 수 있습니다.

따라서 **리뷰 결과에 High 이상의 문제가 없다는 사실이 코드의 안전성을 증명하지는 않습니다.**

반대로 AI가 잘못된 문제를 보고하면 정상적인 변경이 차단될 수도 있습니다.

이러한 이유로 실제 운영 환경에서는 AI 리뷰를 테스트, 정적 분석, 보안 검사, 사람의 승인 절차와 함께 사용하는 것이 좋습니다.

#### 5. 실행 방법

먼저 스크립트에 실행 권한을 부여합니다.

```bash
chmod +x scripts/review-gate.sh
```

변경 사항을 검토합니다.

```bash
./scripts/review-gate.sh origin/main
```

검토 결과는 다음 위치에 저장됩니다.

```text
build/codex-review/review-result.json
```

예를 들어 다음과 같은 결과가 생성될 수 있습니다.

```json
{
  "status": "complete",
  "summary": "Coupon usage concurrency review completed.",
  "findings": [
    {
      "severity": "high",
      "file": "src/main/java/com/example/coupon/CouponService.java",
      "line": 25,
      "problem": "Concurrent coupon usage is not prevented.",
      "evidence": "The service checks the coupon status before updating it without a concurrency control strategy.",
      "recommendation": "Use optimistic locking, pessimistic locking, or a conditional update."
    }
  ]
}
```

이 결과를 검사하면 다음과 같은 출력이 발생할 수 있습니다.

```text
[INFO] Total findings: 1
[INFO] Blocking findings: 1

[HIGH] CouponService.java:25 - Concurrent coupon usage is not prevented.

[FAIL] Review gate rejected the change
```

이는 설명을 위한 예상 출력이며, 실제 검토 결과가 아닙니다.

이 예제의 핵심은 AI가 문제를 보고했다는 사실 자체가 아닙니다.

**AI의 검토 결과를 구조화하고, 별도의 프로그램이 결과를 해석하여 다음 작업의 진행 여부를 판단하도록 만든다는 점**입니다.

---

### 하네스와 CI/CD 통합

실무에서는 AI가 작성한 코드를 최종적으로 CI 환경에서 다시 검증해야 합니다.

예를 들어 다음과 같은 흐름을 구성할 수 있습니다.

```mermaid
flowchart TD
    A["개발 요청"] --> B["Codex Main Agent"]

    B --> C["Implementation Agent"]

    C --> D["코드 및 테스트 작성"]

    D --> E["Independent Reviewer"]
    D --> F["Test Auditor"]

    E --> G["검토 결과 통합"]
    F --> G

    G --> H["문제 수정"]

    H --> I["Git 변경 사항 확정"]

    I --> J["CI Pipeline"]

    J --> K["Compile"]
    K --> L["Unit Test"]
    L --> M["Integration Test"]
    M --> N["Static Analysis"]
    N --> O["Independent Review Gate"]

    O --> P{"모든 검증 통과?"}

    P -->|No| Q["수정 요청"]
    Q --> C

    P -->|Yes| R["사람의 최종 승인"]

    R --> S["Merge"]
```

이 구조에서는 여러 검증 계층이 존재합니다.

**1차 검증**

구현 에이전트가 기능을 개발하고 테스트합니다.

**2차 검증**

독립 리뷰어가 구현의 정확성을 분석합니다.

**3차 검증**

테스트 검증 에이전트가 누락된 시나리오를 찾습니다.

**4차 검증**

CI에서 실제 컴파일, 테스트, 정적 분석을 수행합니다.

**5차 검증**

독립적인 AI 리뷰 프로세스에서 변경 사항을 다시 검토합니다.

**최종 승인**

조직의 브랜치 보호 및 코드 리뷰 정책에 따라 변경 사항을 반영합니다.

이렇게 구성하면 AI 에이전트가 개발 생산성을 높이는 역할을 담당하면서도 실제 변경에 대한 최종 통제권을 유지할 수 있습니다.

다만 모든 변경에 동일한 수준의 검증을 적용할 필요는 없습니다.

단순한 문서 수정과 결제 정산 로직 변경은 위험 수준이 다르기 때문입니다.

---

### 실무에서의 활용 - 하네스 고도화 아이디어

독립 리뷰어를 실제 개발 조직에 적용할 때는 모든 프로젝트에 동일한 리뷰어를 사용하는 것보다 도메인과 변경 위험도에 맞춰 전문화하는 것이 효과적입니다.

다음은 Java/Spring Boot 백엔드 프로젝트에 적용할 수 있는 확장 방향입니다.

#### 1. 결제 정합성 전문 리뷰어

결제 시스템에서는 단순한 코드 오류보다 거래 정합성을 위협하는 문제가 더 중요할 수 있습니다.

예를 들어 결제 승인 API가 네트워크 타임아웃으로 실패했다고 가정하겠습니다.

클라이언트는 응답을 받지 못했지만 PG사에서는 결제가 승인되었을 수 있습니다.

이때 동일한 결제 요청을 재시도하면 중복 결제가 발생할 가능성이 있습니다.

따라서 결제 전문 리뷰어는 다음 항목을 검증하도록 구성할 수 있습니다.

- 멱등성 키 적용 여부
- 승인 결과가 불확실한 상황의 처리
- 중복 Webhook 수신
- 결제 승인과 DB 저장의 정합성
- 취소 및 환불 시 상태 전이
- 외부 시스템 장애 발생 시 복구 절차

특히 외부 PG사에서 성공한 거래와 내부 데이터베이스의 거래 상태가 불일치하는 상황을 적극적으로 탐색하도록 하는 것이 중요합니다.

이러한 검토는 일반적인 정적 코드 분석만으로 발견하기 어려운 비즈니스 오류를 찾는 데 도움이 됩니다.

#### 2. 데이터베이스 트랜잭션 전문 리뷰어

트랜잭션 관련 문제는 정상적인 테스트 환경에서는 발견되지 않을 수 있습니다.

예를 들어 `@Transactional`이 적용되어 있더라도 같은 클래스 내부의 메서드 호출이나 예외 처리 방식에 따라 예상과 다른 결과가 발생할 수 있습니다.

트랜잭션 리뷰어는 다음 항목을 중심으로 검토하도록 구성합니다.

- 트랜잭션 시작 및 종료 위치
- Spring 프록시를 통한 호출 여부
- Checked Exception과 롤백 정책
- 트랜잭션 전파 속성
- 격리 수준과 동시성 제어
- 외부 API 호출을 포함한 트랜잭션
- 트랜잭션 내부 장시간 작업

예를 들어 DB 트랜잭션을 시작한 뒤 외부 결제 API를 호출하는 코드를 발견하면, 리뷰어는 외부 요청 지연이 DB 커넥션 점유 시간에 어떤 영향을 미치는지 분석할 수 있습니다.

이처럼 단순한 기능 오류뿐 아니라 운영 환경에서 발생할 수 있는 성능 문제까지 검토 범위를 확장할 수 있습니다.

#### 3. JPA 영속성 컨텍스트 전문 리뷰어

JPA 기반 프로젝트에서는 SQL만 확인하는 것으로 충분하지 않을 수 있습니다.

엔티티 상태 변경, 지연 로딩, 영속성 컨텍스트, Flush 시점에 따라 실제 데이터베이스 동작이 달라질 수 있기 때문입니다.

예를 들어 JPQL 벌크 UPDATE를 수행한 뒤 같은 트랜잭션에서 기존 엔티티를 다시 사용하는 상황을 검토할 수 있습니다.

또한 다음 항목을 확인하도록 구성할 수 있습니다.

- N+1 쿼리 발생 가능성
- Fetch Join 사용의 적절성
- 페이징과 컬렉션 Fetch Join
- Dirty Checking 동작
- 영속성 컨텍스트와 벌크 연산의 충돌
- 엔티티 그래프 변경의 영향
- 낙관적 락 버전 관리

이러한 전문 리뷰어는 코드 변경의 기능적 정확성뿐 아니라 데이터 접근 계층의 안정성을 높이는 데 도움이 됩니다.

#### 4. API 하위 호환성 리뷰어

운영 중인 서비스에서는 기존 API의 하위 호환성이 매우 중요합니다.

예를 들어 응답 DTO에서 특정 필드를 삭제하거나 필드명을 변경하면 기존 클라이언트가 정상적으로 동작하지 않을 수 있습니다.

이때 API 호환성 리뷰어는 변경된 Controller, DTO, 직렬화 설정을 분석하도록 구성할 수 있습니다.

특히 다음 사항을 검토할 수 있습니다.

- API 응답 필드 삭제 및 변경
- 필수 요청 파라미터 추가
- HTTP 상태 코드 변경
- 예외 응답 구조 변경
- Enum 값 변경
- Null 허용 여부 변경
- 기존 클라이언트와의 호환성

이러한 검토는 여러 클라이언트가 동일한 API를 사용하는 서비스에서 특히 중요합니다.

다만 실제 호환성 보장은 리뷰어의 판단뿐 아니라 OpenAPI 스키마 비교나 Contract Test 등을 함께 사용해야 합니다.

#### 5. 보안 전문 리뷰어

보안 리뷰어는 기능 동작보다 공격 가능한 경로와 권한 통제에 집중합니다.

Spring Security를 사용하는 프로젝트라면 다음 항목을 검토하도록 구성할 수 있습니다.

- 인증되지 않은 요청의 접근 가능성
- 사용자 간 데이터 접근 권한
- 관리자 API 접근 제어
- JWT 검증 및 만료 처리
- 민감정보 로그 출력
- 외부 입력 검증
- SQL Injection 가능성
- SSRF 및 파일 접근 위험

예를 들어 사용자가 자신의 주문 정보만 조회해야 하는 API에서 단순히 주문 ID만으로 데이터를 조회한다면, 다른 사용자의 주문 정보에 접근할 가능성이 있습니다.

이러한 문제는 코드가 정상 동작하더라도 심각한 보안 취약점이 될 수 있습니다.

따라서 보안 리뷰어는 기능 요구사항을 충족하는지보다 해당 기능이 허용되지 않은 사용자에게도 동작할 수 있는지를 확인해야 합니다.

#### 6. 동시성 및 멱등성 전문 리뷰어

동시성 문제는 결제나 쿠폰뿐 아니라 포인트, 재고, 예약 시스템에서도 자주 발생합니다.

동시성 전문 리뷰어는 다음과 같은 불변식을 중심으로 검토할 수 있습니다.

```text
재고는 0보다 작아질 수 없다.

하나의 쿠폰은 한 번만 사용될 수 있다.

동일한 결제 요청은 중복 승인되어서는 안 된다.

동일한 예약 슬롯은 정해진 수량 이상 예약될 수 없다.
```

이러한 불변식을 먼저 정의하고, 각 불변식이 어떤 동시 실행 조건에서 깨질 수 있는지 분석하도록 합니다.

특히 멱등성과 동시성 제어를 구분하는 것이 중요합니다.

멱등성은 동일한 논리적 요청이 반복되더라도 결과가 중복 적용되지 않도록 하는 성질입니다.

반면 동시성 제어는 여러 작업이 동시에 실행되는 상황에서 데이터의 정합성을 유지하기 위한 방법입니다.

두 개념은 관련이 있지만 완전히 동일하지 않으므로 각각 검토해야 합니다.

#### 7. 메시지 처리 및 이벤트 정합성 리뷰어

Kafka, RabbitMQ, Azure Service Bus 등 메시징 시스템을 사용하는 프로젝트에서는 중복 메시지 처리와 장애 복구가 중요한 검토 대상입니다.

예를 들어 Webhook을 수신한 뒤 메시지 큐에 이벤트를 발행하는 구조를 생각해 볼 수 있습니다.

DB에는 결제 상태가 정상적으로 저장되었지만 메시지 발행에 실패했다면 후속 서비스에 변경 사항이 전달되지 않을 수 있습니다.

반대로 메시지가 중복 전달되면 동일한 후속 작업이 여러 번 수행될 가능성이 있습니다.

따라서 다음 항목을 검토하도록 구성할 수 있습니다.

- 중복 메시지 소비
- 메시지 처리 멱등성
- 재시도 정책
- DLQ 처리
- DB 변경과 이벤트 발행의 정합성
- Transactional Outbox 적용 필요성
- 메시지 순서 보장 가정
- 장애 복구 시 데이터 재처리

이러한 검토는 분산 시스템에서 단일 서비스의 코드만으로는 발견하기 어려운 오류를 탐색하는 데 유용합니다.

#### 8. 배치 처리 전문 리뷰어

Spring Batch를 사용하는 시스템에서는 대용량 처리와 재시작 안정성이 중요합니다.

배치 전문 리뷰어는 단순히 Job이 정상 실행되는지뿐 아니라, 중간 실패 후 재실행했을 때 결과가 일관되게 유지되는지 확인하도록 구성할 수 있습니다.

예를 들어 정산 배치가 10만 건 중 7만 건을 처리한 상태에서 실패했다면 다음 실행에서 어떤 데이터부터 처리해야 하는지 명확해야 합니다.

이를 위해 다음 항목을 검토합니다.

- JobInstance와 JobExecution 관리
- 재시작 가능 여부
- Reader 상태 저장
- Chunk 트랜잭션 범위
- Skip 및 Retry 정책
- 중복 데이터 저장 가능성
- 병렬 처리 시 데이터 정합성
- 정산 결과의 재현 가능성

특히 정산 배치에서는 처리 속도뿐 아니라 동일한 입력으로 재실행했을 때 결과가 일관되게 유지되는지가 매우 중요합니다.

#### 9. 성능 회귀 전문 리뷰어

기능적으로 정상 동작하는 코드라도 성능 문제가 발생할 수 있습니다.

예를 들어 기존에는 단일 SQL로 처리하던 조회 로직이 변경 후 반복적인 데이터베이스 조회를 수행한다면 응답 시간이 크게 증가할 수 있습니다.

성능 리뷰어는 다음과 같은 변화를 검토하도록 구성할 수 있습니다.

- SQL 실행 횟수 증가
- 인덱스 사용 가능성
- 불필요한 전체 테이블 조회
- 반복문 내부 외부 API 호출
- 대용량 데이터의 메모리 적재
- 캐시 적용 및 무효화 전략
- Thread Pool 사용
- DB Connection Pool 점유 시간

다만 코드만으로 실제 성능 저하를 확정하기는 어렵습니다.

따라서 리뷰어는 성능 문제가 발생할 가능성이 있는 부분을 식별하고, 실제 성능 측정이나 실행 계획 분석이 필요한 지점을 제시하는 역할을 담당하도록 하는 것이 적절합니다.

#### 10. 테스트 신뢰성 전문 리뷰어

테스트가 통과한다고 해서 모든 경우에 코드가 올바르다는 의미는 아닙니다.

특히 잘못 작성된 테스트는 결함이 있는 코드도 정상으로 판단할 수 있습니다.

테스트 전문 리뷰어는 다음과 같은 질문을 중심으로 검토하도록 구성할 수 있습니다.

```text
이 테스트는 실제 비즈니스 요구사항을 검증하는가?

Mock 객체의 동작만 검증하고 있는 것은 아닌가?

동시성 테스트가 실제 병렬 실행을 보장하는가?

예외 발생 시 데이터베이스 상태까지 검증하는가?

테스트 실행 순서에 따라 결과가 달라지는가?

테스트가 실패해야 하는 상황에서도 통과하지 않는가?
```

이러한 검토를 통해 테스트 개수를 늘리는 것보다 검증의 정확성을 높이는 방향으로 개선할 수 있습니다.

또한 Mutation Testing을 도입하여 테스트가 코드의 의도적인 변형을 실제로 탐지하는지 확인하는 방법도 고려할 수 있습니다.

#### 11. 리뷰어 간 교차 검증

하나의 리뷰어만 사용하는 대신 서로 다른 관점을 가진 리뷰어를 병렬 실행할 수도 있습니다.

예를 들어 다음과 같은 구조입니다.

```mermaid
flowchart TD
    A["코드 변경"] --> B["Correctness Reviewer"]
    A --> C["Security Reviewer"]
    A --> D["Test Reviewer"]

    B --> E["결과 통합"]
    C --> E
    D --> E

    E --> F["중복 문제 제거"]
    F --> G["근거 및 심각도 검토"]
    G --> H["최종 리뷰 결과"]
```

각 리뷰어는 서로 다른 검토 기준을 사용합니다.

이렇게 하면 하나의 리뷰어가 특정 관점에 지나치게 집중하는 문제를 줄일 수 있습니다.

하지만 리뷰어의 수가 증가하면 토큰 사용량과 검토 시간이 증가합니다.

또한 여러 리뷰어가 같은 문제를 중복으로 보고하거나 서로 다른 심각도로 평가할 수도 있습니다.

따라서 검토 결과를 통합하는 과정에서 중복 제거와 근거 검증이 필요합니다.

#### 12. 위험도 기반 리뷰어 자동 선택

모든 코드 변경에 동일한 리뷰어를 실행하는 것은 비효율적일 수 있습니다.

따라서 변경된 파일과 도메인을 기준으로 검토 정책을 선택할 수 있습니다.

예를 들어 다음과 같습니다.

| 변경 대상 | 적용할 리뷰어 |
|---|---|
| Controller, DTO | API Compatibility Reviewer |
| Service | Correctness Reviewer |
| Repository | Database Reviewer |
| SecurityConfig | Security Reviewer |
| PaymentService | Payment Reviewer |
| SettlementBatch | Batch Reviewer |
| Test 코드 | Test Auditor |

이 방식은 변경 영향도에 따라 검증 비용을 최적화하는 방법입니다.

다만 파일 경로만으로 모든 위험을 판단해서는 안 됩니다.

예를 들어 Controller의 작은 변경이 인증 정책을 우회하거나, DTO의 필드 변경이 결제 정합성에 영향을 줄 수도 있습니다.

따라서 경로 기반 선택은 기본적인 분류 기준으로 사용하고, 변경 내용에 따라 추가 리뷰어를 실행할 수 있도록 구성하는 것이 좋습니다.

---

### 독립 리뷰어 설계 시 주의할 점

#### 1. 리뷰어의 독립성과 실행 권한을 구분해야 한다

Subagent가 별도의 컨텍스트에서 동작하더라도 부모 에이전트와 일부 설정을 공유할 수 있습니다.

따라서 중요한 검토에서는 단순히 별도 역할을 정의하는 것에 그치지 않고, 읽기 전용 실행 환경과 별도의 리뷰 프로세스를 고려해야 합니다.

특히 검증 결과를 신뢰하기 위해서는 리뷰어가 검토 중에 구현 코드를 직접 변경하지 않도록 하는 것이 좋습니다.

#### 2. 리뷰 결과가 없다는 것은 결함이 없다는 의미가 아니다

독립 리뷰어가 아무런 문제를 발견하지 못했다고 해서 코드에 결함이 없다는 사실이 증명되지는 않습니다.

리뷰어가 관련 실행 경로를 확인하지 못했거나, 필요한 환경 정보가 부족했을 수 있습니다.

따라서 리뷰 결과에는 검토 범위와 남아 있는 위험을 함께 기록하는 것이 좋습니다.

#### 3. 자동 검토와 결정적 검증을 구분해야 한다

AI 코드 리뷰는 확률적 판단을 포함합니다.

반면 컴파일, 테스트 실행, 정적 분석, 스키마 검증 등은 명확한 실행 결과를 제공합니다.

예를 들어 다음 두 문장은 다릅니다.

```text
리뷰어가 동시성 문제가 없다고 판단했다.
```

```text
동시성 테스트를 실행했으며 정의된 검증 조건을 통과했다.
```

첫 번째는 리뷰어의 판단 결과입니다.

두 번째는 특정 테스트가 실제로 수행된 결과입니다.

둘 다 가치가 있지만 서로 대체할 수는 없습니다.

#### 4. 검증 규칙 자체도 보호해야 한다

AI가 검증 스크립트나 Hook 파일을 자유롭게 수정할 수 있다면 검증 체계의 신뢰성이 약해질 수 있습니다.

따라서 중요한 검증 로직은 보호된 저장소나 관리자 관리 환경에서 실행하는 것이 적절합니다.

특히 CI에서 사용되는 검증 스크립트는 검토 대상 코드와 독립된 신뢰 경계를 갖도록 구성하는 것이 바람직합니다.

#### 5. 리뷰 비용과 검토 범위를 관리해야 한다

코드 변경이 발생할 때마다 모든 전문 리뷰어를 실행하면 비용이 크게 증가할 수 있습니다.

따라서 변경 위험도에 따라 검토 수준을 구분해야 합니다.

예를 들어 단순한 문서 수정에는 일반적인 검증만 적용하고, 결제 승인이나 정산 로직 변경에는 추가적인 도메인 리뷰를 적용하는 방식이 효과적입니다.

---

### 전체 아키텍처

지금까지 구성한 하네스를 하나의 아키텍처로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 요청"]

    A --> B["Codex Main Agent"]

    C["AGENTS.md"]
    D["Skills"]
    E["Sandbox / Rules / Hooks"]

    C --> B
    D --> B
    E --> B

    B --> F["Implementation Agent"]

    F --> G["코드 및 테스트 작성"]

    G --> H["Independent Reviewer"]
    G --> I["Test Auditor"]

    H --> J["리뷰 결과 통합"]
    I --> J

    J --> K{"수정 필요?"}

    K -->|Yes| F
    K -->|No| L["Git 변경 사항"]

    L --> M["CI Pipeline"]

    M --> N["Build / Test / Static Analysis"]

    N --> O["Independent Review Gate"]

    O --> P{"검증 통과?"}

    P -->|No| Q["수정 요청"]
    Q --> F

    P -->|Yes| R["최종 승인 및 Merge"]
```

이 아키텍처에서는 각 구성 요소가 명확한 책임을 가집니다.

| 계층 | 구성 요소 | 책임 |
|---|---|---|
| 지침 계층 | AGENTS.md | 프로젝트 개발 규칙 정의 |
| 절차 계층 | Skills | 재사용 가능한 작업 절차 |
| 실행 계층 | Implementation Agent | 코드 구현 |
| 검토 계층 | Independent Reviewer | 코드 결함 검토 |
| 테스트 검토 계층 | Test Auditor | 테스트 품질 검토 |
| 실행 통제 계층 | Sandbox, Rules, Hooks | 권한 및 실행 정책 |
| 자동화 계층 | CLI Scripts | 리뷰 실행 및 결과 수집 |
| 품질 보증 계층 | CI/CD | 실제 빌드와 테스트 검증 |
| 승인 계층 | 개발자 및 저장소 정책 | 최종 변경 통제 |

이렇게 구성하면 AI 에이전트를 단순히 코드 작성에 사용하는 것을 넘어, 개발 프로세스의 여러 단계를 자동화하는 시스템으로 활용할 수 있습니다.

핵심은 AI의 작업 범위를 계속 확장하는 것이 아니라, **구현과 검토, 실행과 승인, AI의 판단과 실제 검증을 명확하게 분리하는 것**입니다.

---

### 정리

AI 코딩 에이전트가 발전하면서 단순한 코드 생성보다 중요한 것은 생성된 결과를 얼마나 신뢰할 수 있는지가 되고 있습니다.

하나의 AI 에이전트가 요구사항 분석부터 구현, 테스트, 최종 검토까지 모두 수행하는 방식은 간편하지만 검증의 독립성이 부족해질 수 있습니다.

이를 보완하기 위해 독립 리뷰어를 구성할 수 있습니다.

독립 리뷰어는 구현 에이전트와 별도의 역할과 컨텍스트에서 코드의 정확성, 동시성, 트랜잭션, 보안, 성능, 테스트 누락 등을 검토합니다.

Codex에서는 Subagent와 사용자 정의 Agent를 활용하여 이러한 역할 분리를 구현할 수 있습니다.

또한 AGENTS.md와 Skills를 통해 개발 규칙과 절차를 정의하고, Sandbox, Rules, Hooks를 통해 실행 환경과 작업 흐름을 통제할 수 있습니다.

여기에 `codex exec`, JSON Schema, 검증 스크립트, CI/CD를 결합하면 리뷰 결과를 구조화하고 후속 작업에 반영하는 자동화 구조를 만들 수 있습니다.

다만 AI 리뷰는 실제 테스트나 정적 분석, 사람의 최종 승인을 완전히 대체하지 않습니다.

따라서 실무에서는 AI를 추가적인 검토 수단으로 활용하면서, 중요한 변경 사항에 대해서는 결정적인 검증과 명시적인 승인 절차를 유지해야 합니다.

결국 잘 설계된 AI 개발 하네스는 코드를 빠르게 작성하는 시스템이 아닙니다.

**코드를 작성하는 과정과 검증하는 과정을 분리하고, 발견된 문제를 반복적으로 개선하며, 검증 가능한 근거를 바탕으로 변경 사항을 반영하는 개발 자동화 시스템입니다.**

#### 한 줄 요약

독립 리뷰어와 하네스 통합은 구현 에이전트, 검토 에이전트, 테스트 검증, 실행 정책, CI/CD를 하나의 워크플로로 연결하여 AI가 생성한 코드의 품질과 안정성을 체계적으로 검증하는 구조입니다.
