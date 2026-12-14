---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 10. 추가적 보안 구상  
date: '2026-12-14 00:00:03 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 10. 추가적 보안 구상
[https://youtu.be/Y__6n73AlJk?si=zzOURW5YWBYw9nO3](https://youtu.be/Y__6n73AlJk?si=zzOURW5YWBYw9nO3)

# 스프링 JWT 심화 - 10. 추가적 보안 구상
{:toc}

---



### Spring Security JWT 심화 - IP 기반 인증 강화와 토큰 탈취 탐지 설계

Spring Security와 JWT를 이용하면 서버가 사용자별 HTTP 세션에 의존하지 않고도 인증 시스템을 구축할 수 있습니다.

사용자가 로그인에 성공하면 서버는 Access Token과 Refresh Token을 발급합니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 Access Token을 재발급받기 위해 사용합니다.

앞서 구현한 인증 시스템에서는 다음과 같은 기능을 구성했습니다.

| 구성요소 | 주요 역할 |
|---|---|
| LoginFilter | 로그인 인증 및 JWT 발급 |
| JWTUtil | JWT 생성, 서명 및 검증 |
| JWTFilter | Access Token 검증 및 인증 객체 생성 |
| ReissueController | Refresh Token을 이용한 토큰 재발급 |
| RefreshRepository | Refresh Token 서버 측 저장 |
| Refresh Token Rotation | 기존 Refresh Token 교체 |
| CustomLogoutFilter | Refresh Token 폐기 및 로그아웃 |

이러한 기능들을 연결하면 JWT의 발급부터 갱신, 검증, 로그아웃까지 주요 인증 생명주기를 관리할 수 있습니다.

하지만 실제 서비스를 운영하려면 추가적인 보안 문제도 고려해야 합니다.

대표적인 문제가 **유효한 JWT를 탈취한 공격자가 정상 사용자처럼 API에 접근하는 상황**입니다.

일반적인 JWT 인증에서는 서버가 다음 정보를 검증합니다.

```text
JWT 서명

JWT 만료 시간

JWT category

사용자 식별자

사용자 권한
```

이러한 검증을 통해 JWT가 정상적으로 발급된 토큰인지 판단할 수 있습니다.

하지만 JWT의 서명이 정상이라고 해서 해당 토큰을 요청한 사람이 반드시 정상 사용자라는 사실까지 보장할 수는 없습니다.

예를 들어 정상 사용자가 서울에서 로그인한 뒤 JWT를 발급받았다고 가정하겠습니다.

```text
정상 사용자

접속 IP: 203.0.113.10

Access Token: JWT_A
```

그런데 공격자가 JWT_A를 탈취하여 다른 네트워크에서 API를 호출했습니다.

```text
공격자

접속 IP: 198.51.100.20

Access Token: JWT_A
```

두 요청에 포함된 JWT는 동일합니다.

따라서 서버가 JWT의 서명과 만료 시간만 검증한다면 공격자의 요청도 인증에 성공할 수 있습니다.

그렇다면 다음 정보를 추가로 비교하면 어떨까요?

**로그인할 때 사용한 IP 주소와 현재 API 요청의 IP 주소가 동일한지 확인하는 것입니다.**

이 방법을 활용하면 서로 다른 네트워크에서 동일한 JWT를 사용하는 상황을 탐지할 수 있습니다.

다만 IP 주소는 사용자나 기기를 고유하게 식별하는 정보가 아닙니다.

따라서 IP 기반 검증은 단독 인증 수단이 아니라 **토큰 탈취 가능성을 판단하기 위한 추가적인 보안 계층**으로 이해해야 합니다.

---

### 개념

#### 1. IP 기반 인증 강화란?

IP 기반 인증 강화는 사용자가 로그인할 때 사용한 네트워크 정보를 기록하고, 이후 인증 요청의 네트워크 정보와 비교하는 방식입니다.

예를 들어 사용자가 다음 IP에서 로그인했다고 가정하겠습니다.

```text
로그인 IP

203.0.113.10
```

서버는 해당 로그인 세션과 IP 주소를 연결하여 저장합니다.

이후 사용자가 Access Token으로 API를 호출합니다.

```http
GET /api/users/me HTTP/1.1
Host: api.example.com
Authorization: Bearer <ACCESS_TOKEN>
```

서버는 해당 요청의 IP 주소를 확인합니다.

```text
현재 요청 IP

203.0.113.10
```

두 IP 주소가 동일하다면 기존 로그인 환경에서 발생한 요청일 가능성이 있습니다.

반면 다음과 같이 달라졌다면 어떻게 될까요?

```text
로그인 IP

203.0.113.10
```

```text
현재 요청 IP

198.51.100.20
```

서버는 기존 로그인 환경과 현재 요청 환경이 달라졌다는 사실을 확인할 수 있습니다.

이후 서비스 정책에 따라 요청을 거부하거나, 추가 인증을 요구하거나, 보안 알림을 전송할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 로그인"] --> B["JWT 발급"]

    B --> C["로그인 IP 확인"]

    C --> D["로그인 세션과 IP 저장"]

    D --> E["클라이언트 API 요청"]

    E --> F["JWTFilter"]

    F --> G["JWT 서명 및 만료 검증"]

    G --> H["현재 요청 IP 확인"]

    H --> I["기존 로그인 IP 조회"]

    I --> J{"IP 동일 여부"}

    J -->|동일| K["추가 인증 정책 통과"]

    K --> L["API 처리"]

    J -->|변경| M["위험 상황 판단"]

    M --> N["재인증 또는 추가 확인"]
```

이러한 방식에서는 JWT의 암호학적 유효성뿐 아니라 요청이 발생한 환경도 함께 판단합니다.

#### 2. IP 주소와 사용자 식별자의 차이

여기서 중요한 질문이 있습니다.

**IP 주소만으로 특정 사용자를 식별할 수 있을까요?**

정답은 그렇지 않다는 것입니다.

IP 주소는 네트워크 통신에 사용하는 주소입니다.

특정 사용자나 특정 기기에 영구적으로 연결된 식별자가 아닙니다.

예를 들어 가정에서 여러 기기가 하나의 공유기를 사용한다고 가정하겠습니다.

```text
가정용 공유기

공인 IP: 203.0.113.10
       |
       +-- 데스크톱
       |
       +-- 노트북
       |
       +-- 스마트폰
       |
       +-- 태블릿
```

이러한 기기들은 NAT 환경에서 동일한 공인 IP로 외부 서비스에 접근할 수 있습니다.

따라서 서버가 확인한 공인 IP만으로 어떤 기기에서 요청했는지 정확하게 구분할 수 없습니다.

반대로 하나의 기기에서 여러 공인 IP를 사용할 수도 있습니다.

```text
노트북
   |
   +-- 집 Wi-Fi
   |
   +-- 회사 Wi-Fi
   |
   +-- 모바일 핫스팟
   |
   +-- VPN
```

따라서 IP 주소를 인증 보안에 활용할 때는 다음 두 가지 사실을 기억해야 합니다.

**동일한 IP라고 해서 반드시 동일한 사용자라는 의미는 아닙니다.**

**IP가 변경되었다고 해서 반드시 공격자가 접근했다는 의미도 아닙니다.**

---

### 왜 사용하는가?

#### 1. JWT 탈취 상황을 추가로 탐지하기 위해

JWT는 일반적으로 Bearer Token 방식으로 사용됩니다.

Bearer Token은 토큰을 보유한 주체가 해당 토큰을 이용하여 요청할 수 있는 인증 방식입니다.

예를 들어 다음과 같습니다.

```http
Authorization: Bearer <ACCESS_TOKEN>
```

서버는 JWT의 서명과 만료 시간을 검증합니다.

검증에 성공하면 JWT에 포함된 사용자 정보를 바탕으로 인증을 처리합니다.

문제는 공격자가 해당 JWT를 확보했을 때입니다.

```mermaid
sequenceDiagram
    participant U as 정상 사용자
    participant A as 공격자
    participant S as API Server

    U->>S: 로그인 요청

    S-->>U: JWT_A 발급

    Note over U,A: JWT_A 유출

    A->>S: JWT_A로 API 요청

    S->>S: JWT 서명 및 만료 검증

    S-->>A: 유효한 JWT라면 인증 가능
```

이때 IP 기반 위험 탐지를 추가하면 다음과 같은 검증을 수행할 수 있습니다.

```mermaid
sequenceDiagram
    participant U as 정상 사용자
    participant A as 공격자
    participant S as API Server
    participant D as Login Session Store

    U->>S: IP_A에서 로그인

    S->>D: 로그인 세션과 IP_A 저장

    S-->>U: JWT_A 발급

    Note over U,A: JWT_A 유출

    A->>S: IP_B에서 JWT_A로 요청

    S->>S: JWT 검증

    S->>D: JWT_A의 로그인 세션 조회

    D-->>S: 로그인 IP_A

    S->>S: IP_A와 IP_B 비교

    S-->>A: 추가 인증 요구 또는 요청 거부
```

이러한 구조는 기존 JWT 검증만으로는 확인하기 어려운 환경 변화를 탐지하는 데 도움이 됩니다.

다만 공격자가 정상 사용자와 동일한 네트워크를 사용한다면 IP 비교만으로 구분하기 어려울 수 있습니다.

#### 2. 인증 환경 변경을 감지하기 위해

IP 주소 변경은 반드시 공격을 의미하지는 않지만 사용자의 인증 환경이 변경되었다는 신호가 될 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
기존 로그인

국가: 대한민국

네트워크: 가정용 인터넷

브라우저: Chrome
```

```text
새로운 요청

국가: 다른 국가

네트워크: 데이터센터

브라우저: Chrome
```

기존 사용자와 다른 네트워크에서 요청이 발생했다면 서버는 이를 위험 신호로 활용할 수 있습니다.

특히 짧은 시간 안에 서로 먼 지역에서 동일한 인증 정보가 사용되는 상황은 추가적인 확인이 필요할 수 있습니다.

다만 IP 기반 위치 정보는 실제 사용자의 물리적 위치를 정확하게 나타내지 않습니다.

VPN이나 프록시를 사용하는 경우 실제 위치와 IP 기반 위치가 다를 수 있습니다.

#### 3. 민감한 기능에 추가 인증을 적용하기 위해

모든 API 요청에 동일한 수준의 보안을 적용할 필요는 없습니다.

예를 들어 다음 기능을 비교해 보겠습니다.

```text
게시글 목록 조회
```

```text
비밀번호 변경
```

```text
등록된 결제 수단 변경
```

```text
관리자 권한 변경
```

일반적인 게시글 조회와 관리자 권한 변경은 보안 요구사항이 다릅니다.

따라서 IP 변경이 감지되었을 때 모든 기능을 차단하기보다 민감한 기능에서 추가 인증을 요구하는 구조도 고려할 수 있습니다.

이러한 접근을 위험 기반 인증(Risk-Based Authentication)이라고 합니다.

---

### 주요 특징

#### 1. 로그인 시 JWT와 IP 주소를 연결한다

먼저 로그인 성공 시 사용자의 IP 주소를 확인합니다.

예를 들어 다음과 같습니다.

```text
사용자: user01

로그인 IP: 203.0.113.10
```

서버는 사용자 인증에 성공한 뒤 Access Token과 Refresh Token을 발급합니다.

동시에 로그인 시점의 IP 주소를 저장합니다.

기본적인 저장 구조는 다음과 같이 생각할 수 있습니다.

| 필드 | 값 |
|---|---|
| username | user01 |
| accessToken | JWT_A |
| loginIp | 203.0.113.10 |
| createdAt | 로그인 시각 |

이후 Access Token이 전달되면 해당 토큰과 연결된 IP 주소를 조회하여 비교할 수 있습니다.

다만 실제 서비스에서는 **Access Token 원문을 DB에 그대로 저장하기보다 로그인 세션 식별자를 발급하고, JWT에 해당 식별자를 포함하는 구조**를 고려할 수 있습니다.

예를 들어 다음과 같습니다.

```text
JWT
   |
   +-- username
   |
   +-- role
   |
   +-- sessionId
```

서버에서는 다음과 같은 데이터를 관리합니다.

```text
LoginSession
   |
   +-- sessionId
   |
   +-- username
   |
   +-- loginIp
   |
   +-- status
```

이렇게 하면 Access Token이 재발급되더라도 동일한 로그인 세션과 연결할 수 있습니다.

#### 2. Access Token 요청 시 현재 IP와 비교한다

사용자가 API를 호출하면 JWTFilter에서 Access Token을 검증합니다.

기존에는 다음 검증을 수행했습니다.

```text
JWT 존재 여부
       |
       v
JWT 서명 검증
       |
       v
JWT 만료 검증
       |
       v
category == access
       |
       v
Authentication 생성
```

여기에 IP 기반 검증을 추가할 수 있습니다.

```text
JWT 존재 여부
       |
       v
JWT 서명 및 만료 검증
       |
       v
category == access
       |
       v
로그인 세션 식별자 추출
       |
       v
현재 요청 IP 확인
       |
       v
로그인 세션의 IP 조회
       |
       v
IP 변경 여부 판단
       |
       v
Authentication 생성 또는 추가 인증 요구
```

중요한 점은 JWT 서명 검증 이전에 사용자 정의 클레임을 신뢰해서는 안 된다는 것입니다.

반드시 검증된 JWT에서 로그인 세션 식별자를 추출해야 합니다.

#### 3. IP 변경 시 재로그인을 요구할 수 있다

가장 단순한 정책은 IP 주소가 변경되면 요청을 거부하는 것입니다.

```text
로그인 IP == 요청 IP

→ 요청 허용
```

```text
로그인 IP != 요청 IP

→ 재로그인 요구
```

이 방식은 구조가 비교적 단순합니다.

하지만 일반적인 인터넷 서비스에서는 정상 사용자의 IP도 변경될 수 있으므로 오탐이 발생할 가능성이 있습니다.

따라서 IP가 변경되었다는 이유만으로 무조건 로그아웃시키는 정책은 신중하게 적용해야 합니다.

---

### 예제

### 1. Spring Boot에서 클라이언트 IP 확인하기

Spring Boot Servlet 환경에서는 `HttpServletRequest`를 이용하여 요청 IP를 조회할 수 있습니다.

가장 기본적인 메서드는 다음과 같습니다.

```java
request.getRemoteAddr();
```

예를 들어 다음과 같은 Controller를 작성할 수 있습니다.

```java
package com.example.springjwt.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ClientIpController {

    @GetMapping("/api/client-ip")
    public String getClientIp(
            HttpServletRequest request
    ) {

        return request.getRemoteAddr();
    }
}
```

이 API를 호출하면 서버가 확인한 원격 주소를 반환합니다.

예를 들어 다음과 같습니다.

```text
203.0.113.10
```

다만 중요한 주의사항이 있습니다.

**`getRemoteAddr()`가 항상 최종 사용자의 공인 IP를 반환하는 것은 아닙니다.**

애플리케이션 앞에 Reverse Proxy나 Load Balancer가 있다면 프록시 서버의 IP가 반환될 수 있습니다.

이 문제는 뒤에서 자세히 설명하겠습니다.

---

### 2. IP 주소 저장을 위한 LoginSession 설계

앞서 구현한 Refresh Token 저장소와 별개로 로그인 세션 정보를 관리하는 구조를 고려하겠습니다.

이번 예제에서는 다음 정보를 저장합니다.

| 필드 | 역할 |
|---|---|
| id | 로그인 세션 식별자 |
| username | 사용자 이름 |
| loginIp | 로그인 시 IP |
| active | 세션 사용 가능 여부 |

사용자가 로그인하면 새로운 세션 식별자를 생성합니다.

해당 식별자는 JWT에도 포함됩니다.

이렇게 하면 JWT가 재발급되더라도 동일한 로그인 세션을 추적할 수 있습니다.

#### LoginSession.java

```java
package com.example.springjwt.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "login_session")
public class LoginSession {

    @Id
    @Column(length = 36)
    private String id;

    @Column(nullable = false)
    private String username;

    @Column(nullable = false, length = 45)
    private String loginIp;

    @Column(nullable = false)
    private boolean active;

    protected LoginSession() {
    }

    public LoginSession(
            String id,
            String username,
            String loginIp
    ) {

        this.id = id;
        this.username = username;
        this.loginIp = loginIp;
        this.active = true;
    }

    public String getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }

    public String getLoginIp() {
        return loginIp;
    }

    public boolean isActive() {
        return active;
    }

    public void revoke() {
        this.active = false;
    }
}
```

이 Entity는 로그인 세션과 IP를 연결하기 위한 최소 예제입니다.

`loginIp`의 길이를 45로 설정한 이유는 IPv4뿐 아니라 IPv6 주소도 저장할 수 있도록 하기 위해서입니다.

실제 서비스에서는 세션 생성 시각, 만료 시각, 마지막 요청 시각 등도 함께 관리하는 것이 좋습니다.

#### LoginSessionRepository.java

```java
package com.example.springjwt.repository;

import com.example.springjwt.entity.LoginSession;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LoginSessionRepository
        extends JpaRepository<LoginSession, String> {
}
```

`JpaRepository`를 상속하면 세션을 저장하거나 식별자로 조회할 수 있습니다.

```java
loginSessionRepository.save(session);
```

```java
loginSessionRepository.findById(sessionId);
```

---

### 3. 로그인 시 IP 주소 저장

로그인에 성공하면 사용자의 IP를 조회합니다.

```java
String clientIp = request.getRemoteAddr();
```

이후 로그인 세션 식별자를 생성합니다.

```java
String sessionId =
        UUID.randomUUID().toString();
```

그리고 LoginSession 객체를 생성합니다.

```java
LoginSession session =
        new LoginSession(
                sessionId,
                username,
                clientIp
        );
```

마지막으로 DB에 저장합니다.

```java
loginSessionRepository.save(session);
```

이 과정을 하나의 Service로 분리할 수 있습니다.

#### LoginSessionService.java

```java
package com.example.springjwt.service;

import com.example.springjwt.entity.LoginSession;
import com.example.springjwt.repository.LoginSessionRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;
import java.util.UUID;

@Service
public class LoginSessionService {

    private final LoginSessionRepository repository;

    public LoginSessionService(
            LoginSessionRepository repository
    ) {
        this.repository = repository;
    }

    /**
     * 로그인 세션 생성
     */
    @Transactional
    public String createSession(
            String username,
            String clientIp
    ) {

        String sessionId =
                UUID.randomUUID().toString();

        LoginSession session =
                new LoginSession(
                        sessionId,
                        username,
                        clientIp
                );

        repository.save(session);

        return sessionId;
    }

    /**
     * 로그인 IP 변경 여부 확인
     */
    @Transactional(readOnly = true)
    public IpDecision checkIp(
            String sessionId,
            String currentIp
    ) {

        return repository.findById(sessionId)
                .filter(LoginSession::isActive)
                .map(session -> {

                    boolean sameIp = Objects.equals(
                            session.getLoginIp(),
                            currentIp
                    );

                    return sameIp
                            ? IpDecision.ALLOW
                            : IpDecision.REAUTH_REQUIRED;
                })
                .orElse(IpDecision.REAUTH_REQUIRED);
    }
}
```

검증 결과를 표현할 Enum도 생성하겠습니다.

```java
package com.example.springjwt.service;

public enum IpDecision {

    ALLOW,

    REAUTH_REQUIRED
}
```

위 코드는 IP가 변경되면 재인증을 요구하는 엄격한 정책의 구현 예제입니다.

실제 일반 사용자 서비스에서는 IP 변경을 곧바로 인증 실패로 처리하기보다 추가적인 위험 판단을 수행하도록 개선할 수 있습니다.

---

### 4. JWT에 로그인 세션 식별자 추가

기존 JWTUtil에서는 다음 정보를 포함하여 JWT를 생성했습니다.

```text
category

username

role

expiration
```

이제 로그인 세션과 JWT를 연결하기 위해 다음 클레임을 추가합니다.

```text
sid
```

`sid`는 세션 식별자라는 의미로 사용하는 클레임입니다.

자체 JWT에 로그인 세션을 연결하기 위한 목적으로 활용할 수 있습니다.

예를 들어 다음과 같습니다.

```json
{
  "category": "access",
  "username": "user01",
  "role": "ROLE_USER",
  "sid": "ab54fb6e-2e89-4db1-8a0a-963f8b9a4a02"
}
```

이제 JWTUtil의 생성 메서드를 수정할 수 있습니다.

#### JWTUtil.createJwt()

```java
public String createJwt(
        String category,
        String username,
        String role,
        String sessionId,
        long expiredMs
) {

    long now = System.currentTimeMillis();

    return Jwts.builder()
            .id(UUID.randomUUID().toString())
            .claim("category", category)
            .claim("username", username)
            .claim("role", role)
            .claim("sid", sessionId)
            .issuedAt(new Date(now))
            .expiration(new Date(now + expiredMs))
            .signWith(secretKey)
            .compact();
}
```

위 코드는 기존 JWTUtil의 생성 메서드를 확장한 예제입니다.

`jti`는 개별 JWT의 고유 식별자입니다.

`sid`는 해당 JWT가 속한 로그인 세션의 식별자입니다.

두 값은 역할이 다릅니다.

| 항목 | jti | sid |
|---|---|---|
| 의미 | JWT 식별자 | 로그인 세션 식별자 |
| Access Token 재발급 시 | 새 값 생성 가능 | 기존 값 유지 |
| Refresh Token Rotation | 토큰마다 변경 | 동일 세션이면 유지 |
| 활용 목적 | 토큰 식별 및 차단 | 로그인 환경 및 세션 관리 |

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
LoginSession A
      |
      +-- Access Token 1
      |
      +-- Access Token 2
      |
      +-- Access Token 3
```

세 개의 Access Token은 서로 다른 `jti`를 가질 수 있습니다.

하지만 동일한 로그인 세션에서 발급되었다면 같은 `sid`를 사용할 수 있습니다.

이렇게 하면 Access Token이 갱신되더라도 서버에서 동일한 로그인 환경의 IP 정보를 조회할 수 있습니다.

기존 `createJwt()` 호출부도 새로운 `sessionId` 매개변수를 전달하도록 변경해야 합니다.

로그인 시에는 새 세션을 생성하고, Refresh Token 재발급 시에는 기존 세션 식별자를 검증한 뒤 유지하는 방식으로 연결할 수 있습니다.

---

### 5. LoginFilter에서 로그인 IP 연결

이제 로그인 성공 시 다음 두 작업을 수행해야 합니다.

첫 번째는 로그인 세션 생성입니다.

두 번째는 로그인 세션 식별자가 포함된 JWT 발급입니다.

기존 `successfulAuthentication()`에 다음과 같은 로직을 추가할 수 있습니다.

```java
// 1. 로그인한 사용자 정보
String username = authentication.getName();

String role = authentication.getAuthorities()
        .iterator()
        .next()
        .getAuthority();

// 2. 로그인 요청 IP 확인
String loginIp = request.getRemoteAddr();

// 3. 로그인 세션 생성
String sessionId =
        loginSessionService.createSession(
                username,
                loginIp
        );

// 4. Access Token 생성
String access = jwtUtil.createJwt(
        "access",
        username,
        role,
        sessionId,
        600_000L
);

// 5. Refresh Token 생성
String refresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        sessionId,
        86_400_000L
);
```

위 코드는 기존 LoginFilter의 로그인 성공 로직에 추가할 핵심 부분입니다.

실제로 적용하려면 `LoginSessionService`를 LoginFilter의 생성자에 주입하고, Refresh Token의 DB 저장 및 응답 쿠키 발급 로직도 기존 구현과 연결해야 합니다.

또한 Reverse Proxy 환경에서는 앞서 설명한 `getRemoteAddr()`의 결과가 실제 사용자 IP인지 확인해야 합니다.

전체 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant L as LoginFilter
    participant S as LoginSessionService
    participant D as Database
    participant J as JWTUtil

    C->>L: 로그인 요청

    L->>L: 사용자 인증

    L->>L: 요청 IP 확인

    L->>S: 로그인 세션 생성

    S->>D: sessionId와 loginIp 저장

    D-->>S: 저장 완료

    S-->>L: sessionId

    L->>J: Access Token 생성

    Note over L,J: sid 포함

    J-->>L: Access Token

    L->>J: Refresh Token 생성

    J-->>L: Refresh Token

    L-->>C: Access Token + Refresh Token
```

