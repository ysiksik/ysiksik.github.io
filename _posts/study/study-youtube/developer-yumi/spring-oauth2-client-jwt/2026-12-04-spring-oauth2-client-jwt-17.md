---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 17. 재로그인 무한 루프 오류
date: '2026-12-04 00:00:03 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 17. 재로그인 무한 루프 오류ㄴ
[https://youtu.be/OCssYnZbLOU?si=sqyonS8AWYqCmeXG](https://youtu.be/OCssYnZbLOU?si=sqyonS8AWYqCmeXG)

# 스프링 OAuth2 클라이언트 JWT - 17. 재로그인 무한 루프 오류
{:toc}

---

### Spring Security OAuth2 Client - 재로그인 무한 루프 오류 원인과 JWTFilter 개선

Spring Security OAuth2 Client와 JWT를 활용하면 네이버, 구글 등의 소셜 로그인을 통해 사용자를 인증하고, 자체 서비스에서 사용할 JWT를 발급할 수 있습니다.

앞서 다음과 같은 인증 구조를 구현했습니다.

```text
React
   |
   v
Spring Security OAuth2 Login
   |
   v
네이버 / 구글 인증
   |
   v
CustomOAuth2UserService
   |
   v
CustomSuccessHandler
   |
   v
JWT 발급
   |
   v
HttpOnly 쿠키 저장
   |
   v
JWTFilter
   |
   v
JWT 검증 및 API 인증
```

사용자가 최초로 로그인할 때는 이러한 흐름이 정상적으로 동작할 수 있습니다.

그런데 일정 시간이 지나 JWT가 만료된 이후 다시 로그인하려고 하면 예상하지 못한 문제가 발생할 수 있습니다.

대표적인 증상이 **재로그인 무한 루프**입니다.

사용자가 다시 네이버 로그인 버튼을 클릭했지만 로그인 화면으로 정상적으로 이동하지 못하거나, 페이지가 반복적으로 새로고침되는 현상이 발생할 수 있습니다.

이 문제는 OAuth2 Client의 설정이나 JWT 생성 로직 자체가 아니라 **JWT 검증 필터의 실행 위치와 인증 대상 경로가 서로 충돌하면서 발생할 수 있습니다.**

특히 JWT 검증 필터가 OAuth2 로그인 처리에 앞서 실행되고, 만료된 JWT가 포함된 요청을 즉시 거부하도록 구현되어 있다면 이러한 문제가 나타날 수 있습니다.

이번에는 재로그인 무한 루프가 발생하는 원리를 살펴보고, `SecurityFilterChain`의 필터 순서와 `OncePerRequestFilter`의 경로 제외 기능을 활용해 해결하는 방법을 알아보겠습니다.

---

### 개념

#### 1. 재로그인 무한 루프란?

재로그인 무한 루프는 인증이 만료된 사용자가 다시 로그인을 시도했을 때 정상적인 로그인 과정으로 진입하지 못하고 인증 실패와 재시도를 반복하는 현상입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

사용자가 네이버 OAuth2 로그인을 완료하고 JWT를 발급받았습니다.

```http
Set-Cookie: Authorization=<JWT>; HttpOnly; Path=/
```

이후 브라우저는 인증이 필요한 API를 호출할 때 해당 JWT 쿠키를 전달합니다.

```http
GET /my HTTP/1.1
Host: localhost:8080
Cookie: Authorization=<JWT>
```

JWT가 유효하다면 `JWTFilter`에서 토큰을 검증하고 인증 객체를 생성합니다.

하지만 시간이 지나 JWT가 만료되었다면 어떻게 될까요?

```text
JWT 발급
   |
   v
정상적인 API 사용
   |
   v
JWT 만료
   |
   v
API 인증 실패
   |
   v
재로그인 필요
```

여기까지는 일반적인 인증 만료 처리입니다.

문제는 사용자가 재로그인을 시도하는 순간 발생할 수 있습니다.

브라우저에 만료된 JWT 쿠키가 남아 있다면 재로그인을 시작하는 HTTP 요청에도 해당 쿠키가 포함될 수 있습니다.

그런데 JWT 검증 필터가 OAuth2 로그인 관련 요청을 별도로 구분하지 않는다면, 로그인 요청에서도 만료된 JWT를 검증하게 됩니다.

결과적으로 OAuth2 인증을 시작하기 전에 JWT 검증 오류가 발생할 수 있습니다.

#### 2. 무한 루프가 발생하는 과정

예를 들어 사용자가 다음 주소로 이동한다고 가정하겠습니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

정상적인 상황에서는 Spring Security가 네이버 OAuth2 인증 요청을 처리해야 합니다.

하지만 JWTFilter가 먼저 실행되어 만료된 JWT를 거부하면 로그인 과정으로 진행하지 못할 수 있습니다.

```mermaid
flowchart TD
    A["사용자 재로그인 시도"] --> B["OAuth2 로그인 요청"]

    B --> C["JWTFilter 실행"]

    C --> D["Authorization 쿠키 조회"]

    D --> E{"JWT 만료 여부"}

    E -->|만료| F["401 Unauthorized"]

    F --> G["프론트엔드에서 로그인 재시도"]

    G --> B

    E -->|정상| H["이후 필터 처리"]
```

여기서 중요한 점은 JWTFilter 자체가 무한 루프를 생성하는 것은 아니라는 사실입니다.

JWTFilter는 잘못된 요청을 거부할 뿐입니다.

무한 루프는 그 뒤에 실행되는 프론트엔드의 재로그인 로직이나 서버의 인증 실패 처리, 리다이렉트 정책 등이 결합되면서 발생할 수 있습니다.

예를 들어 다음과 같은 프론트엔드 로직이 있다면 문제가 발생합니다.

```javascript
if (response.status === 401) {
    window.location.href =
        "http://localhost:8080/oauth2/authorization/naver";
}
```

401 응답을 받을 때마다 로그인 주소로 이동하도록 구현했다고 가정하겠습니다.

하지만 로그인 주소에서도 같은 만료 JWT 때문에 401 응답이 발생한다면 어떻게 될까요?

```text
로그인 요청
    |
    v
만료된 JWT 검증
    |
    v
401 응답
    |
    v
로그인 재요청
    |
    v
만료된 JWT 검증
    |
    v
401 응답
    |
    v
로그인 재요청
    |
    v
반복
```

이러한 상황이 재로그인 무한 루프입니다.

다만 실제로 브라우저가 반복 리다이렉트하는지, React가 반복해서 API를 호출하는지는 애플리케이션 구현에 따라 다릅니다.

따라서 무한 루프가 발생했을 때는 요청과 응답의 반복 패턴을 확인해야 합니다.

#### 3. 모든 JWT 만료 상황에서 발생하는 것은 아니다

JWT가 만료되었다고 해서 반드시 재로그인 무한 루프가 발생하는 것은 아닙니다.

일반적인 구현에서는 JWT의 만료 시간과 쿠키의 만료 시간을 비슷하게 설정합니다.

예를 들어 다음과 같습니다.

```java
Duration accessTokenTtl = Duration.ofHours(1);
```

JWT의 만료 시간도 1시간, 쿠키의 `Max-Age`도 1시간으로 설정했다면 브라우저는 쿠키가 만료된 이후 해당 쿠키를 전송하지 않을 수 있습니다.

그러면 JWTFilter가 만료된 JWT를 전달받지 않으므로 앞서 설명한 오류가 발생하지 않을 수 있습니다.

하지만 다음과 같은 상황에서는 만료된 JWT 쿠키가 남아 있을 수 있습니다.

| 상황 | 설명 |
|---|---|
| JWT와 쿠키 만료 시간 불일치 | JWT는 만료되었지만 쿠키는 남아 있음 |
| 브라우저에 남아 있는 인증 쿠키 | 이전에 발급한 쿠키가 여전히 전송됨 |
| 서버와 클라이언트의 시간 차이 | 토큰 및 쿠키 만료 판단 시점이 다를 수 있음 |
| 별도의 인증 갱신 로직 | 오래된 쿠키를 다시 사용함 |
| 인증 관련 설정 변경 | 기존 쿠키가 새로운 정책과 일치하지 않음 |

따라서 이 문제는 특정 조건에서 나타날 수 있는 인증 경계 오류로 이해하는 것이 적절합니다.

---

### 왜 사용하는가?

#### 1. OAuth2 로그인과 JWT 인증의 역할을 구분하기 위해

OAuth2 로그인과 JWT 인증은 서로 다른 목적을 가지고 있습니다.

OAuth2 로그인은 외부 인증 서비스를 이용하여 사용자의 신원을 확인하는 과정입니다.

반면 JWT 인증은 이미 발급된 자체 토큰을 이용하여 사용자의 요청을 인증하는 과정입니다.

| 구분 | OAuth2 로그인 | JWT 인증 |
|---|---|---|
| 목적 | 사용자 로그인 | API 요청 인증 |
| 주요 요청 | `/oauth2/authorization/naver` | `/api/users/me` |
| 인증 수단 | OAuth2 Authorization Code | 자체 JWT |
| 주요 처리 | OAuth2 Client | JWTFilter |
| 인증 결과 | OAuth2 사용자 인증 | SecurityContext 인증 등록 |
| 만료 JWT 필요 여부 | 필요 없음 | 유효성 검증 필요 |

여기서 핵심적인 차이가 있습니다.

**OAuth2 로그인을 시작하는 요청은 기존 JWT가 없어도 정상적으로 처리되어야 합니다.**

사용자가 아직 로그인하지 않았거나 인증 토큰이 만료되었기 때문에 다시 로그인하는 것입니다.

따라서 재로그인 과정에서 기존 JWT를 반드시 요구하는 것은 인증 흐름과 모순될 수 있습니다.

#### 2. 인증 필터 사이의 충돌을 방지하기 위해

Spring Security에는 여러 인증 필터가 존재합니다.

대표적으로 다음과 같습니다.

```text
OAuth2AuthorizationRequestRedirectFilter

OAuth2LoginAuthenticationFilter

UsernamePasswordAuthenticationFilter

JWTFilter
```

다만 JWTFilter는 Spring Security가 기본적으로 제공하는 필터가 아닙니다.

개발자가 직접 구현하고 등록한 사용자 정의 필터입니다.

문제는 사용자 정의 필터의 등록 위치에 따라 기존 인증 과정에 영향을 줄 수 있다는 것입니다.

따라서 JWTFilter를 단순히 등록하는 것에서 끝나지 않고, 어떤 요청을 처리해야 하며 어떤 요청은 처리하지 않아야 하는지 명확하게 정의해야 합니다.

#### 3. 토큰 만료 이후 정상적인 인증 복구를 지원하기 위해

인증 토큰은 만료되는 것이 정상적인 동작입니다.

사용자가 장시간 서비스를 이용하지 않았다면 JWT가 만료될 수 있습니다.

이때 사용자는 정상적으로 다음 동작을 수행할 수 있어야 합니다.

```text
JWT 만료
    |
    v
API 인증 실패
    |
    v
로그인 화면 이동
    |
    v
OAuth2 재로그인
    |
    v
새 JWT 발급
    |
    v
API 정상 이용
```

JWT 만료는 사용자가 복구할 수 있는 일반적인 인증 상태 변화입니다.

따라서 인증 시스템은 JWT 만료를 감지하는 기능뿐 아니라 재로그인이 정상적으로 이루어지도록 하는 구조도 제공해야 합니다.

---

### 주요 특징

#### 1. SecurityFilterChain의 실행 순서

Spring Security는 여러 필터를 순서대로 실행합니다.

이때 요청과 관련된 인증 처리나 인가 처리가 필터에서 수행됩니다.

OAuth2 로그인과 JWT 인증을 함께 사용하는 경우 다음과 같은 필터들이 관여할 수 있습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain"]

    C --> D["SecurityContext 관련 필터"]

    D --> E["OAuth2 인증 관련 필터"]

    E --> F["JWTFilter"]

    F --> G["AuthorizationFilter"]

    G --> H["Controller"]
```

위 구조는 역할을 설명하기 위해 단순화한 것입니다.

실제 필터 순서는 Spring Security 버전과 활성화된 설정에 따라 달라집니다.

Spring Security는 사용자 정의 필터를 추가하기 위해 다음 메서드를 제공합니다.

```java
addFilterBefore()
```

```java
addFilterAfter()
```

```java
addFilterAt()
```

각 메서드는 서로 다른 등록 방식을 제공합니다.

| 메서드 | 의미 |
|---|---|
| addFilterBefore(A, B.class) | B 필터보다 앞에 A 필터 등록 |
| addFilterAfter(A, B.class) | B 필터보다 뒤에 A 필터 등록 |
| addFilterAt(A, B.class) | B 필터의 등록 위치에 A 필터 등록 |

이번 문제에서는 `addFilterAfter()`를 이용하는 방법을 살펴보겠습니다.

#### 2. OAuth2AuthorizationRequestRedirectFilter

`OAuth2AuthorizationRequestRedirectFilter`는 OAuth2 Authorization Request를 시작하는 필터입니다.

기본적으로 다음과 같은 요청을 처리합니다.

```text
/oauth2/authorization/naver
```

```text
/oauth2/authorization/google
```

사용자가 이 주소로 이동하면 해당 필터가 OAuth2 인증 요청을 생성하고 외부 인증 서버로 리다이렉트할 수 있습니다.

```text
React
  |
  v
/oauth2/authorization/naver
  |
  v
OAuth2AuthorizationRequestRedirectFilter
  |
  v
Naver 인증 서버
```

이 과정에서는 기존 자체 JWT가 필요하지 않습니다.

#### 3. OAuth2LoginAuthenticationFilter

`OAuth2LoginAuthenticationFilter`는 OAuth2 인증 서버에서 돌아온 Authorization Response를 처리하는 필터입니다.

기본 Callback 주소는 다음과 같은 형식입니다.

```text
/login/oauth2/code/{registrationId}
```

네이버의 경우 다음과 같습니다.

```text
/login/oauth2/code/naver
```

구글의 경우 다음과 같습니다.

```text
/login/oauth2/code/google
```

이 필터는 Authorization Code와 State 정보를 포함하는 Callback 요청을 처리하여 OAuth2 인증을 완료하는 역할을 담당합니다.

따라서 JWTFilter의 위치를 변경할 때 기준이 되는 중요한 필터입니다.

#### 4. JWTFilter

JWTFilter는 클라이언트가 전달한 JWT를 검증합니다.

기존에 구현한 JWTFilter는 다음과 같은 역할을 수행했습니다.

```text
Authorization 쿠키 조회
        |
        v
JWT 추출
        |
        v
JWT 서명 검증
        |
        v
JWT 만료 검증
        |
        v
사용자 정보 조회
        |
        v
Authentication 생성
        |
        v
SecurityContextHolder 등록
```

문제는 이러한 검증 로직을 OAuth2 로그인 요청에도 동일하게 적용할 때 발생할 수 있습니다.

JWTFilter는 보호된 API 요청을 인증해야 하지만, OAuth2 로그인을 시작하거나 완료하는 요청까지 기존 JWT로 검증할 필요는 없습니다.

---

### 재로그인 무한 루프의 원인

#### 1. 기존 JWTFilter 등록 방식

기존 SecurityConfig에서는 다음과 같이 JWTFilter를 등록했습니다.

```java
http.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
);
```

이 설정은 JWTFilter를 UsernamePasswordAuthenticationFilter보다 앞에 배치합니다.

여기서 주의해야 할 부분이 있습니다.

`UsernamePasswordAuthenticationFilter`는 일반적인 사용자 이름과 비밀번호 인증에 사용되는 필터입니다.

반면 이번 프로젝트는 OAuth2 Client를 이용한 소셜 로그인 시스템입니다.

따라서 OAuth2 인증 과정에서 JWTFilter가 어떤 위치에 배치되는지 추가로 확인해야 합니다.

다만 다음 설정 자체가 무조건 잘못된 것은 아닙니다.

```java
.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
)
```

이러한 방식은 JWT 인증을 구현할 때 사용할 수 있습니다.

문제는 **필터의 실행 순서와 JWTFilter의 실패 처리 방식이 결합했을 때** 발생합니다.

예를 들어 JWTFilter가 로그인 관련 요청보다 먼저 실행되고, 만료된 JWT에 대해 즉시 401 응답을 반환한다면 OAuth2 로그인 요청을 가로막을 수 있습니다.

#### 2. 인증 실패 처리

기존 JWTFilter에서는 다음과 같이 만료된 JWT를 처리할 수 있습니다.

```java
try {

    Claims claims =
            jwtUtil.parseAndValidate(token);

    // 인증 객체 생성

} catch (ExpiredJwtException e) {

    response.sendError(
            HttpServletResponse.SC_UNAUTHORIZED,
            "Authentication token expired"
    );

    return;
}
```

이 처리는 일반적인 보호 API 요청에서는 적절할 수 있습니다.

만료된 JWT로는 인증된 사용자로 인정할 수 없기 때문입니다.

하지만 재로그인을 시작하는 요청이라면 문제가 달라집니다.

```text
GET /oauth2/authorization/naver
```

이 요청은 기존 JWT를 검증하기 위한 요청이 아닙니다.

새로운 OAuth2 로그인을 시작하기 위한 요청입니다.

따라서 기존 JWT가 만료되었다는 이유로 이 요청까지 차단하면 사용자는 새로운 JWT를 발급받을 기회를 잃게 됩니다.

---

### 해결 방법 1. JWTFilter 실행 위치 변경

첫 번째 해결 방법은 JWTFilter를 OAuth2LoginAuthenticationFilter 뒤에 등록하는 것입니다.

#### 1. SecurityConfig 수정

기존 코드에서는 다음과 같이 등록했습니다.

```java
http.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
);
```

이를 다음과 같이 변경합니다.

```java
http.addFilterAfter(
        new JWTFilter(jwtUtil),
        OAuth2LoginAuthenticationFilter.class
);
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.security.oauth2.client.web.OAuth2LoginAuthenticationFilter;
```

이렇게 하면 JWTFilter는 OAuth2LoginAuthenticationFilter의 등록 위치보다 뒤에 배치됩니다.

#### 2. 변경된 필터 실행 구조

개념적으로 다음과 같은 순서를 구성할 수 있습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["SecurityFilterChain"]

    B --> C["OAuth2AuthorizationRequestRedirectFilter"]

    C --> D["OAuth2LoginAuthenticationFilter"]

    D --> E["JWTFilter"]

    E --> F["AuthorizationFilter"]

    F --> G["Controller"]
```

