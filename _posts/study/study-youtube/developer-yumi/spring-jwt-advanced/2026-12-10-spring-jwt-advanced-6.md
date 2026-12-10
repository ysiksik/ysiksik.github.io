---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 6. Refresh로 Access 재발급 (reissue)
date: '2026-12-10 00:00:05 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 6. Refresh로 Access 재발급 (reissue)
[https://youtu.be/7PilTsvVe4s?si=BYqS5FWYu_ZsZ9mL](https://youtu.be/7PilTsvVe4s?si=BYqS5FWYu_ZsZ9mL)

# 스프링 JWT 심화 - 6. Refresh로 Access 재발급 (reissue)
{:toc}

---


### Spring Security JWT 심화 - Refresh Token을 이용한 Access Token 재발급(reissue) 구현

Spring Security와 JWT를 이용한 인증 시스템에서는 사용자가 로그인에 성공하면 Access Token을 발급하고, 이후 인증이 필요한 API 요청에서 해당 토큰을 검증합니다.

앞서 구현한 인증 시스템에서는 Access Token과 Refresh Token을 분리했습니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 새로운 Access Token을 발급받기 위해 사용합니다.

로그인에 성공하면 다음과 같은 토큰을 발급합니다.

| 구분 | Access Token | Refresh Token |
|---|---|---|
| 목적 | API 인증 | Access Token 재발급 |
| 유효기간 | 10분 | 24시간 |
| 전달 방식 | HTTP 응답 헤더 | HTTP 쿠키 |
| JWT category | `access` | `refresh` |
| 검증 위치 | JWTFilter | Reissue API |

기존 로그인 성공 처리에서는 다음과 같이 두 개의 토큰을 생성했습니다.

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

이후 Access Token을 응답 헤더에 전달했습니다.

```java
response.setHeader("access", access);
```

Refresh Token은 쿠키를 통해 전달했습니다.

```java
response.addCookie(
        createCookie("refresh", refresh)
);
```

이렇게 두 토큰을 발급했다면 다음으로 해결해야 할 문제가 있습니다.

**Access Token이 만료되었을 때 Refresh Token을 이용하여 새로운 Access Token을 어떻게 발급할 것인가?**

Access Token의 유효기간은 10분으로 설정했습니다.

사용자가 로그인한 뒤 10분이 지나면 기존 Access Token은 더 이상 유효하지 않습니다.

이때 사용자가 API를 호출하면 JWTFilter에서 만료 예외가 발생합니다.

```text
Access Token 만료
        |
        v
API 요청
        |
        v
JWTFilter
        |
        v
ExpiredJwtException
        |
        v
인증 실패 응답
```

그렇다고 매번 로그인 화면으로 이동시키면 사용자 경험이 저하됩니다.

사용자는 단순히 Access Token이 만료되었다는 이유로 아이디와 비밀번호를 다시 입력해야 하기 때문입니다.

이를 해결하기 위해 Refresh Token을 이용한 토큰 재발급 기능을 구현할 수 있습니다.

Refresh Token이 유효하다면 사용자의 로그인 정보를 다시 입력받지 않고 새로운 Access Token을 발급합니다.

이번에는 이 기능을 수행하는 `/reissue` API를 구현하겠습니다.

---

### 개념

#### 1. Reissue란?

Reissue는 이미 발급한 인증 토큰을 갱신하거나 다시 발급하는 작업을 의미합니다.

JWT 인증 시스템에서는 일반적으로 Access Token이 만료되었을 때 Refresh Token을 이용하여 새로운 Access Token을 발급하는 기능을 가리킵니다.

예를 들어 사용자가 오전 10시에 로그인했다고 가정하겠습니다.

서버는 다음 두 토큰을 발급합니다.

```text
Access Token

발급 시간: 10:00
만료 시간: 10:10
```

```text
Refresh Token

발급 시간: 10:00
만료 시간: 다음 날 10:00
```

사용자가 10시 15분에 API를 호출하면 어떻게 될까요?

Access Token은 이미 만료되었습니다.

따라서 해당 토큰으로 API 인증을 수행할 수 없습니다.

하지만 Refresh Token은 아직 유효합니다.

이때 클라이언트는 Refresh Token을 이용하여 새로운 Access Token을 발급받을 수 있습니다.

```mermaid
flowchart TD
    A["사용자 로그인"] --> B["Access Token 발급"]
    A --> C["Refresh Token 발급"]

    B --> D["API 요청"]

    D --> E{"Access Token 유효?"}

    E -->|정상| F["API 처리"]

    E -->|만료| G["인증 실패 응답"]

    G --> H["Reissue API 요청"]

    C --> H

    H --> I{"Refresh Token 유효?"}

    I -->|정상| J["새 Access Token 발급"]

    J --> K["기존 API 재요청"]

    K --> F

    I -->|만료 또는 오류| L["재로그인 필요"]
```

이러한 구조에서는 Access Token의 유효기간을 짧게 유지하면서 사용자에게 지속적인 로그인 경험을 제공할 수 있습니다.

#### 2. Access Token과 Refresh Token의 역할

Access Token과 Refresh Token은 모두 인증과 관련된 토큰이지만 역할이 다릅니다.

Access Token은 사용자의 API 접근 권한을 증명합니다.

반면 Refresh Token은 새로운 Access Token을 발급받을 수 있는 권한을 나타냅니다.

따라서 두 토큰은 서로 다른 엔드포인트에서 사용해야 합니다.

```text
Access Token
      |
      v
/api/users/me
/api/orders
/api/products
```

```text
Refresh Token
      |
      v
/reissue
```

여기서 중요한 점이 있습니다.

**Refresh Token은 일반적인 API 인증에 사용해서는 안 됩니다.**

Refresh Token은 Access Token보다 유효기간이 길기 때문에 일반 API에서 사용할 수 있도록 허용하면 두 토큰을 분리한 의미가 약해집니다.

따라서 JWTFilter에서는 `category`가 `access`인 토큰만 허용해야 합니다.

반대로 Reissue API에서는 `category`가 `refresh`인 토큰만 허용해야 합니다.

#### 3. Reissue API와 로그인 API의 차이

로그인 API와 Reissue API는 모두 Access Token을 발급할 수 있습니다.

하지만 사용자 인증에 사용하는 정보가 다릅니다.

| 구분 | 로그인 API | Reissue API |
|---|---|---|
| 요청 경로 | `/login` | `/reissue` |
| HTTP Method | POST | POST |
| 인증 수단 | 아이디와 비밀번호 | Refresh Token |
| 주요 검증 | 사용자 자격 증명 | Refresh Token 유효성 |
| Access Token 발급 | O | O |
| Refresh Token 발급 | O | 이번 구현에서는 X |
| 로그인 정보 재입력 | 필요 | 불필요 |

로그인은 사용자의 자격 증명을 확인하는 과정입니다.

Reissue는 기존에 발급된 Refresh Token을 확인하여 Access Token을 새롭게 발급하는 과정입니다.

따라서 두 기능은 서로 다른 책임을 가집니다.

---

### 왜 사용하는가?

#### 1. Access Token의 짧은 유효기간을 유지하기 위해

Access Token의 만료 시간을 길게 설정하면 사용자 편의성이 높아질 수 있습니다.

하지만 토큰이 유출되었을 때 공격자가 해당 토큰을 사용할 수 있는 기간도 길어집니다.

예를 들어 Access Token의 만료 시간을 30일로 설정했다고 가정하겠습니다.

```text
Access Token 유효기간: 30일
```

이때 토큰이 탈취되면 만료되기 전까지 악용될 가능성이 존재합니다.

물론 별도의 차단 목록이나 서버 측 검증 정책이 있다면 사용을 제한할 수 있습니다.

하지만 단순한 Stateless JWT 인증에서는 만료 시간에 크게 의존할 수 있습니다.

따라서 Access Token의 유효기간을 짧게 설정하고 Refresh Token으로 갱신하는 구조를 고려할 수 있습니다.

```text
Access Token: 10분

Refresh Token: 24시간
```

이렇게 하면 Access Token의 잠재적인 악용 기간을 줄이면서도 사용자가 매번 로그인하지 않도록 구성할 수 있습니다.

#### 2. 로그인 상태를 유지하기 위해

일반적인 서비스에서는 사용자가 일정 시간 동안 로그인 상태를 유지하기를 기대합니다.

예를 들어 다음과 같은 상황입니다.

사용자가 상품 목록을 조회하고 있습니다.

이후 장바구니에 상품을 추가합니다.

상품 상세 페이지로 이동합니다.

그런데 Access Token이 만료되었다는 이유로 다시 로그인해야 한다면 불편할 수 있습니다.

Reissue 기능이 있다면 다음과 같이 동작합니다.

```text
사용자 API 요청
       |
       v
Access Token 만료
       |
       v
Refresh Token으로 재발급
       |
       v
새 Access Token 저장
       |
       v
기존 API 다시 호출
       |
       v
정상 응답
```

이 과정을 클라이언트에서 자동으로 처리하면 사용자는 인증 토큰이 갱신되었다는 사실을 직접 인식하지 않아도 됩니다.

#### 3. 인증과 토큰 갱신의 책임을 분리하기 위해

JWTFilter는 일반 API 요청의 인증을 담당합니다.

반면 Reissue API는 Refresh Token을 검증하고 새로운 Access Token을 발급합니다.

두 기능을 분리하면 인증 시스템의 책임이 명확해집니다.

```mermaid
flowchart LR
    A["API 요청"] --> B["JWTFilter"]

    B --> C["Access Token 검증"]

    D["토큰 갱신 요청"] --> E["ReissueController"]

    E --> F["Refresh Token 검증"]

    F --> G["새 Access Token 발급"]
```

JWTFilter가 직접 토큰 재발급까지 수행하면 일반 API 인증과 갱신 로직이 하나의 필터에 결합됩니다.

반면 별도의 Reissue API를 구성하면 토큰 갱신 정책을 독립적으로 관리할 수 있습니다.

---

### 주요 특징

#### 1. Reissue API는 Access Token이 없어도 호출할 수 있어야 한다

Reissue API는 Access Token이 만료되었을 때 호출합니다.

따라서 유효한 Access Token이 있어야만 접근할 수 있도록 구성하면 문제가 발생합니다.

예를 들어 다음과 같은 상황입니다.

```text
Access Token 만료
       |
       v
/reissue 요청
       |
       v
Access Token 검증 필요
       |
       v
인증 실패
       |
       v
토큰 재발급 불가능
```

이러한 구조는 논리적으로 모순됩니다.

Access Token이 만료되었기 때문에 새로운 Access Token을 발급받으려는 것인데, 재발급 API에서 기존 Access Token을 요구하기 때문입니다.

따라서 `/reissue`는 Access Token 인증 없이 접근할 수 있어야 합니다.

하지만 이것이 누구나 새로운 Access Token을 발급받을 수 있다는 의미는 아닙니다.

**Reissue API에서는 Access Token 대신 Refresh Token을 반드시 검증해야 합니다.**

즉, 다음과 같이 구분해야 합니다.

```text
/reissue 접근
      |
      v
Access Token 인증 불필요
      |
      v
Refresh Token 검증 필수
```

#### 2. Refresh Token은 쿠키에서 조회한다

앞서 로그인에 성공했을 때 Refresh Token을 쿠키로 발급했습니다.

```java
response.addCookie(
        createCookie("refresh", refresh)
);
```

따라서 Reissue API에서는 요청에 포함된 쿠키를 조회해야 합니다.

브라우저에서 Refresh Token 쿠키가 전달되었다면 HTTP 요청은 다음과 같은 형태가 됩니다.

```http
POST /reissue HTTP/1.1
Host: localhost:8080
Cookie: refresh=<REFRESH_TOKEN>
```

서버에서는 `HttpServletRequest`를 이용하여 쿠키를 조회할 수 있습니다.

```java
Cookie[] cookies = request.getCookies();
```

이후 쿠키 목록에서 이름이 `refresh`인 쿠키를 찾습니다.

#### 3. Refresh Token의 만료 시간을 검증한다

Refresh Token도 JWT로 생성했기 때문에 만료 시간이 존재합니다.

예를 들어 다음과 같습니다.

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN",
  "exp": 1735776000
}
```

`exp`는 JWT의 만료 시간을 의미합니다.

Refresh Token이 만료되었다면 새로운 Access Token을 발급해서는 안 됩니다.

따라서 JWTUtil에서 JWT의 서명과 만료 시간을 검증해야 합니다.

#### 4. Refresh Token의 category를 검증한다

Refresh Token의 유효기간이 정상이라고 해서 곧바로 새로운 Access Token을 발급해서는 안 됩니다.

JWT의 `category`를 확인해야 합니다.

```java
String category =
        jwtUtil.getCategory(refresh);
