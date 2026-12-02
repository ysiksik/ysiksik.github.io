---
layout: post
bigtitle: '빅데이터 분석 및 검색 시스템 구축을 위한 엘라스틱서치'
subtitle: Data Dashboard Workflow 사례
date: '2026-12-02 00:00:11 +0900'
categories:
    - elasticsearch-for-big-data-analysis-and-search
comments: true

---

# Data Dashboard Workflow 사례

# Data Dashboard Workflow 사례
 
* toc
{:toc}

---

### Elastic Stack Data Dashboard Workflow - Apache 로그 수집부터 Kibana 대시보드 구축까지

Elasticsearch는 다양한 시스템에서 발생하는 데이터를 저장하고 검색하며 분석할 수 있는 분산 검색 엔진입니다.

하지만 Elasticsearch에 데이터를 저장하는 것만으로는 실제 서비스의 상태를 직관적으로 파악하기 어렵습니다.

예를 들어 여러 서버에서 웹 애플리케이션을 운영한다고 가정하겠습니다.

각 서버에서는 지속적으로 HTTP 요청과 응답에 대한 접근 로그가 발생합니다.

이러한 로그에는 요청 시간, 클라이언트 IP, 요청 URL, HTTP 상태 코드, 응답 데이터 크기 등의 정보가 포함됩니다.

운영 중인 서비스에서는 다음과 같은 질문에 답할 수 있어야 합니다.

- 현재 웹 서버에는 얼마나 많은 요청이 발생하고 있는가?
- 특정 시간대에 HTTP 500 오류가 증가했는가?
- 가장 많이 호출되는 API는 무엇인가?
- 서버의 CPU와 메모리 사용량은 어떤 추세인가?
- 어느 지역에서 서비스에 접근하고 있는가?
- 평소와 다른 비정상적인 트래픽이 발생했는가?

이러한 정보를 확인하기 위해 서버마다 접속하여 로그를 분석하는 방식은 비효율적입니다.

서버가 증가할수록 로그가 분산되고, 여러 시스템의 상태를 하나의 관점에서 파악하기 어려워지기 때문입니다.

Elastic Stack은 이러한 문제를 해결하기 위한 데이터 수집, 처리, 저장, 분석 및 시각화 기능을 제공합니다.

대표적으로 Filebeat는 로그 파일을 수집하고, Logstash는 수집된 데이터를 정제하고 가공합니다.

Elasticsearch는 데이터를 저장하고 검색 및 집계 기능을 제공하며, Kibana는 이를 다양한 시각화 요소와 대시보드로 표현합니다.

이번 글에서는 이러한 구성 요소들을 연결하여 실제 데이터 분석 환경을 구축하는 과정을 알아보겠습니다.

특히 비정형 데이터인 Apache 접근 로그와 정형 데이터인 국가별 인구 CSV를 각각 수집하여 Elasticsearch에 저장하고, Kibana에서 분석하는 방법을 살펴보겠습니다.

---

### 개념

#### Data Dashboard Workflow란?

**Data Dashboard Workflow는 다양한 데이터 소스에서 데이터를 수집하고, 분석 가능한 형태로 가공한 뒤, 시각화하여 사용자가 필요한 정보를 확인할 수 있도록 만드는 전체적인 처리 과정입니다.**

단순히 차트를 생성하는 작업이 아닙니다.

어떤 데이터를 수집할 것인지 결정하는 단계부터 시작하여, 수집된 데이터의 구조를 정의하고, 검색 및 집계가 가능한 형태로 저장하는 과정까지 포함합니다.

일반적인 Data Dashboard Workflow는 다음과 같이 구성됩니다.

```mermaid
flowchart TD
    A["Data Source"] --> B["Data Collection"]
    B --> C["Data Processing"]
    C --> D["Data Storage"]
    D --> E["Data Analysis"]
    E --> F["Data Visualization"]
    F --> G["Dashboard"]
    G --> H["Monitoring & Decision Making"]
```

각 단계의 역할은 다음과 같습니다.

| 단계 | 주요 역할 | 대표 기술 |
|---|---|---|
| Data Source | 데이터 발생 | Apache, Spring Boot, DB, CSV |
| Data Collection | 데이터 수집 | Filebeat, Elastic Agent |
| Data Processing | 파싱, 변환, 정제 | Logstash, Ingest Pipeline |
| Data Storage | 데이터 저장 및 색인 | Elasticsearch |
| Data Analysis | 검색, 필터링, 집계 | Query DSL, Aggregation, ES\|QL |
| Data Visualization | 데이터를 차트로 표현 | Kibana Lens, Maps |
| Dashboard | 여러 지표를 하나의 화면에 통합 | Kibana Dashboard |
| Monitoring | 시스템 상태 확인 및 이상 감지 | Elastic Observability, Alerting |

이러한 구조의 핵심은 데이터 수집부터 시각화까지 각 단계가 연결되어 있다는 것입니다.

예를 들어 Kibana에서 HTTP 상태 코드별 요청 건수를 분석하려면 Elasticsearch에 HTTP 상태 코드가 적절한 숫자 필드로 저장되어 있어야 합니다.

그런데 원본 로그에서 상태 코드가 추출되지 않았다면 원하는 형태의 집계를 수행하기 어려울 수 있습니다.

따라서 대시보드를 효과적으로 구축하려면 처음부터 최종 분석 목적을 고려하여 데이터를 수집하고 가공해야 합니다.

#### 정형 데이터와 비정형 데이터

데이터 수집 환경을 구축할 때 먼저 이해해야 하는 개념은 데이터의 구조입니다.

일반적으로 데이터는 정형 데이터와 비정형 데이터로 구분할 수 있습니다.

| 구분 | 정형 데이터 | 비정형 데이터 |
|---|---|---|
| 구조 | 미리 정의된 필드와 형식 | 고정된 구조가 없거나 구조가 명시되지 않음 |
| 대표 예시 | CSV, 관계형 DB 테이블 | 로그 문자열, 문서, 이미지 |
| 필드 추출 | 상대적으로 간단함 | 별도의 파싱 과정이 필요할 수 있음 |
| 분석 준비 | 자료형 변환 및 검증 | 필드 추출과 구조화 |
| 대표 처리 기술 | CSV Filter, Mutate | Grok, Dissect |

예를 들어 다음과 같은 Apache 접근 로그가 있다고 가정하겠습니다.

```text
192.0.2.10 - - [02/Dec/2026:13:02:16 +0900] "GET /products/42 HTTP/1.1" 200 1200 "-" "Mozilla/5.0"
```

이 로그에는 여러 정보가 포함되어 있지만 Elasticsearch 입장에서는 하나의 문자열로 전달될 수 있습니다.

이를 분석하기 위해서는 다음과 같은 필드를 추출해야 합니다.

| 필드 | 값 |
|---|---|
| clientip | 192.0.2.10 |
| timestamp | 02/Dec/2026:13:02:16 +0900 |
| http_method | GET |
| uri | /products/42 |
| status_code | 200 |
| response_bytes | 1200 |
| user_agent | Mozilla/5.0 |

이러한 작업을 데이터 파싱(Parsing)이라고 합니다.

반면 다음과 같은 CSV 데이터는 이미 열 단위로 구조화되어 있습니다.

```csv
Country,1980,1981,1982
Country-A,10.0,10.5,11.0
Country-B,20.0,20.5,21.0
```

CSV는 각 열의 의미가 명확하지만 숫자가 문자열로 읽힐 수 있으므로 적절한 자료형 변환이 필요합니다.

즉, 데이터의 구조에 따라 필요한 전처리 방식이 달라집니다.

---

### 왜 사용하는가?

#### 1. 여러 시스템의 데이터를 중앙에서 관리하기 위해

서비스 규모가 커질수록 애플리케이션은 여러 서버와 컨테이너에 분산됩니다.

예를 들어 다음과 같은 환경을 생각해 보겠습니다.

```text
Production Environment
│
├── Web Server 1
│   └── Apache Access Log
│
├── Web Server 2
│   └── Apache Access Log
│
├── Application Server 1
│   └── Spring Boot Log
│
├── Application Server 2
│   └── Spring Boot Log
│
└── Database Server
    └── Database Metrics
```

각 시스템의 로그를 개별적으로 분석하려면 여러 서버에 접속해야 합니다.

하지만 Filebeat와 같은 데이터 수집기를 활용하면 이러한 로그를 Elasticsearch로 중앙화할 수 있습니다.

이렇게 하면 개별 서버에 직접 접속하지 않고도 특정 시간대나 서비스에서 발생한 이벤트를 검색할 수 있습니다.

#### 2. 비정형 데이터를 분석 가능한 형태로 변환하기 위해

일반적인 애플리케이션 로그는 문자열 형태로 생성되는 경우가 많습니다.

문자열 전체를 대상으로 검색하는 것은 가능하지만 특정 필드를 기준으로 집계하려면 데이터를 구조화하는 것이 유리합니다.

예를 들어 HTTP 상태 코드를 숫자로 추출하면 다음과 같은 분석이 가능합니다.

- HTTP 200 응답 건수
- HTTP 400 오류 비율
- HTTP 500 오류 발생 추이
- API 경로별 오류 발생 건수

또한 응답 데이터 크기를 숫자 필드로 변환하면 전체 전송량이나 평균 응답 크기를 집계할 수 있습니다.

#### 3. 시스템의 현재 상태와 과거 추세를 함께 분석하기 위해

운영 환경에서는 현재 상태뿐 아니라 시간에 따른 변화도 중요합니다.

예를 들어 CPU 사용률이 80%라는 사실만으로 시스템에 문제가 있다고 단정할 수는 없습니다.

평소 CPU 사용률이 20%였는데 갑자기 80%로 증가했다면 비정상적인 변화일 가능성이 있습니다.

반면 특정 배치 작업이 실행되는 시간마다 CPU 사용률이 80%까지 증가하는 것이 정상적인 패턴일 수도 있습니다.

따라서 대시보드에서는 현재 지표와 과거 추세를 함께 확인할 수 있어야 합니다.

#### 4. 이상 징후를 빠르게 파악하기 위해

일정한 패턴을 가진 시계열 데이터에서는 갑작스러운 변화가 중요한 신호가 될 수 있습니다.

예를 들어 일반적인 API 요청량이 일정한 범위를 유지하다가 특정 시간대에 급격히 증가했다면 다음과 같은 원인을 조사할 수 있습니다.

- 정상적인 사용자 트래픽 증가
- 마케팅 이벤트
- 외부 시스템의 반복 호출
- 비정상적인 자동화 요청
- 서비스 내부의 재시도 폭증

이러한 분석에 시계열 시각화와 이상 탐지 기능을 활용할 수 있습니다.

---

### 주요 특징

#### 1. 인프라 모니터링과 Kibana Dashboard

