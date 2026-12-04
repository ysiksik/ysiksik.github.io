---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 16. 리액트에서 요청
date: '2026-12-04 00:00:02 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 16. 리액트에서 요청
[https://youtu.be/OddaHR7oIWE?si=7tljgS-JB5l25xzk](https://youtu.be/OddaHR7oIWE?si=7tljgS-JB5l25xzk)

# 스프링 OAuth2 클라이언트 JWT - 16. 리액트에서 요청
{:toc}

---

### Spring Security OAuth2 Client - React 연동 및 JWT 인증 통합 테스트

Spring Security OAuth2 Client와 JWT를 활용하면 네이버, 구글 같은 외부 인증 서비스를 통해 사용자를 인증하고, 자체 서비스의 인증 체계를 구축할 수 있습니다.

앞서 OAuth2 로그인과 JWT 기반 인증 시스템을 구성하기 위해 여러 기능을 구현했습니다.

먼저 OAuth2 Client를 설정하여 네이버와 구글 로그인을 지원했습니다. 이후 OAuth2 인증 결과를 자체 회원 시스템과 연결하고, 로그인 성공 시 JWT를 발급하도록 구현했습니다.

또한 JWT를 `HttpOnly` 쿠키에 저장하고, `JWTFilter`를 통해 요청마다 토큰을 검증하도록 구성했습니다.

마지막으로 프론트엔드와 백엔드가 서로 다른 Origin에서 실행되는 환경을 위해 CORS 설정도 추가했습니다.

이제 중요한 작업이 남았습니다.

**각각 구현한 기능이 실제 브라우저 환경에서도 정상적으로 연결되는지 확인하는 것입니다.**

백엔드에서 JWT 생성과 검증 기능을 각각 테스트했다고 해서 전체 인증 흐름이 정상적으로 동작한다고 보장할 수는 없습니다.

예를 들어 다음과 같은 문제가 발생할 수 있습니다.

- OAuth2 로그인은 성공하지만 JWT 쿠키가 저장되지 않는 문제
- JWT 쿠키는 저장되지만 API 요청에 포함되지 않는 문제
- 정상적인 JWT를 전달했지만 Spring Security에서 인증된 사용자로 인식하지 못하는 문제
- 백엔드는 정상적으로 응답했지만 CORS 정책 때문에 프론트엔드에서 응답을 읽지 못하는 문제
- API가 문자열을 반환하는데 프론트엔드에서 JSON으로 파싱하여 오류가 발생하는 문제

이러한 문제를 확인하려면 실제 프론트엔드에서 로그인 요청을 보내고, 인증이 필요한 API를 호출하는 통합 테스트가 필요합니다.

이번에는 React를 이용해 간단한 테스트 페이지를 만들고, 네이버 OAuth2 로그인부터 JWT 기반 API 호출까지 전체 과정을 검증하겠습니다.

---

### 개념

#### 1. OAuth2 + JWT 통합 테스트란?

OAuth2 + JWT 통합 테스트는 외부 인증 서비스, Spring Security, JWT 인증 필터, 브라우저 쿠키, 프론트엔드 API 요청이 정상적으로 연결되는지 확인하는 과정입니다.

지금까지 구현한 기능을 하나의 흐름으로 나타내면 다음과 같습니다.

```mermaid
flowchart TD
    A["React Frontend"] --> B["네이버 로그인 요청"]

    B --> C["Spring Security OAuth2 Client"]

    C --> D["Naver OAuth2 인증 서버"]

    D --> E["OAuth2 인증 성공"]

    E --> F["CustomOAuth2UserService"]

    F --> G["자체 회원 정보 조회 및 처리"]

    G --> H["CustomSuccessHandler"]

    H --> I["JWTUtil"]

    I --> J["JWT 발급"]

    J --> K["HttpOnly 쿠키 저장"]

    K --> L["React로 리다이렉트"]

    L --> M["인증이 필요한 API 요청"]

    M --> N["JWTFilter"]

    N --> O["JWT 검증"]

    O --> P["SecurityContextHolder 인증 등록"]

    P --> Q["Controller 실행"]

    Q --> R["React에 데이터 반환"]
```

이 구조에서는 프론트엔드와 백엔드가 서로 다른 역할을 담당합니다.

프론트엔드는 사용자에게 로그인 화면을 제공하고, 소셜 로그인 요청을 시작합니다.

백엔드는 OAuth2 인증 처리와 회원 정보 관리, JWT 발급 및 검증을 담당합니다.

사용자는 React에서 로그인 버튼을 클릭하지만 실제 OAuth2 인증 처리는 Spring Security가 수행합니다.

로그인이 완료되면 백엔드가 자체 JWT를 발급하고, 브라우저에 쿠키로 전달합니다.

이후 React에서는 해당 쿠키를 이용하여 보호된 API를 호출할 수 있습니다.

#### 2. 프론트엔드와 백엔드의 책임 분리

OAuth2 로그인은 여러 방식으로 구현할 수 있습니다.

그중 이번 구조는 OAuth2 인증 처리를 백엔드에서 담당하는 방식입니다.

| 구분 | React | Spring Boot |
|---|---|---|
| 로그인 버튼 제공 | 담당 | - |
| OAuth2 로그인 시작 | 요청 시작 | 요청 처리 |
| 네이버 인증 페이지 연결 | 브라우저 이동 | 인증 요청 생성 |
| Authorization Code 처리 | - | 담당 |
| 네이버 Access Token 요청 | - | 담당 |
| 네이버 사용자 정보 조회 | - | 담당 |
| 자체 회원 정보 관리 | - | 담당 |
| JWT 발급 | - | 담당 |
| JWT 쿠키 저장 | 브라우저에서 처리 | Set-Cookie 응답 |
| 보호된 API 호출 | 담당 | 요청 처리 |
| JWT 검증 | - | 담당 |
| API 응답 표시 | 담당 | 데이터 반환 |

이러한 구조에서는 프론트엔드가 네이버의 Authorization Code나 Access Token을 직접 처리할 필요가 없습니다.

네이버 OAuth2 인증과 관련된 주요 처리는 Spring Security가 담당합니다.

프론트엔드는 로그인 시작 주소로 사용자를 이동시키면 됩니다.

---

### 왜 사용하는가?

#### 1. 실제 브라우저에서 OAuth2 인증 흐름을 검증하기 위해

백엔드의 OAuth2 로그인 엔드포인트를 직접 브라우저에서 호출하면 네이버 로그인 화면으로 이동하는지 확인할 수 있습니다.

하지만 이 방법만으로는 React와 Spring Boot가 정상적으로 연결되는지 검증하기 어렵습니다.

실제 서비스에서는 프론트엔드의 로그인 버튼을 통해 인증을 시작합니다.

따라서 다음 과정을 확인해야 합니다.

```text
React 로그인 버튼 클릭
        |
        v
Spring Boot 로그인 엔드포인트 이동
        |
        v
네이버 로그인 화면
        |
        v
OAuth2 인증
        |
        v
Spring Boot Callback
        |
        v
JWT 발급
        |
        v
React 화면으로 복귀
```

이 과정을 검증하면 프론트엔드와 백엔드 사이의 로그인 연결이 정상적으로 구성되었는지 확인할 수 있습니다.

#### 2. JWT 쿠키가 실제로 저장되는지 확인하기 위해

로그인 성공 핸들러에서 다음 코드를 실행했다고 가정하겠습니다.

```java
response.addHeader(
        HttpHeaders.SET_COOKIE,
        cookie.toString()
);
```

서버 입장에서는 쿠키를 설정하는 응답을 반환한 것입니다.

하지만 브라우저가 해당 쿠키를 반드시 저장한다는 의미는 아닙니다.

브라우저는 다음과 같은 조건을 확인합니다.

| 쿠키 설정 | 확인 사항 |
|---|---|
| Domain | 요청 대상 호스트와 일치하는가 |
| Path | 쿠키를 사용할 수 있는 경로인가 |
| Secure | 보안 연결 요구사항을 충족하는가 |
| SameSite | 요청의 사이트 관계에서 전송이 허용되는가 |
| Max-Age | 쿠키가 만료되지 않았는가 |

따라서 실제 브라우저의 쿠키 저장소에서 JWT가 정상적으로 저장되었는지 확인해야 합니다.

#### 3. JWT 기반 API 인증을 검증하기 위해

JWT가 정상적으로 발급되었다고 해서 이후 API 요청이 반드시 성공하는 것은 아닙니다.

API 요청에서는 다음 과정이 필요합니다.

```text
React API 요청
       |
       v
JWT 쿠키 전달
       |
       v
JWTFilter 실행
       |
       v
JWT 서명 및 만료 검증
       |
       v
Authentication 생성
       |
       v
SecurityContextHolder 등록
       |
       v
Spring Security 인가
       |
       v
Controller 실행
```

이 과정 중 하나라도 잘못 구현되어 있다면 인증이 필요한 API에 접근하지 못할 수 있습니다.

따라서 실제 React에서 API를 호출해 응답을 확인하는 과정이 중요합니다.

---

### 주요 특징

#### 1. 로그인 요청은 브라우저 이동 방식으로 처리한다

React에서 네이버 로그인을 시작할 때는 다음 주소를 이용할 수 있습니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

이 주소는 Spring Security OAuth2 Client의 기본 인증 시작 엔드포인트 형식입니다.

`naver`는 OAuth2 Client 설정에 등록한 `registrationId`입니다.

React에서는 다음과 같이 브라우저를 이동시킬 수 있습니다.

```javascript
window.location.href =
    "http://localhost:8080/oauth2/authorization/naver";
```

이 코드는 새로운 HTTP 요청을 보내는 동시에 브라우저의 현재 페이지를 변경합니다.

Spring Security는 OAuth2 인증 요청을 생성하고 네이버 인증 서버로 리다이렉트합니다.

#### 2. API 요청은 Fetch API로 처리한다

로그인이 완료된 이후에는 React에서 API를 호출해야 합니다.

이때는 `fetch()`를 사용할 수 있습니다.

```javascript
const response = await fetch(
    "http://localhost:8080/my",
    {
        method: "GET",
        credentials: "include"
    }
);
```

여기서 중요한 설정은 다음과 같습니다.

```javascript
credentials: "include"
```

프론트엔드와 백엔드가 서로 다른 Origin을 사용하는 경우에도 브라우저가 쿠키 등의 자격 증명을 요청에 포함하도록 지정합니다.

다만 쿠키의 실제 전송 여부는 `SameSite`, `Secure`, `Domain`, `Path` 등의 정책에도 영향을 받습니다.

#### 3. HttpOnly 쿠키는 JavaScript에서 직접 읽을 수 없다

앞서 JWT를 `HttpOnly` 쿠키로 발급하도록 구현했습니다.

예를 들어 다음과 같습니다.

```http
Set-Cookie: Authorization=<JWT>; HttpOnly; Path=/
```

이 경우 브라우저 JavaScript에서 다음과 같이 JWT를 직접 읽을 수 없습니다.

```javascript
document.cookie
```

`HttpOnly` 쿠키는 `document.cookie`의 반환 결과에서 제외됩니다.

하지만 브라우저는 쿠키 정책에 따라 해당 쿠키를 HTTP 요청에 포함할 수 있습니다.

즉, **React가 JWT 문자열을 직접 읽지 않더라도 JWT 기반 API 인증을 사용할 수 있습니다.**

---

### 예제

#### 1. 테스트 환경 구성

이번 예제에서는 다음 환경을 사용하겠습니다.

| 구분 | 기술 | 주소 |
|---|---|---|
| Frontend | React | http://localhost:3000 |
| Backend | Spring Boot | http://localhost:8080 |
| 인증 | Spring Security OAuth2 Client | `/oauth2/authorization/naver` |
| 인증 토큰 | JWT | Authorization 쿠키 |
| API 인증 | JWTFilter | JWT 검증 |
| 테스트 API | Spring MVC | `/my` |

Spring Boot에는 이전에 구현한 OAuth2 설정과 JWT 발급 및 검증 기능이 준비되어 있다고 가정하겠습니다.

이번에는 React에서 다음 두 가지 기능을 구현합니다.

**첫 번째 기능은 네이버 로그인입니다.**

사용자가 버튼을 클릭하면 Spring Security의 네이버 OAuth2 로그인 엔드포인트로 이동합니다.

**두 번째 기능은 인증된 API 호출입니다.**

로그인 후 발급받은 JWT를 쿠키로 전달하여 `/my` API를 호출합니다.

---

### React 프로젝트 생성

#### 1. 프로젝트 생성

React 프로젝트가 없다면 Vite를 이용하여 생성할 수 있습니다.

```bash
npm create vite@latest oauth2-react-client -- --template react
```

프로젝트를 생성한 뒤 해당 디렉터리로 이동합니다.

```bash
cd oauth2-react-client
```

의존성을 설치합니다.

```bash
npm install
```

이번 예제에서는 프론트엔드를 `3000` 포트에서 실행하겠습니다.

```bash
npm run dev -- --host localhost --port 3000
```

실행이 완료되면 다음 주소로 접근할 수 있습니다.

```text
http://localhost:3000
```

Vite는 기본적으로 5173 포트를 사용하지만, 이번에는 앞서 구성한 Spring Boot의 CORS 설정과 맞추기 위해 3000 포트를 명시했습니다.

#### 2. 프로젝트 구조

```text
oauth2-react-client/
│
├── public/
│
├── src/
│   ├── App.jsx
│   ├── App.css
│   └── main.jsx
│
├── .env
│
├── index.html
│
├── package.json
│
└── vite.config.js
```

이번에 주로 사용할 파일은 다음과 같습니다.

```text
src/App.jsx
```

해당 파일에 로그인 버튼과 API 호출 버튼을 구현하겠습니다.

---

### React에서 네이버 로그인 구현

#### 1. 네이버 로그인 시작 주소

Spring Security OAuth2 Client에서는 기본적으로 다음 형식의 엔드포인트를 사용합니다.

```text
/oauth2/authorization/{registrationId}
```

네이버의 `registrationId`가 `naver`라면 다음과 같습니다.

```text
/oauth2/authorization/naver
```

따라서 백엔드 서버 주소까지 포함하면 다음과 같습니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

이 주소로 브라우저가 이동하면 Spring Security가 OAuth2 인증 흐름을 시작합니다.

#### 2. window.location.href

React에서 다음과 같은 함수를 구현할 수 있습니다.

```javascript
const handleNaverLogin = () => {

    window.location.href =
        "http://localhost:8080/oauth2/authorization/naver";
};
```

사용자가 로그인 버튼을 클릭하면 이 함수가 실행됩니다.

```jsx
<button onClick={handleNaverLogin}>
    네이버 로그인
</button>
```

여기서 중요한 점은 `fetch()`가 아니라 `window.location.href`를 사용했다는 것입니다.

OAuth2 로그인은 브라우저가 외부 인증 서버로 이동하는 과정을 포함합니다.

따라서 일반적인 API 요청과 달리 브라우저의 최상위 페이지 이동 방식으로 시작하는 것이 자연스럽습니다.

#### 3. fetch()로 로그인 페이지를 요청하지 않는 이유

다음과 같은 코드를 생각해 보겠습니다.

```javascript
fetch(
    "http://localhost:8080/oauth2/authorization/naver"
);
```

이 코드는 브라우저의 주소를 변경하지 않습니다.

대신 JavaScript가 HTTP 요청을 보내고 응답을 처리하려고 합니다.

하지만 OAuth2 로그인 과정에서는 다음과 같은 리다이렉트가 발생합니다.

```text
React
  |
  v
Spring Boot
  |
  | 302 Redirect
  v
Naver Login
```

`fetch()`를 사용하면 JavaScript의 네트워크 요청이 리다이렉트를 따라가려고 하며, 외부 인증 서버의 CORS 정책 등의 제한을 받을 수 있습니다.

또한 정상적으로 요청이 완료되더라도 사용자가 로그인 화면으로 이동하는 동작을 기대하기 어렵습니다.

따라서 사용자가 직접 로그인 과정을 진행해야 하는 경우에는 다음과 같은 방식이 적절합니다.

```javascript
window.location.assign(
    "http://localhost:8080/oauth2/authorization/naver"
);
```

또는 HTML 링크를 사용할 수 있습니다.

```jsx
<a href="http://localhost:8080/oauth2/authorization/naver">
    네이버 로그인
</a>
```

두 방식 모두 브라우저의 페이지 이동을 발생시킵니다.

---

### Spring Security OAuth2 로그인 처리

#### 1. 로그인 시작

사용자가 React에서 네이버 로그인 버튼을 클릭합니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

Spring Security는 해당 요청을 처리하여 네이버 인증 서버로 이동시킵니다.

이때 OAuth2 인증 요청에 필요한 정보를 생성합니다.

대표적으로 다음 정보가 포함될 수 있습니다.

```text
client_id

redirect_uri

response_type

state

scope
```

각 항목은 OAuth2 인증 요청을 구성하는 데 사용됩니다.

#### 2. 네이버 인증 완료

사용자가 네이버 로그인을 완료하면 네이버 인증 서버는 미리 등록된 Callback 주소로 브라우저를 이동시킵니다.

```text
http://localhost:8080/login/oauth2/code/naver
```

Callback 요청에는 일반적으로 Authorization Code와 State 값이 포함됩니다.

```http
GET /login/oauth2/code/naver?code=...&state=... HTTP/1.1
Host: localhost:8080
```

Spring Security는 해당 요청을 처리합니다.

이후 백엔드는 Authorization Code를 이용해 네이버의 Access Token을 발급받고, 사용자 정보를 조회할 수 있습니다.

#### 3. 자체 회원 정보 처리

앞서 구현한 `CustomOAuth2UserService`에서는 네이버에서 조회한 사용자 정보를 자체 서비스의 사용자 정보로 변환합니다.

개념적으로 다음과 같은 과정입니다.

```text
네이버 사용자 정보
        |
        v
NaverResponse
        |
        v
CustomOAuth2UserService
        |
        v
회원 DB 조회
        |
        +-- 기존 회원: 정보 조회
        |
        +-- 신규 회원: 회원 등록
        |
        v
UserDTO
        |
        v
CustomOAuth2User
```

이 과정을 통해 Spring Security에서 사용할 인증 사용자 객체를 생성할 수 있습니다.

#### 4. 로그인 성공 후 JWT 발급

OAuth2 인증이 성공하면 앞서 구현한 `CustomSuccessHandler`가 실행됩니다.

이 핸들러에서는 자체 JWT를 발급합니다.

```java
String token = jwtUtil.createJwt(
        username,
        role,
        accessTokenExpirationMillis
);
```

이후 JWT를 쿠키에 저장하도록 응답합니다.

```http
Set-Cookie: Authorization=<JWT>; HttpOnly; Path=/
```

마지막으로 React 페이지로 리다이렉트합니다.

```java
response.sendRedirect(
        "http://localhost:3000/"
);
```

이렇게 하면 브라우저는 OAuth2 인증을 완료한 뒤 다시 React 화면으로 이동합니다.

---

### JWT 쿠키 저장 확인

#### 1. 브라우저 개발자 도구 사용

OAuth2 로그인이 정상적으로 완료되었다면 브라우저에 JWT 쿠키가 저장되었는지 확인할 수 있습니다.

Chrome이나 Chromium 기반 브라우저에서는 개발자 도구를 사용할 수 있습니다.

```text
F12
  |
  v
Application
  |
  v
Storage
  |
  v
Cookies
```

쿠키 목록에서 다음 이름의 쿠키를 확인합니다.

```text
Authorization
```

JWT가 정상적으로 저장되었다면 값이 표시됩니다.

예를 들어 다음과 같은 형태입니다.

```text
eyJhbGciOiJIUzI1NiJ9.eyJ1c2VybmFtZSI6Ii4uLiJ9.signature
```

실제 JWT는 Header, Payload, Signature로 구성되며 각 부분이 마침표로 구분됩니다.

#### 2. 쿠키 속성 확인

JWT 쿠키를 확인할 때는 값뿐 아니라 속성도 함께 살펴보는 것이 좋습니다.

| 항목 | 확인 내용 |
|---|---|
| Name | Authorization |
| Value | JWT 문자열 |
| Domain | 요청 대상 호스트 |
| Path | 일반적으로 `/` |
| HttpOnly | 활성화 여부 |
| Secure | 실행 환경에 맞게 설정되었는지 |
| SameSite | 요청 환경에 적합한 정책인지 |
| Expires/Max-Age | JWT 만료 정책과 일치하는지 |

특히 `HttpOnly`가 활성화되어 있는지 확인하는 것이 중요합니다.

이 속성이 활성화되어 있다면 JavaScript가 JWT 쿠키의 값을 직접 읽을 수 없습니다.

#### 3. document.cookie와 개발자 도구의 차이

다음 코드를 실행해 보겠습니다.

```javascript
console.log(document.cookie);
```

`Authorization` 쿠키에 `HttpOnly` 속성이 설정되어 있다면 이 쿠키는 출력되지 않습니다.

하지만 브라우저 개발자 도구의 Application 탭에서는 해당 쿠키를 확인할 수 있습니다.

이 둘은 서로 다른 동작입니다.

```text
JavaScript
document.cookie
      |
      v
HttpOnly 쿠키 접근 불가
```

```text
Browser DevTools
Application → Cookies
      |
      v
저장된 쿠키 정보 확인 가능
```

따라서 개발자 도구에서 JWT가 보인다고 해서 HttpOnly 설정이 무효화된 것은 아닙니다.

---

### React에서 인증된 API 요청 구현

#### 1. API 요청 기능

OAuth2 로그인을 통해 JWT를 발급받았다면 이제 인증이 필요한 API를 호출해 보겠습니다.

이번에는 다음 API를 사용하겠습니다.

```http
GET http://localhost:8080/my
```

이 API는 Spring Security에서 인증된 사용자만 접근할 수 있도록 설정하겠습니다.

React에서는 버튼을 클릭하면 해당 API를 호출하도록 구현합니다.

#### 2. fetch()를 이용한 GET 요청

```javascript
const handleGetData = async () => {

    const response = await fetch(
        "http://localhost:8080/my",
        {
            method: "GET",
            credentials: "include"
        }
    );

    const data = await response.text();

    alert(data);
};
```

이 코드는 다음 작업을 수행합니다.

첫 번째로 `/my` API에 GET 요청을 보냅니다.

두 번째로 응답 본문을 문자열로 읽습니다.

세 번째로 응답 데이터를 Alert 창에 표시합니다.

여기서 가장 중요한 부분은 다음과 같습니다.

```javascript
credentials: "include"
```

브라우저가 쿠키 정책을 충족하는 인증 쿠키를 요청에 포함하도록 지정합니다.

#### 3. credentials 옵션의 차이

Fetch API의 `credentials` 옵션에는 다음 값이 있습니다.

| 옵션 | 의미 |
|---|---|
| omit | 자격 증명을 포함하지 않음 |
| same-origin | 동일 Origin 요청에 자격 증명 포함 |
| include | 교차 Origin 요청에도 자격 증명 포함 |

기본값은 일반적으로 `same-origin`입니다.

하지만 이번 프로젝트에서는 프론트엔드와 백엔드의 포트가 다릅니다.

```text
Frontend
http://localhost:3000
```

```text
Backend
http://localhost:8080
```

포트가 다르므로 서로 다른 Origin입니다.

따라서 다음처럼 설정하는 것이 필요합니다.

```javascript
credentials: "include"
```

이 설정은 쿠키를 JavaScript에서 직접 읽어 요청 헤더에 넣는 방식이 아닙니다.

브라우저가 쿠키 정책에 따라 자동으로 쿠키를 전송하도록 요청하는 방식입니다.

#### 4. 실제 HTTP 요청

브라우저가 JWT 쿠키를 포함하여 요청한다면 다음과 같은 형태가 됩니다.

```http
GET /my HTTP/1.1
Host: localhost:8080
Origin: http://localhost:3000
Cookie: Authorization=<JWT>
```

백엔드의 JWTFilter는 `Authorization` 쿠키를 조회합니다.

```java
Cookie[] cookies = request.getCookies();
```

이후 JWT를 검증하고 인증 객체를 등록합니다.

```java
SecurityContext context =
        SecurityContextHolder.createEmptyContext();

context.setAuthentication(authentication);

SecurityContextHolder.setContext(context);
```

이 과정을 통해 Spring Security는 해당 요청을 인증된 사용자의 요청으로 처리할 수 있습니다.

---

### Spring Boot에서 테스트 API 구현

#### 1. MyController

인증된 사용자가 접근할 수 있는 API를 만들어 보겠습니다.

이번에는 복잡한 비즈니스 로직 없이 문자열을 반환하는 API를 사용합니다.

```java
package com.example.oauth2.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MyController {

    @GetMapping("/my")
    public String my() {

        return "my route";
    }
}
```

이 코드는 `/my` 경로로 GET 요청이 들어오면 문자열을 반환합니다.

```text
my route
```

반환 문자열은 테스트를 위한 예시이며, 원하는 값으로 변경할 수 있습니다.

#### 2. 인증이 필요한 API로 설정

Spring Security에서 다음과 같이 인가 정책을 설정할 수 있습니다.

```java
.authorizeHttpRequests(auth -> auth

    .requestMatchers(
            "/",
            "/error"
    ).permitAll()

    .anyRequest().authenticated()
)
```

위 설정에서는 명시적으로 허용한 경로를 제외하고 인증된 사용자만 접근할 수 있습니다.

따라서 `/my` 역시 인증이 필요한 경로입니다.

요청에 유효한 인증 정보가 없다면 Spring Security의 인증 정책에 따라 접근이 거부되거나 로그인 페이지로 리다이렉트될 수 있습니다.

반면 유효한 JWT가 전달되고 JWTFilter에서 인증 객체를 등록하면 `/my`에 접근할 수 있습니다.

---

### SecurityConfig 연결

앞서 구현한 OAuth2 로그인, JWTFilter, CORS 설정을 연결하면 다음과 같은 구조가 됩니다.

이 예제는 Spring Boot 3.x와 Spring Security 6.x 스타일의 설정을 기준으로 작성했습니다.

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

            // 접근 권한 설정
            .authorizeHttpRequests(auth -> auth

                .requestMatchers(
                        "/",
                        "/error"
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

        // JWT 검증 필터
        http.addFilterBefore(
                new JWTFilter(jwtUtil),
                UsernamePasswordAuthenticationFilter.class
        );

        return http.build();
    }
}
```

여기서는 이전에 구현한 다음 클래스들을 그대로 사용합니다.

```text
CustomOAuth2UserService

CustomSuccessHandler

JWTUtil

JWTFilter
```

CORS 설정 역시 앞서 구현한 `CorsConfigurationSource`를 사용합니다.

이 설정은 전체 연동을 이해하기 위한 구성입니다. OAuth2 로그인에서 사용하는 세션과 JWT 기반 API 인증을 완전히 분리한 것은 아니므로, JWT 자체만으로 인증이 이루어지는지 검증하려면 별도의 테스트가 필요합니다.

또한 기존에 구현한 CSRF 설정을 무조건 제거하거나 비활성화해서는 안 됩니다. 특히 쿠키 기반 인증으로 상태를 변경하는 API를 제공할 때는 CSRF 방어를 함께 고려해야 합니다.

---

### React App.jsx 전체 코드

이제 두 개의 버튼을 사용하는 React 페이지를 구현하겠습니다.

첫 번째 버튼은 네이버 로그인을 시작합니다.

두 번째 버튼은 인증이 필요한 `/my` API를 호출합니다.

#### 1. 환경 변수 설정

백엔드 주소를 코드에 직접 작성하는 대신 환경 변수로 관리하겠습니다.

프로젝트 루트의 `.env` 파일에 다음 내용을 작성합니다.

```properties
VITE_API_BASE_URL=http://localhost:8080
```

Vite에서는 프론트엔드 코드에서 접근할 환경 변수에 `VITE_` 접두사를 사용합니다.

단, 이러한 환경 변수의 값은 브라우저에 노출될 수 있으므로 비밀키나 OAuth2 Client Secret 등을 저장해서는 안 됩니다.

#### 2. App.jsx

```jsx
import { useState } from "react";

import "./App.css";

const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL;

function App() {

    const [message, setMessage] = useState("");

    const [error, setError] = useState("");

    const [loading, setLoading] = useState(false);

    // 1. 네이버 로그인 요청
    const handleNaverLogin = () => {

        window.location.href =
            `${API_BASE_URL}/oauth2/authorization/naver`;
    };

    // 2. JWT를 이용한 인증 API 요청
    const handleGetData = async () => {

        setLoading(true);
        setError("");

        try {

            const response = await fetch(
                `${API_BASE_URL}/my`,
                {
                    method: "GET",
                    credentials: "include"
                }
            );

            // HTTP 오류 확인
            if (!response.ok) {

                throw new Error(
                    `API 요청 실패: HTTP ${response.status}`
                );
            }

            // 문자열 응답 처리
            const data = await response.text();

            // 응답 데이터 저장
            setMessage(data);

            // 결과 확인
            alert(data);

        } catch (error) {

            console.error(
                "API 요청 중 오류 발생:",
                error
            );

            setError(error.message);

        } finally {

            setLoading(false);
        }
    };

    return (
        <div className="app-container">

            <h1>
                OAuth2 + JWT 인증 테스트
            </h1>

            <p>
                네이버 로그인 후 인증 API를 호출합니다.
            </p>

            <div className="button-container">

                <button
                    onClick={handleNaverLogin}
                >
                    네이버 로그인
                </button>

                <button
                    onClick={handleGetData}
                    disabled={loading}
                >
                    {loading
                        ? "요청 중..."
                        : "Get Data"}
                </button>

            </div>

            {message && (
                <div className="result">

                    <h3>API 응답</h3>

                    <p>{message}</p>

                </div>
            )}

            {error && (
                <div className="error">

                    <h3>오류</h3>

                    <p>{error}</p>

                </div>
            )}

        </div>
    );
}

export default App;
```

이 코드는 로그인과 인증된 API 호출을 확인하기 위한 간단한 테스트 페이지입니다.

핵심 기능을 분리하면 다음과 같습니다.

```text
App
 |
 +-- handleNaverLogin()
 |       |
 |       +-- window.location.href
 |       |
 |       +-- Spring OAuth2 로그인 시작
 |
 +-- handleGetData()
         |
         +-- fetch()
         |
         +-- credentials: include
         |
         +-- /my API 호출
         |
         +-- response.text()
         |
         +-- 응답 결과 표시
```

---

### React 코드 상세 분석

#### 1. 네이버 로그인 함수

```javascript
const handleNaverLogin = () => {

    window.location.href =
        `${API_BASE_URL}/oauth2/authorization/naver`;
};
```

이 함수는 React에서 OAuth2 인증을 시작하는 역할을 수행합니다.

사용자가 버튼을 클릭하면 브라우저는 Spring Boot 서버로 이동합니다.

이후 Spring Security가 네이버 인증 서버로 리다이렉트합니다.

#### 2. API 요청 함수

```javascript
const handleGetData = async () => {

    const response = await fetch(
        `${API_BASE_URL}/my`,
        {
            method: "GET",
            credentials: "include"
        }
    );
};
```

이 함수는 로그인 이후 보호된 API를 호출합니다.

브라우저에 유효한 JWT 쿠키가 존재하고 쿠키 전송 조건을 충족한다면 요청에 해당 쿠키가 포함될 수 있습니다.

#### 3. 응답 상태 확인

```javascript
if (!response.ok) {

    throw new Error(
        `API 요청 실패: HTTP ${response.status}`
    );
}
```

Fetch API는 HTTP 401이나 403 같은 응답을 받았다고 해서 자동으로 Promise를 거부하지 않습니다.

따라서 실제 HTTP 응답 상태를 확인해야 합니다.

`response.ok`는 HTTP 응답 상태가 200~299 범위인지 나타냅니다.

예를 들어 다음과 같습니다.

| 응답 코드 | response.ok |
|---|---|
| 200 | true |
| 201 | true |
| 204 | true |
| 400 | false |
| 401 | false |
| 403 | false |
| 500 | false |

따라서 인증 API를 호출할 때는 `response.ok` 또는 `response.status`를 확인하는 것이 좋습니다.

#### 4. 응답 데이터 읽기

```javascript
const data = await response.text();
```

이번 API는 문자열을 반환합니다.

따라서 `response.text()`를 이용합니다.

이 메서드는 HTTP 응답 본문을 문자열로 읽습니다.

```text
Backend Response
    |
    v
my route
    |
    v
response.text()
    |
    v
JavaScript String
```

#### 5. 응답 결과 출력

```javascript
alert(data);
```

정상적으로 응답을 받았다면 Alert 창에 다음 문자열이 표시됩니다.

```text
my route
```

이 결과를 통해 React가 Spring Boot API의 응답 본문을 정상적으로 읽었다는 사실을 확인할 수 있습니다.

---

### String 응답과 JSON 응답의 차이

#### 1. 왜 응답 형식을 구분해야 하는가?

프론트엔드에서 API를 호출할 때 자주 사용하는 코드는 다음과 같습니다.

```javascript
const data = await response.json();
```

하지만 모든 API 응답이 JSON 형식인 것은 아닙니다.

이번 예제의 Spring Controller는 문자열을 반환합니다.

```java
@GetMapping("/my")
public String my() {

    return "my route";
}
```

일반적인 `@RestController` 환경에서는 이 값이 문자열 본문으로 반환됩니다.

따라서 `response.json()`으로 처리하면 문제가 발생할 수 있습니다.

#### 2. response.json()

```javascript
const data = await response.json();
```

이 메서드는 응답 본문을 JSON으로 해석합니다.

예를 들어 다음 응답은 유효한 JSON입니다.

```json
{
    "message": "my route"
}
```

따라서 정상적으로 파싱할 수 있습니다.

하지만 다음 응답은 JSON 문서가 아닙니다.

```text
my route
```

이 문자열을 JSON으로 파싱하려고 하면 `SyntaxError`가 발생합니다.

여기서 중요한 점은 **HTTP 요청 자체는 성공했더라도 응답 본문을 파싱하는 단계에서 실패할 수 있다는 것**입니다.

따라서 네트워크 요청 성공과 응답 데이터 처리 성공을 구분해야 합니다.

#### 3. response.text()

문자열 응답이라면 다음과 같이 처리합니다.

```javascript
const data = await response.text();
```

이 방식은 응답 본문을 문자열로 읽습니다.

#### 4. 응답 형식 비교

| 응답 형식 | Spring 반환 예시 | React 처리 |
|---|---|---|
| 일반 문자열 | `"my route"`를 텍스트로 반환 | response.text() |
| JSON 객체 | `{ "message": "my route" }` | response.json() |
| 숫자 형태의 JSON | `123` | response.json() |
| 빈 응답 | 204 No Content | 본문 파싱 생략 |
| 바이너리 | 파일 데이터 | response.blob() 등 |

실제 REST API에서는 JSON 형식을 사용하는 경우가 많습니다.

따라서 다음과 같이 응답 DTO를 사용할 수도 있습니다.

```java
public record MyResponse(
        String message
) {
}
```

이후 Controller에서 DTO를 반환합니다.

```java
@GetMapping("/my")
public MyResponse my() {

    return new MyResponse("my route");
}
```

Spring Boot의 JSON 메시지 변환이 정상적으로 구성되어 있다면 다음과 같은 응답을 반환합니다.

```json
{
    "message": "my route"
}
```

React에서는 다음과 같이 처리할 수 있습니다.

```javascript
const response = await fetch(
    "http://localhost:8080/my",
    {
        credentials: "include"
    }
);

if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
}

