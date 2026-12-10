---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 5. Access 토큰 필터 (JWTFilter)
date: '2026-12-10 00:00:04 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 5. Access 토큰 필터 (JWTFilter)
[https://youtu.be/A5ldN_bk0MI?si=s-SP5ClrMNaGjr2M](https://youtu.be/A5ldN_bk0MI?si=s-SP5ClrMNaGjr2M)

# 스프링 JWT 심화 - 5. Access 토큰 필터 (JWTFilter)
{:toc}

---


### Spring Security JWT 심화 - Access Token 검증 필터(JWTFilter) 구현

Spring Security와 JWT를 이용하면 사용자가 로그인에 성공했을 때 인증 토큰을 발급하고, 이후 API 요청에서 해당 토큰을 검증하여 사용자를 식별할 수 있습니다.

기존 JWT 인증 시스템에서는 하나의 JWT를 생성하고 검증하는 구조를 사용했습니다.

하지만 인증 시스템을 발전시키면서 Access Token과 Refresh Token을 분리하도록 변경했습니다.

로그인에 성공하면 서버는 두 개의 토큰을 발급합니다.

```text
로그인 성공
    |
    v
Access Token 발급
    |
    +-- 유효기간: 10분
    |
    +-- 일반 API 인증에 사용
    |
    v
Refresh Token 발급
    |
    +-- 유효기간: 24시간
    |
    +-- Access Token 재발급에 사용
```

Access Token은 일반적인 API 요청에 사용합니다.

Refresh Token은 Access Token이 만료되었을 때 새로운 Access Token을 발급받기 위해 사용합니다.

두 토큰을 구분하기 위해 JWT의 Payload에는 `category`라는 클레임을 추가했습니다.

Access Token에는 다음 값을 설정합니다.

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

Refresh Token에는 다음 값을 설정합니다.

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

이렇게 토큰을 발급하는 구조까지 구현했다면, 다음으로 해야 할 일은 **클라이언트가 전달한 JWT가 실제로 Access Token인지 검증하는 것**입니다.

JWT의 서명과 만료 시간만 검증하는 것으로는 충분하지 않습니다.

Refresh Token 역시 정상적으로 서명된 JWT이며, Access Token보다 유효기간이 길 수 있기 때문입니다.

만약 서버가 토큰의 종류를 확인하지 않는다면 Refresh Token이 일반 API 인증에 사용되는 문제가 발생할 수 있습니다.

따라서 JWTFilter에서는 다음 조건을 확인해야 합니다.

1. 요청에 Access Token이 존재하는가?
2. JWT의 서명과 형식이 올바른가?
3. JWT가 만료되지 않았는가?
4. JWT의 `category`가 `access`인가?
5. JWT에 사용자 인증에 필요한 정보가 존재하는가?
6. 검증된 사용자 정보를 Spring Security의 인증 객체로 등록할 수 있는가?

이번에는 이러한 조건을 처리하도록 기존 JWTFilter를 개선하겠습니다.

---

### 개념

#### 1. JWTFilter란?

JWTFilter는 HTTP 요청에 포함된 JWT를 검증하고, 검증된 사용자 정보를 Spring Security의 인증 체계에 연결하는 필터입니다.

Spring Security에서는 HTTP 요청이 Controller에 도달하기 전에 여러 보안 필터가 실행됩니다.

JWTFilter는 이러한 필터 체인에 개발자가 직접 추가하는 사용자 정의 필터입니다.

일반적인 처리 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["클라이언트 HTTP 요청"] --> B["Spring Security FilterChain"]

    B --> C["JWTFilter"]

    C --> D["JWT 추출"]

    D --> E["JWT 서명 및 만료 검증"]

    E --> F["토큰 종류 검증"]

    F --> G["사용자 정보 추출"]

    G --> H["Authentication 생성"]

    H --> I["SecurityContextHolder 등록"]

    I --> J["AuthorizationFilter"]

    J --> K["Controller"]
```

여기서 중요한 것은 JWTFilter가 단순한 문자열 검증 클래스가 아니라는 점입니다.

JWTFilter는 JWT 검증 결과를 바탕으로 Spring Security가 이해할 수 있는 `Authentication` 객체를 생성합니다.

이를 통해 이후 Spring Security의 인가 기능을 사용할 수 있습니다.

예를 들어 다음과 같은 API가 있다고 가정하겠습니다.

```java
@GetMapping("/admin")
public String admin() {

    return "관리자 페이지";
}
```

Spring Security에서 해당 경로에 관리자 권한이 필요하도록 설정했다면, 서버는 현재 요청의 인증 정보와 권한을 확인해야 합니다.

JWTFilter는 바로 이 인증 정보를 구성하는 역할을 담당합니다.

#### 2. JWT 발급과 JWT 검증은 서로 다른 단계다

JWT 인증은 크게 두 단계로 나뉩니다.

첫 번째는 로그인 성공 후 JWT를 발급하는 단계입니다.

```text
로그인 요청
    |
    v
AuthenticationManager
    |
    v
사용자 인증 성공
    |
    v
LoginFilter
    |
    v
JWTUtil.createJwt()
    |
    v
Access / Refresh Token 발급
```

두 번째는 발급된 Access Token을 이용하여 API를 호출하는 단계입니다.

```text
API 요청
    |
    v
Access Token 전달
    |
    v
JWTFilter
    |
    v
JWT 검증
    |
    v
Authentication 생성
    |
    v
API 접근
```

이 두 과정은 사용하는 시점과 목적이 다릅니다.

| 구분 | JWT 발급 | JWT 검증 |
|---|---|---|
| 실행 시점 | 로그인 성공 | 보호된 API 요청 |
| 주요 구성요소 | LoginFilter | JWTFilter |
| JWTUtil 기능 | createJwt() | parseClaims() |
| 주요 결과 | Access/Refresh Token | Authentication |
| HTTP 처리 | 토큰 반환 | 요청 인증 및 인가 |

이처럼 역할을 구분해야 인증 시스템의 구조를 이해하기 쉽습니다.

#### 3. Access Token을 검증하는 이유

Access Token은 사용자가 서비스를 이용할 수 있는 인증 자격을 나타냅니다.

예를 들어 다음과 같은 요청이 들어올 수 있습니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
Authorization: Bearer <ACCESS_TOKEN>
```

서버는 이 요청에 포함된 JWT를 무조건 신뢰해서는 안 됩니다.

다음과 같은 문제가 존재할 수 있기 때문입니다.

- JWT의 서명이 변조되었을 수 있습니다.
- JWT가 이미 만료되었을 수 있습니다.
- Access Token이 아닌 Refresh Token일 수 있습니다.
- JWT에 필요한 사용자 식별자가 없을 수 있습니다.
- JWT의 발급자나 사용 대상이 올바르지 않을 수 있습니다.

따라서 서버는 JWT의 유효성을 검증한 이후에만 인증 객체를 생성해야 합니다.

---

### 왜 사용하는가?

#### 1. Access Token과 Refresh Token을 구분하기 위해

앞서 Access Token과 Refresh Token을 생성할 때 다음과 같이 `category`를 추가했습니다.

```java
String access = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);

String refresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

두 토큰은 동일한 JWT 형식으로 만들어집니다.

하지만 역할은 서로 다릅니다.

Access Token은 일반적인 API 인증에 사용합니다.

Refresh Token은 Access Token을 재발급받는 데 사용합니다.

JWTFilter가 서명과 만료 시간만 확인한다면 Refresh Token도 유효한 JWT로 판단할 수 있습니다.

따라서 다음 조건을 추가해야 합니다.

```java
if (!"access".equals(category)) {

    // 인증 거부
}
```

이 조건은 JWT의 사용 목적을 검증하기 위한 것입니다.

**유효한 JWT라는 사실과 API 인증에 사용할 수 있는 JWT라는 사실은 서로 다릅니다.**

#### 2. 만료된 Access Token에 대한 응답을 제공하기 위해

Access Token의 유효기간은 Refresh Token보다 짧게 설정하는 경우가 많습니다.

예를 들어 다음과 같습니다.

```text
Access Token: 10분

Refresh Token: 24시간
```

사용자가 로그인한 뒤 10분이 지나면 Access Token이 만료됩니다.

이때 클라이언트가 기존 Access Token을 이용해 API를 호출하면 서버는 인증에 실패해야 합니다.

하지만 사용자가 반드시 다시 로그인해야 하는 것은 아닙니다.

Refresh Token이 유효하다면 새로운 Access Token을 발급받을 수 있기 때문입니다.

따라서 JWTFilter는 Access Token이 만료된 상황을 클라이언트에 전달해야 합니다.

```mermaid
flowchart TD
    A["API 요청"] --> B["JWTFilter"]

    B --> C{"Access Token 만료?"}

    C -->|No| D["JWT 검증 계속"]

    C -->|Yes| E["401 Unauthorized"]

    E --> F["ACCESS_TOKEN_EXPIRED"]

    F --> G["클라이언트가 재발급 요청"]

    G --> H["Refresh Token 검증"]

    H --> I["새 Access Token 발급"]
```

다만 JWTFilter가 직접 Refresh Token을 이용하여 새로운 Access Token을 발급하는 것은 아닙니다.

JWTFilter는 현재 API 요청의 인증을 처리합니다.

Refresh Token을 통한 재발급은 별도의 인증 API에서 처리하는 구조가 적절합니다.

#### 3. Spring Security의 인가 기능을 사용하기 위해

JWT를 검증했다고 해서 자동으로 Spring Security에서 인증된 사용자로 인식하는 것은 아닙니다.

JWT에 포함된 사용자 정보를 바탕으로 `Authentication` 객체를 생성해야 합니다.

그리고 생성한 인증 객체를 `SecurityContextHolder`에 등록해야 합니다.

```text
JWT 검증 성공
       |
       v
username 조회
       |
       v
role 조회
       |
       v
UserDetails 생성
       |
       v
Authentication 생성
       |
       v
SecurityContextHolder 등록
```

이렇게 하면 Spring Security는 현재 요청을 인증된 사용자의 요청으로 처리할 수 있습니다.

---

### 주요 특징

#### 1. Access Token은 요청 헤더에서 조회한다

기존 다중 토큰 발급 구조에서는 Access Token을 응답 헤더에 포함했습니다.

```java
response.setHeader(
        "access",
        access
);
```

이때 로그인 응답의 `access` 헤더와 이후 API 요청에서 사용하는 헤더를 구분해야 합니다.

기존 구현처럼 클라이언트가 다음 헤더를 그대로 사용할 수도 있습니다.

```http
access: <ACCESS_TOKEN>
```

반면 실무에서는 일반적으로 다음 형식을 사용합니다.

```http
Authorization: Bearer <ACCESS_TOKEN>
```

이번에는 먼저 기존 구현의 `access` 헤더를 사용하는 방식을 설명하고, 이후 표준 Bearer Token 방식으로 개선하는 방법도 살펴보겠습니다.

#### 2. 토큰이 없으면 다음 필터로 전달한다

JWTFilter는 모든 요청에서 반드시 JWT가 존재한다고 가정해서는 안 됩니다.

인증이 필요하지 않은 공개 API도 존재할 수 있기 때문입니다.

예를 들어 다음과 같습니다.

```text
/

 /login

 /api/public

 /health
```

이러한 요청에는 JWT가 포함되지 않을 수 있습니다.

따라서 다음과 같이 처리할 수 있습니다.

```java
String accessToken =
        request.getHeader("access");

if (accessToken == null) {

    filterChain.doFilter(
            request,
            response
    );

    return;
}
```

여기서 중요한 점은 **JWT가 없다는 사실만으로 JWTFilter가 모든 요청을 즉시 거부하지 않는다는 것**입니다.

JWT가 없어도 공개 API에는 접근할 수 있어야 합니다.

반면 인증이 필요한 API라면 이후 Spring Security의 인가 단계에서 접근이 거부될 수 있습니다.

#### 3. JWT 만료 시 다음 필터로 전달하지 않는다

JWT가 존재한다면 토큰 검증을 수행합니다.

만약 JWT가 만료되었다면 인증을 허용해서는 안 됩니다.

따라서 만료 예외를 처리한 뒤 응답을 반환합니다.

```java
catch (ExpiredJwtException e) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

여기서 중요한 부분은 `return`입니다.

인증에 실패한 요청을 정상적인 인증 요청처럼 다음 필터로 전달하지 않기 위해 현재 처리를 종료합니다.

#### 4. 토큰 종류를 반드시 확인한다

JWT의 서명과 만료 시간이 정상이라도 `category`가 `refresh`라면 일반 API 인증에 사용해서는 안 됩니다.

따라서 다음과 같이 처리합니다.

```java
if (!"access".equals(category)) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

이 검증은 Access Token과 Refresh Token의 책임을 분리하는 데 중요한 역할을 합니다.

---

### 예제

### JWTFilter 수정

#### 1. 기존 JWTFilter의 책임

기존 JWTFilter에서는 다음과 같은 작업을 수행했습니다.

```text
JWT 추출
    |
    v
JWT 만료 여부 검증
    |
    v
사용자 이름 조회
    |
    v
사용자 권한 조회
    |
    v
UserDetails 생성
    |
    v
Authentication 생성
    |
    v
SecurityContextHolder 등록
```

이제 여기에 다음 기능을 추가합니다.

```text
Access Token 존재 여부 확인

Access Token 만료 오류 처리

JWT category 검증

Access Token이 아닌 경우 접근 차단
```

특히 `category` 검증이 추가되었다는 점이 중요합니다.

---

### 1. 요청 헤더에서 Access Token 추출

먼저 클라이언트가 전달한 Access Token을 조회합니다.

```java
String accessToken =
        request.getHeader("access");
```

이 코드는 HTTP 요청 헤더 중 `access`라는 이름의 헤더를 조회합니다.

예를 들어 클라이언트가 다음 요청을 보냈다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
access: eyJhbGciOiJIUzI1NiJ9...
```

서버에서는 다음 메서드로 JWT 문자열을 가져올 수 있습니다.

```java
request.getHeader("access");
```

HTTP 헤더 이름은 대소문자를 구분하지 않습니다.

따라서 다음 헤더는 동일한 이름으로 처리됩니다.

```http
access: <JWT>
```

```http
Access: <JWT>
```

다만 `access`는 사용자 정의 헤더입니다.

실제 서비스에서는 `Authorization: Bearer` 형식을 사용하는 것이 일반적인 API 인증 도구 및 프레임워크와 연동하기 편리합니다.

---

### 2. Access Token이 없는 경우

JWTFilter에서는 Access Token이 존재하는지 먼저 확인해야 합니다.

```java
if (accessToken == null) {

    filterChain.doFilter(
            request,
            response
    );

    return;
}
```

여기서 JWT가 없다고 해서 즉시 401 응답을 반환하지 않는 이유는 모든 요청에 인증이 필요한 것은 아니기 때문입니다.

예를 들어 다음과 같은 API가 있다고 가정하겠습니다.

```java
@GetMapping("/api/public")
public String publicApi() {

    return "공개 API";
}
```

이 API는 로그인하지 않은 사용자도 접근할 수 있도록 설정할 수 있습니다.

반면 다음 API는 인증이 필요할 수 있습니다.

```java
@GetMapping("/api/users/me")
public String myPage() {

    return "마이페이지";
}
```

두 요청에 모두 JWT가 없다고 가정하겠습니다.

JWTFilter는 두 요청을 다음 필터로 전달할 수 있습니다.

하지만 최종 인가 결과는 달라집니다.

| 요청 | JWT 존재 | 인가 정책 | 결과 |
|---|---|---|---|
| `/api/public` | 없음 | permitAll | 접근 허용 |
| `/api/users/me` | 없음 | authenticated | 접근 거부 |
| `/api/users/me` | 정상 Access Token | authenticated | 접근 허용 |

즉, JWTFilter에서 토큰이 없는 요청을 통과시키는 것과 해당 요청을 최종적으로 허용하는 것은 서로 다른 문제입니다.

**JWTFilter는 인증 정보를 구성하고, AuthorizationFilter는 접근 권한을 판단합니다.**

---

### 3. JWT 만료 시간 검증

Access Token이 존재한다면 JWT의 유효성을 확인해야 합니다.

기존 JWTUtil에서는 토큰을 파싱하면서 만료 여부를 검증할 수 있습니다.

JJWT 0.12.x 기준으로는 다음과 같은 메서드를 사용할 수 있습니다.

```java
public Claims parseClaims(String token) {

    return Jwts.parser()
            .verifyWith(secretKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();
}
```

이 메서드는 JWT를 파싱하면서 서명과 만료 시간 등을 검증합니다.

유효기간이 지난 JWT라면 `ExpiredJwtException`이 발생할 수 있습니다.

따라서 다음과 같이 예외를 처리할 수 있습니다.

```java
try {

    jwtUtil.parseClaims(accessToken);

} catch (ExpiredJwtException e) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

#### ExpiredJwtException이란?

`ExpiredJwtException`은 JWT의 만료 시간이 지났을 때 발생하는 예외입니다.

예를 들어 Access Token의 발급 시각이 다음과 같다고 가정하겠습니다.

```text
발급 시각: 10:00

만료 시각: 10:10
```

사용자가 10시 15분에 해당 토큰을 이용해 API 요청을 보냈습니다.

```text
현재 시각: 10:15

JWT 만료 시각: 10:10
```

이 경우 만료 조건을 만족하므로 JWT 검증에 실패합니다.

여기서 중요한 점은 **만료된 JWT가 정상적인 서명을 가지고 있더라도 인증에 사용해서는 안 된다는 것**입니다.

---

### 4. 만료된 JWT에 대한 응답 처리

Access Token이 만료되었을 때 클라이언트는 새로운 Access Token을 발급받아야 할 수 있습니다.

따라서 서버는 인증 실패 원인을 적절하게 전달해야 합니다.

기존 구현에서는 400 계열의 상태 코드와 메시지를 이용하여 만료 사실을 전달하는 방식을 사용할 수 있습니다.

하지만 인증 실패를 의미하는 HTTP 상태 코드는 일반적으로 401이 더 적절합니다.

따라서 실무에서는 다음과 같이 응답할 수 있습니다.

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
Cache-Control: no-store
```

```json
{
  "code": "ACCESS_TOKEN_EXPIRED",
  "message": "Access Token이 만료되었습니다."
}
```

여기서 `ACCESS_TOKEN_EXPIRED`는 서비스에서 직접 정의하는 오류 코드입니다.

HTTP 표준 상태 코드가 아닙니다.

상태 코드와 애플리케이션 오류 코드를 함께 사용하면 프론트엔드가 상황에 맞게 대응할 수 있습니다.

예를 들어 다음과 같습니다.

```text
HTTP 401
    |
    v
오류 코드 확인
    |
    +-- ACCESS_TOKEN_EXPIRED
    |       |
    |       v
    |   Refresh Token으로 재발급 시도
    |
    +-- INVALID_ACCESS_TOKEN
            |
            v
        인증 실패 처리
```

다만 모든 인증 오류에서 자동으로 토큰을 재발급하도록 만들면 안 됩니다.

예를 들어 서명이 잘못된 JWT나 변조된 JWT는 정상적인 만료 상황과 구분하여 처리해야 합니다.

---

### 5. JWT category 검증

이번 구현에서 가장 중요한 부분입니다.

Access Token과 Refresh Token에는 다음 클레임이 포함되어 있습니다.

```json
{
  "category": "access"
}
```

```json
{
  "category": "refresh"
}
```

일반적인 API 인증에서는 반드시 `access` 유형의 JWT만 허용해야 합니다.

따라서 다음과 같이 검증합니다.

```java
String category =
        claims.get("category", String.class);

if (!"access".equals(category)) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

여기서 다음 비교 방식이 중요합니다.

```java
"access".equals(category)
```

이 방식은 `category`가 `null`이어도 `NullPointerException`이 발생하지 않습니다.

반면 다음 방식은 주의해야 합니다.

```java
category.equals("access")
```

`category`가 `null`이라면 예외가 발생하기 때문입니다.

#### category 검증이 필요한 이유

Refresh Token은 Access Token보다 만료 시간이 길 수 있습니다.

예를 들어 다음과 같습니다.

```text
Access Token
만료 시간: 10분
```

```text
Refresh Token
만료 시간: 24시간
```

만약 JWTFilter에서 `category`를 확인하지 않는다면 다음과 같은 문제가 발생할 수 있습니다.

```mermaid
flowchart TD
    A["Refresh Token으로 API 요청"] --> B["JWTFilter"]

    B --> C["서명 검증"]

    C --> D["만료 시간 검증"]

    D --> E["정상 JWT로 판단"]

    E --> F["Authentication 생성"]

    F --> G["API 접근"]
```

이 경우 Refresh Token이 일반적인 API 인증에 사용될 수 있습니다.

하지만 `category` 검증을 추가하면 다음과 같이 처리됩니다.

```mermaid
flowchart TD
    A["Refresh Token으로 API 요청"] --> B["JWTFilter"]

    B --> C["JWT 서명 및 만료 검증"]

    C --> D["category 확인"]

    D --> E{"category == access?"}

    E -->|Yes| F["Authentication 생성"]

    E -->|No| G["401 Unauthorized"]

    F --> H["API 접근"]
```

이처럼 JWT의 종류를 명확하게 구분해야 합니다.

---

### 6. JWT에서 사용자 정보 조회

Access Token의 유효성 검증이 완료되었다면 사용자 정보를 조회할 수 있습니다.

기존 JWTUtil에서는 다음과 같은 메서드를 구현했습니다.

```java
public String getUsername(String token) {

    return parseClaims(token)
            .get("username", String.class);
}
```

```java
public String getRole(String token) {

    return parseClaims(token)
            .get("role", String.class);
}
```

이를 이용하면 다음과 같이 사용자 정보를 조회할 수 있습니다.

```java
String username =
        jwtUtil.getUsername(accessToken);

String role =
        jwtUtil.getRole(accessToken);
```

예를 들어 JWT의 Payload가 다음과 같다면,

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

반환값은 다음과 같습니다.

```text
username = admin

role = ROLE_ADMIN
```

이 정보를 이용하여 Spring Security 인증 객체를 생성할 수 있습니다.

다만 위 방식에는 개선할 부분이 있습니다.

`getUsername()`과 `getRole()`이 각각 `parseClaims()`를 호출하므로 같은 JWT를 여러 번 파싱하게 됩니다.

따라서 실무에서는 JWT를 한 번 검증한 뒤 반환된 Claims를 재사용하는 것이 좋습니다.

```java
Claims claims =
        jwtUtil.parseClaims(accessToken);

String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);

