---
layout: post
bigtitle: '빅데이터 분석 및 검색 시스템 구축을 위한 엘라스틱서치'
subtitle: 클러스터 운영
date: '2026-12-01 00:00:11 +0900'
categories:
    - elasticsearch-for-big-data-analysis-and-search
comments: true

---

# 클러스터 운영

# 클러스터 운영
 
* toc
{:toc}

---

### Elasticsearch 클러스터 운영과 샤드 분배 - Rolling Restart, Index Settings, Mapping, Index Template

Elasticsearch는 여러 노드에 데이터를 분산 저장하고 검색 요청을 병렬로 처리할 수 있는 분산 검색 엔진입니다.

이러한 구조 덕분에 대량의 데이터를 처리하고, 특정 노드에 장애가 발생하더라도 서비스를 지속할 수 있는 기반을 제공합니다.

하지만 Elasticsearch를 운영 환경에서 사용하려면 단순히 데이터를 색인하고 검색하는 방법만 이해해서는 충분하지 않습니다.

여러 노드가 하나의 클러스터를 구성하기 때문에 노드의 추가와 제거, 서버 재시작, 샤드 재배치, 데이터 복구 등 다양한 운영 상황을 고려해야 합니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

3개의 노드로 구성된 Elasticsearch 클러스터를 운영하고 있습니다.

이때 운영체제 보안 패치를 적용하기 위해 노드를 하나씩 재시작해야 한다면 어떤 문제가 발생할 수 있을까요?

Elasticsearch는 특정 노드가 클러스터에서 사라지면 해당 노드에 저장되어 있던 샤드를 다른 노드에서 복구하거나 재배치하려고 시도할 수 있습니다.

이 과정에서 네트워크 트래픽과 디스크 I/O가 증가할 수 있으며, 복구 작업이 반복되면 클러스터의 전체적인 성능에도 영향을 줄 수 있습니다.

따라서 단순히 서버를 하나씩 재시작하는 것만으로 안정적인 운영이 보장되는 것은 아닙니다.

이러한 문제를 해결하기 위해서는 Elasticsearch의 샤드 구조와 복구 메커니즘을 이해하고, 상황에 맞게 샤드 할당 정책을 제어해야 합니다.

또한 데이터의 특성에 맞는 Index Settings와 Mapping을 설계해야 불필요한 리소스 사용을 줄이고 검색 성능을 유지할 수 있습니다.

이번 글에서는 Elasticsearch 클러스터를 안정적으로 운영하기 위해 알아야 할 핵심 개념과 설정을 살펴보겠습니다.

---

### 개념

#### Elasticsearch Cluster란?

Elasticsearch Cluster는 하나 이상의 Elasticsearch 노드가 모여 하나의 논리적인 시스템을 구성하는 구조입니다.

각 노드는 클러스터 내에서 데이터를 저장하거나 검색 요청을 처리하는 등의 역할을 수행합니다.

Elasticsearch는 이러한 노드들을 활용하여 데이터를 분산 저장하고, 검색 요청을 여러 샤드에서 처리할 수 있습니다.

기본적인 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Elasticsearch Cluster"]

    A --> B["Node 1"]
    A --> C["Node 2"]
    A --> D["Node 3"]

    B --> E["Shard 0"]
    B --> F["Shard 2"]

    C --> G["Shard 1"]
    C --> H["Shard 0 Replica"]

    D --> I["Shard 2 Replica"]
    D --> J["Shard 1 Replica"]
```

위 그림은 하나의 인덱스를 구성하는 Primary Shard와 Replica Shard가 여러 노드에 분산되어 있는 예시입니다.

각 노드는 자신에게 할당된 샤드를 저장하고 관리합니다.

또한 클러스터는 샤드의 위치와 상태를 관리하고, 노드가 추가되거나 제거되면 필요한 경우 샤드를 재배치합니다.

#### Cluster와 Node의 차이

| 구분 | Cluster | Node |
|---|---|---|
| 개념 | 여러 노드로 구성된 논리적 시스템 | Elasticsearch가 실행되는 개별 인스턴스 |
| 역할 | 전체 데이터 및 샤드 상태 관리 | 데이터 저장 및 검색 작업 수행 |
| 구성 | 하나 이상의 노드 | 하나 이상의 역할 보유 |
| 장애 범위 | 클러스터 전체에 영향 가능 | 해당 노드의 역할과 샤드에 영향 |
| 확장 | 노드 추가를 통한 확장 | 리소스 또는 역할 조정 |

여기서 주의해야 할 점은 모든 노드가 동일한 역할을 수행하는 것은 아니라는 사실입니다.

Elasticsearch에서는 노드의 역할을 구분하여 운영할 수 있습니다.

대표적으로 다음과 같은 역할이 있습니다.

| Node Role | 설명 |
|---|---|
| Master-eligible | 클러스터 상태 관리와 마스터 선출에 참여 |
| Data | 샤드 저장 및 데이터 처리 |
| Ingest | 데이터 색인 전 변환 및 전처리 |
| Coordinating | 검색 요청 분산 및 결과 병합 |
| Data Tier | Hot, Warm, Cold 등 데이터 특성별 저장 역할 |

실제 역할 구성은 클러스터 규모와 운영 목적에 따라 달라집니다.

예를 들어 대규모 환경에서는 Master 역할과 Data 역할을 분리하여 클러스터 관리 작업과 데이터 처리 작업의 영향을 줄일 수 있습니다.

---

### 왜 사용하는가?

#### 1. 서비스 중단 없이 시스템을 유지보수하기 위해

운영 중인 시스템은 지속적으로 유지보수가 필요합니다.

대표적으로 다음과 같은 작업이 발생할 수 있습니다.

- 운영체제 보안 패치
- Elasticsearch 버전 업그레이드
- JVM 설정 변경
- 서버 하드웨어 교체
- 노드 설정 변경
- 장애 노드 복구

이러한 작업을 수행할 때 모든 노드를 동시에 중단하면 Elasticsearch를 사용하는 서비스에도 영향을 줄 수 있습니다.

이를 줄이기 위해 사용하는 방법이 Rolling Restart입니다.

Rolling Restart는 여러 노드를 동시에 중단하지 않고 순차적으로 재시작하는 방식입니다.

다만 Rolling Restart를 수행하더라도 복제본 부족, 노드 역할 구성, 마스터 선출 문제 등이 발생하면 서비스 가용성에 영향을 줄 수 있습니다.

따라서 무중단 운영을 위해서는 클러스터 구성과 데이터 복제 상태를 함께 고려해야 합니다.

#### 2. 데이터를 여러 노드에 안정적으로 분산하기 위해

Elasticsearch는 인덱스를 여러 샤드로 나누어 저장할 수 있습니다.

예를 들어 1TB의 데이터가 하나의 노드에만 저장된다면 해당 노드의 저장 용량과 처리 성능에 의존하게 됩니다.

하지만 데이터를 여러 샤드로 나누고 여러 노드에 분산하면 저장 공간과 검색 처리 자원을 분산하여 활용할 수 있습니다.

물론 샤드를 많이 생성한다고 해서 성능이 무조건 향상되는 것은 아닙니다.

샤드마다 관리 비용이 발생하므로 지나치게 많은 샤드는 오히려 메모리와 CPU 사용량을 증가시킬 수 있습니다.

따라서 데이터 규모와 검색 패턴을 고려하여 적절한 샤드 수를 결정해야 합니다.

#### 3. 노드 장애가 발생하더라도 데이터를 보호하기 위해

Elasticsearch는 Replica Shard를 통해 데이터의 복제본을 유지할 수 있습니다.

특정 노드가 중단되더라도 다른 노드에 존재하는 Replica Shard를 활용하여 데이터를 제공할 수 있습니다.

하지만 복제본이 존재한다고 해서 모든 장애 상황에서 데이터가 안전하게 보호되는 것은 아닙니다.

동일 장애 영역에 노드가 집중되어 있거나, 복제본이 정상적으로 할당되지 않은 상태라면 장애 대응 능력이 감소할 수 있습니다.

따라서 복제본의 개수뿐 아니라 실제 배치 위치까지 고려해야 합니다.

#### 4. 데이터 특성에 맞는 검색 구조를 설계하기 위해

Elasticsearch는 필드마다 적절한 Mapping을 정의할 수 있습니다.

예를 들어 로그 메시지는 전문 검색을 위해 `text` 타입을 사용하고, 서비스 이름이나 상태 코드는 정확한 값으로 필터링하기 위해 `keyword` 타입을 사용할 수 있습니다.

또한 날짜 필드는 `date`, IP 주소는 `ip`, 응답 시간은 숫자 타입으로 설정할 수 있습니다.

이처럼 Mapping을 적절하게 설계하면 검색과 집계 목적에 맞는 데이터 구조를 구성할 수 있습니다.

---

### 주요 특징

#### 1. Rolling Restart

Rolling Restart는 클러스터를 구성하는 노드들을 순차적으로 재시작하는 운영 방식입니다.

전체 클러스터를 한 번에 중단하는 Full Cluster Restart와 구분됩니다.

| 구분 | Rolling Restart | Full Cluster Restart |
|---|---|---|
| 재시작 방식 | 노드를 순차적으로 재시작 | 전체 노드를 중단한 뒤 재시작 |
| 서비스 지속 가능성 | 적절한 구성에서 유지 가능 | 일반적으로 중단 발생 |
| 주요 목적 | 유지보수 및 호환되는 버전 업그레이드 | 전체 클러스터 재시작 |
| 샤드 복구 | 노드별로 진행 | 전체 클러스터 복구 |
| 주의 사항 | 복제본, 노드 역할, 버전 호환성 | 전체 서비스 중단 및 복구 시간 |

Rolling Restart의 핵심은 단순히 노드를 하나씩 재시작하는 것이 아닙니다.

**노드 재시작 과정에서 불필요한 샤드 복구와 재배치를 최소화하는 것**이 중요합니다.

#### Rolling Restart에서 샤드 재배치가 발생하는 이유

다음과 같이 3개의 노드로 구성된 클러스터가 있다고 가정하겠습니다.

```text
Elasticsearch Cluster

