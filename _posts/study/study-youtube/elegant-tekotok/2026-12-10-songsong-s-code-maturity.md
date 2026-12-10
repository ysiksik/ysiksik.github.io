---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 송송의 이해하면 인생이 달라지는 코드 성숙도
date: '2026-12-10 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 송송의 이해하면 인생이 달라지는 코드 성숙도 
[https://youtu.be/k24GxDlnMzM?si=nZUqSpaJEWlKS6Tb](https://youtu.be/k24GxDlnMzM?si=nZUqSpaJEWlKS6Tb)

# 송송의 이해하면 인생이 달라지는 코드 성숙도
* toc
{:toc}

---


### 코드 성숙도 완벽 이해 - 비대한 Service를 개선하는 객체지향 설계와 도메인 중심 리팩터링

Spring Boot를 이용해 백엔드 애플리케이션을 개발하다 보면 비즈니스 로직을 어디에 작성해야 할지 고민하게 됩니다.

일반적으로 다음과 같은 계층형 아키텍처를 사용합니다.

```text
Controller
    |
    v
Service
    |
    v
Repository
    |
    v
Database
```

Controller는 HTTP 요청과 응답을 처리합니다.

Repository는 데이터베이스에서 데이터를 조회하거나 저장합니다.

그렇다면 Service는 어떤 책임을 가져야 할까요?

많은 개발자가 다음과 같이 설명합니다.

> Service는 비즈니스 로직을 처리하는 계층입니다.

이 설명이 틀린 것은 아닙니다.

하지만 조금 더 구체적으로 생각해 볼 필요가 있습니다.

Service가 비즈니스 로직을 처리한다는 것은 **모든 비즈니스 규칙과 조건문을 Service 클래스에 작성해야 한다는 의미일까요?**

예를 들어 다음과 같은 Service가 있다고 가정하겠습니다.

```java
@Service
@RequiredArgsConstructor
public class ReservationService {

    private final SlotRepository slotRepository;
    private final ReservationRepository reservationRepository;

    @Transactional
    public Reservation reserve(
            Long slotId,
            Long memberId
    ) {

        Slot slot = slotRepository.findById(slotId)
                .orElseThrow();

        if (reservationRepository
                .existsBySlotIdAndMemberId(slotId, memberId)) {

            throw new IllegalStateException(
                    "이미 예약한 사용자입니다."
            );
        }

        boolean alreadyReserved =
                reservationRepository
                        .existsBySlotIdAndStatus(
                                slotId,
                                ReservationStatus.RESERVED
                        );

        if (alreadyReserved) {

            Reservation reservation =
                    Reservation.waiting(slotId, memberId);

            return reservationRepository.save(reservation);
        }

        Reservation reservation =
                Reservation.reserved(slotId, memberId);

        return reservationRepository.save(reservation);
    }
}
```

이 코드는 방탈출 예약 기능을 구현한 예제입니다.

사용자가 특정 시간대의 방탈출을 예약하려고 할 때 다음 규칙을 적용합니다.

1. 동일한 사용자가 같은 시간대를 중복 예약할 수 없습니다.
2. 다른 사용자가 이미 예약했다면 예약 대기 상태로 등록합니다.
3. 아무도 예약하지 않았다면 예약 확정 상태로 등록합니다.

기능적으로는 자연스러운 구현입니다.

하지만 Service에 작성된 코드를 자세히 살펴보면 다음과 같은 의문이 생깁니다.

**중복 예약을 판단하는 것은 Service의 책임일까요?**

**다른 사용자의 예약 여부를 확인하는 것도 Service의 책임일까요?**

**예약과 예약 대기 중 어떤 상태로 등록할지 결정하는 것도 Service의 책임일까요?**

현재 Service는 다음 역할을 모두 수행하고 있습니다.

```text
ReservationService
    |
    |-- 예약 슬롯 조회
    |
    |-- 중복 예약 검증
    |
    |-- 기존 예약 여부 판단
    |
    |-- 예약 상태 결정
    |
    |-- Reservation 객체 생성
    |
    |-- 데이터베이스 저장
```

Service가 데이터 조회와 저장뿐 아니라 비즈니스 규칙의 세부적인 판단까지 모두 담당합니다.

처음에는 문제가 없어 보일 수 있습니다.

하지만 기능이 복잡해질수록 Service에는 더 많은 조건문과 검증 로직이 추가됩니다.

이러한 코드는 어떻게 개선할 수 있을까요?

단순히 메서드를 분리하면 해결될까요?

아니면 새로운 Service 클래스를 만들어 책임을 나누면 될까요?

코드 성숙도를 이해하려면 이 질문보다 먼저 생각해야 할 것이 있습니다.

**이 비즈니스 규칙을 가장 잘 알고 있어야 하는 객체는 누구인가?**

이 질문에서부터 객체지향적인 리팩터링이 시작됩니다.

---

### 개념

#### 코드 성숙도란?

코드 성숙도(Code Maturity)는 맥락에 따라 다양한 의미로 사용될 수 있습니다.

예를 들어 코드의 안정성, 유지보수성, 테스트 수준, 설계 품질 등을 종합적으로 표현하는 경우도 있습니다.

여기서는 그중에서도 **객체 간 책임 분배와 도메인 모델의 설계 완성도**에 집중하겠습니다.

코드가 성숙해진다는 것은 단순히 코드의 길이가 짧아지는 것이 아닙니다.

각 객체가 자신이 알아야 하는 상태와 수행해야 하는 행동을 적절하게 가지고, 객체들이 서로 협력하도록 설계가 개선되는 과정으로 이해할 수 있습니다.

예를 들어 다음 구조를 생각해 보겠습니다.

```text
                 Service
                    |
         -----------------------
         |          |          |
       검증        판단        실행
         |          |          |
         -----------------------
                    |
                 Domain
                    |
                  Data
```

Service가 비즈니스 규칙의 대부분을 담당합니다.

Domain은 데이터를 저장하거나 전달하는 역할만 수행합니다.

이러한 구조에서는 도메인 객체가 비즈니스 로직을 거의 가지고 있지 않습니다.

반면 다음 구조는 어떨까요?

```text
                 Service
                    |
               흐름과 조율
                    |
         -----------------------
         |          |          |
       Domain A   Domain B   Domain C
         |          |          |
       검증        판단        실행
```

Service는 비즈니스 작업의 전체적인 흐름을 조율합니다.

실제 비즈니스 규칙은 해당 규칙을 가장 잘 알고 있는 도메인 객체에서 처리합니다.

이렇게 하면 도메인 객체의 책임이 명확해지고 Service가 수행해야 할 역할도 구체적으로 드러납니다.

여기서 추구하는 방향은 다음과 같습니다.

**Service는 애플리케이션의 흐름을 조율하고, Domain은 비즈니스 규칙을 책임지는 구조입니다.**

다만 이것이 모든 Service를 무조건 짧게 만들어야 한다는 뜻은 아닙니다.

객체의 책임이 적절하다면 Service에 일정 수준의 로직이 존재해도 괜찮습니다.

중요한 것은 코드의 줄 수가 아니라 책임의 위치입니다.

---

### Service의 책임은 무엇인가?

Service라는 이름으로 불리는 클래스는 프로젝트의 아키텍처에 따라 서로 다른 역할을 가질 수 있습니다.

DDD 관점에서는 다음 두 개념을 구분할 수 있습니다.

- Application Service
- Domain Service

두 개념은 이름이 비슷하지만 책임이 다릅니다.

#### Application Service

Application Service는 애플리케이션의 유스케이스를 수행하는 역할입니다.

예를 들어 사용자가 상품을 주문하는 과정을 생각해 보겠습니다.

```text
주문 요청
    |
    v
회원 조회
    |
    v
상품 조회
    |
    v
주문 생성
    |
    v
주문 저장
    |
    v
응답 반환
```

Application Service는 전체적인 작업 순서를 조율합니다.

다음과 같은 책임을 가질 수 있습니다.

| 책임 | 설명 |
|---|---|
| 유스케이스 실행 | 사용자가 요청한 기능 수행 |
| 데이터 조회 | Repository를 통해 필요한 데이터 확보 |
| 객체 협력 조율 | 여러 도메인 객체의 메서드 호출 |
| 트랜잭션 관리 | 작업의 일관성을 위한 트랜잭션 경계 설정 |
| 결과 저장 | Repository를 통해 변경 사항 반영 |
| 결과 반환 | 실행 결과를 응답 객체로 변환 |

예를 들어 다음과 같은 코드입니다.

```java
@Service
@RequiredArgsConstructor
public class OrderService {

    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;

    @Transactional
    public Order order(Long productId, int quantity) {

        Product product = productRepository.findById(productId)
                .orElseThrow();

        Order order = product.order(quantity);

        return orderRepository.save(order);
    }
}
```

이 Service는 크게 세 가지 작업을 수행합니다.

```text
1. Product 조회

2. Product에 주문 요청

3. 생성된 Order 저장
```

중요한 것은 다음 코드입니다.

```java
Order order = product.order(quantity);
```

Service가 상품의 재고를 직접 확인하고 주문 가능 여부를 판단하는 것이 아닙니다.

주문에 필요한 비즈니스 규칙을 `Product`에 위임합니다.

이러한 구조에서는 `Product` 객체가 자신의 상태와 관련된 규칙을 책임질 수 있습니다.

#### Domain Service

그렇다면 모든 비즈니스 규칙을 반드시 하나의 Entity 안에 넣어야 할까요?

그렇지는 않습니다.

예를 들어 서로 다른 도메인 객체를 함께 고려해야 하는 규칙이 있다고 가정하겠습니다.

```text
계좌 A에서 계좌 B로 송금
```

송금은 두 계좌가 함께 참여하는 비즈니스 작업입니다.

단순히 한 계좌만의 책임으로 표현하기 어려울 수 있습니다.

이런 경우 도메인 규칙을 표현하는 별도의 Domain Service를 사용할 수 있습니다.

다만 Domain Service가 단순히 Repository를 호출하고 조건문을 실행하는 또 다른 거대한 Service가 되어서는 안 됩니다.

객체 자체에 책임을 두기 어려운 도메인 규칙을 표현할 때 사용하는 것이 적절합니다.

---

### Anemic Domain Model과 Rich Domain Model

코드 성숙도를 이해할 때 중요한 개념이 있습니다.

바로 Anemic Domain Model과 Rich Domain Model입니다.

#### Anemic Domain Model이란?

Anemic Domain Model은 도메인 객체가 데이터와 접근자 중심으로 구성되고, 실제 비즈니스 로직은 외부 Service에 집중되는 형태를 말합니다.

예를 들어 다음과 같은 객체가 있습니다.

```java
public class Product {

    private Long id;
    private int stock;

    public int getStock() {
        return stock;
    }

    public void setStock(int stock) {
        this.stock = stock;
    }
}
```

이 객체는 상품의 재고 데이터를 가지고 있습니다.

하지만 재고를 차감할 때 어떤 규칙을 지켜야 하는지는 알지 못합니다.

실제 비즈니스 규칙은 Service에 존재합니다.

```java
@Service
public class ProductService {

    public void decreaseStock(Product product, int quantity) {

        if (quantity <= 0) {
            throw new IllegalArgumentException(
                    "수량은 1 이상이어야 합니다."
            );
        }

        if (product.getStock() < quantity) {
            throw new IllegalStateException(
                    "재고가 부족합니다."
            );
        }

        product.setStock(product.getStock() - quantity);
    }
}
```

이 코드에서는 다음 규칙이 모두 Service에 존재합니다.

```text
차감 수량은 1 이상이어야 한다.

현재 재고보다 많이 차감할 수 없다.

재고를 차감한다.
```

그런데 이 규칙을 가장 잘 알고 있어야 하는 객체는 누구일까요?

상품의 재고를 가지고 있는 `Product`입니다.

#### Rich Domain Model이란?

Rich Domain Model은 도메인 객체가 자신의 상태와 관련된 비즈니스 행동을 함께 가지는 설계 방식입니다.

앞선 코드를 다음과 같이 개선할 수 있습니다.

```java
public class Product {

    private Long id;
    private int stock;

    public void decreaseStock(int quantity) {

        if (quantity <= 0) {
            throw new IllegalArgumentException(
                    "수량은 1 이상이어야 합니다."
            );
        }

        if (stock < quantity) {
            throw new IllegalStateException(
                    "재고가 부족합니다."
            );
        }

        stock -= quantity;
    }
}
```

이제 외부에서는 다음과 같이 요청합니다.

```java
product.decreaseStock(quantity);
```

외부 객체가 `Product`의 재고를 조회하고 직접 판단할 필요가 없습니다.

상품 객체 스스로 자신의 규칙을 검증하고 상태를 변경합니다.

두 구조를 비교하면 다음과 같습니다.

| 구분 | Anemic Domain Model | Rich Domain Model |
|---|---|---|
| 도메인 객체 | 데이터 중심 | 상태와 행동을 함께 표현 |
| 비즈니스 규칙 | 주로 Service에 위치 | 관련 도메인 객체에 위치 |
| Service | 세부 규칙까지 처리 | 작업 흐름과 객체 협력 조율 |
| 캡슐화 | 상태 변경 규칙이 외부로 노출되기 쉬움 | 상태와 관련 규칙을 함께 보호 |
| 테스트 | Service 중심 테스트 비중 증가 | 도메인 단위 테스트 가능 |

중요한 점은 Rich Domain Model을 사용한다고 모든 프로젝트가 반드시 더 좋은 구조가 되는 것은 아니라는 것입니다.

단순한 CRUD 애플리케이션에서는 Transaction Script 형태가 적절할 수도 있습니다.

하지만 복잡한 비즈니스 규칙이 존재한다면 도메인 객체가 행동을 가지도록 설계하는 것이 유지보수에 도움이 될 수 있습니다.

---

### 왜 사용하는가?

#### 1. Service가 지나치게 비대해지는 문제를 해결하기 위해

하나의 Service에 모든 비즈니스 규칙을 작성하면 기능이 증가할수록 코드가 복잡해집니다.

예를 들어 예약 Service가 다음 기능을 모두 담당한다고 가정하겠습니다.

```text
예약 생성

중복 예약 검증

예약 취소

예약 대기 등록

예약 대기 순서 변경

예약 확정

예약 만료

예약 가능 시간 검증
```

처음에는 간단한 Service였더라도 시간이 지나면 수많은 조건문이 추가될 수 있습니다.

이러한 구조에서는 특정 기능을 변경할 때 다른 기능에 미치는 영향을 파악하기 어려워집니다.

반면 비즈니스 규칙을 적절한 도메인 객체에 분리하면 변경 범위를 줄일 수 있습니다.

#### 2. 도메인 규칙을 독립적으로 테스트하기 위해

비즈니스 규칙이 Service에 존재하면 해당 규칙을 테스트하기 위해 Repository를 Mocking하거나 Spring의 테스트 환경을 구성해야 할 수 있습니다.

예를 들어 다음과 같은 테스트입니다.

```text
Service 테스트
    |
    |-- Repository Mock
    |
    |-- Entity 반환 설정
    |
    |-- Service 실행
    |
    |-- Repository 호출 검증
    |
    └-- 결과 검증
```

반면 도메인 객체가 비즈니스 규칙을 가지고 있다면 다음처럼 테스트할 수 있습니다.

```text
Domain 객체 생성
    |
    v
Domain 메서드 호출
    |
    v
결과 검증
```

Spring Context나 데이터베이스 없이 순수 Java 객체만으로 검증할 수 있는 영역이 늘어납니다.

#### 3. 비즈니스 규칙을 한곳에서 관리하기 위해

동일한 비즈니스 규칙이 여러 Service에 흩어져 있다면 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
ReservationService

중복 예약 검증
```

```text
WaitingService

중복 예약 검증
```

```text
AdminReservationService

중복 예약 검증
```

세 곳에 같은 규칙이 존재하면 정책을 변경할 때 모든 코드를 수정해야 합니다.

반면 관련 도메인 객체가 해당 규칙을 책임지면 여러 사용 사례에서 같은 규칙을 재사용할 수 있습니다.

단, 여러 Service가 실제로 그 도메인 로직을 사용하도록 구조를 일관되게 유지해야 합니다.

---

### 주요 특징

#### 1. 책임을 중심으로 설계한다

객체지향 설계에서 중요한 것은 객체가 가지고 있는 데이터뿐 아니라 수행해야 할 책임입니다.

예를 들어 다음 객체가 있습니다.

```text
Reservation

Reservations

Slot

ReservationService
```

각 객체는 서로 다른 책임을 가질 수 있습니다.

| 객체 | 적절한 책임 |
|---|---|
| `Slot` | 예약 가능한 날짜·시간·테마 표현 |
| `Reservation` | 개별 예약의 상태와 정보 표현 |
| `Reservations` | 특정 슬롯의 예약 집합에 적용되는 규칙 |
| `ReservationService` | 예약 생성 유스케이스의 흐름 조율 |

이러한 책임 분배가 명확해질수록 객체 간 협력 구조도 이해하기 쉬워집니다.

#### 2. 데이터와 행동을 함께 배치한다

객체가 자신의 상태를 외부에 전달하고 외부 객체가 판단하도록 만드는 대신, 필요한 행동을 객체에 요청할 수 있습니다.

이는 객체지향 설계의 **Tell, Don't Ask** 원칙과 연결됩니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
if (product.getStock() >= quantity) {
    product.setStock(product.getStock() - quantity);
}
```

외부에서 상품의 상태를 조회하고 직접 판단합니다.

이를 다음과 같이 개선할 수 있습니다.

```java
product.decreaseStock(quantity);
```

객체에게 데이터를 물어보고 외부에서 결정하는 대신 객체에게 행동을 요청합니다.

이 방식은 객체의 내부 상태와 변경 규칙을 함께 보호하는 데 도움이 됩니다.

#### 3. 객체 간 협력을 중심으로 생각한다

객체지향 프로그래밍에서 객체는 혼자 모든 작업을 수행하지 않습니다.

여러 객체가 자신의 책임을 수행하면서 협력합니다.

예를 들어 다음과 같습니다.

```text
ReservationService
    |
    v
Reservations
    |
    v
Reservation
```

Service는 예약 처리를 요청합니다.

`Reservations`는 예약 집합의 규칙을 검증합니다.

`Reservation`은 개별 예약 상태를 표현합니다.

각 객체가 자신의 역할을 수행합니다.

#### 4. 코드 길이보다 책임의 위치가 중요하다

다음 두 코드를 비교해 보겠습니다.

**방법 A**

```java
if (reservations.hasReserved()) {
    return Reservation.waiting(slotId, memberId);
}

return Reservation.reserved(slotId, memberId);
```

**방법 B**

```java
return reservations.reserve(slotId, memberId);
```

방법 B가 더 짧습니다.

하지만 단순히 코드가 짧아졌다는 사실이 중요한 것은 아닙니다.

예약 여부를 판단하는 책임이 `ReservationService`에서 `Reservations`로 이동했다는 점이 중요합니다.

---

### 예제 1 - 방탈출 예약 대기 시스템

이제 방탈출 예약 기능을 단계적으로 리팩터링해 보겠습니다.

#### 요구사항

방탈출 예약 시스템에는 다음 개념이 존재합니다.

**Slot**

예약 가능한 날짜, 시간, 테마의 조합입니다.

예를 들어 다음과 같습니다.

```text
날짜: 2026-12-20

시간: 15:00

테마: 미스터리 하우스
```

이 하나의 예약 단위를 Slot이라고 하겠습니다.

예약과 관련된 비즈니스 규칙은 다음과 같습니다.

| 규칙 | 설명 |
|---|---|
| 중복 예약 금지 | 같은 사용자가 동일 슬롯에 다시 신청할 수 없음 |
| 예약 확정 | 예약 확정자가 없다면 예약 가능 |
| 예약 대기 | 다른 사용자가 이미 예약했다면 대기 등록 |
| 슬롯 구분 | 서로 다른 슬롯의 예약은 독립적으로 관리 |

이 예제에서는 이해를 돕기 위해 **하나의 슬롯에 확정 예약자는 한 명만 존재하며, 대기 예약은 별도 상태로 저장한다**고 가정하겠습니다.

---

### 첫 번째 단계 - Service에 모든 로직을 작성

가장 먼저 생각할 수 있는 구조입니다.

```java
@Service
@RequiredArgsConstructor
public class ReservationService {

    private final SlotRepository slotRepository;
    private final ReservationRepository reservationRepository;

    @Transactional
    public Reservation reserve(
            Long slotId,
            Long memberId
    ) {

        Slot slot = slotRepository.findById(slotId)
                .orElseThrow();

        boolean alreadyRequested =
                reservationRepository
                        .existsBySlotIdAndMemberId(slotId, memberId);

        if (alreadyRequested) {
            throw new IllegalStateException(
                    "이미 해당 슬롯에 신청했습니다."
            );
        }

        boolean hasReserved =
                reservationRepository
                        .existsBySlotIdAndStatus(
                                slotId,
                                ReservationStatus.RESERVED
                        );

        if (hasReserved) {

            return reservationRepository.save(
                    Reservation.waiting(slot.id(), memberId)
            );
        }

        return reservationRepository.save(
                Reservation.reserved(slot.id(), memberId)
        );
    }
}
```

코드의 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["예약 요청"]

    B["Slot 조회"]

    C["중복 신청 여부 확인"]

    D{"이미 신청했는가?"}

    E["예외 발생"]

    F["기존 확정 예약 여부 확인"]

    G{"확정 예약이 있는가?"}

    H["대기 예약 생성"]

    I["확정 예약 생성"]

    J["Repository 저장"]

    A --> B
    B --> C
    C --> D

    D -->|"YES"| E
    D -->|"NO"| F

    F --> G

    G -->|"YES"| H
    G -->|"NO"| I

    H --> J
    I --> J
```

이 구조에서 문제점을 살펴보겠습니다.

#### 문제 1. Service가 비즈니스 규칙을 직접 판단한다

중복 신청 여부와 예약 상태 결정이 모두 Service에 존재합니다.

```java
if (alreadyRequested) {
    throw new IllegalStateException();
}
```

```java
if (hasReserved) {
    return Reservation.waiting(slotId, memberId);
}
```

이 규칙은 Service의 고유한 기술적 책임이라기보다 예약 도메인과 관련된 비즈니스 규칙입니다.

#### 문제 2. 비즈니스 규칙이 Repository 조회에 의존한다

현재 Service는 다음 두 메서드를 사용합니다.

```java
existsBySlotIdAndMemberId()
```

```java
existsBySlotIdAndStatus()
```

각 메서드는 데이터베이스에 필요한 정보를 확인합니다.

그런데 이 구조에서는 비즈니스 규칙의 판단과 데이터 접근이 Service 내부에서 결합되어 있습니다.

#### 문제 3. 도메인 객체의 역할이 단순하다

`Reservation`은 다음과 같은 역할만 수행합니다.

```java
Reservation.waiting(...)
```

```java
Reservation.reserved(...)
```

개별 예약을 생성할 수 있지만 예약 집합에 관한 규칙은 알지 못합니다.

그 결과 Service가 복잡한 비즈니스 판단을 모두 수행합니다.

이를 개선해 보겠습니다.

---

### 두 번째 단계 - 예약 목록을 한 번에 조회하기

첫 번째 개선 방법은 예약 목록을 한 번에 조회하는 것입니다.

기존에는 중복 신청 확인과 확정 예약 확인을 위해 각각 Repository를 호출했습니다.

이제 특정 슬롯의 예약 목록을 조회합니다.

```java
List<Reservation> reservations =
        reservationRepository.findAllBySlotId(slotId);
```

그리고 Java 컬렉션을 이용해 비즈니스 규칙을 검증합니다.

```java
@Service
@RequiredArgsConstructor
public class ReservationService {

    private final SlotRepository slotRepository;
    private final ReservationRepository reservationRepository;

    @Transactional
    public Reservation reserve(
            Long slotId,
            Long memberId
    ) {

        Slot slot = slotRepository.findById(slotId)
                .orElseThrow();

        List<Reservation> reservations =
                reservationRepository.findAllBySlotId(slot.id());

        boolean alreadyRequested =
                reservations.stream()
                        .anyMatch(reservation ->
                                reservation.memberId().equals(memberId)
                        );

        if (alreadyRequested) {
            throw new IllegalStateException(
                    "이미 해당 슬롯에 신청했습니다."
            );
        }

        boolean hasReserved =
                reservations.stream()
                        .anyMatch(reservation ->
                                reservation.status()
                                        == ReservationStatus.RESERVED
                        );

        if (hasReserved) {
            return reservationRepository.save(
                    Reservation.waiting(slot.id(), memberId)
            );
        }

        return reservationRepository.save(
                Reservation.reserved(slot.id(), memberId)
        );
    }
}
```

이제 다음 두 가지 검증이 같은 컬렉션을 사용합니다.

```java
reservations.stream()
```

중복 신청 여부도 확인할 수 있습니다.

```java
boolean alreadyRequested =
        reservations.stream()
                .anyMatch(reservation ->
                        reservation.memberId().equals(memberId)
                );
```

기존 확정 예약 여부도 확인할 수 있습니다.

```java
boolean hasReserved =
        reservations.stream()
                .anyMatch(reservation ->
                        reservation.status()
                                == ReservationStatus.RESERVED
                );
```

여기서 중요한 변화는 무엇일까요?

단순히 Repository 호출 횟수가 감소한 것이 아닙니다.

**비즈니스 규칙을 판단하는 데 필요한 정보가 Repository 조회 메서드에서 예약 객체들의 집합으로 이동했습니다.**

이전에는 다음과 같은 구조였습니다.

```text
Service
    |
    v
Repository
    |
    v
비즈니스 조건 판단
```

이제 다음과 같은 구조로 변경되었습니다.

```text
Service
    |
    v
예약 목록
    |
    v
비즈니스 조건 판단
```

비즈니스 규칙이 특정 Repository 메서드에 직접 의존하지 않게 된 것입니다.

다만 여기서 주의해야 할 점이 있습니다.

**데이터베이스 조회 횟수가 줄었다고 해서 반드시 성능이 개선되는 것은 아닙니다.**

기존 `EXISTS` 쿼리는 인덱스를 이용해 필요한 행의 존재 여부만 확인할 수 있습니다.

반면 `findAllBySlotId()`는 해당 슬롯의 모든 예약을 메모리로 가져올 수 있습니다.

예약 대기자가 매우 많다면 네트워크 전송량과 메모리 사용량이 증가할 수 있습니다.

따라서 이 단계의 핵심 가치는 성능 최적화 자체보다 **비즈니스 규칙을 도메인 객체로 이동할 수 있는 구조적 기반을 마련했다는 점**입니다.

---

### 세 번째 단계 - 일급 컬렉션(First-Class Collection) 도입

현재 코드를 다시 살펴보겠습니다.

```java
List<Reservation> reservations =
        reservationRepository.findAllBySlotId(slotId);
```

그리고 다음 두 가지 작업을 수행합니다.

```java
reservations.stream()
        .anyMatch(...);
```

```java
reservations.stream()
        .anyMatch(...);
```

이 코드에는 공통점이 있습니다.

모두 예약 목록을 기반으로 판단합니다.

그렇다면 이러한 판단을 예약 목록 자체의 책임으로 만들 수는 없을까요?

이를 위해 사용할 수 있는 방법이 일급 컬렉션입니다.

#### 일급 컬렉션이란?

일급 컬렉션은 컬렉션을 하나의 객체로 감싸고, 해당 컬렉션과 관련된 행동을 함께 제공하는 설계 방식입니다.

예를 들어 다음과 같습니다.

```java
public final class Reservations {

    private final List<Reservation> values;

    public Reservations(List<Reservation> values) {
        this.values = List.copyOf(values);
    }
}
```

`Reservations`는 `Reservation` 객체들의 집합을 표현합니다.

단순히 `List`를 감쌌다는 사실만으로 충분한 것은 아닙니다.

이 객체가 예약 집합에 관련된 의미 있는 행동을 제공해야 합니다.

예를 들어 다음과 같은 책임을 가질 수 있습니다.

```text
Reservations
    |
    |-- 중복 신청 여부 판단
    |
    |-- 확정 예약 존재 여부 판단
    |
    └-- 예약 또는 대기 상태 결정
```

이러한 행동을 하나씩 추가해 보겠습니다.

---

### Reservations - 중복 신청 검증

먼저 중복 신청 검증 로직을 옮기겠습니다.

```java
public final class Reservations {

    private final List<Reservation> values;

    public Reservations(List<Reservation> values) {
        this.values = List.copyOf(values);
    }

    public void validateNotAlreadyRequested(Long memberId) {

        boolean alreadyRequested =
                values.stream()
                        .anyMatch(reservation ->
                                reservation.memberId().equals(memberId)
                        );

        if (alreadyRequested) {
            throw new IllegalStateException(
                    "이미 해당 슬롯에 신청했습니다."
            );
        }
    }
}
```

이제 Service에서 다음과 같이 호출할 수 있습니다.

```java
Reservations reservations =
        new Reservations(
                reservationRepository.findAllBySlotId(slotId)
        );

reservations.validateNotAlreadyRequested(memberId);
```

중요한 변화가 있습니다.

Service는 더 이상 예약 목록을 직접 순회하면서 중복 여부를 판단하지 않습니다.

중복 신청을 검증하는 책임이 `Reservations`로 이동했습니다.

이제 `Reservations`는 자신의 데이터를 이용해 비즈니스 규칙을 판단합니다.

---

### Reservations - 확정 예약 여부 판단

다음으로 확정 예약이 존재하는지 확인하는 로직을 추가하겠습니다.

```java
public boolean hasReserved() {

    return values.stream()
            .anyMatch(reservation ->
                    reservation.status()
                            == ReservationStatus.RESERVED
            );
}
```

이제 Service는 다음과 같이 작성할 수 있습니다.

```java
if (reservations.hasReserved()) {

    return reservationRepository.save(
            Reservation.waiting(slotId, memberId)
    );
}

return reservationRepository.save(
        Reservation.reserved(slotId, memberId)
);
```

기존보다 Service의 역할이 줄어들었습니다.

Service는 더 이상 컬렉션을 순회하지 않습니다.

`Reservations`가 제공하는 메서드를 통해 필요한 정보를 확인합니다.

하지만 아직 한 가지 문제가 남아 있습니다.

---

### 네 번째 단계 - 판단까지 도메인에 위임하기

다음 코드를 다시 살펴보겠습니다.

```java
if (reservations.hasReserved()) {

    return reservationRepository.save(
            Reservation.waiting(slotId, memberId)
    );
}

return reservationRepository.save(
        Reservation.reserved(slotId, memberId)
);
```

이 코드의 비즈니스 규칙은 무엇일까요?

다음과 같습니다.

```text
기존 확정 예약이 존재한다.

→ 대기 예약을 생성한다.
```

```text
기존 확정 예약이 존재하지 않는다.

→ 확정 예약을 생성한다.
```

이 판단 역시 `Reservations`가 가지고 있는 정보를 기반으로 합니다.

그렇다면 Service가 굳이 다음과 같이 물어볼 필요가 있을까요?

```java
reservations.hasReserved()
```

이 질문에 대한 답을 받아 Service가 다시 판단하는 것보다 다음처럼 행동을 요청할 수 있습니다.

```java
reservations.reserve(slotId, memberId);
```

이렇게 하면 `Reservations`가 스스로 검증하고 적절한 예약 객체를 생성할 수 있습니다.

---

### 최종 Reservations 구현

다음은 예약 집합의 비즈니스 규칙을 하나로 묶은 구현입니다.

```java
import java.util.List;
import java.util.Objects;

public final class Reservations {

    private final List<Reservation> values;

    public Reservations(List<Reservation> values) {

        this.values = List.copyOf(
                Objects.requireNonNull(values)
        );
    }

    public Reservation reserve(
            Long slotId,
            Long memberId
    ) {

        validateNotAlreadyRequested(memberId);

        if (hasReserved()) {
            return Reservation.waiting(slotId, memberId);
        }

        return Reservation.reserved(slotId, memberId);
    }

    private void validateNotAlreadyRequested(Long memberId) {

        boolean alreadyRequested =
                values.stream()
                        .anyMatch(reservation ->
                                reservation.memberId().equals(memberId)
                        );

        if (alreadyRequested) {
            throw new IllegalStateException(
                    "이미 해당 슬롯에 신청했습니다."
            );
        }
    }

    private boolean hasReserved() {

        return values.stream()
                .anyMatch(reservation ->
                        reservation.status()
                                == ReservationStatus.RESERVED
                );
    }
}
```

이 객체는 다음 비즈니스 규칙을 책임집니다.

- 동일한 사용자의 중복 신청 검증
- 기존 확정 예약 존재 여부 판단
- 확정 예약 또는 대기 예약 생성

중요한 것은 `Reservations`가 Repository를 사용하지 않는다는 점입니다.

```text
Reservations

Spring 의존성 없음

Repository 의존성 없음

Database 의존성 없음
```

단순한 Java 객체로 비즈니스 규칙을 표현할 수 있습니다.

---

### 최종 ReservationService 구현

이제 Service는 다음과 같이 단순화할 수 있습니다.

```java
@Service
@RequiredArgsConstructor
public class ReservationService {

    private final SlotRepository slotRepository;
    private final ReservationRepository reservationRepository;

    @Transactional
    public Reservation reserve(
            Long slotId,
            Long memberId
    ) {

        Slot slot = slotRepository.findById(slotId)
                .orElseThrow();

        Reservations reservations =
                new Reservations(
                        reservationRepository.findAllBySlotId(slot.id())
                );

        Reservation reservation =
                reservations.reserve(slot.id(), memberId);

        return reservationRepository.save(reservation);
    }
}
```

이제 Service가 수행하는 핵심 작업은 다음과 같습니다.

```text
1. 슬롯 조회

2. 예약 목록 조회

3. 예약 도메인에 생성 요청

4. 결과 저장
```

Service는 전체적인 흐름을 조율합니다.

비즈니스 규칙은 `Reservations`에서 처리합니다.

변경 전후를 비교해 보겠습니다.

| 구분 | 변경 전 | 변경 후 |
|---|---|---|
| 중복 신청 검증 | Service | Reservations |
| 기존 예약 여부 판단 | Service | Reservations |
| 예약 상태 결정 | Service | Reservations |
| 예약 객체 생성 결정 | Service | Reservations |
| 데이터 조회 | Service | Service |
| 데이터 저장 | Service | Service |
| 트랜잭션 관리 | Service | Service |

여기서 중요한 것은 Service의 코드가 짧아졌다는 사실이 아닙니다.

**비즈니스 규칙의 소유자가 명확해졌다는 점**입니다.

---

### 도메인 로직을 독립적으로 테스트하기

이제 리팩터링된 코드가 제공하는 중요한 장점을 살펴보겠습니다.

바로 도메인 단위 테스트입니다.

기존에는 예약 규칙을 검증하기 위해 `ReservationService`를 테스트해야 했습니다.

Repository를 Mocking하고 Service를 실행해야 했습니다.

하지만 이제는 `Reservations` 객체만 테스트할 수 있습니다.

#### 중복 신청 테스트

```java
@Test
void 이미_신청한_사용자는_중복_신청할_수_없다() {

    // given
    Long slotId = 1L;
    Long memberId = 100L;

    Reservation existing =
            Reservation.reserved(slotId, memberId);

    Reservations reservations =
            new Reservations(List.of(existing));

    // when & then
    assertThrows(
            IllegalStateException.class,
            () -> reservations.reserve(slotId, memberId)
    );
}
```

이 테스트에는 Spring Context가 필요하지 않습니다.

데이터베이스도 필요하지 않습니다.

Repository Mocking도 필요하지 않습니다.

단순히 예약 집합을 생성하고 도메인 메서드를 호출하면 됩니다.

#### 예약 대기 테스트

```java
@Test
void 다른_사용자의_확정_예약이_있으면_대기_상태로_신청한다() {

    // given
    Long slotId = 1L;

    Reservation existing =
            Reservation.reserved(slotId, 100L);

    Reservations reservations =
            new Reservations(List.of(existing));

    // when
    Reservation result =
            reservations.reserve(slotId, 200L);

    // then
    assertEquals(
            ReservationStatus.WAITING,
            result.status()
    );
}
```

#### 예약 확정 테스트

```java
@Test
void 확정_예약이_없으면_예약을_확정한다() {

    // given
    Long slotId = 1L;

    Reservations reservations =
            new Reservations(List.of());

    // when
    Reservation result =
            reservations.reserve(slotId, 100L);

    // then
    assertEquals(
            ReservationStatus.RESERVED,
            result.status()
    );
}
```

세 테스트는 서로 다른 비즈니스 규칙을 검증합니다.

| 테스트 | 검증 내용 |
|---|---|
| 중복 신청 테스트 | 같은 사용자가 다시 신청할 수 없음 |
| 예약 대기 테스트 | 기존 확정 예약이 있다면 대기로 등록 |
| 예약 확정 테스트 | 확정 예약이 없다면 예약 가능 |

이제 Service 테스트에서는 Repository와의 협력, 트랜잭션, 저장 결과 등을 중심으로 검증할 수 있습니다.

반면 도메인 테스트에서는 실제 비즈니스 규칙을 집중적으로 검증할 수 있습니다.

이러한 테스트의 분리는 유지보수에 도움이 됩니다.

---

### 예제 2 - 블로그 게시글 발행 시스템

두 번째 예제는 블로그 게시글 발행 기능입니다.

첫 번째 예제에서는 일급 컬렉션을 이용해 비즈니스 규칙의 책임을 이동했습니다.

하지만 모든 문제를 일급 컬렉션으로 해결할 수는 없습니다.

이번에는 **기능을 바라보는 관점 자체를 변경하여 책임의 주체를 찾는 방법**을 살펴보겠습니다.

#### 요구사항

블로그 서비스에는 다음과 같은 개념이 있다고 가정하겠습니다.

```text
User

Blog

BlogMember

Post
```

각 객체의 역할은 다음과 같습니다.

| 객체 | 의미 |
|---|---|
| User | 서비스 사용자 |
| Blog | 게시글이 발행되는 공간 |
| BlogMember | 사용자와 블로그의 소속 관계 |
| Post | 발행된 게시글 |

블로그는 두 종류로 구분됩니다.

**개인 블로그**

개인 사용자가 소유한 블로그입니다.

**팀 블로그**

여러 사용자가 참여하여 함께 글을 작성하는 블로그입니다.

예를 들어 다음과 같은 관계가 있습니다.

```text
User A
    |
    |-- 개인 블로그 A
    |
    └-- 팀 블로그 X 참여
```

```text
User B
    |
    |-- 개인 블로그 B
    |
    └-- 팀 블로그 X 참여
```

이 구조에서 사용자는 자신이 소속된 블로그에 게시글을 발행할 수 있다고 가정하겠습니다.

실제 운영 환경에서는 소속 여부 외에도 역할과 권한을 추가로 검증할 수 있습니다.

---

### 첫 번째 단계 - Blog를 중심으로 게시글 발행 구현

게시글 발행 기능을 구현한다고 생각해 보겠습니다.

가장 먼저 떠오르는 접근은 다음과 같습니다.

> 특정 블로그에 게시글을 발행한다.

게시글은 블로그에 속해 있습니다.

따라서 게시글을 발행하려면 블로그부터 조회하는 것이 자연스럽습니다.

```java
@Service
@RequiredArgsConstructor
public class PostService {

    private final BlogRepository blogRepository;
    private final BlogMemberRepository blogMemberRepository;
    private final PostRepository postRepository;

    @Transactional
    public Post publish(
            Long userId,
            Long blogId,
            String content
    ) {

        Blog blog = blogRepository.findById(blogId)
                .orElseThrow();

        if (blog.isPersonal()) {

            if (!blog.isOwner(userId)) {
                throw new IllegalStateException(
                        "개인 블로그 소유자가 아닙니다."
                );
            }

        } else if (blog.isTeam()) {

            boolean isMember =
                    blogMemberRepository
                            .existsByBlogIdAndUserId(
                                    blogId,
                                    userId
                            );

            if (!isMember) {
                throw new IllegalStateException(
                        "팀 블로그 구성원이 아닙니다."
                );
            }

        } else {

            throw new IllegalStateException(
                    "지원하지 않는 블로그 유형입니다."
            );
        }

        Post post = Post.publish(blogId, userId, content);

        return postRepository.save(post);
    }
}
```

코드의 흐름은 다음과 같습니다.

```text
블로그 조회
    |
    v
블로그 유형 확인
    |
    +-- 개인 블로그
    |       |
    |       v
    |    소유자 확인
    |
    +-- 팀 블로그
            |
            v
         구성원 확인
    |
    v
게시글 생성
    |
    v
게시글 저장
```

이 구조의 문제점은 무엇일까요?

가장 눈에 띄는 것은 조건문입니다.

```java
if (blog.isPersonal()) {
    ...
} else if (blog.isTeam()) {
    ...
}
```

블로그의 유형에 따라 서로 다른 검증 로직을 수행합니다.

그런데 여기서 중요한 질문이 있습니다.

**게시글을 발행하기 위해 정말 블로그 유형을 알아야 할까요?**

---

### 두 번째 단계 - 비즈니스 요구사항을 다시 정의하기

처음에는 다음과 같이 생각했습니다.

> 사용자가 특정 블로그에 게시글을 발행한다.

이 문장에서는 블로그가 중요한 대상처럼 보입니다.

하지만 게시글 발행의 핵심 규칙을 다시 살펴보겠습니다.

**사용자는 자신이 글을 작성할 수 있는 블로그에만 게시글을 발행할 수 있습니다.**

여기서 중요한 것은 블로그의 유형 자체가 아닙니다.

사용자가 해당 블로그에 글을 작성할 자격을 가지고 있는지입니다.

이를 다음과 같이 표현할 수 있습니다.

```text
사용자 A가 블로그 X에 소속되어 있는가?
```

즉, 핵심적인 비즈니스 개념은 **소속 관계(Membership)**입니다.

그렇다면 이 소속 관계를 표현하는 객체는 무엇일까요?

```text
User

Blog

BlogMember
```

바로 `BlogMember`입니다.

`BlogMember`는 사용자와 블로그 사이의 관계를 표현합니다.

이 객체가 존재하고 유효하다면 해당 사용자가 블로그에 소속되어 있다는 사실을 나타낼 수 있습니다.

따라서 게시글 발행 기능의 진입점을 블로그 유형이 아니라 소속 관계로 변경할 수 있습니다.

---

### 행위의 주체를 변경하기

기존 접근을 다시 살펴보겠습니다.

**기존 접근**

> 게시글을 블로그에 발행한다.

이 문장에서는 게시글이 저장되는 공간에 초점을 맞추고 있습니다.

반면 다음과 같이 바꿔 생각할 수 있습니다.

**변경된 접근**

> 블로그 구성원이 게시글을 발행한다.

이제 게시글을 발행하는 행위의 주체가 명확해졌습니다.

바로 `BlogMember`입니다.

이러한 관점 변경은 객체지향 설계에서 중요합니다.

객체를 단순히 데이터베이스 테이블과 일대일로 대응시키는 것에서 벗어나 비즈니스 행위를 수행하는 주체로 바라볼 수 있기 때문입니다.

```mermaid
flowchart TD
    A["게시글 발행 요청"]

    B["BlogMember 조회"]

    C["소속 관계 검증"]

    D["BlogMember.publish()"]

    E["Post 생성"]

    F["PostRepository 저장"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
```

이제 `BlogMember`가 게시글 발행의 책임을 가지도록 설계해 보겠습니다.

---

### BlogMember가 게시글을 발행하도록 설계하기

먼저 블로그 구성원을 표현하는 객체를 작성합니다.

```java
public record BlogMember(
        Long blogId,
        Long userId
) {

    public Post publish(String content) {

        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException(
                    "게시글 내용은 비어 있을 수 없습니다."
            );
        }

        return Post.publish(
                blogId,
                userId,
                content
        );
    }
}
```

이 객체는 다음 정보를 가지고 있습니다.

```text
BlogMember

blogId

userId
```

그리고 다음 행동을 제공합니다.

```java
public Post publish(String content)
```

이제 `BlogMember`는 자신의 소속 정보를 이용해 게시글을 생성할 수 있습니다.

게시글을 생성할 때 필요한 블로그 ID와 작성자 ID를 이미 알고 있기 때문입니다.

```java
return Post.publish(
        blogId,
        userId,
        content
);
```

여기서 중요한 점은 `BlogMember`가 Repository를 직접 사용하지 않는다는 것입니다.

```java
postRepository.save(post);
```

이러한 데이터 저장 코드는 Application Service에 남겨둡니다.

도메인 객체는 게시글을 생성하는 비즈니스 행동을 수행합니다.

---

### 최종 PostService 구현

이제 Service를 다음과 같이 개선할 수 있습니다.

```java
@Service
@RequiredArgsConstructor
public class PostService {

    private final BlogMemberRepository blogMemberRepository;
    private final PostRepository postRepository;

    @Transactional
    public Post publish(
            Long userId,
            Long blogId,
            String content
    ) {

        BlogMember blogMember =
                blogMemberRepository
                        .findByUserIdAndBlogId(userId, blogId)
                        .orElseThrow(() ->
                                new IllegalStateException(
                                        "블로그에 소속되어 있지 않습니다."
                                )
                        );

        Post post = blogMember.publish(content);

        return postRepository.save(post);
    }
}
```

기존의 조건문이 사라졌습니다.

더 이상 다음 조건을 직접 확인하지 않습니다.

```java
blog.isPersonal()
```

```java
blog.isTeam()
```

또한 개인 블로그와 팀 블로그의 검증 로직을 별도로 작성하지 않습니다.

대신 다음 조건을 사용합니다.

```java
blogMemberRepository.findByUserIdAndBlogId(userId, blogId)
```

즉, **게시글을 작성할 수 있는 유효한 소속 관계가 존재하는지 확인합니다.**

그다음 다음 행동을 요청합니다.

```java
blogMember.publish(content);
```

이것이 중요한 변화입니다.

기존에는 Service가 Blog의 종류를 확인하고 글을 작성할 수 있는지 직접 판단했습니다.

변경 이후에는 `BlogMember`를 게시글 발행의 주체로 사용합니다.

다만 이 설계가 성립하려면 중요한 전제조건이 있습니다.

**개인 블로그와 팀 블로그 모두 글을 작성할 수 있는 사용자의 소속 관계가 일관되게 관리되어야 합니다.**

예를 들어 개인 블로그의 소유자도 `BlogMember`로 등록되어 있어야 합니다.

또한 팀 블로그에서 일부 구성원만 게시글을 작성할 수 있다면 단순한 소속 여부만으로는 충분하지 않습니다.

이러한 경우 `BlogMember`가 역할과 권한을 함께 관리해야 합니다.

---

### BlogMember에 역할과 권한을 추가한다면?

실제 블로그 서비스에서는 모든 구성원이 동일한 권한을 가지지 않을 수 있습니다.

예를 들어 다음과 같이 구분할 수 있습니다.

```text
OWNER

WRITER

READER
```

각 역할은 서로 다른 권한을 가집니다.

| 역할 | 게시글 발행 |
|---|---|
| OWNER | 가능 |
| WRITER | 가능 |
| READER | 불가능 |

이러한 규칙은 `BlogMember`의 책임으로 표현할 수 있습니다.

```java
public enum BlogRole {

    OWNER,
    WRITER,
    READER
}
```

이제 `BlogMember`를 확장하겠습니다.

```java
public record BlogMember(
        Long blogId,
        Long userId,
        BlogRole role,
        boolean active
) {

    public Post publish(String content) {

        validatePublishPermission();

        validateContent(content);

        return Post.publish(
                blogId,
                userId,
                content
        );
    }

    private void validatePublishPermission() {

        if (!active) {
            throw new IllegalStateException(
                    "비활성화된 구성원입니다."
            );
        }

        if (role == BlogRole.READER) {
            throw new IllegalStateException(
                    "게시글 작성 권한이 없습니다."
            );
        }
    }

    private void validateContent(String content) {

        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException(
                    "게시글 내용은 비어 있을 수 없습니다."
            );
        }
    }
}
```

이제 게시글 발행 규칙은 다음과 같이 확장되었습니다.

```text
BlogMember
    |
    |-- 활성 구성원인가?
    |
    |-- 게시글 작성 권한이 있는가?
    |
    |-- 게시글 내용이 유효한가?
    |
    └-- 게시글 생성
