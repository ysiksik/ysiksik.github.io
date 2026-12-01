---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 9. OAuth2UserService 응답 받기
date: '2026-12-01 00:00:03 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 9. OAuth2UserService 응답 받기
[https://youtu.be/Sl3A879RS5o?si=OtEZ4lYLj2OoDT7W](https://youtu.be/Sl3A879RS5o?si=OtEZ4lYLj2OoDT7W)

# 스프링 OAuth2 클라이언트 JWT - 9. OAuth2UserService 응답 받기
{:toc}

---

### Spring Security OAuth2 Client - OAuth2UserService와 소셜 로그인 사용자 정보 처리

Spring Security OAuth2 Client를 활용하면 Google, Naver와 같은 외부 인증 서버에서 사용자 인증을 수행하고, 인증 결과를 바탕으로 사용자 정보를 가져올 수 있습니다.

앞서 OAuth2 Client의 등록 정보와 인증 서버 설정을 완료했다면, 다음 단계에서는 실제로 외부 서비스가 제공하는 사용자 정보를 처리해야 합니다.

OAuth2 인증 과정에서는 사용자가 외부 인증 서버에서 로그인을 완료하면 Authorization Code가 발급됩니다.

Spring Security는 이 코드를 Access Token으로 교환하고, 발급받은 Access Token을 이용해 외부 서비스의 사용자 정보 API를 호출합니다.

이때 전달받은 사용자 정보를 애플리케이션의 요구사항에 맞게 가공하기 위해 사용하는 것이 `OAuth2UserService`입니다.

하지만 소셜 로그인 제공자마다 사용자 정보를 반환하는 JSON 구조가 다르다는 문제가 있습니다.

예를 들어 네이버는 사용자 정보가 `response`라는 객체 내부에 포함되어 있지만, 구글은 일반적으로 `sub`, `name`, `email`과 같은 속성을 최상위 객체에서 제공합니다.

따라서 여러 소셜 로그인 제공자를 지원하는 애플리케이션에서는 **각 제공자의 사용자 정보를 공통된 구조로 변환하는 작업**이 필요합니다.

이번에는 Spring Security의 `DefaultOAuth2UserService`를 확장하여 사용자 정보를 획득하고, 제공자별 응답 데이터를 공통 인터페이스로 처리하는 구조를 구현하겠습니다.

---

### 개념

#### 1. OAuth2UserService란?

`OAuth2UserService`는 OAuth2 인증 과정에서 외부 서비스가 제공하는 사용자 정보를 조회하고, 이를 Spring Security에서 사용할 수 있는 사용자 객체로 변환하는 역할을 수행합니다.

Spring Security에서는 다음 인터페이스를 제공합니다.

```java
public interface OAuth2UserService<R extends OAuth2UserRequest, U extends OAuth2User> {

    U loadUser(R userRequest)
            throws OAuth2AuthenticationException;
}
```

여기에서 사용되는 제네릭 타입은 다음과 같습니다.

| 타입 | 역할 |
|---|---|
| R | OAuth2 사용자 정보 조회에 필요한 요청 정보 |
| U | 외부 서비스로부터 조회한 사용자 정보 |
| OAuth2UserRequest | ClientRegistration과 Access Token 등을 포함하는 요청 객체 |
| OAuth2User | Spring Security에서 사용하는 OAuth2 사용자 객체 |
| OAuth2AuthenticationException | 사용자 정보 조회 및 인증 과정에서 발생하는 예외 |

인터페이스에 정의된 핵심 메서드는 다음과 같습니다.

```java
OAuth2User loadUser(OAuth2UserRequest userRequest);
```

실제 시그니처에는 예외 선언이 포함되지만, 핵심적인 역할은 `OAuth2UserRequest`를 입력받아 `OAuth2User`를 반환하는 것입니다.

여기에서 중요한 점은 `OAuth2UserService`가 일반적인 아이디와 비밀번호 기반 인증에서 사용하는 `UserDetailsService`와는 다른 역할을 한다는 것입니다.

`UserDetailsService`는 일반적으로 자체 데이터베이스에서 사용자를 조회하기 위해 사용합니다.

반면 `OAuth2UserService`는 외부 OAuth2 제공자로부터 사용자 정보를 가져오기 위한 인터페이스입니다.

#### 2. DefaultOAuth2UserService란?

Spring Security는 `OAuth2UserService` 인터페이스의 기본 구현체로 `DefaultOAuth2UserService`를 제공합니다.

```java
public class DefaultOAuth2UserService
        implements OAuth2UserService<OAuth2UserRequest, OAuth2User> {
}
```

이 클래스는 OAuth2 제공자의 UserInfo Endpoint를 호출하여 사용자 정보를 가져오는 기능을 제공합니다.

주요 역할은 다음과 같습니다.

1. OAuth2UserRequest에서 Access Token을 확인합니다.
2. ClientRegistration에 등록된 UserInfo Endpoint를 확인합니다.
3. Access Token을 사용하여 사용자 정보 API를 호출합니다.
4. 외부 서비스에서 반환한 사용자 정보를 Map 형태로 처리합니다.
5. OAuth2User 객체를 생성하여 반환합니다.

따라서 외부 사용자 정보를 가져오기 위한 HTTP 요청을 처음부터 직접 구현할 필요는 없습니다.

기본적인 사용자 정보 조회는 `DefaultOAuth2UserService`에 위임하고, 애플리케이션에 필요한 추가 처리만 구현하면 됩니다.

#### 3. 왜 DefaultOAuth2UserService를 상속받는가?

기본 구현체를 그대로 사용해도 외부 서비스에서 사용자 정보를 가져올 수 있습니다.

하지만 실제 서비스에서는 사용자 정보를 조회한 이후 추가적인 작업이 필요합니다.

대표적으로 다음과 같은 작업이 있습니다.

- 구글과 네이버의 사용자 정보 구조를 통일
- 자체 회원 데이터베이스에서 사용자 조회
- 최초 로그인 사용자의 회원가입 처리
- 기존 회원의 이메일 및 프로필 정보 갱신
- 사용자별 서비스 권한 부여
- 자체 JWT 발급에 필요한 사용자 정보 구성

이러한 로직을 처리하려면 사용자 정보 조회 이후의 처리 과정을 확장해야 합니다.

따라서 `DefaultOAuth2UserService`를 상속받고 `loadUser()` 메서드를 재정의하는 방식을 사용할 수 있습니다.

```java
@Service
public class CustomOAuth2UserService extends DefaultOAuth2UserService {

    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest)
            throws OAuth2AuthenticationException {

        OAuth2User oAuth2User = super.loadUser(userRequest);

        // 사용자 정보 가공 및 자체 회원 처리

        return oAuth2User;
    }
}
```

핵심은 다음 코드입니다.

```java
OAuth2User oAuth2User = super.loadUser(userRequest);
```

부모 클래스의 `loadUser()`를 호출하면 외부 서비스에 대한 사용자 정보 조회가 진행됩니다.

따라서 하위 클래스에서는 조회한 사용자 정보를 어떻게 처리할 것인지에 집중할 수 있습니다.

---

### 왜 사용하는가?

#### 1. 외부 인증 시스템과 자체 회원 시스템을 연결

OAuth2 로그인에 성공했다고 해서 자체 서비스의 회원 정보가 자동으로 생성되는 것은 아닙니다.

구글이나 네이버가 제공하는 사용자 정보에는 자체 서비스에서 사용하는 회원 번호, 권한, 가입 상태 등의 정보가 존재하지 않습니다.

예를 들어 자체 회원 시스템에서 다음 정보를 관리한다고 가정하겠습니다.

```text
userId
username
email
role
status
createdAt
```

외부 서비스에서는 다음과 같은 정보만 제공할 수 있습니다.

```text
providerId
name
email
```

따라서 외부 사용자 정보를 자체 회원 정보와 연결하는 과정이 필요합니다.

`CustomOAuth2UserService`는 이러한 작업을 수행하기 좋은 확장 지점입니다.

#### 2. 소셜 로그인 제공자별 차이 제거

구글과 네이버는 사용자 정보를 서로 다른 JSON 구조로 반환합니다.

만약 제공자별 응답 구조를 서비스 전반에서 직접 처리한다면 다음과 같은 문제가 발생할 수 있습니다.

```java
if (provider.equals("naver")) {
    // 네이버 사용자 정보 처리
} else if (provider.equals("google")) {
    // 구글 사용자 정보 처리
}
```

이러한 조건문이 여러 서비스에 반복되면 새로운 제공자를 추가할 때 수정해야 하는 코드가 증가합니다.

따라서 제공자별 응답을 공통 인터페이스로 변환하여 서비스의 나머지 영역에서는 동일한 사용자 정보 구조를 사용하도록 만드는 것이 좋습니다.

#### 3. 서비스 확장성 확보

사용자 정보 처리 구조가 분리되어 있다면 새로운 OAuth2 제공자를 추가할 때 기존 회원 처리 로직을 크게 수정하지 않아도 됩니다.

예를 들어 Kakao 로그인을 추가한다면 Kakao의 사용자 정보 구조를 해석하는 구현체만 추가할 수 있습니다.

이러한 설계는 인터페이스 기반의 다형성을 활용하여 외부 서비스의 차이를 캡슐화하는 방법입니다.

---

### 주요 특징

#### 1. OAuth2UserRequest는 어떤 정보를 가지고 있는가?

`OAuth2UserRequest`에는 사용자 정보 조회에 필요한 정보가 포함되어 있습니다.

대표적으로 다음 정보를 사용할 수 있습니다.

| 메서드 | 설명 |
|---|---|
| getClientRegistration() | OAuth2 클라이언트 등록 정보 |
| getAccessToken() | 외부 인증 서버가 발급한 Access Token |
| getAdditionalParameters() | 토큰 응답의 추가 파라미터 |

예를 들어 다음 코드를 사용할 수 있습니다.

```java
ClientRegistration clientRegistration =
        userRequest.getClientRegistration();
```

클라이언트 등록 정보를 통해 어떤 OAuth2 제공자의 요청인지 구분할 수 있습니다.

```java
String registrationId =
        clientRegistration.getRegistrationId();
```

네이버 로그인이라면 다음과 같은 값이 반환됩니다.

```text
naver
```

구글 로그인이라면 다음과 같은 값이 반환됩니다.

```text
google
```

따라서 `registrationId`를 기준으로 제공자별 사용자 정보 처리 로직을 분기할 수 있습니다.

#### 2. OAuth2User는 어떤 정보를 제공하는가?

`OAuth2User`는 Spring Security가 사용하는 OAuth2 사용자 정보 인터페이스입니다.

대표적으로 다음 메서드를 제공합니다.

```java
Map<String, Object> getAttributes();

Collection<? extends GrantedAuthority> getAuthorities();

String getName();
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 설명 |
|---|---|
| getAttributes() | 외부 서비스에서 전달받은 사용자 속성 |
| getAuthorities() | 인증된 사용자에게 부여된 권한 |
| getName() | OAuth2 사용자 식별에 사용되는 이름 |

여기서 `getAttributes()`는 제공자가 반환하는 사용자 정보를 Map 형태로 제공합니다.

반면 `getAuthorities()`는 Spring Security의 인가 처리에 사용되는 권한 정보를 제공합니다.

두 정보는 목적이 다르기 때문에 구분해야 합니다.

#### 3. 사용자 정보 구조는 제공자마다 다르다

OAuth2는 외부 서비스에 대한 접근 권한을 위임하는 방법을 정의하지만, 모든 제공자가 동일한 사용자 정보 JSON 구조를 사용하도록 강제하지는 않습니다.

따라서 제공자마다 사용자 정보 구조가 달라질 수 있습니다.

이번에는 네이버와 구글의 사용자 정보를 비교하겠습니다.

---

### 예제

#### 1. 프로젝트 구조

사용자 정보 처리 로직을 구현하기 위해 다음과 같이 패키지를 구성할 수 있습니다.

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
    └── GoogleResponse.java
```

각 클래스의 역할은 다음과 같습니다.

| 클래스 | 역할 |
|---|---|
| SecurityConfig | OAuth2 로그인 및 사용자 서비스 등록 |
| CustomOAuth2UserService | 외부 사용자 정보 조회 및 제공자 분기 |
| OAuth2Response | 공통 사용자 정보 인터페이스 |
| NaverResponse | 네이버 사용자 정보 변환 |
| GoogleResponse | 구글 사용자 정보 변환 |

이 구조에서는 외부 사용자 정보를 획득하는 부분과 제공자별 데이터를 변환하는 부분을 분리합니다.

#### 2. CustomOAuth2UserService 생성

먼저 `service` 패키지에 `CustomOAuth2UserService` 클래스를 생성합니다.

```java
package com.example.oauth2.service;

import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;

@Service
public class CustomOAuth2UserService extends DefaultOAuth2UserService {

    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest)
            throws OAuth2AuthenticationException {

        OAuth2User oAuth2User = super.loadUser(userRequest);

        String registrationId =
                userRequest.getClientRegistration().getRegistrationId();

        return oAuth2User;
    }
}
```

위 코드에서 `@Service`는 해당 클래스를 Spring Bean으로 등록하는 역할을 합니다.

`DefaultOAuth2UserService`를 상속받았기 때문에 기본 사용자 정보 조회 기능을 재사용할 수 있습니다.

또한 `loadUser()`를 재정의하여 사용자 정보를 가져온 이후의 로직을 직접 구성할 수 있습니다.

#### 3. super.loadUser() 동작 원리

다음 코드를 자세히 살펴보겠습니다.

```java
OAuth2User oAuth2User = super.loadUser(userRequest);
```

`super`는 부모 클래스의 메서드를 호출할 때 사용하는 키워드입니다.

여기에서는 `DefaultOAuth2UserService`의 `loadUser()`를 호출합니다.

호출이 완료되면 외부 서비스로부터 조회한 사용자 정보를 `OAuth2User` 객체로 받을 수 있습니다.

```mermaid
sequenceDiagram
    participant C as CustomOAuth2UserService
    participant D as DefaultOAuth2UserService
    participant R as Resource Server

    C->>D: super.loadUser(userRequest)

    D->>D: ClientRegistration 확인
    D->>D: Access Token 확인

    D->>R: Access Token을 이용한 사용자 정보 요청

    R-->>D: 사용자 정보 JSON 반환

    D->>D: OAuth2User 생성

    D-->>C: OAuth2User 반환
```

여기서 `CustomOAuth2UserService`는 사용자 정보를 직접 조회하는 HTTP 로직을 구현하지 않았습니다.

기본 구현체가 이미 제공하는 기능을 활용했기 때문입니다.

#### 4. registrationId를 이용해 제공자 구분

다음으로 사용자 정보가 어떤 소셜 로그인 제공자에서 전달되었는지 확인합니다.

```java
String registrationId =
        userRequest.getClientRegistration().getRegistrationId();
```

`getClientRegistration()`은 OAuth2 클라이언트 등록 정보를 반환합니다.

`getRegistrationId()`는 해당 클라이언트의 식별자를 반환합니다.

예를 들어 다음과 같은 조건문을 작성할 수 있습니다.

```java
if (registrationId.equals("naver")) {

    // 네이버 사용자 정보 처리

} else if (registrationId.equals("google")) {

    // 구글 사용자 정보 처리

}
```

이렇게 하면 서로 다른 소셜 로그인 제공자의 사용자 정보를 구분할 수 있습니다.

하지만 제공자가 반환하는 데이터 구조까지 조건문 내부에서 직접 처리하면 코드가 복잡해질 수 있습니다.

따라서 사용자 정보를 변환하는 별도의 클래스를 구성하겠습니다.

---

### OAuth2Response 인터페이스 구현

#### 1. OAuth2Response를 사용하는 이유

네이버와 구글은 서로 다른 사용자 정보 구조를 제공합니다.

그러나 자체 서비스에서 필요한 정보는 대부분 비슷합니다.

대표적으로 다음 정보가 필요합니다.

```text
소셜 로그인 제공자
제공자의 사용자 ID
이메일
이름
```

따라서 이러한 정보를 공통 인터페이스로 정의할 수 있습니다.

#### 2. OAuth2Response 작성

`dto` 패키지에 `OAuth2Response` 인터페이스를 생성합니다.

```java
package com.example.oauth2.dto;

public interface OAuth2Response {

    String getProvider();

    String getProviderId();

    String getEmail();

    String getName();
}
```

각 메서드는 다음과 같은 역할을 수행합니다.

| 메서드 | 역할 |
|---|---|
| getProvider() | 소셜 로그인 제공자 |
| getProviderId() | 제공자가 발급한 사용자 식별자 |
| getEmail() | 사용자 이메일 |
| getName() | 사용자 이름 |

예를 들어 네이버 사용자 정보를 처리할 때는 다음과 같은 값이 반환될 수 있습니다.

```text
getProvider()   -> naver
getProviderId() -> 123456789
getEmail()      -> user@naver.com
getName()       -> 홍길동
```

구글 사용자 정보도 동일한 메서드를 통해 조회할 수 있습니다.

```text
getProvider()   -> google
getProviderId() -> 987654321
getEmail()      -> user@gmail.com
getName()       -> 홍길동
```

이처럼 제공자별로 서로 다른 JSON 구조를 사용하더라도 공통 인터페이스를 통해 데이터를 일관된 형태로 처리할 수 있습니다.

---

### NaverResponse 구현

#### 1. 네이버 사용자 정보 응답 구조

네이버의 사용자 정보 API는 다음과 같은 형태의 JSON을 반환할 수 있습니다.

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

위 JSON은 구조를 설명하기 위한 예시입니다.

여기에서 중요한 부분은 다음 객체입니다.

```json
{
  "response": {
    "id": "123456789",
    "name": "홍길동",
    "email": "user@naver.com"
  }
}
```

사용자의 실제 정보는 `response` 객체 내부에 포함되어 있습니다.

따라서 사용자 ID나 이메일을 조회하려면 먼저 `response` 객체에 접근해야 합니다.

#### 2. NaverResponse 작성

`OAuth2Response` 인터페이스를 구현하는 `NaverResponse` 클래스를 생성합니다.

```java
package com.example.oauth2.dto;

import java.util.Map;

public class NaverResponse implements OAuth2Response {

    private final Map<String, Object> attributes;

    @SuppressWarnings("unchecked")
    public NaverResponse(Map<String, Object> attributes) {

        this.attributes =
                (Map<String, Object>) attributes.get("response");
    }

    @Override
    public String getProvider() {

        return "naver";
    }

    @Override
    public String getProviderId() {

        return (String) attributes.get("id");
    }

    @Override
    public String getEmail() {

        return (String) attributes.get("email");
    }

    @Override
    public String getName() {

        return (String) attributes.get("name");
    }
}
```

위 코드는 정상적인 네이버 응답 구조가 전달된다는 전제의 기본 구현입니다.

실제 운영 환경에서는 `response`가 없거나 예상하지 못한 타입으로 전달되는 경우에 대한 검증도 추가해야 합니다.

#### 3. 생성자 분석

다음 부분이 핵심입니다.

```java
@SuppressWarnings("unchecked")
public NaverResponse(Map<String, Object> attributes) {

    this.attributes =
            (Map<String, Object>) attributes.get("response");
}
```

`attributes`에는 외부 서비스에서 전달받은 사용자 정보가 담겨 있습니다.

네이버의 경우 최상위 Map에서 `response`라는 키를 조회해야 실제 사용자 정보에 접근할 수 있습니다.

```java
attributes.get("response");
```

따라서 생성자에서 `response` 객체를 별도로 추출하여 필드에 저장합니다.

이후 각 메서드는 해당 Map에서 필요한 사용자 정보를 조회합니다.

#### 4. getProvider() 분석

```java
@Override
public String getProvider() {

    return "naver";
}
```

`getProvider()`는 소셜 로그인 제공자를 반환합니다.

네이버를 나타내는 문자열을 반환하여 자체 서비스에서 로그인 제공자를 구분할 수 있도록 합니다.

#### 5. getProviderId() 분석

```java
@Override
public String getProviderId() {

    return (String) attributes.get("id");
}
```

`getProviderId()`는 네이버가 발급한 사용자 식별자를 반환합니다.

네이버 사용자 ID는 자체 서비스의 사용자 식별에 활용할 수 있습니다.

다만 네이버 ID는 자체 서비스의 회원 번호와는 다른 값입니다.

실무에서는 다음과 같은 구조로 관리하는 것이 좋습니다.

```text
provider = naver
providerId = 123456789
```

#### 6. getEmail() 분석

```java
@Override
public String getEmail() {

    return (String) attributes.get("email");
}
```

네이버가 제공한 이메일 정보를 반환합니다.

단, 사용자의 정보 제공 동의 상태에 따라 이메일이 존재하지 않을 수 있습니다.

따라서 이메일이 항상 전달된다고 가정해서는 안 됩니다.

#### 7. getName() 분석

```java
@Override
public String getName() {

    return (String) attributes.get("name");
}
```

사용자의 이름을 반환합니다.

이름 역시 사용자가 정보 제공에 동의한 경우에 사용할 수 있습니다.

---

### GoogleResponse 구현

#### 1. 구글 사용자 정보 응답 구조

구글의 사용자 정보는 네이버와 다른 구조를 사용합니다.

대표적으로 다음과 같은 JSON 형태를 사용할 수 있습니다.

```json
{
  "sub": "987654321",
  "name": "홍길동",
  "given_name": "길동",
  "family_name": "홍",
  "picture": "https://example.com/profile.jpg",
  "email": "user@gmail.com",
  "email_verified": true
}
```

위 JSON은 설명을 위한 예시입니다.

네이버와 달리 `response`라는 중첩 객체가 없습니다.

대부분의 사용자 정보가 최상위 객체에 존재합니다.

따라서 구글 사용자 정보는 전달받은 Map을 그대로 활용할 수 있습니다.

#### 2. GoogleResponse 작성

```java
package com.example.oauth2.dto;

import java.util.Map;

public class GoogleResponse implements OAuth2Response {

    private final Map<String, Object> attributes;

    public GoogleResponse(Map<String, Object> attributes) {

        this.attributes = attributes;
    }

    @Override
    public String getProvider() {

        return "google";
    }

    @Override
    public String getProviderId() {

        return (String) attributes.get("sub");
    }

    @Override
    public String getEmail() {

        return (String) attributes.get("email");
    }

    @Override
    public String getName() {

        return (String) attributes.get("name");
    }
}
```

#### 3. NaverResponse와 GoogleResponse의 차이

두 클래스는 동일한 인터페이스를 구현하지만 내부 처리 방식은 다릅니다.

| 구분 | NaverResponse | GoogleResponse |
|---|---|---|
| 제공자 | naver | google |
| 사용자 정보 위치 | response 객체 내부 | 최상위 객체 |
| 사용자 ID | id | sub |
| 이메일 | email | email |
| 이름 | name | name |
| 공통 인터페이스 | OAuth2Response | OAuth2Response |

특히 생성자에서 차이가 발생합니다.

네이버는 다음과 같이 중첩 객체를 조회합니다.

```java
this.attributes =
        (Map<String, Object>) attributes.get("response");
```

반면 구글은 전달받은 Map을 그대로 사용합니다.

```java
this.attributes = attributes;
```

사용자 ID를 조회하는 방식도 다릅니다.

네이버는 다음과 같이 조회합니다.

```java
attributes.get("id");
```

구글은 다음과 같이 조회합니다.

```java
attributes.get("sub");
```

이러한 차이를 각각의 구현 클래스에 캡슐화하면 서비스의 나머지 영역에서는 동일한 인터페이스로 사용자 정보를 처리할 수 있습니다.

---

### CustomOAuth2UserService에 사용자 정보 처리 적용

#### 1. 제공자별 응답 객체 생성

앞서 구현한 `NaverResponse`와 `GoogleResponse`를 `CustomOAuth2UserService`에 적용하겠습니다.

```java
package com.example.oauth2.service;

import com.example.oauth2.dto.GoogleResponse;
import com.example.oauth2.dto.NaverResponse;
import com.example.oauth2.dto.OAuth2Response;

import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;

@Service
public class CustomOAuth2UserService extends DefaultOAuth2UserService {

    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest)
            throws OAuth2AuthenticationException {

        OAuth2User oAuth2User = super.loadUser(userRequest);

        String registrationId =
                userRequest.getClientRegistration().getRegistrationId();

        OAuth2Response oAuth2Response = null;

        if (registrationId.equals("naver")) {

            oAuth2Response =
                    new NaverResponse(oAuth2User.getAttributes());

        } else if (registrationId.equals("google")) {

            oAuth2Response =
                    new GoogleResponse(oAuth2User.getAttributes());

        } else {

            return null;
        }

        // 이후 자체 회원 처리 로직 구현

        return null;
    }
}
```

위 코드는 사용자 정보를 조회하고 제공자별 응답 모델로 변환하는 중간 단계입니다.

아직 정상적인 OAuth2 로그인 완료를 위한 `OAuth2User` 반환 로직이 구현되지 않았기 때문에 `null`을 반환하고 있습니다.

**실제 서비스에서는 이 상태로 사용해서는 안 됩니다.**

이번 구현 단계에서는 제공자별 사용자 정보를 공통 구조로 변환하는 과정에 집중하고, 실제 로그인에 사용할 사용자 객체를 반환하는 방법은 별도로 처리해야 합니다.

#### 2. 코드 동작 분석

먼저 외부 사용자 정보를 가져옵니다.

```java
OAuth2User oAuth2User = super.loadUser(userRequest);
```

다음으로 어떤 소셜 로그인 제공자의 요청인지 확인합니다.

```java
String registrationId =
        userRequest.getClientRegistration().getRegistrationId();
```

이후 공통 인터페이스 타입의 변수를 선언합니다.

```java
OAuth2Response oAuth2Response = null;
```

이 변수에는 네이버 또는 구글 사용자 정보를 처리하는 구현 객체가 저장됩니다.

네이버 로그인이라면 다음 코드가 실행됩니다.

```java
oAuth2Response =
        new NaverResponse(oAuth2User.getAttributes());
```

구글 로그인이라면 다음 코드가 실행됩니다.

```java
oAuth2Response =
        new GoogleResponse(oAuth2User.getAttributes());
```

이때 두 객체는 서로 다른 클래스이지만 동일한 인터페이스를 구현합니다.

따라서 이후 서비스 로직은 제공자에 관계없이 다음 메서드를 사용할 수 있습니다.

```java
oAuth2Response.getProvider();

oAuth2Response.getProviderId();

oAuth2Response.getEmail();

oAuth2Response.getName();
```

이것이 인터페이스를 활용한 사용자 정보 정규화의 핵심입니다.

---

### SecurityConfig에 CustomOAuth2UserService 등록

#### 1. OAuth2UserService 등록이 필요한 이유

`CustomOAuth2UserService`를 구현했다고 해서 Spring Security가 해당 클래스를 자동으로 OAuth2 사용자 정보 처리에 사용하는 것은 아닙니다.

직접 구현한 서비스를 OAuth2 Login 설정에 등록해야 합니다.

Spring Security에서는 `oauth2Login()`을 통해 OAuth2 로그인 기능을 구성할 수 있습니다.

이후 `userInfoEndpoint()`에서 사용자 정보 조회에 사용할 서비스를 지정할 수 있습니다.

#### 2. SecurityConfig 작성

```java
package com.example.oauth2.config;

import com.example.oauth2.service.CustomOAuth2UserService;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    private final CustomOAuth2UserService customOAuth2UserService;

    public SecurityConfig(
            CustomOAuth2UserService customOAuth2UserService
    ) {

        this.customOAuth2UserService = customOAuth2UserService;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http)
            throws Exception {

        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/", "/login", "/oauth2/**").permitAll()
                .anyRequest().authenticated()
            );

        http
            .oauth2Login(oauth2 -> oauth2
                .userInfoEndpoint(userInfo -> userInfo
                    .userService(customOAuth2UserService)
                )
            );

        return http.build();
    }
}
```

여기서 중요한 부분은 다음 코드입니다.

```java
.oauth2Login(oauth2 -> oauth2
    .userInfoEndpoint(userInfo -> userInfo
        .userService(customOAuth2UserService)
    )
);
```

`oauth2Login()`은 OAuth2 로그인 기능을 구성합니다.

`userInfoEndpoint()`는 OAuth2 사용자 정보 처리 관련 설정을 지정합니다.

`userService()`는 일반 OAuth2 사용자 정보를 조회하고 처리할 서비스를 지정합니다.

따라서 외부 인증 과정이 완료되고 사용자 정보를 조회해야 하는 시점에 커스텀 서비스가 사용됩니다.

다만 이 설정은 일반 OAuth2 로그인 사용자 서비스 등록에 해당합니다.

구글 OpenID Connect 인증을 사용하는 경우에는 별도로 고려해야 할 부분이 있으며, 이에 대해서는 뒤에서 살펴보겠습니다.

---

### 구조

#### 1. 전체 사용자 정보 처리 구조

지금까지 구현한 클래스들의 관계를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["OAuth2 로그인 요청"] --> B["Spring Security OAuth2 Client"]

    B --> C["외부 인증 서버"]

    C --> D["Authorization Code 발급"]

    D --> E["Access Token 발급"]

    E --> F["사용자 정보 조회"]

    F --> G["CustomOAuth2UserService"]

    G --> H["DefaultOAuth2UserService"]

    H --> I["OAuth2User 반환"]

    I --> J{"registrationId 확인"}

    J -->|naver| K["NaverResponse"]

    J -->|google| L["GoogleResponse"]

    K --> M["OAuth2Response"]

    L --> M

    M --> N["공통 사용자 정보 처리"]

    N --> O["자체 회원 시스템 연동"]
```

이 구조에서 Spring Security는 OAuth2 인증과 사용자 정보 조회를 담당합니다.

반면 개발자가 구현한 `CustomOAuth2UserService`는 조회한 사용자 정보를 애플리케이션에 맞게 처리합니다.

#### 2. 클래스 의존 관계

```mermaid
classDiagram

    class OAuth2Response {
        <<interface>>
        +getProvider() String
        +getProviderId() String
        +getEmail() String
        +getName() String
    }

    class NaverResponse {
        -attributes Map
        +getProvider() String
        +getProviderId() String
        +getEmail() String
        +getName() String
    }

    class GoogleResponse {
        -attributes Map
        +getProvider() String
        +getProviderId() String
        +getEmail() String
        +getName() String
    }

    class DefaultOAuth2UserService {
        +loadUser(OAuth2UserRequest) OAuth2User
    }

    class CustomOAuth2UserService {
        +loadUser(OAuth2UserRequest) OAuth2User
    }

    DefaultOAuth2UserService <|-- CustomOAuth2UserService

    OAuth2Response <|.. NaverResponse
    OAuth2Response <|.. GoogleResponse

    CustomOAuth2UserService ..> OAuth2Response
```

여기서 주목해야 할 설계 원칙은 다음과 같습니다.

**외부 제공자별 사용자 정보 구조는 각각의 구현 클래스에서 처리하고, 공통 사용자 정보는 인터페이스를 통해 접근합니다.**

이렇게 구성하면 새로운 제공자를 추가할 때 기존 구현을 크게 수정하지 않고 확장할 수 있습니다.

---

### 실무에서의 활용

#### 1. 사용자 정보를 그대로 로그에 출력하지 않는다

개발 초기에는 외부 서비스에서 어떤 사용자 정보가 전달되는지 확인하기 위해 다음 코드를 사용할 수 있습니다.

```java
System.out.println(oAuth2User.getAttributes());
```

하지만 운영 환경에서는 이러한 방식이 적절하지 않습니다.

`getAttributes()`에는 사용자 이름, 이메일, 프로필 정보 등이 포함될 수 있기 때문입니다.

사용자 정보를 그대로 로그에 출력하면 불필요한 개인정보가 로그 저장소에 보관될 수 있습니다.

따라서 다음과 같이 필요한 정보만 제한적으로 기록하는 것이 좋습니다.

```java
log.debug("OAuth2 login provider={}", registrationId);
```

사용자 식별 정보가 반드시 필요하다면 서비스의 로그 보관 정책에 따라 별도의 식별자를 사용하거나 마스킹하는 방법을 고려해야 합니다.

#### 2. 지원하지 않는 제공자를 명확하게 처리한다

기본 구현에서는 다음과 같이 처리했습니다.

```java
else {
    return null;
}
```

하지만 실제 서비스에서는 지원하지 않는 OAuth2 제공자에 대해 `null`을 반환하는 방식보다 명확한 예외를 발생시키는 것이 좋습니다.

예를 들어 다음과 같이 구현할 수 있습니다.

```java
throw new OAuth2AuthenticationException(
    new OAuth2Error("unsupported_provider")
);
```

이러한 처리를 적용하면 어떤 이유로 인증에 실패했는지 구분하기 쉽습니다.

#### 3. 제공자별 사용자 정보 검증을 추가한다

외부 서비스에서 제공하는 사용자 정보는 항상 동일하다고 보장할 수 없습니다.

사용자가 정보 제공에 동의하지 않았거나, 외부 API의 응답 형식이 변경되는 상황이 발생할 수 있습니다.

따라서 네이버 사용자 정보를 처리할 때는 중첩 객체가 정상적으로 존재하는지 검증해야 합니다.

예를 들어 다음과 같이 구현할 수 있습니다.

```java
@SuppressWarnings("unchecked")
public NaverResponse(Map<String, Object> attributes) {

    Object response = attributes.get("response");

    if (!(response instanceof Map<?, ?>)) {

        throw new OAuth2AuthenticationException(
            new OAuth2Error("invalid_naver_response")
        );
    }

    this.attributes = (Map<String, Object>) response;
}
```

이렇게 하면 예상하지 못한 응답을 받았을 때 무작정 `NullPointerException`이 발생하는 상황을 줄일 수 있습니다.

다만 실제 운영 코드에서는 `id`와 같은 필수 속성이 존재하는지도 추가로 검증하는 것이 좋습니다.

#### 4. 사용자 식별자는 provider와 providerId를 함께 사용한다

네이버와 구글은 각각 고유한 사용자 식별자를 제공합니다.

하지만 서로 다른 제공자가 동일한 문자열의 사용자 ID를 제공할 가능성을 배제해서는 안 됩니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
네이버 사용자

provider = naver
providerId = 10001
```

```text
구글 사용자

provider = google
providerId = 10001
```

사용자 ID만으로 회원을 식별하면 두 사용자를 동일한 회원으로 처리할 위험이 있습니다.

따라서 다음 두 값을 조합하여 사용해야 합니다.

```text
provider + providerId
```

데이터베이스에서는 두 컬럼에 복합 유니크 제약조건을 설정하는 방법을 고려할 수 있습니다.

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

이 구조는 OAuth2 제공자가 추가되어도 사용자 계정을 안정적으로 구분할 수 있도록 도와줍니다.

#### 5. 이메일을 사용자 고유 식별자로 사용하지 않는다

소셜 로그인 제공자가 반환한 이메일은 변경될 수 있습니다.

또한 사용자 정보 제공 동의 여부에 따라 이메일이 전달되지 않을 수도 있습니다.

따라서 이메일만을 기준으로 사용자를 식별하는 것은 위험할 수 있습니다.

구글에서는 `sub`를, 네이버에서는 제공된 `id`를 사용하는 것이 적절합니다.

이메일은 사용자 식별을 위한 고유키보다는 연락처 또는 부가적인 계정 정보로 관리하는 것이 좋습니다.

#### 6. 외부 API 장애를 고려한다

`DefaultOAuth2UserService`는 외부 제공자의 UserInfo Endpoint를 호출합니다.

따라서 외부 API가 정상적으로 응답하지 않으면 사용자 정보 조회가 실패할 수 있습니다.

대표적으로 다음과 같은 상황이 발생할 수 있습니다.

| 장애 상황 | 영향 |
|---|---|
| 네트워크 연결 실패 | 사용자 정보 조회 실패 |
| 외부 API 응답 지연 | 로그인 지연 |
| Access Token 만료 또는 무효 | 사용자 정보 조회 거부 |
| 제공자 API 장애 | 로그인 실패 |
| 응답 형식 변경 | 사용자 정보 변환 실패 |

실무에서는 이러한 문제를 고려하여 적절한 타임아웃, 오류 처리 및 모니터링을 구성해야 합니다.

특히 외부 API 호출이 실패했다고 해서 모든 요청을 무조건 재시도하는 것은 적절하지 않습니다.

인증 오류와 일시적인 네트워크 오류를 구분하여 대응해야 합니다.

#### 7. 사용자 정보 변환과 회원 저장 로직을 분리한다

현재 예제에서는 `CustomOAuth2UserService` 내부에서 제공자별 응답을 처리합니다.

여기에 데이터베이스 저장 로직까지 모두 추가하면 클래스의 책임이 증가할 수 있습니다.

예를 들어 다음과 같이 책임을 분리할 수 있습니다.

```text
CustomOAuth2UserService
    |
    ├── 외부 사용자 정보 획득
    |
    ├── OAuth2Response 변환
    |
    └── OAuth2MemberService 호출
            |
            ├── 기존 회원 조회
            |
            ├── 신규 회원 등록
            |
            └── 회원 정보 갱신
```

이 구조에서는 외부 인증 처리와 회원 비즈니스 로직을 분리할 수 있습니다.

따라서 OAuth2 제공자의 API 변경과 자체 회원 정책 변경이 서로 다른 영역에서 처리됩니다.

#### 8. 새로운 제공자 추가를 고려한다

현재는 네이버와 구글만 지원하고 있습니다.

향후 카카오 로그인을 추가한다고 가정하겠습니다.

먼저 다음과 같은 클래스를 생성할 수 있습니다.

```java
public class KakaoResponse implements OAuth2Response {

    // 카카오 사용자 정보 구조에 맞춰 구현
}
```

이후 사용자 정보 변환 로직에 카카오를 추가할 수 있습니다.

```java
else if (registrationId.equals("kakao")) {

    oAuth2Response =
            new KakaoResponse(oAuth2User.getAttributes());
}
```

하지만 제공자 수가 증가할수록 조건문도 계속 증가합니다.

따라서 규모가 커진다면 Strategy Pattern이나 Factory Pattern을 활용하여 제공자별 사용자 정보 변환 로직을 분리하는 방법도 고려할 수 있습니다.

#### 9. OAuth2UserService와 JWT 발급 로직을 구분한다

이번에 구현한 `CustomOAuth2UserService`는 외부 사용자 정보를 획득하고 가공하기 위한 클래스입니다.

반면 자체 JWT 발급은 사용자 인증 완료 이후 별도의 로직으로 처리할 수 있습니다.

예를 들어 다음과 같이 구분할 수 있습니다.

```text
CustomOAuth2UserService
    |
    v
외부 사용자 정보 획득
    |
    v
자체 회원 식별
    |
    v
Spring Security 인증 완료
    |
    v
AuthenticationSuccessHandler
    |
    v
자체 JWT 발급
```

이처럼 분리하면 외부 인증 정보를 조회하는 역할과 자체 토큰을 발급하는 역할이 명확해집니다.

#### 10. 구글 OIDC 인증에서는 OidcUserService를 구분해야 한다

여기서는 반드시 짚고 넘어가야 할 중요한 차이점이 있습니다.

구글은 OpenID Connect를 지원합니다.

그리고 Spring Security는 일반 OAuth2 사용자 정보와 OIDC 사용자 정보를 서로 다른 경로로 처리할 수 있습니다.

| 구분 | 일반 OAuth2 | OpenID Connect |
|---|---|---|
| 대표 제공자 | 네이버 | 구글 |
| 사용자 서비스 | DefaultOAuth2UserService | OidcUserService |
| 요청 객체 | OAuth2UserRequest | OidcUserRequest |
| 반환 객체 | OAuth2User | OidcUser |
| 주요 설정 | userService() | oidcUserService() |

구글 OAuth2 Client 설정에 다음 Scope가 포함되어 있다고 가정하겠습니다.

```properties
spring.security.oauth2.client.registration.google.scope=openid,profile,email
```

`openid`가 포함되면 구글은 OIDC 인증 흐름을 사용할 수 있습니다.

이 경우 일반 OAuth2 사용자 서비스를 등록하는 다음 설정만으로는 구글 사용자 정보 처리 로직이 실행되지 않을 수 있습니다.

```java
.userInfoEndpoint(userInfo -> userInfo
    .userService(customOAuth2UserService)
)
```

이는 Spring Security에서 OIDC 사용자 처리를 별도로 지원하기 때문입니다.

OIDC 사용자 정보를 직접 처리하려면 다음과 같은 설정을 사용할 수 있습니다.

```java
.userInfoEndpoint(userInfo -> userInfo
    .userService(customOAuth2UserService)
    .oidcUserService(customOidcUserService)
)
```

여기서 `customOidcUserService`는 OIDC용 사용자 서비스를 의미합니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
@Bean
public OAuth2UserService<OidcUserRequest, OidcUser> customOidcUserService() {

    OidcUserService delegate = new OidcUserService();

    return userRequest -> {

        OidcUser oidcUser = delegate.loadUser(userRequest);

        String registrationId =
                userRequest.getClientRegistration().getRegistrationId();

        if ("google".equals(registrationId)) {

            OAuth2Response response =
                    new GoogleResponse(oidcUser.getClaims());

            // 사용자 식별 및 자체 회원 연동
            String providerId = response.getProviderId();
        }

        return oidcUser;
    };
}
```

이 코드에서 필요한 주요 import는 다음과 같습니다.

```java
import org.springframework.context.annotation.Bean;

import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;

import org.springframework.security.oauth2.core.oidc.user.OidcUser;

import com.example.oauth2.dto.GoogleResponse;
import com.example.oauth2.dto.OAuth2Response;
```

이 예시는 OIDC 인증 결과를 유지하면서 구글 사용자 정보를 읽는 최소 구성입니다.

자체 회원 저장이나 JWT 발급 로직은 아직 포함하지 않았습니다.

핵심은 `OidcUserService`를 통해 OIDC 사용자 정보를 조회하고, 해당 결과를 필요한 방식으로 처리한다는 것입니다.

구글 OIDC 인증에 대해서는 ID Token 검증과 사용자 정보 구성이 Spring Security의 OIDC 처리 흐름을 통해 이루어지도록 유지하는 것이 중요합니다.

#### 11. 중복 사용자 처리는 트랜잭션과 유니크 제약조건으로 보호한다

소셜 로그인 사용자의 최초 로그인 처리 과정에서는 회원 정보 조회 후 신규 회원을 등록할 수 있습니다.

하지만 동일한 사용자가 여러 요청을 동시에 보내면 중복 가입 문제가 발생할 수 있습니다.

예를 들어 두 요청이 동시에 다음 로직을 실행한다고 가정하겠습니다.

```text
사용자 조회
    |
    v
회원 없음
    |
    v
회원 등록
```

두 요청 모두 회원이 존재하지 않는다고 판단하면 중복 INSERT를 시도할 수 있습니다.

따라서 데이터베이스에서 다음 두 값에 대한 유니크 제약조건을 설정하는 것이 좋습니다.

```text
provider
provider_user_id
```

또한 중복 키 충돌이 발생한 경우 기존 회원을 다시 조회하는 방식으로 처리할 수 있습니다.

단순히 애플리케이션 코드에서 조회 후 저장하는 것만으로는 모든 동시성 문제를 해결할 수 없습니다.

#### 12. 사용자 정보 변환 로직을 단위 테스트로 검증한다

네이버와 구글의 사용자 정보 변환 로직은 외부 API 호출 없이도 테스트할 수 있습니다.

예를 들어 다음과 같이 네이버 응답 데이터를 생성할 수 있습니다.

```java
Map<String, Object> attributes = Map.of(
    "response", Map.of(
        "id", "123456789",
        "email", "user@naver.com",
        "name", "홍길동"
    )
);
```

이 데이터를 이용하여 `NaverResponse`를 생성합니다.

```java
OAuth2Response response =
        new NaverResponse(attributes);
```

이후 다음 항목을 검증할 수 있습니다.

```java
assertEquals("naver", response.getProvider());

assertEquals("123456789", response.getProviderId());

assertEquals("user@naver.com", response.getEmail());

assertEquals("홍길동", response.getName());
```

이 테스트는 JUnit 5의 `assertEquals`를 사용한 예시입니다.

구글에 대해서도 동일한 방식으로 테스트할 수 있습니다.

특히 필수 속성이 누락된 경우, 이메일이 없는 경우, 예상하지 못한 데이터 타입이 반환된 경우에 대한 테스트를 함께 작성하면 외부 API의 응답 변경에 더욱 안정적으로 대응할 수 있습니다.

---

### 정리

Spring Security OAuth2 Client에서 외부 사용자 정보를 처리하기 위해서는 `OAuth2UserService`의 역할을 이해해야 합니다.

Spring Security는 `DefaultOAuth2UserService`라는 기본 구현체를 제공하므로, 외부 사용자 정보 API를 호출하는 기능을 직접 구현하지 않고 재사용할 수 있습니다.

`CustomOAuth2UserService`에서는 기본 구현체가 가져온 사용자 정보를 전달받아 자체 서비스의 요구사항에 맞게 가공할 수 있습니다.

이번 구현에서는 다음과 같은 구조를 사용했습니다.

```text
DefaultOAuth2UserService
    |
    v
CustomOAuth2UserService
    |
    v
registrationId 확인
    |
    ├── naver
    |      |
    |      v
    |   NaverResponse
    |
    └── google
           |
           v
        GoogleResponse
    |
    v
OAuth2Response
    |
    v
공통 사용자 정보
```

이 구조의 핵심은 네이버와 구글의 사용자 정보 차이를 공통 인터페이스로 추상화했다는 점입니다.

네이버는 `response` 객체 내부에서 사용자 정보를 조회하지만, 구글은 일반적으로 최상위 속성에서 사용자 정보를 조회할 수 있습니다.

이러한 차이를 각각의 구현 클래스에서 처리하면 자체 서비스에서는 제공자에 관계없이 동일한 메서드로 사용자 정보에 접근할 수 있습니다.

또한 `SecurityConfig`의 `oauth2Login().userInfoEndpoint().userService()`를 통해 커스텀 사용자 서비스를 등록할 수 있습니다.

다만 구글과 같이 OpenID Connect를 사용하는 제공자는 `OidcUserService`를 활용하는 별도의 사용자 정보 처리 흐름이 존재한다는 점을 고려해야 합니다.

이번 단계에서는 사용자 정보를 조회하고 제공자별 응답을 공통 구조로 변환하는 방법을 구현했습니다.

실제 로그인 기능을 완성하기 위해서는 이후 자체 회원 조회 및 등록, 권한 부여, 인증 객체 생성, 자체 JWT 발급과 같은 추가적인 작업이 필요합니다.

#### 한 줄 요약

**Spring Security의 `DefaultOAuth2UserService`를 확장하여 외부 사용자 정보를 조회하고, `OAuth2Response` 인터페이스를 통해 네이버와 구글의 서로 다른 사용자 정보 구조를 공통된 형태로 변환할 수 있습니다.**