Elastic Stack에서는 서버, Docker, Kubernetes 등 다양한 인프라의 로그와 메트릭을 수집하여 시각화할 수 있습니다.

현재는 Elastic Observability의 Infrastructure 및 관련 기능을 통해 인프라 상태를 확인하는 방식이 제공됩니다.

##### 서버 모니터링

서버 모니터링에서는 다음과 같은 지표를 확인할 수 있습니다.

| 지표 | 설명 |
|---|---|
| Host Count | 수집 대상 서버 수 |
| CPU Usage | CPU 사용률 |
| Memory Usage | 메모리 사용량 |
| Disk Usage | 디스크 사용량 |
| Network Traffic | 네트워크 송수신량 |
| Load Average | 시스템 부하 평균 |
| Process | 프로세스 상태 |

예를 들어 전체 서버의 평균 CPU 사용률과 CPU 사용량이 가장 높은 서버를 하나의 화면에서 확인할 수 있습니다.

또한 개별 서버를 선택하여 상세 로그와 메트릭을 분석할 수 있습니다.

##### Docker 모니터링

Docker 환경에서는 컨테이너 단위의 상태를 확인할 수 있습니다.

대표적으로 다음과 같은 정보를 활용할 수 있습니다.

| 지표 | 설명 |
|---|---|
| Running Containers | 실행 중인 컨테이너 수 |
| Stopped Containers | 중단된 컨테이너 수 |
| CPU Usage | 컨테이너별 CPU 사용량 |
| Memory Usage | 컨테이너별 메모리 사용량 |
| Network I/O | 네트워크 송수신량 |
| Container Restarts | 컨테이너 재시작 횟수 |

이러한 데이터를 수집하면 특정 컨테이너에서 리소스 사용량이 급격히 증가했는지 확인할 수 있습니다.

또한 컨테이너 재시작 시점과 애플리케이션 오류 로그를 비교하여 장애 원인을 조사할 수 있습니다.

##### Kubernetes 모니터링

Kubernetes 환경에서는 클러스터의 노드와 워크로드 상태를 모니터링할 수 있습니다.

대표적인 지표는 다음과 같습니다.

| 지표 | 설명 |
|---|---|
| Nodes | Kubernetes 노드 수와 상태 |
| Deployments | Deployment 상태 |
| Pods | Pod 개수 및 상태 |
| Container Restarts | 컨테이너 재시작 |
| CPU / Memory | 리소스 사용량 |
| Network | 네트워크 트래픽 |

예를 들어 전체 노드는 정상적으로 실행 중이지만 특정 Deployment의 Pod에서 반복적인 재시작이 발생할 수 있습니다.

이때 Pod 상태와 컨테이너 로그를 함께 분석하면 애플리케이션 오류인지, 메모리 부족에 따른 종료인지 등을 조사할 수 있습니다.

다만 이러한 정보가 자동으로 생성되는 것은 아닙니다.

Elastic Agent 등의 수집기를 이용하여 Kubernetes 메트릭과 로그를 수집하도록 구성해야 합니다.

---

#### 2. 시계열 데이터 분석

시계열 데이터(Time Series Data)는 시간의 흐름에 따라 기록되는 데이터입니다.

서버 CPU 사용량, 메모리 사용량, 네트워크 트래픽, HTTP 요청량 등이 대표적인 예입니다.

예를 들어 네트워크 송수신량이 다음과 같이 기록되었다고 가정하겠습니다.

| 시간 | Inbound | Outbound |
|---|---:|---:|
| 10:00 | 100 MB | 80 MB |
| 10:05 | 120 MB | 95 MB |
| 10:10 | 150 MB | 110 MB |
| 10:15 | 300 MB | 250 MB |
| 10:20 | 180 MB | 130 MB |

이 데이터를 시계열 차트로 표현하면 10시 15분에 트래픽이 증가했다는 사실을 직관적으로 확인할 수 있습니다.

다만 위 표는 구간별 전송량을 나타내는 예시입니다.

실제 Metricbeat에서 수집하는 누적 Counter를 초당 전송률로 분석하려면 시간에 따른 증가량과 수집 간격을 고려해야 합니다.

##### 시계열 분석의 주요 기능

| 기능 | 설명 |
|---|---|
| Time Series | 시간에 따른 값의 변화 표시 |
| Metric | 하나의 핵심 수치 표시 |
| Top N | 상위 항목 비교 |
| Gauge | 특정 수치의 상태 표시 |
| Markdown / Text | 설명 및 안내 |
| Table | 집계 결과를 표로 표시 |

과거 Kibana에서는 TSVB(Time Series Visual Builder)를 활용해 이러한 시각화를 구성했습니다.

현재는 Lens가 대표적인 시각화 도구이며, 필요에 따라 ES|QL과 다른 시각화 기능도 활용할 수 있습니다.

---

#### 3. 머신러닝 기반 이상 탐지

Elastic Stack은 시계열 데이터의 패턴을 분석하여 이상 징후를 탐지하는 기능도 제공합니다.

일반적인 임계값 기반 모니터링은 특정 수치를 기준으로 이상 여부를 판단합니다.

예를 들어 다음과 같은 조건입니다.

```text
CPU Usage >= 90%
```

반면 머신러닝 기반 이상 탐지는 과거 데이터의 패턴을 분석하여 평소와 다른 변화가 발생했는지 확인합니다.

예를 들어 평소 새벽 시간대의 API 요청량이 매우 적은 서비스에서 특정 새벽 시간대에 요청량이 급증했다면 이상 징후로 판단할 수 있습니다.

이러한 기능은 다음과 같은 상황에서 유용합니다.

- 평소와 다른 트래픽 증가
- 갑작스러운 오류 발생량 증가
- 비정상적인 CPU 사용 패턴
- 네트워크 전송량 급증
- 특정 시간대의 응답 시간 증가

다만 이상 탐지 결과가 특정 장애의 원인을 자동으로 확정하는 것은 아닙니다.

운영자는 관련 로그와 메트릭을 추가로 분석해야 합니다.

또한 Elastic의 머신러닝 기능은 구독 조건에 따라 사용 가능 여부가 달라질 수 있습니다.

---

#### 4. 지도 기반 시각화

Kibana는 지리적 위치 정보를 활용한 시각화 기능도 제공합니다.

예를 들어 다음과 같은 데이터를 지도에 표시할 수 있습니다.

- 국가별 서비스 접근량
- 지역별 사용자 분포
- 국가별 API 요청량
- 물류 거점의 위치
- 네트워크 연결 위치

지도에 데이터를 표시하려면 Elasticsearch에 적절한 지리적 필드가 존재해야 합니다.

대표적으로 `geo_point` 타입을 사용할 수 있습니다.

```json
{
  "location": {
    "lat": 37.5665,
    "lon": 126.9780
  }
}
```

이 데이터는 위도와 경도를 나타냅니다.

다만 IP 주소만 저장했다고 해서 자동으로 정확한 위치 정보가 생성되는 것은 아닙니다.

IP 주소 기반 위치 추정이 필요하다면 GeoIP 처리 등을 통해 지리 정보를 추가해야 합니다.

또한 IP 기반 위치 정보는 근삿값이므로 실제 사용자의 정확한 위치라고 해석해서는 안 됩니다.

---

### 예제

이번에는 실제 Elastic Stack 환경을 구성하여 Apache 접근 로그와 국가별 인구 데이터를 수집하고 시각화하는 방법을 살펴보겠습니다.

전체 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["Apache Access Log"] --> B["Filebeat"]
    B --> C["Logstash"]

    D["Population CSV"] --> E["Logstash File Input"]

    C --> F["Grok / Date / Mutate"]
    E --> G["CSV / Type Conversion"]

    F --> H["Elasticsearch"]
    G --> H

    H --> I["Kibana Discover"]
    H --> J["Kibana Lens"]

    I --> K["Kibana Dashboard"]
    J --> K
```

Apache 접근 로그는 Filebeat를 통해 수집합니다.

Logstash는 전달받은 로그를 Grok으로 파싱하고 Elasticsearch에 저장합니다.

반면 CSV는 Logstash의 File Input으로 직접 읽고 CSV Filter를 통해 구조화합니다.

두 방식의 차이를 비교하면 다음과 같습니다.

| 구분 | Apache 접근 로그 | 국가별 인구 CSV |
|---|---|---|
| 데이터 종류 | 비정형 로그 | 정형 데이터 |
| 수집 도구 | Filebeat | Logstash File Input |
| 전처리 | Grok, Date, Mutate | CSV, 숫자 변환 |
| 저장 대상 | apache-access-* | population |
| 분석 목적 | 웹 트래픽 및 오류 분석 | 국가별 인구 비교 |
| 시각화 | 시계열, 막대, 도넛, 지도 | 막대, 원형 차트 |

---

#### 1. 실행 환경 구성

이번 예제는 Docker Compose를 이용하여 Elasticsearch, Kibana, Logstash, Filebeat를 실행합니다.

예제의 Elastic Stack 버전은 9.5.7로 통일합니다.

기존 Elastic Stack 6.6.0 환경과 현재 9.x 환경에서는 설정 방식에 차이가 있습니다.

대표적인 차이는 다음과 같습니다.

| 항목 | 기존 6.6.0 환경 | 현재 9.x 환경 |
|---|---|---|
| Filebeat 로그 입력 | log | filestream |
| Filebeat 실행 | 개별 실행 파일 | Docker, 패키지, 실행 파일 등 |
| Logstash | Input, Filter, Output | 동일한 기본 구조 |
| Kibana 시각화 | Visualize 중심 | Lens 중심 |
| Index Pattern | Index Pattern | Data View |
| 보안 | 별도 설정 방식 사용 | 기본 보안 기능 통합 |
| 데이터 저장 | 일반 인덱스 중심 | 일반 인덱스 및 Data Stream 활용 |

특히 Filebeat의 `log` Input은 7.16부터 Deprecated되었고 9.0부터 기본적으로 비활성화되었습니다.

따라서 현재 환경에서는 `filestream`을 사용하는 것이 적절합니다.

#### 디렉터리 구성

먼저 다음과 같이 디렉터리를 구성합니다.

```text
elastic-dashboard/
│
├── docker-compose.yml
│
├── filebeat/
│   └── filebeat.yml
│
├── logstash/
│   ├── pipelines.yml
│   │
│   └── pipeline/
│       ├── apache.conf
│       └── population.conf
│
└── data/
    ├── access.log
    └── population.csv
```

각 파일의 역할은 다음과 같습니다.

| 파일 | 역할 |
|---|---|
| docker-compose.yml | 전체 서비스 실행 |
| filebeat.yml | Apache 로그 수집 |
| pipelines.yml | Logstash Pipeline 정의 |
| apache.conf | Apache 로그 파싱 및 저장 |
| population.conf | CSV 데이터 변환 및 저장 |
| access.log | Apache 접근 로그 |
| population.csv | 국가별 인구 데이터 |

디렉터리를 생성합니다.

```bash
mkdir -p elastic-dashboard/filebeat
mkdir -p elastic-dashboard/logstash/pipeline
mkdir -p elastic-dashboard/data

