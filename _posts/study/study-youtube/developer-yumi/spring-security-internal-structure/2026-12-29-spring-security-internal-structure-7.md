---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 7. 필터 상속과 요청 전파
date: '2026-12-29 00:00:02 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 7. 필터 상속과 요청 전파
[https://youtu.be/u5pjHhTBUz0?si=r7YIRP_bD9tBPg4q](https://youtu.be/u5pjHhTBUz0?si=r7YIRP_bD9tBPg4q)

# 스프링 시큐리티 내부 구조 - 7. 필터 상속과 요청 전파
{:toc}

---



### Spring Security 내부 구조 - 필터 상속과 요청·응답 전파 원리

Spring Security는 Servlet Filter 기반으로 인증(Authentication), 인가(Authorization), 로그아웃, CSRF 방어 등 다양한 보안 기능을 제공합니다.

앞서 Spring Security의 전체 아키텍처를 살펴보면서 다음과 같은 요청 처리 구조를 확인했습니다.

```text
Client
   |
   v
Servlet Container
   |
   v
DelegatingFilterProxy
   |
   v
FilterChainProxy
   |
   v
SecurityFilterChain
   |
   v
Security Filters
   |
   v
DispatcherServlet
   |
   v
Controller
```

여기서 `FilterChainProxy`는 현재 HTTP 요청에 적용할 `SecurityFilterChain`을 선택합니다.

선택된 SecurityFilterChain 내부에는 여러 보안 필터가 존재합니다.

예를 들어 다음과 같습니다.

```text
SecurityFilterChain
       |
       +-- SecurityContextHolderFilter
       |
       +-- CsrfFilter
       |
       +-- LogoutFilter
       |
       +-- UsernamePasswordAuthenticationFilter
       |
       +-- AnonymousAuthenticationFilter
       |
       +-- ExceptionTranslationFilter
       |
       +-- AuthorizationFilter
```

각 필터는 서로 다른 역할을 수행합니다.

`CsrfFilter`는 CSRF 보호와 관련된 작업을 수행합니다.

`LogoutFilter`는 로그아웃 요청을 처리합니다.

`UsernamePasswordAuthenticationFilter`는 사용자 이름과 비밀번호를 이용한 인증을 처리합니다.

`AuthorizationFilter`는 현재 사용자가 요청한 리소스에 접근할 권한이 있는지 판단합니다.

그렇다면 이러한 필터들은 각각 완전히 독립적으로 구현되어 있을까요?

실제로는 그렇지 않습니다.

**Spring Security의 여러 보안 필터는 공통적인 Servlet Filter 구조를 기반으로 구현되어 있습니다.**

각 필터는 공통적인 기반 클래스를 상속받거나 Servlet Filter 인터페이스를 구현하여 필요한 기능을 추가합니다.

이러한 구조를 활용하면 모든 필터가 공통으로 가져야 할 처리 방식을 재사용하면서도 개별적인 인증 및 보안 기능을 구현할 수 있습니다.

또한 필터들은 `FilterChain.doFilter()`를 이용하여 다음 필터로 요청을 전달합니다.

이때 메서드 호출 구조에 따라 다음과 같은 처리가 가능합니다.

```text
Filter A
   |
   +-- 요청 전처리
   |
   v
Filter B
   |
   +-- 요청 전처리
   |
   v
Controller
   |
   v
Filter B
   |
   +-- 응답 후처리
   |
   v
Filter A
   |
   +-- 응답 후처리
```

이러한 구조를 이해하면 사용자 정의 인증 필터를 구현할 때 발생하는 다양한 문제를 더욱 정확하게 분석할 수 있습니다.

특히 다음과 같은 상황에서 중요합니다.

- JWT 인증 필터가 여러 번 실행되는 문제
- 인증 실패 시 Controller까지 요청이 전달되는 문제
- `filterChain.doFilter()`를 호출하지 않아 요청이 중단되는 문제
- 응답이 이미 전송된 이후 응답을 변경하려는 문제
- 비동기 요청이나 오류 처리 과정에서 필터가 다시 실행되는 문제
- 사용자 정의 필터를 Servlet Container와 Spring Security에 중복 등록하는 문제

이번에는 Servlet Filter의 가장 기본적인 구조에서 시작하여 Spring Security의 필터 상속 관계와 요청 전파 원리를 단계적으로 살펴보겠습니다.

---

### 개념

#### 1. Servlet Filter란?

Servlet Filter는 Servlet Container에서 HTTP 요청과 응답을 처리하기 위한 구성요소입니다.

Servlet Filter를 이용하면 요청이 DispatcherServlet이나 Controller에 도달하기 전에 공통적인 처리를 수행할 수 있습니다.

또한 Controller의 처리가 완료된 이후 응답에 대한 추가 작업을 수행할 수도 있습니다.

예를 들어 다음과 같은 기능을 구현할 수 있습니다.

| 기능 | 설명 |
|---|---|
| 요청 로깅 | HTTP Method, URI, 처리 시간 기록 |
| 인증 | 사용자 인증 정보 확인 |
| 인가 | 요청 리소스에 대한 접근 권한 확인 |
| 요청 검증 | 특정 요청 조건 검사 |
| 요청 가공 | Request 객체를 감싸거나 정보 가공 |
| 응답 가공 | 응답 헤더 설정 또는 응답 처리 |
| 예외 처리 | 일부 예외를 처리하거나 후속 단계로 전달 |

Servlet Filter의 핵심은 요청 처리 흐름을 가로채고, 필요한 작업을 수행한 다음, 후속 처리로 요청을 전달할 수 있다는 것입니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["Servlet Filter A"]

    B --> C["Servlet Filter B"]

    C --> D["Servlet Filter C"]

    D --> E["DispatcherServlet"]

    E --> F["Controller"]
```

여기서 각 Filter는 동일한 Servlet Filter 인터페이스를 기반으로 동작합니다.

Spring Security 역시 이 구조를 활용합니다.

---

### Servlet Filter 인터페이스

#### 1. 가장 기본이 되는 Filter

Spring Boot 3.x에서는 Jakarta Servlet API를 사용합니다.

Servlet Filter 인터페이스의 패키지는 다음과 같습니다.

```java
import jakarta.servlet.Filter;
```

`Filter` 인터페이스에는 다음과 같은 주요 메서드가 정의되어 있습니다.

```java
public interface Filter {

    default void init(FilterConfig filterConfig)
            throws ServletException {
    }

    void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException;

    default void destroy() {
    }
}
```

위 코드는 Servlet Filter의 주요 메서드를 중심으로 표현한 것입니다.

Spring Boot 3.x에서 사용하는 Jakarta Servlet API에서는 `init()`과 `destroy()`에 기본 구현이 제공됩니다.

따라서 직접 Filter를 구현할 때 반드시 세 메서드를 모두 재정의해야 하는 것은 아닙니다.

실제 요청 처리에 필요한 핵심 메서드는 `doFilter()`입니다.

세 메서드의 역할을 비교하면 다음과 같습니다.

| 메서드 | 실행 시점 | 주요 역할 |
|---|---|---|
| `init()` | 필터 초기화 시점 | 초기 설정 및 준비 작업 |
| `doFilter()` | 요청이 필터를 통과할 때 | 요청·응답 처리 및 후속 전달 |
| `destroy()` | 필터 서비스 종료 시점 | 자원 정리 |

각 메서드의 역할을 조금 더 자세히 살펴보겠습니다.

---

### Filter의 생명주기

#### 1. init()

`init()`은 필터를 초기화할 때 사용되는 메서드입니다.

Servlet Container는 필터가 요청을 처리하기 전에 초기화를 수행합니다.

예를 들어 다음과 같은 작업을 고려할 수 있습니다.

```text
Filter 생성
     |
     v
초기화 정보 설정
     |
     v
init()
     |
     v
요청 처리 준비 완료
```

`init()`에서는 필터가 동작하는 데 필요한 초기화 작업을 수행할 수 있습니다.

다만 Spring에서 Bean으로 관리되는 필터의 생명주기에는 Spring의 초기화 및 종료 처리도 관여할 수 있습니다.

따라서 모든 Spring Security 필터가 Servlet Container에 직접 등록되어 동일한 초기화 경로를 거친다고 생각해서는 안 됩니다.

#### 2. doFilter()

`doFilter()`는 실제 HTTP 요청을 처리하는 핵심 메서드입니다.

메서드 시그니처는 다음과 같습니다.

```java
void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain chain
) throws IOException, ServletException;
```

각 매개변수의 역할은 다음과 같습니다.

| 매개변수 | 역할 |
|---|---|
| `ServletRequest` | 클라이언트 요청 정보 |
| `ServletResponse` | HTTP 응답 처리 정보 |
| `FilterChain` | 후속 Filter 또는 Servlet 실행 |

여기서 가장 중요한 매개변수는 `FilterChain`입니다.

현재 필터가 필요한 작업을 수행한 뒤 다음 처리 단계로 요청을 전달할 수 있도록 해주기 때문입니다.

#### 3. destroy()

`destroy()`는 필터가 서비스에서 제거될 때 자원을 정리하기 위한 메서드입니다.

예를 들어 다음과 같은 작업을 수행할 수 있습니다.

```text
필터 종료
    |
    +-- 사용 중인 자원 정리
    |
    +-- 별도 생성한 리소스 해제
    |
    +-- 내부 작업 종료
```

여기서 구분해야 할 부분이 있습니다.

**`destroy()`는 Garbage Collector를 직접 실행하는 메서드가 아닙니다.**

필터가 관리하는 자원을 정리할 수 있도록 제공되는 생명주기 메서드입니다.

Java 객체의 메모리 회수는 JVM의 Garbage Collector가 관리합니다.

또한 `destroy()`는 HTTP 요청이 끝날 때마다 실행되는 메서드가 아닙니다.

필터의 종료 생명주기와 관련된 메서드입니다.

---

### 왜 필터 상속 구조를 사용하는가?

Spring Security에는 다양한 필터가 존재합니다.

예를 들어 다음과 같습니다.

```text
LogoutFilter

