---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 2. 전반적인 동작 원리
date: '2026-12-15 00:00:01 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 2. 전반적인 동작 원리
[https://youtu.be/OmP-GNRLA0Y?si=xUzcGNjFYyIWCdUe](https://youtu.be/OmP-GNRLA0Y?si=xUzcGNjFYyIWCdUe)

# 스프링 시큐리티 내부 구조 - 2. 전반적인 동작 원리
{:toc}

---


### Spring Security 내부 구조 - 전반적인 동작 원리와 Servlet Filter 기반 아키텍처

Spring Security는 Spring 기반 애플리케이션에서 인증(Authentication), 인가(Authorization), 보안 취약점 대응 등의 기능을 제공하는 보안 프레임워크입니다.

일반적으로 Spring Boot에서 Spring Security를 사용하기 위해 다음 의존성을 추가합니다.

```groovy
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
    implementation 'org.springframework.boot:spring-boot-starter-security'
}
```

이후 `SecurityFilterChain`을 정의하고 인증 및 인가 정책을 구성할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    http.authorizeHttpRequests(auth -> auth
            .requestMatchers("/public/**").permitAll()
            .anyRequest().authenticated()
    );

    return http.build();
}
```

위 코드는 `/public/**` 경로에 대한 접근을 허용하고, 그 외 요청에는 인증을 요구하도록 구성합니다.

Spring Security를 활용하면 이처럼 비교적 간단한 설정만으로 HTTP 요청에 대한 보안 정책을 정의할 수 있습니다.

하지만 실제로 사용자가 API를 호출했을 때 Spring Security가 내부적으로 어떤 과정을 거쳐 인증과 인가를 처리하는지 이해하려면 조금 더 깊이 살펴볼 필요가 있습니다.

예를 들어 다음과 같은 질문이 발생할 수 있습니다.

**Spring Security는 HTTP 요청을 어느 시점에서 가로채는 것일까요?**

**Controller에 도달하기 전에 인증을 수행하는 이유는 무엇일까요?**

**Spring Security를 추가하면 기존 Spring MVC의 요청 처리 구조가 변경되는 것일까요?**

**Spring Security 내부의 여러 필터는 어떤 방식으로 연결되어 있을까요?**

이러한 질문에 답하려면 먼저 Spring Security가 없는 상태에서 HTTP 요청이 처리되는 과정을 이해해야 합니다.

그다음 Spring Security가 추가되었을 때 어떤 부분이 달라지는지 살펴보면 전체 구조를 더욱 명확하게 이해할 수 있습니다.

Spring Security의 Servlet 기반 아키텍처에서 가장 중요한 구성요소는 다음 세 가지입니다.

| 구성요소 | 핵심 역할 |
|---|---|
| `DelegatingFilterProxy` | Servlet Container와 Spring Bean 연결 |
| `FilterChainProxy` | Spring Security 필터 체인의 실행 및 선택 관리 |
| `SecurityFilterChain` | 실제 보안 처리를 담당하는 필터들의 집합 |

이번에는 이 세 가지 구성요소가 HTTP 요청 처리 과정에서 어떻게 연결되는지 중심으로 살펴보겠습니다.

---

### 개념

#### 1. Spring Security를 사용하지 않을 때 HTTP 요청 처리 구조

Spring Security의 동작을 이해하려면 먼저 일반적인 Spring MVC 애플리케이션의 HTTP 요청 처리 구조를 알아야 합니다.

클라이언트가 다음 API를 호출했다고 가정하겠습니다.

```http
GET /api/users HTTP/1.1
Host: localhost:8080
```

서버에는 다음 Controller가 존재합니다.

```java
@RestController
@RequestMapping("/api")
public class UserController {

    @GetMapping("/users")
    public String getUsers() {

        return "사용자 목록";
    }
}
```

클라이언트가 `/api/users`를 요청하면 최종적으로 `getUsers()` 메서드가 실행됩니다.

하지만 클라이언트의 HTTP 요청이 Controller에 직접 도달하는 것은 아닙니다.

일반적인 Spring Boot Servlet 애플리케이션에서는 다음과 같은 처리 과정을 거칩니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["Servlet FilterChain"]

    C --> D["Filter 1"]

    D --> E["Filter 2"]

    E --> F["DispatcherServlet"]

    F --> G["HandlerMapping"]

    G --> H["HandlerAdapter"]

    H --> I["Controller"]

    I --> J["Service"]

    J --> K["Repository"]
```

위 그림은 Spring MVC의 전체 요청 흐름을 이해하기 위해 주요 구성요소를 단순화한 것입니다.

핵심적으로 다음 세 영역으로 구분할 수 있습니다.

| 영역 | 주요 역할 |
|---|---|
| Servlet Container | HTTP 요청 수신 및 Servlet·Filter 실행 |
| Servlet FilterChain | 요청과 응답에 대한 사전·사후 처리 |
| Spring MVC | 요청 매핑, Controller 호출 및 응답 생성 |

사용자의 요청은 먼저 Servlet Container에 도달합니다.

이후 Servlet Filter들을 거쳐 DispatcherServlet으로 전달됩니다.

DispatcherServlet은 Spring MVC의 요청 처리 과정을 진행하고, 최종적으로 Controller를 호출합니다.

Spring Security는 바로 이 구조를 기반으로 동작합니다.

따라서 Spring Security를 이해하기 위한 첫 번째 핵심 개념은 **Servlet Filter**입니다.

---

### Servlet Container란?

#### 1. Servlet Container의 역할

Servlet Container는 Java Servlet을 실행하고 HTTP 요청을 처리할 수 있는 환경을 제공합니다.

대표적으로 Apache Tomcat이 있습니다.

Spring Boot 애플리케이션에서는 내장 Tomcat을 사용하여 웹서버를 실행하는 경우가 많습니다.

```text
Spring Boot Application
        |
        v
Embedded Tomcat
        |
        v
Servlet Container
        |
        +-- Servlet
        |
        +-- Filter
        |
        +-- Listener
```

Servlet Container는 HTTP 요청을 수신하고, 해당 요청을 처리할 Servlet과 Filter를 실행합니다.

또한 Servlet의 생명주기 및 요청 처리와 관련된 기능을 제공합니다.

예를 들어 다음과 같은 요청이 들어옵니다.

```http
GET /hello HTTP/1.1
```

Servlet Container는 요청에 적용되는 Filter들을 실행합니다.

이후 해당 요청을 처리할 Servlet에 전달합니다.

Spring MVC 애플리케이션에서는 일반적으로 `DispatcherServlet`이 이 역할을 담당합니다.

#### 2. DispatcherServlet과의 관계

DispatcherServlet은 Spring MVC에서 HTTP 요청을 처리하는 핵심 Servlet입니다.

DispatcherServlet은 요청 경로에 따라 적절한 Controller 메서드를 찾아 실행하도록 연결합니다.

예를 들어 다음 Controller가 있다고 가정하겠습니다.

```java
@RestController
public class HelloController {

    @GetMapping("/hello")
    public String hello() {

        return "Hello Spring";
    }
}
```

클라이언트가 `/hello`를 요청하면 일반적으로 다음 과정이 진행됩니다.

```text
Client
   |
   v
Tomcat
   |
   v
Servlet Filters
   |
   v
DispatcherServlet
   |
   v
HandlerMapping
   |
   v
HandlerAdapter
   |
   v
HelloController
   |
   v
HTTP Response
```

여기서 중요한 점은 **Servlet Filter와 DispatcherServlet이 서로 다른 계층에서 동작한다는 것**입니다.

Servlet Filter는 DispatcherServlet보다 앞에서 요청을 처리할 수 있습니다.

따라서 Controller가 실행되기 전에 인증이나 접근 제어와 같은 기능을 수행할 수 있습니다.

Spring Security는 이러한 구조를 활용하여 HTTP 요청에 보안 기능을 적용합니다.

---

### Servlet Filter란?

#### 1. Filter의 개념

Servlet Filter는 HTTP 요청과 응답을 가로채서 특정 작업을 수행할 수 있는 구성요소입니다.

일반적으로 다음과 같은 목적으로 활용됩니다.

| 활용 목적 | 설명 |
|---|---|
| 요청 로깅 | HTTP 요청 정보를 기록 |
| 인증 처리 | 사용자 인증 정보 확인 |
| 접근 제어 | 특정 요청의 처리 제한 |
| 인코딩 설정 | 요청 및 응답 문자 인코딩 처리 |
| 요청 정보 가공 | HTTP 요청 객체를 감싸거나 변경 |
| 응답 정보 가공 | 응답 헤더 및 내용 처리 |

Filter는 Servlet API에서 제공하는 인터페이스를 구현하여 작성할 수 있습니다.

Spring Boot 3.x에서는 Jakarta Servlet API를 사용합니다.

```java
import jakarta.servlet.Filter;
```

Filter 인터페이스의 핵심 메서드는 다음과 같습니다.

```java
void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain chain
) throws IOException, ServletException;
```

`doFilter()`는 HTTP 요청이 해당 Filter를 통과할 때 실행됩니다.

여기서 중요한 매개변수는 `FilterChain`입니다.

#### 2. FilterChain의 역할

FilterChain은 현재 Filter 이후에 실행할 구성요소들을 연결합니다.

다음 메서드를 통해 후속 처리를 진행할 수 있습니다.

```java
filterChain.doFilter(request, response);
```

이 메서드를 호출하면 다음 Filter 또는 최종 Servlet으로 요청을 전달합니다.

반대로 해당 메서드를 호출하지 않으면 일반적으로 이후 처리 과정으로 진행하지 않습니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
Filter A
   |
   v
Filter B
   |
   v
Filter C
   |
   v
DispatcherServlet
```

Filter A에서 다음 코드를 호출합니다.

```java
filterChain.doFilter(request, response);
```

그러면 Filter B가 실행됩니다.

Filter B에서도 같은 메서드를 호출하면 Filter C가 실행됩니다.

Filter C에서도 후속 처리를 진행하면 DispatcherServlet이 실행됩니다.

이처럼 여러 Filter가 순서대로 연결되는 구조를 FilterChain이라고 합니다.

---

### Filter의 실제 동작 원리

#### 1. 사용자 정의 Filter 구현

Filter의 내부 동작을 이해하기 위해 간단한 로깅 Filter를 만들어 보겠습니다.

```java
package com.example.demo.filter;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;

import java.io.IOException;

public class LoggingFilter implements Filter {

    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException {

        HttpServletRequest httpRequest =
                (HttpServletRequest) request;

        System.out.println(
                "[LoggingFilter] 요청 시작: "
                        + httpRequest.getRequestURI()
        );

        chain.doFilter(request, response);

        System.out.println(
                "[LoggingFilter] 요청 종료"
        );
    }
}
```

이 Filter는 HTTP 요청이 들어왔을 때 요청 시작 로그를 출력합니다.

이후 다음 코드를 실행합니다.

```java
chain.doFilter(request, response);
```

이 메서드가 실행되면 다음 Filter 또는 DispatcherServlet으로 요청 처리가 진행됩니다.

Controller의 처리까지 완료되고 제어가 돌아오면 다음 코드가 실행됩니다.

```java
System.out.println(
        "[LoggingFilter] 요청 종료"
);
```

여기서 중요한 특징이 있습니다.

**Filter는 요청이 Controller에 도달하기 전에 실행될 뿐만 아니라, 후속 처리가 끝난 이후에도 작업을 수행할 수 있습니다.**

#### 2. Filter의 실행 순서

두 개의 Filter가 존재한다고 가정하겠습니다.

```text
LoggingFilter

AuthenticationFilter
```

각 Filter에서 전처리와 후처리를 수행한다면 실행 순서는 다음과 같습니다.

```text
LoggingFilter 시작
        |
        v
AuthenticationFilter 시작
        |
        v
DispatcherServlet
        |
        v
Controller
        |
        v
AuthenticationFilter 종료
        |
        v
LoggingFilter 종료
```

실제 로그는 다음과 같이 출력될 수 있습니다.

```text
[LoggingFilter] 요청 시작
[AuthenticationFilter] 요청 시작

[Controller] API 처리

[AuthenticationFilter] 요청 종료
[LoggingFilter] 요청 종료
```

이 구조는 일반적인 순차 실행과 조금 다릅니다.

전처리는 Filter 등록 순서대로 실행됩니다.

후처리는 후속 호출에서 되돌아오는 과정이므로 역순으로 실행됩니다.

이를 메서드 호출 구조로 표현하면 다음과 같습니다.

```text
LoggingFilter.doFilter()
    |
    +-- AuthenticationFilter.doFilter()
            |
            +-- DispatcherServlet.service()
                    |
                    +-- Controller 실행
            |
            +-- AuthenticationFilter 후처리
    |
    +-- LoggingFilter 후처리
```

이러한 구조는 Spring Security의 보안 필터 체인을 이해할 때도 중요합니다.

Spring Security의 인증 및 인가 처리는 이러한 Filter 호출 구조 안에서 이루어지기 때문입니다.

---

### Spring Security를 추가하면 무엇이 달라지는가?

#### 1. 기존 요청 처리 구조

Spring Security를 사용하지 않는 애플리케이션에서는 다음과 같은 구조로 HTTP 요청이 처리됩니다.

```mermaid
flowchart LR
    A["Client"] --> B["Servlet Container"]

    B --> C["Filter A"]

    C --> D["Filter B"]

    D --> E["DispatcherServlet"]

    E --> F["Controller"]
```

HTTP 요청은 Servlet Container에서 관리하는 Filter들을 통과합니다.

이후 DispatcherServlet으로 전달되어 Controller가 실행됩니다.

#### 2. Spring Security를 추가한 구조

Spring Security 의존성을 추가하고 Servlet 기반 보안 기능이 구성되면 요청 처리 구조에 Spring Security 진입점이 추가됩니다.

대표적으로 `DelegatingFilterProxy`가 사용됩니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["Filter A"]

    C --> D["DelegatingFilterProxy"]

    D --> E["Spring Security"]

    E --> F["인증 및 인가 처리"]

    F --> G["Filter B"]

    G --> H["DispatcherServlet"]

    H --> I["Controller"]
```

이 그림에서 중요한 부분은 다음과 같습니다.

```text
DelegatingFilterProxy
         |
         v
Spring Security
```

Spring Security는 Servlet Container의 Filter 처리 과정에 진입점을 연결합니다.

이후 Spring이 관리하는 보안 구성요소를 통해 실제 보안 처리를 수행합니다.

따라서 기존 Controller의 모든 코드를 수정하지 않고도 인증 및 인가 기능을 추가할 수 있습니다.

#### 3. Spring Security가 Controller를 직접 수정하지 않는 이유

Spring Security가 HTTP 요청을 처리하기 위해 모든 Controller를 수정해야 한다면 어떤 문제가 발생할까요?

예를 들어 다음과 같은 API가 존재한다고 가정하겠습니다.

```text
/api/users

/api/orders

/api/payments

/api/products

/api/admin
```

각 Controller에서 직접 인증을 확인해야 할 수 있습니다.

```java
@GetMapping("/api/orders")
public String orders(
        HttpServletRequest request
) {

    // 사용자 인증 여부 확인

    // 권한 확인

    // 주문 조회
}
```

이러한 방식은 인증 로직과 비즈니스 로직을 강하게 결합할 수 있습니다.

또한 인증 정책이 변경되었을 때 여러 Controller를 수정해야 하는 문제가 발생할 수 있습니다.

Spring Security는 Servlet Filter 기반 구조를 활용하여 이러한 공통 보안 처리를 분리합니다.

```text
HTTP Request
      |
      v
Spring Security
      |
      +-- 인증
      |
      +-- 인가
      |
      +-- 보안 정책
      |
      v
Controller
      |
      v
Business Logic
```

물론 서비스 메서드 수준의 인가처럼 Controller나 Service와 연결되는 보안 기능도 존재합니다.

하지만 Servlet 기반 HTTP 요청 보안의 핵심 진입점은 Filter 구조입니다.

---

### Spring Security의 전체 아키텍처

Spring Security가 Servlet Filter 구조에 연결되는 과정을 조금 더 자세하게 살펴보겠습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    subgraph CONTAINER["Servlet FilterChain"]
        B --> C["일반 Servlet Filter"]

        C --> D["DelegatingFilterProxy"]

        D --> E["후속 Servlet Filter"]
    end

    subgraph SPRING["Spring ApplicationContext"]
        F["FilterChainProxy"]

        G["SecurityFilterChain"]

        H["Security Filter A"]
        I["Security Filter B"]
        J["Security Filter C"]

        F --> G

        G --> H
        H --> I
        I --> J
    end

    D --> F

    J -. "보안 처리 완료 후 후속 처리" .-> E

    E --> K["DispatcherServlet"]

    K --> L["Controller"]
```

이 구조를 이해할 때 중요한 구성요소는 세 가지입니다.

첫 번째는 `DelegatingFilterProxy`입니다.

두 번째는 `FilterChainProxy`입니다.

세 번째는 `SecurityFilterChain`입니다.

각 구성요소는 서로 다른 책임을 가지고 있습니다.

---

### DelegatingFilterProxy

#### 1. DelegatingFilterProxy란?

`DelegatingFilterProxy`는 Servlet Container의 Filter 실행 구조와 Spring ApplicationContext를 연결하는 역할을 수행합니다.

Servlet Container는 자신이 관리하는 Servlet과 Filter를 실행합니다.

반면 Spring ApplicationContext는 Spring Bean을 생성하고 관리합니다.

이 두 영역은 객체의 등록 및 생명주기 관리 방식이 다릅니다.

따라서 Servlet Container의 Filter 실행을 Spring Bean에 위임하기 위한 연결 지점이 필요합니다.

이 역할을 수행하는 클래스가 `DelegatingFilterProxy`입니다.

```mermaid
flowchart LR
    A["Servlet Container"] --> B["DelegatingFilterProxy"]

    B --> C["Spring ApplicationContext"]

    C --> D["Spring Bean"]
```

DelegatingFilterProxy는 Servlet Filter로 등록됩니다.

그리고 실제 처리는 Spring이 관리하는 Filter Bean에 위임합니다.

Spring Security 환경에서는 일반적으로 다음 이름의 Bean을 찾습니다.

```text
springSecurityFilterChain
```

이 이름의 Bean은 일반적으로 `FilterChainProxy`입니다.

따라서 다음과 같은 관계가 형성됩니다.

```text
Servlet Container
        |
        v
DelegatingFilterProxy
        |
        v
springSecurityFilterChain Bean
        |
        v
FilterChainProxy
```

#### 2. DelegatingFilterProxy의 동작 방식

DelegatingFilterProxy의 핵심 개념을 의사 코드로 표현하면 다음과 같습니다.

```java
public void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain chain
) throws IOException, ServletException {

    // Spring ApplicationContext에서
    // 위임 대상 Filter Bean 조회
    Filter delegate = getDelegateFilter();

    // 실제 Filter에 요청 처리 위임
    delegate.doFilter(
            request,
            response,
            chain
    );
}
```

위 코드는 실제 내부 구현을 그대로 복사한 것이 아니라 역할을 이해하기 위해 단순화한 의사 코드입니다.

핵심은 다음 코드입니다.

```java
delegate.doFilter(
        request,
        response,
        chain
);
```

DelegatingFilterProxy는 실제 보안 필터들을 직접 실행하는 것이 아닙니다.

Spring이 관리하는 Filter에 요청 처리를 위임합니다.

#### 3. 왜 Spring Bean을 직접 사용하지 않을까?

Servlet Container는 Spring ApplicationContext의 Bean 관리 체계와 독립적으로 동작할 수 있습니다.

또한 Servlet Filter의 등록 시점과 Spring Bean의 초기화 시점은 서로 다를 수 있습니다.

따라서 Servlet Container에서 Spring Bean을 직접 참조하도록 구성하면 생명주기 관리가 복잡해질 수 있습니다.

DelegatingFilterProxy는 이 문제를 해결하기 위한 연결 지점입니다.

Servlet Container에는 일반적인 Filter처럼 등록됩니다.

실제 보안 처리는 Spring이 관리하는 객체에 위임합니다.

이렇게 하면 Servlet 표준 구조와 Spring의 의존성 주입 및 Bean 관리 기능을 함께 활용할 수 있습니다.

#### 4. Spring Container로 요청을 넘긴다는 의미

여기서 한 가지 오해하기 쉬운 부분이 있습니다.

Spring Security의 동작을 설명할 때 다음과 같은 표현을 사용할 수 있습니다.

```text
Servlet Container
       |
       v
Spring Container
       |
       v
Servlet Container
```

이 표현은 전체 개념을 이해하기 위한 논리적인 구조입니다.

실제로 요청이 다른 서버나 별도의 네트워크로 이동하는 것은 아닙니다.

일반적인 Spring Boot Servlet 애플리케이션에서는 Servlet Container와 Spring ApplicationContext가 같은 애플리케이션 프로세스에서 동작합니다.

DelegatingFilterProxy는 Spring이 관리하는 Filter 객체의 메서드를 호출합니다.

따라서 보다 정확하게 표현하면 다음과 같습니다.

```text
Servlet Filter 실행
        |
        v
Spring Bean인 Filter 호출
        |
        v
보안 처리
        |
        v
후속 Servlet Filter 실행
```

즉, **Spring Container로 요청을 전달한다는 것은 Spring이 관리하는 객체에 처리를 위임한다는 의미**입니다.

새로운 HTTP 요청이 발생하는 것은 아닙니다.

---

### FilterChainProxy

#### 1. FilterChainProxy란?

DelegatingFilterProxy가 요청을 전달하는 대상은 일반적으로 `FilterChainProxy`입니다.

FilterChainProxy는 Spring Security가 제공하는 특수한 Filter입니다.

이 객체는 여러 SecurityFilterChain을 관리하고, HTTP 요청에 적합한 보안 필터 체인을 선택합니다.

```mermaid
flowchart TD
    A["DelegatingFilterProxy"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain A"]

    B --> D["SecurityFilterChain B"]

    B --> E["SecurityFilterChain C"]
```

FilterChainProxy의 핵심 책임은 다음과 같습니다.

| 책임 | 설명 |
|---|---|
| 필터 체인 관리 | 여러 SecurityFilterChain을 보유 |
| 요청 매칭 | 현재 요청에 적합한 체인 탐색 |
| 필터 실행 | 선택한 체인의 보안 필터 실행 |
| 보안 처리 지원 | HttpFirewall 등 공통 보안 기능 적용 |
| 요청 처리 관리 | 보안 필터 체인의 실행 및 종료 관리 |

여기서 중요한 것은 FilterChainProxy 자체가 사용자 이름과 비밀번호를 직접 검증하는 클래스가 아니라는 사실입니다.

실제 인증 및 인가 로직은 SecurityFilterChain에 포함된 개별 보안 필터들이 수행합니다.

FilterChainProxy는 해당 필터들이 올바르게 실행되도록 관리하는 역할을 담당합니다.

#### 2. FilterChainProxy가 필요한 이유

DelegatingFilterProxy만으로는 여러 보안 필터를 체계적으로 관리하기 어렵습니다.

예를 들어 인증 시스템에는 다음과 같은 작업이 필요할 수 있습니다.

```text
CSRF 검증

로그아웃 처리

로그인 인증

익명 사용자 처리

인가 처리
```

이러한 작업은 하나의 필터에 모두 구현하기보다 역할별 필터로 분리하는 것이 좋습니다.

```text
CsrfFilter

LogoutFilter

UsernamePasswordAuthenticationFilter

AnonymousAuthenticationFilter

AuthorizationFilter
```

Spring Security는 이러한 필터들을 SecurityFilterChain으로 구성합니다.

FilterChainProxy는 요청에 적합한 SecurityFilterChain을 선택하여 실행합니다.

이러한 구조를 통해 보안 정책의 확장성과 재사용성을 높일 수 있습니다.

---

### SecurityFilterChain

#### 1. SecurityFilterChain이란?

SecurityFilterChain은 HTTP 요청에 적용할 보안 필터들의 집합입니다.

Spring Security는 여러 보안 필터를 연결하여 인증, 인가, 보안 취약점 대응 등의 기능을 수행합니다.

```mermaid
flowchart TD
    A["SecurityFilterChain"]

    A --> B["SecurityContext 관련 Filter"]

    B --> C["CsrfFilter"]

    C --> D["LogoutFilter"]

    D --> E["인증 관련 Filter"]

    E --> F["AnonymousAuthenticationFilter"]

    F --> G["AuthorizationFilter"]
```

위 그림은 보안 필터의 역할을 중심으로 단순화한 예시입니다.

실제 필터의 종류와 순서는 Spring Security 버전 및 보안 설정에 따라 달라집니다.

각 필터는 자신의 책임을 수행합니다.

예를 들어 다음과 같습니다.

| 필터 | 주요 역할 |
|---|---|
| `SecurityContextHolderFilter` | SecurityContext를 사용할 수 있도록 처리 |
| `CsrfFilter` | CSRF 보호 |
| `LogoutFilter` | 로그아웃 요청 처리 |
| `UsernamePasswordAuthenticationFilter` | 사용자 이름과 비밀번호 기반 로그인 인증 |
| `BasicAuthenticationFilter` | HTTP Basic 인증 |
| `AnonymousAuthenticationFilter` | 익명 인증 정보 제공 |
| `ExceptionTranslationFilter` | 인증 및 인가 예외의 HTTP 처리 연결 |
| `AuthorizationFilter` | 요청에 대한 접근 권한 확인 |

여기서 중요한 점은 모든 애플리케이션에서 위 필터가 전부 실행되는 것은 아니라는 사실입니다.

예를 들어 HTTP Basic 인증을 활성화하지 않았다면 관련 필터 구성이 달라질 수 있습니다.

Form Login을 사용하지 않는다면 UsernamePasswordAuthenticationFilter가 활성화되지 않을 수도 있습니다.

따라서 SecurityFilterChain의 실제 구성은 개발자가 정의한 보안 설정에 영향을 받습니다.

#### 2. 실제 보안 로직은 SecurityFilterChain 내부에서 처리된다

사용자가 로그인 요청을 보냈다고 가정하겠습니다.

```http
POST /login HTTP/1.1
```

Form Login이 구성된 환경에서는 UsernamePasswordAuthenticationFilter가 로그인 요청을 처리할 수 있습니다.

반면 다음과 같은 API 요청이 들어왔다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <ACCESS_TOKEN>
```

JWT 기반 인증이 구성된 환경에서는 해당 토큰을 처리하는 인증 필터가 동작할 수 있습니다.

즉, 요청 종류와 활성화된 인증 방식에 따라 실행되는 보안 기능이 달라집니다.

이를 다음과 같이 표현할 수 있습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain"]

    C --> D{"요청 및 인증 방식"}

    D --> E["로그인 인증 처리"]

    D --> F["JWT 인증 처리"]

    D --> G["인가 처리"]
```

각 보안 필터는 자신의 책임에 맞는 작업을 수행합니다.

이처럼 Spring Security는 하나의 거대한 보안 로직이 아니라 여러 필터의 협력으로 동작합니다.

---

### 세 가지 핵심 구성요소 비교

지금까지 살펴본 내용을 비교하면 다음과 같습니다.

| 구분 | DelegatingFilterProxy | FilterChainProxy | SecurityFilterChain |
|---|---|---|---|
| 역할 | Servlet과 Spring 연결 | 보안 필터 체인 관리 | 실제 보안 필터 집합 |
| 주요 위치 | Servlet FilterChain | Spring ApplicationContext | FilterChainProxy 내부 |
| 핵심 동작 | Spring Bean에 위임 | 적합한 체인 선택 | 인증·인가 관련 필터 제공 |
| 여러 개 관리 | 일반적으로 하나의 진입점 | 여러 체인 관리 | 여러 개 등록 가능 |
| 요청 처리 | 위임 | 체인 선택 및 실행 | 개별 필터가 실제 처리 |
| 주요 관심사 | 실행 환경 연결 | 보안 처리 흐름 관리 | 보안 정책 실행 |

이를 하나의 문장으로 정리하면 다음과 같습니다.

**DelegatingFilterProxy는 Spring Security로 연결하고, FilterChainProxy는 실행할 보안 체인을 선택하며, SecurityFilterChain의 개별 필터들이 실제 보안 로직을 수행합니다.**

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Client"]

    B["Servlet Container"]

    C["DelegatingFilterProxy"]

    D["FilterChainProxy"]

    E{"SecurityFilterChain 선택"}

    F["SecurityFilterChain A"]

    G["SecurityFilterChain B"]

    H["SecurityFilterChain C"]

    I["Security Filters"]

    J["DispatcherServlet"]

    K["Controller"]

    A --> B

    B --> C

    C --> D

    D --> E

    E --> F

    E --> G

    E --> H

    F --> I

    G --> I

    H --> I

    I --> J

    J --> K
```

여기서 여러 SecurityFilterChain은 선택 가능한 후보입니다.

하나의 요청이 항상 모든 SecurityFilterChain을 통과하는 것은 아닙니다.

이 차이를 이해해야 합니다.

---

### 여러 SecurityFilterChain을 등록할 수 있는 이유

#### 1. 요청마다 서로 다른 보안 정책을 적용할 수 있다

Spring Security에서는 SecurityFilterChain을 여러 개 등록할 수 있습니다.

예를 들어 다음과 같은 애플리케이션이 있다고 가정하겠습니다.

```text
/api/**
```

API 요청에는 JWT 인증을 적용하고 싶습니다.

반면 다음 경로는 다른 인증 정책을 사용하고 싶습니다.

```text
/admin/**
```

또한 공개 리소스는 인증 없이 접근할 수 있도록 구성할 수도 있습니다.

```text
/public/**
```

이러한 요구사항을 하나의 SecurityFilterChain에서 처리할 수도 있지만, 필요하다면 여러 체인으로 분리할 수 있습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["FilterChainProxy"]

    B --> C{"요청 경로 확인"}

    C -->|"/api/**"| D["API SecurityFilterChain"]

    C -->|"/admin/**"| E["Admin SecurityFilterChain"]

    C -->|"기타"| F["Default SecurityFilterChain"]

    D --> G["API 인증 정책"]

    E --> H["관리자 인증 정책"]

    F --> I["기본 보안 정책"]
```

이러한 구조에서는 요청 범위에 따라 서로 다른 필터 구성을 적용할 수 있습니다.

#### 2. 하나의 요청은 어떤 SecurityFilterChain을 사용하는가?

여기서 중요한 질문이 있습니다.

여러 SecurityFilterChain이 등록되어 있다면 요청이 모든 체인을 순서대로 실행할까요?

그렇지 않습니다.

**FilterChainProxy는 등록된 SecurityFilterChain 중 요청과 처음 일치하는 체인 하나를 선택합니다.**

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```text
SecurityFilterChain A

/api/**
```

```text
SecurityFilterChain B

/**
```

이때 다음 요청이 들어옵니다.

```http
GET /api/users
```

이 요청은 두 패턴에 모두 일치할 수 있습니다.

하지만 FilterChainProxy는 우선순위가 높은 체인부터 확인합니다.

SecurityFilterChain A가 먼저 일치한다면 A를 선택합니다.

그리고 B를 추가로 실행하지 않습니다.

```text
GET /api/users
       |
       v
FilterChainProxy
       |
       v
SecurityFilterChain A 선택
       |
       v
A에 등록된 보안 필터 실행
```

따라서 SecurityFilterChain을 여러 개 등록할 때는 우선순위와 요청 매칭 범위를 정확하게 관리해야 합니다.

---

### 예제

#### 1. Spring Boot에서 여러 SecurityFilterChain 구성

이번에는 두 개의 SecurityFilterChain을 등록하는 예제를 살펴보겠습니다.

첫 번째 체인은 `/api/**` 경로에 적용합니다.

두 번째 체인은 나머지 요청에 적용합니다.

설명에 사용하는 환경은 Spring Boot 3.x와 Spring Security 6.x입니다.

#### SecurityConfig.java

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;

import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;

import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;

import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    /**
     * API 요청에 적용할 SecurityFilterChain
     */
    @Bean
    @Order(1)
    public SecurityFilterChain apiSecurityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
                .securityMatcher("/api/**")

                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/open")
                        .permitAll()

                        .anyRequest()
                        .authenticated()
                )

                .httpBasic(Customizer.withDefaults())

                .sessionManagement(session -> session
                        .sessionCreationPolicy(
                                SessionCreationPolicy.STATELESS
                        )
                );

        return http.build();
    }

    /**
     * 그 외 요청에 적용할 SecurityFilterChain
     */
    @Bean
    public SecurityFilterChain defaultSecurityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http.authorizeHttpRequests(auth -> auth
                .anyRequest()
                .denyAll()
        );

        return http.build();
    }

    /**
     * 예제용 사용자
     */
    @Bean
    public UserDetailsService userDetailsService(
            PasswordEncoder passwordEncoder
    ) {

        UserDetails user = User.withUsername("reader")
                .password(
                        passwordEncoder.encode(
                                "dev-only-ChangeMe-123!"
                        )
                )
                .roles("USER")
                .build();

        return new InMemoryUserDetailsManager(user);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {

        return PasswordEncoderFactories
                .createDelegatingPasswordEncoder();
    }
}
```

위 코드는 SecurityFilterChain의 선택 원리를 확인하기 위한 예제입니다.

사용자 계정은 로컬 실행을 위한 것이며, 운영 환경에서는 별도의 사용자 저장소와 비밀번호 관리 정책을 적용해야 합니다.

#### 2. @Order의 역할

다음 코드를 살펴보겠습니다.

```java
@Order(1)
```

`@Order`는 여러 SecurityFilterChain의 우선순위를 지정하는 데 사용합니다.

숫자가 작을수록 높은 우선순위를 갖습니다.

따라서 다음과 같은 구조가 됩니다.

```text
SecurityFilterChain 1

