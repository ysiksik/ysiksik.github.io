---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 7. Refresh Rotate
date: '2026-12-11 00:00:03 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 7. Refresh Rotate
[https://youtu.be/GVKPhS7iZjI?si=53m0rUx-fZTu_OeN](https://youtu.be/GVKPhS7iZjI?si=53m0rUx-fZTu_OeN)

# 스프링 JWT 심화 - 7. Refresh Rotate
{:toc}

---


### Spring Security JWT 심화 - Refresh Token Rotation 구현과 토큰 재사용 방지

Spring Security에서 Access Token과 Refresh Token을 사용하는 인증 시스템을 구축하면 사용자가 매번 로그인하지 않고도 인증 상태를 유지할 수 있습니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 새로운 Access Token을 발급받기 위해 사용합니다.

앞서 구현한 인증 시스템에서는 로그인에 성공하면 다음 두 가지 토큰을 발급했습니다.

| 구분 | Access Token | Refresh Token |
|---|---|---|
| 주요 목적 | API 인증 | Access Token 재발급 |
| 유효기간 | 10분 | 24시간 |
| JWT category | `access` | `refresh` |
| 전달 방식 | HTTP 응답 헤더 | HttpOnly 쿠키 |
| 검증 위치 | JWTFilter | ReissueController |

로그인에 성공하면 Access Token과 Refresh Token이 발급됩니다.

Access Token은 유효기간이 짧기 때문에 일정 시간이 지나면 만료됩니다.

이때 클라이언트는 Refresh Token을 이용해 `/reissue` API를 호출할 수 있습니다.

기존에는 다음과 같은 방식으로 새로운 Access Token만 발급했습니다.

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

그리고 HTTP 응답 헤더에 새 Access Token을 전달했습니다.

```java
response.setHeader("access", newAccess);
```

하지만 이 구조에서는 Refresh Token이 갱신되지 않습니다.

예를 들어 오전 10시에 로그인하여 24시간 동안 유효한 Refresh Token을 발급받았다고 가정하겠습니다.

사용자가 오후 3시에 Access Token을 재발급받더라도 Refresh Token의 만료 시각은 그대로 유지됩니다.

따라서 다음 날 오전 10시가 되면 Refresh Token도 만료됩니다.

이때 사용자는 새로운 로그인을 진행해야 합니다.

이러한 구조를 개선하기 위한 방법 중 하나가 **Refresh Token Rotation**입니다.

Refresh Token Rotation을 적용하면 Access Token을 재발급할 때 Refresh Token도 함께 교체합니다.

```text
기존 방식

Refresh Token A
      |
      v
/reissue 요청
      |
      v
새 Access Token 발급
      |
      v
Refresh Token A 유지
```

```text
Refresh Token Rotation

Refresh Token A
      |
      v
/reissue 요청
      |
      v
새 Access Token 발급
      |
      v
Refresh Token B 발급
      |
      v
Refresh Token A 무효화
```

Refresh Token을 교체하면 로그인 유지 정책을 유연하게 구성할 수 있고, 이전 토큰의 재사용을 제한하는 보안 기능도 구현할 수 있습니다.

하지만 중요한 점이 있습니다.

**새로운 Refresh Token을 발급했다고 해서 기존 Refresh Token이 자동으로 무효화되는 것은 아닙니다.**

JWT의 서명과 만료 시간만 검증하는 구조에서는 이전 Refresh Token이 계속 유효할 수 있습니다.

따라서 Refresh Token Rotation을 올바르게 이해하려면 새로운 토큰을 발급하는 과정과 기존 토큰을 무효화하는 과정을 구분해야 합니다.

이번에는 Refresh Token Rotation의 개념부터 Spring Security 구현 방법, 실제 동작 확인, 이전 토큰 재사용 문제, 서버 측 상태 관리까지 살펴보겠습니다.

---

### 개념

#### 1. Refresh Token Rotation이란?

Refresh Token Rotation은 Refresh Token을 사용하여 새로운 Access Token을 발급받을 때 기존 Refresh Token을 새로운 Refresh Token으로 교체하는 방식입니다.

일반적인 Refresh Token 재발급 구조에서는 하나의 Refresh Token을 여러 번 사용할 수 있습니다.

```mermaid
flowchart TD
    A["Refresh Token A"] --> B["첫 번째 재발급 요청"]
    A --> C["두 번째 재발급 요청"]
    A --> D["세 번째 재발급 요청"]

    B --> E["Access Token 1"]
    C --> F["Access Token 2"]
    D --> G["Access Token 3"]
```

이러한 방식에서는 Refresh Token A가 만료되지 않는 한 여러 번 Access Token 발급을 요청할 수 있습니다.

반면 Rotation을 적용하면 Refresh Token이 순차적으로 교체됩니다.

```mermaid
flowchart TD
    A["Refresh Token A"] --> B["첫 번째 재발급"]

    B --> C["Access Token 1"]
    B --> D["Refresh Token B"]

    D --> E["두 번째 재발급"]

    E --> F["Access Token 2"]
    E --> G["Refresh Token C"]

    G --> H["세 번째 재발급"]

    H --> I["Access Token 3"]
    H --> J["Refresh Token D"]
```

이 구조에서는 새로운 Access Token과 함께 새로운 Refresh Token이 발급됩니다.

그리고 완전한 Rotation을 구현하려면 이전 Refresh Token을 더 이상 사용할 수 없도록 처리해야 합니다.

즉, Refresh Token Rotation은 다음 두 작업으로 구성됩니다.

1. 새로운 Refresh Token 발급
2. 기존 Refresh Token 무효화

두 작업이 모두 구현되어야 이전 Refresh Token의 재사용을 제한할 수 있습니다.

#### 2. Refresh Token Rotation을 사용하는 이유

Refresh Token Rotation을 사용하는 목적은 크게 두 가지입니다.

첫 번째는 **인증 상태를 일정 조건에서 연장할 수 있도록 하는 것**입니다.

Refresh Token을 갱신할 때 새로운 유효기간을 설정하면 로그인 상태를 연장하는 Sliding Expiration 정책을 구현할 수 있습니다.

두 번째는 **Refresh Token의 재사용을 탐지하거나 제한하는 것**입니다.

서버가 이전 Refresh Token의 사용 여부를 관리한다면 이미 사용한 토큰으로 들어오는 재발급 요청을 거부할 수 있습니다.

다만 두 기능은 서로 독립적으로 이해해야 합니다.

| 구분 | 로그인 연장 | 토큰 재사용 방지 |
|---|---|---|
| 주요 목적 | 사용자 편의성 | 보안 |
| 새로운 Refresh Token 발급 | 필요 | 필요 |
| 기존 Refresh Token 무효화 | 반드시 필요한 것은 아님 | 필요 |
| 서버 측 상태 관리 | 정책에 따라 선택 | 필요 |
| 핵심 기술 | Sliding Expiration | Rotation 및 Replay Detection |

단순히 새 Refresh Token을 발급하면 로그인 연장은 구현할 수 있습니다.

하지만 토큰 재사용 방지는 별도의 상태 관리가 필요합니다.

---

### 왜 사용하는가?

#### 1. Refresh Token의 만료 시간을 연장하기 위해

먼저 Refresh Token을 교체하지 않는 구조를 살펴보겠습니다.

사용자가 12월 10일 오전 10시에 로그인했다고 가정하겠습니다.

서버는 다음 두 토큰을 발급합니다.

```text
Access Token

발급: 12월 10일 10:00
만료: 12월 10일 10:10
```

```text
Refresh Token A

발급: 12월 10일 10:00
만료: 12월 11일 10:00
```

이후 사용자가 오후 3시에 Access Token을 재발급받습니다.

```text
Access Token B

발급: 12월 10일 15:00
만료: 12월 10일 15:10
```

하지만 Refresh Token A는 그대로 유지됩니다.

```text
Refresh Token A

발급: 12월 10일 10:00
만료: 12월 11일 10:00
```

따라서 이후에도 Access Token을 여러 번 갱신할 수 있지만 Refresh Token A의 만료 시간은 변하지 않습니다.

결국 12월 11일 오전 10시가 되면 Refresh Token도 만료됩니다.

이를 해결하기 위해 Refresh Token을 새롭게 발급할 수 있습니다.

```text
12월 10일 10:00

Refresh Token A 발급
만료: 12월 11일 10:00
```

```text
12월 10일 15:00

Refresh Token B 발급
만료: 12월 11일 15:00
```

```text
12월 11일 14:00

Refresh Token C 발급
만료: 12월 12일 14:00
```

이처럼 갱신할 때마다 새로운 유효기간을 설정하면 사용자가 서비스를 계속 이용하는 동안 인증 상태를 연장할 수 있습니다.

이러한 정책을 **Sliding Expiration**이라고 합니다.

#### 2. Sliding Expiration과 Absolute Expiration

여기서 추가로 이해해야 할 개념이 있습니다.

바로 Sliding Expiration과 Absolute Expiration의 차이입니다.

**Sliding Expiration**은 사용자의 활동 또는 토큰 갱신 시점에 따라 유효기간을 연장하는 방식입니다.

반면 **Absolute Expiration**은 최초 인증 시점을 기준으로 최대 로그인 유지 기간을 제한하는 방식입니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```text
Sliding Expiration

갱신 시점부터 24시간
```

```text
Absolute Expiration

최초 로그인부터 최대 30일
```

두 정책을 함께 사용하면 다음과 같이 동작합니다.

```text
최초 로그인
12월 1일
    |
    v
Refresh Token 유효기간 24시간
    |
    v
갱신할 때마다 24시간 연장
    |
    v
단, 최초 로그인 후 30일 초과 불가
    |
    v
12월 31일 이후 재로그인 필요
```

이 구조에서는 사용자가 서비스를 계속 이용하면 로그인 상태가 연장됩니다.

하지만 최초 로그인 이후 최대 30일이 지나면 다시 인증하도록 제한할 수 있습니다.

이 방식은 사용자 편의성과 보안 요구사항을 함께 고려하기 위한 정책입니다.

Refresh Token Rotation 자체가 반드시 유효기간을 무한히 연장해야 한다는 의미는 아닙니다.

서비스의 인증 정책에 따라 최대 로그인 유지 기간을 제한할 수 있습니다.

#### 3. Refresh Token 탈취 이후의 위험을 줄이기 위해

Refresh Token은 새로운 Access Token을 발급받기 위한 인증 정보입니다.

따라서 공격자가 Refresh Token을 탈취하면 새로운 Access Token 발급을 시도할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
정상 사용자

Refresh Token A 보유
```

```text
공격자

Refresh Token A 탈취
```

기존 구조에서는 두 사용자가 동일한 Refresh Token을 사용할 수 있습니다.

```mermaid
flowchart TD
    A["Refresh Token A 탈취"] --> B["정상 사용자"]
    A --> C["공격자"]

    B --> D["/reissue 요청"]
    C --> E["/reissue 요청"]

    D --> F["새 Access Token 발급"]
    E --> G["새 Access Token 발급"]
```

서버가 Refresh Token의 서명과 만료 시간만 확인한다면 두 요청을 구분하기 어렵습니다.

하지만 Rotation과 서버 측 상태 관리를 함께 구현하면 이전 토큰의 사용을 탐지할 수 있습니다.

```mermaid
flowchart TD
    A["Refresh Token A"] --> B["정상 사용자가 재발급 요청"]

    B --> C["Refresh Token B 발급"]

    C --> D["Refresh Token A 무효화"]

    D --> E["공격자가 Refresh Token A 재사용"]

    E --> F["서버에서 이전 토큰 조회"]

    F --> G["이미 사용된 토큰 확인"]

    G --> H["재발급 거부 및 보안 처리"]
```

이러한 구조를 구현하면 Refresh Token 재사용을 제한하고 토큰 탈취가 의심되는 상황을 탐지할 수 있습니다.

---

### 주요 특징

#### 1. `/reissue`에서 두 개의 토큰을 새로 발급한다

기존 ReissueController에서는 Access Token만 생성했습니다.

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

이제 Refresh Token 생성 코드를 추가합니다.

```java
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

이렇게 하면 `/reissue` 요청에서 두 개의 JWT를 생성합니다.

```text
/reissue 요청
     |
     v
기존 Refresh Token 검증
     |
     v
새 Access Token 생성
     |
     v
새 Refresh Token 생성
```

#### 2. Access Token은 응답 헤더로 전달한다

새로운 Access Token은 기존처럼 응답 헤더에 포함합니다.

```java
response.setHeader(
        "access",
        newAccess
);
```

클라이언트는 해당 응답 헤더에서 Access Token을 조회할 수 있습니다.

#### 3. Refresh Token은 쿠키로 전달한다

새로운 Refresh Token은 쿠키로 전달합니다.

```java
response.addCookie(
        createCookie("refresh", newRefresh)
);
```

브라우저는 `Set-Cookie` 응답을 처리하여 새 Refresh Token을 저장할 수 있습니다.

기존 쿠키와 새 쿠키의 이름, Domain, Path가 동일하다면 브라우저의 쿠키 저장소에서 기존 쿠키가 교체됩니다.

하지만 여기서 중요한 점이 있습니다.

**브라우저에서 쿠키가 교체되는 것과 서버에서 이전 Refresh Token이 무효화되는 것은 다릅니다.**

브라우저가 이전 Refresh Token을 더 이상 저장하지 않더라도 공격자가 이미 복사한 토큰은 사용할 수 있을 수 있습니다.

따라서 쿠키 교체만으로 보안상 완전한 Rotation이 이루어졌다고 판단해서는 안 됩니다.

---

### 예제

#### 1. 기존 ReissueController 구조

앞서 구현한 ReissueController는 다음 작업을 수행했습니다.

```text
POST /reissue
      |
      v
Refresh Token 쿠키 조회
      |
      v
Refresh Token 존재 여부 확인
      |
      v
JWT 서명 및 만료 시간 검증
      |
      v
category == refresh 확인
      |
      v
username 및 role 추출
      |
      v
새 Access Token 생성
      |
      v
응답 헤더에 Access Token 설정
      |
      v
HTTP 200 OK
```

이번에는 기존 로직을 유지하면서 마지막 토큰 발급 부분을 변경합니다.

수정할 부분은 다음과 같습니다.

- 새로운 Refresh Token 생성
- 새로운 Refresh Token 쿠키 설정
- Access Token과 Refresh Token을 함께 응답

#### 2. 새로운 Refresh Token 생성

기존 Access Token 생성 코드 아래에 Refresh Token 생성 코드를 추가합니다.

```java
// Access Token 생성
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);

// Refresh Token 생성
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

두 토큰은 각각 다음 유효기간을 가집니다.

| 토큰 | 밀리초 | 실제 시간 |
|---|---:|---|
| Access Token | 600,000 | 10분 |
| Refresh Token | 86,400,000 | 24시간 |

또한 `category`를 이용해 토큰의 목적을 구분합니다.

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

두 토큰 모두 사용자 식별 정보가 포함되어 있지만 사용 목적은 다릅니다.

Access Token은 일반 API 인증에 사용합니다.

Refresh Token은 새로운 Access Token과 Refresh Token을 발급받기 위해 사용합니다.

#### 3. Refresh Token 쿠키 생성

새로운 Refresh Token은 쿠키에 저장하도록 응답합니다.

기존 LoginFilter에서 사용했던 `createCookie()` 메서드를 ReissueController에서도 사용할 수 있습니다.

```java
private Cookie createCookie(
        String key,
        String value
) {

    Cookie cookie = new Cookie(key, value);

    // 쿠키 유효기간: 24시간
    cookie.setMaxAge(24 * 60 * 60);

    // HTTPS 환경에서 활성화
    // cookie.setSecure(true);

    // 쿠키 적용 경로
    cookie.setPath("/");

    // JavaScript의 직접적인 값 접근 제한
    cookie.setHttpOnly(true);

    return cookie;
}
```

이 코드에서는 Refresh Token을 저장하기 위한 HTTP 쿠키를 생성합니다.

각 설정의 역할을 살펴보겠습니다.

##### Cookie 생성

```java
Cookie cookie = new Cookie(key, value);
```

쿠키 이름과 값을 전달받아 새로운 쿠키를 생성합니다.

실제 호출은 다음과 같습니다.

```java
createCookie("refresh", newRefresh);
```

이때 쿠키의 이름은 `refresh`입니다.

쿠키의 값은 새로운 Refresh Token입니다.

##### Max-Age 설정

```java
cookie.setMaxAge(24 * 60 * 60);
```

`setMaxAge()`는 초 단위입니다.

따라서 다음과 같이 계산됩니다.

```text
24 × 60 × 60

= 86,400초

= 24시간
```

브라우저는 이 설정을 기준으로 쿠키의 만료 시간을 관리합니다.

단, 쿠키의 만료 시간과 JWT의 `exp`는 서로 다른 값입니다.

JWT의 만료 시간은 서버의 토큰 검증에 사용됩니다.

쿠키의 만료 시간은 브라우저가 쿠키를 저장하고 전송하는 기간에 영향을 줍니다.

두 시간을 일관되게 설정하는 것이 일반적으로 관리하기 편리합니다.

##### HttpOnly 설정

```java
cookie.setHttpOnly(true);
```

`HttpOnly`가 설정된 쿠키는 JavaScript에서 값을 직접 읽을 수 없습니다.

예를 들어 다음 코드를 실행해도 Refresh Token의 값은 반환되지 않습니다.

```javascript
console.log(document.cookie);
```

따라서 브라우저 JavaScript에서 Refresh Token이 직접 노출되는 위험을 줄일 수 있습니다.

하지만 HttpOnly가 XSS 공격 전체를 방지하는 것은 아닙니다.

악성 JavaScript가 사용자의 브라우저에서 인증된 요청을 수행하는 문제는 별도로 고려해야 합니다.

##### Secure 설정

```java
cookie.setSecure(true);
```

`Secure`는 쿠키를 보안 연결에서 전송하도록 제한합니다.

실제 운영 환경에서는 HTTPS를 사용하고 Secure 속성을 적용하는 것이 중요합니다.

##### Path 설정

```java
cookie.setPath("/");
```

`Path`는 쿠키가 어떤 요청 경로에 포함될 수 있는지 결정합니다.

이번 예제에서는 기존 구조를 유지하기 위해 `/`로 설정했습니다.

하지만 Refresh Token이 `/reissue`에서만 필요하다면 다음과 같이 제한할 수도 있습니다.

```java
cookie.setPath("/reissue");
```

이렇게 하면 일반 API 요청에 Refresh Token 쿠키가 불필요하게 전송되는 상황을 줄일 수 있습니다.

다만 쿠키를 발급하고 삭제하는 코드에서도 동일한 Path를 사용해야 합니다.

또한 Path는 쿠키 전송 범위를 제한하는 속성이지 강력한 보안 경계는 아니라는 점을 이해해야 합니다.

---

### ReissueController 전체 코드

기존 ReissueController에 새로운 Refresh Token 발급 기능을 추가하겠습니다.

다음 코드는 Spring Boot 3.x, Spring Security 6.x, JJWT 0.12.x 스타일을 기준으로 작성한 기본 구현입니다.

기존 JWTUtil의 다음 두 메서드를 사용합니다.

```java
Claims parseClaims(String token)
```

```java
String createJwt(
        String category,
        String username,
        String role,
        Long expiredMs
)
```

#### ReissueController.java

```java
package com.example.springjwt.controller;

import com.example.springjwt.jwt.JWTUtil;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReissueController {

    private static final String REFRESH_COOKIE_NAME =
            "refresh";

    private static final long ACCESS_EXPIRATION =
            600_000L;

    private static final long REFRESH_EXPIRATION =
            86_400_000L;

    private final JWTUtil jwtUtil;

    public ReissueController(JWTUtil jwtUtil) {
        this.jwtUtil = jwtUtil;
    }

    @PostMapping("/reissue")
    public ResponseEntity<?> reissue(
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        // 1. Refresh Token 쿠키 추출
        String refresh = resolveRefreshToken(request);

        // 2. Refresh Token 존재 여부 확인
        if (refresh == null || refresh.isBlank()) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("refresh token null");
        }

        Claims claims;

        try {

            // 3. JWT 서명 및 만료 검증
            claims = jwtUtil.parseClaims(refresh);

        } catch (ExpiredJwtException e) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("refresh token expired");

        } catch (JwtException | IllegalArgumentException e) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("invalid refresh token");
        }

        // 4. 토큰 종류 확인
        String category =
                claims.get("category", String.class);

        // 5. Refresh Token인지 검증
        if (!"refresh".equals(category)) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("invalid refresh token");
        }

        // 6. 사용자 정보 추출
        String username =
                claims.get("username", String.class);

        String role =
                claims.get("role", String.class);

        // 7. 필수 클레임 검증
        if (username == null || username.isBlank()
                || role == null || role.isBlank()) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("invalid refresh token");
        }

        // 8. 새로운 Access Token 생성
        String newAccess = jwtUtil.createJwt(
                "access",
                username,
                role,
                ACCESS_EXPIRATION
        );

        // 9. 새로운 Refresh Token 생성
        String newRefresh = jwtUtil.createJwt(
                "refresh",
                username,
                role,
                REFRESH_EXPIRATION
        );

        // 10. 새로운 Access Token 응답
        response.setHeader(
                "access",
                newAccess
        );

        // 11. 새로운 Refresh Token 쿠키 응답
        response.addCookie(
                createCookie("refresh", newRefresh)
        );

        // 12. 응답 캐시 방지
        response.setHeader(
                HttpHeaders.CACHE_CONTROL,
                "no-store"
        );

        // 13. 정상 응답
        return ResponseEntity
                .ok()
                .build();
    }

    /**
     * Refresh Token 쿠키 조회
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

    /**
     * Refresh Token 쿠키 생성
     */
    private Cookie createCookie(
            String key,
            String value
    ) {

        Cookie cookie = new Cookie(key, value);

        // 24시간
        cookie.setMaxAge(24 * 60 * 60);

        // HTTPS 운영 환경에서 설정
        // cookie.setSecure(true);

        cookie.setPath("/");

        cookie.setHttpOnly(true);

        return cookie;
    }
}
```

이 코드에서 변경된 핵심은 두 부분입니다.

첫 번째는 새로운 Refresh Token을 생성하는 코드입니다.

```java
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        REFRESH_EXPIRATION
);
```

두 번째는 새 Refresh Token을 쿠키에 설정하는 코드입니다.

```java
response.addCookie(
        createCookie("refresh", newRefresh)
);
```

이렇게 하면 `/reissue` 요청 시 새로운 Access Token뿐 아니라 Refresh Token도 함께 발급할 수 있습니다.

단, **이 코드는 새 Refresh Token을 발급하는 단계까지 구현한 것이며, 기존 Refresh Token을 서버에서 무효화하지는 않습니다.**

따라서 보안상 완전한 Rotation은 아직 구현되지 않았습니다.

---

### 코드 상세 분석

#### 1. 기존 Refresh Token을 검증한다

ReissueController는 먼저 요청의 쿠키에서 Refresh Token을 추출합니다.

```java
String refresh = resolveRefreshToken(request);
```

이후 JWT를 검증합니다.

```java
Claims claims = jwtUtil.parseClaims(refresh);
```

이 과정에서 서명과 만료 시간을 확인합니다.

JWT가 만료되었다면 새로운 토큰을 발급하지 않습니다.

#### 2. category를 검증한다

Refresh Token은 일반 Access Token과 다른 용도로 사용됩니다.

따라서 다음 조건을 확인합니다.

```java
String category =
        claims.get("category", String.class);