```

중요한 점은 게시글 작성 권한 검증이 Service로 다시 이동하지 않았다는 것입니다.

Service는 여전히 다음과 같이 작성할 수 있습니다.

```java
Post post = blogMember.publish(content);
```

권한 규칙이 변경되더라도 Service를 수정할 필요가 줄어듭니다.

이것이 도메인 객체에 책임을 부여하는 설계의 장점입니다.

---

### 객체지향 책임 분배의 핵심 - Information Expert

여기서 한 단계 더 깊이 생각해 볼 필요가 있습니다.

어떤 객체에 책임을 부여해야 할까요?

이를 판단할 때 참고할 수 있는 원칙이 **Information Expert**입니다.

Information Expert는 GRASP의 객체지향 설계 원칙 중 하나입니다.

간단히 설명하면 다음과 같습니다.

> 어떤 책임을 수행하는 데 필요한 정보를 가장 잘 알고 있는 객체에 해당 책임을 부여한다.

예를 들어 앞선 두 사례를 다시 살펴보겠습니다.

#### 예약 시스템

중복 예약 여부를 확인하려면 무엇이 필요할까요?

예약 목록이 필요합니다.

기존 확정 예약이 존재하는지 확인하려면 무엇이 필요할까요?

역시 예약 목록이 필요합니다.

따라서 해당 규칙은 `Reservations`가 수행할 수 있습니다.

```text
필요한 정보