---

### 6. JWTFilter에서 IP 검증 추가

로그인 시 IP를 저장했다면 실제 API 요청에서 비교해야 합니다.

기존 JWTFilter에서는 Access Token을 검증한 뒤 사용자 정보를 추출했습니다.

```java
Claims claims =
        jwtUtil.parseClaims(accessToken);
```

이후 `category`가 `access`인지 확인했습니다.

```java
String category =
        claims.get("category", String.class);

if (!"access".equals(category)) {

    // 인증 거부
}
```

여기에 로그인 세션 기반 IP 검증을 추가할 수 있습니다.

```java
// 1. 검증된 JWT에서 세션 식별자 추출
String sessionId =
        claims.get("sid", String.class);

// 2. 세션 식별자 존재 여부 확인
if (sessionId == null || sessionId.isBlank()) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    return;
}

// 3. 현재 요청 IP 조회
String currentIp =
        request.getRemoteAddr();

// 4. 로그인 IP와 현재 요청 IP 비교
IpDecision decision =
        loginSessionService.checkIp(
                sessionId,
                currentIp
        );

// 5. IP 변경 시 재인증 요구
if (decision != IpDecision.ALLOW) {

    response.setStatus(
            HttpServletResponse.SC_UNAUTHORIZED
    );

    response.setContentType(
            "application/json;charset=UTF-8"
    );

    response.getWriter().write("""
        {
          "code": "REAUTHENTICATION_REQUIRED",
          "message": "로그인 환경이 변경되어 재인증이 필요합니다."
        }
        """);

    return;
}
```

