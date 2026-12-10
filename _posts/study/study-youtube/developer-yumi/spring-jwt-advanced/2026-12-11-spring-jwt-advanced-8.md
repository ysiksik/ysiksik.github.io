---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 8. Refresh 토큰 서버측 저장
date: '2026-12-11 00:00:04 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 8. Refresh 토큰 서버측 저장
[https://youtu.be/eJLPpBME65Q?si=k2T_GsSxrXyC-qDZ](https://youtu.be/eJLPpBME65Q?si=k2T_GsSxrXyC-qDZ)

# 스프링 JWT 심화 - 8. Refresh 토큰 서버측 저장
{:toc}

---


### Spring Security JWT 심화 - Refresh Token 서버 측 저장과 Rotation 상태 관리

Spring Security에서 JWT를 활용하면 서버가 사용자별 HTTP 세션을 반드시 유지하지 않아도 인증 시스템을 구현할 수 있습니다.

사용자가 로그인에 성공하면 JWT를 발급하고, 클라이언트는 해당 토큰을 HTTP 요청에 포함하여 서버에 전달합니다.

서버는 JWT의 서명과 만료 시간을 검증한 뒤 사용자를 인증합니다.

이러한 구조는 서버가 매번 인증 상태를 조회하지 않아도 된다는 장점이 있습니다.

하지만 한 가지 중요한 문제가 있습니다.

**JWT가 정상적으로 발급된 이후, 서버에서 해당 토큰의 사용을 중단하고 싶다면 어떻게 해야 할까요?**

예를 들어 사용자가 로그아웃했다고 가정하겠습니다.

클라이언트는 자신이 보관하던 JWT를 삭제할 수 있습니다.

하지만 공격자가 이전에 해당 JWT를 복사했다면 어떻게 될까요?

JWT의 서명이 정상이고 만료 시간이 지나지 않았다면 서버는 해당 토큰을 유효하다고 판단할 수 있습니다.

이러한 문제를 해결하기 위해 JWT 인증 시스템에 서버 측 상태 관리를 도입할 수 있습니다.

앞서 구현한 인증 시스템에서는 Access Token과 Refresh Token을 분리했습니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 새로운 Access Token을 발급받기 위해 사용합니다.

그리고 Refresh Token Rotation을 구현하여 토큰을 재발급할 때 새로운 Refresh Token도 함께 생성하도록 변경했습니다.

```text
Refresh Token A
       |
       v
/reissue 요청
       |
       v
Access Token B 발급
       |
       v
Refresh Token B 발급
```

하지만 기존 구현에서는 새로운 Refresh Token을 생성할 뿐, 서버가 이전 Refresh Token의 유효 상태를 별도로 관리하지 않았습니다.

따라서 Refresh Token A가 아직 만료되지 않았다면 새로운 Access Token을 발급받는 데 다시 사용될 수 있었습니다.

이를 개선하기 위해 이번에는 Refresh Token을 서버 측 데이터베이스에 저장하겠습니다.

토큰을 발급할 때 DB에 저장하고, 재발급 요청이 들어오면 DB에 해당 토큰이 존재하는지 확인합니다.

그리고 Rotation이 이루어지면 기존 Refresh Token을 삭제하고 새로운 Refresh Token을 저장합니다.

이렇게 하면 **JWT의 서명과 만료 시간이 정상이더라도 서버 측 저장소에서 허용하지 않는 Refresh Token은 재발급에 사용할 수 없도록 제한**할 수 있습니다.

---

### 개념

#### 1. JWT 인증에서 서버 측 제어권이란?

일반적인 Stateless JWT 인증에서는 서버가 토큰을 발급한 이후 사용자별 토큰 상태를 저장하지 않을 수 있습니다.

JWT 자체에 사용자 정보와 만료 시간이 포함되어 있기 때문입니다.

예를 들어 다음과 같은 JWT가 발급되었다고 가정하겠습니다.

```json
{
  "category": "refresh",
  "username": "admin",
  "role": "ROLE_ADMIN",
  "iat": 1735689600,
  "exp": 1735776000
}
```

서버는 JWT의 서명을 검증하여 토큰이 변조되지 않았는지 확인합니다.

그리고 `exp` 클레임을 확인하여 토큰이 만료되지 않았는지 검증합니다.

두 검증에 성공하면 해당 JWT를 유효한 것으로 판단할 수 있습니다.

하지만 이 구조에서는 서버가 다음과 같은 사실을 판단하기 어렵습니다.

- 사용자가 이미 로그아웃했는가?
- 해당 Refresh Token이 재발급에 사용되었는가?
- 관리자가 해당 토큰을 강제로 폐기했는가?
- Refresh Token Rotation으로 새로운 토큰이 발급되었는가?
- 현재 사용 가능한 Refresh Token인가?

JWT의 서명과 만료 시간만으로는 이러한 정보를 알 수 없기 때문입니다.

따라서 서버가 Refresh Token의 사용 여부를 제어하려면 별도의 상태 정보가 필요합니다.

이를 서버 측 저장소에 기록하는 것입니다.

#### 2. Refresh Token을 서버에 저장하는 구조

Refresh Token을 서버에 저장하면 다음과 같은 인증 구조를 만들 수 있습니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["Access Token 발급"]
    A --> C["Refresh Token 발급"]

    C --> D["Refresh Token을 DB에 저장"]
    C --> E["Refresh Token 쿠키 발급"]

    E --> F["클라이언트"]

    F --> G["POST /reissue"]

    G --> H["Refresh Token JWT 검증"]

    H --> I["DB에서 Refresh Token 조회"]

    D --> I

    I --> J{"DB에 유효한 토큰 존재?"}

    J -->|No| K["재발급 거부"]

    J -->|Yes| L["새 Access Token 발급"]

    L --> M["새 Refresh Token 발급"]

    M --> N["기존 토큰 삭제 및 신규 토큰 저장"]
```

이 구조에서는 JWT의 유효성 검증과 서버 측 사용 가능 여부를 함께 확인합니다.

즉, 다음 두 조건을 모두 만족해야 합니다.

**첫 번째 조건은 JWT 자체가 유효해야 한다는 것입니다.**

```text
JWT 서명 정상
       +
JWT 만료되지 않음
       +
category = refresh
```

**두 번째 조건은 서버가 해당 토큰의 사용을 허용하고 있어야 한다는 것입니다.**

```text
Refresh Token이 DB에 존재
```

두 조건 중 하나라도 충족하지 못하면 새로운 Access Token을 발급하지 않습니다.

#### 3. Stateless JWT와 서버 측 상태 관리의 차이

| 구분 | Stateless JWT | 서버 측 Refresh Token 관리 |
|---|---|---|
| JWT 서명 검증 | 필요 | 필요 |
| JWT 만료 검증 | 필요 | 필요 |
| 서버 저장소 조회 | 일반적으로 불필요 | Refresh Token 갱신 시 필요 |
| Refresh Token 강제 폐기 | 별도 기능 필요 | 저장소에서 제어 가능 |
| 로그아웃 구현 | 클라이언트 토큰 삭제 중심 | 서버 측 Refresh Token 폐기 가능 |
| Rotation | 신규 발급만으로는 불완전 | 기존 토큰 사용 제한 가능 |
| 저장소 장애 영향 | 상대적으로 적음 | 재발급 기능에 영향 |
| 운영 복잡도 | 비교적 낮음 | 상태 관리 필요 |

여기서 중요한 점은 Refresh Token을 서버에 저장한다고 해서 모든 API 요청이 Stateful 구조로 변경되는 것은 아니라는 것입니다.

일반적인 API 요청에서는 여전히 Access Token을 독립적으로 검증할 수 있습니다.

반면 Refresh Token을 사용하는 재발급 요청에서만 서버 측 저장소를 조회하도록 구성할 수 있습니다.

```text
일반 API 요청
       |
       v
Access Token 검증
       |
       v
API 실행
```

```text
토큰 재발급 요청
       |
       v
Refresh Token 검증
       |
       v
DB에서 Refresh Token 조회
       |
       v
새 토큰 발급
```

이러한 구조는 JWT 기반 인증의 장점을 유지하면서 Refresh Token에 대한 서버 측 제어 기능을 추가하는 접근입니다.

---

### 왜 사용하는가?

#### 1. 클라이언트의 토큰 삭제만으로는 충분하지 않기 때문에

사용자가 로그아웃하면 프론트엔드에서 Access Token을 삭제할 수 있습니다.

예를 들어 다음과 같습니다.

```javascript
localStorage.removeItem("accessToken");
```

브라우저에 저장된 Refresh Token 쿠키도 서버 응답을 통해 삭제할 수 있습니다.

하지만 클라이언트에서 토큰을 삭제하는 작업은 해당 클라이언트의 저장소에서 인증 정보를 제거하는 것입니다.

이미 외부로 유출된 토큰까지 자동으로 무효화하는 것은 아닙니다.

예를 들어 다음과 같은 상황입니다.

```mermaid
sequenceDiagram
    participant U as 정상 사용자
    participant A as 공격자
    participant S as 인증 서버

    S-->>U: Refresh Token A 발급

    Note over U,A: Refresh Token A 유출

    U->>U: 로그아웃 및 토큰 삭제

    A->>S: Refresh Token A로 재발급 요청

    S->>S: JWT 서명 및 만료 검증

    S-->>A: 유효한 토큰이라면 재발급 가능
```

서버가 Refresh Token의 상태를 관리하지 않는다면 이러한 상황을 제한하기 어렵습니다.

반면 서버 측 저장소에서 토큰을 관리한다면 로그아웃 시 해당 Refresh Token을 삭제할 수 있습니다.

```text
로그아웃 요청
       |
       v
서버에서 Refresh Token 삭제
       |
       v
기존 Refresh Token 사용 불가
```

단, 이것은 새로운 Access Token의 발급을 막는 것입니다.

이미 발급된 Access Token은 별도의 무효화 정책이 없다면 만료 전까지 유효할 수 있습니다.

#### 2. Rotation 이후 기존 Refresh Token 사용을 차단하기 위해

앞서 구현한 Refresh Token Rotation에서는 새로운 Refresh Token을 발급했습니다.

```java
String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

하지만 이것만으로는 기존 Refresh Token이 무효화되지 않습니다.

기존 Refresh Token 역시 정상적인 서명을 가지고 있기 때문입니다.

따라서 다음과 같은 상태가 발생할 수 있습니다.

```text
Refresh Token A
       |
       v
새로운 Refresh Token B 발급
       |
       v
Token A와 Token B 모두 사용 가능
```

이를 해결하려면 기존 Token A를 더 이상 허용하지 않아야 합니다.

서버 측 저장소를 이용하면 다음과 같이 처리할 수 있습니다.

```text
Refresh Token A
       |
       v
DB 존재 여부 확인
       |
       v
Refresh Token B 생성
       |
       v
DB에서 Token A 삭제
       |
       v
DB에 Token B 저장
```

이후 Refresh Token A가 다시 전달되더라도 DB에 존재하지 않으므로 재발급을 거부할 수 있습니다.

#### 3. 로그아웃과 강제 인증 종료를 구현하기 위해

서버 측 Refresh Token 관리 기능은 로그아웃에서도 사용할 수 있습니다.

예를 들어 다음과 같은 기능을 구현할 수 있습니다.

| 기능 | 서버 측 처리 |
|---|---|
| 현재 기기 로그아웃 | 현재 Refresh Token 폐기 |
| 모든 기기 로그아웃 | 사용자에게 발급된 활성 Refresh Token 전체 폐기 |
| 계정 탈퇴 | 관련 Refresh Token 폐기 |
| 관리자 강제 로그아웃 | 대상 사용자의 인증 갱신 권한 종료 |
| 이상 로그인 감지 | 의심스러운 로그인 환경의 Refresh Token 폐기 |

이처럼 Refresh Token 저장소는 단순한 토큰 저장 공간을 넘어 인증 상태를 관리하는 구성요소가 될 수 있습니다.

---

### 주요 특징

#### 1. Refresh Token을 저장할 데이터베이스 선택

Refresh Token은 Redis 또는 RDB에 저장할 수 있습니다.

대표적으로 Redis와 MySQL을 비교할 수 있습니다.

| 비교 항목 | Redis | MySQL 등 RDB |
|---|---|---|
| 데이터 저장 방식 | 메모리 기반 | 디스크 기반 관계형 저장 |
| 조회 성능 | 일반적으로 빠름 | 인덱스와 데이터 규모에 따라 결정 |
| TTL | 기본 기능 제공 | 별도 정리 작업이 일반적 |
| 트랜잭션 | 원자적 명령과 Lua 등 활용 | DB 트랜잭션 활용 |
| 동시성 제어 | 원자적 갱신 설계 필요 | 잠금, 조건부 UPDATE 등 활용 |
| 데이터 영속성 | 영속성 설정과 복구 정책 필요 | 트랜잭션 및 복구 체계 활용 |
| 운영 고려사항 | 메모리 용량, 장애 복구 | 테이블 증가, 인덱스, 정리 배치 |

Redis의 장점 중 하나는 TTL입니다.

TTL은 Time To Live의 약자로 데이터가 유지될 시간을 의미합니다.

예를 들어 Refresh Token을 24시간 동안 저장한다면 다음과 같이 설정할 수 있습니다.

```redis
SET refresh:token123 "ACTIVE" EX 86400
```

명령어의 의미는 다음과 같습니다.

| 요소 | 의미 |
|---|---|
| `SET` | 데이터 저장 |
| `refresh:token123` | Redis Key |
| `"ACTIVE"` | 저장할 값 |
| `EX 86400` | 86,400초 후 만료 |

이 명령을 실행하면 Redis는 해당 Key에 만료 시간을 설정합니다.

만료된 Key는 Redis의 만료 처리 메커니즘에 따라 제거됩니다.

반면 RDB에서는 별도의 만료 데이터 정리 작업을 구현하는 것이 일반적입니다.

이번에는 **Spring Data JPA와 RDB를 사용하는 구조**를 구현하겠습니다.

#### 2. 서버 측 저장소에는 Refresh Token만 관리한다

이번 구조에서는 모든 Access Token을 DB에 저장하지 않습니다.

Access Token은 기존과 같이 JWTFilter에서 검증합니다.

반면 Refresh Token은 서버 측 DB에 저장하고, `/reissue` 요청에서 해당 토큰이 존재하는지 확인합니다.

```mermaid
flowchart LR
    A["클라이언트"] --> B{"요청 종류"}

    B -->|일반 API| C["Access Token 검증"]

    B -->|토큰 갱신| D["Refresh Token 검증"]

    D --> E["DB 저장 상태 확인"]

    C --> F["API 인증"]

    E --> G["토큰 재발급"]
```

이렇게 구성하면 일반 API 요청마다 DB를 조회할 필요는 없습니다.

다만 사용자 상태 변경이나 계정 정지를 즉시 반영해야 하는 API에서는 추가적인 상태 확인이 필요할 수 있습니다.

---

### 예제

#### 1. 구현할 프로젝트 구조

이번에 추가할 주요 클래스는 다음과 같습니다.

```text
src/main/java/com/example/springjwt
│
├── config
│   └── SecurityConfig.java
│
├── controller
│   └── ReissueController.java
│
├── entity
│   ├── UserEntity.java
│   └── RefreshEntity.java
│
├── jwt
│   ├── JWTUtil.java
│   ├── JWTFilter.java
│   └── LoginFilter.java
│
└── repository
    ├── UserRepository.java
    └── RefreshRepository.java
```

기존에 사용하던 `JWTUtil`, `JWTFilter`, `LoginFilter`, `ReissueController`는 그대로 활용합니다.

새롭게 추가할 클래스는 다음 두 가지입니다.

```text
RefreshEntity.java

RefreshRepository.java
```

이후 LoginFilter와 ReissueController에서 RefreshRepository를 사용하도록 변경합니다.

---

#### 2. RefreshEntity 구현

먼저 Refresh Token을 저장할 Entity를 생성하겠습니다.

```java
package com.example.springjwt.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

import lombok.Getter;
import lombok.Setter;

@Entity
@Getter
@Setter
public class RefreshEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String username;

    private String refresh;

    private String expiration;
}
```

이 클래스는 Refresh Token 정보를 데이터베이스에 저장하기 위한 Entity입니다.

각 필드를 살펴보겠습니다.

##### id

```java
@Id
@GeneratedValue(strategy = GenerationType.IDENTITY)
private Long id;
```

`id`는 Refresh Token 저장 레코드를 식별하기 위한 Primary Key입니다.

`@Id`는 해당 필드가 Entity의 식별자라는 사실을 나타냅니다.

`@GeneratedValue`는 식별자 값을 생성하는 방법을 지정합니다.

여기서는 `GenerationType.IDENTITY`를 사용합니다.

일반적으로 MySQL의 AUTO_INCREMENT와 같은 기능을 이용하여 식별자를 생성하는 방식입니다.

##### username

```java
private String username;
```

Refresh Token을 발급받은 사용자를 식별하기 위한 필드입니다.

예를 들어 다음과 같은 값이 저장될 수 있습니다.

```text
admin

user01

user02
```

여기서 중요한 점이 있습니다.

**username에 UNIQUE 제약조건을 무조건 설정해서는 안 됩니다.**

하나의 사용자가 여러 기기에서 로그인할 수 있기 때문입니다.

예를 들어 다음과 같습니다.

```text
사용자 admin
       |
       +-- Windows Chrome
       |
       +-- Android
       |
       +-- iPhone
```

각 로그인 환경에서 서로 다른 Refresh Token을 발급받을 수 있습니다.

따라서 하나의 사용자에게 여러 Refresh Token 레코드가 존재할 수 있도록 설계할 수 있습니다.

##### refresh

```java
private String refresh;
```

Refresh Token 문자열을 저장하는 필드입니다.

예를 들어 다음과 같은 JWT가 저장될 수 있습니다.

```text
eyJhbGciOiJIUzI1NiJ9...
```

이후 사용자가 `/reissue` 요청을 보내면 서버는 전달받은 Refresh Token이 이 필드에 존재하는지 확인합니다.

다만 JWT는 길이가 길어질 수 있습니다.

JPA에서 문자열 필드의 길이를 별도로 설정하지 않으면 DB 스키마 생성 과정에서 일반적으로 `VARCHAR(255)`와 같은 길이가 사용될 수 있습니다.

JWT가 해당 길이를 초과하면 저장 오류가 발생할 수 있습니다.

따라서 실제 환경에서는 컬럼 길이를 확인해야 합니다.

또한 Refresh Token 원문을 그대로 저장하면 데이터베이스 유출 시 토큰이 노출될 수 있으므로, 운영 환경에서는 토큰의 해시를 저장하는 방식도 고려하는 것이 좋습니다.

##### expiration

```java
private String expiration;
```

Refresh Token의 만료 시각을 저장하기 위한 필드입니다.

기본 구현에서는 문자열로 관리합니다.

예를 들어 다음과 같은 값이 저장될 수 있습니다.

```text
Mon Mar 11 15:30:00 KST 2024
```

하지만 날짜를 문자열로 관리하면 정렬, 범위 검색, 만료 데이터 삭제에 불편함이 발생할 수 있습니다.

따라서 실무에서는 `Instant`와 같은 날짜·시간 타입을 사용하는 편이 좋습니다.

이 부분은 뒤에서 별도로 개선하겠습니다.

---

#### 3. RefreshRepository 구현

이제 RefreshEntity를 DB에 저장하고 조회하기 위한 Repository를 생성합니다.

```java
package com.example.springjwt.repository;

import com.example.springjwt.entity.RefreshEntity;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

public interface RefreshRepository
        extends JpaRepository<RefreshEntity, Long> {

    Boolean existsByRefresh(String refresh);

    @Transactional
    void deleteByRefresh(String refresh);
}
```

이 Repository에는 두 가지 메서드를 추가했습니다.

```java
Boolean existsByRefresh(String refresh);
```

```java
void deleteByRefresh(String refresh);
```

두 메서드는 Refresh Token의 상태를 관리하기 위한 기능입니다.

##### JpaRepository 상속

```java
public interface RefreshRepository
        extends JpaRepository<RefreshEntity, Long>
```

`JpaRepository`는 Spring Data JPA에서 제공하는 Repository 인터페이스입니다.

기본적인 데이터 저장, 조회, 수정, 삭제 기능을 제공합니다.

첫 번째 제네릭 인자는 관리할 Entity입니다.

```java
RefreshEntity
```

두 번째 제네릭 인자는 Entity의 Primary Key 타입입니다.

```java
Long
```

이렇게 선언하면 다음과 같은 메서드를 사용할 수 있습니다.

```java
refreshRepository.save(entity);
```

```java
refreshRepository.findById(id);
```

```java
refreshRepository.delete(entity);
```

추가로 메서드 이름에 따라 쿼리를 생성하는 기능도 사용할 수 있습니다.

##### existsByRefresh()

```java
Boolean existsByRefresh(String refresh);
```

이 메서드는 Refresh Token이 DB에 존재하는지 확인합니다.

Spring Data JPA는 메서드 이름을 분석하여 조회 조건을 생성합니다.

`existsBy`는 조건에 맞는 데이터가 존재하는지 확인하는 의미입니다.

`Refresh`는 Entity의 `refresh` 필드를 나타냅니다.

개념적으로 다음과 같은 SQL에 대응합니다.

```sql
SELECT EXISTS (
    SELECT 1
    FROM refresh_entity
    WHERE refresh = ?
);
```

실제 SQL은 데이터베이스와 JPA 구현체에 따라 달라질 수 있습니다.

메서드의 반환값은 다음과 같습니다.

```text
true  → 저장된 Refresh Token 존재

false → 저장된 Refresh Token 없음
```

따라서 `/reissue` 요청에서 해당 토큰이 서버에 등록된 상태인지 판단할 수 있습니다.

##### deleteByRefresh()

```java
@Transactional
void deleteByRefresh(String refresh);
```

이 메서드는 특정 Refresh Token을 삭제합니다.

예를 들어 다음과 같습니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

메서드 이름에 `deleteBy`가 포함되어 있으므로 Spring Data JPA는 해당 조건을 만족하는 엔티티를 삭제하는 메서드로 처리합니다.

여기서는 `refresh` 필드가 전달받은 값과 일치하는 레코드를 삭제합니다.

주의할 점은 `deleteByRefresh()`가 반드시 SQL DELETE 한 문장으로 실행되는 것은 아니라는 사실입니다.

Spring Data JPA의 파생 삭제 메서드는 조건에 맞는 엔티티를 조회한 뒤 삭제하는 방식으로 실행될 수 있습니다.

따라서 대량 삭제와 동시성 제어가 필요한 경우에는 별도의 삭제 전략을 고려해야 합니다.

##### @Transactional이 필요한 이유

```java
@Transactional
```

`@Transactional`은 메서드의 데이터베이스 작업을 트랜잭션 경계 안에서 수행하도록 설정합니다.

삭제 작업에서는 트랜잭션을 이용해 변경 사항을 처리해야 합니다.

하지만 여기서 중요한 점이 있습니다.

**Repository의 `deleteByRefresh()`에만 `@Transactional`을 선언한다고 해서 이후 실행되는 `save()`까지 하나의 트랜잭션으로 묶이는 것은 아닙니다.**

이 부분은 Rotation을 구현할 때 중요한 문제가 되므로 뒤에서 자세히 살펴보겠습니다.

---

### 4. 로그인 성공 시 Refresh Token 저장

RefreshEntity와 RefreshRepository를 만들었다면 로그인에 성공했을 때 Refresh Token을 DB에 저장하도록 변경해야 합니다.

기존 LoginFilter에서는 로그인 성공 후 다음 두 토큰을 발급했습니다.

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

이후 HTTP 응답에 두 토큰을 설정했습니다.

하지만 DB에는 Refresh Token을 저장하지 않았습니다.

따라서 토큰을 발급한 직후 DB 저장 로직을 추가하겠습니다.

#### RefreshRepository 의존성 주입

먼저 LoginFilter에서 RefreshRepository를 사용할 수 있어야 합니다.

```java
private final RefreshRepository refreshRepository;
```

생성자에도 해당 의존성을 추가합니다.

```java
public LoginFilter(
        AuthenticationManager authenticationManager,
        JWTUtil jwtUtil,
        RefreshRepository refreshRepository
) {

    this.authenticationManager = authenticationManager;
    this.jwtUtil = jwtUtil;
    this.refreshRepository = refreshRepository;
}
```

이제 로그인 성공 시 RefreshRepository를 통해 DB에 접근할 수 있습니다.

#### addRefreshEntity() 구현

Refresh Token 저장 로직을 별도의 메서드로 작성하겠습니다.

```java
private void addRefreshEntity(
        String username,
        String refresh,
        Long expiredMs
) {

    Date date = new Date(
            System.currentTimeMillis() + expiredMs
    );

    RefreshEntity refreshEntity =
            new RefreshEntity();

    refreshEntity.setUsername(username);

    refreshEntity.setRefresh(refresh);

    refreshEntity.setExpiration(
            date.toString()
    );

    refreshRepository.save(refreshEntity);
}
```

이 메서드는 세 가지 값을 전달받습니다.

| 매개변수 | 역할 |
|---|---|
| username | Refresh Token을 발급받은 사용자 |
| refresh | 발급된 Refresh Token |
| expiredMs | Refresh Token 유효기간 |

먼저 Refresh Token의 만료 시각을 계산합니다.

```java
Date date = new Date(
        System.currentTimeMillis() + expiredMs
);
```

이후 새로운 RefreshEntity 객체를 생성합니다.

```java
RefreshEntity refreshEntity =
        new RefreshEntity();
```

사용자 이름을 설정합니다.

```java
refreshEntity.setUsername(username);
```

Refresh Token을 설정합니다.

```java
refreshEntity.setRefresh(refresh);
```

만료 시각을 설정합니다.

```java
refreshEntity.setExpiration(
        date.toString()
);
```

마지막으로 Repository를 이용해 DB에 저장합니다.

```java
refreshRepository.save(refreshEntity);
```

이제 해당 Refresh Token이 서버 측 DB에 기록됩니다.

#### successfulAuthentication() 수정

LoginFilter의 로그인 성공 처리에서 Refresh Token을 생성한 직후 저장 메서드를 호출합니다.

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

// Refresh Token DB 저장
addRefreshEntity(
        username,
        refresh,
        86_400_000L
);

// HTTP 응답
response.setHeader(
        "access",
        access
);

response.addCookie(
        createCookie("refresh", refresh)
);

response.setStatus(
        HttpServletResponse.SC_OK
);
```

이렇게 변경하면 로그인 성공 시 다음과 같은 흐름이 발생합니다.

```mermaid
flowchart TD
    A["로그인 요청"] --> B["LoginFilter"]

    B --> C["AuthenticationManager"]

    C --> D["사용자 인증 성공"]

    D --> E["Access Token 생성"]

    E --> F["Refresh Token 생성"]

    F --> G["RefreshEntity 생성"]

    G --> H["RefreshRepository.save()"]

    H --> I["DB에 Refresh Token 저장"]

    I --> J["Access Token 응답 헤더"]

    J --> K["Refresh Token 쿠키 발급"]

    K --> L["HTTP 200 OK"]
```

중요한 점은 Refresh Token을 DB에 성공적으로 저장한 다음 클라이언트에 전달하도록 처리한다는 것입니다.

DB 저장에 실패했다면 서버 측에서 검증할 수 없는 Refresh Token을 클라이언트에 발급하지 않도록 해야 합니다.

---

### 5. LoginFilter 전체 코드

지금까지 설명한 내용을 LoginFilter에 적용하겠습니다.

다음 코드는 기존 UsernamePasswordAuthenticationFilter 기반 인증 구조에 Refresh Token 저장 로직을 추가한 예제입니다.

```java
package com.example.springjwt.jwt;

import com.example.springjwt.entity.RefreshEntity;
import com.example.springjwt.repository.RefreshRepository;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.GrantedAuthority;

import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.io.IOException;
import java.util.Date;

public class LoginFilter
        extends UsernamePasswordAuthenticationFilter {

    private static final long ACCESS_EXPIRATION =
            600_000L;

    private static final long REFRESH_EXPIRATION =
            86_400_000L;

    private final AuthenticationManager authenticationManager;

    private final JWTUtil jwtUtil;

    private final RefreshRepository refreshRepository;

    public LoginFilter(
            AuthenticationManager authenticationManager,
            JWTUtil jwtUtil,
            RefreshRepository refreshRepository
    ) {

        this.authenticationManager = authenticationManager;
        this.jwtUtil = jwtUtil;
        this.refreshRepository = refreshRepository;
    }

    /**
     * 로그인 인증 시도
     */
    @Override
    public Authentication attemptAuthentication(
            HttpServletRequest request,
            HttpServletResponse response
    ) throws AuthenticationException {

        String username = obtainUsername(request);
        String password = obtainPassword(request);

        UsernamePasswordAuthenticationToken authToken =
                UsernamePasswordAuthenticationToken.unauthenticated(
                        username,
                        password
                );

        return authenticationManager.authenticate(
                authToken
        );
    }

    /**
     * 로그인 성공
     */
    @Override
    protected void successfulAuthentication(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain,
            Authentication authentication
    ) throws IOException, ServletException {

        // 1. 사용자 정보 추출
        String username =
                authentication.getName();

        String role = authentication.getAuthorities()
                .stream()
                .map(GrantedAuthority::getAuthority)
                .findFirst()
                .orElseThrow(() ->
                        new IllegalStateException(
                                "사용자 권한이 존재하지 않습니다."
                        )
                );

        // 2. Access Token 생성
        String access = jwtUtil.createJwt(
                "access",
                username,
                role,
                ACCESS_EXPIRATION
        );

        // 3. Refresh Token 생성
        String refresh = jwtUtil.createJwt(
                "refresh",
                username,
                role,
                REFRESH_EXPIRATION
        );

        // 4. Refresh Token DB 저장
        addRefreshEntity(
                username,
                refresh,
                REFRESH_EXPIRATION
        );

        // 5. Access Token 응답
        response.setHeader(
                "access",
                access
        );

        // 6. Refresh Token 쿠키 응답
        response.addCookie(
                createCookie("refresh", refresh)
        );

        // 7. 응답 캐시 방지
        response.setHeader(
                "Cache-Control",
                "no-store"
        );

        // 8. 로그인 성공
        response.setStatus(
                HttpServletResponse.SC_OK
        );
    }

    /**
     * 로그인 실패
     */
    @Override
    protected void unsuccessfulAuthentication(
            HttpServletRequest request,
            HttpServletResponse response,
            AuthenticationException failed
    ) throws IOException, ServletException {

        response.setStatus(
                HttpServletResponse.SC_UNAUTHORIZED
        );
    }

    /**
     * Refresh Token DB 저장
     */
    private void addRefreshEntity(
            String username,
            String refresh,
            Long expiredMs
    ) {

        Date date = new Date(
                System.currentTimeMillis() + expiredMs
        );

        RefreshEntity refreshEntity =
                new RefreshEntity();

        refreshEntity.setUsername(username);
        refreshEntity.setRefresh(refresh);
        refreshEntity.setExpiration(date.toString());

        refreshRepository.save(refreshEntity);
    }

    /**
     * Refresh Token 쿠키 생성
     */
    private Cookie createCookie(
            String key,
            String value
    ) {

        Cookie cookie = new Cookie(key, value);

        cookie.setMaxAge(24 * 60 * 60);

        cookie.setPath("/");

        cookie.setHttpOnly(true);

        // HTTPS 운영 환경에서는 Secure 적용
        // cookie.setSecure(true);

        return cookie;
    }
}
```

이제 LoginFilter는 로그인에 성공하면 Refresh Token을 서버 측 DB에 저장합니다.

다만 이 코드는 기존의 단일 권한 구조와 기본 쿠키 정책을 유지한 예제입니다.

운영 환경에서는 권한 처리와 쿠키 보안 속성, 인증 실패 처리 등을 서비스 정책에 맞게 보완해야 합니다.

---

### 6. SecurityConfig 수정

LoginFilter의 생성자에 RefreshRepository를 추가했기 때문에 SecurityConfig도 수정해야 합니다.

기존에는 다음과 같이 LoginFilter를 생성했습니다.

```java
LoginFilter loginFilter =
        new LoginFilter(
                authenticationManager,
                jwtUtil
        );
```

하지만 이제 RefreshRepository도 필요합니다.

따라서 SecurityConfig에서 RefreshRepository를 주입받도록 변경합니다.

```java
private final RefreshRepository refreshRepository;
```

이후 LoginFilter를 생성할 때 해당 Repository를 전달합니다.

```java
LoginFilter loginFilter =
        new LoginFilter(
                authenticationManager,
                jwtUtil,
                refreshRepository
        );
```

필터 등록 부분은 다음과 같이 구성할 수 있습니다.

```java
http.addFilterAt(
        loginFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

`AuthenticationManager`는 기존 SecurityConfig에서 구성한 객체를 사용합니다.

이렇게 하면 LoginFilter가 로그인 성공 시 RefreshRepository를 사용할 수 있습니다.

여기서 주의할 부분은 사용자 정의 LoginFilter와 Spring Security의 기본 로그인 필터가 중복 등록되지 않도록 구성해야 한다는 것입니다.

---

### 7. ReissueController에서 서버 측 Refresh Token 검증

이제 두 번째 작업을 구현하겠습니다.

앞서 LoginFilter에서 Refresh Token을 DB에 저장하도록 변경했습니다.

하지만 저장하는 기능만으로는 충분하지 않습니다.

Refresh Token을 이용해 재발급을 요청할 때도 DB에 해당 토큰이 존재하는지 확인해야 합니다.

기존 ReissueController에서는 다음 조건을 검증했습니다.

```text
Refresh Token 존재 여부
       |
       v
JWT 서명 검증
       |
       v
JWT 만료 검증
       |
       v
category == refresh
```

이제 다음 조건을 추가합니다.

```text
DB에 해당 Refresh Token이 존재하는가?
```

#### RefreshRepository 의존성 주입

ReissueController에서도 RefreshRepository를 사용할 수 있어야 합니다.

```java
private final RefreshRepository refreshRepository;
```

생성자에 해당 의존성을 추가합니다.

```java
public ReissueController(
        JWTUtil jwtUtil,
        RefreshRepository refreshRepository
) {

    this.jwtUtil = jwtUtil;
    this.refreshRepository = refreshRepository;
}
```

#### existsByRefresh() 검증

JWT의 서명, 만료 시간, category 검증이 완료된 이후 다음 코드를 추가합니다.

```java
Boolean isExist =
        refreshRepository.existsByRefresh(refresh);

if (!isExist) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("invalid refresh token");
}
```

이 코드에서는 DB에 Refresh Token이 존재하는지 확인합니다.

```java
refreshRepository.existsByRefresh(refresh);
```

조회 결과가 `false`라면 해당 Refresh Token을 서버가 허용하지 않는다는 의미로 처리합니다.

따라서 새로운 토큰을 발급하지 않습니다.

이제 JWT의 서명과 만료 시간이 정상이어도 DB에 존재하지 않는 Refresh Token은 사용할 수 없습니다.

#### 검증 순서

전체 검증 순서는 다음과 같습니다.

```mermaid
flowchart TD
    A["POST /reissue"] --> B["Refresh Token 쿠키 추출"]

    B --> C{"Refresh Token 존재?"}

    C -->|No| D["401 Unauthorized"]

    C -->|Yes| E["JWT 서명 및 만료 검증"]

    E --> F{"JWT 유효?"}

    F -->|No| D

    F -->|Yes| G["category 확인"]

    G --> H{"category == refresh?"}

    H -->|No| D

    H -->|Yes| I["DB에서 Refresh Token 조회"]

    I --> J{"DB에 존재?"}

    J -->|No| D

    J -->|Yes| K["새 토큰 발급"]
```

이렇게 하면 Refresh Token이 서버에서 허용된 상태인지까지 검증할 수 있습니다.

---

### 8. Rotation 수행 시 기존 Refresh Token 삭제

Refresh Token을 검증한 뒤에는 새로운 Access Token과 Refresh Token을 생성합니다.

```java
String newAccess = jwtUtil.createJwt(
        "access",
        username,
        role,
        600_000L
);

String newRefresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

이후 기존 Refresh Token을 DB에서 삭제해야 합니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

이 코드는 현재 요청에서 사용한 기존 Refresh Token을 삭제합니다.

그리고 새로운 Refresh Token을 저장합니다.

```java
addRefreshEntity(
        username,
        newRefresh,
        86_400_000L
);
```

여기서 반드시 구분해야 할 부분이 있습니다.

**`refresh`는 기존 Refresh Token이고, `newRefresh`는 새로 생성한 Refresh Token입니다.**

따라서 다음과 같이 작성하면 안 됩니다.

```java
refreshRepository.deleteByRefresh(refresh);

// 잘못된 예시: 이전 토큰을 다시 저장
addRefreshEntity(
        username,
        refresh,
        86_400_000L
);
```

이 경우 기존 Refresh Token을 삭제한 뒤 다시 저장하게 됩니다.

따라서 새로운 Refresh Token을 발급하더라도 DB에는 이전 토큰이 남을 수 있습니다.

올바른 코드는 다음과 같습니다.

```java
refreshRepository.deleteByRefresh(refresh);

// 새로운 Refresh Token 저장
addRefreshEntity(
        username,
        newRefresh,
        86_400_000L
);
```

이렇게 해야 서버 측 저장소에서도 Refresh Token이 교체됩니다.

---

### 9. ReissueController 전체 코드

지금까지 작성한 기능을 하나의 Controller로 결합하겠습니다.

다음 코드는 기존 Refresh Token 재발급 구조에 서버 측 저장소 조회와 Rotation 처리 기능을 추가한 구현입니다.

```java
package com.example.springjwt.controller;

import com.example.springjwt.entity.RefreshEntity;
import com.example.springjwt.jwt.JWTUtil;
import com.example.springjwt.repository.RefreshRepository;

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

import java.util.Date;

@RestController
public class ReissueController {

    private static final long ACCESS_EXPIRATION =
            600_000L;

    private static final long REFRESH_EXPIRATION =
            86_400_000L;

    private final JWTUtil jwtUtil;

    private final RefreshRepository refreshRepository;

    public ReissueController(
            JWTUtil jwtUtil,
            RefreshRepository refreshRepository
    ) {

        this.jwtUtil = jwtUtil;
        this.refreshRepository = refreshRepository;
    }

    @PostMapping("/reissue")
    public ResponseEntity<?> reissue(
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        // 1. Refresh Token 추출
        String refresh = resolveRefreshToken(request);

        if (refresh == null || refresh.isBlank()) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("refresh token null");
        }

        Claims claims;

        try {

            // 2. JWT 서명 및 만료 검증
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

        // 3. category 확인
        String category =
                claims.get("category", String.class);

        if (!"refresh".equals(category)) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("invalid refresh token");
        }

        // 4. DB에 Refresh Token이 존재하는지 확인
        Boolean isExist =
                refreshRepository.existsByRefresh(refresh);

        if (!isExist) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("invalid refresh token");
        }

        // 5. 사용자 정보 추출
        String username =
                claims.get("username", String.class);

        String role =
                claims.get("role", String.class);

        if (username == null || username.isBlank()
                || role == null || role.isBlank()) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("invalid refresh token");
        }

        // 6. 새로운 Access Token 생성
        String newAccess = jwtUtil.createJwt(
                "access",
                username,
                role,
                ACCESS_EXPIRATION
        );

        // 7. 새로운 Refresh Token 생성
        String newRefresh = jwtUtil.createJwt(
                "refresh",
                username,
                role,
                REFRESH_EXPIRATION
        );

        // 8. 기존 Refresh Token 삭제
        refreshRepository.deleteByRefresh(refresh);

        // 9. 새로운 Refresh Token 저장
        addRefreshEntity(
                username,
                newRefresh,
                REFRESH_EXPIRATION
        );

        // 10. 새로운 Access Token 응답
        response.setHeader(
                "access",
                newAccess
        );

        // 11. 새로운 Refresh Token 쿠키 응답
        response.addCookie(
                createCookie("refresh", newRefresh)
        );

        // 12. 캐시 방지
        response.setHeader(
                HttpHeaders.CACHE_CONTROL,
                "no-store"
        );

        return ResponseEntity.ok().build();
    }

    /**
     * Refresh Token 쿠키 추출
     */
    private String resolveRefreshToken(
            HttpServletRequest request
    ) {

        Cookie[] cookies = request.getCookies();

        if (cookies == null) {
            return null;
        }

        for (Cookie cookie : cookies) {

            if ("refresh".equals(cookie.getName())) {
                return cookie.getValue();
            }
        }

        return null;
    }

    /**
     * Refresh Token 저장
     */
    private void addRefreshEntity(
            String username,
            String refresh,
            Long expiredMs
    ) {

        Date date = new Date(
                System.currentTimeMillis() + expiredMs
        );

        RefreshEntity refreshEntity =
                new RefreshEntity();

        refreshEntity.setUsername(username);
        refreshEntity.setRefresh(refresh);
        refreshEntity.setExpiration(date.toString());

        refreshRepository.save(refreshEntity);
    }

    /**
     * Refresh Token 쿠키 생성
     */
    private Cookie createCookie(
            String key,
            String value
    ) {

        Cookie cookie = new Cookie(key, value);

        cookie.setMaxAge(24 * 60 * 60);

        cookie.setPath("/");

        cookie.setHttpOnly(true);

        // HTTPS 운영 환경에서는 Secure 설정
        // cookie.setSecure(true);

        return cookie;
    }
}
```

이렇게 구현하면 Refresh Token을 이용한 재발급 과정에서 서버 측 DB를 활용할 수 있습니다.

전체 동작은 다음과 같습니다.

```text
Refresh Token A로 재발급 요청
              |
              v