UsernamePasswordAuthenticationFilter

CsrfFilter

BasicAuthenticationFilter

AuthorizationFilter
```

각 필터를 구현할 때 공통적인 기능까지 매번 처음부터 작성한다면 어떤 문제가 발생할까요?

먼저 요청 처리와 관련된 코드가 반복됩니다.

필터 초기화 방식과 생명주기 처리 코드도 중복될 수 있습니다.

또한 모든 필터가 Servlet Filter의 기본 규약을 동일하게 구현해야 합니다.

이러한 중복을 줄이기 위해 Spring Framework는 공통 기반 클래스를 제공합니다.

대표적인 클래스가 다음 두 가지입니다.

**`GenericFilterBean`**

**`OncePerRequestFilter`**

두 클래스는 서로 독립적인 최상위 클래스가 아닙니다.

실제 상속 관계는 다음과 같습니다.

```text
jakarta.servlet.Filter
         ▲
         |
         |
GenericFilterBean
         ▲
         |
         |
OncePerRequestFilter
```

즉, `OncePerRequestFilter`는 `GenericFilterBean`을 상속합니다.

따라서 OncePerRequestFilter는 GenericFilterBean이 제공하는 기능을 기반으로 요청별 중복 실행을 제어하는 기능을 추가한 클래스라고 볼 수 있습니다.

---

### Spring Security 필터의 상속 구조

#### 1. 전체적인 상속 관계

Spring Security의 대표적인 보안 필터들이 어떤 기반 클래스를 사용하는지 살펴보겠습니다.

```mermaid
flowchart TD
    A["jakarta.servlet.Filter"]

    A --> B["GenericFilterBean"]

    B --> C["OncePerRequestFilter"]

    B --> D["AbstractAuthenticationProcessingFilter"]

    D --> E["UsernamePasswordAuthenticationFilter"]

    B --> F["LogoutFilter"]

    C --> G["CsrfFilter"]

    C --> H["사용자 정의 JWTFilter"]
```

위 구조는 주요 상속 관계를 간략하게 나타낸 것입니다.

실제 Spring Security에는 위에 표시한 클래스 외에도 다양한 필터가 존재합니다.

또한 모든 필터가 반드시 `OncePerRequestFilter`를 상속하는 것은 아닙니다.

일부 필터는 GenericFilterBean을 직접 상속합니다.

일부 필터는 GenericFilterBean의 하위 추상 클래스를 거쳐 구현됩니다.

중요한 것은 **여러 필터가 공통적인 Servlet Filter 기반 구조를 공유하지만, 모든 필터의 구체적인 상속 경로가 동일하지는 않다는 점**입니다.

#### 2. 실제 필터별 상속 관계

대표적인 세 가지 필터를 살펴보겠습니다.

| 필터 | 상속 구조 | 주요 역할 |
|---|---|---|
| UsernamePasswordAuthenticationFilter | AbstractAuthenticationProcessingFilter → GenericFilterBean | 로그인 인증 |
| LogoutFilter | GenericFilterBean | 로그아웃 처리 |
| CsrfFilter | OncePerRequestFilter → GenericFilterBean | CSRF 보호 |

이제 실제 클래스 구조를 중심으로 하나씩 살펴보겠습니다.

---

### UsernamePasswordAuthenticationFilter의 상속 구조

#### 1. UsernamePasswordAuthenticationFilter

`UsernamePasswordAuthenticationFilter`는 사용자 이름과 비밀번호를 이용한 로그인 요청을 처리하는 필터입니다.

Spring Security에서는 다음과 같은 클래스 선언을 확인할 수 있습니다.

```java
public class UsernamePasswordAuthenticationFilter
        extends AbstractAuthenticationProcessingFilter {

    // Form Login 인증 처리
}
```

즉, UsernamePasswordAuthenticationFilter가 GenericFilterBean을 직접 상속하는 것은 아닙니다.

중간에 `AbstractAuthenticationProcessingFilter`라는 추상 클래스가 존재합니다.

#### 2. AbstractAuthenticationProcessingFilter

이 추상 클래스는 인증 요청 처리에 필요한 공통적인 흐름을 제공합니다.

상속 관계는 다음과 같습니다.

```java
public abstract class AbstractAuthenticationProcessingFilter
        extends GenericFilterBean {

    // 인증 요청 공통 처리
}
```

이 클래스에는 인증 요청을 처리하기 위한 여러 기능이 존재합니다.

대표적으로 다음과 같습니다.

- 현재 요청이 인증 처리 대상인지 확인
- 실제 인증 시도
- 인증 성공 처리
- 인증 실패 처리
- AuthenticationManager 연동

예를 들어 인증 방식에 따라 달라지는 부분을 다음 메서드로 추상화합니다.

```java
public abstract Authentication attemptAuthentication(
        HttpServletRequest request,
        HttpServletResponse response
) throws AuthenticationException, IOException, ServletException;
```

그리고 구체적인 인증 필터에서 이 메서드를 구현합니다.

#### 3. 전체 상속 관계

```text
jakarta.servlet.Filter
         |
         v
GenericFilterBean
         |
         v
AbstractAuthenticationProcessingFilter
         |
         v
UsernamePasswordAuthenticationFilter
```

각 계층의 역할을 정리하면 다음과 같습니다.

| 계층 | 주요 책임 |
|---|---|
| Filter | Servlet Filter의 기본 규약 |
| GenericFilterBean | Spring 기반 Filter 공통 기능 |
| AbstractAuthenticationProcessingFilter | 인증 처리 공통 흐름 |
| UsernamePasswordAuthenticationFilter | 사용자 이름·비밀번호 기반 로그인 |

이 구조의 장점은 인증 방식마다 모든 코드를 다시 구현할 필요가 없다는 것입니다.

예를 들어 인증 성공 및 실패 처리와 같은 공통 기능은 상위 클래스에서 제공할 수 있습니다.

하위 클래스에서는 사용자 이름과 비밀번호를 추출하는 등 해당 인증 방식에 필요한 기능을 구현하면 됩니다.

이는 **상속을 통해 공통 처리와 개별적인 인증 처리를 분리한 구조**입니다.

---

### LogoutFilter의 상속 구조

#### 1. LogoutFilter

`LogoutFilter`는 Spring Security의 로그아웃 요청을 처리하는 필터입니다.

이 필터는 GenericFilterBean을 직접 상속합니다.

```java
public class LogoutFilter extends GenericFilterBean {

    // 로그아웃 요청 처리
}
```

UsernamePasswordAuthenticationFilter와 비교하면 상속 구조가 상대적으로 단순합니다.

```text
jakarta.servlet.Filter
         |
         v
GenericFilterBean
         |
         v
LogoutFilter
```

LogoutFilter는 로그아웃 요청인지 확인하고, 요청이 로그아웃 처리 대상이라면 관련 핸들러를 실행합니다.

예를 들어 다음과 같은 요청입니다.

```http
POST /logout HTTP/1.1
Host: localhost:8080
```

로그아웃 요청이라면 `LogoutHandler`와 `LogoutSuccessHandler` 등을 이용하여 관련 작업을 수행할 수 있습니다.

반면 일반적인 API 요청이라면 다음 필터로 처리를 전달할 수 있습니다.

```java
filterChain.doFilter(request, response);
```

따라서 **LogoutFilter가 SecurityFilterChain에 등록되어 있다는 사실과 실제 로그아웃 처리를 수행한다는 사실은 서로 다릅니다.**

필터가 실행되더라도 현재 요청이 자신의 처리 대상이 아니라면 후속 처리로 전달할 수 있습니다.

---

### CsrfFilter의 상속 구조

#### 1. CsrfFilter

`CsrfFilter`는 Spring Security의 CSRF 보호를 담당하는 필터입니다.

Spring Security 6.2.x에서 CsrfFilter의 상속 구조는 다음과 같습니다.

```java
public final class CsrfFilter
        extends OncePerRequestFilter {

    // CSRF 보호
}
```

즉, CsrfFilter는 GenericFilterBean을 직접 상속하지 않습니다.

`OncePerRequestFilter`를 거쳐 상속받습니다.

```text
jakarta.servlet.Filter
         |
         v
GenericFilterBean
         |
         v
OncePerRequestFilter
         |
         v
CsrfFilter
```

이 구조에서는 OncePerRequestFilter가 제공하는 중복 실행 제어 기능을 활용할 수 있습니다.

하지만 여기서 중요한 질문이 발생합니다.

**GenericFilterBean과 OncePerRequestFilter는 무엇이 다를까요?**

이 차이를 이해하려면 두 클래스의 내부 구조를 살펴봐야 합니다.

---

### GenericFilterBean

#### 1. GenericFilterBean이란?

`GenericFilterBean`은 Spring Framework에서 제공하는 Servlet Filter의 추상 기반 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.web.filter.GenericFilterBean
```

클래스의 주요 선언 구조는 다음과 같습니다.

```java
public abstract class GenericFilterBean
        implements Filter,
                   BeanNameAware,
                   EnvironmentAware,
                   ServletContextAware,
                   InitializingBean,
                   DisposableBean {

    // 공통 초기화 및 관리 기능
}
```

실제 선언에는 다른 인터페이스도 포함될 수 있지만 핵심은 Servlet Filter를 구현하면서 Spring의 여러 관리 기능을 지원한다는 것입니다.

GenericFilterBean은 다음과 같은 기능을 제공합니다.

