---
layout: post
bigtitle: '스프링 JWT 심화'
subtitle: 스프링 JWT 심화 - 1. 실습 목표
date: '2026-12-08 00:00:03 +0900'
categories:
    - spring-jwt-advanced
comments: true


---

# 스프링 JWT 심화 - 1. 실습 목표
[https://youtu.be/SxfweG-F6JM?si=YU9aoNKy9FI5jZaX](https://youtu.be/SxfweG-F6JM?si=YU9aoNKy9FI5jZaX)

# 스프링 JWT 심화 - 1. 실습 목표
{:toc}

---

### Spring Security JWT 심화 - 단일 JWT의 한계와 Refresh Token 기반 인증 시스템 설계

Spring Security와 JWT를 활용하면 서버가 사용자별 HTTP 세션에 의존하지 않고도 인증 시스템을 구축할 수 있습니다.

사용자가 로그인에 성공하면 서버는 사용자 식별자와 권한 등의 정보를 포함하는 JWT를 발급합니다.

클라이언트는 발급받은 JWT를 저장하고, 인증이 필요한 API를 호출할 때 서버에 전달합니다.

서버는 JWT의 서명과 만료 시간을 검증한 뒤 사용자를 식별합니다.

이러한 구조는 구현이 비교적 단순하고 여러 서버에서 동일한 인증 체계를 사용할 수 있다는 장점이 있습니다.

하지만 실제 서비스를 운영하기 위해서는 단순히 JWT를 발급하고 검증하는 것보다 많은 문제를 고려해야 합니다.

대표적으로 다음과 같은 상황이 있습니다.

사용자가 정상적으로 로그인한 뒤 일정 시간이 지나 JWT가 만료되었습니다.

이때 사용자는 다시 로그인해야 할까요?

반대로 JWT의 만료 시간을 매우 길게 설정하면 어떻게 될까요?

사용자가 로그인 상태를 오래 유지할 수는 있지만, JWT가 유출되었을 때 공격자가 해당 토큰을 사용할 수 있는 기간도 길어집니다.

또한 사용자가 로그아웃하더라도 이미 발급한 JWT의 서명과 만료 시간이 여전히 유효하다면 서버는 해당 토큰을 정상적인 인증 정보로 받아들일 수 있습니다.

결국 단일 JWT만 사용하는 인증 시스템에서는 다음과 같은 문제가 발생합니다.

**토큰의 유효기간을 짧게 설정하면 사용자 편의성이 떨어지고, 길게 설정하면 토큰 유출에 따른 위험이 증가합니다.**

이 문제를 해결하기 위해 Access Token과 Refresh Token을 분리하고, 서버가 Refresh Token의 사용 여부를 제어할 수 있는 인증 구조를 고려할 수 있습니다.

이번에는 단일 JWT 인증의 한계를 분석하고, Refresh Token 발급과 재발급, Rotation, 로그아웃, 이상 로그인 감지까지 확장하기 위한 인증 시스템의 설계 목표를 살펴보겠습니다.

---

### 개념

#### 1. 단일 JWT 기반 인증이란?

단일 JWT 기반 인증은 로그인 성공 시 하나의 JWT를 발급하고, 해당 토큰을 이용하여 모든 인증 요청을 처리하는 방식입니다.

전체 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Spring Security
    participant J as JWTUtil
    participant A as API

    C->>S: 로그인 요청

    S->>S: 사용자 인증

    S->>J: JWT 생성 요청

    J-->>S: JWT 반환

    S-->>C: JWT 발급

    C->>S: JWT 포함 API 요청

    S->>J: JWT 검증

    J-->>S: 검증된 사용자 정보

    S->>A: 인증된 요청 전달

    A-->>C: API 응답
```

이 구조에서는 하나의 JWT가 두 가지 목적을 동시에 담당하게 됩니다.

첫 번째는 사용자의 신원을 증명하는 것입니다.

두 번째는 사용자가 로그인 상태를 유지하는 것입니다.

하지만 두 목적은 요구하는 토큰의 생명주기가 서로 다릅니다.

API를 호출할 때 사용하는 인증 정보는 짧은 기간만 유효하도록 제한하는 것이 보안 측면에서 유리합니다.

반면 사용자의 로그인 상태는 상대적으로 오래 유지해야 할 수 있습니다.

이러한 차이를 하나의 JWT로 해결하려고 하면 보안과 사용자 편의성 사이에서 충돌이 발생합니다.

#### 2. JWT의 구조

JWT는 일반적으로 다음 세 부분으로 구성됩니다.

```text
Header.Payload.Signature
```

예를 들어 다음과 같은 클레임이 포함될 수 있습니다.

```json
{
  "sub": "user-10001",
  "role": "ROLE_USER",
  "iat": 1735689600,
  "exp": 1735693200
}
```

각 클레임의 의미는 다음과 같습니다.

| 클레임 | 설명 |
|---|---|
| sub | 토큰의 주체인 사용자 식별자 |
| role | 사용자 권한을 나타내는 사용자 정의 클레임 |
| iat | 토큰 발급 시각 |
| exp | 토큰 만료 시각 |

서버는 JWT의 서명을 검증하여 토큰이 위조되거나 변조되지 않았는지 확인할 수 있습니다.

또한 `exp` 클레임을 확인하여 만료된 토큰을 거부할 수 있습니다.

하지만 서명과 만료 시간을 정상적으로 검증했다는 사실만으로 해당 토큰이 탈취되지 않았다고 보장할 수는 없습니다.

이 점이 JWT 인증 시스템에서 중요한 문제입니다.

#### 3. Stateless 인증의 특징

JWT를 이용하면 서버는 각 요청에 포함된 토큰을 독립적으로 검증할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Client
   |
   | JWT
   v
Server A
   |
   v
JWT 서명 및 만료 검증
```

```text
Client
   |
   | JWT
   v
Server B
   |
   v
JWT 서명 및 만료 검증
```

두 서버가 동일한 검증 정책과 필요한 키를 가지고 있다면 각각 JWT를 검증할 수 있습니다.

이러한 구조는 인증 상태를 사용자별 서버 세션에 저장하지 않아도 된다는 장점이 있습니다.

하지만 토큰의 유효성 판단을 서명과 만료 시간에만 의존한다면 문제가 발생합니다.

예를 들어 사용자가 로그아웃했거나 계정이 정지되더라도 JWT가 만료되기 전까지는 서명 검증에 성공할 수 있습니다.

즉, **Stateless JWT 인증은 상태 저장에 대한 의존도를 줄이는 대신 발급한 토큰을 즉시 제어하기 어렵다는 특성을 가집니다.**

이를 해결하기 위해 필요한 범위에서 서버 측 상태 관리를 다시 도입할 수 있습니다.

---

### 왜 사용하는가?

#### 1. 단일 JWT의 보안과 편의성 문제

JWT의 만료 시간을 30분으로 설정했다고 가정하겠습니다.

```text
JWT 유효기간: 30분
```

사용자가 로그인한 뒤 30분이 지나면 토큰이 만료됩니다.

이후 API 요청은 인증에 실패할 수 있습니다.

사용자가 서비스를 계속 이용하려면 다시 로그인하거나 새로운 JWT를 발급받아야 합니다.

반면 JWT의 만료 시간을 30일로 설정하면 어떻게 될까요?

```text
JWT 유효기간: 30일
```

사용자는 오랜 기간 로그인 상태를 유지할 수 있습니다.

하지만 토큰이 유출되었을 때 공격자가 사용할 수 있는 기간 역시 길어집니다.

| 구분 | 짧은 만료 시간 | 긴 만료 시간 |
|---|---|---|
| 사용자 편의성 | 낮아질 수 있음 | 높음 |
| 재인증 빈도 | 높음 | 낮음 |
| 탈취 토큰의 잠재적 사용 기간 | 짧음 | 김 |
| 로그아웃 후 남는 위험 기간 | 상대적으로 짧음 | 상대적으로 김 |
| 운영 복잡도 | 재인증 처리 필요 | 장기 토큰 관리 필요 |

두 방식 모두 장단점이 존재합니다.

따라서 인증을 증명하는 토큰과 로그인 상태를 연장하는 토큰을 분리하는 구조가 필요할 수 있습니다.

#### 2. 토큰이 유출되는 상황

JWT는 인증에 사용되는 민감한 정보입니다.

공격자가 정상적인 JWT를 확보하면 해당 토큰의 권한 범위에서 요청을 시도할 수 있습니다.

토큰 유출은 다양한 경로에서 발생할 수 있습니다.

대표적으로 브라우저의 XSS 취약점, 안전하지 않은 저장소, 로그 기록, 악성 확장 프로그램, 클라이언트 기기 탈취 등이 있습니다.

TLS가 정상적으로 적용된 환경에서는 일반적인 네트워크 구간에서 요청을 가로채기 어렵지만, TLS가 토큰의 모든 유출 가능성을 제거하는 것은 아닙니다.

따라서 JWT 인증 시스템에서는 다음 질문이 중요합니다.

**토큰이 유출되었을 때 공격자가 사용할 수 있는 시간을 얼마나 제한할 수 있는가?**

이것이 Access Token과 Refresh Token을 분리하는 중요한 이유입니다.

#### 3. 서버 측에서 토큰 사용을 제어하기 위해

일반적인 JWT는 발급 이후 서버가 별도의 상태를 저장하지 않아도 검증할 수 있습니다.

하지만 다음과 같은 요구사항이 있다면 서버 측 상태 관리가 필요할 수 있습니다.

| 상황 | 필요한 기능 |
|---|---|
| 사용자가 로그아웃 | Refresh Token 폐기 |
| 계정 탈퇴 | 기존 인증 상태 종료 |
| 계정 정지 | 사용자의 인증 요청 제한 |
| 토큰 탈취 의심 | Refresh Token 재사용 감지 |
| 비밀번호 변경 | 기존 로그인 세션 무효화 |
| 새로운 기기 로그인 | 로그인 환경 기록 및 알림 |

이러한 요구사항은 단순한 JWT 서명 검증만으로 해결하기 어렵습니다.

따라서 서버가 토큰 상태를 관리할 수 있는 구조를 도입해야 합니다.

---

### 주요 특징

#### 1. Access Token과 Refresh Token 분리

단일 JWT의 한계를 해결하기 위한 대표적인 방법은 Access Token과 Refresh Token을 분리하는 것입니다.

두 토큰은 서로 다른 목적을 가집니다.

**Access Token은 API 요청을 인증하기 위한 토큰입니다.**

반면 **Refresh Token은 새로운 Access Token을 발급받기 위해 사용하는 토큰입니다.**

| 구분 | Access Token | Refresh Token |
|---|---|---|
| 주요 목적 | API 인증 | Access Token 재발급 |
| 사용 빈도 | API 요청마다 사용 가능 | 토큰 갱신 시 사용 |
| 일반적인 유효기간 | 상대적으로 짧음 | 상대적으로 김 |
| 전달 대상 | Resource Server | 토큰 재발급 엔드포인트 |
| 서버 측 관리 | 서명 검증 중심으로 구성 가능 | 상태 관리 및 폐기 정책 권장 |
| 탈취 시 위험 | API 접근 가능 | 새로운 Access Token 발급 가능 |

예를 들어 서비스에서 다음과 같은 정책을 사용할 수 있습니다.

```text
Access Token
만료 시간: 15분

Refresh Token
만료 시간: 14일
```

위 시간은 동작 원리를 설명하기 위한 예시입니다.

실제 서비스에서는 보안 수준과 사용자 경험, 재인증 정책을 고려하여 결정해야 합니다.

#### 2. Access Token은 왜 짧게 설정하는가?

Access Token은 인증이 필요한 API 요청에 사용됩니다.

예를 들어 다음과 같습니다.

```http
GET /api/users/me HTTP/1.1
Host: api.example.com
Authorization: Bearer <ACCESS_TOKEN>
```

사용자가 여러 API를 호출한다면 Access Token도 반복적으로 사용됩니다.

따라서 Access Token의 유효기간을 짧게 설정하면 토큰 유출 시 발생할 수 있는 피해 기간을 제한할 수 있습니다.

다만 유효기간을 짧게 설정하는 것만으로 토큰 탈취를 방지하는 것은 아닙니다.

이미 유출된 토큰은 만료되기 전까지 악용될 수 있기 때문입니다.

따라서 토큰 저장 방식, 전송 보안, 권한 검증도 함께 고려해야 합니다.

#### 3. Refresh Token은 왜 상대적으로 오래 유지하는가?

Refresh Token은 사용자가 매번 로그인하지 않고도 새로운 Access Token을 발급받을 수 있도록 하기 위한 인증 정보입니다.

전체 구조는 다음과 같습니다.

```text
로그인 성공
     |
     v
Access Token 발급
     |
     v
Refresh Token 발급
     |
     v
API 사용
     |
     v
Access Token 만료
     |
     v
Refresh Token으로 재발급 요청
     |
     v
새 Access Token 발급
     |
     v
API 사용 계속
```

이렇게 하면 Access Token의 유효기간을 짧게 유지하면서도 로그인 상태를 연장할 수 있습니다.

하지만 Refresh Token은 새로운 Access Token을 발급받을 수 있는 권한을 가지고 있으므로 보호가 중요합니다.

Refresh Token이 유출되면 공격자가 새로운 Access Token을 발급받으려고 시도할 수 있습니다.

따라서 Refresh Token은 단순히 유효기간이 긴 JWT가 아니라 **특별한 보안 정책이 필요한 인증 자격 증명**으로 관리해야 합니다.

---

### 예제

#### 1. 단일 JWT와 다중 토큰 구조 비교

먼저 단일 JWT 방식입니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["JWT 발급"]

    B --> C["API 요청"]

    C --> D{"JWT 만료 여부"}

    D -->|정상| E["API 처리"]

    D -->|만료| F["재로그인 필요"]
```

단일 JWT 방식에서는 토큰이 만료되면 새로운 인증이 필요합니다.

별도의 인증 갱신 기능을 구현하지 않았다면 사용자가 직접 다시 로그인해야 합니다.

반면 Access Token과 Refresh Token을 분리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["Access Token 발급"]

    A --> C["Refresh Token 발급"]

    B --> D["보호된 API 요청"]

    D --> E{"Access Token 유효?"}

    E -->|정상| F["API 처리"]

    E -->|만료| G["인증 실패 응답"]

    G --> H["Refresh Token으로 갱신 요청"]

    C --> H

    H --> I{"Refresh Token 유효?"}

    I -->|정상| J["새 Access Token 발급"]

    J --> D

    I -->|만료 또는 폐기| K["재로그인 필요"]
```

이 구조에서는 Access Token이 만료되더라도 Refresh Token이 유효하다면 새로운 Access Token을 발급받을 수 있습니다.

#### 2. Access Token 만료 시 응답 설계

Access Token이 만료되었다면 서버는 클라이언트에 인증 실패를 알려야 합니다.

예를 들어 다음 요청이 들어왔다고 가정하겠습니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <EXPIRED_ACCESS_TOKEN>
```

서버가 JWT의 만료 시간을 확인한 결과 이미 만료되었다면 401 응답을 반환할 수 있습니다.

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
Cache-Control: no-store
```

응답 본문은 다음과 같이 구성할 수 있습니다.

```json
{
  "code": "ACCESS_TOKEN_EXPIRED",
  "message": "인증 토큰이 만료되었습니다."
}
```

여기서 `ACCESS_TOKEN_EXPIRED`는 애플리케이션에서 정의한 예시 오류 코드입니다.

클라이언트는 해당 응답을 확인한 뒤 토큰 갱신을 시도할 수 있습니다.

다만 다음 상황을 구분하는 것이 중요합니다.

| 상황 | 처리 |
|---|---|
| Access Token 만료 | Refresh Token으로 갱신 시도 |
| Access Token 서명 오류 | 인증 실패 처리 |
| Refresh Token 만료 | 재로그인 요구 |
| Refresh Token 폐기 | 재로그인 요구 |
| Refresh Token 재사용 감지 | 관련 인증 상태 폐기 및 보안 처리 |
| 권한 부족 | 403 응답 등 인가 실패 처리 |

모든 401 응답에서 무조건 토큰 갱신을 시도하면 불필요한 요청이 발생하거나 무한 재시도 문제가 발생할 수 있습니다.

따라서 토큰 갱신을 시도할 조건을 명확하게 정의해야 합니다.

#### 3. Refresh Token 재발급 API

Access Token을 갱신하기 위한 API를 다음과 같이 설계할 수 있습니다.

```http
POST /api/auth/refresh HTTP/1.1
Content-Type: application/json
Cookie: refreshToken=<REFRESH_TOKEN>
```

이 예제는 Refresh Token을 쿠키로 전달하는 구조입니다.

서버에서는 다음 과정을 수행합니다.

```text
Refresh Token 수신
        |
        v
토큰 존재 여부 확인
        |
        v
서명 또는 토큰 형식 검증
        |
        v
만료 시간 확인
        |
        v
서버 측 저장 상태 확인
        |
        v
사용 가능한 토큰인지 확인
        |
        v
새 Access Token 발급
```

성공 응답은 다음과 같이 설계할 수 있습니다.

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: no-store
```

```json
{
  "accessToken": "<NEW_ACCESS_TOKEN>",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

`expiresIn` 값은 Access Token의 유효기간을 초 단위로 나타내는 예시입니다.

이 구조에서는 클라이언트가 새로운 Access Token으로 기존 토큰을 교체합니다.

다만 실제 구현에서는 Refresh Token Rotation 여부에 따라 새로운 Refresh Token도 함께 발급해야 할 수 있습니다.

또한 쿠키 기반 Refresh Token 재발급 API는 브라우저에서 자동으로 쿠키가 전송될 수 있으므로 CSRF 방어와 Origin 정책을 함께 고려해야 합니다.

---

### Refresh Token Rotation

#### 1. Refresh Token Rotation이란?

Refresh Token Rotation은 Refresh Token을 사용할 때마다 새로운 Refresh Token으로 교체하는 방식입니다.

일반적인 Refresh Token 재발급 방식에서는 동일한 Refresh Token을 여러 번 사용할 수 있습니다.

```text
Refresh Token A
      |
      +-- Access Token 1 발급
      |
      +-- Access Token 2 발급
      |
      +-- Access Token 3 발급
```

이러한 방식에서는 Refresh Token A가 탈취되면 공격자가 해당 토큰을 계속 사용할 가능성이 있습니다.

Rotation 방식에서는 한 번 사용한 Refresh Token을 다시 사용할 수 없도록 처리합니다.

```mermaid
flowchart TD
    A["Refresh Token A"] --> B["Access Token 재발급 요청"]

    B --> C["Refresh Token A 검증"]

    C --> D["새 Access Token 발급"]

    D --> E["Refresh Token B 발급"]

    E --> F["Refresh Token A 사용 종료"]

    F --> G["다음 갱신에는 Refresh Token B 사용"]
```

이렇게 하면 기존 Refresh Token의 재사용을 제한할 수 있습니다.

#### 2. Refresh Token 탈취 시나리오

사용자에게 Refresh Token A가 발급되었다고 가정하겠습니다.

```text
정상 사용자
    |
    v
Refresh Token A 보유
```

그런데 공격자가 해당 토큰을 탈취했습니다.

```text
공격자
   |
   v
Refresh Token A 탈취
```

정상 사용자가 먼저 Refresh Token A를 사용하면 서버는 다음과 같이 처리합니다.

```text
Refresh Token A
       |
       v
Refresh Token B 발급
       |
       v
Refresh Token A 무효화
```

이후 공격자가 Refresh Token A를 다시 사용하면 서버는 이미 사용된 토큰이라는 사실을 확인할 수 있습니다.

이것이 Refresh Token 재사용 탐지의 기본 원리입니다.

다만 이러한 탐지가 가능하려면 서버가 Refresh Token의 사용 상태와 관계를 관리해야 합니다.

단순히 JWT의 서명과 만료 시간만 확인하는 구조로는 이전 토큰의 재사용 여부를 판단하기 어렵습니다.

#### 3. Rotation의 핵심은 원자적 상태 변경이다

Refresh Token Rotation을 구현할 때는 동시성 문제가 중요합니다.

예를 들어 정상 사용자가 거의 동시에 두 개의 API 요청을 보냈다고 가정하겠습니다.

두 요청 모두 Access Token 만료를 확인하고 Refresh Token A를 이용해 갱신을 시도합니다.

```text
요청 1
Refresh Token A 사용
```

```text
요청 2
Refresh Token A 사용
```

두 요청이 동시에 처리된다면 경쟁 상태가 발생할 수 있습니다.

따라서 Refresh Token A를 사용 가능한 상태에서 사용 완료 상태로 변경하고, 새로운 Refresh Token B를 발급하는 과정은 원자적으로 처리해야 합니다.

예를 들어 데이터베이스에서는 조건부 UPDATE와 트랜잭션을 활용할 수 있습니다.

Redis를 사용한다면 단일 원자적 연산이나 Lua 스크립트 등을 고려할 수 있습니다.

또한 정상적인 동시 요청과 실제 탈취 토큰의 재사용을 구분하기 위한 정책도 필요합니다.

**Rotation은 단순히 Refresh Token을 매번 새로 생성하는 기능이 아니라, 기존 토큰의 사용을 정확하게 종료하고 재사용을 탐지하는 기능까지 포함해야 합니다.**

---

### 서버 측 인증 제어권 확보

#### 1. JWT에서 서버의 제어권이 제한되는 이유

일반적인 Stateless JWT 인증에서는 서버가 발급한 JWT의 상태를 저장하지 않을 수 있습니다.

JWT가 정상적으로 서명되어 있고 만료되지 않았다면 서버는 해당 토큰을 유효한 것으로 판단할 수 있습니다.

그런데 다음과 같은 상황이 발생했다고 가정하겠습니다.

사용자가 로그인한 뒤 JWT를 발급받았습니다.

이후 관리자가 해당 사용자의 계정을 정지했습니다.

하지만 JWT에는 계정 정지 이전에 발급된 정보가 남아 있습니다.

```text
JWT 발급
    |
    v
사용자 인증 성공
    |
    v
관리자가 계정 정지
    |
    v
기존 JWT는 아직 만료되지 않음
```

서버가 계정 상태를 추가로 확인하지 않는다면 기존 JWT를 통한 API 접근이 계속 허용될 수 있습니다.

즉, JWT가 유효하다는 사실과 현재 서비스 이용이 허용된다는 사실은 다를 수 있습니다.

#### 2. 서버에서 관리할 수 있는 정보

서버 측 인증 제어권을 확보하기 위해 Refresh Token의 상태를 저장할 수 있습니다.

예를 들어 다음과 같은 데이터 모델을 고려할 수 있습니다.

| 필드 | 역할 |
|---|---|
| tokenId | Refresh Token 식별자 |
| userId | 자체 사용자 식별자 |
| tokenFamilyId | Rotation으로 연결된 토큰 그룹 |
| tokenHash | Refresh Token 검증을 위한 해시 값 |
| status | ACTIVE, USED, REVOKED 등 |
| expiresAt | 만료 시각 |
| createdAt | 발급 시각 |
| consumedAt | 사용 완료 시각 |
| deviceId | 기기 또는 로그인 환경 식별자 |
| lastUsedAt | 마지막 사용 시각 |

위 구조는 서버 측 Refresh Token 관리를 위한 설계 예시입니다.

실제 서비스에서는 저장소와 토큰 형식에 따라 필요한 필드를 조정해야 합니다.

특히 Refresh Token의 원문을 DB에 저장하는 방식보다는 적절한 해시를 저장하여 원문 노출 위험을 줄이는 방식을 고려할 수 있습니다.

#### 3. Redis와 RDB 중 어떤 저장소를 사용할 것인가?

Refresh Token 상태는 Redis나 관계형 데이터베이스에 저장할 수 있습니다.

| 기준 | Redis | RDB |
|---|---|---|
| 조회 성능 | 메모리 기반의 빠른 조회 | 인덱스와 DB 성능에 따라 결정 |
| 만료 관리 | TTL 활용 가능 | 배치 또는 만료 조건 처리 |
| 트랜잭션 | 원자적 명령 및 Lua 등 활용 | 트랜잭션과 조건부 UPDATE 활용 |
| 운영 특성 | 메모리·영속성·장애 복구 정책 필요 | 데이터 정합성과 저장 비용 고려 |
| Rotation 구현 | 원자적 상태 전환 설계 필요 | 동시성 제어와 트랜잭션 설계 필요 |

어떤 저장소를 선택하더라도 중요한 것은 같습니다.

**동일한 Refresh Token을 동시에 사용하는 요청에서 토큰 상태가 일관되게 변경되어야 합니다.**

또한 Refresh Token의 만료뿐 아니라 명시적인 폐기와 재사용 탐지까지 처리할 수 있어야 합니다.

---

### 로그아웃 구현

#### 1. JWT 인증에서 로그아웃이 어려운 이유

서버 세션 기반 인증에서는 세션을 무효화하여 로그인 상태를 종료할 수 있습니다.

하지만 Stateless JWT 기반 인증에서는 이미 발급한 JWT가 서버에 저장되어 있지 않을 수 있습니다.

따라서 클라이언트에서 JWT를 삭제하더라도 서버는 해당 JWT가 삭제되었다는 사실을 자동으로 알 수 없습니다.

```text
로그아웃 요청
      |
      v
클라이언트 JWT 삭제
      |
      v
기존 JWT의 서명은 여전히 정상
      |
      v
JWT 만료 전까지 검증 성공 가능
```

여기서 중요한 점은 클라이언트가 JWT를 삭제하는 것과 서버가 JWT를 무효화하는 것은 다른 작업이라는 것입니다.

#### 2. Refresh Token을 이용한 로그아웃

Refresh Token을 서버에서 관리한다면 로그아웃 시 해당 토큰을 폐기할 수 있습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Auth Server
    participant D as Refresh Token Store

    C->>S: 로그아웃 요청

    S->>D: Refresh Token 조회

    D-->>S: 토큰 상태 반환

    S->>D: Refresh Token 폐기

    D-->>S: 폐기 완료

    S-->>C: 인증 쿠키 삭제 및 로그아웃 응답
```

이렇게 하면 해당 Refresh Token을 이용하여 새로운 Access Token을 발급받을 수 없도록 제한할 수 있습니다.

다만 이미 발급한 Access Token은 만료 전까지 사용 가능할 수 있습니다.

따라서 즉시 무효화가 필요하다면 추가적인 정책이 필요합니다.

대표적으로 Access Token 차단 목록, 사용자별 토큰 버전 관리, 민감 API에서의 최신 인증 상태 확인 등을 고려할 수 있습니다.

---

### 새로운 환경에서의 로그인 알림

#### 1. 로그인 알림이 필요한 이유

사용자가 새로운 환경에서 로그인했다면 보안 알림을 제공할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
기존 로그인 환경
서울 / Chrome / Windows
```

```text
새로운 로그인 환경
다른 지역 / Safari / macOS
```

서버는 로그인 환경이 이전과 다르다는 사실을 감지하고 사용자에게 이메일 등의 알림을 보낼 수 있습니다.

이러한 알림은 계정 탈취가 의심되는 상황을 빠르게 인지하도록 돕는 보조적인 보안 기능입니다.

#### 2. 어떤 정보를 활용할 수 있는가?

로그인 환경을 판단할 때 다음 정보를 활용할 수 있습니다.

| 정보 | 활용 목적 |
|---|---|
| 로그인 시각 | 평소와 다른 시간대의 로그인 감지 |
| IP 주소 | 네트워크 환경 변화 감지 |
| IP 기반 대략적 지역 | 지역 변화 감지 |
| User-Agent | 브라우저 및 OS 정보 확인 |
| 기기 식별 정보 | 새로운 기기 여부 판단 |
| 로그인 성공 이력 | 기존 사용 패턴 비교 |
| Refresh Token 기록 | 활성 로그인 세션 추적 |

다만 IP 주소나 User-Agent만으로 특정 기기를 정확하게 식별할 수는 없습니다.

VPN, 모바일 네트워크, 브라우저 업데이트 등으로 정보가 변경될 수 있기 때문입니다.

따라서 하나의 정보만 이용해 비정상 로그인을 단정하기보다는 여러 요소를 종합하여 판단하는 것이 적절합니다.

#### 3. 로그인 알림과 인증 차단은 구분한다

새로운 로그인 환경이 감지되었다고 해서 반드시 계정이 탈취된 것은 아닙니다.

따라서 보안 수준에 따라 다음과 같은 정책을 적용할 수 있습니다.

```text
새로운 로그인 환경 감지
           |
           v
위험 수준 판단
           |
           +-- 낮음: 로그인 알림
           |
           +-- 중간: 추가 확인 요청
           |
           +-- 높음: 추가 인증 또는 로그인 제한
```

이러한 구조는 사용자 편의성과 보안 수준을 함께 고려할 수 있다는 장점이 있습니다.

---

### OAuth 2.1과 PKCE

#### 1. OAuth 2.1을 함께 고려하는 이유

JWT 인증 시스템을 발전시킬 때는 토큰 발급과 갱신뿐 아니라 외부 인증 프로토콜의 보안 요구사항도 함께 이해하는 것이 좋습니다.

OAuth 2.1은 기존 OAuth 2.0을 기반으로 현대적인 보안 요구사항을 통합하는 방향으로 발전하고 있는 표준화 작업입니다.

중요한 점은 **2026년 12월 기준 OAuth 2.1은 아직 최종 RFC가 아닌 Internet-Draft 상태**라는 것입니다.

따라서 현재의 보안 요구사항을 검토할 때는 OAuth 2.1 초안과 함께 RFC 9700 등의 확정된 보안 권고사항을 확인해야 합니다.

#### 2. PKCE란?

PKCE는 Proof Key for Code Exchange의 약자입니다.

OAuth2 Authorization Code가 탈취되었을 때 공격자가 해당 코드만으로 토큰을 발급받기 어렵도록 설계된 보안 확장입니다.

PKCE에서는 두 가지 값이 사용됩니다.

```text
code_verifier

code_challenge
```

클라이언트는 먼저 임의의 `code_verifier`를 생성합니다.

이후 해당 값에서 `code_challenge`를 계산합니다.

Authorization 요청에서는 `code_challenge`를 전달합니다.

토큰 발급 요청에서는 `code_verifier`를 전달합니다.

인증 서버는 두 값의 관계를 검증합니다.

```mermaid
sequenceDiagram
    participant C as OAuth2 Client
    participant A as Authorization Server

    C->>C: code_verifier 생성

    C->>C: code_challenge 계산

    C->>A: Authorization 요청 + code_challenge

    A-->>C: Authorization Code 발급

    C->>A: Token 요청 + code + code_verifier

    A->>A: PKCE 검증

    A-->>C: Access Token 발급
```

이 방식은 Authorization Code 탈취 공격에 대한 대응 수단입니다.

다만 PKCE는 자체 JWT의 만료나 Refresh Token Rotation을 처리하는 기술이 아닙니다.

따라서 다음을 구분해야 합니다.

| 기술 | 해결하려는 문제 |
|---|---|
| PKCE | Authorization Code 탈취 공격 |
| 짧은 Access Token 만료 시간 | 유출된 Access Token의 사용 가능 기간 제한 |
| Refresh Token | 로그인 상태 연장 |
| Refresh Token Rotation | Refresh Token 재사용 탐지 |
| 서버 측 토큰 상태 관리 | 강제 폐기 및 인증 제어 |
| 로그인 알림 | 의심스러운 인증 활동 감지 |

각 기술은 서로 다른 보안 문제를 해결합니다.

---

### 구조

#### 1. 발전된 JWT 인증 시스템

단일 JWT 인증에서 Access Token과 Refresh Token을 사용하는 구조로 발전시키면 다음과 같습니다.

```mermaid
flowchart TD
    A["사용자 로그인"] --> B["Spring Security 인증"]

    B --> C["Token Service"]

    C --> D["Access Token 발급"]

    C --> E["Refresh Token 발급"]

    E --> F["Refresh Token 저장소"]

    D --> G["클라이언트"]

    E --> G

    G --> H["보호된 API 요청"]

    H --> I["Access Token 검증"]

    I --> J{"토큰 유효?"}

    J -->|정상| K["API 처리"]

    J -->|만료| L["401 응답"]

    L --> M["Refresh Token 갱신 요청"]

    M --> N["서버 측 토큰 상태 검증"]

    F --> N

    N --> O{"갱신 가능?"}

    O -->|가능| P["새 Access Token 발급"]

    P --> Q["Refresh Token Rotation"]

    Q --> G

    O -->|불가능| R["재로그인 필요"]
```

이 구조에서는 Access Token과 Refresh Token의 역할이 명확하게 구분됩니다.

Access Token은 일반적인 API 요청에서 사용합니다.

Refresh Token은 Access Token을 갱신할 때 사용합니다.

Refresh Token 저장소는 서버가 토큰 상태를 관리하기 위한 역할을 담당합니다.

#### 2. 구성요소별 책임

| 구성요소 | 주요 책임 |
|---|---|
| AuthenticationFilter | 사용자 로그인 인증 |
| AuthenticationSuccessHandler | 로그인 성공 후 후속 처리 |
| TokenService | Access Token 및 Refresh Token 발급 |
| JWTUtil | JWT 생성과 서명 및 클레임 검증 |
| JWTFilter | API 요청의 Access Token 검증 |
| RefreshTokenService | Refresh Token 상태 관리 |
| RefreshTokenRepository | Refresh Token 저장 및 조회 |
| ReissueController | 토큰 재발급 요청 처리 |
| LogoutService | Refresh Token 폐기 및 인증 종료 |
| LoginHistoryService | 로그인 이력 관리 |
| SecurityNotificationService | 새로운 로그인 환경 알림 |

위 구성요소는 전체 설계를 이해하기 위한 예시입니다.

실제 프로젝트에서는 규모와 요구사항에 따라 클래스를 통합하거나 분리할 수 있습니다.

중요한 것은 JWT 발급과 검증, Refresh Token 관리, 로그인 이력 관리가 서로 다른 책임이라는 점입니다.

---

### 실무에서의 활용

#### 1. Refresh Token을 서버에서 관리한다고 해서 모든 요청에서 DB를 조회할 필요는 없다

Access Token과 Refresh Token을 분리하는 주요 목적 중 하나는 일반 API 인증의 효율성을 유지하는 것입니다.

일반적인 API 요청에서는 Access Token의 서명과 만료 시간을 검증하도록 구성할 수 있습니다.

반면 Refresh Token은 갱신 요청에서 서버 측 상태를 확인하도록 구성할 수 있습니다.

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
토큰 갱신 요청
    |
    v
Refresh Token 검증
    |
    v
서버 측 상태 조회
    |
    v
토큰 재발급
```

이렇게 하면 일반 API 요청마다 Refresh Token 저장소를 조회하지 않아도 됩니다.

단, 계정 정지나 권한 변경을 즉시 반영해야 하는 API라면 추가적인 상태 검증이 필요할 수 있습니다.

#### 2. Access Token과 Refresh Token의 서명만 검증해서는 안 된다

Refresh Token이 JWT 형식이라면 Access Token과 마찬가지로 서명과 만료 시간을 검증할 수 있습니다.

하지만 두 토큰을 같은 방식으로만 검증하면 문제가 발생할 수 있습니다.

예를 들어 Refresh Token을 일반 API 인증에 사용하는 상황을 방지해야 합니다.

이를 위해 다음과 같은 토큰 종류 정보를 포함할 수 있습니다.

```json
{
  "sub": "user-10001",
  "token_type": "refresh",
  "jti": "refresh-token-id"
}
```

일반 API에서는 `access` 유형의 토큰만 허용하고, Refresh Token 재발급 API에서는 `refresh` 유형의 토큰만 허용하도록 구성할 수 있습니다.

또한 토큰 종류뿐 아니라 발급자, 수신 대상, 서명 알고리즘 등도 검증해야 합니다.

#### 3. Refresh Token 갱신은 원자적으로 처리한다

Refresh Token Rotation에서 가장 중요한 문제 중 하나는 동시성입니다.

다음과 같은 상황을 생각해 보겠습니다.

```text
Refresh Token A

요청 1: A로 재발급 시도
요청 2: A로 재발급 시도
```

두 요청이 동시에 성공한다면 동일한 Refresh Token에서 여러 개의 유효한 Refresh Token이 발급될 수 있습니다.

이는 의도한 Rotation 정책을 깨뜨릴 수 있습니다.

따라서 토큰 사용 상태 변경과 새로운 토큰 발급을 일관된 작업으로 처리해야 합니다.

RDB에서는 조건부 UPDATE, 트랜잭션, 잠금 전략을 사용할 수 있습니다.

Redis에서는 원자적 명령이나 Lua 스크립트를 활용할 수 있습니다.

하지만 Redis나 DB를 사용했다는 사실 자체가 동시성 문제를 해결해 주지는 않습니다.

**동일한 Refresh Token의 사용 요청 중 어떤 요청이 성공하고, 나머지는 어떻게 처리할지 명확하게 정의해야 합니다.**

#### 4. Refresh Token 재사용 감지 시 토큰 그룹을 관리한다

Refresh Token A에서 B를 발급하고, B에서 C를 발급했다고 가정하겠습니다.

```text
Refresh Token A
       |
       v
Refresh Token B
       |
       v
Refresh Token C
```

이후 이미 사용한 Refresh Token A가 다시 전달되었습니다.

이 요청이 단순한 오류인지 토큰 탈취에 의한 재사용인지 즉시 확정할 수는 없습니다.

하지만 인증 시스템은 이를 위험 신호로 판단할 수 있습니다.

이때 단순히 Refresh Token A만 거부하는 것으로 끝내지 않고, 같은 토큰 계열에 속한 활성 Refresh Token을 폐기하는 정책을 고려할 수 있습니다.

이를 구현하기 위해 `tokenFamilyId`와 같은 식별자를 사용할 수 있습니다.

다만 정상적인 동시 재발급 요청 때문에 잘못된 재사용 탐지가 발생하지 않도록 설계해야 합니다.

#### 5. 만료 시간은 서비스 특성에 따라 다르게 설정한다

Access Token과 Refresh Token의 만료 시간을 모든 서비스에서 동일하게 설정할 필요는 없습니다.

예를 들어 일반적인 콘텐츠 조회 서비스와 금융 서비스는 보안 요구사항이 다릅니다.

| 서비스 특성 | 고려사항 |
|---|---|
| 일반 콘텐츠 서비스 | 사용자 편의성과 적절한 재인증 균형 |
| 관리자 시스템 | 짧은 인증 수명과 추가 인증 |
| 금융·결제 서비스 | 민감 작업 시 최신 인증 상태 검증 |
| 모바일 앱 | 장기 로그인 유지와 기기 보안 |
| B2B API | 클라이언트별 인증 정책 및 토큰 권한 |

따라서 Access Token과 Refresh Token의 만료 시간은 서비스의 위험 수준을 기준으로 결정하는 것이 좋습니다.

#### 6. Refresh Token을 발급할 때 로그인 환경을 함께 기록한다

Refresh Token을 저장할 때 사용자 식별자만 관리할 수도 있습니다.

하지만 여러 기기에서 동시에 로그인하는 서비스라면 로그인 환경을 구분하는 정보가 필요할 수 있습니다.

예를 들어 다음과 같습니다.

```text
사용자 A
    |
    +-- Windows / Chrome
    |
    +-- Android App
    |
    +-- iPhone App
```

각 로그인 환경마다 별도의 Refresh Token을 발급하고 관리할 수 있습니다.

이렇게 하면 특정 기기만 로그아웃하거나 특정 기기의 로그인 상태를 강제로 종료하는 기능을 구현하기 쉬워집니다.

다만 기기 식별 정보만으로 실제 기기 소유자를 확정해서는 안 됩니다.

#### 7. 로그아웃과 전체 로그아웃을 구분한다

일반 로그아웃은 현재 로그인 환경의 인증 상태만 종료하는 방식으로 구현할 수 있습니다.

반면 전체 로그아웃은 해당 사용자의 모든 로그인 환경을 종료하는 기능입니다.

```text
현재 기기 로그아웃
      |
      v
현재 Refresh Token 폐기
```

```text
모든 기기 로그아웃
      |
      v
사용자의 활성 Refresh Token 전체 폐기
```

이러한 기능을 구현하려면 사용자와 Refresh Token 사이의 관계를 서버에서 관리해야 합니다.

또한 모든 Refresh Token을 폐기하더라도 이미 발급한 Access Token은 만료 전까지 유효할 수 있으므로 별도의 정책이 필요합니다.

#### 8. 인증 실패 응답을 일관되게 설계한다

JWT 인증 실패는 여러 원인으로 발생합니다.

대표적으로 다음과 같습니다.

```text
Access Token 누락

Access Token 만료

Access Token 서명 오류

Refresh Token 만료

Refresh Token 폐기

Refresh Token 재사용 감지
```

각 상황을 클라이언트에서 적절하게 처리하려면 일관된 오류 응답이 필요합니다.

예를 들어 다음과 같은 형태를 사용할 수 있습니다.

```json
{
  "code": "ACCESS_TOKEN_EXPIRED",
  "message": "인증 토큰이 만료되었습니다."
}
```

다만 외부 사용자에게 상세한 내부 인증 상태를 과도하게 노출하지 않도록 주의해야 합니다.

클라이언트 동작에 필요한 오류 코드와 서버 내부 보안 로그를 분리하는 것도 하나의 방법입니다.

#### 9. 토큰 재발급 요청의 반복 실행을 방지한다

Access Token이 만료되었을 때 프론트엔드가 여러 API를 동시에 호출할 수 있습니다.

예를 들어 다음과 같습니다.

```text
API 요청 A → Access Token 만료

API 요청 B → Access Token 만료

API 요청 C → Access Token 만료
```

각 요청이 개별적으로 Refresh Token 재발급을 시도하면 동시에 여러 재발급 요청이 발생할 수 있습니다.

Rotation을 사용하는 환경에서는 이러한 동시 요청이 문제를 일으킬 수 있습니다.

따라서 프론트엔드에서는 하나의 재발급 요청을 공유하는 방식인 Single-flight 패턴을 고려할 수 있습니다.

```text
API A ─┐
       │
API B ─┼──> 토큰 재발급 요청 1회
       │            |
API C ─┘            v
              새 Access Token
                    |
                    v
              API 요청 재시도
```

다만 프론트엔드의 중복 요청 제어만으로 서버 측 동시성 문제가 해결되는 것은 아닙니다.

서버에서도 Refresh Token의 중복 사용을 일관되게 처리해야 합니다.

#### 10. 서버 측 토큰 저장소 장애를 고려한다

Refresh Token의 상태를 Redis나 DB에 저장한다면 해당 저장소가 인증 갱신의 중요한 구성요소가 됩니다.

예를 들어 Redis에 장애가 발생했다면 Refresh Token 검증이 불가능해질 수 있습니다.

이때 검증할 수 없다는 이유로 모든 Refresh Token을 허용해서는 안 됩니다.

보안 측면에서는 인증 상태를 확인할 수 없는 요청을 거부하는 방식이 적절합니다.

다만 정상 사용자에게 발생하는 불편을 줄이기 위해 장애 복구, 모니터링, 저장소 가용성 등을 함께 설계해야 합니다.

#### 11. 로그인 알림은 비동기 이벤트로 분리할 수 있다

로그인 성공 시 이메일을 발송하는 기능을 구현한다고 가정하겠습니다.

이때 로그인 요청에서 이메일 발송이 완료될 때까지 기다린다면 응답 시간이 증가할 수 있습니다.

따라서 로그인 처리와 알림 발송을 분리하는 방식을 고려할 수 있습니다.

```mermaid
flowchart TD
    A["로그인 성공"] --> B["로그인 이력 저장"]

    B --> C["LoginSucceeded 이벤트"]

    C --> D["이벤트 처리"]

    D --> E["이상 로그인 여부 판단"]

    E --> F{"알림 필요?"}

    F -->|Yes| G["이메일 발송"]

    F -->|No| H["처리 종료"]
```

이러한 구조에서는 인증 성공 여부와 알림 전송 성공 여부를 분리할 수 있습니다.

다만 이벤트 전달의 신뢰성과 장애 시 재처리 정책을 함께 고려해야 합니다.

#### 12. 인증 시스템의 보안 수준을 테스트로 검증한다

JWT 심화 인증 시스템에서는 정상적인 로그인과 재발급뿐 아니라 공격이나 장애 상황을 테스트해야 합니다.

예를 들어 다음과 같습니다.

| 테스트 상황 | 기대 결과 |
|---|---|
| 정상 Access Token | API 인증 성공 |
| 만료된 Access Token | 인증 실패 |
| 정상 Refresh Token | 갱신 성공 |
| 만료된 Refresh Token | 갱신 거부 |
| 폐기된 Refresh Token | 갱신 거부 |
| 사용 완료 Refresh Token 재사용 | 재사용 감지 또는 거부 |
| 동일 Refresh Token 동시 사용 | 일관된 상태 전환 |
| 로그아웃 이후 Refresh Token 사용 | 갱신 거부 |
| 다른 사용자의 Refresh Token 사용 | 요청 정책에 따른 거부 |
| 토큰 종류가 잘못된 요청 | 인증 실패 |
| 서버 저장소 장애 | 안전한 인증 실패 처리 |
| 새로운 기기 로그인 | 정책에 따른 이력 기록 및 알림 |

이러한 테스트를 통해 토큰 생성 기능뿐 아니라 실제 인증 정책이 의도한 대로 동작하는지 확인할 수 있습니다.

---

### 인증 시스템 발전 단계

단일 JWT 인증에서 보안 수준이 높은 인증 시스템으로 발전시키는 과정을 정리하면 다음과 같습니다.

| 단계 | 구현 목표 | 핵심 기술 |
|---|---|---|
| 1 | 단일 JWT의 위험성 이해 | JWT 생명주기 |
| 2 | Access/Refresh Token 분리 | 다중 토큰 발급 |
| 3 | Access Token 만료 처리 | 401 응답과 오류 코드 |
| 4 | Refresh Token 갱신 | 재발급 API |
| 5 | Refresh Token Rotation | 토큰 교체 및 재사용 탐지 |
| 6 | 서버 측 인증 제어 | Redis 또는 RDB 상태 관리 |
| 7 | 로그아웃 구현 | Refresh Token 폐기 |
| 8 | 보안 알림 | 로그인 이력 및 이상 로그인 감지 |
| 9 | OAuth2 인증 보안 강화 | OAuth 2.1 방향 및 PKCE |

이러한 단계는 단순한 기능 추가가 아니라 인증 시스템의 책임을 점진적으로 확장하는 과정입니다.

처음에는 JWT를 발급하고 검증하는 기능만 필요했습니다.

하지만 사용자가 늘어나고 서비스가 복잡해질수록 인증 시스템에는 더 많은 요구사항이 추가됩니다.

대표적으로 사용자 편의성, 인증 정보 보호, 로그인 상태 관리, 강제 로그아웃, 이상 활동 감지 등이 있습니다.

따라서 **인증 시스템의 성숙도는 JWT를 얼마나 쉽게 발급하는지가 아니라, 발급된 인증 정보를 얼마나 안전하게 관리하고 제어할 수 있는지에 따라 달라집니다.**

---

### 정리

Spring Security와 JWT를 이용하면 서버가 사용자별 HTTP 세션을 유지하지 않고도 인증을 처리할 수 있습니다.

하지만 단일 JWT만 사용하는 구조에는 한계가 있습니다.

JWT의 만료 시간을 짧게 설정하면 사용자가 자주 재인증해야 할 수 있습니다.

반면 만료 시간을 길게 설정하면 토큰 유출 시 공격자가 해당 토큰을 사용할 수 있는 기간이 길어집니다.

또한 일반적인 Stateless JWT 인증에서는 이미 발급한 토큰을 서버에서 즉시 폐기하거나 사용 상태를 추적하기 어렵습니다.

이러한 문제를 해결하기 위해 Access Token과 Refresh Token을 분리할 수 있습니다.

Access Token은 일반적인 API 인증에 사용하고, Refresh Token은 Access Token 갱신에 사용합니다.

전체 흐름은 다음과 같습니다.

```text
로그인 성공
     |
     v
Access Token 발급
     |
     v
Refresh Token 발급
     |
     v
API 요청
     |
     v
Access Token 검증
     |
     +-- 정상 → API 처리
     |
     +-- 만료 → Refresh Token 갱신
                         |
                         v
                  서버 측 상태 검증
                         |
                         v
                  새 Access Token 발급
                         |
                         v
                  Refresh Token Rotation
```

이 과정에서 Refresh Token은 상대적으로 긴 유효기간을 가질 수 있으므로 서버 측에서 상태를 관리하는 것이 중요합니다.

Refresh Token Rotation을 적용하면 이전에 사용한 Refresh Token의 재사용을 제한하고, 토큰 탈취가 의심되는 상황을 감지할 수 있습니다.

또한 사용자별 Refresh Token을 저장하면 로그아웃과 전체 로그아웃, 강제 인증 종료 등의 기능을 구현하기 쉬워집니다.

여기에 로그인 이력 관리와 새로운 환경에서의 로그인 알림을 추가하면 사용자 계정 보호 기능을 더욱 강화할 수 있습니다.

OAuth2 기반 로그인을 함께 제공하는 경우에는 PKCE와 같은 보안 확장도 고려해야 합니다.

다만 PKCE와 Refresh Token Rotation은 서로 다른 문제를 해결합니다.

PKCE는 Authorization Code 탈취 공격에 대응하기 위한 기술입니다.

반면 Refresh Token Rotation은 Refresh Token을 교체하고 재사용을 감지하기 위한 기술입니다.

따라서 단일 기술로 모든 인증 보안 문제를 해결하려는 접근보다는 각 기술의 역할을 구분하고 필요한 보안 계층을 조합하는 것이 중요합니다.

최종적으로 JWT 인증 시스템은 다음 방향으로 발전할 수 있습니다.

**단일 JWT 인증 → Access/Refresh Token 분리 → 토큰 갱신 → Rotation → 서버 측 상태 관리 → 로그아웃 및 이상 활동 대응**

이러한 구조를 통해 사용자 편의성을 유지하면서도 인증 정보의 생명주기와 보안 정책을 보다 체계적으로 관리할 수 있습니다.

#### 한 줄 요약

**단일 JWT 인증의 한계를 극복하려면 Access Token과 Refresh Token을 분리하고, Refresh Token Rotation과 서버 측 상태 관리를 통해 토큰 갱신·폐기·로그아웃·이상 활동 감지까지 제어할 수 있는 인증 시스템으로 발전시켜야 합니다.**
