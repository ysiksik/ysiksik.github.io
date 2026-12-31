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

전국 항만 터미널에서 수집한 **선박 입출항 일정과 하역·적재 작업 현황 데이터를 외부 고객사(터미널 운영사·선사·물류 클라이언트)와 내부 관리자에게 유료 B2B REST API로 제공하는 백엔드 시스템**을 개발했습니다.

`Spring Security` + `API Key` 기반 `Client`/`Admin` 권한 분리, `Redis` 캐싱(평균 응답 속도 약 40% 향상), 페이징 조회 및 `CSV`/`Excel` 파일 다운로드, `Swagger UI` + `Spring REST Docs` 병행 문서화를 구현했습니다.

| 항목 | 내용 |
| --- | --- |
| 역할 | 백엔드 개발자 |
| 핵심 목표 | 터미널 스케줄 데이터 API 상품화, Client/Admin 권한 격리, 파일 다운로드 지원 및 캐싱·문서화 최적화 |
| 기술 스택 | Java, Spring Boot, Spring Security, API Key 인증, MSSQL, Redis, Swagger, Spring REST Docs |
| 배포 및 운영 | Azure DevOps |

### API 아키텍처 및 데이터 흐름

```mermaid
flowchart LR
    EXT["외부 고객사 (Client) / 관리자 (Admin)"] -->|"API Key 인증"| SEC["Spring Security 권한 분리 · 사용 로그"]
    SEC --> API["Terminal Schedule REST API (Spring Boot)"]
    API <-->|"캐시 조회 / 적재"| REDIS[("Redis 캐시")]
    API <-->|"스케줄 · 다운로드 조회"| DB[("MSSQL 터미널 DB")]
    BATCH["정기 수집 · 갱신 배치"] --> DB
```

### 주요 API 명세 및 권한 분리

| API 구분 | 접근 권한 | 주요 검색 조건 | 주요 응답 및 동작 |
| --- | --- | --- | --- |
| **터미널 목록 조회** | `Client`, `Admin` | 권한별 접근 범위 필터 | 터미널 코드, 터미널명, 항구 정보(`Port Name`/`Port Code`) |
| **터미널 스케줄 조회** | `Client`, `Admin` | 터미널 코드, 선박 ID, 페이지 정보 | 터미널 코드, 선박명, 항구 코드, 출항·도착 일정(`ETD`/`ETA`), 작업 일정 |
| **터미널 작업 현황 조회** | `Admin Only` | 터미널별 진행 중 작업 기준 | 선박별 하역(loading/unloading) 진행률·완료 상태 (호출 시 최신 작업 스케줄 반영) |
| **터미널 스케줄 다운로드** | 인증 사용자 (권한 범위 내) | 페이징 조건(미지정 시 전체 제공) | 터미널 코드·선박명·입출항 일정 포함 `CSV` 또는 `Excel` 파일 다운로드 |

### 핵심 구현 포인트

#### 1. `Client` / `Admin` 권한 격리 및 `API Key` 보안

- `Spring Security`로 클라이언트별 고유 `API Key` 인증, 미인증 요청 차단, 호출 로그 모니터링을 구현했습니다.
- 특히 실시간 작업 진행률 조회(`터미널 작업 현황 조회 API`)는 `Admin Only`로 격리해 외부 고객사 API와 내부 운영 API의 접근 경계를 명확히 분리했습니다.

#### 2. `Redis` 캐싱 및 `CSV`/`Excel` 파일 다운로드 지원

- 반복 조회 구간에 `Redis` 캐싱을 적용해 응답 성능을 최적화하고 **평균 API 응답 속도를 약 40% 향상**시켰습니다.
- JSON 응답 외에 `CSV`와 `Excel` 파일 다운로드 API를 제공하고, 페이징 조건 미지정 시 전체 데이터를 내려받을 수 있도록 지원해 데이터 활용성을 높였습니다.

#### 3. 이중 문서화 (`Swagger UI` · `Spring REST Docs`)

- 개발·테스트 검증용 `Swagger UI`와 외부 고객사 전달용 정적 HTML `Spring REST Docs` 문서를 병행 운영해 API 변경 시 문서 유지보수 비용을 줄였습니다.

### 성과 및 기여

- 유료 B2B 터미널 스케줄 API 구축으로 데이터 수익 채널 확보 (**외부 고객사 2곳 도입 문의 및 기능 테스트 진행**)
- `Redis` 도입으로 **평균 응답 속도 약 40% 향상**
- `API Key` 권한 분리 및 `Swagger`/`REST Docs` 문서 자동화로 보안성 강화와 개발·운영 협업 효율 개선

### 현재 관점에서 정리한 API 운영 보완 기준

아래 내용은 당시 구현을 완료한 실적이 아니라, **파일 다운로드와 실시간 갱신 경로가 포함된 B2B API를 현재 백엔드 관점에서 고도화한다면 보완할 기준**입니다.

#### 1. 전체 데이터 다운로드의 메모리·DB 부하 보호

- **문제 인식:** 페이징 파라미터가 없을 때 전체 스케줄을 한 번에 메모리로 읽어 `Excel`로 생성하면 데이터 누적 시 힙 메모리 고갈(OOM)과 DB 장시간 조회 부하가 발생할 수 있습니다.
- **보완 설계:** 조회 기간·최대 행 수 상한을 강제하고, DB 커서 기반 스트리밍 조회와 `CSV` 스트림 / `SXSSFWorkbook` 스트리밍 출력으로 메모리 사용량을 일정 수준으로 고정하겠습니다. 초대형 추출 요청은 비동기 생성 후 요청자 인가가 적용된 만료 다운로드 링크로 분리하겠습니다.

#### 2. 실시간 갱신 API의 업스트림 보호 및 Rate Limiting

- **보완 설계:** 호출 시점에 작업 스케줄 갱신이 수반되는 `Admin` 작업 현황 API는 짧은 TTL 캐시(또는 동일 터미널 동시 요청 병합)와 타임아웃을 적용해 연속 호출 시 업스트림 과부하를 방지하고, 외부 `API Key`별 호출량 제한(Rate Limiting)과 키 회전 정책을 함께 적용하겠습니다.