Reservation 목록
```

```text
적절한 책임 후보

Reservations
```

#### 게시글 발행 시스템

사용자가 특정 블로그에 소속되어 있는지 확인하려면 무엇이 필요할까요?

사용자와 블로그의 소속 관계가 필요합니다.

게시글을 작성할 수 있는 역할인지 판단하려면 무엇이 필요할까요?

소속 관계와 역할 정보가 필요합니다.

따라서 해당 책임은 `BlogMember`가 수행할 수 있습니다.

```text
필요한 정보

사용자와 블로그의 소속 관계

역할 및 활성 상태
```

```text
적절한 책임 후보

BlogMember
```

이 원칙은 객체의 책임을 찾는 데 도움이 됩니다.

다만 필요한 정보를 알고 있다는 이유만으로 반드시 해당 객체가 모든 행동을 수행해야 하는 것은 아닙니다.

예를 들어 여러 Aggregate에 걸친 규칙이나 외부 시스템이 필요한 작업이라면 별도의 Domain Service가 더 적절할 수 있습니다.

따라서 Information Expert는 절대적인 규칙이 아니라 책임 분배를 위한 판단 기준입니다.

---

### Tell, Don't Ask와 코드 성숙도

객체지향 설계에서 자주 사용하는 또 다른 원칙은 **Tell, Don't Ask**입니다.

이 원칙은 객체의 내부 상태를 조회한 뒤 외부에서 판단하기보다 객체에 행동을 요청하는 방식을 강조합니다.

앞서 작성한 코드를 다시 살펴보겠습니다.

#### Ask 중심 코드

```java
if (reservations.hasReserved()) {
    return Reservation.waiting(slotId, memberId);
}

