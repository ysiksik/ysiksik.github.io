---
layout: post
bigtitle: '그림으로 이해하는 AWS 구조와 기술, 개정 2판'
subtitle: '7장. 네트워크와 보안'
date: '2026-11-27 00:00:00 +0900'
categories:
    - illustrated-aws-architecture-and-technology
comments: true
---

# 7장. 네트워크와 보안

# 7장. 네트워크와 보안
* toc
{:toc}

---

## 서버를 만들었다고 연결되는 것은 아니다

EC2에 애플리케이션을 실행하고 RDS에 데이터베이스를 만들었는데 연결되지 않는 상황은 흔하다. 서버가 실행 중이라는 사실과 요청이 서버까지 도착할 수 있다는 사실은 다르다. 목적지 주소를 찾고, 그 주소로 가는 경로가 있어야 하며, 중간 보안 규칙을 통과하고, 목적지 프로세스가 해당 포트에서 연결을 받아야 한다.

AWS 네트워크를 이해할 때도 이 순서로 생각하면 도움이 된다. DNS는 접속할 이름을 해석하고, 라우팅은 패킷을 보낼 경로를 선택하며, 방화벽은 그 통신을 허용할지 결정한다. 로드 밸런서는 여러 대상에 요청을 나누고, Auto Scaling은 요청을 처리할 서버 수를 조절한다. 하나가 다른 기능을 자동으로 대신하지는 않는다.

```mermaid
flowchart LR
    A["도메인 이름 해석"] --> B["목적지와 경로 선택"]
    B --> C["네트워크 접근 규칙 확인"]
    C --> D["대상 포트의 프로세스 연결"]
    D --> E["애플리케이션 인증과 권한 확인"]
```

이 장에서는 주소와 서브넷의 기초에서 출발해 VPC의 연결 구조를 살펴본다. 이후 로드 밸런싱과 확장, DNS와 콘텐츠 전송, 접근 통제와 위협 탐지를 하나의 서비스 흐름으로 연결한다.

## 주소, 서브넷과 라우팅

### 네트워크 장비가 담당하는 역할

일반적인 네트워크에서 스위치는 같은 네트워크 안의 장비를 연결하고, 라우터는 서로 다른 네트워크 사이에서 IP 패킷의 다음 목적지를 선택한다. 방화벽은 출발지, 목적지, 프로토콜과 포트 등을 기준으로 통신을 제어한다. 가정용 공유기 한 대가 이 기능과 NAT를 함께 수행하기도 하지만, 역할 자체는 서로 다르다.

AWS에서는 이 역할을 물리 장비를 구매해 구성하는 대신 가상 라우터, Route Table, Internet Gateway, Security Group 같은 기능으로 나눠 설정한다. VPC 안에서 라우터 인스턴스를 직접 만들지 않아도 Route Table을 통해 기본적인 패킷 전달을 제어할 수 있다.

### IPv4 주소와 CIDR

IP 주소는 네트워크에서 통신 대상을 식별한다. 인터넷으로 라우팅하는 공인 주소와 내부 통신에 사용하는 사설 주소를 구분하며, 대표적인 사설 IPv4 범위는 다음과 같다.

| 사설 주소 범위 | CIDR |
|---|---|
| `10.0.0.0`부터 `10.255.255.255` | `10.0.0.0/8` |
| `172.16.0.0`부터 `172.31.255.255` | `172.16.0.0/12` |
| `192.168.0.0`부터 `192.168.255.255` | `192.168.0.0/16` |

CIDR의 `/` 뒤 숫자는 네트워크 부분의 비트 수다. IPv4는 32비트이므로 `/24`에는 `2^(32-24)`, 즉 256개의 주소가 포함된다. `/16`에는 65,536개, `/28`에는 16개의 주소가 들어간다. 숫자가 커질수록 주소 범위는 작아진다.

과거에는 Class A, B, C로 네트워크를 구분했지만, 현재 주소 설계는 CIDR로 이해하는 것이 정확하다. 사설 범위가 특정 클래스 하나와 같다고 외우면 `172.16.0.0/12`처럼 여러 과거 클래스 범위를 포함하는 주소 블록을 잘못 해석하기 쉽다.

AWS의 일반적인 IPv4 서브넷에서는 앞의 네 주소와 마지막 주소, 총 다섯 주소가 예약된다. 따라서 `/24`의 리소스 할당 가능 주소는 일반적으로 251개다. 컨테이너와 로드 밸런서, VPC Endpoint도 주소를 소비할 수 있으므로 EC2 수만 기준으로 서브넷을 작게 잡아서는 안 된다.

### 서브넷과 DHCP