JWT 검증
              |
              v
DB에서 Token A 존재 여부 확인
              |
              v
Token A 존재
              |
              v
Access Token B 생성
              |
              v
Refresh Token B 생성
              |
              v
DB에서 Token A 삭제
              |
              v
DB에 Token B 저장
              |
              v
클라이언트에 새 토큰 전달
```

하지만 이 구현은 아직 중요한 한계가 있습니다.

**DB 조회와 삭제, 신규 저장이 하나의 원자적 작업으로 보장되지 않습니다.**

실제 서비스에서는 이 부분을 개선해야 합니다.

---

### 구조

#### 1. 로그인 성공 시 Refresh Token 저장

```mermaid
sequenceDiagram
    participant C as Client
    participant L as LoginFilter
    participant J as JWTUtil
    participant R as RefreshRepository
    participant D as Database

    C->>L: 로그인 요청

    L->>L: 사용자 인증 성공

    L->>J: Access Token 생성

    J-->>L: Access Token

    L->>J: Refresh Token A 생성

    J-->>L: Refresh Token A

    L->>R: RefreshEntity 저장 요청

    R->>D: INSERT Refresh Token A

    D-->>R: 저장 완료

    R-->>L: 저장 성공

    L-->>C: Access Token + Refresh Cookie
```

로그인에 성공하면 Refresh Token을 생성하고 서버 측 DB에 저장합니다.

이후 Refresh Token 쿠키를 클라이언트에 전달합니다.

#### 2. Refresh Token 재발급 시 서버 측 상태 검증

```mermaid
sequenceDiagram
    participant C as Client
    participant R as ReissueController
    participant J as JWTUtil
    participant D as Database

    C->>R: POST /reissue

    Note over C,R: Refresh Token A 전달

    R->>J: Refresh Token A 검증

    J-->>R: Claims 반환

    R->>D: Token A 존재 여부 조회

    alt Token A 없음
        D-->>R: false
        R-->>C: 401 Unauthorized

    else Token A 존재
        D-->>R: true

        R->>J: Access Token B 생성
        J-->>R: Access Token B

        R->>J: Refresh Token B 생성
        J-->>R: Refresh Token B

        R->>D: Token A 삭제
        R->>D: Token B 저장

        D-->>R: 저장 완료

        R-->>C: Access Token B + Refresh Token B
    end