return Reservation.reserved(slotId, memberId);
```

외부 객체가 예약 집합에 질문합니다.

> 확정된 예약이 존재하나요?

그 결과를 바탕으로 외부에서 다음 행동을 결정합니다.

반면 다음 코드는 어떨까요?

#### Tell 중심 코드

```java
Reservation reservation =
        reservations.reserve(slotId, memberId);
```

이제 외부 객체는 다음과 같이 요청합니다.

> 이 사용자의 예약을 처리해 주세요.

`Reservations`가 자신의 상태를 바탕으로 필요한 판단을 수행합니다.

이러한 방식은 객체의 내부 구현을 외부에 노출할 필요를 줄입니다.

예를 들어 예약 정책이 변경되었다고 가정하겠습니다.

기존에는 확정 예약자가 한 명이라면 무조건 대기로 등록했습니다.

그런데 새로운 요구사항이 생겼습니다.

> 특정 테마는 동시에 두 명까지 확정 예약할 수 있습니다.

Ask 중심 코드에서는 Service가 새로운 정책을 알아야 합니다.

반면 Tell 중심 코드에서는 `Reservations.reserve()` 내부의 정책을 변경하는 방식으로 대응할 수 있습니다.

물론 정책 변경이 다른 도메인 객체의 정보까지 필요로 한다면 객체 간 협력이나 정책 객체의 도입을 고려해야 합니다.

---

### 일급 컬렉션과 도메인 엔티티의 차이

여기서 중요한 개념을 구분하겠습니다.

앞선 예제에서는 `Reservations`라는 일급 컬렉션을 만들었습니다.

그렇다면 일급 컬렉션은 반드시 JPA Entity여야 할까요?

그렇지 않습니다.

일급 컬렉션은 컬렉션 관련 행동을 캡슐화하는 설계 방식입니다.

반면 JPA Entity는 영속성 컨텍스트에서 식별성과 생명주기를 관리하는 객체입니다.

두 개념은 서로 다른 관심사를 가지고 있습니다.

| 구분 | 일급 컬렉션 | JPA Entity |
|---|---|---|
| 주요 목적 | 컬렉션 관련 규칙 캡슐화 | 영속성 객체 관리 |
| 식별자 | 필수 아님 | 일반적으로 필요 |
| Spring 의존성 | 필요 없음 | JPA 애노테이션 사용 가능 |
| 비즈니스 행동 | 포함 가능 | 포함 가능 |
| 데이터베이스 매핑 | 필수 아님 | 주요 목적 중 하나 |

예를 들어 `Reservations`는 다음과 같이 순수 Java 객체로 구현할 수 있습니다.

```java
public final class Reservations {