const data = await response.json();

console.log(data.message);
```

이번 예제에서는 인증 흐름 확인에 집중하기 위해 문자열 응답을 사용하겠습니다.

---

### 구조

#### 1. 전체 로그인 및 API 호출 시퀀스

```mermaid
sequenceDiagram
    participant U as User
    participant R as React
    participant B as Browser
    participant S as Spring Security
    participant N as Naver OAuth2
    participant J as JWTFilter
    participant C as MyController

    U->>R: 네이버 로그인 버튼 클릭

    R->>B: window.location.href 변경

    B->>S: GET /oauth2/authorization/naver

    S-->>B: 네이버 인증 페이지로 리다이렉트

    B->>N: OAuth2 인증 요청

    N-->>U: 로그인 페이지 제공

    U->>N: 로그인 및 인증

    N-->>B: Authorization Code 반환

    B->>S: GET /login/oauth2/code/naver

    S->>N: Access Token 요청

    N-->>S: Access Token 반환

    S->>N: 사용자 정보 요청

    N-->>S: 사용자 정보 반환

    S->>S: 자체 회원 정보 처리

    S->>S: JWT 발급

    S-->>B: Set-Cookie + React 리다이렉트

    B->>B: JWT 쿠키 저장

    B->>R: React 페이지 표시

    U->>R: Get Data 버튼 클릭

    R->>B: fetch /my 요청

    B->>J: JWT 쿠키 포함 API 요청

    J->>J: JWT 검증

    J->>J: Authentication 생성 및 등록

    J->>C: 인증된 요청 전달

    C-->>B: 문자열 응답

    B-->>R: API 응답 전달

    R-->>U: 응답 데이터 표시
