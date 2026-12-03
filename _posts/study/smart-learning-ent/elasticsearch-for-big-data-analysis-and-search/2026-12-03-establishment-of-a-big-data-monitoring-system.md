---
layout: post
bigtitle: '빅데이터 분석 및 검색 시스템 구축을 위한 엘라스틱서치'
subtitle: 빅데이터 모니터링 시스템 구축
date: '2026-12-03 00:00:11 +0900'
categories:
    - elasticsearch-for-big-data-analysis-and-search
comments: true

---

# 빅데이터 모니터링 시스템 구축

# 빅데이터 모니터링 시스템 구축
 
* toc
{:toc}

---

### Kubernetes와 Docker 컨테이너 로그 모니터링 시스템 구축 - Filebeat, Metricbeat, Logstash, Elasticsearch, Kibana

애플리케이션을 운영할 때 로그는 시스템의 상태를 파악하고 장애 원인을 분석하기 위한 중요한 데이터입니다.

단일 서버에서 애플리케이션을 실행한다면 해당 서버에 접속하여 로그 파일을 확인하는 것만으로도 대부분의 문제를 조사할 수 있습니다.

하지만 서비스가 확장되어 여러 서버와 컨테이너에서 애플리케이션이 실행된다면 상황이 달라집니다.

예를 들어 Spring Boot 애플리케이션이 Kubernetes 환경에서 운영되고 있다고 가정하겠습니다.

애플리케이션은 여러 Pod에 분산되어 있으며, 각 Pod는 서로 다른 Node에서 실행될 수 있습니다.

또한 트래픽 증가에 따라 Pod가 추가되거나, 장애가 발생한 Pod가 종료되고 새로운 Pod가 생성될 수도 있습니다.

이때 특정 API에서 오류가 발생한다면 다음과 같은 정보를 확인해야 합니다.

- 오류가 발생한 애플리케이션은 무엇인가?
- 어떤 Node와 Pod에서 오류가 발생했는가?
- 해당 Pod가 재시작되었는가?
- 동일한 오류가 다른 Pod에서도 발생하는가?
- 오류 발생 시점에 CPU와 메모리 사용량은 어떠했는가?
- Redis나 데이터베이스에서 처리 지연이 발생했는가?
- 최근 배포 이후 오류 발생률이 증가했는가?

이러한 정보를 확인하기 위해 매번 개별 컨테이너에 접속하는 방식은 운영 효율성이 떨어집니다.

특히 컨테이너는 생성과 삭제가 반복되는 특성을 가지고 있기 때문에 로그를 컨테이너 내부에만 저장하면 컨테이너 종료와 함께 로그를 확인하기 어려워질 수 있습니다.

이러한 문제를 해결하기 위해서는 분산된 컨테이너에서 발생하는 로그를 중앙으로 수집하고, 검색 및 분석할 수 있는 환경이 필요합니다.

Elastic Stack은 이러한 요구사항을 해결하기 위한 데이터 수집, 저장, 검색, 분석 및 시각화 기능을 제공합니다.

Filebeat는 여러 컨테이너에서 발생하는 로그를 수집하고, Metricbeat는 시스템과 서비스의 메트릭을 수집합니다.

Logstash는 수집된 데이터를 가공하며, Elasticsearch는 데이터를 저장하고 검색 및 집계 기능을 제공합니다.

Kibana는 Elasticsearch에 저장된 데이터를 시각화하여 운영자가 시스템의 상태를 한눈에 확인할 수 있도록 지원합니다.

이번 글에서는 Kubernetes와 Docker의 기본 구조를 이해하고, 컨테이너 로그가 어떻게 생성되고 수집되는지 살펴보겠습니다.

또한 Redis와 Hyperledger Fabric 환경을 예로 들어 실제 컨테이너 로그를 수집하고 모니터링하는 구조를 알아보겠습니다.

---

### 개념

#### 컨테이너 기반 로그 모니터링이란?

컨테이너 기반 로그 모니터링(Container Log Monitoring)은 Docker나 Kubernetes 환경에서 실행되는 컨테이너의 로그를 수집하고, 중앙 저장소에서 검색 및 분석할 수 있도록 만드는 시스템입니다.

일반적인 서버 환경에서는 애플리케이션 로그를 특정 디렉터리에 저장하는 방식이 많이 사용됩니다.

예를 들어 다음과 같습니다.

```text
/var/log/payment-api/application.log
```

개발자는 서버에 접속한 뒤 다음 명령어로 로그를 확인할 수 있습니다.

```bash
tail -f /var/log/payment-api/application.log
```

하지만 컨테이너 환경에서는 애플리케이션 인스턴스가 여러 개 존재하고 실행 위치도 계속 변경될 수 있습니다.

따라서 특정 컨테이너의 로그만 확인하는 방식으로는 서비스 전체의 상태를 분석하기 어렵습니다.

컨테이너 로그 모니터링 시스템은 이러한 문제를 해결하기 위해 다음과 같은 구조를 사용합니다.

```mermaid
flowchart TD
    A["Application Containers"] --> B["Container Logs"]

    B --> C["Log Collector"]

    C --> D["Log Processing"]

    D --> E["Central Log Storage"]

    E --> F["Search & Analysis"]

    F --> G["Dashboard & Alerting"]
```

각 단계의 역할은 다음과 같습니다.

| 구성 요소 | 역할 | 대표 기술 |
|---|---|---|
| Application | 비즈니스 로직 실행 | Spring Boot, Redis, Fabric |
| Container Runtime | 컨테이너 실행 및 로그 관리 | Docker, containerd |
| Log Collector | 컨테이너 로그 수집 | Filebeat, Elastic Agent |
| Log Processing | 로그 파싱 및 데이터 변환 | Logstash, Ingest Pipeline |
| Log Storage | 로그 저장 및 검색 | Elasticsearch |
| Visualization | 로그 검색 및 시각화 | Kibana |
| Alerting | 특정 조건에 따른 알림 | Kibana Alerting |

여기서 핵심은 **로그를 생성하는 애플리케이션과 로그를 수집하는 시스템의 책임을 분리하는 것**입니다.

애플리케이션은 로그를 표준 출력이나 파일에 기록합니다.

별도의 로그 수집기가 해당 로그를 읽어 중앙 저장소로 전달합니다.

이러한 구조를 활용하면 애플리케이션이 여러 서버에 분산되더라도 로그를 하나의 환경에서 분석할 수 있습니다.

---

### 왜 사용하는가?

#### 1. 컨테이너의 생성과 삭제에 영향을 받지 않기 위해

Docker와 Kubernetes에서는 컨테이너가 영구적으로 존재한다는 보장이 없습니다.

예를 들어 Kubernetes에서 특정 Pod에 장애가 발생하면 해당 Pod의 컨테이너가 재시작되거나 Pod 자체가 새로운 인스턴스로 교체될 수 있습니다.

이때 로그가 컨테이너 내부의 임시 파일시스템에만 저장되어 있다면 컨테이너가 삭제된 후 로그를 확인하기 어려워질 수 있습니다.

반면 컨테이너의 로그를 Elasticsearch와 같은 외부 저장소로 전달하면 컨테이너가 종료되더라도 이미 수집된 로그를 분석할 수 있습니다.

다만 로그 수집 전에 컨테이너가 종료되거나 로그 파일이 삭제되었다면 일부 로그가 유실될 가능성은 존재합니다.

따라서 로그 수집 지연과 로그 보관 정책을 함께 고려해야 합니다.

#### 2. 여러 Node에서 발생하는 로그를 통합하기 위해

Kubernetes 환경에서는 애플리케이션이 여러 Node에 분산될 수 있습니다.

예를 들어 다음과 같은 구성을 생각해 보겠습니다.

```text
Kubernetes Cluster
│
├── Node 1
│   ├── Payment Pod 1
│   └── Order Pod 1
│
├── Node 2
│   ├── Payment Pod 2
│   └── Redis Pod
│
└── Node 3
    ├── Payment Pod 3
    └── Notification Pod
```

동일한 Payment API가 세 개의 Pod에서 실행되고 있습니다.

이때 결제 오류가 발생하면 어떤 Pod에서 오류가 발생했는지 확인해야 합니다.

개별 Pod의 로그를 조회할 수도 있지만, 전체 오류 발생 추이를 분석하려면 여러 Pod의 로그를 통합하는 것이 유리합니다.

중앙 로그 저장소에서는 서비스 이름이나 Kubernetes Label을 기준으로 로그를 조회할 수 있습니다.

#### 3. 로그와 메트릭을 함께 분석하기 위해

애플리케이션 로그는 특정 시점에 발생한 이벤트를 설명하는 데 유용합니다.

반면 메트릭은 시스템의 상태를 수치로 나타냅니다.

예를 들어 다음과 같은 차이가 있습니다.

| 구분 | 로그 | 메트릭 |
|---|---|---|
| 데이터 형태 | 이벤트 및 메시지 | 수치 데이터 |
| 대표 정보 | Exception, ERROR, 요청 정보 | CPU, Memory, Disk |
| 주요 목적 | 장애 원인 분석 | 성능과 리소스 상태 확인 |
| 수집 방식 | 이벤트 발생에 따른 수집 | 일정한 주기로 수집 |
| 대표 기술 | Filebeat | Metricbeat |

예를 들어 API 응답 시간이 갑자기 증가했다고 가정하겠습니다.

로그에서는 다음과 같은 메시지가 확인될 수 있습니다.

```text
Redis command execution timeout
```

동일한 시간대의 메트릭에서는 Redis의 메모리 사용량이나 클라이언트 연결 수가 증가했는지 확인할 수 있습니다.

이처럼 로그와 메트릭을 함께 분석하면 장애 원인을 조사할 수 있는 정보가 많아집니다.

#### 4. 장애 발생 위치를 빠르게 식별하기 위해

분산 시스템에서는 동일한 오류가 여러 계층에서 발생할 수 있습니다.

예를 들어 HTTP 500 오류가 발생했다고 가정하겠습니다.

가능한 원인은 다음과 같습니다.

- API 서버의 비즈니스 로직 오류
- Redis 연결 실패
- 데이터베이스 응답 지연
- 외부 API Timeout
- Kubernetes Pod 재시작
- 서버 메모리 부족

이때 로그에 Pod 이름, Container ID, Node 이름, 서비스 이름 등이 포함되어 있다면 장애가 발생한 영역을 빠르게 식별할 수 있습니다.

이러한 정보를 수집하는 기능이 Kubernetes 및 Docker Metadata입니다.

---

### 주요 특징

#### 1. Kubernetes란?

Kubernetes는 컨테이너화된 애플리케이션의 배포, 확장, 관리 및 운영을 자동화하기 위한 컨테이너 오케스트레이션 플랫폼입니다.

Docker와 같은 컨테이너 기술을 이용하면 애플리케이션을 독립적인 실행 환경으로 패키징할 수 있습니다.

하지만 실제 운영 환경에서는 여러 컨테이너를 관리해야 합니다.

예를 들어 다음과 같은 작업이 필요할 수 있습니다.

- 애플리케이션 인스턴스 추가
- 트래픽 분산
- 새로운 버전 배포
- 장애 컨테이너 재시작
- 환경 변수와 인증 정보 관리
- 서버 리소스에 따른 컨테이너 배치

Kubernetes는 이러한 작업을 선언적인 설정과 컨트롤러를 통해 관리할 수 있도록 지원합니다.

