---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 이삭의 사용자 몰래 배포하기 - 무중단 배포
date: '2026-12-14 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 이삭의 사용자 몰래 배포하기 - 무중단 배포
[https://youtu.be/NdE0cLNoX4k?si=aPBMQ72NfuIwwZnG](https://youtu.be/NdE0cLNoX4k?si=aPBMQ72NfuIwwZnG)

# 이삭의 사용자 몰래 배포하기 - 무중단 배포
* toc
{:toc}

---


### 무중단 배포 완벽 이해 - Blue-Green, Rolling, Canary와 Spring Boot·Kubernetes 실전 적용

백엔드 애플리케이션을 개발하다 보면 새로운 기능을 구현하거나 버그를 수정한 뒤 서버를 배포해야 합니다.

예를 들어 Spring Boot 기반 쇼핑 서비스를 운영하고 있다고 가정하겠습니다.

사용자는 상품을 조회하고, 장바구니에 상품을 추가하고, 주문을 생성할 수 있습니다.

그런데 개발자가 주문 기능의 버그를 수정하고 새로운 버전을 배포하려고 합니다.

일반적으로 다음과 같은 과정을 떠올릴 수 있습니다.

```text
기존 애플리케이션 종료
          |
          v
새로운 애플리케이션 배포
          |
          v
Spring Boot 실행
          |
          v
애플리케이션 초기화
          |
          v
새로운 요청 처리
```

이 과정은 개발자 입장에서는 자연스럽습니다.

기존 애플리케이션을 종료하고 새로운 버전을 실행하면 되기 때문입니다.

하지만 사용자 입장에서는 어떨까요?

사용자가 장바구니에서 주문 버튼을 누르는 순간 서버가 종료되었다고 가정하겠습니다.

```text
사용자
   |
   | 주문 생성 요청
   v
로드밸런서
   |
   v
Spring Boot
   |
   X 애플리케이션 종료
   |
   v
주문 요청 실패
```

개발자에게는 단 몇 초의 배포 시간일 수 있습니다.

하지만 사용자에게는 주문을 완료하지 못하는 시간이 됩니다.

특히 주문, 결제, 예약, 쿠폰 발급처럼 사용자의 행동이 중요한 시스템에서는 이러한 문제가 직접적인 서비스 품질 저하로 이어질 수 있습니다.

여기서 중요한 질문이 생깁니다.

**새로운 버전을 배포하는 동안에도 사용자가 서비스를 계속 이용할 수는 없을까요?**

이 문제를 해결하기 위한 접근 방식이 **무중단 배포(Zero-Downtime Deployment)**입니다.

무중단 배포의 핵심은 간단합니다.

**기존 서버를 종료하기 전에 새로운 서버를 준비하고, 새로운 서버가 정상적으로 요청을 처리할 수 있을 때 트래픽을 전환하는 것입니다.**

하지만 실제 구현에서는 생각보다 많은 요소를 고려해야 합니다.

- 새로운 서버가 실행되었다는 사실만으로 요청을 처리할 준비가 끝났다고 볼 수 있을까요?
- 기존 서버가 이미 처리하고 있는 요청은 어떻게 해야 할까요?
- 새로운 서버와 기존 서버가 동시에 실행된다면 데이터베이스는 어떻게 관리해야 할까요?
- 새로운 버전에서 장애가 발생하면 이전 버전으로 되돌릴 수 있을까요?
- 모든 요청을 한 번에 전환하는 것과 일부 요청만 전환하는 것 중 어떤 방식이 좋을까요?

이러한 질문을 중심으로 무중단 배포의 원리부터 실제 운영 환경에서의 구현 방법까지 살펴보겠습니다.

---

### 개념

#### 무중단 배포(Zero-Downtime Deployment)란?

무중단 배포는 애플리케이션을 새로운 버전으로 변경하는 과정에서 사용자의 서비스 이용이 중단되지 않도록 하는 배포 방식입니다.

일반적인 배포 방식과 비교해 보겠습니다.

| 구분 | 일반적인 중단 배포 | 무중단 배포 |
|---|---|---|
| 기존 서버 종료 | 새 서버 실행 전에 종료할 수 있음 | 새 서버가 준비될 때까지 유지 |
| 새 서버 준비 | 기존 서버 종료 후 실행 | 기존 서버가 요청을 처리하는 동안 준비 |
| 사용자 요청 | 배포 중 실패할 수 있음 | 요청을 처리할 인스턴스를 유지 |
| 트래픽 전환 | 새 서버 실행 후 요청 재개 | 새 서버의 준비 상태 확인 후 전환 |
| 배포 실패 | 서비스 복구가 필요할 수 있음 | 기존 서버가 유지되어 있다면 전환 또는 롤백 가능 |
| 필요한 자원 | 상대적으로 적음 | 배포 과정에서 추가 자원 필요 |

여기서 한 가지 구분해야 할 점이 있습니다.

**무중단 배포가 모든 상황에서 HTTP 요청 실패 0건을 보장한다는 의미는 아닙니다.**

애플리케이션의 배포 전략이 적절하더라도 다음과 같은 문제가 발생할 수 있습니다.

```text
로드밸런서의 라우팅 정보 전파 지연

기존 서버의 처리 중인 요청 강제 종료

새 서버의 초기화 실패

데이터베이스 스키마 호환성 문제

외부 API 장애

기존 연결의 비정상적인 종료
```

따라서 무중단 배포는 단순히 서버를 두 대 실행하는 것이 아닙니다.

**배포 중에도 요청을 처리할 수 있는 상태를 유지하고, 전환 과정의 실패 가능성을 최소화하도록 설계하는 것**입니다.

---

### 왜 사용하는가?

#### 서비스는 배포 중에도 요청을 받기 때문이다

사용자는 개발자가 배포를 시작했다는 사실을 알지 못합니다.

쇼핑 서비스에서 사용자는 평소와 동일하게 상품을 조회하고 주문을 생성합니다.

다음과 같은 상황을 생각해 보겠습니다.

```text
10:00:00  사용자가 주문 버튼 클릭

10:00:01  기존 서버 종료

10:00:03  새로운 서버 실행 시작

10:00:08  Spring Boot 초기화 완료

10:00:09  사용자 요청 처리 가능
```

이 경우 기존 서버가 종료된 시점부터 새 서버가 준비될 때까지 요청을 처리하지 못하는 시간이 발생할 수 있습니다.

이러한 시간이 짧더라도 사용자의 요청이 해당 구간에 도착하면 문제가 발생합니다.

특히 결제나 주문 API에서는 단순한 실패보다 더 복잡한 문제가 발생할 수 있습니다.

예를 들어 다음 상황입니다.

```text
사용자
   |
   | 주문 생성 요청
   v
Spring Boot
   |
   | DB에 주문 저장
   v
Database
   |
   | Commit 완료
   v
Spring Boot
   |
   X 서버 종료
```

데이터베이스에는 주문이 생성되었습니다.

하지만 사용자에게 HTTP 응답을 반환하기 전에 서버가 종료되었습니다.

이 경우 사용자는 주문이 실패했다고 생각할 수 있습니다.

다시 주문 버튼을 누르면 중복 주문이 생성될 가능성도 있습니다.

따라서 무중단 배포는 서버 가용성뿐 아니라 요청 처리의 일관성과도 연결됩니다.

다만 무중단 배포만으로 중복 주문 문제가 해결되는 것은 아닙니다.

주문과 결제 같은 중요한 작업은 별도로 멱등성(Idempotency)과 중복 요청 방지 구조를 갖추어야 합니다.

---

### 무중단 배포의 기본 원리

무중단 배포를 이해하기 위해 먼저 가장 단순한 구조를 생각해 보겠습니다.

현재 기존 버전의 서버가 사용자 요청을 처리하고 있습니다.

```mermaid
flowchart LR
    U["사용자"]
    LB["Load Balancer"]
    OLD["Old Server<br/>v1"]

    U --> LB
    LB --> OLD
```

이 상태에서 새로운 버전인 v2를 배포하려고 합니다.

기존 서버를 바로 종료하지 않고 새로운 서버를 별도로 실행합니다.

```mermaid
flowchart LR
    U["사용자"]
    LB["Load Balancer"]

    OLD["Old Server<br/>v1 - 요청 처리 중"]
    NEW["New Server<br/>v2 - 준비 중"]

    U --> LB
    LB --> OLD

    LB -.->|"아직 요청 전달하지 않음"| NEW
```

새로운 서버는 실행 중이지만 아직 사용자 요청을 받지 않습니다.

이때 다음과 같은 작업을 수행할 수 있습니다.

```text
Spring Boot 실행

ApplicationContext 초기화

Bean 생성

DB Connection Pool 준비

필수 설정 확인

Health Check

주요 기능 검증
```

새로운 서버가 요청을 처리할 준비를 마쳤다면 로드밸런서의 요청 전달 대상을 변경합니다.

```mermaid
flowchart LR
    U["사용자"]
    LB["Load Balancer"]

    OLD["Old Server<br/>v1 - 기존 요청 처리"]
    NEW["New Server<br/>v2 - 새 요청 처리"]

    U --> LB

    LB -.->|"새 요청 전달 중단"| OLD
    LB -->|"새 요청 전달"| NEW
```

이제 새로운 요청은 v2 서버로 전달됩니다.

그런데 기존 서버를 바로 종료하면 안 됩니다.

기존 서버가 이미 받은 요청을 처리하고 있을 수 있기 때문입니다.

따라서 다음 순서가 필요합니다.

```text
1. 새 서버 실행

2. 새 서버 준비 상태 확인

3. 새 요청을 새 서버로 전달

4. 기존 서버에 새로운 요청 전달 중단

5. 기존 서버가 처리 중인 요청 완료

6. 기존 서버 종료
```

이것이 무중단 배포의 기본 원리입니다.

여기서 핵심은 세 가지입니다.

**새로운 서버를 먼저 준비해야 합니다.**

**준비가 끝난 서버에만 요청을 전달해야 합니다.**

**기존 서버는 처리 중인 요청을 마무리한 뒤 종료해야 합니다.**

이 원리를 어떻게 구현하는지에 따라 여러 배포 전략으로 나뉩니다.

---

### 무중단 배포의 대표적인 세 가지 전략

무중단 배포에는 여러 전략이 존재합니다.

대표적으로 다음 세 가지를 많이 사용합니다.

| 전략 | 핵심 개념 |
|---|---|
| Blue-Green Deployment | 기존 환경과 새로운 환경을 따로 준비한 뒤 트래픽 전환 |
| Rolling Deployment | 기존 서버를 일정 수량씩 순차적으로 교체 |
| Canary Deployment | 새로운 버전에 일부 트래픽을 먼저 전달하고 점진적으로 확대 |

세 전략은 모두 서비스 중단을 줄이기 위한 방법입니다.

하지만 새로운 버전을 적용하는 방식과 위험을 관리하는 방법이 다릅니다.

---

### Blue-Green Deployment

#### Blue-Green 배포란?

Blue-Green Deployment는 기존 환경과 새로운 환경을 별도로 준비한 뒤 요청을 전달할 대상을 전환하는 전략입니다.

일반적으로 두 환경을 다음과 같이 구분합니다.

| 환경 | 의미 |
|---|---|
| Blue | 현재 사용자 요청을 처리하는 기존 환경 |
| Green | 새로운 버전을 배포하고 검증할 환경 |

예를 들어 현재 v1 서버가 실행 중이라고 가정하겠습니다.

```text
Blue Environment

Spring Boot v1

현재 사용자 요청 처리
```

새로운 버전인 v2를 배포하려고 합니다.

이때 기존 서버를 종료하지 않고 별도의 Green 환경을 준비합니다.

```text
Green Environment

Spring Boot v2

아직 사용자 요청을 받지 않음
```

전체 흐름을 살펴보겠습니다.

#### 1단계 - 기존 환경에서 요청 처리

처음에는 Blue 환경만 사용자 요청을 처리합니다.

```mermaid
flowchart LR
    U["사용자"]
    LB["Load Balancer"]

    BLUE["Blue<br/>v1"]
    GREEN["Green<br/>v2"]

    U --> LB
    LB -->|"100%"| BLUE

    LB -.->|"0%"| GREEN
```

Blue가 기존 서비스입니다.

Green은 아직 사용자 요청을 받지 않습니다.

#### 2단계 - Green 환경에 새로운 버전 배포

Blue 환경은 그대로 유지합니다.

동시에 Green 환경에 새로운 버전을 배포합니다.

```text
Blue

v1 실행 중

사용자 요청 처리
```

```text
Green

v2 실행

애플리케이션 초기화

Health Check 수행
```

이 과정에서도 기존 사용자의 요청은 Blue 환경에서 처리합니다.

따라서 새로운 서버가 초기화되는 동안에도 서비스는 계속 동작할 수 있습니다.

#### 3단계 - Green 환경 검증

새로운 서버가 실행되었다면 실제 요청을 처리할 준비가 되었는지 확인합니다.

예를 들어 다음 항목을 검증할 수 있습니다.

```text
애플리케이션 정상 실행

필수 환경 변수 확인

DB 연결 정상

Readiness Check 성공

로그인 API 정상

상품 조회 API 정상

주문 생성 API 정상
```

여기서 중요한 점은 **서버 프로세스가 살아 있다는 사실과 정상적인 요청을 처리할 준비가 되었다는 사실은 다르다**는 것입니다.

단순히 서버 포트가 열려 있다는 사실만 확인해서는 충분하지 않을 수 있습니다.

#### 4단계 - Green으로 트래픽 전환

Green 환경의 검증이 완료되었다면 로드밸런서의 요청 전달 대상을 변경합니다.

```mermaid
flowchart LR
    U["사용자"]
    LB["Load Balancer"]

    BLUE["Blue<br/>v1"]
    GREEN["Green<br/>v2"]

    U --> LB

    LB -.->|"새 요청 0%"| BLUE
    LB -->|"새 요청 100%"| GREEN
```

이제 새로운 요청은 Green 환경으로 전달됩니다.

Blue 환경은 이미 받은 요청을 마무리합니다.

#### 5단계 - 기존 환경 유지 및 롤백 준비

트래픽을 Green으로 전환했다고 해서 Blue를 바로 삭제할 필요는 없습니다.

Blue 환경을 일정 시간 유지하면 Green에서 문제가 발견되었을 때 요청을 다시 Blue로 전환할 수 있습니다.

```text
Green v2

문제 발생
    |
    v
로드밸런서 라우팅 변경
    |
    v
Blue v1

기존 버전으로 트래픽 복귀
```

다만 이 과정이 안전하려면 중요한 조건이 있습니다.

**기존 버전이 현재 데이터베이스 구조와 데이터를 정상적으로 처리할 수 있어야 합니다.**

예를 들어 v2에서 데이터베이스 컬럼을 삭제했는데 v1이 해당 컬럼을 반드시 사용한다면, 단순히 트래픽을 Blue로 돌려도 서비스가 정상적으로 동작하지 않을 수 있습니다.

따라서 Blue-Green에서의 빠른 롤백은 애플리케이션과 데이터의 호환성이 확보된 경우에 가능합니다.

#### Blue-Green의 장점

첫 번째 장점은 새로운 버전을 미리 준비할 수 있다는 점입니다.

새로운 환경을 충분히 검증한 뒤 요청을 전환할 수 있습니다.

두 번째 장점은 요청 전달 대상을 비교적 빠르게 변경할 수 있다는 점입니다.

세 번째 장점은 이전 환경을 유지하고 있다면 문제가 발생했을 때 상대적으로 빠르게 트래픽을 되돌릴 수 있다는 점입니다.

#### Blue-Green의 단점

가장 큰 단점은 추가 자원이 필요하다는 점입니다.

예를 들어 기존 서비스가 서버 3대로 운영 중이라고 가정하겠습니다.

```text
Blue

서버 3대
```

새로운 Green 환경도 동일한 수용 능력으로 준비한다면 다음과 같습니다.

```text
Green

서버 3대
```

배포 중에는 총 6대의 서버가 필요할 수 있습니다.

따라서 인프라 비용이 증가할 수 있습니다.

또한 두 환경의 설정을 관리해야 합니다.

예를 들어 다음 설정이 달라지면 문제가 발생할 수 있습니다.

```text
환경 변수

네트워크 설정

DB 연결 정보

외부 API 주소

보안 정책

인증 관련 설정
```

따라서 Blue-Green은 빠른 전환과 복구가 중요한 서비스에서 유용하지만, 추가 비용과 환경 일관성에 대한 관리가 필요합니다.

---

### Rolling Deployment

#### Rolling 배포란?

Rolling Deployment는 실행 중인 서버를 일정 수량씩 새로운 버전으로 교체하는 전략입니다.

Blue-Green과 달리 전체 신규 환경을 한꺼번에 준비할 필요가 없습니다.

예를 들어 기존 서버가 3대 있다고 가정하겠습니다.

```text
Server A - v1

Server B - v1

Server C - v1
```

이제 v2를 배포하겠습니다.

#### 1단계 - 기존 서버 3대 운영

현재는 모든 요청을 v1 서버가 처리하고 있습니다.

```mermaid
flowchart TD
    LB["Load Balancer"]

    A["Server A<br/>v1"]
    B["Server B<br/>v1"]
    C["Server C<br/>v1"]

    LB --> A
    LB --> B
    LB --> C
```

#### 2단계 - 새로운 서버 1대 준비

새로운 서버 D를 실행합니다.

```text
Server A - v1

Server B - v1

Server C - v1

Server D - v2 준비 중
```

기존 서버 3대는 계속 사용자 요청을 처리합니다.

새로운 서버 D가 준비되면 요청을 전달할 수 있도록 설정합니다.

이후 교체 대상인 Server A에는 새로운 요청을 전달하지 않고 기존 요청이 완료될 때까지 기다립니다.

Server A의 기존 요청 처리가 완료되면 종료합니다.

이제 상태는 다음과 같습니다.

```text
Server B - v1

Server C - v1

Server D - v2
```

#### 3단계 - 두 번째 서버 교체

다시 새로운 v2 서버를 준비합니다.

준비가 완료되면 Server B를 제거합니다.

```text
Server C - v1

Server D - v2

Server E - v2
```

이제 전체 서버 3대 중 2대가 새로운 버전입니다.

#### 4단계 - 마지막 서버 교체

같은 과정을 반복합니다.

```text
Server D - v2

Server E - v2

Server F - v2
```

최종적으로 모든 서버가 v2로 변경되었습니다.

이 과정을 다이어그램으로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["1단계<br/>v1 / v1 / v1"]

    B["2단계<br/>v2 / v1 / v1"]

    C["3단계<br/>v2 / v2 / v1"]

    D["4단계<br/>v2 / v2 / v2"]

    A --> B
    B --> C
    C --> D
```

여기서 중요한 것은 새로운 서버를 준비한 뒤 기존 서버를 제거하는 순서입니다.

만약 서버를 먼저 종료하고 새로운 서버를 실행한다면 일시적으로 처리 가능한 서버 수가 감소합니다.

따라서 트래픽이 많은 서비스에서는 응답 지연이나 오류가 발생할 수 있습니다.

이러한 문제를 줄이기 위해 새 서버를 추가로 준비하는 방식을 사용할 수 있습니다.

#### Rolling 배포의 장점

가장 큰 장점은 추가 인프라 비용을 상대적으로 적게 사용할 수 있다는 점입니다.

전체 신규 환경을 한꺼번에 준비하지 않고 일부 서버만 추가하거나 교체하기 때문입니다.

또한 서버를 순차적으로 교체하므로 기존 서비스가 요청을 계속 처리할 수 있습니다.

#### Rolling 배포의 단점

첫 번째 단점은 전체 배포 완료까지 시간이 걸릴 수 있다는 점입니다.

서버를 순차적으로 교체하기 때문입니다.

두 번째 단점은 기존 버전과 새로운 버전이 동시에 실행된다는 점입니다.

예를 들어 다음과 같은 상태가 발생합니다.

```text
Server A - v1

Server B - v2

Server C - v2
```

따라서 v1과 v2가 동일한 데이터베이스와 API를 문제없이 사용해야 합니다.

세 번째 단점은 문제가 발생했을 때 롤백 과정에서도 서버를 다시 교체해야 할 수 있다는 점입니다.

다만 Kubernetes와 같은 배포 시스템에서는 이전 ReplicaSet을 이용해 롤백을 자동화할 수 있습니다.

따라서 Rolling 배포의 롤백이 항상 수동으로 오래 걸리는 것은 아닙니다.

중요한 것은 **이전 버전으로 돌아가는 과정에서도 인스턴스 준비와 교체가 필요할 수 있다**는 점입니다.

---

### Canary Deployment

#### Canary 배포란?

Canary Deployment는 새로운 버전에 일부 사용자 요청만 먼저 전달하고, 문제가 없다는 사실을 확인하면서 점진적으로 요청 비율을 늘리는 전략입니다.

예를 들어 기존 서버가 v1이고 새로운 버전이 v2라고 가정하겠습니다.

처음부터 모든 요청을 v2로 전달하지 않습니다.

대신 다음과 같이 구성합니다.

```text
v1

90% 트래픽
```

```text
v2

10% 트래픽
```

즉, 일부 사용자만 새로운 버전을 사용하게 됩니다.

이후 오류율과 응답 시간 등을 확인합니다.

문제가 없다면 v2의 트래픽 비율을 증가시킵니다.

#### 1단계 - 일부 트래픽만 새로운 버전으로 전달

처음에는 다음과 같이 설정할 수 있습니다.

```mermaid
flowchart LR
    U["사용자"]
    LB["Load Balancer"]

    OLD["Old Version<br/>v1"]
    NEW["New Version<br/>v2"]

    U --> LB

    LB -->|"90%"| OLD
    LB -->|"10%"| NEW
```

이때 10%는 예시입니다.

실제 시작 비율은 서비스 규모와 요청량에 따라 결정해야 합니다.

예를 들어 트래픽이 매우 많은 서비스에서는 1%만 전달해도 충분한 요청을 관측할 수 있습니다.

반면 트래픽이 적은 서비스에서는 1%로는 의미 있는 측정값을 얻기 어려울 수 있습니다.

#### 2단계 - 새로운 버전의 상태 확인

새로운 버전으로 일부 요청을 전달한 뒤 다음 항목을 확인합니다.

```text
HTTP 오류율

P95 응답 시간

P99 응답 시간

주요 API 성공률

CPU 및 메모리 사용률

DB 오류 발생 여부

사용자 주요 기능의 정상 동작
```

예를 들어 다음과 같은 결과가 나왔다고 가정하겠습니다.

| 지표 | v1 | v2 |
|---|---:|---:|
| HTTP 5xx 오류율 | 0.1% | 0.1% |
| P95 | 250ms | 260ms |
| P99 | 500ms | 520ms |

이 수치는 설명을 위한 가상의 측정값입니다.

새로운 버전이 기존 버전과 비슷한 성능을 보인다면 다음 단계로 확대하는 것을 검토할 수 있습니다.

하지만 단순히 시간이 지났다는 이유만으로 확대해서는 안 됩니다.

**어떤 지표를 확인하고, 어느 조건을 만족해야 다음 단계로 진행할지 미리 정의해야 합니다.**

#### 3단계 - 트래픽 비율 확대

이제 v2로 전달하는 트래픽을 20%로 늘려보겠습니다.

```mermaid
flowchart LR
    U["사용자"]
    LB["Load Balancer"]

    OLD["Old Version<br/>v1"]
    NEW["New Version<br/>v2"]

    U --> LB

    LB -->|"80%"| OLD
    LB -->|"20%"| NEW
```

이후에도 같은 지표를 확인합니다.

문제가 없다면 다음과 같이 비율을 증가시킬 수 있습니다.

```text
1%

  |
  v

5%

  |
  v

10%

  |
  v

20%

  |
  v

50%

  |
  v

100%
```

이 비율은 예시입니다.

실제로는 각 단계에서 충분한 요청을 관측하고, 정해진 성능 기준을 만족하는지 확인해야 합니다.

#### 4단계 - 문제가 발생했을 때 롤백

새로운 버전에서 문제가 발생했다고 가정하겠습니다.

```text
v1

오류율 0.1%
```

```text
v2

오류율 5.0%
```

이 경우 다음 단계로 확대하지 않아야 합니다.

새로운 버전으로 전달하던 트래픽을 기존 버전으로 되돌립니다.

```text
v1

100%
```

```text
v2

0%
```

이렇게 하면 문제가 있는 버전에 노출되는 사용자 수를 제한할 수 있습니다.

다만 기존 버전도 변경된 데이터와 호환되어야 안전하게 복구할 수 있습니다.

#### Canary 배포의 장점

첫 번째 장점은 새로운 버전을 실제 사용자 요청으로 검증할 수 있다는 점입니다.

개발 환경과 테스트 환경에서는 발견하지 못한 문제가 실제 운영 트래픽에서 나타날 수 있기 때문입니다.

두 번째 장점은 문제가 발생했을 때 영향 범위를 제한할 수 있다는 점입니다.

처음부터 전체 사용자를 새로운 버전에 노출하지 않습니다.

세 번째 장점은 운영 지표를 확인하면서 점진적으로 확대할 수 있다는 점입니다.

#### Canary 배포의 단점

첫 번째 단점은 트래픽 비율을 조절할 수 있는 기능이 필요하다는 점입니다.

두 번째 단점은 기존 버전과 새로운 버전의 지표를 분리해서 수집해야 한다는 점입니다.

세 번째 단점은 일부 사용자에게만 발생하는 문제를 탐지하기 어려울 수 있다는 점입니다.

예를 들어 특정 사용자 유형이나 주문 조건에서만 오류가 발생한다면 단순한 전체 오류율만으로는 문제를 발견하지 못할 수 있습니다.

또한 10%의 트래픽에서 정상적으로 동작했다고 해서 100% 트래픽에서도 동일하게 동작한다고 보장할 수는 없습니다.

따라서 비율을 늘릴 때마다 충분한 검증이 필요합니다.

---

### Blue-Green, Rolling, Canary 비교

지금까지 살펴본 세 가지 전략을 비교해 보겠습니다.

| 비교 항목 | Blue-Green | Rolling | Canary |
|---|---|---|---|
| 핵심 방식 | 환경을 별도로 준비한 뒤 전환 | 서버를 순차적으로 교체 | 일부 트래픽부터 점진적으로 확대 |
| 새 버전 준비 | 전체 환경 준비 | 일부 서버부터 준비 | 일부 인스턴스부터 준비 가능 |
| 트래픽 전환 | 일반적으로 한 번에 전환 | 교체된 인스턴스에 점진적으로 전달 | 비율을 명시적으로 조절 |
| 추가 자원 | 상대적으로 많음 | 상대적으로 적음 | 구성에 따라 다름 |
| 두 버전 동시 실행 | 전환 시점에 가능 | 배포 중 일반적으로 발생 | 검증 기간에 발생 |
| 롤백 | 기존 환경이 유지되면 빠르게 전환 가능 | 이전 버전 재배포 과정 필요 | 새 버전의 트래픽 비율을 줄일 수 있음 |
| 주요 장점 | 빠른 트래픽 전환과 복구 | 추가 자원 부담 감소 | 변경 위험의 점진적 노출 |
| 주요 단점 | 비용 및 환경 관리 | 버전 혼재와 교체 시간 | 트래픽 제어와 모니터링 복잡성 |
| 적합한 상황 | 빠른 전환과 롤백이 중요한 서비스 | 여러 서버로 운영하는 일반적인 서비스 | 새로운 기능의 위험을 단계적으로 확인해야 하는 서비스 |

여기서 중요한 점이 있습니다.

**Rolling과 Canary는 모두 새로운 버전과 기존 버전이 함께 실행될 수 있습니다.**

하지만 두 전략의 목적은 다릅니다.

Rolling은 서버를 점진적으로 교체하는 과정에 초점을 맞춥니다.

Canary는 새로운 버전에 노출되는 트래픽의 비율을 조절하고, 관측 결과에 따라 다음 단계를 결정하는 데 초점을 맞춥니다.

또한 실제 배포 시스템에서는 여러 전략을 조합할 수 있습니다.

예를 들어 Canary 배포를 위해 새로운 버전의 인스턴스를 Rolling 방식으로 준비할 수도 있습니다.

따라서 이 세 가지 전략을 반드시 서로 완전히 독립적인 방식으로만 이해할 필요는 없습니다.

---

### 무중단 배포의 네 가지 공통 조건

어떤 배포 전략을 사용하더라도 무중단에 가깝게 동작하려면 공통적으로 고려해야 하는 조건이 있습니다.

대표적으로 다음 네 가지입니다.

| 조건 | 핵심 질문 |
|---|---|
| 준비 확인(Readiness) | 새 서버가 실제 요청을 처리할 준비가 되었는가? |
| 요청 마무리(Graceful Shutdown) | 기존 서버의 처리 중인 요청을 안전하게 종료할 수 있는가? |
| 여유 자원(Capacity) | 배포 중에도 충분한 요청 처리 능력을 유지하는가? |
| API·DB 호환성(Compatibility) | 기존 버전과 새로운 버전이 동시에 정상 동작할 수 있는가? |

각 조건을 자세히 살펴보겠습니다.

---

### 첫 번째 조건 - 새 서버의 준비 상태 확인

#### 서버가 실행 중이라는 것과 준비되었다는 것은 다르다

Spring Boot 애플리케이션을 실행하면 여러 초기화 과정이 진행됩니다.

예를 들어 다음과 같습니다.

```text
JVM 실행
    |
    v
SpringApplication.run()
    |
    v
ApplicationContext 생성
    |
    v
Bean 초기화
    |
    v
내장 웹 서버 초기화
    |
    v
애플리케이션 준비 완료
```

서버 프로세스가 실행되었다고 해서 모든 초기화가 끝났다고 볼 수는 없습니다.

예를 들어 다음과 같은 상황이 가능합니다.

```text
Java Process 실행

하지만

DB Connection Pool 초기화 중
```

또는 다음과 같은 상황입니다.

```text
HTTP Port 오픈

하지만

필수 초기 데이터 로딩 중
```

이때 로드밸런서가 새로운 서버로 요청을 전달하면 오류가 발생할 수 있습니다.

따라서 새 서버가 요청을 처리할 준비가 되었는지 확인하는 과정이 필요합니다.

이때 사용되는 개념이 Readiness Check입니다.

---

### Readiness와 Liveness의 차이

Kubernetes와 같은 환경에서는 일반적으로 다음 세 가지 상태를 구분합니다.

| 구분 | 의미 | 실패 시 일반적인 대응 |
|---|---|---|
| Liveness | 애플리케이션이 정상적으로 살아 있는가? | 컨테이너 재시작 검토 |
| Readiness | 현재 요청을 처리할 준비가 되었는가? | 트래픽 전달 대상에서 제외 |
| Startup | 애플리케이션이 초기화 중인가? | 초기화가 끝날 때까지 다른 Probe의 실패 판정을 유예 |

예를 들어 Spring Boot 서버가 실행되었지만 아직 초기화 중이라고 가정하겠습니다.

```text
Liveness

정상
```

```text
Readiness

준비되지 않음
```

이 경우 애플리케이션은 살아 있지만 사용자 요청을 받아서는 안 됩니다.

반대로 초기화가 완료되면 다음과 같은 상태가 됩니다.

```text
Liveness

정상
```

```text
Readiness

준비 완료
```

Kubernetes는 Readiness Probe가 실패한 Pod를 일반적인 Service 트래픽 전달 대상에서 제외할 수 있습니다.

또한 Startup Probe를 사용하면 초기화에 오랜 시간이 걸리는 애플리케이션을 너무 일찍 재시작하는 문제를 줄일 수 있습니다.

따라서 무중단 배포에서는 **Liveness보다 Readiness가 트래픽 전환 시점을 결정하는 데 직접적으로 중요합니다.**

---

### 두 번째 조건 - 기존 요청 마무리

#### Graceful Shutdown이 필요한 이유

새로운 서버가 준비되었다고 가정하겠습니다.

이제 기존 서버를 종료하려고 합니다.

그런데 기존 서버는 아직 요청을 처리하고 있을 수 있습니다.

```text
사용자 주문 요청
    |
    v
Spring Boot
    |
    v
주문 검증
    |
    v
재고 차감
    |
    v
DB Commit
    |
    v
응답 반환
```

이 과정 중에 서버가 강제로 종료된다면 어떻게 될까요?

요청이 정상적으로 완료되지 못할 수 있습니다.

따라서 기존 서버는 다음과 같은 순서로 종료되어야 합니다.

```text
새로운 요청 전달 중단
          |
          v
기존 요청 처리 유지
          |
          v
진행 중인 요청 완료
          |
          v
애플리케이션 종료
```

이러한 방식을 Graceful Shutdown이라고 합니다.

#### Graceful Shutdown과 강제 종료 비교

| 구분 | Graceful Shutdown | 강제 종료 |
|---|---|---|
| 신규 요청 | 더 이상 받지 않도록 처리 | 즉시 중단될 수 있음 |
| 진행 중인 요청 | 정해진 시간 동안 완료를 기다림 | 처리 중단 가능 |
| 리소스 정리 | 정상 종료 절차 수행 | 정리 기회가 제한될 수 있음 |
| 서비스 영향 | 상대적으로 작음 | 요청 실패 가능성 증가 |

다만 Graceful Shutdown도 무한정 기다리는 방식은 아닙니다.

일반적으로 종료 대기 시간에 제한이 있습니다.

예를 들어 최대 30초 동안 기존 요청의 완료를 기다리도록 설정할 수 있습니다.

30초를 초과하는 요청이 존재한다면 종료 과정에서 강제로 중단될 수 있습니다.

따라서 처리 시간이 긴 API나 장시간 연결을 사용하는 서비스에서는 별도 전략이 필요할 수 있습니다.

---

### 세 번째 조건 - 충분한 여유 자원

무중단 배포에서는 기존 서버와 새로운 서버가 동시에 실행될 수 있습니다.

따라서 배포 중에도 충분한 서버 자원을 확보해야 합니다.

예를 들어 평상시 서버 3대로 운영 중이라고 가정하겠습니다.

```text
Server A

Server B

Server C
```

각 서버가 평균적으로 100 RPS를 처리할 수 있다고 가정하면 총 처리 능력은 단순 계산상 300 RPS입니다.

그런데 배포 과정에서 서버 한 대를 먼저 종료한다면 다음과 같습니다.

```text
Server A - 종료

Server B - 실행

Server C - 실행
```

남은 서버 2대가 처리할 수 있는 요청량이 충분하지 않을 수 있습니다.

이 경우 배포 과정에서 응답 시간이 증가하거나 오류가 발생할 수 있습니다.

따라서 새로운 서버를 먼저 실행하는 방식을 고려할 수 있습니다.

```text
Server A - v1

Server B - v1

Server C - v1

Server D - v2 준비
```

새로운 서버 D가 준비되면 기존 서버 A를 제거합니다.

이렇게 하면 배포 중에도 기존 처리 능력을 유지하는 데 도움이 됩니다.

물론 실제 서버 처리량은 단순히 서버 대수에 비례하지 않을 수 있습니다.

데이터베이스나 Redis, 외부 API가 공유 병목이 될 수도 있기 때문입니다.

따라서 배포 중 추가 인스턴스가 사용하는 자원도 함께 고려해야 합니다.

---

### 네 번째 조건 - API와 DB의 호환성

무중단 배포에서는 일정 시간 동안 두 개의 애플리케이션 버전이 동시에 실행될 수 있습니다.

예를 들어 다음과 같습니다.

```text
Spring Boot v1
       |
       v
    Database
       ^
       |
Spring Boot v2
```

두 버전이 같은 데이터베이스를 사용합니다.

이때 데이터베이스 스키마를 잘못 변경하면 무중단 배포에 실패할 수 있습니다.

예를 들어 기존 데이터베이스에 다음 컬럼이 있다고 가정하겠습니다.

```sql
CREATE TABLE orders (
    id BIGINT PRIMARY KEY,
    status VARCHAR(30) NOT NULL
);
```

v1 애플리케이션은 `status` 컬럼을 사용합니다.

그런데 v2를 배포하면서 다음과 같이 컬럼을 삭제했다고 가정하겠습니다.

```sql
ALTER TABLE orders
DROP COLUMN status;
```

그러면 v1 애플리케이션에서 다음 쿼리를 실행할 때 오류가 발생할 수 있습니다.

```sql
SELECT id, status
FROM orders;
```

데이터베이스에 더 이상 `status` 컬럼이 존재하지 않기 때문입니다.

즉, 새로운 서버가 준비되어 있더라도 기존 서버와 데이터베이스가 호환되지 않는다면 무중단 배포가 실패할 수 있습니다.

따라서 데이터베이스 변경은 애플리케이션 배포와 함께 신중하게 설계해야 합니다.

이 문제는 뒤에서 Expand-Migrate-Contract 전략으로 자세히 살펴보겠습니다.

---

### 예제 - Spring Boot에서 무중단 배포를 위한 설정

이제 실제 Spring Boot 애플리케이션에 무중단 배포를 위한 설정을 적용해 보겠습니다.

예제에서는 Spring Boot와 Spring MVC를 사용하는 REST API 서버를 가정하겠습니다.

핵심은 다음 두 가지입니다.

**애플리케이션의 준비 상태를 외부에 제공해야 합니다.**

**종료할 때 기존 요청을 마무리할 시간을 제공해야 합니다.**

---

### 1. Spring Boot Actuator 설정

Spring Boot에서는 Actuator를 이용해 애플리케이션의 상태를 확인할 수 있습니다.

Gradle 프로젝트에서는 다음 의존성을 추가할 수 있습니다.

```groovy
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'

    implementation 'org.springframework.boot:spring-boot-starter-actuator'
}
```

여기서는 Spring Boot Gradle Plugin을 통해 의존성 버전이 관리되는 프로젝트를 전제로 합니다.

Actuator는 다음과 같은 기능을 제공합니다.

```text
Health Check