```

이후 다음 조건을 검증합니다.

```java
if (!"refresh".equals(category)) {

    // 재발급 거부
}
```

이렇게 하면 Access Token이 Reissue API에 전달되었을 때 해당 요청을 거부할 수 있습니다.

#### 5. 새로운 Access Token만 발급한다

이번 구현에서는 Refresh Token을 이용하여 새로운 Access Token만 생성합니다.

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

기존 Refresh Token은 그대로 유지됩니다.

이후 새로운 Access Token을 HTTP 응답 헤더에 전달합니다.

```java
response.setHeader(
        "access",
        newAccess
);
```

따라서 클라이언트는 기존 Refresh Token을 유지하면서 새로운 Access Token을 사용할 수 있습니다.

다만 이러한 방식은 Refresh Token Rotation을 적용한 구조와는 다릅니다.

Rotation을 적용한다면 Access Token뿐 아니라 Refresh Token도 교체해야 합니다.

---

### 예제

#### 1. ReissueController 생성

먼저 토큰 재발급 요청을 처리할 Controller를 생성합니다.

```text
controller/
    |
    +-- ReissueController.java
```

이번 구현에서는 `ReissueController`가 다음 작업을 수행합니다.

```text
Refresh Token 추출
       |
       v
Refresh Token 존재 여부 확인
       |
       v
JWT 만료 및 서명 검증
       |
       v
category 검증
       |
       v
username / role 추출
       |
       v
새 Access Token 생성
       |
       v
HTTP 응답
```

기본적인 Controller 구조는 다음과 같습니다.

```java
@RestController
public class ReissueController {

    @PostMapping("/reissue")
    public ResponseEntity<?> reissue(
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        // Refresh Token 검증 및 Access Token 발급

        return ResponseEntity.ok().build();
    }
}
```

여기서 `@RestController`는 REST API 응답을 반환하는 Controller를 선언하는 애너테이션입니다.

다음 두 애너테이션을 결합한 것과 같은 역할을 합니다.

```java
@Controller
@ResponseBody
```

따라서 문자열이나 객체를 HTTP 응답 본문으로 반환하려는 경우 `@RestController`를 사용할 수 있습니다.

#### 2. JWTUtil 주입

ReissueController에서는 Refresh Token을 검증하고 새로운 Access Token을 생성해야 합니다.

이를 위해 JWTUtil을 주입합니다.

```java
private final JWTUtil jwtUtil;
```

생성자 주입 방식을 사용하면 다음과 같습니다.

```java
public ReissueController(JWTUtil jwtUtil) {

    this.jwtUtil = jwtUtil;
}
```

이렇게 주입한 JWTUtil은 다음 두 가지 기능을 수행합니다.

```text
JWT 검증
    |
    +-- 서명 검증
    +-- 만료 시간 검증
    +-- Claims 추출
```

```text
JWT 생성
    |
    +-- category
    +-- username
    +-- role
    +-- expiration
```

앞서 구현한 JWTUtil의 기능을 그대로 재사용하는 것입니다.

---

### Refresh Token 쿠키 추출

#### 1. HttpServletRequest에서 쿠키 조회

먼저 HTTP 요청에 포함된 쿠키를 조회합니다.

```java
Cookie[] cookies = request.getCookies();
```

`getCookies()`는 요청에 포함된 쿠키 배열을 반환합니다.

예를 들어 요청에 다음 쿠키들이 존재한다고 가정하겠습니다.

```http
Cookie: theme=dark; refresh=<JWT>; language=ko
```

서버에서는 각각의 쿠키에 접근할 수 있습니다.

```text
cookies[0] = theme

