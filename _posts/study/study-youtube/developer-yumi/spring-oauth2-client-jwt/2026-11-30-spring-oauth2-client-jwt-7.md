---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 7. 네이버 소셜 로그인 신청
date: '2026-11-30 00:00:01 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 7. 네이버 소셜 로그인 신청
[https://youtu.be/fNEtoPmgUHs?si=jzuJlrqA7sNn1AiB](https://youtu.be/fNEtoPmgUHs?si=jzuJlrqA7sNn1AiB)

# 스프링 OAuth2 클라이언트 JWT - 7. 네이버 소셜 로그인 신청
{:toc}

---

### Spring Security OAuth2 Client - 네이버 소셜 로그인 신청 및 환경 설정

Spring Security에서 OAuth2 Client를 활용하면 Google, Naver, Kakao와 같은 외부 인증 서비스를 이용해 소셜 로그인 기능을 구현할 수 있습니다.

외부 인증 서비스를 활용하면 사용자는 별도의 회원가입 절차 없이 기존 계정으로 서비스를 이용할 수 있습니다. 서비스 개발자는 비밀번호 인증 시스템을 직접 관리하는 부담을 줄이고, 외부 인증 결과를 바탕으로 자체 회원 관리 및 인증 체계를 구성할 수 있습니다.

다만 소셜 로그인은 단순히 Spring Security 의존성을 추가하는 것만으로 완성되지 않습니다.

각 OAuth2 제공자에 애플리케이션을 등록하고, 발급받은 인증 정보를 Spring Boot 애플리케이션에 설정해야 합니다.

이번에는 **네이버 개발자센터에서 OAuth2 애플리케이션을 등록하고, Spring Security OAuth2 Client와 연동하기 위한 환경을 구성하는 과정**을 살펴보겠습니다.

---

### 개념

#### 1. 네이버 소셜 로그인과 OAuth2 Client

네이버 소셜 로그인은 OAuth 2.0 인증 흐름을 활용하여 사용자가 네이버 계정으로 로그인하고, 해당 사용자의 정보를 외부 서비스에서 이용할 수 있도록 제공하는 기능입니다.

Spring Boot 애플리케이션은 네이버에서 제공하는 인증 기능을 이용하기 위해 OAuth2 Client 역할을 수행합니다.

OAuth2 로그인 과정에는 다음과 같은 구성요소가 등장합니다.

| 구성요소 | 역할 | 네이버 로그인 예시 |
|---|---|---|
| Resource Owner | 인증 및 정보 제공에 동의하는 사용자 | 네이버 계정을 가진 사용자 |
| Client | 외부 인증 서버를 사용하는 애플리케이션 | Spring Boot 서버 |
| Authorization Server | 사용자를 인증하고 인가 코드를 발급하는 서버 | 네이버 인증 서버 |
| Resource Server | 접근 토큰을 통해 보호된 사용자 정보를 제공하는 서버 | 네이버 프로필 API |
| Authorization Code | 접근 토큰 발급을 위한 임시 코드 | 네이버 로그인 성공 후 발급되는 code |
| Access Token | 보호된 API 호출에 사용하는 토큰 | 네이버 사용자 정보 조회용 토큰 |
| Redirect URI | 인증 결과를 전달받는 클라이언트 주소 | `/login/oauth2/code/naver` |

여기에서 중요한 점은 **Spring Boot 애플리케이션이 네이버에 직접 사용자 비밀번호를 전달하지 않는다는 것**입니다.

사용자는 네이버에서 직접 인증을 수행하고, Spring Boot 애플리케이션은 인증 완료 후 전달받은 Authorization Code를 이용해 접근 토큰을 발급받습니다.

이후 접근 토큰을 사용해 사용자 정보를 조회할 수 있습니다.

#### 2. OAuth2 인증과 JWT 인증의 차이

OAuth2와 JWT는 서로 관련이 있지만 동일한 개념은 아닙니다.

OAuth2는 외부 서비스로부터 접근 권한을 얻기 위한 프로토콜이고, JWT는 정보를 안전하게 전달하기 위한 토큰 형식입니다.

네이버 로그인을 통해 발급받는 Access Token과 자체 서비스에서 발급하는 JWT는 목적이 다를 수 있습니다.

| 구분 | 네이버 OAuth2 Access Token | 자체 서비스 JWT |
|---|---|---|
| 발급 주체 | 네이버 인증 서버 | 자체 서비스 인증 시스템 |
| 주요 목적 | 네이버 API 접근 | 자체 서비스 API 인증 |
| 검증 주체 | 네이버 서비스 | 자체 서버 또는 API Gateway |
| 사용자 식별 | 네이버 사용자 정보 조회 | JWT에 포함된 클레임 활용 |
| 발급 시점 | 네이버 OAuth2 인증 과정 | 자체 서비스 로그인 처리 완료 후 |

예를 들어 네이버 로그인을 완료한 사용자가 자체 서비스의 상품 조회 API에 접근한다고 가정하겠습니다.

서비스는 네이버 사용자 정보를 바탕으로 자체 회원을 식별한 다음, 자체 JWT를 발급하도록 구성할 수 있습니다.

이렇게 발급한 JWT는 이후 자체 API 요청을 인증하는 데 사용됩니다.

단, 네이버 로그인 설정만 완료했다고 해서 JWT 발급 기능까지 자동으로 만들어지는 것은 아닙니다.

**OAuth2 로그인과 자체 JWT 발급은 별도의 구현 단계라는 점을 구분해야 합니다.**

---

### 왜 사용하는가?

#### 1. 외부 인증 시스템을 활용하여 인증 부담 감소

일반적인 자체 로그인 시스템에서는 사용자의 비밀번호를 관리하고, 비밀번호 검증과 계정 복구 기능 등을 직접 구현해야 합니다.

반면 소셜 로그인에서는 사용자가 이미 사용 중인 네이버 계정을 활용합니다.

이를 통해 자체 서비스는 비밀번호 인증 기능의 일부를 외부 인증 시스템에 위임할 수 있습니다.

물론 자체 회원 관리, 권한 부여, 탈퇴 처리, 세션 또는 JWT 관리와 같은 책임까지 사라지는 것은 아닙니다.

#### 2. 사용자 로그인 과정 단순화

사용자가 서비스마다 별도의 계정을 생성하는 과정은 회원가입 이탈을 유발할 수 있습니다.

소셜 로그인을 적용하면 사용자는 익숙한 네이버 계정으로 인증하고 서비스 이용을 시작할 수 있습니다.

기존에 네이버 로그인 상태가 유지되고 있다면 인증 과정이 더욱 간편해질 수도 있습니다.

#### 3. 여러 소셜 로그인 제공자에 대응

Spring Security OAuth2 Client는 OAuth2 제공자별 설정을 구분하여 관리할 수 있습니다.

예를 들어 다음과 같이 여러 소셜 로그인 제공자를 등록할 수 있습니다.

```text
Spring Boot Application
    |
    |-- Google OAuth2 Client
    |
    |-- Naver OAuth2 Client
    |
    |-- Kakao OAuth2 Client
```

각 제공자는 서로 다른 인증 URL, 토큰 URL, 사용자 정보 API를 사용합니다.

하지만 Spring Security는 이러한 설정을 `ClientRegistration`이라는 공통 모델로 관리합니다.

따라서 소셜 로그인 제공자를 추가할 때 기존 인증 흐름을 최대한 재사용할 수 있습니다.

---

### 주요 특징

#### 1. 네이버 OAuth2 Client는 별도의 등록 과정이 필요하다

Spring Security는 Google, GitHub 등 일부 제공자의 기본 설정을 지원합니다.

반면 네이버는 인증 및 토큰 발급 엔드포인트 등을 직접 설정해야 합니다.

이를 위해 다음 두 가지 구성을 사용합니다.

```properties
spring.security.oauth2.client.registration.naver.*
spring.security.oauth2.client.provider.naver.*
```

`registration`과 `provider`는 비슷해 보이지만 역할이 다릅니다.

| 구분 | registration | provider |
|---|---|---|
| 목적 | 클라이언트 애플리케이션 등록 정보 | 외부 OAuth2 제공자 정보 |
| Client ID | 설정 | 설정하지 않음 |
| Client Secret | 설정 | 설정하지 않음 |
| Redirect URI | 설정 | 설정하지 않음 |
| Authorization URI | 설정하지 않음 | 설정 |
| Token URI | 설정하지 않음 | 설정 |
| User Info URI | 설정하지 않음 | 설정 |

`registration`은 우리 애플리케이션이 네이버에 어떤 클라이언트로 등록되어 있는지 정의합니다.

`provider`는 네이버의 인증 서버와 사용자 정보 서버에 어떻게 접근할 것인지 정의합니다.

#### 2. Authorization Code Grant 방식 사용

네이버 로그인은 Authorization Code Grant 방식을 사용할 수 있습니다.

이 방식에서는 사용자가 네이버 로그인을 완료하면 Spring Boot 애플리케이션으로 Authorization Code가 전달됩니다.

이후 Spring Security OAuth2 Client가 해당 코드를 네이버의 토큰 발급 API에 전달하여 Access Token을 발급받습니다.

인가 코드를 사용하는 이유는 인증 결과를 받은 이후 별도의 토큰 발급 단계를 거치도록 하기 위해서입니다.

일반적인 서버 기반 웹 애플리케이션에서는 이러한 과정을 통해 Client Secret을 서버 측에서 보호할 수 있습니다.

#### 3. 로그인 요청과 Callback 요청을 구분

Spring Security OAuth2 Client는 기본적으로 로그인 요청을 시작하는 경로와 인증 결과를 수신하는 경로를 구분합니다.

```text
로그인 요청

/oauth2/authorization/naver
```

```text
인증 결과 수신

/login/oauth2/code/naver
```

첫 번째 경로는 네이버 인증 서버로 이동하기 위한 시작점입니다.

두 번째 경로는 네이버 인증을 완료한 후 Authorization Code를 전달받는 주소입니다.

두 주소는 서로 다른 역할을 수행하므로 혼동하지 않아야 합니다.

---

### 예제

#### 1. 네이버 개발자센터 접속

네이버 소셜 로그인을 사용하려면 네이버 개발자센터에서 애플리케이션을 등록해야 합니다.

접속 주소는 다음과 같습니다.

```text
https://developers.naver.com/
```

네이버 계정으로 로그인한 뒤 다음 경로로 이동합니다.

```text
NAVER Developers
    |
    └── Application
            |
            └── 애플리케이션 등록
                    |
                    └── 네이버 로그인 API 선택
```

애플리케이션 등록 과정에서는 서비스 이름, 사용할 API, 제공받을 회원 정보, 서비스 환경 등을 지정합니다.

#### 2. 애플리케이션 이름 설정

애플리케이션 등록 화면에서 사용할 이름을 입력합니다.

개발 환경에서는 다음과 같은 이름을 사용할 수 있습니다.

```text
Spring OAuth2 Test
```

애플리케이션 이름은 개발자센터에서 등록한 서비스를 식별하는 데 사용됩니다.

또한 사용자에게 제공되는 정보 동의 화면에도 영향을 줄 수 있으므로, 실제 서비스를 운영할 때는 서비스 이름을 명확하게 설정하는 것이 좋습니다.

#### 3. 사용할 API 선택

애플리케이션 등록 과정에서 사용할 API를 선택합니다.

이번에는 네이버 소셜 로그인 기능을 사용하므로 **네이버 로그인 API**를 선택합니다.

이 과정에서 사용자 정보 제공 항목도 함께 설정할 수 있습니다.

대표적으로 다음과 같은 항목이 있습니다.

| 사용자 정보 | 설명 |
|---|---|
| 이름 | 사용자 이름 |
| 이메일 | 사용자 이메일 주소 |
| 별명 | 네이버 프로필 별명 |
| 프로필 이미지 | 사용자 프로필 이미지 |
| 휴대전화번호 | 사용자 연락처 |
| 생일 | 사용자 생일 |
| 성별 | 사용자 성별 |

이번에는 이름과 이메일을 사용하는 구성을 중심으로 진행하겠습니다.

```text
사용자 정보 제공 항목

이름: 사용
이메일: 사용
```

필요에 따라 다른 정보도 선택할 수 있지만, 실제 서비스에서 사용하지 않는 개인정보까지 요청하는 것은 피하는 것이 좋습니다.

또한 제공받는 정보는 사용자의 동의 상태와 네이버 정책에 영향을 받으므로 항상 모든 항목이 전달된다고 가정해서는 안 됩니다.

#### 4. 서비스 환경 설정

다음으로 네이버 로그인을 사용하는 애플리케이션의 실행 환경을 선택합니다.

Spring Boot 기반 웹 애플리케이션에서 네이버 로그인을 구현할 것이므로 PC 웹 환경을 선택합니다.

```text
환경: PC 웹
```

환경을 선택하면 서비스 URL과 Callback URL을 등록할 수 있습니다.

#### 5. 서비스 URL 설정

서비스 URL은 사용자가 접근하는 애플리케이션의 기본 주소입니다.

로컬 개발 환경에서 Spring Boot 애플리케이션이 8080 포트로 실행된다고 가정하겠습니다.

서비스 URL은 다음과 같이 설정합니다.

```text
http://localhost:8080
```

이 주소는 Spring Boot의 서버 실행 환경과 일치해야 합니다.

예를 들어 Spring Boot에서 다음과 같이 설정했다면,

```properties
server.port=8080
```

애플리케이션은 기본적으로 8080 포트에서 요청을 수신합니다.

서비스 URL과 실제 애플리케이션의 실행 환경이 일치하지 않으면 소셜 로그인 과정에서 오류가 발생할 수 있습니다.

#### 6. Callback URL 설정

Callback URL은 네이버 인증 서버가 인증 결과를 전달하는 주소입니다.

사용자가 네이버 로그인에 성공하면 네이버 인증 서버는 등록된 Callback URL로 사용자를 리다이렉트합니다.

Spring Security OAuth2 Client의 기본 Callback 경로는 다음과 같습니다.

```text
/login/oauth2/code/{registrationId}
```

여기에서 `{registrationId}`는 OAuth2 클라이언트를 구분하는 이름입니다.

네이버를 `naver`라는 이름으로 등록했다면 Callback URL은 다음과 같습니다.

```text
http://localhost:8080/login/oauth2/code/naver
```

이 주소를 네이버 개발자센터에 등록합니다.

Callback 요청에는 다음과 같은 파라미터가 포함될 수 있습니다.

```http
GET /login/oauth2/code/naver?code=AUTHORIZATION_CODE&state=STATE_VALUE HTTP/1.1
Host: localhost:8080
```

각 파라미터는 다음과 같은 의미를 가집니다.

| 파라미터 | 설명 |
|---|---|
| code | 접근 토큰 발급에 사용하는 Authorization Code |
| state | 인증 요청과 응답의 연관성을 검증하는 상태 값 |

`code`는 사용자가 인증에 성공했다는 사실을 바탕으로 발급되는 임시 코드입니다.

이 코드를 통해 네이버 Access Token을 발급받을 수 있습니다.

`state`는 인증 요청 위조 공격을 방지하는 데 사용됩니다.

인증 요청 시 생성한 state와 Callback 요청에 포함된 state가 일치하는지 검증해야 합니다.

Spring Security OAuth2 Login을 기본 방식으로 사용하면 이러한 인증 요청의 상태 관리와 검증을 프레임워크가 처리합니다.

#### 7. Client ID와 Client Secret 발급

애플리케이션 등록을 완료하면 네이버 개발자센터에서 클라이언트 인증 정보를 확인할 수 있습니다.

대표적으로 다음 두 가지 값이 발급됩니다.

```text
Client ID
Client Secret
```

각 값의 역할은 다음과 같습니다.

| 구분 | 설명 |
|---|---|
| Client ID | 네이버에 등록한 애플리케이션의 식별자 |
| Client Secret | 클라이언트 인증에 사용되는 비밀 정보 |

Client ID는 애플리케이션을 구분하는 값입니다.

Client Secret은 외부에 노출되지 않도록 보호해야 하는 값입니다.

따라서 운영 환경에서는 Client Secret을 소스 코드에 직접 작성하지 않는 것이 좋습니다.

이번에는 환경 변수를 통해 값을 관리하는 방식으로 설정하겠습니다.

---

#### 8. Spring Boot OAuth2 Client 의존성

Spring Boot에서 OAuth2 로그인을 구현하려면 Spring Security OAuth2 Client 의존성이 필요합니다.

Gradle을 사용하는 경우 다음과 같이 추가할 수 있습니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-security'
    implementation 'org.springframework.boot:spring-boot-starter-oauth2-client'
}
```

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-security | 인증, 인가 및 보안 필터 구성 |
| spring-boot-starter-oauth2-client | OAuth2 인증 요청, 토큰 교환, 사용자 정보 조회 지원 |

OAuth2 Client를 사용하면 개발자가 인증 서버에 직접 HTTP 요청을 구성하는 작업의 상당 부분을 Spring Security에 위임할 수 있습니다.

---

#### 9. application.properties 설정

이제 Spring Boot 애플리케이션에 네이버 OAuth2 Client 설정을 추가합니다.

설정 파일은 다음과 같습니다.

```text
src/main/resources/application.properties
```

네이버 OAuth2 Client 설정은 다음과 같이 구성합니다.

```properties
# Naver OAuth2 Client Registration
spring.security.oauth2.client.registration.naver.client-name=naver
spring.security.oauth2.client.registration.naver.client-id=${NAVER_CLIENT_ID}
spring.security.oauth2.client.registration.naver.client-secret=${NAVER_CLIENT_SECRET}
spring.security.oauth2.client.registration.naver.redirect-uri=http://localhost:8080/login/oauth2/code/naver
spring.security.oauth2.client.registration.naver.authorization-grant-type=authorization_code
spring.security.oauth2.client.registration.naver.scope=name,email

