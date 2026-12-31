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

글로벌 물류 SaaS 고객을 위해 **PayPal Subscriptions API 기반 정기 구독 결제 및 구독 생명주기 관리 시스템**을 구축했습니다. 기존 프라이싱 플랜을 글로벌 친화적인 월간·연간 모델로 개편하고, **2주 Free Trial 전환(즉시 유료 전환 시 400 Credit 지급), 플랜 업그레이드/다운그레이드, 사용자·관리자 해지, PayPal 외부 직접 취소·환불, 3단계 결제 실패 자동 취소**까지 전 과정을 `Membership API` · `Payment API` · `Azure Service Bus` · `알림 센터` · `Slack`과 연계해 구현했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2024.07.15 ~ 2024.08.27 (Demo: 07.31, 결제 기능 출시: 08.14, 정식 오픈: 08.27) |
| 팀 구성 | 백엔드 4명, 프론트엔드 2명, 기획 1명, 디자인 1명, QA 1명 (총 9명) |
| 담당 범위 | PayPal 구독 생성·변경·해지·조회·인보이스 REST API, 실패 보상(롤백) 흐름, PayPal Webhook 상태 동기화, `Azure Service Bus` 비동기 구독 취소 연동, 백오피스 구독·정산 관리 |
| 기술 스택 | Java, Spring Boot, Spring Security, JWT, PayPal Subscriptions API, MSSQL, Redis, Azure Service Bus, Slack API |
| 배포 및 운영 | Azure DevOps |

### 핵심 구독 및 결제 실패 정책

| 정책 구분 | 세부 규칙 | 시스템 처리 방식 |
| --- | --- | --- |
| 프라이싱 플랜 | 월간 / 연간 결제 모델(연간 결제 할인), 구독 변경 시 차액 추가 결제 또는 크레딧 환불 | 플랜 가격 조회 API 및 SaaS 내 구독 관리 페이지 제공 |
| 2주 Free Trial 전환 | 신규 사용자 2주 무료 Trial 제공, 종료 후 유료 자동 시작; **Trial 중 즉시 유료 결제 시 Trial 종료 + 400 Credit 추가 지급** | `Membership API`에서 기존 구독 유형(신규 vs Trial) 분기 후 크레딧 충전 |
| 결제 실패 재시도 | 최초 실패 후 **5일 간격 2회(5일 후·10일 후)** 추가 결제 시도; 최종 실패 시 `SUSPEND` 전환 후 구독 자동 취소·만료 | 회차별 `Slack` 알림 + 최종 `SUSPEND` 시 PayPal 취소 확정 및 `Azure Service Bus` 취소 발행 |
| 외부 직접 취소 · 환불 | 사용자가 PayPal에서 직접 일시 정지·취소하거나 환불이 발생한 경우 | `PayPal Webhook` 수신 즉시 내부 구독·결제 상태 동기화 및 CX 팀 `Slack` 알림 |

### 구독 생명주기 및 분산 보상 아키텍처

#### 1. 구독 생성 및 결제 실패 보상(롤백) 흐름

프론트에서 PayPal 구독 생성(`continue`)을 마친 뒤 백엔드에서 내부 구독 생성 → 결제 정보 저장 → PayPal 구독 활성화(`active`) 및 결제 상태 확인을 순차 수행합니다. 활성화 후 결제 확인이 실패하면 **PayPal 구독 취소(`cancel`)와 `Membership API` 내부 구독 롤백**을 연쇄 호출해 정리하도록 구현했습니다.

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant Member as Membership API
    participant PayAPI as Payment API
    participant PayPal as PayPal API
    participant Notify as 알림 센터 / Slack

    Front->>PayPal: 구독 생성 요청 (status: continue)
    PayPal-->>Front: 구독 생성 응답
    Front->>SaaS: 구독 데이터 생성 요청
    SaaS->>Member: 구독 생성 요청

    alt 기존 유료 구독 존재
        Member-->>SaaS: 구독 생성 실패 응답
        SaaS-->>Front: 실패 응답
    else 신규 또는 Trial 사용자
        alt 기존 구독이 Trial 플랜
            Member-->>SaaS: 400 Credit 충전 후 신규 구독 생성 응답
        else 순수 신규 구독
            Member-->>SaaS: 신규 구독 생성 결과 응답
        end

        SaaS->>PayAPI: 구독 결제 정보 저장 요청
        PayAPI->>PayPal: 구독 활성화 (status: active)
        PayAPI->>PayPal: 결제 상태 확인 요청
        PayPal-->>PayAPI: 결제 상태 응답

        alt 결제 성공
            PayAPI-->>SaaS: 구독 결제 정보 저장 완료
            SaaS-->>Front: 성공 응답
            PayAPI-->>Notify: 구독 시작 메일 · Slack 알림 (비동기)
        else 결제 실패 (보상 트랜잭션)
            PayAPI->>PayPal: PayPal 구독 취소 요청 (status: cancel)
            PayAPI-->>SaaS: 실패 응답
            SaaS->>Member: 내부 구독 롤백 요청
            Member-->>SaaS: 구독 롤백 완료
            SaaS-->>Front: 실패 응답
            PayAPI-->>Notify: 구독 실패 Slack 알림 (비동기)
        end
    end