| 기능 | 설명 |
|---|---|
| Servlet Filter 구현 | Filter 인터페이스의 기반 제공 |
| Bean 이름 연동 | Spring Bean 이름 활용 |
| Environment 연동 | 환경 설정 정보 활용 |
| ServletContext 연동 | Servlet 환경 정보 접근 |
| 초기화 처리 | Filter 초기화 기능 |
| 종료 처리 | 자원 정리와 관련된 기능 |

하지만 중요한 특징이 있습니다.

**GenericFilterBean은 실제 HTTP 요청에 대한 구체적인 필터링 로직까지 자동으로 구현하지 않습니다.**

따라서 이를 상속하는 하위 클래스는 필요한 요청 처리 로직을 구현해야 합니다.

---

### GenericFilterBean 구현 예제

이번에는 GenericFilterBean을 상속하여 사용자 정의 필터를 구현하겠습니다.

#### GenericLoggingFilter.java

```java
package com.example.demo.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.web.filter.GenericFilterBean;

import java.io.IOException;

public class GenericLoggingFilter extends GenericFilterBean {

    private static final Logger log =
            LoggerFactory.getLogger(GenericLoggingFilter.class);

    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain filterChain
    ) throws IOException, ServletException {

        HttpServletRequest httpRequest =
                (HttpServletRequest) request;

        HttpServletResponse httpResponse =
                (HttpServletResponse) response;

        log.info(
                "[GenericFilterBean] 요청 시작: {} {}",
                httpRequest.getMethod(),
                httpRequest.getRequestURI()
        );

        try {

            filterChain.doFilter(request, response);

        } finally {

            log.info(
                    "[GenericFilterBean] 요청 종료: status={}",
                    httpResponse.getStatus()
            );
        }
    }
}
```

이 필터는 HTTP 요청이 들어왔을 때 요청 정보를 출력합니다.

이후 다음 메서드를 실행합니다.

```java
filterChain.doFilter(request, response);
```

그러면 후속 필터 또는 Servlet으로 요청이 전달됩니다.

후속 처리가 현재 호출 스택에서 반환되면 `finally` 블록이 실행됩니다.

따라서 요청 전처리와 후처리를 하나의 필터에서 구현할 수 있습니다.

#### GenericFilterBean의 특징

GenericFilterBean은 기본적으로 동일한 요청에 대한 중복 실행을 방지하는 별도의 장치를 제공하지 않습니다.

따라서 동일한 요청 처리 과정에서 해당 필터가 여러 번 호출되는 구조라면 `doFilter()`도 여러 번 실행될 수 있습니다.

다만 이것이 모든 HTTP 요청에서 반드시 여러 번 실행된다는 의미는 아닙니다.

일반적인 요청에서는 한 번 실행될 수도 있습니다.

실제 실행 횟수는 필터 등록 방식과 요청 전달 구조 등에 따라 결정됩니다.

---

### OncePerRequestFilter

#### 1. OncePerRequestFilter란?

`OncePerRequestFilter`는 Spring Framework가 제공하는 필터 추상 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.web.filter.OncePerRequestFilter
```

상속 구조는 다음과 같습니다.

```java
public abstract class OncePerRequestFilter
        extends GenericFilterBean {

    // 요청별 필터 실행 제어
}
```

이 클래스의 가장 중요한 특징은 **동일한 요청 처리 과정에서 중복 필터링을 방지하기 위한 기능을 제공한다는 점**입니다.

예를 들어 하나의 요청 처리 과정에서 동일한 필터로 다시 진입하는 상황을 생각해 볼 수 있습니다.

```text
HTTP 요청
    |
    v
Filter A
    |
    v
Filter B
    |
    v
내부 요청 전달
    |
    v
Filter A 재진입
```

GenericFilterBean을 직접 상속한 필터에서는 별도의 중복 실행 방지 처리를 구현하지 않았다면 동일한 필터링 로직이 다시 실행될 수 있습니다.

반면 OncePerRequestFilter는 현재 요청에 이미 필터가 적용되고 있는지 확인할 수 있는 장치를 제공합니다.

하지만 정확하게 이해해야 할 부분이 있습니다.

**OncePerRequestFilter는 하나의 HTTP 요청 전체 생명주기에서 어떤 상황에서도 정확히 한 번만 실행된다고 보장하는 클래스가 아닙니다.**

Servlet의 요청 전달 방식과 Async, Error Dispatch 등의 설정에 따라 필터 처리 여부가 달라질 수 있습니다.

이 부분은 뒤에서 자세히 살펴보겠습니다.

---

### GenericFilterBean과 OncePerRequestFilter의 차이

두 클래스의 핵심 차이를 비교하면 다음과 같습니다.

| 구분 | GenericFilterBean | OncePerRequestFilter |
|---|---|---|
| 소속 | Spring Framework | Spring Framework |
| 상속 관계 | Filter 구현 | GenericFilterBean 상속 |
| 주요 목적 | 일반적인 Spring 기반 Filter 구현 | 동일 요청 처리에서 중복 필터링 제어 |
| 구현 메서드 | `doFilter()` | `doFilterInternal()` |
| 요청 타입 | ServletRequest, ServletResponse | HttpServletRequest, HttpServletResponse |
| 중복 실행 제어 | 직접 구현 필요 | 기본 기능 제공 |
| Async Dispatch 제어 | 직접 구현 | 전용 메서드 제공 |
| Error Dispatch 제어 | 직접 구현 | 전용 메서드 제공 |
| 적용 예 | LogoutFilter | CsrfFilter, 사용자 정의 JWTFilter |

특히 다음 두 메서드의 차이가 중요합니다.

**GenericFilterBean**

```java
public void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain filterChain
) throws IOException, ServletException {
}
```

**OncePerRequestFilter**

```java
protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {
}
```

OncePerRequestFilter에서는 일반적으로 `doFilterInternal()`을 구현합니다.

그렇다면 실제 `doFilter()`는 누가 호출할까요?

OncePerRequestFilter가 상위 수준에서 `doFilter()`의 공통 동작을 구현하고 있습니다.

개발자가 작성한 `doFilterInternal()`은 해당 공통 처리 과정에서 호출됩니다.

---

### OncePerRequestFilter의 내부 동작 원리

#### 1. 중복 실행을 어떻게 판단할까?

OncePerRequestFilter는 HTTP 요청 객체의 Attribute를 이용하여 필터 적용 여부를 관리합니다.

예를 들어 다음과 같은 값을 저장할 수 있습니다.

```java
request.setAttribute(
        "myFilter.FILTERED",
        Boolean.TRUE
);
```

이 값은 해당 요청 처리 과정에서 필터가 이미 적용되고 있는지 확인하기 위한 표시입니다.

이후 동일한 필터가 다시 실행될 경우 다음과 같이 확인할 수 있습니다.

```java
request.getAttribute(
        "myFilter.FILTERED"
);
```

해당 Attribute가 존재한다면 중복으로 필터링 로직을 실행하지 않고 다음 단계로 요청을 전달할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["OncePerRequestFilter"]

    B --> C{"이미 적용된 필터인가?"}

    C -->|Yes| D["doFilterInternal 실행 생략"]

    D --> E["다음 Filter 전달"]

    C -->|No| F["요청 Attribute 등록"]

    F --> G["doFilterInternal 실행"]

    G --> H["다음 Filter 전달"]

    H --> I["후속 처리 반환"]

    I --> J["Attribute 정리"]
```

이것이 OncePerRequestFilter의 핵심적인 설계 방식입니다.

---

### OncePerRequestFilter 내부 로직 이해

Spring Framework 6.1.x를 기준으로 핵심적인 동작을 단순화하면 다음과 같습니다.

```java
public final void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {

    HttpServletRequest httpRequest =
            (HttpServletRequest) request;

    HttpServletResponse httpResponse =
            (HttpServletResponse) response;

    String attributeName =
            getAlreadyFilteredAttributeName();

    if (httpRequest.getAttribute(attributeName) != null) {

        filterChain.doFilter(request, response);

        return;
    }

    httpRequest.setAttribute(
            attributeName,
            Boolean.TRUE
    );

    try {

        doFilterInternal(
                httpRequest,
                httpResponse,
                filterChain
        );

    } finally {

        httpRequest.removeAttribute(attributeName);
    }
}
```

위 코드는 OncePerRequestFilter의 주요 원리를 설명하기 위해 요청 타입 검증, 필터 제외 조건, Async 및 Error Dispatch 처리 등을 생략한 의사 코드입니다.

실제 구현에는 추가적인 분기와 메서드가 존재합니다.

핵심은 세 부분입니다.

#### 첫 번째: 이미 적용된 필터인지 확인

```java
httpRequest.getAttribute(attributeName);
```

현재 요청에 동일한 필터의 적용 표시가 존재하는지 확인합니다.

#### 두 번째: 필터 실행 표시 등록

```java
httpRequest.setAttribute(
        attributeName,
        Boolean.TRUE
);
```

현재 요청 처리 과정에서 해당 필터가 실행 중임을 표시합니다.

#### 세 번째: 요청 처리 이후 표시 정리

```java
finally {

    httpRequest.removeAttribute(attributeName);
}
```

후속 처리가 끝나면 표시를 제거합니다.

여기서 매우 중요한 사실이 있습니다.

**OncePerRequestFilter는 필터가 한 번 실행되었다는 기록을 요청 종료 시점까지 영구적으로 보관하는 방식이 아닙니다.**

필터의 실행 범위에서 Attribute를 등록하고, 처리가 끝나면 정리합니다.

따라서 이후 별도의 요청 Dispatch에서 다시 진입한다면 설정에 따라 필터링이 다시 수행될 수 있습니다.

이것이 OncePerRequestFilter를 정확하게 이해하기 위한 핵심입니다.

