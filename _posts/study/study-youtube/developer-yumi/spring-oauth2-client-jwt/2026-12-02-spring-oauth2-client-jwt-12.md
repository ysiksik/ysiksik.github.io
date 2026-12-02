---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 12. JWT 발급 및 검증 클래스
date: '2026-12-02 00:00:06 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 12. JWT 발급 및 검증 클래스
[https://youtu.be/VwSKz9m_yvE?si=DyRL1-BzmYyCc4lS](https://youtu.be/VwSKz9m_yvE?si=DyRL1-BzmYyCc4lS)

# 스프링 OAuth2 클라이언트 JWT - 12. JWT 발급 및 검증 클래스
{:toc}

---

### Spring Security OAuth2 Client - JWT 발급 및 검증 클래스 구현

Spring Security OAuth2 Client를 활용하면 네이버와 구글 같은 외부 인증 서비스를 통해 사용자를 인증할 수 있습니다.

앞서 OAuth2 로그인 기능을 구현하면서 외부 인증 서버에서 사용자 정보를 가져오고, 자체 서비스의 데이터베이스에 회원 정보를 저장하는 과정까지 구성했습니다.

지금까지 구현한 주요 구성요소는 다음과 같습니다.

| 구성요소 | 역할 |
|---|---|
| CustomOAuth2UserService | 외부 OAuth2 사용자 정보 조회 및 처리 |
| OAuth2Response | 소셜 로그인 제공자별 사용자 정보 추상화 |
| NaverResponse | 네이버 사용자 정보 변환 |
| GoogleResponse | 구글 사용자 정보 변환 |
| UserEntity | 자체 회원 데이터베이스 엔티티 |
| UserRepository | 자체 회원 정보 조회 및 저장 |
| UserDTO | 인증 과정에서 사용하는 사용자 정보 |
| CustomOAuth2User | Spring Security 인증 사용자 객체 |

이러한 구성으로 외부 소셜 로그인에 성공한 사용자를 자체 서비스의 회원과 연결할 수 있습니다.

하지만 JWT 기반 인증 시스템을 완성하려면 한 가지 중요한 작업이 남아 있습니다.

바로 **로그인에 성공한 사용자에게 JWT를 발급하고, 이후 클라이언트가 전달하는 JWT의 유효성을 검증하는 기능**입니다.

OAuth2 로그인은 네이버나 구글을 통해 사용자를 인증하는 과정입니다.

반면 자체 JWT는 로그인 이후 우리 서비스의 API에 접근하는 사용자를 인증하기 위한 수단으로 사용할 수 있습니다.

따라서 OAuth2 인증과 JWT 인증의 역할을 구분해야 합니다.

이번에는 JWT의 구조와 서명 원리를 이해하고, Spring Boot에서 JWT를 발급하고 검증하는 `JWTUtil` 클래스를 구현하겠습니다.

---

### 개념

#### 1. JWT란?

JWT는 JSON Web Token의 약자로, 여러 시스템 사이에서 정보를 전달하기 위해 사용하는 토큰 형식입니다.

JWT는 RFC 7519에 정의된 표준이며, JSON 형식의 데이터를 클레임(Claim)으로 표현할 수 있습니다.

일반적인 인증 시스템에서는 로그인에 성공한 사용자를 식별하기 위해 JWT를 활용할 수 있습니다.

예를 들어 사용자가 구글 소셜 로그인에 성공했다고 가정하겠습니다.

```text
사용자
   |
   | 구글 로그인 요청
   v
Google OAuth2 인증 서버
   |
   | 인증 성공
   v
Spring Boot 애플리케이션
   |
   | 자체 회원 정보 확인
   v
JWT 발급
   |
   | JWT 응답
   v
클라이언트
```

이후 클라이언트는 보호된 API를 호출할 때 JWT를 함께 전달할 수 있습니다.

```http
GET /api/users/me HTTP/1.1
Host: api.example.com
Authorization: Bearer <JWT>
```

서버는 전달받은 JWT의 서명과 만료 시간 등을 검증합니다.

검증에 성공하면 토큰에 포함된 사용자 식별자를 활용하여 인증을 처리할 수 있습니다.

여기서 중요한 점은 **JWT 자체가 인증을 수행하는 시스템은 아니라는 것**입니다.

JWT는 인증에 필요한 정보를 전달하는 형식입니다.

실제로 JWT를 발급하고, 검증하고, 인증 객체를 생성하는 작업은 서버가 수행해야 합니다.

#### 2. JWT는 왜 사용하는가?

JWT를 사용하는 대표적인 이유는 서버가 매 요청마다 세션 저장소를 조회하지 않고도 인증 정보를 검증할 수 있기 때문입니다.

일반적인 서버 세션 기반 인증에서는 다음과 같은 흐름을 사용합니다.

```mermaid
flowchart TD
    A["사용자 로그인"] --> B["서버 인증"]
    B --> C["서버 세션 생성"]
    C --> D["세션 ID 발급"]
    D --> E["클라이언트에 세션 ID 저장"]
    E --> F["보호된 API 요청"]
    F --> G["서버 세션 조회"]
    G --> H["사용자 인증 확인"]
```

반면 JWT 기반 인증에서는 다음과 같은 흐름을 구성할 수 있습니다.

```mermaid
flowchart TD
    A["사용자 로그인"] --> B["서버 인증"]
    B --> C["JWT 생성 및 서명"]
    C --> D["클라이언트에 JWT 발급"]
    D --> E["보호된 API 요청"]
    E --> F["JWT 서명 및 클레임 검증"]
    F --> G["사용자 인증 확인"]
```

JWT 기반 인증에서는 서명 검증에 필요한 키를 서버가 보유하고 있으면 토큰의 무결성을 확인할 수 있습니다.

이 때문에 서버를 여러 대로 확장할 때 중앙 세션 저장소에 대한 의존도를 줄일 수 있습니다.

다만 JWT를 사용한다고 해서 항상 데이터베이스 조회가 필요하지 않은 것은 아닙니다.

계정 정지 여부, 최신 권한, 토큰 폐기 여부 등은 서비스 정책에 따라 별도로 확인해야 할 수 있습니다.

#### 3. JWT와 OAuth2 Access Token의 차이

앞서 네이버와 구글의 OAuth2 로그인 과정에서도 Access Token이 등장했습니다.

하지만 외부 OAuth2 제공자가 발급한 Access Token과 자체 서비스에서 발급하는 JWT는 반드시 구분해야 합니다.

| 구분 | 외부 OAuth2 Access Token | 자체 서비스 JWT |
|---|---|---|
| 발급 주체 | 네이버, 구글 등 외부 제공자 | 자체 인증 서버 |
| 주요 목적 | 외부 제공자의 API 접근 | 자체 서비스 API 인증 |
| 검증 주체 | 해당 제공자의 리소스 서버 | 자체 서비스 |
| 사용자 정보 | 제공자 기준 | 자체 회원 시스템 기준 |
| 저장 및 만료 정책 | 외부 제공자 정책 | 자체 서비스 정책 |

예를 들어 구글 로그인을 통해 발급받은 Access Token은 구글 API를 호출하기 위한 토큰입니다.

이 토큰을 우리 서비스의 JWT 검증키로 검증하려고 해서는 안 됩니다.

자체 JWT는 외부 인증 결과를 바탕으로 서비스가 별도로 발급해야 합니다.

---

### JWT의 구조

#### 1. JWT는 세 부분으로 구성된다

일반적인 서명된 JWT는 다음 세 부분으로 구성됩니다.

```text
Header.Payload.Signature
```

각 부분은 마침표(`.`)로 구분됩니다.

```text
xxxxx.yyyyy.zzzzz
```

각 부분의 역할은 다음과 같습니다.

| 구성요소 | 역할 |
|---|---|
| Header | 토큰 유형과 서명 알고리즘 정보 |
| Payload | 사용자 정보와 기타 클레임 |
| Signature | Header와 Payload의 무결성을 확인하기 위한 서명 |

일반적으로 Header와 Payload는 Base64URL 방식으로 인코딩됩니다.

**Base64URL 인코딩은 암호화가 아닙니다.**

따라서 토큰을 가지고 있는 사람은 Payload를 디코딩하여 내용을 확인할 수 있습니다.

반면 Signature는 올바른 서명키가 없으면 생성하거나 검증하기 어렵도록 암호학적 알고리즘을 사용합니다.

#### 2. Header

Header에는 토큰의 유형과 서명 알고리즘에 관한 정보가 포함됩니다.

예를 들어 다음과 같습니다.

```json
{
  "alg": "HS256",
  "typ": "JWT"
}
```

여기에서 `alg`는 서명 알고리즘을 의미합니다.

`HS256`은 HMAC-SHA256 알고리즘을 의미합니다.

이 알고리즘은 서버가 보유한 대칭키를 이용해 서명을 생성하고 검증합니다.

`typ`는 토큰 유형을 나타냅니다.

일반적으로 JWT를 나타내는 값으로 `JWT`를 사용할 수 있습니다.

#### 3. Payload

Payload는 JWT에 포함할 데이터를 담는 영역입니다.

대표적으로 사용자 식별자, 권한, 발급 시간, 만료 시간 등을 포함할 수 있습니다.

```json
{
  "username": "google_987654321",
  "role": "ROLE_USER",
  "iat": 1735689600,
  "exp": 1735693200
}
```

각 필드는 다음과 같은 의미를 가집니다.

| 클레임 | 설명 |
|---|---|
| username | 자체 서비스 사용자 식별자 |
| role | 사용자 권한 |
| iat | 토큰 발급 시각 |
| exp | 토큰 만료 시각 |

`username`과 `role`은 자체 서비스에서 정의한 사용자 지정 클레임입니다.

반면 `iat`와 `exp`는 JWT 표준에 정의된 등록 클레임입니다.

대표적인 등록 클레임에는 다음과 같은 항목이 있습니다.

| 클레임 | 이름 | 역할 |
|---|---|---|
| iss | Issuer | 토큰 발급자 |
| sub | Subject | 토큰 주체 |
| aud | Audience | 토큰 수신 대상 |
| exp | Expiration Time | 만료 시각 |
| nbf | Not Before | 사용 가능 시작 시각 |
| iat | Issued At | 발급 시각 |
| jti | JWT ID | 토큰 고유 식별자 |

여기서 `iat`, `exp`, `nbf`는 일반적으로 Unix Time 기반의 초 단위 값으로 표현됩니다.

Java에서는 `Date`나 `Instant`를 활용하여 이러한 시간을 구성할 수 있습니다.

#### 4. Signature

Signature는 JWT의 Header와 Payload가 변경되지 않았는지 검증하기 위한 값입니다.

HS256을 사용하는 경우 개념적으로 다음과 같이 서명할 수 있습니다.

```text
HMAC-SHA256(
    Base64URL(Header) + "." + Base64URL(Payload),
    SecretKey
)
```

서버는 비밀키를 사용하여 서명을 생성합니다.

클라이언트가 JWT를 전달하면 서버는 동일한 비밀키로 서명을 검증합니다.

만약 누군가 Payload의 사용자 권한을 다음과 같이 변경했다고 가정하겠습니다.

```json
{
  "role": "ROLE_USER"
}
```

이를 다음 값으로 변경합니다.

```json
{
  "role": "ROLE_ADMIN"
}
```

Payload 자체는 Base64URL 디코딩과 인코딩을 통해 수정할 수 있습니다.

하지만 서명키를 모르면 변경된 Payload에 대한 유효한 서명을 생성할 수 없습니다.

따라서 서버에서 서명 검증을 수행하면 이러한 변조를 탐지할 수 있습니다.

**JWT의 서명은 데이터의 기밀성이 아니라 무결성과 발급 주체의 신뢰성을 확인하는 데 사용됩니다.**

---

### JWT 서명 알고리즘

#### 1. HS256

HS256은 HMAC-SHA256 기반의 대칭키 서명 알고리즘입니다.

대칭키 방식에서는 동일한 키를 사용하여 JWT를 생성하고 검증합니다.

```mermaid
flowchart TD
    A["JWT Payload"] --> B["HS256 서명"]
    K["SecretKey"] --> B
    B --> C["서명된 JWT"]

    C --> D["JWT 검증"]
    K --> D
    D --> E{"서명 일치?"}
    E -->|Yes| F["클레임 검증"]
    E -->|No| G["인증 거부"]
```

이 방식의 장점은 구현이 비교적 간단하고 서명 생성 및 검증 비용이 낮다는 점입니다.

하지만 JWT를 검증하는 서버도 비밀키를 알아야 한다는 제약이 있습니다.

따라서 여러 서비스에 동일한 비밀키를 배포하는 환경에서는 키 유출 위험을 신중하게 관리해야 합니다.

#### 2. HS256과 RS256 비교

JWT는 대칭키 알고리즘 외에도 비대칭키 기반 서명 알고리즘을 사용할 수 있습니다.

대표적으로 RS256이 있습니다.

| 구분 | HS256 | RS256 |
|---|---|---|
| 알고리즘 | HMAC-SHA256 | RSA-SHA256 |
| 키 구조 | 대칭키 | 공개키와 개인키 |
| 토큰 발급 | 비밀키 사용 | 개인키 사용 |
| 토큰 검증 | 동일한 비밀키 사용 | 공개키 사용 |
| 키 관리 | 발급 및 검증 시스템이 비밀키 공유 | 발급 서버만 개인키 보관 |
| 주요 활용 | 단일 서비스 및 제한된 신뢰 영역 | 다수의 검증 서비스가 있는 구조 |

예를 들어 인증 서버가 JWT를 발급하고 여러 API 서버가 이를 검증하는 구조라면 RS256과 같은 비대칭키 방식이 유리할 수 있습니다.

API 서버에는 공개키만 전달하면 되므로 개인키를 공유할 필요가 없습니다.

반면 하나의 Spring Boot 애플리케이션에서 JWT를 발급하고 검증하는 간단한 구조라면 HS256도 사용할 수 있습니다.

이번에는 구현 구조를 이해하기 쉽도록 HS256을 사용하겠습니다.

---

### 왜 JWTUtil을 구현하는가?

JWT 기반 인증을 구현하려면 토큰 발급과 검증 작업이 필요합니다.

이러한 기능을 로그인 성공 핸들러나 인증 필터마다 직접 구현하면 동일한 코드가 여러 위치에 중복될 수 있습니다.

예를 들어 로그인 성공 핸들러에서는 JWT를 발급해야 합니다.

```text
AuthenticationSuccessHandler
        |
        v
JWT 발급
```

반면 인증 필터에서는 전달받은 JWT를 검증해야 합니다.

```text
JWTFilter
        |
        v
JWT 검증
```

서로 다른 클래스에서 JWT 처리 로직이 필요합니다.

따라서 이를 별도의 클래스로 분리하는 것이 좋습니다.

```text
JWTUtil
    |
    |-- createJwt()
    |
    |-- parseAndValidate()
    |
    |-- getUsername()
    |
    └-- getRole()
```

`JWTUtil`은 JWT 생성과 검증에 필요한 공통 기능을 담당하도록 구성합니다.

이를 통해 다음과 같은 장점을 얻을 수 있습니다.

- JWT 관련 로직을 한곳에서 관리
- 서명 알고리즘과 키 관리 방식 통일
- 클레임 이름의 일관성 확보
- 로그인 성공 처리와 JWT 검증 처리의 책임 분리
- 단위 테스트 작성 용이
- JWT 라이브러리 버전 변경에 대한 대응 범위 축소

---

### 예제

#### 1. 프로젝트 구조

기존 OAuth2 Client 프로젝트에 JWT 처리를 위한 패키지를 추가하겠습니다.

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
└── jwt/
    └── JWTUtil.java
```

이번에 추가하는 핵심 클래스는 다음과 같습니다.

```text
JWTUtil.java
```

JWTUtil은 로그인 성공 이후 자체 JWT를 생성하거나, JWT 인증 필터에서 토큰을 검증할 때 사용할 수 있습니다.

#### 2. JJWT 의존성 설정

Java에서 JWT를 생성하고 검증하기 위해 JJWT 라이브러리를 사용하겠습니다.

JJWT는 Java 애플리케이션에서 JWT를 생성하고 파싱하는 기능을 제공하는 라이브러리입니다.

이번 예제는 JJWT `0.13.0`을 기준으로 작성하겠습니다.

```gradle
dependencies {

    implementation 'io.jsonwebtoken:jjwt-api:0.13.0'

    runtimeOnly 'io.jsonwebtoken:jjwt-impl:0.13.0'

    runtimeOnly 'io.jsonwebtoken:jjwt-jackson:0.13.0'
}
```

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| jjwt-api | JWT 생성 및 검증 API |
| jjwt-impl | JWT 구현체 |
| jjwt-jackson | JSON 직렬화 및 역직렬화 |

`jjwt-api`는 컴파일 시 사용하는 API를 제공합니다.

`jjwt-impl`은 실제 JWT 처리 구현체를 제공합니다.

`jjwt-jackson`은 JWT의 JSON 데이터를 처리하는 데 사용됩니다.

세 모듈의 버전은 동일하게 관리하는 것이 좋습니다.

기존 JJWT `0.12.x`를 사용하는 프로젝트에서도 유사한 API를 활용할 수 있지만, 버전별 세부 차이를 확인해야 합니다.

---

### JWT 비밀키 설정

#### 1. JWT SecretKey란?

HS256 방식에서는 JWT 서명을 생성하고 검증하기 위해 비밀키가 필요합니다.

이 비밀키는 서버가 안전하게 관리해야 하는 정보입니다.

서명키가 유출되면 공격자가 유효한 JWT를 만들어낼 수 있기 때문에 매우 중요합니다.

따라서 운영 환경에서는 다음과 같은 단순한 문자열을 키로 사용하는 것은 피해야 합니다.

```text
secret1234
```

HS256에는 최소 256비트, 즉 32바이트 이상의 충분히 강력한 키가 필요합니다.

다만 32바이트 길이라는 조건만으로 보안성이 보장되지는 않습니다.

키는 암호학적으로 안전한 난수 생성기를 이용해 만들어야 합니다.

#### 2. 비밀키 생성

Java에서는 `SecureRandom`을 이용해 안전한 난수를 생성할 수 있습니다.

다음은 256비트 키를 생성한 뒤 Base64 문자열로 출력하는 예시입니다.

```java
import java.security.SecureRandom;
import java.util.Base64;

public class JwtKeyGenerator {

    public static void main(String[] args) {

        byte[] key = new byte[32];

        SecureRandom secureRandom = new SecureRandom();

        secureRandom.nextBytes(key);

        String encodedKey =
                Base64.getEncoder().encodeToString(key);

        System.out.println(encodedKey);
    }
}
```

이 코드는 32바이트 길이의 무작위 값을 생성합니다.

이후 해당 값을 Base64로 인코딩합니다.

Base64로 인코딩하는 이유는 바이너리 데이터를 설정 파일이나 환경 변수에서 쉽게 전달하기 위해서입니다.

여기서도 주의할 점이 있습니다.

**Base64 인코딩은 비밀키를 암호화하지 않습니다.**

따라서 Base64 문자열 역시 비밀 정보로 보호해야 합니다.

#### 3. application.properties 설정

Spring Boot의 설정 파일에 JWT 비밀키를 등록하겠습니다.

```properties
# JWT Secret Key
jwt.secret-base64=${JWT_SECRET_BASE64}

# JWT Access Token Expiration
jwt.access-token-expiration-ms=3600000
```

`jwt.secret-base64`는 Base64로 인코딩한 비밀키입니다.

실제 값은 환경 변수 `JWT_SECRET_BASE64`에서 전달받습니다.

`jwt.access-token-expiration-ms`는 JWT의 만료 시간입니다.

```text
3600000ms = 60분
```

여기에서 60분은 동작을 설명하기 위한 예시입니다.

실제 서비스에서는 토큰 탈취 위험, 갱신 정책, 사용자 편의성 등을 고려하여 만료 시간을 결정해야 합니다.

Windows PowerShell에서는 다음과 같이 환경 변수를 설정할 수 있습니다.

```powershell
$env:JWT_SECRET_BASE64="생성한_Base64_비밀키"
```

이후 동일한 PowerShell 세션에서 Spring Boot 애플리케이션을 실행하면 환경 변수를 사용할 수 있습니다.

---

### JWTUtil 구현

#### 1. JWTUtil의 전체 코드

다음은 JWT 발급 및 검증 기능을 구현한 전체 코드입니다.

```java
package com.example.oauth2.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;

import java.time.Instant;
import java.util.Date;

@Component
public class JWTUtil {

    private final SecretKey secretKey;

    public JWTUtil(
            @Value("${jwt.secret-base64}") String encodedSecret
    ) {

        byte[] keyBytes =
                Decoders.BASE64.decode(encodedSecret);

        this.secretKey = Keys.hmacShaKeyFor(keyBytes);
    }

    public String createJwt(
            String username,
            String role,
            Long expiredMs
    ) {

        if (username == null || username.isBlank()) {
            throw new IllegalArgumentException(
                    "username must not be blank"
            );
        }

        if (role == null || role.isBlank()) {
            throw new IllegalArgumentException(
                    "role must not be blank"
            );
        }

        if (expiredMs == null || expiredMs <= 0) {
            throw new IllegalArgumentException(
                    "expiredMs must be positive"
            );
        }

        Instant now = Instant.now();

        Instant expiration = now.plusMillis(expiredMs);

        return Jwts.builder()
                .claim("username", username)
                .claim("role", role)
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiration))
                .signWith(secretKey, Jwts.SIG.HS256)
                .compact();
    }

    public Claims parseAndValidate(String token) {

        return Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public String getUsername(String token) {

        Claims claims = parseAndValidate(token);

        return claims.get("username", String.class);
    }

    public String getRole(String token) {

        Claims claims = parseAndValidate(token);

        return claims.get("role", String.class);
    }
}
```

이 클래스에는 다음 기능이 구현되어 있습니다.

| 메서드 | 역할 |
|---|---|
| JWTUtil() | 서명에 사용할 SecretKey 생성 |
| createJwt() | JWT 생성 |
| parseAndValidate() | 서명 및 표준 시간 클레임 검증 후 Claims 반환 |
| getUsername() | 검증된 JWT에서 username 조회 |
| getRole() | 검증된 JWT에서 role 조회 |

위 구현은 기존 JWT 발급 구조를 유지하면서 비밀키 생성과 토큰 파싱 방식을 개선한 예시입니다.

특히 JWT 검증을 단순한 Payload 디코딩으로 처리하지 않는다는 점이 중요합니다.

---

### JWTUtil 생성자 분석

#### 1. @Component

```java
@Component
public class JWTUtil {
}
```

`@Component`는 해당 클래스를 Spring Bean으로 등록하는 어노테이션입니다.

Spring Boot는 컴포넌트 스캔 과정에서 `JWTUtil`을 발견하고 Bean으로 등록할 수 있습니다.

따라서 다른 클래스에서 생성자 주입을 통해 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Component
@RequiredArgsConstructor
public class CustomSuccessHandler {

    private final JWTUtil jwtUtil;
}
```

