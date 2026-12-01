---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 8. 구글 소셜 로그인 신청
date: '2026-12-01 00:00:02 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 8. 구글 소셜 로그인 신청
[https://youtu.be/ed10nojCa9g?si=5VphkWljb-Q8JR4n](https://youtu.be/ed10nojCa9g?si=5VphkWljb-Q8JR4n)

# 스프링 OAuth2 클라이언트 JWT - 8. 구글 소셜 로그인 신청
{:toc}

---

### Spring Security OAuth2 Client - 구글 소셜 로그인 신청 및 환경 설정

Spring Security OAuth2 Client를 활용하면 Google, Naver, Kakao와 같은 외부 인증 서비스를 이용해 소셜 로그인 기능을 구현할 수 있습니다.

소셜 로그인 기능을 구현하기 위해서는 먼저 외부 인증 서비스에 애플리케이션을 등록하고, 인증에 필요한 클라이언트 정보를 발급받아야 합니다.

네이버 소셜 로그인을 사용할 때 네이버 개발자센터에서 애플리케이션을 등록하는 것처럼, 구글 소셜 로그인을 사용하려면 Google Cloud Console에서 OAuth2 애플리케이션을 등록해야 합니다.

이후 발급받은 Client ID와 Client Secret을 Spring Boot 애플리케이션에 등록하면 Spring Security OAuth2 Client가 구글 인증 서버와 통신할 수 있는 기반이 마련됩니다.

특히 구글은 Spring Security에서 기본적으로 지원하는 OAuth2 제공자이므로, 네이버와 달리 인증 서버의 엔드포인트를 직접 설정하지 않아도 된다는 특징이 있습니다.

이번에는 Google Cloud Console에서 OAuth2 애플리케이션을 등록하고, Spring Boot에서 구글 소셜 로그인을 사용할 수 있도록 환경을 구성하는 과정을 살펴보겠습니다.

---

### 개념

#### 1. Google OAuth2 소셜 로그인

Google OAuth2 소셜 로그인은 사용자가 구글 계정을 통해 외부 애플리케이션에 로그인할 수 있도록 지원하는 인증 방식입니다.

일반적인 자체 로그인 시스템에서는 사용자가 서비스에 등록한 아이디와 비밀번호를 통해 인증을 수행합니다.

반면 구글 소셜 로그인을 사용하면 사용자는 구글 계정으로 인증하고, 애플리케이션은 구글에서 제공하는 인증 결과를 활용할 수 있습니다.

이 과정에서 Spring Boot 애플리케이션은 OAuth2 Client 역할을 담당합니다.

OAuth2 인증 흐름에는 다음과 같은 구성요소가 존재합니다.

| 구성요소 | 역할 |
|---|---|
| Resource Owner | 구글 계정을 사용하는 사용자 |
| Client | 구글 인증 서비스를 사용하는 Spring Boot 애플리케이션 |
| Authorization Server | 사용자 인증 및 토큰 발급을 담당하는 구글 인증 서버 |
| Resource Server | Access Token을 통해 사용자 정보 등을 제공하는 구글 API 서버 |
| Authorization Code | 인증 완료 후 발급되는 임시 인가 코드 |
| Access Token | 구글 API에 접근할 때 사용하는 토큰 |
| Redirect URI | 구글 인증 결과를 전달받는 Spring Boot 서버 주소 |

구글 소셜 로그인에서 중요한 점은 사용자의 구글 비밀번호를 Spring Boot 애플리케이션이 직접 처리하지 않는다는 것입니다.

사용자는 구글의 인증 환경에서 로그인하고, Spring Boot 애플리케이션은 인증 이후 발급된 Authorization Code를 이용해 토큰을 발급받습니다.

이후 필요한 사용자 정보를 조회하고 자체 회원 시스템과 연동할 수 있습니다.

#### 2. OAuth2와 OpenID Connect

구글 소셜 로그인을 이해하려면 OAuth2와 OpenID Connect의 차이를 알아야 합니다.

OAuth2는 기본적으로 외부 리소스에 접근할 수 있는 권한을 위임하는 프로토콜입니다.

반면 OpenID Connect(OIDC)는 OAuth2를 기반으로 사용자 인증 정보를 표준화한 인증 계층입니다.

구글은 OpenID Connect를 지원하므로 OAuth2 인증 과정에서 ID Token을 발급받을 수 있습니다.

| 구분 | OAuth2 | OpenID Connect |
|---|---|---|
| 주요 목적 | 접근 권한 위임 | 사용자 인증 |
| 대표 토큰 | Access Token | ID Token |
| 사용자 식별 | 제공자별 사용자 정보 API 등에 의존 | ID Token의 `sub` 클레임 활용 |
| 주요 용도 | 외부 API 접근 | 소셜 로그인 및 사용자 인증 |
| 표준 관계 | 독립적인 인가 프레임워크 | OAuth2 기반 인증 프로토콜 |

구글 소셜 로그인에서 `openid` 범위를 포함하면 OpenID Connect 인증을 사용할 수 있습니다.

따라서 일반적으로 다음 세 가지 범위를 사용합니다.

```text
openid
profile
email
```

각 범위의 의미는 다음과 같습니다.

- `openid`: OpenID Connect 인증을 요청합니다.
- `profile`: 사용자 이름, 프로필 이미지 등의 기본 프로필 정보에 접근할 수 있도록 요청합니다.
- `email`: 사용자 이메일 관련 정보를 요청합니다.

이 세 가지 범위를 이용하면 로그인에 필요한 기본적인 사용자 정보를 확보할 수 있습니다.

단, 사용자의 정보 제공 상태와 구글 계정 정책에 따라 실제 전달되는 정보에는 차이가 있을 수 있습니다.

#### 3. OAuth2 Client와 자체 JWT의 관계

OAuth2 로그인을 통해 구글 사용자 정보를 조회했다고 해서 자체 서비스의 JWT가 자동으로 발급되는 것은 아닙니다.

구글 소셜 로그인과 자체 JWT 인증은 서로 다른 역할을 수행합니다.

예를 들어 다음과 같은 구조를 사용할 수 있습니다.

```text
1. 사용자가 구글 로그인 요청
2. 구글 인증 서버에서 사용자 인증
3. Authorization Code 발급
4. Spring Security OAuth2 Client에서 토큰 교환
5. 구글 사용자 정보 확인
6. 자체 서비스 회원 조회 또는 등록
7. 자체 JWT 발급
8. 이후 API 요청에서 자체 JWT 사용
```

여기에서 구글 인증 서버가 발급한 Access Token은 구글 API에 접근하기 위해 사용합니다.

반면 자체 JWT는 서비스의 사용자 인증과 권한 확인을 위해 사용할 수 있습니다.

따라서 OAuth2 Client 설정과 자체 JWT 발급 로직은 분리하여 생각하는 것이 좋습니다.

---

### 왜 사용하는가?

#### 1. 사용자 인증 구현 부담 감소

자체 로그인 시스템을 구현하려면 사용자 비밀번호 저장, 비밀번호 검증, 계정 복구 등의 기능을 개발하고 운영해야 합니다.

소셜 로그인을 활용하면 사용자 비밀번호 인증을 외부 서비스에 위임할 수 있습니다.

이를 통해 개발자는 비밀번호 인증 기능의 일부를 직접 운영하지 않고도 사용자 로그인 기능을 제공할 수 있습니다.

다만 자체 서비스의 회원 관리와 권한 관리까지 외부 서비스에 위임되는 것은 아닙니다.

#### 2. 사용자 편의성 향상

사용자는 서비스마다 새로운 계정을 생성하는 대신 기존 구글 계정을 통해 로그인할 수 있습니다.

이러한 방식은 회원가입 절차를 단순화하고 사용자의 서비스 접근성을 높이는 데 도움이 됩니다.

#### 3. 여러 소셜 로그인 제공자 통합

Spring Security OAuth2 Client는 여러 OAuth2 제공자의 인증 정보를 공통된 구조로 관리할 수 있습니다.

예를 들어 다음과 같은 구성이 가능합니다.

```text
Spring Boot Application
    |
    |-- Naver OAuth2 Client
    |
    |-- Google OAuth2 Client
    |
    |-- Kakao OAuth2 Client
```

각 제공자는 서로 다른 인증 서버와 사용자 정보 API를 사용하지만, Spring Security에서는 공통적인 OAuth2 인증 흐름을 활용할 수 있습니다.

덕분에 새로운 소셜 로그인 제공자를 추가할 때 기존 인증 시스템의 구조를 재사용하기 편리합니다.

---

### 주요 특징

#### 1. 구글은 Spring Security에서 기본적으로 지원하는 OAuth2 제공자이다

Spring Security는 일부 OAuth2 제공자에 대한 기본 설정을 제공합니다.

대표적으로 Google, GitHub 등의 제공자가 포함됩니다.

이러한 정보는 `CommonOAuth2Provider`를 통해 관리됩니다.

구글의 경우 다음과 같은 정보가 기본적으로 정의되어 있습니다.

| 항목 | 설명 |
|---|---|
| Authorization URI | 구글 인증 요청 엔드포인트 |
| Token URI | Access Token 발급 엔드포인트 |
| User Info URI | 구글 사용자 정보 조회 엔드포인트 |
| JWK Set URI | ID Token 서명 검증에 사용하는 공개키 정보 엔드포인트 |
| User Name Attribute | 사용자 식별에 사용하는 속성 |
| Authorization Grant Type | 인증 코드 방식 |
| 기본 Scope | OpenID Connect 및 사용자 프로필 관련 범위 |

따라서 구글 소셜 로그인은 기본적으로 Client ID와 Client Secret을 설정하는 것만으로도 필요한 클라이언트 구성을 만들 수 있습니다.

반면 네이버는 이러한 제공자 정보가 기본적으로 정의되어 있지 않아 별도의 Provider 설정이 필요합니다.

#### 2. Authorization Code 방식 사용

Spring Security OAuth2 Login은 Authorization Code Grant 방식을 사용합니다.

사용자가 구글 로그인에 성공하면 구글 인증 서버는 Authorization Code를 발급합니다.

이후 Spring Boot 애플리케이션이 해당 코드를 사용해 토큰을 요청합니다.

이 과정에서 Client Secret은 서버 측에서 관리할 수 있습니다.

#### 3. OAuth2 클라이언트별 설정을 구분할 수 있다

Spring Security는 각 OAuth2 클라이언트를 `registrationId`로 구분합니다.

예를 들어 다음과 같은 구성이 가능합니다.

```properties
spring.security.oauth2.client.registration.naver.client-name=naver
spring.security.oauth2.client.registration.google.client-name=google
```

이 경우 `naver`와 `google`이 각각 독립적인 OAuth2 클라이언트 등록 정보의 식별자가 됩니다.

따라서 로그인 요청도 서로 다른 주소를 사용합니다.

```text
/oauth2/authorization/naver

/oauth2/authorization/google
```

---

### 예제

#### 1. Google Cloud Console 접속

구글 소셜 로그인을 사용하려면 Google Cloud Console에 접속해야 합니다.

접속 주소는 다음과 같습니다.

```text
https://console.cloud.google.com/
```

구글 계정으로 로그인하면 Google Cloud 프로젝트를 관리할 수 있는 콘솔이 표시됩니다.

Google Cloud는 프로젝트 단위로 서비스와 API 설정을 관리합니다.

OAuth2 클라이언트 정보 역시 특정 프로젝트에 연결됩니다.

따라서 가장 먼저 OAuth2 설정에 사용할 프로젝트를 생성하거나 기존 프로젝트를 선택해야 합니다.

#### 2. Google Cloud 프로젝트 생성

Google Cloud Console 상단에서 프로젝트 선택 메뉴를 클릭합니다.

이후 새로운 프로젝트를 생성합니다.

예를 들어 다음과 같은 프로젝트 이름을 사용할 수 있습니다.

```text
Spring OAuth2 Test
```

프로젝트를 생성하면 OAuth2 클라이언트 등록 및 인증 관련 설정을 진행할 수 있습니다.

기존 프로젝트가 존재한다면 새로운 프로젝트를 만들지 않고 해당 프로젝트를 사용해도 됩니다.

다만 개발 환경과 운영 환경을 분리하려는 경우에는 별도의 프로젝트를 사용하는 것도 고려할 수 있습니다.

프로젝트를 분리하면 각 환경의 인증 정보와 설정을 독립적으로 관리하기 편리합니다.

참고로 OAuth2 클라이언트 등록 자체를 위해 모든 경우에 결제 수단을 등록해야 하는 것은 아닙니다.

사용하는 Google Cloud 서비스나 API에 따라 결제 계정 연결이 필요할 수 있으므로, 실제 사용하는 기능의 요구사항에 맞게 설정하면 됩니다.

#### 3. OAuth 동의 화면 설정

OAuth2 클라이언트를 생성하기 전에 OAuth 동의 화면을 설정해야 합니다.

OAuth 동의 화면은 사용자가 외부 애플리케이션에 자신의 구글 계정 정보를 제공할 것인지 결정할 때 표시되는 화면입니다.

과거 Google Cloud Console에서는 다음 경로를 주로 사용했습니다.

```text
API 및 서비스
    |
    └── OAuth 동의 화면
```

현재 Google Cloud Console에서는 Google Auth Platform을 통해 관련 설정을 관리할 수 있습니다.

대표적인 메뉴는 다음과 같습니다.

```text
Google Cloud Console
    |
    └── Google Auth Platform
            |
            |-- Branding
            |
            |-- Audience
            |
            |-- Clients
            |
            └── Data Access
```

각 메뉴의 역할은 다음과 같습니다.

| 메뉴 | 역할 |
|---|---|
| Branding | 애플리케이션 이름, 로고, 지원 이메일 등 설정 |
| Audience | 애플리케이션 사용자 범위와 테스트 사용자 설정 |
| Clients | OAuth2 Client ID 및 Client Secret 관리 |
| Data Access | OAuth2 Scope 및 사용자 정보 접근 범위 설정 |

기존과 메뉴 구성은 달라졌지만, OAuth2 클라이언트 등록이라는 목적은 동일합니다.

#### 4. Branding 설정

Branding은 사용자에게 표시될 애플리케이션 정보를 관리하는 메뉴입니다.

대표적으로 다음 정보를 설정합니다.

| 항목 | 설정 예시 | 설명 |
|---|---|---|
| 애플리케이션 이름 | Spring OAuth2 Test | 사용자에게 표시할 서비스 이름 |
| 사용자 지원 이메일 | 개발용 이메일 | 사용자 문의를 받을 이메일 |
| 애플리케이션 로고 | 선택 사항 | 서비스 로고 |
| 개발자 연락처 이메일 | 개발자 이메일 | Google의 정책 및 운영 관련 연락 수신 |
| 홈페이지 URL | 서비스 도메인 | 실제 서비스 홈페이지 주소 |

개발 환경에서는 애플리케이션 이름을 자유롭게 지정할 수 있습니다.

하지만 운영 환경에서는 실제 서비스 이름과 일치하도록 설정하는 것이 좋습니다.

또한 홈페이지 URL, 개인정보처리방침 URL 등의 공개 정보가 필요한 경우 실제로 접근 가능한 주소를 등록해야 합니다.

여기서 주의할 점이 있습니다.

**애플리케이션 홈페이지 주소와 OAuth2 Redirect URI는 서로 다른 설정입니다.**

홈페이지 주소는 사용자에게 서비스를 소개하기 위한 주소입니다.

반면 Redirect URI는 구글 인증 완료 후 Authorization Code를 전달받는 주소입니다.

따라서 두 설정을 혼동해서는 안 됩니다.

#### 5. Audience 설정

Audience는 OAuth2 애플리케이션을 사용할 수 있는 사용자 범위를 관리합니다.

대표적으로 Internal과 External 유형이 있습니다.

| 사용자 유형 | 설명 |
|---|---|
| Internal | 지정된 Google Workspace 조직 내부 사용자 대상 |
| External | 외부 Google 계정 사용자 대상 |

일반적인 웹 서비스에서 여러 사용자의 구글 로그인을 지원하려면 External 유형을 사용합니다.

개발 및 테스트 단계에서는 테스트 사용자만 로그인할 수 있도록 제한할 수 있습니다.

예를 들어 개발자의 구글 계정을 테스트 사용자로 등록하면 실제 서비스를 공개하기 전에 로그인 기능을 검증할 수 있습니다.

테스트 상태의 애플리케이션에 등록되지 않은 계정으로 접근하면 인증이 거부될 수 있습니다.

따라서 구글 로그인을 테스트할 때는 현재 애플리케이션의 공개 상태와 테스트 사용자 설정을 함께 확인해야 합니다.

단, Google Auth Platform의 개인용 설정 모드 등에서는 적용되는 제한과 화면이 다를 수 있습니다.

#### 6. Data Access에서 Scope 설정

Scope는 OAuth2 인증을 통해 애플리케이션이 요청하는 사용자 정보 및 접근 권한의 범위를 의미합니다.

구글 소셜 로그인에서 기본적인 사용자 정보가 필요하다면 다음 범위를 사용할 수 있습니다.

```text
openid
profile
email
```

각 Scope의 역할을 조금 더 살펴보겠습니다.

##### openid

OpenID Connect 인증을 요청하는 범위입니다.

```text
openid
```

이 범위를 포함하면 OpenID Connect 인증 흐름을 사용할 수 있습니다.

구글은 인증 결과로 ID Token을 발급할 수 있으며, Spring Security는 해당 토큰을 활용해 사용자 인증 정보를 구성합니다.

##### profile

사용자의 기본 프로필 정보를 요청하는 범위입니다.

```text
profile
```

대표적으로 다음과 같은 정보와 관련됩니다.

```text
name
given_name
family_name
picture
locale
```

단, 모든 프로필 정보가 항상 반환되는 것은 아닙니다.

##### email

사용자의 이메일 정보를 요청하는 범위입니다.

```text
email
```

대표적으로 다음과 같은 정보가 제공될 수 있습니다.

```text
email
email_verified
```

여기서 `email_verified`는 이메일 주소의 검증 여부를 나타내는 값입니다.

실무에서는 이메일이 존재한다는 사실과 해당 이메일이 사용자의 영구적인 식별자라는 사실을 구분해야 합니다.

이메일은 변경될 수 있으므로 구글 계정의 고유한 식별자로 사용하는 것은 적절하지 않습니다.

#### 7. OAuth2 Client ID 생성

OAuth 동의 화면 설정이 완료되었다면 OAuth2 클라이언트를 생성합니다.

현재 Google Cloud Console에서는 다음 메뉴를 사용할 수 있습니다.

```text
Google Auth Platform
    |
    └── Clients
            |
            └── Create Client
```

OAuth2 클라이언트를 생성할 때 애플리케이션 유형을 선택해야 합니다.

Spring Boot 서버를 사용하는 웹 애플리케이션이므로 다음과 같이 설정합니다.

```text
Application Type: Web application
```

클라이언트 이름은 다음과 같이 지정할 수 있습니다.

```text
Spring Boot OAuth2 Client
```

이름은 Google Cloud Console에서 클라이언트를 식별하기 위한 용도로 사용됩니다.

#### 8. Authorized Redirect URI 설정

OAuth2 클라이언트를 생성할 때 가장 중요한 설정 중 하나가 Authorized Redirect URI입니다.

Redirect URI는 사용자가 구글 인증을 완료한 후 구글 인증 서버가 인증 결과를 전달하는 주소입니다.

Spring Security OAuth2 Client는 기본적으로 다음 경로를 사용합니다.

```text
/login/oauth2/code/{registrationId}
```

이번에는 `registrationId`를 `google`로 사용할 것이므로 다음과 같은 경로가 됩니다.

```text
/login/oauth2/code/google
```

로컬 개발 환경에서 Spring Boot가 8080 포트로 실행된다고 가정하면 전체 주소는 다음과 같습니다.

```text
http://localhost:8080/login/oauth2/code/google
```

이 주소를 Google Cloud Console의 Authorized Redirect URI에 등록합니다.

여기서 중요한 점은 구글에 등록한 URI와 Spring Security에서 사용하는 URI가 정확하게 일치해야 한다는 것입니다.

예를 들어 다음 주소는 서로 다른 주소입니다.

```text
http://localhost:8080/login/oauth2/code/google
```

```text
http://localhost:8080/login/oauth2/code/naver
```

또한 프로토콜, 포트, 경로, 대소문자, 마지막 슬래시 여부가 달라져도 인증 오류가 발생할 수 있습니다.

따라서 Redirect URI를 설정할 때는 Spring Boot 애플리케이션의 실제 실행 주소와 OAuth2 설정을 함께 확인해야 합니다.

#### 9. Authorized JavaScript Origins와 Redirect URI의 차이

웹 애플리케이션 유형을 선택하면 Authorized JavaScript Origins와 Authorized Redirect URIs 설정을 볼 수 있습니다.

두 설정은 용도가 다릅니다.

| 구분 | 역할 |
|---|---|
| Authorized JavaScript Origins | 브라우저에서 Google의 JavaScript 인증 기능을 호출할 수 있는 출처 |
| Authorized Redirect URIs | OAuth2 인증 결과를 전달받는 주소 |

예를 들어 다음과 같은 값이 있습니다.

```text
Authorized JavaScript Origin

http://localhost:8080
```

```text
Authorized Redirect URI

http://localhost:8080/login/oauth2/code/google
```

이번과 같이 Spring Security가 서버 측에서 OAuth2 Authorization Code 흐름을 처리하는 구조에서는 Redirect URI 등록이 핵심입니다.

반면 프론트엔드에서 Google Identity Services의 JavaScript 기능을 직접 사용하는 구조라면 JavaScript Origin 설정도 중요해집니다.

따라서 모든 Google OAuth2 연동에서 JavaScript Origin을 반드시 등록해야 하는 것은 아닙니다.

#### 10. Client ID와 Client Secret 발급

OAuth2 클라이언트 생성을 완료하면 구글에서 인증 정보를 발급합니다.

대표적으로 다음 두 가지 값이 제공됩니다.

```text
Client ID
Client Secret
```

Client ID는 애플리케이션을 식별하는 값입니다.

Client Secret은 클라이언트 인증에 사용하는 비밀 정보입니다.

구글에서 발급하는 Client ID는 일반적으로 다음과 같은 형태를 가집니다.

```text
xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com
```

실제 Client ID는 프로젝트와 클라이언트마다 다르게 발급됩니다.

Client Secret은 외부에 노출되지 않도록 주의해야 합니다.

특히 GitHub와 같은 공개 저장소에 Client Secret을 직접 등록해서는 안 됩니다.

---

#### 11. Spring Boot OAuth2 Client 의존성

Spring Boot에서 OAuth2 소셜 로그인을 구현하려면 Spring Security OAuth2 Client 의존성이 필요합니다.

Gradle을 사용한다면 다음과 같이 설정할 수 있습니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-security'
    implementation 'org.springframework.boot:spring-boot-starter-oauth2-client'
}
```

각 의존성은 다음과 같은 역할을 수행합니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-security | Spring Security의 인증 및 인가 기능 제공 |
| spring-boot-starter-oauth2-client | OAuth2 인증 요청, 토큰 처리 및 사용자 정보 조회 기능 제공 |

OAuth2 Client 의존성을 사용하면 인증 관련 요청을 처리하는 Spring Security 구성요소를 활용할 수 있습니다.

다만 의존성을 추가했다는 사실만으로 모든 OAuth2 로그인 기능이 자동으로 완성되는 것은 아닙니다.

애플리케이션에서 직접 `SecurityFilterChain`을 정의했다면 해당 보안 설정에 OAuth2 Login 기능이 활성화되어 있는지도 확인해야 합니다.

---

#### 12. application.properties 설정

이제 발급받은 구글 Client ID와 Client Secret을 Spring Boot에 등록합니다.

설정 파일은 다음과 같습니다.

```text
src/main/resources/application.properties
```

구글 OAuth2 Client 설정은 다음과 같이 구성할 수 있습니다.

```properties
# Google OAuth2 Client Registration