cd elastic-dashboard
```

명령어가 정상적으로 실행되면 위 디렉터리가 생성됩니다.

---

#### 2. Docker Compose 작성

`docker-compose.yml` 파일을 작성합니다.

```yaml
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:9.5.7
    container_name: elasticsearch

    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
      - ES_JAVA_OPTS=-Xms1g -Xmx1g

    ports:
      - "127.0.0.1:9200:9200"

    volumes:
      - elasticsearch-data:/usr/share/elasticsearch/data

    healthcheck:
      test:
        - CMD-SHELL
        - "curl -fsS http://localhost:9200/_cluster/health >/dev/null || exit 1"
      interval: 10s
      timeout: 5s
      retries: 30

  kibana:
    image: docker.elastic.co/kibana/kibana:9.5.7
    container_name: kibana

    depends_on:
      elasticsearch:
        condition: service_healthy

    environment:
      ELASTICSEARCH_HOSTS: "http://elasticsearch:9200"

    ports:
      - "127.0.0.1:5601:5601"

  logstash:
    image: docker.elastic.co/logstash/logstash:9.5.7
    container_name: logstash

    depends_on:
      elasticsearch:
        condition: service_healthy

    environment:
      LS_JAVA_OPTS: "-Xms512m -Xmx512m"

    ports:
      - "127.0.0.1:5044:5044"

    volumes:
      - ./logstash/pipelines.yml:/usr/share/logstash/config/pipelines.yml:ro
      - ./logstash/pipeline:/usr/share/logstash/pipeline:ro
      - ./data:/demo-data:ro
      - logstash-data:/usr/share/logstash/data

  filebeat:
    image: docker.elastic.co/beats/filebeat:9.5.7
    container_name: filebeat

    user: root

    command:
      - filebeat
      - -e
      - --strict.perms=false

    depends_on:
      - logstash

    volumes:
      - ./filebeat/filebeat.yml:/usr/share/filebeat/filebeat.yml:ro
      - ./data:/demo-data:ro
      - filebeat-data:/usr/share/filebeat/data

volumes:
  elasticsearch-data:
  logstash-data:
  filebeat-data:
```

이 구성은 로컬 개발 및 검증 목적입니다.

**`xpack.security.enabled=false`는 보안 기능을 비활성화하는 설정이므로 운영 환경에 그대로 적용해서는 안 됩니다.**

실제 운영 환경에서는 인증, TLS, 접근 제어 등을 구성해야 합니다.

##### 주요 설정 설명

| 설정 | 설명 |
|---|---|
| discovery.type=single-node | 단일 노드 Elasticsearch 실행 |
| xpack.security.enabled=false | 로컬 환경에서 보안 기능 비활성화 |
| ES_JAVA_OPTS | Elasticsearch JVM Heap 설정 |
| 9200 | Elasticsearch HTTP API |
| 5601 | Kibana 웹 인터페이스 |
| 5044 | Logstash Beats Input |
| healthcheck | Elasticsearch 상태 확인 |
| depends_on | 서비스 시작 의존성 |
| volumes | 데이터와 설정 파일 연결 |

여기서 중요한 부분은 네트워크 주소입니다.

Docker Compose 내부에서 컨테이너들은 서비스 이름을 이용하여 통신할 수 있습니다.

따라서 Filebeat가 Logstash로 데이터를 전송할 때는 다음 주소를 사용합니다.

```text
logstash:5044
```

Elasticsearch에 접근할 때는 다음 주소를 사용합니다.

```text
elasticsearch:9200
```

컨테이너 내부에서 `localhost`를 사용하면 해당 컨테이너 자신을 의미합니다.

따라서 서로 다른 컨테이너 사이의 통신에서 무조건 `localhost`를 사용해서는 안 됩니다.

또한 Linux 환경에서는 Elasticsearch 실행을 위해 `vm.max_map_count` 설정이 필요할 수 있습니다.

현재 권장값은 다음과 같습니다.

```bash
sudo sysctl -w vm.max_map_count=1048576
```

이 명령어는 커널의 메모리 매핑 개수 제한을 조정합니다.

정상적으로 적용되면 다음과 같은 형태의 결과가 출력됩니다.

```text
vm.max_map_count = 1048576
```

---

#### 3. Filebeat로 Apache 로그 수집하기

Filebeat는 로그 파일을 읽어 Logstash로 전송하는 역할을 담당합니다.

이번 예제에서는 다음 파일을 수집 대상으로 사용하겠습니다.

```text
/demo-data/access.log
```

##### filebeat.yml

```yaml
filebeat.inputs:
  - type: filestream
    id: apache-access-log
    enabled: true

    paths:
      - /demo-data/access.log

    prospector.scanner.fingerprint.length: 64

    fields:
      service_name: apache
      environment: local

    fields_under_root: true

output.logstash:
  hosts:
    - "logstash:5044"

logging.level: info
```

각 설정의 의미는 다음과 같습니다.

| 설정 | 설명 |
|---|---|
| filebeat.inputs | 데이터 입력 정의 |
| type: filestream | 파일 로그 수집 |
| id | Input 고유 식별자 |
| paths | 수집 대상 로그 파일 |
| fingerprint.length | 파일 식별을 위한 Fingerprint 길이 |
| fields | 이벤트에 추가할 필드 |
| fields_under_root | 추가 필드를 최상위에 배치 |
| output.logstash | Logstash 출력 설정 |
| hosts | Logstash 주소 |
| logging.level | 로그 출력 수준 |

##### filestream의 Fingerprint

현재 Filebeat에서는 파일을 식별하기 위해 Fingerprint 방식을 기본으로 사용합니다.

기본적으로 파일의 처음 1,024바이트를 활용합니다.

따라서 파일이 너무 작으면 수집이 시작되지 않을 수 있습니다.

이번 예제에서는 소량의 로그 데이터도 확인할 수 있도록 다음과 같이 설정했습니다.

```yaml
prospector.scanner.fingerprint.length: 64
```

이 설정은 Fingerprint 계산에 사용하는 길이를 64바이트로 변경합니다.

실제 운영 환경에서는 파일 크기와 내용의 고유성을 고려하여 적절한 값을 사용해야 합니다.

또한 운영 중 Fingerprint 설정을 변경하면 기존 파일을 다시 수집하는 상황이 발생할 수 있으므로 주의해야 합니다.

##### Filebeat와 Logstash 연결

Filebeat의 출력 설정은 다음과 같습니다.

```yaml
output.logstash:
  hosts:
    - "logstash:5044"
```

이는 Filebeat가 Logstash의 5044 포트로 이벤트를 전달한다는 의미입니다.

Logstash에서도 동일한 포트로 데이터를 수신하도록 설정해야 합니다.

---

#### 4. Logstash Pipeline 구성

Logstash는 Input, Filter, Output 구조를 사용합니다.

```mermaid
flowchart TD
    A["Input"] --> B["Filter"]
    B --> C["Output"]

    A1["Beats / File / Kafka"] --> A
    B --> B1["Grok / CSV / Mutate"]
    B1 --> C
    C --> C1["Elasticsearch / stdout"]
```

각 단계는 다음과 같은 역할을 수행합니다.

| 구분 | 역할 |
|---|---|
| Input | 데이터를 수신 |
| Filter | 데이터 추출, 변환, 정제 |
| Output | 처리된 데이터를 외부 시스템에 전달 |

이번 예제에서는 Apache 로그와 CSV 데이터를 서로 다른 Pipeline에서 처리합니다.

그 이유는 두 데이터의 입력 구조와 처리 방식이 다르기 때문입니다.

##### pipelines.yml

```yaml
- pipeline.id: apache
  path.config: "/usr/share/logstash/pipeline/apache.conf"
  pipeline.workers: 1

- pipeline.id: population
  path.config: "/usr/share/logstash/pipeline/population.conf"
  pipeline.workers: 1
```

이 설정은 두 개의 Pipeline을 생성합니다.

`apache` Pipeline은 Apache 접근 로그를 처리합니다.

`population` Pipeline은 CSV 데이터를 처리합니다.

각 Pipeline의 설정 파일을 분리하면 데이터 종류별로 독립적인 파싱과 출력 설정을 관리할 수 있습니다.

특히 CSV Pipeline에서 `pipeline.workers: 1`을 설정한 이유는 CSV Filter의 `skip_header` 기능을 안정적으로 사용하기 위해서입니다.

---

#### 5. Apache 접근 로그 생성

먼저 예제용 Apache 접근 로그를 생성하겠습니다.

`data/access.log` 파일에 다음 내용을 저장합니다.

```text
192.0.2.10 - - [02/Dec/2026:13:02:16 +0900] "GET /products/42 HTTP/1.1" 200 1200 "-" "Mozilla/5.0"
198.51.100.20 - - [02/Dec/2026:13:02:18 +0900] "POST /orders HTTP/1.1" 500 512 "https://example.org/" "curl/8.0"
203.0.113.30 - - [02/Dec/2026:13:02:20 +0900] "GET /products HTTP/1.1" 200 2048 "-" "Mozilla/5.0"
```

위 IP 주소는 예제용으로 예약된 주소입니다.

실제 사용자 IP나 위치 정보가 아닙니다.

Apache 접근 로그는 일반적으로 다음과 같은 정보를 포함합니다.

```text
Client IP
    |
    v
Timestamp
    |
    v
HTTP Method
    |
    v
Request URI
    |
    v
HTTP Status
    |
    v
Response Bytes
```

하지만 실제 로그에서는 이러한 데이터가 하나의 문자열에 포함되어 있습니다.

따라서 각 필드를 추출하는 파싱 과정이 필요합니다.

---

#### 6. Logstash Grok으로 Apache 로그 파싱

Grok은 정규표현식 기반의 패턴을 이용하여 문자열에서 특정 데이터를 추출하는 기능입니다.

Logstash는 HTTP 로그 등에서 자주 사용하는 패턴을 기본으로 제공합니다.

대표적으로 다음과 같은 패턴이 있습니다.

| 패턴 | 설명 |
|---|---|
| IP | IP 주소 |
| IPORHOST | IP 주소 또는 호스트 |
| WORD | 단어 형태의 문자열 |
| NUMBER | 숫자 |
| HTTPDATE | HTTP 로그 날짜 |
| NOTSPACE | 공백이 없는 문자열 |
| DATA | 임의의 문자열 |
| COMBINEDAPACHELOG | Apache Combined Log |

Apache Combined Log는 접근 로그에서 자주 사용하는 형식입니다.

따라서 모든 필드를 직접 정규표현식으로 작성하지 않고도 기본 패턴을 이용하여 데이터를 추출할 수 있습니다.

##### apache.conf

```ruby
input {
  beats {
    port => 5044
  }
}