---

### OncePerRequestFilter의 중복 실행 방지 범위

#### 1. 일반적인 HTTP 요청

먼저 일반적인 HTTP 요청을 생각해 보겠습니다.

```http
GET /api/users/me HTTP/1.1
```

해당 요청에서 OncePerRequestFilter가 실행됩니다.

```text
HTTP 요청
    |
    v
OncePerRequestFilter
    |
    v
doFilterInternal()
    |
    v
다음 Filter
    |
    v
Controller
```

이 경우 doFilterInternal()이 한 번 실행될 수 있습니다.

#### 2. 동일한 필터로 재진입하는 경우

요청 처리 과정에서 동일한 필터로 재진입하는 상황이 발생할 수 있습니다.

```text
요청
 |
 v
Filter A
 |
 +-- 실행 표시 등록
 |
 v
후속 처리
 |
 v
Filter A 재진입
 |
 +-- 이미 실행 중인 필터 확인
 |
 +-- 내부 처리 생략
```

이러한 상황에서는 OncePerRequestFilter의 중복 실행 방지 기능을 활용할 수 있습니다.

다만 실제로 재진입이 발생하는지는 필터의 등록 위치와 요청 전달 방식에 따라 달라집니다.

#### 3. 별도의 Dispatch가 발생하는 경우

Servlet 환경에서는 요청을 처리하는 과정에서 여러 종류의 Dispatch가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

```text
REQUEST

FORWARD

INCLUDE

ASYNC

ERROR
```

이러한 Dispatch는 모두 동일한 의미가 아닙니다.

따라서 OncePerRequestFilter를 사용할 때는 어떤 Dispatch에서 필터가 실행되도록 설정되어 있는지 확인해야 합니다.

**하나의 클라이언트 요청이 존재한다는 사실과 Servlet Filter가 정확히 한 번 호출된다는 사실은 동일하지 않습니다.**

---

### Async Dispatch와 Error Dispatch

#### 1. Async Dispatch

Spring MVC에서는 비동기 요청 처리를 지원합니다.

예를 들어 다음과 같은 Controller가 있다고 가정하겠습니다.

```java
@GetMapping("/api/async")
public Callable<String> async() {

    return () -> "async response";
}
```

Servlet의 비동기 처리 과정에서는 요청이 다른 스레드에서 계속 처리될 수 있습니다.

이때 필터가 별도의 Async Dispatch에 다시 참여할 수 있습니다.

OncePerRequestFilter는 이러한 상황을 제어하기 위해 다음 메서드를 제공합니다.

```java
protected boolean shouldNotFilterAsyncDispatch() {

    return true;
}
```

기본 반환값은 `true`입니다.

이는 기본적으로 후속 Async Dispatch에서 필터링을 수행하지 않도록 하는 정책입니다.

반대로 특정 필터가 Async Dispatch에서도 실행되어야 한다면 다음과 같이 설정할 수 있습니다.

```java
@Override
protected boolean shouldNotFilterAsyncDispatch() {

    return false;
}
```

다만 이 설정만으로 모든 환경에서 Async Dispatch 호출이 자동으로 발생하는 것은 아닙니다.

Servlet Container의 DispatcherType 매핑도 함께 고려해야 합니다.

또한 Async Dispatch에서 다시 실행되는 경우에도 **각 요청 Dispatch와 실행 스레드 단위의 동작**을 기준으로 이해해야 합니다.

#### 2. Error Dispatch

Servlet 환경에서는 요청 처리 중 오류가 발생하면 Error Dispatch가 수행될 수 있습니다.

예를 들어 Controller에서 예외가 발생하거나 `sendError()`를 호출하는 상황입니다.

OncePerRequestFilter는 다음 메서드도 제공합니다.

```java
protected boolean shouldNotFilterErrorDispatch() {

    return true;
}
```

기본 반환값은 `true`입니다.

즉, 일반적으로 Error Dispatch에서는 필터링을 생략합니다.

필요하다면 다음과 같이 변경할 수 있습니다.

```java
@Override
protected boolean shouldNotFilterErrorDispatch() {

    return false;
}
```

하지만 오류 처리 중에도 다시 필터를 실행해야 하는지 여부는 필터의 목적에 따라 결정해야 합니다.

예를 들어 요청 로깅이나 추적 정보 유지에는 필요할 수 있지만, 인증 실패 응답을 처리하는 과정에서 동일한 인증 검증을 반복하는 것은 문제가 될 수 있습니다.

---

### OncePerRequestFilter가 정확히 한 번만 실행된다는 의미

이 부분을 정리하면 다음과 같습니다.

| 상황 | 동작 |
|---|---|
| 일반 REQUEST 처리 | 일반적으로 doFilterInternal 실행 |
| 동일 요청 처리 중 같은 필터 재진입 | 실행 표시가 존재하면 내부 처리 생략 |
| 별도 Async Dispatch | 설정에 따라 실행 또는 생략 |
| 별도 Error Dispatch | 설정에 따라 실행 또는 생략 |
| 새로운 HTTP 요청 | 새로운 요청으로 필터 처리 |
| 같은 필터를 여러 위치에 중복 등록 | 등록 및 호출 구조에 따라 문제 발생 가능 |

따라서 OncePerRequestFilter를 다음과 같이 이해하는 것은 부정확합니다.

```text
한 번 HTTP 요청이 들어오면
어떠한 상황에서도
필터 로직은 절대 다시 실행되지 않는다.
```

보다 정확한 설명은 다음과 같습니다.

**OncePerRequestFilter는 요청 Attribute를 이용하여 동일 요청 처리 과정에서 중복 필터링을 방지하고, Async 및 Error Dispatch에 대해서는 별도의 실행 정책을 제공하는 필터 기반 클래스입니다.**

---

### 예제

### 1. OncePerRequestFilter 구현

이제 OncePerRequestFilter를 상속한 사용자 정의 필터를 작성하겠습니다.

#### OnceLoggingFilter.java

```java
package com.example.demo.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

public class OnceLoggingFilter
        extends OncePerRequestFilter {

    private static final Logger log =
            LoggerFactory.getLogger(OnceLoggingFilter.class);

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        log.info(
                "[OncePerRequestFilter] 요청 시작: {} {}",
                request.getMethod(),
                request.getRequestURI()
        );

        try {

            filterChain.doFilter(request, response);

        } finally {

            log.info(
                    "[OncePerRequestFilter] 요청 종료: status={}",
                    response.getStatus()
            );
        }
    }
}
```

이 코드는 앞서 작성한 GenericLoggingFilter와 비슷합니다.

하지만 중요한 차이가 있습니다.

GenericLoggingFilter에서는 다음 메서드를 구현했습니다.

```java
doFilter()
```

반면 OnceLoggingFilter에서는 다음 메서드를 구현했습니다.

```java
doFilterInternal()
```

OncePerRequestFilter는 공통적인 중복 실행 제어를 `doFilter()`에서 수행하고, 실제 필터링 작업을 `doFilterInternal()`에 위임하기 때문입니다.

---

### 2. SecurityFilterChain에 두 필터 등록

이제 GenericFilterBean과 OncePerRequestFilter를 상속한 두 필터를 Spring Security에 등록하겠습니다.

이번 예제는 Spring Boot 3.x와 Spring Security 6.x의 Servlet 기반 환경을 기준으로 합니다.

#### build.gradle

```groovy
dependencies {

    implementation 'org.springframework.boot:spring-boot-starter-web'

    implementation 'org.springframework.boot:spring-boot-starter-security'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'

    testImplementation 'org.springframework.security:spring-security-test'
}
```

#### SecurityConfig.java

```java
package com.example.demo.config;

import com.example.demo.filter.GenericLoggingFilter;
import com.example.demo.filter.OnceLoggingFilter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;

import org.springframework.security.web.SecurityFilterChain;

import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;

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

                .addFilterBefore(
                        new GenericLoggingFilter(),
                        BasicAuthenticationFilter.class
                )

                .addFilterAfter(
                        new OnceLoggingFilter(),
                        BasicAuthenticationFilter.class
                );

        return http.build();
    }
}
```

이 코드에서는 두 개의 사용자 정의 필터를 등록했습니다.

첫 번째는 GenericLoggingFilter입니다.

```java
.addFilterBefore(
        new GenericLoggingFilter(),
        BasicAuthenticationFilter.class
)
```

두 번째는 OnceLoggingFilter입니다.

```java
.addFilterAfter(
        new OnceLoggingFilter(),
        BasicAuthenticationFilter.class
)
```

이 설정은 두 필터의 상대적인 실행 위치를 확인하기 위한 예제입니다.

실제 서비스에서 어떤 위치에 필터를 배치할지는 해당 필터의 책임에 따라 결정해야 합니다.

또한 이번 예제에서는 필터 객체를 직접 생성했기 때문에 Spring Boot의 일반 Servlet Filter 자동 등록과 중복될 가능성을 줄였습니다.

다만 의존성 주입이 필요한 필터라면 Bean으로 관리하면서 Servlet Container 자동 등록을 비활성화하는 방식을 사용할 수 있습니다.

---

### 3. Controller 구현

다음 Controller를 생성하겠습니다.

#### TraceController.java

```java
package com.example.demo.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TraceController {

    private static final Logger log =
            LoggerFactory.getLogger(TraceController.class);

    @GetMapping("/public/trace")
    public String trace() {

        log.info("[Controller] API 처리");

        return "Controller reached";
    }
}
```

이제 `/public/trace`로 요청을 보내겠습니다.

```bash
curl -i http://localhost:8080/public/trace
```

예상 응답은 다음과 같습니다.

```http
HTTP/1.1 200 OK
Content-Type: text/plain;charset=UTF-8

Controller reached
```