##### Kubernetes의 주요 특징

| 기능 | 설명 |
|---|---|
| Horizontal Scaling | 애플리케이션 인스턴스의 수평 확장 |
| Service Discovery | 서비스 이름 기반 접근 |
| Load Balancing | 여러 Pod로 트래픽 분산 |
| Rollout | 새로운 애플리케이션 버전 배포 |
| Rollback | 이전 배포 버전으로 복구 |
| Self-healing | 비정상 컨테이너 재시작 및 Pod 대체 |
| Secret | 인증 정보와 민감한 설정 관리 |
| ConfigMap | 애플리케이션 설정 관리 |

이러한 기능은 애플리케이션 운영을 자동화하는 데 유용합니다.

하지만 Kubernetes가 이러한 기능을 제공한다고 해서 모든 애플리케이션 장애를 자동으로 해결하는 것은 아닙니다.

예를 들어 잘못된 비즈니스 로직으로 인해 HTTP 500 오류가 발생한다면 Pod를 재시작하더라도 동일한 문제가 반복될 수 있습니다.

따라서 Kubernetes의 상태 관리 기능과 별도로 로그 및 메트릭을 수집하는 모니터링 시스템이 필요합니다.

---

#### 2. Kubernetes의 기본 구조

Kubernetes는 크게 Control Plane과 Worker Node로 구분됩니다.

Control Plane은 클러스터의 전체 상태를 관리합니다.

Worker Node는 실제 애플리케이션 컨테이너가 실행되는 환경입니다.

```mermaid
flowchart TD
    A["Developer / Operator"] --> B["kubectl"]

    B --> C["Kubernetes API Server"]

    subgraph CP["Control Plane"]
        C --> D["etcd"]
        C --> E["Scheduler"]
        C --> F["Controller Manager"]
    end

    subgraph N1["Worker Node 1"]
        G["kubelet"]
        H["Pod A"]
        I["Pod B"]

        G --> H
        G --> I
    end

    subgraph N2["Worker Node 2"]
        J["kubelet"]
        K["Pod C"]
        L["Pod D"]

        J --> K
        J --> L
    end

    C --> G
    C --> J
```

##### Control Plane

Control Plane은 Kubernetes 클러스터의 관리 기능을 담당합니다.

대표적인 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| kube-apiserver | Kubernetes API 제공 |
| etcd | 클러스터 상태 정보 저장 |
| kube-scheduler | Pod가 실행될 Node 선택 |
| kube-controller-manager | 원하는 상태와 실제 상태의 차이 조정 |
| cloud-controller-manager | 클라우드 리소스와 Kubernetes 연동 |

이러한 구성 요소는 Pod의 배치와 상태 관리에 관여합니다.

다만 실제 클러스터에서는 고가용성을 확보하기 위해 Control Plane 구성 요소를 여러 인스턴스로 운영할 수 있습니다.

##### Worker Node

Worker Node는 실제 애플리케이션이 실행되는 서버입니다.

주요 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| kubelet | Node에서 Pod와 컨테이너의 실행 상태 관리 |
| Container Runtime | 컨테이너 실행 |
| kube-proxy | Service 네트워크 기능 구현 |
| Pod | 애플리케이션 컨테이너 실행 단위 |

여기서 kube-proxy는 Kubernetes Service를 구현하는 대표적인 네트워크 구성 요소이지만, 사용하는 CNI나 네트워크 구현 방식에 따라 다른 구조가 사용될 수도 있습니다.

##### Node, Pod, Container의 관계

Kubernetes의 기본적인 실행 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Kubernetes Cluster"]

    A --> B["Node 1"]
    A --> C["Node 2"]

    B --> D["Pod 1"]
    B --> E["Pod 2"]

    C --> F["Pod 3"]

    D --> G["Application Container"]
    D --> H["Sidecar Container"]

    E --> I["Redis Container"]
    F --> J["Application Container"]
```

Node는 Pod가 실행되는 물리 서버 또는 가상 서버입니다.

Pod는 Kubernetes에서 컨테이너를 배포하고 관리하는 기본 단위입니다.

하나의 Pod에는 하나 이상의 컨테이너가 포함될 수 있습니다.

같은 Pod에 속한 컨테이너들은 네트워크 네임스페이스 등을 공유하며 함께 실행됩니다.

예를 들어 애플리케이션 컨테이너와 보조 기능을 수행하는 Sidecar 컨테이너를 하나의 Pod에 배치할 수 있습니다.

이러한 구조를 이해해야 Kubernetes 로그의 수집 위치도 정확하게 파악할 수 있습니다.

---

### Kubernetes의 로그 구조

#### 1. 컨테이너 로그는 어디에 저장될까?

Kubernetes에서는 일반적으로 애플리케이션이 표준 출력(stdout)과 표준 오류(stderr)에 로그를 기록하도록 구성합니다.

Container Runtime은 이러한 출력을 로그 파일로 관리합니다.

대표적인 로그 경로는 다음과 같습니다.

```text
/var/log/pods/
```

또한 다음 경로를 통해 컨테이너별 로그에 접근할 수 있습니다.

```text
/var/log/containers/
```

일반적으로 `/var/log/containers`에 존재하는 로그 파일은 `/var/log/pods` 아래의 파일을 참조하는 심볼릭 링크입니다.

개념적으로 다음과 같은 관계를 가집니다.

```text
/var/log/
│
├── containers/
│   ├── payment-api-xxxx.log
│   ├── order-api-yyyy.log
│   └── redis-zzzz.log
│
└── pods/
    ├── payment-pod/
    │   └── application/
    │       └── 0.log
    │
    ├── order-pod/
    │   └── application/
    │       └── 0.log
    │
    └── redis-pod/
        └── redis/
            └── 0.log
```

실제 파일과 디렉터리 이름에는 Namespace, Pod UID, Container ID 등의 정보가 포함될 수 있습니다.

또한 Container Runtime에 따라 로그 형식과 내부 저장 구조가 달라질 수 있습니다.

중요한 점은 **Kubernetes에서 컨테이너 로그를 수집할 때 반드시 컨테이너 내부에 직접 접근할 필요는 없다는 사실**입니다.

Node에 저장된 컨테이너 로그 파일을 수집하는 방식으로 중앙 로그 시스템을 구성할 수 있습니다.

---

#### 2. DaemonSet이란?

DaemonSet은 특정 조건에 해당하는 각 Node에서 Pod가 실행되도록 관리하는 Kubernetes 리소스입니다.

대표적으로 다음과 같은 시스템 구성 요소를 배포할 때 사용합니다.

- 로그 수집기
- 모니터링 에이전트
- 네트워크 관련 에이전트
- 스토리지 관련 에이전트

일반적인 Deployment는 원하는 Pod 개수를 기준으로 애플리케이션을 배포합니다.

반면 DaemonSet은 대상 Node마다 Pod가 실행되도록 관리합니다.

##### Deployment와 DaemonSet 비교

| 구분 | Deployment | DaemonSet |
|---|---|---|
| 주요 목적 | 애플리케이션 배포 | Node별 시스템 작업 실행 |
| Pod 수 기준 | 원하는 Replica 수 | 대상 Node 수 |
| 대표 활용 | Spring Boot API | Filebeat, 모니터링 에이전트 |
| Node 추가 | 반드시 Pod가 추가되지는 않음 | 대상 Node에 Pod 배치 |
| 관리 대상 | 애플리케이션 인스턴스 | Node 단위 시스템 구성 요소 |

예를 들어 3개의 Worker Node가 존재한다면 DaemonSet을 이용하여 각 Node에 Filebeat Pod를 실행할 수 있습니다.

```mermaid
flowchart TD
    A["Kubernetes Cluster"]

    A --> B["Node 1"]
    A --> C["Node 2"]
    A --> D["Node 3"]

    B --> E["Application Pod"]
    B --> F["Filebeat Pod"]

    C --> G["Application Pod"]
    C --> H["Filebeat Pod"]

    D --> I["Redis Pod"]
    D --> J["Filebeat Pod"]

    F --> K["Elasticsearch"]
    H --> K
    J --> K

    K --> L["Kibana"]
```

이러한 구조에서는 각 Filebeat Pod가 자신이 실행되는 Node의 로그를 수집할 수 있습니다.

Node가 새롭게 추가되면 DaemonSet 컨트롤러가 해당 Node에도 Filebeat Pod를 배치하도록 관리합니다.

따라서 모든 애플리케이션 Pod에 별도의 로그 수집기를 설치할 필요가 없습니다.

---

#### 3. Kubernetes 로그 수집의 전체 흐름

Kubernetes에서 Elastic Stack을 활용하는 일반적인 로그 수집 구조는 다음과 같습니다.

```mermaid
flowchart TD
    subgraph K8S["Kubernetes Cluster"]
        subgraph N1["Node 1"]
            A["Application Pod"]
            B["Redis Pod"]
            C["Filebeat DaemonSet Pod"]

            A --> D["Container Logs"]
            B --> D
            D --> C
        end

        subgraph N2["Node 2"]
            E["Application Pod"]
            F["Filebeat DaemonSet Pod"]

            E --> G["Container Logs"]
            G --> F
        end
    end

    C --> H["Elasticsearch"]
    F --> H

    H --> I["Kibana"]
    I --> J["Discover / Dashboard"]
```

전체적인 처리 과정은 다음과 같습니다.

1. 애플리케이션에서 로그가 발생합니다.
2. Container Runtime이 표준 출력 및 오류 출력을 로그 파일로 관리합니다.
3. 각 Node에서 실행 중인 Filebeat가 로그 파일을 읽습니다.
4. Filebeat가 로그 이벤트에 Kubernetes Metadata를 추가할 수 있습니다.
5. 로그 이벤트를 Elasticsearch로 전송합니다.
6. Elasticsearch가 데이터를 저장하고 색인합니다.
7. Kibana에서 로그를 검색하고 분석합니다.

여기서 Logstash는 필수 구성 요소가 아닙니다.

로그가 이미 JSON 형태로 구조화되어 있거나 Elasticsearch Ingest Pipeline으로 충분히 처리할 수 있다면 Filebeat에서 Elasticsearch로 직접 전달할 수 있습니다.

반대로 복잡한 데이터 변환이나 중앙 집중형 처리 정책이 필요하다면 Logstash를 중간에 배치할 수 있습니다.

또한 대량의 로그가 발생하는 환경에서는 Kafka를 수집 파이프라인의 중간 버퍼로 활용하는 구조도 고려할 수 있습니다.

다만 Kafka가 반드시 필요한 것은 아니며, 단순히 로그 수집 시스템을 구성하기 위해 무조건 도입하는 것은 적절하지 않습니다.

---

### Redis 로그와 메트릭 수집

#### 1. Redis를 모니터링해야 하는 이유

Redis는 인메모리 데이터 저장소로, 캐시, 세션 관리, 분산 락, 메시징 등의 목적으로 사용됩니다.

Redis를 사용하는 시스템에서는 Redis 자체의 상태가 애플리케이션 성능에 영향을 줄 수 있습니다.

예를 들어 다음과 같은 문제가 발생할 수 있습니다.

- Redis 메모리 사용량 증가
- Cache Hit Ratio 감소
- 클라이언트 연결 수 증가
- 느린 Redis 명령 실행
- 연결 Timeout
- Redis 프로세스 재시작
- 네트워크 지연

따라서 Redis를 안정적으로 운영하려면 단순히 프로세스가 실행 중인지 확인하는 것뿐 아니라 로그와 메트릭을 함께 분석해야 합니다.

#### 2. Redis Log와 Slow Log

Redis에서 발생하는 로그는 크게 일반 로그와 Slow Log로 구분하여 생각할 수 있습니다.

| 구분 | Redis Log | Redis Slow Log |
|---|---|---|
| 주요 목적 | Redis 실행 및 오류 상태 확인 | 느린 명령 실행 분석 |
| 대표 정보 | 시작, 종료, 경고, 오류 | 명령 실행 시간 및 명령 정보 |
| 수집 방식 | 로그 파일 또는 컨테이너 출력 | Redis SLOWLOG 명령 |
| 활용 | 장애 원인 분석 | 성능 병목 분석 |

Redis Slow Log는 일정 시간 이상 실행된 명령에 대한 정보를 기록합니다.

여기서 중요한 것은 Slow Log가 Redis 명령의 서버 내부 실행 시간을 중심으로 기록한다는 점입니다.

클라이언트와 Redis 사이의 네트워크 왕복 시간까지 포함한 전체 API 응답 시간을 의미하지는 않습니다.

따라서 Slow Log가 증가한다면 Redis 명령 실행 비용을 조사할 수 있지만, 애플리케이션 전체 응답 지연과 동일하게 해석해서는 안 됩니다.

---

#### 3. Kubernetes Label 기반 Redis 수집

Kubernetes에서는 Label을 이용하여 리소스를 분류할 수 있습니다.

예를 들어 Redis Pod에 다음과 같은 Label이 있다고 가정하겠습니다.

```yaml
metadata:
  labels:
    app: redis