filter {
  grok {
    ecs_compatibility => "disabled"

    match => {
      "message" => "%{COMBINEDAPACHELOG}"
    }

    tag_on_failure => ["_apache_grok_failure"]
  }

  if !("_apache_grok_failure" in [tags]) {

    date {
      match => [
        "timestamp",
        "dd/MMM/yyyy:HH:mm:ss Z"
      ]

      locale => "en"
      target => "@timestamp"
    }

    mutate {
      rename => {
        "verb" => "http_method"
        "request" => "uri"
        "response" => "status_code"
        "bytes" => "response_bytes"
        "agent" => "user_agent"
      }

      convert => {
        "status_code" => "integer"
        "response_bytes" => "integer"
      }

      remove_field => [
        "timestamp",
        "ident",
        "auth",
        "httpversion",
        "@version"
      ]
    }
  }
}

output {
  if !("_apache_grok_failure" in [tags]) {

    elasticsearch {
      hosts => ["http://elasticsearch:9200"]

      index => "apache-access-%{+yyyy.MM}"

      data_stream => false
      ilm_enabled => false
    }

  } else {

    stdout {
      codec => rubydebug
    }
  }
}
```

이 설정은 Apache 접근 로그를 수신하고 파싱한 뒤 Elasticsearch에 저장합니다.

##### Input 단계

```ruby
input {
  beats {
    port => 5044
  }
}
```

Logstash는 5044 포트에서 Filebeat가 전달하는 이벤트를 수신합니다.

Filebeat에서는 다음 설정을 사용했습니다.

```yaml
output.logstash:
  hosts:
    - "logstash:5044"
```

따라서 Filebeat의 출력과 Logstash의 입력이 연결됩니다.

##### Grok Filter

```ruby
grok {
  ecs_compatibility => "disabled"

  match => {
    "message" => "%{COMBINEDAPACHELOG}"
  }
}
```

이 설정은 `message` 필드에 저장된 Apache 로그를 파싱합니다.

`COMBINEDAPACHELOG`는 일반적인 Apache Combined Log 형식을 처리하기 위한 패턴입니다.

`ecs_compatibility`를 `disabled`로 설정한 이유는 기존 방식의 필드 이름을 유지하기 위해서입니다.

현재 Logstash에서는 ECS 호환 모드에 따라 Grok 결과의 필드 이름이 달라질 수 있습니다.

이번 예제에서는 필드를 이해하기 쉽도록 기존 형태를 사용합니다.

##### Date Filter

```ruby
date {
  match => [
    "timestamp",
    "dd/MMM/yyyy:HH:mm:ss Z"
  ]

  locale => "en"
  target => "@timestamp"
}
```

이 설정은 Apache 로그의 날짜 문자열을 Elasticsearch의 시간 필드로 변환합니다.

예를 들어 다음 문자열이 있다고 가정하겠습니다.

```text
02/Dec/2026:13:02:16 +0900
```

이 값은 한국 시간으로 2026년 12월 2일 13시 2분 16초를 의미합니다.

Elasticsearch에서는 이를 UTC 기준으로 표현할 수 있습니다.

```text
2026-12-02T04:02:16.000Z
```

이처럼 원본 로그에 기록된 시간과 수집 시각을 구분하는 것이 중요합니다.

Date Filter를 적용하지 않으면 실제 이벤트 발생 시간이 아니라 Logstash에서 이벤트를 처리한 시간이 `@timestamp`로 사용될 수 있습니다.

##### Mutate Filter

```ruby
mutate {
  rename => {
    "verb" => "http_method"
    "request" => "uri"
    "response" => "status_code"
    "bytes" => "response_bytes"
  }

  convert => {
    "status_code" => "integer"
    "response_bytes" => "integer"
  }
}
```

Mutate Filter는 필드 이름을 변경하거나 자료형을 변환하는 데 사용합니다.

예를 들어 `response`라는 필드를 `status_code`로 변경합니다.

또한 문자열로 추출된 HTTP 상태 코드를 숫자로 변환합니다.

이렇게 해야 다음과 같은 범위 검색과 집계가 가능합니다.

```json
GET apache-access-*/_search
{
  "query": {
    "range": {
      "status_code": {
        "gte": 500
      }
    }
  }
}
```

이 쿼리는 HTTP 상태 코드가 500 이상인 문서를 조회합니다.

##### Elasticsearch Output

```ruby
elasticsearch {
  hosts => ["http://elasticsearch:9200"]

  index => "apache-access-%{+yyyy.MM}"

  data_stream => false
  ilm_enabled => false
}
```

이 설정은 처리된 이벤트를 Elasticsearch에 저장합니다.

`index`는 저장할 인덱스의 이름을 지정합니다.

날짜 표현식을 사용했기 때문에 이벤트의 `@timestamp`를 기준으로 월별 인덱스 이름이 만들어집니다.

예를 들어 다음과 같은 인덱스가 생성될 수 있습니다.

```text
apache-access-2026.12
apache-access-2027.01
apache-access-2027.02
```

이 방식은 월별로 데이터를 구분하여 저장하는 예제입니다.

`data_stream => false`는 일반적인 인덱스 기반 출력을 사용하도록 설정합니다.

`ilm_enabled => false`는 이 예제에서 Logstash Output의 자동 ILM 설정을 사용하지 않도록 합니다.

실제 운영 환경에서는 데이터 증가량과 보관 기간을 고려하여 Data Stream이나 ILM을 사용하는 것이 좋습니다.

또한 날짜 기반 인덱스 이름은 이벤트의 UTC 시간에 영향을 받을 수 있으므로, 서비스의 날짜 기준과 인덱스 분리 기준을 구분해야 합니다.

---

#### 7. Apache 로그의 파싱 결과 확인

앞에서 작성한 Grok Filter가 정상적으로 동작한다면 다음과 같은 구조의 데이터를 얻을 수 있습니다.

```json
{
  "@timestamp": "2026-12-02T04:02:16.000Z",
  "clientip": "192.0.2.10",
  "http_method": "GET",
  "uri": "/products/42",
  "status_code": 200,
  "response_bytes": 1200,
  "user_agent": "\"Mozilla/5.0\""
}
```

위 JSON은 핵심 필드만 표현한 예상 결과입니다.

실제 이벤트에는 Filebeat와 Logstash에서 추가한 다른 필드도 포함될 수 있습니다.

또한 Grok의 `referrer`와 `agent` 계열 필드에는 원본 로그의 따옴표가 포함될 수 있습니다.

따라서 실제 운영 환경에서는 필요에 따라 문자열 정제 과정을 추가할 수 있습니다.

##### Grok 실패 처리

Grok 패턴과 실제 로그 형식이 일치하지 않으면 파싱에 실패할 수 있습니다.

예를 들어 Apache 로그 형식이 다음과 같이 다르다면 문제가 발생할 수 있습니다.

```text
192.0.2.10 GET /products 200
```

앞에서 사용한 `COMBINEDAPACHELOG` 패턴은 이 형식과 일치하지 않습니다.

따라서 Grok 파싱을 실패할 수 있습니다.

이러한 문제를 확인하기 위해 다음 설정을 사용했습니다.

```ruby
tag_on_failure => ["_apache_grok_failure"]
```

파싱에 실패하면 지정한 태그가 추가됩니다.

이후 Output에서 실패한 데이터를 별도로 출력하도록 구성했습니다.

운영 환경에서는 이러한 데이터를 별도의 인덱스나 Dead Letter 처리 경로로 전달하는 방식도 고려할 수 있습니다.

다만 Logstash의 Dead Letter Queue가 모든 Grok 실패를 자동으로 수집하는 것은 아닙니다.

파싱 실패 이벤트를 별도로 보관하려면 명시적인 처리 구조가 필요합니다.

---

#### 8. Elasticsearch Mapping 정의

데이터를 저장하기 전에 필드의 자료형을 정의하는 것이 좋습니다.

특히 HTTP 상태 코드는 숫자로, 클라이언트 IP는 IP 타입으로 정의하는 것이 적절합니다.

Kibana Dev Tools Console에서 다음 요청을 실행합니다.

```json
PUT _index_template/apache-access-template
{
  "index_patterns": [
    "apache-access-*"
  ],
  "template": {
    "settings": {
      "number_of_shards": 1,
      "number_of_replicas": 0
    },
    "mappings": {
      "properties": {
        "@timestamp": {
          "type": "date"
        },
        "clientip": {
          "type": "ip"
        },
        "http_method": {
          "type": "keyword"
        },
        "uri": {
          "type": "keyword"
        },
        "status_code": {
          "type": "integer"
        },
        "response_bytes": {
          "type": "long"
        },
        "client_geo": {
          "properties": {
            "location": {
              "type": "geo_point"
            }
          }
        }
      }
    }
  }
}
```

이 Template은 `apache-access-*` 패턴에 일치하는 새로운 인덱스에 적용됩니다.

다만 이미 생성된 인덱스에 Mapping이 자동으로 소급 적용되는 것은 아닙니다.

따라서 데이터가 처음 저장되기 전에 Template을 생성해야 합니다.

여기서는 단일 노드 환경을 사용하므로 Replica 수를 0으로 설정했습니다.

실제 운영 환경에서는 장애 대응 요구사항과 데이터 노드 구성을 고려하여 Replica 수를 결정해야 합니다.

---

#### 9. 국가별 인구 CSV 데이터 수집

이번에는 Apache 로그와 달리 CSV 형태의 데이터를 수집하겠습니다.

CSV는 Comma-Separated Values의 약자로, 쉼표를 이용하여 데이터를 구분하는 형식입니다.

예를 들어 국가별 인구 데이터는 다음과 같은 구조를 가질 수 있습니다.

| Country | 1980 | 1981 | 1982 | ... | 2010 |
|---|---:|---:|---:|---|---:|
| Country-A | 10.0 | 10.5 | 11.0 | ... | 25.0 |
| Country-B | 18.0 | 18.3 | 18.6 | ... | 27.0 |
| Country-C | 30.0 | 30.2 | 30.3 | ... | 34.5 |

위 수치는 실제 국가의 인구 통계가 아닌 데이터 구조를 설명하기 위한 가상 데이터입니다.

단위는 백만 명으로 가정하겠습니다.

원본 데이터와 동일한 구조로 1980년부터 2010년까지의 열을 생성해 보겠습니다.

##### CSV 예제 데이터 생성

다음 Python 코드를 실행하면 예제용 CSV 파일이 생성됩니다.

```python
import csv
from pathlib import Path

output = Path("data/population.csv")

years = list(range(1980, 2011))