spring.security.oauth2.client.registration.google.client-name=google

spring.security.oauth2.client.registration.google.client-id=${GOOGLE_CLIENT_ID}

spring.security.oauth2.client.registration.google.client-secret=${GOOGLE_CLIENT_SECRET}

spring.security.oauth2.client.registration.google.redirect-uri={baseUrl}/login/oauth2/code/{registrationId}

spring.security.oauth2.client.registration.google.authorization-grant-type=authorization_code

spring.security.oauth2.client.registration.google.scope=openid,profile,email
```

각 항목의 역할을 살펴보겠습니다.

##### client-name

```properties
spring.security.oauth2.client.registration.google.client-name=google
```

OAuth2 클라이언트의 표시 이름을 설정합니다.

Spring Security가 기본 로그인 화면을 생성하는 경우 해당 이름을 표시할 수 있습니다.

##### client-id

```properties
spring.security.oauth2.client.registration.google.client-id=${GOOGLE_CLIENT_ID}
```

Google Cloud Console에서 발급받은 Client ID를 설정합니다.

환경 변수 `GOOGLE_CLIENT_ID`를 사용하도록 구성했습니다.

##### client-secret

```properties
spring.security.oauth2.client.registration.google.client-secret=${GOOGLE_CLIENT_SECRET}
```

Google Cloud Console에서 발급받은 Client Secret을 설정합니다.

실제 값을 설정 파일에 직접 작성하지 않고 환경 변수를 사용합니다.

##### redirect-uri

```properties
spring.security.oauth2.client.registration.google.redirect-uri={baseUrl}/login/oauth2/code/{registrationId}
```

구글 인증 완료 후 Authorization Code를 전달받는 주소입니다.

`{baseUrl}`은 애플리케이션의 기본 URL을 나타냅니다.

`{registrationId}`는 OAuth2 클라이언트를 식별하는 값입니다.

따라서 로컬 환경에서는 다음과 같이 해석될 수 있습니다.

```text
http://localhost:8080/login/oauth2/code/google
```

이 주소는 Google Cloud Console에 등록한 Redirect URI와 일치해야 합니다.

##### authorization-grant-type

```properties
spring.security.oauth2.client.registration.google.authorization-grant-type=authorization_code
```

OAuth2 인증 방식으로 Authorization Code Grant를 사용한다는 의미입니다.

사용자 인증 후 인가 코드를 전달받고 해당 코드를 토큰으로 교환하는 방식입니다.

##### scope

```properties
spring.security.oauth2.client.registration.google.scope=openid,profile,email
```

구글 OAuth2 인증 과정에서 요청할 범위를 정의합니다.

여기서는 OpenID Connect 인증과 기본 프로필 및 이메일 정보를 요청합니다.

구글의 기본 OAuth2 Client 등록 정보에도 이러한 기본 범위가 포함되므로, 동일한 범위를 사용한다면 해당 설정을 생략할 수도 있습니다.

다만 사용 목적을 명확히 표현하기 위해 직접 선언하는 것도 좋은 방법입니다.

---

#### 13. 환경 변수 설정

Client ID와 Client Secret은 환경 변수로 관리하는 것이 좋습니다.

Windows PowerShell을 사용하는 개발 환경에서는 다음과 같이 설정할 수 있습니다.

```powershell
$env:GOOGLE_CLIENT_ID="발급받은_Client_ID"

