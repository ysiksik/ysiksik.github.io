---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 6. SecurityContextHolder
date: '2026-12-28 00:00:03 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 6. SecurityContextHolder
[https://youtu.be/WoGzk5Iw64g?si=y1pfKyHobxM9xqOu](https://youtu.be/WoGzk5Iw64g?si=y1pfKyHobxM9xqOu)

# 스프링 시큐리티 내부 구조 - 6. SecurityContextHolder
{:toc}

---


### Spring Security 내부 구조 - SecurityContextHolder와 ThreadLocal 기반 인증 정보 관리

Spring Security는 Servlet Filter 기반으로 인증(Authentication), 인가(Authorization), 로그아웃, CSRF 방어 등의 기능을 제공합니다.

클라이언트가 HTTP 요청을 보내면 Servlet Container에서 요청을 수신하고, Spring Security의 `FilterChainProxy`가 해당 요청에 적용할 `SecurityFilterChain`을 선택합니다.

이후 SecurityFilterChain에 포함된 보안 필터들이 순서대로 실행됩니다.

예를 들어 다음과 같은 보안 필터들이 존재할 수 있습니다.

```text
SecurityFilterChain
       |
       v
SecurityContextHolderFilter
       |
       v
UsernamePasswordAuthenticationFilter
       |
       v
AnonymousAuthenticationFilter
       |
       v
ExceptionTranslationFilter
       |
       v
AuthorizationFilter
       |
       v
DispatcherServlet
       |
       v
Controller
```

각 보안 필터는 서로 다른 역할을 수행합니다.

`UsernamePasswordAuthenticationFilter`는 사용자 이름과 비밀번호를 이용한 인증을 처리합니다.

`AnonymousAuthenticationFilter`는 인증 정보가 없는 요청에 익명 인증 정보를 설정할 수 있습니다.

`AuthorizationFilter`는 현재 사용자에게 요청한 리소스에 접근할 권한이 있는지 판단합니다.

여기서 중요한 질문이 발생합니다.

**앞에서 실행된 인증 필터가 생성한 사용자 정보를 뒤에서 실행되는 인가 필터는 어떻게 확인할까요?**

예를 들어 사용자가 로그인에 성공했다고 가정하겠습니다.

```text
Username: user01

Role: ROLE_USER
```

로그인 인증을 담당하는 필터는 해당 사용자가 정상적으로 인증되었다는 사실을 확인했습니다.

이후 AuthorizationFilter에서는 다음과 같은 정보가 필요합니다.

```text
현재 요청을 보낸 사용자는 누구인가?

인증된 사용자인가?

어떤 권한을 가지고 있는가?
```

그렇다면 이러한 정보를 각 필터의 메서드 매개변수로 계속 전달해야 할까요?

```java
loginFilter.doFilter(
        request,
        response,
        filterChain
);
```

Servlet Filter의 `doFilter()`에는 사용자 인증 정보를 전달하기 위한 전용 매개변수가 존재하지 않습니다.

따라서 Spring Security에는 현재 실행 흐름에서 인증 정보를 공유하기 위한 별도의 구조가 필요합니다.

이 역할을 담당하는 것이 **`SecurityContextHolder`**입니다.

Spring Security는 `SecurityContextHolder`를 통해 현재 인증 정보를 조회하고 관리할 수 있도록 지원합니다.

---

### 개념

#### 1. SecurityContextHolder란?

`SecurityContextHolder`는 현재 실행 흐름에서 사용하는 보안 컨텍스트에 접근하기 위한 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.core.context.SecurityContextHolder
```

대표적인 사용 방법은 다음과 같습니다.

```java
SecurityContextHolder.getContext();
```

이 코드는 현재 실행 흐름에 연결된 `SecurityContext`를 조회합니다.

그리고 다음과 같이 Authentication 객체를 조회할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

`Authentication`에는 현재 사용자의 인증 정보가 포함됩니다.

예를 들어 다음과 같은 정보를 확인할 수 있습니다.

```java
String username = authentication.getName();
```

```java
Object principal = authentication.getPrincipal();
```

```java
Collection<? extends GrantedAuthority> authorities =
        authentication.getAuthorities();
```

따라서 Spring Security에서는 인증 정보를 별도의 메서드 매개변수로 전달하지 않더라도 현재 실행 흐름에서 조회할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["SecurityContextHolder"]
    B["SecurityContext"]
    C["Authentication"]

    D["Principal"]
    E["Credentials"]
    F["Authorities"]

    A --> B
    B --> C

    C --> D
    C --> E
    C --> F
```

이 구조에서 세 가지 개념을 반드시 구분해야 합니다.

| 구성요소 | 주요 역할 |
|---|---|
| SecurityContextHolder | 현재 SecurityContext에 접근하기 위한 진입점 |
| SecurityContext | Authentication 객체를 보관하는 컨텍스트 |
| Authentication | 사용자 신원, 인증 상태, 권한 등을 표현하는 객체 |

즉, `SecurityContextHolder`가 사용자 정보를 직접 모두 보관하는 구조로 이해하기보다 **SecurityContext를 관리하는 전략에 접근할 수 있도록 제공하는 클래스**로 이해하는 것이 정확합니다.

---

### 2. SecurityContext란?

`SecurityContext`는 Spring Security에서 현재 인증 상태를 표현하기 위한 컨텍스트입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.core.context.SecurityContext
```

핵심적으로 다음 메서드를 제공합니다.

```java
Authentication getAuthentication();
```

```java
void setAuthentication(Authentication authentication);
```

즉, SecurityContext의 주요 책임은 Authentication 객체를 보관하고 조회할 수 있도록 하는 것입니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();
```

이 코드는 새로운 SecurityContext를 생성합니다.

이후 Authentication 객체를 등록할 수 있습니다.

```java
context.setAuthentication(authentication);
```

그리고 현재 실행 흐름에서 해당 컨텍스트를 사용하도록 설정합니다.

```java
SecurityContextHolder.setContext(context);
```

전체 코드를 정리하면 다음과 같습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

이렇게 설정한 Authentication은 동일한 보안 컨텍스트를 사용하는 후속 처리에서 조회할 수 있습니다.

```java
Authentication currentAuthentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

여기서 중요한 점이 있습니다.

**SecurityContext를 생성하는 것과 인증에 성공하는 것은 서로 다른 작업입니다.**

다음 코드를 실행했다고 가정하겠습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();
```

이 시점에는 SecurityContext가 존재합니다.

하지만 Authentication 객체는 아직 등록되지 않았습니다.

따라서 다음 메서드는 `null`을 반환할 수 있습니다.

```java
context.getAuthentication();
```

즉, SecurityContext 객체가 존재한다고 해서 현재 사용자가 인증되었다는 의미는 아닙니다.

---

### 3. Authentication이란?

`Authentication`은 Spring Security에서 사용자 인증 정보를 표현하기 위한 인터페이스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.core.Authentication
```

Authentication 객체는 크게 두 가지 상황에서 사용됩니다.

첫 번째는 **인증 요청을 표현하는 경우**입니다.

두 번째는 **인증된 사용자의 정보를 표현하는 경우**입니다.

예를 들어 사용자가 다음과 같은 로그인 정보를 전달했다고 가정하겠습니다.

```text
username: user01

password: ********
```

인증을 수행하기 전에는 사용자 이름과 비밀번호를 이용해 인증 요청 객체를 생성할 수 있습니다.

```java
Authentication authenticationRequest =
        UsernamePasswordAuthenticationToken.unauthenticated(
                "user01",
                "password"
        );
```

이 객체는 아직 인증이 완료되지 않은 상태입니다.

이후 AuthenticationManager에 인증을 요청합니다.

```java
Authentication authenticationResult =
        authenticationManager.authenticate(
                authenticationRequest
        );
```

인증에 성공하면 인증된 사용자를 표현하는 Authentication 객체를 반환받을 수 있습니다.

여기에는 사용자 신원과 권한 정보 등이 포함됩니다.

#### Authentication의 주요 구성요소

Authentication은 다음과 같은 정보를 제공합니다.

| 구성요소 | 설명 | 예시 |
|---|---|---|
| Principal | 인증 주체 | UserDetails, 사용자 식별자 |
| Credentials | 인증에 사용되는 증명 정보 | 비밀번호, 인증 토큰 |
| Authorities | 사용자에게 부여된 권한 | ROLE_USER, ROLE_ADMIN |
| Authenticated | 인증 상태 | true 또는 false |
| Details | 인증 과정의 부가 정보 | 원격 주소 등 |

이를 구조로 표현하면 다음과 같습니다.

```text
Authentication
       |
       +-- Principal
       |      |
       |      +-- 사용자 식별 정보
       |
       +-- Credentials
       |      |
       |      +-- 인증 증명 정보
       |
       +-- Authorities
       |      |
       |      +-- ROLE_USER
       |      +-- ROLE_ADMIN
       |
       +-- Authenticated
       |      |
       |      +-- true / false
       |
       +-- Details
              |
              +-- 인증 부가 정보
```

각 항목을 조금 더 자세히 살펴보겠습니다.

---

### Authentication의 주요 구성요소

#### 1. Principal

Principal은 인증 주체를 식별하는 정보입니다.

예를 들어 사용자 이름이나 사용자 정보를 담은 객체가 될 수 있습니다.

```java
Object principal =
        authentication.getPrincipal();
```

사용자 이름과 비밀번호 기반 인증에서는 Principal이 `UserDetails` 구현체일 수 있습니다.

```java
UserDetails userDetails =
        (UserDetails) authentication.getPrincipal();
```

다만 모든 Authentication에서 Principal이 UserDetails인 것은 아닙니다.

인증 방식에 따라 다음과 같은 객체가 사용될 수 있습니다.

| 인증 방식 | Principal 예시 |
|---|---|
| Form Login | UserDetails |
| JWT 기반 사용자 정의 인증 | 사용자 정의 Principal |
| OAuth2 Login | OAuth2User |
| OAuth2 Resource Server | Jwt |
| 익명 인증 | anonymousUser |

따라서 Principal을 무조건 UserDetails로 캐스팅하면 `ClassCastException`이 발생할 수 있습니다.

**현재 사용하는 인증 방식에서 어떤 Principal 객체가 등록되는지 확인해야 합니다.**

#### 2. Credentials

Credentials는 인증에 사용되는 증명 정보를 의미합니다.

예를 들어 사용자 이름과 비밀번호 기반 로그인에서는 비밀번호가 Credentials에 해당할 수 있습니다.

```java
Object credentials =
        authentication.getCredentials();
```

하지만 인증이 완료된 이후에도 비밀번호를 계속 보관할 필요는 없습니다.

오히려 민감한 인증 정보를 메모리에 오래 유지하면 보안상 위험할 수 있습니다.

Spring Security의 ProviderManager는 인증 성공 이후 민감한 Credentials를 제거할 수 있도록 지원합니다.

따라서 인증된 Authentication에서 다음 값이 `null`일 수 있습니다.

```java
authentication.getCredentials();
```

이는 이상한 상황이 아닙니다.

인증이 완료된 이후 불필요한 인증 정보를 제거한 결과일 수 있습니다.

실무에서는 Authentication 객체에 비밀번호나 Access Token 원문 등의 민감한 정보를 불필요하게 보관하지 않는 것이 좋습니다.

#### 3. Authorities

Authorities는 사용자에게 부여된 권한 목록입니다.

예를 들어 다음과 같은 권한입니다.

```text
ROLE_USER

ROLE_ADMIN
```

Spring Security에서는 다음과 같이 조회할 수 있습니다.

```java
Collection<? extends GrantedAuthority> authorities =
        authentication.getAuthorities();
```

일반적인 역할 기반 접근 제어에서는 다음과 같이 사용합니다.

```java
.hasRole("ADMIN")
```

또는 다음과 같이 사용할 수 있습니다.

```java
.hasAuthority("ROLE_ADMIN")
```

`hasRole("ADMIN")`은 일반적인 기본 Role Prefix 설정에서 `ROLE_ADMIN` 권한을 검사합니다.

반면 `hasAuthority("ROLE_ADMIN")`은 지정한 권한 문자열을 기준으로 검사합니다.

따라서 역할과 권한을 설계할 때는 문자열 규칙을 일관되게 관리하는 것이 중요합니다.

---

### 왜 SecurityContextHolder가 필요한가?

#### 1. 여러 보안 필터가 인증 정보를 공유해야 하기 때문

Spring Security의 보안 필터들은 각각 다른 책임을 수행합니다.

예를 들어 다음과 같은 흐름을 생각해 볼 수 있습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["Authentication Filter"]

    B --> C["사용자 인증"]

    C --> D["Authentication 생성"]

    D --> E["SecurityContext 등록"]

    E --> F["AuthorizationFilter"]

    F --> G["Authentication 조회"]

    G --> H["Authorities 검사"]

    H --> I["Controller 실행"]
```

인증 필터가 사용자 인증에 성공하면 Authentication 객체를 생성합니다.

이후 SecurityContext에 해당 객체를 저장합니다.

그러면 뒤에서 실행되는 AuthorizationFilter는 현재 사용자 정보를 조회할 수 있습니다.

즉, SecurityContextHolder는 보안 필터들이 인증 상태를 공유할 수 있도록 하는 중요한 연결 지점입니다.

#### 2. Controller와 Service에서도 사용자 정보를 활용할 수 있기 때문

보안 필터뿐 아니라 애플리케이션의 다른 계층에서도 현재 인증 정보를 확인해야 할 수 있습니다.

예를 들어 주문 목록을 조회한다고 가정하겠습니다.

```http
GET /api/orders/me HTTP/1.1
```

이 API에서는 현재 로그인한 사용자의 주문만 조회해야 합니다.

그렇다면 사용자가 요청한 사용자 ID를 그대로 신뢰하기보다 현재 인증된 사용자 정보를 이용하는 것이 적절합니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

이후 현재 사용자 식별자를 조회할 수 있습니다.

```java
String username =
        authentication.getName();
```

그리고 해당 사용자의 주문을 조회할 수 있습니다.

```java
orderService.findOrdersByUsername(username);
```

이러한 구조에서는 사용자 식별자를 모든 메서드에 별도로 전달하지 않고도 현재 인증 정보를 조회할 수 있습니다.

다만 Service 계층이 SecurityContextHolder에 직접 의존하면 Spring Security와 결합도가 높아질 수 있습니다.

따라서 실제 서비스에서는 인증된 사용자 식별자를 추출하는 별도의 컴포넌트를 구성하는 것도 고려할 수 있습니다.

---

### SecurityContextHolder의 내부 구조

#### 1. SecurityContextHolder는 static 메서드를 제공한다

SecurityContextHolder의 특징 중 하나는 대표적인 메서드들이 static으로 선언되어 있다는 것입니다.

예를 들어 다음과 같습니다.

```java
SecurityContextHolder.getContext();
```

```java
SecurityContextHolder.setContext(context);
```

```java
SecurityContextHolder.clearContext();
```

따라서 다음과 같이 객체를 직접 생성할 필요가 없습니다.

```java
new SecurityContextHolder();
```

SecurityContextHolder는 현재 보안 컨텍스트에 접근하기 위한 정적 진입점을 제공합니다.

하지만 여기서 중요한 질문이 발생합니다.

**static 메서드를 사용한다면 모든 사용자의 인증 정보가 하나의 static 변수에 저장되는 것일까요?**

그렇지 않습니다.

SecurityContextHolder는 실제 SecurityContext의 저장과 조회를 `SecurityContextHolderStrategy`에 위임합니다.

---

### SecurityContextHolderStrategy란?

#### 1. 전략 인터페이스

`SecurityContextHolderStrategy`는 SecurityContext를 저장하고 조회하는 방법을 추상화한 인터페이스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.core.context.SecurityContextHolderStrategy
```

대표적인 메서드는 다음과 같습니다.

```java
SecurityContext getContext();
```

```java
void setContext(SecurityContext context);
```

```java
void clearContext();
```

```java
SecurityContext createEmptyContext();
```

이 인터페이스를 통해 실제 저장 방식을 변경할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["SecurityContextHolder"]

    A --> B["SecurityContextHolderStrategy"]

    B --> C["ThreadLocalSecurityContextHolderStrategy"]

    B --> D["InheritableThreadLocalSecurityContextHolderStrategy"]

    B --> E["GlobalSecurityContextHolderStrategy"]

    C --> F["스레드별 SecurityContext"]

    D --> G["자식 스레드에 컨텍스트 상속"]

    E --> H["공통 SecurityContext"]
```

이 구조에서 중요한 점은 SecurityContextHolder가 특정 저장 방식에 강하게 의존하지 않도록 설계되어 있다는 사실입니다.

실제 저장 및 조회 작업은 전략 구현체가 수행합니다.

#### 2. SecurityContextHolder의 내부 위임 구조

Spring Security 6.2.x의 핵심 동작을 단순화하면 다음과 같습니다.

```java
public class SecurityContextHolder {

    private static SecurityContextHolderStrategy strategy;

    public static SecurityContext getContext() {

        return strategy.getContext();
    }

    public static void setContext(
            SecurityContext context
    ) {

        strategy.setContext(context);
    }

    public static void clearContext() {

        strategy.clearContext();
    }
}
```

이 코드는 실제 구현을 이해하기 위해 일부 초기화 및 관리 코드를 생략한 형태입니다.

핵심은 다음 코드입니다.

```java
return strategy.getContext();
```

즉, SecurityContextHolder가 직접 SecurityContext를 조회하는 것이 아니라 현재 설정된 전략 객체에 작업을 위임합니다.

이러한 구조 덕분에 Spring Security는 다양한 실행 환경에서 SecurityContext를 관리할 수 있습니다.

---

### SecurityContextHolderStrategy의 주요 구현 방식

Spring Security에서는 대표적으로 세 가지 저장 전략을 제공합니다.

| 전략 | 주요 특징 | 일반적인 활용 |
|---|---|---|
| MODE_THREADLOCAL | 스레드별 SecurityContext 관리 | 일반적인 Servlet 웹 애플리케이션 |
| MODE_INHERITABLETHREADLOCAL | 자식 스레드에 컨텍스트 상속 | 제한적인 스레드 상속 환경 |
| MODE_GLOBAL | 실행 환경에서 공통 컨텍스트 사용 | 특수한 독립 실행 애플리케이션 |

각 방식의 차이를 살펴보겠습니다.

#### 1. MODE_THREADLOCAL

```java
SecurityContextHolder.MODE_THREADLOCAL
```

일반적인 Servlet 기반 Spring Security 애플리케이션에서는 이 방식이 기본값으로 사용됩니다.

ThreadLocal을 이용하여 현재 스레드에 SecurityContext를 연결합니다.

따라서 서로 다른 스레드에서 실행되는 요청은 일반적으로 서로 다른 SecurityContext를 사용할 수 있습니다.

#### 2. MODE_INHERITABLETHREADLOCAL

```java
SecurityContextHolder.MODE_INHERITABLETHREADLOCAL
```

이 방식은 `InheritableThreadLocal`을 이용합니다.

자식 스레드가 생성될 때 부모 스레드의 SecurityContext를 전달받을 수 있습니다.

하지만 스레드 풀처럼 스레드가 재사용되는 환경에서는 예상하지 못한 동작이 발생할 수 있습니다.

또한 기본적인 컨텍스트 상속은 독립적인 SecurityContext 객체를 자동으로 깊은 복사하는 방식이 아닙니다.

따라서 부모와 자식 스레드가 같은 SecurityContext 객체를 참조하는 상황도 고려해야 합니다.

#### 3. MODE_GLOBAL

```java
SecurityContextHolder.MODE_GLOBAL
```

MODE_GLOBAL은 공통 SecurityContext를 활용하는 전략입니다.

일반적인 다중 사용자 웹서버에서는 적합하지 않습니다.

여러 사용자의 인증 정보가 분리되어야 하는 환경에서 공통 인증 컨텍스트를 사용하면 심각한 보안 문제가 발생할 수 있기 때문입니다.

따라서 일반적인 Spring Boot 웹 애플리케이션에서는 기본 ThreadLocal 전략을 사용하는 것이 적절합니다.

---

### ThreadLocal이란?

#### 1. ThreadLocal의 개념

ThreadLocal은 Java에서 제공하는 클래스입니다.

패키지는 다음과 같습니다.

```java
java.lang.ThreadLocal
```

ThreadLocal은 여러 스레드가 동일한 ThreadLocal 객체를 사용하더라도 각 스레드별로 서로 다른 값을 보관할 수 있도록 지원합니다.

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
private static final ThreadLocal<String> USER_CONTEXT =
        new ThreadLocal<>();
```

이 객체는 static 필드로 선언되어 있습니다.

따라서 여러 스레드가 같은 USER_CONTEXT 객체에 접근할 수 있습니다.

하지만 각 스레드가 저장하는 값은 서로 구분됩니다.

예를 들어 다음과 같습니다.

```text
Thread A
    |
    v
USER_CONTEXT.set("user01")
```

```text
Thread B
    |
    v
USER_CONTEXT.set("user02")
```

이후 각 스레드에서 값을 조회하면 다음과 같습니다.

```text
Thread A

USER_CONTEXT.get()

→ user01
```

```text
Thread B

USER_CONTEXT.get()

→ user02
```

즉, 같은 ThreadLocal 객체에 접근하더라도 현재 스레드에 연결된 값을 조회합니다.

이것이 ThreadLocal의 가장 중요한 특징입니다.

---

### ThreadLocal 동작 예제

다음 코드를 살펴보겠습니다.

```java
public class ThreadLocalExample {

    private static final ThreadLocal<String> USER_CONTEXT =
            new ThreadLocal<>();

    public static void main(String[] args)
            throws InterruptedException {

        Thread threadA = new Thread(() -> {

            try {

                USER_CONTEXT.set("user01");

                System.out.println(
                        Thread.currentThread().getName()
                                + ": "
                                + USER_CONTEXT.get()
                );

            } finally {

                USER_CONTEXT.remove();
            }

        }, "thread-A");

        Thread threadB = new Thread(() -> {

            try {

                USER_CONTEXT.set("user02");

                System.out.println(
                        Thread.currentThread().getName()
                                + ": "
                                + USER_CONTEXT.get()
                );

            } finally {

                USER_CONTEXT.remove();
            }

        }, "thread-B");

        threadA.start();
        threadB.start();

        threadA.join();
        threadB.join();
    }
}
```

실행 결과는 다음과 같은 형태가 됩니다.

```text
thread-A: user01

thread-B: user02
```

로그 출력 순서는 스레드 실행 시점에 따라 달라질 수 있습니다.

이 예제에서는 두 스레드가 같은 static ThreadLocal 객체를 사용합니다.

하지만 각 스레드에서 조회한 값은 다릅니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["static ThreadLocal"]

    A --> B["Thread A"]
    A --> C["Thread B"]
    A --> D["Thread C"]

    B --> E["user01"]
    C --> F["user02"]
    D --> G["user03"]
```

이처럼 ThreadLocal은 **공유되는 접근 지점과 스레드별 데이터 격리를 동시에 제공**할 수 있습니다.

따라서 SecurityContextHolder가 static 메서드를 제공하면서도 여러 사용자의 인증 정보를 구분할 수 있는 것입니다.

---

### ThreadLocalSecurityContextHolderStrategy 내부 구현

#### 1. ThreadLocal을 이용한 SecurityContext 저장

Spring Security 6.2.x에서는 다음 클래스를 확인할 수 있습니다.

```java
ThreadLocalSecurityContextHolderStrategy
```

패키지는 다음과 같습니다.

```java
org.springframework.security.core.context
```

이 클래스는 SecurityContextHolderStrategy 인터페이스를 구현합니다.

내부적으로 ThreadLocal을 이용하여 SecurityContext를 관리합니다.

Spring Security 6.2.x의 핵심적인 저장 구조는 다음과 같습니다.

```java
private static final ThreadLocal<Supplier<SecurityContext>>
        contextHolder = new ThreadLocal<>();
```

여기서 주목해야 할 부분은 다음 타입입니다.

```java
ThreadLocal<Supplier<SecurityContext>>
```

단순히 SecurityContext 객체를 직접 저장하는 형태가 아니라 `Supplier<SecurityContext>`를 이용하는 구조입니다.

Supplier는 필요할 때 값을 제공할 수 있는 함수형 인터페이스입니다.

이 구조는 SecurityContext를 지연 조회하는 기능과 연결됩니다.

#### 2. getContext()

ThreadLocalSecurityContextHolderStrategy의 핵심 구현을 단순화하면 다음과 같습니다.

```java
@Override
public SecurityContext getContext() {

    return getDeferredContext().get();
}
```

여기서 다음 메서드가 사용됩니다.

```java
getDeferredContext()
```

이 메서드는 현재 스레드에 연결된 SecurityContext를 제공하는 Supplier를 반환합니다.

#### 3. getDeferredContext()

핵심 동작을 단순화하면 다음과 같습니다.

```java
@Override
public Supplier<SecurityContext> getDeferredContext() {

    Supplier<SecurityContext> result =
            contextHolder.get();

    if (result == null) {

        SecurityContext context =
                createEmptyContext();

        result = () -> context;

        contextHolder.set(result);
    }

    return result;
}
```

이 코드는 이해를 위해 일부 내부 구현을 단순화한 형태입니다.

핵심적인 동작은 다음과 같습니다.

먼저 현재 스레드에 연결된 Supplier를 조회합니다.

```java
contextHolder.get();
```

아직 값이 없다면 새로운 SecurityContext를 생성합니다.

```java
SecurityContext context =
        createEmptyContext();
```

이후 해당 컨텍스트를 제공하는 Supplier를 현재 스레드의 ThreadLocal에 저장합니다.

```java
contextHolder.set(result);
```

따라서 다음과 같은 특징이 있습니다.

**현재 스레드에 SecurityContext가 설정되어 있지 않더라도 getContext()는 일반적으로 비어 있는 SecurityContext를 제공할 수 있습니다.**

하지만 해당 컨텍스트의 Authentication은 `null`일 수 있습니다.

#### 4. setContext()

SecurityContext를 등록할 때는 다음 메서드를 사용합니다.

```java
SecurityContextHolder.setContext(context);
```

내부적으로는 SecurityContextHolderStrategy의 setContext()가 호출됩니다.

ThreadLocal 기반 구현에서는 현재 스레드에 해당 컨텍스트를 연결합니다.

핵심 구조는 다음과 같습니다.

```java
@Override
public void setContext(
        SecurityContext context
) {

    Assert.notNull(
            context,
            "Only non-null SecurityContext instances are permitted"
    );

    contextHolder.set(() -> context);
}
```

이 코드는 Spring Security 6.2.x의 주요 처리 방식입니다.

여기서 중요한 점은 `SecurityContextHolder.setContext()`가 모든 스레드의 SecurityContext를 변경하는 것이 아니라는 사실입니다.

기본 ThreadLocal 전략에서는 **현재 스레드에 연결된 컨텍스트를 변경**합니다.

#### 5. clearContext()

SecurityContext를 정리할 때는 다음 메서드를 사용합니다.

```java
SecurityContextHolder.clearContext();
```

ThreadLocal 기반 구현에서는 다음과 같은 작업을 수행합니다.

```java
@Override
public void clearContext() {

    contextHolder.remove();
}
```

이 코드는 현재 스레드에 연결된 ThreadLocal 값을 제거합니다.

여기서 중요한 점은 다음과 같습니다.

`clearContext()`는 현재 실행 흐름의 SecurityContext를 제거합니다.

하지만 이 메서드 자체가 다음 작업을 수행하는 것은 아닙니다.

```text
HTTP 세션 무효화

브라우저 쿠키 삭제

JWT 폐기

Refresh Token DB 삭제
```

이러한 작업은 별도의 인증 및 로그아웃 정책으로 처리해야 합니다.

---

### 왜 ThreadLocal을 사용하는가?

#### 1. Servlet Container는 여러 요청을 동시에 처리한다

Spring Boot에서 Tomcat을 사용한다고 가정하겠습니다.

Tomcat은 여러 HTTP 요청을 동시에 처리하기 위해 스레드 풀을 사용합니다.

예를 들어 다음과 같은 사용자들이 동시에 접속했습니다.

```text
사용자 A

사용자 B

사용자 C
```

서버에서는 각 요청이 서로 다른 스레드에서 처리될 수 있습니다.

```text
사용자 A → Thread 1

사용자 B → Thread 2

사용자 C → Thread 3
```

이때 모든 사용자 인증 정보를 일반적인 static 필드 하나에 저장한다면 문제가 발생합니다.

예를 들어 다음과 같은 코드입니다.

```java
public class AuthenticationStore {

    public static Authentication authentication;
}
```

사용자 A의 인증 정보를 저장합니다.

```java
AuthenticationStore.authentication =
        authenticationA;
```

이후 사용자 B의 인증 정보를 저장합니다.

```java
AuthenticationStore.authentication =
        authenticationB;
```

그러면 사용자 A가 저장했던 인증 정보가 사용자 B의 인증 정보로 덮어써질 수 있습니다.

이 상태에서는 심각한 인증 정보 혼선이 발생할 수 있습니다.

따라서 여러 사용자의 인증 정보를 안전하게 구분할 필요가 있습니다.

Spring Security는 기본적으로 ThreadLocal 전략을 이용하여 실행 스레드별로 SecurityContext를 관리합니다.

---

### ThreadLocal 기반 인증 정보 격리

전체 구조를 살펴보겠습니다.

```mermaid
flowchart TD
    A["Tomcat Thread Pool"]

    A --> B["Thread 1"]
    A --> C["Thread 2"]
    A --> D["Thread 3"]

    B --> E["SecurityContext A"]
    C --> F["SecurityContext B"]
    D --> G["SecurityContext C"]

    E --> H["Authentication: user01"]
    F --> I["Authentication: user02"]
    G --> J["Authentication: user03"]
```

이 구조에서는 각 스레드가 자신에게 연결된 SecurityContext를 사용합니다.

예를 들어 Thread 1에서 다음 코드를 실행합니다.

```java
SecurityContextHolder.getContext()
        .getAuthentication();
```

Thread 1에 연결된 Authentication을 조회합니다.

Thread 2에서 동일한 코드를 실행하면 Thread 2에 연결된 Authentication을 조회합니다.

따라서 같은 static 메서드를 호출하더라도 서로 다른 인증 정보를 반환할 수 있습니다.

**SecurityContextHolder의 static 접근 방식과 ThreadLocal 기반 데이터 저장 방식은 서로 다른 개념입니다.**

SecurityContextHolder는 공통적인 접근 지점을 제공합니다.

ThreadLocalSecurityContextHolderStrategy는 스레드별 인증 정보 격리를 담당합니다.

---

### SecurityContext는 사용자별로 생성되는가?

여기서 정확하게 이해해야 할 부분이 있습니다.

SecurityContext는 단순히 사용자별로 하나씩 생성되어 영구적으로 유지되는 객체가 아닙니다.

기본 ThreadLocal 전략에서 중요한 기준은 **현재 실행 스레드와 요청 처리 흐름**입니다.

예를 들어 사용자 A가 요청을 보냈습니다.

```text
사용자 A
    |
    v
Thread 1
    |
    v
SecurityContext A
```

요청 처리가 완료되면 Spring Security는 현재 스레드에 연결된 SecurityContext를 정리합니다.

그다음 동일한 Thread 1이 사용자 B의 요청을 처리할 수 있습니다.

```text
사용자 B
    |
    v
Thread 1
    |
    v
SecurityContext B
```

즉, 같은 스레드라도 서로 다른 시간에 다른 사용자의 요청을 처리할 수 있습니다.

따라서 **ThreadLocal에 저장된 SecurityContext가 한 사용자에게 영구적으로 연결된다고 이해해서는 안 됩니다.**

ThreadLocal은 현재 스레드에서 실행 중인 작업의 컨텍스트를 구분하기 위한 수단입니다.

요청 사이에서 인증 정보를 유지할 것인지는 별도의 저장 및 복원 정책에 따라 결정됩니다.

---

### SecurityContext의 생명주기

#### 1. HTTP 요청 시작

클라이언트가 HTTP 요청을 보냅니다.

```http
GET /api/users/me HTTP/1.1
```

Servlet Container는 요청을 처리할 스레드를 할당합니다.

Spring Security의 SecurityContext 관련 필터는 해당 요청에서 사용할 컨텍스트를 준비합니다.

이때 기존 인증 상태를 저장소에서 조회할 수도 있고, 비어 있는 컨텍스트를 사용할 수도 있습니다.

#### 2. 인증 처리

인증 필터가 사용자 인증을 수행합니다.

예를 들어 JWT 기반 인증에서는 Access Token을 검증합니다.

```text
JWT 서명 검증
       |
       v
만료 시간 검증
       |
       v
사용자 정보 확인
       |
       v
Authentication 생성
```

인증에 성공하면 Authentication 객체를 SecurityContext에 등록할 수 있습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

#### 3. 후속 보안 필터 실행

AuthorizationFilter는 현재 SecurityContext에 저장된 Authentication을 확인하여 접근 권한을 판단합니다.

```text
Authentication
       |
       v
Authorities
       |
       v
인가 정책
       |
       v
접근 허용 또는 거부
```

#### 4. Controller 실행

인가에 성공하면 Controller가 실행됩니다.

Controller에서도 현재 Authentication을 조회할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

#### 5. 요청 종료

HTTP 요청 처리가 완료되면 Spring Security는 현재 스레드에 연결된 SecurityContext를 정리합니다.

이 작업이 필요한 이유는 Servlet Container의 스레드가 재사용될 수 있기 때문입니다.

전체 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant T as Tomcat Thread
    participant S as SecurityContextHolderFilter
    participant A as Authentication Filter
    participant Z as AuthorizationFilter
    participant R as Controller

    C->>T: HTTP 요청

    T->>S: 요청 처리 시작

    S->>S: SecurityContext 준비

    S->>A: 인증 필터 실행

    A->>A: Authentication 생성

    A->>S: SecurityContext에 인증 정보 등록

    S->>Z: 인가 처리 진행

    Z->>Z: Authentication 조회 및 권한 검사

    Z->>R: 접근 허용

    R-->>Z: 응답

    Z-->>S: 처리 반환

    S->>S: 현재 스레드의 SecurityContext 정리

    S-->>T: 처리 완료

    T-->>C: HTTP 응답
```

위 그림은 핵심 흐름을 단순화한 것입니다.

실제 인증 필터와 SecurityContextHolderFilter 사이에서는 동일한 실행 스레드에 연결된 SecurityContextHolderStrategy를 통해 인증 정보를 공유합니다.

---

### 왜 요청이 종료되면 SecurityContext를 정리해야 하는가?

#### 1. Tomcat의 스레드는 재사용된다

일반적인 Servlet Container는 매 요청마다 새로운 스레드를 생성하지 않습니다.

스레드 풀을 사용하여 기존 스레드를 재사용합니다.

예를 들어 다음과 같은 상황입니다.

```text
Thread 1
    |
    +-- 10:00 사용자 A의 요청
    |
    +-- 10:01 사용자 B의 요청
    |
    +-- 10:02 사용자 C의 요청
```

만약 사용자 A의 요청이 끝났는데도 ThreadLocal에 Authentication A가 남아 있다면 어떻게 될까요?

동일한 스레드가 사용자 B의 요청을 처리할 때 이전 인증 정보를 참조하는 문제가 발생할 수 있습니다.

이는 심각한 보안 문제입니다.

따라서 요청 처리 범위가 끝나면 현재 스레드의 SecurityContext를 정리해야 합니다.

#### 2. clearContext()의 중요성

Spring Security에서는 다음 메서드를 제공합니다.

```java
SecurityContextHolder.clearContext();
```

이 메서드는 현재 스레드에 연결된 SecurityContext를 제거합니다.

일반적으로 Spring Security의 필터 체인이 정상적으로 구성되어 있다면 요청 종료 시점의 SecurityContext 정리를 프레임워크가 수행합니다.

따라서 모든 Controller나 Service에서 직접 clearContext()를 호출해야 하는 것은 아닙니다.

하지만 Spring Security의 관리 범위를 벗어난 별도의 스레드에서 SecurityContext를 직접 설정했다면 정리 작업을 명확하게 수행해야 합니다.

예를 들어 다음과 같습니다.

```java
try {

    SecurityContext context =
            SecurityContextHolder.createEmptyContext();

    context.setAuthentication(authentication);

    SecurityContextHolder.setContext(context);

    // 인증 정보가 필요한 작업 수행

} finally {

    SecurityContextHolder.clearContext();
}
```

`finally` 블록을 사용하면 정상 종료뿐 아니라 예외가 발생하는 상황에서도 정리 작업을 실행할 수 있습니다.

이러한 방식은 스레드 풀과 같이 실행 스레드가 재사용되는 환경에서 중요합니다.

---

### 예제

#### 1. Spring Boot에서 현재 Authentication 조회하기

이번에는 실제 Spring Boot 애플리케이션에서 SecurityContextHolder를 사용해 현재 사용자 정보를 조회하는 예제를 작성하겠습니다.

기준 환경은 다음과 같습니다.

| 항목 | 환경 |
|---|---|
| Java | 17 이상 |
| Spring Boot | 3.2.x |
| Spring Security | 6.2.x |
| 웹 환경 | Spring MVC |
| 인증 방식 | HTTP Basic |
| SecurityContext 저장 | 요청 처리 중심 |

기본적인 동작 원리를 확인하기 위해 HTTP Basic 인증을 사용하겠습니다.

#### build.gradle

```groovy
plugins {
    id 'java'
    id 'org.springframework.boot' version '3.2.12'
    id 'io.spring.dependency-management' version '1.1.6'
}

group = 'com.example'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(17)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
    implementation 'org.springframework.boot:spring-boot-starter-security'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
    testImplementation 'org.springframework.security:spring-security-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

Spring Boot 3.2.x는 Spring Security 6.2.x 계열을 사용하는 환경입니다.

실제 프로젝트에서는 기존 Spring Boot 버전에 맞춰 의존성을 구성하면 됩니다.

---

### 2. SecurityConfig 구성

SecurityConfig에서는 HTTP Basic 인증을 활성화하겠습니다.

또한 HTTP 세션에 인증 상태를 저장하지 않도록 Stateless 정책을 적용합니다.

#### SecurityConfig.java

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;

import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
                .authorizeHttpRequests(auth -> auth

                        .requestMatchers("/public/**")
                        .permitAll()

                        .anyRequest()
                        .authenticated()
                )

                .httpBasic(
                        Customizer.withDefaults()
                )

                .sessionManagement(session -> session
                        .sessionCreationPolicy(
                                SessionCreationPolicy.STATELESS
                        )
                );

        return http.build();
    }

    @Bean
    public UserDetailsService userDetailsService(
            PasswordEncoder passwordEncoder
    ) {

        UserDetails user = User.withUsername("user01")
                .password(
                        passwordEncoder.encode(
                                "dev-only-ChangeMe-123!"
                        )
                )
                .roles("USER")
                .build();

        UserDetails admin = User.withUsername("admin")
                .password(
                        passwordEncoder.encode(
                                "dev-only-Admin-123!"
                        )
                )
                .roles("ADMIN")
                .build();

        return new InMemoryUserDetailsManager(
                user,
                admin
        );
    }

    @Bean
    public PasswordEncoder passwordEncoder() {

        return PasswordEncoderFactories
                .createDelegatingPasswordEncoder();
    }
}
```

위 코드는 로컬 환경에서 SecurityContextHolder의 동작을 확인하기 위한 예제입니다.

실제 운영 서비스에서는 테스트 계정을 코드에 고정하지 않고 별도의 사용자 저장소와 비밀번호 관리 정책을 적용해야 합니다.

이 설정에서 중요한 부분은 다음과 같습니다.

```java
.sessionCreationPolicy(
        SessionCreationPolicy.STATELESS
)
```

이 설정을 통해 Spring Security가 인증 상태를 유지하기 위해 HTTP 세션을 사용하지 않도록 구성합니다.

그러나 중요한 점이 있습니다.

**Stateless 인증이라고 해서 SecurityContextHolder를 사용하지 않는 것은 아닙니다.**

현재 HTTP 요청에서 사용할 인증 정보를 SecurityContextHolder에 등록하는 작업은 여전히 수행될 수 있습니다.

다만 다음 HTTP 요청에서는 인증 정보를 다시 확인해야 합니다.

---

### 3. 현재 사용자 정보 조회 API

이제 SecurityContextHolder를 이용하여 현재 사용자 정보를 조회하는 Controller를 작성하겠습니다.

#### SecurityContextController.java

```java
package com.example.demo.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;