```

이 구조는 로그인과 인증이 필요한 API 호출이 서로 다른 과정이라는 점을 보여줍니다.

로그인은 OAuth2 인증을 통해 사용자의 신원을 확인하고 JWT를 발급하는 과정입니다.

API 인증은 이미 발급된 JWT를 검증하고 사용자의 접근 권한을 판단하는 과정입니다.

#### 2. 로그인과 API 호출의 책임 분리

```mermaid
flowchart LR
    subgraph Frontend["React"]
        A["로그인 버튼"]
        B["API 호출 버튼"]
    end

    subgraph Backend["Spring Boot"]
        C["OAuth2 Login"]
        D["CustomSuccessHandler"]
        E["JWTFilter"]
        F["MyController"]
    end

    subgraph External["외부 인증 서버"]
        G["Naver"]
    end

    A --> C
    C <--> G
    C --> D
    D -->|"JWT 쿠키 발급"| A

    B -->|"JWT 쿠키 포함"| E
    E --> F
    F -->|"문자열 응답"| B
```

여기서 React는 JWT의 서명을 검증하지 않습니다.

JWT 검증은 백엔드의 JWTFilter가 담당합니다.

React는 로그인 요청을 시작하고, 브라우저가 쿠키를 포함하여 API를 호출하도록 구성합니다.

---

### 통합 테스트

#### 1. Spring Boot 실행

먼저 Spring Boot 서버를 실행합니다.

서버가 다음 주소에서 정상적으로 실행되는지 확인합니다.

```text
http://localhost:8080
```

OAuth2 Client 설정과 JWT 관련 Bean이 정상적으로 등록되어 있어야 합니다.

#### 2. React 실행

React 프로젝트 디렉터리에서 다음 명령어를 실행합니다.

```bash
npm run dev -- --host localhost --port 3000
```

브라우저에서 다음 주소로 접근합니다.

```text
http://localhost:3000
```

화면에는 다음 두 개의 버튼이 표시됩니다.

```text
OAuth2 + JWT 인증 테스트

