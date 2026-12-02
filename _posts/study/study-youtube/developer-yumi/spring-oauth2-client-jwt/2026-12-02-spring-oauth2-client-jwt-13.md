---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 13. 로그인 성공 JWT 발급
date: '2026-12-02 00:00:07 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 13. 로그인 성공 JWT 발급
[https://youtu.be/s6D_zXnrXNo?si=fuscygKZmoh6nt9m](https://youtu.be/s6D_zXnrXNo?si=fuscygKZmoh6nt9m)

# 스프링 OAuth2 클라이언트 JWT - 13. 로그인 성공 JWT 발급
{:toc}

---

### Spring Security OAuth2 Client - 로그인 성공 후 JWT 발급 및 쿠키 전달

Spring Security OAuth2 Client를 활용하면 네이버와 구글 같은 외부 인증 서비스를 통해 사용자를 인증할 수 있습니다.

앞서 OAuth2 로그인 과정에서 사용자 정보를 조회하고, 자체 회원 데이터베이스에 저장한 뒤, Spring Security에서 사용할 수 있는 `CustomOAuth2User` 객체를 생성하는 기능을 구현했습니다.

이후 `JWTUtil`을 통해 JWT를 발급하고 검증하는 기능도 구성했습니다.

하지만 지금까지는 OAuth2 인증과 JWT 발급 기능이 각각 독립적으로 존재하는 상태입니다.

실제 JWT 기반 로그인 시스템을 완성하려면 두 기능을 연결해야 합니다.

즉, **OAuth2 로그인이 성공한 시점에 JWT를 발급하고, 생성한 JWT를 클라이언트에 전달하는 기능**이 필요합니다.

이 과정에서 중요한 문제가 발생합니다.

일반적인 REST API에서는 클라이언트가 HTTP 요청을 보내고, 서버가 JSON 응답으로 JWT를 반환할 수 있습니다.

하지만 OAuth2 로그인은 브라우저의 리다이렉트를 이용하는 인증 흐름입니다.

사용자가 네이버나 구글의 로그인 화면으로 이동하고, 인증을 완료한 뒤 다시 Spring Boot 서버로 돌아옵니다.

따라서 JWT를 단순히 HTTP 응답 본문이나 헤더에 포함하는 방식만으로는 프론트엔드에서 이를 활용하기 어려울 수 있습니다.

이러한 문제를 해결하기 위해 Spring Security의 `AuthenticationSuccessHandler`를 활용할 수 있습니다.

이번에는 `CustomSuccessHandler`를 구현하여 OAuth2 로그인 성공 이후 JWT를 발급하고, 쿠키에 저장한 뒤 프론트엔드 애플리케이션으로 리다이렉트하는 구조를 알아보겠습니다.

---

### 개념

#### 1. OAuth2 로그인 성공 이후의 처리 과정

OAuth2 로그인은 일반적인 아이디와 비밀번호 기반 로그인과 다르게 외부 인증 서버와 통신하는 과정이 포함됩니다.

네이버나 구글을 이용한 로그인에서는 다음과 같은 흐름이 발생합니다.

```text
사용자
   |
   | 소셜 로그인 요청
   v
Spring Security OAuth2 Client
   |
   | 인증 요청
   v
네이버 또는 구글
   |
   | 로그인 및 사용자 동의
   v
Authorization Code 발급
   |
   v
Spring Boot Callback
   |
   | Access Token 요청
   v
사용자 정보 조회
   |
   v
CustomOAuth2UserService
   |
   | 자체 회원 조회 및 등록
   v
CustomOAuth2User 반환
   |
   v
Spring Security 인증 성공
```

여기까지 진행하면 Spring Security는 외부 인증 결과를 바탕으로 사용자를 인증할 수 있습니다.

하지만 JWT 기반 서비스를 운영하려면 다음 과정이 추가되어야 합니다.

```text
Spring Security 인증 성공
          |
          v
AuthenticationSuccessHandler
          |
          v
사용자 식별자 및 권한 조회
          |
          v
JWTUtil.createJwt()
          |
          v
JWT 발급
          |
          v
쿠키 생성
          |
          v
클라이언트에 쿠키 전달
          |
          v
프론트엔드로 리다이렉트
```

이 추가 과정을 담당하는 것이 이번에 구현할 `CustomSuccessHandler`입니다.

#### 2. AuthenticationSuccessHandler란?

`AuthenticationSuccessHandler`는 Spring Security에서 인증이 성공한 이후 실행할 작업을 정의하는 인터페이스입니다.

대표적으로 다음 메서드를 제공합니다.

```java
void onAuthenticationSuccess(
        HttpServletRequest request,
        HttpServletResponse response,
        Authentication authentication
) throws IOException, ServletException;
```

각 파라미터의 역할은 다음과 같습니다.

| 파라미터 | 설명 |
|---|---|
| HttpServletRequest | 현재 HTTP 요청 정보 |
| HttpServletResponse | 클라이언트에 반환할 HTTP 응답 |
| Authentication | 인증된 사용자의 정보와 권한 |

이 메서드는 인증이 성공한 이후 실행되므로 사용자 정보를 기반으로 추가 작업을 수행할 수 있습니다.

대표적인 활용 사례는 다음과 같습니다.

- 인증 성공 후 JWT 발급
- 사용자의 마지막 로그인 시각 기록
- 로그인 성공 이력 저장
- 보안 감사 로그 기록
- 프론트엔드 리다이렉트
- 로그인 완료 쿠키 발급

OAuth2 로그인에서는 외부 인증 결과를 처리한 이후 자체 JWT를 발급하는 용도로 사용할 수 있습니다.

#### 3. SimpleUrlAuthenticationSuccessHandler란?

Spring Security는 `AuthenticationSuccessHandler`를 구현한 여러 클래스를 제공합니다.

그중 하나가 `SimpleUrlAuthenticationSuccessHandler`입니다.

이 클래스는 인증 성공 이후 지정된 URL로 이동시키는 기능을 제공합니다.

예를 들어 다음과 같이 구현할 수 있습니다.

```java
@Component
public class CustomSuccessHandler
        extends SimpleUrlAuthenticationSuccessHandler {

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException, ServletException {

        // 인증 성공 이후 처리
    }
}
```

이렇게 구현하면 기존의 로그인 성공 처리 구조를 활용하면서 JWT 발급 등의 작업을 추가할 수 있습니다.

다만 상속받은 클래스의 기본 동작이 자동으로 모두 실행되는 것은 아닙니다.

`onAuthenticationSuccess()`를 재정의했다면 리다이렉트 등 필요한 후속 처리를 직접 호출해야 합니다.

---

### 왜 사용하는가?

#### 1. OAuth2 인증과 자체 JWT 인증을 연결하기 위해

네이버나 구글을 통한 인증은 외부 인증입니다.

하지만 실제 서비스에서는 자체 회원 정보를 기준으로 API 접근 권한을 관리해야 합니다.

예를 들어 다음과 같은 사용자가 있다고 가정하겠습니다.

```text
OAuth2 Provider : GOOGLE
Provider User ID : 123456789
Internal Username : google_123456789
Role : ROLE_USER
```

OAuth2 로그인이 완료되면 Spring Security는 이 사용자의 인증 정보를 알고 있습니다.

이 정보를 이용하면 다음과 같은 자체 JWT를 생성할 수 있습니다.

```json
{
  "username": "google_123456789",
  "role": "ROLE_USER",
  "iat": 1735689600,
  "exp": 1735693200
}
```

위 JSON은 설명을 위한 예시입니다.

JWT를 발급하면 사용자는 이후 자체 서비스 API를 호출할 때 이 토큰을 사용할 수 있습니다.

#### 2. 브라우저 리다이렉트 과정에서 JWT를 전달하기 위해

일반적인 REST API 로그인에서는 다음과 같은 요청과 응답을 사용할 수 있습니다.

```http
POST /api/login HTTP/1.1
Content-Type: application/json
```

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9..."
}
```

프론트엔드는 `fetch()`나 Axios로 요청을 보냈기 때문에 응답 본문을 직접 읽을 수 있습니다.

하지만 OAuth2 로그인에서는 상황이 다릅니다.

사용자는 브라우저에서 다음과 같은 경로로 이동합니다.

```text
프론트엔드
    |
    v