    private final List<Reservation> values;

    public Reservations(List<Reservation> values) {
        this.values = List.copyOf(values);
    }
}
```

이 객체는 DB 테이블과 일대일로 대응하지 않아도 됩니다.

여러 `Reservation` 객체를 묶어 도메인 규칙을 수행하기 위해 존재할 수 있습니다.

여기서 중요한 것은 다음과 같습니다.

**모든 도메인 객체가 데이터베이스 테이블과 일대일로 대응해야 하는 것은 아닙니다.**

도메인 모델은 비즈니스 개념을 표현하는 것이고, 데이터베이스 모델은 데이터를 저장하는 구조를 표현합니다.

두 모델이 항상 동일할 필요는 없습니다.

---

### 구조

지금까지 살펴본 두 가지 리팩터링을 하나의 구조로 정리해 보겠습니다.

#### 변경 전 구조

```mermaid
flowchart TD
    A["Controller"]

    B["Service"]

    C["비즈니스 검증"]
    D["비즈니스 판단"]
    E["객체 생성"]

    F["Repository"]

    G["Domain"]

    A --> B

    B --> C
    B --> D
    B --> E
    B --> F

    C --> G
    D --> G
    E --> G
```

Service가 대부분의 비즈니스 규칙을 수행합니다.

Domain은 데이터와 간단한 상태를 표현하는 데 집중되어 있습니다.

#### 변경 후 구조

```mermaid
flowchart TD
    A["Controller"]

    B["Application Service"]

    C["Domain"]

    D["비즈니스 검증"]
    E["비즈니스 판단"]
    F["도메인 행동"]

    G["Repository"]

    A --> B

    B --> C
    B --> G

    C --> D
    C --> E
    C --> F
