---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 18. 아이디어
date: '2026-12-08 00:00:02 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 18. 아이디어
[https://youtu.be/n2HQkqhOvMo?si=snu_h1NMCpYk774l](https://youtu.be/n2HQkqhOvMo?si=snu_h1NMCpYk774l)

# 스프링 OAuth2 클라이언트 JWT - 18. 아이디어
{:toc}

---

### Spring Security OAuth2 Client - 웹·앱 인증 책임 분리와 JWT 전달 방식 통합 설계

Spring Security OAuth2 Client를 이용하면 네이버, 구글, 카카오 같은 외부 인증 서비스를 통해 사용자를 인증하고, 자체 서비스에서 사용할 JWT를 발급할 수 있습니다.

지금까지 OAuth2 기반의 인증 시스템을 구현하면서 다음과 같은 기능들을 구성했습니다.

- OAuth2 Client를 이용한 소셜 로그인
- OAuth2 인증 이후 사용자 정보 조회
- 자체 회원 시스템과 소셜 계정 연결
- 로그인 성공 후 JWT 발급
- HttpOnly 쿠키를 통한 JWT 전달
- JWTFilter를 이용한 토큰 검증
- SecurityContextHolder 인증 정보 등록
- React와 Spring Boot 간 CORS 설정
- React에서 JWT 기반 API 호출
- 만료된 JWT에 의한 재로그인 충돌 해결

이러한 기능이 정상적으로 동작하더라도 실제 서비스에 적용하려면 추가적인 설계 문제가 발생합니다.

예를 들어 웹 애플리케이션에서는 Spring Boot가 OAuth2 인증 과정을 처리하고, React는 로그인 요청을 시작하는 역할만 담당하도록 구성할 수 있습니다.

하지만 동일한 서비스를 모바일 앱에서도 제공해야 한다면 어떻게 해야 할까요?

모바일 앱에서도 웹과 동일하게 Spring Boot를 통해 OAuth2 인증을 처리해야 할까요?

또 다른 문제가 있습니다.

OAuth2 로그인에서는 JWT를 쿠키로 발급했지만 일반 로그인에서는 응답 본문이나 `Authorization` 헤더를 통해 발급했다면, 이후 API 요청을 인증하는 JWTFilter는 두 가지 전달 방식을 모두 처리해야 합니다.

이처럼 인증 시스템이 복잡해지는 이유는 단순히 JWT를 생성하는 과정이 어렵기 때문이 아닙니다.

**서로 다른 클라이언트 환경과 인증 방식에서 사용자 인증을 어떻게 일관되게 처리할 것인지 결정해야 하기 때문입니다.**

이번에는 다음 세 가지 설계 문제를 중심으로 OAuth2와 JWT 인증 시스템을 살펴보겠습니다.

| 구분 | 핵심 질문 |
|---|---|
| 인증 책임 | OAuth2 인증을 프론트엔드와 백엔드 중 어디에서 처리해야 하는가? |
| JWT 전달 | OAuth2 로그인에서 쿠키와 Authorization 헤더를 어떻게 활용할 수 있는가? |
| 인증 통합 | 소셜 로그인과 일반 로그인을 하나의 JWT 인증 체계로 통합하려면 어떻게 해야 하는가? |

---

### 개념

#### 1. OAuth2 인증과 자체 JWT 인증은 서로 다른 과정이다

먼저 OAuth2 인증과 JWT 인증의 차이를 이해해야 합니다.

OAuth2 로그인에서는 사용자가 외부 인증 제공자를 통해 신원을 확인합니다.

예를 들어 네이버 로그인을 진행한다면 다음과 같은 과정이 발생합니다.

```text
사용자
   |
   v
네이버 로그인 요청
   |
   v
네이버 인증 서버
   |
   v
Authorization Code 발급
   |
   v
네이버 Access Token 발급
   |
   v
네이버 사용자 정보 조회
   |
   v
자체 회원 정보 확인
```

여기까지는 외부 인증 제공자를 이용하여 사용자를 식별하는 과정입니다.

이후 자체 서비스에서는 별도의 JWT를 발급할 수 있습니다.

```text
자체 회원 정보 확인
       |
       v
자체 JWT 생성
       |
       v
클라이언트에 전달
       |
       v
보호된 API 요청
       |
       v
JWTFilter에서 검증
```

즉, OAuth2 인증 결과를 활용해 자체 서비스의 인증 체계를 구성하는 것입니다.

여기서 중요한 점은 **네이버나 구글에서 발급한 토큰과 자체 서비스가 발급한 JWT는 서로 다른 목적을 가진다**는 것입니다.

| 구분 | OAuth2 제공자 토큰 | 자체 서비스 JWT |
|---|---|---|
| 발급 주체 | 네이버, 구글, 카카오 등 | 자체 백엔드 |
| 주요 목적 | 외부 서비스 API 접근 | 자체 서비스 인증 |
| 검증 기준 | 외부 인증 제공자의 정책 | 자체 서비스의 검증 정책 |
| 주요 사용자 | OAuth2 Client | 자체 API 서버 |
| 만료 정책 | 제공자가 결정 | 자체 서비스가 결정 |

OAuth2 제공자의 Access Token을 자체 서비스의 JWT처럼 무조건 사용해서는 안 됩니다.

특히 외부 토큰을 받아 자체 서비스의 인증에 사용하려면 발급자, 수신 대상, 서명, 만료 시간, 사용자 식별 정보 등을 적절하게 검증해야 합니다.

#### 2. Authorization Code Grant란?

OAuth2 로그인에서 일반적으로 사용하는 방식 중 하나가 Authorization Code Grant입니다.

사용자가 외부 인증 서버에서 로그인하면 인증 서버는 Authorization Code를 발급합니다.

클라이언트는 해당 코드를 이용해 Access Token을 요청합니다.

```mermaid
sequenceDiagram
    participant U as 사용자
    participant B as 브라우저
    participant S as 서비스 백엔드
    participant O as OAuth2 인증 서버

    U->>B: 소셜 로그인 클릭

    B->>S: OAuth2 로그인 시작

    S-->>B: 인증 서버로 리다이렉트

    B->>O: 인증 요청

    O-->>U: 로그인 및 동의 화면

    U->>O: 인증 완료

    O-->>B: Authorization Code 전달

    B->>S: Callback 요청

    S->>O: Authorization Code로 토큰 요청

    O-->>S: OAuth2 Access Token 반환

    S->>O: 사용자 정보 요청

    O-->>S: 사용자 정보 반환

    S->>S: 자체 회원 인증 처리
```

이 구조에서 핵심은 Authorization Code의 사용 목적입니다.

Authorization Code는 최종적으로 사용할 Access Token이 아닙니다.

Access Token을 발급받기 위한 일회성 인증 정보입니다.

따라서 Authorization Code를 어떻게 전달하고 처리할 것인지가 OAuth2 시스템의 중요한 설계 요소가 됩니다.

---

### 왜 사용하는가?

#### 1. 웹과 앱은 인증 정보를 다루는 방식이 다르다

웹과 모바일 앱은 실행 환경이 다릅니다.

웹 애플리케이션은 브라우저의 쿠키와 HTTP 요청 기능을 이용합니다.

반면 네이티브 모바일 앱은 운영체제의 인증 인터페이스, SDK, 보안 저장소 등을 활용할 수 있습니다.

예를 들어 다음과 같습니다.

| 구분 | 웹 애플리케이션 | 네이티브 모바일 앱 |
|---|---|---|
| 실행 환경 | 브라우저 | iOS, Android |
| 로그인 UI | 브라우저 리다이렉트 | 시스템 브라우저 또는 인증 SDK |
| 토큰 저장 | 쿠키, 메모리 등 | OS 보안 저장소 등 |
| 세션 처리 | 브라우저 쿠키 기반 구성 가능 | 앱 인증 상태 관리 필요 |
| OAuth2 연동 | 백엔드 중심 또는 SPA 방식 | Authorization Code + PKCE 등 |
| JWT 전달 | 쿠키 또는 Bearer Token | 주로 Bearer Token |

따라서 웹에서 적합한 인증 구조가 모바일 앱에서도 항상 최선이라고 볼 수는 없습니다.

#### 2. JWT 전달 방식이 서로 다를 수 있다

웹에서는 다음과 같이 쿠키를 이용할 수 있습니다.

```http
Cookie: Authorization=<JWT>
```

반면 모바일 앱에서는 다음과 같이 요청 헤더를 이용할 수 있습니다.

```http
Authorization: Bearer <JWT>
```

두 방식 모두 JWT를 전달하지만 사용 방법이 다릅니다.

따라서 하나의 API 서버에서 웹과 앱을 모두 지원한다면 인증 정보를 추출하는 방식을 어떻게 구성할 것인지 결정해야 합니다.

#### 3. 인증 방식이 늘어나더라도 API 인증 구조를 유지해야 한다

처음에는 네이버 로그인만 제공할 수 있습니다.

이후 구글 로그인, 카카오 로그인, 이메일 로그인 등이 추가될 수 있습니다.

```text
네이버 로그인
구글 로그인
카카오 로그인
이메일 로그인
```

이때 인증 방식마다 별도의 JWT 검증 로직을 만드는 것은 유지보수 측면에서 불리합니다.

로그인 방식이 달라도 최종적으로 자체 JWT를 발급한다면 API 인증 과정은 통합할 수 있습니다.

```text
다양한 로그인 방식
        |
        v
자체 사용자 식별
        |
        v
공통 JWT 발급
        |
        v
공통 JWT 검증
        |
        v
Spring Security 인증
```

이러한 구조를 만들기 위해서는 **로그인 방식과 API 인증 방식을 분리하여 설계해야 합니다.**

---

### 주요 특징

#### 1. 웹에서는 백엔드 중심 OAuth2 인증이 유용하다

웹 애플리케이션에서는 OAuth2 인증 과정의 주요 처리를 백엔드에서 담당하는 구조를 사용할 수 있습니다.

예를 들어 React와 Spring Boot를 사용하는 환경입니다.

```text
Frontend
http://localhost:3000

Backend
http://localhost:8080
```

사용자가 React에서 네이버 로그인 버튼을 클릭합니다.

```javascript
window.location.href =
    "http://localhost:8080/oauth2/authorization/naver";
```

그러면 Spring Boot가 OAuth2 인증 과정을 처리합니다.

```text
React
   |
   | 로그인 시작
   v
Spring Boot
   |
   | OAuth2 인증 요청
   v
Naver
   |
   | Authorization Code
   v
Spring Boot
   |
   | Access Token 요청
   v
Naver
   |
   | 사용자 정보
   v
Spring Boot
   |
   | 자체 JWT 발급
   v
React
```

이 방식에서는 React가 Authorization Code를 직접 처리할 필요가 없습니다.

또한 OAuth2 Client Secret과 같은 민감한 설정을 백엔드에서 관리할 수 있습니다.

#### 2. 백엔드 중심 방식이 항상 유일한 정답은 아니다

백엔드에서 OAuth2 인증 과정을 처리하는 것이 유용하지만, 웹에서 반드시 백엔드만 OAuth2를 처리해야 하는 것은 아닙니다.

브라우저 기반 SPA에서도 Authorization Code + PKCE를 이용한 OAuth2 인증 구조를 사용할 수 있습니다.

다만 이러한 경우 브라우저에 노출되는 토큰, XSS 위험, 토큰 갱신 정책 등을 함께 고려해야 합니다.

따라서 웹의 인증 구조를 선택할 때는 다음 요소를 비교해야 합니다.

| 기준 | 백엔드 중심 | SPA 중심 |
|---|---|---|
| Authorization Code 처리 | 백엔드 | 프론트엔드 또는 전용 인증 계층 |
| Client Secret 보관 | 백엔드 가능 | 브라우저에 안전하게 보관 불가 |
| OAuth2 토큰 관리 | 서버 중심 | 브라우저에서 관리할 수 있음 |
| 구현 복잡도 | 서버 인증 설정 필요 | 클라이언트 보안 설계 필요 |
| 대표적인 활용 | BFF, 서버 중심 웹 | 독립적인 SPA |

현재처럼 Spring Security OAuth2 Client를 활용하는 프로젝트라면 백엔드 중심 구조를 유지하는 것이 자연스럽습니다.

---

### 웹 환경에서 OAuth2 책임 분리

#### 1. 프론트엔드와 백엔드가 나누어 처리하는 방식

다음과 같은 구조를 생각해 보겠습니다.

```mermaid
flowchart TD
    A["React"] --> B["OAuth2 인증 서버"]

    B --> C["Authorization Code"]

    C --> D["React Callback"]

    D --> E["Spring Boot"]

    E --> F["OAuth2 Access Token 요청"]

    F --> G["사용자 정보 조회"]

    G --> H["자체 JWT 발급"]
```

이 구조에서는 React가 Authorization Code를 받은 뒤 백엔드로 전달합니다.

기술적으로 구현 가능한 방식입니다.

하지만 Spring Boot가 OAuth2 Client 역할을 담당하는 구조라면 불필요한 중간 단계가 생길 수 있습니다.

특히 Authorization Code는 일회성으로 사용해야 하는 값입니다.

프론트엔드와 백엔드 사이에서 코드 처리 책임이 불명확하면 다음과 같은 문제가 발생할 수 있습니다.

- 동일한 Authorization Code 중복 사용
- Callback 처리 책임 중복
- State 및 PKCE 검증 책임 혼란
- 인증 실패 처리 복잡성 증가
- 리다이렉트 URI 관리 복잡성 증가

따라서 특별한 요구사항이 없다면 Authorization Code를 백엔드 Callback으로 직접 전달받는 구성을 고려할 수 있습니다.

#### 2. 백엔드에서 처리하는 방식

Spring Security OAuth2 Client에서는 기본적으로 다음과 같은 Callback 경로를 사용합니다.

```text
/login/oauth2/code/{registrationId}
```

네이버 로그인이라면 다음과 같습니다.

```text
/login/oauth2/code/naver
```

구글 로그인이라면 다음과 같습니다.

```text
/login/oauth2/code/google
```

외부 인증 서버에 등록한 Redirect URI를 해당 백엔드 경로로 지정합니다.

이후 Spring Security가 Authorization Code를 전달받고 토큰 요청을 처리합니다.

```mermaid
flowchart TD
    A["React 로그인 버튼"] --> B["Spring Boot OAuth2 시작"]

    B --> C["OAuth2 인증 서버"]

    C --> D["Spring Boot Callback"]

    D --> E["OAuth2 Access Token 발급"]

    E --> F["외부 사용자 정보 조회"]

    F --> G["자체 회원 정보 처리"]

    G --> H["자체 JWT 발급"]

    H --> I["React로 리다이렉트"]
```

이 방식에서는 OAuth2 인증과 관련된 핵심 책임이 백엔드에 집중됩니다.

프론트엔드는 로그인 시작과 로그인 완료 후 사용자 화면 처리에 집중할 수 있습니다.

#### 3. 백엔드 중심 구조의 장점

**첫 번째는 OAuth2 인증 정보의 관리 범위를 줄일 수 있다는 점입니다.**

Authorization Code와 OAuth2 Access Token을 브라우저 JavaScript가 직접 다루지 않아도 됩니다.

**두 번째는 인증 흐름을 Spring Security에 집중시킬 수 있다는 점입니다.**

OAuth2 Client의 인증 시작, Callback, 사용자 정보 조회 등의 기능을 활용할 수 있습니다.

**세 번째는 자체 회원 인증 로직과 연결하기 쉽다는 점입니다.**

외부 사용자 정보 조회 이후 회원 DB를 조회하고 자체 JWT를 발급할 수 있습니다.

**네 번째는 인증 오류를 한곳에서 처리하기 쉽다는 점입니다.**

외부 인증 실패, 사용자 정보 조회 실패, 자체 회원 등록 실패 등을 백엔드에서 관리할 수 있습니다.

---

### 모바일 앱 환경에서 OAuth2 인증

#### 1. 웹과 다른 인증 구조가 필요한 이유

네이티브 모바일 앱에서는 웹과 동일한 쿠키 기반 인증 구조를 사용할 수도 있습니다.

하지만 앱에서 브라우저 쿠키와 인증 상태를 공유하거나 관리하는 과정은 웹과 다를 수 있습니다.

또한 앱에는 운영체제와 인증 제공자가 지원하는 로그인 기능을 활용할 수 있는 SDK가 존재합니다.

예를 들어 카카오 로그인에서는 제공되는 SDK를 통해 로그인 기능을 구현할 수 있습니다.

다만 모든 SDK가 동일한 형태로 동작하는 것은 아니므로 제공자별 공식 문서와 지원 환경을 확인해야 합니다.

#### 2. 모바일 앱의 OAuth2 인증 흐름

일반적인 네이티브 앱에서는 Authorization Code + PKCE 방식이 사용될 수 있습니다.

```mermaid
sequenceDiagram
    participant A as Mobile App
    participant B as System Browser
    participant O as OAuth2 Server
    participant S as Backend

    A->>A: PKCE 값 생성

    A->>B: OAuth2 로그인 시작

    B->>O: Authorization 요청

    O-->>B: 로그인 화면

    B->>O: 사용자 인증

    O-->>A: Authorization Code 전달

    A->>O: Code + PKCE 검증값으로 토큰 요청

    O-->>A: OAuth2 토큰 반환

    A->>S: 인증 결과 전달

    S->>S: 외부 인증 결과 검증

    S->>S: 자체 회원 인증 처리

    S-->>A: 자체 서비스 토큰 발급
```

위 다이어그램은 네이티브 앱 중심 OAuth2 구현의 한 가지 예시입니다.

실제 SDK에 따라 Authorization Code와 토큰 교환을 처리하는 방식이 다를 수 있습니다.

또한 외부 제공자의 토큰을 백엔드에 전달하는 경우에는 해당 토큰이 신뢰할 수 있는지 반드시 검증해야 합니다.

단순히 앱에서 전달한 사용자 ID를 믿고 자체 JWT를 발급해서는 안 됩니다.

#### 3. PKCE란?

PKCE는 Proof Key for Code Exchange의 약자입니다.

Authorization Code가 탈취되더라도 공격자가 해당 코드를 이용해 토큰을 발급받기 어렵도록 하는 보안 확장입니다.

기본적으로 다음 두 값을 활용합니다.

```text
code_verifier

code_challenge
```

클라이언트는 임의의 `code_verifier`를 생성합니다.

이후 해당 값으로부터 `code_challenge`를 계산하여 Authorization 요청에 포함합니다.

인증 서버는 토큰 요청 시 전달된 `code_verifier`가 최초의 `code_challenge`와 일치하는지 검증합니다.

```text
클라이언트
    |
    | code_verifier 생성
    |
    v
code_challenge 계산
    |
    v
Authorization 요청
    |
    v
Authorization Code 수신
    |
    v
code_verifier로 Token 요청
    |
    v
인증 서버 검증
```

PKCE는 특히 Client Secret을 안전하게 보관하기 어려운 공개 클라이언트에서 중요합니다.

다만 PKCE를 사용한다고 해서 모든 OAuth2 보안 문제가 해결되는 것은 아닙니다.

`state`, Redirect URI 검증, 발급자 검증, 토큰 수신 대상 검증 등도 함께 고려해야 합니다.

#### 4. 웹과 앱의 차이 정리

| 항목 | 웹 | 네이티브 앱 |
|---|---|---|
| OAuth2 시작 | 브라우저 리다이렉트 | SDK 또는 시스템 브라우저 |
| 권장 인증 흐름 | 백엔드 중심 또는 안전하게 설계한 PKCE | Authorization Code + PKCE |
| Client Secret | 백엔드에서 보관 가능 | 앱에 비밀로 보관하기 어려움 |
| 자체 JWT 전달 | 쿠키 또는 Bearer Token | 주로 Bearer Token |
| 토큰 저장 | HttpOnly 쿠키 등 | Keychain, Keystore 등 |
| 백엔드 역할 | OAuth2 인증 및 자체 회원 처리 | 외부 인증 결과 검증 및 자체 회원 처리 |

결국 중요한 것은 웹과 앱을 무조건 동일한 방식으로 구현하는 것이 아닙니다.

**각 실행 환경에 맞는 인증 방식을 사용하되, 백엔드의 최종 사용자 인증 및 권한 관리 정책을 일관되게 유지하는 것입니다.**

---

### OAuth2 로그인에서 JWT는 반드시 쿠키로 발급해야 하는가?

이제 두 번째 설계 문제를 살펴보겠습니다.

OAuth2 로그인에 성공한 이후 자체 JWT를 발급할 때 반드시 쿠키를 사용해야 하는지에 관한 문제입니다.

결론부터 정리하면 다음과 같습니다.

**JWT는 쿠키로만 발급할 수 있는 것이 아닙니다.**

다만 브라우저의 페이지 이동과 리다이렉트를 통해 로그인하는 구조에서는 쿠키가 JWT 전달 수단으로 유용합니다.

이를 이해하려면 브라우저의 요청 방식과 HTTP 응답 헤더의 관계를 알아야 합니다.

#### 1. 브라우저 페이지 이동과 Fetch API의 차이

React에서 다음 코드를 실행했다고 가정하겠습니다.

```javascript
window.location.href =
    "http://localhost:8080/oauth2/authorization/naver";
```

이 코드는 브라우저의 페이지 이동을 발생시킵니다.

이후 Spring Security는 외부 인증 서버로 리다이렉트하고, 인증이 완료되면 React 페이지로 돌아옵니다.

```text
React
   |
   | window.location.href
   v
Spring Boot
   |
   | Redirect
   v
Naver
   |
   | Callback
   v
Spring Boot
   |
   | Redirect
   v
React
```

이 과정에서 Spring Boot가 로그인 성공 응답에 다음 헤더를 포함했다고 가정하겠습니다.

```http
HTTP/1.1 302 Found
Authorization: Bearer <JWT>
Location: http://localhost:3000/
```

브라우저는 응답을 처리하고 지정된 주소로 이동합니다.

하지만 React JavaScript는 이러한 페이지 이동 과정에서 발생한 중간 응답의 `Authorization` 헤더를 일반적인 Fetch API 응답처럼 직접 읽을 수 없습니다.

따라서 다음과 같은 코드는 사용할 수 없습니다.

```javascript
const response = window.location.href;

const token = response.headers.get("Authorization");
```

`window.location.href`는 HTTP 응답 객체를 반환하지 않기 때문입니다.

#### 2. 쿠키는 왜 사용할 수 있는가?

이번에는 로그인 성공 응답에 `Set-Cookie`를 포함하겠습니다.

```http
HTTP/1.1 302 Found
Set-Cookie: Authorization=<JWT>; HttpOnly; Path=/
Location: http://localhost:3000/
```

브라우저는 리다이렉트를 처리하는 과정에서 쿠키 저장 정책에 따라 `Set-Cookie`를 처리할 수 있습니다.

이후 백엔드에 API 요청을 보낼 때 해당 쿠키를 포함할 수 있습니다.

```http
GET /api/users/me HTTP/1.1
Host: localhost:8080
Cookie: Authorization=<JWT>
```

즉, 쿠키는 JavaScript가 로그인 성공 응답의 헤더를 직접 읽지 않아도 브라우저가 저장하고 사용할 수 있는 전달 수단입니다.

#### 3. 쿠키와 Authorization 헤더 비교

| 구분 | Cookie | Authorization Header |
|---|---|---|
| 전달 형식 | `Cookie: Authorization=...` | `Authorization: Bearer ...` |
| 브라우저 자동 전송 | 쿠키 정책에 따라 가능 | 애플리케이션이 직접 설정 |
| JavaScript 접근 | HttpOnly 설정 시 직접 접근 불가 | 토큰을 JS가 보유한다면 접근 가능 |
| OAuth2 리다이렉트 연결 | 사용하기 편리 | 중간 리다이렉트 응답의 헤더를 직접 읽기 어려움 |
| CSRF 고려 | 자동 전송되는 쿠키이므로 중요 | 토큰을 명시적으로 헤더에 첨부한다면 상대적으로 위험 감소 |
| XSS 고려 | HttpOnly로 토큰 읽기 제한 가능 | JS 저장 방식에 따라 토큰 탈취 위험 |

여기서 중요한 점은 쿠키와 헤더가 서로 배타적인 기술이 아니라는 것입니다.

둘 다 HTTP에서 정보를 전달하는 방식입니다.

다만 클라이언트가 정보를 저장하고 요청에 첨부하는 방식이 다릅니다.

---

### 예제: OAuth2 로그인 이후 JWT를 헤더 방식으로 사용하는 아이디어

OAuth2 로그인 성공 시 JWT를 쿠키로 발급한 이후, 별도의 API 요청을 통해 Bearer Token으로 전환하는 방식도 구성할 수 있습니다.

전체 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant R as React
    participant B as Browser
    participant S as Spring Boot
    participant J as JWTFilter

    R->>B: 소셜 로그인 시작

    B->>S: OAuth2 로그인 요청

    S->>S: OAuth2 인증 완료

    S->>S: 자체 JWT 생성

    S-->>B: Set-Cookie + Redirect

    B->>B: 쿠키 저장

    B->>R: 로그인 완료 페이지 표시

    R->>S: JWT 교환 API 요청

    Note over R,S: credentials 포함

    S->>J: 쿠키 JWT 검증

    J-->>S: 인증 정보

    S-->>R: Access Token 응답

    R->>R: Access Token 관리

    R->>S: Authorization Bearer Token 요청
```

이 구조에서는 JWT를 두 단계로 전달합니다.

첫 번째는 OAuth2 로그인 성공 시 쿠키를 이용합니다.

두 번째는 React에서 별도의 API를 호출하여 JWT를 응답 본문이나 헤더로 전달받습니다.

이후 React는 Bearer Token 방식으로 보호된 API를 호출할 수 있습니다.

#### 1. OAuth2 로그인 성공 시 쿠키 발급

앞서 구현한 `CustomSuccessHandler`에서 JWT를 생성합니다.

```java
String jwt = jwtUtil.createJwt(
        username,
        role,
        Duration.ofMinutes(30).toMillis()
);
```

이후 쿠키로 전달합니다.

```java
ResponseCookie cookie = ResponseCookie
        .from("Authorization", jwt)
        .httpOnly(true)
        .secure(true)
        .sameSite("Lax")
        .path("/")
        .maxAge(Duration.ofMinutes(30))
        .build();

response.addHeader(
        HttpHeaders.SET_COOKIE,
        cookie.toString()
);
```

마지막으로 프론트엔드의 로그인 완료 페이지로 이동합니다.

```java
response.sendRedirect(
        "https://www.example.com/auth/callback"
);
```

위 예제는 HTTPS를 사용하는 운영 환경을 가정합니다.

HTTP 기반 로컬 개발 환경에서는 Secure 쿠키의 동작 조건을 별도로 확인해야 합니다.

#### 2. React에서 후속 API 요청

로그인이 완료되면 React에서 다음과 같이 요청할 수 있습니다.

```javascript
const response = await fetch(
    "https://api.example.com/api/auth/token-exchange",
    {
        method: "POST",
        credentials: "include"
    }
);
```

이 요청에는 브라우저의 쿠키 정책에 따라 앞서 발급한 JWT가 포함될 수 있습니다.

```http
POST /api/auth/token-exchange HTTP/1.1
Cookie: Authorization=<JWT>
```

백엔드는 해당 JWT를 검증한 뒤 토큰을 별도의 응답으로 반환하는 구조를 구현할 수 있습니다.

#### 3. 이 방식에서 주의해야 하는 점

이 방식에는 중요한 보안 문제가 있습니다.

원래 JWT를 `HttpOnly` 쿠키에 저장한 이유는 JavaScript가 인증 토큰을 직접 읽지 못하도록 하기 위해서입니다.

그런데 별도의 API를 통해 동일한 JWT를 JavaScript에 전달한다면 결과적으로 HttpOnly의 보호 효과를 약화시킬 수 있습니다.

특히 다음과 같이 저장한다면,

```javascript
localStorage.setItem(
    "accessToken",
    token
);
```

해당 Origin에서 실행되는 JavaScript는 토큰에 접근할 수 있습니다.

XSS 취약점이 발생하면 공격자가 토큰을 탈취할 위험이 있습니다.

따라서 **쿠키에서 JWT를 꺼내 Bearer Token으로 변환하는 구조는 기술적으로 가능하지만, 반드시 더 안전한 구조라고 볼 수는 없습니다.**

또한 `token-exchange` 엔드포인트는 민감한 토큰을 반환하므로 CSRF, Origin 검증, 토큰 재사용, 로그 기록, 응답 캐시 등에 대한 별도의 보안 설계가 필요합니다.

---

### 개선된 설계: JWT를 JavaScript에 노출하지 않는 방식

웹 애플리케이션에서는 굳이 쿠키의 JWT를 JavaScript로 다시 가져오지 않아도 됩니다.

기존의 HttpOnly 쿠키 기반 인증을 그대로 유지할 수 있기 때문입니다.

#### 1. 쿠키 기반 인증 구조

```mermaid
flowchart TD
    A["OAuth2 로그인 성공"] --> B["Spring Boot JWT 발급"]

    B --> C["HttpOnly 쿠키 저장"]

    C --> D["React API 요청"]

    D --> E["브라우저 쿠키 자동 전송"]

    E --> F["JWTFilter"]

    F --> G["JWT 검증"]

    G --> H["SecurityContext 등록"]

    H --> I["Controller"]
```

React에서는 다음과 같이 API를 호출합니다.

```javascript
const response = await fetch(
    "https://api.example.com/api/users/me",
    {
        method: "GET",
        credentials: "include"
    }
);

if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
}