[네이버 로그인]

[Get Data]
```

#### 3. 네이버 로그인 버튼 클릭

먼저 네이버 로그인 버튼을 클릭합니다.

브라우저는 다음 주소로 이동합니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

이후 Spring Security를 통해 네이버 로그인 페이지로 이동합니다.

로그인이 완료되면 다음 과정이 수행됩니다.

```text
OAuth2 인증 완료
       |
       v
자체 회원 정보 처리
       |
       v
JWT 발급
       |
       v
Authorization 쿠키 설정
       |
       v
React 페이지로 복귀
```

#### 4. JWT 쿠키 확인

로그인 완료 후 브라우저 개발자 도구를 실행합니다.

```text
F12
```

이후 Application 탭에서 쿠키를 확인합니다.

```text
Application
    |
    v
Cookies
    |
    v
Authorization
```

JWT가 정상적으로 저장되어 있다면 쿠키 값과 만료 정보 등을 확인할 수 있습니다.

#### 5. Get Data 버튼 클릭

이제 React의 Get Data 버튼을 클릭합니다.

React는 다음 API를 호출합니다.

```http
GET /my HTTP/1.1
Host: localhost:8080
Cookie: Authorization=<JWT>
```

JWTFilter는 해당 JWT를 검증합니다.

검증에 성공하면 `SecurityContextHolder`에 인증 정보를 등록합니다.

이후 Spring Security가 요청을 허용하면 MyController가 실행됩니다.

```java
@GetMapping("/my")
public String my() {

    return "my route";
}
```

정상적인 응답은 다음과 같습니다.

```text
my route
```

React에서는 Alert 창이나 화면의 결과 영역을 통해 응답을 확인할 수 있습니다.

#### 6. CORS 확인

React와 Spring Boot의 Origin은 서로 다릅니다.

```text
React
http://localhost:3000
```

```text
Spring Boot
http://localhost:8080
```

따라서 JavaScript에서 수행하는 교차 출처 API 요청에는 CORS 정책이 적용됩니다.

서버가 다음과 같은 응답 헤더를 반환하는지 확인할 수 있습니다.

```http
Access-Control-Allow-Origin: http://localhost:3000
Access-Control-Allow-Credentials: true
```

이 헤더는 쿠키를 포함하는 교차 출처 API 응답을 브라우저가 JavaScript에 노출할 수 있도록 하기 위한 중요한 설정입니다.

단, 로그인 과정의 브라우저 리다이렉트와 이후 `fetch()`를 통한 API 요청은 서로 다른 동작이므로 구분해야 합니다.

---

### 실무에서의 활용

#### 1. 로그인 요청과 API 요청을 구분한다

OAuth2 로그인 요청에는 외부 인증 서비스로 이동하는 과정이 포함됩니다.

따라서 브라우저 이동 방식을 사용하는 것이 적절합니다.

```javascript
window.location.href =
    "http://localhost:8080/oauth2/authorization/naver";
