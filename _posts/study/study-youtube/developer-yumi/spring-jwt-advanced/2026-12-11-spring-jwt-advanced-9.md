---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 9. 로그아웃  
date: '2026-12-11 00:00:05 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 9. 로그아웃  
[https://youtu.be/pyG62dNqlcA?si=V1g8cD__P9rZumRJ](https://youtu.be/pyG62dNqlcA?si=V1g8cD__P9rZumRJ)

# 스프링 JWT 심화 - 9. 로그아웃  
{:toc}

---


### Spring Security JWT 심화 - 로그아웃 구현과 Refresh Token 서버 측 무효화

Spring Security와 JWT를 이용하면 서버가 사용자별 HTTP 세션에 의존하지 않고도 인증 시스템을 구현할 수 있습니다.

사용자가 로그인에 성공하면 서버는 Access Token과 Refresh Token을 발급합니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 Access Token을 재발급받기 위해 사용합니다.

앞서 구현한 JWT 인증 시스템에서는 다음 기능을 구성했습니다.

- Access Token과 Refresh Token 동시 발급
- Access Token의 서명 및 만료 시간 검증
- `category` 클레임을 이용한 토큰 종류 구분
- Refresh Token을 이용한 Access Token 재발급
- Refresh Token Rotation
- Spring Data JPA를 이용한 Refresh Token 저장
- DB에 저장된 Refresh Token의 존재 여부 검증
- Rotation 과정에서 기존 Refresh Token 삭제 및 신규 토큰 저장

이러한 구조를 통해 서버가 Refresh Token의 사용 여부를 관리할 수 있게 되었습니다.

하지만 아직 중요한 기능이 남아 있습니다.

바로 **로그아웃(Logout)**입니다.

로그아웃은 단순히 사용자의 화면을 로그인 페이지로 이동시키는 기능이 아닙니다.

인증 시스템 관점에서는 사용자가 더 이상 기존 인증 정보를 이용해 서비스에 접근하지 못하도록 인증 상태를 종료하는 과정입니다.

일반적인 세션 기반 인증에서는 서버가 세션을 무효화하는 방식으로 로그아웃을 처리할 수 있습니다.

하지만 JWT 기반 인증에서는 문제가 조금 복잡해집니다.

JWT는 발급된 이후 서버가 별도로 상태를 관리하지 않더라도 서명과 만료 시간을 검증하여 사용할 수 있기 때문입니다.

예를 들어 사용자가 다음과 같은 토큰을 발급받았다고 가정하겠습니다.

```text
Access Token
유효기간: 10분

Refresh Token
유효기간: 24시간
```

사용자가 로그아웃 버튼을 클릭했습니다.

프론트엔드에서 Access Token을 삭제했다고 가정하겠습니다.

```javascript
localStorage.removeItem("accessToken");
```

정상 사용자의 브라우저에서는 Access Token이 사라집니다.

하지만 공격자가 이미 해당 Access Token을 확보했다면 어떻게 될까요?

JWT의 서명과 만료 시간이 정상이라면 서버는 해당 토큰을 유효한 인증 정보로 판단할 수 있습니다.

Refresh Token 역시 마찬가지입니다.

따라서 JWT 기반 인증에서는 로그아웃 시 다음 두 가지 작업을 구분해야 합니다.

**첫 번째는 클라이언트가 보관하고 있는 인증 정보를 삭제하는 것입니다.**

**두 번째는 서버에서 기존 인증 정보의 사용을 제한하는 것입니다.**

이번에는 이전에 구현한 Refresh Token 저장소를 이용하여 이러한 로그아웃 기능을 구현하겠습니다.

---

### 개념

#### 1. JWT 기반 로그아웃이란?

JWT 기반 로그아웃은 클라이언트가 보유한 인증 정보를 제거하고, 서버가 관리하는 인증 갱신 권한을 종료하는 작업입니다.

앞서 구현한 인증 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 로그인"] --> B["LoginFilter"]

    B --> C["Access Token 발급"]

    B --> D["Refresh Token 발급"]

    D --> E["Refresh Token DB 저장"]

    C --> F["클라이언트"]

    D --> F

    F --> G["API 요청"]

    G --> H["JWTFilter"]

    H --> I["Access Token 검증"]

    I --> J["Controller"]
```

여기서 Access Token은 일반 API 인증에 사용합니다.

Refresh Token은 Access Token이 만료되었을 때 새로운 토큰을 발급받기 위해 사용합니다.

로그아웃 기능을 추가하면 다음과 같은 처리가 필요합니다.

```mermaid
flowchart TD
    A["로그아웃 요청"] --> B["클라이언트 Access Token 제거"]

    A --> C["백엔드 로그아웃 API 호출"]

    C --> D["Refresh Token 확인"]

    D --> E["서버 측 Refresh Token 삭제"]

    E --> F["Refresh Token 쿠키 삭제"]

    F --> G["로그아웃 완료"]
```

이 구조에서는 서버가 Refresh Token을 삭제하기 때문에 해당 토큰을 이용한 새로운 Access Token 발급을 제한할 수 있습니다.

다만 이미 발급된 Access Token은 별도의 무효화 정책이 없다면 만료되기 전까지 유효할 수 있습니다.

따라서 이번 구현에서 서버가 직접 제어하는 대상은 **Refresh Token을 이용한 인증 갱신 권한**입니다.

#### 2. 세션 로그아웃과 JWT 로그아웃의 차이

세션 기반 인증과 JWT 기반 인증은 인증 상태를 관리하는 방식이 다릅니다.

| 구분 | 세션 기반 인증 | JWT 기반 인증 |
|---|---|---|
| 인증 정보 | 세션 ID | Access Token |
| 인증 상태 관리 | 서버 세션 저장소 | JWT 검증 중심 |
| 로그아웃 처리 | 세션 무효화 | 토큰 삭제 및 서버 측 폐기 |
| 즉시 무효화 | 세션 저장소에서 가능 | 별도 토큰 무효화 정책 필요 |
| 클라이언트 처리 | 세션 쿠키 삭제 | Access Token 및 Refresh Token 제거 |
| 다중 기기 로그아웃 | 세션별 상태 관리 | 토큰·기기별 상태 관리 |

세션 기반 인증에서는 서버가 세션을 삭제하면 해당 세션 ID를 더 이상 사용할 수 없도록 만들 수 있습니다.

반면 Stateless JWT에서는 서버가 Access Token의 상태를 저장하지 않을 수 있습니다.

이 경우 클라이언트가 토큰을 삭제해도 서버는 해당 토큰이 로그아웃된 사용자에게 발급되었다는 사실을 자동으로 알 수 없습니다.

따라서 JWT 인증 시스템에서는 토큰의 특성에 맞는 로그아웃 정책을 설계해야 합니다.

---

### 왜 사용하는가?

#### 1. Refresh Token의 추가 사용을 제한하기 위해

Refresh Token은 새로운 Access Token을 발급받을 수 있는 인증 정보입니다.

따라서 공격자가 Refresh Token을 탈취하면 Access Token이 만료되더라도 새로운 Access Token을 발급받으려고 시도할 수 있습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
정상 사용자

Refresh Token A 보유
```

```text
공격자

Refresh Token A 탈취
```

사용자가 로그아웃한 뒤 브라우저에서 Refresh Token 쿠키를 삭제했습니다.

하지만 서버가 Refresh Token A의 사용을 계속 허용한다면 공격자는 이전 토큰을 이용해 재발급을 시도할 수 있습니다.

```mermaid
sequenceDiagram
    participant U as 정상 사용자
    participant A as 공격자
    participant S as 인증 서버

    S-->>U: Refresh Token A 발급

    Note over U,A: Refresh Token A 유출

    U->>U: 로그아웃 및 쿠키 삭제

    A->>S: Refresh Token A로 재발급 요청

    S->>S: JWT 서명 및 만료 검증

    S-->>A: 별도 폐기 검증이 없다면 재발급 가능
```

이를 방지하기 위해 서버 측 Refresh Token 저장소를 사용할 수 있습니다.

로그아웃 요청이 들어오면 해당 Refresh Token을 DB에서 삭제합니다.

```text
Refresh Token A

DB 상태: 존재
```

로그아웃 이후에는 다음과 같이 변경됩니다.

```text
Refresh Token A

DB 상태: 존재하지 않음
```

이후 공격자가 기존 Refresh Token A로 재발급을 시도하더라도 DB 존재 여부 검증에서 실패합니다.

따라서 새로운 Access Token을 발급받을 수 없습니다.

#### 2. 클라이언트와 서버의 인증 상태를 함께 종료하기 위해

프론트엔드에서 Access Token을 삭제하는 것만으로 로그아웃을 구현할 수도 있습니다.

하지만 이것은 클라이언트의 인증 정보를 삭제하는 작업입니다.

서버의 Refresh Token 상태까지 변경되는 것은 아닙니다.

따라서 다음과 같이 책임을 구분할 수 있습니다.

| 처리 주체 | 수행 작업 |
|---|---|
| 프론트엔드 | Access Token 삭제 |
| 프론트엔드 | 로그아웃 API 호출 |
| 백엔드 | Refresh Token 검증 |
| 백엔드 | DB에서 Refresh Token 삭제 |
| 백엔드 | Refresh Token 쿠키 만료 처리 |
| 프론트엔드 | 로그인 상태 초기화 및 화면 이동 |

이러한 구조에서는 프론트엔드와 백엔드가 각각 자신의 인증 상태를 정리합니다.

#### 3. 서버 측 인증 제어권을 확보하기 위해

Refresh Token을 DB에 저장한 이유는 단순히 토큰의 사용 기록을 보관하기 위해서만은 아닙니다.

서버가 발급된 Refresh Token을 더 이상 사용할 수 없도록 제어하기 위한 목적도 있습니다.

이러한 구조는 로그아웃 외에도 다음 기능으로 확장할 수 있습니다.

```text
Refresh Token 서버 측 관리
          |
          +-- 현재 기기 로그아웃
          |
          +-- 모든 기기 로그아웃
          |
          +-- 계정 정지
          |
          +-- 강제 인증 종료
          |
          +-- Refresh Token Rotation
          |
          +-- 토큰 재사용 제한
```

따라서 로그아웃 기능은 앞서 구현한 Refresh Token 서버 측 관리 구조를 실제로 활용하는 대표적인 기능입니다.

---

### 주요 특징

#### 1. 현재 기기 로그아웃과 모든 기기 로그아웃

로그아웃 기능을 구현할 때는 어떤 인증 정보를 삭제할 것인지 먼저 결정해야 합니다.

대표적으로 두 가지 방식이 있습니다.

**첫 번째는 현재 기기 로그아웃입니다.**

현재 브라우저나 기기에 발급된 Refresh Token만 삭제하는 방식입니다.

예를 들어 사용자가 세 개의 기기에서 로그인했다고 가정하겠습니다.

```text
사용자 A
    |
    +-- Windows Chrome
    |
    +-- Android
    |
    +-- iPhone
```

현재 Windows Chrome에서 로그아웃을 요청했다면 Windows Chrome에 발급된 Refresh Token만 삭제합니다.

```text
Windows Chrome → 로그아웃

Android        → 로그인 유지

iPhone         → 로그인 유지
```

**두 번째는 모든 기기 로그아웃입니다.**

특정 사용자에게 발급된 모든 Refresh Token을 삭제하는 방식입니다.

```text
Windows Chrome → 로그아웃

Android        → 로그아웃

iPhone         → 로그아웃
```

이러한 방식은 계정 탈취가 의심되거나 사용자가 모든 기기에서 로그아웃하기를 원하는 경우 활용할 수 있습니다.

두 방식은 삭제 대상을 결정하는 기준이 다릅니다.

| 구분 | 현재 기기 로그아웃 | 모든 기기 로그아웃 |
|---|---|---|
| 삭제 기준 | 현재 Refresh Token | 사용자 식별자 |
| 영향 범위 | 현재 로그인 환경 | 해당 사용자의 모든 로그인 환경 |
| DB 삭제 조건 | token 또는 tokenHash | userId |
| 다른 기기 로그인 유지 | 가능 | 불가능 |
| 대표적인 사용 | 일반 로그아웃 | 전체 로그아웃, 계정 보호 |

이번에는 **현재 기기에서 사용 중인 Refresh Token 하나를 삭제하는 방식**으로 구현하겠습니다.

모든 기기 로그아웃은 별도의 정책과 API로 구분하는 것이 좋습니다.

#### 2. 로그아웃 요청에는 Refresh Token을 사용한다

기존 인증 시스템에서는 Refresh Token을 HttpOnly 쿠키로 발급했습니다.

따라서 로그아웃 요청에서도 해당 쿠키를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```http
POST /logout HTTP/1.1
Host: localhost:8080
Cookie: refresh=<REFRESH_TOKEN>
```

서버는 쿠키에서 Refresh Token을 추출합니다.

그리고 다음 검증을 수행합니다.

```text
Refresh Token 존재 여부
          |
          v
JWT 서명 및 만료 검증
          |
          v
category == refresh
          |
          v
DB에 Refresh Token 존재 여부 확인
          |
          v
Refresh Token 삭제
```

이후 브라우저의 Refresh Token 쿠키도 삭제하도록 응답합니다.

#### 3. Refresh Token 삭제와 쿠키 삭제는 서로 다르다

로그아웃 과정에서 중요한 부분입니다.

서버에서 Refresh Token을 삭제하는 것과 브라우저에서 쿠키를 삭제하는 것은 서로 다른 작업입니다.

**서버 측 삭제**

```java
refreshRepository.deleteByRefresh(refresh);
```

이 코드는 DB에 저장된 Refresh Token을 삭제합니다.

이후 해당 Refresh Token은 서버 측 존재 여부 검증에서 실패하게 됩니다.

**클라이언트 쿠키 삭제**

```java
Cookie cookie = new Cookie("refresh", "");

cookie.setMaxAge(0);
cookie.setPath("/");

response.addCookie(cookie);
```

이 코드는 브라우저에 Refresh Token 쿠키를 삭제하도록 지시합니다.

두 작업을 구분하면 다음과 같습니다.

| 작업 | 처리 위치 | 목적 |
|---|---|---|
| Refresh Token DB 삭제 | 서버 | 토큰 재사용 제한 |
| Refresh Token 쿠키 삭제 | 브라우저 | 클라이언트 인증 정보 제거 |
| Access Token 삭제 | 프론트엔드 | 기존 API 인증 정보 제거 |

즉, 서버와 클라이언트의 인증 상태를 함께 정리해야 합니다.

---

### Spring Security의 LogoutFilter란?

#### 1. Spring Security의 로그아웃 처리 구조

Spring Security는 기본적으로 로그아웃 기능을 제공합니다.

대표적인 구성요소가 `LogoutFilter`입니다.

`LogoutFilter`는 로그아웃 요청을 감지하고 관련 로그아웃 처리기를 실행하는 역할을 담당합니다.

일반적인 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["Spring Security FilterChain"]

    B --> C["LogoutFilter"]

    C --> D{"로그아웃 요청인가?"}

    D -->|No| E["다음 필터 실행"]

    D -->|Yes| F["LogoutHandler 실행"]

    F --> G["인증 상태 정리"]

    G --> H["LogoutSuccessHandler"]

    H --> I["로그아웃 응답"]
```

Spring Security에서는 다음과 같은 기능을 지원합니다.

- HTTP 세션 무효화
- SecurityContext 정리
- 인증 관련 쿠키 삭제
- CSRF Token 정리
- 로그아웃 성공 후 리다이렉트 또는 응답 처리

다만 이러한 기본 기능이 **사용자 정의 JWT Refresh Token의 DB 삭제까지 자동으로 수행하는 것은 아닙니다.**

Refresh Token을 직접 발급하고 DB에 저장했다면 해당 토큰을 폐기하는 로직도 별도로 구현해야 합니다.

#### 2. GenericFilterBean이란?

Spring Security의 `LogoutFilter`는 `GenericFilterBean`을 상속하는 클래스입니다.

`GenericFilterBean`은 Spring 환경에서 사용할 수 있는 Servlet Filter의 기본 클래스를 제공합니다.

직접 필터를 구현한다면 다음과 같이 작성할 수 있습니다.

```java
public class CustomLogoutFilter
        extends GenericFilterBean {

    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException {

        // 로그아웃 처리
    }
}
```

`GenericFilterBean`은 `Filter` 인터페이스의 기반 기능을 제공하지만, 실제 요청 처리 로직은 `doFilter()`에서 구현해야 합니다.

#### 3. GenericFilterBean과 OncePerRequestFilter 비교

Spring Security에서 사용자 정의 필터를 구현할 때는 `GenericFilterBean`과 `OncePerRequestFilter`를 사용할 수 있습니다.

| 구분 | GenericFilterBean | OncePerRequestFilter |
|---|---|---|
| 역할 | Servlet Filter 기반 클래스 | 요청별 필터 실행 제어 |
| 구현 메서드 | `doFilter()` | `doFilterInternal()` |
| HTTP 요청 캐스팅 | 직접 처리할 수 있음 | HttpServletRequest 사용 |
| 요청별 실행 제어 | 직접 구현 | 프레임워크 지원 |
| 대표적인 활용 | 일반적인 사용자 정의 필터 | HTTP 요청 인증 필터 |

기존 JWTFilter에서는 `OncePerRequestFilter`를 사용했습니다.

반면 이번 로그아웃 기능에서는 `GenericFilterBean`을 사용하겠습니다.

이 방식은 Spring Security가 기본적으로 제공하는 LogoutFilter의 구조를 이해하는 데도 도움이 됩니다.

다만 실제 서비스에서 로그아웃 로직을 직접 구현할 때 반드시 `GenericFilterBean`을 사용해야 하는 것은 아닙니다.

기존 LogoutFilter에 사용자 정의 `LogoutHandler`를 등록하는 방법도 있습니다.

---

### 예제

#### 1. 구현할 프로젝트 구조

기존 프로젝트에 다음 클래스를 추가하겠습니다.

```text
src/main/java/com/example/springjwt
│
├── config
│   └── SecurityConfig.java
│
├── controller
│   └── ReissueController.java
│
├── entity
│   ├── UserEntity.java
│   └── RefreshEntity.java
│
├── jwt
│   ├── JWTUtil.java
│   ├── JWTFilter.java
│   ├── LoginFilter.java
│   └── CustomLogoutFilter.java
│
└── repository
    ├── UserRepository.java
    └── RefreshRepository.java
```

이번에 새롭게 구현할 클래스는 `CustomLogoutFilter`입니다.

기존 `JWTUtil`과 `RefreshRepository`는 그대로 활용하겠습니다.

#### 2. CustomLogoutFilter 생성

먼저 기본적인 필터를 작성합니다.

```java
package com.example.springjwt.jwt;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;

import org.springframework.web.filter.GenericFilterBean;

import java.io.IOException;

public class CustomLogoutFilter extends GenericFilterBean {

    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException {

        // 로그아웃 처리
    }
}
```

이 클래스는 Servlet Filter 체인에서 실행됩니다.

하지만 `doFilter()`의 매개변수는 다음 타입입니다.

```java
ServletRequest

ServletResponse
```

HTTP 요청의 URI, Method, Cookie 등을 처리하려면 `HttpServletRequest`와 `HttpServletResponse`가 필요합니다.

따라서 HTTP 요청과 응답 객체로 변환해야 합니다.

#### 3. HttpServletRequest로 변환

다음과 같이 캐스팅할 수 있습니다.

```java
HttpServletRequest httpRequest =
        (HttpServletRequest) request;

HttpServletResponse httpResponse =
        (HttpServletResponse) response;
```

또는 필터의 주요 로직을 별도의 메서드로 분리할 수 있습니다.

```java
@Override
public void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain chain
) throws IOException, ServletException {

    doFilterInternal(
            (HttpServletRequest) request,
            (HttpServletResponse) response,
            chain
    );
}
```

그리고 실제 로그아웃 로직을 처리할 메서드를 작성합니다.

```java
private void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
) throws IOException, ServletException {

    // 실제 로그아웃 처리
}
```

이렇게 하면 HTTP 요청 처리 코드를 분리할 수 있습니다.

---

### 로그아웃 요청인지 확인하기

#### 1. 요청 URI 확인

사용자 정의 로그아웃 필터는 Spring Security 필터 체인에서 실행됩니다.

따라서 `/logout` 요청뿐 아니라 다른 HTTP 요청도 해당 필터를 통과할 수 있습니다.

예를 들어 다음과 같습니다.

```text
GET /api/users/me