`CustomSuccessHandler`는 로그인 성공 이후 JWT 발급이 필요한 시점에 `JWTUtil`을 호출할 수 있습니다.

#### 2. @Value

```java
public JWTUtil(
        @Value("${jwt.secret-base64}") String encodedSecret
) {
}
```

`@Value`는 Spring 설정에 등록된 값을 주입받기 위해 사용합니다.

여기서는 `application.properties`의 다음 값을 읽습니다.

```properties
jwt.secret-base64=${JWT_SECRET_BASE64}
```

Spring Boot는 환경 변수에서 비밀키 문자열을 조회하여 생성자에 전달합니다.

#### 3. Base64 디코딩

```java
byte[] keyBytes =
        Decoders.BASE64.decode(encodedSecret);
```

환경 변수에서 전달받은 Base64 문자열을 바이트 배열로 변환합니다.

이 단계에서 중요한 점은 Base64 문자열 자체를 그대로 서명키로 사용하지 않는다는 것입니다.

예를 들어 32바이트 키를 Base64로 인코딩하면 문자열 길이가 더 길어질 수 있습니다.

하지만 실제 암호학적 키는 인코딩 이전의 원본 바이트 배열입니다.

따라서 Base64 문자열을 디코딩한 결과를 키 생성에 사용합니다.

