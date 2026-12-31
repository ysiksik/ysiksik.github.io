---
layout: post
title: '유저 구매 과정 개선 - Stripe 결제 수단 추가'
bigtitle: '유저 구매 과정 개선 - Stripe 결제 수단 추가'
subtitle: Stripe Checkout · Webhook · Redis 상태 관리 기반 다중 결제 수단 구독 확장 (Java · Kotlin)
date: '2025-02-28 00:00:01 +0900'
categories:
- logistics
comments: true
---

* toc
{:toc}

### 프로젝트 개요

기존 물류 SaaS는 PayPal 단독 결제만 지원해 일부 글로벌 시장에서 결제 옵션이 제한되는 문제가 있었습니다. 이를 해소하기 위해 **기존 PayPal 구독 정책(월간·연간 플랜, 업그레이드/다운그레이드, 해지, 결제 실패 재시도)과의 일관성을 유지하면서 Stripe Subscriptions API 기반 구독 결제 수단을 추가**했습니다.

`Java`와 `Kotlin` 기반 Spring Boot 백엔드에서 **Stripe Checkout 세션 생성·사전 검증, `Redis` 기반 결제 진행 상태 추적, 프론트 콜백(`Success URL`)과 `Stripe Webhook` 이중 동기화, `Azure Service Bus` 기반 멤버십 연계, 내부 Billing/Order ID 매핑 및 정산 연동**까지 전 구간을 구현했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2025.02.01 ~ 2025.03.13 |
| 팀 구성 | 백엔드 2명, 프론트엔드 2명, 기획 1명, 디자인 1명, QA 1명 (총 7명) |
| 담당 범위 | Stripe Checkout 세션 생성·조회·취소 API, 구독 생성/변경/해지 처리, Stripe Webhook 상태 동기화, `Redis` 결제 세션 상태 관리, 내부 Billing/Order ID 매핑 및 정산·Slack/메일 알림 연동 |
| 기술 스택 | Java, Kotlin, Spring Boot, Spring Security, JWT, Stripe Subscriptions API, MSSQL, Redis, Azure Service Bus, Slack API |
| 배포 및 운영 | Azure DevOps |

### PayPal 단일 구조에서 Stripe 확장 시 고려한 설계 포인트

기존 PayPal 구독과 동일한 사용자 경험·정산 기준을 유지하기 위해 결제 수단 추가 단계에서 다음 네 가지를 핵심 축으로 맞췄습니다.

| 설계 영역 | 적용 방식 | 의도 및 효과 |
| --- | --- | --- |
| 결제 진입 및 세션 관리 | 사전 유효성 검사(Stripe 기존 결제 + 내부 구독 상태) 후 `Stripe Checkout` 세션 생성, 진행 상태를 `Redis`에 저장 | 중복 결제 진입 차단 및 결제 진행 중 컨텍스트 공유 |
| 비동기 완료 보완 | 프론트 `Success URL` 콜백 외에 `Checkout 완료 Webhook` 경로를 별도 구축하고 `Redis` 상태·Stripe 메타데이터 결합 | 콜백 누락·비동기 이벤트 상황에도 구독 생성 및 상태 동기화 보완 |
| 결제 수단 간 ID 표준화 | `Stripe Subscription ID → 내부 Billing ID`, `Stripe 결제 ID ↔ 내부 Order ID` 매핑 | `My Plan & Credit` 페이지 및 내부 정산 시스템에서 PayPal·Stripe 통합 조회 |
| 장애·실패 관측성 | 구독 조회/생성 실패, 1~3차 정기 결제 실패, 최종 `CANCEL` 전환 시 `Slack` 및 메일 알림 자동 발행 | 운영·CX 팀의 결제 이상 즉시 인지 및 고객 재결제 유도 |

### 핵심 구독 생명주기 및 아키텍처

#### 1. 구독 생성 흐름 (사전 검증 → Checkout 세션 → 콜백 완료)