if (!"refresh".equals(category)) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("invalid refresh token");
}
```

이렇게 하면 Access Token이 Refresh Token을 대신하여 사용되는 상황을 방지할 수 있습니다.

#### 3. 사용자 정보를 추출한다

Refresh Token의 검증이 완료되면 사용자 정보를 추출합니다.

```java
String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

이 정보는 새로운 Access Token과 Refresh Token을 생성하는 데 사용됩니다.

다만 실제 서비스에서는 Refresh Token에 저장된 권한이 최신 정보라고 가정해서는 안 됩니다.

사용자의 권한이나 계정 상태가 변경되었다면 재발급 시 현재 사용자 상태를 확인하는 정책이 필요할 수 있습니다.

#### 4. 새로운 Access Token을 발급한다

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

Access Token은 일반 API 인증에 사용하므로 짧은 유효기간을 설정합니다.

#### 5. 새로운 Refresh Token을 발급한다

```java
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

Refresh Token은 새로운 Access Token을 발급받기 위한 토큰입니다.

이번에는 기존 Refresh Token을 사용하여 새로운 Refresh Token까지 생성합니다.

#### 6. 두 토큰을 클라이언트에 전달한다

Access Token은 응답 헤더에 설정합니다.

```java
response.setHeader(
        "access",
        newAccess
);
```

Refresh Token은 쿠키에 설정합니다.

```java
response.addCookie(
        createCookie("refresh", newRefresh)
);
```

정상적으로 처리되었다면 다음과 같은 응답이 생성됩니다.

```http
HTTP/1.1 200 OK
access: <NEW_ACCESS_TOKEN>
Set-Cookie: refresh=<NEW_REFRESH_TOKEN>; HttpOnly; Path=/; Max-Age=86400
Cache-Control: no-store
```

따라서 클라이언트는 새 Access Token을 사용하고, 브라우저는 새 Refresh Token 쿠키를 저장할 수 있습니다.

---

### JWTUtil에서 반드시 확인해야 할 부분

#### 1. 새 JWT를 생성했다고 항상 문자열이 달라지는 것은 아니다

Refresh Token을 새로 발급할 때 주의해야 할 문제가 있습니다.

다음 코드를 살펴보겠습니다.

```java
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