countries = [
    ("Country-A", 10.0, 0.5),
    ("Country-B", 18.0, 0.3),
    ("Country-C", 30.0, 0.15),
]

with output.open("w", newline="", encoding="utf-8") as file:
    writer = csv.writer(file)

    writer.writerow(["Country"] + years)

    for country, base, increase in countries:
        populations = [
            round(base + (year - 1980) * increase, 2)
            for year in years
        ]

        writer.writerow([country] + populations)

print(f"Created: {output}")
```

실행 명령어는 다음과 같습니다.

```bash
python3 create_population.py
```

정상적으로 실행되면 다음과 같은 메시지가 출력됩니다.

```text
Created: data/population.csv
```

생성된 CSV 파일에는 국가 이름과 1980년부터 2010년까지의 인구 데이터가 포함됩니다.

실제 데이터를 사용할 때는 데이터 소스의 열 이름, 숫자 형식, 결측값, 단위 등을 확인해야 합니다.

---

#### 10. Logstash File Input으로 CSV 읽기

Logstash는 File Input을 통해 파일에 저장된 데이터를 읽을 수 있습니다.

기존 설정에서는 다음과 같은 옵션을 활용했습니다.

```ruby
input {
  file {
    path => "/home/linux/populationbycountry19802010millions.csv"

    start_position => "beginning"

    sincedb_path => "/dev/null"
  }
}
```

각 설정의 의미를 살펴보겠습니다.

##### path

수집할 파일의 경로를 지정합니다.

```ruby
path => "/home/linux/populationbycountry19802010millions.csv"
```

절대 경로를 사용하면 실행 환경에 따라 현재 작업 디렉터리가 달라지는 문제를 줄일 수 있습니다.

##### start_position

File Input이 새로운 파일을 처음 발견했을 때 어디부터 읽을지 지정합니다.

```ruby
start_position => "beginning"
```

대표적인 값은 다음과 같습니다.

| 값 | 의미 |
|---|---|
| beginning | 파일의 처음부터 읽기 |
| end | 파일의 마지막 위치부터 읽기 |

다만 `start_position`은 새로운 파일을 처음 발견했을 때 적용됩니다.

이미 읽은 위치가 Sincedb에 기록되어 있다면 해당 위치를 기준으로 읽습니다.

##### sincedb_path

Logstash는 File Input에서 파일의 읽기 위치를 관리하기 위해 Sincedb를 사용합니다.

```ruby
sincedb_path => "/dev/null"
```

Linux의 `/dev/null`을 지정하면 읽기 위치가 파일에 영구적으로 저장되지 않습니다.

따라서 Logstash를 재시작했을 때 파일을 다시 읽게 될 수 있습니다.

이 방식은 반복적인 데이터 확인에는 편리하지만 운영 환경에서 중복 데이터를 생성할 위험이 있습니다.

따라서 실제 운영 환경에서는 읽기 위치를 영구적으로 관리하는 것이 좋습니다.

이번 Docker Compose 예제에서는 다음과 같은 파일을 사용하겠습니다.

```text
/usr/share/logstash/data/population.sincedb
```

또한 완성된 CSV 파일을 한 번 읽는 목적이므로 File Input의 `read` 모드를 사용합니다.

`read` 모드에서는 파일을 처음부터 읽는 방식이 적용되므로 `start_position`을 별도로 지정하지 않아도 됩니다.

---

#### 11. Logstash CSV Filter

CSV Filter는 쉼표로 구분된 데이터를 개별 필드로 변환합니다.

예를 들어 다음 데이터가 있다고 가정하겠습니다.

```csv
Country-A,10.0,10.5,11.0
```

이를 다음과 같이 변환할 수 있습니다.

```json
{
  "Country": "Country-A",
  "1980": 10.0,
  "1981": 10.5,
  "1982": 11.0
}
```

여기서 중요한 것은 숫자형 데이터의 변환입니다.

CSV 파일에서 읽은 값은 기본적으로 문자열로 처리될 수 있습니다.

따라서 숫자로 집계하려면 적절한 타입으로 변환해야 합니다.

##### population.conf

```ruby
input {
  file {
    path => "/demo-data/population.csv"

    mode => "read"

    sincedb_path => "/usr/share/logstash/data/population.sincedb"

    add_field => {
      "dataset" => "population"
    }
  }
}

filter {
  csv {
    ecs_compatibility => "disabled"

    separator => ","

    columns => [
      "Country",
      "1980",
      "1981",
      "1982",
      "1983",
      "1984",
      "1985",
      "1986",
      "1987",
      "1988",
      "1989",
      "1990",
      "1991",
      "1992",
      "1993",
      "1994",
      "1995",
      "1996",
      "1997",
      "1998",
      "1999",
      "2000",
      "2001",
      "2002",
      "2003",
      "2004",
      "2005",
      "2006",
      "2007",
      "2008",
      "2009",
      "2010"
    ]

    skip_header => true
  }

  mutate {
    convert => {
      "1980" => "float"
      "1981" => "float"
      "1982" => "float"
      "1983" => "float"
      "1984" => "float"
      "1985" => "float"
      "1986" => "float"
      "1987" => "float"
      "1988" => "float"
      "1989" => "float"
      "1990" => "float"
      "1991" => "float"
      "1992" => "float"
      "1993" => "float"
      "1994" => "float"
      "1995" => "float"
      "1996" => "float"
      "1997" => "float"
      "1998" => "float"
      "1999" => "float"
      "2000" => "float"
      "2001" => "float"
      "2002" => "float"
      "2003" => "float"
      "2004" => "float"
      "2005" => "float"
      "2006" => "float"
      "2007" => "float"
      "2008" => "float"
      "2009" => "float"
      "2010" => "float"
    }

    strip => ["Country"]

    remove_field => [
      "message",
      "@version"
    ]
  }
}

output {
  if "_csvparsefailure" not in [tags] and [Country] {

    elasticsearch {
      hosts => ["http://elasticsearch:9200"]

      index => "population"

      document_id => "%{Country}"

      data_stream => false
      ilm_enabled => false
    }

  } else {

    stdout {
      codec => rubydebug
    }
  }
}
```

이 설정은 CSV 파일을 읽어 각 열을 필드로 변환한 후 Elasticsearch에 저장합니다.

##### separator

```ruby
separator => ","
```

CSV에서 각 값을 구분하는 문자를 지정합니다.

여기서는 쉼표를 사용합니다.

##### columns

```ruby
columns => [
  "Country",
  "1980",
  "1981",
  "1982"
]
```

각 열의 이름을 정의합니다.

실제 예제에서는 1980년부터 2010년까지 총 31개 연도 필드를 모두 지정했습니다.

##### skip_header

```ruby
skip_header => true
```

CSV 파일의 첫 번째 헤더 행을 데이터로 처리하지 않도록 설정합니다.

이번 예제에서는 `columns`를 직접 지정했기 때문에 헤더와 동일한 행을 건너뛸 수 있습니다.

이 옵션은 Pipeline Worker가 1개인 환경에서 사용해야 합니다.

따라서 `pipelines.yml`에서 `pipeline.workers: 1`로 설정했습니다.

##### convert

```ruby
convert => {
  "1980" => "float"
  "1981" => "float"
}
```

문자열로 읽은 값을 숫자로 변환합니다.

예를 들어 다음과 같은 문자열이 있습니다.

```text
"10.5"
```

이를 다음과 같은 숫자로 변환합니다.

```text
10.5
```

숫자로 변환하면 Elasticsearch에서 다음과 같은 작업을 수행할 수 있습니다.

- 평균 계산
- 합계 계산
- 최댓값 및 최솟값 계산
- 숫자 범위 검색
- 시계열 및 막대 차트 시각화

다만 인구 데이터가 백만 명 단위의 소수로 표현되었다면 이를 실제 인구수와 혼동해서는 안 됩니다.

또한 실제 정밀한 통계 분석에서는 `float`의 정밀도와 원본 데이터의 단위를 고려해야 합니다.

##### document_id

```ruby
document_id => "%{Country}"
```

이 설정은 국가 이름을 Elasticsearch 문서 ID로 사용합니다.

예를 들어 `Country-A`라는 국가 데이터가 이미 저장되어 있다면 같은 ID로 다시 저장할 때 기존 문서를 대체할 수 있습니다.

따라서 단순 재수집으로 인해 동일 국가의 문서가 무한히 증가하는 상황을 줄일 수 있습니다.

다만 이 예제는 국가별로 문서가 하나씩 존재한다는 전제를 사용합니다.

같은 국가에 여러 연도별 문서가 존재하는 구조라면 국가 이름만으로 문서 ID를 구성해서는 안 됩니다.

---

#### 12. Elasticsearch에 Population 인덱스 생성

CSV 데이터를 저장하기 전에 인덱스를 생성하겠습니다.

```json
PUT population
{
  "mappings": {
    "properties": {
      "Country": {
        "type": "keyword"
      },
      "1980": {
        "type": "double"
      },
      "2010": {
        "type": "double"
      }
    }
  }
}
```

이 설정은 국가 이름을 `keyword`로 저장합니다.

또한 1980년과 2010년 인구 값을 숫자형 필드로 저장합니다.

나머지 연도 필드는 이번 예제에서 Dynamic Mapping을 통해 생성될 수 있습니다.

실제 운영 환경에서는 모든 연도 필드의 자료형을 명시적으로 정의하는 것이 더 안정적입니다.

특히 국가별 인구 데이터를 반복적으로 적재하거나 다른 데이터 소스와 결합한다면 필드 타입을 일관되게 관리하는 것이 중요합니다.

---

#### 13. Docker Compose 실행

모든 설정 파일과 예제 데이터를 준비했다면 Docker Compose를 실행합니다.

먼저 Elasticsearch와 Kibana를 실행합니다.

```bash
docker compose up -d elasticsearch kibana
```

이 명령은 Elasticsearch와 Kibana를 백그라운드에서 실행합니다.

정상적으로 실행되었는지 확인합니다.

```bash
docker compose ps
```

Elasticsearch와 Kibana 컨테이너가 실행 상태인지 확인할 수 있습니다.

Elasticsearch API를 호출합니다.

```bash
curl http://localhost:9200
```

정상적으로 연결되면 Elasticsearch의 클러스터 이름과 버전 정보 등을 포함한 JSON 응답이 반환됩니다.

이후 앞에서 설명한 Apache Index Template과 Population 인덱스를 생성합니다.

설정이 완료되면 Logstash와 Filebeat를 실행합니다.

```bash
docker compose up -d logstash filebeat
```

이 명령은 Logstash와 Filebeat를 실행합니다.

Logstash는 앞에서 정의한 두 개의 Pipeline을 실행합니다.

Filebeat는 Apache 접근 로그를 읽어 Logstash로 전송합니다.

##### 실행 로그 확인

Logstash의 로그를 확인합니다.

```bash
docker compose logs -f logstash
```

이 명령은 Logstash 컨테이너의 로그를 지속적으로 출력합니다.

Filebeat의 로그도 확인할 수 있습니다.

```bash
docker compose logs -f filebeat
```

Filebeat가 Logstash에 연결하지 못했다면 연결 오류가 표시될 수 있습니다.

또한 Filebeat와 Logstash의 시작 시점이 다를 수 있으므로 초기 연결 재시도가 발생할 수도 있습니다.

##### 설정 검증

Logstash 설정의 문법을 확인하려면 다음과 같이 실행할 수 있습니다.

```bash
docker compose exec logstash \
  bin/logstash --config.test_and_exit \
  -f /usr/share/logstash/pipeline/apache.conf
