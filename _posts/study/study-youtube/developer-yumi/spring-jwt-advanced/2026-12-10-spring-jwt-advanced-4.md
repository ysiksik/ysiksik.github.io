---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 4. 다중 (Refresh/Access) 토큰 발급
date: '2026-12-10 00:00:03 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 4. 다중 (Refresh/Access) 토큰 발급
[https://youtu.be/U4iErLYInzc?si=cvy5xOT0_GB9HlpS](https://youtu.be/U4iErLYInzc?si=cvy5xOT0_GB9HlpS)

# 스프링 JWT 심화 - 4. 다중 (Refresh/Access) 토큰 발급
{:toc}

---

### Spring Security JWT 심화 - Access Token과 Refresh Token 동시 발급 구현

Spring Security와 JWT를 이용한 인증 시스템에서는 사용자가 로그인에 성공하면 JWT를 발급하고, 이후 클라이언트가 전달한 토큰을 검증하여 사용자를 인증합니다.

기존에 구현했던 JWT 인증 시스템에서는 하나의 JWT만 발급했습니다.

```text
로그인 요청
    |
    v
Spring Security 사용자 인증
    |
    v
JWT 발급
    |
    v
클라이언트에 JWT 전달
    |
    v
인증이 필요한 API 요청
```

이러한 구조는 비교적 단순하지만 JWT의 유효기간을 설정할 때 보안과 사용자 편의성 사이에서 문제가 발생합니다.

JWT의 유효기간을 짧게 설정하면 인증 정보가 탈취되었을 때 사용 가능한 기간을 제한할 수 있습니다.

하지만 사용자는 JWT가 만료될 때마다 다시 인증해야 할 수 있습니다.

반대로 JWT의 유효기간을 길게 설정하면 사용자가 오랫동안 로그인 상태를 유지할 수 있지만, 토큰이 유출되었을 때 발생할 수 있는 피해 기간도 길어집니다.

이러한 문제를 개선하기 위해 Access Token과 Refresh Token을 분리할 수 있습니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 Access Token을 새롭게 발급받기 위해 사용합니다.

이번에는 기존의 단일 JWT 발급 구조를 변경하여 **로그인 성공 시 Access Token과 Refresh Token을 동시에 발급하는 기능**을 구현하겠습니다.

핵심적으로 수정할 클래스는 두 가지입니다.

```text
LoginFilter.java

JWTUtil.java
```

`LoginFilter`에서는 로그인 성공 시 두 개의 토큰을 생성하고 HTTP 응답에 포함합니다.

`JWTUtil`에서는 토큰을 생성할 때 Access Token과 Refresh Token을 구분하기 위한 `category` 클레임을 추가합니다.

이번에 구현할 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["로그인 요청"] --> B["LoginFilter"]

    B --> C["AuthenticationManager"]

    C --> D{"사용자 인증 성공?"}

    D -->|실패| E["401 Unauthorized"]

    D -->|성공| F["successfulAuthentication"]

    F --> G["사용자 이름 및 권한 조회"]

    G --> H["JWTUtil"]

    H --> I["Access Token 생성"]

    H --> J["Refresh Token 생성"]

    I --> K["HTTP 응답 헤더"]

    J --> L["HttpOnly Cookie"]

    K --> M["HTTP 200 OK"]

    L --> M

    M --> N["클라이언트"]
```

---

### 개념

#### 1. 다중 토큰 발급이란?

다중 토큰 발급은 사용자가 한 번 로그인에 성공했을 때 목적이 다른 여러 토큰을 생성하는 방식입니다.

이번에는 두 개의 토큰을 발급합니다.

첫 번째는 Access Token입니다.

두 번째는 Refresh Token입니다.

각 토큰은 사용 목적과 유효기간이 다릅니다.

| 구분 | Access Token | Refresh Token |
|---|---|---|
| 목적 | API 요청 인증 | Access Token 재발급 |
| 사용 위치 | 일반적인 보호 API | 토큰 재발급 API |
| 유효기간 | 상대적으로 짧음 | 상대적으로 김 |
| 이번 구현의 만료 시간 | 10분 | 24시간 |
| 전달 방식 | HTTP 응답 헤더 | HTTP 쿠키 |
| 토큰 구분값 | `access` | `refresh` |

이번 구현에서는 Access Token의 유효기간을 10분으로 설정합니다.

Refresh Token은 24시간으로 설정합니다.

```text
Access Token
    |
    +-- 유효기간: 10분
    |
    +-- API 인증에 사용
```

```text
Refresh Token
    |
    +-- 유효기간: 24시간
    |
    +-- Access Token 재발급에 사용
```

이러한 구조에서는 Access Token이 만료되더라도 유효한 Refresh Token을 이용해 새로운 Access Token을 발급받을 수 있습니다.

다만 **이번에 구현하는 기능은 두 토큰을 발급하는 단계까지입니다.**

Refresh Token을 이용한 재발급 API, Rotation, 서버 측 저장소 관리는 이후에 별도로 구현해야 합니다.

#### 2. 두 토큰은 JWT 형식이 같아도 역할이 다르다

Access Token과 Refresh Token을 모두 JWT로 구현할 수 있습니다.

JWT는 일반적으로 다음 구조를 가집니다.

```text
Header.Payload.Signature
```

Access Token의 Payload를 예시로 살펴보겠습니다.

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN",
  "iat": 1735689600,
  "exp": 1735690200
}
```

Refresh Token은 다음과 같이 생성할 수 있습니다.

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN",
  "iat": 1735689600,
  "exp": 1735776000
}
```

두 토큰에는 동일한 사용자 정보가 포함될 수 있습니다.

하지만 중요한 차이가 있습니다.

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

이처럼 `category` 클레임을 추가하면 토큰의 용도를 구분할 수 있습니다.

서버는 Access Token이 필요한 API에서 Refresh Token이 전달되었을 때 해당 요청을 거부할 수 있습니다.

반대로 Refresh Token이 필요한 재발급 API에서 Access Token이 전달되었다면 해당 요청 역시 거부할 수 있습니다.

이것이 `category` 클레임을 추가하는 이유입니다.

---

### 왜 사용하는가?

#### 1. Access Token과 Refresh Token의 사용 목적을 분리하기 위해

단일 JWT 인증에서는 하나의 토큰이 API 인증과 로그인 상태 유지라는 목적을 동시에 담당합니다.

반면 두 토큰을 분리하면 각 토큰의 역할이 명확해집니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["Access Token"]

    A --> C["Refresh Token"]

    B --> D["일반 API 요청"]

    C --> E["토큰 재발급 요청"]

    D --> F["JWTFilter"]

    E --> G["Refresh Token 검증"]

    F --> H["API 인증 처리"]

    G --> I["새로운 Access Token 발급"]
```

Access Token은 일반 API 요청에서 반복적으로 사용할 수 있습니다.

Refresh Token은 토큰 재발급이 필요한 시점에만 사용합니다.

따라서 Refresh Token을 모든 API 요청에 노출하지 않아도 됩니다.

#### 2. 토큰의 유효기간을 독립적으로 관리하기 위해

Access Token은 10분, Refresh Token은 24시간으로 설정한다고 가정하겠습니다.

```java
long accessTokenExpiration = 600_000L;

long refreshTokenExpiration = 86_400_000L;
```

두 값은 밀리초 단위입니다.

| 값 | 계산 | 실제 시간 |
|---|---|---|
| `600_000L` | 600,000 ÷ 1,000 | 600초 = 10분 |
| `86_400_000L` | 86,400,000 ÷ 1,000 | 86,400초 = 24시간 |

이처럼 두 토큰의 만료 시간을 다르게 설정할 수 있습니다.

서비스의 보안 요구사항에 따라 각각 독립적으로 변경할 수도 있습니다.

#### 3. 토큰 종류를 검증할 수 있도록 하기 위해

Refresh Token의 유효기간이 Access Token보다 길다고 가정하겠습니다.

이때 Refresh Token도 JWT 형식이고 서명까지 정상이라면 어떤 문제가 발생할 수 있을까요?

JWTFilter가 토큰의 서명과 만료 시간만 검증하고 토큰 종류를 확인하지 않는다면, Refresh Token을 일반 API 인증에 잘못 사용할 가능성이 있습니다.

예를 들어 다음과 같은 요청입니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
Authorization: Bearer <REFRESH_TOKEN>
```

Refresh Token은 일반적인 API 인증에 사용하기 위한 토큰이 아닙니다.

따라서 JWTFilter에서는 다음 조건을 확인해야 합니다.

```text
JWT 서명 정상
      |
      v
JWT 만료되지 않음
      |
      v
category == access
      |
      v