서브넷은 더 큰 주소 범위를 작은 범위로 나눈 것이다. AWS에서 VPC는 리전 단위의 가상 네트워크이고, 각 서브넷은 하나의 가용 영역에 속한다. 한 서브넷이 두 가용 영역을 가로지를 수는 없다.

VPC의 DHCP와 DNS 관련 기능을 이용하면 인스턴스가 네트워크 설정을 받을 수 있다. DHCP 옵션 세트는 도메인 이름과 DNS 서버 등의 설정에 사용한다. 필요한 경우 EC2 생성 시 사설 IP를 명시할 수도 있으며, 운영체제 안에서 임의로 IP를 바꾸는 것과 EC2 네트워크 인터페이스에 IP를 할당하는 것은 구분해야 한다.

### Route Table과 최장 접두사 일치

Route Table은 목적지 주소 범위와 그 범위로 보낼 대상을 연결한다. 패킷의 목적지가 여러 경로와 일치하면 일반적으로 더 구체적인 CIDR을 우선한다. 예를 들어 `10.20.0.0/16`은 모든 IPv4 주소를 뜻하는 `0.0.0.0/0`보다 구체적이다.

| 목적지 | 대상 | 의미 |
|---|---|---|
| `10.20.0.0/16` | `local` | 해당 VPC 주소 범위로 전달 |
| `0.0.0.0/0` | Internet Gateway | 다른 구체적인 경로가 없는 IPv4 목적지를 인터넷 방향으로 전달 |
| `172.20.0.0/16` | Transit Gateway | 연결된 다른 네트워크 방향으로 전달 |

`local` 경로가 있다고 모든 내부 통신이 허용되는 것은 아니다. 보안 그룹과 Network ACL은 별도로 적용된다. 서브넷에 Route Table을 명시적으로 연결하지 않으면 VPC의 Main Route Table을 사용하므로, Main Route Table 변경이 예상하지 못한 서브넷에 영향을 줄 수 있다.

## Amazon VPC 설계

VPC는 AWS 리소스를 배치하는 논리적으로 격리된 가상 네트워크다. 인스턴스가 사용하는 IP 범위, 서브넷, 라우팅과 연결 경로를 정할 수 있다. 다만 VPC를 나눴다는 사실만으로 모든 보안이 끝나지는 않는다. VPC 사이를 연결하거나 리소스를 공용으로 공개하면 다시 통신 경로가 생긴다.

### 먼저 주소와 역할을 나눈다

예를 들어 VPC를 `10.20.0.0/16`으로 만들고 두 가용 영역에 다음 서브넷을 배치할 수 있다.

| 가용 영역 | 서브넷 역할 | CIDR | 배치 예 |
|---|---|---|---|
| A | Public | `10.20.0.0/24` | 인터넷 공개 ALB, Zonal Public NAT Gateway |
| B | Public | `10.20.1.0/24` | 인터넷 공개 ALB, Zonal Public NAT Gateway |
| A | Private Application | `10.20.10.0/24` | 백엔드 서버 |
| B | Private Application | `10.20.11.0/24` | 백엔드 서버 |
| A | Database | `10.20.20.0/24` | RDS 배치용 |
| B | Database | `10.20.21.0/24` | RDS 배치용 |

다른 VPC나 회사 네트워크와 연결할 계획이라면 주소가 겹치지 않게 설계한다. 처음에는 문제가 없던 중복 주소가 VPN, VPC Peering과 인수한 조직의 네트워크를 연결하는 시점에 제약이 될 수 있다. IPAM을 이용해 조직 단위로 주소 할당을 관리하는 방법도 있다.

### Public과 Private은 이름으로 정해지지 않는다

Public Subnet은 Internet Gateway로 직접 가는 경로가 있는 서브넷이다. `public-a`라는 이름이나 공인 IP 자동 할당 옵션만으로 Public Subnet이 되는 것은 아니다. 반대로 Private Subnet의 EC2에 공인 IPv4를 붙여도 Internet Gateway로 가는 경로가 없으면 그 경로로 인터넷에 직접 접속할 수 없다.

IPv4 인터넷 직접 통신에는 Internet Gateway 연결과 Route Table뿐 아니라 인스턴스의 공인 IPv4 또는 Elastic IP, 허용된 보안 규칙이 함께 필요하다. Private Subnet은 직접 경로가 없다는 뜻이며, NAT나 VPN을 통한 다른 연결은 가질 수 있다. 외부로 나가는 경로 자체를 두지 않는 격리된 서브넷과도 구분한다.

### 기본 VPC를 사용할 때

기본 VPC는 일반적으로 `172.31.0.0/16` 범위와 기본 서브넷, Internet Gateway, 인터넷 방향 경로를 제공한다. 빠른 실습에는 편리하지만 Public Subnet의 기본 설정을 운영 서비스에 그대로 가져오는 것은 별개의 판단이다.