Application Metrics

Application Information

Liveness State

Readiness State
```

이제 `application.yml`을 설정하겠습니다.

---

### 2. application.yml 전체 설정

```yaml
server:
  port: 8080
  shutdown: graceful

spring:
  application:
    name: shop-api

  lifecycle:
    timeout-per-shutdown-phase: 30s

management:
  endpoints:
    web:
      exposure:
        include:
          - health
          - info

  endpoint:
    health:
      probes:
        enabled: true
        add-additional-paths: true

      show-details: never

app:
  version: ${APP_VERSION:unknown}
```

각 설정을 살펴보겠습니다.

#### server.shutdown

```yaml
server:
  shutdown: graceful
```

애플리케이션 종료 시 Graceful Shutdown을 사용하도록 설정합니다.

Spring Boot의 최근 버전에서는 Graceful Shutdown이 기본적으로 활성화되어 있습니다.

하지만 설정을 명시하면 종료 정책을 이해하기 쉽습니다.

기존 Spring Boot 버전을 사용하는 프로젝트에서는 기본 동작이 다를 수 있으므로 실제 버전의 설정을 확인해야 합니다.

#### timeout-per-shutdown-phase

```yaml
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

애플리케이션 종료 과정에서 정상적인 종료를 위해 허용하는 시간을 설정합니다.