```

이 구조에서는 JWT 검증뿐 아니라 DB 상태까지 확인합니다.

따라서 서버가 삭제한 Refresh Token은 새로운 Access Token 발급에 사용할 수 없습니다.

#### 3. 서버 측에서 Refresh Token을 삭제한 경우

예를 들어 관리자가 Refresh Token A를 삭제했다고 가정하겠습니다.

```text
DB 저장 상태

Refresh Token A
```

삭제 이후에는 다음과 같이 변경됩니다.

```text
DB 저장 상태

Refresh Token A 없음
```

사용자가 이전 Refresh Token A를 가지고 `/reissue`를 호출하더라도 DB 조회 결과는 `false`입니다.

따라서 다음과 같이 응답할 수 있습니다.

```http
HTTP/1.1 401 Unauthorized
Content-Type: text/plain

invalid refresh token
```

JWT의 서명과 만료 시간이 정상이어도 서버에서 허용하지 않으면 재발급할 수 없습니다.

이것이 Refresh Token을 서버 측에서 관리하는 핵심 목적입니다.

---

### 실무에서의 활용

#### 1. existsByRefresh()와 deleteByRefresh() 사이의 동시성 문제

현재 구현에서는 다음과 같은 순서로 처리합니다.

```java
Boolean isExist =
        refreshRepository.existsByRefresh(refresh);