이 코드가 실행되었다고 해서 반환되는 JWT 문자열이 반드시 기존 JWT와 다르다고 보장할 수는 없습니다.

JWT의 최종 문자열은 Header, Payload, Signature에 의해 결정됩니다.

예를 들어 두 JWT가 다음 조건을 만족한다고 가정하겠습니다.

```text
category 동일

username 동일

role 동일

iat 동일

exp 동일

서명키 동일
```

이 경우 동일한 서명 알고리즘을 사용한다면 두 JWT의 최종 문자열이 같을 수 있습니다.

특히 JWT의 시간 클레임은 초 단위로 표현되므로 매우 짧은 시간 안에 토큰을 재발급하면 동일한 값이 생성될 가능성이 있습니다.

따라서 Refresh Token Rotation에서는 토큰의 고유성을 보장하는 것이 중요합니다.

#### 2. JWT ID인 jti 사용

JWT에는 `jti`라는 표준 클레임이 있습니다.

`jti`는 JWT ID를 의미합니다.

각 JWT에 고유한 식별자를 부여할 때 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN",
  "jti": "f934e25b-5d0f-4d12-8d28-0c64df0ab16a"
}
```

새로운 Refresh Token을 발급할 때마다 다른 `jti`를 생성하면 각 토큰을 구분할 수 있습니다.

#### 3. JWTUtil에 jti 추가

JJWT 0.12.x에서는 다음과 같이 JWT ID를 설정할 수 있습니다.

```java
.id(UUID.randomUUID().toString())
```

이를 기존 JWT 생성 메서드에 추가하면 다음과 같습니다.

```java
import java.util.UUID;
```

```java
public String createJwt(
        String category,
        String username,
        String role,
        Long expiredMs
) {

    long now = System.currentTimeMillis();

    return Jwts.builder()
            .id(UUID.randomUUID().toString())
            .claim("category", category)
            .claim("username", username)
            .claim("role", role)
            .issuedAt(new Date(now))
            .expiration(new Date(now + expiredMs))
            .signWith(secretKey)
            .compact();
}
```

이 코드는 기존 JWTUtil의 생성 메서드에 `jti`를 추가한 개선 예시입니다.

`UUID.randomUUID()`는 임의의 UUID를 생성합니다.

이를 이용하면 서로 다른 토큰에 고유 식별자를 부여할 수 있습니다.

다만 **jti를 추가한다고 해서 이전 Refresh Token이 자동으로 무효화되는 것은 아닙니다.**

`jti`는 토큰을 식별하기 위한 정보입니다.

해당 토큰을 사용할 수 있는지 판단하려면 별도의 서버 측 상태 관리가 필요합니다.

---

### 구조

#### 1. Refresh Token을 새로 발급하는 기본 구조

```mermaid
sequenceDiagram
    participant C as Client
    participant R as ReissueController
    participant J as JWTUtil
    participant B as Browser

    C->>R: POST /reissue

    Note over C,R: 기존 Refresh Token 쿠키 전달

    R->>R: Refresh Token 존재 여부 확인

    R->>J: JWT 검증

    J-->>R: Claims 반환

    R->>R: category == refresh 확인

    R->>J: 새로운 Access Token 생성

    J-->>R: Access Token

    R->>J: 새로운 Refresh Token 생성

    J-->>R: Refresh Token

    R-->>B: Access 헤더 + Refresh 쿠키

    B->>B: 새 Refresh Token 저장