이 코드는 JWT 검증 이후 Authentication 객체를 생성하기 전에 실행할 수 있는 예제입니다.

따라서 JWT의 서명과 만료 시간이 정상이어도 로그인 환경 정책을 만족하지 못하면 인증을 제한할 수 있습니다.

#### 처리 순서

```mermaid
flowchart TD
    A["API 요청"] --> B["JWTFilter"]

    B --> C["Access Token 추출"]

    C --> D["JWT 서명 및 만료 검증"]

    D --> E["category == access 확인"]

    E --> F["sid 추출"]

    F --> G["LoginSession 조회"]

    G --> H{"세션 ACTIVE?"}

    H -->|No| I["401 Unauthorized"]

    H -->|Yes| J["현재 IP 조회"]

    J --> K{"로그인 IP와 동일?"}

    K -->|Yes| L["Authentication 생성"]

    L --> M["API 처리"]

    K -->|No| N["재인증 요구"]
```

다만 이 예제는 IP가 반드시 같아야 한다는 엄격한 정책입니다.

서비스 성격에 따라 이러한 정책이 적합하지 않을 수 있습니다.

특히 일반 사용자 대상 웹서비스에서는 정상적인 IP 변경이 빈번하게 발생할 수 있으므로 위험 기반 정책을 고려하는 것이 좋습니다.

