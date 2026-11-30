---
layout: post
bigtitle: '빅데이터 분석 및 검색 시스템 구축을 위한 엘라스틱서치'
subtitle: Beats & X-Pack
date: '2026-11-30 00:00:11 +0900'
categories:
    - elasticsearch-for-big-data-analysis-and-search
comments: true

---

# Beats & X-Pack

# Beats & X-Pack
 
* toc
{:toc}

---

### Elastic Stack의 데이터 수집과 모니터링 - Beats, X-Pack, Elastic Agent 이해하기

Elasticsearch는 대량의 데이터를 저장하고 검색하며 분석할 수 있는 분산 검색 엔진입니다.

Kibana는 Elasticsearch에 저장된 데이터를 검색하고 시각화하며, 다양한 운영 지표를 대시보드 형태로 확인할 수 있도록 지원합니다.

하지만 Elasticsearch와 Kibana만으로는 실제 서비스에서 발생하는 모든 데이터를 자동으로 수집하고 분석하는 환경을 완성하기 어렵습니다.

예를 들어 여러 서버에서 Spring Boot 애플리케이션을 운영한다고 가정하겠습니다.

각 서버에서는 지속적으로 다음과 같은 데이터가 발생합니다.

- 애플리케이션 실행 로그와 오류 로그
- 서버의 CPU, 메모리, 디스크 사용량
- 네트워크 요청과 응답 정보
- 운영체제의 시스템 이벤트
- 사용자 로그인 및 파일 접근 기록
- 외부 서비스와의 연결 상태
- 배치 작업 및 메시지 처리 결과

이러한 데이터는 서로 다른 위치에서 다양한 형식으로 발생합니다.

애플리케이션 로그는 파일이나 표준 출력으로 생성되고, CPU 사용량은 운영체제에서 확인할 수 있으며, 네트워크 데이터는 패킷이나 연결 정보를 통해 수집할 수 있습니다.

따라서 데이터를 Elasticsearch에 저장하려면 각각의 데이터 소스에 적합한 수집 방법이 필요합니다.

Elastic Stack에서는 이러한 역할을 수행하는 구성 요소로 **Beats**를 제공합니다.

Beats는 로그, 시스템 메트릭, 네트워크 데이터, 보안 이벤트 등을 수집하여 Elasticsearch 또는 Logstash로 전달하는 경량 데이터 수집기 제품군입니다.

또한 Elastic Stack은 보안, 알림, 모니터링, 보고서 생성, 데이터 관계 분석, 이상 탐지 등의 기능을 제공합니다.

과거에는 이러한 기능을 **X-Pack**이라는 이름으로 구분했지만, 현재는 대부분 Elastic Stack의 기본 배포판에 통합되어 있습니다.

이번 글에서는 데이터 수집의 전체적인 흐름을 이해하고, Beats의 종류별 역할과 X-Pack 기능을 살펴보겠습니다.

또한 현재 Elastic 환경에서 권장되는 Elastic Agent와 Fleet의 역할을 알아보고, 실제 서비스 운영에서 데이터를 수집하고 모니터링하는 방법까지 정리하겠습니다.

---

### 개념

#### 데이터 수집이란?

데이터 수집(Data Collection)은 다양한 시스템과 서비스에서 발생하는 데이터를 특정 목적에 맞게 확보하고, 분석하거나 저장할 수 있는 형태로 전달하는 과정입니다.

단순히 데이터를 가져오는 것뿐 아니라 데이터 소스의 특성을 파악하고, 적절한 수집 방식을 선택하며, 수집된 데이터의 품질을 유지하는 과정까지 포함합니다.

예를 들어 결제 시스템에서 장애 원인을 분석하기 위한 로그 수집 환경을 구축한다고 가정하겠습니다.

이때 단순히 애플리케이션 로그를 Elasticsearch로 전달하는 것만으로는 충분하지 않을 수 있습니다.

다음과 같은 사항을 함께 고려해야 합니다.

| 고려 사항 | 설명 |
|---|---|
| 수집 목적 | 어떤 문제를 해결하기 위해 데이터를 수집하는가? |
| 데이터 소스 | 데이터가 어느 시스템에서 발생하는가? |
| 데이터 형식 | JSON, Text, CSV, XML 등 어떤 형식인가? |
| 수집 주기 | 실시간에 가깝게 수집할 것인가, 일정 주기로 수집할 것인가? |
| 수집 기술 | Beats, Elastic Agent, API, Logstash 등 어떤 방식을 사용할 것인가? |
| 데이터 보관 | 수집된 데이터를 얼마나 오래 저장할 것인가? |
| 데이터 품질 | 중복, 누락, 비정상 데이터는 어떻게 처리할 것인가? |
| 보안 | 개인정보와 인증 정보가 포함되어 있는가? |
| 장애 대응 | 수집 시스템이 중단되면 어떻게 복구할 것인가? |

이처럼 데이터 수집은 단순한 전송 기능이 아니라 전체 데이터 처리 구조의 시작점입니다.

#### 데이터 수집의 세 가지 단계

일반적으로 데이터 수집 과정은 다음과 같은 세 단계로 구분할 수 있습니다.

**1. 데이터 소스 선정**

먼저 분석 목적에 필요한 데이터가 무엇인지 결정합니다.

예를 들어 API 성능을 분석하려면 요청 시간, 응답 시간, HTTP 상태 코드 등의 데이터가 필요합니다.

반면 서버의 메모리 문제를 분석하려면 JVM Heap, GC, 시스템 메모리 사용량 등이 필요합니다.

필요한 데이터가 정의되었다면 해당 데이터를 어느 시스템에서 확보할 수 있는지 확인해야 합니다.

**2. 세부 수집 계획 수립**

데이터 소스가 결정되었다면 수집 방식과 주기를 설계합니다.

이 과정에서는 데이터 소유권과 접근 권한, 개인정보 포함 여부, 데이터 형식, 예상 수집량 등을 검토합니다.

예를 들어 서버 CPU 사용량은 10초마다 수집하고, 애플리케이션 오류 로그는 발생할 때마다 수집하도록 구성할 수 있습니다.

또한 데이터 수집 과정에서 발생할 수 있는 네트워크 비용과 저장 비용도 함께 고려해야 합니다.

**3. 데이터 수집 시행**

실제 수집 시스템을 구성하고 데이터를 수집합니다.

이 과정에서는 사전 테스트를 통해 데이터가 정상적으로 전달되는지 검증합니다.

수집된 데이터에 누락이나 중복이 발생하지 않는지 확인하고, 장애가 발생했을 때 재시도하거나 복구할 수 있는 구조를 마련해야 합니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["분석 목적 정의"] --> B["데이터 소스 선정"]
    B --> C["데이터 특성 분석"]
    C --> D["수집 방식 및 주기 설계"]
    D --> E["수집 시스템 구축"]
    E --> F["데이터 수집"]
    F --> G["데이터 검증 및 정제"]
    G --> H["저장 및 분석"]
    H --> I["모니터링 및 개선"]
    I --> D
```

여기서 중요한 것은 데이터 수집을 한 번 구성하고 끝나는 작업으로 이해해서는 안 된다는 점입니다.

서비스가 확장되거나 새로운 기능이 추가되면 수집해야 하는 데이터도 달라집니다.

따라서 데이터 수집 구조는 지속적으로 개선할 수 있도록 설계하는 것이 좋습니다.

#### 데이터 수집 기술의 종류

데이터의 특성에 따라 다양한 수집 기술을 활용할 수 있습니다.

대표적인 기술을 정리하면 다음과 같습니다.

| 수집 기술 | 설명 | 활용 사례 |
|---|---|---|
| Crawling | 웹사이트의 문서와 정보를 수집 | 뉴스, 웹 콘텐츠, 상품 정보 |
| FTP | 파일 전송 프로토콜을 통한 데이터 수집 | 외부 정산 파일, 데이터 파일 |
| Open API | 외부 시스템이 제공하는 API 호출 | 물류 스케줄, 날씨, 공공 데이터 |
| RSS | XML 기반 콘텐츠 배급 정보 수집 | 뉴스 및 콘텐츠 갱신 |
| Streaming | 연속적으로 발생하는 데이터를 수집 | 실시간 이벤트, 오디오, 영상 |
| Log Aggregator | 여러 서버의 로그를 중앙으로 수집 | 애플리케이션 로그, 시스템 로그 |
| RDB Aggregator | 관계형 데이터베이스의 데이터를 추출·전달 | 데이터 분석 및 저장소 연계 |

RDB Aggregator는 특정 Elastic 제품의 이름이라기보다 관계형 데이터베이스의 데이터를 수집하고 다른 저장소로 전달하는 구조를 설명하는 일반적인 개념입니다.

예를 들어 관계형 데이터베이스의 데이터를 추출하여 HDFS나 NoSQL 저장소로 전달하는 방식이 있습니다.

실제 구현에는 CDC(Change Data Capture), ETL, 배치 작업 등 다양한 방법을 사용할 수 있습니다.

이처럼 모든 데이터 수집에 Beats를 사용하는 것은 아닙니다.

Beats는 특히 로그, 메트릭, 네트워크 및 보안 이벤트처럼 지속적으로 발생하는 운영 데이터를 수집하는 데 적합합니다.

---

### 왜 사용하는가?

#### 1. 분산된 시스템의 데이터를 중앙에서 관리하기 위해

여러 서버에서 애플리케이션을 운영하면 각 서버에 로그가 분산되어 저장됩니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
Application Server 1
└── /var/log/payment-api/app.log

Application Server 2
└── /var/log/payment-api/app.log

Application Server 3
└── /var/log/payment-api/app.log
```

특정 API에서 오류가 발생했다면 어느 서버에서 요청이 처리되었는지 확인해야 합니다.

하지만 로드밸런서를 통해 요청이 여러 서버로 분산되는 구조에서는 특정 서버에서만 로그를 확인하는 방식이 비효율적입니다.

이러한 문제를 해결하기 위해 로그를 중앙 저장소로 수집할 수 있습니다.

각 서버에서 발생한 로그를 Elasticsearch로 전달하고 Kibana에서 통합 검색하도록 구성하는 것입니다.

그러면 서버마다 직접 접속하지 않아도 서비스 이름, 요청 식별자, 시간 범위 등을 기준으로 로그를 분석할 수 있습니다.

#### 2. 로그와 시스템 메트릭을 함께 분석하기 위해

애플리케이션 로그만으로 모든 장애 원인을 파악할 수 있는 것은 아닙니다.

예를 들어 특정 시간대에 API 응답 시간이 증가했다고 가정하겠습니다.

