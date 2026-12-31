---
layout: post
title: '구독 결제 - PayPal'
bigtitle: '구독 결제 - PAYPAL'
subtitle: PayPal Subscriptions API · Webhook · Azure Service Bus 기반 SaaS 정기 구독 결제 시스템 구축
date: '2025-02-28 00:00:01 +0900'
categories:
- logistics
comments: true
---

* toc
{:toc}

### 프로젝트 개요

글로벌 물류 SaaS 고객을 위해 **PayPal Subscriptions API 기반 정기 구독 결제(월간·연간 플랜, 2주 Free Trial 전환, 플랜 업그레이드/다운그레이드, 해지·환불, 결제 실패 자동 재시도) 및 백오피스 구독·정산 관리 시스템**을 구축했습니다. 구독 서비스(`Membership API`), 결제 서비스(`Payment API`), `PayPal Webhook`, `Azure Service Bus`, 알림 센터(`Email`) 및 `Slack` CX 알림을 연계해 결제 상태 동기화와 실패 보상(롤백) 흐름을 설계·구현했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2024.07.15 ~ 2024.08.27 (기능 출시: 08.14, 정식 오픈: 08.27) |
| 팀 구성 | 백엔드 4명, 프론트엔드 2명, 기획 1명, 디자인 1명, QA 1명 (총 9명) |
| 담당 범위 | PayPal 구독 생성·변경·해지·조회·인보이스 REST API, Webhook 상태 동기화, 결제 실패/취소 이벤트 큐(`Azure Service Bus`) 연동 및 알림/보상 처리 |
| 기술 스택 | Java, Spring Boot, Spring Security, JWT, PayPal Subscriptions API, MSSQL, Redis, Azure Service Bus, Slack API |
| 배포 및 운영 | Azure DevOps |

### 핵심 구독 정책

- **Pricing Plan 및 Free Trial:** 월간·연간(할인) 구독 모델과 2주 무료 Trial을 지원하며, Trial 종료 후 유료 구독 자동 시작 및 Trial 중 즉시 유료 전환 시 **400 Credit 추가 지급** 정책을 반영했습니다.
- **플랜 변경·해지 및 결제 실패 정책:** SaaS 내 구독 변경(기존 구독 종료 시점 기준 신규 구독 예약·기존 구독 취소)·즉시 해지·차액/크레딧 환불을 지원하며, PayPal 내 직접 취소·일시 정지 이벤트도 Webhook으로 실시간 동기화했습니다. 최초 결제 실패 시 **5일 간격 2회(5일 후·10일 후) 재시도** 후 최종 실패(`SUSPEND`) 시 구독을 자동 취소·만료 처리했습니다.

### 구독 생명주기 및 웹훅 아키텍처

#### 1. 구독 생성 및 실패 보상(롤백) 흐름

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant Member as Membership API
    participant PayAPI as Payment API
    participant PayPal as PayPal API
    participant Notify as 알림 센터 / Slack

    Front->>PayPal: 구독 생성 요청 (continue)
    PayPal-->>Front: 구독 생성 응답
    Front->>SaaS: 구독 데이터 생성 요청
    SaaS->>Member: 구독 생성 요청 (기존 구독 검증 / Trial 전환 시 400 Credit 지급)

    alt 기존 유료 구독 존재
        Member-->>SaaS: 구독 생성 거절
        SaaS-->>Front: 실패 응답
    else 신규 또는 Trial 전환 가능
        Member-->>SaaS: 내부 구독 생성 응답
        SaaS->>PayAPI: 구독 결제 정보 저장 요청
        PayAPI->>PayPal: 구독 활성화 (active) 및 결제 상태 확인
        PayPal-->>PayAPI: 결제 상태 응답

        alt 결제 성공
            PayAPI-->>SaaS: 결제 정보 저장 완료
            SaaS-->>Front: 구독 성공 응답
            PayAPI-->>Notify: 구독 시작 메일 및 Slack 알림 (비동기)
        else 결제 실패 (보상 롤백)
            PayAPI->>PayPal: PayPal 구독 취소 요청 (cancel)
            PayAPI-->>SaaS: 실패 응답
            SaaS->>Member: 내부 구독 롤백 요청
            Member-->>SaaS: 롤백 완료
            SaaS-->>Front: 구독 실패 응답
            PayAPI-->>Notify: 구독 실패 Slack 알림 (비동기)
        end
    end