이 설정의 목적은 OAuth2 로그인 처리가 JWT 검증에 의해 먼저 차단되지 않도록 하는 것입니다.

특히 기본 OAuth2 로그인 흐름에서는 로그인 시작 요청을 앞쪽의 OAuth2 인증 요청 필터가 처리하고, Callback 요청을 OAuth2LoginAuthenticationFilter가 처리할 수 있습니다.

해당 필터에서 응답을 완료하면 이후 필터까지 진행하지 않을 수 있습니다.

따라서 JWTFilter가 기존 로그인 처리를 방해하는 문제를 줄일 수 있습니다.

#### 3. 왜 addFilterAfter()를 사용하는가?

다음 두 설정을 비교해 보겠습니다.

**기존 방식**

```java
http.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
);
```

**변경 방식**

```java
http.addFilterAfter(
        new JWTFilter(jwtUtil),
        OAuth2LoginAuthenticationFilter.class
);
```

기존 방식은 UsernamePasswordAuthenticationFilter를 기준으로 JWTFilter의 순서를 결정합니다.

반면 변경 방식은 OAuth2 로그인 처리 필터를 기준으로 순서를 결정합니다.

OAuth2 인증과 JWT 인증을 함께 사용하는 현재 프로젝트에서는 후자의 기준이 문제 상황과 더 직접적으로 연결됩니다.