Node 1
 ├── Primary Shard 0
 └── Replica Shard 1

Node 2
 ├── Primary Shard 1
 └── Replica Shard 2

Node 3
 ├── Primary Shard 2
 └── Replica Shard 0
```

이 상태에서 Node 1을 재시작하기 위해 중단한다고 가정하겠습니다.

Elasticsearch는 Node 1에 존재하는 샤드에 접근할 수 없게 됩니다.

다른 노드에 해당 샤드의 복제본이 존재한다면 이를 활용하여 검색과 데이터 처리를 지속할 수 있습니다.

하지만 클러스터 관점에서는 일부 복제본이 사라진 상태가 됩니다.

따라서 Elasticsearch는 일정 시간이 지나면 다른 노드에 Replica Shard를 새로 생성하려고 시도할 수 있습니다.

이 과정에서 다음과 같은 작업이 발생할 수 있습니다.

1. 노드 이탈 감지
2. 기존 샤드의 상태 변경
3. 필요한 Primary Shard 승격
4. 미할당 Replica Shard 확인
5. 새로운 Replica Shard 할당
6. 데이터 복제 및 복구

문제는 이러한 작업이 진행되는 동안 기존 노드가 다시 실행될 수 있다는 점입니다.

예를 들어 Node 1이 짧은 시간 후 다시 실행된다면 다른 노드에 복제본을 새롭게 생성하는 과정이 불필요한 작업이 될 수 있습니다.

특히 데이터가 많은 환경에서는 복제와 복구 과정에서 디스크 I/O와 네트워크 부하가 증가합니다.

#### Delayed Allocation

Elasticsearch는 노드가 클러스터에서 이탈했을 때 Replica Shard를 즉시 다른 노드에 복제하지 않고 일정 시간 기다리는 기능을 제공합니다.

이를 Delayed Allocation이라고 합니다.

대표적인 설정은 다음과 같습니다.

```text
index.unassigned.node_left.delayed_timeout
```

기본 대기 시간은 일반적으로 1분입니다.

이 시간 동안 이탈한 노드가 다시 클러스터에 참여한다면 불필요한 복제 작업을 줄일 수 있습니다.

하지만 여러 노드를 순차적으로 재시작하거나 재시작 시간이 길어지는 상황에서는 기본 대기 시간만으로 충분하지 않을 수 있습니다.

이러한 상황에서 샤드 할당 정책을 일시적으로 변경할 수 있습니다.

---

#### 2. Shard Allocation 제어

Elasticsearch는 다음 설정을 통해 클러스터 전체의 샤드 할당 동작을 제어할 수 있습니다.

```text
cluster.routing.allocation.enable
```

대표적인 설정값은 다음과 같습니다.

| 설정값 | 의미 |
|---|---|
| `all` | 모든 유형의 샤드 할당 허용 |
| `primaries` | Primary Shard의 할당만 허용 |
| `new_primaries` | 새로 생성된 Primary Shard의 할당만 허용 |
| `none` | 일반적인 샤드 할당을 허용하지 않음 |

이 설정은 기존에 실행 중인 샤드를 즉시 제거하는 기능이 아닙니다.

주로 새로운 샤드 할당을 제어하는 역할을 합니다.

또한 샤드가 할당되지 않은 이유는 이 설정 외에도 디스크 공간, 노드 역할, Allocation Awareness 등 다양한 요인에 영향을 받을 수 있습니다.

##### none과 primaries의 차이

과거 Rolling Restart 예제에서는 샤드 할당을 막기 위해 `none`을 사용하는 방법을 소개했습니다.

하지만 현재 Elastic 공식 문서에서는 Rolling Restart 과정에서 `primaries`를 사용하여 Replica Shard 할당을 일시적으로 제한하는 절차를 안내합니다.

두 설정의 차이는 다음과 같습니다.

| 구분 | none | primaries |
|---|---|---|
| Primary Shard 할당 | 제한 | 허용 |
| Replica Shard 할당 | 제한 | 제한 |
| Rolling Restart | 일반적인 권장 선택이 아님 | 공식 절차에서 사용 |
| 주요 주의 사항 | 필요한 Primary 할당도 제한할 수 있음 | Replica 복구가 제한됨 |

여기서 `none`이 모든 Primary 승격을 절대적으로 차단하는 것은 아닙니다. 기존 복제본의 Primary 승격은 일반적인 샤드 할당 제어와 별도로 처리될 수 있습니다.

그럼에도 `primaries`가 유리한 이유는 필요한 Primary Shard의 할당은 허용하면서 불필요한 Replica Shard 재할당을 제한할 수 있기 때문입니다.

따라서 현재의 Rolling Restart 절차에서는 `primaries`를 사용하는 것이 적절합니다.

---

#### 3. Rolling Restart 실행 절차

다음은 자체 관리(Self-managed) Elasticsearch 클러스터에서 Rolling Restart를 수행하는 일반적인 절차입니다.

실제 운영 환경에서는 Elasticsearch 버전과 노드 역할, 클러스터 상태, 배포 방식에 맞춰 적용해야 합니다.

특히 Elasticsearch 버전 업그레이드에서는 지원되는 업그레이드 경로와 노드 재시작 순서를 별도로 확인해야 합니다.

##### 1단계. 클러스터 상태 확인

먼저 현재 클러스터의 상태를 확인합니다.

Kibana Dev Tools Console에서 다음 요청을 실행할 수 있습니다.

```http
GET _cluster/health
```

응답 예시는 다음과 같습니다.

```json
{
  "cluster_name": "production-cluster",
  "status": "green",
  "number_of_nodes": 3,
  "number_of_data_nodes": 3,
  "active_primary_shards": 5,
  "active_shards": 10,
  "relocating_shards": 0,
  "initializing_shards": 0,
  "unassigned_shards": 0
}
```

위 결과는 설명을 위한 예시이며 실제 클러스터의 응답은 환경에 따라 달라집니다.

확인해야 하는 주요 항목은 다음과 같습니다.

| 항목 | 설명 |
|---|---|
| status | 클러스터 상태 |
| number_of_nodes | 전체 노드 수 |
| active_primary_shards | 활성 Primary Shard 수 |
| active_shards | 활성 샤드 수 |
| relocating_shards | 다른 노드로 이동 중인 샤드 수 |
| initializing_shards | 초기화 중인 샤드 수 |
| unassigned_shards | 할당되지 않은 샤드 수 |

가능하다면 클러스터가 Green이고 불필요한 복구 작업이 진행 중이지 않은 상태에서 작업하는 것이 좋습니다.

또한 최근 Snapshot 상태와 복구 가능 여부를 확인하고, 중단할 노드에 중요한 단일 역할이나 복제본 없는 데이터가 존재하는지도 점검해야 합니다.

현재 샤드 배치를 확인하려면 다음 명령어를 사용할 수 있습니다.

```http
GET _cat/shards?v
```

노드 상태는 다음과 같이 조회합니다.

```http
GET _cat/nodes?v
```

##### 2단계. 현재 클러스터 설정 확인

샤드 할당 정책을 변경하기 전에 기존 설정을 확인합니다.

```http
GET _cluster/settings?include_defaults=true
```

이 요청은 현재 설정된 클러스터 설정과 기본값을 확인하는 데 사용합니다.

특히 `cluster.routing.allocation.enable`에 기존 사용자 정의 설정이 존재하는지 확인해야 합니다.

설정을 변경하기 전 원래 값을 기록해 두면 작업 종료 후 의도한 상태로 복구하는 데 도움이 됩니다.

##### 3단계. Replica Shard 할당 제한

이제 Replica Shard의 새로운 할당을 일시적으로 제한합니다.

```json
PUT _cluster/settings
{
  "persistent": {
    "cluster.routing.allocation.enable": "primaries"
  }
}
```

이 설정을 적용하면 새로운 Replica Shard의 할당을 제한할 수 있습니다.

따라서 노드를 일시적으로 중단하는 동안 불필요한 복제 작업이 발생하는 것을 줄일 수 있습니다.

다만 이 설정은 클러스터 전체에 영향을 미칩니다.

따라서 작업 종료 후 반드시 기존 샤드 할당 정책으로 복구해야 합니다.

`persistent` 설정은 클러스터 재시작 이후에도 유지될 수 있으므로 특히 주의해야 합니다.

##### 4단계. 선택적으로 색인 작업과 Flush 처리

상황에 따라 중요하지 않은 색인 작업을 일시적으로 중단하고 Flush를 수행할 수 있습니다.

```http
POST /_flush
```

Flush는 Elasticsearch가 관리하는 트랜잭션 로그와 Lucene Commit 상태를 정리하여 이후 복구 작업에 필요한 비용을 줄이는 데 도움이 될 수 있습니다.

다만 Flush가 모든 데이터를 다른 노드로 복제하거나 Snapshot을 생성하는 기능은 아닙니다.

또한 Rolling Restart에서 색인 작업을 반드시 중단해야 하는 것은 아닙니다.

서비스의 가용성과 복구 비용을 고려하여 선택적으로 수행할 수 있습니다.

##### 5단계. 노드 하나를 중단

이제 작업 대상 노드 하나를 중단합니다.

Linux의 systemd 환경이라면 다음과 같이 실행할 수 있습니다.

```bash
sudo systemctl stop elasticsearch
```

이 명령은 현재 서버의 Elasticsearch 서비스를 중단합니다.

실행 후 다음 명령어로 서비스 상태를 확인할 수 있습니다.

```bash
sudo systemctl status elasticsearch
```

중단된 노드가 클러스터에서 제외되었는지 확인하려면 다음 API를 사용할 수 있습니다.

```http
GET _cat/nodes?v
```

이 단계에서는 전체 노드를 동시에 중단하지 않도록 주의해야 합니다.

또한 마스터 선출에 필요한 노드 수를 유지할 수 있어야 합니다.

##### 6단계. 유지보수 작업 수행

노드가 중단된 상태에서 필요한 유지보수 작업을 수행합니다.

예를 들어 다음과 같은 작업이 가능합니다.

- 운영체제 패치 적용
- JVM 설정 변경
- Elasticsearch 설정 변경
- 지원되는 버전 업그레이드
- 시스템 관련 설정 점검

작업이 완료되면 Elasticsearch를 다시 시작합니다.

```bash
sudo systemctl start elasticsearch
```

서비스가 정상적으로 실행되었는지 확인합니다.

```bash
sudo systemctl status elasticsearch
```

또한 Elasticsearch 로그를 확인할 수 있습니다.

```bash
sudo journalctl -u elasticsearch -n 100 --no-pager
```

`journalctl`은 systemd 기반 시스템에서 서비스 로그를 확인하는 명령어입니다.

`-u`는 조회할 서비스를 지정합니다.

`-n 100`은 최근 로그 100줄을 확인합니다.

`--no-pager`는 별도의 페이지 뷰어 없이 결과를 출력합니다.

##### 7단계. 노드 복구 상태 확인

재시작한 노드가 클러스터에 정상적으로 참여했는지 확인합니다.

```http
GET _cat/nodes?v
```

샤드 복구 상태는 다음과 같이 확인합니다.

```http
GET _cat/recovery?v
```

이 요청은 샤드 복구 작업의 진행 상황을 확인하는 데 사용합니다.

또한 클러스터 상태를 확인합니다.

```http
GET _cluster/health
```

Replica Shard 할당을 제한한 상태에서는 클러스터가 Yellow 상태일 수 있습니다.

이는 Primary Shard는 정상적으로 할당되어 있지만 일부 Replica Shard가 아직 할당되지 않았다는 의미입니다.

##### 8단계. Replica Shard 할당 재개

재시작한 노드가 정상적으로 클러스터에 참여했다면 Replica Shard 할당을 다시 허용합니다.

```json
PUT _cluster/settings
{
  "persistent": {
    "cluster.routing.allocation.enable": null
  }
}
```

여기서 `null`은 해당 사용자 정의 설정을 제거하여 기본 설정을 사용하도록 하는 의미입니다.

기본 설정은 `all`입니다.

단, 작업 전에 별도의 사용자 정의 할당 정책이 존재했다면 단순히 기본값으로 변경하지 않고 기존 정책을 복구해야 합니다.

##### 9단계. 복구 완료 확인 후 다음 노드 진행

다음 명령어로 클러스터 상태를 확인합니다.

```http
GET _cluster/health
```

```http
GET _cat/shards?v
```

```http
GET _cat/recovery?v
```

클러스터가 안정적으로 복구되었고 다음 노드를 중단해도 가용성에 문제가 없는지 확인합니다.

이후 같은 과정을 다음 노드에 반복합니다.

이러한 순서로 작업하면 전체 클러스터를 동시에 중단하지 않고 유지보수를 진행할 수 있습니다.

다만 각 노드의 중단과 재시작 과정에서 일시적인 성능 저하나 샤드 복구가 발생할 수 있으므로 작업 전후 모니터링이 중요합니다.

Rolling Restart의 세부 절차는 Elastic 공식 문서를 기준으로 확인할 수 있습니다.

---

### Elasticsearch의 데이터 저장 구조

#### 1. Index와 Shard의 관계

Elasticsearch는 데이터를 Document 단위로 저장합니다.

여러 Document는 하나의 Index에 포함됩니다.

그리고 Index는 하나 이상의 Shard로 구성됩니다.

각 Shard는 내부적으로 독립적인 Lucene Index에 해당합니다.

이를 구조로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Elasticsearch Index"]

    A --> B["Shard 0"]
    A --> C["Shard 1"]
    A --> D["Shard 2"]

    B --> E["Lucene Index"]
    C --> F["Lucene Index"]
    D --> G["Lucene Index"]

    E --> H["Segment 1"]
    E --> I["Segment 2"]

    F --> J["Segment 1"]
    F --> K["Segment 2"]

    G --> L["Segment 1"]
    G --> M["Segment 2"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 설명 |
|---|---|
| Document | Elasticsearch에 저장되는 데이터 단위 |
| Index | 관련 Document를 저장하고 검색하는 논리적 단위 |
| Shard | Index의 데이터를 분산 저장하는 단위 |
| Lucene Index | 실제 검색과 색인 기능을 수행하는 내부 구조 |
| Segment | Lucene Index를 구성하는 검색 가능한 데이터 구조 |

여기서 중요한 점은 **Elasticsearch의 Shard 하나가 독립적인 Lucene Index에 해당한다는 사실**입니다.

따라서 Shard는 단순히 데이터를 일정한 크기로 나누어 저장하는 파일이 아닙니다.

자체적으로 검색 가능한 인덱스 구조를 가지고 있습니다.

#### 2. Lucene Segment란?

Lucene은 데이터를 색인할 때 Segment라는 구조를 사용합니다.

Segment는 역색인(Inverted Index)을 비롯한 검색에 필요한 정보를 저장합니다.

Elasticsearch에 새로운 데이터가 색인되고 Refresh가 발생하면 새로운 Segment가 검색 가능해질 수 있습니다.

또한 시간이 지남에 따라 여러 Segment를 병합하는 Merge 작업이 수행됩니다.

```text
Shard
│
└── Lucene Index
    │
    ├── Segment 1
    ├── Segment 2
    ├── Segment 3
    └── Segment 4
