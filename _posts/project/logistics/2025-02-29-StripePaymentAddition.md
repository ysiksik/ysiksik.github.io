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

기존 PayPal 단독 결제 환경으로 인해 일부 글로벌 시장에서 결제 옵션이 제한되는 문제를 해결하기 위해, **Stripe Subscriptions API 기반 구독 결제 수단을 추가**했습니다. 기존 PayPal 구독 정책(월간·연간 플랜, 업그레이드/다운그레이드, 해지, 결제 실패 재시도)과의 일관성을 유지하면서 **Stripe Checkout 세션, `Redis` 기반 결제 진행 상태 관리, 프론트 콜백 + Stripe Webhook 이중 동기화, `Azure Service Bus` 이벤트 연계**를 `Java`·`Kotlin` 기반 Spring Boot 백엔드로 구현했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2025.02.01 ~ 2025.03.13 |
| 팀 구성 | 백엔드 2명, 프론트엔드 2명, 기획 1명, 디자인 1명, QA 1명 (총 7명) |
| 담당 범위 | Stripe Checkout 세션 생성·조회·취소 API, 구독 생성/변경/해지 처리, Stripe Webhook 동기화, `Redis` 결제 세션 상태 관리, 내부 Billing/Order ID 매핑 및 정산·알림 연동 |
| 기술 스택 | Java, Kotlin, Spring Boot, Spring Security, JWT, Stripe Subscriptions API, MSSQL, Redis, Azure Service Bus, Slack API |
| 배포 및 운영 | Azure DevOps |

### Stripe 구독 아키텍처 및 핵심 흐름

#### 1. Checkout 세션 검증 · `Redis` 상태 관리 · 구독 생성/변경 흐름

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant PayAPI as Payment API
    participant Stripe as Stripe API
    participant Member as Membership API
    participant Redis as Redis (진행 상태)
    participant Notify as 알림 센터 / Slack

    Front->>SaaS: Checkout 세션 생성 요청
    SaaS->>PayAPI: 기존 결제 내역 유효성 검사
    PayAPI->>Stripe: Stripe 결제 내역 조회
    Stripe-->>PayAPI: 조회 응답
    SaaS->>Member: 내부 구독 유효성 검사 (신규/변경 가능 여부)
    Member->>Redis: 결제 진행 상태 저장
    Member-->>SaaS: 유효성 검증 통과
    SaaS->>PayAPI: Stripe Checkout 세션 생성 요청
    PayAPI->>Stripe: Checkout 세션 생성
    Stripe-->>PayAPI: 세션 응답
    PayAPI->>Redis: 세션 진행 상태 업데이트
    PayAPI-->>Front: 세션 URL 반환

    Front->>Stripe: Stripe Checkout 결제 진행
    alt 결제 성공 (Success URL 리턴)
        Stripe-->>Front: 결제 성공 리턴
        Front->>SaaS: 구독 생성 / 변경 요청
        opt 구독 변경 시
            PayAPI->>Stripe: 기존 Stripe 구독 취소 요청
            Stripe-->>PayAPI: 취소 응답
        end
        SaaS->>PayAPI: 구독 결제 정보 저장 · Redis 상태 업데이트
        PayAPI-->>Notify: 구독 시작/변경 메일 및 Slack 알림 (비동기)
        SaaS->>Member: 내부 구독 생성/변경 반영 및 Redis 상태 삭제
        Member-->>Front: 완료 응답 (실패 시 Slack 알림 · 대기 안내)
    else 결제 취소/실패 (Cancel URL 리턴)
        Stripe-->>Front: 결제 실패/취소 리턴
    end
