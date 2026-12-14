---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 피즈의 푸시 알림은 어떻게 화면에 나타날까?
date: '2026-12-14 00:00:02 +0900'
categories:
    - elegant-tekotok
comments: true

---


# 피즈의 푸시 알림은 어떻게 화면에 나타날까?
[https://youtu.be/rvHWkZpxIKU?si=iq5iQj9TC-J_dUmM](https://youtu.be/rvHWkZpxIKU?si=iq5iQj9TC-J_dUmM)

# 피즈의 푸시 알림은 어떻게 화면에 나타날까?
* toc
{:toc}

---


### 웹 푸시 알림 완벽 이해 - Spring Boot, Web Push, FCM, APNs, VAPID와 Service Worker 동작 원리

웹 서비스를 이용하다 보면 브라우저를 열어두지 않았는데도 알림이 나타나는 경험을 하게 됩니다.

예를 들어 스터디 관리 서비스를 생각해 보겠습니다.

스터디 리더가 새로운 공지를 등록했습니다.

**공지 제목: 이번 주 모임 안내**

그러자 다른 스터디원들의 스마트폰과 PC에 다음과 같은 알림이 표시됩니다.

```text
┌──────────────────────────────┐
│                              │
│  CS 스터디 새 공지            │
│                              │
│  이번 주 모임 안내            │
│                              │
└──────────────────────────────┘
```

사용자는 해당 알림을 클릭하면 공지 상세 화면으로 이동할 수 있습니다.

백엔드 개발자 입장에서는 이러한 과정을 간단하게 생각하기 쉽습니다.

> 공지를 등록한 다음 사용자에게 푸시 알림을 보내면 된다.

그런데 조금 더 깊게 생각해 보면 여러 가지 의문이 생깁니다.

서버가 보내는 것은 HTTP 요청과 데이터입니다.

그런데 **어떻게 서버에서 전송한 JSON 데이터가 사용자의 스마트폰 화면에 알림 배너로 나타나는 것일까요?**

사용자가 브라우저를 닫아두었는데도 알림을 받을 수 있는 이유는 무엇일까요?

서버는 사용자의 기기가 어떤 주소를 가지고 있는지 어떻게 알 수 있을까요?

또한 서버에서 알림 전송에 성공했다고 기록했는데 사용자는 알림을 받지 못했다고 이야기하는 상황도 발생할 수 있습니다.

이때 서버 개발자는 어디부터 확인해야 할까요?

이러한 질문에 답하려면 푸시 알림이 전달되는 전체 구조를 이해해야 합니다.

웹 푸시 알림에는 크게 세 가지 주체가 존재합니다.

**첫 번째는 애플리케이션 서버입니다.**

누구에게 어떤 알림을 보낼지 결정합니다.

**두 번째는 외부 푸시 서비스입니다.**

서버가 요청한 메시지를 사용자의 브라우저나 기기로 전달하는 역할을 수행합니다.

**세 번째는 사용자의 기기와 브라우저입니다.**

전달된 메시지를 수신하고 Service Worker를 실행한 뒤 운영체제의 알림 기능을 통해 사용자에게 표시합니다.

이 세 주체가 협력해야 서버에서 생성한 알림 데이터가 사용자 화면에 나타날 수 있습니다.

이번 글에서는 Web Push의 동작 원리부터 Spring Boot와 JavaScript를 활용한 실제 구현, 그리고 운영 환경에서 발생할 수 있는 문제와 해결 방법까지 살펴보겠습니다.

---

### 개념

#### 푸시 알림(Push Notification)이란?

푸시 알림은 사용자가 직접 서버에 새로운 정보를 요청하지 않아도 새로운 이벤트가 발생했을 때 사용자에게 메시지를 전달하는 기능입니다.

예를 들어 일반적인 HTTP 통신을 생각해 보겠습니다.

사용자가 새로운 공지가 있는지 확인하기 위해 서버에 요청합니다.

```http
GET /api/notices
```

서버는 공지 목록을 반환합니다.

```json
[
  {
    "id": 52,
    "title": "이번 주 모임 안내"
  }
]
```

이 방식에서는 클라이언트가 직접 요청해야 새로운 공지를 확인할 수 있습니다.

반면 푸시 알림에서는 서버에서 새로운 이벤트가 발생하면 사용자에게 알림을 전달할 수 있습니다.

```text
스터디 리더가 공지 등록
          |
          v
Spring Boot 서버
          |
          v
푸시 메시지 전송
          |
          v
사용자 기기
          |
          v
알림 표시
```

여기서 중요한 사실이 있습니다.

**푸시 알림은 단순히 서버가 브라우저에 HTTP 요청을 보내는 구조가 아닙니다.**

일반적으로 서버는 사용자의 브라우저에 직접 접근할 수 없습니다.

사용자의 기기가 사설 IP를 사용하거나 NAT 뒤에 존재할 수 있고, 브라우저가 백그라운드 상태일 수도 있기 때문입니다.

따라서 브라우저 제조사나 플랫폼에서 제공하는 푸시 서비스가 중간에서 메시지를 전달하는 역할을 수행합니다.

---

### Web Push와 모바일 Push Notification의 차이

푸시 알림이라고 하면 여러 기술이 함께 언급됩니다.

대표적으로 다음과 같습니다.

| 기술 | 역할 | 주요 사용 대상 |
|---|---|---|
| Web Push | 웹 애플리케이션에 푸시 메시지를 전달하는 표준 기반 구조 | 웹사이트, PWA |
| FCM | Google의 메시지 전송 서비스 | Android 앱, 웹 푸시 등 |
| APNs | Apple의 푸시 알림 서비스 | Apple 플랫폼 |
| Push API | 브라우저에서 푸시 구독을 관리하는 API | 웹 애플리케이션 |
| Notifications API | 사용자에게 알림을 표시하는 API | 웹 애플리케이션 |
| Service Worker | 웹페이지와 독립적으로 백그라운드 이벤트를 처리하는 실행 환경 | 웹 애플리케이션 |

여기서 반드시 구분해야 할 점이 있습니다.

**Web Push와 FCM, APNs는 완전히 동일한 개념이 아닙니다.**

Web Push는 웹 애플리케이션이 푸시 메시지를 구독하고 전달받는 표준 기반 방식입니다.

FCM과 APNs는 실제 메시지 전달에 사용되는 플랫폼 서비스입니다.

예를 들어 Chrome 계열 브라우저에서는 Google의 푸시 인프라가 사용될 수 있습니다.

Apple 플랫폼에서는 APNs가 Web Push 메시지의 전달 과정에 참여할 수 있습니다.

하지만 웹 애플리케이션이 반드시 FCM SDK나 APNs API를 직접 호출해야 하는 것은 아닙니다.

표준 Web Push를 사용하는 경우에는 브라우저가 생성한 구독 정보의 `endpoint`로 메시지를 전송합니다.

브라우저가 어떤 푸시 서비스를 사용하는지는 구독 과정에서 결정됩니다.

또한 Android나 iOS 네이티브 앱에서 FCM 또는 APNs를 직접 사용하는 방식과 웹 브라우저에서 Service Worker를 사용하는 방식은 구분해야 합니다.

이번 글에서는 **브라우저 기반 Web Push**를 중심으로 설명하겠습니다.

---

### 왜 사용하는가?

#### Polling 방식의 한계

푸시 알림을 사용하지 않는다면 클라이언트에서 주기적으로 서버에 새로운 정보가 있는지 확인할 수 있습니다.

예를 들어 다음과 같은 방식입니다.

```javascript
setInterval(async () => {
  const response = await fetch('/api/notices/unread-count');

  const data = await response.json();

  console.log(data.unreadCount);
}, 5000);
```

이 코드는 5초마다 서버에 요청합니다.

이러한 방식을 Polling이라고 합니다.

구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Browser
    participant Server

    Browser->>Server: 새로운 공지가 있나요?
    Server-->>Browser: 없습니다.

    Browser->>Server: 새로운 공지가 있나요?
    Server-->>Browser: 없습니다.

    Browser->>Server: 새로운 공지가 있나요?
    Server-->>Browser: 공지 1개 있습니다.
```

Polling은 구현하기 쉽고 다양한 환경에서 활용할 수 있습니다.

하지만 클라이언트가 주기적으로 요청해야 합니다.

실제 새로운 공지가 없어도 요청이 발생할 수 있습니다.

또한 웹페이지가 종료되면 일반적인 페이지 JavaScript의 Polling도 더 이상 실행되지 않습니다.

반면 Web Push는 구독된 브라우저에 새로운 이벤트를 전달하도록 푸시 서비스에 요청할 수 있습니다.

```mermaid
sequenceDiagram
    participant Server
    participant Push as Push Service
    participant Browser

    Note over Server: 새로운 공지 등록

    Server->>Push: 푸시 메시지 전송 요청
    Push->>Browser: 푸시 메시지 전달

    Note over Browser: Service Worker 실행
    Note over Browser: 알림 표시 요청
```

Web Push를 사용하면 사용자가 웹페이지를 직접 열어두지 않은 상태에서도 알림을 받을 수 있습니다.

다만 실제 동작은 브라우저와 운영체제의 지원 여부, 알림 권한, 백그라운드 실행 정책 등에 영향을 받습니다.

따라서 Web Push를 모든 환경에서 전달이 보장되는 메시징 시스템으로 이해해서는 안 됩니다.

---

### 주요 특징

### 푸시 알림이 전달되는 전체 구조

스터디 관리 서비스에서 공지가 등록되는 상황을 기준으로 살펴보겠습니다.

```mermaid
flowchart TD
    A["스터디 리더"]

    B["공지 등록"]

    C["Spring Boot 서버"]

    D["대상 사용자 조회"]

    E["PushSubscription 조회"]

    F["Web Push 메시지 생성"]

    G["외부 Push Service"]

    H["브라우저 Push 수신 기능"]

    I["Service Worker"]

    J["Notifications API"]

    K["운영체제 알림 기능"]

    L["사용자 화면"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
    I --> J
    J --> K
    K --> L
```

전체 과정을 정리하면 다음과 같습니다.

| 단계 | 담당 | 수행 작업 |
|---|---|---|
| 1 | 브라우저 | 사용자에게 알림 권한 요청 |
| 2 | 브라우저 | PushSubscription 생성 |
| 3 | 프론트엔드 | 구독 정보를 백엔드에 등록 |
| 4 | Spring Boot | 공지 등록 이벤트 처리 |
| 5 | Spring Boot | 알림 수신 대상과 구독 정보 조회 |
| 6 | Spring Boot | 알림 데이터 준비 및 암호화 |
| 7 | Push Service | 메시지 수락 및 기기 전달 시도 |
| 8 | 브라우저 | 푸시 메시지 수신 |
| 9 | Service Worker | 메시지 처리 및 알림 표시 요청 |
| 10 | 운영체제 | 사용자 설정에 따라 알림 표시 |
| 11 | 사용자 | 알림 클릭 후 공지 상세 화면 이동 |

이제 각각의 단계가 어떻게 동작하는지 자세히 살펴보겠습니다.

---

### 1. 사용자는 먼저 푸시 알림을 구독해야 한다

서버에서 아무 사용자에게나 푸시 메시지를 보낼 수는 없습니다.

웹 애플리케이션이 푸시 알림을 전송하려면 먼저 브라우저에서 푸시 구독을 생성해야 합니다.

일반적인 흐름은 다음과 같습니다.

```text
사용자가 알림 받기 버튼 클릭
              |
              v
브라우저 알림 권한 요청
              |
              v
사용자 권한 허용
              |
              v
Service Worker 등록 확인
              |
              v
PushManager.subscribe()
              |
              v
PushSubscription 생성
              |
              v
백엔드 서버에 구독 정보 등록
```

여기서 핵심적인 브라우저 API는 두 가지입니다.

**Notification.requestPermission()**

사용자에게 알림 표시 권한을 요청합니다.

**PushManager.subscribe()**

해당 브라우저에서 푸시 메시지를 수신할 수 있도록 구독을 생성합니다.

둘은 서로 다른 역할을 수행합니다.

---

### Notification.requestPermission()이란?

브라우저에서는 다음 API를 통해 알림 권한을 요청할 수 있습니다.

```javascript
const permission = await Notification.requestPermission();
```

반환되는 값은 대표적으로 다음 세 가지입니다.

| 값 | 의미 |
|---|---|
| `granted` | 사용자가 알림 권한을 허용 |
| `denied` | 사용자가 알림 권한을 거부 |
| `default` | 명시적으로 권한을 허용하지 않은 상태 |

알림 권한이 허용되었다고 해서 자동으로 푸시 구독이 생성되는 것은 아닙니다.

권한 요청과 푸시 구독 생성은 별도의 과정입니다.

또한 알림 권한은 사용자의 명시적인 동작에 따라 요청하는 것이 좋습니다.

예를 들어 사용자가 다음 버튼을 클릭했을 때 요청하도록 구성할 수 있습니다.

```html
<button id="enable-notifications">
  알림 받기
</button>
```

이러한 방식은 페이지에 진입하자마자 무조건 권한을 요청하는 방식보다 적절합니다.

브라우저는 알림 권한 요청에 여러 제한을 적용하며, 일반적으로 HTTPS와 같은 보안 컨텍스트가 필요합니다.

개발 환경에서는 `localhost`가 예외적으로 신뢰할 수 있는 환경으로 취급될 수 있습니다.

---

### 2. PushManager는 무엇을 생성할까?

사용자가 알림을 허용했다면 브라우저에서 푸시 구독을 생성할 수 있습니다.

대표적으로 다음 API를 사용합니다.

```javascript
registration.pushManager.subscribe({
  userVisibleOnly: true,
  applicationServerKey: vapidPublicKey,
});
```

여기서 중요한 옵션은 두 가지입니다.

#### userVisibleOnly

```javascript
userVisibleOnly: true
```

푸시 메시지를 사용자에게 보이는 알림과 연결해서 사용하겠다는 의미입니다.

브라우저는 사용자의 알림 권한과 정책에 따라 푸시 구독을 제한할 수 있습니다.

#### applicationServerKey

```javascript
applicationServerKey: vapidPublicKey
```

푸시 메시지를 전송할 애플리케이션 서버의 공개키를 전달합니다.

이 값은 VAPID 인증과 관련이 있습니다.

VAPID는 뒤에서 자세히 설명하겠습니다.

구독을 생성하면 브라우저는 `PushSubscription` 객체를 반환합니다.

---

### PushSubscription의 구조

PushSubscription에는 푸시 메시지를 전송하는 데 필요한 정보가 포함됩니다.

예를 들어 다음과 같은 JSON입니다.

```json
{
  "endpoint": "https://push.example.net/send/subscription-123",
  "expirationTime": null,
  "keys": {
    "p256dh": "BASE64URL_ENCODED_PUBLIC_KEY",
    "auth": "BASE64URL_ENCODED_AUTH_SECRET"
  }
}
```

이 값은 구조를 설명하기 위한 예시입니다.

실제 `endpoint`는 브라우저의 푸시 서비스가 발급한 주소이며 브라우저와 환경에 따라 달라집니다.

각 필드의 의미를 살펴보겠습니다.

| 필드 | 의미 |
|---|---|
| `endpoint` | 해당 구독으로 메시지를 전송할 푸시 서비스 주소 |
| `expirationTime` | 구독 만료 시각 또는 `null` |
| `keys.p256dh` | 메시지 암호화에 사용되는 구독자의 공개키 |
| `keys.auth` | 메시지 암호화 과정에서 사용하는 인증 비밀값 |

여기서 가장 중요한 것은 `endpoint`입니다.

**애플리케이션 서버는 이 주소를 이용해 푸시 서비스에 메시지 전송을 요청합니다.**

그러나 `endpoint`를 사용자의 IP 주소나 스마트폰 주소라고 이해해서는 안 됩니다.

이 주소는 푸시 서비스가 발급한 구독별 전송 주소입니다.

즉, 서버는 사용자의 스마트폰에 직접 HTTP 요청을 보내는 것이 아닙니다.

서버는 푸시 서비스의 엔드포인트로 요청하고, 해당 푸시 서비스가 사용자의 브라우저나 기기로 메시지를 전달합니다.

---

### PushSubscription은 사용자 ID와 동일하지 않다

실무에서 특히 중요한 부분입니다.

PushSubscription은 사용자 계정 자체를 의미하지 않습니다.

특정 브라우저 환경의 푸시 구독을 나타냅니다.

예를 들어 한 사용자가 다음 기기를 사용한다고 가정하겠습니다.

```text
사용자 A
   |
   |-- PC Chrome
   |
   |-- 노트북 Firefox
   |
   └-- 스마트폰 브라우저
```

하나의 사용자 계정에 여러 구독이 연결될 수 있습니다.

```text
user_id = 100

subscription_1 = PC Chrome

subscription_2 = Firefox

subscription_3 = Mobile Browser
```

따라서 데이터베이스를 설계할 때는 사용자 한 명이 여러 PushSubscription을 가질 수 있다는 점을 고려해야 합니다.

또한 브라우저에서 구독을 해제하거나 브라우저 데이터를 삭제하면 기존 구독이 더 이상 유효하지 않을 수 있습니다.

그러므로 PushSubscription은 한 번 저장하면 영원히 사용할 수 있는 정보가 아닙니다.

---

### 3. 서버는 구독 정보를 저장한다

브라우저에서 PushSubscription을 생성했다면 프론트엔드는 해당 정보를 백엔드 서버에 전달해야 합니다.

예를 들어 다음과 같은 API를 사용할 수 있습니다.

```http
POST /api/push/subscriptions
Content-Type: application/json
```

요청 본문은 다음과 같습니다.

```json
{
  "endpoint": "https://push.example.net/send/subscription-123",
  "expirationTime": null,
  "keys": {
    "p256dh": "BASE64URL_ENCODED_PUBLIC_KEY",
    "auth": "BASE64URL_ENCODED_AUTH_SECRET"
  }
}
```

Spring Boot 서버는 이 정보를 사용자 계정과 연결하여 저장합니다.

여기서 중요한 보안 원칙이 있습니다.

**구독 정보를 등록하는 사용자 ID를 클라이언트가 임의로 지정하도록 해서는 안 됩니다.**

예를 들어 다음과 같은 요청을 그대로 신뢰하면 위험할 수 있습니다.

```json
{
  "userId": 100,
  "endpoint": "https://push.example.net/..."
}
```

다른 사용자 ID를 넣어 구독 정보를 등록할 가능성이 있기 때문입니다.

따라서 실제 등록 대상 사용자는 서버에서 인증 정보를 기준으로 결정해야 합니다.

예를 들어 Spring Security의 인증된 Principal을 사용하는 방식입니다.

---

### 4. 공지가 등록되면 서버는 수신 대상을 결정한다

이제 구독 정보가 준비되었습니다.

스터디 리더가 새로운 공지를 등록했다고 가정하겠습니다.

```http
POST /api/studies/10/notices
Content-Type: application/json
```

```json
{
  "title": "이번 주 모임 안내",
  "content": "토요일 오후 2시에 모입니다."
}
```

서버는 공지를 데이터베이스에 저장합니다.

```text
study_notices

id = 52

study_id = 10

title = 이번 주 모임 안내
```

그리고 알림을 받을 스터디원을 조회합니다.

```text
Study 10
   |
   |-- User A
   |
   |-- User B
   |
   └-- User C
```

다음으로 각 사용자의 활성 PushSubscription을 조회합니다.

```text
User A
   |
   └-- Subscription A1

User B
   |
   |-- Subscription B1
   |
   └-- Subscription B2

User C
   |
   └-- Subscription C1
```

이 경우 스터디원은 3명이지만 구독 정보는 4개입니다.

모든 활성 구독에 알림을 보내도록 정책을 정했다면 총 4개의 전송 요청을 준비할 수 있습니다.

이때 **사용자 수와 푸시 전송 대상 수는 다를 수 있다**는 점을 기억해야 합니다.

---

### 5. 서버는 알림 데이터를 준비한다

서버는 누구에게 알림을 보낼지 결정한 뒤 메시지에 포함할 데이터를 구성합니다.

예를 들어 다음과 같습니다.

```json
{
  "notificationId": "notice-52",
  "title": "CS 스터디 새 공지",
  "body": "이번 주 모임 안내",
  "url": "/notices/52"
}
```

각 필드의 의미는 다음과 같습니다.

| 필드 | 역할 |
|---|---|
| `notificationId` | 알림 식별자 |
| `title` | 사용자에게 표시할 제목 |
| `body` | 사용자에게 표시할 본문 |
| `url` | 사용자가 알림을 클릭했을 때 이동할 주소 |

여기서 반드시 이해해야 할 사실이 있습니다.

**서버에서 JSON을 전송했다고 해서 푸시 서비스가 자동으로 화면에 알림 배너를 생성하는 것은 아닙니다.**

표준 Web Push에서는 브라우저가 메시지를 전달받고 Service Worker가 알림을 처리하는 구조를 사용합니다.

Service Worker가 메시지에서 제목과 본문을 꺼내 Notifications API를 호출해야 사용자에게 보이는 알림을 요청할 수 있습니다.

---

### 6. Web Push 메시지는 어떻게 암호화될까?

PushSubscription을 살펴보면 다음 두 값이 존재합니다.

```text
p256dh

auth
```

이 값들은 푸시 메시지 암호화에 사용됩니다.

그런데 여기서 궁금한 점이 생깁니다.

**왜 푸시 메시지를 암호화해야 할까요?**

메시지는 애플리케이션 서버에서 사용자 기기로 직접 전달되는 것이 아닙니다.

중간에 외부 푸시 서비스를 거칩니다.

```text
Spring Boot
    |
    v
Push Service
    |
    v
Browser
```

따라서 중간 전달 주체가 메시지 내용을 직접 읽을 수 없도록 메시지 본문을 암호화하는 구조가 사용됩니다.

Web Push의 메시지 암호화는 RFC 8291에서 정의합니다.

실무에서 사용하는 라이브러리는 이러한 암호화 과정을 대신 처리합니다.

개념적으로 다음과 같이 동작합니다.

```mermaid
flowchart TD
    A["PushSubscription"]

    B["p256dh 공개키"]

    C["auth 비밀값"]

    D["서버에서 생성한 암호화용 정보"]

    E["Web Push 암호화"]

    F["암호화된 Payload"]

    G["Push Service"]

    H["브라우저 복호화"]

    I["Service Worker"]

    A --> B
    A --> C

    B --> E
    C --> E
    D --> E

    E --> F
    F --> G
    G --> H
    H --> I
```

이 구조에서는 공개키 기반 키 합의와 인증 비밀값 등을 이용해 메시지를 암호화합니다.

암호화된 메시지는 푸시 서비스에 전달됩니다.

브라우저는 구독과 연결된 정보를 이용하여 메시지를 복호화할 수 있습니다.

이후 Service Worker가 실제 Payload를 처리합니다.

여기서 주의해야 할 점이 있습니다.

**PushSubscription의 `auth`는 사용자의 로그인 인증 토큰이 아닙니다.**

또한 `p256dh`도 서버의 VAPID 공개키와 동일한 것이 아닙니다.

서로 다른 목적을 가진 값입니다.

---

### VAPID란?

Web Push에서는 애플리케이션 서버를 식별하기 위해 VAPID라는 방식을 사용할 수 있습니다.

VAPID는 다음 표현의 약자입니다.

**Voluntary Application Server Identification**

VAPID는 공개키와 개인키를 이용하여 푸시 요청을 보내는 애플리케이션 서버를 인증하는 데 사용됩니다.

예를 들어 다음과 같은 키가 있다고 가정하겠습니다.

```text
VAPID Public Key

브라우저의 구독 생성 과정에 제공
```

```text
VAPID Private Key

서버에서 안전하게 보관
```

브라우저에서는 VAPID 공개키를 전달하여 구독을 생성합니다.

```javascript
registration.pushManager.subscribe({
  userVisibleOnly: true,
  applicationServerKey: vapidPublicKey,
});
```

서버에서는 개인키를 이용하여 푸시 서비스에 전달할 인증 정보를 생성합니다.

푸시 서비스는 이러한 정보를 검증할 수 있습니다.

이때 중요한 것은 VAPID가 메시지 본문을 암호화하는 목적의 키와 구분된다는 점입니다.

| 구분 | VAPID | `p256dh`·`auth` |
|---|---|---|
| 주요 목적 | 애플리케이션 서버 인증 | 메시지 Payload 암호화 |
| 공개키 제공 주체 | 애플리케이션 서버 | 브라우저 구독 |
| 개인키 보관 | 애플리케이션 서버 | 브라우저 내부의 구독 관련 키 |
| 사용 위치 | 푸시 전송 요청 인증 | 메시지 암호화 및 복호화 |
| 관련 표준 | RFC 8292 | RFC 8291 |

즉, 다음과 같이 이해하면 됩니다.

**VAPID는 누가 메시지를 보내는지 확인하는 데 사용합니다.**

**`p256dh`와 `auth`는 어떤 방식으로 메시지 내용을 보호할지 결정하는 데 사용합니다.**

이 둘을 동일한 암호화 키로 이해해서는 안 됩니다.

---

### 예제

### JavaScript에서 Web Push 구독 구현하기

이제 실제 코드를 작성해 보겠습니다.

예제는 다음 구조를 가정합니다.

```text
Frontend
  |
  |-- index.html
  |
  |-- push.js
  |
  └-- sw.js

Backend
  |
  └-- Spring Boot
```

브라우저에서는 Service Worker를 등록하고 PushSubscription을 생성합니다.

생성한 구독 정보는 Spring Boot 서버에 전달합니다.

#### 1. 알림 구독 버튼

먼저 HTML에 다음 버튼을 추가합니다.

```html
<button id="subscribe-button">
  공지 알림 받기
</button>

<script type="module" src="/push.js"></script>
```

사용자는 이 버튼을 통해 알림 구독을 시작합니다.

#### 2. VAPID 공개키를 Uint8Array로 변환

브라우저의 `PushManager.subscribe()`에는 VAPID 공개키를 전달해야 합니다.

보통 서버에서 공개키를 Base64URL 문자열로 제공하므로 이를 바이트 배열로 변환할 수 있습니다.

```javascript
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat(
    (4 - (base64String.length % 4)) % 4
  );

  const base64 = (
    base64String
      .replace(/-/g, '+')
      .replace(/_/g, '/')
    + padding
  );

  const rawData = atob(base64);

  return Uint8Array.from(
    rawData,
    character => character.charCodeAt(0)
  );
}
```

이 함수는 Base64URL 형식의 공개키를 `Uint8Array`로 변환합니다.

#### 3. Service Worker 등록 및 PushSubscription 생성

이제 전체 구독 코드를 작성하겠습니다.

```javascript
// push.js

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat(
    (4 - (base64String.length % 4)) % 4
  );

  const base64 = (
    base64String
      .replace(/-/g, '+')
      .replace(/_/g, '/')
    + padding
  );

  const rawData = atob(base64);

  return Uint8Array.from(
    rawData,
    character => character.charCodeAt(0)
  );
}