$env:GOOGLE_CLIENT_SECRET="발급받은_Client_Secret"
```

이 설정은 현재 PowerShell 프로세스 환경에 적용됩니다.

따라서 같은 PowerShell 세션에서 Spring Boot 애플리케이션을 실행하면 환경 변수를 사용할 수 있습니다.

```powershell
.\gradlew.bat bootRun
```

IntelliJ IDEA와 같은 개발 도구에서 직접 애플리케이션을 실행한다면 해당 실행 설정의 환경 변수 항목에 값을 등록하는 방법도 사용할 수 있습니다.

환경 변수의 실제 값이 로그나 공개 저장소에 노출되지 않도록 관리해야 합니다.

---

#### 14. Google Provider 설정을 생략할 수 있는 이유

네이버 소셜 로그인을 설정할 때는 다음과 같은 Provider 정보를 직접 등록했습니다.

```properties
spring.security.oauth2.client.provider.naver.authorization-uri=https://nid.naver.com/oauth2.0/authorize

spring.security.oauth2.client.provider.naver.token-uri=https://nid.naver.com/oauth2.0/token

spring.security.oauth2.client.provider.naver.user-info-uri=https://openapi.naver.com/v1/nid/me

spring.security.oauth2.client.provider.naver.user-name-attribute=response
```

반면 구글은 이러한 Provider 설정이 필요하지 않습니다.

그 이유는 Spring Security의 `CommonOAuth2Provider`에 구글 관련 기본 설정이 등록되어 있기 때문입니다.

Spring Security는 `registrationId`가 `google`인 경우 구글에 대한 기본 설정을 적용할 수 있습니다.

따라서 다음과 같이 설정하면 됩니다.

```properties
spring.security.oauth2.client.registration.google.client-id=${GOOGLE_CLIENT_ID}