```

그리고 새로운 토큰을 생성한 뒤 다음 코드를 실행합니다.

```java
refreshRepository.deleteByRefresh(refresh);
```

```java
refreshRepository.save(refreshEntity);
```

문제는 이러한 작업 사이에 다른 요청이 끼어들 수 있다는 것입니다.

예를 들어 동일한 Refresh Token A로 두 개의 요청이 동시에 들어왔다고 가정하겠습니다.

```text
요청 1: Token A 존재 여부 확인 → true

요청 2: Token A 존재 여부 확인 → true

요청 1: Token B 생성

요청 2: Token C 생성

요청 1: Token A 삭제

요청 2: Token A 삭제 시도

요청 1: Token B 저장

요청 2: Token C 저장
```

이러한 경쟁 상태가 발생하면 하나의 Refresh Token으로 여러 개의 새로운 Refresh Token이 발급될 수 있습니다.

이는 Refresh Token Rotation에서 피해야 하는 상황입니다.

따라서 다음 두 가지 조건을 만족해야 합니다.

첫째, 동일한 Refresh Token의 사용 여부를 원자적으로 결정해야 합니다.

둘째, 기존 토큰 폐기와 신규 토큰 저장을 일관된 트랜잭션으로 처리해야 합니다.

#### 2. @Transactional을 Service 계층에 적용한다

현재 구현에서는 Repository의 삭제 메서드에 `@Transactional`이 선언되어 있습니다.

```java
@Transactional
void deleteByRefresh(String refresh);
```

하지만 다음 두 메서드가 반드시 하나의 트랜잭션으로 실행되는 것은 아닙니다.

```java
refreshRepository.deleteByRefresh(refresh);