요청을 처리하는 과정에서 다음과 같은 로그를 확인할 수 있습니다.

```text
[GenericFilterBean] 요청 시작: GET /public/trace

[OncePerRequestFilter] 요청 시작: GET /public/trace

[Controller] API 처리

[OncePerRequestFilter] 요청 종료: status=200

[GenericFilterBean] 요청 종료: status=200
```

여기서 중요한 것은 로그의 실행 순서입니다.

요청 시작 로그는 먼저 실행되는 필터부터 출력됩니다.

반면 요청 종료 로그는 역순으로 출력됩니다.

왜 이러한 결과가 발생하는지 살펴보겠습니다.

---

### FilterChain.doFilter()의 동작 원리

#### 1. 다음 필터로 요청을 전달한다

Servlet Filter에서 다음 메서드는 매우 중요합니다.

```java
filterChain.doFilter(request, response);
```

이 메서드는 현재 필터 이후의 처리 단계로 요청과 응답 객체를 전달합니다.

예를 들어 세 개의 필터가 존재한다고 가정하겠습니다.

```text
Filter A

Filter B

Filter C
```

실행 순서는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["Filter A"]

    B --> C["Filter B"]

    C --> D["Filter C"]

    D --> E["DispatcherServlet"]

    E --> F["Controller"]
```

하지만 실제 메서드 호출 구조를 살펴보면 조금 다릅니다.

Filter A는 Filter B를 실행하는 호출을 시작합니다.

Filter B는 Filter C를 실행하는 호출을 시작합니다.

Filter C는 후속 Servlet을 실행하는 호출을 시작합니다.

따라서 다음과 같은 중첩 호출 구조가 형성됩니다.

```text
Filter A.doFilter()
    |
    +-- Filter B.doFilter()
            |
            +-- Filter C.doFilter()
                    |
                    +-- DispatcherServlet
                            |
                            +-- Controller
```

Controller가 처리를 완료하면 각 메서드 호출이 순서대로 반환됩니다.

```text
Controller 반환
     |
     v
Filter C로 복귀
     |
     v
Filter B로 복귀
     |
     v
Filter A로 복귀
```

따라서 Filter는 요청이 들어갈 때뿐 아니라 후속 처리가 반환될 때도 작업을 수행할 수 있습니다.

---

### 요청 전처리와 응답 후처리

#### 1. filterChain.doFilter() 이전

다음 코드를 살펴보겠습니다.

```java
log.info("요청 전처리");

filterChain.doFilter(request, response);
```

`filterChain.doFilter()` 이전에 작성한 코드는 후속 처리가 시작되기 전에 실행됩니다.

따라서 일반적으로 요청 전처리에 활용할 수 있습니다.

예를 들어 다음과 같습니다.

```text
요청 URI 확인

인증 정보 확인

요청 로깅

요청 추적 정보 등록

특정 요청 차단
```

#### 2. filterChain.doFilter() 이후

반면 다음 코드는 후속 호출이 반환된 이후 실행됩니다.

```java
filterChain.doFilter(request, response);

log.info("후처리");
```

따라서 응답과 관련된 후처리를 수행할 수 있습니다.

예를 들어 다음과 같습니다.

```text
응답 상태 코드 확인

요청 처리 시간 측정

추적 정보 정리

요청 처리 결과 기록
```

하지만 여기서 주의해야 할 부분이 있습니다.

**`filterChain.doFilter()` 이후라고 해서 응답 본문이나 헤더를 언제나 자유롭게 수정할 수 있는 것은 아닙니다.**

Controller 또는 다른 필터에서 이미 응답이 Commit되었을 수 있기 때문입니다.

따라서 응답 헤더를 반드시 설정해야 한다면 후속 처리 이전에 적용하는 방법을 고려해야 합니다.

응답 본문을 변경해야 한다면 적절한 Response Wrapper를 활용하는 등 별도의 설계가 필요합니다.

---

### 전처리와 후처리의 실행 순서

다음과 같은 코드를 생각해 보겠습니다.

#### Filter A

```java
log.info("A - Before");

filterChain.doFilter(request, response);

log.info("A - After");
```

#### Filter B

```java
log.info("B - Before");

filterChain.doFilter(request, response);

log.info("B - After");
```

#### Filter C

```java
log.info("C - Before");

filterChain.doFilter(request, response);

log.info("C - After");
```

실제 실행 순서는 다음과 같습니다.

```text
A - Before

B - Before

C - Before

Controller 실행

C - After

B - After

A - After
```

이를 시퀀스 다이어그램으로 나타내면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Filter A
    participant B as Filter B
    participant F as Filter C
    participant S as Servlet

    C->>A: HTTP 요청

    Note over A: A 전처리

    A->>B: filterChain.doFilter()

    Note over B: B 전처리

    B->>F: filterChain.doFilter()

    Note over F: C 전처리

    F->>S: filterChain.doFilter()

    S-->>F: 처리 반환

    Note over F: C 후처리

    F-->>B: 처리 반환

    Note over B: B 후처리

    B-->>A: 처리 반환

    Note over A: A 후처리

    A-->>C: HTTP 응답
```

이러한 구조를 이해하면 필터에서 처리 시간을 측정하거나 요청 추적 정보를 관리할 때 유용합니다.

---

### filterChain.doFilter()를 호출하지 않으면 어떻게 될까?

Servlet Filter는 반드시 모든 요청을 다음 필터로 전달해야 하는 것은 아닙니다.

현재 필터에서 요청을 종료할 수도 있습니다.

예를 들어 JWT 인증에 실패했다고 가정하겠습니다.

```java
if (invalidToken) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

이 코드에서는 다음 메서드를 호출하지 않습니다.

```java
filterChain.doFilter(request, response);
```

따라서 후속 필터와 Controller가 실행되지 않습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["JWTFilter"]

    B --> C{"JWT 유효성 검사"}

    C -->|유효| D["filterChain.doFilter()"]

    D --> E["후속 Security Filter"]

    E --> F["Controller"]

    C -->|유효하지 않음| G["401 Unauthorized"]

    G --> H["요청 처리 종료"]
```

이처럼 Filter는 HTTP 요청을 차단하는 역할도 수행할 수 있습니다.

따라서 인증 필터를 구현할 때는 다음 두 상황을 명확하게 구분해야 합니다.

| 상황 | 처리 |
|---|---|
| 정상적으로 다음 단계 진행 | `filterChain.doFilter()` 호출 |
| 현재 필터에서 요청 종료 | 적절한 응답 작성 후 반환 |

여기서 중요한 점은 인증 실패 이후에 후속 처리를 호출해서는 안 된다는 것입니다.

예를 들어 다음 코드는 문제가 될 수 있습니다.

```java
response.setStatus(
        HttpServletResponse.SC_UNAUTHORIZED
);

filterChain.doFilter(request, response);
```

401 상태를 설정했더라도 후속 필터와 Controller가 계속 실행될 수 있기 때문입니다.

반대로 정상적인 요청에서 후속 처리를 호출하지 않으면 Controller가 실행되지 않는 문제가 발생할 수 있습니다.

---

### 요청 전파 과정에서 예외가 발생하면 어떻게 될까?

다음 코드를 살펴보겠습니다.

```java
log.info("Before");

filterChain.doFilter(request, response);

log.info("After");
```

후속 필터 또는 Controller에서 예외가 발생했다고 가정하겠습니다.

해당 예외가 처리되지 않은 채 현재 메서드까지 전파된다면 다음 코드는 실행되지 않을 수 있습니다.

```java
log.info("After");
```

따라서 예외 발생 여부와 관계없이 정리 작업이 필요하다면 `finally`를 사용하는 것이 좋습니다.

```java
log.info("Before");

try {

    filterChain.doFilter(request, response);

} finally {

    log.info("After");
}
```

이렇게 하면 후속 처리에서 예외가 발생하더라도 `finally` 블록이 실행됩니다.

다만 finally가 실행된다는 사실이 HTTP 응답 처리가 정상적으로 완료되었다는 뜻은 아닙니다.

예외가 발생했다면 이후 Servlet Container 또는 Spring Security의 예외 처리 구조에서 추가 작업이 수행될 수 있습니다.

또한 비동기 요청에서는 현재 Filter 호출이 반환되더라도 최종 HTTP 응답이 아직 완료되지 않았을 수 있습니다.

따라서 요청 처리 시간이나 응답 완료 시점을 정확하게 측정하려면 비동기 처리 여부도 고려해야 합니다.

---

### 구조

#### 1. 전체적인 필터 상속 관계

지금까지 살펴본 클래스를 하나의 구조로 정리하겠습니다.

```mermaid
flowchart TD
    A["Servlet Filter Interface"]

    A --> B["GenericFilterBean"]

    B --> C["OncePerRequestFilter"]

    B --> D["AbstractAuthenticationProcessingFilter"]

    B --> E["LogoutFilter"]

    C --> F["CsrfFilter"]

    C --> G["Custom JWTFilter"]

    D --> H["UsernamePasswordAuthenticationFilter"]
```

각 계층의 책임은 다음과 같습니다.

**Servlet Filter**

필터가 가져야 할 기본적인 메서드와 실행 규약을 정의합니다.

**GenericFilterBean**

Spring 환경에서 Filter를 구현하기 위한 공통 기능을 제공합니다.

**OncePerRequestFilter**

GenericFilterBean을 기반으로 동일 요청 처리 과정에서 중복 필터링을 방지하기 위한 기능을 제공합니다.

**AbstractAuthenticationProcessingFilter**

인증 요청의 공통적인 처리 흐름을 제공합니다.

**UsernamePasswordAuthenticationFilter**

사용자 이름과 비밀번호를 이용한 구체적인 로그인 인증 방식을 구현합니다.

**LogoutFilter**