가능한 원인은 다양합니다.

데이터베이스 쿼리가 느려졌을 수도 있고, 외부 API 응답이 지연되었을 수도 있으며, 서버 CPU 사용량이 증가했을 수도 있습니다.

이때 API 로그와 시스템 메트릭을 함께 분석하면 장애 원인을 추적하는 데 도움이 됩니다.

Filebeat로 애플리케이션 로그를 수집하고 Metricbeat로 CPU와 메모리 사용량을 수집하는 방식입니다.

두 데이터가 Elasticsearch에 저장되면 Kibana에서 같은 시간 범위를 기준으로 분석할 수 있습니다.

물론 CPU 사용량이 증가한 시점과 API 오류 발생 시점이 일치한다고 해서 CPU가 반드시 장애 원인이라는 의미는 아닙니다.

추가적인 로그와 메트릭을 통해 실제 원인을 확인해야 합니다.

#### 3. 데이터 수집 기능을 애플리케이션과 분리하기 위해

애플리케이션 내부에서 Elasticsearch로 로그를 직접 전송하도록 구현할 수도 있습니다.

하지만 이 구조에서는 로그 수집 시스템의 장애가 애플리케이션 동작에 영향을 줄 가능성을 고려해야 합니다.

예를 들어 Elasticsearch의 응답이 느려졌을 때 애플리케이션의 로그 전송 처리까지 지연된다면 본래 비즈니스 요청의 성능에도 영향을 줄 수 있습니다.

이를 방지하기 위해 애플리케이션은 로그를 파일이나 표준 출력으로 기록하고, 별도의 수집기가 해당 로그를 전달하도록 구성할 수 있습니다.

이렇게 하면 비즈니스 처리와 데이터 수집의 책임을 분리할 수 있습니다.

다만 수집기가 별도로 존재한다고 해서 로그 유실 위험이 완전히 제거되는 것은 아닙니다.

수집기의 재시도 정책, 내부 큐, 디스크 공간, 로그 파일 보관 정책 등을 함께 설계해야 합니다.

#### 4. 운영 상태를 지속적으로 관찰하기 위해

서비스 운영에서는 현재 정상적으로 동작하는지 확인하는 것뿐 아니라 장애가 발생하기 전의 징후를 파악하는 것도 중요합니다.

예를 들어 서버의 디스크 사용률이 지속적으로 증가하고 있다면 저장 공간 부족 문제가 발생하기 전에 대응할 수 있습니다.

또한 Logstash의 이벤트 처리 지연이 증가하고 있다면 데이터 수집 파이프라인에서 병목이 발생하고 있는지 확인할 수 있습니다.

이러한 지표를 지속적으로 수집하면 시스템의 변화 추이를 분석할 수 있습니다.

#### 5. 보안과 운영 자동화를 강화하기 위해

운영 환경에서는 사용자 인증, 권한 관리, 중요 파일 변경, 서비스 연결 상태 등 다양한 보안 및 운영 이벤트가 발생합니다.

이러한 데이터를 수집하고 특정 조건이 충족되었을 때 알림을 발생시키면 운영자가 문제를 빠르게 파악할 수 있습니다.

예를 들어 인증 실패가 비정상적으로 증가하거나 중요 설정 파일이 변경되었을 때 알림을 생성할 수 있습니다.

이처럼 데이터 수집과 모니터링은 서로 연결되는 기능입니다.

**데이터를 수집하는 목적은 단순히 저장하는 것이 아니라 시스템의 상태를 이해하고 문제에 대응할 수 있도록 만드는 데 있습니다.**

---

### 주요 특징

#### 1. Elastic Beats란?

Beats는 Elastic에서 제공하는 경량 데이터 수집기 제품군입니다.

각 Beat는 특정 종류의 데이터를 수집하도록 설계되어 있습니다.

예를 들어 Filebeat는 로그 수집을 담당하고 Metricbeat는 시스템과 서비스 메트릭 수집을 담당합니다.

Beats는 일반적으로 수집 대상 서버나 장치에서 실행되며, 데이터를 Elasticsearch 또는 Logstash로 전달합니다.

기본적인 구조는 다음과 같습니다.

```mermaid
flowchart LR
    A["Application / System"] --> B["Beats"]
    B --> C["Elasticsearch"]
    C --> D["Kibana"]
```

데이터 변환이나 복잡한 전처리가 필요한 경우에는 Logstash를 중간에 배치할 수 있습니다.

```mermaid
flowchart LR
    A["Application / System"] --> B["Beats"]
    B --> C["Logstash"]
    C --> D["Elasticsearch"]
    D --> E["Kibana"]
```

여기서 Logstash는 필수 구성 요소가 아닙니다.

데이터 수집 및 처리 요구사항에 따라 Beats에서 Elasticsearch로 직접 전달하거나 Logstash를 거쳐 전달할 수 있습니다.

##### Beats의 주요 특징

**경량 수집기**

Beats는 특정 데이터 수집 목적에 집중한 수집기입니다.

일반적으로 Logstash보다 단순한 구조로 데이터를 수집하고 전달할 수 있습니다.

다만 실제 리소스 사용량은 활성화한 기능과 수집량에 따라 달라집니다.

**다양한 데이터 소스 지원**

로그 파일, 운영체제 메트릭, 네트워크 데이터, 보안 이벤트 등 다양한 데이터를 수집할 수 있습니다.

**Elasticsearch와의 연동**

수집된 데이터를 Elasticsearch로 전달하여 검색과 분석에 활용할 수 있습니다.

**다양한 서비스 모듈**

일부 Beats는 Apache, MySQL, Redis, Kafka 등 다양한 서비스의 데이터를 쉽게 수집할 수 있도록 모듈을 제공합니다.

**데이터 수집 상태 관리**

Filebeat와 같은 수집기는 파일의 읽기 위치를 관리하여 재시작 이후에도 기존 위치부터 수집을 이어갈 수 있습니다.

다만 장애 상황에서 중복 전송이 발생할 가능성이 있으므로, 모든 이벤트가 정확히 한 번만 처리된다고 가정해서는 안 됩니다.

---

#### 2. Beats 제품군의 종류

Beats는 수집하는 데이터의 종류에 따라 여러 제품으로 구분됩니다.

| 제품 | 수집 대상 | 주요 활용 |
|---|---|---|
| Filebeat | 로그 파일 및 다양한 로그 입력 | 애플리케이션 로그 수집 |
| Metricbeat | 시스템 및 서비스 메트릭 | CPU, 메모리, 디스크 모니터링 |
| Packetbeat | 네트워크 트래픽 | 네트워크 및 애플리케이션 통신 분석 |
| Winlogbeat | Windows 이벤트 로그 | Windows 시스템 및 보안 이벤트 분석 |
| Auditbeat | 감사 및 보안 이벤트 | 파일 변경, Linux 감사 이벤트 |
| Heartbeat | 서비스 가용성 | HTTP, TCP, ICMP 상태 확인 |
| Functionbeat | 서버리스 환경의 이벤트 | 과거 AWS Lambda 기반 수집 |

Functionbeat는 과거에 제공되던 제품으로, 현재는 지원이 종료되었습니다.

따라서 신규 환경에서는 Functionbeat 대신 Elastic Serverless Forwarder나 Elastic Agent 기반의 수집 방식을 검토해야 합니다.

각 제품을 자세히 살펴보겠습니다.

---

#### 3. Filebeat

Filebeat는 로그 데이터를 수집하기 위한 경량 수집기입니다.

주로 애플리케이션 로그 파일이나 서버 로그를 읽어 Elasticsearch 또는 Logstash로 전달하는 데 사용합니다.

예를 들어 Spring Boot 애플리케이션에서 다음과 같은 로그 파일을 생성한다고 가정하겠습니다.

```text
/var/log/payment-api/app.log
```

Filebeat는 해당 파일을 지속적으로 확인하면서 새롭게 기록되는 로그를 수집할 수 있습니다.

##### Filebeat의 동작 구조

Filebeat는 로그 파일의 읽기 상태를 관리하면서 새로운 로그를 수집합니다.

주요 개념은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| Input | 수집할 데이터 소스 정의 |
| Scanner | 대상 로그 파일 탐색 |
| Harvester | 로그 파일을 읽어 이벤트 생성 |
| Registry | 파일별 읽기 위치와 상태 관리 |
| Processor | 수집된 이벤트의 가공 및 필터링 |
| Output | Elasticsearch 또는 Logstash로 전달 |

Filebeat의 기본적인 데이터 처리 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Application Log File"] --> B["Filebeat Input"]
    B --> C["File Scanner"]
    C --> D["Harvester"]
    D --> E["Event Processing"]
    E --> F["Output"]
    F --> G["Elasticsearch / Logstash"]

    D --> H["Registry"]
    H -.-> D