refreshRepository.save(refreshEntity);
```

예를 들어 기존 토큰 삭제에 성공했지만 새로운 토큰 저장에 실패했다고 가정하겠습니다.

```text
Token A 삭제 성공
       |
       v
Token B 저장 실패
       |
       v
정상 사용자의 Refresh Token 소실
```

이 문제를 줄이기 위해서는 기존 토큰 삭제와 신규 토큰 저장을 같은 트랜잭션에서 수행해야 합니다.

실무에서는 별도의 Service를 생성하고 `@Transactional`을 적용하는 방식이 좋습니다.

예를 들어 다음과 같은 구조입니다.

```text
ReissueController
       |
       v
ReissueService
       |
       +-- Refresh Token 검증
       |
       +-- DB에서 토큰 조회
       |
       +-- 기존 토큰 삭제
       |
       +-- 신규 토큰 저장
       |
       v
RefreshRepository
```

트랜잭션은 Service의 공개 메서드에서 시작하도록 구성할 수 있습니다.

```java
@Service
@RequiredArgsConstructor
public class ReissueService {

    private final RefreshRepository refreshRepository;

    @Transactional
    public void replaceRefreshToken(
            String oldRefresh,
            RefreshEntity newRefreshEntity
    ) {

        refreshRepository.deleteByRefresh(oldRefresh);

        refreshRepository.save(newRefreshEntity);
    }
}
```

이렇게 하면 삭제와 저장을 하나의 트랜잭션으로 묶을 수 있습니다.

다만 **`@Transactional`만으로 동일한 토큰의 동시 사용을 방지할 수 있는 것은 아닙니다.**

앞서 설명한 `existsByRefresh()`와 삭제 사이의 경쟁 상태는 여전히 발생할 수 있습니다.

따라서 동시성 제어를 추가해야 합니다.

#### 3. 비관적 락을 이용한 동시성 제어

RDB에서는 비관적 락을 활용하여 동일한 Refresh Token의 동시 사용을 제한할 수 있습니다.

예를 들어 Repository에 다음 메서드를 추가할 수 있습니다.

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("""
    SELECT r
    FROM RefreshEntity r
    WHERE r.refresh = :refresh
""")
Optional<RefreshEntity> findByRefreshForUpdate(
        @Param("refresh") String refresh
);
```