특히 기본 보안 그룹은 기본 상태에서 자신과 같은 그룹의 리소스 간 인바운드를 허용한다. 단순히 ‘기본값이니까 모두 차단되어 있다’고 가정하지 말고 실제 규칙을 확인한다. 운영에서는 환경별 주소 범위, 명시적인 Route Table과 보안 그룹, IaC를 통한 변경 관리를 권장한다.

## Internet Gateway와 NAT Gateway

### NAT와 NAPT의 차이

NAT는 네트워크 주소를 변환하는 기능이다. 여러 내부 연결이 공인 주소를 공유하도록 포트까지 바꾸는 방식은 NAPT 또는 PAT라고 한다. 일반적으로 ‘NAT’라고 부르는 구성에는 이 포트 변환까지 포함되는 경우가 많다.

IPv4에서 Internet Gateway는 인스턴스의 사설 IPv4와 연결된 공인 IPv4 사이의 일대일 주소 변환을 수행한다. 반면 Public NAT Gateway는 사설 리소스가 외부로 시작한 연결을 위해 주소와 포트를 변환한다. NAT는 사용자 인증이나 SQL Injection 차단 기능이 아니며, 보안 그룹과 애플리케이션 보안을 대신하지 않는다.

### 사설 애플리케이션의 아웃바운드 경로

다음은 **Zonal Public NAT Gateway**를 사용하는 예다. Private Application Subnet은 기본 경로를 NAT Gateway로 보내고, NAT Gateway가 있는 Public Subnet은 기본 경로를 Internet Gateway로 보낸다.

```mermaid
flowchart LR
    A["Private Subnet의 애플리케이션"] --> B["기본 경로의 Public NAT Gateway"]
    B --> C["Public Subnet의 Internet Gateway 경로"]
    C --> D["외부 패키지 저장소 또는 API"]
```

| Route Table | 목적지 | 대상 |
|---|---|---|
| Public Subnet | `10.20.0.0/16` | `local` |
| Public Subnet | `0.0.0.0/0` | Internet Gateway |
| Private Application Subnet | `10.20.0.0/16` | `local` |
| Private Application Subnet | `0.0.0.0/0` | Public NAT Gateway |

외부 서버는 이 연결에 대한 응답을 보낼 수 있지만, 인터넷에서 Private EC2로 새로운 연결을 시작할 수는 없다. NAT Gateway에는 보안 그룹을 연결하지 않으므로, 필요한 제어는 애플리케이션의 보안 그룹, NACL과 별도의 검사 구성에서 수행한다.

Zonal NAT Gateway는 가용 영역별 구성과 장애 경로를 고려해야 한다. 여러 영역이 하나의 NAT에 의존하면 해당 영역 장애가 다른 영역의 아웃바운드에도 영향을 줄 수 있다. 현재는 리전 단위로 여러 영역에 확장하는 Regional NAT Gateway 옵션도 있으므로, 모든 NAT Gateway가 반드시 Public Subnet 안에 놓이는 동일한 구조라고 일반화하지 않는다. Private NAT Gateway 역시 인터넷 공개용 Public NAT Gateway와 용도가 다르다.

IPv6는 이 IPv4 NAT 흐름을 그대로 적용하지 않는다. IPv6 아웃바운드 전용 인터넷 경로에는 Egress-only Internet Gateway 등을 검토한다.

## VPC Endpoint와 사설 연결

S3와 DynamoDB는 내 VPC의 서브넷에 서버를 배치해 사용하는 서비스가 아니다. 그렇다고 반드시 NAT를 통해 공개 엔드포인트로 나가야 하는 것은 아니다. 지원되는 VPC Endpoint를 사용하면 인터넷 게이트웨이나 NAT 없이 서비스에 접근할 수 있다.

| Endpoint 유형 | 구성 | 주의사항 |
|---|---|---|
| Gateway Endpoint | S3·DynamoDB 대상 경로를 Route Table에 추가 | 별도 ENI나 보안 그룹이 없으며, 연결된 VPC 밖에서의 접근에는 제약이 있다. |
| Interface Endpoint | 선택한 서브넷의 ENI와 사설 IP를 이용 | 보안 그룹, Private DNS와 Endpoint Policy를 확인한다. |
| Gateway Load Balancer Endpoint | 보안 어플라이언스에 패킷을 전달하는 경로 구성 | 일반 서비스 API를 호출하기 위한 Endpoint와 목적이 다르다. |