로그아웃 요청에 대한 처리를 담당합니다.

**CsrfFilter**

CSRF 보호를 담당합니다.

이 구조에서 중요한 것은 모든 보안 필터가 동일한 클래스를 직접 상속하는 것은 아니라는 사실입니다.

각 필터는 필요한 공통 기능에 따라 적절한 기반 클래스를 상속받습니다.

---

### 2. 전체 요청 전파 구조

필터가 여러 개 연결되어 있을 때 요청과 응답이 어떻게 처리되는지 살펴보겠습니다.

```mermaid
flowchart TD
    A["HTTP Request"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain 선택"]

    C --> D["Filter A"]

    D --> E["Filter B"]

    E --> F["Filter C"]

    F --> G["DispatcherServlet"]

    G --> H["Controller"]

    H --> I["응답 생성"]

    I --> J["Filter C 후처리"]

    J --> K["Filter B 후처리"]

    K --> L["Filter A 후처리"]

    L --> M["HTTP Response"]
```

위 구조는 모든 필터가 후속 처리를 정상적으로 호출하고, 요청이 동기적으로 완료되는 일반적인 상황을 나타냅니다.

실제로는 특정 필터에서 요청을 차단하거나 예외를 발생시킬 수 있습니다.

또한 로그인이나 로그아웃을 처리하는 필터는 후속 필터로 요청을 전달하지 않고 자체적으로 응답을 완료할 수 있습니다.

따라서 필터 체인은 단순히 순서대로 모든 필터를 실행하는 고정된 절차가 아닙니다.

**각 필터가 후속 처리를 호출할지 결정할 수 있는 중첩 호출 구조**입니다.

---

### 실무에서의 활용

### 1. 사용자 정의 JWTFilter는 OncePerRequestFilter를 우선 고려한다

JWT 기반 인증 시스템에서는 일반적으로 HTTP 요청마다 Access Token을 검증합니다.

예를 들어 다음과 같은 요청입니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <ACCESS_TOKEN>
```

JWT 인증 필터는 Access Token을 추출하고 다음 작업을 수행할 수 있습니다.

```text
Access Token 추출
       |
       v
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
       |
       v
SecurityContext 등록
       |
       v
다음 Filter 실행
```

이러한 필터는 `OncePerRequestFilter`를 상속하여 구현하는 방식을 우선 고려할 수 있습니다.

```java
public class JwtAuthenticationFilter
        extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        // JWT 인증 로직

        filterChain.doFilter(request, response);
    }
}
```

이 방식에서는 HttpServletRequest와 HttpServletResponse를 직접 사용할 수 있습니다.

또한 요청별 중복 필터링 제어 기능을 활용할 수 있습니다.

하지만 JWT 검증을 OncePerRequestFilter로 구현했다고 해서 토큰 검증이 자동으로 완성되는 것은 아닙니다.

서명, 만료 시간, 토큰 유형, 필요한 클레임 등을 별도로 검증해야 합니다.

---

### 2. 공개 API에서 인증 필터를 건너뛸 수 있다

다음과 같은 API가 있다고 가정하겠습니다.

```text
/public/products

/public/categories
```

이 API들은 사용자 인증 없이 접근할 수 있습니다.

그렇다면 JWT 인증 필터를 반드시 실행해야 할까요?

서비스 요구사항에 따라 다릅니다.

인증이 필요하지 않고 JWT 정보도 사용하지 않는 API라면 필터 실행을 생략할 수 있습니다.

OncePerRequestFilter에서는 다음 메서드를 제공합니다.

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) throws ServletException {

    return request.getServletPath()
            .startsWith("/public/");
}
```

이 메서드가 `true`를 반환하면 해당 요청의 `doFilterInternal()` 실행을 생략합니다.

다만 `/public/`처럼 문자열 접두어를 단순 비교하는 방식은 실제 요청 매칭 정책과 다를 수 있습니다.

정확한 경로 제어가 필요하다면 `RequestMatcher`를 사용하는 방법도 고려할 수 있습니다.

또한 공개 API에서 JWT가 있으면 사용자별 응답을 제공하는 구조라면 인증 필터를 완전히 제외하는 것이 적절하지 않을 수 있습니다.

중요한 것은 **인가 정책과 필터 실행 정책을 분리해서 판단하는 것**입니다.

---

### 3. GenericFilterBean과 OncePerRequestFilter의 실행 차이를 이해한다

GenericFilterBean을 사용한다고 해서 무조건 필터가 두 번 실행되는 것은 아닙니다.

마찬가지로 OncePerRequestFilter를 사용한다고 해서 모든 중복 실행 문제가 자동으로 해결되는 것도 아닙니다.

두 클래스의 핵심적인 차이는 다음과 같습니다.

```text
GenericFilterBean

→ 요청 처리 공통 기반 제공
→ 중복 실행 제어는 별도로 구현
```

```text
OncePerRequestFilter

→ GenericFilterBean 상속
→ 요청 Attribute 기반 중복 실행 제어
→ Async 및 Error Dispatch 정책 지원
```

따라서 단순한 요청 전처리만 필요하다면 GenericFilterBean도 사용할 수 있습니다.

반면 동일 요청 처리 과정에서 중복 실행을 제어해야 하거나 HTTP 요청에 특화된 기능이 필요하다면 OncePerRequestFilter가 적합할 수 있습니다.

필터 선택의 기준은 클래스 이름이 아니라 실제 처리 요구사항이어야 합니다.

---

### 4. Servlet Container와 Spring Security의 필터 중복 등록을 방지한다

