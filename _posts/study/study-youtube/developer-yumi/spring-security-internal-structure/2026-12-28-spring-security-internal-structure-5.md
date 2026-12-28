---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 5. SecurityFilterChain 내부 구조
date: '2026-12-28 00:00:02 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 5. SecurityFilterChain 내부 구조
[https://youtu.be/pkxGYnm4UZs?si=cpcwK9tOZviKx5hU](https://youtu.be/pkxGYnm4UZs?si=cpcwK9tOZviKx5hU)

# 스프링 시큐리티 내부 구조 - 5. SecurityFilterChain 내부 구조
{:toc}

---


### Spring Security 내부 구조 - SecurityFilterChain 내부 구조와 주요 보안 필터의 역할 및 설정 방법

Spring Security는 Servlet Filter를 기반으로 HTTP 요청에 대한 인증(Authentication), 인가(Authorization), 보안 취약점 대응 등의 기능을 제공합니다.

클라이언트가 HTTP 요청을 보내면 해당 요청은 Servlet Container에 도달합니다.

이후 Servlet FilterChain을 통과하면서 Spring Security의 보안 필터들이 실행됩니다.

이 과정에서 중요한 역할을 수행하는 구성요소는 다음과 같습니다.

| 구성요소 | 주요 역할 |
|---|---|
| `DelegatingFilterProxy` | Servlet Container와 Spring Security 연결 |
| `FilterChainProxy` | HTTP 요청에 적용할 SecurityFilterChain 선택 |
| `SecurityFilterChain` | 실제 보안 필터 목록 제공 |
| `Security Filter` | 인증, 인가, 로그아웃, CSRF 등 개별 보안 처리 |

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["DelegatingFilterProxy"]

    C --> D["FilterChainProxy"]

    D --> E{"SecurityFilterChain 선택"}

    E --> F["SecurityFilterChain A"]
    E --> G["SecurityFilterChain B"]

    F --> H["Security Filters"]
    G --> H

    H --> I["DispatcherServlet"]

    I --> J["Controller"]
```

앞서 `FilterChainProxy`는 여러 `SecurityFilterChain` 중 HTTP 요청과 처음 일치하는 체인을 선택한다는 사실을 확인했습니다.

그렇다면 선택된 SecurityFilterChain 내부에서는 어떤 일이 발생할까요?

예를 들어 사용자가 다음 API를 호출했다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
Authorization: Bearer <ACCESS_TOKEN>
```

Spring Security는 해당 요청에 적용할 SecurityFilterChain을 선택합니다.

이후 체인에 포함된 보안 필터들이 순서대로 실행됩니다.

각 필터는 자신의 책임에 따라 특정 작업을 수행합니다.

예를 들어 다음과 같습니다.

```text
SecurityFilterChain
       |
       v
SecurityContext 처리
       |
       v
보안 응답 헤더 처리
       |
       v
CSRF 검증
       |
       v
로그인 및 인증 처리
       |
       v
익명 사용자 처리
       |
       v
인가 처리
       |
       v
Controller
```

이때 모든 보안 기능을 하나의 필터가 처리하는 것은 아닙니다.

Spring Security는 각 보안 기능을 서로 다른 필터로 분리하여 처리합니다.

이러한 구조를 이해하면 새로운 인증 방식을 추가하거나 기존 보안 기능을 변경할 때 어떤 필터를 사용해야 하는지 판단할 수 있습니다.

---

### 개념

#### 1. SecurityFilterChain이란?

`SecurityFilterChain`은 특정 HTTP 요청에 적용할 보안 필터들의 집합을 나타내는 인터페이스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.web.SecurityFilterChain
```

핵심 메서드는 다음과 같습니다.

```java
public interface SecurityFilterChain {

    boolean matches(HttpServletRequest request);

    List<Filter> getFilters();
}
```

두 메서드는 서로 다른 역할을 수행합니다.

`matches()`는 현재 HTTP 요청이 해당 SecurityFilterChain에 적용되는지 판단합니다.

`getFilters()`는 해당 SecurityFilterChain에 포함된 보안 필터 목록을 반환합니다.

예를 들어 다음과 같은 SecurityFilterChain이 존재한다고 가정하겠습니다.

```text
SecurityFilterChain
    |
    +-- RequestMatcher: /api/**
    |
    +-- SecurityContextHolderFilter
    |
    +-- HeaderWriterFilter
    |
    +-- JwtAuthenticationFilter
    |
    +-- AnonymousAuthenticationFilter
    |
    +-- ExceptionTranslationFilter
    |
    +-- AuthorizationFilter
```

클라이언트가 `/api/users/me`를 호출하면 FilterChainProxy가 해당 요청과 일치하는 체인을 선택합니다.

이후 선택된 SecurityFilterChain의 필터 목록을 가져옵니다.

```java
List<Filter> filters = chain.getFilters();
```

그리고 해당 필터들이 순서대로 실행되도록 구성합니다.

여기서 중요한 점은 다음과 같습니다.

**SecurityFilterChain은 보안 필터들의 집합이며, 실제 보안 작업은 내부에 등록된 개별 Filter들이 수행합니다.**

#### 2. SecurityFilterChain과 Security Filter의 차이

두 개념은 이름이 비슷하지만 역할이 다릅니다.

| 구분 | SecurityFilterChain | Security Filter |
|---|---|---|
| 역할 | 보안 필터들의 집합 | 개별 보안 기능 실행 |
| 대표적인 구현 | DefaultSecurityFilterChain | CsrfFilter, LogoutFilter 등 |
| 주요 관심사 | 어떤 필터들이 포함되는가? | 어떤 작업을 수행하는가? |
| 요청 처리 | 필터 목록 제공 | 직접 요청 및 응답 처리 |
| 구성 방식 | HttpSecurity 기반 생성 | 보안 설정에 따라 등록 |

예를 들어 다음 구조를 살펴보겠습니다.

```mermaid
flowchart TD
    A["FilterChainProxy"] --> B["SecurityFilterChain"]

    B --> C["SecurityContextHolderFilter"]

    C --> D["CsrfFilter"]

    D --> E["LogoutFilter"]

    E --> F["UsernamePasswordAuthenticationFilter"]

    F --> G["AnonymousAuthenticationFilter"]

    G --> H["AuthorizationFilter"]
```

위 그림에서 SecurityFilterChain은 여러 보안 필터를 포함합니다.

각 필터는 자신이 담당하는 보안 작업을 수행합니다.

다만 위 목록은 개념을 설명하기 위한 예시입니다.

실제 등록되는 필터의 종류는 Spring Security 설정에 따라 달라집니다.

#### 3. SecurityFilterChain은 모든 요청에서 동일하게 구성되는가?

그렇지 않습니다.

Spring Security에서는 여러 SecurityFilterChain을 등록할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
API SecurityFilterChain
    |
    +-- JWT 인증
    |
    +-- API 인가 정책
```

```text
Web SecurityFilterChain
    |
    +-- Form Login
    |
    +-- 세션 인증
    |
    +-- 웹 접근 정책
```

두 SecurityFilterChain에는 서로 다른 보안 필터가 포함될 수 있습니다.

또한 같은 SecurityFilterChain이라도 `HttpSecurity` 설정을 변경하면 내부 필터 목록이 달라질 수 있습니다.

따라서 **SecurityFilterChain 내부에 어떤 필터가 등록되어 있는지는 실제 설정과 실행 환경을 기준으로 확인해야 합니다.**

---

### 왜 사용하는가?

#### 1. 보안 기능을 책임별로 분리하기 위해

Spring Security에서 모든 인증과 인가 기능을 하나의 필터에 구현한다면 어떤 문제가 발생할까요?

예를 들어 다음과 같은 기능이 필요하다고 가정하겠습니다.

```text
로그인

로그아웃

CSRF 방어

인증 정보 관리

HTTP Basic 인증

접근 권한 검증
```

하나의 필터에서 모든 기능을 처리하면 코드가 복잡해집니다.

인증 방식을 변경할 때 다른 보안 기능에 영향을 줄 수도 있습니다.

또한 특정 기능만 비활성화하거나 다른 구현으로 교체하기도 어려워집니다.

Spring Security는 이러한 문제를 줄이기 위해 각 보안 기능을 개별 필터로 분리합니다.

```mermaid
flowchart TD
    A["SecurityFilterChain"]

    A --> B["CsrfFilter"]
    A --> C["LogoutFilter"]
    A --> D["UsernamePasswordAuthenticationFilter"]
    A --> E["BasicAuthenticationFilter"]
    A --> F["AuthorizationFilter"]

    B --> G["CSRF 검증"]
    C --> H["로그아웃 처리"]
    D --> I["폼 로그인 인증"]
    E --> J["HTTP Basic 인증"]
    F --> K["접근 권한 검사"]
```

이처럼 각 필터가 특정 책임을 담당하므로 인증 방식을 확장하거나 보안 정책을 변경하기가 상대적으로 쉽습니다.

#### 2. 요청 종류에 따라 필요한 작업만 수행하기 위해

SecurityFilterChain에 여러 필터가 등록되어 있어도 모든 필터가 매번 실제 인증 작업을 수행하는 것은 아닙니다.

예를 들어 `LogoutFilter`가 등록되어 있다고 가정하겠습니다.

사용자가 다음 요청을 보냅니다.

```http
GET /api/products HTTP/1.1
```

이 요청은 로그아웃 요청이 아닙니다.

따라서 LogoutFilter는 요청이 자신의 처리 대상인지 확인한 뒤 다음 필터로 전달할 수 있습니다.

반면 다음 요청이 들어오면 어떻게 될까요?

```http
POST /logout HTTP/1.1
```

LogoutFilter는 해당 요청을 로그아웃 처리 대상으로 판단하고 관련 작업을 수행할 수 있습니다.

즉, 다음 두 가지를 구분해야 합니다.

**필터가 실행되었다는 것**

**필터가 특정 보안 작업을 수행했다는 것**

필터가 실행되어 요청을 확인했더라도 자신의 처리 대상이 아니라면 별다른 작업 없이 다음 필터로 전달할 수 있습니다.

또한 일부 필터는 요청을 처리한 후 체인의 실행을 종료할 수도 있습니다.

따라서 SecurityFilterChain에 등록된 모든 필터가 항상 끝까지 실행된다고 가정해서도 안 됩니다.

---

### 주요 특징

### 1. SecurityFilterChain 내부 필터를 확인하는 방법

Spring Security에서는 실제로 등록된 보안 필터 목록을 확인할 수 있습니다.

대표적으로 두 가지 방법이 있습니다.

첫 번째는 IntelliJ에서 `FilterChainProxy`를 디버깅하는 방법입니다.

두 번째는 `@EnableWebSecurity`의 디버그 옵션을 사용하는 방법입니다.

#### 1. FilterChainProxy에서 직접 확인

앞서 `FilterChainProxy`의 내부 구조를 살펴보았습니다.

FilterChainProxy는 다음과 같은 형태로 여러 SecurityFilterChain을 관리합니다.

```java
List<SecurityFilterChain> filterChains;
```

현재 요청에 적용할 보안 필터 목록을 찾는 핵심 로직은 다음과 같습니다.

```java
private List<Filter> getFilters(
        HttpServletRequest request
) {

    for (SecurityFilterChain chain : this.filterChains) {

        if (chain.matches(request)) {

            return chain.getFilters();
        }
    }

    return null;
}
```

위 코드는 Spring Security 내부 동작을 이해하기 위해 부수적인 부분을 생략한 형태입니다.

디버깅할 때는 `filterChains`를 확인하면 됩니다.

```text
FilterChainProxy
       |
       v
filterChains
       |
       +-- SecurityFilterChain 1
       |        |
       |        +-- filters
       |
       +-- SecurityFilterChain 2
                |
                +-- filters
```

여기서 `filters` 목록을 펼치면 실제 보안 필터들을 확인할 수 있습니다.

다만 매번 IDE에서 Breakpoint를 설정하여 확인하는 과정이 번거로울 수 있습니다.

이러한 경우 다음 방법을 사용할 수 있습니다.

---

### 2. @EnableWebSecurity(debug = true)

Spring Security에서는 `@EnableWebSecurity`에 디버그 옵션을 지정할 수 있습니다.

기본값은 `false`입니다.

```java
@EnableWebSecurity(debug = false)
```

해당 옵션을 `true`로 변경하면 Spring Security의 요청 처리 구조를 분석하는 데 도움이 되는 디버깅 기능이 활성화됩니다.

```java
@EnableWebSecurity(debug = true)
```

예를 들어 다음과 같이 설정할 수 있습니다.

#### SecurityConfig.java

```java
package com.example.demo.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;

@Configuration
@EnableWebSecurity(debug = true)
public class SecurityConfig {
}
```

이 설정을 적용하고 애플리케이션을 실행한 뒤 HTTP 요청을 보내면 Spring Security 디버깅 정보를 확인할 수 있습니다.

#### HTTP 요청 전송

```bash
curl -i http://localhost:8080/
```

`curl`은 HTTP 요청을 보내는 명령어입니다.

`-i` 옵션은 응답 헤더를 함께 출력합니다.

애플리케이션이 실행 중이고 Spring Security의 디버그 기능이 활성화되어 있다면 서버 콘솔에서 관련 정보를 확인할 수 있습니다.

예를 들어 다음과 같은 정보입니다.

```text
Request received for GET '/'

Security filter chain: [
    DisableEncodeUrlFilter
    WebAsyncManagerIntegrationFilter
    SecurityContextHolderFilter
    HeaderWriterFilter
    CsrfFilter
    LogoutFilter
    ...
]
```

위 로그는 구조를 설명하기 위한 축약 예시입니다.

실제 출력 형식과 필터 목록은 Spring Security 버전 및 설정에 따라 달라집니다.

#### debug=true를 사용할 때 주의할 점

`@EnableWebSecurity(debug = true)`는 개발 환경에서만 사용하는 것이 좋습니다.

Spring Security의 디버깅 기능은 HTTP 요청 정보와 보안 필터 구성 등 많은 정보를 출력할 수 있습니다.

환경에 따라 민감한 요청 정보가 로그에 포함될 가능성도 있습니다.

따라서 운영 환경에서 지속적으로 활성화해서는 안 됩니다.

실무에서는 디버깅이 끝나면 다음과 같이 비활성화하는 것이 좋습니다.

```java
@EnableWebSecurity(debug = false)
```

또는 `debug` 속성을 생략하여 기본값을 사용합니다.

---

### 3. 기본 SecurityFilterChain의 필터 목록

Spring Boot에서 Spring Security 의존성을 추가하고 사용자 정의 SecurityFilterChain을 등록하지 않았다면 기본 웹 보안 설정이 적용될 수 있습니다.

Spring Boot의 기본 보안 구성에서는 일반적으로 Form Login과 HTTP Basic 인증 등이 활성화됩니다.

이때 확인할 수 있는 필터 목록의 예시는 다음과 같습니다.

```text
Security filter chain: [

    DisableEncodeUrlFilter

    WebAsyncManagerIntegrationFilter

    SecurityContextHolderFilter

    HeaderWriterFilter

    CorsFilter

    CsrfFilter

    LogoutFilter

    UsernamePasswordAuthenticationFilter

    DefaultLoginPageGeneratingFilter

    DefaultLogoutPageGeneratingFilter

    BasicAuthenticationFilter

    RequestCacheAwareFilter

    SecurityContextHolderAwareRequestFilter

    AnonymousAuthenticationFilter

    ExceptionTranslationFilter

    AuthorizationFilter

]
```

이 목록은 CORS를 포함한 보안 구성이 적용된 상태의 예시입니다.

실제 기본 설정에서 `CorsFilter`가 반드시 등록되는 것은 아닙니다.

CORS 설정 여부에 따라 해당 필터가 존재하지 않을 수 있습니다.

마찬가지로 Form Login이나 HTTP Basic 인증을 활성화하지 않았다면 관련 필터도 포함되지 않을 수 있습니다.

**따라서 Spring Security에는 항상 정확히 16개의 필터가 존재한다고 이해해서는 안 됩니다.**

필터 목록은 보안 설정의 결과입니다.

어떤 기능을 활성화했는지에 따라 필터가 추가되거나 제외됩니다.

---

### 주요 보안 필터의 역할

이번에는 Spring Security 6.x에서 자주 사용하는 보안 필터들의 역할을 하나씩 살펴보겠습니다.

### 1. DisableEncodeUrlFilter

#### 개념

`DisableEncodeUrlFilter`는 HTTP 응답 URL에 세션 ID가 포함되는 URL Rewriting을 제한하기 위한 필터입니다.

Servlet 환경에서는 세션을 유지하기 위해 URL에 세션 ID를 포함하는 방식이 존재합니다.

예를 들어 다음과 같습니다.

```text
https://example.com/products;jsessionid=ABC123
```

이처럼 URL에 세션 ID가 포함되면 보안상 문제가 발생할 수 있습니다.

URL은 여러 위치에 기록될 수 있기 때문입니다.

예를 들어 다음과 같습니다.

```text
브라우저 방문 기록

서버 접근 로그

프록시 로그

외부에 공유된 URL
```

이 과정에서 세션 ID가 노출될 위험이 있습니다.

#### 주요 역할

`DisableEncodeUrlFilter`는 응답의 URL 인코딩 기능을 제어하여 세션 ID가 URL에 포함되는 것을 방지합니다.

관련 메서드는 다음과 같습니다.

```java
response.encodeURL(url);
```

```java
response.encodeRedirectURL(url);
```

따라서 이 필터는 임의의 쿼리 파라미터를 제거하거나 모든 URL을 정리하는 필터가 아닙니다.

**주요 목적은 세션 ID가 URL Rewriting을 통해 노출되는 것을 제한하는 것입니다.**

#### 실무 활용

세션 기반 인증에서는 세션 ID를 URL에 노출하지 않는 것이 중요합니다.

일반적으로 세션 ID는 적절한 보안 속성이 적용된 쿠키를 통해 관리하는 것이 좋습니다.

---

### 2. WebAsyncManagerIntegrationFilter

#### 개념

`WebAsyncManagerIntegrationFilter`는 Spring MVC의 비동기 요청 처리와 Spring Security의 `SecurityContext`를 연결하는 필터입니다.

Spring MVC에서는 비동기 방식으로 요청을 처리할 수 있습니다.

대표적으로 `Callable`을 반환하는 Controller가 있습니다.

```java
@GetMapping("/async")
public Callable<String> async() {

    return () -> {

        return "async response";
    };
}
```

이 코드는 요청 처리 과정의 일부 작업을 별도 스레드에서 수행할 수 있도록 합니다.

그런데 Spring Security의 인증 정보는 일반적으로 현재 실행 스레드와 연결되어 관리됩니다.

따라서 비동기 작업이 다른 스레드에서 실행되면 기존 인증 정보를 그대로 사용할 수 없는 상황이 발생할 수 있습니다.

#### 주요 역할

`WebAsyncManagerIntegrationFilter`는 Spring MVC의 `WebAsyncManager`와 연동하여 `Callable` 기반 비동기 처리에서 SecurityContext를 사용할 수 있도록 지원합니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["Servlet Thread"]

    B --> C["SecurityContext 설정"]

    C --> D["Controller"]

    D --> E["Callable 반환"]

    E --> F["WebAsyncManager"]

    F --> G["비동기 실행 스레드"]

    G --> H["SecurityContext 사용"]
```

여기서 중요한 점은 이 필터가 비동기 요청을 기존 HTTP 세션과 무조건 연결하거나 새로운 세션을 할당하는 역할은 아니라는 사실입니다.

**핵심 목적은 Spring MVC 비동기 작업과 SecurityContext의 연동입니다.**

#### 실무에서 주의할 점

다음과 같은 일반적인 비동기 실행까지 모두 자동으로 해결하는 것은 아닙니다.

```java
CompletableFuture.supplyAsync(() -> {

    return SecurityContextHolder
            .getContext()
            .getAuthentication();
});
```

별도로 생성하거나 관리하는 스레드에서는 SecurityContext 전달 정책을 추가로 고려해야 합니다.

이러한 경우에는 `DelegatingSecurityContextExecutor` 등의 방법을 사용할 수 있습니다.

---

### 3. SecurityContextHolderFilter

#### 개념

`SecurityContextHolderFilter`는 현재 요청에서 사용할 SecurityContext를 준비하고 관리하는 역할을 수행합니다.

Spring Security에서는 인증된 사용자 정보를 `Authentication` 객체로 표현합니다.

이 객체는 `SecurityContext`에 저장할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

여기서 `SecurityContextHolder`는 현재 실행 흐름에서 인증 정보에 접근할 수 있도록 해주는 구성요소입니다.

#### 주요 역할

`SecurityContextHolderFilter`는 `SecurityContextRepository`를 이용해 SecurityContext를 조회하고, 현재 요청에서 사용할 수 있도록 설정합니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["SecurityContextHolderFilter"]

    B --> C["SecurityContextRepository"]

    C --> D["SecurityContext 조회"]

    D --> E["SecurityContextHolder"]

    E --> F["후속 보안 필터"]

    F --> G["Controller"]
```

여기서 주의할 부분이 있습니다.

**SecurityContextHolderFilter가 모든 요청에서 새로운 HTTP 세션을 생성하는 것은 아닙니다.**

세션 사용 여부는 SecurityContextRepository와 세션 정책 등에 따라 달라집니다.

예를 들어 JWT 기반 Stateless 인증에서는 HTTP 세션에 사용자 인증 정보를 저장하지 않도록 구성할 수 있습니다.

#### 기존 SecurityContextPersistenceFilter와의 차이

Spring Security의 이전 버전에서는 `SecurityContextPersistenceFilter`를 중심으로 SecurityContext를 관리하는 구조가 사용되었습니다.

Spring Security 6.x에서는 `SecurityContextHolderFilter`를 사용하는 구성이 일반적입니다.

두 필터의 중요한 차이는 SecurityContext 저장 방식입니다.

| 구분 | SecurityContextPersistenceFilter | SecurityContextHolderFilter |
|---|---|---|
| 주요 역할 | SecurityContext 조회 및 저장 | SecurityContext 조회 및 사용 설정 |
| 저장 방식 | 요청 종료 시 자동 저장 방식 지원 | 명시적 저장 필요 |
| 주요 연동 객체 | SecurityContextRepository | SecurityContextRepository |
| Spring Security 6.x | 이전 방식과의 호환성 관점 | 일반적인 기본 구성 |

특히 `SecurityContextHolderFilter`를 사용할 때는 SecurityContext를 설정했다는 사실만으로 다음 요청에 해당 인증 정보가 자동으로 저장된다고 가정해서는 안 됩니다.

세션에 인증 정보를 유지하려면 적절한 SecurityContextRepository 저장 처리가 필요할 수 있습니다.

---

### 4. HeaderWriterFilter

#### 개념

`HeaderWriterFilter`는 HTTP 응답에 보안 관련 헤더를 추가하는 역할을 수행합니다.

HTTP 응답에는 다음과 같은 다양한 헤더가 포함될 수 있습니다.

```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
```

보안 응답 헤더는 브라우저가 콘텐츠를 처리하는 방식에 영향을 줄 수 있습니다.

#### 주요 역할

Spring Security는 HeaderWriterFilter를 통해 보안 헤더를 설정할 수 있습니다.

대표적인 헤더는 다음과 같습니다.

| 헤더 | 주요 목적 |
|---|---|
| X-Content-Type-Options | MIME 타입 스니핑 방지 |
| X-Frame-Options | 프레임 삽입을 통한 공격 제한 |
| Cache-Control | 민감한 응답의 캐싱 제어 |
| Strict-Transport-Security | HTTPS 사용 강제 정책 |
| Content-Security-Policy | 콘텐츠 로딩 및 실행 정책 |

위 헤더가 모두 자동으로 설정되는 것은 아닙니다.

일부 헤더는 개발자가 명시적으로 설정해야 합니다.

예를 들어 CSP는 서비스의 리소스 로딩 정책에 맞게 구성해야 합니다.

#### 실무 활용

Spring Security를 사용하면서 다음과 같이 특정 공개 API를 허용했다고 가정하겠습니다.

```java
.requestMatchers("/public/**").permitAll()
```

이 경우 인증 없이 접근할 수 있더라도 HeaderWriterFilter를 통한 보안 응답 헤더 처리는 적용될 수 있습니다.

따라서 공개 요청을 보안 필터에서 완전히 제외하는 `web.ignoring()`과 인가만 허용하는 `permitAll()`은 서로 다른 의미를 가집니다.

---

### 5. CorsFilter

#### 개념

CORS는 Cross-Origin Resource Sharing의 약자입니다.

브라우저가 서로 다른 출처의 서버와 통신할 때 적용되는 정책과 관련이 있습니다.

예를 들어 다음과 같은 환경입니다.

```text
Frontend

https://app.example.com
```

```text
Backend

https://api.example.com
```

두 주소는 서로 다른 Origin입니다.

따라서 브라우저에서 API를 호출할 때 CORS 정책을 고려해야 합니다.

#### 주요 역할

`CorsFilter`는 CORS 관련 HTTP 요청과 응답을 처리하는 필터입니다.

예를 들어 브라우저에서 다음과 같은 Preflight 요청을 보낼 수 있습니다.

```http
OPTIONS /api/users HTTP/1.1
Origin: https://app.example.com
Access-Control-Request-Method: POST
Access-Control-Request-Headers: content-type
```

서버는 CORS 정책에 따라 허용 여부를 판단합니다.

이후 적절한 CORS 응답 헤더를 반환할 수 있습니다.

```http
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Methods: GET,POST
Access-Control-Allow-Headers: Content-Type
```

Spring Security에서는 CORS 처리를 인증 및 인가보다 먼저 수행하도록 구성하는 것이 중요합니다.

Preflight 요청에는 일반적인 인증 쿠키 등이 포함되지 않을 수 있기 때문입니다.

#### CorsFilter는 기본으로 항상 등록되는가?

그렇지 않습니다.

`CorsFilter`의 등록 여부는 Spring Security 설정과 CORS 구성에 따라 달라집니다.

따라서 기본 SecurityFilterChain에 항상 CorsFilter가 존재한다고 가정해서는 안 됩니다.

---

### 6. CsrfFilter

#### 개념

CSRF는 Cross-Site Request Forgery의 약자입니다.

사용자가 정상 서비스에 로그인한 상태에서 공격자가 사용자의 브라우저를 이용해 의도하지 않은 요청을 발생시키는 공격입니다.

예를 들어 사용자가 정상 서비스에 로그인했다고 가정하겠습니다.

```text
사용자
   |
   v
정상 서비스 로그인
   |
   v
세션 쿠키 보유
```

이후 사용자가 공격자가 만든 페이지에 접근합니다.

공격자는 브라우저가 기존 인증 쿠키를 전송하도록 유도할 수 있습니다.

```mermaid
sequenceDiagram
    participant U as 사용자 브라우저
    participant A as 공격자 사이트
    participant S as 정상 서비스

    U->>S: 로그인

    S-->>U: 인증 쿠키 발급

    U->>A: 공격자 페이지 접근

    A-->>U: 악성 요청 유도

    U->>S: 인증 쿠키가 포함될 수 있는 요청

    S->>S: CSRF 방어 검증
```

#### 주요 역할

`CsrfFilter`는 CSRF 보호가 필요한 요청에 대해 CSRF Token 등을 검증합니다.

검증에 실패하면 요청을 거부할 수 있습니다.

예를 들어 세션 기반 웹서비스에서 다음 요청을 처리한다고 가정하겠습니다.

```http
POST /api/payments HTTP/1.1
Cookie: JSESSIONID=<SESSION_ID>
```

이 요청이 CSRF 보호 대상이라면 적절한 CSRF Token이 필요할 수 있습니다.

#### 실무에서 중요한 점

JWT 기반 인증에서는 CSRF를 무조건 비활성화해도 된다고 생각하기 쉽습니다.

하지만 JWT를 사용하는지 여부만으로 CSRF 위험이 결정되지는 않습니다.

**인증 정보가 브라우저에 의해 자동으로 전송되는 구조인지가 중요합니다.**

예를 들어 Access Token을 JavaScript에서 명시적으로 Authorization 헤더에 설정하는 구조와 Refresh Token을 쿠키로 자동 전송하는 구조는 보안 특성이 다릅니다.

특히 Refresh Token을 HttpOnly 쿠키로 전달하는 인증 시스템에서는 토큰 재발급과 로그아웃 요청에 대한 CSRF 방어를 고려해야 합니다.

---

### 7. LogoutFilter

#### 개념

`LogoutFilter`는 Spring Security에서 로그아웃 요청을 처리하는 필터입니다.

예를 들어 다음 요청이 들어왔다고 가정하겠습니다.

```http
POST /logout HTTP/1.1
```

LogoutFilter는 해당 요청이 설정된 로그아웃 처리 대상인지 확인합니다.

로그아웃 요청이라면 관련 LogoutHandler를 실행합니다.

#### 주요 구조

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["LogoutFilter"]

    B --> C{"로그아웃 요청인가?"}

    C -->|No| D["다음 Filter 실행"]

    C -->|Yes| E["LogoutHandler 실행"]

    E --> F["세션 및 인증 정보 정리"]

    F --> G["LogoutSuccessHandler"]

    G --> H["로그아웃 응답"]
```

LogoutFilter 자체에 모든 로그아웃 로직을 직접 구현해야 하는 것은 아닙니다.

Spring Security에서는 `LogoutHandler`를 이용하여 실제 정리 작업을 수행할 수 있습니다.

대표적으로 다음과 같은 처리가 가능합니다.

```text
HTTP 세션 무효화

SecurityContext 정리

인증 관련 쿠키 삭제

사용자 정의 Refresh Token 폐기
```

#### JWT 인증 시스템과 연결

앞서 JWT 기반 로그아웃을 구현할 때 Refresh Token을 DB에서 삭제했습니다.

Spring Security의 기본 LogoutFilter를 활용하면 이러한 사용자 정의 로직을 LogoutHandler로 분리할 수 있습니다.

```java
http.logout(logout -> logout
        .logoutUrl("/logout")
        .addLogoutHandler(customLogoutHandler)
);
```

이 방식은 Spring Security의 기존 로그아웃 처리 구조를 확장하는 방법입니다.

---

### 8. UsernamePasswordAuthenticationFilter

#### 개념

`UsernamePasswordAuthenticationFilter`는 사용자 이름과 비밀번호를 이용한 로그인 인증을 처리하는 필터입니다.

일반적인 Form Login에서는 다음과 같은 요청이 발생합니다.

```http
POST /login HTTP/1.1
Content-Type: application/x-www-form-urlencoded

username=user01&password=<PASSWORD>
```

UsernamePasswordAuthenticationFilter는 요청에서 사용자 이름과 비밀번호를 추출합니다.

그리고 Authentication 객체를 생성합니다.

이후 AuthenticationManager를 통해 인증을 수행합니다.

#### 주요 구조

```mermaid
sequenceDiagram
    participant C as Client
    participant F as UsernamePasswordAuthenticationFilter
    participant M as AuthenticationManager
    participant P as AuthenticationProvider
    participant U as UserDetailsService

    C->>F: POST /login

    F->>F: username/password 추출

    F->>M: authenticate()

    M->>P: 인증 요청 위임

    P->>U: 사용자 조회

    U-->>P: UserDetails

    P->>P: 비밀번호 검증

    P-->>M: 인증 결과

    M-->>F: Authentication

    F-->>C: 로그인 결과
```

여기서 중요한 점이 있습니다.

**UsernamePasswordAuthenticationFilter가 사용자 비밀번호를 직접 DB에서 조회하고 검증하는 모든 작업을 수행하는 것은 아닙니다.**

인증 처리의 진입점 역할을 수행하고, 실제 인증 작업은 AuthenticationManager와 AuthenticationProvider 등을 통해 이루어집니다.

#### JWT 기반 로그인과의 관계

JWT 인증 시스템에서도 UsernamePasswordAuthenticationFilter를 상속하여 사용자 정의 LoginFilter를 구현할 수 있습니다.

예를 들어 로그인 성공 시 Access Token과 Refresh Token을 발급하는 방식입니다.

따라서 이 필터는 Spring Security의 인증 처리 구조를 이해하기 위한 중요한 구성요소입니다.

---

### 9. DefaultLoginPageGeneratingFilter

#### 개념

`DefaultLoginPageGeneratingFilter`는 Spring Security가 제공하는 기본 로그인 페이지를 생성하는 필터입니다.

Form Login을 활성화했지만 개발자가 별도의 로그인 페이지를 지정하지 않았다면 기본 로그인 화면을 제공할 수 있습니다.

예를 들어 다음과 같이 설정합니다.

```java
http.formLogin(
        Customizer.withDefaults()
);
```

이 경우 기본 로그인 페이지 생성 기능이 활성화될 수 있습니다.

#### 사용자 정의 로그인 페이지

반면 다음과 같이 직접 로그인 페이지를 지정할 수 있습니다.

```java
http.formLogin(login -> login
        .loginPage("/login")
        .permitAll()
);
```

이 경우 Spring Security가 기본 로그인 페이지를 생성할 필요가 없어질 수 있습니다.

하지만 주의해야 할 점이 있습니다.

**기본 로그인 페이지 생성 기능과 사용자 이름·비밀번호 인증 기능은 서로 다른 기능입니다.**

사용자 정의 로그인 페이지를 설정했다고 해서 UsernamePasswordAuthenticationFilter 자체가 반드시 제거되는 것은 아닙니다.

로그인 화면을 생성하는 역할과 로그인 요청을 인증하는 역할은 구분해야 합니다.

---

### 10. DefaultLogoutPageGeneratingFilter

`DefaultLogoutPageGeneratingFilter`는 Spring Security가 제공하는 기본 로그아웃 확인 페이지와 관련된 필터입니다.

이 필터는 기본 로그아웃 페이지를 생성할 수 있는 조건에서 사용됩니다.

예를 들어 Spring Security의 기본 웹 로그인 구성을 사용하면 `/logout` 요청에서 로그아웃 확인 화면이 제공될 수 있습니다.

다만 모든 보안 설정에서 반드시 이 필터가 활성화되는 것은 아닙니다.

실제 등록 여부는 로그아웃 및 로그인 페이지 관련 설정에 따라 달라집니다.

---

### 11. BasicAuthenticationFilter

#### 개념

`BasicAuthenticationFilter`는 HTTP Basic 인증을 처리하는 필터입니다.

HTTP Basic 인증에서는 사용자 이름과 비밀번호를 HTTP Authorization 헤더에 포함합니다.

예를 들어 다음과 같습니다.

```http
GET /api/users HTTP/1.1
Authorization: Basic <BASE64_ENCODED_CREDENTIALS>
```

HTTP Basic의 인증 정보는 Base64로 인코딩됩니다.

중요한 점은 Base64가 암호화 방식이 아니라는 사실입니다.

따라서 HTTP Basic 인증은 반드시 TLS 등 안전한 전송 구간을 통해 사용해야 합니다.

#### 주요 역할

BasicAuthenticationFilter는 Authorization 헤더에서 HTTP Basic 인증 정보를 추출합니다.

이후 AuthenticationManager를 통해 인증을 수행합니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["BasicAuthenticationFilter"]

    B --> C["Authorization 헤더 확인"]

    C --> D["Basic 인증 정보 추출"]

    D --> E["AuthenticationManager"]

    E --> F["AuthenticationProvider"]

    F --> G["인증 성공 또는 실패"]
```

---

### 12. RequestCacheAwareFilter

#### 개념

`RequestCacheAwareFilter`는 Spring Security의 RequestCache와 연동하여 이전 요청을 복원하는 데 사용됩니다.

예를 들어 인증되지 않은 사용자가 다음 페이지에 접근했다고 가정하겠습니다.

```http
GET /orders/100 HTTP/1.1
```

해당 페이지는 인증이 필요합니다.

Spring Security는 설정에 따라 요청을 저장하고 사용자에게 로그인을 요구할 수 있습니다.

```text
GET /orders/100
       |
       v
인증되지 않은 사용자
       |
       v
로그인 페이지 이동
       |
       v
로그인 성공
       |
       v
기존 요청 복원
```

여기서 요청 저장은 RequestCache와 관련되어 있습니다.

`ExceptionTranslationFilter`가 인증 시작 과정에서 RequestCache에 요청을 저장할 수 있습니다.

그리고 `RequestCacheAwareFilter`는 저장된 요청을 현재 요청 처리와 연결하는 역할을 수행합니다.

따라서 로그인 성공 후 기존 URL로 리다이렉트하는 전체 기능을 RequestCacheAwareFilter 하나가 단독으로 수행한다고 이해해서는 안 됩니다.

---

### 13. SecurityContextHolderAwareRequestFilter

#### 개념

`SecurityContextHolderAwareRequestFilter`는 Servlet API에서 Spring Security 인증 정보를 활용할 수 있도록 요청 객체를 감싸는 역할을 수행합니다.

예를 들어 Servlet API에서는 다음 메서드를 사용할 수 있습니다.

```java
request.getUserPrincipal();
```

```java
request.isUserInRole("ADMIN");
```

Spring Security에서는 이러한 API가 현재 SecurityContext와 연결되어 동작하도록 지원할 수 있습니다.

예를 들어 다음과 같은 Controller를 작성할 수 있습니다.

```java
@GetMapping("/me")
public String me(
        HttpServletRequest request
) {

    Principal principal =
            request.getUserPrincipal();

    return principal == null
            ? "anonymous"
            : principal.getName();
}
```

이와 같은 Servlet 기반 요청 API가 Spring Security 인증 정보와 연동되는 과정에서 SecurityContextHolderAwareRequestFilter가 사용될 수 있습니다.

---

### 14. AnonymousAuthenticationFilter

#### 개념

`AnonymousAuthenticationFilter`는 인증 정보가 없는 요청에 대해 익명 인증 객체를 설정하는 역할을 수행합니다.

예를 들어 사용자가 로그인하지 않은 상태로 다음 API를 호출했습니다.

```http
GET /public/products HTTP/1.1
```

이 요청에는 별도의 인증 정보가 없을 수 있습니다.

Spring Security는 AnonymousAuthenticationFilter를 통해 익명 사용자에 해당하는 Authentication 객체를 설정할 수 있습니다.

일반적으로 다음과 같은 값이 사용됩니다.

```text
Principal: anonymousUser

Authority: ROLE_ANONYMOUS
```

여기서 중요한 점이 있습니다.

**익명 Authentication 객체가 존재한다는 사실이 일반적인 의미의 인증 완료를 뜻하는 것은 아닙니다.**

Spring Security의 인가 처리에서는 익명 사용자와 실제 인증된 사용자를 구분합니다.

예를 들어 다음 설정을 살펴보겠습니다.

```java
.anyRequest().authenticated()
```

익명 사용자에게 Authentication 객체가 존재하더라도 해당 요청은 일반적으로 인증된 사용자로 인정되지 않습니다.

따라서 `AnonymousAuthenticationFilter`는 사용자를 자동으로 로그인시키는 필터가 아닙니다.

---

### 15. ExceptionTranslationFilter

#### 개념

`ExceptionTranslationFilter`는 Spring Security의 인증 및 인가 과정에서 발생하는 특정 보안 예외를 HTTP 응답 처리로 연결하는 필터입니다.

대표적으로 다음 예외를 처리합니다.

```java
AuthenticationException
```

```java
AccessDeniedException
```

여기서 중요한 점은 모든 Java 예외를 처리하는 필터가 아니라는 것입니다.

Spring Security의 인증 및 접근 제어와 관련된 예외를 처리하기 위한 필터입니다.

#### 인증 실패 처리

인증되지 않은 사용자가 보호된 API에 접근했다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
```

인가 처리에서 인증이 필요한 요청이라고 판단할 수 있습니다.

이때 ExceptionTranslationFilter는 AuthenticationEntryPoint를 통해 인증 시작 절차를 진행하도록 연결할 수 있습니다.

예를 들어 다음과 같은 응답이 발생할 수 있습니다.

```http
HTTP/1.1 401 Unauthorized
```

세션 기반 Form Login 환경에서는 로그인 페이지로 리다이렉트하는 방식도 가능합니다.

#### 인가 실패 처리

반면 인증된 사용자가 관리자 API에 접근했다고 가정하겠습니다.

```http
DELETE /api/admin/users/100 HTTP/1.1
```

하지만 해당 사용자에게 관리자 권한이 없습니다.

이 경우 접근 거부가 발생할 수 있습니다.

ExceptionTranslationFilter는 AccessDeniedHandler를 이용해 응답을 처리할 수 있습니다.

예를 들어 다음과 같습니다.

```http
HTTP/1.1 403 Forbidden
```

다만 실제 상태 코드와 응답 방식은 AuthenticationEntryPoint와 AccessDeniedHandler 설정에 따라 달라집니다.

#### 내부 흐름

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["ExceptionTranslationFilter"]

    B --> C["후속 Filter 실행"]

    C --> D{"보안 예외 발생?"}

    D -->|AuthenticationException| E["AuthenticationEntryPoint"]

    D -->|AccessDeniedException| F["인증 상태 확인"]

    F -->|익명 또는 미인증| E

    F -->|인증됨| G["AccessDeniedHandler"]

    D -->|예외 없음| H["정상 처리"]

    E --> I["인증 시작 또는 401 응답"]

    G --> J["접근 거부 또는 403 응답"]
```

주의할 부분은 ExceptionTranslationFilter의 **뒤쪽에서 발생한 보안 예외를 처리하는 구조**라는 점입니다.

예를 들어 ExceptionTranslationFilter보다 앞에 등록된 사용자 정의 JWTFilter가 예외를 발생시킨다면 해당 예외가 자동으로 ExceptionTranslationFilter에 의해 처리된다고 보장할 수 없습니다.

따라서 JWTFilter에서 발생하는 예외를 어떻게 처리할지도 별도로 설계해야 합니다.

---

### 16. AuthorizationFilter

#### 개념

`AuthorizationFilter`는 HTTP 요청에 대한 접근 권한을 검사하는 필터입니다.

Spring Security에서는 다음과 같이 접근 정책을 작성할 수 있습니다.

```java
http.authorizeHttpRequests(auth -> auth

        .requestMatchers("/public/**")
        .permitAll()

        .requestMatchers("/admin/**")
        .hasRole("ADMIN")

        .anyRequest()
        .authenticated()
);
```

이 설정은 요청 경로에 따라 서로 다른 인가 정책을 적용합니다.

예를 들어 다음과 같습니다.

| 요청 | 필요한 조건 |
|---|---|
| `/public/products` | 모든 사용자 허용 |
| `/admin/users` | 관리자 권한 |
| `/api/orders` | 인증된 사용자 |

AuthorizationFilter는 이러한 인가 정책을 이용해 접근 여부를 결정합니다.

#### AuthorizationManager와의 관계

AuthorizationFilter가 모든 인가 규칙을 직접 구현하는 것은 아닙니다.

실제 인가 판단에는 AuthorizationManager가 사용됩니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["AuthorizationFilter"]

    B --> C["Authentication 조회"]

    C --> D["AuthorizationManager"]

    D --> E{"인가 조건 충족?"}

    E -->|Yes| F["다음 Filter 실행"]

    E -->|No| G["AccessDeniedException"]

    G --> H["ExceptionTranslationFilter"]
```

이 구조에서 인증과 인가는 구분됩니다.

`Authentication`은 현재 사용자의 인증 정보를 표현합니다.

`AuthorizationManager`는 해당 인증 정보를 바탕으로 접근 권한을 판단합니다.

`AuthorizationFilter`는 요청 단위의 인가 과정을 실행합니다.

---

### 주요 보안 필터 전체 비교

지금까지 살펴본 필터들의 역할을 정리하면 다음과 같습니다.

| 필터 | 주요 역할 | 관련 설정 |
|---|---|---|
| DisableEncodeUrlFilter | 세션 ID의 URL Rewriting 방지 | 세션 URL 인코딩 정책 |
| WebAsyncManagerIntegrationFilter | 비동기 처리와 SecurityContext 연동 | Spring MVC 비동기 지원 |
| SecurityContextHolderFilter | SecurityContext 조회 및 관리 | SecurityContextRepository |
| HeaderWriterFilter | 보안 응답 헤더 설정 | `headers()` |
| CorsFilter | CORS 요청 처리 | `cors()` |
| CsrfFilter | CSRF Token 검증 | `csrf()` |
| LogoutFilter | 로그아웃 요청 처리 | `logout()` |
| UsernamePasswordAuthenticationFilter | 사용자 이름·비밀번호 로그인 | `formLogin()` |
| DefaultLoginPageGeneratingFilter | 기본 로그인 페이지 생성 | Form Login 구성 |
| DefaultLogoutPageGeneratingFilter | 기본 로그아웃 페이지 생성 | 로그아웃 페이지 구성 |
| BasicAuthenticationFilter | HTTP Basic 인증 | `httpBasic()` |
| RequestCacheAwareFilter | 저장된 요청 복원 지원 | RequestCache |
| SecurityContextHolderAwareRequestFilter | Servlet 요청 API와 인증 정보 연동 | Servlet API 통합 |
| AnonymousAuthenticationFilter | 익명 인증 객체 제공 | `anonymous()` |
| ExceptionTranslationFilter | 인증·인가 예외 처리 연결 | `exceptionHandling()` |
| AuthorizationFilter | HTTP 요청 인가 처리 | `authorizeHttpRequests()` |

위 표는 Spring Security의 주요 필터와 관련 설정을 정리한 것입니다.

모든 필터가 모든 환경에서 기본적으로 등록되는 것은 아닙니다.

또한 각 설정 메서드는 단순히 필터 하나를 추가하거나 삭제하는 것 이상으로 관련 보안 구성요소에 영향을 줄 수 있습니다.

---

### 예제

### 1. 기본 SecurityFilterChain과 사용자 정의 SecurityFilterChain 비교

이번에는 Spring Security의 기본 보안 설정과 직접 작성한 SecurityFilterChain의 필터 목록을 비교하겠습니다.

#### Spring Boot 기본 보안 설정

먼저 다음 의존성이 포함된 Spring Boot 프로젝트를 준비합니다.

```groovy
dependencies {

    implementation 'org.springframework.boot:spring-boot-starter-web'

    implementation 'org.springframework.boot:spring-boot-starter-security'
}
```

그리고 다음 설정 클래스를 작성합니다.

```java
package com.example.demo.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;

@Configuration
@EnableWebSecurity(debug = true)
public class SecurityConfig {
}
```

여기서는 SecurityFilterChain Bean을 직접 등록하지 않았습니다.

따라서 Spring Boot의 기본 웹 보안 설정이 적용될 수 있습니다.

애플리케이션을 실행한 뒤 요청을 보냅니다.

```bash
curl -i http://localhost:8080/
```

기본 보안 설정에 따라 Form Login과 HTTP Basic 인증 관련 필터가 포함된 구성을 확인할 수 있습니다.

이때 실제 필터 목록은 Spring Boot 및 Spring Security 버전에 따라 달라질 수 있습니다.

---

### 2. 사용자 정의 SecurityFilterChain 등록

이번에는 SecurityFilterChain을 직접 등록하겠습니다.

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;

import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity(debug = true)
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        return http.build();
    }
}
```

이 코드는 HttpSecurity에 별도의 Form Login이나 HTTP Basic 인증을 명시적으로 설정하지 않습니다.

따라서 Spring Boot의 기본 웹 보안 체인을 그대로 사용하는 경우와 내부 필터 구성이 달라질 수 있습니다.

예를 들어 기본 체인에서는 다음 필터들이 포함될 수 있습니다.

```text
UsernamePasswordAuthenticationFilter

DefaultLoginPageGeneratingFilter

BasicAuthenticationFilter
```

하지만 사용자 정의 체인에서 관련 기능을 활성화하지 않았다면 이러한 필터가 포함되지 않을 수 있습니다.

#### 중요한 차이

Spring Boot가 제공하는 기본 SecurityFilterChain과 다음 코드는 동일하지 않습니다.

```java
return http.build();
```

Spring Boot의 기본 웹 보안 설정은 인증 및 인가 관련 구성을 포함할 수 있습니다.

반면 직접 HttpSecurity를 구성할 때는 필요한 보안 정책을 명시적으로 설정해야 합니다.

**`http.build()`만 호출했다고 해서 Spring Boot의 기본 웹 인증·인가 정책이 모두 자동으로 적용되는 것은 아닙니다.**

따라서 위 코드는 필터 구성의 차이를 확인하기 위한 최소 예제이며, 실제 운영 서비스의 보안 설정으로 그대로 사용해서는 안 됩니다.

---

### 3. HttpSecurity를 이용한 필터 활성화 및 비활성화

Spring Security에서는 HttpSecurity를 이용하여 보안 기능을 설정할 수 있습니다.

대표적으로 다음 메서드를 사용할 수 있습니다.

```java
http.cors(...)
```

```java
http.csrf(...)
```

```java
http.formLogin(...)
```

```java
http.httpBasic(...)
```

각 설정에 따라 관련 보안 필터가 추가되거나 제거될 수 있습니다.

---

### CORS 필터 설정

#### 1. CORS 관련 설정 활성화

Spring Security에서 CORS 처리를 활성화하려면 다음과 같이 작성할 수 있습니다.

```java
http.cors(
        Customizer.withDefaults()
);
```

단, CORS 처리가 올바르게 동작하려면 적절한 CORS 정책도 필요합니다.

예를 들어 `CorsConfigurationSource`를 등록할 수 있습니다.

```java
@Bean
public CorsConfigurationSource corsConfigurationSource() {

    CorsConfiguration configuration =
            new CorsConfiguration();

    configuration.setAllowedOrigins(
            List.of("https://app.example.com")
    );

    configuration.setAllowedMethods(
            List.of("GET", "POST", "PUT", "DELETE")
    );

    configuration.setAllowedHeaders(
            List.of("Authorization", "Content-Type")
    );

    configuration.setAllowCredentials(true);

    UrlBasedCorsConfigurationSource source =
            new UrlBasedCorsConfigurationSource();

    source.registerCorsConfiguration(
            "/**",
            configuration
    );

    return source;
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.List;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
```

이 예제는 허용할 Origin과 HTTP Method, Header 등을 지정합니다.

실제 서비스에서는 프론트엔드의 도메인과 인증 정보 전달 방식에 맞춰 정책을 구성해야 합니다.

#### 2. CORS 설정 비활성화

다음과 같이 작성할 수도 있습니다.

```java
http.cors(cors -> cors.disable());
```

이 설정은 Spring Security의 해당 CORS 구성 기능을 비활성화합니다.

하지만 다음과 같이 이해해서는 안 됩니다.

```text
CORS를 비활성화하면
브라우저의 CORS 제한이 사라진다.
```

CORS는 브라우저의 보안 정책과 연결되어 있습니다.

서버에서 CORS 지원을 비활성화했다고 해서 브라우저의 출처 제한이 사라지는 것은 아닙니다.

오히려 필요한 CORS 응답 헤더가 설정되지 않아 브라우저 요청이 실패할 수 있습니다.

따라서 CORS 문제를 해결하기 위해 무조건 `cors.disable()`을 적용하는 것은 적절하지 않습니다.

---

### CSRF 필터 설정

#### 1. CSRF 보호 활성화

Spring Security에서는 일반적인 웹 보안 구성에서 CSRF 보호가 활성화됩니다.

필요하다면 다음과 같이 설정할 수 있습니다.

```java
http.csrf(
        Customizer.withDefaults()
);
```

#### 2. CSRF 보호 비활성화

다음과 같이 작성할 수 있습니다.

```java
http.csrf(csrf -> csrf.disable());
```

이렇게 하면 해당 SecurityFilterChain에서 Spring Security의 CSRF 보호 기능을 비활성화할 수 있습니다.

하지만 모든 API 서버에서 CSRF를 비활성화하는 것이 안전한 것은 아닙니다.

예를 들어 다음 두 인증 구조를 비교해 보겠습니다.

| 인증 방식 | CSRF 고려 사항 |
|---|---|
| Authorization 헤더에 Bearer Token을 명시적으로 추가 | 브라우저의 자동 인증 정보 전송 여부를 기준으로 검토 |
| 세션 쿠키 인증 | CSRF 보호 필요성이 높음 |
| HttpOnly Refresh Token 쿠키 | 토큰 재발급 및 로그아웃 경로의 CSRF 위험 검토 필요 |

JWT를 사용한다는 사실만으로 CSRF 문제가 자동으로 해결되는 것은 아닙니다.

인증 정보의 저장 및 전송 방식에 따라 정책을 결정해야 합니다.

---

### Form Login 필터 설정

#### 1. Form Login 활성화

Form Login을 활성화하려면 다음과 같이 작성할 수 있습니다.

```java
http.formLogin(
        Customizer.withDefaults()
);
```

이 설정은 사용자 이름과 비밀번호 기반 로그인 기능을 활성화합니다.

일반적인 기본 구성에서는 다음 필터들이 관련될 수 있습니다.

```text
UsernamePasswordAuthenticationFilter

DefaultLoginPageGeneratingFilter

DefaultLogoutPageGeneratingFilter
```

다만 각 필터의 실제 등록 여부는 로그인 페이지 및 로그아웃 관련 설정에 따라 달라집니다.

#### 2. Form Login 비활성화

다음과 같이 작성할 수 있습니다.

```java
http.formLogin(form -> form.disable());
```

이 설정을 사용하면 Form Login 관련 보안 구성이 비활성화됩니다.

따라서 UsernamePasswordAuthenticationFilter를 이용한 기본 폼 로그인 처리가 사용되지 않도록 구성할 수 있습니다.

#### 3. 사용자 정의 로그인 페이지 설정

다음과 같이 직접 로그인 페이지를 지정할 수 있습니다.

```java
http.formLogin(form -> form
        .loginPage("/login")
        .permitAll()
);
```

이 경우 기본 로그인 페이지 생성 기능은 필요하지 않을 수 있습니다.

하지만 사용자 정의 로그인 페이지를 설정했다고 해서 사용자 이름·비밀번호 인증 기능까지 자동으로 비활성화되는 것은 아닙니다.

로그인 페이지를 생성하는 기능과 로그인 요청을 처리하는 기능은 서로 다른 책임입니다.

---

### HTTP Basic 필터 설정

#### 1. HTTP Basic 활성화

```java
http.httpBasic(
        Customizer.withDefaults()
);
```

이 설정은 HTTP Basic 인증 기능을 활성화합니다.

관련 구성에 따라 `BasicAuthenticationFilter`가 등록됩니다.

#### 2. HTTP Basic 비활성화

```java
http.httpBasic(basic -> basic.disable());
```

이 설정은 HTTP Basic 인증을 비활성화합니다.

JWT 기반 API 서버에서 HTTP Basic 인증을 사용하지 않는다면 관련 기능을 비활성화할 수 있습니다.

다만 기존 인증 방식을 변경하는 경우 클라이언트가 실제로 어떤 인증 방식에 의존하고 있는지 확인해야 합니다.

---

### 로그아웃 필터 설정

Spring Security는 로그아웃 기능을 제공합니다.

다음과 같이 로그아웃 경로와 관련 처리기를 설정할 수 있습니다.

```java
http.logout(logout -> logout
        .logoutUrl("/logout")
        .logoutSuccessHandler(
                (request, response, authentication) -> {

                    response.setStatus(
                            HttpServletResponse.SC_NO_CONTENT
                    );
                }
        )
);
```

반면 다음과 같이 로그아웃 구성을 비활성화할 수도 있습니다.

```java
http.logout(logout -> logout.disable());
```

따라서 LogoutFilter는 어떠한 경우에도 비활성화할 수 없는 필터라고 이해해서는 안 됩니다.

실제로 어떤 필터가 등록되는지는 HttpSecurity의 구성에 따라 결정됩니다.

---

### 4. 사용자 정의 SecurityFilterChain의 전체 예제

지금까지 살펴본 설정을 하나의 SecurityConfig에 적용해 보겠습니다.

다음 예제에서는 일반적인 세션 기반 Form Login을 사용합니다.

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.Customizer;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;

import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity(debug = true)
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

            .formLogin(
                Customizer.withDefaults()
            )

            .httpBasic(
                Customizer.withDefaults()
            )

            .csrf(
                Customizer.withDefaults()
            )

            .logout(
                Customizer.withDefaults()
            );

        return http.build();
    }
}
```

이 설정에서는 다음과 같은 보안 기능을 사용합니다.

| 설정 | 주요 기능 |
|---|---|
| authorizeHttpRequests | 요청별 인가 |
| formLogin | 폼 로그인 |
| httpBasic | HTTP Basic 인증 |
| csrf | CSRF 보호 |
| logout | 로그아웃 |

따라서 관련 보안 필터들이 SecurityFilterChain에 포함될 수 있습니다.

여기서 `@EnableWebSecurity(debug = true)`는 필터 구조를 확인하기 위한 개발 환경 설정입니다.

운영 환경에서는 디버그 옵션을 제거하거나 비활성화해야 합니다.

---

### 5. SecurityFilterChain에 사용자 정의 필터 등록

Spring Security에서 제공하는 기본 보안 필터 외에도 개발자가 직접 작성한 Filter를 등록할 수 있습니다.

앞서 JWT 기반 인증 시스템을 구현하면서 사용자 정의 JWTFilter를 등록한 경험을 떠올려 볼 수 있습니다.

예를 들어 다음과 같습니다.

```java
http.addFilterBefore(
        jwtAuthenticationFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

이 코드는 사용자 정의 JWT 인증 필터를 특정 기존 필터보다 앞에 등록합니다.

Spring Security에서는 일반적으로 다음 세 가지 메서드를 사용할 수 있습니다.

| 메서드 | 역할 |
|---|---|
| `addFilterBefore()` | 기준 필터보다 앞에 등록 |
| `addFilterAfter()` | 기준 필터보다 뒤에 등록 |
| `addFilterAt()` | 기준 필터와 동일한 등록 위치에 배치 |

각 메서드의 차이를 살펴보겠습니다.

#### addFilterBefore()

```java
http.addFilterBefore(
        customFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

사용자 정의 필터를 UsernamePasswordAuthenticationFilter보다 앞에 등록합니다.

인증 정보를 생성하거나 요청을 사전 검증하는 필터를 배치할 때 활용할 수 있습니다.

#### addFilterAfter()

```java
http.addFilterAfter(
        customFilter,
        AnonymousAuthenticationFilter.class
);
```

사용자 정의 필터를 AnonymousAuthenticationFilter보다 뒤에 등록합니다.

앞선 보안 필터의 처리 결과를 활용하려는 경우 고려할 수 있습니다.

#### addFilterAt()

```java
http.addFilterAt(
        customFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

사용자 정의 필터를 지정한 기준 필터와 동일한 위치에 등록합니다.

여기서 중요한 점이 있습니다.

**`addFilterAt()`은 기존 필터를 반드시 자동으로 교체한다는 의미가 아닙니다.**

동일한 등록 위치에 여러 필터가 존재할 수 있으며, 그 경우 실행 순서를 명확하게 가정해서는 안 됩니다.

따라서 기존 필터를 대체하려는 목적이라면 관련 기능을 비활성화할지, 실제로 어떤 필터들이 등록되는지 함께 확인해야 합니다.

---

### 6. 사용자 정의 Filter 구현 예제

이번에는 실제로 실행 순서를 확인하기 위한 사용자 정의 필터를 구현하겠습니다.

#### CustomLoggingFilter.java

```java
package com.example.demo.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

public class CustomLoggingFilter
        extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        System.out.println(
                "[CustomLoggingFilter] 요청 시작: "
                        + request.getRequestURI()
        );

        try {

            filterChain.doFilter(
                    request,
                    response
            );

        } finally {

            System.out.println(
                    "[CustomLoggingFilter] 요청 종료: "
                            + request.getRequestURI()
            );
        }
    }
}
```

이 필터는 HTTP 요청이 들어오면 요청 시작 로그를 출력합니다.

이후 다음 필터로 처리를 전달합니다.

```java
filterChain.doFilter(request, response);
```

후속 요청 처리가 완료되면 요청 종료 로그를 출력합니다.

#### SecurityConfig에 등록

```java
http.addFilterBefore(
        new CustomLoggingFilter(),
        UsernamePasswordAuthenticationFilter.class
);
```

이 코드는 CustomLoggingFilter를 Spring Security의 보안 필터 체인에 추가합니다.

여기서는 `new CustomLoggingFilter()`로 직접 생성했기 때문에 Servlet Container에 별도 필터 Bean으로 자동 등록되는 문제를 피할 수 있습니다.

#### 실제 요청 실행

```bash
curl -i http://localhost:8080/public/test
```

요청이 해당 SecurityFilterChain에 매칭되고 CustomLoggingFilter까지 실행되면 다음과 같은 로그를 확인할 수 있습니다.

```text
[CustomLoggingFilter] 요청 시작: /public/test

[CustomLoggingFilter] 요청 종료: /public/test
```

이 예제는 사용자 정의 필터가 Spring Security 내부에서 실행되는 위치를 이해하기 위한 것입니다.

실제 운영 환경에서는 표준 로깅 프레임워크를 사용하는 것이 좋습니다.

---

### 구조

### 1. SecurityFilterChain의 실제 동작 구조

지금까지 살펴본 내용을 바탕으로 전체 요청 처리 구조를 정리해 보겠습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["DelegatingFilterProxy"]

    B --> C["FilterChainProxy"]

    C --> D["SecurityFilterChain 선택"]

    D --> E["SecurityContextHolderFilter"]

    E --> F["HeaderWriterFilter"]

    F --> G["CsrfFilter"]

    G --> H["LogoutFilter"]

    H --> I["Authentication Filter"]

    I --> J["AnonymousAuthenticationFilter"]

    J --> K["ExceptionTranslationFilter"]

    K --> L["AuthorizationFilter"]

    L --> M["DispatcherServlet"]

    M --> N["Controller"]
```

이 구조는 주요 필터들의 관계를 단순화한 예시입니다.

실제 필터 목록과 실행 순서는 보안 설정에 따라 달라질 수 있습니다.

특히 인증 관련 필터는 Form Login, HTTP Basic, JWT 등 활성화한 인증 방식에 따라 달라집니다.

#### 핵심 동작 원리

먼저 FilterChainProxy가 SecurityFilterChain을 선택합니다.

그다음 선택된 체인에 포함된 필터들을 실행합니다.

각 필터는 자신의 책임을 수행합니다.

필요하다면 Spring Security의 다른 컴포넌트에 작업을 위임합니다.

예를 들어 로그인 요청에서는 다음과 같은 흐름이 발생할 수 있습니다.

```text
UsernamePasswordAuthenticationFilter
            |
            v
AuthenticationManager
            |
            v
AuthenticationProvider
            |
            v
UserDetailsService
            |
            v
사용자 인증 결과
            |
            v
Authentication 객체
```

여기서 중요한 점은 **인증 필터가 인증 관련 모든 로직을 직접 수행하지 않는다는 것**입니다.

보안 필터는 요청 처리의 진입점이 되고, 실제 세부 작업은 다른 Spring Security 컴포넌트와 협력하여 처리합니다.

---

### 2. 로그인 요청이 처리되는 과정

Form Login 환경을 기준으로 다음 요청이 들어왔다고 가정하겠습니다.

```http
POST /login HTTP/1.1
Content-Type: application/x-www-form-urlencoded

username=user01&password=<PASSWORD>
```

요청은 Spring Security 필터 체인에 도달합니다.

UsernamePasswordAuthenticationFilter가 해당 로그인 요청을 처리합니다.

이후 AuthenticationManager에 인증을 요청합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant F as SecurityFilterChain
    participant L as UsernamePasswordAuthenticationFilter
    participant M as AuthenticationManager
    participant P as AuthenticationProvider
    participant U as UserDetailsService

    C->>F: POST /login

    F->>L: 로그인 요청 전달

    L->>L: 사용자 이름 및 비밀번호 추출

    L->>M: authenticate()

    M->>P: 인증 요청 위임

    P->>U: 사용자 조회

    U-->>P: UserDetails 반환

    P->>P: 비밀번호 및 계정 상태 검증

    P-->>M: Authentication 반환

    M-->>L: 인증 성공

    L-->>C: 로그인 성공 처리
```

여기서 필터의 역할은 인증 요청을 시작하고 결과에 따라 후속 처리를 수행하는 것입니다.

실제 사용자 조회와 비밀번호 검증은 AuthenticationProvider 등의 구성요소가 담당합니다.

이러한 책임 분리가 Spring Security 내부 아키텍처의 중요한 특징입니다.

---

### 3. 인가 요청이 처리되는 과정

이번에는 이미 인증된 사용자가 다음 API를 호출했다고 가정하겠습니다.

```http
GET /admin/users HTTP/1.1
```

해당 요청은 관리자 권한이 필요합니다.

Spring Security에서는 다음과 같이 설정할 수 있습니다.

```java
http.authorizeHttpRequests(auth -> auth
        .requestMatchers("/admin/**")
        .hasRole("ADMIN")

        .anyRequest()
        .authenticated()
);
```

이후 AuthorizationFilter에서 접근 권한을 검사합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant F as SecurityFilterChain
    participant A as AuthorizationFilter
    participant M as AuthorizationManager
    participant H as ExceptionTranslationFilter
    participant R as Controller

    C->>F: GET /admin/users

    F->>A: 인가 처리

    A->>M: 접근 권한 판단 요청

    M-->>A: 허용 또는 거부

    alt 접근 허용
        A->>R: 요청 전달
        R-->>C: 정상 응답
    else 접근 거부
        A-->>H: 접근 거부 예외
        H-->>C: 인증 또는 인가 오류 처리
    end
```

여기서도 AuthorizationFilter가 모든 인가 정책을 직접 구현하는 것은 아닙니다.

실제 접근 판단은 AuthorizationManager가 수행합니다.

이처럼 Spring Security는 각 필터를 내부 컴포넌트와 연결하는 구조로 설계되어 있습니다.

---

### 실무에서의 활용

### 1. SecurityFilterChain에 필터가 존재하는지 먼저 확인한다

사용자 정의 JWTFilter를 구현했다고 가정하겠습니다.

하지만 실제 API 요청에서 해당 필터가 실행되지 않습니다.

이 경우 필터 내부 코드부터 수정하기보다 먼저 다음 항목을 확인하는 것이 좋습니다.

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
JWTFilter 등록 여부 확인
```

만약 JWTFilter가 선택된 SecurityFilterChain에 없다면 필터 내부 로직과 관계없이 실행되지 않습니다.

따라서 먼저 체인 등록 여부를 확인해야 합니다.

---

### 2. 필터가 등록되어 있어도 특정 요청에서 작업하지 않을 수 있다

예를 들어 LogoutFilter가 등록되어 있다고 가정하겠습니다.

하지만 사용자가 일반 API를 호출하면 로그아웃 작업이 수행되지 않을 수 있습니다.

반면 로그아웃 경로로 요청하면 해당 작업이 실행됩니다.

```text
GET /api/users
       |
       v
LogoutFilter
       |
       v
로그아웃 대상 아님
       |
       v
다음 필터
```

```text
POST /logout
       |
       v
LogoutFilter
       |
       v
로그아웃 대상
       |
       v
로그아웃 처리
```

따라서 디버깅할 때는 필터가 등록되었는지, 실행되었는지, 실제 작업을 수행했는지 구분해야 합니다.

---

### 3. 필터 실행 순서는 인증 및 인가 결과에 영향을 준다

JWT 인증 필터는 일반적으로 AuthorizationFilter보다 먼저 인증 정보를 준비해야 합니다.

예를 들어 다음과 같은 구조입니다.

```text
JWTFilter
    |
    v
JWT 검증
    |
    v
Authentication 생성
    |
    v
SecurityContext 등록
    |
    v
AuthorizationFilter
```

이 순서가 올바르지 않으면 인가 처리 시점에 인증 정보가 준비되지 않을 수 있습니다.

따라서 사용자 정의 필터를 등록할 때는 기준이 되는 필터의 위치를 고려해야 합니다.

---

### 4. 필터 순서와 예외 처리 범위를 함께 고려한다

JWTFilter에서 JWT 검증 실패 예외가 발생한다고 가정하겠습니다.

```java
throw new JwtException(
        "Invalid JWT"
);
```

이 예외가 자동으로 Spring Security의 ExceptionTranslationFilter에서 처리된다고 생각하면 안 됩니다.

ExceptionTranslationFilter는 후속 필터에서 발생하는 특정 Spring Security 인증·인가 예외를 처리하는 구조입니다.

또한 `JwtException`은 Spring Security의 `AuthenticationException`과 동일한 타입이 아닙니다.

따라서 JWTFilter의 예외를 어떻게 처리할 것인지 명확하게 설계해야 합니다.

예를 들어 JWT 인증 실패를 Spring Security의 인증 실패 처리 구조와 연결하거나, 사용자 정의 인증 필터에서 적절한 오류 응답을 생성할 수 있습니다.

---

### 5. CORS 오류를 해결하기 위해 무조건 CORS를 비활성화하지 않는다

브라우저에서 CORS 오류가 발생했을 때 다음과 같이 설정하는 경우가 있습니다.

```java
http.cors(cors -> cors.disable());
```

하지만 이 방식은 CORS 문제를 해결하는 일반적인 방법이 아닙니다.

CORS 문제가 발생했다면 먼저 다음 항목을 확인해야 합니다.

| 확인 항목 | 설명 |
|---|---|
| Origin | 요청 출처가 허용되어 있는가? |
| HTTP Method | 요청 메서드가 허용되어 있는가? |
| Request Header | 필요한 헤더가 허용되어 있는가? |
| Credentials | 쿠키 등 인증 정보를 허용하는가? |
| OPTIONS | Preflight 요청이 정상 처리되는가? |

특히 Spring Security를 사용하는 경우 인증 필터보다 앞에서 CORS 요청을 처리할 수 있도록 구성하는 것이 중요합니다.

---

### 6. CSRF를 비활성화할 때는 인증 정보 전달 방식을 확인한다

Spring Security에서 다음 설정은 자주 사용됩니다.

```java
http.csrf(csrf -> csrf.disable());
```

하지만 CSRF를 비활성화하기 전에 서비스가 어떤 방식으로 인증 정보를 전달하는지 확인해야 합니다.

세션 쿠키를 사용하는 웹서비스와 Authorization 헤더에 Bearer Token을 사용하는 API 서버는 보안 특성이 다릅니다.

또한 JWT를 사용하더라도 Refresh Token이 쿠키에 저장되어 있다면 해당 쿠키를 사용하는 인증 갱신 요청은 CSRF 위험을 고려해야 합니다.

따라서 기술 스택의 이름만으로 CSRF 보호 여부를 결정하지 않는 것이 중요합니다.

---

### 7. 기본 로그인 페이지 생성 기능과 로그인 인증 기능을 구분한다

Spring Security에서는 Form Login을 활성화할 때 기본 로그인 페이지 생성 기능이 함께 제공될 수 있습니다.

하지만 두 기능은 서로 다른 책임입니다.

```text
DefaultLoginPageGeneratingFilter

→ 로그인 화면 생성
```

```text
UsernamePasswordAuthenticationFilter

→ 로그인 인증 요청 처리
```

따라서 사용자 정의 로그인 페이지를 적용했다고 해서 로그인 인증 필터까지 자동으로 제거되는 것은 아닙니다.

반대로 Form Login을 비활성화하면 관련 인증 처리 자체가 사용되지 않도록 구성할 수 있습니다.

이 차이를 이해하면 사용자 정의 로그인 화면을 구현할 때 발생하는 문제를 줄일 수 있습니다.

---

### 8. SecurityContextHolderFilter와 세션 생성을 혼동하지 않는다

SecurityContextHolderFilter는 현재 요청에서 사용할 SecurityContext를 관리하는 역할을 수행합니다.

하지만 해당 필터가 존재한다는 이유만으로 HTTP 세션이 반드시 생성되는 것은 아닙니다.

예를 들어 JWT 기반 인증에서는 다음과 같이 설정할 수 있습니다.

```java
http.sessionManagement(session -> session
        .sessionCreationPolicy(
                SessionCreationPolicy.STATELESS
        )
);
```

이 설정은 Spring Security가 인증 상태 유지를 위해 HTTP 세션을 사용하지 않도록 구성하는 데 활용됩니다.

따라서 다음 두 가지는 서로 다른 개념입니다.

```text
SecurityContext 사용
```

```text
HTTP Session 사용
```

JWT 인증에서도 SecurityContext는 사용할 수 있습니다.

하지만 매 요청마다 JWT를 검증하고 새로운 Authentication 객체를 생성하도록 구성할 수 있습니다.

---

### 9. 사용자 정의 필터의 중복 등록을 방지한다

Spring Boot에서는 Filter Bean을 Servlet Container에 자동 등록할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Component
public class CustomJwtFilter
        extends OncePerRequestFilter {

    // ...
}
```

그런데 같은 필터를 Spring SecurityFilterChain에도 직접 등록하면 예상하지 못한 중복 등록이 발생할 수 있습니다.

```java
http.addFilterBefore(
        customJwtFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

따라서 다음 두 가지를 구분해야 합니다.

```text
Servlet Container Filter 등록
```

```text
Spring SecurityFilterChain 등록
```

사용자 정의 인증 필터를 Spring Security 내부에서만 실행하려면 Servlet Container의 자동 등록 여부를 확인해야 합니다.

필요하다면 FilterRegistrationBean을 이용하여 Servlet Container 등록을 비활성화할 수 있습니다.

```java
@Bean
public FilterRegistrationBean<CustomJwtFilter> jwtFilterRegistration(
        CustomJwtFilter filter
) {

    FilterRegistrationBean<CustomJwtFilter> registration =
            new FilterRegistrationBean<>(filter);

    registration.setEnabled(false);

    return registration;
}
```

이렇게 하면 해당 Filter Bean의 Servlet Container 자동 등록을 막고 Spring SecurityFilterChain에서만 사용하도록 구성할 수 있습니다.

단, SecurityFilterChain 등록은 별도로 유지해야 합니다.

---

### 10. 보안 설정을 변경한 뒤 실제 필터 목록을 비교한다

예를 들어 다음 설정을 적용했다고 가정하겠습니다.

```java
http.formLogin(form -> form.disable());
```

이후 다음 필터가 제거되었는지 확인할 수 있습니다.

```text
UsernamePasswordAuthenticationFilter
```

또는 다음 설정을 적용합니다.

```java
http.httpBasic(basic -> basic.disable());
```

이후 다음 필터가 포함되어 있는지 확인합니다.

```text
BasicAuthenticationFilter
```

이처럼 보안 설정 변경 전후의 필터 목록을 비교하면 실제로 어떤 기능이 활성화되었는지 확인할 수 있습니다.

설정 코드만 보고 예상하는 것보다 실제 결과를 검증하는 방법입니다.

---

### 11. DEBUG와 TRACE 로그를 함께 활용한다

`@EnableWebSecurity(debug = true)` 외에도 Spring Security의 로깅 설정을 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```yaml
logging:
  level:
    org.springframework.security: DEBUG
```

더 상세한 정보를 확인하려면 다음과 같이 설정할 수 있습니다.

```yaml
logging:
  level:
    org.springframework.security: TRACE
```

두 설정의 활용 목적은 다음과 같습니다.

| 설정 | 주요 활용 |
|---|---|
| DEBUG | 보안 필터 구성 및 주요 인증·인가 흐름 확인 |
| TRACE | 상세한 보안 처리 과정 분석 |
| `@EnableWebSecurity(debug = true)` | 요청과 필터 체인 구조에 대한 추가 디버깅 |

이 세 가지는 완전히 동일한 기능이 아닙니다.

실제 출력되는 정보도 다를 수 있습니다.

따라서 상황에 따라 적절한 방법을 선택하는 것이 좋습니다.

특히 운영 환경에서는 로그에 민감한 인증 정보가 남지 않도록 관리해야 합니다.

---

### 12. HttpSecurity 설정은 필터 하나만 변경하는 작업이 아닐 수 있다

예를 들어 다음 설정을 살펴보겠습니다.

```java
http.formLogin(
        Customizer.withDefaults()
);
```

이 설정은 단순히 UsernamePasswordAuthenticationFilter 객체 하나를 추가하는 것 이상의 작업을 수행할 수 있습니다.

로그인 처리 URL, 인증 성공 및 실패 처리, 기본 로그인 페이지 제공 등의 구성과 연결될 수 있기 때문입니다.

마찬가지로 다음 설정도 관련 구성요소에 영향을 줄 수 있습니다.

```java
http.logout(
        Customizer.withDefaults()
);
```

따라서 HttpSecurity의 설정 메서드를 단순히 필터를 하나 추가하거나 제거하는 명령으로만 이해해서는 안 됩니다.

보안 기능 전체를 구성하는 설정으로 이해해야 합니다.

---

### 13. Spring Security 내부 필터를 모두 직접 구현할 필요는 없다

Spring Security는 이미 다양한 보안 필터를 제공합니다.

따라서 인증과 인가 기능을 구현할 때 모든 필터를 직접 작성할 필요는 없습니다.

예를 들어 다음과 같은 선택이 가능합니다.

| 요구사항 | 고려할 방법 |
|---|---|
| 사용자 이름·비밀번호 로그인 | Form Login 또는 사용자 정의 Authentication Filter |
| HTTP Basic 인증 | `httpBasic()` |
| OAuth2 JWT 검증 | OAuth2 Resource Server |
| 로그아웃 확장 | LogoutHandler |
| 요청별 접근 권한 | AuthorizationManager |
| 사용자 정의 인증 처리 | AuthenticationProvider 또는 Custom Filter |

특히 JWT 기반 API 서버에서는 직접 JWTFilter를 구현할 수도 있지만, 표준적인 JWT Bearer 인증 요구사항이라면 Spring Security가 제공하는 OAuth2 Resource Server 기능도 고려할 수 있습니다.

중요한 것은 기존 프레임워크의 확장 지점을 이해하고 필요한 부분만 커스터마이징하는 것입니다.

---

### 14. 실제 운영 환경에서는 보안 필터 구성을 변경할 때 회귀 테스트가 필요하다

예를 들어 기존 설정에서는 CSRF 보호가 활성화되어 있었다고 가정하겠습니다.

그런데 새로운 인증 방식을 적용하면서 다음 설정을 추가했습니다.

```java
http.csrf(csrf -> csrf.disable());
```

이 설정은 해당 SecurityFilterChain의 CSRF 보호를 비활성화할 수 있습니다.

따라서 기존 웹 요청의 보안 특성이 변경될 수 있습니다.

마찬가지로 Form Login이나 HTTP Basic을 비활성화하면 기존 클라이언트의 인증 방식이 더 이상 동작하지 않을 수 있습니다.

따라서 다음 항목을 테스트해야 합니다.

| 테스트 항목 | 확인 내용 |
|---|---|
| 로그인 | 기존 로그인 방식이 정상 동작하는가? |
| 로그아웃 | 인증 상태가 정상적으로 정리되는가? |
| 공개 API | 불필요한 인증 없이 접근 가능한가? |
| 보호된 API | 미인증 요청이 거부되는가? |
| 관리자 API | 권한 없는 요청이 거부되는가? |
| CORS | 다른 Origin에서 요청이 정상 처리되는가? |
| CSRF | 보호가 필요한 요청에서 검증이 이루어지는가? |
| 사용자 정의 필터 | 예상한 위치에서 실행되는가? |

필터 하나의 추가 또는 제거가 다른 보안 기능에도 영향을 줄 수 있다는 점을 고려해야 합니다.

---

### 15. 필터 목록을 기준으로 문제를 분석하는 습관이 중요하다

Spring Security 관련 장애를 분석할 때 다음과 같은 질문을 순서대로 확인할 수 있습니다.

```text
요청이 Spring Security에 도달했는가?
                |
                v
어떤 SecurityFilterChain이 선택되었는가?
                |
                v
해당 체인에 어떤 필터들이 등록되어 있는가?
                |
                v
문제와 관련된 필터가 실행되었는가?
                |
                v
필터가 어떤 컴포넌트에 처리를 위임했는가?
                |
                v
어느 단계에서 요청이 거부되었는가?
```

이러한 방식은 설정을 무작정 변경하는 것보다 문제의 원인을 명확하게 찾는 데 도움이 됩니다.

예를 들어 HTTP 403이 반환되었다고 해서 반드시 AuthorizationFilter에서 문제가 발생했다고 단정할 수는 없습니다.

CSRF Token 검증 실패로 인해 CsrfFilter에서 요청이 거부되었을 수도 있습니다.

따라서 상태 코드뿐 아니라 실제로 요청을 처리한 필터와 로그를 확인해야 합니다.

---

### 테스트 시나리오

이번에는 SecurityFilterChain의 구성이 변경되는 과정을 확인하기 위한 테스트 항목을 정리하겠습니다.

| 번호 | 테스트 상황 | 확인할 결과 |
|---|---|---|
| 1 | 기본 Spring Security 구성 | 기본 보안 필터 목록 확인 |
| 2 | `@EnableWebSecurity(debug = true)` | 디버그 정보 출력 |
| 3 | `http.build()`만 호출 | 기본 자동 설정과 필터 목록 비교 |
| 4 | `formLogin()` 활성화 | 폼 로그인 관련 필터 확인 |
| 5 | `formLogin()` 비활성화 | 기본 폼 로그인 처리 제거 여부 확인 |
| 6 | `httpBasic()` 활성화 | BasicAuthenticationFilter 확인 |
| 7 | `httpBasic()` 비활성화 | HTTP Basic 관련 필터 제거 확인 |
| 8 | `csrf()` 비활성화 | CsrfFilter 제거 여부 확인 |
| 9 | `cors()` 설정 | CORS 관련 필터 등록 확인 |
| 10 | `logout()` 설정 | LogoutFilter 구성 확인 |
| 11 | 사용자 정의 필터 등록 | 필터 목록에 추가되었는지 확인 |
| 12 | `addFilterBefore()` 사용 | 기준 필터보다 앞에서 실행되는지 확인 |
| 13 | `addFilterAfter()` 사용 | 기준 필터보다 뒤에서 실행되는지 확인 |
| 14 | `addFilterAt()` 사용 | 동일 위치의 필터 구성 확인 |
| 15 | 익명 사용자 요청 | AnonymousAuthenticationFilter 동작 확인 |
| 16 | 인증되지 않은 보호 API 요청 | 인증 실패 처리 확인 |
| 17 | 권한 없는 사용자 요청 | 인가 실패 처리 확인 |
| 18 | CSRF Token 없는 변경 요청 | CSRF 정책에 따른 결과 확인 |
| 19 | 사용자 정의 JWTFilter 예외 | 예외 처리 경로 확인 |
| 20 | 필터 Bean 중복 등록 | Servlet 등록과 Security 등록 구분 |

이러한 테스트를 수행하면 HttpSecurity 설정이 실제 보안 필터 구성에 어떤 영향을 주는지 확인할 수 있습니다.

---

### 정리

Spring Security는 Servlet Filter 기반으로 인증, 인가, 로그아웃, CSRF 방어 등 다양한 보안 기능을 제공합니다.

앞서 DelegatingFilterProxy와 FilterChainProxy가 어떻게 연결되는지 살펴보았습니다.

이번에는 FilterChainProxy가 선택한 SecurityFilterChain 내부에 어떤 필터들이 존재하는지 알아보았습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["DelegatingFilterProxy"]

    B --> C["FilterChainProxy"]

    C --> D["SecurityFilterChain 선택"]

    D --> E["Security Filters"]

    E --> F["인증 관련 처리"]

    E --> G["인가 관련 처리"]

    E --> H["보안 취약점 대응"]

    E --> I["로그아웃 처리"]

    F --> J["후속 Servlet 처리"]
    G --> J
    H --> J
    I --> J

    J --> K["DispatcherServlet"]

    K --> L["Controller"]
```

SecurityFilterChain에는 여러 보안 필터가 포함됩니다.

각 필터는 자신의 책임을 수행합니다.

예를 들어 다음과 같습니다.

```text
SecurityContextHolderFilter

→ 인증 정보 조회 및 관리
```

```text
CsrfFilter

→ CSRF 보호
```

```text
LogoutFilter

→ 로그아웃 처리
```

```text
UsernamePasswordAuthenticationFilter

→ 사용자 이름·비밀번호 기반 로그인
```

```text
BasicAuthenticationFilter

→ HTTP Basic 인증
```

```text
AnonymousAuthenticationFilter

→ 익명 인증 정보 제공
```

```text
ExceptionTranslationFilter

→ 인증·인가 예외 처리
```

```text
AuthorizationFilter

→ 요청 접근 권한 검사
```

이러한 필터들은 모두 고정된 상태로 존재하는 것이 아닙니다.

HttpSecurity 설정에 따라 활성화되거나 비활성화될 수 있습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
http.formLogin(
        Customizer.withDefaults()
);
```

```java
http.httpBasic(
        Customizer.withDefaults()
);
```

```java
http.csrf(
        csrf -> csrf.disable()
);
```

또한 개발자가 직접 작성한 필터를 등록할 수도 있습니다.

```java
http.addFilterBefore(
        customFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

이때 중요한 것은 필터의 등록 위치입니다.

인증 정보를 생성하는 필터가 인가 처리보다 나중에 실행되면 정상적인 인증 흐름이 이루어지지 않을 수 있습니다.

따라서 Spring Security의 필터 순서를 이해하고 적절한 위치에 사용자 정의 필터를 등록해야 합니다.

또한 SecurityFilterChain에 필터가 등록되었다는 사실과 해당 필터가 실제 작업을 수행했다는 사실은 다릅니다.

필터는 HTTP 요청을 확인한 뒤 자신의 처리 대상이 아니라면 다음 필터로 전달할 수 있습니다.

반대로 인증 실패나 로그아웃 처리 등의 상황에서는 후속 필터 실행을 종료할 수도 있습니다.

마지막으로 실제 SecurityFilterChain에 어떤 필터가 등록되었는지는 다음 설정을 통해 확인할 수 있습니다.

```java
@EnableWebSecurity(debug = true)
```

해당 설정은 개발 환경에서 Spring Security의 보안 필터 구조를 분석하는 데 활용할 수 있습니다.

또한 `FilterChainProxy`의 `filterChains`와 각 SecurityFilterChain의 `filters` 목록을 확인하면 실제 등록 구조를 더욱 정확하게 분석할 수 있습니다.

결국 Spring Security의 내부 구조를 이해할 때 중요한 것은 다음 세 가지입니다.

**첫째, FilterChainProxy가 요청에 적합한 SecurityFilterChain을 선택한다는 것입니다.**

**둘째, SecurityFilterChain은 여러 보안 필터를 포함하고 각 필터가 서로 다른 책임을 수행한다는 것입니다.**

**셋째, 각 보안 필터는 Spring Security의 다른 컴포넌트와 협력하여 실제 인증 및 인가 작업을 수행한다는 것입니다.**

이 구조를 이해하면 JWT 인증 필터를 추가하거나 기존 로그인 방식을 변경하거나 인증 관련 장애를 해결할 때 더욱 체계적으로 접근할 수 있습니다.

#### 한 줄 요약

**Spring Security의 SecurityFilterChain은 인증·인가·로그아웃·CSRF 등 서로 다른 책임을 가진 보안 필터들의 집합이며, `HttpSecurity`를 통해 필터 구성을 변경하거나 사용자 정의 필터를 추가할 수 있다. 실제 구성은 `@EnableWebSecurity(debug = true)`와 FilterChainProxy 디버깅을 통해 확인할 수 있다.**