```mermaid
flowchart LR
    A["Private Application"] --> B["Gateway Endpoint 경로"]
    B --> C["같은 리전의 S3 또는 DynamoDB"]
    A --> D["Interface Endpoint의 사설 IP"]
    D --> E["지원되는 AWS API 또는 Endpoint Service"]
```

Interface Endpoint는 AWS PrivateLink를 통해 서비스에 사설 접근점을 제공한다. 서비스 제공자는 Endpoint Service를, 소비자는 그 서비스에 연결하는 Endpoint를 구성할 수 있다. 이는 두 VPC의 모든 주소를 상호 라우팅하는 Peering과 다르다.

Gateway Endpoint에는 추가 사용 요금이 없지만, Interface Endpoint는 배치한 영역의 가동 시간과 데이터 처리량 등에 비용이 발생한다. NAT와 Endpoint의 비용은 요청량과 가용 영역 수, 실제 데이터 전송 경로를 놓고 비교한다. Endpoint 생성은 **접속 경로를 만드는 작업**이다. IAM, Bucket Policy, KMS Key Policy 등의 API 권한까지 자동으로 허용하지 않는다.

## 다른 VPC와 회사 네트워크 연결

| 방식 | 주된 연결 대상 | 판단 기준 |
|---|---|---|
| VPC Peering | 두 VPC | 양쪽 경로와 보안 규칙 필요. 주소 중복과 전이적 라우팅 미지원에 주의 |
| Transit Gateway | 여러 VPC와 외부 네트워크 | 중앙 라우팅 허브. 연결만으로 격리가 보장되지 않으므로 Route Table 분리 필요 |
| Site-to-Site VPN | 회사 네트워크와 AWS | IPsec 터널로 연결. 양쪽 라우팅과 터널 이중화 확인 |
| Client VPN | 관리자의 단말과 AWS | 사용자 인증, 접근 권한과 단말 보안을 함께 관리 |
| Direct Connect | 회사 회선과 AWS 연결 지점 | 전용 연결, 이중화, 개통 기간과 전송 암호화 검토 |

VPC A와 B, B와 C에 Peering을 각각 연결해도 A에서 B를 거쳐 C로 자동 통신할 수는 없다. 연결 대상이 많아지면 Transit Gateway를 검토하되, 서로 통신하면 안 되는 운영·개발 네트워크의 경로를 분리해야 한다.

Direct Connect는 전용 연결이지 자동 암호화 서비스가 아니다. 전송 중 암호화가 필요하면 지원 회선의 MACsec, VPN 또는 애플리케이션 TLS를 별도로 검토한다. 한 회선만 연결하면 회선이나 연결 지점 장애에 취약하므로 가용성 요구에 맞는 독립 경로도 준비한다.

## Elastic Load Balancing

로드 밸런서는 사용자 연결을 받아 여러 대상에 트래픽을 나눈다. ELB는 이 기능을 관리형으로 제공하는 서비스군이다. 모든 요청을 순서대로 한 번씩 나누는 단순 라운드 로빈 장치라고 생각하기보다 프로토콜과 라우팅 알고리즘, 연결 재사용에 따라 동작이 달라진다고 이해한다.

| 유형 | 주된 처리 대상 | 선택 예 |
|---|---|---|
| Application Load Balancer | HTTP·HTTPS 등 애플리케이션 요청 | 호스트·경로 기준 라우팅, 웹 API와 인증서 처리 |
| Network Load Balancer | 전송 계층의 연결과 흐름 | TCP·UDP 계열 서비스, 고정 IP 요구 등 지원 프로토콜에 맞는 구성 |
| Gateway Load Balancer | 네트워크 패킷과 보안 어플라이언스 | 방화벽·IDS·IPS 경유 구성 |
| Classic Load Balancer | 기존 세대의 로드 밸런싱 | 기존 시스템 운영. 신규 구성은 요구사항에 맞는 최신 유형부터 검토 |

### Listener와 Target Group

Listener는 어떤 포트와 프로토콜로 요청을 받을지 정의한다. ALB의 HTTPS `443` Listener에서 TLS를 종료하고, Target Group의 애플리케이션 포트 `8080`으로 전달하는 구성을 예로 들 수 있다. HTTPS를 ALB에서 종료한다고 ALB 이후 통신도 자동으로 암호화되지는 않는다. 내부 구간의 HTTPS 필요 여부도 별도로 결정한다.

```mermaid
flowchart LR
    A["Client"] -->|"HTTPS 443"| B["ALB Listener"]
    B --> C["Host 또는 Path Rule"]
    C --> D["Target Group"]
    D --> E["애플리케이션 A"]
    D --> F["애플리케이션 B"]
```