# Naver OAuth2 Provider
spring.security.oauth2.client.provider.naver.authorization-uri=https://nid.naver.com/oauth2.0/authorize
spring.security.oauth2.client.provider.naver.token-uri=https://nid.naver.com/oauth2.0/token
spring.security.oauth2.client.provider.naver.user-info-uri=https://openapi.naver.com/v1/nid/me
spring.security.oauth2.client.provider.naver.user-name-attribute=response
```

위 설정에서 Client ID와 Client Secret은 환경 변수로 주입하도록 구성했습니다.

```properties
spring.security.oauth2.client.registration.naver.client-id=${NAVER_CLIENT_ID}
spring.security.oauth2.client.registration.naver.client-secret=${NAVER_CLIENT_SECRET}
```

Spring Boot는 애플리케이션 실행 시 환경 변수에서 값을 조회하여 설정에 반영합니다.

환경 변수가 없다면 해당 설정 값을 해석하지 못해 애플리케이션 시작 과정에서 오류가 발생할 수 있습니다.

개발 환경에서는 운영체제의 환경 변수나 IDE 실행 설정을 활용할 수 있습니다.

---

#### 10. Registration 설정 상세 분석

`registration`은 Spring Boot 애플리케이션에 등록하는 OAuth2 Client의 정보를 정의합니다.

##### client-name

```properties
spring.security.oauth2.client.registration.naver.client-name=naver
```

OAuth2 클라이언트를 표시할 때 사용하는 이름입니다.

Spring Security가 기본 로그인 화면을 제공하는 경우 해당 이름을 화면에 표시할 수 있습니다.

##### client-id

```properties
spring.security.oauth2.client.registration.naver.client-id=${NAVER_CLIENT_ID}
```

네이버 개발자센터에서 발급받은 Client ID를 설정합니다.

네이버 인증 서버는 이 값을 사용하여 어떤 애플리케이션에서 인증을 요청했는지 식별합니다.

##### client-secret

```properties
spring.security.oauth2.client.registration.naver.client-secret=${NAVER_CLIENT_SECRET}
```

네이버에서 발급받은 Client Secret을 설정합니다.

클라이언트 인증이 필요한 요청에서 사용되므로 외부에 노출되지 않도록 관리해야 합니다.

##### redirect-uri

```properties
spring.security.oauth2.client.registration.naver.redirect-uri=http://localhost:8080/login/oauth2/code/naver
```

네이버 로그인 완료 후 인증 결과를 전달받을 주소입니다.

네이버 개발자센터에 등록한 Callback URL과 일치해야 합니다.

Spring Security에서는 다음과 같은 템플릿 방식으로도 설정할 수 있습니다.

```properties
spring.security.oauth2.client.registration.naver.redirect-uri={baseUrl}/login/oauth2/code/{registrationId}
```

여기에서 `{baseUrl}`은 클라이언트의 기본 URL을 나타내고, `{registrationId}`는 등록된 OAuth2 클라이언트의 식별자를 나타냅니다.

이 방식을 사용하면 환경에 따라 기본 URL이 달라지는 상황에서도 설정을 재사용하기 편리합니다.

다만 프록시나 로드 밸런서 뒤에서 실행되는 경우에는 외부 요청의 호스트, 프로토콜, 포트가 올바르게 전달되도록 구성해야 합니다.

##### authorization-grant-type

```properties
spring.security.oauth2.client.registration.naver.authorization-grant-type=authorization_code
```

OAuth2 인증 방식으로 Authorization Code Grant를 사용하도록 지정합니다.

사용자가 네이버 로그인을 완료하면 인가 코드를 받고, 해당 코드로 접근 토큰을 발급받는 방식입니다.

##### scope

```properties
spring.security.oauth2.client.registration.naver.scope=name,email
```

OAuth2 Client가 요청하도록 구성한 권한 범위입니다.

`name`과 `email`은 이름과 이메일 정보를 사용하려는 의도를 나타냅니다.

다만 네이버에서 실제 제공되는 회원 정보는 개발자센터에 등록한 제공 정보 항목과 사용자의 동의 상태에 따라 결정됩니다.

따라서 `scope`를 설정했다고 해서 사용자의 이름과 이메일이 반드시 반환되는 것은 아닙니다.

네이버와 같은 제공자는 일반적인 OAuth2 권한 범위 처리 방식과 자체 개인정보 제공 동의 정책이 다를 수 있으므로, 실제 응답 정보를 기준으로 검증해야 합니다.

---

#### 11. Provider 설정 상세 분석

`provider`는 외부 OAuth2 인증 서버에 대한 정보를 정의합니다.

##### authorization-uri

```properties
spring.security.oauth2.client.provider.naver.authorization-uri=https://nid.naver.com/oauth2.0/authorize
```

네이버 인증을 요청하는 엔드포인트입니다.

사용자가 네이버 로그인을 시작하면 Spring Security는 필요한 인증 요청 파라미터를 구성하고, 사용자의 브라우저를 해당 주소로 이동시킵니다.

대표적인 요청 파라미터는 다음과 같습니다.

```text
response_type=code
client_id=CLIENT_ID
redirect_uri=CALLBACK_URL
state=STATE_VALUE
```

이러한 값들은 OAuth2 인증 요청 과정에서 사용됩니다.

##### token-uri

```properties
spring.security.oauth2.client.provider.naver.token-uri=https://nid.naver.com/oauth2.0/token
```

Authorization Code를 Access Token으로 교환하기 위한 엔드포인트입니다.

네이버 인증 서버에서 발급받은 인가 코드를 사용하여 토큰을 요청합니다.

토큰 발급 요청에 사용하는 주요 정보는 다음과 같습니다.

```text
grant_type=authorization_code
client_id=CLIENT_ID
client_secret=CLIENT_SECRET
code=AUTHORIZATION_CODE
state=STATE_VALUE
```

인가 코드는 일반적으로 한 번 사용하면 다시 사용할 수 없습니다.

또한 토큰 발급 요청의 클라이언트 인증 방식은 제공자 요구사항에 맞아야 합니다.

필요하다면 Spring Security의 `client-authentication-method` 설정을 통해 클라이언트 인증 방식을 명시할 수 있습니다.

##### user-info-uri

```properties
spring.security.oauth2.client.provider.naver.user-info-uri=https://openapi.naver.com/v1/nid/me
```

네이버 사용자 정보를 조회하는 API 엔드포인트입니다.

네이버 Access Token 발급이 완료되면 해당 토큰을 이용해 사용자 정보를 조회할 수 있습니다.

HTTP 요청은 다음과 같은 형태입니다.

```http
GET /v1/nid/me HTTP/1.1
Host: openapi.naver.com
Authorization: Bearer ACCESS_TOKEN
```

`Authorization` 헤더에 Access Token을 포함하여 요청합니다.

인증에 성공하고 해당 정보에 대한 접근 권한이 있다면 사용자 정보를 JSON 형식으로 받을 수 있습니다.

##### user-name-attribute

```properties
spring.security.oauth2.client.provider.naver.user-name-attribute=response
```

Spring Security에서 사용자 식별을 위해 참조할 OAuth2 사용자 속성 이름을 지정합니다.

네이버의 사용자 정보 응답은 다음과 같은 구조를 가지고 있습니다.

```json
{
  "resultcode": "00",
  "message": "success",
  "response": {
    "id": "123456789",
    "name": "홍길동",
    "email": "example@naver.com"
  }
}
```

위 JSON은 구조를 설명하기 위한 예시입니다.

네이버는 실제 사용자 정보를 `response` 객체 안에 담아 반환합니다.

따라서 다음과 같이 설정합니다.

```properties
spring.security.oauth2.client.provider.naver.user-name-attribute=response
```

하지만 여기에는 주의할 점이 있습니다.

`response`는 실제 사용자 ID가 아니라 사용자 정보들을 담고 있는 객체입니다.

실제 사용자 식별자로 활용해야 할 값은 다음과 같습니다.

```text
response.id
```

따라서 자체 회원 관리 시스템에서는 사용자 정보를 추가로 가공하여 `response.id`를 식별자로 사용하는 것이 적절합니다.

Spring Security의 기본 사용자 정보 처리만으로는 중첩된 객체 내부의 `id`를 최종 사용자 식별자로 자동 변환하지 않으므로, 필요한 경우 별도의 `OAuth2UserService`에서 사용자 정보를 정규화해야 합니다.

---

#### 12. 네이버 로그인 요청

설정이 완료되었다면 Spring Boot 애플리케이션을 실행합니다.

이후 브라우저에서 다음 주소로 접근합니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

이 주소는 Spring Security OAuth2 Client의 기본 로그인 요청 경로입니다.

요청 흐름은 다음과 같습니다.

```text
브라우저
   |
   | GET /oauth2/authorization/naver
   v