cookies[1] = refresh

cookies[2] = language
```

하지만 쿠키의 순서를 보장한다고 가정해서는 안 됩니다.

따라서 특정 배열 인덱스로 접근하기보다 쿠키 이름을 비교해야 합니다.

#### 2. refresh 쿠키 검색

다음과 같이 구현할 수 있습니다.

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

이 코드의 동작을 살펴보겠습니다.

먼저 Refresh Token을 저장할 변수를 선언합니다.

```java
String refresh = null;
```

이후 쿠키 목록을 조회합니다.

```java
Cookie[] cookies = request.getCookies();
```

쿠키가 존재한다면 반복문을 실행합니다.

```java
for (Cookie cookie : cookies)
```

그리고 쿠키 이름이 `refresh`인지 확인합니다.

```java
if ("refresh".equals(cookie.getName()))
```

일치하는 쿠키를 찾으면 값을 저장합니다.

```java
refresh = cookie.getValue();
```

마지막으로 반복문을 종료합니다.

```java
break;
```

#### 3. getCookies()가 null을 반환하는 경우

여기서 반드시 고려해야 할 부분이 있습니다.

`request.getCookies()`는 요청에 쿠키가 없다면 `null`을 반환할 수 있습니다.

따라서 다음 코드는 위험합니다.

```java
Cookie[] cookies = request.getCookies();

for (Cookie cookie : cookies) {

    // ...
}
```

`cookies`가 `null`이라면 `NullPointerException`이 발생합니다.

따라서 다음과 같이 확인해야 합니다.

```java
if (cookies != null) {

    for (Cookie cookie : cookies) {

        // ...
    }
}
```

Refresh Token이 없는 상황은 정상적으로 발생할 수 있는 인증 실패 상황입니다.

이를 예외적인 서버 장애로 처리해서는 안 됩니다.

---

### Refresh Token 존재 여부 검증

쿠키에서 Refresh Token을 추출했다면 값이 존재하는지 확인해야 합니다.

```java
if (refresh == null || refresh.isBlank()) {

    return ResponseEntity
            .badRequest()
            .body("refresh token null");
}
```

Refresh Token이 없다면 새로운 Access Token을 발급할 수 없습니다.

이번 구현에서는 HTTP 400을 사용하겠습니다.

```http
HTTP/1.1 400 Bad Request
```

응답 본문은 다음과 같습니다.

```text
refresh token null
```

HTTP 400은 요청이 필요한 형식이나 정보를 충족하지 못했다는 의미로 사용할 수 있습니다.

다만 인증 자격 증명이 없거나 유효하지 않은 상황을 나타내려면 HTTP 401을 사용하는 설계도 가능합니다.

중요한 것은 프론트엔드와 백엔드가 오류 처리 정책을 일관되게 정의하는 것입니다.

예를 들어 다음과 같이 구분할 수 있습니다.

| 상황 | 예시 상태 코드 |
|---|---|
| Refresh Token 쿠키 누락 | 400 또는 401 |
| Refresh Token 만료 | 401 |
| Refresh Token 서명 오류 | 401 |
| category가 refresh가 아님 | 401 |
| 정상 재발급 | 200 |

---

### Refresh Token 만료 및 서명 검증

#### 1. JWTUtil을 통한 검증

Refresh Token이 존재한다면 JWTUtil에서 검증해야 합니다.

앞서 구현한 JWTUtil에는 다음 메서드가 있습니다.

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

이 과정에서 서명과 만료 시간 등의 검증이 수행됩니다.

따라서 Refresh Token을 전달하면 다음과 같이 검증할 수 있습니다.

```java
Claims claims =
        jwtUtil.parseClaims(refresh);
```

정상적인 JWT라면 Claims를 반환합니다.

반면 만료된 JWT라면 `ExpiredJwtException`이 발생할 수 있습니다.

#### 2. 만료 예외 처리

다음과 같이 예외를 처리할 수 있습니다.

```java
try {

    Claims claims =
            jwtUtil.parseClaims(refresh);

} catch (ExpiredJwtException e) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("refresh token expired");
}
```

여기서 `ExpiredJwtException`은 JWT의 만료 시간이 지났을 때 발생하는 예외입니다.

예를 들어 다음 상황을 생각해 보겠습니다.

```text
Refresh Token 발급: 10일 10:00

Refresh Token 만료: 11일 10:00

현재 시각: 11일 12:00
```

Refresh Token은 이미 만료되었습니다.

따라서 새로운 Access Token을 발급해서는 안 됩니다.

이 경우 클라이언트는 정상적인 로그인 절차를 다시 진행해야 합니다.

#### 3. 서명 및 형식 오류도 처리해야 한다

만료 여부만 확인하는 것으로는 충분하지 않습니다.

Refresh Token의 서명이 변조되었거나 JWT 형식이 올바르지 않을 수 있습니다.

JJWT에서는 다음과 같은 예외가 발생할 수 있습니다.

```text
ExpiredJwtException

MalformedJwtException

SignatureException

UnsupportedJwtException
```

이러한 예외는 `JwtException` 계열로 처리할 수 있습니다.

따라서 다음과 같이 구성할 수 있습니다.

```java
try {

    Claims claims =
            jwtUtil.parseClaims(refresh);

} catch (ExpiredJwtException e) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("refresh token expired");

} catch (JwtException | IllegalArgumentException e) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("invalid refresh token");
}
```

이렇게 하면 만료된 JWT와 기타 유효하지 않은 JWT를 구분하여 처리할 수 있습니다.

특히 JWT의 Payload를 단순히 디코딩한 뒤 사용자 정보를 신뢰해서는 안 됩니다.

반드시 서명 검증을 거친 Claims를 사용해야 합니다.

---

### Refresh Token category 검증

#### 1. category의 역할

앞서 Access Token과 Refresh Token을 발급할 때 `category` 클레임을 추가했습니다.

Access Token은 다음과 같습니다.

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

Refresh Token은 다음과 같습니다.

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

두 토큰은 동일한 JWT 형식이지만 사용 목적이 다릅니다.

Reissue API에서는 반드시 Refresh Token만 허용해야 합니다.

따라서 다음과 같이 검증합니다.

```java
String category =
        claims.get("category", String.class);

if (!"refresh".equals(category)) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("invalid refresh token");
}
```

여기서 중요한 부분은 다음과 같습니다.

```java
"refresh".equals(category)
```

이 방식은 `category`가 `null`이어도 안전하게 비교할 수 있습니다.

#### 2. 왜 Access Token을 거부해야 하는가?

Access Token과 Refresh Token은 모두 JWT로 생성할 수 있습니다.

따라서 두 토큰 모두 정상적인 서명을 가지고 있을 수 있습니다.

하지만 Access Token은 일반 API 인증에 사용해야 합니다.

Refresh Token은 새로운 Access Token을 발급하는 데 사용해야 합니다.

만약 Reissue API에서 `category`를 확인하지 않는다면 Access Token을 이용해 새로운 Access Token을 발급받는 문제가 발생할 수 있습니다.

```mermaid
flowchart TD
    A["Reissue API 요청"] --> B["JWT 검증"]

    B --> C{"JWT 유효?"}

    C -->|No| D["재발급 거부"]

    C -->|Yes| E["category 조회"]

    E --> F{"category == refresh?"}

    F -->|No| G["재발급 거부"]

    F -->|Yes| H["사용자 정보 추출"]

    H --> I["새 Access Token 발급"]
```

즉, JWT가 유효한지와 해당 JWT가 올바른 용도로 사용되고 있는지는 별도로 검증해야 합니다.

---

### Refresh Token에서 사용자 정보 추출

Refresh Token의 유효성이 확인되었다면 JWT의 Payload에서 사용자 정보를 추출합니다.

기존 JWTUtil에서는 다음 메서드를 제공했습니다.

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

이를 이용하여 다음과 같이 사용자 정보를 조회할 수 있습니다.

```java
String username =
        jwtUtil.getUsername(refresh);