```

Segment는 일반적으로 불변 구조로 관리됩니다.

이미 생성된 Segment의 내용을 직접 수정하기보다는 새로운 Segment를 생성하고 기존 데이터를 병합하는 방식으로 동작합니다.

예를 들어 문서가 수정되면 기존 문서의 삭제 상태를 관리하고 새로운 문서를 색인하는 방식으로 처리할 수 있습니다.

이후 Segment Merge 과정에서 불필요한 데이터가 정리될 수 있습니다.

##### Segment가 많아지면 어떤 문제가 발생할까?

Segment는 검색과 관련된 메타데이터 및 관리 비용을 발생시킵니다.

따라서 지나치게 많은 Segment가 존재하면 검색 과정과 리소스 사용에 영향을 줄 수 있습니다.

하지만 Segment를 무조건 적게 만드는 것이 항상 좋은 것은 아닙니다.

Segment Merge 역시 디스크 I/O와 CPU 자원을 사용하기 때문입니다.

따라서 Segment의 개수뿐 아니라 Merge 작업의 부하, 검색 성능, 색인 처리량 등을 함께 고려해야 합니다.

---

### Primary Shard와 Replica Shard

#### 1. Primary Shard

Primary Shard는 인덱스의 데이터를 나누어 저장하는 기본 샤드입니다.

예를 들어 Primary Shard가 5개인 인덱스가 있다고 가정하겠습니다.

```text
Index: orders

Primary Shards
 ├── P0
 ├── P1
 ├── P2
 ├── P3
 └── P4
```

Elasticsearch는 문서를 색인할 때 Routing 값을 이용하여 어느 Primary Shard에 문서를 저장할지 결정합니다.

일반적으로 별도의 Routing을 지정하지 않으면 문서 ID를 기반으로 샤드가 결정됩니다.

다만 실제 Routing 계산 방식은 인덱스 생성 버전과 설정에 따라 차이가 있을 수 있습니다.

특히 최신 Elasticsearch에서는 과거 버전과 Routing 관련 내부 구현이 달라진 부분이 있으므로, 고유 Routing을 사용하는 시스템에서는 버전별 동작을 확인해야 합니다.

#### 2. Replica Shard

Replica Shard는 Primary Shard의 복제본입니다.

주요 목적은 장애 대응과 검색 처리량 확장입니다.

예를 들어 Primary Shard가 5개이고 Replica Shard가 Primary당 1개씩 존재한다면 다음과 같은 구조가 됩니다.

```text
Index: orders

Primary
 ├── P0
 ├── P1
 ├── P2
 ├── P3
 └── P4

Replica
 ├── R0
 ├── R1
 ├── R2
 ├── R3
 └── R4
```

이 경우 전체 샤드 복사본 수는 다음과 같습니다.

```text
전체 Shard 수 = Primary Shard 수 × (1 + Replica 수)

5 × (1 + 1) = 10개
```

즉, 전체 샤드 복사본은 10개입니다.

여기서 Replica 수는 인덱스 전체의 복제본 총개수가 아니라 **각 Primary Shard당 생성되는 Replica 수**를 의미합니다.

#### 3. Primary와 Replica의 배치 규칙

Elasticsearch에서는 동일한 샤드의 Primary와 Replica를 같은 노드에 배치하지 않습니다.

예를 들어 다음과 같은 배치는 허용되지 않습니다.

```text
Node 1
 ├── Primary Shard 0
 └── Replica Shard 0