#### 4. Keys.hmacShaKeyFor()

```java
this.secretKey = Keys.hmacShaKeyFor(keyBytes);
```

`Keys.hmacShaKeyFor()`는 HMAC 서명에 사용할 수 있는 `SecretKey` 객체를 생성합니다.

전달한 키가 알고리즘의 최소 길이 요구사항을 충족하지 못하면 예외가 발생할 수 있습니다.

이러한 검증은 짧은 문자열을 무분별하게 JWT 비밀키로 사용하는 문제를 줄이는 데 도움이 됩니다.

이번 예제에서는 HS256을 사용하므로 256비트 이상의 충분히 안전한 키를 준비해야 합니다.

---

### JWT 생성 메서드 분석

#### 1. createJwt()

JWT를 생성하는 메서드는 다음과 같습니다.

```java
public String createJwt(
        String username,
        String role,
        Long expiredMs
) {

    Instant now = Instant.now();

    Instant expiration = now.plusMillis(expiredMs);

    return Jwts.builder()
            .claim("username", username)
            .claim("role", role)
            .issuedAt(Date.from(now))
            .expiration(Date.from(expiration))
            .signWith(secretKey, Jwts.SIG.HS256)
            .compact();
}
```

입력받는 값은 다음과 같습니다.

| 파라미터 | 설명 |
|---|---|
| username | 자체 서비스 사용자 식별자 |
| role | 자체 서비스 사용자 권한 |
| expiredMs | 현재 시각부터 만료까지의 시간(밀리초) |