Spring Security OAuth2 Client
   |
   | 인증 요청 생성
   v
네이버 인증 서버
   |
   | 네이버 로그인 및 정보 제공 동의
   v
Callback URL
   |
   | Authorization Code 전달
   v
Spring Security OAuth2 Client
```

브라우저에서 로그인 요청을 보내면 네이버 로그인 화면으로 이동합니다.

사용자는 네이버 계정으로 로그인하고, 필요한 사용자 정보 제공에 동의할 수 있습니다.

이후 네이버 인증 서버는 등록된 Callback URL로 인증 결과를 전달합니다.

단, 현재까지 구성한 내용은 네이버 OAuth2 Client 등록과 환경 설정이 중심입니다.

자체 회원 저장, 로그인 성공 처리, 자체 JWT 발급 등 후속 기능이 완성되지 않은 상태에서는 로그인 이후 정상적인 서비스 화면으로 연결되지 않을 수 있습니다.

또한 OAuth2 Login을 처리하는 Security 설정이 아직 구성되지 않았다면 인증 요청 자체가 정상적으로 실행되지 않을 수도 있습니다.

---

### 구조

#### 1. 네이버 OAuth2 로그인 전체 아키텍처

네이버 소셜 로그인 과정은 다음과 같이 구성할 수 있습니다.

```mermaid
flowchart TD
    A["사용자 브라우저"] --> B["Spring Boot 애플리케이션"]

    B --> C["Spring Security OAuth2 Client"]

    C --> D["네이버 인증 서버"]

    D --> E["네이버 로그인 및 정보 제공 동의"]

    E --> F["Authorization Code 발급"]

    F --> G["Spring Boot Callback URL"]

    G --> H["네이버 토큰 발급 API"]

    H --> I["Naver Access Token 발급"]

    I --> J["네이버 사용자 정보 API"]

    J --> K["사용자 정보 반환"]

    K --> L["자체 회원 식별 및 인증 처리"]