```

Node 1에 장애가 발생하면 원본과 복제본이 동시에 사라지기 때문입니다.

따라서 다음과 같이 서로 다른 노드에 배치해야 합니다.

```text
Node 1
 └── Primary Shard 0

Node 2
 └── Replica Shard 0
```

이러한 구조는 특정 노드에 장애가 발생했을 때 다른 노드의 Replica를 활용할 수 있도록 합니다.

#### 4. 4개 노드에 5개 Primary Shard 분산하기

Primary Shard 5개와 Replica 1개를 가진 인덱스를 4개의 노드에 분산한다고 가정하겠습니다.

다음과 같이 배치할 수 있습니다.

```text
Elasticsearch Cluster

Node 1
 ├── P0
 ├── R2
 └── R3

Node 2
 ├── P1
 └── R4

Node 3
 ├── P2
 └── R0

Node 4
 ├── P3
 ├── P4
 └── R1
```

전체 샤드 복사본은 10개입니다.

각 Primary와 Replica는 서로 다른 노드에 존재합니다.

| 노드 | Primary | Replica | 전체 샤드 |
|---|---:|---:|---:|
| Node 1 | 1 | 2 | 3 |
| Node 2 | 1 | 1 | 2 |
| Node 3 | 1 | 1 | 2 |
| Node 4 | 2 | 1 | 3 |
| 합계 | 5 | 5 | 10 |

위 구조는 배치 가능한 예시 중 하나입니다.

Elasticsearch는 단순히 노드별 샤드 개수를 동일하게 만드는 것만을 목표로 하지 않습니다.

샤드 크기, 디스크 사용량, 노드별 리소스, 데이터 계층, 샤드 할당 제약 등을 고려하여 배치합니다.

#### 5. Replica Shard가 존재하면 무조건 안전할까?

Replica Shard는 장애 대응에 도움이 되지만 완전한 데이터 보호 수단은 아닙니다.

예를 들어 모든 노드가 하나의 물리 서버에 존재한다면 물리 서버에 장애가 발생했을 때 전체 클러스터가 영향을 받을 수 있습니다.

또한 잘못된 데이터 삭제나 논리적인 데이터 손상은 Replica에도 반영될 수 있습니다.

따라서 Replica는 Snapshot을 대체할 수 없습니다.

운영 환경에서는 Replica를 통한 가용성 확보와 Snapshot을 통한 데이터 복구 전략을 함께 구성해야 합니다.

---

### Shard Allocation과 Rebalancing

#### 1. Shard Allocation이란?

Shard Allocation은 Elasticsearch가 각 샤드를 어느 노드에 배치할지 결정하는 과정입니다.

다음과 같은 상황에서 샤드 할당이 발생할 수 있습니다.

- 새로운 인덱스 생성
- 새로운 노드 추가
- 기존 노드 제거
- 장애 노드 복구
- Replica 수 변경
- 샤드 할당 정책 변경

Elasticsearch는 클러스터의 상태를 확인하고 샤드를 배치할 수 있는 노드를 결정합니다.

하지만 모든 샤드가 항상 균등하게 분산되는 것은 아닙니다.

노드의 용량이나 샤드의 크기가 서로 다르기 때문입니다.

#### 2. Shard Rebalancing

Rebalancing은 이미 배치된 샤드를 다른 노드로 이동시켜 클러스터의 균형을 조정하는 과정입니다.

예를 들어 새로운 노드를 추가했다고 가정하겠습니다.

기존에는 다음과 같은 구조였습니다.

```text
Node 1: Shard 5개
Node 2: Shard 5개
Node 3: Shard 5개
```

새로운 Node 4가 추가되면 Elasticsearch는 필요에 따라 일부 샤드를 이동시킬 수 있습니다.

```text
Node 1: Shard 4개
Node 2: Shard 4개
Node 3: Shard 4개
Node 4: Shard 3개
```

이 과정이 Rebalancing입니다.

하지만 실제 Elasticsearch는 샤드 개수만 비교하는 것이 아닙니다.

샤드의 크기와 예상 리소스 사용량 등을 함께 고려합니다.

따라서 모든 노드의 샤드 개수가 같지 않더라도 정상적인 상태일 수 있습니다.

#### 3. 노드별 샤드 수와 디스크 사용량의 차이

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

| 노드 | 샤드 수 | 샤드 데이터 크기 |
|---|---:|---:|
| Node 1 | 4 | 200GB |
| Node 2 | 4 | 50GB |
| Node 3 | 4 | 80GB |

샤드 개수는 동일하지만 실제 디스크 사용량은 크게 다릅니다.

이는 샤드마다 저장된 데이터량이 서로 다를 수 있기 때문입니다.

따라서 샤드의 균형을 판단할 때는 샤드 개수뿐 아니라 저장 공간과 처리 부하도 함께 확인해야 합니다.

다만 디스크 사용량이 서로 다르다는 이유만으로 반드시 잘못 배치되었다고 판단해서는 안 됩니다.

노드별 전체 용량과 데이터 계층, 검색 및 색인 부하 등을 종합적으로 확인해야 합니다.

---

### Disk Watermark

Elasticsearch는 노드의 디스크 공간이 부족해지는 상황을 방지하기 위해 Disk Watermark를 사용합니다.

Disk Watermark는 디스크 사용량에 따라 샤드 할당과 이동을 제어하는 기준입니다.

대표적으로 Low, High, Flood Stage가 있습니다.

#### 1. Low Watermark

Low Watermark는 디스크 사용량이 일정 수준을 초과했을 때 새로운 샤드를 해당 노드에 할당하는 것을 제한하는 기준입니다.

현재 일반적인 기본값은 85%입니다.

```text
cluster.routing.allocation.disk.watermark.low
```

예를 들어 노드의 디스크 사용량이 85%를 초과하면 새로운 샤드를 해당 노드에 배치하는 것이 제한될 수 있습니다.

다만 새로 생성되는 인덱스의 Primary Shard에는 일부 예외가 적용됩니다.

#### 2. High Watermark

High Watermark는 디스크 사용량이 더 높아졌을 때 기존 샤드를 다른 노드로 이동시키도록 유도하는 기준입니다.

일반적인 기본값은 90%입니다.

```text
cluster.routing.allocation.disk.watermark.high
```

노드의 디스크 사용량이 High Watermark를 초과하면 Elasticsearch는 해당 노드에 존재하는 샤드를 다른 노드로 이동시키려고 시도할 수 있습니다.

하지만 이동 가능한 노드에 충분한 공간이 없다면 샤드 이동이 제한될 수 있습니다.

#### 3. Flood Stage Watermark

Flood Stage는 디스크 공간이 심각하게 부족해졌을 때 추가적인 데이터 기록으로 인한 위험을 줄이기 위한 최종 보호 단계입니다.

일반적인 기본값은 95%입니다.

```text
cluster.routing.allocation.disk.watermark.flood_stage
```

Flood Stage에 도달하면 해당 노드에 샤드를 가진 인덱스에 쓰기 차단 설정이 적용될 수 있습니다.

대표적으로 다음 설정입니다.

```text
index.blocks.read_only_allow_delete
```

이는 디스크 공간이 완전히 소진되는 것을 방지하기 위한 보호 장치입니다.

현재 Elasticsearch에서는 디스크 사용량이 High Watermark 아래로 충분히 감소하면 이러한 쓰기 차단이 자동으로 해제될 수 있습니다.

#### Disk Watermark 비교

| 구분 | 일반적인 기본값 | 동작 |
|---|---:|---|
| Low | 85% | 새로운 샤드 할당 제한 |
| High | 90% | 기존 샤드의 다른 노드 이동 시도 |
| Flood Stage | 95% | 관련 인덱스의 쓰기 제한 |

실제 동작에는 `max_headroom`과 같은 여유 공간 제한 설정도 영향을 줍니다.

따라서 디스크 용량이 매우 큰 환경에서는 단순히 사용률만으로 Watermark 동작을 판단해서는 안 됩니다.

또한 이러한 수치를 임의로 높여 디스크 부족 문제를 해결하려는 방식은 위험할 수 있습니다.

가능하다면 저장 공간 확장, 불필요한 데이터 정리, 데이터 수명주기 관리 등 근본적인 해결 방법을 우선적으로 고려해야 합니다.

---

### Shard 분배 상태 확인하기

Elasticsearch에서는 여러 API를 통해 샤드 상태를 확인할 수 있습니다.

#### 1. 노드별 디스크 사용량 확인

```http
GET _cat/allocation?v
```

이 API는 노드별 샤드 수와 디스크 관련 정보를 확인하는 데 사용합니다.

대표적인 항목은 다음과 같습니다.

| 항목 | 설명 |
|---|---|
| shards | 노드에 할당된 샤드 수 |
| disk.indices | 인덱스 데이터의 디스크 사용량 |
| disk.used | 디스크 사용량 |
| disk.avail | 사용 가능한 디스크 공간 |
| disk.total | 전체 디스크 용량 |
| disk.percent | 디스크 사용률 |
| node | 노드 이름 |

`disk.indices`와 `disk.used`는 서로 다른 지표입니다.

`disk.indices`는 주로 샤드의 인덱스 데이터 크기를 나타내며, `disk.used`는 파일시스템의 전체 디스크 사용량을 반영합니다.

따라서 두 값이 동일하지 않을 수 있습니다.

#### 2. 샤드 위치 확인

```http
GET _cat/shards?v
```

샤드의 상태와 노드 배치 위치를 확인합니다.

예를 들어 특정 샤드가 `STARTED` 상태인지, `RELOCATING` 상태인지 확인할 수 있습니다.

#### 3. 미할당 샤드 원인 확인

```http
GET _cluster/allocation/explain
```

이 API는 샤드의 할당 상태와 관련된 상세 정보를 확인하는 데 사용합니다.

미할당 샤드가 존재한다면 해당 샤드가 할당되지 않은 이유를 분석하는 데 활용할 수 있습니다.

특히 Disk Watermark, Allocation Awareness, 노드 역할 등의 제약 조건을 확인하는 데 도움이 됩니다.

#### 4. Shard Reroute

Elasticsearch는 관리자가 특정 샤드의 이동을 요청할 수 있도록 Reroute API를 제공합니다.

```http
POST _cluster/reroute
```

이 API를 이용하면 특정 샤드를 다른 노드로 이동시키거나 실패한 샤드 할당을 다시 시도할 수 있습니다.

예를 들어 다음과 같은 요청을 작성할 수 있습니다.

```json
POST _cluster/reroute?dry_run=true&explain=true
{
  "commands": [
    {
      "move": {
        "index": "orders",
        "shard": 0,
        "from_node": "es-data-01",
        "to_node": "es-data-02"
      }
    }
  ]
}
```

위 요청은 `orders` 인덱스의 0번 샤드를 이동시키는 작업을 가정한 예시입니다.

`dry_run=true`를 사용했으므로 실제 샤드를 이동시키지 않고 예상 결과를 확인할 수 있습니다.

또한 `explain=true`를 통해 명령이 허용되거나 거부되는 이유를 확인할 수 있습니다.

실제 이동이 가능한지는 현재 샤드 위치, 대상 노드의 상태, 샤드 할당 제약 등에 따라 달라집니다.

운영 환경에서는 강제 이동보다 먼저 자동 할당이 정상적으로 동작하지 않는 원인을 확인하는 것이 좋습니다.

무리한 수동 이동은 오히려 불필요한 네트워크 트래픽과 디스크 I/O를 발생시킬 수 있습니다.

---

### Index Settings

Elasticsearch의 Index Settings는 인덱스의 동작과 관련된 다양한 설정을 정의합니다.

대표적으로 Primary Shard 수, Replica Shard 수, Refresh Interval, 샤드 할당 정책 등이 있습니다.

Index Settings는 크게 Static Settings와 Dynamic Settings로 구분할 수 있습니다.

#### 1. Static Index Settings

Static Index Settings는 일반적으로 인덱스 생성 시 결정되는 설정입니다.

일부 정적 설정은 인덱스를 닫은 상태에서 변경할 수 있지만, 모든 정적 설정이 변경 가능한 것은 아닙니다.

대표적인 설정은 다음과 같습니다.

```text
index.number_of_shards
```

이 설정은 인덱스의 Primary Shard 수를 정의합니다.

예를 들어 다음과 같이 인덱스를 생성할 수 있습니다.

```json
PUT orders
{
  "settings": {
    "number_of_shards": 3,
    "number_of_replicas": 1
  }
}
```

이 인덱스는 다음과 같이 구성됩니다.

```text
Primary Shard: 3개
Replica: Primary당 1개