#### 4. 첫 번째 방법의 한계

필터 위치를 변경하면 기본 OAuth2 로그인 흐름에서 충돌이 해결될 수 있습니다.

하지만 이것만으로 모든 로그인 관련 경로에서 JWTFilter가 절대 실행되지 않는다고 보장할 수는 없습니다.

예를 들어 다음과 같은 경우를 생각해 볼 수 있습니다.

- OAuth2 인증 시작 경로를 사용자 정의한 경우
- OAuth2 Callback 경로를 변경한 경우
- 여러 SecurityFilterChain을 사용하는 경우
- 다른 인증 필터를 추가한 경우
- 로그인과 관련된 별도 API를 구현한 경우
- 기존 OAuth2 필터가 요청을 처리하지 않고 다음 필터로 전달한 경우

이러한 상황에서는 실제 필터 순서와 경로별 동작을 다시 확인해야 합니다.

따라서 첫 번째 방법은 기존 구성의 문제를 해결할 수 있는 방법이지만, 로그인 경로를 명시적으로 JWT 검증 대상에서 제외하는 방식도 함께 이해하는 것이 좋습니다.

---

### 해결 방법 2. JWTFilter에서 로그인 경로 제외

두 번째 방법은 JWTFilter 내부에서 로그인 관련 경로를 확인하고 JWT 검증을 수행하지 않는 것입니다.

이 방법은 필터의 위치와 관계없이 특정 요청을 JWT 검증 대상에서 제외하도록 구성하는 접근 방식입니다.

#### 1. 로그인 관련 경로

기본 OAuth2 Client 구성에서는 다음과 같은 경로를 사용합니다.

| 경로 | 역할 |
|---|---|
| `/oauth2/authorization/naver` | 네이버 OAuth2 로그인 시작 |
| `/oauth2/authorization/google` | 구글 OAuth2 로그인 시작 |
| `/login/oauth2/code/naver` | 네이버 OAuth2 Callback |
| `/login/oauth2/code/google` | 구글 OAuth2 Callback |
| `/login` | 기본 또는 사용자 정의 로그인 페이지 |

이러한 경로는 새로운 인증을 시작하거나 완료하는 데 사용됩니다.

따라서 기존 JWT가 만료되었더라도 정상적으로 접근할 수 있어야 합니다.

#### 2. 요청 URI 확인

Servlet 환경에서는 다음 메서드로 요청 URI를 가져올 수 있습니다.

```java
String requestUri = request.getRequestURI();
```

예를 들어 다음과 같은 요청이 들어왔다고 가정하겠습니다.

```http
GET /oauth2/authorization/naver HTTP/1.1
Host: localhost:8080
```

`getRequestURI()`는 다음 값을 반환할 수 있습니다.

```text
/oauth2/authorization/naver
```

이 값을 이용하면 현재 요청이 OAuth2 로그인 관련 요청인지 확인할 수 있습니다.

#### 3. 조건문을 이용한 경로 제외

JWTFilter의 `doFilterInternal()` 시작 부분에 다음과 같은 코드를 추가할 수 있습니다.

```java
@Override
protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {

    String requestUri = request.getRequestURI();

    if (requestUri.equals("/login")
            || requestUri.startsWith("/login/oauth2/code/")
            || requestUri.startsWith("/oauth2/authorization/")) {

        filterChain.doFilter(request, response);
        return;
    }

    // JWT 추출 및 검증 로직
}
```

이 코드는 현재 요청이 로그인 관련 경로인지 확인합니다.