```

Service는 데이터 조회와 저장, 도메인 객체의 협력을 조율합니다.

비즈니스 규칙은 관련 도메인 객체에 위치합니다.

이러한 구조에서는 도메인 객체의 책임을 독립적으로 테스트할 수 있습니다.

---

### 실무에서의 활용

지금까지 살펴본 설계를 실제 Spring Boot 프로젝트에 적용할 때 고려할 수 있는 방법을 정리해 보겠습니다.

#### 1. Service의 조건문을 먼저 분석하기

Service에 많은 조건문이 존재한다고 해서 무조건 문제가 있는 것은 아닙니다.

하지만 조건문이 어떤 책임을 수행하는지 확인할 필요가 있습니다.

예를 들어 다음과 같은 코드를 발견했다고 가정하겠습니다.

```java
if (coupon.getExpiredAt().isBefore(now)) {
    throw new CouponExpiredException();
}
```

이 코드는 쿠폰의 만료 여부를 판단합니다.

쿠폰 만료 규칙은 `Coupon`의 비즈니스 규칙일 가능성이 높습니다.

따라서 다음과 같이 변경할 수 있습니다.

```java
coupon.validateUsableAt(now);
```

이렇게 하면 쿠폰 객체가 자신의 유효성을 검증합니다.

반면 Controller에서 전달한 요청의 형식을 검증하거나 외부 API의 응답 상태에 따라 재시도하는 조건문은 Application Service나 인프라 계층에 남겨두는 것이 적절할 수 있습니다.

따라서 모든 조건문을 Domain으로 옮기는 것이 아니라 **조건문이 표현하는 규칙의 성격을 분석해야 합니다.**

#### 2. 어떤 데이터에 의존하는지 확인하기

Service에서 특정 데이터를 조회한 뒤 반복적으로 판단하는 코드가 있다면 책임의 위치를 고민할 수 있습니다.

예를 들어 다음과 같습니다.

```java
if (order.getStatus() == OrderStatus.PAID) {
    ...
}
```

이 코드의 책임은 주문 상태와 관련되어 있습니다.

따라서 다음과 같은 메서드를 고려할 수 있습니다.

```java
order.cancel();
```

`Order`가 자신의 상태를 확인하고 취소 가능 여부를 판단하도록 만들 수 있습니다.

이는 객체의 상태와 행동을 함께 배치하는 방식입니다.

#### 3. 도메인 객체에 불필요한 외부 의존성을 추가하지 않기

도메인 객체로 책임을 이동할 때 Repository까지 함께 이동시키는 실수를 할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```java
public class Reservations {

    private final ReservationRepository repository;

    public Reservation reserve(Long slotId, Long memberId) {

        // Repository를 통한 DB 조회

        // 예약 여부 판단

        // Reservation 저장
    }
}
```

이렇게 하면 비즈니스 객체가 Spring Data JPA나 데이터베이스 접근 기술에 강하게 결합될 수 있습니다.

단순히 Service의 코드가 줄었다는 사실만으로 설계가 개선되었다고 판단하기 어렵습니다.

가능하다면 다음과 같이 역할을 분리할 수 있습니다.

```text
Application Service

데이터 조회

트랜잭션 관리

결과 저장
```

```text
Domain

비즈니스 규칙 검증

상태 변경

도메인 객체 생성
```

물론 DDD의 Repository 추상화나 Active Record 패턴 등 다른 설계 방식도 존재합니다.

따라서 프로젝트의 아키텍처에 따라 일관된 기준을 적용하는 것이 중요합니다.

#### 4. DB 조회 횟수와 도메인 설계를 분리해서 생각하기

앞선 예약 예제에서는 두 번의 존재 여부 조회를 하나의 예약 목록 조회로 변경했습니다.

하지만 이 방식이 성능 면에서 반드시 유리한 것은 아닙니다.

예를 들어 예약 대기자가 100만 명이라면 모든 예약을 메모리에 가져오는 것은 비효율적입니다.

이 경우 다음과 같은 접근을 고려할 수 있습니다.

```text
Repository

필요한 상태만 조회
```

```text
Domain

전달받은 상태를 기반으로 규칙 판단
```

예를 들어 다음과 같은 값 객체를 만들 수도 있습니다.

```java
public record ReservationAvailability(
        boolean alreadyRequested,
        boolean hasConfirmedReservation
) {
}
```

그리고 해당 정보를 바탕으로 도메인에서 예약을 결정할 수 있습니다.

```java
public Reservation reserve(
        Long slotId,
        Long memberId,
        ReservationAvailability availability
) {

    if (availability.alreadyRequested()) {
        throw new IllegalStateException(
                "이미 신청한 사용자입니다."
        );
    }

    if (availability.hasConfirmedReservation()) {
        return Reservation.waiting(slotId, memberId);
    }

    return Reservation.reserved(slotId, memberId);
}
```

이 방식은 전체 목록을 메모리에 로딩하지 않고도 도메인 규칙을 분리할 수 있습니다.

다만 실제 책임의 소유자가 `Reservations`인지, 별도의 예약 정책 객체인지, 다른 Aggregate인지에 따라 설계를 조정해야 합니다.

**도메인 설계와 데이터 조회 최적화는 연결되어 있지만 동일한 문제는 아닙니다.**

#### 5. 도메인 로직 이동과 동시성 제어를 구분하기

예약 시스템에서 가장 중요한 주의사항 중 하나입니다.

다음 코드가 있다고 가정하겠습니다.

```java
Reservations reservations =
        new Reservations(
                reservationRepository.findAllBySlotId(slotId)
        );

Reservation reservation =
        reservations.reserve(slotId, memberId);

reservationRepository.save(reservation);
```

객체지향 설계 관점에서는 이전보다 책임이 명확해졌습니다.

하지만 동시성 문제까지 자동으로 해결된 것은 아닙니다.

예를 들어 두 사용자가 동시에 예약한다면 다음 상황이 발생할 수 있습니다.

```text
Transaction A

예약 목록 조회

확정 예약 없음
```

```text
Transaction B

예약 목록 조회