API 인증 허용
```

`category`가 `refresh`라면 요청을 거부해야 합니다.

이번에는 이러한 검증을 가능하게 만들기 위해 JWT 생성 구조부터 수정하겠습니다.

---

### 주요 특징

#### 1. 기존 로그인 인증 구조를 그대로 활용한다

Spring Security에서는 사용자의 로그인 요청을 처리하기 위해 `UsernamePasswordAuthenticationFilter`를 사용할 수 있습니다.

사용자가 로그인 정보를 전달하면 필터에서 인증을 시도합니다.

```text
POST /login
```

예를 들어 다음과 같은 폼 데이터를 전달할 수 있습니다.

```text
username=admin

password=사용자비밀번호
```

`LoginFilter`는 사용자 이름과 비밀번호를 이용하여 `Authentication` 객체를 생성하고 `AuthenticationManager`에 인증을 요청합니다.

```java
Authentication authentication =
        new UsernamePasswordAuthenticationToken(
                username,
                password
        );

return authenticationManager.authenticate(
        authentication
);
```

`AuthenticationManager`는 등록된 `AuthenticationProvider`를 이용하여 사용자를 인증합니다.

인증에 성공하면 `successfulAuthentication()`이 실행됩니다.

인증에 실패하면 `unsuccessfulAuthentication()`이 실행됩니다.

따라서 로그인 성공 이후 토큰을 발급하려면 `successfulAuthentication()`에 관련 로직을 작성할 수 있습니다.

#### 2. successfulAuthentication()의 역할

`successfulAuthentication()`은 Spring Security의 `AbstractAuthenticationProcessingFilter`에서 제공하는 메서드입니다.

인증 처리 결과가 성공했을 때 실행됩니다.

메서드 형태는 다음과 같습니다.

```java
@Override
protected void successfulAuthentication(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain chain,
        Authentication authentication
) throws IOException, ServletException {

}
```

각 매개변수는 다음 역할을 담당합니다.

| 매개변수 | 역할 |
|---|---|
| `request` | 로그인 요청 정보 |
| `response` | 로그인 성공 응답 |
| `chain` | Servlet FilterChain |
| `authentication` | 인증에 성공한 사용자 정보 |

여기서 가장 중요한 매개변수는 `authentication`입니다.

인증에 성공한 사용자의 식별자와 권한 정보를 조회할 수 있기 때문입니다.

이 정보를 이용하여 JWT를 생성할 수 있습니다.

#### 3. Authentication에서 사용자 이름을 조회한다

사용자 이름은 다음과 같이 조회할 수 있습니다.

```java
String username =
        authentication.getName();
```

`getName()`은 현재 인증된 사용자의 이름을 반환합니다.

일반적으로 `UserDetails` 기반 인증에서는 사용자 이름을 반환합니다.

다만 실제 반환값은 `Authentication` 구현과 Principal 구성에 따라 달라질 수 있습니다.

따라서 JWT에 어떤 사용자 식별자를 넣을 것인지는 자체 서비스의 사용자 모델에 맞게 결정해야 합니다.

#### 4. Authentication에서 권한을 조회한다

사용자 권한은 다음과 같이 조회할 수 있습니다.

```java
authentication.getAuthorities();
```

이 메서드는 `GrantedAuthority` 컬렉션을 반환합니다.

예를 들어 다음과 같은 권한이 존재할 수 있습니다.

```text
ROLE_USER

ROLE_ADMIN
```

이번 구현에서는 기존 구조에 맞춰 하나의 권한 문자열을 JWT에 포함합니다.

---

### 예제

#### 1. 기존 LoginFilter 구조 확인

먼저 기존 로그인 필터의 구조를 살펴보겠습니다.

```java
package com.example.springjwt.jwt;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.io.IOException;

public class LoginFilter
        extends UsernamePasswordAuthenticationFilter {

    private final AuthenticationManager authenticationManager;

    public LoginFilter(
            AuthenticationManager authenticationManager
    ) {
        this.authenticationManager = authenticationManager;
    }

    @Override
    public Authentication attemptAuthentication(
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        String username = obtainUsername(request);
        String password = obtainPassword(request);

        UsernamePasswordAuthenticationToken authToken =
                UsernamePasswordAuthenticationToken.unauthenticated(
                        username,
                        password
                );

        return authenticationManager.authenticate(authToken);
    }

    @Override
    protected void successfulAuthentication(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain,
            Authentication authentication
    ) throws IOException, ServletException {

        // 로그인 성공 처리
    }

    @Override
    protected void unsuccessfulAuthentication(
            HttpServletRequest request,
            HttpServletResponse response,
            org.springframework.security.core.AuthenticationException failed
    ) throws IOException, ServletException {

        response.setStatus(
                HttpServletResponse.SC_UNAUTHORIZED
        );
    }
}
```

이 구조에서 수정해야 할 부분은 `successfulAuthentication()`입니다.

기존에는 하나의 JWT만 발급했다면 이제 두 개의 JWT를 발급하도록 변경합니다.

또한 JWT 생성과 검증을 담당하는 `JWTUtil`을 추가로 주입해야 합니다.

---

### LoginFilter 수정

#### 1. JWTUtil 주입

먼저 `LoginFilter`에 JWTUtil을 주입합니다.

```java
private final AuthenticationManager authenticationManager;

private final JWTUtil jwtUtil;
```

생성자는 다음과 같이 변경합니다.

```java
public LoginFilter(
        AuthenticationManager authenticationManager,
        JWTUtil jwtUtil
) {

    this.authenticationManager = authenticationManager;
    this.jwtUtil = jwtUtil;
}
```

이렇게 하면 로그인 성공 이후 다음 메서드를 호출하여 JWT를 발급할 수 있습니다.

```java
jwtUtil.createJwt(...);
```

#### 2. 사용자 이름 조회

로그인 성공 메서드에서 사용자 이름을 가져옵니다.

```java
String username =
        authentication.getName();
```

예를 들어 `admin` 사용자로 로그인했다면 다음 값이 반환될 수 있습니다.

```text
admin
```

이 값은 JWT의 Payload에 포함할 사용자 식별 정보로 사용합니다.

#### 3. 사용자 권한 조회

이번 구현에서는 기존 구조와 같이 첫 번째 권한을 조회하겠습니다.

```java
Collection<? extends GrantedAuthority> authorities =
        authentication.getAuthorities();

Iterator<? extends GrantedAuthority> iterator =
        authorities.iterator();

GrantedAuthority authority =
        iterator.next();

String role =
        authority.getAuthority();
```

이 코드의 동작을 단계별로 살펴보겠습니다.

먼저 사용자에게 부여된 권한 컬렉션을 가져옵니다.

```java
authentication.getAuthorities();
```

이후 Iterator를 생성합니다.

```java
authorities.iterator();
```

다음으로 첫 번째 권한을 조회합니다.

```java
iterator.next();
```

마지막으로 권한 문자열을 추출합니다.

```java
authority.getAuthority();
```

예를 들어 다음과 같은 문자열을 얻을 수 있습니다.

```text
ROLE_ADMIN
```

다만 이 구현에는 두 가지 주의사항이 있습니다.

첫 번째는 권한 컬렉션이 비어 있다면 `iterator.next()`에서 예외가 발생한다는 점입니다.

두 번째는 사용자가 여러 권한을 가지고 있더라도 첫 번째 권한만 가져온다는 점입니다.

따라서 실무에서는 다음과 같이 처리할 수 있습니다.

```java
String role = authentication.getAuthorities()
        .stream()
        .map(GrantedAuthority::getAuthority)
        .findFirst()
        .orElseThrow(() ->
                new IllegalStateException(
                        "인증된 사용자에게 권한이 없습니다."
                )
        );
```

권한이 반드시 하나만 존재하는 시스템이라면 이러한 방식으로 처리할 수 있습니다.

하지만 여러 권한을 지원한다면 다음과 같은 리스트 형태로 관리하는 것이 더 적절할 수 있습니다.

```json
{
  "authorities": [
    "ROLE_USER",
    "ROLE_ADMIN"
  ]
}
```

이번 구현에서는 기존 구조를 유지하기 위해 단일 `role` 문자열을 사용하겠습니다.

---

### Access Token과 Refresh Token 생성

#### 1. Access Token 생성

사용자 이름과 권한을 가져왔다면 JWTUtil을 이용해 Access Token을 생성합니다.

```java
String access = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

매개변수의 의미는 다음과 같습니다.

| 순서 | 값 | 의미 |
|---|---|---|
| 첫 번째 | `"access"` | 토큰 종류 |
| 두 번째 | `username` | 사용자 식별자 |
| 세 번째 | `role` | 사용자 권한 |
| 네 번째 | `600_000L` | 만료 시간, 10분 |