spring.security.oauth2.client.registration.google.client-secret=${GOOGLE_CLIENT_SECRET}
```

이 두 가지 정보만으로도 구글의 기본 ClientRegistration을 구성할 수 있습니다.

다만 기본값과 다른 Scope, Redirect URI 등을 사용하려면 해당 항목을 직접 설정해야 합니다.

#### 15. Google Provider에 등록된 기본 정보

Spring Security는 구글 OAuth2 인증과 OpenID Connect에 필요한 엔드포인트 정보를 관리합니다.

대표적인 구글 엔드포인트는 다음과 같습니다.

```text
Authorization Endpoint

https://accounts.google.com/o/oauth2/v2/auth
```

```text
Token Endpoint

https://oauth2.googleapis.com/token
```

```text
UserInfo Endpoint

https://openidconnect.googleapis.com/v1/userinfo
```

이 주소들은 구글에서 제공하는 OAuth2 및 OpenID Connect 서비스의 엔드포인트입니다.

Spring Security는 구글에 대한 기본 제공자 설정을 사용하므로 일반적인 소셜 로그인 구현에서는 개발자가 이러한 주소를 직접 선언할 필요가 없습니다.

단, 위 주소는 구글 공식 OpenID Connect 서비스의 대표 엔드포인트이며, 설치된 Spring Security 버전에서 사용하는 세부 기본 URI는 버전에 따라 차이가 있을 수 있습니다.

#### 16. 네이버와 구글의 설정 비교

네이버와 구글의 설정 차이를 정리하면 다음과 같습니다.

| 구분 | 네이버 | 구글 |
|---|---|---|
| 애플리케이션 등록 | NAVER Developers | Google Cloud Console |
| Client ID | 발급 필요 | 발급 필요 |
| Client Secret | 발급 필요 | 발급 필요 |
| Client Registration | 설정 필요 | 설정 필요 |
| Provider 설정 | 직접 설정 필요 | 기본 제공자 사용 가능 |
| 기본 로그인 요청 | `/oauth2/authorization/naver` | `/oauth2/authorization/google` |
| 기본 Callback | `/login/oauth2/code/naver` | `/login/oauth2/code/google` |
| 사용자 정보 구조 | 중첩된 `response` 객체 | OIDC 표준 클레임 활용 가능 |
| 대표 사용자 식별자 | `response.id` | `sub` |

구글은 OAuth2 및 OpenID Connect를 표준화된 방식으로 지원하고, Spring Security에서도 기본 제공자 정보를 제공하기 때문에 상대적으로 설정이 간단합니다.

---

#### 17. SecurityFilterChain 설정

OAuth2 Client 등록이 완료되었다면 Spring Security에서 OAuth2 Login 기능을 사용할 수 있도록 구성해야 합니다.

기존 프로젝트에 이미 OAuth2 Login 설정이 있다면 해당 구성을 유지하면 됩니다.

새로운 프로젝트에서 기본적인 동작을 확인하려면 다음과 같이 구성할 수 있습니다.

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

import static org.springframework.security.config.Customizer.withDefaults;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            .authorizeHttpRequests(authorize -> authorize
                .requestMatchers("/", "/login", "/error").permitAll()
                .anyRequest().authenticated()
            )
            .oauth2Login(withDefaults());

        return http.build();
    }
}
```