GET /api/orders

POST /login

POST /reissue

POST /logout
```

이 중에서 로그아웃 처리가 필요한 요청은 다음과 같습니다.

```http
POST /logout
```

따라서 요청 URI를 확인해야 합니다.

```java
String requestUri =
        request.getRequestURI();
```

요청 주소가 다음과 같다면,

```http
POST http://localhost:8080/logout
```

`getRequestURI()`는 일반적으로 다음 문자열을 반환합니다.

```text
/logout
```

여기서 URI가 `/logout`인지 확인합니다.

```java
if (!requestUri.equals("/logout")) {

    filterChain.doFilter(request, response);

    return;
}
```

로그아웃 요청이 아니라면 다음 필터로 전달합니다.

#### 2. getRequestURI()와 getServletPath() 차이

실무에서는 애플리케이션의 Context Path도 고려해야 합니다.

예를 들어 다음과 같이 설정했다면,

```properties
server.servlet.context-path=/api
```

실제 요청 주소는 다음과 같을 수 있습니다.

```http
POST /api/logout
```

이때 `getRequestURI()`는 Context Path를 포함할 수 있습니다.

```text
/api/logout
```

반면 기본적인 Servlet 매핑 환경에서는 `getServletPath()`로 `/logout`을 조회할 수 있습니다.

따라서 Context Path의 영향을 줄이려면 다음과 같이 구현할 수 있습니다.

```java
String path =
        request.getServletPath();