const user = await response.json();

console.log(user);
```

이 구조에서는 React가 JWT의 원문을 직접 알 필요가 없습니다.

브라우저가 쿠키를 관리하고, 백엔드가 JWT를 검증합니다.

#### 2. 실제 서비스에서의 장점

이 방식은 다음과 같은 장점이 있습니다.

첫째, JWT를 JavaScript에 노출하지 않아도 됩니다.

둘째, 로그인 이후 별도의 토큰 교환 API를 구현하지 않아도 됩니다.

셋째, 프론트엔드가 토큰을 직접 저장하거나 Authorization 헤더에 첨부하는 로직을 줄일 수 있습니다.

넷째, JWT 발급과 검증을 백엔드 중심으로 관리할 수 있습니다.

다만 쿠키 기반 인증에서는 CSRF 공격 가능성을 반드시 고려해야 합니다.

또한 서로 다른 Origin에서 API를 호출한다면 CORS와 Credentials 설정이 필요합니다.

---

### 개선된 설계: Bearer Token이 필요한 경우

모바일 앱과 API 클라이언트를 함께 지원한다면 Bearer Token 방식이 필요한 경우도 있습니다.

이때는 다음과 같은 정책을 고려할 수 있습니다.

```text
웹
  |
  +-- HttpOnly Cookie 기반 인증