String category =
        claims.get("category", String.class);
```

이 방식은 중복 파싱을 줄이고, 한 번의 검증 결과를 일관되게 사용할 수 있다는 장점이 있습니다.

---

### 7. UserDetails 생성

JWT에서 사용자 이름과 권한을 조회했다면 Spring Security의 인증 객체를 생성할 준비가 되었습니다.

기존 프로젝트에서는 `UserEntity`와 `CustomUserDetails`를 이용하는 구조를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
UserEntity userEntity =
        new UserEntity();

userEntity.setUsername(username);

userEntity.setRole(role);
```

이후 해당 객체를 이용해 UserDetails를 생성합니다.

```java
CustomUserDetails customUserDetails =
        new CustomUserDetails(userEntity);
```

여기서 한 가지 중요한 점이 있습니다.

이 코드는 DB에서 사용자 정보를 다시 조회한 것이 아닙니다.

JWT에서 검증한 사용자 정보를 기반으로 UserDetails 객체를 구성한 것입니다.

따라서 사용자 이름과 권한 정보는 JWT가 발급된 시점의 정보를 나타낼 수 있습니다.

예를 들어 관리자가 사용자의 권한을 변경했더라도 기존 JWT가 만료되기 전까지는 이전 권한 정보가 남아 있을 수 있습니다.