```

이 Label을 이용하면 Redis와 관련된 Pod를 식별할 수 있습니다.

Filebeat의 Kubernetes Autodiscover는 Pod 및 Container 정보를 확인하고 조건에 맞는 수집 설정을 생성할 수 있습니다.

기존 Redis 수집 설정의 핵심 구조는 다음과 같습니다.

```yaml
- condition.contains:
    kubernetes.labels.app: redis

  config:
    - module: redis

      log:
        input:
          type: docker

          containers.ids:
            - ${data.kubernetes.container.id}

      slowlog:
        enabled: true

        var.hosts:
          - "${data.host}:${data.port}"
```

이 설정의 핵심 요소를 살펴보겠습니다.

##### condition.contains

```yaml
condition.contains:
  kubernetes.labels.app: redis
```

Kubernetes Label의 `app` 값에 `redis`가 포함된 컨테이너를 선택합니다.

예를 들어 `redis`, `redis-master`, `redis-replica` 등의 값이 조건에 일치할 수 있습니다.

정확하게 `redis`와 일치하는 리소스만 선택하려면 `equals` 조건을 사용할 수 있습니다.

##### Container ID

```yaml
containers.ids:
  - ${data.kubernetes.container.id}
```

`data.kubernetes.container.id`는 Autodiscover가 감지한 컨테이너의 식별자를 참조합니다.

컨테이너는 재시작하거나 재생성될 때 새로운 ID를 가질 수 있습니다.

따라서 고정된 Container ID를 직접 설정하는 방식보다 동적으로 컨테이너를 식별하는 방식이 유용합니다.

##### Slow Log

```yaml
slowlog:
  enabled: true

  var.hosts:
    - "${data.host}:${data.port}"
```

이 설정은 Redis의 Slow Log를 수집하도록 구성한 부분입니다.

다만 실제 Redis 환경에서는 접속 대상 주소와 포트, 인증 방식 등을 확인해야 합니다.

특히 Kubernetes Pod의 포트 정보가 Redis 접속 포트와 일치한다는 보장이 없으므로 운영 환경에서는 명확한 접속 정보를 사용하는 것이 좋습니다.

또한 Redis 인증이 활성화되어 있다면 적절한 인증 정보도 필요합니다.

##### 현재 버전에서 주의할 점

위 코드는 과거 Filebeat의 `docker` Input을 사용한 방식입니다.

현재 Filebeat에서는 기존 `docker` 및 `log` Input을 대신하여 `filestream`과 `container` Parser를 사용하는 것이 권장됩니다.

따라서 새로운 환경에서 위 설정을 그대로 복사하기보다는 현재 지원되는 Input으로 변경해야 합니다.

또한 Redis 일반 로그와 Slow Log는 수집 방식이 다릅니다.

Redis 일반 로그는 파일이나 컨테이너 출력에서 수집할 수 있지만, Slow Log는 Redis 서버에 연결하여 `SLOWLOG` 명령을 통해 가져올 수 있습니다.

---

#### 4. Metricbeat를 활용한 Redis 메트릭 수집

Redis의 일반 로그와 Slow Log 외에도 Redis 자체의 운영 지표를 수집할 수 있습니다.

Metricbeat는 Redis Module을 통해 Redis 서버의 메트릭을 주기적으로 수집합니다.

대표적으로 다음과 같은 정보를 확인할 수 있습니다.

| 메트릭 | 설명 |
|---|---|
| Connected Clients | 연결된 클라이언트 수 |
| Used Memory | Redis 메모리 사용량 |
| Keyspace Hits | 키 조회 성공 횟수 |
| Keyspace Misses | 키 조회 실패 횟수 |
| Evicted Keys | 메모리 정책 등에 의해 제거된 키 수 |
| Expired Keys | 만료된 키 수 |
| Commands Processed | 처리한 명령 수 |
| Keyspace | 데이터베이스별 키 관련 정보 |

Metricbeat 설정 예시는 다음과 같습니다.

```yaml
metricbeat.modules:
  - module: redis
    enabled: true

    metricsets:
      - info
      - keyspace

    period: 10s

    hosts:
      - "redis:6379"

output.elasticsearch:
  hosts:
    - "http://elasticsearch:9200"

setup.kibana:
  host: "kibana:5601"
