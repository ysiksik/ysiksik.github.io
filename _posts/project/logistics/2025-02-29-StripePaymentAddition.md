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

`Java`와 `Kotlin` 기반 Spring Boot 백엔드에서 **Stripe Checkout 세션 생성·사전 검증, `Redis` 기반 결제 진행 상태 제어, 프론트 콜백(`Success URL`)과 서명 검증 기반 `Stripe Webhook` 이중 동기화, `Azure Service Bus` 기반 멤버십 연계, 내부 Billing/Order ID 매핑 및 정산 연동**까지 전 구간을 구현했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2025.02.01 ~ 2025.03.13 |
| 팀 구성 | 백엔드 2명, 프론트엔드 2명, 기획 1명, 디자인 1명, QA 1명 (총 7명) |
| 담당 범위 | Stripe Checkout 세션 생성·조회·취소 API, 구독 생성/변경/해지 처리, Stripe Webhook 서명 검증·중복 방지·상태 동기화, `Redis` 결제 세션 상태 제어, 내부 Billing/Order ID 매핑 및 정산·알림 연동 |
| 기술 스택 | Java, Kotlin, Spring Boot, Spring Security, JWT, Stripe Subscriptions API, MSSQL, Redis, Azure Service Bus, Slack API |
| 배포 및 운영 | Azure DevOps |

### PayPal 단일 구조에서 Stripe 확장 시 적용한 핵심 설계

기존 PayPal 구독과 동일한 사용자 경험·정산 기준을 유지하기 위해 결제 수단 추가 단계에서 다음 네 가지 축을 구현에 반영했습니다.

| 설계 영역 | 구현 내용 | 의도 및 효과 |
| --- | --- | --- |
| 결제 진입 및 세션 제어 | 사전 유효성 검사(Stripe 기존 결제 + 내부 구독 상태) 후 `Stripe Checkout` 세션 생성, 진행 상태를 `Redis`에 저장·추적 | 중복 결제 진입 차단 및 프론트 콜백·Webhook 간 진행 컨텍스트 공유 |
| Webhook 검증 및 이중 동기화 | `Stripe-Signature` 검증과 이벤트 중복 방지 위에 프론트 `Success URL` 콜백과 `Checkout 완료 Webhook` 이중 경로 구축 | 콜백 누락·비동기 이벤트 상황에도 구독 생성·정기 갱신 상태 일관성 확보 |
| 다중 PG ID · 정책 통합 | `Stripe Subscription ID → 내부 Billing ID`, `Stripe 결제 ID ↔ 내부 Order ID` 매핑 및 공통 구독 정책 적용 | `My Plan & Credit` 페이지 및 내부 정산 시스템에서 PayPal·Stripe 통합 관리 |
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
| Checkout 완료 (비동기 보완) | Stripe Webhook | Stripe 서명 검증 후 구독 메타데이터 + `Redis` 상태 결합·결제 정보 저장 | `Azure Service Bus`로 `Membership API` 구독 생성 발행 |
| 정기 결제 성공 | Stripe Webhook | 구독 결제 여부 검증 후 결제 내역 저장 | 결제 성공 메일 · Slack 알림 |
| 정기 결제 실패 (1~3차) | Stripe Webhook | 5일 간격 재시도(2차·3차) 이벤트 기록 및 모니터링 | 회차별 실패 Slack 알림 |
| 최종 실패 (`CANCEL`) | Stripe Webhook | 구독 결제 정보 정리 및 내부 구독 취소 이벤트 발행 | `Azure Service Bus` → `Membership API` 만료일 갱신 · 취소 메일 |

### 주요 구현 성과

- 기존 PayPal 단독 결제 환경에 **Stripe Subscriptions 기반 월간·연간 구독 결제**를 추가해 글로벌 결제 선택지 확장
- `Stripe Subscription ID → Billing ID`, `Stripe 결제 ID ↔ Order ID` 매핑으로 `My Plan & Credit` 화면과 내부 정산 시스템의 결제 이력 통합
- 프론트 콜백과 `Stripe Webhook`·`Azure Service Bus`를 결합해 결제 성공·실패·해지 상태 동기화 및 `Slack` 실시간 모니터링 체계 구축

### 아키텍처 확장 관점의 고도화 방향

아래 두 주제는 당시 운영 범위를 넘어 **글로벌 결제 수단이 3종 이상으로 늘어나고 트래픽·정산 복잡도가 커질 때 검토할 시스템 아키텍처 확장 방향**입니다.

#### 1. 동기 API · 비동기 Webhook 혼합 구조에서 단일 구독 사가(Saga) 오케스트레이션 · Outbox로 전환

- **확장 과제:** 현재는 프론트 `Success URL` 동기 호출(`SaaS → Payment API → Membership API`)과 `Stripe Webhook` 비동기 경로(`Payment API → Azure Service Bus → Membership API`)가 서로 다른 상태 전환 경로를 가집니다. 향후 현지 간편결제나 인보이스 후불 결제가 추가되면 결제 수단별 동기/비동기 분기와 플랜 변경 시 기존 구독 해지 실패(이중 과금 위험)를 일관되게 제어하기 어려워집니다.
- **확장 설계:** 모든 결제 수단의 상태 변경을 **단일 구독 사가(Saga) 상태 머신**으로 수렴시키고, 프론트 `Success URL`은 상태 변경 주체가 아닌 진행 상태 조회(Polling/SSE) 뷰로만 두겠습니다. 상태 확정 권한을 서명 검증된 Webhook + Outbox 릴레이 기반으로 단일화하고, 일간 PG 원장 대사 배치가 Stripe/PayPal 활성 구독 목록과 내부 구독 원장의 드리프트를 자동 탐지·보정하는 안전망을 결합하겠습니다.

#### 2. 글로벌 다통화 · 일할 계산(Proration) · 세금(VAT/GST) 정책의 Billing 도메인 분리

- **확장 과제:** 현재는 플랜 변경 시 신규 구독 생성 후 기존 구독 해지 방식으로 정책을 단순화했지만, 글로벌 기업 고객이 늘어나면 중도 업그레이드 시 잔여 기간 일할 계산(Proration), 국가별 세금(VAT/GST) 산정, 환율·다통화 정산 요구가 결제 어댑터에 결합되기 쉽습니다.
- **확장 설계:** Stripe·PayPal 어댑터는 순수 결제 수단 실행·이벤트 정규화만 담당하도록 경계를 고정하고, 가격·할인·일할 계산·크레딧 상계·세금 규칙은 독립된 **Billing Policy 엔진**으로 분리해 결제 수단 교체나 신규 국가 진출 시 회계·정산 로직 변경 범위를 격리하겠습니다.
