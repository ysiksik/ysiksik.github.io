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

물류 SaaS에서 B/L(선하증권) 등록 이후 발생하는 **입출항 항구·선박·`ETD`/`ETA` 변동 및 일정 지연 정보를 자동 감지해 사용자에게 인앱 알림·이메일·카카오톡으로 전달하고, 제품 전반의 알림 발송 이력과 재전송을 통합 관리하는 알림 센터 및 선적 변경 알림 시스템**을 구축했습니다.

단일 애플리케이션에 발송 로직을 결합하지 않고 **① 알림 센터 마이크로서비스(`gRPC` · `Azure Service Bus` · `Slack`), ② 국가별 타임존·공휴일 기준 예약 발송 배치(`Spring Batch`), ③ 인앱 알림 및 선적 변경 상세 조회 REST API**로 역할을 분리해 확장성과 운영 추적성을 확보했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2024.04.18 ~ 2024.06.12 (기획·디자인: 04.19~05.10, 백엔드·백오피스: 04.19~05.31, QA: 06.03~06.11, 배포: 06.12) |
| 팀 구성 | 백엔드 2명, 프론트엔드 1명, 기획 1명, 디자인 1명, QA 1명 (총 6명) |
| 담당 범위 | 통합 알림 센터(`gRPC`·`Azure Service Bus`·`Slack`), 선적 변경 예약 발송 `Spring Batch`, 알림·선적 변경 조회 REST API 및 백오피스 이력/재전송 기능 |
| 기술 스택 | Java, Spring Boot (Gradle · Maven), gRPC(Proto Docs), Spring Batch, Spring Data JPA, MSSQL, Azure Service Bus, Slack API |
| 배포 및 운영 | Azure DevOps |

### 시스템 구성과 책임 분리

| 구성 모듈 | 빌드 · 기술 스택 | 핵심 책임 |
| --- | --- | --- |
| **알림 센터 (Notification Center)** | Spring Boot(Gradle), `gRPC`, `Spring Data JPA`, `Azure Service Bus`, `Slack API`, `MSSQL` | 이메일·카카오톡 발송 요청 수신(Topic 분리), 템플릿 기반 비동기 발송, 발송 이력 조회·재전송(gRPC), 오류 로그 Slack 자동 전송 |
| **선적 변경 메일 발송 배치** | Spring Boot(Maven), `Spring Batch`, `MSSQL` | UTC 기준 국가별 현지 시각(08:00/17:00, 공휴일 제외) 대상 추출, 변경 알림 요약(최대 5건) 및 알림 센터 발송 요청 |
| **선적 변경 알림 API** | Spring Boot(Maven), REST API, `MSSQL` | 카테고리별 알림 페이징 조회, 미읽음 확인, 특정 B/L 알림 조회, 단건/전체 읽음 처리 |
| **선적 데이터 변경 사항 API** | Spring Boot(Maven), REST API, `MSSQL` | `routeHistoryId`/`shipmentId` 기반 경로·일정 변경 상세 조회, 변경 유형(`detectTypes`) 필터링 |

### 핵심 데이터 수집 · 발송 아키텍처

#### 1. 선적 데이터 수집 → 변동 감지 → 알림 이력 적재

```mermaid
sequenceDiagram
    autonumber
    participant Crawler as 데이터 수집기 (Crawler)
    participant Proc as 데이터 프로세서
    participant DB as 플랫폼 DB (MSSQL)
    participant Consumer as 알림 컨슈머

    Crawler->>Proc: 주기적 수집 선적 데이터 전송
    Proc->>Proc: 기존 선적 데이터 대비 변동 사항 감지 (POL · TS · POD · ETD · ETA)
    Proc->>DB: 선적 변경 히스토리 저장
    Proc->>Consumer: 변경 이벤트 전달
    Consumer->>Consumer: 변경 사항 데이터를 알림 내역으로 가공
    Consumer->>DB: 선적 변경 알림 히스토리 저장 (최대 30일 조회 지원)
```

#### 2. 국가별 타임존 예약 발송 배치 → 알림 센터 → 채널 발송

```mermaid
sequenceDiagram
    autonumber
    participant Batch as 선적 변경 발송 배치 (Spring Batch)
    participant TZ as 타임존 DB
    participant UserDB as 사용자 · 알림 DB
    participant ChangeAPI as 선적 변경 조회 API
    participant Center as 알림 센터 (Azure Service Bus)
    participant Sender as 이메일 · 카카오톡 발송
    participant LogDB as 전송 기록 DB

    Batch->>TZ: 현재 UTC 기준 발송 대상 국가 코드 조회 (현지 08:00 / 17:00 · 평일)
    TZ-->>Batch: 발송 대상 국가 코드 목록 응답
    Batch->>UserDB: 대상 국가 사용자 및 변경 알림 정보 조회
    UserDB-->>Batch: 대상 사용자 · 변경 알림 정보 응답
    Batch->>ChangeAPI: B/L별 선적 변경 상세 정보 조회
    ChangeAPI-->>Batch: 변경 상세 응답 (1회 최대 5건 요약)
    Batch->>Center: 국가별 템플릿(국문/영문) 알림 발송 요청 발행
    Center->>Sender: 채널별 Topic (이메일 / 카카오톡) 비동기 전송
    Center->>LogDB: 전송 이력 · 결과 저장 (오류 시 Slack 채널 자동 알림)
```

### 주요 구현 내용

#### 1. 통합 알림 센터 (`gRPC` · `Azure Service Bus` · `Slack`)