```

이 명령은 지정한 Logstash 설정 파일의 문법과 구성 유효성을 검사하는 데 사용합니다.

정상적인 설정이라면 설정 검증에 성공했다는 메시지를 확인할 수 있습니다.

다만 설정 검증에 성공했다고 해서 Elasticsearch에 데이터가 정상적으로 저장되었다는 의미는 아닙니다.

실제 데이터 수집과 색인 결과를 별도로 확인해야 합니다.

---

#### 14. Elasticsearch에서 Apache 로그 확인

이제 Kibana Dev Tools Console에서 저장된 데이터를 조회하겠습니다.

##### 인덱스 확인

```http
GET _cat/indices?v
```

정상적으로 데이터가 저장되었다면 다음과 같은 인덱스를 확인할 수 있습니다.

```text
apache-access-2026.12
population
```

실제 인덱스 이름은 이벤트의 시간과 설정에 따라 달라질 수 있습니다.

##### Apache 로그 조회

```json
GET apache-access-*/_search
{
  "query": {
    "match_all": {}
  }
}
```

이 쿼리는 Apache 접근 로그 인덱스에 저장된 문서를 검색합니다.

##### HTTP 500 오류 조회

```json
GET apache-access-*/_search
{
  "query": {
    "range": {
      "status_code": {
        "gte": 500
      }
    }
  }
}
```

이 쿼리는 HTTP 상태 코드가 500 이상인 문서를 조회합니다.

##### 요청 URL별 집계

```json
GET apache-access-*/_search
{
  "size": 0,
  "aggs": {
    "requests_by_uri": {
      "terms": {
        "field": "uri",
        "size": 10
      }
    }
  }
}
```

이 쿼리는 URI별 요청 건수를 집계합니다.

이를 통해 가장 많이 호출된 API를 확인할 수 있습니다.

다만 실제 서비스에서 URI에 사용자 ID나 주문 ID와 같은 동적 값이 포함된다면 동일한 API가 여러 URI로 나누어 집계될 수 있습니다.

예를 들어 다음과 같은 요청입니다.

```text
/orders/1001
/orders/1002
/orders/1003
```

이러한 경우에는 실제 요청 URI뿐 아니라 `/orders/{id}`와 같은 정규화된 API 경로를 별도 필드로 저장하는 것이 유용합니다.

---

#### 15. Elasticsearch에서 Population 데이터 확인

이번에는 국가별 인구 데이터를 조회하겠습니다.

```json
GET population/_search
{
  "query": {
    "match_all": {}
  }
}
```

정상적으로 저장되었다면 국가별 문서를 확인할 수 있습니다.

##### 2010년 인구 기준 정렬

```json
GET population/_search
{
  "size": 10,
  "sort": [
    {
      "2010": {
        "order": "desc"
      }
    }
  ]
}
```

이 쿼리는 2010년 인구를 기준으로 내림차순 정렬합니다.

예제 데이터에서는 Country-C가 가장 높은 인구 값을 가지도록 구성했습니다.

##### 국가별 인구 집계

```json
GET population/_search
{
  "size": 0,
  "aggs": {
    "population_by_country": {
      "terms": {
        "field": "Country",
        "size": 10
      },
      "aggs": {
        "population_2010": {
          "sum": {
            "field": "2010"
          }
        }
      }
    }
  }
}
```

이 쿼리는 국가별 2010년 인구 값을 집계합니다.

여기서 한 국가에 하나의 문서만 존재한다면 Sum 결과가 해당 국가의 인구 값과 같습니다.

하지만 같은 국가의 문서가 중복으로 저장되어 있다면 Sum 결과도 중복 계산될 수 있습니다.

따라서 국가별 문서의 고유성과 중복 적재 여부를 확인해야 합니다.

---

### Kibana Dashboard 구성

#### 1. Data View 생성

Elasticsearch에 데이터가 저장되었다면 Kibana에서 Data View를 생성할 수 있습니다.

Data View는 Kibana에서 조회할 인덱스 또는 데이터 스트림의 범위를 정의하는 기능입니다.

이번 예제에서는 두 개의 Data View를 생성합니다.

| Data View | Index Pattern | Time Field |
|---|---|---|
| Apache Access Logs | apache-access-* | @timestamp |
| Population | population | 없음 |

Apache 접근 로그는 시간에 따라 발생하는 이벤트입니다.

따라서 `@timestamp`를 시간 필드로 지정합니다.

반면 국가별 인구 CSV는 연도별 값을 각각 별도의 숫자 필드로 저장한 구조입니다.

따라서 현재 예제에서는 별도의 Time Field를 지정하지 않습니다.

이 차이는 Dashboard에서 중요합니다.

Apache 로그는 Kibana의 Time Picker로 시간 범위를 변경할 수 있지만, Population 데이터는 동일한 방식으로 시간 필터링되지 않습니다.

---

#### 2. Apache 접근 로그 Dashboard

Apache 접근 로그를 활용하면 다음과 같은 지표를 구성할 수 있습니다.

| 지표 | 시각화 유형 | 집계 방식 |
|---|---|---|
| 전체 요청 수 | Metric | Count |
| HTTP 500 오류 수 | Metric | Count + Filter |
| 시간별 요청량 | Line Chart | Date Histogram |
| HTTP 상태 코드 분포 | Donut Chart | Terms |
| API 경로별 요청량 | Bar Chart | Terms |
| 응답 데이터 크기 | Metric | Sum |
| 요청 발생 지역 | Maps | GeoIP 위치 정보 |

##### 전체 요청 수

전체 요청 수는 Count Aggregation으로 계산합니다.

```text
Metric: Count
```

이 값은 선택한 시간 범위 내에 존재하는 로그 문서 수를 나타냅니다.

단, 한 요청이 여러 로그로 기록되는 구조라면 문서 수와 실제 요청 수가 일치하지 않을 수 있습니다.

##### HTTP 상태 코드 분포

HTTP 상태 코드별 요청 비율을 Donut Chart로 표시할 수 있습니다.

```text
Metric: Count

Breakdown:
  Field: status_code
```

이렇게 하면 전체 요청 중 200, 404, 500 등의 상태 코드가 차지하는 비율을 확인할 수 있습니다.

##### 시간별 요청량

시간에 따른 요청 건수의 변화를 확인하려면 Date Histogram을 사용할 수 있습니다.

```text
Horizontal Axis:
  @timestamp

Vertical Axis:
  Count
```

이렇게 구성하면 특정 시간대의 트래픽 증가 여부를 확인할 수 있습니다.

##### API별 요청량

Terms Aggregation을 이용하면 URI별 요청 건수를 비교할 수 있습니다.

```text
Horizontal Axis:
  uri

Vertical Axis:
  Count
```

요청 건수가 많은 API를 확인하면 특정 기능에 트래픽이 집중되고 있는지 파악하는 데 도움이 됩니다.

---

#### 3. GeoIP를 활용한 지도 시각화

Apache 접근 로그에는 클라이언트 IP 주소가 포함될 수 있습니다.

이 IP 주소를 이용하여 지리적 위치 정보를 추정할 수 있습니다.

Logstash에서는 GeoIP Filter를 사용할 수 있습니다.

```ruby
geoip {
  source => "clientip"

  target => "client_geo"

  ecs_compatibility => "disabled"
}
```

이 설정은 클라이언트 IP를 기준으로 위치 정보를 조회하고 관련 필드를 추가합니다.

성공적으로 위치 정보를 얻었다면 다음과 같은 구조를 활용할 수 있습니다.

```json
{
  "client_geo": {
    "location": {
      "lat": 37.5665,
      "lon": 126.9780
    }
  }
}
```

위 좌표는 구조를 설명하기 위한 예시입니다.

GeoIP Filter를 적용하면 실제 IP와 데이터베이스에 따라 위치 정보가 달라집니다.

또한 로컬 IP와 사설 IP, 예제용 예약 IP는 위치 정보를 얻지 못할 수 있습니다.

이렇게 생성된 `geo_point` 필드를 Kibana Maps에서 사용하면 국가별 또는 지역별 트래픽 분포를 시각화할 수 있습니다.

다만 실제 사용자의 정확한 위치를 나타내는 정보는 아니므로 위치 정확도를 고려하여 분석해야 합니다.

---

#### 4. Population Dashboard

이번에는 국가별 인구 데이터를 시각화하겠습니다.

##### 국가별 인구 막대 차트

Lens에서 `population` Data View를 선택합니다.

이후 다음과 같이 설정합니다.

```text
Chart Type:
  Bar Chart

Horizontal Axis:
  Country

Vertical Axis:
  Sum(2010)
```

이 설정은 국가별 2010년 인구를 막대 차트로 표현합니다.

예제 데이터에서는 다음과 같은 값을 확인할 수 있습니다.

| 국가 | 2010년 인구 |
|---|---:|
| Country-A | 25.0 |
| Country-B | 27.0 |
| Country-C | 34.5 |

단위는 백만 명입니다.

이러한 차트를 이용하면 국가별 인구 규모를 비교할 수 있습니다.

##### 국가별 인구 원형 차트

동일한 데이터를 원형 차트로 표현할 수 있습니다.

```text
Chart Type:
  Pie Chart

Metric:
  Sum(2010)

Breakdown:
  Country
```

이렇게 하면 선택한 국가들의 전체 인구 합계에서 각 국가가 차지하는 비중을 확인할 수 있습니다.

다만 원형 차트는 항목의 수가 많아질수록 비교하기 어려워질 수 있습니다.

국가별 절대적인 인구 규모를 비교하려면 막대 차트가 더 적합할 수 있습니다.

##### Dashboard 통합

앞에서 생성한 차트를 하나의 Dashboard에 배치합니다.

```text
+------------------------------------------------------+
|               Population Dashboard                   |
+--------------------------+---------------------------+
|                          |                           |
|    Population by Country |     Population Share      |
|                          |                           |
|       Bar Chart          |        Pie Chart          |
|                          |                           |
+--------------------------+---------------------------+
|                                                      |
|              Population Comparison                    |
|                                                      |
+------------------------------------------------------+
```

이러한 구조를 활용하면 국가별 인구 규모와 비율을 하나의 화면에서 확인할 수 있습니다.

---

### 구조

#### 1. Apache 로그의 전체 처리 구조

Apache 접근 로그는 다음과 같은 과정을 거쳐 Kibana Dashboard에 표시됩니다.

```mermaid
flowchart TD
    A["Apache HTTP Server"] --> B["Access Log File"]
    B --> C["Filebeat"]

    C --> D["Logstash Beats Input"]
    D --> E["Grok Filter"]
    E --> F["Date Filter"]
    F --> G["Mutate Filter"]

    G --> H["Elasticsearch"]
    H --> I["apache-access-*"]

    I --> J["Kibana Data View"]
    J --> K["Discover"]
    J --> L["Lens"]

    K --> M["Apache Dashboard"]
    L --> M