```

핵심은 Spring Boot 애플리케이션이 외부 OAuth2 인증 흐름을 처리하는 Client 역할을 수행한다는 점입니다.

네이버가 사용자 인증과 정보 제공을 담당하고, 자체 서비스는 전달받은 정보를 통해 내부 회원을 식별합니다.

#### 2. Spring Security 내부 처리 흐름

Spring Security OAuth2 Client를 사용하면 여러 인증 단계가 보안 필터를 통해 처리됩니다.

대표적으로 다음 두 필터가 OAuth2 로그인 과정에 관여합니다.

| 필터 | 역할 |
|---|---|
| OAuth2AuthorizationRequestRedirectFilter | OAuth2 인증 요청 생성 및 외부 인증 서버로 리다이렉트 |
| OAuth2LoginAuthenticationFilter | Callback 요청을 받아 OAuth2 로그인 인증 처리 |

요청 흐름을 조금 더 자세히 표현하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant U as 사용자
    participant C as Spring Security OAuth2 Client
    participant N as 네이버 인증 서버
    participant R as 네이버 사용자 정보 API

    U->>C: /oauth2/authorization/naver 요청
    C->>C: OAuth2 인증 요청 생성 및 상태 저장
    C-->>U: 네이버 인증 주소로 리다이렉트

    U->>N: 네이버 로그인 요청
    N-->>U: 로그인 및 정보 제공 동의
    U->>N: 인증 정보 및 동의 제출

    N-->>U: Callback URL로 리다이렉트
    U->>C: Authorization Code 및 state 전달

    C->>C: state 검증
    C->>N: Authorization Code로 토큰 요청
    N-->>C: Access Token 반환

    C->>R: Access Token으로 사용자 정보 요청
    R-->>C: 사용자 정보 반환

    C->>C: OAuth2 사용자 인증 처리
    C-->>U: 로그인 후속 처리
```

