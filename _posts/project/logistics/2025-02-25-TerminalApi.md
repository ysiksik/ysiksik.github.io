---
layout: post
title: '터미널 스케줄 API'
bigtitle: 'Terminal Schedule API'
subtitle: API Key 인증·Redis 캐싱·파일 다운로드 기반 B2B 터미널 스케줄 API 개발
date: '2025-02-25 00:00:01 +0900'
categories:
- logistics
comments: true
---

* toc
{:toc}

### 프로젝트 개요

항만 터미널에서 수집한 **선박 입출항 일정과 하역·적재 작업 현황 데이터를 외부 고객사(터미널 운영사·선사·물류 클라이언트)와 내부 관리자에게 제공하는 B2B 터미널 스케줄 REST API**를 개발했습니다. `Spring Security` + `API Key` 인증, `Redis` 캐싱, `CSV`/`Excel` 다운로드, `Swagger` + `Spring REST Docs` 병행 문서화를 구축했습니다.

| 항목 | 내용 |
| --- | --- |
| 역할 | 백엔드 개발자 |
| 핵심 목표 | 터미널 스케줄 데이터 API 상품화, Client/Admin 권한 분리, 캐싱 최적화 및 대용량 파일 다운로드 지원 |
| 기술 스택 | Java, Spring Boot, Spring Security, API Key 인증, MSSQL, Redis, Swagger, Spring REST Docs |
| 배포 및 운영 | Azure DevOps |

### API 아키텍처 및 데이터 흐름

```mermaid
flowchart LR
    EXT["외부 클라이언트 / 관리자"] -->|"API Key 인증"| SEC["Spring Security 권한 분리 (Client · Admin)"]
    SEC --> API["Terminal Schedule REST API (Spring Boot)"]
    API <--> REDIS[("Redis 캐시")]
    API <--> DB[("MSSQL 터미널 DB")]
    BATCH["정기 수집 · 갱신 배치"] --> DB
```

### 주요 구현 내용

#### 1. 터미널 스케줄 조회 및 관리자 현황 API

- **터미널 목록 조회 API:** 터미널 코드·터미널명·항구 정보(`Port Name`/`Port Code`)를 제공하며 `Client`/`Admin` 권한별로 접근 범위를 제어했습니다.
- **터미널 스케줄 조회 API (`Client` · `Admin`):** 터미널 코드, 선박 ID, 페이지 조건으로 선박명, 항구 코드, `ETD`/`ETA`, 작업 일정을 페이징 조회할 수 있도록 구현했습니다.
- **터미널 작업 현황 조회 API (`Admin Only`):** 관리자 전용 권한으로 각 터미널의 선박별 하역(loading/unloading) 진행률과 완료 상태를 실시간 갱신해 제공했습니다.

#### 2. 터미널 스케줄 파일 다운로드 API (`CSV` · `Excel`)

- 터미널 코드, 선박명, 입출항 일정을 `CSV` 또는 `Excel` 파일로 내려받는 다운로드 API를 구현했습니다. 페이징 파라미터가 없을 때 전체 조건 데이터를 내려받을 수 있도록 지원해 외부 활용성을 높였습니다.

#### 3. 보안 · 캐싱 · 이중 문서화

- **보안:** `Spring Security`와 클라이언트별 고유 `API Key` 인증, 호출 로그 모니터링, 미인증 요청 차단 및 `Admin`/`Client` 엔드포인트 권한 분리를 적용했습니다.
- **성능 및 문서화:** `Redis` 캐싱으로 반복 조회 응답 속도를 개선하고, 개발 테스트용 `Swagger UI`와 고객사 배포용 `Spring REST Docs` HTML 문서를 병행 제공했습니다.

### 성과 및 기여

- 유료 B2B 터미널 스케줄 API 구축으로 데이터 수익 채널 확보 (**외부 고객사 2곳 도입 문의 및 기능 테스트 진행**)
- `Redis` 캐싱 적용으로 **평균 API 응답 속도 약 40% 향상**
- `API Key` 권한 분리 및 `Swagger`/`REST Docs` 문서 자동화로 보안성과 연동 협업 효율 개선

### 현재 관점에서 정리한 API 운영 보완 기준

아래 내용은 당시 구현을 완료한 실적이 아니라, **파일 다운로드와 실시간 갱신이 포함된 데이터 API를 현재 관점에서 고도화한다면 보완할 기준**입니다.

- **전체 데이터 다운로드의 메모리·조회 상한 보호:** 페이징 없는 전체 다운로드 요청은 조회 기간이나 대상 건수가 커질 때 서버 메모리 고갈(OOM)과 DB 장시간 락 위험이 있습니다. 조회 기간·최대 행 수 상한을 강제하고, DB 커서 조회와 스트리밍 출력(`CSV` 스트림 / `SXSSFWorkbook`)으로 메모리 사용량을 일정하게 유지하겠습니다.
- **실시간 갱신 API의 업스트림 보호:** `Admin` 작업 현황 API 호출 시 외부/실시간 갱신이 동반되는 경로에는 짧은 TTL 캐시(또는 요청 병합)와 타임아웃을 적용해 연속 호출로 인한 업스트림 부하를 방지하겠습니다.