import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class SecurityContextController {

    @GetMapping("/api/context")
    public ResponseEntity<Map<String, Object>> context() {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        if (authentication == null) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .build();
        }

        List<String> authorities =
                authentication.getAuthorities()
                        .stream()
                        .map(GrantedAuthority::getAuthority)
                        .toList();

        Map<String, Object> result =
                new LinkedHashMap<>();

        result.put(
                "username",
                authentication.getName()
        );

        result.put(
                "authenticated",
                authentication.isAuthenticated()
        );

        result.put(
                "authorities",
                authorities
        );

        result.put(
                "principalType",
                authentication.getPrincipal()
                        .getClass()
                        .getSimpleName()
        );

        result.put(
                "threadName",
                Thread.currentThread().getName()
        );

        return ResponseEntity.ok(result);
    }
}
```

이 코드는 현재 요청에서 사용 중인 Authentication을 조회합니다.

그리고 다음 정보를 반환합니다.

```text
사용자 이름

인증 상태

권한 목록

Principal 타입

현재 스레드 이름
```

여기서 사용자 비밀번호나 Credentials 원문은 응답에 포함하지 않았습니다.

실제 서비스에서도 인증 관련 민감한 정보를 외부 응답에 그대로 노출하지 않도록 주의해야 합니다.

---

### 4. HTTP 요청 실행

애플리케이션을 실행한 뒤 다음 명령어를 사용합니다.

```bash
curl -i \
  -u 'user01:dev-only-ChangeMe-123!' \
  http://localhost:8080/api/context