전체 Shard Copy: 6개
```

여기서 중요한 점이 있습니다.

**`index.number_of_shards`는 인덱스 생성 이후 일반적인 Settings 변경 API로 수정할 수 없습니다.**

인덱스를 닫더라도 이 값을 직접 변경할 수 없습니다.

Primary Shard 수를 변경해야 한다면 Split, Shrink, Reindex 등의 방법을 검토해야 합니다.

| 방법 | 설명 |
|---|---|
| Split | 기존 인덱스를 더 많은 Primary Shard로 분할 |
| Shrink | 기존 인덱스를 더 적은 Primary Shard로 축소 |
| Reindex | 새로운 인덱스를 만들고 데이터를 다시 색인 |

각 방법에는 샤드 수의 배수 관계, 인덱스 상태, 저장 공간 등의 제약이 존재할 수 있습니다.

특히 Reindex는 새로운 Mapping과 Shard 수를 적용하는 데 유용하지만 데이터 복사 비용이 발생합니다.

#### 2. Dynamic Index Settings

Dynamic Index Settings는 인덱스가 열려 있는 상태에서도 변경할 수 있는 설정입니다.

대표적으로 다음과 같은 항목이 있습니다.

| 설정 | 설명 |
|---|---|
| number_of_replicas | Primary Shard당 Replica 수 |
| refresh_interval | 검색 가능 상태로 갱신하는 주기 |
| routing.allocation.enable | 인덱스 수준의 샤드 할당 제어 |
| routing.rebalance.enable | 인덱스 수준의 샤드 재분배 제어 |

##### number_of_replicas

Replica 수는 운영 중에도 변경할 수 있습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```json
PUT orders/_settings
{
  "index": {
    "number_of_replicas": 2
  }
}
```

이 요청은 `orders` 인덱스의 Replica 수를 Primary당 2개로 변경합니다.

만약 Primary Shard가 3개라면 전체 샤드 복사본 수는 다음과 같습니다.

```text
3 × (1 + 2) = 9개
```

하지만 Replica 수를 증가시키려면 이를 배치할 수 있는 노드가 충분해야 합니다.

예를 들어 데이터 노드가 하나뿐인 환경에서는 Replica Shard를 다른 노드에 할당할 수 없습니다.

따라서 Replica를 설정했다고 해서 실제 복제본이 정상적으로 생성되었다고 판단해서는 안 됩니다.

반드시 Cluster Health와 Shard 상태를 확인해야 합니다.

##### refresh_interval

Refresh Interval은 새롭게 색인된 데이터를 검색에서 볼 수 있도록 갱신하는 주기를 제어합니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```json
PUT orders/_settings
{
  "index": {
    "refresh_interval": "5s"
  }
}
```

이 설정은 인덱스의 Refresh Interval을 5초로 지정합니다.

여기서 Refresh는 데이터의 디스크 영속성을 보장하기 위한 Commit과 동일한 개념이 아닙니다.

Refresh는 새로운 데이터를 검색 가능하게 만드는 작업입니다.

따라서 Refresh Interval을 짧게 설정하면 새 데이터를 검색에서 더 빠르게 확인할 수 있지만, Refresh 작업의 비용도 증가할 수 있습니다.

반대로 Refresh Interval을 길게 설정하면 색인 처리 부담을 줄일 수 있는 상황이 있지만 검색 결과에 새 데이터가 반영되는 시점은 늦어질 수 있습니다.

실시간에 가까운 검색이 필요한 서비스인지, 대량의 배치 색인이 중심인 서비스인지에 따라 적절한 값을 선택해야 합니다.

##### routing.allocation.enable

인덱스 단위의 샤드 할당을 제어합니다.

```json
PUT orders/_settings
{
  "index": {
    "routing.allocation.enable": "all"
  }
}
```

이는 클러스터 전체 설정인 `cluster.routing.allocation.enable`과 구분해야 합니다.

클러스터 설정은 전체 클러스터에 영향을 주며, 인덱스 설정은 특정 인덱스를 대상으로 적용됩니다.

##### routing.rebalance.enable

인덱스 단위의 샤드 재분배를 제어합니다.

```json
PUT orders/_settings
{
  "index": {
    "routing.rebalance.enable": "all"
  }
}
```

이 설정은 해당 인덱스의 샤드 재분배 허용 여부를 제어합니다.

다만 샤드 할당과 재분배는 서로 다른 개념입니다.

Allocation은 샤드를 노드에 할당하는 것이고, Rebalancing은 이미 할당된 샤드를 이동하여 균형을 조정하는 것입니다.

---

### Mapping

#### 1. Mapping이란?

Mapping은 Elasticsearch에 저장되는 Document의 필드와 자료형을 정의하는 구조입니다.

관계형 데이터베이스의 테이블 스키마와 유사한 역할을 하지만 완전히 동일한 개념은 아닙니다.

Elasticsearch는 필드의 자료형에 따라 검색과 색인 방식을 다르게 처리합니다.

예를 들어 다음과 같은 로그 데이터가 있다고 가정하겠습니다.

```json
{
  "@timestamp": "2026-12-01T09:00:00+09:00",
  "service": "payment-api",
  "status_code": 500,
  "response_time_ms": 1200,
  "message": "Payment processing failed"
}
```

각 필드를 다음과 같이 정의할 수 있습니다.

| 필드 | Mapping 타입 | 이유 |
|---|---|---|
| @timestamp | date | 시간 범위 검색 |
| service | keyword | 정확한 값 검색 및 집계 |
| status_code | integer | 숫자 조건 검색 |
| response_time_ms | integer | 응답 시간 집계 |
| message | text | 전문 검색 |

Mapping은 단순히 데이터를 저장할 때의 자료형만 결정하는 것이 아닙니다.

검색, 정렬, 집계 등 데이터를 활용하는 방식에도 영향을 줍니다.

#### 2. Dynamic Mapping

Dynamic Mapping은 Elasticsearch가 입력된 문서를 분석하여 필드의 자료형을 자동으로 결정하는 기능입니다.

예를 들어 다음 문서를 저장한다고 가정하겠습니다.

```json
POST dynamic-test/_doc
{
  "name": "Yun",
  "age": 32,
  "active": true
}
```

명시적인 Mapping이 없다면 Elasticsearch는 입력 데이터를 기반으로 자료형을 추론할 수 있습니다.

일반적으로 다음과 같은 형태로 Mapping이 생성될 수 있습니다.

| 필드 | 예상 타입 |
|---|---|
| name | text와 keyword 하위 필드 |
| age | long |
| active | boolean |

Dynamic Mapping은 빠르게 데이터를 저장해야 하는 개발 환경에서 편리합니다.

하지만 운영 환경에서는 주의가 필요합니다.

예를 들어 처음 입력된 데이터에서 숫자여야 할 필드가 문자열로 전달되면 의도와 다른 Mapping이 생성될 수 있습니다.

또한 서로 다른 형식의 로그가 같은 인덱스로 유입되면 필드 타입 충돌이 발생할 수 있습니다.

#### 3. Explicit Mapping

Explicit Mapping은 필드의 자료형을 미리 정의하는 방식입니다.

운영 환경에서는 중요한 필드의 타입을 명시적으로 정의하는 것이 좋습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```json
PUT payment-logs
{
  "mappings": {
    "properties": {
      "@timestamp": {
        "type": "date"
      },
      "service": {
        "type": "keyword"
      },
      "status_code": {
        "type": "integer"
      },
      "response_time_ms": {
        "type": "integer"
      },
      "message": {
        "type": "text"
      }
    }
  }
}
```

이렇게 하면 Elasticsearch는 정의된 Mapping을 기준으로 데이터를 색인합니다.

##### Dynamic Mapping과 Explicit Mapping 비교

| 구분 | Dynamic Mapping | Explicit Mapping |
|---|---|---|
| 필드 정의 | 자동 추론 | 개발자가 정의 |
| 초기 개발 | 편리함 | 사전 설계 필요 |
| 타입 일관성 | 입력 데이터에 영향받음 | 명시적으로 관리 |
| 운영 안정성 | 예기치 않은 타입 생성 가능 | 의도한 타입 유지에 유리 |
| 적합한 환경 | 초기 개발 및 데이터 탐색 | 운영 시스템 |

다만 Explicit Mapping을 사용한다고 해서 정의되지 않은 모든 필드가 자동으로 거부되는 것은 아닙니다.

`dynamic` 설정에 따라 새로운 필드가 추가될 수 있습니다.

새로운 필드를 허용할 것인지, 무시할 것인지, 거부할 것인지 운영 요구사항에 맞게 결정해야 합니다.

#### 4. text와 keyword의 차이

Elasticsearch에서 문자열 데이터를 저장할 때 가장 많이 사용하는 타입은 `text`와 `keyword`입니다.

두 타입은 검색 목적이 다릅니다.

| 구분 | text | keyword |
|---|---|---|
| 주요 목적 | 전문 검색 | 정확한 값 검색 |
| 분석기 적용 | 일반적으로 적용 | 일반적으로 분석하지 않음 |
| 대표 데이터 | 로그 메시지, 설명 | 서비스명, 상태, 코드 |
| 집계 | 일반적인 직접 집계에 부적합 | Terms Aggregation 등에 적합 |
| 정렬 | 일반적인 직접 정렬에 부적합 | 정렬에 적합 |

예를 들어 서비스 이름이 `payment-api`라면 `keyword` 타입이 적절할 수 있습니다.

반면 로그 메시지가 `Payment processing failed`라면 `text` 타입을 사용하여 단어 단위 검색을 수행할 수 있습니다.

하나의 필드를 전문 검색과 정확한 값 검색 모두에 사용해야 한다면 Multi-field를 구성할 수 있습니다.

```json
{
  "message": {
    "type": "text",
    "fields": {
      "keyword": {
        "type": "keyword",
        "ignore_above": 256
      }
    }
  }
}
```

이렇게 하면 `message`는 전문 검색에 사용하고, `message.keyword`는 정확한 값 검색과 집계 등에 활용할 수 있습니다.

단, `ignore_above` 제한보다 긴 값은 해당 keyword 하위 필드에 색인되지 않을 수 있습니다.

#### 5. Mapping Type의 제거

과거 Elasticsearch에서는 하나의 인덱스 내부에 여러 Mapping Type을 정의할 수 있었습니다.

예를 들어 `log`라는 Mapping Type을 사용하는 방식입니다.

```text
Index
└── Mapping Type: log
    └── properties