```

전체적인 처리 과정을 정리하면 다음과 같습니다.

1. Apache가 HTTP 접근 로그를 생성합니다.
2. Filebeat가 로그 파일의 새로운 데이터를 읽습니다.
3. Filebeat가 Logstash로 이벤트를 전송합니다.
4. Logstash가 Grok을 통해 로그를 파싱합니다.
5. Date Filter가 이벤트 발생 시간을 설정합니다.
6. Mutate Filter가 필드와 자료형을 정리합니다.
7. Elasticsearch가 데이터를 저장하고 색인합니다.
8. Kibana가 검색과 집계 결과를 시각화합니다.

이 과정에서 로그 파일을 수집하는 역할과 데이터를 분석 가능한 형태로 가공하는 역할이 분리되어 있습니다.

따라서 새로운 데이터 소스가 추가되더라도 전체 구조를 유지하면서 필요한 수집기와 Pipeline을 추가할 수 있습니다.

---

#### 2. CSV 데이터의 전체 처리 구조

CSV는 Filebeat를 거치지 않고 Logstash에서 직접 읽을 수 있습니다.

```mermaid
flowchart TD
    A["Population CSV"] --> B["Logstash File Input"]
    B --> C["CSV Filter"]
    C --> D["Mutate Filter"]
    D --> E["Elasticsearch"]
    E --> F["Population Index"]

    F --> G["Kibana Data View"]
    G --> H["Discover"]
    G --> I["Lens"]

    H --> J["Population Dashboard"]
    I --> J
```

CSV는 이미 필드가 구분되어 있으므로 Grok과 같은 복잡한 문자열 파싱이 필요하지 않을 수 있습니다.

대신 필드 이름과 자료형을 올바르게 지정하는 것이 중요합니다.

특히 인구처럼 숫자 데이터를 분석하는 경우 문자열을 적절한 숫자 타입으로 변환해야 합니다.

---

#### 3. Filebeat와 Logstash의 역할 분리

Filebeat와 Logstash는 데이터 수집 과정에서 서로 다른 역할을 담당합니다.

| 구분 | Filebeat | Logstash |
|---|---|---|
| 주요 역할 | 데이터 수집 및 전송 | 데이터 수집, 변환 및 전달 |
| 데이터 처리 | 비교적 가벼운 처리 | 복잡한 필드 추출 및 변환 |
| 대표 입력 | 로그 파일 | Beats, File, Kafka 등 |
| 주요 기능 | 파일 읽기 및 상태 관리 | Grok, CSV, Mutate |
| 출력 대상 | Logstash, Elasticsearch | Elasticsearch 등 |
| 운영 목적 | 분산된 데이터 수집 | 데이터 구조화 및 전처리 |

이러한 역할 분리는 실제 운영 환경에서도 중요합니다.

Filebeat는 각 서버에서 로그를 수집하고, Logstash는 중앙에서 데이터 형식을 표준화하는 역할을 수행할 수 있습니다.

다만 모든 환경에 Logstash가 필요한 것은 아닙니다.

이미 구조화된 JSON 로그를 수집하고 복잡한 전처리가 필요하지 않다면 Filebeat 또는 Elastic Agent에서 Elasticsearch로 직접 전송하는 구조도 고려할 수 있습니다.

---

### 실무에서의 활용

Data Dashboard Workflow는 단순히 데이터를 시각화하는 방법에 그치지 않습니다.

수집된 데이터를 이용하여 서비스 상태를 분석하고, 운영 과정에서 필요한 정보를 제공하며, 장애 대응 시간을 줄이는 데 활용할 수 있습니다.

다음은 실제 백엔드 시스템에서 적용할 수 있는 대표적인 사례입니다.

#### 1. API 요청량 모니터링

웹 서버나 API Gateway의 접근 로그를 수집하면 시간별 API 요청량을 분석할 수 있습니다.

예를 들어 전체 요청 건수를 1분 단위로 집계하면 특정 시간대에 요청이 증가했는지 확인할 수 있습니다.

또한 URI나 HTTP Method를 기준으로 그룹화하면 특정 API에 트래픽이 집중되는지 파악할 수 있습니다.

이러한 분석은 트래픽 증가에 따른 인프라 확장이나 API 성능 개선의 근거로 활용할 수 있습니다.

#### 2. HTTP 오류 발생률 분석

HTTP 상태 코드별 요청 건수를 집계하면 오류 발생률을 계산할 수 있습니다.

예를 들어 다음과 같은 지표를 구성할 수 있습니다.

```text
HTTP 5xx Error Rate
=
HTTP 5xx Requests / Total Requests × 100
```

단순히 오류 건수만 확인하는 것보다 전체 요청 대비 오류 비율을 분석하는 것이 중요합니다.

트래픽이 증가하면 오류 건수도 함께 증가할 수 있기 때문입니다.

또한 특정 API에서만 오류가 증가하는지 확인하면 장애가 발생한 영역을 좁히는 데 도움이 됩니다.

#### 3. 서버 리소스와 API 성능의 상관관계 분석

Metricbeat나 Elastic Agent를 통해 서버 CPU와 메모리 사용량을 수집할 수 있습니다.

이 데이터를 API 응답 시간 및 오류 발생량과 함께 분석하면 시스템 리소스와 서비스 성능의 관계를 조사할 수 있습니다.

예를 들어 특정 시간대에 CPU 사용률과 API 응답 시간이 동시에 증가했다면 CPU 부하가 성능에 영향을 주었을 가능성을 검토할 수 있습니다.

하지만 두 지표가 동시에 증가했다는 사실만으로 인과관계가 입증되는 것은 아닙니다.

실제 원인을 확인하려면 애플리케이션 프로파일링이나 데이터베이스 쿼리 분석 등이 필요할 수 있습니다.

#### 4. Docker 컨테이너 장애 분석

Docker 환경에서는 컨테이너의 실행 상태와 리소스 사용량을 수집할 수 있습니다.

예를 들어 특정 컨테이너가 반복적으로 재시작된다면 다음과 같은 정보를 확인할 수 있습니다.

- 컨테이너 재시작 시각
- 종료 코드
- 메모리 사용량
- 애플리케이션 오류 로그
- 주변 서비스의 상태

이러한 정보를 함께 분석하면 단순한 애플리케이션 오류인지, 리소스 부족에 따른 종료인지 조사할 수 있습니다.

#### 5. Kubernetes 워크로드 상태 분석

Kubernetes 환경에서는 Node, Pod, Deployment 상태를 함께 확인할 수 있습니다.

예를 들어 특정 Deployment에서 Ready 상태의 Pod 수가 감소했다면 관련 Pod의 로그와 이벤트를 분석할 수 있습니다.

또한 특정 노드에 많은 Pod가 집중되어 있는지, 리소스 사용량이 높은지 확인할 수 있습니다.

이러한 분석은 워크로드 배치 문제나 리소스 부족 상황을 조사하는 데 도움이 됩니다.

#### 6. 비정상적인 트래픽 탐지

시간별 요청량을 분석하면 평소와 다른 트래픽 패턴을 확인할 수 있습니다.

예를 들어 특정 시간대에 API 요청이 급격히 증가했거나 동일한 IP에서 반복적인 요청이 발생했다면 추가적인 분석이 필요할 수 있습니다.

이러한 상황에서는 요청량뿐 아니라 HTTP Method, URI, 상태 코드, User-Agent 등을 함께 분석하는 것이 좋습니다.

다만 요청량 증가 자체가 비정상적인 행위를 의미하지는 않습니다.

정상적인 서비스 사용량 증가와 구분할 수 있도록 추가적인 지표를 활용해야 합니다.

#### 7. 결제 시스템의 API 오류 분석

결제 시스템에서는 외부 결제 서비스와의 통신 오류, 내부 처리 예외, 데이터베이스 지연 등 다양한 문제가 발생할 수 있습니다.

이러한 데이터를 구조화하여 저장하면 결제 수단별 오류 발생률이나 특정 PG사의 오류 증가 여부를 분석할 수 있습니다.

예를 들어 결제 요청 시각, 결제 수단, 외부 응답 코드, 내부 처리 상태 등을 필드로 분리할 수 있습니다.

다만 결제 시스템의 로그에는 민감한 정보가 포함될 수 있으므로 카드번호, 인증 토큰, 비밀번호 등을 수집하지 않도록 주의해야 합니다.

#### 8. 배치 작업 실행 이력 시각화

Spring Batch와 같은 배치 시스템에서는 작업 실행 결과를 Elasticsearch에 저장할 수 있습니다.

예를 들어 Job 이름, 시작 시간, 종료 시간, 처리 건수, 성공 여부 등을 구조화된 로그로 기록할 수 있습니다.

이후 Kibana에서 일별 배치 실행 시간이나 실패 발생 건수를 확인할 수 있습니다.

특히 특정 배치의 실행 시간이 지속적으로 증가한다면 데이터 증가나 외부 시스템 지연 등의 문제를 조사할 수 있습니다.

#### 9. 데이터 수집 실패 모니터링

데이터 수집 파이프라인 자체의 상태를 모니터링하는 것도 중요합니다.

예를 들어 Filebeat가 정상적으로 실행 중이더라도 Logstash로 데이터를 전송하지 못하는 상황이 발생할 수 있습니다.

또한 Logstash의 Grok 패턴이 실제 로그 형식과 일치하지 않아 파싱에 실패할 수도 있습니다.

이러한 문제를 감지하기 위해 다음과 같은 지표를 활용할 수 있습니다.

| 지표 | 목적 |
|---|---|
| Filebeat 상태 | 로그 수집기 실행 여부 |
| Output 연결 상태 | Logstash 연결 가능 여부 |
| Grok Failure Count | 파싱 실패 건수 |
| Logstash Events In | 입력 이벤트 수 |
| Logstash Events Out | 출력 이벤트 수 |
| Elasticsearch Indexing Rate | 색인 처리량 |

이를 통해 애플리케이션 자체의 장애뿐 아니라 모니터링 시스템의 장애도 감지할 수 있습니다.

#### 10. 중복 데이터 적재 방지

CSV 파일을 반복적으로 수집하는 환경에서는 데이터 중복 문제가 발생할 수 있습니다.

특히 `sincedb_path => "/dev/null"`을 사용하는 경우 Logstash 재시작 시 같은 데이터를 다시 읽을 수 있습니다.

이때 Elasticsearch에서 자동 생성되는 문서 ID를 사용한다면 동일한 데이터가 여러 문서로 저장될 수 있습니다.

반면 비즈니스적으로 고유한 값을 문서 ID로 사용하면 반복 적재 과정에서 기존 문서를 갱신할 수 있습니다.

다만 이 방식도 모든 중복 문제를 해결하지는 않습니다.

예를 들어 국가별 연도 데이터가 여러 문서로 존재한다면 국가와 연도를 조합한 식별자가 필요할 수 있습니다.

#### 11. 로그 보관 정책과 인덱스 관리

서비스에서 발생하는 로그는 시간이 지날수록 계속 증가합니다.

따라서 모든 로그를 무기한 저장하면 저장 비용과 검색 부하가 증가할 수 있습니다.

실제 운영 환경에서는 데이터의 중요도와 조회 빈도에 따라 적절한 보관 정책을 정의해야 합니다.

예를 들어 최근 로그는 빠른 검색이 가능한 저장소에 유지하고, 오래된 로그는 비용 효율적인 계층으로 이동하거나 보관 기간이 지나면 삭제할 수 있습니다.

이러한 관리에는 Elasticsearch의 ILM이나 Data Stream Lifecycle 기능 등을 활용할 수 있습니다.

#### 12. 정형 데이터와 로그 데이터를 함께 분석하는 구조

Elastic Stack은 비정형 로그뿐 아니라 정형 데이터를 함께 저장하고 분석할 수 있습니다.

예를 들어 국가별 사용자 수나 서비스 이용량과 같은 정형 데이터와 API 접근 로그를 함께 분석할 수 있습니다.

이를 통해 특정 국가에서 요청량이 증가했는지, 사용자 수 대비 API 호출량이 높은 지역이 존재하는지 등을 분석할 수 있습니다.

다만 서로 다른 데이터 소스를 비교할 때는 집계 기준을 일치시켜야 합니다.

특히 국가 코드, 날짜, 시간대, 측정 단위 등이 서로 다르면 분석 결과가 왜곡될 수 있습니다.

따라서 여러 데이터 소스를 연결하는 경우에는 공통 데이터 모델과 필드 정의가 중요합니다.

---

### 운영 환경에서 반드시 고려해야 할 사항

#### 1. 로그 수집의 실시간성과 데이터 유실

Filebeat와 Logstash를 사용한다고 해서 모든 로그가 생성 즉시 Elasticsearch에 저장되는 것은 아닙니다.

실제 데이터 처리에는 다음과 같은 단계가 존재합니다.

```text
Log Creation
    |
    v