if (!"/logout".equals(path)) {

    filterChain.doFilter(request, response);

    return;
}
```

단, 사용자 정의 Servlet 매핑이나 복잡한 경로 구성에서는 실제 Servlet Path가 다를 수 있으므로 애플리케이션의 라우팅 구조에 맞게 확인해야 합니다.

#### 3. HTTP Method 확인

로그아웃 요청은 POST 방식으로 처리하겠습니다.

먼저 요청 Method를 조회합니다.

```java
String requestMethod =
        request.getMethod();
```

이후 다음과 같이 확인합니다.

```java
if (!"POST".equals(requestMethod)) {

    filterChain.doFilter(request, response);

    return;
}
```

이렇게 하면 POST 요청에 대해서만 사용자 정의 로그아웃 로직을 실행합니다.

다만 로그아웃 경로에 다른 Method가 들어왔을 때 다음 필터로 전달하면 뒤쪽 필터나 기본 LogoutFilter가 요청을 처리할 수도 있습니다.

따라서 실제 운영에서는 로그아웃 경로의 허용 Method를 명확하게 정의하는 것이 좋습니다.

---

### Refresh Token 쿠키 추출

#### 1. HttpServletRequest.getCookies()

로그아웃 요청인지 확인했다면 Refresh Token을 추출합니다.

앞서 Refresh Token은 쿠키로 발급했습니다.

따라서 다음 메서드를 사용합니다.

```java
Cookie[] cookies =
        request.getCookies();
```

HTTP 요청은 다음과 같은 형태일 수 있습니다.

```http
POST /logout HTTP/1.1
Host: localhost:8080
Cookie: refresh=<REFRESH_TOKEN>
```

이제 쿠키 목록에서 `refresh`라는 이름의 쿠키를 찾겠습니다.

```java
String refresh = null;

Cookie[] cookies = request.getCookies();

if (cookies != null) {

    for (Cookie cookie : cookies) {

        if ("refresh".equals(cookie.getName())) {

            refresh = cookie.getValue();

            break;
        }
    }
}
```

여기서 주의할 점은 `request.getCookies()`가 `null`을 반환할 수 있다는 것입니다.

요청에 쿠키가 존재하지 않을 수도 있기 때문입니다.

따라서 반드시 다음 조건을 확인해야 합니다.

```java
if (cookies != null)
```

이를 확인하지 않고 반복문을 실행하면 `NullPointerException`이 발생할 수 있습니다.

#### 2. Refresh Token 존재 여부 검증

쿠키에서 Refresh Token을 추출했다면 값이 존재하는지 확인해야 합니다.

```java
if (refresh == null || refresh.isBlank()) {

    response.setStatus(
            HttpServletResponse.SC_BAD_REQUEST
    );

    return;
}
```

이 코드는 Refresh Token이 없을 때 HTTP 400을 반환합니다.

```http
HTTP/1.1 400 Bad Request
```

이 경우 로그아웃할 Refresh Token이 없다는 의미입니다.

다만 실제 서비스에서는 이미 로그아웃된 사용자가 다시 로그아웃을 요청했을 때도 성공으로 처리하는 정책을 사용할 수 있습니다.

즉, **Refresh Token이 없는 로그아웃 요청을 실패로 볼 것인지, 이미 로그아웃된 상태로 볼 것인지는 별도의 API 정책**입니다.

이번에는 기본적인 검증 흐름을 이해하기 위해 Refresh Token이 없다면 요청을 거부하겠습니다.

---

### Refresh Token 유효성 검증

#### 1. JWT 서명 및 만료 시간 확인

Refresh Token을 추출했다면 JWT 자체가 유효한지 확인해야 합니다.

기존 JWTUtil에서는 다음 메서드를 사용했습니다.

```java
public Claims parseClaims(String token) {

    return Jwts.parser()
            .verifyWith(secretKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();
}
```

이 메서드는 서명된 JWT의 Claims를 파싱합니다.

이 과정에서 JWT의 서명과 만료 시간 등을 검증합니다.

따라서 다음과 같이 사용할 수 있습니다.

```java
Claims claims =
        jwtUtil.parseClaims(refresh);
```

JWT가 정상이라면 Claims를 반환합니다.

반면 만료된 JWT라면 다음 예외가 발생할 수 있습니다.

```java
ExpiredJwtException
```

따라서 예외를 처리해야 합니다.

```java
try {

    claims = jwtUtil.parseClaims(refresh);

} catch (ExpiredJwtException e) {

    response.setStatus(
            HttpServletResponse.SC_BAD_REQUEST
    );

    return;
}
```

다만 실제 서비스에서는 서명이 잘못되었거나 JWT 형식이 유효하지 않은 상황도 처리해야 합니다.

따라서 다음과 같이 확장할 수 있습니다.

```java
try {

    claims = jwtUtil.parseClaims(refresh);

} catch (ExpiredJwtException e) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;

} catch (JwtException | IllegalArgumentException e) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

여기서는 JWT 인증 실패를 의미하는 HTTP 401을 사용했습니다.

실제 구현에서는 서비스의 API 오류 응답 정책에 따라 상태 코드와 응답 본문을 일관되게 구성하는 것이 좋습니다.

#### 2. JWT category 검증

Refresh Token의 서명과 만료 시간이 정상이라고 해서 로그아웃을 바로 처리해서는 안 됩니다.

JWT의 종류도 확인해야 합니다.

앞서 JWT를 발급할 때 다음 클레임을 추가했습니다.

```java
.claim("category", category)
```

Access Token에는 다음 값이 포함됩니다.

```json
{
  "category": "access"
}
```

Refresh Token에는 다음 값이 포함됩니다.

```json
{
  "category": "refresh"
}
```

로그아웃 처리에서는 Refresh Token을 요구합니다.

따라서 다음과 같이 검증합니다.

```java
String category =
        claims.get("category", String.class);

if (!"refresh".equals(category)) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

이렇게 하면 Access Token을 Refresh Token 쿠키에 넣어 로그아웃을 요청하는 경우 해당 요청을 거부할 수 있습니다.

---

### DB에 Refresh Token이 존재하는지 확인

#### 1. RefreshRepository 활용

앞서 Refresh Token의 서버 측 저장 기능을 구현했습니다.

이를 위해 다음 Repository를 사용했습니다.

```java
public interface RefreshRepository
        extends JpaRepository<RefreshEntity, Long> {

    Boolean existsByRefresh(String refresh);

    @Transactional
    void deleteByRefresh(String refresh);
}
```

이번 로그아웃 구현에서도 해당 Repository를 사용합니다.

먼저 Refresh Token이 DB에 존재하는지 확인합니다.

```java
Boolean isExist =
        refreshRepository.existsByRefresh(refresh);
```

조회 결과는 다음과 같습니다.

| 반환값 | 의미 |
|---|---|
| true | DB에 해당 Refresh Token 존재 |
| false | DB에 해당 Refresh Token 없음 |

DB에 토큰이 존재하지 않는다면 서버가 현재 사용을 허용하는 Refresh Token이 아니라고 판단할 수 있습니다.

```java
if (!isExist) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

이러한 검증이 필요한 이유는 JWT의 서명과 만료 시간이 정상인 토큰이라도 이미 서버 측에서 삭제되었을 수 있기 때문입니다.