- **Topic 기반 비동기 채널 분리:** `Azure Service Bus`에서 이메일과 카카오톡을 별도 `Topic`으로 관리해 발송량 급증이나 특정 채널 지연이 다른 채널에 영향을 주지 않도록 격리했습니다. 발송 실패 시 재시도(재전송)와 에러 로그 자동 기록을 적용했습니다.
- **gRPC 인터페이스 설계 (`proto docs`):** 내부 서비스와 백오피스가 알림 센터와 통신할 수 있도록 `Protocol Buffers` 기반으로 아래 두 서비스를 정의·구현했습니다.
  - **메일 서비스:** 이메일 발송 요청, 이메일 발송 내역 조회, 실패 건 이메일 재전송 요청
  - **카카오 서비스:** 카카오톡 알림 전송(사용자 연동 계정·템플릿 기반), 발송 내역 조회, 재전송 요청
- **장애 실시간 관측:** `Slack API`를 연동해 발송 실패와 예외 로그를 운영 채널로 즉시 전달하도록 구성했습니다.

#### 2. 선적 변동 추적 및 글로벌 발송 정책

- **추적 항목 및 인앱 연동:** B/L 등록 이후 발생하는 입출항 정보(`POL`·`TS`·`POD`), `ETD`/`ETA`, 항구·선박 정보 변경 및 일정 지연(지연 배지 표시)을 기록해 물류 SaaS 상단 GNB 알림 아이콘과 Master B/L 상세 화면(최대 30일 보관·필터링)에서 확인할 수 있도록 연동했습니다.
- **글로벌 예약 발송 정책:**
  - 현재 `UTC` 시각을 기준으로 발송 시점에 도달한 국가 코드를 조회해 **각국 현지 시각 오전 8시 · 오후 5시(공휴일 제외 평일 2회)**에 예약 발송했습니다.
  - 한국 사용자에게는 국문 이메일, 해외 사용자에게는 영문 이메일을 적용하고, 알림 피로도를 줄이기 위해 **1회 알림당 최대 5개 변경 이력**을 묶어 전달했습니다.

#### 3. 알림 · 선적 변경 조회 REST API

| API 영역 | 제공 기능 | 주요 파라미터 · 필터 |
| --- | --- | --- |
| **선적 변경 알림 API** | 카테고리별 알림 목록 페이징 조회, 신규 미읽음 알림 존재 여부 확인, 특정 B/L 알림 조회, 단건/전체 읽음 처리 | `category` (`SCHEDULE`, `MOVEMENT`, `PORT_VESSEL`), `B/L 번호`, `알림 ID 목록`, 페이지 정보 |
| **선적 데이터 변경 사항 API** | 단건 경로 변경 조회, 선적 변경 목록 조회, 다중 경로 변경 일괄 조회 | `routeHistoryId` (단일/다중), `shipmentId`, `detectTypes` (`POL_ETD`, `ETA` 등) |

### 성과 및 기여

- 선적 변동 감지부터 국가별 타임존 예약 발송까지 전 과정을 자동화해 **선적 변경 안내 운영 개입 약 90% 감소**
- 전체 제품 내 이메일·카카오톡 발송을 `gRPC` + `Azure Service Bus` 기반 알림 센터로 통합하고, 백오피스 발송 이력 조회·재전송 기능으로 운영 감사 대응 편의성 확보
- `Slack` 에러 알림 연동으로 발송 장애 인지 및 대응 속도 개선

### 현재 관점에서 정리한 시스템 설계 보완

아래 내용은 당시 구현을 완료한 실적이 아니라, **비동기 메시징과 글로벌 예약 알림 플랫폼을 현재 백엔드 관점에서 고도화한다면 보완할 설계 기준**입니다.

#### 1. Transactional Outbox · 발송 원장 · DLQ 기반 중복/유실 방지

- **문제 인식:** 배치·API가 DB 상태 갱신과 `Azure Service Bus` 발행을 별도로 수행하면 중간 장애 시 메시지 유실이나 중복 발행이 생길 수 있습니다. 또한 컨슈머가 외부 이메일·카카오톡 공급자 호출에 성공한 직후 응답(ACK)이 유실되면 재시도 과정에서 중복 발송 위험이 남습니다.
- **보완 설계:** DB 상태 변경과 Outbox 이벤트 레코드 저장을 **단일 DB 트랜잭션으로 원자 커밋**하고, 별도 릴레이 프로세스가 `Azure Service Bus`로 `at-least-once` 발행하도록 분리해 유실을 방지하겠습니다. 컨슈머에서는 `(알림 ID, 채널, 발송 회차)` 멱등 키와 발송 원장 상태(`PENDING → SENDING → SENT / FAILED`)를 관리하며 반복 실패 메시지는 `Dead-Letter Queue(DLQ)`로 격리하겠습니다. 외부 공급자 호출 구간은 공급자 측 멱등 키 지원 여부를 확인해 연계하고, 미지원 채널은 발송 직전 원장 상태 검증으로 중복 발송 위험을 최소화하겠습니다.

#### 2. 서머타임(DST) 자동 반영 및 공휴일 캘린더 운영 자동화

- **보완 설계:** 국가별 고정 UTC 오프셋으로 발송 시각을 계산하면 북미·유럽의 서머타임(DST) 전환 시점에 1시간 오차가 발생할 수 있습니다. IANA 타임존 식별자(`ZoneId`, 예: `America/New_York`, `Europe/Berlin`) 기준으로 현지 08:00/17:00을 계산하고, 연 단위 국가별 공휴일 데이터 갱신 누락을 방지하는 사전 점검 배치를 함께 구성하겠습니다.