이 과정에서 `OAuth2LoginAuthenticationFilter`는 인가 코드를 처리하고, Spring Security의 OAuth2 인증 구성요소와 협력하여 토큰 교환 및 사용자 정보 조회를 진행합니다.

Spring Security가 이러한 과정을 처리하기 때문에 개발자는 인증 요청과 토큰 교환에 필요한 로직을 모두 직접 작성할 필요가 없습니다.

#### 3. OAuth2와 JWT를 함께 사용하는 구조

OAuth2 로그인을 통해 네이버 사용자 정보까지 조회했다면, 이후 자체 인증 체계와 연결할 수 있습니다.

예를 들어 JWT 기반 인증을 사용하는 서비스라면 다음과 같은 구조가 가능합니다.

```mermaid
flowchart TD
    A["네이버 로그인 성공"] --> B["네이버 사용자 정보 조회"]

    B --> C["자체 회원 조회"]

    C --> D{"기존 회원인가?"}

    D -->|Yes| E["기존 회원 정보 사용"]
    D -->|No| F["신규 회원 등록"]

    E --> G["자체 JWT 발급"]
    F --> G

    G --> H["클라이언트에 인증 결과 전달"]

    H --> I["자체 서비스 API 요청"]

    I --> J["JWT 검증"]

    J --> K["서비스 리소스 접근"]
```