이 설정은 Spring Security 6.x 계열의 람다 DSL을 기준으로 작성한 예시이며, 현재의 Spring Security 7.x 계열에서도 같은 구성 형태를 사용할 수 있습니다.

핵심은 다음 설정입니다.

```java
.oauth2Login(withDefaults());
```

해당 설정을 통해 OAuth2 로그인 관련 기능을 활성화합니다.

Spring Boot 자동 설정이 OAuth2 Login을 구성하는 환경에서는 별도의 `SecurityFilterChain`을 직접 정의하지 않아도 동작할 수 있습니다.

하지만 직접 보안 필터 체인을 정의했다면 OAuth2 Login 활성화 여부를 확인해야 합니다.

---

#### 18. 구글 로그인 요청

구글 OAuth2 Client 설정이 완료되었다면 다음 주소로 로그인 요청을 보낼 수 있습니다.

```text
http://localhost:8080/oauth2/authorization/google
```

이 주소는 Spring Security OAuth2 Client가 구글 로그인 인증을 시작하는 기본 경로입니다.

브라우저에서 해당 주소로 접근하면 Spring Security는 구글 인증 서버로 이동하기 위한 요청을 구성합니다.

구글 인증 서버에 전달되는 주요 파라미터는 다음과 같습니다.

```text
response_type=code

client_id=GOOGLE_CLIENT_ID

redirect_uri=http://localhost:8080/login/oauth2/code/google

scope=openid profile email

state=STATE_VALUE
```

