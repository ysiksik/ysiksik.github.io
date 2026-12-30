---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 9. DisableEncodeUrlFilter
date: '2026-12-30 00:00:03 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 9. DisableEncodeUrlFilter
[https://youtu.be/17GLK1ui1Gs?si=4lP3YK3H310g1i8m](https://youtu.be/17GLK1ui1Gs?si=4lP3YK3H310g1i8m)

# 스프링 시큐리티 내부 구조 - 9. DisableEncodeUrlFilter
{:toc}

---


### Spring Security 내부 구조 - DisableEncodeUrlFilter와 URL Rewriting 기반 세션 ID 노출 방지

Spring Security는 Servlet Filter를 기반으로 인증(Authentication), 인가(Authorization), 로그아웃, CSRF 방어 등 다양한 보안 기능을 제공합니다.

클라이언트가 HTTP 요청을 보내면 해당 요청은 Servlet Container에 도달합니다.

이후 Servlet FilterChain을 통해 Spring Security의 `DelegatingFilterProxy`가 실행되고, `FilterChainProxy`는 요청에 적합한 `SecurityFilterChain`을 선택합니다.

선택된 SecurityFilterChain에는 여러 보안 필터가 포함됩니다.

대표적으로 다음과 같습니다.

```text
SecurityFilterChain
       |
       v
DisableEncodeUrlFilter
       |
       v
WebAsyncManagerIntegrationFilter
       |
       v
SecurityContextHolderFilter
       |
       v
HeaderWriterFilter
       |
       v
CsrfFilter
       |
       v
LogoutFilter
       |
       v
Authentication Filter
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

실제 필터 목록은 Spring Security 버전과 보안 설정에 따라 달라집니다.

여기서 가장 먼저 살펴볼 필터는 다음 클래스입니다.

```java
DisableEncodeUrlFilter
```

이 필터는 Spring Security 5.7에서 도입되었으며, 일반적인 Spring Security 6.x Servlet 기반 구성에서 기본적으로 등록되는 보안 필터입니다.

이름을 보면 URL 인코딩을 비활성화하는 필터처럼 보입니다.

하지만 모든 URL 인코딩을 비활성화하는 것은 아닙니다.

**DisableEncodeUrlFilter의 핵심 목적은 URL Rewriting을 통해 세션 ID가 URL에 포함되는 것을 방지하는 것입니다.**

예를 들어 다음과 같은 URL이 있다고 가정하겠습니다.

```text
https://example.com/products;jsessionid=ABC123456789
```

여기서 `jsessionid`는 HTTP 세션을 식별하는 값입니다.

이 값이 URL에 포함되면 브라우저 방문 기록, 서버 접근 로그, 외부 시스템의 로그 등에 남을 수 있습니다.

세션 ID가 외부에 노출되면 세션 탈취(Session Hijacking) 등의 공격 위험이 증가합니다.

Spring Security는 이러한 위험을 줄이기 위해 `DisableEncodeUrlFilter`를 제공합니다.

이번에는 이 필터의 필요성을 이해하기 위해 먼저 HTTP 세션과 URL Rewriting의 관계부터 살펴보겠습니다.

---

### 개념

#### 1. HTTP 세션이란?

HTTP는 기본적으로 Stateless 프로토콜입니다.

따라서 각각의 HTTP 요청은 독립적으로 처리됩니다.

예를 들어 사용자가 로그인한 뒤 다음과 같은 요청을 보낸다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
Host: example.com
```

서버는 이 요청이 어떤 사용자의 요청인지 알아야 합니다.

세션 기반 인증에서는 서버가 사용자의 인증 상태를 HTTP 세션에 저장하고, 클라이언트에게 세션을 식별할 수 있는 값을 전달합니다.

일반적인 Servlet 기반 애플리케이션에서는 다음과 같은 쿠키를 사용할 수 있습니다.

```http
Set-Cookie: JSESSIONID=ABC123456789; Path=/; HttpOnly
```

브라우저는 이후 요청에서 해당 쿠키를 전송할 수 있습니다.

```http
GET /api/users/me HTTP/1.1
Host: example.com
Cookie: JSESSIONID=ABC123456789
```

서버는 전달받은 세션 ID를 이용하여 기존 세션을 식별합니다.

전체 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    participant H as HttpSession

    C->>S: 최초 HTTP 요청

    S->>H: 세션 생성

    H-->>S: Session ID

    S-->>C: Set-Cookie: JSESSIONID

    C->>S: Cookie: JSESSIONID

    S->>H: 세션 조회

    H-->>S: 기존 세션

    S-->>C: HTTP 응답
```

이 구조에서 중요한 것은 세션 ID입니다.

세션 ID는 서버에 저장된 세션을 식별하기 위한 값이며, 세션 기반 인증 환경에서는 중요한 보안 자격 증명으로 취급해야 합니다.

따라서 외부에 노출되지 않도록 관리해야 합니다.

---

### 2. 세션 ID를 전달하는 방식

Servlet 기반 애플리케이션에서는 세션 ID를 전달하는 방식으로 대표적으로 다음 두 가지를 사용할 수 있습니다.

| 방식 | 설명 |
|---|---|
| Cookie | HTTP Cookie를 이용하여 세션 ID 전달 |
| URL Rewriting | URL에 세션 ID를 포함하여 전달 |

일반적인 웹 애플리케이션에서는 Cookie 방식을 사용합니다.

하지만 Servlet은 쿠키를 사용할 수 없는 클라이언트에 대응하기 위해 URL Rewriting 방식도 지원합니다.

이 방식을 살펴보겠습니다.

---

### URL Rewriting이란?

#### 1. URL Rewriting의 개념

URL Rewriting은 세션을 유지하기 위해 URL 자체에 세션 식별자를 포함하는 방식입니다.

예를 들어 다음과 같은 URL이 있다고 가정하겠습니다.

```text
https://example.com/products
```

URL Rewriting이 적용되면 다음과 같은 형태가 될 수 있습니다.

```text
https://example.com/products;jsessionid=ABC123456789
```

여기서 다음 부분이 세션 식별자입니다.

```text
;jsessionid=ABC123456789
```

클라이언트가 해당 URL로 요청을 보내면 서버는 URL에 포함된 세션 ID를 이용하여 기존 세션을 식별할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    participant H as HttpSession

    C->>S: GET /products

    S->>H: 세션 생성

    H-->>S: Session ID

    S-->>C: /orders;jsessionid=ABC123

    C->>S: GET /orders;jsessionid=ABC123

    S->>H: 세션 ID로 조회

    H-->>S: 기존 세션

    S-->>C: HTTP 응답
```

이 방식은 쿠키를 사용하지 않고도 HTTP 요청 간 세션을 식별할 수 있도록 합니다.

하지만 보안 관점에서는 문제가 발생할 수 있습니다.

---

### 2. jsessionid는 쿼리 파라미터인가?

여기서 중요한 개념을 구분해야 합니다.

다음 URL을 살펴보겠습니다.

```text
https://example.com/products;jsessionid=ABC123
```

`jsessionid`는 일반적인 쿼리 파라미터가 아닙니다.

쿼리 파라미터는 일반적으로 `?` 뒤에 작성합니다.

예를 들어 다음과 같습니다.

```text
https://example.com/products?category=BOOK
```

반면 Servlet URL Rewriting에서 사용하는 `jsessionid`는 URL의 경로에 포함되는 **Path Parameter** 형태입니다.

```text
/products;jsessionid=ABC123
```

두 방식을 비교하면 다음과 같습니다.

| 구분 | Query Parameter | Path Parameter |
|---|---|---|
| 예시 | `?page=1` | `;jsessionid=ABC` |
| 위치 | URL의 Query 영역 | URL의 Path 영역 |
| 대표적인 용도 | 검색 및 조회 조건 | 경로 관련 부가 정보 |
| Servlet 세션 URL Rewriting | 일반적인 방식 아님 | 사용 가능 |

따라서 `DisableEncodeUrlFilter`를 단순히 쿼리 파라미터에서 세션 ID를 제거하는 필터라고 이해하는 것은 정확하지 않습니다.

**이 필터는 Servlet의 URL 인코딩 메서드가 세션 ID를 URL에 추가하지 못하도록 제어합니다.**

이 차이가 중요합니다.

---

### 왜 사용하는가?

#### 1. URL에 포함된 세션 ID는 쉽게 기록될 수 있다

일반적으로 URL은 여러 시스템에서 기록됩니다.

대표적으로 다음과 같습니다.

- 웹서버 접근 로그
- Reverse Proxy 및 API Gateway 로그
- 브라우저 방문 기록
- APM 및 분산 추적 시스템
- 외부 사이트로 전달되는 Referer 정보
- 사용자가 복사하거나 공유하는 링크

예를 들어 다음 요청이 들어왔다고 가정하겠습니다.

```http
GET /products;jsessionid=ABC123456789 HTTP/1.1
Host: example.com
```

웹서버가 요청 URI를 기록한다면 다음과 같은 로그가 남을 수 있습니다.

```text
GET /products;jsessionid=ABC123456789 200
```

이 경우 세션 ID가 로그에 기록됩니다.

만약 로그 조회 권한이 과도하게 부여되어 있거나 로그가 외부에 노출된다면 세션 식별자가 유출될 수 있습니다.

이를 구조로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Session ID 발급"] --> B["URL Rewriting"]

    B --> C["URL에 jsessionid 포함"]

    C --> D["서버 접근 로그"]
    C --> E["브라우저 기록"]
    C --> F["외부 링크 공유"]
    C --> G["관측 시스템"]

    D --> H["Session ID 노출 위험"]
    E --> H
    F --> H
    G --> H

    H --> I["세션 탈취 위험 증가"]
```

물론 세션 ID가 노출되었다고 해서 모든 환경에서 반드시 계정 탈취가 성공하는 것은 아닙니다.

세션 만료, 추가 인증, 세션 무효화 정책 등 다른 보안 통제도 영향을 미칩니다.

하지만 세션 식별자가 외부에 노출될 가능성을 줄이는 것 자체가 중요한 보안 조치입니다.

Jakarta Servlet 공식 명세 역시 URL Rewriting을 사용할 경우 세션 식별자가 로그, 북마크, URL 표시 영역 등에 노출될 수 있다고 설명합니다.

---

### 2. 세션 탈취 공격의 위험

세션 탈취(Session Hijacking)는 공격자가 유효한 세션 식별자를 획득하여 다른 사용자의 세션을 악용하는 공격입니다.

예를 들어 다음과 같은 상황을 생각해 볼 수 있습니다.

```text
사용자 A
   |
   v
서비스 로그인
   |
   v
세션 ID 발급
   |
   v
URL에 세션 ID 포함
   |
   v
로그 또는 외부 시스템에 기록
   |
   v
세션 ID 노출
```

서버가 유효한 세션 ID만으로 인증된 사용자를 식별하는 환경이라면, 해당 세션 ID의 노출은 심각한 위험이 될 수 있습니다.

따라서 다음과 같은 보호가 필요합니다.

```text
Session ID 보호
       |
       +-- HTTPS 사용
       |
       +-- Secure Cookie
       |
       +-- HttpOnly Cookie
       |
       +-- SameSite 정책
       |
       +-- URL Rewriting 제한
       |
       +-- 로그인 후 세션 ID 변경
       |
       +-- 로그아웃 시 세션 무효화
```

`DisableEncodeUrlFilter`는 이러한 세션 보호 정책 중 **URL Rewriting을 통한 세션 식별자 노출을 방지하는 역할**을 담당합니다.

모든 세션 보안을 이 필터 하나가 해결하는 것은 아닙니다.

---

### HttpServletResponse의 URL 인코딩 기능

#### 1. HttpServletResponse란?

Servlet Container는 HTTP 요청과 응답을 처리하기 위한 객체를 제공합니다.

대표적으로 다음 두 인터페이스가 있습니다.

```java
HttpServletRequest
```

```java
HttpServletResponse
```

HttpServletRequest는 클라이언트의 요청 정보를 나타냅니다.

HttpServletResponse는 클라이언트에게 반환할 HTTP 응답을 작성하는 데 사용됩니다.

패키지는 다음과 같습니다.

```java
jakarta.servlet.http.HttpServletResponse
```

HttpServletResponse에는 URL 인코딩과 관련된 다음 메서드가 존재합니다.

```java
String encodeURL(String url);
```

```java
String encodeRedirectURL(String url);
```

이 두 메서드는 Servlet 환경에서 URL Rewriting을 수행할 수 있도록 지원합니다.

---

### 2. encodeURL()

`encodeURL()`은 전달받은 URL에 세션 ID를 포함해야 하는지 판단하고, 필요한 경우 URL을 변경하는 메서드입니다.

예를 들어 다음 코드가 있다고 가정하겠습니다.

```java
String url = response.encodeURL("/products");
```

URL Rewriting이 필요한 환경에서는 다음과 같은 결과가 반환될 수 있습니다.

```text
/products;jsessionid=ABC123456789
```

하지만 모든 상황에서 세션 ID가 추가되는 것은 아닙니다.

세션 ID를 URL에 포함할 필요가 없다면 원래 URL을 그대로 반환할 수 있습니다.

```text
/products
```

따라서 다음과 같은 코드가 있다고 해서,

```java
response.encodeURL("/products");
```

항상 다음 결과가 만들어지는 것은 아닙니다.

```text
/products;jsessionid=...
```

이 차이를 이해하는 것이 중요합니다.

Servlet API는 Cookie 지원 여부, 세션 추적 설정 등에 따라 URL 인코딩 필요성을 판단하도록 정의하고 있습니다.

---

### 3. encodeRedirectURL()

`encodeRedirectURL()`은 Redirect에 사용할 URL을 처리하는 메서드입니다.

예를 들어 다음과 같습니다.

```java
String redirectUrl =
        response.encodeRedirectURL("/login");
```

URL Rewriting이 필요한 경우 다음과 같은 값이 반환될 수 있습니다.

```text
/login;jsessionid=ABC123456789
```

반면 필요하지 않다면 다음 값을 반환할 수 있습니다.

```text
/login
```

두 메서드를 비교하면 다음과 같습니다.

| 메서드 | 주요 목적 |
|---|---|
| `encodeURL()` | 일반적인 URL의 세션 추적 인코딩 |
| `encodeRedirectURL()` | Redirect에 사용할 URL의 세션 추적 인코딩 |

중요한 점은 두 메서드 모두 URL에 세션 식별자를 포함할 수 있다는 사실입니다.

따라서 두 메서드의 동작을 함께 제어해야 URL Rewriting을 통한 세션 ID 노출을 방지할 수 있습니다.

---

### 4. 일반적인 URL 인코딩과의 차이

여기서 다음 두 기능을 혼동해서는 안 됩니다.

```java
URLEncoder.encode(...)
```

```java
response.encodeURL(...)
```

두 메서드는 이름이 비슷하지만 목적이 다릅니다.

`URLEncoder`는 주로 `application/x-www-form-urlencoded` 형식에 맞춰 문자열을 인코딩하는 데 사용됩니다.

반면 HttpServletResponse의 `encodeURL()`은 Servlet 세션 추적을 위한 URL Rewriting과 연결됩니다.

예를 들어 다음과 같습니다.

```java
URLEncoder.encode(
        "Spring Security",
        StandardCharsets.UTF_8
);
```

이 코드는 다음과 같은 값을 만들 수 있습니다.

```text
Spring+Security
```

반면 다음 메서드는 세션 추적 정책에 따라 URL에 세션 ID를 포함할 수 있습니다.

```java
response.encodeURL("/products");
```

따라서 DisableEncodeUrlFilter는 공백, 한글, 특수문자에 대한 일반적인 URL 인코딩을 전부 비활성화하는 필터가 아닙니다.

**Servlet의 세션 ID 기반 URL Rewriting을 제한하는 필터입니다.**

---

### Tomcat에서는 URL Rewriting을 어떻게 처리할까?

#### 1. Tomcat의 Response 구현

Spring Boot에서 내장 Tomcat을 사용한다면 Servlet API의 실제 구현체를 살펴볼 수 있습니다.

Tomcat에는 다음 클래스가 존재합니다.

```java
org.apache.catalina.connector.Response
```

이 클래스는 HTTP 응답 처리와 관련된 내부 구현을 제공합니다.

여기에는 다음 메서드가 포함됩니다.

```java
encodeURL(String url)
```

```java
encodeRedirectURL(String url)
```

Tomcat은 이러한 메서드가 호출되었을 때 세션 ID를 URL에 포함할 필요가 있는지 확인합니다.

핵심적인 처리 과정을 개념적으로 표현하면 다음과 같습니다.

```java
public String encodeURL(String url) {

    if (isEncodeable(url)) {

        return toEncoded(
                url,
                currentSessionId
        );
    }

    return url;
}
```

위 코드는 실제 Tomcat 소스를 단순화한 의사 코드입니다.

핵심은 다음 조건입니다.

```java
isEncodeable(url)
```

Tomcat은 URL이 세션 ID 인코딩 대상인지 판단합니다.

조건을 충족하면 세션 ID를 포함한 URL을 반환할 수 있습니다.

반대로 조건을 충족하지 않으면 원래 URL을 그대로 반환합니다.

Tomcat 공식 API 문서에서도 `encodeURL()`이 필요할 경우 세션 ID를 포함하고, 그렇지 않으면 변경하지 않은 URL을 반환한다고 설명합니다.

---

### 2. Tomcat이 세션 ID를 URL에 추가하는 조건

Tomcat이 세션 ID를 URL에 추가하는지는 여러 조건의 영향을 받습니다.

대표적으로 다음과 같습니다.

| 조건 | 설명 |
|---|---|
| HTTP 세션 존재 여부 | 사용할 세션 ID가 존재하는가? |
| URL Rewriting 허용 여부 | URL 기반 세션 추적이 허용되는가? |
| Cookie 사용 여부 | Cookie로 세션을 추적할 수 있는가? |
| URL 대상 | 현재 애플리케이션의 세션 추적 대상인가? |
| 세션 식별 방식 | 이미 세션이 적절히 식별되고 있는가? |

따라서 다음과 같이 단정해서는 안 됩니다.

> Tomcat의 encodeURL()을 호출하면 무조건 세션 ID가 추가된다.

보다 정확하게는 다음과 같습니다.

**Tomcat은 URL Rewriting이 필요하고 허용되는 조건에서 세션 ID를 URL에 포함할 수 있습니다.**

이 차이를 이해해야 DisableEncodeUrlFilter의 역할도 정확하게 설명할 수 있습니다.

---

### DisableEncodeUrlFilter

#### 1. DisableEncodeUrlFilter란?

`DisableEncodeUrlFilter`는 Spring Security에서 제공하는 보안 필터입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.web.session.DisableEncodeUrlFilter
```

Spring Security 6.x에서 클래스의 상속 구조는 다음과 같습니다.

```java
public class DisableEncodeUrlFilter
        extends OncePerRequestFilter {
}
```

따라서 다음과 같은 상속 관계를 가집니다.

```mermaid
flowchart TD
    A["jakarta.servlet.Filter"]
    B["GenericFilterBean"]
    C["OncePerRequestFilter"]
    D["DisableEncodeUrlFilter"]

    A --> B
    B --> C
    C --> D
```

여기서 중요한 점은 DisableEncodeUrlFilter가 앞서 살펴본 OncePerRequestFilter를 상속한다는 사실입니다.

즉, HTTP 요청 처리에 필요한 공통 기능과 요청별 중복 필터링 제어 기능을 활용합니다.

실제 URL Rewriting 차단 로직은 `doFilterInternal()`에서 구현합니다.

Spring Security 공식 API 문서에서도 이 필터가 HttpServletResponse를 통한 세션 ID의 URL 포함을 방지한다고 명시합니다.

---

### 2. DisableEncodeUrlFilter의 내부 구현

Spring Security 6.2.x의 핵심 구현은 매우 간단합니다.

```java
public class DisableEncodeUrlFilter
        extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        filterChain.doFilter(
                request,
                new DisableEncodeUrlResponseWrapper(response)
        );
    }
}
```

이 코드에서 중요한 부분은 다음입니다.

```java
new DisableEncodeUrlResponseWrapper(response)
```

일반적인 Filter에서는 다음과 같이 요청과 응답을 전달합니다.

```java
filterChain.doFilter(
        request,
        response
);
```

하지만 DisableEncodeUrlFilter는 응답 객체를 그대로 전달하지 않습니다.

대신 다음처럼 Wrapper로 감싸서 전달합니다.

```java
filterChain.doFilter(
        request,
        new DisableEncodeUrlResponseWrapper(response)
);
```

이렇게 하면 이후 실행되는 보안 필터나 Controller에서 사용하는 HttpServletResponse의 특정 메서드 동작을 변경할 수 있습니다.

즉, **DisableEncodeUrlFilter는 HTTP 요청 자체를 변경하는 방식이 아니라 후속 처리에서 사용할 HttpServletResponse를 감싸는 방식으로 동작합니다.**

---

### HttpServletResponseWrapper란?

#### 1. Wrapper의 개념

Wrapper는 기존 객체를 감싸고 필요한 동작만 변경하는 구조입니다.

Servlet API에서는 다음 클래스를 제공합니다.

```java
HttpServletResponseWrapper
```

이 클래스는 HttpServletResponse 인터페이스를 구현하면서 기존 HttpServletResponse 객체를 내부적으로 보관합니다.

개념적으로 다음과 같습니다.

```text
HttpServletResponse
       |
       v
HttpServletResponseWrapper
       |
       v
실제 HttpServletResponse
```

Wrapper를 사용하면 기존 응답 객체의 모든 기능을 새로 구현하지 않고도 필요한 메서드만 재정의할 수 있습니다.

예를 들어 다음과 같습니다.

```java
public class CustomResponseWrapper
        extends HttpServletResponseWrapper {

    public CustomResponseWrapper(
            HttpServletResponse response
    ) {

        super(response);
    }

    @Override
    public String encodeURL(String url) {

        return url;
    }
}
```

이 코드는 `encodeURL()`이 호출되었을 때 기존 Servlet Container의 URL 인코딩 동작을 사용하지 않고 전달받은 URL을 그대로 반환합니다.

Wrapper의 다른 메서드는 특별히 재정의하지 않았다면 일반적으로 내부에 보관한 응답 객체에 작업을 위임합니다.

Jakarta Servlet 공식 API에서도 HttpServletResponseWrapper가 기존 HttpServletResponse를 감싸고 요청된 메서드 호출을 위임하는 구조임을 확인할 수 있습니다.

---

### 2. DisableEncodeUrlResponseWrapper

DisableEncodeUrlFilter 내부에는 다음과 같은 Wrapper가 존재합니다.

```java
DisableEncodeUrlResponseWrapper
```

핵심 구조는 다음과 같습니다.

```java
private static final class DisableEncodeUrlResponseWrapper
        extends HttpServletResponseWrapper {

    private DisableEncodeUrlResponseWrapper(
            HttpServletResponse response
    ) {

        super(response);
    }

    @Override
    public String encodeRedirectURL(String url) {

        return url;
    }

    @Override
    public String encodeURL(String url) {

        return url;
    }
}
```

여기서 가장 중요한 부분은 두 메서드입니다.

첫 번째는 다음과 같습니다.

```java
@Override
public String encodeRedirectURL(String url) {

    return url;
}
```

두 번째는 다음과 같습니다.

```java
@Override
public String encodeURL(String url) {

    return url;
}
```

두 메서드 모두 전달받은 URL을 그대로 반환합니다.

따라서 후속 처리에서 `encodeURL()` 또는 `encodeRedirectURL()`을 호출하더라도 기존 Servlet Container의 세션 ID 추가 로직으로 연결되지 않습니다.

이것이 DisableEncodeUrlFilter의 핵심 동작입니다.

---

### 3. 응답 객체를 감싸는 이유

만약 DisableEncodeUrlFilter가 다음과 같이 구현되었다면 어떨까요?

```java
filterChain.doFilter(
        request,
        response
);
```

이 경우 후속 처리에서는 기존 HttpServletResponse를 사용합니다.

따라서 다음 코드가 실행되면 Servlet Container의 기존 URL 인코딩 로직이 호출될 수 있습니다.

```java
response.encodeURL("/products");
```

하지만 DisableEncodeUrlResponseWrapper를 사용하면 구조가 달라집니다.

```text
원래 HttpServletResponse
         |
         v
DisableEncodeUrlResponseWrapper
         |
         v
다음 Security Filter
         |
         v
DispatcherServlet
         |
         v
Controller
```

Controller에서 다음 코드를 실행합니다.

```java
response.encodeURL("/products");
```

그러면 Wrapper에서 재정의한 메서드가 실행됩니다.

```java
@Override
public String encodeURL(String url) {

    return url;
}
```

결과는 다음과 같습니다.

```text
/products
```

세션 ID가 추가되지 않습니다.

이러한 구조를 통해 기존 Tomcat이나 Servlet Container의 구현 자체를 수정하지 않고도 URL Rewriting을 제한할 수 있습니다.

---

### 구조

#### DisableEncodeUrlFilter의 전체 동작 과정

전체 요청 처리 구조를 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant T as Tomcat
    participant F as DisableEncodeUrlFilter
    participant W as DisableEncodeUrlResponseWrapper
    participant D as DispatcherServlet
    participant A as Controller

    C->>T: HTTP Request

    T->>F: doFilter()

    F->>W: HttpServletResponse 감싸기

    F->>D: Wrapper 전달

    D->>A: Controller 호출

    A->>W: encodeURL("/products")

    W-->>A: "/products"

    A-->>D: 응답 생성

    D-->>T: HTTP 응답 처리

    T-->>C: HTTP Response
```

여기서 핵심적인 흐름은 다음과 같습니다.

```text
HTTP 요청
     |
     v
DisableEncodeUrlFilter
     |
     v
HttpServletResponseWrapper 생성
     |
     v
후속 필터에 Wrapper 전달
     |
     v
Controller
     |
     v
encodeURL() 호출
     |
     v
URL 원문 반환
```

이 구조는 매우 단순합니다.

하지만 세션 식별자가 URL에 포함되는 것을 제한한다는 점에서 중요한 보안 기능입니다.

---

### 왜 SecurityFilterChain의 앞부분에 위치할까?

일반적인 Spring Security 6.x 구성에서 DisableEncodeUrlFilter는 SecurityFilterChain의 가장 앞부분에 배치됩니다.

그 이유를 이해하려면 이 필터가 요청을 차단하는 것이 아니라 **응답 객체를 감싸는 필터**라는 점을 생각해야 합니다.

예를 들어 다음과 같은 필터 체인이 있다고 가정하겠습니다.

```text
DisableEncodeUrlFilter
       |
       v
Authentication Filter
       |
       v
AuthorizationFilter
       |
       v
Controller
```

DisableEncodeUrlFilter는 먼저 HttpServletResponse를 감쌉니다.

그다음 후속 필터로 전달합니다.

따라서 인증 처리나 Controller에서 사용하는 응답 객체에도 Wrapper가 적용됩니다.

만약 응답을 감싸는 작업이 너무 늦게 수행된다면, 앞선 처리 단계에서 이미 URL 인코딩 메서드가 호출되었을 수 있습니다.

따라서 **후속 처리 전반에 URL Rewriting 제한을 적용할 수 있도록 체인의 앞부분에서 응답을 감싸는 구조**가 적절합니다.

다만 실제 필터의 순서는 Spring Security 설정에 따라 달라질 수 있으므로 런타임에서 확인하는 것이 좋습니다.

---

### DisableEncodeUrlFilter는 모든 URL을 검사하는가?

여기서 주의해야 할 부분이 있습니다.

DisableEncodeUrlFilter는 모든 URL 문자열을 검색해서 `jsessionid`를 삭제하는 필터가 아닙니다.

예를 들어 클라이언트가 처음부터 다음과 같은 URL로 요청했다고 가정하겠습니다.

```http
GET /products;jsessionid=ABC123 HTTP/1.1
```

DisableEncodeUrlFilter는 이 문자열을 직접 분석하여 해당 부분을 제거하는 역할을 하지 않습니다.

핵심 동작은 다음 메서드의 결과를 변경하는 것입니다.

```java
response.encodeURL(...)
```

```java
response.encodeRedirectURL(...)
```

즉, **서버가 URL을 생성하거나 인코딩하는 과정에서 세션 ID가 자동으로 포함되는 것을 방지하는 기능**입니다.

이미 외부에서 전달된 URL의 세션 식별자를 제거하거나 거부하는 문제는 별도로 검토해야 합니다.

Spring Security의 `HttpFirewall`, Servlet Container의 세션 추적 설정, Reverse Proxy 정책 등이 이러한 처리와 관련될 수 있습니다.

따라서 DisableEncodeUrlFilter를 모든 형태의 세션 ID 노출을 차단하는 완전한 방어 수단으로 이해해서는 안 됩니다.

---

### 예제

#### 1. Spring Boot에서 실제 동작 확인하기

이번에는 DisableEncodeUrlFilter의 동작을 직접 확인하는 예제를 작성하겠습니다.

기준 환경은 다음과 같습니다.

| 항목 | 환경 |
|---|---|
| Java | 17 이상 |
| Spring Boot | 3.2.x |
| Spring Security | 6.2.x |
| Servlet Container | Tomcat |
| 확인 대상 | DisableEncodeUrlFilter |
| 주요 메서드 | encodeURL, encodeRedirectURL |

먼저 필요한 의존성을 추가합니다.

#### build.gradle

```groovy
dependencies {

    implementation 'org.springframework.boot:spring-boot-starter-web'

    implementation 'org.springframework.boot:spring-boot-starter-security'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'

    testImplementation 'org.springframework.security:spring-security-test'
}
```

이후 SecurityConfig를 생성합니다.

---

### 2. SecurityConfig 구현

다음과 같이 설정합니다.

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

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
                        .requestMatchers("/demo/**").permitAll()
                        .anyRequest().authenticated()
                )

                .sessionManagement(session -> session
                        .enableSessionUrlRewriting(false)
                );

        return http.build();
    }
}
```

이 코드에서 중요한 부분은 다음과 같습니다.

```java
.enableSessionUrlRewriting(false)
```

이 설정은 세션 ID를 URL에 포함하는 기능을 허용하지 않겠다는 의미입니다.

Spring Security 6.2.x에서 기본값 역시 `false`입니다.

따라서 일반적인 환경에서는 명시적으로 설정하지 않아도 URL Rewriting을 제한하는 구성이 적용됩니다.

여기서는 동작 원리를 명확하게 보여주기 위해 설정을 직접 작성했습니다.

---

### 3. Controller 구현

이번에는 실제로 HttpServletResponse의 두 메서드를 호출하는 Controller를 작성하겠습니다.

```java
package com.example.demo.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/demo")
public class EncodeUrlController {

    @GetMapping("/encoded")
    public Map<String, String> encoded(
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        request.getSession(true);

        String encodedUrl =
                response.encodeURL("/demo/next");

        String encodedRedirectUrl =
                response.encodeRedirectURL("/demo/next");

        Map<String, String> result =
                new LinkedHashMap<>();

        result.put("encodeURL", encodedUrl);

        result.put(
                "encodeRedirectURL",
                encodedRedirectUrl
        );

        return result;
    }

    @GetMapping("/next")
    public String next() {

        return "next";
    }
}
```

이 코드에서 중요한 부분을 하나씩 살펴보겠습니다.

먼저 다음 코드를 실행합니다.

```java
request.getSession(true);
```

현재 요청에 HTTP 세션이 없다면 새로운 세션을 생성합니다.

세션이 존재한다면 기존 세션을 반환합니다.

이후 다음 메서드를 호출합니다.

```java
response.encodeURL("/demo/next");
```

그리고 다음 메서드도 호출합니다.

```java
response.encodeRedirectURL("/demo/next");
```

이렇게 하면 DisableEncodeUrlFilter가 적용된 환경에서 두 메서드가 어떤 값을 반환하는지 확인할 수 있습니다.

---

### 4. HTTP 요청 실행

애플리케이션을 실행한 뒤 다음 명령어를 사용합니다.

```bash
curl -i http://localhost:8080/demo/encoded
```

`curl`은 HTTP 요청을 보내는 명령어입니다.

`-i` 옵션은 응답 헤더도 함께 출력합니다.

DisableEncodeUrlFilter가 적용되어 있다면 응답 본문은 다음과 같은 형태가 됩니다.

```json
{
  "encodeURL": "/demo/next",
  "encodeRedirectURL": "/demo/next"
}
```

두 메서드 모두 원래 URL을 반환합니다.

여기서 중요한 점은 다음과 같습니다.

```text
/demo/next
```

다음과 같은 세션 ID가 추가되지 않습니다.

```text
/demo/next;jsessionid=...
```

이는 DisableEncodeUrlFilter가 URL Rewriting을 제한하고 있기 때문입니다.

다만 이 예제에서 HTTP 세션 자체를 생성했으므로 응답 헤더에 `JSESSIONID` 쿠키가 포함될 수 있습니다.

**DisableEncodeUrlFilter는 세션 쿠키를 삭제하는 필터가 아닙니다.**

URL에 세션 ID가 추가되는 것과 쿠키를 통해 세션 ID를 전달하는 것은 서로 다른 동작입니다.

---

### 5. URL Rewriting을 활성화하면 어떻게 될까?

비교를 위해 다음 설정을 사용할 수 있습니다.

```java
.sessionManagement(session -> session
        .enableSessionUrlRewriting(true)
)
```

이 설정은 URL Rewriting을 허용합니다.

하지만 이 설정을 적용했다고 해서 모든 `encodeURL()` 호출에 반드시 `jsessionid`가 추가되는 것은 아닙니다.

실제 결과는 Tomcat의 세션 추적 설정, 쿠키 사용 여부, 세션 존재 여부 등에도 영향을 받습니다.

URL Rewriting이 필요한 조건이 충족되면 다음과 같은 결과가 발생할 수 있습니다.

```json
{
  "encodeURL": "/demo/next;jsessionid=ABC123",
  "encodeRedirectURL": "/demo/next;jsessionid=ABC123"
}
```

반대로 조건을 충족하지 않으면 기존 URL이 그대로 반환될 수 있습니다.

따라서 실제 결과를 검증할 때는 다음 조건을 함께 확인해야 합니다.

| 확인 항목 | 목적 |
|---|---|
| HTTP 세션 생성 여부 | 세션 ID가 존재하는지 확인 |
| Cookie 전달 여부 | 세션 추적 방식 확인 |
| URL Rewriting 허용 여부 | Spring Security 설정 확인 |
| Servlet Container 설정 | URL 기반 세션 추적 가능 여부 확인 |
| 응답 Wrapper 적용 여부 | DisableEncodeUrlFilter 동작 확인 |

이처럼 단순히 `enableSessionUrlRewriting(true)`만 설정한 뒤 결과를 단정해서는 안 됩니다.

---

### DisableEncodeUrlFilter를 비활성화하는 방법

이번 주제에서 설정상의 차이를 정확하게 이해할 필요가 있습니다.

#### 1. sessionManagement().disable()

Spring Security에서는 다음과 같이 설정할 수 있습니다.

```java
http.sessionManagement(session -> session.disable());
```

이 설정은 SessionManagementConfigurer를 비활성화합니다.

해당 Configurer를 통해 등록되는 DisableEncodeUrlFilter도 제외될 수 있습니다.

따라서 실제 SecurityFilterChain에서 해당 필터가 사라지는 모습을 확인할 수 있습니다.

하지만 주의해야 합니다.

**이 코드는 DisableEncodeUrlFilter 하나만 선택적으로 비활성화하는 설정이 아닙니다.**

SessionManagementConfigurer 자체를 비활성화하는 방식입니다.

따라서 관련 세션 보안 구성에도 영향을 줄 수 있습니다.

특히 세션 고정 공격 방어, 세션 인증 전략, 동시 세션 관리 등을 사용하는 애플리케이션에서는 설정 변경의 영향을 검토해야 합니다.

따라서 단순히 필터 목록에서 DisableEncodeUrlFilter를 제거하기 위한 목적으로 SessionManagementConfigurer 전체를 비활성화하는 것은 권장하지 않습니다.

---

### 2. enableSessionUrlRewriting(false)

반면 다음 코드는 다릅니다.

```java
http.sessionManagement(session -> session
        .enableSessionUrlRewriting(false)
);
```

이 설정은 URL Rewriting을 허용하지 않도록 구성합니다.

즉, URL에 세션 ID가 추가되는 것을 방지하는 방향입니다.

두 설정의 차이를 비교하면 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| `sessionManagement().disable()` | 세션 관리 관련 Configurer 비활성화 |
| `enableSessionUrlRewriting(false)` | 세션 ID의 URL Rewriting 금지 |
| `enableSessionUrlRewriting(true)` | 세션 ID의 URL Rewriting 허용 |

여기서 가장 중요한 결론은 다음과 같습니다.

**세션 ID의 URL 노출을 방지하고 싶다면 DisableEncodeUrlFilter를 제거하는 것이 아니라 URL Rewriting을 비활성화한 상태로 유지해야 합니다.**

Spring Security의 `SessionManagementConfigurer` 공식 API에서도 `enableSessionUrlRewriting(false)`가 기본값임을 확인할 수 있습니다.

---

### 3. SessionCreationPolicy.STATELESS와의 차이

JWT 기반 API 서버에서는 다음 설정을 자주 사용합니다.

```java
http.sessionManagement(session -> session
        .sessionCreationPolicy(
                SessionCreationPolicy.STATELESS
        )
);
```

이 설정은 Spring Security가 인증 상태 유지를 위해 HTTP 세션을 사용하지 않도록 구성하는 데 사용합니다.

반면 다음 설정은 URL Rewriting 정책입니다.

```java
.enableSessionUrlRewriting(false)
```

두 설정은 서로 다른 목적을 가집니다.

| 구분 | STATELESS | enableSessionUrlRewriting(false) |
|---|---|---|
| 목적 | Spring Security의 세션 기반 인증 상태 유지 방지 | 세션 ID의 URL 포함 방지 |
| 주요 관심사 | 인증 상태 관리 | URL 기반 세션 추적 |
| HTTP 세션 자체 제거 | 보장하지 않음 | 수행하지 않음 |
| URL Rewriting 차단 | 직접적인 설정 목적 아님 | 직접적인 설정 목적 |
| 대표적인 활용 | JWT 기반 API | Servlet 기반 웹 보안 |

따라서 다음과 같이 이해해야 합니다.

**Stateless 인증과 URL Rewriting 제한은 서로 관련이 있지만 동일한 보안 설정이 아닙니다.**

특히 `STATELESS`를 설정했다고 해서 애플리케이션의 다른 코드가 `HttpSession`을 생성하는 것까지 모두 차단되는 것은 아닙니다.

---

### Servlet Container 수준에서 URL Rewriting 제한하기

Spring Security는 DisableEncodeUrlFilter를 통해 URL Rewriting을 제한할 수 있습니다.

하지만 보다 강한 방어를 위해 Servlet Container 수준에서도 세션 추적 방식을 제한할 수 있습니다.

Spring Boot에서는 다음 설정을 고려할 수 있습니다.

#### application.yml

```yaml
server:
  servlet:
    session:
      tracking-modes:
        - cookie
```

이 설정은 Servlet 세션 추적에 Cookie 방식을 사용하도록 제한하는 구성입니다.

따라서 URL 기반 세션 추적을 사용하지 않도록 설정할 수 있습니다.

이러한 설정은 DisableEncodeUrlFilter와 서로 다른 계층에서 동작합니다.

```text
Spring Security
       |
       v
DisableEncodeUrlFilter
       |
       v
HttpServletResponse URL 인코딩 제한
```

```text
Servlet Container
       |
       v
Session Tracking Mode
       |
       v
Cookie 기반 세션 추적
```

두 방식을 함께 활용하면 서로 다른 계층에서 URL 기반 세션 추적을 제한할 수 있습니다.

다만 실제 설정이 적용되는 범위와 효과는 사용하는 Servlet Container 및 배포 환경에 따라 확인해야 합니다.

---

### DisableEncodeUrlFilter의 동작을 테스트하는 방법

실제 Tomcat에서는 URL 인코딩 조건에 따라 세션 ID 추가 여부가 달라질 수 있습니다.

따라서 필터 자체의 동작을 확인하려면 URL 인코딩을 수행하는 응답 객체를 가정하고 테스트하는 방법이 유용합니다.

예를 들어 기존 HttpServletResponse가 다음 값을 반환한다고 가정하겠습니다.

```text
/next;jsessionid=DEMO_SESSION
```

DisableEncodeUrlFilter가 적용된 이후에는 다음 값이 반환되어야 합니다.

```text
/next
```

이제 이를 테스트 코드로 확인하겠습니다.

#### DisableEncodeUrlFilterTest.java

```java
package com.example.demo.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletResponse;

import org.junit.jupiter.api.Test;

import org.springframework.mock.web.MockHttpServletRequest;

import org.springframework.security.web.session.DisableEncodeUrlFilter;

import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class DisableEncodeUrlFilterTest {

    @Test
    void shouldPreventSessionIdFromBeingAddedToUrl()
            throws Exception {

        HttpServletResponse originalResponse =
                mock(HttpServletResponse.class);

        when(originalResponse.encodeURL("/next"))
                .thenReturn("/next;jsessionid=DEMO_SESSION");

        AtomicReference<String> actual =
                new AtomicReference<>();

        FilterChain chain = (request, response) -> {

            HttpServletResponse wrappedResponse =
                    (HttpServletResponse) response;

            actual.set(
                    wrappedResponse.encodeURL("/next")
            );
        };

        DisableEncodeUrlFilter filter =
                new DisableEncodeUrlFilter();

        filter.doFilter(
                new MockHttpServletRequest(),
                originalResponse,
                chain
        );

        assertEquals(
                "/next",
                actual.get()
        );
    }
}
```

이 테스트는 실제 Servlet Container의 URL Rewriting 조건을 재현하는 통합 테스트가 아닙니다.

대신 기존 HttpServletResponse가 세션 ID를 추가하는 동작을 한다고 가정한 상태에서, **DisableEncodeUrlFilter가 후속 처리에 전달하는 응답 Wrapper가 URL을 변경하지 않고 반환하는지** 검증하는 단위 테스트입니다.

핵심은 다음 부분입니다.

```java
wrappedResponse.encodeURL("/next");
```

이 메서드를 호출했을 때 기존 HttpServletResponse의 동작이 아니라 DisableEncodeUrlResponseWrapper에서 재정의한 동작이 적용됩니다.

예상 결과는 다음과 같습니다.

```text
Expected : /next
Actual   : /next
```

이 방식은 실제 서버의 쿠키 상태나 세션 생성 조건에 의존하지 않고 필터의 핵심 동작을 검증할 수 있다는 장점이 있습니다.

---

### 실무에서의 활용

#### 1. DisableEncodeUrlFilter를 불필요하게 제거하지 않는다

일반적인 Spring Security Servlet 기반 애플리케이션에서는 DisableEncodeUrlFilter를 유지하는 것이 좋습니다.

이 필터는 간단한 Wrapper를 통해 세션 ID의 URL 포함을 방지합니다.

따라서 특별한 이유 없이 SessionManagementConfigurer를 비활성화하여 해당 필터를 제거할 필요는 없습니다.

오히려 세션 관련 보안 기능이 함께 영향을 받을 수 있습니다.

---

#### 2. Cookie 기반 세션 추적을 우선 고려한다

현대적인 웹 애플리케이션에서는 일반적으로 Cookie 기반 세션 추적이 적합합니다.

```text
Cookie: JSESSIONID=...
```

이 방식을 사용하면 세션 ID를 URL에 직접 포함하지 않아도 됩니다.

다만 Cookie도 중요한 인증 정보를 포함하므로 Secure, HttpOnly, SameSite 등의 정책을 함께 고려해야 합니다.

---

#### 3. HTTPS를 사용한다

DisableEncodeUrlFilter는 세션 ID의 URL 포함을 방지합니다.

하지만 HTTP 요청 자체의 전송 구간을 암호화하는 기능은 제공하지 않습니다.

따라서 실제 운영 환경에서는 HTTPS를 사용해야 합니다.

특히 세션 쿠키에는 Secure 속성을 적용하여 HTTPS 연결에서만 전송되도록 구성하는 것이 좋습니다.

---

#### 4. URL에 이미 포함된 세션 ID를 제거하는 필터라고 생각하지 않는다

DisableEncodeUrlFilter는 서버가 URL을 인코딩하는 과정에서 세션 ID가 포함되는 것을 제한합니다.

따라서 외부에서 전달된 모든 URL을 검사하여 세션 ID를 제거하는 기능은 아닙니다.

이미 URL에 포함된 세션 ID를 어떻게 처리할지는 Servlet Container와 HttpFirewall 등의 설정을 별도로 확인해야 합니다.

---

#### 5. URL Rewriting과 Redirect를 구분한다

URL Rewriting과 Redirect는 서로 다른 개념입니다.

Redirect는 클라이언트에게 다른 URL로 이동하도록 안내하는 HTTP 응답 방식입니다.

URL Rewriting은 URL 자체에 세션 식별자를 포함하는 방식입니다.

따라서 다음 두 코드는 목적이 다릅니다.

```java
response.sendRedirect("/login");
```

```java
response.encodeRedirectURL("/login");
```

`sendRedirect()`는 Redirect 응답을 생성하는 API입니다.

`encodeRedirectURL()`은 Redirect에 사용할 URL에 세션 ID를 포함해야 하는지 판단할 수 있는 API입니다.

이 둘을 혼동해서는 안 됩니다.

또한 DisableEncodeUrlFilter가 적용되어 있다고 해서 개발자가 직접 문자열에 추가한 세션 ID까지 자동으로 제거되는 것은 아닙니다.

---

#### 6. 서버 접근 로그에 세션 ID가 남지 않는지 확인한다

애플리케이션에서 URL Rewriting을 비활성화했더라도 실제 운영 로그를 확인할 필요가 있습니다.

예를 들어 다음과 같은 요청이 기록되는지 점검할 수 있습니다.

```text
/products;jsessionid=...
```

이러한 로그가 발견되면 다음 사항을 확인해야 합니다.

```text
세션 ID가 어떤 경로로 URL에 포함되었는가?

클라이언트가 직접 전달한 값인가?

서버가 URL을 생성하면서 추가한 값인가?

Reverse Proxy가 어떤 요청 URI를 기록하는가?

접근 로그에 민감 정보가 포함되는가?
```

특히 API Gateway나 Reverse Proxy를 사용하는 환경에서는 애플리케이션 내부의 보안 설정과 외부 로그 정책을 함께 검토하는 것이 좋습니다.

---

#### 7. JWT 기반 API에서도 세션 관련 설정을 점검한다

JWT 인증을 사용하는 API 서버에서도 DisableEncodeUrlFilter가 등록될 수 있습니다.

이때 JWT를 사용한다는 이유만으로 모든 Servlet 세션 관련 보안 정책이 불필요하다고 판단해서는 안 됩니다.

예를 들어 애플리케이션의 다른 기능에서 HTTP 세션을 생성할 수 있습니다.

또한 일부 라이브러리나 웹 기능이 세션에 의존할 수도 있습니다.

따라서 JWT 기반 API에서는 다음 항목을 함께 확인하는 것이 좋습니다.

| 확인 항목 | 목적 |
|---|---|
| SessionCreationPolicy | 인증 상태 저장 정책 |
| HttpSession 생성 코드 | 의도하지 않은 세션 생성 확인 |
| URL Rewriting | 세션 ID의 URL 포함 방지 |
| Cookie 설정 | 세션 및 인증 쿠키 보호 |
| SecurityFilterChain | 실제 보안 필터 적용 여부 |

---

#### 8. 여러 SecurityFilterChain을 사용하는 경우 각각 확인한다

Spring Security에서는 여러 SecurityFilterChain을 등록할 수 있습니다.

예를 들어 다음과 같습니다.

```text
SecurityFilterChain A

/api/**
```

```text
SecurityFilterChain B

/admin/**
```

FilterChainProxy는 현재 요청과 처음 일치하는 체인을 선택합니다.

따라서 어떤 체인이 선택되는지에 따라 DisableEncodeUrlFilter의 적용 여부도 달라질 수 있습니다.

특히 특정 SecurityFilterChain에서 SessionManagementConfigurer를 비활성화했거나, 해당 요청이 Spring Security 필터 체인 자체를 통과하지 않는다면 예상한 보호가 적용되지 않을 수 있습니다.

따라서 다중 SecurityFilterChain 환경에서는 요청 경로별 필터 구성을 확인해야 합니다.

---

#### 9. HttpServletResponseWrapper의 적용 순서를 고려한다

DisableEncodeUrlFilter는 HttpServletResponse를 감싸는 방식으로 동작합니다.

그런데 애플리케이션에 다른 Response Wrapper가 존재할 수도 있습니다.

예를 들어 다음과 같은 필터입니다.

```text
응답 로깅 Filter

응답 압축 Filter

응답 본문 가공 Filter

URL 인코딩 관련 Filter
```

이러한 필터들이 서로 다른 위치에서 HttpServletResponse를 감쌀 수 있습니다.

따라서 Wrapper가 중첩될 때 어떤 메서드가 최종적으로 실행되는지 확인해야 합니다.

특히 다른 Wrapper가 `encodeURL()` 또는 `encodeRedirectURL()`을 재정의한다면 필터 순서가 중요해질 수 있습니다.

---

#### 10. ResourceUrlEncodingFilter와의 관계를 고려한다

Spring Framework에는 다음과 같은 필터도 존재합니다.

```java
ResourceUrlEncodingFilter
```

이 필터는 정적 리소스 URL을 처리하는 기능과 관련되어 있습니다.

일부 URL 처리 과정에서 HttpServletResponse의 `encodeURL()`을 활용할 수 있습니다.

따라서 DisableEncodeUrlFilter처럼 같은 메서드를 재정의하는 Wrapper가 존재하는 경우에는 실제 적용 순서를 고려해야 합니다.

Spring Security의 SessionManagementConfigurer 공식 API 문서 역시 `encodeURL()` 또는 `encodeRedirectURL()`을 재정의하는 다른 구성요소와의 순서 문제를 주의하도록 안내합니다.

---

#### 11. 세션 고정 공격 방어와 구분한다

URL Rewriting을 제한하는 것과 세션 고정 공격(Session Fixation)을 방어하는 것은 서로 다른 보안 기능입니다.

세션 고정 공격은 사용자가 인증하기 전의 세션 ID를 공격자가 알고 있거나 지정한 상태에서, 사용자의 인증 이후에도 해당 세션 ID가 유지되는 상황을 악용하는 공격입니다.

Spring Security는 로그인 성공 시 세션 ID를 변경하는 등의 세션 고정 공격 방어 기능을 제공합니다.

반면 DisableEncodeUrlFilter는 세션 ID가 URL에 포함되는 것을 제한합니다.

따라서 두 기능은 다음과 같이 구분됩니다.

| 구분 | 주요 목적 |
|---|---|
| DisableEncodeUrlFilter | URL을 통한 세션 ID 노출 방지 |
| Session Fixation Protection | 인증 전후 세션 식별자 악용 방지 |
| Session Invalidation | 세션 무효화 |
| Session Timeout | 유효하지 않은 장기 세션 제한 |

서로 다른 공격 경로를 방어하는 기능이므로 각각의 정책을 검토해야 합니다.

---

#### 12. 세션 쿠키의 보안 속성을 함께 관리한다

DisableEncodeUrlFilter는 세션 쿠키를 보호하는 기능을 직접 수행하지 않습니다.

따라서 Cookie 기반 세션 인증을 사용하는 경우에는 쿠키 설정도 중요합니다.

Spring Boot에서는 다음과 같은 설정을 사용할 수 있습니다.

```yaml
server:
  servlet:
    session:
      tracking-modes:
        - cookie

      cookie:
        http-only: true
        secure: true
        same-site: lax
```

각 설정의 의미는 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| tracking-modes | 세션 추적 방식 |
| http-only | JavaScript의 쿠키 접근 제한 |
| secure | HTTPS 연결에서 쿠키 전송 |
| same-site | Cross-Site 요청에서 쿠키 전송 정책 |

위 설정은 HTTPS를 사용하는 일반적인 웹 환경을 가정한 예시입니다.

실제 서비스에서는 인증 방식, 프론트엔드 도메인, Cross-Site 요청 여부에 따라 Cookie 정책을 조정해야 합니다.

---

### DisableEncodeUrlFilter 관련 주요 오해

지금까지 살펴본 내용을 바탕으로 자주 발생하는 오해를 정리하겠습니다.

| 오해 | 정확한 설명 |
|---|---|
| URL 인코딩을 전부 비활성화한다 | 세션 ID의 URL Rewriting을 제한한다 |
| 모든 URL에 포함된 jsessionid를 제거한다 | encodeURL 및 encodeRedirectURL 동작을 재정의한다 |
| Tomcat은 무조건 URL에 세션 ID를 추가한다 | 필요한 조건에서만 추가할 수 있다 |
| 필터를 제거하면 세션 ID 노출이 방지된다 | 오히려 기존 URL 인코딩 동작이 허용될 수 있다 |
| sessionManagement().disable()은 필터 하나만 제거한다 | 관련 Configurer 전체를 비활성화한다 |
| STATELESS를 사용하면 HttpSession이 절대 생성되지 않는다 | Spring Security의 인증 상태 유지 정책과 애플리케이션의 세션 생성은 구분해야 한다 |
| 이 필터가 JSESSIONID Cookie를 제거한다 | 쿠키 삭제 기능은 수행하지 않는다 |
| HttpServletResponseWrapper가 모든 응답 기능을 변경한다 | 필요한 메서드만 재정의할 수 있다 |
| Redirect를 비활성화하는 필터다 | Redirect 자체가 아니라 URL 인코딩 메서드를 제어한다 |
| URL Rewriting만 막으면 세션 보안이 완성된다 | HTTPS, Cookie 보호, 세션 고정 방어 등이 추가로 필요하다 |

이러한 차이를 이해하면 DisableEncodeUrlFilter의 정확한 책임을 설명할 수 있습니다.

---

### 정리

Spring Security의 `DisableEncodeUrlFilter`는 SecurityFilterChain에서 기본적으로 사용되는 세션 보안 필터입니다.

이 필터의 핵심 목적은 **Servlet의 URL Rewriting 기능으로 인해 세션 ID가 URL에 포함되는 것을 방지하는 것**입니다.

Servlet 환경에서는 다음과 같은 URL이 생성될 수 있습니다.

```text
/products;jsessionid=ABC123456789
```

이러한 URL은 서버 접근 로그, 브라우저 기록, 외부 링크 공유 등을 통해 세션 ID가 노출될 위험이 있습니다.

따라서 Spring Security는 DisableEncodeUrlFilter를 통해 이러한 동작을 제한합니다.

DisableEncodeUrlFilter는 다음 클래스를 상속합니다.

```java
OncePerRequestFilter
```

그리고 `doFilterInternal()`에서 HttpServletResponse를 Wrapper로 감싸서 전달합니다.

```java
@Override
protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {

    filterChain.doFilter(
            request,
            new DisableEncodeUrlResponseWrapper(response)
    );
}
```

여기서 중요한 부분은 다음 코드입니다.

```java
new DisableEncodeUrlResponseWrapper(response)
```

이 Wrapper는 다음 두 메서드를 재정의합니다.

```java
@Override
public String encodeRedirectURL(String url) {

    return url;
}
```

```java
@Override
public String encodeURL(String url) {

    return url;
}
```

따라서 기존 Servlet Container의 URL Rewriting 동작을 사용하지 않고 전달받은 URL을 그대로 반환합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["DisableEncodeUrlFilter"]

    B --> C["DisableEncodeUrlResponseWrapper 생성"]

    C --> D["후속 Security Filter"]

    D --> E["DispatcherServlet"]

    E --> F["Controller"]

    F --> G["encodeURL 호출"]

    G --> H["Wrapper에서 메서드 재정의"]

    H --> I["URL 원문 반환"]

    I --> J["세션 ID 자동 추가 방지"]
```

여기서 반드시 이해해야 할 부분이 있습니다.

**DisableEncodeUrlFilter는 HTTP 세션을 생성하거나 삭제하는 필터가 아닙니다.**

또한 모든 URL에서 세션 ID를 검색하여 제거하는 필터도 아닙니다.

HttpServletResponse의 특정 URL 인코딩 메서드를 재정의하여 세션 ID가 자동으로 URL에 포함되는 것을 제한합니다.

그리고 다음 두 설정을 구분해야 합니다.

```java
http.sessionManagement(session -> session.disable());
```

이 코드는 SessionManagementConfigurer 자체를 비활성화합니다.

반면 다음 코드는 URL Rewriting을 제한합니다.

```java
http.sessionManagement(session -> session
        .enableSessionUrlRewriting(false)
);
```

따라서 세션 ID의 URL 노출을 막으려면 일반적으로 DisableEncodeUrlFilter를 유지하고 URL Rewriting을 허용하지 않는 것이 적절합니다.

실무에서는 추가로 다음 사항들을 함께 검토해야 합니다.

```text
URL Rewriting 제한
        |
        v
Cookie 기반 세션 추적
        |
        v
HTTPS 적용
        |
        v
Secure / HttpOnly / SameSite 설정
        |
        v
세션 고정 공격 방어
        |
        v
세션 만료 및 로그아웃 정책
        |
        v
로그에 민감 정보가 남지 않는지 검증
```

이처럼 DisableEncodeUrlFilter는 내부 구현이 매우 간단하지만 중요한 보안 기능을 담당합니다.

특히 **HttpServletResponseWrapper를 이용하여 기존 Servlet Container의 동작을 변경한다는 점**은 Spring Security의 필터 아키텍처를 이해하는 데도 도움이 됩니다.

인증 필터처럼 요청을 직접 검증하는 방식이 아니라, 후속 처리에서 사용할 응답 객체의 동작을 변경하는 필터이기 때문입니다.

따라서 Spring Security의 보안 필터는 반드시 인증이나 인가를 수행하는 것은 아니며, 요청 또는 응답 객체를 감싸서 보안 정책을 적용하는 방식으로도 구현될 수 있음을 알 수 있습니다.

#### 한 줄 요약

**DisableEncodeUrlFilter는 OncePerRequestFilter를 상속한 Spring Security 보안 필터로, HttpServletResponseWrapper의 `encodeURL()`과 `encodeRedirectURL()`을 재정의하여 세션 ID가 URL Rewriting을 통해 노출되는 것을 방지한다.**