Spring Boot OAuth2 로그인 요청
    |
    v
Google 로그인 화면
    |
    v
Spring Boot Callback
    |
    v
프론트엔드
```

이 과정은 브라우저의 페이지 이동과 HTTP 리다이렉트를 통해 진행됩니다.

따라서 마지막 Spring Boot 응답에 JWT를 JSON으로 반환하더라도 기존 프론트엔드 페이지의 JavaScript가 일반적인 API 응답처럼 이를 직접 처리하는 구조가 아닙니다.

이 문제를 해결하는 방법 중 하나가 **쿠키를 통한 JWT 전달**입니다.

#### 3. 서버에서 인증 흐름을 관리하기 위해

OAuth2 인증 과정에서 프론트엔드와 백엔드가 각각 어떤 책임을 담당할지 결정해야 합니다.

예를 들어 백엔드가 OAuth2 인증 과정을 처리하는 구조에서는 다음과 같은 역할을 담당할 수 있습니다.

| 구성요소 | 책임 |
|---|---|
| 프론트엔드 | 소셜 로그인 시작, 로그인 결과에 따른 화면 처리 |
| Spring Boot | OAuth2 인증 요청과 Callback 처리 |
| OAuth2 Provider | 사용자 인증 |
| CustomOAuth2UserService | 사용자 정보 조회 및 자체 회원 연동 |
| CustomSuccessHandler | 인증 성공 후 JWT 발급 및 전달 |
| JWTFilter | 이후 요청에 포함된 JWT 검증 |

이렇게 역할을 분리하면 OAuth2 인증 과정과 프론트엔드 화면 처리를 독립적으로 관리할 수 있습니다.

---

### 주요 특징

#### 1. OAuth2 로그인 성공 이후 자동 실행

Spring Security에서 OAuth2 로그인 성공 핸들러를 등록하면 인증이 성공한 시점에 해당 핸들러가 호출됩니다.

따라서 개발자가 별도의 로그인 성공 API를 직접 호출할 필요 없이 JWT 발급 과정을 연결할 수 있습니다.

#### 2. Authentication에서 사용자 정보 조회 가능

로그인이 성공한 이후 전달되는 `Authentication` 객체에는 인증된 사용자의 정보가 포함됩니다.

앞서 직접 구현한 `CustomOAuth2User`를 Principal로 사용한다면 다음과 같이 접근할 수 있습니다.

```java
CustomOAuth2User customOAuth2User =
        (CustomOAuth2User) authentication.getPrincipal();
```

이후 사용자 식별자를 조회할 수 있습니다.

```java
String username = customOAuth2User.getUsername();
```

사용자 권한도 조회할 수 있습니다.

```java
String role = customOAuth2User.getAuthorities()
        .iterator()
        .next()
        .getAuthority();
```

이렇게 조회한 사용자 정보는 JWT 발급에 활용할 수 있습니다.

단, 위 코드는 사용자에게 최소 하나 이상의 권한이 존재한다는 전제입니다.

실제 구현에서는 인증 Principal의 타입과 권한 존재 여부를 검증하는 것이 좋습니다.

#### 3. JWT를 쿠키에 저장하여 전달

서버는 다음과 같은 HTTP 응답 헤더를 통해 브라우저에 쿠키를 전달할 수 있습니다.

```http
Set-Cookie: Authorization=<JWT>; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax
```

브라우저는 쿠키 정책에 따라 해당 쿠키를 저장합니다.

이후 쿠키의 적용 범위에 해당하는 서버로 요청을 보낼 때 쿠키를 자동으로 포함할 수 있습니다.

여기에서 중요한 점은 쿠키가 JWT 자체를 암호화하거나 검증하지 않는다는 것입니다.

쿠키는 JWT를 저장하고 전달하기 위한 수단입니다.

JWT의 유효성은 서버에서 별도로 검증해야 합니다.

#### 4. JWT 발급과 JWT 검증은 서로 다른 단계

이번에 구현하는 성공 핸들러는 JWT를 발급하는 역할을 수행합니다.

하지만 JWT를 이용한 API 인증을 완성하려면 별도의 JWT 검증 기능이 필요합니다.

```text
로그인 요청
    |
    v
OAuth2 인증
    |
    v
CustomSuccessHandler
    |
    v
JWT 발급
    |
    v
브라우저 쿠키 저장
```

이후에는 다음과 같이 동작합니다.

```text
브라우저 API 요청
    |
    | Cookie: Authorization=<JWT>
    v
Spring Boot
    |
    v
JWTFilter
    |
    v
JWT 검증
    |
    v
Spring Security 인증 객체 생성
    |
    v
API 접근
```

따라서 **JWT를 쿠키에 저장하는 것과 쿠키에서 JWT를 읽어 인증하는 것은 별도의 구현 단계**입니다.

---

### 예제

#### 1. 프로젝트 구조

기존 OAuth2 Client 프로젝트에 로그인 성공 핸들러를 추가하겠습니다.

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
├── jwt/
│   └── JWTUtil.java
│
└── handler/
    └── CustomSuccessHandler.java
```

새롭게 구현할 클래스는 다음과 같습니다.

```text
CustomSuccessHandler.java
```

기존 `JWTUtil`과 `CustomOAuth2User`는 그대로 활용하겠습니다.

---

#### 2. CustomSuccessHandler 구현

먼저 전체 구조를 이해하기 위한 기본 구현을 작성하겠습니다.

```java
package com.example.oauth2.handler;

import com.example.oauth2.dto.CustomOAuth2User;
import com.example.oauth2.jwt.JWTUtil;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.Duration;

@Component
@RequiredArgsConstructor
public class CustomSuccessHandler
        extends SimpleUrlAuthenticationSuccessHandler {

    private final JWTUtil jwtUtil;

    private static final Duration ACCESS_TOKEN_TTL =
            Duration.ofHours(1);

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException, ServletException {

        // 인증된 사용자 정보 조회
        CustomOAuth2User customOAuth2User =
                (CustomOAuth2User) authentication.getPrincipal();

        String username = customOAuth2User.getUsername();

        String role = customOAuth2User.getAuthorities()
                .iterator()
                .next()
                .getAuthority();

        // JWT 발급
        String token = jwtUtil.createJwt(
                username,
                role,
                ACCESS_TOKEN_TTL.toMillis()
        );

        // JWT를 쿠키에 저장
        response.addCookie(
                createCookie("Authorization", token)
        );

        // 프론트엔드로 이동
        response.sendRedirect("http://localhost:3000/");
    }

    private Cookie createCookie(String key, String value) {

        Cookie cookie = new Cookie(key, value);

        cookie.setMaxAge(
                Math.toIntExact(ACCESS_TOKEN_TTL.toSeconds())
        );

        cookie.setPath("/");

        cookie.setHttpOnly(true);

        return cookie;
    }
}
```