```

이 구조에서는 Access Token과 Refresh Token을 모두 새롭게 발급합니다.

하지만 기존 Refresh Token을 무효화하는 과정은 존재하지 않습니다.

따라서 서버는 기존 Refresh Token의 사용을 계속 허용할 수 있습니다.

#### 2. 완전한 Rotation 구조

기존 Refresh Token을 무효화하는 기능까지 포함하면 다음과 같이 발전합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant R as ReissueService
    participant J as JWTUtil
    participant D as RefreshTokenStore

    C->>R: Refresh Token A로 재발급 요청

    R->>J: Refresh Token A 검증

    J-->>R: 검증된 Claims

    R->>D: Refresh Token A 상태 조회

    D-->>R: ACTIVE

    R->>R: 새로운 Token B 생성

    R->>D: A 사용 완료 + B 등록

    Note over R,D: 원자적인 상태 변경 필요

    D-->>R: 변경 성공

    R-->>C: 새 Access Token + Refresh Token B

    C->>R: Refresh Token A 재사용

    R->>D: Refresh Token A 상태 조회

    D-->>R: USED

    R-->>C: 재발급 거부
```

이 구조에서는 서버가 Refresh Token의 상태를 기억합니다.

따라서 이미 사용한 Refresh Token을 다시 전달하면 재발급을 거부할 수 있습니다.