필요한 import는 다음과 같습니다.

```java
import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
```

이 메서드는 해당 Refresh Token 레코드를 조회할 때 쓰기 잠금을 요청합니다.

DB와 격리 수준에 따라 실제 잠금 동작은 달라질 수 있지만, 같은 레코드를 수정하려는 동시 요청을 직렬화하는 데 활용할 수 있습니다.

이를 Service에서 사용할 수 있습니다.

```java
@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    private final RefreshRepository refreshRepository;

    @Transactional
    public void rotate(
            String oldRefresh,
            String newRefresh,
            String username,
            long expirationMs
    ) {

        RefreshEntity current =
                refreshRepository
                        .findByRefreshForUpdate(oldRefresh)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Refresh Token이 존재하지 않습니다."
                                )
                        );

        refreshRepository.delete(current);

        RefreshEntity newEntity =
                new RefreshEntity();

        newEntity.setUsername(username);

        newEntity.setRefresh(newRefresh);

        Date expiration = new Date(
                System.currentTimeMillis() + expirationMs
        );

        newEntity.setExpiration(
                expiration.toString()
        );

        refreshRepository.save(newEntity);
    }
}
```

이 코드는 트랜잭션과 잠금의 결합을 보여주기 위한 개선 예시입니다.

실제 서비스에서는 토큰의 고유성, DB 제약조건, 만료 여부, 사용자 식별자 일치 여부 등을 추가로 검증해야 합니다.

또한 새 토큰을 생성하는 시점과 외부로 응답하는 시점도 트랜잭션 완료와 일관되게 관리해야 합니다.

핵심은 다음과 같습니다.

**조회 → 검증 → 기존 토큰 폐기 → 신규 토큰 등록을 하나의 일관된 상태 변경 작업으로 구성해야 합니다.**

#### 4. Refresh Token의 고유성을 보장한다

기존 JWTUtil에서는 다음과 같이 토큰을 생성했습니다.

```java
String refresh = jwtUtil.createJwt(
        "refresh",
        username,
        role,
        86_400_000L
);
```

그런데 JWT를 짧은 시간 안에 연속으로 생성하면 Header와 Payload가 동일해질 수 있습니다.

서명키와 알고리즘까지 동일하다면 결과 JWT 문자열도 같아질 가능성이 있습니다.

특히 JWT의 표준 시간 클레임은 초 단위로 표현됩니다.

따라서 Rotation에서는 토큰별 고유 식별자를 추가하는 것이 좋습니다.

JWT에는 `jti`라는 표준 클레임이 존재합니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
.id(UUID.randomUUID().toString())
```

전체 생성 구조는 다음과 같습니다.

```java
public String createJwt(
        String category,
        String username,
        String role,
        Long expiredMs
) {

    long now = System.currentTimeMillis();

    return Jwts.builder()
            .id(UUID.randomUUID().toString())
            .claim("category", category)
            .claim("username", username)
            .claim("role", role)
            .issuedAt(new Date(now))
            .expiration(new Date(now + expiredMs))
            .signWith(secretKey)
            .compact();
}
```

이렇게 하면 각각의 Refresh Token에 고유한 식별자를 부여할 수 있습니다.

다만 `jti`를 추가하는 것만으로 이전 토큰이 무효화되지는 않습니다.

토큰의 사용 가능 여부는 서버 측 저장소에서 별도로 제어해야 합니다.

#### 5. Refresh Token 원문 대신 해시를 저장한다

현재 Entity에서는 다음 필드에 JWT 문자열을 저장합니다.

```java
private String refresh;
```

이 방식은 구현이 간단합니다.

하지만 DB에서 Refresh Token 원문이 유출되면 공격자가 해당 값을 이용해 재발급을 시도할 수 있습니다.

따라서 실무에서는 Refresh Token의 해시를 저장하는 방식을 고려할 수 있습니다.

```text
Refresh Token 원문
       |
       v
SHA-256 해시 계산
       |
       v
DB에 해시 저장
```

예를 들어 다음과 같은 클래스입니다.

```java
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public class RefreshTokenHasher {

    public String hash(String token) {

        try {

            MessageDigest digest =
                    MessageDigest.getInstance("SHA-256");

            byte[] hash = digest.digest(
                    token.getBytes(StandardCharsets.UTF_8)
            );

            return HexFormat.of().formatHex(hash);

        } catch (NoSuchAlgorithmException e) {

            throw new IllegalStateException(
                    "SHA-256을 사용할 수 없습니다.",
                    e
            );
        }
    }
}
```

이 방식에서는 DB에 토큰 원문을 저장하지 않습니다.

재발급 요청이 들어오면 전달된 Refresh Token의 해시를 계산하여 DB에서 조회합니다.

```text
클라이언트 Refresh Token
            |
            v
서버에서 해시 계산
            |
            v
DB에 저장된 해시 조회
            |
            v
존재 여부 확인
```

서명된 JWT 또는 충분한 엔트로피를 가진 무작위 Refresh Token을 대상으로 하는 저장 방식입니다.

실제 적용 시에는 해시의 충돌 저항성뿐 아니라 토큰 생성 방식과 저장소 유출 위협 모델을 함께 고려해야 합니다.

#### 6. tokenHash에 UNIQUE 제약조건을 설정한다

Refresh Token을 해시로 저장한다면 DB에는 다음과 같은 필드를 둘 수 있습니다.

```java
@Column(
        nullable = false,
        unique = true,
        length = 64
)
private String tokenHash;
```

SHA-256 결과를 16진수 문자열로 표현하면 64자의 문자열이 됩니다.

이 값을 고유하게 관리하면 동일한 Refresh Token이 중복으로 저장되는 상황을 방지할 수 있습니다.

반면 `username`에는 일반적으로 UNIQUE 제약조건을 두지 않습니다.

하나의 사용자가 여러 기기에서 로그인할 수 있기 때문입니다.

#### 7. expiration을 Instant로 변경한다

기존 구현에서는 다음과 같이 만료 시간을 문자열로 저장했습니다.

```java
private String expiration;
```

그리고 다음과 같이 값을 설정했습니다.

```java
Date date = new Date(
        System.currentTimeMillis() + expiredMs
);

refreshEntity.setExpiration(
        date.toString()
);
```

이 방식은 사람이 읽을 수 있는 문자열을 생성하지만 DB에서 날짜 비교를 수행하기에는 적합하지 않을 수 있습니다.

예를 들어 다음과 같은 조건을 처리해야 한다고 가정하겠습니다.

```text
현재 시각보다 만료 시간이 빠른 Refresh Token 삭제
```

만료 시각이 문자열로 저장되어 있다면 날짜를 정확하게 비교하는 과정이 복잡해질 수 있습니다.

따라서 다음과 같이 변경하는 것이 좋습니다.

```java
@Column(nullable = false)
private Instant expiresAt;
```

만료 시간 설정은 다음과 같이 할 수 있습니다.

```java
Instant expiresAt =
        Instant.now().plusMillis(expiredMs);
