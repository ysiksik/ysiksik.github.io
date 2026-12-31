---
layout: post
title: '알림 센터 및 선적 변경 알림 시스템 구축'
bigtitle: '알림 센터 및 선적 변경 알림 시스템 구축'
subtitle: gRPC · Azure Service Bus · Spring Batch 기반 글로벌 타임존 선적 변경 알림 플랫폼 개발
date: '2025-02-27 00:00:01 +0900'
categories:
- logistics
comments: true
---

* toc
{:toc}

### 프로젝트 개요

물류 SaaS 내에서 **B/L(선하증권) 기반 선적 데이터 변동을 자동 감지해 사용자에게 인앱 알림·이메일·카카오톡으로 안내하고, 전사 알림을 통합 관리·재전송할 수 있는 알림 센터 및 선적 변경 알림 시스템**을 구축했습니다. `gRPC` 기반 알림 센터 마이크로서비스, `Azure Service Bus` 토픽 기반 비동기 메시징, 국가별 타임존·공휴일을 반영한 `Spring Batch` 예약 발송 배치, 선적 변경·알림 조회 REST API를 개발했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2024.04.18 ~ 2024.06.12 (백엔드 개발: 04.19 ~ 05.31, QA 후 06.12 배포) |
| 팀 구성 | 백엔드 2명, 프론트엔드 1명, 기획 1명, 디자인 1명, QA 1명 (총 6명) |
| 담당 범위 | 알림 센터(`gRPC`·`Azure Service Bus`·`Slack`), 선적 변경 예약 발송 `Spring Batch`, 알림·선적 변경 조회 REST API 및 백오피스 이력/재전송 기능 |
| 기술 스택 | Java, Spring Boot (Gradle · Maven), gRPC(Proto Docs), Spring Batch, Spring Data JPA, MSSQL, Azure Service Bus, Slack API |
| 배포 및 운영 | Azure DevOps |

### 전체 아키텍처 및 데이터·발송 흐름

#### 1. 선적 변경 감지 → 알림 이력 적재 흐름

```mermaid
sequenceDiagram
    autonumber
    participant Crawler as 데이터 수집기 (Crawler)
    participant Proc as 데이터 프로세서
    participant DB as 플랫폼 DB (MSSQL)
    participant Consumer as 알림 컨슈머

    Crawler->>Proc: 수집된 선적 데이터 전송
    Proc->>Proc: 기존 데이터 대비 변동 감지
    Proc->>DB: 선적 변경 히스토리 저장
    Proc->>Consumer: 변경 이벤트 전달
    Consumer->>Consumer: 사용자별 알림 내역 가공
    Consumer->>DB: 선적 변경 알림 히스토리 저장
```

#### 2. 국가별 타임존 기준 배치 발송 및 알림 센터 연동

```mermaid
sequenceDiagram
    autonumber
    participant Batch as 선적 변경 발송 배치 (Spring Batch)
    participant TZ as 타임존 · 사용자 · 알림 DB
    participant ChangeAPI as 선적 변경 조회 API
    participant Center as 알림 센터 (gRPC · Service Bus)
    participant Channel as 이메일 · 카카오톡 발송

    Batch->>TZ: 현재 UTC 기준 발송 대상 국가 코드 조회
    TZ-->>Batch: 대상 국가 코드 응답
    Batch->>TZ: 해당 국가 사용자 및 미발송 변경 알림 조회
    TZ-->>Batch: 대상 사용자 · 알림 목록 응답
    Batch->>ChangeAPI: B/L별 선적 변경 상세 조회 요청
    ChangeAPI-->>Batch: 변경 상세 응답 (최대 5건 요약)
    Batch->>Center: 알림 발송 요청 (Azure Service Bus Topic)
    Center->>Channel: 이메일 / 카카오톡 비동기 발송
    Center->>TZ: 발송 이력 · 결과 저장 (실패 시 Slack 알림)
```

### 주요 구현 내용

#### 1. 통합 알림 센터 (`gRPC` · `Azure Service Bus` · `Slack`)