모바일 앱
  |
  +-- Authorization Bearer Token 인증
```

웹과 앱의 토큰 전달 방식은 다르지만, 최종적인 JWT 검증 로직은 공유할 수 있습니다.

또 다른 대안은 웹에서 Access Token을 메모리에 보관하고, Refresh Token을 HttpOnly 쿠키로 관리하는 방식입니다.

```text
Access Token
    |
    +-- JavaScript 메모리
    |
    +-- 짧은 만료 시간


Refresh Token
    |
    +-- HttpOnly Cookie
    |
    +-- 서버 측 Rotation 및 폐기 관리
```

다만 이 방식 역시 Access Token이 JavaScript에 노출될 수 있다는 사실은 변하지 않습니다.

따라서 XSS 방어와 CSP 등의 보안 정책을 함께 적용해야 합니다.

---

### 소셜 로그인과 일반 로그인 통합

세 번째 설계 문제는 서로 다른 로그인 방식을 하나의 인증 시스템으로 통합하는 것입니다.

예를 들어 다음 로그인 방식을 모두 제공한다고 가정하겠습니다.

```text
네이버 로그인

구글 로그인

카카오 로그인

이메일 / 비밀번호 로그인
```

각 로그인 방식은 사용자를 인증하는 과정이 다릅니다.

소셜 로그인에서는 외부 OAuth2 인증 서버를 사용합니다.

반면 이메일 로그인에서는 자체 회원 DB에 저장된 사용자 인증 정보를 검증합니다.

하지만 로그인에 성공한 이후에는 동일한 API 인증 구조를 사용할 수 있습니다.

#### 1. 로그인 방식과 API 인증을 분리한다

전체 구조를 다음과 같이 구성할 수 있습니다.

```mermaid
flowchart TD
    A["로그인 요청"] --> B{"로그인 방식"}

    B -->|소셜 로그인| C["OAuth2 인증"]

    B -->|일반 로그인| D["아이디 / 비밀번호 인증"]

    C --> E["자체 사용자 식별"]

    D --> E

    E --> F["공통 JWT 발급"]

    F --> G["클라이언트에 JWT 전달"]

    G --> H["보호된 API 요청"]

    H --> I["공통 JWTFilter"]

    I --> J["Authentication 생성"]

    J --> K["SecurityContextHolder 등록"]

    K --> L["Controller"]