여기서는 30초로 설정했습니다.

단, 이 값은 모든 HTTP 요청의 완료를 무조건 보장하는 시간이 아닙니다.

실제 종료 동작은 내장 웹 서버와 애플리케이션의 작업 특성에 따라 달라질 수 있습니다.

#### Actuator Probe

```yaml
management:
  endpoint:
    health:
      probes:
        enabled: true
        add-additional-paths: true
```

이 설정을 통해 Liveness와 Readiness 정보를 확인할 수 있습니다.

`add-additional-paths`를 활성화하면 메인 웹 서버 포트에서 다음 경로를 사용할 수 있습니다.

```text
/livez

/readyz
```

이는 별도의 관리 포트를 사용할 때 발생할 수 있는 문제를 줄이는 데도 도움이 됩니다.

예를 들어 관리 포트는 정상인데 실제 API 서버 포트에서는 요청을 처리하지 못하는 상황이 있을 수 있기 때문입니다.

Spring Boot는 `ApplicationAvailability` 상태를 이용해 준비 상태를 관리하며, 기본 Readiness 상태에 모든 외부 시스템의 Health Indicator를 무조건 포함하지는 않습니다.

특히 공유 DB 장애 시 모든 인스턴스를 동시에 트래픽에서 제외하는 상황을 피하려면 외부 의존성을 Readiness에 포함할지 신중하게 결정해야 합니다.