예를 들어 다음과 같은 상황입니다.

```text
Refresh Token A

JWT 서명 정상

JWT 만료되지 않음
```

하지만 DB에서는 해당 토큰이 삭제되었습니다.

```text
DB 조회 결과

Refresh Token A 없음
```

이 경우 Refresh Token A는 더 이상 재발급에 사용해서는 안 됩니다.

따라서 로그아웃 처리에서도 DB 존재 여부를 검증하는 것입니다.

#### 2. 로그아웃과 재발급에서 동일한 저장소 정책을 사용한다

앞서 구현한 ReissueController에서도 다음 검증을 수행했습니다.

```java
refreshRepository.existsByRefresh(refresh);
```

따라서 로그아웃에서 해당 토큰을 삭제하면 이후 재발급 요청에서도 동일한 토큰을 사용할 수 없습니다.

```text
로그아웃
    |
    v
Refresh Token DB 삭제
    |
    v
/reissue 요청
    |
    v
DB 존재 여부 확인
    |
    v
false
    |
    v
Access Token 재발급 거부
```

이것이 이번 로그아웃 기능의 핵심 동작입니다.

---

### DB에서 Refresh Token 삭제

모든 검증이 완료되었다면 Refresh Token을 DB에서 삭제합니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

이 코드는 현재 로그아웃 요청에 사용한 Refresh Token을 삭제합니다.

예를 들어 DB에 다음 데이터가 존재한다고 가정하겠습니다.

| id | username | refresh |
|---|---|---|
| 1 | admin | TOKEN_A |
| 2 | admin | TOKEN_B |
| 3 | user01 | TOKEN_C |

현재 클라이언트에서 Token A를 이용해 로그아웃을 요청했습니다.

그러면 다음 데이터가 삭제됩니다.

```text
TOKEN_A
```

삭제 이후 DB는 다음과 같습니다.

| id | username | refresh |
|---|---|---|
| 2 | admin | TOKEN_B |
| 3 | user01 | TOKEN_C |

즉, 현재 Refresh Token만 삭제합니다.

동일한 사용자의 다른 기기에 발급된 Token B는 그대로 유지됩니다.

이것이 현재 기기 로그아웃의 기본 원리입니다.

---

### Refresh Token 쿠키 삭제

#### 1. 쿠키를 삭제하는 방법

서버에서 Refresh Token을 삭제했다면 브라우저가 보관하고 있는 Refresh Token 쿠키도 삭제하도록 응답해야 합니다.

HTTP에서는 쿠키를 삭제하기 위해 해당 쿠키를 만료시키는 방식을 사용합니다.

예를 들어 다음과 같습니다.

```java
Cookie cookie = new Cookie("refresh", "");

cookie.setMaxAge(0);

cookie.setPath("/");

response.addCookie(cookie);
```

이렇게 응답하면 브라우저는 쿠키의 삭제 조건에 따라 해당 쿠키를 제거합니다.

HTTP 응답은 다음과 같은 형태가 됩니다.

```http
HTTP/1.1 200 OK
Set-Cookie: refresh=; Max-Age=0; Path=/
```

여기서 중요한 설정은 다음과 같습니다.

```java
cookie.setMaxAge(0);
```

#### 2. Max-Age=0의 의미

`Max-Age`는 브라우저가 쿠키를 보관할 수 있는 시간을 나타냅니다.

단위는 초입니다.

예를 들어 다음 설정은 쿠키를 24시간 동안 유지하도록 지시합니다.

```java
cookie.setMaxAge(86400);
```

반면 다음 설정은 쿠키를 즉시 만료시키도록 지시합니다.

```java
cookie.setMaxAge(0);
```

두 설정을 비교하면 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| `Max-Age=86400` | 24시간 보관 |
| `Max-Age=3600` | 1시간 보관 |
| `Max-Age=0` | 즉시 만료 |
| `Max-Age=-1` | 일반적으로 브라우저 세션 동안 유지 |

따라서 로그아웃 시에는 `Max-Age=0`을 사용할 수 있습니다.

#### 3. 쿠키를 삭제할 때 Path가 중요한 이유

쿠키는 이름뿐 아니라 Domain과 Path에 따라서도 구분됩니다.

예를 들어 로그인할 때 다음과 같이 쿠키를 발급했다고 가정하겠습니다.

```http
Set-Cookie: refresh=TOKEN_A; Path=/; HttpOnly
```

그런데 로그아웃할 때 다음과 같이 응답하면 어떻게 될까요?

```http
Set-Cookie: refresh=; Max-Age=0; Path=/api/auth
```

기존 쿠키는 `Path=/`입니다.

반면 삭제하려는 쿠키는 `Path=/api/auth`입니다.

두 쿠키의 Path가 다르기 때문에 기존 쿠키가 삭제되지 않을 수 있습니다.

따라서 **쿠키를 삭제할 때는 발급할 때 사용했던 이름, Domain, Path를 일치시켜야 합니다.**

예를 들어 다음과 같습니다.

**쿠키 발급**

```java
Cookie cookie = new Cookie("refresh", refresh);

cookie.setPath("/");

cookie.setMaxAge(86400);

cookie.setHttpOnly(true);

response.addCookie(cookie);
```

**쿠키 삭제**

```java
Cookie cookie = new Cookie("refresh", "");

cookie.setPath("/");

cookie.setMaxAge(0);

cookie.setHttpOnly(true);

response.addCookie(cookie);
```

이렇게 동일한 Path를 사용하면 브라우저가 기존 쿠키를 제거할 수 있습니다.

실무에서는 발급과 삭제의 쿠키 설정을 하나의 공통 클래스로 관리하는 것도 좋습니다.

---

### CustomLogoutFilter 전체 코드

지금까지 설명한 기능을 하나의 필터로 결합하겠습니다.

이번 구현에서는 다음 기술을 사용합니다.

| 구분 | 기술 |
|---|---|
| Java | Java 17 이상 |
| Spring Boot | 3.x |
| Spring Security | 6.x |
| JWT | JJWT 0.12.x |
| Filter | GenericFilterBean |
| Refresh Token 저장소 | Spring Data JPA / RDB |
| 로그아웃 경로 | POST `/logout` |

기존 JWTUtil의 다음 메서드를 사용합니다.

```java
public Claims parseClaims(String token)
```

또한 기존 RefreshRepository의 다음 메서드를 사용합니다.

```java
Boolean existsByRefresh(String refresh);

void deleteByRefresh(String refresh);
```

#### CustomLogoutFilter.java

```java
package com.example.springjwt.jwt;

import com.example.springjwt.repository.RefreshRepository;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.web.filter.GenericFilterBean;

import java.io.IOException;

public class CustomLogoutFilter extends GenericFilterBean {

    private static final String REFRESH_COOKIE_NAME =
            "refresh";

    private final JWTUtil jwtUtil;

    private final RefreshRepository refreshRepository;

    public CustomLogoutFilter(
            JWTUtil jwtUtil,
            RefreshRepository refreshRepository
    ) {

        this.jwtUtil = jwtUtil;
        this.refreshRepository = refreshRepository;
    }

    /**
     * Servlet Filter 진입점
     */
    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException {

        doFilterInternal(
                (HttpServletRequest) request,
                (HttpServletResponse) response,
                chain
        );
    }

    /**
     * 실제 로그아웃 처리
     */
    private void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws IOException, ServletException {

        // 1. 요청 경로 확인
        String path = request.getServletPath();

        if (!"/logout".equals(path)) {

            filterChain.doFilter(request, response);

            return;
        }

        // 2. HTTP Method 확인
        String method = request.getMethod();

        if (!"POST".equals(method)) {

            response.setStatus(
                    HttpServletResponse.SC_METHOD_NOT_ALLOWED
            );

            response.setHeader("Allow", "POST");

            return;
        }

        // 3. Refresh Token 추출
        String refresh = resolveRefreshToken(request);

        // 4. Refresh Token 존재 여부 확인
        if (refresh == null || refresh.isBlank()) {

            response.setStatus(
                    HttpServletResponse.SC_BAD_REQUEST
            );

            return;
        }

        Claims claims;

        try {

            // 5. JWT 서명 및 만료 검증
            claims = jwtUtil.parseClaims(refresh);

        } catch (ExpiredJwtException e) {

            response.setStatus(
                    HttpServletResponse.SC_UNAUTHORIZED
            );

            return;

        } catch (JwtException | IllegalArgumentException e) {

            response.setStatus(
                    HttpServletResponse.SC_UNAUTHORIZED
            );

            return;
        }

        // 6. Refresh Token category 검증
        String category =
                claims.get("category", String.class);

        if (!"refresh".equals(category)) {

            response.setStatus(
                    HttpServletResponse.SC_UNAUTHORIZED
            );

            return;
        }

        // 7. DB에 Refresh Token 존재 여부 확인
        Boolean isExist =
                refreshRepository.existsByRefresh(refresh);

        if (!isExist) {

            response.setStatus(
                    HttpServletResponse.SC_UNAUTHORIZED
            );

            return;
        }

        // 8. DB에서 Refresh Token 삭제
        refreshRepository.deleteByRefresh(refresh);

        // 9. Refresh Token 쿠키 삭제
        Cookie cookie = new Cookie(
                REFRESH_COOKIE_NAME,
                ""
        );

        cookie.setMaxAge(0);

        cookie.setPath("/");

        cookie.setHttpOnly(true);

        response.addCookie(cookie);

        // 10. 응답 캐시 방지
        response.setHeader(
                "Cache-Control",
                "no-store"
        );

        // 11. 로그아웃 성공 응답
        response.setStatus(
                HttpServletResponse.SC_OK
        );
    }

    /**
     * Refresh Token 쿠키 추출
     */
    private String resolveRefreshToken(
            HttpServletRequest request
    ) {

        Cookie[] cookies = request.getCookies();

        if (cookies == null) {
            return null;
        }

        for (Cookie cookie : cookies) {

            if (REFRESH_COOKIE_NAME.equals(
                    cookie.getName()
            )) {

                return cookie.getValue();
            }
        }

        return null;
    }
}
```