이렇게 생성된 JWT는 일반적인 API 인증에 사용합니다.

#### 2. Refresh Token 생성

Refresh Token도 동일한 JWTUtil을 이용해 생성합니다.

```java
String refresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

매개변수는 다음과 같습니다.

| 순서 | 값 | 의미 |
|---|---|---|
| 첫 번째 | `"refresh"` | 토큰 종류 |
| 두 번째 | `username` | 사용자 식별자 |
| 세 번째 | `role` | 사용자 권한 |
| 네 번째 | `86_400_000L` | 만료 시간, 24시간 |

두 토큰의 생성 코드를 비교하면 다음과 같습니다.

```java
// Access Token: 10분
String access = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);

// Refresh Token: 24시간
String refresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

두 토큰은 사용자 정보가 같더라도 `category`와 만료 시간이 다릅니다.

따라서 용도에 맞는 토큰을 구분하여 사용할 수 있습니다.

---

### JWTUtil 수정

기존 JWTUtil에서는 다음과 같은 형태의 메서드를 사용했다고 가정하겠습니다.

```java
public String createJwt(
        String username,
        String role,
        Long expiredMs
) {

    // JWT 생성
}
```

이 메서드는 사용자 이름, 권한, 만료 시간을 전달받아 JWT를 생성합니다.

하지만 현재 구조에서는 Access Token과 Refresh Token을 구분해야 합니다.

따라서 다음 매개변수를 추가합니다.

```java
String category
```

최종 메서드 형태는 다음과 같습니다.

```java
public String createJwt(
        String category,
        String username,
        String role,
        Long expiredMs
)
```

#### 1. category 클레임 추가

JWT를 생성할 때 다음 코드를 사용합니다.

```java
.claim("category", category)
```

이 코드는 JWT의 Payload에 `category`라는 이름의 클레임을 추가합니다.

예를 들어 다음과 같습니다.

```json
{
  "category": "access"
}
```

Refresh Token이라면 다음과 같습니다.

```json
{
  "category": "refresh"
}
```

이 값은 JWT 검증 시 토큰의 사용 목적을 구분하기 위한 정보입니다.

#### 2. JWTUtil 전체 코드

다음 코드는 Spring Boot 3.x와 JJWT 0.12.x의 API를 기준으로 구성한 예제입니다.

```java
package com.example.springjwt.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;

import io.jsonwebtoken.security.Keys;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;

import java.nio.charset.StandardCharsets;
import java.util.Date;

@Component
public class JWTUtil {

    private final SecretKey secretKey;

    public JWTUtil(
            @Value("${spring.jwt.secret}") String secret
    ) {

        this.secretKey = Keys.hmacShaKeyFor(
                secret.getBytes(StandardCharsets.UTF_8)
        );
    }

    /**
     * JWT 생성
     */
    public String createJwt(
            String category,
            String username,
            String role,
            Long expiredMs
    ) {

        long now = System.currentTimeMillis();

        return Jwts.builder()
                .claim("category", category)
                .claim("username", username)
                .claim("role", role)
                .issuedAt(new Date(now))
                .expiration(new Date(now + expiredMs))
                .signWith(secretKey)
                .compact();
    }

    /**
     * JWT에서 사용자 이름 추출
     */
    public String getUsername(String token) {

        return parseClaims(token)
                .get("username", String.class);
    }

    /**
     * JWT에서 사용자 권한 추출
     */
    public String getRole(String token) {

        return parseClaims(token)
                .get("role", String.class);
    }

    /**
     * JWT에서 토큰 종류 추출
     */
    public String getCategory(String token) {

        return parseClaims(token)
                .get("category", String.class);
    }

    /**
     * 서명 및 만료 시간 등을 검증하고 Claims 반환
     */
    public Claims parseClaims(String token) {

        return Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
```

여기서는 JWT 생성과 검증 기능을 함께 제공합니다.

기존 구현에서 변경된 핵심은 다음과 같습니다.

```java
.claim("category", category)
```

그리고 다음 메서드가 추가되었습니다.

```java
public String getCategory(String token)
```

#### 3. SecretKey 생성

다음 코드를 살펴보겠습니다.

```java
this.secretKey = Keys.hmacShaKeyFor(
        secret.getBytes(StandardCharsets.UTF_8)
);
```

이 코드는 설정으로 전달받은 비밀키 문자열을 HMAC 서명에 사용할 `SecretKey`로 변환합니다.

JWT를 생성할 때 다음 코드에서 사용합니다.

```java
.signWith(secretKey)
```

JWT를 검증할 때는 다음 코드에서 사용합니다.

```java
.verifyWith(secretKey)
```

따라서 JWT를 발급하는 서버와 검증하는 서버는 해당 서명 방식을 검증할 수 있는 올바른 키를 가지고 있어야 합니다.

HMAC SHA-256을 사용하는 경우에는 최소 256비트 이상의 충분히 안전한 키가 필요합니다.

운영 환경에서는 키를 소스 코드에 하드코딩하지 않고 환경 변수나 Secret Manager 등으로 관리하는 것이 좋습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```properties
spring.jwt.secret=${JWT_SECRET}
```

`JWT_SECRET`에는 충분한 길이와 무작위성을 가진 비밀키를 설정해야 합니다.

#### 4. createJwt()의 내부 동작

다음 코드를 다시 살펴보겠습니다.

```java
return Jwts.builder()
        .claim("category", category)
        .claim("username", username)
        .claim("role", role)
        .issuedAt(new Date(now))
        .expiration(new Date(now + expiredMs))
        .signWith(secretKey)
        .compact();
```

각 메서드는 다음과 같은 역할을 수행합니다.

| 메서드 | 역할 |
|---|---|
| `claim()` | 사용자 정의 클레임 추가 |
| `issuedAt()` | 토큰 발급 시각 설정 |
| `expiration()` | 토큰 만료 시각 설정 |
| `signWith()` | 비밀키를 이용한 서명 |
| `compact()` | 최종 JWT 문자열 생성 |

여기서 주목할 부분은 `expiration()`입니다.

```java
.expiration(
        new Date(now + expiredMs)
)
```

현재 시각에 유효기간을 더하여 토큰 만료 시간을 계산합니다.

Access Token을 생성할 때 `600_000L`을 전달했다면 현재 시각에서 10분 뒤로 만료 시간이 설정됩니다.

Refresh Token을 생성할 때 `86_400_000L`을 전달했다면 24시간 뒤로 설정됩니다.

#### 5. getCategory()의 동작

이제 새롭게 추가한 메서드를 살펴보겠습니다.

```java
public String getCategory(String token) {

    return parseClaims(token)
            .get("category", String.class);
}
```

이 메서드는 JWT를 파싱한 뒤 Payload에서 `category` 값을 가져옵니다.

예를 들어 다음과 같은 JWT를 전달했다고 가정하겠습니다.

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

그렇다면 반환값은 다음과 같습니다.

```text
access
```

Refresh Token이라면 다음과 같습니다.

```text
refresh
```

중요한 점은 `parseClaims()`에서 서명을 검증한다는 것입니다.

JWT의 Payload는 Base64URL로 인코딩되어 있을 뿐 암호화되어 있지 않습니다.

따라서 단순히 Payload를 디코딩해서 `category`를 읽는 것만으로 토큰을 신뢰해서는 안 됩니다.

먼저 서명과 토큰의 유효성을 검증해야 합니다.

#### 6. JJWT 버전에 따른 차이

JJWT 버전에 따라 JWT 파싱 API가 다를 수 있습니다.

기존 코드에서는 다음과 같은 메서드를 사용한 사례가 있습니다.

```java
parseClaimsJws(token)
```

또는 다음과 같은 방식이 사용되었습니다.

```java
getBody()
```

하지만 JJWT 0.12.x부터는 다음 형태를 사용할 수 있습니다.

```java
Jwts.parser()
        .verifyWith(secretKey)
        .build()
        .parseSignedClaims(token)
        .getPayload();
```

`parseSignedClaims()`는 서명된 JWT의 Claims를 파싱하는 메서드입니다.

`getPayload()`는 파싱된 Claims에 접근할 수 있도록 합니다.

따라서 실제 프로젝트에서는 사용 중인 JJWT 버전에 맞는 API를 사용해야 합니다.

---

### LoginFilter에서 HTTP 응답 설정

Access Token과 Refresh Token을 생성했다면 이제 클라이언트에 전달해야 합니다.

이번 구현에서는 두 토큰을 서로 다른 위치에 전달합니다.

```text
Access Token
      |
      v
HTTP Response Header
```