- **채널별 비동기 메시징:** `Azure Service Bus`에서 이메일과 카카오톡 알림을 별도 `Topic`으로 분리해 이벤트 기반으로 비동기 발송하고, 템플릿 기반 동적 콘텐츠 생성과 발송 이력 저장·실패 재전송 기능을 구현했습니다.
- **gRPC 내부 서비스 계약:** `Protocol Buffers`(`proto docs`)로 메일 서비스(발송 요청·이력 조회·재전송)와 카카오 서비스(알림 전송·이력 조회·재전송)의 gRPC 인터페이스를 정의하고, 백오피스에서 통합 이력 조회와 수동 재전송을 처리할 수 있도록 연결했습니다.
- **장애 알림 연동:** `Slack API`를 연동해 발송 오류와 시스템 에러 로그를 실시간으로 운영 채널에 자동 전송하도록 구성했습니다.

#### 2. 글로벌 타임존·발송 정책을 반영한 `Spring Batch`

- **선적 변동 추적 대상:** B/L 등록 이후 발생하는 입출항 정보(`POL`·`TS`·`POD`), `ETD`/`ETA`, 항구·선박 정보 변경 및 일정 지연 여부를 추적해 SaaS 내 알림 페이지(최대 30일 보관, 지연 배지·Master B/L 상세 연동)와 연동했습니다.
- **다국가 예약 발송 정책:** 현재 `UTC` 시각을 기준으로 발송 대상 국가를 추출해 **각국 현지 시각 오전 8시·오후 5시(공휴일 제외 평일 2회)**에 발송했습니다. 한국 사용자는 국문, 해외 사용자는 영문 이메일 템플릿을 적용하고 1회 알림당 최대 5건의 변경 이력을 요약해 전달했습니다.

#### 3. 알림·선적 변경 조회 REST API

- **선적 변경 알림 API:** 카테고리(`SCHEDULE`, `MOVEMENT`, `PORT_VESSEL`)별 페이징 조회, 미읽음 알림 존재 여부 확인, 특정 B/L 관련 알림 조회, 단건/전체 읽음 처리 API를 구현했습니다.
- **선적 데이터 변경 사항 API:** 단일·다중 `routeHistoryId` 및 `shipmentId` 기준 경로 변경 내역(`POL`·`POD`·선박 정보) 조회와 변경 유형(`detectTypes`: `POL_ETD`, `ETA` 등) 필터링 API를 개발했습니다.

### 성과 및 기여

- 선적 변경 감지부터 글로벌 타임존 예약 알림까지 전 과정을 자동화해 **운영 개입 약 90% 감소**
- 전사 알림(이메일·카카오톡)을 `gRPC` + `Azure Service Bus` 기반 알림 센터로 통합해 발송 이력 추적·백오피스 재전송 및 감사 대응 체계 구축
- `Slack` 에러 알림 연동으로 발송 장애 인지 및 운영 대응 속도 향상

### 현재 관점에서 정리한 시스템 설계 보완

아래 내용은 당시 구현을 완료한 실적이 아니라, **비동기 메시징과 글로벌 예약 알림 시스템을 현재 관점에서 고도화한다면 보완할 기준**입니다.

- **Transactional Outbox와 컨슈머 멱등성·DLQ:** 배치·API가 DB 상태 갱신과 `Azure Service Bus` 발행을 별도로 수행하면 중간 장애 시 유실이나 중복 발행이 생길 수 있습니다. Outbox 테이블로 발행 원자성을 확보하고, 컨슈머에는 `(알림 ID, 채널, 발송 회차)` 멱등 키와 발송 원장 상태 관리·`Dead-Letter Queue(DLQ)` 재처리 정책을 적용하겠습니다. 외부 메일·카카오톡 공급자 호출 성공 직후 응답(ACK)이 유실되는 구간은 공급자 측 멱등 키 지원 여부를 확인해 연계하고, 미지원 채널은 발송 시도 전 원장 상태 확인으로 중복 발송 위험을 최소화하겠습니다.
- **서머타임(DST) 및 국가 공휴일 데이터 관리:** 단순 고정 UTC 오프셋 대신 IANA 타임존(`ZoneId`)으로 서머타임 전환을 자동 반영하고, 국가별 공휴일 캘린더를 연 단위 갱신·검증하는 관리 체계로 현지 시각 발송 오차를 차단하겠습니다.