따라서 권한 변경을 즉시 반영해야 하는 시스템에서는 별도의 검증 정책이 필요할 수 있습니다.

---

### 8. Authentication 생성

Spring Security에서 인증된 사용자 정보를 표현하려면 `Authentication` 객체가 필요합니다.

이번에는 다음 클래스를 사용할 수 있습니다.

```java
UsernamePasswordAuthenticationToken
```

이 클래스는 이름과 달리 사용자 이름과 비밀번호 로그인에만 사용하는 것은 아닙니다.

인증된 Principal과 권한을 표현하는 데도 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
Authentication authentication =
        UsernamePasswordAuthenticationToken.authenticated(
                customUserDetails,
                null,
                customUserDetails.getAuthorities()
        );
```

각 매개변수의 의미는 다음과 같습니다.

| 매개변수 | 값 | 의미 |
|---|---|---|
| principal | customUserDetails | 인증된 사용자 |
| credentials | null | 현재 요청에서는 비밀번호 불필요 |
| authorities | getAuthorities() | 사용자 권한 |

여기서 `credentials`를 `null`로 설정하는 이유는 JWT 인증 과정에서 비밀번호를 다시 사용할 필요가 없기 때문입니다.

사용자의 인증 정보는 이미 JWT 검증 과정을 통해 확인되었습니다.

다만 JWT의 서명과 만료 시간 검증뿐 아니라 토큰의 발급자, 사용 대상, 종류 등의 정책도 만족해야 신뢰할 수 있는 인증 결과로 처리할 수 있습니다.

---

### 9. SecurityContextHolder 등록

생성한 Authentication 객체를 Spring Security에 등록하겠습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

이 코드는 세 단계로 나눌 수 있습니다.

첫 번째는 새로운 SecurityContext를 생성하는 것입니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();
```