```

반면 인증이 필요한 API를 호출할 때는 Fetch API를 사용합니다.

```javascript
fetch(
    "http://localhost:8080/my",
    {
        credentials: "include"
    }
);
```

두 요청 모두 HTTP를 사용하지만 목적과 처리 방식이 다릅니다.

#### 2. OAuth2 인증과 자체 JWT 인증을 구분한다

네이버에서 발급한 Access Token과 자체 서비스가 발급한 JWT는 서로 다른 토큰입니다.

네이버 Access Token은 네이버 API에 접근하기 위한 권한을 표현합니다.

반면 자체 JWT는 Spring Boot 애플리케이션에서 사용자를 인증하기 위해 발급한 토큰입니다.

```text
Naver Access Token
        |
        v
네이버 사용자 정보 조회
```

```text
자체 JWT
        |
        v
Spring Boot API 인증
```

두 토큰의 발급 주체와 사용 목적이 다르므로 혼동해서는 안 됩니다.

#### 3. HttpOnly 쿠키를 JavaScript로 직접 읽지 않는다

HttpOnly 쿠키는 JavaScript가 쿠키 값을 직접 읽지 못하도록 하는 보안 속성입니다.

따라서 다음과 같은 코드를 이용해 JWT를 조회하려고 해서는 안 됩니다.

```javascript
const token = document.cookie;
```

이 코드는 HttpOnly 쿠키의 값을 반환하지 않습니다.

쿠키 기반 인증에서는 브라우저가 쿠키를 요청에 포함하도록 구성하는 것이 적절합니다.

```javascript
credentials: "include"
```

다만 HttpOnly는 JWT 값의 직접적인 탈취 위험을 줄이는 데 도움이 될 뿐, XSS 공격 자체를 방지하는 것은 아닙니다.

#### 4. API 응답 형식과 파싱 방식을 일치시킨다

Spring Boot가 문자열을 반환한다면 `response.text()`를 사용합니다.

```javascript
const data = await response.text();
```

JSON을 반환한다면 `response.json()`을 사용합니다.

```javascript
const data = await response.json();
```

두 메서드를 혼동하면 API 요청은 성공했지만 응답 데이터를 처리하는 과정에서 예외가 발생할 수 있습니다.

따라서 백엔드가 반환하는 `Content-Type`과 응답 본문의 구조를 기준으로 파싱 방식을 선택해야 합니다.

#### 5. JWT가 없는 요청도 테스트한다

정상적인 JWT가 있는 경우만 확인해서는 충분하지 않습니다.

JWT 쿠키를 삭제한 뒤 보호된 API를 호출하는 테스트도 필요합니다.

예를 들어 다음과 같은 요청입니다.

```http
GET /my HTTP/1.1
Host: localhost:8080
```

인증 정보가 없다면 보호된 API에 접근하지 못해야 합니다.

다만 OAuth2 로그인과 세션 인증을 동일한 필터 체인에서 사용하고 있다면, JWT가 없어도 기존 HTTP 세션의 인증 정보로 접근이 허용될 수 있습니다.

따라서 JWT 인증을 독립적으로 검증하려면 세션에 남아 있는 인증 상태까지 확인해야 합니다.

#### 6. HTTP 세션으로 인증되는 상황을 주의한다

이번 구성에서 특히 중요한 부분입니다.

OAuth2 로그인은 인증 과정에서 HTTP 세션을 사용할 수 있습니다.

또한 Spring Security 설정에 따라 OAuth2 로그인 결과가 세션에 저장될 수 있습니다.

따라서 다음 상황이 발생할 수 있습니다.

```text
OAuth2 로그인 성공
        |
        v