로그인 경로라면 JWT 검증을 수행하지 않고 다음 필터로 요청을 전달합니다.

```java
filterChain.doFilter(request, response);
```

그리고 다음 코드를 이용해 현재 필터의 실행을 종료합니다.

```java
return;
```

따라서 기존 JWT가 만료되어 있더라도 로그인 관련 경로에서는 토큰 검증이 수행되지 않습니다.

#### 4. filterChain.doFilter()와 return의 역할

다음 코드를 다시 살펴보겠습니다.

```java
if (isLoginRequest) {

    filterChain.doFilter(request, response);
    return;
}
```

여기서 `filterChain.doFilter()`는 다음 필터로 요청 처리를 전달합니다.

`return`은 현재 메서드의 실행을 종료합니다.

`return`이 없다면 다음 필터에서 돌아온 뒤 JWT 검증 로직이 추가로 실행될 수 있습니다.

따라서 현재 요청을 JWT 검증 대상에서 제외하려면 다음 두 동작이 함께 필요합니다.

```text
로그인 요청 확인
      |
      v
filterChain.doFilter()
      |
      v
다음 필터로 요청 전달
      |
      v
return
      |
      v
JWTFilter 실행 종료
```

이렇게 하면 JWT 검증 과정을 건너뛰고 OAuth2 인증을 정상적으로 진행할 수 있습니다.

---

### OncePerRequestFilter의 shouldNotFilter() 활용

앞서 살펴본 방식은 `doFilterInternal()` 내부에서 직접 경로를 확인하는 방법입니다.

하지만 Spring Framework는 이러한 요구사항을 처리할 수 있는 메서드를 이미 제공합니다.

바로 `shouldNotFilter()`입니다.

#### 1. shouldNotFilter()란?

`OncePerRequestFilter`는 특정 요청에 대해 필터 실행을 생략할지 결정할 수 있는 메서드를 제공합니다.

```java
protected boolean shouldNotFilter(
        HttpServletRequest request
) throws ServletException
```

이 메서드가 `true`를 반환하면 해당 요청에서 `doFilterInternal()`의 실행을 건너뛰고 다음 필터로 진행합니다.

반대로 `false`를 반환하면 기존 JWT 검증 로직을 실행합니다.

따라서 로그인 경로 제외 기능을 `doFilterInternal()` 내부에 직접 작성하지 않고 별도로 분리할 수 있습니다.

#### 2. shouldNotFilter() 구현

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    String path = request.getServletPath();

    return path.equals("/login")
            || path.startsWith("/login/oauth2/code/")
            || path.startsWith("/oauth2/authorization/");
}
```

이렇게 구현하면 OAuth2 로그인 관련 경로에서는 JWT 검증이 실행되지 않습니다.

반면 일반적인 API 요청에서는 JWTFilter가 정상적으로 실행됩니다.

예를 들어 다음과 같습니다.

| 요청 경로 | shouldNotFilter() | JWT 검증 |
|---|---|---|
| `/login` | true | 생략 |
| `/oauth2/authorization/naver` | true | 생략 |
| `/oauth2/authorization/google` | true | 생략 |
| `/login/oauth2/code/naver` | true | 생략 |
| `/login/oauth2/code/google` | true | 생략 |
| `/my` | false | 수행 |
| `/api/users/me` | false | 수행 |
| `/api/orders` | false | 수행 |

이 방식은 로그인 요청과 API 인증 요청의 책임을 명확하게 구분할 수 있다는 장점이 있습니다.

#### 3. getRequestURI()와 getServletPath()의 차이

앞서 다음 메서드를 사용했습니다.

```java
request.getRequestURI();
```

이번에는 다음 메서드를 사용했습니다.

```java
request.getServletPath();
```

두 메서드는 비슷해 보이지만 반환하는 값에 차이가 있을 수 있습니다.

예를 들어 애플리케이션이 다음 Context Path를 사용한다고 가정하겠습니다.

```properties
server.servlet.context-path=/app
```

그리고 사용자가 다음 주소로 요청합니다.

```text
http://localhost:8080/app/oauth2/authorization/naver
```

일반적인 루트 Servlet 매핑 환경에서 두 메서드의 결과는 다음과 같을 수 있습니다.

```text
getRequestURI()

/app/oauth2/authorization/naver
```

```text
getServletPath()

/oauth2/authorization/naver
```

따라서 다음과 같은 코드에는 문제가 발생할 수 있습니다.

```java
request.getRequestURI()
        .startsWith("/oauth2/");
```

Context Path가 `/app`이라면 요청 URI가 `/app/oauth2/`로 시작하기 때문입니다.

반면 Servlet Path를 사용하면 애플리케이션의 Context Path와 구분하여 경로를 비교할 수 있습니다.

다만 Servlet 매핑이 사용자 정의되어 있다면 `getServletPath()`와 `getPathInfo()`의 관계까지 확인해야 합니다.

#### 4. 단순 문자열 비교와 RequestMatcher

경로 비교를 직접 구현할 수도 있지만 Spring Security는 요청 경로를 비교하기 위한 `RequestMatcher`도 제공합니다.

예를 들어 Spring Security 6.x에서는 다음과 같은 방식을 사용할 수 있습니다.

```java
private final RequestMatcher loginRequestMatcher =
        new OrRequestMatcher(
                new AntPathRequestMatcher("/login"),
                new AntPathRequestMatcher("/login/oauth2/code/**"),
                new AntPathRequestMatcher("/oauth2/authorization/**")
        );
```

그리고 다음과 같이 사용할 수 있습니다.

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    return loginRequestMatcher.matches(request);
}
```

다만 `AntPathRequestMatcher`는 Spring Security 버전에 따라 Deprecated 상태이거나 대체 API 사용이 권장될 수 있습니다.

또한 Spring Security 7.x에서는 사용할 수 없는 API가 있을 수 있으므로 버전에 맞는 `RequestMatcher`를 선택해야 합니다.

이번 예제에서는 의존성과 버전 차이를 줄이기 위해 간단한 Servlet Path 비교 방식을 사용하겠습니다.

---

### JWTFilter 전체 코드 개선

앞서 구현한 JWT 검증 필터에 `shouldNotFilter()`를 추가하겠습니다.

이번 코드는 기존 프로젝트의 다음 클래스들을 재사용합니다.

```text
JWTUtil

UserDTO

CustomOAuth2User
```

`JWTUtil`에는 JWT를 검증하고 Claims를 반환하는 다음 메서드가 있다고 가정합니다.

```java
public Claims parseAndValidate(String token)
```

또한 `CustomOAuth2User`에는 다음 생성자가 있다고 가정합니다.

```java
public CustomOAuth2User(
        UserDTO userDTO,
        Map<String, Object> attributes
)
```

#### 1. 개선된 JWTFilter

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

    private static final String COOKIE_NAME =
            "Authorization";

    private final JWTUtil jwtUtil;

    public JWTFilter(JWTUtil jwtUtil) {
        this.jwtUtil = jwtUtil;
    }

    /**
     * JWT 검증을 수행하지 않을 요청
     */
    @Override
    protected boolean shouldNotFilter(
            HttpServletRequest request
    ) {

        String path = request.getServletPath();

        return path.equals("/login")
                || path.startsWith("/login/oauth2/code/")
                || path.startsWith("/oauth2/authorization/");
    }

    /**
     * JWT 검증 및 Spring Security 인증 등록
     */
    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        // 1. 쿠키에서 JWT 추출
        String token = resolveJwtFromCookie(request);

        // 2. JWT가 없으면 다음 필터로 진행
        if (token == null) {

            filterChain.doFilter(request, response);
            return;
        }

        try {

            // 3. JWT 서명 및 만료 시간 검증
            Claims claims =
                    jwtUtil.parseAndValidate(token);

            // 4. 사용자 정보 조회
            String username =
                    claims.get("username", String.class);

            String role =
                    claims.get("role", String.class);

            // 5. 필수 정보 검증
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

            // 8. Authentication 생성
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

            // 10. 현재 요청의 인증 정보 등록
            SecurityContextHolder.setContext(context);

        } catch (ExpiredJwtException e) {

            response.sendError(
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Authentication token expired"
            );

            return;

        } catch (JwtException | IllegalArgumentException e) {

            response.sendError(
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid authentication token"
            );

            return;
        }

        // 11. 정상 인증 후 다음 필터로 진행
        filterChain.doFilter(request, response);
    }

    /**
     * Authorization 쿠키에서 JWT 추출
     */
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