```

여기서 Registry는 중요한 역할을 합니다.

Filebeat는 로그 파일을 읽을 때 파일의 어느 위치까지 처리했는지 관리합니다.

이를 통해 Filebeat가 재시작되더라도 기존에 처리한 위치를 기준으로 로그 수집을 재개할 수 있습니다.

##### Filebeat가 지원하는 데이터 소스

Filebeat는 단순한 로그 파일뿐 아니라 다양한 입력 방식을 지원합니다.

대표적으로 다음과 같은 데이터 소스를 수집할 수 있습니다.

| 데이터 소스 | 설명 |
|---|---|
| Log File | 일반적인 애플리케이션 로그 파일 |
| Container | 컨테이너 환경에서 발생하는 로그 |
| TCP / UDP | 네트워크를 통해 전달되는 이벤트 |
| Syslog | 시스템 및 네트워크 장비 로그 |
| Redis | Redis 기반 이벤트 입력 |
| Apache | 웹 서버의 접근 및 오류 로그 |
| MySQL | 데이터베이스 관련 로그 |
| Kafka | Kafka와 연계된 로그 데이터 |

지원되는 입력 방식과 모듈은 Filebeat 버전에 따라 달라질 수 있습니다.

또한 Kafka 등 특정 서비스와 연동할 때는 지원되는 Input 또는 Module의 동작 범위를 확인해야 합니다.

##### Filebeat와 Logstash의 차이

Filebeat와 Logstash는 모두 데이터 수집 과정에서 활용되지만 역할이 다릅니다.

| 구분 | Filebeat | Logstash |
|---|---|---|
| 주요 목적 | 로그 수집 및 전달 | 데이터 수집, 변환 및 전달 |
| 주요 사용 위치 | 애플리케이션 서버 | 중앙 데이터 처리 서버 |
| 데이터 처리 | 비교적 가벼운 가공과 필터링 | 복잡한 변환 및 처리 파이프라인 |
| 구성 방식 | Input, Processor, Output | Input, Filter, Output |
| 대표 활용 | 로그 파일 수집 | 데이터 파싱, 변환, 필드 가공 |
| 필수 여부 | 수집 방식에 따라 선택 | 필요할 때 선택 |

예를 들어 로그 파일이 이미 구조화된 JSON 형태라면 Filebeat에서 Elasticsearch로 직접 전달하는 방식이 적절할 수 있습니다.

반면 여러 시스템에서 서로 다른 형식으로 전달되는 로그를 통합하고 복잡한 변환을 수행해야 한다면 Logstash를 활용할 수 있습니다.

---

#### 4. Metricbeat

Metricbeat는 시스템과 서비스의 메트릭을 수집하는 경량 수집기입니다.

Filebeat가 로그와 같은 이벤트 데이터를 수집한다면, Metricbeat는 시스템의 상태를 나타내는 수치 데이터를 수집합니다.

대표적으로 CPU, 메모리, 디스크, 네트워크, 프로세스 관련 정보를 수집할 수 있습니다.

##### Metricbeat의 주요 수집 항목

| 메트릭 | 설명 |
|---|---|
| CPU Usage | CPU 사용 상태 |
| Memory Usage | 메모리 사용량 |
| Disk Usage | 디스크 사용량 |
| Network | 네트워크 송수신량 |
| Process | 실행 중인 프로세스 정보 |
| Load Average | 시스템 부하 평균 |
| Filesystem | 파일 시스템 사용 상태 |
| Uptime | 시스템 가동 시간 |

이러한 데이터는 일정한 주기로 수집할 수 있습니다.

예를 들어 10초마다 CPU와 메모리 사용량을 수집하면 시간에 따른 리소스 사용량의 변화를 분석할 수 있습니다.

##### Metricbeat의 Module 구조

Metricbeat는 Module과 Metricset을 기반으로 데이터를 수집합니다.

Module은 수집 대상 서비스를 정의합니다.

Metricset은 해당 서비스에서 어떤 종류의 메트릭을 수집할지 정의합니다.

예를 들어 System Module에는 다음과 같은 Metricset이 존재합니다.

```text
Metricbeat
│
└── System Module
    │
    ├── CPU
    ├── Load
    ├── Memory
    ├── Network
    ├── Process
    ├── Process Summary
    ├── Filesystem
    └── Uptime
```

또한 Redis, Kafka 등 다양한 서비스의 메트릭을 수집할 수 있는 모듈도 제공합니다.

일부 네트워크 장비나 외부 서비스와 연동하는 모듈 역시 존재하지만, 제품 버전에 따라 지원 범위가 달라질 수 있습니다.

##### Filebeat와 Metricbeat의 차이

| 구분 | Filebeat | Metricbeat |
|---|---|---|
| 주요 대상 | 로그 데이터 | 수치형 메트릭 |
| 수집 방식 | 로그 이벤트 발생에 따른 수집 | 설정한 주기에 따른 메트릭 수집 |
| 대표 데이터 | ERROR, INFO, 요청 로그 | CPU, 메모리, 디스크 |
| 주요 목적 | 장애 원인 분석 | 성능 및 리소스 모니터링 |
| 분석 방식 | 검색 및 이벤트 분석 | 시계열 및 통계 분석 |

예를 들어 API 응답 시간이 증가했다면 Filebeat로 수집한 오류 로그와 Metricbeat로 수집한 CPU 사용량을 함께 확인할 수 있습니다.

---

#### 5. Packetbeat

Packetbeat는 네트워크 트래픽을 분석하여 애플리케이션 및 네트워크 관련 데이터를 수집하는 도구입니다.

일반적인 로그 수집과 달리 네트워크 통신에서 발생하는 정보를 관찰한다는 특징이 있습니다.

Packetbeat는 지원되는 프로토콜을 기반으로 네트워크 요청과 응답을 분석할 수 있습니다.

대표적인 프로토콜에는 다음과 같은 종류가 있습니다.

| 프로토콜 | 활용 |
|---|---|
| HTTP | 웹 애플리케이션 요청 및 응답 분석 |
| DNS | 도메인 이름 조회 분석 |
| MongoDB | 데이터베이스 통신 분석 |
| NFS | 네트워크 파일 시스템 통신 분석 |
| TLS | 암호화 연결의 일부 메타데이터 분석 |

지원되는 프로토콜은 버전과 설정에 따라 달라질 수 있습니다.

특히 TLS로 암호화된 통신에서는 애플리케이션의 요청 본문과 응답 본문을 일반적인 평문 트래픽처럼 확인할 수 없습니다.

Packetbeat가 TLS 관련 정보를 수집할 수 있다는 사실과 암호화된 애플리케이션 데이터를 해독할 수 있다는 사실은 서로 다릅니다.

##### Packetbeat의 활용

예를 들어 특정 서비스의 네트워크 연결 문제가 발생했을 때 DNS 요청이나 TCP 연결 상태, 지원되는 애플리케이션 프로토콜의 요청·응답 정보를 분석하는 데 활용할 수 있습니다.

다만 Kubernetes, 서비스 메시, TLS 기반 통신처럼 네트워크 경로가 복잡한 환경에서는 패킷 수집만으로 전체 요청 흐름을 파악하기 어려울 수 있습니다.

이러한 경우에는 애플리케이션 로그와 APM, 분산 추적 데이터를 함께 사용하는 것이 효과적입니다.

---

#### 6. Winlogbeat

Winlogbeat는 Windows 운영체제에서 발생하는 이벤트 로그를 수집하는 도구입니다.

Windows는 시스템과 애플리케이션의 다양한 상태를 이벤트 로그로 기록합니다.

대표적인 이벤트 로그는 다음과 같습니다.

| 이벤트 유형 | 설명 |
|---|---|
| Application | 애플리케이션 실행 및 오류 이벤트 |
| System | Windows 시스템 이벤트 |
| Security | 로그인, 인증, 권한 관련 보안 이벤트 |
| Setup | 시스템 구성 및 설치 이벤트 |

Winlogbeat는 이러한 이벤트를 수집하여 Elasticsearch로 전달할 수 있습니다.

예를 들어 Windows 서버에서 로그인 실패가 비정상적으로 증가한다면 Security 이벤트 로그를 분석하여 이상 징후를 확인할 수 있습니다.

또한 Windows 기반 애플리케이션 서버를 운영한다면 시스템 이벤트와 애플리케이션 오류를 함께 분석하는 데 활용할 수 있습니다.

---

#### 7. Auditbeat

Auditbeat는 운영체제에서 발생하는 감사 및 보안 관련 이벤트를 수집하는 도구입니다.

대표적으로 중요 파일의 변경 사항을 감지하거나 Linux Audit Framework에서 발생하는 이벤트를 수집할 수 있습니다.

##### File Integrity Monitoring

File Integrity Monitoring은 중요한 파일의 변경을 감지하는 기능입니다.

예를 들어 다음과 같은 파일을 감시 대상으로 지정할 수 있습니다.

```text
/etc/passwd
/etc/group
/etc/ssh/sshd_config
```

이러한 파일은 사용자 계정이나 시스템 보안 설정과 관련되어 있습니다.

파일이 변경되었다면 변경 이벤트를 수집하여 보안 점검에 활용할 수 있습니다.

다만 파일이 변경되었다는 사실만으로 보안 침해가 발생했다고 판단할 수는 없습니다.

정상적인 관리자 작업이나 시스템 업데이트로 인해 파일이 변경될 수도 있기 때문입니다.

따라서 변경 시점과 작업 주체, 다른 보안 이벤트 등을 함께 분석해야 합니다.

##### Linux Audit Framework

Auditbeat는 Linux Audit Framework와 연동하여 시스템에서 발생하는 감사 이벤트를 수집할 수 있습니다.

예를 들어 파일 접근이나 프로세스 실행 등 운영체제 수준의 활동을 분석하는 데 활용할 수 있습니다.

다만 실제 수집 가능한 이벤트는 운영체제의 감사 정책과 권한 설정에 따라 달라집니다.

---

#### 8. Heartbeat

Heartbeat는 서비스의 가용성을 확인하기 위한 도구입니다.

애플리케이션의 로그나 시스템 메트릭을 수집하는 것과 달리, 특정 서비스가 정상적으로 접근 가능한지 주기적으로 확인합니다.

Heartbeat는 대표적으로 ICMP, TCP, HTTP 방식의 모니터링을 지원합니다.

| 방식 | 확인 대상 | 예시 |
|---|---|---|
| ICMP | 네트워크 응답 여부 | 서버 Ping |
| TCP | 특정 포트 연결 가능 여부 | 데이터베이스 포트 |
| HTTP | HTTP 요청 및 응답 상태 | REST API 상태 확인 |

##### ICMP 모니터링

ICMP는 서버가 네트워크를 통해 응답하는지 확인하는 데 활용할 수 있습니다.

하지만 ICMP 응답이 정상이라는 이유만으로 애플리케이션이 정상적으로 동작한다고 판단할 수는 없습니다.

서버는 정상적으로 응답하지만 애플리케이션 프로세스가 중단되었을 수도 있기 때문입니다.

##### TCP 모니터링

TCP 모니터링은 특정 포트에 연결할 수 있는지 확인합니다.

예를 들어 데이터베이스 서버의 특정 포트가 연결 가능한지 확인할 수 있습니다.

하지만 TCP 연결이 성공하더라도 실제 데이터베이스 쿼리가 정상적으로 처리된다는 보장은 없습니다.

##### HTTP 모니터링

HTTP 모니터링은 특정 URL에 요청을 보내고 응답 상태를 확인합니다.

Spring Boot 애플리케이션에서는 Actuator의 Health Endpoint를 활용할 수 있습니다.

예를 들어 다음과 같은 엔드포인트를 확인할 수 있습니다.

```text
GET /actuator/health
```

정상 응답이 반환되면 해당 애플리케이션의 상태를 확인하는 데 활용할 수 있습니다.

다만 HTTP 200 응답만으로 모든 비즈니스 기능의 정상 동작을 보장할 수는 없습니다.

데이터베이스 연결이나 외부 API 의존성 등 어떤 항목을 Health Check에 포함할지 함께 설계해야 합니다.

---

#### 9. Functionbeat

Functionbeat는 과거 AWS Lambda와 같은 서버리스 환경에서 데이터를 수집하기 위해 제공되던 Beats 제품입니다.

서버리스 환경에서는 사용자가 직접 서버를 관리하지 않고 이벤트 기반으로 애플리케이션이 실행됩니다.

Functionbeat는 이러한 환경에서 발생하는 로그와 이벤트를 Elastic Stack으로 전달하는 용도로 사용되었습니다.

하지만 현재 Functionbeat는 지원이 종료된 제품입니다.

따라서 신규 시스템에서 Functionbeat를 선택하는 것은 적절하지 않습니다.

AWS 기반 서버리스 환경에서는 **Elastic Serverless Forwarder**와 같은 대안을 사용할 수 있습니다.

Elastic Serverless Forwarder는 AWS Lambda를 기반으로 CloudWatch Logs, S3, SQS, Kinesis 등의 이벤트를 Elastic으로 전달하는 기능을 제공합니다.

또한 Elastic Agent의 AWS Integration 등을 활용하는 방법도 검토할 수 있습니다.

중요한 것은 Functionbeat를 기존의 Beats 제품군으로 이해하되, 현재 신규 시스템에서는 지원되는 대체 수집 방식을 선택해야 한다는 점입니다.

---

#### 10. Elastic Agent와 Fleet

기존에는 로그 수집을 위해 Filebeat를 설치하고, 시스템 메트릭을 수집하기 위해 Metricbeat를 추가로 설치하는 방식이 일반적이었습니다.

예를 들어 하나의 서버에서 다음과 같이 여러 수집기를 운영할 수 있습니다.

```text
Application Server
│
├── Spring Boot Application
├── Filebeat
├── Metricbeat
└── Auditbeat
```

이러한 방식은 각 수집기를 독립적으로 관리할 수 있다는 장점이 있습니다.

하지만 서버가 증가하면 여러 Beats의 설정 파일과 버전을 관리해야 하는 부담도 증가합니다.

이러한 문제를 개선하기 위해 Elastic은 **Elastic Agent**를 제공합니다.

Elastic Agent는 로그, 메트릭, 보안 이벤트 등의 수집을 통합하여 관리할 수 있는 에이전트입니다.

또한 Fleet을 활용하면 여러 서버에 설치된 Elastic Agent의 정책을 중앙에서 관리할 수 있습니다.

##### Elastic Agent의 구조

```mermaid
flowchart TD
    A["Kibana Fleet"] --> B["Agent Policy"]

    B --> C["Elastic Agent 1"]
    B --> D["Elastic Agent 2"]
    B --> E["Elastic Agent 3"]

    C --> F["Logs / Metrics"]
    D --> G["Logs / Metrics"]
    E --> H["Logs / Metrics"]

    F --> I["Elasticsearch"]
    G --> I
    H --> I

    I --> J["Kibana"]
