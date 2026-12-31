---
layout: post
title: '웰컴 차액 정산 연동 배치'
bigtitle: '결제 시스템 (PG)'
subtitle: 웰컴 원천사 차액 정산·하위 대리점 연동 배치 단독 개발 (Spring Batch · SFTP)
date: '2023-05-17 00:00:02 +0900'
categories:
- payment-system
comments: true
---

* toc
{:toc}

### 프로젝트 개요

PG 플랫폼에서 **웰컴 원천사 대상 하위 대리점 등록(요청·응답) 및 차액 정산(요청·응답) 4종 `Spring Batch` 배치**를 단독 개발했습니다.

동일한 차액 정산 도메인이라도 원천사마다 연동 프로토콜과 전문 규격이 달랐습니다(KSNET `Socket` · 웰컴 `SFTP` · KIS `API`). 웰컴 배치는 **`ExecutionContext`를 활용한 파일 경로·통신 ID 목록 Step 간 전달, 기존 파일 선백업, 통신 ID별 Header·본문·Footer(건수·누적 금액) 전문 파일 생성, `SFTP` 송수신 및 반복 Step 기반 다건 응답 파싱** 흐름으로 구현했습니다.

| 항목 | 내용 |
| --- | --- |
| 개발 기간 | 2021.04 ~ 2023.07 |
| 팀 규모 | 1명 (단독 개발) |
| 담당 범위 | 웰컴 하위 대리점 등록·차액 정산 요청/응답 4종 `Spring Batch` Job 단독 설계·구현, `ExecutionContext` 기반 Step 반복 제어, `SFTP` 연동 및 `JDBC` 상태 반영 |
| 프로젝트 기술 환경 | Java 11, Spring Boot 2.7.7, Spring Framework 5.3.24, Spring Batch, SFTP, MariaDB, JDBC |
| 운영·협업 환경 | Git, Jenkins |

### 차액 정산 요청 · 응답 처리 아키텍처

```mermaid
flowchart LR
    INIT["파일명 생성 (ExecutionContext) · 기존 파일 선백업 · 파일 헤더 작성"] --> LOOP["통신 ID 목록 조회 -> ID별 반복 Step"]
    LOOP --> SAVE["차액 정산 대상 거래 추출 · 요청 테이블 저장"]
    SAVE --> BUILD["통신 ID별 Header / 본문 / Footer(건수 · 누적 금액) 작성 · 상태 '요청' 갱신"]
    BUILD --> SFTP_UP["SFTP 원천사 업로드 -> 백업 경로 이동"]

    SFTP_DOWN["SFTP 응답 파일 다운로드"] --> RES_LOOP["파일별 반복 Step (ExecutionContext 경로 조회)"]
    RES_LOOP --> RES_UP["응답 파싱 -> 요청 테이블 상태 '완료 / 실패(오류)' 갱신 -> 백업 이동"]
```

### 4종 배치 실행 스케줄 및 Step 구성

| 배치 Job | 실행 주기 | 통신 · 파일 제어 | 핵심 Step 처리 흐름 |
| --- | --- | --- | --- |
| **하위 대리점 등록 요청** | 평일(월~금) 06:00 | `SFTP` 업로드 · 선백업/후백업 | 파일명 `ExecutionContext` 저장 → 기존 파일 백업 → 헤더 작성 → 등록 대상 요청 테이블 저장 → 파일 작성 → `SFTP` 업로드 → 백업 이동 |
| **하위 대리점 등록 응답** | 매일 06:00 | `SFTP` 다운로드 · 반복 Step | 응답 파일 일괄 다운로드 → 모든 파일 처리 시까지 수정 Step 반복 호출 → `ExecutionContext` 경로 파일 파싱 → 요청 테이블 상태(`완료`/`실패`) 갱신 → 백업 이동 |
| **차액 정산 요청** | 평일(월~금) 06:30 | `SFTP` 업로드 · 통신 ID 반복 Step | 파일명·헤더 준비 → 통신 ID 목록 `ExecutionContext` 저장 → **ID별 반복(대상 거래 저장 → ID별 Header·본문·Footer[건수·누적 금액] 작성 및 상태 `요청` 갱신)** → `SFTP` 업로드 → 백업 이동 |
| **차액 정산 응답** | 매일 06:30 | `SFTP` 다운로드 · 반복 Step | 응답 파일 다운로드 → 파일별 반복 Step 파싱 → 차액 정산 요청 테이블 상태(`완료`/`오류`) 반영 → 백업 이동 |

### 핵심 구현 포인트

1. **통신 ID별 전문 규격(Header · Footer) 준수:** 웰컴 차액 정산 전문은 하나의 파일 안에 통신 ID별 구간이 나뉘므로, 통신 ID 목록을 `ExecutionContext`로 넘겨 반복 Step을 돌며 각 ID의 Header, 거래 본문, **요청 건수·누적 금액 Footer**를 정확히 집계·기록했습니다.
2. **기존 파일 선백업 및 처리 완료 후백업:** 파일 생성 전 동일 경로의 기존 파일을 먼저 백업해 덮어쓰기 유실을 방지하고, 업로드·응답 반영이 끝난 파일은 별도 백업 경로로 이동해 재처리를 차단했습니다.

### 아키텍처 확장 관점의 고도화 방향

아래 내용은 당시 운영 범위를 넘어 **통신 ID 수와 차액 정산 거래량이 대폭 증가할 때 `ExecutionContext` 반복 Step 구조를 확장하기 위한 아키텍처 방향**입니다.

#### 1. `ExecutionContext` 기반 반복 제어에서 DB 작업 큐 · 파티셔닝 구조로 전환

- **확장 과제:** 현재는 통신 ID 목록과 다운로드 파일 경로를 `ExecutionContext`에 담아 Step을 반복 호출합니다. 제휴 통신 ID와 응답 파일 수가 수백 개 단위로 늘어나면 Spring Batch 메타데이터 직렬화 컬럼 크기 한계에 도달하거나, 중간 통신 ID 1건 실패 시 전체 파일 생성·재시작 제어가 복잡해집니다.
- **확장 설계:** 처리 대상 통신 ID와 파일 목록을 영속 DB 작업 큐 테이블(`READY → PROCESSING → DONE / FAILED`)로 분리해 `ExecutionContext`에는 실행 배치 식별자만 남기고, 통신 ID별 파일 생성·검증을 독립 파티션 Step으로 격리해 특정 ID의 데이터 오류가 다른 통신 ID 정산까지 지연시키지 않도록 개선하겠습니다.

#### 2. `SFTP` 전송 상태 머신(`GENERATED → UNKNOWN → SENT`)과 멀티 원천사 공통 코어 통합

- **확장 설계:** 파일 생성과 `SFTP` 업로드 완료 상태를 분리해 업로드 직후 응답 유실 시 원격 디렉터리 대사 확인 후 재전송을 판단하도록 하고, KSNET(`Socket`)·웰컴(`SFTP`)·KIS(`API`) 3개 원천사의 공통 차액 정산 상태 머신을 단일 코어로 통합해 유지보수 효율을 높이겠습니다.