```

이렇게 하면 DB에서 만료 시간을 기준으로 조회하거나 삭제하기가 편리해집니다.

또한 문자열 형식과 서버의 로컬 타임존에 의존하는 문제를 줄일 수 있습니다.

#### 8. 만료된 Refresh Token을 정리한다

Refresh Token을 RDB에 저장하면 시간이 지날수록 레코드가 증가합니다.

예를 들어 매일 1만 명이 로그인한다고 가정하겠습니다.

각 사용자가 하나의 Refresh Token을 발급받고, 만료된 토큰을 삭제하지 않는다면 다음과 같이 데이터가 증가할 수 있습니다.

| 기간 | 누적 레코드 수 |
|---|---:|
| 1일 | 10,000 |
| 7일 | 70,000 |
| 30일 | 300,000 |
| 90일 | 900,000 |
| 365일 | 3,650,000 |

위 수치는 매일 동일한 수의 토큰이 추가되고 다른 삭제가 발생하지 않는 단순 계산 예시입니다.

실제로는 재로그인, 다중 기기, Rotation 등에 따라 더 많은 레코드가 생성될 수 있습니다.

따라서 만료된 Refresh Token을 정리하는 작업이 필요합니다.

Redis에서는 TTL을 활용할 수 있습니다.

RDB에서는 스케줄러나 배치 작업을 활용할 수 있습니다.

#### 9. Spring Scheduler를 이용한 만료 토큰 삭제

앞서 `expiration`을 `Instant expiresAt`으로 변경했다면 다음과 같은 쿼리를 작성할 수 있습니다.

```java
@Modifying
@Query("""
    DELETE FROM RefreshEntity r
    WHERE r.expiresAt <= :now
""")
int deleteExpired(
        @Param("now") Instant now
);
```

이 코드는 만료 시각이 현재 시각보다 이전이거나 같은 Refresh Token을 삭제합니다.

`@Modifying`은 `@Query`로 작성한 DELETE 또는 UPDATE 쿼리를 변경 쿼리로 처리하기 위해 사용합니다.

이후 Service에서 주기적으로 실행할 수 있습니다.

```java
@Service
@RequiredArgsConstructor
public class RefreshTokenCleanupService {

    private final RefreshRepository refreshRepository;

    @Transactional
    public int cleanup() {

        return refreshRepository.deleteExpired(
                Instant.now()
        );
    }
}
```

스케줄러에서는 해당 Service를 호출합니다.

```java
@Component
@RequiredArgsConstructor
public class RefreshTokenCleanupScheduler {

    private final RefreshTokenCleanupService cleanupService;

    @Scheduled(cron = "0 0 3 * * *", zone = "Asia/Seoul")
    public void cleanupExpiredTokens() {

        cleanupService.cleanup();
    }
}
```

이 설정은 매일 오전 3시에 만료된 Refresh Token을 삭제하도록 구성한 예제입니다.

스케줄링을 활성화하려면 설정 클래스에 다음 애너테이션이 필요합니다.

```java
@EnableScheduling
```

다만 이 구현은 `RefreshEntity`의 필드를 `expiresAt`으로 변경한 이후 사용할 수 있는 개선 예제입니다.

기존의 `String expiration` 필드를 그대로 사용하는 코드에 바로 추가해서는 안 됩니다.

또한 여러 서버 인스턴스에서 스케줄러가 실행된다면 중복 실행을 방지하거나 안전하게 처리할 수 있도록 설계해야 합니다.

대량 삭제가 필요한 환경에서는 삭제 건수를 제한하는 배치 처리나 인덱스, 파티셔닝 등도 고려할 수 있습니다.

#### 10. 만료된 토큰을 무조건 즉시 삭제하는 것이 최선은 아니다

여기서 중요한 설계 차이가 있습니다.

단순히 만료된 Refresh Token을 정리하는 목적이라면 만료 이후 삭제해도 됩니다.

하지만 토큰 재사용 탐지 기능을 구현하려면 상황이 달라집니다.

예를 들어 Refresh Token A가 한 번 사용되어 Refresh Token B가 발급되었다고 가정하겠습니다.

```text
Refresh Token A → USED

Refresh Token B → ACTIVE
```

이때 Token A를 DB에서 완전히 삭제하면 해당 토큰이 과거에 정상적으로 발급된 적이 있는지 판단하기 어려울 수 있습니다.

반면 Token A의 사용 이력을 남겨 두면 이미 사용한 토큰의 재사용 여부를 판단할 수 있습니다.

따라서 보안 요구사항에 따라 다음과 같은 상태 관리가 필요할 수 있습니다.

| 상태 | 의미 |
|---|---|
| ACTIVE | 현재 사용 가능한 Refresh Token |
| USED | Rotation에 사용 완료한 토큰 |
| REVOKED | 강제로 폐기된 토큰 |
| EXPIRED | 유효기간이 종료된 토큰 |

이러한 상태를 활용하려면 RefreshEntity 구조를 확장해야 합니다.

기본 구현처럼 기존 토큰을 삭제하는 방식은 **이전 토큰의 재사용을 차단하는 데는 활용할 수 있지만, 토큰 사용 이력을 기반으로 한 정교한 재사용 탐지는 별도로 구현해야 합니다.**

#### 11. Token Family를 관리한다

Refresh Token Rotation에서는 새로운 Refresh Token이 연속해서 발급됩니다.

```text
Refresh Token A
       |
       v
Refresh Token B
       |
       v
Refresh Token C
       |
       v
Refresh Token D
```

이러한 토큰들을 하나의 계열로 관리할 수 있습니다.

이를 Token Family라고 합니다.

예를 들어 다음과 같은 값을 사용할 수 있습니다.

```text
tokenFamilyId = family-001
```

각 토큰은 동일한 Family에 속합니다.

```text
Token A → family-001

Token B → family-001

Token C → family-001
```

만약 이미 사용한 Refresh Token A가 다시 전달되었다면 해당 계열의 활성 토큰을 폐기하는 정책을 고려할 수 있습니다.

이는 공격자가 최신 Refresh Token을 확보했을 가능성까지 고려하기 위한 방법입니다.

다만 현재 구현에서는 Token Family를 저장하지 않습니다.

따라서 이러한 기능을 구현하려면 Entity와 Repository를 확장해야 합니다.

#### 12. Refresh Token 재발급 시 사용자 상태를 확인한다

현재 구현에서는 Refresh Token에 포함된 사용자 권한을 그대로 이용하여 새로운 Access Token을 생성합니다.

```java
String role =
        claims.get("role", String.class);
```

하지만 사용자 권한은 변경될 수 있습니다.

예를 들어 다음 상황을 생각해 보겠습니다.

```text
10:00 Refresh Token 발급

10:30 관리자 권한 제거

11:00 Access Token 재발급 요청
```

Refresh Token에 이전 권한이 저장되어 있다면 새로운 Access Token에도 과거 권한이 포함될 수 있습니다.

따라서 실무에서는 Refresh Token에 사용자 식별 정보만 포함하고, 재발급 시 현재 사용자 상태와 권한을 조회하는 방법을 고려할 수 있습니다.

이렇게 하면 계정 정지나 권한 변경을 보다 정확하게 반영할 수 있습니다.

#### 13. Refresh Token 저장소 장애를 고려한다

서버가 Refresh Token을 DB에서 관리한다면 DB의 가용성이 인증 시스템에 영향을 줍니다.

예를 들어 DB 장애로 Refresh Token의 존재 여부를 확인할 수 없다면 어떻게 해야 할까요?

```text
/reissue 요청
       |
       v
Refresh Token JWT 검증 성공
       |
       v
DB 조회 실패
```

이때 DB 조회에 실패했다는 이유로 Refresh Token을 허용해서는 안 됩니다.

서버가 토큰 상태를 확인할 수 없는 상황이기 때문입니다.

따라서 저장소 장애가 발생하면 토큰 재발급을 거부하는 방향으로 설계하는 것이 적절합니다.

다만 정상 사용자의 불편을 줄이기 위해 DB의 가용성과 장애 복구 정책을 함께 고려해야 합니다.

#### 14. 쿠키 기반 Refresh Token 재발급에서는 CSRF를 고려한다

Refresh Token을 HttpOnly 쿠키에 저장하면 JavaScript가 쿠키 값을 직접 읽지 못합니다.

하지만 브라우저는 쿠키 정책에 따라 해당 쿠키를 자동으로 전송할 수 있습니다.

따라서 `/reissue` API는 CSRF 공격 가능성을 고려해야 합니다.

특히 토큰 재발급 과정에서는 기존 Refresh Token의 폐기와 새로운 Refresh Token의 발급이 발생합니다.

이는 인증 상태를 변경하는 작업입니다.

따라서 다음과 같은 보안 정책을 고려해야 합니다.

- CSRF Token 검증
- Origin 검증
- 적절한 SameSite 설정
- Secure 쿠키 적용
- 재발급 요청 횟수 제한

또한 `permitAll()`은 Spring Security의 인가 정책입니다.

해당 설정만으로 Refresh Token 검증이나 CSRF 방어가 완료되는 것은 아닙니다.

#### 15. 실제 토큰 사용 이력을 로그로 관리한다

Refresh Token을 서버에서 관리한다면 인증 관련 이벤트도 함께 기록할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Refresh Token 발급

Refresh Token 재발급 성공

Refresh Token 재발급 실패

Refresh Token 재사용 시도

Refresh Token 강제 폐기

Refresh Token 만료
```

이러한 정보를 기록하면 인증 장애와 보안 이벤트를 분석하는 데 도움이 됩니다.

다만 JWT 원문을 로그에 기록해서는 안 됩니다.

토큰 식별자나 해시 등을 이용하여 추적하는 것이 좋습니다.

---

### 테스트

#### 1. 로그인 성공 시 Refresh Token 저장 확인

먼저 로그인 API를 호출합니다.

```http
POST http://localhost:8080/login
Content-Type: application/x-www-form-urlencoded

username=admin&password=<PASSWORD>
```