예를 들어 다음과 같이 호출할 수 있습니다.

```java
String token = jwtUtil.createJwt(
        "google_987654321",
        "ROLE_USER",
        3600000L
);
```

해당 JWT에는 사용자 식별자, 권한, 발급 시각, 만료 시각이 포함됩니다.

각 메서드를 자세히 살펴보겠습니다.

#### 2. Jwts.builder()

```java
Jwts.builder()
```

`Jwts.builder()`는 새로운 JWT를 생성하기 위한 빌더를 반환합니다.

이 빌더를 통해 Header, Payload, 서명 알고리즘 등을 설정할 수 있습니다.

#### 3. claim()

```java
.claim("username", username)
.claim("role", role)
```

`claim()`은 JWT의 Payload에 사용자 지정 클레임을 추가합니다.

예를 들어 다음 값을 전달한다고 가정하겠습니다.

```text
username = google_987654321

role = ROLE_USER
```

그러면 Payload에는 다음과 같은 정보가 포함됩니다.

```json
{
  "username": "google_987654321",
  "role": "ROLE_USER"
}
```

이 값들은 이후 JWT 검증 과정에서 사용할 수 있습니다.

예를 들어 인증 필터에서 username을 조회하여 인증된 사용자의 식별자로 활용할 수 있습니다.

다만 JWT Payload는 암호화되지 않기 때문에 주민등록번호, 비밀번호, 외부 OAuth2 Access Token 등 민감한 정보를 저장해서는 안 됩니다.

#### 4. issuedAt()

```java
.issuedAt(Date.from(now))
```

`issuedAt()`은 JWT의 발급 시각을 설정합니다.

JWT에서는 `iat` 클레임에 해당합니다.

발급 시각은 토큰의 생성 시점을 기록할 때 사용합니다.

서비스에서 토큰의 최대 사용 기간을 제한하거나 발급 시각을 기준으로 추가적인 검증을 수행할 때도 활용할 수 있습니다.

#### 5. expiration()

```java
.expiration(Date.from(expiration))
```

`expiration()`은 JWT의 만료 시각을 설정합니다.

JWT에서는 `exp` 클레임에 해당합니다.

예를 들어 현재 시각부터 1시간 동안 유효한 JWT를 만들려면 다음과 같이 만료 시각을 계산할 수 있습니다.

```java
Instant now = Instant.now();

Instant expiration = now.plusSeconds(3600);
```

JWT는 설정된 만료 시각 이후에는 유효한 인증 수단으로 사용되지 않아야 합니다.