```

`-u` 옵션은 HTTP Basic 인증 정보를 전달합니다.

정상적으로 인증되면 다음과 같은 응답을 받을 수 있습니다.

```json
{
  "username": "user01",
  "authenticated": true,
  "authorities": [
    "ROLE_USER"
  ],
  "principalType": "User",
  "threadName": "http-nio-8080-exec-1"
}
```

스레드 이름은 실제 실행 환경에 따라 달라집니다.

여기서 확인할 수 있는 부분은 다음과 같습니다.

**첫 번째는 현재 사용자의 이름입니다.**

```json
{
  "username": "user01"
}
```

**두 번째는 현재 사용자에게 부여된 권한입니다.**

```json
{
  "authorities": [
    "ROLE_USER"
  ]
}
```

**세 번째는 현재 요청이 실행되는 스레드입니다.**

```json
{
  "threadName": "http-nio-8080-exec-1"
}
```

이제 다른 사용자로 요청해 보겠습니다.

```bash
curl -i \
  -u 'admin:dev-only-Admin-123!' \
  http://localhost:8080/api/context
```

예상 응답은 다음과 같습니다.

```json
{
  "username": "admin",
  "authenticated": true,
  "authorities": [
    "ROLE_ADMIN"
  ],
  "principalType": "User",
  "threadName": "http-nio-8080-exec-2"
}
```

요청을 처리하는 스레드는 같을 수도 있고 다를 수도 있습니다.

중요한 것은 현재 요청의 SecurityContext에 등록된 Authentication이 해당 요청의 사용자 정보를 표현한다는 점입니다.

---

### SecurityContextHolder를 사용할 때 주의할 점

#### 1. Authentication은 null일 수 있다

다음 코드를 살펴보겠습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

이 코드를 실행했다고 해서 반드시 Authentication 객체가 존재하는 것은 아닙니다.

예를 들어 애플리케이션이 시작되는 시점에는 현재 인증된 HTTP 요청이 존재하지 않을 수 있습니다.

따라서 다음과 같이 설정 클래스에서 인증 정보를 조회하면 문제가 발생할 수 있습니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    SecurityContextHolder.getContext()
            .getAuthentication()
            .getAuthorities();

    return http.build();
}
```