---

### 7. Refresh Token 재발급 시 IP를 어떻게 처리할 것인가?

여기서 중요한 설계 문제가 하나 더 발생합니다.

앞서 구현한 시스템에서는 Access Token이 만료되면 Refresh Token으로 새로운 Access Token을 발급했습니다.

이제 IP 기반 인증을 추가했다면 재발급 과정에서도 IP 정보를 확인해야 합니다.

예를 들어 다음과 같습니다.

```text
로그인 시 IP

203.0.113.10
```

이후 Refresh Token 재발급 요청이 다음 IP에서 발생했습니다.

```text
현재 요청 IP

198.51.100.20
```

이때 아무런 확인 없이 새 Access Token을 발급하고 저장된 IP를 현재 IP로 변경한다면 어떻게 될까요?

공격자가 탈취한 Refresh Token으로 재발급을 시도했을 때 서버가 공격자의 IP를 새로운 정상 IP로 등록하는 문제가 발생할 수 있습니다.

따라서 다음 순서가 필요합니다.

```text
Refresh Token 재발급 요청
          |
          v
Refresh Token 검증
          |
          v
서버 측 저장 상태 확인
          |
          v
로그인 세션 조회
          |
          v
현재 IP 위험 판단
          |
          +-- 정상
          |     |
          |     v
          |   토큰 재발급
          |
          +-- 위험
                |
                v
             재인증 요구
```