여기서 만료 시각은 단순히 클레임에 기록하는 값이 아닙니다.

JWT 검증 라이브러리는 `exp` 클레임을 확인하여 만료된 토큰을 거부할 수 있습니다.

#### 6. signWith()

```java
.signWith(secretKey, Jwts.SIG.HS256)
```

`signWith()`는 JWT에 서명을 추가합니다.

여기에서는 `secretKey`를 사용하여 HS256 방식으로 서명합니다.

이 서명은 JWT의 Header와 Payload가 변조되었는지 검증하는 데 사용됩니다.

서명 알고리즘을 명시하면 토큰 생성에 어떤 알고리즘을 사용할지 코드에서 확인하기 쉽습니다.

#### 7. compact()

```java
.compact();
```

`compact()`는 설정한 JWT 정보를 직렬화하여 문자열 형태로 생성합니다.

결과는 다음과 같은 구조가 됩니다.

```text
Header.Payload.Signature
```

이렇게 생성된 문자열을 클라이언트에 전달할 수 있습니다.

---

### JWT 검증 메서드 구현

#### 1. JWT 검증이 필요한 이유

JWT를 발급했다고 해서 이후 모든 요청을 신뢰해서는 안 됩니다.

클라이언트가 전달하는 JWT는 외부에서 입력되는 데이터이기 때문입니다.

공격자는 잘못된 토큰을 전달하거나, 기존 토큰의 Payload를 임의로 수정할 수 있습니다.

따라서 서버는 매 요청에서 필요한 검증을 수행해야 합니다.

대표적으로 다음 항목이 있습니다.

| 검증 항목 | 설명 |
|---|---|
| 토큰 형식 | JWT가 올바른 구조를 가지는가 |
| 서명 | 신뢰할 수 있는 키로 서명되었는가 |
| 만료 시간 | 사용 가능한 기간이 지나지 않았는가 |
| 발급자 | 신뢰하는 시스템에서 발급했는가 |
| 수신 대상 | 현재 서비스에서 사용하도록 발급된 토큰인가 |
| 토큰 유형 | Access Token 등 기대한 용도의 토큰인가 |

이번에는 가장 기본적인 서명 및 만료 검증부터 구현하겠습니다.

#### 2. parseAndValidate()

```java
public Claims parseAndValidate(String token) {

    return Jwts.parser()
            .verifyWith(secretKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();
}
```

이 메서드는 전달받은 JWT를 파싱하고 검증합니다.

검증에 성공하면 Payload의 클레임을 반환합니다.

각 부분을 살펴보겠습니다.

#### 3. Jwts.parser()

```java
Jwts.parser()
```

JWT를 읽고 검증하기 위한 파서를 생성합니다.

JWT를 생성할 때는 `builder()`를 사용하고, JWT를 검증할 때는 `parser()`를 사용합니다.

#### 4. verifyWith()

```java
.verifyWith(secretKey)
```

`verifyWith()`는 JWT의 서명을 검증할 키를 지정합니다.

이때 사용하는 키는 JWT 발급 과정에서 사용한 키와 일치해야 합니다.

HS256은 대칭키 방식이므로 동일한 비밀키를 사용합니다.

만약 JWT의 Payload가 변조되었다면 기존 서명과 일치하지 않게 됩니다.

따라서 유효하지 않은 서명으로 판단할 수 있습니다.

#### 5. parseSignedClaims()

```java
.parseSignedClaims(token)
```

서명된 JWT를 파싱하고 검증합니다.

이 과정에서 잘못된 서명이나 만료된 토큰 등에 대해 예외가 발생할 수 있습니다.

대표적으로 다음과 같은 예외가 있습니다.

| 예외 | 의미 |
|---|---|
| ExpiredJwtException | JWT 만료 |
| SignatureException | 서명 검증 실패 |
| MalformedJwtException | 잘못된 JWT 구조 |
| UnsupportedJwtException | 지원하지 않는 JWT 형식 |
| JwtException | JWT 처리 관련 상위 예외 |

이러한 예외를 적절히 처리하면 인증 실패 원인을 구분할 수 있습니다.

#### 6. getPayload()

```java
.getPayload();
```

서명 검증을 포함한 파싱 과정이 정상적으로 완료되면 JWT의 Payload를 반환합니다.

반환되는 값은 `Claims` 객체입니다.

`Claims`를 통해 JWT에 포함된 정보를 조회할 수 있습니다.

---

### username과 role 조회

#### 1. getUsername()

JWT에 포함된 사용자 식별자를 조회하는 메서드입니다.

```java
public String getUsername(String token) {

    Claims claims = parseAndValidate(token);

    return claims.get("username", String.class);
}
```

`parseAndValidate()`를 통해 서명과 만료 시간 등을 검증합니다.

이후 `username` 클레임을 조회합니다.

예를 들어 JWT의 Payload가 다음과 같다면,

```json
{
  "username": "naver_123456789",
  "role": "ROLE_USER"
}
```

다음 값이 반환됩니다.

```text
naver_123456789
```

이 값은 이후 자체 회원 식별이나 인증 객체 생성에 활용할 수 있습니다.

#### 2. getRole()

JWT에 포함된 사용자 권한을 조회하는 메서드입니다.

```java
public String getRole(String token) {

    Claims claims = parseAndValidate(token);

    return claims.get("role", String.class);
}
```

예를 들어 다음 값이 포함된 JWT라고 가정하겠습니다.

```json
{
  "username": "google_987654321",
  "role": "ROLE_ADMIN"
}
```

`getRole()`은 다음 값을 반환합니다.

```text
ROLE_ADMIN
```

다만 **JWT에 포함된 권한이 현재 데이터베이스의 최신 권한과 반드시 일치하는 것은 아닙니다.**

예를 들어 관리자의 권한이 `ROLE_USER`로 변경되었더라도 기존 JWT에는 `ROLE_ADMIN`이 남아 있을 수 있습니다.

따라서 실제 서비스에서는 토큰 만료 시간, 권한 변경 정책, 강제 로그아웃 정책 등을 함께 고려해야 합니다.

---

### JWT 만료 검증의 주의사항

#### 1. isExpired() 메서드의 일반적인 구현

JWT 만료 여부를 확인하기 위해 다음과 같은 메서드를 작성하는 경우가 있습니다.

```java
public boolean isExpired(String token) {

    return Jwts.parser()
            .verifyWith(secretKey)
            .build()
            .parseSignedClaims(token)
            .getPayload()
            .getExpiration()
            .before(new Date());
}
```

겉으로 보면 문제가 없어 보입니다.

`getExpiration()`으로 만료 시각을 조회하고 현재 시각과 비교하기 때문입니다.

하지만 이 코드에는 주의해야 할 부분이 있습니다.

**JJWT의 `parseSignedClaims()`는 토큰이 이미 만료되었다면 `ExpiredJwtException`을 발생시킬 수 있습니다.**

즉, 토큰이 만료되었다는 이유로 `true`를 반환하는 것이 아니라 예외가 먼저 발생할 수 있습니다.

따라서 이러한 코드를 사용할 때는 JWT 라이브러리의 만료 검증 동작을 정확히 이해해야 합니다.

#### 2. 권장되는 검증 방식