async function subscribePush() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Worker를 지원하지 않습니다.');
  }

  if (!('PushManager' in window)) {
    throw new Error('Push API를 지원하지 않습니다.');
  }

  if (!('Notification' in window)) {
    throw new Error('Notifications API를 지원하지 않습니다.');
  }

  const registration = await navigator.serviceWorker.register(
    '/sw.js'
  );

  const permission = await Notification.requestPermission();

  if (permission !== 'granted') {
    return;
  }

  const keyResponse = await fetch('/api/push/public-key');

  if (!keyResponse.ok) {
    throw new Error('VAPID 공개키 조회 실패');
  }

  const { publicKey } = await keyResponse.json();

  let subscription =
    await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const response = await fetch('/api/push/subscriptions', {
    method: 'POST',

    credentials: 'same-origin',

    headers: {
      'Content-Type': 'application/json',
    },

    body: JSON.stringify(subscription.toJSON()),
  });

  if (!response.ok) {
    throw new Error('구독 정보 등록 실패');
  }

  console.log('푸시 구독 완료');
}

document
  .getElementById('subscribe-button')
  .addEventListener('click', async () => {
    try {
      await subscribePush();
    } catch (error) {
      console.error('푸시 구독 실패', error);
    }
  });
```

이 코드의 흐름을 살펴보겠습니다.

```text
사용자 버튼 클릭
       |
       v