```

이 설정은 Redis 서버의 메트릭을 10초마다 수집하는 구조입니다.

각 항목의 의미는 다음과 같습니다.

| 설정 | 설명 |
|---|---|
| module | 사용할 Metricbeat Module |
| metricsets | 수집할 메트릭 종류 |
| period | 데이터 수집 주기 |
| hosts | Redis 서버 주소 |
| output.elasticsearch | 데이터 저장 대상 |
| setup.kibana | 초기 대시보드 설정 대상 |

여기서 `info`는 Redis의 다양한 운영 상태를 수집하는 Metricset입니다.

`keyspace`는 Redis 데이터베이스의 키 관련 상태를 수집합니다.

이러한 메트릭을 Kibana에서 시계열로 분석하면 Redis의 상태 변화를 확인할 수 있습니다.

다만 Redis 버전에 따라 제공되는 일부 메트릭 필드가 달라질 수 있습니다.

---

### Kubernetes 로그 수집 시스템 구축

이번에는 Kubernetes에서 Filebeat를 DaemonSet으로 실행하는 구조를 구성해 보겠습니다.

Elasticsearch가 이미 실행되고 있으며, Kubernetes 클러스터에서 해당 Elasticsearch 서비스로 접근할 수 있다고 가정합니다.

예제는 Kubernetes의 로그 수집 구조를 이해하기 위한 기본 구성입니다.

실제 운영 환경에서는 인증, TLS, 리소스 제한, 데이터 보관, 권한 정책 등을 추가로 구성해야 합니다.

#### 1. Filebeat 설정

Filebeat는 `filestream` Input으로 컨테이너 로그 파일을 읽을 수 있습니다.

```yaml
filebeat.inputs:
  - type: filestream

    id: kubernetes-container-logs

    enabled: true

    prospector.scanner.symlinks: true

    parsers:
      - container: ~

    paths:
      - /var/log/containers/*.log

    processors:
      - add_kubernetes_metadata:
          host: ${NODE_NAME}

          default_indexers.enabled: false
          default_matchers.enabled: false

          indexers:
            - pod_uid:

          matchers:
            - logs_path:
                logs_path: "/var/log/pods/"
                resource_type: "pod"

output.elasticsearch:
  hosts:
    - "http://elasticsearch.logging.svc.cluster.local:9200"
```

이 설정은 Node의 컨테이너 로그를 읽어 Elasticsearch로 전송합니다.

##### filestream

```yaml
type: filestream
```

파일 기반 로그를 수집하는 Input입니다.

파일의 상태와 읽기 위치를 관리하면서 새로운 로그를 수집합니다.

##### Symlink

```yaml
prospector.scanner.symlinks: true
```

Kubernetes의 `/var/log/containers` 경로에는 심볼릭 링크가 존재할 수 있습니다.

따라서 해당 링크를 따라가 실제 로그 파일을 읽도록 설정합니다.

##### Container Parser

```yaml
parsers:
  - container: ~
```

컨테이너 로그 형식을 해석하기 위한 Parser입니다.

Docker 및 CRI 형식의 컨테이너 로그를 처리하는 데 사용합니다.

##### Kubernetes Metadata

```yaml
processors:
  - add_kubernetes_metadata:
      host: ${NODE_NAME}
```

이 Processor는 수집된 이벤트에 Kubernetes 관련 정보를 추가하는 역할을 합니다.

예를 들어 다음과 같은 정보를 활용할 수 있습니다.

```json
{
  "kubernetes": {
    "namespace": "production",
    "pod": {
      "name": "payment-api-7d8c9f"
    },
    "container": {
      "name": "payment-api"
    },
    "node": {
      "name": "worker-node-01"
    }
  }
}
```

위 JSON은 주요 필드를 표현한 예시입니다.

실제 필드 구조와 포함되는 정보는 Filebeat 설정 및 Kubernetes 환경에 따라 달라질 수 있습니다.

---

#### 2. DaemonSet으로 Filebeat 배포

Kubernetes에서는 ConfigMap으로 Filebeat 설정을 관리하고 DaemonSet으로 각 Node에 Filebeat를 배포할 수 있습니다.

다음은 이러한 구조를 이해하기 위한 예시입니다.

`filebeat-kubernetes.yaml`

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: filebeat
  namespace: kube-system

---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: filebeat
rules:
  - apiGroups: [""]
    resources:
      - namespaces
      - pods
      - nodes
    verbs:
      - get
      - list
      - watch

---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: filebeat
subjects:
  - kind: ServiceAccount
    name: filebeat
    namespace: kube-system
roleRef:
  kind: ClusterRole
  name: filebeat
  apiGroup: rbac.authorization.k8s.io

---
apiVersion: v1
kind: ConfigMap
metadata:
  name: filebeat-config
  namespace: kube-system
data:
  filebeat.yml: |
    filebeat.inputs:
      - type: filestream
        id: kubernetes-container-logs

        prospector.scanner.symlinks: true

        parsers:
          - container: ~

        paths:
          - /var/log/containers/*.log

        processors:
          - add_kubernetes_metadata:
              host: ${NODE_NAME}
              default_indexers.enabled: false
              default_matchers.enabled: false

              indexers:
                - pod_uid:

              matchers:
                - logs_path:
                    logs_path: "/var/log/pods/"
                    resource_type: "pod"

    output.elasticsearch:
      hosts:
        - "http://elasticsearch.logging.svc.cluster.local:9200"

---
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: filebeat
  namespace: kube-system

spec:
  selector:
    matchLabels:
      app: filebeat

  template:
    metadata:
      labels:
        app: filebeat

    spec:
      serviceAccountName: filebeat

      containers:
        - name: filebeat

          image: docker.elastic.co/beats/filebeat:9.5.7

          args:
            - "-e"
            - "--strict.perms=false"

          env:
            - name: NODE_NAME
              valueFrom:
                fieldRef:
                  fieldPath: spec.nodeName

          securityContext:
            runAsUser: 0

          volumeMounts:
            - name: config
              mountPath: /usr/share/filebeat/filebeat.yml
              subPath: filebeat.yml
              readOnly: true

            - name: varlog
              mountPath: /var/log
              readOnly: true

            - name: filebeat-data
              mountPath: /usr/share/filebeat/data

      volumes:
        - name: config
          configMap:
            name: filebeat-config

        - name: varlog
          hostPath:
            path: /var/log

        - name: filebeat-data
          hostPath:
            path: /var/lib/filebeat-data
            type: DirectoryOrCreate
```

이 구성에서 중요한 부분은 Volume Mount입니다.

Filebeat가 Node의 로그 파일을 읽으려면 해당 경로에 접근할 수 있어야 합니다.

따라서 다음과 같이 Node의 로그 디렉터리를 Filebeat 컨테이너에 연결합니다.

```yaml
volumeMounts:
  - name: varlog
    mountPath: /var/log
    readOnly: true
```

또한 Filebeat의 읽기 상태를 보존하기 위해 데이터 디렉터리를 별도로 연결합니다.

```yaml
- name: filebeat-data
  hostPath:
    path: /var/lib/filebeat-data
    type: DirectoryOrCreate
```

이렇게 하면 Filebeat Pod가 재시작되더라도 동일한 Node의 상태 데이터를 재사용할 수 있습니다.

다만 읽기 상태가 보존된다고 해서 모든 로그의 정확히 한 번 전달이 보장되는 것은 아닙니다.

로그 파일의 삭제와 회전, 수집 지연, 출력 장애 등이 발생하면 중복이나 누락이 발생할 수 있습니다.

또한 위 구성의 Elasticsearch 주소는 예시입니다. 실제 Kubernetes 클러스터의 Service 이름과 Namespace에 맞게 변경해야 합니다.

현재 공식 예제에서도 Filebeat를 DaemonSet으로 배포하여 각 Node의 컨테이너 로그를 수집하는 방식을 제공합니다.

---

#### 3. Filebeat DaemonSet 실행

설정 파일을 준비했다면 다음 명령어로 Kubernetes에 적용할 수 있습니다.

```bash
kubectl apply -f filebeat-kubernetes.yaml
```

이 명령은 설정 파일에 정의된 Kubernetes 리소스를 생성하거나 변경합니다.

정상적으로 적용되었다면 Filebeat DaemonSet과 관련 리소스가 생성됩니다.

실행 상태를 확인합니다.

```bash
kubectl get daemonset filebeat -n kube-system
```

이 명령은 Filebeat DaemonSet의 현재 상태를 조회합니다.

대표적으로 다음과 같은 항목을 확인할 수 있습니다.

| 항목 | 의미 |
|---|---|
| DESIRED | 실행되어야 하는 Pod 수 |
| CURRENT | 현재 관리되는 Pod 수 |
| READY | 준비 상태의 Pod 수 |
| AVAILABLE | 사용 가능한 Pod 수 |

Filebeat Pod의 상태도 확인할 수 있습니다.

```bash
kubectl get pods -n kube-system -l app=filebeat
```

실행 로그는 다음과 같이 확인할 수 있습니다.

```bash
kubectl logs -n kube-system \
  daemonset/filebeat
```

로그가 정상적으로 수집되는지 확인하려면 Filebeat 로그에서 Elasticsearch 연결 오류나 파일 수집 오류가 발생하는지 살펴볼 수 있습니다.

다만 Filebeat가 정상적으로 실행 중이라고 해서 실제 로그가 Elasticsearch에 색인되었다는 의미는 아닙니다.

Elasticsearch에서도 수집된 데이터를 확인해야 합니다.

---

### Docker 컨테이너 로그 수집

#### 1. Docker 로그의 저장 구조

Docker에서 실행되는 컨테이너는 표준 출력과 표준 오류에 로그를 기록할 수 있습니다.

Docker는 설정된 Logging Driver에 따라 해당 로그를 관리합니다.

대표적으로 `json-file`, `local`, `journald` 등의 Logging Driver를 사용할 수 있습니다.

일반적인 Docker Engine의 `json-file` Logging Driver 환경에서는 다음과 같은 경로에 컨테이너 로그가 저장될 수 있습니다.

```text
/var/lib/docker/containers/
```

각 컨테이너는 고유한 Container ID를 가지며, 관련 로그 파일은 컨테이너별 디렉터리에서 관리됩니다.

```text
/var/lib/docker/containers/
│
├── container-id-1/
│   └── container-id-1-json.log
│
├── container-id-2/
│   └── container-id-2-json.log
│
└── container-id-3/
    └── container-id-3-json.log
```

여기서 중요한 점은 Docker의 Logging Driver에 따라 실제 저장 경로와 형식이 달라질 수 있다는 사실입니다.

특히 Docker Desktop이나 다른 Container Runtime을 사용하는 환경에서는 위 경로를 그대로 사용할 수 없을 수 있습니다.

이번 Docker Compose 예제는 Linux 호스트에서 Docker Engine의 `json-file` Logging Driver를 사용하는 환경을 기준으로 구성합니다.

---

#### 2. Docker JSON 로그 구조

Docker의 `json-file` Logging Driver는 컨테이너에서 발생한 로그를 JSON 구조로 저장할 수 있습니다.

예를 들어 애플리케이션에서 다음과 같은 로그를 출력했다고 가정하겠습니다.

```text
Application started successfully
```

Docker 로그 파일에는 다음과 같은 형태로 저장될 수 있습니다.

```json
{
  "log": "Application started successfully\n",
  "stream": "stdout",
  "time": "2026-12-03T08:00:00.000000000Z"
}
```

각 필드의 의미는 다음과 같습니다.

| 필드 | 설명 |
|---|---|
| log | 실제 애플리케이션 로그 |
| stream | stdout 또는 stderr |
| time | Docker에서 기록한 로그 시간 |

여기서 애플리케이션 자체가 JSON 로그를 출력한다면 두 개의 JSON 구조가 중첩될 수 있습니다.

예를 들어 애플리케이션 로그가 다음과 같다고 가정하겠습니다.

```json
{
  "level": "INFO",
  "component": "peer",
  "message": "Transaction committed"
}
```

Docker 로그에는 해당 JSON 문자열이 `log` 필드에 포함됩니다.

```json
{
  "log": "{\"level\":\"INFO\",\"component\":\"peer\",\"message\":\"Transaction committed\"}\n",
  "stream": "stdout",
  "time": "2026-12-03T08:00:00.000000000Z"
}
```

이러한 구조에서는 먼저 Docker 로그 형식을 해석한 후 내부 애플리케이션 JSON을 파싱해야 합니다.

Filebeat의 `container` Parser와 Logstash의 JSON Filter를 조합하면 이러한 작업을 수행할 수 있습니다.

---

#### 3. Docker Autodiscover란?

Docker Autodiscover는 Docker에서 실행 중인 컨테이너의 상태를 감지하고, 조건에 맞는 로그 수집 설정을 동적으로 생성하는 기능입니다.

일반적인 Filebeat 설정에서는 수집할 로그 파일의 경로를 직접 지정합니다.

```yaml
filebeat.inputs:
  - type: filestream
    id: application-log

    paths:
      - /var/log/application.log
```

하지만 Docker에서는 컨테이너가 생성될 때마다 Container ID가 달라질 수 있습니다.

따라서 모든 컨테이너의 로그 경로를 수동으로 관리하는 것은 비효율적입니다.

Autodiscover를 활용하면 특정 Container ID를 직접 지정하지 않고도 조건에 맞는 컨테이너를 동적으로 식별할 수 있습니다.

```mermaid
flowchart TD
    A["Docker Container Start"] --> B["Docker Autodiscover"]

    B --> C{"Label 조건 확인"}

    C -->|Match| D["Filestream Input 생성"]
    C -->|Not Match| E["수집 대상 제외"]

    D --> F["Container Log File"]
    F --> G["Filebeat"]
    G --> H["Logstash"]
    H --> I["Elasticsearch"]
```

예를 들어 특정 컨테이너에 다음과 같은 Label을 설정할 수 있습니다.

```yaml
labels:
  filebeat_enable: "true"
```

이후 Filebeat에서 해당 Label을 가진 컨테이너의 로그만 수집하도록 구성할 수 있습니다.

##### Docker Autodiscover의 장점

| 장점 | 설명 |
|---|---|
| 자동 감지 | 새로운 컨테이너 실행 감지 |
| 동적 설정 | Container ID에 맞는 수집 설정 생성 |
| 선택적 수집 | Label과 Image 조건 등을 활용 |
| 관리 효율 | 컨테이너별 수집 설정의 수동 관리 감소 |
| 메타데이터 | 컨테이너 관련 정보 추가 가능 |

이러한 방식은 컨테이너의 생성과 삭제가 반복되는 환경에서 유용합니다.

---

### Docker 기반 로그 모니터링 시스템 구축

이번에는 Docker Compose를 활용하여 실제 로그 수집 파이프라인을 구성하겠습니다.

예제는 다음 구성 요소를 사용합니다.

| 구성 요소 | 역할 |
|---|---|
| Docker Container | 애플리케이션 로그 생성 |
| Filebeat | Docker 로그 자동 수집 |
| Metricbeat | Redis 메트릭 수집 |
| Logstash | JSON 로그 파싱 |
| Elasticsearch | 로그와 메트릭 저장 |
| Kibana | 검색 및 대시보드 |

로그 수집 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Docker Containers"] --> B["Docker JSON Logs"]

    B --> C["Filebeat Autodiscover"]

    C --> D["Logstash :5044"]

    D --> E["JSON Filter"]

    E --> F["Elasticsearch :9200"]

    F --> G["Kibana :5601"]

    H["Redis"] --> I["Metricbeat"]
    I --> F
```

이 예제에서는 Hyperledger Fabric의 JSON 로그를 수집하는 상황을 가정하여 JSON 로그를 출력하는 별도의 테스트 컨테이너를 사용합니다.

실제 Fabric Peer나 Orderer를 구동하는 것은 아니며, 로그 수집과 파싱 구조를 검증하기 위한 독립적인 예제입니다.

실제 Fabric 환경에 적용할 때는 해당 컨테이너에 동일한 수집 조건을 적용하면 됩니다.

---

#### 1. 디렉터리 구성

다음과 같은 디렉터리를 생성합니다.

```text
docker-log-monitoring/
│
├── docker-compose.yml
│
├── filebeat/
│   └── filebeat.yml
│
├── metricbeat/
│   └── metricbeat.yml
│
└── logstash/
    └── pipeline/
        └── docker-logs.conf
```

각 파일의 역할은 다음과 같습니다.

| 파일 | 역할 |
|---|---|
| docker-compose.yml | 전체 서비스 실행 |
| filebeat.yml | Docker 로그 자동 수집 |
| metricbeat.yml | Redis 메트릭 수집 |
| docker-logs.conf | Logstash 데이터 처리 |

디렉터리를 생성합니다.

```bash
mkdir -p docker-log-monitoring/filebeat

mkdir -p docker-log-monitoring/metricbeat

mkdir -p docker-log-monitoring/logstash/pipeline

cd docker-log-monitoring
```

명령이 정상적으로 실행되면 필요한 디렉터리가 생성됩니다.

---

#### 2. Docker Compose 작성

`docker-compose.yml` 파일을 작성합니다.

```yaml
services:

  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:9.5.7

    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
      - ES_JAVA_OPTS=-Xms1g -Xmx1g

    ports:
      - "127.0.0.1:9200:9200"

    volumes:
      - es-data:/usr/share/elasticsearch/data

    networks:
      - monitoring


  kibana:
    image: docker.elastic.co/kibana/kibana:9.5.7

    environment:
      ELASTICSEARCH_HOSTS: "http://elasticsearch:9200"

    ports:
      - "127.0.0.1:5601:5601"

    depends_on:
      - elasticsearch

    networks:
      - monitoring


  logstash:
    image: docker.elastic.co/logstash/logstash:9.5.7

    environment:
      LS_JAVA_OPTS: "-Xms512m -Xmx512m"

    volumes:
      - ./logstash/pipeline:/usr/share/logstash/pipeline:ro

    depends_on:
      - elasticsearch

    networks:
      - monitoring


  filebeat:
    image: docker.elastic.co/beats/filebeat:9.5.7

    user: root

    command:
      - filebeat
      - -e
      - --strict.perms=false

    environment:
      LOGSTASH_HOST: "logstash:5044"

    volumes:
      - ./filebeat/filebeat.yml:/usr/share/filebeat/filebeat.yml:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
      - filebeat-data:/usr/share/filebeat/data

    depends_on:
      - logstash

    networks:
      - monitoring


  metricbeat:
    image: docker.elastic.co/beats/metricbeat:9.5.7

    user: root

    command:
      - metricbeat
      - -e
      - --strict.perms=false

    volumes:
      - ./metricbeat/metricbeat.yml:/usr/share/metricbeat/metricbeat.yml:ro

    depends_on:
      - elasticsearch
      - redis

    networks:
      - monitoring


  redis:
    image: redis:7.4-alpine

    command:
      - redis-server
      - --appendonly
      - "no"

    networks:
      - monitoring


  fabric-log-demo:
    image: alpine:3.21

    labels:
      filebeat_enable: "true"

    logging:
      driver: json-file

      options:
        max-size: "10m"
        max-file: "3"

    command:
      - /bin/sh
      - -c
      - |
        i=0
        while true; do
          echo "{\"level\":\"INFO\",\"component\":\"peer\",\"message\":\"demo-block-$$i\"}"
          i=$$((i+1))
          sleep 5
        done

    networks:
      - monitoring


networks:
  monitoring:
    driver: bridge


volumes:
  es-data:
  filebeat-data:
```

이 구성은 Linux 기반 Docker Engine에서 실행하는 로컬 개발 환경을 가정합니다.

특히 다음 설정은 운영 환경에 그대로 적용하면 안 됩니다.

```yaml
xpack.security.enabled=false
```

Elasticsearch의 인증 및 보안 기능을 비활성화하기 때문입니다.

실제 운영 환경에서는 Elasticsearch와 Kibana의 인증, TLS, 접근 제어 정책 등을 구성해야 합니다.

또한 Docker Socket을 수집기 컨테이너에 연결하면 Docker Daemon에 접근할 수 있는 권한이 제공될 수 있습니다.

읽기 전용으로 마운트하더라도 Docker Socket의 API 접근 권한 자체가 읽기 전용으로 제한되는 것은 아닙니다.

따라서 실제 운영 환경에서는 Docker Socket 접근 권한을 최소화하고, 필요한 경우 제한된 API Proxy 등의 방식을 검토해야 합니다.

##### 주요 설정 설명

| 설정 | 설명 |
|---|---|
| discovery.type=single-node | 단일 Elasticsearch 노드 실행 |
| ELASTICSEARCH_HOSTS | Kibana가 연결할 Elasticsearch |
| LOGSTASH_HOST | Filebeat가 연결할 Logstash |
| /var/run/docker.sock | Docker API 접근 |
| /var/lib/docker/containers | Docker 컨테이너 로그 |
| filebeat-data | Filebeat 읽기 상태 보존 |
| labels | 로그 수집 대상 구분 |
| networks | 컨테이너 간 네트워크 연결 |

Docker Compose의 네트워크 안에서는 서비스 이름을 이용하여 다른 컨테이너에 접근할 수 있습니다.

따라서 Filebeat에서는 다음 주소를 사용합니다.

```text
logstash:5044
```

Logstash에서는 다음 주소로 Elasticsearch에 접근합니다.

```text
elasticsearch:9200
```

실제 Fabric 컨테이너가 별도의 Docker Compose 프로젝트에서 실행되더라도 동일한 Docker Engine에서 관리된다면 Docker Autodiscover를 통해 해당 컨테이너를 감지할 수 있습니다.

다만 로그 전송을 위한 네트워크 경로와 접근 권한은 별도로 확보해야 합니다.

---

#### 3. Filebeat 설정

`filebeat/filebeat.yml` 파일을 작성합니다.

```yaml
filebeat.autodiscover:
  providers:
    - type: docker

      hints.enabled: false

      templates:
        - condition:
            equals:
              docker.container.labels.filebeat_enable: "true"

          config:
            - type: filestream

              id: docker-${data.docker.container.id}

              paths:
                - /var/lib/docker/containers/${data.docker.container.id}/*.log

              parsers:
                - container: ~

              close.on_state_change.removed: false

              fields:
                pipeline: fabric-demo

              fields_under_root: true


processors:
  - add_docker_metadata: ~

  - add_cloud_metadata: ~


output.logstash:
  hosts:
    - "${LOGSTASH_HOST}"


logging.level: info
```

이 설정은 Docker에서 실행되는 컨테이너를 감지한 뒤 특정 Label을 가진 컨테이너의 로그만 수집합니다.

##### Autodiscover Provider

```yaml
filebeat.autodiscover:
  providers:
    - type: docker
```

Docker 환경에서 발생하는 컨테이너 실행 및 종료 이벤트를 감지합니다.

##### Label 조건

```yaml
condition:
  equals:
    docker.container.labels.filebeat_enable: "true"
```

`filebeat_enable` Label이 `true`인 컨테이너를 선택합니다.

예제에서 사용한 `fabric-log-demo` 컨테이너는 해당 Label을 가지고 있습니다.

따라서 Filebeat가 로그 수집 대상으로 식별할 수 있습니다.

##### Container ID

```yaml
id: docker-${data.docker.container.id}
```

Autodiscover가 제공하는 Container ID를 이용하여 Input의 고유 식별자를 구성합니다.

Container ID를 직접 입력하지 않아도 새로운 컨테이너에 맞는 Input을 생성할 수 있습니다.

##### Filestream Input

```yaml
type: filestream
```

현재 Filebeat에서 사용하는 파일 기반 로그 수집 방식입니다.

기존 `docker` Input 대신 사용합니다.

##### Container Parser

```yaml
parsers:
  - container: ~
```

Docker 로그의 외부 구조를 해석합니다.

이를 통해 Docker의 로그 형식에서 실제 메시지와 관련 정보를 추출할 수 있습니다.

다만 애플리케이션이 출력한 JSON 문자열 자체는 별도의 JSON 파싱이 필요할 수 있습니다.

이번 예제에서는 해당 처리를 Logstash에서 수행합니다.

##### Docker Metadata

```yaml
processors:
  - add_docker_metadata: ~
```

수집된 로그 이벤트에 Docker 관련 메타데이터를 추가합니다.

예를 들어 다음과 같은 정보를 활용할 수 있습니다.

```json
{
  "container": {
    "id": "container-id",
    "name": "fabric-log-demo",
    "image": {
      "name": "alpine:3.21"
    }
  }
}
```

실제 메타데이터 필드의 구성은 Filebeat 버전과 수집 환경에 따라 달라질 수 있습니다.

이러한 정보를 활용하면 Kibana에서 특정 컨테이너의 로그만 검색할 수 있습니다.

---

#### 4. Logstash 설정

이번에는 Filebeat에서 전달한 로그를 Logstash에서 처리하겠습니다.

`logstash/pipeline/docker-logs.conf` 파일을 작성합니다.

```ruby
input {
  beats {
    port => 5044
  }
}

filter {

  if [pipeline] == "fabric-demo" {

    json {
      source => "message"

      target => "[fabric]"

      skip_on_invalid_json => true

      tag_on_failure => ["_fabric_json_failure"]
    }

  }

}

output {

  elasticsearch {
    hosts => ["http://elasticsearch:9200"]

    index => "docker_log_index-demo"

    data_stream => false

    ilm_enabled => false
  }

}
```

이 설정은 다음과 같은 순서로 동작합니다.

```mermaid
flowchart TD
    A["Filebeat"] --> B["Logstash Beats Input"]

    B --> C["JSON Filter"]

    C --> D["Fabric JSON Fields"]

    D --> E["Elasticsearch"]

    E --> F["docker_log_index-demo"]
```

##### Beats Input

```ruby
input {
  beats {
    port => 5044
  }
}
```

Filebeat가 전달한 이벤트를 5044 포트에서 수신합니다.

Filebeat에서도 동일한 포트를 사용해야 합니다.

##### JSON Filter

```ruby
json {
  source => "message"

  target => "[fabric]"
}
```

`message` 필드에 저장된 JSON 문자열을 파싱하여 `fabric` 객체에 저장합니다.

예를 들어 다음과 같은 메시지가 있다고 가정하겠습니다.

```json
{
  "level": "INFO",
  "component": "peer",
  "message": "Transaction committed"
}
```

Logstash에서는 이를 다음과 같이 구조화할 수 있습니다.

```json
{
  "fabric": {
    "level": "INFO",
    "component": "peer",
    "message": "Transaction committed"
  }
}
```

이렇게 하면 Kibana에서 다음과 같은 필드를 기준으로 검색할 수 있습니다.

```text
fabric.level
fabric.component
fabric.message
```

##### Elasticsearch Output

```ruby
elasticsearch {
  hosts => ["http://elasticsearch:9200"]

  index => "docker_log_index-demo"

  data_stream => false
  ilm_enabled => false
}
```

이 설정은 처리된 로그를 `docker_log_index-demo` 인덱스에 저장합니다.

기존의 날짜별 인덱스 패턴을 사용하고 싶다면 날짜 표현식을 활용하는 방식으로 확장할 수 있습니다.

다만 새로운 운영 환경에서는 일반 인덱스뿐 아니라 Data Stream과 ILM을 함께 고려하는 것이 좋습니다.

---

#### 5. Metricbeat 설정

`metricbeat/metricbeat.yml` 파일을 작성합니다.

```yaml
metricbeat.modules:
  - module: redis

    metricsets:
      - info
      - keyspace

    enabled: true

    period: 10s

    hosts:
      - "redis:6379"


output.elasticsearch:
  hosts:
    - "http://elasticsearch:9200"


setup.kibana:
  host: "kibana:5601"


logging.level: info
```

이 설정은 Redis의 메트릭을 Elasticsearch로 전달합니다.

Filebeat는 로그를 수집하고 Metricbeat는 Redis 메트릭을 수집합니다.

따라서 두 데이터를 Kibana에서 함께 분석할 수 있습니다.

다만 Redis가 컨테이너로 실행되고 있다고 해서 Metricbeat가 자동으로 Redis 메트릭을 수집하는 것은 아닙니다.

수집할 Redis 서버의 주소와 필요한 인증 정보를 설정해야 합니다.

---

#### 6. Elasticsearch Index Template 생성

Logstash가 데이터를 저장하기 전에 주요 필드의 Mapping을 정의하겠습니다.

Kibana Dev Tools Console에서 다음 요청을 실행합니다.

```json
PUT _index_template/docker-log-template
{
  "index_patterns": [
    "docker_log_index-*"
  ],
  "priority": 200,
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
        "pipeline": {
          "type": "keyword"
        },
        "fabric": {
          "properties": {
            "level": {
              "type": "keyword"
            },
            "component": {
              "type": "keyword"
            },
            "message": {
              "type": "text"
            }
          }
        },
        "container": {
          "properties": {
            "id": {
              "type": "keyword"
            },
            "name": {
              "type": "keyword"
            }
          }
        }
      }
    }
  }
}
```

이 Template은 `docker_log_index-*` 패턴에 일치하는 새로운 인덱스에 적용됩니다.

중요한 필드의 타입을 미리 정의하면 예상하지 못한 Dynamic Mapping이 생성되는 문제를 줄일 수 있습니다.

단, Index Template은 인덱스가 생성될 때 적용됩니다.

따라서 이미 생성된 인덱스에 설정이 자동으로 소급 적용되는 것은 아닙니다.

---

#### 7. Docker Compose 실행

먼저 Elasticsearch와 Kibana를 실행합니다.

```bash
docker compose up -d elasticsearch kibana
```

이 명령은 Elasticsearch와 Kibana를 백그라운드에서 실행합니다.

실행 상태를 확인합니다.

```bash
docker compose ps
```

Elasticsearch의 상태를 확인합니다.

```bash
curl http://localhost:9200
```

정상적으로 연결되면 Elasticsearch의 클러스터 이름과 버전 정보를 포함한 JSON 응답이 반환됩니다.

앞에서 작성한 Index Template을 생성한 뒤 Logstash, Filebeat, Redis, Metricbeat를 실행합니다.

```bash
docker compose up -d logstash filebeat redis metricbeat
```

이후 테스트 로그를 생성하는 컨테이너를 실행합니다.

```bash
docker compose up -d fabric-log-demo
```

정상적으로 실행되면 `fabric-log-demo` 컨테이너에서 일정한 간격으로 JSON 로그가 발생합니다.

테스트 컨테이너의 로그를 확인할 수 있습니다.

```bash
docker compose logs -f fabric-log-demo
```

예상되는 로그는 다음과 같은 형태입니다.

```json
{"level":"INFO","component":"peer","message":"demo-block-0"}
{"level":"INFO","component":"peer","message":"demo-block-1"}
{"level":"INFO","component":"peer","message":"demo-block-2"}
```

위 로그는 실제 Fabric 네트워크의 로그가 아니라 JSON 로그 수집 과정을 확인하기 위한 테스트 데이터입니다.

Filebeat가 해당 컨테이너를 감지하면 로그를 읽어 Logstash로 전달합니다.

Logstash는 JSON 문자열을 파싱한 후 Elasticsearch에 저장합니다.

##### Filebeat 로그 확인

```bash
docker compose logs -f filebeat
```

##### Logstash 로그 확인

```bash
docker compose logs -f logstash
```

##### Metricbeat 로그 확인

```bash
docker compose logs -f metricbeat
```

각 명령은 해당 컨테이너의 로그를 지속적으로 출력합니다.

연결 오류나 설정 오류가 발생했다면 로그를 통해 원인을 조사할 수 있습니다.

---

### Hyperledger Fabric 로그 수집

#### 1. Hyperledger Fabric이란?

Hyperledger Fabric은 기업 환경에서 사용하는 허가형 블록체인 플랫폼입니다.

일반적인 퍼블릭 블록체인과 달리 네트워크에 참여하는 조직과 구성원의 신원을 관리할 수 있도록 설계되어 있습니다.

대표적인 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| Peer | 원장 보관 및 트랜잭션 검증 |
| Orderer | 트랜잭션 순서 결정 및 블록 생성 |
| Chaincode | 비즈니스 로직 실행 |
| Channel | 참여 조직 간 논리적 통신 영역 |
| Ledger | 블록체인 데이터 및 상태 정보 |
| MSP | 참여 조직 및 사용자 신원 관리 |

이러한 구성 요소는 여러 컨테이너로 실행할 수 있습니다.

따라서 Fabric 네트워크를 운영하는 경우 각 Peer와 Orderer에서 발생하는 로그를 통합하여 분석하는 것이 유용합니다.

---

#### 2. Fabric JSON 로그 설정

Hyperledger Fabric에서는 로그 출력 형식을 설정할 수 있습니다.

대표적으로 다음 환경 변수를 사용할 수 있습니다.

```yaml
environment:
  - FABRIC_LOGGING_FORMAT=json
```

이 설정은 Fabric의 Peer 및 Orderer 로그를 JSON 형식으로 출력하도록 구성하는 데 사용됩니다.

JSON 로그를 사용하면 문자열 기반의 비정형 로그보다 필드별 검색과 집계가 편리해질 수 있습니다.

예를 들어 다음과 같은 정보를 활용할 수 있습니다.

- 로그 레벨
- 로그 발생 시간
- 로그를 생성한 모듈
- 로그 메시지
- Peer 또는 Orderer 식별 정보

다만 실제 JSON 필드 이름과 구조는 Fabric 버전 및 로그 설정에 따라 달라질 수 있습니다.

따라서 Logstash에서 사용할 필드는 실제로 출력된 JSON 로그를 확인한 뒤 결정해야 합니다.

---

#### 3. Fabric 컨테이너에 로그 수집 Label 추가

Docker Autodiscover에서 특정 컨테이너의 로그만 수집하려면 컨테이너의 Label을 활용할 수 있습니다.

예를 들어 Fabric Peer 컨테이너를 정의한 Compose 설정에 다음 Label을 추가할 수 있습니다.

```yaml
services:
  peer:
    labels:
      filebeat_enable: "true"

    environment:
      - FABRIC_LOGGING_FORMAT=json
```

위 설정은 Fabric 컨테이너 정의의 일부를 보여주는 예시입니다.

실제 Fabric Peer를 실행하려면 네트워크, 인증서, MSP, 볼륨, Peer 관련 환경 변수 등 추가 설정이 필요합니다.

중요한 점은 Filebeat가 다음 Label을 가진 컨테이너를 수집 대상으로 선택하도록 구성되어 있다는 것입니다.

```text
filebeat_enable=true
```

이후 해당 컨테이너에서 발생한 로그를 Docker Autodiscover가 감지하여 수집할 수 있습니다.

---

#### 4. Fabric 네트워크 실행

과거 Fabric 환경에서는 `fabric-samples/first-network` 디렉터리의 스크립트를 이용하여 네트워크를 실행하는 방식이 사용되었습니다.

예를 들어 다음과 같은 명령입니다.

```bash
./byfn.sh up
```

하지만 Fabric 2.x 이후에는 `first-network` 대신 `test-network` 기반의 예제가 제공됩니다.

따라서 새로운 Fabric 환경에서는 현재 제공되는 Test Network를 사용하는 것이 적절합니다.

대표적인 실행 흐름은 다음과 같습니다.

```bash
cd fabric-samples/test-network
```

```bash
./network.sh up
```

이 명령은 Test Network의 기본 Peer 및 Orderer 구성을 실행합니다.

채널 생성까지 수행하려면 다음 명령을 사용할 수 있습니다.

```bash
./network.sh up createChannel
```

실제 실행에 앞서 Fabric의 바이너리와 Docker 이미지, 인증서 생성에 필요한 구성 요소가 준비되어 있어야 합니다.

또한 Test Network는 개발 및 테스트를 위한 환경이므로 운영용 Fabric 네트워크를 구성하는 표준 템플릿으로 그대로 사용해서는 안 됩니다.

---

### Kibana에서 로그 확인

#### 1. Elasticsearch에 저장된 로그 확인

먼저 Elasticsearch에 로그가 정상적으로 저장되었는지 확인합니다.

Kibana Dev Tools Console에서 다음 요청을 실행합니다.

```http
GET _cat/indices?v
```

정상적으로 로그가 저장되었다면 다음 인덱스를 확인할 수 있습니다.

```text
docker_log_index-demo
```

인덱스에 저장된 문서를 조회합니다.

```json
GET docker_log_index-*/_search
{
  "query": {
    "match_all": {}
  }
}
```

이 쿼리는 `docker_log_index-*` 패턴에 해당하는 인덱스의 문서를 조회합니다.

특정 Fabric 로그 레벨만 확인하려면 다음과 같이 검색할 수 있습니다.

```json
GET docker_log_index-*/_search
{
  "query": {
    "term": {
      "fabric.level": "INFO"
    }
  }
}
```

이 쿼리는 `fabric.level` 필드가 `INFO`인 문서를 검색합니다.

다만 실제 Fabric 로그를 수집했다면 JSON 구조에 따라 필드 이름이 다를 수 있습니다.

---

#### 2. Kibana Data View 생성

Kibana에서 데이터를 검색하고 시각화하려면 적절한 Data View를 생성할 수 있습니다.

기존 Kibana에서는 Index Pattern이라는 이름을 사용했지만 현재는 Data View라는 명칭을 사용합니다.

이번 예제에서는 다음과 같이 설정합니다.

| 설정 | 값 |
|---|---|
| Name | Docker Container Logs |
| Index Pattern | docker_log_index-* |
| Timestamp Field | @timestamp |

여기서 중요한 부분은 Time Field입니다.

```text
@timestamp
```

Kibana는 해당 필드를 이용하여 시간 범위에 따른 데이터를 필터링할 수 있습니다.

예를 들어 최근 15분의 로그만 확인하거나 특정 장애 발생 시간대의 로그를 조회할 수 있습니다.

단, `@timestamp`가 이벤트 발생 시간을 의미하는지 수집 시간을 의미하는지 확인해야 합니다.

애플리케이션 내부의 로그 발생 시각과 Filebeat에서 로그를 수집한 시각이 다를 수 있기 때문입니다.

실제 운영 환경에서는 가능한 한 애플리케이션의 이벤트 발생 시간을 정확하게 저장하는 것이 좋습니다.

---

#### 3. Discover에서 로그 검색

Kibana Discover에서는 저장된 문서를 검색하고 상세 내용을 확인할 수 있습니다.

예를 들어 다음 조건으로 INFO 로그를 검색할 수 있습니다.

```kql
fabric.level: "INFO"
```

특정 컴포넌트의 로그만 확인하려면 다음과 같이 작성할 수 있습니다.

```kql
fabric.component: "peer"
```

두 조건을 함께 사용할 수도 있습니다.

```kql
fabric.level: "INFO" and fabric.component: "peer"
```

또한 특정 시간 범위를 선택하면 해당 시간대에 발생한 로그만 확인할 수 있습니다.

Discover에서 확인할 수 있는 대표적인 정보는 다음과 같습니다.

| 필드 | 설명 |
|---|---|
| @timestamp | 로그 이벤트 시간 |
| container.id | 컨테이너 식별자 |
| container.name | 컨테이너 이름 |
| container.image.name | 컨테이너 이미지 |
| fabric.level | 로그 레벨 |
| fabric.component | 로그 발생 컴포넌트 |
| fabric.message | 애플리케이션 로그 메시지 |

이러한 필드들을 이용하면 특정 컨테이너에서 발생한 오류만 조회하거나 특정 시간대의 이벤트를 분석할 수 있습니다.

---

### Kibana Dashboard 구성

#### 1. 컨테이너 로그 Dashboard

컨테이너 로그를 활용하면 여러 운영 지표를 하나의 Dashboard에 배치할 수 있습니다.

예를 들어 다음과 같은 지표를 구성할 수 있습니다.

| 지표 | 시각화 방식 | 집계 기준 |
|---|---|---|
| 전체 로그 건수 | Metric | Count |
| ERROR 로그 건수 | Metric | Count + Filter |
| 시간별 로그 발생량 | Line Chart | Date Histogram |
| 로그 레벨 분포 | Donut Chart | Terms |
| 컨테이너별 로그 건수 | Bar Chart | Terms |
| 컴포넌트별 오류 발생량 | Bar Chart | Terms + Filter |
| 최근 오류 로그 | Discover | 시간별 정렬 |

Dashboard의 예시는 다음과 같습니다.

```text
+------------------------------------------------------+
|            Container Monitoring Dashboard            |
+----------------+----------------+--------------------+
| Total Logs     | Error Logs     | Running Containers |
+----------------+----------------+--------------------+
|                                                      |
|                  Logs Over Time                      |
|                                                      |
+--------------------------+---------------------------+
|                          |                           |
|      Logs by Level       |     Logs by Container     |
|                          |                           |
+--------------------------+---------------------------+
|                                                      |
|                   Recent Error Logs                  |
|                                                      |
+------------------------------------------------------+
```

이러한 화면을 구성하면 특정 로그의 개별 내용과 전체적인 발생 추이를 함께 확인할 수 있습니다.

단, 실행 중인 컨테이너 수와 같은 인프라 상태 지표는 로그 문서 수만으로 정확하게 계산할 수 없습니다.

실제 실행 중인 컨테이너 수를 확인하려면 Docker 또는 Kubernetes의 상태 메트릭을 별도로 수집해야 합니다.

---

#### 2. Redis 메트릭 Dashboard

Redis 메트릭을 이용하면 다음과 같은 정보를 시각화할 수 있습니다.

| 지표 | 분석 목적 |
|---|---|
| Used Memory | 메모리 사용량 추이 |
| Connected Clients | 클라이언트 연결 수 |
| Keyspace Hits | 캐시 조회 성공 |
| Keyspace Misses | 캐시 조회 실패 |
| Evicted Keys | 키 제거 발생 추이 |
| Commands Processed | 명령 처리량 |

예를 들어 Cache Hit Ratio를 계산하려면 다음과 같은 공식을 사용할 수 있습니다.

```text
Cache Hit Ratio
=
Keyspace Hits
/
(Keyspace Hits + Keyspace Misses)
× 100
```

다만 Redis의 Keyspace Hits와 Misses는 일반적으로 누적 Counter입니다.

따라서 특정 시간 구간의 캐시 적중률을 계산하려면 해당 구간의 Counter 증가량을 사용해야 합니다.

단순히 현재 누적값을 이용하면 Redis 실행 이후 전체 기간의 적중률을 계산하게 됩니다.

---

### 구조

#### 1. Kubernetes 기반 로그 수집 아키텍처

Kubernetes에서는 각 Node에 Filebeat를 배포하여 로그를 수집하는 방식이 일반적입니다.

```mermaid
flowchart TD
    subgraph K8S["Kubernetes Cluster"]

        subgraph N1["Worker Node 1"]
            A["Payment Pod"]
            B["Order Pod"]
            C["Filebeat"]

            A --> D["Container Logs"]
            B --> D
            D --> C
        end

        subgraph N2["Worker Node 2"]
            E["Redis Pod"]
            F["Notification Pod"]
            G["Filebeat"]

            E --> H["Container Logs"]
            F --> H
            H --> G
        end

    end

    C --> I["Elasticsearch"]
    G --> I

    I --> J["Kibana"]