이 코드에서 이번에 추가된 핵심 기능은 다음 부분입니다.

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    String path = request.getServletPath();

    return path.equals("/login")
            || path.startsWith("/login/oauth2/code/")
            || path.startsWith("/oauth2/authorization/");
}
```

이 설정으로 로그인 관련 요청에서는 JWT 검증을 건너뛸 수 있습니다.

반면 보호된 API 요청에서는 기존 JWT 검증 로직이 정상적으로 실행됩니다.

---

### SecurityConfig 전체 코드

이제 개선된 JWTFilter를 Spring Security에 등록하겠습니다.

다음 코드는 앞서 구현한 OAuth2 로그인, CORS, JWT 인증 구조를 유지하면서 필터의 위치를 변경한 예시입니다.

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

import org.springframework.security.oauth2.client.web.OAuth2LoginAuthenticationFilter;

import org.springframework.security.web.SecurityFilterChain;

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

            // 접근 권한 설정
            .authorizeHttpRequests(auth -> auth

                .requestMatchers(
                        "/",
                        "/login",
                        "/error",
                        "/oauth2/**",
                        "/login/oauth2/**"
                ).permitAll()

                .anyRequest().authenticated()
            )

            // OAuth2 로그인 설정
            .oauth2Login(oauth2 -> oauth2

                .userInfoEndpoint(userInfo -> userInfo
                    .userService(customOAuth2UserService)
                )

                .successHandler(customSuccessHandler)
            );

        // OAuth2 로그인 처리 필터 뒤에 JWTFilter 등록
        http.addFilterAfter(
                new JWTFilter(jwtUtil),
                OAuth2LoginAuthenticationFilter.class
        );

        return http.build();
    }
}
```

이 코드에서는 두 가지 보호 장치를 함께 사용합니다.

첫 번째는 JWTFilter를 OAuth2LoginAuthenticationFilter 뒤에 등록하는 것입니다.

두 번째는 JWTFilter의 `shouldNotFilter()`에서 로그인 관련 경로를 제외하는 것입니다.

이렇게 하면 기본적인 OAuth2 로그인 흐름을 JWT 검증 로직과 분리할 수 있습니다.

단, 다음 사항은 구분해야 합니다.

**`permitAll()`과 `shouldNotFilter()`는 서로 다른 역할을 수행합니다.**

---

### permitAll()과 shouldNotFilter()의 차이

#### 1. permitAll()

다음 설정을 살펴보겠습니다.

```java
.requestMatchers(
        "/oauth2/**",
        "/login/oauth2/**"
).permitAll()
```

이 설정은 해당 경로에 대한 접근을 인증 없이 허용하도록 Spring Security의 인가 정책을 구성합니다.

하지만 이것만으로 앞서 등록된 사용자 정의 JWTFilter가 실행되지 않는 것은 아닙니다.

예를 들어 다음과 같은 상황입니다.

```text
HTTP 요청
   |
   v
JWTFilter
   |
   v
JWT 만료 오류
   |
   v
401 응답
```

JWTFilter가 먼저 요청을 거부한다면 이후 인가 단계의 `permitAll()`까지 도달하지 못할 수 있습니다.

따라서 `permitAll()`만으로 JWT 검증 충돌을 해결할 수는 없습니다.

#### 2. shouldNotFilter()

반면 다음 코드는 JWTFilter 자체의 실행 여부를 결정합니다.

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    String path = request.getServletPath();

    return path.startsWith("/oauth2/authorization/")
            || path.startsWith("/login/oauth2/code/");
}
```

해당 요청에서는 JWTFilter의 `doFilterInternal()`이 실행되지 않습니다.

따라서 만료된 JWT를 검사하는 로직도 실행되지 않습니다.

#### 3. 두 설정 비교

| 구분 | permitAll() | shouldNotFilter() |
|---|---|---|
| 설정 위치 | SecurityConfig | JWTFilter |
| 목적 | 인증 없이 접근 허용 | 특정 요청에서 JWT 검증 생략 |
| 작동 단계 | 인가 처리 | 사용자 정의 필터 |
| JWT 파싱 생략 | 보장하지 않음 | 가능 |
| 로그인 요청 보호 | 인가 정책 허용 | JWT 검증 충돌 방지 |

두 설정은 목적이 다르므로 상황에 따라 함께 사용해야 합니다.

---

### 구조

#### 1. 문제 발생 전 구조

JWTFilter가 OAuth2 로그인 요청을 먼저 검사하고, 만료된 JWT가 존재하면 요청을 거부하는 상황입니다.

```mermaid
sequenceDiagram
    participant R as React
    participant B as Browser
    participant J as JWTFilter
    participant O as OAuth2 Login

    R->>B: 네이버 로그인 요청

    B->>J: OAuth2 로그인 URL 요청

    Note over B,J: 만료된 JWT 쿠키 전달

    J->>J: JWT 검증

    J->>J: JWT 만료 확인

    J-->>B: 401 Unauthorized

    Note over O: OAuth2 로그인 처리에 도달하지 못함

    B-->>R: 인증 실패

    R->>B: 로그인 재시도

    B->>J: 동일 요청 반복
```

이 경우 재로그인을 시도하더라도 기존 만료 JWT 때문에 로그인 처리가 차단됩니다.

#### 2. 문제 해결 후 구조

로그인 관련 경로에서는 JWT 검증을 생략하도록 개선합니다.

```mermaid
sequenceDiagram
    participant R as React
    participant B as Browser
    participant J as JWTFilter
    participant O as OAuth2 Login
    participant N as Naver
    participant H as CustomSuccessHandler

    R->>B: 네이버 로그인 요청

    B->>O: /oauth2/authorization/naver

    O->>N: OAuth2 인증 요청

    N-->>B: 로그인 페이지

    B->>N: 사용자 로그인

    N-->>B: Authorization Code

    B->>O: /login/oauth2/code/naver

    Note over J: 로그인 경로는 JWT 검증 제외

    O->>O: OAuth2 인증 처리

    O->>H: 로그인 성공

    H->>H: 새로운 JWT 발급

    H-->>B: Set-Cookie 및 React 리다이렉트

    B-->>R: React 페이지 복귀
```

이 구조에서는 기존 JWT가 만료되더라도 새로운 OAuth2 인증을 정상적으로 진행할 수 있습니다.

#### 3. 로그인 이후 API 인증

재로그인이 완료되면 새로운 JWT가 발급됩니다.

이후 보호된 API를 호출할 때는 기존처럼 JWTFilter가 동작해야 합니다.

```mermaid
flowchart TD
    A["React API 요청"] --> B["JWT 쿠키 전달"]

    B --> C["JWTFilter"]

    C --> D{"로그인 관련 경로?"}

    D -->|Yes| E["JWT 검증 생략"]

    D -->|No| F["JWT 유효성 검증"]

    F --> G{"JWT 유효?"}

    G -->|No| H["401 Unauthorized"]

    G -->|Yes| I["Authentication 생성"]

    I --> J["SecurityContextHolder 등록"]

    J --> K["AuthorizationFilter"]

    K --> L["Controller"]