```

이 구조에서 로그인 방식마다 다른 부분은 사용자 신원을 확인하는 과정입니다.

반면 자체 JWT의 생성과 검증은 공통화할 수 있습니다.

#### 2. 로그인 유형별 비교

| 구분 | 소셜 로그인 | 일반 로그인 |
|---|---|---|
| 사용자 인증 | OAuth2 제공자 | 자체 인증 시스템 |
| 사용자 정보 | OAuth2 사용자 정보 | 자체 회원 DB |
| 대표 구현 | CustomOAuth2UserService | UserDetailsService 등 |
| 자체 JWT 발급 | 가능 | 가능 |
| JWT 검증 | 공통화 가능 | 공통화 가능 |
| API 인가 | Spring Security | Spring Security |

로그인 방식이 다르다는 이유로 API 인증까지 별도로 구현할 필요는 없습니다.

---

### 공통 JWT 발급 구조

#### 1. JWT 발급 책임 분리

OAuth2 로그인 성공 핸들러와 일반 로그인 처리 코드에서 각각 JWT를 생성하도록 구현할 수 있습니다.

하지만 다음과 같은 중복이 발생할 수 있습니다.

```text
OAuth2SuccessHandler
       |
       +-- JWT 생성 로직


LoginController
       |
       +-- JWT 생성 로직