결제 세션 생성 전 `Payment API`(Stripe 결제 내역 조회)와 `Membership API`(내부 구독 상태 검증)를 순차 검증하고, 통과한 요청만 `Redis`에 진행 상태를 기록한 뒤 Stripe Checkout으로 넘깁니다.

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant PayAPI as Payment API
    participant Stripe as Stripe API
    participant Member as Membership API
    participant Redis as Redis (세션 상태)
    participant Notify as 알림 센터 / Slack

    Front->>SaaS: Checkout 세션 생성 요청
    SaaS->>PayAPI: 기존 결제 유효성 검사
    PayAPI->>Stripe: Stripe 결제 내역 조회
    Stripe-->>PayAPI: 결제 내역 응답

    alt 결제 유효성 검사 실패 (기존 결제 존재 등)
        PayAPI-->>Front: 에러 응답 (진입 차단)
    else 결제 유효성 통과
        SaaS->>Member: 내부 구독 유효성 검사
        alt 구독 유효성 검사 실패 (기존 구독 존재)
            Member-->>Front: 에러 응답 (진입 차단)
        else 구독 유효성 통과
            Member->>Redis: 결제 진행 상태 저장
            SaaS->>PayAPI: Checkout 세션 생성 요청
            PayAPI->>Stripe: Stripe Checkout 세션 생성
            Stripe-->>PayAPI: 세션 정보 응답
            PayAPI->>Redis: 세션 진행 상태 업데이트
            PayAPI-->>Front: 세션 URL 반환

            Front->>Stripe: Stripe Checkout 결제 진행
            alt Stripe 결제 취소/실패 (Cancel URL)
                Stripe-->>Front: 실패/취소 페이지 이동
            else Stripe 결제 성공 (Success URL)
                Stripe-->>Front: 결제 성공 리턴
                Front->>SaaS: 구독 생성 요청
                SaaS->>PayAPI: 구독 결제 정보 생성 요청
                PayAPI->>Redis: 상태 업데이트
                PayAPI-->>Notify: 구독 시작 메일 · Slack 알림 (비동기)
                SaaS->>Member: 내부 구독 생성 요청
                Member->>Redis: 결제 진행 상태 삭제
                Member-->>Front: 구독 생성 완료 (실패 시 Slack 알림 · 대기 화면)
            end
        end
    end
```

#### 2. 구독 변경 흐름 (신규 Checkout 생성 → 기존 Stripe 구독 취소 → 내부 전환)

플랜 변경(월간↔연간, 업그레이드/다운그레이드) 시에는 기존 구독 존재 여부를 먼저 검증한 뒤 변경용 Checkout 세션을 생성하고, 결제가 완료되면 **기존 Stripe 구독을 취소하면서 내부 결제·구독 정보를 신규 플랜으로 전환**합니다.

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant PayAPI as Payment API
    participant Stripe as Stripe API
    participant Member as Membership API
    participant Redis as Redis (세션 상태)
    participant Notify as 알림 센터 / Slack

    Front->>SaaS: 구독 변경 세션 생성 요청
    SaaS->>PayAPI: 결제 유효성 검사 (Stripe 조회)
    SaaS->>Member: 기존 구독 존재 여부 검증 -> Redis 진행 상태 저장
    SaaS->>PayAPI: 변경용 Stripe Checkout 세션 생성 -> Redis 상태 갱신
    PayAPI-->>Front: 세션 URL 반환

    Front->>Stripe: 변경 플랜 결제 진행
    alt 결제 성공 (Success URL)
        Stripe-->>Front: 결제 성공 리턴
        Front->>SaaS: 구독 변경 완료 요청
        SaaS->>PayAPI: 구독 결제 정보 변경 요청
        PayAPI->>Stripe: 기존 Stripe 구독 취소 요청
        Stripe-->>PayAPI: 기존 구독 취소 완료
        PayAPI->>Redis: 상태 업데이트
        PayAPI-->>Notify: 구독 변경 메일 · Slack 알림 (비동기)
        SaaS->>Member: 내부 구독 정보 변경 반영 및 Redis 상태 삭제
        Member-->>Front: 구독 변경 완료 응답 (실패 시 Slack 알림)
    else 결제 취소/실패 (Cancel URL)
        Stripe-->>Front: 실패 페이지 이동
    end
```

#### 3. 구독 해지 흐름