위 코드는 기존 Refresh Token 저장 구조를 활용하여 현재 로그인 환경의 Refresh Token을 삭제하는 기본 구현입니다.

핵심 처리 흐름은 다음과 같습니다.

```text
POST /logout
       |
       v
CustomLogoutFilter
       |
       v
요청 URI 확인
       |
       v
HTTP Method 확인
       |
       v
Refresh Token 쿠키 추출
       |
       v
JWT 서명 및 만료 검증
       |
       v
category == refresh 확인
       |
       v
DB 존재 여부 확인
       |
       v
Refresh Token DB 삭제
       |
       v
Refresh Token 쿠키 삭제
       |
       v
HTTP 200 OK
```

다만 실제 운영에서는 로그아웃 요청의 CSRF 보호, 쿠키의 Secure·SameSite 정책, 토큰 삭제의 트랜잭션 처리 등을 별도로 고려해야 합니다.

---

### SecurityConfig에서 CustomLogoutFilter 등록

#### 1. Spring Security 필터 체인에 등록

CustomLogoutFilter를 구현했다면 Spring Security 필터 체인에 등록해야 합니다.

이를 위해 다음 메서드를 사용할 수 있습니다.

```java
http.addFilterBefore(
        new CustomLogoutFilter(
                jwtUtil,
                refreshRepository
        ),
        LogoutFilter.class
);
```

이 코드는 사용자 정의 로그아웃 필터를 Spring Security의 `LogoutFilter`보다 앞에 배치합니다.

여기서 중요한 부분은 다음과 같습니다.

```java
LogoutFilter.class
```

Spring Security가 제공하는 기본 LogoutFilter를 기준으로 사용자 정의 필터의 위치를 결정합니다.

#### 2. 왜 LogoutFilter보다 앞에 등록하는가?

Spring Security에서는 기본 LogoutFilter가 로그아웃 요청을 처리할 수 있습니다.

사용자 정의 필터보다 기본 LogoutFilter가 먼저 실행되어 요청 처리를 종료한다면 CustomLogoutFilter가 실행되지 않을 수 있습니다.

따라서 사용자 정의 로그아웃 필터를 먼저 실행하도록 구성하는 것입니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["CustomLogoutFilter"]

    B --> C{"POST /logout?"}

    C -->|Yes| D["Refresh Token 검증"]

    D --> E["DB 삭제"]

    E --> F["쿠키 삭제"]

    F --> G["로그아웃 응답"]

    C -->|No| H["Spring Security LogoutFilter"]

    H --> I["다음 필터"]
```

이 구조에서 `/logout` 요청은 CustomLogoutFilter가 처리합니다.

다른 요청은 기존 Spring Security 필터 체인으로 전달합니다.

#### 3. 기존 SecurityConfig 수정 예제

기존 JWTFilter와 LoginFilter가 등록되어 있다고 가정하겠습니다.

```java
http.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
);

http.addFilterAt(
        new LoginFilter(
                authenticationManager,
                jwtUtil,
                refreshRepository
        ),
        UsernamePasswordAuthenticationFilter.class
);
```

여기에 CustomLogoutFilter를 추가합니다.

```java
http.addFilterBefore(
        new CustomLogoutFilter(
                jwtUtil,
                refreshRepository
        ),
        LogoutFilter.class
);
```

세 필터의 주요 책임은 다음과 같습니다.

| 필터 | 주요 책임 |
|---|---|
| JWTFilter | Access Token 검증 |
| LoginFilter | 사용자 인증 및 토큰 발급 |
| CustomLogoutFilter | Refresh Token 폐기 및 로그아웃 |
| LogoutFilter | Spring Security 기본 로그아웃 처리 |

여기서 주의할 점이 있습니다.

**`CustomLogoutFilter`를 등록했다고 해서 Spring Security의 기본 로그아웃 기능이 자동으로 제거되는 것은 아닙니다.**

두 필터가 같은 `/logout` 경로를 처리할 수 있으므로 요청 Method와 처리 순서를 명확하게 관리해야 합니다.

또한 로그아웃 엔드포인트가 쿠키 기반 인증 상태를 변경한다면 CSRF 보호가 중요합니다.

사용자 정의 필터를 Spring Security의 `LogoutFilter`보다 앞에 등록했을 때 CSRF 검증이 실제로 적용되는지 확인해야 합니다.

---

### 구조

#### 1. 전체 JWT 로그인 및 로그아웃 구조

```mermaid
flowchart TD
    A["사용자 로그인"] --> B["LoginFilter"]

    B --> C["Access Token 생성"]

    B --> D["Refresh Token 생성"]

    D --> E["Refresh Token DB 저장"]

    C --> F["클라이언트"]

    D --> F

    F --> G{"사용자 동작"}

    G -->|API 요청| H["JWTFilter"]

    H --> I["Access Token 검증"]

    I --> J["Controller"]

    G -->|토큰 재발급| K["ReissueController"]

    K --> L["Refresh Token DB 조회"]

    L --> M["새 토큰 발급 및 Rotation"]

    G -->|로그아웃| N["CustomLogoutFilter"]

    N --> O["Refresh Token 검증"]

    O --> P["Refresh Token DB 삭제"]

    P --> Q["Refresh Token 쿠키 삭제"]

    Q --> R["로그아웃 완료"]
```

이제 Refresh Token을 발급하고, 갱신하고, 폐기하는 기능이 연결되었습니다.

#### 2. 로그아웃 상세 시퀀스

```mermaid
sequenceDiagram
    participant U as 사용자
    participant R as React
    participant L as CustomLogoutFilter
    participant J as JWTUtil
    participant D as Database

    U->>R: 로그아웃 클릭

    R->>L: POST /logout

    Note over R,L: Refresh Token 쿠키 전달

    L->>L: URI 및 Method 확인

    L->>L: Refresh Token 쿠키 추출

    L->>J: Refresh Token 검증

    J-->>L: Claims 반환

    L->>L: category == refresh 확인

    L->>D: Refresh Token 존재 여부 조회

    D-->>L: true

    L->>D: Refresh Token 삭제

    D-->>L: 삭제 완료

    L-->>R: Set-Cookie Max-Age=0

    L-->>R: HTTP 200 OK

    R->>R: Access Token 삭제

    R->>R: 로그인 상태 초기화
```

이 구조에서는 서버가 Refresh Token을 삭제합니다.

프론트엔드는 자신이 보유한 Access Token을 제거합니다.

따라서 사용자는 로그아웃 이후 새로운 Access Token을 발급받을 수 없게 됩니다.

---

### Postman으로 로그아웃 테스트

#### 1. 로그인 요청

먼저 로그인 API를 호출합니다.

```http
POST http://localhost:8080/login
Content-Type: application/x-www-form-urlencoded

username=admin&password=<PASSWORD>
```

로그인에 성공하면 다음과 같은 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN>
Set-Cookie: refresh=<REFRESH_TOKEN>; HttpOnly; Path=/
```

Postman의 Cookies 영역에서 Refresh Token을 확인합니다.

#### 2. DB에 Refresh Token 저장 확인

로그인에 성공했다면 DB에 Refresh Token이 저장되어 있어야 합니다.

```sql
SELECT *
FROM refresh_entity;
```

예를 들어 다음과 같은 데이터가 존재할 수 있습니다.

| id | username | refresh |
|---|---|---|
| 1 | admin | TOKEN_A |

여기서 TOKEN_A는 실제 JWT 문자열을 간략하게 표현한 것입니다.

#### 3. 로그아웃 요청

이제 로그아웃 API를 호출합니다.

```http
POST http://localhost:8080/logout
Cookie: refresh=<REFRESH_TOKEN>
```

Postman이 로그인 응답의 쿠키를 저장하고 있다면 해당 쿠키를 자동으로 첨부할 수 있습니다.

정상적인 요청이라면 CustomLogoutFilter가 실행됩니다.

```text
POST /logout
      |
      v
Refresh Token 추출
      |
      v
JWT 검증
      |
      v
DB 존재 여부 확인
      |
      v
DB 삭제
      |
      v
쿠키 삭제
```

#### 4. 로그아웃 성공 확인

정상적으로 로그아웃이 처리되면 다음과 같은 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
Set-Cookie: refresh=; Max-Age=0; Path=/
Cache-Control: no-store
```

여기서 중요한 부분은 다음과 같습니다.

```http
Max-Age=0
```

브라우저에 기존 Refresh Token 쿠키를 삭제하도록 지시하는 설정입니다.

#### 5. DB 삭제 확인

로그아웃 이후 DB를 다시 조회합니다.

```sql
SELECT *
FROM refresh_entity;
```

정상적으로 삭제되었다면 기존 Refresh Token A는 존재하지 않아야 합니다.

```text
Refresh Token A

DB 조회 결과: 없음
```

#### 6. 로그아웃한 Refresh Token으로 재발급 요청

로그아웃 이전에 사용했던 Refresh Token A를 보관하고 있다고 가정하겠습니다.

이제 해당 토큰으로 `/reissue`를 호출합니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<REFRESH_TOKEN_A>
```

Refresh Token A가 아직 만료되지 않았을 수도 있습니다.

하지만 DB에는 존재하지 않습니다.

따라서 다음 검증에서 실패합니다.

```java
refreshRepository.existsByRefresh(refresh);
```

결과는 다음과 같습니다.

```text
false
```

따라서 새로운 Access Token을 발급해서는 안 됩니다.

기대 응답은 다음과 같습니다.

```http
HTTP/1.1 401 Unauthorized
```