JWT의 유효성 검증을 수행할 때는 `parseAndValidate()`를 호출하고 예외를 처리하는 방식을 사용할 수 있습니다.

```java
public Claims parseAndValidate(String token) {

    return Jwts.parser()
            .verifyWith(secretKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();
}
```

유효한 JWT라면 Claims를 반환합니다.

만료된 JWT라면 `ExpiredJwtException`이 발생합니다.

서명이 잘못된 JWT라면 서명 관련 예외가 발생합니다.

이렇게 하면 검증 로직에서 만료 여부를 중복 확인할 필요가 줄어듭니다.

#### 3. 예외 처리 예시

JWT 검증 단계에서는 다음과 같이 오류를 구분할 수 있습니다.

```java
try {

    Claims claims = jwtUtil.parseAndValidate(token);

    String username =
            claims.get("username", String.class);

    String role =
            claims.get("role", String.class);

    // 인증 사용자 정보 생성

} catch (ExpiredJwtException e) {

    // JWT 만료 처리

} catch (JwtException e) {

    // JWT 서명 오류 또는 잘못된 토큰 처리

} catch (IllegalArgumentException e) {

    // 잘못된 입력 처리
}
```

여기에서는 핵심적인 흐름만 보여주었습니다.

실제 구현 시에는 다음 import가 필요합니다.

```java
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
```

검증에 실패한 경우에는 인증된 사용자 정보를 생성해서는 안 됩니다.

또한 검증 실패의 상세 원인을 외부 응답에 과도하게 노출하지 않는 것이 좋습니다.

---

### JWT 발급 및 검증 구조

#### 1. JWT 생성 과정

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Authentication Server
    participant J as JWTUtil

    C->>A: 로그인 요청
    A->>A: 사용자 인증
    A->>A: 자체 회원 정보 확인

    A->>J: createJwt(username, role, expiredMs)

    J->>J: Claims 생성
    J->>J: iat 및 exp 설정
    J->>J: HS256 서명
    J-->>A: JWT 반환

    A-->>C: JWT 발급
```

로그인에 성공하면 서버는 자체 회원 정보를 확인합니다.

이후 JWT에 포함할 사용자 식별자와 권한을 결정합니다.

`JWTUtil`은 해당 정보를 바탕으로 JWT를 생성합니다.

#### 2. JWT 검증 과정

```mermaid
sequenceDiagram
    participant C as Client
    participant F as JWT Authentication Filter
    participant J as JWTUtil
    participant S as Spring Security
    participant A as API

    C->>F: JWT를 포함한 API 요청

    F->>J: parseAndValidate(token)

    J->>J: JWT 형식 확인
    J->>J: 서명 검증
    J->>J: 만료 시간 검증

    alt JWT 유효
        J-->>F: Claims 반환
        F->>F: 사용자 식별자 및 권한 확인
        F->>S: Authentication 등록
        S->>A: API 요청 전달
        A-->>C: 정상 응답
    else JWT 무효
        J-->>F: 검증 예외
        F-->>C: 인증 실패 응답
    end
```

JWT가 유효하더라도 사용자 계정 상태나 권한을 별도로 확인하는 정책이 있다면 추가 검증이 필요합니다.

#### 3. OAuth2 로그인과 JWT의 관계

지금까지 구현한 OAuth2 로그인 시스템과 연결하면 다음과 같은 전체 구조가 만들어집니다.

```mermaid
flowchart TD
    A["사용자"] --> B["네이버 또는 구글 로그인"]
    B --> C["OAuth2 인증 완료"]
    C --> D["외부 사용자 정보 조회"]
    D --> E["OAuth2Response 변환"]
    E --> F["자체 회원 DB 조회 및 저장"]
    F --> G["CustomOAuth2User 생성"]
    G --> H["Spring Security 인증 완료"]
    H --> I["로그인 성공 처리"]
    I --> J["JWTUtil.createJwt()"]
    J --> K["JWT 발급"]
    K --> L["클라이언트"]

    L --> M["보호된 API 요청"]
    M --> N["JWT 인증 필터"]
    N --> O["JWTUtil.parseAndValidate()"]
    O --> P{"검증 성공?"}

    P -->|Yes| Q["Spring Security 인증 객체 생성"]
    P -->|No| R["인증 거부"]

    Q --> S["서비스 API 접근"]
```

여기서 `JWTUtil`이 담당하는 책임은 명확합니다.

**JWT의 생성과 검증을 담당하며, OAuth2 사용자 인증이나 데이터베이스 회원 저장을 직접 처리하지 않습니다.**

이러한 책임 분리는 인증 시스템의 유지보수성과 테스트 용이성을 높이는 데 도움이 됩니다.

---

### JWT 검증 최적화

#### 1. JWT를 반복해서 파싱하지 않는다

다음과 같은 코드를 생각해 보겠습니다.

```java
String username = jwtUtil.getUsername(token);

String role = jwtUtil.getRole(token);
```

앞서 구현한 `getUsername()`과 `getRole()`은 각각 `parseAndValidate()`를 호출합니다.

따라서 하나의 요청에서 동일한 JWT를 두 번 파싱하게 됩니다.

JWT 검증에는 서명 검증 작업이 포함되므로 불필요한 반복을 줄이는 것이 좋습니다.

#### 2. Claims를 한 번만 조회

인증 필터에서는 다음과 같이 구현할 수 있습니다.

```java
Claims claims = jwtUtil.parseAndValidate(token);

String username =
        claims.get("username", String.class);

String role =
        claims.get("role", String.class);
```

이렇게 하면 JWT를 한 번만 파싱하고 필요한 정보를 모두 조회할 수 있습니다.

코드도 더 간결해집니다.

실제 인증 필터에서는 이 방식이 적절합니다.

---

### JWTUtil 단위 테스트

#### 1. 테스트 목적

JWT 발급 및 검증 코드는 인증 시스템에서 중요한 역할을 수행합니다.

따라서 최소한 다음 상황을 검증해야 합니다.

| 테스트 | 기대 결과 |
|---|---|
| 정상 JWT 발급 | 유효한 JWT 생성 |
| 정상 JWT 검증 | Claims 조회 성공 |
| username 조회 | 원래 사용자 식별자 반환 |
| role 조회 | 원래 권한 반환 |
| Payload 변조 | 검증 실패 |
| 서명키 불일치 | 검증 실패 |
| 만료된 JWT | 검증 실패 |
| 잘못된 JWT 형식 | 검증 실패 |

특히 변조된 토큰이나 만료된 토큰이 인증에 성공해서는 안 됩니다.

#### 2. 정상 JWT 발급 테스트

다음은 JWT를 생성한 뒤 포함된 사용자 정보를 확인하는 테스트입니다.

```java
import com.example.oauth2.jwt.JWTUtil;

import io.jsonwebtoken.Claims;

import org.junit.jupiter.api.Test;

import java.util.Base64;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertEquals;

class JWTUtilTest {

    private JWTUtil createJwtUtil() {

        byte[] secretBytes = new byte[32];

        Arrays.fill(secretBytes, (byte) 0x5A);

        String encodedSecret =
                Base64.getEncoder()
                        .encodeToString(secretBytes);

        return new JWTUtil(encodedSecret);
    }