이 코드는 ApplicationContext 초기화 과정에서 실행될 수 있습니다.

그 시점에는 현재 인증 정보가 존재하지 않을 수 있습니다.

따라서 다음 메서드가 `null`을 반환할 수 있습니다.

```java
getAuthentication()
```

이후 다음 메서드를 호출하면 NullPointerException이 발생할 수 있습니다.

```java
getAuthorities()
```

즉, **SecurityContextHolder를 사용할 수 있다는 사실과 현재 인증 정보가 존재한다는 사실은 서로 다릅니다.**

사용자 인증 정보를 조회할 때는 해당 코드가 실제 인증된 요청의 실행 흐름에서 호출되는지 확인해야 합니다.

---

### 2. getContext()와 getAuthentication()의 차이

다음 코드를 살펴보겠습니다.

```java
SecurityContext context =
        SecurityContextHolder.getContext();
```

기본적인 SecurityContextHolderStrategy 구현에서는 getContext()가 일반적으로 null이 아닌 SecurityContext를 반환합니다.

하지만 다음 코드는 다릅니다.

```java
Authentication authentication =
        context.getAuthentication();
```

인증 정보가 설정되지 않았다면 Authentication은 null일 수 있습니다.

두 경우를 비교하면 다음과 같습니다.

| 조회 대상 | 일반적인 결과 |
|---|---|
| `SecurityContextHolder.getContext()` | SecurityContext 반환 |
| `context.getAuthentication()` | Authentication 또는 null |
| `authentication.getPrincipal()` | 인증 객체가 있을 때 Principal 반환 |
| `authentication.getAuthorities()` | 인증 객체가 있을 때 권한 반환 |