사용자가 구독 해지를 요청하면 `Payment API`가 Stripe 구독을 즉시 취소하고 내부 결제 정보를 정리한 뒤, `Membership API`에서 현재 구독 만료일 기준으로 해지 상태를 확정합니다.

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant PayAPI as Payment API
    participant Stripe as Stripe API
    participant Member as Membership API

    Front->>SaaS: 구독 해지 요청
    SaaS->>PayAPI: 구독 해지 요청
    PayAPI->>Stripe: Stripe 구독 취소 요청
    Stripe-->>PayAPI: 구독 취소 완료 응답
    PayAPI-->>SaaS: 결제 정보 정리 및 Stripe 구독 취소 완료 응답
    SaaS->>Member: 구독 해지 요청 (현재 구독 만료일 기준 반영)
    Member-->>SaaS: 구독 해지 완료 응답
    SaaS-->>Front: 구독 해지 완료 응답
```

#### 4. Stripe Webhook 기반 비동기 동기화 (Checkout 보완 · 정기 결제 · 실패 취소)

프론트 리다이렉트 이후 네트워크가 끊기거나 백그라운드 정기 결제가 실행될 때는 **Stripe Webhook**과 `Azure Service Bus`를 통해 `Payment API → Membership API` 간 상태를 비동기 동기화했습니다.

```mermaid
sequenceDiagram
    autonumber
    participant Stripe as Stripe Webhook
    participant PayAPI as Payment API
    participant Redis as Redis
    participant Bus as Azure Service Bus
    participant Member as Membership API
    participant Notify as 알림 센터 / Slack

    Note over Stripe,Notify: [경로 A] Checkout 성공 Webhook 기반 비동기 구독 생성
    Stripe->>PayAPI: Checkout 세션 성공 Webhook
    PayAPI->>Stripe: Stripe 구독 상세 · 메타데이터 조회
    alt 구독 정보 조회 실패
        PayAPI-->>Notify: 조회 실패 Slack 알림 (비동기)
        PayAPI-->>Stripe: 재시도 유도 실패 응답
    else 구독 정보 조회 성공
        PayAPI->>Redis: 세션 진행 상태 조회
        PayAPI->>PayAPI: 메타데이터 + 상태 정보로 구독 결제 정보 생성
        PayAPI-->>Notify: 구독 시작 메일 · Slack 알림 (비동기)
        PayAPI->>Bus: 구독 생성 메시지 발행
        Bus->>Member: 메시지 수신 및 내부 구독 생성 완료
    end

    Note over Stripe,Notify: [경로 B] 정기 결제 성공 · 실패(1~3차 -> CANCEL) Webhook
    Stripe->>PayAPI: 결제 성공 / 실패 / CANCEL Webhook
    alt 정기 결제 성공
        PayAPI->>PayAPI: 구독 결제 여부 검증 및 결제 내역 저장
        PayAPI-->>Notify: 결제 성공 메일 · Slack 알림 (비동기)
    else 결제 실패 (1차 -> 5일 후 2차 -> 5일 후 3차) 및 최종 CANCEL
        PayAPI-->>Notify: 결제 실패 · 취소 Slack 알림 (비동기)
        opt 최종 실패로 구독 CANCEL 전환
            PayAPI->>PayAPI: 구독 결제 정보 삭제
            PayAPI->>Bus: 구독 취소 메시지 발행
            Bus->>Member: 구독 만료일 업데이트 및 취소 처리
            PayAPI-->>Notify: 구독 취소 메일 발송 (비동기)
        end
    end