    @Test
    void jwt_발급_및_검증() {

        JWTUtil jwtUtil = createJwtUtil();

        String token = jwtUtil.createJwt(
                "google_123456789",
                "ROLE_USER",
                3600000L
        );

        Claims claims = jwtUtil.parseAndValidate(token);

        assertEquals(
                "google_123456789",
                claims.get("username", String.class)
        );

        assertEquals(
                "ROLE_USER",
                claims.get("role", String.class)
        );
    }
}
```

위 예시의 고정된 테스트 키는 테스트를 위한 값입니다.

실제 운영 환경에서는 반드시 안전한 난수로 생성한 비밀키를 사용해야 합니다.

---

### 실무에서의 활용

#### 1. JWT Payload에는 최소한의 정보만 포함한다

JWT는 클라이언트가 보유하는 토큰입니다.

서명된 JWT의 Payload는 암호화되어 있지 않기 때문에 외부에서 읽을 수 있습니다.

따라서 사용자 이름, 이메일, 전화번호, 주소 등 개인정보를 불필요하게 포함하지 않는 것이 좋습니다.

실무에서는 다음 정도의 정보를 고려할 수 있습니다.

```json
{
  "sub": "102938",
  "role": "ROLE_USER",
  "iss": "my-auth-service",
  "aud": "my-api",
  "iat": 1735689600,
  "exp": 1735693200
}
```

위 예시는 자체 회원 ID를 `sub`로 사용하는 구조입니다.

다만 이러한 구조로 변경하려면 JWT 발급 로직과 검증 로직에서 동일한 클레임 규칙을 사용해야 합니다.

#### 2. 비밀키를 소스 코드에 직접 작성하지 않는다

다음과 같은 방식은 피해야 합니다.

```java
private static final String SECRET = "my-secret-key";
```

비밀키를 소스 코드에 직접 작성하면 Git 저장소, 빌드 결과물, 개발 도구 설정 등을 통해 노출될 위험이 있습니다.

따라서 환경 변수나 Secret Manager를 사용하는 것이 좋습니다.

```properties
jwt.secret-base64=${JWT_SECRET_BASE64}
```

운영 환경에서는 AWS Secrets Manager, Azure Key Vault, HashiCorp Vault 등을 활용할 수도 있습니다.

#### 3. 키 교체 정책을 고려한다

JWT를 운영 환경에서 사용한다면 비밀키를 영구적으로 동일하게 유지하는 방식은 피하는 것이 좋습니다.

보안 사고나 키 유출이 발생하면 키를 변경해야 하기 때문입니다.

하지만 키를 변경하면 기존 키로 서명한 JWT가 검증되지 않을 수 있습니다.

따라서 서비스 규모가 커지면 여러 검증키를 일정 기간 함께 관리하는 키 교체 전략을 고려해야 합니다.

JWT Header의 `kid`를 사용하여 서명키를 식별하는 방법도 있습니다.

다만 `kid`는 공격자가 전달할 수 있는 값이므로, 반드시 서버가 신뢰하는 키 목록 내에서만 해석해야 합니다.

#### 4. 만료 시간은 서비스 정책에 맞게 설정한다

JWT 만료 시간이 길수록 사용자는 편리할 수 있습니다.

하지만 토큰이 탈취되었을 때 악용 가능한 기간도 길어질 수 있습니다.

반대로 만료 시간을 지나치게 짧게 설정하면 빈번한 재인증이 필요할 수 있습니다.

따라서 다음 요소를 고려해야 합니다.

| 고려 요소 | 설명 |
|---|---|
| 서비스 보안 수준 | 금융, 결제 등 민감한 서비스인지 |
| 사용자 편의성 | 재로그인 빈도 |
| 토큰 저장 위치 | 브라우저, 모바일 앱 등 |
| Refresh Token 사용 여부 | 토큰 갱신 전략 |
| 강제 로그아웃 요구사항 | 토큰 폐기 기능 |
| 계정 권한 변경 | 변경된 권한 반영 시점 |

JWT 만료 시간은 단순한 기술 설정이 아니라 인증 정책의 일부입니다.

#### 5. 발급자와 수신 대상을 검증한다

서명과 만료 시간만 확인하는 것으로 모든 검증이 완료되는 것은 아닙니다.

서비스 구조에 따라 다음 정보도 검증해야 합니다.

```text
iss: 토큰 발급자