따라서 다음과 같은 방어 코드가 필요할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();

if (authentication == null) {

    // 인증 정보가 없는 경우
    return;
}
```

다만 Spring Security에서 익명 인증이 활성화된 경우에는 Authentication이 null이 아니더라도 익명 사용자일 수 있습니다.

따라서 인증 상태를 판단할 때는 익명 인증 여부도 고려해야 합니다.

---

### 3. AnonymousAuthenticationToken의 특징

Spring Security에서는 AnonymousAuthenticationFilter가 익명 사용자를 나타내는 Authentication 객체를 설정할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Principal: anonymousUser

Authority: ROLE_ANONYMOUS
```

여기서 중요한 부분이 있습니다.

`AnonymousAuthenticationToken`은 내부적으로 `isAuthenticated()`가 true일 수 있습니다.

따라서 다음 코드만으로 실제 로그인한 사용자인지 판단하면 안 됩니다.

```java
authentication.isAuthenticated();
```

Spring Security의 인가 정책에서 사용하는 `authenticated()`는 단순히 해당 메서드의 반환값만 확인하는 것과 다릅니다.

익명 인증 객체는 일반적인 인증된 사용자와 구분됩니다.

예를 들어 애플리케이션 코드에서는 다음과 같이 확인할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();

if (authentication == null
        || authentication instanceof AnonymousAuthenticationToken) {

    // 실제 사용자 인증 정보가 없는 경우
}
```

다만 인증 상태에 대한 세부 정책은 `AuthenticationTrustResolver`나 Spring Security의 인가 기능을 활용하는 것이 더 적절할 수 있습니다.

---

### 4. createEmptyContext()를 사용하는 이유

Authentication을 등록할 때 다음 코드를 작성할 수 있습니다.

```java
SecurityContextHolder.getContext()
        .setAuthentication(authentication);
```

동작할 수 있는 코드입니다.

하지만 Spring Security 공식 문서에서는 새로운 SecurityContext를 생성한 뒤 Authentication을 등록하는 방식을 제시합니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

이러한 방식을 사용하는 이유는 기존 SecurityContext 객체를 직접 수정했을 때 발생할 수 있는 공유 참조 및 경쟁 상태를 줄이기 위해서입니다.

특히 SecurityContext를 여러 실행 흐름에서 참조하는 상황이라면 기존 컨텍스트를 변경하는 방식이 예상하지 못한 영향을 줄 수 있습니다.

따라서 사용자 정의 인증 로직에서는 새로운 SecurityContext를 생성하고, 검증된 Authentication을 설정한 뒤 등록하는 방식이 적절합니다.

---

### Stateless JWT 인증에서 SecurityContextHolder 사용

#### 1. Stateless와 SecurityContextHolder는 다른 개념이다

JWT 인증 시스템에서는 다음과 같은 설정을 자주 사용합니다.

```java
http.sessionManagement(session -> session
        .sessionCreationPolicy(
                SessionCreationPolicy.STATELESS
        )
);
```

이 설정을 사용하면 Spring Security가 인증 상태를 유지하기 위해 HTTP 세션을 사용하지 않도록 구성할 수 있습니다.

그렇다면 SecurityContextHolder도 필요하지 않을까요?

그렇지 않습니다.

JWT 기반 인증에서도 현재 요청에 대한 인증 상태를 표현하기 위해 SecurityContextHolder를 사용할 수 있습니다.

예를 들어 다음과 같은 흐름입니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["JWT 인증 필터"]

    B --> C["Access Token 검증"]

    C --> D["사용자 정보 추출"]

    D --> E["Authentication 생성"]

    E --> F["SecurityContext 생성"]

    F --> G["SecurityContextHolder 등록"]

    G --> H["AuthorizationFilter"]

    H --> I["Controller"]

    I --> J["요청 종료"]

    J --> K["현재 스레드 SecurityContext 정리"]
```

이 구조에서는 JWT가 사용자 인증 정보의 원천이 됩니다.

SecurityContextHolder는 현재 요청에서 검증된 인증 결과를 보관하고 공유하는 역할을 수행합니다.

따라서 두 개념은 서로 다른 책임을 가집니다.

| 구분 | JWT | SecurityContextHolder |
|---|---|---|
| 목적 | 인증 정보 전달 및 검증 | 현재 실행 흐름의 인증 정보 접근 |
| 저장 위치 | 클라이언트 또는 요청 | 서버 실행 컨텍스트 |
| 유효성 판단 | 서명, 만료, 클레임 등 | 등록된 Authentication 사용 |
| 요청 간 유지 | JWT를 다시 전달 | 기본 ThreadLocal 값은 요청 종료 시 정리 |
| 주요 활용 | 인증 자격 증명 | 인증 및 인가 처리 연결 |

---

### 2. JWT 검증 이후 Authentication 등록

JWT를 정상적으로 검증했다고 가정하겠습니다.

사용자 정보는 다음과 같습니다.

```text
username: user01

role: ROLE_USER
```

이제 인증된 사용자를 나타내는 Authentication을 생성할 수 있습니다.

```java
Authentication authentication =
        UsernamePasswordAuthenticationToken.authenticated(
                userDetails,
                null,
                userDetails.getAuthorities()
        );
```

이후 SecurityContext를 생성합니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();
```

Authentication을 설정합니다.

```java
context.setAuthentication(authentication);
```

마지막으로 현재 실행 흐름에 등록합니다.

```java
SecurityContextHolder.setContext(context);
```

전체 코드는 다음과 같습니다.

```java
// JWT 서명, 만료 및 기타 필요한 검증이
// 모두 완료되었다고 가정한다.

Authentication authentication =
        UsernamePasswordAuthenticationToken.authenticated(
                userDetails,
                null,
                userDetails.getAuthorities()
        );

SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

여기서 중요한 점은 Authentication을 등록하기 전에 JWT 검증이 정상적으로 완료되어야 한다는 사실입니다.

클라이언트가 전달한 JWT의 사용자 이름이나 권한을 검증 없이 Authentication에 설정해서는 안 됩니다.