IP 변경이 확인되었다면 추가 인증을 완료한 이후에만 새로운 로그인 환경을 신뢰하도록 설계할 수 있습니다.

**Refresh Token이 정상이라는 이유만으로 새로운 IP를 무조건 신뢰하는 것은 IP 기반 보안 정책을 무력화할 수 있습니다.**

---

### 구조

#### 1. 기존 JWT 인증과 IP 기반 인증의 차이

기존 JWT 인증에서는 JWT 자체의 유효성을 검증합니다.

```text
Access Token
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
API 접근
```

반면 IP 기반 검증을 추가하면 다음과 같습니다.

```text
Access Token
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
로그인 세션 조회
      |
      v
요청 IP 비교
      |
      v
위험 수준 판단
      |
      v
API 접근 또는 재인증
```

여기서 주의할 점이 있습니다.

기존 JWT 인증에서는 일반 API 요청마다 DB를 조회할 필요가 없었습니다.

하지만 IP 정보를 DB에 저장하고 모든 API 요청마다 비교한다면 각 요청에서 DB 조회가 발생합니다.

따라서 인증 시스템의 성능 특성이 달라집니다.

| 구분 | 기존 JWT 인증 | IP 기반 DB 검증 추가 |
|---|---|---|
| JWT 서명 검증 | 수행 | 수행 |
| JWT 만료 검증 | 수행 | 수행 |
| 로그인 세션 조회 | 불필요할 수 있음 | 필요 |
| IP 검증 | 없음 | 있음 |
| DB 의존성 | 상대적으로 낮음 | 증가 |
| 강제 세션 종료 | 별도 구현 | 세션 상태로 제어 가능 |
| 응답 성능 | 토큰 검증 중심 | 추가 저장소 조회 비용 |

따라서 IP 기반 보안 정책은 보안 강화 효과뿐 아니라 저장소 부하와 응답 시간도 함께 고려해야 합니다.

---

### 실무에서의 활용

#### 1. PC 환경에서도 IP 주소는 변경될 수 있다

모바일 기기는 이동통신망과 Wi-Fi를 오가므로 IP가 변경될 가능성이 높습니다.

하지만 데스크톱 환경이라고 해서 IP가 항상 고정되는 것은 아닙니다.

가정용 인터넷에서는 ISP 정책이나 공유기 재연결에 따라 공인 IP가 변경될 수 있습니다.

노트북은 회사와 집을 이동하면서 서로 다른 네트워크를 사용합니다.

VPN을 사용한다면 동일한 PC에서도 외부 서비스가 확인하는 IP 주소가 달라질 수 있습니다.

또한 회사 네트워크에서는 여러 프록시나 게이트웨이를 통해 요청이 전달될 수 있습니다.

따라서 **PC 사용자에게만 IP 기반 인증을 적용하면 오탐이 발생하지 않는다고 가정해서는 안 됩니다.**

정확한 IP 일치를 요구하는 정책은 고정된 네트워크 환경이나 사내 관리자 시스템처럼 접속 조건을 통제할 수 있는 곳에 더 적합할 수 있습니다.

#### 2. IP 주소를 보안 신호로 활용한다

일반 사용자 서비스에서는 IP가 변경되었다는 이유만으로 모든 요청을 거부하는 대신 위험 신호로 활용할 수 있습니다.

예를 들어 다음과 같이 정책을 구분할 수 있습니다.

| 상황 | 위험 수준 예시 | 처리 방안 |
|---|---|---|
| 로그인 IP와 동일 | 낮음 | 요청 허용 |
| 같은 지역에서 IP 변경 | 낮음~중간 | 추가 정보 확인 |
| 동일 사용자의 VPN 사용 | 상황에 따라 다름 | 사용자 확인 |
| 짧은 시간에 국가 변경 | 높음 | 추가 인증 |
| 기존과 다른 데이터센터 IP | 중간~높음 | 위험 분석 |
| 토큰 재사용 탐지와 IP 변경 동시 발생 | 높음 | 세션 폐기 검토 |

위 위험 수준은 설명을 위한 예시이며, 모든 서비스에 동일하게 적용할 수 있는 절대적인 기준은 아닙니다.

IP 기반 위치 정보는 부정확할 수 있고 정상 사용자도 VPN이나 클라우드 네트워크를 사용할 수 있기 때문입니다.

따라서 여러 신호를 종합하여 위험 수준을 판단하는 것이 좋습니다.

#### 3. Reverse Proxy 환경에서는 실제 클라이언트 IP 확인이 중요하다

Spring Boot 애플리케이션 앞에 Nginx나 Load Balancer가 있다고 가정하겠습니다.

```mermaid
flowchart LR
    A["Client"] --> B["Load Balancer"]

    B --> C["Nginx"]

    C --> D["Spring Boot"]

    D --> E["JWTFilter"]
```

이 환경에서 다음 코드를 실행합니다.

```java
request.getRemoteAddr();
```

그런데 반환값이 실제 클라이언트 IP가 아니라 Nginx의 IP일 수 있습니다.

```text
실제 사용자 IP

203.0.113.10
```

```text
Spring Boot에서 확인한 IP

10.0.0.20
```

이 경우 모든 사용자가 동일한 프록시 IP로 보일 수도 있습니다.

그러면 IP 기반 보안 로직이 제대로 동작하지 않을 수 있습니다.

이 문제를 해결하기 위해 Reverse Proxy 환경에서는 다음과 같은 헤더를 사용할 수 있습니다.

```http
X-Forwarded-For: 203.0.113.10
```

또는 표준 `Forwarded` 헤더를 활용할 수 있습니다.

하지만 중요한 보안 문제가 있습니다.

**클라이언트가 직접 보낸 X-Forwarded-For 값을 무조건 신뢰해서는 안 됩니다.**

공격자가 임의의 값을 전달할 수 있기 때문입니다.

따라서 신뢰할 수 있는 Reverse Proxy가 외부에서 전달된 Forwarded 계열 헤더를 제거하거나 검증하고, 실제 클라이언트 정보를 다시 설정하도록 구성해야 합니다.