```

#### 2. 구독 변경 및 해지 흐름

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant Member as Membership API
    participant PayAPI as Payment API
    participant PayPal as PayPal API
    participant Notify as 알림 센터 / Slack

    Note over Front,PayPal: [구독 변경] 기존 구독 종료 시점을 시작일로 신규 구독 생성 후 기존 구독 취소
    Front->>PayPal: 변경 구독 생성 (continue, 기존 만료일 시작)
    PayPal-->>Front: 변경 구독 생성 응답
    Front->>SaaS: 구독 변경 요청
    SaaS->>Member: 변경 가능 여부 검증 및 변경 구독 예약 생성
    Member-->>SaaS: 변경 구독 생성 완료
    SaaS->>PayAPI: 변경 결제 정보 저장 요청
    PayAPI->>PayPal: 기존 PayPal 구독 취소 요청
    PayPal-->>PayAPI: 취소 응답

    alt 기존 구독 취소 성공
        PayAPI->>PayPal: 변경 구독 활성화 (active)
        PayAPI-->>SaaS: 변경 완료 응답
        SaaS-->>Front: 성공 응답
        PayAPI-->>Notify: 구독 변경 메일 및 Slack 알림 (비동기)
    else 기존 구독 취소 실패 (보상 롤백)
        PayAPI-->>SaaS: 실패 응답
        SaaS->>Member: 변경 구독 롤백 요청
        SaaS-->>Front: 실패 응답
        PayAPI-->>Notify: 변경 실패 Slack 알림 (비동기)
    end
```

- **구독 해지(사용자·관리자):** 사용자 또는 백오피스 관리자가 해지를 요청하면 `Payment API`가 `PayPal` 구독을 취소하고 결제 정보를 정리한 뒤, `Membership API`에 구독 해지(만료일 설정 또는 취소 상태 반영)를 동기화했습니다.

#### 3. PayPal Webhook 기반 비동기 상태 동기화

```mermaid
sequenceDiagram
    autonumber
    participant PayPal as PayPal Webhook
    participant PayAPI as Payment API
    participant Bus as Azure Service Bus
    participant Member as Membership API
    participant Notify as 알림 센터 / Slack

    Note over PayPal,Notify: 결제 성공 · 인보이스 성공 · 환불 Webhook
    PayPal->>PayAPI: 결제 성공 / 인보이스 / 환불 Webhook 전송
    PayAPI->>PayAPI: 이벤트 검증 및 결제 · 환불 상태 DB 반영
    PayAPI-->>Notify: 결제 성공 메일 · Slack 알림 (비동기)

    Note over PayPal,Notify: 결제 실패(1~3차 -> SUSPEND) 또는 PayPal 직접 취소(CANCEL)
    PayPal->>PayAPI: 결제 실패 / SUSPEND / CANCEL Webhook 전송
    PayAPI-->>Notify: 결제 실패 · 취소 Slack CX 알림 (비동기)
    opt SUSPEND (최종 실패) 또는 CANCEL
        PayAPI->>PayPal: SUSPEND 시 PayPal 구독 취소 확정
        PayAPI->>PayAPI: 구독 결제 정보 삭제
        PayAPI->>Bus: 구독 취소 메시지 발행
        Bus->>Member: 구독 취소 메시지 수신 및 만료일·상태 업데이트
        PayAPI-->>Notify: 구독 취소 안내 메일 발송 (비동기)
    end
```

### 주요 구현 API

- **구독·플랜 관리:** 플랜 가격 조회, 구독 생성, 구독 변경(업그레이드/다운그레이드), 구독 취소·해지 API
- **사용자 구독·크레딧 조회:** 현재·예정 구독 조회, 활성 구독 상태 조회, 보유 크레딧 조회 API
- **결제·인보이스 및 백오피스:** 구독 결제 내역 조회, 인보이스 발행, 운영자 백오피스용 플랜 부여/변경·정산 확인·관리자 구독 취소 기능

### 성과 및 기여

- PayPal 기반 글로벌 SaaS 정기 구독 결제 및 플랜 관리 시스템 정식 오픈(2024.08.27)
- `Webhook` + `Azure Service Bus` 기반 결제 성공·실패·환불·외부 취소 상태 자동 동기화 및 실패 시 내부 구독 롤백 보상 흐름 구현
- `Slack` 실시간 알림 연동으로 결제 오류·구독 취소/정지 발생 시 CX·운영팀 대응 시간 단축

### 현재 관점에서 정리한 구독 결제 설계 보완

아래 내용은 당시 구현을 완료한 실적이 아니라, **외부 PG 구독 결제와 분산 서비스 동기화를 현재 관점에서 고도화한다면 보완할 기준**입니다.

- **Webhook 서명 검증·이벤트 멱등성 및 순서 역전 방지:** PayPal Webhook은 재전송되거나 순서가 뒤바뀌어 도착할 수 있습니다. PayPal 공식 서명 검증을 통과한 이벤트만 처리하되 `webhook_event_id` 고유 제약으로 중복 처리를 차단하고, 이벤트 발생 시각과 구독 상태 머신 검증으로 오래된 이벤트가 최신 취소/환불 상태를 덮어쓰지 않도록 보호하겠습니다.
- **분산 보상 실패 대비(Outbox · 정기 대사):** 구독 변경·생성 실패 시 `Membership API` 롤백이나 `PayPal` 취소 호출 자체가 타임아웃으로 실패할 수 있습니다. 결제 상태 변경과 `Azure Service Bus` 발행을 Outbox 패턴으로 묶고, 주기적 PayPal 구독 상태 조회 대사 배치를 두어 내부 구독 상태와 PayPal 실제 상태의 드리프트를 자동 탐지·복구하겠습니다.