특히 서버 측 권한 변경을 즉시 반영해야 하는 서비스라면 JWT의 권한 정보만 사용할 것인지, 현재 서버의 사용자 권한을 추가로 확인할 것인지 정책을 결정해야 합니다.

---

### 3. JWT 기반 인증은 매 요청마다 Authentication을 생성할 수 있다

세션 기반 인증에서는 이전 요청에서 저장된 SecurityContext를 복원하여 사용할 수 있습니다.

반면 Stateless JWT 인증에서는 매 요청마다 JWT를 검증하고 Authentication을 구성할 수 있습니다.

예를 들어 다음과 같습니다.

```text
요청 1

Access Token A
      |
      v
JWT 검증
      |
      v
Authentication A
      |
      v
SecurityContext 등록
      |
      v
요청 종료 후 정리
```

이후 새로운 요청이 들어옵니다.

```text
요청 2

Access Token A
      |
      v
JWT 재검증
      |
      v
Authentication B
      |
      v
SecurityContext 등록
      |
      v
요청 종료 후 정리
```

두 요청은 같은 JWT를 사용할 수 있습니다.

하지만 각 HTTP 요청에서 사용하는 SecurityContext는 별도로 구성될 수 있습니다.

즉, **JWT를 이용한 Stateless 인증과 SecurityContextHolder의 요청 단위 사용은 서로 모순되지 않습니다.**

---

### SecurityContextHolder와 HTTP 세션의 관계

#### 1. SecurityContextHolder는 세션 저장소가 아니다

SecurityContextHolder를 HTTP 세션과 동일한 개념으로 이해하면 안 됩니다.

SecurityContextHolder는 현재 실행 흐름의 SecurityContext에 접근하기 위한 기능입니다.

반면 HTTP 세션은 여러 HTTP 요청 사이에서 사용자 상태를 유지하는 데 활용할 수 있습니다.

두 개념을 비교하면 다음과 같습니다.

| 구분 | SecurityContextHolder | HttpSession |
|---|---|---|
| 주요 목적 | 현재 인증 정보 접근 | 요청 간 상태 유지 |
| 기본 저장 특성 | ThreadLocal 기반 | 서버 측 세션 저장 |
| 생명주기 | 현재 실행 흐름 중심 | 세션 만료 또는 무효화까지 |
| 스레드와의 관계 | 현재 스레드와 연결 | 특정 스레드에 고정되지 않음 |
| 요청 간 인증 유지 | 단독으로 보장하지 않음 | 세션 저장소를 통해 가능 |

세션 기반 인증에서는 SecurityContextRepository를 이용하여 인증 상태를 저장하고 복원할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant F as SecurityContextHolderFilter
    participant R as SecurityContextRepository
    participant H as HttpSession
    participant A as Authentication Filter

    C->>F: HTTP 요청

    F->>R: SecurityContext 조회 준비

    R->>H: 기존 컨텍스트 조회

    H-->>R: 저장된 SecurityContext

    R-->>F: SecurityContext 제공

    F->>A: 후속 인증 처리

    A->>A: 필요 시 Authentication 생성

    Note over A,R: 요청 간 유지가 필요하면 명시적으로 저장

    A->>R: saveContext()

    R->>H: SecurityContext 저장
```

이 구조에서 중요한 역할을 수행하는 인터페이스가 다음과 같습니다.

```java
SecurityContextRepository
```

---

### SecurityContextRepository란?

`SecurityContextRepository`는 SecurityContext를 저장하고 조회하기 위한 인터페이스입니다.

대표적인 구현체는 다음과 같습니다.

| 구현체 | 특징 |
|---|---|
| HttpSessionSecurityContextRepository | HTTP 세션에 SecurityContext 저장 |
| NullSecurityContextRepository | SecurityContext를 저장하지 않음 |
| RequestAttributeSecurityContextRepository | 요청 속성을 이용한 SecurityContext 유지 |
| DelegatingSecurityContextRepository | 여러 Repository를 조합 |

세션 기반 인증에서는 HttpSessionSecurityContextRepository를 활용할 수 있습니다.

Stateless 인증에서는 NullSecurityContextRepository와 같은 구조를 사용할 수 있습니다.

여기서 특히 중요한 차이가 있습니다.

**SecurityContextHolder에 Authentication을 등록하는 작업과 SecurityContextRepository에 해당 컨텍스트를 저장하는 작업은 서로 다릅니다.**

예를 들어 다음 코드를 실행합니다.

```java
SecurityContextHolder.setContext(context);
```

이 코드는 현재 실행 흐름에 SecurityContext를 등록합니다.

하지만 다음 HTTP 요청에서도 해당 정보를 유지하려면 별도의 저장 처리가 필요할 수 있습니다.

Spring Security 6.x의 SecurityContextHolderFilter 기반 구성에서는 다음과 같은 명시적 저장이 중요합니다.

```java
securityContextRepository.saveContext(
        context,
        request,
        response
);
```

따라서 사용자 정의 로그인 기능을 구현할 때는 단순히 Authentication을 SecurityContextHolder에 등록하는 것만으로 세션 로그인이 유지된다고 가정해서는 안 됩니다.

---

### SecurityContextHolder와 비동기 처리

#### 1. ThreadLocal은 다른 스레드에 자동으로 전달되지 않는다

기본 ThreadLocal 전략에서 가장 중요한 제약입니다.

예를 들어 Controller에서 다음과 같은 코드를 실행한다고 가정하겠습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

현재 HTTP 요청 스레드에서는 Authentication이 정상적으로 조회됩니다.

그런데 다음과 같이 새로운 스레드를 생성하면 어떻게 될까요?

```java
new Thread(() -> {

    Authentication authentication =
            SecurityContextHolder.getContext()
                    .getAuthentication();

    System.out.println(authentication);

}).start();
```

기본 ThreadLocal 전략에서는 새로운 스레드에 기존 SecurityContext가 자동으로 전달되지 않습니다.

따라서 새로운 스레드에서는 Authentication이 null일 수 있습니다.

이를 구조로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청 스레드"]

    A --> B["SecurityContext A"]

    A --> C["새로운 스레드 생성"]

    C --> D["SecurityContextHolder.getContext()"]

    D --> E["기존 Authentication이 자동 전달되지 않음"]
```

이러한 문제가 발생하는 이유는 ThreadLocal이 스레드별 값을 관리하기 때문입니다.

---

### 2. @Async에서도 동일한 문제가 발생할 수 있다

Spring에서는 `@Async`를 이용하여 메서드를 비동기로 실행할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Async
public void sendNotification() {

    Authentication authentication =
            SecurityContextHolder.getContext()
                    .getAuthentication();

    // 현재 사용자 정보 활용
}
```

이 메서드가 별도의 스레드에서 실행된다면 기존 HTTP 요청의 SecurityContext가 자동으로 전달되지 않을 수 있습니다.

따라서 다음과 같은 상황이 발생할 수 있습니다.

```text
HTTP 요청 스레드

Authentication 존재
```

```text
@Async 실행 스레드

Authentication 없음
```

이를 해결하기 위해 단순히 SecurityContextHolder를 static으로 선언하는 방식은 의미가 없습니다.

SecurityContextHolder 자체가 이미 정적 접근 방식을 제공하기 때문입니다.

필요한 것은 **보안 컨텍스트를 다른 실행 스레드에 안전하게 전달하는 작업**입니다.

---

### 3. DelegatingSecurityContextAsyncTaskExecutor 활용

Spring Security는 비동기 실행에 SecurityContext를 연결하기 위한 기능을 제공합니다.

대표적으로 다음 클래스가 있습니다.

```java
DelegatingSecurityContextAsyncTaskExecutor
```

이 클래스는 비동기 작업을 실행할 때 SecurityContext를 전달할 수 있도록 지원합니다.

예를 들어 다음과 같이 구성할 수 있습니다.

#### AsyncConfig.java

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.scheduling.annotation.EnableAsync;

import org.springframework.core.task.AsyncTaskExecutor;

import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import org.springframework.security.task
        .DelegatingSecurityContextAsyncTaskExecutor;

@Configuration
@EnableAsync
public class AsyncConfig {

    @Bean("securedExecutor")
    public AsyncTaskExecutor securedExecutor() {

        ThreadPoolTaskExecutor delegate =
                new ThreadPoolTaskExecutor();

        delegate.setCorePoolSize(2);
        delegate.setMaxPoolSize(4);
        delegate.setQueueCapacity(50);

        delegate.setThreadNamePrefix("secured-");

        delegate.initialize();

        return new DelegatingSecurityContextAsyncTaskExecutor(
                delegate
        );
    }
}
```

위 예제에서는 기존 ThreadPoolTaskExecutor를 SecurityContext 전달 기능으로 감쌌습니다.

이제 다음과 같은 비동기 Service를 사용할 수 있습니다.

#### AsyncUserService.java

```java
package com.example.demo.service;

import org.springframework.scheduling.annotation.Async;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;

@Service
public class AsyncUserService {

    @Async("securedExecutor")
    public CompletableFuture<String> currentUsername() {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        String username = authentication == null
                ? "anonymous"
                : authentication.getName();

        return CompletableFuture.completedFuture(
                username
        );
    }
}
```

이 방식에서는 Spring Security가 제공하는 비동기 실행 지원을 활용할 수 있습니다.

다만 비동기 작업에 SecurityContext를 전달한다고 해서 모든 문제가 해결되는 것은 아닙니다.

비동기 작업이 실행되는 동안 사용자 권한이 변경될 수도 있습니다.

또한 인증 정보를 포함한 객체를 불필요하게 오래 보관하지 않도록 주의해야 합니다.

---

### 4. InheritableThreadLocal을 무조건 사용하면 안 되는 이유

비동기 실행에서 SecurityContext가 전달되지 않는 문제를 해결하기 위해 다음 전략을 사용하는 방법을 생각할 수 있습니다.

```java
SecurityContextHolder.setStrategyName(
        SecurityContextHolder.MODE_INHERITABLETHREADLOCAL
);
```

하지만 일반적인 Spring Boot 웹 애플리케이션에서는 이 방식을 신중하게 사용해야 합니다.

특히 스레드 풀에서는 스레드가 재사용됩니다.

예를 들어 다음과 같은 상황입니다.

```text
사용자 A
    |
    v
비동기 스레드 생성
    |
    v
SecurityContext A 상속
```

이후 해당 스레드를 사용자 B의 작업에서 재사용한다고 가정하겠습니다.