---

### 기존 Refresh Token이 계속 유효한 문제

#### 1. 새로운 토큰 발급과 이전 토큰 무효화는 다르다

이번에 구현한 코드를 다시 살펴보겠습니다.

```java
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

이 코드는 새로운 JWT를 생성합니다.

하지만 기존 JWT에 대해 어떠한 작업도 수행하지 않습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Refresh Token A 발급
        |
        v
/reissue 요청
        |
        v
Refresh Token B 발급
```

이후 클라이언트가 Refresh Token B를 사용한다고 가정하겠습니다.

그런데 공격자가 이전 Refresh Token A를 가지고 있다면 어떻게 될까요?

```text
공격자

Refresh Token A 보유
        |
        v
/reissue 요청
        |
        v
JWT 서명 검증 성공
        |
        v
JWT 만료되지 않음
        |
        v
category == refresh
        |
        v
새 Access Token 발급
```

기존 구현에서는 Refresh Token A가 만료되지 않았다면 재발급 요청이 성공할 수 있습니다.

이것이 기존 Refresh Token을 무효화해야 하는 이유입니다.

#### 2. 브라우저에서 쿠키를 교체해도 해결되지 않는다

브라우저에서는 같은 이름과 Domain, Path를 가진 쿠키를 새로 설정하면 기존 쿠키가 교체될 수 있습니다.

예를 들어 다음과 같습니다.

```http
Set-Cookie: refresh=<TOKEN_A>; Path=/; HttpOnly
```

이후 새로운 쿠키를 발급합니다.

```http
Set-Cookie: refresh=<TOKEN_B>; Path=/; HttpOnly
```

브라우저는 새 Refresh Token을 저장할 수 있습니다.

하지만 공격자가 Token A를 복사해 두었다면 브라우저의 쿠키 교체 여부와 관계없이 이를 사용할 수 있습니다.

서버 입장에서는 Token A의 서명과 만료 시간이 여전히 정상일 수 있기 때문입니다.

따라서 서버에서 Token A를 더 이상 사용할 수 없도록 처리해야 합니다.

---

### Refresh Token 상태 관리

#### 1. Refresh Token을 서버에 저장하는 이유

기존 JWT 인증은 Stateless 구조를 활용했습니다.

서버가 JWT를 저장하지 않고도 서명과 만료 시간을 검증할 수 있기 때문입니다.

하지만 Refresh Token Rotation을 구현하려면 이전 토큰의 상태를 확인해야 합니다.

예를 들어 다음과 같은 정보가 필요합니다.

```text
Refresh Token A

상태: USED
```

```text
Refresh Token B

상태: ACTIVE
```

서버는 Refresh Token A를 이용한 요청을 거부하고 Refresh Token B를 이용한 요청만 허용해야 합니다.

이를 위해 Redis나 RDB와 같은 저장소를 사용할 수 있습니다.

#### 2. Refresh Token 상태 구분

Refresh Token의 상태는 다음과 같이 정의할 수 있습니다.

| 상태 | 의미 |
|---|---|
| ACTIVE | 현재 사용할 수 있는 Refresh Token |
| USED | 이미 재발급에 사용한 Refresh Token |
| REVOKED | 강제로 폐기된 Refresh Token |
| EXPIRED | 만료된 Refresh Token |

각 상태에 따라 다른 처리가 필요합니다.

예를 들어 다음과 같습니다.

```text
ACTIVE
   |
   +-- 재발급 성공
   |
   v
USED
```

```text
ACTIVE
   |
   +-- 로그아웃
   |
   v
REVOKED
```

```text
ACTIVE
   |
   +-- 유효기간 종료
   |
   v
EXPIRED
```

이러한 상태 관리가 가능해야 기존 Refresh Token을 무효화할 수 있습니다.

#### 3. Refresh Token 저장소 구조

다음과 같은 데이터 모델을 고려할 수 있습니다.

| 필드 | 설명 |
|---|---|
| id | 저장소 레코드 식별자 |
| userId | 사용자 식별자 |
| tokenId | Refresh Token 고유 식별자 |
| tokenHash | 토큰 식별·검증용 해시 |
| tokenFamilyId | Rotation으로 연결된 토큰 그룹 |
| status | ACTIVE, USED, REVOKED |
| createdAt | 발급 시간 |
| expiresAt | 만료 시간 |
| usedAt | 사용 완료 시간 |
| revokedAt | 폐기 시간 |

실제 서비스에서는 토큰 원문을 저장하는 대신 적절한 해시를 보관하는 방식을 고려할 수 있습니다.

서버가 토큰 상태를 관리하면 다음 기능을 구현할 수 있습니다.

- Refresh Token 재사용 방지
- 로그아웃 시 토큰 폐기
- 사용자별 활성 로그인 관리
- 특정 기기 인증 종료
- 전체 기기 로그아웃
- 토큰 탈취 의심 상황 탐지

---

### Refresh Token Rotation과 블랙리스트

#### 1. 블랙리스트 방식

블랙리스트는 사용할 수 없는 토큰을 저장하는 방식입니다.

예를 들어 Refresh Token A를 사용하여 Token B를 발급했다고 가정하겠습니다.

서버는 Refresh Token A를 차단 목록에 등록합니다.

```text
차단된 Refresh Token

Token A
```

이후 Token A로 재발급 요청이 들어오면 서버에서 차단 목록을 확인합니다.

```text
/reissue 요청
       |
       v
Refresh Token 검증
       |
       v
블랙리스트 조회
       |
       v
이미 사용된 토큰
       |
       v
재발급 거부
```