인터넷 공개 ALB와 내부용 ALB는 공개 범위가 다르다. 인터넷 공개 ALB 뒤의 애플리케이션은 Private Subnet에 둘 수 있으므로, 모든 서버에 공인 IP를 줄 필요가 없다.

### Health Check와 연결 종료

Health Check는 대상이 요청을 처리할 수 있는지 주기적으로 확인한다. Target Group에 등록했다고 즉시 정상 처리 대상으로 간주되는 것은 아니다. 경로, 포트와 성공 코드, 초기화 시간을 맞춰야 한다. 단순 프로세스 생존과 요청 처리 준비 상태를 구분하는 것도 중요하다.

ALB가 정상 대상만 고르는 동작에도 예외가 있다. Target Group의 등록 대상이 모두 비정상이라면 비정상 대상으로도 전달하는 Fail-open이 일어날 수 있다. 따라서 Health Check를 인증이나 접근 차단 경계로 사용해서는 안 된다.

대상을 제거할 때는 Deregistration Delay와 애플리케이션의 정상 종료를 맞춰 진행 중인 요청을 처리한다. ALB의 Health Check 실패가 자동으로 EC2 종료를 뜻하지도 않는다. 인스턴스를 교체할 주체인 Auto Scaling Group의 상태 검사 설정을 따로 확인해야 한다.

ELB 비용에는 유형별 가동 시간과 LCU·NLCU 같은 처리 용량 기준이 포함된다. 예를 들어 ALB의 LCU는 새 연결, 활성 연결, 처리 바이트와 규칙 평가 차원을 비교해 계산하므로 각 차원의 사용량을 단순히 더하는 방식이 아니다. 요청 수가 같아도 응답 크기와 연결 방식에 따라 비용이 달라진다.

## Auto Scaling으로 서버 수 조절하기

로드 밸런서는 요청을 나누지만 서버를 늘리지는 않는다. EC2 Auto Scaling Group은 최소·희망·최대 용량과 실행 구성을 기준으로 인스턴스를 관리한다. Launch Template에는 AMI, 인스턴스 설정, 보안 그룹과 초기화 정보 등을 정의한다.

```mermaid
flowchart LR
    A["CPU 또는 대상별 요청량 증가"] --> B["Scaling Policy 평가"]
    B --> C["희망 용량 증가"]
    C --> D["Launch Template로 인스턴스 시작"]
    D --> E["애플리케이션 초기화와 Health Check"]
    E --> F["Target Group에서 요청 처리"]
```

Target Tracking은 CPU 사용률이나 대상별 요청량을 목표값에 맞추는 방식이다. 일정이 분명하면 Scheduled Scaling, 부하에 따라 단계적으로 조정하려면 Step Scaling을 검토할 수 있다. 어떤 경우든 최대 용량과 서비스 할당량, 서브넷의 IP 여유가 있어야 실제로 늘어난다.

서버 시작과 애플리케이션 준비에는 시간이 필요하므로 Warmup과 Health Check Grace Period를 설정한다. 장애 인스턴스 교체와 부하에 따른 확장은 목적이 다르며, 애플리케이션 장애까지 교체 기준에 반영하려면 ELB 상태 검사의 사용 여부도 확인한다.

서버를 늘려도 DB 연결 한도를 초과하면 장애가 커질 수 있다. 인스턴스당 커넥션 풀 크기와 최대 인스턴스 수를 함께 계산하고, 세션과 업로드 파일은 개별 EC2에만 남기지 않는다. Scale-in 때도 작업 중인 요청과 비동기 작업을 어떻게 완료하거나 재처리할지 정한다.

## Route 53과 DNS

DNS는 이름에 대응하는 레코드를 조회하는 시스템이다. `https://api.example.com/orders`에서 DNS가 해석하는 이름은 `api.example.com`이지 `/orders`가 아니다. 경로를 보고 요청을 나누는 것은 HTTP 서버나 ALB의 역할이다.

```mermaid
sequenceDiagram
    participant C as "Client"
    participant R as "Recursive DNS Resolver"
    participant D as "Route 53 Authoritative DNS"
    participant L as "Load Balancer"
    C->>R: api.example.com 주소 질의
    R->>D: 캐시에 없으면 권한 DNS에 질의
    D-->>R: 레코드 응답
    R-->>C: 응답을 캐시하고 주소 전달
    C->>L: TLS 연결 후 HTTP 요청
```

Route 53은 권한 DNS, 도메인 등록과 상태 확인 등의 기능을 제공한다. 도메인을 등록하는 Registrar, 도메인 정보를 관리하는 Registry, 실제 레코드를 제공하는 DNS 호스팅은 서로 다른 역할이다. 다른 등록 기관에서 산 도메인도 네임서버를 올바르게 위임하면 Route 53에 호스팅할 수 있다.