Filebeat Reading
    |
    v
Network Transfer
    |
    v
Logstash Processing
    |
    v
Elasticsearch Indexing
    |
    v
Search Refresh
    |
    v
Kibana Visualization
```

각 단계에서 처리 지연이 발생할 수 있습니다.

따라서 데이터 수집 지연과 Kibana의 화면 새로고침 주기를 구분해야 합니다.

또한 Filebeat Registry와 Logstash Sincedb는 읽기 위치를 관리하는 기능이지, 모든 상황에서 정확히 한 번의 데이터 처리를 보장하는 기능은 아닙니다.

운영 환경에서는 재시도, 내부 큐, 데이터 중복 처리, 저장 공간 등을 함께 고려해야 합니다.

#### 2. Mapping 충돌

서로 다른 데이터 소스에서 동일한 필드 이름을 다른 타입으로 전달하면 Mapping 충돌이 발생할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```json
{
  "status_code": 200
}
```

```json
{
  "status_code": "ERROR"
}
```

첫 번째 데이터는 숫자이고 두 번째 데이터는 문자열입니다.

이러한 데이터가 동일한 필드에 저장되면 Mapping에 따라 색인 오류가 발생할 수 있습니다.

따라서 데이터 수집 단계에서 필드의 의미와 자료형을 표준화하는 것이 중요합니다.

#### 3. CSV의 Wide Format과 Long Format

국가별 인구 데이터는 다음과 같은 구조로 저장할 수 있습니다.

**Wide Format**

| Country | 1980 | 1981 | 1982 |
|---|---:|---:|---:|
| Country-A | 10.0 | 10.5 | 11.0 |
| Country-B | 20.0 | 20.5 | 21.0 |

**Long Format**

| Country | Year | Population |
|---|---:|---:|
| Country-A | 1980 | 10.0 |
| Country-A | 1981 | 10.5 |
| Country-A | 1982 | 11.0 |
| Country-B | 1980 | 20.0 |
| Country-B | 1981 | 20.5 |
| Country-B | 1982 | 21.0 |

두 구조는 각각 장단점이 있습니다.

| 구분 | Wide Format | Long Format |
|---|---|---|
| 데이터 구조 | 연도별 필드 | 연도를 하나의 필드로 관리 |
| 문서 수 | 상대적으로 적음 | 상대적으로 많음 |
| 특정 연도 조회 | 연도 필드 선택 | Year 필터 사용 |
| 시계열 분석 | 별도 필드 처리 필요 | 상대적으로 편리 |
| 새로운 연도 추가 | 새로운 필드 필요 | 새로운 문서 추가 |
| Mapping | 연도별 필드 증가 | 고정된 필드 구조 유지 |

이번 예제에서는 기존 CSV 구조를 유지하기 위해 Wide Format을 사용했습니다.

하지만 실제 서비스에서 여러 국가의 인구 변화를 시계열로 분석해야 한다면 Long Format을 사용하는 것이 유리할 수 있습니다.

예를 들어 `Year`를 X축으로 설정하고 `Population`을 Y축으로 사용하면 국가별 인구 변화 추이를 비교할 수 있습니다.

따라서 데이터 저장 구조는 원본 파일의 형태뿐 아니라 최종 분석 목적을 고려하여 결정하는 것이 좋습니다.

#### 4. 개인정보 및 접근 권한

Apache 접근 로그에는 클라이언트 IP와 요청 URL 등이 포함될 수 있습니다.

또한 API 요청 정보에 사용자 식별자나 인증 정보가 포함될 가능성도 있습니다.

따라서 로그 수집 과정에서는 민감한 정보가 저장되지 않도록 주의해야 합니다.

특히 다음과 같은 정보는 수집 여부를 신중하게 결정해야 합니다.

- 비밀번호
- 인증 토큰
- 결제 관련 민감정보
- 세션 식별자
- 개인정보가 포함된 요청 파라미터

또한 Elasticsearch와 Kibana의 접근 권한을 적절하게 설정해야 합니다.

이번 예제에서는 로컬 환경의 구성을 간단하게 만들기 위해 보안 기능을 비활성화했지만 실제 운영 환경에서는 TLS와 인증 및 권한 관리가 필요합니다.

---

### 정리

Elastic Stack의 Data Dashboard Workflow는 데이터 수집부터 시각화까지의 전체적인 처리 과정을 의미합니다.

Apache 접근 로그처럼 비정형 문자열로 생성되는 데이터는 Filebeat로 수집하고 Logstash의 Grok Filter를 통해 구조화할 수 있습니다.

이 과정에서 Date Filter는 실제 이벤트 발생 시간을 설정하고, Mutate Filter는 필드 이름과 자료형을 정리하는 역할을 수행합니다.

이후 Elasticsearch는 데이터를 저장하고 검색 및 집계 기능을 제공합니다.

Kibana에서는 Elasticsearch의 데이터를 Discover로 탐색하고 Lens를 이용하여 다양한 차트로 표현할 수 있습니다.

반면 CSV처럼 이미 구조화된 데이터는 Logstash의 File Input과 CSV Filter를 활용하여 수집할 수 있습니다.

이 과정에서는 열 이름과 자료형을 정확하게 정의하는 것이 중요합니다.

특히 숫자 데이터는 적절한 타입으로 변환해야 평균, 합계, 범위 검색 등의 분석 기능을 활용할 수 있습니다.

또한 반복적인 CSV 수집 환경에서는 Sincedb와 문서 ID를 고려하여 데이터의 중복 적재를 방지해야 합니다.

전체적인 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 핵심 역할 |
|---|---|
| Apache | HTTP 접근 로그 생성 |
| Filebeat | 로그 파일 수집 및 전달 |
| Logstash Beats Input | Filebeat 이벤트 수신 |
| Logstash File Input | CSV 등 파일 데이터 수집 |
| Grok Filter | 비정형 문자열 파싱 |
| CSV Filter | 정형 데이터 필드 추출 |
| Date Filter | 이벤트 시간 변환 |
| Mutate Filter | 필드 및 자료형 변환 |
| Elasticsearch | 데이터 저장, 검색 및 집계 |
| Kibana Discover | 저장된 데이터 탐색 |
| Kibana Lens | 데이터 시각화 |
| Kibana Dashboard | 여러 시각화 결과 통합 |

이러한 기술들을 효과적으로 활용하려면 단순히 데이터를 수집하는 방법만 이해해서는 충분하지 않습니다.

수집 대상 데이터의 구조와 분석 목적을 이해하고, 적절한 Mapping을 정의하며, 데이터의 보관과 중복 처리까지 고려해야 합니다.

또한 로그 수집 시스템 자체의 상태도 지속적으로 모니터링해야 합니다.

로그 수집이 중단되면 실제 서비스에서 장애가 발생하더라도 관련 데이터를 확인하지 못할 수 있기 때문입니다.

결국 중요한 것은 데이터를 많이 수집하는 것이 아니라, **문제 해결에 필요한 데이터를 정확하게 수집하고 분석 가능한 구조로 저장하여 유의미한 정보로 연결하는 것**입니다.

#### 한 줄 요약

**Elastic Stack의 Data Dashboard Workflow는 Filebeat와 Logstash를 통해 다양한 데이터를 수집하고 구조화한 뒤, Elasticsearch에 저장하여 Kibana에서 검색·분석·시각화하는 전체 과정입니다.**

#### 참고 문서

- Elastic 공식 문서 - Filebeat filestream Input
- Elastic 공식 문서 - Filebeat와 Logstash 연동
- Elastic 공식 문서 - Logstash Grok Filter
- Elastic 공식 문서 - Logstash CSV Filter
- Elastic 공식 문서 - Logstash File Input
- Elastic 공식 문서 - Logstash Date Filter
- Elastic 공식 문서 - Logstash Elasticsearch Output
- Elastic 공식 문서 - Kibana Data Views
- Elastic 공식 문서 - Kibana Lens
- Elastic 공식 문서 - Kibana Dashboard