이 테스트를 통해 로그아웃 이후 Refresh Token의 재사용이 제한되는지 확인할 수 있습니다.

---

### 실무에서의 활용

#### 1. Refresh Token 삭제만으로 Access Token이 즉시 무효화되지는 않는다

이번 구현에서 가장 중요한 보안적 한계입니다.

사용자가 다음과 같은 토큰을 가지고 있다고 가정하겠습니다.

```text
Access Token

발급: 10:00

만료: 10:10
```

```text
Refresh Token

발급: 10:00

만료: 다음 날 10:00
```

그런데 사용자가 10시 5분에 로그아웃했습니다.

서버는 Refresh Token을 DB에서 삭제했습니다.

하지만 Access Token은 어떻게 될까요?

```text
10:00 Access Token 발급

10:05 로그아웃

10:10 Access Token 만료
```

Access Token은 10시 10분까지 유효한 서명과 만료 시간을 가질 수 있습니다.

따라서 JWTFilter가 서명과 만료 시간만 검증한다면 로그아웃 이후에도 기존 Access Token을 사용할 수 있습니다.

즉, 이번 로그아웃 구현은 다음 기능을 제공합니다.

```text
Refresh Token 재발급 제한
```

하지만 다음 기능까지 자동으로 제공하는 것은 아닙니다.

```text
기존 Access Token 즉시 무효화
```

이 차이를 반드시 이해해야 합니다.

#### 2. Access Token을 즉시 무효화하는 방법

Access Token을 즉시 무효화해야 한다면 별도의 정책이 필요합니다.

대표적으로 다음 세 가지 방식을 고려할 수 있습니다.

| 방식 | 동작 | 특징 |
|---|---|---|
| 짧은 Access Token 수명 | 만료까지 대기 | 단순하지만 즉시 무효화는 불가능 |
| Access Token 차단 목록 | 폐기된 토큰을 저장 | 요청 시 추가 조회 필요 |
| 사용자 인증 버전 관리 | 사용자별 토큰 버전 확인 | 전체 인증 무효화에 활용 가능 |

예를 들어 Access Token 차단 목록을 사용하는 구조입니다.

```text
로그아웃 요청
       |
       v
Refresh Token 폐기
       |
       v
Access Token 식별자 저장
       |
       v
이후 API 요청
       |
       v
JWTFilter
       |
       v
차단 목록 조회
       |
       v
등록된 토큰이면 인증 거부
```

이때 Access Token의 고유 식별자인 `jti`를 활용할 수 있습니다.

JWT 발급 시 다음과 같이 설정할 수 있습니다.

```java
.id(UUID.randomUUID().toString())
```

차단 목록에는 Access Token의 `jti`와 남은 유효기간을 저장할 수 있습니다.

Redis를 사용한다면 Access Token이 만료될 때까지 TTL을 설정하는 방식도 가능합니다.

다만 모든 API 요청에서 차단 목록을 조회한다면 추가적인 저장소 접근 비용이 발생합니다.

따라서 실제 서비스에서는 즉시 무효화 요구사항과 성능 요구사항을 비교해야 합니다.

#### 3. 모든 기기 로그아웃은 사용자 식별자를 기준으로 처리한다

현재 구현에서는 특정 Refresh Token을 삭제합니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

하지만 모든 기기에서 로그아웃하려면 사용자의 전체 Refresh Token을 삭제해야 합니다.

예를 들어 다음과 같은 Repository 메서드를 사용할 수 있습니다.

```java
@Transactional
void deleteByUsername(String username);
```

이 메서드를 사용하면 해당 사용자에게 발급된 Refresh Token을 모두 삭제할 수 있습니다.

```java
refreshRepository.deleteByUsername(username);
```

다만 모든 기기 로그아웃에서는 두 가지를 추가로 고려해야 합니다.

첫 번째는 요청한 사용자가 실제로 해당 계정의 소유자인지 검증하는 것입니다.

두 번째는 이미 발급된 Access Token을 어떻게 처리할 것인지 결정하는 것입니다.

Refresh Token을 모두 삭제하더라도 기존 Access Token은 만료 전까지 유효할 수 있습니다.

따라서 모든 기기에서 즉시 인증을 종료해야 한다면 추가적인 Access Token 무효화 정책이 필요합니다.

#### 4. 로그아웃은 멱등성을 고려한다

멱등성(Idempotency)은 동일한 요청을 여러 번 실행하더라도 최종 시스템 상태가 동일하게 유지되는 특성을 의미합니다.

로그아웃에서는 이러한 특성이 유용합니다.

예를 들어 사용자가 로그아웃 버튼을 두 번 클릭했다고 가정하겠습니다.

```text
첫 번째 로그아웃 요청
       |
       v
Refresh Token 삭제
       |
       v
로그아웃 완료
```

이후 동일한 로그아웃 요청이 다시 들어옵니다.

```text
두 번째 로그아웃 요청
       |
       v
Refresh Token이 이미 존재하지 않음
```

이때 두 번째 요청을 반드시 오류로 처리해야 할까요?

서비스 정책에 따라 이미 로그아웃된 상태이므로 정상적으로 처리할 수도 있습니다.

예를 들어 다음과 같은 API 계약을 구성할 수 있습니다.

```text
POST /logout
       |
       v
현재 인증 상태 정리
       |
       v
HTTP 204 No Content
```

이미 로그아웃된 사용자에 대해서도 최종적으로 로그아웃 상태를 유지하도록 하는 것입니다.

다만 로그아웃 요청의 인증 처리 방식과 보안 요구사항에 따라 무조건 성공 응답을 반환하는 것이 적절하지 않을 수도 있습니다.

중요한 것은 **로그아웃의 최종 상태를 일관되게 관리하는 것**입니다.

#### 5. Refresh Token이 만료되었더라도 쿠키를 정리할 수 있다

이번 기본 구현에서는 만료된 Refresh Token을 전달하면 인증 실패 응답을 반환합니다.

하지만 실무에서는 다음과 같은 상황이 발생할 수 있습니다.

```text
Refresh Token 만료

브라우저에는 쿠키가 남아 있음
```

이때 사용자가 로그아웃을 요청했다면 만료된 Refresh Token을 이용한 재발급은 허용하지 않더라도 브라우저의 쿠키는 제거하는 정책을 사용할 수 있습니다.

즉, 다음 두 작업을 구분하는 것입니다.

```text
인증 자격 증명 검증
```

```text
클라이언트 인증 정보 정리
```

Refresh Token이 이미 무효하다면 서버에서 새로운 인증 권한을 부여할 필요는 없습니다.

하지만 브라우저가 더 이상 해당 쿠키를 전송하지 않도록 정리하는 작업은 여전히 의미가 있습니다.

따라서 로그아웃 실패 상황에서도 쿠키 삭제 응답을 반환하는 설계를 고려할 수 있습니다.

#### 6. Refresh Token 삭제를 Service 계층으로 분리한다

현재 구현에서는 CustomLogoutFilter가 Repository에 직접 접근합니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

이 구조는 단순합니다.

하지만 서비스가 복잡해지면 로그아웃 처리에 다음 기능이 추가될 수 있습니다.

```text
Refresh Token 검증

Refresh Token 삭제

Access Token 차단

로그인 이력 기록

로그아웃 이벤트 발행

보안 알림
```

이러한 기능을 필터에 모두 구현하면 필터의 책임이 커집니다.

따라서 실제 서비스에서는 다음과 같이 분리하는 것이 좋습니다.

```mermaid
flowchart TD
    A["CustomLogoutFilter"] --> B["LogoutService"]

    B --> C["RefreshTokenService"]

    C --> D["RefreshRepository"]

    B --> E["AccessTokenRevocationService"]

    B --> F["LogoutEventPublisher"]
```

필터는 HTTP 요청을 처리합니다.

Service는 로그아웃 정책을 수행합니다.

Repository는 DB에 접근합니다.

이렇게 구성하면 각 클래스의 책임이 명확해집니다.

#### 7. 로그아웃에서 Refresh Token 삭제 결과를 확인한다

현재 구현에서는 먼저 DB에 Refresh Token이 존재하는지 확인합니다.

```java
refreshRepository.existsByRefresh(refresh);
```

이후 삭제합니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

하지만 이 두 작업 사이에 다른 요청이 실행될 수 있습니다.

예를 들어 다음과 같습니다.

```text
로그아웃 요청

Refresh Token A 존재 확인
       |
       v
동시에 Reissue 요청 발생
       |
       v
Refresh Token A Rotation 수행
       |
       v
로그아웃 요청에서 Token A 삭제
```

이러한 상황에서는 단순히 기존 토큰을 삭제하는 것으로 의도한 최종 인증 상태를 보장하지 못할 수 있습니다.

특히 Reissue 요청이 새로운 Refresh Token B를 발급했다면, 로그아웃 이후에도 해당 토큰이 살아남을 수 있습니다.

따라서 로그아웃과 Rotation이 동시에 발생하는 경우를 고려해야 합니다.

#### 8. 로그아웃과 Rotation의 경쟁 상태를 제어한다

Refresh Token의 상태를 서버 측에서 관리한다면 로그아웃과 재발급 요청이 동시에 발생할 수 있습니다.

```mermaid
sequenceDiagram
    participant L as Logout Request
    participant R as Reissue Request
    participant D as Database

    L->>D: Refresh Token A 조회

    R->>D: Refresh Token A 조회

    D-->>L: ACTIVE

    D-->>R: ACTIVE

    L->>D: Token A 삭제

    R->>D: Token B 등록

    Note over L,R: 최종 상태가 정책과 다를 수 있음
```

이러한 문제를 방지하려면 로그아웃과 Rotation이 동일한 인증 상태를 일관되게 변경하도록 설계해야 합니다.

예를 들어 다음과 같은 방식을 고려할 수 있습니다.