| 용어 | 의미 |
|---|---|
| Hosted Zone | 도메인과 그 하위 이름의 레코드를 관리하는 영역 |
| Public Hosted Zone | 인터넷에서 질의할 이름을 제공 |
| Private Hosted Zone | 연결된 VPC 등 설정된 사설 DNS 범위에 이름을 제공 |
| A·AAAA | 각각 IPv4·IPv6 주소 레코드 |
| CNAME | 다른 이름을 가리키는 레코드 |
| Alias | 지원되는 AWS 리소스 등을 대상으로 하는 Route 53 기능. Zone Apex에도 사용 가능 |
| TTL | Resolver가 응답을 캐시에 보관하는 시간의 기준 |

DNS 변경은 모든 클라이언트의 기존 연결을 즉시 이동시키지 않는다. TTL과 각 계층의 캐시, 이미 열린 연결 때문에 전환 구간이 생긴다. AWS 리소스를 가리키는 Alias는 대상의 TTL을 따르므로 일반 레코드와 같은 방식으로 TTL을 직접 지정하지 못하는 경우도 있다.

가중치, 지연 시간, 위치와 Failover 같은 라우팅 정책은 **DNS 응답 선택**에 영향을 준다. 10% 가중치가 HTTP 요청의 정확한 10%를 보장하지는 않는다. 상태 확인과 Failover도 캐시를 고려해 실제 전환을 시험한다. 비용은 Hosted Zone, 질의, 상태 확인과 도메인 등록 등 사용 기능을 구분해서 확인한다.

## CloudFront로 콘텐츠 전달하기

CloudFront는 사용자와 가까운 Edge에서 콘텐츠를 전달하는 CDN이다. 캐시에 있으면 원본까지 가지 않고 응답하고, 없으면 S3나 ALB 같은 Origin에서 가져온다. Route 53이 이름을 찾는 역할이라면 CloudFront는 HTTP 요청과 응답을 실제로 처리한다.

```mermaid
flowchart TD
    A["사용자 요청"] --> B["CloudFront Edge"]
    B --> C{"유효한 캐시가 있는가"}
    C -->|"있음"| D["캐시 응답"]
    C -->|"없음"| E["S3 또는 ALB Origin 요청"]
    E --> F["정책에 따라 저장 후 응답"]
```

### 캐시 키가 보안에도 영향을 준다

Cache Policy는 무엇을 같은 응답으로 취급할지 정한다. URL이 같아도 사용자 쿠키와 인증 헤더에 따라 결과가 다르다면 공개 이미지와 같은 정책으로 캐시하면 안 된다. 개인화 API는 캐시하지 않거나 사용자별 분리가 정확하게 이뤄지도록 설계하고, Origin에 전달할 헤더·쿼리·쿠키도 검토한다.

정적 파일은 `app.a1b2c3.js`처럼 콘텐츠 버전을 파일명에 넣으면 캐시를 오래 유지하면서 새 버전을 배포하기 쉽다. 같은 경로를 덮어쓴 경우에는 TTL과 Invalidation을 고려한다. 앞 장의 S3와 연계할 때는 Bucket을 공개하기보다 OAC로 CloudFront만 접근하게 할 수 있다.

Viewer와 CloudFront 사이, CloudFront와 Origin 사이의 TLS는 별개 설정이다. 사용자 정의 도메인에는 인증서와 대체 도메인 이름을 맞추고, CloudFront에 사용하는 ACM 인증서의 리전 요구사항도 확인한다.

### 가격과 Global Accelerator 비교

종량제 CloudFront에서는 데이터 전송, 요청, Invalidation과 추가 기능을 나눠 본다. 정액 요금제 등 다른 옵션도 있으므로 특정 시점의 무료 한도나 단가를 모든 구성에 적용해서는 안 된다. Price Class는 종량제에서 사용할 Edge 범위와 비용·지연 시간의 균형을 판단하는 요소다.

Global Accelerator도 전 세계 사용자의 접속 경로를 개선하지만 CDN 캐시는 아니다. 정적 진입 IP와 AWS 글로벌 네트워크를 이용해 지원되는 리전 Endpoint로 트래픽을 전달한다. 파일 캐시가 필요한지, 고정 IP와 연결 경로 개선이 필요한지에 따라 목적을 구분한다.

## 보안은 포트를 닫는 것보다 넓다

정보 보안은 흔히 기밀성, 무결성, 가용성으로 나눠 생각한다. 기밀성은 허용된 주체만 정보에 접근하는 것, 무결성은 데이터가 허가되지 않은 변경과 손상으로부터 보호되는 것, 가용성은 필요할 때 서비스를 사용할 수 있는 것이다.