HTTP 세션에 인증 정보 존재
        |
        v
JWT 쿠키 삭제
        |
        v
/my API 호출
        |
        v
세션 인증으로 접근 허용
```

이 경우 `/my` API 호출이 성공했다고 해서 JWTFilter가 정상적으로 인증을 처리했다는 사실까지 증명되는 것은 아닙니다.

JWT 인증을 검증하려면 다음과 같은 테스트가 필요합니다.

| 테스트 조건 | 확인 목적 |
|---|---|
| JWT 존재, 세션 인증 없음 | JWT만으로 인증 가능한지 |
| JWT 없음, 세션 인증 없음 | 미인증 접근 차단 여부 |
| 잘못된 JWT 존재 | 토큰 검증 실패 처리 |
| 만료된 JWT 존재 | 만료 처리 |
| JWT 존재, 권한 부족 | 인가 처리 |
| JWT 삭제, 세션 존재 | 세션 인증과 JWT 인증의 관계 |

운영 환경에서는 OAuth2 로그인과 JWT 기반 API 인증을 서로 다른 `SecurityFilterChain`으로 분리하는 방식을 고려할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
OAuth2 Login SecurityFilterChain
        |
        +-- /oauth2/**
        |
        +-- /login/oauth2/**
        |
        +-- OAuth2 인증
        |
        +-- 인증 요청 상태 관리
```