이러한 방식으로 이전 Refresh Token을 사용할 수 없도록 제한할 수 있습니다.

#### 2. Allowlist 방식

반대로 현재 사용 가능한 Refresh Token만 저장하는 방식도 있습니다.

예를 들어 다음과 같습니다.

```text
현재 사용 가능한 Refresh Token

Token B
```

Token A는 사용 목록에서 제거하거나 상태를 USED로 변경합니다.

서버는 재발급 요청 시 전달된 Refresh Token이 사용 가능한 상태인지 확인합니다.

```text
/reissue 요청
       |
       v
Refresh Token 검증
       |
       v
Allowlist 조회
       |
       v
ACTIVE 상태 확인
       |
       v
재발급 허용
```

두 방식은 모두 이전 토큰의 재사용을 제한하는 데 활용할 수 있습니다.

다만 Rotation에서 재사용 탐지까지 구현하려면 이미 사용한 토큰의 이력을 일정 기간 보관하는 것이 유용합니다.

단순히 이전 토큰을 삭제하기만 하면 서버가 해당 토큰이 발급된 적이 있는지, 이미 사용되었는지 구분하기 어려울 수 있기 때문입니다.

---

### 실무에서의 활용

#### 1. Rotation은 반드시 원자적으로 처리한다

Refresh Token Rotation을 구현할 때 가장 중요한 문제 중 하나는 동시성입니다.

예를 들어 동일한 Refresh Token A로 두 요청이 동시에 들어왔다고 가정하겠습니다.

```text
Refresh Token A

요청 1 → /reissue

요청 2 → /reissue
```

서버가 다음과 같이 처리한다면 문제가 발생할 수 있습니다.

```text
요청 1: Token A가 ACTIVE인지 확인

요청 2: Token A가 ACTIVE인지 확인

요청 1: Token B 발급

요청 2: Token C 발급
```

이 경우 하나의 Refresh Token에서 두 개의 새 Refresh Token이 생성될 수 있습니다.

따라서 기존 Refresh Token을 사용 완료 상태로 변경하는 작업과 새로운 Refresh Token을 등록하는 작업을 일관되게 처리해야 합니다.

#### 2. RDB에서는 조건부 UPDATE를 활용할 수 있다

관계형 데이터베이스에서는 조건부 UPDATE를 이용하여 Refresh Token의 사용 상태를 변경할 수 있습니다.

예를 들어 다음과 같습니다.

```sql
UPDATE refresh_token
SET
    status = 'USED',
    used_at = CURRENT_TIMESTAMP
WHERE token_hash = :tokenHash
  AND status = 'ACTIVE'
  AND expires_at > CURRENT_TIMESTAMP;
```

이 SQL은 다음 조건을 만족하는 Refresh Token만 USED로 변경합니다.

```text
토큰 식별자 일치

상태가 ACTIVE

만료되지 않음
```

이미 사용한 토큰이라면 UPDATE 대상이 존재하지 않습니다.

따라서 영향을 받은 행의 수를 확인할 수 있습니다.

```text
UPDATE 결과: 1행

→ 기존 토큰 사용 성공
```

```text
UPDATE 결과: 0행

→ 이미 사용했거나 유효하지 않은 토큰
```

이렇게 하면 같은 Refresh Token을 두 요청이 동시에 사용하려 할 때 하나의 요청만 상태 전환에 성공하도록 설계할 수 있습니다.

다만 실제 Rotation에서는 기존 토큰의 상태 변경과 신규 토큰 등록을 같은 트랜잭션으로 묶어야 합니다.

신규 토큰 저장에 실패했는데 기존 토큰만 USED로 변경된다면 정상 사용자가 로그인 상태를 잃을 수 있기 때문입니다.

#### 3. Redis에서는 원자적 연산을 활용할 수 있다

Redis를 사용한다면 Lua 스크립트 등의 방법으로 기존 Refresh Token 확인과 상태 변경을 원자적으로 처리할 수 있습니다.

개념적으로 다음과 같습니다.

```text
Refresh Token A 조회
       |
       v
ACTIVE 여부 확인
       |
       v
Token A 사용 완료 처리
       |
       v
Token B 등록
       |
       v
작업 완료
```

이러한 과정이 여러 Redis 명령으로 나뉘어 실행된다면 중간에 다른 요청이 개입할 수 있습니다.

따라서 상태 확인과 변경을 하나의 원자적 작업으로 설계해야 합니다.

또한 Redis의 원자적 실행과 데이터 영속성은 다른 문제입니다.

Redis 장애 및 재시작 시 Refresh Token 상태가 유지되어야 하는지까지 고려해야 합니다.

#### 4. Refresh Token 재사용을 탐지한다

Refresh Token Rotation에서 중요한 보안 기능은 재사용 탐지입니다.

예를 들어 다음과 같은 토큰 계열이 존재한다고 가정하겠습니다.

```text
Refresh Token A
       |
       v
Refresh Token B
       |
       v
Refresh Token C
```

이때 Refresh Token A가 다시 사용되었다면 정상적인 Rotation 흐름에서 벗어난 요청입니다.

서버는 이를 재사용 위험 신호로 판단할 수 있습니다.

다만 이전 토큰이 재사용되었다는 사실만으로 해당 요청이 반드시 공격자에게서 발생했다고 확정할 수는 없습니다.

정상 사용자의 동시 요청이나 네트워크 재시도 때문에 발생할 수도 있기 때문입니다.

따라서 재사용 탐지 정책은 실제 서비스의 동시성 및 재시도 구조와 함께 설계해야 합니다.

#### 5. Token Family를 관리한다

Refresh Token Rotation에서는 토큰이 연속적으로 발급됩니다.

```text
Token A → Token B → Token C → Token D
```

이러한 토큰들을 하나의 계열로 관리할 수 있습니다.

이를 Token Family라고 합니다.

예를 들어 다음과 같습니다.

```text
tokenFamilyId = family-123
```

각 토큰에는 같은 계열 식별자를 연결합니다.

```text
Token A

familyId = family-123
```

```text
Token B

familyId = family-123
```

```text
Token C

familyId = family-123
```

이후 이미 사용한 Refresh Token이 재사용되었다면 같은 계열에 속한 활성 토큰을 폐기하는 정책을 적용할 수 있습니다.

이를 통해 공격자가 최신 Refresh Token을 확보했을 가능성까지 고려할 수 있습니다.

#### 6. 재발급 시 사용자 권한을 다시 확인할 수 있다

이번 구현에서는 Refresh Token에 포함된 사용자 권한을 그대로 이용하여 새로운 Access Token을 생성합니다.

```java
String role =
        claims.get("role", String.class);
```

하지만 사용자의 권한이 변경될 수 있습니다.

예를 들어 다음과 같습니다.

```text
10:00 Refresh Token 발급

10:30 관리자 권한 제거

11:00 Refresh Token 재발급 요청
```

Refresh Token에 과거 권한이 남아 있다면 새 Access Token에도 이전 권한을 포함할 수 있습니다.

따라서 권한 변경을 정확히 반영해야 하는 서비스에서는 재발급 시 DB에서 현재 사용자 상태와 권한을 확인하는 방식을 고려할 수 있습니다.

Refresh Token에는 사용자 식별자와 토큰 식별 정보만 저장하고, 권한 정보는 현재 사용자 정보를 기준으로 발급하는 구조도 가능합니다.