로그인에 성공하면 다음과 같은 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
access: <ACCESS_TOKEN>
Set-Cookie: refresh=<REFRESH_TOKEN>; HttpOnly; Path=/
```

이후 DB에서 Refresh Token이 저장되었는지 확인합니다.

예를 들어 다음과 같은 SQL을 실행할 수 있습니다.

```sql
SELECT *
FROM refresh_entity;
```

정상적으로 저장되었다면 다음과 같은 데이터가 존재합니다.

| id | username | refresh | expiration |
|---|---|---|---|
| 1 | admin | eyJhbGciOi... | 만료 시각 |

여기서 중요한 것은 HTTP 응답에 포함된 Refresh Token과 DB에 저장된 Refresh Token이 일치하는지 확인하는 것입니다.

#### 2. 정상 Refresh Token으로 재발급

Refresh Token A를 이용해 Reissue API를 호출합니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<REFRESH_TOKEN_A>
```

서버는 다음 과정을 수행합니다.

```text
Refresh Token A 검증
       |
       v
DB에서 Token A 조회
       |
       v
Token A 존재
       |
       v
새 Token B 생성
       |
       v
DB에서 Token A 삭제
       |
       v
DB에 Token B 저장
```

정상적으로 처리되면 다음과 같은 응답을 반환합니다.

```http
HTTP/1.1 200 OK
access: <NEW_ACCESS_TOKEN>
Set-Cookie: refresh=<REFRESH_TOKEN_B>; HttpOnly; Path=/
```

이후 DB를 확인하면 기존 Token A가 삭제되고 Token B가 저장되어 있어야 합니다.

#### 3. DB에서 Refresh Token을 삭제한 뒤 재발급 시도

이번 구현의 핵심 검증입니다.

DB에 저장된 Refresh Token을 삭제하겠습니다.

```sql
DELETE FROM refresh_entity
WHERE refresh = '<REFRESH_TOKEN_A>';
```

이후 기존 Refresh Token A를 이용해 Reissue API를 호출합니다.

```http
POST http://localhost:8080/reissue
Cookie: refresh=<REFRESH_TOKEN_A>
```

Refresh Token A는 JWT 서명과 만료 시간 검증에 성공할 수도 있습니다.

하지만 DB에는 해당 토큰이 존재하지 않습니다.

따라서 다음 응답을 반환합니다.

```http
HTTP/1.1 401 Unauthorized

invalid refresh token
```

이 테스트는 서버 측 저장소를 통해 Refresh Token의 사용을 제어할 수 있다는 사실을 확인하는 중요한 과정입니다.

#### 4. 전체 테스트 시나리오

| 번호 | 테스트 상황 | 기대 결과 |
|---|---|---|
| 1 | 정상 로그인 | Refresh Token DB 저장 |
| 2 | 로그인 응답의 Refresh Token | DB 저장 값과 일치 |
| 3 | 정상 Refresh Token 재발급 | HTTP 200 |
| 4 | DB에 없는 Refresh Token | HTTP 401 |
| 5 | 만료된 Refresh Token | HTTP 401 |
| 6 | 서명이 잘못된 Refresh Token | HTTP 401 |
| 7 | Access Token을 Refresh Token으로 전달 | HTTP 401 |
| 8 | Rotation 이후 기존 Refresh Token 조회 | DB에 없음 |
| 9 | Rotation 이후 새 Refresh Token 조회 | DB에 존재 |
| 10 | 기존 Refresh Token 재사용 | HTTP 401 |
| 11 | 동일 Refresh Token 동시 재발급 | 원자적 제어 구현 시 하나만 성공 |
| 12 | 신규 Refresh Token 저장 실패 | 트랜잭션 적용 시 기존 상태 복구 |
| 13 | 만료 데이터 정리 | 만료된 레코드 삭제 |
| 14 | DB 장애 | 안전하게 재발급 실패 처리 |
| 15 | 로그아웃 후 Refresh Token 사용 | 서버 측 폐기 적용 시 거부 |

단, 11번과 12번은 앞서 구현한 기본 Controller 코드만으로 보장되는 결과가 아닙니다.

트랜잭션과 동시성 제어를 추가해야 검증할 수 있습니다.

---

### 정리

Spring Security에서 JWT 기반 인증 시스템을 구현하면 사용자가 로그인할 때 Access Token과 Refresh Token을 발급할 수 있습니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 새로운 Access Token을 발급받기 위해 사용합니다.

앞서 Refresh Token Rotation을 구현하면서 기존 Refresh Token을 새로운 Refresh Token으로 교체하도록 변경했습니다.

하지만 기존 구조에서는 JWT의 서명과 만료 시간만 확인했기 때문에 이전 Refresh Token의 사용을 서버에서 제어하기 어려웠습니다.

이를 개선하기 위해 이번에는 Refresh Token을 서버 측 DB에 저장하도록 변경했습니다.

먼저 RefreshEntity를 생성했습니다.

```java
@Entity
@Getter
@Setter
public class RefreshEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String username;

    private String refresh;

    private String expiration;
}
```

이후 RefreshRepository를 생성했습니다.

```java
public interface RefreshRepository
        extends JpaRepository<RefreshEntity, Long> {

    Boolean existsByRefresh(String refresh);

    @Transactional
    void deleteByRefresh(String refresh);
}
```

`existsByRefresh()`는 Refresh Token이 DB에 존재하는지 확인합니다.

`deleteByRefresh()`는 특정 Refresh Token을 삭제합니다.

로그인 성공 시에는 다음 메서드를 이용해 Refresh Token을 DB에 저장하도록 구성했습니다.

```java
refreshRepository.save(refreshEntity);
```

ReissueController에서는 Refresh Token을 검증한 뒤 DB에 존재하는지 확인하도록 변경했습니다.

```java
Boolean isExist =
        refreshRepository.existsByRefresh(refresh);

if (!isExist) {

    return ResponseEntity
            .status(HttpStatus.UNAUTHORIZED)
            .body("invalid refresh token");
}
```

이렇게 하면 JWT의 서명과 만료 시간이 정상이더라도 DB에 저장되어 있지 않은 Refresh Token은 사용할 수 없습니다.

그리고 Rotation이 이루어질 때 다음 작업을 수행하도록 변경했습니다.

```java
refreshRepository.deleteByRefresh(refresh);

addRefreshEntity(
        username,
        newRefresh,
        86_400_000L
);
```

기존 Refresh Token은 삭제하고 새로운 Refresh Token을 저장하는 것입니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["Access Token 발급"]

    A --> C["Refresh Token A 발급"]

    C --> D["DB에 Token A 저장"]

    D --> E["클라이언트에 Token A 전달"]

    E --> F["POST /reissue"]

    F --> G["JWT 서명 및 만료 검증"]

    G --> H["DB에서 Token A 조회"]

    H --> I{"Token A 존재?"}

    I -->|No| J["재발급 거부"]

    I -->|Yes| K["새 Access Token 생성"]

    K --> L["Refresh Token B 생성"]

    L --> M["DB에서 Token A 삭제"]

    M --> N["DB에 Token B 저장"]

    N --> O["새 토큰 응답"]
```

이번 구현을 통해 Refresh Token의 사용 여부를 서버 측에서 관리할 수 있는 기반을 마련했습니다.

하지만 실제 서비스에서 안전한 Rotation을 완성하기 위해서는 추가적인 개선이 필요합니다.

특히 다음 사항이 중요합니다.

**첫째, Refresh Token의 존재 여부 확인과 삭제·신규 저장을 원자적으로 처리해야 합니다.**

동일한 Refresh Token으로 동시에 여러 재발급 요청이 들어올 수 있기 때문입니다.

**둘째, Refresh Token의 고유성을 보장해야 합니다.**

이를 위해 JWT의 `jti` 클레임이나 고유 토큰 식별자를 사용할 수 있습니다.

**셋째, Refresh Token의 원문 저장을 최소화하고 안전한 저장 방식을 고려해야 합니다.**

실제 운영 환경에서는 토큰 해시를 저장하는 방식이 유용할 수 있습니다.

**넷째, 만료된 Refresh Token을 정리해야 합니다.**

Redis에서는 TTL을 활용할 수 있고, RDB에서는 스케줄러나 배치 작업을 이용할 수 있습니다.

**다섯째, 토큰 재사용 탐지가 필요하다면 단순 삭제가 아닌 상태 관리도 고려해야 합니다.**

기존 토큰의 사용 이력을 관리하면 재사용 여부를 판단하고 관련 토큰을 폐기하는 정책을 구현할 수 있습니다.

결국 이번에 구현한 서버 측 Refresh Token 저장은 다음 기능을 위한 기반이 됩니다.

```text
Refresh Token 서버 측 저장
           |
           v
Refresh Token 존재 여부 검증
           |
           v
Rotation 시 이전 토큰 사용 제한
           |
           v
로그아웃 시 토큰 폐기
           |
           v
다중 기기 로그인 관리
           |
           v
토큰 재사용 탐지
           |
           v
서버 측 인증 상태 제어
```

이러한 구조를 활용하면 JWT 기반 인증의 장점을 유지하면서도 Refresh Token의 사용 상태를 서버에서 관리할 수 있습니다.

#### 한 줄 요약

**Refresh Token을 RDB 또는 Redis에 저장하고, 재발급 시 서버 측 존재 여부를 검증하며, Rotation 과정에서 기존 토큰을 폐기하고 새 토큰을 등록하면 서버가 Refresh Token의 사용을 제어할 수 있다. 다만 안전한 운영을 위해서는 트랜잭션·동시성 제어·만료 데이터 정리·재사용 탐지까지 함께 고려해야 한다.**