이 코드는 Spring Boot 3.x 및 Spring Security 6.x를 기준으로 한 기본적인 구현입니다.

다만 로컬 HTTP 개발 환경에서 동작 원리를 확인하기 위한 코드이므로, 운영 환경에서는 `Secure`, `SameSite` 및 리다이렉트 주소 설정을 보완해야 합니다.

이 부분은 뒤에서 개선하겠습니다.

---

#### 3. @Component

```java
@Component
public class CustomSuccessHandler
        extends SimpleUrlAuthenticationSuccessHandler {
}
```

`@Component`를 사용하여 해당 클래스를 Spring Bean으로 등록합니다.

Spring Security 설정에서는 이 Bean을 주입받아 OAuth2 로그인 성공 핸들러로 사용할 수 있습니다.

#### 4. @RequiredArgsConstructor

```java
@RequiredArgsConstructor
public class CustomSuccessHandler {

    private final JWTUtil jwtUtil;
}
```

`@RequiredArgsConstructor`는 Lombok에서 제공하는 어노테이션입니다.

`final` 필드를 초기화하는 생성자를 자동으로 생성합니다.

따라서 JWT 발급 기능을 담당하는 `JWTUtil`을 생성자 주입 방식으로 사용할 수 있습니다.

이러한 구조에서는 성공 핸들러가 JWT 생성 알고리즘을 직접 구현하지 않습니다.

대신 기존 `JWTUtil`의 기능을 재사용합니다.

---

#### 5. onAuthenticationSuccess() 분석

```java
@Override
public void onAuthenticationSuccess(
        HttpServletRequest request,
        HttpServletResponse response,
        Authentication authentication
) throws IOException, ServletException {
}
```

이 메서드는 인증이 성공했을 때 실행됩니다.

여기에서 중요한 객체는 `Authentication`입니다.

인증에 성공한 사용자의 Principal과 권한 정보를 조회할 수 있기 때문입니다.

앞서 구현한 `CustomOAuth2UserService`에서 다음 객체를 반환한다고 가정하겠습니다.

```java
return new CustomOAuth2User(
        userDTO,
        oAuth2User.getAttributes()
);
```

Spring Security는 인증 과정에서 이 객체를 Principal로 사용할 수 있습니다.

따라서 로그인 성공 핸들러에서는 다음과 같이 조회할 수 있습니다.

```java
CustomOAuth2User customOAuth2User =
        (CustomOAuth2User) authentication.getPrincipal();
```

다만 모든 OAuth2 로그인에서 Principal이 반드시 `CustomOAuth2User`가 되는 것은 아닙니다.

실제로 어떤 Principal이 전달되는지는 사용자 서비스 구현에 따라 달라집니다.

특히 Google OIDC 인증에서는 별도의 사용자 서비스가 사용될 수 있으므로 주의해야 합니다.

---

#### 6. 사용자 식별자 조회

```java
String username = customOAuth2User.getUsername();
```

`getUsername()`은 자체 서비스의 사용자 식별자를 반환합니다.

예를 들어 네이버 로그인 사용자라면 다음과 같은 값이 반환될 수 있습니다.

```text
naver_123456789
```

구글 사용자라면 다음과 같은 값이 반환될 수 있습니다.

```text
google_987654321
```

이 값은 자체 회원을 식별할 때 사용할 수 있습니다.

다만 실제 서비스에서는 외부 소셜 계정의 식별자 대신 자체 회원 PK를 JWT의 `sub` 클레임에 저장하는 방식도 고려할 수 있습니다.

#### 7. 사용자 권한 조회

```java
String role = customOAuth2User.getAuthorities()
        .iterator()
        .next()
        .getAuthority();
```

`getAuthorities()`는 Spring Security에서 사용자에게 부여된 권한 목록을 반환합니다.

반환 타입은 다음과 같습니다.

```java
Collection<? extends GrantedAuthority>
```

여러 권한을 가질 수 있기 때문에 컬렉션 형태입니다.

현재 구현에서는 하나의 사용자 권한을 사용한다고 가정하겠습니다.

예를 들어 다음과 같습니다.

```text
ROLE_USER
```

또는 다음과 같은 권한을 사용할 수 있습니다.

```text
ROLE_ADMIN
```

이 권한을 JWT에 포함하면 이후 인증 필터에서 권한 정보를 복원할 수 있습니다.

다만 실제 서비스에서 여러 권한을 사용한다면 첫 번째 권한만 가져오는 방식은 적절하지 않을 수 있습니다.

그 경우 모든 권한을 컬렉션 형태로 JWT에 포함하거나, 자체 회원 DB를 통해 권한을 확인하는 방식으로 확장해야 합니다.

---

#### 8. JWT 발급

이제 사용자 식별자와 권한을 이용하여 JWT를 생성합니다.

```java
String token = jwtUtil.createJwt(
        username,
        role,
        ACCESS_TOKEN_TTL.toMillis()
);
```

이 메서드는 앞서 구현한 `JWTUtil`의 JWT 생성 기능을 호출합니다.

여기에서 전달하는 값은 다음과 같습니다.

| 파라미터 | 의미 |
|---|---|
| username | 자체 사용자 식별자 |
| role | 사용자 권한 |
| expiredMs | JWT 유효기간(밀리초) |

JWT 생성 과정에서는 다음과 같은 작업이 진행됩니다.

```text
username 확인
      |
      v
role 확인
      |
      v
발급 시각 계산
      |
      v
만료 시각 계산
      |
      v
JWT Payload 생성
      |
      v
서명키를 이용한 JWT 서명
      |
      v
JWT 문자열 반환
```

이렇게 생성된 JWT는 자체 서비스의 인증에 사용할 수 있습니다.

---

### JWT를 클라이언트에 전달하는 방법

#### 1. HTTP 응답 본문에 전달

일반적인 REST API 로그인에서는 다음과 같이 JWT를 반환할 수 있습니다.

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9..."
}
```

프론트엔드가 직접 `fetch()`나 Axios로 요청했다면 JSON 응답을 처리할 수 있습니다.

하지만 OAuth2 로그인에서는 브라우저 리다이렉트가 포함되므로 이러한 구조를 그대로 사용하기 어려울 수 있습니다.

#### 2. HTTP Authorization 응답 헤더에 전달

JWT를 다음과 같이 응답 헤더에 포함하는 방식도 생각할 수 있습니다.

```http
HTTP/1.1 302 Found
Authorization: Bearer <JWT>
Location: http://localhost:3000/
```

하지만 이것만으로는 프론트엔드에서 JWT를 활용하기 어렵습니다.

사용자가 브라우저의 페이지 이동으로 OAuth2 로그인을 진행했다면 프론트엔드 JavaScript는 중간 리다이렉트 응답의 `Authorization` 헤더를 일반적인 API 응답처럼 직접 읽을 수 없습니다.

따라서 다음과 같은 구조에서는 JWT 전달 방식에 대한 추가적인 설계가 필요합니다.

```text
사용자
   |
   | 브라우저 페이지 이동
   v