---

### 3. Readiness 확인하기

애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

애플리케이션이 정상적으로 시작했다면 다음 명령으로 Readiness를 확인할 수 있습니다.

```bash
curl -i http://localhost:8080/readyz
```

정상적인 상태에서는 다음과 유사한 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
Content-Type: application/vnd.spring-boot.actuator.v3+json

{
  "status": "UP"
}
```

반대로 애플리케이션이 요청을 처리할 준비가 되지 않았다면 Readiness 상태가 `DOWN` 또는 `OUT_OF_SERVICE` 등으로 나타날 수 있습니다.

이 경우 일반적으로 성공 상태가 아닌 HTTP 응답이 반환될 수 있습니다.

로드밸런서나 Kubernetes는 이러한 결과를 이용해 요청 전달 여부를 결정할 수 있습니다.

---

### 4. Liveness 확인하기

다음 명령으로 Liveness를 확인할 수 있습니다.

```bash
curl -i http://localhost:8080/livez
```

정상적으로 실행 중이라면 다음과 유사한 응답을 받을 수 있습니다.

```json
{
  "status": "UP"
}
```

여기서 중요한 점은 Liveness와 Readiness의 목적이 다르다는 것입니다.

**Liveness는 애플리케이션의 생존 상태를 확인합니다.**

**Readiness는 실제 요청을 처리할 준비 상태를 확인합니다.**

따라서 DB 연결 실패 등 외부 의존성 문제가 발생했다고 해서 항상 Liveness를 실패시키는 것은 적절하지 않을 수 있습니다.

외부 시스템 장애 때문에 모든 애플리케이션 인스턴스가 반복적으로 재시작되는 문제가 발생할 수 있기 때문입니다.

---

### 5. 애플리케이션 버전 확인 API

무중단 배포를 검증할 때는 현재 요청을 어떤 버전이 처리했는지 확인하는 API가 있으면 편리합니다.

예를 들어 다음과 같이 작성할 수 있습니다.

```java
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class VersionController {

    private final String version;

    public VersionController(
            @Value("${app.version:unknown}") String version
    ) {
        this.version = version;
    }

    @GetMapping("/api/version")
    public Map<String, String> version() {

        return Map.of(
                "service", "shop-api",
                "version", version
        );
    }
}
```

환경 변수는 다음과 같이 전달할 수 있습니다.

```bash
APP_VERSION=v1 ./gradlew bootRun
```

이후 다음 API를 호출합니다.

```bash
curl http://localhost:8080/api/version
```

실행 결과는 다음과 같습니다.

```json
{
  "service": "shop-api",
  "version": "v1"
}
```

새로운 버전에서 `APP_VERSION=v2`를 전달하면 다음과 같이 응답할 수 있습니다.

```json
{
  "service": "shop-api",
  "version": "v2"
}
```

이러한 API는 개발 및 테스트 환경에서 트래픽 전환을 확인할 때 유용합니다.

실제 운영 환경에서는 외부에 상세한 빌드 정보나 내부 환경 정보를 노출하지 않도록 접근 정책을 고려해야 합니다.

---

### Kubernetes로 Rolling Deployment 구현하기

Kubernetes는 Deployment 리소스를 통해 Rolling Update를 지원합니다.

Spring Boot 애플리케이션을 Kubernetes에서 운영한다면 다음과 같은 구조를 사용할 수 있습니다.

```mermaid
flowchart TD
    U["사용자"]

    INGRESS["Ingress / Load Balancer"]

    SERVICE["Kubernetes Service"]

    A["Pod A<br/>Spring Boot"]
    B["Pod B<br/>Spring Boot"]
    C["Pod C<br/>Spring Boot"]

    U --> INGRESS
    INGRESS --> SERVICE

    SERVICE --> A
    SERVICE --> B
    SERVICE --> C
```

Kubernetes는 새로운 버전이 배포되면 새로운 Pod를 생성하고 기존 Pod를 점진적으로 제거할 수 있습니다.

이때 중요한 설정이 다음 두 가지입니다.

```yaml
maxSurge
maxUnavailable
```

---

### maxSurge란?

`maxSurge`는 Rolling Update 과정에서 원하는 Replica 수보다 추가로 생성할 수 있는 Pod 수를 지정합니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```yaml
replicas: 3

strategy:
  type: RollingUpdate
  rollingUpdate:
    maxSurge: 1
    maxUnavailable: 0
```

현재 서버는 3대입니다.

```text
Pod A - v1

Pod B - v1

Pod C - v1
```

`maxSurge: 1`이므로 새로운 Pod를 최대 1개 추가로 생성할 수 있습니다.

```text
Pod A - v1

Pod B - v1

Pod C - v1

Pod D - v2 준비 중
```

이때 최대 4개의 Pod가 존재할 수 있습니다.

새로운 Pod가 준비되면 기존 Pod를 제거합니다.

이 과정을 반복하여 전체 버전을 교체합니다.

---

### maxUnavailable이란?

`maxUnavailable`은 Rolling Update 중 사용할 수 없는 Pod의 최대 수를 정의합니다.

예를 들어 다음과 같이 설정하겠습니다.

```yaml
maxUnavailable: 0
```

이는 배포 과정에서 원하는 Replica 수보다 가용 Pod 수가 줄어들지 않도록 제어하는 설정입니다.

앞선 예제에서는 `replicas: 3`이므로 배포 과정에서 최소 3개의 가용 Pod를 유지하도록 시도합니다.

하지만 다음과 같은 사실을 주의해야 합니다.

**`maxUnavailable: 0`만 설정했다고 사용자 요청 실패가 절대 발생하지 않는 것은 아닙니다.**

예를 들어 다음 문제가 남아 있을 수 있습니다.

```text
기존 연결 종료

로드밸런서 라우팅 정보 전파 지연

Readiness 설정 오류

DB 스키마 호환성 문제

노드 장애

외부 시스템 장애
```

따라서 `maxSurge`와 `maxUnavailable`은 무중단 배포의 중요한 구성요소이지만 그 자체만으로 완전한 가용성을 보장하지는 않습니다.

Kubernetes는 이러한 값을 통해 Rolling Update 중 Pod의 생성과 제거 범위를 제어합니다.

---

### Kubernetes Deployment 전체 예제

이제 앞서 작성한 Spring Boot 애플리케이션을 Kubernetes에 배포해 보겠습니다.

다음과 같은 파일을 생성합니다.

```text
k8s/
└── shop-api.yaml
```

#### shop-api.yaml

```yaml
apiVersion: apps/v1
kind: Deployment

metadata:
  name: shop-api
  labels:
    app: shop-api

spec:
  replicas: 3

  revisionHistoryLimit: 5

  minReadySeconds: 10

  progressDeadlineSeconds: 300

  selector:
    matchLabels:
      app: shop-api

  strategy:
    type: RollingUpdate

    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0

  template:
    metadata:
      labels:
        app: shop-api

    spec:
      terminationGracePeriodSeconds: 60

      containers:
        - name: shop-api

          image: registry.example.com/shop-api:v1

          imagePullPolicy: IfNotPresent

          ports:
            - name: http
              containerPort: 8080

          env:
            - name: APP_VERSION
              value: "v1"

          resources:
            requests:
              cpu: "250m"
              memory: "512Mi"

            limits:
              cpu: "1000m"
              memory: "1Gi"

          startupProbe:
            httpGet:
              path: /livez
              port: http

            periodSeconds: 2
            timeoutSeconds: 2
            failureThreshold: 60

          readinessProbe:
            httpGet:
              path: /readyz
              port: http

            periodSeconds: 3
            timeoutSeconds: 2
            failureThreshold: 3

          livenessProbe:
            httpGet:
              path: /livez
              port: http

            periodSeconds: 10
            timeoutSeconds: 2
            failureThreshold: 3

---
apiVersion: v1
kind: Service

metadata:
  name: shop-api
  labels:
    app: shop-api

spec:
  type: ClusterIP

  selector:
    app: shop-api

  ports:
    - name: http
      port: 80
      targetPort: http