두 번째는 Authentication 객체를 등록하는 것입니다.

```java
context.setAuthentication(authentication);
```

세 번째는 현재 실행 흐름의 SecurityContextHolder에 등록하는 것입니다.

```java
SecurityContextHolder.setContext(context);
```

이를 통해 이후 Spring Security 필터와 Controller에서 현재 인증 정보를 사용할 수 있습니다.

#### SecurityContextHolder의 역할

Spring Security는 인증 정보를 `SecurityContext`에 저장합니다.

`SecurityContextHolder`는 해당 SecurityContext에 접근할 수 있는 기능을 제공합니다.

기본적인 Servlet 애플리케이션에서는 ThreadLocal 기반 전략이 사용됩니다.

```text
HTTP 요청
    |
    v
Servlet Thread
    |
    v
SecurityContextHolder
    |
    v
SecurityContext
    |
    v
Authentication
    |
    +-- Principal
    |
    +-- Authorities
```

다만 SecurityContextHolder에 Authentication을 등록했다고 해서 HTTP 세션이 반드시 생성되는 것은 아닙니다.

JWT 기반 Stateless 인증에서는 일반적으로 요청이 처리되는 동안 인증 정보를 사용하고, 서버 세션에 인증 상태를 저장하지 않도록 구성할 수 있습니다.

---

### JWTFilter 전체 코드

지금까지 설명한 기능을 하나의 JWTFilter로 구현하겠습니다.

다음 코드는 **Spring Boot 3.x, Spring Security 6.x, JJWT 0.12.x**를 기준으로 구성한 예제입니다.

앞서 구현한 JWTUtil의 다음 메서드를 사용한다고 가정합니다.

```java
public Claims parseClaims(String token)
```

JWTUtil은 이 메서드에서 서명과 만료 시간을 검증해야 합니다.

또한 기존 프로젝트의 `CustomUserDetails`와 `UserEntity`를 사용합니다.

#### JWTFilter.java