```

이처럼 로그인 경로와 보호된 API 경로를 구분하면 JWT 검증의 목적을 유지하면서 재로그인 문제를 해결할 수 있습니다.

---

### 실무에서의 활용

#### 1. 필터 순서와 필터 적용 대상을 함께 관리한다

JWTFilter를 특정 필터보다 앞이나 뒤에 등록하는 것만으로 모든 문제가 해결되지는 않습니다.

실제 서비스에서는 필터의 위치뿐 아니라 어떤 요청에 적용할 것인지도 중요합니다.

예를 들어 다음과 같이 역할을 구분할 수 있습니다.

| 요청 | JWT 검증 |
|---|---|
| OAuth2 로그인 시작 | 제외 |
| OAuth2 Callback | 제외 |
| 공개 API | 정책에 따라 결정 |
| 사용자 정보 API | 필요 |
| 주문 API | 필요 |
| 관리자 API | 필요 |

이처럼 인증 방식에 따라 검증 대상을 명시적으로 구분하는 것이 좋습니다.

#### 2. 로그인 경로를 지나치게 넓게 제외하지 않는다

다음과 같은 코드는 주의해야 합니다.

```java
return path.startsWith("/login");
```

이 조건은 다음 경로에도 적용될 수 있습니다.

```text
/login

/login/oauth2/code/naver

/login-history

/login-admin
```

실제 서비스에서 `/login-history`나 `/login-admin`처럼 보호되어야 할 API를 구현했다면 의도하지 않게 JWT 검증을 건너뛸 수 있습니다.

따라서 다음과 같이 실제 인증 흐름에 사용되는 경로만 제외하는 것이 좋습니다.

```java
return path.equals("/login")
        || path.startsWith("/login/oauth2/code/")
        || path.startsWith("/oauth2/authorization/");
```

다만 JWT 검증 제외가 곧 접근 허용을 의미하는 것은 아닙니다.

최종 접근 권한은 별도의 Spring Security 인가 정책에서 확인해야 합니다.

#### 3. 만료된 JWT는 정상적인 인증 실패로 처리한다

JWT가 만료되었을 때 모든 요청을 그대로 통과시켜서는 안 됩니다.

예를 들어 다음과 같은 API 요청은 인증이 필요합니다.

```http
GET /api/users/me HTTP/1.1
Cookie: Authorization=<expired-jwt>
```

이 경우에는 JWT 만료를 확인하고 인증 실패로 처리해야 합니다.

```java
catch (ExpiredJwtException e) {

    response.sendError(
            HttpServletResponse.SC_UNAUTHORIZED,
            "Authentication token expired"
    );

    return;
}
```

중요한 것은 **로그인 요청에서는 기존 JWT 검증을 생략하되, 보호된 API 요청에서는 정상적으로 검증해야 한다는 점**입니다.

#### 4. 만료된 JWT 쿠키를 제거하는 정책을 고려한다

JWT가 만료되었더라도 브라우저에 쿠키가 남아 있으면 이후 요청에서도 계속 전달될 수 있습니다.

따라서 인증 실패 시 해당 쿠키를 제거하는 정책을 고려할 수 있습니다.

예를 들어 다음과 같은 방식입니다.

```java
ResponseCookie expiredCookie =
        ResponseCookie.from("Authorization", "")
                .httpOnly(true)
                .secure(true)
                .sameSite("Lax")
                .path("/")
                .maxAge(Duration.ZERO)
                .build();

response.addHeader(
        HttpHeaders.SET_COOKIE,
        expiredCookie.toString()
);
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;

import java.time.Duration;
```

이 코드는 JWT 인증 쿠키를 삭제하도록 브라우저에 응답하는 예시입니다.

다만 쿠키 삭제가 정상적으로 이루어지려면 기존 쿠키의 Domain과 Path 등이 일치해야 합니다.

또한 `Secure`와 `SameSite` 설정은 개발 환경과 운영 환경에 맞게 구성해야 합니다.

쿠키를 삭제한다고 해서 이미 발급한 JWT의 암호학적 유효성이 즉시 사라지는 것은 아닙니다.

JWT 자체를 강제로 폐기해야 한다면 별도의 토큰 폐기 전략이 필요할 수 있습니다.

#### 5. 401 응답과 로그인 리다이렉트를 구분한다

보호된 API에서 인증이 실패했을 때는 401 응답을 반환하는 것이 적절한 경우가 많습니다.

반면 브라우저 기반 로그인에서는 로그인 페이지로 리다이렉트하는 방식이 자연스러울 수 있습니다.

두 경우를 구분해야 합니다.

```text
보호된 API
    |
    v
JWT 만료
    |
    v
401 Unauthorized
```

```text
OAuth2 로그인 시작
    |
    v
외부 인증 서버 이동
```

REST API에서 인증 실패가 발생할 때마다 서버가 OAuth2 로그인 페이지로 리다이렉트한다면 프론트엔드에서 예상하지 못한 동작이 발생할 수 있습니다.

예를 들어 JSON 응답을 기대했는데 HTML 로그인 페이지가 반환될 수 있습니다.

따라서 API 인증 실패와 브라우저 로그인 시작을 서로 다른 정책으로 관리하는 것이 좋습니다.

#### 6. 프론트엔드에서 무한 재시도를 방지한다

백엔드의 JWTFilter를 개선하더라도 프론트엔드에서 인증 실패를 무한히 재시도하도록 구현하면 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 코드는 주의해야 합니다.

```javascript
async function requestData() {

    const response = await fetch(
        "http://localhost:8080/api/users/me",
        {
            credentials: "include"
        }
    );

    if (response.status === 401) {
        return requestData();
    }

    return response.json();
}
```

401 응답을 받을 때마다 같은 요청을 다시 실행합니다.

JWT가 만료되어 있다면 반복적으로 401 응답을 받을 수 있습니다.

이를 방지하려면 인증 실패를 사용자에게 전달하고, 재로그인을 명시적으로 수행하도록 구성할 수 있습니다.

```javascript
async function requestData() {

    const response = await fetch(
        "http://localhost:8080/api/users/me",
        {
            credentials: "include"
        }
    );

    if (response.status === 401) {

        throw new Error("로그인이 만료되었습니다.");
    }

    if (!response.ok) {

        throw new Error(
            `API 요청 실패: ${response.status}`
        );
    }

    return response.json();
}
```

이후 사용자가 재로그인을 선택하면 OAuth2 로그인 요청을 시작합니다.

```javascript
function handleNaverLogin() {

    window.location.href =
        "http://localhost:8080/oauth2/authorization/naver";
}
```

이렇게 하면 인증 실패와 재로그인 시도를 명확하게 분리할 수 있습니다.

#### 7. OAuth2 로그인 경로를 변경했다면 제외 조건도 변경한다

Spring Security에서는 OAuth2 인증 시작 경로와 Callback 경로를 사용자 정의할 수 있습니다.

예를 들어 다음과 같이 변경할 수 있습니다.

```text
기본 인증 시작 경로

/oauth2/authorization/naver
```

```text
사용자 정의 인증 시작 경로

/auth/oauth2/naver
```

이 경우 JWTFilter에서도 새로운 경로를 검증 대상에서 제외해야 합니다.

```java
return path.startsWith("/auth/oauth2/");
```

따라서 인증 경로가 여러 클래스에 하드코딩되어 있다면 설정이 변경될 때 문제가 발생할 수 있습니다.

실무에서는 인증 관련 경로를 상수나 설정으로 중앙화하는 방법을 고려할 수 있습니다.

#### 8. OAuth2 로그인과 JWT API 인증을 분리한다

서비스 규모가 커지면 OAuth2 로그인과 JWT 기반 API 인증에 서로 다른 보안 정책이 필요할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
SecurityFilterChain 1
    |
    +-- /api/**
    |
    +-- JWTFilter
    |
    +-- Stateless
    |
    +-- API 인증 및 인가
```