String role =
        jwtUtil.getRole(refresh);
```

하지만 이 방식에는 개선할 부분이 있습니다.

`getUsername()`과 `getRole()`이 내부적으로 JWT를 다시 파싱한다면 동일한 Refresh Token을 여러 번 검증하게 됩니다.

따라서 이미 검증한 Claims를 재사용하는 것이 좋습니다.

```java
Claims claims =
        jwtUtil.parseClaims(refresh);
```

이후 다음과 같이 값을 추출합니다.

```java
String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);

String category =
        claims.get("category", String.class);
```

이렇게 하면 JWT 파싱을 한 번만 수행할 수 있습니다.

#### 사용자 정보가 없는 경우

Refresh Token이 정상적인 서명을 가지고 있더라도 필요한 클레임이 존재하지 않을 수 있습니다.

예를 들어 다음과 같습니다.

```json
{
  "category": "refresh"
}
```

이 토큰에는 `username`과 `role`이 없습니다.

따라서 새로운 Access Token을 생성하기 위한 사용자 정보가 부족합니다.

다음과 같은 검증이 필요합니다.

```java
if (username == null || username.isBlank()
        || role == null || role.isBlank()) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("invalid refresh token");
}
```

이렇게 하면 사용자 인증에 필요한 정보가 없는 JWT로 Access Token을 발급하는 상황을 방지할 수 있습니다.

---

### 새로운 Access Token 생성

Refresh Token 검증이 완료되면 새로운 Access Token을 생성합니다.

이때 기존 Refresh Token에서 조회한 사용자 이름과 권한을 사용합니다.

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

각 매개변수의 의미는 다음과 같습니다.

| 매개변수 | 값 | 설명 |
|---|---|---|
| category | access | Access Token 생성 |
| username | 사용자 이름 | 사용자 식별 |
| role | 사용자 권한 | API 인가에 사용 |
| expiredMs | 600000L | 10분 |

새로운 Access Token은 현재 시각을 기준으로 만료 시간이 다시 설정됩니다.

예를 들어 다음과 같습니다.

```text
기존 Access Token

발급: 10:00
만료: 10:10
```

```text
새 Access Token

