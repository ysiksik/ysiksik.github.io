---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 2. 보안을 위한 JWT 진화
date: '2026-12-09 00:00:02 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 2. 보안을 위한 JWT 진화
[https://youtu.be/Q4c0n83S1xs?si=ynDOXrGv1BUR5ta8](https://youtu.be/Q4c0n83S1xs?si=ynDOXrGv1BUR5ta8)

# 스프링 JWT 심화 - 2. 보안을 위한 JWT 진화
{:toc}

---

### Spring Security JWT 심화 - 보안을 위한 JWT 진화와 OAuth2 PKCE

JWT(JSON Web Token)는 사용자의 인증 정보를 전달하기 위한 대표적인 토큰 형식입니다.

Spring Security에서 JWT 인증을 구현하면 사용자가 로그인할 때 토큰을 발급하고, 이후 인증이 필요한 API 요청에서 해당 토큰을 검증하여 사용자를 식별할 수 있습니다.

JWT는 서명을 통해 토큰의 무결성을 검증할 수 있으며, 서버가 사용자별 인증 세션을 반드시 저장하지 않아도 요청을 인증할 수 있다는 장점이 있습니다.

하지만 JWT를 발급하고 검증하는 기능만으로 안전한 인증 시스템이 완성되는 것은 아닙니다.

JWT는 인증에 사용되는 중요한 자격 증명입니다.

공격자가 유효한 JWT를 탈취하면 해당 토큰이 가진 권한을 이용해 API 요청을 시도할 수 있습니다.

특히 일반적인 Bearer Token 방식에서는 **토큰을 가지고 있다는 사실 자체가 인증 자격을 증명하는 수단**이 됩니다.

따라서 JWT 인증 시스템을 설계할 때는 다음 두 가지 문제를 모두 고려해야 합니다.

첫 번째는 JWT가 탈취될 가능성을 줄이는 것입니다.

두 번째는 JWT가 탈취되더라도 공격자가 해당 토큰을 사용할 수 있는 범위와 시간을 제한하는 것입니다.

이러한 요구사항을 해결하기 위해 JWT 기반 인증 시스템에서는 여러 보안 기술을 조합할 수 있습니다.

대표적으로 Access Token과 Refresh Token의 분리, 토큰 저장 위치 선택, Refresh Token Rotation, 서버 측 Refresh Token 관리, 로그아웃 및 강제 인증 종료 등이 있습니다.

또한 OAuth2를 통해 소셜 로그인을 제공한다면 Authorization Code를 보호하기 위한 PKCE도 고려해야 합니다.

이번에는 단일 JWT 인증에서 출발하여 이러한 보안 기술들이 왜 필요한지, 어떤 문제를 해결하는지, 서로 어떻게 연결되는지 살펴보겠습니다.

---

### 개념

#### 1. JWT 인증에서 가장 중요한 문제는 무엇인가?

JWT 인증에서 중요한 문제 중 하나는 토큰 탈취입니다.

일반적인 JWT 인증에서는 로그인에 성공하면 서버가 JWT를 발급합니다.

클라이언트는 발급받은 토큰을 저장한 뒤 인증이 필요한 요청마다 서버에 전달합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Spring Boot
    participant J as JWTFilter

    C->>S: 로그인 요청

    S->>S: 사용자 인증

    S-->>C: JWT 발급

    C->>J: JWT 포함 API 요청

    J->>J: JWT 검증

    J-->>C: API 응답

    C->>J: JWT 포함 API 요청

    J->>J: JWT 검증

    J-->>C: API 응답
```

이 구조에서는 동일한 JWT가 여러 번 사용될 수 있습니다.

예를 들어 사용자가 로그인한 뒤 다음 기능을 사용한다고 가정하겠습니다.

```text
회원 정보 조회

게시글 작성

댓글 등록

주문 내역 조회

상품 구매

결제 내역 조회
```

각 요청에서 사용자 인증이 필요하다면 JWT가 반복적으로 전달됩니다.

이때 공격자가 JWT를 획득하면 해당 토큰을 이용해 사용자 권한으로 요청을 시도할 수 있습니다.

다만 JWT가 여러 번 전송된다는 사실만으로 안전한 HTTPS 통신에서 토큰을 쉽게 가로챌 수 있다는 의미는 아닙니다.

실제 위험은 토큰 저장소의 취약점, XSS, 로그 유출, 잘못된 TLS 구성, 클라이언트 기기 침해 등 다양한 경로에서 발생합니다.

따라서 JWT의 사용 빈도뿐 아니라 **토큰이 어디에 저장되고, 어떻게 전달되며, 얼마나 오래 유효한지** 함께 고려해야 합니다.

#### 2. JWT 탈취 공격의 기본 원리

일반적인 Bearer Token을 이용한 인증은 다음과 같은 특징을 가집니다.

```http
GET /api/users/me HTTP/1.1
Host: api.example.com
Authorization: Bearer <JWT>
```

서버는 JWT의 서명과 만료 시간을 검증하고, 정상적인 토큰이라면 해당 사용자의 인증 정보로 처리합니다.

그런데 공격자가 JWT를 탈취했다면 다음과 같은 상황이 발생할 수 있습니다.

```mermaid
flowchart TD
    A["정상 사용자 로그인"] --> B["JWT 발급"]

    B --> C["클라이언트에 JWT 보관"]

    C --> D["JWT 탈취"]

    D --> E["공격자가 JWT 사용"]

    E --> F["서버에 API 요청"]

    F --> G{"JWT 검증"}

    G -->|유효| H["사용자 권한으로 접근 가능"]

    G -->|만료 또는 무효| I["인증 실패"]
```

서버가 JWT의 서명과 만료 시간만 확인한다면 정상 사용자와 공격자를 구분하기 어려울 수 있습니다.

이것이 Bearer Token 방식의 중요한 보안 특성입니다.

따라서 JWT 보안은 탈취 방지와 탈취 이후의 피해 제한을 함께 고려해야 합니다.

---

### 왜 사용하는가?

#### 1. 단일 JWT의 한계를 해결하기 위해

하나의 JWT만 사용하는 인증 시스템을 생각해 보겠습니다.

JWT의 유효기간을 30분으로 설정했습니다.

```text
JWT 만료 시간: 30분
```

사용자는 로그인한 뒤 정상적으로 서비스를 이용할 수 있습니다.

하지만 30분이 지나면 JWT가 만료됩니다.

이후 사용자는 다시 로그인해야 할 수 있습니다.

사용자 편의성을 높이기 위해 JWT의 유효기간을 7일로 변경하면 어떨까요?

```text
JWT 만료 시간: 7일
```

사용자는 오랫동안 로그인 상태를 유지할 수 있습니다.

하지만 JWT가 탈취되었다면 공격자도 해당 토큰을 사용할 수 있는 기간이 길어집니다.

이렇게 단일 JWT 인증에서는 보안과 사용자 편의성 사이에서 충돌이 발생합니다.

| 구분 | 짧은 만료 시간 | 긴 만료 시간 |
|---|---|---|
| 사용자 편의성 | 낮아질 수 있음 | 높음 |
| 재로그인 빈도 | 높음 | 낮음 |
| 탈취 토큰의 사용 가능 기간 | 상대적으로 짧음 | 상대적으로 김 |
| 강제 인증 종료 | 별도 정책 필요 | 별도 정책 필요 |
| 토큰 갱신 | 별도 기능 필요 | 갱신 빈도 감소 |

이 문제를 해결하기 위해 두 가지 토큰을 분리할 수 있습니다.

바로 Access Token과 Refresh Token입니다.

#### 2. Access Token과 Refresh Token의 역할을 분리하기 위해

Access Token은 일반적인 API 인증에 사용합니다.

Refresh Token은 Access Token을 새롭게 발급받기 위해 사용합니다.

두 토큰은 목적과 사용 빈도, 유효기간이 다릅니다.

| 구분 | Access Token | Refresh Token |
|---|---|---|
| 주요 목적 | API 요청 인증 | Access Token 갱신 |
| 사용 위치 | 인증이 필요한 API | 토큰 재발급 엔드포인트 |
| 사용 빈도 | 높음 | 상대적으로 낮음 |
| 유효기간 | 짧음 | 상대적으로 김 |
| 서버 측 상태 관리 | 선택적으로 구성 | 폐기·재사용 탐지를 위해 권장 |
| 주요 위험 | 탈취 후 API 접근 | 탈취 후 새로운 Access Token 발급 |

예를 들어 다음과 같은 정책을 구성할 수 있습니다.

```text
Access Token

만료 시간: 10분

사용처: 보호된 API
```

```text
Refresh Token

만료 시간: 24시간

사용처: 토큰 재발급 API
```

위 만료 시간은 이해를 위한 예시입니다.

실제 운영 환경에서는 서비스의 보안 요구사항에 따라 다르게 설정할 수 있습니다.

---

### 주요 특징

### 1. Access Token과 Refresh Token을 분리하는 이유

#### 1.1 단일 JWT 인증의 동작

먼저 단일 JWT 기반 인증 구조입니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["JWT 발급"]

    B --> C["API 요청"]

    C --> D{"JWT 유효성 검증"}

    D -->|정상| E["API 처리"]

    D -->|만료| F["재로그인 필요"]
```

별도의 토큰 갱신 기능이 없다면 JWT 만료 시 사용자는 다시 인증해야 합니다.

반면 Access Token과 Refresh Token을 분리하면 다음과 같이 동작합니다.

#### 1.2 다중 토큰 인증의 동작

```mermaid
flowchart TD
    A["로그인 성공"] --> B["Access Token 발급"]

    A --> C["Refresh Token 발급"]

    B --> D["API 요청"]

    D --> E{"Access Token 유효?"}

    E -->|정상| F["API 응답"]

    E -->|만료| G["401 Unauthorized"]

    G --> H["Refresh Token으로 갱신 요청"]

    C --> H

    H --> I{"Refresh Token 검증"}

    I -->|성공| J["새 Access Token 발급"]

    J --> D

    I -->|실패| K["재로그인"]
```

이 구조에서는 Access Token이 만료되더라도 Refresh Token이 유효하다면 새로운 Access Token을 발급받을 수 있습니다.

따라서 Access Token의 유효기간을 짧게 유지하면서 사용자의 로그인 상태를 연장할 수 있습니다.

#### 1.3 다중 토큰 방식의 구현 지점

Spring Security에서 Access Token과 Refresh Token을 도입하려면 크게 네 가지 영역을 수정해야 합니다.

| 구현 영역 | 주요 작업 |
|---|---|
| 로그인 성공 처리 | Access Token과 Refresh Token 발급 |
| JWTFilter | Access Token 검증 및 만료 응답 |
| 프론트엔드 | Access Token 만료 시 재발급 요청 |
| 토큰 재발급 API | Refresh Token 검증 후 새로운 토큰 발급 |

먼저 로그인 성공 시점에 두 가지 토큰을 발급합니다.

```java
String accessToken = jwtUtil.createJwt(
        "access",
        username,
        role,
        Duration.ofMinutes(10).toMillis()
);

String refreshToken = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        Duration.ofHours(24).toMillis()
);
```

위 코드는 `createJwt(category, username, role, expirationMillis)` 형태의 메서드를 구현했다고 가정한 예시입니다.

여기서 중요한 점은 두 토큰을 구분할 수 있어야 한다는 것입니다.

예를 들어 Access Token에는 다음과 같은 클레임을 사용할 수 있습니다.

```json
{
  "sub": "user-10001",
  "category": "access",
  "role": "ROLE_USER",
  "exp": 1735690200
}
```

Refresh Token에는 다음과 같은 클레임을 사용할 수 있습니다.

```json
{
  "sub": "user-10001",
  "category": "refresh",
  "jti": "refresh-token-id",
  "exp": 1735776600
}
```

`category`는 토큰의 사용 목적을 구분하기 위한 사용자 정의 클레임입니다.

반면 `jti`는 JWT를 고유하게 식별하기 위한 표준 클레임입니다.

일반적인 API 인증에서는 `access` 유형만 허용해야 합니다.

Refresh Token 재발급 API에서는 `refresh` 유형만 허용해야 합니다.

이렇게 구분하지 않으면 Refresh Token을 일반 API 인증에 사용하는 등의 문제가 발생할 수 있습니다.

---

### 2. Access Token 만료 처리

#### 2.1 JWTFilter에서 Access Token을 검증한다

JWTFilter는 요청에 포함된 Access Token을 검증합니다.

대표적으로 다음 정보를 확인해야 합니다.

```text
JWT 형식

JWT 서명

JWT 만료 시간

JWT 발급자

JWT 사용 대상

토큰 종류

사용자 정보
```

검증에 성공하면 Spring Security의 `Authentication` 객체를 생성하고 `SecurityContextHolder`에 등록할 수 있습니다.

반면 Access Token이 만료되었다면 클라이언트에 인증 실패를 알려야 합니다.

#### 2.2 만료된 Access Token의 응답

예를 들어 다음 요청이 들어왔다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <EXPIRED_ACCESS_TOKEN>
```

JWTFilter는 토큰이 만료되었다는 사실을 확인합니다.

이후 다음과 같이 응답할 수 있습니다.

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
Cache-Control: no-store
```

```json
{
  "code": "ACCESS_TOKEN_EXPIRED",
  "message": "인증 토큰이 만료되었습니다."
}
```

여기서 `ACCESS_TOKEN_EXPIRED`는 서비스에서 정의한 오류 코드입니다.

중요한 점은 Access Token의 만료와 다른 인증 오류를 구분하는 것입니다.

| 상황 | 응답 및 처리 |
|---|---|
| Access Token 만료 | 401, 토큰 갱신 가능 |
| Access Token 서명 오류 | 401, 인증 실패 |
| Access Token 형식 오류 | 401, 인증 실패 |
| Refresh Token 만료 | 재로그인 필요 |
| 권한 부족 | 일반적으로 403 |
| 계정 정지 | 서비스 정책에 따라 인증·인가 거부 |

프론트엔드는 Access Token이 만료되었을 때만 적절한 정책에 따라 토큰 갱신을 시도할 수 있습니다.

모든 401 응답에서 무조건 갱신을 시도하면 무한 재시도 문제가 발생할 수 있습니다.

#### 2.3 프론트엔드에서 토큰 갱신

Access Token이 만료되었다면 다음 API를 호출할 수 있습니다.

```http
POST /api/auth/reissue HTTP/1.1
Cookie: refresh=<REFRESH_TOKEN>
```

서버는 Refresh Token을 검증하고 새로운 Access Token을 발급합니다.

이때 Refresh Token Rotation을 적용한다면 새로운 Refresh Token도 함께 발급할 수 있습니다.

전체 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant R as React
    participant A as API Server
    participant T as Token Service

    R->>A: Access Token으로 API 요청

    A->>T: Access Token 검증

    T-->>A: 만료

    A-->>R: 401 ACCESS_TOKEN_EXPIRED

    R->>A: Refresh Token으로 재발급 요청

    A->>T: Refresh Token 검증

    T-->>A: 새로운 토큰 발급

    A-->>R: 새로운 Access Token

    R->>A: 기존 API 요청 재시도

    A-->>R: 정상 응답
```

이 구조를 통해 사용자는 Access Token이 만료될 때마다 직접 로그인하지 않아도 됩니다.

---

### 3. Access Token과 Refresh Token의 저장 위치

#### 3.1 토큰을 어디에 저장해야 하는가?

브라우저 기반 인증에서는 토큰을 저장할 위치가 중요한 설계 요소입니다.

대표적으로 다음 방식을 고려할 수 있습니다.

```text
localStorage

sessionStorage

JavaScript 메모리

HttpOnly Cookie
```

각 저장 방식은 서로 다른 보안 특성을 가집니다.

| 저장 방식 | JavaScript 접근 | 브라우저 자동 전송 | 주요 고려사항 |
|---|---|---|---|
| localStorage | 가능 | 자동 전송 안 함 | XSS로 토큰 유출 가능 |
| sessionStorage | 가능 | 자동 전송 안 함 | XSS, 탭 단위 저장 |
| JavaScript 메모리 | 가능 | 자동 전송 안 함 | XSS, 새로고침 시 상태 소실 |
| HttpOnly Cookie | 직접 접근 불가 | 정책에 따라 자동 전송 | CSRF, SameSite, Secure |

어떤 저장 방식이든 모든 공격을 완벽하게 막을 수 있는 것은 아닙니다.

저장 위치에 따라 어떤 위험에 노출되는지가 달라집니다.

#### 3.2 localStorage와 XSS

`localStorage`는 브라우저에서 데이터를 저장할 수 있는 기능입니다.

예를 들어 다음과 같이 Access Token을 저장할 수 있습니다.

```javascript
localStorage.setItem(
    "accessToken",
    accessToken
);
```

이후 API 요청에 사용할 수 있습니다.

```javascript
const accessToken =
    localStorage.getItem("accessToken");

const response = await fetch(
    "/api/users/me",
    {
        headers: {
            Authorization: `Bearer ${accessToken}`
        }
    }
);
```

이 방식은 브라우저가 인증 토큰을 자동으로 첨부하지 않는다는 특징이 있습니다.

하지만 중요한 문제가 있습니다.

**localStorage에 저장한 값은 동일한 Origin에서 실행되는 JavaScript가 읽을 수 있습니다.**

따라서 공격자가 XSS 취약점을 통해 악성 JavaScript를 실행할 수 있다면 토큰을 탈취할 수 있습니다.

Access Token의 유효기간을 짧게 설정하면 탈취 이후 사용 가능한 기간을 제한할 수는 있습니다.

하지만 유효기간이 짧다는 이유만으로 localStorage의 토큰 저장이 안전해지는 것은 아닙니다.

공격자는 토큰을 탈취한 직후 사용할 수 있기 때문입니다.

따라서 XSS 위험을 고려하면 인증 토큰을 localStorage에 저장하는 방식은 신중하게 선택해야 합니다.

#### 3.3 HttpOnly Cookie와 XSS

이번에는 HttpOnly 쿠키를 생각해 보겠습니다.

서버가 다음과 같이 응답합니다.

```http
Set-Cookie: refresh=<REFRESH_TOKEN>; HttpOnly; Secure; SameSite=Lax; Path=/api/auth; Max-Age=86400
```

여기서 중요한 속성은 `HttpOnly`입니다.

`HttpOnly`가 설정된 쿠키는 JavaScript의 `document.cookie`로 값을 직접 읽을 수 없습니다.

```javascript
console.log(document.cookie);
```

따라서 공격자가 XSS를 통해 JavaScript를 실행하더라도 HttpOnly 쿠키의 값을 직접 읽는 것은 제한됩니다.

하지만 이것이 XSS 공격 자체를 완전히 방어한다는 의미는 아닙니다.

악성 JavaScript는 사용자의 브라우저에서 인증된 요청을 실행하거나 페이지의 데이터를 읽는 등의 동작을 시도할 수 있습니다.

즉, **HttpOnly는 쿠키 값에 대한 JavaScript 접근을 제한하지만 XSS 전체를 차단하는 기능은 아닙니다.**

#### 3.4 HttpOnly Cookie와 CSRF

쿠키 기반 인증에서는 브라우저가 쿠키를 자동으로 요청에 포함할 수 있습니다.

예를 들어 사용자가 정상적인 서비스에 로그인한 상태에서 공격자가 만든 페이지에 접근했다고 가정하겠습니다.

공격자는 사용자의 브라우저가 인증 쿠키를 포함한 요청을 보내도록 유도할 수 있습니다.

이러한 공격이 CSRF입니다.

```mermaid
sequenceDiagram
    participant U as 사용자
    participant M as 공격자 사이트
    participant B as 브라우저
    participant S as 정상 서비스

    U->>M: 공격자 페이지 방문

    M->>B: 악의적인 요청 유도

    B->>S: 쿠키가 포함될 수 있는 요청

    S->>S: CSRF 검증

    alt 적절한 CSRF 방어
        S-->>B: 요청 거부

    else 방어 미흡
        S->>S: 의도하지 않은 상태 변경 가능
    end
```

다만 모든 교차 사이트 요청에 쿠키가 자동으로 포함되는 것은 아닙니다.

쿠키의 `SameSite`, `Secure`, `Domain`, `Path` 정책 등에 따라 전송 여부가 달라집니다.

또한 CORS는 CSRF를 완전히 대체하지 않습니다.

CORS는 브라우저가 교차 출처 응답을 JavaScript에 노출할 수 있는지 판단하는 메커니즘입니다.

반면 CSRF는 사용자가 의도하지 않은 요청을 서버가 처리하지 않도록 방어하는 문제입니다.

#### 3.5 Access Token과 Refresh Token의 저장 방식

Access Token과 Refresh Token을 구분하여 저장하는 설계 예시로 다음 구조를 생각할 수 있습니다.

```text
Access Token
    |
    v
JavaScript에서 관리
    |
    v
Authorization 헤더로 전송
```

```text
Refresh Token
    |
    v
HttpOnly Cookie
    |
    v
토큰 재발급 요청에만 사용
```

이 구조는 Access Token을 요청 헤더로 명시적으로 전송하고 Refresh Token의 직접적인 JavaScript 접근을 제한하려는 접근입니다.

하지만 Access Token을 localStorage에 저장하면 XSS를 통한 탈취 위험이 남습니다.

따라서 실제 서비스에서는 다음과 같은 대안도 검토할 수 있습니다.

**첫 번째는 Access Token을 JavaScript 메모리에 보관하고 Refresh Token은 HttpOnly 쿠키로 관리하는 방식입니다.**

**두 번째는 Access Token과 Refresh Token을 JavaScript에 직접 노출하지 않고 서버 또는 BFF에서 관리하는 방식입니다.**

**세 번째는 기존에 구현했던 것처럼 브라우저 인증 쿠키를 통해 인증하고, CSRF 및 쿠키 보안 정책을 강화하는 방식입니다.**

어떤 방식이 적합한지는 서비스 구조와 XSS·CSRF 방어 요구사항에 따라 달라집니다.

---

### 4. Refresh Token Rotation

#### 4.1 Refresh Token Rotation이란?

Access Token의 수명을 짧게 설정하더라도 Refresh Token이 탈취될 가능성은 남아 있습니다.

Refresh Token은 새로운 Access Token을 발급받기 위해 사용됩니다.

따라서 공격자가 Refresh Token을 탈취하면 Access Token이 만료되더라도 새로운 토큰을 발급받으려고 시도할 수 있습니다.

이를 방어하기 위한 기술 중 하나가 Refresh Token Rotation입니다.

Refresh Token Rotation은 **Refresh Token을 사용할 때마다 새로운 Refresh Token을 발급하고, 이전 Refresh Token은 더 이상 사용할 수 없도록 만드는 방식**입니다.

#### 4.2 일반적인 Refresh Token 재사용

Rotation을 적용하지 않은 구조에서는 동일한 Refresh Token을 반복적으로 사용할 수 있습니다.

```text
Refresh Token A
       |
       +-- Access Token 1 발급
       |
       +-- Access Token 2 발급
       |
       +-- Access Token 3 발급
```

이 경우 Refresh Token A가 유출되면 공격자는 토큰이 만료되거나 폐기되기 전까지 재발급을 시도할 수 있습니다.

#### 4.3 Rotation 적용

Rotation을 적용하면 다음과 같이 동작합니다.

```mermaid
flowchart TD
    A["Refresh Token A"] --> B["토큰 재발급 요청"]

    B --> C["Refresh Token A 검증"]

    C --> D["새 Access Token 발급"]

    D --> E["Refresh Token B 발급"]

    E --> F["Refresh Token A 사용 종료"]

    F --> G["다음 갱신에는 Refresh Token B 사용"]

    G --> H["Refresh Token C 발급"]
```

기존 Refresh Token을 한 번만 사용할 수 있도록 제한하는 것입니다.

이때 중요한 점은 단순히 새로운 Refresh Token을 생성하는 것만으로 Rotation이 완성되지 않는다는 사실입니다.

기존 Refresh Token을 무효화하고, 새로운 토큰과의 관계를 관리해야 합니다.

#### 4.4 Refresh Token 재사용 탐지

정상 사용자가 Refresh Token A를 이용해 새로운 Refresh Token B를 발급받았다고 가정하겠습니다.

```text
Refresh Token A
       |
       v
Refresh Token B 발급
       |
       v
Refresh Token A 무효화
```

이후 공격자가 탈취한 Refresh Token A로 다시 재발급을 시도합니다.

서버는 이미 사용된 Refresh Token이라는 사실을 확인할 수 있습니다.

```text
Refresh Token A 재사용
       |
       v
이미 사용된 토큰 확인
       |
       v
재사용 의심
       |
       v
관련 토큰 폐기 또는 추가 보안 처리
```

이러한 방식으로 Refresh Token의 재사용을 탐지할 수 있습니다.

다만 서버는 재사용을 감지했다는 사실만으로 어느 요청이 정상 사용자의 요청이고 어느 요청이 공격자의 요청인지 항상 구분할 수 있는 것은 아닙니다.

따라서 위험 수준에 따라 관련 Refresh Token 계열을 폐기하는 정책을 적용할 수 있습니다.

#### 4.5 Rotation 구현 시 동시성 문제

실제 서비스에서는 여러 API가 동시에 Access Token 만료를 감지할 수 있습니다.

예를 들어 다음과 같습니다.

```text
API 요청 A → Access Token 만료

API 요청 B → Access Token 만료

API 요청 C → Access Token 만료
```

각 요청이 동시에 Refresh Token을 이용해 갱신을 시도하면 문제가 발생할 수 있습니다.

```text
Refresh Token A
       |
       +-- 재발급 요청 1
       |
       +-- 재발급 요청 2
       |
       +-- 재발급 요청 3
```

Rotation을 구현했다면 Refresh Token A의 사용 처리는 원자적으로 수행되어야 합니다.

서버는 동일한 Refresh Token을 여러 요청에서 동시에 사용하는 상황을 일관되게 처리해야 합니다.

RDB에서는 조건부 UPDATE와 트랜잭션 등을 활용할 수 있습니다.

Redis에서는 원자적 명령이나 Lua 스크립트 등을 사용할 수 있습니다.

또한 프론트엔드에서 토큰 갱신 요청을 하나로 합치는 Single-flight 패턴도 고려할 수 있습니다.

중요한 것은 **클라이언트의 중복 요청 제어와 서버의 원자적 상태 변경을 함께 고려해야 한다는 점**입니다.

---

### 5. Refresh Token에 대한 서버 측 제어권 확보

#### 5.1 Stateless JWT의 한계

일반적인 Stateless JWT 인증에서는 서버가 JWT를 저장하지 않을 수 있습니다.

JWT의 서명과 만료 시간을 검증하는 것만으로 인증을 처리할 수 있기 때문입니다.

하지만 이러한 방식에는 문제가 있습니다.

사용자가 로그아웃했다고 가정하겠습니다.

프론트엔드는 저장된 JWT를 삭제합니다.

```javascript
localStorage.removeItem("accessToken");
```

정상 사용자는 더 이상 해당 JWT를 이용하지 않습니다.

하지만 공격자가 이미 JWT를 복사했다면 어떻게 될까요?

공격자가 보유한 JWT는 여전히 유효할 수 있습니다.

따라서 클라이언트에서 토큰을 삭제하는 것만으로는 서버가 모든 JWT를 즉시 무효화할 수 없습니다.

#### 5.2 Refresh Token을 서버에서 관리한다

이 문제를 해결하기 위해 Refresh Token을 발급할 때 서버 측 저장소에도 관련 정보를 저장할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["Access Token 발급"]

    A --> C["Refresh Token 발급"]

    C --> D["클라이언트 전달"]

    C --> E["서버 저장소에 기록"]

    D --> F["재발급 요청"]

    F --> G["Refresh Token 검증"]

    E --> G

    G --> H{"서버에 유효한 상태로 존재?"}

    H -->|Yes| I["새 토큰 발급"]

    H -->|No| J["재발급 거부"]
```

이 구조에서는 Refresh Token의 서명과 만료 시간뿐 아니라 서버 측 상태도 확인합니다.

따라서 서버는 특정 Refresh Token의 사용을 중단할 수 있습니다.

#### 5.3 저장소 설계

Refresh Token을 관리하기 위해 다음과 같은 데이터를 저장할 수 있습니다.

| 필드 | 설명 |
|---|---|
| tokenId | Refresh Token 식별자 |
| userId | 사용자 식별자 |
| tokenHash | 토큰 검증용 해시 |
| familyId | Rotation 토큰 계열 식별자 |
| status | ACTIVE, USED, REVOKED |
| expiresAt | 만료 시간 |
| createdAt | 발급 시간 |
| lastUsedAt | 마지막 사용 시간 |

Refresh Token의 원문을 그대로 저장하는 것보다 적절한 해시를 저장하여 노출 위험을 줄이는 방식을 고려할 수 있습니다.

또한 Rotation을 구현한다면 이전 토큰과 새로운 토큰 사이의 관계를 관리해야 합니다.

#### 5.4 블랙리스트와 허용 목록 방식의 차이

여기서 인증 상태 관리 방법을 구분할 필요가 있습니다.

**블랙리스트(Denylist)** 방식은 사용하면 안 되는 토큰을 저장하는 방식입니다.

```text
차단된 토큰 목록
       |
       +-- Token A
       |
       +-- Token B
```

반면 **허용 목록(Allowlist)** 방식은 현재 사용할 수 있는 토큰을 저장하는 방식입니다.

```text
사용 가능한 토큰 목록
       |
       +-- Token C
       |
       +-- Token D
```

Refresh Token을 발급할 때 저장소에 등록하고, 재발급 시 해당 토큰이 존재하는지 확인하는 방식은 일반적으로 허용 목록 방식에 가깝습니다.

반대로 폐기된 토큰만 별도로 저장하고 해당 토큰의 사용을 거부한다면 블랙리스트 방식입니다.

두 방식 모두 서버 측 토큰 제어에 활용할 수 있지만 데이터 관리 정책은 다릅니다.

#### 5.5 서버 측 제어권 확보의 한계

Refresh Token을 서버에서 폐기하면 해당 토큰으로 새로운 Access Token을 발급받지 못하게 할 수 있습니다.

하지만 이미 발급된 Access Token이 즉시 무효화되는 것은 아닙니다.

예를 들어 다음 상황을 생각해 보겠습니다.

```text
Access Token: 10분 유효

Refresh Token: 서버에서 폐기
```

Refresh Token을 폐기하더라도 기존 Access Token이 아직 유효하다면 API 인증에 사용할 수 있습니다.

따라서 즉시 인증 종료가 필요한 서비스에서는 추가적인 방식이 필요할 수 있습니다.

대표적으로 Access Token 차단 목록, 사용자별 인증 버전 관리, 민감 API의 계정 상태 확인 등을 고려할 수 있습니다.

---

### 6. 로그아웃과 강제 인증 종료

#### 6.1 로그아웃 처리

Refresh Token을 서버에서 관리한다면 로그아웃할 때 해당 토큰을 폐기할 수 있습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Auth Server
    participant D as Refresh Token Store

    C->>S: 로그아웃 요청

    S->>D: Refresh Token 조회

    D-->>S: 토큰 정보 반환

    S->>D: Refresh Token 폐기

    D-->>S: 폐기 완료

    S-->>C: 쿠키 삭제 및 로그아웃 응답
```

이를 통해 로그아웃한 사용자는 해당 Refresh Token으로 새로운 Access Token을 발급받지 못합니다.

다만 기존 Access Token에 대한 즉시 폐기 정책은 별도로 고려해야 합니다.

#### 6.2 모든 기기 로그아웃

서비스에서 여러 기기의 로그인을 지원한다면 사용자별로 여러 Refresh Token을 관리할 수 있습니다.

```text
User A
   |
   +-- Windows Chrome
   |
   +-- Android App
   |
   +-- iPhone App
```

현재 기기 로그아웃은 해당 기기의 Refresh Token만 폐기할 수 있습니다.

반면 모든 기기 로그아웃은 해당 사용자에게 발급된 모든 활성 Refresh Token을 폐기할 수 있습니다.

이러한 기능을 구현하려면 사용자와 Refresh Token의 관계를 관리해야 합니다.

---

### 7. 새로운 로그인 환경 감지와 보안 알림

#### 7.1 로그인 알림이 필요한 이유

사용자가 평소 사용하지 않던 환경에서 로그인했다면 보안 알림을 제공할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
기존 로그인

Chrome / Windows / 서울
```

```text
새로운 로그인

Safari / macOS / 다른 지역
```

서비스는 새로운 로그인 환경이 감지되었다는 사실을 이메일이나 앱 알림으로 전달할 수 있습니다.

사용자는 해당 로그인이 본인의 활동인지 확인할 수 있습니다.

#### 7.2 로그인 알림과 Refresh Token 제어

사용자가 자신이 로그인한 적이 없다고 신고하면 서버는 관련 Refresh Token을 폐기할 수 있습니다.

```mermaid
flowchart TD
    A["새로운 환경에서 로그인"] --> B["로그인 환경 기록"]

    B --> C["보안 알림 전송"]

    C --> D{"사용자 확인"}

    D -->|정상 로그인| E["로그인 유지"]

    D -->|본인 로그인 아님| F["관련 Refresh Token 폐기"]

    F --> G["추가 인증 또는 계정 보호"]
```

이 방식은 토큰의 서버 측 상태 관리와 사용자 보안 알림을 연결한 것입니다.

다만 IP 주소와 User-Agent만으로 기기를 정확하게 식별할 수는 없습니다.

VPN, 모바일 네트워크, 브라우저 업데이트 등으로 로그인 환경 정보가 달라질 수 있기 때문입니다.

따라서 새로운 로그인 환경 감지는 계정 탈취를 확정하는 수단이 아니라 위험을 판단하기 위한 보조적인 정보로 활용해야 합니다.

---

### 8. OAuth2 PKCE란?

JWT 인증 보안에서 Access Token과 Refresh Token을 보호하는 방법을 살펴봤습니다.

하지만 소셜 로그인을 제공하는 서비스라면 또 다른 보안 문제가 있습니다.

바로 OAuth2 인증 과정에서 사용되는 Authorization Code의 탈취입니다.

이 문제를 해결하기 위한 기술이 **PKCE(Proof Key for Code Exchange)**입니다.

PKCE는 OAuth2 Authorization Code Flow의 보안을 강화하는 메커니즘입니다.

#### 8.1 PKCE의 등장 배경

일반적인 OAuth2 Authorization Code Flow에서는 사용자가 외부 인증 서비스에서 로그인을 완료하면 Authorization Code를 전달받습니다.

이후 OAuth2 Client가 해당 Authorization Code를 이용해 Access Token을 발급받습니다.

```mermaid
sequenceDiagram
    participant C as OAuth2 Client
    participant A as Authorization Server

    C->>A: Authorization Request

    A-->>C: Authorization Code

    C->>A: Authorization Code로 Token 요청

    A-->>C: Access Token 발급
```

그런데 Authorization Code가 탈취되면 어떤 문제가 발생할까요?

공격자가 해당 코드를 이용하여 Access Token 발급을 시도할 수 있습니다.

물론 일반적인 OAuth2 인증 서버는 Authorization Code의 사용 여부, Redirect URI, Client 인증 등의 정책을 검증합니다.

하지만 특히 Client Secret을 안전하게 보관하기 어려운 공개 클라이언트에서는 Authorization Code 탈취에 대한 추가적인 보호가 필요합니다.

대표적인 공개 클라이언트에는 브라우저 기반 애플리케이션과 네이티브 모바일 앱이 있습니다.

이러한 환경을 보호하기 위해 PKCE를 사용할 수 있습니다.

#### 8.2 PKCE의 핵심 개념

PKCE에서는 두 가지 중요한 값을 사용합니다.

```text
code_verifier

code_challenge
```

`code_verifier`는 OAuth2 Client가 생성하는 무작위 문자열입니다.

`code_challenge`는 `code_verifier`를 이용하여 계산한 값입니다.

일반적으로 S256 방식을 사용합니다.

```text
code_challenge =
BASE64URL(SHA256(code_verifier))
```

여기서 SHA-256은 해시 알고리즘입니다.

Base64URL은 해시 결과를 URL에서 안전하게 사용할 수 있는 문자열로 인코딩하는 방식입니다.

중요한 점은 `code_verifier` 자체를 최초 Authorization 요청에 전달하지 않는다는 것입니다.

최초 요청에서는 `code_challenge`를 전달합니다.

이후 Authorization Code를 Access Token으로 교환할 때 `code_verifier`를 전달합니다.

Authorization Server는 두 값의 관계를 검증합니다.

#### 8.3 code_verifier란?

`code_verifier`는 OAuth2 Client가 생성하는 예측하기 어려운 무작위 문자열입니다.

RFC 7636에서는 `code_verifier`의 길이를 43~128자로 정의합니다.

또한 충분한 무작위성을 확보하도록 권장합니다.

예를 들어 다음과 같은 형태입니다.

```text
dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
```

이 값은 RFC 7636에서 사용하는 예시입니다.

실제 서비스에서는 OAuth2 인증 요청마다 새로운 값을 생성해야 합니다.

#### 8.4 code_challenge란?

`code_challenge`는 `code_verifier`로부터 계산한 값입니다.

S256 방식에서는 다음 계산을 수행합니다.

```text
SHA256(code_verifier)
        |
        v
Base64URL 인코딩
        |
        v
code_challenge
```

앞서 제시한 RFC 예시의 `code_verifier`로 계산하면 다음과 같은 `code_challenge`를 얻습니다.

```text
E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
```

여기서 중요한 것은 `code_challenge`만 보고 원래의 `code_verifier`를 알아내기 어렵다는 점입니다.

따라서 공격자가 Authorization 요청에서 `code_challenge`를 확인하더라도 토큰 교환에 필요한 `code_verifier`를 쉽게 만들어 낼 수 없습니다.

---

### 9. PKCE의 실제 동작 과정

#### 9.1 PKCE를 사용하는 OAuth2 인증

전체 흐름을 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant C as OAuth2 Client
    participant A as Authorization Server

    C->>C: code_verifier 생성

    C->>C: code_challenge 계산

    C->>A: Authorization Request

    Note over C,A: code_challenge + code_challenge_method=S256

    A->>A: code_challenge 저장 또는 연결

    A-->>C: Authorization Code 발급

    C->>A: Token Request

    Note over C,A: Authorization Code + code_verifier

    A->>A: SHA256(code_verifier) 계산

    A->>A: code_challenge 비교

    alt 검증 성공
        A-->>C: Access Token 발급
    else 검증 실패
        A-->>C: invalid_grant
    end
```

이 과정은 크게 네 단계로 나눌 수 있습니다.

#### 9.2 첫 번째 단계: code_verifier 생성

OAuth2 Client는 새로운 인증을 시작하기 전에 무작위 문자열을 생성합니다.

```text
code_verifier 생성
```

이 값은 이후 Token 요청에서 필요하므로 인증 흐름이 완료될 때까지 안전하게 관리해야 합니다.

#### 9.3 두 번째 단계: code_challenge 전달

Client는 `code_verifier`에서 `code_challenge`를 계산합니다.

이후 Authorization 요청에 다음 정보를 포함합니다.

```http
GET /authorize?response_type=code
    &client_id=example-client
    &redirect_uri=https://client.example.com/callback
    &state=random-state
    &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
    &code_challenge_method=S256
```

위 요청은 설명을 위해 줄을 나눈 예시입니다.

여기서 중요한 항목은 다음과 같습니다.

| 파라미터 | 설명 |
|---|---|
| response_type=code | Authorization Code Flow |
| client_id | OAuth2 Client 식별자 |
| redirect_uri | 인증 완료 후 돌아올 주소 |
| state | 인증 요청과 Callback을 연결하는 값 |
| code_challenge | PKCE 검증값 |
| code_challenge_method | Challenge 계산 방식 |

Authorization Server는 `code_challenge`와 계산 방식을 Authorization Code에 연결해 관리합니다.

#### 9.4 세 번째 단계: Authorization Code 발급

사용자가 인증을 완료하면 Authorization Server가 Authorization Code를 발급합니다.

```http
GET /callback?code=AUTHORIZATION_CODE&state=random-state
```

OAuth2 Client는 해당 Authorization Code를 전달받습니다.

여기서 공격자가 Authorization Code만 탈취했다고 가정하겠습니다.

공격자는 Token 요청을 시도할 수 있습니다.

하지만 PKCE를 사용하는 경우 Token 요청에는 `code_verifier`도 필요합니다.

#### 9.5 네 번째 단계: code_verifier 검증

정상적인 OAuth2 Client는 Token 요청에 다음 정보를 포함합니다.

```http
POST /token HTTP/1.1
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code
&code=AUTHORIZATION_CODE
&redirect_uri=https://client.example.com/callback
&client_id=example-client
&code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
```

Authorization Server는 전달받은 `code_verifier`로 `code_challenge`를 다시 계산합니다.

```text
BASE64URL(SHA256(code_verifier))
```

그리고 최초 Authorization 요청에 연결된 `code_challenge`와 비교합니다.

```text
최초 code_challenge
           |
           v
      값 비교
           ^
           |
Token 요청의 code_verifier로 계산한 값
```

두 값이 일치하면 Token 요청을 계속 처리합니다.

반면 일치하지 않으면 요청을 거부합니다.

일반적으로 `invalid_grant` 오류를 반환할 수 있습니다.

---

### 10. PKCE가 Authorization Code 탈취를 방어하는 원리

#### 10.1 PKCE가 없는 상황

공격자가 Authorization Code를 탈취했다고 가정하겠습니다.

```text
Authorization Code 탈취
          |
          v
공격자가 Token 요청 시도
          |
          v
인증 서버의 다른 검증 조건을 충족하면
토큰 발급 위험 발생
```

공개 클라이언트는 Client Secret을 안전하게 보관하기 어려우므로 Authorization Code의 탈취가 중요한 위험이 될 수 있습니다.

#### 10.2 PKCE가 있는 상황

PKCE를 적용하면 추가적인 검증 단계가 존재합니다.

```mermaid
flowchart TD
    A["공격자가 Authorization Code 탈취"] --> B["Token 요청 시도"]

    B --> C{"code_verifier 보유?"}

    C -->|No| D["올바른 PKCE 검증 불가능"]

    D --> E["Token 요청 거부"]

    C -->|Yes| F["PKCE 검증 시도"]

    F --> G{"Challenge 일치?"}

    G -->|No| E

    G -->|Yes| H["나머지 OAuth2 검증 진행"]
```

Authorization Code만 가지고 있다면 올바른 `code_verifier`를 제공하기 어렵습니다.

따라서 Authorization Code를 탈취하더라도 Access Token으로 교환하기 어렵게 만들 수 있습니다.

다만 PKCE는 `code_verifier`까지 함께 탈취되거나 클라이언트 전체가 침해된 상황까지 완벽하게 방어하지는 못합니다.

또한 PKCE는 이미 발급된 Access Token이나 Refresh Token의 탈취를 막는 기술도 아닙니다.

PKCE는 **Authorization Code를 Access Token으로 교환하는 과정**을 보호하기 위한 기술입니다.

---

### 11. PKCE와 state의 차이

OAuth2 인증 과정에서는 PKCE 외에도 `state`라는 값을 사용합니다.

두 값은 비슷해 보일 수 있지만 역할이 다릅니다.

#### 11.1 state

`state`는 OAuth2 인증 요청과 Callback을 연결하고 요청 위조를 방어하는 데 사용합니다.

예를 들어 Client가 다음 값을 생성했다고 가정하겠습니다.

```text
state = random-state-123
```

Authorization 요청에 해당 값을 포함합니다.

```http
GET /authorize?...&state=random-state-123
```

인증이 완료되면 Authorization Server가 Callback에 해당 값을 포함합니다.

```http
GET /callback?code=...&state=random-state-123
```

Client는 반환된 `state`가 원래 요청에서 사용한 값과 일치하는지 확인합니다.

이를 통해 자신이 시작한 인증 요청과 Callback이 올바르게 연결되는지 확인할 수 있습니다.

#### 11.2 PKCE

PKCE는 Authorization Code를 토큰으로 교환할 때 해당 인증 요청을 시작한 Client가 필요한 검증값을 보유하고 있는지 확인합니다.

따라서 다음과 같이 비교할 수 있습니다.

| 구분 | state | PKCE |
|---|---|---|
| 주요 목적 | 인증 요청과 Callback 연결 및 CSRF 방어 | Authorization Code 탈취·주입 공격 방어 |
| 생성 주체 | OAuth2 Client | OAuth2 Client |
| Authorization 요청 | state 전달 | code_challenge 전달 |
| Callback | state 반환 | 별도 verifier 반환 없음 |
| Token 요청 | 일반적으로 사용하지 않음 | code_verifier 전달 |
| 주요 검증 | 요청과 Callback의 연관성 | verifier와 challenge의 관계 |

PKCE 역시 OAuth2 인증 요청의 CSRF 방어에 기여할 수 있지만, 모든 환경에서 `state`를 불필요하게 만드는 것은 아닙니다.

실제 구현에서는 OAuth2 제공자의 기능과 Spring Security의 인증 흐름에 맞게 두 메커니즘을 활용해야 합니다.

---

### 12. PKCE와 Refresh Token Rotation의 차이

PKCE와 Refresh Token Rotation은 모두 토큰 탈취 관련 보안 기술이지만 보호 대상이 다릅니다.

| 구분 | PKCE | Refresh Token Rotation |
|---|---|---|
| 적용 시점 | OAuth2 인증 및 토큰 교환 | Access Token 갱신 |
| 보호 대상 | Authorization Code | Refresh Token |
| 주요 목적 | 탈취한 Code의 토큰 교환 방지 | Refresh Token 재사용 탐지 |
| 핵심 정보 | code_verifier, code_challenge | 이전 및 신규 Refresh Token |
| 서버 측 관리 | Code와 Challenge의 연결 | Token 상태 및 계열 |
| 주된 적용 영역 | OAuth2 Authorization Code Flow | Refresh Token 생명주기 |

두 기술은 서로 대체할 수 없습니다.

예를 들어 PKCE를 적용했다고 해서 Refresh Token을 안전하게 관리하지 않아도 되는 것은 아닙니다.

반대로 Refresh Token Rotation을 적용했다고 해서 Authorization Code 탈취 위험이 사라지는 것도 아닙니다.

따라서 OAuth2와 JWT를 함께 사용하는 시스템에서는 서로 다른 보안 계층으로 이해해야 합니다.

---

### 13. Java로 PKCE의 핵심 값 생성하기

PKCE의 동작을 이해하기 위해 Java로 `code_verifier`와 `code_challenge`를 생성해 보겠습니다.

이번 예제는 Java 17 이상을 기준으로 작성했습니다.

#### 13.1 PKCE 생성 코드

```java
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;

public class PkceUtil {

    private static final SecureRandom SECURE_RANDOM =
            new SecureRandom();

    /**
     * code_verifier 생성
     */
    public static String generateCodeVerifier() {

        byte[] randomBytes = new byte[32];

        SECURE_RANDOM.nextBytes(randomBytes);

        return Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(randomBytes);
    }

    /**
     * code_challenge 생성 (S256)
     */
    public static String generateCodeChallenge(
            String codeVerifier
    ) {

        try {

            MessageDigest digest =
                    MessageDigest.getInstance("SHA-256");

            byte[] hash = digest.digest(
                    codeVerifier.getBytes(
                            StandardCharsets.US_ASCII
                    )
            );

            return Base64.getUrlEncoder()
                    .withoutPadding()
                    .encodeToString(hash);

        } catch (NoSuchAlgorithmException e) {

            throw new IllegalStateException(
                    "SHA-256 algorithm not available",
                    e
            );
        }
    }

    public static void main(String[] args) {

        String codeVerifier =
                generateCodeVerifier();

        String codeChallenge =
                generateCodeChallenge(codeVerifier);

        System.out.println(
                "code_verifier: " + codeVerifier
        );

        System.out.println(
                "code_challenge: " + codeChallenge
        );
    }
}
```

이 코드는 PKCE 값이 생성되는 원리를 이해하기 위한 예제입니다.

실제 인증 시스템에서는 Spring Security가 제공하는 OAuth2 Client 기능을 활용하는 것이 일반적입니다.

또한 운영 환경에서는 이러한 값을 로그에 기록하지 않아야 합니다.

#### 13.2 코드 분석

먼저 다음 코드를 살펴보겠습니다.

```java
SecureRandom secureRandom =
        new SecureRandom();
```

`SecureRandom`은 보안상 예측하기 어려운 무작위 값을 생성하는 데 사용합니다.

일반적인 `Random`보다 인증 관련 난수 생성에 적합합니다.

다음 코드는 32바이트의 난수를 생성합니다.

```java
byte[] randomBytes = new byte[32];

SECURE_RANDOM.nextBytes(randomBytes);
```

32바이트는 256비트입니다.

이후 Base64URL로 인코딩합니다.

```java
Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(randomBytes);
```

32바이트를 패딩 없이 Base64URL로 인코딩하면 일반적으로 43자의 문자열이 생성됩니다.

이는 RFC 7636의 `code_verifier` 길이 조건을 충족합니다.

이후 SHA-256으로 해시를 계산합니다.

```java
MessageDigest digest =
        MessageDigest.getInstance("SHA-256");
```

마지막으로 해시 결과를 Base64URL로 인코딩합니다.

```java
Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(hash);
```

이렇게 생성한 값이 `code_challenge`입니다.

---

### 14. Spring Security에서 PKCE 적용하기

Spring Security OAuth2 Client는 PKCE를 지원합니다.

다만 PKCE가 자동으로 적용되는지 여부는 Client Registration과 Spring Security 버전 및 설정에 따라 달라질 수 있습니다.

예를 들어 Spring Security는 Client Secret이 없는 Public Client에 PKCE를 적용할 수 있습니다.

또한 Authorization Request를 사용자 정의하여 PKCE를 적용할 수 있습니다.

#### 14.1 OAuth2AuthorizationRequestCustomizers.withPkce()

Spring Security에서는 다음 클래스를 제공합니다.

```java
OAuth2AuthorizationRequestCustomizers
```

여기에는 다음 메서드가 있습니다.

```java
withPkce()
```

이 메서드는 OAuth2 Authorization Request에 PKCE 관련 정보를 추가하는 데 사용할 수 있습니다.

대표적으로 다음 값들이 설정됩니다.

```text
code_challenge

code_challenge_method
```

그리고 `code_verifier`는 이후 Token 요청에서 사용할 수 있도록 Authorization Request의 속성에 저장됩니다.

#### 14.2 Spring Security 6.x 적용 예제

기존 OAuth2 로그인 구성에 PKCE를 적용하려면 다음과 같이 `DefaultOAuth2AuthorizationRequestResolver`를 사용할 수 있습니다.

```java
package com.example.oauth2.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;

import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;

@Configuration
public class OAuth2PkceConfig {

    @Bean
    public OAuth2AuthorizationRequestResolver
    authorizationRequestResolver(
            ClientRegistrationRepository clientRegistrationRepository
    ) {

        DefaultOAuth2AuthorizationRequestResolver resolver =
                new DefaultOAuth2AuthorizationRequestResolver(
                        clientRegistrationRepository,
                        "/oauth2/authorization"
                );

        resolver.setAuthorizationRequestCustomizer(
                OAuth2AuthorizationRequestCustomizers.withPkce()
        );

        return resolver;
    }
}
```

이제 기존 `SecurityConfig`의 OAuth2 로그인 설정에서 해당 Resolver를 사용하도록 구성할 수 있습니다.

```java
.oauth2Login(oauth2 -> oauth2

    .authorizationEndpoint(authorization -> authorization
        .authorizationRequestResolver(
            authorizationRequestResolver
        )
    )

    .userInfoEndpoint(userInfo -> userInfo
        .userService(customOAuth2UserService)
    )

    .successHandler(customSuccessHandler)
)
```

위 코드는 기존 `SecurityConfig`에 `OAuth2AuthorizationRequestResolver`를 주입했다고 가정한 예시입니다.

이 설정을 적용하면 Spring Security는 PKCE를 포함한 Authorization Request를 생성할 수 있습니다.

다만 외부 OAuth2 제공자가 해당 Client 구성에서 PKCE를 지원해야 정상적으로 동작합니다.

네이버나 구글 등 실제 제공자에 적용할 때는 해당 제공자의 PKCE 지원 여부와 Client 인증 정책을 확인해야 합니다.

#### 14.3 PKCE의 code_verifier는 어디에 저장되는가?

Spring Security의 `withPkce()`는 생성한 `code_verifier`를 OAuth2 Authorization Request의 속성에 저장합니다.

이후 Token 요청에서 해당 값을 사용합니다.

그런데 OAuth2 로그인에서는 최초 Authorization 요청과 Callback 요청이 서로 다른 HTTP 요청입니다.

따라서 두 요청 사이에서 PKCE 관련 정보를 유지해야 합니다.

Spring Security는 이를 위해 `AuthorizationRequestRepository`를 사용할 수 있습니다.

기본적인 Servlet 기반 OAuth2 로그인에서는 HTTP 세션 기반 저장 방식을 사용할 수 있습니다.

```text
Authorization Request
        |
        +-- state
        |
        +-- code_verifier
        |
        v
AuthorizationRequestRepository
        |
        v
OAuth2 Callback
        |
        v
code_verifier 조회
        |
        v
Token Request
```

따라서 PKCE를 사용하는 OAuth2 로그인에서 인증 요청 저장소를 직접 구현한다면 `code_verifier`가 유실되지 않도록 해야 합니다.

또한 OAuth2 로그인 과정에 무조건 `SessionCreationPolicy.STATELESS`를 적용하면 기존 인증 요청 저장 방식과 충돌할 수 있습니다.

이 점은 앞서 구현했던 JWT 기반 API 인증과 OAuth2 로그인 인증을 분리할 때도 중요한 고려사항입니다.

---

### 구조

#### 1. OAuth2 인증부터 자체 JWT 발급까지

PKCE가 적용되는 위치를 전체 인증 시스템에서 살펴보겠습니다.

```mermaid
flowchart TD
    A["React 로그인 요청"] --> B["Spring Security OAuth2 Client"]

    B --> C["code_verifier 생성"]

    C --> D["code_challenge 생성"]

    D --> E["OAuth2 Authorization Request"]

    E --> F["외부 Authorization Server"]

    F --> G["Authorization Code 발급"]

    G --> H["Spring Security Callback"]

    H --> I["code_verifier로 Token Request"]

    I --> J{"PKCE 검증"}

    J -->|실패| K["OAuth2 인증 실패"]

    J -->|성공| L["외부 Access Token 발급"]

    L --> M["외부 사용자 정보 조회"]

    M --> N["자체 회원 식별"]

    N --> O["자체 JWT 발급"]

    O --> P["Access Token + Refresh Token"]

    P --> Q["자체 API 인증"]
```

이 구조에서 중요한 점은 PKCE가 자체 JWT 발급 이후에 동작하는 기술이 아니라는 것입니다.

PKCE는 외부 OAuth2 인증 과정에서 사용됩니다.

외부 인증이 성공한 뒤 자체 서비스의 JWT를 발급할 수 있습니다.

#### 2. PKCE와 자체 JWT 인증의 경계

```text
[OAuth2 인증 영역]

Authorization Request
        |
        v
code_challenge
        |
        v
Authorization Code
        |
        v
code_verifier 검증
        |
        v
외부 Access Token 발급


[자체 인증 영역]

외부 사용자 정보 조회
        |
        v
자체 회원 식별
        |
        v
Access Token 발급
        |
        v
Refresh Token 발급
        |
        v
JWTFilter 및 토큰 갱신
```

두 영역은 서로 연결되지만 보호하는 대상은 다릅니다.

PKCE는 OAuth2 Authorization Code를 보호합니다.

Access Token의 짧은 유효기간은 토큰 탈취 이후의 잠재적인 피해 기간을 제한합니다.

Refresh Token Rotation은 Refresh Token 재사용을 탐지하는 데 도움을 줍니다.

서버 측 토큰 관리는 발급된 Refresh Token의 사용을 제어합니다.

---

### 실무에서의 활용

#### 1. 모든 인증 토큰에 동일한 보안 정책을 적용하지 않는다

Access Token과 Refresh Token은 서로 다른 목적을 가집니다.

Access Token은 자주 사용되므로 짧은 유효기간과 최소 권한을 고려해야 합니다.

반면 Refresh Token은 장기간 사용될 수 있으므로 안전한 저장, 서버 측 상태 관리, Rotation 등의 정책이 중요합니다.

#### 2. localStorage 사용을 기본 정답으로 가정하지 않는다

Access Token이 짧은 유효기간을 가진다고 해서 localStorage 저장이 안전해지는 것은 아닙니다.

XSS에 의해 탈취된 토큰은 만료되기 전에 즉시 사용될 수 있습니다.

따라서 브라우저 기반 애플리케이션에서는 HttpOnly 쿠키나 BFF, 메모리 기반 토큰 관리 등 다양한 대안을 비교해야 합니다.

#### 3. HttpOnly 쿠키를 XSS의 완전한 해결책으로 보지 않는다

HttpOnly는 JavaScript가 쿠키 값을 직접 읽지 못하도록 제한합니다.

하지만 공격자가 XSS를 통해 사용자의 브라우저에서 인증된 요청을 수행하는 위험까지 모두 제거하지는 않습니다.

따라서 입력값 검증, 출력 인코딩, CSP 등 XSS 방어도 함께 필요합니다.

#### 4. Refresh Token 재발급 API에서도 CSRF를 고려한다

Refresh Token이 쿠키로 전달된다면 브라우저가 해당 쿠키를 자동으로 전송할 수 있습니다.

토큰 재발급 API가 회원 정보를 직접 수정하지 않더라도 인증 상태 변경, Refresh Token Rotation, 쿠키 갱신 등의 동작이 발생할 수 있습니다.

따라서 재발급 API도 CSRF와 Origin 검증 등 적절한 보호 정책을 고려해야 합니다.

#### 5. Refresh Token Rotation에서는 동시성을 제어한다

하나의 Refresh Token으로 동시에 여러 재발급 요청이 들어왔을 때 어떤 요청을 성공시킬지 명확하게 정의해야 합니다.

특히 기존 토큰의 사용 완료 처리와 신규 토큰 발급이 일관되게 이루어져야 합니다.

#### 6. 서버 측 토큰 상태를 저장할 때 원문 보관을 최소화한다

Refresh Token의 원문이 저장소에서 유출되면 공격자가 이를 사용할 수 있습니다.

따라서 토큰을 식별하기 위한 값과 검증용 해시를 활용하는 방식을 고려할 수 있습니다.

#### 7. 로그아웃과 즉시 강제 로그아웃을 구분한다

Refresh Token을 폐기하면 새로운 Access Token 발급을 막을 수 있습니다.

하지만 기존 Access Token은 유효기간이 끝날 때까지 사용할 수 있습니다.

따라서 즉시 인증 종료가 필요한 서비스에서는 Access Token의 상태 검증 정책도 추가로 설계해야 합니다.

#### 8. 로그인 알림과 강제 인증 종료를 연동한다

의심스러운 로그인 환경을 감지하면 이메일이나 앱 알림을 제공할 수 있습니다.

사용자가 해당 로그인을 부인하면 관련 Refresh Token을 폐기하여 추가적인 토큰 발급을 제한할 수 있습니다.

다만 정상 사용자의 로그인을 잘못 차단하지 않도록 위험 판단 정책을 신중하게 설계해야 합니다.

#### 9. PKCE를 적용했다고 해서 모든 OAuth2 보안 문제가 해결되는 것은 아니다

PKCE는 Authorization Code 탈취 및 주입 공격에 대응하는 기술입니다.

하지만 OAuth2 Client의 Redirect URI 검증, CSRF 방어, 발급자 검증, 안전한 토큰 저장 등을 대체하지는 않습니다.

따라서 PKCE는 다른 OAuth2 보안 정책과 함께 사용해야 합니다.

#### 10. PKCE와 Refresh Token Rotation을 혼동하지 않는다

두 기술은 모두 토큰과 관련되어 있지만 적용 시점과 목적이 다릅니다.

PKCE는 OAuth2 로그인 과정에서 Authorization Code를 보호합니다.

Refresh Token Rotation은 로그인 이후 Refresh Token을 갱신하고 재사용을 탐지하는 데 사용합니다.

#### 11. Spring Security의 기본 기능을 우선 활용한다

PKCE를 직접 구현할 수도 있지만 Spring Security OAuth2 Client는 관련 기능을 제공합니다.

따라서 특별한 요구사항이 없다면 `OAuth2AuthorizationRequestCustomizers.withPkce()`와 기존 OAuth2 Client 기능을 활용하는 것이 적절합니다.

#### 12. 인증 시스템 전체를 하나의 보안 경계로 설계한다

실제 인증 시스템에서는 OAuth2 로그인, JWT 발급, 토큰 저장, JWT 검증, Refresh Token Rotation, 로그아웃 등이 서로 연결됩니다.

한 부분이 안전하더라도 다른 부분에 취약점이 존재하면 전체 인증 시스템에 영향을 줄 수 있습니다.

따라서 각 기술을 독립적으로 이해하면서도 전체 인증 흐름을 함께 검증해야 합니다.

---

### 보안을 위한 JWT 인증 시스템의 발전 과정

지금까지 살펴본 내용을 전체 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["기본 JWT 인증"] --> B["Access / Refresh Token 분리"]

    B --> C["Access Token 짧은 만료 시간"]

    C --> D["Refresh Token 기반 갱신"]

    D --> E["토큰 저장소 보안"]

    E --> F["Refresh Token Rotation"]

    F --> G["서버 측 Refresh Token 상태 관리"]

    G --> H["로그아웃 및 강제 인증 종료"]

    H --> I["로그인 환경 감지 및 보안 알림"]

    J["OAuth2 로그인"] --> K["Authorization Code Flow"]

    K --> L["PKCE 적용"]

    L --> M["OAuth2 인증 보안 강화"]

    M --> N["자체 JWT 발급"]

    N --> B
```

위 구조는 기술의 실제 발표 순서나 반드시 따라야 하는 구현 순서를 의미하지 않습니다.

각 기술이 해결하려는 문제와 적용 위치를 이해하기 위한 구조입니다.

최종적으로 인증 시스템의 보안 수준은 하나의 기술만으로 결정되지 않습니다.

JWT의 만료 시간과 저장 위치, Refresh Token의 갱신 정책, 서버 측 토큰 상태 관리, OAuth2 인증 과정의 검증 정책 등이 함께 작동해야 합니다.

---

### 정리

Spring Security에서 JWT를 이용한 인증 시스템을 구현할 때 가장 중요한 보안 문제 중 하나는 토큰 탈취입니다.

JWT는 인증에 사용되는 자격 증명이므로 공격자가 유효한 토큰을 확보하면 해당 사용자의 권한으로 API 요청을 시도할 수 있습니다.

이러한 문제를 해결하기 위해 Access Token과 Refresh Token을 분리할 수 있습니다.

Access Token은 일반적인 API 인증에 사용하고 짧은 유효기간을 설정합니다.

Refresh Token은 Access Token 갱신에 사용하며 상대적으로 긴 유효기간을 가질 수 있습니다.

하지만 Refresh Token 역시 탈취될 수 있으므로 추가적인 보호가 필요합니다.

이를 위해 Refresh Token Rotation을 적용할 수 있습니다.

Rotation은 Refresh Token을 사용할 때마다 새로운 Refresh Token으로 교체하고 기존 토큰의 재사용을 제한하는 방식입니다.

또한 Refresh Token을 서버 측 저장소에서 관리하면 로그아웃이나 계정 탈취가 의심되는 상황에서 관련 토큰을 폐기할 수 있습니다.

다만 Refresh Token의 폐기만으로 이미 발급된 Access Token까지 즉시 무효화되는 것은 아니므로 추가적인 인증 제어 정책이 필요할 수 있습니다.

브라우저 기반 인증에서는 토큰 저장 위치도 중요한 설계 요소입니다.

localStorage는 JavaScript에서 접근할 수 있어 XSS에 의한 토큰 탈취 위험이 있습니다.

HttpOnly 쿠키는 JavaScript의 직접적인 쿠키 접근을 제한하지만, 브라우저가 쿠키를 자동 전송할 수 있으므로 CSRF 방어를 고려해야 합니다.

따라서 Access Token과 Refresh Token의 특성에 따라 저장 방식과 보안 정책을 결정해야 합니다.

마지막으로 OAuth2 기반 로그인에서는 PKCE를 적용할 수 있습니다.

PKCE는 Authorization Code Flow에서 Authorization Code가 탈취되더라도 공격자가 이를 Access Token으로 교환하기 어렵게 만드는 보안 기술입니다.

이때 `code_verifier`와 `code_challenge`를 사용합니다.

```text
code_verifier 생성
       |
       v
code_challenge 계산
       |
       v
Authorization Request
       |
       v
Authorization Code 발급
       |
       v
Token Request + code_verifier
       |
       v
code_challenge 검증
       |
       v
Access Token 발급
```

PKCE와 Refresh Token Rotation은 서로 다른 문제를 해결합니다.

PKCE는 OAuth2 인증 과정의 Authorization Code를 보호합니다.

Refresh Token Rotation은 로그인 이후 Refresh Token의 재사용을 탐지하는 데 도움을 줍니다.

이러한 기술들을 적절히 조합하면 단순히 JWT를 발급하고 검증하는 수준을 넘어, 토큰의 유효기간과 저장 위치, 갱신, 폐기, 재사용 탐지, OAuth2 인증 과정까지 함께 보호하는 인증 시스템을 설계할 수 있습니다.

#### 한 줄 요약

**안전한 JWT 인증 시스템을 구축하려면 Access Token과 Refresh Token을 분리하고, 안전한 저장 정책·Refresh Token Rotation·서버 측 토큰 관리를 적용해야 하며, OAuth2 로그인 과정에서는 PKCE를 통해 Authorization Code 탈취 위험까지 줄여야 합니다.**