확정 예약 없음
```

이후 두 트랜잭션 모두 다음 코드를 실행할 수 있습니다.

```java
Reservation.reserved(slotId, memberId);
```

그 결과 하나의 슬롯에 두 개의 확정 예약이 생성될 수 있습니다.

따라서 다음 두 가지를 구분해야 합니다.

**도메인 모델 설계**

> 예약 가능 여부를 판단하는 책임은 누구에게 있는가?

**동시성 제어**

> 여러 요청이 동시에 실행되어도 예약 불변식이 보호되는가?

실제 시스템에서는 비관적 락, 낙관적 락, 데이터베이스 제약조건, 조건부 UPDATE 등 별도의 동시성 제어가 필요할 수 있습니다.

도메인 객체가 아무리 잘 설계되어 있어도 여러 트랜잭션 사이의 경쟁 상태까지 자동으로 해결하지는 않습니다.

#### 6. 데이터베이스 제약조건과 도메인 규칙을 함께 사용하기

도메인 객체에서 중복 예약을 검증하더라도 데이터베이스에 중복 데이터가 저장될 가능성을 고려해야 합니다.

예를 들어 다음과 같은 규칙이 있습니다.

```text
사용자는 동일 슬롯에 중복 신청할 수 없다.
```

이 규칙은 도메인에서 검증할 수 있습니다.

하지만 동시에 두 요청이 들어오면 같은 사용자에 대한 중복 신청이 발생할 수 있습니다.

따라서 다음과 같은 UNIQUE 제약조건을 함께 사용할 수 있습니다.

```sql
ALTER TABLE reservations
ADD CONSTRAINT uk_slot_member
UNIQUE (slot_id, member_id);
```

이 제약조건은 동일한 슬롯에 같은 사용자가 중복 등록되는 것을 방지할 수 있습니다.

다만 하나의 슬롯에 확정 예약자가 한 명만 존재해야 한다는 규칙은 별도로 보호해야 합니다.

예를 들어 MySQL에서는 확정 예약 슬롯을 나타내는 별도 테이블과 UNIQUE 제약조건을 사용하는 방식 등을 고려할 수 있습니다.

이처럼 도메인 로직과 데이터베이스 제약조건은 서로 보완적인 역할을 합니다.

#### 7. 비즈니스 규칙을 테스트에서 직접 표현하기

다음 테스트를 살펴보겠습니다.

```java
@Test
void reserveShouldReturnWaitingWhenAlreadyReserved() {
    ...
}
```

이 테스트는 어떤 비즈니스 규칙을 검증하는지 드러냅니다.

반면 다음과 같은 테스트는 어떨까요?

```java
@Test
void reservationRepositoryShouldBeCalledTwice() {
    ...
}
```

이 테스트는 Repository 호출 횟수에 집중합니다.

객체지향적인 리팩터링에서는 내부 구현 방식이 변경될 수 있습니다.

예를 들어 Repository 조회를 두 번 수행하던 구조가 한 번의 조회로 변경될 수 있습니다.

이때 비즈니스 규칙은 동일하지만 Repository 호출 횟수는 달라집니다.

따라서 도메인 테스트에서는 **어떤 메서드를 몇 번 호출했는지보다 어떤 규칙을 만족하는지** 검증하는 것이 중요합니다.

물론 Application Service의 협력 관계를 검증하는 테스트에서는 Mocking이 유용할 수 있습니다.

중요한 것은 테스트의 목적에 맞는 검증 방법을 선택하는 것입니다.

#### 8. 행위의 주체가 누구인지 질문하기

도메인 객체에 책임을 부여하기 어렵다면 기능을 문장으로 표현해 보는 것이 도움이 됩니다.

예를 들어 다음과 같습니다.

```text
상품을 주문한다.
```

이 문장의 주체는 누구일까요?

사용자일 수도 있고, 장바구니일 수도 있으며, 주문을 생성하는 별도의 도메인 객체일 수도 있습니다.

중요한 것은 명사만 찾는 것이 아닙니다.

**해당 행동에 필요한 정보와 규칙을 가진 객체가 누구인지 확인하는 것**입니다.

예를 들어 다음과 같이 구체화할 수 있습니다.

```text
장바구니가 주문을 생성한다.
```

이렇게 하면 `Cart`가 주문 생성에 필요한 규칙을 책임질 수 있는지 검토할 수 있습니다.

다만 실제로 주문 생성에 필요한 결제 정보나 재고 정보가 다른 Aggregate에 존재한다면 추가적인 협력이 필요할 수 있습니다.

따라서 행위의 주체를 찾는 것은 설계의 출발점이지 항상 하나의 정답을 제공하는 방법은 아닙니다.

#### 9. 단순한 Getter 중심 객체를 검토하기

다음과 같은 객체가 있다고 가정하겠습니다.

```java
public class Coupon {

    private int discountAmount;
    private LocalDateTime expiredAt;

    public int getDiscountAmount() {
        return discountAmount;
    }

    public LocalDateTime getExpiredAt() {
        return expiredAt;
    }
}
```

이 객체가 실제로 비즈니스 행동을 가지고 있는지 생각해 볼 수 있습니다.

예를 들어 쿠폰 사용 가능 여부와 할인 금액 계산이 모두 Service에 있다면 책임을 이동할 수 있습니다.

```java
public int calculateDiscount(
        int orderAmount,
        LocalDateTime now
) {

    if (now.isAfter(expiredAt)) {
        throw new IllegalStateException(
                "만료된 쿠폰입니다."
        );
    }

    return Math.min(
            orderAmount,
            discountAmount
    );
}
```

이제 다음과 같이 사용할 수 있습니다.

```java
int discount = coupon.calculateDiscount(
        orderAmount,
        now
);
```

쿠폰 객체가 자신의 상태를 바탕으로 할인 정책을 수행합니다.

이처럼 Getter를 사용하는 코드가 반복된다면 상태와 행동의 책임을 함께 검토할 수 있습니다.

#### 10. private 메서드 추출과 책임 이동을 구분하기

Service가 복잡해졌을 때 가장 쉽게 적용할 수 있는 방법은 private 메서드를 추출하는 것입니다.

예를 들어 다음과 같습니다.

```java
@Transactional
public Reservation reserve(Long slotId, Long memberId) {

    validateReservation(slotId, memberId);

    return createReservation(slotId, memberId);
}
```

코드가 짧아졌습니다.

하지만 실제 비즈니스 로직은 여전히 Service 내부에 존재합니다.

```java
private void validateReservation(
        Long slotId,
        Long memberId
) {
    // 중복 예약 검증
}
```

```java
private Reservation createReservation(
        Long slotId,
        Long memberId
) {
    // 예약 상태 결정
}
```

이러한 방식은 메서드의 가독성을 개선할 수 있습니다.

하지만 도메인 객체로 책임이 이동한 것은 아닙니다.

따라서 다음 두 개념을 구분해야 합니다.

| 구분 | private 메서드 추출 | 도메인으로 책임 이동 |
|---|---|---|
| 목적 | 코드 구조와 가독성 개선 | 책임 분배 개선 |
| 기존 클래스의 책임 | 대부분 유지 | 일부 책임 이동 |
| 도메인 테스트 | 변화가 없을 수 있음 | 독립 테스트 가능 |
| 객체 협력 | 변화가 없을 수 있음 | 객체 간 협력 구조 변경 |

여기서 private 메서드 추출이 잘못된 리팩터링이라는 뜻은 아닙니다.

복잡한 메서드를 작은 단위로 분리하는 것은 충분히 가치 있는 작업입니다.

다만 Service의 책임을 줄이는 것이 목적이라면 메서드 추출만으로는 부족할 수 있습니다.

#### 11. Service를 여러 개로 분리하는 것이 항상 정답은 아니다

비대한 Service를 해결하기 위해 새로운 Service를 만드는 경우가 있습니다.

예를 들어 다음과 같습니다.

```text
ReservationService
    |
    v
ReservationValidationService
    |
    v
ReservationRepository
```

이 방식은 코드의 크기를 줄일 수 있습니다.

하지만 실제 비즈니스 규칙은 여전히 Service 계층에 존재합니다.

단순히 한 Service의 책임을 다른 Service로 이동한 것일 수 있습니다.

반면 다음과 같은 구조에서는 책임의 위치가 달라집니다.

```text
ReservationService
    |
    v
Reservations
    |
    v
비즈니스 규칙
```

물론 여러 Application Service를 분리하는 것이 적절한 경우도 있습니다.

예를 들어 서로 다른 유스케이스, 트랜잭션 경계, 외부 시스템 연동 등의 책임을 분리하는 것은 의미가 있습니다.

따라서 Service 분리가 항상 나쁜 것은 아닙니다.

**같은 책임을 다른 Service로 옮긴 것인지, 실제로 서로 다른 책임을 분리한 것인지 구분해야 합니다.**

#### 12. Aggregate 경계를 함께 고려하기

DDD에서는 Aggregate라는 개념을 사용합니다.

Aggregate는 비즈니스 불변식을 일관되게 보호하기 위해 함께 관리하는 객체들의 경계를 의미합니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
ReservationSlot
    |
    |-- ConfirmedReservation
    |
    └-- WaitingReservations
```

예약 가능 여부와 예약 상태가 하나의 Aggregate에서 관리되어야 하는지 검토할 수 있습니다.

다만 Aggregate는 단순히 객체들을 하나로 묶는 개념이 아닙니다.

동일한 트랜잭션 안에서 어떤 불변식을 보장해야 하는지도 함께 고려해야 합니다.

예를 들어 예약 목록을 `Reservations`로 감쌌다고 해서 자동으로 Aggregate가 되는 것은 아닙니다.

Aggregate를 설계하려면 다음 요소를 확인해야 합니다.

```text
어떤 불변식을 보호해야 하는가?

어떤 객체들이 함께 변경되어야 하는가?

어떤 객체가 외부 접근의 진입점인가?

트랜잭션 경계는 어디까지인가?
```

이러한 질문은 객체지향 책임 분배와 데이터 정합성 설계를 연결하는 데 도움이 됩니다.

#### 13. 도메인 객체를 반드시 JPA Entity로 만들 필요는 없다

Spring Boot 프로젝트에서는 도메인 객체와 JPA Entity를 동일하게 설계하는 경우가 많습니다.

하지만 반드시 그래야 하는 것은 아닙니다.

예를 들어 다음과 같이 분리할 수도 있습니다.

```text
Domain

Reservation

Reservations

ReservationPolicy
```

```text
Persistence

ReservationJpaEntity

ReservationJpaRepository

ReservationMapper
```

이 구조에서는 도메인 객체가 JPA에 의존하지 않습니다.

반면 영속성 계층에서 JPA Entity와 도메인 객체 사이의 변환이 필요합니다.

이 방식은 도메인 모델의 독립성을 높이는 데 도움이 될 수 있습니다.

하지만 모든 프로젝트에서 이러한 분리가 필요한 것은 아닙니다.

단순한 CRUD 중심 프로젝트에서는 객체 변환과 계층 분리로 인해 코드가 지나치게 복잡해질 수 있습니다.

따라서 비즈니스 복잡도와 유지보수 요구사항에 따라 선택해야 합니다.

#### 14. 책임 이동 이후에도 Application Service 테스트는 필요하다

도메인 로직을 모두 분리했다면 Service 테스트가 필요 없어질까요?

그렇지 않습니다.

도메인 테스트는 비즈니스 규칙을 검증합니다.

하지만 다음 항목들은 별도로 검증해야 합니다.

```text
Repository에서 필요한 데이터를 조회하는가?

적절한 도메인 메서드를 호출하는가?

변경 결과를 저장하는가?

트랜잭션이 정상적으로 적용되는가?

예외 발생 시 롤백되는가?
```

따라서 다음과 같은 테스트 구조를 고려할 수 있습니다.

```text
Domain Unit Test
    |
    |-- 비즈니스 규칙 검증
    |
    |-- 상태 변경 검증
    |
    └-- 예외 조건 검증
```

```text
Application Service Test
    |
    |-- 객체 협력 검증
    |
    |-- Repository 호출 흐름
    |
    └-- 유스케이스 결과 검증
```

```text
Integration Test
    |
    |-- 실제 DB 저장
    |
    |-- 트랜잭션
    |
    |-- 제약조건
    |
    └-- 동시성
```

이렇게 테스트의 책임을 분리하면 각 테스트가 무엇을 보호하는지 명확해집니다.

#### 15. 코드 성숙도를 코드 줄 수로 평가하지 않기

Service의 코드가 100줄에서 10줄로 감소했다고 가정하겠습니다.

그렇다면 코드가 반드시 좋아졌다고 할 수 있을까요?