포트를 닫아도 탈취된 관리자 계정으로 데이터가 삭제될 수 있고, 암호화된 데이터를 잘못된 사용자에게 반환해도 유출은 발생한다. 최소 권한, MFA, 애플리케이션 인증·인가, 패치, 백업과 복구, 감사 기록을 함께 다뤄야 한다. 인시던트 역시 외부 침입뿐 아니라 설정 실수, 용량 고갈과 장애로 서비스를 정상 제공하지 못하는 상황까지 포함해 준비한다.

### Security Group과 Network ACL

| 구분 | Security Group | Network ACL |
|---|---|---|
| 적용 범위 | 네트워크 인터페이스에 연결 | 서브넷 경계에 적용 |
| 규칙 | 허용 규칙. 별도 Deny 규칙 없음 | Allow와 Deny 규칙 |
| 평가 | 연결된 그룹들의 허용 규칙을 종합 | 작은 규칙 번호부터 평가하고 첫 일치 적용 |
| 연결 상태 | Stateful | Stateless |
| 응답 트래픽 | 허용된 연결의 응답은 자동 허용 | 반대 방향 규칙도 명시적으로 필요 |

보안 그룹을 두 개 연결하면 더 엄격한 규칙만 남는 것이 아니라 허용 범위가 합쳐진다. NACL에서는 응답을 위한 임시 포트 범위도 고려해야 한다. 임시 포트 범위는 클라이언트 운영체제와 중간 서비스에 따라 달라지므로 한 범위를 모든 통신에 고정해서는 안 된다.

기본 NACL은 기본 상태에서 통신을 허용하지만 새로 만든 사용자 정의 NACL은 규칙을 넣기 전 기본적으로 거부한다. 이름만 보고 보안 상태를 판단하지 말고 실제 연결된 NACL과 규칙을 확인한다.

NACL은 서브넷 경계를 통과하는 트래픽을 제어하며 같은 서브넷 안의 리소스 간 통신을 개별적으로 차단하는 수단은 아니다. 같은 서브넷에서도 서버 역할을 분리하려면 보안 그룹과 애플리케이션 권한을 사용한다.

### ALB부터 DB까지의 최소 허용 예

| 보안 그룹 | 인바운드 | 아웃바운드 설계 예 |
|---|---|---|
| `sg-alb` | 사용자 범위에서 TCP `443` | `sg-app`의 TCP `8080` |
| `sg-app` | `sg-alb`에서 TCP `8080` | `sg-db`의 TCP `5432`, 필요한 HTTPS 목적지 |
| `sg-db` | `sg-app`에서 TCP `5432` | 별도 필요 통신만 검토 |

여기서 보안 그룹 참조는 출발지 리소스의 그룹을 기준으로 허용하는 것이지, 그 그룹의 모든 규칙을 상속하는 기능이 아니다. Health Check 포트가 서비스 포트와 다르면 그 경로도 추가해야 한다. DB의 응답을 위해 인터넷 전체로 아웃바운드를 열 필요는 없으며, 허용된 연결의 응답은 Stateful 규칙에 따라 처리된다.

TCP `80`은 HTTP, `443`은 HTTPS, `22`는 SSH, `3389`는 RDP의 대표적인 포트다. 포트를 허용해도 프로세스가 `127.0.0.1`에만 바인딩되어 있거나 다른 포트에서 듣고 있으면 외부 연결은 실패한다. SSH를 인터넷 전체에 열기보다 Session Manager나 승인된 사설 관리 경로를 우선 검토한다.

### WAF는 요청을 제어하고 GuardDuty는 위협을 탐지한다

AWS WAF는 CloudFront나 ALB 등 지원 리소스의 웹 요청에 규칙을 적용한다. SQL Injection 의심 패턴, 특정 IP, 요청 속도와 Bot 관련 조건을 검사할 수 있다. 다만 SQL 파라미터 바인딩과 애플리케이션 권한 검사를 WAF로 대체할 수는 없다.

새 규칙은 먼저 Count 모드에서 정상 요청이 오탐되는지 확인하고 Block으로 전환하는 방법이 유용하다. Count는 관찰만 하며 요청을 막지 않는다. Rate-based Rule도 Count로 두었다면 요청 속도를 실제 제한하지 않는다. 업로드나 검색 같은 정상 요청이 차단되지 않는지 로그와 샘플 요청으로 확인한다.

GuardDuty는 AWS 계정과 워크로드의 활동에서 위협 징후를 찾아 Finding을 생성한다. 지원되는 로그와 이벤트, 선택한 보호 기능을 분석하지만 자체가 인라인 방화벽은 아니다. 탐지를 차단으로 이어가려면 EventBridge와 Lambda 같은 별도 대응 흐름을 구성해야 한다.

