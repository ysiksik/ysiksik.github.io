---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 라티의 Spring Modulith - 코드로 의존성을 관리하기
date: '2026-12-03 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 라티의 Spring Modulith - 코드로 의존성을 관리하기
[https://youtu.be/2MIDLG6zFIM?si=ea9BDMSSvp1IVDdX](https://youtu.be/2MIDLG6zFIM?si=ea9BDMSSvp1IVDdX)

# 라티의 Spring Modulith - 코드로 의존성을 관리하기
* toc
{:toc}

---


### Spring Modulith 완벽 이해 - 코드로 모듈 간 의존성을 관리하는 방법

Spring Boot로 서비스를 개발하다 보면 하나의 프로젝트 안에서 여러 도메인을 관리하는 경우가 많습니다.

예를 들어 배달 플랫폼을 개발한다고 가정하겠습니다.

배달 플랫폼에는 다음과 같은 도메인이 존재할 수 있습니다.

- 회원(Member)
- 가게(Store)
- 주문(Order)
- 결제(Payment)
- 배달(Delivery)
- 리뷰(Review)

초기에는 각 도메인의 역할이 명확하게 구분되어 있을 수 있습니다.

회원 도메인은 회원 정보를 관리하고, 주문 도메인은 주문을 생성하며, 결제 도메인은 결제를 처리합니다.

하지만 서비스 규모가 커지고 유지보수 기간이 길어지면 도메인 간 의존성이 점차 복잡해질 수 있습니다.

예를 들어 주문을 생성하기 위해 회원 정보를 조회하고, 가게의 영업 상태를 확인하고, 결제까지 처리한다고 가정하겠습니다.

```text
OrderService
    |
    |---- MemberService
    |
    |---- StoreService
    |
    |---- PaymentService
```

이러한 의존성 자체가 반드시 잘못된 것은 아닙니다.

문제는 시간이 지나면서 의도하지 않았던 의존성이 추가되는 경우입니다.

예를 들어 주문 서비스가 회원 도메인의 Repository에 직접 접근한다고 가정하겠습니다.

```java
@Service
@RequiredArgsConstructor
public class OrderService {

    private final MemberRepository memberRepository;

    public void placeOrder(Long memberId) {

        Member member = memberRepository.findById(memberId)
                .orElseThrow();

        // 주문 생성
    }
}
```

이 코드는 기술적으로 정상 동작할 수 있습니다.

하지만 아키텍처 관점에서는 문제가 발생할 수 있습니다.

`MemberRepository`는 회원 도메인의 영속성 처리 세부 구현에 해당합니다.

그런데 주문 도메인이 이를 직접 참조하면 회원 도메인의 내부 구현이 변경될 때 주문 도메인에도 영향을 줄 수 있습니다.

또한 다른 개발자가 비슷한 방식으로 여러 도메인의 Repository에 직접 접근하기 시작하면 도메인 간 경계가 점차 무너집니다.

```mermaid
flowchart LR
    M["Member"]
    S["Store"]
    O["Order"]
    P["Payment"]
    D["Delivery"]
    R["Review"]

    O --> M
    O --> S
    O --> P

    P --> M
    D --> O
    R --> O

    M -.-> P
    S -.-> D
    R -.-> M
    D -.-> S
```

실선은 의도된 의존성이고, 점선은 시간이 지나면서 추가될 수 있는 의존성을 나타낸 예시입니다.

문제는 이러한 의존성이 증가하더라도 코드가 컴파일되고 애플리케이션이 정상적으로 실행될 수 있다는 점입니다.

즉, 개발자는 아키텍처가 점차 복잡해지고 있다는 사실을 즉시 알아차리지 못할 수 있습니다.

이러한 문제를 해결하기 위한 접근법 중 하나가 **모듈러 모노리스(Modular Monolith)**입니다.

그리고 Spring Boot 환경에서 모듈러 모노리스를 구현하고 검증하도록 도와주는 도구가 **Spring Modulith**입니다.

Spring Modulith는 단순히 패키지를 나누는 데 그치지 않고, 애플리케이션의 모듈 구조를 분석하고 도메인 간 의존성이 설계한 규칙을 위반하는지 검증할 수 있도록 지원합니다.

이번 글에서는 다음 내용을 자세히 살펴보겠습니다.

1. 모놀리식 아키텍처에서 의존성 문제가 발생하는 이유
2. Spring Modulith와 모듈러 모노리스의 개념
3. Simple Application Modules
4. Named Interfaces
5. Explicit Application Module Dependencies
6. `ApplicationModules.verify()`를 이용한 구조 검증
7. ArchUnit과 Spring Modulith의 관계
8. Spring Modulith의 내부 동작 원리
9. 실제 Spring Boot 프로젝트에 적용하는 방법
10. 모듈 경계를 유지하기 위한 실무 설계 전략

---

### 개념

#### 1. 모놀리식 아키텍처(Monolithic Architecture)란?

모놀리식 아키텍처는 여러 기능과 도메인이 하나의 애플리케이션 안에 포함되어 함께 개발되고 배포되는 구조입니다.

예를 들어 다음과 같은 프로젝트가 있다고 가정하겠습니다.

```text
delivery/
├── member/
├── store/
├── order/
├── payment/
├── delivery/
└── review/
```

각 도메인은 독립적인 기능을 담당하지만 하나의 Spring Boot 애플리케이션으로 실행됩니다.

```mermaid
flowchart TB
    A["Spring Boot Application"]

    subgraph APP["Monolithic Application"]
        M["Member"]
        S["Store"]
        O["Order"]
        P["Payment"]
        D["Delivery"]
        R["Review"]
    end

    A --> APP
```

이 구조에서는 하나의 애플리케이션에 여러 도메인이 포함됩니다.

일반적으로 다음과 같은 장점을 기대할 수 있습니다.

| 장점 | 설명 |
|---|---|
| 단순한 배포 | 하나의 애플리케이션을 배포 |
| 낮은 초기 운영 복잡도 | 다수의 독립적인 서비스를 관리할 필요가 적음 |
| 직접적인 메서드 호출 | 같은 JVM 안에서 도메인 간 기능 호출 가능 |
| 단일 트랜잭션 관리 | 동일한 데이터베이스와 트랜잭션 관리자를 사용할 경우 로컬 트랜잭션 활용 가능 |
| 빠른 초기 개발 | 서비스 간 통신 인프라 없이 기능 개발 가능 |

하지만 모놀리식 아키텍처에는 잠재적인 문제가 존재합니다.

**하나의 애플리케이션 안에 모든 코드가 존재한다는 사실이 도메인 간 의존성까지 통제해 주지는 않는다는 점**입니다.

#### 2. 모놀리식 아키텍처의 의존성 문제

초기에는 도메인 간 관계가 비교적 단순할 수 있습니다.

```mermaid
flowchart LR
    O["Order"] --> M["Member"]
    O --> S["Store"]
    O --> P["Payment"]
```

하지만 시간이 지나면서 여러 기능이 추가됩니다.

예를 들어 다음과 같은 코드가 생길 수 있습니다.

```java
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final MemberRepository memberRepository;
    private final OrderRepository orderRepository;
    private final StoreRepository storeRepository;

    public void pay(Long memberId, Long orderId) {

        // 여러 도메인의 내부 데이터에 직접 접근
    }
}
```

결제 도메인이 회원, 주문, 가게 도메인의 Repository에 직접 접근하고 있습니다.

이 경우 특정 도메인의 데이터 저장 방식이 변경되면 결제 도메인에도 영향을 줄 수 있습니다.

또한 의존성 관계가 복잡해지면 다음과 같은 문제가 발생할 수 있습니다.

**첫 번째: 변경 영향 범위 파악이 어려워집니다.**

회원 도메인의 내부 구현을 수정했을 때 어떤 도메인이 영향을 받는지 파악하기 어려워집니다.

**두 번째: 순환 의존성이 발생할 수 있습니다.**

예를 들어 다음과 같은 구조입니다.

```mermaid
flowchart LR
    O["Order"] --> P["Payment"]
    P --> M["Member"]
    M --> O
```

주문이 결제에 의존하고, 결제가 회원에 의존하며, 회원이 다시 주문에 의존하는 구조입니다.

이러한 순환 의존성이 반드시 모든 상황에서 런타임 장애를 발생시키는 것은 아닙니다.

하지만 모듈 간 결합도를 높이고 변경과 테스트를 어렵게 만들 수 있습니다.

**세 번째: 도메인의 내부 구현이 외부에 노출됩니다.**

다른 도메인이 Repository나 내부 Service를 직접 사용하면 해당 도메인의 구현 변경이 외부에 영향을 미칠 수 있습니다.

따라서 중요한 것은 모놀리식 아키텍처 자체를 피하는 것이 아닙니다.

**하나의 애플리케이션 안에서도 도메인 간 경계를 명확하게 유지하는 것**입니다.

---

### 모듈러 모노리스(Modular Monolith)란?

모듈러 모노리스는 하나의 애플리케이션으로 개발하고 배포하면서, 내부 기능을 명확한 모듈 단위로 분리하는 아키텍처입니다.

일반적인 모놀리스와 비교하면 다음과 같습니다.

| 구분 | 일반적인 모놀리스 | 모듈러 모노리스 |
|---|---|---|
| 배포 단위 | 하나의 애플리케이션 | 하나의 애플리케이션 |
| 도메인 구분 | 프로젝트 구조에 따라 다름 | 명확한 모듈 경계 지향 |
| 내부 구현 접근 | 통제하지 않으면 자유롭게 접근 가능 | 공개 인터페이스를 통한 접근 지향 |
| 의존성 관리 | 개발자 규칙과 코드 리뷰에 의존할 수 있음 | 아키텍처 규칙을 자동 검증 가능 |
| 순환 의존성 | 별도 검증이 없으면 발견하기 어려움 | 모듈 단위로 검증 가능 |
| 유지보수 | 도메인 결합도에 영향을 받음 | 모듈 경계를 유지하면 변경 영향 범위를 제한하기 쉬움 |

모듈러 모노리스의 핵심은 물리적으로 애플리케이션을 나누는 것이 아닙니다.

**하나의 애플리케이션 안에서 논리적인 경계를 명확하게 정의하고 유지하는 것**입니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```mermaid
flowchart TB
    APP["Spring Boot Application"]

    subgraph MODULES["Modular Monolith"]
        M["Member Module"]
        S["Store Module"]
        O["Order Module"]
        P["Payment Module"]
    end

    APP --> MODULES

    O --> M
    O --> S
    O --> P
    P --> M
```

여기서 중요한 점은 모듈 간 의존성이 존재한다는 사실 자체가 문제가 아니라는 것입니다.

의존성이 반드시 필요할 수 있습니다.

하지만 어떤 모듈이 다른 모듈의 어떤 기능에 접근할 수 있는지 명확하게 정의해야 합니다.

---

### Spring Modulith란?

Spring Modulith는 Spring Boot 애플리케이션에서 모듈러 모노리스 아키텍처를 구현하고 관리할 수 있도록 지원하는 프로젝트입니다.

주요 기능은 다음과 같습니다.

| 기능 | 설명 |
|---|---|
| 모듈 탐지 | 패키지 구조를 기반으로 애플리케이션 모듈 식별 |
| 모듈 경계 정의 | 외부에 공개할 API와 내부 구현 구분 |
| 의존성 제한 | 특정 모듈 또는 공개 인터페이스에 대한 의존성 허용 |
| 구조 검증 | 순환 의존성과 모듈 경계 위반 검사 |
| 모듈 단위 테스트 | 특정 모듈 중심으로 테스트 환경 구성 |
| 구조 문서화 | 모듈 관계를 다이어그램으로 생성 |
| 이벤트 기반 통합 | 애플리케이션 이벤트를 이용한 모듈 간 통신 지원 |

이 중에서 가장 기본적이고 중요한 기능은 **모듈 경계를 정의하고 의존성을 검증하는 기능**입니다.

예를 들어 다음과 같은 규칙을 정의한다고 가정하겠습니다.

> Payment 모듈은 Member 모듈의 공개 API에만 접근할 수 있다.

이 규칙을 개발자가 문서로 작성할 수도 있습니다.

하지만 문서만으로 관리하면 새로운 코드가 추가될 때 규칙을 위반할 수 있습니다.

Spring Modulith에서는 이러한 규칙을 코드로 선언하고 테스트할 수 있습니다.

```java
@Test
void verifyModularStructure() {

    ApplicationModules.of(DeliveryApplication.class)
            .verify();
}
```

이 코드가 수행하는 일은 다음과 같습니다.

1. 애플리케이션의 모듈 구조를 분석합니다.
2. 모듈 간 의존성을 파악합니다.
3. 순환 의존성을 검사합니다.
4. 내부 패키지 접근 여부를 검사합니다.
5. 명시적으로 허용한 의존성만 사용했는지 검사합니다.
6. 위반 사항이 존재하면 테스트를 실패시킵니다.

중요한 점은 Spring Modulith가 일반적인 Java 컴파일러의 접근 제어 규칙을 대체하는 것은 아니라는 사실입니다.

Spring Modulith의 모듈 경계는 주로 **구조 분석과 검증 테스트를 통해 유지되는 아키텍처 규칙**입니다.

즉, Java에서 `public`으로 선언한 클래스라도 Spring Modulith에서는 모듈 외부에서 접근하면 안 되는 내부 구현으로 취급할 수 있습니다.

---

### 왜 사용하는가?

#### 1. 도메인 간 의존성을 명확하게 관리하기 위해

서비스가 커질수록 도메인 간 의존성이 복잡해질 수 있습니다.

이때 어떤 의존성이 허용되고 어떤 의존성이 잘못되었는지 명확하게 정의해야 합니다.

예를 들어 다음과 같은 구조를 생각할 수 있습니다.

```text
Order Module
    |
    |---- Member API
    |
    |---- Store API
    |
    |---- Payment API
```

주문 도메인이 회원과 결제 도메인의 공개 API를 사용하는 것은 허용할 수 있습니다.

반면 다음과 같은 접근은 제한할 수 있습니다.

```text
Order Module
    |
    |---- MemberRepository
    |
    |---- PaymentRepository
```

이러한 차이를 코드로 검증할 수 있다면 아키텍처 규칙을 유지하기 쉬워집니다.

#### 2. 순환 의존성을 조기에 발견하기 위해

모듈 간 순환 의존성은 유지보수 과정에서 구조적인 복잡성을 증가시킵니다.

Spring Modulith는 모듈 간 의존성이 순환하는지 검증할 수 있습니다.

예를 들어 다음과 같은 관계가 발생했다고 가정하겠습니다.

```text
Order → Payment → Member → Order
```

아키텍처 검증 테스트를 실행하면 이러한 순환 의존성을 발견할 수 있습니다.

따라서 문제가 누적되기 전에 구조를 수정할 수 있습니다.

#### 3. 변경 영향 범위를 파악하기 위해

회원 모듈의 내부 구현을 변경한다고 가정하겠습니다.

다른 모듈이 회원 모듈의 Repository나 내부 Service에 직접 접근한다면 변경 영향 범위를 파악하기 어려울 수 있습니다.

반면 공개 인터페이스만 사용하도록 제한한다면 외부 모듈이 의존하는 계약이 명확해집니다.

```text
Member Module
    |
    |---- Public API
    |
    └---- Internal Implementation
```

내부 구현을 변경하더라도 공개 API의 계약을 유지한다면 다른 모듈에 미치는 영향을 줄일 수 있습니다.

물론 공개 API의 동작이나 데이터 계약이 변경되면 다른 모듈에도 영향을 줄 수 있습니다.

따라서 모듈 경계는 변경의 영향을 완전히 제거하는 것이 아니라 변경의 영향을 예측하고 관리하기 쉽게 만드는 수단입니다.

---

### Spring Modulith의 모듈 탐지 방식

Spring Modulith는 기본적으로 Spring Boot 애플리케이션의 메인 패키지를 기준으로 모듈을 탐지합니다.

예를 들어 다음과 같은 애플리케이션이 있다고 가정하겠습니다.

```java
package com.woowa.delivery;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class DeliveryApplication {

    public static void main(String[] args) {

        SpringApplication.run(
                DeliveryApplication.class,
                args
        );
    }
}
```

메인 패키지는 다음과 같습니다.

```text
com.woowa.delivery
```

그리고 프로젝트 구조가 다음과 같다고 가정하겠습니다.

```text
com.woowa.delivery
│
├── DeliveryApplication.java
│
├── member
│   ├── Member.java
│   ├── MemberService.java
│   └── MemberRepository.java
│
├── store
│   ├── Store.java
│   └── StoreService.java
│
├── order
│   ├── Order.java
│   └── OrderService.java
│
└── payment
    ├── Payment.java
    └── PaymentService.java
```

Spring Modulith의 기본 탐지 전략에서는 메인 패키지 바로 아래에 있는 패키지들을 애플리케이션 모듈로 취급합니다.

따라서 다음과 같은 모듈이 만들어집니다.

```text
Member Module

Store Module

Order Module

Payment Module
```

중요한 점은 모듈이 반드시 별도의 Gradle 프로젝트나 JAR 파일이어야 하는 것은 아니라는 사실입니다.

하나의 Gradle 프로젝트 안에서도 패키지 구조를 이용해 모듈을 정의할 수 있습니다.

물론 필요에 따라 Gradle 멀티 모듈 구조와 Spring Modulith를 함께 사용할 수도 있습니다.

하지만 둘은 서로 다른 개념입니다.

| 구분 | Spring Modulith | Gradle Multi-Module |
|---|---|---|
| 주요 목적 | 애플리케이션의 논리적 모듈 구조 관리 | 빌드 단위 분리 |
| 기본 단위 | Java 패키지 기반 모듈 | Gradle 프로젝트 |
| 의존성 검증 | Spring Modulith의 아키텍처 규칙 | Gradle 프로젝트 의존성 및 Java 컴파일 규칙 |
| 배포 | 일반적으로 하나의 애플리케이션 | 구성에 따라 여러 산출물 가능 |
| 활용 목적 | 도메인 경계와 의존성 관리 | 빌드 구조와 코드 분리 |

따라서 Spring Modulith를 도입하기 위해 반드시 Gradle 멀티 모듈 구조로 변경할 필요는 없습니다.

---

### Spring Modulith의 세 가지 모듈 관리 방식

Spring Modulith에서는 모듈 경계를 다양한 방식으로 표현할 수 있습니다.

여기서는 다음 세 가지를 중심으로 살펴보겠습니다.

1. Simple Application Modules
2. Named Interfaces
3. Explicit Application Module Dependencies

세 가지는 서로 독립적인 아키텍처 유형이라기보다 모듈의 구조와 공개 범위, 허용 의존성을 점진적으로 명확하게 만드는 방법으로 이해할 수 있습니다.

```mermaid
flowchart TD
    A["Simple Application Modules"]

    A --> B["Named Interfaces"]

    B --> C["Explicit Application Module Dependencies"]

    A1["패키지와 Java 접근 제어자 활용"]
    B1["외부 공개 API 명시"]
    C1["허용되는 모듈 의존성 선언"]

    A --- A1
    B --- B1
    C --- C1
```

각 방법을 차례대로 살펴보겠습니다.

---

### Simple Application Modules

#### 1. Simple Application Module이란?

Spring Modulith의 기본적인 모듈 구성을 이해하기 위한 가장 간단한 형태입니다.

예를 들어 다음과 같이 각 도메인이 하나의 패키지로 구성되어 있다고 가정하겠습니다.

```text
com.woowa.delivery
│
├── member
│   ├── Member.java
│   ├── MemberService.java
│   └── MemberRepository.java
│
├── store
│   ├── Store.java
│   └── StoreService.java
│
└── order
    ├── Order.java
    └── OrderService.java
```

이 구조에서는 도메인별로 별도의 하위 패키지를 만들지 않았습니다.

각 모듈의 기본 패키지에 클래스들이 존재합니다.

이때 Java 접근 제어자를 활용해 외부에서 사용할 수 있는 클래스를 제한할 수 있습니다.

#### 2. Java 접근 제어자를 활용한 의존성 관리

Java에서는 다음과 같은 접근 제어자를 제공합니다.

| 접근 제어자 | 접근 범위 |
|---|---|
| `private` | 선언한 클래스 내부 |
| package-private | 동일한 Java 패키지 |
| `protected` | 동일 패키지 및 조건에 맞는 하위 클래스 |
| `public` | 접근 가능한 모든 위치 |

여기서 중요한 것은 package-private입니다.

클래스나 메서드에 별도의 접근 제어자를 선언하지 않으면 package-private으로 취급됩니다.

예를 들어 다음 Repository를 생각해 보겠습니다.

```java
package com.woowa.delivery.member;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Repository;

@Repository
class MemberRepository {

    private static final Map<Long, Member> MEMBERS =
            new HashMap<>();

    Optional<Member> findById(Long id) {

        return Optional.ofNullable(
                MEMBERS.get(id)
        );
    }
}
```

여기서 `MemberRepository`는 `public`이 아닙니다.

따라서 다른 Java 패키지에서 직접 접근할 수 없습니다.

예를 들어 `order` 패키지에서 다음과 같이 사용하려고 하면 Java 컴파일러가 접근을 허용하지 않습니다.

```java
package com.woowa.delivery.order;

// 다른 패키지의 package-private 클래스
// import com.woowa.delivery.member.MemberRepository;
```

이처럼 Java 접근 제어자만으로도 어느 정도 의존성 경계를 관리할 수 있습니다.

#### 3. Simple Application Module의 장점

가장 큰 장점은 구조가 단순하다는 점입니다.

별도의 애노테이션이나 복잡한 패키지 구조 없이 Java의 기본 기능으로 접근 범위를 제한할 수 있습니다.

```text
member
    |
    |---- public MemberService
    |
    |---- package-private MemberRepository
```

다른 도메인은 공개된 `MemberService`를 사용할 수 있습니다.

반면 `MemberRepository`는 동일한 패키지 내부에서만 사용할 수 있습니다.

#### 4. Simple Application Module의 한계

하지만 서비스 규모가 커지면 문제가 발생할 수 있습니다.

예를 들어 회원 도메인에 다음과 같은 구성요소가 추가된다고 가정하겠습니다.

```text
member
│
├── Member.java
├── MemberService.java
├── MemberRepository.java
├── MemberValidator.java
├── MemberEventHandler.java
├── MemberMapper.java
├── MemberController.java
├── MemberPolicy.java
└── MemberHistoryService.java
```

모든 클래스가 하나의 패키지에 존재합니다.

이 경우 클래스의 수가 많아질수록 구조를 파악하기 어려워질 수 있습니다.

이를 해결하기 위해 다음과 같이 하위 패키지로 나누고 싶어질 수 있습니다.

```text
member
│
├── api
│
├── domain
│
├── repository
│
└── internal
```

하지만 Java에서 하위 패키지는 상위 패키지와 동일한 패키지가 아닙니다.

예를 들어 다음 두 패키지는 서로 다른 패키지입니다.

```text
com.woowa.delivery.member
```

```text
com.woowa.delivery.member.internal
```

따라서 package-private으로 선언한 클래스는 다른 하위 패키지에서 자유롭게 사용할 수 없습니다.

이러한 문제를 해결하기 위해 무분별하게 `public`을 사용하면 외부 모듈에서도 내부 구현에 접근할 수 있게 됩니다.

바로 이 지점에서 Spring Modulith의 Named Interfaces를 활용할 수 있습니다.

---

### Named Interfaces

#### 1. Named Interface란?

Named Interface는 모듈 외부에 공개할 API를 명시적으로 정의하는 기능입니다.

Spring Modulith에서는 기본적으로 모듈의 루트 패키지가 외부에 공개되는 API 영역으로 간주됩니다.

반면 하위 패키지의 구성요소는 기본적으로 내부 구현으로 취급됩니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
com.woowa.delivery
│
├── DeliveryApplication.java
│
└── member
    │
    ├── api
    │   ├── Member.java
    │   └── MemberService.java
    │
    └── internal
        ├── DefaultMemberService.java
        └── MemberRepository.java
```

회원 도메인을 `api`와 `internal`로 구분했습니다.

각각의 역할은 다음과 같습니다.

| 패키지 | 역할 |
|---|---|
| `member.api` | 다른 모듈에 공개할 기능 |
| `member.internal` | 회원 모듈 내부에서 사용하는 구현 |

그런데 Spring Modulith는 기본적으로 모듈의 루트 패키지만 외부 API로 취급합니다.

따라서 단순히 `api`라는 이름의 하위 패키지를 만들었다고 해서 자동으로 공개 API가 되는 것은 아닙니다.

이를 명시적으로 공개하기 위해 `@NamedInterface`를 사용합니다.

#### 2. package-info.java란?

Java에서는 `package-info.java` 파일을 이용해 패키지 수준의 정보와 애노테이션을 선언할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Deprecated
package com.example.sample;
```

실제 패키지 애노테이션은 해당 위치에 적용할 수 있도록 정의된 애노테이션이어야 합니다.

`package-info.java`는 Java 5부터 제공되는 패키지 정보 선언 방식입니다.

Spring Modulith에서는 이 파일을 이용해 모듈의 공개 API와 의존성 규칙을 정의할 수 있습니다.

중요한 것은 `package-info.java`와 `module-info.java`를 구분하는 것입니다.

| 파일 | 역할 |
|---|---|
| `package-info.java` | 패키지 수준의 정보와 애노테이션 정의 |
| `module-info.java` | Java Platform Module System의 모듈 선언 |

Spring Modulith에서 사용하는 `@NamedInterface`와 `@ApplicationModule`은 일반적으로 `package-info.java`에 선언할 수 있습니다.

#### 3. @NamedInterface 사용하기

`member.api` 패키지를 다른 모듈에 공개한다고 가정하겠습니다.

다음 파일을 생성합니다.

**파일 위치**

```text
src/main/java/com/woowa/delivery/member/api/package-info.java
```

**package-info.java**

```java
@NamedInterface("api")
package com.woowa.delivery.member.api;

import org.springframework.modulith.NamedInterface;
```

이 설정은 다음 의미를 가집니다.

> Member 모듈의 `api` 패키지를 외부 모듈에서 사용할 수 있는 Named Interface로 선언한다.

여기서 `"api"`는 공개 인터페이스의 이름입니다.

반드시 `api`라는 이름을 사용해야 하는 것은 아닙니다.

예를 들어 다음처럼 여러 공개 영역을 정의할 수도 있습니다.

```text
member
│
├── query
│
├── command
│
└── internal
```

이 경우 `query`와 `command`를 각각 Named Interface로 정의할 수 있습니다.

하지만 처음부터 지나치게 많은 공개 영역을 만드는 것은 오히려 복잡성을 증가시킬 수 있습니다.

따라서 실제로 외부 모듈에 공개할 계약을 기준으로 구분하는 것이 좋습니다.

---

### Named Interface를 이용한 실제 코드

회원 모듈의 공개 API를 작성해 보겠습니다.

#### 1. 공개 모델 정의

**Member.java**

```java
package com.woowa.delivery.member.api;

public record Member(
        Long id,
        String name
) {
}
```

`Member`는 회원 정보를 표현하는 간단한 모델입니다.

#### 2. 공개 서비스 정의

**MemberService.java**

```java
package com.woowa.delivery.member.api;

public interface MemberService {

    Member findById(Long memberId);
}
```

다른 모듈에서는 이 인터페이스를 통해 회원 정보를 조회할 수 있습니다.

#### 3. 내부 구현 작성

**DefaultMemberService.java**

```java
package com.woowa.delivery.member.internal;

import com.woowa.delivery.member.api.Member;
import com.woowa.delivery.member.api.MemberService;

import org.springframework.stereotype.Service;

@Service
class DefaultMemberService implements MemberService {

    private final MemberRepository memberRepository;

    DefaultMemberService(
            MemberRepository memberRepository
    ) {
        this.memberRepository = memberRepository;
    }

    @Override
    public Member findById(Long memberId) {

        return memberRepository.findById(memberId);
    }
}
```

위 예제는 `MemberRepository.findById()`가 `Member`를 반환하도록 정의된 내부 저장소를 전제로 합니다.

여기서 중요한 부분은 다음과 같습니다.

```java
class DefaultMemberService implements MemberService
```

구현 클래스는 package-private입니다.

따라서 다른 Java 패키지에서는 직접 접근할 수 없습니다.

하지만 공개 인터페이스인 `MemberService`를 통해 기능을 사용할 수 있습니다.

#### 4. 다른 모듈에서 공개 API 사용

주문 모듈에서 회원 정보를 조회한다고 가정하겠습니다.

```java
package com.woowa.delivery.order.internal;

import com.woowa.delivery.member.api.Member;
import com.woowa.delivery.member.api.MemberService;

import org.springframework.stereotype.Service;

@Service
public class DefaultOrderService {

    private final MemberService memberService;

    public DefaultOrderService(
            MemberService memberService
    ) {
        this.memberService = memberService;
    }

    public void placeOrder(Long memberId) {

        Member member = memberService.findById(memberId);

        System.out.println(
                "주문 회원: " + member.name()
        );
    }
}
```

주문 모듈은 회원 모듈의 내부 구현을 알 필요가 없습니다.

다음 공개 인터페이스에만 의존합니다.

```java
private final MemberService memberService;
```

이 구조의 핵심은 다음과 같습니다.

```mermaid
flowchart LR
    O["Order Module"]

    subgraph MEMBER["Member Module"]
        API["Member API"]
        INTERNAL["Internal Implementation"]
        REPO["MemberRepository"]
    end

    O --> API

    API -.-> INTERNAL

    INTERNAL --> REPO
```

주문 모듈이 실제로 의존하는 대상은 회원 모듈의 공개 API입니다.

회원 모듈 내부에서 어떤 Repository를 사용하는지는 알 필요가 없습니다.

---

### Named Interface가 Java 접근 제어자를 대체할까?

여기서 반드시 이해해야 할 점이 있습니다.

`@NamedInterface`는 Java의 접근 제어자를 직접 변경하지 않습니다.

예를 들어 다음 클래스가 있다고 가정하겠습니다.

```java
package com.woowa.delivery.member.internal;

public class MemberRepository {

    // 내부 구현
}
```

이 클래스는 `public`입니다.

따라서 Java 컴파일러 관점에서는 다른 패키지에서 import할 수 있습니다.

하지만 Spring Modulith에서는 `member.internal`이 외부에 공개된 API가 아닙니다.

따라서 다른 모듈이 해당 클래스를 참조하면 구조 검증 과정에서 위반으로 판단할 수 있습니다.

즉, 다음 두 가지를 구분해야 합니다.

**Java 접근 제어자**

> Java 언어 수준에서 접근할 수 있는가?

**Spring Modulith의 모듈 경계**

> 아키텍처에서 허용한 의존성인가?

Spring Modulith를 사용하는 가장 중요한 이유 중 하나는 Java 접근 제어자만으로 표현하기 어려운 아키텍처 규칙을 검증할 수 있다는 점입니다.

---

### Explicit Application Module Dependencies

#### 1. 명시적 모듈 의존성이란?

Named Interface를 통해 특정 모듈이 외부에 공개할 API를 정의했습니다.

하지만 아직 문제가 남아 있습니다.

어떤 모듈이 해당 API를 사용할 수 있는지 제한하지 않았다면 다른 모듈에서도 공개 API에 의존할 수 있습니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
Member Module
    |
    └── API
```

회원 모듈의 API가 공개되어 있다면 여러 모듈에서 접근할 수 있습니다.

하지만 모든 모듈이 회원 모듈에 의존해야 하는 것은 아닙니다.

예를 들어 결제 모듈은 회원 API만 사용하도록 제한하고 싶을 수 있습니다.

이때 사용하는 기능이 Explicit Application Module Dependencies입니다.

#### 2. @ApplicationModule 사용하기

결제 모듈에서 회원 모듈의 `api` Named Interface에만 의존하도록 설정해 보겠습니다.

**파일 위치**

```text
src/main/java/com/woowa/delivery/payment/package-info.java
```

**package-info.java**

```java
@ApplicationModule(
        allowedDependencies = "member :: api"
)
package com.woowa.delivery.payment;

import org.springframework.modulith.ApplicationModule;
```

이 설정에서 가장 중요한 부분은 다음과 같습니다.

```java
allowedDependencies = "member :: api"
```

이를 해석하면 다음과 같습니다.

```text
member

의존 대상 모듈
```

```text
::

모듈과 Named Interface 구분
```

```text
api

접근을 허용할 공개 인터페이스
```

즉, Payment 모듈은 Member 모듈의 `api` Named Interface에 의존할 수 있습니다.

반면 Member 모듈의 내부 구현이나 다른 애플리케이션 모듈에 대한 의존성은 허용하지 않습니다.

단, 이 제약은 Spring Modulith가 인식하는 애플리케이션 모듈 간 의존성을 대상으로 합니다.

Java 표준 라이브러리나 Spring Framework처럼 애플리케이션 모듈로 탐지되지 않는 외부 라이브러리 의존성까지 모두 금지한다는 의미는 아닙니다.

#### 3. 허용되는 의존성

다음 코드는 허용할 수 있습니다.

```java
package com.woowa.delivery.payment.internal;

import com.woowa.delivery.member.api.MemberService;

public class PaymentService {

    private final MemberService memberService;

    public PaymentService(
            MemberService memberService
    ) {
        this.memberService = memberService;
    }
}
```

`MemberService`가 `member.api` 패키지에 존재하기 때문입니다.

#### 4. 허용되지 않는 의존성

다음 코드를 생각해 보겠습니다.

```java
package com.woowa.delivery.payment.internal;

import com.woowa.delivery.member.internal.MemberRepository;

public class PaymentService {

    private final MemberRepository memberRepository;

    public PaymentService(
            MemberRepository memberRepository
    ) {
        this.memberRepository = memberRepository;
    }
}
```

여기서는 `MemberRepository`가 `public`이라고 가정하겠습니다.

Java 컴파일러에서는 접근할 수 있지만 Spring Modulith의 아키텍처 규칙에서는 허용되지 않습니다.

왜냐하면 Payment 모듈이 접근할 수 있는 대상은 다음과 같이 선언했기 때문입니다.

```java
allowedDependencies = "member :: api"
```

따라서 `member.internal` 패키지에 대한 의존성은 구조 검증에 실패할 수 있습니다.

---

### @NamedInterface와 @ApplicationModule의 차이

두 애노테이션은 비슷해 보일 수 있지만 역할이 다릅니다.

| 구분 | `@NamedInterface` | `@ApplicationModule` |
|---|---|---|
| 핵심 목적 | 외부에 공개할 API 정의 | 모듈의 속성과 허용 의존성 선언 |
| 선언 위치 | 공개할 패키지 | 모듈의 루트 패키지 |
| 주요 속성 | 공개 인터페이스 이름 | `allowedDependencies` 등 |
| 주요 질문 | 무엇을 외부에 공개할 것인가? | 어디에 의존할 수 있는가? |

예를 들어 다음과 같습니다.

**Member 모듈**

```java
@NamedInterface("api")
package com.woowa.delivery.member.api;

import org.springframework.modulith.NamedInterface;
```

**Payment 모듈**

```java
@ApplicationModule(
        allowedDependencies = "member :: api"
)
package com.woowa.delivery.payment;

import org.springframework.modulith.ApplicationModule;
```

이 두 설정을 조합하면 다음과 같은 관계가 됩니다.

```mermaid
flowchart LR
    P["Payment Module"]

    subgraph M["Member Module"]
        API["Named Interface: api"]
        INTERNAL["Internal Implementation"]
    end

    P -->|"허용"| API
    P -.->|"허용되지 않음"| INTERNAL
```

이렇게 모듈이 제공하는 기능과 사용하는 기능을 각각 구분할 수 있습니다.

---

### Spring Modulith 의존성 설정하기

이제 실제 Spring Boot 프로젝트에 Spring Modulith를 추가하는 방법을 살펴보겠습니다.

여기서는 **Spring Boot 4.2.0과 Spring Modulith 2.2.0**을 기준으로 작성하겠습니다.

2026년 11월 19일 공개된 Spring Modulith 2.2는 Spring Boot 4.2 및 Spring Framework 7.1을 기반으로 빌드되는 버전입니다.

기존 Spring Boot 3.x 프로젝트라면 Spring Modulith 1.x 계열의 호환 버전을 검토해야 하며, Spring Boot와 Spring Modulith의 버전을 임의로 혼합하지 않는 것이 좋습니다.

#### build.gradle

다음은 Spring Modulith의 구조 검증을 위한 기본적인 의존성 구성 예시입니다.

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.0'
    id 'io.spring.dependency-management' version '1.1.7'
}

group = 'com.woowa'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencyManagement {
    imports {
        mavenBom 'org.springframework.modulith:spring-modulith-bom:2.2.0'
    }
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'

    implementation 'org.springframework.modulith:spring-modulith-starter-core'

    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'

    testImplementation 'org.springframework.modulith:spring-modulith-starter-test'

    testImplementation 'com.tngtech.archunit:archunit-junit5'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

여기서 중요한 의존성은 다음 두 가지입니다.

```gradle
implementation 'org.springframework.modulith:spring-modulith-starter-core'
```

```gradle
testImplementation 'org.springframework.modulith:spring-modulith-starter-test'
```

`spring-modulith-starter-core`는 Spring Modulith의 핵심 기능을 사용하기 위한 Starter입니다.

`spring-modulith-starter-test`는 Spring Modulith의 테스트 관련 기능을 지원합니다.

또한 `archunit-junit5`는 뒤에서 설명할 ArchUnit 테스트를 직접 작성하기 위해 추가했습니다.

Spring Modulith는 내부적으로 ArchUnit을 활용하지만, 직접 ArchUnit 테스트를 작성하려면 테스트 의존성을 명시적으로 관리하는 편이 좋습니다.

이 예제는 버전과 구성을 설명하기 위한 예시이며, 실제 프로젝트에서는 기존 Spring Boot 플러그인과 의존성 관리 설정을 먼저 확인해야 합니다.

#### Gradle 의존성 다운로드

Gradle 프로젝트에서 다음 명령을 실행할 수 있습니다.

```bash
./gradlew dependencies --configuration testRuntimeClasspath
```

이 명령은 테스트 실행 시 사용하는 의존성 목록을 출력합니다.

출력 결과에서 Spring Modulith와 ArchUnit 관련 라이브러리가 포함되어 있는지 확인할 수 있습니다.

Windows PowerShell에서는 다음과 같이 실행합니다.

```powershell
.\gradlew.bat dependencies --configuration testRuntimeClasspath
```

---

### ApplicationModules란?

이제 Spring Modulith에서 핵심 역할을 수행하는 `ApplicationModules`를 살펴보겠습니다.

`ApplicationModules`는 애플리케이션의 모듈 구조를 분석하고 관리하는 객체입니다.

예를 들어 다음과 같이 생성할 수 있습니다.

```java
ApplicationModules modules =
        ApplicationModules.of(DeliveryApplication.class);
```

이 코드에서 `DeliveryApplication.class`는 Spring Boot 애플리케이션의 시작 클래스입니다.

Spring Modulith는 이 클래스를 기준으로 애플리케이션의 패키지 구조를 분석합니다.

그 결과 다음과 같은 모듈 정보를 구성할 수 있습니다.

```text
ApplicationModules
    |
    |---- Member
    |
    |---- Store
    |
    |---- Order
    |
    |---- Payment
```

이 객체는 단순히 모듈 이름 목록만 관리하는 것이 아닙니다.

각 모듈에 속한 구성요소와 모듈 간 의존성 등의 정보를 분석할 수 있습니다.

이를 통해 다음과 같은 작업을 수행할 수 있습니다.

- 모듈 구조 검증
- 모듈 의존성 확인
- 모듈 정보 조회
- 아키텍처 문서 생성

---

### ApplicationModules.verify()로 구조 검증하기

#### 1. 구조 검증 테스트 작성

Spring Modulith에서는 다음과 같이 단순한 테스트를 작성할 수 있습니다.

```java
package com.woowa.delivery;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModularityTests {

    @Test
    void verifyModularStructure() {

        ApplicationModules.of(DeliveryApplication.class)
                .verify();
    }
}
```

이 테스트에는 `@SpringBootTest`가 필요하지 않습니다.

일반적인 모듈 구조 검증은 클래스와 패키지 의존성을 분석하는 방식으로 수행할 수 있기 때문입니다.

따라서 데이터베이스나 외부 API가 실제로 실행 중이지 않아도 구조 검증을 수행할 수 있습니다.

#### 2. verify()는 무엇을 검사할까?

대표적으로 다음 세 가지 규칙을 검사합니다.

| 검증 항목 | 설명 |
|---|---|
| 순환 의존성 | 모듈 간 의존성 그래프에 순환이 존재하는가? |
| 공개 API 위반 | 다른 모듈의 내부 구현에 접근하는가? |
| 허용 의존성 위반 | `allowedDependencies`에 없는 모듈에 의존하는가? |

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
package com.woowa.delivery.payment.internal;

import com.woowa.delivery.member.internal.MemberRepository;

public class PaymentService {

    private final MemberRepository memberRepository;

    public PaymentService(
            MemberRepository memberRepository
    ) {
        this.memberRepository = memberRepository;
    }
}
```

그리고 Payment 모듈에는 다음 규칙이 선언되어 있습니다.

```java
@ApplicationModule(
        allowedDependencies = "member :: api"
)
package com.woowa.delivery.payment;

import org.springframework.modulith.ApplicationModule;
```

이 상태에서 구조 검증을 실행합니다.

```bash
./gradlew test --tests "*ModularityTests"
```

테스트가 정상적으로 검증 규칙을 확인하면 `member.internal`에 대한 의존성 위반이 발견될 수 있습니다.

이때 `verify()`는 위반 사항이 존재하면 예외를 발생시켜 테스트를 실패시킵니다.

중요한 점은 다음과 같습니다.

**애플리케이션 코드가 컴파일되는 것과 아키텍처 검증을 통과하는 것은 다른 문제입니다.**

Java 컴파일러는 접근 제어자를 기준으로 코드의 유효성을 검사합니다.

반면 Spring Modulith는 코드가 설계된 모듈 경계를 준수하는지 검사합니다.

따라서 기존 컴파일 및 단위 테스트가 통과했더라도 Spring Modulith 구조 검증이 실패할 수 있습니다.

---

### ArchUnit이란?

Spring Modulith의 내부 동작을 이해하려면 ArchUnit을 알아야 합니다.

ArchUnit은 Java 애플리케이션의 아키텍처 규칙을 코드로 작성하고 검증할 수 있도록 지원하는 라이브러리입니다.

예를 들어 다음과 같은 규칙을 생각해 보겠습니다.

> Controller는 Repository에 직접 의존하면 안 된다.

이 규칙을 문서로 작성할 수도 있습니다.

하지만 문서로만 관리하면 개발자가 규칙을 위반하더라도 자동으로 발견되지 않을 수 있습니다.

ArchUnit에서는 이러한 규칙을 테스트 코드로 정의할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Test
void controllersShouldNotAccessRepositories() {

    JavaClasses classes = new ClassFileImporter()
            .importPackages("com.woowa.delivery");

    ArchRule rule = noClasses()
            .that()
            .resideInAPackage("..controller..")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("..repository..");

    rule.check(classes);
}
```

위 예제는 `ArchRuleDefinition.noClasses()`를 정적 import했다고 가정합니다.

핵심 부분을 살펴보겠습니다.

```java
noClasses()
```

조건에 해당하는 클래스가 존재해서는 안 된다는 규칙을 정의합니다.

```java
.that()
.resideInAPackage("..controller..")
```

Controller 패키지에 속한 클래스를 검사 대상으로 지정합니다.

```java
.should()
.dependOnClassesThat()
.resideInAPackage("..repository..")
```

Repository 패키지에 속한 클래스에 의존해서는 안 된다는 규칙을 정의합니다.

마지막으로 다음 코드를 실행합니다.

```java
rule.check(classes);
```

이 과정에서 규칙 위반이 발견되면 테스트를 실패시킬 수 있습니다.

즉, ArchUnit은 아키텍처 규칙을 실행 가능한 테스트로 만드는 도구입니다.

---

### ArchUnit으로 모듈의 internal 패키지 접근 제한하기

이제 조금 더 구체적인 예제를 살펴보겠습니다.

다음 규칙을 구현한다고 가정하겠습니다.

> 어떤 모듈도 다른 모듈의 internal 패키지에 의존해서는 안 된다.

대상 모듈은 다음과 같습니다.

```text
member

store

order

payment
```

이를 직접 ArchUnit으로 구현하면 다음과 같이 작성할 수 있습니다.

```java
package com.woowa.delivery;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchRule;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

class ArchitectureTests {

    @Test
    void modulesMustNotDependOnInternalsOfOtherModules() {

        JavaClasses classes = new ClassFileImporter()
                .withImportOption(
                        ImportOption.Predefined.DO_NOT_INCLUDE_TESTS
                )
                .importPackages("com.woowa.delivery");

        List<String> modules = List.of(
                "member",
                "store",
                "order",
                "payment"
        );

        for (String module : modules) {

            ArchRule rule = noClasses()
                    .that()
                    .resideOutsideOfPackage(
                            "com.woowa.delivery." + module + ".."
                    )
                    .should()
                    .dependOnClassesThat()
                    .resideInAPackage(
                            "com.woowa.delivery."
                                    + module
                                    + ".internal.."
                    )
                    .because(
                            module
                                    + " 모듈의 internal은 외부에 공개되지 않습니다."
                    );

            rule.check(classes);
        }
    }
}
```

이 코드를 단계별로 살펴보겠습니다.

#### 1. JavaClasses 가져오기

```java
JavaClasses classes = new ClassFileImporter()
        .withImportOption(
                ImportOption.Predefined.DO_NOT_INCLUDE_TESTS
        )
        .importPackages("com.woowa.delivery");
```

`ClassFileImporter`는 분석 대상 Java 클래스들을 불러옵니다.

여기서는 다음 패키지 아래의 클래스들을 분석 대상으로 지정했습니다.

```text
com.woowa.delivery
```

`DO_NOT_INCLUDE_TESTS`는 테스트 클래스를 분석 대상에서 제외하는 데 사용합니다.

따라서 운영 코드의 아키텍처 구조를 검증할 수 있습니다.

#### 2. 검사 대상 모듈 정의

```java
List<String> modules = List.of(
        "member",
        "store",
        "order",
        "payment"
);
```

검사할 모듈을 직접 나열했습니다.

여기서 한 가지 관리 문제가 발생합니다.

새로운 모듈이 추가되면 이 목록도 수정해야 합니다.

예를 들어 `delivery` 모듈이 추가되었다면 다음과 같이 변경해야 합니다.

```java
List<String> modules = List.of(
        "member",
        "store",
        "order",
        "payment",
        "delivery"
);
```

즉, 모듈 목록을 수동으로 관리해야 합니다.

#### 3. 다른 모듈의 클래스 선택

```java
noClasses()
        .that()
        .resideOutsideOfPackage(
                "com.woowa.delivery." + module + ".."
        )
```

현재 검사 중인 모듈 밖에 존재하는 클래스를 선택합니다.

예를 들어 `module`이 `member`라면 다음 패키지 바깥에 있는 클래스가 대상입니다.

```text
com.woowa.delivery.member..
```

#### 4. internal 패키지 의존성 금지

```java
.should()
.dependOnClassesThat()
.resideInAPackage(
        "com.woowa.delivery."
                + module
                + ".internal.."
)
```

현재 모듈의 `internal` 패키지에 의존해서는 안 된다는 규칙을 정의합니다.

예를 들어 `member` 모듈이라면 다음과 같습니다.

```text
com.woowa.delivery.member.internal..
```

따라서 `payment`나 `order`에서 `member.internal`에 의존하는 코드를 발견하면 규칙 위반으로 판단할 수 있습니다.

#### 5. 규칙 실행

```java
rule.check(classes);
```

정의한 아키텍처 규칙을 실제 클래스 정보에 적용합니다.

이렇게 하면 다른 모듈의 내부 구현에 접근하는 코드를 발견할 수 있습니다.

---

### ArchUnit만으로도 충분하지 않을까?

지금까지 살펴본 것처럼 ArchUnit만으로도 모듈 간 의존성을 검증할 수 있습니다.

그렇다면 Spring Modulith를 사용할 이유는 무엇일까요?

핵심은 아키텍처 규칙을 얼마나 쉽게 정의하고 유지할 수 있는지입니다.

ArchUnit으로 직접 구현하면 다음 요소를 관리해야 할 수 있습니다.

- 어떤 패키지가 모듈인지 정의
- 어떤 패키지가 공개 API인지 정의
- 어떤 패키지가 내부 구현인지 정의
- 어떤 모듈에 의존할 수 있는지 정의
- 순환 의존성을 검증할 규칙 작성
- 프로젝트 구조 변경 시 규칙 수정

예를 들어 새로운 도메인을 추가하면 ArchUnit 테스트의 모듈 목록이나 패키지 규칙을 수정해야 할 수 있습니다.

반면 Spring Modulith는 패키지 구조와 애노테이션을 기반으로 애플리케이션 모듈을 탐지합니다.

또한 모듈 간 의존성 검증을 위한 기본 규칙을 제공합니다.

따라서 다음과 같은 간단한 코드로 구조 검증을 수행할 수 있습니다.

```java
ApplicationModules.of(DeliveryApplication.class)
        .verify();
```

물론 Spring Modulith가 모든 사용자 정의 ArchUnit 규칙을 완전히 대체하는 것은 아닙니다.

애플리케이션 고유의 복잡한 아키텍처 제약이 있다면 ArchUnit을 직접 사용하는 것이 적절할 수 있습니다.

두 기술은 다음과 같이 구분할 수 있습니다.

| 구분 | ArchUnit | Spring Modulith |
|---|---|---|
| 주요 목적 | Java 아키텍처 규칙 검증 | Spring 애플리케이션의 모듈 구조 관리 |
| 규칙 작성 | 개발자가 직접 정의 | 기본 모듈 규칙 제공 |
| 모듈 탐지 | 직접 규칙 구성 가능 | 패키지 구조 기반 탐지 지원 |
| 공개 API 정의 | 사용자 정의 규칙 필요 | `@NamedInterface` |
| 허용 의존성 | 사용자 정의 규칙 필요 | `@ApplicationModule` |
| 순환 의존성 | 규칙 작성 가능 | 기본 검증 제공 |
| 활용 범위 | 일반 Java 애플리케이션 | Spring Boot 기반 애플리케이션 |

즉, ArchUnit은 아키텍처 규칙을 검증하기 위한 범용 도구입니다.

Spring Modulith는 이러한 기술을 활용하면서 Spring Boot 애플리케이션의 모듈 구조를 관리하는 데 필요한 추상화를 제공합니다.

---

### Spring Modulith의 내부 동작 원리

이제 Spring Modulith가 내부적으로 어떻게 동작하는지 살펴보겠습니다.

핵심은 `ApplicationModules`입니다.

전체 과정을 단순화하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Boot Application Class"]

    A --> B["ArchUnit 기반 클래스 정보 분석"]

    B --> C["Application Module 탐지"]

    C --> D["ApplicationModule 객체 구성"]

    D --> E["ApplicationModules 생성"]

    E --> F["verify() 실행"]

    F --> G["순환 의존성 검사"]

    F --> H["추가 아키텍처 규칙 검사"]

    F --> I["모듈 경계 및 허용 의존성 검사"]

    G --> J["위반 사항 수집"]
    H --> J
    I --> J

    J --> K{"위반 사항 존재?"}

    K -->|"없음"| L["검증 성공"]
    K -->|"있음"| M["검증 실패"]
```

각 단계를 살펴보겠습니다.

---

### 1. ArchUnit으로 클래스 정보 분석

Spring Modulith는 애플리케이션의 클래스 정보를 분석하기 위해 ArchUnit을 활용합니다.

ArchUnit에서 사용하는 핵심 객체 중 하나가 `JavaClasses`입니다.

예를 들어 다음과 같이 생성할 수 있습니다.

```java
JavaClasses classes = new ClassFileImporter()
        .importPackages("com.woowa.delivery");
```

`JavaClasses`는 분석 대상 Java 클래스들의 정보를 표현합니다.

ArchUnit을 이용하면 다음과 같은 정보를 확인할 수 있습니다.

| 정보 | 예시 |
|---|---|
| 클래스 이름 | `OrderService` |
| 패키지 | `com.woowa.delivery.order` |
| 상속 관계 | 상위 클래스 |
| 구현 인터페이스 | `OrderService` |
| 필드 타입 | `MemberService` |
| 메서드 호출 관계 | 다른 클래스의 메서드 참조 |
| 애노테이션 | `@Service`, `@Repository` |
| 클래스 의존성 | 어떤 타입에 의존하는가 |

이러한 정보를 이용해 모듈 간 의존성을 분석할 수 있습니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
@Service
@RequiredArgsConstructor
public class OrderService {

    private final MemberService memberService;
}
```

ArchUnit은 클래스 정보를 분석하면서 `OrderService`가 `MemberService` 타입에 의존한다는 사실을 파악할 수 있습니다.

이후 Spring Modulith는 각 클래스가 어느 모듈에 속하는지 확인하고 모듈 간 의존성 관계를 구성할 수 있습니다.

---

### 2. Application Module 탐지

다음으로 Spring Modulith는 패키지 구조를 기준으로 애플리케이션 모듈을 탐지합니다.

예를 들어 다음 구조입니다.

```text
com.woowa.delivery
│
├── member
│
├── store
│
├── order
│
└── payment
```

기본 탐지 전략에서는 다음 네 개의 모듈을 발견할 수 있습니다.

```text
member

store

order

payment
```

그리고 각 모듈에 속한 클래스와 패키지 정보를 연결합니다.

---

### 3. ApplicationModule 객체 구성

탐지한 모듈은 `ApplicationModule` 객체로 표현됩니다.

개념적으로 다음과 같습니다.

```text
ApplicationModules
    |
    |---- ApplicationModule(member)
    |
    |---- ApplicationModule(store)
    |
    |---- ApplicationModule(order)
    |
    |---- ApplicationModule(payment)
```

`ApplicationModule`에는 다음과 같은 정보가 포함될 수 있습니다.

- 모듈 식별자
- 모듈의 기본 패키지
- 모듈 내부 구성요소
- 외부에 공개하는 Named Interface
- 다른 모듈에 대한 의존성
- 허용된 의존성 규칙

이러한 정보가 모이면 애플리케이션 전체의 모듈 관계를 분석할 수 있습니다.

---

### 4. verify() 실행

이제 모듈 구조를 검증합니다.

```java
ApplicationModules.of(DeliveryApplication.class)
        .verify();
```

`verify()`는 단순히 모듈 목록을 확인하는 메서드가 아닙니다.

모듈 간 관계가 아키텍처 규칙을 준수하는지 검사합니다.

내부 구현은 Spring Modulith 버전에 따라 달라질 수 있지만, 검증 흐름을 개념적으로 표현하면 다음과 같습니다.

```java
public ApplicationModules verify() {

    Violations violations = detectViolations();

    violations.throwIfPresent();

    return this;
}
```

이 코드는 실제 내부 구현을 간략화한 의사 코드입니다.

핵심은 다음 두 작업입니다.

```java
detectViolations()
```

아키텍처 위반 사항을 탐지합니다.

```java
throwIfPresent()
```

위반 사항이 존재한다면 예외를 발생시킵니다.

실제 Spring Modulith에는 검증 옵션과 중복 검증을 관리하기 위한 로직도 포함되어 있습니다.

따라서 내부 구현을 단순히 위 코드와 완전히 동일하다고 이해해서는 안 됩니다.

---

### 5. 순환 의존성 검사

모듈 간 순환 의존성을 검사합니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```mermaid
flowchart LR
    A["Member"] --> B["Order"]
    B --> C["Payment"]
    C --> A
```

이 구조는 방향 그래프에서 순환이 존재합니다.

모듈 간 순환 의존성은 다음과 같은 문제를 만들 수 있습니다.

- 기능 변경의 영향 범위 증가
- 독립적인 테스트 어려움
- 모듈 간 책임 구분 어려움
- 변경 시 여러 모듈의 동시 수정 가능성 증가

Spring Modulith는 이러한 순환 관계를 발견하기 위한 검증을 수행합니다.

---

### 6. 추가 아키텍처 규칙 검사

Spring Modulith는 기본 모듈 규칙 외에도 추가적인 구조 검증을 적용할 수 있습니다.

예를 들어 특정 아키텍처 스타일을 유지하기 위한 규칙이 필요할 수 있습니다.

```text
Domain Layer

Application Layer

Infrastructure Layer
```

이 경우 다음과 같은 규칙을 정의할 수 있습니다.

> Domain Layer는 Infrastructure Layer에 의존해서는 안 된다.

이러한 규칙은 ArchUnit 등을 활용해 별도로 작성할 수 있습니다.

Spring Modulith는 추가 검증 기능을 통합할 수 있는 확장 지점을 제공합니다.

다만 모든 Layered Architecture 규칙이 기본 `verify()`만으로 자동 검사되는 것은 아닙니다.

기본 모듈 규칙과 사용자가 추가한 규칙을 구분해야 합니다.

---

### 7. 모듈 경계 위반 검사

Spring Modulith는 다른 모듈의 내부 구현에 접근하는지 확인합니다.

예를 들어 다음과 같은 구조입니다.

```text
Payment Module
    |
    v
Member Module
    |
    └── internal
          |
          └── MemberRepository
```

Payment 모듈이 `MemberRepository`를 직접 사용한다면 모듈 경계를 위반할 수 있습니다.

또한 `allowedDependencies`가 설정되어 있다면 허용하지 않은 다른 모듈에 의존하는지도 검사합니다.

이를 통해 모듈 간 구조를 일정하게 유지할 수 있습니다.

---

### 8. 위반 사항을 통합하여 결과 반환

Spring Modulith는 검증 과정에서 발견한 위반 사항을 수집합니다.

예를 들어 다음과 같은 문제들이 동시에 존재할 수 있습니다.

```text
순환 의존성

Order → Payment → Member → Order
```

```text
내부 패키지 접근

Payment → MemberRepository
```

```text
허용되지 않은 모듈 의존성

Payment → Delivery
```

이러한 위반 사항이 발견되면 구조 검증 결과에 반영됩니다.

`verify()`는 위반 사항이 존재하는 경우 예외를 발생시킬 수 있습니다.

따라서 CI/CD 과정에서 해당 테스트를 실행하면 아키텍처 규칙을 위반하는 코드가 배포 과정으로 넘어가는 것을 방지할 수 있습니다.

---

### detectViolations()와 verify()의 차이

Spring Modulith에서는 `verify()` 외에도 `detectViolations()`를 사용할 수 있습니다.

두 메서드의 차이를 이해하면 검증 결과를 더 세밀하게 처리할 수 있습니다.

#### verify()

```java
ApplicationModules.of(DeliveryApplication.class)
        .verify();
```

위반 사항이 존재하면 예외를 발생시키는 방식입니다.

일반적인 아키텍처 검증 테스트에 적합합니다.

#### detectViolations()

```java
var violations =
        ApplicationModules.of(DeliveryApplication.class)
                .detectViolations();
```

위반 사항을 객체로 반환합니다.

따라서 검증 결과를 추가로 처리할 수 있습니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
ApplicationModules.of(DeliveryApplication.class)
        .detectViolations()
        .throwIfPresent();
```

두 방식은 기본적으로 동일한 구조 검증을 활용할 수 있지만, 호출 방식과 결과 처리 방식에 차이가 있습니다.

| 메서드 | 목적 |
|---|---|
| `verify()` | 구조 검증 후 위반 시 예외 발생 |
| `detectViolations()` | 위반 사항을 반환하여 후속 처리 가능 |

또한 Spring Modulith 버전에 따라 검증 캐싱과 옵션 처리 방식이 다를 수 있으므로, 특정 내부 구현에 의존하기보다 공식 API를 사용하는 것이 좋습니다.

---

### 실무에서의 활용

Spring Modulith를 실제 서비스에 도입할 때는 단순히 라이브러리를 추가하는 것보다 어떤 문제를 해결하려는지 명확히 해야 합니다.

다음은 실무에서 고려할 수 있는 활용 방법입니다.

#### 1. 기존 모놀리식 프로젝트의 의존성부터 시각화하기

기존 프로젝트에 Spring Modulith를 도입한다면 처음부터 모든 패키지를 변경할 필요는 없습니다.

먼저 현재 도메인 간 의존성이 어떻게 구성되어 있는지 파악하는 것이 좋습니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
member

payment

order

notification

coupon
```

각 도메인의 서비스와 Repository가 어떻게 연결되어 있는지 확인해야 합니다.

그다음 의도된 의존성과 제거해야 할 의존성을 구분합니다.

이러한 작업을 통해 현재 프로젝트의 구조적인 문제를 파악할 수 있습니다.

#### 2. 도메인별 공개 API를 먼저 정의하기

모듈 경계를 설정하기 전에 각 도메인이 외부에 제공해야 하는 기능을 정의하는 것이 좋습니다.

예를 들어 회원 모듈이라면 다음과 같습니다.

```java
public interface MemberQueryService {

    MemberSummary findById(Long memberId);
}
```

여기서 `MemberSummary`는 회원 모듈의 내부 엔티티가 아니라 외부에 제공하기 위한 조회 모델입니다.

```java
public record MemberSummary(
        Long id,
        String name
) {
}
```

이렇게 하면 다른 모듈이 회원 도메인의 JPA 엔티티나 Repository 구현에 직접 의존하지 않아도 됩니다.

#### 3. Entity를 무조건 외부에 공개하지 않기

다른 모듈이 회원 정보를 조회해야 한다고 해서 JPA Entity를 그대로 반환해야 하는 것은 아닙니다.

예를 들어 다음 구조를 생각해 보겠습니다.

```text
Member Module
    |
    |---- MemberEntity
    |
    |---- MemberRepository
    |
    └---- MemberQueryService
```

외부 모듈에는 필요한 데이터만 전달할 수 있습니다.

```java
public record MemberSummary(
        Long id,
        String name
) {
}
```

이러한 방식은 다른 모듈이 내부 영속성 모델에 직접 결합되는 것을 줄일 수 있습니다.

특히 JPA 엔티티를 모듈 간 계약으로 공유하면 연관관계, 지연 로딩, 영속성 컨텍스트 등 내부 구현의 영향을 외부로 확산시킬 수 있습니다.

따라서 공개 API의 반환 타입도 모듈 경계 설계의 중요한 부분입니다.

#### 4. Repository는 가능하면 모듈 내부에서 관리하기

Repository는 해당 도메인의 데이터 접근 방식을 표현합니다.

다른 도메인이 Repository를 직접 사용하면 내부 저장 구조에 의존하게 됩니다.

따라서 다음과 같은 구조를 지향할 수 있습니다.

```mermaid
flowchart LR
    O["Order Module"]

    API["Member Query API"]

    S["Member Internal Service"]

    R["Member Repository"]

    O --> API
    API --> S
    S --> R
```

이 구조에서는 회원 데이터 저장 방식이 변경되더라도 공개 API의 계약을 유지할 수 있다면 다른 모듈의 변경을 줄일 수 있습니다.

#### 5. 모든 도메인에 동일한 패키지 구조를 강제하지 않기

도메인마다 복잡성이 다를 수 있습니다.

예를 들어 단순한 설정 조회 모듈은 별도의 하위 패키지가 필요하지 않을 수 있습니다.

반면 주문이나 결제처럼 비즈니스 로직이 복잡한 모듈은 여러 내부 패키지가 필요할 수 있습니다.

따라서 모든 모듈에 반드시 다음 구조를 강제할 필요는 없습니다.

```text
controller

service

repository

domain

dto

mapper
```

모듈의 복잡도와 외부에 제공하는 계약을 기준으로 구조를 선택하는 것이 좋습니다.

#### 6. 새로운 기능 개발 시 모듈 간 의존성을 먼저 확인하기

새로운 기능을 개발할 때 다른 도메인의 기능이 필요할 수 있습니다.

이때 바로 Repository나 Service를 import하기보다 다음 질문을 먼저 생각해야 합니다.

> 이 기능은 어느 도메인의 책임인가?

> 해당 도메인이 외부에 제공하는 API가 존재하는가?

> 기존 공개 API를 확장해야 하는가?

> 새로운 의존성이 순환 관계를 만들지는 않는가?

이러한 질문을 통해 불필요한 의존성을 줄일 수 있습니다.

#### 7. 아키텍처 검증을 CI/CD에 포함하기

Spring Modulith의 구조 검증은 JUnit 테스트로 실행할 수 있습니다.

따라서 CI/CD 과정에 포함할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Pull Request 생성
    |
    v
Gradle Test 실행
    |
    v
Spring Modulith 구조 검증
    |
    v
규칙 위반 여부 확인
    |
    v
병합 가능 여부 결정
```

이렇게 하면 새로운 코드가 추가될 때마다 아키텍처 규칙을 자동으로 확인할 수 있습니다.

특히 여러 개발자가 동일한 프로젝트를 수정하는 환경에서 유용합니다.

#### 8. 모듈 단위 통합 테스트 활용하기

Spring Modulith는 특정 모듈 중심의 통합 테스트를 지원합니다.

대표적으로 `@ApplicationModuleTest`를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@ApplicationModuleTest
class PaymentModuleTests {

    @Test
    void paymentModuleLoads() {

        // Payment 모듈 중심의 통합 테스트
    }
}
```

이 애노테이션은 테스트 클래스가 속한 모듈을 중심으로 애플리케이션 컨텍스트를 구성하는 데 활용됩니다.

다만 다른 모듈의 Bean이 필요한 경우 테스트 부트스트랩 모드나 테스트용 대체 객체 등을 적절히 구성해야 합니다.

Spring Modulith의 모듈 통합 테스트는 일반적인 `@SpringBootTest`와 달리 테스트 범위를 모듈 단위로 제한하는 데 도움을 줄 수 있습니다.

#### 9. 모듈 간 동기 호출과 이벤트 기반 통신 구분하기

모듈 간 통신은 반드시 직접적인 메서드 호출로만 구현해야 하는 것은 아닙니다.

예를 들어 주문 완료 후 알림을 발송한다고 가정하겠습니다.

다음과 같이 주문 서비스에서 알림 서비스를 직접 호출할 수 있습니다.

```java
notificationService.sendOrderCompleted(orderId);
```

하지만 알림 발송이 주문 완료의 핵심 트랜잭션과 강하게 결합될 필요가 없다면 이벤트 기반 통신을 검토할 수 있습니다.

```text
Order Module
    |
    | OrderCompletedEvent
    v
Notification Module
```

Spring Modulith는 애플리케이션 이벤트를 이용한 모듈 간 통신도 지원합니다.

다만 이벤트 기반 구조가 모든 경우에 적합한 것은 아닙니다.

즉시 결과가 필요한 작업에서는 동기 호출이 더 단순할 수 있습니다.

반면 후속 처리나 부가 작업에는 이벤트 기반 구조가 적합할 수 있습니다.

중요한 것은 모듈 경계를 명확하게 유지하면서 업무 특성에 맞는 통신 방식을 선택하는 것입니다.

#### 10. 모듈의 크기를 무조건 작게 만들지 않기

모듈을 지나치게 세분화하면 오히려 의존성 관계가 복잡해질 수 있습니다.

예를 들어 회원 도메인을 다음과 같이 나누었다고 가정하겠습니다.

```text
MemberNameModule

MemberEmailModule

MemberPasswordModule

MemberAddressModule
```

각 기능이 독립적으로 변경되는 특성이 없다면 이러한 분리는 과도할 수 있습니다.

모듈을 분리할 때는 다음 요소를 고려하는 것이 좋습니다.

- 비즈니스 책임
- 변경 이유
- 데이터 소유권
- 외부에 제공하는 기능
- 다른 모듈과의 결합도

즉, 클래스 수나 파일 수보다는 비즈니스 책임을 기준으로 모듈을 구분하는 것이 좋습니다.

#### 11. 모듈의 공개 API를 최소화하기

모듈 외부에 공개하는 API가 많아질수록 다른 모듈이 의존할 수 있는 영역도 넓어집니다.

따라서 외부에 공개할 기능을 신중하게 선택해야 합니다.

예를 들어 다음과 같은 인터페이스가 있다고 가정하겠습니다.

```java
public interface MemberService {

    Member findById(Long id);

    void changeName(Long id, String name);

    void changeEmail(Long id, String email);

    void changePassword(Long id, String password);

    void deleteMember(Long id);
}
```

이 모든 기능이 다른 모듈에 필요하지는 않을 수 있습니다.

외부 모듈에서 회원 정보 조회만 필요하다면 다음처럼 별도의 공개 인터페이스를 정의할 수도 있습니다.

```java
public interface MemberQueryService {

    MemberSummary findById(Long memberId);
}
```

이렇게 하면 외부 모듈의 의존 범위를 줄일 수 있습니다.

#### 12. AI가 생성한 코드도 아키텍처 검증 대상으로 포함하기

AI를 활용해 코드를 작성할 때는 기존 프로젝트의 도메인 경계를 충분히 반영하지 못할 수 있습니다.

예를 들어 주문 기능을 구현하도록 요청했을 때 회원 Repository를 직접 주입하는 코드를 생성할 수 있습니다.

```java
private final MemberRepository memberRepository;
```

기능적으로는 정상 동작하더라도 프로젝트의 아키텍처 규칙을 위반할 수 있습니다.

따라서 AI가 생성한 코드도 일반적인 코드와 동일하게 검증해야 합니다.

Spring Modulith의 구조 검증을 자동화하면 이러한 의존성 위반을 발견하는 데 도움이 됩니다.

#### 13. 레거시 프로젝트에 점진적으로 도입하기

기존 프로젝트에 모듈 간 의존성이 복잡하게 얽혀 있다면 한 번에 모든 구조를 변경하기 어려울 수 있습니다.

이때는 다음 순서로 접근할 수 있습니다.

```text
현재 의존성 분석
    |
    v
도메인 경계 정의
    |
    v
공개 API 식별
    |
    v
내부 구현 이동
    |
    v
Named Interface 선언
    |
    v
허용 의존성 선언
    |
    v
구조 검증 자동화
```

Spring Modulith에는 기존 구조에서 점진적으로 모듈화를 진행할 수 있도록 Open Application Module이라는 개념도 제공됩니다.

다만 Open Module은 내부 구현 접근을 넓게 허용하는 구조이므로 최종적인 모듈 경계 설계에서는 제한적으로 사용하는 것이 좋습니다.

#### 14. 모듈 구조를 문서로 자동 생성하기

Spring Modulith는 분석한 모듈 구조를 기반으로 문서를 생성하는 기능도 제공합니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.modulith.docs.Documenter;

class DocumentationTests {

    private final ApplicationModules modules =
            ApplicationModules.of(DeliveryApplication.class);

    @Test
    void generateModuleDocumentation() {

        new Documenter(modules)
                .writeModulesAsPlantUml()
                .writeIndividualModulesAsPlantUml();
    }
}
```

이 코드는 모듈 간 관계를 표현하는 PlantUML 문서를 생성합니다.

따라서 프로젝트의 패키지 구조가 변경될 때 아키텍처 문서도 함께 갱신할 수 있습니다.

다만 생성되는 문서는 실제로 분석된 코드 구조를 기준으로 하므로, 설계 의도와 코드가 일치하는지는 별도의 검증이 필요합니다.

#### 15. 모듈의 책임과 데이터 소유권을 함께 고려하기

모듈 간 클래스 의존성만 관리한다고 해서 모든 결합 문제가 해결되는 것은 아닙니다.

예를 들어 주문 모듈이 회원 모듈의 내부 클래스를 참조하지 않더라도 회원 테이블을 직접 수정한다면 도메인 경계가 약해질 수 있습니다.

```sql
UPDATE member
SET status = 'INACTIVE'
WHERE id = 100;
```

이 SQL을 주문 모듈에서 직접 실행한다고 가정하겠습니다.

코드 수준의 클래스 의존성은 없을 수 있습니다.

하지만 데이터 소유권 관점에서는 회원 모듈의 책임을 침범하고 있습니다.

따라서 모듈러 모노리스에서는 다음 두 가지를 함께 고려해야 합니다.

**코드 경계**

> 다른 모듈의 내부 구현에 직접 의존하지 않는다.

**데이터 경계**

> 다른 모듈이 소유한 데이터를 임의로 변경하지 않는다.

Spring Modulith는 코드 수준의 모듈 구조와 의존성 검증에 도움을 주지만, 데이터 소유권까지 자동으로 완벽하게 보장하는 것은 아닙니다.

따라서 비즈니스 규칙과 데이터 접근 정책도 함께 설계해야 합니다.

---

### Spring Modulith와 MSA의 차이

Spring Modulith를 이해할 때 MSA(Microservices Architecture)와 비교하면 차이가 더욱 명확해집니다.

| 구분 | Modular Monolith | MSA |
|---|---|---|
| 애플리케이션 | 하나의 애플리케이션 | 여러 독립 서비스 |
| 배포 | 일반적으로 단일 배포 | 서비스별 독립 배포 |
| 통신 | 같은 프로세스 내 메서드 호출 및 이벤트 | HTTP, gRPC, 메시징 등 |
| 트랜잭션 | 로컬 트랜잭션 활용 가능 | 분산 트랜잭션 문제 고려 |
| 운영 복잡도 | 상대적으로 낮음 | 상대적으로 높음 |
| 장애 격리 | 프로세스 수준의 독립성 제한 | 서비스별 장애 격리 가능 |
| 모듈 경계 | 아키텍처 규칙으로 검증 | 배포와 프로세스 경계로도 분리 |

중요한 점은 Spring Modulith를 사용한다고 해서 MSA의 장점을 모두 얻는 것은 아니라는 사실입니다.

Spring Modulith는 하나의 애플리케이션 내부에서 논리적인 모듈 경계를 관리합니다.

반면 MSA는 서비스를 독립적인 배포와 실행 단위로 분리합니다.

따라서 다음과 같이 구분할 수 있습니다.

```text
Spring Modulith

논리적인 모듈 경계
```

```text
MSA

물리적인 서비스 경계
```

다만 모듈러 모노리스에서 도메인 간 경계를 명확하게 유지한다면 이후 특정 도메인을 별도의 서비스로 분리할 때 도움이 될 수 있습니다.

하지만 Spring Modulith를 사용했다는 사실만으로 MSA 전환이 자동으로 쉬워지는 것은 아닙니다.

데이터베이스 분리, 네트워크 통신, 분산 트랜잭션, 장애 처리 등의 문제는 별도로 해결해야 합니다.

---

### Spring Modulith를 사용할 때 주의할 점

#### 1. 애노테이션만 작성한다고 모듈 경계가 강제되는 것은 아니다

다음과 같이 선언했다고 가정하겠습니다.

```java
@NamedInterface("api")
package com.woowa.delivery.member.api;

import org.springframework.modulith.NamedInterface;
```

이 선언만으로 Java 컴파일러가 다른 모듈의 모든 내부 접근을 차단하는 것은 아닙니다.

따라서 구조 검증 테스트를 함께 사용해야 합니다.

```java
ApplicationModules.of(DeliveryApplication.class)
        .verify();
```

#### 2. public 클래스가 반드시 공개 API는 아니다

`public`은 Java 언어 수준의 접근 제어자입니다.

Spring Modulith의 공개 API는 모듈의 기본 패키지와 Named Interface 등의 설정을 기준으로 판단됩니다.

따라서 내부 패키지의 `public` 클래스가 외부 모듈에서 사용 가능한 아키텍처 API라는 의미는 아닙니다.

#### 3. 모든 순환 의존성이 Spring Bean 순환 참조는 아니다

모듈 간 순환 의존성과 Spring Bean의 순환 참조는 서로 다른 개념입니다.

예를 들어 다음과 같은 관계는 모듈 수준의 순환 의존성입니다.

```text
Member → Order → Payment → Member
```

반면 다음과 같은 관계는 Spring Bean 수준의 순환 참조입니다.

```text
Bean A → Bean B → Bean A
```

두 문제가 함께 발생할 수도 있지만 반드시 동일하지는 않습니다.

Spring Modulith는 애플리케이션 모듈 간 아키텍처 의존성을 검사합니다.

#### 4. 모듈 경계가 명확해도 비즈니스 설계가 잘못될 수 있다

예를 들어 모든 모듈이 공개 API를 통해 통신한다고 가정하겠습니다.

하지만 특정 모듈의 공개 API가 지나치게 많은 책임을 가지고 있다면 여전히 설계 문제가 발생할 수 있습니다.

따라서 Spring Modulith의 검증을 통과했다고 해서 아키텍처가 완벽하다는 의미는 아닙니다.

구조 검증은 설계 품질을 유지하기 위한 수단 중 하나입니다.

#### 5. 단일 애플리케이션의 운영상 한계를 이해해야 한다

모듈러 모노리스는 논리적인 모듈 분리를 제공하지만 일반적으로 하나의 프로세스로 실행됩니다.

따라서 특정 모듈에서 메모리 사용량이 크게 증가하면 전체 애플리케이션에 영향을 줄 수 있습니다.

또한 특정 도메인만 독립적으로 배포하거나 확장하는 데는 제약이 있을 수 있습니다.

따라서 모듈러 모노리스와 MSA 중 어떤 구조가 적절한지는 운영 요구사항을 기준으로 판단해야 합니다.

---

### 정리

Spring Boot 애플리케이션의 규모가 커질수록 도메인 간 의존성을 관리하는 일이 중요해집니다.

초기에는 각 도메인의 역할이 명확하더라도 유지보수 기간이 길어지면 의도하지 않은 의존성이 추가될 수 있습니다.

특히 서로 다른 도메인의 Repository나 내부 Service를 직접 참조하는 코드가 증가하면 변경 영향 범위를 예측하기 어려워질 수 있습니다.

또한 모듈 간 순환 의존성이 발생하면서 시스템 구조가 복잡해질 수 있습니다.

이러한 문제를 해결하기 위한 접근법 중 하나가 모듈러 모노리스입니다.

모듈러 모노리스는 단일 애플리케이션과 배포 구조를 유지하면서 내부 기능을 명확한 모듈 단위로 분리합니다.

Spring Modulith는 Spring Boot 환경에서 이러한 구조를 구현하고 검증할 수 있도록 지원합니다.

Spring Modulith에서는 기본적으로 메인 애플리케이션 패키지의 직접적인 하위 패키지를 모듈로 탐지할 수 있습니다.

Simple Application Modules에서는 Java 접근 제어자를 활용해 비교적 단순하게 의존성을 관리할 수 있습니다.

하지만 도메인의 복잡성이 증가하면 하나의 패키지에 모든 클래스를 관리하기 어려워질 수 있습니다.

이를 해결하기 위해 Named Interfaces를 활용할 수 있습니다.

`@NamedInterface`를 사용하면 외부에 공개할 패키지를 명시적으로 선언할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@NamedInterface("api")
package com.woowa.delivery.member.api;

import org.springframework.modulith.NamedInterface;
```

또한 `@ApplicationModule`을 사용하면 특정 모듈에 대한 의존성을 명시적으로 제한할 수 있습니다.

```java
@ApplicationModule(
        allowedDependencies = "member :: api"
)
package com.woowa.delivery.payment;

import org.springframework.modulith.ApplicationModule;
```

이렇게 하면 Payment 모듈이 Member 모듈의 공개 API에만 의존하도록 설계할 수 있습니다.

이러한 규칙은 테스트를 통해 검증할 수 있습니다.

```java
ApplicationModules.of(DeliveryApplication.class)
        .verify();
```

Spring Modulith는 내부적으로 ArchUnit을 활용해 클래스와 패키지의 의존성을 분석합니다.

이후 모듈을 탐지하고, `ApplicationModule` 객체로 구성한 뒤, 모듈 간 순환 의존성과 공개 API 위반, 허용되지 않은 의존성을 검사합니다.

이 과정에서 위반 사항이 발견되면 테스트를 실패시킬 수 있습니다.

따라서 Spring Modulith의 가장 중요한 가치는 단순히 프로젝트를 여러 패키지로 나누는 데 있지 않습니다.

**아키텍처 규칙을 코드로 표현하고, 새로운 코드가 추가될 때마다 해당 규칙이 유지되는지 자동으로 검증할 수 있다는 점**입니다.

특히 여러 개발자가 함께 작업하거나 코드 생성 도구를 적극적으로 사용하는 환경에서는 의도하지 않은 의존성이 추가될 가능성이 있습니다.

이러한 상황에서 Spring Modulith의 검증을 CI/CD 과정에 포함하면 도메인 간 경계를 지속적으로 관리하는 데 도움이 됩니다.

다만 Spring Modulith가 모든 설계 문제를 자동으로 해결하는 것은 아닙니다.

모듈의 책임과 공개 API, 데이터 소유권, 트랜잭션 경계 등은 개발자가 직접 설계해야 합니다.

Spring Modulith는 이러한 설계 의도가 코드에서 지켜지고 있는지 확인하는 역할을 수행합니다.

결국 핵심은 다음과 같습니다.

**좋은 모듈러 모노리스는 패키지를 많이 나누는 구조가 아니라, 각 도메인의 책임과 외부에 제공하는 계약을 명확하게 정의하고 그 경계를 지속적으로 유지하는 구조입니다.**

#### 한 줄 요약

**Spring Modulith는 Spring Boot 애플리케이션의 모듈을 탐지하고, `@NamedInterface`와 `@ApplicationModule`로 공개 API 및 허용 의존성을 정의하며, ArchUnit 기반의 `ApplicationModules.verify()`를 통해 순환 의존성과 모듈 경계 위반을 자동으로 검증할 수 있도록 지원하는 도구입니다.**