```text
JWT API SecurityFilterChain
        |
        +-- /api/**
        |
        +-- Stateless
        |
        +-- JWTFilter
        |
        +-- JWT 인증 및 인가
```

이렇게 하면 OAuth2 로그인 과정에 필요한 상태 관리와 JWT 기반 API 인증을 분리할 수 있습니다.

다만 `/api/**`처럼 인증 경계를 분리하려면 API 경로와 필터 체인 매칭 정책을 함께 변경해야 합니다.

#### 7. CORS 오류와 인증 오류를 구분한다

React에서 API 호출이 실패했다고 해서 모든 문제가 CORS 때문은 아닙니다.

예를 들어 다음과 같은 상황이 있습니다.

| 현상 | 가능한 원인 |
|---|---|
| CORS 오류 | 허용되지 않은 Origin 또는 Credentials 설정 |
| 401 응답 | JWT 누락, 만료, 검증 실패 |
| 403 응답 | 권한 부족 또는 CSRF 검증 실패 |
| 302 응답 | 로그인 페이지로 리다이렉트 |
| SyntaxError | 응답 본문 파싱 실패 |
| 쿠키 미전송 | Domain, Path, SameSite, Secure 설정 문제 |

따라서 브라우저 개발자 도구의 Network 탭에서 실제 응답 상태와 헤더를 확인해야 합니다.

#### 8. 로그인 리다이렉트 주소를 고정된 정책으로 관리한다

로그인에 성공한 뒤 프론트엔드로 이동할 주소는 서버에서 관리하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```properties
app.oauth2.success-redirect-uri=http://localhost:3000/
```

운영 환경에서는 다음과 같이 변경할 수 있습니다.

```properties
app.oauth2.success-redirect-uri=https://www.example.com/
```

로그인 성공 후 이동할 주소를 클라이언트가 전달한 임의의 URL로 결정하면 Open Redirect 취약점이 발생할 수 있습니다.

따라서 허용된 프론트엔드 주소로만 리다이렉트하도록 구성하는 것이 좋습니다.

#### 9. JWT 만료 시간을 프론트엔드에서만 판단하지 않는다

JWT에는 만료 시간이 포함될 수 있습니다.

하지만 실제 토큰의 유효성을 판단하는 주체는 백엔드여야 합니다.

프론트엔드에서 쿠키가 존재한다고 해서 JWT가 유효하다는 의미는 아닙니다.

예를 들어 다음 상황이 발생할 수 있습니다.

```text
JWT 쿠키 존재
      |
      v
JWT 만료
      |
      v
React API 요청
      |
      v
JWTFilter 검증 실패
      |
      v
401 응답
```

따라서 React는 쿠키 존재 여부만으로 로그인 상태를 확정하기보다 보호된 API의 인증 결과를 기준으로 처리하는 것이 좋습니다.

#### 10. 인증 실패 시 일관된 API 응답을 제공한다

Spring Security에서 인증되지 않은 요청을 처리할 때 로그인 페이지로 리다이렉트할 수 있습니다.

하지만 REST API에서는 이러한 동작이 프론트엔드 처리에 불편할 수 있습니다.

예를 들어 React가 JSON 응답을 기대했는데 HTML 로그인 페이지를 반환받는 상황이 발생할 수 있습니다.

