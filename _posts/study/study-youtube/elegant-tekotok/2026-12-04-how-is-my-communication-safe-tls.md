---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 제제의 내 통신은 어떻게 안전해질까? - TLS
date: '2026-12-04 00:00:00 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 제제의 내 통신은 어떻게 안전해질까? - TLS
[https://youtu.be/IlzO3IcJspg?si=fIHlrZmsC2ot5t4f](https://youtu.be/IlzO3IcJspg?si=fIHlrZmsC2ot5t4f)

# 제제의 내 통신은 어떻게 안전해질까? - TLS
* toc
{:toc}

---


### TLS 완벽 이해 - 인증, 암호화, 무결성과 TLS 1.3 핸드셰이크 동작 원리

웹 서비스에서 로그인하거나 결제를 진행할 때 우리는 자연스럽게 개인정보를 입력합니다.

예를 들어 온라인 쇼핑몰에서 상품을 구매한다고 가정하겠습니다.

사용자는 다음과 같은 정보를 서버에 전달합니다.

- 아이디와 비밀번호
- 배송지 주소
- 주문 상품 정보
- 결제 관련 정보

이러한 정보가 인터넷을 통해 전달될 때 어떤 방식으로 보호되는지 생각해 본 적이 있을까요?

일반적인 웹 서비스에서는 클라이언트와 서버가 HTTP를 이용해 데이터를 주고받습니다.

하지만 HTTP만 사용하고 별도의 보호 장치가 없다면 네트워크 중간에서 데이터를 확인하거나 변조할 수 있는 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 요청을 생각해 보겠습니다.

```http
POST /api/orders HTTP/1.1
Host: shop.example.com
Content-Type: application/json

{
  "productId": 100,
  "quantity": 1,
  "deliveryAddress": "서울특별시 노원구"
}
```

이 요청이 평문으로 전송된다면 네트워크 중간에서 패킷을 관찰할 수 있는 공격자가 주문 정보를 확인할 수 있습니다.

더 심각한 문제는 공격자가 데이터를 변경하는 상황입니다.

예를 들어 배송지 주소를 공격자의 주소로 변경한다면 어떻게 될까요?

```json
{
  "productId": 100,
  "quantity": 1,
  "deliveryAddress": "공격자가 지정한 주소"
}
```

서버가 데이터 변조 여부를 확인할 수 없다면 잘못된 주소로 상품을 배송할 수도 있습니다.

또한 사용자가 정상적인 서버라고 생각했지만 실제로는 공격자가 운영하는 서버에 접속했다면 로그인 정보가 탈취될 수 있습니다.

이러한 문제를 해결하기 위해 사용되는 기술이 **TLS(Transport Layer Security)**입니다.

TLS는 클라이언트와 서버가 신뢰할 수 없는 네트워크를 통해 통신하더라도 데이터를 안전하게 교환할 수 있도록 지원하는 보안 프로토콜입니다.

대표적으로 다음 세 가지 보안 속성을 제공합니다.

| 보안 속성 | 해결하려는 문제 |
|---|---|
| 인증(Authentication) | 통신 상대방을 신뢰할 수 있는가? |
| 기밀성(Confidentiality) | 제3자가 통신 내용을 읽을 수 있는가? |
| 무결성(Integrity) | 데이터가 중간에 변조되었는지 확인할 수 있는가? |

TLS는 HTTPS의 핵심 보안 기술이기도 합니다.

그런데 여기서 여러 질문이 생깁니다.

- 서버가 진짜인지 어떻게 확인할 수 있을까요?
- 처음 통신하는 클라이언트와 서버가 어떻게 동일한 암호화 키를 만들까요?
- 암호화된 데이터가 중간에서 변경되었는지 어떻게 확인할까요?
- 인증서에 포함된 공개키는 실제로 어떤 역할을 할까요?
- TLS 핸드셰이크에서는 어떤 메시지가 오갈까요?
- TLS 1.2와 TLS 1.3은 어떤 차이가 있을까요?

이러한 질문을 이해하려면 TLS가 등장하게 된 배경부터 살펴봐야 합니다.

---

### 개념

#### TLS란?

TLS는 Transport Layer Security의 약자입니다.

네트워크를 통해 데이터를 전달할 때 통신 상대방을 인증하고, 데이터의 기밀성과 무결성을 보호하기 위한 보안 프로토콜입니다.

일반적인 HTTPS 통신 구조는 다음과 같이 표현할 수 있습니다.

```mermaid
flowchart TD
    A["Application Layer<br/>HTTP"]

    B["TLS<br/>암호화 및 무결성 보호"]

    C["TCP"]

    D["IP"]

    A --> B
    B --> C
    C --> D
```

여기서 TLS는 HTTP 메시지를 보호하는 역할을 합니다.

애플리케이션이 HTTP 요청을 생성하면 TLS 계층에서 해당 데이터를 암호화하고 무결성 보호 정보를 추가한 뒤 전송합니다.

서버에서는 TLS 계층이 데이터를 복호화하고 무결성을 확인한 다음 HTTP 요청을 처리할 수 있도록 전달합니다.

개념적으로 다음과 같습니다.

```text
Client
    |
    | HTTP Request
    v
TLS 암호화
    |
    | 암호화된 데이터
    v
Network
    |
    v
TLS 복호화 및 검증
    |
    | HTTP Request
    v
Server Application
```

따라서 HTTPS는 HTTP와 TLS가 결합된 통신 방식이라고 이해할 수 있습니다.

다만 HTTP/3에서는 TCP 대신 QUIC을 사용하며, QUIC은 TLS 1.3을 통합하여 보안 연결을 설정합니다.

즉, 모든 TLS 기반 통신이 반드시 TCP 위에서 동작하는 것은 아닙니다.

---

### 왜 사용하는가?

TLS가 필요한 이유를 이해하기 위해 온라인 쇼핑몰에서 상품을 구매하는 상황을 생각해 보겠습니다.

사용자는 상품을 구매하기 위해 쇼핑몰에 접속합니다.

그리고 로그인, 결제, 배송지 입력을 차례대로 진행합니다.

그런데 이 과정에서 세 가지 보안 문제가 발생할 수 있습니다.

#### 1. 잘못된 서버와 통신하는 문제

사용자가 다음 주소에 접속하려고 한다고 가정하겠습니다.

```text
https://shop.example.com
```

하지만 공격자가 DNS 응답을 조작하거나 네트워크 통신을 가로채서 다른 서버로 연결을 유도할 수 있습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Attacker
    participant S as Real Server

    C->>A: shop.example.com 접속 시도

    Note over A: 공격자가 통신 경로 조작

    A-->>C: 공격자 서버로 연결 유도

    C->>A: 로그인 정보 전달

    Note over A: 계정 정보 탈취
```

사용자가 서버의 신원을 확인할 수 없다면 정상적인 서버인지 구분하기 어렵습니다.

이러한 문제를 **인증(Authentication) 문제**라고 합니다.

TLS는 서버 인증서를 검증하여 사용자가 의도한 도메인에 해당하는 서버와 통신하고 있는지 확인하도록 지원합니다.

단, 사용자가 애초에 피싱 사이트의 도메인으로 접속한 경우에는 별도의 문제가 됩니다.

이 차이는 인증서를 설명할 때 자세히 살펴보겠습니다.

#### 2. 통신 내용이 노출되는 문제

이번에는 사용자가 정상적인 쇼핑몰 서버에 접속했다고 가정하겠습니다.

그런데 네트워크 중간에 공격자가 존재합니다.

사용자가 다음과 같은 데이터를 전송합니다.

```http
POST /api/payments HTTP/1.1
Host: shop.example.com
Content-Type: application/json

{
  "orderId": 100,
  "paymentMethod": "CARD",
  "amount": 50000
}
```

평문 통신이라면 공격자가 요청 내용을 관찰할 수 있습니다.

```mermaid
flowchart LR
    C["Client"]

    A["Attacker"]

    S["Server"]

    C -->|"평문 데이터"| A
    A -->|"데이터 전달"| S

    A -.->|"내용 확인"| L["주문 및 결제 정보"]
```

이러한 문제를 **기밀성(Confidentiality) 문제**라고 합니다.

TLS는 데이터를 암호화하여 중간에서 패킷을 가로채더라도 내용을 쉽게 읽을 수 없도록 보호합니다.

#### 3. 통신 데이터가 변경되는 문제

사용자가 배송지를 입력한다고 가정하겠습니다.

```json
{
  "orderId": 100,
  "deliveryAddress": "서울특별시 노원구"
}
```

그런데 공격자가 네트워크 중간에서 배송지를 변경합니다.

```json
{
  "orderId": 100,
  "deliveryAddress": "공격자가 지정한 주소"
}
```

서버가 변조 여부를 확인할 수 없다면 공격자가 변경한 데이터를 정상적인 요청으로 처리할 수 있습니다.

이러한 문제를 **무결성(Integrity) 문제**라고 합니다.

TLS는 데이터가 전송 과정에서 변경되었는지 검증할 수 있는 암호학적 메커니즘을 제공합니다.

세 가지 문제를 정리하면 다음과 같습니다.

| 상황 | 문제 | 필요한 보안 기능 |
|---|---|---|
| 가짜 서버로 연결됨 | 상대방을 신뢰할 수 없음 | 인증 |
| 로그인 정보가 노출됨 | 통신 내용이 공개됨 | 기밀성 |
| 배송지 주소가 변경됨 | 데이터가 변조됨 | 무결성 |

TLS는 이러한 문제를 함께 해결하도록 설계되었습니다.

---

### SSL과 TLS의 차이

#### SSL이란?

SSL은 Secure Sockets Layer의 약자입니다.

인터넷 통신의 보안을 강화하기 위해 Netscape에서 개발한 프로토콜입니다.

SSL은 이후 여러 차례 개선되었으며 TLS라는 이름으로 발전했습니다.

일반적으로 다음과 같은 버전의 발전 과정을 생각할 수 있습니다.

| 프로토콜 | 특징 |
|---|---|
| SSL 2.0 | 초기 SSL 프로토콜 |
| SSL 3.0 | SSL의 개선 버전 |
| TLS 1.0 | SSL 3.0 이후 표준화된 TLS |
| TLS 1.1 | 보안 기능 개선 |
| TLS 1.2 | 암호화 알고리즘과 보안 기능 개선 |
| TLS 1.3 | 핸드셰이크 및 암호화 구조 개선 |

현재 SSL 2.0과 SSL 3.0은 안전하지 않은 오래된 프로토콜입니다.

TLS 1.0과 TLS 1.1도 더 이상 사용하지 않는 것이 권장됩니다.

현대적인 시스템에서는 TLS 1.3을 우선적으로 사용하고, 호환성이 필요한 환경에서 TLS 1.2를 지원하는 방식을 고려할 수 있습니다.

여기서 중요한 차이가 있습니다.

2026년 7월 공개된 **RFC 9846은 기존 TLS 1.3 표준인 RFC 8446을 대체**했습니다.

RFC 9846은 TLS 1.3의 기본적인 프로토콜 버전을 변경하지 않으면서 일부 요구사항을 강화하고 기존 설명을 명확하게 정리한 표준입니다.

따라서 TLS 1.3의 핵심 동작 원리는 유지되지만, 최신 표준을 검토할 때는 RFC 9846을 기준으로 확인하는 것이 적절합니다.

#### SSL 인증서와 TLS 인증서는 다른 것일까?

실무에서는 여전히 다음과 같은 표현을 사용합니다.

```text
SSL 인증서

SSL 적용

SSL 인증서 갱신
```

하지만 현대적인 HTTPS 서비스에서 실제로 사용되는 프로토콜은 일반적으로 TLS입니다.

일상적으로 사용하는 SSL 인증서라는 표현은 보통 TLS 통신에 사용되는 X.509 인증서를 의미합니다.

즉, 기존에 SSL 인증서라고 불리던 것이 현대적인 TLS 연결에서도 사용되는 것입니다.

---

### TLS가 제공하는 세 가지 보안 기능

TLS의 보안 구조는 크게 다음과 같이 이해할 수 있습니다.

```mermaid
flowchart TD
    A["TLS"]

    A --> B["Authentication"]
    A --> C["Confidentiality"]
    A --> D["Integrity"]

    B --> E["인증서와 전자서명"]

    C --> F["키 교환과 대칭키 암호화"]

    D --> G["AEAD 인증 태그"]
```

각각의 기술이 어떻게 동작하는지 살펴보겠습니다.

---

### 인증(Authentication) - 서버의 신원을 어떻게 확인할까?

#### 1. 통신 상대방을 신뢰해야 하는 이유

사용자가 온라인 쇼핑몰에 접속한다고 가정하겠습니다.

```text
https://shop.example.com
```

브라우저는 해당 도메인에 연결합니다.

하지만 단순히 네트워크 연결에 성공했다는 사실만으로 서버가 정상적인 쇼핑몰 서버라는 것을 보장할 수는 없습니다.

공격자가 DNS 응답을 조작하거나 통신 경로를 가로챌 수 있기 때문입니다.

따라서 클라이언트는 연결된 서버가 자신이 의도한 도메인에 대한 정당한 인증 정보를 가지고 있는지 확인해야 합니다.

이 문제를 해결하기 위해 TLS에서는 디지털 인증서(Digital Certificate)를 사용합니다.

#### 2. CA(Certificate Authority)란?

CA는 Certificate Authority의 약자입니다.

디지털 인증서를 발급하는 인증 기관입니다.

CA는 인증서를 발급하는 과정에서 인증 대상에 대한 정해진 검증 절차를 수행합니다.

대표적인 도메인 검증 인증서(DV Certificate)에서는 신청자가 해당 도메인을 통제할 수 있는지 확인합니다.

예를 들어 다음과 같은 도메인이 있다고 가정하겠습니다.

```text
shop.example.com
```

인증서 발급 과정에서 CA는 신청자가 해당 도메인에 대한 통제 권한을 가지고 있는지 확인할 수 있습니다.

검증에 성공하면 해당 도메인과 공개키 등의 정보를 포함한 인증서를 발급합니다.

이러한 인증서에는 CA의 디지털 서명이 포함됩니다.

#### 3. 인증서 발급 과정

인증서 발급 과정을 단순화하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant S as Server Operator
    participant CA as Certificate Authority

    S->>S: 공개키 및 개인키 준비

    S->>CA: 인증서 발급 요청

    CA->>S: 도메인 통제 권한 검증 요청

    S->>CA: 검증 절차 수행

    CA->>CA: 도메인 검증

    CA->>CA: 인증서 서명

    CA-->>S: 디지털 인증서 발급
```

서버 운영자는 인증서를 발급받은 뒤 이를 서버에 설치합니다.

이후 클라이언트가 TLS 연결을 요청하면 서버는 자신의 인증서를 전달할 수 있습니다.

여기서 중요한 점은 **서버의 개인키를 CA나 클라이언트에 전달하는 것이 아니라는 사실**입니다.

일반적인 인증서 발급 과정에서는 서버가 자신의 개인키를 안전하게 보관하고, 공개키를 포함한 인증서 발급 요청을 수행합니다.

개인키는 서버의 신원을 증명하는 데 중요한 역할을 하므로 외부로 노출되지 않도록 관리해야 합니다.

---

### 디지털 인증서에는 어떤 정보가 포함될까?

TLS에서 일반적으로 사용하는 X.509 인증서에는 다음과 같은 정보가 포함됩니다.

| 정보 | 설명 |
|---|---|
| Subject | 인증서의 주체 |
| Issuer | 인증서를 발급한 기관 |
| Subject Alternative Name | 인증서가 유효한 도메인 등의 식별자 |
| Public Key | 인증서 주체의 공개키 |
| Validity | 인증서의 유효 기간 |
| Serial Number | 인증서 일련번호 |
| Signature Algorithm | 인증서 서명 알고리즘 |
| Signature | 발급 기관의 디지털 서명 |

예를 들어 다음과 같은 정보를 가진 인증서를 생각해 보겠습니다.

```text
Subject:
    CN=shop.example.com

Issuer:
    Example Intermediate CA

Subject Alternative Name:
    DNS:shop.example.com

Public Key:
    서버의 공개키

Validity:
    Not Before: 2026-01-01
    Not After : 2026-12-31
```

위 정보는 설명을 위한 예시입니다.

실제 인증서 검증에서는 `Subject Alternative Name(SAN)`이 중요합니다.

현대적인 TLS 서버 신원 검증 표준인 RFC 9525에서는 DNS 이름을 SAN의 `dNSName`과 비교하도록 규정하고 있습니다.

따라서 예전처럼 Subject의 Common Name만으로 도메인을 검증한다고 이해해서는 안 됩니다.

---

### 클라이언트는 CA를 어떻게 신뢰할까?

여기서 한 가지 의문이 생깁니다.

**서버가 전달한 인증서에 CA의 서명이 있다고 해서 클라이언트는 어떻게 해당 CA를 신뢰할 수 있을까요?**

이를 이해하려면 인증서 체인(Certificate Chain)을 알아야 합니다.

일반적으로 인증서는 다음과 같은 신뢰 구조를 가집니다.

```mermaid
flowchart TD
    ROOT["Root CA"]

    INTERMEDIATE["Intermediate CA"]

    SERVER["Server Certificate"]

    ROOT -->|"서명 또는 신뢰 연결"| INTERMEDIATE

    INTERMEDIATE -->|"서명"| SERVER
```

브라우저나 운영체제에는 신뢰할 수 있는 루트 인증서 목록이 존재합니다.

이를 Trust Store라고 합니다.

클라이언트는 서버가 전달한 인증서와 중간 인증서 등을 이용해 신뢰할 수 있는 루트 인증서까지 연결되는 유효한 인증 경로가 있는지 확인합니다.

#### 인증서 검증 과정

클라이언트는 일반적으로 다음 사항을 확인합니다.

1. 인증서의 서명과 인증 경로가 유효한가?
2. 신뢰할 수 있는 인증 기관으로 연결되는가?
3. 인증서의 유효 기간이 적절한가?
4. 접속한 도메인이 인증서의 SAN과 일치하는가?
5. 인증서가 해당 용도로 사용될 수 있는가?
6. 적용되는 정책에 따라 인증서 상태 검증이 필요한가?

이러한 검증을 통과하면 클라이언트는 해당 인증서에 포함된 공개키를 신뢰할 수 있는 근거를 확보합니다.

하지만 인증서 자체를 검증하는 것만으로는 끝나지 않습니다.

실제 TLS 1.3에서는 서버가 해당 공개키에 대응하는 개인키를 보유하고 있음을 증명하는 과정도 수행합니다.

이때 중요한 메시지가 `CertificateVerify`입니다.

---

### 인증서가 있으면 무조건 안전한 사이트일까?

그렇지 않습니다.

이 부분은 TLS를 이해할 때 반드시 구분해야 합니다.

**CA는 사이트가 정상적인 사업을 운영하는지, 사용자를 속이지 않는지까지 보장하지 않습니다.**

예를 들어 공격자가 다음과 같은 피싱 도메인을 등록했다고 가정하겠습니다.

```text
shop-example-login.com
```

공격자가 해당 도메인을 실제로 통제하고 있다면 그 도메인에 대한 정상적인 TLS 인증서를 발급받을 수도 있습니다.

즉, 다음 두 가지는 다릅니다.

```text
이 서버가 해당 도메인에 대한
유효한 인증서를 가지고 있다.
```

```text
이 사이트는 사용자를 속이지 않는
정상적인 서비스다.
```

TLS 인증서는 첫 번째 사실을 검증하는 데 도움을 줍니다.

두 번째 사실까지 자동으로 보장하지는 않습니다.

반대로 공격자가 `shop.example.com`으로 연결되는 네트워크 경로만 조작한 상황이라면, 공격자 서버는 일반적으로 해당 도메인에 대해 유효한 인증서와 개인키를 제시할 수 없습니다.

따라서 정상적인 인증서 검증을 수행하는 브라우저는 연결을 거부하거나 보안 경고를 표시할 수 있습니다.

결국 **TLS는 접속한 도메인에 대한 인증을 제공하지만, 사용자가 선택한 도메인 자체가 신뢰할 수 있는 서비스인지는 별도의 문제**입니다.

---

### 기밀성(Confidentiality) - 데이터를 어떻게 보호할까?

인증서를 통해 서버의 신원을 확인했다고 가정하겠습니다.

하지만 서버가 정상이라는 사실만으로 통신 내용이 보호되는 것은 아닙니다.

네트워크 중간에서 데이터를 읽을 수 있다면 로그인 정보나 주문 내용이 노출될 수 있습니다.

이를 해결하기 위해 TLS는 데이터를 암호화합니다.

#### 1. 평문과 암호문

암호화되지 않은 데이터를 평문(Plaintext)이라고 합니다.

예를 들어 다음과 같습니다.

```text
Plaintext

안녕하세요.
```

암호화 알고리즘과 키를 사용해 평문을 변환하면 암호문(Ciphertext)이 만들어집니다.

```text
Plaintext
    |
    | Encryption + Key
    v
Ciphertext
```

암호문은 해당 알고리즘과 올바른 키를 사용하지 않으면 원래 내용을 알아내기 어렵도록 설계됩니다.

반대로 암호문을 원래 데이터로 되돌리는 과정을 복호화(Decryption)라고 합니다.

```text
Ciphertext
    |
    | Decryption + Key
    v
Plaintext
```

TLS는 이러한 암호화 기술을 이용해 전송 데이터를 보호합니다.

---

### 대칭키 암호화(Symmetric Encryption)란?

대칭키 암호화는 암호화와 복호화에 대응되는 동일한 비밀키를 사용하는 방식입니다.

예를 들어 다음과 같습니다.

```mermaid
flowchart LR
    A["Plaintext"]

    B["Encryption<br/>Shared Secret Key"]

    C["Ciphertext"]

    D["Decryption<br/>Shared Secret Key"]

    E["Plaintext"]

    A --> B
    B --> C
    C --> D
    D --> E
```

대표적인 대칭키 암호화 알고리즘으로 AES가 있습니다.

대칭키 암호화의 주요 장점은 대량의 데이터를 효율적으로 처리할 수 있다는 점입니다.

따라서 TLS는 실제 애플리케이션 데이터를 보호할 때 대칭키 기반 암호화를 사용합니다.

그런데 여기에는 문제가 있습니다.

**처음 만나는 클라이언트와 서버는 어떻게 동일한 비밀 정보를 확보할까요?**

예를 들어 서버가 다음과 같은 키를 사용한다고 가정하겠습니다.

```text
Secret Key = ABC123
```

이 키를 클라이언트에 평문으로 전달한다면 공격자도 해당 키를 알아낼 수 있습니다.

```text
Client ←── ABC123 ── Server
              |
              v
           Attacker
```

공격자가 비밀키를 확보하면 암호화된 데이터를 복호화할 가능성이 생깁니다.

따라서 비밀키를 네트워크에 그대로 노출하지 않고 안전하게 공유할 방법이 필요합니다.

이를 해결하기 위해 사용하는 기술이 키 교환(Key Exchange)입니다.

---

### 키 교환(Key Exchange)이란?

키 교환은 클라이언트와 서버가 암호화 통신에 사용할 공통의 비밀 정보를 안전하게 확립하는 과정입니다.

현대적인 TLS 1.3에서는 대표적으로 (EC)DHE 기반 키 교환을 사용할 수 있습니다.

여기서 ECDHE는 Elliptic Curve Diffie-Hellman Ephemeral의 약자입니다.

핵심 아이디어는 다음과 같습니다.

> 서로의 비밀값을 직접 전달하지 않고 공개 가능한 정보를 교환하여 같은 공유 비밀을 계산한다.

이 원리를 이해하기 위해 먼저 Diffie-Hellman 키 교환의 기본 개념을 살펴보겠습니다.

---

### Diffie-Hellman 키 교환 원리

#### 1. 서로 다른 개인 비밀값을 준비한다

클라이언트와 서버가 각각 자신만의 비밀값을 생성한다고 가정하겠습니다.

```text
Client

Private Value = a
```

```text
Server

Private Value = b
```

이 값들은 외부에 공개하지 않습니다.

그리고 양쪽이 공통으로 알고 있는 수학적 매개변수를 사용합니다.

이 매개변수 자체는 공개되어 있어도 됩니다.

#### 2. 공개값을 계산한다

클라이언트는 자신의 비밀값을 이용해 공개값 A를 계산합니다.

서버도 자신의 비밀값을 이용해 공개값 B를 계산합니다.

개념적으로 다음과 같습니다.

```text
Client

Private Value a
    |
    v
Public Value A
```

```text
Server

Private Value b
    |
    v
Public Value B
```

이후 공개값 A와 B를 교환합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    Note over C: Private a 생성
    Note over S: Private b 생성

    C->>S: Public A 전송
    S->>C: Public B 전송

    Note over C: B와 a로 공유 비밀 계산
    Note over S: A와 b로 공유 비밀 계산
```

#### 3. 양쪽에서 동일한 공유 비밀을 계산한다

Diffie-Hellman은 양쪽이 서로 다른 계산을 수행하더라도 동일한 결과를 얻도록 설계된 알고리즘입니다.

이 원리를 간단한 숫자로 확인해 보겠습니다.

다음 값은 수학적 구조를 설명하기 위한 작은 예제입니다.

```text
공통 매개변수

p = 23
g = 5
```

클라이언트와 서버가 각각 다음 비밀값을 선택합니다.

```text
Client Private a = 6

Server Private b = 15
```

클라이언트는 공개값을 계산합니다.

```text
A = g^a mod p

A = 5^6 mod 23

A = 8
```

서버도 공개값을 계산합니다.

```text
B = g^b mod p

B = 5^15 mod 23

B = 19
```

이제 서로 공개값을 교환합니다.

클라이언트는 서버가 전달한 B와 자신의 비밀값 a를 이용합니다.

```text
Shared Secret = B^a mod p

Shared Secret = 19^6 mod 23

Shared Secret = 2
```

서버는 클라이언트가 전달한 A와 자신의 비밀값 b를 이용합니다.

```text
Shared Secret = A^b mod p

Shared Secret = 8^15 mod 23

Shared Secret = 2
```

결과적으로 양쪽에서 동일한 공유 비밀을 얻었습니다.

```text
Client Shared Secret = 2

Server Shared Secret = 2
```

중요한 것은 다음과 같습니다.

**서로 비밀값을 직접 전달하지 않았지만 동일한 공유 비밀을 계산했습니다.**

실제 TLS에서는 이러한 작은 숫자를 사용하지 않습니다.

현대적인 TLS는 안전한 타원곡선 기반 알고리즘 등 충분한 보안 강도를 제공하는 방식을 사용합니다.

또한 실제 TLS 키 교환에서는 키 유도 함수와 추가적인 비밀값 계산 과정이 포함됩니다.

따라서 위 예제의 숫자를 실제 암호화 알고리즘에 사용해서는 안 됩니다.

---

### TLS 1.3에서는 키를 어떻게 생성할까?

TLS 1.3에서는 단순히 공유 비밀 하나를 얻고 이를 모든 암호화에 사용하는 것이 아닙니다.

키 교환으로 얻은 공유 비밀을 바탕으로 여러 용도의 키를 생성합니다.

일반적인 ECDHE 기반 연결을 단순화하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Client Ephemeral Private Key"]

    B["Server Ephemeral Private Key"]

    C["Client Key Share"]

    D["Server Key Share"]

    E["ECDHE Shared Secret"]

    F["HKDF Key Derivation"]

    G["Handshake Traffic Secrets"]

    H["Application Traffic Secrets"]

    A --> C
    B --> D

    C --> E
    D --> E

    E --> F

    F --> G
    F --> H
```

여기서 `key_share`는 키 교환에 필요한 공개 정보입니다.

비밀키 자체가 아닙니다.

클라이언트와 서버는 자신의 임시 개인키와 상대방의 공개값을 이용해 같은 공유 비밀을 계산합니다.

이후 TLS 1.3은 HKDF 기반의 키 유도 과정을 통해 여러 비밀 정보를 생성합니다.

대표적으로 다음과 같은 비밀값이 있습니다.

| 비밀 정보 | 목적 |
|---|---|
| Handshake Traffic Secret | 핸드셰이크 메시지 보호 |
| Application Traffic Secret | 애플리케이션 데이터 보호 |
| Client Traffic Key | 클라이언트에서 보내는 데이터 보호 |
| Server Traffic Key | 서버에서 보내는 데이터 보호 |

실제로는 클라이언트와 서버의 송신 방향에 따라 별도의 트래픽 키가 생성됩니다.

따라서 하나의 동일한 키를 모든 방향과 모든 단계에서 재사용한다고 이해해서는 안 됩니다.

---

### 인증서의 공개키와 ECDHE 공개키는 같은 것일까?

이 부분은 TLS를 처음 학습할 때 혼동하기 쉽습니다.

**인증서에 포함된 공개키와 ECDHE 키 교환에 사용되는 공개값은 역할이 다릅니다.**

인증서에 포함된 공개키는 서버의 신원을 인증하는 과정에서 사용됩니다.

반면 ECDHE의 임시 공개값은 통신에 사용할 공유 비밀을 계산하는 데 사용됩니다.

다음과 같이 구분할 수 있습니다.

| 구분 | 역할 |
|---|---|
| 인증서 공개키 | 서버의 신원 및 서명 검증 |
| 인증서 개인키 | 서버가 개인키를 보유하고 있음을 증명 |
| ECDHE 공개값 | 공유 비밀 계산을 위해 교환 |
| ECDHE 임시 개인키 | 공유 비밀 계산에 사용하며 외부에 노출하지 않음 |
| Application Traffic Key | 실제 애플리케이션 데이터 암호화 |

TLS 1.3에서 일반적인 인증서 기반 ECDHE 연결에서는 인증서의 공개키로 모든 HTTP 요청을 직접 암호화하지 않습니다.

대신 ECDHE를 통해 공유 비밀을 계산하고, 여기서 유도된 대칭키를 이용해 데이터를 보호합니다.

인증서의 개인키는 키 교환 과정에서 사용되는 서버의 신원을 인증하는 데 중요한 역할을 합니다.

---

### Forward Secrecy란?

ECDHE의 중요한 특징 중 하나는 Forward Secrecy를 제공할 수 있다는 점입니다.

Forward Secrecy는 나중에 서버의 장기 개인키가 유출되더라도 과거에 기록된 통신 내용을 쉽게 복호화할 수 없도록 하는 보안 속성입니다.

예를 들어 공격자가 다음 데이터를 수집했다고 가정하겠습니다.

```text
2026년 1월 TLS 통신 데이터

2026년 2월 TLS 통신 데이터

2026년 3월 TLS 통신 데이터
```

그리고 2026년 4월에 서버의 인증서 개인키가 유출되었습니다.

만약 과거 통신의 세션 키가 인증서 개인키로부터 직접 복원되는 구조라면 문제가 발생할 수 있습니다.

하지만 적절하게 구현된 ECDHE 기반 연결에서는 각 연결에서 임시 키 교환을 수행합니다.

따라서 서버의 장기 인증서 개인키만 유출되었다는 사실로 과거 세션의 공유 비밀을 계산할 수는 없습니다.

물론 실제 세션 키나 애플리케이션 서버 자체가 침해된 상황까지 모두 보호한다는 의미는 아닙니다.

Forward Secrecy는 특정 키 유출 상황에서 과거 통신을 보호하기 위한 속성입니다.

---

### 대칭키 암호화는 실제로 어떻게 적용될까?

클라이언트와 서버가 통신에 사용할 키를 확립했다고 가정하겠습니다.

이제 사용자가 다음 메시지를 전송합니다.

```text
배송지: 서울특별시 노원구
```

클라이언트는 TLS 계층에서 해당 데이터를 암호화합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Attacker
    participant S as Server

    Note over C,S: 핸드셰이크를 통해 트래픽 키 확립

    C->>C: HTTP 데이터 암호화

    C->>A: Ciphertext 전달

    Note over A: 올바른 키가 없으므로<br/>평문을 읽기 어려움

    A->>S: Ciphertext 전달

    S->>S: 무결성 검증 및 복호화
```

네트워크 중간에 공격자가 존재하더라도 암호화된 데이터를 관찰할 뿐 원래 내용을 쉽게 알아낼 수 없습니다.

이것이 TLS가 제공하는 기밀성입니다.

그런데 한 가지 문제가 남아 있습니다.

암호화된 데이터가 중간에서 변경되었다면 어떻게 해야 할까요?

이를 해결하는 것이 무결성 보호입니다.

---

### 무결성(Integrity) - 데이터 변조를 어떻게 감지할까?

#### 1. 암호화만으로 충분하지 않은 이유

암호화는 데이터의 내용을 숨기는 기능입니다.

하지만 단순히 데이터를 암호화했다는 사실만으로 모든 변조 공격을 방지할 수 있는 것은 아닙니다.

예를 들어 공격자가 암호문의 일부를 변경한다고 가정하겠습니다.

```text
정상 Ciphertext

A1 B2 C3 D4 E5
```

공격자가 중간의 값을 변경합니다.

```text
변조된 Ciphertext

A1 B2 FF D4 E5
```

서버는 받은 데이터가 정상적으로 생성된 것인지 확인할 수 있어야 합니다.

이러한 검증을 위해 현대적인 TLS에서는 인증된 암호화(Authenticated Encryption)를 사용합니다.

대표적인 방식이 AEAD입니다.

---

### AEAD(Authenticated Encryption with Associated Data)란?

AEAD는 암호화와 무결성 보호를 함께 제공하는 암호화 방식입니다.

대표적인 알고리즘은 다음과 같습니다.

- AES-GCM
- ChaCha20-Poly1305

TLS 1.3은 이러한 AEAD 기반 암호화 알고리즘을 사용합니다.

AEAD에서는 암호문과 함께 인증 태그(Authentication Tag)가 생성됩니다.

인증 태그는 암호문과 관련 메타데이터가 변경되지 않았는지 확인하는 데 사용됩니다.

#### AEAD의 입력 데이터

개념적으로 다음 정보가 사용됩니다.

```text
Plaintext

Encryption Key

Nonce

Additional Authenticated Data
```

각 요소의 의미는 다음과 같습니다.

| 요소 | 의미 |
|---|---|
| Plaintext | 암호화할 데이터 |
| Encryption Key | 암호화에 사용할 비밀키 |
| Nonce | 암호화 연산마다 사용하는 값 |
| AAD | 암호화하지 않지만 무결성 보호에 포함할 추가 데이터 |
| Authentication Tag | 데이터가 올바르게 생성되었는지 검증하는 값 |

예를 들어 TLS 레코드에서는 특정 헤더 정보가 AAD로 사용될 수 있습니다.

또한 TLS 1.3에서는 레코드 시퀀스 번호를 이용해 Nonce를 구성합니다.

여기서 시퀀스 번호는 임의로 전송 데이터 뒤에 붙이는 단순한 번호가 아니라 암호화 과정에서 중요한 역할을 수행합니다.

---

### AEAD 암호화 과정

클라이언트가 메시지를 전송한다고 가정하겠습니다.

```text
배송지: 서울특별시 노원구
```

AEAD 암호화 과정은 개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    P["Plaintext"]

    K["Encryption Key"]

    N["Nonce"]

    A["Additional Authenticated Data"]

    E["AEAD Encryption"]

    C["Ciphertext"]

    T["Authentication Tag"]

    P --> E
    K --> E
    N --> E
    A --> E

    E --> C
    E --> T
```

암호화 과정의 결과로 암호문과 인증 태그가 생성됩니다.

이후 서버에 다음과 같은 데이터가 전달됩니다.

```text
Ciphertext

+

Authentication Tag
```

서버는 암호화에 대응하는 키와 Nonce, AAD 등을 사용해 인증 태그를 검증합니다.

인증 태그 검증에 성공하면 암호문을 정상적으로 복호화할 수 있습니다.

반면 암호문이나 인증된 메타데이터가 변경되었다면 인증 태그 검증에 실패합니다.

따라서 해당 데이터를 정상적인 애플리케이션 메시지로 처리하지 않아야 합니다.

---

### 인증 태그는 단순한 해시값일까?

그렇지 않습니다.

인증 태그는 일반적인 해시값과 구분해야 합니다.

예를 들어 SHA-256 같은 해시 함수는 입력값으로부터 해시값을 계산할 수 있습니다.

```text
Message
    |
    v
SHA-256
    |
    v
Hash Value
```

하지만 일반적인 해시는 누구나 계산할 수 있습니다.

따라서 공격자가 메시지를 변경한 뒤 새로운 해시값도 계산할 수 있습니다.

이러한 이유로 일반적인 해시값만으로는 악의적인 변조를 방지하기 어렵습니다.

반면 MAC(Message Authentication Code)은 비밀키를 이용해 메시지의 무결성을 검증합니다.

대표적인 방식으로 HMAC이 있습니다.

```text
Message

+

Secret Key

        |
        v

       HMAC

        |
        v

Authentication Code
```

AEAD는 암호화와 인증을 통합한 방식입니다.

TLS 1.3에서는 AEAD 인증 태그를 통해 암호문과 관련 데이터를 검증합니다.

따라서 다음 세 개념을 구분하는 것이 중요합니다.

| 구분 | 목적 |
|---|---|
| Hash | 데이터의 해시값 계산 |
| MAC / HMAC | 비밀키 기반 무결성 검증 |
| AEAD | 암호화와 무결성 보호를 함께 제공 |

---

### Java에서 AES-GCM의 무결성 보호 확인하기

TLS 1.3에서 사용하는 AEAD의 기본 원리를 이해하기 위해 Java의 AES-GCM을 살펴보겠습니다.

이 예제는 TLS 프로토콜 자체를 구현하는 코드가 아니라 AEAD의 암호화와 무결성 검증 원리를 확인하기 위한 코드입니다.

```java
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;

import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public class AesGcmExample {

    public static void main(String[] args) throws Exception {

        KeyGenerator keyGenerator =
                KeyGenerator.getInstance("AES");

        keyGenerator.init(128);

        SecretKey secretKey = keyGenerator.generateKey();

        byte[] iv = new byte[12];

        SecureRandom secureRandom = new SecureRandom();
        secureRandom.nextBytes(iv);

        byte[] plaintext =
                "배송지: 서울특별시 노원구"
                        .getBytes(StandardCharsets.UTF_8);

        byte[] aad =
                "orderId=100"
                        .getBytes(StandardCharsets.UTF_8);

        Cipher encryptCipher =
                Cipher.getInstance("AES/GCM/NoPadding");

        encryptCipher.init(
                Cipher.ENCRYPT_MODE,
                secretKey,
                new GCMParameterSpec(128, iv)
        );

        encryptCipher.updateAAD(aad);

        byte[] ciphertext =
                encryptCipher.doFinal(plaintext);

        System.out.println(
                "Ciphertext: "
                        + Base64.getEncoder()
                                .encodeToString(ciphertext)
        );

        Cipher decryptCipher =
                Cipher.getInstance("AES/GCM/NoPadding");

        decryptCipher.init(
                Cipher.DECRYPT_MODE,
                secretKey,
                new GCMParameterSpec(128, iv)
        );

        decryptCipher.updateAAD(aad);

        byte[] decrypted =
                decryptCipher.doFinal(ciphertext);

        System.out.println(
                "Decrypted: "
                        + new String(
                                decrypted,
                                StandardCharsets.UTF_8
                        )
        );

        byte[] tampered = ciphertext.clone();

        tampered[0] ^= 1;

        Cipher verifyCipher =
                Cipher.getInstance("AES/GCM/NoPadding");

        verifyCipher.init(
                Cipher.DECRYPT_MODE,
                secretKey,
                new GCMParameterSpec(128, iv)
        );

        verifyCipher.updateAAD(aad);

        try {

            verifyCipher.doFinal(tampered);

        } catch (AEADBadTagException e) {

            System.out.println(
                    "변조된 데이터가 감지되었습니다."
            );
        }
    }
}
```

코드의 흐름을 살펴보겠습니다.

#### 1. 대칭키 생성

```java
KeyGenerator keyGenerator =
        KeyGenerator.getInstance("AES");

keyGenerator.init(128);

SecretKey secretKey = keyGenerator.generateKey();
```

AES 암호화에 사용할 비밀키를 생성합니다.

#### 2. IV 생성

```java
byte[] iv = new byte[12];

SecureRandom secureRandom = new SecureRandom();

secureRandom.nextBytes(iv);
```

GCM 암호화에 사용할 IV를 생성합니다.

AES-GCM에서는 동일한 키에 대해 Nonce를 재사용하지 않는 것이 매우 중요합니다.

실제 시스템에서는 Nonce의 유일성을 보장할 수 있는 설계가 필요합니다.

#### 3. AAD 설정

```java
encryptCipher.updateAAD(aad);
```

AAD는 암호화하지 않으면서 무결성 보호에 포함할 데이터를 설정하는 기능입니다.

위 코드에서는 다음 문자열을 사용했습니다.

```text
orderId=100
```

이 정보가 변경되면 인증 태그 검증에 실패할 수 있습니다.

#### 4. 암호화

```java
byte[] ciphertext =
        encryptCipher.doFinal(plaintext);
```

암호화된 데이터를 생성합니다.

Java의 AES-GCM 구현에서는 일반적으로 암호문과 인증 태그가 결합된 형태의 결과를 얻습니다.

#### 5. 변조 감지

```java
tampered[0] ^= 1;
```

암호문의 첫 번째 바이트를 변경했습니다.

이후 복호화를 시도합니다.

```java
verifyCipher.doFinal(tampered);
```

인증 태그 검증에 실패하면 `AEADBadTagException`이 발생할 수 있습니다.

이를 통해 데이터 변조를 감지할 수 있습니다.

이 예제에서 이해해야 할 핵심은 다음과 같습니다.

**AES-GCM은 데이터를 암호화할 뿐 아니라 인증 태그를 이용해 데이터의 무결성도 검증합니다.**

실제 TLS에서는 이와 같은 암호학적 기능을 프로토콜 규칙에 맞게 사용하며, 개발자가 직접 HTTP 메시지를 AES-GCM으로 암호화할 필요는 없습니다.

---

### TLS Handshake란?

지금까지 TLS가 해결하는 세 가지 문제를 살펴보았습니다.

첫 번째는 서버 인증입니다.

두 번째는 암호화를 통한 기밀성 보호입니다.

세 번째는 인증 태그를 통한 무결성 보호입니다.

그런데 이러한 보안 기능을 실제로 사용하려면 클라이언트와 서버가 여러 정보를 합의해야 합니다.

예를 들어 다음과 같습니다.

```text
어떤 TLS 버전을 사용할까?

어떤 암호화 알고리즘을 사용할까?

어떤 키 교환 방식을 사용할까?

상대방 서버의 인증서는 유효한가?

어떤 키로 데이터를 보호할까?
```

이러한 정보를 교환하고 안전한 통신을 준비하는 과정이 **TLS Handshake**입니다.

TLS 핸드셰이크의 핵심 목적은 다음과 같습니다.

1. 사용할 보안 프로토콜과 알고리즘을 협상합니다.
2. 통신에 사용할 공유 비밀을 확립합니다.
3. 서버의 신원을 인증합니다.
4. 핸드셰이크 메시지가 변조되지 않았는지 검증합니다.
5. 애플리케이션 데이터를 암호화할 키를 준비합니다.

이 과정을 완료하면 클라이언트와 서버는 암호화된 데이터를 교환할 수 있습니다.

---

### TLS Handshake는 언제 수행될까?

일반적인 HTTPS over TCP 환경에서는 다음과 같은 순서로 연결이 이루어집니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    C->>S: TCP SYN
    S-->>C: TCP SYN + ACK
    C->>S: TCP ACK

    Note over C,S: TCP 연결 수립

    C->>S: TLS ClientHello
    S-->>C: TLS Handshake Messages
    C->>S: TLS Finished

    Note over C,S: TLS 연결 수립

    C->>S: Encrypted HTTP Request
    S-->>C: Encrypted HTTP Response
```

이 구조에서는 TCP 연결이 먼저 수립되고 TLS 핸드셰이크가 진행됩니다.

하지만 HTTP/3은 QUIC을 사용하므로 구조가 다릅니다.

HTTP/3에서는 TLS 1.3 핸드셰이크가 QUIC의 연결 설정 과정에 통합됩니다.

따라서 **TLS 핸드셰이크는 반드시 TCP 3-way Handshake 이후에만 수행된다고 일반화해서는 안 됩니다.**

일반적인 HTTPS over TCP에서는 그렇게 동작하지만 QUIC은 다른 전송 구조를 사용합니다.

---

### TLS 1.3 Handshake 전체 과정

TLS 1.3의 일반적인 인증서 기반 ECDHE 핸드셰이크를 살펴보겠습니다.

여기서는 세션 재개와 0-RTT를 사용하지 않는 일반적인 연결을 기준으로 설명합니다.

전체 과정은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    Note over C,S: TCP 연결 수립 완료

    C->>S: ClientHello<br/>Versions, Cipher Suites, Key Share

    S-->>C: ServerHello<br/>Selected Version, Cipher Suite, Key Share

    Note over C,S: ECDHE 공유 비밀 계산<br/>Handshake Traffic Keys 유도

    S-->>C: EncryptedExtensions

    S-->>C: Certificate

    S-->>C: CertificateVerify

    S-->>C: Finished

    Note over C: 인증서 및 서버 인증 검증<br/>핸드셰이크 무결성 검증

    C->>S: Finished

    Note over C,S: Application Traffic Keys 확립

    C->>S: Encrypted Application Data

    S-->>C: Encrypted Application Data
```

실제 프로토콜에서는 메시지의 암호화 상태와 키 유도 시점, 세션 재개 여부 등에 따라 세부적인 차이가 있습니다.

하지만 기본적인 서버 인증 기반 TLS 1.3 연결을 이해할 때는 위 흐름이 핵심입니다.

이제 각 단계를 자세히 살펴보겠습니다.

---

### 1. ClientHello

TLS 연결은 일반적으로 클라이언트의 `ClientHello` 메시지로 시작합니다.

클라이언트는 자신이 지원하는 보안 관련 정보를 서버에 전달합니다.

대표적으로 다음과 같은 정보가 포함될 수 있습니다.

| 정보 | 설명 |
|---|---|
| Supported Versions | 클라이언트가 지원하는 TLS 버전 |
| Cipher Suites | 지원하는 암호화 알고리즘 조합 |
| Client Random | 클라이언트가 생성한 난수 |
| Key Share | 키 교환에 사용할 공개값 |
| Signature Algorithms | 지원하는 서명 알고리즘 |
| SNI | 연결하려는 서버 이름 |
| ALPN | 지원하는 애플리케이션 프로토콜 |

개념적으로 다음과 같습니다.

```text
ClientHello
    |
    |---- supported_versions
    |
    |---- cipher_suites
    |
    |---- random
    |
    |---- key_share
    |
    |---- signature_algorithms
    |
    |---- server_name
    |
    └---- alpn
```

여기서 `Client Random`과 `Key Share`는 서로 다른 값입니다.

`Client Random`은 핸드셰이크에 사용되는 난수입니다.

`Key Share`는 키 교환에 사용되는 공개값입니다.

따라서 Client Random을 그대로 대칭키로 사용하거나 서버에 비밀키를 전송한다고 이해해서는 안 됩니다.

클라이언트는 자신의 임시 개인키를 안전하게 보관하고, 키 교환에 필요한 공개값을 전달합니다.

---

### 2. ServerHello

서버는 ClientHello를 수신한 뒤 사용할 TLS 설정을 선택합니다.

이후 `ServerHello` 메시지를 반환합니다.

예를 들어 다음과 같은 정보를 선택할 수 있습니다.

```text
TLS Version:
    TLS 1.3

Cipher Suite:
    TLS_AES_128_GCM_SHA256

Key Share:
    Server Ephemeral Public Key
```

TLS 1.3에서는 Cipher Suite에 포함되는 정보가 TLS 1.2와 다릅니다.

TLS 1.3의 Cipher Suite는 주로 AEAD 암호화 알고리즘과 HKDF에 사용할 해시 알고리즘의 조합을 나타냅니다.

키 교환 방식과 인증 관련 설정은 별도의 확장 및 협상 정보로 관리됩니다.

따라서 다음과 같은 Cipher Suite가 존재합니다.

```text
TLS_AES_128_GCM_SHA256

TLS_AES_256_GCM_SHA384

TLS_CHACHA20_POLY1305_SHA256
```

여기서 예를 들어 다음 값은 다음 의미를 가집니다.

```text
TLS_AES_128_GCM_SHA256
```

| 구성 | 의미 |
|---|---|
| AES | 대칭키 암호화 알고리즘 |
| 128 | AES 키 길이 |
| GCM | 인증된 암호화 모드 |
| SHA256 | 키 유도 등에 사용되는 해시 알고리즘 |

---

### 3. 공유 비밀 계산

클라이언트와 서버는 서로의 Key Share를 확보했습니다.

이제 각각 자신의 임시 개인키와 상대방의 공개값을 이용해 공유 비밀을 계산합니다.

```text
Client

Client Private Key
        +
Server Key Share
        |
        v
ECDHE Shared Secret
```

```text
Server

Server Private Key
        +
Client Key Share
        |
        v
ECDHE Shared Secret
```

정상적인 키 교환이라면 양쪽에서 동일한 공유 비밀을 얻습니다.

이후 HKDF 기반 키 유도 과정을 수행하여 핸드셰이크 메시지를 보호할 키를 생성합니다.

여기서 중요한 점이 있습니다.

**이 단계에서 공유 비밀을 계산했다고 해서 서버의 인증까지 완료된 것은 아닙니다.**

Diffie-Hellman 계열의 키 교환은 공유 비밀을 계산하는 데 사용되지만, 별도의 인증이 없다면 중간자 공격에 취약할 수 있습니다.

따라서 TLS는 이후 인증서와 `CertificateVerify` 등을 이용해 서버의 신원을 검증합니다.

---

### 4. EncryptedExtensions

서버는 `ServerHello` 이후 `EncryptedExtensions` 메시지를 전송합니다.

이 메시지는 ClientHello에서 제안된 여러 확장 설정에 대한 서버 측 응답 정보를 포함합니다.

중요한 특징은 TLS 1.3에서 이 메시지가 이미 핸드셰이크 트래픽 키로 암호화되어 보호된다는 점입니다.

즉, TLS 1.3에서는 핸드셰이크의 모든 메시지가 평문으로 전송되는 것은 아닙니다.

일반적인 연결에서는 `ClientHello`와 `ServerHello` 이후의 핸드셰이크 메시지들이 암호화되어 전송됩니다.

이 구조는 TLS 1.2와 비교되는 중요한 변화 중 하나입니다.

---

### 5. Certificate

서버는 자신의 인증서를 클라이언트에게 전달합니다.

클라이언트는 인증서를 이용해 다음과 같은 사항을 확인합니다.

```text
인증서가 신뢰할 수 있는 CA로 연결되는가?

인증서의 유효 기간이 적절한가?

접속한 도메인과 인증서의 SAN이 일치하는가?

인증서가 올바른 용도로 사용되는가?
```

인증서 체인을 검증한 뒤 서버의 공개키를 신뢰할 수 있는지 판단합니다.

하지만 이 과정만으로 서버가 해당 공개키에 대응하는 개인키를 실제로 보유하고 있다는 사실을 완전히 검증한 것은 아닙니다.

이를 확인하는 데 사용되는 것이 다음 단계의 `CertificateVerify`입니다.

---

### 6. CertificateVerify

`CertificateVerify`는 TLS 1.3에서 서버 인증의 핵심적인 역할을 수행합니다.

서버는 인증서에 포함된 공개키에 대응하는 개인키를 사용하여 핸드셰이크 관련 데이터에 디지털 서명을 생성합니다.

클라이언트는 인증서의 공개키를 이용해 해당 서명을 검증합니다.

```mermaid
flowchart TD
    A["Handshake Transcript"]

    B["Server Private Key"]

    C["Digital Signature 생성"]

    D["CertificateVerify"]

    E["Client"]

    F["Certificate Public Key"]

    G["Signature Verification"]

    A --> C
    B --> C

    C --> D
    D --> E

    E --> G
    F --> G
```

서명이 유효하다면 클라이언트는 서버가 해당 인증서의 개인키를 보유하고 있다는 근거를 확보할 수 있습니다.

또한 서명이 핸드셰이크 데이터에 연결되어 있으므로 키 교환 과정의 무결성도 보호하는 데 도움이 됩니다.

따라서 인증서의 역할을 다음처럼 이해하는 것이 좋습니다.

**인증서**

> 공개키와 서버의 신원을 연결합니다.

**CertificateVerify**

> 서버가 해당 공개키에 대응하는 개인키를 보유하고 있음을 증명합니다.

---

### 7. Finished

서버는 `Finished` 메시지를 전송합니다.

`Finished`는 지금까지의 핸드셰이크 과정이 정상적으로 진행되었는지 검증하는 데 사용됩니다.

TLS 1.3에서는 핸드셰이크 과정에서 유도된 키를 이용해 핸드셰이크 메시지들의 해시와 관련된 검증 값을 계산합니다.

클라이언트는 해당 검증 값을 확인합니다.

이 과정은 다음 두 가지에 중요한 의미가 있습니다.

첫 번째는 핸드셰이크 메시지가 중간에서 변경되지 않았는지 확인하는 것입니다.

두 번째는 상대방이 올바른 공유 비밀을 확보하고 있다는 것을 확인하는 것입니다.

이후 클라이언트 역시 `Finished` 메시지를 서버에 전달합니다.

서버는 이를 검증합니다.

이렇게 하면 양쪽은 핸드셰이크의 무결성과 키 확립 과정을 확인할 수 있습니다.

---

### 8. Application Data 전송

핸드셰이크를 완료하면 클라이언트와 서버는 애플리케이션 데이터를 암호화하여 전송할 수 있습니다.

예를 들어 다음과 같은 HTTP 요청을 생각해 보겠습니다.

```http
POST /api/orders HTTP/1.1
Host: shop.example.com
Content-Type: application/json

{
  "productId": 100,
  "quantity": 1
}
```

애플리케이션은 HTTP 요청을 생성합니다.

TLS 계층은 해당 데이터를 암호화하고 무결성을 보호합니다.

네트워크에는 암호화된 TLS 레코드가 전송됩니다.

서버는 수신한 데이터를 검증하고 복호화한 뒤 HTTP 요청을 처리합니다.

이를 개념적으로 표현하면 다음과 같습니다.

```mermaid
flowchart LR
    A["HTTP Request"]

    B["TLS Record Encryption"]

    C["Encrypted TLS Records"]

    D["TLS Record Decryption"]

    E["HTTP Request"]

    A --> B
    B --> C
    C --> D
    D --> E
```

이제 클라이언트와 서버는 안전하게 데이터를 주고받을 수 있습니다.

---

### TLS 1.2와 TLS 1.3의 차이

TLS 1.3은 단순히 TLS 1.2의 버전 번호만 변경한 것이 아닙니다.

핸드셰이크와 지원하는 암호화 방식에서 여러 개선이 이루어졌습니다.

| 비교 항목 | TLS 1.2 | TLS 1.3 |
|---|---|---|
| 핸드셰이크 | 일반적인 전체 연결에서 약 2-RTT | 일반적인 전체 연결에서 1-RTT |
| 키 교환 | 여러 방식 지원 | 현대적인 키 교환 방식 중심 |
| RSA 키 전송 | 일부 Cipher Suite에서 사용 가능 | 제거 |
| 암호화 방식 | CBC 및 AEAD 등 지원 | AEAD 기반 |
| 핸드셰이크 보호 | 일부 메시지가 평문 | ServerHello 이후 주요 메시지 암호화 |
| 세션 재개 | 지원 | PSK 기반 재개 지원 |
| 0-RTT | 일반적인 TLS 1.2 기능은 아님 | 조건부 지원 |

여기서 RTT는 Round Trip Time의 약자입니다.

클라이언트가 메시지를 보내고 서버의 응답을 받는 데 걸리는 왕복 시간을 의미합니다.

TLS 1.3은 일반적인 전체 핸드셰이크 과정에서 필요한 왕복 횟수를 줄였습니다.

이를 통해 초기 연결 지연 시간을 감소시킬 수 있습니다.

다만 실제 연결에 걸리는 시간은 네트워크 환경과 세션 재개 여부 등에 따라 달라집니다.

---

### TLS 1.3의 0-RTT란?

TLS 1.3에서는 조건에 따라 0-RTT Early Data를 사용할 수 있습니다.

이는 이전 연결에서 확보한 세션 정보를 활용해 새로운 연결에서 일부 애플리케이션 데이터를 더 일찍 전송하는 방식입니다.

하지만 0-RTT에는 중요한 주의사항이 있습니다.

**0-RTT 데이터는 일반적인 1-RTT 애플리케이션 데이터와 동일한 수준의 재전송 공격 방어를 자동으로 제공하지 않습니다.**

따라서 공격자가 데이터를 재전송하는 Replay Attack에 주의해야 합니다.

예를 들어 다음과 같은 요청을 생각해 보겠습니다.

```http
POST /api/payments
```

결제를 수행하는 요청이 재전송되면 중복 결제 문제가 발생할 수 있습니다.

따라서 0-RTT를 활용하는 시스템에서는 요청의 멱등성과 재전송 방어를 충분히 고려해야 합니다.

특히 결제, 주문, 잔액 변경 등 상태를 변경하는 작업은 신중하게 처리해야 합니다.

---

### TLS는 모든 네트워크 정보를 숨길까?

그렇지 않습니다.

TLS는 애플리케이션 데이터의 기밀성과 무결성을 보호합니다.

하지만 네트워크 통신에 필요한 모든 정보를 숨기는 것은 아닙니다.

예를 들어 일반적인 HTTPS 통신에서 다음과 같은 정보는 네트워크 상황에 따라 관찰될 수 있습니다.

| 정보 | 일반적인 보호 여부 |
|---|---|
| HTTP 요청 본문 | TLS로 암호화 |
| HTTP 요청 경로 | TLS로 암호화 |
| HTTP 요청 헤더 | TLS로 암호화 |
| HTTP 응답 본문 | TLS로 암호화 |
| 서버 IP 주소 | 일반적으로 관찰 가능 |
| 통신 포트 | 일반적으로 관찰 가능 |
| 패킷 크기 및 타이밍 | 관찰 가능 |
| DNS 질의 내용 | 별도 DNS 보호 방식에 따라 다름 |
| SNI | 일반적인 TLS에서는 관찰될 수 있음 |

예를 들어 다음 요청을 생각해 보겠습니다.

```text
https://shop.example.com/api/orders/100
```

TLS는 HTTP 요청 경로와 메시지 내용을 보호합니다.

하지만 외부에서 연결 대상 IP 주소나 트래픽의 크기, 전송 시점 등을 관찰할 수는 있습니다.

또한 일반적인 TLS ClientHello의 SNI에는 접속 대상 서버 이름이 포함될 수 있습니다.

이를 보호하기 위한 기술로 ECH(Encrypted Client Hello)가 존재하지만, 지원 여부와 배포 환경에 따라 보호 범위가 달라집니다.

따라서 **HTTPS를 사용하면 네트워크에서 모든 정보가 완전히 숨겨진다고 이해해서는 안 됩니다.**

---

### 구조

#### TLS가 실제로 보호하는 구간

TLS가 보호하는 범위를 이해하려면 데이터가 어느 지점에서 암호화되고 복호화되는지 확인해야 합니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```mermaid
flowchart LR
    C["Client"]

    LB["Load Balancer"]

    APP["Spring Boot Application"]

    DB["Database"]

    C <-->|"HTTPS"| LB

    LB -->|"HTTP 또는 HTTPS"| APP

    APP --> DB
```

이 구조에서 클라이언트와 Load Balancer 사이에는 HTTPS가 적용되어 있습니다.

하지만 Load Balancer가 TLS를 종료한 뒤 Spring Boot 서버에 HTTP로 요청을 전달한다면 해당 구간은 TLS로 보호되지 않을 수 있습니다.

따라서 다음을 구분해야 합니다.

```text
Client → Load Balancer

TLS 적용
```

```text
Load Balancer → Spring Boot

별도의 통신 보호 정책 필요
```

TLS는 **실제로 TLS 연결이 존재하는 두 끝점 사이의 전송 구간**을 보호합니다.

예를 들어 TLS가 Load Balancer에서 종료된다면 클라이언트와 Load Balancer 사이의 통신을 보호하는 것입니다.

그 이후 백엔드 서버로 전달되는 구간까지 자동으로 보호하는 것은 아닙니다.

실무에서는 이 점이 매우 중요합니다.

---

### 실무에서의 활용

TLS를 실무에 적용할 때는 HTTPS를 활성화하는 것뿐 아니라 인증서 검증과 키 관리, 운영 아키텍처까지 함께 고려해야 합니다.

다음은 백엔드 개발 과정에서 활용할 수 있는 주요 방법입니다.

#### 1. HTTPS 연결에서 TLS 버전 확인하기

실제 서버가 어떤 TLS 버전을 사용하는지 확인할 수 있습니다.

다음은 `curl`을 이용한 예제입니다.

```bash
curl -Iv https://example.com
```

Windows PowerShell에서는 다음과 같이 사용할 수 있습니다.

```powershell
curl.exe -Iv https://example.com
```

`-I`는 응답 헤더를 조회합니다.

`-v`는 연결 과정의 상세 정보를 출력합니다.

실행 환경과 사용하는 TLS 라이브러리에 따라 다음과 비슷한 정보가 표시될 수 있습니다.

```text
SSL connection using TLSv1.3

Server certificate:
    subject: ...
    issuer: ...

HTTP/2 200
```

위 출력은 설명을 위한 예시입니다.

실제 결과는 서버와 클라이언트 환경에 따라 달라집니다.

여기서 확인할 수 있는 내용은 다음과 같습니다.

- TLS 연결 성공 여부
- 협상된 TLS 버전
- 서버 인증서 관련 정보
- HTTP 프로토콜 협상 결과

다만 일부 Windows용 curl 빌드에서는 사용하는 TLS 백엔드에 따라 출력 형식이 다를 수 있습니다.

#### 2. OpenSSL로 TLS 핸드셰이크 확인하기

OpenSSL을 사용하면 서버와의 TLS 연결을 직접 확인할 수 있습니다.

```bash
openssl s_client \
    -connect example.com:443 \
    -servername example.com \
    -verify_hostname example.com \
    -verify_return_error \
    -tls1_3
```

각 옵션의 의미는 다음과 같습니다.

| 옵션 | 의미 |
|---|---|
| `-connect` | 연결할 서버와 포트 |
| `-servername` | SNI에 사용할 서버 이름 |
| `-verify_hostname` | 인증서의 서버 이름 검증 |
| `-verify_return_error` | 인증서 검증 오류 발생 시 연결 실패 처리 |
| `-tls1_3` | TLS 1.3 사용 시도 |

실행 결과에서는 다음과 같은 정보를 확인할 수 있습니다.

```text
Protocol version: TLSv1.3

Ciphersuite: TLS_AES_256_GCM_SHA384

Verification: OK
```

이 역시 출력 형식을 설명하기 위한 예시입니다.

OpenSSL 버전과 서버의 설정에 따라 출력이 달라질 수 있습니다.

특히 `-verify_return_error`와 `-verify_hostname`을 함께 사용하는 이유를 이해하는 것이 중요합니다.

OpenSSL의 `s_client`는 연결 진단 도구이므로 일반적인 브라우저와 인증서 검증 동작이 완전히 같다고 가정해서는 안 됩니다.

#### 3. 인증서 유효 기간 확인하기

인증서 파일이 있다면 다음 명령으로 유효 기간을 확인할 수 있습니다.

```bash
openssl x509 \
    -in server.crt \
    -noout \
    -dates
```

출력 결과는 다음과 비슷할 수 있습니다.

```text
notBefore=...
notAfter=...
```

`notBefore`는 인증서가 유효해지는 시점입니다.

`notAfter`는 인증서의 유효 기간이 종료되는 시점입니다.

실무에서는 인증서 만료를 모니터링하고 만료 전에 자동 갱신할 수 있도록 구성하는 것이 좋습니다.

인증서가 만료되면 클라이언트에서 TLS 연결 오류가 발생할 수 있기 때문입니다.

#### 4. 인증서의 SAN 확인하기

다음 명령으로 인증서의 SAN 정보를 확인할 수 있습니다.

```bash
openssl x509 \
    -in server.crt \
    -noout \
    -ext subjectAltName
```

출력 결과는 다음과 비슷할 수 있습니다.

```text
X509v3 Subject Alternative Name:
    DNS:shop.example.com
    DNS:api.example.com
```

이 경우 인증서가 해당 DNS 이름들을 포함하도록 발급되었음을 확인할 수 있습니다.

다만 SAN에 도메인이 포함되어 있다는 사실만으로 인증서 검증 전체가 성공하는 것은 아닙니다.

인증 경로, 유효 기간 등 다른 조건도 함께 만족해야 합니다.

#### 5. Spring Boot에서 HTTPS 설정하기

Spring Boot에서는 애플리케이션 서버에 직접 TLS를 적용할 수 있습니다.

예를 들어 PKCS12 형식의 키 저장소가 있다고 가정하겠습니다.

```text
server.p12
```

다음과 같이 설정할 수 있습니다.

```yaml
server:
  port: 8443

  ssl:
    enabled: true
    key-store: classpath:server.p12
    key-store-type: PKCS12
    key-store-password: ${TLS_KEYSTORE_PASSWORD}
```

여기서 중요한 설정은 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| `server.port` | HTTPS 포트 |
| `server.ssl.enabled` | SSL/TLS 활성화 |
| `server.ssl.key-store` | 인증서와 개인키가 포함된 키 저장소 |
| `server.ssl.key-store-type` | 키 저장소 형식 |
| `server.ssl.key-store-password` | 키 저장소 비밀번호 |

비밀번호는 설정 파일에 직접 작성하지 않고 환경변수로 전달하도록 했습니다.

```bash
export TLS_KEYSTORE_PASSWORD='your-password'
```

Windows PowerShell에서는 다음과 같이 설정할 수 있습니다.

```powershell
$env:TLS_KEYSTORE_PASSWORD = "your-password"
```

운영 환경에서는 비밀번호와 개인키를 별도의 Secret 관리 시스템으로 관리하는 것이 더 적절할 수 있습니다.

애플리케이션에 TLS가 직접 설정되어 있다면 다음 주소로 접속할 수 있습니다.

```text
https://localhost:8443
```

단, 인증서의 SAN과 접속 주소가 일치해야 하며, 인증서가 신뢰할 수 있는 경로로 검증되어야 합니다.

로컬 테스트용 자체 서명 인증서는 브라우저에서 신뢰되지 않을 수 있습니다.

#### 6. TLS Termination 구조 이해하기

실무에서는 Spring Boot 애플리케이션이 직접 TLS를 처리하지 않는 경우도 많습니다.

예를 들어 Nginx나 Load Balancer에서 TLS 연결을 종료할 수 있습니다.

```mermaid
flowchart LR
    C["Client"]

    N["Nginx / Load Balancer"]

    A["Spring Boot"]

    C <-->|"HTTPS"| N

    N <-->|"HTTP 또는 HTTPS"| A
```

이 구조에서는 Nginx가 인증서와 개인키를 관리하고 TLS 연결을 처리할 수 있습니다.

Spring Boot는 Nginx가 전달한 HTTP 요청을 처리합니다.

이러한 구성을 TLS Termination이라고 합니다.

장점은 인증서 관리와 TLS 처리 책임을 애플리케이션 외부로 분리할 수 있다는 점입니다.

하지만 Nginx와 Spring Boot 사이의 네트워크가 안전하다는 사실이 자동으로 보장되지는 않습니다.

따라서 해당 구간에도 TLS를 적용할지, 내부 네트워크를 어떻게 격리하고 보호할지 검토해야 합니다.

#### 7. X-Forwarded-Proto 처리하기

Load Balancer에서 TLS를 종료하면 Spring Boot는 내부적으로 HTTP 요청을 받을 수 있습니다.

이 경우 애플리케이션은 외부 사용자가 HTTPS로 접속했다는 사실을 직접 알기 어려울 수 있습니다.

이를 해결하기 위해 프록시는 다음과 같은 헤더를 전달할 수 있습니다.

```http
X-Forwarded-Proto: https
```

Spring Boot에서는 환경에 따라 다음 설정을 활용할 수 있습니다.

```yaml
server:
  forward-headers-strategy: native
```

이 설정은 프록시가 전달한 헤더를 처리하는 데 사용됩니다.

하지만 주의할 점이 있습니다.

**클라이언트가 임의로 전달한 X-Forwarded 계열 헤더를 무조건 신뢰해서는 안 됩니다.**

신뢰할 수 있는 프록시가 해당 헤더를 올바르게 설정하고, 외부에서 전달된 위조 헤더를 제거하도록 네트워크 경계를 구성해야 합니다.

#### 8. Java HTTP Client에서 인증서 검증 유지하기

Spring Boot 애플리케이션이 외부 HTTPS API를 호출하는 상황을 생각해 보겠습니다.

예를 들어 결제 API를 호출한다고 가정하겠습니다.

```java
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

public class HttpsClientExample {

    public static void main(String[] args) throws Exception {

        HttpClient client = HttpClient.newHttpClient();

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://example.com"))
                .GET()
                .build();

        HttpResponse<String> response = client.send(
                request,
                HttpResponse.BodyHandlers.ofString()
        );

        System.out.println(response.statusCode());
    }
}
```

Java의 기본 HTTPS 클라이언트는 정상적인 TLS 검증을 수행하도록 구성됩니다.

문제는 개발 중 인증서 오류가 발생했을 때입니다.

간혹 모든 인증서를 신뢰하는 TrustManager를 만들거나 호스트 이름 검증을 비활성화하는 방식으로 문제를 회피하는 경우가 있습니다.

하지만 이러한 방식은 중간자 공격에 대한 보호를 약화시킬 수 있습니다.

따라서 인증서 오류가 발생했다면 먼저 다음 사항을 확인하는 것이 좋습니다.

- 서버 인증서가 만료되었는가?
- 인증서 체인이 올바르게 구성되었는가?
- 요청한 도메인과 SAN이 일치하는가?
- Java Trust Store에 필요한 신뢰 정보가 존재하는가?
- 프록시가 TLS 연결을 중간에서 종료하고 있는가?

**인증서 오류를 해결하는 것과 인증서 검증을 제거하는 것은 전혀 다른 접근입니다.**

#### 9. TLS 인증서 검증과 JWT 인증 구분하기

TLS에서 서버 인증서를 검증하는 것과 애플리케이션에서 JWT를 검증하는 것은 서로 다른 역할입니다.

예를 들어 다음과 같은 HTTPS 요청을 생각해 보겠습니다.

```http
GET /api/orders HTTP/1.1
Host: api.example.com
Authorization: Bearer eyJ...
```

TLS는 통신 상대방을 인증하고 전송 데이터를 보호합니다.

반면 JWT는 애플리케이션에서 사용자의 신원과 권한을 확인하는 데 사용할 수 있습니다.

두 기능을 비교하면 다음과 같습니다.

| 구분 | TLS 인증서 | JWT |
|---|---|---|
| 주요 목적 | 통신 상대방 인증 및 안전한 연결 | 애플리케이션 인증·인가 |
| 검증 대상 | 서버 인증서 및 TLS 연결 | 토큰의 서명과 클레임 |
| 사용 계층 | 전송 보안 | 애플리케이션 |
| 대표적인 활용 | HTTPS | 로그인 세션 및 API 접근 |

따라서 HTTPS를 사용한다고 사용자 인증이 자동으로 완료되는 것은 아닙니다.

반대로 JWT를 사용한다고 HTTP 통신이 자동으로 암호화되는 것도 아닙니다.

#### 10. mTLS(Mutual TLS) 활용하기

일반적인 HTTPS에서는 주로 클라이언트가 서버 인증서를 검증합니다.

하지만 서비스에 따라 서버도 클라이언트를 인증해야 하는 상황이 있습니다.

예를 들어 내부 서비스 간 통신을 생각해 보겠습니다.

```text
Order Service
    |
    v
Payment Service
```

결제 서비스는 요청을 보내는 주문 서비스가 허가된 클라이언트인지 확인하고 싶을 수 있습니다.

이때 mTLS를 사용할 수 있습니다.

mTLS는 Mutual TLS의 약자입니다.

클라이언트와 서버가 서로의 인증서를 검증하는 방식입니다.

```mermaid
sequenceDiagram
    participant C as Order Service
    participant S as Payment Service

    C->>S: TLS 연결 요청

    S-->>C: 서버 인증서 제시

    C->>C: 서버 인증서 검증

    S->>C: 클라이언트 인증 요청

    C->>S: 클라이언트 인증서 제시

    S->>S: 클라이언트 인증서 검증

    Note over C,S: 상호 인증된 TLS 연결
```

mTLS는 서비스 간 신뢰를 강화하는 데 활용할 수 있습니다.

다만 mTLS 인증서를 사용한다고 모든 애플리케이션 권한 검증이 대체되는 것은 아닙니다.

서비스가 어떤 작업을 수행할 수 있는지는 별도의 인가 정책이 필요할 수 있습니다.

#### 11. TLS 인증서와 개인키를 안전하게 관리하기

TLS에서 서버 개인키는 매우 중요한 보안 자산입니다.

개인키가 유출되면 공격자가 해당 키를 이용해 서버를 사칭할 위험이 발생할 수 있습니다.

따라서 다음과 같은 관리가 필요합니다.

- 개인키를 Git 저장소에 커밋하지 않기
- 컨테이너 이미지에 개인키를 직접 포함하지 않기
- 접근 권한 최소화
- 인증서 만료 및 갱신 관리
- 개인키 교체 절차 마련
- 필요한 경우 Secret Manager 또는 HSM 활용

또한 인증서와 개인키는 서로 다른 역할을 가집니다.

인증서는 일반적으로 클라이언트에 전달할 수 있습니다.

하지만 개인키는 서버가 안전하게 보관해야 합니다.

#### 12. HTTPS가 보호하지 못하는 영역 이해하기

TLS는 전송 중인 데이터의 기밀성과 무결성을 보호합니다.

하지만 데이터베이스에 저장된 정보까지 자동으로 암호화하지는 않습니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```mermaid
flowchart LR
    C["Client"]

    A["Spring Boot"]

    D["Database"]

    C <-->|"HTTPS"| A

    A -->|"DB Connection"| D
```

클라이언트와 Spring Boot 사이에 HTTPS가 적용되어 있더라도 데이터베이스 연결은 별도로 보호해야 합니다.

또한 데이터베이스에 저장된 개인정보를 보호하려면 저장 데이터 암호화와 접근 제어 등을 고려해야 합니다.

따라서 보안 요구사항은 다음 영역으로 나누어 생각할 수 있습니다.

```text
전송 구간 보호

TLS
```

```text
저장 데이터 보호

Database Encryption
```

```text
사용자 접근 제어

Authentication / Authorization
```

각 영역은 서로 보완적인 역할을 수행합니다.

#### 13. TLS 핸드셰이크 실패 원인 분석하기

Java 애플리케이션에서 HTTPS 요청을 수행하다 보면 다음과 같은 예외를 만날 수 있습니다.

```text
javax.net.ssl.SSLHandshakeException
```

이 예외는 다양한 원인으로 발생할 수 있습니다.

예를 들어 다음과 같습니다.

| 원인 | 설명 |
|---|---|
| 인증서 체인 오류 | 신뢰할 수 있는 인증 경로를 구성하지 못함 |
| SAN 불일치 | 접속 도메인과 인증서 이름이 다름 |
| 인증서 만료 | 인증서의 유효 기간 종료 |
| TLS 버전 불일치 | 클라이언트와 서버가 공통 버전을 지원하지 않음 |
| Cipher Suite 불일치 | 사용할 수 있는 암호화 알고리즘 조합이 없음 |
| mTLS 오류 | 클라이언트 인증서가 없거나 검증 실패 |
| 프록시 문제 | 중간 프록시가 TLS 연결에 영향을 줌 |

따라서 `SSLHandshakeException`이 발생했다고 단순히 인증서 문제라고 단정해서는 안 됩니다.

실제 예외 메시지와 핸드셰이크 로그를 함께 분석해야 합니다.

Java에서는 다음 JVM 옵션을 사용할 수 있습니다.

```bash
-Djavax.net.debug=ssl,handshake
```

이 옵션을 사용하면 TLS 핸드셰이크 관련 상세 로그를 확인할 수 있습니다.

다만 로그에는 인증서와 연결 설정 등 보안 관련 정보가 포함될 수 있으므로 운영 환경에서 무분별하게 활성화하지 않는 것이 좋습니다.

#### 14. 인증서 갱신과 서비스 가용성을 함께 관리하기

인증서가 만료되면 애플리케이션 자체가 정상적으로 실행되고 있어도 HTTPS 연결에 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
Spring Boot Server

정상 동작
```

```text
TLS Certificate

만료
```

```text
Client

TLS 인증서 검증 실패
```

이 경우 애플리케이션의 비즈니스 로직에는 문제가 없지만 사용자는 서비스를 이용하지 못할 수 있습니다.

따라서 인증서 만료는 운영 장애 관점에서도 관리해야 합니다.

대표적으로 다음과 같은 방법을 고려할 수 있습니다.

- 인증서 자동 갱신
- 갱신 실패 모니터링
- 만료 예정일 알림
- 갱신 후 실제 HTTPS 연결 검증
- 인증서 변경 시 서버 재시작 또는 무중단 적용 전략

이처럼 TLS 운영은 단순한 보안 설정을 넘어 서비스 가용성과도 연결됩니다.

---

### TLS에 대해 자주 하는 오해

#### 1. HTTPS를 사용하면 모든 공격을 막을 수 있다

그렇지 않습니다.

HTTPS는 TLS를 이용해 통신 구간을 보호합니다.

하지만 SQL Injection, XSS, CSRF, 잘못된 인가 정책, 서버 취약점 등은 별도의 문제입니다.

#### 2. 인증서가 유효하면 정상적인 사이트다

그렇지 않습니다.

공격자가 자신이 통제하는 피싱 도메인에 대해 유효한 인증서를 발급받을 수도 있습니다.

TLS 인증서는 해당 도메인에 대한 신원 검증을 지원하지만 사이트의 모든 행위가 안전하다는 것을 보장하지 않습니다.

#### 3. TLS는 공개키 암호화만 사용한다

그렇지 않습니다.

TLS는 비대칭키 기반 인증 및 키 교환 기술과 대칭키 기반 암호화 기술을 함께 사용합니다.

실제 애플리케이션 데이터는 일반적으로 대칭키 기반 AEAD로 보호됩니다.

#### 4. Client Random이 곧 암호화 키다

그렇지 않습니다.

TLS 1.3은 ECDHE 등의 키 교환을 통해 공유 비밀을 확립하고, HKDF 기반 키 유도 과정을 통해 여러 트래픽 키를 생성합니다.

#### 5. 서버가 인증서를 전달하면 인증이 끝난다

그렇지 않습니다.

클라이언트는 인증서 체인과 도메인 이름 등을 검증해야 합니다.

또한 일반적인 TLS 1.3 인증서 기반 연결에서는 `CertificateVerify`와 `Finished` 등을 통해 인증과 핸드셰이크 무결성을 확인합니다.

#### 6. 암호화만 하면 무결성도 자동으로 보장된다

모든 암호화 방식이 그런 것은 아닙니다.

TLS 1.3은 AEAD 기반 암호화를 사용하여 기밀성과 무결성을 함께 보호합니다.

#### 7. TLS는 항상 TCP 위에서 동작한다

그렇지 않습니다.

일반적인 HTTPS over TCP에서는 TLS가 TCP 위에서 동작합니다.

하지만 HTTP/3은 QUIC을 사용하고, QUIC은 TLS 1.3을 연결 설정 과정에 통합합니다.

#### 8. TLS를 적용하면 데이터베이스까지 보호된다

그렇지 않습니다.

TLS는 실제 TLS 연결이 설정된 통신 구간을 보호합니다.

데이터베이스 연결이나 저장 데이터 보호는 별도의 보안 정책을 적용해야 합니다.

---

### 정리

TLS는 신뢰할 수 없는 네트워크에서 클라이언트와 서버가 안전하게 통신할 수 있도록 지원하는 보안 프로토콜입니다.

TLS가 해결하려는 핵심 문제는 세 가지입니다.

첫 번째는 인증입니다.

클라이언트는 자신이 통신하는 서버가 의도한 도메인에 대한 올바른 신원을 가지고 있는지 확인해야 합니다.

이를 위해 TLS는 디지털 인증서와 CA 기반 신뢰 체계를 활용합니다.

서버는 인증서를 전달하고, 클라이언트는 인증서의 유효성과 신뢰 경로, 도메인 일치 여부 등을 검증합니다.

TLS 1.3에서는 `CertificateVerify`를 통해 서버가 인증서에 대응하는 개인키를 보유하고 있다는 사실도 검증합니다.

두 번째는 기밀성입니다.

네트워크 중간에서 통신 데이터를 가로채더라도 원래 내용을 읽기 어렵도록 보호해야 합니다.

이를 위해 TLS는 대칭키 기반 암호화를 사용합니다.

하지만 처음 통신하는 클라이언트와 서버는 암호화 키를 미리 공유하고 있지 않습니다.

따라서 ECDHE와 같은 키 교환 방식을 이용해 비밀키 자체를 네트워크에 직접 노출하지 않고 공유 비밀을 계산합니다.

이후 HKDF 기반 키 유도 과정을 통해 핸드셰이크와 애플리케이션 데이터에 사용할 트래픽 키를 생성합니다.

세 번째는 무결성입니다.

공격자가 데이터를 중간에서 변경하더라도 이를 감지할 수 있어야 합니다.

TLS 1.3은 AES-GCM과 같은 AEAD 알고리즘을 활용해 암호화와 무결성 보호를 함께 수행합니다.

데이터와 관련된 인증 태그를 검증하여 변조 여부를 확인할 수 있습니다.

이러한 보안 기능을 사용하기 위한 준비 과정이 TLS 핸드셰이크입니다.

일반적인 TLS 1.3 연결에서는 다음과 같은 과정을 수행합니다.

```text
ClientHello
    |
    v
ServerHello
    |
    v
ECDHE 공유 비밀 계산
    |
    v
Handshake Traffic Keys 유도
    |
    v
EncryptedExtensions
    |
    v
Certificate
    |
    v
CertificateVerify
    |
    v
Finished
    |
    v
Application Traffic Keys 확립
    |
    v
암호화된 데이터 전송
```

이 과정에서 클라이언트와 서버는 사용할 보안 설정을 협상하고 공유 비밀을 확립합니다.

또한 인증서와 핸드셰이크 검증을 통해 통신 상대방의 신원을 확인하고 이후 데이터를 암호화하여 전송합니다.

실무에서는 이러한 TLS 동작 원리를 이해하는 것이 중요합니다.

Spring Boot에서 HTTPS를 설정하거나, 외부 API를 호출하거나, Load Balancer에서 TLS를 종료하거나, mTLS를 적용할 때 모두 TLS의 인증과 암호화 구조를 이해해야 하기 때문입니다.

특히 다음 세 가지를 기억해야 합니다.

**첫째, TLS 인증서는 서버의 신원을 검증하는 데 사용되지만 사이트의 모든 행위가 안전하다는 것을 보장하지 않습니다.**

**둘째, TLS 1.3에서는 ECDHE 기반 키 교환과 대칭키 기반 AEAD 암호화를 조합하여 통신을 보호합니다.**

**셋째, TLS는 실제 암호화 연결이 설정된 구간을 보호하므로, 백엔드 시스템 전체의 통신 경로와 보안 경계를 함께 설계해야 합니다.**

결국 TLS를 이해한다는 것은 단순히 HTTP와 HTTPS의 차이를 아는 것이 아닙니다.

**클라이언트와 서버가 서로를 신뢰할 수 있는 근거를 만들고, 안전하게 암호화 키를 확립하며, 전송 데이터의 기밀성과 무결성을 보장하는 전체 과정을 이해하는 것**입니다.

#### 한 줄 요약

**TLS는 인증서와 전자서명을 이용해 통신 상대방의 신원을 검증하고, ECDHE 등의 키 교환과 HKDF를 통해 트래픽 키를 생성하며, AEAD 암호화를 통해 데이터의 기밀성과 무결성을 보호하는 보안 프로토콜입니다.**