```java
package com.example.springjwt.jwt;

import com.example.springjwt.entity.UserEntity;
import com.example.springjwt.dto.CustomUserDetails;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

public class JWTFilter extends OncePerRequestFilter {

    private final JWTUtil jwtUtil;

    public JWTFilter(JWTUtil jwtUtil) {
        this.jwtUtil = jwtUtil;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        // 1. 요청 헤더에서 Access Token 조회
        String accessToken =
                request.getHeader("access");

        // 2. Access Token이 없으면 다음 필터로 진행
        if (accessToken == null || accessToken.isBlank()) {

            filterChain.doFilter(
                    request,
                    response
            );

            return;
        }

        Claims claims;

        try {

            // 3. JWT 서명 및 만료 시간 검증
            claims = jwtUtil.parseClaims(accessToken);

        } catch (ExpiredJwtException e) {

            // 4. Access Token 만료
            writeUnauthorized(
                    response,
                    "ACCESS_TOKEN_EXPIRED",
                    "Access Token이 만료되었습니다."
            );

            return;

        } catch (JwtException | IllegalArgumentException e) {

            // 5. 잘못된 JWT
            writeUnauthorized(
                    response,
                    "INVALID_ACCESS_TOKEN",
                    "유효하지 않은 인증 토큰입니다."
            );

            return;
        }

        // 6. JWT category 조회
        String category =
                claims.get("category", String.class);

        // 7. Access Token인지 확인
        if (!"access".equals(category)) {

            writeUnauthorized(
                    response,
                    "INVALID_TOKEN_CATEGORY",
                    "Access Token이 아닙니다."
            );

            return;
        }

        // 8. 사용자 정보 추출
        String username =
                claims.get("username", String.class);

        String role =
                claims.get("role", String.class);

        // 9. 필수 클레임 확인
        if (username == null || username.isBlank()
                || role == null || role.isBlank()) {

            writeUnauthorized(
                    response,
                    "INVALID_ACCESS_TOKEN",
                    "필수 인증 정보가 존재하지 않습니다."
            );

            return;
        }

        // 10. UserEntity 생성
        UserEntity userEntity =
                new UserEntity();

        userEntity.setUsername(username);
        userEntity.setRole(role);

        // 11. UserDetails 생성
        CustomUserDetails customUserDetails =
                new CustomUserDetails(userEntity);

        // 12. Authentication 생성
        Authentication authentication =
                UsernamePasswordAuthenticationToken.authenticated(
                        customUserDetails,
                        null,
                        customUserDetails.getAuthorities()
                );

        // 13. SecurityContext 생성 및 인증 등록
        SecurityContext context =
                SecurityContextHolder.createEmptyContext();

        context.setAuthentication(authentication);

        SecurityContextHolder.setContext(context);

        // 14. 다음 필터로 전달
        filterChain.doFilter(
                request,
                response
        );
    }

    /**
     * JWT 인증 실패 응답
     */
    private void writeUnauthorized(
            HttpServletResponse response,
            String code,
            String message
    ) throws IOException {

        response.setStatus(
                HttpServletResponse.SC_UNAUTHORIZED
        );

        response.setCharacterEncoding("UTF-8");

        response.setContentType(
                "application/json;charset=UTF-8"
        );

        response.setHeader(
                "Cache-Control",
                "no-store"
        );

        response.setHeader(
                "WWW-Authenticate",
                "Bearer"
        );

        String body = """
                {
                    "code": "%s",
                    "message": "%s"
                }
                """.formatted(code, message);

        response.getWriter().write(body);
    }
}
```

이 코드는 앞서 사용한 `access` 사용자 정의 헤더를 유지한 예제입니다.

실무에서는 오류 응답을 공통 DTO와 JSON 직렬화 도구로 구성하는 것이 좋습니다. 여기서는 고정된 메시지만 사용하므로 간단한 문자열 응답으로 표현했습니다.

---

### 코드 동작 분석

#### 1. JWT가 없는 경우

```java
if (accessToken == null || accessToken.isBlank()) {

    filterChain.doFilter(
            request,
            response
    );

    return;
}
```

JWT가 없는 요청은 다음 필터로 전달합니다.

이후 접근 허용 여부는 Spring Security의 인가 정책에 따라 결정됩니다.

#### 2. JWT가 만료된 경우

```java
catch (ExpiredJwtException e) {

    writeUnauthorized(
            response,
            "ACCESS_TOKEN_EXPIRED",
            "Access Token이 만료되었습니다."
    );

    return;
}
```

JWT가 만료되었다면 401 응답을 반환합니다.

이후 필터 체인을 계속 실행하지 않습니다.

#### 3. JWT의 서명이나 형식이 잘못된 경우

```java
catch (JwtException | IllegalArgumentException e) {

    writeUnauthorized(
            response,
            "INVALID_ACCESS_TOKEN",
            "유효하지 않은 인증 토큰입니다."
    );

    return;
}
```

JWT가 변조되었거나 형식이 올바르지 않다면 인증을 거부합니다.

이때 단순 만료 오류와 다른 오류 코드를 사용합니다.

#### 4. Refresh Token이 전달된 경우

```java
if (!"access".equals(category)) {

    writeUnauthorized(
            response,
            "INVALID_TOKEN_CATEGORY",
            "Access Token이 아닙니다."
    );

    return;
}
```

`category`가 `refresh`라면 일반적인 API 인증에 사용할 수 없도록 차단합니다.

#### 5. 정상적인 Access Token인 경우

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

JWT에서 조회한 사용자 정보를 Authentication 객체로 만들어 등록합니다.

이후 다음 필터로 요청을 전달합니다.

```java
filterChain.doFilter(
        request,
        response
);
```

---

### Authorization: Bearer 방식으로 개선하기

기존 구현에서는 다음 헤더를 사용했습니다.

```http
access: <ACCESS_TOKEN>
```

하지만 실제 서비스에서는 일반적으로 다음 형식을 사용합니다.

```http
Authorization: Bearer <ACCESS_TOKEN>
```

이 방식은 RFC 6750에서 정의한 Bearer Token 전달 방식입니다.

#### 1. 기존 방식과 비교

| 구분 | 사용자 정의 access 헤더 | Authorization Bearer |
|---|---|---|
| 요청 헤더 | access | Authorization |
| 토큰 형식 | JWT 문자열 | Bearer + JWT |
| 표준화 | 애플리케이션 정의 | OAuth2 Bearer Token 표준 |
| API 도구 지원 | 별도 설정 | 일반적인 인증 기능에서 지원 |
| Spring Security 연동 | 사용자 정의 처리 | 표준 Bearer Token 처리 기능 활용 가능 |

#### 2. Bearer Token 추출

다음과 같이 Access Token을 추출할 수 있습니다.

```java
String authorization =
        request.getHeader("Authorization");

if (authorization == null) {

    filterChain.doFilter(
            request,
            response
    );

    return;
}

if (!authorization.startsWith("Bearer ")) {

    writeUnauthorized(
            response,
            "INVALID_AUTHORIZATION_HEADER",
            "Authorization 헤더 형식이 올바르지 않습니다."
    );

    return;
}

String accessToken =
        authorization.substring(7).trim();

if (accessToken.isBlank()) {

    writeUnauthorized(
            response,
            "INVALID_ACCESS_TOKEN",
            "Access Token이 존재하지 않습니다."
    );

    return;
}
```