각 파라미터는 다음과 같은 역할을 수행합니다.

| 파라미터 | 역할 |
|---|---|
| response_type | 인증 코드 발급 방식 지정 |
| client_id | 등록된 클라이언트 식별 |
| redirect_uri | 인증 결과를 전달받을 주소 |
| scope | 요청하는 사용자 정보 및 권한 범위 |
| state | 인증 요청과 응답의 연관성 검증 |

구글 인증에 성공하면 등록된 Redirect URI로 Authorization Code가 전달됩니다.

예를 들어 다음과 같은 요청이 발생할 수 있습니다.

```http
GET /login/oauth2/code/google?code=AUTHORIZATION_CODE&state=STATE_VALUE HTTP/1.1
Host: localhost:8080
```

이후 Spring Security는 해당 인가 코드를 사용하여 구글에 토큰을 요청합니다.

단, OAuth2 로그인 성공 이후의 자체 회원 관리와 JWT 발급 기능은 별도로 구현해야 합니다.

---

### 구조

#### 1. 구글 OAuth2 인증 전체 구조

구글 소셜 로그인은 다음과 같은 흐름으로 동작합니다.

```mermaid
flowchart TD
    A["사용자 브라우저"] --> B["Spring Boot 애플리케이션"]

    B --> C["Spring Security OAuth2 Client"]

    C --> D["구글 인증 서버"]

    D --> E["구글 계정 로그인"]

    E --> F["사용자 동의 및 Authorization Code 발급"]

    F --> G["Spring Boot Callback"]

    G --> H["구글 Token Endpoint"]

    H --> I["Access Token 및 ID Token"]

    I --> J["사용자 인증 정보 구성"]

    J --> K["Spring Security 인증 처리"]

    K --> L["자체 서비스 로그인 후속 처리"]
```

이 구조에서 Spring Boot는 구글 인증 서버와 직접 사용자 비밀번호를 교환하지 않습니다.

사용자가 구글에서 인증을 완료하면 Authorization Code를 전달받고, 이후 서버에서 토큰 교환을 진행합니다.

구글 인증 결과를 확인한 뒤에는 자체 서비스에서 회원을 식별하고 필요한 인증 정보를 구성할 수 있습니다.

#### 2. Spring Security 내부 인증 흐름

Spring Security OAuth2 Login을 활성화하면 다음과 같은 구성요소들이 인증 과정에 참여합니다.

| 구성요소 | 역할 |
|---|---|
| OAuth2AuthorizationRequestRedirectFilter | OAuth2 인증 요청 생성 및 리다이렉트 |
| OAuth2LoginAuthenticationFilter | Authorization Code를 포함한 Callback 요청 처리 |
| ClientRegistrationRepository | OAuth2 Client 등록 정보 조회 |
| OAuth2AuthorizedClientService | 인증된 OAuth2 Client 정보 관리 |
| OidcUserService | OpenID Connect 사용자 정보 로딩 및 구성 |
| AuthenticationSuccessHandler | 로그인 성공 이후 처리 |
| AuthenticationFailureHandler | 로그인 실패 이후 처리 |

전체 흐름을 시퀀스 다이어그램으로 표현하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant U as 사용자
    participant S as Spring Security
    participant G as Google Authorization Server
    participant R as Google UserInfo

    U->>S: GET /oauth2/authorization/google

    S->>S: ClientRegistration 조회
    S->>S: Authorization Request 생성
    S->>S: state 및 인증 요청 정보 저장

    S-->>U: 구글 인증 서버로 Redirect

    U->>G: 구글 로그인 요청
    G-->>U: 로그인 및 동의 화면

    U->>G: 계정 인증 및 동의

    G-->>U: Authorization Code 발급
    U->>S: Callback URL 요청

    S->>S: state 검증

    S->>G: Authorization Code로 토큰 요청

    G-->>S: Access Token 및 ID Token

    S->>S: ID Token 검증

    opt 추가 사용자 정보 조회
        S->>R: Access Token 전달
        R-->>S: 사용자 정보 반환
    end

    S->>S: OAuth2/OIDC 인증 객체 생성

    S-->>U: 로그인 성공 후속 처리
```

구글에서는 OpenID Connect를 지원하므로 ID Token을 활용한 사용자 인증이 가능합니다.

Spring Security는 인증에 필요한 정보를 검증하고 사용자 인증 객체를 생성합니다.

다만 추가적인 사용자 정보 조회 여부와 구체적인 처리 흐름은 Spring Security 설정에 따라 달라질 수 있습니다.

#### 3. Google OAuth2 Client 설정의 내부 구조

Spring Boot의 설정 파일에 등록된 OAuth2 Client 정보는 내부적으로 `ClientRegistration` 객체로 구성됩니다.

이러한 정보는 `ClientRegistrationRepository`에서 관리됩니다.

```mermaid
flowchart TD
    A["application.properties"] --> B["OAuth2 Client 설정 바인딩"]

    B --> C["ClientRegistrationRepository"]

    C --> D["Naver ClientRegistration"]
    C --> E["Google ClientRegistration"]

    D --> F["Naver Provider Details"]
    E --> G["Google Provider Details"]

    G --> H["CommonOAuth2Provider 기본 설정"]