여기서 네이버 Access Token과 자체 JWT는 용도가 다릅니다.

네이버 Access Token은 네이버의 사용자 정보 API에 접근하기 위해 사용합니다.

자체 JWT는 우리 애플리케이션의 인증 정보를 표현하고, 서비스 API 요청을 검증하는 데 사용할 수 있습니다.

이 구조는 OAuth2 로그인과 JWT 인증을 결합하는 대표적인 설계 예시입니다.

다만 자체 JWT 발급, 저장, 전달 및 검증 로직은 별도로 구현해야 합니다.

---

### 실무에서의 활용

#### 1. 사용자 식별은 이메일보다 제공자 ID를 우선 고려

소셜 로그인으로 전달받는 이메일은 사용자가 변경할 수 있으며, 항상 제공된다고 보장할 수도 없습니다.

따라서 이메일을 소셜 계정의 유일한 식별자로 사용하는 것은 적절하지 않을 수 있습니다.

네이버에서는 사용자 정보 API의 `response.id`를 사용자 식별에 사용할 수 있습니다.

서비스에서는 다음과 같은 값을 조합하여 소셜 계정을 식별하는 방식이 일반적입니다.

```text
provider = NAVER

provider_user_id = 123456789
```

데이터베이스에서는 다음과 같은 구조를 고려할 수 있습니다.

```sql
CREATE TABLE social_account (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    provider VARCHAR(20) NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uk_provider_user (
        provider,
        provider_user_id
    )
);
```

이 구조를 사용하면 여러 소셜 로그인 제공자를 통합하는 환경에서도 사용자 계정을 구분할 수 있습니다.

여기서 `user_id`는 자체 회원 시스템의 식별자이고, `provider_user_id`는 네이버와 같은 외부 제공자에서 발급한 식별자입니다.