OAuth2 로그인
   |
   v
Spring Boot Callback
   |
   | 응답 헤더에 JWT 설정
   v
프론트엔드로 Redirect
```

프론트엔드가 마지막 URL에 도착했다는 사실만으로 중간 응답의 Authorization 헤더를 사용할 수 있는 것은 아닙니다.

#### 3. 쿠키에 JWT 저장

브라우저 기반 OAuth2 로그인에서는 쿠키를 활용하는 방법이 있습니다.

```http
HTTP/1.1 302 Found
Set-Cookie: Authorization=<JWT>; Path=/; HttpOnly
Location: http://localhost:3000/
```

이 응답을 받으면 브라우저는 쿠키 정책에 따라 JWT를 저장할 수 있습니다.

이후 프론트엔드로 리다이렉트됩니다.

```text
Spring Boot OAuth2 로그인 성공
          |
          v
JWT 생성
          |
          v
Set-Cookie 응답
          |
          v
브라우저가 쿠키 저장
          |
          v
프론트엔드로 Redirect
```

여기서 중요한 점은 **프론트엔드 JavaScript가 JWT를 직접 읽어야 하는 것은 아니라는 점**입니다.

`HttpOnly` 쿠키를 사용하면 JavaScript가 JWT를 직접 읽지 못하더라도 브라우저가 이후 요청에 쿠키를 포함할 수 있습니다.

---

### 쿠키 생성 메서드

#### 1. createCookie() 구현

쿠키 생성 기능을 별도의 메서드로 분리하겠습니다.

```java
private Cookie createCookie(String key, String value) {

    Cookie cookie = new Cookie(key, value);

    cookie.setMaxAge(3600);

    cookie.setPath("/");

    cookie.setHttpOnly(true);

    return cookie;
}
```

이 메서드는 쿠키 이름과 값을 전달받아 `Cookie` 객체를 생성합니다.

각 설정의 의미를 살펴보겠습니다.

#### 2. new Cookie()

```java
Cookie cookie = new Cookie(key, value);
```

쿠키 이름과 값을 설정합니다.

예를 들어 다음과 같이 호출합니다.

```java
createCookie("Authorization", token);
```

그러면 다음과 같은 형태의 쿠키를 생성할 수 있습니다.

```text
Authorization=<JWT>
```

여기에서 `Authorization`은 쿠키 이름입니다.

HTTP 요청의 `Authorization` 헤더와 이름이 같더라도 서로 다른 전송 수단입니다.

서버에서 쿠키에 저장된 JWT를 사용하려면 이후 요청의 `Cookie` 헤더를 읽도록 구현해야 합니다.

#### 3. setMaxAge()

```java
cookie.setMaxAge(3600);
```

쿠키의 최대 유효기간을 설정합니다.

여기서 주의해야 할 점은 단위입니다.

**`Cookie#setMaxAge()`는 초 단위 값을 사용합니다.**

따라서 다음 값은 1시간을 의미합니다.

```text
3600초 = 60분 = 1시간
```

반면 앞서 구현한 `JWTUtil.createJwt()`에서는 만료 시간을 밀리초 단위로 전달했습니다.

따라서 다음 두 값은 같은 시간을 의미합니다.

```text
JWT 만료 시간

3600000ms
```

```text
쿠키 만료 시간

3600초
```

서로 다른 단위를 사용한다는 점이 중요합니다.

단위를 혼동하면 JWT와 쿠키의 만료 시간이 달라질 수 있습니다.

#### 4. setPath()

```java
cookie.setPath("/");
```

쿠키를 전송할 요청 경로 범위를 설정합니다.

`/`를 지정하면 해당 쿠키의 도메인 범위 안에서 일반적으로 모든 경로에 쿠키를 전송할 수 있습니다.

예를 들어 다음 요청에 쿠키가 포함될 수 있습니다.

```text
/api/users/me

/api/orders

/api/products
```

물론 실제 쿠키 전송 여부는 Domain, Secure, SameSite 등 다른 쿠키 정책에도 영향을 받습니다.

#### 5. setHttpOnly()

```java
cookie.setHttpOnly(true);
```

`HttpOnly`는 JavaScript가 `document.cookie` 등을 통해 해당 쿠키를 읽지 못하도록 제한합니다.

예를 들어 다음 코드를 실행한다고 가정하겠습니다.

```javascript
console.log(document.cookie);
```

`HttpOnly`가 설정된 쿠키는 이 결과에 노출되지 않습니다.

이를 통해 JavaScript에서 JWT를 직접 읽는 공격 경로를 일부 줄일 수 있습니다.

하지만 `HttpOnly`가 모든 XSS 공격을 방어하는 것은 아닙니다.

악성 JavaScript가 사용자 브라우저에서 인증된 요청을 발생시키는 문제까지 완전히 해결하는 것은 아니기 때문입니다.

---

### 운영 환경을 고려한 쿠키 생성 개선

#### 1. Cookie와 ResponseCookie 비교

앞서 구현한 `jakarta.servlet.http.Cookie`는 기본적인 쿠키 속성을 설정할 수 있습니다.

하지만 Spring Framework의 `ResponseCookie`를 사용하면 `SameSite` 등의 속성까지 명시적으로 구성하기 편리합니다.

| 구분 | Cookie | ResponseCookie |
|---|---|---|
| 패키지 | jakarta.servlet.http | org.springframework.http |
| 쿠키 이름과 값 | 지원 | 지원 |
| Max-Age | 지원 | 지원 |
| Secure | 지원 | 지원 |
| HttpOnly | 지원 | 지원 |
| SameSite | Servlet API 버전에 따라 차이 | 지원 |
| 생성 방식 | 생성자 및 Setter | Builder 패턴 |

이번에는 `ResponseCookie`를 이용하여 개선하겠습니다.

#### 2. application.properties 설정

먼저 프론트엔드 리다이렉트 주소와 쿠키 보안 설정을 외부에서 관리하도록 구성합니다.

```properties
# OAuth2 로그인 성공 후 이동할 주소
app.oauth2.success-redirect-uri=${OAUTH2_SUCCESS_REDIRECT_URI:http://localhost:3000/}

# 운영 환경에서는 HTTPS 쿠키 사용
app.auth.cookie-secure=true
```

로컬 HTTP 환경에서는 별도 프로필에서 다음과 같이 설정할 수 있습니다.

```properties
# application-local.properties

app.auth.cookie-secure=false
```

운영 환경에서는 HTTPS를 적용하고 `cookie-secure=true`를 유지해야 합니다.

또한 실제 서비스 도메인은 환경 변수로 지정하는 것이 좋습니다.

---

#### 3. 개선된 CustomSuccessHandler 전체 코드

다음은 JWT 발급과 쿠키 설정을 조금 더 안전하게 구성한 예시입니다.