따라서 JWT 기반 API에서는 인증 실패 시 명확한 상태 코드를 반환하도록 구성하는 것이 좋습니다.

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
```

응답 본문은 다음과 같은 형태로 구성할 수 있습니다.

```json
{
    "code": "UNAUTHORIZED",
    "message": "인증이 필요합니다."
}
```

이러한 형태는 프론트엔드에서 인증 실패를 일관되게 처리하는 데 도움이 됩니다.

#### 11. 쿠키 기반 JWT 인증에서도 CSRF를 고려한다

JWT를 쿠키에 저장하면 브라우저가 쿠키 정책에 따라 인증 정보를 자동으로 전송할 수 있습니다.

따라서 상태를 변경하는 API에서는 CSRF 공격 가능성을 고려해야 합니다.

CORS 설정이 정상적으로 동작한다고 해서 CSRF 공격까지 자동으로 방지되는 것은 아닙니다.

대표적인 방어 방법에는 CSRF Token 검증과 요청 Origin 검증 등이 있습니다.

특히 `POST`, `PUT`, `PATCH`, `DELETE`처럼 서버 상태를 변경하는 API는 적절한 보호 정책이 필요합니다.

#### 12. 인증 성공 후 사용자 정보를 확인하는 API를 제공한다

이번에는 `/my` API에서 단순 문자열을 반환했습니다.

하지만 실제 서비스에서는 현재 로그인한 사용자 정보를 반환하는 API가 필요할 수 있습니다.

예를 들어 다음과 같습니다.

```http
GET /api/users/me
```

응답은 다음과 같이 구성할 수 있습니다.

```json
{
    "username": "naver_123456",
    "name": "홍길동",
    "role": "ROLE_USER"
}
```

이러한 API를 이용하면 React는 페이지가 새로고침되거나 브라우저가 다시 실행되었을 때 현재 인증 상태를 확인할 수 있습니다.

단, 응답에 포함할 사용자 정보는 최소한으로 제한해야 합니다.

또한 이름이나 권한처럼 변경될 수 있는 정보는 서비스 요구사항에 따라 최신 DB 정보로 조회하는 것이 적절합니다.

---

### 테스트 시나리오 정리

전체 인증 흐름을 확인할 때는 정상 시나리오뿐 아니라 실패 시나리오도 함께 검증해야 합니다.

| 번호 | 테스트 항목 | 기대 결과 |
|---|---|---|
| 1 | React에서 네이버 로그인 클릭 | 네이버 인증 페이지 이동 |
| 2 | 네이버 로그인 완료 | Spring Boot Callback 처리 |
| 3 | OAuth2 인증 성공 | 자체 JWT 발급 |
| 4 | 로그인 성공 후 리다이렉트 | React 페이지 복귀 |
| 5 | 브라우저 쿠키 확인 | Authorization 쿠키 존재 |
| 6 | HttpOnly 확인 | JavaScript에서 JWT 직접 조회 불가 |
| 7 | JWT 포함 `/my` 요청 | 인증 성공 시 문자열 반환 |
| 8 | React 응답 처리 | 정상 데이터 출력 |
| 9 | JWT 제거 후 요청 | 세션 인증이 없는 경우 미인증 처리 |
| 10 | 만료된 JWT로 요청 | 인증 실패 |
| 11 | 잘못된 JWT로 요청 | 인증 실패 |
| 12 | 허용되지 않은 Origin에서 요청 | CORS 정책에 따른 접근 제한 |
| 13 | 문자열을 JSON으로 파싱 | 파싱 오류 발생 가능 |
| 14 | 응답 형식에 맞게 파싱 | 정상 처리 |

이러한 테스트를 통해 단순히 로그인 화면이 나타나는 것뿐 아니라, 로그인 이후 인증이 필요한 API 요청까지 정상적으로 처리되는지 확인할 수 있습니다.

---

### 정리

Spring Security OAuth2 Client와 JWT를 활용하여 인증 시스템을 구현한 뒤에는 실제 프론트엔드와 연결하여 전체 흐름을 검증해야 합니다.

이번에는 React를 이용해 네이버 로그인 버튼과 API 호출 버튼을 구현했습니다.

네이버 로그인 버튼은 다음 주소로 브라우저를 이동시킵니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

Spring Security는 해당 요청을 처리하여 네이버 OAuth2 인증을 시작합니다.

로그인에 성공하면 자체 회원 정보를 확인하고 JWT를 발급합니다.

이후 JWT를 `HttpOnly` 쿠키에 저장하도록 응답하고 React 페이지로 리다이렉트합니다.

React에서는 다음과 같이 인증이 필요한 API를 호출합니다.

```javascript
const response = await fetch(
    "http://localhost:8080/my",
    {
        method: "GET",
        credentials: "include"
    }
);
```

브라우저는 쿠키 정책을 충족하면 JWT 쿠키를 요청에 포함합니다.

Spring Security의 JWTFilter는 해당 JWT를 검증하고, 인증 객체를 `SecurityContextHolder`에 등록합니다.

이후 Spring Security의 인가 처리를 통과하면 Controller가 실행됩니다.

최종 흐름을 정리하면 다음과 같습니다.

```text
React
  |
  v
네이버 로그인 버튼
  |
  v
Spring Security OAuth2 Client
  |
  v
Naver OAuth2 인증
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
React 복귀
  |
  v
Get Data 버튼
  |
  v
Fetch API 요청
  |
  v
JWT 쿠키 전달
  |
  v
JWTFilter
  |
  v
JWT 검증
  |
  v
SecurityContextHolder
  |
  v
MyController
  |
  v
문자열 응답
  |
  v
React 화면에 결과 표시
```

이 과정에서 중요한 것은 **로그인 성공과 JWT 기반 API 인증 성공을 서로 구분해야 한다는 점**입니다.

OAuth2 로그인에 성공했다고 해서 JWTFilter의 동작까지 검증된 것은 아닙니다.

JWT 쿠키가 실제 요청에 포함되었는지, JWTFilter에서 검증했는지, Spring Security에 인증 객체가 등록되었는지까지 확인해야 합니다.

특히 OAuth2 로그인과 HTTP 세션을 함께 사용하는 구성에서는 JWT가 없어도 세션 인증으로 API 접근이 허용될 수 있으므로 주의해야 합니다.

또한 React에서는 로그인 요청과 API 요청을 구분하고, 백엔드 응답 형식에 맞는 파싱 방식을 사용해야 합니다.

JWT를 HttpOnly 쿠키로 저장한 경우에는 JavaScript에서 직접 JWT를 읽는 것이 아니라 브라우저가 쿠키를 전송하도록 구성해야 합니다.

최종적으로 React와 Spring Boot 사이에서 OAuth2 로그인, JWT 발급, 쿠키 저장, JWT 검증, API 인가, 데이터 반환이 모두 정상적으로 연결되어야 인증 시스템이 완성됩니다.

#### 한 줄 요약

**React에서는 브라우저 이동으로 Spring Security OAuth2 로그인을 시작하고, 로그인 후 발급된 HttpOnly JWT 쿠키를 `credentials: "include"` 옵션으로 API 요청에 포함시켜 JWT 인증과 데이터 반환이 정상적으로 동작하는지 검증할 수 있습니다.**

---

#### 참고 자료

- Spring Security 공식 문서 — OAuth2 로그인 설정
- Spring Security 공식 문서 — CORS 통합
- Spring Security 공식 문서 — 인증 상태 및 세션 관리
- MDN — Fetch API와 Credentials 처리
- MDN — HttpOnly 쿠키 동작
- MDN — Response.text()와 Response.json()