```

이러한 구조에서는 JWT의 만료 시간이나 클레임이 변경되었을 때 두 곳을 수정해야 할 수 있습니다.

따라서 JWT 발급을 담당하는 별도의 클래스를 두는 것이 좋습니다.

#### 2. TokenIssuer 구현

```java
package com.example.oauth2.jwt;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.time.Duration;

@Service
@RequiredArgsConstructor
public class TokenIssuer {

    private static final Duration ACCESS_TOKEN_TTL =
            Duration.ofMinutes(30);

    private final JWTUtil jwtUtil;

    public String issue(
            String username,
            String role
    ) {

        return jwtUtil.createJwt(
                username,
                role,
                ACCESS_TOKEN_TTL.toMillis()
        );
    }
}
```

이 클래스는 자체 JWT를 발급하는 책임을 담당합니다.

여기서 `JWTUtil`은 앞서 구현한 다음 메서드를 제공한다고 가정합니다.

```java
createJwt(
    String username,
    String role,
    Long expiredMs
)
```

이렇게 구성하면 OAuth2 로그인과 일반 로그인이 동일한 JWT 생성 정책을 사용할 수 있습니다.

#### 3. OAuth2 로그인에서 사용

OAuth2 로그인 성공 핸들러에서는 사용자 식별자와 권한을 조회한 뒤 `TokenIssuer`를 사용합니다.

```java
String jwt = tokenIssuer.issue(
        username,
        role
);
```

이후 웹 환경에 맞게 쿠키로 전달할 수 있습니다.

#### 4. 일반 로그인에서 사용

일반 로그인에서도 사용자 인증이 성공했다면 동일한 서비스를 호출합니다.

```java
String jwt = tokenIssuer.issue(
        username,
        role
);
```

이후 클라이언트 종류와 서비스 정책에 따라 쿠키 또는 응답 본문으로 전달할 수 있습니다.

여기서 중요한 것은 JWT 발급 로직을 공통화하더라도 **토큰 전달 방식을 반드시 동일하게 만들 필요는 없다**는 점입니다.

---

### JWTFilter를 하나로 통합하는 방법

JWT 발급을 공통화했다면 JWT 검증도 통합할 수 있습니다.

하지만 웹과 앱에서 JWT 전달 방식이 다르다면 한 가지 문제가 있습니다.

웹에서는 쿠키를 사용합니다.

```http
Cookie: Authorization=<JWT>
```

모바일 앱에서는 Authorization 헤더를 사용합니다.

```http
Authorization: Bearer <JWT>
```

두 요청에서 JWT가 저장되는 위치가 다릅니다.

따라서 JWT를 추출하는 부분을 어떻게 처리할지 결정해야 합니다.

#### 1. 방법 A: 모든 클라이언트의 전달 방식을 통일

첫 번째 방법은 모든 클라이언트가 동일한 방식으로 JWT를 전달하도록 구성하는 것입니다.

예를 들어 다음과 같습니다.

```text
웹
  |
  +-- Authorization Header


모바일 앱
  |
  +-- Authorization Header
```

이 방식에서는 JWTFilter가 Authorization 헤더만 검사하면 됩니다.

```java
String authorization =
        request.getHeader("Authorization");
```

구조가 단순해지는 장점이 있습니다.

하지만 웹에서 쿠키 기반 인증을 사용하던 경우에는 추가적인 설계가 필요할 수 있습니다.

앞서 살펴본 토큰 교환 방식이 하나의 접근 방법이지만, JavaScript에 토큰을 노출하는 문제를 고려해야 합니다.

#### 2. 방법 B: 전달 방식은 다르게 유지하고 검증 로직만 통합

두 번째 방법은 JWT를 추출하는 방식을 분리하는 것입니다.

```text
HTTP Request
       |
       v
JWT Token Resolver
       |
       +-- Authorization Header
       |
       +-- Cookie
       |
       v
JWT 문자열 추출
       |
       v
공통 JWT 검증
       |
       v
Authentication 생성
```

이렇게 구성하면 웹과 앱이 서로 다른 방식으로 토큰을 전달하더라도 동일한 JWT 검증 로직을 사용할 수 있습니다.

실무에서는 이 방식도 충분히 고려할 수 있습니다.

특히 기존 웹 서비스가 HttpOnly 쿠키 기반 인증을 사용하고 있다면, 단순히 JWTFilter를 하나로 만들기 위해 모든 클라이언트의 전달 방식을 변경할 필요는 없습니다.

---

### 예제: JWT Token Resolver 구현

이번에는 Cookie와 Authorization 헤더에서 JWT를 추출하는 기능을 별도 클래스로 분리하겠습니다.

#### 1. JwtTokenResolver 인터페이스

```java
package com.example.oauth2.jwt;

import jakarta.servlet.http.HttpServletRequest;

public interface JwtTokenResolver {

    String resolve(
            HttpServletRequest request
    );
}
```

이 인터페이스는 HTTP 요청에서 JWT를 추출하는 책임을 정의합니다.

#### 2. BearerTokenResolver

먼저 Authorization 헤더에서 JWT를 추출하는 구현입니다.

```java
package com.example.oauth2.jwt;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.HttpHeaders;

import org.springframework.stereotype.Component;

