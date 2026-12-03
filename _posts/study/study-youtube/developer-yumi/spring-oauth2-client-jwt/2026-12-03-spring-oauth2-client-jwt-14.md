---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 14. JWT 검증 필터
date: '2026-12-03 00:00:02 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 14. JWT 검증 필터
[https://youtu.be/9g_iN6rLQcQ?si=RNPrpxP-yufqW3S_](https://youtu.be/9g_iN6rLQcQ?si=RNPrpxP-yufqW3S_)

# 스프링 OAuth2 클라이언트 JWT - 14. JWT 검증 필터
{:toc}

---

### Spring Security OAuth2 Client - JWT 검증 필터 구현 및 SecurityContext 인증 처리

Spring Security OAuth2 Client를 활용하면 네이버와 구글 같은 외부 인증 서비스를 통해 사용자를 인증하고, 자체 회원 시스템과 연결할 수 있습니다.

앞서 OAuth2 로그인 성공 이후 `AuthenticationSuccessHandler`를 이용해 JWT를 발급하고, 해당 토큰을 `HttpOnly` 쿠키로 클라이언트에 전달하는 기능을 구현했습니다.

이 과정을 통해 사용자는 외부 소셜 로그인을 완료한 뒤 자체 서비스의 인증 토큰을 발급받을 수 있습니다.

하지만 JWT를 발급했다고 해서 이후 모든 API 요청에서 사용자가 자동으로 인증되는 것은 아닙니다.

클라이언트가 새로운 HTTP 요청을 보내면 서버는 해당 요청이 인증된 사용자의 요청인지 확인해야 합니다.

이를 위해서는 **클라이언트가 전달한 JWT를 추출하고, 토큰의 유효성을 검증한 뒤, Spring Security에서 사용할 인증 객체를 생성하는 과정**이 필요합니다.

이 역할을 수행하는 것이 JWT 검증 필터입니다.

이번에는 `OncePerRequestFilter`를 상속받아 `JWTFilter`를 구현하고, 쿠키에 저장된 JWT를 검증하여 `SecurityContextHolder`에 인증 정보를 등록하는 과정을 살펴보겠습니다.

또한 JWT 기반의 Stateless 인증이 실제로 어떻게 동작하는지, Spring Security가 인증과 인가를 어떻게 연결하는지, 운영 환경에서 어떤 부분을 추가로 고려해야 하는지도 함께 알아보겠습니다.

---

### 개념

#### 1. JWT 검증 필터란?

JWT 검증 필터는 클라이언트가 전달한 JWT를 검증하고, 유효한 토큰이라면 해당 사용자를 인증된 사용자로 인식하도록 Spring Security에 인증 정보를 등록하는 필터입니다.

일반적으로 JWT 기반 인증에서는 로그인 요청과 로그인 이후의 API 요청을 구분합니다.

로그인 요청에서는 사용자의 신원을 확인하고 JWT를 발급합니다.

반면 로그인 이후의 API 요청에서는 이미 발급한 JWT가 유효한지 확인합니다.

전체 흐름은 다음과 같습니다.

```text
[최초 로그인]

사용자
   |
   v
네이버 / 구글 소셜 로그인
   |
   v
Spring Security OAuth2 인증
   |
   v
자체 회원 DB 조회
   |
   v
CustomOAuth2User 생성
   |
   v
CustomSuccessHandler
   |
   v
JWT 발급
   |
   v
브라우저 쿠키 저장


[이후 API 요청]

브라우저
   |
   | Cookie: Authorization=<JWT>
   v
Spring Security Filter Chain
   |
   v
JWTFilter
   |
   v
JWT 서명 및 만료 시간 검증
   |
   v
사용자 인증 객체 생성
   |
   v
SecurityContextHolder 등록
   |
   v
Spring Security 인가 처리
   |
   v
Controller
```

여기서 중요한 점은 JWT 발급과 검증이 서로 다른 HTTP 요청에서 수행된다는 것입니다.

JWT를 발급하는 과정은 로그인 성공 이후 한 번 수행할 수 있습니다.

반면 JWT를 검증하는 과정은 보호된 API를 호출할 때마다 수행됩니다.

#### 2. JWT 발급과 검증의 차이

JWT 발급과 검증은 서로 다른 책임을 가집니다.

| 구분 | JWT 발급 | JWT 검증 |
|---|---|---|
| 실행 시점 | 로그인 성공 이후 | API 요청 시 |
| 주요 클래스 | CustomSuccessHandler | JWTFilter |
| 핵심 기능 | JWT 생성 | JWT 유효성 검증 |
| 사용 정보 | 인증된 사용자 정보 | 클라이언트가 전달한 JWT |
| JWTUtil 메서드 | createJwt() | parseAndValidate() |
| 최종 결과 | 클라이언트에 JWT 전달 | Spring Security 인증 정보 등록 |

JWT 발급은 서버가 사용자를 신뢰할 수 있는 상태에서 수행합니다.

반면 JWT 검증은 외부에서 전달받은 데이터를 처리하는 과정입니다.

따라서 클라이언트가 전달한 JWT를 검증하지 않고 Payload에 포함된 사용자 식별자나 권한을 그대로 사용해서는 안 됩니다.

#### 3. JWT 검증 필터는 어디에서 실행되는가?

Spring Security는 여러 보안 필터로 구성된 필터 체인을 통해 HTTP 요청을 처리합니다.

대표적인 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["DelegatingFilterProxy"]

    B --> C["FilterChainProxy"]

    C --> D["SecurityFilterChain"]

    D --> E["SecurityContext 관련 필터"]

    E --> F["JWTFilter"]

    F --> G["인증 관련 필터"]

    G --> H["AuthorizationFilter"]

    H --> I["DispatcherServlet"]

    I --> J["Controller"]
```

위 다이어그램은 JWT 인증 필터의 역할을 이해하기 위해 단순화한 구조입니다. 실제 필터 순서는 Spring Security 버전과 설정에 따라 달라질 수 있습니다.

JWT 검증 필터는 Spring Security가 인가 여부를 판단하기 전에 실행되어야 합니다.

왜냐하면 인가 처리에서는 현재 사용자가 누구이고 어떤 권한을 가지고 있는지 알아야 하기 때문입니다.

예를 들어 다음과 같은 설정이 있다고 가정하겠습니다.

```java
.requestMatchers("/admin/**").hasRole("ADMIN")
```

Spring Security는 `/admin/**` 경로에 접근하려는 사용자가 `ROLE_ADMIN` 권한을 가지고 있는지 확인합니다.

하지만 JWT를 검증하고 인증 객체를 등록하는 과정이 없다면 Spring Security는 해당 사용자의 권한을 확인할 수 없습니다.

따라서 JWT 검증 필터는 요청에서 JWT를 읽고 인증 정보를 구성하는 역할을 수행합니다.

---

### 왜 사용하는가?

#### 1. 매 요청마다 사용자를 식별하기 위해

HTTP는 기본적으로 요청과 응답이 독립적인 프로토콜입니다.

앞선 요청에서 로그인에 성공했다고 해서 다음 요청에서도 동일한 사용자가 자동으로 인증되는 것은 아닙니다.

서버 세션 기반 인증에서는 세션 식별자를 통해 이전 인증 상태를 조회할 수 있습니다.

반면 JWT 기반의 Stateless 인증에서는 각 요청에 포함된 토큰을 검증하여 인증 정보를 다시 구성할 수 있습니다.

```text
요청 A
   |
   | JWT 전달
   v
JWT 검증
   |
   v
사용자 인증


요청 B
   |
   | JWT 전달
   v
JWT 검증
   |
   v
사용자 인증
```

이처럼 JWT를 이용하면 요청마다 사용자 인증 정보를 복원할 수 있습니다.

#### 2. 서버 세션에 대한 의존도를 줄이기 위해

일반적인 세션 기반 인증에서는 서버가 로그인 상태를 저장합니다.

반면 JWT 기반 인증에서는 토큰에 포함된 정보와 서명을 통해 사용자를 식별할 수 있습니다.

이때 서버는 매 요청마다 세션 저장소에서 인증 정보를 가져오지 않아도 됩니다.

다만 JWT를 검증한 뒤에도 해당 요청을 처리하는 동안에는 사용자 인증 정보를 보관해야 합니다.

Spring Security에서는 이러한 역할을 `SecurityContextHolder`가 수행합니다.

여기서 중요한 차이가 있습니다.

**SecurityContextHolder에 인증 정보를 등록하는 것은 HTTP 세션을 생성하는 것과 동일하지 않습니다.**

이 부분은 뒤에서 자세히 살펴보겠습니다.

#### 3. Spring Security의 인증 및 인가 기능을 활용하기 위해

JWT를 직접 검증한 이후 사용자 정보를 단순히 요청 속성에 저장할 수도 있습니다.

예를 들어 다음과 같습니다.

```java
request.setAttribute("username", username);
```

하지만 이렇게 구현하면 Spring Security의 인증 및 인가 기능과 자연스럽게 연결되지 않습니다.

반면 `SecurityContextHolder`에 `Authentication` 객체를 등록하면 다음 기능을 활용할 수 있습니다.

```java
.anyRequest().authenticated()
```

```java
.requestMatchers("/admin/**").hasRole("ADMIN")
```

또한 Controller에서도 현재 인증된 사용자 정보를 조회할 수 있습니다.

따라서 JWT 검증 결과를 Spring Security가 이해할 수 있는 인증 객체로 변환하는 것이 중요합니다.

---

### 주요 특징

#### 1. OncePerRequestFilter 사용

Spring Framework는 사용자 정의 필터를 구현할 때 활용할 수 있는 `OncePerRequestFilter` 클래스를 제공합니다.

JWT 검증 필터는 이 클래스를 상속하여 구현할 수 있습니다.

```java
public class JWTFilter extends OncePerRequestFilter {

}
```

`OncePerRequestFilter`는 동일한 요청 디스패치에서 필터가 중복 실행되지 않도록 제어하는 기반 기능을 제공합니다.

일반적인 서블릿 `Filter`와 달리 다음 메서드를 구현합니다.

```java
protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException
```

개발자는 이 메서드 내부에 JWT 추출과 검증 로직을 작성하면 됩니다.

다만 비동기 처리나 ERROR 디스패치 등에서는 필터 동작 방식에 추가적인 설정이 필요할 수 있습니다.

따라서 `OncePerRequestFilter`라는 이름만으로 하나의 HTTP 요청 전체에서 모든 상황에 정확히 한 번만 실행된다고 단순화해서는 안 됩니다.

#### 2. 쿠키에서 JWT 추출

앞서 구현한 로그인 성공 핸들러에서는 다음 이름의 쿠키에 JWT를 저장했습니다.

```text
Authorization
```

따라서 JWT 검증 필터에서도 동일한 쿠키 이름을 사용해야 합니다.

```java
Cookie[] cookies = request.getCookies();
```

쿠키 목록을 조회한 뒤 이름이 `Authorization`인 쿠키를 찾습니다.

#### 3. JWTUtil을 통한 유효성 검증

JWT 검증 필터가 직접 서명 알고리즘을 구현할 필요는 없습니다.

앞서 작성한 `JWTUtil`을 활용하면 됩니다.

```java
Claims claims = jwtUtil.parseAndValidate(token);
```

이 메서드는 JWT의 서명과 만료 시간을 검증하고, 정상적인 토큰이라면 Claims를 반환합니다.

검증에 실패하면 예외가 발생합니다.

#### 4. 인증 객체 생성

JWT 검증에 성공했다면 토큰에 포함된 사용자 정보를 활용하여 인증 객체를 생성합니다.

이번에는 기존에 구현한 다음 클래스들을 재사용하겠습니다.

```text
UserDTO

CustomOAuth2User
```

이후 `UsernamePasswordAuthenticationToken`을 이용하여 인증된 사용자를 나타내는 객체를 생성합니다.

#### 5. SecurityContextHolder 등록

마지막으로 생성한 인증 객체를 `SecurityContextHolder`에 등록합니다.

```java
SecurityContextHolder.getContext()
        .setAuthentication(authentication);
```

이후 Spring Security의 인가 처리에서 해당 인증 정보를 활용할 수 있습니다.

---

### 예제

#### 1. 프로젝트 구조

기존 프로젝트에 JWT 검증 필터를 추가합니다.

```text
src/main/java/com/example/oauth2/
│
├── config/
│   └── SecurityConfig.java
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
├── handler/
│   └── CustomSuccessHandler.java
│
└── jwt/
    ├── JWTUtil.java
    └── JWTFilter.java
```

이번에 새롭게 구현할 클래스는 다음과 같습니다.

```text
JWTFilter.java
```

기존에 구현한 `JWTUtil`, `UserDTO`, `CustomOAuth2User`를 재사용하겠습니다.

#### 2. JWTFilter 기본 구조

먼저 JWT 검증 필터의 기본 구조를 작성합니다.

```java
package com.example.oauth2.jwt;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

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

        // JWT 검증 로직

        filterChain.doFilter(request, response);
    }
}
```

여기서 `JWTUtil`은 생성자 주입을 통해 전달받습니다.

```java
private final JWTUtil jwtUtil;
```

JWT 검증 필터는 이 객체를 이용해 JWT의 서명과 만료 시간을 검증합니다.

#### 3. FilterChain.doFilter()란?

다음 코드는 필터 구현에서 중요한 역할을 수행합니다.

```java
filterChain.doFilter(request, response);
```

이 메서드는 현재 필터의 작업을 마친 뒤 다음 필터 또는 최종 요청 처리 대상으로 요청을 전달합니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
Filter A
   |
   v
JWTFilter
   |
   v
Filter B
   |
   v
AuthorizationFilter
   |
   v
Controller
```

JWTFilter에서 `filterChain.doFilter()`를 호출하면 다음 필터로 요청 처리가 이어집니다.

반대로 호출하지 않으면 일반적으로 해당 요청은 다음 필터로 진행하지 않습니다.

따라서 JWT가 없는 요청과 정상 JWT가 있는 요청, 유효하지 않은 JWT가 있는 요청을 각각 어떻게 처리할지 명확하게 정의해야 합니다.

---

### 쿠키에서 JWT 추출

#### 1. request.getCookies()

브라우저가 다음과 같은 요청을 보냈다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
Cookie: Authorization=eyJhbGciOiJIUzI1NiJ9.example.signature
```

서버는 다음 메서드를 이용해 쿠키를 조회할 수 있습니다.

```java
Cookie[] cookies = request.getCookies();
```

반환되는 값은 쿠키 배열입니다.

각 쿠키에는 이름과 값이 포함되어 있습니다.

예를 들어 다음과 같은 쿠키가 전달될 수 있습니다.

```text
JSESSIONID=abc123

Authorization=<JWT>

theme=dark
```

따라서 쿠키 이름을 확인하고 `Authorization` 쿠키를 찾아야 합니다.

#### 2. Authorization 쿠키 검색

```java
String authorization = null;

Cookie[] cookies = request.getCookies();

if (cookies != null) {

    for (Cookie cookie : cookies) {

        if ("Authorization".equals(cookie.getName())) {

            authorization = cookie.getValue();
            break;
        }
    }
}
```

여기에서 중요한 부분은 다음과 같습니다.

```java
if ("Authorization".equals(cookie.getName()))
```

쿠키 이름이 `Authorization`인지 확인합니다.

일치하는 쿠키를 발견했다면 해당 값을 저장합니다.

```java
authorization = cookie.getValue();
```

이 값이 JWT 문자열입니다.

#### 3. 쿠키가 없는 경우

다음 코드를 살펴보겠습니다.

```java
Cookie[] cookies = request.getCookies();

for (Cookie cookie : cookies) {

}
```

이 코드는 쿠키가 존재한다는 전제에서 작성되었습니다.

하지만 모든 HTTP 요청에 쿠키가 포함되는 것은 아닙니다.

로그인하지 않은 사용자가 처음으로 서비스를 방문하거나, 브라우저에서 쿠키를 삭제한 경우에는 쿠키가 존재하지 않을 수 있습니다.

Servlet API에서 `request.getCookies()`는 쿠키가 없을 때 `null`을 반환할 수 있습니다.

따라서 `null` 여부를 확인하지 않고 반복문을 실행하면 `NullPointerException`이 발생할 수 있습니다.

이를 방지하기 위해 다음과 같이 처리해야 합니다.

```java
Cookie[] cookies = request.getCookies();

if (cookies == null) {

    return null;
}
```

이렇게 하면 쿠키가 없는 요청에서도 JWT 추출 과정이 안전하게 종료됩니다.

#### 4. JWT 추출 메서드 분리

쿠키 검색 기능을 별도의 메서드로 분리하겠습니다.

```java
private String resolveJwtFromCookie(
        HttpServletRequest request
) {

    Cookie[] cookies = request.getCookies();

    if (cookies == null) {
        return null;
    }

    for (Cookie cookie : cookies) {

        if ("Authorization".equals(cookie.getName())) {

            String token = cookie.getValue();

            if (token == null || token.isBlank()) {
                return null;
            }

            return token;
        }
    }

    return null;
}
```

이 메서드는 JWT 문자열을 반환하거나, JWT가 없다면 `null`을 반환합니다.

이렇게 분리하면 JWT 검증 필터가 토큰 추출 방식에 관한 세부 구현을 직접 다루지 않아도 됩니다.

---

### JWT가 없는 요청 처리

JWT 검증 필터에서 JWT를 찾지 못한 경우에는 다음과 같이 처리할 수 있습니다.

```java
String token = resolveJwtFromCookie(request);

if (token == null) {

    filterChain.doFilter(request, response);
    return;
}
```

여기서 주의해야 할 부분은 **JWT가 없다고 해서 항상 즉시 401 응답을 반환해야 하는 것은 아니라는 점**입니다.

예를 들어 다음 경로는 로그인하지 않은 사용자도 접근할 수 있어야 할 수 있습니다.

```text
/

 /api/public/products

 /oauth2/authorization/google
```

반면 다음 경로는 인증된 사용자만 접근하도록 설정할 수 있습니다.

```text
/api/users/me

/api/orders
```

따라서 JWT가 없는 요청은 다음 필터로 전달하고, 최종적인 접근 허용 여부를 Spring Security의 인가 설정에서 결정하도록 구성할 수 있습니다.

```java
.authorizeHttpRequests(auth -> auth
    .requestMatchers("/api/public/**").permitAll()
    .anyRequest().authenticated()
)
```

이러한 방식은 JWTFilter가 인증 정보를 구성하는 역할에 집중하고, AuthorizationFilter가 접근 권한을 판단하도록 책임을 분리할 수 있다는 장점이 있습니다.

---

### JWT 만료 및 서명 검증

#### 1. JWT 검증 과정

JWT를 추출했다면 서버는 해당 토큰이 신뢰할 수 있는지 검증해야 합니다.

대표적으로 다음 항목을 확인합니다.

| 항목 | 검증 내용 |
|---|---|
| 토큰 형식 | JWT가 올바른 구조를 가지는가 |
| 서명 | 서버가 신뢰하는 키로 서명되었는가 |
| 만료 시간 | 토큰 유효기간이 지나지 않았는가 |
| 클레임 | 필요한 사용자 정보가 존재하는가 |
| 발급자 | 신뢰하는 시스템에서 발급되었는가 |
| 수신 대상 | 현재 API에서 사용하도록 발급되었는가 |

이번 구현에서는 앞서 작성한 `JWTUtil`을 사용합니다.

#### 2. JWTUtil의 검증 메서드

이전 단계에서 다음과 같은 메서드를 구현했습니다.

```java
public Claims parseAndValidate(String token) {

    return Jwts.parser()
            .verifyWith(secretKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();
}
```

해당 코드는 JJWT 0.12.x 이후의 API 형태를 사용한 예시입니다.

`verifyWith()`는 JWT 서명 검증에 사용할 키를 설정합니다.

`parseSignedClaims()`는 서명된 JWT를 파싱하고 검증합니다.

검증이 정상적으로 완료되면 Claims를 반환합니다.

#### 3. 만료된 JWT의 처리

JWT가 이미 만료되었다면 JJWT는 `ExpiredJwtException`을 발생시킬 수 있습니다.

따라서 다음과 같이 직접 만료 시각을 비교하는 코드만 작성해서는 정상적인 만료 처리를 보장할 수 없습니다.

```java
return Jwts.parser()
        .verifyWith(secretKey)
        .build()
        .parseSignedClaims(token)
        .getPayload()
        .getExpiration()
        .before(new Date());
```

만료된 JWT에 대해서는 `getExpiration()`에 도달하기 전에 예외가 발생할 수 있기 때문입니다.

따라서 JWT 검증은 다음과 같이 예외를 처리하는 방식이 적절합니다.

```java
try {

    Claims claims = jwtUtil.parseAndValidate(token);

    // 정상 JWT 처리

} catch (ExpiredJwtException e) {

    // 만료된 JWT 처리

} catch (JwtException e) {

    // 잘못된 JWT 처리
}
```

JWT가 만료되거나 서명 검증에 실패했다면 해당 토큰을 기반으로 인증 객체를 생성해서는 안 됩니다.

---

### JWT에서 사용자 정보 추출

#### 1. JWT Payload 구조

앞서 `JWTUtil`에서는 다음과 같은 사용자 정보를 JWT에 포함했습니다.

```json
{
  "username": "google_123456789",
  "role": "ROLE_USER",
  "iat": 1735689600,
  "exp": 1735693200
}
```

여기서 자체 서비스에서 필요한 정보는 다음 두 가지입니다.

```text
username

role
```

`username`은 사용자를 식별하기 위한 값입니다.

`role`은 사용자의 권한을 나타냅니다.

#### 2. 검증된 Claims에서 정보 조회

JWT의 유효성 검증이 완료되었다면 다음과 같이 정보를 조회할 수 있습니다.

```java
Claims claims = jwtUtil.parseAndValidate(token);

String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

여기서는 JWT를 한 번만 파싱하고 필요한 정보를 모두 조회합니다.

이 방식은 다음과 같이 각각의 Getter가 JWT를 다시 파싱하는 방식보다 효율적입니다.

```java
String username = jwtUtil.getUsername(token);

String role = jwtUtil.getRole(token);
```

`getUsername()`과 `getRole()`이 각각 내부적으로 JWT를 파싱한다면 동일한 JWT에 대한 검증 작업이 중복될 수 있습니다.

따라서 인증 필터에서는 검증된 Claims를 재사용하는 것이 좋습니다.

---

### UserDTO 생성

#### 1. 왜 UserDTO를 생성하는가?

JWT 검증에 성공했다면 Spring Security에서 사용할 사용자 객체를 생성해야 합니다.

앞서 OAuth2 로그인 과정에서 `UserDTO`를 이용해 사용자 정보를 구성했습니다.

이번에도 동일한 DTO를 재사용할 수 있습니다.

```java
UserDTO userDTO = new UserDTO();

userDTO.setUsername(username);

userDTO.setRole(role);
```

여기에서 `username`과 `role`은 검증된 JWT에서 추출한 값입니다.

#### 2. UserDTO의 역할

기존 `UserDTO`는 다음과 같은 구조입니다.

```java
@Getter
@Setter
public class UserDTO {

    private String role;

    private String name;

    private String username;
}
```

JWT에는 이번 예제에서 이름이 포함되어 있지 않으므로 `name`은 설정하지 않습니다.

이러한 구현에서는 인증 객체의 표시 이름이 필요한 경우 추가적인 정보 조회가 필요할 수 있습니다.

예를 들어 사용자 프로필 화면을 제공해야 한다면 JWT의 정보만 사용하는 것이 아니라 자체 회원 DB에서 최신 사용자 정보를 조회하는 것이 적절할 수 있습니다.

---

### CustomOAuth2User 생성

#### 1. 기존 인증 객체 재사용

앞서 소셜 로그인 사용자 정보를 Spring Security에서 처리하기 위해 `CustomOAuth2User`를 구현했습니다.

```java
public class CustomOAuth2User implements OAuth2User {
}
```

이 객체는 사용자 식별자와 권한을 제공하는 역할을 수행합니다.

따라서 JWT 검증 이후에도 이를 재사용할 수 있습니다.

```java
CustomOAuth2User customOAuth2User =
        new CustomOAuth2User(
                userDTO,
                Map.of()
        );
```

여기서는 앞서 구현했던 두 개의 인자를 받는 생성자를 사용합니다.

첫 번째 인자는 자체 사용자 정보입니다.

```java
userDTO
```

두 번째 인자는 OAuth2 사용자 속성입니다.

```java
Map.of()
```

JWT 검증 과정에서는 외부 OAuth2 제공자의 원본 사용자 속성을 다시 가져온 것이 아니므로 빈 Map을 전달합니다.

이 방식은 기존에 구현한 `CustomOAuth2User`의 구조를 유지하면서 인증 과정에 필요한 사용자 정보를 생성하기 위한 예시입니다.

#### 2. CustomOAuth2User의 권한

기존 클래스에서는 다음과 같이 권한을 반환했습니다.

```java
@Override
public Collection<? extends GrantedAuthority> getAuthorities() {

    return List.of(
            new SimpleGrantedAuthority(userDTO.getRole())
    );
}
```

따라서 JWT에서 추출한 `ROLE_USER` 또는 `ROLE_ADMIN` 같은 권한을 Spring Security가 사용할 수 있습니다.

다만 실제 서비스에서는 JWT에 포함된 권한이 현재 사용자의 최신 권한과 일치하는지 고려해야 합니다.

JWT를 발급한 이후 DB에서 권한이 변경되었다면 기존 토큰에는 변경 전 권한이 남아 있을 수 있기 때문입니다.

---

### Authentication 객체 생성

#### 1. Authentication이란?

`Authentication`은 Spring Security에서 인증된 사용자와 권한 정보를 표현하는 핵심 인터페이스입니다.

대표적으로 다음 정보를 가지고 있습니다.

| 정보 | 설명 |
|---|---|
| principal | 인증된 사용자 |
| credentials | 인증에 사용된 비밀 정보 |
| authorities | 사용자의 권한 |
| authenticated | 인증 여부 |
| details | 인증 요청과 관련된 부가 정보 |

JWT 검증이 완료되었다면 해당 사용자에 대한 인증 객체를 생성할 수 있습니다.

#### 2. UsernamePasswordAuthenticationToken 사용

Spring Security에서는 다음과 같은 클래스를 제공합니다.

```java
UsernamePasswordAuthenticationToken
```

이 클래스는 일반적인 사용자 이름과 비밀번호 인증에서 많이 사용됩니다.

하지만 이미 검증된 JWT를 바탕으로 인증된 사용자 객체를 표현하는 데도 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
Authentication authentication =
        UsernamePasswordAuthenticationToken.authenticated(
                customOAuth2User,
                null,
                customOAuth2User.getAuthorities()
        );
```

각 인자의 역할은 다음과 같습니다.

| 인자 | 설명 |
|---|---|
| customOAuth2User | 인증된 사용자 Principal |
| null | 비밀번호 등 인증 자격 증명을 별도로 보관하지 않음 |
| getAuthorities() | 사용자에게 부여된 권한 |

여기에서 중요한 점은 JWT 검증이 완료된 이후에만 인증된 토큰을 생성해야 한다는 것입니다.

#### 3. JWT 검증에 성공했다고 Authentication이 자동으로 생성되지는 않는다

JWT 검증과 Spring Security 인증은 서로 연결되어 있지만 동일한 작업은 아닙니다.

JWT의 서명과 만료 시간이 정상이라는 것은 해당 토큰이 암호학적으로 유효하다는 의미입니다.

반면 Spring Security에서 인증된 사용자를 인식하려면 `Authentication` 객체가 필요합니다.

따라서 다음과 같은 흐름이 필요합니다.

```text
JWT 검증 성공
      |
      v
Claims 반환
      |
      v
UserDTO 생성
      |
      v
CustomOAuth2User 생성
      |
      v
Authentication 생성
```

---

### SecurityContextHolder에 인증 정보 등록

#### 1. SecurityContextHolder란?

`SecurityContextHolder`는 Spring Security가 현재 실행 흐름의 보안 컨텍스트에 접근하기 위해 사용하는 클래스입니다.

일반적인 Servlet 기반 애플리케이션에서는 기본적으로 ThreadLocal 전략을 사용할 수 있습니다.

따라서 요청을 처리하는 실행 흐름에서 인증 정보를 조회할 수 있습니다.

대표적인 구조는 다음과 같습니다.

```text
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
          |
          +-- Authenticated
```

#### 2. 인증 객체 등록

인증 객체를 생성했다면 다음과 같이 등록할 수 있습니다.

```java
SecurityContextHolder.getContext()
        .setAuthentication(authentication);
```

또는 새로운 SecurityContext를 생성하여 등록할 수 있습니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

두 번째 방식은 새로운 보안 컨텍스트를 명시적으로 생성하여 인증 정보를 등록합니다.

이렇게 하면 기존 SecurityContext 객체를 직접 변경하는 대신 새로운 객체를 사용할 수 있습니다.

#### 3. SecurityContext와 HTTP 세션의 차이

여기서 반드시 이해해야 할 중요한 개념이 있습니다.

**SecurityContextHolder에 Authentication을 등록하는 것은 HTTP 세션을 생성한다는 의미가 아닙니다.**

HTTP 세션은 서버가 여러 요청에 걸쳐 사용자 상태를 유지하기 위해 사용하는 저장 수단입니다.

반면 SecurityContext는 현재 인증된 사용자의 보안 정보를 표현하는 객체입니다.

이 둘은 함께 사용될 수 있지만 항상 함께 사용되는 것은 아닙니다.

| 구분 | SecurityContext | HTTP Session |
|---|---|---|
| 주요 목적 | 현재 인증 정보 보관 | 여러 요청 사이의 상태 유지 |
| 저장 위치 | 보안 컨텍스트 관리 전략에 따라 결정 | 서버 측 세션 저장소 |
| 생명주기 | 요청 처리 흐름과 연관될 수 있음 | 세션 정책에 따라 유지 |
| Stateless 사용 | 가능 | 일반적으로 인증 상태 저장에 사용하지 않음 |
| JWT 인증 | 요청마다 새로 구성 가능 | 필수 아님 |

따라서 JWT 기반 Stateless 인증에서는 요청이 들어올 때마다 JWT를 검증하고 SecurityContext를 구성하는 방식으로 동작할 수 있습니다.

이러한 방식에서는 인증 상태를 HTTP 세션에 영구적으로 저장하지 않아도 됩니다.

#### 4. 요청이 종료되면 어떻게 되는가?

JWT 기반 Stateless 인증에서는 다음과 같은 흐름을 사용합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant F as JWTFilter
    participant S as SecurityContextHolder
    participant A as API

    C->>F: JWT 포함 HTTP 요청

    F->>F: JWT 검증

    F->>S: Authentication 등록

    F->>A: 요청 전달

    A->>S: 현재 인증 사용자 조회

    S-->>A: Authentication 반환

    A-->>C: API 응답

    Note over S: 요청 종료 시 컨텍스트 정리
```

Spring Security의 보안 컨텍스트 관련 필터는 요청 처리 과정에서 SecurityContext를 관리하고, 요청 처리 종료 시 정리하는 역할을 수행합니다.

따라서 적절한 Stateless 설정에서는 다음 요청이 들어왔을 때 이전 요청의 인증 정보를 그대로 재사용하지 않습니다.

다음 요청에서도 유효한 JWT가 전달되어야 인증 정보를 다시 구성할 수 있습니다.

---

### JWTFilter 전체 코드

지금까지 살펴본 내용을 하나의 클래스로 구현하겠습니다.

이번 코드는 앞서 구현한 `JWTUtil`, `UserDTO`, `CustomOAuth2User`를 재사용하며, JJWT 0.12.x 이후의 검증 API를 기준으로 작성했습니다.

기존 구현에서 발생할 수 있는 오류를 줄이기 위해 쿠키 검증, JWT 예외 처리, 필수 클레임 검증을 추가했습니다.

```java
package com.example.oauth2.jwt;

import com.example.oauth2.dto.CustomOAuth2User;
import com.example.oauth2.dto.UserDTO;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;

public class JWTFilter extends OncePerRequestFilter {

    private static final String COOKIE_NAME = "Authorization";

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

        // 1. 쿠키에서 JWT 추출
        String token = resolveJwtFromCookie(request);

        // 2. JWT가 없는 경우 다음 필터로 전달
        if (token == null) {

            filterChain.doFilter(request, response);
            return;
        }

        try {

            // 3. JWT 서명 및 만료 시간 검증
            Claims claims = jwtUtil.parseAndValidate(token);

            // 4. JWT에서 사용자 정보 추출
            String username =
                    claims.get("username", String.class);

            String role =
                    claims.get("role", String.class);

            // 5. 필수 사용자 정보 검증
            if (username == null || username.isBlank()
                    || role == null || role.isBlank()) {

                response.sendError(
                        HttpServletResponse.SC_UNAUTHORIZED,
                        "Invalid authentication token"
                );

                return;
            }

            // 6. UserDTO 생성
            UserDTO userDTO = new UserDTO();

            userDTO.setUsername(username);
            userDTO.setRole(role);

            // 7. 인증 Principal 생성
            CustomOAuth2User customOAuth2User =
                    new CustomOAuth2User(
                            userDTO,
                            Map.of()
                    );

            // 8. Spring Security 인증 객체 생성
            Authentication authentication =
                    UsernamePasswordAuthenticationToken.authenticated(
                            customOAuth2User,
                            null,
                            customOAuth2User.getAuthorities()
                    );

            // 9. SecurityContext 생성
            SecurityContext context =
                    SecurityContextHolder.createEmptyContext();

            context.setAuthentication(authentication);

            // 10. 인증 정보를 SecurityContextHolder에 등록
            SecurityContextHolder.setContext(context);

        } catch (ExpiredJwtException e) {

            // 만료된 JWT
            response.sendError(
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Authentication token expired"
            );

            return;

        } catch (JwtException | IllegalArgumentException e) {

            // 서명 오류, 형식 오류 등
            response.sendError(
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid authentication token"
            );

            return;
        }

        // 11. 정상 인증 후 다음 필터로 전달
        filterChain.doFilter(request, response);
    }

    private String resolveJwtFromCookie(
            HttpServletRequest request
    ) {

        Cookie[] cookies = request.getCookies();

        if (cookies == null) {
            return null;
        }

        for (Cookie cookie : cookies) {

            if (COOKIE_NAME.equals(cookie.getName())) {

                String token = cookie.getValue();

                if (token == null || token.isBlank()) {
                    return null;
                }

                return token;
            }
        }

        return null;
    }
}
```

이 코드의 핵심은 JWT를 단순히 파싱하는 것이 아니라 **JWT 검증 결과를 Spring Security의 인증 정보로 연결한다는 점**입니다.

다만 실제 운영 환경에서는 JWT 발급자, 수신 대상, 토큰 종류, 계정 상태 등에 대한 추가 검증도 필요할 수 있습니다.

---

### JWTFilter 내부 동작 분석

#### 1. JWT 추출

```java
String token = resolveJwtFromCookie(request);
```

클라이언트가 전달한 쿠키 중 `Authorization` 쿠키를 찾습니다.

JWT가 존재하지 않는다면 `null`을 반환합니다.

#### 2. JWT가 없는 요청

```java
if (token == null) {

    filterChain.doFilter(request, response);
    return;
}
```

JWT가 없다면 인증 객체를 생성하지 않고 다음 필터로 요청을 전달합니다.

이후 Spring Security의 인가 설정에 따라 요청을 허용하거나 거부합니다.

#### 3. JWT 유효성 검증

```java
Claims claims = jwtUtil.parseAndValidate(token);
```

JWT의 서명과 만료 시간 등을 검증합니다.

검증에 성공하면 Claims를 반환합니다.

#### 4. 사용자 정보 조회

```java
String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

검증된 JWT에서 사용자 식별자와 권한을 가져옵니다.

#### 5. 인증 사용자 객체 생성

```java
UserDTO userDTO = new UserDTO();

userDTO.setUsername(username);
userDTO.setRole(role);

CustomOAuth2User customOAuth2User =
        new CustomOAuth2User(
                userDTO,
                Map.of()
        );
```

Spring Security에서 사용할 사용자 Principal을 생성합니다.

#### 6. Authentication 생성

```java
Authentication authentication =
        UsernamePasswordAuthenticationToken.authenticated(
                customOAuth2User,
                null,
                customOAuth2User.getAuthorities()
        );
```

JWT 검증에 성공한 사용자를 인증된 사용자로 표현합니다.

#### 7. SecurityContext 등록

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

현재 요청을 처리하는 동안 Spring Security가 해당 인증 정보를 사용할 수 있도록 등록합니다.

#### 8. 다음 필터 실행

```java
filterChain.doFilter(request, response);
```

정상적인 인증 정보를 구성했다면 이후 필터로 요청을 전달합니다.

이후 인가 처리에서 사용자의 권한을 확인하고 요청을 허용할 수 있습니다.

---

### SecurityConfig에 JWTFilter 등록

#### 1. 필터를 등록해야 하는 이유

`JWTFilter` 클래스를 생성했다고 해서 Spring Security가 자동으로 해당 필터를 실행하는 것은 아닙니다.

JWT 검증 필터를 Spring Security의 필터 체인에 등록해야 합니다.

Spring Security에서는 다음 메서드를 사용할 수 있습니다.

```java
addFilterBefore()
```

이 메서드는 지정한 필터보다 앞에 사용자 정의 필터를 배치합니다.

#### 2. JWTFilter 등록

이번에는 다음과 같이 등록하겠습니다.

```java
http.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
);
```

이 설정은 JWTFilter를 `UsernamePasswordAuthenticationFilter`보다 앞에 배치합니다.

여기서 중요한 점은 필터를 앞에 등록한다는 사실 자체보다 **JWT 인증 정보를 인가 처리 이전에 구성할 수 있도록 배치한다는 점**입니다.

#### 3. 기존 SecurityConfig와 연결

기존 OAuth2 로그인 구성에 JWTFilter를 추가하면 다음과 같은 형태가 됩니다.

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

@Configuration
@RequiredArgsConstructor
public class SecurityConfig {

    private final JWTUtil jwtUtil;

    private final CustomOAuth2UserService customOAuth2UserService;

    private final CustomSuccessHandler customSuccessHandler;

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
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

            .oauth2Login(oauth2 -> oauth2

                .userInfoEndpoint(userInfo -> userInfo
                    .userService(customOAuth2UserService)
                )

                .successHandler(customSuccessHandler)
            );

        // JWT 검증 필터 등록
        http.addFilterBefore(
                new JWTFilter(jwtUtil),
                UsernamePasswordAuthenticationFilter.class
        );

        return http.build();
    }
}
```

위 코드는 기존 OAuth2 로그인 구조에 JWTFilter를 추가하는 방법을 보여주는 기본 예시입니다.

`JWTFilter`는 인증 정보를 구성하고, Spring Security의 인가 설정은 인증된 사용자가 해당 경로에 접근할 수 있는지 판단합니다.

다만 위 코드는 필터 연결을 설명하기 위한 단일 필터 체인 구성입니다.

실제 JWT 기반 Stateless API 인증과 OAuth2 로그인 과정의 상태 관리를 분리하려면 추가적인 설계가 필요합니다.

특히 다음 부분을 구분해야 합니다.

- OAuth2 로그인 과정에서 사용하는 임시 인증 요청 정보
- JWT 기반 API 요청에서 사용하는 인증 정보
- HTTP 세션에 저장되는 인증 상태

이를 모두 동일한 설정으로 처리하는 것은 예상하지 못한 문제를 발생시킬 수 있습니다.

---

### 구조

#### 1. OAuth2 로그인부터 JWT 인증까지 전체 구조

```mermaid
flowchart TD
    A["사용자"] --> B["OAuth2 로그인 요청"]

    B --> C["네이버 / 구글 인증 서버"]

    C --> D["OAuth2 인증 성공"]

    D --> E["CustomOAuth2UserService"]

    E --> F["자체 회원 DB 조회"]

    F --> G["CustomOAuth2User 생성"]

    G --> H["CustomSuccessHandler"]

    H --> I["JWTUtil.createJwt()"]

    I --> J["JWT 발급"]

    J --> K["HttpOnly 쿠키 저장"]

    K --> L["브라우저 API 요청"]

    L --> M["JWTFilter"]

    M --> N["JWTUtil.parseAndValidate()"]

    N --> O{"JWT 유효성 검증"}

    O -->|실패| P["401 Unauthorized"]

    O -->|성공| Q["UserDTO 생성"]

    Q --> R["CustomOAuth2User 생성"]

    R --> S["Authentication 생성"]

    S --> T["SecurityContextHolder 등록"]

    T --> U["AuthorizationFilter"]

    U --> V{"접근 권한 확인"}

    V -->|허용| W["Controller 실행"]

    V -->|거부| X["403 Forbidden"]
```

이 구조에서 인증과 인가의 차이를 확인할 수 있습니다.

JWTFilter는 사용자가 누구인지 확인하는 인증 처리에 관여합니다.

반면 AuthorizationFilter는 해당 사용자가 요청한 리소스에 접근할 권한이 있는지 확인합니다.

#### 2. JWT 검증 시퀀스

```mermaid
sequenceDiagram
    participant C as Client
    participant F as JWTFilter
    participant J as JWTUtil
    participant S as SecurityContextHolder
    participant A as AuthorizationFilter
    participant API as Controller

    C->>F: JWT 포함 API 요청

    F->>F: 쿠키에서 Authorization 조회

    alt JWT 없음
        F->>A: 인증 없이 다음 필터로 전달

        A->>A: 접근 정책 확인

    else JWT 존재
        F->>J: parseAndValidate(token)

        alt 검증 실패
            J-->>F: JWT 검증 예외

            F-->>C: 401 Unauthorized

        else 검증 성공
            J-->>F: Claims 반환

            F->>F: username 및 role 조회

            F->>F: CustomOAuth2User 생성

            F->>F: Authentication 생성

            F->>S: 인증 객체 등록

            F->>A: 요청 전달

            A->>A: 권한 확인

            alt 권한 있음
                A->>API: 요청 전달

                API-->>C: 정상 응답

            else 권한 없음
                A-->>C: 403 Forbidden
            end
        end
    end
```

---

### 인증된 사용자 정보 조회

#### 1. Controller에서 Authentication 사용

JWT 검증 필터에서 인증 정보를 등록했다면 Controller에서도 해당 정보를 조회할 수 있습니다.

예를 들어 다음과 같은 API를 구현할 수 있습니다.

```java
package com.example.oauth2.controller;

import com.example.oauth2.dto.CustomOAuth2User;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class UserController {

    @GetMapping("/api/users/me")
    public Map<String, String> getCurrentUser(
            Authentication authentication
    ) {

        CustomOAuth2User user =
                (CustomOAuth2User) authentication.getPrincipal();

        return Map.of(
                "username",
                user.getUsername()
        );
    }
}
```

사용자가 정상적인 JWT를 전달했다면 Spring Security는 인증된 사용자의 Principal을 제공할 수 있습니다.

이후 자체 회원 식별자를 조회할 수 있습니다.

#### 2. @AuthenticationPrincipal 활용

다음과 같은 방식으로도 인증된 사용자 정보를 받을 수 있습니다.

```java
@GetMapping("/api/users/me")
public Map<String, String> getCurrentUser(
        @AuthenticationPrincipal CustomOAuth2User user
) {

    return Map.of(
            "username",
            user.getUsername()
    );
}
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.security.core.annotation.AuthenticationPrincipal;
```

이 방식을 사용하면 Controller에서 직접 `SecurityContextHolder`를 호출하지 않아도 됩니다.

따라서 애플리케이션 코드가 보안 컨텍스트의 세부 접근 방식에 직접 의존하는 것을 줄일 수 있습니다.

---

### 실무에서의 활용

#### 1. JWT가 없는 요청과 잘못된 JWT가 있는 요청을 구분한다

JWT가 없는 요청과 유효하지 않은 JWT가 있는 요청은 다릅니다.

JWT가 없는 요청은 인증이 필요하지 않은 공개 API일 수 있습니다.

따라서 다음 필터로 전달하고 인가 정책에서 판단할 수 있습니다.

반면 잘못된 JWT가 전달된 경우에는 인증 정보가 유효하지 않다는 사실을 확인한 상태입니다.

이러한 경우에는 인증 실패로 처리하는 것이 적절합니다.

예를 들어 다음과 같이 구분할 수 있습니다.

| 요청 상태 | 처리 |
|---|---|
| JWT 없음 | 다음 필터로 전달 |
| JWT 정상 | 인증 객체 생성 |
| JWT 만료 | 401 응답 |
| JWT 서명 오류 | 401 응답 |
| JWT 형식 오류 | 401 응답 |
| 필수 클레임 누락 | 401 응답 |

이렇게 구분하면 공개 API와 보호된 API를 함께 운영하기 편리합니다.

#### 2. getCookies()의 null을 반드시 처리한다

쿠키를 사용하는 JWT 인증에서는 다음과 같은 코드가 자주 등장합니다.

```java
Cookie[] cookies = request.getCookies();
```

하지만 쿠키가 없는 요청에서는 `null`이 반환될 수 있습니다.

따라서 다음 코드는 위험합니다.

```java
for (Cookie cookie : cookies) {

}
```

로그인하지 않은 사용자가 서비스를 방문하는 것만으로 서버 오류가 발생할 수 있기 때문입니다.

실제 구현에서는 반드시 null 여부를 확인해야 합니다.

#### 3. HttpOnly 쿠키와 Authorization 헤더를 혼동하지 않는다

다음 두 요청은 서로 다른 방식입니다.

첫 번째는 쿠키 기반 인증입니다.

```http
GET /api/users/me HTTP/1.1
Cookie: Authorization=<JWT>
```

두 번째는 Bearer Token 기반 인증입니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <JWT>
```

쿠키 이름이 `Authorization`이라고 해서 Spring Security가 자동으로 Bearer Token으로 인식하는 것은 아닙니다.

따라서 JWTFilter에서는 실제 사용하는 전달 방식에 맞춰 JWT를 추출해야 합니다.

이번 구현은 쿠키 기반 인증을 사용하므로 `request.getCookies()`에서 JWT를 조회합니다.

#### 4. SecurityContextHolder와 HTTP 세션을 구분한다

Stateless 인증 구조에서도 SecurityContextHolder는 사용할 수 있습니다.

JWT를 검증하여 Authentication을 등록하는 것은 현재 요청을 처리하는 동안 사용자 정보를 활용하기 위한 작업입니다.

반면 HTTP 세션은 여러 요청에 걸쳐 상태를 유지하는 저장 수단입니다.

따라서 다음 코드를 사용한다고 해서 반드시 서버 세션이 생성되는 것은 아닙니다.

```java
SecurityContextHolder.getContext()
        .setAuthentication(authentication);
```

이 차이를 이해해야 JWT 기반 인증 시스템의 동작을 정확하게 설명할 수 있습니다.

#### 5. OAuth2 로그인에 무조건 STATELESS를 적용하지 않는다

JWT 기반 인증에서는 다음과 같은 설정을 사용하는 경우가 많습니다.

```java
.sessionManagement(session -> session
    .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
)
```

하지만 OAuth2 로그인에서는 인증 요청과 Callback 요청 사이의 상태 정보를 관리해야 합니다.

Spring Security의 기본 OAuth2 로그인 구성은 인증 요청 정보를 HTTP 세션에 저장하는 방식을 사용할 수 있습니다.

따라서 모든 요청에 `STATELESS`를 무조건 적용하면 OAuth2 인증 요청 정보를 찾지 못하는 문제가 발생할 수 있습니다.

실제 서비스에서는 OAuth2 로그인 요청과 JWT 기반 API 요청을 서로 다른 SecurityFilterChain으로 분리하는 방식을 고려할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
SecurityFilterChain 1
    |
    |-- /api/**
    |
    |-- JWT 인증
    |
    |-- Stateless
    |
    └-- API 인가


SecurityFilterChain 2
    |
    |-- /oauth2/**
    |
    |-- /login/oauth2/**
    |
    |-- OAuth2 로그인
    |
    └-- 인증 요청 상태 관리
```

이렇게 구성하면 JWT 기반 API 인증의 Stateless 특성을 유지하면서 OAuth2 로그인 과정에 필요한 상태를 별도로 관리할 수 있습니다.

다만 두 필터 체인 사이의 쿠키 정책, CSRF 설정, 리다이렉트 처리 및 인증 성공 이후 상태 전환을 함께 설계해야 합니다.

#### 6. 쿠키 기반 JWT 인증에서는 CSRF를 고려한다

JWT를 사용한다고 해서 모든 CSRF 공격을 자동으로 방지할 수 있는 것은 아닙니다.

이번 구현에서는 JWT를 쿠키에 저장했습니다.

브라우저는 쿠키 정책에 따라 요청에 인증 쿠키를 자동으로 포함할 수 있습니다.

따라서 공격자가 사용자의 브라우저를 이용해 의도하지 않은 요청을 보내는 상황을 고려해야 합니다.

특히 상태를 변경하는 API에서는 CSRF 방어가 필요할 수 있습니다.

대표적인 대응 방법에는 CSRF Token 검증, SameSite 쿠키 정책, Origin 검증 등이 있습니다.

따라서 쿠키 기반 인증에서는 Spring Security의 CSRF 설정을 무조건 비활성화하는 것을 피하는 것이 좋습니다.

#### 7. JWT의 권한 정보가 항상 최신 상태는 아니다

JWT에 다음과 같은 권한이 포함되어 있다고 가정하겠습니다.

```json
{
  "username": "google_123456789",
  "role": "ROLE_ADMIN"
}
```

이후 관리자가 해당 사용자의 권한을 `ROLE_USER`로 변경했습니다.

하지만 기존 JWT에는 여전히 `ROLE_ADMIN`이 남아 있을 수 있습니다.

JWT 검증 필터에서 서명과 만료 시간만 확인한다면 기존 권한으로 인증 객체가 생성될 수 있습니다.

따라서 권한 변경 사항을 즉시 반영해야 하는 서비스라면 추가적인 정책이 필요합니다.

대표적으로 다음과 같은 방법을 고려할 수 있습니다.

- Access Token의 유효기간 단축
- 민감한 API에서 DB 권한 재조회
- 사용자별 토큰 버전 관리
- 토큰 폐기 목록 관리
- 권한 변경 시 기존 Refresh Token 폐기

이러한 전략은 Stateless 인증의 장점과 보안 요구사항 사이에서 선택해야 하는 설계 요소입니다.

#### 8. JWT 검증 결과를 무조건 신뢰하지 않는다

JWT 서명 검증에 성공했다고 해서 해당 사용자의 서비스 이용을 항상 허용해야 하는 것은 아닙니다.

예를 들어 계정이 정지되었거나 탈퇴 처리된 경우에도 기존 JWT가 만료되지 않았을 수 있습니다.

따라서 서비스 정책에 따라 다음 정보를 추가로 확인해야 할 수 있습니다.

```text
회원 상태

계정 정지 여부

강제 로그아웃 여부

토큰 폐기 여부

최신 권한
```

특히 금융, 결제, 관리자 기능처럼 보안 요구사항이 높은 서비스에서는 JWT의 암호학적 유효성과 실제 서비스 이용 권한을 구분해야 합니다.

#### 9. JWT를 한 번만 파싱한다

다음과 같은 코드를 사용하면 동일한 JWT를 여러 번 파싱할 수 있습니다.

```java
String username = jwtUtil.getUsername(token);

String role = jwtUtil.getRole(token);
```

각 메서드 내부에서 JWT를 검증한다면 중복 작업이 발생하기 때문입니다.

따라서 다음과 같이 한 번만 파싱하는 것이 좋습니다.

```java
Claims claims = jwtUtil.parseAndValidate(token);

String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

이 방식은 서명 검증 작업의 중복을 줄이고 코드의 흐름을 명확하게 만듭니다.

#### 10. 인증 필터에서 불필요한 DB 조회를 최소화한다

JWT의 장점 중 하나는 서명과 클레임을 통해 사용자를 식별할 수 있다는 점입니다.

하지만 JWT 검증 필터에서 매 요청마다 DB를 조회한다면 성능 측면에서 기대했던 효과가 줄어들 수 있습니다.

따라서 서비스의 보안 요구사항에 맞게 DB 조회 여부를 결정해야 합니다.

예를 들어 일반적인 조회 API에서는 JWT 검증만 수행하고, 관리자 API에서는 최신 회원 상태와 권한을 추가로 검증하는 방식을 고려할 수 있습니다.

다만 검증 기준이 API마다 지나치게 달라지면 보안 정책의 일관성이 떨어질 수 있으므로 중앙화된 정책 관리가 중요합니다.

#### 11. JWT 검증 실패 로그에 토큰 원문을 출력하지 않는다

JWT는 인증에 사용되는 중요한 정보입니다.

따라서 다음과 같이 JWT 원문을 로그에 출력하는 방식은 피해야 합니다.

```java
log.info("JWT={}", token);
```

JWT가 로그 저장소에 남으면 인증 정보가 유출될 위험이 있습니다.

대신 다음과 같이 실패 유형을 중심으로 기록할 수 있습니다.

```java
log.warn("JWT validation failed. reason=expired");
```

운영 환경에서는 실패 원인과 사용자 식별 정보를 기록할 때 개인정보와 보안 정책도 함께 고려해야 합니다.

#### 12. JWTFilter는 Spring Security 필터 체인에 한 번만 등록한다

JWTFilter를 다음과 같이 등록했다고 가정하겠습니다.

```java
http.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
);
```

이때 동일한 필터를 별도의 Servlet Filter로도 자동 등록하면 예상하지 못한 중복 실행 문제가 발생할 수 있습니다.

예를 들어 JWTFilter에 `@Component`를 추가하고, 동시에 SecurityFilterChain에 직접 등록하는 상황을 주의해야 합니다.

따라서 필터 등록 책임을 명확하게 정의해야 합니다.

이번 예제에서는 JWTFilter에 `@Component`를 사용하지 않고, SecurityConfig에서 직접 생성하여 등록했습니다.

#### 13. 인증 실패와 인가 실패를 구분한다

JWT 기반 인증에서 자주 사용하는 HTTP 상태 코드는 401과 403입니다.

하지만 두 코드는 의미가 다릅니다.

| 상태 코드 | 의미 | 예시 |
|---|---|---|
| 401 Unauthorized | 인증 실패 | JWT 만료, 서명 오류, 보호된 API에 토큰 없음 |
| 403 Forbidden | 인가 실패 | 일반 사용자가 관리자 API에 접근 |

예를 들어 JWT가 유효하지 않다면 401 응답을 반환할 수 있습니다.

반면 JWT가 유효하고 인증도 완료되었지만 필요한 권한이 없다면 403 응답이 적절합니다.

이러한 구분은 프론트엔드의 인증 실패 처리에도 중요합니다.

401 응답을 받으면 재로그인이나 토큰 갱신을 시도할 수 있습니다.

403 응답을 받으면 사용자에게 접근 권한이 없다는 사실을 안내할 수 있습니다.

단, 실제 응답 코드는 Spring Security의 `AuthenticationEntryPoint`와 `AccessDeniedHandler` 설정에 따라 달라질 수 있습니다.

#### 14. 인증 필터의 책임을 최소화한다

JWTFilter에 회원 조회, 회원가입, 토큰 발급, 권한 변경 등의 기능을 모두 구현하면 책임이 지나치게 커질 수 있습니다.

JWTFilter의 핵심 책임은 다음과 같이 제한하는 것이 좋습니다.

```text
JWT 추출
    |
    v
JWT 검증
    |
    v
인증 정보 구성
    |
    v
SecurityContext 등록
```

회원가입이나 회원 정보 변경은 별도의 서비스에서 처리하도록 구성하는 것이 적절합니다.

이렇게 하면 JWT 검증 로직과 비즈니스 로직을 분리할 수 있습니다.

#### 15. 여러 인증 방식을 지원할 때 필터 체인을 분리한다

서비스 규모가 커지면 하나의 서버에서 여러 인증 방식을 동시에 사용할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
/api/**
    |
    └── JWT 인증


/admin/**
    |
    └── 별도의 관리자 인증


/oauth2/**
    |
    └── OAuth2 로그인


/actuator/health
    |
    └── 인증 없이 상태 확인
```

모든 요청을 하나의 SecurityFilterChain에서 처리하는 방식도 가능하지만, 인증 정책이 복잡해지면 관리가 어려워질 수 있습니다.

이러한 환경에서는 `securityMatcher()`와 `@Order`를 활용하여 여러 SecurityFilterChain을 구성하는 방법을 고려할 수 있습니다.

다만 SecurityFilterChain의 매칭 순서와 인증 경계가 명확해야 합니다.

잘못 구성하면 보호되어야 할 경로에 인증 필터가 적용되지 않을 수 있습니다.

#### 16. JWT 검증 필터를 단위 테스트로 검증한다

JWTFilter를 구현했다면 다음 상황을 검증해야 합니다.

| 테스트 상황 | 기대 결과 |
|---|---|
| 쿠키가 없는 요청 | NPE 없이 다음 필터 진행 |
| Authorization 쿠키 없음 | 인증 객체를 생성하지 않음 |
| 정상 JWT | Authentication 생성 |
| 만료된 JWT | 401 응답 |
| 잘못된 서명 | 401 응답 |
| 잘못된 형식 | 401 응답 |
| username 누락 | 401 응답 |
| role 누락 | 401 응답 |
| ROLE_USER JWT | 일반 사용자 권한 구성 |
| ROLE_ADMIN JWT | 관리자 권한 구성 |
| 권한 부족 | 인가 단계에서 403 처리 |
| 정상 JWT | 다음 필터가 실행됨 |

특히 JWT 검증 성공 이후 실제로 `SecurityContextHolder`에 인증 객체가 등록되는지 확인해야 합니다.

또한 다음 필터로 요청이 정확히 한 번 전달되는지도 검증하는 것이 좋습니다.

---

### 정리

Spring Security OAuth2 Client를 이용한 JWT 기반 인증에서는 소셜 로그인 성공 이후 JWT를 발급하는 것만으로 인증 시스템이 완성되지 않습니다.

클라이언트가 이후 API 요청을 보낼 때 JWT를 검증하고, 해당 사용자의 인증 정보를 Spring Security에 등록해야 합니다.

이를 위해 `OncePerRequestFilter`를 상속받은 `JWTFilter`를 구현했습니다.

JWTFilter는 클라이언트의 쿠키에서 JWT를 추출하고, `JWTUtil`을 이용해 토큰을 검증합니다.

검증이 성공하면 JWT에 포함된 사용자 식별자와 권한 정보를 조회합니다.

이후 `UserDTO`와 `CustomOAuth2User`를 생성하고, `UsernamePasswordAuthenticationToken`을 통해 인증 객체를 구성합니다.

마지막으로 생성한 Authentication을 `SecurityContextHolder`에 등록합니다.

전체 과정은 다음과 같습니다.

```text
HTTP 요청
    |
    v
Authorization 쿠키 확인
    |
    v
JWT 존재 여부 확인
    |
    v
JWT 서명 및 만료 검증
    |
    v
username / role 조회
    |
    v
UserDTO 생성
    |
    v
CustomOAuth2User 생성
    |
    v
Authentication 생성
    |
    v
SecurityContextHolder 등록
    |
    v
Spring Security 인가 처리
    |
    v
Controller
```

이 과정에서 중요한 것은 **JWT 검증과 Spring Security 인증 객체 생성이 서로 다른 단계라는 점**입니다.

JWT의 유효성을 검증하는 것만으로는 Spring Security가 해당 사용자를 자동으로 인식하지 않습니다.

검증된 사용자 정보를 Authentication 객체로 변환하여 SecurityContextHolder에 등록해야 합니다.

또한 SecurityContextHolder에 인증 정보를 저장하는 것과 HTTP 세션을 생성하는 것은 동일하지 않습니다.

Stateless 인증에서도 현재 요청을 처리하는 동안 SecurityContext를 사용할 수 있습니다.

실제 운영 환경에서는 JWT 서명 및 만료 검증뿐 아니라 계정 상태, 권한 변경, 토큰 폐기, CSRF, 쿠키 보안 등의 문제도 함께 고려해야 합니다.

특히 OAuth2 로그인 과정에서는 인증 요청 상태를 관리해야 하므로 JWT 기반 API에 적용하는 Stateless 설정과 구분하여 설계하는 것이 좋습니다.

이번 구현을 통해 OAuth2 로그인 성공 이후 발급한 JWT를 검증하고, 자체 서비스의 인증 및 인가 체계에 연결할 수 있습니다.

#### 한 줄 요약

**Spring Security에서 JWT 기반 인증을 구현하려면 `OncePerRequestFilter`로 JWT 검증 필터를 만들고, 토큰 검증 후 `Authentication` 객체를 생성하여 `SecurityContextHolder`에 등록해야 합니다.**
