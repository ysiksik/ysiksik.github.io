---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 4. SecurityFilterChain 등록
date: '2026-12-17 00:00:04 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 4. SecurityFilterChain 등록    
[https://youtu.be/QoPXJ2LEqTc?si=Ubu-2-obtewdqSok](https://youtu.be/QoPXJ2LEqTc?si=Ubu-2-obtewdqSok)

# 스프링 시큐리티 내부 구조 - 4. SecurityFilterChain 등록
{:toc}

---


### Spring Security 내부 구조 - SecurityFilterChain 등록, 다중 필터 체인 선택 원리와 securityMatcher 설정

Spring Security는 Servlet Filter 기반으로 인증(Authentication), 인가(Authorization), CSRF 방어 등 다양한 보안 기능을 제공하는 프레임워크입니다.

일반적인 Spring Boot 애플리케이션에 Spring Security 의존성을 추가하면 별도의 복잡한 설정 없이도 기본적인 보안 기능이 활성화됩니다.

하지만 실제 서비스를 개발할 때는 모든 요청에 동일한 보안 정책을 적용하지 않는 경우가 많습니다.

예를 들어 다음과 같은 요구사항을 생각해 볼 수 있습니다.

| 요청 경로 | 인증 방식 | 접근 정책 |
|---|---|---|
| `/user` | 인증 없이 접근 | 모든 사용자 허용 |
| `/admin` | 사용자 인증 | 관리자만 허용 |
| `/api/**` | JWT 인증 | 유효한 Access Token 필요 |
| `/actuator/**` | 내부 운영 인증 | 지정된 운영 주체만 허용 |
| `/img/**` | 인증 불필요 | 정적 리소스 제공 |

모든 요청을 하나의 `SecurityFilterChain`에서 처리할 수도 있지만, 인증 방식이나 필터 구성이 크게 다르다면 여러 개의 `SecurityFilterChain`으로 분리하는 방법을 고려할 수 있습니다.

그렇다면 다음과 같은 질문이 발생합니다.

**SecurityFilterChain을 여러 개 등록하면 HTTP 요청이 모든 체인을 순서대로 통과할까요?**

그렇지 않습니다.

Spring Security의 `FilterChainProxy`는 등록된 여러 `SecurityFilterChain` 중 **현재 요청과 처음 일치하는 하나의 체인만 선택**합니다.

그리고 선택된 체인에 포함된 보안 필터들을 실행합니다.

따라서 `SecurityFilterChain`을 여러 개 등록할 때는 두 가지를 명확하게 설정해야 합니다.

첫 번째는 **어떤 요청에 해당 SecurityFilterChain을 적용할 것인지**입니다.

두 번째는 **선택된 SecurityFilterChain 내부에서 어떤 요청을 허용하거나 거부할 것인지**입니다.

이 두 가지는 서로 다른 개념입니다.

전자는 `securityMatcher()`가 담당하고, 후자는 `authorizeHttpRequests()`의 `requestMatchers()`가 담당합니다.

이번에는 이러한 차이를 실제 구현을 통해 살펴보겠습니다.

---

### 개념

#### 1. SecurityFilterChain이란?

`SecurityFilterChain`은 Spring Security에서 특정 HTTP 요청에 적용할 보안 필터들의 집합을 나타내는 인터페이스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.web.SecurityFilterChain
```

인터페이스의 핵심 메서드는 다음과 같습니다.

```java
public interface SecurityFilterChain {

    boolean matches(HttpServletRequest request);

    List<Filter> getFilters();
}
```

각 메서드는 서로 다른 역할을 수행합니다.

`matches()`는 현재 HTTP 요청이 해당 보안 체인의 적용 대상인지 판단합니다.

`getFilters()`는 해당 체인에 포함된 보안 필터 목록을 반환합니다.

예를 들어 다음과 같은 보안 체인이 존재한다고 가정하겠습니다.

```text
SecurityFilterChain A
    |
    +-- RequestMatcher: /api/**
    |
    +-- SecurityContextHolderFilter
    |
    +-- JWTFilter
    |
    +-- AnonymousAuthenticationFilter
    |
    +-- ExceptionTranslationFilter
    |
    +-- AuthorizationFilter
```

클라이언트가 다음 요청을 보냈습니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
Authorization: Bearer <ACCESS_TOKEN>
```

`SecurityFilterChain A`의 RequestMatcher는 `/api/**`입니다.

따라서 `/api/users/me` 요청과 일치합니다.

이후 `FilterChainProxy`는 해당 체인의 필터 목록을 가져와 실행합니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain.matches()"]

    C --> D{"요청 경로 일치?"}

    D -->|No| E["다음 SecurityFilterChain 확인"]

    D -->|Yes| F["SecurityFilterChain.getFilters()"]

    F --> G["등록된 Security Filter 실행"]

    G --> H["인증 및 인가 처리"]

    H --> I["Controller"]
```

이것이 SecurityFilterChain의 가장 기본적인 동작 원리입니다.

#### 2. FilterChainProxy와 SecurityFilterChain의 관계

앞서 Spring Security의 전체 구조를 살펴보았습니다.

HTTP 요청은 Servlet Container의 FilterChain을 통과하면서 `DelegatingFilterProxy`에 도달합니다.

`DelegatingFilterProxy`는 Spring이 관리하는 `FilterChainProxy`에 요청 처리를 위임합니다.

그리고 `FilterChainProxy`는 요청에 적합한 `SecurityFilterChain`을 선택합니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["DelegatingFilterProxy"]

    C --> D["FilterChainProxy"]

    D --> E{"SecurityFilterChain 선택"}

    E --> F["SecurityFilterChain 1"]

    E --> G["SecurityFilterChain 2"]

    E --> H["SecurityFilterChain 3"]

    F --> I["선택된 체인의 보안 필터 실행"]
    G --> I
    H --> I

    I --> J["DispatcherServlet"]

    J --> K["Controller"]
```

여기서 중요한 부분은 다음과 같습니다.

**FilterChainProxy는 여러 SecurityFilterChain을 관리하지만, 하나의 HTTP 요청에 대해 모든 체인을 실행하지 않습니다.**

요청과 처음 일치하는 체인 하나를 선택합니다.

따라서 SecurityFilterChain을 여러 개 등록했다면 반드시 체인별 적용 경로와 실행 순서를 함께 고려해야 합니다.

---

### 왜 사용하는가?

#### 1. 요청 영역별로 보안 정책을 분리하기 위해

일반적인 서비스에는 여러 종류의 HTTP 요청이 존재합니다.

예를 들어 사용자 API와 관리자 API가 있다고 가정하겠습니다.

사용자 API는 JWT를 이용하여 인증할 수 있습니다.

반면 관리자 API는 더욱 엄격한 보안 정책이 필요할 수 있습니다.

```text
/api/**
    |
    v
JWT 인증
    |
    v
일반 사용자 API
```

```text
/admin/**
    |
    v
관리자 인증
    |
    v
관리자 권한 검증
    |
    v
관리자 API
```

이러한 요청을 서로 다른 SecurityFilterChain으로 분리할 수 있습니다.

```text
SecurityFilterChain 1

적용 경로: /api/**
인증 방식: JWT
```

```text
SecurityFilterChain 2

적용 경로: /admin/**
인증 방식: 관리자 인증
```

이처럼 분리하면 각 요청 영역에 필요한 보안 필터와 인증 정책을 독립적으로 구성할 수 있습니다.

#### 2. 서로 다른 인증 방식을 적용하기 위해

Spring Security에서는 여러 인증 방식을 지원합니다.

대표적으로 다음과 같습니다.

| 인증 방식 | 대표적인 사용 환경 |
|---|---|
| Form Login | 웹 로그인 |
| HTTP Basic | 단순 HTTP 인증 |
| JWT Bearer | REST API 인증 |
| OAuth2 Login | 외부 인증 제공자를 이용한 로그인 |
| OAuth2 Resource Server | OAuth2 Access Token 검증 |
| mTLS | 클라이언트 인증서 기반 인증 |

이러한 인증 방식은 사용하는 보안 필터와 처리 방식이 다를 수 있습니다.

예를 들어 일반 웹 요청에는 Form Login을 적용하고, REST API에는 JWT 인증을 적용하는 구조를 생각할 수 있습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["FilterChainProxy"]

    B --> C{"요청 경로"}

    C -->|"/api/**"| D["API SecurityFilterChain"]

    C -->|"/web/**"| E["Web SecurityFilterChain"]

    D --> F["JWT 인증"]

    E --> G["Form Login"]

    F --> H["API Controller"]

    G --> I["Web Controller"]
```

이러한 구조에서는 요청 영역별로 필요한 인증 방식을 명확하게 구분할 수 있습니다.

다만 SecurityFilterChain을 여러 개 등록하는 것만으로 보안이 강화되는 것은 아닙니다.

각 체인의 적용 범위와 정책을 정확하게 설정해야 합니다.

---

### 주요 특징

#### 1. Spring Boot에서는 기본 SecurityFilterChain이 자동으로 구성될 수 있다

Spring Boot에 Spring Security 의존성을 추가했다고 가정하겠습니다.

```groovy
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
    implementation 'org.springframework.boot:spring-boot-starter-security'
}
```

이 상태에서 사용자 정의 `SecurityFilterChain`을 등록하지 않았다면 Spring Boot의 자동 설정에 의해 기본 웹 보안 정책이 적용될 수 있습니다.

일반적인 기본 구성에서는 인증되지 않은 사용자의 접근이 제한되고, 기본 로그인 방식이 활성화됩니다.

또한 개발 환경에서 자동 생성된 사용자 비밀번호가 로그에 출력되는 상황을 볼 수 있습니다.

```text
Using generated security password: ...
```

이는 개발자가 직접 SecurityFilterChain을 작성하지 않았더라도 Spring Boot의 자동 설정이 기본 보안 구성을 제공할 수 있기 때문입니다.

하지만 개발자가 다음과 같이 직접 SecurityFilterChain Bean을 등록하면 어떻게 될까요?

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

Spring Boot는 기본 웹 보안 체인을 자동 생성하는 구성을 적용하지 않고, 사용자가 제공한 SecurityFilterChain을 사용하도록 동작할 수 있습니다.

여기서 중요한 차이가 있습니다.

**사용자 정의 SecurityFilterChain을 등록하면 Spring Boot의 기본 웹 보안 정책이 대체될 수 있지만, Spring Security의 전체 필터 아키텍처가 비활성화되는 것은 아닙니다.**

즉, 다음 구조는 계속 사용됩니다.

```text
DelegatingFilterProxy
       |
       v
FilterChainProxy
       |
       v
사용자 정의 SecurityFilterChain
```

따라서 개발자가 정의한 SecurityFilterChain 역시 FilterChainProxy를 통해 관리됩니다.

#### 2. SecurityFilterChain은 @Bean으로 등록한다

Spring Security 6.x에서는 일반적으로 `SecurityFilterChain`을 반환하는 메서드를 Bean으로 등록하여 보안 설정을 구성합니다.

```java
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        return http.build();
    }
}
```

이 코드에서 중요한 요소는 다음과 같습니다.

| 구성요소 | 역할 |
|---|---|
| `@Configuration` | Spring 설정 클래스 선언 |
| `@EnableWebSecurity` | Spring Security 웹 보안 활성화 |
| `@Bean` | 반환 객체를 Spring Bean으로 등록 |
| `HttpSecurity` | HTTP 보안 정책 구성 |
| `http.build()` | 구성된 SecurityFilterChain 생성 |

Spring Boot 3.x에서 보안 자동 설정이 정상적으로 적용되는 일반적인 환경에서는 `@EnableWebSecurity`를 명시적으로 선언하지 않아도 SecurityFilterChain Bean을 구성할 수 있습니다.

다만 Spring Security를 직접 구성하는 환경에서는 해당 애너테이션이 필요할 수 있습니다.

#### 3. HttpSecurity는 보안 정책을 구성하는 객체다

다음 메서드를 살펴보겠습니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

메서드의 매개변수에는 `HttpSecurity`가 존재합니다.

`HttpSecurity`는 HTTP 요청에 적용할 인증, 인가, CSRF 등의 보안 설정을 구성하는 데 사용됩니다.

예를 들어 다음과 같습니다.

```java
http
    .authorizeHttpRequests(auth -> auth
        .requestMatchers("/public/**").permitAll()
        .anyRequest().authenticated()
    );
```

위 코드는 HTTP 요청에 대한 인가 정책을 설정합니다.

설정을 완료한 뒤 다음 메서드를 호출합니다.

```java
return http.build();
```

이 과정에서 구성한 보안 설정을 바탕으로 SecurityFilterChain이 생성됩니다.

따라서 다음 두 개념을 구분해야 합니다.

**HttpSecurity는 보안 설정을 구성하는 객체입니다.**

**SecurityFilterChain은 해당 설정을 기반으로 생성되는 보안 필터 체인입니다.**

---

### 예제

#### 1. SecurityConfig 클래스 생성

먼저 Spring Boot 프로젝트에 보안 설정 클래스를 생성하겠습니다.

```text
src/main/java
└── com/example/demo
    ├── config
    │   └── SecurityConfig.java
    │
    ├── controller
    │   └── MainController.java
    │
    └── DemoApplication.java
```

`SecurityConfig` 클래스에는 다음 애너테이션을 선언합니다.

```java
@Configuration
@EnableWebSecurity
public class SecurityConfig {
}
```

이제 SecurityFilterChain을 등록할 수 있습니다.

#### 2. 첫 번째 SecurityFilterChain 등록

먼저 첫 번째 SecurityFilterChain을 등록하겠습니다.

```java
@Bean
public SecurityFilterChain filterChain1(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

이 메서드는 SecurityFilterChain 객체를 생성하여 Spring Bean으로 등록합니다.

#### 3. 두 번째 SecurityFilterChain 등록

이어서 두 번째 SecurityFilterChain을 등록하겠습니다.

```java
@Bean
public SecurityFilterChain filterChain2(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

전체 코드는 다음과 같습니다.

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain1(
            HttpSecurity http
    ) throws Exception {

        return http.build();
    }

    @Bean
    public SecurityFilterChain filterChain2(
            HttpSecurity http
    ) throws Exception {

        return http.build();
    }
}
```

이렇게 작성하면 두 개의 SecurityFilterChain Bean을 등록할 수 있습니다.

여기서 중요한 부분은 `SecurityFilterChain`을 반환하는 메서드가 두 개라는 사실입니다.

```text
filterChain1()
       |
       v
SecurityFilterChain 1
```

```text
filterChain2()
       |
       v
SecurityFilterChain 2
```

두 객체는 Spring Security의 FilterChainProxy에 등록되어 관리됩니다.

다만 이 상태에서는 각 체인에 적용할 요청 경로를 명확하게 지정하지 않았습니다.

이 문제가 이후 중요한 차이를 만들어 냅니다.

---

### FilterChainProxy에서 등록된 SecurityFilterChain 확인

#### 1. FilterChainProxy의 내부 구조

Spring Security의 `FilterChainProxy`는 여러 SecurityFilterChain을 관리합니다.

내부에서는 다음과 같은 형태의 목록을 사용합니다.

```java
List<SecurityFilterChain> filterChains;
```

SecurityFilterChain Bean이 두 개 등록되었다면 일반적으로 다음과 같은 구조를 확인할 수 있습니다.

```text
FilterChainProxy
       |
       v
filterChains
       |
       +-- [0] SecurityFilterChain 1
       |
       +-- [1] SecurityFilterChain 2
```

이제 실제 실행 환경에서 해당 객체들을 확인해 보겠습니다.

#### 2. FilterChainProxy 클래스 확인

IntelliJ에서 다음 클래스를 검색합니다.

```text
FilterChainProxy
```

패키지는 다음과 같습니다.

```java
org.springframework.security.web.FilterChainProxy
```

이후 다음 메서드를 찾습니다.

```java
getFilters(HttpServletRequest request)
```

이 메서드는 현재 요청에 적용할 보안 필터 목록을 선택하는 역할을 수행합니다.

Spring Security 6.2.x의 핵심 동작은 다음과 같습니다.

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

위 코드는 로깅 등 부수적인 부분을 생략하고 핵심 동작을 나타낸 것입니다.

#### 3. Breakpoint 설정

다음 코드에 Breakpoint를 설정합니다.

```java
for (SecurityFilterChain chain : this.filterChains) {
```

이후 Spring Boot 애플리케이션을 Debug 모드로 실행합니다.

HTTP 요청을 보내면 해당 위치에서 실행이 중단될 수 있습니다.

예를 들어 다음과 같이 요청합니다.

```bash
curl -i http://localhost:8080/
```

이제 IntelliJ의 Variables 영역에서 다음 필드를 확인합니다.

```java
this.filterChains
```

두 개의 SecurityFilterChain이 정상적으로 등록되었다면 다음과 같은 형태를 확인할 수 있습니다.

```text
filterChains

size = 2

[0] DefaultSecurityFilterChain

[1] DefaultSecurityFilterChain
```

여기서 중요한 점이 있습니다.

**`size = 2`는 Spring Security 필터가 두 개라는 의미가 아닙니다.**

SecurityFilterChain 객체가 두 개 등록되었다는 의미입니다.

각 SecurityFilterChain 내부에는 여러 개의 보안 필터가 존재할 수 있습니다.

#### 4. SecurityFilterChain 개수와 Security Filter 개수

두 개념을 비교하면 다음과 같습니다.

| 구분 | SecurityFilterChain | Security Filter |
|---|---|---|
| 역할 | 필터들의 집합 | 실제 보안 처리 수행 |
| 대표적인 구현 | DefaultSecurityFilterChain | CsrfFilter, AuthorizationFilter 등 |
| 관리 구조 | FilterChainProxy에서 관리 | SecurityFilterChain 내부에 포함 |
| 개수 | 여러 체인 등록 가능 | 체인마다 여러 필터 존재 |
| 요청 시 동작 | 하나의 체인 선택 | 선택된 체인의 필터들이 실행 |

따라서 다음 구조를 정확하게 구분해야 합니다.

```text
FilterChainProxy
    |
    +-- SecurityFilterChain 1
    |       |
    |       +-- Filter A
    |       +-- Filter B
    |       +-- Filter C
    |
    +-- SecurityFilterChain 2
            |
            +-- Filter D
            +-- Filter E
            +-- Filter F
```

이 구조에서는 SecurityFilterChain이 두 개입니다.

하지만 내부 보안 필터는 총 여섯 개의 항목으로 표현되어 있습니다.

실제로는 각 체인의 설정에 따라 필터 개수가 달라집니다.

---

### 여러 SecurityFilterChain 중 어떤 체인이 실행될까?

#### 1. FilterChainProxy의 선택 기준

앞서 확인한 `getFilters()` 메서드를 다시 살펴보겠습니다.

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

이 코드는 다음 순서로 동작합니다.

먼저 `filterChains`에 등록된 SecurityFilterChain을 순서대로 확인합니다.

현재 요청이 첫 번째 체인에 일치하는지 검사합니다.

```java
chain.matches(request)
```

일치한다면 해당 체인의 필터 목록을 반환합니다.

```java
return chain.getFilters();
```

이때 반복문은 종료됩니다.

다른 SecurityFilterChain은 더 이상 검사하지 않습니다.

첫 번째 체인과 일치하지 않는 경우에만 다음 체인을 검사합니다.

이러한 구조를 **First Match 방식**이라고 이해할 수 있습니다.

#### 2. 여러 SecurityFilterChain은 모두 실행되지 않는다

다음 세 개의 SecurityFilterChain이 있다고 가정하겠습니다.

```text
SecurityFilterChain A
적용 경로: /api/**
```

```text
SecurityFilterChain B
적용 경로: /admin/**
```

```text
SecurityFilterChain C
적용 경로: /**
```

클라이언트가 다음 요청을 보냈습니다.

```http
GET /api/users HTTP/1.1
```

FilterChainProxy는 먼저 SecurityFilterChain A를 검사합니다.

`/api/users`는 `/api/**`에 일치합니다.

따라서 A가 선택됩니다.

```mermaid
flowchart TD
    A["GET /api/users"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain A"]

    C --> D{"요청 일치?"}

    D -->|Yes| E["A의 Security Filters 실행"]

    D -->|No| F["SecurityFilterChain B 확인"]

    F --> G{"요청 일치?"}

    G -->|Yes| H["B의 Security Filters 실행"]

    G -->|No| I["SecurityFilterChain C 확인"]
```

여기서 중요한 점은 A가 선택된 이후 B와 C가 추가로 실행되지 않는다는 것입니다.

즉, 다음과 같은 구조가 아닙니다.

```text
SecurityFilterChain A
         |
         v
SecurityFilterChain B
         |
         v
SecurityFilterChain C
```

실제 구조는 다음과 같습니다.

```text
FilterChainProxy
       |
       v
SecurityFilterChain A 선택
       |
       v
A에 포함된 Filter 실행
```

이 차이를 이해해야 다중 SecurityFilterChain 설정을 올바르게 구성할 수 있습니다.

---

### 문제 상황: 두 SecurityFilterChain이 모든 요청에 매칭되는 경우

#### 1. /user와 /admin을 각각 허용하도록 설정

이제 두 개의 SecurityFilterChain에 서로 다른 인가 정책을 적용해 보겠습니다.

첫 번째 체인에서는 `/user` 경로를 허용합니다.

두 번째 체인에서는 `/admin` 경로를 허용합니다.

다음과 같이 작성할 수 있습니다.

```java
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain1(
            HttpSecurity http
    ) throws Exception {

        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/user").permitAll()
            );

        return http.build();
    }

    @Bean
    public SecurityFilterChain filterChain2(
            HttpSecurity http
    ) throws Exception {

        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/admin").permitAll()
            );

        return http.build();
    }
}
```

이 코드를 처음 보면 다음과 같이 생각할 수 있습니다.

```text
/user 요청
    |
    v
filterChain1
```

```text
/admin 요청
    |
    v
filterChain2
```

하지만 실제 동작은 예상과 다를 수 있습니다.

왜 그럴까요?

**`requestMatchers("/user").permitAll()`은 첫 번째 SecurityFilterChain의 적용 경로를 `/user`로 제한하는 설정이 아니기 때문입니다.**

#### 2. 두 SecurityFilterChain의 기본 매칭 범위

SecurityFilterChain에 별도의 요청 매칭 조건을 설정하지 않았다면 일반적으로 모든 요청에 일치하는 기본 RequestMatcher가 사용됩니다.

개념적으로 다음과 같습니다.

```text
SecurityFilterChain 1

체인 적용 범위: 모든 요청

인가 정책:
    /user → permitAll
```

```text
SecurityFilterChain 2

체인 적용 범위: 모든 요청

인가 정책:
    /admin → permitAll
```

여기서 두 체인은 모두 모든 요청을 대상으로 합니다.

다만 내부 인가 정책이 다를 뿐입니다.

따라서 `/admin` 요청이 들어와도 첫 번째 체인이 선택될 수 있습니다.

#### 3. 실제 요청 처리 흐름

다음 요청이 들어왔다고 가정하겠습니다.

```http
GET /admin HTTP/1.1
```

FilterChainProxy는 먼저 첫 번째 SecurityFilterChain을 확인합니다.

```java
filterChain1.matches(request)
```

첫 번째 체인은 모든 요청에 매칭되므로 `true`를 반환합니다.

```text
filterChain1.matches("/admin")

→ true
```

따라서 첫 번째 SecurityFilterChain이 선택됩니다.

```java
return filterChain1.getFilters();
```

이후 두 번째 체인은 검사하지 않습니다.

그런데 첫 번째 체인의 인가 설정은 다음과 같습니다.

```java
.requestMatchers("/user").permitAll()
```

`/admin`을 허용하는 규칙은 없습니다.

따라서 해당 요청은 첫 번째 체인의 인가 정책에서 처리되며, 개발자가 두 번째 체인에 설정한 `/admin` 허용 규칙은 적용되지 않습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["GET /admin"] --> B["FilterChainProxy"]

    B --> C["filterChain1 검사"]

    C --> D{"SecurityFilterChain 매칭?"}

    D -->|Yes: 모든 요청| E["filterChain1 선택"]

    E --> F["filterChain1 내부 인가 처리"]

    F --> G{"'/user' 규칙에 일치?"}

    G -->|No| H["다른 인가 규칙에 따라 처리"]

    I["filterChain2"] --> J["선택되지 않음"]
```

이것이 다중 SecurityFilterChain을 등록했을 때 발생하기 쉬운 대표적인 설정 오류입니다.

#### 4. 핵심 원인

문제의 원인은 다음 두 가지를 혼동했기 때문입니다.

**SecurityFilterChain을 선택하기 위한 요청 매칭**

**선택된 SecurityFilterChain 내부에서 수행하는 인가 판단**

둘은 서로 다른 작업입니다.

따라서 `/admin`에 대한 `permitAll()` 설정을 두 번째 체인에 작성했다고 해서 `/admin` 요청이 자동으로 두 번째 체인에 전달되는 것은 아닙니다.

---

### securityMatcher()와 requestMatchers()의 차이

이번 주제에서 가장 중요한 개념입니다.

#### 1. securityMatcher()

`securityMatcher()`는 SecurityFilterChain 자체의 적용 범위를 결정합니다.

예를 들어 다음과 같습니다.

```java
http.securityMatcher("/user");
```

이 코드는 해당 SecurityFilterChain이 `/user` 요청에 적용되도록 지정합니다.

따라서 다음과 같이 동작합니다.

```text
GET /user

→ SecurityFilterChain 매칭
```

```text
GET /admin

→ SecurityFilterChain 매칭되지 않음
```

`/admin` 요청은 이 체인을 통과하지 않고 다음 SecurityFilterChain과의 매칭을 시도할 수 있습니다.

#### 2. authorizeHttpRequests().requestMatchers()

반면 다음 코드는 인가 정책입니다.

```java
http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/user").permitAll()
);
```

이 코드는 현재 선택된 SecurityFilterChain 내부에서 `/user`에 대한 접근을 허용합니다.

즉, SecurityFilterChain 자체의 적용 범위를 제한하지는 않습니다.

두 설정을 비교하면 다음과 같습니다.

| 구분 | securityMatcher() | authorizeHttpRequests().requestMatchers() |
|---|---|---|
| 목적 | SecurityFilterChain 선택 | 인가 정책 결정 |
| 적용 단계 | FilterChainProxy의 체인 선택 | 선택된 체인 내부 |
| 주요 질문 | 이 요청에 어떤 체인을 적용할까? | 이 요청을 허용할까? |
| 주요 결과 | SecurityFilterChain 선택 여부 | 접근 허용 또는 거부 |
| 대표적인 예 | `/api/**`는 API 체인 | `/api/public/**`는 permitAll |
| 잘못 설정했을 때 | 의도하지 않은 체인 선택 | 의도하지 않은 접근 허용 또는 거부 |

한 문장으로 정리하면 다음과 같습니다.

**`securityMatcher()`는 어떤 보안 체인을 사용할지 결정하고, `requestMatchers()`는 선택된 체인 안에서 어떤 접근 규칙을 적용할지 결정합니다.**

---

### securityMatcher()를 이용한 문제 해결

#### 1. 첫 번째 체인의 적용 범위 제한

먼저 첫 번째 SecurityFilterChain을 `/user` 경로에만 적용하도록 수정합니다.

```java
@Bean
public SecurityFilterChain filterChain1(
        HttpSecurity http
) throws Exception {

    http
        .securityMatcher("/user")
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/user").permitAll()
        );

    return http.build();
}
```

여기서 중요한 코드는 다음과 같습니다.

```java
.securityMatcher("/user")
```

이제 첫 번째 SecurityFilterChain은 `/user` 요청에만 일치합니다.

따라서 `/admin` 요청이 들어오면 첫 번째 체인을 건너뛰고 다음 체인과의 매칭을 시도합니다.

#### 2. 두 번째 체인의 적용 범위 제한

두 번째 SecurityFilterChain도 `/admin` 요청에만 적용하도록 수정합니다.

```java
@Bean
public SecurityFilterChain filterChain2(
        HttpSecurity http
) throws Exception {

    http
        .securityMatcher("/admin")
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/admin").permitAll()
        );

    return http.build();
}
```

이제 `/admin` 요청은 두 번째 SecurityFilterChain에 일치합니다.

#### 3. 수정 이후 요청 처리 흐름

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["FilterChainProxy"]

    B --> C["filterChain1: /user"]

    C --> D{"요청 경로가 /user인가?"}

    D -->|Yes| E["filterChain1 실행"]

    D -->|No| F["filterChain2: /admin"]

    F --> G{"요청 경로가 /admin인가?"}

    G -->|Yes| H["filterChain2 실행"]

    G -->|No| I["다음 체인 확인"]
```

이제 각각의 SecurityFilterChain이 자신에게 지정된 경로를 처리할 수 있습니다.

#### 4. securityMatchers()와 securityMatcher()의 관계

Spring Security 6.2.x에서는 다음과 같이 작성할 수도 있습니다.

```java
http.securityMatchers(matchers ->
    matchers.requestMatchers("/user")
);
```

이 방식은 여러 RequestMatcher를 설정할 수 있는 Customizer 기반 API입니다.

반면 단일 경로를 지정할 때는 다음과 같이 작성하는 편이 간결합니다.

```java
http.securityMatcher("/user");
```

두 방식 모두 해당 SecurityFilterChain의 적용 범위를 지정하는 데 사용할 수 있습니다.

다만 다음과 같은 매개변수 없는 API는 Spring Security 6.1부터 사용 중단 예정으로 표시되었습니다.

```java
http.securityMatchers();
```

여기서 혼동하면 안 되는 부분이 있습니다.

**`securityMatchers(Customizer)`와 매개변수 없는 `securityMatchers()`는 서로 다른 오버로드입니다.**

Spring Security 6.2.x에서 Customizer를 전달하는 방식은 사용 가능한 API입니다.

단일 경로를 설정한다면 `securityMatcher()`가 더 간결하고 의도를 파악하기 쉽습니다.

---

### 여러 SecurityFilterChain의 실행 순서 설정

#### 1. 왜 순서를 명시해야 할까?

SecurityFilterChain은 순서대로 검사됩니다.

그런데 두 체인의 적용 범위가 겹칠 수 있습니다.

예를 들어 다음과 같습니다.

```text
SecurityFilterChain A

/api/**
```

```text
SecurityFilterChain B

/api/admin/**
```

이때 다음 요청이 들어옵니다.

```http
GET /api/admin/users HTTP/1.1
```

이 요청은 두 패턴에 모두 일치합니다.

따라서 어떤 SecurityFilterChain이 먼저 검사되는지가 중요합니다.

만약 `/api/**` 체인이 먼저 매칭된다면 `/api/admin/**` 체인은 선택되지 않습니다.

이는 관리자 전용 보안 정책이 의도대로 적용되지 않는 문제로 이어질 수 있습니다.

#### 2. @Order를 이용한 우선순위 설정

Spring Security에서는 `@Order`를 이용하여 SecurityFilterChain의 우선순위를 지정할 수 있습니다.

```java
@Bean
@Order(1)
public SecurityFilterChain adminSecurityFilterChain(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

```java
@Bean
@Order(2)
public SecurityFilterChain apiSecurityFilterChain(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

`@Order`에서 숫자가 작을수록 우선순위가 높습니다.

따라서 위 설정에서는 다음 순서로 검사합니다.

```text
1순위

adminSecurityFilterChain
```

```text
2순위

apiSecurityFilterChain
```

중요한 점은 메서드의 작성 순서나 이름만으로 체인 우선순위를 판단하지 않는 것입니다.

여러 체인을 사용할 때는 명시적인 순서 설정이 안전합니다.

#### 3. 구체적인 경로를 먼저 검사한다

다음과 같은 두 체인을 등록한다고 가정하겠습니다.

```java
@Bean
@Order(1)
public SecurityFilterChain adminChain(
        HttpSecurity http
) throws Exception {

    http
        .securityMatcher("/api/admin/**")
        .authorizeHttpRequests(auth -> auth
            .anyRequest().hasRole("ADMIN")
        );

    return http.build();
}
```

```java
@Bean
@Order(2)
public SecurityFilterChain apiChain(
        HttpSecurity http
) throws Exception {

    http
        .securityMatcher("/api/**")
        .authorizeHttpRequests(auth -> auth
            .anyRequest().authenticated()
        );

    return http.build();
}
```

이제 `/api/admin/users` 요청이 들어오면 관리자 체인이 먼저 검사됩니다.

관리자 체인의 RequestMatcher에 일치하므로 관리자 정책이 적용됩니다.

반면 `/api/products` 요청은 관리자 체인에 일치하지 않으므로 일반 API 체인이 선택됩니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["관리자 체인: /api/admin/**"]

    B --> C{"일치?"}

    C -->|Yes| D["관리자 권한 검사"]

    C -->|No| E["일반 API 체인: /api/**"]

    E --> F{"일치?"}

    F -->|Yes| G["사용자 인증 검사"]

    F -->|No| H["다음 체인 확인"]
```

이렇게 하면 요청 경로의 구체성과 체인 우선순위를 일관되게 관리할 수 있습니다.

---

### Spring Security 6.x 전체 구현 예제

이번에는 실제 실행할 수 있는 형태로 세 개의 SecurityFilterChain을 구성하겠습니다.

첫 번째 체인은 `/user` 요청을 처리합니다.

두 번째 체인은 `/admin` 요청을 처리합니다.

세 번째 체인은 그 외 요청에 대한 기본 보안 정책을 담당합니다.

여기서는 체인 선택 원리를 확인하기 위해 `/user`와 `/admin`을 모두 `permitAll()`로 설정합니다.

**이 설정은 체인 동작을 확인하기 위한 예제이며, 실제 관리자 API에 그대로 적용해서는 안 됩니다.**

#### 1. SecurityConfig.java

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.annotation.Order;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;

import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    /**
     * /user 요청 처리
     */
    @Bean
    @Order(1)
    public SecurityFilterChain userSecurityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            .securityMatcher("/user")

            .authorizeHttpRequests(auth -> auth
                .anyRequest().permitAll()
            );

        return http.build();
    }

    /**
     * /admin 요청 처리
     *
     * 체인 선택 확인을 위한 설정
     */
    @Bean
    @Order(2)
    public SecurityFilterChain adminSecurityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            .securityMatcher("/admin")

            .authorizeHttpRequests(auth -> auth
                .anyRequest().permitAll()
            );

        return http.build();
    }

    /**
     * 그 외 요청 처리
     */
    @Bean
    @Order(3)
    public SecurityFilterChain defaultSecurityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/img/**").permitAll()
                .anyRequest().denyAll()
            );

        return http.build();
    }
}
```

이 설정에서는 세 개의 SecurityFilterChain이 등록됩니다.

```text
FilterChainProxy
       |
       +-- [0] userSecurityFilterChain
       |       |
       |       +-- /user
       |
       +-- [1] adminSecurityFilterChain
       |       |
       |       +-- /admin
       |
       +-- [2] defaultSecurityFilterChain
               |
               +-- 나머지 요청
```

여기서 중요한 부분은 세 번째 체인입니다.

첫 번째와 두 번째 체인에 일치하지 않는 요청도 기본 체인에서 처리하도록 구성했습니다.

이렇게 하면 의도하지 않게 Spring Security의 보안 처리 대상에서 제외되는 요청을 줄일 수 있습니다.

#### 2. Controller 구현

다음 Controller를 추가하겠습니다.

```java
package com.example.demo.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MainController {

    @GetMapping("/user")
    public String user() {

        return "User API";
    }

    @GetMapping("/admin")
    public String admin() {

        return "Admin API";
    }
}
```

이제 두 API를 호출하여 어떤 SecurityFilterChain이 적용되는지 확인할 수 있습니다.

#### 3. /user 요청 테스트

다음 명령어를 실행합니다.

```bash
curl -i http://localhost:8080/user
```

이 명령어는 `/user` 경로에 GET 요청을 보내고 HTTP 응답 헤더와 본문을 출력합니다.

예상 응답은 다음과 같습니다.

```http
HTTP/1.1 200 OK
Content-Type: text/plain;charset=UTF-8

User API
```

요청은 첫 번째 SecurityFilterChain에 일치합니다.

```text
/user
   |
   v
userSecurityFilterChain
   |
   v
permitAll()
   |
   v
Controller
```

#### 4. /admin 요청 테스트

다음 명령어를 실행합니다.

```bash
curl -i http://localhost:8080/admin
```

예상 응답은 다음과 같습니다.

```http
HTTP/1.1 200 OK
Content-Type: text/plain;charset=UTF-8

Admin API
```

이 요청은 첫 번째 SecurityFilterChain에 일치하지 않습니다.

따라서 두 번째 SecurityFilterChain이 선택됩니다.

```text
/admin
   |
   v
userSecurityFilterChain
   |
   +-- 매칭 실패
   |
   v
adminSecurityFilterChain
   |
   +-- 매칭 성공
   |
   v
permitAll()
   |
   v
Controller
```

#### 5. 그 외 요청 테스트

이번에는 등록되지 않은 요청 경로로 접근합니다.

```bash
curl -i http://localhost:8080/unknown
```

이 요청은 `/user`와 `/admin` 체인에 일치하지 않습니다.

따라서 기본 SecurityFilterChain이 선택됩니다.

```java
.anyRequest().denyAll()
```

해당 설정에 의해 접근이 거부됩니다.

구체적인 HTTP 응답 상태와 본문은 인증 진입점 및 예외 처리 설정에 따라 달라질 수 있습니다.

#### 6. 테스트 결과 비교

| 요청 | 선택되는 체인 | 인가 정책 | 결과 |
|---|---|---|---|
| `/user` | User Chain | permitAll | 200 |
| `/admin` | Admin Chain | permitAll | 200 |
| `/unknown` | Default Chain | denyAll | 접근 거부 |
| `/img/logo.png` | Default Chain | permitAll | 정적 파일 존재 여부에 따라 응답 |

여기서 `/img/logo.png`에 `permitAll()`을 적용했다고 해서 실제 이미지 파일이 자동으로 생성되는 것은 아닙니다.

해당 경로의 리소스가 실제로 존재하지 않는다면 HTTP 404가 반환될 수 있습니다.

인가 허용과 리소스 존재 여부 역시 별개의 개념입니다.

---

### 실제 관리자 API에서는 어떻게 설정해야 할까?

앞선 예제에서는 체인 선택 과정을 확인하기 위해 `/admin`을 `permitAll()`로 설정했습니다.

하지만 실제 관리자 API에서는 인증과 관리자 권한 검증이 필요합니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
@Bean
@Order(1)
public SecurityFilterChain adminSecurityFilterChain(
        HttpSecurity http
) throws Exception {

    http
        .securityMatcher("/admin/**")

        .authorizeHttpRequests(auth -> auth
            .anyRequest().hasRole("ADMIN")
        );

    return http.build();
}
```

여기서는 두 가지 조건을 구분할 수 있습니다.

첫 번째는 다음 설정입니다.

```java
.securityMatcher("/admin/**")
```

관리자 경로를 이 SecurityFilterChain의 적용 대상으로 지정합니다.

두 번째는 다음 설정입니다.

```java
.anyRequest().hasRole("ADMIN")
```

선택된 체인에 속한 요청에 대해 관리자 권한을 요구합니다.

단, 실제 인증을 수행할 인증 필터나 인증 정보의 구성도 필요합니다.

`hasRole("ADMIN")` 설정만으로 사용자 인증 기능이 자동으로 완성되는 것은 아닙니다.

이처럼 체인 매칭, 사용자 인증, 접근 권한 검증을 각각 구분해서 설계해야 합니다.

---

### 특정 요청을 Spring Security 필터에서 제외하기

이번에는 정적 리소스에 대한 설정을 살펴보겠습니다.

#### 1. 정적 리소스란?

정적 리소스는 서버가 별도의 비즈니스 로직 처리 없이 제공하는 파일을 의미합니다.

대표적으로 다음과 같습니다.

```text
이미지 파일

CSS 파일

JavaScript 파일

폰트 파일

아이콘 파일
```

Spring Boot에서는 다음과 같은 경로에 정적 리소스를 배치할 수 있습니다.

```text
src/main/resources/static
    |
    +-- img
    |    |
    |    +-- logo.png
    |
    +-- css
    |    |
    |    +-- main.css
    |
    +-- js
         |
         +-- app.js
```

예를 들어 다음 주소로 이미지를 요청할 수 있습니다.

```http
GET /img/logo.png HTTP/1.1
```

이러한 요청은 일반적인 사용자 인증이 필요하지 않을 수 있습니다.

따라서 정적 리소스를 인증 없이 제공하는 정책을 구성할 수 있습니다.

#### 2. WebSecurityCustomizer란?

Spring Security에서는 `WebSecurityCustomizer`를 통해 웹 보안 구성을 커스터마이징할 수 있습니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.config.annotation.web.configuration.WebSecurityCustomizer
```

다음과 같이 Bean으로 등록할 수 있습니다.

```java
@Bean
public WebSecurityCustomizer webSecurityCustomizer() {

    return web -> web.ignoring()
            .requestMatchers("/img/**");
}
```

이 코드는 `/img/**`에 해당하는 요청을 Spring Security 보안 필터 처리에서 제외하도록 설정합니다.

예를 들어 다음 경로에 적용됩니다.

```text
/img/logo.png

/img/banner.jpg

/img/icons/home.svg
```

#### 3. ignoring()의 내부 동작

Spring Security 6.2.x에서 `web.ignoring()`으로 지정한 요청은 내부적으로 보안 필터 목록이 비어 있는 SecurityFilterChain을 통해 처리할 수 있습니다.

개념적으로 다음과 같습니다.

```text
FilterChainProxy
       |
       +-- [0] Ignored SecurityFilterChain
       |       |
       |       +-- RequestMatcher: /img/**
       |       |
       |       +-- Security Filters: 없음
       |
       +-- [1] 일반 SecurityFilterChain
               |
               +-- Security Filters
```

클라이언트가 다음 요청을 보냈다고 가정하겠습니다.

```http
GET /img/logo.png HTTP/1.1
```

FilterChainProxy는 먼저 이미지 요청에 매칭되는 체인을 확인합니다.

해당 체인과 일치한다면 보안 필터 목록이 비어 있으므로 Spring Security의 개별 보안 필터를 실행하지 않고 후속 Servlet 처리로 진행합니다.

```mermaid
flowchart TD
    A["GET /img/logo.png"] --> B["FilterChainProxy"]

    B --> C["Ignored SecurityFilterChain"]

    C --> D{"'/img/**' 일치?"}

    D -->|Yes| E["Security Filter 실행하지 않음"]

    E --> F["Servlet 요청 처리"]

    F --> G["정적 리소스 반환"]

    D -->|No| H["다음 SecurityFilterChain 확인"]
```

여기서 주의할 점이 있습니다.

**Spring Security 필터를 제외한다고 해서 Servlet Container의 모든 Filter까지 생략되는 것은 아닙니다.**

예를 들어 일반 Servlet Filter로 등록된 로깅 필터나 인코딩 필터는 여전히 실행될 수 있습니다.

`web.ignoring()`은 Spring Security 보안 처리 범위에 영향을 주는 설정입니다.

---

### web.ignoring()과 permitAll()의 차이

두 기능은 결과적으로 인증 없이 리소스에 접근하도록 만드는 데 사용할 수 있습니다.

하지만 내부 동작은 다릅니다.

#### 1. web.ignoring()

```java
@Bean
public WebSecurityCustomizer webSecurityCustomizer() {

    return web -> web.ignoring()
            .requestMatchers("/img/**");
}
```

이 설정에서는 해당 요청이 Spring Security 보안 필터들을 거치지 않습니다.

따라서 다음과 같은 보안 처리도 적용되지 않을 수 있습니다.

```text
Spring Security 보안 응답 헤더

SecurityContext 관련 처리

CSRF 관련 처리

기타 Spring Security 보안 필터
```

정적 리소스에는 인증이 필요하지 않더라도, 일부 보안 응답 헤더는 유지하는 것이 좋을 수 있습니다.

#### 2. permitAll()

반면 다음과 같이 설정할 수 있습니다.

```java
http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/img/**").permitAll()
    .anyRequest().authenticated()
);
```

이 설정은 해당 요청을 Spring Security의 보안 필터 체인에서 제외하지 않습니다.

보안 필터들은 설정에 따라 실행되고, 최종 인가 단계에서 해당 요청의 접근을 허용합니다.

```text
GET /img/logo.png
       |
       v
Spring Security FilterChain
       |
       v
보안 필터 실행
       |
       v
AuthorizationFilter
       |
       v
permitAll()
       |
       v
정적 리소스 처리
```

두 방식을 비교하면 다음과 같습니다.

| 항목 | web.ignoring() | permitAll() |
|---|---|---|
| Spring Security 필터 실행 | 생략 | 적용되는 필터 실행 |
| 인증 필요 여부 | 인증 검사 대상에서 제외 | 인가 정책상 허용 |
| Spring Security 보안 응답 헤더 | 적용되지 않을 수 있음 | 적용 가능 |
| SecurityContext 관련 처리 | 생략 | 설정에 따라 수행 |
| 적용 대상 | 보안 필터 전체 제외가 필요한 요청 | 공개 API 및 정적 리소스 |
| 일반적인 권장 방향 | 제한적으로 사용 | 우선 고려 |

#### 3. 어떤 방식을 사용하는 것이 좋을까?

Spring Security 공식 문서는 일반적으로 **`web.ignoring()`보다 `permitAll()`을 우선 고려할 것**을 권장합니다.

그 이유는 인증이 필요하지 않은 정적 리소스라도 보안 응답 헤더 등의 처리를 유지하는 것이 유리할 수 있기 때문입니다.

또한 `permitAll()`을 적용한다고 해서 반드시 모든 요청마다 사용자 인증 정보를 조회하는 것은 아닙니다.

따라서 단순히 성능을 높이기 위해 정적 리소스를 무조건 `ignoring()` 처리하는 방식은 신중하게 선택해야 합니다.

다만 애플리케이션 구조상 Spring Security 필터를 완전히 적용하지 않아야 하는 요청이라면 `web.ignoring()`을 사용할 수 있습니다.

중요한 것은 두 방식의 차이를 이해하고 선택하는 것입니다.

---

### securityMatcher(), requestMatchers(), ignoring() 비교

지금까지 살펴본 세 가지 설정을 한 번에 비교해 보겠습니다.

| 구분 | securityMatcher() | authorizeHttpRequests().requestMatchers() | web.ignoring() |
|---|---|---|---|
| 주요 목적 | 체인 적용 범위 설정 | 인가 정책 설정 | 보안 필터 처리 제외 |
| 적용 시점 | 체인 선택 | 선택된 체인 내부 | 보안 필터 적용 범위 결정 |
| FilterChainProxy의 선택에 영향 | O | X | O |
| Security Filter 실행 | 선택된 체인의 필터 실행 | 실행 | 일반적으로 생략 |
| 대표적인 사용 | `/api/**` | `/api/public/**` | 일부 정적 리소스 |
| 주요 위험 | 체인 매칭 누락 | 잘못된 접근 정책 | 보안 처리 누락 |

이 차이를 구조로 나타내면 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B{"web.ignoring 대상?"}

    B -->|Yes| C["Spring Security 필터 생략"]

    B -->|No| D["FilterChainProxy"]

    D --> E["securityMatcher로 체인 선택"]

    E --> F["선택된 SecurityFilterChain"]

    F --> G["Security Filters 실행"]

    G --> H["requestMatchers로 인가 판단"]

    H --> I{"접근 허용?"}

    I -->|Yes| J["Controller 또는 정적 리소스"]

    I -->|No| K["접근 거부"]

    C --> J
```

이 구조는 개념을 이해하기 위한 단순화된 표현입니다.

실제 Spring Security 6.2.x에서는 `web.ignoring()`으로 지정한 요청도 필터 목록이 비어 있는 체인을 통해 처리될 수 있습니다.

따라서 `ignoring()`을 FilterChainProxy 자체가 전혀 관여하지 않는 구조로 이해해서는 안 됩니다.

---

### 구조

#### 1. SecurityFilterChain 등록과 요청 선택 과정

애플리케이션 시작 시 SecurityFilterChain Bean이 생성되고 FilterChainProxy에 등록됩니다.

이후 HTTP 요청이 들어오면 FilterChainProxy가 해당 요청에 적합한 체인을 선택합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant D as DelegatingFilterProxy
    participant P as FilterChainProxy
    participant S1 as SecurityFilterChain 1
    participant S2 as SecurityFilterChain 2
    participant F as Security Filters
    participant M as DispatcherServlet

    C->>D: HTTP 요청

    D->>P: doFilter()

    P->>S1: matches(request)

    S1-->>P: false

    P->>S2: matches(request)

    S2-->>P: true

    P->>S2: getFilters()

    S2-->>P: List of Filters

    P->>F: 선택된 보안 필터 실행

    F->>F: 인증 및 인가 처리

    alt 접근 허용
        F->>M: 후속 요청 처리
        M-->>F: 응답
        F-->>P: 처리 반환
        P-->>D: 처리 반환
        D-->>C: HTTP 응답
    else 접근 거부
        F-->>P: 인증 또는 인가 실패 처리
        P-->>D: 처리 반환
        D-->>C: 오류 응답
    end
```

이 구조에서는 `S1`과 `S2`가 모두 실행되는 것이 아닙니다.

`S1`에 일치하지 않기 때문에 `S2`를 확인한 것입니다.

그리고 `S2`와 일치한 이후에는 해당 체인의 필터 목록만 실행합니다.

#### 2. @Order와 securityMatcher의 관계

SecurityFilterChain을 여러 개 등록했다면 다음 두 조건을 함께 고려해야 합니다.

```text
@Order

→ 어떤 체인을 먼저 검사할 것인가?
```

```text
securityMatcher

→ 해당 체인이 어떤 요청에 일치하는가?
```

예를 들어 다음과 같습니다.

```text
@Order(1)

SecurityFilterChain A

/admin/**
```

```text
@Order(2)

SecurityFilterChain B

/api/**
```

```text
@Order(3)

SecurityFilterChain C

모든 요청
```

FilterChainProxy는 A부터 검사합니다.

A가 일치하지 않으면 B를 검사합니다.

B도 일치하지 않으면 C를 검사합니다.

따라서 `@Order`와 `securityMatcher()`는 각각 독립적인 역할을 수행하면서 함께 체인 선택 결과를 결정합니다.

---

### 실무에서의 활용

#### 1. 사용자 API와 관리자 API는 체인 우선순위를 명확하게 분리한다

실제 서비스에서 다음과 같은 경로를 사용한다고 가정하겠습니다.

```text
/api/users/**

/api/admin/**
```

두 요청은 모두 `/api/**`에 포함됩니다.

따라서 관리자 체인을 일반 API 체인보다 먼저 검사하도록 구성하는 것이 중요합니다.

```java
@Bean
@Order(1)
public SecurityFilterChain adminChain(
        HttpSecurity http
) throws Exception {

    http
        .securityMatcher("/api/admin/**")
        .authorizeHttpRequests(auth -> auth
            .anyRequest().hasRole("ADMIN")
        );

    return http.build();
}
```

```java
@Bean
@Order(2)
public SecurityFilterChain apiChain(
        HttpSecurity http
) throws Exception {

    http
        .securityMatcher("/api/**")
        .authorizeHttpRequests(auth -> auth
            .anyRequest().authenticated()
        );

    return http.build();
}
```

이렇게 하면 관리자 API에 일반 사용자 인증 정책만 적용되는 문제를 방지하는 데 도움이 됩니다.

다만 실제 운영에서는 관리자 인증에 필요한 Authentication 구성도 함께 제공해야 합니다.

#### 2. 기본 SecurityFilterChain을 두어 매칭되지 않는 요청을 보호한다

SecurityFilterChain을 여러 개 등록할 때 가장 주의해야 할 문제 중 하나는 모든 체인에서 제외되는 요청입니다.

예를 들어 다음 두 체인만 존재한다고 가정하겠습니다.

```text
SecurityFilterChain A

/api/**
```

```text
SecurityFilterChain B

/admin/**
```

이때 다음 요청이 들어옵니다.

```http
GET /internal/debug HTTP/1.1
```

두 체인 모두 해당 요청과 일치하지 않습니다.

다른 SecurityFilterChain이 존재하지 않는다면 이 요청은 Spring Security의 보안 필터 없이 후속 처리로 진행할 수 있습니다.

이는 의도하지 않은 보안 누락으로 이어질 수 있습니다.

따라서 다음과 같이 기본 체인을 구성하는 것이 좋습니다.

```java
@Bean
@Order(3)
public SecurityFilterChain defaultChain(
        HttpSecurity http
) throws Exception {

    http.authorizeHttpRequests(auth -> auth
        .anyRequest().denyAll()
    );

    return http.build();
}
```

이렇게 하면 별도로 허용하지 않은 요청을 기본적으로 거부하도록 구성할 수 있습니다.

#### 3. 로그인과 로그아웃 경로도 체인 적용 범위에 포함되어야 한다

특정 SecurityFilterChain의 적용 범위를 다음과 같이 설정했다고 가정하겠습니다.

```java
.securityMatcher("/api/**")
```

그런데 해당 체인에서 로그인 기능을 활성화했습니다.

로그인 처리 경로는 `/login`이라고 가정하겠습니다.

이 경우 `/login`은 `/api/**`에 포함되지 않습니다.

따라서 해당 요청이 기대한 SecurityFilterChain에 매칭되지 않을 수 있습니다.

```text
SecurityFilterChain

적용 경로: /api/**
```

```text
로그인 요청

POST /login
```

두 경로는 일치하지 않습니다.

따라서 인증 기능을 활성화했다고 해서 관련 엔드포인트가 자동으로 해당 체인의 적용 범위에 포함되는 것은 아닙니다.

로그인, 로그아웃, OAuth2 인증 시작 및 콜백 등 프레임워크가 제공하는 인증 경로도 실제 SecurityFilterChain의 매칭 범위에 포함되는지 확인해야 합니다.

#### 4. permitAll()을 설정해도 사용자 정의 JWTFilter는 실행될 수 있다

다음 설정이 있다고 가정하겠습니다.

```java
.authorizeHttpRequests(auth -> auth
    .requestMatchers("/api/public/**").permitAll()
    .anyRequest().authenticated()
)
```

그런데 같은 SecurityFilterChain에 사용자 정의 JWTFilter가 등록되어 있습니다.

```java
http.addFilterBefore(
    jwtFilter,
    UsernamePasswordAuthenticationFilter.class
);
```

이 경우 `/api/public/**` 요청도 JWTFilter를 통과할 수 있습니다.

따라서 JWTFilter가 만료된 Access Token을 발견했을 때 요청을 거부하도록 구현되어 있다면 공개 API에서도 인증 오류가 발생할 수 있습니다.

이 문제를 해결하려면 필터의 적용 정책을 별도로 검토해야 합니다.

예를 들어 `OncePerRequestFilter`를 사용한다면 다음과 같이 구현할 수 있습니다.

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    String path = request.getServletPath();

    return path.startsWith("/api/public/");
}
```

다만 공개 API에서 유효한 토큰이 있으면 사용자별 응답을 제공하는 구조라면 JWTFilter를 무조건 제외하는 것이 적절하지 않을 수도 있습니다.

중요한 것은 인증이 선택 사항인 요청과 반드시 인증이 필요한 요청을 구분하는 것입니다.

#### 5. @Order만 지정했다고 문제가 해결되는 것은 아니다

두 체인에 다음과 같이 우선순위를 지정했다고 가정하겠습니다.

```java
@Order(1)
```

```java
@Order(2)
```

하지만 두 체인 모두 모든 요청에 매칭된다면 어떻게 될까요?

첫 번째 체인이 모든 요청을 처리하므로 두 번째 체인은 선택되지 않습니다.

```text
@Order(1)

Matcher: 모든 요청
```

```text
@Order(2)

Matcher: 모든 요청
```

이 상태에서는 단순히 우선순위를 지정해도 두 번째 체인이 실행되지 않는 문제가 해결되지 않습니다.

따라서 `@Order`와 `securityMatcher()`를 함께 설정해야 합니다.

**우선순위는 검사 순서를 정할 뿐, 체인의 적용 범위를 자동으로 분리하지 않습니다.**

#### 6. securityMatcher()의 경로 범위를 정확하게 지정한다

다음 설정을 살펴보겠습니다.

```java
.securityMatcher("/user")
```

이 설정은 `/user` 경로를 대상으로 합니다.

반면 다음 설정은 하위 경로까지 포함하는 패턴으로 사용할 수 있습니다.

```java
.securityMatcher("/user/**")
```

예를 들어 다음 요청을 처리해야 한다면,

```text
/user/profile

/user/orders

/user/settings
```

체인의 적용 범위를 하위 경로까지 포함하도록 구성해야 합니다.

또한 Servlet Path, Context Path, 사용하는 RequestMatcher 구현에 따라 경로 매칭의 세부 동작이 달라질 수 있습니다.

따라서 실제 애플리케이션의 경로 구조와 일치하는지 확인해야 합니다.

#### 7. SecurityFilterChain의 개수보다 책임 분리가 중요하다

서비스가 커진다고 해서 반드시 SecurityFilterChain을 많이 만들어야 하는 것은 아닙니다.

예를 들어 다음과 같은 요청들이 있다고 가정하겠습니다.

```text
/api/users/**

/api/products/**

/api/orders/**
```

모두 동일한 JWT 인증 방식을 사용한다면 하나의 API SecurityFilterChain에서 처리해도 됩니다.

반면 다음처럼 인증 방식 자체가 다르다면 분리할 이유가 생깁니다.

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

```text
/internal/**
    |
    v
내부 서비스 인증
```

SecurityFilterChain을 분리하는 목적은 체인의 개수를 늘리는 것이 아닙니다.

**서로 다른 보안 요구사항을 명확하게 구분하고 관리하기 위한 것입니다.**

#### 8. 여러 체인을 등록했다고 모든 보안 필터가 중복 실행되는 것은 아니다

세 개의 SecurityFilterChain이 있다고 가정하겠습니다.

```text
SecurityFilterChain A

SecurityFilterChain B

SecurityFilterChain C
```

각 체인에는 여러 보안 필터가 등록되어 있습니다.

하지만 하나의 요청은 처음 일치하는 체인 하나를 선택합니다.

따라서 모든 체인의 내부 필터를 순차적으로 실행하는 것은 아닙니다.

다만 FilterChainProxy는 선택할 체인을 찾기 위해 등록된 SecurityFilterChain들의 RequestMatcher를 순서대로 검사할 수 있습니다.

즉, **체인 매칭 과정의 비용과 실제 보안 필터 실행 비용은 구분해서 이해해야 합니다.**

보안 체인을 많이 등록했다고 해서 모든 체인의 필터가 실행되는 것은 아니지만, 불필요하게 복잡한 매칭 조건을 늘리면 구성과 분석의 복잡도가 증가할 수 있습니다.

#### 9. FilterChainProxy를 디버깅의 시작점으로 활용한다

특정 SecurityFilterChain이 실행되지 않는 문제가 발생했다고 가정하겠습니다.

이때 각 JWTFilter나 인증 필터에만 Breakpoint를 설정하면 원인을 찾기 어려울 수 있습니다.

해당 필터가 등록된 체인이 애초에 선택되지 않았을 수도 있기 때문입니다.

따라서 다음 순서로 확인하는 것이 좋습니다.

```text
HTTP 요청
    |
    v
FilterChainProxy
    |
    v
filterChains 목록 확인
    |
    v
SecurityFilterChain 순서 확인
    |
    v
RequestMatcher 확인
    |
    v
선택된 SecurityFilterChain 확인
    |
    v
내부 Security Filter 확인
```

이렇게 하면 문제를 체인 선택 단계와 실제 보안 필터 실행 단계로 나누어 분석할 수 있습니다.

#### 10. Spring Security DEBUG 및 TRACE 로그를 활용한다

Spring Security에서는 로그 설정을 통해 보안 필터 구성과 실행 흐름을 확인할 수 있습니다.

다음과 같이 설정할 수 있습니다.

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

로그에서는 현재 SecurityFilterChain에 등록된 필터 목록을 확인할 수 있습니다.

예를 들어 다음과 같은 형태입니다.

```text
Will secure any request with [
    SecurityContextHolderFilter,
    CsrfFilter,
    LogoutFilter,
    UsernamePasswordAuthenticationFilter,
    AnonymousAuthenticationFilter,
    ExceptionTranslationFilter,
    AuthorizationFilter
]
```

실제 필터 목록은 Spring Security 버전과 활성화한 인증 방식에 따라 달라집니다.

또한 여러 SecurityFilterChain이 존재한다면 각 체인의 적용 조건을 함께 확인하는 것이 좋습니다.

TRACE 로그는 출력량이 많아질 수 있으므로 운영 환경에서는 사용 범위를 제한해야 합니다.

#### 11. 필터 체인 순서를 변경할 때는 접근 제어 회귀 테스트를 수행한다

예를 들어 기존 설정은 다음과 같다고 가정하겠습니다.

```text
1순위: /admin/**

2순위: /api/**

3순위: /**
```

그런데 새로운 기능을 추가하면서 다음과 같이 변경했습니다.

```text
1순위: /api/**

2순위: /admin/**

3순위: /**
```

`/admin/**`과 `/api/**`가 전혀 겹치지 않는다면 문제가 없을 수 있습니다.

하지만 `/api/admin/**`처럼 요청 범위가 포함 관계를 가지는 경우에는 결과가 달라질 수 있습니다.

따라서 다음 항목들을 확인해야 합니다.

| 테스트 상황 | 확인 목적 |
|---|---|
| 일반 API 비인증 요청 | 인증 없이 접근할 수 없는지 |
| 일반 API 인증 요청 | 정상 인증되는지 |
| 관리자 API 일반 사용자 요청 | 관리자 접근이 거부되는지 |
| 관리자 API 관리자 요청 | 정상 접근되는지 |
| 공개 API 요청 | 인증 없이 접근 가능한지 |
| 매칭되지 않는 경로 | 기본적으로 거부되는지 |
| 정적 리소스 요청 | 정상 제공되는지 |

이러한 테스트는 체인 선택과 인가 정책의 오류를 조기에 발견하는 데 도움이 됩니다.

#### 12. 인증 방식별로 SecurityFilterChain을 분리하더라도 공통 보안 정책은 확인해야 한다

여러 SecurityFilterChain으로 인증 방식을 분리하면 서로 다른 요청에 독립적인 정책을 적용할 수 있습니다.

하지만 각 체인마다 필요한 보안 설정이 빠지지 않았는지 확인해야 합니다.

예를 들어 다음과 같은 설정이 있을 수 있습니다.

```text
API SecurityFilterChain

JWT 인증
```

```text
Web SecurityFilterChain

Form Login
```

두 체인의 인증 방식은 다르지만 보안 응답 헤더, CORS, CSRF, 세션 정책 등은 각각의 요구사항에 따라 검토해야 합니다.

특히 특정 체인에서 CSRF를 비활성화했다고 해서 모든 체인에서 동일한 정책이 적용된다고 가정해서는 안 됩니다.

SecurityFilterChain은 요청 영역별로 보안 구성을 분리하는 기능이므로 각 체인의 정책을 독립적으로 점검해야 합니다.

---

### 테스트 시나리오

SecurityFilterChain을 여러 개 등록했다면 다음 상황을 확인하는 것이 좋습니다.

| 번호 | 테스트 상황 | 기대 결과 |
|---|---|---|
| 1 | SecurityFilterChain 하나 등록 | FilterChainProxy에 체인 등록 |
| 2 | SecurityFilterChain 두 개 등록 | 두 체인 확인 |
| 3 | 두 체인 모두 모든 요청에 매칭 | 첫 번째 체인이 선택됨 |
| 4 | 첫 번째 체인에만 `/user` 매칭 설정 | `/user`는 첫 번째 체인 선택 |
| 5 | 두 번째 체인에만 `/admin` 매칭 설정 | `/admin`은 두 번째 체인 선택 |
| 6 | `/api/**`와 `/api/admin/**` 경로 중복 | 우선순위 높은 체인 선택 |
| 7 | `@Order` 변경 | 변경된 순서에 따라 매칭 |
| 8 | 어떤 체인에도 매칭되지 않는 요청 | 기본 체인 유무 확인 |
| 9 | `permitAll()` 적용 | 인가 허용, 보안 필터는 실행 가능 |
| 10 | `web.ignoring()` 적용 | Spring Security 필터 실행 제외 |
| 11 | 사용자 정의 JWTFilter 등록 | 선택된 체인에 필터 존재 |
| 12 | 공개 API에서 JWTFilter 실행 | 필터 적용 정책에 따라 처리 |
| 13 | 정적 리소스 존재 | 정상 제공 |
| 14 | 정적 리소스 없음 | 인증 허용과 관계없이 404 가능 |
| 15 | 로그인 경로가 체인 범위 밖에 존재 | 로그인 필터 적용 여부 확인 |
| 16 | 관리자 경로에 잘못된 체인이 선택 | 보안 정책 오류 탐지 |

특히 중요한 것은 3번, 6번, 8번입니다.

이 세 가지 상황은 SecurityFilterChain의 적용 범위와 우선순위를 잘못 설정했을 때 발생할 수 있는 대표적인 문제입니다.

---

### 정리

Spring Security는 Servlet Filter 기반으로 인증 및 인가 기능을 제공합니다.

HTTP 요청이 들어오면 `DelegatingFilterProxy`를 통해 Spring Security의 `FilterChainProxy`가 실행됩니다.

FilterChainProxy는 등록된 여러 SecurityFilterChain 중 현재 요청에 적합한 체인을 선택합니다.

각 SecurityFilterChain에는 RequestMatcher와 여러 보안 필터가 포함되어 있습니다.

SecurityFilterChain은 다음과 같이 Bean으로 등록할 수 있습니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    return http.build();
}
```

하나의 애플리케이션에는 여러 SecurityFilterChain을 등록할 수 있습니다.

하지만 여러 체인을 등록했다고 해서 하나의 HTTP 요청이 모든 SecurityFilterChain을 순서대로 통과하는 것은 아닙니다.

FilterChainProxy는 등록된 체인들을 순서대로 검사하고 **처음 일치하는 체인 하나를 선택합니다.**

핵심 동작은 다음과 같습니다.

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

따라서 SecurityFilterChain을 여러 개 등록할 때는 요청 매칭 조건을 정확하게 설정해야 합니다.

특히 다음 두 메서드의 역할을 구분해야 합니다.

```java
.securityMatcher("/api/**")
```

위 코드는 SecurityFilterChain 자체의 적용 범위를 결정합니다.

반면 다음 코드는 선택된 체인 내부의 인가 정책을 설정합니다.

```java
.authorizeHttpRequests(auth -> auth
    .requestMatchers("/api/public/**").permitAll()
    .anyRequest().authenticated()
)
```

두 메서드의 차이를 이해하지 못하면 여러 SecurityFilterChain을 등록했더라도 첫 번째 체인이 모든 요청을 처리하는 문제가 발생할 수 있습니다.

또한 여러 체인의 적용 범위가 겹치는 경우에는 `@Order`를 이용하여 우선순위를 지정해야 합니다.

```java
@Order(1)
```

숫자가 작을수록 먼저 검사됩니다.

다만 `@Order`만 설정한다고 해서 체인의 적용 범위가 자동으로 분리되는 것은 아닙니다.

따라서 `securityMatcher()`와 함께 설정해야 합니다.

정적 리소스를 처리할 때는 다음 방식도 사용할 수 있습니다.

```java
@Bean
public WebSecurityCustomizer webSecurityCustomizer() {

    return web -> web.ignoring()
            .requestMatchers("/img/**");
}
```

이 설정은 특정 요청에 Spring Security 보안 필터를 적용하지 않도록 구성합니다.

하지만 이러한 방식은 보안 응답 헤더 등의 처리도 제외할 수 있으므로 일반적으로 `permitAll()`을 우선 고려하는 것이 좋습니다.

최종적으로 SecurityFilterChain의 설정은 다음 세 가지 단계로 이해할 수 있습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["FilterChainProxy"]

    B --> C["@Order 기준으로 체인 검사"]

    C --> D["securityMatcher로 적용 체인 선택"]

    D --> E["SecurityFilterChain"]

    E --> F["등록된 Security Filter 실행"]

    F --> G["requestMatchers로 인가 정책 판단"]

    G --> H{"접근 허용?"}

    H -->|Yes| I["Controller 실행"]

    H -->|No| J["접근 거부"]
```

이 구조에서 각각의 역할은 다음과 같습니다.

**`@Order`는 어떤 SecurityFilterChain을 먼저 검사할지 결정합니다.**

**`securityMatcher()`는 해당 SecurityFilterChain이 어떤 요청에 적용될지 결정합니다.**

**`authorizeHttpRequests().requestMatchers()`는 선택된 체인 내부에서 어떤 접근 정책을 적용할지 결정합니다.**

**`web.ignoring()`은 특정 요청을 Spring Security 보안 필터 처리에서 제외합니다.**

이 네 가지를 정확하게 구분하면 다중 SecurityFilterChain 설정을 보다 안전하게 구성할 수 있습니다.

특히 실제 서비스에서는 요청 매칭 범위가 겹치거나, 어떤 체인에도 포함되지 않거나, 예상하지 못한 체인이 먼저 선택되는 문제를 주의해야 합니다.

이를 방지하려면 다음과 같은 설계가 중요합니다.

```text
요청 영역별 보안 요구사항 정의
           |
           v
SecurityFilterChain 적용 범위 설정
           |
           v
@Order를 이용한 우선순위 지정
           |
           v
체인별 인증 및 인가 정책 구성
           |
           v
기본 SecurityFilterChain 설정
           |
           v
요청 경로별 테스트
           |
           v
FilterChainProxy 디버깅 및 검증
```

결국 SecurityFilterChain을 여러 개 등록하는 목적은 단순히 필터 체인을 분리하는 것이 아닙니다.

**서로 다른 요청 영역에 적절한 인증 및 인가 정책을 적용하고, 각 요청이 올바른 보안 체인에서 처리되도록 보장하는 것입니다.**

#### 한 줄 요약

**Spring Security에서는 `SecurityFilterChain`을 여러 개 등록할 수 있지만, `FilterChainProxy`는 요청과 처음 일치하는 체인 하나만 선택한다. 따라서 `@Order`로 검사 순서를 지정하고, `securityMatcher()`로 체인의 적용 범위를 제한하며, `requestMatchers()`로 내부 인가 정책을 설정해야 한다.**