이 코드는 `Authorization` 헤더에서 `Bearer ` 접두사를 제거합니다.

예를 들어 다음 요청이 들어왔다고 가정하겠습니다.

```http
Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...
```

서버는 다음 JWT 문자열을 추출합니다.

```text
eyJhbGciOiJIUzI1NiJ9...
```

이후 JWTUtil을 이용해 검증합니다.

```java
Claims claims =
        jwtUtil.parseClaims(accessToken);
```

이 방식은 기존 JWTFilter의 나머지 검증 로직을 그대로 활용할 수 있습니다.

다만 헤더 형식 검증은 실제 운영에서는 공백, 중복 헤더, 비정상 토큰 형식 등에 대해 더 엄격하게 처리할 수 있습니다.

---

### SecurityConfig에서 JWTFilter 등록

JWTFilter를 구현했다면 Spring Security 필터 체인에 등록해야 합니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    http
        .csrf(csrf -> csrf.disable())

        .sessionManagement(session -> session
            .sessionCreationPolicy(
                SessionCreationPolicy.STATELESS
            )
        )

        .authorizeHttpRequests(auth -> auth

            .requestMatchers(
                "/login",
                "/api/public/**"
            ).permitAll()

            .anyRequest().authenticated()
        )

        .addFilterBefore(
            new JWTFilter(jwtUtil),
            UsernamePasswordAuthenticationFilter.class
        );

    return http.build();
}
```

위 코드는 JWT 인증용 API 구조를 설명하기 위한 예제입니다.

`SessionCreationPolicy.STATELESS`는 Spring Security가 HTTP 세션을 이용해 인증 상태를 유지하지 않도록 구성할 때 사용합니다.

JWTFilter는 요청마다 전달된 Access Token을 검증하여 인증 객체를 생성합니다.

다만 위 설정에는 중요한 주의사항이 있습니다.

**CSRF를 비활성화하는 코드를 모든 인증 구조에 그대로 적용해서는 안 됩니다.**

Authorization 헤더에 토큰을 명시적으로 첨부하는 API와 브라우저가 쿠키를 자동 전송하는 API는 CSRF 위험이 다릅니다.

특히 Refresh Token을 HttpOnly 쿠키로 사용하는 재발급 API를 함께 운영한다면 해당 엔드포인트의 CSRF 방어 정책을 별도로 검토해야 합니다.

또한 OAuth2 로그인과 JWT API 인증을 동시에 사용하는 구조에서는 각 인증 흐름에 필요한 세션 정책과 필터 적용 범위를 구분하는 것이 좋습니다.

---

### 구조

#### 1. 전체 JWTFilter 실행 흐름

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["JWTFilter"]

    B --> C["Access Token 추출"]

    C --> D{"토큰 존재?"}

    D -->|No| E["다음 필터로 전달"]

    D -->|Yes| F["JWT 서명 및 만료 검증"]

    F --> G{"JWT 유효?"}

    G -->|만료| H["401 ACCESS_TOKEN_EXPIRED"]

    G -->|기타 오류| I["401 INVALID_ACCESS_TOKEN"]

    G -->|정상| J["category 조회"]

    J --> K{"category == access?"}

    K -->|No| L["401 INVALID_TOKEN_CATEGORY"]

    K -->|Yes| M["username / role 추출"]

    M --> N["UserDetails 생성"]

    N --> O["Authentication 생성"]

    O --> P["SecurityContextHolder 등록"]

    P --> Q["다음 필터로 전달"]

    Q --> R["Spring Security 인가"]

    R --> S["Controller"]
```

#### 2. Access Token 만료 이후의 처리

Access Token이 만료되었다면 프론트엔드는 재발급을 시도할 수 있습니다.

```mermaid
sequenceDiagram
    participant R as React
    participant J as JWTFilter
    participant A as Auth API
    participant S as Refresh Token Store

    R->>J: Access Token으로 API 요청

    J->>J: JWT 만료 검증

    J-->>R: 401 ACCESS_TOKEN_EXPIRED

    R->>A: POST /api/auth/reissue

    Note over R,A: Refresh Token 쿠키 전달

    A->>S: Refresh Token 상태 조회

    S-->>A: 유효성 결과

    alt Refresh Token 유효
        A-->>R: 새로운 Access Token
        R->>J: 기존 API 재시도
        J-->>R: 정상 응답
    else Refresh Token 무효
        A-->>R: 재발급 거부
        R->>R: 재로그인 필요
    end
```

여기서 중요한 점은 JWTFilter와 재발급 API의 역할이 분리되어 있다는 것입니다.

JWTFilter는 일반 API 요청의 인증을 담당합니다.

재발급 API는 Refresh Token을 검증하고 새로운 Access Token을 발급합니다.

---

### 테스트

#### 1. Access Token 없이 요청

다음 요청을 보냅니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
```

JWTFilter는 Access Token을 찾지 못합니다.

따라서 다음 필터로 요청을 전달합니다.

하지만 `/api/users/me`가 인증이 필요한 경로라면 Spring Security 인가 단계에서 접근이 거부됩니다.

기대 결과는 일반적으로 다음과 같습니다.

```http
HTTP/1.1 401 Unauthorized
```

다만 실제 응답은 설정한 AuthenticationEntryPoint와 인증 방식에 따라 달라질 수 있습니다.

#### 2. 정상적인 Access Token 요청

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
access: <VALID_ACCESS_TOKEN>
```

JWTFilter는 토큰을 검증합니다.

```text
서명 정상

만료되지 않음

category = access

username 존재

role 존재
```

모든 검증을 통과하면 Authentication 객체를 생성합니다.

이후 Spring Security 인가 정책까지 통과한다면 Controller가 실행됩니다.

#### 3. 만료된 Access Token 요청

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
access: <EXPIRED_ACCESS_TOKEN>
```

JWTUtil에서 만료 검증에 실패합니다.

JWTFilter는 다음과 같은 응답을 반환합니다.

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
```

```json
{
  "code": "ACCESS_TOKEN_EXPIRED",
  "message": "Access Token이 만료되었습니다."
}
```

프론트엔드는 이 오류 코드를 확인하고 토큰 재발급을 시도할 수 있습니다.

#### 4. Refresh Token으로 API 요청

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
access: <VALID_REFRESH_TOKEN>
```

Refresh Token의 서명과 만료 시간이 정상일 수 있습니다.

하지만 `category` 값은 다음과 같습니다.

```text
refresh
```

JWTFilter는 다음 조건을 확인합니다.

```java
if (!"access".equals(category))
```

따라서 인증을 거부합니다.

```http
HTTP/1.1 401 Unauthorized
```

```json
{
  "code": "INVALID_TOKEN_CATEGORY",
  "message": "Access Token이 아닙니다."
}
```

이 테스트는 Access Token과 Refresh Token이 실제로 분리되어 있는지 확인하는 중요한 테스트입니다.

---

### 실무에서의 활용

#### 1. 토큰 검증은 한 번만 수행하고 Claims를 재사용한다

JWTUtil에 다음과 같은 메서드가 존재한다고 가정하겠습니다.

```java
getUsername(token)