```

#### 2. 구독 변경 흐름 (종료 시점 예약 · 기존 구독 취소 · 실패 롤백)

기존 구독이 Trial이거나 없는 경우에는 변경을 차단하고, 유효한 유료 구독 보유자에 한해 **기존 구독 만료 시점을 시작일로 하는 신규 PayPal 구독을 생성한 뒤 기존 PayPal 구독을 취소하고 변경 구독을 활성화**합니다.

```mermaid
sequenceDiagram
    autonumber
    participant Front as 프론트엔드
    participant SaaS as SaaS API
    participant Member as Membership API
    participant PayAPI as Payment API
    participant PayPal as PayPal API
    participant Notify as 알림 센터 / Slack

    Front->>PayPal: 변경 구독 생성 (continue, 시작일: 기존 만료 시점)
    PayPal-->>Front: 변경 구독 생성 응답
    Front->>SaaS: 구독 변경 요청
    SaaS->>Member: 구독 변경 가능 여부 검증

    alt Trial 플랜이거나 기존 구독 없음
        Member-->>Front: 구독 변경 불가 응답
    else 유료 구독 존재
        Member-->>SaaS: 기존 구독 만료 후 변경 구독 예약 생성 완료
        SaaS->>PayAPI: 변경 구독 결제 정보 저장 요청
        PayAPI->>PayPal: 기존 PayPal 구독 취소 요청
        PayPal-->>PayAPI: 취소 응답

        alt 기존 구독 취소 성공
            PayAPI->>PayPal: 변경 구독 활성화 (status: active)
            PayAPI-->>SaaS: 변경 구독 결제 정보 생성 완료
            SaaS-->>Front: 성공 응답
            PayAPI-->>Notify: 구독 변경 메일 · Slack 알림 (비동기)
        else 기존 구독 취소 실패 (보상 롤백)
            PayAPI-->>SaaS: 실패 응답
            SaaS->>Member: 변경 구독 롤백 요청
            Member-->>SaaS: 롤백 완료
            SaaS-->>Front: 실패 응답
            PayAPI-->>Notify: 변경 실패 Slack 알림 (비동기)
        end
    end
```

#### 3. 사용자 직접 해지 및 백오피스 관리자 취소 흐름

```mermaid
sequenceDiagram
    autonumber
    participant Caller as 사용자 (Front) / 운영자 (Backoffice)
    participant SaaS as SaaS API
    participant PayAPI as Payment API
    participant PayPal as PayPal API
    participant Member as Membership API

    Caller->>SaaS: 구독 해지 / 관리자 구독 취소 요청
    SaaS->>PayAPI: 구독 취소 요청
    PayAPI->>PayPal: PayPal 구독 취소 호출
    PayPal-->>PayAPI: 취소 완료 응답
    PayAPI-->>SaaS: 결제 정보 정리 및 취소 완료 응답
    SaaS->>Member: 내부 구독 해지 / 취소 상태 반영 (만료일 설정 또는 '취소' 업데이트)
    Member-->>Caller: 처리 완료 응답
```

#### 4. PayPal Webhook 기반 비동기 상태 동기화

PayPal에서 발생하는 정기 결제 성공, 인보이스 결제 성공, 1~3차 결제 실패 및 `SUSPEND`, 사용자의 PayPal 직접 일시 정지·취소(`CANCEL`), 환불 이벤트를 Webhook으로 수신해 내부 상태를 동기화했습니다. 특히 비동기 취소 전파는 `Azure Service Bus` 큐를 통해 `Payment API`와 `Membership API`를 느슨하게 결합했습니다.

```mermaid
sequenceDiagram
    autonumber
    participant PayPal as PayPal Webhook
    participant PayAPI as Payment API
    participant Bus as Azure Service Bus
    participant Member as Membership API
    participant Notify as 알림 센터 / Slack

    Note over PayPal,Notify: 결제 성공 · 인보이스 성공 · 환불 Webhook
    PayPal->>PayAPI: 구독 결제 성공 / 인보이스 성공 / 환불 Webhook
    alt 구독 결제 성공
        PayAPI->>PayAPI: 구독 결제 여부 검증 후 결제 내역 저장
        PayAPI-->>Notify: 결제 성공 메일 · Slack 알림 (비동기)
    else 인보이스 결제 성공
        PayAPI->>PayAPI: 인보이스 아이템 타입별 결제 내역 저장
        PayAPI-->>Notify: 인보이스 결제 성공 Slack 알림 (비동기)
    else 환불 완료
        PayAPI->>PayAPI: 환불 검증 및 기존 결제 내역 상태 '환불' 갱신
    end

    Note over PayPal,Notify: 결제 실패(1~3차 -> SUSPEND) 또는 PayPal 직접 취소(CANCEL)
    PayPal->>PayAPI: 결제 실패(1·2·3차) Webhook
    PayAPI-->>Notify: 회차별 결제 실패 Slack 알림 (비동기)
    opt 최종 실패(SUSPEND) 또는 PayPal 직접 취소(CANCEL)
        PayPal->>PayAPI: SUSPEND / CANCEL Webhook
        opt SUSPEND 상태인 경우
            PayAPI->>PayPal: PayPal 구독 취소 확정 요청
            PayAPI-->>Notify: 구독 취소 안내 메일 발송 (비동기)
        end
        PayAPI->>PayAPI: 구독 결제 정보 삭제
        PayAPI->>Bus: 구독 취소 요청 메시지 발행
        Bus->>Member: 메시지 수신 및 구독 만료일·취소 상태 반영
        PayAPI-->>Notify: 구독 취소 CX Slack 알림 (비동기)
    end
