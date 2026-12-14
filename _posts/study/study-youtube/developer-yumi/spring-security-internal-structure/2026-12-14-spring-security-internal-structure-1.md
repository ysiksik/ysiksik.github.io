---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 1. 시리즈 목표  
date: '2026-12-14 00:00:04 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 1. 시리즈 목표
[https://youtu.be/ovXZrpZ2X7U?si=37MCwO4F5ELQZdM7](https://youtu.be/ovXZrpZ2X7U?si=37MCwO4F5ELQZdM7)

# 스프링 시큐리티 내부 구조 - 1. 시리즈 목표
{:toc}

---



### Spring Security 내부 구조 - 아키텍처와 내부 동작 원리를 이해해야 하는 이유

Spring Security는 Spring 기반 애플리케이션에서 인증(Authentication), 인가(Authorization), 보안 취약점 대응 등의 기능을 제공하는 보안 프레임워크입니다.

Spring Boot 애플리케이션에 Spring Security 의존성을 추가하면 다양한 보안 기능을 비교적 쉽게 적용할 수 있습니다.

예를 들어 특정 API에 로그인한 사용자만 접근하도록 제한할 수 있습니다.

```java
.authorizeHttpRequests(auth -> auth
    .requestMatchers("/public/**").permitAll()
    .anyRequest().authenticated()
)
```

또는 로그인 인증 방식을 설정할 수도 있습니다.

```java
.formLogin(Customizer.withDefaults())
```

JWT 기반 인증을 구현한다면 사용자 정의 필터를 등록할 수도 있습니다.

```java
.addFilterBefore(
    jwtAuthenticationFilter,
    UsernamePasswordAuthenticationFilter.class
)
```

이처럼 Spring Security는 간단한 설정만으로 다양한 인증 및 인가 기능을 구성할 수 있습니다.

하지만 실제로 Spring Security가 내부에서 어떻게 동작하는지 이해하지 못한 상태로 설정만 변경하면 여러 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

- 로그인 요청을 보냈지만 사용자 정의 로그인 필터가 실행되지 않는 경우
- JWTFilter를 등록했는데 특정 요청에서 실행되지 않는 경우
- `permitAll()`로 설정했지만 요청이 JWTFilter에서 거부되는 경우
- 인증은 성공했지만 Controller에서 인증 정보를 조회하지 못하는 경우
- 사용자가 로그인했는데 계속해서 HTTP 401 응답을 받는 경우
- 여러 SecurityFilterChain을 구성했지만 예상과 다른 체인이 선택되는 경우
- 사용자 정의 필터를 추가했는데 동일한 필터가 여러 번 실행되는 경우

이러한 문제를 해결하려면 설정 메서드의 사용법을 아는 것만으로는 부족합니다.

**Spring Security가 HTTP 요청을 어떤 구조로 처리하고, 각 필터가 어떤 순서로 실행되며, 인증과 인가가 어떤 객체를 통해 연결되는지 이해해야 합니다.**

Spring Security는 단일 클래스가 모든 보안 처리를 수행하는 구조가 아닙니다.

여러 보안 컴포넌트가 서로 연결되어 하나의 인증 및 인가 시스템을 구성합니다.

따라서 Spring Security의 동작 원리를 이해하려면 먼저 전체 아키텍처를 파악하고, 이후 각 구성요소의 책임과 실행 흐름을 살펴보는 접근이 필요합니다.

---

### 개념

#### 1. Spring Security의 핵심 역할

Spring Security는 다양한 보안 기능을 제공하지만 가장 기본적인 개념은 인증과 인가입니다.

**인증(Authentication)**은 요청을 보낸 사용자가 누구인지 확인하는 과정입니다.

**인가(Authorization)**는 인증된 사용자가 특정 기능이나 리소스에 접근할 수 있는지 확인하는 과정입니다.

예를 들어 다음과 같은 API가 있다고 가정하겠습니다.

```http
GET /api/users/me
```

해당 API는 로그인한 사용자만 접근할 수 있습니다.

서버는 먼저 요청자가 누구인지 확인해야 합니다.

이 과정이 인증입니다.

이후 다음 API를 호출한다고 가정하겠습니다.

```http
DELETE /api/admin/users/100
```

해당 API는 관리자 권한을 가진 사용자만 접근할 수 있습니다.

서버는 인증된 사용자에게 관리자 권한이 있는지 확인해야 합니다.

이 과정이 인가입니다.

두 개념을 비교하면 다음과 같습니다.

| 구분 | 인증(Authentication) | 인가(Authorization) |
|---|---|---|
| 목적 | 사용자 신원 확인 | 리소스 접근 권한 확인 |
| 핵심 질문 | 누구인가? | 접근할 수 있는가? |
| 입력 정보 | 비밀번호, 세션, JWT 등 | 인증 정보, 권한, 접근 정책 |
| 주요 결과 | 인증된 사용자 정보 | 접근 허용 또는 거부 |
| 대표적인 구성요소 | AuthenticationManager | AuthorizationManager |
| 관련 필터 | 인증 방식에 따른 Authentication Filter | AuthorizationFilter |

일반적인 처리 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["Spring Security"]

    B --> C["인증 처리"]

    C --> D{"인증 성공?"}

    D -->|No| E["인증 실패 처리"]

    D -->|Yes| F["인가 처리"]

    F --> G{"접근 권한 존재?"}

    G -->|No| H["접근 거부"]

    G -->|Yes| I["Controller 실행"]
```

다만 모든 요청에서 반드시 새로운 인증 절차를 수행하는 것은 아닙니다.

이미 세션에 인증 정보가 저장되어 있거나, JWT를 이용하여 요청 단위로 인증 정보를 구성할 수도 있습니다.

또한 공개 API에서는 익명 사용자도 접근하도록 설정할 수 있습니다.

핵심은 Spring Security가 요청의 인증 상태와 접근 정책을 이용하여 최종 접근 여부를 결정한다는 것입니다.

#### 2. Spring Security는 Filter 기반으로 동작한다

Spring Security의 Servlet 기반 보안 처리를 이해하려면 먼저 Servlet Filter를 이해해야 합니다.

Servlet Filter는 HTTP 요청이 Servlet에 도달하기 전에 요청을 가로채거나 가공할 수 있는 구성요소입니다.

Spring MVC 애플리케이션에서는 일반적으로 `DispatcherServlet`이 요청을 받아 Controller로 전달합니다.

하지만 요청이 DispatcherServlet에 도달하기 전에 여러 Filter가 실행될 수 있습니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["Filter 1"]

    C --> D["Filter 2"]

    D --> E["Filter 3"]

    E --> F["DispatcherServlet"]

    F --> G["Controller"]
```

각 Filter는 다음과 같은 작업을 수행할 수 있습니다.

- 요청 정보 검사
- 요청 및 응답 정보 가공
- 인증 정보 확인
- 요청 차단
- 다음 Filter 실행
- 후속 처리 이후 응답 가공

Spring Security 역시 이러한 Servlet Filter 구조를 활용합니다.

따라서 Spring Security는 Controller에서만 동작하는 보안 기능이 아닙니다.

대부분의 웹 요청 보안 처리는 Controller가 실행되기 전의 Filter 계층에서 이루어집니다.

---

### 왜 내부 구조를 이해해야 하는가?

#### 1. 설정 코드와 실제 실행 구조가 다르기 때문

Spring Security에서는 다음과 같은 설정을 자주 사용합니다.

```java
http.authorizeHttpRequests(auth -> auth
    .anyRequest().authenticated()
);
```

이 코드를 보면 모든 요청에 인증이 필요하도록 설정한다는 사실을 알 수 있습니다.

하지만 다음 질문에는 쉽게 답하기 어려울 수 있습니다.

- 이 설정을 실제로 실행하는 클래스는 무엇인가?
- 인증 여부는 어디에 저장되는가?
- 사용자 권한은 어떤 객체에서 조회하는가?
- 인증되지 않은 요청은 어느 컴포넌트에서 처리하는가?
- HTTP 401과 HTTP 403 응답은 어떤 과정을 통해 결정되는가?

이러한 질문에 답하려면 Spring Security 내부 구조를 이해해야 합니다.

설정 코드는 개발자가 정의한 보안 정책을 표현합니다.

실제로 요청을 검사하고 처리하는 작업은 Spring Security 내부의 여러 구성요소가 수행합니다.

#### 2. 사용자 정의 필터의 실행 위치가 중요하기 때문

JWT 인증을 구현한다고 가정하겠습니다.

사용자 정의 JWTFilter를 만들고 다음과 같이 등록할 수 있습니다.

```java
http.addFilterBefore(
    jwtAuthenticationFilter,
    UsernamePasswordAuthenticationFilter.class
);
```

여기서 `addFilterBefore()`는 특정 필터를 기준으로 사용자 정의 필터의 실행 위치를 지정합니다.

그렇다면 왜 필터의 위치를 지정해야 할까요?

Spring Security에서는 각 보안 필터가 서로 다른 역할을 수행하기 때문입니다.

예를 들어 인증 정보를 생성하는 필터는 일반적으로 해당 인증 정보를 사용하는 인가 처리보다 먼저 실행되어야 합니다.

```text
JWT 검증
    |
    v
Authentication 생성
    |
    v
SecurityContext 등록
    |
    v
인가 처리
```

그런데 인증 객체를 생성하는 필터가 인가 처리보다 나중에 실행된다면 어떻게 될까요?

인가 처리 시점에는 인증 정보가 준비되지 않았을 수 있습니다.

따라서 필터의 실행 순서는 단순한 코드 정렬 문제가 아닙니다.

**보안 처리의 올바른 동작을 보장하기 위한 중요한 요소입니다.**

#### 3. 프레임워크의 기본 기능과 사용자 정의 기능의 관계를 이해하기 위해

Spring Security에서는 기본 로그인 기능을 제공하지만 사용자 정의 로그인 방식도 구현할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Spring Security 기본 로그인
```

```text
사용자 정의 로그인 필터
```

또는 다음과 같은 인증 방식을 구성할 수 있습니다.

```text
Session 기반 인증
```

```text
JWT 기반 인증
```

```text
OAuth2 기반 인증
```

이때 기존 기능을 어느 수준에서 확장해야 하는지 이해해야 합니다.

어떤 기능은 기존 인터페이스를 구현하는 것으로 충분합니다.

어떤 기능은 기존 필터에 Handler를 추가하는 방식이 적합합니다.

또 어떤 기능은 별도의 보안 필터를 등록해야 할 수도 있습니다.

이러한 선택은 Spring Security의 확장 지점을 이해할 때 더욱 명확해집니다.

---

### 주요 특징

### 1. Spring Security의 전체 아키텍처

Spring Security의 Servlet 기반 내부 구조는 크게 다음과 같은 구성요소를 중심으로 이해할 수 있습니다.

| 구성요소 | 역할 |
|---|---|
| Servlet Filter | HTTP 요청과 응답을 가로채는 기본 구성요소 |
| DelegatingFilterProxy | Servlet Container와 Spring Bean 연결 |
| FilterChainProxy | Spring Security 필터 체인의 실행 관리 |
| SecurityFilterChain | 요청에 적용할 보안 필터들의 집합 |
| Security Filter | 인증·인가·보안 기능 수행 |
| SecurityContextHolder | 현재 실행 흐름의 인증 정보 접근 |
| AuthenticationManager | 인증 요청 처리 |
| AuthenticationProvider | 구체적인 인증 방식 수행 |
| AuthorizationFilter | 요청 접근 권한 확인 |

이들은 서로 독립적으로 존재하는 것이 아니라 하나의 요청 처리 흐름을 구성합니다.

대표적인 구조를 살펴보겠습니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["DelegatingFilterProxy"]

    C --> D["FilterChainProxy"]

    D --> E["SecurityFilterChain"]

    E --> F["SecurityContext 관련 Filter"]

    F --> G["인증 관련 Filter"]

    G --> H["인가 관련 Filter"]

    H --> I["DispatcherServlet"]

    I --> J["Controller"]
```

위 구조는 Spring Security의 핵심적인 처리 계층을 단순화한 것입니다.

실제로는 여러 Servlet Filter가 존재할 수 있으며, 보안 설정에 따라 실행되는 필터의 종류와 순서도 달라집니다.

또한 하나의 애플리케이션에서 여러 SecurityFilterChain을 구성할 수도 있습니다.

중요한 것은 **Spring Security의 보안 필터들이 Servlet Filter 구조 안에서 실행된다는 점**입니다.

---

### 2. DelegatingFilterProxy

#### DelegatingFilterProxy가 필요한 이유

Servlet Container와 Spring Framework는 서로 다른 생명주기와 객체 관리 체계를 가지고 있습니다.

Servlet Container는 Servlet과 Filter 등을 관리합니다.

Spring Framework는 ApplicationContext를 통해 Bean을 관리합니다.

그런데 Spring Security의 보안 필터는 Spring이 관리하는 객체와 밀접하게 연결되어 있습니다.

예를 들어 다음과 같은 의존성이 필요할 수 있습니다.

```text
AuthenticationManager

UserDetailsService

PasswordEncoder

SecurityFilterChain
```

문제는 Servlet Container가 Spring의 ApplicationContext에 등록된 Bean을 직접 관리하는 구조가 아니라는 점입니다.

이 두 영역을 연결하는 구성요소가 `DelegatingFilterProxy`입니다.

```mermaid
flowchart TD
    A["Servlet Container"] --> B["DelegatingFilterProxy"]

    B --> C["Spring ApplicationContext"]

    C --> D["Spring Bean"]

    D --> E["Spring Security FilterChainProxy"]
```

DelegatingFilterProxy는 Servlet Filter로 등록되어 동작하면서 실제 요청 처리는 Spring Bean에 위임합니다.

Spring Security에서는 일반적으로 `springSecurityFilterChain`이라는 Bean과 연결됩니다.

중요한 점은 DelegatingFilterProxy가 모든 보안 검증 로직을 직접 수행하는 것은 아니라는 사실입니다.

**DelegatingFilterProxy의 핵심 책임은 Servlet Container의 필터 실행을 Spring이 관리하는 Filter 객체에 연결하는 것입니다.**

#### 왜 직접 Filter를 모두 등록하지 않을까?

Spring Security의 개별 필터를 Servlet Container에 모두 직접 등록하는 방식도 생각할 수 있습니다.

하지만 그렇게 하면 Spring Bean 관리와 필터 구성의 책임이 복잡해집니다.

DelegatingFilterProxy를 활용하면 Servlet Container는 하나의 진입점을 통해 Spring Security에 요청을 전달할 수 있습니다.

Spring Security는 내부에서 필요한 필터를 구성하고 관리할 수 있습니다.

이러한 역할 분리가 Spring Security의 확장성을 높이는 구조적 특징입니다.

---

### 3. FilterChainProxy

DelegatingFilterProxy가 Spring Security로 요청을 전달하면 중요한 구성요소가 등장합니다.

바로 `FilterChainProxy`입니다.

FilterChainProxy는 Spring Security가 제공하는 특수한 Filter입니다.

이 클래스는 요청에 적용할 SecurityFilterChain을 선택하고, 해당 체인에 포함된 필터를 실행하도록 관리합니다.

```mermaid
flowchart TD
    A["DelegatingFilterProxy"] --> B["FilterChainProxy"]

    B --> C{"요청에 맞는 SecurityFilterChain 선택"}

    C --> D["SecurityFilterChain A"]

    C --> E["SecurityFilterChain B"]

    C --> F["SecurityFilterChain C"]
```

여기서 중요한 점은 하나의 애플리케이션에 여러 SecurityFilterChain이 존재할 수 있다는 것입니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```text
/api/**
    |
    v
JWT 기반 인증
```

```text
/admin/**
    |
    v
관리자 보안 정책
```

```text
그 외 요청
    |
    v
일반 웹 보안 정책
```

실제 요청이 들어오면 FilterChainProxy는 등록된 SecurityFilterChain 중 현재 요청과 일치하는 체인을 찾습니다.

여러 체인이 일치할 수 있는 경우에는 **순서상 처음 일치한 SecurityFilterChain 하나를 선택**합니다.

따라서 SecurityFilterChain의 순서와 요청 매칭 조건은 중요한 설정 요소입니다.

---

### 4. SecurityFilterChain

#### SecurityFilterChain이란?

SecurityFilterChain은 특정 HTTP 요청에 적용할 Spring Security 필터들의 집합입니다.

Spring Security에서는 다음과 같은 Bean을 생성하여 보안 정책을 구성할 수 있습니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    http
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/public/**").permitAll()
            .anyRequest().authenticated()
        )
        .formLogin(Customizer.withDefaults());

    return http.build();
}
```

위 코드는 내부 구조를 이해하기 위한 간단한 구성 예제입니다.

실제 실행 가능한 프로젝트에서는 관련 import와 의존성 등이 필요합니다.

여기서 중요한 부분은 다음과 같습니다.

```java
return http.build();
```

`HttpSecurity`를 통해 보안 정책을 구성하고, 최종적으로 SecurityFilterChain을 생성합니다.

이후 FilterChainProxy가 해당 체인을 사용하여 요청을 처리합니다.

#### HttpSecurity와 SecurityFilterChain의 차이

두 개념은 혼동하기 쉽습니다.

| 구분 | HttpSecurity | SecurityFilterChain |
|---|---|---|
| 역할 | 보안 정책 구성 | 요청에 적용할 보안 필터 체인 |
| 주요 사용 시점 | 애플리케이션 설정 | HTTP 요청 처리 |
| 대표적인 작업 | 인증, 인가, 필터 등록 설정 | 보안 필터 목록 제공 |
| 연결 | `http.build()` | 생성된 체인을 FilterChainProxy가 사용 |

즉, `HttpSecurity`는 보안 구성을 작성하는 객체입니다.

`SecurityFilterChain`은 해당 구성을 바탕으로 만들어지는 실행 구조입니다.

정확히 이해해야 할 점은 **설정 객체와 실제 요청 처리에 사용되는 객체가 서로 다르다는 사실**입니다.

---

### 5. Security Filter

Spring Security는 다양한 보안 필터를 제공합니다.

각 필터는 자신의 책임에 따라 요청을 처리합니다.

대표적인 구성요소를 살펴보겠습니다.

| 필터 | 주요 역할 |
|---|---|
| SecurityContextHolderFilter | 요청 처리에서 SecurityContext 활용 |
| CsrfFilter | CSRF 보호 |
| LogoutFilter | 로그아웃 처리 |
| UsernamePasswordAuthenticationFilter | 사용자 이름과 비밀번호 기반 인증 |
| BasicAuthenticationFilter | HTTP Basic 인증 |
| AnonymousAuthenticationFilter | 익명 인증 정보 제공 |
| ExceptionTranslationFilter | 인증·인가 관련 예외를 HTTP 처리와 연결 |
| AuthorizationFilter | HTTP 요청의 접근 권한 검사 |

위 표의 모든 필터가 항상 실행되는 것은 아닙니다.

실제 필터 목록은 활성화한 인증 방식과 보안 설정에 따라 달라집니다.

예를 들어 JWT 기반 API에서는 사용자 정의 JWT 인증 필터를 사용하거나 OAuth2 Resource Server 기능을 활용할 수 있습니다.

반면 세션 기반 웹 애플리케이션에서는 Form Login과 관련된 필터를 사용할 수 있습니다.

따라서 Spring Security의 내부 구조를 이해할 때는 다음 질문을 함께 고려해야 합니다.

**어떤 보안 기능을 활성화했는가?**

**그 기능이 어떤 필터를 추가하는가?**

**해당 필터는 어느 위치에서 실행되는가?**

---

### 6. 필터 실행 순서가 중요한 이유

Spring Security에서는 여러 필터가 순차적으로 실행됩니다.

예를 들어 다음과 같은 처리 흐름을 생각해 보겠습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["SecurityContext 처리"]

    B --> C["CSRF 등 보안 처리"]

    C --> D["인증 처리"]

    D --> E["익명 사용자 처리"]

    E --> F["인가 처리"]

    F --> G["Controller"]
```

이러한 순서가 중요한 이유는 앞선 필터의 결과를 이후 필터가 사용할 수 있기 때문입니다.

예를 들어 JWT 인증 필터에서 Authentication 객체를 생성했다고 가정하겠습니다.

```java
SecurityContextHolder.getContext()
        .setAuthentication(authentication);
```

이렇게 등록한 인증 정보는 이후 인가 처리에서 사용할 수 있습니다.

하지만 인증 정보를 생성하기 전에 인가가 이루어진다면 인증된 사용자 정보를 활용할 수 없습니다.

따라서 사용자 정의 필터를 추가할 때는 어떤 기존 필터를 기준으로 등록할지 결정해야 합니다.

```java
http.addFilterBefore(
    jwtAuthenticationFilter,
    UsernamePasswordAuthenticationFilter.class
);
```

```java
http.addFilterAfter(
    customFilter,
    AnonymousAuthenticationFilter.class
);
```

```java
http.addFilterAt(
    customLoginFilter,
    UsernamePasswordAuthenticationFilter.class
);
```

각 메서드의 의미는 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| `addFilterBefore()` | 지정한 필터보다 앞에 등록 |
| `addFilterAfter()` | 지정한 필터보다 뒤에 등록 |
| `addFilterAt()` | 지정한 필터의 위치에 등록 |

특히 `addFilterAt()`은 해당 위치에 필터를 등록하는 메서드입니다.

이를 사용했다고 해서 동일 위치의 기존 필터가 모든 경우에 자동으로 제거된다고 가정해서는 안 됩니다.

동일 위치에 여러 필터가 등록되는 상황과 실행 순서도 확인해야 합니다.

---

### 예제

### Spring Security 6.2.x 기준 기본 보안 설정

Spring Boot 3.2.x에서는 일반적으로 Spring Security 6.2.x 계열을 사용합니다.

이 환경에서는 SecurityFilterChain Bean을 이용하여 보안 정책을 구성합니다.

다음은 내부 구조를 이해하기 위한 최소한의 예제입니다.

```java
package com.example.security.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;

import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/public/**").permitAll()
                .anyRequest().authenticated()
            )
            .formLogin(Customizer.withDefaults());

        return http.build();
    }
}
```

이 코드를 이해할 때 주목해야 할 부분은 세 가지입니다.

#### 1. @Bean을 이용한 SecurityFilterChain 등록

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception
```

이 메서드는 Spring이 관리하는 SecurityFilterChain Bean을 등록합니다.

Spring Security는 해당 Bean을 이용하여 HTTP 요청에 적용할 보안 필터 구성을 결정합니다.

#### 2. HttpSecurity를 이용한 정책 설정

```java
.authorizeHttpRequests(auth -> auth
    .requestMatchers("/public/**").permitAll()
    .anyRequest().authenticated()
)
```

이 코드는 요청 경로에 따른 접근 정책을 설정합니다.

`/public/**` 경로는 인증 없이 접근할 수 있습니다.

그 외 요청은 인증이 필요합니다.

중요한 점은 `permitAll()`이 모든 보안 필터를 건너뛰도록 만드는 설정은 아니라는 것입니다.

이는 인가 정책에서 해당 요청에 대한 접근을 허용한다는 의미입니다.

따라서 사용자 정의 JWTFilter가 존재한다면 공개 API에서도 실행될 수 있습니다.

#### 3. http.build()

```java
return http.build();
```

이 메서드는 작성한 보안 설정을 바탕으로 SecurityFilterChain을 생성합니다.

이후 FilterChainProxy가 현재 요청에 맞는 체인을 선택하고 해당 보안 필터들을 실행합니다.

---

### 구조

### HTTP 요청이 Spring Security를 통과하는 전체 과정

앞서 살펴본 구성요소를 하나의 구조로 연결해 보겠습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Servlet Container
    participant D as DelegatingFilterProxy
    participant P as FilterChainProxy
    participant F as SecurityFilterChain
    participant M as DispatcherServlet
    participant A as Controller

    C->>S: HTTP 요청

    S->>D: Servlet Filter 실행

    D->>P: Spring Security Bean에 위임

    P->>P: 요청에 맞는 체인 선택

    P->>F: 보안 필터 체인 실행

    F->>F: 인증 처리

    F->>F: 인가 처리

    F->>M: 요청 전달

    M->>A: Controller 호출

    A-->>M: 처리 결과

    M-->>F: 응답

    F-->>P: 응답 반환

    P-->>D: 응답 반환

    D-->>S: 응답 반환

    S-->>C: HTTP 응답
```

이 구조에서 각 구성요소의 책임을 구분해 보겠습니다.

**Servlet Container**는 HTTP 요청을 수신하고 Servlet Filter 체인을 실행합니다.

**DelegatingFilterProxy**는 Servlet Container와 Spring이 관리하는 Filter Bean을 연결합니다.

**FilterChainProxy**는 현재 요청에 적용할 SecurityFilterChain을 선택합니다.

**SecurityFilterChain**은 요청에 필요한 보안 필터들의 집합입니다.

**Security Filter**는 인증, 인가, 보안 취약점 대응 등 자신의 책임에 해당하는 작업을 수행합니다.

**DispatcherServlet**은 Spring MVC의 요청 처리를 담당합니다.

**Controller**는 애플리케이션의 기능을 수행합니다.

이처럼 하나의 HTTP 요청이 Controller에 도달하기까지 여러 단계가 존재합니다.

따라서 인증 문제가 발생했을 때는 어느 단계에서 요청이 중단되었는지 확인해야 합니다.

---

### 사용자 정의 필터가 연결되는 위치

JWT 인증을 구현한 상황을 생각해 보겠습니다.

사용자 정의 JWTFilter를 다음과 같이 등록했습니다.

```java
http.addFilterBefore(
    jwtAuthenticationFilter,
    UsernamePasswordAuthenticationFilter.class
);
```

그러면 해당 JWTFilter는 Spring Security의 SecurityFilterChain에 포함됩니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["DelegatingFilterProxy"]

    B --> C["FilterChainProxy"]

    C --> D["SecurityFilterChain"]

    D --> E["JWTAuthenticationFilter"]

    E --> F["기타 인증 관련 Filter"]

    F --> G["인가 처리"]

    G --> H["Controller"]
```

이때 JWTFilter를 등록했다고 해서 JWTFilter가 독립적으로 Spring Security 전체를 대체하는 것은 아닙니다.

JWTFilter는 Spring Security의 보안 필터 체인에 추가되는 하나의 구성요소입니다.

따라서 기존 필터들과 어떤 관계로 실행되는지 이해해야 합니다.

이러한 구조는 로그인 필터를 커스터마이징할 때도 마찬가지입니다.

사용자 정의 로그인 필터를 구현하더라도 해당 필터가 실제 보안 필터 체인에 올바르게 등록되어야 합니다.

---

### Spring Boot 2.x와 3.x의 차이

Spring Security 내부 구조를 이해할 때 특히 중요한 부분은 버전입니다.

Spring Boot 2.x를 기준으로 작성된 보안 설정과 Spring Boot 3.x를 기준으로 작성된 보안 설정에는 차이가 있습니다.

이번 내용에서는 다음 환경을 기준으로 이해합니다.

| 구분 | 기준 버전 |
|---|---|
| Spring Boot | 3.2.x |
| Spring Security | 6.2.x |
| Java | 17 이상 |
| Servlet API | Jakarta Servlet |

Spring Security 6.x에서는 이전 버전에서 사용하던 일부 API가 제거되거나 새로운 구성 방식으로 전환되었습니다.

대표적인 차이를 살펴보겠습니다.

| 항목 | 이전 구성에서 자주 사용하던 방식 | Spring Security 6.x에서 권장되는 방식 |
|---|---|---|
| 보안 설정 클래스 | WebSecurityConfigurerAdapter 상속 | SecurityFilterChain Bean |
| HTTP 인가 설정 | `authorizeRequests()` | `authorizeHttpRequests()` |
| 경로 매칭 | `antMatchers()` | `requestMatchers()` |
| Servlet 패키지 | `javax.servlet` | `jakarta.servlet` |
| 인가 필터 | FilterSecurityInterceptor 기반 구성 | AuthorizationFilter 기반 구성 |
| 보안 설정 방식 | 상속 중심 설정 | Bean과 Lambda DSL 중심 |

여기서 중요한 것은 단순히 메서드 이름이 변경되었다는 사실이 아닙니다.

**프레임워크의 설정 방식과 내부 보안 처리 구조가 어떻게 연결되는지 함께 이해해야 한다는 점**입니다.

예를 들어 기존에는 다음과 같이 설정 클래스를 상속하는 방식을 사용했습니다.

```java
public class SecurityConfig
        extends WebSecurityConfigurerAdapter {
}
```

하지만 Spring Security 6.x에서는 해당 방식을 사용할 수 없습니다.

대신 다음과 같이 SecurityFilterChain Bean을 정의합니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

또한 Spring Boot 3.x에서는 Servlet 관련 패키지가 Jakarta 기반으로 변경되었습니다.

이전에는 다음 패키지를 사용했습니다.

```java
import javax.servlet.Filter;
```

Spring Boot 3.x에서는 다음 패키지를 사용합니다.

```java
import jakarta.servlet.Filter;
```

이러한 차이는 사용자 정의 필터를 구현하거나 기존 코드를 마이그레이션할 때 중요합니다.

단, 여기서 설명한 버전은 내부 구조를 분석하기 위한 기준 환경입니다.

Spring Security는 이후 버전에서도 발전하고 있으므로, 실제 프로젝트에서 사용하는 버전에 맞는 API와 동작을 확인해야 합니다.

---

### 실무에서의 활용

Spring Security의 내부 구조를 이해하면 단순한 인증 기능 구현을 넘어 다양한 문제를 분석할 수 있습니다.

대표적인 활용 사례를 살펴보겠습니다.

#### 1. 로그인 요청이 사용자 정의 필터에 도달하지 않는 문제

사용자 정의 LoginFilter를 구현했지만 해당 필터가 실행되지 않을 수 있습니다.

이 경우 다음 항목을 확인해야 합니다.

```text
요청 URL
    |
    v
SecurityFilterChain 매칭
    |
    v
로그인 필터 등록 여부
    |
    v
필터 처리 URL
    |
    v
실제 인증 처리
```

예를 들어 실제 요청은 `/api/login`으로 들어오는데 필터는 `/login`을 처리하도록 구성했다면 인증 시도가 이루어지지 않을 수 있습니다.

따라서 필터의 실행 여부뿐 아니라 필터 내부의 요청 매칭 조건도 확인해야 합니다.

#### 2. JWTFilter가 실행되지 않는 문제

JWTFilter를 작성했지만 특정 API에서 실행되지 않는다면 SecurityFilterChain의 매칭 조건을 확인해야 합니다.

특히 여러 SecurityFilterChain이 존재하는 경우에는 어떤 체인이 선택되었는지 확인해야 합니다.

```text
/api/users/me
    |
    v
SecurityFilterChain A
```

```text
/admin/users
    |
    v
SecurityFilterChain B
```

JWTFilter가 SecurityFilterChain A에만 등록되어 있다면 SecurityFilterChain B에서는 실행되지 않을 수 있습니다.

따라서 모든 요청에서 동일한 보안 필터가 실행된다고 가정해서는 안 됩니다.

#### 3. permitAll()을 설정했는데 요청이 차단되는 문제

다음과 같이 공개 API를 설정했다고 가정하겠습니다.

```java
.requestMatchers("/public/**").permitAll()
```

그런데 공개 API 요청이 JWTFilter에서 거부됩니다.

왜 이런 문제가 발생할까요?

`permitAll()`은 인가 정책이기 때문입니다.

사용자 정의 JWTFilter가 요청을 검사하고 차단한다면 이후 인가 처리까지 도달하지 못할 수도 있습니다.

따라서 다음 두 개념을 구분해야 합니다.

```text
SecurityFilterChain에 포함되는가?
```

```text
인가 정책에서 허용되는가?
```

이 둘은 서로 다른 문제입니다.

#### 4. 필터에서 요청을 다음 단계로 전달하지 않는 문제

Servlet Filter에서는 다음 코드를 이용하여 후속 처리를 실행합니다.

```java
filterChain.doFilter(request, response);
```

이 메서드를 호출하지 않고 필터 메서드를 종료하면 일반적으로 다음 필터와 Servlet이 실행되지 않습니다.

물론 인증 실패 등으로 요청을 의도적으로 종료할 수는 있습니다.

하지만 정상적인 요청에서도 후속 필터 실행을 생략하면 Controller까지 요청이 전달되지 않을 수 있습니다.

따라서 사용자 정의 필터에서는 요청을 계속 진행해야 하는 상황과 즉시 종료해야 하는 상황을 명확하게 구분해야 합니다.

#### 5. 동일한 필터가 중복 실행되는 문제

사용자 정의 필터를 Spring Bean으로 등록하면서 SecurityFilterChain에도 직접 추가하면 예상하지 못한 중복 등록이 발생할 수 있습니다.

예를 들어 다음과 같이 작성했다고 가정하겠습니다.

```java
@Component
public class CustomJwtFilter
        extends OncePerRequestFilter {
}
```

그리고 SecurityConfig에서도 같은 필터를 등록합니다.

```java
http.addFilterBefore(
    customJwtFilter,
    UsernamePasswordAuthenticationFilter.class
);
```

이때 Spring Boot의 Servlet Filter 자동 등록과 Spring Security 내부 등록이 겹칠 수 있습니다.

따라서 다음을 구분해야 합니다.

```text
Servlet Container Filter 등록
```

```text
Spring Security SecurityFilterChain 등록
```

이 둘은 동일한 등록 과정이 아닙니다.

#### 6. Authentication이 저장되는 위치를 확인한다

사용자 인증이 성공하면 Spring Security는 Authentication 객체를 통해 인증 정보를 표현합니다.

일반적으로 현재 실행 흐름에서 다음과 같이 인증 정보에 접근할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

여기서 `SecurityContextHolder`는 인증 정보를 저장하거나 조회하기 위한 접근 지점입니다.

실제 인증 상태의 저장과 요청 간 유지 방식은 SecurityContext 및 관련 저장소 구성에 따라 달라집니다.

따라서 인증에 성공했는데 Controller에서 Authentication을 조회하지 못한다면 다음을 확인할 수 있습니다.

```text
Authentication 생성 여부

SecurityContext 등록 여부

SecurityContext 저장 정책

실행 스레드 및 비동기 처리 여부
```

#### 7. 401과 403의 발생 지점을 분석한다

Spring Security에서는 인증 실패와 권한 부족을 구분하여 처리할 수 있습니다.

일반적으로 다음과 같이 이해할 수 있습니다.

| 상태 코드 | 의미 |
|---|---|
| 401 Unauthorized | 유효한 인증 정보가 없거나 인증이 필요한 상태 |
| 403 Forbidden | 요청한 리소스에 접근할 권한이 없는 상태 |

예를 들어 인증되지 않은 사용자가 보호된 API에 접근하면 401 응답을 받을 수 있습니다.

반면 인증된 사용자에게 필요한 권한이 없다면 403 응답을 받을 수 있습니다.

다만 실제 응답은 AuthenticationEntryPoint, AccessDeniedHandler, 활성화한 인증 방식 등에 따라 달라질 수 있습니다.

이러한 차이를 이해하면 인증 관련 장애를 더욱 정확하게 분석할 수 있습니다.

#### 8. 세션 기반 인증과 JWT 인증의 차이를 이해한다

Spring Security에서는 세션 기반 인증과 JWT 기반 인증을 모두 구현할 수 있습니다.

하지만 인증 정보를 유지하는 방식은 다릅니다.

세션 기반 인증에서는 서버에 저장된 인증 상태를 재사용할 수 있습니다.

반면 Stateless JWT 인증에서는 요청마다 전달된 JWT를 검증하여 인증 객체를 구성할 수 있습니다.

이때 SecurityContextHolder는 두 인증 방식 모두에서 활용될 수 있습니다.

중요한 것은 SecurityContext를 사용한다는 사실과 HTTP 세션을 사용한다는 사실이 동일하지 않다는 점입니다.

#### 9. 여러 SecurityFilterChain을 설계할 수 있다

하나의 Spring Boot 애플리케이션에서 여러 보안 정책이 필요할 수 있습니다.

예를 들어 다음과 같은 서비스입니다.

```text
/api/**
    |
    v
JWT 인증
```

```text
/admin/**
    |
    v
관리자 인증
```

이때 SecurityFilterChain을 여러 개 구성하면 요청 영역별로 보안 정책을 분리할 수 있습니다.

다만 여러 SecurityFilterChain을 정의했다면 선택 우선순위와 매칭 범위를 명확하게 관리해야 합니다.

FilterChainProxy는 처음 일치한 체인을 선택하기 때문입니다.

#### 10. 인증 기능을 확장할 때 적절한 구현 지점을 선택한다

Spring Security에는 다양한 확장 지점이 존재합니다.

예를 들어 다음과 같습니다.

| 확장 목적 | 고려할 구성요소 |
|---|---|
| 사용자 인증 방식 추가 | AuthenticationProvider |
| 로그인 요청 처리 변경 | Authentication Filter |
| 로그인 성공 후 처리 | AuthenticationSuccessHandler |
| 로그인 실패 후 처리 | AuthenticationFailureHandler |
| 로그아웃 시 추가 정리 | LogoutHandler |
| 인증 실패 HTTP 응답 처리 | AuthenticationEntryPoint |
| 접근 권한 부족 처리 | AccessDeniedHandler |
| 요청별 인가 정책 | AuthorizationManager |
| JWT 인증 | 사용자 정의 Filter 또는 OAuth2 Resource Server |

이러한 구조를 이해하면 새로운 인증 요구사항이 발생했을 때 모든 기능을 하나의 필터에 구현하는 실수를 줄일 수 있습니다.

#### 11. 보안 필터 로그를 활용하여 실행 흐름을 분석한다

Spring Security에서는 DEBUG 또는 TRACE 로그를 이용해 보안 필터의 구성과 실행 흐름을 확인할 수 있습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```yaml
logging:
  level:
    org.springframework.security: DEBUG
```

더 상세한 로그가 필요한 개발 환경에서는 다음과 같이 변경할 수 있습니다.

```yaml
logging:
  level:
    org.springframework.security: TRACE
```

로그에서는 보안 요청 처리와 관련된 다양한 정보를 확인할 수 있습니다.

특히 애플리케이션 시작 시 구성된 SecurityFilterChain의 필터 목록을 확인하는 것이 유용합니다.

다만 TRACE 로그는 매우 많은 정보를 출력할 수 있으므로 운영 환경에서 지속적으로 활성화하는 것은 신중하게 결정해야 합니다.

로그에 민감한 인증 정보가 포함되지 않도록 관리하는 것도 중요합니다.

#### 12. 내부 구현을 이해하면 장애 대응 속도를 높일 수 있다

Spring Security 관련 장애를 처리할 때 단순히 설정을 반복해서 변경하는 방식은 문제의 원인을 찾기 어렵게 만듭니다.

대신 다음과 같이 요청 처리 경로를 기준으로 원인을 좁힐 수 있습니다.

```text
HTTP 요청 수신
       |
       v
SecurityFilterChain 선택
       |
       v
보안 필터 실행
       |
       v
Authentication 생성
       |
       v
SecurityContext 등록
       |
       v
인가 처리
       |
       v
Controller 실행
```

각 단계에서 실제로 어떤 일이 발생했는지 확인하면 문제의 위치를 더욱 정확하게 파악할 수 있습니다.

**Spring Security 내부 구조를 이해하는 목적은 모든 내부 클래스를 암기하는 것이 아니라, 실제 보안 요청이 어떤 경로로 처리되는지 설명하고 문제 발생 지점을 찾을 수 있도록 하는 것입니다.**

---

### Spring Security 내부 구조를 이해하기 위한 접근 순서

Spring Security는 여러 구성요소가 복잡하게 연결되어 있습니다.

처음부터 모든 내부 클래스의 구현 코드를 분석하면 오히려 전체 구조를 이해하기 어려울 수 있습니다.

따라서 다음 순서로 접근하는 것이 좋습니다.

| 단계 | 핵심 주제 | 이해해야 할 질문 |
|---|---|---|
| 1 | Servlet Filter | 요청이 Controller에 도달하기 전에 무엇이 실행되는가? |
| 2 | DelegatingFilterProxy | Servlet Container와 Spring Bean은 어떻게 연결되는가? |
| 3 | FilterChainProxy | Spring Security는 어떤 필터를 실행할지 어떻게 결정하는가? |
| 4 | SecurityFilterChain | 요청별 보안 필터 집합은 어떻게 구성되는가? |
| 5 | Security Filter | 각 보안 필터는 어떤 역할을 담당하는가? |
| 6 | Authentication | 인증된 사용자 정보는 어떻게 표현되는가? |
| 7 | AuthenticationManager | 인증 요청은 어디에서 처리되는가? |
| 8 | SecurityContext | 현재 사용자의 인증 상태는 어디에 보관되는가? |
| 9 | AuthorizationFilter | API 접근 권한은 어떻게 판단되는가? |
| 10 | Custom Filter | 사용자 정의 필터는 어떻게 등록되고 실행되는가? |

이러한 순서로 살펴보면 Spring Security의 구성요소들을 단절된 개념이 아니라 하나의 요청 처리 흐름으로 이해할 수 있습니다.

---

### 정리

Spring Security는 Spring 기반 애플리케이션에서 인증, 인가, 보안 취약점 대응 등의 기능을 제공하는 프레임워크입니다.

Spring Boot에 Spring Security 의존성을 추가하면 다양한 보안 기능을 비교적 쉽게 구성할 수 있습니다.

하지만 설정을 사용하는 방법만으로는 Spring Security의 실제 동작을 완전히 이해하기 어렵습니다.

Spring Security에서는 여러 구성요소가 연결되어 HTTP 요청을 처리합니다.

대표적으로 다음과 같은 구조입니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["DelegatingFilterProxy"]

    C --> D["FilterChainProxy"]

    D --> E["SecurityFilterChain"]

    E --> F["Security Filters"]

    F --> G["인증 처리"]

    G --> H["인가 처리"]

    H --> I["DispatcherServlet"]

    I --> J["Controller"]
```

각 구성요소의 책임을 다시 정리하면 다음과 같습니다.

**DelegatingFilterProxy**는 Servlet Container와 Spring이 관리하는 Filter Bean을 연결합니다.

**FilterChainProxy**는 Spring Security 보안 필터 체인의 실행을 관리합니다.

**SecurityFilterChain**은 특정 HTTP 요청에 적용할 보안 필터들의 집합입니다.

**Security Filter**는 인증, 인가, 보안 취약점 대응 등 각각의 책임을 수행합니다.

**AuthenticationManager**는 인증 요청을 처리하기 위한 진입점 역할을 합니다.

**SecurityContextHolder**는 현재 인증 정보에 접근할 수 있도록 합니다.

**AuthorizationFilter**는 요청의 접근 권한을 검사합니다.

이처럼 Spring Security는 하나의 필터가 모든 보안 기능을 수행하는 구조가 아닙니다.

여러 보안 컴포넌트가 자신의 책임을 수행하면서 전체 인증 및 인가 과정을 구성합니다.

또한 Spring Boot 3.x와 Spring Security 6.x에서는 이전 버전과 비교하여 보안 설정 방식이 변경되었습니다.

대표적으로 다음과 같은 차이가 있습니다.

```text
이전 구성

WebSecurityConfigurerAdapter
```

```text
Spring Security 6.x

SecurityFilterChain Bean
```

그리고 Servlet 관련 패키지도 다음과 같이 변경되었습니다.

```text
javax.servlet
    |
    v
jakarta.servlet
```

따라서 오래된 버전을 기준으로 작성된 코드를 그대로 적용하기보다 실제 프로젝트에서 사용하는 Spring Security 버전에 맞는 구조를 이해하는 것이 중요합니다.

Spring Security의 내부 구조를 이해하면 다음과 같은 문제를 보다 체계적으로 분석할 수 있습니다.

```text
로그인 필터가 실행되지 않는 문제

JWTFilter의 실행 순서 문제

permitAll() 설정과 사용자 정의 필터 충돌

SecurityContext의 인증 정보 누락

여러 SecurityFilterChain의 매칭 문제

로그아웃 처리와 필터 충돌

Authentication 생성 및 인가 실패 문제
```

결국 Spring Security를 제대로 활용하기 위해서는 단순히 설정 메서드를 사용하는 방법을 넘어 **프레임워크가 HTTP 요청을 처리하는 전체 구조와 각 보안 컴포넌트 사이의 관계를 이해해야 합니다.**

이러한 이해를 바탕으로 로그인과 인증 기능을 커스터마이징하면 새로운 요구사항에 대응하기 쉬워지고, 인증 관련 장애의 원인도 더욱 정확하게 분석할 수 있습니다.

#### 한 줄 요약

**Spring Security는 Servlet Filter 기반으로 동작하며, DelegatingFilterProxy → FilterChainProxy → SecurityFilterChain → Security Filter의 구조를 통해 인증과 인가를 처리한다. 이러한 내부 구조와 필터 실행 순서를 이해하면 사용자 정의 인증 기능을 올바르게 확장하고 보안 관련 장애를 체계적으로 해결할 수 있다.**