getRole(token)

getCategory(token)

isExpired(token)
```

각 메서드에서 JWT를 파싱한다면 같은 요청에서 동일한 토큰을 여러 번 검증하게 될 수 있습니다.

따라서 다음과 같이 한 번 파싱한 Claims를 재사용하는 것이 좋습니다.

```java
Claims claims =
        jwtUtil.parseClaims(token);
```

이후 필요한 값을 추출합니다.

```java
String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);

String category =
        claims.get("category", String.class);
```

이렇게 하면 중복 작업을 줄이고 검증 결과를 일관되게 사용할 수 있습니다.

#### 2. Access Token과 Refresh Token의 검증 경계를 분리한다

일반 API에서는 Access Token만 허용해야 합니다.

Refresh Token은 토큰 재발급 API에서만 사용하도록 구성해야 합니다.

```text
/api/users/**
      |
      v
Access Token 검증
```

```text
/api/auth/reissue
      |
      v
Refresh Token 검증
```

이처럼 인증 경계를 명확하게 구분하면 토큰의 잘못된 사용을 줄일 수 있습니다.

#### 3. 토큰이 없는 요청과 잘못된 토큰이 있는 요청을 구분한다

토큰이 없는 요청과 잘못된 토큰이 포함된 요청은 서로 다릅니다.

토큰이 없는 요청은 공개 API일 수 있으므로 다음 필터로 전달할 수 있습니다.

하지만 잘못된 토큰이 명시적으로 전달되었다면 인증 오류를 반환하도록 구성할 수 있습니다.

```text
토큰 없음
    |
    v
다음 필터
```

```text
잘못된 토큰 존재
    |
    v
401 Unauthorized
```

이러한 구분은 인증 오류를 분석할 때도 유용합니다.

#### 4. HTTP 401과 403을 구분한다

인증과 인가는 서로 다른 개념입니다.

인증은 현재 사용자가 누구인지 확인하는 과정입니다.

인가는 해당 사용자가 특정 리소스에 접근할 권한이 있는지 판단하는 과정입니다.

따라서 다음과 같이 구분할 수 있습니다.

| 상황 | 일반적인 HTTP 응답 |
|---|---|
| JWT 누락으로 인증 실패 | 401 |
| JWT 만료 | 401 |
| JWT 서명 오류 | 401 |
| Refresh Token을 Access Token으로 사용 | 401 |
| 인증은 성공했지만 권한 부족 | 403 |

이러한 구분은 API 클라이언트가 인증 실패와 권한 부족을 다르게 처리할 수 있도록 합니다.

#### 5. Access Token 만료 시 자동 재발급을 고려한다

Access Token의 유효기간을 10분으로 설정했다면 사용자가 서비스를 이용하는 중 토큰이 만료될 수 있습니다.

이때 매번 로그인 화면으로 이동하면 사용자 경험이 저하될 수 있습니다.

따라서 Refresh Token을 이용한 자동 재발급을 구현할 수 있습니다.

```text
API 요청
    |
    v
Access Token 만료
    |
    v
401 응답
    |
    v
Refresh Token 재발급 요청
    |
    v
새 Access Token 발급
    |
    v
기존 API 재시도
```

다만 재발급 요청이 실패했을 때 무한히 반복하지 않도록 제한해야 합니다.

#### 6. 동시 API 요청의 재발급 중복을 고려한다

사용자가 하나의 페이지에 접근했을 때 여러 API를 동시에 호출할 수 있습니다.

예를 들어 다음과 같습니다.

```text
회원 정보 API

알림 조회 API

주문 내역 API
```

세 요청이 모두 Access Token 만료를 확인하면 각각 재발급을 요청할 수 있습니다.

Refresh Token Rotation을 사용한다면 이러한 중복 요청이 문제가 될 수 있습니다.

따라서 프론트엔드에서는 하나의 재발급 요청을 공유하는 Single-flight 패턴을 고려할 수 있습니다.

서버에서도 동일한 Refresh Token의 중복 사용을 원자적으로 처리해야 합니다.

#### 7. JWT의 category는 서명 검증 이후에 사용한다

JWT의 Payload는 암호화된 정보가 아닙니다.

따라서 누구나 내용을 디코딩할 수 있습니다.

공격자는 Payload의 `category` 값을 임의로 변경할 수도 있습니다.

하지만 JWT가 정상적으로 서명되어 있다면 Payload를 변경하는 순간 기존 서명과 일치하지 않게 됩니다.

따라서 `category` 값을 신뢰하려면 먼저 서명을 검증해야 합니다.

```text
JWT 서명 검증
       |
       v
JWT 만료 검증
       |
       v
category 검증
```

이 순서가 중요합니다.

#### 8. 사용자 상태 변경을 즉시 반영해야 한다면 추가 검증이 필요하다

JWT에 사용자 권한을 포함하면 DB를 조회하지 않고도 인증 객체를 생성할 수 있습니다.

하지만 사용자의 권한이나 계정 상태가 변경되었을 때 기존 JWT에는 과거 정보가 남아 있을 수 있습니다.

예를 들어 다음 상황입니다.

```text
10:00 JWT 발급

10:05 관리자 권한 제거

10:07 기존 JWT로 API 요청
```

기존 JWT가 10시 10분까지 유효하다면 이전 권한 정보가 포함되어 있을 수 있습니다.

따라서 관리자 기능이나 금융·결제 관련 API처럼 민감한 기능에서는 최신 권한 상태를 추가로 검증하는 정책을 고려할 수 있습니다.

#### 9. JWTFilter의 예외 처리를 명확하게 구성한다

JWT 인증에서는 다음과 같은 예외가 발생할 수 있습니다.

```text
ExpiredJwtException

MalformedJwtException

SignatureException

UnsupportedJwtException

IllegalArgumentException
```

각 예외는 서로 다른 문제를 나타냅니다.

하지만 외부 사용자에게 모든 내부 검증 정보를 상세하게 공개할 필요는 없습니다.

서비스에서 처리할 수 있는 범위의 오류 코드를 정의하고, 상세한 내부 원인은 보안 로그에서 관리하는 방식이 좋습니다.

단, 로그에도 JWT 원문이나 민감한 인증 정보를 기록하지 않도록 주의해야 합니다.

#### 10. 필터 순서를 확인한다

JWTFilter는 인증 정보를 생성하는 역할을 담당합니다.

따라서 일반적으로 Spring Security의 인가 처리보다 앞에서 실행되어야 합니다.

하지만 실제 필터 순서는 SecurityConfig 설정에 따라 달라질 수 있습니다.

특히 OAuth2 로그인, Form Login, JWT 인증을 함께 사용하는 시스템에서는 필터 간 충돌이 발생하지 않도록 주의해야 합니다.

기존에 발생했던 재로그인 문제처럼 JWTFilter가 로그인 요청을 부적절하게 검증하면 정상적인 인증 흐름을 방해할 수 있습니다.

따라서 필요하다면 `shouldNotFilter()`를 이용하여 로그인 관련 경로를 JWT 검증에서 제외할 수 있습니다.

#### 11. JWTFilter를 중복 등록하지 않는다

JWTFilter를 Spring Security에 직접 등록하면서 동시에 Servlet Filter로도 등록하면 필터 실행 순서가 예상과 달라질 수 있습니다.

예를 들어 JWTFilter에 `@Component`를 선언하고 SecurityConfig에서도 직접 등록하는 경우가 있습니다.

이때 Spring Boot의 필터 자동 등록과 Spring Security 내부 필터 등록이 겹칠 수 있습니다.

따라서 사용자 정의 필터는 등록 방식과 실행 범위를 명확히 관리하는 것이 좋습니다.

#### 12. Spring Security의 OAuth2 Resource Server 기능도 고려한다

직접 JWTFilter를 구현하는 방식은 JWT 인증의 내부 원리를 이해하고 사용자 정의 정책을 적용하는 데 유용합니다.

하지만 실제 서비스에서는 Spring Security가 제공하는 OAuth2 Resource Server 기능을 활용하는 방법도 있습니다.

예를 들어 JWT 기반 Bearer Token 인증을 표준 방식으로 처리할 수 있습니다.

```java
http.oauth2ResourceServer(oauth2 -> oauth2
        .jwt(Customizer.withDefaults())
);
```

다만 이 설정을 사용하려면 JWT 디코더와 검증 정책 등 필요한 구성을 함께 제공해야 합니다.

또한 사용자 정의 `category` 검증이나 자체 권한 매핑이 필요하다면 관련 검증기와 인증 변환 기능을 추가해야 합니다.

직접 만든 JWTFilter와 OAuth2 Resource Server의 Bearer Token 인증 필터를 무분별하게 중복 적용해서는 안 됩니다.

#### 13. API 인증 실패 응답을 일관되게 구성한다

JWTFilter에서는 다음과 같은 응답 코드를 사용할 수 있습니다.

```text
ACCESS_TOKEN_EXPIRED

INVALID_ACCESS_TOKEN

INVALID_TOKEN_CATEGORY
```

이러한 오류 코드는 프론트엔드와 백엔드가 인증 실패 상황을 일관되게 처리하는 데 도움이 됩니다.

다만 모든 오류를 지나치게 세분화하면 외부 사용자에게 불필요한 내부 정보를 노출할 수 있습니다.

따라서 외부 API 응답과 내부 진단 로그의 역할을 구분하는 것이 좋습니다.

#### 14. Stateless 인증과 서버 세션 생성을 혼동하지 않는다

SecurityContextHolder에 Authentication을 등록하는 작업은 현재 요청의 인증 정보를 설정하는 것입니다.

이 작업 자체가 반드시 HTTP 세션을 생성한다는 의미는 아닙니다.

Spring Security에서 Stateless 정책을 사용한다면 요청마다 JWT를 검증하고 인증 정보를 생성할 수 있습니다.

```text
요청 A
    |
    v
JWT 검증
    |
    v
SecurityContext 등록
    |
    v
요청 처리 완료
```

```text
요청 B
    |
    v
JWT 재검증
    |
    v
SecurityContext 등록
    |
    v
요청 처리 완료
```

이러한 구조에서는 사용자별 HTTP 세션에 의존하지 않고 인증을 처리할 수 있습니다.

---

### 정리

Spring Security에서 Access Token과 Refresh Token을 분리하여 발급했다면, 일반 API 요청에서 Access Token만 사용하도록 JWTFilter를 수정해야 합니다.

이번에는 기존 JWTFilter에 다음 기능을 추가했습니다.

첫 번째는 요청 헤더에서 Access Token을 추출하는 것입니다.

```java
String accessToken =
        request.getHeader("access");
```

토큰이 없다면 다음 필터로 요청을 전달합니다.

```java
if (accessToken == null) {

    filterChain.doFilter(
            request,
            response
    );

    return;
}
```

두 번째는 JWT의 서명과 만료 시간을 검증하는 것입니다.

```java
Claims claims =
        jwtUtil.parseClaims(accessToken);
```

JWT가 만료되었다면 `ExpiredJwtException`을 처리하고 인증 실패 응답을 반환합니다.

```java
catch (ExpiredJwtException e) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

세 번째는 JWT의 `category`를 확인하는 것입니다.

```java
String category =
        claims.get("category", String.class);
```

그리고 다음 조건으로 Access Token인지 검증합니다.

```java
if (!"access".equals(category)) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}
```

이렇게 하면 Refresh Token을 일반적인 API 인증에 사용하는 것을 방지할 수 있습니다.

네 번째는 사용자 정보를 조회하고 Authentication 객체를 생성하는 것입니다.

```java
String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

마지막으로 Authentication을 SecurityContextHolder에 등록합니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

이를 통해 Spring Security는 해당 요청을 인증된 사용자의 요청으로 처리할 수 있습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["클라이언트 API 요청"] --> B["Access Token 전달"]

    B --> C["JWTFilter"]

    C --> D["JWT 존재 여부 확인"]

    D --> E["서명 및 만료 검증"]

    E --> F["category == access 검증"]

    F --> G["username / role 추출"]

    G --> H["UserDetails 생성"]

    H --> I["Authentication 생성"]

    I --> J["SecurityContextHolder 등록"]

    J --> K["Spring Security 인가"]

    K --> L["Controller 실행"]
```

이번 구현에서 가장 중요한 부분은 **JWT가 유효하다는 사실만으로 인증을 허용하지 않고, 반드시 해당 JWT가 Access Token인지 확인한다는 것**입니다.

Access Token과 Refresh Token은 동일한 JWT 형식을 사용할 수 있지만 역할이 다릅니다.

따라서 JWT의 서명과 만료 시간을 검증하는 것뿐 아니라 토큰 종류까지 확인해야 합니다.

또한 Access Token이 만료되었다면 프론트엔드가 이를 인식하고 Refresh Token을 이용해 재발급을 요청할 수 있도록 적절한 응답을 제공해야 합니다.

이렇게 하면 기존의 단일 JWT 인증 구조를 Access Token과 Refresh Token을 구분하는 인증 구조로 발전시킬 수 있습니다.

이후에는 Refresh Token을 검증하고 새로운 Access Token을 발급하는 재발급 API를 구현하여 전체 인증 흐름을 완성할 수 있습니다.

#### 한 줄 요약

**JWTFilter에서는 요청에 포함된 Access Token의 서명·만료 시간·category를 검증하고, 정상적인 Access Token에 대해서만 Authentication을 생성하여 SecurityContextHolder에 등록해야 하며, 만료된 토큰은 401 응답으로 처리하여 Refresh Token 기반 재발급 흐름과 연결할 수 있습니다.**