```

이 구조가 중요한 이유는 새로운 소셜 로그인 제공자를 추가할 때마다 인증 시스템을 처음부터 구현할 필요가 없기 때문입니다.

각 제공자의 등록 정보를 관리하고, 공통 OAuth2 로그인 처리 구조를 재사용할 수 있습니다.

---

### 실무에서의 활용

#### 1. 구글 사용자 식별에는 sub를 활용한다

구글 OpenID Connect에서는 `sub`라는 클레임을 제공합니다.

`sub`는 구글 계정의 고유한 식별자입니다.

예를 들어 다음과 같은 사용자 정보가 있다고 가정하겠습니다.

```json
{
  "sub": "123456789012345678901",
  "name": "홍길동",
  "given_name": "길동",
  "family_name": "홍",
  "picture": "https://example.com/profile.jpg",
  "email": "example@gmail.com",
  "email_verified": true
}
```

위 JSON은 구조를 설명하기 위한 예시입니다.

자체 서비스에서 사용자를 식별할 때는 이메일보다 `sub`를 사용하는 것이 적절합니다.

이메일은 변경될 수 있으며, 동일한 사용자가 여러 이메일을 사용할 수도 있기 때문입니다.

#### 2. 네이버와 구글의 사용자 식별자를 구분한다

여러 소셜 로그인 제공자를 사용하는 경우에는 각 제공자의 사용자 ID를 구분해야 합니다.

예를 들어 다음과 같은 구조를 사용할 수 있습니다.

```text
provider = GOOGLE
provider_user_id = 123456789012345678901
```

```text
provider = NAVER
provider_user_id = 987654321
```

두 사용자의 자체 회원 정보가 같더라도 외부 소셜 계정은 서로 다른 계정입니다.

따라서 `provider`와 `provider_user_id`를 조합하여 소셜 계정을 식별하도록 구성하는 것이 좋습니다.

#### 3. Client Secret을 소스 코드에서 분리한다

Client Secret은 구글이 발급한 클라이언트 인증 정보입니다.

따라서 실제 운영 환경에서 다음과 같이 직접 값을 작성하는 것은 피하는 것이 좋습니다.

```properties
spring.security.oauth2.client.registration.google.client-secret=REAL_SECRET
```

대신 다음과 같이 환경 변수를 사용할 수 있습니다.

```properties
spring.security.oauth2.client.registration.google.client-secret=${GOOGLE_CLIENT_SECRET}
```

운영 환경에서는 Secret Manager와 같은 별도의 비밀 정보 관리 시스템을 사용하는 것도 고려할 수 있습니다.

#### 4. 개발 환경과 운영 환경을 분리한다

로컬 개발 환경에서는 다음과 같은 Redirect URI를 사용할 수 있습니다.

```text
http://localhost:8080/login/oauth2/code/google
```

반면 운영 환경에서는 실제 서비스 도메인을 사용합니다.

```text
https://api.example.com/login/oauth2/code/google
```

이때 Google Cloud Console에 등록된 Redirect URI 역시 운영 환경과 일치해야 합니다.

특히 운영 환경에서는 HTTPS를 사용하는 것이 기본입니다.

프록시 또는 로드 밸런서 뒤에서 애플리케이션을 실행한다면 외부 요청의 호스트와 프로토콜이 Spring Boot에 정확하게 전달되도록 설정해야 합니다.

#### 5. redirect_uri_mismatch 오류에 대응한다

구글 OAuth2 로그인에서 자주 발생하는 오류 중 하나가 다음 오류입니다.

```text
Error 400: redirect_uri_mismatch
```

이 오류는 구글에 전달된 Redirect URI가 Google Cloud Console에 등록된 URI와 일치하지 않을 때 발생합니다.

대표적으로 다음과 같은 원인이 있습니다.

```text
등록된 URI

http://localhost:8080/login/oauth2/code/google
```

```text
실제 요청 URI

http://localhost:8081/login/oauth2/code/google
```

포트가 다르기 때문에 오류가 발생할 수 있습니다.

또한 HTTP와 HTTPS의 차이, 경로 오타, 대소문자 차이, 마지막 슬래시 유무도 확인해야 합니다.

#### 6. 테스트 사용자 제한을 확인한다

Google Cloud Console에서 OAuth2 애플리케이션을 테스트 상태로 구성했다면 테스트 사용자 설정을 확인해야 합니다.

허용되지 않은 구글 계정으로 로그인하면 접근이 거부될 수 있습니다.

따라서 인증 오류가 발생했을 때는 서버 코드뿐 아니라 Google Auth Platform의 Audience 설정도 함께 확인해야 합니다.

서비스를 일반 사용자에게 공개할 때는 앱 게시 상태와 필요한 검수 절차를 확인해야 합니다.

#### 7. 불필요한 Scope를 요청하지 않는다

OAuth2 Scope는 외부 서비스에 요청하는 접근 권한의 범위입니다.

구글 소셜 로그인을 위해 기본적인 계정 정보만 필요한 경우 다음 정도의 Scope로 시작할 수 있습니다.

```text
openid
profile
email
```

반대로 Google Drive, Gmail, Calendar 등의 데이터를 사용하지 않는다면 관련 Scope를 불필요하게 요청하지 않는 것이 좋습니다.

이러한 권한은 민감한 사용자 데이터에 접근할 수 있으며, 경우에 따라 추가적인 검수 절차가 필요할 수 있습니다.

#### 8. 자체 JWT와 구글 토큰을 분리한다

구글 인증을 통해 발급받은 Access Token이나 ID Token을 자체 서비스의 JWT와 동일하게 취급해서는 안 됩니다.

각 토큰은 발급 주체와 목적이 다릅니다.

| 토큰 | 용도 |
|---|---|
| Google Access Token | 구글 API 접근 |
| Google ID Token | 구글 계정 사용자 인증 정보 |
| 자체 Access JWT | 자체 서비스 API 인증 |
| 자체 Refresh Token | 자체 인증 토큰 갱신 |

자체 JWT를 사용하는 서비스라면 구글 인증 결과를 검증한 후 자체 인증 정책에 따라 JWT를 발급하는 구조를 고려할 수 있습니다.

#### 9. Stateless 인증 구조에서는 OAuth2 state 관리에 주의한다

JWT 기반 서비스에서는 일반적으로 서버 세션 사용을 최소화하는 Stateless 인증 구조를 고려합니다.

하지만 OAuth2 Authorization Code 인증 과정에서는 로그인 요청과 응답의 연관성을 검증하기 위한 임시 상태 정보가 필요합니다.

Spring Security는 기본적으로 OAuth2 인증 요청 정보를 세션에 저장하는 방식을 사용할 수 있습니다.

따라서 애플리케이션에서 무조건적인 Stateless 설정을 적용하면 OAuth2 로그인 과정에서 인증 요청 정보를 찾지 못하는 문제가 발생할 수 있습니다.

이러한 환경에서는 OAuth2 인증 과정의 상태 정보를 어디에 저장할지 별도로 설계해야 합니다.

세션을 사용하거나, 필요한 정보를 안전하게 보호한 쿠키 또는 별도의 저장소를 활용하는 방식 등을 고려할 수 있습니다.

#### 10. Google OIDC 사용자 정보는 별도의 계층에서 변환한다

구글과 네이버는 서로 다른 사용자 정보 구조를 사용합니다.

따라서 여러 소셜 로그인을 통합하는 서비스에서는 제공자별 응답을 공통 모델로 변환하는 구조가 유리합니다.

예를 들어 다음과 같은 공통 모델을 사용할 수 있습니다.

```java
public record OAuth2UserInfo(
        String provider,
        String providerUserId,
        String name,
        String email
) {
}
```

구글에서는 `sub`를 `providerUserId`로 사용할 수 있습니다.

네이버에서는 `response.id`를 `providerUserId`로 사용할 수 있습니다.

이렇게 정규화하면 자체 회원 처리 로직이 특정 소셜 로그인 제공자의 응답 구조에 직접 의존하지 않도록 구성할 수 있습니다.

다만 구글의 `openid` 인증 흐름에서는 일반 OAuth2 사용자 서비스가 아닌 OIDC 사용자 처리 흐름이 사용될 수 있으므로, 커스텀 사용자 정보 로직을 작성할 때는 `OidcUserService`와 `OAuth2UserService`의 역할을 구분해야 합니다.

#### 11. OAuth2 로그인 성공과 자체 로그인 완료를 구분한다

구글 인증에 성공했다고 해서 자체 서비스의 로그인 처리까지 모두 완료된 것은 아닙니다.

일반적으로 다음과 같은 후속 작업이 필요할 수 있습니다.

```text
구글 인증 성공
    |
    v