@Order(1)

/api/**
```

```text
SecurityFilterChain 2

기본 우선순위

나머지 요청
```

FilterChainProxy는 우선순위에 따라 요청과 일치하는 SecurityFilterChain을 탐색합니다.

#### 3. securityMatcher()의 역할

다음 코드는 SecurityFilterChain 자체의 적용 범위를 설정합니다.

```java
.securityMatcher("/api/**")
```

따라서 해당 SecurityFilterChain은 `/api/**`에 해당하는 요청에 적용됩니다.

예를 들어 다음 요청이 들어옵니다.

```http
GET /api/users
```

이 요청은 `/api/**` 패턴에 일치합니다.

따라서 첫 번째 SecurityFilterChain이 선택됩니다.

반면 다음 요청은 어떨까요?

```http
GET /outside
```

이 요청은 `/api/**`에 일치하지 않습니다.

따라서 다음 SecurityFilterChain을 확인합니다.

최종적으로 기본 SecurityFilterChain이 선택됩니다.

#### 4. securityMatcher()와 requestMatchers()의 차이

두 메서드는 이름이 비슷하지만 역할이 다릅니다.

```java
.securityMatcher("/api/**")
```

이 설정은 SecurityFilterChain 자체의 적용 대상을 결정합니다.

반면 다음 코드는 해당 체인 내부의 인가 정책을 정의합니다.

```java
.authorizeHttpRequests(auth -> auth
        .requestMatchers("/api/open").permitAll()
        .anyRequest().authenticated()
)
```

차이를 정리하면 다음과 같습니다.

| 구분 | securityMatcher() | requestMatchers() |
|---|---|---|
| 사용 목적 | SecurityFilterChain 선택 | 인가 정책 적용 대상 구분 |
| 적용 범위 | 전체 보안 체인 | 선택된 체인 내부 |
| 처리 주체 | FilterChainProxy의 체인 선택 과정 | 인가 처리 |
| 대표적인 사용 | `/api/**` 체인 구분 | `/api/open` 공개 여부 지정 |

따라서 두 설정을 혼동해서는 안 됩니다.

**securityMatcher()는 어떤 보안 체인을 실행할지 결정하고, authorizeHttpRequests()의 requestMatchers()는 선택된 체인에서 어떤 접근 정책을 적용할지 결정합니다.**

---

### 실제 요청으로 동작 확인

#### 1. Controller 생성

다음 Controller를 생성하겠습니다.

```java
package com.example.demo.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ApiController {

    @GetMapping("/api/open")
    public String open() {

        return "Public API";
    }

    @GetMapping("/api/user")
    public String user() {

        return "Authenticated API";
    }

    @GetMapping("/outside")
    public String outside() {

        return "Outside API";
    }
}
```

이제 각 경로에 요청을 보내면 어떤 SecurityFilterChain이 적용되는지 확인할 수 있습니다.

#### 2. 공개 API 요청

```bash
curl -i http://localhost:8080/api/open
```

이 요청은 `/api/**` 패턴에 일치합니다.

따라서 첫 번째 SecurityFilterChain이 선택됩니다.

해당 체인에서는 다음과 같이 설정했습니다.

```java
.requestMatchers("/api/open").permitAll()
```

따라서 인증 없이 접근할 수 있습니다.

예상 응답은 다음과 같습니다.

```http
HTTP/1.1 200 OK

Public API
```

#### 3. 인증이 필요한 API 요청

```bash
curl -i http://localhost:8080/api/user
```

이 요청도 첫 번째 SecurityFilterChain이 선택됩니다.

하지만 `/api/user`는 공개 경로가 아닙니다.

따라서 다음 설정이 적용됩니다.

```java
.anyRequest().authenticated()
```

인증 정보가 없다면 HTTP Basic 인증을 요구합니다.

예상 응답은 다음과 같습니다.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Basic realm="Realm"
```

정상적인 사용자 정보를 전달하면 인증된 요청으로 처리할 수 있습니다.

```bash
curl -i \
  -u 'reader:dev-only-ChangeMe-123!' \
  http://localhost:8080/api/user
```

정상적으로 인증되면 다음 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK

Authenticated API
```

#### 4. 다른 경로 요청

이번에는 다음 요청을 보냅니다.

```bash
curl -i http://localhost:8080/outside
```

`/outside`는 첫 번째 SecurityFilterChain의 `/api/**` 패턴에 일치하지 않습니다.

따라서 기본 SecurityFilterChain이 선택됩니다.

해당 체인에는 다음과 같이 설정했습니다.

```java
.anyRequest().denyAll()
```

따라서 접근이 거부됩니다.

실제 HTTP 상태 코드와 응답 형태는 해당 체인의 인증 진입점 및 예외 처리 설정에 따라 달라질 수 있습니다.

#### 5. 요청별 실행 구조 정리

| 요청 | 선택되는 체인 | 인가 정책 | 결과 |
|---|---|---|---|
| `/api/open` | API 체인 | permitAll | 접근 허용 |
| `/api/user` | API 체인 | authenticated | 인증 필요 |
| `/outside` | 기본 체인 | denyAll | 접근 거부 |

이처럼 FilterChainProxy는 요청에 적합한 SecurityFilterChain을 선택하여 실행합니다.

---

### FilterChainProxy의 내부 선택 원리

FilterChainProxy가 SecurityFilterChain을 선택하는 과정을 의사 코드로 살펴보겠습니다.

```java
for (SecurityFilterChain securityFilterChain : filterChains) {

    if (securityFilterChain.matches(request)) {

        List<Filter> filters =
                securityFilterChain.getFilters();

        // 선택된 필터 목록으로 요청 처리

        break;
    }
}
```

위 코드는 실제 구현을 단순화한 의사 코드입니다.

핵심은 다음 두 메서드입니다.

```java
securityFilterChain.matches(request);
```

```java
securityFilterChain.getFilters();
```

`matches()`는 현재 요청이 해당 SecurityFilterChain의 적용 대상인지 확인합니다.

`getFilters()`는 해당 체인에 포함된 보안 필터 목록을 반환합니다.

FilterChainProxy는 처음 일치한 체인의 필터를 실행합니다.

여기서 반드시 이해해야 할 부분이 있습니다.

**SecurityFilterChain이 여러 개 존재한다고 해서 하나의 요청이 모든 체인을 순서대로 통과하는 것은 아닙니다.**

여러 체인은 선택 가능한 후보입니다.

선택된 체인의 내부 필터들이 실제로 순차 실행됩니다.

---

### 구조

#### 1. 전체 요청 처리 시퀀스

Spring Security가 적용된 애플리케이션에서 요청이 처리되는 전체 과정을 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant T as Tomcat
    participant D as DelegatingFilterProxy
    participant P as FilterChainProxy
    participant S as SecurityFilterChain
    participant M as DispatcherServlet
    participant A as Controller

    C->>T: HTTP 요청

    T->>D: Servlet Filter 실행

    D->>P: Spring Bean에 처리 위임

    P->>P: SecurityFilterChain 탐색

    P->>S: 일치하는 체인 실행

    S->>S: 보안 필터 실행

    S->>S: 인증 및 인가 처리

    alt 접근 허용
        S->>M: 후속 요청 처리

        M->>A: Controller 호출

        A-->>M: 응답 생성

        M-->>S: 응답 반환

        S-->>P: 보안 처리 종료

        P-->>D: 처리 반환

        D-->>T: 처리 반환

        T-->>C: HTTP 응답

    else 접근 거부
        S-->>P: 보안 오류 응답

        P-->>D: 처리 반환

        D-->>T: 처리 반환

        T-->>C: HTTP 오류 응답
    end
```

이 구조에서 중요한 점은 인증과 인가 처리에 실패하면 Controller가 실행되지 않을 수 있다는 것입니다.

반대로 보안 검증에 성공하면 후속 Servlet 처리 과정이 진행됩니다.

#### 2. 필터 체인은 요청을 어떻게 반환하는가?

Servlet FilterChain은 메서드 호출 방식으로 동작합니다.

따라서 보안 필터의 실행과 후속 처리 반환도 호출 스택의 흐름으로 이해할 수 있습니다.

```text
DelegatingFilterProxy.doFilter()
    |
    +-- FilterChainProxy.doFilter()
            |
            +-- SecurityFilter A.doFilter()
                    |
                    +-- SecurityFilter B.doFilter()
                            |
                            +-- SecurityFilter C.doFilter()
                                    |
                                    +-- DispatcherServlet
                                            |
                                            +-- Controller
```

Controller에서 응답을 생성하면 후속 호출이 반환됩니다.

```text
Controller 반환
      |
      v
SecurityFilter C 반환
      |
      v
SecurityFilter B 반환
      |
      v
SecurityFilter A 반환
      |
      v
FilterChainProxy 반환
      |
      v
DelegatingFilterProxy 반환
```

물론 실제 Spring Security에서는 특정 필터가 인증 실패 응답을 작성하거나 예외를 처리하여 후속 실행을 중단할 수 있습니다.

하지만 기본적인 FilterChain 동작 원리는 동일합니다.

---

### 실무에서의 활용

Spring Security의 전체 구조를 이해하면 인증 기능을 구현하거나 장애를 분석할 때 여러 문제를 체계적으로 해결할 수 있습니다.

특히 다음 사항들을 중요하게 고려해야 합니다.

#### 1. Spring Security의 필터는 Servlet FilterChain과 연결된다

Spring Security는 DispatcherServlet 내부에만 존재하는 기능이 아닙니다.

Servlet FilterChain과 연결되어 Controller에 도달하기 전에 요청을 처리할 수 있습니다.

따라서 인증 오류가 발생했다고 해서 무조건 Controller나 Service의 문제라고 판단해서는 안 됩니다.

먼저 Filter 계층에서 요청이 차단되었는지 확인할 필요가 있습니다.

#### 2. DelegatingFilterProxy는 보안 로직을 직접 수행하지 않는다

DelegatingFilterProxy는 Servlet Container와 Spring Bean을 연결하는 역할을 수행합니다.

따라서 로그인 인증이나 JWT 검증과 같은 구체적인 로직을 DelegatingFilterProxy에 직접 구현하는 것은 일반적인 Spring Security 확장 방식이 아닙니다.

실제 인증 로직은 SecurityFilterChain에 포함된 인증 관련 필터 또는 AuthenticationProvider 등에 구현합니다.

#### 3. FilterChainProxy는 요청에 맞는 체인을 선택한다

여러 SecurityFilterChain을 등록했다면 요청마다 어떤 체인이 선택되는지 확인해야 합니다.

예를 들어 `/api/**`에 JWT 인증 필터를 등록했지만 `/admin/**`에는 해당 필터를 등록하지 않았다고 가정하겠습니다.

이 경우 `/admin/**` 요청은 JWTFilter를 통과하지 않을 수 있습니다.

따라서 모든 요청에서 동일한 필터가 실행된다고 가정해서는 안 됩니다.

#### 4. SecurityFilterChain의 순서가 중요하다

다음 두 체인이 존재한다고 가정하겠습니다.

```text
SecurityFilterChain A

/**
```

```text
SecurityFilterChain B

/api/**
```

만약 `/**`에 해당하는 체인이 먼저 선택되도록 구성되어 있다면 `/api/**` 요청도 해당 체인에 먼저 일치할 수 있습니다.

따라서 API 전용 체인이 실행되지 않을 수 있습니다.

이러한 문제를 방지하려면 구체적인 요청 범위를 가진 체인의 우선순위를 높게 설정하는 것이 좋습니다.

```text
@Order(1)

 /api/**
```

```text
기본 우선순위

 /**
```

또한 보안 체인 순서 변경은 기존 인증 정책에 영향을 줄 수 있으므로 요청 범위별 테스트가 필요합니다.

#### 5. SecurityFilterChain이 없거나 매칭되지 않으면 보안이 적용되지 않을 수 있다

특정 요청과 일치하는 SecurityFilterChain이 없다면 해당 요청은 Spring Security의 보안 필터 없이 후속 처리로 진행할 수 있습니다.

이는 의도하지 않은 보안 누락으로 이어질 수 있습니다.

따라서 실제 서비스에서는 모든 요청을 포괄하는 기본 SecurityFilterChain을 제공하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```java
@Bean
public SecurityFilterChain defaultSecurityFilterChain(
        HttpSecurity http
) throws Exception {

    http.authorizeHttpRequests(auth -> auth
            .anyRequest().denyAll()
    );

    return http.build();
}
```

이렇게 하면 별도로 허용하지 않은 요청이 기본 정책에 따라 거부되도록 구성할 수 있습니다.

#### 6. permitAll()은 보안 필터 전체를 건너뛰는 설정이 아니다

다음 설정을 살펴보겠습니다.

```java
.requestMatchers("/api/open").permitAll()
```

이 설정은 해당 요청에 대한 접근을 허용합니다.

하지만 이미 선택된 SecurityFilterChain 내부의 사용자 정의 필터가 자동으로 실행되지 않는다는 의미는 아닙니다.

예를 들어 JWTFilter가 공개 API 요청에서도 JWT를 검증하도록 구현되어 있다면 해당 필터가 요청을 차단할 수 있습니다.

따라서 다음 두 조건을 구분해야 합니다.

```text
SecurityFilterChain이 실행되는가?
```

```text
인가 정책에서 접근이 허용되는가?
```

이 두 조건은 서로 다른 의미입니다.

#### 7. 일반 Servlet Filter와 Spring Security Filter를 구분해야 한다

Spring Boot에서는 일반적인 Servlet Filter를 등록할 수 있습니다.

예를 들어 다음과 같이 FilterRegistrationBean을 사용할 수 있습니다.

```java
@Bean
public FilterRegistrationBean<LoggingFilter> loggingFilter() {

    FilterRegistrationBean<LoggingFilter> registration =
            new FilterRegistrationBean<>();

    registration.setFilter(new LoggingFilter());

    registration.addUrlPatterns("/*");

    registration.setOrder(1);

    return registration;
}
```

위 코드는 일반 Servlet Filter를 등록하는 예제입니다.

반면 다음 코드는 Spring Security의 SecurityFilterChain에 필터를 추가합니다.

```java
http.addFilterBefore(
        jwtAuthenticationFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

두 방식은 서로 다른 필터 등록 구조입니다.

| 구분 | Servlet Filter 등록 | SecurityFilterChain 등록 |
|---|---|---|
| 주요 등록 방식 | FilterRegistrationBean | HttpSecurity |
| 관리 영역 | Servlet Container | Spring Security |
| 적용 범위 | Servlet 필터 매핑 | 선택된 SecurityFilterChain |
| 실행 순서 | Servlet Filter 순서 | Spring Security 필터 순서 |
| 주요 활용 | 로깅, 인코딩 등 | 인증, 인가, 보안 정책 |

특히 사용자 정의 인증 필터를 Spring Bean으로 등록하면서 Spring Security에도 추가하면 중복 실행 또는 예상하지 못한 실행 위치 문제가 발생할 수 있습니다.

따라서 어떤 방식으로 필터를 등록하는지 명확하게 구분해야 합니다.

#### 8. 필터 내부에서 다음 필터를 호출하지 않으면 요청이 중단된다

다음 코드는 후속 처리를 진행합니다.

```java
filterChain.doFilter(request, response);
```

반면 인증 실패 시 다음과 같이 처리할 수 있습니다.

```java
response.setStatus(
        HttpServletResponse.SC_UNAUTHORIZED
);

return;
```

이 경우 후속 필터 또는 Controller까지 요청이 진행되지 않습니다.

Spring Security의 인증 실패 및 접근 거부 처리도 이러한 필터 실행 구조와 연결됩니다.

따라서 사용자 정의 필터를 작성할 때는 정상 요청을 후속 처리로 전달할지, 현재 필터에서 응답을 완료할지 명확하게 결정해야 합니다.

#### 9. SecurityFilterChain 내부의 필터는 책임별로 분리되어 있다

Spring Security는 CSRF, 인증, 로그아웃, 인가 등의 기능을 각각 다른 필터에서 수행할 수 있도록 구성되어 있습니다.

이러한 구조는 새로운 보안 기능을 추가할 때 유용합니다.

예를 들어 JWT 인증 기능이 필요하다면 기존 Spring Security 전체를 수정하는 대신 적절한 인증 필터를 추가하거나 제공되는 인증 기능을 활용할 수 있습니다.

다만 사용자 정의 필터를 추가할 때는 해당 필터가 어떤 책임을 수행하는지 명확하게 구분해야 합니다.

#### 10. FilterChainProxy는 공통 보안 기능도 제공한다

FilterChainProxy는 단순히 SecurityFilterChain을 선택하는 역할만 수행하지 않습니다.

Spring Security의 Servlet 기반 보안 처리를 위한 공통 기능도 제공합니다.

대표적으로 `HttpFirewall`을 활용하여 요청을 검사하고 감싸는 기능이 있습니다.

또한 SecurityContext가 요청 간에 부적절하게 남지 않도록 처리하는 데도 관여합니다.

따라서 FilterChainProxy는 Spring Security Servlet 아키텍처의 중심 구성요소라고 볼 수 있습니다.

#### 11. 인증과 인가는 필터 체인 안에서 서로 연결된다

일반적인 인증 처리에서는 사용자의 인증 정보가 `Authentication` 객체로 표현됩니다.

인증에 성공하면 해당 객체를 SecurityContext에 등록할 수 있습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

이후 인가 처리에서는 현재 인증 정보를 이용하여 접근 권한을 판단할 수 있습니다.

```text
인증 관련 Filter
        |
        v
Authentication 생성
        |
        v
SecurityContext 등록
        |
        v
AuthorizationFilter
        |
        v
접근 권한 검사
```

이처럼 FilterChain 내부에서 인증과 인가가 연결됩니다.

따라서 인증 정보를 생성하는 필터는 일반적으로 인가 처리가 수행되기 전에 실행되어야 합니다.

#### 12. FilterChainProxy의 실제 실행 흐름을 확인할 수 있다

Spring Security는 DEBUG 및 TRACE 로그를 통해 필터 구성과 실행 흐름을 확인할 수 있습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```yaml
logging:
  level:
    org.springframework.security: DEBUG
```

더 상세한 정보가 필요하다면 개발 환경에서 TRACE 로그를 사용할 수 있습니다.

```yaml
logging:
  level:
    org.springframework.security: TRACE
```

이 설정을 적용하면 SecurityFilterChain에 어떤 필터가 등록되었는지 확인하는 데 도움이 됩니다.

예를 들어 다음과 같은 로그가 출력될 수 있습니다.

```text
Will secure ... with [
    SecurityContextHolderFilter,
    CsrfFilter,
    LogoutFilter,
    BasicAuthenticationFilter,
    AnonymousAuthenticationFilter,
    ExceptionTranslationFilter,
    AuthorizationFilter
]
```

위 내용은 필터 구성 예시입니다.

실제 출력되는 필터 목록은 Spring Security 버전과 활성화된 보안 기능에 따라 달라집니다.

또한 TRACE 로그는 많은 정보를 출력할 수 있으므로 운영 환경에서는 보안 및 성능 영향을 고려해야 합니다.

#### 13. FilterChainProxy를 디버깅 시작점으로 활용한다

사용자 정의 JWTFilter가 실행되지 않는다고 가정하겠습니다.

이때 JWTFilter에만 디버깅 중단점을 설정하면 요청이 해당 필터에 도달하지 않았을 때 원인을 찾기 어려울 수 있습니다.

대신 FilterChainProxy에서 요청 처리 흐름을 확인할 수 있습니다.

```text
HTTP 요청
    |
    v
FilterChainProxy
    |
    v
SecurityFilterChain 선택
    |
    v
선택된 필터 목록 확인
    |
    v
JWTFilter 실행 여부 확인
```

이 과정에서 다음 사항을 점검할 수 있습니다.

| 확인 항목 | 주요 원인 |
|---|---|
| SecurityFilterChain 선택 여부 | securityMatcher 설정 |
| 선택된 체인의 우선순위 | @Order 설정 |
| JWTFilter 등록 여부 | addFilterBefore 등 등록 누락 |
| JWTFilter 실행 위치 | 필터 순서 |
| 후속 요청 진행 여부 | filterChain.doFilter() 호출 |
| 인증 정보 등록 여부 | SecurityContext 설정 |

이처럼 실행 흐름을 단계별로 확인하면 문제의 위치를 빠르게 좁힐 수 있습니다.

#### 14. 보안 필터와 Spring MVC Interceptor는 다르다

Spring MVC에서는 HandlerInterceptor를 사용할 수 있습니다.

Interceptor는 DispatcherServlet의 요청 처리 과정에서 Handler 실행 전후에 동작합니다.

반면 Servlet Filter는 DispatcherServlet에 도달하기 전에 실행할 수 있습니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Filter"]

    B --> C["Spring Security Filter"]

    C --> D["DispatcherServlet"]

    D --> E["HandlerInterceptor"]

    E --> F["Controller"]
```

Filter와 Interceptor를 비교하면 다음과 같습니다.

| 구분 | Servlet Filter | HandlerInterceptor |
|---|---|---|
| 기반 기술 | Servlet API | Spring MVC |
| 주요 실행 위치 | DispatcherServlet 전후 | Spring MVC Handler 실행 전후 |
| 적용 대상 | Servlet 요청 처리 | Spring MVC Handler |
| 대표적인 활용 | 보안, 요청 로깅 | Handler 관련 공통 처리 |
| Spring Security 핵심 구조 | Filter 기반 | 주된 Servlet 보안 진입점은 아님 |

따라서 HTTP 요청 전반에 적용하는 인증 및 보안 정책은 Servlet Filter 계층에서 처리하는 것이 일반적입니다.

하지만 Spring MVC Handler와 밀접한 기능은 Interceptor가 적합할 수도 있습니다.

#### 15. Servlet 기반 구조와 Reactive 기반 구조는 구분해야 한다

이번에 살펴본 구조는 Servlet 기반 Spring Security를 기준으로 합니다.

즉, Spring MVC와 Servlet Container를 사용하는 환경입니다.

하지만 Spring WebFlux를 사용하는 Reactive 애플리케이션에서는 보안 처리 구조가 다릅니다.

Servlet 기반에서는 다음 구성요소를 사용합니다.

```text
DelegatingFilterProxy

FilterChainProxy

SecurityFilterChain
```

반면 Reactive 기반에서는 다음과 같은 구성요소가 사용됩니다.

```text
WebFilter

WebFilterChainProxy

SecurityWebFilterChain
```

따라서 두 아키텍처를 혼동해서는 안 됩니다.

Spring MVC에서 사용하는 Filter와 Spring WebFlux에서 사용하는 WebFilter는 서로 다른 기반 위에서 동작합니다.

---

### Spring Security의 전체 요청 처리 구조 정리

지금까지 살펴본 내용을 하나의 흐름으로 정리하겠습니다.

Spring Security가 없는 경우 다음과 같이 동작합니다.

```text
Client
   |
   v
Servlet Container
   |
   v
Servlet FilterChain
   |
   v
DispatcherServlet
   |
   v
Controller
```

Spring Security가 추가되면 다음과 같이 확장됩니다.

```text
Client
   |
   v
Servlet Container
   |
   v
Servlet FilterChain
   |
   v
DelegatingFilterProxy
   |
   v
FilterChainProxy
   |
   v
SecurityFilterChain 선택
   |
   v
Security Filter 실행
   |
   +-- 보안 처리 성공
   |       |
   |       v
   |   DispatcherServlet
   |       |
   |       v
   |   Controller
   |
   +-- 보안 처리 실패
           |
           v
       오류 응답
```

여기서 각 구성요소의 핵심 책임은 다음과 같습니다.

**Servlet Container**는 HTTP 요청을 수신하고 Filter 및 Servlet을 실행합니다.

**DelegatingFilterProxy**는 Servlet Container와 Spring이 관리하는 Filter를 연결합니다.

**FilterChainProxy**는 요청에 적합한 SecurityFilterChain을 선택하고 해당 필터를 실행하도록 관리합니다.

**SecurityFilterChain**은 인증 및 인가 등의 보안 기능을 수행할 필터들의 집합입니다.

**Security Filter**는 자신의 역할에 따라 실제 보안 검증을 수행합니다.

**DispatcherServlet**은 Spring MVC의 요청 처리를 담당합니다.

**Controller**는 애플리케이션의 기능을 수행합니다.

이 구조를 이해하면 Spring Security가 기존 Spring MVC의 요청 처리 구조에 어떤 방식으로 연결되는지 명확하게 파악할 수 있습니다.

---

### 정리

Spring Security는 Servlet Filter 기반으로 동작하는 보안 프레임워크입니다.

Spring Security를 적용하지 않은 Spring MVC 애플리케이션에서는 클라이언트의 요청이 Servlet Container에 도달한 뒤 Servlet Filter들을 통과하고, DispatcherServlet을 거쳐 Controller로 전달됩니다.

```text
Client
   |
   v
Servlet Container
   |
   v
FilterChain
   |
   v
DispatcherServlet
   |
   v
Controller
```

Spring Security를 적용하면 기존 요청 처리 과정에 보안 기능이 연결됩니다.

이때 중요한 역할을 수행하는 구성요소는 다음 세 가지입니다.

```text
DelegatingFilterProxy

FilterChainProxy

SecurityFilterChain
```

DelegatingFilterProxy는 Servlet Container와 Spring ApplicationContext를 연결합니다.

FilterChainProxy는 Spring Security의 필터 체인들을 관리하고, 현재 요청에 적용할 SecurityFilterChain을 선택합니다.

SecurityFilterChain은 실제 보안 로직을 수행하는 여러 필터를 포함합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP Request"] --> B["Servlet Container"]

    B --> C["Servlet FilterChain"]

    C --> D["DelegatingFilterProxy"]

    D --> E["FilterChainProxy"]

    E --> F{"SecurityFilterChain 선택"}

    F --> G["SecurityFilterChain A"]

    F --> H["SecurityFilterChain B"]

    F --> I["SecurityFilterChain C"]

    G --> J["Security Filters"]

    H --> J

    I --> J

    J --> K["Authentication"]

    K --> L["Authorization"]

    L --> M{"접근 허용?"}

    M -->|Yes| N["DispatcherServlet"]

    N --> O["Controller"]

    M -->|No| P["인증 또는 인가 오류 처리"]
```

여기서 핵심은 **Spring Security가 하나의 Filter로 모든 보안 작업을 수행하는 것이 아니라는 점**입니다.

Servlet Container와 Spring을 연결하는 진입점이 존재하고, 그 안에서 적합한 보안 필터 체인을 선택하여 여러 보안 필터를 실행합니다.

또한 SecurityFilterChain을 여러 개 등록할 수 있지만, 하나의 요청이 모든 SecurityFilterChain을 순차적으로 통과하는 것은 아닙니다.

FilterChainProxy는 처음 일치하는 체인 하나를 선택합니다.

따라서 SecurityFilterChain의 요청 매칭 조건과 우선순위를 정확하게 설정해야 합니다.

이러한 구조를 이해하면 다음과 같은 문제를 더욱 쉽게 분석할 수 있습니다.

```text
JWTFilter가 실행되지 않는 문제

로그인 필터의 실행 순서 문제

permitAll 설정과 사용자 정의 필터 충돌

여러 SecurityFilterChain의 매칭 오류

Authentication 생성 및 인가 실패

Servlet Filter와 Spring Security Filter 중복 등록
```

결국 Spring Security를 제대로 활용하기 위해서는 단순히 보안 설정 메서드를 사용하는 방법뿐 아니라, HTTP 요청이 Servlet Container에서 시작하여 Spring Security의 여러 구성요소를 거쳐 Controller에 도달하는 전체 흐름을 이해해야 합니다.

**이러한 요청 처리 구조를 이해하는 것이 Spring Security 내부 동작을 분석하고 사용자 정의 인증 기능을 안전하게 확장하기 위한 기초가 됩니다.**

#### 한 줄 요약

**Spring Security는 Servlet Filter 기반으로 동작하며, DelegatingFilterProxy가 Servlet Container와 Spring Bean을 연결하고, FilterChainProxy가 요청에 적합한 SecurityFilterChain을 선택하며, 선택된 체인의 보안 필터들이 실제 인증·인가 및 보안 처리를 수행한다.**