```text
SecurityFilterChain 2
    |
    +-- /oauth2/**
    |
    +-- /login/oauth2/**
    |
    +-- OAuth2 Login
    |
    +-- 인증 요청 상태 관리
```

이러한 방식은 서로 다른 인증 흐름의 책임을 분리하는 데 도움이 됩니다.

특히 JWT 기반 API에서는 서버 세션에 의존하지 않는 인증을 구성하고, OAuth2 로그인에서는 Authorization Request와 Callback 사이의 상태를 관리하도록 구성할 수 있습니다.

다만 여러 SecurityFilterChain을 사용할 때는 `@Order`와 `securityMatcher()`를 정확하게 설정해야 합니다.

잘못 구성하면 특정 요청이 의도한 필터 체인에 들어가지 않을 수 있습니다.

또한 OAuth2 로그인용 체인에 무조건 `SessionCreationPolicy.STATELESS`를 적용하면 기본 인증 요청 저장 방식과 충돌할 수 있으므로 주의해야 합니다.

#### 9. SecurityFilterChain의 실제 순서를 확인한다

필터 순서 문제가 의심된다면 추측으로 설정을 변경하기보다 실제 등록된 필터 순서를 확인하는 것이 좋습니다.

Spring Security에서는 로그 레벨을 조정하여 필터 체인의 동작을 확인할 수 있습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```properties
logging.level.org.springframework.security=TRACE
```

실행 로그에서 JWTFilter가 어떤 요청에 대해 실행되는지 확인할 수 있습니다.

특히 다음 요청을 구분해서 확인하는 것이 중요합니다.

```text
/oauth2/authorization/naver

/login/oauth2/code/naver

/api/users/me
```

JWTFilter를 OAuth2LoginAuthenticationFilter 뒤에 등록했다면 실제 필터 체인에서도 의도한 위치에 있는지 확인해야 합니다.

로그에는 JWT 원문이나 민감한 사용자 정보가 출력되지 않도록 주의해야 합니다.

#### 10. JWTFilter를 이중 등록하지 않는다

사용자 정의 JWTFilter를 Spring Security에 등록할 때 다음과 같은 코드를 사용할 수 있습니다.

```java
http.addFilterAfter(
        new JWTFilter(jwtUtil),
        OAuth2LoginAuthenticationFilter.class
);
```

이때 동일한 필터를 Servlet Filter로도 등록하면 예상하지 못한 실행 순서 문제가 발생할 수 있습니다.

예를 들어 JWTFilter에 `@Component`를 선언하고, 동시에 SecurityFilterChain에 수동 등록하는 경우입니다.

```java
@Component
public class JWTFilter extends OncePerRequestFilter {
}
```

Spring Boot는 Filter 타입의 Bean을 Servlet 필터로 자동 등록할 수 있습니다.

따라서 사용자 정의 필터가 Spring Security 내부와 Servlet 컨테이너 양쪽에서 등록될 수 있습니다.

이러한 상황에서는 필터 실행 순서가 예상과 달라질 수 있습니다.

이번 예제에서는 JWTFilter를 `@Component`로 등록하지 않고 SecurityConfig에서 직접 생성하는 방식으로 구성했습니다.

#### 11. JWT 만료와 OAuth2 세션 만료를 구분한다

OAuth2 로그인 과정에서는 인증 요청 상태를 관리하기 위해 HTTP 세션을 사용할 수 있습니다.

반면 JWT는 자체 서비스가 발급한 토큰입니다.

따라서 다음은 서로 다른 만료 상황입니다.

```text
자체 JWT 만료
```

```text
OAuth2 인증 요청 상태 만료
```

JWT가 만료되었다고 해서 반드시 OAuth2 인증 요청 상태도 만료되는 것은 아닙니다.

반대로 OAuth2 인증 과정에 필요한 세션이 사라졌다면 JWTFilter 문제를 해결해도 Callback 처리가 실패할 수 있습니다.

따라서 재로그인 오류를 분석할 때는 JWT 만료뿐 아니라 OAuth2 State와 인증 요청 저장소의 상태도 확인해야 합니다.

#### 12. 사용자 인증 실패와 필터 실행 실패를 구분한다

로그인이 실패했다고 해서 항상 OAuth2 인증 자체가 실패한 것은 아닙니다.

다음과 같이 실패 지점이 다를 수 있습니다.

| 실패 지점 | 가능한 원인 |
|---|---|
| JWTFilter | JWT 만료, 서명 오류 |
| OAuth2 인증 시작 | Client Registration 설정 문제 |
| OAuth2 Callback | State 불일치, Authorization Code 오류 |
| CustomOAuth2UserService | 사용자 정보 처리 오류 |
| CustomSuccessHandler | JWT 발급 또는 리다이렉트 오류 |
| React | 반복 요청 또는 잘못된 리다이렉트 |

따라서 어떤 필터에서 요청이 중단되는지 확인하는 것이 중요합니다.

#### 13. 인증 성공 후 이전 JWT가 정상적으로 교체되는지 확인한다

재로그인이 성공하면 기존 JWT 대신 새로운 JWT가 사용되어야 합니다.

예를 들어 기존 쿠키가 다음과 같다고 가정하겠습니다.

```http
Cookie: Authorization=<expired-jwt>
```

로그인 성공 이후 서버가 새로운 JWT를 발급합니다.

```http
Set-Cookie: Authorization=<new-jwt>; HttpOnly; Path=/
```

브라우저는 쿠키의 이름, 도메인 및 경로 등을 기준으로 쿠키를 관리합니다.

따라서 새 쿠키가 기존 쿠키를 정상적으로 대체하는지 확인해야 합니다.

쿠키의 Path나 Domain이 달라졌다면 같은 이름의 쿠키가 여러 개 존재할 수 있습니다.

이 경우 서버가 예상하지 못한 JWT를 조회하는 문제가 발생할 수 있으므로 주의해야 합니다.

#### 14. 로그인 화면의 반복 새로고침을 네트워크 요청으로 분석한다

실제 무한 루프가 발생했다면 브라우저 개발자 도구의 Network 탭에서 어떤 요청이 반복되는지 확인해야 합니다.

예를 들어 다음과 같은 패턴이 나타날 수 있습니다.

```text
GET /oauth2/authorization/naver
    |
    v
401 Unauthorized
    |
    v
GET /oauth2/authorization/naver
    |
    v
401 Unauthorized
```

또는 다음과 같은 패턴일 수 있습니다.

```text
GET /api/users/me
    |
    v
401 Unauthorized
    |
    v
React 로그인 리다이렉트
    |
    v
GET /oauth2/authorization/naver
    |
    v
React 복귀
    |
    v
GET /api/users/me
    |
    v
401 Unauthorized
```

두 경우는 비슷하게 보일 수 있지만 원인이 다를 수 있습니다.

첫 번째는 로그인 요청 자체가 JWT 검증에 의해 차단되는 상황입니다.

두 번째는 로그인 이후에도 인증 상태를 정상적으로 유지하지 못하거나 프론트엔드의 재시도 로직에 문제가 있는 상황일 수 있습니다.

따라서 실제 요청의 반복 순서와 응답 상태를 함께 확인해야 합니다.

---

### 테스트

#### 1. 테스트 목표

이번 변경 사항의 핵심은 OAuth2 로그인 요청이 JWT 검증에 의해 차단되지 않는지 확인하는 것입니다.

따라서 다음 테스트가 필요합니다.

| 번호 | 테스트 상황 | 기대 결과 |
|---|---|---|
| 1 | JWT 없이 네이버 로그인 요청 | JWT 검증 생략 |
| 2 | 만료된 JWT로 네이버 로그인 요청 | JWT 검증 생략 |
| 3 | 만료된 JWT로 OAuth2 Callback 요청 | JWT 검증 생략 |
| 4 | 만료된 JWT로 보호 API 요청 | 401 응답 |
| 5 | 정상 JWT로 보호 API 요청 | 인증 객체 생성 |
| 6 | 잘못된 서명의 JWT로 API 요청 | 401 응답 |
| 7 | JWT 없이 보호 API 요청 | 인가 단계에서 인증 필요 처리 |
| 8 | 재로그인 성공 | 새로운 JWT 발급 |
| 9 | 새로운 JWT로 API 요청 | 정상 응답 |
| 10 | 로그인 반복 시도 | 무한 루프 없이 정상 처리 |