```

각 Node의 Filebeat는 로컬 컨테이너 로그를 수집합니다.

이후 Elasticsearch에 저장된 로그를 Kibana에서 통합 검색할 수 있습니다.

#### 2. Docker 기반 로그 수집 아키텍처

Docker 환경에서는 Docker Autodiscover를 활용할 수 있습니다.

```mermaid
flowchart TD
    A["Docker Engine"]

    A --> B["Fabric Peer"]
    A --> C["Fabric Orderer"]
    A --> D["Redis"]

    B --> E["Docker Logs"]
    C --> E

    E --> F["Filebeat Autodiscover"]

    F --> G["Logstash"]

    G --> H["Elasticsearch"]

    D --> I["Metricbeat"]
    I --> H

    H --> J["Kibana"]
```

이 구조는 로그와 메트릭의 수집 경로가 서로 다를 수 있다는 점을 보여줍니다.

Filebeat는 로그 파일을 수집합니다.

Metricbeat는 Redis 메트릭을 수집합니다.

두 데이터는 Elasticsearch에 저장되며 Kibana에서 함께 분석할 수 있습니다.

---

### 실무에서의 활용

컨테이너 기반 로그 모니터링 시스템은 실제 운영 환경에서 다양한 목적으로 활용할 수 있습니다.

특히 Kubernetes처럼 애플리케이션의 실행 위치가 지속적으로 변하는 환경에서는 로그 중앙화와 메타데이터 관리가 중요합니다.

다음은 실제 백엔드 시스템에서 적용할 수 있는 대표적인 사례입니다.

#### 1. Spring Boot Pod의 장애 로그 통합

Spring Boot 애플리케이션이 여러 Pod에서 실행된다면 각 Pod의 로그를 중앙으로 수집할 수 있습니다.

예를 들어 결제 API에서 오류가 발생했을 때 서비스 이름과 Pod 이름을 기준으로 로그를 필터링할 수 있습니다.

또한 동일한 Exception이 여러 Pod에서 발생하는지 확인하면 특정 인스턴스의 문제인지 전체 서비스의 문제인지 조사할 수 있습니다.

특히 Pod가 재시작된 이후에도 기존 로그를 확인할 수 있도록 외부 저장소로 전달하는 것이 중요합니다.

#### 2. Kubernetes Pod 재시작 원인 분석

특정 Pod가 반복적으로 재시작된다면 Kubernetes의 Pod 상태와 애플리케이션 로그를 함께 확인할 수 있습니다.

예를 들어 OOMKilled로 종료된 Pod가 있다면 메모리 사용량과 JVM Heap 상태를 함께 분석할 수 있습니다.

다만 Pod의 종료 사유는 애플리케이션 로그만으로 확인되지 않을 수 있습니다.

Kubernetes Pod Status와 Event 정보도 함께 수집하거나 조회해야 합니다.

#### 3. Redis 연결 장애 분석

애플리케이션에서 Redis 연결 Timeout이 발생했다면 해당 시점의 Redis 로그와 메트릭을 함께 분석할 수 있습니다.

예를 들어 Connected Clients가 급격히 증가했는지, Redis 프로세스가 재시작되었는지 확인할 수 있습니다.

또한 Redis Slow Log를 분석하면 특정 명령 실행에 많은 시간이 소요되었는지 조사할 수 있습니다.

다만 Redis 연결 Timeout의 원인은 네트워크 문제나 클라이언트 Connection Pool 설정 등에도 영향을 받을 수 있으므로 Redis 서버 지표만으로 판단해서는 안 됩니다.

#### 4. 컨테이너별 오류 발생률 분석

Docker Metadata를 활용하면 특정 컨테이너에서 발생한 오류 건수를 집계할 수 있습니다.

예를 들어 동일한 애플리케이션의 여러 컨테이너 중 특정 컨테이너에서만 ERROR 로그가 집중적으로 발생하는지 확인할 수 있습니다.

이러한 분석은 특정 서버의 리소스 문제나 설정 차이 등을 조사하는 출발점으로 활용할 수 있습니다.

다만 오류 로그의 개수와 실제 실패 요청 건수는 항상 일치하지 않으므로 정확한 오류율을 계산하려면 요청 수와 실패 수를 별도로 수집해야 합니다.

#### 5. Hyperledger Fabric Peer 로그 분석

Fabric 네트워크에서는 여러 Peer가 트랜잭션을 검증하고 원장을 관리합니다.

각 Peer의 로그를 수집하면 특정 Peer에서 오류가 발생했는지 확인할 수 있습니다.

또한 로그 발생 시각과 컨테이너 이름을 기준으로 특정 장애 상황을 분석할 수 있습니다.

실제 운영 환경에서는 Fabric의 조직, Peer, Channel 등의 식별 정보를 적절하게 추가하면 로그 분석에 도움이 됩니다.

#### 6. Fabric Orderer 장애 분석

Orderer는 트랜잭션의 순서를 결정하고 블록을 생성하는 역할을 수행합니다.

따라서 Orderer에서 발생하는 오류나 연결 관련 로그를 모니터링하는 것이 중요합니다.

예를 들어 특정 Orderer가 반복적으로 재시작되거나 네트워크 연결 오류를 발생시킨다면 관련 로그를 수집하여 분석할 수 있습니다.

다만 Fabric의 정상적인 합의 상태를 판단하려면 단순 로그뿐 아니라 해당 합의 프로토콜의 운영 지표와 네트워크 상태를 함께 확인해야 합니다.

#### 7. 컨테이너 로그의 동적 수집

Docker Autodiscover를 이용하면 새롭게 생성되는 컨테이너의 로그를 자동으로 수집하도록 구성할 수 있습니다.

예를 들어 특정 Label을 가진 컨테이너만 로그 수집 대상으로 지정하면 운영 대상 서비스를 구분하기 쉽습니다.

또한 서비스가 확장되어 새로운 컨테이너가 추가되더라도 Container ID를 수동으로 설정할 필요가 없습니다.

이러한 방식은 컨테이너의 생성과 삭제가 반복되는 환경에서 관리 효율을 높이는 데 도움이 됩니다.

#### 8. 로그와 메트릭의 연계 분석

애플리케이션 오류 로그와 CPU, 메모리, 네트워크 메트릭을 함께 분석할 수 있습니다.

예를 들어 API 오류가 증가한 시간대에 특정 Node의 CPU 사용률도 증가했는지 확인할 수 있습니다.

또한 Redis의 메모리 사용량과 애플리케이션 Timeout 발생량을 비교할 수 있습니다.

다만 서로 다른 지표가 동시에 변화했다는 사실만으로 직접적인 인과관계가 입증되는 것은 아닙니다.

추가적인 로그와 프로파일링 정보를 통해 실제 원인을 확인해야 합니다.

#### 9. Kubernetes Namespace별 로그 관리

Kubernetes Metadata에는 Namespace 정보가 포함될 수 있습니다.

이를 활용하면 개발, 스테이징, 운영 환경의 로그를 구분할 수 있습니다.

예를 들어 다음과 같은 환경별 필터링이 가능합니다.

```kql
kubernetes.namespace: "production"
```

이러한 방식은 여러 팀이나 서비스가 하나의 Kubernetes 클러스터를 공유하는 환경에서 유용합니다.

다만 Namespace를 구분하는 것만으로 Elasticsearch의 데이터 접근 권한이 자동으로 분리되는 것은 아닙니다.

운영 환경에서는 인덱스 권한과 Kibana Space 등의 접근 제어도 함께 설계해야 합니다.

#### 10. 컨테이너 로그 유실 방지

컨테이너 로그를 외부 저장소로 전달하더라도 로그 유실 가능성이 완전히 제거되는 것은 아닙니다.

예를 들어 Elasticsearch가 일시적으로 중단되면 Filebeat의 출력이 지연될 수 있습니다.

이러한 상황에서는 Filebeat의 내부 큐와 재시도 정책을 활용할 수 있습니다.

하지만 수집이 지연되는 동안 Docker의 로그 로테이션으로 원본 파일이 삭제된다면 복구하지 못한 로그가 발생할 수 있습니다.

따라서 로그 수집 시스템에서는 수집 속도와 로그 보관 기간, 큐 크기, 저장 공간을 함께 고려해야 합니다.

#### 11. 로그 중복 수집 방지

Autodiscover에서는 설정에 따라 동일한 로그 파일을 여러 Input이 읽는 문제가 발생할 수 있습니다.

예를 들어 각 컨테이너마다 생성되는 Input이 모든 컨테이너의 로그 경로를 읽도록 설정되어 있다면 중복 수집이 발생할 수 있습니다.

이러한 문제를 줄이기 위해 Container ID를 활용하여 수집 경로를 제한할 수 있습니다.

```yaml
paths:
  - /var/lib/docker/containers/${data.docker.container.id}/*.log
```

이렇게 하면 해당 컨테이너의 로그만 읽도록 설정할 수 있습니다.

또한 Filebeat Input의 ID를 고유하게 관리해야 수집 상태를 안정적으로 유지하는 데 도움이 됩니다.

#### 12. 로그 수집 시스템 자체의 모니터링

로그 수집 시스템 역시 장애가 발생할 수 있습니다.

예를 들어 Filebeat가 정상적으로 실행 중이더라도 Logstash와 연결되지 않을 수 있습니다.

또한 Logstash의 JSON 파싱이 실패하거나 Elasticsearch의 색인 요청이 거부될 수 있습니다.

따라서 다음과 같은 지표를 함께 모니터링하는 것이 좋습니다.

| 지표 | 확인 목적 |
|---|---|
| Filebeat Events | 로그 수집량 |
| Output Errors | 출력 오류 |
| Queue Size | 처리 대기 이벤트 |
| Logstash Events In | 입력 이벤트 수 |
| Logstash Events Out | 출력 이벤트 수 |
| Elasticsearch Indexing Rate | 색인 처리량 |
| Elasticsearch Disk Usage | 저장 공간 |
| Elasticsearch JVM Heap | 메모리 사용량 |

이러한 정보를 통해 로그 수집 파이프라인 자체의 장애를 감지할 수 있습니다.

특히 로그가 수집되지 않는 상황을 실제 서비스에서 오류가 없는 상황으로 잘못 판단하지 않도록 주의해야 합니다.

---

### 운영 환경에서 고려해야 할 사항

#### 1. Filebeat와 Elastic Agent 선택

현재 Elastic Stack에서는 개별 Beats뿐 아니라 Elastic Agent를 활용하여 로그와 메트릭을 통합 수집할 수 있습니다.

두 방식의 주요 차이는 다음과 같습니다.

| 구분 | Filebeat + Metricbeat | Elastic Agent |
|---|---|---|
| 구성 방식 | 개별 수집기 | 통합 에이전트 |
| 로그 수집 | Filebeat | Integration 기반 |
| 메트릭 수집 | Metricbeat | Integration 기반 |
| 설정 관리 | YAML 파일 중심 | Fleet 또는 Standalone |
| 중앙 관리 | 별도 관리 체계 필요 | Fleet 지원 |
| 운영 환경 | 기존 Beats 환경 | 신규 통합 수집 환경 |

신규 Kubernetes 환경에서는 Elastic Agent와 Kubernetes Integration을 우선 검토할 수 있습니다.

다만 이미 Filebeat와 Metricbeat를 안정적으로 운영하고 있다면 기존 구조를 유지하거나 점진적으로 전환하는 것도 가능합니다.

중요한 것은 제품을 무조건 교체하는 것이 아니라 실제 운영 요구사항에 적합한 수집 방식을 선택하는 것입니다.

#### 2. Docker Socket 보안

Docker Autodiscover는 Docker API를 이용하여 컨테이너의 상태를 확인할 수 있습니다.

따라서 다음과 같은 Socket을 마운트하는 구성이 사용됩니다.

```yaml
- /var/run/docker.sock:/var/run/docker.sock:ro
```

하지만 Docker Socket에 접근할 수 있는 권한은 매우 강력합니다.

특히 root 권한으로 실행되는 컨테이너에서 Docker Socket에 접근할 수 있다면 호스트 시스템의 보안에 영향을 줄 수 있습니다.

따라서 운영 환경에서는 접근 권한을 최소화하고 보안 정책을 적용해야 합니다.

또한 Docker Socket 마운트가 어려운 환경에서는 다른 로그 수집 방식도 검토할 수 있습니다.

#### 3. 로그 데이터 보관 정책

컨테이너에서 발생하는 로그는 시간이 지날수록 계속 증가합니다.

따라서 Elasticsearch에 모든 로그를 무기한 저장하면 저장 비용이 증가할 수 있습니다.

운영 환경에서는 로그의 중요도에 따라 보관 기간을 결정하는 것이 좋습니다.

예를 들어 일반 애플리케이션 로그와 보안 감사 로그는 서로 다른 보관 정책이 필요할 수 있습니다.

Elasticsearch에서는 ILM이나 Data Stream Lifecycle 등의 기능을 활용하여 데이터의 수명주기를 관리할 수 있습니다.

#### 4. JSON 로그 구조 표준화

여러 서비스에서 서로 다른 JSON 구조를 사용하면 통합 검색과 분석이 어려워질 수 있습니다.

예를 들어 어떤 서비스는 `level`이라는 필드를 사용하고 다른 서비스는 `logLevel`이라는 필드를 사용한다고 가정하겠습니다.

이러한 경우 동일한 로그 레벨을 분석하려면 서비스별로 서로 다른 검색 조건을 작성해야 합니다.

따라서 공통 로그 필드 규칙을 정하는 것이 좋습니다.

대표적으로 다음과 같은 필드를 사용할 수 있습니다.

| 필드 | 설명 |
|---|---|
| @timestamp | 이벤트 발생 시간 |
| service.name | 서비스 이름 |
| log.level | 로그 레벨 |
| message | 로그 메시지 |
| trace.id | 분산 추적 식별자 |
| container.id | 컨테이너 식별자 |
| kubernetes.pod.name | Pod 이름 |
| kubernetes.namespace | Namespace |

이러한 구조는 Elastic Common Schema(ECS)를 참고하여 구성할 수 있습니다.

실제 서비스에서 로그 구조를 통일하면 여러 애플리케이션의 로그를 동일한 기준으로 검색하고 분석하기 쉬워집니다.

---

### 정리

Kubernetes와 Docker 환경에서는 컨테이너가 동적으로 생성되고 삭제될 수 있습니다.

또한 애플리케이션이 여러 Node와 Pod에 분산되어 실행되므로 특정 컨테이너에 직접 접속하여 로그를 분석하는 방식에는 한계가 있습니다.

이러한 문제를 해결하기 위해 중앙 집중형 로그 수집 시스템을 구성할 수 있습니다.

Kubernetes에서는 DaemonSet을 이용하여 각 Node에 Filebeat를 배포하고, Node에 저장된 컨테이너 로그를 수집할 수 있습니다.

이때 Kubernetes Metadata를 함께 수집하면 Namespace, Pod, Container, Node 등의 정보를 기준으로 로그를 분석할 수 있습니다.

Docker 환경에서는 Autodiscover를 이용하여 컨테이너의 실행 상태를 감지하고 조건에 맞는 로그를 동적으로 수집할 수 있습니다.

특히 Label과 Container ID를 활용하면 수집 대상 컨테이너를 구분하고 설정 관리 부담을 줄일 수 있습니다.

또한 Redis와 같은 시스템에서는 일반 로그와 Slow Log, 시스템 메트릭을 함께 수집하여 장애 원인을 분석할 수 있습니다.

Hyperledger Fabric처럼 여러 컨테이너가 하나의 시스템을 구성하는 환경에서도 JSON 로그를 중앙으로 수집하면 Peer와 Orderer에서 발생하는 이벤트를 통합적으로 확인할 수 있습니다.

주요 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 핵심 역할 |
|---|---|
| Kubernetes | 컨테이너 오케스트레이션 |
| Node | Pod 실행 환경 |
| Pod | 컨테이너 실행 단위 |
| DaemonSet | Node별 수집기 배포 |
| Filebeat | 컨테이너 로그 수집 |
| Autodiscover | 동적 컨테이너 식별 |
| Metricbeat | 시스템 및 서비스 메트릭 수집 |
| Logstash | 로그 파싱 및 데이터 변환 |
| Elasticsearch | 데이터 저장, 검색 및 집계 |
| Kibana | 로그 탐색과 시각화 |
| Data View | 데이터 검색 범위 정의 |
| Dashboard | 통합 운영 지표 제공 |

이러한 시스템을 설계할 때는 단순히 로그를 중앙으로 전달하는 것만 고려해서는 충분하지 않습니다.

로그 수집 지연과 유실 가능성, 중복 수집, Docker Socket의 보안, 컨테이너 Metadata, Elasticsearch Mapping, 데이터 보관 정책 등을 함께 고려해야 합니다.

또한 운영 환경에서는 로그 수집 시스템 자체의 상태를 모니터링해야 합니다.

Filebeat나 Logstash에 장애가 발생하면 실제 애플리케이션에서 문제가 발생하더라도 관련 로그를 확인하지 못할 수 있기 때문입니다.

결국 Kubernetes와 Docker 환경에서 로그 모니터링 시스템을 구축하는 목적은 단순히 컨테이너 로그를 저장하는 데 있지 않습니다.

**분산된 애플리케이션의 실행 상태를 하나의 환경에서 관찰하고, 장애 발생 위치와 원인을 빠르게 파악할 수 있는 운영 기반을 구축하는 데 있습니다.**

#### 한 줄 요약

**Kubernetes와 Docker의 컨테이너 로그는 Filebeat 또는 Elastic Agent를 통해 중앙으로 수집할 수 있으며, Logstash·Elasticsearch·Kibana와 결합하면 분산 환경의 로그 분석과 장애 모니터링 시스템을 구축할 수 있습니다.**

#### 참고 문서

- Elastic 공식 문서 - Filebeat Autodiscover
- Elastic 공식 문서 - Filebeat on Kubernetes
- Elastic 공식 문서 - Filebeat on Docker
- Elastic 공식 문서 - Filestream Input
- Elastic 공식 문서 - Redis Module
- Elastic 공식 문서 - Metricbeat Redis Module
- Elastic 공식 문서 - Logstash Beats Input
- Elastic 공식 문서 - Kibana Data Views
- Kubernetes 공식 문서 - Logging Architecture
- Kubernetes 공식 문서 - DaemonSet
- Docker 공식 문서 - Logging Drivers
- Hyperledger Fabric 공식 문서 - Logging Control
