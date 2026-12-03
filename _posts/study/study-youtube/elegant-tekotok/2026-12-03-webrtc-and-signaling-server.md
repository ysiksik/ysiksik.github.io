---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: WebRTC와 Signaling Server
date: '2026-12-03 00:00:00 +0900'
categories:
    - elegant-tekotok
comments: true

---

# WebRTC와 Signaling Server
[https://youtu.be/cXRyDRGg1ao?si=Vy2umCo_YY9sH7Pi](https://youtu.be/cXRyDRGg1ao?si=Vy2umCo_YY9sH7Pi)

# WebRTC와 Signaling Server
* toc
{:toc}

---


### WebRTC와 Signaling Server 완벽 이해 - STUN, TURN, SDP, ICE부터 Spring Boot STOMP 구현까지

실시간 화상회의나 음성 통화 서비스를 개발한다고 가정해 보겠습니다.

일반적인 웹 서비스에서는 클라이언트가 서버에 요청을 보내고, 서버가 처리 결과를 반환합니다.

예를 들어 REST API를 이용해 게시글을 조회하거나 상품을 주문할 때는 다음과 같은 구조를 사용합니다.

```text
Client
   |
   | HTTP Request
   v
Server
   |
   | HTTP Response
   v
Client
```

하지만 실시간 화상회의에서는 조금 다른 요구사항이 존재합니다.

사용자 A가 카메라로 촬영한 영상을 사용자 B에게 지속적으로 전달해야 합니다.

사용자 B 역시 자신의 음성과 영상을 사용자 A에게 전달해야 합니다.

이러한 데이터를 모두 중앙 서버를 통해 전달한다고 가정해 보겠습니다.

```text
사용자 A
   |
   | 영상 및 음성 데이터
   v
중앙 서버
   |
   | 영상 및 음성 데이터
   v
사용자 B
```

이 구조에서는 서버가 미디어 데이터를 수신하고 다시 전달해야 합니다.

따라서 사용자 수와 통화량이 증가할수록 서버에서 처리해야 하는 네트워크 트래픽도 증가할 수 있습니다.

또한 영상과 음성은 실시간성이 중요하므로 지연 시간을 최소화해야 합니다.

그렇다면 중앙 서버를 거치지 않고 두 사용자 사이에서 직접 데이터를 교환할 수는 없을까요?

이를 가능하게 하는 기술 중 하나가 **WebRTC(Web Real-Time Communication)**입니다.

WebRTC를 활용하면 브라우저와 브라우저 사이에서 실시간으로 음성, 영상, 일반 데이터를 교환할 수 있습니다.

대표적으로 다음과 같은 기능을 구현할 수 있습니다.

- 실시간 화상채팅
- 음성 통화
- 화면 공유
- 원격 지원
- 브라우저 간 파일 전송
- 실시간 데이터 통신

그런데 여기에는 한 가지 중요한 문제가 있습니다.

**서로 다른 네트워크에 존재하는 두 브라우저는 어떻게 상대방의 주소를 알아내고 직접 연결할 수 있을까요?**

실제로 사용자 A와 사용자 B가 서로 다른 인터넷 공유기를 사용하고 있다면 각각의 사설 IP 주소만으로는 통신하기 어렵습니다.

또한 두 브라우저가 어떤 코덱을 지원하는지, 어떤 네트워크 경로로 연결할 수 있는지 알아야 합니다.

이 문제를 해결하기 위해 WebRTC에서는 여러 기술을 함께 사용합니다.

대표적인 기술이 다음과 같습니다.

- STUN
- TURN
- SDP
- ICE
- Signaling Server

이번 글에서는 각 기술이 왜 필요한지부터 시작하여 실제 연결 과정과 Spring Boot 기반 Signaling Server 구현 방법까지 살펴보겠습니다.

특히 **Spring WebSocket, STOMP, SockJS, SimpMessagingTemplate을 이용한 메시지 중계 구조**를 중심으로 설명합니다.

---

### 개념

#### WebRTC란?

WebRTC는 Web Real-Time Communication의 약자입니다.

웹 브라우저나 애플리케이션 사이에서 실시간으로 음성, 영상, 데이터를 교환할 수 있도록 지원하는 기술입니다.

가장 큰 특징은 가능한 경우 두 사용자 사이에 직접 통신 경로를 구성할 수 있다는 점입니다.

이를 P2P(Peer-to-Peer) 통신이라고 합니다.

```mermaid
flowchart LR
    A["사용자 A<br/>Browser"]
    B["사용자 B<br/>Browser"]

    A <-->|"Audio / Video"| B
```

두 사용자가 직접 연결된다면 영상과 음성을 전달하기 위해 중앙 미디어 서버를 거칠 필요가 없습니다.

하지만 WebRTC가 반드시 P2P로만 통신한다는 의미는 아닙니다.

네트워크 환경에 따라 TURN 서버를 통해 미디어를 중계할 수 있으며, 다자간 화상회의에서는 SFU와 같은 미디어 서버를 사용하기도 합니다.

따라서 WebRTC는 다음과 같이 이해하는 것이 정확합니다.

**WebRTC는 실시간 미디어와 데이터를 교환하기 위한 기술이며, 네트워크 환경에 따라 직접 연결 또는 서버를 경유하는 연결을 사용할 수 있습니다.**

#### WebRTC의 주요 API

브라우저에서는 대표적으로 다음 API를 사용합니다.

| API | 역할 |
|---|---|
| `getUserMedia()` | 카메라와 마이크에 접근 |
| `RTCPeerConnection` | 상대방과의 연결 및 미디어 전송 관리 |
| `RTCDataChannel` | 일반 데이터 송수신 |

예를 들어 카메라와 마이크에 접근하려면 다음과 같이 작성할 수 있습니다.

```javascript
const stream = await navigator.mediaDevices.getUserMedia({
    video: true,
    audio: true
});
```

사용자가 권한을 허용하면 미디어 스트림을 얻을 수 있습니다.

이후 해당 스트림을 `RTCPeerConnection`에 추가하면 다른 사용자에게 전달할 수 있습니다.

다만 카메라와 마이크 접근은 일반적으로 HTTPS 환경에서 허용됩니다. 로컬 개발 환경에서는 `localhost`가 예외적으로 허용될 수 있습니다.

---

### 왜 사용하는가?

#### 1. 실시간 통신의 지연 시간을 줄이기 위해

일반적인 서버 중계 구조에서는 모든 미디어 데이터가 중앙 서버를 경유할 수 있습니다.

```mermaid
flowchart LR
    A["사용자 A"] --> S["중앙 서버"]
    S --> B["사용자 B"]
```

반면 직접 연결이 가능한 WebRTC 환경에서는 다음과 같은 구조를 사용할 수 있습니다.

```mermaid
flowchart LR
    A["사용자 A"] <-->|"미디어 데이터"| B["사용자 B"]

    A -.->|"연결 정보"| S["Signaling Server"]
    B -.->|"연결 정보"| S
```

이때 Signaling Server는 실제 영상 데이터를 전달하는 서버가 아닙니다.

두 사용자가 연결하기 위해 필요한 정보를 전달하는 역할을 합니다.

실제 미디어는 별도의 WebRTC 연결 경로로 전달됩니다.

따라서 중앙 서버의 미디어 중계 부담을 줄일 수 있습니다.

다만 직접 연결이 항상 더 빠르다는 보장은 없습니다.

네트워크 경로와 품질, 피어 간 거리, 혼잡 상태에 따라 성능이 달라질 수 있습니다.

#### 2. 브라우저에서 별도의 플러그인 없이 사용하기 위해

WebRTC는 주요 웹 브라우저에서 제공하는 표준 API를 사용합니다.

따라서 사용자가 별도의 화상통화 프로그램이나 브라우저 플러그인을 설치하지 않아도 관련 기능을 사용할 수 있습니다.

예를 들어 웹 서비스에서 화상통화 버튼을 누르면 브라우저의 카메라와 마이크 권한을 요청한 뒤 통화를 시작할 수 있습니다.

#### 3. 암호화된 미디어 통신을 제공하기 위해

WebRTC는 보안을 고려한 미디어 전송 방식을 사용합니다.

대표적으로 SRTP(Secure Real-time Transport Protocol)를 활용합니다.

SRTP는 실시간 미디어를 보호하기 위한 프로토콜입니다.

또한 DTLS-SRTP를 이용한 키 협상 등이 사용됩니다.

```text
Audio / Video
     |
     v
RTP 기반 미디어 처리
     |
     v
SRTP 보호
     |
     v
네트워크 전송
```

다만 SRTP를 사용한다고 해서 서비스 전체에서 무조건 완전한 종단 간 암호화가 보장되는 것은 아닙니다.

중간에 미디어 서버가 존재하는 구조에서는 해당 서버가 어떤 역할을 수행하는지에 따라 보안 경계가 달라질 수 있습니다.

---

### WebRTC의 주요 특징

WebRTC를 이해할 때는 다음 세 가지 특성을 기억하면 좋습니다.

| 특징 | 설명 |
|---|---|
| P2P 통신 지원 | 가능한 경우 사용자 간 직접 연결 |
| 실시간 데이터 전송 | UDP를 우선 활용하고 다양한 네트워크 경로 지원 |
| 브라우저 API 제공 | 별도 플러그인 없이 음성·영상 통신 구현 |

여기서 UDP를 사용한다는 점을 조금 더 살펴보겠습니다.

#### UDP가 실시간 통신에 유리한 이유

TCP는 신뢰성 있는 바이트 스트림을 제공하는 전송 프로토콜입니다.

데이터의 순서를 보장하고 손실된 데이터를 재전송합니다.

반면 UDP는 데이터그램을 전송하는 방식이며, TCP와 같은 순서 보장이나 재전송 기능을 프로토콜 자체에서 제공하지 않습니다.

실시간 영상에서는 일부 데이터가 늦게 도착하면 이미 화면에 표시할 시점이 지나버릴 수 있습니다.

따라서 미디어 전송에서는 지연 시간을 줄이는 것이 중요합니다.

WebRTC는 이러한 특성을 고려해 일반적으로 UDP 기반 미디어 전송을 우선 활용합니다.

하지만 단순히 UDP만 사용하고 패킷 손실은 모두 무시하는 구조는 아닙니다.

WebRTC에는 혼잡 제어와 손실 복구를 위한 다양한 메커니즘이 포함되어 있습니다.

또한 네트워크에서 UDP가 차단된 경우에는 TCP나 TLS 기반 중계 경로를 사용할 수도 있습니다.

---

### WebRTC의 전체 아키텍처

WebRTC 연결을 이해하기 위해 가장 중요한 구성요소는 세 가지 서버입니다.

첫 번째는 STUN 서버입니다.

두 번째는 Signaling Server입니다.

세 번째는 TURN 서버입니다.

각 서버의 역할은 서로 다릅니다.

| 서버 | 역할 |
|---|---|
| STUN Server | NAT 외부에서 관찰되는 주소와 포트 매핑 확인 |
| Signaling Server | SDP와 ICE Candidate 등 연결 정보 전달 |
| TURN Server | 직접 연결이 어려울 때 통신 데이터 중계 |

전체 구조를 살펴보겠습니다.

```mermaid
flowchart TD
    A["사용자 A<br/>Browser"]
    B["사용자 B<br/>Browser"]

    NA["NAT A"]
    NB["NAT B"]

    S["Signaling Server"]
    ST["STUN Server"]
    T["TURN Server"]

    A --- NA
    B --- NB

    NA <-->|"SDP / ICE 정보"| S
    NB <-->|"SDP / ICE 정보"| S

    NA -.->|"주소 매핑 확인"| ST
    NB -.->|"주소 매핑 확인"| ST

    NA <-->|"직접 연결 가능한 경우"| NB

    NA -.->|"Relay 연결"| T
    T -.->|"Relay 연결"| NB
```

여기서 중요한 것은 서버들의 역할을 구분하는 것입니다.

Signaling Server는 사용자를 연결하기 위한 정보를 중계합니다.

STUN은 네트워크 주소 후보를 확보하는 데 도움을 줍니다.

TURN은 실제 연결 데이터를 중계합니다.

즉, Signaling Server와 STUN Server는 미디어 데이터를 직접 중계하는 서버가 아닙니다.

반면 TURN Server는 실제 미디어 데이터의 전달 경로에 포함될 수 있습니다.

이 차이를 이해하면 WebRTC의 전체 연결 구조를 훨씬 쉽게 이해할 수 있습니다.

---

### NAT(Network Address Translation)란?

STUN과 TURN을 이해하려면 먼저 NAT를 알아야 합니다.

#### 사설 IP와 공인 IP

가정에서 사용하는 인터넷 공유기를 생각해 보겠습니다.

공유기에 연결된 장치들은 일반적으로 사설 IP 주소를 사용합니다.

예를 들어 다음과 같습니다.

```text
노트북

192.168.0.10


스마트폰

192.168.0.20


태블릿

192.168.0.30
```

이 주소는 내부 네트워크에서 사용됩니다.

외부 인터넷에서는 일반적으로 이러한 사설 IP로 직접 접근할 수 없습니다.

공유기는 내부 네트워크의 장치가 외부 서버와 통신할 수 있도록 IP 주소와 포트를 변환합니다.

이를 NAT라고 합니다.

예를 들어 다음과 같은 변환이 발생할 수 있습니다.

```text
내부 컴퓨터

192.168.0.10:50000
        |
        v
       NAT
        |
        v
외부에 노출되는 주소

203.0.113.10:62000
```

위 주소는 설명을 위한 예시입니다.

여기서 중요한 점은 **IP 주소뿐 아니라 포트 번호도 변환될 수 있다는 것**입니다.

즉, 외부에서 관찰되는 주소는 다음 두 요소의 조합입니다.

```text
IP Address + Port
```

#### NAT가 WebRTC에서 문제가 되는 이유

사용자 A와 B가 서로 다른 공유기를 사용한다고 가정하겠습니다.

사용자 A의 내부 주소는 다음과 같습니다.

```text
192.168.0.10
```

사용자 B의 내부 주소는 다음과 같습니다.

```text
192.168.1.20
```

사용자 A가 사용자 B의 사설 IP 주소로 데이터를 전송하더라도 일반적인 인터넷 환경에서는 해당 장치까지 도달할 수 없습니다.

따라서 두 사용자는 외부에서 통신할 수 있는 주소 후보를 찾아야 합니다.

이 문제를 해결하기 위해 STUN이 활용됩니다.

---

### STUN Server란?

STUN은 Session Traversal Utilities for NAT의 약자입니다.

STUN은 NAT 환경에서 외부에 노출되는 네트워크 주소와 포트 매핑을 확인하는 데 사용되는 프로토콜입니다.

WebRTC에서는 ICE가 연결 후보를 수집할 때 STUN을 활용할 수 있습니다.

#### STUN의 동작 과정

사용자 A가 STUN 서버에 요청을 보낸다고 가정하겠습니다.

```mermaid
sequenceDiagram
    participant A as 사용자 A
    participant N as NAT
    participant S as STUN Server

    A->>N: STUN Binding Request
    N->>S: 변환된 주소로 요청 전달

    S-->>N: 관찰한 IP와 Port 응답
    N-->>A: STUN Binding Response
```

STUN 서버는 자신이 관찰한 요청의 출발지 주소를 응답합니다.

예를 들어 다음과 같습니다.

```text
사용자 A의 내부 주소

192.168.0.10:50000
```

```text
STUN 서버에서 관찰한 주소

203.0.113.10:62000
```

이 정보를 이용해 WebRTC는 외부에서 통신할 수 있는 주소 후보를 확보합니다.

이러한 주소를 Server Reflexive Candidate라고 합니다.

#### STUN으로 주소를 알아냈다면 연결이 완료된 것일까?

그렇지 않습니다.

STUN으로 확인한 주소가 다른 상대방과 통신할 때도 유효하다는 보장은 없습니다.

NAT의 주소 매핑 방식과 필터링 정책에 따라 직접 연결이 실패할 수 있기 때문입니다.

따라서 다음 두 개념을 구분해야 합니다.

**STUN**

> 외부에서 관찰되는 주소와 포트 매핑을 확인합니다.

**ICE**

> 여러 연결 후보 중 실제로 통신 가능한 경로를 검사하고 선택합니다.

즉, STUN이 주소 후보를 확보하는 데 도움을 주고 ICE가 실제 연결 가능성을 확인합니다.

또한 같은 로컬 네트워크에서 직접 연결 가능한 경우처럼 STUN 서버를 별도로 사용할 필요가 없는 상황도 존재합니다.

---

### Signaling Server란?

STUN을 통해 주소 후보를 확보했다고 가정하겠습니다.

그런데 여전히 문제가 남아 있습니다.

사용자 A는 사용자 B가 어떤 오디오·비디오 코덱을 지원하는지 알지 못합니다.

사용자 B 역시 사용자 A의 정보를 알지 못합니다.

또한 서로의 ICE Candidate도 교환해야 합니다.

이러한 연결 관련 정보를 전달하는 역할을 하는 것이 Signaling Server입니다.

#### Signaling이란?

Signaling은 실제 미디어 통신을 시작하기 위해 필요한 제어 정보를 교환하는 과정입니다.

예를 들어 사용자 A는 다음과 같은 정보를 상대방에게 전달해야 합니다.

```text
나는 오디오를 전송할 수 있습니다.

나는 VP8, H.264 등의 비디오 코덱을 지원합니다.

이 네트워크 후보들로 연결을 시도할 수 있습니다.
```

사용자 B도 자신의 정보를 전달해야 합니다.

이러한 데이터를 교환하는 과정에서 SDP와 ICE Candidate가 사용됩니다.

```mermaid
flowchart LR
    A["Peer A"]
    S["Signaling Server"]
    B["Peer B"]

    A -->|"Offer"| S
    S -->|"Offer 전달"| B

    B -->|"Answer"| S
    S -->|"Answer 전달"| A

    A <-.->|"ICE Candidate 교환"| S
    B <-.->|"ICE Candidate 교환"| S
```

여기서 Signaling Server는 데이터를 전달하는 중계자 역할을 합니다.

SDP를 직접 생성하거나 두 브라우저의 코덱을 최종적으로 결정하는 역할까지 수행해야 하는 것은 아닙니다.

일반적인 WebRTC 구조에서는 브라우저의 `RTCPeerConnection`이 SDP 협상과 ICE 연결 절차를 수행합니다.

Signaling Server는 해당 정보를 전달합니다.

---

### SDP(Session Description Protocol)란?

SDP는 Session Description Protocol의 약자입니다.

미디어 세션의 특성과 연결 설정 정보를 표현하기 위한 형식입니다.

쉽게 생각하면 두 사용자가 통신하기 전에 교환하는 미디어 세션 설명서와 같습니다.

예를 들어 다음과 같은 정보가 포함될 수 있습니다.

- 오디오 사용 여부
- 비디오 사용 여부
- 지원하는 코덱
- 미디어 송수신 방향
- RTP 관련 정보
- ICE 연결 설정 정보
- DTLS 인증서 지문

다만 SDP는 영상이나 음성을 직접 전송하는 프로토콜은 아닙니다.

이 점을 반드시 구분해야 합니다.

#### SDP 예제

다음은 이해를 돕기 위해 일부 항목만 정리한 SDP 예시입니다.

```text
v=0
o=- 123456789 2 IN IP4 127.0.0.1
s=-
t=0 0

m=audio 9 UDP/TLS/RTP/SAVPF 111
a=sendrecv
a=rtpmap:111 opus/48000/2

m=video 9 UDP/TLS/RTP/SAVPF 96
a=sendrecv
a=rtpmap:96 VP8/90000
```

각 항목은 다음과 같은 의미를 가집니다.

| 항목 | 의미 |
|---|---|
| `v=0` | SDP 버전 |
| `o=` | 세션 생성자 관련 정보 |
| `s=` | 세션 이름 |
| `t=` | 세션 시간 정보 |
| `m=audio` | 오디오 미디어 설정 |
| `m=video` | 비디오 미디어 설정 |
| `a=sendrecv` | 미디어 송수신 방향 |
| `a=rtpmap` | 코덱 및 페이로드 타입 정보 |

예를 들어 다음 설정은 Opus 오디오 코덱에 관한 정보입니다.

```text
a=rtpmap:111 opus/48000/2
```

다음 설정은 VP8 비디오 코덱에 관한 정보입니다.

```text
a=rtpmap:96 VP8/90000
```

이러한 정보를 두 브라우저가 교환하는 과정이 Offer/Answer 모델입니다.

---

### SDP Offer와 Answer

#### Offer란?

Offer는 연결을 시작하려는 피어가 생성하는 세션 제안 정보입니다.

사용자 A가 사용자 B에게 연결을 시도한다고 가정하겠습니다.

먼저 사용자 A가 Offer를 생성합니다.

```javascript
const offer = await peerConnection.createOffer();
```

생성된 Offer를 자신의 연결 객체에 설정합니다.

```javascript
await peerConnection.setLocalDescription(offer);
```

이후 Offer를 Signaling Server를 통해 사용자 B에게 전달합니다.

```text
Peer A
   |
   | createOffer()
   v
SDP Offer 생성
   |
   | Signaling Server
   v
Peer B
```

#### Answer란?

사용자 B는 전달받은 Offer를 자신의 원격 세션 정보로 설정합니다.

```javascript
await peerConnection.setRemoteDescription(offer);
```

이후 Answer를 생성합니다.

```javascript
const answer = await peerConnection.createAnswer();
```

Answer를 자신의 로컬 세션 정보로 설정합니다.

```javascript
await peerConnection.setLocalDescription(answer);
```

그리고 Answer를 사용자 A에게 전달합니다.

사용자 A는 전달받은 Answer를 설정합니다.

```javascript
await peerConnection.setRemoteDescription(answer);
```

이렇게 하면 양쪽 브라우저가 세션 정보를 교환할 수 있습니다.

#### Offer/Answer 전체 흐름

```mermaid
sequenceDiagram
    participant A as Peer A
    participant S as Signaling Server
    participant B as Peer B

    A->>A: createOffer()
    A->>A: setLocalDescription()

    A->>S: SDP Offer
    S->>B: SDP Offer 전달

    B->>B: setRemoteDescription()
    B->>B: createAnswer()
    B->>B: setLocalDescription()

    B->>S: SDP Answer
    S->>A: SDP Answer 전달

    A->>A: setRemoteDescription()

    Note over A,B: SDP 협상 정보 교환
```

여기서 주의해야 할 점이 있습니다.

**Offer와 Answer 교환이 완료되었다고 해서 실제 P2P 연결까지 완료된 것은 아닙니다.**

SDP를 교환한 이후에도 실제 네트워크 연결 경로를 확인하는 ICE 과정이 필요합니다.

---

### ICE(Interactive Connectivity Establishment)란?

ICE는 두 피어 사이에서 실제로 통신 가능한 네트워크 경로를 찾고 선택하는 프레임워크입니다.

앞서 STUN을 통해 외부 주소를 확인할 수 있다고 설명했습니다.

하지만 STUN에서 얻은 주소가 반드시 연결 가능한 주소는 아닙니다.

또한 사용자에게는 여러 개의 네트워크 인터페이스가 존재할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Wi-Fi 네트워크

유선 네트워크

VPN 네트워크

TURN 중계 경로
```

따라서 WebRTC는 여러 연결 후보를 수집합니다.

이를 ICE Candidate라고 합니다.

#### ICE Candidate의 종류

대표적인 후보 유형은 다음과 같습니다.

| 유형 | 의미 |
|---|---|
| Host | 로컬 네트워크 인터페이스에서 확보한 주소 |
| Server Reflexive(srflx) | STUN 등을 통해 확인한 외부 매핑 주소 |
| Relay | TURN 서버에서 할당받은 중계 주소 |

예를 들어 다음과 같은 후보가 존재할 수 있습니다.

```text
Host Candidate

192.168.0.10:50000
```

```text
Server Reflexive Candidate

203.0.113.10:62000
```

```text
Relay Candidate

TURN 서버에서 할당받은 주소
```

ICE는 후보들을 조합해 실제 통신 가능성을 검사합니다.

```mermaid
flowchart TD
    A["ICE Candidate 수집"]

    A --> B["Host Candidate"]
    A --> C["Server Reflexive Candidate"]
    A --> D["Relay Candidate"]

    B --> E["연결 가능성 검사"]
    C --> E
    D --> E

    E --> F["사용할 Candidate Pair 선택"]

    F --> G["WebRTC 연결 수립"]
```

중요한 점은 후보를 수집하는 것과 실제로 연결에 성공하는 것은 다르다는 것입니다.

ICE는 후보 쌍에 대한 연결 검사를 진행하여 사용할 수 있는 경로를 선택합니다.

---

### Trickle ICE란?

ICE Candidate는 네트워크 환경을 확인하는 과정에서 비동기적으로 생성됩니다.

따라서 모든 Candidate가 수집될 때까지 기다리면 연결 설정 시간이 길어질 수 있습니다.

이를 개선하기 위해 Trickle ICE를 사용할 수 있습니다.

Trickle ICE는 **새로운 Candidate가 발견될 때마다 상대방에게 즉시 전달하는 방식**입니다.

#### 일반적인 Candidate 수집 방식

```text
Candidate 1 발견
    |
Candidate 2 발견
    |
Candidate 3 발견
    |
모든 Candidate 수집 완료
    |
상대방에게 전달
```

#### Trickle ICE 방식

```text
Candidate 1 발견
    |
    +----> 즉시 전달

Candidate 2 발견
    |
    +----> 즉시 전달

Candidate 3 발견
    |
    +----> 즉시 전달
```

이 방식에서는 SDP 교환과 ICE Candidate 수집 및 전달이 시간상 겹쳐 진행될 수 있습니다.

따라서 초기 연결 시간을 줄이는 데 도움이 됩니다.

브라우저에서는 다음과 같이 구현할 수 있습니다.

```javascript
peerConnection.onicecandidate = (event) => {

    if (!event.candidate) {
        return;
    }

    signalingClient.send(
        JSON.stringify({
            type: "ICE",
            data: event.candidate.toJSON()
        })
    );
};
```

이 코드는 ICE Candidate를 전송하는 기본적인 원리를 보여줍니다.

실제 서비스에서는 방 ID와 수신자 정보도 함께 관리해야 합니다.

---

### TURN Server란?

STUN과 ICE를 이용하더라도 직접 연결이 불가능한 상황이 존재합니다.

예를 들어 다음과 같은 환경입니다.

- 엄격한 회사 방화벽
- 제한적인 UDP 통신 정책
- 특정 NAT 매핑 방식
- 직접 연결 후보가 모두 실패하는 네트워크

이때 TURN 서버를 사용할 수 있습니다.

TURN은 Traversal Using Relays around NAT의 약자입니다.

TURN은 두 사용자 사이에서 실제 데이터를 중계하는 역할을 합니다.

```mermaid
flowchart LR
    A["Peer A"] <-->|"미디어 데이터"| T["TURN Server"]
    T <-->|"미디어 데이터"| B["Peer B"]
```

직접 연결이 가능한 경우와 비교해 보겠습니다.

#### 직접 연결

```text
Peer A <----------> Peer B
```

#### TURN 중계

```text
Peer A <----> TURN Server <----> Peer B
```

TURN을 사용하면 데이터가 서버를 거치게 됩니다.

따라서 서버의 네트워크 대역폭과 운영 비용이 증가할 수 있습니다.

하지만 직접 연결이 불가능한 환경에서도 통신을 유지할 수 있다는 장점이 있습니다.

---

### Symmetric NAT는 왜 문제가 될까?

NAT는 네트워크 환경에 따라 서로 다른 방식으로 주소와 포트를 매핑합니다.

일부 NAT에서는 통신 대상에 따라 외부 매핑 주소가 달라질 수 있습니다.

예를 들어 STUN 서버와 통신할 때 다음과 같은 매핑이 사용되었다고 가정하겠습니다.

```text
내부 주소

192.168.0.10:50000

        |
        v

외부 매핑

203.0.113.10:62000
```

그런데 다른 피어와 통신할 때는 다음과 같이 외부 매핑이 달라질 수 있습니다.

```text
내부 주소

192.168.0.10:50000

        |
        v

외부 매핑

203.0.113.10:63000
```

이 경우 STUN 서버에서 확인한 주소가 다른 상대방과 통신할 때 그대로 사용된다는 보장이 없습니다.

따라서 직접 연결이 어려워질 수 있습니다.

이때 TURN을 통해 중계 경로를 확보할 수 있습니다.

다만 Symmetric NAT라는 이유만으로 직접 연결이 모든 상황에서 절대 불가능하다고 단정할 수는 없습니다.

실제 연결 가능성은 양쪽 네트워크의 매핑과 필터링 정책에 따라 달라집니다.

#### TURN은 반드시 UDP만 사용할까?

그렇지 않습니다.

TURN은 UDP뿐 아니라 TCP, TLS 등의 전송 방식도 지원합니다.

예를 들어 다음과 같은 TURN URI를 사용할 수 있습니다.

```text
turn:turn.example.com:3478?transport=udp
```

```text
turn:turn.example.com:3478?transport=tcp
```

```text
turns:turn.example.com:5349?transport=tcp
```

따라서 TURN을 이용하면 무조건 UDP로 전송되기 때문에 지연이 낮다고 이해해서는 안 됩니다.

TURN은 직접 통신이 어려운 상황에서 연결을 유지할 수 있도록 중계 경로를 제공하는 기술입니다.

---

### 실제 WebRTC 연결 과정

지금까지 설명한 내용을 실제 사용자 연결 과정에 적용해 보겠습니다.

두 사용자의 식별자는 다음과 같습니다.

```text
사용자 A

User_914
```

```text
사용자 B

User_494
```

두 사용자가 같은 방에 입장합니다.

먼저 User_914가 Signaling Server에 접속합니다.

이후 User_494가 접속합니다.

이제 User_914가 Offer를 생성하고 전송합니다.

아직 통신 대상이 명확하게 지정되지 않은 구조이므로 초기 Offer를 방 전체에 브로드캐스트합니다.

이때 Trickle ICE를 이용해 Candidate도 비동기적으로 수집하고 전달합니다.

User_494는 Offer를 수신합니다.

Offer를 보낸 사용자가 User_914라는 사실을 확인한 뒤 통신 대상을 User_914로 설정합니다.

그다음 Answer를 생성합니다.

Answer는 방 전체에 브로드캐스트하지 않고 User_914에게 직접 전달합니다.

ICE Candidate도 지정된 사용자에게 전달합니다.

그 결과 두 사용자가 서로 필요한 연결 정보를 확보하고, ICE가 연결 가능한 경로를 검사합니다.

연결이 성공하면 WebRTC 통신을 시작할 수 있습니다.

#### 연결 흐름

```mermaid
sequenceDiagram
    participant A as User_914
    participant S as Signaling Server
    participant B as User_494

    A->>S: WebSocket 연결
    B->>S: WebSocket 연결

    A->>A: SDP Offer 생성

    A->>S: Offer 전송
    S->>B: Offer 브로드캐스트 전달

    A->>S: ICE Candidate 전송
    S->>B: ICE Candidate 전달

    B->>B: 송신자 User_914 확인
    B->>B: 원격 SDP 설정
    B->>B: SDP Answer 생성

    B->>S: Answer 전송<br/>receiver=User_914
    S->>A: Answer 1:1 전달

    B->>S: ICE Candidate 전송<br/>receiver=User_914
    S->>A: ICE Candidate 1:1 전달

    A->>B: ICE 연결 검사
    B->>A: ICE 연결 검사

    Note over A,B: WebRTC 연결 성공
```

#### 실제 연결 로그의 의미

연결 과정에서는 다음과 같은 순서의 이벤트를 확인할 수 있습니다.

**User_914**

```text
서버 연결 성공
내 ID: User_914

Offer 생성 및 전송

ICE Candidate 전송
target: 전체

연결 상태: connecting

개인 메시지 수신
answer from User_494

Answer 수신

개인 메시지 수신
ice from User_494

ICE Candidate 수신

연결 상태: connected
```

**User_494**

```text
서버 연결 성공
내 ID: User_494

Offer 수신

ICE Candidate 수신

Answer 전송
target: User_914

ICE Candidate 전송
target: User_914

연결 상태: connecting

연결 상태: connected
```

여기서 가장 중요한 부분은 메시지 전달 대상이 변경된다는 점입니다.

초기 Offer와 ICE Candidate는 방 전체로 전달할 수 있습니다.

반면 수신 대상이 확정되면 Answer와 ICE Candidate는 해당 사용자에게 직접 전달할 수 있습니다.

이 동작을 구현하는 것이 Signaling Server의 핵심입니다.

---

### Spring Boot에서 Signaling Server 구현하기

이제 Spring Boot를 이용해 Signaling Server를 구현하는 방법을 살펴보겠습니다.

여기서는 다음 기술을 사용합니다.

| 기술 | 역할 |
|---|---|
| Spring Boot | 서버 애플리케이션 |
| Spring WebSocket | WebSocket 연결 |
| STOMP | 메시지 전송 및 구독 프로토콜 |
| SockJS | WebSocket을 사용할 수 없는 환경의 대체 전송 지원 |
| `SimpMessagingTemplate` | 메시지 브로커로 메시지 발행 |
| `Principal` | 연결된 사용자 식별 |

이 구조를 이해하려면 먼저 WebSocket과 STOMP의 차이를 알아야 합니다.

---

### WebSocket과 STOMP의 차이

#### WebSocket

WebSocket은 클라이언트와 서버 사이에 지속적인 양방향 통신 채널을 제공합니다.

일반적인 HTTP 요청과 달리 연결을 유지하면서 양방향으로 메시지를 전달할 수 있습니다.

```text
Client <----------> Server
        WebSocket
```

하지만 WebSocket 자체는 메시지를 어떤 방으로 전달할지, 어떤 사용자가 구독할지와 같은 애플리케이션 수준의 메시징 규칙을 정의하지 않습니다.

따라서 직접 메시지 라우팅 로직을 구현해야 할 수 있습니다.

#### STOMP

STOMP는 Simple Text Oriented Messaging Protocol의 약자입니다.

메시지 전송과 구독을 위한 프로토콜입니다.

STOMP에서는 다음과 같은 개념을 사용합니다.

```text
CONNECT

SUBSCRIBE

SEND

MESSAGE

DISCONNECT
```

예를 들어 사용자가 특정 경로를 구독할 수 있습니다.

```text
SUBSCRIBE

destination:/topic/room/123
```

다른 사용자가 메시지를 발행하면 다음과 같이 전달할 수 있습니다.

```text
SEND

destination:/app/signal/123
```

Spring은 이러한 메시지를 `@MessageMapping` 메서드로 전달할 수 있습니다.

즉, WebSocket과 STOMP는 다음과 같이 구분할 수 있습니다.

| 구분 | WebSocket | STOMP |
|---|---|---|
| 역할 | 양방향 통신 연결 | 메시징 규칙 |
| 주요 개념 | 연결 및 메시지 송수신 | 발행, 구독, 목적지 |
| 메시지 라우팅 | 애플리케이션에서 직접 구현 가능 | Spring 메시지 브로커 활용 가능 |
| Spring 구현 | `WebSocketHandler` | `@MessageMapping`, `SimpMessagingTemplate` |

이번에 살펴볼 구현에서는 **WebSocket 위에서 STOMP 메시지를 교환하는 구조**를 사용합니다.

---

### STOMP 메시지 브로커 구조

Spring에서는 STOMP 메시지를 처리하기 위해 메시지 브로커를 설정할 수 있습니다.

예를 들어 다음 두 가지 경로를 정의한다고 가정하겠습니다.

```text
/app

클라이언트 → 서버
```

```text
/topic

서버 → 구독 중인 클라이언트
```

이를 그림으로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Client A"]
    B["Client B"]

    IN["/app/signal/{roomId}"]
    C["SignalingController"]
    BROKER["Simple Message Broker"]
    OUT["/topic/room/{roomId}"]

    A -->|"STOMP SEND"| IN

    IN --> C

    C --> BROKER

    BROKER --> OUT

    OUT -->|"STOMP MESSAGE"| A
    OUT -->|"STOMP MESSAGE"| B
```

예를 들어 사용자 A가 다음 경로로 메시지를 전송합니다.

```text
/app/signal/meeting-123
```

Spring은 해당 메시지를 `@MessageMapping` 메서드로 전달합니다.

컨트롤러에서 다음 경로로 메시지를 발행합니다.

```text
/topic/room/meeting-123
```

해당 경로를 구독하고 있는 사용자들이 메시지를 수신합니다.

---

### 1. SignalingMessage 정의하기

시그널링 메시지에는 어떤 정보가 필요할까요?

대표적으로 다음 네 가지를 생각할 수 있습니다.

- 메시지 타입
- 송신자
- 수신자
- 전달할 데이터

이를 Java 클래스로 표현하면 다음과 같습니다.

```java
public class SignalingMessage {

    private String type;

    private String sender;

    private String receiver;

    private Object data;
}
```

각 필드는 다음 의미를 가집니다.

| 필드 | 설명 |
|---|---|
| `type` | Offer, Answer, ICE 등 메시지 종류 |
| `sender` | 송신자 ID |
| `receiver` | 수신자 ID |
| `data` | SDP 또는 ICE Candidate 데이터 |

예를 들어 Offer 메시지는 다음과 같이 표현할 수 있습니다.

```json
{
  "type": "offer",
  "sender": "User_914",
  "receiver": null,
  "data": {
    "type": "offer",
    "sdp": "v=0..."
  }
}
```

여기서 `receiver`가 `null`이라는 것은 현재 메시지 모델에서 특정 수신자가 지정되지 않았다는 의미입니다.

따라서 서버는 이를 브로드캐스트 대상으로 처리할 수 있습니다.

반면 Answer는 다음과 같이 표현할 수 있습니다.

```json
{
  "type": "answer",
  "sender": "User_494",
  "receiver": "User_914",
  "data": {
    "type": "answer",
    "sdp": "v=0..."
  }
}
```

이 경우 수신자가 명확하므로 특정 사용자에게만 전달할 수 있습니다.

다만 실제 서비스에서는 `sender` 값을 클라이언트가 임의로 조작할 수 있다는 점을 고려해야 합니다.

서버는 인증된 사용자 정보를 기준으로 송신자를 판단하는 것이 안전합니다.

---

### 2. STOMP 메시지 브로커 설정하기

Spring Boot에서는 `@EnableWebSocketMessageBroker`를 사용해 STOMP 메시징을 활성화할 수 있습니다.

```java
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig
        implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(
            MessageBrokerRegistry config
    ) {

        config.enableSimpleBroker("/topic");

        config.setApplicationDestinationPrefixes("/app");
    }
}
```

각 설정을 살펴보겠습니다.

#### @EnableWebSocketMessageBroker

```java
@EnableWebSocketMessageBroker
```

WebSocket을 통한 메시지 브로커 기반 통신을 활성화합니다.

Spring의 STOMP 메시징 기능을 사용하기 위한 설정입니다.

#### enableSimpleBroker()

```java
config.enableSimpleBroker("/topic");
```

Spring이 제공하는 Simple Message Broker를 활성화합니다.

여기서는 `/topic`으로 시작하는 목적지를 브로커가 처리하도록 설정했습니다.

예를 들어 다음 경로를 구독할 수 있습니다.

```text
/topic/room/meeting-123
```

Simple Broker는 메모리 기반의 간단한 메시지 브로커입니다.

개발이나 소규모 서비스에서 사용하기 편리합니다.

다만 여러 서버 인스턴스 간에 메시지를 공유해야 하는 환경에서는 별도의 확장 전략이 필요할 수 있습니다.

#### setApplicationDestinationPrefixes()

```java
config.setApplicationDestinationPrefixes("/app");
```

클라이언트에서 애플리케이션의 메시지 처리 메서드로 전송하는 목적지의 접두어를 설정합니다.

예를 들어 다음 경로로 메시지를 전송하면 다음과 같습니다.

```text
/app/signal/meeting-123
```

Spring은 `/app` 접두어를 제외한 경로를 기준으로 `@MessageMapping` 메서드를 찾습니다.

```java
@MessageMapping("/signal/{roomId}")
```

따라서 다음처럼 연결됩니다.

```text
Client SEND

/app/signal/meeting-123

        |
        v

@MessageMapping("/signal/{roomId}")
```

이러한 구조 덕분에 WebSocket 메시지를 처리하는 컨트롤러를 작성할 수 있습니다.

---

### 3. SockJS와 WebSocket 엔드포인트 설정하기

STOMP 메시징을 사용하려면 클라이언트가 연결할 수 있는 엔드포인트를 등록해야 합니다.

Spring에서는 `registerStompEndpoints()`를 사용합니다.

```java
@Override
public void registerStompEndpoints(
        StompEndpointRegistry registry
) {

    registry.addEndpoint("/ws-signaling")
            .setAllowedOriginPatterns("*")
            .withSockJS();
}
```

여기서는 다음 경로를 등록했습니다.

```text
/ws-signaling
```

브라우저는 이 엔드포인트에 연결하여 STOMP 메시지를 주고받을 수 있습니다.

#### setAllowedOriginPatterns()

```java
.setAllowedOriginPatterns("*")
```

허용할 Origin을 설정합니다.

`*`는 모든 Origin을 허용하는 설정입니다.

간단한 로컬 테스트에서는 사용할 수 있지만, 실제 서비스에서는 허용할 프런트엔드 도메인을 명시적으로 제한하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```java
.setAllowedOriginPatterns(
        "https://app.example.com"
)
```

Origin 제한은 인증과 인가를 대체하지 않습니다.

#### withSockJS()

```java
.withSockJS();
```

SockJS 지원을 활성화합니다.

SockJS는 WebSocket 연결이 어려운 환경에서 대체 전송 방식을 사용할 수 있도록 지원하는 라이브러리입니다.

WebSocket이 정상적으로 사용 가능한 경우에는 WebSocket을 사용할 수 있습니다.

다만 SockJS를 사용하려면 클라이언트에서도 호환되는 SockJS 연결 방식을 사용해야 합니다.

---

### 4. Handshake 과정에서 사용자 식별하기

시그널링 서버에서는 사용자를 구분해야 합니다.

예를 들어 다음 두 사용자가 있다고 가정하겠습니다.

```text
User_914

User_494
```

특정 사용자에게 Answer를 전달하려면 서버가 어떤 연결이 User_914인지 알아야 합니다.

Spring에서는 `Principal`을 통해 연결된 사용자를 식별할 수 있습니다.

#### DefaultHandshakeHandler란?

WebSocket 연결은 최초에 HTTP Handshake를 통해 시작됩니다.

Spring에서는 `DefaultHandshakeHandler`를 이용해 Handshake 과정을 처리할 수 있습니다.

이 클래스의 `determineUser()` 메서드를 재정의하면 WebSocket 연결에 사용할 `Principal`을 결정할 수 있습니다.

다음은 쿼리 파라미터의 사용자 ID를 Principal로 등록하는 간단한 구현 예시입니다.

```java
@Override
public void registerStompEndpoints(
        StompEndpointRegistry registry
) {

    registry.addEndpoint("/ws-signaling")
            .setAllowedOriginPatterns("*")
            .setHandshakeHandler(
                    new DefaultHandshakeHandler() {

                        @Override
                        protected Principal determineUser(
                                ServerHttpRequest request,
                                WebSocketHandler wsHandler,
                                Map<String, Object> attributes
                        ) {

                            String userId = UriComponentsBuilder
                                    .fromUri(request.getURI())
                                    .build()
                                    .getQueryParams()
                                    .getFirst("userId");

                            return () -> userId;
                        }
                    }
            )
            .withSockJS();
}
```

이 코드는 다음과 같은 연결을 가정합니다.

```text
/ws-signaling?userId=User_914
```

서버에서는 쿼리 파라미터에 포함된 `userId`를 읽습니다.

```java
String userId = UriComponentsBuilder
        .fromUri(request.getURI())
        .build()
        .getQueryParams()
        .getFirst("userId");
```

그리고 해당 값을 반환하는 Principal을 생성합니다.

```java
return () -> userId;
```

`Principal`은 다음 메서드를 가지고 있습니다.

```java
String getName();
```

따라서 위 코드에서 Principal의 이름은 `User_914`가 됩니다.

이후 Spring은 해당 Principal을 WebSocket 사용자 정보와 연결할 수 있습니다.

#### 이 방식은 실제 서비스에서도 안전할까?

그렇지 않습니다.

위 구조에서는 클라이언트가 사용자 ID를 직접 전달합니다.

따라서 다른 사용자의 ID를 입력하는 방식으로 사용자 사칭이 발생할 수 있습니다.

예를 들어 다음처럼 접속할 수 있기 때문입니다.

```text
/ws-signaling?userId=User_494
```

실제로는 User_914인데 User_494로 연결을 시도할 수 있습니다.

따라서 **쿼리 파라미터를 인증된 사용자 정보처럼 사용하는 방식은 로컬 테스트나 간단한 동작 확인에만 제한적으로 사용해야 합니다.**

실제 서비스에서는 Spring Security 등으로 인증된 사용자를 기준으로 Principal을 설정해야 합니다.

예를 들어 다음과 같이 접근할 수 있습니다.

```java
Principal principal = request.getPrincipal();
```

이때 `request.getPrincipal()`이 인증된 사용자 정보를 제공하려면 앞선 HTTP 요청 인증이 정상적으로 수행되어야 합니다.

JWT 기반 인증을 사용하는 경우에는 별도의 인증 처리 방식이 필요할 수 있습니다.

---

### 5. SimpMessagingTemplate이란?

이제 Signaling Server의 핵심인 메시지 라우팅을 살펴보겠습니다.

Spring STOMP 환경에서는 `SimpMessagingTemplate`을 이용해 메시지 브로커로 메시지를 발행할 수 있습니다.

예를 들어 다음과 같습니다.

```java
private final SimpMessagingTemplate template;
```

이 객체는 메시지를 특정 목적지나 사용자에게 전달하는 기능을 제공합니다.

대표적인 메서드는 다음과 같습니다.

```java
convertAndSend(...)
```

```java
convertAndSendToUser(...)
```

두 메서드의 차이를 이해하는 것이 중요합니다.

#### convertAndSend()

```java
template.convertAndSend(
        "/topic/room/meeting-123",
        message
);
```

지정한 목적지로 메시지를 발행합니다.

해당 목적지를 구독 중인 클라이언트에게 메시지가 전달됩니다.

따라서 방 전체에 메시지를 전송하는 브로드캐스트 구조를 구현할 수 있습니다.

#### convertAndSendToUser()

```java
template.convertAndSendToUser(
        "User_914",
        "/topic/room/meeting-123",
        message
);
```

지정된 사용자에게 메시지를 전달하는 기능입니다.

Spring은 사용자 목적지 규칙에 따라 실제 세션에 연결된 구독 목적지로 메시지를 라우팅합니다.

따라서 User_914에게만 Answer나 ICE Candidate를 전달하는 용도로 사용할 수 있습니다.

여기서 주의해야 할 점이 있습니다.

`convertAndSendToUser()`를 사용한다고 해서 클라이언트가 일반적인 `/topic/room/meeting-123`을 구독하기만 하면 개인 메시지를 수신하는 것은 아닙니다.

사용자 목적지 구독 규칙을 별도로 이해해야 합니다.

---

### STOMP의 브로드캐스트와 개인 메시지

다음과 같은 방이 있다고 가정하겠습니다.

```text
meeting-123

    User_914
    User_494
```

방 전체 메시지를 수신하려면 다음 경로를 구독할 수 있습니다.

```text
/topic/room/meeting-123
```

반면 사용자 전용 메시지는 `/user` 접두어를 이용한 구독 경로를 사용할 수 있습니다.

예를 들어 서버에서 다음과 같이 전송한다고 가정하겠습니다.

```java
template.convertAndSendToUser(
        "User_914",
        "/topic/room/meeting-123",
        message
);
```

이 경우 User_914는 다음 사용자 목적지를 구독할 수 있습니다.

```text
/user/topic/room/meeting-123
```

Spring은 사용자 목적지를 해당 사용자의 실제 WebSocket 세션에 맞는 목적지로 변환합니다.

따라서 동일한 방에 있는 다른 사용자가 일반적인 브로드캐스트 목적지를 구독했다고 해서 해당 개인 메시지가 그대로 전달되는 것은 아닙니다.

실무에서는 개인 메시지와 방 브로드캐스트의 용도를 더 명확히 구분하기 위해 다음과 같이 설계하는 방법도 좋습니다.

```text
브로드캐스트

/topic/room/{roomId}
```

```text
개인 메시지

/user/queue/signaling
```

이 경우 서버는 다음과 같이 메시지를 전달할 수 있습니다.

```java
template.convertAndSendToUser(
        receiver,
        "/queue/signaling",
        message
);
```

클라이언트는 다음 경로를 구독합니다.

```text
/user/queue/signaling
```

이러한 방식은 사용자별 메시지를 구분하기 쉽다는 장점이 있습니다.

다만 이를 사용하려면 메시지 브로커에서 `/queue`도 처리하도록 설정해야 합니다.

```java
config.enableSimpleBroker(
        "/topic",
        "/queue"
);
```

---

### 6. SignalingController 구현하기

이제 시그널링 메시지를 수신하고 중계하는 컨트롤러를 작성하겠습니다.

먼저 `@MessageMapping`을 사용합니다.

```java
@Controller
@RequiredArgsConstructor
public class SignalingController {

    private final SimpMessagingTemplate template;

    @MessageMapping("/signal/{roomId}")
    public void handleSignal(
            @DestinationVariable String roomId,
            SignalingMessage message
    ) {

        if (message.getReceiver() != null
                && !message.getReceiver().isEmpty()) {

            template.convertAndSendToUser(
                    message.getReceiver(),
                    "/topic/room/" + roomId,
                    message
            );

        } else {

            template.convertAndSend(
                    "/topic/room/" + roomId,
                    message
            );
        }
    }
}
```

위 구현은 메시지의 수신자 존재 여부를 기준으로 라우팅합니다.

핵심 로직을 나누어 살펴보겠습니다.

#### @MessageMapping

```java
@MessageMapping("/signal/{roomId}")
```

클라이언트가 다음 경로로 메시지를 전송하면 처리됩니다.

```text
/app/signal/meeting-123
```

`/app` 접두어는 메시지 브로커 설정에서 정의했습니다.

#### @DestinationVariable

```java
@DestinationVariable String roomId
```

목적지 경로에서 `roomId` 값을 추출합니다.

예를 들어 다음 요청이라면 다음과 같습니다.

```text
/app/signal/meeting-123
```

```text
roomId = meeting-123
```

#### receiver가 존재하는 경우

```java
if (message.getReceiver() != null
        && !message.getReceiver().isEmpty()) {
```

메시지에 수신자가 지정되어 있다면 특정 사용자에게 전달합니다.

```java
template.convertAndSendToUser(
        message.getReceiver(),
        "/topic/room/" + roomId,
        message
);
```

예를 들어 다음 메시지가 도착했다고 가정하겠습니다.

```json
{
  "type": "answer",
  "sender": "User_494",
  "receiver": "User_914",
  "data": {
    "type": "answer",
    "sdp": "v=0..."
  }
}
```

이 경우 User_914에게 메시지를 전송합니다.

#### receiver가 없는 경우

```java
template.convertAndSend(
        "/topic/room/" + roomId,
        message
);
```

수신자가 지정되지 않았다면 방 전체로 메시지를 전송합니다.

예를 들어 다음과 같은 Offer 메시지입니다.

```json
{
  "type": "offer",
  "sender": "User_914",
  "receiver": null,
  "data": {
    "type": "offer",
    "sdp": "v=0..."
  }
}
```

이 경우 해당 방을 구독 중인 사용자에게 Offer가 전달됩니다.

---

### 시그널링 메시지 라우팅 구조

지금까지 살펴본 메시지 라우팅을 정리해 보겠습니다.

```mermaid
flowchart TD
    A["STOMP 메시지 수신"]

    A --> B["SignalingController"]

    B --> C{"receiver 존재 여부"}

    C -->|"없음"| D["convertAndSend()"]

    C -->|"있음"| E["convertAndSendToUser()"]

    D --> F["/topic/room/{roomId}"]

    E --> G["/user 전용 목적지"]

    F --> H["방 구독자에게 전달"]

    G --> I["지정된 사용자에게 전달"]
```

여기서 서버가 수행하는 일은 매우 단순합니다.

1. 메시지를 수신합니다.
2. 수신자를 확인합니다.
3. 수신자가 없으면 브로드캐스트합니다.
4. 수신자가 있으면 해당 사용자에게 전달합니다.

서버는 실제 SDP 협상을 수행하지 않습니다.

ICE Candidate를 직접 검사하여 최종 연결 경로를 선택하지도 않습니다.

이러한 작업은 WebRTC 클라이언트가 담당합니다.

**Signaling Server의 핵심 책임은 연결에 필요한 정보를 올바른 상대방에게 전달하는 것입니다.**

---

### 원본 구조를 실무에 적용할 때 보완해야 할 문제

지금까지는 메시지의 전달 구조를 이해하기 위한 간단한 구현을 살펴보았습니다.

하지만 실제 서비스에서는 몇 가지 보완이 필요합니다.

#### 1. 송신자 정보를 클라이언트가 결정하는 문제

클라이언트가 다음 메시지를 보낼 수 있다고 가정하겠습니다.

```json
{
  "type": "answer",
  "sender": "User_494",
  "receiver": "User_914",
  "data": {}
}
```

서버가 `sender`를 그대로 사용하면 사용자 사칭이 발생할 수 있습니다.

따라서 송신자는 인증된 Principal에서 가져와야 합니다.

```java
String sender = principal.getName();
```

클라이언트가 전달한 `sender`는 신뢰하지 않는 것이 좋습니다.

#### 2. receiver만으로 메시지를 분기하는 문제

다음과 같은 코드에서는 다음 조건만 확인합니다.

```java
if (receiver == null) {
    // 브로드캐스트
}
```

하지만 실제로는 메시지의 타입도 확인해야 합니다.

예를 들어 `ANSWER` 메시지가 수신자 없이 전달된다면 의도하지 않게 방 전체로 브로드캐스트될 수 있습니다.

따라서 다음과 같은 정책을 정할 수 있습니다.

| 메시지 타입 | 전달 방식 |
|---|---|
| `OFFER` | 정책에 따라 브로드캐스트 또는 특정 사용자 |
| `ANSWER` | 특정 사용자 |
| `ICE` | 특정 사용자 |
| `LEAVE` | 정책에 따라 방 전체 |

이렇게 하면 잘못된 메시지가 전달되는 상황을 줄일 수 있습니다.

#### 3. 사용자가 해당 방에 속해 있는지 확인하지 않는 문제

다음 경로를 생각해 보겠습니다.

```text
/app/signal/meeting-123
```

서버가 방 접근 권한을 확인하지 않는다면 허가되지 않은 사용자가 메시지를 전송할 가능성이 있습니다.

따라서 다음 검증이 필요합니다.

```text
사용자 인증
    |
    v
방 접근 권한 확인
    |
    v
메시지 타입 검증
    |
    v
수신자 검증
    |
    v
메시지 라우팅
```

또한 메시지 전송 권한뿐 아니라 **STOMP SUBSCRIBE 권한도 확인해야 합니다.**

방에 메시지를 보낼 수 없더라도 브로커 목적지를 자유롭게 구독할 수 있다면 다른 사용자의 메시지를 수신할 가능성이 있기 때문입니다.

---

### 개선된 Signaling Server 설계

실제 서비스에서는 송신자 정보를 서버에서 결정하고, 메시지 타입과 수신자를 검증하는 구조가 좋습니다.

#### 1. 메시지 타입 정의

```java
public enum SignalType {

    OFFER,

    ANSWER,

    ICE
}
```

문자열 대신 Enum을 사용하면 허용하지 않은 메시지 타입을 구분하기 쉬워집니다.

#### 2. 클라이언트 요청 DTO

```java
import com.fasterxml.jackson.databind.JsonNode;

public record SignalRequest(

        SignalType type,

        String receiver,

        JsonNode data

) {
}
```

여기서는 `sender`를 제거했습니다.

송신자는 인증된 Principal에서 가져오기 때문입니다.

`data`는 SDP나 ICE Candidate처럼 구조가 다른 데이터를 전달할 수 있도록 `JsonNode`로 표현했습니다.

실제 서비스에서는 메시지 타입별 DTO를 분리하면 더 강한 타입 검증이 가능합니다.

#### 3. 서버 응답 DTO

```java
import com.fasterxml.jackson.databind.JsonNode;

public record SignalResponse(

        SignalType type,

        String sender,

        JsonNode data

) {
}
```

서버가 인증된 송신자 정보를 응답에 포함하도록 했습니다.

#### 4. 방 접근 정책

```java
public interface RoomAccessPolicy {

    boolean isMember(
            String roomId,
            String userId
    );
}
```

방에 참여할 권한이 있는지 확인하는 인터페이스입니다.

실제 구현에서는 데이터베이스나 별도의 방 참여 정보 저장소를 이용할 수 있습니다.

#### 5. 개선된 SignalingController

```java
import java.security.Principal;

import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Controller;

@Controller
public class SignalingController {

    private final SimpMessagingTemplate messagingTemplate;

    private final RoomAccessPolicy roomAccessPolicy;

    public SignalingController(
            SimpMessagingTemplate messagingTemplate,
            RoomAccessPolicy roomAccessPolicy
    ) {
        this.messagingTemplate = messagingTemplate;
        this.roomAccessPolicy = roomAccessPolicy;
    }

    @MessageMapping("/signal/{roomId}")
    public void handleSignal(
            @DestinationVariable String roomId,
            SignalRequest request,
            Principal principal
    ) {

        if (principal == null) {
            throw new AccessDeniedException(
                    "인증되지 않은 사용자입니다."
            );
        }

        String sender = principal.getName();

        if (!roomAccessPolicy.isMember(roomId, sender)) {
            throw new AccessDeniedException(
                    "해당 방에 접근할 수 없습니다."
            );
        }

        if (request.type() == null || request.data() == null) {
            throw new IllegalArgumentException(
                    "메시지 타입과 데이터는 필수입니다."
            );
        }

        String receiver = request.receiver();

        if (receiver == null || receiver.isBlank()) {
            throw new IllegalArgumentException(
                    "수신자 정보가 필요합니다."
            );
        }

        if (!roomAccessPolicy.isMember(roomId, receiver)) {
            throw new AccessDeniedException(
                    "수신자가 해당 방에 존재하지 않습니다."
            );
        }

        if (sender.equals(receiver)) {
            throw new IllegalArgumentException(
                    "자기 자신에게 전송할 수 없습니다."
            );
        }

        SignalResponse response = new SignalResponse(
                request.type(),
                sender,
                request.data()
        );

        messagingTemplate.convertAndSendToUser(
                receiver,
                "/queue/signaling",
                response
        );
    }
}
```

이 코드는 특정 수신자를 지정한 메시지만 처리하는 구조입니다.

앞서 설명한 브로드캐스트 방식과 달리 `OFFER`, `ANSWER`, `ICE`를 모두 특정 사용자에게 전달합니다.

1:1 화상채팅에서 통신 상대방이 이미 정해져 있다면 이러한 방식이 더 단순할 수 있습니다.

다만 이 코드만으로 완전한 보안 구성이 끝나는 것은 아닙니다.

추가로 다음 항목을 구현해야 합니다.

- 실제 인증 체계
- `RoomAccessPolicy` 구현
- STOMP SEND 및 SUBSCRIBE 권한 검증
- 메시지 크기 제한
- 메시지 타입별 데이터 검증
- 연결 종료 시 세션 정리
- 중복 연결 및 재연결 처리

---

### 개선된 WebSocket 메시지 브로커 설정

앞선 사용자 전용 메시지 구조를 사용하려면 `/queue` 경로도 활성화하는 것이 좋습니다.

```java
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig
        implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(
            MessageBrokerRegistry config
    ) {

        config.enableSimpleBroker(
                "/topic",
                "/queue"
        );

        config.setApplicationDestinationPrefixes("/app");

        config.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(
            StompEndpointRegistry registry
    ) {

        registry.addEndpoint("/ws-signaling")
                .setAllowedOriginPatterns(
                        "http://localhost:3000",
                        "https://app.example.com"
                )
                .withSockJS();
    }
}
```

이 구조에서는 다음과 같은 목적지를 사용합니다.

| 목적지 | 의미 |
|---|---|
| `/ws-signaling` | WebSocket/SockJS 연결 엔드포인트 |
| `/app/signal/{roomId}` | 클라이언트가 서버로 메시지 전송 |
| `/topic/room/{roomId}` | 방 전체 브로드캐스트 |
| `/user/queue/signaling` | 사용자별 시그널링 메시지 구독 |

클라이언트는 다음 경로를 구독하면 자신의 개인 메시지를 수신할 수 있습니다.

```text
/user/queue/signaling
```

서버는 다음 메서드로 메시지를 전달합니다.

```java
messagingTemplate.convertAndSendToUser(
        receiver,
        "/queue/signaling",
        response
);
```

Spring이 사용자 식별자와 세션을 기준으로 메시지를 라우팅합니다.

---

### JavaScript에서 STOMP 연결하기

브라우저에서는 SockJS와 STOMP 클라이언트 라이브러리를 사용할 수 있습니다.

아래 예제는 인증된 HTTP 세션을 사용하며, Signaling Server가 해당 사용자를 Principal로 인식한다는 전제입니다.

```javascript
const socket = new SockJS(
    "http://localhost:8080/ws-signaling"
);

const stompClient = Stomp.over(socket);

stompClient.connect(
    {},
    () => {

        console.log("Signaling Server 연결 성공");

        stompClient.subscribe(
            "/user/queue/signaling",
            (message) => {

                const signal = JSON.parse(message.body);

                handleSignalingMessage(signal);
            }
        );
    }
);
```

연결이 성공하면 `/user/queue/signaling`을 구독합니다.

이후 서버가 해당 사용자에게 메시지를 전송하면 `handleSignalingMessage()`가 실행됩니다.

예를 들어 Offer를 전송하려면 다음과 같이 작성할 수 있습니다.

```javascript
function sendOffer(roomId, receiver, offer) {

    const message = {
        type: "OFFER",
        receiver: receiver,
        data: offer
    };

    stompClient.send(
        `/app/signal/${roomId}`,
        {},
        JSON.stringify(message)
    );
}
```

서버는 요청을 수신하고 지정된 사용자에게 전달합니다.

이러한 방식으로 WebRTC와 STOMP를 연결할 수 있습니다.

---

### RTCPeerConnection 생성하기

실제 WebRTC 연결은 브라우저에서 생성합니다.

```javascript
const peerConnection = new RTCPeerConnection({

    iceServers: [
        {
            urls: "stun:stun.l.google.com:19302"
        }
    ]
});
```

이 코드는 STUN 서버를 이용해 ICE Candidate를 수집할 수 있도록 설정합니다.

실제 서비스에서는 TURN 서버도 준비하는 것이 좋습니다.

```javascript
const peerConnection = new RTCPeerConnection({

    iceServers: [
        {
            urls: "stun:stun.l.google.com:19302"
        },
        {
            urls: "turn:turn.example.com:3478",
            username: "temporary-user",
            credential: "temporary-password"
        }
    ]
});
```

TURN 서버 주소와 인증 정보는 예시입니다.

운영 환경에서는 실제 TURN 서버와 유효한 인증 정보가 필요합니다.

---

### 카메라와 마이크 스트림 연결하기

```javascript
const localStream =
    await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
    });

for (const track of localStream.getTracks()) {

    peerConnection.addTrack(
        track,
        localStream
    );
}
```

이렇게 하면 로컬 미디어 트랙을 `RTCPeerConnection`에 추가할 수 있습니다.

상대방의 미디어 트랙은 다음과 같이 수신할 수 있습니다.

```javascript
peerConnection.ontrack = (event) => {

    const remoteStream = event.streams[0];

    if (!remoteStream) {
        return;
    }

    const remoteVideo =
        document.getElementById("remoteVideo");

    remoteVideo.srcObject = remoteStream;
};
```

---

### Offer 생성 및 전달

사용자 A가 사용자 B에게 연결을 요청한다고 가정하겠습니다.

```javascript
async function createAndSendOffer(
        roomId,
        receiver
) {

    const offer =
        await peerConnection.createOffer();

    await peerConnection.setLocalDescription(offer);

    sendOffer(
        roomId,
        receiver,
        peerConnection.localDescription
    );
}
```

이 과정은 다음 순서로 진행됩니다.

```text
Offer 생성
    |
    v
Local Description 설정
    |
    v
STOMP 메시지 생성
    |
    v
Signaling Server 전송
    |
    v
상대방에게 전달
```

---

### Answer 생성 및 전달

상대방이 Offer를 수신하면 다음과 같이 처리할 수 있습니다.

```javascript
async function handleOffer(
        roomId,
        sender,
        offer
) {

    await peerConnection.setRemoteDescription(offer);

    const answer =
        await peerConnection.createAnswer();

    await peerConnection.setLocalDescription(answer);

    stompClient.send(
        `/app/signal/${roomId}`,
        {},
        JSON.stringify({
            type: "ANSWER",
            receiver: sender,
            data: peerConnection.localDescription
        })
    );
}
```

이제 Offer를 보낸 사용자는 Answer를 수신할 수 있습니다.

```javascript
async function handleAnswer(answer) {

    await peerConnection.setRemoteDescription(answer);
}
```

---

### ICE Candidate 전달하기

ICE Candidate가 발견되면 다음과 같이 상대방에게 전달합니다.

```javascript
peerConnection.onicecandidate = (event) => {

    if (!event.candidate) {
        return;
    }

    stompClient.send(
        `/app/signal/${roomId}`,
        {},
        JSON.stringify({
            type: "ICE",
            receiver: remoteUserId,
            data: event.candidate.toJSON()
        })
    );
};
```

상대방은 수신한 Candidate를 자신의 `RTCPeerConnection`에 추가합니다.

```javascript
async function handleIce(candidate) {

    await peerConnection.addIceCandidate(
        new RTCIceCandidate(candidate)
    );
}
```

다만 원격 SDP가 설정되기 전에 ICE Candidate를 추가하면 오류가 발생할 수 있습니다.

따라서 실무에서는 원격 SDP 설정 완료 여부를 확인하고, 필요한 경우 Candidate를 임시 저장해야 합니다.

---

### Trickle ICE의 비동기 처리 문제

Trickle ICE를 사용하면 Candidate를 발견하는 즉시 전송합니다.

하지만 이 과정에서 메시지 처리 순서 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
Offer 수신
    |
    v
setRemoteDescription() 실행
    |
    | 아직 완료되지 않음
    |
    v
ICE Candidate 수신
    |
    v
addIceCandidate() 실행
    |
    v
오류 발생 가능
```

이를 해결하기 위해 Candidate를 임시로 저장할 수 있습니다.

```javascript
const pendingCandidates = [];

async function handleIceCandidate(candidate) {

    if (!peerConnection.remoteDescription) {

        pendingCandidates.push(candidate);

        return;
    }

    await peerConnection.addIceCandidate(
        new RTCIceCandidate(candidate)
    );
}
```

원격 SDP 설정이 완료되면 저장된 Candidate를 처리합니다.

```javascript
async function applyRemoteDescription(description) {

    await peerConnection.setRemoteDescription(description);

    while (pendingCandidates.length > 0) {

        const candidate = pendingCandidates.shift();

        await peerConnection.addIceCandidate(
            new RTCIceCandidate(candidate)
        );
    }
}
```

이 코드는 기본적인 처리 원리를 보여줍니다.

실제 서비스에서는 동시 처리, 재협상, ICE Restart 등으로 인해 오래된 Candidate가 섞이지 않도록 추가적인 상태 관리가 필요합니다.

---

### WebRTC 연결 상태 확인하기

WebRTC에서는 연결 상태를 이벤트로 확인할 수 있습니다.

```javascript
peerConnection.onconnectionstatechange = () => {

    console.log(
        "Connection State:",
        peerConnection.connectionState
    );
};
```

대표적인 연결 상태는 다음과 같습니다.

| 상태 | 의미 |
|---|---|
| `new` | 연결이 초기 상태 |
| `connecting` | 연결 설정 진행 |
| `connected` | 연결 성공 |
| `disconnected` | 일시적으로 연결이 끊긴 상태 |
| `failed` | 연결 실패 |
| `closed` | 연결 종료 |

ICE 연결 상태도 별도로 확인할 수 있습니다.

```javascript
peerConnection.oniceconnectionstatechange = () => {

    console.log(
        "ICE State:",
        peerConnection.iceConnectionState
    );
};
```

이렇게 하면 SDP 교환 이후 실제 연결이 성공했는지 확인할 수 있습니다.

중요한 것은 **WebSocket 연결 성공과 WebRTC 연결 성공을 서로 다른 상태로 관리해야 한다는 점**입니다.

Signaling Server와의 연결이 성공했더라도 ICE 연결은 실패할 수 있기 때문입니다.

---

### 구조

지금까지 설명한 구조를 Spring Boot 백엔드와 브라우저 관점에서 정리해 보겠습니다.

```mermaid
flowchart TD
    A["Browser A"]
    B["Browser B"]

    SA["STOMP Client A"]
    SB["STOMP Client B"]

    WS["Spring WebSocket"]

    CTRL["SignalingController"]

    BR["Simple Message Broker"]

    PC1["RTCPeerConnection A"]
    PC2["RTCPeerConnection B"]

    STUN["STUN Server"]
    TURN["TURN Server"]

    A --> SA
    B --> SB

    SA <-->|"STOMP"| WS
    SB <-->|"STOMP"| WS

    WS --> CTRL

    CTRL --> BR

    BR --> WS

    A --> PC1
    B --> PC2

    PC1 -.-> STUN
    PC2 -.-> STUN

    PC1 <-->|"직접 미디어 연결"| PC2

    PC1 -.->|"Relay"| TURN
    TURN -.->|"Relay"| PC2
```

이 구조에서는 두 가지 통신을 구분해야 합니다.

#### Signaling Plane

연결 설정과 관련된 메시지를 전달하는 영역입니다.

```text
Offer

Answer

ICE Candidate
```

Spring Boot와 STOMP가 담당하는 영역입니다.

#### Media Plane

실제 음성과 영상 데이터를 전달하는 영역입니다.

```text
Audio

Video
```

WebRTC가 담당하는 영역입니다.

따라서 Spring Boot 서버는 미디어를 직접 처리하지 않고도 실시간 통신 서비스의 연결을 관리할 수 있습니다.

---

### 실무에서의 활용

#### 1. Raw WebSocket과 STOMP 중 적절한 방식 선택하기

시그널링 서버는 Raw WebSocket으로도 구현할 수 있습니다.

이 경우 메시지 파싱과 라우팅, 세션 관리 등을 직접 구현해야 합니다.

반면 STOMP를 사용하면 Spring이 제공하는 메시지 브로커와 목적지 기반 메시징 구조를 활용할 수 있습니다.

| 방식 | 장점 | 고려할 점 |
|---|---|---|
| Raw WebSocket | 단순한 메시지 구조, 직접 제어 가능 | 메시지 라우팅 직접 구현 |
| STOMP | 발행·구독 모델 및 Spring 통합 | 프로토콜과 브로커 구조 이해 필요 |

단순한 1:1 연결만 필요하다면 Raw WebSocket이 충분할 수 있습니다.

반면 다양한 채널과 구독 기반 메시징이 필요하다면 STOMP가 편리할 수 있습니다.

#### 2. Signaling Server의 인증을 반드시 분리하기

쿼리 파라미터로 전달된 사용자 ID를 그대로 Principal로 사용하면 사용자 사칭 문제가 발생할 수 있습니다.

따라서 다음을 구분해야 합니다.

```text
클라이언트가 주장하는 사용자 ID
```

```text
서버가 인증한 사용자 ID
```

실제 서비스에서는 인증된 사용자 정보를 기준으로 송신자와 수신자를 검증해야 합니다.

#### 3. 방 접근 권한을 확인하기

Signaling Server에서는 메시지를 어느 방으로 전달할지 결정합니다.

따라서 해당 사용자가 그 방에 참가할 수 있는지 확인해야 합니다.

메시지 전송뿐 아니라 브로커 목적지 구독도 권한 검증이 필요합니다.

특히 `/topic/room/{roomId}`와 같은 브로드캐스트 목적지는 구독 권한을 제한하지 않으면 다른 사용자가 메시지를 수신할 가능성이 있습니다.

#### 4. 개인 메시지와 브로드캐스트를 분리하기

초기 연결 알림이나 방 상태 변경은 브로드캐스트로 처리할 수 있습니다.

반면 특정 사용자의 Offer, Answer, ICE Candidate는 개인 메시지로 전달할 수 있습니다.

```text
방 전체 메시지

/topic/room/{roomId}
```

```text
개인 메시지

/user/queue/signaling
```

메시지 목적을 분리하면 라우팅 구조를 이해하기 쉽고 불필요한 메시지 전달을 줄일 수 있습니다.

#### 5. TURN 서버를 준비하기

로컬 개발 환경에서는 직접 P2P 연결이 쉽게 성공할 수 있습니다.

하지만 실제 사용자는 다양한 네트워크를 사용합니다.

일부 회사 네트워크에서는 UDP 통신이 제한될 수 있으며, NAT 환경에 따라 직접 연결이 실패할 수 있습니다.

따라서 운영 서비스에서는 TURN 서버를 구성하는 것이 중요합니다.

TURN 서버를 제공하지 않으면 일부 사용자 환경에서 통화 연결에 실패할 수 있습니다.

#### 6. TURN 서버의 네트워크 비용을 고려하기

TURN을 사용하면 서버가 미디어 데이터를 중계합니다.

따라서 사용자가 많아질수록 중계 서버의 네트워크 비용이 증가할 수 있습니다.

다음과 같은 지표를 관리하면 좋습니다.

- TURN 중계 연결 비율
- 직접 연결 성공률
- ICE 연결 실패율
- 평균 연결 설정 시간
- TURN 대역폭 사용량

이러한 지표를 통해 연결 안정성과 운영 비용을 함께 분석할 수 있습니다.

#### 7. WebSocket 연결과 WebRTC 연결을 별도로 모니터링하기

WebSocket 연결이 정상적이어도 WebRTC 연결이 실패할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
WebSocket 연결 성공
    |
    v
Offer 전송 성공
    |
    v
Answer 수신 성공
    |
    v
ICE Candidate 교환
    |
    v
ICE 연결 실패
```

이 경우 Signaling Server 자체에는 문제가 없을 수도 있습니다.

원인은 NAT, 방화벽, TURN 서버 설정 등일 수 있습니다.

따라서 서버의 WebSocket 로그와 클라이언트의 ICE 연결 상태를 구분해 기록하는 것이 좋습니다.

#### 8. Simple Broker의 한계 이해하기

Spring의 Simple Broker는 간단한 메시징 환경을 제공하지만 단일 애플리케이션 인스턴스 내부에서 동작하는 구조입니다.

여러 서버가 존재한다면 문제가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

```text
User_914
    |
    v
Signaling Server A
```

```text
User_494
    |
    v
Signaling Server B
```

서버 A는 서버 B에 연결된 WebSocket 세션을 직접 가지고 있지 않습니다.

따라서 메시지를 전달하기 위한 별도의 구조가 필요합니다.

이러한 환경에서는 외부 STOMP 브로커를 연동하는 Broker Relay 방식이나 별도의 서버 간 메시징 구조를 고려할 수 있습니다.

#### 9. 연결 종료와 세션 정리를 구현하기

WebRTC 연결이 종료되었다면 관련 리소스를 정리해야 합니다.

예를 들어 다음과 같습니다.

```javascript
peerConnection.close();
```

카메라와 마이크 트랙도 필요한 경우 종료할 수 있습니다.

```javascript
localStream.getTracks().forEach(track => {

    track.stop();

});
```

또한 Signaling Server에서는 방에서 퇴장한 사용자의 상태를 정리하고 다른 참여자에게 알릴 수 있습니다.

이러한 정리 작업을 누락하면 더 이상 존재하지 않는 사용자에게 메시지를 전달하려는 문제가 발생할 수 있습니다.

#### 10. ICE Restart를 고려하기

모바일 환경에서는 네트워크가 자주 변경될 수 있습니다.

예를 들어 다음과 같습니다.

```text
Wi-Fi 연결
    |
    v
WebRTC 통화
    |
    v
모바일 네트워크 전환
    |
    v
기존 연결 경로 사용 불가능
```

이 경우 기존 ICE 연결이 실패할 수 있습니다.

WebRTC에서는 새로운 연결 후보를 확보하고 연결 경로를 다시 설정하기 위해 ICE Restart를 활용할 수 있습니다.

따라서 모바일 환경을 지원하는 서비스에서는 연결 복구 정책을 함께 설계해야 합니다.

#### 11. 동시에 Offer를 생성하는 상황을 고려하기

두 사용자가 동시에 Offer를 생성하면 협상 충돌이 발생할 수 있습니다.

이를 Glare라고 합니다.

단순한 구현에서는 한 사용자를 Offer 생성자로 지정하는 방식으로 충돌을 줄일 수 있습니다.

더 일반적인 환경에서는 WebRTC의 Perfect Negotiation 패턴을 검토할 수 있습니다.

이러한 설계는 여러 사용자의 연결 상태가 동시에 변경될 수 있는 서비스에서 중요합니다.

#### 12. WebRTC 통신 품질을 측정하기

WebRTC 연결이 성공했다고 해서 통신 품질이 항상 좋은 것은 아닙니다.

실제 환경에서는 다음 문제가 발생할 수 있습니다.

- 패킷 손실
- 지연 시간 증가
- 음성 끊김
- 영상 품질 저하
- 네트워크 혼잡

이를 분석하기 위해 `getStats()` API를 사용할 수 있습니다.

```javascript
const stats = await peerConnection.getStats();

stats.forEach((report) => {

    if (report.type === "inbound-rtp") {

        console.log({
            kind: report.kind,
            packetsReceived: report.packetsReceived,
            packetsLost: report.packetsLost,
            jitter: report.jitter
        });
    }
});
```

이러한 통계를 통해 미디어 수신 상태를 확인할 수 있습니다.

다만 실제 제공되는 필드는 브라우저와 미디어 유형, 통계 객체에 따라 달라질 수 있습니다.

---

### WebRTC와 Spring Boot를 함께 사용할 때의 핵심 설계 기준

지금까지 살펴본 내용을 정리하면 다음과 같습니다.

| 설계 요소 | 핵심 고려사항 |
|---|---|
| WebRTC | 미디어 전송과 연결 상태 관리 |
| STUN | 외부 주소 매핑 확인 |
| TURN | 직접 연결 실패 시 중계 |
| SDP | 미디어 세션 정보 교환 |
| ICE | 실제 연결 경로 검사 |
| Signaling Server | Offer, Answer, ICE Candidate 전달 |
| Spring WebSocket | 클라이언트와의 지속적인 연결 |
| STOMP | 메시지 목적지와 발행·구독 |
| SockJS | 대체 전송 방식 지원 |
| SimpMessagingTemplate | 브로드캐스트 및 개인 메시지 발행 |
| Principal | 사용자 식별 |
| Spring Security | 사용자 인증 및 접근 권한 |
| Message Broker | 구독자에게 메시지 전달 |
| ICE Restart | 네트워크 변경에 대응 |
| WebRTC Stats | 통신 품질 모니터링 |

WebRTC와 Signaling Server는 서로 다른 책임을 가집니다.

WebRTC는 실제 미디어 연결을 담당합니다.

Signaling Server는 연결에 필요한 정보를 전달합니다.

Spring Boot에서는 WebSocket과 STOMP를 이용해 이러한 메시지 전달 구조를 구현할 수 있습니다.

---

### 정리

WebRTC는 브라우저와 애플리케이션 사이에서 실시간 음성, 영상, 데이터를 교환하기 위한 기술입니다.

가능한 경우 두 사용자 사이에 직접 P2P 연결을 구성할 수 있으며, 직접 연결이 불가능한 상황에서는 TURN 서버를 이용할 수 있습니다.

하지만 두 사용자가 직접 연결하려면 여러 정보가 필요합니다.

먼저 NAT 환경에서 외부에 노출되는 주소와 포트 정보를 확인해야 합니다.

이 과정에서 STUN을 활용할 수 있습니다.

이후 서로 어떤 미디어를 송수신할지 결정하기 위해 SDP Offer와 Answer를 교환합니다.

SDP는 미디어 세션의 특성을 표현하는 형식이며, 실제 영상과 음성을 전송하는 프로토콜 자체는 아닙니다.

또한 ICE Candidate를 교환하여 서로 연결 가능한 네트워크 경로를 찾습니다.

Trickle ICE를 사용하면 Candidate가 생성될 때마다 상대방에게 전달할 수 있으므로 연결 설정 지연을 줄일 수 있습니다.

이러한 정보 교환을 중계하는 역할이 Signaling Server입니다.

Spring Boot에서는 WebSocket과 STOMP를 이용해 Signaling Server를 구현할 수 있습니다.

STOMP를 사용하면 목적지 기반 메시지 전달과 구독 구조를 활용할 수 있습니다.

`@MessageMapping`으로 클라이언트 메시지를 수신하고, `SimpMessagingTemplate`으로 특정 목적지나 사용자에게 메시지를 전달할 수 있습니다.

예를 들어 다음과 같습니다.

```java
template.convertAndSend(
        "/topic/room/" + roomId,
        message
);
```

이 코드는 방 전체를 대상으로 메시지를 발행합니다.

반면 다음 코드는 특정 사용자에게 메시지를 전달합니다.

```java
template.convertAndSendToUser(
        receiver,
        "/queue/signaling",
        message
);
```

이러한 구조를 이용하면 Offer, Answer, ICE Candidate를 대상에 맞게 전달할 수 있습니다.

다만 실제 서비스에서는 사용자 인증과 방 접근 권한 검증이 필요합니다.

특히 클라이언트가 전달한 사용자 ID를 그대로 Principal로 등록하거나 송신자 정보로 사용하는 것은 위험할 수 있습니다.

따라서 인증된 사용자 정보를 기준으로 메시지를 처리해야 합니다.

또한 여러 서버 인스턴스를 운영한다면 Simple Broker만으로는 서버 간 메시지를 전달하기 어려울 수 있으므로 별도의 확장 구조도 고려해야 합니다.

결국 WebRTC 기반 실시간 통신 서비스를 설계할 때는 다음 세 가지를 명확하게 구분해야 합니다.

**첫째, SDP와 ICE Candidate는 연결을 설정하기 위한 정보입니다.**

**둘째, Signaling Server는 이러한 정보를 올바른 상대방에게 전달합니다.**

**셋째, 실제 음성과 영상은 WebRTC가 선택한 통신 경로를 통해 전달됩니다.**

이 세 가지 책임을 구분하면 WebRTC 연결 과정을 이해하기 쉬워지고, 연결 실패나 메시지 전달 문제를 분석할 때도 원인을 단계적으로 추적할 수 있습니다.

#### 한 줄 요약

**WebRTC는 SDP와 ICE Candidate를 Signaling Server를 통해 교환하고, ICE·STUN·TURN을 이용해 통신 가능한 네트워크 경로를 확보한 뒤 실시간 미디어를 전달하는 기술입니다. Spring Boot에서는 WebSocket, STOMP, SockJS, SimpMessagingTemplate을 활용해 브로드캐스트와 사용자별 메시지 전달을 처리하는 Signaling Server를 구현할 수 있습니다.**