스레드 생성 시점의 인증 컨텍스트가 남아 있다면 의도하지 않은 사용자 정보가 사용될 위험이 있습니다.

또한 InheritableThreadLocal은 작업 제출 시점마다 인증 컨텍스트를 자동으로 새로 복사하는 방식이 아닙니다.

따라서 일반적인 스레드 풀 환경에서는 작업 실행 단위로 SecurityContext를 전달하고 정리하는 방식이 적절합니다.

이러한 목적을 위해 Spring Security가 제공하는 DelegatingSecurityContext 계열의 실행 도구를 활용할 수 있습니다.

---

### 실무에서의 활용

#### 1. 현재 사용자 조회 로직을 공통 컴포넌트로 분리한다

Controller와 Service에서 다음 코드를 반복한다고 가정하겠습니다.

```java
SecurityContextHolder.getContext()
        .getAuthentication();
```

이 코드가 여러 위치에 반복되면 인증 정보 조회 방식이 변경될 때 수정 범위가 커질 수 있습니다.

또한 각 클래스에서 null 처리나 익명 사용자 검증을 다르게 구현할 수 있습니다.

따라서 공통 컴포넌트로 분리할 수 있습니다.

```java
package com.example.demo.security;

import org.springframework.security.authentication
        .AnonymousAuthenticationToken;

import org.springframework.security.core.Authentication;

import org.springframework.security.core.context
        .SecurityContextHolder;

import org.springframework.stereotype.Component;

@Component
public class CurrentUserProvider {

    public String getUsername() {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        if (authentication == null
                || authentication instanceof AnonymousAuthenticationToken) {

            throw new IllegalStateException(
                    "인증된 사용자가 없습니다."
            );
        }

        return authentication.getName();
    }
}
```

이제 Service에서는 다음과 같이 사용할 수 있습니다.

```java
String username =
        currentUserProvider.getUsername();
```

이러한 구조는 인증 정보 조회 정책을 한곳에서 관리할 수 있다는 장점이 있습니다.

다만 실제 사용자 ID가 필요한 서비스에서는 username보다 변경되지 않는 내부 사용자 식별자를 사용하는 것이 더 적절할 수 있습니다.

---

#### 2. AuthorizationFilter가 사용할 Authentication을 먼저 준비한다

JWT 인증 시스템에서 사용자 정의 필터를 구현했다고 가정하겠습니다.

해당 필터는 JWT를 검증한 뒤 SecurityContextHolder에 Authentication을 등록합니다.

이후 AuthorizationFilter가 현재 사용자 권한을 검사합니다.

따라서 다음 순서가 중요합니다.

```text
JWT 인증 필터
       |
       v
JWT 검증
       |
       v
Authentication 생성
       |
       v
SecurityContextHolder 등록
       |
       v
AuthorizationFilter
       |
       v
접근 권한 검사
```

인증 필터가 AuthorizationFilter보다 늦게 실행되면 인가 처리 시점에 필요한 인증 정보가 존재하지 않을 수 있습니다.

따라서 사용자 정의 인증 필터를 등록할 때는 실행 위치를 명확하게 확인해야 합니다.

---

#### 3. 인증 정보가 null인 상황을 무조건 장애로 판단하지 않는다

다음 코드가 null을 반환한다고 가정하겠습니다.

```java
SecurityContextHolder.getContext()
        .getAuthentication();
```

이 상황은 여러 원인으로 발생할 수 있습니다.

| 상황 | 가능한 원인 |
|---|---|
| 애플리케이션 초기화 | 현재 인증 요청이 없음 |
| 비인증 요청 | Authentication이 생성되지 않음 |
| 비동기 스레드 | SecurityContext 미전달 |
| 요청 종료 이후 | SecurityContext 정리 완료 |
| 사용자 정의 필터 | Authentication 등록 누락 |
| Stateless 인증 | 현재 요청의 JWT 검증 실패 |

따라서 Authentication이 null이라는 사실만으로 Spring Security가 정상 동작하지 않는다고 판단해서는 안 됩니다.

먼저 해당 코드가 어떤 실행 시점과 스레드에서 호출되었는지 확인해야 합니다.

---

#### 4. ThreadLocal 값이 남아 있는 문제를 주의한다

ThreadLocal은 매우 유용하지만 스레드 풀 환경에서는 정리하지 않은 값이 다음 작업에 영향을 줄 수 있습니다.

예를 들어 개발자가 직접 별도의 인증 컨텍스트를 ThreadLocal에 저장하는 경우입니다.

```java
USER_CONTEXT.set(username);
```

작업이 끝난 뒤 다음 코드를 호출하지 않는다면 문제가 발생할 수 있습니다.

```java
USER_CONTEXT.remove();
```

특히 Servlet Container나 Executor의 스레드는 재사용될 수 있습니다.

따라서 ThreadLocal 값을 직접 관리하는 코드는 try-finally를 사용하여 정리하는 것이 좋습니다.

Spring Security의 관리 범위에 있는 SecurityContext는 일반적으로 관련 필터가 정리하지만, 개발자가 별도로 만든 ThreadLocal은 직접 관리해야 합니다.

---

#### 5. 로그아웃과 SecurityContext 정리를 구분한다

Spring Security에서 로그아웃을 처리할 때 SecurityContext를 정리할 수 있습니다.

```java
SecurityContextHolder.clearContext();
```

하지만 이 작업은 현재 스레드의 SecurityContext를 정리하는 것입니다.

세션 기반 인증에서는 HTTP 세션을 무효화해야 할 수 있습니다.

JWT 기반 인증에서는 Refresh Token을 서버 측에서 폐기해야 할 수 있습니다.

또한 기존 Access Token을 즉시 무효화하려면 별도의 정책이 필요할 수 있습니다.

따라서 로그아웃을 다음과 같이 구분해야 합니다.

| 작업 | 목적 |
|---|---|
| SecurityContextHolder.clearContext() | 현재 실행 흐름의 인증 정보 정리 |
| HttpSession.invalidate() | HTTP 세션 무효화 |
| Refresh Token 폐기 | 토큰 재발급 권한 종료 |
| Access Token 차단 | 기존 Access Token 사용 제한 |
| 인증 쿠키 삭제 | 브라우저의 인증 정보 정리 |

이러한 작업은 관련되어 있지만 동일한 기능은 아닙니다.

---

#### 6. 비동기 작업에서는 사용자 식별자만 전달하는 방식도 고려한다

비동기 작업에서 반드시 SecurityContext 전체를 전달해야 하는 것은 아닙니다.

예를 들어 이메일 발송 작업이 있다고 가정하겠습니다.

이 작업에는 현재 사용자의 모든 권한 정보가 필요하지 않을 수 있습니다.

사용자 ID만 있으면 충분할 수 있습니다.

그렇다면 다음과 같이 명시적으로 전달할 수 있습니다.

```java
notificationService.sendEmail(
        userId,
        email
);
```

이 방식은 SecurityContextHolder에 대한 의존성을 줄일 수 있습니다.

특히 메시지 큐를 이용하는 비동기 시스템에서는 SecurityContext 전체를 전달하기보다 필요한 사용자 식별자와 작업 정보를 메시지에 포함하는 방식이 적절할 수 있습니다.

다만 메시지에 포함된 사용자 식별자도 신뢰 경계와 권한 검증 정책에 따라 안전하게 처리해야 합니다.

---

#### 7. 인증 정보 조회 시 비밀번호를 노출하지 않는다

Authentication에는 Principal과 Credentials 등의 정보가 포함될 수 있습니다.

따라서 Authentication 객체 전체를 로그로 출력하는 것은 주의해야 합니다.

예를 들어 다음과 같은 코드는 피하는 것이 좋습니다.

```java
log.info(
        "Authentication: {}",
        authentication
);
```

구현체에 따라 인증 정보의 일부가 로그에 포함될 수 있기 때문입니다.

실무에서는 필요한 정보만 선택적으로 기록하는 것이 좋습니다.

```java
log.info(
        "Authenticated username: {}",
        authentication.getName()
);
```

특히 Credentials, Access Token, Refresh Token 등의 민감한 값은 로그에 직접 출력하지 않는 것이 좋습니다.

---

#### 8. SecurityContextHolder를 이용한 인증 여부 판단과 인가를 구분한다

다음과 같은 코드를 생각해 보겠습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

이후 권한 목록을 조회할 수 있습니다.

```java
authentication.getAuthorities();
```

하지만 모든 Controller나 Service에서 직접 권한 문자열을 비교해야 하는 것은 아닙니다.

Spring Security는 인가 기능을 별도로 제공합니다.

예를 들어 다음과 같습니다.

```java
@PreAuthorize("hasRole('ADMIN')")
```

또는 HTTP 요청 수준에서 다음과 같이 설정할 수 있습니다.

```java
.requestMatchers("/admin/**")
.hasRole("ADMIN")
```

따라서 SecurityContextHolder는 현재 인증 정보를 조회하기 위한 기능으로 이해하고, 실제 접근 권한 판단은 Spring Security의 인가 기능을 활용하는 것이 좋습니다.

---

#### 9. SecurityContextHolder와 SecurityContextRepository를 혼동하지 않는다

SecurityContextHolder와 SecurityContextRepository는 이름이 비슷하지만 역할이 다릅니다.

SecurityContextHolder는 현재 실행 흐름에서 SecurityContext를 조회하고 설정하는 데 사용됩니다.

SecurityContextRepository는 SecurityContext를 요청 간에 저장하거나 복원하는 데 사용됩니다.

이를 비교하면 다음과 같습니다.

| 구분 | SecurityContextHolder | SecurityContextRepository |
|---|---|---|
| 목적 | 현재 인증 정보 접근 | 인증 정보 저장 및 복원 |
| 주요 메서드 | getContext, setContext | loadDeferredContext, saveContext |
| 적용 범위 | 현재 실행 흐름 | 요청 또는 세션 등 저장 정책 |
| ThreadLocal | 기본 전략에서 사용 | 구현체에 따라 다름 |
| 세션 저장 | 직접 수행하지 않음 | 구현체에 따라 가능 |

이 차이를 이해하면 세션 기반 인증과 Stateless JWT 인증의 동작을 더욱 명확하게 구분할 수 있습니다.

---

#### 10. SecurityContextHolderStrategy는 일반적으로 변경하지 않는다

Spring Security는 여러 SecurityContextHolderStrategy 구현체를 제공합니다.

하지만 일반적인 Spring Boot Servlet 애플리케이션에서는 기본 ThreadLocal 전략을 변경할 필요가 거의 없습니다.