Spring Boot에서는 환경에 따라 다음 설정을 활용할 수 있습니다.

```yaml
server:
  forward-headers-strategy: native
```

이 설정은 서버 컨테이너가 Forwarded Header를 처리하도록 구성하는 방식입니다.

다만 설정만으로 신뢰 경계가 안전해지는 것은 아닙니다.

실제 배포 환경에서 어떤 프록시가 헤더를 생성하고, 어떤 서버가 해당 헤더를 신뢰하는지까지 관리해야 합니다.

#### 4. IP 주소는 완전한 보안 경계가 아니다

IP 주소를 이용한 검증은 유용할 수 있지만 우회 가능성도 존재합니다.

예를 들어 정상 사용자와 공격자가 같은 NAT 환경에 있다면 동일한 공인 IP로 요청할 수 있습니다.

또한 공격자가 정상 사용자와 같은 프록시를 이용한다면 IP 기반 비교를 통과할 수도 있습니다.

반대로 정상 사용자가 VPN을 변경하면 위험한 요청으로 잘못 판단될 수 있습니다.

따라서 IP 주소는 사용자를 강하게 증명하는 인증 수단이 아닙니다.

**IP 기반 검증은 공격 가능성을 줄이는 보조 수단이지, JWT 탈취를 완전히 해결하는 기술은 아닙니다.**

#### 5. MAC 주소 기반 검증은 일반적인 웹서비스에 적합하지 않다

IP 주소와 함께 고려할 수 있는 정보로 MAC 주소가 있습니다.

MAC 주소는 네트워크 인터페이스의 링크 계층 주소입니다.

하지만 일반적인 인터넷 환경에서는 웹서버가 클라이언트 기기의 MAC 주소를 HTTP 요청만으로 확인할 수 없습니다.

MAC 주소는 일반적으로 로컬 네트워크 구간에서 사용되며, 라우터를 통과하여 인터넷 전체로 전달되는 사용자 식별자가 아닙니다.

따라서 다음과 같은 방식은 일반적인 Spring Boot 웹서비스에서 구현할 수 없습니다.

```text
클라이언트 HTTP 요청
       |
       v
Spring Boot
       |
       v
클라이언트의 실제 MAC 주소 확인
```

관리되는 사내 단말이나 별도 에이전트가 설치된 환경에서는 기기 식별 정보를 수집할 수 있지만, 이 역시 별도의 신뢰성과 보안 문제가 존재합니다.

따라서 일반적인 브라우저 기반 서비스에서는 MAC 주소를 주요 인증 검증 수단으로 설계하지 않는 것이 적절합니다.

#### 6. User-Agent를 함께 비교할 수 있다

IP 주소 외에도 User-Agent를 활용할 수 있습니다.

예를 들어 다음과 같은 요청 헤더입니다.

```http
User-Agent: Mozilla/5.0 ...
```

User-Agent에는 브라우저와 운영체제에 대한 정보가 포함될 수 있습니다.

로그인 시점에 다음 정보를 저장할 수 있습니다.

```text
로그인 IP

203.0.113.10
```

```text
User-Agent

Chrome / Windows
```

이후 요청에서 IP와 User-Agent를 함께 비교할 수 있습니다.

다만 User-Agent는 클라이언트가 변경할 수 있는 값입니다.

공격자도 정상 사용자의 User-Agent를 모방할 수 있습니다.

따라서 User-Agent 역시 강력한 인증 수단이 아니라 위험 판단을 위한 보조 정보로 사용하는 것이 적절합니다.

#### 7. IP 변경 시 즉시 차단보다 추가 인증을 고려한다

IP 변경이 발생했다면 다음과 같이 처리할 수 있습니다.

```mermaid
flowchart TD
    A["API 요청"] --> B["IP 변경 감지"]

    B --> C["위험 수준 분석"]

    C --> D{"위험 수준"}

    D -->|낮음| E["요청 허용"]

    D -->|중간| F["추가 확인"]

    D -->|높음| G["재인증 요구"]

    G --> H["추가 인증 수행"]

    H --> I{"인증 성공?"}

    I -->|Yes| J["새 로그인 환경 등록"]

    I -->|No| K["접근 거부"]
```

이러한 방식은 사용자 편의성과 보안을 함께 고려할 수 있다는 장점이 있습니다.

예를 들어 정상 사용자가 카페 Wi-Fi로 변경했을 때 서비스를 무조건 차단하는 대신 추가 인증을 통해 본인 여부를 확인할 수 있습니다.

#### 8. 새로운 로그인 환경 감지 시 이메일 알림을 전송한다

사용자가 새로운 환경에서 로그인하면 보안 알림을 제공할 수 있습니다.

예를 들어 다음과 같은 메시지입니다.

> 새로운 환경에서 계정 로그인이 확인되었습니다. 본인의 활동이 아니라면 계정 보안 설정을 확인해 주세요.

다만 여기서 구분해야 할 부분이 있습니다.

IP 주소가 변경된 API 요청과 실제 새로운 로그인 성공은 서로 다른 사건입니다.

따라서 단순히 IP가 변경되었다는 이유만으로 새로운 로그인이 성공했다고 알리는 것은 부정확할 수 있습니다.

이벤트를 다음과 같이 구분하는 것이 좋습니다.

```text
LOGIN_SUCCEEDED

LOGIN_FROM_NEW_ENVIRONMENT

SESSION_IP_CHANGED

SUSPICIOUS_TOKEN_USAGE
```

이렇게 구분하면 실제 상황에 맞는 알림을 제공할 수 있습니다.

#### 9. 보안 알림은 비동기 처리로 분리한다

새로운 로그인 환경이 감지되었을 때 이메일을 동기적으로 발송하면 API 응답 시간이 증가할 수 있습니다.

따라서 이벤트 기반 구조를 고려할 수 있습니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["로그인 환경 기록"]

    B --> C["보안 위험 평가"]

    C --> D{"새 환경인가?"}

    D -->|No| E["처리 종료"]

    D -->|Yes| F["보안 이벤트 발행"]

    F --> G["Message Queue"]

    G --> H["Notification Service"]

    H --> I["이메일 발송"]
```

이 방식에서는 로그인 처리와 이메일 발송을 분리할 수 있습니다.

다만 이벤트 전달에 실패했을 때 재처리할 수 있도록 메시지 처리의 신뢰성을 고려해야 합니다.

또한 동일한 IP 변경으로 이메일이 과도하게 발송되지 않도록 알림 빈도를 제한하는 것이 좋습니다.

#### 10. 모든 API 요청에서 DB를 조회할 필요는 없다

IP 기반 인증 검증을 모든 API 요청에서 수행하면 DB 조회가 증가합니다.

예를 들어 사용자가 한 화면에 접근할 때 다음 API를 호출한다고 가정하겠습니다.

```text
회원 정보 API

상품 목록 API

알림 API

주문 내역 API