사용자 정보 획득
    |
    v
자체 회원 조회
    |
    v
기존 회원 또는 신규 회원 판단
    |
    v
회원 정보 등록 및 갱신
    |
    v
자체 JWT 발급
    |
    v
서비스 로그인 완료
```

이 과정에서는 회원가입 정책, 중복 계정 처리, 권한 관리, 토큰 저장 및 갱신 등의 문제를 추가로 고려해야 합니다.

따라서 OAuth2 Client 설정을 완료하는 단계와 실제 로그인 시스템을 완성하는 단계를 구분해야 합니다.

#### 12. 구글 로그인 기능을 단계별로 검증한다

소셜 로그인 기능을 구현할 때는 모든 인증 과정을 한 번에 검증하기보다 단계별로 확인하는 것이 좋습니다.

대표적으로 다음 항목을 확인할 수 있습니다.

| 확인 항목 | 검증 내용 |
|---|---|
| Client Registration | 구글 Client ID와 Client Secret이 정상적으로 등록되었는가 |
| 로그인 요청 | `/oauth2/authorization/google`로 접근할 수 있는가 |
| 구글 인증 | 구글 로그인 및 동의 화면으로 이동하는가 |
| Redirect URI | 인증 완료 후 등록한 Callback 주소로 이동하는가 |
| Authorization Code | 인증 코드가 정상적으로 전달되는가 |
| Token Exchange | Access Token 및 ID Token을 정상적으로 발급받는가 |
| 사용자 정보 | 구글 사용자 식별 정보를 정상적으로 확보하는가 |
| 자체 인증 | 회원 조회 및 자체 JWT 발급이 정상적으로 처리되는가 |

이번 설정 단계에서는 특히 OAuth2 Client 등록과 구글 인증 화면으로의 이동 여부를 우선 확인할 수 있습니다.

이후 사용자 정보 처리와 자체 JWT 발급 로직을 완성하면서 나머지 과정을 검증하면 됩니다.

---

### 정리

Spring Security OAuth2 Client를 이용한 구글 소셜 로그인은 Google Cloud Console에서 OAuth2 애플리케이션을 등록하는 과정부터 시작합니다.

먼저 Google Cloud 프로젝트를 생성하고 OAuth 동의 화면을 구성해야 합니다.

이후 OAuth2 Client를 생성하고 Authorized Redirect URI를 설정합니다.

클라이언트 등록이 완료되면 구글에서 발급한 Client ID와 Client Secret을 Spring Boot 애플리케이션에 등록합니다.

이번 설정에서 가장 중요한 부분은 **구글이 Spring Security에서 기본적으로 지원하는 OAuth2 제공자라는 점**입니다.

네이버와 달리 구글은 `CommonOAuth2Provider`를 통해 기본 Provider 정보가 제공되므로, 별도의 Provider 엔드포인트를 직접 설정하지 않아도 됩니다.

또한 OpenID Connect를 지원하므로 `openid`, `profile`, `email` Scope를 활용하여 사용자 인증과 기본 프로필 정보를 처리할 수 있습니다.

최종적으로 다음과 같은 설정을 통해 구글 OAuth2 Client의 기본 환경을 구성할 수 있습니다.

```properties
# Google OAuth2 Client

spring.security.oauth2.client.registration.google.client-name=google

spring.security.oauth2.client.registration.google.client-id=${GOOGLE_CLIENT_ID}

spring.security.oauth2.client.registration.google.client-secret=${GOOGLE_CLIENT_SECRET}

spring.security.oauth2.client.registration.google.redirect-uri={baseUrl}/login/oauth2/code/{registrationId}

spring.security.oauth2.client.registration.google.authorization-grant-type=authorization_code

spring.security.oauth2.client.registration.google.scope=openid,profile,email
```

이후 다음 주소로 로그인 요청을 시작할 수 있습니다.

```text
http://localhost:8080/oauth2/authorization/google
```

다만 이 설정만으로 자체 회원 관리 및 JWT 인증까지 완성되는 것은 아닙니다.

실제 서비스에서는 구글 인증 결과를 바탕으로 자체 회원을 식별하고, 로그인 성공 이후의 인증 처리와 JWT 발급 로직을 추가로 구현해야 합니다.

#### 한 줄 요약

**Spring Security OAuth2 Client에서 구글 소셜 로그인을 사용하려면 Google Cloud Console에 OAuth2 애플리케이션을 등록하고 Client ID, Client Secret, Redirect URI를 설정해야 하며, 구글은 Spring Security의 기본 OAuth2 제공자로 지원되므로 별도의 Provider 설정 없이 연동할 수 있습니다.**