Spring Boot에서는 Filter를 Bean으로 등록하면 Servlet Container에도 자동으로 등록될 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Component
public class JwtFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        filterChain.doFilter(request, response);
    }
}
```

그런데 SecurityConfig에서도 다음과 같이 등록했다고 가정하겠습니다.

```java
http.addFilterBefore(
        jwtFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

이 경우 동일한 필터가 두 가지 경로로 등록될 수 있습니다.

```text
Servlet Container FilterChain
          |
          +-- JwtFilter
          |
          +-- DelegatingFilterProxy
                    |
                    v
              FilterChainProxy
                    |
                    v
              SecurityFilterChain
                    |
                    +-- JwtFilter
```

이러한 구조에서는 필터의 실행 순서와 재진입 여부를 예측하기 어려워질 수 있습니다.

OncePerRequestFilter의 중복 실행 제어가 일부 재진입을 방지할 수 있지만, 잘못된 중복 등록 자체를 해결하는 것은 아닙니다.

따라서 사용자 정의 인증 필터를 Spring Security에서만 실행하려면 등록 위치를 명확하게 관리해야 합니다.

예를 들어 Filter Bean의 Servlet Container 자동 등록을 비활성화할 수 있습니다.

```java
@Bean
public FilterRegistrationBean<JwtFilter> jwtFilterRegistration(
        JwtFilter jwtFilter
) {

    FilterRegistrationBean<JwtFilter> registration =
            new FilterRegistrationBean<>();

    registration.setFilter(jwtFilter);

    registration.setEnabled(false);

    return registration;
}
```

이 설정은 Servlet Container에서 해당 Filter Bean을 자동으로 등록하는 것을 방지하기 위한 것입니다.

Spring Security의 SecurityFilterChain 등록은 별도로 유지해야 합니다.

---

### 5. 필터에서 응답을 작성했다면 후속 실행 여부를 명확하게 결정한다

인증 실패 시 다음과 같이 응답을 작성했다고 가정하겠습니다.

```java
response.setStatus(
        HttpServletResponse.SC_UNAUTHORIZED
);

response.setContentType(
        "application/json;charset=UTF-8"
);

response.getWriter().write("""
    {
      "code": "INVALID_TOKEN",
      "message": "유효하지 않은 토큰입니다."
    }
    """);

return;
```

이 코드는 인증 실패 응답을 작성하고 현재 필터에서 요청 처리를 종료합니다.

이후 Controller는 실행되지 않습니다.

반면 다음과 같이 작성하면 문제가 발생할 수 있습니다.

```java
response.getWriter().write(
        "Unauthorized"
);

filterChain.doFilter(request, response);
```

이미 오류 응답을 작성한 상태에서 후속 처리를 진행하기 때문입니다.

이 경우 다른 필터나 Controller에서 추가 응답을 작성할 수 있습니다.

따라서 필터에서 직접 응답을 처리할 때는 다음을 명확하게 결정해야 합니다.

| 처리 결과 | 후속 처리 |
|---|---|
| 정상 요청 | 다음 Filter 실행 |
| 인증 실패 | 오류 응답 후 종료 |
| 접근 정책 위반 | 적절한 접근 거부 처리 |
| Redirect 응답 | 정책에 따라 후속 처리 종료 |
| 필터가 처리하지 않는 요청 | 다음 Filter 실행 |

중요한 것은 **하나의 요청에 대한 응답 책임이 여러 위치에서 충돌하지 않도록 하는 것**입니다.

---

### 6. filterChain.doFilter()를 두 번 호출하지 않는다

다음 코드를 살펴보겠습니다.

```java
filterChain.doFilter(request, response);

filterChain.doFilter(request, response);
```

이 방식은 의도하지 않은 중복 요청 처리로 이어질 수 있습니다.

특히 요청 처리 후 데이터가 변경되는 API라면 위험할 수 있습니다.

예를 들어 다음과 같은 요청입니다.

```http
POST /api/orders HTTP/1.1
```

후속 처리가 중복 실행되는 구조라면 주문 생성 로직이 여러 번 호출되는 문제가 발생할 수 있습니다.

실제 중복 실행 여부는 Servlet FilterChain 구현과 요청 처리 상태에 따라 달라질 수 있지만, 후속 처리를 두 번 호출하는 구조 자체가 잘못된 설계입니다.

따라서 일반적인 필터에서는 의도적으로 분기한 경우를 제외하고 한 번의 후속 처리 호출을 유지하는 것이 좋습니다.

또한 중복 주문이나 중복 결제와 같은 비즈니스 문제는 필터 수준의 중복 실행 방지 기능만으로 해결해서는 안 됩니다.

이러한 작업에는 별도의 멱등성 제어가 필요합니다.

---

### 7. OncePerRequestFilter는 비즈니스 멱등성을 보장하지 않는다

OncePerRequestFilter를 사용하면 한 번의 HTTP 요청에서 중복 필터링을 제어할 수 있습니다.

하지만 다음과 같은 상황을 생각해 보겠습니다.

```text
클라이언트 요청 1

POST /api/payments
```

네트워크 문제로 응답을 받지 못한 클라이언트가 동일한 요청을 다시 보냅니다.

```text
클라이언트 요청 2

POST /api/payments
```

두 요청은 서로 다른 HTTP 요청입니다.

따라서 OncePerRequestFilter는 각각의 요청에서 실행될 수 있습니다.

```text
요청 1 → OncePerRequestFilter 실행

요청 2 → OncePerRequestFilter 실행
```

즉, OncePerRequestFilter는 다음 문제를 해결하는 기술이 아닙니다.

```text
중복 결제 방지

중복 주문 방지

중복 쿠폰 발급 방지

중복 메시지 처리 방지
```

이러한 비즈니스 멱등성 문제는 별도의 설계가 필요합니다.

예를 들어 결제 API에서는 Idempotency Key를 사용하고, DB의 유니크 제약 조건과 상태 전이 검증을 조합할 수 있습니다.

**필터 실행 횟수 제어와 비즈니스 멱등성 보장은 서로 다른 문제입니다.**

---

### 8. Request Attribute와 ThreadLocal을 구분한다

OncePerRequestFilter는 요청 Attribute를 이용하여 중복 실행 여부를 관리합니다.

반면 Spring Security의 SecurityContextHolder는 기본적으로 ThreadLocal을 이용합니다.

두 방식은 서로 다른 목적을 가집니다.

| 구분 | Request Attribute | ThreadLocal |
|---|---|---|
| 연결 기준 | Servlet Request 객체 | 현재 스레드 |
| 대표적인 사용 | 필터 중복 실행 표시 | SecurityContext 관리 |
| 요청 전달과의 관계 | 동일 요청 객체에서 공유 가능 | 실행 스레드 변경 시 별도 고려 |
| 주요 정리 시점 | 요청 처리 흐름에서 정리 | 스레드 작업 종료 시 정리 |
| Spring Security 활용 | OncePerRequestFilter | SecurityContextHolder |

예를 들어 OncePerRequestFilter는 다음과 같이 요청 Attribute를 사용합니다.

```java
request.setAttribute(
        "filter.FILTERED",
        Boolean.TRUE
);
```

반면 SecurityContextHolder는 현재 스레드에 연결된 인증 컨텍스트를 관리합니다.

```java
SecurityContextHolder.setContext(context);
```

두 기능은 서로 다른 계층의 문제를 해결합니다.

따라서 OncePerRequestFilter의 중복 실행 제어를 ThreadLocal 기반 인증 정보 관리와 혼동해서는 안 됩니다.

---

### 9. 응답 후처리에서 이미 Commit된 응답을 변경하지 않는다

필터에서는 다음과 같이 후처리를 작성할 수 있습니다.

```java
filterChain.doFilter(request, response);

response.setHeader(
        "X-Processed-By",
        "CustomFilter"
);
```

하지만 이 코드는 항상 의도대로 동작한다고 보장할 수 없습니다.

후속 처리에서 이미 응답이 Commit되었을 수 있기 때문입니다.

응답이 Commit된 이후에는 헤더나 상태 코드를 변경할 수 없는 경우가 발생합니다.

따라서 응답 헤더를 설정하는 경우 다음처럼 후속 처리 전에 설정할 수 있습니다.

```java
response.setHeader(
        "X-Processed-By",
        "CustomFilter"
);

filterChain.doFilter(request, response);
```

응답 본문을 변경해야 한다면 적절한 Response Wrapper를 사용하는 방법을 고려해야 합니다.

또한 비동기 요청에서는 일반적인 필터 후처리 시점과 최종 응답 완료 시점이 다를 수 있습니다.

따라서 응답 후처리를 구현할 때는 동기 요청과 비동기 요청의 생명주기를 구분해야 합니다.

---

### 10. 요청 처리 시간 측정에서는 try-finally를 사용한다

HTTP 요청 처리 시간을 측정하는 필터를 구현한다고 가정하겠습니다.

다음과 같이 작성할 수 있습니다.

```java
long start = System.nanoTime();

filterChain.doFilter(request, response);

long elapsed = System.nanoTime() - start;
```

정상적인 상황에서는 처리 시간을 측정할 수 있습니다.

하지만 후속 처리에서 예외가 발생하면 측정 코드가 실행되지 않을 수 있습니다.

따라서 다음과 같이 작성하는 것이 좋습니다.

```java
long start = System.nanoTime();

try {

    filterChain.doFilter(request, response);

} finally {

    long elapsed = System.nanoTime() - start;

    log.info(
            "Request duration: {} ms",
            elapsed / 1_000_000
    );
}
```

이렇게 하면 예외가 발생하는 상황에서도 해당 필터 호출 범위의 실행 시간을 측정할 수 있습니다.

다만 비동기 요청에서는 이 시간이 최종 HTTP 응답 완료 시간과 다를 수 있다는 점을 고려해야 합니다.

실제 서비스에서 정확한 HTTP 요청 처리 시간과 분산 추적이 필요하다면 Micrometer Observation이나 OpenTelemetry 등 관측 도구를 활용하는 방법도 고려할 수 있습니다.

---

### 11. 필터는 여러 요청에서 동시에 실행될 수 있다

Spring Security의 필터는 일반적으로 애플리케이션 실행 중 여러 요청에서 재사용됩니다.

Tomcat은 여러 요청을 동시에 처리하기 위해 스레드 풀을 사용합니다.

예를 들어 다음과 같은 상황입니다.

```text
Thread 1 → 사용자 A 요청

Thread 2 → 사용자 B 요청

Thread 3 → 사용자 C 요청
```

동일한 Filter 인스턴스의 `doFilter()`가 여러 스레드에서 동시에 실행될 수 있습니다.

따라서 사용자별 요청 상태를 필터의 인스턴스 필드에 저장하는 방식은 위험합니다.

예를 들어 다음과 같은 코드는 피해야 합니다.

```java
public class UnsafeAuthenticationFilter
        extends GenericFilterBean {

    private String currentUsername;

    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException {

        // 여러 스레드가 같은 필드를 변경할 수 있음
        currentUsername = "user01";

        chain.doFilter(request, response);
    }
}
```

여러 요청이 동일한 인스턴스 필드를 변경할 수 있기 때문입니다.

따라서 요청별 정보는 다음과 같은 방법으로 관리하는 것이 적절합니다.

```text
메서드 지역 변수

ServletRequest Attribute

SecurityContextHolder

요청 범위 객체
```

각 방법은 저장 목적과 생명주기가 다르므로 실제 요구사항에 따라 선택해야 합니다.

---

### 12. 필터 초기화와 요청 처리를 분리한다

Servlet Filter의 생명주기는 다음과 같습니다.

```text
Filter 생성
     |
     v
초기화
     |
     v
요청 처리
     |
     +-- 요청 1
     |
     +-- 요청 2
     |
     +-- 요청 3
     |
     v
종료 처리
```

여기서 중요한 것은 요청 처리 로직을 초기화 메서드에 작성하지 않는 것입니다.

예를 들어 사용자 인증 검증은 HTTP 요청마다 수행해야 하는 작업입니다.

반면 초기화 시점에는 필터 설정이나 필요한 준비 작업을 수행할 수 있습니다.

또한 종료 시점에는 필터가 직접 관리하는 자원을 정리할 수 있습니다.

각 작업의 책임을 구분하면 필터의 생명주기를 명확하게 관리할 수 있습니다.

---

### 13. 필터 실행 여부와 실제 보안 작업 수행 여부를 구분한다

Spring Security에는 여러 보안 필터가 존재합니다.

하지만 필터가 실행되었다고 해서 반드시 특정 보안 기능이 수행되는 것은 아닙니다.

예를 들어 LogoutFilter가 등록되어 있다고 가정하겠습니다.

다음 요청이 들어옵니다.

```http
GET /api/products HTTP/1.1
```

이 요청은 로그아웃 요청이 아닙니다.

따라서 LogoutFilter는 로그아웃 로직을 실행하지 않고 다음 단계로 요청을 전달할 수 있습니다.

반면 다음 요청은 로그아웃 처리 대상일 수 있습니다.

```http
POST /logout HTTP/1.1
```

따라서 필터의 동작을 분석할 때는 다음 세 가지를 구분해야 합니다.

```text
필터가 SecurityFilterChain에 등록되었는가?
               |
               v
현재 요청에서 필터가 호출되었는가?
               |
               v
필터 내부의 실제 보안 로직이 실행되었는가?
```

이 세 단계는 서로 다른 의미입니다.

이를 구분하면 특정 필터가 정상적으로 등록되어 있는데도 기대한 보안 기능이 실행되지 않는 문제를 더욱 정확하게 분석할 수 있습니다.

---

### 14. Async Dispatch와 Error Dispatch를 별도로 테스트한다

OncePerRequestFilter를 구현할 때는 일반적인 REQUEST 처리만 확인해서는 부족할 수 있습니다.

특히 비동기 요청과 오류 처리가 존재하는 서비스에서는 다음 상황을 검증하는 것이 좋습니다.

| 테스트 상황 | 확인할 사항 |
|---|---|
| 일반 GET 요청 | doFilterInternal 실행 여부 |
| 일반 POST 요청 | 필터 실행 및 후속 전달 |
| 필터에서 요청 차단 | Controller 미실행 |
| 중첩 필터 호출 | 중복 실행 제어 |
| Async Dispatch | 비동기 실행 정책 |
| Error Dispatch | 오류 처리 실행 정책 |
| 필터 예외 발생 | 후처리 및 오류 전파 |
| 응답 Commit 이후 | 후처리 동작 |
| 중복 필터 등록 | 예상치 못한 호출 여부 |

특히 중요한 것은 **한 번의 HTTP 요청에서 필터가 정확히 몇 번 호출되었는지만 확인하는 것이 아니라 어떤 DispatcherType에서 실행되었는지 함께 확인하는 것**입니다.

예를 들어 다음 정보를 출력할 수 있습니다.

```java
log.info(
        "DispatcherType: {}",
        request.getDispatcherType()
);
```

이를 이용하면 현재 요청이 일반 REQUEST인지, 비동기 처리인지, 오류 처리인지 구분할 수 있습니다.

---

### 15. Spring Security의 필터 실행 구조를 디버깅한다

Spring Security에서 사용자 정의 필터를 구현했는데 예상과 다르게 동작한다면 다음 순서로 분석할 수 있습니다.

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
필터 목록 확인
    |
    v
사용자 정의 필터 진입
    |
    v
doFilter 또는 doFilterInternal 실행
    |
    v
filterChain.doFilter 호출 여부
    |
    v
Controller 실행 여부
    |
    v
후처리 실행 여부
```

특히 다음 메서드에 Breakpoint를 설정하면 도움이 됩니다.

```java
GenericFilterBean 기반 필터의 doFilter()
```

```java
OncePerRequestFilter.doFilter()
```

```java
사용자 정의 필터의 doFilterInternal()
```

```java
FilterChainProxy.doFilter()
```

디버거에서는 다음 항목을 확인할 수 있습니다.

| 확인 대상 | 분석 목적 |
|---|---|
| 현재 Filter 인스턴스 | 어떤 필터가 호출되었는가? |
| Request URI | 어떤 요청을 처리하는가? |
| DispatcherType | 어떤 요청 전달 단계인가? |
| Request Attribute | 중복 실행 표시 존재 여부 |
| FilterChain | 후속 처리가 연결되어 있는가? |
| Response Status | 현재 응답 상태 |
| Response Committed | 응답 변경 가능 여부 |

이처럼 필터 상속 구조와 실제 요청 전파 구조를 함께 확인하면 사용자 정의 인증 필터에서 발생하는 문제를 더욱 체계적으로 분석할 수 있습니다.

---

### GenericFilterBean과 OncePerRequestFilter 선택 기준

두 클래스 중 어떤 것을 사용해야 할지 정리하겠습니다.

| 요구사항 | 고려할 기반 클래스 |
|---|---|
| 일반적인 Servlet Filter 구현 | GenericFilterBean |
| HTTP 요청에 특화된 필터 구현 | OncePerRequestFilter |
| 동일 요청 처리 중 재진입 제어 필요 | OncePerRequestFilter |
| Async Dispatch 정책 제어 | OncePerRequestFilter |
| Error Dispatch 정책 제어 | OncePerRequestFilter |
| JWT 인증 필터 | OncePerRequestFilter 우선 고려 |
| 단순 요청 로깅 | 두 방식 모두 가능 |
| Spring Security 기본 로그인 필터 | 기존 인증 필터 확장 구조 활용 |
| 로그아웃 처리 | LogoutFilter 및 LogoutHandler 활용 |

여기서 주의할 점이 있습니다.

**사용자 정의 필터가 필요하다고 해서 반드시 GenericFilterBean이나 OncePerRequestFilter를 직접 상속해야 하는 것은 아닙니다.**

Spring Security가 이미 제공하는 인증 및 로그아웃 확장 지점을 활용하는 방법도 고려할 수 있습니다.

예를 들어 로그아웃 이후 추가 작업이 필요하다면 새로운 Filter를 구현하는 대신 LogoutHandler를 사용할 수 있습니다.

또한 표준적인 JWT Bearer 인증이라면 Spring Security OAuth2 Resource Server 기능을 사용하는 방식도 검토할 수 있습니다.

중요한 것은 새로운 기능을 구현하기 전에 기존 Spring Security가 어떤 확장 구조를 제공하는지 확인하는 것입니다.

---

### 정리

Spring Security는 Servlet Filter를 기반으로 동작하는 보안 프레임워크입니다.

Spring Security의 SecurityFilterChain에는 다양한 보안 필터들이 등록됩니다.

이러한 필터들은 서로 다른 역할을 수행하지만 공통적인 Servlet Filter 구조를 기반으로 구현되어 있습니다.

가장 상위에는 다음 인터페이스가 존재합니다.

```java
jakarta.servlet.Filter
```

이 인터페이스는 다음과 같은 주요 메서드를 제공합니다.

```java
init()
```

```java
doFilter()
```

```java
destroy()
```

`init()`은 필터 초기화와 관련된 메서드입니다.

`doFilter()`는 실제 HTTP 요청과 응답을 처리하는 메서드입니다.

`destroy()`는 필터의 종료 생명주기에서 자원을 정리하기 위한 메서드입니다.

Spring Framework는 이 인터페이스를 기반으로 다음과 같은 추상 클래스를 제공합니다.

```text
GenericFilterBean
```

그리고 GenericFilterBean을 상속하여 다음 클래스를 제공합니다.

```text
OncePerRequestFilter
```

전체 상속 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["jakarta.servlet.Filter"]

    A --> B["GenericFilterBean"]

    B --> C["OncePerRequestFilter"]

    B --> D["AbstractAuthenticationProcessingFilter"]

    B --> E["LogoutFilter"]

    C --> F["CsrfFilter"]

    C --> G["Custom JWTFilter"]

    D --> H["UsernamePasswordAuthenticationFilter"]
```

GenericFilterBean은 Spring 환경에서 Servlet Filter를 구현하기 위한 공통 기능을 제공합니다.

반면 OncePerRequestFilter는 요청 Attribute를 이용하여 동일 요청 처리 과정에서 중복 필터링을 제어하는 기능을 추가합니다.

GenericFilterBean을 상속할 때는 일반적으로 다음 메서드를 구현합니다.

```java
doFilter()
```

OncePerRequestFilter를 상속할 때는 다음 메서드를 구현합니다.

```java
doFilterInternal()
```

여기서 반드시 이해해야 할 부분은 OncePerRequestFilter가 모든 상황에서 정확히 한 번만 실행되는 것을 보장하지는 않는다는 사실입니다.

Async Dispatch나 Error Dispatch와 같은 별도의 요청 전달 단계에서는 설정에 따라 실행 여부가 달라질 수 있습니다.

또한 Servlet Container와 Spring Security에 동일한 Filter를 중복 등록했다면 예상하지 못한 실행 문제가 발생할 수 있습니다.

따라서 OncePerRequestFilter의 중복 실행 제어 기능과 필터 등록 정책을 구분해서 이해해야 합니다.

마지막으로 필터 간 요청 전파는 다음 메서드를 통해 이루어집니다.

```java
filterChain.doFilter(request, response);
```

이 메서드를 호출하면 후속 필터 또는 Servlet이 실행됩니다.

일반적으로 다음과 같은 구조로 동작합니다.

```text
Filter A 전처리
       |
       v
Filter B 전처리
       |
       v
Filter C 전처리
       |
       v
Controller 처리
       |
       v
Filter C 후처리
       |
       v
Filter B 후처리
       |
       v
Filter A 후처리
```

여기서 `filterChain.doFilter()` 이전에 작성한 코드는 요청 전처리에 활용할 수 있습니다.

반면 이후에 작성한 코드는 후속 호출이 반환된 뒤 실행되는 후처리에 활용할 수 있습니다.

다만 후속 처리에서 예외가 발생하거나 응답이 이미 Commit되었을 수 있으므로 예외 처리와 응답 변경 가능 여부를 함께 고려해야 합니다.

또한 필터에서 요청 처리를 종료하려면 다음 단계를 호출하지 않고 적절한 응답을 작성해야 합니다.

```java
response.setStatus(
        HttpServletResponse.SC_UNAUTHORIZED
);

return;
```

결국 Spring Security의 필터를 이해할 때 중요한 것은 다음 세 가지입니다.

**첫째, 각 보안 필터는 Servlet Filter의 공통 구조를 기반으로 필요한 기능을 구현한다는 것입니다.**

**둘째, GenericFilterBean과 OncePerRequestFilter는 서로 다른 실행 제어 기능을 제공하므로 목적에 따라 선택해야 한다는 것입니다.**

**셋째, 필터 간 요청 전달은 `filterChain.doFilter()`를 통해 이루어지며, 해당 메서드를 기준으로 전처리와 후처리가 구분된다는 것입니다.**

이러한 구조를 이해하면 JWT 인증 필터, 요청 로깅 필터, 응답 처리 필터 등을 구현할 때 중복 실행과 요청 전파 문제를 더욱 정확하게 제어할 수 있습니다.

#### 한 줄 요약

**Spring Security의 보안 필터는 Servlet Filter를 기반으로 구현되며, GenericFilterBean은 공통적인 필터 구조를 제공하고 OncePerRequestFilter는 요청 Attribute를 활용하여 동일 요청 처리 과정의 중복 필터링을 제어한다. 각 필터는 `filterChain.doFilter()`를 통해 후속 처리를 호출하며, 이를 기준으로 요청 전처리와 응답 후처리가 이루어진다.**