특히 MODE_GLOBAL은 다중 사용자 웹 환경에 적합하지 않습니다.

MODE_INHERITABLETHREADLOCAL 역시 스레드 풀 환경에서 예상하지 못한 인증 정보 상속 문제가 발생할 수 있습니다.

따라서 특별한 요구사항이 없다면 기본 전략을 유지하는 것이 좋습니다.

또한 다음 메서드는 실행 중인 애플리케이션에서 반복적으로 호출하지 않는 것이 좋습니다.

```java
SecurityContextHolder.setStrategyName(...);
```

이 메서드는 SecurityContextHolderStrategy를 재초기화할 수 있습니다.

따라서 애플리케이션 실행 중 전략을 변경하면 이미 사용 중인 스레드와 인증 컨텍스트에 예상하지 못한 영향을 줄 수 있습니다.

전략 변경이 반드시 필요하다면 애플리케이션 초기화 단계에서 일관되게 설정해야 합니다.

---

#### 11. 다중 스레드 환경에서는 SecurityContext의 공유 참조를 주의한다

ThreadLocal을 사용한다고 해서 SecurityContext 객체 자체가 자동으로 깊은 복사되는 것은 아닙니다.

예를 들어 두 스레드에 같은 SecurityContext 객체를 전달했다고 가정하겠습니다.

```text
Thread A
    |
    v
SecurityContext X
```

```text
Thread B
    |
    v
SecurityContext X
```

두 스레드는 각각 ThreadLocal에 값을 저장했더라도 실제로는 같은 SecurityContext 객체를 참조할 수 있습니다.

이 경우 한 스레드에서 Authentication을 변경하면 다른 스레드에도 영향을 줄 수 있습니다.

따라서 비동기 작업에 SecurityContext를 전달할 때는 단순히 ThreadLocal에 값을 설정했다는 사실만으로 완전한 격리가 보장된다고 생각해서는 안 됩니다.

특히 인증 상태를 변경하는 작업에서는 컨텍스트의 공유 여부를 고려해야 합니다.

---

#### 12. SecurityContextHolder는 요청 컨텍스트이지 영구 사용자 저장소가 아니다

SecurityContextHolder는 현재 요청이나 실행 흐름의 인증 상태를 표현하기 위한 구성요소입니다.

따라서 다음과 같은 정보를 장기적으로 보관하기 위한 저장소로 사용해서는 안 됩니다.

```text
사용자 프로필 전체

장바구니 데이터

결제 정보

구독 상태

비즈니스 도메인 데이터
```

필요한 경우 Authentication의 Principal에 최소한의 사용자 식별 정보와 권한 정보를 포함할 수 있습니다.

하지만 복잡한 도메인 데이터는 별도의 Repository나 Service에서 관리하는 것이 적절합니다.

SecurityContextHolder를 인증 상태에 접근하기 위한 수단으로 유지하면 보안 구성과 비즈니스 로직의 책임을 분리하기 쉽습니다.

---

### 구조

#### Spring Security 인증 정보 관리 전체 구조

지금까지 살펴본 내용을 하나의 구조로 정리하겠습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["Servlet Container"]

    B --> C["SecurityFilterChain"]

    C --> D["SecurityContextHolderFilter"]

    D --> E["SecurityContextHolder"]

    E --> F["SecurityContextHolderStrategy"]

    F --> G["ThreadLocal"]

    G --> H["SecurityContext"]

    H --> I["Authentication"]

    I --> J["Principal"]
    I --> K["Credentials"]
    I --> L["Authorities"]

    C --> M["Authentication Filter"]

    M --> N["인증 성공"]

    N --> H

    C --> O["AuthorizationFilter"]

    O --> E

    O --> P["접근 권한 검사"]

    P --> Q["Controller"]
```

이 구조에서 핵심적인 관계는 다음과 같습니다.

```text
SecurityContextHolder
          |
          v
SecurityContextHolderStrategy
          |
          v
ThreadLocal
          |
          v
SecurityContext
          |
          v
Authentication
          |
          +-- Principal
          |
          +-- Credentials
          |
          +-- Authorities
```

SecurityContextHolder는 정적 메서드를 제공하지만 실제 컨텍스트 저장과 조회는 SecurityContextHolderStrategy에 위임합니다.

기본 ThreadLocal 전략에서는 현재 스레드에 연결된 SecurityContext를 조회합니다.

SecurityContext에는 Authentication 객체가 포함될 수 있습니다.

Authentication에는 사용자 신원과 권한 등의 정보가 포함됩니다.

따라서 Spring Security의 여러 필터는 현재 실행 흐름에서 동일한 인증 정보를 활용할 수 있습니다.

---

### 정리

Spring Security는 여러 보안 필터가 서로 협력하여 인증과 인가를 처리하는 구조입니다.

예를 들어 로그인 필터는 사용자 인증을 수행합니다.

인가 필터는 현재 사용자의 권한을 확인합니다.

이때 앞에서 실행된 필터가 생성한 인증 정보를 뒤에서 실행되는 필터가 확인할 수 있어야 합니다.

Spring Security는 이러한 요구사항을 해결하기 위해 SecurityContextHolder를 제공합니다.

SecurityContextHolder는 현재 실행 흐름에서 사용할 SecurityContext에 접근할 수 있도록 지원합니다.

SecurityContext는 Authentication 객체를 보관할 수 있습니다.

Authentication은 다음과 같은 정보를 제공합니다.

```text
Principal

→ 인증 주체
```

```text
Credentials

→ 인증 증명 정보
```

```text
Authorities

→ 사용자 권한 목록
```

따라서 현재 인증 정보는 다음과 같이 조회할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

또한 Authentication을 직접 등록할 수 있습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

여기서 중요한 부분은 SecurityContextHolder의 내부 저장 방식입니다.

SecurityContextHolder는 static 메서드를 제공하지만 모든 사용자의 인증 정보를 하나의 공통 변수에 직접 저장하는 것은 아닙니다.

실제 저장과 조회는 SecurityContextHolderStrategy에 위임합니다.

기본 전략에서는 ThreadLocal을 사용합니다.

```java
ThreadLocal<Supplier<SecurityContext>>
```

ThreadLocal은 스레드별로 서로 다른 값을 저장할 수 있습니다.

따라서 여러 사용자의 HTTP 요청이 서로 다른 스레드에서 처리되더라도 각 스레드의 인증 정보를 구분할 수 있습니다.

```mermaid
flowchart TD
    A["SecurityContextHolder"]

    A --> B["ThreadLocalSecurityContextHolderStrategy"]

    B --> C["ThreadLocal"]

    C --> D["Thread 1"]
    C --> E["Thread 2"]
    C --> F["Thread 3"]

    D --> G["SecurityContext A"]
    E --> H["SecurityContext B"]
    F --> I["SecurityContext C"]

    G --> J["user01"]
    H --> K["user02"]
    I --> L["user03"]
```

하지만 ThreadLocal은 사용자별 영구 저장소가 아닙니다.

Servlet Container에서는 스레드가 재사용될 수 있으므로 요청 처리가 끝난 뒤 현재 SecurityContext를 정리해야 합니다.

Spring Security는 일반적인 필터 실행 구조에서 이러한 정리 작업을 수행합니다.

또한 세션 기반 인증과 JWT 기반 인증에서는 요청 간 인증 정보를 유지하는 방식이 다릅니다.

세션 기반 인증에서는 SecurityContextRepository를 이용하여 이전에 저장한 Authentication을 복원할 수 있습니다.

Stateless JWT 인증에서는 매 요청마다 JWT를 검증하고 새로운 Authentication을 생성할 수 있습니다.

두 인증 방식 모두 SecurityContextHolder를 활용할 수 있습니다.

따라서 다음 세 가지 개념을 구분해야 합니다.

**SecurityContextHolder는 현재 실행 흐름의 인증 정보에 접근하기 위한 기능입니다.**

**SecurityContextRepository는 인증 상태를 요청 간에 저장하고 복원하기 위한 기능입니다.**

**JWT는 클라이언트가 전달하는 인증 자격 증명이며, SecurityContextHolder 자체를 대체하는 기술이 아닙니다.**

마지막으로 ThreadLocal 전략에서는 비동기 실행도 고려해야 합니다.

`@Async`, `CompletableFuture`, ExecutorService 등을 이용하면 작업이 다른 스레드에서 실행될 수 있습니다.

이 경우 기본 ThreadLocal에 저장된 Authentication이 자동으로 전달되지 않습니다.

따라서 비동기 작업에서 인증 정보가 필요하다면 Spring Security가 제공하는 DelegatingSecurityContext 계열의 기능을 활용하거나 필요한 사용자 식별자를 명시적으로 전달할 수 있습니다.

결국 SecurityContextHolder의 역할을 정확하게 이해하려면 다음 질문에 답할 수 있어야 합니다.

| 질문 | 핵심 답변 |
|---|---|
| 인증 정보는 어디에 저장되는가? | SecurityContext의 Authentication |
| 현재 인증 정보는 어떻게 조회하는가? | SecurityContextHolder |
| 실제 저장 방식은 누가 결정하는가? | SecurityContextHolderStrategy |
| 기본 저장 방식은 무엇인가? | ThreadLocal |
| 여러 사용자의 인증 정보는 어떻게 구분되는가? | 실행 스레드별 SecurityContext |
| 요청 종료 후 인증 정보는 어떻게 되는가? | 현재 스레드의 컨텍스트 정리 |
| 세션 로그인은 어떻게 유지되는가? | SecurityContextRepository를 통한 저장 및 복원 |
| JWT 인증에서 SecurityContextHolder를 사용하는가? | 현재 요청의 Authentication을 관리하기 위해 사용 가능 |
| 비동기 스레드에도 인증 정보가 자동 전달되는가? | 기본 ThreadLocal에서는 자동 전달되지 않음 |

이러한 구조를 이해하면 Spring Security의 로그인, JWT 인증, 인가 처리, 로그아웃 및 비동기 처리에서 발생할 수 있는 인증 정보 관련 문제를 더욱 정확하게 분석할 수 있습니다.

#### 한 줄 요약

**SecurityContextHolder는 Spring Security에서 현재 실행 흐름의 SecurityContext에 접근하기 위한 정적 진입점이며, 기본적으로 ThreadLocal 기반 SecurityContextHolderStrategy를 사용하여 스레드별 인증 정보를 관리한다. SecurityContext에는 Authentication이 포함되며, 이를 통해 여러 보안 필터가 현재 사용자의 신원과 권한을 공유할 수 있다.**