@Component
public class BearerTokenResolver
        implements JwtTokenResolver {

    private static final String PREFIX = "Bearer ";

    @Override
    public String resolve(
            HttpServletRequest request
    ) {

        String authorization =
                request.getHeader(
                        HttpHeaders.AUTHORIZATION
                );

        if (authorization == null
                || !authorization.startsWith(PREFIX)) {

            return null;
        }

        String token =
                authorization.substring(
                        PREFIX.length()
                ).trim();

        return token.isBlank() ? null : token;
    }
}
```

이 클래스는 다음 요청을 처리할 수 있습니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...
```

JWT 검증은 수행하지 않습니다.

오직 JWT 문자열을 추출하는 역할만 담당합니다.

#### 3. CookieTokenResolver

다음으로 쿠키에서 JWT를 추출합니다.

```java
package com.example.oauth2.jwt;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;

import org.springframework.stereotype.Component;

@Component
public class CookieTokenResolver
        implements JwtTokenResolver {

    private static final String COOKIE_NAME =
            "Authorization";

    @Override
    public String resolve(
            HttpServletRequest request
    ) {

        Cookie[] cookies = request.getCookies();

        if (cookies == null) {
            return null;
        }

        for (Cookie cookie : cookies) {

            if (COOKIE_NAME.equals(
                    cookie.getName()
            )) {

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

이 클래스는 다음 요청을 처리할 수 있습니다.

```http
GET /api/users/me HTTP/1.1
Cookie: Authorization=eyJhbGciOiJIUzI1NiJ9...
```

#### 4. CompositeTokenResolver

이제 두 가지 방식 중 하나를 사용하도록 결합하겠습니다.

```java
package com.example.oauth2.jwt;

import jakarta.servlet.http.HttpServletRequest;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class CompositeTokenResolver
        implements JwtTokenResolver {

    private final BearerTokenResolver bearerTokenResolver;

    private final CookieTokenResolver cookieTokenResolver;

    @Override
    public String resolve(
            HttpServletRequest request
    ) {

        // 1. Authorization 헤더 우선
        String bearerToken =
                bearerTokenResolver.resolve(request);

        if (bearerToken != null) {
            return bearerToken;
        }

        // 2. 헤더가 없으면 쿠키 확인
        return cookieTokenResolver.resolve(request);
    }
}
```

이 구현에서는 Authorization 헤더를 우선적으로 검사합니다.

헤더에 유효한 형태의 Bearer Token이 없다면 쿠키를 검사합니다.

다만 운영 환경에서는 **헤더와 쿠키에 서로 다른 JWT가 동시에 존재할 때의 처리 정책**도 정해야 합니다.

예를 들어 두 방식에서 모두 JWT가 발견되면 요청을 거부하거나, API 경로별로 허용되는 전달 수단을 하나로 제한할 수 있습니다.

단순히 어느 토큰이 우선인지 명확하지 않은 상태로 운영하는 것은 피해야 합니다.

---

### JWTFilter에서 공통 Resolver 사용

이제 기존 JWTFilter에서 토큰 추출 책임을 제거하겠습니다.

```java
package com.example.oauth2.jwt;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@RequiredArgsConstructor
public class JWTFilter extends OncePerRequestFilter {

    private final JWTUtil jwtUtil;

    private final JwtTokenResolver tokenResolver;

    @Override
    protected boolean shouldNotFilter(
            HttpServletRequest request
    ) {

        String path = request.getServletPath();

        return path.equals("/login")
                || path.startsWith("/oauth2/authorization/")
                || path.startsWith("/login/oauth2/code/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        // 1. 요청에서 JWT 추출
        String token =
                tokenResolver.resolve(request);

        // 2. JWT가 없으면 다음 필터로 전달
        if (token == null) {

            filterChain.doFilter(request, response);
            return;
        }

        // 3. JWT 검증 및 Authentication 등록
        // 기존 JWTFilter의 검증 로직 사용

        filterChain.doFilter(request, response);
    }
}
```

위 코드는 토큰 추출 책임을 분리한 핵심 구조를 보여주는 예제입니다.

실제 사용 시에는 앞서 구현한 JWT 서명·만료 검증, `Authentication` 생성, `SecurityContextHolder` 등록 및 예외 처리 로직을 3번 위치에 그대로 연결해야 합니다.

이렇게 구성하면 JWTFilter의 주요 책임은 다음과 같이 정리됩니다.

```text
JWTFilter
    |
    v
TokenResolver
    |
    v
JWT 검증
    |
    v
Authentication 생성
    |
    v
SecurityContextHolder 등록
```

JWTFilter는 토큰이 쿠키에 있었는지, Authorization 헤더에 있었는지 직접 판단할 필요가 줄어듭니다.

각 클래스가 담당하는 책임이 명확해지는 것입니다.

---

### 구조

#### 1. 웹과 앱을 모두 지원하는 인증 시스템

```mermaid
flowchart TD
    A["웹 사용자"] --> B["React"]

    C["모바일 사용자"] --> D["Mobile App"]

    B --> E["OAuth2 로그인"]

    D --> F["앱 SDK / OAuth2 PKCE"]

    E --> G["자체 회원 인증"]

    F --> G

    H["일반 로그인"] --> G

    G --> I["TokenIssuer"]

    I --> J["JWT 발급"]

    J --> K{"클라이언트 종류"}

    K -->|웹| L["HttpOnly Cookie"]

    K -->|모바일 앱| M["Bearer Token"]

    L --> N["API 요청"]

    M --> N

    N --> O["TokenResolver"]

    O --> P["공통 JWTFilter"]

    P --> Q["SecurityContextHolder"]