```

### Stripe 이벤트 · 상태별 처리 매트릭스

| 이벤트 / 단계 | 수신 경로 | 주요 처리 로직 | 연계 알림 · 후속 처리 |
| --- | --- | --- | --- |
| Checkout 세션 생성 | REST API | Stripe 결제 이력 + 내부 구독 유효성 검증, `Redis` 진행 상태 저장 | 세션 URL 반환 |
| Checkout 완료 (정상 복귀) | Success URL → REST API | Stripe 결제 정보 생성(변경 시 기존 구독 취소), 내부 구독 반영, `Redis` 삭제 | 구독 시작/변경 메일 · Slack 알림 |
| Checkout 완료 (비동기 보완) | Stripe Webhook | Stripe 구독 메타데이터 + `Redis` 상태 결합 후 결제 정보 저장 | `Azure Service Bus`로 `Membership API` 구독 생성 발행 |
| 정기 결제 성공 | Stripe Webhook | 구독 결제 여부 검증 후 결제 내역 저장 | 결제 성공 메일 · Slack 알림 |
| 정기 결제 실패 (1~3차) | Stripe Webhook | 5일 간격 재시도(2차·3차) 이벤트 기록 및 모니터링 | 회차별 실패 Slack 알림 |
| 최종 실패 (`CANCEL`) | Stripe Webhook | 구독 결제 정보 정리 및 내부 구독 취소 이벤트 발행 | `Azure Service Bus` → `Membership API` 만료일 갱신 · 취소 메일 |

### 주요 구현 성과

- 기존 PayPal 단독 결제 환경에 **Stripe Subscriptions 기반 월간·연간 구독 결제**를 추가해 글로벌 결제 선택지 확장
- `Stripe Subscription ID → Billing ID`, `Stripe 결제 ID ↔ Order ID` 매핑으로 `My Plan & Credit` 화면과 내부 정산 시스템의 결제 이력 통합
- 프론트 콜백과 `Stripe Webhook`·`Azure Service Bus`를 결합해 결제 성공·실패·해지 상태 동기화 및 `Slack` 실시간 모니터링 체계 구축

### 현재 관점에서 정리한 다중 PG 구독 설계 보완

아래 내용은 당시 구현을 완료한 실적이 아니라, **프론트 콜백과 Webhook이 공존하는 다중 PG 구독 시스템을 현재 백엔드 관점에서 고도화한다면 보완할 아키텍처 기준**입니다.

#### 1. `Success URL` 콜백과 `Webhook`의 동시 도착(Race Condition) 수렴

- **문제 인식:** 사용자가 Stripe Checkout을 완료하면 브라우저의 `Success URL` 요청과 서버 간 `Checkout Webhook`이 밀리초 단위로 동시에 도착할 수 있습니다. 이때 `Redis` 진행 상태를 기준으로 생성 여부를 판단하면 `Redis` 삭제 타이밍 경합으로 구독이 중복 생성되거나, 반대로 콜백 실패 후 `Redis` TTL이 만료되어 Webhook 처리 시 컨텍스트가 유실될 수 있습니다.
- **보완 설계:** `Redis`를 진실 원천으로 쓰지 않고 **DB의 Checkout 주문/세션 테이블(`stripe_checkout_session_id` UNIQUE 제약)**에 초기 메타데이터와 상태(`PENDING → COMPLETED / FAILED`)를 영속화하겠습니다. 콜백과 Webhook 모두 동일 세션 키에 대해 조건부 상태 전이(`WHERE status = 'PENDING'`)로 선점한 1건만 구독 생성과 알림 발행을 수행하도록 수렴시키고, 콜백이 먼저 도달하더라도 최종 결제 확정 권한은 서명 검증된 `Stripe Webhook`에 두겠습니다.

#### 2. 다중 PG(PayPal · Stripe) 공통 추상화 및 Webhook 보안·멱등 계층

- **공통 구독 도메인 분리:** PayPal과 Stripe는 세션 생성·구독 취소·Webhook 페이로드 규격이 다르지만 내부 구독 생명주기(생성·변경·해지·갱신·실패 취소)는 동일합니다. 외부 PG별 어댑터 계층에서 원천 이벤트를 공통 내부 도메인 이벤트로 정규화하고, `Stripe-Signature` 헤더 서명 검증과 `stripe_event_id` 고유 제약 기반 멱등 저장소를 공통 필터로 일원화하겠습니다.
- **구독 변경 시 부분 실패 보상:** 신규 Stripe 구독이 생성된 뒤 기존 Stripe 구독 취소가 실패하면 이중 과금 위험이 생깁니다. 변경 요청을 사가(Saga) 상태 테이블로 기록하고, 기존 구독 취소 실패 시 자동 재시도 큐와 운영자 수동 보정 알림을 분리해 이중 과금 노출 시간을 최소화하겠습니다.