```

### PayPal Webhook 이벤트별 처리 요약

| Webhook 이벤트 | 검증 및 DB 반영 | 내부 전파 및 알림 |
| --- | --- | --- |
| **구독 결제 성공** | 구독 결제 여부 검증 후 결제 내역 저장 | 결제 성공 메일 · Slack 알림(비동기) |
| **인보이스 결제 성공** | 인보이스 아이템 타입별 결제 내역 저장 | 인보이스 결제 성공 Slack 알림(비동기) |
| **결제 실패 (1·2·3차)** | 5일 간격 재시도 실패 이벤트 모니터링 | 회차별 실패 Slack 알림(비동기) |
| **최종 실패 (`SUSPEND`)** | PayPal 구독 취소 확정 호출 + 내부 결제 정보 삭제 | `Azure Service Bus` → `Membership API` 취소 반영 + 취소 메일 · Slack |
| **PayPal 직접 일시 정지 · 취소** | 일시 정지 시 내부 구독 일시 중지 동기화; 직접 취소(`CANCEL`) 시 결제 정보 삭제 | 취소 시 `Azure Service Bus` → `Membership API` 취소 반영 + CX Slack |
| **환불 완료** | 환불 여부 검증 후 기존 결제 내역 조회 → 상태 `환불` 갱신 | 내부 결제 상태 갱신 |

### 주요 구현 API 및 백오피스

- **구독·플랜 API:** 플랜 가격 조회, 구독 생성, 구독 변경(업그레이드/다운그레이드), 구독 취소·해지
- **사용자 구독·결제 API:** 현재 및 예정 구독 조회, 활성 구독 상태 조회, 보유 크레딧 조회, 결제 내역 조회, 인보이스 발행
- **백오피스 기능:** 프라이싱 플랜·결제 내역·구독 정산 확인, 운영자 수동 플랜 부여/변경 및 관리자 구독 취소

### 성과 및 기여

- PayPal 기반 글로벌 정기 구독 결제 및 플랜 관리 시스템 정식 오픈(2024.08.27)
- 구독 생성·변경 실패 시 `PayPal 취소 + 내부 구독 롤백` 보상 흐름과 `Webhook + Azure Service Bus` 기반 비동기 상태 동기화 구현
- 결제 실패·외부 취소·일시 정지 발생 시 `Slack` 실시간 알림 연계로 CX 및 운영 대응 시간 단축

### 현재 관점에서 정리한 구독 결제 설계 보완

아래 내용은 당시 구현을 완료한 실적이 아니라, **외부 PG 구독 결제와 분산 서비스 동기화를 현재 백엔드 관점에서 고도화한다면 보완할 설계 기준**입니다.

#### 1. 분산 보상(Saga)의 부분 실패 복구와 Outbox · 정기 대사

- **문제 인식:** 구독 생성·변경 중 결제 실패 시 수행하는 보상 호출(`PayPal 취소` → `Membership API 롤백`) 자체가 네트워크 타임아웃으로 실패하거나, `Payment API`가 DB에서 결제 정보를 삭제한 직후 `Azure Service Bus` 발행이 실패하면 PayPal과 내부 구독 상태가 영구 불일치(Drift)할 수 있습니다.
- **보완 설계:** 구독 생성·변경 요청을 상태 머신 기반 사가(Saga) 테이블로 추적하고, 결제 상태 변경과 Outbox 이벤트 레코드 저장을 **단일 DB 트랜잭션으로 원자 커밋**한 뒤 별도 릴레이 프로세스가 `Azure Service Bus`로 `at-least-once` 발행하고 컨슈머가 멱등 처리하도록 분리하겠습니다. 추가로 주기적 대사 배치가 PayPal Subscriptions API에서 활성/취소 상태를 조회해 내부 원장과 대조·보정하는 안전망을 두겠습니다.

#### 2. Webhook 서명 검증 · 이벤트 멱등성 · 역순 도착 방어

- **보완 설계:** PayPal Webhook은 동일 이벤트가 중복 전송되거나 순서가 뒤바뀌어 도착할 수 있습니다. PayPal 공식 서명 검증을 통과한 요청만 수용하고 `paypal_webhook_event_id` 고유 제약으로 중복 처리를 차단하며, 이벤트 생성 시각(`create_time`)과 허용 상태 전이(`ACTIVE → SUSPENDED → CANCELLED`)를 검증해 늦게 도착한 결제 성공 이벤트가 이미 확정된 취소·환불 상태를 덮어쓰지 않도록 보호하겠습니다.