Service Worker 등록
       |
       v
알림 권한 요청
       |
       v
VAPID 공개키 조회
       |
       v
기존 PushSubscription 확인
       |
       +-- 존재 → 기존 구독 사용
       |
       +-- 없음 → 새로운 구독 생성
       |
       v
Spring Boot에 구독 정보 등록
```

여기서 중요한 부분이 있습니다.

```javascript
registration.pushManager.getSubscription();
```

이 메서드는 현재 등록에 연결된 구독이 존재하는지 확인합니다.

구독이 이미 존재한다면 불필요하게 새 구독을 생성할 필요가 없습니다.

다만 기존 구독과 현재 사용 중인 VAPID 키의 관계를 변경해야 하는 경우에는 별도의 구독 갱신 절차가 필요할 수 있습니다.

또한 위 예제는 인증된 사용자 환경을 가정합니다.

쿠키 기반 인증을 사용한다면 구독 등록 API에도 적절한 CSRF 보호를 적용해야 합니다.

---

### Service Worker란?

Service Worker는 웹페이지와 별도로 실행될 수 있는 JavaScript 실행 환경입니다.

일반적인 웹페이지 JavaScript는 해당 페이지의 실행 생명주기에 영향을 받습니다.

예를 들어 사용자가 페이지를 종료하면 그 페이지에서 실행하던 코드도 더 이상 실행되지 않습니다.

하지만 Service Worker는 브라우저가 필요한 이벤트를 처리하기 위해 실행할 수 있습니다.

대표적으로 다음 이벤트를 처리합니다.

| 이벤트 | 역할 |
|---|---|
| `install` | Service Worker 설치 과정 |
| `activate` | Service Worker 활성화 과정 |
| `fetch` | 네트워크 요청 제어 |
| `push` | 푸시 메시지 수신 |
| `notificationclick` | 알림 클릭 처리 |
| `pushsubscriptionchange` | 구독 변경 관련 처리 |

Web Push에서 특히 중요한 것은 다음 두 이벤트입니다.

```javascript
push
```

```javascript
notificationclick
```

푸시 메시지가 도착하면 브라우저는 필요에 따라 Service Worker를 실행하고 `push` 이벤트를 전달할 수 있습니다.

다만 Service Worker가 항상 메모리에 상주하는 것은 아닙니다.

브라우저가 이벤트를 처리할 필요가 있을 때 실행하고, 작업이 끝나면 종료할 수 있습니다.

따라서 Service Worker를 영구적으로 실행되는 백그라운드 스레드처럼 이해해서는 안 됩니다.

---

### Service Worker에서 푸시 메시지 처리하기

이제 `sw.js`를 작성하겠습니다.

서버에서 다음 Payload를 전송했다고 가정하겠습니다.

```json
{
  "notificationId": "notice-52",
  "title": "CS 스터디 새 공지",
  "body": "이번 주 모임 안내",
  "url": "/notices/52"
}
```

Service Worker에서는 해당 데이터를 읽고 알림 표시를 요청합니다.

```javascript
// sw.js