발급: 10:15
만료: 10:25
```

여기서 새로운 Access Token을 발급한다는 것은 기존 Access Token의 만료 시간을 수정하는 것이 아닙니다.

새로운 JWT 문자열을 생성하는 것입니다.

JWT는 서명된 토큰이므로 기존 Payload의 만료 시간만 변경할 수 없습니다.

만료 시간이나 클레임을 변경하려면 새로운 JWT를 생성하고 다시 서명해야 합니다.

---

### 새로운 Access Token을 응답 헤더에 설정

Access Token을 생성했다면 클라이언트에 전달해야 합니다.

기존 로그인 성공 처리에서는 다음과 같이 Access Token을 전달했습니다.

```java
response.setHeader(
        "access",
        access
);
```

Reissue API에서도 동일한 응답 헤더를 사용할 수 있습니다.

```java
response.setHeader(
        "access",
        newAccess
);
```

이후 HTTP 200을 반환합니다.

```java
return ResponseEntity.ok().build();
```

최종 응답은 다음과 같은 형태입니다.

```http
HTTP/1.1 200 OK
access: <NEW_ACCESS_TOKEN>
Cache-Control: no-store
```

여기서 `access`는 사용자 정의 응답 헤더입니다.

이후 클라이언트는 기존 Access Token을 새로운 Access Token으로 교체할 수 있습니다.

중요한 점은 **이번 구현에서는 Refresh Token을 새롭게 발급하지 않는다는 사실**입니다.

따라서 기존 Refresh Token은 계속 유지됩니다.

---

### ReissueController 전체 코드

지금까지 작성한 기능을 하나의 Controller로 결합하겠습니다.

이번 코드는 다음 환경을 기준으로 작성했습니다.

| 구분 | 기술 |
|---|---|
| Java | Java 17 이상 |
| Spring Boot | 3.x |
| Spring Security | 6.x |
| JWT | JJWT 0.12.x |
| Refresh Token 전달 | Cookie |
| Access Token 응답 | HTTP Header |
| 재발급 경로 | POST `/reissue` |

기존 JWTUtil의 다음 메서드를 사용합니다.

```java
public Claims parseClaims(String token)
```

```java
public String createJwt(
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

    private static final long ACCESS_TOKEN_EXPIRATION =
            600_000L;

    private final JWTUtil jwtUtil;

    public ReissueController(JWTUtil jwtUtil) {
        this.jwtUtil = jwtUtil;
    }

    @PostMapping("/reissue")
    public ResponseEntity<?> reissue(
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        // 1. Refresh Token 추출
        String refresh = resolveRefreshToken(request);

        // 2. Refresh Token 존재 여부 확인
        if (refresh == null || refresh.isBlank()) {

            return ResponseEntity
                    .badRequest()
                    .body("refresh token null");
        }

        Claims claims;

        try {

            // 3. JWT 서명 및 만료 시간 검증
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

        // 4. category 확인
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

        // 7. 필수 사용자 정보 확인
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
                ACCESS_TOKEN_EXPIRATION
        );

        // 9. Access Token을 응답 헤더에 설정
        response.setHeader(
                "access",
                newAccess
        );

        // 10. 캐시 방지
        response.setHeader(
                HttpHeaders.CACHE_CONTROL,
                "no-store"
        );

        // 11. 정상 응답
        return ResponseEntity.ok().build();
    }

    /**
     * 요청 쿠키에서 Refresh Token 추출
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

이 구현에서는 Refresh Token의 JWT 서명과 만료 시간, `category`, 필수 사용자 정보를 검증합니다.

검증에 성공하면 새로운 Access Token을 생성하고 `access` 응답 헤더에 설정합니다.

다만 이 코드는 앞서 구성한 **JWT 기반 Refresh Token 재발급의 기본 구조**입니다.

현재 활성화된 Refresh Token인지 서버 측 저장소에서 검증하거나, 사용한 Refresh Token을 폐기하는 기능은 아직 포함되지 않았습니다.

또한 HTTP 요청의 CSRF 방어는 Spring Security 설정에서 별도로 구성해야 합니다.

---

### 코드 상세 분석

#### 1. Controller의 책임

현재 Controller는 다음 작업을 모두 수행합니다.

```text
HTTP 요청 수신
       |
       v
Refresh Token 추출
       |
       v
JWT 검증
       |
       v
사용자 정보 조회
       |
       v
Access Token 생성
       |
       v
HTTP 응답
```

이 방식은 전체 처리 흐름을 이해하기 쉽습니다.

하지만 실제 서비스에서는 Controller와 Service의 책임을 분리하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```text
ReissueController
       |
       v
ReissueService
       |
       v
JWTUtil
```

Controller는 HTTP 요청과 응답을 담당합니다.

Service는 Refresh Token 검증과 Access Token 발급 정책을 담당합니다.

JWTUtil은 JWT 생성 및 파싱 기능을 담당합니다.

이렇게 분리하면 비즈니스 로직과 HTTP 처리 로직의 결합을 줄일 수 있습니다.

#### 2. JWT 파싱을 한 번만 수행한다

다음과 같이 JWT를 여러 번 파싱할 수도 있습니다.

```java
jwtUtil.isExpired(refresh);

jwtUtil.getCategory(refresh);

jwtUtil.getUsername(refresh);

jwtUtil.getRole(refresh);
```

하지만 각 메서드가 내부적으로 JWT를 다시 파싱한다면 동일한 검증을 반복하게 됩니다.

따라서 다음과 같이 Claims를 한 번 조회하는 것이 좋습니다.

```java
Claims claims =
        jwtUtil.parseClaims(refresh);
```

이후 필요한 정보를 추출합니다.

```java
String category =
        claims.get("category", String.class);

String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

이렇게 하면 중복 파싱을 줄일 수 있습니다.

또한 동일한 검증 결과에서 사용자 정보를 추출한다는 장점이 있습니다.

#### 3. ResponseEntity의 역할

`ResponseEntity`는 HTTP 상태 코드, 응답 헤더, 응답 본문을 함께 표현할 수 있는 클래스입니다.

예를 들어 다음과 같습니다.

```java
return ResponseEntity
        .status(HttpStatus.UNAUTHORIZED)
        .body("invalid refresh token");
```

이 코드는 HTTP 401과 문자열 응답 본문을 반환합니다.

반면 다음 코드는 HTTP 200을 반환합니다.

```java
return ResponseEntity.ok().build();
```

이번 구현에서는 Access Token을 `HttpServletResponse`에 직접 설정했습니다.

```java
response.setHeader(
        "access",
        newAccess
);
```

하지만 ResponseEntity만 이용하여 응답 헤더를 설정할 수도 있습니다.

```java
return ResponseEntity
        .ok()
        .header("access", newAccess)
        .header(HttpHeaders.CACHE_CONTROL, "no-store")
        .build();
```

이 방식은 응답 상태와 헤더 설정을 하나의 객체로 표현할 수 있다는 장점이 있습니다.

---

### SecurityConfig에서 Reissue API 허용

#### 1. 왜 permitAll()이 필요한가?

Reissue API는 Access Token이 만료되었을 때 호출합니다.

따라서 Access Token 인증을 요구하면 안 됩니다.

기존 SecurityConfig에서 다음과 같이 설정했다고 가정하겠습니다.

```java
.authorizeHttpRequests(auth -> auth

    .requestMatchers("/login").permitAll()

    .anyRequest().authenticated()
)
```

이 설정에서는 `/login`을 제외한 모든 요청에 인증이 필요합니다.

따라서 `/reissue` 역시 인증이 필요한 경로가 됩니다.

하지만 `/reissue`는 유효한 Access Token 없이 호출할 수 있어야 합니다.

따라서 다음과 같이 변경합니다.

```java
.authorizeHttpRequests(auth -> auth

    .requestMatchers(
            "/login",
            "/reissue"
    ).permitAll()

    .anyRequest().authenticated()
)
```

여기서 중요한 부분은 다음과 같습니다.

```java
.requestMatchers("/reissue").permitAll()
```

이 설정을 통해 Reissue API의 접근을 인증 없이 허용합니다.

하지만 다시 강조할 점이 있습니다.

**`permitAll()`은 Refresh Token 검증을 생략한다는 의미가 아닙니다.**

Spring Security의 인가 정책에서 Access Token 인증을 요구하지 않는 것입니다.

ReissueController에서는 Refresh Token을 반드시 검증해야 합니다.

#### 2. permitAll()과 JWTFilter의 실행은 별개다

Spring Security에서 `permitAll()`을 설정했다고 해서 사용자 정의 JWTFilter가 실행되지 않는 것은 아닙니다.

예를 들어 JWTFilter가 다음과 같이 등록되어 있다고 가정하겠습니다.

```java
http.addFilterBefore(
        new JWTFilter(jwtUtil),
        UsernamePasswordAuthenticationFilter.class
);
```

이 경우 `/reissue` 요청도 JWTFilter를 통과할 수 있습니다.

JWTFilter가 Access Token을 발견하지 못하면 다음 필터로 요청을 전달하도록 구현했다면 문제가 없을 수 있습니다.

하지만 만료된 Access Token이 요청 헤더에 남아 있다면 어떻게 될까요?

```http
POST /reissue HTTP/1.1
access: <EXPIRED_ACCESS_TOKEN>
Cookie: refresh=<VALID_REFRESH_TOKEN>
```

JWTFilter는 만료된 Access Token을 검증하고 요청을 거부할 수 있습니다.

그러면 ReissueController까지 요청이 도달하지 못합니다.

따라서 Reissue API가 JWTFilter의 Access Token 검증 대상에 포함되지 않도록 구성하는 것이 좋습니다.

---

### JWTFilter에서 Reissue 경로 제외

#### 1. shouldNotFilter() 활용

기존 JWTFilter가 `OncePerRequestFilter`를 상속하고 있다면 `shouldNotFilter()`를 사용할 수 있습니다.

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    String path = request.getServletPath();

    return path.equals("/reissue")
            || path.equals("/login");
}
```

이 메서드는 특정 요청에서 JWTFilter의 `doFilterInternal()` 실행을 생략할지 결정합니다.

`true`를 반환하면 해당 요청에서는 JWT 검증을 건너뜁니다.

따라서 `/reissue` 요청은 만료된 Access Token에 의해 차단되지 않습니다.

#### 2. 로그인 및 Reissue 경로의 구분

| 요청 경로 | Access Token 검증 | 실제 인증 정책 |
|---|---|---|
| `/login` | 생략 | 아이디·비밀번호 인증 |
| `/reissue` | 생략 | Refresh Token 검증 |
| `/api/users/me` | 수행 | Access Token 인증 |
| `/api/orders` | 수행 | Access Token 인증 |
| `/api/admin` | 수행 | Access Token + 권한 검증 |

이러한 구조에서는 각 API에 필요한 인증 방식을 명확하게 구분할 수 있습니다.

#### 3. 필터를 제외한다고 해서 보안 검증을 생략하는 것은 아니다

Reissue API에서는 Access Token 검증을 수행하지 않습니다.

하지만 다음 검증은 반드시 수행합니다.

```text
Refresh Token 존재 여부
       |
       v
서명 검증
       |
       v
만료 시간 검증
       |
       v
category 검증
       |
       v
사용자 정보 확인
       |
       v
Access Token 발급
```

즉, Access Token 인증과 Refresh Token 인증의 책임을 분리하는 것입니다.

---

### 구조

#### 1. 전체 Access Token 재발급 흐름

```mermaid
sequenceDiagram
    participant U as User
    participant R as React
    participant J as JWTFilter
    participant C as ReissueController
    participant T as JWTUtil

    U->>R: API 사용

    R->>J: Access Token 포함 API 요청

    J->>T: Access Token 검증

    T-->>J: ExpiredJwtException

    J-->>R: 401 ACCESS_TOKEN_EXPIRED

    R->>C: POST /reissue

    Note over R,C: Refresh Token 쿠키 전달

    C->>C: Refresh Token 존재 여부 확인

    C->>T: Refresh Token 검증

    T-->>C: Claims 반환

    C->>C: category == refresh 확인

    C->>C: username 및 role 추출

    C->>T: 새 Access Token 생성

    T-->>C: 새로운 Access Token

    C-->>R: HTTP 200 + access 헤더

    R->>R: Access Token 교체

    R->>J: 기존 API 재요청

    J->>T: 새 Access Token 검증

    T-->>J: 정상

    J-->>R: API 응답
```

이 구조에서는 JWTFilter와 ReissueController가 서로 다른 책임을 수행합니다.

JWTFilter는 Access Token을 검증합니다.

ReissueController는 Refresh Token을 검증하고 새로운 Access Token을 발급합니다.

#### 2. ReissueController 내부 흐름

```mermaid
flowchart TD
    A["POST /reissue"] --> B["쿠키에서 refresh 추출"]

    B --> C{"Refresh Token 존재?"}

    C -->|No| D["400 또는 401 응답"]

    C -->|Yes| E["JWT 서명 및 만료 검증"]

    E --> F{"JWT 유효?"}

    F -->|만료| G["401 Refresh Token Expired"]

    F -->|서명 오류| H["401 Invalid Refresh Token"]

    F -->|정상| I["category 조회"]

    I --> J{"category == refresh?"}

    J -->|No| K["401 Invalid Token Category"]

    J -->|Yes| L["username / role 추출"]

    L --> M["새 Access Token 생성"]

    M --> N["access 응답 헤더 설정"]

    N --> O["HTTP 200 OK"]
```

이 흐름을 통해 Refresh Token 검증에 성공한 요청에 대해서만 새로운 Access Token을 발급할 수 있습니다.

---

### Postman으로 Reissue API 테스트

#### 1. 로그인 요청

먼저 로그인 API를 호출합니다.

```http
POST http://localhost:8080/login
Content-Type: application/x-www-form-urlencoded
```

요청 본문에는 등록된 사용자 정보를 포함합니다.

```text
username=admin

password=<사용자 비밀번호>
```

사용자 정보가 정상이라면 서버는 Access Token과 Refresh Token을 발급합니다.

응답은 다음과 같은 형태입니다.

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN>
Set-Cookie: refresh=<REFRESH_TOKEN>; HttpOnly; Path=/; Max-Age=86400
```

Access Token은 응답 헤더에서 확인할 수 있습니다.

Refresh Token은 쿠키에서 확인할 수 있습니다.

#### 2. Reissue API 요청

로그인 성공 후 Refresh Token이 쿠키에 저장되었다면 Reissue API를 호출합니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<REFRESH_TOKEN>
```

여기서는 Access Token을 전달하지 않아도 됩니다.

Refresh Token만으로 새로운 Access Token을 발급받는 구조이기 때문입니다.

Postman이 로그인 응답의 쿠키를 저장하고 있다면 해당 쿠키를 재사용할 수 있습니다.

#### 3. 정상 응답 확인

Refresh Token이 정상이라면 HTTP 200 응답을 받습니다.

```http
HTTP/1.1 200 OK
access: <NEW_ACCESS_TOKEN>
```

새로운 Access Token이 응답 헤더에 포함되어 있는지 확인합니다.

또한 새 Access Token의 `category`가 `access`인지 확인해야 합니다.

```json
{
  "category": "access",
  "username": "admin",
  "role": "ROLE_ADMIN"
}
```

새로운 토큰의 만료 시간은 재발급 시점을 기준으로 설정됩니다.

#### 4. Refresh Token이 없는 경우

Refresh Token 쿠키를 제거한 뒤 요청합니다.

```http
POST http://localhost:8080/reissue
```

현재 예제에서는 다음 응답을 반환합니다.

```http
HTTP/1.1 400 Bad Request
```

```text
refresh token null
```

#### 5. 만료된 Refresh Token을 전달한 경우

만료된 Refresh Token을 전달합니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<EXPIRED_REFRESH_TOKEN>
```

JWTUtil에서 만료 여부를 확인합니다.

이후 다음 응답을 반환합니다.

```http
HTTP/1.1 401 Unauthorized
```

```text
refresh token expired
```

이 경우 클라이언트는 더 이상 Refresh Token으로 Access Token을 발급받을 수 없습니다.

따라서 다시 로그인해야 합니다.

#### 6. Access Token을 Refresh Token으로 전달한 경우

다음과 같이 요청한다고 가정하겠습니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<ACCESS_TOKEN>
```

Access Token의 서명과 만료 시간이 정상일 수 있습니다.

하지만 `category`는 다음과 같습니다.

```text
access
```

Reissue API에서는 반드시 `refresh`를 요구합니다.

따라서 요청을 거부해야 합니다.

```http
HTTP/1.1 401 Unauthorized
```

```text
invalid refresh token
```

이 테스트는 두 토큰의 용도가 실제로 구분되는지 확인하는 중요한 테스트입니다.

---

### React에서 Access Token 자동 재발급

#### 1. 프론트엔드에서는 언제 재발급을 요청해야 하는가?

백엔드에서 Reissue API를 구현했다면 프론트엔드에서 해당 API를 호출할 수 있어야 합니다.

일반적인 동작은 다음과 같습니다.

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
토큰 갱신 요청
    |
    v
새 Access Token 수신
    |
    v
기존 API 재시도
```

이 과정은 React에서 Fetch API 또는 Axios를 이용하여 구현할 수 있습니다.

#### 2. Fetch API를 이용한 재발급 요청

기존 구현과 같이 Refresh Token을 쿠키로 저장했다면 다음과 같이 요청할 수 있습니다.

```javascript
const response = await fetch(
    "http://localhost:8080/reissue",
    {
        method: "POST",
        credentials: "include"
    }
);
```

여기서 중요한 설정은 다음과 같습니다.

```javascript
credentials: "include"
```

이 옵션은 교차 Origin 요청에서도 브라우저가 쿠키 등의 자격 증명을 포함하도록 지정합니다.

다만 실제 쿠키 전송은 `SameSite`, `Secure`, `Domain`, `Path` 등의 설정에도 영향을 받습니다.

또한 이 코드는 요청 형식을 보여주는 기본 예제입니다. CSRF 보호가 활성화된 서비스에서는 유효한 CSRF Token도 함께 전달해야 합니다.

#### 3. 새로운 Access Token 조회

Reissue API가 정상적으로 응답했다면 다음과 같이 Access Token을 조회할 수 있습니다.

```javascript
const newAccessToken =
    response.headers.get("access");
```

다만 프론트엔드와 백엔드가 서로 다른 Origin이라면 서버에서 다음 응답 헤더를 설정해야 할 수 있습니다.

```http
Access-Control-Expose-Headers: access
```

Spring Security의 CORS 설정에서는 다음과 같이 구성할 수 있습니다.

```java
configuration.setExposedHeaders(
        List.of("access")
);
```

이 설정이 없다면 HTTP 응답 헤더에 Access Token이 존재하더라도 브라우저 JavaScript에서 해당 헤더에 접근하지 못할 수 있습니다.

#### 4. Axios Interceptor 활용

Axios를 사용하는 경우 응답 인터셉터를 통해 인증 실패를 처리할 수 있습니다.

예를 들어 Access Token이 만료되었을 때 다음과 같은 응답을 받는다고 가정하겠습니다.

```json
{
  "code": "ACCESS_TOKEN_EXPIRED",
  "message": "Access Token이 만료되었습니다."
}
```

프론트엔드에서는 해당 오류 코드를 확인한 뒤 Reissue API를 호출할 수 있습니다.

```javascript
api.interceptors.response.use(
    response => response,

    async error => {

        const originalRequest = error.config;

        if (
            error.response?.status === 401 &&
            error.response?.data?.code ===
                "ACCESS_TOKEN_EXPIRED" &&
            !originalRequest._retry
        ) {

            originalRequest._retry = true;

            // Refresh Token으로 Access Token 재발급
            // 새 토큰 저장
            // 기존 요청 재시도
        }

        return Promise.reject(error);
    }
);
```

이 코드는 핵심 흐름을 보여주는 예제입니다.

실제 구현에서는 재발급 실패 처리, 토큰 저장, CSRF Token 전달, 동시 재발급 요청 제어 등을 추가해야 합니다.

#### 5. 무한 재발급을 방지해야 한다

Access Token이 만료될 때마다 재발급을 시도할 수는 있습니다.

하지만 Refresh Token까지 만료되었다면 어떻게 될까요?

```text
Access Token 만료
       |
       v
Reissue API 요청
       |
       v
Refresh Token 만료
       |
       v
재발급 실패
```

이 상황에서 무조건 다시 재발급을 시도하면 무한 반복이 발생할 수 있습니다.

따라서 다음 정책이 필요합니다.

```text
Access Token 만료
       |
       v
재발급 요청
       |
       +-- 성공
       |     |
       |     v
       |   기존 API 재시도
       |
       +-- 실패
             |
             v
          재로그인
```

또한 재발급 요청 자체가 401을 반환했다고 해서 다시 재발급을 시도해서는 안 됩니다.

이전에 발생했던 재로그인 무한 루프 문제와 같은 유형의 오류가 발생할 수 있기 때문입니다.

---

### 실무에서의 활용

#### 1. Controller와 Service를 분리한다

현재 구현에서는 Controller에서 Refresh Token 검증과 Access Token 발급을 모두 수행합니다.

하지만 실제 서비스에서는 다음과 같이 역할을 구분하는 것이 좋습니다.

```text
ReissueController
       |
       v
ReissueService
       |
       +-- Refresh Token 검증
       |
       +-- 사용자 상태 확인
       |
       +-- 토큰 재발급 정책
       |
       v
JWTUtil
```

이렇게 구성하면 Controller는 HTTP 요청과 응답에 집중할 수 있습니다.

Service는 인증과 재발급 정책을 담당합니다.

JWTUtil은 JWT 생성과 검증 기능을 담당합니다.

#### 2. @CookieValue를 활용할 수 있다

현재 구현에서는 다음과 같이 쿠키를 직접 탐색했습니다.

```java
Cookie[] cookies = request.getCookies();
```

하지만 Spring MVC에서는 `@CookieValue`를 사용할 수도 있습니다.

```java
@PostMapping("/reissue")
public ResponseEntity<?> reissue(
        @CookieValue(
            name = "refresh",
            required = false
        ) String refresh
) {

    // Refresh Token 검증

    return ResponseEntity.ok().build();
}
```

이렇게 하면 직접 Cookie 배열을 탐색하는 코드를 줄일 수 있습니다.

특히 특정 이름의 쿠키만 필요한 경우 유용합니다.

#### 3. HTTP 상태 코드를 일관되게 관리한다

Refresh Token 인증 실패는 여러 원인으로 발생할 수 있습니다.

예를 들어 다음과 같습니다.

| 오류 | 권장 처리 방향 |
|---|---|
| Refresh Token 누락 | 401 또는 API 계약에 따른 400 |
| Refresh Token 만료 | 401 |
| 서명 오류 | 401 |
| category 오류 | 401 |
| 서버 측 폐기 토큰 | 401 |
| 재사용 감지 | 재발급 거부 및 보안 처리 |
| 정상 재발급 | 200 |

인증 자격 증명이 유효하지 않은 경우에는 일반적으로 HTTP 401이 의미상 적절합니다.

다만 요청 형식 자체가 잘못된 경우에는 400을 사용할 수 있습니다.

중요한 것은 상태 코드와 오류 코드를 프론트엔드와 일관되게 정의하는 것입니다.

#### 4. Refresh Token은 항상 유효성 검증을 거쳐야 한다

JWT 형식의 Refresh Token을 사용한다면 최소한 다음 정보를 확인해야 합니다.

```text
JWT 서명
    |
    v
JWT 만료 시간
    |
    v
토큰 발급자
    |
    v
토큰 사용 대상
    |
    v
category
    |
    v
사용자 식별 정보
```

특히 `category`가 `refresh`라고 표시되어 있다는 이유만으로 토큰을 신뢰해서는 안 됩니다.

반드시 검증된 Claims를 사용해야 합니다.

#### 5. Refresh Token의 category와 Access Token의 category를 구분한다

일반 API에서 Refresh Token을 사용해서는 안 됩니다.

반대로 Reissue API에서 Access Token을 사용해서도 안 됩니다.

```text
JWTFilter
    |
    v
category == access
```

```text
ReissueController
    |
    v
category == refresh
```

이렇게 검증 경계를 분리해야 합니다.

#### 6. Refresh Token의 재사용 문제를 고려한다

이번 구현에서는 Refresh Token을 이용해 Access Token을 발급한 뒤에도 기존 Refresh Token을 계속 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Refresh Token A
       |
       +-- Access Token 1 발급
       |
       +-- Access Token 2 발급
       |
       +-- Access Token 3 발급
```

Refresh Token A가 만료되지 않았다면 반복해서 Access Token을 발급받을 수 있습니다.

이 구조는 구현이 간단하지만 Refresh Token이 유출되었을 때 문제가 발생할 수 있습니다.

공격자가 Refresh Token을 확보하면 해당 토큰으로 새로운 Access Token을 발급받으려고 시도할 수 있기 때문입니다.

따라서 실제 서비스에서는 Refresh Token Rotation을 고려해야 합니다.

#### 7. Refresh Token Rotation을 도입할 수 있다

Rotation은 Refresh Token을 사용할 때마다 새로운 Refresh Token으로 교체하는 방식입니다.

```text
Refresh Token A
       |
       v
Access Token 재발급
       |
       v
Refresh Token B 생성
       |
       v
Refresh Token A 무효화
```

이렇게 하면 이미 사용한 Refresh Token의 재사용을 탐지하는 데 도움이 됩니다.

다만 이번 구현에서는 Rotation을 적용하지 않았습니다.

현재 구현은 **Refresh Token을 검증하여 새로운 Access Token을 발급하는 단계**까지입니다.

#### 8. Refresh Token을 서버 측 저장소에서 관리할 수 있다

Refresh Token을 JWT로 생성했다면 서명과 만료 시간만으로 검증할 수 있습니다.

하지만 이러한 방식에서는 서버가 이미 발급한 Refresh Token의 사용을 즉시 중단하기 어렵습니다.

예를 들어 사용자가 로그아웃했다고 가정하겠습니다.

클라이언트에서 Refresh Token 쿠키를 삭제하더라도 이미 유출된 Refresh Token의 서명은 여전히 유효할 수 있습니다.

따라서 서버 측 저장소에 Refresh Token의 상태를 저장하는 방식을 고려할 수 있습니다.

```text
Refresh Token 발급
       |
       v
Redis 또는 RDB에 상태 저장
       |
       v
Reissue 요청
       |
       v
JWT 검증
       |
       v
서버 측 토큰 상태 확인
       |
       v
Access Token 재발급
```

이렇게 하면 폐기된 Refresh Token을 거부하거나 사용 이력을 추적할 수 있습니다.

#### 9. Refresh Token 원문 저장을 최소화한다

서버 측 저장소에서 Refresh Token을 관리한다면 토큰 원문을 그대로 저장하는 방식은 신중하게 선택해야 합니다.

토큰 원문이 유출되면 공격자가 해당 Refresh Token을 사용할 수 있기 때문입니다.

따라서 토큰 식별자나 검증용 해시를 저장하는 방식을 고려할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Refresh Token
       |
       v
해시 계산
       |
       v
서버 저장소에 해시 저장
```

이후 재발급 요청에서는 전달받은 토큰으로 해시를 계산하여 저장된 정보와 비교할 수 있습니다.

#### 10. Refresh Token 재발급 요청의 동시성을 고려한다

프론트엔드에서 여러 API를 동시에 호출할 수 있습니다.

예를 들어 다음과 같습니다.

```text
회원 정보 API

주문 내역 API

알림 조회 API
```

세 요청에서 Access Token 만료가 동시에 발생한다면 각각 Reissue API를 호출할 수 있습니다.

```text
API A → Reissue 요청

API B → Reissue 요청

API C → Reissue 요청
```

현재처럼 동일한 Refresh Token을 반복 사용할 수 있는 구조에서는 여러 Access Token이 발급될 수 있습니다.

Rotation을 적용하면 경쟁 상태가 발생할 수 있습니다.

따라서 프론트엔드에서는 하나의 재발급 요청을 공유하는 Single-flight 패턴을 고려할 수 있습니다.

서버에서도 원자적 상태 변경을 통해 중복 사용을 제어해야 합니다.

#### 11. permitAll()과 JWTFilter 제외 정책을 함께 검토한다

Reissue API를 `permitAll()`로 설정했다고 해서 JWTFilter가 자동으로 제외되는 것은 아닙니다.

따라서 다음 두 가지 설정을 구분해야 합니다.

```java
.requestMatchers("/reissue").permitAll()
```

위 설정은 인가 정책입니다.

반면 다음 설정은 JWTFilter의 실행 여부를 결정합니다.

```java
@Override
protected boolean shouldNotFilter(
        HttpServletRequest request
) {

    return request.getServletPath()
            .equals("/reissue");
}
```

이 두 설정은 서로 다른 역할을 수행합니다.

#### 12. Refresh Token 쿠키의 보안 속성을 관리한다

Refresh Token은 일반적으로 Access Token보다 긴 유효기간을 가집니다.

따라서 쿠키의 보안 속성을 신중하게 설정해야 합니다.

대표적으로 다음과 같습니다.

```http
Set-Cookie: refresh=<JWT>; HttpOnly; Secure; SameSite=Lax; Path=/reissue
```

각 속성의 의미는 다음과 같습니다.

| 속성 | 역할 |
|---|---|
| HttpOnly | JavaScript의 직접적인 쿠키 값 접근 제한 |
| Secure | 보안 연결에서만 쿠키 전송 |
| SameSite | 교차 사이트 요청에 대한 쿠키 전송 정책 |
| Path | 쿠키가 전송될 경로 범위 |
| Max-Age | 브라우저의 쿠키 보관 시간 |

특히 Refresh Token은 Reissue API에서만 사용하므로 Path를 제한하는 방식도 고려할 수 있습니다.

다만 실제 배포 구조와 재발급 엔드포인트 경로에 맞게 설정해야 합니다.

#### 13. 쿠키 기반 재발급 API는 CSRF를 고려해야 한다

이번 구조에서는 Refresh Token을 HttpOnly 쿠키로 전달합니다.

브라우저는 쿠키 정책에 따라 해당 쿠키를 자동으로 요청에 포함할 수 있습니다.

따라서 Reissue API에서는 CSRF 공격 가능성을 고려해야 합니다.

특히 다음과 같은 설정을 모든 인증 요청에 무조건 적용해서는 안 됩니다.

```java
.csrf(csrf -> csrf.disable())
```

Spring Security에서는 CSRF Token을 사용하는 방식 등을 제공합니다.

또한 실제 서비스 환경에 따라 Origin 검증 등의 방어 정책도 함께 고려할 수 있습니다.

중요한 점은 **Refresh Token을 HttpOnly 쿠키에 저장했다고 해서 CSRF 방어가 자동으로 완료되는 것은 아니라는 사실**입니다.

#### 14. 로그인 성공 후 권한이 변경되는 경우를 고려한다

이번 구현에서는 Refresh Token에 저장된 사용자 권한을 그대로 이용하여 새로운 Access Token을 생성합니다.

```java
String role =
        claims.get("role", String.class);
```

하지만 사용자의 권한이 변경되었다면 어떻게 될까요?

예를 들어 다음 상황입니다.

```text
10:00 Refresh Token 발급

10:30 관리자 권한 제거

11:00 Reissue API 요청
```

Refresh Token에는 과거 권한 정보가 남아 있을 수 있습니다.

이 값을 그대로 사용하면 새 Access Token에도 이전 권한이 포함될 수 있습니다.

따라서 실무에서는 Refresh Token에 최소한의 사용자 식별 정보만 포함하고, 재발급 시 현재 계정 상태와 권한을 다시 확인하는 방식을 고려할 수 있습니다.

이 방식은 DB 조회 비용이 발생할 수 있지만 권한 변경을 더 정확하게 반영할 수 있습니다.

---

### 테스트 시나리오

Reissue API를 구현한 뒤에는 정상적인 요청뿐 아니라 실패 상황도 테스트해야 합니다.

| 번호 | 테스트 상황 | 기대 결과 |
|---|---|---|
| 1 | 정상 Refresh Token 전달 | Access Token 발급 |
| 2 | Refresh Token 쿠키 없음 | 재발급 거부 |
| 3 | 빈 Refresh Token 전달 | 재발급 거부 |
| 4 | 만료된 Refresh Token 전달 | 401 |
| 5 | 서명이 잘못된 Refresh Token 전달 | 401 |
| 6 | Access Token을 refresh 쿠키에 전달 | 401 |
| 7 | category가 없는 JWT 전달 | 재발급 거부 |
| 8 | username이 없는 JWT 전달 | 재발급 거부 |
| 9 | role이 없는 JWT 전달 | 재발급 거부 |
| 10 | 만료된 Access Token 없이 Reissue 호출 | 정상 Refresh Token이면 성공 |
| 11 | 만료된 Access Token이 헤더에 남아 있는 상태 | JWTFilter 정책에 따라 정상적으로 Reissue 도달 |
| 12 | 새 Access Token으로 보호 API 호출 | 정상 인증 |
| 13 | Reissue API의 CSRF Token 누락 | CSRF 보호 활성화 시 거부 |
| 14 | 여러 Reissue 요청 동시 발생 | 정의된 재발급 정책에 따라 처리 |

특히 10번과 11번은 중요합니다.

Reissue API는 기존 Access Token이 없어도 호출할 수 있어야 합니다.

또한 Refresh Token이 정상이라면 만료된 Access Token 때문에 재발급 요청이 차단되어서는 안 됩니다.

---

### 정리

Spring Security에서 Access Token과 Refresh Token을 분리하여 발급했다면 다음으로 구현해야 할 기능은 Refresh Token을 이용한 Access Token 재발급입니다.

기존 Access Token의 유효기간이 만료되면 JWTFilter는 인증 실패 응답을 반환합니다.

이때 클라이언트는 Refresh Token을 이용하여 Reissue API를 호출할 수 있습니다.

이번에는 `/reissue` 엔드포인트를 구현했습니다.

```java
@PostMapping("/reissue")
```

먼저 HTTP 요청의 쿠키에서 Refresh Token을 추출합니다.

```java
Cookie[] cookies = request.getCookies();
```

이후 `refresh` 쿠키를 찾아 JWT 문자열을 가져옵니다.

Refresh Token이 없다면 재발급 요청을 거부합니다.

다음으로 JWTUtil을 이용하여 Refresh Token의 서명과 만료 시간을 검증합니다.

```java
Claims claims =
        jwtUtil.parseClaims(refresh);
```

JWT가 만료되었거나 잘못된 형식이라면 인증 실패 응답을 반환합니다.

이후 `category` 클레임을 확인합니다.

```java
String category =
        claims.get("category", String.class);
```

그리고 다음 조건으로 Refresh Token인지 검증합니다.

```java
if (!"refresh".equals(category)) {

    // 재발급 거부
}
```

검증에 성공하면 사용자 이름과 권한을 추출합니다.

```java
String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

이 정보를 이용하여 새로운 Access Token을 생성합니다.

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);
```

마지막으로 새로운 Access Token을 응답 헤더에 설정합니다.

```java
response.setHeader(
        "access",
        newAccess
);
```

정상적으로 처리되면 HTTP 200을 반환합니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Access Token 만료"] --> B["클라이언트 재발급 요청"]

    B --> C["POST /reissue"]

    C --> D["Refresh Token 쿠키 추출"]

    D --> E["JWT 서명 및 만료 검증"]

    E --> F["category == refresh 확인"]

    F --> G["사용자 정보 추출"]

    G --> H["새 Access Token 생성"]

    H --> I["access 응답 헤더 설정"]

    I --> J["HTTP 200 OK"]

    J --> K["클라이언트 Access Token 교체"]

    K --> L["기존 API 재요청"]
```

이번 구현에서 가장 중요한 것은 **Access Token 인증과 Refresh Token 재발급의 책임을 분리했다는 점**입니다.

JWTFilter는 Access Token을 검증합니다.

ReissueController는 Refresh Token을 검증합니다.

따라서 기존 Access Token이 만료되더라도 Refresh Token이 유효하다면 새로운 Access Token을 발급받을 수 있습니다.

또한 `/reissue`는 유효한 Access Token 없이 접근할 수 있어야 하므로 Spring Security의 인가 정책과 JWTFilter의 적용 범위를 함께 확인해야 합니다.

다만 이번 구현은 Refresh Token을 이용해 Access Token을 새롭게 발급하는 기본 구조입니다.

기존 Refresh Token을 재사용할 수 있으므로 Refresh Token Rotation이나 서버 측 토큰 폐기 기능까지 제공하는 것은 아닙니다.

실제 서비스에서는 Refresh Token의 안전한 저장, CSRF 방어, 서버 측 상태 관리, 동시 재발급 제어, 로그아웃 및 Rotation 등을 추가로 고려해야 합니다.

#### 한 줄 요약

**Spring Security에서 `/reissue` API를 구현하면 Refresh Token 쿠키의 서명·만료 시간·category를 검증한 뒤 새로운 Access Token을 발급할 수 있으며, 이를 통해 Access Token이 만료되어도 사용자가 매번 로그인하지 않고 인증 상태를 유지하도록 구성할 수 있습니다.**