aud: 토큰을 사용할 대상 서비스
```

예를 들어 인증 서버 A가 발급한 JWT를 API 서버 B에서 검증한다고 가정하겠습니다.

API 서버 B는 JWT가 신뢰할 수 있는 인증 서버 A에서 발급되었는지 확인해야 합니다.

또한 해당 토큰이 API 서버 B를 대상으로 발급된 토큰인지 검증해야 합니다.

이러한 검증은 여러 서비스에서 JWT를 사용하는 환경에서 특히 중요합니다.

#### 6. JWT 유형을 구분한다

Access Token과 Refresh Token을 모두 JWT로 구현한다면 두 토큰의 역할을 구분해야 합니다.

예를 들어 다음과 같은 클레임을 사용할 수 있습니다.

```json
{
  "tokenType": "ACCESS"
}
```

Refresh Token이라면 다음과 같이 사용할 수 있습니다.

```json
{
  "tokenType": "REFRESH"
}
```

서버는 보호된 API 요청에서 Access Token만 허용해야 합니다.

Refresh Token을 일반 API 인증에 사용할 수 있도록 구성하면 인증 정책에 문제가 발생할 수 있습니다.

다만 토큰의 유형을 구분하는 방식은 별도의 클레임, Header 유형, 발급자 및 수신 대상 정책 등을 조합하여 설계할 수 있습니다.

#### 7. JWT 탈취에 대비한다

JWT는 유효한 서명과 만료 시간을 가지고 있다면 서버가 정상적인 토큰으로 판단할 수 있습니다.

따라서 공격자가 유효한 JWT를 탈취하면 해당 토큰을 사용하여 요청을 보낼 수 있습니다.

이를 방지하기 위해서는 다음과 같은 대책이 필요합니다.

- HTTPS 사용
- JWT의 안전한 저장 위치 선택
- 짧은 Access Token 유효기간
- Refresh Token Rotation 고려
- 민감한 작업에 대한 추가 인증
- 이상 로그인 및 비정상 요청 감지

특히 JWT를 브라우저의 LocalStorage에 저장할 경우 XSS 공격에 대한 위험을 고려해야 합니다.

반면 HttpOnly Cookie에 저장할 경우에는 CSRF 방어와 SameSite 정책 등을 함께 고려해야 합니다.

어떤 저장 방식도 모든 공격을 자동으로 해결하지는 않습니다.

#### 8. JWT를 URL 파라미터로 전달하지 않는다

JWT를 다음과 같이 URL에 포함하는 방식은 피하는 것이 좋습니다.

```text
https://example.com/callback?token=<JWT>
```

URL은 브라우저 기록, 서버 접근 로그, 모니터링 시스템 등에 남을 수 있습니다.

또한 일부 상황에서는 Referer 헤더 등을 통해 외부로 노출될 가능성도 있습니다.

따라서 JWT를 URL에 직접 포함하기보다 서비스의 클라이언트 구조에 맞는 안전한 전달 방식을 설계해야 합니다.

#### 9. JWT 검증 실패는 인증 실패로 처리한다

JWT 검증 과정에서 오류가 발생했다면 해당 요청을 인증된 요청으로 처리해서는 안 됩니다.

대표적으로 다음 상황이 있습니다.

```text
JWT 누락
JWT 형식 오류
JWT 서명 오류
JWT 만료
지원하지 않는 알고리즘
잘못된 발급자
잘못된 수신 대상
```

이러한 오류는 일반적으로 인증 실패 응답으로 처리할 수 있습니다.

다만 401과 403은 구분해야 합니다.

| 상태 코드 | 의미 |
|---|---|
| 401 Unauthorized | 유효한 인증 정보가 없거나 인증 실패 |
| 403 Forbidden | 인증은 되었지만 필요한 접근 권한이 없음 |

예를 들어 JWT가 만료되었다면 401 응답이 적절합니다.

반면 인증된 사용자가 관리자 전용 API에 접근했지만 필요한 권한이 없다면 403 응답이 적절합니다.

#### 10. 로그에 JWT 원문을 출력하지 않는다

JWT에는 사용자 식별 정보와 권한 정보 등이 포함될 수 있습니다.

또한 JWT 자체가 인증 수단으로 사용되므로 토큰이 노출되면 보안 위험이 발생할 수 있습니다.

따라서 다음과 같은 코드는 피해야 합니다.

```java
log.info("JWT: {}", token);
```

대신 검증 결과와 오류 유형을 중심으로 기록하는 것이 좋습니다.

```java
log.warn(
        "JWT validation failed. reason={}",
        "expired"
);
```

운영 환경에서는 토큰 원문 대신 별도의 추적 식별자를 사용하는 것도 고려할 수 있습니다.

#### 11. 권한 변경 정책을 고려한다

JWT에 사용자 권한이 포함되어 있다고 가정하겠습니다.

```json
{
  "username": "google_123456789",
  "role": "ROLE_ADMIN"
}
```

이후 관리자가 해당 사용자의 권한을 `ROLE_USER`로 변경했습니다.

하지만 기존 JWT에는 여전히 `ROLE_ADMIN`이 남아 있을 수 있습니다.

따라서 JWT에 포함된 권한을 그대로 신뢰하는 방식에서는 권한 변경 사항이 즉시 반영되지 않을 수 있습니다.

이를 해결하기 위해 다음과 같은 방법을 고려할 수 있습니다.

첫 번째는 JWT의 만료 시간을 짧게 설정하는 방법입니다.

두 번째는 민감한 API에서 사용자 권한을 DB에서 다시 조회하는 방법입니다.

세 번째는 토큰 버전이나 폐기 목록을 관리하여 기존 토큰을 무효화하는 방법입니다.

서비스의 보안 요구사항에 따라 적절한 전략을 선택해야 합니다.

#### 12. 로그아웃과 JWT 폐기는 별도로 설계한다

JWT를 사용한다고 해서 서버에서 별도의 로그아웃 처리가 필요하지 않은 것은 아닙니다.

예를 들어 JWT가 1시간 동안 유효하다면 사용자가 로그아웃하더라도 해당 JWT는 만료 시간까지 유효할 수 있습니다.

따라서 즉시 로그아웃이 필요한 서비스에서는 토큰 폐기 정책을 추가로 설계해야 합니다.

대표적인 방법에는 다음과 같은 방식이 있습니다.

```text
로그아웃 요청
      |
      v
Refresh Token 폐기
      |
      v
Access Token 만료 대기
```

또는 강제 폐기가 필요하다면 다음과 같은 구조를 사용할 수 있습니다.

```text
로그아웃 요청
      |
      v
토큰 폐기 정보 저장
      |
      v
이후 JWT 검증 시 폐기 여부 확인
```

다만 토큰 폐기 정보를 조회하면 JWT 기반 인증의 무상태성이 일부 줄어들 수 있습니다.

이것은 인증 시스템에서 보안성과 운영 효율성 사이의 중요한 트레이드오프입니다.

---

### 정리

Spring Security OAuth2 Client를 이용한 소셜 로그인 시스템에서 JWT는 외부 인증 이후 자체 서비스의 인증 상태를 표현하는 수단으로 활용할 수 있습니다.

네이버나 구글에서 사용자 인증을 완료하면 Spring Boot 애플리케이션은 해당 사용자를 자체 회원 시스템과 연결합니다.

이후 `JWTUtil`을 이용하여 사용자 식별자와 권한 정보를 포함한 JWT를 발급할 수 있습니다.

JWT는 Header, Payload, Signature로 구성됩니다.

Header에는 서명 알고리즘 등의 정보가 포함됩니다.

Payload에는 사용자 정보와 클레임이 포함됩니다.

Signature는 JWT가 변조되지 않았는지 검증하기 위한 값입니다.

특히 JWT에서 사용하는 Base64URL은 암호화가 아니라 인코딩이므로 Payload에 민감한 정보를 저장하지 않아야 합니다.

이번에 구현한 `JWTUtil`은 다음 역할을 수행합니다.

```text
JWTUtil
    |
    +-- SecretKey 생성
    |
    +-- createJwt()
    |      |
    |      +-- username 설정
    |      +-- role 설정
    |      +-- 발급 시각 설정
    |      +-- 만료 시각 설정
    |      +-- HS256 서명
    |
    +-- parseAndValidate()
    |      |
    |      +-- JWT 형식 확인
    |      +-- 서명 검증
    |      +-- 만료 시간 검증
    |      +-- Claims 반환
    |
    +-- getUsername()
    |
    +-- getRole()
```

JWT의 서명과 만료 시간을 검증하는 기능은 JJWT 라이브러리가 제공합니다.

따라서 개발자는 검증된 Claims를 활용하여 인증 사용자 정보를 구성할 수 있습니다.

다만 실제 운영 환경에서는 서명과 만료 시간 검증만으로 충분하지 않을 수 있습니다.

발급자, 수신 대상, 토큰 유형, 권한 변경, 로그아웃, 비밀키 교체 등의 정책도 함께 고려해야 합니다.

특히 JWT 검증을 수행하는 인증 필터에서는 토큰을 반복해서 파싱하지 않고, 검증된 Claims를 한 번만 조회하여 사용자 정보를 구성하는 것이 좋습니다.

지금까지 구성한 OAuth2 사용자 정보 처리 구조에 `JWTUtil`을 추가하면 로그인 성공 이후 자체 JWT를 발급하고 검증할 수 있는 기반이 마련됩니다.

이후 로그인 성공 핸들러에서 JWT를 생성하고, 별도의 JWT 인증 필터에서 토큰을 검증하도록 연결하면 OAuth2와 JWT를 결합한 인증 시스템을 완성할 수 있습니다.

#### 한 줄 요약

**Spring Security OAuth2 Client에서 JWT 기반 인증을 구현하려면 `JWTUtil`을 통해 JWT 발급과 서명 검증 기능을 구성하고, 사용자 식별자와 권한 정보를 안전하게 처리할 수 있도록 설계해야 합니다.**