그렇지 않습니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
public void process() {

    processor.execute();
}
```

Service는 단 두 줄입니다.

하지만 실제 로직이 `processor`라는 거대한 객체에 모두 집중되어 있다면 문제의 위치만 이동한 것입니다.

따라서 코드의 성숙도를 평가할 때는 다음 항목을 함께 확인해야 합니다.

| 평가 기준 | 확인할 내용 |
|---|---|
| 책임의 명확성 | 어떤 객체가 어떤 규칙을 책임지는가? |
| 응집도 | 관련 데이터와 행동이 함께 존재하는가? |
| 결합도 | 불필요한 외부 의존성이 존재하는가? |
| 변경 용이성 | 규칙 변경 시 수정 범위가 적절한가? |
| 테스트 용이성 | 도메인 규칙을 독립적으로 검증할 수 있는가? |
| 캡슐화 | 내부 상태와 규칙이 불필요하게 노출되지 않는가? |
| 가독성 | 객체 간 협력만으로 의도를 이해할 수 있는가? |

중요한 것은 줄 수가 아니라 구조입니다.

#### 16. 객체가 지나치게 많은 책임을 가지지 않도록 하기

Service의 책임을 도메인으로 옮기는 과정에서도 주의할 점이 있습니다.

특정 도메인 객체에 너무 많은 책임을 몰아넣으면 새로운 문제가 발생할 수 있습니다.

예를 들어 `Reservations`가 다음 기능을 모두 수행한다고 가정하겠습니다.

```text
Reservations
    |
    |-- 예약 생성
    |
    |-- 예약 취소
    |
    |-- 예약 대기
    |
    |-- 결제
    |
    |-- 이메일 발송
    |
    |-- 정산
    |
    └-- 통계 수집
```

이러한 구조는 적절하지 않을 가능성이 높습니다.

예약 집합과 관련된 규칙 외에 결제, 알림, 정산 등의 책임까지 포함하고 있기 때문입니다.

따라서 도메인 객체의 책임을 늘리는 것이 목적이 되어서는 안 됩니다.

**해당 객체가 가장 자연스럽게 수행할 수 있는 행동을 부여하는 것이 중요합니다.**

---

### 코드 성숙도를 높이는 리팩터링 절차

지금까지의 내용을 바탕으로 실제 프로젝트에서 사용할 수 있는 리팩터링 절차를 정리해 보겠습니다.

#### 1단계 - Service의 흐름 파악하기

먼저 Service가 어떤 작업을 수행하는지 확인합니다.

예를 들어 다음과 같습니다.

```text
데이터 조회

비즈니스 검증

비즈니스 판단

상태 변경

데이터 저장
```

각 작업이 어떤 책임인지 구분합니다.

#### 2단계 - 비즈니스 규칙 식별하기

조건문이나 반복문에서 비즈니스 규칙을 찾아냅니다.

예를 들어 다음과 같습니다.

```java
if (reservation.isReserved()) {
    ...
}
```

```java
if (coupon.isExpired()) {
    ...
}
```

```java
if (order.isPaid()) {
    ...
}
```

각 조건문이 실제로 어떤 비즈니스 규칙을 표현하는지 확인합니다.

#### 3단계 - 필요한 정보 확인하기

해당 규칙을 판단하기 위해 어떤 데이터가 필요한지 살펴봅니다.

```text
예약 상태 판단

→ 예약 목록 필요
```

```text
쿠폰 만료 판단

→ 쿠폰 만료일 필요
```

```text
게시글 작성 권한 판단

→ 블로그 소속 관계 필요
```

#### 4단계 - 책임의 주체 찾기

필요한 데이터를 가장 자연스럽게 가지고 있는 객체를 찾습니다.

```text
예약 목록

→ Reservations
```

```text
쿠폰 만료일

→ Coupon
```

```text
블로그 소속 관계

→ BlogMember
```

#### 5단계 - 행동을 도메인에 위임하기

외부에서 조건을 확인하고 판단하는 대신 객체에 행동을 요청합니다.

```java
reservations.reserve(slotId, memberId);
```

```java
coupon.calculateDiscount(orderAmount, now);
```

```java
blogMember.publish(content);
```

#### 6단계 - Service의 역할 정리하기

Service는 작업 흐름을 조율하도록 정리합니다.

```text
조회

도메인 행동 호출

저장
```

필요하다면 여러 도메인 객체의 협력을 조율합니다.

#### 7단계 - 테스트 책임 분리하기

도메인 규칙은 Domain Unit Test에서 검증합니다.

유스케이스의 실행 흐름은 Service Test에서 검증합니다.

데이터베이스 제약조건과 트랜잭션, 동시성은 Integration Test에서 검증합니다.

#### 8단계 - 기존 동작이 유지되는지 확인하기

리팩터링은 원칙적으로 외부에서 관찰되는 동작을 유지하면서 내부 구조를 개선하는 작업입니다.

따라서 변경 이전의 테스트가 계속 통과하는지 확인해야 합니다.

비즈니스 규칙 자체를 변경했다면 이는 단순한 리팩터링을 넘어 기능 변경에 해당하므로 별도로 검증해야 합니다.

---

### 코드 성숙도를 판단할 때 필요한 질문

Service를 작성하거나 기존 코드를 리팩터링할 때 다음 질문들을 활용할 수 있습니다.

| 질문 | 목적 |
|---|---|
| Service는 흐름과 조율을 담당하는가? | Application Service의 책임 확인 |
| 비즈니스 규칙이 Service에 과도하게 집중되어 있지 않은가? | 비대한 Service 식별 |
| 이 규칙을 가장 잘 알고 있는 객체는 누구인가? | Information Expert 적용 |
| 데이터를 조회한 뒤 외부에서 판단하고 있지 않은가? | Tell, Don't Ask 검토 |
| 도메인 객체가 의미 있는 행동을 가지고 있는가? | Rich Domain Model 검토 |
| 단순히 private 메서드만 추출한 것은 아닌가? | 책임 이동 여부 확인 |
| 다른 Service로 책임을 옮기기만 한 것은 아닌가? | 실질적 책임 분리 확인 |
| 도메인 로직을 독립적으로 테스트할 수 있는가? | 테스트 용이성 확인 |
| 비즈니스 규칙 변경 시 수정 범위가 적절한가? | 유지보수성 확인 |
| 데이터 일관성과 동시성은 별도로 보호되고 있는가? | 시스템 정합성 확인 |

이 질문들은 모든 프로젝트에 기계적으로 적용해야 하는 규칙은 아닙니다.

하지만 객체의 책임이 적절한지 점검할 때 유용합니다.

---

### 정리

코드의 성숙도를 높인다는 것은 단순히 Service의 코드 줄 수를 줄이는 것이 아닙니다.

중요한 것은 비즈니스 규칙의 책임을 적절한 객체에 부여하고, 객체들이 자신의 역할을 수행하면서 협력하도록 설계하는 것입니다.

이번에는 두 가지 예제를 살펴보았습니다.

첫 번째는 방탈출 예약 대기 시스템입니다.

초기에는 `ReservationService`가 다음 작업을 모두 수행했습니다.

```text
슬롯 조회

중복 예약 검증

기존 예약 여부 판단

예약 상태 결정

Reservation 생성

Repository 저장
```

이 구조에서는 비즈니스 규칙이 Service에 집중되어 있었습니다.

이를 개선하기 위해 먼저 예약 목록을 하나의 컬렉션으로 조회했습니다.

그다음 `Reservations`라는 일급 컬렉션을 도입했습니다.

`Reservations`는 중복 신청을 검증하고 기존 예약 여부를 판단하며 확정 예약 또는 대기 예약을 생성하는 책임을 가지게 되었습니다.

그 결과 Service는 다음과 같은 흐름을 담당하게 되었습니다.

```text
슬롯 조회
    |
    v
예약 목록 조회
    |
    v
Reservations.reserve()
    |
    v
Reservation 저장
```

비즈니스 규칙이 Service에서 도메인 객체로 이동했습니다.

이를 통해 도메인 로직을 Spring Context나 Repository Mocking 없이 독립적으로 테스트할 수 있게 되었습니다.

두 번째는 블로그 게시글 발행 시스템입니다.

초기에는 게시글 발행 기능을 다음과 같이 생각했습니다.

> 게시글을 특정 블로그에 발행한다.

이러한 접근에서는 먼저 블로그를 조회하고 개인 블로그인지 팀 블로그인지 판단해야 했습니다.

이후 개인 블로그라면 소유자를 확인하고 팀 블로그라면 구성원인지 확인했습니다.

그런데 기능의 핵심을 다시 생각해 보면 중요한 것은 블로그 유형 자체가 아니었습니다.

사용자가 해당 블로그에 글을 작성할 수 있는 소속 관계를 가지고 있는지가 중요했습니다.

따라서 게시글 발행 기능을 다음과 같이 다시 표현했습니다.

> 블로그 구성원이 게시글을 발행한다.

이제 행위의 주체는 `BlogMember`가 되었습니다.

`BlogMember`는 블로그와 사용자 사이의 소속 관계를 표현하고, 게시글 발행에 필요한 규칙을 수행합니다.

Service는 `BlogMember`를 조회한 뒤 게시글 발행을 요청합니다.

```java
Post post = blogMember.publish(content);
```

그 결과 Service에서 블로그 유형에 따른 복잡한 조건문을 제거할 수 있었습니다.

두 사례에서 사용한 리팩터링 방법은 달랐습니다.

첫 번째는 일급 컬렉션을 도입했습니다.

두 번째는 기능의 진입점과 행위의 주체를 변경했습니다.

하지만 두 방법의 근본적인 목적은 동일합니다.

**비즈니스 규칙을 가장 적절한 객체에 배치하고, Service가 전체적인 흐름을 조율하도록 만드는 것**입니다.

이 과정은 객체지향 설계의 Information Expert, Tell Don't Ask, Rich Domain Model과도 연결됩니다.

다만 모든 비즈니스 로직을 무조건 도메인 객체에 넣어야 하는 것은 아닙니다.

여러 도메인 객체에 걸친 규칙이나 외부 시스템과의 연동, 트랜잭션 조율 등은 Application Service 또는 Domain Service에서 처리하는 것이 적절할 수 있습니다.

또한 도메인 객체를 잘 설계했다고 해서 데이터베이스의 동시성 문제가 자동으로 해결되는 것은 아닙니다.

실제 서비스에서는 비즈니스 불변식을 보호하기 위한 트랜잭션과 데이터베이스 제약조건, 동시성 제어도 함께 고려해야 합니다.

결국 코드 성숙도를 높이는 과정에서 가장 중요한 질문은 다음과 같습니다.

**이 비즈니스 행동을 수행할 책임은 누구에게 있는가?**

이 질문에 대한 답을 찾고, 해당 책임을 적절한 객체에 부여하며, 객체 간 협력을 개선하는 과정이 객체지향적인 리팩터링의 핵심입니다.

#### 한 줄 요약

**코드 성숙도를 높이는 것은 Service를 단순히 짧게 만드는 것이 아니라 비즈니스 규칙의 책임을 가장 적절한 도메인 객체로 이동시키고, 객체들이 자신의 상태와 행동을 캡슐화하며 협력하도록 설계하여 Service는 흐름과 조율에 집중하도록 만드는 과정입니다.**