    Q --> R["Controller"]
```

이 구조에서는 로그인 방식과 토큰 전달 방식이 달라도 최종 JWT 검증은 공통화할 수 있습니다.

#### 2. 인증 시스템의 책임 분리

| 구성요소 | 책임 |
|---|---|
| OAuth2 Client | 외부 인증 제공자와 인증 처리 |
| 일반 로그인 서비스 | 아이디·비밀번호 검증 |
| UserService | 자체 회원 식별 및 상태 관리 |
| TokenIssuer | 자체 JWT 생성 |
| TokenResolver | HTTP 요청에서 JWT 추출 |
| JWTUtil | JWT 서명 및 클레임 검증 |
| JWTFilter | JWT 검증 결과를 Spring Security 인증으로 연결 |
| SecurityContextHolder | 현재 인증 정보 보관 |
| AuthorizationFilter | 요청에 필요한 권한 확인 |

이처럼 역할을 분리하면 인증 방식이 추가되더라도 기존 인증 시스템의 변경 범위를 줄일 수 있습니다.

---

### 실무에서의 활용

#### 1. 로그인 방식과 API 인증 방식을 분리한다

소셜 로그인과 일반 로그인은 사용자를 인증하는 방법이 다릅니다.

하지만 API 서버가 사용자에게 필요한 정보를 제공하는 과정에서는 로그인 방식 자체가 중요하지 않을 수 있습니다.

API 서버에는 다음 두 가지 정보가 더 중요합니다.

- 현재 사용자가 누구인가?
- 해당 사용자가 요청한 리소스에 접근할 권한이 있는가?

따라서 로그인 방식별 인증 처리를 완료한 뒤 공통 JWT를 발급하도록 구성할 수 있습니다.

이렇게 하면 API 서버는 최초 로그인 방식에 종속되지 않고 인증 정보를 처리할 수 있습니다.

#### 2. 웹에서는 BFF 구조를 고려한다

BFF는 Backend For Frontend의 약자입니다.

프론트엔드를 위한 전용 백엔드 계층을 두어 인증과 API 호출을 관리하는 구조입니다.

예를 들어 다음과 같습니다.

```text
React
   |
   | HttpOnly Cookie
   v
BFF
   |
   | 내부 인증 및 API 호출
   v
Backend Services
```

이 방식에서는 브라우저가 외부 OAuth2 토큰이나 내부 서비스 Access Token을 직접 다루지 않아도 됩니다.

BFF가 인증 상태와 필요한 토큰을 관리할 수 있습니다.

특히 여러 백엔드 서비스가 존재하거나 브라우저에 토큰을 노출하지 않으려는 요구사항이 있다면 고려할 수 있는 구조입니다.

다만 BFF가 추가되면 서버 리소스 사용량과 운영 복잡성이 증가할 수 있습니다.

#### 3. 모바일 앱에서는 토큰 저장소를 신중하게 선택한다

모바일 앱에서 자체 JWT를 발급받았다면 토큰을 안전하게 보관해야 합니다.

단순한 일반 설정 파일이나 평문 저장소에 저장하는 것은 피하는 것이 좋습니다.

대표적으로 다음과 같은 운영체제 기능을 활용할 수 있습니다.

| 환경 | 대표적인 보안 저장 기능 |
|---|---|
| iOS | Keychain |
| Android | Android Keystore 기반 암호화 저장 구조 |

특히 Refresh Token처럼 유효기간이 길거나 재발급 권한을 가진 토큰은 더욱 신중하게 관리해야 합니다.

또한 앱에서 토큰을 로그에 출력하거나 분석 도구에 전송하지 않도록 해야 합니다.

#### 4. OAuth2 제공자 토큰과 자체 JWT를 구분한다

외부 인증 제공자의 Access Token을 자체 API 인증에 그대로 사용하면 토큰 검증 경계가 불분명해질 수 있습니다.

예를 들어 구글 Access Token은 구글 API 접근을 위해 발급된 토큰입니다.

이를 자체 API 서버에서 검증 없이 받아들이면 다른 서비스나 다른 클라이언트에 발급된 토큰이 잘못 사용될 수 있습니다.

따라서 자체 API 인증에 외부 토큰을 활용하려면 발급자와 대상, 서명, 토큰 종류 등을 검증해야 합니다.

실무에서는 외부 인증 결과를 확인한 뒤 자체 회원 식별자로 변환하고, 별도의 자체 JWT를 발급하는 구조가 관리하기 편리할 수 있습니다.

#### 5. JWT 클레임을 표준화한다

소셜 로그인과 일반 로그인에서 서로 다른 형태의 JWT를 발급하면 공통 JWTFilter 구현이 복잡해집니다.

예를 들어 다음과 같은 상황입니다.

```json
{
    "username": "naver_12345",
    "role": "ROLE_USER"
}
```

```json
{
    "userId": 12345,
    "authority": "USER"
}
```

두 JWT는 의미가 비슷하지만 필드 이름이 다릅니다.

따라서 JWTFilter에서 로그인 유형에 따라 다른 클레임을 읽어야 할 수 있습니다.

이를 방지하려면 JWT 형식을 표준화하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```json
{
    "sub": "user-12345",
    "role": "ROLE_USER",
    "iss": "https://auth.example.com",
    "aud": "example-api",
    "token_type": "access",
    "iat": 1735689600,
    "exp": 1735691400
}
```

여기서 중요한 필드는 다음과 같습니다.

| 클레임 | 역할 |
|---|---|
| sub | 자체 사용자 식별자 |
| role | 사용자 권한 |
| iss | 토큰 발급자 |
| aud | 토큰 사용 대상 |
| token_type | Access Token 등 토큰 종류 |
| iat | 발급 시각 |
| exp | 만료 시각 |

이러한 표준화는 로그인 방식이 늘어날 때 JWT 검증 로직의 복잡성을 줄이는 데 도움이 됩니다.

#### 6. 소셜 계정 식별자와 자체 사용자 ID를 구분한다

소셜 로그인에서는 제공자별 사용자 식별자가 전달될 수 있습니다.

예를 들어 다음과 같습니다.

```text
naver_12345

google_67890

kakao_24680
```

하지만 하나의 사용자가 네이버와 구글을 모두 연결할 수도 있습니다.

따라서 자체 서비스에서는 별도의 사용자 ID를 관리하는 것이 좋습니다.

```text
User
  |
  +-- userId: 10001
  |
  +-- Naver Account
  |
  +-- Google Account
```

이 경우 JWT의 `sub`에는 자체 사용자 ID를 사용할 수 있습니다.

```json
{
    "sub": "10001",
    "role": "ROLE_USER"
}
```

이렇게 구성하면 사용자가 로그인한 제공자가 달라도 동일한 자체 회원으로 식별할 수 있습니다.

다만 계정 연결 과정에서는 기존 계정 소유권을 안전하게 확인해야 합니다.

#### 7. Refresh Token과 Access Token을 구분한다

실제 서비스에서는 Access Token 하나만으로 인증을 운영하지 않고 Refresh Token을 함께 사용할 수 있습니다.

```text
Access Token
    |
    +-- 짧은 만료 시간
    |
    +-- API 인증


Refresh Token
    |
    +-- 상대적으로 긴 만료 시간
    |
    +-- Access Token 재발급
```

두 토큰은 목적이 다릅니다.

따라서 JWT를 발급할 때 토큰의 종류를 구분할 수 있어야 합니다.

예를 들어 다음과 같은 클레임을 사용할 수 있습니다.

```json
{
    "sub": "10001",
    "token_type": "access"
}
```

Refresh Token에는 다음과 같이 설정할 수 있습니다.

```json
{
    "sub": "10001",
    "token_type": "refresh"
}
```

JWTFilter에서는 Access Token만 API 인증에 사용하도록 검증할 수 있습니다.

Refresh Token을 일반 API 인증에 사용할 수 없도록 구분해야 합니다.

#### 8. Refresh Token Rotation을 고려한다

Refresh Token을 이용해 새로운 Access Token을 발급할 때 Refresh Token도 함께 교체하는 방식을 Rotation이라고 합니다.

```text
Refresh Token A
       |
       | 재발급 요청
       v
Access Token B
       |
       v
Refresh Token B 발급
       |
       v
Refresh Token A 폐기
```

이렇게 하면 기존 Refresh Token이 재사용되는 상황을 감지하거나 제한하는 정책을 구성할 수 있습니다.

다만 단순히 새 Refresh Token을 발급하는 것만으로 Rotation이 완성되는 것은 아닙니다.

기존 토큰의 폐기 상태, 재사용 탐지, 동시 재발급 요청 등을 함께 설계해야 합니다.

#### 9. 로그아웃 정책을 로그인 방식과 분리한다

사용자가 네이버 로그인을 통해 자체 서비스에 로그인했다고 가정하겠습니다.

이때 자체 서비스에서 로그아웃하는 것과 네이버 계정 자체에서 로그아웃하는 것은 서로 다른 동작입니다.

```text
자체 서비스 로그아웃
       |
       +-- 자체 JWT 사용 종료
       |
       +-- Refresh Token 폐기
       |
       +-- 인증 쿠키 삭제
```

외부 인증 제공자의 계정 로그아웃이나 계정 연결 해제는 별도의 정책이 필요할 수 있습니다.

따라서 로그아웃 기능을 구현할 때도 외부 OAuth2 인증 상태와 자체 서비스 인증 상태를 구분해야 합니다.

#### 10. JWT 전달 방식은 API 경계에서 명확하게 정의한다

하나의 API 서버가 쿠키와 Authorization 헤더를 모두 지원할 수 있습니다.

하지만 모든 API에서 두 방식을 무조건 허용하는 것이 최선은 아닙니다.

예를 들어 다음과 같이 구분할 수 있습니다.

```text
/web-api/**
    |
    +-- Cookie 인증


/mobile-api/**
    |
    +-- Bearer Token 인증
```

이 구조에서는 클라이언트별 인증 정책을 명확히 분리할 수 있습니다.

반면 단일 API 경로를 공유해야 한다면 공통 TokenResolver를 사용할 수 있습니다.

어떤 구조를 선택하든 토큰 전달 방식에 대한 정책이 명확해야 합니다.

#### 11. 쿠키 인증과 Bearer 인증의 보안 정책을 구분한다

쿠키 기반 인증은 브라우저가 인증 정보를 자동으로 첨부할 수 있기 때문에 CSRF 공격을 고려해야 합니다.

반면 JavaScript가 Bearer Token을 직접 첨부하는 방식은 토큰을 어디에 저장하고 어떻게 보호하는지가 중요합니다.

| 구분 | 주요 보안 고려사항 |
|---|---|
| HttpOnly Cookie | CSRF, SameSite, Secure, CORS |
| Bearer Token | XSS, 토큰 저장소, 유출 방지 |
| Refresh Token | 재사용 방지, Rotation, 강제 폐기 |
| OAuth2 Authorization Code | PKCE, State, Redirect URI 검증 |

따라서 JWT라는 동일한 기술을 사용하더라도 전달 방식에 따라 보안 전략이 달라집니다.

#### 12. 인증 책임을 명확하게 나누되 코드 중복은 최소화한다

웹과 앱의 OAuth2 로그인 흐름이 다를 수 있습니다.

하지만 다음과 같은 기능은 공통화할 수 있습니다.

```text
외부 사용자 정보 검증
        |
        v
자체 회원 식별
        |
        v
회원 상태 확인
        |
        v
권한 조회
        |
        v
JWT 발급
```

로그인 방식별 차이는 인증 제공자와 통신하는 영역에 집중시키고, 자체 회원 처리와 JWT 발급 정책은 공통 서비스에서 관리하는 것이 좋습니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```text
WebOAuth2LoginService
          |
          v
CommonUserAuthenticationService
          |
          v
TokenIssuer
```

```text
MobileOAuth2LoginService
          |
          v
CommonUserAuthenticationService
          |
          v
TokenIssuer
```

```text
PasswordLoginService
          |
          v
CommonUserAuthenticationService
          |
          v
TokenIssuer
```

이러한 구조는 인증 방식이 늘어날 때 중복 코드를 줄이는 데 도움이 됩니다.

---

### 인증 아키텍처 선택 기준

지금까지 살펴본 내용을 기반으로 서비스 유형별 인증 구조를 비교해 보겠습니다.

| 서비스 유형 | OAuth2 처리 | JWT 전달 | 권장 고려사항 |
|---|---|---|---|
| React + Spring Boot 웹 | 백엔드 중심 | HttpOnly Cookie | CSRF, CORS, SameSite |
| SPA 중심 웹 | Authorization Code + PKCE | 메모리 또는 BFF | XSS, 토큰 저장 정책 |
| iOS/Android 앱 | SDK 또는 Authorization Code + PKCE | Bearer Token | 시스템 브라우저, 보안 저장소 |
| 웹 + 모바일 통합 | 플랫폼별 인증 흐름 | Cookie + Bearer | 공통 JWT 발급·검증 |
| 소셜 + 일반 로그인 | 인증 방식별 처리 | 클라이언트 정책에 따라 결정 | 자체 사용자 ID, 공통 TokenIssuer |

여기서 가장 중요한 기준은 다음과 같습니다.

**사용자의 로그인 방식과 클라이언트 환경이 다르더라도, 자체 서비스의 인증 정책은 최대한 일관되게 유지해야 합니다.**

이를 위해서는 다음 요소를 명확하게 구분해야 합니다.

```text
Authentication Method
        |
        | 사용자를 어떻게 인증했는가?
        v
User Identity
        |
        | 자체 서비스에서 누구인가?
        v
Token Issuance
        |
        | 어떤 토큰을 발급할 것인가?
        v
Token Transport
        |
        | 클라이언트에 어떻게 전달할 것인가?
        v
Token Validation
        |
        | 토큰을 어떻게 검증할 것인가?
        v
Authorization
        |
        | 무엇을 할 수 있는가?
```

이러한 책임 분리는 인증 시스템의 변경 범위를 줄이고, 다양한 클라이언트를 지원할 수 있도록 합니다.

---

### 정리

Spring Security OAuth2 Client와 JWT를 함께 사용하는 인증 시스템에서는 단순히 소셜 로그인에 성공하고 토큰을 발급하는 것뿐 아니라 전체 인증 구조를 어떻게 설계할 것인지 결정해야 합니다.

이번에는 세 가지 핵심 문제를 살펴봤습니다.

첫 번째는 **웹과 모바일 앱에서 OAuth2 인증 책임을 어떻게 나눌 것인지**입니다.

웹에서는 Spring Security OAuth2 Client를 이용하여 백엔드가 Authorization Code 처리와 토큰 요청, 사용자 정보 조회를 담당하도록 구성할 수 있습니다.

이 방식은 OAuth2 인증 관련 정보를 서버에서 관리하고 자체 회원 시스템과 연결하기 쉽다는 장점이 있습니다.

반면 네이티브 모바일 앱에서는 SDK와 Authorization Code + PKCE 등을 활용하는 방식이 적합할 수 있습니다.

따라서 웹과 앱의 인증 흐름이 반드시 동일할 필요는 없습니다.

두 번째는 **OAuth2 로그인에서 JWT를 쿠키로만 사용해야 하는지**에 관한 문제였습니다.

JWT는 쿠키뿐 아니라 Authorization 헤더로도 전달할 수 있습니다.

다만 OAuth2 로그인 과정이 브라우저의 페이지 이동과 리다이렉트로 이루어진다면, React JavaScript가 중간 응답의 Authorization 헤더를 직접 읽기 어렵습니다.

따라서 쿠키를 이용하여 JWT를 전달할 수 있습니다.

이후 별도 API를 통해 토큰을 Bearer 방식으로 전환하는 구조도 구현할 수 있지만, JWT를 JavaScript에 노출하는 데 따른 보안 위험을 고려해야 합니다.

웹 애플리케이션에서는 HttpOnly 쿠키 기반 인증을 그대로 유지하거나 BFF 구조를 사용하는 방법도 있습니다.

세 번째는 **소셜 로그인과 일반 로그인을 어떻게 통합할 것인지**였습니다.

소셜 로그인은 외부 OAuth2 제공자를 이용해 사용자를 인증합니다.

일반 로그인은 자체 회원 인증 시스템을 이용합니다.

하지만 두 로그인 방식 모두 인증에 성공한 이후에는 자체 JWT를 발급할 수 있습니다.

따라서 다음과 같은 구조로 통합할 수 있습니다.

```mermaid
flowchart TD
    A["OAuth2 로그인"] --> D["자체 회원 인증"]

    B["일반 로그인"] --> D

    C["모바일 앱 로그인"] --> D

    D --> E["공통 TokenIssuer"]

    E --> F["자체 JWT 발급"]

    F --> G{"클라이언트"}

    G -->|웹| H["Cookie"]

    G -->|모바일 앱| I["Bearer Token"]

    H --> J["TokenResolver"]

    I --> J

    J --> K["공통 JWT 검증"]

    K --> L["Authentication"]

    L --> M["SecurityContextHolder"]

    M --> N["Spring Security 인가"]
```

이 구조의 핵심은 로그인 방식과 JWT 전달 방식을 API 인증 로직에서 분리하는 것입니다.

`TokenIssuer`는 JWT를 발급합니다.

`TokenResolver`는 클라이언트가 전달한 JWT를 추출합니다.

`JWTUtil`은 JWT를 검증합니다.

`JWTFilter`는 검증된 사용자 정보를 Spring Security의 인증 객체로 변환합니다.

이렇게 책임을 분리하면 소셜 로그인, 일반 로그인, 모바일 앱 인증 등 다양한 요구사항을 하나의 인증 시스템에서 처리할 수 있습니다.

또한 새로운 인증 제공자가 추가되더라도 JWT 발급과 검증 로직을 불필요하게 중복 구현하지 않아도 됩니다.

최종적으로 인증 시스템을 설계할 때는 다음 원칙을 기억하는 것이 중요합니다.

**로그인 방식은 다양하게 지원하되, 자체 사용자 식별과 토큰 발급·검증·인가 정책은 일관되게 관리해야 합니다.**

#### 한 줄 요약

**Spring Security OAuth2 + JWT 인증 시스템에서는 웹과 앱의 OAuth2 처리 방식 및 토큰 전달 방식은 환경에 맞게 선택하고, 자체 사용자 식별·JWT 발급·검증 로직을 공통화하여 소셜 로그인과 일반 로그인을 하나의 인증 체계로 통합할 수 있습니다.**