```

그러나 Elasticsearch 6.x부터 Mapping Type 제거가 단계적으로 진행되었고, Elasticsearch 8.0부터 Mapping Type은 더 이상 지원되지 않습니다.

현재는 다음과 같이 Type 없이 필드를 정의합니다.

```text
Index
└── mappings
    └── properties
```

따라서 기존 예제에서 다음과 같이 작성된 구조는 현재 방식으로 변경해야 합니다.

```json
{
  "mappings": {
    "log": {
      "properties": {}
    }
  }
}
```

현재 방식은 다음과 같습니다.

```json
{
  "mappings": {
    "properties": {}
  }
}
```

이 차이는 기존 Elasticsearch 설정을 현재 버전으로 이전할 때 반드시 확인해야 하는 부분입니다.

---

### Index Template

#### 1. Index Template이란?

Index Template은 새로운 인덱스가 생성될 때 적용할 설정과 Mapping을 미리 정의하는 기능입니다.

예를 들어 애플리케이션 로그를 날짜별로 분리하여 저장한다고 가정하겠습니다.

```text
httpd-access-2026.12.01
httpd-access-2026.12.02
httpd-access-2026.12.03
```

각 인덱스를 생성할 때마다 동일한 Mapping과 Settings를 직접 작성한다면 반복적인 작업이 발생합니다.

또한 인덱스를 생성하는 과정에서 설정이 누락될 수도 있습니다.

이러한 문제를 해결하기 위해 Index Template을 사용할 수 있습니다.

예를 들어 다음과 같은 패턴을 지정합니다.

```text
httpd-access-*
```

이 패턴에 일치하는 새로운 인덱스가 생성되면 Template에 정의된 설정과 Mapping을 적용할 수 있습니다.

#### 2. Index Template의 주요 설정

| 항목 | 설명 |
|---|---|
| index_patterns | 템플릿을 적용할 인덱스 이름 패턴 |
| template.settings | 인덱스 설정 |
| template.mappings | 필드 Mapping |
| template.aliases | 인덱스 별칭 |
| priority | 여러 템플릿이 일치할 때 우선순위 |
| composed_of | 적용할 Component Template 목록 |

현재 Elasticsearch는 Composable Index Template을 지원합니다.

기존의 Legacy Template과 비교하면 다음과 같은 차이가 있습니다.

| 구분 | Legacy Template | Composable Index Template |
|---|---|---|
| API | `_template` | `_index_template` |
| 우선순위 | order | priority |
| 구성 방식 | 단일 템플릿 중심 | Component Template 조합 가능 |
| 중복 패턴 처리 | 레거시 템플릿 병합 | 가장 높은 priority의 인덱스 템플릿 선택 |
| 신규 개발 | 권장되지 않음 | 권장 |

여기서 중요한 점은 **현재 Composable Index Template에서는 여러 템플릿이 일치하더라도 가장 높은 우선순위의 인덱스 템플릿을 선택한다는 사실**입니다.

과거 Legacy Template의 `order` 기반 병합 동작과 구분해야 합니다.

또한 선택된 Composable Index Template에 여러 Component Template이 포함되어 있다면 해당 구성 요소들이 정해진 순서에 따라 병합됩니다.

---

### 예제

이번에는 `httpd-access-*` 패턴에 적용할 Index Template을 생성해 보겠습니다.

기존의 Legacy Template 구조에서 사용하던 필드는 다음과 같습니다.

| 필드 | 기존 자료형 |
|---|---|
| ip | text |
| host | keyword |
| uri | text |
| datetime | date |
| @timestamp | date |

현재 Elasticsearch에서는 다음과 같이 개선할 수 있습니다.

특히 IP 주소는 `text` 대신 `ip` 타입을 사용하면 IP 주소에 적합한 검색을 수행할 수 있습니다.

#### 1. Index Template 생성

Kibana Dev Tools Console에서 다음 요청을 실행합니다.

```json
PUT _index_template/httpd-access-log
{
  "index_patterns": [
    "httpd-access-*"
  ],
  "priority": 250,
  "template": {
    "settings": {
      "number_of_shards": 1,
      "number_of_replicas": 1,
      "refresh_interval": "5s"
    },
    "mappings": {
      "properties": {
        "ip": {
          "type": "ip"
        },
        "host": {
          "type": "keyword"
        },
        "uri": {
          "type": "text",
          "fields": {
            "keyword": {
              "type": "keyword",
              "ignore_above": 256
            }
          }
        },
        "datetime": {
          "type": "date"
        },
        "@timestamp": {
          "type": "date"
        },
        "status": {
          "type": "integer"
        },
        "response_time_ms": {
          "type": "integer"
        }
      }
    }
  }
}
```

이 설정은 다음과 같은 역할을 수행합니다.

| 설정 | 의미 |
|---|---|
| index_patterns | `httpd-access-*` 패턴에 적용 |
| priority | 템플릿 우선순위 |
| number_of_shards | Primary Shard 1개 |
| number_of_replicas | Primary당 Replica 1개 |
| refresh_interval | Refresh Interval 5초 |
| ip | IP 주소 검색 |
| host | 정확한 호스트명 검색 |
| uri | 전문 검색 및 정확한 값 검색 |
| datetime | 날짜 및 시간 검색 |
| @timestamp | 이벤트 시간 관리 |
| status | HTTP 상태 코드 |
| response_time_ms | 응답 시간 |

위 예제는 복제본을 배치할 수 있는 데이터 노드가 2개 이상인 환경을 가정합니다.

단일 데이터 노드 테스트 환경에서는 Replica Shard가 할당되지 않아 Yellow 상태가 발생할 수 있습니다.

따라서 테스트 환경의 노드 구성에 맞게 Replica 수를 조정해야 합니다.

#### 2. Template 생성 결과 확인

생성한 Template을 조회합니다.

```http
GET _index_template/httpd-access-log
```

정상적으로 생성되었다면 Template의 이름과 Index Pattern, Settings, Mapping 등을 확인할 수 있습니다.

#### 3. Template 적용 결과 시뮬레이션

실제 인덱스를 생성하기 전에 어떤 설정이 적용될지 확인할 수 있습니다.

```http
POST _index_template/_simulate_index/httpd-access-2026.12.01
```

이 API는 지정한 이름의 인덱스를 생성한다고 가정하고 적용될 Template의 결과를 확인합니다.

실제 인덱스를 생성하지 않으므로 Template의 적용 결과를 사전에 검증하는 데 유용합니다.

특히 여러 Index Template이나 Component Template이 존재하는 환경에서는 예상하지 못한 설정 충돌을 방지하는 데 도움이 됩니다.

#### 4. 인덱스 생성

이제 실제 인덱스를 생성하겠습니다.

```http
PUT httpd-access-2026.12.01
```

인덱스 이름이 `httpd-access-*` 패턴에 일치하므로 해당 Index Template이 적용됩니다.

#### 5. 인덱스 설정 확인

인덱스 생성 후 Settings를 확인합니다.

```http
GET httpd-access-2026.12.01/_settings
```

확인할 주요 항목은 다음과 같습니다.

```json
{
  "index": {
    "number_of_shards": "1",
    "number_of_replicas": "1",
    "refresh_interval": "5s"
  }
}
```

위 JSON은 주요 설정을 발췌한 예시입니다.

실제 응답에는 인덱스 이름과 다양한 설정이 추가로 포함됩니다.

#### 6. Mapping 확인

```http
GET httpd-access-2026.12.01/_mapping
```

이 요청을 통해 Template에서 정의한 Mapping이 실제 인덱스에 적용되었는지 확인할 수 있습니다.

#### 7. 문서 저장

다음과 같은 HTTP 접근 로그를 저장해 보겠습니다.

```json
POST httpd-access-2026.12.01/_doc?refresh=wait_for
{
  "@timestamp": "2026-12-01T09:15:00+09:00",
  "datetime": "2026-12-01T09:15:00+09:00",
  "ip": "192.0.2.10",
  "host": "api.example.com",
  "uri": "/orders/123",
  "status": 200,
  "response_time_ms": 185
}
```

이 요청은 HTTP 접근 로그 문서 하나를 저장합니다.

`refresh=wait_for`는 해당 변경 사항이 Refresh를 통해 검색 가능해질 때까지 요청이 대기하도록 하는 옵션입니다.

문서가 성공적으로 저장되었다고 해서 항상 즉시 일반 검색 결과에 나타나는 것은 아니므로, 예제에서는 검색 결과를 확인하기 쉽도록 `refresh=wait_for`를 사용했습니다.

실제 운영 환경에서는 색인 처리 성능과 검색 반영 지연을 고려하여 적절하게 사용해야 합니다.

#### 8. 문서 조회

저장된 데이터를 검색합니다.

```json
GET httpd-access-2026.12.01/_search
{
  "query": {
    "term": {
      "host": "api.example.com"
    }
  }
}
```

`host` 필드는 `keyword` 타입이므로 정확한 값으로 검색할 수 있습니다.

또한 응답 시간이 100ms 이상인 문서를 검색하려면 다음과 같이 작성합니다.

```json
GET httpd-access-2026.12.01/_search
{
  "query": {
    "range": {
      "response_time_ms": {
        "gte": 100
      }
    }
  }
}
```

이렇게 하면 Mapping에 정의된 숫자 타입을 활용하여 범위 검색을 수행할 수 있습니다.

---

### Component Template

#### 1. Component Template이란?

Component Template은 여러 Index Template에서 공통으로 사용할 설정과 Mapping을 분리하여 관리하기 위한 구성 요소입니다.

예를 들어 여러 로그 인덱스에서 공통으로 사용하는 필드가 있다고 가정하겠습니다.

```text
@timestamp
service
environment
host
```

각 Index Template에 이러한 Mapping을 반복 작성하면 관리 부담이 발생합니다.

Component Template을 활용하면 공통 Mapping을 별도로 정의하고 여러 Index Template에서 재사용할 수 있습니다.

#### 2. Component Template 생성

다음과 같이 공통 Mapping을 정의할 수 있습니다.

```json
PUT _component_template/common-log-fields
{
  "template": {
    "mappings": {
      "properties": {
        "@timestamp": {
          "type": "date"
        },
        "service": {
          "type": "keyword"
        },
        "environment": {
          "type": "keyword"
        },
        "host": {
          "type": "keyword"
        }
      }
    }
  }
}
```

#### 3. Index Template에서 재사용

이제 다음과 같이 Component Template을 참조할 수 있습니다.

```json
PUT _index_template/application-logs
{
  "index_patterns": [
    "application-logs-*"
  ],
  "priority": 250,
  "composed_of": [
    "common-log-fields"
  ],
  "template": {
    "settings": {
      "number_of_shards": 1,
      "number_of_replicas": 1
    },
    "mappings": {
      "properties": {
        "message": {
          "type": "text"
        },
        "status_code": {
          "type": "integer"
        }
      }
    }
  }
}
```

이 구조에서는 `common-log-fields`에 정의된 공통 필드와 Index Template에 직접 정의된 필드를 함께 사용할 수 있습니다.

이를 구조로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Component Template"]
    A --> B["Common Fields"]

    C["Index Template"]
    C --> D["Index Settings"]
    C --> E["Additional Mappings"]

    B --> F["최종 인덱스 설정"]
    D --> F
    E --> F

    F --> G["New Elasticsearch Index"]
```