장바구니 API
```

각 API가 JWT 검증 이후 DB에서 로그인 세션의 IP를 조회한다면 요청마다 추가 조회가 발생합니다.

따라서 서비스 요구사항에 따라 검증 위치를 선택할 수 있습니다.

| 검증 방식 | 장점 | 단점 |
|---|---|---|
| 모든 API 요청 | 환경 변경을 빠르게 감지 | 저장소 조회 증가 |
| Refresh Token 재발급 시 | 조회 빈도 감소 | Access Token 유효기간 동안 변화 감지 지연 |
| 민감 API 요청 시 | 주요 기능 보호 | 일반 API에서는 확인하지 않음 |
| 일정 주기 검증 | 성능과 보안 균형 | 검증 사이에 지연 발생 |

모든 API 요청에서 정확한 IP 일치를 요구하는 정책이 반드시 최선은 아닙니다.

실제 서비스에서는 위험도가 높은 API에 검증을 집중하거나, 적절한 캐시를 활용하는 방식을 고려할 수 있습니다.

다만 캐시를 활용한다면 로그아웃이나 세션 폐기 상태가 얼마나 빠르게 반영되는지도 함께 설계해야 합니다.

#### 11. Refresh Token Rotation과 IP 기반 검증을 연결한다

앞서 구현한 Refresh Token Rotation은 Refresh Token이 사용될 때마다 새로운 토큰으로 교체하는 방식입니다.

서버 측 저장소를 이용하면 이전 Refresh Token의 재사용도 제한할 수 있습니다.

여기에 IP 기반 위험 판단을 추가하면 다음과 같은 상황을 탐지할 수 있습니다.

```text
Refresh Token A 발급

로그인 IP: 203.0.113.10
```

정상 사용자가 Refresh Token A를 이용해 재발급합니다.

```text
Refresh Token A 사용 완료

Refresh Token B 발급
```

그런데 이후 다른 IP에서 Refresh Token A가 다시 사용되었습니다.

```text
요청 IP: 198.51.100.20

토큰: Refresh Token A
```

서버는 다음 정보를 함께 확인할 수 있습니다.

```text
이전에 사용한 Refresh Token인가?

기존 로그인 IP와 다른가?

동일한 로그인 세션인가?

기존 토큰이 폐기되었는가?
```

이러한 정보가 결합되면 단순 IP 변경보다 더 강한 위험 신호로 판단할 수 있습니다.

다만 이전 Refresh Token의 재사용은 정상적인 동시 요청이나 네트워크 재시도 때문에 발생할 수도 있습니다.

따라서 여러 조건을 종합하여 판단해야 합니다.

#### 12. DPoP와 같은 암호학적 토큰 보호 방식도 고려한다

IP 주소를 비교하는 방식은 사용자의 네트워크 환경을 확인하는 방법입니다.

하지만 더 강한 토큰 보호가 필요한 경우에는 토큰을 특정 키의 소유와 연결하는 방식도 고려할 수 있습니다.

대표적인 기술이 DPoP입니다.

DPoP는 Demonstrating Proof of Possession의 약자입니다.

OAuth2에서 토큰을 사용하는 클라이언트가 특정 개인키를 보유하고 있다는 사실을 증명하도록 하는 방식입니다.

일반적인 Bearer Token에서는 유효한 토큰을 확보한 공격자가 해당 토큰을 사용하려고 시도할 수 있습니다.

반면 DPoP를 적용하면 토큰뿐 아니라 연결된 개인키에 대한 소유 증명도 필요할 수 있습니다.

개념적으로 다음과 같습니다.

```text
Bearer Token 인증

Access Token
      |
      v
JWT 검증
      |
      v
API 접근
```

```text
DPoP 기반 인증

Access Token
      |
      v
DPoP Proof
      |
      v
서명 및 요청 정보 검증
      |
      v
키 소유 확인
      |
      v
API 접근
```

DPoP는 단순 IP 비교보다 강한 토큰 사용 제약을 제공할 수 있습니다.

다만 클라이언트의 키 관리, 재사용 공격 방지, 서버의 DPoP 검증 등 추가적인 구현이 필요합니다.

또한 클라이언트의 개인키까지 탈취되거나 사용 환경이 침해된 상황을 완벽하게 방지하는 것은 아닙니다.

따라서 DPoP 역시 서비스의 보안 요구사항에 따라 선택해야 합니다.

#### 13. IP 정보를 저장할 때 개인정보 보호를 고려한다

IP 주소는 사용자 활동을 추적하는 데 사용될 수 있는 정보입니다.

따라서 인증 보안 목적으로 저장하더라도 저장 범위와 보관 기간을 결정해야 합니다.

예를 들어 다음과 같은 정보를 관리할 수 있습니다.

| 필드 | 목적 |
|---|---|
| userId | 사용자 식별 |
| sessionId | 로그인 세션 식별 |
| loginIp | 로그인 시 네트워크 정보 |
| lastAccessIp | 마지막 요청 IP |
| userAgent | 브라우저 환경 정보 |
| createdAt | 로그인 시각 |
| lastAccessAt | 마지막 요청 시각 |
| riskLevel | 위험 판단 결과 |

모든 요청의 IP를 장기간 보관해야 하는 것은 아닙니다.

실제 보안 목적에 필요한 범위에서 저장하고, 접근 권한과 보존 기간을 관리하는 것이 좋습니다.

#### 14. IP 변경에 대한 보안 테스트를 구성한다

IP 기반 인증 정책을 구현했다면 정상적인 요청뿐 아니라 다양한 네트워크 환경을 테스트해야 합니다.

| 테스트 상황 | 확인 사항 |
|---|---|
| 로그인 IP와 요청 IP 동일 | 정상 인증 |
| 로그인 IP와 요청 IP 다름 | 위험 정책 실행 |
| 사용자가 VPN 연결 | 오탐 여부 |
| 회사 프록시 사용 | 실제 IP 확인 |
| 모바일 네트워크 변경 | 정상 사용자 차단 여부 |
| 여러 사용자가 동일 NAT 사용 | IP 기반 식별 한계 |
| X-Forwarded-For 위조 | 헤더 신뢰 정책 |
| Refresh Token 재사용 및 IP 변경 | 보안 이벤트 처리 |
| IP 검증 저장소 장애 | 안전한 실패 처리 |
| 로그인 세션 폐기 | 이후 요청 거부 |
| IP 변경 후 추가 인증 성공 | 정상 환경 갱신 |
| 동일 환경에서 반복 알림 | 중복 알림 제한 |

특히 Reverse Proxy 환경의 IP 처리와 정상적인 IP 변경에 대한 테스트가 중요합니다.

보안 기능이 공격자의 요청을 제한하는 것만큼 정상 사용자의 요청을 불필요하게 차단하지 않는 것도 중요하기 때문입니다.

---

### IP 기반 인증 강화의 권장 설계 방향

지금까지 살펴본 내용을 종합하면 IP 기반 인증 강화에는 여러 수준이 존재합니다.

#### 1단계: 정확한 IP 일치 검증

가장 단순한 방식입니다.

```text
로그인 IP == 요청 IP

→ 허용
```

```text
로그인 IP != 요청 IP

