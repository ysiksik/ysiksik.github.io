---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 10. OAuth2UserService 완료
date: '2026-12-02 00:00:04 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 10. OAuth2UserService 완료
[https://youtu.be/6WVRXwy4gHg?si=RTuZoHTY42tJH1Ia](https://youtu.be/6WVRXwy4gHg?si=RTuZoHTY42tJH1Ia)

# 스프링 OAuth2 클라이언트 JWT - 10. OAuth2UserService 완료
{:toc}

---

### Spring Security OAuth2 Client - CustomOAuth2User 구현과 소셜 로그인 인증 완료

Spring Security OAuth2 Client를 이용하면 Google, Naver와 같은 외부 인증 서비스를 통해 사용자를 인증할 수 있습니다.

앞서 `CustomOAuth2UserService`를 구현하면서 외부 서비스에서 제공하는 사용자 정보를 가져오고, 제공자마다 서로 다른 사용자 정보 구조를 공통 인터페이스로 변환하는 작업을 진행했습니다.

네이버는 사용자 정보가 `response` 객체 내부에 포함되어 있고, 구글은 `sub`, `name`, `email` 등의 속성을 사용합니다.

이러한 차이를 처리하기 위해 `OAuth2Response` 인터페이스와 `NaverResponse`, `GoogleResponse` 클래스를 구현했습니다.

하지만 여기까지는 외부 서비스에서 제공하는 사용자 정보를 조회하고 변환하는 단계입니다.

실제 Spring Security의 인증 과정을 완료하려면 변환한 사용자 정보를 Spring Security에서 이해할 수 있는 인증 객체로 만들어 반환해야 합니다.

이때 사용하는 인터페이스가 `OAuth2User`입니다.

이번에는 **`UserDTO`를 통해 자체 서비스의 사용자 정보를 구성하고, `OAuth2User`를 구현한 `CustomOAuth2User` 객체를 반환하여 OAuth2 로그인 인증 과정을 완료하는 방법**을 살펴보겠습니다.

또한 실제 운영 환경에서 고려해야 하는 사용자 식별자 관리, 권한 설정, OAuth2 인증 객체의 역할, Google OIDC 처리 및 JWT 인증과의 연계 구조까지 함께 알아보겠습니다.

---

### 개념

#### 1. OAuth2 로그인에서 사용자 정보와 인증 객체의 차이

OAuth2 인증 과정에서 외부 서비스의 사용자 정보를 가져왔다고 해서 모든 로그인 처리가 완료되는 것은 아닙니다.

외부 서비스는 자체 서비스에서 사용하는 사용자 권한이나 회원 식별 체계를 알지 못합니다.

예를 들어 네이버 로그인에 성공했다고 가정하겠습니다.

네이버에서는 다음과 같은 정보를 반환할 수 있습니다.

```json
{
  "resultcode": "00",
  "message": "success",
  "response": {
    "id": "123456789",
    "name": "홍길동",
    "email": "user@naver.com"
  }
}
```

이 정보에는 네이버 사용자의 ID, 이름, 이메일 등이 포함되어 있습니다.

하지만 자체 서비스에서 사용하려는 다음 정보는 존재하지 않습니다.

```text
username
role
accountStatus
```

이러한 값들은 외부 인증 제공자가 아니라 자체 서비스에서 관리해야 하는 정보입니다.

따라서 외부 인증이 완료되면 다음과 같은 변환 과정이 필요합니다.

```text
네이버 또는 구글 사용자 정보
          |
          v
OAuth2Response
          |
          v
자체 서비스 사용자 정보 생성
          |
          v
UserDTO
          |
          v
CustomOAuth2User
          |
          v
Spring Security 인증 처리
```

여기서 `OAuth2Response`와 `UserDTO`, `OAuth2User`는 각각 다른 책임을 가집니다.

| 구성요소 | 역할 |
|---|---|
| OAuth2Response | 외부 제공자의 사용자 정보를 공통 형태로 변환 |
| UserDTO | 자체 서비스에서 사용할 사용자 정보 저장 |
| CustomOAuth2User | Spring Security가 처리할 인증 사용자 객체 |
| GrantedAuthority | 사용자에게 부여된 권한 |
| Authentication | 인증된 사용자 정보와 인증 상태를 표현 |
| SecurityContext | 현재 실행 흐름의 인증 정보 보관 |

이처럼 외부 사용자 정보와 내부 인증 정보를 구분하면 특정 OAuth2 제공자의 데이터 구조에 종속되지 않는 인증 시스템을 만들 수 있습니다.

#### 2. OAuth2User란?

`OAuth2User`는 Spring Security에서 OAuth2 인증을 완료한 사용자의 정보를 표현하는 인터페이스입니다.

Spring Security는 이 인터페이스를 통해 인증된 사용자의 정보와 권한을 조회합니다.

핵심 메서드는 다음과 같습니다.

```java
public interface OAuth2User extends OAuth2AuthenticatedPrincipal {

}
```

`OAuth2User`는 `OAuth2AuthenticatedPrincipal`을 상속받으며, 이를 통해 다음 메서드를 사용할 수 있습니다.

```java
Map<String, Object> getAttributes();

Collection<? extends GrantedAuthority> getAuthorities();

String getName();
```

각 메서드는 다음과 같은 역할을 수행합니다.

| 메서드 | 역할 |
|---|---|
| getAttributes() | OAuth2 제공자로부터 전달받은 사용자 속성 |
| getAuthorities() | 사용자에게 부여된 권한 목록 |
| getName() | 인증 주체를 식별하는 이름 |

특히 `getAuthorities()`는 Spring Security의 인가 처리에서 중요한 역할을 합니다.

예를 들어 특정 API에 접근하려면 `ROLE_USER` 권한이 필요하다고 가정하겠습니다.

```java
.requestMatchers("/user/**").hasRole("USER")
```

Spring Security는 인증된 사용자의 권한 목록을 확인하여 해당 경로에 접근할 수 있는지 판단합니다.

따라서 OAuth2 로그인 이후 자체 서비스의 권한 체계를 사용하려면 적절한 `GrantedAuthority`를 구성해야 합니다.

#### 3. OAuth2User와 UserDetails의 차이

Spring Security에서는 사용자 정보를 표현하기 위해 여러 인터페이스를 제공합니다.

대표적으로 `UserDetails`와 `OAuth2User`가 있습니다.

두 인터페이스는 사용자 정보를 표현한다는 점에서 비슷하지만 사용되는 인증 방식에 차이가 있습니다.

| 구분 | UserDetails | OAuth2User |
|---|---|---|
| 주요 용도 | 일반적인 자체 로그인 | OAuth2 소셜 로그인 |
| 사용자 정보 출처 | 자체 회원 저장소 등 | 외부 OAuth2 제공자 |
| 사용자 식별 | getUsername() | getName() |
| 권한 조회 | getAuthorities() | getAuthorities() |
| 비밀번호 | getPassword() | 제공하지 않음 |
| 외부 사용자 속성 | 기본 제공하지 않음 | getAttributes() |
| 대표 구현체 | User | DefaultOAuth2User |

일반적인 로그인에서는 `UserDetailsService`를 통해 사용자 정보를 조회할 수 있습니다.

반면 OAuth2 로그인에서는 `OAuth2UserService`를 통해 외부 사용자 정보를 조회합니다.

두 방식 모두 최종적으로 Spring Security가 사용할 수 있는 인증 정보를 생성한다는 공통점이 있습니다.

---

### 왜 사용하는가?

#### 1. 외부 사용자 정보를 자체 서비스 인증 정보로 변환

외부 서비스에서 제공하는 사용자 정보는 자체 서비스의 회원 모델과 일치하지 않을 수 있습니다.

예를 들어 다음과 같은 값을 자체 서비스에서 사용한다고 가정하겠습니다.

```text
username : google_123456789
name     : 홍길동
role     : ROLE_USER
```

이러한 값은 구글이 그대로 제공하는 정보가 아닙니다.

자체 서비스에서 외부 사용자 식별자를 조합하고 권한을 부여한 결과입니다.

따라서 별도의 `UserDTO`를 생성하여 자체 서비스의 사용자 정보를 표현할 필요가 있습니다.

#### 2. 여러 OAuth2 제공자의 사용자 ID 충돌 방지

네이버와 구글은 각자 독립적인 사용자 식별자를 발급합니다.

예를 들어 네이버 사용자 ID가 다음과 같다고 가정하겠습니다.

```text
123456789
```

구글 사용자 ID도 우연히 동일한 문자열을 사용할 가능성을 배제할 수 없습니다.

따라서 외부 제공자의 사용자 ID만으로 자체 회원을 구분하는 방식은 적절하지 않습니다.

이를 해결하기 위해 다음 두 정보를 조합할 수 있습니다.

```text
provider
providerId
```

예를 들어 다음과 같습니다.

```text
naver_123456789
google_123456789
```

두 사용자의 외부 ID가 동일하더라도 제공자가 다르기 때문에 서로 다른 사용자를 식별할 수 있습니다.

#### 3. Spring Security의 권한 체계 활용

OAuth2 제공자는 자체 서비스의 권한 정책을 알지 못합니다.

예를 들어 자체 서비스에 다음 권한이 있다고 가정하겠습니다.

```text
ROLE_USER
ROLE_ADMIN
```

외부 서비스에서 사용자 인증이 완료되더라도 자체 서비스에서 어떤 권한을 부여해야 하는지는 별도로 결정해야 합니다.

따라서 `CustomOAuth2User`에서 `getAuthorities()`를 구현하여 내부 권한을 반환하도록 구성할 수 있습니다.

#### 4. JWT 기반 인증으로 확장

OAuth2 로그인 이후 자체 JWT를 발급하는 구조에서는 인증된 사용자 정보가 필요합니다.

예를 들어 JWT에 다음 정보를 포함한다고 가정하겠습니다.

```json
{
  "sub": "google_123456789",
  "role": "ROLE_USER"
}
```

OAuth2 인증 과정에서 사용자 식별자와 권한을 일관된 형태로 구성해 두면 이후 JWT 발급 로직에서도 해당 정보를 활용할 수 있습니다.

단, `CustomOAuth2User`를 반환하는 것과 자체 JWT를 발급하는 것은 별도의 작업입니다.

---

### 주요 특징

#### 1. UserDTO를 통한 사용자 정보 관리

`UserDTO`는 자체 서비스에서 사용할 사용자 정보를 저장하는 객체입니다.

이번에는 다음 세 가지 값을 관리합니다.

| 필드 | 설명 |
|---|---|
| username | 자체 서비스에서 사용하는 사용자 식별자 |
| name | 사용자의 표시 이름 |
| role | 사용자에게 부여한 권한 |

외부 제공자의 응답 구조가 달라도 동일한 DTO를 사용하면 이후 인증 처리 로직을 일관되게 구성할 수 있습니다.

#### 2. CustomOAuth2User를 통한 인증 객체 구성

`CustomOAuth2User`는 Spring Security의 `OAuth2User` 인터페이스를 구현합니다.

이 클래스는 `UserDTO`를 전달받아 사용자 이름과 권한 정보를 제공합니다.

또한 실제 서비스에서는 원본 사용자 속성을 보존하여 `getAttributes()`로 반환할 수 있도록 구성하는 것이 좋습니다.

#### 3. 사용자 식별자와 표시 이름의 분리

사용자 식별자와 사용자 이름은 서로 다른 개념입니다.

예를 들어 다음과 같습니다.

```text
username : google_123456789

name : 홍길동
```

`username`은 사용자를 구분하기 위한 식별자입니다.

반면 `name`은 사용자에게 표시하기 위한 이름입니다.

두 값을 분리하면 사용자가 표시 이름을 변경하더라도 내부 사용자 식별자는 유지할 수 있습니다.

---

### 예제

#### 1. 프로젝트 구조

앞서 구현한 OAuth2 사용자 정보 처리 구조에 `UserDTO`와 `CustomOAuth2User`를 추가하겠습니다.

```text
src/main/java/com/example/oauth2/
│
├── config/
│   └── SecurityConfig.java
│
├── service/
│   └── CustomOAuth2UserService.java
│
└── dto/
    ├── OAuth2Response.java
    ├── NaverResponse.java
    ├── GoogleResponse.java
    ├── UserDTO.java
    └── CustomOAuth2User.java
```

이번에 새롭게 구현하는 핵심 클래스는 다음 두 가지입니다.

```text
UserDTO.java

CustomOAuth2User.java
```

그리고 기존에 작성한 `CustomOAuth2UserService`를 수정하여 최종적으로 `CustomOAuth2User` 객체를 반환하도록 구성하겠습니다.

---

#### 2. 자체 사용자 식별자 생성

먼저 외부 OAuth2 제공자에서 반환한 사용자 정보를 이용해 자체 서비스의 사용자 식별자를 생성하겠습니다.

기존 `OAuth2Response` 인터페이스는 다음과 같은 구조를 가지고 있습니다.

```java
package com.example.oauth2.dto;

public interface OAuth2Response {

    String getProvider();

    String getProviderId();

    String getEmail();

    String getName();
}
```

네이버와 구글의 응답 객체는 이 인터페이스를 구현하고 있습니다.

따라서 다음 메서드를 통해 제공자와 사용자 ID를 가져올 수 있습니다.

```java
oAuth2Response.getProvider();

oAuth2Response.getProviderId();
```

이제 다음과 같이 두 값을 조합합니다.

```java
String username =
        oAuth2Response.getProvider()
        + "_"
        + oAuth2Response.getProviderId();
```

예를 들어 네이버 사용자의 정보가 다음과 같다면,

```text
provider   = naver
providerId = 123456789
```

최종적으로 생성되는 `username`은 다음과 같습니다.

```text
naver_123456789
```

구글 사용자라면 다음과 같이 생성됩니다.

```text
google_987654321
```

이러한 방식은 외부 제공자의 사용자 ID를 자체 서비스에서 구분할 수 있도록 만드는 간단한 방법입니다.

다만 실제 회원 데이터베이스에서는 `provider`와 `providerId`를 별도의 컬럼으로 관리하고 복합 유니크 제약조건을 사용하는 방식이 더 명확할 수 있습니다.

---

#### 3. UserDTO 구현

이제 자체 서비스의 사용자 정보를 저장할 `UserDTO` 클래스를 생성합니다.

```java
package com.example.oauth2.dto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UserDTO {

    private String role;

    private String name;

    private String username;
}
```

Lombok의 `@Getter`와 `@Setter`를 사용하여 각 필드의 Getter와 Setter를 자동으로 생성합니다.

각 필드의 역할을 살펴보겠습니다.

##### role

```java
private String role;
```

사용자에게 부여된 권한을 나타냅니다.

이번에는 기본 사용자 권한으로 다음 값을 사용합니다.

```text
ROLE_USER
```

Spring Security는 일반적으로 `ROLE_` 접두사를 통해 역할 기반 인가를 처리합니다.

예를 들어 다음과 같은 설정이 있다고 가정하겠습니다.

```java
.requestMatchers("/user/**").hasRole("USER")
```

Spring Security는 내부적으로 `ROLE_USER` 권한을 가진 사용자인지 확인합니다.

따라서 권한을 설정할 때 접두사 사용 여부를 일관되게 관리해야 합니다.

##### name

```java
private String name;
```

사용자의 표시 이름을 나타냅니다.

네이버나 구글에서 제공하는 이름을 저장할 수 있습니다.

```text
홍길동
```

다만 표시 이름은 변경될 수 있으므로 사용자 식별의 기준으로 사용하는 것은 적절하지 않습니다.

##### username

```java
private String username;
```

자체 서비스에서 사용할 사용자 식별자를 나타냅니다.

예를 들어 다음과 같습니다.

```text
google_987654321
```

이 값은 이후 회원 조회와 JWT 발급에 사용할 수 있습니다.

---

#### 4. CustomOAuth2UserService 수정

이제 기존에 작성한 `CustomOAuth2UserService`를 수정하겠습니다.

이전 구현에서는 외부 서비스의 사용자 정보를 조회하고 `OAuth2Response`로 변환하는 작업까지 진행했습니다.

이번에는 해당 정보를 `UserDTO`에 저장하고 `CustomOAuth2User`로 반환하도록 구성합니다.

먼저 전체 코드입니다.

```java
package com.example.oauth2.service;

import com.example.oauth2.dto.CustomOAuth2User;
import com.example.oauth2.dto.GoogleResponse;
import com.example.oauth2.dto.NaverResponse;
import com.example.oauth2.dto.OAuth2Response;
import com.example.oauth2.dto.UserDTO;

import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;

@Service
public class CustomOAuth2UserService extends DefaultOAuth2UserService {

    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest)
            throws OAuth2AuthenticationException {

        // 외부 OAuth2 제공자의 사용자 정보 조회
        OAuth2User oAuth2User = super.loadUser(userRequest);

        // OAuth2 제공자 구분
        String registrationId =
                userRequest.getClientRegistration().getRegistrationId();

        OAuth2Response oAuth2Response;

        if ("naver".equals(registrationId)) {

            oAuth2Response =
                    new NaverResponse(oAuth2User.getAttributes());

        } else if ("google".equals(registrationId)) {

            oAuth2Response =
                    new GoogleResponse(oAuth2User.getAttributes());

        } else {

            throw new OAuth2AuthenticationException(
                    new OAuth2Error("unsupported_provider")
            );
        }

        // 제공자와 사용자 ID를 조합하여 자체 식별자 생성
        String username =
                oAuth2Response.getProvider()
                + "_"
                + oAuth2Response.getProviderId();

        // 사용자 식별 정보 검증
        if (oAuth2Response.getProviderId() == null
                || oAuth2Response.getProviderId().isBlank()) {

            throw new OAuth2AuthenticationException(
                    new OAuth2Error("invalid_provider_user_id")
            );
        }

        // 자체 서비스 사용자 정보 생성
        UserDTO userDTO = new UserDTO();

        userDTO.setUsername(username);

        userDTO.setName(oAuth2Response.getName());

        userDTO.setRole("ROLE_USER");

        // Spring Security에서 사용할 OAuth2User 반환
        return new CustomOAuth2User(
                userDTO,
                oAuth2User.getAttributes()
        );
    }
}
```

이 코드는 앞서 구현한 `OAuth2Response`, `NaverResponse`, `GoogleResponse`가 존재한다는 전제에서 동작합니다.

또한 `CustomOAuth2User`는 뒤에서 구현하겠습니다.

##### 첫 번째 단계: 외부 사용자 정보 조회

```java
OAuth2User oAuth2User = super.loadUser(userRequest);
```

`DefaultOAuth2UserService`의 `loadUser()`를 호출하여 외부 서비스의 사용자 정보를 가져옵니다.

Spring Security는 Access Token과 ClientRegistration을 이용하여 등록된 UserInfo Endpoint에 요청을 보냅니다.

##### 두 번째 단계: 제공자 구분

```java
String registrationId =
        userRequest.getClientRegistration().getRegistrationId();
```

`registrationId`는 현재 로그인에 사용한 OAuth2 제공자를 식별하는 값입니다.

예를 들어 다음과 같습니다.

```text
naver
google
```

이 값은 Spring Boot에서 등록한 OAuth2 Client의 식별자와 연결됩니다.

##### 세 번째 단계: 사용자 정보 정규화

```java
OAuth2Response oAuth2Response;

if ("naver".equals(registrationId)) {

    oAuth2Response =
            new NaverResponse(oAuth2User.getAttributes());

} else if ("google".equals(registrationId)) {

    oAuth2Response =
            new GoogleResponse(oAuth2User.getAttributes());

}
```

외부 제공자의 사용자 정보를 공통 인터페이스로 변환합니다.

이 과정에서 네이버와 구글의 응답 구조 차이가 처리됩니다.

따라서 이후 로직에서는 제공자에 관계없이 다음 메서드를 사용할 수 있습니다.

```java
oAuth2Response.getProvider();

oAuth2Response.getProviderId();

oAuth2Response.getEmail();

oAuth2Response.getName();
```

##### 네 번째 단계: 자체 사용자 식별자 생성

```java
String username =
        oAuth2Response.getProvider()
        + "_"
        + oAuth2Response.getProviderId();
```

제공자 이름과 사용자 ID를 조합하여 자체 서비스의 식별자를 생성합니다.

예를 들어 다음과 같습니다.

```text
naver_123456789

google_987654321
```

##### 다섯 번째 단계: UserDTO 생성

```java
UserDTO userDTO = new UserDTO();

userDTO.setUsername(username);

userDTO.setName(oAuth2Response.getName());

userDTO.setRole("ROLE_USER");
```

자체 서비스에서 사용할 사용자 정보를 생성합니다.

이번에는 데이터베이스에서 회원을 조회하지 않고 기본 사용자 권한을 직접 설정합니다.

하지만 실제 운영 환경에서는 기존 회원 여부를 조회하고 데이터베이스에 저장된 권한을 사용하는 것이 적절합니다.

##### 여섯 번째 단계: CustomOAuth2User 반환

```java
return new CustomOAuth2User(
        userDTO,
        oAuth2User.getAttributes()
);
```

마지막으로 `CustomOAuth2User` 객체를 생성하여 반환합니다.

이 객체는 Spring Security가 사용할 OAuth2 인증 사용자 정보를 제공합니다.

이전 단계에서는 사용자 정보를 변환한 뒤 최종 반환 객체가 없어 로그인 처리를 완성하지 못했다면, 이번에는 `OAuth2User` 구현 객체를 반환함으로써 인증 흐름을 이어갈 수 있습니다.

---

### CustomOAuth2User 구현

#### 1. CustomOAuth2User의 역할

`CustomOAuth2User`는 `OAuth2User` 인터페이스를 구현하여 Spring Security가 사용할 수 있는 사용자 정보를 제공합니다.

특히 다음 세 가지 기능을 구현해야 합니다.

```java
getAttributes();

getAuthorities();

getName();
```

이번에는 자체 서비스의 사용자 식별자를 조회하기 위한 `getUsername()` 메서드도 추가하겠습니다.

#### 2. CustomOAuth2User 전체 코드

```java
package com.example.oauth2.dto;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.user.OAuth2User;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class CustomOAuth2User implements OAuth2User {

    private final UserDTO userDTO;

    private final Map<String, Object> attributes;

    public CustomOAuth2User(
            UserDTO userDTO,
            Map<String, Object> attributes
    ) {

        this.userDTO = userDTO;

        this.attributes = Collections.unmodifiableMap(
                new LinkedHashMap<>(attributes)
        );
    }

    @Override
    public Map<String, Object> getAttributes() {

        return attributes;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {

        return List.of(
                new SimpleGrantedAuthority(userDTO.getRole())
        );
    }

    @Override
    public String getName() {

        return userDTO.getUsername();
    }

    public String getUsername() {

        return userDTO.getUsername();
    }

    public String getDisplayName() {

        return userDTO.getName();
    }
}
```

여기서 원본 구현 흐름과 실무 적용을 위한 보완 사항을 구분할 필요가 있습니다.

간단한 구현에서는 `getAttributes()`를 사용하지 않고 `null`을 반환하거나, `getName()`에서 사용자의 표시 이름을 반환할 수도 있습니다.

하지만 실제 서비스에서는 원본 사용자 속성을 보존하고, `getName()`이 안정적인 사용자 식별자를 반환하도록 구성하는 것이 더 적절합니다.

---

#### 3. 생성자 분석

```java
private final UserDTO userDTO;

private final Map<String, Object> attributes;
```

`userDTO`는 자체 서비스에서 사용하는 사용자 정보입니다.

반면 `attributes`는 OAuth2 제공자로부터 전달받은 원본 사용자 속성입니다.

이 두 가지 정보를 함께 보관하면 자체 서비스의 사용자 정보와 외부 제공자의 사용자 정보를 모두 활용할 수 있습니다.

생성자는 다음과 같습니다.

```java
public CustomOAuth2User(
        UserDTO userDTO,
        Map<String, Object> attributes
) {

    this.userDTO = userDTO;

    this.attributes = Collections.unmodifiableMap(
            new LinkedHashMap<>(attributes)
    );
}
```

`LinkedHashMap`을 이용해 전달받은 사용자 속성을 별도의 Map으로 복사합니다.

이후 `Collections.unmodifiableMap()`을 통해 외부에서 Map의 최상위 구조를 변경하지 못하도록 합니다.

다만 이 방식은 얕은 복사이므로 내부에 중첩된 Map이 있다면 내부 객체까지 불변으로 만드는 것은 아닙니다.

---

#### 4. getAttributes() 구현

```java
@Override
public Map<String, Object> getAttributes() {

    return attributes;
}
```

`getAttributes()`는 외부 OAuth2 제공자로부터 전달받은 사용자 속성을 반환합니다.

예를 들어 구글 사용자라면 다음과 같은 정보를 확인할 수 있습니다.

```json
{
  "sub": "987654321",
  "name": "홍길동",
  "email": "user@gmail.com"
}
```

네이버 사용자라면 다음과 같은 구조가 반환될 수 있습니다.

```json
{
  "resultcode": "00",
  "message": "success",
  "response": {
    "id": "123456789",
    "name": "홍길동",
    "email": "user@naver.com"
  }
}
```

이 메서드는 Spring Security의 OAuth2 사용자 정보 인터페이스에 정의된 메서드입니다.

따라서 별도로 사용하지 않는다는 이유로 무조건 `null`을 반환하는 것보다는 정상적인 사용자 속성을 제공하는 것이 좋습니다.

특히 다음과 같은 코드가 사용될 수 있기 때문입니다.

```java
@AuthenticationPrincipal OAuth2User principal
```

```java
principal.getAttributes();
```

만약 `getAttributes()`가 `null`을 반환한다면 해당 속성을 조회하려는 코드에서 오류가 발생할 수 있습니다.

---

#### 5. getAuthorities() 구현

```java
@Override
public Collection<? extends GrantedAuthority> getAuthorities() {

    return List.of(
            new SimpleGrantedAuthority(userDTO.getRole())
    );
}
```

`getAuthorities()`는 사용자에게 부여된 권한 목록을 반환합니다.

여기서 반환 타입은 다음과 같습니다.

```java
Collection<? extends GrantedAuthority>
```

이 타입은 `GrantedAuthority` 인터페이스를 구현한 객체들의 컬렉션을 의미합니다.

Spring Security는 하나의 사용자에게 여러 권한을 부여할 수 있으므로 컬렉션 형태로 반환하도록 설계되어 있습니다.

예를 들어 다음과 같은 권한이 있을 수 있습니다.

```text
ROLE_USER

ROLE_ADMIN
```

이번 구현에서는 사용자에게 기본 권한 하나만 부여합니다.

```java
new SimpleGrantedAuthority("ROLE_USER")
```

`SimpleGrantedAuthority`는 Spring Security에서 제공하는 `GrantedAuthority`의 대표적인 구현체입니다.

실제로 권한 문자열을 반환하는 메서드는 다음과 같습니다.

```java
String getAuthority();
```

예를 들어 다음 코드를 실행하면,

```java
GrantedAuthority authority =
        new SimpleGrantedAuthority("ROLE_USER");

String role = authority.getAuthority();
```

`role`에는 다음 값이 저장됩니다.

```text
ROLE_USER
```

이 값은 이후 Spring Security에서 경로별 접근 권한을 확인할 때 사용됩니다.

---

#### 6. getName() 구현

```java
@Override
public String getName() {

    return userDTO.getUsername();
}
```

`getName()`은 Spring Security에서 인증 주체를 식별할 때 사용하는 이름을 반환합니다.

여기서 주의할 점이 있습니다.

사용자의 실제 이름과 인증 주체의 식별자는 반드시 같을 필요가 없습니다.

예를 들어 다음과 같은 사용자가 있다고 가정하겠습니다.

```text
username : google_987654321

name : 홍길동
```

실제 이름인 `홍길동`을 반환할 수도 있지만, 이름은 중복되거나 변경될 수 있습니다.

반면 `google_987654321`은 특정 사용자를 구분하기 위한 값입니다.

따라서 다음과 같이 구현했습니다.

```java
return userDTO.getUsername();
```

이렇게 하면 Spring Security에서 사용자 식별 정보를 일관되게 관리하기 편리합니다.

#### 7. getUsername() 구현

```java
public String getUsername() {

    return userDTO.getUsername();
}
```

`getUsername()`은 자체 서비스의 사용자 식별자를 반환하는 메서드입니다.

이 메서드는 `OAuth2User` 인터페이스에 정의된 메서드가 아닙니다.

개발자가 자체 서비스의 요구사항에 맞게 추가한 메서드입니다.

이후 로그인 성공 핸들러에서 다음과 같이 사용할 수 있습니다.

```java
String username = customOAuth2User.getUsername();
```

이를 통해 JWT를 발급할 때 사용할 사용자 식별자를 가져올 수 있습니다.

#### 8. getDisplayName() 구현

```java
public String getDisplayName() {

    return userDTO.getName();
}
```

이 메서드는 사용자의 표시 이름을 반환합니다.

`getUsername()`과 `getDisplayName()`을 구분하여 사용하는 이유는 다음과 같습니다.

| 메서드 | 반환 값 | 목적 |
|---|---|---|
| getName() | google_987654321 | Spring Security 인증 주체 식별 |
| getUsername() | google_987654321 | 자체 서비스 사용자 식별 |
| getDisplayName() | 홍길동 | 사용자 화면 표시 |

이렇게 구분하면 사용자 이름이 변경되더라도 내부 인증 식별자에는 영향을 주지 않습니다.

---

### 구조

#### 1. 전체 OAuth2 로그인 처리 흐름

지금까지 구현한 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 로그인 요청"] --> B["Spring Security OAuth2 Client"]

    B --> C["네이버 또는 구글 인증 서버"]

    C --> D["Authorization Code 발급"]

    D --> E["Access Token 발급"]

    E --> F["사용자 정보 조회"]

    F --> G["CustomOAuth2UserService"]

    G --> H{"OAuth2 제공자 확인"}

    H -->|NAVER| I["NaverResponse"]
    H -->|GOOGLE| J["GoogleResponse"]

    I --> K["OAuth2Response"]
    J --> K

    K --> L["자체 username 생성"]

    L --> M["UserDTO 생성"]

    M --> N["CustomOAuth2User 생성"]

    N --> O["Spring Security 인증 처리"]

    O --> P["로그인 성공 처리"]

    P --> Q["자체 JWT 발급"]
```

마지막 JWT 발급 부분은 이후 추가로 구현할 기능입니다.

현재 단계에서는 `CustomOAuth2User`를 반환하여 OAuth2 인증이 완료될 수 있도록 만드는 것이 핵심입니다.

#### 2. CustomOAuth2UserService와 OAuth2User의 관계

```mermaid
classDiagram

    class OAuth2User {
        <<interface>>
        +getAttributes()
        +getAuthorities()
        +getName()
    }

    class CustomOAuth2User {
        -UserDTO userDTO
        -Map attributes
        +getAttributes()
        +getAuthorities()
        +getName()
        +getUsername()
        +getDisplayName()
    }

    class UserDTO {
        -String role
        -String name
        -String username
    }

    class OAuth2Response {
        <<interface>>
        +getProvider()
        +getProviderId()
        +getEmail()
        +getName()
    }

    class NaverResponse {
        +getProvider()
        +getProviderId()
        +getEmail()
        +getName()
    }

    class GoogleResponse {
        +getProvider()
        +getProviderId()
        +getEmail()
        +getName()
    }

    OAuth2User <|.. CustomOAuth2User

    OAuth2Response <|.. NaverResponse
    OAuth2Response <|.. GoogleResponse

    CustomOAuth2User --> UserDTO
```

이 구조의 핵심은 외부 사용자 정보 처리와 내부 인증 정보 처리를 분리했다는 것입니다.

`OAuth2Response`는 제공자별 사용자 정보 구조를 추상화합니다.

`UserDTO`는 자체 서비스의 사용자 정보를 저장합니다.

`CustomOAuth2User`는 Spring Security가 사용할 수 있는 인증 사용자 정보를 제공합니다.

---

### Spring Security 인증 완료 과정

#### 1. CustomOAuth2User를 반환하면 어떻게 되는가?

`CustomOAuth2UserService`에서 다음 객체를 반환한다고 가정하겠습니다.

```java
return new CustomOAuth2User(
        userDTO,
        oAuth2User.getAttributes()
);
```

이 객체는 OAuth2 인증 과정에서 사용자 정보로 활용됩니다.

일반적인 OAuth2 로그인에서는 Spring Security의 `OAuth2LoginAuthenticationProvider`가 사용자 정보를 조회하는 과정에 관여합니다.

사용자 정보 조회와 인증 처리가 정상적으로 완료되면 Spring Security는 인증된 사용자와 권한 정보를 포함하는 `OAuth2AuthenticationToken`을 구성할 수 있습니다.

이후 인증 성공 과정에서는 해당 사용자 정보를 이용할 수 있습니다.

```text
OAuth2LoginAuthenticationFilter
             |
             v
OAuth2LoginAuthenticationProvider
             |
             v
CustomOAuth2UserService
             |
             v
CustomOAuth2User
             |
             v
OAuth2AuthenticationToken
             |
             v
인증 성공 처리
```

이 과정에서 중요한 점은 **`CustomOAuth2User` 자체가 인증 토큰은 아니라는 것**입니다.

`CustomOAuth2User`는 인증된 사용자의 Principal 역할을 수행할 수 있는 객체입니다.

반면 `OAuth2AuthenticationToken`은 인증 사용자와 권한, 인증 상태 등의 정보를 담는 Spring Security의 Authentication 객체입니다.

#### 2. Principal이란?

Principal은 인증된 사용자를 나타내는 개념입니다.

Spring Security에서는 인증 객체를 통해 현재 사용자의 Principal을 조회할 수 있습니다.

예를 들어 다음과 같습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext().getAuthentication();
```

이후 Principal을 조회할 수 있습니다.

```java
Object principal = authentication.getPrincipal();
```

OAuth2 로그인에서 `CustomOAuth2User`를 사용한다면 Principal 객체가 해당 타입일 수 있습니다.

```java
CustomOAuth2User user =
        (CustomOAuth2User) authentication.getPrincipal();
```

이후 다음 정보를 조회할 수 있습니다.

```java
String username = user.getUsername();

String name = user.getDisplayName();
```

이러한 정보는 로그인 성공 후 자체 서비스의 인증 토큰을 발급하거나 사용자 화면에 정보를 표시할 때 활용할 수 있습니다.

다만 실제 Principal의 타입은 구성한 OAuth2 또는 OIDC 사용자 서비스에 따라 달라질 수 있습니다.

---

### 실무에서의 활용

#### 1. getAttributes()에서 null을 반환하지 않는 것이 좋다

간단한 인증 구현에서는 원본 사용자 속성을 사용하지 않는다는 이유로 다음과 같이 구현할 수 있습니다.

```java
@Override
public Map<String, Object> getAttributes() {

    return null;
}
```

하지만 이 방식은 권장하지 않습니다.

`OAuth2User`를 사용하는 다른 코드에서 사용자 속성을 조회할 수 있기 때문입니다.

따라서 원본 속성을 유지하거나, 필요한 정보만 별도로 구성한 Map을 반환하는 것이 좋습니다.

```java
@Override
public Map<String, Object> getAttributes() {

    return attributes;
}
```

#### 2. getName()과 getUsername()을 혼동하지 않는다

두 메서드는 이름이 비슷하지만 역할이 다릅니다.

`getName()`은 Spring Security의 OAuth2 사용자 인터페이스에 정의된 메서드입니다.

반면 `getUsername()`은 자체 서비스에서 추가한 메서드입니다.

따라서 `getName()`을 사용자 표시 이름으로 사용할지, 고유한 사용자 식별자로 사용할지 정책을 명확히 정의해야 합니다.

실무에서는 인증 주체 식별에 안정적인 값을 사용하는 편이 좋습니다.

#### 3. 외부 사용자 ID를 자체 회원 PK로 직접 사용하지 않는다

외부 제공자가 반환한 사용자 ID는 해당 제공자의 사용자 식별자입니다.

자체 서비스의 회원 ID와는 역할이 다릅니다.

따라서 실제 운영 환경에서는 다음과 같은 데이터베이스 구조를 고려할 수 있습니다.

```sql
CREATE TABLE social_account (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    provider VARCHAR(20) NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,

    CONSTRAINT uk_social_account
        UNIQUE (provider, provider_user_id)
);
```

이 구조에서는 자체 회원 번호와 외부 제공자의 사용자 ID를 분리하여 관리합니다.

#### 4. ROLE_USER를 모든 로그인에서 무조건 부여하지 않는다

이번에는 기본 구현을 위해 다음과 같이 작성했습니다.

```java
userDTO.setRole("ROLE_USER");
```

하지만 실제 서비스에서 관리자를 포함한 여러 사용자 권한을 운영한다면 매번 동일한 권한을 부여하는 방식은 적절하지 않습니다.

예를 들어 기존 관리자가 구글로 로그인했을 때 권한을 무조건 `ROLE_USER`로 설정한다면 관리자 권한이 정상적으로 반영되지 않을 수 있습니다.

따라서 실제 운영 환경에서는 회원 DB에 저장된 권한을 조회하고, 신규 회원에게만 기본 권한을 부여하는 방식을 고려해야 합니다.

또한 소셜 로그인에 성공했다는 이유만으로 높은 권한을 부여해서는 안 됩니다.

#### 5. 지원하지 않는 OAuth2 제공자를 명확히 처리한다

다음과 같은 코드는 피하는 것이 좋습니다.

```java
else {
    return null;
}
```

Spring Security의 사용자 서비스에서 `null`을 반환하면 정상적인 사용자 객체가 존재하지 않는 상태가 됩니다.

따라서 명확한 오류를 발생시키는 방식이 좋습니다.

```java
throw new OAuth2AuthenticationException(
        new OAuth2Error("unsupported_provider")
);
```

이렇게 하면 예상하지 못한 제공자의 인증 요청에 대해 명확하게 대응할 수 있습니다.

#### 6. 구글 OIDC 인증은 별도로 고려해야 한다

구글은 OpenID Connect를 지원합니다.

따라서 다음과 같이 `openid` Scope를 사용한다면,

```properties
spring.security.oauth2.client.registration.google.scope=openid,profile,email
```

Spring Security에서 일반 OAuth2 사용자 서비스가 아니라 OIDC 사용자 서비스를 사용하여 인증 정보를 처리할 수 있습니다.

대표적인 차이는 다음과 같습니다.

| 구분 | 일반 OAuth2 | OpenID Connect |
|---|---|---|
| 사용자 서비스 | DefaultOAuth2UserService | OidcUserService |
| 사용자 요청 객체 | OAuth2UserRequest | OidcUserRequest |
| 사용자 객체 | OAuth2User | OidcUser |
| 사용자 식별 정보 | 제공자별 속성 | ID Token의 sub |
| 커스텀 등록 | userService() | oidcUserService() |

따라서 `CustomOAuth2UserService`를 구현했는데 네이버 로그인에서는 호출되고 구글 로그인에서는 호출되지 않는다면 OIDC 인증 경로를 확인해야 합니다.

Spring Security에서는 다음과 같이 일반 OAuth2 사용자 서비스와 OIDC 사용자 서비스를 별도로 등록할 수 있습니다.

```java
.oauth2Login(oauth2 -> oauth2
    .userInfoEndpoint(userInfo -> userInfo
        .userService(customOAuth2UserService)
        .oidcUserService(customOidcUserService)
    )
)
```

여기서 `customOidcUserService`는 OIDC 사용자 처리를 위해 별도로 구현한 서비스입니다.

Google OIDC 인증을 처리할 때는 ID Token과 OIDC 관련 정보를 정상적으로 유지해야 하므로, 일반 OAuth2 사용자 객체로 단순 변환하는 방식만 적용하지 않도록 주의해야 합니다.

#### 7. JWT 발급과 OAuth2 로그인 완료를 구분한다

`CustomOAuth2User`를 반환하는 것은 OAuth2 로그인 과정에서 사용할 사용자 정보를 구성하는 단계입니다.

하지만 JWT 기반 인증 시스템에서는 추가적인 과정이 필요합니다.

일반적으로 다음과 같은 구조를 사용할 수 있습니다.

```text
OAuth2 로그인 성공
        |
        v
CustomOAuth2User
        |
        v
AuthenticationSuccessHandler
        |
        v
JWT 발급
        |
        v
클라이언트에 인증 결과 전달
```

여기서 JWT 발급은 로그인 성공 핸들러에서 처리하도록 구성할 수 있습니다.

따라서 OAuth2 인증 객체가 정상적으로 생성되는 것과 자체 JWT가 실제로 발급되는 것은 서로 다른 단계입니다.

#### 8. OAuth2 사용자 정보에 민감한 데이터를 저장하지 않는다

`CustomOAuth2User`에는 인증에 필요한 최소한의 정보를 저장하는 것이 좋습니다.

예를 들어 Client Secret, 외부 Access Token, 불필요한 개인정보 등을 무분별하게 저장하는 것은 피해야 합니다.

특히 사용자 정보 전체를 로그에 출력하면 이메일이나 개인 식별 정보가 노출될 수 있습니다.

따라서 사용자 정보를 처리할 때는 데이터 최소화와 로그 보안 정책을 함께 고려해야 합니다.

#### 9. 사용자 식별자 생성 규칙을 일관되게 관리한다

현재는 다음 방식으로 사용자 식별자를 생성했습니다.

```java
String username =
        oAuth2Response.getProvider()
        + "_"
        + oAuth2Response.getProviderId();
```

이 방식은 간단하고 이해하기 쉽습니다.

하지만 서비스가 운영 중인 상태에서 식별자 생성 규칙을 변경하면 기존 회원 조회에 영향을 줄 수 있습니다.

따라서 사용자 식별자 생성 정책은 초기 단계에서 명확하게 정의하는 것이 좋습니다.

또한 제공자별 사용자 ID의 자료형과 최대 길이 등을 고려하여 데이터베이스 컬럼을 설계해야 합니다.

#### 10. 사용자 정보 정규화와 인증 객체 생성을 분리한다

`NaverResponse`와 `GoogleResponse`는 외부 사용자 정보를 해석하는 역할을 수행합니다.

반면 `CustomOAuth2User`는 Spring Security에서 사용할 인증 사용자 정보를 표현합니다.

두 책임을 분리하면 외부 제공자의 응답 형식이 변경되더라도 자체 인증 객체의 구조를 유지할 수 있습니다.

예를 들어 새로운 소셜 로그인 제공자를 추가할 때는 해당 제공자의 `OAuth2Response` 구현체를 추가하여 대응할 수 있습니다.

#### 11. 인증 객체를 단위 테스트로 검증한다

`CustomOAuth2User`는 외부 API를 호출하지 않아도 단위 테스트를 작성할 수 있습니다.

예를 들어 다음과 같이 테스트할 수 있습니다.

```java
import com.example.oauth2.dto.CustomOAuth2User;
import com.example.oauth2.dto.UserDTO;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class CustomOAuth2UserTest {

    @Test
    void oauth2User_생성_및_권한_확인() {

        UserDTO userDTO = new UserDTO();

        userDTO.setUsername("google_123456789");
        userDTO.setName("홍길동");
        userDTO.setRole("ROLE_USER");

        CustomOAuth2User user = new CustomOAuth2User(
                userDTO,
                Map.of("sub", "123456789")
        );

        assertEquals(
                "google_123456789",
                user.getUsername()
        );

        assertEquals(
                "google_123456789",
                user.getName()
        );

        assertEquals(
                "홍길동",
                user.getDisplayName()
        );

        assertEquals(
                "123456789",
                user.getAttributes().get("sub")
        );

        assertTrue(
                user.getAuthorities()
                    .stream()
                    .anyMatch(authority ->
                        "ROLE_USER".equals(
                            authority.getAuthority()
                        )
                    )
        );
    }
}
```

이 테스트에서는 사용자 식별자, 표시 이름, 권한, 사용자 속성이 올바르게 반환되는지 검증합니다.

이러한 테스트를 작성해 두면 이후 인증 객체의 구현을 변경하더라도 기존 동작을 유지하는지 확인할 수 있습니다.

#### 12. 인증 객체와 회원 엔티티를 구분한다

`UserDTO`는 사용자 정보를 전달하기 위한 객체입니다.

반면 실제 회원 데이터베이스에 저장하는 엔티티는 별도의 책임을 가집니다.

예를 들어 다음과 같은 구조를 사용할 수 있습니다.

```text
OAuth2Response
      |
      v
사용자 정보 정규화
      |
      v
회원 서비스
      |
      v
UserEntity
      |
      v
UserDTO
      |
      v
CustomOAuth2User
```

이러한 방식은 인증과 회원 관리의 책임을 분리하는 데 도움이 됩니다.

특히 회원의 상태, 권한, 이메일, 가입일 등의 정보가 증가하더라도 인증 Principal이 모든 회원 데이터를 보유하지 않도록 설계할 수 있습니다.

---

### 정리

Spring Security OAuth2 Client에서 외부 사용자 정보를 가져온 이후에는 해당 정보를 자체 서비스의 인증 구조에 맞게 변환해야 합니다.

이를 위해 `UserDTO`와 `CustomOAuth2User`를 구현했습니다.

`UserDTO`는 자체 서비스에서 사용할 사용자 식별자, 이름, 권한을 저장합니다.

`CustomOAuth2User`는 Spring Security의 `OAuth2User` 인터페이스를 구현하여 인증된 사용자 정보와 권한을 제공합니다.

전체 과정은 다음과 같습니다.

```text
외부 OAuth2 로그인
        |
        v
사용자 정보 조회
        |
        v
OAuth2Response
        |
        v
provider + providerId
        |
        v
UserDTO
        |
        v
CustomOAuth2User
        |
        v
Spring Security 인증 처리
```

이 과정에서 가장 중요한 부분은 외부 제공자의 사용자 정보와 자체 서비스의 사용자 식별 체계를 분리했다는 점입니다.

네이버와 구글은 서로 다른 사용자 ID와 응답 구조를 사용하지만, `OAuth2Response` 인터페이스를 통해 동일한 사용자 정보 구조로 변환할 수 있습니다.

이후 `UserDTO`를 통해 자체 서비스의 사용자 정보를 구성하고, `CustomOAuth2User`를 통해 Spring Security에서 사용할 수 있는 인증 사용자 객체를 생성합니다.

또한 `getAuthorities()`를 구현하여 자체 서비스의 권한 정보를 제공할 수 있습니다.

다만 실제 운영 환경에서는 원본 사용자 속성을 보존하고, 안정적인 사용자 식별자를 사용하며, 데이터베이스에 저장된 권한과 회원 상태를 반영하는 것이 중요합니다.

특히 구글의 OpenID Connect 인증에서는 일반 OAuth2 사용자 처리와 다른 `OidcUserService` 경로가 사용될 수 있으므로 이를 구분해야 합니다.

이번 구현을 통해 OAuth2 인증 사용자 정보를 Spring Security가 사용할 수 있는 형태로 구성할 수 있습니다.

이후 로그인 성공 핸들러와 연계하면 자체 JWT를 발급하고 클라이언트에 전달하는 인증 흐름으로 확장할 수 있습니다.

#### 한 줄 요약

**OAuth2 로그인에서 외부 제공자의 사용자 정보를 `UserDTO`로 변환하고 `OAuth2User`를 구현한 `CustomOAuth2User` 객체를 반환하면 Spring Security가 해당 사용자 정보와 권한을 활용하여 OAuth2 인증을 처리할 수 있습니다.**
