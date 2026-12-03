---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 15. CORS 설정
date: '2026-12-03 00:00:03 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 15. CORS 설정
[https://youtu.be/9g_iN6rLQcQ?si=7p4pSPQrVkEVGTW4](https://youtu.be/9g_iN6rLQcQ?si=7p4pSPQrVkEVGTW4)

# 스프링 OAuth2 클라이언트 JWT - 15. CORS 설정
{:toc}

---

### Spring Security OAuth2 Client - CORS 설정과 쿠키 기반 JWT 인증

Spring Security OAuth2 Client를 이용하면 네이버와 구글 같은 외부 인증 서비스로 사용자를 인증하고, 자체 서비스의 JWT를 발급할 수 있습니다.

앞서 OAuth2 로그인에 성공한 사용자에게 JWT를 발급하고, 해당 토큰을 `HttpOnly` 쿠키에 저장하는 기능을 구현했습니다.

이후 `JWTFilter`를 통해 클라이언트가 전달한 JWT를 검증하고, `SecurityContextHolder`에 인증 객체를 등록하는 과정까지 구성했습니다.

하지만 프론트엔드와 백엔드가 서로 다른 주소에서 실행되는 환경에서는 추가적인 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 개발 환경을 생각해 보겠습니다.

```text
Frontend
http://localhost:3000

Backend
http://localhost:8080
```

프론트엔드는 React로 개발하고, 백엔드는 Spring Boot로 개발했다고 가정하겠습니다.

React 애플리케이션에서 다음과 같이 API를 호출합니다.

```javascript
fetch("http://localhost:8080/api/users/me", {
    method: "GET",
    credentials: "include"
});
```

Spring Boot 서버가 정상적으로 실행되고 API도 구현되어 있지만, 브라우저에서는 다음과 같은 오류가 발생할 수 있습니다.

```text
Access to fetch at 'http://localhost:8080/api/users/me'
from origin 'http://localhost:3000'
has been blocked by CORS policy
```

이 문제는 Spring Boot API의 비즈니스 로직이 잘못되었기 때문에 발생하는 것이 아닐 수 있습니다.

브라우저가 적용하는 **동일 출처 정책(Same-Origin Policy)** 때문에 발생할 수 있습니다.

브라우저는 보안상의 이유로 서로 다른 출처에서 이루어지는 JavaScript 요청을 제한합니다.

이때 서버가 특정 출처의 요청을 허용한다는 사실을 브라우저에 알려주는 표준이 CORS입니다.

이번에는 CORS가 필요한 이유와 내부 동작 원리를 살펴보고, Spring Security OAuth2 + JWT 환경에서 CORS를 올바르게 설정하는 방법을 알아보겠습니다.

---

### 개념

#### 1. CORS란?

CORS는 Cross-Origin Resource Sharing의 약자로, 서로 다른 출처(Origin) 사이에서 리소스를 공유할 수 있도록 하는 HTTP 기반의 메커니즘입니다.

브라우저는 기본적으로 다른 출처의 리소스에 JavaScript가 자유롭게 접근하지 못하도록 제한합니다.

하지만 실제 웹 애플리케이션에서는 프론트엔드와 백엔드를 별도의 서버에서 운영하는 경우가 많습니다.

예를 들어 다음과 같습니다.

```text
Frontend Server
https://www.example.com

Backend API Server
https://api.example.com
```

두 서버는 서로 다른 Origin을 가지고 있습니다.

따라서 브라우저가 프론트엔드에서 백엔드 API를 호출할 때 CORS 정책을 확인합니다.

서버가 해당 Origin을 허용하면 브라우저는 응답을 JavaScript에 전달할 수 있습니다.

반대로 서버가 허용하지 않으면 브라우저는 응답에 대한 접근을 제한합니다.

여기서 반드시 이해해야 할 점이 있습니다.

**CORS는 서버가 요청을 받을 수 있는지 결정하는 일반적인 접근 제어 기능이 아니라, 브라우저가 교차 출처 응답을 JavaScript에 노출해도 되는지 판단하도록 하는 메커니즘입니다.**

따라서 Postman이나 서버 간 HTTP 통신에서는 브라우저와 동일한 CORS 제한이 적용되지 않습니다.

#### 2. Origin이란?

Origin은 다음 세 가지 요소로 구성됩니다.

```text
Scheme + Host + Port
```

각 요소의 의미는 다음과 같습니다.

| 구성요소 | 설명 | 예시 |
|---|---|---|
| Scheme | 통신 프로토콜 | http, https |
| Host | 서버 호스트 | localhost, example.com |
| Port | 서버 포트 | 3000, 8080 |

다음 주소를 살펴보겠습니다.

```text
http://localhost:3000
```

이 주소의 Origin은 다음과 같습니다.

```text
Scheme : http
Host   : localhost
Port   : 3000
```

반면 다음 주소는 어떨까요?

```text
http://localhost:8080
```

호스트와 프로토콜은 동일하지만 포트가 다릅니다.

따라서 서로 다른 Origin입니다.

#### 3. 동일 출처와 다른 출처 비교

기준 주소가 다음과 같다고 가정하겠습니다.

```text
http://localhost:3000
```

다음 주소들과 비교해 보겠습니다.

| 요청 대상 | 동일 출처 여부 | 이유 |
|---|---|---|
| http://localhost:3000/api | 동일 | Scheme, Host, Port 동일 |
| http://localhost:8080/api | 다름 | Port 다름 |
| https://localhost:3000/api | 다름 | Scheme 다름 |
| http://127.0.0.1:3000/api | 다름 | Host 다름 |
| http://localhost:3000/users | 동일 | 경로만 다름 |
| http://api.localhost:3000 | 다름 | Host 다름 |

여기서 중요한 점은 URL의 경로가 Origin을 구성하는 요소가 아니라는 것입니다.

다음 두 주소는 경로가 달라도 동일한 Origin입니다.

```text
http://localhost:3000/users

http://localhost:3000/products
```

반면 포트가 다르면 서로 다른 Origin으로 판단합니다.

```text
http://localhost:3000

http://localhost:8080
```

따라서 React와 Spring Boot를 서로 다른 포트에서 실행한다면 CORS 문제가 발생할 수 있습니다.

---

### SOP와 CORS의 관계

#### 1. SOP란?

SOP는 Same-Origin Policy의 약자로, 동일 출처 정책을 의미합니다.

브라우저가 서로 다른 Origin 사이의 상호작용을 제한하는 중요한 보안 정책입니다.

예를 들어 사용자가 은행 사이트에 로그인한 상태라고 가정하겠습니다.

```text
https://bank.example.com
```

동시에 다른 탭에서 악의적인 웹사이트에 접속했습니다.

```text
https://attacker.example.net
```

만약 브라우저가 아무런 제한 없이 다른 Origin의 응답을 읽도록 허용한다면 악의적인 사이트의 JavaScript가 은행 사이트의 개인정보나 계좌 정보를 가져가려고 시도할 수 있습니다.

SOP는 이러한 교차 출처 접근을 제한하여 브라우저의 보안 경계를 형성합니다.

#### 2. CORS는 SOP를 무조건 해제하는 기능이 아니다

CORS는 특정 출처의 요청을 안전하게 허용하기 위해 만들어진 메커니즘입니다.

서버는 HTTP 응답 헤더를 통해 허용할 출처를 알려줄 수 있습니다.

예를 들어 다음과 같습니다.

```http
Access-Control-Allow-Origin: http://localhost:3000
```

이 헤더는 다음 의미를 가집니다.

```text
http://localhost:3000에서 실행된 JavaScript가
이 응답에 접근하도록 허용한다.
```

반면 요청 Origin이 다음과 같다면 어떻게 될까요?

```text
http://localhost:4000
```

서버가 해당 Origin을 허용하지 않았다면 브라우저는 응답에 대한 접근을 차단할 수 있습니다.

따라서 CORS는 모든 외부 요청을 허용하는 기능이 아닙니다.

**신뢰할 수 있는 Origin에 대해서만 제한적으로 리소스 접근을 허용하도록 구성하는 것이 중요합니다.**

---

### 왜 사용하는가?

#### 1. 프론트엔드와 백엔드가 분리된 환경

최근 웹 애플리케이션은 프론트엔드와 백엔드를 분리하여 개발하는 경우가 많습니다.

예를 들어 다음과 같은 구조입니다.

```mermaid
flowchart TD
    A["사용자 브라우저"] --> B["React Frontend"]
    B --> C["Spring Boot REST API"]
    C --> D["Database"]
```

프론트엔드와 백엔드가 같은 Origin이라면 일반적인 교차 출처 문제가 발생하지 않습니다.

하지만 다음과 같이 서로 다른 주소에서 운영한다면 CORS 설정이 필요할 수 있습니다.

```text
Frontend
http://localhost:3000

Backend
http://localhost:8080
```

프론트엔드는 JavaScript를 통해 백엔드 API를 호출합니다.

이때 서버가 프론트엔드 Origin을 허용하도록 구성해야 합니다.

#### 2. 쿠키 기반 JWT 인증

앞서 구현한 OAuth2 로그인 시스템에서는 JWT를 쿠키에 저장했습니다.

```http
Set-Cookie: Authorization=<JWT>; HttpOnly; Path=/
```

이후 프론트엔드는 백엔드 API를 호출할 때 브라우저가 해당 쿠키를 전송하도록 구성할 수 있습니다.

```javascript
fetch("http://localhost:8080/api/users/me", {
    credentials: "include"
});
```

하지만 서로 다른 Origin 사이에서 쿠키를 포함한 요청을 처리하려면 서버의 CORS 설정도 해당 요청을 허용해야 합니다.

대표적으로 다음 설정이 필요합니다.

```java
configuration.setAllowCredentials(true);
```

이 설정은 CORS 요청에 자격 증명을 포함하는 것을 허용하도록 서버의 정책을 구성합니다.

단, 이 설정만으로 쿠키가 반드시 전송되는 것은 아닙니다.

브라우저의 쿠키 정책과 프론트엔드의 요청 설정도 함께 충족해야 합니다.

#### 3. Spring Security 인증 필터와 CORS 처리

Spring Security를 사용하는 애플리케이션에서는 요청이 Controller에 도달하기 전에 여러 보안 필터를 통과합니다.

예를 들어 다음과 같습니다.

```text
HTTP Request
      |
      v
Spring Security Filter Chain
      |
      v
JWTFilter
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

그런데 CORS Preflight 요청은 일반적인 인증 요청과 다릅니다.

Preflight 요청에는 인증 쿠키가 포함되지 않습니다.

따라서 Spring Security가 CORS 요청을 처리하기 전에 인증을 요구한다면 요청이 거부될 수 있습니다.

이 문제를 해결하기 위해 **CORS 처리가 Spring Security의 인증 및 인가 처리보다 먼저 이루어지도록 구성해야 합니다.**

---

### CORS 요청의 종류

#### 1. Simple Request

CORS 요청 중 특정 조건을 충족하는 요청은 별도의 Preflight 요청 없이 실제 HTTP 요청을 보낼 수 있습니다.

예를 들어 다음과 같은 GET 요청이 있습니다.

```javascript
fetch("http://localhost:8080/api/products", {
    method: "GET"
});
```

이 요청이 Preflight가 필요 없는 조건을 충족한다면 브라우저는 실제 요청을 바로 보냅니다.

```http
GET /api/products HTTP/1.1
Host: localhost:8080
Origin: http://localhost:3000
```

서버가 해당 Origin을 허용한다면 다음과 같은 응답 헤더를 반환할 수 있습니다.

```http
HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:3000
```

브라우저는 CORS 응답 헤더를 확인한 뒤 JavaScript가 응답에 접근할 수 있는지 판단합니다.

다만 **GET 요청이라고 해서 무조건 Simple Request가 되는 것은 아닙니다.**

요청 헤더 등에 따라 Preflight가 필요할 수 있습니다.

#### 2. Preflight Request

Preflight Request는 실제 교차 출처 요청을 보내기 전에 브라우저가 서버의 CORS 허용 정책을 확인하기 위해 보내는 요청입니다.

일반적으로 HTTP `OPTIONS` 메서드를 사용합니다.

예를 들어 다음과 같은 요청을 생각해 보겠습니다.

```javascript
fetch("http://localhost:8080/api/users/profile", {
    method: "PUT",
    headers: {
        "Content-Type": "application/json"
    },
    credentials: "include",
    body: JSON.stringify({
        name: "홍길동"
    })
});
```

이 요청에는 다음과 같은 특징이 있습니다.

- HTTP 메서드가 `PUT`
- 요청 본문이 JSON
- `Content-Type: application/json` 사용
- 쿠키 기반 자격 증명 사용

이러한 요청에서는 브라우저가 실제 요청을 보내기 전에 Preflight 요청을 전송합니다.

```http
OPTIONS /api/users/profile HTTP/1.1
Host: localhost:8080
Origin: http://localhost:3000
Access-Control-Request-Method: PUT
Access-Control-Request-Headers: content-type
```

각 헤더의 의미는 다음과 같습니다.

| 헤더 | 의미 |
|---|---|
| Origin | 요청을 발생시킨 출처 |
| Access-Control-Request-Method | 실제 요청에서 사용할 HTTP 메서드 |
| Access-Control-Request-Headers | 실제 요청에서 사용할 비단순 요청 헤더 |

서버는 해당 요청이 허용되는지 확인하고 CORS 응답 헤더를 반환할 수 있습니다.

```http
HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:3000
Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type
Access-Control-Allow-Credentials: true
Access-Control-Max-Age: 3600
```

브라우저가 이 응답을 유효하다고 판단하면 실제 요청을 보냅니다.

```http
PUT /api/users/profile HTTP/1.1
Host: localhost:8080
Origin: http://localhost:3000
Content-Type: application/json
Cookie: Authorization=<JWT>
```

여기서 중요한 점이 있습니다.

**Preflight 요청 자체에는 일반적인 인증 쿠키가 포함되지 않습니다.**

따라서 Spring Security가 Preflight 요청에 대해 JWT 인증을 요구하도록 구성하면 정상적인 API 요청을 시작하기도 전에 CORS 문제가 발생할 수 있습니다.

#### 3. 전체 Preflight 처리 과정

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Spring Security
    participant C as Controller

    B->>S: OPTIONS Preflight 요청

    Note over B,S: Origin, 요청 메서드, 요청 헤더 전달

    S->>S: CORS 허용 정책 확인

    alt 허용된 Origin
        S-->>B: Access-Control-Allow-* 응답

        B->>S: 실제 PUT 요청

        Note over B,S: JWT 쿠키 포함 가능

        S->>S: JWT 인증 및 인가 처리

        S->>C: 요청 전달

        C-->>B: API 응답

    else 허용되지 않은 Origin
        S-->>B: CORS 요청 거부
    end
```

---

### 주요 CORS 설정

Spring Framework에서는 `CorsConfiguration`을 이용하여 CORS 정책을 정의할 수 있습니다.

대표적인 설정은 다음과 같습니다.

| 설정 메서드 | 역할 |
|---|---|
| setAllowedOrigins() | 허용할 Origin 지정 |
| setAllowedMethods() | 허용할 HTTP 메서드 지정 |
| setAllowedHeaders() | 허용할 요청 헤더 지정 |
| setAllowCredentials() | 자격 증명이 포함된 CORS 요청 허용 |
| setExposedHeaders() | JavaScript에서 읽을 수 있도록 노출할 응답 헤더 지정 |
| setMaxAge() | Preflight 응답 캐시 시간 설정 |

각 설정이 어떤 역할을 하는지 살펴보겠습니다.

#### 1. setAllowedOrigins()

```java
configuration.setAllowedOrigins(
        List.of("http://localhost:3000")
);
```

허용할 Origin을 지정합니다.

위 설정은 다음 주소에서 실행되는 프론트엔드를 허용합니다.

```text
http://localhost:3000
```

하지만 다음 주소는 별도의 Origin입니다.

```text
http://localhost:5173
```

따라서 Vite 개발 서버를 5173 포트에서 실행한다면 해당 Origin을 추가하거나 설정을 변경해야 합니다.

여기서 주의해야 할 부분은 다음 설정입니다.

```java
configuration.setAllowedOrigins(List.of("*"));
```

`*`는 모든 Origin을 의미합니다.

하지만 자격 증명이 포함된 CORS 요청에서는 `Access-Control-Allow-Origin: *`를 사용할 수 없습니다.

따라서 `allowCredentials(true)`를 사용하는 환경에서는 허용할 Origin을 명확하게 지정해야 합니다.

#### 2. setAllowedMethods()

```java
configuration.setAllowedMethods(
        List.of(
                "GET",
                "POST",
                "PUT",
                "PATCH",
                "DELETE",
                "OPTIONS"
        )
);
```

CORS 요청에서 허용할 HTTP 메서드를 지정합니다.

실제 API에서 사용하는 메서드만 허용하도록 구성하는 것이 좋습니다.

예를 들어 조회 전용 API라면 다음과 같이 설정할 수 있습니다.

```java
configuration.setAllowedMethods(
        List.of("GET")
);
```

Spring은 `"*"`를 이용해 모든 메서드를 허용하는 설정도 지원하지만, 운영 환경에서는 필요한 범위만 지정하는 것이 관리하기 편리합니다.

#### 3. setAllowedHeaders()

```java
configuration.setAllowedHeaders(
        List.of(
                "Content-Type",
                "Authorization",
                "X-XSRF-TOKEN"
        )
);
```

브라우저가 실제 요청에서 사용할 수 있도록 허용할 요청 헤더를 지정합니다.

여기서 중요한 점은 `allowedHeaders`가 **요청 헤더에 대한 설정**이라는 것입니다.

예를 들어 다음과 같이 요청한다면,

```http
Authorization: Bearer <JWT>
```

`Authorization`은 요청 헤더입니다.

따라서 해당 요청을 허용하려면 `allowedHeaders` 정책과 연결됩니다.

반면 JWT를 쿠키에 저장하는 방식이라면 브라우저가 `Cookie` 헤더를 자체적으로 관리합니다.

프론트엔드 JavaScript가 임의로 `Cookie` 요청 헤더를 설정하는 방식으로 구현해서는 안 됩니다.

#### 4. setAllowCredentials()

```java
configuration.setAllowCredentials(true);
```

자격 증명이 포함된 교차 출처 요청을 허용합니다.

대표적인 자격 증명에는 다음과 같은 정보가 있습니다.

```text
Cookie

HTTP Authentication

TLS Client Certificate
```

JWT를 쿠키에 저장하는 구조에서는 중요한 설정입니다.

서버가 허용하면 다음과 같은 헤더를 반환할 수 있습니다.

```http
Access-Control-Allow-Credentials: true
```

하지만 이 값만 설정한다고 모든 쿠키가 전송되는 것은 아닙니다.

프론트엔드에서도 다음과 같이 설정해야 합니다.

```javascript
fetch("http://localhost:8080/api/users/me", {
    credentials: "include"
});
```

또한 쿠키의 Domain, Path, Secure, SameSite 정책도 충족해야 합니다.

#### 5. setExposedHeaders()

```java
configuration.setExposedHeaders(
        List.of("Authorization")
);
```

`setExposedHeaders()`는 프론트엔드 JavaScript가 접근할 수 있도록 추가로 노출할 응답 헤더를 지정합니다.

예를 들어 서버가 다음 응답 헤더를 반환했다고 가정하겠습니다.

```http
Authorization: Bearer <JWT>
```

프론트엔드에서는 다음과 같이 해당 응답 헤더를 읽으려고 할 수 있습니다.

```javascript
const response = await fetch(
    "http://localhost:8080/api/login"
);

const authorization =
    response.headers.get("Authorization");
```

`Authorization`은 기본적으로 CORS 안전 목록에 포함된 응답 헤더가 아니므로, 다른 Origin의 JavaScript가 읽도록 하려면 노출 설정이 필요합니다.

하지만 이번 프로젝트는 JWT를 `HttpOnly` 쿠키로 전달하는 방식입니다.

따라서 `Authorization` 응답 헤더를 사용하지 않는다면 이 노출 설정은 필요하지 않을 수 있습니다.

#### 6. setMaxAge()

```java
configuration.setMaxAge(3600L);
```

Preflight 응답을 캐시할 수 있는 시간을 설정합니다.

단위는 초입니다.

```text
3600초 = 1시간
```

브라우저는 캐시 정책과 자체 제한에 따라 일정 기간 Preflight 결과를 재사용할 수 있습니다.

다만 실제 캐시 시간에는 브라우저별 제한이 적용될 수 있습니다.

여기서 주의할 점이 있습니다.

**CORS의 maxAge는 JWT 또는 쿠키의 만료 시간을 설정하는 값이 아닙니다.**

다음 세 가지는 서로 다른 설정입니다.

| 설정 | 의미 |
|---|---|
| JWT exp | JWT의 만료 시각 |
| Cookie Max-Age | 브라우저에서 쿠키를 유지할 기간 |
| CORS Max-Age | Preflight 응답을 캐시할 기간 |

각 설정은 목적이 다르므로 독립적으로 관리해야 합니다.

---

### 예제

#### 1. 프로젝트 구조

지금까지 구현한 OAuth2 + JWT 프로젝트에 CORS 설정을 추가하겠습니다.

```text
src/main/java/com/example/oauth2/
│
├── config/
│   ├── SecurityConfig.java
│   └── CorsMvcConfig.java
│
├── controller/
│   ├── MainController.java
│   └── UserController.java
│
├── dto/
│   ├── OAuth2Response.java
│   ├── NaverResponse.java
│   ├── GoogleResponse.java
│   ├── UserDTO.java
│   └── CustomOAuth2User.java
│
├── entity/
│   └── UserEntity.java
│
├── repository/
│   └── UserRepository.java
│
├── service/
│   └── CustomOAuth2UserService.java
│
├── jwt/
│   ├── JWTUtil.java
│   └── JWTFilter.java
│
└── handler/
    └── CustomSuccessHandler.java
```

이번에는 다음 두 가지 설정 방식을 살펴보겠습니다.

첫 번째는 `SecurityConfig`에서 CORS를 설정하는 방식입니다.

두 번째는 `CorsMvcConfig`를 통해 Spring MVC에 CORS를 설정하는 방식입니다.

두 설정은 적용되는 위치가 다르므로 각각의 역할을 이해해야 합니다.

---

### SecurityConfig에서 CORS 설정

#### 1. Spring Security의 CORS 설정

Spring Security에서는 `HttpSecurity`의 `cors()` 설정을 이용할 수 있습니다.

다음과 같은 형태입니다.

```java
http.cors(cors -> cors
        .configurationSource(corsConfigurationSource)
);
```

여기에서 `CorsConfigurationSource`는 요청에 적용할 CORS 설정을 제공하는 인터페이스입니다.

Spring Security는 해당 설정을 이용해 CORS 요청을 처리할 수 있습니다.

#### 2. CorsConfigurationSource 직접 구현

먼저 다음과 같은 방식으로 구현할 수 있습니다.

```java
http.cors(cors -> cors
        .configurationSource(
                new CorsConfigurationSource() {

                    @Override
                    public CorsConfiguration getCorsConfiguration(
                            HttpServletRequest request
                    ) {

                        CorsConfiguration configuration =
                                new CorsConfiguration();

                        configuration.setAllowedOrigins(
                                List.of("http://localhost:3000")
                        );

                        configuration.setAllowedMethods(
                                List.of("*")
                        );

                        configuration.setAllowCredentials(true);

                        configuration.setAllowedHeaders(
                                List.of("*")
                        );

                        configuration.setMaxAge(3600L);

                        configuration.setExposedHeaders(
                                List.of("Authorization")
                        );

                        return configuration;
                    }
                }
        )
);
```

이 방식은 요청에 대한 CORS 설정을 직접 구성합니다.

각 요청에 대해 `getCorsConfiguration()`을 통해 적용할 정책을 반환할 수 있습니다.

다만 모든 요청에 동일한 설정을 적용하는 경우에는 매번 새로운 `CorsConfiguration` 객체를 생성할 필요가 없습니다.

또한 설정이 복잡해지면 `SecurityConfig`의 가독성이 떨어질 수 있습니다.

따라서 실제 서비스에서는 별도의 설정 Bean으로 분리하는 방법도 고려할 수 있습니다.

#### 3. getCorsConfiguration()

```java
@Override
public CorsConfiguration getCorsConfiguration(
        HttpServletRequest request
) {

    CorsConfiguration configuration =
            new CorsConfiguration();

    return configuration;
}
```

이 메서드는 현재 요청에 적용할 CORS 정책을 반환합니다.

메서드의 인자로 전달되는 `HttpServletRequest`를 이용하면 요청에 따라 서로 다른 CORS 정책을 적용하는 것도 가능합니다.

예를 들어 특정 경로나 Origin에 따라 허용 정책을 다르게 구성할 수 있습니다.

다만 여러 조건을 직접 구현하는 경우 보안 정책이 복잡해질 수 있으므로 필요한 범위에서만 사용하는 것이 좋습니다.

---

### CorsMvcConfig 구현

#### 1. WebMvcConfigurer란?

Spring MVC에서는 웹 애플리케이션의 동작을 사용자 정의할 수 있도록 `WebMvcConfigurer` 인터페이스를 제공합니다.

이 인터페이스를 이용하면 다음과 같은 설정을 추가할 수 있습니다.

| 메서드 | 역할 |
|---|---|
| addCorsMappings() | CORS 매핑 설정 |
| addInterceptors() | 인터셉터 등록 |
| addResourceHandlers() | 정적 리소스 처리 |
| addFormatters() | 데이터 변환 및 포맷터 등록 |
| configureMessageConverters() | HTTP 메시지 변환기 설정 |

이번에는 `addCorsMappings()`를 사용하겠습니다.

#### 2. CorsMvcConfig 전체 코드

```java
package com.example.oauth2.config;

import org.springframework.context.annotation.Configuration;

import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class CorsMvcConfig implements WebMvcConfigurer {

    @Override
    public void addCorsMappings(CorsRegistry corsRegistry) {

        corsRegistry
                .addMapping("/**")
                .allowedOrigins("http://localhost:3000")
                .exposedHeaders("Set-Cookie");
    }
}
```

이 코드는 Spring MVC에서 CORS 정책을 설정하는 기본적인 방법입니다.

다만 `Set-Cookie`를 `exposedHeaders`에 추가하더라도 JavaScript가 해당 헤더를 읽을 수 있는 것은 아닙니다.

이 부분은 뒤에서 자세히 설명하겠습니다.

#### 3. @Configuration

```java
@Configuration
public class CorsMvcConfig implements WebMvcConfigurer {
}
```

`@Configuration`은 해당 클래스가 Spring 설정 클래스임을 나타냅니다.

Spring은 이 클래스를 Bean으로 등록하고 MVC 설정에 활용할 수 있습니다.

#### 4. addCorsMappings()

```java
@Override
public void addCorsMappings(CorsRegistry corsRegistry) {
}
```

Spring MVC에서 CORS 매핑 규칙을 추가하기 위한 메서드입니다.

여기서는 `CorsRegistry`를 이용하여 허용할 경로와 Origin 등을 설정합니다.

#### 5. addMapping()

```java
corsRegistry.addMapping("/**");
```

CORS 정책을 적용할 경로를 지정합니다.

`/**`는 일반적으로 모든 하위 경로를 포함하는 패턴입니다.

따라서 다음과 같은 경로에 적용할 수 있습니다.

```text
/api/users/me

/api/orders

/api/products
```

특정 API에만 CORS를 적용하고 싶다면 다음과 같이 설정할 수도 있습니다.

```java
corsRegistry.addMapping("/api/**");
```

#### 6. allowedOrigins()

```java
.allowedOrigins("http://localhost:3000")
```

허용할 프론트엔드 Origin을 지정합니다.

위 설정은 다음 주소에서 실행되는 JavaScript 요청을 허용하도록 구성합니다.

```text
http://localhost:3000
```

실제 운영 환경에서는 로컬 주소 대신 운영 도메인을 사용해야 합니다.

---

### SecurityConfig와 CorsMvcConfig의 차이

두 방식 모두 CORS를 설정하지만 적용되는 계층이 다릅니다.

| 구분 | SecurityConfig | CorsMvcConfig |
|---|---|---|
| 설정 대상 | Spring Security | Spring MVC |
| 대표 API | http.cors() | addCorsMappings() |
| 주요 처리 위치 | Security Filter Chain | Spring MVC HandlerMapping |
| Preflight 처리 | Security 필터 단계에서 처리 가능 | MVC 처리 단계에서 지원 |
| 인증 필터보다 먼저 처리 | 적절하게 통합 가능 | 단독 설정만으로 항상 보장하지 않음 |
| 적합한 상황 | Spring Security 기반 인증 시스템 | Spring MVC의 전역·컨트롤러 CORS 설정 |

여기서 중요한 점이 있습니다.

**Spring Security와 Spring MVC에 CORS 설정을 반드시 중복해서 작성해야 하는 것은 아닙니다.**

Spring Security는 Spring MVC의 CORS 설정과 통합될 수 있습니다.

예를 들어 다음과 같이 설정하면,

```java
http.cors(Customizer.withDefaults());
```

적절한 Spring MVC CORS 설정이 존재할 경우 Spring Security가 이를 활용할 수 있습니다.

반대로 `CorsConfigurationSource`를 직접 지정했다면 그 설정을 통해 CORS를 처리할 수 있습니다.

따라서 두 계층에 동일한 정책을 각각 중복으로 작성하는 것보다는 **하나의 일관된 CORS 정책을 정의하고 Spring Security에서 활용하는 구조**가 유지보수에 유리합니다.

---

### 권장하는 CORS 설정 구조

#### 1. CorsConfigurationSource를 별도 Bean으로 분리

실제 서비스에서는 CORS 설정을 별도의 클래스로 분리하는 것이 좋습니다.

예를 들어 다음과 같은 구조입니다.

```text
config/
│
├── SecurityConfig.java
│
└── CorsConfig.java
```

`CorsConfig`에서 CORS 정책을 정의하고, `SecurityConfig`에서는 해당 설정을 사용하도록 구성합니다.

이 방식에서는 앞서 설명한 `CorsMvcConfig`를 추가로 등록할 필요가 없습니다.

#### 2. application.properties

먼저 프론트엔드 주소를 설정 파일에서 관리하겠습니다.

```properties
# 프론트엔드 Origin
app.frontend.origin=${FRONTEND_ORIGIN:http://localhost:3000}
```

이렇게 구성하면 개발 환경과 운영 환경에서 서로 다른 Origin을 사용할 수 있습니다.

예를 들어 로컬 환경에서는 다음 주소를 사용합니다.

```text
http://localhost:3000
```

운영 환경에서는 다음과 같은 주소를 사용할 수 있습니다.

```text
https://www.example.com
```

#### 3. CorsConfig 전체 코드

```java
package com.example.oauth2.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
public class CorsConfig {

    @Bean
    public UrlBasedCorsConfigurationSource corsConfigurationSource(
            @Value("${app.frontend.origin}") String frontendOrigin
    ) {

        CorsConfiguration configuration =
                new CorsConfiguration();

        // 1. 허용할 프론트엔드 Origin
        configuration.setAllowedOrigins(
                List.of(frontendOrigin)
        );

        // 2. 허용할 HTTP 메서드
        configuration.setAllowedMethods(
                List.of(
                        "GET",
                        "POST",
                        "PUT",
                        "PATCH",
                        "DELETE",
                        "OPTIONS"
                )
        );

        // 3. 허용할 요청 헤더
        configuration.setAllowedHeaders(
                List.of(
                        "Content-Type",
                        "Authorization",
                        "X-XSRF-TOKEN"
                )
        );

        // 4. 쿠키 등 자격 증명을 포함한 요청 허용
        configuration.setAllowCredentials(true);

        // 5. Preflight 응답 캐시 시간
        configuration.setMaxAge(3600L);

        // 6. URL별 CORS 설정 등록
        UrlBasedCorsConfigurationSource source =
                new UrlBasedCorsConfigurationSource();

        source.registerCorsConfiguration(
                "/**",
                configuration
        );

        return source;
    }
}
```

이 코드는 Spring Boot 3.x와 Spring Security 6.x의 Servlet 기반 애플리케이션을 기준으로 작성했습니다.

이제 각 부분을 살펴보겠습니다.

#### 4. CorsConfiguration 생성

```java
CorsConfiguration configuration =
        new CorsConfiguration();
```

새로운 CORS 정책 객체를 생성합니다.

이 객체에는 허용할 Origin, HTTP 메서드, 헤더, 자격 증명 허용 여부 등이 저장됩니다.

#### 5. 허용할 Origin 설정

```java
configuration.setAllowedOrigins(
        List.of(frontendOrigin)
);
```

설정 파일에서 가져온 프론트엔드 Origin을 허용합니다.

하드코딩한 주소 대신 외부 설정을 사용하기 때문에 환경별 설정을 관리하기 편리합니다.

#### 6. HTTP 메서드 설정

```java
configuration.setAllowedMethods(
        List.of(
                "GET",
                "POST",
                "PUT",
                "PATCH",
                "DELETE",
                "OPTIONS"
        )
);
```

프론트엔드에서 사용할 HTTP 메서드를 지정합니다.

모든 메서드를 무조건 허용하는 대신 실제 서비스에서 사용하는 메서드를 명시했습니다.

#### 7. 요청 헤더 설정

```java
configuration.setAllowedHeaders(
        List.of(
                "Content-Type",
                "Authorization",
                "X-XSRF-TOKEN"
        )
);
```

허용할 요청 헤더를 지정합니다.

여기서 각 헤더는 다음 목적으로 사용될 수 있습니다.

| 헤더 | 목적 |
|---|---|
| Content-Type | 요청 본문의 데이터 형식 지정 |
| Authorization | Bearer Token 등 인증 정보 전달 |
| X-XSRF-TOKEN | CSRF 방어를 위한 토큰 전달 |

쿠키 기반 JWT 인증에서는 `Authorization` 요청 헤더를 반드시 사용할 필요는 없습니다.

하지만 Bearer Token 방식도 함께 지원할 계획이라면 허용할 수 있습니다.

#### 8. 자격 증명 허용

```java
configuration.setAllowCredentials(true);
```

쿠키 등을 포함한 교차 출처 요청을 허용합니다.

이 설정을 사용하는 경우 허용할 Origin을 명시적으로 관리해야 합니다.

#### 9. Preflight 캐시 설정

```java
configuration.setMaxAge(3600L);
```

Preflight 응답 캐시 시간을 설정합니다.

단위는 초입니다.

#### 10. UrlBasedCorsConfigurationSource

```java
UrlBasedCorsConfigurationSource source =
        new UrlBasedCorsConfigurationSource();
```

`UrlBasedCorsConfigurationSource`는 URL 패턴에 따라 서로 다른 CORS 정책을 적용할 수 있도록 지원합니다.

예를 들어 다음과 같이 등록할 수 있습니다.

```java
source.registerCorsConfiguration(
        "/**",
        configuration
);
```

이 설정은 모든 경로에 동일한 CORS 정책을 적용합니다.

필요하다면 다음과 같이 API 경로에만 적용할 수도 있습니다.

```java
source.registerCorsConfiguration(
        "/api/**",
        configuration
);
```

다만 OAuth2 Callback이나 별도의 인증 관련 엔드포인트에도 교차 출처 JavaScript 요청을 허용해야 한다면 해당 경로에 대한 정책을 별도로 고려해야 합니다.

---

### SecurityConfig에 CORS 연결

#### 1. CORS 설정 Bean 등록

이제 `SecurityConfig`에서 앞서 생성한 CORS 설정을 사용하겠습니다.

기존에 구현한 OAuth2 로그인, JWT 필터, 성공 핸들러를 유지하면서 CORS 설정을 연결합니다.

```java
package com.example.oauth2.config;

import com.example.oauth2.handler.CustomSuccessHandler;
import com.example.oauth2.jwt.JWTFilter;
import com.example.oauth2.jwt.JWTUtil;
import com.example.oauth2.service.CustomOAuth2UserService;

import lombok.RequiredArgsConstructor;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@RequiredArgsConstructor
public class SecurityConfig {

    private final JWTUtil jwtUtil;

    private final CustomOAuth2UserService customOAuth2UserService;

    private final CustomSuccessHandler customSuccessHandler;

    private final UrlBasedCorsConfigurationSource corsConfigurationSource;

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            // CORS 설정
            .cors(cors -> cors
                .configurationSource(corsConfigurationSource)
            )

            // API 접근 권한
            .authorizeHttpRequests(auth -> auth

                .requestMatchers(
                        "/",
                        "/error",
                        "/api/public/**"
                ).permitAll()

                .requestMatchers(
                        "/api/admin/**"
                ).hasRole("ADMIN")

                .anyRequest().authenticated()
            )

            // OAuth2 로그인
            .oauth2Login(oauth2 -> oauth2

                .userInfoEndpoint(userInfo -> userInfo
                    .userService(customOAuth2UserService)
                )

                .successHandler(customSuccessHandler)
            );

        // JWT 검증 필터
        http.addFilterBefore(
                new JWTFilter(jwtUtil),
                UsernamePasswordAuthenticationFilter.class
        );

        return http.build();
    }
}
```

위 코드는 CORS 설정을 기존 인증 시스템에 연결하는 예시입니다.

실제 프로젝트에서는 기존의 CSRF 정책, Google OIDC 설정, 인증 예외 처리 등을 유지하면서 통합해야 합니다.

특히 쿠키 기반 JWT 인증에서 CSRF를 무조건 비활성화해서는 안 됩니다.

#### 2. cors().configurationSource()

```java
.cors(cors -> cors
    .configurationSource(corsConfigurationSource)
)
```

이 부분은 Spring Security에서 사용할 CORS 정책을 지정합니다.

Spring Security는 제공한 `CorsConfigurationSource`를 통해 요청에 적합한 CORS 설정을 조회합니다.

이렇게 구성하면 별도의 MVC 설정에서 동일한 정책을 중복해서 관리할 필요가 줄어듭니다.

#### 3. CORS가 JWTFilter보다 먼저 처리되어야 하는 이유

Preflight 요청에는 일반적인 인증 쿠키가 포함되지 않습니다.

따라서 JWT 인증 필터가 인증을 요구하는 방식으로 동작한다면 문제가 발생할 수 있습니다.

Spring Security는 적절한 CORS 통합 설정이 존재할 경우 CORS 처리를 인증 및 인가 처리보다 먼저 수행하도록 구성할 수 있습니다.

이를 통해 Preflight 요청을 정상적으로 처리할 수 있습니다.

다만 직접 구현한 JWTFilter에서 모든 OPTIONS 요청을 무조건 거부하도록 작성했다면 별도의 문제가 발생할 수 있습니다.

따라서 JWTFilter 자체도 요청의 특성을 고려하도록 설계해야 합니다.

---

### 구조

#### 1. 프론트엔드와 백엔드의 CORS 처리 구조

```mermaid
flowchart TD
    A["React Frontend<br/>localhost:3000"] --> B["브라우저 API 요청"]

    B --> C{"같은 Origin?"}

    C -->|Yes| D["일반 요청 처리"]

    C -->|No| E["CORS 정책 확인"]

    E --> F{"Preflight 필요?"}

    F -->|Yes| G["OPTIONS 요청"]

    G --> H["Spring Security CORS 처리"]

    H --> I{"Origin 및 요청 정책 허용?"}

    I -->|No| J["브라우저에서 요청 또는 응답 차단"]

    I -->|Yes| K["실제 API 요청"]

    F -->|No| K

    K --> L["JWTFilter"]

    L --> M["JWT 검증"]

    M --> N["Spring Security 인가"]

    N --> O["Controller"]

    O --> P["API 응답"]
```

이 구조에서 CORS와 JWT 인증은 서로 다른 역할을 담당합니다.

CORS는 브라우저가 교차 출처 응답을 사용할 수 있는지 판단하기 위한 정책입니다.

JWT 인증은 해당 요청을 보낸 사용자를 식별하기 위한 과정입니다.

따라서 CORS 요청이 허용되었다고 해서 사용자 인증이 완료되는 것은 아닙니다.

#### 2. JWT 쿠키를 사용하는 API 요청 시퀀스

```mermaid
sequenceDiagram
    participant F as React
    participant B as Browser
    participant C as CORS Filter
    participant J as JWTFilter
    participant U as JWTUtil
    participant A as Controller

    F->>B: fetch API 호출

    B->>C: OPTIONS Preflight 요청

    C->>C: Origin 및 요청 정책 확인

    C-->>B: CORS 허용 응답

    B->>J: 실제 API 요청

    Note over B,J: 조건을 충족하면 JWT 쿠키 포함

    J->>U: JWT 검증

    U-->>J: 검증된 Claims 반환

    J->>J: Authentication 등록

    J->>A: 요청 전달

    A-->>B: API 응답

    B-->>F: JavaScript에 응답 전달
```

이 다이어그램은 Preflight가 필요한 요청을 기준으로 한 예시입니다.

Preflight가 필요하지 않은 요청에서는 OPTIONS 과정이 생략될 수 있습니다.

---

### React에서 CORS 요청 처리

#### 1. Fetch API 사용

프론트엔드가 React라고 가정하겠습니다.

Spring Boot에서 발급한 JWT를 쿠키에 저장하는 구조라면 다음과 같이 API를 호출할 수 있습니다.

```javascript
async function getCurrentUser() {

    const response = await fetch(
        "http://localhost:8080/api/users/me",
        {
            method: "GET",
            credentials: "include"
        }
    );

    if (!response.ok) {
        throw new Error("사용자 정보 조회 실패");
    }

    return await response.json();
}
```

여기에서 중요한 설정은 다음과 같습니다.

```javascript
credentials: "include"
```

이 옵션은 교차 출처 요청에도 쿠키 등의 자격 증명을 포함하도록 지정합니다.

브라우저가 실제로 쿠키를 전송할지는 쿠키의 Domain, Path, SameSite, Secure 등의 정책에 따라 결정됩니다.

#### 2. Axios 사용

Axios를 사용하는 경우에는 다음과 같이 구성할 수 있습니다.

```javascript
import axios from "axios";

const apiClient = axios.create({
    baseURL: "http://localhost:8080",
    withCredentials: true
});

export default apiClient;
```

이후 다음과 같이 호출합니다.

```javascript
const response = await apiClient.get(
    "/api/users/me"
);

console.log(response.data);
```

여기서 핵심은 다음 설정입니다.

```javascript
withCredentials: true
```

이 값은 교차 출처 요청에서 자격 증명을 포함하도록 하는 데 사용됩니다.

다만 실제 쿠키 전송 여부는 브라우저 정책과 서버 설정에 따라 달라집니다.

---

### CORS와 쿠키의 관계

#### 1. CORS가 허용되어도 쿠키가 전송되지 않을 수 있다

다음 조건을 생각해 보겠습니다.

```text
Frontend
http://localhost:3000

Backend
http://localhost:8080
```

서버에서 다음 설정을 적용했습니다.

```java
configuration.setAllowedOrigins(
        List.of("http://localhost:3000")
);

configuration.setAllowCredentials(true);
```

프론트엔드에서도 다음과 같이 요청합니다.

```javascript
fetch("http://localhost:8080/api/users/me", {
    credentials: "include"
});
```

그런데 JWT 쿠키가 전송되지 않는다면 어떻게 해야 할까요?

이 경우 CORS 외에도 쿠키 자체의 속성을 확인해야 합니다.

대표적으로 다음 요소가 있습니다.

| 쿠키 속성 | 확인 사항 |
|---|---|
| Domain | 요청 대상 호스트와 일치하는가 |
| Path | 요청 경로가 쿠키 적용 범위에 포함되는가 |
| Secure | HTTPS 요구사항을 충족하는가 |
| SameSite | 사이트 간 요청에서 전송이 허용되는가 |
| Max-Age | 쿠키가 만료되지 않았는가 |
| HttpOnly | JavaScript 접근을 제한하는가 |

특히 `SameSite`와 `Secure`는 교차 출처 요청에서 자주 문제가 됩니다.

#### 2. Origin과 Site는 다른 개념이다

다음 두 주소를 살펴보겠습니다.

```text
http://localhost:3000

http://localhost:8080
```

두 주소는 포트가 다르므로 서로 다른 Origin입니다.

하지만 SameSite 판단에서는 포트가 Origin과 동일한 방식으로 취급되지 않습니다.

따라서 **Cross-Origin 요청이라고 해서 반드시 Cross-Site 요청인 것은 아닙니다.**

이 차이를 이해하지 못하면 불필요하게 `SameSite=None`을 설정할 수 있습니다.

#### 3. SameSite 설정

쿠키에는 다음과 같은 정책을 적용할 수 있습니다.

| 설정 | 주요 특징 |
|---|---|
| Strict | 같은 사이트 요청에서만 쿠키 전송 |
| Lax | 같은 사이트 요청과 일부 최상위 탐색에서 쿠키 전송 |
| None | 사이트 간 요청 허용. Secure 필요 |

예를 들어 다음과 같이 설정할 수 있습니다.

```java
ResponseCookie cookie =
        ResponseCookie.from("Authorization", token)
                .httpOnly(true)
                .secure(true)
                .sameSite("None")
                .path("/")
                .maxAge(Duration.ofHours(1))
                .build();
```

이 설정은 사이트 간 요청에서도 쿠키를 사용할 수 있도록 구성하는 예시입니다.

하지만 모든 서비스에서 `SameSite=None`을 사용해야 하는 것은 아닙니다.

프론트엔드와 백엔드가 같은 사이트에 속한다면 `Lax` 등의 정책으로 충분할 수 있습니다.

또한 사이트 간 쿠키는 브라우저의 서드파티 쿠키 제한 정책에 영향을 받을 수 있습니다.

---

### Set-Cookie와 exposedHeaders의 차이

#### 1. Set-Cookie는 일반적인 응답 헤더와 다르다

JWT를 쿠키에 저장하려면 서버가 다음과 같은 응답 헤더를 반환합니다.

```http
Set-Cookie: Authorization=<JWT>; HttpOnly; Path=/
```

브라우저는 해당 쿠키의 속성을 확인하고 저장 여부를 결정합니다.

여기서 다음과 같은 설정을 생각할 수 있습니다.

```java
configuration.setExposedHeaders(
        List.of("Set-Cookie")
);
```

하지만 이 설정으로 JavaScript가 `Set-Cookie` 응답 헤더를 읽을 수 있게 되는 것은 아닙니다.

`Set-Cookie`는 Fetch 표준에서 JavaScript에 노출하지 않도록 제한된 응답 헤더입니다.

따라서 다음 코드는 `Set-Cookie` 값을 읽을 수 없습니다.

```javascript
const response = await fetch(
    "http://localhost:8080/api/login",
    {
        credentials: "include"
    }
);

const cookieHeader =
    response.headers.get("Set-Cookie");

console.log(cookieHeader);
```

`Set-Cookie`가 응답에 실제로 존재하더라도 브라우저는 JavaScript에 해당 값을 노출하지 않습니다.

따라서 **`Set-Cookie`를 exposedHeaders에 추가하는 것은 쿠키 저장 문제의 해결 방법이 아닙니다.**

#### 2. 쿠키 저장은 브라우저가 처리한다

HttpOnly 쿠키 기반 JWT 인증에서는 프론트엔드가 JWT를 직접 읽을 필요가 없습니다.

서버가 다음 응답을 전달합니다.

```http
Set-Cookie: Authorization=<JWT>; HttpOnly; Path=/
```

브라우저는 쿠키 정책에 따라 저장합니다.

이후 API 요청에서 조건을 충족하면 해당 쿠키를 자동으로 전송합니다.

```http
Cookie: Authorization=<JWT>
```

따라서 실제로 확인해야 할 부분은 다음과 같습니다.

```text
서버가 Set-Cookie를 반환했는가?
          |
          v
브라우저가 쿠키를 저장했는가?
          |
          v
요청 대상과 쿠키 정책이 일치하는가?
          |
          v
이후 요청에 쿠키가 포함되는가?
```

`exposedHeaders("Set-Cookie")`를 추가하는 것과는 다른 문제입니다.

#### 3. setExposedHeaders()를 여러 번 호출할 때의 주의사항

다음과 같은 코드를 살펴보겠습니다.

```java
configuration.setExposedHeaders(
        List.of("Set-Cookie")
);

configuration.setExposedHeaders(
        List.of("Authorization")
);
```

이 코드는 두 헤더를 모두 추가한다는 의미가 아닙니다.

`setExposedHeaders()`는 기존 설정을 새로운 목록으로 대체합니다.

따라서 최종적으로는 두 번째 설정이 적용됩니다.

```text
Authorization
```

여러 응답 헤더를 노출하려면 하나의 목록으로 전달해야 합니다.

```java
configuration.setExposedHeaders(
        List.of(
                "Authorization",
                "X-Request-Id"
        )
);
```

다만 앞서 설명했듯이 `Set-Cookie`는 이 목록에 포함하더라도 JavaScript에서 읽을 수 없습니다.

또한 일반적인 쿠키 기반 JWT 인증에서는 응답의 Authorization 헤더를 노출할 필요가 없을 수 있습니다.

---

### 실무에서의 활용

#### 1. CORS 설정을 여러 클래스에 중복해서 작성하지 않는다

CORS 정책을 `SecurityConfig`, `CorsMvcConfig`, Controller의 `@CrossOrigin`에 각각 설정하면 관리가 복잡해질 수 있습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
SecurityConfig
    |
    +-- http://localhost:3000 허용


CorsMvcConfig
    |
    +-- http://localhost:5173 허용


Controller
    |
    +-- https://www.example.com 허용
```

서로 다른 정책이 중복되면 어떤 설정이 실제로 적용되는지 이해하기 어려워질 수 있습니다.

따라서 CORS 정책을 일관된 위치에서 관리하는 것이 좋습니다.

Spring Security 기반 REST API라면 `CorsConfigurationSource`를 Bean으로 정의하여 사용하는 방식을 고려할 수 있습니다.

#### 2. 개발 환경과 운영 환경의 Origin을 분리한다

개발 환경과 운영 환경에서는 프론트엔드 주소가 다를 수 있습니다.

```text
Local
http://localhost:3000
```

```text
Production
https://www.example.com
```

따라서 다음과 같이 운영 환경에서 주소를 직접 하드코딩하는 것은 피하는 것이 좋습니다.

```java
configuration.setAllowedOrigins(
        List.of("http://localhost:3000")
);
```

대신 설정 파일이나 환경 변수를 이용하여 관리할 수 있습니다.

```properties
app.frontend.origin=${FRONTEND_ORIGIN}
```

이렇게 하면 애플리케이션 코드를 수정하지 않고도 허용할 Origin을 변경할 수 있습니다.

#### 3. allowCredentials(true)와 모든 Origin 허용을 함께 사용하지 않는다

다음과 같은 설정은 피해야 합니다.

```java
configuration.setAllowedOrigins(
        List.of("*")
);

configuration.setAllowCredentials(true);
```

자격 증명을 포함하는 CORS 요청에서는 모든 Origin을 의미하는 `*`를 사용할 수 없습니다.

Spring Framework에서도 이러한 잘못된 조합을 제한합니다.

따라서 다음과 같이 구체적인 Origin을 지정해야 합니다.

```java
configuration.setAllowedOrigins(
        List.of("https://www.example.com")
);

configuration.setAllowCredentials(true);
```

#### 4. Preflight 요청에 JWT 인증을 요구하지 않는다

Preflight 요청은 실제 API 요청에 앞서 브라우저가 CORS 정책을 확인하는 과정입니다.

일반적으로 인증 쿠키가 포함되지 않습니다.

따라서 다음과 같은 처리 흐름이 적절합니다.

```text
OPTIONS 요청
     |
     v
CORS 정책 검사
     |
     +---- 허용하지 않음 ----> 거부
     |
     +---- 허용 -----------> CORS 응답
```

Preflight 요청에 대해 JWT를 요구하는 방식은 피해야 합니다.

다만 실제 API 요청은 기존 인증 정책에 따라 JWT 검증을 수행해야 합니다.

#### 5. CORS와 CSRF는 서로 다른 보안 문제다

CORS는 교차 출처 응답에 대한 브라우저의 접근을 제어하는 메커니즘입니다.

반면 CSRF는 사용자의 브라우저가 인증된 상태라는 점을 악용하여 의도하지 않은 요청을 발생시키는 공격입니다.

두 개념은 서로 다른 문제를 다룹니다.

| 구분 | CORS | CSRF |
|---|---|---|
| 주요 목적 | 교차 출처 응답 접근 제어 | 사용자가 의도하지 않은 상태 변경 요청 방어 |
| 주요 대상 | 브라우저의 교차 출처 요청 및 응답 | 인증된 사용자의 상태 변경 요청 |
| 주요 수단 | Origin 및 CORS 응답 헤더 | CSRF Token, Origin 검증 등 |
| JWT 쿠키 환경 | 적절한 설정 필요 | 별도 방어 정책 필요 |

특히 JWT를 쿠키에 저장하면 브라우저가 인증 쿠키를 자동으로 전송할 수 있습니다.

따라서 CORS를 설정했다고 해서 CSRF 문제가 자동으로 해결되는 것은 아닙니다.

#### 6. JWT 인증 오류와 CORS 오류를 구분한다

브라우저에서 API 요청에 실패했다고 해서 모든 문제가 CORS 때문인 것은 아닙니다.

예를 들어 다음과 같은 문제가 발생할 수 있습니다.

| 증상 | 가능한 원인 |
|---|---|
| 브라우저에서 CORS 오류 표시 | 허용되지 않은 Origin |
| Preflight 요청 403 | CORS 정책 또는 보안 필터 설정 문제 |
| 실제 API 요청 401 | JWT 누락, 만료, 서명 오류 |
| 실제 API 요청 403 | 권한 부족 또는 CSRF 검증 실패 |
| 쿠키가 전송되지 않음 | credentials, SameSite, Secure, Domain 문제 |
| Set-Cookie를 JavaScript에서 읽지 못함 | 브라우저의 정상적인 보안 제한 |

따라서 문제를 분석할 때는 브라우저 개발자 도구에서 실제 요청과 응답을 확인하는 것이 중요합니다.

#### 7. OAuth2 리다이렉트와 CORS 요청을 구분한다

OAuth2 로그인에서는 외부 인증 서버로 이동하는 과정이 포함됩니다.

예를 들어 다음과 같습니다.

```text
React
   |
   v
Spring Boot
   |
   v
Google Login
   |
   v
Spring Boot Callback
   |
   v
React
```

이 과정에서 브라우저의 최상위 페이지 이동과 JavaScript 기반 교차 출처 API 요청은 서로 다르게 동작합니다.

예를 들어 로그인 시작을 다음과 같이 구현할 수 있습니다.

```javascript
window.location.href =
    "http://localhost:8080/oauth2/authorization/google";
```

이 방식은 브라우저의 페이지 이동을 발생시킵니다.

반면 OAuth2 로그인 페이지를 일반적인 `fetch()` 요청으로 호출하는 방식은 인증 리다이렉트 흐름에 적합하지 않을 수 있습니다.

따라서 OAuth2 인증 시작 방식과 API 호출 방식을 구분해야 합니다.

#### 8. 프론트엔드와 백엔드에서 사용하는 호스트를 일관되게 관리한다

로컬 개발 환경에서 다음 두 주소를 혼용할 수 있습니다.

```text
localhost
```

```text
127.0.0.1
```

하지만 두 주소는 브라우저에서 서로 다른 호스트로 취급됩니다.

따라서 다음과 같은 환경에서는 쿠키와 CORS 설정 문제가 발생할 수 있습니다.

```text
Frontend
http://127.0.0.1:3000

Backend
http://localhost:8080
```

가능하면 개발 환경에서 사용하는 호스트를 일관되게 유지하는 것이 좋습니다.

#### 9. OPTIONS 요청을 무조건 허용하는 것만으로 CORS 문제가 해결되지는 않는다

다음과 같은 설정을 작성할 수 있습니다.

```java
.requestMatchers(
        HttpMethod.OPTIONS,
        "/**"
).permitAll()
```

이 설정은 OPTIONS 요청의 인증 요구를 완화할 수 있습니다.

하지만 브라우저는 여전히 CORS 응답 헤더를 확인합니다.

따라서 OPTIONS 요청이 200 응답을 반환하더라도 필요한 CORS 헤더가 없다면 요청은 실패할 수 있습니다.

즉, 다음 두 가지는 서로 다릅니다.

```text
OPTIONS 요청을 인증 없이 허용
```

```text
OPTIONS 요청에 유효한 CORS 응답 반환
```

실제 CORS 문제를 해결하려면 적절한 CORS 정책과 필터 통합이 필요합니다.

#### 10. 다중 SecurityFilterChain에서는 CORS 정책의 적용 범위를 확인한다

실제 서비스에서는 API와 OAuth2 로그인을 서로 다른 필터 체인으로 구성할 수 있습니다.

예를 들어 다음과 같습니다.

```text
SecurityFilterChain 1
    |
    +-- /api/**
    |
    +-- JWT 인증


SecurityFilterChain 2
    |
    +-- /oauth2/**
    |
    +-- OAuth2 로그인
```

이 경우 각 필터 체인에 적용되는 CORS 설정을 확인해야 합니다.

API 요청에 필요한 CORS 정책이 OAuth2 로그인용 체인에만 적용되어 있다면 정상 동작하지 않을 수 있습니다.

따라서 SecurityFilterChain의 경로 매칭과 CORS 설정 범위를 함께 검토해야 합니다.

#### 11. 프록시와 API Gateway 환경에서도 Origin을 고려한다

운영 환경에서는 Nginx나 API Gateway를 사용할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
Browser
   |
   v
Nginx
   |
   v
Spring Boot
```

이때 CORS 응답 헤더를 프록시와 Spring Boot 양쪽에서 설정하면 중복된 헤더가 발생할 수 있습니다.

따라서 어느 계층에서 CORS 정책을 관리할지 명확하게 결정하는 것이 좋습니다.

또한 프록시가 요청의 Origin 헤더를 변경하거나 제거하지 않는지도 확인해야 합니다.

#### 12. 에러 응답에도 CORS 처리가 적용되는지 확인한다

정상 API 응답에는 CORS 헤더가 존재하지만 인증 실패 응답에는 누락되는 경우가 있습니다.

예를 들어 JWT가 만료되어 서버가 401 응답을 반환했는데, 브라우저에는 CORS 오류만 표시되는 상황이 발생할 수 있습니다.

따라서 CORS 처리가 인증 및 예외 처리보다 먼저 적용되도록 구성하는 것이 중요합니다.

특히 JWTFilter에서 직접 오류 응답을 반환하는 경우에도 CORS 응답 헤더가 적절하게 포함되는지 확인해야 합니다.

#### 13. CORS 응답을 브라우저에서 직접 검증한다

CORS 문제는 브라우저 개발자 도구를 이용하여 확인할 수 있습니다.

Chrome에서는 개발자 도구의 Network 탭에서 요청을 선택한 뒤 Request Headers와 Response Headers를 확인할 수 있습니다.

확인할 주요 헤더는 다음과 같습니다.

```text
Origin

Access-Control-Allow-Origin

Access-Control-Allow-Methods

Access-Control-Allow-Headers

Access-Control-Allow-Credentials
```

Preflight 요청이라면 다음 항목도 확인해야 합니다.

```text
Access-Control-Request-Method

Access-Control-Request-Headers
```

이러한 정보를 확인하면 어떤 설정이 누락되었는지 파악하는 데 도움이 됩니다.

#### 14. curl로 Preflight 응답을 확인한다

브라우저 외에도 HTTP 요청 도구를 이용해 서버가 어떤 CORS 응답 헤더를 반환하는지 확인할 수 있습니다.

예를 들어 다음과 같습니다.

```bash
curl -i -X OPTIONS "http://localhost:8080/api/users/profile" \
  -H "Origin: http://localhost:3000" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type"
```

각 옵션의 의미는 다음과 같습니다.

| 옵션 | 의미 |
|---|---|
| -i | 응답 헤더 출력 |
| -X OPTIONS | OPTIONS 요청 전송 |
| Origin | 요청을 발생시킨 출처 |
| Access-Control-Request-Method | 실제 요청에 사용할 메서드 |
| Access-Control-Request-Headers | 실제 요청에 사용할 헤더 |

정상적으로 CORS 설정이 적용되었다면 다음과 같은 응답 헤더를 확인할 수 있습니다.

```http
Access-Control-Allow-Origin: http://localhost:3000
Access-Control-Allow-Methods: GET,POST,PUT,PATCH,DELETE,OPTIONS
Access-Control-Allow-Headers: content-type
Access-Control-Allow-Credentials: true
Access-Control-Max-Age: 3600
```

실제 응답의 헤더 값과 형식은 Spring Framework 버전 및 설정에 따라 달라질 수 있습니다.

여기서 중요한 점은 `curl` 자체가 브라우저의 CORS 정책을 강제하지 않는다는 것입니다.

따라서 curl은 서버의 응답 헤더를 확인하는 도구로 활용하고, 최종 동작은 브라우저에서도 검증해야 합니다.

---

### CORS 설정 테스트

#### 1. 테스트가 필요한 이유

CORS 설정은 프론트엔드와 백엔드의 통신에 직접적인 영향을 줍니다.

특히 인증 쿠키를 사용하는 서비스에서는 CORS 설정이 잘못되면 로그인에 성공하더라도 이후 API 요청이 실패할 수 있습니다.

따라서 허용된 Origin과 허용되지 않은 Origin을 구분하는 테스트가 필요합니다.

#### 2. CORS 설정 단위 테스트

앞서 구현한 `CorsConfig`를 대상으로 기본적인 테스트를 작성할 수 있습니다.

```java
import com.example.oauth2.config.CorsConfig;

import org.junit.jupiter.api.Test;

import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletRequest;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import static org.junit.jupiter.api.Assertions.*;

class CorsConfigTest {

    @Test
    void 허용된_Origin은_정상적으로_처리된다() {

        CorsConfig corsConfig = new CorsConfig();

        UrlBasedCorsConfigurationSource source =
                corsConfig.corsConfigurationSource(
                        "http://localhost:3000"
                );

        MockHttpServletRequest request =
                new MockHttpServletRequest(
                        "OPTIONS",
                        "/api/users/me"
                );

        CorsConfiguration configuration =
                source.getCorsConfiguration(request);

        assertNotNull(configuration);

        assertEquals(
                "http://localhost:3000",
                configuration.checkOrigin(
                        "http://localhost:3000"
                )
        );

        assertEquals(
                Boolean.TRUE,
                configuration.getAllowCredentials()
        );
    }

    @Test
    void 허용되지_않은_Origin은_거부된다() {

        CorsConfig corsConfig = new CorsConfig();

        UrlBasedCorsConfigurationSource source =
                corsConfig.corsConfigurationSource(
                        "http://localhost:3000"
                );

        MockHttpServletRequest request =
                new MockHttpServletRequest(
                        "OPTIONS",
                        "/api/users/me"
                );

        CorsConfiguration configuration =
                source.getCorsConfiguration(request);

        assertNotNull(configuration);

        assertNull(
                configuration.checkOrigin(
                        "http://localhost:4000"
                )
        );
    }

    @Test
    void PUT_메서드가_허용된다() {

        CorsConfig corsConfig = new CorsConfig();

        UrlBasedCorsConfigurationSource source =
                corsConfig.corsConfigurationSource(
                        "http://localhost:3000"
                );

        MockHttpServletRequest request =
                new MockHttpServletRequest(
                        "OPTIONS",
                        "/api/users/profile"
                );

        CorsConfiguration configuration =
                source.getCorsConfiguration(request);

        assertNotNull(configuration);

        assertTrue(
                configuration
                        .checkHttpMethod(HttpMethod.PUT)
                        .contains(HttpMethod.PUT)
        );
    }
}
```

이 테스트는 CORS 설정 객체 자체의 정책을 검증합니다.

실제 Spring Security 필터 체인에서 Preflight 요청이 정상 처리되는지까지 확인하려면 MockMvc 기반 통합 테스트가 추가로 필요합니다.

---

### 정리

Spring Security OAuth2 Client와 JWT 기반 인증을 구현할 때 프론트엔드와 백엔드가 서로 다른 Origin에서 실행된다면 CORS 설정이 필요할 수 있습니다.

CORS는 브라우저의 Same-Origin Policy와 관련된 표준 메커니즘입니다.

브라우저는 서버가 반환한 CORS 응답 헤더를 통해 교차 출처 응답을 JavaScript에 전달할 수 있는지 판단합니다.

Spring Security를 사용하는 환경에서는 CORS가 인증 및 인가 필터보다 먼저 처리되도록 구성하는 것이 중요합니다.

특히 Preflight 요청에는 일반적인 인증 쿠키가 포함되지 않으므로 JWT 인증을 요구해서는 안 됩니다.

이번에는 `CorsConfiguration`을 이용하여 다음 설정을 구현했습니다.

```text
CorsConfiguration
        |
        +-- AllowedOrigins
        |
        +-- AllowedMethods
        |
        +-- AllowedHeaders
        |
        +-- AllowCredentials
        |
        +-- ExposedHeaders
        |
        +-- MaxAge
```

또한 Spring Security와 Spring MVC에서 CORS를 설정하는 방법을 비교했습니다.

`SecurityConfig`에서는 `http.cors()`를 통해 보안 필터 체인의 CORS 처리를 구성할 수 있습니다.

`CorsMvcConfig`에서는 `WebMvcConfigurer`의 `addCorsMappings()`를 통해 Spring MVC에 CORS 정책을 설정할 수 있습니다.

두 방식은 서로 다른 계층에서 동작하므로, 동일한 정책을 불필요하게 중복 관리하지 않는 것이 좋습니다.

실무에서는 `CorsConfigurationSource`를 별도 Bean으로 분리하고 Spring Security에서 활용하는 방식을 고려할 수 있습니다.

특히 쿠키 기반 JWT 인증에서는 다음 사항이 중요합니다.

```text
허용할 Origin 명시
        |
        v
allowCredentials(true)
        |
        v
프론트엔드 credentials 설정
        |
        v
쿠키 Domain / SameSite / Secure 확인
        |
        v
CORS Preflight 처리
        |
        v
실제 API 요청의 JWT 검증
```

여기서 CORS와 JWT 인증은 서로 다른 역할을 수행합니다.

CORS는 브라우저의 교차 출처 요청 및 응답 접근을 제어하는 메커니즘입니다.

JWT 인증은 클라이언트가 전달한 토큰을 검증하여 사용자를 식별하는 과정입니다.

따라서 CORS 요청이 허용되었다고 해서 사용자 인증이 완료되는 것은 아닙니다.

또한 CORS는 CSRF 방어를 대체하지 않습니다.

쿠키 기반 인증을 사용하는 서비스에서는 Origin 정책과 쿠키 보안 설정뿐 아니라 CSRF 방어도 함께 고려해야 합니다.

#### 한 줄 요약

**Spring Security OAuth2 + JWT 환경에서 CORS를 설정하려면 신뢰할 수 있는 Origin과 자격 증명 허용 정책을 명확히 구성하고, Preflight 요청이 인증 필터보다 먼저 처리되도록 Spring Security에 `CorsConfigurationSource`를 연결해야 합니다.**