- 특정 Refresh Token에 대한 조건부 상태 변경
- RDB 트랜잭션과 잠금
- 로그인 세션 단위의 상태 관리
- Redis 원자적 연산

여기서 중요한 것은 단순히 트랜잭션을 추가하는 것만으로 모든 문제가 해결되는 것은 아니라는 사실입니다.

**로그아웃과 재발급 요청 중 어떤 작업이 먼저 성공했는지에 따라 최종 인증 상태를 일관되게 정의해야 합니다.**

#### 9. 로그인 세션 식별자를 별도로 관리할 수 있다

현재 구현에서는 Refresh Token 자체를 기준으로 로그아웃합니다.

하지만 실제 서비스에서는 로그인 세션을 별도로 관리하는 구조도 고려할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Login Session A
       |
       +-- Refresh Token A
       |
       +-- Refresh Token B
       |
       +-- Refresh Token C
```

Rotation이 발생하더라도 동일한 로그인 세션에 속하도록 관리합니다.

이때 로그아웃을 요청하면 해당 로그인 세션을 종료할 수 있습니다.

```text
Login Session A

상태: REVOKED
```

이후 해당 세션과 연결된 Refresh Token의 사용을 거부하는 것입니다.

이 방식은 다음 기능을 구현할 때 유용할 수 있습니다.

```text
현재 기기 로그아웃

모든 기기 로그아웃

특정 기기 강제 로그아웃

로그인 세션 목록 조회

Refresh Token Rotation 이력 관리
```

특히 다중 기기 로그인을 지원하는 서비스에서는 토큰 자체와 로그인 세션을 구분하는 설계가 관리하기 편리할 수 있습니다.

#### 10. 쿠키 발급과 삭제 정책을 공통화한다

로그인, 재발급, 로그아웃에서는 모두 Refresh Token 쿠키를 다룹니다.

예를 들어 다음과 같습니다.

```text
LoginFilter
    |
    +-- Refresh Token 쿠키 발급
```

```text
ReissueController
    |
    +-- Refresh Token 쿠키 교체
```

```text
CustomLogoutFilter
    |
    +-- Refresh Token 쿠키 삭제
```

각 클래스에서 쿠키의 이름, Path, Domain 등을 별도로 작성하면 설정이 달라질 수 있습니다.

따라서 실제 서비스에서는 쿠키 관련 처리를 공통화하는 것이 좋습니다.

예를 들어 다음과 같은 클래스를 구성할 수 있습니다.

```text
RefreshTokenCookieManager
          |
          +-- create()
          |
          +-- delete()
```

이러한 구조에서는 쿠키 발급과 삭제에 동일한 정책을 적용할 수 있습니다.

#### 11. Spring Security의 LogoutHandler를 활용할 수 있다

이번에는 `CustomLogoutFilter`를 직접 구현했습니다.

하지만 Spring Security에서는 기존 LogoutFilter에 사용자 정의 로그아웃 처리기를 추가할 수 있습니다.

대표적으로 다음 인터페이스를 사용할 수 있습니다.

```java
LogoutHandler
```

이 인터페이스는 로그아웃 과정에서 필요한 정리 작업을 수행하기 위한 기능입니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
http.logout(logout -> logout

    .logoutUrl("/logout")

    .addLogoutHandler(customLogoutHandler)

    .logoutSuccessHandler(
        (request, response, authentication) -> {

            response.setStatus(
                    HttpServletResponse.SC_NO_CONTENT
            );
        }
    )
);
```

여기서 `customLogoutHandler`는 Refresh Token을 폐기하는 사용자 정의 처리기입니다.

이 방식에서는 별도의 CustomLogoutFilter를 직접 등록할 필요가 없습니다.

Spring Security의 기본 LogoutFilter가 로그아웃 요청을 처리하고, 등록된 LogoutHandler를 실행합니다.

두 방식을 비교하면 다음과 같습니다.

| 구분 | CustomLogoutFilter | LogoutHandler |
|---|---|---|
| 구현 방식 | 직접 필터 작성 | 기본 LogoutFilter 확장 |
| 요청 URI 확인 | 직접 구현 | Spring Security 설정 |
| HTTP Method 처리 | 직접 구현 | Spring Security 로그아웃 처리 활용 |
| 쿠키 및 DB 삭제 | 직접 구현 | 사용자 정의 Handler에서 처리 |
| 필터 순서 관리 | 직접 고려 | 프레임워크 기능 활용 |
| 보안 정책 통합 | 추가 설계 필요 | 기본 로그아웃 기능과 연결 가능 |

실무에서는 특별히 사용자 정의 필터가 필요한 이유가 없다면 Spring Security의 기존 로그아웃 기능을 확장하는 방법도 고려할 수 있습니다.

다만 기존 CustomLogoutFilter와 LogoutHandler를 같은 로그아웃 경로에 중복 적용하지 않도록 해야 합니다.

#### 12. 로그아웃 요청에는 CSRF 방어가 필요할 수 있다

이번 인증 시스템에서는 Refresh Token을 HttpOnly 쿠키에 저장합니다.

브라우저는 쿠키 정책에 따라 해당 쿠키를 자동으로 요청에 포함할 수 있습니다.

따라서 공격자가 사용자의 브라우저를 이용하여 의도하지 않은 로그아웃 요청을 발생시키는 상황을 고려해야 합니다.

이를 Logout CSRF라고 볼 수 있습니다.

예를 들어 다음과 같습니다.

```text
사용자가 정상 서비스에 로그인
          |
          v
공격자 페이지 접근
          |
          v
공격자가 로그아웃 요청 유도
          |
          v
브라우저가 Refresh Token 쿠키 전송
          |
          v
사용자 의도와 관계없이 로그아웃 발생 가능
```

이를 방지하기 위해 다음 정책을 고려할 수 있습니다.

- POST 방식 로그아웃
- CSRF Token 검증
- Origin 검증
- 적절한 SameSite 쿠키 설정
- Secure 쿠키 사용

여기서 중요한 점은 **POST 요청이라는 사실만으로 CSRF 공격이 방어되는 것은 아니라는 것**입니다.

실제로 요청의 출처와 CSRF Token 등을 검증해야 합니다.

Spring Security는 이러한 기능을 제공하므로 실제 인증 구조에 맞게 활용하는 것이 좋습니다.

#### 13. 프론트엔드에서는 로그아웃 이후 인증 상태를 초기화한다

백엔드에서 Refresh Token을 삭제했다면 프론트엔드에서도 기존 인증 정보를 제거해야 합니다.

기존 구조에서는 Access Token을 응답 헤더로 전달했습니다.

따라서 프론트엔드가 Access Token을 별도로 관리한다고 가정하겠습니다.

로그아웃 요청은 다음과 같이 작성할 수 있습니다.

```javascript
async function logout() {

    const response = await fetch(
        "http://localhost:8080/logout",
        {
            method: "POST",
            credentials: "include"
        }
    );

    if (!response.ok) {
        throw new Error("로그아웃 요청에 실패했습니다.");
    }

    // 기존 Access Token 제거
    localStorage.removeItem("accessToken");

    // 로그인 사용자 정보 제거
    localStorage.removeItem("user");

    // 로그인 페이지로 이동
    window.location.href = "/login";
}
```

위 코드는 기존 토큰 저장 구조를 이해하기 위한 예제입니다.

실제 서비스에서는 Access Token의 저장 방식에 따라 처리 방법이 달라집니다.

메모리에 저장했다면 메모리의 인증 상태를 초기화해야 합니다.

BFF 또는 HttpOnly 쿠키 기반 구조라면 프론트엔드가 토큰 원문을 직접 관리하지 않을 수도 있습니다.

또한 CSRF 보호가 활성화되어 있다면 로그아웃 요청에 필요한 CSRF Token을 포함해야 합니다.

실무에서는 로그아웃 API가 실패하더라도 프론트엔드의 인증 정보를 어떻게 처리할지 정책을 정하는 것이 좋습니다.

특히 네트워크 장애로 로그아웃 응답을 받지 못했다면 서버에서 실제로 Refresh Token이 삭제되었는지 확정하기 어려울 수 있습니다.

#### 14. 로그아웃 이후 자동 재발급이 발생하지 않도록 한다

React에서 Axios Interceptor 등을 이용하여 Access Token 자동 재발급 기능을 구현했다고 가정하겠습니다.

이때 로그아웃 처리 중 기존 API 요청이 401을 반환하면 문제가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

```text
사용자 로그아웃
       |
       v
Access Token 제거
       |
       v
기존 API에서 401 발생
       |
       v
Axios Interceptor가 Reissue 호출
       |
       v
인증 상태가 다시 갱신될 가능성
```

따라서 로그아웃이 시작되면 자동 재발급을 제한하는 정책이 필요합니다.

예를 들어 다음과 같은 상태를 사용할 수 있습니다.

```javascript
let isLoggingOut = false;
```

로그아웃을 시작할 때 다음과 같이 변경합니다.

```javascript
isLoggingOut = true;
```

그리고 Axios Interceptor에서는 해당 상태를 확인합니다.

```javascript
if (isLoggingOut) {

    return Promise.reject(error);
}
```

이렇게 하면 로그아웃 중 불필요한 재발급 요청을 줄일 수 있습니다.

다만 여러 브라우저 탭을 사용하는 환경에서는 단순한 메모리 변수만으로 모든 탭의 상태를 동기화할 수 없습니다.

필요하다면 BroadcastChannel 등의 기능을 이용하여 로그인 및 로그아웃 상태를 공유할 수 있습니다.

#### 15. 로그아웃 테스트에서 기존 Access Token도 확인한다

로그아웃 기능을 테스트할 때 Refresh Token의 삭제 여부만 확인하면 실제 보안 상태를 오해할 수 있습니다.

따라서 다음 두 가지 테스트를 구분해야 합니다.