```

이 설정에서는 이미지 주소를 예제로 사용했습니다.

실제로 실행하려면 접근할 수 있는 컨테이너 레지스트리와 이미지로 변경해야 합니다.

또한 `/livez`, `/readyz` 경로는 앞서 작성한 Spring Boot Actuator 설정을 적용한 경우를 기준으로 합니다.

이제 주요 옵션을 살펴보겠습니다.

---

### Kubernetes 설정의 주요 옵션

#### replicas

```yaml
replicas: 3
```

애플리케이션을 3개의 Pod로 운영합니다.

단, 실제로 3개의 Pod를 실행할 수 있는 클러스터 자원이 있어야 합니다.

#### maxSurge

```yaml
maxSurge: 1
```

Rolling Update 과정에서 원하는 Pod 수보다 1개를 추가로 생성할 수 있습니다.

따라서 3개의 Pod가 실행 중이라면 최대 4개까지 생성할 수 있습니다.

#### maxUnavailable

```yaml
maxUnavailable: 0
```

배포 중 가용 Pod의 최소 수가 원하는 Replica 수보다 감소하지 않도록 제어합니다.

#### minReadySeconds

```yaml
minReadySeconds: 10
```

새로운 Pod가 Ready 상태가 된 뒤 일정 시간 동안 준비 상태를 유지해야 Available로 판단하도록 설정합니다.

여기서는 10초로 설정했습니다.

새로운 Pod가 Ready 상태가 되었다가 바로 실패하는 상황을 감지하는 데 도움이 됩니다.

#### progressDeadlineSeconds

```yaml
progressDeadlineSeconds: 300
```

배포가 일정 시간 동안 진전되지 않으면 진행 실패 상태를 표시하도록 설정합니다.

여기서는 300초입니다.

이 값에 도달했다고 해서 Kubernetes 기본 Deployment 컨트롤러가 자동으로 이전 버전으로 롤백하는 것은 아닙니다.

롤백 정책은 별도로 구성해야 합니다.

#### terminationGracePeriodSeconds

```yaml
terminationGracePeriodSeconds: 60
```

Pod 종료 과정에서 정상 종료를 위해 허용하는 시간을 설정합니다.

여기서는 60초입니다.

앞서 Spring Boot의 종료 대기 시간을 30초로 설정했습니다.

```yaml
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

이러한 값을 조합할 때는 실제 종료 과정에서 발생하는 대기 시간과 Kubernetes의 종료 유예 시간을 함께 고려해야 합니다.

중요한 것은 **Kubernetes가 컨테이너를 강제로 종료하기 전에 애플리케이션이 기존 요청을 마무리할 수 있도록 시간을 확보하는 것**입니다.

---

### Startup, Readiness, Liveness Probe 설정

앞선 예제에는 세 가지 Probe가 존재합니다.

#### Startup Probe

```yaml
startupProbe:
  httpGet:
    path: /livez
    port: http

  periodSeconds: 2
  timeoutSeconds: 2
  failureThreshold: 60
```

애플리케이션의 초기화가 완료될 때까지 기다리는 데 사용할 수 있습니다.

여기서는 2초 간격으로 최대 60회 실패를 허용하는 설정입니다.

이는 초기화 시간이 긴 애플리케이션에서 Liveness Probe에 의해 너무 일찍 재시작되는 문제를 줄이는 데 도움이 됩니다.

Startup Probe가 성공하기 전에는 Liveness와 Readiness Probe가 실행되지 않습니다.

#### Readiness Probe

```yaml
readinessProbe:
  httpGet:
    path: /readyz
    port: http

  periodSeconds: 3
  timeoutSeconds: 2
  failureThreshold: 3
```

새로운 Pod가 요청을 처리할 준비가 되었는지 확인합니다.

Readiness Probe가 실패하면 Kubernetes는 해당 Pod를 일반적인 Service 트래픽 전달 대상에서 제외합니다.

따라서 새 Pod가 실행 중이어도 준비되지 않았다면 요청이 전달되지 않도록 구성할 수 있습니다.

#### Liveness Probe

```yaml
livenessProbe:
  httpGet:
    path: /livez
    port: http

  periodSeconds: 10
  timeoutSeconds: 2
  failureThreshold: 3
```

애플리케이션이 정상적으로 살아 있는지 확인합니다.

지속적으로 실패하면 Kubernetes가 컨테이너를 재시작할 수 있습니다.

여기서 한 가지 중요한 점이 있습니다.

Readiness Probe는 요청 전달 대상에서 제외하는 데 사용합니다.

Liveness Probe는 복구가 필요한 상태를 판단하는 데 사용합니다.

두 Probe를 같은 목적의 검증으로 사용해서는 안 됩니다.

---

### Kubernetes 배포 실행 방법

설정 파일을 생성했다면 다음 명령으로 적용합니다.

```bash
kubectl apply -f k8s/shop-api.yaml
```

이 명령은 Deployment와 Service 리소스를 생성하거나 갱신합니다.

다음 명령으로 Pod 상태를 확인할 수 있습니다.

```bash
kubectl get pods -l app=shop-api
```

실행 결과는 다음과 유사합니다.

```text
NAME                        READY   STATUS    RESTARTS
shop-api-xxxxxxxxxx-abc12   1/1     Running   0
shop-api-xxxxxxxxxx-def34   1/1     Running   0
shop-api-xxxxxxxxxx-ghi56   1/1     Running   0
```

Pod 이름은 실제 실행 환경에 따라 달라집니다.

이제 Deployment의 배포 상태를 확인합니다.

```bash
kubectl rollout status deployment/shop-api
```

정상적으로 배포가 완료되었다면 다음과 유사한 메시지가 출력됩니다.

```text
deployment "shop-api" successfully rolled out
```

이제 새로운 버전으로 배포하려면 이미지와 버전 관련 설정을 변경할 수 있습니다.

예를 들어 YAML에서 다음 항목을 변경합니다.

```yaml
image: registry.example.com/shop-api:v2
```

```yaml
env:
  - name: APP_VERSION
    value: "v2"
```

그리고 다시 적용합니다.

```bash
kubectl apply -f k8s/shop-api.yaml
```

Kubernetes는 변경된 Pod Template을 기준으로 Rolling Update를 진행합니다.

---

### Rolling 배포 과정 확인하기

배포 중에는 다음 명령을 사용할 수 있습니다.

```bash
kubectl get pods -l app=shop-api -w
```

`-w` 옵션은 변경되는 상태를 계속 확인하는 데 사용합니다.

새로운 Pod가 생성되고 기존 Pod가 종료되는 과정을 관찰할 수 있습니다.

개념적으로 다음과 같은 변화가 발생합니다.

```text
초기 상태

v1  v1  v1
```

```text
새로운 Pod 준비

v1  v1  v1  v2(준비 중)
```

```text
첫 번째 교체 완료

v1  v1  v2
```

```text
두 번째 교체 완료

v1  v2  v2
```

```text
세 번째 교체 완료

v2  v2  v2
```

여기서 실제 교체 순서와 시점은 Deployment 설정과 클러스터 상태에 따라 달라질 수 있습니다.

중요한 것은 **새로운 Pod가 준비되기 전에 기존 Pod가 무분별하게 제거되지 않도록 제어하는 것**입니다.

---

### 배포 실패 시 롤백하기

새로운 버전에서 문제가 발생했다고 가정하겠습니다.

이때 Kubernetes에서는 이전 배포 이력을 확인할 수 있습니다.

```bash
kubectl rollout history deployment/shop-api
```

실행 결과는 다음과 유사합니다.

```text
REVISION
1
2
```

이제 이전 버전으로 롤백할 수 있습니다.

```bash
kubectl rollout undo deployment/shop-api
```

롤백 진행 상태를 확인합니다.

```bash
kubectl rollout status deployment/shop-api
```

특정 Revision으로 롤백하는 것도 가능합니다.

```bash
kubectl rollout undo \
  deployment/shop-api \
  --to-revision=1
```

다만 이전 ReplicaSet이 보관되어 있어야 하고, 이전 이미지도 정상적으로 사용할 수 있어야 합니다.

또한 DB 스키마나 데이터가 변경되었다면 애플리케이션만 이전 버전으로 변경하는 것으로는 문제가 해결되지 않을 수 있습니다.

따라서 롤백 가능성은 애플리케이션과 데이터베이스의 호환성까지 포함해서 판단해야 합니다.

---

### Blue-Green 배포를 Kubernetes에서 구현하는 방법

Blue-Green 배포에서는 두 버전을 독립적으로 준비합니다.

예를 들어 다음과 같은 Deployment가 존재한다고 가정하겠습니다.

```text
shop-api-blue

shop-api-green
```

각 Deployment에는 다음과 같은 Label이 있다고 가정하겠습니다.

```yaml
# Blue Deployment의 Pod Label
app: shop-api
release: blue
```

```yaml
# Green Deployment의 Pod Label
app: shop-api
release: green
```

이제 사용자 요청을 전달하는 Service가 있다고 가정하겠습니다.

```yaml
apiVersion: v1
kind: Service

metadata:
  name: shop-api

spec:
  type: ClusterIP

  selector:
    app: shop-api
    release: blue

  ports:
    - port: 80
      targetPort: 8080
```

현재 Service는 Blue 버전의 Pod를 선택합니다.

```text
Service
   |
   v
release=blue
```

새로운 Green 버전이 준비되었다면 Service Selector를 변경할 수 있습니다.

```yaml
selector:
  app: shop-api
  release: green
```

이제 Service가 Green 버전의 Pod를 선택합니다.

```text
Service
   |
   v
release=green
```

이러한 방식으로 트래픽을 전환할 수 있습니다.

다만 실제 운영에서는 다음 사항을 고려해야 합니다.

- Green Pod가 충분히 준비되었는가?
- Service 변경이 모든 노드에 전파되었는가?
- 기존 연결은 어떻게 처리되는가?
- Blue Pod를 얼마나 유지할 것인가?
- 문제가 발생했을 때 Blue로 복구할 수 있는가?

특히 Kubernetes Service의 Selector를 변경한다고 해서 모든 네트워크 경로가 완전히 동시에 변경되는 것은 아닙니다.

라우팅 정보의 전파 지연이 존재할 수 있습니다.

따라서 기존 Pod를 즉시 종료하지 않고 일정 시간 유지하는 전략이 필요할 수 있습니다.

---

### Argo Rollouts를 이용한 Blue-Green 배포

Kubernetes에서 Blue-Green과 Canary 배포를 체계적으로 관리하려면 Argo Rollouts와 같은 도구를 사용할 수 있습니다.

Argo Rollouts는 Kubernetes에서 점진적인 배포 전략을 구현하기 위한 컨트롤러입니다.

Blue-Green 전략에서는 대표적으로 두 가지 Service를 사용할 수 있습니다.

```text
Active Service

현재 사용자 요청을 처리하는 버전
```

```text
Preview Service

새로운 버전을 검증하기 위한 서비스
```

개념적인 구조는 다음과 같습니다.

```mermaid
flowchart TD
    USER["사용자"]

    ACTIVE["Active Service"]
    PREVIEW["Preview Service"]

    BLUE["Blue - v1"]
    GREEN["Green - v2"]

    USER --> ACTIVE

    ACTIVE --> BLUE
    PREVIEW --> GREEN
```

Green 버전이 준비되면 Preview Service를 통해 검증합니다.

이후 승인되면 Active Service가 Green을 가리키도록 변경합니다.

예를 들어 Argo Rollouts에서는 다음과 같은 전략을 사용할 수 있습니다.

```yaml
strategy:
  blueGreen:
    activeService: shop-api-active
    previewService: shop-api-preview

    autoPromotionEnabled: false

    scaleDownDelaySeconds: 60
```

각 옵션의 의미는 다음과 같습니다.

| 옵션 | 의미 |
|---|---|
| `activeService` | 실제 사용자 요청을 처리하는 Service |
| `previewService` | 새로운 버전 검증용 Service |
| `autoPromotionEnabled` | 새 버전 준비 후 자동 전환 여부 |
| `scaleDownDelaySeconds` | 트래픽 전환 후 이전 버전 축소까지 대기 시간 |

`autoPromotionEnabled: false`를 사용하면 새로운 버전이 준비되어도 자동으로 전체 트래픽을 전환하지 않도록 구성할 수 있습니다.

따라서 운영자가 검증한 뒤 승인을 진행할 수 있습니다.

다만 위 설정은 Argo Rollouts의 전략 부분만 보여주는 예시입니다.

실제로 사용하려면 Argo Rollouts Controller, CRD, Rollout 리소스 및 관련 Service 구성이 필요합니다.

또한 트래픽 전환 이후 이전 버전을 유지할 기간은 환경과 네트워크 전파 특성을 고려해야 합니다.

---

### Canary 배포에서 트래픽 비율은 어떻게 제어할까?

Canary 배포에서 가장 중요한 것은 새로운 버전으로 전달할 요청의 비율입니다.

예를 들어 다음과 같은 구성을 생각해 보겠습니다.

```text
v1 - 90%

v2 - 10%
```

그런데 단순히 새로운 서버를 한 대 추가했다고 해서 자동으로 10%의 요청이 전달되는 것은 아닙니다.

예를 들어 기존 서버가 3대이고 새로운 서버가 1대라면 전체 4대입니다.

로드밸런서가 각 서버에 동일한 비중으로 요청을 전달한다면 새로운 서버는 단순 계산상 약 25%의 요청을 받을 수 있습니다.