```java
package com.example.oauth2.handler;

import com.example.oauth2.dto.CustomOAuth2User;
import com.example.oauth2.jwt.JWTUtil;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.Duration;

@Component
public class CustomSuccessHandler
        extends SimpleUrlAuthenticationSuccessHandler {

    private static final Duration ACCESS_TOKEN_TTL =
            Duration.ofHours(1);

    private final JWTUtil jwtUtil;

    private final String frontendRedirectUri;

    private final boolean cookieSecure;

    public CustomSuccessHandler(
            JWTUtil jwtUtil,

            @Value("${app.oauth2.success-redirect-uri}")
            String frontendRedirectUri,

            @Value("${app.auth.cookie-secure}")
            boolean cookieSecure
    ) {

        this.jwtUtil = jwtUtil;

        this.frontendRedirectUri = frontendRedirectUri;

        this.cookieSecure = cookieSecure;
    }

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException, ServletException {

        // 1. 인증 Principal 검증
        if (!(authentication.getPrincipal()
                instanceof CustomOAuth2User customOAuth2User)) {

            throw new AuthenticationServiceException(
                    "Unsupported OAuth2 principal"
            );
        }

        // 2. 사용자 식별자 조회
        String username = customOAuth2User.getUsername();

        // 3. 사용자 권한 조회
        String role = customOAuth2User.getAuthorities()
                .stream()
                .map(GrantedAuthority::getAuthority)
                .findFirst()
                .orElseThrow(() ->
                        new AuthenticationServiceException(
                                "User authority not found"
                        )
                );

        // 4. JWT 생성
        String token = jwtUtil.createJwt(
                username,
                role,
                ACCESS_TOKEN_TTL.toMillis()
        );

        // 5. JWT 쿠키 생성
        ResponseCookie cookie = createCookie(
                "Authorization",
                token
        );

        // 6. 쿠키 응답 헤더 설정
        response.addHeader(
                HttpHeaders.SET_COOKIE,
                cookie.toString()
        );

        // 7. 캐시 방지
        response.setHeader(
                HttpHeaders.CACHE_CONTROL,
                "no-store"
        );

        // 8. 프론트엔드로 리다이렉트
        response.sendRedirect(frontendRedirectUri);
    }

    private ResponseCookie createCookie(
            String name,
            String value
    ) {

        return ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/")
                .sameSite("Lax")
                .maxAge(ACCESS_TOKEN_TTL)
                .build();
    }
}
```

이 구현에서는 JWT 발급과 쿠키 만료 시간이 동일한 `Duration`을 사용합니다.

따라서 만료 시간의 단위가 달라서 발생하는 문제를 줄일 수 있습니다.

또한 프론트엔드 리다이렉트 주소를 코드에 직접 작성하지 않고 설정 파일에서 관리합니다.

이 예제는 로그인 성공 핸들러의 핵심 기능을 보여주는 코드입니다. 실제 운영에서는 프론트엔드와 백엔드가 같은 사이트에 있는지, 쿠키 기반 인증의 CSRF 방어가 구성되어 있는지까지 함께 확인해야 합니다.

---

### SecurityConfig에 로그인 성공 핸들러 등록

#### 1. 핸들러 등록이 필요한 이유

`CustomSuccessHandler`를 구현했다고 해서 Spring Security가 자동으로 해당 핸들러를 사용하는 것은 아닙니다.

OAuth2 로그인 설정에서 직접 등록해야 합니다.

Spring Security에서는 다음 메서드를 제공합니다.

```java
.successHandler(customSuccessHandler)
```

이 설정을 통해 OAuth2 인증이 성공했을 때 어떤 핸들러를 실행할지 지정할 수 있습니다.

#### 2. SecurityConfig 전체 코드

```java
package com.example.oauth2.config;

import com.example.oauth2.handler.CustomSuccessHandler;
import com.example.oauth2.service.CustomOAuth2UserService;

import lombok.RequiredArgsConstructor;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@RequiredArgsConstructor
public class SecurityConfig {

    private final CustomOAuth2UserService customOAuth2UserService;

    private final CustomSuccessHandler customSuccessHandler;

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            .authorizeHttpRequests(authorize -> authorize
                .requestMatchers(
                    "/",
                    "/login",
                    "/error",
                    "/oauth2/**"
                ).permitAll()

                .anyRequest().authenticated()
            )

            .oauth2Login(oauth2 -> oauth2

                .userInfoEndpoint(userInfo -> userInfo
                    .userService(customOAuth2UserService)
                )

                .successHandler(customSuccessHandler)
            );

        return http.build();
    }
}
```

위 설정은 OAuth2 로그인 성공 핸들러를 연결하는 데 초점을 맞춘 예시입니다.

기존 프로젝트에 별도의 JWT 인증 필터, CORS 또는 CSRF 설정이 있다면 해당 설정과 통합해야 합니다.

또한 Google OIDC 사용자 서비스를 별도로 구현했다면 `oidcUserService()` 설정도 함께 유지해야 합니다.

---

#### 3. successHandler() 동작

다음 코드가 핵심입니다.

```java
.oauth2Login(oauth2 -> oauth2
    .successHandler(customSuccessHandler)
)
```

OAuth2 로그인에 성공하면 Spring Security는 지정된 성공 핸들러를 호출합니다.

이때 인증된 사용자 정보가 `Authentication` 객체를 통해 전달됩니다.

`CustomSuccessHandler`는 해당 사용자 정보를 이용해 JWT를 생성합니다.

이후 쿠키에 JWT를 담고 프론트엔드로 리다이렉트합니다.

#### 4. userService()와 successHandler() 차이

두 메서드는 비슷한 시점에 실행되는 것처럼 보이지만 담당하는 책임이 다릅니다.

| 구분 | userService() | successHandler() |
|---|---|---|
| 호출 목적 | 외부 사용자 정보 처리 | 인증 성공 이후 작업 |
| 주요 입력 | OAuth2UserRequest | Authentication |
| 주요 결과 | OAuth2User 반환 | HTTP 응답 처리 |
| DB 회원 연동 | 가능 | 일반적으로 별도 회원 서비스 결과 활용 |
| JWT 발급 | 일반적으로 담당하지 않음 | 구현 가능 |
| 리다이렉트 | 담당하지 않음 | 구현 가능 |

이렇게 역할을 구분하면 인증 시스템의 책임이 명확해집니다.

---

### 구조

#### 1. 전체 OAuth2 로그인 및 JWT 발급 아키텍처

```mermaid
flowchart TD
    A["사용자"] --> B["프론트엔드 로그인 버튼"]

    B --> C["Spring Boot OAuth2 로그인 요청"]

    C --> D["네이버 또는 구글 인증 서버"]

    D --> E["Authorization Code 발급"]

    E --> F["Spring Security OAuth2 Client"]

    F --> G["사용자 정보 조회"]

    G --> H["CustomOAuth2UserService"]

    H --> I["회원 DB 조회 및 저장"]

    I --> J["CustomOAuth2User 생성"]

    J --> K["Spring Security 인증 성공"]

    K --> L["CustomSuccessHandler"]

    L --> M["JWTUtil.createJwt()"]

    M --> N["JWT 생성"]

    N --> O["Set-Cookie 응답"]

    O --> P["프론트엔드 Redirect"]
```

이 구조에서 가장 중요한 부분은 JWT 발급 시점입니다.

JWT는 외부 인증 과정이 정상적으로 완료되고 자체 사용자 정보가 확인된 이후에 발급됩니다.

따라서 로그인 성공 핸들러에서는 이미 인증된 사용자 정보를 사용할 수 있습니다.

#### 2. 로그인 성공 시퀀스