→ 거부
```

구현은 비교적 간단합니다.

하지만 정상 사용자의 IP 변경으로 인해 오탐이 발생할 수 있습니다.

따라서 접속 네트워크가 통제되는 환경에 더 적합할 수 있습니다.

#### 2단계: IP 변경 위험 감지

IP 주소가 변경되었을 때 즉시 차단하는 대신 위험 상황을 기록합니다.

```text
IP 변경
    |
    v
보안 이벤트 기록
    |
    v
위험 수준 분석
    |
    v
추가 인증 여부 결정
```

이 방식은 일반 사용자 대상 서비스에서도 활용할 수 있습니다.

#### 3단계: 로그인 세션 기반 인증 관리

JWT에 로그인 세션 식별자를 포함하고 서버 측에서 세션 상태를 관리합니다.

```text
JWT
    |
    v
sessionId
    |
    v
LoginSession
    |
    +-- 상태
    |
    +-- 로그인 IP
    |
    +-- 마지막 요청 IP
    |
    +-- 로그인 기기
```

이 구조에서는 IP 변경뿐 아니라 로그아웃과 강제 세션 종료도 함께 관리할 수 있습니다.

#### 4단계: 위험 기반 인증과 추가 인증

IP 변경에 User-Agent, 로그인 이력, 국가 정보, 토큰 재사용 여부 등을 결합합니다.

```mermaid
flowchart TD
    A["인증 요청"] --> B["JWT 검증"]

    B --> C["로그인 세션 확인"]

    C --> D["IP 변경 여부"]

    D --> E["User-Agent 변화"]

    E --> F["로그인 이력"]

    F --> G["토큰 재사용 신호"]

    G --> H["위험 수준 판단"]

    H --> I{"최종 판단"}

    I -->|낮음| J["요청 허용"]

    I -->|중간| K["추가 인증"]

    I -->|높음| L["접근 거부 및 알림"]
```

이러한 구조는 단순 IP 비교보다 다양한 상황에 대응할 수 있습니다.

다만 위험 신호를 추가한다고 해서 자동으로 정확한 판단이 이루어지는 것은 아닙니다.

실제 운영에서는 오탐과 미탐을 측정하고 정책을 지속적으로 개선해야 합니다.

---

### 정리

Spring Security와 JWT를 이용하면 서버가 사용자별 HTTP 세션에 의존하지 않고도 인증 시스템을 구현할 수 있습니다.

앞서 Access Token과 Refresh Token의 발급, 검증, 재발급, Rotation, 서버 측 저장, 로그아웃 기능을 구성했습니다.

이러한 인증 구조에서는 JWT의 서명과 만료 시간을 검증하여 사용자를 식별합니다.

하지만 JWT가 정상적으로 발급된 토큰이라고 해서 해당 토큰을 사용하는 주체가 반드시 정상 사용자라고 보장할 수는 없습니다.

공격자가 유효한 JWT를 탈취하면 사용자의 권한으로 API 요청을 시도할 수 있기 때문입니다.

이러한 문제를 추가로 탐지하기 위한 방법 중 하나가 IP 기반 인증 강화입니다.

IP 기반 인증 강화에서는 로그인 시점의 IP 주소를 서버에 저장합니다.

```text
로그인 성공
      |
      v
JWT 발급
      |
      v
로그인 IP 확인
      |
      v
로그인 세션과 IP 연결
      |
      v
DB 저장
```

이후 Access Token으로 API 요청이 들어오면 현재 요청의 IP를 확인합니다.

```text
API 요청
      |
      v
JWTFilter
      |
      v
JWT 서명 및 만료 검증
      |
      v
로그인 세션 조회
      |
      v
현재 요청 IP 확인
      |
      v
로그인 IP와 비교
      |
      v
위험 수준 판단
```

IP 주소가 동일하다면 기존 로그인 환경에서 발생한 요청일 가능성이 있습니다.

반면 IP 주소가 변경되었다면 서버는 새로운 인증 환경에서 요청이 발생했다는 사실을 확인할 수 있습니다.

이때 재로그인을 요구하거나 추가 인증을 수행할 수 있습니다.

하지만 IP 주소는 사용자를 고유하게 식별하는 정보가 아닙니다.

정상 사용자도 VPN, 이동통신망, 회사 네트워크, 공유기 재연결 등으로 IP가 변경될 수 있습니다.

또한 여러 사용자가 동일한 NAT 환경을 통해 같은 공인 IP로 접근할 수 있습니다.

따라서 IP 변경을 무조건 토큰 탈취로 판단해서는 안 됩니다.

실제 서비스에서는 IP 주소를 하나의 위험 신호로 활용하고, 로그인 이력과 기기 환경, Refresh Token 재사용 여부 등을 함께 검토하는 것이 적절합니다.

또한 Spring Boot가 Reverse Proxy 뒤에서 동작한다면 실제 클라이언트 IP를 안전하게 확인하는 과정이 필요합니다.

이때 신뢰할 수 없는 `X-Forwarded-For` 헤더를 무조건 사용해서는 안 됩니다.

추가로 JWT 인증 시스템을 더욱 강화하려면 로그인 세션 식별자를 이용한 서버 측 상태 관리, 위험 기반 추가 인증, 보안 이벤트 알림, Refresh Token 재사용 탐지 등을 연결할 수 있습니다.

이러한 기능을 종합하면 다음과 같은 인증 구조로 발전시킬 수 있습니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["Access / Refresh Token 발급"]

    B --> C["로그인 세션 생성"]

    C --> D["IP 및 환경 정보 저장"]

    D --> E["API 요청"]

    E --> F["JWT 검증"]

    F --> G["로그인 세션 확인"]

    G --> H["IP 및 환경 위험 분석"]

    H --> I{"인증 정책"}

    I -->|정상| J["API 처리"]

    I -->|추가 확인| K["재인증"]

    I -->|위험| L["접근 거부"]

    L --> M["보안 이벤트 기록"]

    M --> N["사용자 알림"]
```

결국 JWT 인증 시스템의 보안 수준은 단순히 JWT의 서명과 만료 시간을 얼마나 정확하게 검증하는지만으로 결정되지 않습니다.

**정상적으로 발급한 토큰이 실제로 어떤 환경에서 사용되고 있는지 확인하고, 이상 징후가 발생했을 때 추가 인증이나 세션 폐기 등의 보안 정책을 적용할 수 있어야 합니다.**

IP 기반 검증은 이러한 인증 보안 강화의 출발점이 될 수 있습니다.

다만 IP 주소만으로 사용자를 확정하지 않고 여러 보안 신호와 결합하는 것이 중요합니다.

#### 한 줄 요약

**Spring Security JWT 인증 시스템에서는 로그인 시 IP와 로그인 세션을 연결하고 이후 요청의 IP 변화를 확인하여 토큰 탈취 가능성을 탐지할 수 있다. 다만 IP 주소는 신뢰할 수 있는 단독 인증 수단이 아니므로, 위험 기반 인증·추가 인증·Refresh Token Rotation·서버 측 세션 관리와 함께 사용하는 것이 적절하다.**