Component Template은 단독으로 인덱스에 적용되지 않습니다.

Index Template에서 참조해야 실제 인덱스 생성 과정에 반영됩니다.

---

### 실무에서의 활용

Elasticsearch 클러스터 운영에서는 샤드와 인덱스 구조를 이해하는 것만큼 실제 장애 상황에 적용할 수 있는 운영 기준을 마련하는 것이 중요합니다.

다음은 실무에서 활용할 수 있는 대표적인 사례입니다.

#### 1. 운영체제 패치를 위한 Rolling Restart

Elasticsearch 노드에 운영체제 보안 패치를 적용해야 한다면 Rolling Restart를 활용할 수 있습니다.

작업 전 클러스터 상태와 Replica 배치 상태를 확인하고, 필요에 따라 Replica Shard 할당을 일시적으로 제한합니다.

이후 노드를 하나씩 중단하고 패치를 적용한 뒤 클러스터에 정상적으로 복귀했는지 확인합니다.

중요한 것은 작업이 끝났다는 이유만으로 다음 노드를 즉시 재시작하는 것이 아닙니다.

샤드 복구 상태와 클러스터의 안정성을 확인한 후 다음 노드로 진행해야 합니다.

#### 2. Elasticsearch 버전 업그레이드

Elasticsearch 버전 업그레이드에서도 Rolling Restart를 활용할 수 있습니다.

하지만 모든 버전 사이에서 Rolling Upgrade가 가능한 것은 아닙니다.

지원되는 업그레이드 경로와 노드 역할별 재시작 순서를 확인해야 합니다.

또한 업그레이드 전에는 Snapshot을 확보하고, Mapping 및 API의 호환성 문제를 점검해야 합니다.

특히 오래된 Elasticsearch에서 사용하던 Mapping Type이나 Legacy Template이 현재 버전에서 호환되지 않는 경우가 있으므로 사전 검증이 중요합니다.

#### 3. 노드 추가 이후 Shard Rebalancing 확인

데이터 증가로 새로운 노드를 추가했다면 Elasticsearch가 샤드를 어떻게 재배치하는지 확인해야 합니다.

`_cat/allocation`과 `_cat/shards` API를 활용하여 노드별 샤드 수와 디스크 사용량을 비교할 수 있습니다.

새로운 노드를 추가했다고 해서 모든 샤드가 즉시 균등하게 이동하는 것은 아닙니다.

샤드 크기와 이동 비용, 노드별 제약 조건을 고려하여 점진적으로 배치될 수 있습니다.

따라서 수동으로 샤드를 강제 이동하기 전에 자동 Rebalancing이 정상적으로 동작하는지 확인하는 것이 좋습니다.

#### 4. Disk Watermark로 인한 쓰기 장애 대응

디스크 사용량이 Flood Stage에 도달하면 관련 인덱스에 쓰기 차단이 발생할 수 있습니다.

이때 단순히 쓰기 차단 설정을 제거하는 것만으로 문제를 해결하려고 하면 동일한 장애가 반복될 수 있습니다.

먼저 디스크 사용량이 증가한 원인을 확인해야 합니다.

필요하다면 디스크 용량을 확장하거나 보관 기간이 지난 데이터를 정리하고, 샤드 배치와 데이터 수명주기 정책을 점검해야 합니다.

#### 5. Primary Shard 수의 적절한 설계

Primary Shard 수는 인덱스 생성 시 결정해야 하는 중요한 설정입니다.

샤드가 너무 적으면 대량의 데이터를 분산 처리하는 데 한계가 발생할 수 있습니다.

반대로 샤드가 지나치게 많으면 관리 비용과 메모리 사용량이 증가할 수 있습니다.

따라서 데이터 증가량, 보관 기간, 검색 처리량, 샤드 크기 등을 고려하여 적절한 수를 결정해야 합니다.

단순히 데이터 노드 수와 Primary Shard 수를 동일하게 맞추는 것이 항상 최적의 선택은 아닙니다.