```mermaid
sequenceDiagram
    participant U as 사용자
    participant F as Frontend
    participant S as Spring Security
    participant O as OAuth2 Provider
    participant D as Database
    participant H as CustomSuccessHandler
    participant J as JWTUtil

    U->>F: 소셜 로그인 버튼 클릭

    F-->>U: OAuth2 로그인 주소로 이동

    U->>S: OAuth2 인증 요청

    S-->>U: 외부 인증 서버로 Redirect

    U->>O: 로그인 및 동의

    O-->>U: Authorization Code 발급

    U->>S: Callback 요청

    S->>O: Access Token 요청

    O-->>S: Access Token 반환

    S->>O: 사용자 정보 요청

    O-->>S: 사용자 정보 반환

    S->>D: 자체 회원 조회 및 저장

    D-->>S: 회원 정보 반환

    S->>S: 인증 객체 생성

    S->>H: onAuthenticationSuccess()

    H->>H: 사용자 식별자 및 권한 조회

    H->>J: createJwt()

    J-->>H: JWT 반환

    H-->>U: Set-Cookie 및 Redirect

    U->>F: 프론트엔드 페이지 이동
```

여기서 `Set-Cookie` 응답을 받는 주체는 브라우저입니다.

프론트엔드 JavaScript가 JWT 문자열을 직접 전달받는 구조와 구분해야 합니다.

#### 3. 로그인 이후 API 인증

JWT가 쿠키에 저장되었다고 가정하겠습니다.

이후 API 요청에서는 다음과 같은 흐름이 발생할 수 있습니다.

```mermaid
sequenceDiagram
    participant F as Frontend
    participant B as Browser
    participant J as JWTFilter
    participant U as JWTUtil
    participant S as Spring Security
    participant A as API

    F->>B: API 요청 실행

    B->>J: Cookie 헤더에 JWT 포함

    J->>J: Authorization 쿠키 조회

    J->>U: JWT 검증 요청

    U-->>J: 검증된 Claims 반환

    J->>S: Authentication 등록

    S->>A: 인증된 API 요청 전달

    A-->>B: API 응답
```

이번에는 JWT 발급과 쿠키 전달을 구현했습니다.

JWT 인증 필터에서는 해당 쿠키를 읽고 서명과 만료 시간 등을 검증해야 합니다.

---

### 실무에서의 활용

#### 1. JWT 만료 시간과 쿠키 만료 시간을 일치시킨다

JWT는 만료 시간이 지나면 사용할 수 없습니다.

하지만 쿠키는 브라우저가 관리하는 별도의 저장 수단입니다.

따라서 JWT와 쿠키의 만료 시간이 서로 다를 수 있습니다.

예를 들어 다음과 같은 설정을 생각해 보겠습니다.

```text
JWT 만료 시간 : 10분

쿠키 만료 시간 : 24시간
```

이 경우 브라우저에는 쿠키가 남아 있어도 JWT는 이미 만료되어 사용할 수 없습니다.

반대로 쿠키가 JWT보다 먼저 만료되면 유효한 JWT가 있어도 브라우저에서 더 이상 전송하지 못할 수 있습니다.

따라서 단일 JWT를 쿠키에 저장하는 구조라면 두 만료 시간을 일관되게 관리하는 것이 좋습니다.

```java
private static final Duration ACCESS_TOKEN_TTL =
        Duration.ofHours(1);
```

JWT에는 다음 값을 사용합니다.

```java
ACCESS_TOKEN_TTL.toMillis()
```

쿠키에는 다음 값을 사용합니다.

```java
ACCESS_TOKEN_TTL
```

이렇게 하면 밀리초와 초 단위의 혼동을 줄일 수 있습니다.

#### 2. Java의 ^ 연산자는 제곱이 아니다

Java에서 다음 코드를 작성하면 예상하지 못한 값이 계산될 수 있습니다.

```java
60 * 60 ^ 60
```

`^`는 제곱 연산자가 아닙니다.

Java에서 `^`는 비트 단위 XOR 연산자입니다.

따라서 다음 계산과 동일한 의미입니다.

```java
3600 ^ 60
```

결과는 다음과 같습니다.

```text
3628
```

만약 시간 계산을 목적으로 작성했다면 의도와 다른 결과가 됩니다.

또한 다음 코드는 밀리초 기준으로 1시간이 아닙니다.

```java
60 * 60 * 60L
```

결과는 다음과 같습니다.

```text
216000ms
```

이는 3분 36초입니다.

반면 1시간은 다음과 같습니다.

```text
3600000ms
```

따라서 시간 계산에서는 `Duration`을 사용하는 방식이 더 명확합니다.

```java
Duration.ofHours(1).toMillis();
```

이렇게 작성하면 단위와 의도를 쉽게 이해할 수 있습니다.

#### 3. HttpOnly와 Secure의 차이를 이해한다

쿠키 보안에서 자주 사용하는 속성은 `HttpOnly`와 `Secure`입니다.

두 속성은 서로 다른 문제를 해결합니다.

| 속성 | 역할 |
|---|---|
| HttpOnly | JavaScript에서 쿠키 값을 직접 읽지 못하도록 제한 |
| Secure | HTTPS 연결에서만 쿠키가 전송되도록 제한 |
| SameSite | 사이트 간 요청에서 쿠키 전송 범위를 제어 |
| Path | 쿠키를 전송할 요청 경로 범위 지정 |
| Max-Age | 쿠키의 최대 유효기간 지정 |

`HttpOnly`를 설정했다고 해서 쿠키가 HTTPS에서만 전송되는 것은 아닙니다.

반대로 `Secure`를 설정했다고 해서 JavaScript 접근이 차단되는 것도 아닙니다.

따라서 운영 환경에서는 두 속성을 함께 사용하는 것이 좋습니다.

```java
ResponseCookie.from("Authorization", token)
        .httpOnly(true)
        .secure(true)
        .build();
```

#### 4. SameSite 정책을 고려한다

`SameSite`는 서로 다른 사이트 사이에서 쿠키가 전송되는 방식을 제어합니다.

대표적으로 다음 세 가지 값을 사용할 수 있습니다.

| 설정 | 설명 |
|---|---|
| Strict | 같은 사이트 요청에 쿠키 전송을 제한 |
| Lax | 같은 사이트 요청 및 일부 최상위 탐색에서 쿠키 허용 |
| None | 사이트 간 요청에서도 쿠키 전송 허용. Secure 필요 |

예를 들어 프론트엔드와 백엔드가 같은 사이트에 속한 구조라면 `SameSite=Lax`를 고려할 수 있습니다.

```java
.sameSite("Lax")
```

반면 완전히 다른 사이트 사이에서 쿠키를 전송해야 하는 경우에는 `SameSite=None`과 `Secure`가 필요할 수 있습니다.

```java
.sameSite("None")
.secure(true)
```

다만 이 설정만으로 모든 브라우저에서 사이트 간 쿠키 전송이 보장되는 것은 아닙니다.

브라우저의 서드파티 쿠키 차단 정책과 사용자 설정도 영향을 줄 수 있습니다.

또한 사이트 간 쿠키를 허용하는 경우 CSRF 대응이 더욱 중요해집니다.

#### 5. 쿠키를 사용하더라도 CSRF를 고려해야 한다