```

Fleet은 Elastic Agent에 적용할 정책을 관리합니다.

각 Elastic Agent는 정책에 따라 데이터를 수집하고 지정된 저장소로 전달합니다.

이를 통해 서버마다 여러 Beats 설정 파일을 직접 관리하는 부담을 줄일 수 있습니다.

##### Beats와 Elastic Agent 비교

| 구분 | Beats | Elastic Agent |
|---|---|---|
| 구성 방식 | 목적별 개별 수집기 | 통합 에이전트 |
| 설정 관리 | 개별 YAML 파일 중심 | Fleet 정책 또는 Standalone 설정 |
| 중앙 관리 | 별도 자동화 체계 필요 | Fleet 지원 |
| 로그 수집 | Filebeat | Integration 기반 |
| 메트릭 수집 | Metricbeat | Integration 기반 |
| 보안 기능 | 관련 Beat 활용 | 보안 Integration 활용 |
| 업그레이드 | 개별 관리 | Fleet을 통한 중앙 관리 가능 |
| 적합한 환경 | 기존 Beats 운영 환경 | 신규 통합 수집 환경 |

현재 Elastic 공식 문서에서는 신규 수집 환경에 Elastic Agent를 사용하는 방식을 적극적으로 안내하고 있습니다.

특히 Elastic Stack 모니터링에서는 Elastic Agent 기반 수집을 권장합니다.

다만 Beats가 더 이상 사용할 수 없는 제품이라는 의미는 아닙니다.

기존에 Filebeat와 Metricbeat를 안정적으로 운영하고 있다면 현재 요구사항과 마이그레이션 비용을 고려하여 유지하거나 점진적으로 전환할 수 있습니다.

---

#### 11. X-Pack이란?

X-Pack은 과거 Elastic Stack에서 보안, 알림, 모니터링, 머신러닝 등의 확장 기능을 묶어 제공하던 기능 모음입니다.

기본적인 Elasticsearch의 검색 및 분석 기능을 넘어 운영 환경에서 필요한 다양한 기능을 제공하는 역할을 했습니다.

과거에는 별도의 플러그인 형태로 설치하는 방식이 사용되었습니다.

하지만 Elasticsearch 6.3부터 X-Pack 기능이 기본 배포판에 포함되기 시작했습니다.

따라서 현재 Elastic Stack에서는 과거처럼 별도의 X-Pack 플러그인을 설치할 필요가 없습니다.

다만 기능에 따라 사용 가능한 구독 등급과 권한이 달라질 수 있습니다.

##### X-Pack의 주요 기능

| 기능 | 설명 | 주요 활용 |
|---|---|---|
| Security | 인증, 권한, 암호화 | 데이터 접근 제어 |
| Alerting | 조건에 따른 자동 알림 | 장애 및 이상 징후 감지 |
| Monitoring | Elastic Stack 상태 확인 | 시스템 운영 모니터링 |
| Graph | 데이터 간 관계 분석 | 연관 관계 탐색 |
| Reporting | 데이터를 보고서로 출력 | 운영 보고서 생성 |
| Machine Learning | 데이터 기반 이상 탐지 | 비정상 패턴 분석 |

이러한 기능은 서로 독립적인 기능처럼 보이지만 실제 운영 환경에서는 함께 활용하는 경우가 많습니다.

예를 들어 Monitoring을 통해 CPU 사용률을 확인하고, Alerting을 통해 임계값 초과를 감지할 수 있습니다.

또한 Security를 통해 운영 담당자에게 필요한 대시보드 접근 권한만 부여할 수 있습니다.

---

#### 12. X-Pack Security

Security는 Elasticsearch와 Kibana의 접근을 제어하고 데이터를 보호하기 위한 기능입니다.

대표적으로 사용자 인증, 역할 기반 권한 관리, 통신 암호화 등을 제공합니다.

##### Authentication

Authentication은 사용자가 누구인지 확인하는 과정입니다.

예를 들어 Kibana에 접근할 때 사용자 계정과 비밀번호를 통해 인증할 수 있습니다.

또한 API Key를 이용하여 애플리케이션이나 데이터 수집기가 Elasticsearch에 접근하도록 구성할 수 있습니다.

##### Authorization

Authorization은 인증된 사용자가 어떤 작업을 수행할 수 있는지 결정하는 과정입니다.

예를 들어 운영 담당자에게 로그 조회 권한은 제공하지만 인덱스 삭제 권한은 제공하지 않도록 구성할 수 있습니다.

이러한 권한 관리는 Role 기반 접근 제어(RBAC)를 통해 구현할 수 있습니다.

##### Encryption

Security는 TLS를 활용한 통신 암호화도 지원합니다.

이를 통해 Elasticsearch 클라이언트와 서버 사이에서 전달되는 데이터를 보호할 수 있습니다.

다만 TLS를 사용한다고 해서 저장된 데이터까지 자동으로 모두 암호화되는 것은 아닙니다.

전송 중 암호화와 저장 데이터 보호 정책은 구분해서 관리해야 합니다.

---

#### 13. X-Pack Alerting

Alerting은 특정 조건이 충족되었을 때 알림을 발생시키는 기능입니다.

예를 들어 다음과 같은 상황에서 활용할 수 있습니다.

| 감지 대상 | 예시 조건 |
|---|---|
| CPU | 일정 시간 동안 높은 사용률 유지 |
| JVM Heap | 메모리 사용량 증가 |
| Disk | 디스크 여유 공간 부족 |
| Elasticsearch | Cluster Health 변경 |
| Logstash | 이벤트 처리 지연 증가 |
| 애플리케이션 | 오류 발생률 급증 |

단순히 임계값을 초과하는 순간 알림을 발생시키는 것보다 일정 시간 동안 조건이 지속되는지 확인하도록 설계하는 것이 유용할 수 있습니다.

예를 들어 CPU 사용률이 순간적으로 높아졌다는 이유만으로 장애 알림을 발생시키면 불필요한 알림이 증가할 수 있습니다.

따라서 시스템의 정상적인 사용 패턴을 고려하여 알림 조건을 설정해야 합니다.

또한 알림 발생 조건과 실제 알림을 전달하는 Connector는 별도로 관리됩니다.

Slack, 이메일, Webhook 등 외부 알림 채널을 사용하려면 해당 Connector를 구성해야 합니다.

일부 Connector와 고급 알림 기능은 구독 조건에 따라 제공 범위가 달라집니다.

---

#### 14. X-Pack Monitoring

Monitoring은 Elasticsearch, Kibana, Logstash 등 Elastic Stack 구성 요소의 상태와 성능을 확인하기 위한 기능입니다.

현재는 일반적으로 Stack Monitoring이라는 명칭을 사용합니다.

Stack Monitoring을 활용하면 다음과 같은 정보를 확인할 수 있습니다.

| 구성 요소 | 확인할 수 있는 정보 |
|---|---|
| Elasticsearch Cluster | 클러스터 상태, 인덱스, 샤드 |
| Elasticsearch Node | CPU, JVM Heap, 디스크, 노드 상태 |
| Kibana | 요청량, 응답 시간, 인스턴스 상태 |
| Logstash | 이벤트 수신량, 처리량, 지연 |
| Beats | 수집기 상태와 관련 지표 |

##### Elasticsearch Cluster Monitoring

Elasticsearch의 클러스터 상태는 일반적으로 Green, Yellow, Red로 구분됩니다.

| 상태 | 의미 |
|---|---|
| Green | 모든 Primary 및 Replica Shard가 할당된 상태 |
| Yellow | 모든 Primary Shard는 할당되었지만 일부 Replica Shard가 미할당된 상태 |
| Red | 하나 이상의 Primary Shard가 미할당된 상태 |

Yellow 상태가 발생했다면 복제 샤드의 할당 상태를 확인해야 합니다.

예를 들어 노드 수가 부족하거나 샤드 할당 정책이 제한되어 있다면 Replica Shard를 할당하지 못할 수 있습니다.

다만 Yellow 상태만으로 장애 원인을 확정할 수는 없습니다.

정확한 원인을 파악하려면 샤드 할당 상태와 관련 로그를 추가로 확인해야 합니다.

##### Elasticsearch Node Monitoring

노드별 모니터링에서는 다음과 같은 지표를 확인할 수 있습니다.

| 지표 | 의미 |
|---|---|
| CPU Usage | CPU 사용률 |
| Load Average | 시스템 부하 평균 |
| JVM Memory | JVM 메모리 사용량 |
| Disk Free Space | 남은 디스크 공간 |
| Shards | 노드에 할당된 샤드 수 |

특히 JVM Heap 사용량과 디스크 여유 공간은 Elasticsearch 운영에서 중요한 지표입니다.

JVM Heap 사용량이 지속적으로 높아지면 GC 부담이 증가할 수 있습니다.

또한 디스크 사용량이 높아지면 샤드 할당이나 색인 처리에 영향을 줄 수 있습니다.

하지만 CPU 사용률이나 JVM Heap 사용량이 일시적으로 상승했다는 이유만으로 장애라고 단정할 수는 없습니다.

검색량, 색인량, GC 동작, 디스크 상태 등을 함께 분석해야 합니다.

##### Kibana Monitoring

Kibana 자체의 상태도 모니터링할 수 있습니다.

대표적인 항목은 다음과 같습니다.

| 지표 | 의미 |
|---|---|
| Instances | Kibana 인스턴스 수 |
| Requests | 요청 처리량 |
| Connections | 연결 상태 |
| Max Response Time | 관측된 최대 응답 시간 |
| Memory Usage | 메모리 사용량 |
| Client Requests | 클라이언트 요청 추이 |
| Client Response Time | 클라이언트 응답 시간 추이 |

예를 들어 Elasticsearch의 검색 성능에는 문제가 없지만 Kibana 화면이 느리게 표시된다면 Kibana 인스턴스의 메모리 사용량과 응답 시간을 확인할 수 있습니다.

이처럼 Elasticsearch와 Kibana를 구분하여 모니터링하면 문제가 발생한 영역을 파악하는 데 도움이 됩니다.

##### Logstash Monitoring

Logstash는 Input, Filter, Output으로 구성된 데이터 처리 파이프라인을 제공합니다.

데이터가 정상적으로 수집되더라도 Logstash 내부에서 처리 지연이 발생할 수 있습니다.

대표적인 모니터링 지표는 다음과 같습니다.

| 지표 | 설명 |
|---|---|
| Events Received Rate | 단위 시간당 수신 이벤트 수 |
| Events Emitted Rate | 단위 시간당 발행 이벤트 수 |
| Events Latency | 이벤트 처리 지연 관련 지표 |
| CPU Usage | Logstash CPU 사용량 |
| JVM Memory | JVM 메모리 사용량 |
| Uptime | Logstash 가동 시간 |

예를 들어 초당 1,000건의 이벤트가 유입되는데 출력 처리량이 지속적으로 낮다면 파이프라인 내부에 병목이 발생하고 있는지 확인할 수 있습니다.

다만 수신 이벤트 수와 발행 이벤트 수가 다르다고 해서 반드시 데이터가 유실되었다는 의미는 아닙니다.

필터 조건에 따라 이벤트가 제거되었거나, 여러 이벤트가 하나로 처리되는 등 파이프라인 구성에 따라 차이가 발생할 수 있습니다.

또한 누적 이벤트 카운터와 초당 이벤트 처리율은 서로 다른 지표입니다.

운영 환경에서는 이러한 차이를 구분해서 분석해야 합니다.

##### 현재 Stack Monitoring의 데이터 수집 방식

과거에는 X-Pack 설치와 함께 내부 모니터링 데이터를 수집하는 방식이 사용되었습니다.

하지만 현재 Elastic Stack에서는 Elastic Agent 기반의 모니터링 데이터 수집을 권장합니다.

Elastic Agent에 Elasticsearch, Kibana, Logstash 관련 Integration을 추가하고 해당 데이터를 Stack Monitoring에서 조회하도록 구성할 수 있습니다.

또한 운영 클러스터와 모니터링 클러스터를 분리하는 구조도 고려할 수 있습니다.

이는 운영 클러스터에 장애가 발생하더라도 별도의 모니터링 저장소에서 관련 정보를 확인할 수 있도록 하기 위한 방법입니다.

---

#### 15. X-Pack Graph

Graph는 데이터 사이의 관계를 분석하는 기능입니다.

예를 들어 사용자와 상품, 주문 사이에 어떤 연관 관계가 있는지 탐색할 수 있습니다.

```mermaid
flowchart LR
    A["User A"] --> B["Product 1"]
    A --> C["Product 2"]

    D["User B"] --> B
    D --> E["Product 3"]