#### 6. Replica 수를 통한 가용성 확보

Replica Shard는 노드 장애가 발생했을 때 데이터 가용성을 유지하는 데 도움이 됩니다.

하지만 Replica 수를 증가시키면 저장 공간과 복제 작업에 필요한 리소스도 증가합니다.

따라서 서비스의 중요도와 장애 대응 목표에 맞게 Replica 수를 결정하는 것이 좋습니다.

또한 Replica 수만 늘리는 것이 아니라 실제 서로 다른 노드와 장애 영역에 복제본이 분산되는지도 확인해야 합니다.

#### 7. 검색 성능을 고려한 Mapping 설계

Elasticsearch의 검색 성능은 Mapping 설계의 영향을 받습니다.

예를 들어 정확한 값으로 검색하는 서비스 이름이나 상태 코드를 `text`로 저장하면 불필요한 분석 과정이 발생하거나 집계에 적합하지 않은 구조가 될 수 있습니다.

반면 로그 메시지처럼 단어 단위 검색이 필요한 필드를 `keyword`로만 저장하면 원하는 검색 기능을 구현하기 어려울 수 있습니다.

따라서 데이터의 사용 목적에 맞게 Mapping을 선택해야 합니다.

#### 8. Dynamic Mapping으로 인한 타입 충돌 방지

서로 다른 애플리케이션에서 동일한 필드 이름을 다른 자료형으로 전달하면 Mapping 충돌이 발생할 수 있습니다.

예를 들어 한 서비스는 `status_code`를 숫자로 전달하고 다른 서비스는 문자열로 전달하는 경우입니다.

이러한 문제를 줄이려면 서비스 간 공통 필드 규칙을 정하고 중요한 필드의 자료형을 명시적으로 관리하는 것이 좋습니다.

또한 Elasticsearch에 데이터를 저장하기 전에 로그를 표준화하는 과정도 고려할 수 있습니다.

#### 9. Index Template을 이용한 인덱스 설정 표준화

여러 인덱스를 생성하는 시스템에서는 Index Template을 활용하여 공통 설정을 관리할 수 있습니다.

예를 들어 애플리케이션 로그, 결제 로그, 배치 로그 등 데이터 종류별로 Template을 구분할 수 있습니다.

각 Template에는 데이터 특성에 맞는 Mapping과 Shard 수, Replica 수 등을 설정할 수 있습니다.

이렇게 하면 새로운 인덱스를 생성할 때 설정이 누락되는 문제를 줄일 수 있습니다.

#### 10. Component Template을 통한 공통 Mapping 관리

여러 서비스에서 공통으로 사용하는 필드는 Component Template으로 분리할 수 있습니다.

예를 들어 `@timestamp`, `service`, `environment` 등의 필드를 공통으로 정의할 수 있습니다.

서비스별 Index Template은 이러한 공통 필드를 재사용하고, 추가로 필요한 필드만 정의하도록 구성할 수 있습니다.

이러한 방식은 로그 스키마를 일관되게 관리하는 데 도움이 됩니다.

#### 11. 로그 데이터 수명주기 관리

애플리케이션 로그는 시간이 지날수록 지속적으로 증가합니다.

따라서 모든 데이터를 무기한 보관하면 저장 비용과 관리 부담이 증가할 수 있습니다.

Elasticsearch의 Index Lifecycle Management나 Data Stream Lifecycle을 활용하면 데이터 특성에 따라 보관과 삭제 정책을 구성할 수 있습니다.

예를 들어 최근 로그는 빠른 검색이 가능한 저장소에 유지하고, 오래된 데이터는 비용 효율적인 계층으로 이동하거나 보관 기간에 따라 삭제할 수 있습니다.

다만 실제 사용 가능한 기능과 정책은 Elasticsearch의 버전과 배포 환경에 따라 달라질 수 있습니다.

#### 12. 운영 클러스터의 샤드 상태 모니터링

클러스터 운영에서는 현재 샤드가 정상적으로 할당되어 있는지 지속적으로 확인하는 것이 중요합니다.

특히 다음과 같은 지표를 모니터링하는 것이 좋습니다.

| 지표 | 확인 목적 |
|---|---|
| Cluster Health | 전체 클러스터 상태 |
| Unassigned Shards | 미할당 샤드 발생 여부 |
| Relocating Shards | 샤드 이동 진행 상태 |
| Initializing Shards | 복구 및 초기화 진행 상태 |
| Disk Usage | 저장 공간 부족 위험 |
| JVM Heap | 메모리 사용량 |
| Search Latency | 검색 성능 변화 |
| Indexing Rate | 데이터 색인 처리량 |

이러한 지표를 Kibana의 Stack Monitoring과 연결하면 클러스터 상태를 지속적으로 확인할 수 있습니다.

또한 Alerting을 통해 특정 조건이 충족되었을 때 운영 담당자에게 알림을 전달하도록 구성할 수 있습니다.

---

### 정리

Elasticsearch는 여러 노드에 데이터를 분산 저장하고 검색 요청을 병렬로 처리할 수 있는 분산 검색 엔진입니다.

이러한 구조를 안정적으로 운영하려면 Index, Shard, Replica, Segment의 관계를 이해해야 합니다.

또한 노드가 추가되거나 제거될 때 Elasticsearch가 샤드를 어떻게 할당하고 복구하는지도 알아야 합니다.

Rolling Restart는 노드를 순차적으로 재시작하여 전체 클러스터의 중단을 줄이는 운영 방식입니다.

이 과정에서 불필요한 Replica Shard 복구를 줄이기 위해 `cluster.routing.allocation.enable` 설정을 활용할 수 있습니다.

현재 공식 절차에서는 일반적으로 `primaries`를 사용하여 Replica Shard의 할당을 일시적으로 제한합니다.

Shard Allocation과 Rebalancing은 클러스터의 데이터를 적절한 노드에 분산하기 위한 기능입니다.

이때 Elasticsearch는 단순한 샤드 개수뿐 아니라 디스크 사용량과 리소스 상태, 샤드 배치 제약 등을 함께 고려합니다.

Index Settings는 인덱스의 동작 방식을 정의하며, Static Settings와 Dynamic Settings로 구분됩니다.

특히 Primary Shard 수는 인덱스 생성 시 결정해야 하며, Replica Shard 수는 운영 중에도 변경할 수 있습니다.

Mapping은 문서의 필드와 자료형을 정의합니다.

운영 환경에서는 중요한 필드의 자료형을 명시적으로 관리하여 검색과 집계 목적에 맞는 구조를 구성하는 것이 좋습니다.

Index Template은 새로운 인덱스 생성 시 적용할 설정과 Mapping을 미리 정의하는 기능입니다.

현재 Elasticsearch에서는 Composable Index Template을 사용하며, Component Template을 조합하여 공통 설정을 재사용할 수 있습니다.

주요 내용을 정리하면 다음과 같습니다.

| 기능 | 핵심 역할 |
|---|---|
| Rolling Restart | 클러스터의 순차적 유지보수 |
| Shard Allocation | 샤드의 노드 배치 |
| Shard Rebalancing | 샤드 배치 균형 조정 |
| Primary Shard | 인덱스 데이터 분할 및 저장 |
| Replica Shard | 데이터 복제 및 가용성 확보 |
| Lucene Segment | 검색 가능한 내부 데이터 구조 |
| Disk Watermark | 디스크 공간 부족 위험 제어 |
| Static Index Settings | 생성 시 결정되는 인덱스 설정 |
| Dynamic Index Settings | 운영 중 변경 가능한 설정 |
| Mapping | 필드 자료형과 검색 구조 정의 |
| Index Template | 인덱스 생성 설정 표준화 |
| Component Template | 공통 설정과 Mapping 재사용 |

Elasticsearch의 클러스터 운영에서 중요한 것은 단순히 정상 상태를 유지하는 것만이 아닙니다.

장애가 발생했을 때 어떤 복구 작업이 수행되는지 이해하고, 불필요한 리소스 사용을 줄이며, 서비스의 데이터 특성에 맞는 저장 구조를 설계해야 합니다.

특히 샤드의 개수와 배치 구조, Mapping과 Template 설정은 검색 성능과 운영 안정성에 직접적인 영향을 줄 수 있습니다.

따라서 Elasticsearch를 운영할 때는 인덱스 생성 단계부터 데이터 증가량과 검색 패턴, 복제 정책, 장애 복구 전략까지 함께 고려하는 것이 중요합니다.

**Elasticsearch의 안정적인 운영은 단순한 노드 관리가 아니라, 데이터의 저장 구조와 분산 처리 메커니즘을 이해하고 이를 운영 환경에 맞게 제어하는 과정입니다.**

#### 한 줄 요약

**Elasticsearch 클러스터 운영의 핵심은 Rolling Restart와 Shard Allocation을 통해 데이터 가용성을 유지하고, 적절한 Index Settings·Mapping·Template 설계로 검색 성능과 운영 안정성을 확보하는 것입니다.**

#### 참고 문서

아래 공식 문서를 기준으로 현재 Elasticsearch의 동작과 설정 방식을 확인할 수 있습니다.

- Elastic 공식 문서 - Full Cluster Restart and Rolling Restart
- Elastic 공식 문서 - Cluster-level Shard Allocation
- Elastic 공식 문서 - Index Settings
- Elastic 공식 문서 - Shard Allocation and Relocation
- Elastic 공식 문서 - Index Templates
- Elastic 공식 문서 - Mapping
- Elastic 공식 문서 - Removal of Mapping Types
- Elastic 공식 문서 - Index Template Simulation