```text
v1 서버 3대

v2 서버 1대

총 4대
```

```text
v2 트래픽 비율

약 25%
```

따라서 **서버 대수와 트래픽 비율을 동일하게 생각해서는 안 됩니다.**

특정 비율을 정확하게 제어하려면 별도의 트래픽 관리 기능을 사용하는 것이 적절합니다.

---

### Nginx를 이용한 가중치 기반 트래픽 분산

Nginx에서는 Upstream 설정의 `weight` 옵션을 이용하여 서버 간 요청 분배 비중을 조절할 수 있습니다.

예를 들어 다음 설정을 생각해 보겠습니다.

```nginx
upstream shop_api {
    server shop-blue:8080 weight=9;
    server shop-green:8080 weight=1;
}

server {
    listen 80;

    location / {
        proxy_pass http://shop_api;

        proxy_http_version 1.1;

        proxy_set_header Host $host;

        proxy_set_header X-Real-IP $remote_addr;

        proxy_set_header X-Forwarded-For
            $proxy_add_x_forwarded_for;

        proxy_set_header X-Forwarded-Proto
            $scheme;
    }
}
```

이 설정에서는 다음과 같은 비중으로 요청을 분산하도록 구성합니다.

```text
Blue

weight = 9
```

```text
Green

weight = 1
```

전체 가중치의 합은 10입니다.

따라서 장기적으로 다음과 비슷한 비율의 요청 분배를 기대할 수 있습니다.

```text
Blue

90%
```

```text
Green

10%
```

다만 정확히 요청 10개 중 1개가 항상 Green으로 전달된다는 의미는 아닙니다.

연결 상태와 요청 분포, 서버 가용성 등에 따라 실제 비율은 달라질 수 있습니다.

또한 이 예제는 기본적인 가중치 기반 분산 방식입니다.

새 버전의 오류율을 자동으로 분석하거나 문제가 발생했을 때 자동으로 비율을 되돌리는 기능까지 포함한 것은 아닙니다.

Nginx는 Upstream의 가중치를 이용한 요청 분산과 설정 Reload를 지원합니다.

---

### Canary 비율을 단계적으로 변경하기

처음에는 다음과 같이 설정했다고 가정하겠습니다.

```nginx
upstream shop_api {
    server shop-blue:8080 weight=9;
    server shop-green:8080 weight=1;
}
```

이는 약 90:10의 비율을 의도한 구성입니다.

새로운 버전이 안정적이라면 다음과 같이 변경할 수 있습니다.

```nginx
upstream shop_api {
    server shop-blue:8080 weight=8;
    server shop-green:8080 weight=2;
}
```

이제 약 80:20의 비율을 의도한 구성입니다.

설정 변경 후에는 다음 명령으로 문법을 검증할 수 있습니다.

```bash
nginx -t
```

설정에 문제가 없다면 다음 명령으로 적용합니다.

```bash
nginx -s reload
```

Nginx는 설정 Reload 과정에서 새로운 Worker를 시작하고 기존 Worker를 정상적으로 종료하도록 처리할 수 있습니다.

하지만 실제 운영 환경에서는 연결 유지, WebSocket, 프록시 Timeout 등도 함께 고려해야 합니다.

또한 설정 변경을 수동으로 반복하는 것은 실수할 가능성이 있습니다.

따라서 규모가 커지면 배포 시스템과 트래픽 제어를 연동하는 구조를 고려할 수 있습니다.

---

### Argo Rollouts의 Canary 전략

Argo Rollouts에서는 다음과 같은 단계적 Canary 전략을 정의할 수 있습니다.

```yaml
strategy:
  canary:
    steps:
      - setWeight: 10

      - pause:
          duration: 5m

      - setWeight: 20

      - pause:
          duration: 5m

      - setWeight: 50

      - pause:
          duration: 10m

      - setWeight: 100
```

이 전략은 다음과 같은 흐름을 의미합니다.

```text
10% 적용

5분 대기
    |
    v
20% 적용

5분 대기
    |
    v
50% 적용

10분 대기
    |
    v
100% 적용
```

여기서 주의해야 할 점이 있습니다.

**Argo Rollouts가 별도의 트래픽 관리 시스템과 연동되어 있지 않다면 `setWeight`는 실제 요청 비율을 정확히 제어하는 방식이 아닐 수 있습니다.**

기본적인 Canary 전략에서는 기존 버전과 새로운 버전의 Replica 수를 조절하여 원하는 비율에 가깝게 구성할 수 있습니다.

예를 들어 전체 Pod가 10개이고 새로운 버전의 비중을 10%로 설정했다면 새로운 버전의 Pod를 1개로 구성할 수 있습니다.

하지만 실제 요청량이 Pod별로 정확하게 균등하게 분산된다는 보장은 없습니다.

따라서 더 정밀한 트래픽 제어가 필요하다면 Ingress Controller나 Service Mesh 등과의 연동을 고려해야 합니다.

또한 단순히 `pause` 시간을 지정했다고 해서 지표 검증이 자동으로 수행되는 것은 아닙니다.

배포 진행 조건을 자동화하려면 별도의 분석 및 승인 구조가 필요합니다.

---

### 무중단 배포에서 가장 많이 놓치는 문제 - 기존 요청은 언제 끝나는가?

새로운 버전으로 트래픽을 전환했다고 가정하겠습니다.

이제 기존 버전에는 새로운 요청을 전달하지 않습니다.

하지만 기존 서버에서는 다음과 같은 작업이 실행 중일 수 있습니다.

```text
주문 생성

결제 승인

파일 업로드

대용량 데이터 조회

외부 API 호출
```

예를 들어 결제 승인이 15초 동안 수행되는 상황을 생각해 보겠습니다.

```text
00초 - 결제 승인 시작

05초 - 새 버전으로 트래픽 전환

06초 - 기존 서버 종료 요청

15초 - 결제 승인 완료 예정
```

만약 기존 서버를 06초에 즉시 종료하면 결제 요청이 중단될 수 있습니다.

따라서 기존 요청이 완료될 시간을 제공해야 합니다.

이때 다음 두 요소가 중요합니다.

**로드밸런서가 기존 서버에 새로운 요청을 전달하지 않도록 해야 합니다.**

**애플리케이션이 기존 요청을 마무리할 수 있어야 합니다.**

어느 한쪽만으로는 충분하지 않을 수 있습니다.

---

### Kubernetes의 Pod 종료 과정

Kubernetes에서 Pod를 종료하면 개념적으로 다음과 같은 과정이 진행됩니다.

```text
Pod 종료 요청
    |
    v
Pod가 종료 상태로 전환
    |
    v
Endpoint 상태 갱신
    |
    v
새 요청 전달 대상에서 제외
    |
    v
PreStop Hook 실행 가능
    |
    v
SIGTERM 전달
    |
    v
Spring Boot Graceful Shutdown
    |
    v
기존 요청 마무리
    |
    v
프로세스 종료
```

실제 종료 과정에서는 여러 작업이 병렬적으로 진행될 수 있으며, Endpoint 정보가 각 구성요소에 전파되는 데 시간이 걸릴 수 있습니다.

따라서 위 흐름을 모든 환경에서 정확히 같은 순서로 진행되는 단일 작업이라고 이해해서는 안 됩니다.

특히 종료 과정에서 중요한 개념이 있습니다.

바로 **Connection Draining**입니다.

Connection Draining은 서버가 종료되는 동안 새로운 요청의 유입을 제한하고 기존 연결이나 요청이 정상적으로 마무리될 수 있도록 처리하는 과정입니다.

이 과정은 애플리케이션과 로드밸런서가 함께 고려해야 합니다.

Kubernetes는 Pod 종료 과정과 Endpoint 상태를 관리하며, 종료 중인 Endpoint는 새로운 트래픽 전달 대상으로 사용되지 않도록 상태가 변경됩니다.

---

### PreStop Hook은 왜 사용할까?

Kubernetes에서는 컨테이너가 종료되기 전에 PreStop Hook을 실행할 수 있습니다.

예를 들어 다음과 같은 설정을 사용할 수 있습니다.

```yaml
lifecycle:
  preStop:
    exec:
      command:
        - sh
        - -c
        - sleep 10
```

이 설정은 컨테이너 종료 과정에서 10초 동안 대기합니다.

왜 이런 설정을 사용할까요?

Pod가 종료 대상으로 표시된 후에도 일부 네트워크 구성요소에는 기존 라우팅 정보가 남아 있을 수 있기 때문입니다.

이때 약간의 대기 시간을 제공하면 새로운 요청이 기존 Pod에 도착할 가능성을 줄이는 데 도움이 될 수 있습니다.

다만 중요한 점이 있습니다.

**PreStop의 `sleep`은 모든 환경에서 반드시 필요한 설정도 아니고, 무중단 배포를 보장하는 기능도 아닙니다.**

또한 PreStop에 사용한 시간도 전체 Pod 종료 유예 시간에 포함됩니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```yaml
terminationGracePeriodSeconds: 60
```

그리고 PreStop에서 10초를 기다립니다.

```yaml
preStop:
  exec:
    command:
      - sh
      - -c
      - sleep 10
```

이 경우 종료 유예 시간 60초와 PreStop 10초를 별도로 더해서 총 70초를 보장하는 구조가 아닙니다.

종료 유예 시간 안에서 PreStop과 애플리케이션 종료 과정이 진행됩니다.

또한 이 예제는 컨테이너 이미지에 `sh`와 `sleep` 명령이 존재한다는 전제가 필요합니다.

Distroless 이미지처럼 Shell이 없는 환경에서는 다른 방식을 사용해야 합니다.

따라서 PreStop은 실제 컨테이너 이미지와 종료 정책에 맞게 구성해야 합니다.

---

### Graceful Shutdown이 모든 요청을 보호할까?

Graceful Shutdown을 설정해도 모든 요청이 반드시 성공하는 것은 아닙니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Spring Boot 종료 대기 시간

30초
```

```text
파일 업로드 처리 시간

60초
```

이 경우 종료 대기 시간이 충분하지 않을 수 있습니다.

또한 다음과 같은 장시간 연결은 별도 고려가 필요합니다.

```text
WebSocket

Server-Sent Events

Streaming Response

장시간 Batch 작업
```

이러한 작업은 일반적인 짧은 HTTP 요청과 생명주기가 다릅니다.

따라서 다음과 같은 전략이 필요할 수 있습니다.

- 새로운 연결은 새로운 서버로 전달
- 기존 연결에는 종료 예정 상태 전달
- 클라이언트의 재연결 지원
- 처리 중인 작업의 상태 저장
- 중복 실행 방지
- 작업 재시도 및 복구 지원

특히 WebSocket이나 SSE에서는 서버를 교체하더라도 기존 연결이 언젠가는 종료될 수 있습니다.

따라서 클라이언트가 재연결하고 필요한 상태를 복구할 수 있도록 설계하는 것이 중요합니다.

---

### 실무에서의 활용 - DB 무중단 마이그레이션

무중단 배포에서 가장 어려운 문제 중 하나는 데이터베이스 변경입니다.

애플리케이션을 여러 대 실행하더라도 데이터베이스는 여러 버전이 공유하는 경우가 많기 때문입니다.

예를 들어 다음과 같은 컬럼을 사용하는 서비스가 있다고 가정하겠습니다.

```sql
CREATE TABLE orders (
    id BIGINT PRIMARY KEY,
    status VARCHAR(30) NOT NULL
);
```

이제 주문 상태를 더 구체적으로 관리하기 위해 새로운 컬럼을 도입하려고 합니다.

새로운 버전에서는 다음 컬럼을 사용합니다.

```text
order_status
```

이때 기존 `status`를 바로 삭제하면 v1이 실패할 수 있습니다.

따라서 점진적인 변경 전략이 필요합니다.

대표적인 접근 방식이 **Expand-Migrate-Contract**입니다.

---

### Expand-Migrate-Contract란?

데이터베이스 스키마를 한 번에 변경하는 대신 여러 단계로 나누어 변경하는 방식입니다.

핵심은 기존 버전과 새로운 버전이 함께 실행되는 기간 동안 호환성을 유지하는 것입니다.

#### 1단계 - Expand

먼저 기존 컬럼을 유지하면서 새로운 컬럼을 추가합니다.

```sql
ALTER TABLE orders
ADD COLUMN order_status VARCHAR(30) NULL;
```

이제 테이블에는 다음 컬럼이 존재합니다.

```text
orders
  |
  |-- id
  |
  |-- status
  |
  └-- order_status