#### 7. Refresh Token의 절대 만료 시간을 고려한다

Refresh Token을 갱신할 때마다 24시간을 새로 설정하면 사용자가 서비스를 계속 이용하는 동안 로그인 상태가 장기간 유지될 수 있습니다.

하지만 인증 상태가 무제한으로 연장되는 구조가 항상 적절한 것은 아닙니다.

예를 들어 다음과 같은 정책을 사용할 수 있습니다.

```text
Refresh Token 유효기간

24시간
```

```text
최대 로그인 유지 기간

30일
```

새 Refresh Token의 만료 시간을 계산할 때 다음 두 시각 중 더 빠른 값을 선택할 수 있습니다.

```text
갱신 시각 + 24시간
```

```text
최초 로그인 시각 + 30일
```

이렇게 하면 Refresh Token을 갱신하더라도 최초 로그인 이후 최대 유지 기간을 초과하지 않도록 구성할 수 있습니다.

#### 8. Refresh Token을 매번 모든 API에 전송하지 않는다

Refresh Token은 Access Token 재발급에 사용합니다.

따라서 일반 API 요청에 불필요하게 포함하지 않는 것이 좋습니다.

브라우저 쿠키를 이용한다면 다음과 같이 Path를 제한할 수 있습니다.

```java
cookie.setPath("/reissue");
```

이 경우 Refresh Token은 해당 경로에 맞는 요청에서 전송됩니다.

다만 실제 서비스에서는 로그아웃, 재발급 등 쿠키가 필요한 엔드포인트 구성을 고려해 Path를 결정해야 합니다.

#### 9. HttpOnly와 Secure를 적용한다

Refresh Token은 새로운 Access Token을 발급받을 수 있는 중요한 인증 정보입니다.

따라서 브라우저에서는 다음 속성을 고려해야 합니다.

```text
HttpOnly

Secure

SameSite

Path

Max-Age
```

특히 운영 환경에서는 HTTPS를 사용하고 Secure 속성을 적용해야 합니다.

또한 HttpOnly를 설정하면 JavaScript에서 쿠키 값을 직접 읽을 수 없습니다.

하지만 HttpOnly는 XSS를 완전히 방어하지 않습니다.

따라서 XSS, CSRF, CORS 등의 보안 정책을 함께 고려해야 합니다.

#### 10. 새로운 Refresh Token의 쿠키 설정을 일관되게 유지한다

로그인 시 발급한 Refresh Token과 재발급 시 발급한 Refresh Token은 동일한 쿠키 정책을 사용해야 합니다.

예를 들어 로그인에서는 다음과 같이 발급했다고 가정하겠습니다.

```http
Set-Cookie: refresh=<TOKEN_A>; Path=/; HttpOnly
```

그런데 재발급에서는 다음과 같이 발급합니다.

```http
Set-Cookie: refresh=<TOKEN_B>; Path=/reissue; HttpOnly
```

두 쿠키의 Path가 다르므로 브라우저에서는 같은 이름의 쿠키가 동시에 존재할 수 있습니다.

이 경우 서버가 예상하지 못한 Refresh Token을 조회하는 문제가 발생할 수 있습니다.

따라서 로그인, 재발급, 로그아웃에서 사용하는 쿠키의 이름과 Domain, Path를 일관되게 관리해야 합니다.

#### 11. 응답 실패 시 기존 토큰 상태를 고려한다

완전한 Rotation에서는 서버가 기존 Refresh Token을 무효화하고 새로운 Refresh Token을 발급합니다.

그런데 서버는 처리에 성공했지만 클라이언트가 네트워크 문제로 응답을 받지 못할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Refresh Token A 요청
       |
       v
서버에서 Token A 무효화
       |
       v
서버에서 Token B 발급
       |
       v
네트워크 오류
       |
       v
클라이언트는 Token B를 받지 못함
```

이 경우 클라이언트에는 기존 Refresh Token A만 남아 있습니다.

하지만 서버에서는 Token A가 이미 USED 상태입니다.

클라이언트가 다시 Token A로 요청하면 재사용으로 판단될 수 있습니다.

따라서 실제 서비스에서는 네트워크 재시도와 Rotation의 재사용 탐지 정책을 함께 설계해야 합니다.

#### 12. 프론트엔드의 동시 재발급 요청을 제한한다

React에서 여러 API를 동시에 호출할 수 있습니다.

예를 들어 다음과 같습니다.

```text
회원 정보 API

주문 내역 API

알림 조회 API
```

세 API에서 Access Token 만료가 동시에 발생하면 모두 `/reissue`를 호출할 수 있습니다.

Rotation을 사용하는 경우 동일한 Refresh Token을 여러 번 사용할 수 없으므로 문제가 발생할 수 있습니다.

이를 해결하기 위해 프론트엔드에서는 하나의 재발급 요청을 공유하는 Single-flight 패턴을 고려할 수 있습니다.

```text
API A ─┐
       |
API B ─┼──> Reissue 요청 1회
       |
API C ─┘
            |
            v
      새 Access Token
            |
            v
      각 API 요청 재시도
```

다만 프론트엔드에서 중복 요청을 제한하더라도 서버 측 원자적 상태 변경은 반드시 별도로 구현해야 합니다.

#### 13. Refresh Token을 로그에 기록하지 않는다

Refresh Token은 새로운 Access Token을 발급하는 데 사용됩니다.

따라서 토큰 원문을 로그에 기록하면 유출 위험이 발생할 수 있습니다.

특히 다음 정보는 로그에 남기지 않도록 주의해야 합니다.

```text
Authorization 헤더의 토큰 원문

Refresh Token 쿠키 값

JWT 전체 문자열

토큰 재발급 응답의 민감 정보
```

토큰 사용 이력을 관리해야 한다면 토큰의 식별자나 해시 값을 활용하는 방식이 좋습니다.

#### 14. 로그아웃과 Rotation을 연결한다

Refresh Token을 서버에서 관리하면 로그아웃 시 해당 토큰을 폐기할 수 있습니다.

예를 들어 다음과 같습니다.

```text
현재 Refresh Token

상태: ACTIVE
```

로그아웃 요청이 들어오면 다음과 같이 변경합니다.

```text
현재 Refresh Token

상태: REVOKED
```

이후 해당 Refresh Token을 이용한 재발급 요청을 거부합니다.

다만 Refresh Token을 폐기했다고 해서 이미 발급한 Access Token이 즉시 무효화되는 것은 아닙니다.

Access Token을 즉시 차단해야 한다면 별도의 서버 측 검증 정책이 필요합니다.

---

### Postman으로 Refresh Token 갱신 확인

#### 1. 로그인 요청

먼저 로그인 API를 호출합니다.

```http
POST http://localhost:8080/login
Content-Type: application/x-www-form-urlencoded
```

로그인에 성공하면 Access Token과 Refresh Token을 발급받습니다.

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN_A>
Set-Cookie: refresh=<REFRESH_TOKEN_A>; HttpOnly; Path=/
```

여기서 Refresh Token A를 확인합니다.

#### 2. Reissue 요청

이제 `/reissue` API를 호출합니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<REFRESH_TOKEN_A>
```

요청 본문은 필요하지 않습니다.

Refresh Token을 쿠키로 전달하기 때문입니다.

#### 3. 새 토큰 발급 확인

정상적인 요청이라면 다음과 같은 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN_B>
Set-Cookie: refresh=<REFRESH_TOKEN_B>; HttpOnly; Path=/
```

