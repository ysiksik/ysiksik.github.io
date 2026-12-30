---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 시오의 Spring Proxy
date: '2026-12-30 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 시오의 Spring Proxy
[https://youtu.be/cSC1VJhMtLw?si=k-0v_r053_1SGKTF](https://youtu.be/cSC1VJhMtLw?si=k-0v_r053_1SGKTF)

# 시오의 Spring Proxy
* toc
{:toc}

---



### Spring Proxy 완벽 이해 - @Transactional, @Cacheable, @Async는 어떻게 동작할까?

Spring Boot로 백엔드 애플리케이션을 개발할 때 다음과 같은 어노테이션을 자주 사용합니다.

```java
@Transactional
```

```java
@Cacheable
```

```java
@Async
```

이 어노테이션들은 사용하기 편리합니다.

예를 들어 데이터베이스 트랜잭션을 적용하고 싶다면 메서드에 `@Transactional`을 선언합니다.

```java
@Service
public class ReservationService {

    private final ReservationRepository reservationRepository;

    public ReservationService(
            ReservationRepository reservationRepository
    ) {
        this.reservationRepository = reservationRepository;
    }

    @Transactional
    public void createReservation(Reservation reservation) {
        reservationRepository.save(reservation);
    }
}
```

이 코드를 보면 한 가지 의문이 생깁니다.

**트랜잭션을 시작하거나 커밋하는 코드가 없는데 어떻게 트랜잭션이 적용되는 것일까요?**

일반적으로 트랜잭션을 직접 관리한다면 다음과 같은 작업이 필요합니다.

```text
Transaction Begin
        |
        v
Business Logic
        |
        +-- Success --> Commit
        |
        +-- Failure --> Rollback
```

하지만 `ReservationService`에는 이러한 코드가 없습니다.

그럼에도 메서드가 실행될 때 트랜잭션이 시작되고, 실행 결과에 따라 커밋이나 롤백이 수행될 수 있습니다.

캐시도 마찬가지입니다.

```java
@Cacheable(cacheNames = "products", key = "#id")
public Product findProduct(Long id) {
    return productRepository.findById(id)
            .orElseThrow();
}
```

개발자가 캐시를 직접 조회하거나 저장하는 코드를 작성하지 않았습니다.

그런데 동일한 상품을 반복 조회하면 캐시에서 결과가 반환될 수 있습니다.

비동기 처리도 마찬가지입니다.

```java
@Async
public CompletableFuture<Void> sendNotification() {
    // 알림 발송
    return CompletableFuture.completedFuture(null);
}
```

개발자가 직접 스레드를 생성하지 않았는데도 별도의 스레드에서 메서드가 실행될 수 있습니다.

이러한 기능은 어떻게 구현되는 것일까요?

핵심은 **Spring Proxy**입니다.

Spring은 특정 메서드에 적용해야 하는 부가 기능을 비즈니스 코드 밖으로 분리하고, 메서드 호출이 Proxy를 통과할 때 해당 기능을 실행합니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["Controller"]

    B["Spring Proxy"]

    C["Interceptor Chain"]

    D["TransactionInterceptor"]

    E["Target Service"]

    F["Repository"]

    A --> B
    B --> C
    C --> D

    D -->|"트랜잭션 시작"| E

    E --> F

    F --> E

    E -->|"결과 반환"| D

    D -->|"커밋 또는 롤백"| B

    B --> A
```

여기서 중요한 것은 Controller가 실제 `ReservationService` 객체를 직접 호출하는 것이 아닐 수 있다는 점입니다.

Spring이 생성한 Proxy 객체를 먼저 호출하고, Proxy가 트랜잭션 처리 등의 부가 기능을 수행한 뒤 실제 Service 메서드를 호출합니다.

이 구조를 이해하면 Spring AOP를 사용할 때 발생하는 다양한 문제를 설명할 수 있습니다.

대표적인 예가 Self-invocation 문제입니다.

```java
@Service
public class ReservationService {

    public void process() {
        create();
    }

    @Transactional
    public void create() {
        // 예약 생성
    }
}
```

이 코드에서 `process()`가 `create()`를 호출하면 `@Transactional`이 적용될까요?

**일반적인 Spring Proxy 기반 트랜잭션 처리에서는 `create()`에 선언한 `@Transactional`이 적용되지 않습니다.**

왜 이런 일이 발생하는지 이해하려면 Proxy의 생성 구조와 메서드 실행 흐름을 알아야 합니다.

이번 글에서는 그 과정을 실제 Spring Framework 내부 클래스와 코드 예제로 살펴보겠습니다.

---

### 개념

#### Proxy란?

Proxy는 다른 객체에 대한 접근을 대신 처리하는 객체입니다.

일반적으로 다음과 같은 구조를 가집니다.

```text
Client
   |
   v
Proxy
   |
   v
Target
```

여기서 각 객체의 역할은 다음과 같습니다.

| 구성요소 | 역할 |
|---|---|
| Client | 기능을 사용하려는 객체 |
| Proxy | 실제 객체에 대한 접근을 중간에서 처리하는 객체 |
| Target | 실제 기능을 수행하는 객체 |

예를 들어 예약 생성 기능을 생각해 보겠습니다.

기존에는 Controller가 Service를 직접 호출합니다.

```mermaid
flowchart LR
    A["ReservationController"]
    B["ReservationService"]
    C["ReservationRepository"]

    A --> B
    B --> C
```

하지만 Proxy가 적용되면 구조가 달라집니다.

```mermaid
flowchart LR
    A["ReservationController"]

    B["ReservationService Proxy"]

    C["ReservationService Target"]

    D["ReservationRepository"]

    A --> B

    B -->|"Interceptor 실행"| C

    C --> D
```

Controller는 Proxy를 호출합니다.

Proxy는 필요한 부가 기능을 적용하고 실제 Service에 작업을 위임합니다.

이러한 구조를 통해 원본 Service의 비즈니스 로직을 변경하지 않고도 기능을 추가할 수 있습니다.

---

### 왜 사용하는가?

### 1. 관심사 분리(Separation of Concerns)

Proxy가 필요한 가장 큰 이유 중 하나는 관심사를 분리하기 위해서입니다.

예약을 생성하는 서비스를 생각해 보겠습니다.

다음과 같이 트랜잭션을 직접 관리할 수 있습니다.

```java
public void createReservation(Reservation reservation) {

    transactionManager.begin();

    try {
        reservationRepository.save(reservation);

        transactionManager.commit();

    } catch (Exception exception) {

        transactionManager.rollback();

        throw exception;
    }
}
```

위 코드는 트랜잭션 처리의 개념을 표현한 의사 코드입니다.

실제 Spring의 `PlatformTransactionManager`는 `begin()`, `commit()`을 위 형태로 제공하지 않으며, 트랜잭션 상태 객체를 사용합니다.

중요한 것은 비즈니스 로직 외에도 많은 코드가 필요하다는 점입니다.

```text
트랜잭션 시작

예외 처리

커밋

롤백
```

이러한 코드를 모든 Service 메서드에 작성한다면 어떻게 될까요?

```java
public void createReservation() {
    // 트랜잭션 관리
    // 예약 생성
}

public void updateReservation() {
    // 트랜잭션 관리
    // 예약 수정
}

public void cancelReservation() {
    // 트랜잭션 관리
    // 예약 취소
}
```

중복 코드가 증가합니다.

또한 트랜잭션 정책이 변경되면 여러 메서드를 수정해야 할 수 있습니다.

그런데 트랜잭션 관리는 예약 생성이라는 핵심 비즈니스 로직 자체가 아닙니다.

애플리케이션의 여러 기능에서 공통적으로 필요한 인프라 관심사입니다.

이처럼 여러 계층에 걸쳐 반복적으로 등장하는 관심사를 **횡단 관심사(Cross-Cutting Concern)**라고 합니다.

대표적인 횡단 관심사는 다음과 같습니다.

| 관심사 | 예시 |
|---|---|
| 트랜잭션 | 시작, 커밋, 롤백 |
| 캐싱 | 캐시 조회, 저장, 제거 |
| 로깅 | 실행 시간 및 호출 기록 |
| 보안 | 접근 권한 검증 |
| 비동기 실행 | 작업을 Executor에 위임 |
| 재시도 | 실패한 외부 요청 재실행 |
| 모니터링 | 메트릭 수집 |

Spring은 이러한 횡단 관심사를 분리하기 위해 AOP를 제공합니다.

---

### 2. AOP(Aspect-Oriented Programming)란?

AOP는 관점 지향 프로그래밍을 의미합니다.

핵심 비즈니스 로직과 횡단 관심사를 분리하여 관리하는 프로그래밍 기법입니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
ReservationService
    |
    v
예약 생성
```

여기에 트랜잭션을 적용해야 한다면 기존 방식에서는 같은 메서드 안에 트랜잭션 코드를 작성할 수 있습니다.

AOP를 활용하면 다음과 같이 분리할 수 있습니다.

```text
Business Logic

예약 생성
```

```text
Cross-Cutting Concern

트랜잭션 시작

커밋

롤백
```

최종 실행에서는 두 기능이 결합됩니다.

```text
트랜잭션 시작
      |
      v
예약 생성
      |
      v
트랜잭션 커밋
```

하지만 비즈니스 메서드에는 트랜잭션 관련 코드가 직접 존재하지 않습니다.

```java
@Transactional
public void createReservation(Reservation reservation) {
    reservationRepository.save(reservation);
}
```

`@Transactional`은 해당 메서드에 필요한 트랜잭션 정책을 선언하는 메타데이터입니다.

실제 트랜잭션 처리는 Spring의 트랜잭션 인프라가 담당합니다.

이때 Proxy 기반 AOP가 사용됩니다.

---

### Spring AOP의 주요 용어

Spring Proxy의 내부 구조를 이해하려면 몇 가지 용어를 알아야 합니다.

| 용어 | 의미 |
|---|---|
| Aspect | 횡단 관심사를 모듈화한 구성 |
| Advice | 특정 시점에 실행할 부가 기능 |
| Pointcut | Advice를 적용할 실행 지점을 선택하는 조건 |
| Join Point | Advice가 적용될 수 있는 실행 지점 |
| Target | 실제 비즈니스 객체 |
| Proxy | Target을 대신하여 호출을 처리하는 객체 |
| Advisor | Pointcut과 Advice를 결합한 구성요소 |
| Weaving | 횡단 관심사를 실제 실행 구조와 결합하는 과정 |

Spring AOP에서 가장 중요한 특징은 다음과 같습니다.

**Spring AOP는 기본적으로 Proxy 기반이며, 메서드 실행을 Join Point로 사용합니다.**

즉, 일반적인 Spring AOP는 메서드 호출을 중심으로 동작합니다.

메서드 내부의 임의 코드나 필드 접근을 모두 가로채는 구조는 아닙니다.

필드 접근이나 생성자 실행 등 더 다양한 Join Point를 다루는 AspectJ의 Weaving과는 구분해야 합니다.

Spring 공식 문서에서도 Spring AOP가 Proxy 기반이며 JDK Dynamic Proxy와 CGLIB을 사용한다고 설명합니다.

---

### 주요 특징

### 3. Spring Proxy의 전체 동작 구조

Spring Proxy의 동작을 이해하려면 먼저 Bean이 어떻게 생성되는지 살펴봐야 합니다.

일반적인 Spring Bean 생성 과정은 다음과 같습니다.

```text
Bean Definition 확인
        |
        v
Bean 인스턴스 생성
        |
        v
의존성 주입
        |
        v
초기화
        |
        v
BeanPostProcessor
        |
        v
AOP 적용 대상 판단
        |
        +-- 적용 대상 아님
        |        |
        |        v
        |    원본 Bean 노출
        |
        +-- 적용 대상
                 |
                 v
             Proxy 생성
                 |
                 v
             Proxy Bean 노출
```

일반적인 Singleton Bean을 기준으로 설명한 흐름입니다.

실제 Spring Bean 생성 과정에는 초기화 전후의 BeanPostProcessor, 순환 참조 처리, 초기 Proxy 참조, 인스턴스 생성 이전의 Proxy 생성 등 추가적인 경로가 존재할 수 있습니다.

따라서 모든 Proxy가 반드시 위 순서로만 생성되는 것은 아닙니다.

하지만 일반적인 AOP 자동 Proxy 생성 원리를 이해하는 데에는 충분합니다.

중요한 점은 다음과 같습니다.

**Spring Container가 최종적으로 외부에 제공하는 Bean 참조는 원본 객체가 아니라 Proxy 객체일 수 있습니다.**

---

### 4. 원본 Bean과 Proxy Bean의 차이

다음 Service가 있다고 가정하겠습니다.

```java
@Service
public class ReservationService {

    @Transactional
    public void create() {
        System.out.println("예약 생성");
    }
}
```

AOP가 적용되지 않았다면 일반적으로 다음 객체가 사용됩니다.

```text
ReservationService
```

하지만 AOP가 적용되고 CGLIB 기반 Proxy가 생성되면 런타임 객체의 클래스 이름이 다음과 유사하게 나타날 수 있습니다.

```text
ReservationService$$SpringCGLIB$$0
```

이 객체는 Spring이 생성한 Proxy입니다.

개념적으로 메모리에는 다음과 같은 구조가 존재합니다.

```text
Spring Container
       |
       v
ReservationService Proxy
       |
       | Target 참조
       v
ReservationService
```

여기서 원본 객체가 사라지는 것은 아닙니다.

일반적인 Singleton Target 구조에서는 Proxy가 원본 객체를 참조하고 실제 메서드 실행을 위임합니다.

즉, 다음 두 객체를 구분할 수 있습니다.

**Proxy**

외부에서 호출하는 객체입니다.

**Target**

실제 비즈니스 로직을 수행하는 객체입니다.

이 구조는 Self-invocation을 이해하는 핵심이 됩니다.

---

### 5. Spring Proxy의 생성 방식

Spring AOP는 대표적으로 두 가지 Proxy 생성 방식을 사용합니다.

**JDK Dynamic Proxy**

**CGLIB Proxy**

두 방식은 객체를 생성하는 구조가 다릅니다.

---

### JDK Dynamic Proxy란?

JDK Dynamic Proxy는 Java 표준 리플렉션 API에서 제공하는 Proxy 기능입니다.

인터페이스를 기반으로 Proxy 객체를 생성합니다.

예를 들어 다음 인터페이스가 있다고 가정하겠습니다.

```java
public interface ReservationService {

    void create();
}
```

구현체는 다음과 같습니다.

```java
@Service
public class ReservationServiceImpl
        implements ReservationService {

    @Override
    @Transactional
    public void create() {
        System.out.println("예약 생성");
    }
}
```

이 구조에서는 다음 두 객체가 동일한 인터페이스를 구현할 수 있습니다.

```text
ReservationServiceImpl

ReservationService JDK Proxy
```

이를 다이어그램으로 나타내면 다음과 같습니다.

```mermaid
classDiagram
    class ReservationService {
        <<interface>>
        +create()
    }

    class ReservationServiceImpl {
        +create()
    }

    class JdkDynamicProxy {
        +create()
    }

    ReservationService <|.. ReservationServiceImpl
    ReservationService <|.. JdkDynamicProxy

    JdkDynamicProxy --> ReservationServiceImpl : delegates
```

Controller는 인터페이스 타입으로 주입받습니다.

```java
@RestController
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(
            ReservationService reservationService
    ) {
        this.reservationService = reservationService;
    }
}
```

Controller 입장에서는 구현체가 실제 객체인지 Proxy인지 구분할 필요가 없습니다.

```java
reservationService.create();
```

하지만 런타임에는 JDK Dynamic Proxy가 메서드 호출을 가로챌 수 있습니다.

---

### JDK Dynamic Proxy 직접 구현하기

Spring을 사용하지 않고 Java 표준 기능만으로 Proxy를 구현해 보겠습니다.

먼저 인터페이스를 정의합니다.

```java
public interface PaymentService {

    void pay();
}
```

구현체를 작성합니다.

```java
public class PaymentServiceImpl implements PaymentService {

    @Override
    public void pay() {
        System.out.println("결제 처리");
    }
}
```

이제 JDK Dynamic Proxy를 생성합니다.

```java
import java.lang.reflect.Proxy;

public class ProxyExample {

    public static void main(String[] args) {

        PaymentService target = new PaymentServiceImpl();

        PaymentService proxy = (PaymentService) Proxy.newProxyInstance(
                PaymentService.class.getClassLoader(),
                new Class<?>[]{PaymentService.class},
                (proxyObject, method, methodArgs) -> {

                    System.out.println("Before");

                    try {
                        return method.invoke(target, methodArgs);
                    } finally {
                        System.out.println("After");
                    }
                }
        );

        proxy.pay();
    }
}
```

실행 결과는 다음과 같습니다.

```text
Before
결제 처리
After
```

실제 실행 순서는 다음과 같습니다.

```text
proxy.pay()
      |
      v
InvocationHandler
      |
      v
Before
      |
      v
target.pay()
      |
      v
After
```

Proxy가 원본 메서드 호출의 앞뒤에 부가 기능을 추가한 것입니다.

이러한 구조는 Spring AOP의 기본 개념을 이해하는 데 도움이 됩니다.

다만 Spring AOP는 단순한 `InvocationHandler`를 넘어 Pointcut, Advisor, MethodInterceptor 등 추가적인 추상화를 제공합니다.

---

### CGLIB Proxy란?

CGLIB은 클래스를 기반으로 Proxy를 생성하는 방식입니다.

JDK Dynamic Proxy와 달리 인터페이스가 반드시 필요하지 않습니다.

대상 클래스를 상속하는 하위 클래스를 동적으로 생성합니다.

예를 들어 다음 클래스가 있다고 가정하겠습니다.

```java
@Service
public class ReservationService {

    @Transactional
    public void create() {
        System.out.println("예약 생성");
    }
}
```

이 클래스에는 별도의 인터페이스가 없습니다.

하지만 CGLIB 기반 Proxy를 사용하면 AOP를 적용할 수 있습니다.

개념적으로 다음과 같은 하위 클래스가 생성됩니다.

```java
public class ReservationServiceProxy
        extends ReservationService {

    @Override
    public void create() {

        // Interceptor 실행

        // 실제 Target 메서드 호출
    }
}
```

이 코드는 실제 CGLIB 생성 소스가 아니라 상속 기반 Proxy 구조를 설명하기 위한 예시입니다.

실제 Spring CGLIB Proxy는 콜백과 메서드 Interceptor 등을 통해 호출을 처리합니다.

구조는 다음과 같습니다.

```mermaid
classDiagram
    class ReservationService {
        +create()
    }

    class ReservationServiceSpringCGLIB {
        +create()
    }

    ReservationService <|-- ReservationServiceSpringCGLIB

    ReservationServiceSpringCGLIB --> ReservationService : target delegation
```

핵심은 CGLIB Proxy가 원본 클래스를 상속하기 때문에 다음 코드가 가능하다는 점입니다.

```java
ReservationService service = applicationContext.getBean(
        ReservationService.class
);
```

변수의 타입은 `ReservationService`입니다.

하지만 실제 런타임 객체는 CGLIB Proxy일 수 있습니다.

---

### JDK Dynamic Proxy와 CGLIB 비교

| 항목 | JDK Dynamic Proxy | CGLIB |
|---|---|---|
| 기반 | Java 인터페이스 | 클래스 상속 |
| 인터페이스 필요 | 필요 | 불필요 |
| 생성 방식 | 인터페이스 구현 Proxy | 대상 클래스의 하위 클래스 |
| 프록시 가능 대상 | 인터페이스에 노출된 메서드 | 오버라이딩 가능한 메서드 |
| final 클래스 | 인터페이스 Proxy 사용 가능 | 상속 불가능 |
| final 메서드 | 인터페이스 기반 호출은 가로챌 수 있음 | 오버라이딩 불가능 |
| private 메서드 | 인터페이스에 노출 불가 | 오버라이딩 불가능 |
| Spring Boot 기본 설정 | 설정 변경 시 사용 가능 | 기본적으로 선호 |
| 대표 클래스 | `JdkDynamicAopProxy` | `CglibAopProxy` |

여기서 중요한 차이가 있습니다.

**JDK Dynamic Proxy는 인터페이스를 구현하기 때문에 구체 구현 클래스 타입으로 주입할 수 없을 수 있습니다.**

반면 CGLIB Proxy는 대상 클래스를 상속하므로 구체 클래스 타입으로 주입할 수 있습니다.

---

### Spring Boot는 기본적으로 어떤 Proxy를 사용할까?

Spring Framework 자체에서는 Proxy 생성 설정에 따라 JDK Dynamic Proxy 또는 CGLIB을 사용할 수 있습니다.

Spring Boot의 AOP 자동 설정은 기본적으로 클래스 기반 CGLIB Proxy를 사용하도록 구성합니다.

다음 설정을 통해 JDK Dynamic Proxy 사용을 요청할 수 있습니다.

```yaml
spring:
  aop:
    proxy-target-class: false
```

이 설정의 의미는 다음과 같습니다.

```text
proxy-target-class: true

클래스 기반 Proxy 사용
```

```text
proxy-target-class: false

가능한 경우 인터페이스 기반 JDK Proxy 사용
```

다만 `false`로 설정하더라도 Proxy를 적용할 인터페이스가 없는 경우 등에는 클래스 기반 Proxy가 필요할 수 있습니다.

따라서 이 설정은 모든 Proxy를 무조건 JDK Dynamic Proxy로 만드는 설정은 아닙니다.

Spring Boot 공식 문서에서도 기본적으로 CGLIB을 사용하고, `spring.aop.proxy-target-class=false`로 JDK Proxy를 선택할 수 있다고 설명합니다.

---

### 6. DefaultAopProxyFactory는 무엇을 할까?

Spring AOP 내부에서 Proxy의 생성 방식을 결정하는 중요한 클래스가 있습니다.

```java
DefaultAopProxyFactory
```

이 클래스는 `AopProxyFactory`의 기본 구현체입니다.

주어진 AOP 설정을 바탕으로 JDK Dynamic Proxy 또는 CGLIB Proxy를 생성할지 결정합니다.

대표적인 판단 요소는 다음과 같습니다.

- 클래스 기반 Proxy 사용 여부
- 최적화 설정
- Proxy에 사용할 사용자 정의 인터페이스 존재 여부
- 실제 Target 클래스의 특성

핵심 구조를 단순화하면 다음과 같습니다.

```java
if (classBasedProxyRequired) {

    return createCglibProxy();

}

return createJdkDynamicProxy();
```

위 코드는 실제 구현을 단순화한 의사 코드입니다.

실제로는 `AdvisedSupport` 설정과 Target 클래스의 특성을 함께 고려합니다.

중요한 사실은 다음과 같습니다.

**인터페이스가 존재한다는 이유만으로 반드시 JDK Dynamic Proxy를 사용하는 것은 아닙니다.**

Spring Boot에서 CGLIB 사용을 강제하는 설정이 활성화되어 있다면 인터페이스가 존재하더라도 클래스 기반 Proxy가 사용될 수 있습니다.

또한 Spring Framework 7에서는 `@Proxyable`을 통해 특정 Bean의 Proxy 방식을 개별적으로 지정하는 기능도 제공됩니다.

Spring Framework 6.x에서는 해당 기능을 동일하게 사용할 수 없으므로 버전을 구분해야 합니다.

---

### 7. Spring Bean이 Proxy로 변경되는 과정

지금까지 Proxy의 종류를 살펴보았습니다.

그렇다면 Spring은 언제 Proxy를 생성할까요?

일반적인 Spring AOP 자동 Proxy 생성에서는 BeanPostProcessor가 중요한 역할을 수행합니다.

#### BeanPostProcessor란?

BeanPostProcessor는 Spring Bean의 초기화 전후에 추가 처리를 수행할 수 있도록 하는 확장 인터페이스입니다.

핵심 메서드는 다음과 같습니다.

```java
public interface BeanPostProcessor {

    Object postProcessBeforeInitialization(
            Object bean,
            String beanName
    );

    Object postProcessAfterInitialization(
            Object bean,
            String beanName
    );
}
```

실제 인터페이스에는 기본 구현과 Nullability 관련 선언 등이 포함될 수 있습니다.

핵심은 Bean 초기화 과정에 개입할 수 있다는 점입니다.

예를 들어 다음과 같은 처리가 가능합니다.

```text
Bean 생성
    |
    v
의존성 주입
    |
    v
초기화 전처리
    |
    v
초기화
    |
    v
초기화 후처리
    |
    v
최종 Bean 참조
```

Spring AOP는 이러한 확장 지점을 활용하여 Proxy를 생성할 수 있습니다.

---

### AbstractAutoProxyCreator란?

Spring의 자동 Proxy 생성 기능을 이해할 때 중요한 클래스입니다.

```java
AbstractAutoProxyCreator
```

이 클래스는 AOP 적용 대상 Bean을 찾아 필요한 경우 Proxy로 감싸는 역할을 수행합니다.

일반적인 흐름은 다음과 같습니다.

```text
Bean 생성 완료
       |
       v
BeanPostProcessor
       |
       v
AbstractAutoProxyCreator
       |
       v
AOP 적용 대상 검사
       |
       +-- 적용 대상 아님
       |       |
       |       v
       |    원본 반환
       |
       +-- 적용 대상
               |
               v
         Proxy 생성
               |
               v
         Proxy 반환
```

내부적으로 중요한 메서드 중 하나는 다음과 같습니다.

```java
wrapIfNecessary(...)
```

이름 그대로 해당 Bean을 Proxy로 감싸야 하는지 판단하는 역할과 관련됩니다.

개념적인 흐름은 다음과 같습니다.

```java
public Object postProcessAfterInitialization(
        Object bean,
        String beanName
) {

    if (proxyRequired(bean)) {

        return createProxy(bean);

    }

    return bean;
}
```

이 코드는 원리를 표현한 의사 코드입니다.

실제 `AbstractAutoProxyCreator`는 Advisor 검색, 캐시, 조기 Proxy 참조 등 더 많은 처리를 수행합니다.

또한 특정 Bean의 경우 인스턴스 생성 전 단계에서 Proxy가 만들어지는 경로도 존재합니다.

따라서 모든 Proxy가 초기화 이후에만 생성된다고 일반화해서는 안 됩니다.

Spring 공식 Javadoc에서도 이 클래스가 적절한 Bean을 AOP Proxy로 감싸는 BeanPostProcessor임을 설명합니다.

---

### 8. Spring Container가 실제로 주입하는 객체는 무엇일까?

다음 Controller를 생각해 보겠습니다.

```java
@RestController
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(
            ReservationService reservationService
    ) {
        this.reservationService = reservationService;
    }
}
```

개발자가 보기에는 `ReservationService`를 주입받고 있습니다.

하지만 런타임에는 다음과 같은 구조일 수 있습니다.

```text
ReservationController
         |
         v
ReservationService Proxy
         |
         v
ReservationService Target
```

Controller가 주입받는 객체는 Proxy입니다.

Proxy가 실제 Target 객체를 참조합니다.

따라서 Controller가 다음 메서드를 호출하면

```java
reservationService.create();
```

실제 실행은 다음과 같은 순서로 진행될 수 있습니다.

```text
Controller
    |
    v
Proxy.create()
    |
    v
Interceptor Chain
    |
    v
Target.create()
```

이때 Proxy가 존재하는지, 어떤 방식의 Proxy인지 확인하는 방법도 있습니다.

---

### 9. AopUtils로 Proxy 객체 확인하기

Spring AOP는 Proxy의 종류를 확인할 수 있는 유틸리티를 제공합니다.

대표적으로 다음 메서드를 사용할 수 있습니다.

```java
AopUtils.isAopProxy(bean)
```

```java
AopUtils.isJdkDynamicProxy(bean)
```

```java
AopUtils.isCglibProxy(bean)
```

```java
AopUtils.getTargetClass(bean)
```

예를 들어 다음과 같이 작성할 수 있습니다.

```java
@Component
public class ProxyInspector implements CommandLineRunner {

    private final ReservationService reservationService;

    public ProxyInspector(
            ReservationService reservationService
    ) {
        this.reservationService = reservationService;
    }

    @Override
    public void run(String... args) {

        System.out.println(
                "Bean Class: "
                        + reservationService.getClass().getName()
        );

        System.out.println(
                "Is AOP Proxy: "
                        + AopUtils.isAopProxy(reservationService)
        );

        System.out.println(
                "Is JDK Proxy: "
                        + AopUtils.isJdkDynamicProxy(reservationService)
        );

        System.out.println(
                "Is CGLIB Proxy: "
                        + AopUtils.isCglibProxy(reservationService)
        );

        System.out.println(
                "Target Class: "
                        + AopUtils.getTargetClass(reservationService)
        );
    }
}
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.aop.support.AopUtils;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
```

Spring Boot에서 CGLIB 기반 Proxy가 생성되었다면 다음과 유사한 결과를 확인할 수 있습니다.

```text
Bean Class: com.example.ReservationService$$SpringCGLIB$$0

Is AOP Proxy: true

Is JDK Proxy: false

Is CGLIB Proxy: true

Target Class: class com.example.ReservationService
```

클래스 이름의 세부 형식은 Spring 버전과 런타임 환경에 따라 달라질 수 있습니다.

여기서 중요한 것은 다음 두 값이 다르다는 것입니다.

```text
Bean Class

ReservationService$$SpringCGLIB$$0
```

```text
Target Class

ReservationService
```

즉, Spring Container에서 제공하는 Bean 참조는 Proxy이고 실제 비즈니스 객체의 타입은 별도로 존재합니다.

---

### 10. Proxy가 메서드 호출을 받으면 무엇을 할까?

지금까지 Proxy의 생성 과정을 살펴보았습니다.

이제 실제 메서드 호출 과정을 알아보겠습니다.

예를 들어 다음 메서드가 있습니다.

```java
@Transactional
public void createReservation() {
    reservationRepository.save(...);
}
```

외부에서 이 메서드를 호출하면 다음 흐름이 시작됩니다.

```text
Client
   |
   v
Proxy
   |
   v
Interceptor Chain
   |
   v
Target Method
```

그런데 여기서 중요한 질문이 있습니다.

**Proxy는 어떤 부가 기능을 어떤 순서로 실행해야 하는지 어떻게 알 수 있을까요?**

이때 등장하는 개념이 Advisor와 Interceptor Chain입니다.

---

### Advisor란?

Advisor는 Pointcut과 Advice를 결합한 구조입니다.

```text
Advisor
   |
   |-- Pointcut
   |
   └-- Advice
```

Pointcut은 부가 기능을 적용할 메서드를 결정합니다.

Advice는 실제 실행할 부가 기능입니다.

예를 들어 다음과 같이 생각할 수 있습니다.

```text
Pointcut

@Transactional이 적용된 메서드
```

```text
Advice

TransactionInterceptor
```

실제 Spring 트랜잭션 인프라에서는 `TransactionAttributeSourceAdvisor`와 `TransactionInterceptor` 등이 사용됩니다.

따라서 Spring은 호출되는 메서드에 어떤 Interceptor가 필요한지 판단하고 실행 체인을 구성할 수 있습니다.

---

### 11. MethodInterceptor란?

MethodInterceptor는 메서드 호출을 가로채 부가 기능을 실행할 수 있도록 하는 인터페이스입니다.

핵심 메서드는 다음과 같습니다.

```java
Object invoke(MethodInvocation invocation) throws Throwable;
```

여기서 `MethodInvocation`은 현재 메서드 호출과 관련된 정보를 제공합니다.

대표적으로 다음 정보를 얻을 수 있습니다.

```java
invocation.getMethod()
```

현재 호출된 메서드입니다.

```java
invocation.getArguments()
```

메서드에 전달된 인자입니다.

```java
invocation.proceed()
```

다음 Interceptor 또는 실제 Target 메서드로 실행을 진행합니다.

가장 중요한 메서드는 `proceed()`입니다.

---

### MethodInterceptor 직접 구현하기

Spring에서 제공하는 `ProxyFactory`를 이용하면 Proxy와 Interceptor의 기본 동작을 직접 확인할 수 있습니다.

먼저 실제 비즈니스 객체를 작성합니다.

```java
public class GreetingService {

    public String greet(String name) {

        System.out.println("Target 실행");

        return "Hello " + name;
    }
}
```

이제 Proxy를 생성하겠습니다.

```java
import org.aopalliance.intercept.MethodInterceptor;
import org.springframework.aop.framework.ProxyFactory;

public class ProxyFactoryExample {

    public static void main(String[] args) {

        GreetingService target = new GreetingService();

        ProxyFactory factory = new ProxyFactory(target);

        factory.setProxyTargetClass(true);

        factory.addAdvice((MethodInterceptor) invocation -> {

            System.out.println("Before");

            try {

                Object result = invocation.proceed();

                System.out.println("After Success");

                return result;

            } catch (Throwable exception) {

                System.out.println("After Failure");

                throw exception;
            }
        });

        GreetingService proxy =
                (GreetingService) factory.getProxy();

        String result = proxy.greet("Spring");

        System.out.println(result);
    }
}
```

실행 결과는 다음과 같습니다.

```text
Before

Target 실행

After Success

Hello Spring
```

이 예제에서는 다음 코드가 가장 중요합니다.

```java
Object result = invocation.proceed();
```

이 코드가 실행되면 다음 Interceptor로 진행하거나 마지막에 실제 Target 메서드를 호출합니다.

따라서 `proceed()` 이전에 작성한 코드는 전처리 역할을 수행할 수 있습니다.

반대로 `proceed()` 이후에 작성한 코드는 정상 반환 시 후처리 역할을 수행합니다.

예외 처리는 `catch`나 `finally` 등을 통해 별도로 구성할 수 있습니다.

---

### 12. Interceptor Chain은 어떻게 실행될까?

실제 Spring AOP에서는 하나의 메서드에 여러 Interceptor가 적용될 수 있습니다.

예를 들어 다음 메서드를 생각해 보겠습니다.

```java
@Transactional
@Cacheable(cacheNames = "reservations", key = "#id")
public Reservation findById(Long id) {
    return reservationRepository.findById(id)
            .orElseThrow();
}
```

이 메서드에는 트랜잭션과 캐시 기능이 함께 적용될 수 있습니다.

그러면 여러 Interceptor가 하나의 체인을 구성합니다.

개념적으로 다음과 같습니다.

```text
Client
   |
   v
Proxy
   |
   v
Interceptor A
   |
   v
Interceptor B
   |
   v
Target Method
```

각 Interceptor는 `proceed()`를 호출하여 다음 단계로 진행합니다.

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
public Object invoke(MethodInvocation invocation) throws Throwable {

    System.out.println("Before");

    try {

        return invocation.proceed();

    } finally {

        System.out.println("After");
    }
}
```

Interceptor가 두 개라면 다음과 같은 실행 구조가 만들어질 수 있습니다.

```text
Interceptor A
    |
    | Before A
    |
    v
Interceptor B
    |
    | Before B
    |
    v
Target Method
    |
    v
Interceptor B
    |
    | After B
    |
    v
Interceptor A
    |
    | After A
```

실행 순서를 출력하면 다음과 같습니다.

```text
Before A

Before B

Target Method

After B

After A
```

이 구조는 중첩된 함수 호출과 비슷합니다.

따라서 여러 Interceptor가 재귀적인 호출 형태로 실행될 수 있습니다.

---

### ReflectiveMethodInvocation이란?

Spring AOP에서 Interceptor Chain의 실행을 이해할 때 중요한 클래스입니다.

```java
ReflectiveMethodInvocation
```

이 클래스는 `MethodInvocation`의 Spring 구현체입니다.

대표적으로 다음 정보를 관리합니다.

- 현재 호출하는 Proxy
- 실제 Target
- 메서드
- 메서드 인자
- 실행할 Interceptor 목록
- 현재 실행한 Interceptor 위치

핵심 메서드는 다음과 같습니다.

```java
proceed()
```

개념적인 내부 동작은 다음과 같습니다.

```java
public Object proceed() throws Throwable {

    if (hasNoMoreInterceptors()) {

        return invokeTargetMethod();

    }

    MethodInterceptor interceptor = nextInterceptor();

    return interceptor.invoke(this);
}
```

이 코드는 실제 Spring Framework 소스를 단순화한 의사 코드입니다.

실제 구현에서는 동적인 Method Matcher와 Interceptor 목록을 함께 처리합니다.

중요한 것은 다음과 같습니다.

**더 이상 실행할 Interceptor가 없으면 실제 Target 메서드가 실행됩니다.**

반대로 아직 Interceptor가 남아 있다면 해당 Interceptor의 `invoke()`를 호출합니다.

그리고 각 Interceptor는 다시 `proceed()`를 호출하여 다음 단계로 진행할 수 있습니다.

Spring 공식 Javadoc에서도 `ReflectiveMethodInvocation`이 메서드 호출과 Interceptor 실행을 관리하는 구조임을 확인할 수 있습니다.

---

### 13. Spring AOP의 실제 호출 흐름

일반적인 CGLIB Proxy를 기준으로 내부 흐름을 단순화하면 다음과 같습니다.

```text
ReservationService Proxy
        |
        v
CGLIB Method Interceptor
        |
        v
Target 조회
        |
        v
Interceptor Chain 조회
        |
        +-- Chain 없음
        |       |
        |       v
        |   Target Method 호출
        |
        +-- Chain 존재
                |
                v
        MethodInvocation 생성
                |
                v
             proceed()
                |
                v
        Interceptor 1
                |
                v
        Interceptor 2
                |
                v
        Target Method 호출
```

이 과정에서 중요한 내부 구성요소는 다음과 같습니다.

| 구성요소 | 역할 |
|---|---|
| `CglibAopProxy` | CGLIB 기반 Proxy 구성 |
| `TargetSource` | 실제 호출 대상 제공 |
| `AdvisorChainFactory` | 적용할 Interceptor Chain 결정 |
| `ReflectiveMethodInvocation` | Interceptor 실행 흐름 관리 |
| `MethodInterceptor` | 부가 기능 실행 |
| Target Method | 실제 비즈니스 로직 실행 |

이 구조가 Spring AOP의 핵심입니다.

그리고 `@Transactional`, `@Cacheable`, `@Async`도 이러한 Proxy 기반 호출 구조를 활용합니다.

다만 비동기 처리 등은 전용 BeanPostProcessor와 Advisor 구성 방식에 차이가 있을 수 있으므로 모든 어노테이션이 정확히 동일한 Proxy 생성 경로를 사용한다고 단정해서는 안 됩니다.

---

### 14. @Transactional은 Proxy를 통해 어떻게 동작할까?

이제 실제 Spring의 트랜잭션 처리 과정을 살펴보겠습니다.

다음 Service가 있다고 가정하겠습니다.

```java
@Service
public class ReservationService {

    private final ReservationRepository reservationRepository;

    public ReservationService(
            ReservationRepository reservationRepository
    ) {
        this.reservationRepository = reservationRepository;
    }

    @Transactional
    public void create(Reservation reservation) {

        reservationRepository.save(reservation);

    }
}
```

이 메서드를 외부에서 호출합니다.

```java
reservationService.create(reservation);
```

Proxy를 통과하는 경우 다음과 같은 흐름으로 처리될 수 있습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant P as Proxy
    participant T as TransactionInterceptor
    participant S as ReservationService
    participant R as Repository
    participant DB as Database

    C->>P: create()

    P->>T: invoke()

    T->>T: 트랜잭션 정책 확인

    T->>T: 트랜잭션 시작 또는 참여

    T->>S: create()

    S->>R: save()

    R->>DB: INSERT

    DB-->>R: 결과

    R-->>S: 반환

    S-->>T: 정상 반환

    T->>T: Commit

    T-->>P: 반환

    P-->>C: 반환
```

여기서 핵심적인 Interceptor가 다음 클래스입니다.

```java
TransactionInterceptor
```

이 클래스는 `TransactionAspectSupport`의 기능을 활용하여 트랜잭션 처리를 수행합니다.

주요 작업은 다음과 같습니다.

1. 현재 메서드의 트랜잭션 속성을 확인합니다.
2. 적절한 TransactionManager를 결정합니다.
3. 전파 속성에 따라 트랜잭션을 시작하거나 기존 트랜잭션에 참여합니다.
4. 실제 Target 메서드를 호출합니다.
5. 정상 종료 및 예외 상황에 따라 트랜잭션을 완료합니다.

중요한 것은 메서드가 호출될 때마다 무조건 새로운 트랜잭션이 생성되는 것은 아니라는 점입니다.

예를 들어 다음 설정이 있습니다.

```java
@Transactional(propagation = Propagation.REQUIRED)
```

`REQUIRED`는 기존 트랜잭션이 있다면 참여하고, 없다면 새 트랜잭션을 시작하는 전파 방식입니다.

따라서 Proxy를 통과한다고 항상 별도의 물리적 트랜잭션이 만들어지는 것은 아닙니다.

---

### @Transactional의 롤백 조건

다음과 같이 이해하는 경우가 있습니다.

```text
정상 종료

→ Commit
```

```text
예외 발생

→ Rollback
```

하지만 실제로는 예외의 종류와 트랜잭션 설정에 따라 달라집니다.

Spring Framework의 기본 설정에서는 일반적으로 다음과 같이 처리됩니다.

| 예외 | 기본 롤백 동작 |
|---|---|
| `RuntimeException` | 롤백 |
| `Error` | 롤백 |
| Checked Exception | 기본적으로 롤백하지 않음 |

예를 들어 다음 메서드가 있습니다.

```java
@Transactional
public void process() throws IOException {

    repository.save(...);

    throw new IOException("외부 시스템 오류");
}
```

일반적인 기본 설정에서는 `IOException` 같은 Checked Exception이 발생했다고 반드시 롤백되는 것은 아닙니다.

필요하다면 다음과 같이 설정할 수 있습니다.

```java
@Transactional(rollbackFor = Exception.class)
```

또한 메서드 내부에서 예외를 잡고 정상적으로 반환하면 TransactionInterceptor는 해당 예외를 관측하지 못할 수 있습니다.

```java
@Transactional
public void process() {

    try {

        repository.save(...);

        externalClient.call();

    } catch (Exception exception) {

        log.error("외부 시스템 호출 실패", exception);

    }
}
```

이 경우 별도의 rollback-only 설정이나 다른 트랜잭션 실패가 없다면 커밋이 시도될 수 있습니다.

따라서 트랜잭션의 동작은 단순히 어노테이션 존재 여부뿐 아니라 예외 처리 방식에 따라서도 달라집니다.

Spring Framework 공식 문서에서도 기본 롤백 정책과 예외 규칙을 구분해 설명합니다.

---

### 15. @Cacheable은 어떻게 동작할까?

다음 메서드를 생각해 보겠습니다.

```java
@Cacheable(cacheNames = "products", key = "#id")
public Product findProduct(Long id) {

    return productRepository.findById(id)
            .orElseThrow();
}
```

캐시 기능이 활성화되어 있고 해당 호출이 Proxy를 통과한다면 Spring은 메서드 실행 전에 캐시를 확인할 수 있습니다.

```mermaid
flowchart TD
    A["Client"]

    B["Spring Proxy"]

    C["CacheInterceptor"]

    D{"캐시에 값이 있는가?"}

    E["캐시 값 반환"]

    F["Target Method 실행"]

    G["Repository 조회"]

    H["결과를 캐시에 저장"]

    A --> B
    B --> C
    C --> D

    D -->|"있음"| E

    D -->|"없음"| F

    F --> G
    G --> H
    H --> E
```

여기서 중요한 클래스는 다음과 같습니다.

```java
CacheInterceptor
```

일반적인 흐름은 다음과 같습니다.

```text
Proxy
  |
  v
CacheInterceptor
  |
  v
Cache 조회
  |
  +-- Cache Hit
  |       |
  |       v
  |   기존 값 반환
  |
  +-- Cache Miss
          |
          v
      Target 실행
          |
          v
      결과 캐싱
          |
          v
      결과 반환
```

따라서 캐시에 값이 존재하는 경우 실제 Target 메서드가 호출되지 않을 수 있습니다.

이것이 `@Cacheable`의 중요한 특징입니다.

참고로 Spring Boot에서 캐시 관련 어노테이션을 실제로 활성화하려면 일반적으로 `@EnableCaching`을 사용해야 합니다.

```java
@Configuration
@EnableCaching
public class CacheConfig {
}
```

어노테이션을 메서드에 선언하는 것만으로 모든 프로젝트에서 캐시가 자동 활성화되는 것은 아닙니다.

---

### 16. @Async는 어떻게 동작할까?

다음 메서드를 생각해 보겠습니다.

```java
@Async
public CompletableFuture<String> sendNotification() {

    String threadName = Thread.currentThread().getName();

    return CompletableFuture.completedFuture(threadName);
}
```

일반적인 동기 메서드는 호출한 스레드에서 실행됩니다.

```text
HTTP Request Thread
        |
        v
Service Method
        |
        v
Return
```

하지만 `@Async`가 활성화되어 있고 Proxy를 통과한다면 작업을 Executor에 위임할 수 있습니다.

```text
HTTP Request Thread
        |
        v
Proxy
        |
        v
Async Interceptor
        |
        v
Executor
        |
        v
Worker Thread
        |
        v
Target Method
```

이 과정에서 사용되는 주요 구성요소는 다음과 같습니다.

```java
AsyncExecutionInterceptor
```

실제로는 비동기 어노테이션 처리를 위한 `AsyncAnnotationBeanPostProcessor`와 관련 Advisor, Interceptor 등이 협력합니다.

비동기 처리를 활성화하려면 일반적으로 다음 설정이 필요합니다.

```java
@Configuration
@EnableAsync
public class AsyncConfig {
}
```

`@Async` 메서드는 Executor에 작업이 제출된 뒤 호출자에게 `Future`나 `CompletableFuture`를 반환할 수 있습니다.

다만 다음 사항을 구분해야 합니다.

**비동기 실행을 요청했다는 사실**

**실제 작업이 완료되었다는 사실**

두 가지는 다릅니다.

또한 작업 제출 자체에 시간이 소요되거나 Executor가 작업을 거부할 수도 있으므로 모든 상황에서 호출자가 아무런 지연 없이 즉시 반환된다고 보장할 수는 없습니다.

Spring 공식 문서에서도 `@Async`가 Executor를 통해 메서드 호출을 비동기적으로 처리하는 방식을 설명합니다.

---

### @Transactional, @Cacheable, @Async의 공통점과 차이

| 구분 | @Transactional | @Cacheable | @Async |
|---|---|---|---|
| 주요 목적 | 트랜잭션 관리 | 캐시 처리 | 비동기 실행 |
| 대표적인 Interceptor | TransactionInterceptor | CacheInterceptor | AsyncExecutionInterceptor |
| 실행 전 처리 | 트랜잭션 시작 또는 참여 | 캐시 조회 | Executor에 작업 제출 |
| Target 실행 생략 | 일반적으로 실행 | Cache Hit이면 생략 가능 | 실행 자체를 생략하는 기능은 아님 |
| 실행 스레드 | 일반적으로 호출 스레드 | 일반적으로 호출 스레드 | Executor의 스레드 |
| 주요 주의사항 | 트랜잭션 경계 | 캐시 정합성 | 스레드 및 예외 처리 |
| Self-invocation | 영향받음 | 영향받음 | 영향받음 |

세 기능은 모두 Proxy 기반 메서드 호출이라는 공통 구조를 활용할 수 있습니다.

하지만 실제 처리 방식은 서로 다릅니다.

따라서 동일한 어노테이션 처리 구조라고 해서 모든 실행 특성이 같다고 이해해서는 안 됩니다.

---

### 17. Self-invocation이란?

이제 Spring Proxy에서 가장 중요한 주의사항을 살펴보겠습니다.

**Self-invocation**은 객체 내부의 메서드가 같은 객체의 다른 메서드를 호출하는 것을 의미합니다.

예를 들어 다음과 같은 코드가 있습니다.

```java
@Service
public class ReservationService {

    public void process() {

        create();

    }

    @Transactional
    public void create() {

        // 예약 생성
    }
}
```

외부에서 `process()`를 호출합니다.

```java
reservationService.process();
```

이때 내부에서 `create()`를 호출합니다.

```java
create();
```

이 호출은 다음과 같은 코드와 같습니다.

```java
this.create();
```

여기서 중요한 것은 `this`가 가리키는 객체입니다.

일반적인 Spring Proxy 기반 AOP 구조에서는 Target 메서드 내부의 `this`는 실제 Target 객체를 가리킵니다.

따라서 내부 호출은 Proxy를 거치지 않습니다.

---

### Self-invocation이 발생하는 구조

정상적인 외부 호출부터 살펴보겠습니다.

```text
Controller
    |
    v
Proxy.create()
    |
    v
TransactionInterceptor
    |
    v
Target.create()
```

이 경우 Proxy를 통과하므로 트랜잭션 처리가 적용될 수 있습니다.

반면 다음 호출을 생각해 보겠습니다.

```java
reservationService.process();
```

호출 흐름은 다음과 같습니다.

```text
Controller
    |
    v
Proxy.process()
    |
    v
Target.process()
    |
    v
this.create()
    |
    v
Target.create()
```

여기서 `Target.process()` 내부의 `this.create()`는 Proxy를 다시 호출하지 않습니다.

따라서 `create()` 메서드에 적용해야 할 TransactionInterceptor가 실행되지 않습니다.

다이어그램으로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Controller"]

    B["ReservationService Proxy"]

    C["Target.process()"]

    D["this.create()"]

    E["Target.create()"]

    F["TransactionInterceptor"]

    A --> B
    B --> C
    C --> D
    D --> E

    B -. "create()를 Proxy로 직접 호출하면 적용" .-> F

    F -.-> E
```

실제 내부 호출은 다음 경로를 사용합니다.

```text
Target.process()

→ this.create()

→ Target.create()
```

따라서 Proxy의 Interceptor Chain을 거치지 않습니다.

**이것이 Self-invocation 문제의 본질입니다.**

Spring 공식 문서도 Target 객체 내부에서 `this`를 통해 호출하는 메서드는 Proxy를 우회하므로 Advice가 실행되지 않는다고 명시합니다.

---

### CGLIB을 사용하면 Self-invocation 문제가 해결될까?

그렇지 않습니다.

CGLIB은 대상 클래스를 상속하여 Proxy를 생성합니다.

따라서 상속 구조만 생각하면 내부 메서드 호출 역시 Proxy에서 가로챌 수 있을 것처럼 느껴질 수 있습니다.

하지만 일반적인 Spring AOP는 Proxy 객체와 Target 객체를 구분합니다.

외부 호출은 Proxy를 거쳐 Target으로 위임됩니다.

그리고 Target 내부의 `this` 호출은 Target 객체 자신의 메서드를 호출합니다.

따라서 JDK Dynamic Proxy뿐 아니라 CGLIB Proxy에서도 Self-invocation 문제가 발생할 수 있습니다.

정리하면 다음과 같습니다.

| 호출 방식 | JDK Dynamic Proxy | CGLIB Proxy |
|---|---|---|
| 외부에서 Proxy 메서드 호출 | Advice 적용 가능 | Advice 적용 가능 |
| Target 내부에서 `this.method()` 호출 | Advice 우회 | Advice 우회 |
| 다른 Spring Bean의 Proxy 호출 | Advice 적용 가능 | Advice 적용 가능 |

따라서 다음과 같은 오해를 피해야 합니다.

> CGLIB은 상속 기반이므로 내부 메서드 호출에서도 @Transactional이 적용된다.

일반적인 Spring AOP에서는 올바른 설명이 아닙니다.

중요한 기준은 Proxy 생성 방식보다 **실제 호출이 Proxy를 통과했는지**입니다.

---

### 18. Self-invocation과 트랜잭션의 더 중요한 문제

다음 코드를 살펴보겠습니다.

```java
@Service
public class PaymentService {

    @Transactional
    public void processPayment() {

        savePayment();

    }

    @Transactional(
            propagation = Propagation.REQUIRES_NEW
    )
    public void savePayment() {

        // 결제 내역 저장
    }
}
```

개발자는 다음과 같은 동작을 기대할 수 있습니다.

```text
processPayment()

기존 트랜잭션 시작
        |
        v
savePayment()

새로운 독립 트랜잭션 시작
```

하지만 실제로는 어떻게 될까요?

`processPayment()`가 Proxy를 통과하여 실행되었다고 가정하겠습니다.

그러면 외부 메서드의 트랜잭션이 시작됩니다.

이후 내부에서 다음 메서드를 호출합니다.

```java
savePayment();
```

이 호출은 Self-invocation입니다.

따라서 `savePayment()`에 선언한 `REQUIRES_NEW`가 적용되지 않습니다.

실제 실행은 다음과 같은 흐름이 될 수 있습니다.

```text
Proxy.processPayment()
        |
        v
TransactionInterceptor
        |
        v
기존 트랜잭션 시작
        |
        v
Target.processPayment()
        |
        v
this.savePayment()
        |
        v
기존 트랜잭션 안에서 실행
```

여기서 특히 주의해야 할 부분이 있습니다.

`savePayment()` 내부에서 다음 코드를 호출하면 어떻게 될까요?

```java
TransactionSynchronizationManager
        .isActualTransactionActive();
```

결과가 `true`일 수 있습니다.

왜냐하면 외부 `processPayment()`에서 이미 트랜잭션이 시작되었기 때문입니다.

하지만 그렇다고 `savePayment()`의 `REQUIRES_NEW` 설정이 적용되었다는 뜻은 아닙니다.

**트랜잭션이 활성화되어 있다는 사실과 현재 메서드의 @Transactional 설정이 실제로 적용되었다는 사실은 다릅니다.**

이 차이는 트랜잭션 전파와 장애 처리에서 매우 중요합니다.

Spring의 트랜잭션 전파 문서도 `REQUIRED`와 `REQUIRES_NEW`가 실제 물리적 트랜잭션을 다루는 방식이 다르다고 설명합니다.

---

### 예제

### Spring Boot에서 Proxy와 Self-invocation 직접 확인하기

이번에는 실제 Spring Boot 애플리케이션에서 Proxy가 어떻게 동작하는지 확인하겠습니다.

다음 네 가지를 검증하겠습니다.

1. Spring이 실제로 Proxy 객체를 생성하는지 확인합니다.
2. 외부 호출과 내부 호출에서 트랜잭션 동작이 달라지는지 확인합니다.
3. `@Cacheable`이 Self-invocation에서 적용되지 않는지 확인합니다.
4. `@Async`가 Self-invocation에서 적용되지 않는지 확인합니다.

예제는 Java 21과 Spring Boot 3.5.x 계열의 API를 기준으로 작성합니다.

재현 가능한 의존성 예시를 위해 Spring Boot 버전은 3.5.0으로 고정하겠습니다.

---

### 1. 프로젝트 구조

```text
spring-proxy-example
│
├── build.gradle
│
├── settings.gradle
│
└── src
    ├── main
    │   ├── java
    │   │   └── com.example.proxy
    │   │       ├── ProxyApplication.java
    │   │       ├── ProxyDemoService.java
    │   │       ├── ProxyInspectionRunner.java
    │   │       └── AsyncConfig.java
    │   │
    │   └── resources
    │       └── application.yml
    │
    └── test
        └── java
            └── com.example.proxy
                └── ProxyDemoServiceTest.java
```

---

### 2. build.gradle

```groovy
plugins {
    id 'java'
    id 'org.springframework.boot' version '3.5.0'
    id 'io.spring.dependency-management' version '1.1.7'
}

group = 'com.example'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter'
    implementation 'org.springframework.boot:spring-boot-starter-aop'
    implementation 'org.springframework.boot:spring-boot-starter-jdbc'
    implementation 'org.springframework.boot:spring-boot-starter-cache'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

각 의존성의 목적은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter | 기본 Spring Boot 환경 |
| spring-boot-starter-aop | Spring AOP 기능 |
| spring-boot-starter-jdbc | JDBC 및 트랜잭션 관리 |
| spring-boot-starter-cache | Spring Cache 추상화 |
| H2 | 테스트용 데이터베이스 |
| spring-boot-starter-test | JUnit 및 Spring 테스트 |

트랜잭션이 실제로 활성화되는지 확인하기 위해 JDBC와 H2를 사용하겠습니다.

여기서 주의할 점이 있습니다.

**`@Transactional`을 적용하기 위해 반드시 `spring-boot-starter-aop`을 직접 추가해야 하는 것은 아닙니다.**

Spring의 트랜잭션 기능 자체는 관련 트랜잭션 인프라를 통해 제공됩니다.

이번 예제에서 `spring-boot-starter-aop`을 추가한 이유는 Spring AOP의 Proxy 구조와 관련 기능을 함께 실험하기 위해서입니다.

---

### 3. application.yml

```yaml
spring:
  datasource:
    url: jdbc:h2:mem:proxydb;DB_CLOSE_DELAY=-1
    driver-class-name: org.h2.Driver
    username: sa
    password:

  aop:
    proxy-target-class: true

  cache:
    type: simple

logging:
  level:
    org.springframework.transaction.interceptor: TRACE
    org.springframework.aop: DEBUG
```

주요 설정을 살펴보겠습니다.

#### spring.aop.proxy-target-class

```yaml
spring:
  aop:
    proxy-target-class: true
```

클래스 기반 Proxy를 사용하도록 지정합니다.

#### spring.cache.type

```yaml
spring:
  cache:
    type: simple
```

간단한 인메모리 캐시를 사용하도록 설정합니다.

이 예제에서는 Redis 같은 외부 캐시 서버가 필요하지 않습니다.

#### Transaction Logging

```yaml
logging:
  level:
    org.springframework.transaction.interceptor: TRACE
```

트랜잭션 Interceptor와 관련된 로그를 자세히 확인하도록 설정합니다.

실제 출력 내용은 Spring Framework 버전에 따라 달라질 수 있습니다.

---

### 4. Spring Boot 애플리케이션 구성

#### ProxyApplication.java

```java
package com.example.proxy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.scheduling.annotation.EnableAsync;

@EnableCaching
@EnableAsync
@SpringBootApplication
public class ProxyApplication {

    public static void main(String[] args) {

        SpringApplication.run(
                ProxyApplication.class,
                args
        );
    }
}
```

이번 예제에서는 다음 기능을 활성화했습니다.

```java
@EnableCaching
```

캐시 어노테이션 처리를 활성화합니다.

```java
@EnableAsync
```

비동기 어노테이션 처리를 활성화합니다.

트랜잭션 관련 설정은 JDBC 기반 TransactionManager가 자동 구성되는 Spring Boot 환경을 활용하겠습니다.

---

### 5. Async Executor 설정

비동기 처리에 사용할 Executor를 명시적으로 정의하겠습니다.

#### AsyncConfig.java

```java
package com.example.proxy;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
public class AsyncConfig {

    @Bean("proxyExecutor")
    public ThreadPoolTaskExecutor proxyExecutor() {

        ThreadPoolTaskExecutor executor =
                new ThreadPoolTaskExecutor();

        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(50);

        executor.setThreadNamePrefix("proxy-worker-");

        executor.initialize();

        return executor;
    }
}
```

이 설정을 통해 비동기 작업은 다음과 같은 이름의 스레드에서 실행될 수 있습니다.

```text
proxy-worker-1
```

이렇게 스레드 이름을 구분하면 비동기 처리 여부를 쉽게 확인할 수 있습니다.

---

### 6. ProxyDemoService 작성

이제 트랜잭션, 캐시, 비동기 처리를 한 번에 확인할 수 있는 Service를 작성하겠습니다.

#### ProxyDemoService.java

```java
package com.example.proxy;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.cache.annotation.Cacheable;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class ProxyDemoService {

    private final AtomicInteger sequence =
            new AtomicInteger();

    @Transactional
    public boolean transactionActive() {

        return TransactionSynchronizationManager
                .isActualTransactionActive();
    }

    public boolean selfCallTransactionActive() {

        return this.transactionActive();
    }

    @Cacheable(
            cacheNames = "products",
            key = "#id"
    )
    public String findProduct(Long id) {

        int count = sequence.incrementAndGet();

        return "product-" + id + "-" + count;
    }

    public String selfCallFindProduct(Long id) {

        return this.findProduct(id);
    }

    @Async("proxyExecutor")
    public CompletableFuture<String> asyncThread() {

        String threadName =
                Thread.currentThread().getName();

        return CompletableFuture.completedFuture(threadName);
    }

    public CompletableFuture<String> selfCallAsync() {

        return this.asyncThread();
    }
}
```

여기에는 세 가지 중요한 비교 대상이 있습니다.

#### 트랜잭션

```java
transactionActive()
```

외부에서 Proxy를 통과하여 호출할 수 있는 메서드입니다.

```java
selfCallTransactionActive()
```

같은 객체 내부에서 `transactionActive()`를 호출합니다.

#### 캐시

```java
findProduct()
```

`@Cacheable`이 선언된 메서드입니다.

```java
selfCallFindProduct()
```

내부에서 캐시 메서드를 직접 호출합니다.

#### 비동기

```java
asyncThread()
```

`@Async`가 선언된 메서드입니다.

```java
selfCallAsync()
```

내부에서 비동기 메서드를 직접 호출합니다.

이제 실제 동작을 확인하겠습니다.

---

### 7. ProxyInspectionRunner 작성

#### ProxyInspectionRunner.java

```java
package com.example.proxy;

import org.springframework.aop.support.AopUtils;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class ProxyInspectionRunner implements CommandLineRunner {

    private final ProxyDemoService service;

    public ProxyInspectionRunner(
            ProxyDemoService service
    ) {
        this.service = service;
    }

    @Override
    public void run(String... args) {

        inspectProxy();

        inspectTransaction();

        inspectCache();

        inspectAsync();
    }

    private void inspectProxy() {

        System.out.println("=== PROXY ===");

        System.out.println(
                "Bean Class: " + service.getClass().getName()
        );

        System.out.println(
                "Is Proxy: " + AopUtils.isAopProxy(service)
        );

        System.out.println(
                "Is CGLIB: " + AopUtils.isCglibProxy(service)
        );

        System.out.println(
                "Target Class: " + AopUtils.getTargetClass(service)
        );
    }

    private void inspectTransaction() {

        System.out.println("=== TRANSACTION ===");

        System.out.println(
                "External Call: "
                        + service.transactionActive()
        );

        System.out.println(
                "Self Invocation: "
                        + service.selfCallTransactionActive()
        );
    }

    private void inspectCache() {

        System.out.println("=== CACHE ===");

        System.out.println(service.findProduct(1L));

        System.out.println(service.findProduct(1L));

        System.out.println(service.selfCallFindProduct(2L));

        System.out.println(service.selfCallFindProduct(2L));
    }

    private void inspectAsync() {

        System.out.println("=== ASYNC ===");

        System.out.println(
                "Caller Thread: "
                        + Thread.currentThread().getName()
        );

        System.out.println(
                "External Call: "
                        + service.asyncThread().join()
        );

        System.out.println(
                "Self Invocation: "
                        + service.selfCallAsync().join()
        );
    }
}
```

이 코드는 Spring이 실제로 어떤 객체를 주입했는지 확인합니다.

또한 외부 호출과 내부 호출의 차이를 출력합니다.

---

### 8. 애플리케이션 실행

다음 명령어를 실행합니다.

```bash
./gradlew bootRun
```

정상적으로 실행되면 다음과 유사한 결과를 확인할 수 있습니다.

```text
=== PROXY ===

Bean Class: com.example.proxy.ProxyDemoService$$SpringCGLIB$$0

Is Proxy: true

Is CGLIB: true

Target Class: class com.example.proxy.ProxyDemoService


=== TRANSACTION ===

External Call: true

Self Invocation: false


=== CACHE ===

product-1-1

product-1-1

product-2-2

product-2-3


=== ASYNC ===

Caller Thread: main

External Call: proxy-worker-1

Self Invocation: main
```

위 출력은 주요 동작을 설명하기 위한 예상 결과입니다.

실제 로그 순서나 Proxy 클래스 이름, Worker 스레드의 번호는 실행 환경에 따라 달라질 수 있습니다.

이제 결과를 하나씩 분석하겠습니다.

---

### 9. 트랜잭션 실행 결과 분석

가장 중요한 부분은 다음입니다.

```text
External Call: true

Self Invocation: false
```

외부 호출에서는 다음 메서드를 직접 호출했습니다.

```java
service.transactionActive();
```

이 호출은 Proxy를 통과합니다.

따라서 TransactionInterceptor가 동작하고 트랜잭션이 활성화됩니다.

반면 다음 코드를 호출하면

```java
service.selfCallTransactionActive();
```

내부에서는 다음 메서드가 실행됩니다.

```java
this.transactionActive();
```

이 호출은 Proxy를 거치지 않습니다.

따라서 `transactionActive()`에 선언된 `@Transactional`이 적용되지 않습니다.

그리고 외부에서 활성화된 트랜잭션이 없는 상태라면 다음 결과가 나올 수 있습니다.

```text
false
```

여기서 확인할 수 있는 중요한 사실은 다음과 같습니다.

**같은 메서드라도 호출 경로에 따라 Spring AOP의 적용 여부가 달라질 수 있습니다.**

---

### 10. 캐시 실행 결과 분석

다음 결과를 보겠습니다.

```text
product-1-1

product-1-1
```

이 결과는 외부에서 다음 메서드를 두 번 호출했을 때 나타날 수 있습니다.

```java
service.findProduct(1L);
```

첫 번째 호출에서는 캐시에 데이터가 없습니다.

따라서 Target 메서드가 실행됩니다.

```text
Cache Miss
    |
    v
Target 실행
    |
    v
product-1-1
```

이후 결과가 캐시에 저장됩니다.

두 번째 호출에서는 동일한 캐시 키를 사용합니다.

```text
Cache Hit
    |
    v
product-1-1 반환
```

따라서 Target 메서드를 다시 실행하지 않고 기존 값을 반환합니다.

그런데 다음 결과를 보겠습니다.

```text
product-2-2

product-2-3
```

이 결과는 다음 메서드를 두 번 호출했을 때 나타날 수 있습니다.

```java
service.selfCallFindProduct(2L);
```

이 메서드 내부에서는 다음 코드가 실행됩니다.

```java
this.findProduct(id);
```

Proxy를 통과하지 않습니다.

따라서 CacheInterceptor가 적용되지 않습니다.

결과적으로 매번 Target 메서드가 실행되고 카운터가 증가합니다.

이것이 `@Cacheable`에서 발생하는 Self-invocation 문제입니다.

---

### 11. 비동기 실행 결과 분석

이번에는 다음 결과를 보겠습니다.

```text
Caller Thread: main

External Call: proxy-worker-1

Self Invocation: main
```

외부 호출에서는 다음 메서드를 사용했습니다.

```java
service.asyncThread();
```

Proxy를 통과하므로 비동기 Interceptor가 적용되고 Executor의 Worker Thread에서 실행됩니다.

반면 다음 코드는

```java
service.selfCallAsync();
```

내부에서 다음 메서드를 호출합니다.

```java
this.asyncThread();
```

Proxy를 우회합니다.

따라서 비동기 Interceptor가 실행되지 않고 호출한 스레드에서 메서드가 실행됩니다.

이 예제에서는 다음 스레드에서 실행된 것입니다.

```text
main
```

따라서 `@Async` 역시 Self-invocation의 영향을 받습니다.

이 차이는 실제 운영 환경에서 매우 중요합니다.

특히 HTTP 요청 처리 중 시간이 오래 걸리는 작업을 비동기로 실행하려고 했는데 Self-invocation으로 인해 동기 실행되는 문제가 발생할 수 있습니다.

---

### 12. JUnit으로 Proxy 동작 검증하기

이번에는 실제 테스트를 작성하겠습니다.

#### ProxyDemoServiceTest.java

```java
package com.example.proxy;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class ProxyDemoServiceTest {

    @Autowired
    private ProxyDemoService service;

    @Test
    void 외부_호출은_트랜잭션이_적용된다() {

        boolean active = service.transactionActive();

        assertThat(active).isTrue();
    }

    @Test
    void 내부_호출은_트랜잭션이_적용되지_않는다() {

        boolean active =
                service.selfCallTransactionActive();

        assertThat(active).isFalse();
    }

    @Test
    void 외부_호출은_캐시를_사용한다() {

        String first = service.findProduct(100L);

        String second = service.findProduct(100L);

        assertThat(second).isEqualTo(first);
    }

    @Test
    void 내부_호출은_캐시를_우회한다() {

        String first =
                service.selfCallFindProduct(200L);

        String second =
                service.selfCallFindProduct(200L);

        assertThat(second).isNotEqualTo(first);
    }

    @Test
    void 외부_호출은_비동기로_실행된다() throws Exception {

        String callerThread =
                Thread.currentThread().getName();

        String workerThread =
                service.asyncThread()
                        .get(5, TimeUnit.SECONDS);

        assertThat(workerThread)
                .isNotEqualTo(callerThread);

        assertThat(workerThread)
                .startsWith("proxy-worker-");
    }

    @Test
    void 내부_호출은_호출자_스레드에서_실행된다()
            throws Exception {

        String callerThread =
                Thread.currentThread().getName();

        String executedThread =
                service.selfCallAsync()
                        .get(5, TimeUnit.SECONDS);

        assertThat(executedThread)
                .isEqualTo(callerThread);
    }
}
```

테스트는 다음 명령으로 실행합니다.

```bash
./gradlew test
```

정상적으로 통과하면 다음과 같은 메시지를 확인할 수 있습니다.

```text
BUILD SUCCESSFUL
```

여기서 테스트 작성 시 주의할 점이 있습니다.

**Self-invocation으로 인해 트랜잭션이 적용되지 않는지 확인할 때 테스트 메서드 자체에 `@Transactional`을 선언하지 않는 것이 좋습니다.**

테스트 자체가 트랜잭션을 시작하면 내부 호출에서도 이미 활성화된 트랜잭션을 감지할 수 있기 때문입니다.

그 경우 Proxy 우회 여부를 잘못 판단할 수 있습니다.

---

### 구조

### 19. Self-invocation 문제를 해결하는 방법

Self-invocation을 해결하는 방법은 여러 가지가 있습니다.

대표적으로 다음 방법을 고려할 수 있습니다.

1. 메서드를 별도의 Spring Bean으로 분리합니다.
2. TransactionTemplate 같은 프로그래밍 방식의 API를 사용합니다.
3. Proxy 자체를 통해 다시 호출하도록 구성합니다.
4. AspectJ Weaving을 사용합니다.

이 가운데 일반적으로 가장 먼저 고려할 방법은 **별도의 Spring Bean으로 책임을 분리하는 것**입니다.

---

### 해결 방법 1. 별도의 Service로 분리하기

기존 코드를 살펴보겠습니다.

```java
@Service
public class ReservationService {

    public void process() {

        create();

    }

    @Transactional
    public void create() {

        // 예약 생성
    }
}
```

`create()`가 내부 호출이므로 트랜잭션이 적용되지 않습니다.

이제 책임을 분리하겠습니다.

```java
@Service
public class ReservationService {

    private final ReservationWriter reservationWriter;

    public ReservationService(
            ReservationWriter reservationWriter
    ) {
        this.reservationWriter = reservationWriter;
    }

    public void process() {

        reservationWriter.create();

    }
}
```

트랜잭션이 필요한 작업을 별도의 Bean으로 이동합니다.

```java
@Service
public class ReservationWriter {

    @Transactional
    public void create() {

        // 예약 생성
    }
}
```

이제 호출 구조는 다음과 같습니다.

```text
ReservationService
        |
        v
ReservationWriter Proxy
        |
        v
TransactionInterceptor
        |
        v
ReservationWriter Target
```

서로 다른 Bean 사이의 호출이므로 Proxy를 통과할 수 있습니다.

따라서 트랜잭션 처리가 적용됩니다.

#### 장점

- 책임이 명확하게 분리됩니다.
- Spring AOP의 동작 구조를 자연스럽게 활용합니다.
- 테스트하기 쉽습니다.
- Proxy를 직접 다룰 필요가 없습니다.

#### 단점

- Service 클래스가 추가됩니다.
- 책임을 잘못 나누면 불필요하게 클래스가 많아질 수 있습니다.

하지만 실제로 별도의 트랜잭션 경계가 필요한 작업이라면 독립적인 Application Service로 분리하는 것이 설계상 더 명확할 수 있습니다.

---

### 해결 방법 2. TransactionTemplate 사용하기

Proxy를 통한 선언적 트랜잭션 대신 프로그래밍 방식의 트랜잭션 관리를 사용할 수도 있습니다.

대표적인 도구는 다음과 같습니다.

```java
TransactionTemplate
```

예를 들어 다음과 같이 작성할 수 있습니다.

```java
@Service
public class ReservationService {

    private final TransactionTemplate transactionTemplate;

    private final ReservationRepository reservationRepository;

    public ReservationService(
            PlatformTransactionManager transactionManager,
            ReservationRepository reservationRepository
    ) {
        this.transactionTemplate =
                new TransactionTemplate(transactionManager);

        this.reservationRepository = reservationRepository;
    }

    public void process(Reservation reservation) {

        transactionTemplate.executeWithoutResult(status -> {

            reservationRepository.save(reservation);

        });
    }
}
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
```

이 방식에서는 다음 코드가 트랜잭션 경계를 명시적으로 생성합니다.

```java
transactionTemplate.executeWithoutResult(...)
```

따라서 Self-invocation으로 인해 트랜잭션 Advice가 적용되지 않는 문제와 별개로 트랜잭션을 관리할 수 있습니다.

또한 다음과 같이 전파 속성을 설정할 수 있습니다.

```java
transactionTemplate.setPropagationBehavior(
        TransactionDefinition.PROPAGATION_REQUIRES_NEW
);
```

다만 이 방식은 트랜잭션 처리 코드가 비즈니스 흐름에 더 직접적으로 드러납니다.

따라서 모든 트랜잭션을 TransactionTemplate으로 변경할 필요는 없습니다.

**특정 로직의 트랜잭션 경계를 명확하게 제어해야 하는 경우에 유용한 선택지입니다.**

---

### 해결 방법 3. 자기 자신의 Proxy를 주입받기

Spring Bean이 자신의 Proxy를 다시 호출하도록 구성할 수도 있습니다.

예를 들어 다음과 같은 구조입니다.

```java
@Service
public class ReservationService {

    private final ObjectProvider<ReservationService> selfProvider;

    public ReservationService(
            ObjectProvider<ReservationService> selfProvider
    ) {
        this.selfProvider = selfProvider;
    }

    public void process() {

        selfProvider.getObject().create();

    }

    @Transactional
    public void create() {

        // 예약 생성
    }
}
```

이 방식에서는 `this.create()` 대신 Spring Container가 제공하는 Bean 참조를 이용합니다.

해당 참조가 Proxy라면 호출이 Interceptor를 통과할 수 있습니다.

하지만 이 접근은 일반적으로 우선 추천할 방법은 아닙니다.

다음과 같은 문제가 발생할 수 있기 때문입니다.

- 자기 자신의 Proxy에 대한 의존성이 생깁니다.
- 코드가 Spring AOP의 구현 방식에 더 강하게 결합됩니다.
- 객체 간 책임 분리가 모호해질 수 있습니다.
- Proxy가 적용되지 않는 설정에서는 기대한 결과가 달라질 수 있습니다.

따라서 가능하다면 별도의 Bean으로 책임을 분리하는 접근을 먼저 고려하는 것이 좋습니다.

---

### 해결 방법 4. AopContext.currentProxy() 사용하기

Spring AOP는 현재 Proxy를 조회할 수 있는 기능도 제공합니다.

```java
AopContext.currentProxy()
```

다음과 같은 코드가 가능합니다.

```java
((ReservationService) AopContext.currentProxy()).create();
```

하지만 이 방식에는 제약이 있습니다.

Proxy를 노출하도록 별도의 설정이 필요합니다.

또한 Proxy를 통과한 호출 문맥에서만 현재 Proxy를 조회할 수 있습니다.

일반적인 Java 객체 내부에서 아무 때나 호출할 수 있는 기능이 아닙니다.

그리고 코드가 Spring AOP에 강하게 의존하게 됩니다.

따라서 특별한 이유가 없다면 이 방식을 기본적인 해결책으로 선택하는 것은 권장하기 어렵습니다.

Spring 공식 문서 역시 Self-invocation 문제를 해결할 때 자기 Proxy를 직접 참조하는 것보다 구조적인 리팩터링을 우선 고려하도록 안내합니다.

---

### 해결 방법 5. AspectJ Weaving

Spring AOP는 기본적으로 Proxy 기반입니다.

따라서 호출이 Proxy를 우회하면 Advice가 적용되지 않습니다.

반면 AspectJ는 바이트코드 Weaving 등을 통해 더 다양한 실행 지점에 Advice를 적용할 수 있습니다.

개념적으로 다음과 같습니다.

```text
Spring AOP

Client
  |
  v
Proxy
  |
  v
Target
```

```text
AspectJ Weaving

Target의 실행 코드에
Advice 동작을 결합
```

AspectJ Weaving을 사용하면 Proxy 기반 Self-invocation 제약을 피할 수 있습니다.

하지만 다음과 같은 추가 복잡성이 발생할 수 있습니다.

- 빌드 설정
- Weaving 구성
- 로딩 환경
- 디버깅
- 운영 복잡성

따라서 Self-invocation 하나를 해결하기 위해 무조건 AspectJ를 도입하는 것은 적절하지 않을 수 있습니다.

실제 요구사항과 시스템 복잡성을 고려해야 합니다.

---

### Self-invocation 해결 방식 비교

| 방식 | 장점 | 단점 | 추천 상황 |
|---|---|---|---|
| 별도 Bean 분리 | 구조가 명확함 | 클래스 증가 가능 | 일반적인 비즈니스 서비스 |
| TransactionTemplate | 트랜잭션 제어가 명시적 | 인프라 코드 증가 | 복잡한 트랜잭션 경계 |
| 자기 Proxy 주입 | 기존 메서드 구조 유지 가능 | Proxy 의존성 증가 | 제한적인 상황 |
| AopContext | 현재 Proxy 접근 가능 | 설정 및 결합도 문제 | 특수한 AOP 요구 |
| AspectJ Weaving | 내부 호출까지 적용 가능 | 구성 복잡성 증가 | Proxy 기반 AOP 한계가 중요한 경우 |

가장 중요한 것은 다음과 같습니다.

**Self-invocation은 단순히 어노테이션을 추가한다고 해결되는 문제가 아니라 객체 호출 경계의 문제입니다.**

---

### 실무에서의 활용

### 20. @Transactional이 적용되지 않는 대표적인 경우

Self-invocation 외에도 트랜잭션이 예상대로 적용되지 않는 경우가 있습니다.

대표적인 상황을 정리하겠습니다.

| 상황 | 문제 |
|---|---|
| 같은 클래스 내부 호출 | Proxy 우회 |
| private 메서드 | Proxy가 가로챌 수 없음 |
| final 메서드와 CGLIB | 오버라이딩 불가능 |
| final 클래스와 CGLIB | 클래스 상속 불가능 |
| Spring Bean이 아닌 객체 | Spring이 생성한 Proxy를 사용하지 않음 |
| 생성자·초기화 과정의 호출 | Proxy가 준비되지 않았을 수 있음 |
| 트랜잭션 관리 기능 미활성화 | Interceptor 구성 자체가 없을 수 있음 |
| 잘못된 TransactionManager | 기대한 리소스에 트랜잭션이 적용되지 않을 수 있음 |
| 예외를 내부에서 처리 | 기대한 롤백이 발생하지 않을 수 있음 |
| 다른 스레드에서 작업 수행 | 일반적인 스레드 바인딩 트랜잭션이 자동 전파되지 않음 |

이 중 몇 가지는 자세히 살펴볼 필요가 있습니다.

---

### 21. private 메서드에 @Transactional을 붙이면 어떻게 될까?

다음 코드를 생각해 보겠습니다.

```java
@Service
public class ReservationService {

    @Transactional
    private void create() {

        // 예약 생성
    }
}
```

일반적인 Spring Proxy 기반 트랜잭션 관리에서는 이 메서드에 `@Transactional`을 선언해도 해당 메서드를 직접 가로챌 수 없습니다.

그 이유는 Proxy 방식의 제약 때문입니다.

JDK Dynamic Proxy는 인터페이스를 기반으로 동작합니다.

`private` 메서드는 인터페이스의 외부 호출 대상이 될 수 없습니다.

CGLIB은 상속을 기반으로 동작합니다.

하지만 `private` 메서드는 하위 클래스에서 오버라이딩할 수 없습니다.

따라서 Proxy 기반 메서드 Interceptor가 해당 메서드 실행을 직접 가로챌 수 없습니다.

이 경우 별도의 Spring Bean으로 작업을 분리하거나 외부에서 호출 가능한 메서드에 트랜잭션 경계를 두는 것이 일반적입니다.

---

### 22. protected 메서드에는 @Transactional을 적용할 수 있을까?

이 부분은 Spring Framework 버전에 따라 차이가 있습니다.

Spring Framework 6.0부터는 클래스 기반 Proxy를 사용하는 경우 `protected` 및 package-private 메서드에도 트랜잭션이 적용될 수 있습니다.

하지만 JDK Dynamic Proxy에서는 인터페이스에 노출된 메서드를 통해 호출해야 하므로 일반적으로 public 메서드가 대상입니다.

| 메서드 접근 수준 | JDK Dynamic Proxy | CGLIB 기반 트랜잭션 |
|---|---|---|
| public | 적용 가능 | 적용 가능 |
| protected | 인터페이스 기반 외부 호출 대상 아님 | Spring 6+에서 조건에 따라 가능 |
| package-private | 인터페이스 기반 외부 호출 대상 아님 | Spring 6+에서 조건에 따라 가능 |
| private | 적용 불가 | 적용 불가 |

여기서 중요한 점은 다음과 같습니다.

**protected 메서드에 트랜잭션을 적용할 수 있다는 사실이 Self-invocation 문제까지 해결한다는 의미는 아닙니다.**

클래스 기반 Proxy가 해당 메서드를 가로챌 수 있어도 내부에서 `this.method()`로 호출하면 여전히 Proxy를 우회할 수 있습니다.

Spring 공식 문서에서도 Spring Framework 6 이후의 메서드 가시성 동작을 구분하고 있습니다.

---

### 23. final 메서드에 @Transactional을 적용하면 어떻게 될까?

다음 코드를 생각해 보겠습니다.

```java
@Service
public class ReservationService {

    @Transactional
    public final void create() {

        // 예약 생성
    }
}
```

CGLIB은 상속을 이용해 Proxy를 생성합니다.

하지만 Java에서 `final` 메서드는 하위 클래스가 오버라이딩할 수 없습니다.

따라서 CGLIB Proxy는 해당 메서드 호출을 일반적인 방식으로 가로챌 수 없습니다.

이는 Proxy 기반 Advice 적용에 제약이 된다는 의미입니다.

다만 JDK Dynamic Proxy는 인터페이스 기반이므로 구현 클래스의 메서드가 final인지와는 다른 제약을 가집니다.

인터페이스를 통한 호출을 Proxy가 가로챌 수 있다면 구현 메서드가 final이어도 Advice를 적용할 수 있습니다.

따라서 다음처럼 단순화해서는 안 됩니다.

> final 메서드에는 Spring AOP를 절대 적용할 수 없다.

보다 정확하게는 다음과 같습니다.

**CGLIB 기반 Proxy에서는 final 메서드를 오버라이딩할 수 없기 때문에 Advice 적용이 제한됩니다.**

---

### 24. Spring Bean이 아닌 객체는 왜 Proxy를 사용하지 않을까?

다음 코드를 생각해 보겠습니다.

```java
ReservationService service =
        new ReservationService(...);
```

개발자가 `new`를 사용하여 객체를 직접 생성했습니다.

이 객체는 Spring Container가 관리하는 Bean이 아닙니다.

따라서 일반적으로 Spring의 자동 Proxy 생성 과정을 거치지 않습니다.

메서드에 `@Transactional`이 선언되어 있어도 직접 생성한 객체의 호출에는 Spring AOP가 자동으로 적용되지 않습니다.

```text
new ReservationService()
        |
        v
원본 객체
        |
        v
메서드 직접 실행
```

반면 Spring Container가 생성하고 관리하는 Bean은 Proxy가 적용될 수 있습니다.

```text
Spring Container
        |
        v
Bean 생성 및 후처리
        |
        v
Proxy 생성
        |
        v
Proxy 메서드 실행
```

이 차이는 Spring을 처음 사용할 때 자주 발생하는 문제입니다.

**어노테이션이 선언되어 있다는 사실보다 해당 객체가 Spring의 관리 대상인지가 중요합니다.**

---

### 25. @PostConstruct에서 @Transactional을 호출하면 어떻게 될까?

다음 코드를 생각해 보겠습니다.

```java
@Service
public class ReservationService {

    @PostConstruct
    public void initialize() {

        create();

    }

    @Transactional
    public void create() {

        // 초기 데이터 생성
    }
}
```

`@PostConstruct`는 Bean 초기화 과정에서 호출됩니다.

일반적인 Spring AOP 자동 Proxy 생성 과정에서는 해당 시점에 Proxy가 최종적으로 준비되지 않았을 수 있습니다.

또한 `initialize()` 내부에서 `create()`를 호출하는 것은 Self-invocation입니다.

따라서 이 코드에서 `create()`의 트랜잭션이 정상적으로 적용될 것이라고 기대하면 안 됩니다.

초기 데이터를 트랜잭션으로 생성해야 한다면 다음과 같은 방법을 고려할 수 있습니다.

- 별도의 초기화 Bean에서 트랜잭션 Service 호출
- ApplicationRunner에서 다른 Spring Bean 호출
- TransactionTemplate 사용
- DB 마이그레이션 도구 사용

특히 초기 데이터 생성이나 스키마 변경은 애플리케이션 시작 시점의 트랜잭션 정책만으로 해결할 문제가 아닐 수 있습니다.

운영 환경에서는 Flyway나 Liquibase 같은 마이그레이션 도구를 검토하는 것이 적절할 수 있습니다.

---

### 26. @Transactional과 @Async를 함께 사용하면 어떻게 될까?

비동기 처리는 별도의 스레드에서 실행될 수 있습니다.

반면 일반적인 Spring의 명령형 트랜잭션 관리는 스레드에 바인딩된 컨텍스트를 활용합니다.

따라서 다음과 같은 상황을 생각해 보겠습니다.

```java
@Transactional
public void process() {

    notificationService.sendAsync();

}
```

`sendAsync()`가 별도의 Worker Thread에서 실행된다면 호출자의 트랜잭션이 자동으로 전달되는 것은 아닙니다.

```text
Request Thread
      |
      v
Transaction A
      |
      v
Async 작업 제출
      |
      v
Worker Thread
      |
      v
별도 실행 문맥
```

여기서 중요한 것은 다음과 같습니다.

**비동기 작업은 호출한 스레드와 다른 트랜잭션 문맥에서 실행될 수 있습니다.**

따라서 비동기 작업 안에서 데이터베이스 트랜잭션이 필요하다면 해당 작업의 트랜잭션 경계를 별도로 설계해야 합니다.

또한 다음 문제도 고려해야 합니다.

- 원본 트랜잭션이 아직 커밋되지 않은 상태에서 비동기 작업이 시작될 수 있습니다.
- 비동기 작업이 실패하더라도 호출자의 트랜잭션이 자동으로 롤백되지는 않습니다.
- 비동기 작업에서 조회하는 데이터가 아직 커밋되지 않았을 수 있습니다.
- 스레드 간 보안 컨텍스트와 MDC 등의 전파 정책이 필요할 수 있습니다.

이러한 이유로 결제 완료 알림이나 외부 시스템 이벤트 발행에는 Transactional Outbox Pattern 등을 검토할 수 있습니다.

---

### 27. @Transactional과 @Cacheable을 함께 사용하면 어떤 문제가 있을까?

다음 메서드를 생각해 보겠습니다.

```java
@Transactional
@Cacheable(cacheNames = "products", key = "#id")
public Product findProduct(Long id) {

    return productRepository.findById(id)
            .orElseThrow();
}
```

이 메서드에는 캐시와 트랜잭션이 함께 적용됩니다.

그렇다면 어떤 Interceptor가 먼저 실행될까요?

개념적으로 두 가지 구조를 생각할 수 있습니다.

#### 첫 번째 - Transaction이 바깥쪽

```text
TransactionInterceptor
        |
        v
CacheInterceptor
        |
        v
Target
```

#### 두 번째 - Cache가 바깥쪽

```text
CacheInterceptor
        |
        v
TransactionInterceptor
        |
        v
Target
```

두 구조는 동작이 다릅니다.

예를 들어 CacheInterceptor가 바깥쪽에 있는 경우 Cache Hit이면 Target 호출뿐 아니라 내부 TransactionInterceptor 실행까지 생략될 수 있습니다.

반대로 TransactionInterceptor가 바깥쪽이라면 Cache Hit 상황에서도 트랜잭션 처리가 시작될 수 있습니다.

따라서 여러 Advice를 함께 사용한다면 실행 순서가 중요한 설계 요소가 됩니다.

또한 캐시 갱신과 DB 커밋 시점이 서로 다르면 데이터 정합성 문제가 발생할 수 있습니다.

예를 들어 DB 트랜잭션이 롤백되었는데 캐시에는 변경된 데이터가 남아 있다면 문제가 됩니다.

이러한 상황에서는 다음 사항을 고려해야 합니다.

- 캐시 갱신 시점
- 트랜잭션 커밋 시점
- 캐시 무효화 정책
- TransactionAwareCacheManagerProxy
- 이벤트 기반 캐시 갱신
- 최종 일관성 허용 범위

즉, `@Transactional`과 `@Cacheable`을 함께 사용한다고 자동으로 DB와 캐시의 정합성이 보장되는 것은 아닙니다.

---

### 28. 여러 Advice의 실행 순서는 어떻게 결정될까?

Spring AOP에서는 여러 Advisor가 하나의 메서드에 적용될 수 있습니다.

이 경우 순서는 Advice의 `Ordered` 값이나 `@Order` 등의 설정에 영향을 받을 수 있습니다.

예를 들어 다음과 같은 Aspect가 있다고 가정하겠습니다.

```java
@Aspect
@Component
@Order(1)
public class LoggingAspect {

    @Around("execution(* com.example..service..*(..))")
    public Object log(ProceedingJoinPoint joinPoint)
            throws Throwable {

        System.out.println("Logging Before");

        try {

            return joinPoint.proceed();

        } finally {

            System.out.println("Logging After");

        }
    }
}
```

다른 Aspect를 추가합니다.

```java
@Aspect
@Component
@Order(2)
public class MetricsAspect {

    @Around("execution(* com.example..service..*(..))")
    public Object measure(ProceedingJoinPoint joinPoint)
            throws Throwable {

        System.out.println("Metrics Before");

        try {

            return joinPoint.proceed();

        } finally {

            System.out.println("Metrics After");

        }
    }
}
```

일반적으로 낮은 Order 값이 바깥쪽에서 먼저 실행되는 구조를 형성할 수 있습니다.

따라서 다음과 같은 결과가 나타날 수 있습니다.

```text
Logging Before

Metrics Before

Target Method

Metrics After

Logging After
```

하지만 모든 종류의 Advice가 선언 순서만으로 실행되는 것은 아닙니다.

특히 트랜잭션, 캐시, 비동기 등 서로 다른 기능의 Advisor를 결합하는 경우에는 관련 설정과 실제 실행 체인을 확인해야 합니다.

다음과 같은 코드를 작성했다고 해서

```java
@Transactional
@Cacheable(...)
```

어노테이션이 위에서 아래로 선언된 순서대로 반드시 실행되는 것은 아닙니다.

**어노테이션 선언 순서와 Advice 실행 순서는 구분해야 합니다.**

---

### 29. @Transactional의 REQUIRES_NEW와 Self-invocation

실무에서 특히 주의해야 하는 상황입니다.

다음 코드를 생각해 보겠습니다.

```java
@Service
public class PaymentService {

    @Transactional
    public void pay() {

        savePayment();

        saveHistory();

    }

    @Transactional(
            propagation = Propagation.REQUIRES_NEW
    )
    public void saveHistory() {

        // 이력을 독립 트랜잭션으로 저장하려는 의도
    }

    private void savePayment() {

        // 결제 처리
    }
}
```

개발자의 의도는 다음과 같을 수 있습니다.

```text
Payment Transaction
        |
        v
결제 저장
        |
        v
새 트랜잭션에서 이력 저장
```

하지만 `saveHistory()`는 내부에서 직접 호출됩니다.

따라서 `REQUIRES_NEW`가 적용되지 않습니다.

이 문제를 해결하려면 별도의 Bean으로 분리할 수 있습니다.

```java
@Service
public class PaymentHistoryService {

    @Transactional(
            propagation = Propagation.REQUIRES_NEW
    )
    public void saveHistory() {

        // 결제 이력 저장
    }
}
```

다른 Service에서 호출합니다.

```java
@Service
public class PaymentService {

    private final PaymentHistoryService historyService;

    public PaymentService(
            PaymentHistoryService historyService
    ) {
        this.historyService = historyService;
    }

    @Transactional
    public void pay() {

        // 결제 처리

        historyService.saveHistory();

    }
}
```

이제 `PaymentHistoryService`의 Proxy를 통과할 수 있습니다.

따라서 별도의 트랜잭션을 생성할 수 있습니다.

하지만 여기서 끝이 아닙니다.

`REQUIRES_NEW`는 새로운 물리적 트랜잭션을 필요로 할 수 있습니다.

기존 트랜잭션이 DB Connection을 점유한 상태에서 새로운 트랜잭션을 시작하면 추가적인 Connection이 필요할 수 있습니다.

따라서 여러 스레드가 동시에 `REQUIRES_NEW`를 사용하면 Connection Pool 부족 문제가 발생할 수 있습니다.

Spring 공식 문서에서도 `REQUIRES_NEW` 사용 시 Connection Pool 고갈 가능성을 주의하도록 안내합니다.

즉, Self-invocation을 해결했다고 모든 트랜잭션 문제가 해결되는 것은 아닙니다.

**트랜잭션 경계를 분리한 뒤에는 실제 DB Connection과 전파 정책의 비용까지 고려해야 합니다.**

---

### 30. Proxy가 적용되었는지 어떻게 디버깅할까?

Spring AOP가 예상대로 적용되지 않는다면 다음 순서로 확인할 수 있습니다.

#### 첫 번째 - Spring Bean인지 확인

```java
applicationContext.getBean(ReservationService.class);
```

해당 객체가 Spring Container에서 관리되는 Bean인지 확인합니다.

#### 두 번째 - Proxy 여부 확인

```java
AopUtils.isAopProxy(service);
```

Proxy가 적용되었는지 확인합니다.

#### 세 번째 - Proxy 종류 확인

```java
AopUtils.isJdkDynamicProxy(service);
```

```java
AopUtils.isCglibProxy(service);
```

어떤 방식의 Proxy인지 확인합니다.

#### 네 번째 - 호출 경로 확인

```text
외부에서 호출하는가?

같은 클래스 내부에서 호출하는가?
```

Self-invocation이 존재하는지 확인합니다.

#### 다섯 번째 - 메서드 접근 제한 확인

```text
public

protected

package-private

private

final
```

Proxy가 가로챌 수 있는 메서드인지 확인합니다.

#### 여섯 번째 - 관련 기능 활성화 여부 확인

```java
@EnableCaching
```

```java
@EnableAsync
```

필요한 기능이 활성화되어 있는지 확인합니다.

트랜잭션은 적절한 TransactionManager와 트랜잭션 인프라가 구성되어 있어야 합니다.

#### 일곱 번째 - 실제 실행 결과 확인

트랜잭션이라면 다음 정보를 확인합니다.

```java
TransactionSynchronizationManager
        .isActualTransactionActive();
```

캐시라면 실제 Target 메서드 호출 횟수를 확인합니다.

비동기라면 실행 스레드와 Executor를 확인합니다.

이러한 방식으로 문제를 단계별로 좁혀 나갈 수 있습니다.

---

### 31. Proxy 관련 장애를 분석할 때 주의할 점

실제 운영 환경에서는 다음과 같은 상황이 발생할 수 있습니다.

#### 트랜잭션이 적용되지 않아 데이터가 부분적으로 저장되는 경우

원인을 조사할 때 다음 항목을 확인해야 합니다.

```text
@Transactional 적용 위치

Proxy 존재 여부

Self-invocation

예외 처리 방식

TransactionManager

트랜잭션 전파 설정
```

#### 캐시가 동작하지 않아 DB 조회가 증가하는 경우

다음 항목을 확인할 수 있습니다.

```text
@EnableCaching

CacheManager

Cache Key

Self-invocation

CacheEvict 정책

Cache TTL
```

#### 비동기 처리로 작성했지만 응답 시간이 길어지는 경우

다음 항목을 확인할 수 있습니다.

```text
@EnableAsync

Executor 설정

Self-invocation

비동기 작업 실행 스레드

Future 대기 여부

Thread Pool 상태
```

특히 다음과 같은 코드는 주의해야 합니다.

```java
CompletableFuture<String> future =
        notificationService.sendAsync();

String result = future.join();
```

비동기로 작업을 시작하더라도 호출자가 즉시 `join()`으로 기다린다면 전체 응답 시간이 충분히 줄어들지 않을 수 있습니다.

따라서 비동기 실행 여부와 실제 응답 시간 개선 여부는 별도로 확인해야 합니다.

---

### Spring Proxy를 이해할 때 자주 발생하는 오해

| 오해 | 정확한 이해 |
|---|---|
| 어노테이션 자체가 기능을 실행한다 | 어노테이션은 메타데이터이며 관련 Spring 인프라가 실제 동작을 수행한다 |
| @Transactional을 붙이면 무조건 트랜잭션이 생성된다 | 활성화된 트랜잭션 인프라와 Proxy 호출, 전파 설정 등에 따라 달라진다 |
| Spring Bean은 항상 원본 객체다 | AOP 적용 대상이면 Proxy가 주입될 수 있다 |
| CGLIB은 인터페이스가 없을 때만 사용한다 | 설정에 따라 인터페이스가 있어도 사용할 수 있다 |
| Proxy가 생성되면 Target은 사라진다 | 일반적인 구조에서는 Proxy가 Target을 참조한다 |
| 내부 메서드 호출에도 AOP가 적용된다 | Proxy 기반 AOP에서는 Self-invocation이 Proxy를 우회한다 |
| CGLIB은 Self-invocation 문제를 해결한다 | 일반적인 Spring AOP의 CGLIB Proxy에서도 문제가 발생한다 |
| private 메서드에 @Transactional을 붙이면 적용된다 | Proxy 기반 호출로 가로챌 수 없다 |
| final 메서드에는 어떤 Proxy 방식도 적용할 수 없다 | CGLIB에는 제약이 있지만 JDK 인터페이스 Proxy는 다르다 |
| protected 메서드는 항상 트랜잭션이 불가능하다 | Spring 6+의 클래스 기반 Proxy에서는 조건에 따라 가능하다 |
| @Cacheable은 항상 Target을 실행한다 | Cache Hit이면 Target을 생략할 수 있다 |
| @Async는 호출자의 트랜잭션을 자동으로 전파한다 | 일반적인 스레드 바인딩 트랜잭션은 자동 전파되지 않는다 |
| @Transactional과 @Cacheable은 선언 순서대로 실행된다 | 실제 Advice 순서는 설정과 Advisor 정렬에 따라 달라진다 |
| Self-invocation에서 트랜잭션이 활성화되어 있으면 정상이다 | 외부 트랜잭션이 존재할 수 있으며 내부 어노테이션이 적용되었다는 뜻은 아니다 |
| 모든 AOP 기능은 동일한 생성·실행 경로를 사용한다 | 기능별 BeanPostProcessor와 Advisor 구성에는 차이가 있을 수 있다 |

---

### 정리

Spring Proxy는 Spring AOP를 이해하기 위한 핵심 개념입니다.

Spring에서는 `@Transactional`, `@Cacheable`, `@Async` 등의 어노테이션을 사용해 트랜잭션, 캐시, 비동기 처리 같은 기능을 선언할 수 있습니다.

하지만 어노테이션 자체가 실제 기능을 실행하는 것은 아닙니다.

어노테이션은 메서드에 적용할 정책을 표현하는 메타데이터입니다.

Spring은 이러한 정보를 바탕으로 필요한 Advisor와 Interceptor를 구성합니다.

그리고 Proxy를 통해 메서드 호출을 가로채 부가 기능을 적용할 수 있습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Bean Definition"]

    B["Target Bean 생성"]

    C["BeanPostProcessor"]

    D["AOP 적용 대상 판단"]

    E["Proxy 생성"]

    F["Spring Container"]

    G["Client"]

    H["Proxy Method 호출"]

    I["Interceptor Chain"]

    J["Target Method 실행"]

    K["결과 반환"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F

    F --> G
    G --> H

    H --> I

    I --> J
    J --> K
    K --> G
```

Spring Proxy를 생성하는 대표적인 방식은 두 가지입니다.

**첫 번째는 JDK Dynamic Proxy입니다.**

JDK Dynamic Proxy는 인터페이스를 기반으로 Proxy 객체를 생성합니다.

원본 구현체와 Proxy는 동일한 인터페이스를 구현할 수 있습니다.

따라서 Client는 인터페이스 타입으로 Proxy를 사용할 수 있습니다.

**두 번째는 CGLIB Proxy입니다.**

CGLIB은 대상 클래스를 상속하는 하위 클래스를 동적으로 생성합니다.

인터페이스가 없어도 Proxy를 생성할 수 있습니다.

Spring Boot의 AOP 자동 설정에서는 일반적으로 클래스 기반 CGLIB Proxy를 기본으로 사용합니다.

이후 실제 메서드가 호출되면 Proxy가 해당 메서드에 적용할 Interceptor Chain을 조회합니다.

Interceptor Chain에는 여러 MethodInterceptor가 포함될 수 있습니다.

각 Interceptor는 필요한 전처리를 수행한 뒤 `proceed()`를 통해 다음 Interceptor로 실행을 넘길 수 있습니다.

마지막 Interceptor까지 실행되면 실제 Target 메서드가 호출됩니다.

그리고 메서드가 반환되거나 예외가 발생하면 Interceptor가 후처리를 수행할 수 있습니다.

대표적으로 다음과 같은 기능이 이러한 구조를 활용합니다.

```text
@Transactional

TransactionInterceptor
```

```text
@Cacheable

CacheInterceptor
```

```text
@Async

AsyncExecutionInterceptor
```

이 구조에서 가장 주의해야 하는 문제는 Self-invocation입니다.

Self-invocation은 같은 객체 내부에서 다른 메서드를 호출하는 것입니다.

예를 들어 다음 코드가 있습니다.

```java
public void process() {

    this.create();

}
```

이때 `this`는 일반적인 Spring AOP의 Target 메서드 실행 문맥에서 실제 Target 객체를 가리킵니다.

따라서 `this.create()`는 Proxy를 다시 거치지 않습니다.

그 결과 `create()`에 선언된 `@Transactional`, `@Cacheable`, `@Async` 같은 Proxy 기반 기능이 적용되지 않을 수 있습니다.

이 문제는 JDK Dynamic Proxy뿐 아니라 CGLIB 기반 Spring AOP에서도 발생할 수 있습니다.

이를 해결하는 대표적인 방법은 별도의 Spring Bean으로 책임을 분리하는 것입니다.

```text
Service A
   |
   v
Service B Proxy
   |
   v
Interceptor Chain
   |
   v
Service B Target
```

이렇게 하면 외부 Bean 간 호출이 Proxy를 통과할 수 있습니다.

또한 트랜잭션을 명시적으로 제어해야 하는 경우에는 TransactionTemplate을 사용할 수도 있습니다.

하지만 어떤 방법을 사용하더라도 최종적으로 확인해야 할 것은 같습니다.

**실제 메서드 호출이 Proxy를 통과하는가?**

**해당 메서드에 적용해야 할 Interceptor가 실행되는가?**

**실행 결과가 기대한 비즈니스 정책과 일치하는가?**

이 세 가지를 확인해야 합니다.

또한 Proxy를 이해하는 것만으로 모든 트랜잭션 문제를 해결할 수 있는 것은 아닙니다.

실제 트랜잭션의 동작은 다음 요소에도 영향을 받습니다.

```text
Propagation

Isolation

Rollback Rules

TransactionManager

Exception Handling

Thread Context
```

따라서 Spring AOP를 이해한 뒤에는 트랜잭션 전파와 예외 처리, 스레드 모델까지 연결해서 살펴보는 것이 좋습니다.

결국 Spring Proxy를 이해한다는 것은 단순히 JDK Dynamic Proxy와 CGLIB의 차이를 외우는 것이 아닙니다.

**Spring Container가 어떤 객체를 제공하고, 메서드 호출이 어떤 경계를 통과하며, 그 과정에서 어떤 부가 기능이 실행되는지 이해하는 것입니다.**

이 원리를 이해하면 트랜잭션이 적용되지 않는 문제, 캐시가 동작하지 않는 문제, 비동기 처리가 예상과 다르게 실행되는 문제 등을 더욱 체계적으로 분석할 수 있습니다.

#### 한 줄 요약

**Spring Proxy는 실제 비즈니스 객체를 대신하여 메서드 호출을 가로채는 객체이며, Spring AOP는 JDK Dynamic Proxy 또는 CGLIB을 통해 Proxy를 생성하고 Interceptor Chain으로 `@Transactional`, `@Cacheable`, `@Async` 등의 부가 기능을 적용한다. 다만 같은 Target 객체 내부에서 `this.method()`로 호출하면 Proxy를 우회하므로 Self-invocation 문제가 발생하며, 이를 해결하려면 실제 호출 경계를 이해하고 별도의 Spring Bean으로 책임을 분리하거나 명시적인 실행 방식을 선택해야 한다.**

---

### 공식 참고 문서

이번 내용은 Spring Framework와 Spring Boot의 공식 문서를 기준으로 정리했습니다.

| 문서 | 주요 내용 |
|---|---|
| Spring AOP Proxying Mechanisms | JDK Dynamic Proxy, CGLIB, Self-invocation |
| Spring Boot AOP | Spring Boot의 기본 Proxy 설정 |
| AbstractAutoProxyCreator Javadoc | BeanPostProcessor와 Proxy 생성 |
| DefaultAopProxyFactory Javadoc | Proxy 생성 방식 결정 |
| ReflectiveMethodInvocation Javadoc | Interceptor Chain과 proceed |
| Spring Transaction Management | 선언적 트랜잭션과 Proxy |
| Spring Transaction Propagation | REQUIRED, REQUIRES_NEW |
| Spring Cache Annotations | @Cacheable과 CacheInterceptor |
| Spring Async | @Async와 Executor |

공식 문서:

- Spring Framework - Proxying Mechanisms
- Spring Boot - Aspect-Oriented Programming
- Spring Framework - Using @Transactional
- Spring Framework - Transaction Propagation
- Spring Framework - ReflectiveMethodInvocation
- Spring Framework - Caching Annotations
- Spring Framework - Task Execution and Scheduling