기본 데이터 소스 분석은 GuardDuty를 활성화하면 독립적인 이벤트 스트림으로 시작된다. 이를 위해 사용자가 CloudTrail Trail이나 VPC Flow Logs를 별도로 생성해야 하는 것은 아니다. 그렇다고 GuardDuty가 조사용 원본 로그 보관을 대신하지는 않으므로 감사와 사고 분석에 필요한 로그 수집·보존 정책은 따로 설정한다.

```mermaid
flowchart LR
    A["의심스러운 활동"] --> B["GuardDuty Finding"]
    B --> C["알림과 조사"]
    C --> D["승인 또는 검증된 자동 대응"]
    D --> E["격리, 권한 회수와 복구"]
```

모든 Finding을 곧바로 운영 인스턴스 삭제로 연결하는 것은 위험하다. 증거 보존, 피해 범위 확인, 격리와 서비스 연속성의 순서를 정하고, 자동화 자체의 오탐과 권한 범위도 통제한다. WAF는 규칙과 요청, GuardDuty는 데이터 분석과 보호 기능 등 사용량에 비용이 발생하므로 활성화 이후의 수집 범위와 비용도 확인한다.

## 하나의 웹 서비스로 연결해 보기

```mermaid
flowchart TD
    A["사용자"] -->|"DNS 질의"| B["Route 53"]
    A -->|"HTTPS 요청"| C["CloudFront와 연결된 WAF"]
    C --> D["Public Subnet의 ALB"]
    D --> E["Private Subnet의 App A"]
    D --> F["Private Subnet의 App B"]
    E --> G["Private DB"]
    F --> G
    E --> H["VPC Endpoint로 S3 접근"]
    E --> I["NAT를 통한 외부 API 접근"]
```

이 구성에서 DNS 질의 응답과 HTTPS 트래픽은 다른 경로다. NAT는 사용자 요청의 필수 중계 지점이 아니라 사설 애플리케이션이 외부로 시작하는 통신에 사용된다. WAF를 CloudFront에만 적용했다면 ALB 주소를 직접 호출해 우회할 수 없도록 Origin 접근 제한도 설계해야 한다.

### 연결 장애를 확인하는 순서

1. 이름이 예상한 주소로 해석되는지 확인한다. Public·Private DNS 중 어느 경로를 사용했는지도 본다.
2. 출발지와 목적지의 Route Table, 연결된 Gateway와 반환 경로를 확인한다.
3. Security Group과 NACL에서 프로토콜, 서비스 포트와 응답 경로를 확인한다.
4. ALB Target Health와 애플리케이션의 바인딩 주소, 실제 Listener를 확인한다.
5. TLS 인증서, 애플리케이션 인증·인가, IAM과 Endpoint Policy를 확인한다.

```shell
nslookup api.example.com
curl -v --connect-timeout 5 https://api.example.com/health
```

`nslookup`은 이름 해석을 확인하고, `curl`은 연결·TLS·HTTP 응답 단계를 구분하는 데 도움이 된다. 진단용 출력에는 토큰과 쿠키가 포함될 수 있으므로 공유 전에 민감 정보를 제거한다. VPC Flow Logs는 허용·거부된 네트워크 흐름을 살펴보는 자료이고, Reachability Analyzer는 설정상 도달 경로를 분석하는 도구다. 둘 모두 실제 애플리케이션이 정상 처리했다는 증거는 아니므로 ALB 로그와 애플리케이션 로그까지 연결해 확인한다.

## 정리

AWS 네트워크는 서버를 연결하는 경로와 그 경로에서 허용할 통신을 따로 설계하는 일이다. CIDR과 서브넷으로 주소를 나누고, Route Table과 Gateway로 목적지까지 가는 길을 만들며, 보안 그룹과 NACL로 접근을 제한한다.

서비스를 운영할 때는 ALB의 요청 분산과 Auto Scaling의 용량 조절, DNS의 이름 해석과 CloudFront의 콘텐츠 전달도 구분해야 한다. 보안 역시 WAF의 요청 제어와 GuardDuty의 위협 탐지를 구분하고, 애플리케이션 권한과 복구 절차까지 함께 준비해야 한다.

문제가 생겼을 때 ‘인터넷이 안 된다’거나 ‘보안 그룹 문제다’라고 바로 결론 내리기보다, 이름 해석부터 경로, 보안 규칙, Listener와 실제 응답까지 차례로 좁히면 원인을 찾기 쉽다. 이 경로를 평소 구성도와 IaC에 명확하게 남겨 두는 것이 운영 안정성과 변경 검증의 출발점이다.