```

v1은 계속 기존 컬럼을 사용합니다.

새로운 버전에서는 점진적으로 새로운 컬럼을 사용할 수 있도록 준비합니다.

#### 2단계 - Migrate

이제 기존 데이터를 새로운 컬럼으로 이전합니다.

예를 들어 다음과 같은 SQL을 사용할 수 있습니다.

```sql
UPDATE orders
SET order_status = status
WHERE order_status IS NULL;
```

위 SQL은 개념을 설명하기 위한 예제입니다.

실제 데이터가 매우 많다면 한 번에 전체 데이터를 변경하는 방식은 부담이 될 수 있습니다.

따라서 대용량 테이블에서는 배치 단위로 나누어 변경하는 방법을 고려해야 합니다.

또한 기존 버전과 새로운 버전이 동시에 데이터를 쓰는 기간에는 두 컬럼의 값이 일관되게 유지되도록 설계해야 합니다.

예를 들어 다음과 같은 호환성 전략을 사용할 수 있습니다.

```text
기존 버전

status 사용
```

```text
호환 버전

status와 order_status를 함께 관리
```

```text
새로운 버전

order_status 사용
```

이때 단순히 새 컬럼만 추가했다고 호환성이 확보되는 것은 아닙니다.

기존 버전이 쓰는 데이터와 새로운 버전이 읽는 데이터가 같은 의미를 유지하도록 해야 합니다.

#### 3단계 - Contract

모든 애플리케이션이 새로운 컬럼을 사용하고, 기존 컬럼에 대한 의존성이 사라졌다면 기존 컬럼을 제거할 수 있습니다.

```sql
ALTER TABLE orders
DROP COLUMN status;
```

하지만 이 단계는 기존 버전으로 롤백할 필요가 없는 시점에 수행해야 합니다.

기존 버전이 여전히 `status`를 사용한다면 삭제 이후 롤백이 어려워질 수 있기 때문입니다.

따라서 전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["기존 스키마"]

    B["새 컬럼 추가"]

    C["기존·신규 버전 호환"]

    D["데이터 이전"]

    E["새 버전 전환"]

    F["기존 버전 의존성 제거 확인"]

    G["기존 컬럼 제거"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
```

이 방식의 핵심은 다음과 같습니다.

**스키마를 변경하는 시점과 기존 스키마를 제거하는 시점을 분리하는 것입니다.**

무중단 배포에서는 애플리케이션뿐 아니라 데이터베이스도 이전 버전과의 호환성을 고려해야 합니다.

---

### API 호환성도 고려해야 한다

DB뿐 아니라 API 계약도 중요합니다.

예를 들어 기존 v1 API가 다음 응답을 반환한다고 가정하겠습니다.

```json
{
  "orderId": 100,
  "status": "PAID"
}
```

그런데 새로운 v2에서 다음과 같이 변경했다고 가정하겠습니다.

```json
{
  "id": 100,
  "orderStatus": "PAID"
}
```

이제 기존 프론트엔드가 다음 필드를 사용한다면 문제가 발생할 수 있습니다.

```javascript
response.status
```

새로운 응답에는 `status` 필드가 없기 때문입니다.

백엔드 서버를 무중단으로 교체하더라도 프론트엔드가 기존 API 계약에 의존하고 있다면 서비스 오류가 발생할 수 있습니다.

따라서 변경 과정에서는 하위 호환성을 고려해야 합니다.

예를 들어 일정 기간 다음 두 필드를 함께 제공할 수 있습니다.

```json
{
  "orderId": 100,
  "status": "PAID",
  "orderStatus": "PAID"
}
```

이후 클라이언트가 새로운 필드를 사용하도록 전환한 뒤 기존 필드를 제거하는 방식입니다.

실제 운영에서는 모바일 앱처럼 사용자가 구버전을 오랫동안 사용하는 경우도 있기 때문에 서버 간 호환성뿐 아니라 클라이언트와의 호환성도 중요합니다.

---

### Canary 배포에서 확인해야 할 모니터링 지표

Canary 배포는 단순히 트래픽 비율을 조절하는 것만으로는 충분하지 않습니다.

새로운 버전이 정상적으로 동작하는지 확인할 수 있어야 합니다.

대표적인 지표는 다음과 같습니다.

| 지표 | 확인할 내용 |
|---|---|
| Error Rate | 새 버전에서 오류가 증가했는가? |
| P95 | 새 버전의 응답 시간이 악화되었는가? |
| P99 | 일부 요청에서 심각한 지연이 발생하는가? |
| RPS | 실제로 예상 비율의 요청이 전달되는가? |
| CPU | 새 버전의 자원 사용량이 증가했는가? |
| Memory | 메모리 사용량이 비정상적으로 증가하는가? |
| GC | GC로 인한 지연이 증가하는가? |
| DB Connection | 커넥션 대기가 증가하는가? |
| Business Metric | 주문 성공률이나 결제 성공률이 감소하는가? |

여기서 중요한 점은 **기존 버전과 새로운 버전의 지표를 분리해서 확인해야 한다**는 것입니다.

예를 들어 전체 서비스의 오류율은 0.5%라고 가정하겠습니다.

하지만 실제 결과는 다음과 같을 수 있습니다.

```text
v1

오류율 0.1%
```

```text
v2

오류율 4.0%
```

새로운 버전이 전체 트래픽의 일부만 처리한다면 전체 오류율에는 문제가 크게 드러나지 않을 수 있습니다.

따라서 애플리케이션 버전별로 지표를 구분해야 합니다.

---

### Prometheus에서 버전별 오류율 확인하기

Spring Boot Actuator와 Micrometer를 사용한다면 HTTP 요청 메트릭을 수집할 수 있습니다.

예를 들어 애플리케이션 버전을 `app_version`이라는 라벨로 기록했다고 가정하겠습니다.

이 라벨은 기본적으로 항상 존재하는 것이 아니라 별도로 구성해야 합니다.

이제 다음과 같은 PromQL을 사용할 수 있습니다.

```promql
sum(
    rate(
        http_server_requests_seconds_count{
            app_version="v2",
            status=~"5.."
        }[5m]
    )
)
/
clamp_min(
    sum(
        rate(
            http_server_requests_seconds_count{
                app_version="v2"
            }[5m]
        )
    ),
    0.000001
)
```

이 쿼리는 v2 버전의 전체 HTTP 요청 중 5xx 응답의 비율을 계산합니다.

다만 실제 메트릭 이름과 라벨은 Spring Boot, Micrometer, Prometheus 설정에 따라 달라질 수 있습니다.

또한 이 값은 HTTP 5xx 비율입니다.

비즈니스 관점의 주문 실패율이나 결제 실패율과 반드시 일치하는 것은 아닙니다.

따라서 중요한 서비스에서는 다음과 같은 지표도 함께 관리하는 것이 좋습니다.

```text
주문 생성 성공률

결제 승인 성공률

로그인 성공률

쿠폰 발급 성공률

외부 API 호출 실패율
```

---

### Canary 진행 여부를 결정하는 기준

Canary 배포는 단순히 다음과 같이 구성할 수도 있습니다.

```text
10% 적용

5분 대기

20% 적용
```

하지만 이 방식에는 문제가 있습니다.

5분이 지났다고 해서 새로운 버전이 정상이라는 보장은 없기 때문입니다.

따라서 각 단계의 통과 기준을 정의하는 것이 좋습니다.

예를 들어 다음과 같은 기준을 생각할 수 있습니다.

| 항목 | 예시 통과 기준 |
|---|---|
| HTTP 5xx 오류율 | 1% 미만 |
| P95 | 500ms 이하 |
| P99 | 1,000ms 이하 |
| 주문 성공률 | 기존 버전 대비 유의미한 악화 없음 |
| 메모리 | 지속적으로 증가하는 이상 패턴 없음 |
| DB 오류 | 새로운 버전에서 비정상 증가 없음 |

이 값들은 설명을 위한 예시입니다.

서비스의 실제 성능 목표와 오류 허용 범위에 따라 조정해야 합니다.

또한 다음과 같은 조건도 필요합니다.

**지표를 판단할 만큼 충분한 요청 수가 존재하는가?**

예를 들어 새로운 버전에 요청이 10건만 전달되었다고 가정하겠습니다.

이 중 1건이 실패하면 오류율은 10%입니다.

하지만 요청이 10건뿐이라면 해당 수치만으로 새로운 버전의 일반적인 오류율을 정확하게 판단하기 어려울 수 있습니다.

따라서 배포 판단에는 시간뿐 아니라 관측한 요청 수와 통계적인 변동성도 고려해야 합니다.

---

### 배포 전략과 무중단 여부는 별개의 문제다

여기까지 살펴보면 한 가지 중요한 사실을 알 수 있습니다.

**Blue-Green, Rolling, Canary 중 어떤 전략을 사용하느냐만으로 무중단 배포가 완성되는 것은 아닙니다.**

예를 들어 Rolling 배포를 사용하더라도 Readiness를 잘못 설정하면 준비되지 않은 서버로 요청이 전달될 수 있습니다.

Blue-Green 배포를 사용하더라도 DB 스키마가 호환되지 않으면 기존 환경으로 롤백할 수 없을 수 있습니다.

Canary 배포를 사용하더라도 새로운 버전의 오류율을 확인하지 않으면 문제가 발생하는 상태에서 전체 트래픽으로 확대할 수 있습니다.

따라서 배포 전략은 무중단 배포를 구성하는 하나의 요소일 뿐입니다.

실제 운영에서는 다음 구조가 함께 필요합니다.

```mermaid
flowchart TD
    A["배포 시작"]

    B["새 버전 실행"]

    C["Readiness Check"]

    D{"준비 완료?"}

    E["트래픽 전환"]

    F["메트릭 모니터링"]

    G{"성능 및 오류 기준 만족?"}

    H["배포 확대"]

    I["트래픽 복귀 또는 롤백"]

    J["기존 요청 마무리"]

    K["기존 서버 종료"]

    L["배포 완료"]

    A --> B
    B --> C
    C --> D

    D -->|"NO"| C
    D -->|"YES"| E

    E --> F
    F --> G

    G -->|"NO"| I
    G -->|"YES"| H

    H --> J
    J --> K
    K --> L
```

위 구조는 전체 배포 과정을 개념적으로 나타낸 것입니다.

실제 Blue-Green과 Rolling, Canary에서는 트래픽 전환과 기존 서버 종료의 시점이 달라질 수 있습니다.

하지만 핵심 원리는 같습니다.

**준비되지 않은 서버에 요청을 보내지 않고, 기존 요청을 중단하지 않으며, 문제가 발생하면 안전하게 복구할 수 있어야 합니다.**

---

### 실무에서 무중단 배포를 설계할 때 고려할 사항

#### 1. Readiness와 Liveness를 반드시 구분한다

새로운 서버가 실행되었다는 사실만으로 트래픽을 전달해서는 안 됩니다.

실제 요청을 처리할 준비가 되었는지 확인해야 합니다.

또한 외부 DB 장애처럼 모든 인스턴스가 공유하는 문제를 Liveness 실패로 연결하면 모든 서버가 재시작되는 문제가 발생할 수 있습니다.

따라서 두 상태를 분리해서 관리하는 것이 중요합니다.

#### 2. 배포 중 필요한 추가 서버 용량을 계산한다

Rolling 배포라면 `maxSurge`에 필요한 자원이 있어야 합니다.

Blue-Green 배포라면 두 환경을 동시에 운영할 수 있는 자원이 필요할 수 있습니다.

Canary 배포에서도 기존 버전과 새로운 버전의 자원 사용량을 함께 고려해야 합니다.

특히 CPU뿐 아니라 메모리와 DB 커넥션 수까지 확인해야 합니다.

#### 3. Graceful Shutdown 시간을 실제 요청 처리 시간에 맞춘다

모든 API가 100ms 안에 끝나는 것은 아닙니다.

파일 업로드나 대용량 조회, 외부 API 호출은 시간이 오래 걸릴 수 있습니다.

따라서 실제 요청 처리 시간과 Timeout 정책을 고려하여 종료 대기 시간을 설정해야 합니다.

#### 4. 로드밸런서의 Connection Draining을 확인한다

애플리케이션에서 Graceful Shutdown을 설정했다고 해서 로드밸런서가 자동으로 모든 기존 연결을 안전하게 처리하는 것은 아닙니다.

로드밸런서의 대상 제거 정책과 연결 종료 정책도 함께 확인해야 합니다.

