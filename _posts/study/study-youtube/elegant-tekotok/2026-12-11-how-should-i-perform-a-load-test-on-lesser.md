---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 레서의 부하테스트, 어떻게 해야 할까요?
date: '2026-12-11 00:00:00 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 레서의 부하테스트, 어떻게 해야 할까요?
[https://youtu.be/P7zg9TLUjJ8?si=IahpPz8hvfrd1vRu](https://youtu.be/P7zg9TLUjJ8?si=IahpPz8hvfrd1vRu)

# 레서의 부하테스트, 어떻게 해야 할까요?
* toc
{:toc}

---


### 부하 테스트 완벽 이해 - 성능 목표 설정부터 k6, P95·P99, 병목 분석과 Spring Boot 성능 개선까지

백엔드 서비스를 개발하면서 한 번쯤 다음과 같은 고민을 하게 됩니다.

**현재 개발한 서버는 얼마나 많은 요청을 처리할 수 있을까?**

예를 들어 Spring Boot로 쇼핑 서비스를 개발했다고 가정하겠습니다.

상품 조회, 장바구니, 주문 생성, 결제, 주문 내역 조회 기능을 구현했습니다.

개발 환경에서 API를 호출하면 정상적으로 응답합니다.

```text
GET /api/products/1

HTTP/1.1 200 OK

Response Time: 35ms
```

응답 시간이 35ms라면 충분히 빠른 것처럼 보입니다.

그런데 실제 서비스에 사용자가 1,000명 접속하면 어떻게 될까요?

사용자가 동시에 상품을 조회하고 주문을 생성한다면 여전히 35ms 안에 응답할 수 있을까요?

데이터베이스 커넥션이 부족해지지는 않을까요?

CPU 사용률이 급격히 증가하거나 GC로 인해 응답이 지연될 가능성은 없을까요?

단일 요청이 빠르게 처리된다는 사실만으로 이러한 질문에 답할 수는 없습니다.

실제 서비스에서는 여러 요청이 동시에 발생하기 때문입니다.

```mermaid
flowchart TD
    A["사용자 1"]
    B["사용자 2"]
    C["사용자 3"]
    D["사용자 N"]

    E["Load Balancer"]

    F["Spring Boot"]

    G["HikariCP"]

    H["Database"]

    A --> E
    B --> E
    C --> E
    D --> E

    E --> F
    F --> G
    G --> H
```

여러 사용자가 동시에 요청하면 애플리케이션과 데이터베이스는 제한된 자원을 공유하게 됩니다.

따라서 요청이 많아질수록 다음과 같은 현상이 발생할 수 있습니다.

- CPU 사용률 증가
- JVM Heap 메모리 사용량 증가
- GC 발생 빈도 증가
- Thread Pool 고갈
- DB Connection Pool 대기 증가
- 데이터베이스 Lock 경합
- Slow Query 증가
- 외부 API 응답 지연
- 요청 Timeout 및 오류 발생

이러한 문제가 어느 정도의 트래픽에서 발생하는지 확인하고, 예상되는 사용량에서도 서비스가 안정적으로 동작하는지 검증하기 위해 사용하는 것이 **부하 테스트(Load Testing)**입니다.

하지만 부하 테스트를 단순히 많은 요청을 보내는 작업으로 이해하면 중요한 부분을 놓칠 수 있습니다.

예를 들어 다음과 같은 결과가 나왔다고 가정하겠습니다.

```text
가상 사용자: 300명

총 요청 수: 100,000건

평균 응답 시간: 120ms
```

이 결과만으로 서비스의 성능이 좋다고 판단할 수 있을까요?

그렇지 않습니다.

다음과 같은 정보가 빠져 있기 때문입니다.

```text
테스트한 API는 무엇인가?

실제 사용자의 행동과 유사한가?

초당 몇 건의 요청을 처리했는가?

P95, P99 응답 시간은 얼마인가?

오류는 얼마나 발생했는가?

CPU와 메모리 사용률은 얼마인가?

DB 커넥션 대기는 발생하지 않았는가?

테스트한 부하는 실제 예상 트래픽과 어떤 관계가 있는가?
```

부하 테스트에서 중요한 것은 테스트 도구가 생성한 요청 수 자체가 아닙니다.

**우리 서비스가 예상한 트래픽을 목표한 응답 시간과 오류율 안에서 처리할 수 있는지 확인하는 것**입니다.

이번 글에서는 부하 테스트의 개념부터 목표 설정, 시나리오 작성, k6 구현, 지표 분석, 병목 개선까지 순서대로 살펴보겠습니다.

---

### 개념

#### 성능 테스트(Performance Testing)란?

성능 테스트는 시스템이 특정 조건에서 얼마나 빠르고 안정적으로 동작하는지 확인하는 테스트입니다.

일반적인 기능 테스트와 목적이 다릅니다.

예를 들어 다음 API가 있다고 가정하겠습니다.

```http
POST /api/orders
Content-Type: application/json

{
  "productId": 100,
  "quantity": 1
}
```

기능 테스트에서는 다음 사항을 검증합니다.

```text
정상적인 주문 요청인가?

주문이 생성되었는가?

재고가 올바르게 차감되었는가?

주문 데이터가 DB에 저장되었는가?
```

반면 성능 테스트에서는 다음 사항을 검증합니다.

```text
초당 100건의 주문을 처리할 수 있는가?

응답 시간 P95가 500ms 이하인가?

오류율이 1% 미만인가?

동시 요청이 증가해도 DB 커넥션이 부족하지 않은가?

장시간 실행해도 응답 시간이 악화되지 않는가?
```

즉, 기능 테스트가 **시스템이 올바르게 동작하는가**를 검증한다면, 성능 테스트는 **정해진 부하 조건에서 얼마나 빠르고 안정적으로 동작하는가**를 검증합니다.

두 테스트는 서로 보완적인 관계입니다.

---

### 성능 테스트의 종류

성능 테스트는 목적에 따라 여러 유형으로 나눌 수 있습니다.

대표적으로 다음 네 가지가 있습니다.

| 종류 | 주요 목적 | 대표적인 상황 |
|---|---|---|
| Load Testing | 예상 트래픽에서의 성능 검증 | 평상시 및 예상 피크 트래픽 |
| Stress Testing | 시스템의 처리 한계 확인 | 수용 가능한 부하를 초과하는 요청 |
| Spike Testing | 급격한 트래픽 변화에 대한 대응 확인 | 티켓팅, 선착순 이벤트 |
| Soak Testing | 장시간 실행 시 안정성 검증 | 메모리 누수, 장기적인 성능 저하 |

각각의 특징을 자세히 살펴보겠습니다.

#### Load Testing - 부하 테스트

부하 테스트는 예상되는 트래픽에서 시스템이 목표한 성능을 만족하는지 확인합니다.

예를 들어 서비스의 예상 피크 트래픽이 100 RPS라고 가정하겠습니다.

이때 다음 기준을 설정할 수 있습니다.

```text
목표 처리량: 100 RPS

P95 응답 시간: 500ms 이하

P99 응답 시간: 1,000ms 이하

오류율: 1% 미만
```

이 조건에서 실제 요청을 발생시키고 시스템이 목표를 만족하는지 확인합니다.

부하 테스트의 핵심 질문은 다음과 같습니다.

> 예상된 사용량에서도 서비스가 요구하는 성능을 유지할 수 있는가?

#### Stress Testing - 스트레스 테스트

스트레스 테스트는 시스템의 처리 한계를 확인합니다.

예를 들어 다음과 같이 부하를 증가시킬 수 있습니다.

```text
100 RPS
   |
   v
200 RPS
   |
   v
300 RPS
   |
   v
500 RPS
   |
   v
800 RPS
```

어느 지점부터 응답 시간이 급격히 증가하는지, 오류가 발생하는지 확인합니다.

또한 처리 한계를 초과했을 때 서비스가 어떻게 동작하는지도 중요합니다.

예를 들어 다음과 같은 상황을 검증할 수 있습니다.

- 요청이 무한정 대기하지 않는가?
- 적절한 Timeout이 발생하는가?
- 일부 요청 실패가 전체 서비스 장애로 이어지지 않는가?
- 부하가 줄어들면 정상 상태로 회복하는가?

즉, 스트레스 테스트는 단순히 서버를 장애 상태로 만드는 것이 아니라 **한계를 확인하고 한계를 초과한 상황에서의 동작을 검증하는 과정**입니다.

#### Spike Testing - 스파이크 테스트

스파이크 테스트는 짧은 시간에 트래픽이 급격하게 증가하거나 감소하는 상황을 검증합니다.

예를 들어 콘서트 티켓 예매 서비스를 생각해 보겠습니다.

```text
예매 시작 전

20 RPS
```

```text
예매 시작 순간

2,000 RPS
```

```text
예매 마감 이후

50 RPS
```

이러한 상황에서는 평균적인 트래픽보다 순간적인 요청 집중이 중요합니다.

특히 다음과 같은 문제를 확인할 수 있습니다.

- 순간적으로 Thread Pool이 고갈되는가?
- DB Connection Pool에 요청이 몰리는가?
- Rate Limiting이 정상적으로 동작하는가?
- 대기열이나 캐시가 요청 급증을 완화하는가?
- 트래픽 감소 이후 시스템이 회복하는가?

#### Soak Testing - 내구성 테스트

내구성 테스트는 일정한 부하를 장시간 유지하면서 시스템의 안정성을 검증합니다.

예를 들어 다음과 같이 실행할 수 있습니다.

```text
목표 부하: 100 RPS

유지 시간: 6시간
```

처음 10분 동안 정상적으로 동작하더라도 3시간이 지난 뒤 문제가 발생할 수 있습니다.

대표적인 원인은 다음과 같습니다.

```text
메모리 누수

커넥션 반환 누락

스레드 누적

캐시 데이터 증가

GC 지연 증가

임시 파일 누적
```

따라서 단시간의 부하 테스트만으로 장시간 운영 안정성을 보장할 수는 없습니다.

---

### 왜 사용하는가?

#### 부하 테스트의 목적은 서비스의 성능 목표를 검증하는 것이다

부하 테스트를 시작할 때 가장 먼저 해야 할 일은 도구를 선택하는 것이 아닙니다.

다음 질문에 답하는 것입니다.

**우리 서비스는 어떤 트래픽에서 어느 정도의 성능을 제공해야 할까?**

예를 들어 다음과 같은 목표를 설정할 수 있습니다.

```text
예상 사용자: 300 VU

목표 처리량: 별도 측정 및 산정

P95 응답 시간: 500ms 이하

P99 응답 시간: 1,000ms 이하

HTTP 요청 오류율: 1% 미만

CPU 사용률: 목표 구간에서 지속적인 포화 상태가 아닐 것
```

여기서 주의해야 할 점이 있습니다.

위 수치는 모든 서비스에 적용해야 하는 표준값이 아닙니다.

설명을 위한 예시입니다.

실제 목표는 서비스의 특성과 사용자 경험, 트래픽, 운영 환경을 기준으로 정해야 합니다.

예를 들어 상품 검색 API와 결제 API는 동일한 기준이 적절하지 않을 수 있습니다.

| API | 중요한 특성 |
|---|---|
| 상품 검색 | 많은 조회 요청을 빠르게 처리 |
| 상품 상세 조회 | 응답 속도와 캐시 효율 |
| 주문 생성 | 응답 시간과 데이터 일관성 |
| 결제 승인 | 정확성, 장애 대응, 중복 처리 방지 |
| 주문 내역 조회 | 조회 성능과 데이터 규모 |

따라서 API의 중요도에 따라 서로 다른 성능 목표를 설정할 수 있습니다.

---

### 주요 특징

#### 부하 테스트에서 확인해야 할 핵심 지표

부하 테스트에서는 여러 지표를 함께 살펴봐야 합니다.

대표적인 지표는 다음과 같습니다.

| 지표 | 의미 | 확인할 내용 |
|---|---|---|
| VU | 가상 사용자 수 | 몇 명의 사용자를 시뮬레이션하는가? |
| RPS | 초당 HTTP 요청 수 | 초당 몇 건의 요청을 처리하는가? |
| TPS | 초당 트랜잭션 수 | 초당 몇 건의 업무 단위가 완료되는가? |
| Latency | 요청 응답 시간 | 응답에 얼마나 오래 걸리는가? |
| P95 | 95번째 백분위 응답 시간 | 느린 요청이 어느 정도 발생하는가? |
| P99 | 99번째 백분위 응답 시간 | 상위 지연 구간은 얼마나 느린가? |
| Error Rate | 오류율 | 요청 중 얼마나 실패하는가? |
| CPU Usage | CPU 사용률 | CPU가 병목에 가까워졌는가? |
| Memory Usage | 메모리 사용량 | 메모리 압박이나 누수가 있는가? |
| GC | 가비지 컬렉션 | GC가 지연에 영향을 주는가? |
| Connection Pool | DB 연결 풀 | 커넥션 대기가 발생하는가? |

이 지표들은 각각 다른 관점에서 시스템의 상태를 설명합니다.

따라서 하나의 지표만으로 성능을 판단하는 것은 위험합니다.

---

### RPS(Requests Per Second)란?

RPS는 초당 처리한 HTTP 요청 수를 의미합니다.

예를 들어 10초 동안 1,000개의 HTTP 요청을 처리했다고 가정하겠습니다.

평균 RPS는 다음과 같습니다.

\[
RPS=\frac{총\ HTTP\ 요청\ 수}{측정\ 시간}
\]

따라서 다음과 같습니다.

\[
RPS=\frac{1000}{10}=100
\]

즉, 평균 처리량은 100 RPS입니다.

```text
10초 동안 처리한 요청

1,000건

평균 RPS

100
```

RPS는 HTTP API 서버의 처리량을 평가할 때 유용합니다.

하지만 주의해야 할 점이 있습니다.

**RPS가 높다고 해서 반드시 서비스 성능이 좋은 것은 아닙니다.**

예를 들어 다음 두 시스템을 비교하겠습니다.

| 구분 | 시스템 A | 시스템 B |
|---|---:|---:|
| RPS | 500 | 500 |
| P95 | 200ms | 2,000ms |
| 오류율 | 0.1% | 5% |

두 시스템의 RPS는 동일합니다.

하지만 시스템 B는 응답 시간이 느리고 오류율도 높습니다.

따라서 처리량뿐 아니라 응답 시간과 오류율을 함께 확인해야 합니다.

---

### TPS(Transactions Per Second)란?

TPS는 초당 처리한 트랜잭션 수를 의미합니다.

다만 TPS라는 용어는 맥락에 따라 의미가 달라질 수 있습니다.

예를 들어 데이터베이스에서는 초당 완료된 DB 트랜잭션 수를 의미할 수 있습니다.

반면 비즈니스 성능 측정에서는 주문 생성이나 결제 완료와 같은 하나의 업무 단위를 트랜잭션으로 정의할 수도 있습니다.

예를 들어 주문 하나를 생성하는 과정에서 다음 API가 호출된다고 가정하겠습니다.

```text
장바구니 조회

쿠폰 조회

주문 생성

결제 요청

주문 상태 조회
```

이때 HTTP 요청은 총 5개입니다.

하지만 비즈니스 관점에서는 하나의 주문 처리 과정일 수 있습니다.

따라서 다음과 같이 구분할 수 있습니다.

```text
HTTP 요청

5건
```

```text
비즈니스 트랜잭션

1건
```

즉, 다음과 같이 이해해야 합니다.

**RPS와 TPS는 측정 대상이 다르므로 항상 같은 값이 되는 것은 아닙니다.**

부하 테스트를 설계할 때는 TPS가 정확히 어떤 작업의 완료를 의미하는지 먼저 정의해야 합니다.

---

### VU(Virtual User)란?

VU는 Virtual User의 약자로, 부하 테스트 도구에서 가상의 사용자를 표현하는 단위입니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```text
Virtual Users = 300
```

이는 300명의 가상 사용자가 테스트 시나리오를 실행하도록 구성했다는 의미입니다.

하지만 다음과 같이 해석해서는 안 됩니다.

```text
300 VU = 300 RPS
```

이 두 값은 다릅니다.

가상 사용자 한 명이 1초에 한 번 요청할 수도 있고, 5초에 한 번 요청할 수도 있기 때문입니다.

예를 들어 다음과 같은 사용자 행동을 생각해 보겠습니다.

```text
상품 검색

2초 동안 결과 확인

상품 상세 조회

3초 동안 상품 정보 확인

장바구니 추가
```

이 사용자는 계속해서 HTTP 요청만 보내는 것이 아닙니다.

사용자가 정보를 읽거나 다음 행동을 결정하는 시간도 존재합니다.

이러한 시간을 **Think Time**이라고 합니다.

따라서 300명의 가상 사용자가 존재하더라도 실제 발생하는 RPS는 요청 횟수와 응답 시간, Think Time 등에 따라 달라집니다.

---

### VU와 RPS의 관계

가상 사용자 수와 처리량의 관계를 단순한 예제로 살펴보겠습니다.

사용자 한 명이 다음 행동을 반복한다고 가정하겠습니다.

```text
HTTP 요청 1회
    |
    v
응답 대기
    |
    v
Think Time 3초
    |
    v
다음 요청
```

HTTP 요청의 평균 응답 시간이 1초라고 가정하겠습니다.

그러면 사용자 한 명이 한 번의 작업을 반복하는 데 약 4초가 걸립니다.

```text
응답 시간: 1초

Think Time: 3초

전체 반복 시간: 4초
```

가상 사용자가 100명이라면 단순한 정상 상태에서 다음과 같이 추정할 수 있습니다.

\[
RPS\approx\frac{100}{4}
\]

\[
RPS\approx25
\]

즉, 100명의 가상 사용자로 약 25 RPS가 발생할 수 있습니다.

여기서 응답 시간이 3초로 증가하면 어떻게 될까요?

```text
응답 시간: 3초

Think Time: 3초

전체 반복 시간: 6초
```

같은 100명의 가상 사용자라도 다음과 같이 됩니다.

\[
RPS\approx\frac{100}{6}
\]

\[
RPS\approx16.7
\]

응답 시간이 증가하자 RPS가 감소했습니다.

이것은 중요한 현상입니다.

**고정된 수의 VU가 요청 완료 후 다음 요청을 보내는 구조에서는 서버가 느려질수록 실제 요청 발생 속도가 감소할 수 있습니다.**

따라서 VU만을 기준으로 서버의 처리 능력을 판단해서는 안 됩니다.

이 문제는 뒤에서 설명할 Closed Model과 Open Model의 차이와도 연결됩니다.

---

### 응답 시간(Response Time)이란?

응답 시간은 클라이언트가 요청을 보낸 뒤 응답을 받기까지 걸린 시간을 의미합니다.

예를 들어 다음과 같습니다.

```text
요청 시작: 10:00:00.000

응답 완료: 10:00:00.200
```

응답 시간은 200ms입니다.

그런데 부하 테스트 결과를 살펴보면 평균 응답 시간이 자주 등장합니다.

평균 응답 시간만 확인해도 충분할까요?

그렇지 않습니다.

평균값은 일부 매우 느린 요청을 숨길 수 있기 때문입니다.

---

### 평균 응답 시간의 한계

다음과 같은 요청 10개가 있었다고 가정하겠습니다.

| 요청 | 응답 시간 |
|---|---:|
| 1 | 100ms |
| 2 | 100ms |
| 3 | 100ms |
| 4 | 100ms |
| 5 | 100ms |
| 6 | 100ms |
| 7 | 100ms |
| 8 | 100ms |
| 9 | 100ms |
| 10 | 1,000ms |

평균 응답 시간을 계산하면 다음과 같습니다.

\[
Average=\frac{100\times9+1000}{10}
\]

\[
Average=190ms
\]

평균 응답 시간은 190ms입니다.

이 값만 보면 대부분의 요청이 빠르게 처리된 것처럼 보일 수 있습니다.

하지만 실제로는 한 요청이 1초나 걸렸습니다.

사용자 입장에서는 이처럼 느린 요청도 중요합니다.

특히 결제나 주문처럼 사용자가 결과를 기다리는 기능이라면 느린 요청이 서비스 경험에 큰 영향을 줄 수 있습니다.

따라서 평균 응답 시간뿐 아니라 백분위 지표를 함께 확인해야 합니다.

---

### P95와 P99란?

P95는 95번째 백분위수(95th Percentile)를 의미합니다.

응답 시간을 작은 값부터 큰 값까지 정렬했을 때 약 95%의 요청이 해당 값 이하에 위치한다는 뜻입니다.

예를 들어 다음과 같은 결과가 있다고 가정하겠습니다.

```text
P50 = 100ms

P95 = 500ms

P99 = 1,200ms
```

각 지표의 의미는 다음과 같습니다.

| 지표 | 의미 |
|---|---|
| P50 | 약 50%의 요청이 해당 시간 이하 |
| P95 | 약 95%의 요청이 해당 시간 이하 |
| P99 | 약 99%의 요청이 해당 시간 이하 |

예를 들어 P95가 500ms라면 약 95%의 요청은 500ms 이내에 완료되었다는 의미입니다.

반면 약 5%의 요청은 그보다 오래 걸릴 수 있습니다.

P99가 1,200ms라면 약 1%의 요청이 1,200ms보다 오래 걸릴 수 있다는 의미입니다.

백분위수는 계산 방법과 표본 크기에 따라 세부적인 값이 달라질 수 있습니다.

중요한 것은 **평균값으로 드러나지 않는 느린 요청 구간을 파악할 수 있다는 점**입니다.

#### 왜 P95와 P99가 중요할까?

예를 들어 하루 동안 100만 건의 요청을 처리하는 서비스가 있다고 가정하겠습니다.

P99보다 느린 요청은 약 1%에 해당합니다.

\[
1,000,000\times0.01=10,000
\]

즉, 하루에 약 1만 건의 요청이 P99를 초과할 수 있습니다.

1%라는 비율은 작아 보일 수 있지만 실제 요청 건수는 상당할 수 있습니다.

따라서 트래픽이 많은 서비스에서는 P95와 P99가 중요한 지표가 됩니다.

다만 P99만으로 모든 문제를 파악할 수는 없습니다.

오류율, Timeout, 실제 사용자 시나리오의 전체 소요 시간도 함께 확인해야 합니다.

---

### 오류율(Error Rate)이란?

오류율은 전체 요청 중 실패한 요청의 비율입니다.

예를 들어 10,000개의 요청 중 50개가 실패했다고 가정하겠습니다.

\[
ErrorRate=\frac{50}{10000}\times100
\]

\[
ErrorRate=0.5\%
\]

오류율은 0.5%입니다.

하지만 실무에서는 무엇을 실패로 정의할지 중요합니다.

예를 들어 다음 응답들을 생각해 보겠습니다.

```text
HTTP 200

HTTP 400

HTTP 409

HTTP 500

Timeout
```

모든 HTTP 4xx를 서버 장애로 처리해야 할까요?

그렇지는 않습니다.

예를 들어 재고가 부족한 상황에서 주문 API가 `409 Conflict`를 반환하는 것은 정상적인 비즈니스 거절일 수 있습니다.

반면 원래 성공해야 하는 주문 요청이 `500 Internal Server Error`를 반환한다면 서버 오류일 가능성이 높습니다.

따라서 다음 두 가지를 구분하는 것이 좋습니다.

**기술적 오류**

```text
HTTP 5xx

Network Error

Connection Timeout

Read Timeout
```

**비즈니스 실패**

```text
재고 부족

중복 주문

인증 실패

잘못된 요청
```

비즈니스 실패가 항상 잘못된 시스템 동작을 의미하는 것은 아닙니다.

하지만 원래 성공해야 하는 테스트 요청이 반복적으로 비즈니스 오류를 반환한다면 테스트 데이터나 시나리오에 문제가 있을 수 있습니다.

따라서 오류율을 정의할 때는 HTTP 상태 코드뿐 아니라 실제 비즈니스 결과도 확인해야 합니다.

---

### 자원 사용률(Resource Utilization)이 중요한 이유

다음 두 시스템을 비교해 보겠습니다.

| 지표 | 시스템 A | 시스템 B |
|---|---:|---:|
| RPS | 200 | 200 |
| P95 | 300ms | 300ms |
| 오류율 | 0% | 0% |
| CPU 사용률 | 40% | 90% |

두 시스템의 처리량과 응답 시간은 동일합니다.

하지만 CPU 사용률은 크게 다릅니다.

시스템 B는 이미 CPU 자원을 상당히 사용하고 있습니다.

따라서 추가 트래픽이 발생했을 때 성능이 빠르게 악화될 가능성이 있습니다.

반면 시스템 A는 상대적으로 CPU 여유가 있습니다.

물론 CPU 사용률만으로 전체 처리 여유를 정확히 판단할 수는 없습니다.

시스템 A가 데이터베이스 커넥션이나 외부 API 제한에 가까워져 있다면 CPU가 남아 있어도 처리량을 늘리지 못할 수 있습니다.

따라서 다음 지표들을 함께 확인하는 것이 중요합니다.

```text
CPU

Memory

GC

Thread Pool

DB Connection Pool

Database CPU

Disk I/O

Network I/O
```

**같은 처리량과 응답 시간을 보여도 자원 사용 상태에 따라 시스템의 추가 처리 여유는 달라질 수 있습니다.**

---

### 부하 테스트의 첫 번째 단계 - 목표 부하 설정

부하 테스트를 시작하기 전에 목표를 설정해야 합니다.

예를 들어 다음과 같은 질문이 있습니다.

> 우리 서비스에는 가상 사용자 300명이 필요한가?

이 숫자를 어떻게 정해야 할까요?

단순히 테스트 도구에서 300이라는 숫자를 입력하는 것은 근거가 부족합니다.

목표 부하는 가능한 한 서비스의 특성과 실제 사용량을 기준으로 정해야 합니다.

대표적으로 세 가지 방법을 생각할 수 있습니다.

#### 1. 실제 운영 트래픽을 기준으로 설정

이미 운영 중인 서비스라면 실제 요청 데이터를 활용하는 것이 좋습니다.

예를 들어 다음과 같은 지표를 수집할 수 있습니다.

```text
평상시 RPS

피크 시간대 RPS

동시 접속 사용자 수

API별 호출 비중

시간대별 트래픽 변화

요일별 트래픽 변화
```

예를 들어 다음과 같은 결과를 얻었다고 가정하겠습니다.

| 시간대 | 평균 RPS |
|---|---:|
| 00:00~06:00 | 20 |
| 06:00~12:00 | 60 |
| 12:00~18:00 | 120 |
| 18:00~24:00 | 80 |

이 경우 피크 시간대의 평균 RPS는 120입니다.

다만 평균 RPS만으로는 짧은 순간에 발생하는 요청 집중을 확인하기 어렵습니다.

따라서 1분 단위나 더 짧은 구간의 피크 처리량도 함께 살펴볼 수 있습니다.

그리고 향후 서비스 성장률이나 이벤트 트래픽을 고려해 목표 부하를 설정할 수 있습니다.

#### 2. 예상 업무량을 기반으로 계산

사용자 범위가 제한된 서비스라면 예상 업무량을 계산할 수 있습니다.

예를 들어 사내 시스템을 생각해 보겠습니다.

```text
전체 사용자: 500명

주요 사용 시간: 오전 9시

집중 사용 구간: 10분

사용자당 예상 요청: 8회
```

전체 요청 수는 다음과 같습니다.

\[
500\times8=4000
\]

10분은 600초입니다.

따라서 평균 RPS는 다음과 같습니다.

\[
RPS=\frac{4000}{600}
\]

\[
RPS\approx6.67
\]

이 값은 해당 10분 구간에 요청이 균등하게 분포한다는 가정하의 평균입니다.

실제 요청은 특정 순간에 몰릴 수 있습니다.

따라서 피크 계수를 적용하는 방법을 고려할 수 있습니다.

예를 들어 순간 피크가 평균의 4배라고 가정하면 다음과 같습니다.

\[
6.67\times4\approx26.7
\]

약 27 RPS를 하나의 초기 목표로 고려할 수 있습니다.

하지만 이 수치는 예측값일 뿐입니다.

실제 사용 패턴이 수집되면 목표를 수정해야 합니다.

#### 3. 트래픽을 예측하기 어려운 경우

신규 서비스에서는 실제 운영 데이터가 존재하지 않을 수 있습니다.

이 경우 근거가 부족한 상태에서 정확한 트래픽을 예측하기 어렵습니다.

그렇다면 테스트를 진행할 수 없는 것일까요?

그렇지는 않습니다.

초기에는 다음과 같이 단계적인 목표를 설정할 수 있습니다.

```text
1차 목표: 20 RPS

2차 목표: 50 RPS

3차 목표: 100 RPS
```

그리고 배포 이후 실제 사용 데이터를 수집하면서 목표를 조정합니다.

중요한 것은 숫자를 정했다는 사실이 아닙니다.

**목표를 설정한 근거와 가정을 명확히 남기는 것**입니다.

예를 들어 다음과 같이 기록할 수 있습니다.

```text
현재 운영 데이터가 충분하지 않음.

초기 목표 처리량은 50 RPS로 설정.

서비스 이용자가 증가하면 목표를 재산정.

실제 피크 트래픽을 기준으로 주기적으로 수정.
```

이렇게 하면 이후 테스트 결과를 해석하거나 새로운 목표를 설정할 때 도움이 됩니다.

---

### 부하 테스트의 두 번째 단계 - 사용자 시나리오 설계

목표 부하를 정했다면 다음으로 결정해야 할 것이 있습니다.

**어떤 API에 부하를 발생시킬 것인가?**

예를 들어 쇼핑 서비스에 다음 API가 있다고 가정하겠습니다.

```text
GET /api/products

GET /api/products/{id}

POST /api/carts/items

POST /api/orders

GET /api/orders/{id}
```

이 중 상품 조회 API만 반복 호출한다고 가정하겠습니다.

```text
GET /api/products

GET /api/products

GET /api/products

GET /api/products
```

이 테스트는 상품 조회 API의 성능을 확인하는 데 도움이 됩니다.

하지만 실제 사용자는 상품 조회만 반복하지 않습니다.

상품을 검색하고, 상세 정보를 확인하고, 장바구니에 담고, 주문을 생성하기도 합니다.

따라서 단일 API만 반복 호출한 결과가 전체 서비스의 성능을 그대로 보여주는 것은 아닙니다.

---

### 단일 API 테스트와 사용자 시나리오 테스트의 차이

두 가지 테스트는 목적이 다릅니다.

#### 단일 API 테스트

```text
상품 검색 API

반복 호출
```

확인할 수 있는 내용은 다음과 같습니다.

```text
특정 API의 처리량

해당 API의 응답 시간

특정 쿼리의 병목

캐시 적용 효과
```

#### 사용자 시나리오 테스트

```text
상품 검색
    |
    v
상품 상세 조회
    |
    v
장바구니 추가
    |
    v
주문 생성
    |
    v
주문 내역 조회
```

사용자 시나리오 테스트에서는 여러 API가 혼합된 상황을 검증합니다.

이를 통해 전체 서비스의 자원 경쟁과 요청 간 상호작용을 확인할 수 있습니다.

예를 들어 상품 조회 API는 캐시를 사용하지만 주문 생성 API는 데이터베이스에 쓰기 작업을 수행할 수 있습니다.

두 요청이 동시에 발생하면 각각의 성능 특성이 달라질 수 있습니다.

따라서 실무에서는 두 종류의 테스트를 모두 활용하는 것이 좋습니다.

**단일 API 테스트로 개별 병목을 분석하고, 사용자 시나리오 테스트로 실제 운영 상황에 가까운 성능을 검증합니다.**

---

### 실제 사용자 행동을 모델링하기

쇼핑 서비스를 예로 들어보겠습니다.

모든 사용자가 상품을 검색한 뒤 반드시 주문하는 것은 아닙니다.

대부분은 상품을 탐색하고 일부만 장바구니에 담거나 주문을 생성할 수 있습니다.

예를 들어 사용자 행동을 다음과 같이 가정하겠습니다.

| 사용자 행동 | 예시 비율 |
|---|---:|
| 상품 탐색 후 종료 | 70% |
| 상품 탐색 후 장바구니 추가 | 20% |
| 상품 탐색 후 주문 생성 | 10% |

이 비율은 설명을 위한 가정입니다.

실제 서비스에서는 사용자 행동 분석을 통해 조정해야 합니다.

이제 사용자 흐름을 다음과 같이 구성할 수 있습니다.

```mermaid
flowchart TD
    A["상품 검색"]

    B["상품 상세 조회"]

    C{"사용자 행동 선택"}

    D["탐색 종료"]

    E["장바구니 추가"]

    F["주문 생성"]

    G["주문 내역 조회"]

    A --> B
    B --> C

    C -->|"70%"| D
    C -->|"20%"| E
    C -->|"10%"| F

    F --> G
```

이렇게 하면 단순히 API를 무작위로 호출하는 것이 아니라 실제 사용자의 행동에 가까운 부하를 발생시킬 수 있습니다.

다만 비율을 설정할 때는 주의해야 합니다.

위 비율은 **사용자 행동 경로의 선택 비율**입니다.

API별 호출 비중과 반드시 일치하는 것은 아닙니다.

예를 들어 모든 사용자가 상품 검색과 상세 조회를 수행한다면 이 두 API의 호출 횟수는 주문 생성 API보다 많아집니다.

---

### Think Time이란?

사용자는 HTTP 요청을 끊임없이 발생시키지 않습니다.

예를 들어 다음과 같은 행동을 생각해 보겠습니다.

```text
상품 검색
    |
    v
검색 결과 확인
    |
    | 3초
    |
    v
상품 상세 조회
    |
    v
상품 설명 확인
    |
    | 5초
    |
    v
장바구니 추가
```

사용자가 응답을 읽고 다음 행동을 결정하는 시간이 존재합니다.

이 시간을 Think Time이라고 합니다.

부하 테스트에서 Think Time을 고려하지 않으면 실제 사용자보다 과도한 요청을 생성할 수 있습니다.

예를 들어 다음 테스트 코드를 생각해 보겠습니다.

```javascript
export default function () {
    http.get('http://localhost:8080/api/products');

    http.get('http://localhost:8080/api/products/1');

    http.post('http://localhost:8080/api/orders');
}
```

이 코드는 요청 사이에 대기 시간이 없습니다.

따라서 응답이 완료되면 곧바로 다음 요청을 발생시킵니다.

하지만 실제 사용자는 화면을 읽거나 상품을 선택하는 시간이 필요할 수 있습니다.

따라서 다음과 같이 변경할 수 있습니다.

```javascript
import http from 'k6/http';
import { sleep } from 'k6';

export default function () {
    http.get('http://localhost:8080/api/products');

    sleep(2 + Math.random() * 3);

    http.get('http://localhost:8080/api/products/1');

    sleep(2 + Math.random() * 3);
}
```

여기서는 약 2~5초의 Think Time을 사용합니다.

중요한 것은 모든 HTTP 요청 사이에 무조건 Think Time을 넣는 것이 아니라는 점입니다.

예를 들어 사용자가 하나의 화면을 열었을 때 프론트엔드에서 여러 API를 동시에 호출할 수 있습니다.

```text
화면 진입
    |
    |-- 회원 정보 API
    |
    |-- 알림 API
    |
    └-- 추천 상품 API
```

이 경우 세 API는 하나의 사용자 행동으로 거의 동시에 호출될 수 있습니다.

따라서 Think Time은 사용자가 실제로 생각하거나 화면을 읽는 지점에 적용해야 합니다.

**사용자 행동 사이의 대기 시간과 하나의 행동으로 발생하는 여러 API 호출을 구분하는 것이 중요합니다.**

---

### 부하 테스트의 세 번째 단계 - 부하를 단계적으로 증가시키기

목표와 시나리오를 정했다면 실제로 부하를 발생시킬 차례입니다.

이때 처음부터 목표 부하를 한꺼번에 적용하는 것보다 단계적으로 증가시키는 방법이 유용합니다.

예를 들어 목표가 300 VU라고 가정하겠습니다.

다음과 같이 구성할 수 있습니다.

```text
10 VU

   |
   v

50 VU

   |
   v

150 VU

   |
   v

300 VU
```

이렇게 하면 부하가 증가하는 과정에서 어느 구간부터 성능이 악화되는지 확인할 수 있습니다.

예를 들어 다음과 같은 결과가 나왔다고 가정하겠습니다.

| VU | RPS | P95 | 오류율 |
|---:|---:|---:|---:|
| 10 | 4 | 120ms | 0% |
| 50 | 21 | 180ms | 0% |
| 150 | 62 | 320ms | 0.2% |
| 300 | 78 | 1,100ms | 3.0% |

이 표는 설명을 위한 가상의 측정 결과입니다.

여기서 중요한 현상이 보입니다.

10명에서 150명까지는 VU가 증가하면서 RPS도 증가했습니다.

하지만 150명에서 300명으로 증가했을 때는 RPS가 크게 증가하지 않았습니다.

반면 P95 응답 시간과 오류율은 급격하게 증가했습니다.

이 경우 시스템이 특정 자원이나 구성요소의 처리 한계에 가까워졌을 가능성을 의심할 수 있습니다.

다만 어떤 자원이 병목인지는 이 표만으로 확정할 수 없습니다.

실제 병목을 찾으려면 애플리케이션과 데이터베이스의 지표를 함께 분석해야 합니다.

---

### Warm-up이 필요한 이유

부하 테스트를 시작하면 애플리케이션이 초기 상태에 있을 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
JVM JIT 최적화 진행

Spring 관련 초기화 및 지연 생성

DB Connection Pool 준비

Redis Cache 미적중

운영체제 File Cache 미적중
```

이러한 상태에서는 처음 발생한 요청이 이후 요청보다 느릴 수 있습니다.

따라서 안정적인 성능을 측정하려는 목적이라면 Warm-up을 수행하는 것이 좋습니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```text
Warm-up

10 VU

1분 유지
```

이후 목표 부하까지 단계적으로 증가시킵니다.

단, 모든 테스트에서 Warm-up을 수행해야 하는 것은 아닙니다.

예를 들어 서버가 처음 시작한 직후의 성능이나 Cold Cache 상태의 성능을 측정하려는 경우에는 초기 상태 자체가 테스트 대상입니다.

따라서 다음 두 가지를 구분해야 합니다.

| 구분 | 목적 |
|---|---|
| Cold Start Test | 초기 상태에서의 성능 측정 |
| Warmed-up Test | 시스템이 준비된 이후의 안정적인 성능 측정 |

실무에서는 목적에 따라 두 테스트를 모두 수행할 수 있습니다.

---

### 부하 테스트 도구 비교

부하 테스트를 수행할 수 있는 도구는 다양합니다.

대표적으로 다음과 같은 도구가 있습니다.

| 도구 | 주요 특징 | 적합한 상황 |
|---|---|---|
| k6 | JavaScript 기반 시나리오와 Threshold 지원 | API 성능 테스트 및 CI 연동 |
| JMeter | GUI 및 다양한 프로토콜 지원 | 복잡한 프로토콜 테스트 |
| Gatling | 코드 기반 시나리오와 성능 리포트 | JVM 중심 개발 환경 |
| Locust | Python 기반 사용자 행동 모델링 | Python으로 시나리오 구성 |
| wrk | 가벼운 HTTP 부하 발생 | 단순 HTTP 처리량 측정 |

이번에는 Spring Boot API에 대한 부하 테스트를 구현하기 위해 k6를 사용하겠습니다.

k6는 JavaScript로 테스트 시나리오를 작성할 수 있고, 가상 사용자 수와 요청 발생률을 제어할 수 있습니다.

또한 Threshold를 이용해 성능 목표의 통과 여부를 자동으로 판단할 수 있습니다.

---

### 예제 - k6를 이용한 Spring Boot 부하 테스트

이제 실제 부하 테스트 코드를 작성해 보겠습니다.

다음과 같은 쇼핑 서비스 API가 존재한다고 가정하겠습니다.

| Method | API | 역할 |
|---|---|---|
| GET | `/api/products` | 상품 검색 |
| GET | `/api/products/{id}` | 상품 상세 조회 |
| POST | `/api/carts/items` | 장바구니 추가 |
| POST | `/api/orders` | 주문 생성 |
| GET | `/api/orders/{id}` | 주문 내역 확인 |

이 API 경로와 요청·응답 형식은 예제 서비스의 계약을 가정한 것입니다.

실제 서비스에서는 해당 애플리케이션의 API 계약에 맞게 수정해야 합니다.

또한 주문 생성처럼 데이터가 변경되는 요청은 테스트 전용 환경과 테스트 계정을 사용해야 합니다.

---

### 1. k6 설치

macOS에서는 Homebrew를 사용해 설치할 수 있습니다.

```bash
brew install k6
```

설치가 완료되면 다음 명령으로 확인합니다.

```bash
k6 version
```

실행 결과에는 설치된 k6의 버전 정보가 출력됩니다.

```text
k6 v...
```

버전 번호는 설치 시점에 따라 달라집니다.

테스트 스크립트는 일반적인 JavaScript 파일로 작성합니다.

예를 들어 다음과 같은 파일을 만들겠습니다.

```text
performance-test/
    |
    └── shopping-load-test.js
```

---

### 2. 테스트 시나리오 정의

이번 테스트의 목표는 다음과 같습니다.

```text
대상: 쇼핑 서비스

목표 가상 사용자: 300 VU

상품 검색과 상세 조회를 중심으로 테스트

일부 사용자는 장바구니와 주문 생성 수행

Think Time: 2~5초

P95: 500ms 미만

P99: 1,000ms 미만

HTTP 요청 오류율: 1% 미만
```

부하는 다음 순서로 증가시킵니다.

```text
Warm-up: 10 VU
    |
    v
50 VU
    |
    v
150 VU
    |
    v
300 VU
    |
    v
300 VU 유지
    |
    v
Ramp-down
```

이 구성은 실제 트래픽을 바탕으로 산정한 목표가 아니라 부하 테스트 작성 방법을 보여주기 위한 예제입니다.

---

### 3. k6 전체 테스트 코드

다음 코드는 k6의 `ramping-vus` 실행 방식을 사용합니다.

```javascript
import http from 'k6/http';
import { check, sleep, group } from 'k6';

const BASE_URL =
    __ENV.BASE_URL || 'http://localhost:8080';

const TEST_TOKEN = __ENV.TEST_TOKEN || '';

export const options = {
    scenarios: {
        shopping: {
            executor: 'ramping-vus',

            startVUs: 0,

            stages: [
                // Warm-up
                { duration: '1m', target: 10 },
                { duration: '1m', target: 10 },

                // 50 VU
                { duration: '1m', target: 50 },
                { duration: '2m', target: 50 },

                // 150 VU
                { duration: '1m', target: 150 },
                { duration: '2m', target: 150 },

                // 300 VU
                { duration: '1m', target: 300 },
                { duration: '5m', target: 300 },

                // Ramp-down
                { duration: '1m', target: 0 }
            ],

            gracefulRampDown: '30s'
        }
    },

    thresholds: {
        http_req_failed: [
            'rate<0.01'
        ],

        http_req_duration: [
            'p(95)<500',
            'p(99)<1000'
        ],

        checks: [
            'rate>0.99'
        ]
    }
};

function requestParams(name, extraHeaders = {}) {
    const headers = {
        ...extraHeaders
    };

    if (TEST_TOKEN) {
        headers.Authorization = `Bearer ${TEST_TOKEN}`;
    }

    return {
        headers,
        tags: {
            name
        },
        timeout: '10s'
    };
}

function thinkTime() {
    sleep(2 + Math.random() * 3);
}

export default function () {

    // 사전에 생성된 테스트 상품이라고 가정
    const productId =
        1 + Math.floor(Math.random() * 100);

    // 사용자 행동 경로 선택
    const action = Math.random();

    group('상품 검색', function () {

        const response = http.get(
            `${BASE_URL}/api/products?keyword=keyboard`,
            requestParams('GET /api/products')
        );

        check(response, {
            '상품 검색 성공': (res) => res.status === 200
        });
    });

    thinkTime();

    let productFound = false;

    group('상품 상세 조회', function () {

        const response = http.get(
            `${BASE_URL}/api/products/${productId}`,
            requestParams('GET /api/products/:id')
        );

        productFound = response.status === 200;

        check(response, {
            '상품 상세 조회 성공': (res) => res.status === 200
        });
    });

    if (!productFound) {
        return;
    }

    // 70%: 상품 탐색 후 종료
    if (action < 0.7) {
        return;
    }

    thinkTime();

    group('장바구니 추가', function () {

        const payload = JSON.stringify({
            productId,
            quantity: 1
        });

        const response = http.post(
            `${BASE_URL}/api/carts/items`,
            payload,
            requestParams(
                'POST /api/carts/items',
                {
                    'Content-Type': 'application/json'
                }
            )
        );

        check(response, {
            '장바구니 추가 성공': (res) =>
                res.status === 200 || res.status === 201
        });
    });

    // 전체 사용자 중 약 20%는 장바구니에서 종료
    if (action < 0.9) {
        return;
    }

    thinkTime();

    let orderId = null;

    group('주문 생성', function () {

        const payload = JSON.stringify({
            productId,
            quantity: 1
        });

        const response = http.post(
            `${BASE_URL}/api/orders`,
            payload,
            requestParams(
                'POST /api/orders',
                {
                    'Content-Type': 'application/json'
                }
            )
        );

        const success = check(response, {
            '주문 생성 성공': (res) =>
                res.status === 200 || res.status === 201
        });

        if (success) {
            orderId = response.json('id');
        }
    });

    if (orderId === null || orderId === undefined) {
        return;
    }

    thinkTime();

    group('주문 내역 조회', function () {

        const response = http.get(
            `${BASE_URL}/api/orders/${orderId}`,
            requestParams('GET /api/orders/:id')
        );

        check(response, {
            '주문 내역 조회 성공': (res) =>
                res.status === 200
        });
    });
}
```

이 코드는 사용자 행동 흐름을 단순화한 예제입니다.

장바구니 추가 실패 여부에 따른 분기, 주문 생성에 필요한 재고·쿠폰·인증 정보 등은 실제 API 계약에 맞게 보완해야 합니다.

또한 1부터 100까지의 상품 ID가 실제 테스트 데이터로 존재한다고 가정했습니다.

해당 상품이 없다면 404 오류가 발생할 수 있으므로 테스트 환경에 유효한 상품 데이터를 미리 생성해야 합니다.

---

### 4. 부하 테스트 실행

다음 명령으로 테스트를 실행할 수 있습니다.

```bash
k6 run shopping-load-test.js
```

테스트 대상 주소를 환경 변수로 전달할 수도 있습니다.

```bash
k6 run \
  -e BASE_URL=http://localhost:8080 \
  shopping-load-test.js
```

인증이 필요한 경우 테스트 계정의 토큰을 전달할 수 있습니다.

```bash
k6 run \
  -e BASE_URL=http://localhost:8080 \
  -e TEST_TOKEN="$TEST_TOKEN" \
  shopping-load-test.js
```

여기서 중요한 점이 있습니다.

로컬 컴퓨터에서 k6와 Spring Boot를 함께 실행하면 두 프로세스가 CPU와 메모리 자원을 공유하게 됩니다.

따라서 테스트 결과에 부하 발생기 자체의 자원 사용이 영향을 줄 수 있습니다.

가능하다면 부하 발생기와 테스트 대상 서버를 분리하는 것이 좋습니다.

---

### 5. stages 옵션 이해하기

다음 설정을 살펴보겠습니다.

```javascript
stages: [
    { duration: '1m', target: 10 },
    { duration: '1m', target: 10 },

    { duration: '1m', target: 50 },
    { duration: '2m', target: 50 },

    { duration: '1m', target: 150 },
    { duration: '2m', target: 150 },

    { duration: '1m', target: 300 },
    { duration: '5m', target: 300 },

    { duration: '1m', target: 0 }
]
```

여기서 `duration`은 각 단계의 지속 시간입니다.

`target`은 해당 단계가 끝났을 때의 목표 VU 수입니다.

따라서 다음 설정은 다음과 같이 동작합니다.

```javascript
{ duration: '1m', target: 50 }
```

1분 동안 VU를 목표값인 50까지 증가시키는 단계입니다.

반면 다음 설정은 다음과 같습니다.

```javascript
{ duration: '2m', target: 50 }
```

50 VU를 2분 동안 유지하는 단계입니다.

이 두 구간을 구분하는 것이 중요합니다.

**부하를 증가시키는 구간과 일정하게 유지하는 구간은 서로 다른 목적을 가집니다.**

증가 구간에서는 부하 변화에 따른 시스템 반응을 확인합니다.

유지 구간에서는 해당 부하에서의 안정적인 성능을 측정합니다.

---

### 6. thresholds 옵션 이해하기

k6에서는 Threshold를 이용해 성능 목표를 코드로 정의할 수 있습니다.

예를 들어 다음과 같습니다.

```javascript
thresholds: {
    http_req_failed: [
        'rate<0.01'
    ],

    http_req_duration: [
        'p(95)<500',
        'p(99)<1000'
    ],

    checks: [
        'rate>0.99'
    ]
}
```

각 항목의 의미는 다음과 같습니다.

#### http_req_failed

```javascript
http_req_failed: [
    'rate<0.01'
]
```

전체 HTTP 요청 중 k6가 실패로 분류한 요청의 비율이 1% 미만이어야 한다는 의미입니다.

다만 k6의 HTTP 실패 판정은 설정된 응답 판정 정책을 따릅니다.

따라서 서비스에서 정상적인 비즈니스 거절로 사용하는 HTTP 상태 코드가 있다면 별도의 정책을 고려해야 합니다.

#### http_req_duration

```javascript
http_req_duration: [
    'p(95)<500',
    'p(99)<1000'
]
```

HTTP 요청 시간에 대해 다음 기준을 적용합니다.

```text
P95 < 500ms

P99 < 1,000ms
```

이 조건을 만족하지 못하면 Threshold가 실패할 수 있습니다.

여기서 주의해야 할 점은 `http_req_duration`이 전체 사용자 시나리오의 소요 시간이 아니라 **개별 HTTP 요청의 시간**이라는 점입니다.

또한 k6의 `http_req_duration`은 주로 요청 데이터 전송, 서버 응답 대기, 응답 데이터 수신 시간을 포함하며, 연결 준비와 같은 일부 대기 시간은 별도 지표로 기록됩니다.

#### checks

```javascript
checks: [
    'rate>0.99'
]
```

코드에서 정의한 `check()`의 성공 비율이 99%를 초과해야 한다는 의미입니다.

예를 들어 다음과 같습니다.

```javascript
check(response, {
    '상품 조회 성공': (res) => res.status === 200
});
```

주의할 점은 `check()`가 실패했다고 해서 반드시 `http_req_failed`가 증가하는 것은 아니라는 사실입니다.

`check()`는 별도의 검증 결과를 기록합니다.

따라서 HTTP 오류율과 비즈니스 결과 검증을 함께 활용하는 것이 좋습니다.

---

### 부하 테스트 결과 해석하기

테스트를 실행하면 다음과 같은 지표를 확인할 수 있습니다.

```text
http_reqs

http_req_duration

http_req_failed

checks

iterations

iteration_duration

vus
```

각 지표의 의미를 정리해 보겠습니다.

| 지표 | 의미 |
|---|---|
| `http_reqs` | HTTP 요청 수 |
| `http_req_duration` | HTTP 요청 처리 시간 |
| `http_req_failed` | HTTP 요청 실패 비율 |
| `checks` | 검증 조건 성공 비율 |
| `iterations` | 시나리오 반복 실행 수 |
| `iteration_duration` | 하나의 반복 실행 소요 시간 |
| `vus` | 현재 활성 가상 사용자 수 |

여기서 혼동하기 쉬운 지표가 있습니다.

바로 `http_reqs`와 `iterations`입니다.

하나의 Iteration에서 여러 HTTP 요청을 실행할 수 있기 때문에 두 값은 다를 수 있습니다.

예를 들어 다음 시나리오를 생각해 보겠습니다.

```text
Iteration 1회

상품 검색

상품 상세 조회

장바구니 추가

주문 생성
```

이 경우 하나의 Iteration에서 네 개의 HTTP 요청이 발생할 수 있습니다.

따라서 다음과 같은 관계가 가능합니다.

```text
Iterations: 100

HTTP Requests: 400
```

물론 실제 결과는 조건문과 사용자 행동에 따라 달라집니다.

**Iterations는 시나리오 반복 횟수이고, HTTP Requests는 실제 HTTP 요청 수입니다.**

---

### Closed Model과 Open Model의 차이

부하 테스트를 조금 더 깊게 이해하려면 두 가지 부하 모델을 구분해야 합니다.

바로 Closed Model과 Open Model입니다.

#### Closed Model

Closed Model에서는 정해진 수의 가상 사용자가 작업을 반복합니다.

예를 들어 다음과 같습니다.

```text
사용자 100명
    |
    v
요청
    |
    v
응답 대기
    |
    v
Think Time
    |
    v
다음 요청
```

앞서 사용한 `ramping-vus`가 이러한 방식에 해당합니다.

이 구조의 특징은 시스템 응답 시간이 길어지면 사용자가 다음 요청을 보내는 시점도 늦어진다는 점입니다.

따라서 서버가 느려질수록 요청 발생률이 낮아질 수 있습니다.

이는 실제로 사용자가 한 작업의 완료를 기다린 뒤 다음 작업을 수행하는 흐름을 표현하는 데 적합합니다.

하지만 외부에서 일정한 비율로 요청이 들어오는 상황을 검증하려는 경우에는 한계가 있습니다.

#### Open Model

Open Model에서는 정해진 요청 도착률에 따라 새로운 작업을 시작합니다.

예를 들어 다음과 같습니다.

```text
초당 100개의 요청을 시작하도록 설정
```

서버 응답 시간이 증가하더라도 설정된 요청 도착률을 유지하도록 시도합니다.

이러한 방식은 외부에서 트래픽이 계속 유입되는 시스템을 모델링하는 데 유용합니다.

예를 들어 다음과 같은 상황입니다.

```text
이벤트 시작

초당 100건의 요청 발생

서버 응답 지연

그럼에도 새로운 요청 계속 유입
```

두 모델을 비교하면 다음과 같습니다.

| 구분 | Closed Model | Open Model |
|---|---|---|
| 주요 제어 값 | VU 수 | 작업 도착률 |
| 요청 발생 방식 | 이전 작업 완료 후 다음 작업 | 설정된 도착률에 따라 작업 시작 |
| 응답 지연 시 | 발생 RPS가 감소할 수 있음 | 목표 도착률 유지를 시도 |
| 대표적인 k6 Executor | `constant-vus`, `ramping-vus` | `constant-arrival-rate`, `ramping-arrival-rate` |
| 적합한 상황 | 사용자 행동 시뮬레이션 | 일정한 유입량 및 요청 집중 시뮬레이션 |

중요한 것은 두 방식 중 하나가 항상 더 정확하다는 것이 아닙니다.

테스트하려는 실제 트래픽의 특성에 맞는 모델을 선택해야 합니다.

---

### k6로 일정한 RPS에 가까운 부하 생성하기

이번에는 VU 수가 아니라 요청 도착률을 기준으로 테스트해 보겠습니다.

다음 코드는 초당 100개의 Iteration을 시작하도록 시도합니다.

하나의 Iteration에서 HTTP 요청을 한 번 수행하므로, 정상적으로 실행된다면 약 100 RPS의 요청을 생성하도록 설계한 예제입니다.

```javascript
import http from 'k6/http';
import { check } from 'k6';

const BASE_URL =
    __ENV.BASE_URL || 'http://localhost:8080';

export const options = {
    scenarios: {
        product_search: {
            executor: 'constant-arrival-rate',

            rate: 100,

            timeUnit: '1s',

            duration: '5m',

            preAllocatedVUs: 150,

            maxVUs: 400
        }
    },

    thresholds: {
        http_req_failed: [
            'rate<0.01'
        ],

        http_req_duration: [
            'p(95)<500'
        ],

        dropped_iterations: [
            'count==0'
        ]
    }
};

export default function () {

    const response = http.get(
        `${BASE_URL}/api/products?keyword=keyboard`
    );

    check(response, {
        '상품 검색 성공': (res) =>
            res.status === 200
    });
}
```

여기서 핵심 설정은 다음과 같습니다.

```javascript
executor: 'constant-arrival-rate'
```

정해진 도착률로 Iteration을 시작합니다.

```javascript
rate: 100
```

```javascript
timeUnit: '1s'
```

1초에 100개의 Iteration을 시작하도록 시도합니다.

다만 이 값은 **성공적으로 처리된 RPS를 보장하지 않습니다.**

서버가 오류를 반환할 수도 있고, 테스트 도구가 예정된 Iteration을 시작하지 못할 수도 있기 때문입니다.

따라서 실제 요청 발생률, 성공률, 응답 시간을 함께 확인해야 합니다.

---

### dropped_iterations란?

`constant-arrival-rate`를 사용할 때 중요한 지표가 있습니다.

바로 `dropped_iterations`입니다.

이 지표는 예정된 Iteration을 시작하지 못했을 때 증가할 수 있습니다.

예를 들어 초당 100개의 Iteration을 시작하도록 설정했다고 가정하겠습니다.

그런데 서버 응답이 느려져 많은 VU가 이전 작업을 계속 수행하고 있습니다.

이때 새로운 작업을 시작할 VU가 부족하면 예정된 Iteration을 실행하지 못할 수 있습니다.

이러한 상황은 다음과 같이 표현할 수 있습니다.

```text
목표 도착률

100 Iterations/s
```

```text
실제 시작률

85 Iterations/s
```

```text
시작하지 못한 작업

15 Iterations/s
```

이는 단순히 서버가 85 RPS만 처리할 수 있다는 뜻은 아닙니다.

부하 발생기의 VU 설정이 부족하거나 부하 발생기 자체의 자원이 부족할 수도 있습니다.

따라서 `dropped_iterations`가 증가한다면 테스트 도구의 자원과 설정도 함께 확인해야 합니다.

---

### 부하 테스트의 네 번째 단계 - 병목 분석

부하를 발생시켰다면 이제 결과를 분석해야 합니다.

이때 단순히 응답 시간이 느려졌다는 사실만 확인해서는 부족합니다.

**어떤 구간에서 시간이 오래 걸리는지 파악해야 합니다.**

예를 들어 다음과 같은 요청 흐름이 있다고 가정하겠습니다.

```mermaid
flowchart TD
    A["HTTP 요청"]

    B["Tomcat Thread"]

    C["Spring MVC"]

    D["Service"]

    E["HikariCP"]

    F["MySQL"]

    G["응답 생성"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
```

응답 시간이 느려졌다면 다음 중 어느 지점이 문제인지 확인해야 합니다.

```text
HTTP 연결

Tomcat Thread

Spring MVC

Service 비즈니스 로직

DB Connection 획득

SQL 실행

외부 API 호출

응답 직렬화
```

각 구간은 서로 다른 원인으로 지연될 수 있습니다.

따라서 애플리케이션의 메트릭과 트레이스를 함께 분석하는 것이 중요합니다.

---

### Spring Boot에서 성능 지표 수집하기

Spring Boot에서는 Actuator와 Micrometer를 이용해 다양한 메트릭을 수집할 수 있습니다.

예를 들어 다음과 같은 항목을 확인할 수 있습니다.

```text
HTTP 요청 수

HTTP 응답 시간

JVM 메모리

GC

CPU

HikariCP Connection Pool
```

이러한 지표를 Prometheus와 Grafana로 수집하고 시각화할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["k6"]

    B["Spring Boot"]

    C["MySQL"]

    D["Spring Boot Actuator"]

    E["Micrometer"]

    F["Prometheus"]

    G["Grafana"]

    A -->|"부하 발생"| B
    B --> C

    B --> D
    D --> E

    E -->|"메트릭 제공"| F
    F --> G
```

k6는 요청을 발생시키고 클라이언트 관점의 응답 지표를 기록합니다.

Spring Boot는 애플리케이션 내부의 메트릭을 제공합니다.

Prometheus는 이러한 메트릭을 수집합니다.

Grafana는 수집된 데이터를 그래프로 확인하는 데 사용할 수 있습니다.

---

### Spring Boot Actuator 설정

Gradle에서는 다음 의존성을 추가할 수 있습니다.

Spring Boot Gradle Plugin을 통해 의존성 버전이 관리되는 프로젝트를 전제로 합니다.

```groovy
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-actuator'

    runtimeOnly 'io.micrometer:micrometer-registry-prometheus'
}
```

이후 `application.yml`에 다음 설정을 추가할 수 있습니다.

```yaml
management:
  endpoints:
    web:
      exposure:
        include:
          - health
          - info
          - metrics
          - prometheus

  metrics:
    distribution:
      percentiles-histogram:
        http.server.requests: true
```

여기서 중요한 설정은 다음과 같습니다.

```yaml
management:
  endpoints:
    web:
      exposure:
        include:
          - prometheus
```

Prometheus가 수집할 수 있는 형태로 메트릭을 노출하기 위한 설정입니다.

다음 설정은 HTTP 요청 응답 시간에 대한 히스토그램을 활성화하는 데 사용할 수 있습니다.

```yaml
management:
  metrics:
    distribution:
      percentiles-histogram:
        http.server.requests: true
```

히스토그램을 이용하면 Prometheus에서 백분위 응답 시간을 계산할 수 있습니다.

다만 히스토그램을 활성화하면 수집되는 시계열의 수가 증가할 수 있습니다.

따라서 태그와 라벨의 Cardinality를 고려해야 합니다.

또한 Actuator 엔드포인트는 운영 정보를 노출할 수 있으므로 외부에서 무제한 접근할 수 없도록 네트워크와 인증 정책을 적용해야 합니다.

---

### Actuator 메트릭 확인하기

설정이 완료되었다면 다음 API를 호출할 수 있습니다.

```bash
curl http://localhost:8080/actuator/metrics
```

이 명령은 애플리케이션에 등록된 메트릭 이름을 확인하는 데 사용합니다.

예를 들어 다음과 같은 항목이 표시될 수 있습니다.

```text
http.server.requests

jvm.memory.used

jvm.gc.pause

process.cpu.usage

hikaricp.connections.active

hikaricp.connections.pending
```

실제로 어떤 메트릭이 제공되는지는 Spring Boot 버전과 의존성, 사용 중인 라이브러리에 따라 달라질 수 있습니다.

특정 메트릭의 값을 확인하려면 다음과 같이 호출할 수 있습니다.

```bash
curl \
  http://localhost:8080/actuator/metrics/http.server.requests
```

Prometheus 형식의 메트릭은 다음 주소에서 확인할 수 있습니다.

```bash
curl \
  http://localhost:8080/actuator/prometheus
```

이렇게 수집한 데이터를 활용해 부하 테스트가 실행되는 동안 애플리케이션의 상태를 분석할 수 있습니다.

---

### Prometheus에서 RPS 계산하기

Spring Boot의 HTTP 요청 메트릭을 이용하면 요청 처리량을 계산할 수 있습니다.

예를 들어 다음과 같은 PromQL을 사용할 수 있습니다.

```promql
sum(
    rate(http_server_requests_seconds_count[1m])
)
```

이 쿼리는 최근 1분 동안의 요청 카운터 증가율을 바탕으로 초당 요청 처리량을 계산합니다.

즉, 애플리케이션 서버 관점의 RPS를 확인할 수 있습니다.

여기서 주의할 점이 있습니다.

k6에서 기록한 RPS와 Spring Boot에서 기록한 RPS는 측정 위치가 다릅니다.

예를 들어 다음과 같은 요청 흐름을 생각해 보겠습니다.

```text
k6
 |
 v
Load Balancer
 |
 v
Spring Boot
```

일부 요청이 Load Balancer 단계에서 거절되었다면 Spring Boot에서는 해당 요청을 기록하지 못할 수 있습니다.

따라서 클라이언트 관점과 서버 관점의 요청 수가 다를 수 있습니다.

이 차이 역시 중요한 분석 대상입니다.

---

### Prometheus에서 P95 계산하기

HTTP 요청 히스토그램이 활성화되어 있고 해당 버킷 메트릭이 수집되고 있다면 다음과 같은 PromQL을 사용할 수 있습니다.

```promql
histogram_quantile(
    0.95,
    sum by (le) (
        rate(
            http_server_requests_seconds_bucket[5m]
        )
    )
)
```

이 쿼리는 최근 5분 동안의 HTTP 요청 시간을 기반으로 P95를 근사 계산합니다.

여기서 중요한 부분은 다음과 같습니다.

```promql
histogram_quantile(0.95, ...)
```

0.95는 P95를 의미합니다.

P99를 계산하려면 다음과 같이 변경할 수 있습니다.

```promql
histogram_quantile(
    0.99,
    sum by (le) (
        rate(
            http_server_requests_seconds_bucket[5m]
        )
    )
)
```

다만 모든 API를 하나로 합친 P95만 확인하는 것은 충분하지 않을 수 있습니다.

상품 조회 API와 주문 생성 API는 응답 시간 특성이 다르기 때문입니다.

따라서 가능한 한 API별로 응답 시간을 확인하는 것이 좋습니다.

또한 Prometheus 히스토그램으로 계산한 백분위수는 버킷 경계에 따른 근사값이므로 k6의 요청별 측정값과 정확히 일치하지 않을 수 있습니다.

---

### HikariCP가 병목이 되는 경우

Spring Boot에서 JDBC 기반 데이터베이스를 사용한다면 HikariCP를 사용하는 경우가 많습니다.

HikariCP는 데이터베이스 커넥션을 관리하는 Connection Pool입니다.

예를 들어 커넥션 풀이 다음과 같이 구성되어 있다고 가정하겠습니다.

```text
Maximum Pool Size = 10
```

즉, 동시에 사용할 수 있는 DB 커넥션 수가 최대 10개입니다.

그런데 많은 요청이 동시에 데이터베이스 작업을 수행한다면 어떻게 될까요?

```text
요청 1  → Connection 사용

요청 2  → Connection 사용

요청 3  → Connection 사용

...

요청 10 → Connection 사용

요청 11 → Connection 대기

요청 12 → Connection 대기
```

커넥션을 모두 사용하고 있다면 추가 요청은 사용 가능한 커넥션이 반환될 때까지 기다릴 수 있습니다.

이 과정에서 HTTP 응답 시간이 증가할 수 있습니다.

따라서 다음 지표를 확인하는 것이 좋습니다.

```text
Active Connections

Idle Connections

Pending Connections

Connection Acquisition Time
```

예를 들어 다음 Prometheus 메트릭을 사용할 수 있습니다.

```promql
hikaricp_connections_active
```

```promql
hikaricp_connections_idle
```

```promql
hikaricp_connections_pending
```

특히 `pending` 값이 계속 증가한다면 DB 커넥션 획득을 기다리는 요청이 존재할 수 있습니다.

하지만 무조건 Connection Pool 크기를 늘리는 것이 정답은 아닙니다.

DB가 이미 CPU나 I/O 한계에 도달했다면 커넥션 수를 늘려도 성능이 개선되지 않을 수 있습니다.

오히려 데이터베이스의 부하가 증가할 수 있습니다.

따라서 다음과 같은 항목도 함께 확인해야 합니다.

```text
SQL 실행 시간

트랜잭션 유지 시간

Connection 사용 시간

Database CPU

Database Lock Wait
```

**Connection Pool 대기는 병목의 증상일 수 있지만, 근본 원인은 느린 SQL이나 긴 트랜잭션일 수도 있습니다.**

---

### N+1 문제로 인한 성능 저하

JPA를 사용하는 서비스에서는 N+1 문제도 주요 병목 원인이 될 수 있습니다.

예를 들어 주문 목록을 조회하는 API가 있다고 가정하겠습니다.

```java
@GetMapping("/api/orders")
public List<OrderResponse> getOrders() {
    return orderService.getOrders();
}
```

Service에서는 주문 목록을 조회합니다.

```java
List<Order> orders = orderRepository.findAll();
```

이후 주문에 연결된 회원 정보를 조회합니다.

```java
return orders.stream()
        .map(order -> new OrderResponse(
                order.getId(),
                order.getMember().getName()
        ))
        .toList();
```

연관관계가 지연 로딩되어 있고 필요한 데이터가 이미 로딩되지 않았다면 다음과 같은 SQL이 발생할 수 있습니다.

```sql
SELECT *
FROM orders;
```

그리고 주문마다 회원을 조회합니다.

```sql
SELECT *
FROM members
WHERE id = ?;
```

```sql
SELECT *
FROM members
WHERE id = ?;
```

```sql
SELECT *
FROM members
WHERE id = ?;
```

이처럼 하나의 목록 조회 이후 여러 추가 쿼리가 발생하는 현상을 N+1 문제라고 합니다.

N+1이 발생하면 데이터베이스에 전달되는 SQL 수가 증가할 수 있습니다.

이 문제는 사용자가 적을 때는 눈에 띄지 않을 수도 있습니다.

하지만 부하 테스트에서 요청 수가 증가하면 DB CPU와 커넥션 사용 시간이 증가하면서 병목으로 나타날 수 있습니다.

따라서 N+1이 의심된다면 다음과 같은 방법을 검토할 수 있습니다.

```text
Fetch Join

EntityGraph

Batch Fetching

DTO Projection
```

어떤 방법이 적절한지는 조회 데이터의 크기와 페이징 여부, 연관관계 구조 등에 따라 달라집니다.

---

### JVM GC가 병목이 되는 경우

Java 애플리케이션에서는 메모리 사용량과 GC도 중요한 성능 지표입니다.

예를 들어 요청을 처리할 때 많은 임시 객체가 생성된다고 가정하겠습니다.

```text
HTTP 요청
    |
    v
DTO 생성
    |
    v
Entity 변환
    |
    v
Collection 생성
    |
    v
JSON 응답 생성
```

요청이 많아지면 객체 생성량도 증가할 수 있습니다.

이때 GC가 자주 발생하거나 일부 GC Pause가 길어지면 요청 처리 지연에 영향을 줄 수 있습니다.

대표적으로 다음 지표를 확인할 수 있습니다.

```text
Heap Used

Heap Max

GC Pause Time

GC Count

Allocation Rate
```

Prometheus에서는 다음과 같은 메트릭을 사용할 수 있습니다.

```promql
jvm_memory_used_bytes
```

```promql
jvm_gc_pause_seconds_sum
```

GC에 사용한 시간의 증가율을 살펴보려면 다음과 같은 쿼리를 사용할 수 있습니다.

```promql
rate(
    jvm_gc_pause_seconds_sum[5m]
)
```

다만 GC 관련 메트릭만으로 모든 지연의 원인을 확정할 수는 없습니다.

예를 들어 P99 응답 시간이 증가한 시점과 GC Pause가 발생한 시점이 일치한다면 GC 영향을 의심할 수 있습니다.

이후 GC 로그, JFR(Java Flight Recorder), 메모리 사용 패턴 등을 함께 분석하여 원인을 좁혀야 합니다.

---

### 병목을 찾는 실제 분석 과정

이제 하나의 예제를 통해 병목을 분석해 보겠습니다.

부하 테스트 결과가 다음과 같다고 가정하겠습니다.

| VU | RPS | P95 | CPU | Hikari Pending |
|---:|---:|---:|---:|---:|
| 10 | 4 | 120ms | 35% | 0 |
| 50 | 21 | 180ms | 48% | 0 |
| 150 | 62 | 320ms | 62% | 1 |
| 300 | 78 | 1,100ms | 68% | 24 |

여기서 확인할 수 있는 현상은 다음과 같습니다.

**첫 번째**

VU가 150명에서 300명으로 증가했지만 RPS는 비례해서 증가하지 않았습니다.

**두 번째**

P95 응답 시간이 320ms에서 1,100ms로 급격히 증가했습니다.

**세 번째**

CPU 사용률은 68%입니다.

CPU가 유일한 병목이라고 단정하기는 어렵습니다.

**네 번째**

Hikari Pending이 24까지 증가했습니다.

DB Connection을 기다리는 요청이 존재할 가능성이 있습니다.

이 결과를 바탕으로 다음 가설을 세울 수 있습니다.

> 데이터베이스 커넥션 획득 지연이 전체 응답 시간 증가에 영향을 주고 있을 수 있다.

하지만 이것은 아직 가설입니다.

이제 다음 항목을 확인해야 합니다.

```text
Connection Pool의 최대 크기

실제 Active Connection 수

Connection 획득 대기 시간

SQL 실행 시간

DB CPU 사용률

트랜잭션 유지 시간

Lock Wait
```

예를 들어 특정 SQL이 2초 동안 실행되고 있다면 해당 쿼리가 커넥션을 오래 점유하고 있을 수 있습니다.

이 경우 Connection Pool 크기를 늘리는 것보다 SQL을 개선하는 것이 더 효과적일 수 있습니다.

---

### 부하 테스트의 다섯 번째 단계 - 병목 개선과 재검증

병목을 발견했다면 개선 작업을 수행합니다.

예를 들어 다음과 같은 문제가 확인되었다고 가정하겠습니다.

```text
상품 검색 SQL

실행 시간: 500ms
```

실행 계획을 확인한 결과 적절한 인덱스가 사용되지 않는다는 사실을 발견했습니다.

이후 인덱스를 추가하고 SQL을 개선했습니다.

```text
개선 전

500ms
```

```text
개선 후

80ms
```

그렇다면 전체 서비스의 성능 문제가 해결되었을까요?

반드시 그렇지는 않습니다.

상품 검색이 빨라지면 애플리케이션이 더 많은 요청을 처리할 수 있습니다.

그 결과 다음과 같은 변화가 발생할 수 있습니다.

```text
상품 검색 병목 개선
    |
    v
애플리케이션 처리량 증가
    |
    v
DB로 전달되는 전체 요청 증가
    |
    v
주문 생성 SQL의 부하 증가
    |
    v
새로운 병목 발생
```

기존 병목이 해결되면 다른 구성요소가 새로운 병목으로 나타날 수 있습니다.

따라서 성능 개선 후에는 다시 부하 테스트를 수행해야 합니다.

```mermaid
flowchart TD
    A["성능 목표 설정"]

    B["부하 테스트 실행"]

    C["성능 지표 확인"]

    D{"목표 충족?"}

    E["병목 분석"]

    F["성능 개선"]

    G["동일 조건 재검증"]

    H["목표 달성"]

    A --> B
    B --> C
    C --> D

    D -->|"NO"| E
    E --> F
    F --> G
    G --> C

    D -->|"YES"| H
```

여기서 중요한 것은 개선 후 테스트 조건을 가능한 한 동일하게 유지하는 것입니다.

예를 들어 다음 조건이 달라지면 개선 효과를 정확하게 비교하기 어려울 수 있습니다.

```text
서버 사양

DB 데이터 수

캐시 상태

사용자 시나리오

VU 또는 RPS

테스트 시간

애플리케이션 설정
```

따라서 성능 개선 전후의 결과를 비교할 때는 이러한 조건을 함께 기록하는 것이 좋습니다.

---

### 실무에서의 활용

#### 1. API별 성능 목표를 분리하기

모든 API에 동일한 응답 시간 기준을 적용할 필요는 없습니다.

예를 들어 다음과 같이 구분할 수 있습니다.

| API | P95 목표 예시 | 특성 |
|---|---:|---|
| 상품 검색 | 300ms | 조회 중심 |
| 상품 상세 | 200ms | 캐시 활용 가능 |
| 장바구니 추가 | 400ms | 데이터 변경 |
| 주문 생성 | 700ms | 트랜잭션 및 재고 처리 |
| 주문 내역 조회 | 400ms | 데이터 조회 |

이 값들은 예시입니다.

실제 목표는 서비스 요구사항과 사용자 경험을 기준으로 설정해야 합니다.

또한 전체 요청의 P95만 확인하면 중요한 API의 성능 저하가 평균적인 트래픽에 묻힐 수 있습니다.

따라서 API별 응답 시간과 오류율을 별도로 확인하는 것이 좋습니다.

#### 2. 데이터 규모를 실제 환경과 비슷하게 구성하기

데이터베이스에 상품이 100개만 존재하는 상황에서 테스트했다고 가정하겠습니다.

이때 상품 검색 API가 20ms 안에 응답했습니다.

그런데 실제 운영 환경에는 상품이 1,000만 개 존재할 수 있습니다.

데이터 규모가 달라지면 다음 요소들이 영향을 받을 수 있습니다.

```text
인덱스 크기

쿼리 실행 계획

디스크 I/O

캐시 적중률

정렬 비용

조인 비용
```

따라서 작은 테스트 데이터에서 측정한 결과가 대규모 운영 데이터에서도 동일하게 유지된다고 가정해서는 안 됩니다.

가능하다면 실제 운영 환경과 유사한 데이터 분포와 규모를 구성해야 합니다.

#### 3. 캐시 적중률을 고려하기

Redis나 애플리케이션 캐시를 사용하는 경우 캐시 적중률이 성능에 큰 영향을 줄 수 있습니다.

예를 들어 상품 조회 API를 반복해서 호출한다고 가정하겠습니다.

```text
GET /api/products/1

GET /api/products/1

GET /api/products/1
```

같은 상품만 계속 조회하면 캐시 적중률이 지나치게 높아질 수 있습니다.

실제 사용자가 다양한 상품을 조회하는 상황과 차이가 생길 수 있습니다.

따라서 테스트 데이터에 다양한 상품 ID를 사용하거나 실제 접근 분포를 반영하는 것이 좋습니다.

예를 들어 인기 상품에 접근이 집중되는 Zipf 형태의 분포 등을 고려할 수 있습니다.

중요한 것은 실제 사용자가 어떤 데이터를 얼마나 자주 조회하는지에 가깝게 모델링하는 것입니다.

#### 4. 부하 발생기 자체의 성능을 확인하기

부하 테스트에서는 서버뿐 아니라 부하 발생기에도 자원이 필요합니다.

예를 들어 k6를 실행하는 컴퓨터의 CPU가 100%에 가까워졌다고 가정하겠습니다.

이 경우 충분한 부하를 발생시키지 못할 수 있습니다.

따라서 다음 항목을 확인해야 합니다.

```text
부하 발생기 CPU

부하 발생기 메모리

네트워크 대역폭

사용 가능한 소켓 수

VU 수

dropped_iterations
```

필요하다면 부하 발생기를 여러 대로 분산할 수도 있습니다.

**부하 테스트 결과를 해석하기 전에 부하 발생기가 목표 트래픽을 제대로 생성했는지 확인해야 합니다.**

#### 5. Warm-up 구간과 측정 구간을 구분하기

다음과 같은 테스트를 생각해 보겠습니다.

```text
Warm-up

Ramp-up

Steady State

Ramp-down
```

이 네 구간의 성능 특성은 서로 다를 수 있습니다.

특히 전체 실행 시간의 평균 응답 시간만 계산하면 안정적인 부하 유지 구간의 성능을 정확하게 파악하기 어려울 수 있습니다.

따라서 실제 목표를 검증할 때는 **목표 부하를 유지한 구간의 지표를 별도로 분석하는 것**이 좋습니다.

k6의 Threshold를 전체 시나리오에 적용하면 Warm-up과 Ramp-up 구간의 지표까지 포함될 수 있습니다.

따라서 측정 구간을 분리하거나 태그를 활용하여 목표 구간에 대한 별도 기준을 적용할 수 있습니다.

#### 6. 평균 RPS보다 시간대별 RPS를 확인하기

테스트 전체의 평균 RPS가 100이라고 가정하겠습니다.

그런데 실제 시간대별 결과는 다음과 같을 수 있습니다.

| 시간 | RPS |
|---|---:|
| 1분 | 150 |
| 2분 | 140 |
| 3분 | 100 |
| 4분 | 70 |
| 5분 | 40 |

전체 평균만 보면 서버가 100 RPS를 처리한 것처럼 보입니다.

하지만 시간이 지날수록 처리량이 감소하고 있습니다.

이러한 현상은 다음과 같은 원인으로 발생할 수 있습니다.

```text
응답 시간 증가

Connection Pool 대기 증가

GC 지연 증가

DB 처리량 포화

외부 API 지연
```

따라서 부하 테스트에서는 시간에 따른 처리량 변화를 함께 확인해야 합니다.

#### 7. 서버의 처리량과 응답 시간을 함께 분석하기

서버의 처리량이 증가하면 응답 시간도 반드시 증가할까요?

항상 그렇지는 않습니다.

처음에는 요청을 처리할 여유가 있기 때문에 처리량이 증가해도 응답 시간이 크게 변하지 않을 수 있습니다.

하지만 특정 자원이 포화되기 시작하면 대기열이 증가하고 응답 시간이 급격히 늘어날 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
50 RPS

P95 = 100ms
```

```text
100 RPS

P95 = 150ms
```

```text
150 RPS

P95 = 300ms
```

```text
180 RPS

P95 = 1,500ms
```

마지막 구간에서는 처리량 증가 폭보다 응답 시간 증가 폭이 훨씬 큽니다.

이러한 구간은 시스템이 처리 한계에 가까워졌다는 신호일 수 있습니다.

따라서 **더 많은 요청을 처리했다는 사실보다 그 처리량을 어떤 응답 시간과 오류율로 유지했는지**가 중요합니다.

#### 8. Little's Law를 이용해 동시 처리량을 이해하기

시스템 성능을 이해할 때 참고할 수 있는 공식이 있습니다.

바로 Little's Law입니다.

안정적인 시스템에서 장기 평균적으로 다음 관계가 성립합니다.

\[
L=\lambda W
\]

각 기호의 의미는 다음과 같습니다.

| 기호 | 의미 |
|---|---|
| \(L\) | 시스템 내 평균 작업 수 |
| \(\lambda\) | 평균 작업 도착률 또는 처리율 |
| \(W\) | 평균 체류 시간 |

예를 들어 초당 100개의 요청이 처리되고 평균 응답 시간이 0.2초라고 가정하겠습니다.

\[
L=100\times0.2
\]

\[
L=20
\]

즉, 해당 측정 경계 안에 평균적으로 약 20개의 요청이 존재한다고 해석할 수 있습니다.

이 공식은 동시 요청 수와 처리량, 응답 시간의 관계를 이해하는 데 도움이 됩니다.

다만 다음 개념은 구분해야 합니다.

```text
동시 처리 중인 요청 수

가상 사용자 수
```

가상 사용자는 응답을 읽거나 Think Time을 보내고 있을 수도 있습니다.

따라서 VU 전체가 항상 서버에서 처리 중인 요청 수를 의미하는 것은 아닙니다.

또한 Little's Law는 안정적인 상태에서의 평균 관계이므로 급격한 트래픽 변화나 비정상적인 과부하 구간에 그대로 적용할 때는 주의해야 합니다.

#### 9. 주문·결제 API의 테스트 데이터를 격리하기

쇼핑 서비스에서는 주문 생성과 결제 요청이 실제 데이터를 변경합니다.

따라서 부하 테스트에서 다음 문제가 발생할 수 있습니다.

```text
테스트 주문 대량 생성

테스트 재고 소진

실제 결제 발생

실제 알림 발송

정산 데이터 오염
```

이러한 문제를 방지하려면 테스트 전용 환경을 사용해야 합니다.

특히 결제 API는 실제 결제가 발생하지 않도록 PG의 테스트 환경이나 Mock 서버를 사용하는 것이 적절합니다.

또한 데이터베이스에 생성된 테스트 데이터를 정리하는 전략도 필요합니다.

예를 들어 다음과 같은 식별자를 사용할 수 있습니다.

```text
testRunId

testUserId

testOrderId
```

이러한 식별자를 활용하면 테스트가 끝난 뒤 해당 실행에서 생성된 데이터를 구분하는 데 도움이 됩니다.

#### 10. 테스트 도중 데이터 정합성도 검증하기

부하 테스트에서는 응답 시간과 처리량만 확인하는 경우가 있습니다.

하지만 데이터 변경이 발생하는 API라면 정합성도 중요합니다.

예를 들어 재고가 100개인 상품에 주문 요청 200개가 동시에 들어왔다고 가정하겠습니다.

서버가 빠르게 응답했다고 해서 정상적으로 처리되었다고 볼 수 있을까요?

그렇지 않습니다.

다음과 같은 문제가 발생했을 수 있습니다.

```text
재고가 음수가 됨

중복 주문 생성

결제 중복 승인

정원 초과

재고와 주문 수량 불일치
```

따라서 부하 테스트 후에는 다음과 같은 불변식도 검증하는 것이 좋습니다.

```text
재고 >= 0

주문 중복 없음

결제 승인 중복 없음

발급 쿠폰 수 <= 발급 한도
```

**부하가 높은 상황에서도 비즈니스 규칙이 유지되는지 확인하는 것이 중요합니다.**

#### 11. 관찰 가능성(Observability)을 함께 구성하기

부하 테스트 도구는 주로 클라이언트 관점의 응답 결과를 확인합니다.

하지만 내부 병목을 찾으려면 서버의 실행 흐름을 관찰해야 합니다.

대표적으로 다음 세 가지를 활용할 수 있습니다.

| 구분 | 확인할 내용 |
|---|---|
| Metrics | CPU, 메모리, RPS, 응답 시간, Connection Pool |
| Logs | 예외, Timeout, Slow Query, 오류 메시지 |
| Traces | 요청이 어떤 구간에서 시간을 소비했는가? |

예를 들어 다음과 같은 Trace가 있다고 가정하겠습니다.

```text
HTTP 요청

총 1,200ms
```

```text
Controller

10ms
```

```text
Service

20ms
```

```text
DB Connection 대기

800ms
```

```text
SQL 실행

350ms
```

이러한 정보를 확인하면 실제로 어디에서 지연이 발생하는지 더 정확하게 파악할 수 있습니다.

단순히 Service 메서드가 느리다는 사실보다 원인을 구체적으로 분석할 수 있다는 장점이 있습니다.

#### 12. 부하 테스트를 CI/CD에 연결하기

부하 테스트를 한 번 실행하고 끝내는 것보다 변경 이후에도 반복해서 검증하는 것이 좋습니다.

예를 들어 다음과 같은 흐름을 구성할 수 있습니다.

```text
코드 변경
    |
    v
빌드
    |
    v
테스트 환경 배포
    |
    v
k6 성능 테스트
    |
    v
Threshold 확인
    |
    +-- 성공 → 다음 단계
    |
    +-- 실패 → 성능 회귀 분석
```

k6의 Threshold가 실패하면 실행 결과를 실패로 처리하여 CI에서 확인하도록 구성할 수 있습니다.

다만 모든 Pull Request마다 장시간의 300 VU 테스트를 실행하는 것은 비용이 클 수 있습니다.

따라서 다음과 같이 구분하는 것도 하나의 방법입니다.

```text
Pull Request

짧은 Smoke Performance Test
```

```text
정기 빌드

주요 API 부하 테스트
```

```text
릴리스 전

실제 운영 시나리오 기반 부하 테스트
```

이렇게 하면 성능 문제를 지속적으로 확인하면서 테스트 비용을 관리할 수 있습니다.

---

### 부하 테스트에서 자주 발생하는 실수

#### 1. 목표 없이 많은 요청만 보내는 경우

```text
가상 사용자 1,000명

테스트 완료
```

이러한 결과만으로는 성공 여부를 판단하기 어렵습니다.

목표 응답 시간과 오류율, 처리량을 함께 정의해야 합니다.

#### 2. 단일 API만 테스트하고 전체 서비스 성능으로 해석하는 경우

특정 조회 API는 매우 빠를 수 있습니다.

하지만 주문이나 결제처럼 복잡한 트랜잭션을 수행하는 API는 다른 성능 특성을 가질 수 있습니다.

따라서 단일 API 테스트와 사용자 시나리오 테스트의 목적을 구분해야 합니다.

#### 3. 평균 응답 시간만 확인하는 경우

평균값은 일부 느린 요청을 숨길 수 있습니다.

P95와 P99를 함께 확인해야 합니다.

#### 4. VU를 RPS와 동일하게 생각하는 경우

300 VU가 300 RPS를 의미하지 않습니다.

VU는 가상 사용자 수이고 RPS는 초당 요청 수입니다.

#### 5. Think Time을 고려하지 않는 경우

사용자가 화면을 읽거나 다음 행동을 결정하는 시간이 없다면 실제 사용 패턴보다 과도한 요청이 발생할 수 있습니다.

#### 6. 처음부터 최대 부하를 적용하는 경우

처음부터 목표 부하를 적용하면 어느 구간에서 성능이 악화되었는지 파악하기 어려울 수 있습니다.

단계적으로 부하를 증가시키면 병목이 나타나는 구간을 확인하기 쉽습니다.

#### 7. 서버 지표를 수집하지 않는 경우

응답 시간이 느려졌다는 사실만으로 원인을 알 수는 없습니다.

CPU, GC, HikariCP, SQL, 네트워크 등의 지표를 함께 분석해야 합니다.

#### 8. DB 데이터를 너무 적게 생성하는 경우

작은 데이터셋에서 좋은 성능이 나왔다고 해서 운영 규모에서도 동일한 결과가 나타나는 것은 아닙니다.

실제 데이터 규모와 분포를 고려해야 합니다.

#### 9. 부하 발생기 자체의 한계를 확인하지 않는 경우

테스트 도구가 충분한 부하를 발생시키지 못하면 결과를 잘못 해석할 수 있습니다.

#### 10. 개선 후 재테스트를 하지 않는 경우

성능 개선 효과는 동일한 조건에서 다시 측정해야 합니다.

다른 구성요소가 새로운 병목으로 나타날 수도 있습니다.

#### 11. 오류율만 확인하고 비즈니스 정합성을 확인하지 않는 경우

HTTP 200 응답이 발생했다고 해서 주문이나 결제가 항상 올바르게 처리되었다는 뜻은 아닙니다.

데이터베이스의 최종 상태도 검증해야 합니다.

#### 12. 테스트 결과를 한 번의 실행으로 확정하는 경우

성능 측정에는 다양한 변동 요인이 존재합니다.

예를 들어 다음과 같습니다.

```text
JVM 상태

GC 발생 시점

캐시 적중률

DB Buffer Pool 상태

네트워크 지연

다른 프로세스의 자원 사용
```

따라서 중요한 성능 개선 결과는 여러 번 측정하고 일관된 경향이 나타나는지 확인하는 것이 좋습니다.

---

### 부하 테스트를 위한 실무 체크리스트

실제로 부하 테스트를 수행할 때는 다음 항목을 확인할 수 있습니다.

| 단계 | 확인 항목 |
|---|---|
| 목표 설정 | 예상 VU 또는 요청 도착률이 정의되었는가? |
| 목표 설정 | RPS, P95, P99, 오류율 기준이 있는가? |
| 시나리오 | 실제 사용자 행동 흐름을 반영했는가? |
| 시나리오 | 조회와 쓰기 API의 비율이 적절한가? |
| 시나리오 | Think Time을 반영했는가? |
| 환경 | 부하 발생기와 서버가 분리되어 있는가? |
| 환경 | DB 데이터 크기가 실제 환경과 유사한가? |
| 환경 | 캐시 상태가 테스트 목적에 적절한가? |
| 실행 | Warm-up을 수행했는가? |
| 실행 | 부하를 단계적으로 증가시켰는가? |
| 실행 | 목표 부하를 충분히 유지했는가? |
| 측정 | API별 응답 시간과 오류율을 확인했는가? |
| 측정 | CPU, JVM, GC, HikariCP를 확인했는가? |
| 측정 | 부하 발생기가 목표 트래픽을 생성했는가? |
| 분석 | 병목 지점에 대한 근거를 확보했는가? |
| 분석 | SQL 실행 계획이나 Trace를 분석했는가? |
| 개선 | 병목을 해결한 뒤 동일 조건으로 재검증했는가? |
| 검증 | 주문·재고 등 비즈니스 정합성을 확인했는가? |
| 기록 | 테스트 환경과 설정, 결과를 기록했는가? |

모든 항목을 매번 동일한 수준으로 적용할 필요는 없습니다.

단순한 API 성능 측정과 릴리스 전 대규모 부하 검증은 필요한 범위가 다를 수 있습니다.

하지만 최소한 **목표, 시나리오, 측정, 분석, 재검증**의 흐름은 유지하는 것이 좋습니다.

---

### 구조 - 부하 테스트의 전체 프로세스

지금까지 살펴본 내용을 하나의 흐름으로 정리해 보겠습니다.

부하 테스트는 크게 두 단계로 나눌 수 있습니다.

첫 번째는 준비 단계입니다.

두 번째는 실행과 개선 단계입니다.

#### 준비 단계

```text
목표 트래픽 정의
    |
    v
성능 통과 기준 설정
    |
    v
사용자 행동 시나리오 구성
    |
    v
테스트 데이터 및 환경 준비
```

이 단계에서는 다음 질문에 답해야 합니다.

```text
어느 정도의 부하를 줄 것인가?

어떤 응답 시간을 목표로 할 것인가?

어떤 요청을 어떤 비율로 발생시킬 것인가?

어떤 환경에서 측정할 것인가?
```

#### 실행과 개선 단계

```text
Warm-up
    |
    v
부하 단계적 증가
    |
    v
목표 부하 유지
    |
    v
메트릭 및 트레이스 분석
    |
    v
병목 개선
    |
    v
동일 조건 재검증
```

이를 전체 구조로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["목표 트래픽 정의"]

    B["성능 통과 기준 설정"]

    C["사용자 시나리오 작성"]

    D["테스트 환경 준비"]

    E["Warm-up"]

    F["단계적 부하 증가"]

    G["목표 부하 유지"]

    H["메트릭과 트레이스 분석"]

    I{"목표 만족?"}

    J["병목 개선"]

    K["동일 조건 재검증"]

    L["테스트 완료"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I

    I -->|"NO"| J
    J --> K
    K --> H

    I -->|"YES"| L
```

이 구조에서 중요한 것은 테스트와 개선이 한 번으로 끝나지 않는다는 점입니다.

병목을 개선하면 시스템은 더 많은 요청을 처리할 수 있습니다.

그 과정에서 다른 구성요소가 새로운 병목으로 나타날 수 있습니다.

따라서 **병목을 찾고, 개선하고, 같은 조건에서 다시 검증하는 과정을 반복해야 합니다.**

---

### 정리

부하 테스트는 서비스가 예상되는 트래픽을 원하는 성능 기준 안에서 처리할 수 있는지 확인하는 과정입니다.

단순히 많은 HTTP 요청을 발생시키는 것만으로는 충분하지 않습니다.

먼저 서비스의 목표를 정의해야 합니다.

```text
예상 트래픽

목표 처리량

P95, P99 응답 시간

허용 오류율

자원 사용 상태
```

다음으로 실제 사용자 행동을 반영한 시나리오를 구성해야 합니다.

예를 들어 쇼핑 서비스라면 다음과 같습니다.

```text
상품 검색
    |
    v
상품 상세 조회
    |
    v
장바구니 추가
    |
    v
주문 생성
    |
    v
주문 내역 조회
```

이때 모든 사용자가 동일한 경로를 수행하는 것은 아닙니다.

따라서 실제 사용 패턴에 따라 행동 비율을 조정해야 합니다.

또한 사용자가 화면을 읽거나 다음 행동을 결정하는 Think Time도 고려해야 합니다.

그다음에는 부하를 단계적으로 증가시킵니다.

```text
10 VU
    |
    v
50 VU
    |
    v
150 VU
    |
    v
300 VU
```

이렇게 하면 어느 구간부터 응답 시간이 증가하고 오류가 발생하는지 확인하기 쉽습니다.

하지만 부하 테스트 도구의 결과만으로 병목의 원인을 알 수는 없습니다.

따라서 Spring Boot Actuator, Micrometer, Prometheus, Grafana 등을 이용해 애플리케이션 내부의 지표를 함께 확인해야 합니다.

대표적으로 다음 항목이 중요합니다.

```text
HTTP 응답 시간

CPU 사용률

JVM 메모리

GC Pause

HikariCP Pending Connection

SQL 실행 시간

Database Lock Wait
```

예를 들어 HikariCP Pending이 증가한다고 해서 무조건 Connection Pool 크기를 늘리는 것이 정답은 아닙니다.

느린 SQL이나 긴 트랜잭션이 커넥션을 오래 점유하고 있는 것이 근본 원인일 수도 있습니다.

따라서 메트릭과 트레이스를 이용해 실제 병목을 좁혀야 합니다.

또한 VU와 RPS를 혼동해서는 안 됩니다.

VU는 가상 사용자 수입니다.

RPS는 초당 HTTP 요청 수입니다.

가상 사용자가 어떤 시나리오를 수행하고 응답을 얼마나 기다리는지에 따라 실제 RPS가 달라집니다.

특히 고정된 VU가 작업을 반복하는 Closed Model에서는 서버가 느려질수록 요청 발생 속도가 감소할 수 있습니다.

반면 Open Model에서는 설정된 도착률에 따라 새로운 작업을 시작하도록 시도합니다.

따라서 테스트 목적에 적절한 부하 모델을 선택해야 합니다.

마지막으로 성능 개선 이후에는 반드시 같은 조건에서 다시 검증해야 합니다.

예를 들어 상품 검색 SQL을 최적화하면 애플리케이션은 더 많은 요청을 처리할 수 있습니다.

그러나 증가한 요청이 데이터베이스로 전달되면서 새로운 병목을 발생시킬 수도 있습니다.

결국 부하 테스트는 다음 과정을 반복하는 작업입니다.

```text
목표 설정
    |
    v
시나리오 설계
    |
    v
부하 발생
    |
    v
성능 측정
    |
    v
병목 분석
    |
    v
성능 개선
    |
    v
재검증
```

이 과정에서 가장 중요한 것은 단순히 서버가 얼마나 많은 요청을 처리하는지 확인하는 것이 아닙니다.

**우리가 예상한 트래픽에서 사용자가 기대하는 응답 시간과 안정성을 제공할 수 있는지 검증하는 것**입니다.

#### 한 줄 요약

**부하 테스트는 예상 트래픽과 성능 목표를 먼저 정의하고, 실제 사용자 행동을 반영한 시나리오로 부하를 단계적으로 증가시키면서 RPS, P95·P99, 오류율, CPU, GC, DB 커넥션 등의 지표를 분석하고, 발견한 병목을 개선한 뒤 동일 조건에서 재검증하는 과정입니다.**