JWT를 쿠키에 저장하면 브라우저가 요청 시 쿠키를 자동으로 전송할 수 있습니다.

이것은 편리하지만 동시에 CSRF 공격을 고려해야 하는 이유이기도 합니다.

예를 들어 사용자가 악의적인 웹사이트에 접근했을 때, 해당 웹사이트가 다른 서비스로 요청을 발생시키는 상황을 생각할 수 있습니다.

브라우저의 쿠키 정책에 따라 인증 쿠키가 함께 전송될 수 있습니다.

따라서 JWT를 사용한다는 이유만으로 CSRF 방어를 무조건 비활성화해서는 안 됩니다.

실제 서비스에서는 다음과 같은 요소를 함께 고려해야 합니다.

- CSRF Token 검증
- SameSite 쿠키 정책
- Origin 및 Referer 검증
- 상태 변경 요청의 HTTP 메서드 구분
- CORS 허용 출처 제한

특히 쿠키 기반 인증과 Authorization Bearer 헤더 기반 인증은 CSRF 위협 모델이 다를 수 있으므로 구분해야 합니다.

#### 6. 프론트엔드와 백엔드의 Origin을 구분한다

로컬 개발 환경에서는 다음과 같이 구성할 수 있습니다.

```text
Frontend

http://localhost:3000
```

```text
Backend

http://localhost:8080
```

호스트는 같지만 포트가 다릅니다.

따라서 두 주소는 서로 다른 Origin입니다.

브라우저에서 프론트엔드가 백엔드 API를 호출할 때는 CORS 정책이 적용될 수 있습니다.

하지만 쿠키의 SameSite 판단과 CORS의 Origin 판단은 동일한 개념이 아닙니다.

따라서 포트가 다르다는 사실만으로 무조건 `SameSite=None`을 설정해야 하는 것은 아닙니다.

#### 7. 쿠키 기반 API 요청에서는 credentials 설정이 필요할 수 있다

프론트엔드가 다른 Origin의 백엔드 API에 쿠키를 포함하여 요청하려면 `credentials` 설정이 필요할 수 있습니다.

예를 들어 다음과 같습니다.

```javascript
fetch("http://localhost:8080/api/users/me", {
    method: "GET",
    credentials: "include"
});
```

`credentials: "include"`는 요청에 쿠키 등의 자격 증명을 포함하도록 지정합니다.

다만 이 설정만으로 모든 요청이 성공하는 것은 아닙니다.

서버에서도 해당 프론트엔드 Origin을 허용하고, 자격 증명이 포함된 요청을 처리할 수 있도록 CORS를 설정해야 합니다.

특히 인증 쿠키를 사용하는 환경에서는 무분별하게 모든 Origin을 허용해서는 안 됩니다.

#### 8. JWT 쿠키와 Authorization 헤더는 서로 다르다

다음 두 요청은 다릅니다.

첫 번째는 Authorization 헤더를 이용하는 방식입니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <JWT>
```

두 번째는 Cookie 헤더를 이용하는 방식입니다.

```http
GET /api/users/me HTTP/1.1
Cookie: Authorization=<JWT>
```

쿠키 이름이 `Authorization`이라고 해서 브라우저가 자동으로 `Authorization: Bearer` 헤더로 변환하는 것은 아닙니다.

따라서 JWT 인증 필터에서는 실제 사용 중인 전달 방식에 맞춰 토큰을 추출해야 합니다.

쿠키 기반 인증을 사용할 것이라면 다음과 같은 방식으로 JWT를 조회할 수 있습니다.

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
            return cookie.getValue();
        }
    }

    return null;
}
```

이 메서드는 쿠키에서 JWT 문자열을 조회하는 기능만 담당합니다.

조회한 JWT의 서명과 만료 여부는 `JWTUtil`에서 별도로 검증해야 합니다.

#### 9. HttpOnly 쿠키는 프론트엔드에서 직접 읽을 수 없다

`HttpOnly`가 설정된 쿠키를 사용하면 JavaScript에서 쿠키 값을 직접 조회할 수 없습니다.

따라서 다음과 같은 코드는 JWT를 가져올 수 없습니다.

```javascript
const token = document.cookie;
```

이것은 정상적인 동작입니다.

`HttpOnly`를 설정한 목적 자체가 JavaScript의 직접 접근을 제한하는 것이기 때문입니다.

따라서 프론트엔드에서 로그인 상태를 확인하려면 JWT를 읽으려는 대신 별도의 사용자 정보 API를 호출하는 구조를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```http
GET /api/users/me HTTP/1.1
```

브라우저는 필요한 쿠키를 전송하고, 서버는 JWT를 검증하여 현재 사용자 정보를 반환합니다.

이 구조에서는 프론트엔드가 JWT 원문을 직접 보유할 필요가 없습니다.

#### 10. 리다이렉트 주소를 고정된 설정으로 관리한다

로그인 성공 이후 다음과 같이 이동할 수 있습니다.

```java
response.sendRedirect("http://localhost:3000/");
```

하지만 운영 환경에서는 실제 서비스 도메인을 사용해야 합니다.

따라서 리다이렉트 주소를 설정 파일에서 관리하는 방식이 좋습니다.

```properties
app.oauth2.success-redirect-uri=${OAUTH2_SUCCESS_REDIRECT_URI:http://localhost:3000/}
```

이후 다음과 같이 사용할 수 있습니다.

```java
response.sendRedirect(frontendRedirectUri);
```

여기서 주의할 점은 클라이언트가 전달한 임의의 URL로 리다이렉트하지 않는 것입니다.

사용자가 전달한 URL을 별도의 검증 없이 사용하면 Open Redirect 취약점이 발생할 수 있습니다.

따라서 리다이렉트 대상은 서버가 신뢰하는 주소로 제한하는 것이 좋습니다.

#### 11. JWT를 URL에 직접 포함하지 않는다

JWT를 프론트엔드에 전달하기 위해 다음과 같이 구성할 수도 있습니다.

```text
http://localhost:3000/?token=<JWT>
```

하지만 JWT를 URL 쿼리 파라미터로 직접 전달하는 것은 피하는 것이 좋습니다.

URL은 브라우저 기록, 서버 로그, 모니터링 시스템 등에 남을 수 있기 때문입니다.

따라서 JWT 원문을 URL에 노출하지 않는 방식이 적절합니다.

쿠키 외에도 일회용 인증 코드를 발급하고 프론트엔드가 해당 코드를 토큰으로 교환하는 방식 등을 고려할 수 있습니다.

#### 12. OAuth2 인증 과정의 세션과 JWT 인증을 구분한다

JWT를 사용하는 서비스라고 해서 OAuth2 인증 과정에서 모든 서버 상태가 자동으로 사라지는 것은 아닙니다.

Spring Security의 기본 OAuth2 로그인에서는 인증 요청과 응답을 연결하기 위한 상태 정보가 필요합니다.

이 과정에서 HTTP 세션을 사용할 수 있습니다.

따라서 다음과 같은 설정을 무조건 적용하면 OAuth2 인증 흐름에 문제가 발생할 수 있습니다.

```java
.sessionManagement(session -> session
    .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
)
```

특히 기본 OAuth2 인증 요청 저장소가 세션을 사용하도록 구성되어 있다면 인증 요청 정보를 찾지 못하는 문제가 발생할 수 있습니다.