#### 5. 기존 버전과 새로운 버전의 API 호환성을 유지한다

Rolling과 Canary에서는 두 버전이 동시에 실행될 수 있습니다.

따라서 API 응답 형식을 변경할 때 기존 프론트엔드나 모바일 앱이 정상적으로 동작하는지 고려해야 합니다.

#### 6. DB 변경은 Expand-Migrate-Contract 방식으로 검토한다

스키마 변경을 한 번에 수행하면 기존 버전이 실패할 수 있습니다.

새로운 컬럼을 먼저 추가하고, 데이터와 애플리케이션을 점진적으로 전환한 뒤 기존 컬럼을 제거하는 방식이 안전할 수 있습니다.

#### 7. 세션 상태를 특정 인스턴스에만 저장하지 않는다

로그인 세션을 특정 서버의 메모리에만 저장한다면 서버가 교체될 때 사용자가 로그아웃되는 문제가 발생할 수 있습니다.

따라서 Redis 기반 세션 저장소나 적절한 인증 구조를 고려할 수 있습니다.

다만 JWT를 사용한다고 해서 모든 사용자 상태 문제가 자동으로 해결되는 것은 아닙니다.

#### 8. 결제와 주문 API는 멱등성을 확보한다

배포 중 응답이 끊겼지만 실제 작업은 완료되는 상황이 발생할 수 있습니다.

이때 사용자가 같은 요청을 다시 보내더라도 중복 주문이나 중복 결제가 발생하지 않도록 설계해야 합니다.

예를 들어 Idempotency Key와 고유 제약 조건 등을 사용할 수 있습니다.

#### 9. 비동기 작업은 HTTP 요청과 별도로 관리한다

Spring Boot에서 `@Async`나 메시지 큐 Consumer를 사용하는 경우 HTTP 요청을 마무리하는 것만으로는 충분하지 않을 수 있습니다.

배포 중 Consumer를 중지하는 방식과 처리 중인 메시지의 완료, Ack 또는 재처리 정책을 별도로 고려해야 합니다.

#### 10. 스케줄러와 배치 작업의 중복 실행을 방지한다

새로운 버전과 기존 버전이 동시에 실행되면 스케줄러가 중복으로 실행될 수 있습니다.

예를 들어 동일한 정산 배치가 두 인스턴스에서 동시에 실행되는 상황입니다.

따라서 분산 락이나 단일 실행 보장 구조 등을 고려해야 합니다.

#### 11. 새로운 버전의 지표를 별도로 수집한다

Canary 배포에서는 기존 버전과 새로운 버전의 오류율과 응답 시간을 구분해야 합니다.

전체 서비스의 평균값만 확인하면 일부 새로운 버전에서 발생하는 문제를 놓칠 수 있습니다.

#### 12. 배포 전에 롤백 조건을 정의한다

배포 이후 문제가 발생했을 때 어떤 기준으로 이전 버전으로 돌아갈지 미리 정해야 합니다.

예를 들어 다음과 같은 조건입니다.

```text
HTTP 5xx 오류율 급증

주문 성공률 급감

P99 응답 시간 급격한 증가

데이터 정합성 오류 발견
```

또한 실제 롤백 명령과 이전 이미지의 사용 가능 여부까지 확인해야 합니다.

#### 13. 배포 이후에도 일정 시간 모니터링한다

배포가 성공했다는 메시지가 출력되었다고 해서 모든 검증이 끝난 것은 아닙니다.

일부 문제는 실제 트래픽이 누적된 뒤에 나타날 수 있습니다.

예를 들어 메모리 누수나 특정 사용자 조건에서 발생하는 오류가 있습니다.

따라서 배포 이후에도 일정 시간 지표를 관찰하는 것이 좋습니다.

#### 14. 배포 전후의 주요 사용자 흐름을 검증한다

Health Check가 성공했다고 해서 모든 기능이 정상적으로 동작한다고 볼 수는 없습니다.

따라서 다음과 같은 핵심 기능을 검증할 수 있습니다.

```text
로그인

상품 검색

장바구니 추가

주문 생성

결제 승인

주문 내역 조회
```

이러한 검증은 자동화된 Smoke Test나 E2E 테스트로 구성할 수 있습니다.

특히 배포 전략과 QA 자동화를 연결하면 새로운 서버가 준비된 이후 실제 사용자 흐름까지 검증한 뒤 트래픽을 확대하는 구조를 만들 수 있습니다.

---

### 배포 전략은 어떻게 선택해야 할까?

세 가지 배포 전략 중 하나가 항상 가장 좋은 것은 아닙니다.

서비스의 특성에 따라 적절한 전략이 달라집니다.

#### 상황 1. 추가 인프라 비용이 제한적이고 서버가 여러 대인 경우

Rolling 배포를 우선 고려할 수 있습니다.

일부 서버만 추가하거나 교체하면서 배포할 수 있기 때문입니다.

다만 배포 과정에서 두 버전이 동시에 실행된다는 점을 고려해야 합니다.

#### 상황 2. 빠른 트래픽 전환과 기존 환경 복구가 중요한 경우

Blue-Green 배포를 고려할 수 있습니다.

새로운 환경을 미리 검증한 뒤 트래픽을 전환할 수 있기 때문입니다.

다만 두 환경을 동시에 운영하는 비용과 데이터 호환성을 고려해야 합니다.

#### 상황 3. 새로운 기능의 실제 사용자 영향을 점진적으로 확인해야 하는 경우

Canary 배포를 고려할 수 있습니다.

일부 트래픽에 먼저 적용하고 오류율과 응답 시간 등을 확인한 뒤 점진적으로 확대할 수 있기 때문입니다.

다만 트래픽 제어 기능과 버전별 모니터링이 필요합니다.

#### 상황 4. 결제·주문처럼 데이터 정합성이 매우 중요한 경우

배포 전략과 별개로 DB 호환성과 멱등성, 롤백 가능성을 우선 검토해야 합니다.

Blue-Green을 사용하더라도 데이터베이스가 잘못 변경되면 기존 버전으로 복구하지 못할 수 있기 때문입니다.

#### 상황 5. WebSocket이나 장시간 연결이 많은 서비스

Connection Draining과 클라이언트 재연결 전략을 함께 고려해야 합니다.

단순한 HTTP API 서버와는 종료 방식이 다를 수 있습니다.

---

### 무중단 배포 체크리스트

실제 운영 환경에서 배포하기 전에 다음 항목을 점검할 수 있습니다.

| 영역 | 확인 항목 |
|---|---|
| 새 서버 준비 | Spring Boot가 정상적으로 초기화되었는가? |
| 새 서버 준비 | Readiness Probe가 정상적으로 동작하는가? |
| 새 서버 준비 | 핵심 API의 Smoke Test를 통과했는가? |
| 트래픽 전환 | 준비되지 않은 서버에 요청이 전달되지 않는가? |
| 트래픽 전환 | 로드밸런서의 라우팅 변경이 정상적으로 이루어지는가? |
| 기존 요청 처리 | Graceful Shutdown이 설정되어 있는가? |
| 기존 요청 처리 | 종료 유예 시간이 충분한가? |
| 기존 요청 처리 | 장시간 연결과 비동기 작업을 고려했는가? |
| 여유 자원 | 배포 중 필요한 추가 CPU·메모리를 확보했는가? |
| 여유 자원 | DB Connection Pool에 추가 부하가 발생하지 않는가? |
| API 호환성 | 기존 클라이언트가 새로운 API를 사용할 수 있는가? |
| DB 호환성 | 기존·신규 애플리케이션이 같은 DB에서 동작할 수 있는가? |
| DB 호환성 | 롤백 이후에도 기존 버전이 데이터를 처리할 수 있는가? |
| 모니터링 | 버전별 오류율과 응답 시간을 확인할 수 있는가? |
| 모니터링 | 주요 비즈니스 지표를 확인할 수 있는가? |
| 롤백 | 이전 이미지와 설정이 보관되어 있는가? |
| 롤백 | 롤백 절차가 검증되어 있는가? |
| 배포 후 검증 | 주요 사용자 흐름이 정상적으로 동작하는가? |
| 배포 후 검증 | 일정 시간 동안 이상 지표가 없는가? |

이 체크리스트에서 중요한 것은 모든 항목을 기계적으로 적용하는 것이 아닙니다.

서비스의 구조와 사용자에게 미치는 영향을 기준으로 필요한 항목을 선택해야 합니다.

---

### 정리

무중단 배포는 새로운 버전을 배포하는 동안에도 사용자가 서비스를 계속 이용할 수 있도록 하는 배포 방식입니다.

기존 서버를 먼저 종료한 뒤 새로운 서버를 실행하면 그 사이에 요청을 처리하지 못하는 시간이 발생할 수 있습니다.

이러한 문제를 줄이기 위한 기본 원리는 다음과 같습니다.

```text
기존 서버 요청 처리
        |
        v
새로운 서버 실행
        |
        v
새로운 서버 준비 확인
        |
        v
트래픽 전환
        |
        v
기존 서버의 요청 마무리
        |
        v
기존 서버 종료
```

이 원리를 구현하는 대표적인 전략으로 Blue-Green, Rolling, Canary가 있습니다.

Blue-Green은 기존 환경과 새로운 환경을 분리하여 준비한 뒤 요청을 전환합니다.

Rolling은 기존 서버를 일정 수량씩 새로운 버전으로 교체합니다.

Canary는 새로운 버전에 일부 트래픽을 먼저 전달하고, 상태를 확인하면서 점진적으로 확대합니다.

세 전략의 핵심 차이는 다음과 같습니다.

| 전략 | 핵심 |
|---|---|
| Blue-Green | 새 환경을 준비한 뒤 트래픽 전환 |
| Rolling | 서버를 순차적으로 교체 |
| Canary | 새 버전의 트래픽 비중을 점진적으로 확대 |

하지만 이 중 어떤 전략을 사용하더라도 다음 네 가지 조건을 고려해야 합니다.

**첫 번째는 준비 확인입니다.**

새로운 서버가 실행되었다는 사실만으로 트래픽을 전달해서는 안 됩니다.

Readiness Check를 통해 실제 요청을 처리할 준비가 되었는지 확인해야 합니다.

**두 번째는 기존 요청 마무리입니다.**

새로운 서버로 트래픽을 전환한 뒤에도 기존 서버에는 처리 중인 요청이 존재할 수 있습니다.

따라서 Graceful Shutdown과 Connection Draining을 고려해야 합니다.

**세 번째는 충분한 여유 자원입니다.**

배포 과정에서는 기존 서버와 새로운 서버가 동시에 실행될 수 있습니다.

이때 필요한 CPU와 메모리, DB 커넥션 등의 자원을 확보해야 합니다.

**네 번째는 API와 데이터베이스의 호환성입니다.**

무중단 배포에서는 기존 버전과 새로운 버전이 동시에 실행되거나 이전 버전으로 롤백할 수 있어야 합니다.

따라서 API 계약과 데이터베이스 스키마 변경을 신중하게 설계해야 합니다.

특히 데이터베이스 컬럼을 변경할 때는 새로운 컬럼을 먼저 추가하고, 데이터를 이전하고, 기존 버전의 의존성을 제거한 뒤 기존 컬럼을 삭제하는 Expand-Migrate-Contract 전략을 고려할 수 있습니다.

실제 운영 환경에서는 Spring Boot Actuator를 통한 Readiness Check와 Graceful Shutdown을 활용하고, Kubernetes의 Rolling Update 또는 Argo Rollouts를 이용해 배포 전략을 구현할 수 있습니다.

또한 Nginx나 별도의 트래픽 관리 시스템을 이용해 새로운 버전의 트래픽 비율을 제어할 수 있습니다.

여기서 가장 중요한 사실은 다음과 같습니다.

**무중단 배포는 서버를 두 대 실행하는 기술이 아니라, 새로운 버전의 준비 상태와 기존 요청의 종료, 트래픽 전환, 데이터 호환성, 롤백까지 하나의 흐름으로 관리하는 운영 전략입니다.**

#### 한 줄 요약

**무중단 배포는 기존 서버가 요청을 처리하는 동안 새로운 서버를 준비하고, Readiness를 확인한 뒤 트래픽을 안전하게 전환하며, 기존 요청은 Graceful Shutdown으로 마무리하는 방식이다. 대표적인 전략으로 Blue-Green, Rolling, Canary가 있으며, 실제 안정성을 확보하려면 서버 여유 용량과 API·DB 호환성, 모니터링 및 롤백 전략까지 함께 설계해야 한다.**