외부 제공자의 사용자 ID를 자체 회원 테이블의 기본키로 직접 사용하는 것보다, 별도의 연동 테이블로 관리하는 방식이 확장에 유리합니다.

#### 2. Client Secret은 환경 변수 또는 Secret Manager로 관리

Client Secret은 인증에 사용되는 중요한 정보입니다.

다음과 같이 실제 값을 소스 코드에 직접 작성하는 방식은 피해야 합니다.

```properties
spring.security.oauth2.client.registration.naver.client-secret=REAL_SECRET_VALUE
```

대신 환경 변수를 사용할 수 있습니다.

```properties
spring.security.oauth2.client.registration.naver.client-secret=${NAVER_CLIENT_SECRET}
```

운영 환경에서는 클라우드 Secret Manager, Kubernetes Secret 등의 관리 수단도 고려할 수 있습니다.

Secret은 애플리케이션 로그나 예외 메시지에 출력되지 않도록 주의해야 합니다.

#### 3. Callback URL은 실제 서비스 환경과 일치해야 한다

개발 환경과 운영 환경에서는 서비스 도메인이 다릅니다.

예를 들어 개발 환경에서는 다음 주소를 사용할 수 있습니다.

```text
http://localhost:8080/login/oauth2/code/naver
```

운영 환경에서는 다음과 같은 주소를 사용합니다.

```text
https://api.example.com/login/oauth2/code/naver
```

각 환경의 Callback URL은 네이버 개발자센터에 등록된 정보와 일치하도록 관리해야 합니다.

운영 환경에서는 HTTPS를 사용하는 것이 기본입니다.

또한 로드 밸런서나 리버스 프록시가 있다면 Spring Boot가 외부 요청의 실제 프로토콜과 호스트를 올바르게 인식할 수 있어야 합니다.

#### 4. state 검증을 임의로 제거하지 않는다

OAuth2 인증 과정에서는 로그인 요청과 Callback 요청의 연관성을 검증해야 합니다.

이를 위해 state 값을 사용합니다.

Spring Security 기본 OAuth2 Login을 사용한다면 인증 요청 저장 및 state 검증을 프레임워크에 위임할 수 있습니다.

하지만 자체 구현 과정에서 인증 요청 저장소를 변경하거나 Stateless 구조를 구성할 때는 주의해야 합니다.

인증 요청의 상태를 서버 세션, 쿠키, 별도의 저장소 중 어디에 보관할 것인지 명확히 설계해야 합니다.

특히 JWT 기반 서비스라는 이유만으로 모든 세션 관련 기능을 제거하면 OAuth2 인증 과정에서 필요한 임시 상태 정보까지 사라질 수 있습니다.

#### 5. OAuth2 로그인 시작 요청은 브라우저에서 확인

OAuth2 로그인은 일반적인 JSON API 요청과 다르게 브라우저 리다이렉트를 포함합니다.

따라서 최초 로그인 요청의 정상 동작 여부는 브라우저에서 확인하는 것이 편리합니다.

```text
http://localhost:8080/oauth2/authorization/naver
```

정상적으로 설정되었다면 네이버 로그인 화면으로 이동합니다.

반면 Postman과 같은 API 클라이언트에서는 브라우저 기반 로그인 및 동의 흐름을 그대로 재현하기 어려울 수 있습니다.

#### 6. 사용자 정보 제공 항목은 최소화

네이버 개발자센터에서 이름, 이메일, 전화번호 등을 모두 선택할 수 있다고 해서 반드시 모든 정보를 요청해야 하는 것은 아닙니다.

실제 서비스에서 사용하지 않는 개인정보를 수집하면 보안 및 운영 부담이 증가합니다.

따라서 서비스 목적에 필요한 최소한의 정보를 요청하는 것이 적절합니다.

또한 사용자가 특정 정보 제공에 동의하지 않은 경우에도 서비스가 어떻게 동작할지 정의해야 합니다.

예를 들어 이메일이 없는 상태로 가입을 허용할 것인지, 추가 입력을 요청할 것인지 정책을 정할 수 있습니다.

#### 7. 네이버 사용자 정보 응답을 공통 모델로 변환

Google, Naver, Kakao는 사용자 정보를 반환하는 JSON 구조가 서로 다를 수 있습니다.

네이버의 경우 사용자 정보가 `response` 객체에 포함됩니다.

따라서 여러 소셜 로그인을 통합하는 서비스에서는 제공자별 응답을 공통 사용자 모델로 변환하는 것이 좋습니다.

예를 들어 다음과 같은 공통 구조를 사용할 수 있습니다.

```java
public record OAuth2UserInfo(
        String provider,
        String providerUserId,
        String name,
        String email
) {
}
```

네이버에서 전달받은 사용자 정보를 이 공통 모델로 변환하면 서비스의 회원가입 및 로그인 처리 로직이 특정 소셜 로그인 제공자의 응답 구조에 직접 의존하지 않도록 설계할 수 있습니다.

#### 8. 로그인 실패와 사용자 동의 거부를 구분

사용자가 네이버 로그인 과정에서 인증을 실패하거나 정보 제공 동의를 거부할 수 있습니다.

이 경우 정상적인 Authorization Code 대신 오류 정보가 전달될 수 있습니다.

따라서 로그인 실패를 하나의 서버 오류로만 처리하는 것은 적절하지 않습니다.

사용자의 명시적인 취소, 인증 실패, 설정 오류, 네이버 API 장애 등을 구분하여 처리하면 사용자 경험과 운영 대응력을 높일 수 있습니다.

#### 9. Access Token과 자체 JWT를 혼동하지 않는다