```text
Refresh Token
      |
      v
HTTP Response Cookie
```

이렇게 구분하는 이유는 두 토큰의 사용 목적이 다르기 때문입니다.

Access Token은 프론트엔드에서 일반적인 API 요청에 사용합니다.

Refresh Token은 브라우저 쿠키에 저장하고 토큰 재발급 요청에 사용합니다.

#### 1. Access Token을 응답 헤더에 설정

Access Token은 다음 코드로 응답 헤더에 설정합니다.

```java
response.setHeader(
        "access",
        access
);
```

이 코드는 HTTP 응답에 다음과 같은 헤더를 추가합니다.

```http
access: <ACCESS_TOKEN>
```

여기서 `access`는 서비스에서 정의한 사용자 정의 HTTP 응답 헤더입니다.

표준 `Authorization` 요청 헤더와는 다릅니다.

즉, 다음 두 헤더는 목적이 다릅니다.

**로그인 성공 응답**

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN>
```

**이후 인증 API 요청**

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <ACCESS_TOKEN>
```

로그인 응답의 `access` 헤더에서 토큰을 읽은 뒤 이후 API 요청의 `Authorization` 헤더에 포함하는 구조입니다.

#### 2. Refresh Token을 쿠키에 설정

Refresh Token은 다음과 같이 쿠키에 저장하도록 응답합니다.

```java
response.addCookie(
        createCookie("refresh", refresh)
);
```

`createCookie()`는 쿠키 객체를 생성하는 사용자 정의 메서드입니다.

첫 번째 인자는 쿠키의 이름입니다.

```java
"refresh"
```

두 번째 인자는 쿠키의 값입니다.

```java
refresh
```

즉, 다음과 같은 쿠키를 생성하는 것입니다.

```text
Cookie Name  : refresh

Cookie Value : <REFRESH_TOKEN>
```

서버가 HTTP 응답에 `Set-Cookie`를 포함하면 브라우저는 쿠키 정책에 따라 해당 쿠키를 저장할 수 있습니다.

#### 3. HTTP 200 응답 설정

마지막으로 로그인 성공 상태 코드를 설정합니다.

```java
response.setStatus(
        HttpServletResponse.SC_OK
);
```

`SC_OK`는 HTTP 200 상태 코드를 의미합니다.

따라서 로그인에 성공하면 최종적으로 다음과 같은 응답이 생성됩니다.

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN>
Set-Cookie: refresh=<REFRESH_TOKEN>; HttpOnly; Path=/
```

실제 응답에서는 쿠키의 만료 시간과 기타 속성이 추가될 수 있습니다.

---

### 쿠키 생성 메서드 구현

Refresh Token을 발급하려면 먼저 쿠키를 생성할 수 있어야 합니다.

이를 위해 다음 메서드를 구현하겠습니다.

```java
private Cookie createCookie(
        String key,
        String value
) {

    Cookie cookie = new Cookie(key, value);

    cookie.setMaxAge(24 * 60 * 60);

    // HTTPS 환경에서 활성화
    // cookie.setSecure(true);

    cookie.setPath("/");

    cookie.setHttpOnly(true);

    return cookie;
}
```

#### 1. new Cookie()

```java
Cookie cookie = new Cookie(
        key,
        value
);
```

이 코드는 새로운 HTTP 쿠키를 생성합니다.

예를 들어 다음과 같이 호출한다고 가정하겠습니다.

```java
createCookie(
        "refresh",
        refreshToken
);
```

쿠키 이름은 `refresh`가 됩니다.

쿠키 값은 Refresh Token 문자열이 됩니다.

#### 2. setMaxAge()

```java
cookie.setMaxAge(24 * 60 * 60);
```

`setMaxAge()`는 쿠키의 유효기간을 초 단위로 설정합니다.

계산해 보면 다음과 같습니다.

```text
24시간 × 60분 × 60초

= 86,400초
```

따라서 쿠키의 유효기간은 24시간입니다.

여기서 중요한 점이 있습니다.

**JWT의 만료 시간과 쿠키의 만료 시간은 별개입니다.**

JWT의 만료 시간은 JWT Payload의 `exp` 클레임으로 관리합니다.

쿠키의 만료 시간은 브라우저가 쿠키를 얼마나 오래 저장할지 결정합니다.

따라서 두 값을 일치시키는 것이 일반적으로 관리하기 편리합니다.

하지만 두 값이 일치하더라도 브라우저 쿠키의 삭제 여부와 JWT의 암호학적 유효성은 서로 다른 문제입니다.

#### 3. setSecure()

```java
cookie.setSecure(true);
```

`Secure` 속성은 쿠키를 보안 연결에서만 전송하도록 제한하는 역할을 합니다.

운영 환경에서는 HTTPS를 사용하고 `Secure` 속성을 설정하는 것이 중요합니다.

다만 로컬 개발 환경에서 HTTP를 사용하는 경우에는 브라우저와 호스트 환경에 따라 쿠키 동작을 확인해야 합니다.

#### 4. setPath()

```java
cookie.setPath("/");
```

`Path`는 해당 쿠키가 어떤 경로의 요청에 포함될 수 있는지 제한합니다.

`/`로 설정하면 해당 호스트의 여러 경로에서 쿠키가 전송될 수 있습니다.

반면 다음과 같이 설정할 수도 있습니다.

```java
cookie.setPath("/api/auth");
```

이 경우 Refresh Token 쿠키가 인증 관련 경로에서만 전송되도록 범위를 좁힐 수 있습니다.

Refresh Token을 일반적인 API 요청에 전송할 필요가 없다면 쿠키의 Path를 제한하는 방식이 유용할 수 있습니다.

#### 5. setHttpOnly()

```java
cookie.setHttpOnly(true);
```

`HttpOnly`는 JavaScript에서 쿠키 값에 직접 접근하지 못하도록 제한합니다.

예를 들어 브라우저에서 다음 코드를 실행하더라도,

```javascript
console.log(document.cookie);
```

`HttpOnly` 쿠키의 값은 반환되지 않습니다.

Refresh Token은 새로운 Access Token을 발급받는 데 사용되므로 특히 신중하게 관리해야 합니다.

다만 `HttpOnly`를 적용했다고 해서 XSS 공격 자체가 사라지는 것은 아닙니다.

악성 JavaScript가 사용자의 브라우저에서 인증된 요청을 실행하는 위험은 별도로 고려해야 합니다.

---

### 개선된 쿠키 생성 방식: ResponseCookie

앞서 살펴본 Servlet `Cookie`는 기존 구현을 이해하기 위한 방식입니다.

실무에서는 Spring Framework의 `ResponseCookie`를 이용하여 쿠키 속성을 보다 명시적으로 구성할 수도 있습니다.

예를 들어 다음과 같습니다.

```java
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;

import java.time.Duration;
```

```java
ResponseCookie refreshCookie =
        ResponseCookie.from("refresh", refresh)
                .httpOnly(true)
                .secure(true)
                .sameSite("Lax")
                .path("/api/auth")
                .maxAge(Duration.ofHours(24))
                .build();

response.addHeader(
        HttpHeaders.SET_COOKIE,
        refreshCookie.toString()
);
```

위 코드는 HTTPS 환경을 가정한 예제입니다.

여기서는 다음과 같은 쿠키 속성을 설정합니다.

| 속성 | 설정 | 설명 |
|---|---|---|
| Name | refresh | Refresh Token 쿠키 이름 |
| HttpOnly | true | JavaScript의 직접적인 값 접근 제한 |
| Secure | true | 보안 연결에서 전송 |
| SameSite | Lax | 교차 사이트 쿠키 전송 제한 |
| Path | /api/auth | 인증 관련 경로에서 사용 |
| Max-Age | 24시간 | 쿠키 유효기간 |

`SameSite=Lax`가 모든 인증 구조에서 적합한 것은 아닙니다.

프론트엔드와 백엔드가 서로 다른 사이트에 있다면 쿠키 전송 요구사항이 달라질 수 있습니다.

이 경우 `SameSite=None; Secure`가 필요할 수도 있지만, 브라우저의 제3자 쿠키 제한 정책까지 고려해야 합니다.

따라서 실제 서비스에서는 프론트엔드와 백엔드의 배포 도메인을 기준으로 쿠키 정책을 결정해야 합니다.

---

### LoginFilter 전체 코드

이제 지금까지 작성한 기능을 하나의 클래스로 결합하겠습니다.

다음 코드는 기존 `UsernamePasswordAuthenticationFilter` 기반 로그인 구조에서 Access Token과 Refresh Token을 동시에 발급하는 구현입니다.

```java
package com.example.springjwt.jwt;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.GrantedAuthority;