```

이러한 구조를 활용하면 여러 데이터 사이의 관계를 시각적으로 탐색할 수 있습니다.

다만 Graph는 단순히 모든 문서의 관계를 자동으로 완전하게 표시하는 기능은 아닙니다.

검색 결과와 관련성 분석을 통해 연관된 항목을 탐색하는 기능이므로 데이터 구조와 분석 목적에 따라 결과가 달라질 수 있습니다.

---

#### 16. X-Pack Reporting

Reporting은 Kibana에서 분석한 데이터를 보고서 형태로 출력하는 기능입니다.

대표적으로 CSV나 PDF 등의 형식을 활용할 수 있습니다.

예를 들어 운영 대시보드의 주요 지표를 정기적인 보고서로 제공할 수 있습니다.

또한 검색 결과를 CSV로 내보내 외부 분석에 활용할 수 있습니다.

다만 Reporting의 출력 형식과 자동화 기능은 사용하는 Kibana 버전 및 구독 조건에 따라 달라질 수 있습니다.

특히 대량의 데이터를 CSV로 내보낼 때는 데이터 크기 제한, 작업 실행 시간, 사용자 권한 등을 고려해야 합니다.

---

#### 17. X-Pack Machine Learning

Machine Learning은 데이터의 패턴을 분석하여 비정상적인 변화를 탐지하는 데 활용할 수 있습니다.

예를 들어 평소와 다른 CPU 사용 패턴이나 로그 발생량의 급격한 증가 등을 분석할 수 있습니다.

일반적인 임계값 기반 모니터링과 비교하면 다음과 같은 차이가 있습니다.

| 구분 | 임계값 기반 알림 | Machine Learning 기반 이상 탐지 |
|---|---|---|
| 판단 방식 | 미리 정의한 조건 | 데이터에서 학습한 패턴 |
| 대표 예시 | CPU 90% 초과 | 평소 패턴 대비 비정상적인 CPU 사용 |
| 장점 | 명확한 조건 | 복잡한 변화 패턴 분석 |
| 고려 사항 | 임계값 관리 | 학습 데이터와 모델 특성 |

예를 들어 CPU 사용률이 80%라는 값은 서비스에 따라 정상일 수도 있고 비정상일 수도 있습니다.

Machine Learning 기반 이상 탐지는 과거 패턴과 현재 데이터를 비교하여 이러한 차이를 분석하는 데 활용할 수 있습니다.

다만 이상 탐지 결과는 원인 분석을 위한 신호로 활용해야 합니다.

이상 징후가 탐지되었다고 해서 특정 장애 원인이 자동으로 확정되는 것은 아닙니다.

또한 Machine Learning 기능은 구독 조건에 따라 사용 가능 여부가 달라질 수 있습니다.

---

### 예제

이번에는 실제 운영 환경을 가정하여 Filebeat와 Metricbeat를 이용해 데이터를 수집하고, Elasticsearch와 Kibana에서 확인하는 방법을 살펴보겠습니다.

아래 예제는 현재 Elastic 공식 문서에서 제공하는 주요 설정 방식을 바탕으로 별도로 구성한 예시입니다.

Elasticsearch와 Kibana가 이미 실행 중이며, 해당 버전과 호환되는 Beats가 설치되어 있다고 가정합니다.

실행 환경에 맞는 Elasticsearch 주소, 인증 정보, 인증서 경로를 설정해야 합니다.

#### 1. Filebeat로 Spring Boot 로그 수집하기

Spring Boot 애플리케이션에서 다음과 같은 JSON 로그를 생성한다고 가정하겠습니다.

```json
{
  "service": "payment-api",
  "level": "ERROR",
  "status_code": 500,
  "request_id": "req-12345",
  "message": "Payment processing failed"
}
```

로그 파일의 저장 경로는 다음과 같습니다.

```text
/var/log/payment-api/app.log
```

Filebeat가 해당 파일을 읽어 Elasticsearch로 전달하도록 설정하겠습니다.

##### filebeat.yml

```yaml
filebeat.inputs:
  - type: filestream
    id: payment-api-log
    enabled: true
    paths:
      - /var/log/payment-api/*.log

    parsers:
      - ndjson:
          target: ""
          add_error_key: true

output.elasticsearch:
  hosts:
    - "https://elasticsearch.example.com:9200"

  api_key: "${ELASTIC_API_KEY}"

  ssl.certificate_authorities:
    - "/etc/filebeat/certs/http_ca.crt"
```

위 설정은 다음과 같은 역할을 수행합니다.

| 설정 | 설명 |
|---|---|
| `filebeat.inputs` | 수집할 입력 데이터 정의 |
| `type: filestream` | 로그 파일 수집 방식 지정 |
| `id` | Filebeat Input의 고유 식별자 |
| `paths` | 수집 대상 로그 파일 경로 |
| `parsers` | 로그 데이터 파싱 설정 |
| `ndjson` | 한 줄에 하나의 JSON 객체가 있는 로그 해석 |
| `target: ""` | JSON 필드를 이벤트의 최상위 필드로 배치 |
| `add_error_key` | JSON 파싱 오류 정보 추가 |
| `output.elasticsearch` | Elasticsearch 출력 설정 |
| `hosts` | Elasticsearch 접속 주소 |
| `api_key` | 인증에 사용할 API Key |
| `ssl.certificate_authorities` | 서버 인증서 검증에 사용할 CA 인증서 |

여기서 `filestream`은 Filebeat의 파일 수집을 위한 Input입니다.

각 Input에는 고유한 `id`를 지정해야 합니다.

또한 위 예제에서는 JSON 로그를 한 줄씩 저장하는 구조를 가정했습니다.

여러 줄에 걸쳐 생성되는 Java Exception Stack Trace를 하나의 이벤트로 수집하려면 별도의 Multiline 설정을 고려해야 합니다.

##### Filebeat 설정 검증

설정 파일을 작성했다면 다음 명령어를 실행할 수 있습니다.

```bash
filebeat test config -e
```

이 명령어는 Filebeat 설정의 유효성을 검사합니다.

설정이 정상이라면 일반적으로 다음과 같은 메시지를 확인할 수 있습니다.

```text
Config OK
```

다음 명령어는 Elasticsearch와의 출력 연결을 검사합니다.

```bash
filebeat test output -e
```

이 명령어는 설정된 Output을 기준으로 연결 상태를 확인합니다.

정상 연결 여부뿐 아니라 TLS 및 인증 관련 문제가 있는지도 점검할 수 있습니다.

다만 출력 연결 테스트가 성공했다고 해서 실제 로그가 정상적으로 색인되었다는 의미는 아닙니다.

로그 파일 읽기 권한과 JSON 파싱, 이벤트 전달 상태 등을 추가로 확인해야 합니다.

##### Filebeat 실행

설치된 환경에서 다음과 같이 실행할 수 있습니다.

```bash
filebeat -e
```

`-e` 옵션은 로그를 표준 오류 출력으로 전달하도록 설정합니다.

서비스로 설치된 환경에서는 운영체제에 맞는 서비스 관리 방식을 사용하는 것이 좋습니다.

##### Kibana에서 확인

Filebeat가 데이터를 정상적으로 전송했다면 Kibana의 Discover에서 수집된 로그를 확인할 수 있습니다.

기본 Filebeat 데이터 스트림이나 인덱스 이름은 버전과 설정에 따라 달라질 수 있으므로 실제 생성된 데이터 저장소를 확인해야 합니다.

예를 들어 `filebeat-*`에 해당하는 데이터를 수집했다면 해당 Data View를 이용하여 조회할 수 있습니다.

로그가 정상적으로 JSON 형태로 파싱되었다면 `service`, `level`, `status_code` 등의 필드를 기준으로 검색하거나 집계할 수 있습니다.

다만 위 예제는 로그에 별도의 이벤트 발생 시각이 없는 구조입니다.

실제 운영 환경에서는 애플리케이션이 생성한 시간과 수집 시각을 구분하고, 필요한 경우 Ingest Pipeline 등을 통해 이벤트 시간을 `@timestamp`에 반영하는 것이 좋습니다.

---

#### 2. Metricbeat로 시스템 메트릭 수집하기

이번에는 Metricbeat를 이용하여 CPU, 메모리, 네트워크 등의 메트릭을 수집하겠습니다.

##### metricbeat.yml

```yaml
metricbeat.modules:
  - module: system
    enabled: true
    period: 10s

    metricsets:
      - cpu
      - load
      - memory
      - network
      - process
      - process_summary
      - filesystem
      - fsstat
      - uptime

    processes:
      - ".*"

output.elasticsearch:
  hosts:
    - "https://elasticsearch.example.com:9200"

  api_key: "${ELASTIC_API_KEY}"

  ssl.certificate_authorities:
    - "/etc/metricbeat/certs/http_ca.crt"
```

각 설정의 의미는 다음과 같습니다.

| 설정 | 설명 |
|---|---|
| `metricbeat.modules` | 수집할 Module 정의 |
| `module: system` | 시스템 메트릭 수집 |
| `enabled: true` | Module 활성화 |
| `period: 10s` | 10초 주기로 수집 |
| `metricsets` | 수집할 메트릭 종류 |
| `processes` | 수집 대상 프로세스 선택 |
| `output.elasticsearch` | 데이터 전달 대상 |
| `api_key` | Elasticsearch 인증 |
| `ssl.certificate_authorities` | CA 인증서 설정 |

`period: 10s`는 수집 주기를 10초로 지정합니다.

수집 주기를 짧게 설정하면 시스템의 변화를 더 세밀하게 관찰할 수 있습니다.

하지만 그만큼 수집되는 데이터가 증가하므로 Elasticsearch의 저장 공간과 수집 비용도 고려해야 합니다.

또한 `processes: [".*"]`처럼 모든 프로세스를 수집하면 데이터량이 증가할 수 있습니다.

실제 운영 환경에서는 필요한 프로세스만 수집하거나 상위 프로세스를 제한하는 방식도 검토해야 합니다.

##### Metricbeat 설정 검증

```bash
metricbeat test config -e
```

설정 파일의 유효성을 확인합니다.

```bash
metricbeat test output -e
```

출력 대상과의 연결 상태를 확인합니다.

##### Metricbeat 실행

```bash
metricbeat -e
```

정상적으로 실행되면 설정된 Module을 기준으로 시스템 메트릭을 주기적으로 수집합니다.

##### Kibana에서 확인

Metricbeat 데이터는 일반적으로 시계열 분석에 적합합니다.

예를 들어 다음과 같은 항목을 차트로 구성할 수 있습니다.

| 메트릭 | 시각화 |
|---|---|
| CPU 사용률 | Line Chart |
| 메모리 사용률 | Area Chart |
| 디스크 여유 공간 | Metric |
| 네트워크 송수신량 | Line Chart |
| 프로세스별 CPU 사용량 | Data Table |

특히 CPU 사용률과 메모리 사용률을 API 요청량과 함께 비교하면 시스템 부하와 애플리케이션 성능 사이의 관계를 분석하는 데 도움이 됩니다.

---

#### 3. Heartbeat로 API 상태 확인하기

이번에는 Heartbeat를 이용하여 Spring Boot 애플리케이션의 Health Endpoint를 확인하겠습니다.

##### heartbeat.yml

```yaml
heartbeat.monitors:
  - type: http
    id: payment-api-health
    name: Payment API Health

    hosts:
      - "https://api.example.com/actuator/health"

    schedule: "@every 10s"

    check.response.status:
      - 200

output.elasticsearch:
  hosts:
    - "https://elasticsearch.example.com:9200"

  api_key: "${ELASTIC_API_KEY}"

  ssl.certificate_authorities:
    - "/etc/heartbeat/certs/http_ca.crt"
```

이 설정은 10초마다 지정한 HTTP Endpoint에 요청을 보내고 응답 상태를 확인합니다.

정상적인 HTTP 200 응답을 받으면 해당 검사 조건을 만족한 것으로 판단할 수 있습니다.

여기서 주의할 점은 Heartbeat가 API의 모든 비즈니스 로직을 검증하는 것은 아니라는 사실입니다.

예를 들어 결제 승인 기능이 정상적으로 동작하지 않더라도 단순 Health Endpoint는 HTTP 200을 반환할 수 있습니다.

따라서 서비스의 특성에 따라 Health Check와 실제 비즈니스 기능에 대한 검증을 구분해야 합니다.

---

#### 4. Elasticsearch 클러스터 상태 조회하기

Elasticsearch는 REST API를 통해 클러스터 상태를 확인할 수 있습니다.

Kibana Dev Tools Console에서는 다음과 같이 실행할 수 있습니다.

```http
GET _cluster/health
```

터미널에서는 `curl`을 이용할 수 있습니다.

```bash
curl --fail --silent --show-error \
  --cacert /etc/elasticsearch/certs/http_ca.crt \
  -H "Authorization: ApiKey ${ELASTIC_API_KEY}" \
  "${ELASTICSEARCH_URL}/_cluster/health?pretty"
```

이 명령어는 Elasticsearch의 Cluster Health API를 호출합니다.

`--cacert`는 TLS 서버 인증서를 검증할 때 사용할 CA 인증서를 지정합니다.

`Authorization` 헤더는 API Key 인증 정보를 전달합니다.

`pretty`는 JSON 응답을 읽기 쉬운 형식으로 출력하도록 합니다.

실제 응답에는 다음과 같은 항목이 포함될 수 있습니다.

```json
{
  "cluster_name": "production-cluster",
  "status": "yellow",
  "number_of_nodes": 3,
  "active_primary_shards": 20,
  "active_shards": 39,
  "unassigned_shards": 1
}
```

위 JSON은 응답 구조를 설명하기 위한 예시입니다.

실제 반환되는 클러스터 상태와 샤드 개수는 실행 환경에 따라 달라집니다.

또한 실제 응답에는 다른 필드들도 함께 포함됩니다.

여기서 `status`가 `yellow`라면 Replica Shard의 할당 상태를 확인해야 합니다.

`unassigned_shards`는 할당되지 않은 샤드의 개수를 의미합니다.

하지만 해당 정보만으로 샤드가 할당되지 않은 원인을 확정할 수는 없습니다.

정확한 원인을 확인하려면 다음 API를 활용할 수 있습니다.

```http
GET _cat/shards?v
```

또한 특정 샤드가 할당되지 않은 이유를 분석하려면 Shard Allocation Explain API를 사용할 수 있습니다.

```json
POST _cluster/allocation/explain
{
}
```

요청 본문을 빈 객체로 전달하면 Elasticsearch가 미할당 샤드 하나를 선택하여 할당되지 않은 이유를 설명할 수 있습니다.

실제 분석 결과는 클러스터 상태에 따라 달라집니다.

---

#### 5. Logstash 이벤트 처리 상태 확인하기

Logstash는 자체 REST API를 통해 실행 상태와 처리 정보를 제공합니다.

기본적으로 Logstash의 API는 일반적으로 9600 포트를 사용합니다.

다음 명령어로 이벤트 처리 관련 통계를 확인할 수 있습니다.

```bash
curl --fail --silent --show-error \
  "http://127.0.0.1:9600/_node/stats/events?pretty"
```

이 명령어는 로컬에서 실행 중인 Logstash의 Node Stats API를 호출합니다.

주요 응답 항목은 다음과 같습니다.

| 항목 | 설명 |
|---|---|
| `in` | 입력된 이벤트 수 |
| `filtered` | 필터 단계에서 처리된 이벤트 수 |
| `out` | 출력 단계로 전달된 이벤트 수 |
| `duration_in_millis` | 누적 이벤트 처리 시간 |
| `queue_push_duration_in_millis` | 큐에 이벤트를 전달하는 과정의 누적 시간 |

이 값들은 일반적으로 누적 카운터 성격의 지표입니다.

따라서 초당 처리량을 구하려면 서로 다른 시점의 누적값 차이를 시간 간격으로 나누어 계산해야 합니다.

예를 들어 10초 동안 `events.out`이 10,000 증가했다면 해당 구간의 평균 출력 처리량은 초당 1,000건입니다.

다만 실제 이벤트 처리 흐름은 Logstash의 파이프라인 구성에 따라 달라집니다.

또한 Logstash의 모니터링 API는 기본적으로 별도의 인증 없이 접근 가능한 구성일 수 있으므로 외부 네트워크에 무분별하게 노출해서는 안 됩니다.

필요한 경우 API 접근 범위를 제한하거나 보안 설정을 적용해야 합니다.

---

### 구조

#### 1. Elastic Stack의 전체 데이터 수집 구조

Elastic Stack의 데이터 처리 구조는 크게 데이터 수집, 데이터 처리, 저장 및 검색, 시각화 및 모니터링 영역으로 나눌 수 있습니다.

```mermaid
flowchart TD
    A["Spring Boot Application"] --> B["Application Logs"]
    A --> C["System Metrics"]

    B --> D["Filebeat"]
    C --> E["Metricbeat"]

    F["Windows Events"] --> G["Winlogbeat"]
    H["Network Traffic"] --> I["Packetbeat"]
    J["Security Events"] --> K["Auditbeat"]
    L["Service Health"] --> M["Heartbeat"]

    D --> N["Logstash / Direct Output"]
    E --> N
    G --> N
    I --> N
    K --> N
    M --> N

    N --> O["Elasticsearch"]

    O --> P["Kibana Discover"]
    O --> Q["Kibana Dashboard"]
    O --> R["Stack Monitoring"]

    P --> S["Data Analysis"]
    Q --> S
    R --> T["Monitoring / Alerting"]
```

각 Beats는 자신이 담당하는 데이터를 수집합니다.

수집된 데이터는 Elasticsearch에 직접 전달되거나 Logstash를 거쳐 전달될 수 있습니다.

Elasticsearch는 데이터를 저장하고 검색 및 집계 기능을 제공합니다.

Kibana에서는 이러한 데이터를 탐색하거나 대시보드로 시각화할 수 있습니다.

또한 Stack Monitoring에서는 Elastic Stack 구성 요소 자체의 상태를 확인할 수 있습니다.

#### 2. 현재 권장되는 Elastic Agent 기반 구조

신규 환경에서는 여러 Beats를 개별적으로 설치하는 대신 Elastic Agent를 활용할 수 있습니다.

```mermaid
flowchart TD
    A["Kibana"] --> B["Fleet"]
    B --> C["Agent Policy"]

    C --> D["Elastic Agent"]

    D --> E["System Integration"]
    D --> F["Application Logs Integration"]
    D --> G["Security Integration"]
    D --> H["Service Integration"]

    E --> I["Elasticsearch"]
    F --> I
    G --> I
    H --> I

    I --> J["Discover / Dashboard"]
    I --> K["Stack Monitoring"]
```

이 구조에서는 Fleet에서 데이터 수집 정책을 관리할 수 있습니다.

각 Elastic Agent는 정책에 따라 필요한 데이터를 수집합니다.

다만 Fleet 관리 기능을 사용하려면 Fleet Server 등 필요한 관리 인프라가 구성되어 있어야 합니다.

Elastic Agent는 Standalone 방식으로도 사용할 수 있으므로 반드시 Fleet을 사용해야 하는 것은 아닙니다.

#### 3. 데이터 수집 장애가 발생했을 때의 구조

데이터 수집 시스템을 운영할 때는 정상적인 처리 흐름뿐 아니라 장애 상황도 고려해야 합니다.

```mermaid
flowchart TD
    A["Application Logs"] --> B["Filebeat"]
    B --> C{"Output 정상?"}

    C -->|Yes| D["Elasticsearch"]
    C -->|No| E["Queue / Retry"]

    E --> F{"복구 가능?"}
    F -->|Yes| D
    F -->|No| G["운영 알림 및 장애 대응"]

    D --> H["Kibana"]
```

이 구조는 개념적인 장애 대응 흐름을 표현한 것입니다.

실제 Beats의 큐와 재시도 동작은 사용하는 제품과 설정에 따라 달라집니다.

특히 로그 파일이 삭제되거나 디스크 공간이 부족해지는 상황에서는 재시도 기능만으로 데이터 보존을 보장할 수 없습니다.

따라서 운영 환경에서는 로그 파일 보관 정책, 수집 상태, 출력 지연, 저장 공간 등을 함께 관리해야 합니다.

---

### 실무에서의 활용

Elastic Stack은 단순히 로그를 저장하기 위한 도구가 아닙니다.

수집된 데이터를 기반으로 서비스의 상태를 분석하고, 장애 원인을 추적하며, 운영 과정에서 반복되는 업무를 자동화할 수 있습니다.

특히 데이터 수집 시스템을 설계할 때는 데이터 종류별 수집 방법을 결정하는 것보다 어떤 문제를 해결하기 위해 해당 데이터를 수집하는지 정의하는 것이 중요합니다.

다음은 실제 백엔드 시스템에서 활용할 수 있는 대표적인 사례입니다.

#### 1. Spring Boot 애플리케이션의 통합 로그 수집

여러 서버에서 실행되는 Spring Boot 애플리케이션의 로그를 Filebeat 또는 Elastic Agent로 수집할 수 있습니다.

예를 들어 결제 API가 여러 인스턴스로 구성되어 있다면 각 인스턴스에서 발생한 로그를 Elasticsearch에 저장할 수 있습니다.

이때 서비스 이름, 서버 이름, 요청 식별자, 로그 레벨 등을 일관된 필드로 기록하는 것이 좋습니다.

이렇게 하면 오류가 발생했을 때 서버마다 직접 접속하지 않아도 특정 요청과 관련된 로그를 검색할 수 있습니다.

또한 여러 서비스에서 동일한 요청 식별자를 사용하면 서비스 사이의 호출 흐름을 추적하는 데 도움이 됩니다.

#### 2. 서버 CPU 및 메모리 사용량 모니터링

Metricbeat 또는 Elastic Agent를 이용하여 서버의 CPU와 메모리 사용량을 수집할 수 있습니다.

예를 들어 API 요청량이 증가하는 시간대에 CPU 사용률도 함께 증가하는지 확인할 수 있습니다.

또한 메모리 사용량이 지속적으로 증가한다면 메모리 누수나 캐시 사용량 증가 등의 가능성을 조사할 수 있습니다.

다만 운영체제 전체 메모리 사용량과 JVM Heap 사용량은 서로 다른 지표입니다.

Java 애플리케이션을 운영한다면 JVM Heap, GC, Native Memory 등의 지표를 함께 분석하는 것이 좋습니다.

#### 3. Elasticsearch 클러스터 장애 조기 감지

Stack Monitoring을 통해 클러스터의 Health와 샤드 할당 상태를 확인할 수 있습니다.

예를 들어 클러스터 상태가 Green에서 Yellow로 변경되었다면 Replica Shard의 할당 상태를 조사할 수 있습니다.

이러한 상태 변화에 Alerting을 연결하면 운영자가 지속적으로 대시보드를 확인하지 않아도 이상 징후를 파악할 수 있습니다.

특히 클러스터의 디스크 여유 공간과 JVM Heap 사용량을 함께 모니터링하면 장애 발생 전에 대응할 수 있는 가능성이 높아집니다.

#### 4. Logstash 데이터 수집 지연 분석

Logstash를 이용하여 여러 시스템의 로그를 수집하고 있다면 이벤트 처리량과 지연 시간을 지속적으로 확인하는 것이 좋습니다.

예를 들어 특정 시간대에 수신 이벤트가 급증했지만 출력 처리량이 증가하지 않는다면 파이프라인의 병목 가능성을 조사할 수 있습니다.

이때 Input, Filter, Output 단계의 처리 시간을 구분하여 확인하는 것이 중요합니다.

복잡한 정규식 처리나 외부 API 호출 등이 포함된 Filter가 병목을 발생시킬 수도 있습니다.

또한 Elasticsearch가 이벤트를 받아들이는 속도가 느려져 Output 단계에서 지연이 발생할 수도 있습니다.

이처럼 Logstash의 처리 지표와 Elasticsearch의 색인 성능을 함께 분석해야 원인을 더 정확하게 파악할 수 있습니다.

#### 5. 결제 시스템의 장애와 인프라 상태 연계 분석

결제 시스템에서는 외부 PG사와의 통신 오류, 내부 처리 예외, 데이터베이스 지연 등 다양한 장애가 발생할 수 있습니다.

이러한 오류를 Filebeat로 수집하고 인프라 메트릭을 Metricbeat로 수집하면 동일한 시간대의 데이터를 함께 분석할 수 있습니다.

예를 들어 외부 결제 API의 Timeout이 증가했을 때 내부 서버의 CPU 사용률과 네트워크 상태를 함께 확인할 수 있습니다.

내부 서버의 리소스 상태가 정상이라면 외부 API 지연이나 네트워크 경로 문제를 추가로 조사할 수 있습니다.

다만 결제 시스템의 민감정보가 로그에 포함되지 않도록 각별히 주의해야 합니다.

카드번호, 인증 토큰, 결제 비밀번호 등의 정보는 수집 단계에서 제외하거나 적절하게 보호해야 합니다.

#### 6. 정기 배치 작업의 실행 상태 모니터링

Spring Batch를 사용하는 시스템에서는 배치 실행 결과를 구조화된 로그로 기록할 수 있습니다.

예를 들어 다음과 같은 항목을 수집할 수 있습니다.

| 항목 | 설명 |
|---|---|
| Job Name | 배치 작업 이름 |
| Start Time | 시작 시간 |
| End Time | 종료 시간 |
| Status | 실행 상태 |
| Read Count | 읽은 데이터 수 |
| Write Count | 저장한 데이터 수 |
| Skip Count | 건너뛴 데이터 수 |
| Error Message | 실패 원인 |

이 데이터를 Elasticsearch에 저장하면 배치 실행 시간의 변화나 실패 발생 추이를 분석할 수 있습니다.

특히 특정 배치 작업의 실행 시간이 평소보다 길어지는 경우 데이터량 증가나 외부 시스템 지연 등의 원인을 조사할 수 있습니다.

다만 Spring Batch의 JobRepository와 Elasticsearch의 모니터링 데이터는 역할이 다릅니다.

배치 실행 상태의 정합성을 보장하는 원천 저장소와 분석을 위한 로그 저장소를 구분하여 설계해야 합니다.

#### 7. Kafka 및 메시징 시스템의 메트릭 분석

Kafka와 같은 메시징 시스템에서는 메시지 처리량, Consumer Lag, Broker 상태 등 다양한 지표를 수집할 수 있습니다.

Metricbeat의 관련 모듈이나 Elastic Agent Integration을 활용하면 이러한 데이터를 Elasticsearch로 전달할 수 있습니다.

예를 들어 Consumer Lag이 증가하고 있다면 Consumer의 처리 속도가 Producer의 메시지 생성 속도를 따라가지 못하는 상황인지 분석할 수 있습니다.

하지만 Consumer Lag이 증가했다는 사실만으로 Consumer 코드에 문제가 있다고 단정해서는 안 됩니다.

메시지 처리량 증가, 외부 API 지연, 파티션 수, Consumer 재할당 등 다양한 원인을 함께 확인해야 합니다.

#### 8. Windows 서버의 보안 이벤트 통합 관리

Windows 서버를 운영하는 환경에서는 Winlogbeat를 이용하여 시스템 및 보안 이벤트를 수집할 수 있습니다.

예를 들어 로그인 실패 이벤트가 특정 시간대에 집중적으로 발생하는지 분석할 수 있습니다.

또한 서비스 중단, 시스템 오류, 계정 권한 변경 등의 이벤트를 중앙에서 관리할 수 있습니다.

이러한 데이터는 보안 점검과 장애 분석에 활용할 수 있습니다.

다만 이벤트 로그에는 사용자 계정과 시스템 관련 정보가 포함될 수 있으므로 접근 권한과 보관 정책을 적절하게 관리해야 합니다.

#### 9. 중요 설정 파일의 변경 감지

Auditbeat를 활용하면 중요한 시스템 설정 파일의 변경을 감지할 수 있습니다.

예를 들어 서버의 SSH 설정 파일이나 사용자 계정 관련 파일이 변경되었을 때 이벤트를 수집할 수 있습니다.

해당 이벤트를 Alerting과 연결하면 중요 파일의 변경을 운영 담당자에게 알릴 수 있습니다.

하지만 모든 파일 변경을 보안 사고로 판단하는 것은 적절하지 않습니다.

정상적인 배포나 운영 작업으로 인해 파일이 변경되는 경우도 있기 때문입니다.

따라서 변경 대상과 시간, 작업 주체 등을 함께 고려하여 알림 조건을 설계하는 것이 좋습니다.

#### 10. 서비스 가용성 및 Health Check 모니터링

Heartbeat를 활용하면 특정 서비스의 HTTP Endpoint가 정상적으로 응답하는지 주기적으로 확인할 수 있습니다.

예를 들어 결제 API와 주문 API의 Health Endpoint를 각각 등록할 수 있습니다.

응답 실패가 지속된다면 서비스가 정상적으로 접근 가능한지 조사할 수 있습니다.

다만 Health Check는 외부에서 서비스를 관찰하는 방법 중 하나입니다.

서비스 내부에서 실제 요청을 처리하는 과정에서 발생하는 장애까지 모두 감지하는 것은 아니므로 APM이나 애플리케이션 로그와 함께 활용하는 것이 좋습니다.

#### 11. 데이터 수집 파이프라인 자체의 장애 감지

데이터 수집 시스템은 다른 서비스를 모니터링하는 역할을 하지만, 수집 시스템 자체에도 장애가 발생할 수 있습니다.

예를 들어 Filebeat가 중단되거나 Elasticsearch 연결이 실패하면 실제 애플리케이션에서 오류가 발생하더라도 로그가 정상적으로 수집되지 않을 수 있습니다.

따라서 운영 환경에서는 데이터 수집기의 상태도 모니터링해야 합니다.

대표적으로 다음과 같은 항목을 확인할 수 있습니다.

| 항목 | 확인 목적 |
|---|---|
| Agent 상태 | 수집기가 정상적으로 실행 중인지 확인 |
| Output 연결 상태 | Elasticsearch 연결 가능 여부 |
| 수집 이벤트 수 | 데이터가 정상적으로 수집되는지 확인 |
| 출력 지연 | 이벤트 전달이 지연되는지 확인 |
| 내부 큐 상태 | 처리 대기 데이터가 증가하는지 확인 |
| 디스크 공간 | 로그 파일과 큐 저장 공간 확인 |

이러한 지표를 통해 수집 시스템의 장애를 감지할 수 있습니다.

특히 로그가 수집되지 않는 상황을 실제 서비스에 오류가 없는 상황으로 잘못 해석하지 않도록 주의해야 합니다.

#### 12. 운영 클러스터와 모니터링 클러스터 분리

Elasticsearch 클러스터 자체에 장애가 발생하면 동일한 클러스터에 저장되는 모니터링 데이터도 영향을 받을 수 있습니다.

예를 들어 운영 클러스터의 디스크 공간이 부족해 색인 작업이 정상적으로 수행되지 않는다면 모니터링 데이터 역시 저장되지 않을 가능성이 있습니다.

이러한 위험을 줄이기 위해 운영 데이터를 저장하는 클러스터와 모니터링 데이터를 저장하는 클러스터를 분리할 수 있습니다.

```mermaid
flowchart TD
    A["Application"] --> B["Production Elasticsearch"]

    C["Elastic Agent"] --> D["Monitoring Elasticsearch"]

    B --> E["Application Search"]
    D --> F["Monitoring Kibana"]

    F --> G["Stack Monitoring"]
    F --> H["Alerting"]
```

이 구조에서는 운영 클러스터의 문제가 모니터링 데이터 저장소에 직접적으로 영향을 주지 않도록 설계할 수 있습니다.

다만 모니터링 데이터 수집 경로 역시 장애에 영향을 받을 수 있으므로 단순히 클러스터를 분리하는 것만으로 완전한 장애 대응 체계가 마련되는 것은 아닙니다.

수집기의 상태와 네트워크 경로, 모니터링 클러스터의 가용성까지 함께 고려해야 합니다.

---

### 정리

Elastic Stack은 다양한 시스템에서 발생하는 데이터를 수집하고, 저장하며, 검색과 분석을 수행할 수 있는 플랫폼입니다.

이 과정에서 Beats는 로그, 메트릭, 네트워크, 보안 이벤트 등 다양한 종류의 데이터를 수집하는 역할을 담당합니다.

Filebeat는 로그 수집에 사용하고, Metricbeat는 시스템 및 서비스 메트릭을 수집합니다.

Packetbeat는 네트워크 통신 데이터를 분석하고, Winlogbeat와 Auditbeat는 운영체제 및 보안 관련 이벤트를 수집합니다.

Heartbeat는 서비스의 가용성을 확인하는 데 활용할 수 있습니다.

과거 서버리스 환경에서 사용되던 Functionbeat는 현재 지원이 종료되었으므로 신규 환경에서는 적절한 대체 수집 방식을 선택해야 합니다.

또한 현재 Elastic Stack에서는 여러 Beats를 개별적으로 관리하는 대신 Elastic Agent와 Fleet을 활용하여 데이터 수집 정책을 통합 관리할 수 있습니다.

X-Pack은 과거 Elastic Stack의 확장 기능을 묶어 제공하던 명칭입니다.

현재는 대부분의 기능이 Elastic Stack에 통합되어 있으며, Security, Alerting, Monitoring, Graph, Reporting, Machine Learning 등의 기능을 제공합니다.

주요 역할을 정리하면 다음과 같습니다.

| 구성 요소 | 핵심 역할 |
|---|---|
| Filebeat | 로그 수집 |
| Metricbeat | 시스템 및 서비스 메트릭 수집 |
| Packetbeat | 네트워크 데이터 분석 |
| Winlogbeat | Windows 이벤트 수집 |
| Auditbeat | 감사 및 보안 이벤트 수집 |
| Heartbeat | 서비스 가용성 확인 |
| Elastic Agent | 통합 데이터 수집 |
| Fleet | 에이전트 정책 중앙 관리 |
| Logstash | 데이터 변환 및 처리 |
| Elasticsearch | 데이터 저장, 검색 및 집계 |
| Kibana | 데이터 탐색과 시각화 |
| Stack Monitoring | Elastic Stack 상태 확인 |
| Alerting | 이상 징후 감지 및 알림 |

이러한 기술을 효과적으로 활용하려면 단순히 데이터를 많이 수집하는 것보다 실제 운영에 필요한 데이터를 정확하게 수집하는 것이 중요합니다.

수집 목적이 명확하지 않다면 불필요한 데이터가 증가하고 저장 비용과 검색 부하가 높아질 수 있습니다.

반대로 필요한 데이터가 누락되면 장애가 발생했을 때 원인을 파악하기 어려워질 수 있습니다.

따라서 데이터 수집 시스템을 설계할 때는 수집 목적과 데이터 종류, 수집 주기, 보관 기간, 보안 정책, 장애 복구 구조 등을 함께 고려해야 합니다.

또한 수집된 데이터를 Kibana에서 분석하고, Alerting을 통해 이상 징후를 감지하며, 지속적인 모니터링을 통해 시스템을 개선하는 흐름으로 연결하는 것이 좋습니다.

결국 Elastic Stack을 활용하는 목적은 단순히 로그를 중앙에 저장하는 데 있지 않습니다.

**시스템에서 발생하는 다양한 데이터를 하나의 분석 환경으로 연결하고, 운영 상태를 지속적으로 관찰하여 문제를 더 빠르고 정확하게 해결할 수 있는 기반을 만드는 데 있습니다.**

#### 한 줄 요약

**Beats와 Elastic Agent는 다양한 시스템에서 발생하는 데이터를 수집하는 역할을 담당하며, Elasticsearch·Kibana·Stack Monitoring·Alerting과 결합하여 서비스의 로그 분석, 성능 모니터링, 장애 대응을 위한 통합 운영 환경을 구성할 수 있습니다.**

#### 참고 문서

- [Elastic Beats Documentation](https://www.elastic.co/docs/reference/beats?utm_source=chatgpt.com)
- [Filebeat Documentation](https://www.elastic.co/docs/reference/beats/filebeat/filebeat-installation-configuration?utm_source=chatgpt.com)
- [Metricbeat Documentation](https://www.elastic.co/docs/reference/beats/metricbeat/metricbeat-installation-configuration?utm_source=chatgpt.com)
- [Heartbeat Documentation](https://www.elastic.co/docs/reference/beats/heartbeat/configuration-heartbeat-options?utm_source=chatgpt.com)
- [Elastic Agent와 Beats 비교](https://www.elastic.co/docs/reference/fleet/beats-agent-comparison?utm_source=chatgpt.com)
- [Beats에서 Elastic Agent로 전환하기](https://www.elastic.co/docs/reference/fleet/migrate-from-beats-to-elastic-agent?utm_source=chatgpt.com)
- [Elastic Stack Monitoring](https://www.elastic.co/docs/deploy-manage/monitor/stack-monitoring?utm_source=chatgpt.com)
- [Logstash Monitoring API](https://www.elastic.co/docs/reference/logstash/monitoring-logstash?utm_source=chatgpt.com)
- [Elastic Serverless Forwarder](https://www.elastic.co/docs/reference/aws-forwarder?utm_source=chatgpt.com)
- [Elastic Stack 기능 목록](https://www.elastic.co/elastic-stack/features?utm_source=chatgpt.com)