self.addEventListener('push', event => {
  event.waitUntil(
    (async () => {
      let data = {};

      try {
        data = event.data ? event.data.json() : {};
      } catch (error) {
        data = {};
      }

      const title = data.title || '새로운 알림';

      const body = data.body || '새로운 소식이 있습니다.';

      const rawUrl =
        typeof data.url === 'string'
          ? data.url
          : '/notices';

      let targetUrl = '/notices';

      try {
        const parsedUrl = new URL(
          rawUrl,
          self.location.origin
        );

        if (
          parsedUrl.origin === self.location.origin &&
          parsedUrl.pathname.startsWith('/notices/')
        ) {
          targetUrl =
            parsedUrl.pathname + parsedUrl.search;
        }
      } catch (error) {
        targetUrl = '/notices';
      }

      await self.registration.showNotification(title, {
        body,

        icon: '/icons/icon-192.png',

        badge: '/icons/badge-72.png',

        tag: data.notificationId || undefined,

        data: {
          url: targetUrl,
          notificationId: data.notificationId,
        },
      });
    })()
  );
});
```

여기서 중요한 부분은 다음과 같습니다.

```javascript
self.addEventListener('push', event => {
```

브라우저가 푸시 메시지를 전달하면 `push` 이벤트가 발생합니다.

다음 부분에서는 메시지 Payload를 읽습니다.

```javascript
const data = event.data.json();
```

Payload가 JSON 형식이라고 가정했을 때 사용할 수 있습니다.

그리고 다음 메서드를 호출합니다.

```javascript
self.registration.showNotification(title, {
  body,
});
```

이 메서드는 브라우저에 알림 표시를 요청합니다.

브라우저는 운영체제의 알림 기능을 이용하여 사용자에게 알림을 표시할 수 있습니다.

여기서 핵심은 다음과 같습니다.

**Service Worker가 직접 스마트폰 화면에 배너를 그리는 것은 아닙니다.**

Service Worker는 Notifications API를 호출합니다.

브라우저와 운영체제가 실제 알림 표시를 담당합니다.

---

### event.waitUntil()은 왜 필요할까?

Service Worker 코드에서 다음 부분을 다시 살펴보겠습니다.

```javascript
event.waitUntil(
  self.registration.showNotification(
    'CS 스터디 새 공지',
    {
      body: '이번 주 모임 안내',
    }
  )
);
```

`showNotification()`은 비동기 작업입니다.

따라서 Promise를 반환합니다.

그런데 Service Worker는 항상 실행되는 프로세스가 아닙니다.

브라우저는 이벤트 처리가 완료되었다고 판단하면 Service Worker를 종료할 수 있습니다.

이때 `event.waitUntil()`을 사용하면 관련 비동기 작업이 완료될 때까지 이벤트의 생명주기를 연장하도록 요청할 수 있습니다.

즉, 다음과 같은 관계입니다.

```text
Push 이벤트 발생
       |
       v
Service Worker 실행
       |
       v
showNotification() 호출
       |
       v
event.waitUntil()로 작업 추적
       |
       v
알림 표시 요청 처리
```

따라서 Web Push를 구현할 때는 `event.waitUntil()`을 정확하게 사용하는 것이 중요합니다.

다만 이 메서드가 Service Worker를 무제한 실행하도록 보장하는 것은 아닙니다.

브라우저에는 백그라운드 작업 실행에 대한 제한이 존재할 수 있습니다.

---

### 브라우저를 닫아도 알림을 받을 수 있는 이유

일반적인 웹페이지 코드와 Service Worker를 비교해 보겠습니다.

| 구분 | 일반적인 페이지 JavaScript | Service Worker |
|---|---|---|
| 실행 위치 | 웹페이지 실행 환경 | 별도의 Worker 실행 환경 |
| 페이지 종료 후 실행 | 일반적으로 불가 | 지원 환경에서 이벤트 기반 실행 가능 |
| DOM 접근 | 가능 | 직접 접근 불가 |
| Push 이벤트 처리 | 직접 처리하지 않음 | 가능 |
| Notification 표시 | 브라우저 API 사용 | `registration.showNotification()` 사용 |
| 생명주기 | 페이지와 연결 | 브라우저가 별도로 관리 |

Service Worker는 페이지가 열려 있지 않아도 브라우저가 푸시 이벤트를 전달하기 위해 실행할 수 있습니다.

이것이 웹페이지를 닫아두어도 푸시 알림을 받을 수 있는 중요한 이유입니다.

하지만 여기서 주의해야 할 점이 있습니다.

**웹페이지 탭을 닫은 상태와 브라우저 자체가 완전히 종료된 상태는 다릅니다.**

또한 운영체제의 백그라운드 실행 정책, 절전 상태, 브라우저 종류에 따라 푸시 수신 동작이 달라질 수 있습니다.

예를 들어 iOS와 iPadOS에서는 홈 화면에 추가한 웹 앱의 Web Push 지원에 관한 조건이 존재합니다.

Apple은 iOS 및 iPadOS 16.4부터 홈 화면 웹 앱에 대한 Web Push를 지원한다고 설명합니다.

따라서 모바일 환경에서는 단순히 웹사이트가 존재한다는 사실만으로 모든 기기에서 동일하게 푸시 알림이 동작한다고 가정해서는 안 됩니다.

---

### 알림이 화면에 나타나는 과정

이제 Service Worker가 `showNotification()`을 호출했다고 가정하겠습니다.

그다음에는 브라우저와 운영체제가 실제 알림 표시를 담당합니다.

```mermaid
flowchart TD
    A["Push Service"]

    B["브라우저 Push 수신 기능"]

    C["Service Worker 실행"]

    D["push 이벤트"]

    E["showNotification 호출"]

    F["브라우저 Notifications API"]

    G["운영체제 알림 시스템"]

    H["알림 설정 확인"]

    I["화면에 알림 표시 또는 제한"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
```

이 과정에서 운영체제는 사용자의 설정을 확인할 수 있습니다.

예를 들어 다음과 같은 설정입니다.

```text
알림 허용 여부

잠금 화면 알림 표시

알림 내용 미리보기

집중 모드

방해 금지 모드

알림 소리

알림 배너 표시 방식
```

따라서 같은 푸시 메시지를 전달받더라도 사용자마다 다르게 표시될 수 있습니다.

---

### 같은 메시지인데 화면 표시가 다른 이유

두 사용자가 같은 공지 알림을 받았다고 가정하겠습니다.

서버가 전송한 메시지는 동일합니다.

```json
{
  "title": "CS 스터디 새 공지",
  "body": "이번 주 모임 안내"
}
```

하지만 사용자 A는 잠금 화면에서 알림 내용을 모두 볼 수 있습니다.

```text
CS 스터디 새 공지

이번 주 모임 안내
```

반면 사용자 B는 다음처럼 보일 수 있습니다.

```text
새로운 알림

내용 숨김
```

이 차이는 서버가 다른 메시지를 보냈기 때문에 발생한 것이 아닙니다.

운영체제의 알림 미리보기 설정이나 잠금 상태에 따라 발생할 수 있습니다.

즉, 서버가 결정한 데이터와 실제 화면 표시에는 차이가 있습니다.

| 단계 | 누가 결정하는가? |
|---|---|
| 누구에게 보낼지 | 애플리케이션 서버 |
| 제목과 본문 | 애플리케이션 서버 |
| 메시지 전달 | 외부 푸시 서비스 |
| 알림 표시 요청 | Service Worker |
| 실제 표시 방식 | 브라우저와 운영체제 |
| 잠금 화면 내용 공개 | 사용자 설정과 운영체제 정책 |

이 구조를 이해하면 서버 로그에서 전송 성공을 확인했는데도 사용자가 알림을 보지 못한 상황을 더 정확하게 분석할 수 있습니다.

---

### 알림을 클릭하면 어떻게 페이지가 열릴까?

푸시 알림은 단순히 메시지를 보여주는 기능만 제공하는 것이 아닙니다.

사용자가 알림을 클릭하면 특정 화면으로 이동하도록 구현할 수 있습니다.

예를 들어 다음과 같은 Payload를 전송했습니다.

```json
{
  "notificationId": "notice-52",
  "title": "CS 스터디 새 공지",
  "body": "이번 주 모임 안내",
  "url": "/notices/52"
}
```

Service Worker는 알림을 생성하면서 URL을 저장할 수 있습니다.

```javascript
self.registration.showNotification(
  'CS 스터디 새 공지',
  {
    body: '이번 주 모임 안내',

    data: {
      url: '/notices/52',
    },
  }
);
```

여기서 중요한 부분은 다음과 같습니다.

```javascript
data: {
  url: '/notices/52',
}
```

이 값은 알림 객체에 연결되는 데이터입니다.

사용자가 알림을 클릭하면 Service Worker에서 해당 값을 조회할 수 있습니다.

---

### notificationclick 이벤트 구현

이제 실제 클릭 처리 코드를 작성하겠습니다.

```javascript
// sw.js

self.addEventListener('notificationclick', event => {
  event.notification.close();

  event.waitUntil(
    (async () => {
      const rawUrl =
        event.notification.data?.url || '/notices';

      const targetUrl = new URL(
        rawUrl,
        self.location.origin
      );

      if (targetUrl.origin !== self.location.origin) {
        return;
      }

      const windowClients = await clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        const currentUrl = new URL(client.url);

        if (
          currentUrl.origin === targetUrl.origin &&
          currentUrl.pathname === targetUrl.pathname
        ) {
          await client.focus();

          return;
        }
      }

      await clients.openWindow(targetUrl.href);
    })()
  );
});
```

여기서 중요한 부분을 살펴보겠습니다.

#### 알림 닫기

```javascript
event.notification.close();
```

사용자가 클릭한 알림을 닫습니다.

#### 알림에 저장한 URL 조회

```javascript
const rawUrl = event.notification.data?.url;
```

앞서 알림을 생성할 때 저장한 URL을 가져옵니다.

#### 기존 브라우저 창 확인

```javascript
clients.matchAll({
  type: 'window',
  includeUncontrolled: true,
});
```

현재 열려 있는 브라우저 창 중 관련된 창이 있는지 확인합니다.

이미 해당 페이지가 열려 있다면 기존 창에 포커스를 이동할 수 있습니다.

#### 새로운 창 열기

```javascript
clients.openWindow(targetUrl.href);
```

해당 페이지가 열려 있지 않다면 새로운 창이나 브라우징 컨텍스트에서 주소를 열도록 요청할 수 있습니다.

실제 동작은 브라우저와 운영체제 정책에 따라 달라질 수 있습니다.

이처럼 `notificationclick` 이벤트를 사용하면 사용자를 공지 상세 화면으로 이동시킬 수 있습니다.

---

### 알림 URL을 검증해야 하는 이유

앞선 코드에서는 URL의 Origin을 확인했습니다.

```javascript
if (targetUrl.origin !== self.location.origin) {
  return;
}
```

이 검증이 필요한 이유가 있습니다.

푸시 Payload에 포함된 URL을 아무런 검증 없이 열도록 구현하면 의도하지 않은 외부 사이트로 사용자를 이동시킬 수 있기 때문입니다.

예를 들어 다음과 같은 값이 전달되었다고 가정하겠습니다.

```json
{
  "url": "https://untrusted.example/phishing"
}
```

애플리케이션은 이러한 URL을 그대로 열지 않도록 제한해야 합니다.

따라서 실무에서는 가능한 한 다음과 같이 설계하는 것이 좋습니다.

**서버는 허용된 내부 경로만 전송합니다.**

**Service Worker는 동일한 Origin인지 검증합니다.**

**필요하다면 `/notices/{id}`처럼 허용된 경로 형식만 사용합니다.**

이렇게 하면 알림 클릭 기능을 악용한 비정상적인 외부 페이지 이동을 줄일 수 있습니다.

---

### 구조

### Spring Boot에서 Web Push 전송 구현하기

이제 프론트엔드의 구독 처리와 Service Worker 구현을 살펴보았습니다.

다음으로 Spring Boot에서 푸시 메시지를 전송하는 과정을 구현하겠습니다.

여기서는 Java Web Push 라이브러리를 사용하겠습니다.

대표적인 구현체로 `web-push-libs/webpush-java`가 있습니다.

이 라이브러리는 Java에서 Web Push 메시지를 구성하고 암호화한 뒤 푸시 서비스로 HTTP 요청을 전송할 수 있도록 지원합니다.

아래 예제에서는 라이브러리의 `5.1.2` 버전 API를 기준으로 작성합니다.

이 버전은 라이브러리의 사용 예시와 API를 확인하기 위해 선택한 버전이며, 현재 프로젝트에 도입할 때는 Java 버전과 의존성 호환성, 유지보수 및 보안 상태를 별도로 검증해야 합니다.

---

### 1. Gradle 의존성 추가

Spring Boot 프로젝트의 `build.gradle`에 다음 의존성을 추가할 수 있습니다.

```groovy
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'

    implementation 'org.springframework.boot:spring-boot-starter-validation'

    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'

    implementation 'nl.martijndwars:web-push:5.1.2'
}
```

여기서 Web Push 라이브러리는 다음 역할을 수행합니다.

```text
PushSubscription 정보 사용
          |
          v
Payload 암호화
          |
          v
VAPID 인증 정보 생성
          |
          v
Push Service로 HTTP 요청 전송
          |
          v
HTTP 응답 수신
```

실제로 푸시 서비스를 직접 구현할 필요는 없습니다.

라이브러리를 이용하면 표준 Web Push 메시지 전송에 필요한 여러 작업을 처리할 수 있습니다.

---

### 2. VAPID 키 준비

Web Push를 사용하려면 애플리케이션 서버의 VAPID 키 쌍이 필요합니다.

키는 다음 두 가지로 구성됩니다.

```text
VAPID_PUBLIC_KEY
```

```text
VAPID_PRIVATE_KEY
```

공개키는 브라우저가 구독을 생성할 때 사용합니다.

개인키는 서버가 푸시 요청을 인증할 때 사용합니다.

개인키는 클라이언트에 전달해서는 안 됩니다.

또한 소스 코드에 직접 포함하거나 공개 저장소에 커밋해서는 안 됩니다.

운영 환경에서는 Secret 관리 시스템이나 안전한 환경 변수 관리 방식을 사용하는 것이 적절합니다.

예제에서는 다음 환경 변수가 준비되어 있다고 가정하겠습니다.

```dotenv
VAPID_PUBLIC_KEY=YOUR_VAPID_PUBLIC_KEY

VAPID_PRIVATE_KEY=YOUR_VAPID_PRIVATE_KEY

VAPID_SUBJECT=mailto:push@example.com
```

`VAPID_SUBJECT`는 애플리케이션 서버를 식별하기 위한 연락처 정보를 나타냅니다.

실제 사용할 때는 적절한 값으로 구성해야 합니다.

---

### 3. Spring Boot 설정

`application.yml`을 다음과 같이 작성할 수 있습니다.

```yaml
webpush:
  vapid:
    public-key: ${VAPID_PUBLIC_KEY}
    private-key: ${VAPID_PRIVATE_KEY}
    subject: ${VAPID_SUBJECT}
```

Spring Boot는 해당 값을 환경 변수에서 읽어올 수 있습니다.

이제 PushService를 Spring Bean으로 등록하겠습니다.

```java
import java.security.GeneralSecurityException;
import java.security.Security;

import nl.martijndwars.webpush.PushService;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class WebPushConfig {

    @Bean
    public PushService pushService(
            @Value("${webpush.vapid.public-key}") String publicKey,
            @Value("${webpush.vapid.private-key}") String privateKey,
            @Value("${webpush.vapid.subject}") String subject
    ) throws GeneralSecurityException {

        if (Security.getProvider(
                BouncyCastleProvider.PROVIDER_NAME
        ) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }

        return new PushService(
                publicKey,
                privateKey,
                subject
        );
    }
}
```

이 코드에서는 애플리케이션 시작 시점에 PushService를 생성합니다.

라이브러리는 VAPID 키를 이용하여 푸시 서비스에 전송할 요청을 구성합니다.

여기서 중요한 점은 **PushService가 사용자 화면에 직접 알림을 표시하는 객체가 아니라는 것**입니다.

PushService는 브라우저의 구독 엔드포인트를 대상으로 푸시 서비스에 HTTP 요청을 전송합니다.

---

### 4. 구독 등록 API 구현

이제 브라우저에서 전달한 PushSubscription을 등록하는 API를 작성하겠습니다.

먼저 요청 DTO를 정의합니다.

```java
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record PushSubscriptionRequest(
        @NotBlank String endpoint,
        @Valid @NotNull Keys keys
) {

    public record Keys(
            @NotBlank String p256dh,
            @NotBlank String auth
    ) {
    }
}
```

이 DTO는 다음 JSON 구조를 받습니다.

```json
{
  "endpoint": "https://push.example.net/send/...",
  "keys": {
    "p256dh": "PUBLIC_KEY",
    "auth": "AUTH_SECRET"
  }
}
```

이제 Controller를 작성합니다.

```java
import java.security.Principal;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/push")
@Validated
public class PushSubscriptionController {

    private final PushSubscriptionService subscriptionService;
    private final String vapidPublicKey;

    public PushSubscriptionController(
            PushSubscriptionService subscriptionService,
            @Value("${webpush.vapid.public-key}") String vapidPublicKey
    ) {
        this.subscriptionService = subscriptionService;
        this.vapidPublicKey = vapidPublicKey;
    }

    @GetMapping("/public-key")
    public Map<String, String> publicKey() {
        return Map.of(
                "publicKey",
                vapidPublicKey
        );
    }

    @PostMapping("/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void register(
            Principal principal,
            @Valid @RequestBody PushSubscriptionRequest request
    ) {
        subscriptionService.register(
                principal.getName(),
                request
        );
    }
}
```

여기서 중요한 부분은 다음과 같습니다.

```java
principal.getName()
```

서버에서 인증된 사용자 정보를 기준으로 구독을 연결합니다.

사용자가 요청 본문에서 임의의 사용자 ID를 지정하도록 하지 않습니다.

또한 실제 서비스에서는 Spring Security를 이용하여 이 API를 인증된 사용자만 호출할 수 있도록 설정해야 합니다.

구독 등록 시에는 엔드포인트 형식, 공개키, 인증 비밀값의 유효성도 검증해야 합니다.

---

### 5. 구독 정보 저장 구조

데이터베이스에는 다음과 같은 형태로 저장할 수 있습니다.

```sql
CREATE TABLE push_subscriptions (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,

    user_id VARCHAR(100) NOT NULL,

    endpoint TEXT NOT NULL,

    endpoint_hash BINARY(32) NOT NULL,

    p256dh TEXT NOT NULL,

    auth_secret TEXT NOT NULL,

    status VARCHAR(20) NOT NULL,

    created_at DATETIME NOT NULL,

    updated_at DATETIME NOT NULL,

    UNIQUE KEY uk_push_endpoint_hash (endpoint_hash),

    INDEX idx_push_user_status (user_id, status)
);
```

각 컬럼의 역할은 다음과 같습니다.

| 컬럼 | 역할 |
|---|---|
| `id` | 내부 식별자 |
| `user_id` | 구독을 소유한 사용자 |
| `endpoint` | 푸시 서비스 전송 주소 |
| `endpoint_hash` | 엔드포인트의 중복 등록을 방지하기 위한 해시 |
| `p256dh` | 브라우저의 공개키 |
| `auth_secret` | 메시지 암호화 관련 비밀값 |
| `status` | 구독 활성 상태 |
| `created_at` | 최초 등록 시각 |
| `updated_at` | 최종 갱신 시각 |

여기서는 긴 Endpoint 문자열을 직접 인덱싱하기보다 해시를 이용하는 구조를 예시로 들었습니다.

해시는 SHA-256 등 적절한 해시 함수를 사용할 수 있습니다.

다만 해시가 같다는 사실만으로 원본 문자열을 확인할 필요가 전혀 없어지는 것은 아닙니다.

중요한 것은 중복 등록과 업데이트 정책을 명확히 정의하는 것입니다.

또한 `endpoint`는 외부 전송 주소인 동시에 구독을 식별하는 중요한 정보입니다.

따라서 일반적인 로그에 전체 값을 노출하지 않는 것이 좋습니다.

---

### 6. Spring Boot에서 푸시 메시지 전송하기

이제 실제 메시지 전송 코드를 살펴보겠습니다.

다음 값이 준비되었다고 가정하겠습니다.

```text
endpoint

p256dh

auth
```

전송할 메시지는 다음과 같습니다.

```json
{
  "notificationId": "notice-52",
  "title": "CS 스터디 새 공지",
  "body": "이번 주 모임 안내",
  "url": "/notices/52"
}
```

이제 Java 코드로 전송할 수 있습니다.

```java
import java.nio.charset.StandardCharsets;

import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import nl.martijndwars.webpush.Encoding;

import org.apache.http.HttpResponse;
import org.springframework.stereotype.Service;

@Service
public class WebPushSender {

    private final PushService pushService;

    public WebPushSender(PushService pushService) {
        this.pushService = pushService;
    }

    public int send(
            String endpoint,
            String p256dh,
            String auth,
            String payload
    ) throws Exception {

        Notification notification = new Notification(
                endpoint,
                p256dh,
                auth,
                payload.getBytes(StandardCharsets.UTF_8),
                3600
        );

        HttpResponse response = pushService.send(
                notification,
                Encoding.AES128GCM
        );

        return response
                .getStatusLine()
                .getStatusCode();
    }
}
```

이 예제에서 핵심은 다음과 같습니다.

```java
Notification notification = new Notification(
        endpoint,
        p256dh,
        auth,
        payload.getBytes(StandardCharsets.UTF_8),
        3600
);
```

구독 정보와 Payload를 이용해 Notification 객체를 생성합니다.

마지막 값인 `3600`은 TTL을 초 단위로 지정한 값입니다.

즉, 1시간입니다.

다음 코드에서는 푸시 서비스에 전송합니다.

```java
pushService.send(
        notification,
        Encoding.AES128GCM
);
```

라이브러리는 Payload를 암호화하고 인증 정보를 구성하여 푸시 서비스에 HTTP 요청을 전송합니다.

`send()`는 해당 HTTP 요청의 응답을 기다린 후 결과를 반환합니다.

따라서 이 코드는 푸시 전송 요청에 대한 동기식 호출입니다.

**하지만 해당 메서드가 반환되었다고 해서 사용자 화면에 알림이 표시되었다는 의미는 아닙니다.**

이 차이를 반드시 이해해야 합니다.

---

### 7. 외부 푸시 서비스의 HTTP 응답은 무엇을 의미할까?

푸시 서비스에 메시지를 전송하면 HTTP 응답을 받을 수 있습니다.

여기서 가장 중요한 질문이 있습니다.

**HTTP 2xx 응답이 반환되면 알림 전송에 성공한 것일까요?**

정확히는 어떤 단계에서 성공했는지를 구분해야 합니다.

예를 들어 다음과 같은 상황입니다.

```text
Spring Boot
    |
    | HTTP POST
    v
Push Service
    |
    | HTTP 201 또는 202 등 성공 응답
    v
Spring Boot
```

이 경우 확인할 수 있는 사실은 다음과 같습니다.

> 푸시 서비스가 메시지 전송 요청을 성공적으로 받아들였다.

하지만 다음 사실까지 확인된 것은 아닙니다.

```text
사용자 기기가 메시지를 수신했는가?

브라우저가 Service Worker를 실행했는가?

Service Worker가 showNotification을 호출했는가?

운영체제가 알림을 표시했는가?

사용자가 알림을 실제로 보았는가?
```

이 다섯 질문은 서로 다른 단계에 해당합니다.

푸시 서비스의 HTTP 성공 응답은 일반적으로 최종 화면 표시를 보장하지 않습니다.

Web Push 표준에서도 메시지 수락과 사용자 에이전트로의 전달은 구분됩니다.

---

### 전송 성공과 실제 표시 성공의 차이

알림 전달 과정을 단계별로 나누어 보겠습니다.

```mermaid
flowchart TD
    A["Spring Boot 알림 생성"]

    B["Push Service 전송 요청"]

    C["Push Service 요청 수락"]

    D["사용자 기기 전달"]

    E["Service Worker push 이벤트"]

    F["showNotification 호출"]

    G["운영체제 알림 처리"]

    H["화면 표시"]

    I["사용자 클릭"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
```

각 단계의 성공 여부를 구분하면 다음과 같습니다.

| 상태 | 의미 | 서버가 기본적으로 확인 가능한가? |
|---|---|---|
| 전송 요청 생성 | 서버가 알림을 준비함 | 가능 |
| Push Service 수락 | 푸시 서비스가 요청을 받아들임 | 가능 |
| 기기 메시지 수신 | 사용자 브라우저가 메시지를 받음 | 일반적으로 직접 확인 어려움 |
| Service Worker 실행 | 푸시 이벤트 처리 코드 실행 | 별도 추적 필요 |
| 알림 표시 요청 | Notifications API 호출 | 별도 추적 필요 |
| 운영체제 화면 표시 | 실제 알림이 화면에 나타남 | 일반적으로 직접 확인 어려움 |
| 사용자 클릭 | 사용자가 알림을 누름 | 별도 이벤트 수집 가능 |

여기서 중요한 것은 **표시 요청과 실제 표시도 다르다**는 점입니다.

Service Worker가 `showNotification()`을 정상적으로 호출했더라도 사용자 설정이나 운영체제 정책에 따라 화면 표시 결과는 달라질 수 있습니다.

따라서 운영 환경에서는 단순히 `SENT` 또는 `SUCCESS`라는 하나의 상태만으로 모든 전송 과정을 표현하지 않는 것이 좋습니다.

---

### 8. TTL이란?

푸시 메시지를 전송할 때는 TTL이라는 값을 지정할 수 있습니다.

TTL은 Time To Live의 약자입니다.

푸시 서비스가 메시지를 얼마 동안 보관할 수 있는지와 관련된 값입니다.

예를 들어 사용자의 스마트폰이 오프라인이라고 가정하겠습니다.

```text
Spring Boot
    |
    v
Push Service
    |
    X 사용자 기기 오프라인
```

푸시 서비스는 메시지를 즉시 전달하지 못할 수 있습니다.

이때 메시지의 TTL이 남아 있다면 푸시 서비스가 메시지를 일정 시간 보관하고 전달을 시도할 수 있습니다.

예를 들어 다음과 같습니다.

```text
TTL = 3600초

1시간 동안 메시지 전달 가능성 유지
```

사용자 기기가 해당 시간 안에 다시 연결되면 메시지가 전달될 수 있습니다.

반면 TTL이 지나면 메시지가 만료될 수 있습니다.

여기서 주의해야 할 점이 있습니다.

**TTL이 1시간이라고 해서 푸시 서비스가 반드시 1시간 동안 메시지를 보관하거나 반드시 전달한다는 의미는 아닙니다.**

푸시 서비스의 정책과 실제 연결 상태에 따라 더 일찍 만료될 수도 있습니다.

또한 TTL이 만료되면 더 이상 전달되지 않을 수 있습니다.

이 동작은 Web Push 표준인 RFC 8030에 정의되어 있습니다.

---

### TTL은 어떻게 결정해야 할까?

모든 알림에 동일한 TTL을 적용하는 것이 항상 적절한 것은 아닙니다.

예를 들어 다음과 같은 알림을 생각해 보겠습니다.

| 알림 종류 | 특성 | TTL 결정 시 고려사항 |
|---|---|---|
| 스터디 공지 | 일정 시간 후에도 유효할 수 있음 | 공지의 유효 기간 |
| 채팅 메시지 | 오래된 알림의 가치가 낮아질 수 있음 | 대화의 실시간성 |
| 선착순 이벤트 | 이벤트 종료 후 의미가 없을 수 있음 | 이벤트 종료 시각 |
| 예약 변경 | 사용자가 반드시 확인해야 할 수 있음 | 별도 조회·재확인 체계 |
| 보안 알림 | 중요도가 높음 | 전달 실패 시 대체 경로 |

예를 들어 선착순 쿠폰 이벤트가 이미 종료되었는데 몇 시간 뒤 알림이 도착한다면 사용자 경험이 좋지 않을 수 있습니다.

따라서 이벤트의 유효 기간을 고려해 TTL을 짧게 설정할 수 있습니다.

반면 스터디 공지는 일정 시간이 지난 뒤에도 확인할 가치가 있을 수 있습니다.

이 경우 상대적으로 긴 TTL을 고려할 수 있습니다.

다만 중요한 알림이라고 해서 TTL만 늘리면 전달을 보장할 수 있는 것은 아닙니다.

반드시 확인해야 하는 정보는 사용자가 나중에 서버에서 다시 조회할 수 있도록 저장하는 것이 좋습니다.

---

### 9. 알림 전송 실패는 어떻게 처리할까?

푸시 전송을 운영하다 보면 다양한 실패가 발생할 수 있습니다.

예를 들어 다음과 같은 HTTP 응답입니다.

```text
404 Not Found

410 Gone

429 Too Many Requests

500 Internal Server Error

503 Service Unavailable
```

각 응답은 서로 다른 대응이 필요할 수 있습니다.

| 상태 | 의미 | 일반적인 대응 |
|---|---|---|
| 2xx | 푸시 서비스가 요청을 성공적으로 처리 | 수락 상태 기록 |
| 400 | 잘못된 요청 또는 형식 | Payload·헤더·키 검증 |
| 401/403 | 인증 또는 권한 문제 | VAPID 설정 및 인증 정보 확인 |
| 404 | 구독이 만료되었거나 유효하지 않을 수 있음 | 구독 상태 확인 및 비활성화 검토 |
| 410 | 구독이 더 이상 유효하지 않을 수 있음 | 구독 비활성화 검토 |
| 429 | 요청 제한 | Retry-After 확인 및 재시도 |
| 5xx | 푸시 서비스 장애 가능성 | 지수 백오프 기반 재시도 |

여기서 특히 중요한 것은 `404`와 `410`입니다.

오래된 PushSubscription을 계속 사용하면 푸시 서비스에 불필요한 요청을 반복해서 보낼 수 있습니다.

따라서 구독이 더 이상 유효하지 않다는 응답을 받았다면 해당 구독을 비활성화하거나 정리하는 정책이 필요합니다.

다만 HTTP 상태 코드의 세부 의미는 푸시 서비스 구현에 따라 달라질 수 있으므로 제공자의 응답 정책도 함께 확인해야 합니다.

---

### 10. 사용자 기기가 오프라인인 경우

푸시 서비스는 사용자의 기기가 오프라인인 경우 메시지를 바로 전달하지 못할 수 있습니다.

예를 들어 다음 상황입니다.

```text
10:00

스터디 공지 등록
```

```text
10:01

사용자 스마트폰 오프라인
```

```text
10:30

사용자 스마트폰 온라인
```

TTL이 남아 있고 푸시 서비스가 메시지를 보관했다면 이후 전달될 수 있습니다.

반면 TTL이 이미 만료되었거나 푸시 서비스가 메시지를 더 이상 보관하지 않는다면 전달되지 않을 수 있습니다.

따라서 Web Push는 중요한 데이터의 유일한 저장소로 사용해서는 안 됩니다.

예를 들어 공지 알림이 전달되지 않았더라도 사용자가 앱에 접속했을 때 실제 공지 내용을 조회할 수 있어야 합니다.

이러한 이유로 다음 두 개념을 구분하는 것이 중요합니다.

**공지 데이터 저장**

서비스의 실제 데이터를 저장합니다.

**푸시 알림 전달**

사용자에게 새로운 정보가 있다는 사실을 알려줍니다.

푸시 알림은 사용자에게 정보를 전달하는 보조 수단이지, 공지 자체를 저장하는 시스템이 아닙니다.

---

### 실무에서의 활용

### Spring Boot에서 안정적인 푸시 알림 시스템 설계하기

지금까지 Web Push가 사용자 화면에 표시되는 과정을 살펴보았습니다.

하지만 운영 환경에서는 단순히 공지가 등록될 때 `PushService.send()`를 호출하는 방식만으로 충분하지 않을 수 있습니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
@Transactional
public void createNotice(CreateNoticeRequest request) {

    Notice notice = noticeRepository.save(
            Notice.create(request)
    );

    webPushSender.send(
            /* 구독 정보 */,
            /* 알림 데이터 */
    );
}
```

이 구조에서는 데이터베이스 트랜잭션 안에서 외부 푸시 서비스를 호출할 수 있습니다.

여기에는 여러 문제가 있습니다.

첫 번째는 외부 서비스의 응답을 기다리는 동안 트랜잭션이 길어질 수 있다는 점입니다.

두 번째는 푸시 메시지가 먼저 전송되었지만 이후 DB 트랜잭션이 롤백될 수 있다는 점입니다.

세 번째는 DB 저장에는 성공했지만 푸시 전송 과정에서 장애가 발생했을 때 후속 처리가 복잡해질 수 있다는 점입니다.

따라서 실제 운영에서는 알림 이벤트의 저장과 외부 푸시 전송을 분리하는 구조를 고려할 수 있습니다.

---

### 1. Transactional Outbox를 활용한 알림 이벤트 처리

Transactional Outbox는 비즈니스 데이터 변경과 후속 이벤트 저장을 같은 데이터베이스 트랜잭션으로 처리하는 방식입니다.

예를 들어 공지를 등록할 때 다음 두 작업을 함께 수행합니다.

```text
공지 저장

+

알림 전송 이벤트 저장
```

이 두 작업을 하나의 DB 트랜잭션으로 처리합니다.

```mermaid
flowchart TD
    A["공지 등록 요청"]

    B["Spring Boot"]

    C["DB Transaction"]

    D["Notice 저장"]

    E["Notification Outbox 저장"]

    F["Commit"]

    G["Outbox Worker"]

    H["구독 정보 조회"]

    I["Push Service 전송"]

    A --> B
    B --> C

    C --> D
    C --> E

    D --> F
    E --> F

    F --> G
    G --> H
    H --> I
```

이 구조의 장점은 공지 저장과 알림 이벤트 기록 사이의 일관성을 확보할 수 있다는 점입니다.

예를 들어 공지가 저장되지 않았는데 알림 이벤트만 기록되는 문제를 줄일 수 있습니다.

반대로 공지는 저장되었지만 알림 전송에 필요한 이벤트가 누락되는 문제도 줄일 수 있습니다.

다만 Outbox에 이벤트를 저장했다고 해서 외부 푸시 메시지가 정확히 한 번 전달되는 것은 아닙니다.

Worker 장애나 재시도 과정에서 중복 전송이 발생할 수 있기 때문입니다.

따라서 멱등성과 중복 처리 정책이 필요합니다.

---

### 2. 푸시 알림 발송 상태를 단계별로 관리하기

운영 환경에서는 알림 하나에 대해 다음과 같은 상태를 관리할 수 있습니다.

```text
PENDING
   |
   v
PROCESSING
   |
   v
ACCEPTED
```

실패 시에는 다음과 같은 상태를 사용할 수 있습니다.

```text
RETRY_REQUIRED

INVALID_SUBSCRIPTION

FAILED
```

각 상태의 의미는 다음과 같습니다.

| 상태 | 의미 |
|---|---|
| `PENDING` | 전송 대기 |
| `PROCESSING` | 전송 처리 중 |
| `ACCEPTED` | 푸시 서비스가 요청 수락 |
| `RETRY_REQUIRED` | 재시도가 필요한 실패 |
| `INVALID_SUBSCRIPTION` | 더 이상 사용할 수 없는 구독 |
| `FAILED` | 정책상 재시도를 중단한 실패 |

여기서 `ACCEPTED`라는 이름을 사용한 이유가 있습니다.

**서버가 확인한 사실은 푸시 서비스의 요청 수락이기 때문입니다.**

`DELIVERED`나 `DISPLAYED`라고 기록하면 실제 기기 수신 또는 화면 표시까지 확인한 것처럼 오해할 수 있습니다.

따라서 운영 상태는 관측 가능한 단계에 맞게 설계하는 것이 좋습니다.

---

### 3. 중복 알림 방지

비동기 Worker를 사용하면 동일한 메시지가 두 번 전송될 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
Worker A

푸시 서비스에 전송
       |
       v
성공 응답 수신
       |
       v
상태 저장 전 장애 발생
```

DB에는 아직 전송 성공 상태가 기록되지 않았습니다.

이후 Worker B가 같은 이벤트를 다시 처리할 수 있습니다.

```text
Worker B

동일 이벤트 조회
       |
       v
푸시 메시지 재전송
```

이 경우 사용자는 같은 공지 알림을 두 번 받을 수 있습니다.

이를 줄이기 위해 알림마다 식별자를 부여할 수 있습니다.

예를 들어 다음과 같습니다.

```json
{
  "notificationId": "study-10-notice-52",
  "title": "CS 스터디 새 공지",
  "body": "이번 주 모임 안내"
}
```

Service Worker에서는 해당 식별자를 알림의 `tag`로 사용할 수 있습니다.

```javascript
self.registration.showNotification(title, {
  body,
  tag: data.notificationId,
});
```

지원되는 브라우저에서는 동일한 `tag`를 가진 알림을 교체하는 데 활용할 수 있습니다.

하지만 이것이 모든 상황에서 네트워크 전송을 정확히 한 번으로 만드는 것은 아닙니다.

따라서 백엔드에서도 알림 이벤트와 구독 단위의 중복 처리 정책을 관리하는 것이 좋습니다.

---

### 4. 푸시 알림을 사용자 알림함과 분리해서 생각하기

실무에서 특히 유용한 설계입니다.

사용자 알림은 다음 두 가지로 구분할 수 있습니다.

**서비스 내부 알림 기록**

사용자가 확인해야 할 알림 내용을 데이터베이스에 저장합니다.

**외부 푸시 알림**

사용자의 기기에 새로운 알림이 존재한다는 사실을 전달합니다.

예를 들어 다음과 같은 구조입니다.

```mermaid
flowchart TD
    A["공지 등록"]

    B["Notification 생성"]

    C["Database 저장"]

    D["Web Push 이벤트"]

    E["Push Service"]

    F["사용자 기기"]

    G["알림 센터 API"]

    H["사용자 알림함"]

    A --> B
    B --> C

    C --> D
    D --> E
    E --> F

    C --> G
    G --> H
```

이렇게 하면 Web Push 전송에 실패하더라도 사용자는 서비스 내부 알림함에서 새로운 공지를 확인할 수 있습니다.

예를 들어 다음 API를 제공할 수 있습니다.

```http
GET /api/notifications
```

응답은 다음과 같습니다.

```json
[
  {
    "id": 1001,
    "type": "STUDY_NOTICE",
    "title": "CS 스터디 새 공지",
    "body": "이번 주 모임 안내",
    "read": false,
    "targetUrl": "/notices/52"
  }
]
```

이 구조에서는 Web Push가 사용자에게 정보를 알려주는 역할을 수행하고, 실제 알림 데이터는 백엔드에서 관리합니다.

푸시 전송의 불확실성을 고려할 때 중요한 설계입니다.

---

### 5. 사용자별 알림 수신 정책 관리

모든 사용자에게 모든 알림을 전송하는 것이 적절하지 않을 수 있습니다.

예를 들어 다음과 같은 알림이 있습니다.

```text
스터디 공지

댓글 등록

멘션

일정 변경

마케팅 이벤트
```

사용자는 특정 유형의 알림만 받고 싶을 수 있습니다.

따라서 다음과 같은 정책 테이블을 고려할 수 있습니다.

| 사용자 | 공지 알림 | 댓글 알림 | 마케팅 알림 |
|---|---|---|---|
| A | 허용 | 허용 | 거부 |
| B | 허용 | 거부 | 거부 |
| C | 거부 | 허용 | 허용 |

중요한 점은 브라우저의 알림 권한과 서비스 내부 알림 설정이 서로 다르다는 것입니다.

**브라우저 알림 권한**

브라우저와 운영체제가 알림 표시를 허용하는지 결정합니다.

**서비스 알림 정책**

어떤 유형의 알림을 해당 사용자에게 전송할지 결정합니다.

따라서 브라우저에서 알림 권한을 허용했다고 해서 모든 유형의 메시지를 무조건 전송해야 하는 것은 아닙니다.

---

### 6. 구독 만료와 재등록 처리

PushSubscription은 영구적으로 유효하지 않을 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
사용자가 알림 구독 해제

브라우저 데이터 삭제

구독 만료

브라우저 정책에 따른 구독 변경
```

이러한 상황에서는 기존 구독이 더 이상 유효하지 않을 수 있습니다.

따라서 구독을 등록한 뒤 영원히 그대로 사용하는 구조는 적절하지 않습니다.

다음과 같은 정책을 고려할 수 있습니다.

```text
사용자 로그인
       |
       v
현재 구독 상태 확인
       |
       v
기존 구독 존재 여부 확인
       |
       v
필요 시 구독 등록 또는 갱신
```

또한 전송 중 `404` 또는 `410`과 같이 구독이 유효하지 않음을 나타내는 응답을 받았다면 구독을 정리할 수 있습니다.

이렇게 하면 불필요한 전송 요청을 줄일 수 있습니다.

---

### 7. 푸시 서비스에 대한 재시도 정책

푸시 서비스를 호출하는 과정에서도 장애가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Connection Timeout

Read Timeout

HTTP 429

HTTP 503
```

이러한 실패를 모두 같은 방식으로 처리하면 문제가 발생할 수 있습니다.

예를 들어 `410 Gone`으로 인해 구독이 무효화된 상황에서 계속 재시도하는 것은 의미가 없습니다.

반면 일시적인 `503 Service Unavailable`은 재시도하면 성공할 가능성이 있습니다.

따라서 다음처럼 구분할 수 있습니다.

```text
전송 실패
    |
    v
실패 원인 확인
    |
    +-- 잘못된 구독
    |      |
    |      v
    |   구독 비활성화
    |
    +-- 일시적인 장애
    |      |
    |      v
    |   재시도 예약
    |
    +-- 잘못된 요청
           |
           v
        설정 또는 코드 수정
```

재시도는 일반적으로 지수 백오프(Exponential Backoff)와 Jitter를 적용하는 방법을 고려할 수 있습니다.

예를 들어 다음과 같습니다.

```text
1차 재시도

1초 이후
```

```text
2차 재시도

2초 이후
```

```text
3차 재시도

4초 이후
```

```text
4차 재시도

8초 이후
```

실제로는 여기에 무작위 지연을 추가하여 여러 Worker가 동시에 재시도하는 상황을 완화할 수 있습니다.

또한 `429` 응답에 `Retry-After`가 포함되어 있다면 해당 정보를 고려해야 합니다.

---

### 8. 대량 알림 전송 시 부하 관리

스터디원이 10명인 서비스와 사용자가 100만 명인 서비스는 알림 전송 구조가 달라질 수 있습니다.

예를 들어 한 명의 사용자가 공지를 등록했을 때 구독자가 10만 명이라고 가정하겠습니다.

```text
공지 등록
    |
    v
10만 개 구독 조회
    |
    v
10만 개 푸시 전송 요청
```

이를 하나의 HTTP 요청 처리 스레드에서 모두 수행하는 것은 적절하지 않을 수 있습니다.

사용자의 공지 등록 요청이 오래 걸릴 수 있기 때문입니다.

따라서 실제 서비스에서는 다음과 같은 구조를 고려할 수 있습니다.

```mermaid
flowchart TD
    A["공지 등록"]

    B["Spring Boot"]

    C["Database"]

    D["Outbox"]

    E["Message Queue"]

    F["Notification Worker 1"]

    G["Notification Worker 2"]

    H["Notification Worker N"]

    I["Push Service"]

    A --> B
    B --> C

    C --> D
    D --> E

    E --> F
    E --> G
    E --> H

    F --> I
    G --> I
    H --> I
```

이 구조에서는 공지 저장과 대량 알림 전송을 분리할 수 있습니다.

또한 Worker 수와 동시 전송 수를 조절할 수 있습니다.

다만 Worker를 무한정 늘리는 것은 적절하지 않습니다.

외부 푸시 서비스의 요청 제한과 네트워크 사용량, 재시도 폭증 등을 함께 고려해야 합니다.

---

### 9. 알림 전달 상태를 어떻게 추적할까?

서버 로그에 다음 메시지가 기록되었다고 가정하겠습니다.

```text
Push notification sent successfully.
```

이 로그만으로 사용자가 알림을 받았다고 판단해서는 안 됩니다.

어떤 단계의 성공인지를 명확하게 기록해야 합니다.

예를 들어 다음과 같이 구분할 수 있습니다.

```text
PUSH_REQUEST_CREATED
```

```text
PUSH_SERVICE_ACCEPTED
```

```text
PUSH_SERVICE_REJECTED
```

```text
SUBSCRIPTION_INVALIDATED
```

또한 Service Worker에서 별도의 이벤트를 서버로 전달하는 구조를 설계할 수도 있습니다.

예를 들어 다음과 같습니다.

```javascript
await fetch('/api/notifications/ack', {
  method: 'POST',

  headers: {
    'Content-Type': 'application/json',
  },

  body: JSON.stringify({
    notificationId: data.notificationId,
    event: 'PUSH_HANDLER_EXECUTED',
  }),
});
```

하지만 이 방식에도 주의해야 할 점이 있습니다.

Service Worker는 백그라운드 실행 환경의 제한을 받습니다.

네트워크 요청이 실패하거나 브라우저가 작업을 종료할 수도 있습니다.

따라서 ACK가 도착하지 않았다고 해서 반드시 메시지를 수신하지 못했다고 단정할 수는 없습니다.

또한 ACK가 도착했다고 해서 사용자가 실제로 알림 배너를 보았다는 사실까지 증명되는 것은 아닙니다.

즉, 추적 상태는 다음과 같이 이해해야 합니다.

**서비스가 실제로 관측한 사실까지만 확정적으로 기록해야 합니다.**

---

### 10. 푸시 알림 보안

PushSubscription의 `endpoint`는 단순한 공개 주소로 취급해서는 안 됩니다.

브라우저의 특정 구독에 메시지를 전달하는 데 사용되는 중요한 정보이기 때문입니다.

또한 `p256dh`와 `auth` 역시 Web Push 메시지 암호화에 사용하는 정보입니다.

따라서 다음과 같은 보안 정책을 고려해야 합니다.

| 대상 | 보안 고려사항 |
|---|---|
| VAPID Private Key | 서버에서 안전하게 보관 |
| PushSubscription | 인증된 사용자와 연결 |
| Endpoint | 불필요한 로그 노출 방지 |
| 구독 등록 API | 인증과 CSRF 등 요청 검증 |
| 푸시 전송 URL | SSRF 방지를 위한 대상 제한 |
| Payload | 민감한 개인정보 최소화 |
| 알림 클릭 URL | 허용된 경로 검증 |
| 운영 로그 | 인증 정보와 구독 식별자 마스킹 |

특히 중요한 항목은 **SSRF(Server-Side Request Forgery)**입니다.

백엔드가 클라이언트에서 전달받은 `endpoint`를 저장하고 나중에 해당 주소로 HTTP 요청을 보내는 구조이기 때문입니다.

따라서 아무 URL이나 푸시 엔드포인트로 등록할 수 있도록 구현하면 위험할 수 있습니다.

실제 운영에서는 푸시 서비스 도메인과 HTTPS 여부를 검증하고, 외부 요청 대상에 대한 네트워크 정책을 적용하는 것이 좋습니다.

또한 알림 본문에 개인정보를 지나치게 포함하지 않는 것이 좋습니다.

Payload가 암호화되더라도 사용자 화면에 표시되는 순간 잠금 화면 미리보기 등을 통해 주변 사람에게 내용이 노출될 수 있기 때문입니다.

---

### 11. 알림 클릭과 사용자 행동 분석

푸시 알림은 발송 수뿐 아니라 실제 사용자 행동과 연결해서 분석할 수도 있습니다.

예를 들어 다음과 같은 지표를 수집할 수 있습니다.

```text
알림 발송 요청 수

푸시 서비스 수락 수

전송 실패 수

무효 구독 수

알림 클릭 수

공지 상세 화면 방문 수
```

하지만 이 지표들은 서로 다른 의미를 가집니다.

예를 들어 푸시 서비스 수락 수가 1만 건이라고 가정하겠습니다.

그중 알림 클릭 이벤트는 2천 건이었습니다.

이 경우 단순 계산상 다음과 같습니다.

```text
알림 클릭 이벤트 수 / 푸시 서비스 수락 수

= 2,000 / 10,000

= 20%
```

하지만 이 값을 정확한 알림 노출 대비 클릭률이라고 부르기는 어렵습니다.

실제로 화면에 표시된 알림의 수를 확인하지 못했을 수 있기 때문입니다.

따라서 지표의 정의를 명확하게 해야 합니다.

예를 들어 다음과 같이 구분할 수 있습니다.

**푸시 서비스 수락 대비 클릭 이벤트 비율**

서버가 관측한 수락 건수와 클릭 이벤트를 비교한 값입니다.

**실제 알림 노출 대비 클릭률**

실제 화면 노출을 확인할 수 있는 별도 측정 구조가 필요합니다.

Web Push에서는 후자를 정확히 측정하기 어려울 수 있습니다.

따라서 통계 지표를 설계할 때 관측 가능한 범위를 명확하게 정의해야 합니다.

---

### 12. 푸시 알림의 장애 원인을 단계별로 구분하기

운영 중 가장 자주 마주할 수 있는 상황을 생각해 보겠습니다.

> 서버 로그에는 전송 성공이라고 기록되었는데 사용자가 알림을 받지 못했습니다.

이때 단순히 PushService 코드만 확인해서는 충분하지 않습니다.

전체 흐름을 단계별로 분석해야 합니다.

#### 첫 번째: 구독 정보 확인

먼저 사용자의 활성 PushSubscription이 존재하는지 확인합니다.

```text
구독 정보가 존재하는가?

구독이 유효한가?

해당 사용자에게 연결되어 있는가?

알림 수신 설정이 허용되어 있는가?
```

#### 두 번째: Push Service 응답 확인

서버에서 실제로 어떤 HTTP 응답을 받았는지 확인합니다.

```text
2xx 응답인가?

404 또는 410인가?

429 또는 5xx인가?

전송 Timeout이 발생했는가?
```

#### 세 번째: 브라우저 수신 여부 확인

가능한 환경이라면 Service Worker의 `push` 이벤트가 실행되었는지 확인합니다.

```text
Service Worker가 등록되어 있는가?

PushSubscription이 유효한가?

push 이벤트가 발생했는가?
```

#### 네 번째: 알림 표시 요청 확인

Service Worker에서 `showNotification()`을 호출했는지 확인합니다.

```text
Payload 파싱에 성공했는가?

showNotification이 호출되었는가?

Promise가 정상적으로 처리되었는가?
```

#### 다섯 번째: 사용자 설정 확인

마지막으로 사용자 기기의 알림 설정을 확인합니다.

```text
브라우저 알림 권한 허용 여부

운영체제 알림 권한

집중 모드

잠금 화면 미리보기 설정

백그라운드 실행 제한
```

이러한 과정을 거치면 알림 전송 문제를 더 정확하게 구분할 수 있습니다.

---

### 푸시 알림 장애 분석 흐름

전체 장애 대응 과정을 다이어그램으로 정리해 보겠습니다.

```mermaid
flowchart TD
    A["사용자가 알림을 받지 못함"]

    B["활성 구독 정보 확인"]

    C{"구독 정보 존재?"}

    D["구독 재등록 확인"]

    E["Push Service 응답 확인"]

    F{"전송 요청 수락?"}

    G["HTTP 오류 분석"]

    H["Service Worker 실행 확인"]

    I{"push 이벤트 처리?"}

    J["브라우저 구독 및 수신 환경 확인"]

    K["showNotification 처리 확인"]

    L{"표시 요청 성공?"}

    M["Service Worker 오류 분석"]

    N["운영체제 알림 설정 확인"]

    O["추가 원인 조사"]

    A --> B
    B --> C

    C -->|"NO"| D
    C -->|"YES"| E

    E --> F

    F -->|"NO"| G
    F -->|"YES"| H

    H --> I

    I -->|"NO"| J
    I -->|"YES"| K

    K --> L

    L -->|"NO"| M
    L -->|"YES"| N

    N --> O
```

중요한 것은 장애가 발생했을 때 단순히 다음과 같이 판단하지 않는 것입니다.

> 서버에서 성공했으니 사용자 기기 문제입니다.

서버에서 관측한 성공이 어디까지인지를 먼저 확인해야 합니다.

그리고 다음 단계의 증거를 하나씩 확인해야 합니다.

이러한 접근은 푸시 알림뿐 아니라 이메일, 문자 메시지, 카카오 알림톡 등 외부 메시징 시스템에서도 유용하게 적용할 수 있습니다.

---

### 실무에서 반드시 구분해야 하는 핵심 개념

지금까지 살펴본 내용을 바탕으로 실무에서 혼동하기 쉬운 개념을 정리해 보겠습니다.

| 구분 | 잘못 이해하기 쉬운 내용 | 정확한 이해 |
|---|---|---|
| 푸시 전송 | 서버가 기기에 직접 HTTP 요청 | 서버는 푸시 서비스 엔드포인트로 요청 |
| PushSubscription | 사용자 ID와 동일 | 브라우저의 구독 정보 |
| VAPID | 메시지 암호화 키 | 애플리케이션 서버 인증 |
| `p256dh` | VAPID 공개키 | 구독자의 메시지 암호화 공개키 |
| PushService 성공 | 화면 표시 성공 | 푸시 서비스의 요청 수락 |
| Service Worker | 항상 실행되는 스레드 | 이벤트 기반 백그라운드 실행 환경 |
| `showNotification()` | 화면 표시를 직접 보장 | 브라우저에 알림 표시 요청 |
| TTL | 메시지 전달 보장 시간 | 푸시 서비스의 보관·전달 시도 기간 관련 값 |
| 푸시 알림 | 실제 데이터 저장소 | 사용자에게 새로운 정보를 알려주는 전달 수단 |
| 푸시 클릭 | 모든 알림 수신의 증거 | 사용자가 수행한 별도 상호작용 |

이 구분을 명확하게 이해하면 푸시 알림 시스템을 설계하고 운영하는 과정에서 잘못된 가정을 줄일 수 있습니다.

---

### 정리

웹 푸시 알림은 서버에서 데이터를 전송한다고 해서 곧바로 사용자 화면에 표시되는 기능이 아닙니다.

그 사이에는 여러 구성요소가 존재합니다.

먼저 사용자는 브라우저에서 알림 권한을 허용하고 푸시 구독을 생성해야 합니다.

이때 브라우저는 `PushManager.subscribe()`를 사용하여 PushSubscription을 생성할 수 있습니다.

PushSubscription에는 다음과 같은 값이 포함됩니다.

```text
endpoint

p256dh

auth
```

`endpoint`는 푸시 서비스에서 발급한 전송 주소입니다.

`p256dh`와 `auth`는 메시지 암호화에 사용되는 정보입니다.

브라우저에서 생성한 구독 정보는 프론트엔드를 통해 Spring Boot 서버에 등록됩니다.

이후 스터디 리더가 새로운 공지를 등록하면 Spring Boot 서버는 알림을 받을 사용자와 활성 구독 정보를 조회합니다.

그리고 제목과 본문, 클릭 URL을 포함한 Payload를 생성합니다.

```json
{
  "notificationId": "notice-52",
  "title": "CS 스터디 새 공지",
  "body": "이번 주 모임 안내",
  "url": "/notices/52"
}
```

서버는 Web Push 라이브러리를 이용하여 Payload를 암호화하고 푸시 서비스에 HTTP 요청을 전송합니다.

이때 VAPID는 애플리케이션 서버를 인증하는 역할을 수행합니다.

푸시 서비스가 전송 요청을 성공적으로 수락하면 서버는 성공 응답을 받을 수 있습니다.

하지만 여기서 중요한 사실이 있습니다.

**푸시 서비스의 성공 응답은 사용자 화면에 알림이 표시되었다는 사실을 보장하지 않습니다.**

푸시 서비스는 사용자 기기로 메시지를 전달해야 합니다.

기기가 오프라인이면 TTL과 푸시 서비스 정책에 따라 메시지가 지연되거나 만료될 수 있습니다.

기기가 메시지를 수신하면 브라우저는 등록된 Service Worker에 `push` 이벤트를 전달할 수 있습니다.

Service Worker는 Payload를 읽고 `showNotification()`을 호출하여 알림 표시를 요청합니다.

그다음 브라우저와 운영체제가 사용자의 알림 설정에 따라 실제 화면 표시를 처리합니다.

또한 사용자가 알림을 클릭하면 `notificationclick` 이벤트가 발생하고, Service Worker는 저장된 URL을 이용하여 공지 상세 화면을 열도록 요청할 수 있습니다.

전체 흐름을 정리하면 다음과 같습니다.

```text
사용자 알림 권한 허용
          |
          v
PushSubscription 생성
          |
          v
Spring Boot에 구독 등록
          |
          v
공지 등록 이벤트 발생
          |
          v
알림 대상 사용자 조회
          |
          v
PushSubscription 조회
          |
          v
Payload 생성 및 암호화
          |
          v
Push Service 전송 요청
          |
          v
Push Service 요청 수락
          |
          v
사용자 기기 전달 시도
          |
          v
브라우저 Push 수신
          |
          v
Service Worker 실행
          |
          v
showNotification 호출
          |
          v
운영체제 알림 처리
          |
          v
사용자 화면 표시
          |
          v
사용자 알림 클릭
          |
          v
공지 상세 화면 이동
```

실제 운영 환경에서는 이 흐름을 하나의 성공 또는 실패 상태로만 관리하지 않는 것이 좋습니다.

서버가 확인할 수 있는 것은 기본적으로 푸시 서비스의 전송 요청 처리 결과입니다.

기기 수신이나 실제 화면 표시는 별도의 단계입니다.

따라서 문제가 발생했을 때는 다음 세 가지 관점에서 원인을 구분해야 합니다.

**첫 번째는 서버입니다.**

알림 대상과 Payload가 정상적으로 생성되었는지, 푸시 서비스의 HTTP 응답이 무엇인지 확인합니다.

**두 번째는 브라우저와 Service Worker입니다.**

구독이 유효한지, `push` 이벤트가 발생했는지, `showNotification()`이 호출되었는지 확인합니다.

**세 번째는 운영체제와 사용자 설정입니다.**

알림 권한과 집중 모드, 잠금 화면 미리보기 등 실제 표시 조건을 확인합니다.

또한 안정적인 운영을 위해 다음 구조를 고려할 수 있습니다.

```text
Notification Database

Transactional Outbox

Message Queue

Notification Worker

Retry Policy

Subscription Lifecycle Management

Delivery Metrics
```

이렇게 하면 푸시 전송 실패에 대응하고, 사용자별 구독을 관리하며, 대량 알림 전송에 필요한 확장성을 확보하는 데 도움이 됩니다.

다만 푸시 알림을 중요한 데이터의 유일한 전달 수단으로 사용해서는 안 됩니다.

푸시 메시지는 다양한 이유로 전달되지 않을 수 있기 때문입니다.

따라서 공지나 중요한 사용자 알림은 데이터베이스에 저장하고, Web Push는 해당 정보를 사용자에게 알려주는 보조 전달 수단으로 사용하는 것이 적절합니다.

결국 웹 푸시 알림을 이해할 때 가장 중요한 것은 다음과 같습니다.

**서버가 메시지를 생성하는 단계, 푸시 서비스가 전달하는 단계, 브라우저가 메시지를 처리하는 단계, 운영체제가 알림을 표시하는 단계는 서로 다른 책임을 가진다.**

각 단계의 책임을 구분해야 안정적인 알림 시스템을 설계하고 장애의 원인을 정확하게 분석할 수 있습니다.

#### 한 줄 요약

**웹 푸시 알림은 브라우저가 생성한 PushSubscription을 서버에 등록하고, Spring Boot가 암호화된 메시지를 외부 푸시 서비스로 전송하면, 브라우저의 Service Worker가 이를 수신하여 Notifications API로 알림 표시를 요청하고 운영체제가 사용자 설정에 따라 화면에 표시하는 구조이다. 서버의 전송 성공은 푸시 서비스의 요청 수락을 의미하며 실제 기기 수신과 화면 표시를 보장하지 않는다.**