import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.io.IOException;

import java.util.Collection;
import java.util.Iterator;

public class LoginFilter
        extends UsernamePasswordAuthenticationFilter {

    private final AuthenticationManager authenticationManager;

    private final JWTUtil jwtUtil;

    public LoginFilter(
            AuthenticationManager authenticationManager,
            JWTUtil jwtUtil
    ) {

        this.authenticationManager = authenticationManager;
        this.jwtUtil = jwtUtil;
    }

    /**
     * 로그인 인증 시도
     */
    @Override
    public Authentication attemptAuthentication(
            HttpServletRequest request,
            HttpServletResponse response
    ) throws AuthenticationException {

        // 사용자 이름 및 비밀번호 추출
        String username = obtainUsername(request);
        String password = obtainPassword(request);

        // 인증 전 Authentication 객체 생성
        UsernamePasswordAuthenticationToken authToken =
                UsernamePasswordAuthenticationToken.unauthenticated(
                        username,
                        password
                );

        // AuthenticationManager에 인증 요청
        return authenticationManager.authenticate(
                authToken
        );
    }

    /**
     * 로그인 성공
     */
    @Override
    protected void successfulAuthentication(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain,
            Authentication authentication
    ) throws IOException, ServletException {

        // 1. 사용자 이름 조회
        String username =
                authentication.getName();

        // 2. 사용자 권한 조회
        Collection<? extends GrantedAuthority> authorities =
                authentication.getAuthorities();

        Iterator<? extends GrantedAuthority> iterator =
                authorities.iterator();

        if (!iterator.hasNext()) {

            response.sendError(
                    HttpServletResponse.SC_FORBIDDEN,
                    "사용자 권한이 존재하지 않습니다."
            );

            return;
        }

        GrantedAuthority authority =
                iterator.next();

        String role =
                authority.getAuthority();

        // 3. Access Token 생성: 10분
        String access =
                jwtUtil.createJwt(
                        "access",
                        username,
                        role,
                        600_000L
                );

        // 4. Refresh Token 생성: 24시간
        String refresh =
                jwtUtil.createJwt(
                        "refresh",
                        username,
                        role,
                        86_400_000L
                );

        // 5. Access Token을 응답 헤더에 설정
        response.setHeader(
                "access",
                access
        );

        // 6. Refresh Token을 쿠키에 설정
        response.addCookie(
                createCookie("refresh", refresh)
        );

        // 7. 인증 관련 응답 캐시 방지
        response.setHeader(
                "Cache-Control",
                "no-store"
        );

        // 8. 로그인 성공 응답
        response.setStatus(
                HttpServletResponse.SC_OK
        );
    }

    /**
     * 로그인 실패
     */
    @Override
    protected void unsuccessfulAuthentication(
            HttpServletRequest request,
            HttpServletResponse response,
            AuthenticationException failed
    ) throws IOException, ServletException {

        response.setStatus(
                HttpServletResponse.SC_UNAUTHORIZED
        );
    }

    /**
     * 쿠키 생성
     */
    private Cookie createCookie(
            String key,
            String value
    ) {

        Cookie cookie =
                new Cookie(key, value);

        // 쿠키 유효기간: 24시간
        cookie.setMaxAge(
                24 * 60 * 60
        );

        // 운영 HTTPS 환경에서는 활성화
        // cookie.setSecure(true);

        // 쿠키 적용 경로
        cookie.setPath("/");

        // JavaScript 접근 제한
        cookie.setHttpOnly(true);

        return cookie;
    }
}
```

위 코드는 로컬 테스트에서 확인하기 쉬운 기존 쿠키 생성 방식을 유지한 예제입니다.

운영 환경에서는 앞서 설명한 HTTPS, `Secure`, `SameSite`, Refresh Token 쿠키의 Path 범위를 반영해야 합니다.

또한 로그인 요청에 대한 CSRF 정책은 기존 Spring Security 설정에 맞게 별도로 관리해야 합니다.

---

### LoginFilter와 JWTUtil의 연결 구조

지금까지 작성한 두 클래스의 관계를 살펴보겠습니다.

```mermaid
classDiagram
    class LoginFilter {
        -AuthenticationManager authenticationManager
        -JWTUtil jwtUtil
        +attemptAuthentication()
        #successfulAuthentication()
        #unsuccessfulAuthentication()
        -createCookie()
    }

    class JWTUtil {
        -SecretKey secretKey
        +createJwt()
        +getUsername()
        +getRole()
        +getCategory()
        +parseClaims()
    }

    class AuthenticationManager {
        +authenticate()
    }

    LoginFilter --> AuthenticationManager
    LoginFilter --> JWTUtil
```

로그인 인증은 AuthenticationManager가 수행합니다.

JWT 생성은 JWTUtil이 수행합니다.

HTTP 응답 헤더와 쿠키를 설정하는 작업은 LoginFilter가 수행합니다.

이렇게 역할이 구분되어 있습니다.

#### 1. 로그인 인증과 토큰 발급은 서로 다른 책임이다

`attemptAuthentication()`은 사용자가 전달한 인증 정보가 올바른지 확인하는 역할을 합니다.

```java
return authenticationManager.authenticate(
        authToken
);
```

반면 `successfulAuthentication()`은 인증에 성공한 이후의 작업을 수행합니다.

```java
String access = jwtUtil.createJwt(...);

String refresh = jwtUtil.createJwt(...);
```

즉, 토큰 생성이 사용자 인증을 대신하는 것은 아닙니다.

사용자 인증에 성공한 다음 토큰을 발급하는 것입니다.

#### 2. AuthenticationManager와 JWTUtil은 서로 독립적인 역할을 가진다

AuthenticationManager는 사용자 인증을 담당합니다.

JWTUtil은 JWT 생성과 검증을 담당합니다.

이러한 책임 분리는 인증 방식이 확장될 때도 유용합니다.

예를 들어 추후 이메일 로그인 외에 다른 로그인 방식을 추가하더라도 JWTUtil의 토큰 생성 기능을 재사용할 수 있습니다.

---

### SecurityConfig에서 LoginFilter 등록

`LoginFilter`를 실제 로그인 요청에 사용하려면 Spring Security의 필터 체인에 등록해야 합니다.

기존에 사용자 정의 LoginFilter를 사용하고 있었다면 해당 필터의 생성자에 `JWTUtil`을 추가하면 됩니다.

예를 들어 다음과 같습니다.

```java
LoginFilter loginFilter = new LoginFilter(
        authenticationManager,
        jwtUtil
);

loginFilter.setFilterProcessesUrl("/login");