이제 Access Token과 Refresh Token이 모두 새롭게 발급되었습니다.

#### 4. 기존 토큰과 새로운 토큰 비교

다음 항목을 비교해야 합니다.

| 항목 | 기존 토큰 | 새 토큰 |
|---|---|---|
| category | refresh | refresh |
| username | 동일 사용자 | 동일 사용자 |
| role | 기존 권한 | 기존 권한 또는 최신 권한 |
| iat | 기존 발급 시각 | 새 발급 시각 |
| exp | 기존 만료 시각 | 새 만료 시각 |
| jti | 기존 식별자 | 새 식별자 |

`jti`를 추가했다면 새 토큰마다 서로 다른 식별자가 생성되어야 합니다.

또한 Refresh Token의 만료 시각이 새 발급 시점을 기준으로 갱신되었는지 확인합니다.

단, 최대 로그인 유지 기간을 적용했다면 해당 절대 만료 시각을 초과하지 않아야 합니다.

#### 5. 기존 Refresh Token 재사용 테스트

이번 기본 구현에서 중요한 테스트가 있습니다.

바로 Refresh Token A를 다시 사용하는 것입니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<REFRESH_TOKEN_A>
```

기존 Refresh Token A가 아직 만료되지 않았다면, 현재 구현에서는 재발급이 성공할 수 있습니다.

이는 다음 기능이 구현되지 않았기 때문입니다.

```text
기존 Refresh Token 무효화
```

따라서 이 테스트를 통해 새로운 Refresh Token 발급만으로는 이전 토큰의 재사용을 막을 수 없다는 점을 확인할 수 있습니다.

이후 서버 측 상태 관리를 도입했다면 동일한 요청이 거부되는지 다시 검증해야 합니다.

---

### 테스트 시나리오

Refresh Token Rotation을 구현할 때는 다음 상황을 확인하는 것이 좋습니다.

| 번호 | 테스트 상황 | 기대 결과 |
|---|---|---|
| 1 | 정상 Refresh Token 전달 | Access Token 발급 |
| 2 | 정상 Refresh Token 전달 | 새 Refresh Token 발급 |
| 3 | 새 Refresh Token의 category 확인 | refresh |
| 4 | 새 Access Token의 category 확인 | access |
| 5 | 새 Refresh Token의 만료 시간 확인 | 정책에 따른 갱신 |
| 6 | 새 Refresh Token의 jti 확인 | 새 식별자 |
| 7 | Refresh Token 없음 | 재발급 거부 |
| 8 | 만료된 Refresh Token | 재발급 거부 |
| 9 | 잘못된 서명의 Refresh Token | 재발급 거부 |
| 10 | Access Token을 Refresh Token으로 전달 | 재발급 거부 |
| 11 | 이전 Refresh Token 재사용 | 기본 구현에서는 성공할 수 있음 |
| 12 | 서버 측 Rotation 적용 후 이전 토큰 재사용 | 재발급 거부 |
| 13 | 동일 Refresh Token 동시 재발급 | 정의된 정책에 따라 일관된 처리 |
| 14 | 최대 로그인 유지 기간 초과 | 재로그인 필요 |
| 15 | 로그아웃 후 Refresh Token 사용 | 서버 측 폐기 정책 적용 시 거부 |

특히 11번과 12번을 비교하는 것이 중요합니다.

새 Refresh Token을 발급하는 기능과 기존 Refresh Token을 무효화하는 기능이 서로 다른 작업이라는 점을 확인할 수 있기 때문입니다.

---

### 정리

Refresh Token Rotation은 Access Token을 재발급할 때 Refresh Token도 함께 교체하는 방식입니다.

기존 인증 시스템에서는 `/reissue` API에서 새로운 Access Token만 발급했습니다.

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

이번에는 다음 코드를 추가하여 새로운 Refresh Token도 발급하도록 변경했습니다.

```java
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

이후 새 Access Token은 응답 헤더에 포함합니다.

```java
response.setHeader(
        "access",
        newAccess
);
```

새 Refresh Token은 쿠키로 전달합니다.

```java
response.addCookie(
        createCookie("refresh", newRefresh)
);
```

이렇게 하면 `/reissue` 요청 시 두 토큰이 모두 새롭게 발급됩니다.

Refresh Token의 만료 시간을 갱신 시점부터 다시 설정하면 사용자의 로그인 상태를 연장하는 Sliding Expiration 정책도 구현할 수 있습니다.

하지만 이 구조에는 중요한 보안상의 한계가 있습니다.

**새로운 Refresh Token을 생성했다고 해서 기존 Refresh Token이 자동으로 무효화되는 것은 아닙니다.**

기존 Refresh Token이 정상적인 서명을 가지고 있고 만료되지 않았다면 서버는 해당 토큰을 계속 유효하다고 판단할 수 있습니다.

따라서 완전한 Refresh Token Rotation을 구현하려면 다음과 같은 처리가 필요합니다.

```mermaid
flowchart TD
    A["Refresh Token A로 재발급 요청"] --> B["JWT 서명 및 만료 검증"]

    B --> C["서버 측 Refresh Token 상태 조회"]

    C --> D{"ACTIVE 상태?"}

    D -->|No| E["재발급 거부"]

    D -->|Yes| F["Token A 사용 완료 처리"]

    F --> G["새 Access Token 생성"]

    G --> H["새 Refresh Token B 생성"]

    H --> I["Token B 활성 상태 등록"]

    I --> J["새 토큰 응답"]

    K["Token A 재사용"] --> C
```

이때 기존 토큰의 사용 완료 처리와 새로운 토큰의 등록은 일관되게 이루어져야 합니다.

RDB에서는 트랜잭션과 조건부 UPDATE를 활용할 수 있습니다.

Redis에서는 원자적 명령이나 Lua 스크립트 등을 고려할 수 있습니다.

또한 `jti`를 이용하여 개별 Refresh Token을 식별하고, Token Family를 관리하면 이전 토큰의 재사용을 감지하는 기능도 구현할 수 있습니다.

최종적으로 Refresh Token Rotation은 단순히 새로운 Refresh Token을 발급하는 기능을 넘어 다음과 같은 인증 관리 기능으로 확장됩니다.

```text
Refresh Token 발급
       |
       v
Refresh Token 서버 측 등록
       |
       v
Access Token 갱신 요청
       |
       v
기존 Refresh Token 상태 검증
       |
       v
기존 Refresh Token 사용 완료
       |
       v
새 Refresh Token 발급 및 등록
       |
       v
이전 토큰 재사용 탐지
       |
       v
필요 시 관련 토큰 폐기
```

이러한 구조를 통해 사용자의 로그인 상태를 유연하게 유지하면서도 Refresh Token의 재사용을 제한할 수 있습니다.

#### 한 줄 요약

**Refresh Token Rotation은 Access Token 재발급 시 Refresh Token도 함께 교체하는 방식이며, 실제 보안 효과를 얻으려면 새로운 토큰 발급뿐 아니라 기존 Refresh Token의 무효화, 서버 측 상태 관리, 재사용 탐지 및 원자적 상태 변경까지 구현해야 합니다.**