네이버에서 발급받은 Access Token은 자체 서비스의 JWT와 별개입니다.

네이버 사용자 정보 API를 호출할 때는 네이버가 발급한 Access Token을 사용해야 합니다.

자체 서비스 API에서는 서비스가 발급한 JWT를 사용하도록 구성할 수 있습니다.

두 토큰을 혼동하여 검증하거나 전달하면 인증 및 보안 문제가 발생할 수 있습니다.

또한 토큰을 브라우저 URL에 직접 노출하는 방식은 브라우저 기록이나 로그 등을 통해 유출될 위험이 있으므로 신중하게 설계해야 합니다.

#### 10. 개발용 로그인과 운영용 서비스 공개를 구분

네이버 로그인 기능을 개발 환경에서 테스트하는 것과 실제 사용자에게 공개하는 것은 서로 다른 단계입니다.

네이버에서는 정식 서비스 공개를 위한 사전 검수 절차를 운영하고 있습니다.

개발 과정에서는 등록자나 테스터 계정을 사용하여 기능을 확인할 수 있지만, 일반 사용자 전체에게 기능을 제공하려면 검수 요건을 확인해야 합니다.

서비스 운영을 준비한다면 로그인 흐름뿐 아니라 개인정보 사용 목적, 서비스 명칭, 사용자 동의 화면 등도 함께 검토해야 합니다.

#### 11. 중복 가입 및 계정 연동 정책을 정의

사용자가 이미 이메일과 비밀번호로 가입한 상태에서 네이버 로그인을 시도할 수도 있습니다.

이때 이메일이 동일하다는 이유만으로 두 계정을 자동 병합하는 것은 위험할 수 있습니다.

자체 회원 계정과 네이버 계정의 소유자가 동일하다는 사실을 확인할 수 있는 별도의 연동 절차를 설계하는 것이 안전합니다.

또한 여러 소셜 로그인 제공자를 동시에 지원하는 서비스라면 하나의 자체 회원에 여러 소셜 계정을 연결할 수 있는지도 고려해야 합니다.

#### 12. 인증 설정과 비즈니스 로직을 분리

OAuth2 Client 설정은 외부 인증 서버와 통신하기 위한 기술적 설정입니다.

반면 자체 회원가입, 계정 연동, 서비스 권한 부여, JWT 발급은 비즈니스 로직에 해당합니다.

두 책임을 분리하면 인증 제공자가 추가되더라도 기존 회원 관리 로직에 미치는 영향을 줄일 수 있습니다.

예를 들어 인증 과정에서 얻은 사용자 정보를 공통 모델로 변환하고, 별도의 회원 서비스에 전달하는 구조를 사용할 수 있습니다.

```text
OAuth2 인증 처리
        |
        v
사용자 정보 변환
        |
        v
공통 회원 서비스
        |
        v
회원 조회 및 가입
        |
        v
자체 인증 정보 발급
```

이러한 구조는 단순히 소셜 로그인 기능을 구현하는 것에서 나아가, 여러 인증 수단을 지원하는 서비스로 확장할 때 유리합니다.

---

### 정리

Spring Security OAuth2 Client를 이용한 네이버 소셜 로그인은 외부 인증 서버를 활용하여 사용자 인증 흐름을 구현하는 방식입니다.

이를 위해서는 네이버 개발자센터에서 애플리케이션을 등록하고 Client ID와 Client Secret을 발급받아야 합니다.

이후 Spring Boot의 `application.properties`에서 Client 등록 정보와 네이버 인증 서버 정보를 설정합니다.

특히 다음 내용을 정확히 이해하는 것이 중요합니다.

| 핵심 항목 | 내용 |
|---|---|
| Client Registration | 네이버에 등록한 애플리케이션 정보 |
| Provider | 네이버 인증 서버와 사용자 정보 API 설정 |
| Authorization Code | 네이버 로그인 성공 후 발급되는 임시 코드 |
| Redirect URI | 인증 결과를 전달받는 Spring Boot 주소 |
| Token URI | Access Token 발급을 위한 네이버 API |
| User Info URI | 네이버 사용자 정보를 조회하는 API |
| user-name-attribute | OAuth2 사용자 식별에 참조할 속성 |
| 자체 JWT | 소셜 로그인 완료 후 서비스에서 별도로 발급할 수 있는 인증 토큰 |

이번 설정을 통해 Spring Security OAuth2 Client가 네이버 인증 서버와 통신하기 위한 기본 환경을 구성할 수 있습니다.

다만 여기까지는 OAuth2 Client 등록과 인증 환경 설정에 해당합니다.

실제 서비스에서 네이버 로그인을 완성하려면 OAuth2 사용자 정보 처리, 자체 회원 조회 및 가입, 로그인 성공 처리, JWT 발급과 같은 추가적인 구현이 필요합니다.

특히 네이버가 반환하는 사용자 정보는 중첩된 구조를 가지고 있으므로, 자체 서비스에서는 `response.id`를 기반으로 사용자 식별 정보를 정규화하는 방식을 고려하는 것이 좋습니다.

OAuth2 인증과 자체 JWT 인증의 책임을 분리하고, 사용자 정보 처리와 회원 관리 로직을 독립적으로 구성하면 여러 소셜 로그인 제공자를 지원하는 확장 가능한 인증 시스템을 설계할 수 있습니다.

#### 한 줄 요약

**Spring Security OAuth2 Client에서 네이버 소셜 로그인을 구현하려면 네이버 개발자센터에 애플리케이션을 등록하고, Client 인증 정보와 Authorization URI, Token URI, User Info URI, Redirect URI를 올바르게 설정해야 합니다.**