#### 2. 로그인 경로 제외 테스트

먼저 JWTFilter가 OAuth2 로그인 경로에서는 JWTUtil을 호출하지 않는지 확인할 수 있습니다.

```java
import com.example.oauth2.jwt.JWTFilter;
import com.example.oauth2.jwt.JWTUtil;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;

import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class JWTFilterTest {

    @Test
    void 만료된_JWT가_있어도_로그인_경로는_검증하지_않는다()
            throws Exception {

        // given
        JWTUtil jwtUtil = mock(JWTUtil.class);

        JWTFilter jwtFilter =
                new JWTFilter(jwtUtil);

        MockHttpServletRequest request =
                new MockHttpServletRequest(
                        "GET",
                        "/oauth2/authorization/naver"
                );

        request.setServletPath(
                "/oauth2/authorization/naver"
        );

        request.setCookies(
                new Cookie(
                        "Authorization",
                        "expired-token"
                )
        );

        MockHttpServletResponse response =
                new MockHttpServletResponse();

        MockFilterChain filterChain =
                new MockFilterChain();

        // when
        jwtFilter.doFilter(
                request,
                response,
                filterChain
        );

        // then
        verifyNoInteractions(jwtUtil);

        assertNotNull(
                filterChain.getRequest()
        );

        assertEquals(
                200,
                response.getStatus()
        );
    }
}
```

이 테스트에서 중요한 부분은 다음과 같습니다.

```java
verifyNoInteractions(jwtUtil);
```

JWTUtil이 호출되지 않았다는 사실을 확인합니다.

따라서 로그인 경로에서 JWT 검증이 실행되지 않았음을 검증할 수 있습니다.

다만 이 테스트는 JWTFilter 단위의 동작만 확인합니다.

실제 OAuth2 로그인 전체 과정이 정상적으로 실행되는지 확인하려면 Spring Security 필터 체인을 포함한 통합 테스트가 추가로 필요합니다.

#### 3. 보호 API에서는 만료 JWT를 거부하는지 확인

로그인 경로에서는 JWT 검증을 생략해야 하지만, 보호된 API에서는 검증이 필요합니다.

다음과 같은 테스트를 작성할 수 있습니다.

```java
@Test
void 보호된_API에서는_잘못된_JWT를_거부한다()
        throws Exception {

    // given
    JWTUtil jwtUtil = mock(JWTUtil.class);

    when(
        jwtUtil.parseAndValidate("invalid-token")
    ).thenThrow(
        new JwtException("Invalid JWT")
    );

    JWTFilter jwtFilter =
            new JWTFilter(jwtUtil);

    MockHttpServletRequest request =
            new MockHttpServletRequest(
                    "GET",
                    "/api/users/me"
            );

    request.setServletPath(
            "/api/users/me"
    );

    request.setCookies(
            new Cookie(
                    "Authorization",
                    "invalid-token"
            )
    );

    MockHttpServletResponse response =
            new MockHttpServletResponse();

    MockFilterChain filterChain =
            new MockFilterChain();

    // when
    jwtFilter.doFilter(
            request,
            response,
            filterChain
    );

    // then
    assertEquals(
            401,
            response.getStatus()
    );

    verify(jwtUtil).parseAndValidate(
            "invalid-token"
    );

    assertNull(
            filterChain.getRequest()
    );
}
```

이 테스트는 보호된 API 요청에서 JWT 검증이 정상적으로 실행되는지 확인합니다.

또한 유효하지 않은 JWT를 전달했을 때 다음 필터로 요청을 전달하지 않는지도 검증합니다.

---

### 정리

Spring Security OAuth2 Client와 JWT 기반 인증을 함께 사용할 때는 인증 필터의 실행 순서와 적용 대상을 정확하게 이해해야 합니다.

JWTFilter는 클라이언트가 전달한 JWT를 검증하고 Spring Security에 인증 정보를 등록하는 역할을 담당합니다.

하지만 JWTFilter가 OAuth2 로그인 관련 요청까지 검증하도록 구성되어 있다면 문제가 발생할 수 있습니다.

특히 브라우저에 만료된 JWT가 남아 있는 상태에서 재로그인을 시도하면 JWT 검증 오류로 인해 OAuth2 인증이 정상적으로 진행되지 않을 수 있습니다.

이러한 상황에서 프론트엔드가 인증 실패를 감지하고 로그인을 반복적으로 시도한다면 재로그인 무한 루프가 발생할 수 있습니다.

이를 해결하기 위해 두 가지 방법을 살펴봤습니다.

**첫 번째 방법은 JWTFilter의 등록 위치를 변경하는 것입니다.**

```java
http.addFilterAfter(
        new JWTFilter(jwtUtil),
        OAuth2LoginAuthenticationFilter.class
);
```

이렇게 하면 OAuth2 로그인 처리 필터를 기준으로 JWTFilter의 위치를 조정할 수 있습니다.

**두 번째 방법은 로그인 관련 경로를 JWT 검증 대상에서 제외하는 것입니다.**

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    String path = request.getServletPath();

    return path.equals("/login")
            || path.startsWith("/login/oauth2/code/")
            || path.startsWith("/oauth2/authorization/");
}
```

이렇게 구성하면 OAuth2 로그인을 시작하거나 완료하는 요청에서는 기존 JWT를 검증하지 않습니다.

반면 일반적인 보호 API 요청에서는 JWTFilter가 정상적으로 동작합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B{"요청 경로 확인"}

    B -->|OAuth2 로그인| C["JWT 검증 생략"]

    C --> D["OAuth2 인증 처리"]

    D --> E["로그인 성공"]

    E --> F["새로운 JWT 발급"]

    B -->|보호된 API| G["JWTFilter"]

    G --> H{"JWT 유효성 검증"}

    H -->|정상| I["Authentication 생성"]

    I --> J["SecurityContextHolder 등록"]

    J --> K["API 실행"]

    H -->|만료 또는 오류| L["401 Unauthorized"]
```

이번 오류를 통해 확인할 수 있는 중요한 설계 원칙이 있습니다.

**인증 필터는 모든 요청에 일괄적으로 적용하는 것이 아니라, 해당 인증 방식이 필요한 요청에 정확하게 적용해야 합니다.**

OAuth2 로그인 요청은 새로운 인증을 시작하기 위한 요청입니다.

반면 JWT 기반 API 요청은 기존 인증 정보를 검증하기 위한 요청입니다.

두 요청의 목적이 다르므로 인증 필터의 역할도 구분해야 합니다.

또한 `permitAll()`은 인가 정책을 설정하는 것이며, 사용자 정의 필터의 실행 자체를 생략하는 기능은 아닙니다.

따라서 로그인 관련 요청에서 JWT 검증을 제외하려면 `shouldNotFilter()`와 같은 명시적인 필터 제외 정책을 활용할 수 있습니다.

실무에서는 필터 위치 조정과 경로 제외 정책을 함께 검토하고, 인증 실패 시 쿠키 정리와 프론트엔드의 재시도 제한까지 고려하는 것이 좋습니다.

#### 한 줄 요약

**Spring Security OAuth2 + JWT 환경에서 재로그인 무한 루프가 발생한다면, JWTFilter의 실행 위치를 확인하고 OAuth2 로그인 및 Callback 경로를 JWT 검증 대상에서 제외하여 만료된 토큰이 새로운 로그인 과정을 차단하지 않도록 구성해야 합니다.**