http.addFilterAt(
        loginFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

여기서 `authenticationManager`는 기존 SecurityConfig에서 사용하던 AuthenticationManager입니다.

이 설정은 `/login` 요청을 사용자 정의 LoginFilter가 처리하도록 구성합니다.

다만 Spring Security의 기본 Form Login 필터와 사용자 정의 LoginFilter를 중복 등록하지 않도록 주의해야 합니다.

또한 JWTFilter가 로그인 요청을 먼저 차단하지 않도록 필터의 실행 위치와 제외 경로를 확인해야 합니다.

---

### Access Token과 Refresh Token의 검증 방식

두 토큰을 발급하는 기능까지 구현했지만 아직 중요한 작업이 남아 있습니다.

바로 토큰의 사용 목적을 검증하는 것입니다.

이번에 추가한 `category`는 이러한 검증을 위한 정보입니다.

#### 1. Access Token 검증

일반적인 API 요청에서 JWTFilter는 Access Token을 검증해야 합니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <ACCESS_TOKEN>
```

검증 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["API 요청"] --> B["JWTFilter"]

    B --> C["JWT 추출"]

    C --> D["서명 및 만료 시간 검증"]

    D --> E["category 조회"]

    E --> F{"category == access?"}

    F -->|Yes| G["Authentication 생성"]

    F -->|No| H["401 Unauthorized"]

    G --> I["SecurityContext 등록"]

    I --> J["API 처리"]
```

JWTFilter에서는 다음과 같은 검증을 추가할 수 있습니다.

```java
String category =
        jwtUtil.getCategory(token);

if (!"access".equals(category)) {

    response.sendError(
            HttpServletResponse.SC_UNAUTHORIZED,
            "Access Token이 아닙니다."
    );

    return;
}
```

여기서 중요한 점은 `getCategory()`가 서명과 만료 시간 검증을 포함한 JWT 파싱을 수행한다는 것입니다.

토큰 종류만 확인하고 서명 검증을 생략해서는 안 됩니다.

#### 2. Refresh Token 검증

반면 Refresh Token은 일반적인 API 인증에 사용하지 않습니다.

Refresh Token은 토큰 재발급 API에서 사용합니다.

예를 들어 다음과 같습니다.

```http
POST /api/auth/reissue HTTP/1.1
Cookie: refresh=<REFRESH_TOKEN>
```

서버는 다음 조건을 확인해야 합니다.

```text
Refresh Token 존재
       |
       v
JWT 서명 정상
       |
       v
JWT 만료되지 않음
       |
       v
category == refresh
       |
       v
서버 측 사용 상태 검증
       |
       v
새 Access Token 발급
```

이번 구현에서 `category`를 추가하는 이유는 이러한 구분이 가능하도록 만들기 위해서입니다.

다만 Refresh Token의 서버 측 상태 확인이나 토큰 재발급 API 자체는 이번 구현 범위에 포함되지 않습니다.

---

### 구조

#### 1. 로그인 요청부터 다중 토큰 발급까지

전체 실행 흐름을 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant L as LoginFilter
    participant A as AuthenticationManager
    participant U as JWTUtil
    participant B as Browser

    C->>L: POST /login

    L->>L: username/password 추출

    L->>A: authenticate()

    A->>A: 사용자 인증

    A-->>L: Authentication

    L->>L: successfulAuthentication()

    L->>L: username 및 role 조회

    L->>U: createJwt(access, username, role, 10분)

    U-->>L: Access Token

    L->>U: createJwt(refresh, username, role, 24시간)

    U-->>L: Refresh Token

    L->>L: response.setHeader(access)

    L->>L: response.addCookie(refresh)

    L-->>B: 200 OK + Access Header + Refresh Cookie
```

이 과정에서 중요한 점은 Access Token과 Refresh Token이 하나의 로그인 성공 처리에서 생성된다는 사실입니다.

사용자는 한 번 로그인하지만 서버는 서로 다른 역할을 가진 두 토큰을 발급합니다.

#### 2. HTTP 응답 구조

로그인에 성공하면 다음과 같은 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
access: eyJhbGciOiJIUzI1NiJ9...
Set-Cookie: refresh=eyJhbGciOiJIUzI1NiJ9...; Max-Age=86400; Path=/; HttpOnly
Cache-Control: no-store
```

여기서 `eyJ...`는 JWT 문자열의 형태를 보여주기 위한 예시입니다.

응답 구조를 정리하면 다음과 같습니다.

```text
HTTP Response
    |
    +-- Status
    |      |
    |      +-- 200 OK
    |
    +-- Headers
    |      |
    |      +-- access: <ACCESS_TOKEN>
    |      |
    |      +-- Cache-Control: no-store
    |
    +-- Set-Cookie
           |
           +-- refresh=<REFRESH_TOKEN>
           |
           +-- HttpOnly
           |
           +-- Path=/
           |
           +-- Max-Age=86400
```

이렇게 HTTP 헤더와 쿠키를 구분하여 토큰을 전달할 수 있습니다.

---

### Postman으로 다중 토큰 발급 확인

#### 1. Spring Boot 실행

먼저 Spring Boot 애플리케이션을 실행합니다.

서버가 정상적으로 실행되었다면 다음 로그인 엔드포인트에 요청을 보낼 수 있습니다.

```text
POST http://localhost:8080/login
```

#### 2. 로그인 요청

Postman에서 HTTP 메서드를 `POST`로 설정합니다.

요청 주소는 다음과 같습니다.

```http
POST http://localhost:8080/login
```

Body는 `x-www-form-urlencoded`를 선택합니다.

다음과 같이 로그인 정보를 전달합니다.

| Key | Value |
|---|---|
| username | 등록된 사용자 이름 |
| password | 사용자 비밀번호 |

`UsernamePasswordAuthenticationFilter`는 기본적으로 `username`과 `password`라는 이름의 파라미터를 사용합니다.

따라서 별도로 변경하지 않았다면 위 이름을 사용해야 합니다.

Spring Security에서 CSRF 보호가 활성화되어 있다면 유효한 CSRF Token도 함께 전달해야 합니다.

#### 3. 로그인 성공 응답 확인

로그인에 성공하면 HTTP 200 응답을 확인할 수 있습니다.

```http
HTTP/1.1 200 OK
```

이후 응답 헤더에서 다음 값을 확인합니다.

```http
access: <ACCESS_TOKEN>
```

Access Token이 정상적으로 생성되었다면 해당 헤더에 JWT 문자열이 포함됩니다.

#### 4. Refresh Token 쿠키 확인

Postman의 Cookies 영역에서 `refresh` 쿠키를 확인합니다.

```text
refresh
```

해당 쿠키에는 Refresh Token 문자열이 포함되어 있어야 합니다.

또한 `Max-Age`, `HttpOnly`, `Path` 등의 속성이 설정되었는지 확인합니다.

#### 5. JWT Payload 확인

발급한 Access Token과 Refresh Token을 각각 파싱하면 `category`가 서로 다르게 설정되어 있어야 합니다.

**Access Token**

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

**Refresh Token**

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

여기서 확인해야 할 항목은 다음과 같습니다.

| 검증 항목 | Access Token | Refresh Token |
|---|---|---|
| category | access | refresh |
| username | 정상 사용자 이름 | 정상 사용자 이름 |
| role | 정상 권한 | 정상 권한 |
| exp | 발급 후 10분 | 발급 후 24시간 |
| JWT 서명 | 정상 | 정상 |

토큰을 디코딩해서 Payload를 확인하는 것과 서명이 정상인지 검증하는 것은 다른 작업입니다.

따라서 단순히 Payload가 정상적으로 보인다는 사실만으로 해당 토큰을 신뢰해서는 안 됩니다.

---

### 브라우저에서 Access Token을 읽을 때의 주의사항

이번 구현은 Access Token을 사용자 정의 응답 헤더에 넣습니다.

```java
response.setHeader(
        "access",
        access
);
```

Postman에서는 이 헤더를 바로 확인할 수 있습니다.

하지만 브라우저에서 React와 Spring Boot가 서로 다른 Origin으로 실행된다면 추가 설정이 필요할 수 있습니다.

#### 1. Access-Control-Expose-Headers

예를 들어 다음과 같은 환경이라고 가정하겠습니다.

```text
React

http://localhost:3000
```

```text
Spring Boot

http://localhost:8080
```

두 환경은 포트가 다르므로 서로 다른 Origin입니다.

React에서 로그인 요청을 보내고 응답의 `access` 헤더를 읽으려면 서버가 해당 헤더를 JavaScript에 노출하도록 설정해야 합니다.

Spring Security의 CORS 설정에서는 다음과 같이 구성할 수 있습니다.

```java
CorsConfiguration configuration =
        new CorsConfiguration();

configuration.setAllowedOrigins(
        List.of("http://localhost:3000")
);

configuration.setAllowedMethods(
        List.of(
                "GET",
                "POST",
                "PUT",
                "DELETE",
                "OPTIONS"
        )
);

configuration.setAllowedHeaders(
        List.of("*")
);

configuration.setAllowCredentials(true);

configuration.setExposedHeaders(
        List.of("access")
);
```

여기서 중요한 설정은 다음과 같습니다.

```java
configuration.setExposedHeaders(
        List.of("access")
);
```

이렇게 설정하면 적절한 CORS 응답에 다음 헤더가 포함될 수 있습니다.

```http
Access-Control-Expose-Headers: access
```

그러면 React에서 다음과 같이 Access Token을 읽을 수 있습니다.

```javascript
const accessToken =
    response.headers.get("access");
```

단, 응답 헤더를 노출했다고 해서 Refresh Token 쿠키까지 JavaScript에서 읽을 수 있는 것은 아닙니다.

`Set-Cookie`는 브라우저 JavaScript에 직접 노출되지 않는 응답 헤더입니다.

또한 `HttpOnly`로 설정한 Refresh Token 쿠키 역시 `document.cookie`를 통해 조회할 수 없습니다.

#### 2. credentials 설정

쿠키가 포함되는 교차 Origin 요청에서는 다음 설정도 중요합니다.

```javascript
credentials: "include"
```

예를 들어 다음과 같습니다.

```javascript
const response = await fetch(
    "http://localhost:8080/login",
    {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type":
                "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
            username: username,
            password: password
        })
    }
);
```

이 코드는 폼 데이터를 이용한 로그인 요청 예제입니다.

실제 서비스에서는 CSRF 보호 정책과 함께 사용해야 합니다.

또한 브라우저가 Refresh Token 쿠키를 저장하고 전송하려면 쿠키의 `SameSite`, `Secure`, `Domain`, `Path` 설정도 요청 환경에 맞아야 합니다.

---

### 실무에서의 활용

#### 1. Access Token과 Refresh Token의 만료 시간을 설정으로 분리한다

이번 예제에서는 다음 값을 직접 작성했습니다.

```java
600_000L
```

```java
86_400_000L
```

하지만 운영 환경에서는 토큰 만료 시간을 설정 파일로 관리하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```yaml
app:
  jwt:
    access-token-expiration: 10m
    refresh-token-expiration: 24h
```

Spring Boot의 `Duration` 타입을 사용하면 이러한 값을 시간 단위로 관리할 수 있습니다.

만료 정책이 변경되더라도 비즈니스 로직을 수정할 필요가 줄어듭니다.

#### 2. 토큰 종류를 문자열 상수로 관리한다

현재 구현에서는 다음과 같은 문자열을 사용합니다.

```java
"access"
```

```java
"refresh"
```

하지만 여러 클래스에서 동일한 문자열을 직접 작성하면 오타나 변경 누락이 발생할 수 있습니다.

따라서 상수로 관리할 수 있습니다.

```java
public final class TokenCategory {

    private TokenCategory() {
    }

    public static final String ACCESS = "access";

    public static final String REFRESH = "refresh";
}
```

이후 다음과 같이 사용할 수 있습니다.

```java
jwtUtil.createJwt(
        TokenCategory.ACCESS,
        username,
        role,
        600_000L
);
```

토큰 종류를 한곳에서 관리할 수 있다는 장점이 있습니다.

#### 3. Refresh Token을 JWT로 만들어야 하는 것은 아니다

이번에는 Access Token과 Refresh Token을 모두 JWT로 생성했습니다.

하지만 Refresh Token은 반드시 JWT 형식이어야 하는 것은 아닙니다.

Refresh Token을 충분히 긴 무작위 문자열인 Opaque Token으로 생성할 수도 있습니다.

예를 들어 다음과 같습니다.

```text
Refresh Token

랜덤 문자열
```

이 경우 서버는 저장소에서 토큰의 상태를 조회하여 유효성을 판단합니다.

JWT 방식과 Opaque Token 방식은 다음과 같은 차이가 있습니다.

| 구분 | JWT Refresh Token | Opaque Refresh Token |
|---|---|---|
| 토큰 형식 | 서명된 구조화 토큰 | 의미 없는 랜덤 문자열 |
| 자체 클레임 | 포함 가능 | 일반적으로 없음 |
| 서버 측 상태 관리 | 필요에 따라 도입 | 일반적으로 필요 |
| 강제 폐기 | 별도 상태 관리 필요 | 저장소 상태로 제어 가능 |
| 운영 복잡도 | 검증 및 상태 관리 정책 필요 | 저장소 의존성 관리 필요 |

Refresh Token의 역할은 새로운 Access Token을 발급받을 수 있도록 하는 것입니다.

따라서 내부 정보를 담아야 할 특별한 이유가 없다면 Opaque Token 방식도 고려할 수 있습니다.

#### 4. Refresh Token에는 최소한의 정보만 포함한다

이번 예제에서는 Refresh Token에도 사용자 이름과 권한을 포함했습니다.

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

하지만 Refresh Token은 일반적인 API 인가에 사용하지 않습니다.

따라서 사용자 권한을 포함할 필요가 없을 수도 있습니다.

실무에서는 다음과 같은 최소한의 정보만 포함하는 방식도 고려할 수 있습니다.

```json
{
  "sub": "user-10001",
  "category": "refresh",
  "jti": "refresh-token-id"
}
```

이렇게 하면 Refresh Token의 책임을 보다 명확하게 분리할 수 있습니다.

#### 5. JWT의 category만으로 보안을 완성할 수는 없다

`category`는 토큰의 용도를 구분하기 위한 값입니다.

하지만 이 값만 확인해서는 충분하지 않습니다.

JWT를 검증할 때는 다음과 같은 항목을 함께 확인해야 합니다.

```text
서명 알고리즘

서명 유효성

만료 시간

발급자

수신 대상

토큰 종류

사용자 상태
```

예를 들어 JWT의 `category`가 `access`라고 되어 있더라도 서명이 유효하지 않다면 인증을 허용해서는 안 됩니다.

따라서 `category`는 전체 JWT 검증 정책의 한 요소로 이해해야 합니다.

#### 6. Refresh Token 쿠키는 일반 API 요청에 보내지 않도록 고려한다

이번 구현에서는 쿠키의 Path를 `/`로 설정했습니다.

```java
cookie.setPath("/");
```

이 경우 쿠키의 다른 속성이 허용한다면 해당 호스트의 일반 API 요청에도 Refresh Token이 포함될 수 있습니다.

하지만 Refresh Token은 토큰 재발급에만 필요합니다.

따라서 다음과 같이 범위를 제한할 수 있습니다.

```java
cookie.setPath("/api/auth");
```

이렇게 하면 브라우저가 Refresh Token을 불필요한 경로에 전송하는 상황을 줄일 수 있습니다.

단, 실제 재발급 API의 경로와 일치하도록 설정해야 합니다.

#### 7. 로그인 성공 응답에 민감한 토큰을 포함한다면 캐시를 제한한다

로그인 성공 응답에는 Access Token이 포함됩니다.

따라서 응답을 공유 캐시 등에 저장하지 않도록 정책을 설정할 수 있습니다.

예를 들어 다음과 같습니다.

```java
response.setHeader(
        "Cache-Control",
        "no-store"
);
```

이 헤더는 인증 토큰이 포함된 응답을 캐시에 저장하지 않도록 지시합니다.

#### 8. Access Token을 localStorage에 저장하는 방식을 기본값으로 가정하지 않는다

이번 구조에서는 Access Token을 응답 헤더에 포함합니다.

따라서 프론트엔드가 해당 값을 읽어 저장할 수 있습니다.

하지만 Access Token을 반드시 localStorage에 저장해야 하는 것은 아닙니다.

localStorage에 저장한 토큰은 해당 Origin의 JavaScript에서 접근할 수 있으므로 XSS에 의한 탈취 위험이 있습니다.

대안으로는 JavaScript 메모리 저장이나 BFF 구조 등을 고려할 수 있습니다.

현재 구현에서 중요한 것은 **응답 헤더를 통해 Access Token을 전달하는 것과, 프론트엔드가 이를 어디에 보관할 것인지는 별개의 설계 문제**라는 점입니다.

#### 9. Refresh Token 쿠키에는 HttpOnly와 Secure를 함께 고려한다

Refresh Token은 새로운 Access Token을 발급하는 데 사용됩니다.

따라서 일반적인 Access Token보다 긴 유효기간을 가지는 경우가 많습니다.

이러한 토큰은 저장소 노출 위험을 줄이는 것이 중요합니다.

브라우저 환경에서는 `HttpOnly`, `Secure`, 적절한 `SameSite` 정책을 함께 고려해야 합니다.

또한 쿠키 기반 재발급 API에서는 CSRF 방어도 필요합니다.

#### 10. Refresh Token의 서버 측 상태 관리가 필요할 수 있다

이번에는 Refresh Token을 생성하여 브라우저에 전달하기만 했습니다.

하지만 실제 서비스에서는 로그아웃과 토큰 재사용 탐지 등을 구현해야 할 수 있습니다.

이러한 기능을 위해 Redis나 RDB에 Refresh Token의 상태를 저장할 수 있습니다.

```text
Refresh Token 발급
        |
        v
서버 측 저장소에 상태 등록
        |
        v
토큰 재발급 요청
        |
        v
Refresh Token 검증
        |
        v
저장소 상태 확인
        |
        v
재발급 또는 거부
```

다만 Refresh Token의 원문을 저장소에 그대로 보관하는 것은 신중하게 결정해야 합니다.

적절한 해시를 저장하여 원문 노출 위험을 줄이는 방식을 고려할 수 있습니다.

#### 11. Refresh Token Rotation을 고려한다

Refresh Token을 이용해 Access Token을 재발급할 때 동일한 Refresh Token을 계속 사용하도록 만들 수도 있습니다.

하지만 Rotation을 적용한다면 Refresh Token을 사용할 때마다 새로운 Refresh Token을 발급하고 기존 토큰을 무효화합니다.

```text
Refresh Token A
       |
       v
Access Token 재발급
       |
       v
Refresh Token B 발급
       |
       v
Refresh Token A 무효화
```

이러한 방식은 이미 사용한 Refresh Token의 재사용을 탐지하는 데 도움이 됩니다.

다만 실제 Rotation을 구현하려면 기존 토큰의 사용 완료와 신규 토큰의 등록을 일관되게 처리해야 합니다.

#### 12. 동시 로그인과 동시 재발급 요청을 고려한다

여러 API 요청이 동시에 Access Token 만료를 감지할 수 있습니다.

이때 동일한 Refresh Token으로 여러 재발급 요청이 발생할 수 있습니다.

따라서 실제 재발급 기능을 구현할 때는 동시성 제어가 필요합니다.

RDB의 조건부 UPDATE와 트랜잭션, Redis의 원자적 연산 등을 이용해 동일한 Refresh Token이 중복으로 사용되지 않도록 설계할 수 있습니다.

하지만 이러한 기능은 토큰을 발급하는 현재 단계에서 구현되는 것은 아닙니다.

#### 13. 로그인 방식에 따라 성공 처리 구현이 달라질 수 있다

이번 구현은 사용자 이름과 비밀번호를 이용한 로그인 필터를 기준으로 합니다.

따라서 `successfulAuthentication()`에서 두 개의 토큰을 발급합니다.

하지만 OAuth2 로그인을 사용하는 경우에는 `AuthenticationSuccessHandler`에서 동일한 토큰 발급 정책을 적용할 수 있습니다.

```text
일반 로그인
    |
    v
LoginFilter
    |
    v
successfulAuthentication()
```

```text
OAuth2 로그인
    |
    v
OAuth2 인증
    |
    v
AuthenticationSuccessHandler
```

두 로그인 방식의 인증 과정은 다르지만 JWT 생성 로직은 공통 서비스로 분리할 수 있습니다.

이렇게 하면 로그인 방식이 추가되더라도 토큰 생성 정책을 일관되게 관리할 수 있습니다.

#### 14. 여러 권한을 가진 사용자를 고려한다

현재 구현에서는 첫 번째 `GrantedAuthority`만 조회합니다.

```java
iterator.next();
```

하지만 실제 서비스에서는 한 사용자가 여러 권한을 가지고 있을 수 있습니다.

예를 들어 다음과 같습니다.

```text
ROLE_USER

ROLE_ADMIN
```

이 경우 첫 번째 권한만 JWT에 포함하면 다른 권한 정보가 누락될 수 있습니다.

따라서 복수 권한을 지원한다면 권한 목록을 JWT에 포함하거나, 요청 시점에 필요한 권한을 별도로 조회하는 방식을 고려해야 합니다.

#### 15. JWT 생성과 HTTP 응답 처리를 분리할 수 있다

이번에는 LoginFilter에서 다음 작업을 모두 수행했습니다.

```text
사용자 정보 조회

Access Token 생성

Refresh Token 생성

응답 헤더 설정

쿠키 생성

HTTP 상태 코드 설정
```

하지만 프로젝트가 커지면 토큰 발급과 HTTP 응답 생성을 별도의 서비스로 분리하는 것이 좋을 수 있습니다.

예를 들어 다음과 같습니다.

```text
LoginFilter
     |
     v
TokenService
     |
     v
JWTUtil
```

이 구조에서는 LoginFilter가 JWT 생성 세부 구현을 직접 관리할 필요가 줄어듭니다.

또한 OAuth2 로그인과 일반 로그인이 공통 토큰 발급 서비스를 재사용할 수 있습니다.

---

### 다중 토큰 발급 테스트 시나리오

구현이 정상적으로 동작하는지 확인하기 위해 다음 테스트를 수행할 수 있습니다.

| 번호 | 테스트 항목 | 기대 결과 |
|---|---|---|
| 1 | 정상 사용자 로그인 | HTTP 200 |
| 2 | 잘못된 비밀번호 | HTTP 401 |
| 3 | Access Token 발급 | 응답 헤더에 존재 |
| 4 | Refresh Token 발급 | 응답 쿠키에 존재 |
| 5 | Access Token category | `access` |
| 6 | Refresh Token category | `refresh` |
| 7 | Access Token 만료 시간 | 발급 후 약 10분 |
| 8 | Refresh Token 만료 시간 | 발급 후 약 24시간 |
| 9 | Refresh Token 쿠키 만료 | 86,400초 |
| 10 | HttpOnly 속성 | 활성화 |
| 11 | Refresh Token으로 일반 API 호출 | 토큰 종류 검증이 구현되었다면 거부 |
| 12 | 변조된 JWT 검증 | 서명 검증 실패 |

특히 11번 테스트는 이번에 추가한 `category`가 실제 보안 검증에 활용되는지 확인하기 위한 테스트입니다.

단, 이번 구현에서는 JWT 발급과 `getCategory()` 추가까지만 수행했으므로, JWTFilter에 토큰 종류 검증 로직을 적용해야 이 테스트를 완성할 수 있습니다.

---

### 정리

기존의 Spring Security JWT 인증 시스템에서는 로그인에 성공하면 하나의 JWT를 발급했습니다.

하지만 하나의 JWT만 사용하는 구조에서는 토큰의 유효기간을 짧게 설정하면 사용자가 자주 재로그인해야 할 수 있고, 길게 설정하면 토큰 탈취에 따른 위험 기간이 증가할 수 있습니다.

이러한 문제를 개선하기 위해 Access Token과 Refresh Token을 분리할 수 있습니다.

Access Token은 일반적인 API 인증에 사용합니다.

Refresh Token은 Access Token을 재발급하는 데 사용합니다.

이번에는 로그인 성공 시 두 개의 토큰을 동시에 발급하도록 구현했습니다.

먼저 LoginFilter의 `successfulAuthentication()`에서 사용자 이름과 권한을 조회했습니다.

```java
String username =
        authentication.getName();
```

```java
String role =
        authentication.getAuthorities()
                .iterator()
                .next()
                .getAuthority();
```

이후 JWTUtil을 이용하여 Access Token과 Refresh Token을 생성했습니다.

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

Access Token의 만료 시간은 10분입니다.

Refresh Token의 만료 시간은 24시간입니다.

또한 JWTUtil의 `createJwt()` 메서드에 `category` 매개변수를 추가하여 토큰의 종류를 구분할 수 있도록 수정했습니다.

```java
.claim("category", category)
```

이후 JWT를 검증할 때 해당 값을 조회할 수 있도록 `getCategory()` 메서드도 추가했습니다.

```java
public String getCategory(String token) {

    return parseClaims(token)
            .get("category", String.class);
}
```

최종적으로 두 토큰을 서로 다른 방식으로 클라이언트에 전달하도록 구성했습니다.

Access Token은 HTTP 응답 헤더에 포함합니다.

```java
response.setHeader(
        "access",
        access
);
```

Refresh Token은 HTTP 쿠키에 포함합니다.

```java
response.addCookie(
        createCookie("refresh", refresh)
);
```

따라서 로그인에 성공하면 다음과 같은 응답이 생성됩니다.

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN>
Set-Cookie: refresh=<REFRESH_TOKEN>; HttpOnly; Path=/; Max-Age=86400
```

이번 구현을 통해 기존의 단일 JWT 발급 구조를 Access Token과 Refresh Token을 동시에 발급하는 구조로 확장했습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["로그인 요청"] --> B["LoginFilter"]

    B --> C["AuthenticationManager"]

    C --> D["사용자 인증 성공"]

    D --> E["successfulAuthentication"]

    E --> F["username 및 role 추출"]

    F --> G["JWTUtil.createJwt"]

    G --> H["Access Token 생성 - 10분"]

    G --> I["Refresh Token 생성 - 24시간"]

    H --> J["응답 헤더에 Access Token 설정"]

    I --> K["HttpOnly 쿠키에 Refresh Token 설정"]

    J --> L["HTTP 200 OK"]

    K --> L
```

여기서 중요한 점은 단순히 JWT 두 개를 생성하는 것에서 끝나지 않는다는 사실입니다.

각 토큰은 용도가 다르므로 이후 JWTFilter와 토큰 재발급 API에서 토큰의 종류를 반드시 구분해야 합니다.

또한 Refresh Token은 상대적으로 긴 유효기간을 가지므로 안전한 저장 및 폐기 정책을 적용해야 합니다.

이번 단계에서는 다중 토큰 발급을 구현했으며, 이후에는 **Access Token 검증과 만료 처리, Refresh Token을 이용한 재발급, Rotation, 서버 측 토큰 상태 관리**를 순차적으로 연결할 수 있습니다.

#### 한 줄 요약

**Spring Security의 `successfulAuthentication()`에서 사용자 이름과 권한을 조회한 뒤, `category`가 서로 다른 Access Token과 Refresh Token을 생성하고 각각 HTTP 응답 헤더와 HttpOnly 쿠키로 전달하여 다중 토큰 기반 인증 시스템의 발급 구조를 구현할 수 있습니다.**