**첫 번째는 로그아웃 이후 Refresh Token으로 재발급이 가능한지 확인하는 것입니다.**

```text
로그아웃
    |
    v
Refresh Token DB 삭제
    |
    v
/reissue 요청
    |
    v
재발급 거부
```

**두 번째는 로그아웃 이전에 발급한 Access Token으로 API 접근이 가능한지 확인하는 것입니다.**

```text
로그아웃
    |
    v
기존 Access Token으로 API 요청
    |
    v
JWTFilter 검증
```

Access Token 차단 기능을 구현하지 않았다면 두 번째 요청은 만료 전까지 성공할 수 있습니다.

따라서 테스트 결과를 다음과 같이 구분해야 합니다.

| 검증 항목 | 기본 구현 결과 |
|---|---|
| 로그아웃 시 Refresh Token DB 삭제 | 성공 |
| 로그아웃 시 Refresh Token 쿠키 삭제 | 성공 |
| 기존 Refresh Token으로 재발급 | 거부 |
| 기존 Access Token으로 API 요청 | 만료 전까지 가능할 수 있음 |
| 다른 기기의 Refresh Token | 유지 |
| 모든 기기 즉시 로그아웃 | 별도 구현 필요 |

이러한 차이를 이해해야 로그아웃 기능의 보안 범위를 정확하게 판단할 수 있습니다.

---

### 로그아웃 테스트 시나리오

실제 인증 시스템에서는 정상적인 로그아웃뿐 아니라 다양한 예외 상황을 테스트해야 합니다.

| 번호 | 테스트 상황 | 기대 결과 |
|---|---|---|
| 1 | 정상 Refresh Token으로 로그아웃 | HTTP 200 |
| 2 | 로그아웃 이후 DB 조회 | 기존 Refresh Token 없음 |
| 3 | 로그아웃 이후 쿠키 확인 | `Max-Age=0` |
| 4 | 로그아웃 이후 기존 Refresh Token 재발급 | 거부 |
| 5 | Refresh Token 쿠키 없음 | 정책에 따라 400 또는 성공 |
| 6 | 만료된 Refresh Token | 정책에 따른 처리 및 쿠키 정리 |
| 7 | 서명이 잘못된 Refresh Token | 인증 실패 |
| 8 | Access Token을 Refresh Token으로 전달 | 인증 실패 |
| 9 | DB에 존재하지 않는 Refresh Token | 재발급 불가 |
| 10 | GET `/logout` 요청 | 로그아웃 정책에 따라 거부 |
| 11 | 다른 API 요청 | CustomLogoutFilter를 통과 |
| 12 | 여러 기기에서 로그인 후 현재 기기 로그아웃 | 다른 기기 유지 |
| 13 | 모든 기기 로그아웃 | 별도 구현 시 전체 Refresh Token 폐기 |
| 14 | 로그아웃과 Reissue 동시 요청 | 동시성 정책에 따라 일관된 처리 |
| 15 | 로그아웃 이후 기존 Access Token 사용 | 별도 차단 기능 없으면 만료 전까지 가능 |
| 16 | CSRF Token 없이 로그아웃 요청 | CSRF 보호 적용 시 거부 |
| 17 | 로그아웃 요청 중 DB 장애 | 안전한 실패 처리 |
| 18 | 동일 로그아웃 요청 반복 | 멱등성 정책에 따라 처리 |

여기서 중요한 테스트는 4번, 12번, 14번, 15번입니다.

Refresh Token을 서버에서 삭제했다는 사실뿐 아니라 로그아웃 이후 실제로 어떤 인증 정보가 사용할 수 있는 상태인지 확인해야 하기 때문입니다.

---

### 정리

Spring Security에서 JWT 기반 인증을 구현하면 사용자가 로그인에 성공했을 때 Access Token과 Refresh Token을 발급할 수 있습니다.

Access Token은 일반 API 인증에 사용하고, Refresh Token은 새로운 Access Token을 발급받는 데 사용합니다.

앞서 Refresh Token을 DB에 저장하고 Rotation을 구현하면서 서버가 Refresh Token의 사용 여부를 관리할 수 있는 기반을 마련했습니다.

이번에는 해당 구조를 활용하여 로그아웃 기능을 구현했습니다.

먼저 `GenericFilterBean`을 상속하는 `CustomLogoutFilter`를 생성했습니다.

```java
public class CustomLogoutFilter
        extends GenericFilterBean
```

그리고 `doFilter()`를 구현하여 로그아웃 요청을 처리하도록 구성했습니다.

```java
@Override
public void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain chain
) throws IOException, ServletException {

    doFilterInternal(
            (HttpServletRequest) request,
            (HttpServletResponse) response,
            chain
    );
}
```

로그아웃 처리에서는 먼저 URI와 HTTP Method를 확인합니다.

```java
String path = request.getServletPath();

String method = request.getMethod();
```

이후 Refresh Token 쿠키를 추출합니다.

```java
Cookie[] cookies = request.getCookies();
```

Refresh Token을 추출했다면 JWTUtil을 이용하여 서명과 만료 시간을 검증합니다.

```java
Claims claims =
        jwtUtil.parseClaims(refresh);
```

그리고 `category`가 `refresh`인지 확인합니다.

```java
String category =
        claims.get("category", String.class);

if (!"refresh".equals(category)) {

    // 로그아웃 요청 거부
}
```

이후 DB에 Refresh Token이 존재하는지 확인합니다.

```java
refreshRepository.existsByRefresh(refresh);
```

검증에 성공했다면 서버 측 Refresh Token을 삭제합니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

이렇게 하면 해당 Refresh Token은 이후 재발급 API에서 사용할 수 없습니다.

다음으로 브라우저의 Refresh Token 쿠키를 삭제합니다.

```java
Cookie cookie = new Cookie("refresh", "");

cookie.setMaxAge(0);

cookie.setPath("/");

response.addCookie(cookie);
```

마지막으로 HTTP 200을 반환합니다.

```java
response.setStatus(
        HttpServletResponse.SC_OK
);
```

CustomLogoutFilter는 Spring Security의 LogoutFilter보다 앞에서 실행되도록 등록할 수 있습니다.

```java
http.addFilterBefore(
        new CustomLogoutFilter(
                jwtUtil,
                refreshRepository
        ),
        LogoutFilter.class
);
```

이렇게 구현하면 로그아웃 요청에서 Refresh Token을 검증하고, 서버 측 DB와 브라우저 쿠키를 정리할 수 있습니다.

전체 처리 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["로그아웃 버튼 클릭"] --> B["POST /logout"]

    B --> C["CustomLogoutFilter"]

    C --> D["요청 URI 및 Method 확인"]

    D --> E["Refresh Token 쿠키 추출"]

    E --> F["JWT 서명 및 만료 검증"]

    F --> G["category == refresh 확인"]

    G --> H["DB 존재 여부 확인"]

    H --> I{"Refresh Token 유효?"}

    I -->|No| J["정책에 따른 실패 또는 정리"]

    I -->|Yes| K["DB에서 Refresh Token 삭제"]

    K --> L["Refresh Token 쿠키 삭제"]

    L --> M["HTTP 200 OK"]

    M --> N["프론트엔드 Access Token 제거"]

    N --> O["로그아웃 완료"]
```

하지만 여기서 가장 중요한 보안적 차이가 있습니다.

**Refresh Token을 서버에서 삭제하더라도 이미 발급한 Access Token이 즉시 무효화되는 것은 아닙니다.**

Access Token은 별도의 차단 정책이 없다면 만료되기 전까지 사용할 수 있습니다.

따라서 실제 서비스에서는 다음과 같은 요구사항을 구분해야 합니다.

```text
일반 로그아웃
    |
    +-- Refresh Token 폐기
    |
    +-- 클라이언트 인증 정보 제거
```

```text
즉시 강제 로그아웃
    |
    +-- Refresh Token 폐기
    |
    +-- Access Token 무효화
    |
    +-- 관련 로그인 세션 종료
```

또한 여러 기기에서 로그인하는 서비스를 운영한다면 현재 기기 로그아웃과 모든 기기 로그아웃도 구분해야 합니다.

현재 기기 로그아웃은 해당 Refresh Token만 폐기합니다.

모든 기기 로그아웃은 사용자에게 발급된 모든 활성 Refresh Token을 폐기합니다.

이러한 기능을 안전하게 구현하려면 로그아웃과 Rotation의 동시성 문제, 토큰 저장소의 상태 관리, 쿠키 보안 속성 및 CSRF 방어까지 고려해야 합니다.

최종적으로 JWT 기반 인증 시스템은 다음과 같은 구조로 발전할 수 있습니다.

```text
Access / Refresh Token 발급
             |
             v
Access Token 검증
             |
             v
Refresh Token 재발급
             |
             v
Refresh Token Rotation
             |
             v
Refresh Token 서버 측 저장
             |
             v
로그아웃 시 Refresh Token 폐기
             |
             v
로그인 세션 관리
             |
             v
강제 로그아웃 및 토큰 재사용 탐지
```

이처럼 JWT 인증 시스템에서 로그아웃은 단순히 클라이언트의 토큰을 삭제하는 작업이 아닙니다.

**서버가 발급한 인증 정보의 사용 권한을 종료하고, 이후 해당 인증 정보가 다시 사용되지 않도록 관리하는 과정**입니다.

#### 한 줄 요약

**Spring Security의 CustomLogoutFilter를 이용하면 로그아웃 요청에서 Refresh Token을 검증한 뒤 서버 측 DB에서 삭제하고 브라우저 쿠키를 만료시킬 수 있으며, 이를 통해 기존 Refresh Token의 재사용을 제한할 수 있다. 다만 이미 발급된 Access Token을 즉시 무효화하려면 별도의 차단 및 인증 상태 관리 정책이 필요하다.**