```

#### 2. Stripe Webhook 기반 비동기 구독 생성 · 결제 성공/실패 동기화

프론트엔드 리다이렉트(Success URL) 누락이나 비동기 정기 결제 갱신·실패 이벤트에 대응하기 위해 **Stripe Webhook**으로 구독 상태를 동기화했습니다.

```mermaid
sequenceDiagram
    autonumber
    participant Stripe as Stripe Webhook
    participant PayAPI as Payment API
    participant Redis as Redis
    participant Bus as Azure Service Bus
    participant Member as Membership API
    participant Notify as 알림 센터 / Slack

    Note over Stripe,Notify: Checkout 완료 Webhook (비동기 구독 생성 보완)
    Stripe->>PayAPI: Checkout 완료 Webhook 전송
    PayAPI->>Stripe: Stripe 구독 상세 · 메타데이터 조회
    Stripe-->>PayAPI: 구독 정보 응답 (실패 시 Slack 알림)
    PayAPI->>Redis: 결제 진행 상태 조회
    PayAPI->>PayAPI: 메타데이터 + 상태 정보로 구독 결제 정보 생성
    PayAPI-->>Notify: 구독 시작 메일 및 Slack 알림 (비동기)
    PayAPI->>Bus: 구독 생성 메시지 발행
    Bus->>Member: 구독 생성 메시지 수신 및 내부 구독 완료

    Note over Stripe,Notify: 정기 결제 성공 / 실패(5일 간격 2회 재시도 -> CANCEL)
    Stripe->>PayAPI: 결제 성공 / 실패 / CANCEL Webhook 전송
    alt 결제 성공
        PayAPI->>PayAPI: 결제 내역 저장
        PayAPI-->>Notify: 결제 성공 메일 및 Slack 알림 (비동기)
    else 결제 실패 (1~3차) 및 최종 CANCEL
        PayAPI-->>Notify: 실패 · 취소 Slack 알림 (비동기)
        opt 최종 실패로 CANCEL 전환 시
            PayAPI->>PayAPI: 구독 결제 정보 정리
            PayAPI->>Bus: 구독 취소 메시지 발행
            Bus->>Member: 구독 만료일 업데이트 및 취소 반영
            PayAPI-->>Notify: 구독 취소 메일 발송 (비동기)
        end
    end
```

### 주요 구현 내용

#### 1. Stripe Checkout 기반 구독 생성·변경·해지 연동

- **구독 생성·변경:** 사용자가 월간·연간 플랜을 선택하면 기존 결제·구독 유효성 검증 후 `Stripe Checkout` 세션을 생성했습니다. 플랜 변경 시에는 신규 구독 생성과 함께 기존 Stripe 구독을 해지하고 내부 구독 상태를 일관되게 전환했습니다.
- **구독 해지:** 사용자 해지 요청 시 `Payment API`에서 Stripe 구독 취소와 결제 정보 정리를 수행한 뒤 `Membership API`에 구독 만료일을 반영했습니다.

#### 2. `Redis` 진행 상태 관리 및 내부 ID 매핑·정산 연계

- **세션 진행 상태 추적:** 결제 세션 생성부터 구독 완료 전까지의 중간 상태를 `Redis`에 저장·갱신하고, 완료 시 정리함으로써 프론트 콜백과 Webhook 경로가 동일한 컨텍스트를 참조할 수 있게 구성했습니다.
- **ID 매핑 및 이력 투명성:** `Stripe Subscription ID`를 내부 `Billing ID`로 변환하고 Stripe 결제 ID와 내부 `Order ID`를 매핑해, 기존 PayPal 결제 내역과 함께 `My Plan & Credit` 페이지 및 내부 정산 시스템에서 통합 관리되도록 연동했습니다.

#### 3. Webhook 예외 대응 및 운영 관측

- Stripe 구독 조회 실패, 구독 생성 실패, 정기 결제 실패(1~3차 재시도 및 최종 취소) 이벤트를 감지해 `Slack` 운영 알림과 사용자 이메일 안내를 자동 발행했습니다.

### 현재 관점에서 정리한 다중 PG 구독 설계 보완

아래 내용은 당시 구현을 완료한 실적이 아니라, **프론트 콜백과 Webhook이 공존하는 다중 PG 구독 시스템을 현재 관점에서 고도화한다면 보완할 기준**입니다.

- **Success URL 콜백과 Webhook의 동시 도착(Race Condition) 수렴:** 사용자가 Checkout을 완료하면 프론트 `Success URL` 요청과 `Stripe Webhook`이 거의 동시에 도착해 `Redis` 상태 조회·삭제와 구독 생성이 경합할 수 있습니다. `Redis` 임시 상태에 의존하기보다 DB의 `(stripe_checkout_session_id)` 또는 `stripe_subscription_id` 고유 제약과 분산 락(또는 `UPSERT` 상태 전이)을 기준 원장으로 삼고, `Webhook`을 최종 진실 원천(Source of Truth)으로 설계해 이중 생성·상태 유실을 원천 차단하겠습니다.
- **다중 PG(PayPal · Stripe) 공통 추상화:** PayPal과 Stripe는 세션·구독·Webhook 이벤트 형식이 다르지만 내부 구독 생명주기(생성·변경·해지·갱신·실패 취소)는 동일합니다. 결제 수단별 어댑터와 공통 내부 이벤트 스키마로 경계를 분리하고, Stripe Webhook 서명(`Stripe-Signature`) 검증과 `event.id` 멱등 저장을 공통 필터로 일원화하겠습니다.