따라서 JWT 기반 API 인증을 Stateless로 구성하더라도 OAuth2 로그인 과정의 임시 상태 관리 방식을 별도로 고려해야 합니다.

필요하다면 OAuth2 로그인 요청 저장소와 JWT 기반 API 인증 필터 체인을 분리하여 설계할 수 있습니다.

#### 13. Google OIDC Principal 타입을 고려한다

구글은 OpenID Connect를 지원합니다.

다음과 같이 `openid` Scope가 포함되어 있다면 OIDC 사용자 처리 흐름이 사용될 수 있습니다.

```properties
spring.security.oauth2.client.registration.google.scope=openid,profile,email
```

이 경우 Principal이 일반적인 `CustomOAuth2User`가 아니라 `OidcUser` 또는 별도의 커스텀 OIDC Principal일 수 있습니다.

따라서 다음과 같은 강제 형변환은 상황에 따라 실패할 수 있습니다.

```java
CustomOAuth2User customOAuth2User =
        (CustomOAuth2User) authentication.getPrincipal();
```

네이버와 구글을 모두 지원하는 실제 서비스에서는 다음과 같은 방법을 고려할 수 있습니다.

첫 번째는 네이버 OAuth2 Principal과 구글 OIDC Principal이 공통 인터페이스를 구현하도록 만드는 방법입니다.

두 번째는 로그인 성공 핸들러에서 두 Principal 타입을 구분하여 처리하는 방법입니다.

세 번째는 사용자 서비스에서 인증 정보를 공통 모델로 정규화한 뒤 성공 핸들러에 전달하는 방법입니다.

이 중 공통 인터페이스를 활용하는 방식은 제공자가 증가할 때 확장하기 좋습니다.

#### 14. 로그인 성공 핸들러에서는 최소한의 작업만 수행한다

로그인 성공 핸들러에 모든 비즈니스 로직을 작성하면 클래스가 지나치게 복잡해질 수 있습니다.

예를 들어 다음과 같은 작업을 모두 구현한다고 가정하겠습니다.

```text
로그인 성공
    |
    v
회원 조회
    |
    v
회원 정보 수정
    |
    v
이력 저장
    |
    v
JWT 발급
    |
    v
쿠키 생성
    |
    v
리다이렉트
```

이 경우 인증 성공 핸들러가 회원 서비스, 감사 로그 서비스, JWT 서비스 등의 책임까지 직접 갖게 됩니다.

따라서 인증 성공 핸들러는 JWT 발급과 HTTP 응답 처리에 집중하도록 설계하는 것이 좋습니다.

회원 저장은 `CustomOAuth2UserService`와 별도의 회원 서비스에서 처리하고, JWT 생성은 `JWTUtil`에 위임하는 방식이 적절합니다.

#### 15. JWT 발급 실패를 정상 로그인으로 처리하지 않는다

로그인 성공 핸들러에서 JWT 발급에 실패할 수도 있습니다.

예를 들어 다음과 같은 상황이 발생할 수 있습니다.

```text
사용자 식별자 누락

사용자 권한 누락

JWT 서명키 오류

JWT 생성 예외
```

JWT 기반 인증이 필수인 서비스라면 토큰 발급에 실패한 상태를 정상 로그인 완료로 처리해서는 안 됩니다.

특히 JWT가 생성되지 않았는데 프론트엔드로 정상 리다이렉트하면 사용자는 로그인에 성공했다고 생각할 수 있습니다.

따라서 JWT 발급에 실패하면 쿠키를 생성하지 않고 적절한 인증 실패 처리를 수행해야 합니다.

#### 16. JWT 발급 로직은 단위 테스트로 검증한다

`CustomSuccessHandler`는 외부 OAuth2 인증 서버에 직접 요청하지 않더라도 단위 테스트를 작성할 수 있습니다.

핵심 검증 대상은 다음과 같습니다.

| 테스트 | 기대 결과 |
|---|---|
| 정상 인증 객체 전달 | JWT 생성 |
| 사용자 식별자 존재 | 올바른 username으로 JWT 발급 |
| 권한 정보 존재 | DB에서 확인된 권한 사용 |
| JWT 발급 성공 | Set-Cookie 헤더 생성 |
| 로그인 성공 | 지정된 프론트엔드로 리다이렉트 |
| Principal 타입 불일치 | 인증 처리 실패 |
| 권한 정보 없음 | JWT 발급 실패 |
| 운영 환경 | Secure 쿠키 적용 |
| 쿠키 만료 시간 | JWT 만료 시간과 일치 |

특히 JWT가 URL에 포함되지 않는지, 쿠키의 `HttpOnly`와 `Secure` 속성이 올바르게 설정되는지 검증하는 것이 좋습니다.

---

### 정리

Spring Security OAuth2 Client를 이용한 소셜 로그인에서 JWT를 사용하려면 외부 인증 성공 이후 자체 JWT를 발급하는 과정이 필요합니다.

이를 위해 Spring Security의 `AuthenticationSuccessHandler`를 활용할 수 있습니다.

이번에는 `SimpleUrlAuthenticationSuccessHandler`를 상속받은 `CustomSuccessHandler`를 구현했습니다.

`CustomSuccessHandler`는 다음 역할을 수행합니다.

```text
CustomSuccessHandler
        |
        +-- Authentication 확인
        |
        +-- CustomOAuth2User 조회
        |
        +-- username 조회
        |
        +-- role 조회
        |
        +-- JWTUtil.createJwt()
        |
        +-- JWT 쿠키 생성
        |
        +-- Set-Cookie 응답
        |
        +-- 프론트엔드 Redirect
```

이러한 구조를 사용하면 OAuth2 인증 완료 이후 JWT를 생성하고 클라이언트에 전달할 수 있습니다.

특히 브라우저 리다이렉트 기반 인증에서는 일반적인 JSON 응답이나 Authorization 응답 헤더 방식과 쿠키 전달 방식의 차이를 이해해야 합니다.

쿠키를 사용하면 브라우저가 서버에서 전달한 JWT를 저장하고, 이후 요청에 자동으로 포함할 수 있습니다.

다만 쿠키를 사용한다고 해서 보안 문제가 모두 해결되는 것은 아닙니다.

실제 운영 환경에서는 `HttpOnly`, `Secure`, `SameSite`, CSRF, CORS 등의 설정을 함께 고려해야 합니다.

또한 JWT의 만료 시간과 쿠키의 만료 시간을 일관되게 관리해야 합니다.

특히 JWT는 밀리초, 쿠키의 Max-Age는 초 단위를 사용할 수 있으므로 단위 차이에 주의해야 합니다.

이번 구현을 통해 OAuth2 로그인 성공 이후 JWT를 발급하여 브라우저에 전달하는 기반을 구성했습니다.

이후 JWT 인증 필터에서 쿠키를 읽고 JWT를 검증하도록 연결하면, OAuth2 인증과 JWT 기반 API 인증을 결합한 시스템을 완성할 수 있습니다.

#### 한 줄 요약

**Spring Security OAuth2 Client에서 로그인 성공 후 JWT를 발급하려면 `AuthenticationSuccessHandler`를 구현하고, 인증된 사용자 정보로 JWT를 생성한 뒤 `HttpOnly` 쿠키를 통해 브라우저에 전달하고 프론트엔드로 리다이렉트하도록 구성할 수 있습니다.**
