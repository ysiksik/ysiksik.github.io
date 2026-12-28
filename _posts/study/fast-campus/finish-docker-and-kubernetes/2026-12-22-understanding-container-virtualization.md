---
layout: post
bigtitle: 'Part 1. Docker 컨테이너 빌드업!'
subtitle: Ch 1. 컨테이너 가상화 이해
date: '2026-12-22 00:00:10 +0900'
categories:
    - finish-docker-and-kubernetes
comments: true
---

# Ch 1. 컨테이너 가상화 이해 

# Ch 1. 컨테이너 가상화 이해
* toc
{:toc}

## 01. 컨테이너 기술 이란?

### Docker 컨테이너 가상화 완벽 이해: VM과의 차이, Linux Kernel, Namespace, Cgroups, Docker 내부 구조

애플리케이션을 개발하는 과정에서 가장 중요한 것 중 하나는 **개발한 프로그램이 어느 환경에서든 안정적으로 실행되도록 만드는 것**이다.

하지만 실제 개발 환경에서는 다음과 같은 문제를 자주 경험한다.

개발자의 로컬 환경에서는 정상적으로 실행되던 애플리케이션이 테스트 서버에서는 실행되지 않는다.

테스트 서버에서는 문제가 없었지만 운영 서버에 배포한 이후 예상하지 못한 오류가 발생한다.

원인을 확인해 보면 Java 버전이 다르거나, 운영체제에 설치된 라이브러리의 버전이 다르거나, 특정 환경 변수가 누락된 경우가 있다.

이러한 문제는 애플리케이션을 실행하기 위한 환경이 서버마다 다르게 구성되어 있기 때문에 발생한다.

예를 들어 동일한 Spring Boot 애플리케이션을 실행하기 위해 개발, 테스트, 운영 서버를 각각 구성한다고 가정하자.

```text
Development Server
├── Ubuntu
├── Java 17
├── Application
└── Dependencies

Staging Server
├── Ubuntu
├── Java 17
├── Application
└── Dependencies

Production Server
├── Ubuntu
├── Java 17
├── Application
└── Dependencies
```

처음에는 세 서버를 동일한 환경으로 구성할 수 있다.

하지만 시간이 지나면서 서버별로 패키지를 추가하거나 라이브러리를 수정하면 각 서버의 실행 환경에 차이가 발생한다.

이렇게 서버별 설정이 조금씩 달라져 서로 다른 상태가 되는 현상을 **Snowflake Server(눈송이 서버)** 문제라고 부른다.

Docker는 이러한 문제를 줄이기 위해 애플리케이션과 실행에 필요한 구성 요소를 하나의 이미지로 패키징할 수 있도록 지원한다.

개발자는 동일한 이미지를 개발, 테스트, 운영 환경에서 실행할 수 있다.

그렇다면 Docker는 어떻게 애플리케이션을 격리하여 실행할 수 있을까?

또한 기존의 가상 머신과 무엇이 다르며, 별도의 운영체제를 설치하지 않고도 애플리케이션을 실행할 수 있는 이유는 무엇일까?

이러한 질문을 이해하려면 먼저 **컨테이너 가상화(Container Virtualization)** 의 개념부터 살펴봐야 한다.

---

### 컨테이너 가상화란?

컨테이너 가상화는 운영체제 수준에서 애플리케이션의 실행 환경을 격리하는 기술이다.

일반적으로 Linux 컨테이너는 호스트 운영체제의 Linux Kernel을 공유하면서 독립적인 프로세스 실행 환경을 제공한다.

컨테이너 내부에서는 자신만의 파일 시스템, 프로세스 목록, 네트워크 인터페이스 등을 사용하는 것처럼 동작한다.

하지만 실제로 완전히 독립된 운영체제가 실행되는 것은 아니다.

**컨테이너는 호스트의 커널 기능을 이용하여 격리된 환경에서 실행되는 프로세스 또는 프로세스 그룹**이다.

Docker 공식 문서에서도 컨테이너를 격리된 환경에서 실행되는 일반적인 프로세스로 설명한다.

이를 이해하기 위해 다음 구조를 살펴보자.

```mermaid
flowchart TD
    A["Physical Server"] --> B["Host Operating System"]
    B --> C["Linux Kernel"]

    C --> D["Container Runtime"]

    D --> E["Nginx Container"]
    D --> F["Spring Boot Container"]
    D --> G["MySQL Container"]

    E --> H["Nginx Process"]
    F --> I["Java Process"]
    G --> J["MySQL Process"]
```

하나의 Linux Kernel 위에서 서로 다른 세 개의 컨테이너가 실행되고 있다.

각 컨테이너는 서로 다른 애플리케이션을 실행한다.

Nginx 컨테이너에서는 Nginx 프로세스가 실행된다.

Spring Boot 컨테이너에서는 Java 프로세스가 실행된다.

MySQL 컨테이너에서는 MySQL 프로세스가 실행된다.

이러한 프로세스들은 기본적으로 서로 격리된 환경에서 동작한다.

하지만 세 컨테이너 모두 동일한 호스트의 Linux Kernel을 사용한다.

이것이 컨테이너 가상화의 핵심이다.

#### 컨테이너를 이해하기 위한 세 가지 핵심 개념

컨테이너는 다음 세 가지 특징을 중심으로 이해할 수 있다.

| 개념 | 의미 |
|---|---|
| 경량성(Lightweight) | 별도의 Guest OS Kernel을 실행하지 않음 |
| 격리성(Isolation) | 프로세스, 네트워크, 파일 시스템 등의 실행 환경을 분리 |
| 프로세스 기반(Process-based) | 가상 머신이 아니라 호스트 커널에서 실행되는 프로세스 |

이러한 특징 때문에 컨테이너는 일반적인 가상 머신보다 빠르게 생성하거나 실행할 수 있다.

다만 실제 성능은 컨테이너 이미지의 크기, 애플리케이션 초기화 작업, 스토리지, 네트워크 등의 영향을 받는다.

따라서 컨테이너를 사용한다고 해서 모든 애플리케이션의 시작 시간이 항상 빠른 것은 아니다.

---

### 왜 컨테이너 가상화를 사용하는가?

컨테이너 가상화를 사용하는 이유는 단순히 서버 자원을 절약하기 위해서만은 아니다.

가장 중요한 목적은 **애플리케이션의 실행 환경을 표준화하고 배포 과정을 단순화하는 것**이다.

기존 방식에서는 애플리케이션을 실행하기 위해 서버마다 필요한 환경을 구성해야 했다.

예를 들어 Spring Boot 애플리케이션을 배포한다면 다음 작업이 필요할 수 있다.

```text
서버 생성
    ↓
운영체제 설치
    ↓
Java Runtime 설치
    ↓
시스템 패키지 설치
    ↓
환경 변수 설정
    ↓
애플리케이션 배포
    ↓
애플리케이션 실행
```

이 작업을 개발, 테스트, 운영 서버마다 반복한다고 가정해보자.

초기 환경을 구축하는 데 시간이 필요할 뿐 아니라 시간이 지나면서 각 서버의 설정이 달라질 수 있다.

반면 Docker를 사용하면 애플리케이션 실행에 필요한 요소를 이미지로 패키징할 수 있다.

```text
Application Source Code
    ↓
Dockerfile
    ↓
Docker Image Build
    ↓
Docker Image
    ↓
Docker Container
```

Docker Image를 생성한 다음에는 해당 이미지를 여러 환경에서 사용할 수 있다.

```mermaid
flowchart TD
    A["Application Source"] --> B["Dockerfile"]

    B --> C["Docker Image Build"]
    C --> D["Application Image"]

    D --> E["Development"]
    D --> F["Staging"]
    D --> G["Production"]
```

각 환경에서는 동일한 이미지의 파일 시스템과 실행 설정을 사용할 수 있다.

다만 이미지가 동일하더라도 외부 Database, 환경 변수, CPU 아키텍처, 네트워크 구성 등은 달라질 수 있다.

따라서 Docker는 환경 차이를 완전히 없애는 기술이 아니라 **애플리케이션 실행 환경의 일관성을 높이는 기술**이라고 이해하는 것이 정확하다.

#### 컨테이너 가상화의 주요 장점

| 장점 | 설명 |
|---|---|
| 실행 환경 표준화 | 애플리케이션과 실행에 필요한 의존성을 이미지로 패키징 |
| 빠른 배포 | 이미지를 기반으로 컨테이너를 생성하고 실행 |
| 자원 효율성 | Guest OS Kernel을 중복 실행하지 않음 |
| 이식성 | 호환되는 컨테이너 실행 환경에서 이미지 재사용 |
| 격리성 | 애플리케이션별 실행 환경 분리 |
| 버전 관리 | 이미지 태그와 Digest를 이용하여 배포 산출물 관리 |
| 자동화 | CI/CD와 연계하여 이미지 빌드 및 배포 |
| 확장성 | Kubernetes, Docker Swarm, AWS ECS 등의 환경에서 활용 |

이러한 장점 때문에 컨테이너는 단일 애플리케이션부터 대규모 분산 시스템까지 다양한 환경에서 활용된다.

---

### 가상화(Virtualization)란?

컨테이너 가상화를 제대로 이해하기 위해서는 먼저 일반적인 가상화 기술을 이해해야 한다.

가상화는 물리적인 컴퓨팅 자원을 논리적인 자원으로 추상화하여 사용하는 기술이다.

하나의 물리 서버에서 여러 개의 독립적인 실행 환경을 구성할 수 있도록 지원한다.

예를 들어 물리 서버 하나에 CPU 16 Core와 Memory 64GB가 있다고 가정하자.

이 서버를 하나의 애플리케이션에서만 사용한다면 자원이 충분히 활용되지 않을 수 있다.

가상화를 이용하면 서버 자원을 여러 개의 가상 머신에 나누어 할당할 수 있다.

```mermaid
flowchart TD
    A["Physical Server"] --> B["Hypervisor"]

    B --> C["VM A"]
    B --> D["VM B"]
    B --> E["VM C"]

    C --> F["Application A"]
    D --> G["Application B"]
    E --> H["Application C"]
```

각 가상 머신은 독립적인 운영체제를 실행할 수 있다.

예를 들어 다음과 같이 구성할 수 있다.

| 가상 머신 | 운영체제 | 애플리케이션 |
|---|---|---|
| VM A | Ubuntu | Spring Boot |
| VM B | Rocky Linux | Nginx |
| VM C | Ubuntu | PostgreSQL |

이러한 방식은 물리 서버의 활용도를 높이고 서로 다른 애플리케이션을 격리하는 데 유용하다.

하지만 각 VM에서 독립적인 운영체제를 실행해야 하므로 추가적인 자원이 필요하다.

이러한 특징이 컨테이너 가상화와의 중요한 차이이다.

---

### VM 가상화란?

VM은 Virtual Machine의 약자이다.

VM 가상화는 물리적인 하드웨어를 추상화하여 여러 개의 가상 컴퓨터를 생성하는 기술이다.

일반적으로 Hypervisor라는 소프트웨어가 가상 머신의 실행을 관리한다.

Hypervisor는 가상 머신에 CPU, Memory, Disk, Network 등의 가상 하드웨어를 제공한다.

그리고 각 가상 머신은 자신만의 운영체제를 실행한다.

#### VM 가상화 구조

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Host / Hypervisor Layer"]

    B --> C["Virtual Machine A"]
    B --> D["Virtual Machine B"]

    C --> E["Guest OS A"]
    D --> F["Guest OS B"]

    E --> G["Libraries A"]
    D --> H["Libraries B"]

    G --> I["Application A"]
    H --> J["Application B"]
```

이 구조에서 중요한 요소는 Guest OS이다.

VM A에는 Guest OS A가 존재한다.

VM B에는 Guest OS B가 존재한다.

따라서 두 가상 머신은 각각 자신의 운영체제 커널을 실행한다.

예를 들어 Ubuntu VM을 두 개 생성하면 두 가상 머신은 각각 Ubuntu의 커널과 시스템 프로세스를 실행한다.

이것이 VM이 컨테이너보다 일반적으로 많은 자원을 사용하는 이유 중 하나이다.

#### Hypervisor의 종류

Hypervisor는 일반적으로 두 가지 유형으로 구분한다.

| 구분 | Type 1 | Type 2 |
|---|---|---|
| 특징 | 하드웨어에 직접 실행되는 형태 | 호스트 운영체제 위에서 실행되는 형태 |
| 구조 | Hardware → Hypervisor → VM | Hardware → Host OS → Hypervisor → VM |
| 대표 기술 | VMware ESXi, Xen 등 | VirtualBox, VMware Workstation 등 |
| 활용 | 서버 가상화, 데이터센터 | 개인 개발 환경, 테스트 환경 |

단, 실제 구현은 운영체제와 가상화 기술에 따라 다르며 모든 Hypervisor가 위 표의 구조에 완벽하게 대응하는 것은 아니다.

중요한 것은 VM에서 Guest OS를 실행한다는 사실이다.

---

### 컨테이너 가상화와 VM 가상화의 차이

VM과 컨테이너는 모두 애플리케이션의 실행 환경을 격리할 수 있다.

하지만 격리가 구현되는 위치와 방식이 다르다.

VM은 하드웨어 수준의 가상화를 활용한다.

컨테이너는 운영체제 수준의 격리를 활용한다.

#### VM 가상화

```mermaid
flowchart TD
    A["Physical Server"] --> B["Hypervisor"]

    B --> C["VM 1"]
    B --> D["VM 2"]

    C --> E["Guest OS + Kernel"]
    D --> F["Guest OS + Kernel"]

    E --> G["Application A"]
    F --> H["Application B"]
```

#### 컨테이너 가상화

```mermaid
flowchart TD
    A["Physical Server"] --> B["Host OS"]

    B --> C["Shared Linux Kernel"]

    C --> D["Container Runtime"]

    D --> E["Container A"]
    D --> F["Container B"]

    E --> G["Application A"]
    F --> H["Application B"]
```

두 구조의 가장 큰 차이는 **Guest OS Kernel의 존재 여부**이다.

VM은 각 가상 머신에서 독립적인 커널을 실행한다.

반면 일반적인 Linux 컨테이너는 호스트의 Linux Kernel을 공유한다.

따라서 컨테이너는 별도의 운영체제 커널을 부팅하지 않고 애플리케이션 프로세스를 실행할 수 있다.

#### VM과 컨테이너 상세 비교

| 비교 항목 | VM 가상화 | 컨테이너 가상화 |
|---|---|---|
| 가상화 수준 | 하드웨어 | 운영체제 |
| 격리 단위 | 가상 머신 | 프로세스 및 실행 환경 |
| Guest OS | 개별 실행 | 일반적으로 별도 실행하지 않음 |
| Kernel | VM별 커널 | 호스트 커널 공유 |
| 실행 속도 | OS 부팅 과정 필요 | 프로세스 실행 중심 |
| 이미지 크기 | OS 전체를 포함하는 경우가 많음 | 필요한 파일만 포함 가능 |
| 자원 오버헤드 | Guest OS 실행 비용 존재 | 상대적으로 적음 |
| 격리 경계 | Hypervisor | Kernel Namespace, Cgroups 등 |
| 운영체제 호환성 | 서로 다른 Guest OS 실행 가능 | 공유 커널과의 호환성이 필요 |
| 대표 기술 | VMware, KVM, VirtualBox | Docker, LXC 등 |

여기서 VM과 컨테이너는 서로 경쟁하는 기술로만 볼 수 없다.

실제 클라우드 환경에서는 VM 내부에 컨테이너를 실행하는 구조가 일반적이다.

```mermaid
flowchart TD
    A["Physical Server"] --> B["Hypervisor"]

    B --> C["Linux Virtual Machine"]

    C --> D["Linux Kernel"]

    D --> E["Container Runtime"]

    E --> F["Container A"]
    E --> G["Container B"]
    E --> H["Container C"]
```

따라서 VM과 컨테이너를 함께 사용하는 것은 자연스러운 구성이다.

---

### 컨테이너는 왜 별도의 운영체제를 부팅하지 않을까?

이 질문을 이해하려면 운영체제의 구조를 알아야 한다.

Linux 운영체제는 크게 다음 두 영역으로 구분해서 이해할 수 있다.

1. Kernel Space
2. User Space

Kernel Space는 운영체제의 핵심 기능이 동작하는 영역이다.

User Space는 일반적인 애플리케이션과 사용자 프로그램이 실행되는 영역이다.

#### Linux 운영체제 구조

```mermaid
flowchart TD
    A["User Space"] --> B["Applications"]

    B --> C["System Libraries"]

    C --> D["System Calls"]

    D --> E["Kernel Space"]

    E --> F["Process Scheduler"]
    E --> G["Memory Management"]
    E --> H["Network Stack"]
    E --> I["File System"]
    E --> J["Device Drivers"]

    F --> K["Hardware"]
    G --> K
    H --> K
    I --> K
    J --> K
```

일반적인 애플리케이션은 CPU나 Memory 등의 하드웨어 자원을 직접 관리하지 않는다.

필요한 작업을 수행하기 위해 System Call을 통해 Kernel의 기능을 이용한다.

예를 들어 파일을 읽는 작업은 다음과 같은 흐름을 거친다.

```text
Application
    ↓
System Call
    ↓
Linux Kernel
    ↓
File System
    ↓
Storage Device
```

네트워크 통신도 비슷하다.

```text
Application
    ↓
Socket API
    ↓
System Call
    ↓
Linux Kernel Network Stack
    ↓
Network Interface
```

이러한 구조에서 컨테이너는 별도의 커널을 실행하지 않는다.

대신 호스트의 Linux Kernel에 System Call을 요청한다.

```mermaid
flowchart TD
    A["Container A"] --> B["Application A"]
    C["Container B"] --> D["Application B"]

    B --> E["System Calls"]
    D --> E

    E --> F["Shared Linux Kernel"]

    F --> G["CPU"]
    F --> H["Memory"]
    F --> I["Network"]
    F --> J["Storage"]
```

즉 컨테이너마다 애플리케이션과 필요한 User Space 파일들은 서로 다를 수 있지만, 커널은 공유한다.

이 구조 덕분에 컨테이너는 Guest OS Kernel을 별도로 부팅하지 않고 실행할 수 있다.

다만 Linux 컨테이너 이미지에 `/bin/sh`, `/etc`, `/usr` 같은 운영체제 관련 파일이 포함될 수 있다.

따라서 컨테이너에 운영체제 관련 파일이 전혀 없다는 의미는 아니다.

**컨테이너 이미지에는 운영체제의 User Space 파일이 포함될 수 있지만, 일반적으로 독립적인 Linux Kernel은 포함하지 않는다.**

---

### 컨테이너는 어떻게 격리되는가?

컨테이너는 Linux Kernel을 공유한다.

그렇다면 동일한 Kernel을 사용하는 프로세스들이 어떻게 서로 독립된 환경에서 실행될 수 있을까?

여기서 중요한 기술이 다음 두 가지이다.

**Namespace**

**Cgroups**

이 두 가지는 Linux Kernel에서 제공하는 기능이다.

Docker는 이러한 기능을 활용하여 컨테이너의 격리와 자원 관리를 구현한다.

두 기술은 서로 다른 문제를 해결한다.

| 기술 | 주요 역할 | 해결하는 문제 |
|---|---|---|
| Namespace | 실행 환경 격리 | 다른 프로세스와 시스템 자원이 보이지 않도록 분리 |
| Cgroups | 자원 사용량 관리 | CPU, Memory 등의 사용량을 제한하고 추적 |

간단하게 표현하면 다음과 같다.

**Namespace는 무엇을 볼 수 있는지 결정한다.**

**Cgroups는 자원을 얼마나 사용할 수 있는지 관리한다.**

이 차이를 이해하면 컨테이너의 내부 동작을 훨씬 명확하게 파악할 수 있다.

---

### Linux Namespace란?

Namespace는 프로세스가 시스템 자원을 독립적으로 사용하는 것처럼 보이도록 만드는 Linux Kernel 기능이다.

예를 들어 일반적인 Linux 서버에서 프로세스를 실행하면 해당 프로세스는 운영체제에서 허용된 범위의 프로세스와 네트워크 정보 등을 확인할 수 있다.

하지만 컨테이너에서는 Namespace를 이용하여 프로세스가 바라보는 시스템의 범위를 분리할 수 있다.

대표적인 Namespace는 다음과 같다.

| Namespace | 역할 |
|---|---|
| PID | 프로세스 ID 공간 격리 |
| NET | 네트워크 인터페이스, 라우팅 등의 환경 격리 |
| MNT | 파일 시스템 Mount 정보 격리 |
| UTS | Hostname 및 Domain Name 격리 |
| IPC | 프로세스 간 통신 자원 격리 |
| USER | 사용자 ID와 그룹 ID Mapping 격리 |
| CGROUP | Cgroup 계층 구조에 대한 표시 범위 격리 |

여기서 `CGROUP Namespace`와 자원 제한을 담당하는 `Cgroups`는 관련이 있지만 동일한 기능은 아니다.

Cgroup Namespace는 프로세스가 바라보는 Cgroup 경로를 격리한다.

실제 CPU와 Memory 제한은 Cgroups 기능을 통해 수행한다.

#### PID Namespace

PID Namespace는 프로세스 ID 공간을 격리한다.

예를 들어 호스트 서버에서 다음과 같은 프로세스들이 실행되고 있다고 가정하자.

```text
Host Process List
├── PID 1    systemd
├── PID 100  dockerd
├── PID 200  nginx
├── PID 300  java
└── PID 400  mysql
```

컨테이너 내부에서는 자신에게 속한 프로세스를 별도의 PID 공간에서 확인할 수 있다.

```text
Nginx Container
├── PID 1  nginx
└── PID 2  nginx worker
```

```text
Java Container
└── PID 1  java
```

두 컨테이너 모두 내부에서 PID 1을 사용할 수 있다.

하지만 호스트에서는 서로 다른 실제 프로세스로 실행된다.

이것이 PID Namespace가 제공하는 격리 효과이다.

#### NET Namespace

NET Namespace는 컨테이너별 네트워크 환경을 구분한다.

컨테이너마다 독립적인 네트워크 인터페이스와 IP 주소, 라우팅 정보 등을 사용할 수 있다.

예를 들어 다음과 같다.

```text
Container A
├── eth0
└── 172.18.0.2
```

```text
Container B
├── eth0
└── 172.18.0.3
```

두 컨테이너 모두 `eth0`이라는 인터페이스를 사용할 수 있다.

하지만 실제로는 서로 다른 네트워크 네임스페이스에 속해 있다.

이러한 구조는 Docker Network의 기반이 된다.

#### MNT Namespace

MNT Namespace는 프로세스가 바라보는 Mount 구성을 분리한다.

예를 들어 컨테이너 A에서 `/app`이라는 디렉터리가 존재하더라도 컨테이너 B에서 동일한 파일에 접근할 수 있다고 보장되지 않는다.

각 컨테이너는 서로 다른 Root Filesystem과 Mount 구성을 사용할 수 있다.

다만 Volume이나 Bind Mount를 공유하도록 설정하면 컨테이너 사이에서 동일한 데이터를 사용할 수도 있다.

따라서 Namespace의 격리는 절대적인 차단이 아니라 설정 가능한 격리 메커니즘이라고 이해해야 한다.

---

### Linux Cgroups란?

Cgroups는 Control Groups의 약자이다.

Linux Kernel에서 프로세스 그룹의 자원 사용량을 관리하기 위해 제공하는 기능이다.

예를 들어 하나의 서버에서 다음과 같은 애플리케이션이 실행된다고 가정하자.

```text
Host Server
├── Spring Boot
├── Nginx
└── MySQL
```

Spring Boot 애플리케이션에서 메모리 사용량이 급격하게 증가한다면 다른 프로세스에도 영향을 줄 수 있다.

이를 줄이기 위해 Cgroups를 이용하여 프로세스별 자원 제한을 설정할 수 있다.

```mermaid
flowchart TD
    A["Linux Kernel"] --> B["Cgroups"]

    B --> C["Spring Boot Container"]
    B --> D["Nginx Container"]
    B --> E["MySQL Container"]

    C --> F["CPU: 1 Core"]
    C --> G["Memory: 512MiB"]

    D --> H["CPU: 0.5 Core"]
    D --> I["Memory: 256MiB"]

    E --> J["CPU: 2 Core"]
    E --> K["Memory: 2GiB"]
```

Cgroups를 통해 관리할 수 있는 대표적인 자원은 다음과 같다.

| 자원 | 주요 역할 |
|---|---|
| CPU | CPU 시간 및 사용량 제한 |
| Memory | 메모리 사용량 관리 |
| I/O | 블록 디바이스 I/O 제어 |
| PIDs | 프로세스 개수 제한 |

Cgroups를 통해 자원을 제한하면 특정 컨테이너가 호스트 자원을 과도하게 사용하는 상황을 줄일 수 있다.

다만 Cgroups가 애플리케이션의 안정성을 자동으로 보장하는 것은 아니다.

예를 들어 Java 애플리케이션에 너무 작은 메모리 제한을 설정하면 OOM이 발생할 수 있다.

따라서 실제 리소스 사용량을 관찰하고 적절한 제한을 설정해야 한다.

---

### Docker를 이용한 자원 제한 예제

다음 명령어를 살펴보자.

```bash
docker run -d \
  --name limited-nginx \
  --cpus="0.5" \
  --memory="256m" \
  nginx:stable-alpine
```

이 명령어는 Nginx 컨테이너에 CPU와 Memory 제한을 설정한다.

| 옵션 | 의미 |
|---|---|
| `--name` | 컨테이너 이름 |
| `--cpus="0.5"` | CPU 사용량을 CPU 0.5개에 해당하는 수준으로 제한 |
| `--memory="256m"` | 메모리 사용량을 256MiB 수준으로 제한 |
| `nginx:stable-alpine` | 실행할 Docker Image |

컨테이너를 실행한 뒤 다음 명령어로 자원 사용량을 확인할 수 있다.

```bash
docker stats limited-nginx
```

출력 예시:

```text
CONTAINER ID   NAME            CPU %   MEM USAGE / LIMIT
a1b2c3d4       limited-nginx   0.10%   8MiB / 256MiB
```

이 결과에서 CPU와 Memory 사용량을 확인할 수 있다.

설정된 제한을 확인하려면 다음 명령어를 사용할 수 있다.

```bash
docker inspect limited-nginx \
  --format 'Memory={{.HostConfig.Memory}} NanoCpus={{.HostConfig.NanoCpus}}'
```

출력 예시:

```text
Memory=268435456 NanoCpus=500000000
```

Memory는 Byte 단위이다.

`268435456` Byte는 256MiB에 해당한다.

NanoCpus는 CPU 사용 한도를 나타내는 Docker 설정값이다.

`500000000`은 CPU 0.5개에 해당하는 값이다.

이처럼 Docker가 제공하는 리소스 제한 옵션은 Linux의 자원 관리 기능을 이용하여 구현된다.

테스트가 끝나면 컨테이너를 삭제한다.

```bash
docker rm -f limited-nginx
```

---

### Docker Container는 프로세스인가?

컨테이너를 처음 접하면 하나의 독립적인 컴퓨터가 실행되는 것으로 생각하기 쉽다.

하지만 일반적인 Linux 컨테이너는 호스트에서 실행되는 프로세스 또는 프로세스 그룹이다.

이 사실은 Docker Container의 프로세스 목록을 확인하면 이해할 수 있다.

#### 컨테이너 실행

먼저 다음 명령어로 컨테이너를 실행한다.

```bash
docker run -d \
  --name pid-demo \
  alpine:3.21 \
  sleep 300
```

이 명령어는 Alpine Linux 이미지를 이용하여 `sleep 300` 명령을 실행한다.

`-d` 옵션을 사용했으므로 백그라운드에서 실행된다.

컨테이너 내부의 프로세스를 확인한다.

```bash
docker exec pid-demo ps
```

출력 예시:

```text
PID   USER     TIME  COMMAND
1     root     0:00  sleep 300
7     root     0:00  ps
```

여기서 중요한 부분은 다음과 같다.

```text
PID 1  sleep 300
```

컨테이너 내부에서 `sleep` 프로세스가 PID 1로 실행되고 있다.

하지만 실제 호스트 운영체제에서는 별도의 프로세스 ID를 가진다.

Docker Engine이 실행되는 Linux 환경에서는 다음 명령어로 해당 컨테이너의 호스트 측 PID를 확인할 수 있다.

```bash
docker inspect pid-demo \
  --format '{{.State.Pid}}'
```

이 명령어의 출력값은 호스트에서 해당 컨테이너의 메인 프로세스를 식별하는 PID이다.

단, Docker Desktop을 사용하는 macOS에서는 Docker Engine이 Linux VM 내부에서 실행되므로 이 PID는 macOS 자체의 프로세스 ID가 아니라 Linux VM 측 PID를 의미한다.

따라서 컨테이너를 이해할 때는 다음 두 가지 관점을 구분해야 한다.

**컨테이너 내부에서는 격리된 PID Namespace를 사용한다.**

**실제 프로세스는 Linux Kernel에 의해 실행되고 관리된다.**

테스트가 끝났다면 컨테이너를 삭제한다.

```bash
docker rm -f pid-demo
```

---

### 컨테이너에서 PID 1이 중요한 이유

Linux에서 PID 1은 특별한 의미를 가진다.

일반적인 Linux 시스템에서는 `systemd`나 다른 Init 프로세스가 PID 1로 실행될 수 있다.

이 프로세스는 시스템 초기화 및 서비스 관리 등 중요한 역할을 수행한다.

반면 애플리케이션 중심의 Docker 컨테이너에서는 애플리케이션 자체가 PID 1로 실행될 수 있다.

예를 들어 다음과 같다.

```text
Nginx Container
└── PID 1: nginx
```

```text
Spring Boot Container
└── PID 1: java
```

```text
Python Container
└── PID 1: python
```

이러한 구조에서 PID 1은 컨테이너의 생명주기와 밀접한 관계가 있다.

메인 프로세스가 종료되면 일반적으로 컨테이너도 종료된다.

예를 들어 Java 애플리케이션이 PID 1로 실행되고 있다면 Java 프로세스가 종료되었을 때 컨테이너도 종료된다.

또한 PID 1은 Signal 처리와 자식 프로세스 정리에 있어서 주의해야 할 부분이 있다.

컨테이너에서 실행되는 애플리케이션이 Signal을 적절하게 처리하지 않으면 정상 종료 과정에 문제가 발생할 수 있다.

Docker는 이러한 문제를 줄이기 위해 `--init` 옵션을 제공한다.

```bash
docker run -d \
  --init \
  --name init-demo \
  alpine:3.21 \
  sleep 300
```

`--init` 옵션을 사용하면 작은 Init 프로세스를 컨테이너 내부에 추가할 수 있다.

이 프로세스는 자식 프로세스 종료 처리 등을 지원한다.

이러한 기능은 하나의 컨테이너에서 여러 자식 프로세스를 생성하는 애플리케이션을 실행할 때 유용하다.

---

### 시스템 컨테이너와 애플리케이션 컨테이너

컨테이너는 사용 목적에 따라 여러 방식으로 구분할 수 있다.

대표적으로 다음 두 가지를 생각할 수 있다.

1. System Container
2. Application Container

두 컨테이너는 모두 운영체제 수준의 격리 기술을 이용하지만 실행 목적과 관리 방식이 다르다.

#### System Container

System Container는 일반적인 운영체제 환경과 유사한 실행 공간을 제공하는 데 초점을 맞춘다.

예를 들어 하나의 컨테이너 내부에서 여러 서비스와 시스템 프로세스를 실행할 수 있다.

```text
System Container
├── Init Process
├── SSH Server
├── Application A
├── Application B
└── Background Services
```

대표적으로 LXC, Incus와 같은 기술을 활용할 수 있다.

시스템 컨테이너는 일반적인 Linux 시스템과 유사한 환경을 제공하는 용도로 사용될 수 있다.

#### Application Container

Application Container는 특정 애플리케이션 또는 서비스 실행에 초점을 맞춘다.

예를 들어 다음과 같다.

```text
Nginx Container
└── Nginx
```

```text
Spring Boot Container
└── Java Application
```

```text
PostgreSQL Container
└── PostgreSQL
```

일반적인 Docker 기반 서비스에서는 Application Container를 중심으로 구성하는 경우가 많다.

각 애플리케이션을 독립적인 컨테이너로 실행하고 네트워크를 통해 연결한다.

예를 들어 3-Tier Architecture를 컨테이너로 구성한다면 다음과 같다.

```mermaid
flowchart LR
    A["Client"] --> B["Frontend Container"]

    B --> C["Backend Container"]

    C --> D["Database Container"]
```

이 구조에서는 Frontend, Backend, Database가 각각 독립적인 컨테이너로 실행된다.

각 컨테이너는 자신의 역할에 필요한 애플리케이션을 실행한다.

다만 Application Container라고 해서 반드시 프로세스가 하나만 존재해야 하는 것은 아니다.

Nginx처럼 여러 Worker Process를 생성하는 애플리케이션도 하나의 컨테이너에서 정상적으로 실행할 수 있다.

중요한 것은 **컨테이너가 하나의 명확한 서비스 책임을 가지도록 구성하는 것**이다.

#### 두 컨테이너 비교

| 구분 | System Container | Application Container |
|---|---|---|
| 주요 목적 | 운영체제와 유사한 실행 환경 제공 | 특정 애플리케이션 실행 |
| 프로세스 구성 | 여러 시스템 서비스 실행 가능 | 하나의 주된 서비스 중심 |
| Init Process | 시스템 Init을 사용하는 구성 가능 | 애플리케이션이 PID 1일 수 있음 |
| 대표 기술 | LXC, Incus 등 | Docker 등 |
| 주요 활용 | 시스템 환경 격리 | 웹 서버, API 서버, Database 등 |

---

### Docker는 어떻게 발전했는가?

컨테이너 가상화는 Docker가 등장하면서 처음 만들어진 기술이 아니다.

운영체제 수준에서 프로세스를 격리하기 위한 기술은 Docker보다 오래전부터 발전해 왔다.

대표적인 기술을 살펴보면 다음과 같다.

| 시기 | 주요 기술 | 의미 |
|---|---|---|
| 1979년 | chroot | 프로세스가 바라보는 파일 시스템 Root 변경 |
| 2000년 | FreeBSD Jails | 운영체제 수준의 격리 |
| 2005년 | OpenVZ | Linux 기반 컨테이너 기술 |
| 2008년 | LXC | Linux Kernel 기능을 활용한 컨테이너 관리 |
| 2013년 | Docker | 이미지 기반 컨테이너 패키징과 배포 방식 대중화 |
| 이후 | containerd, runc, OCI | 컨테이너 실행 환경의 표준화 및 구성 요소 분리 |

Docker가 중요한 이유는 단순히 프로세스를 격리하는 기능을 제공했기 때문만은 아니다.

Docker는 컨테이너 이미지를 생성하고 공유하며 실행하는 전체 과정을 개발자가 쉽게 사용할 수 있도록 만들었다.

예를 들어 Docker가 없다면 개발자는 Linux Namespace와 Cgroups, 파일 시스템 구성 등을 직접 조합해야 할 수 있다.

반면 Docker를 사용하면 다음 명령어로 컨테이너를 실행할 수 있다.

```bash
docker run nginx:stable-alpine
```

Docker는 이미지 다운로드, 파일 시스템 구성, 프로세스 격리, 컨테이너 실행 등 여러 작업을 처리한다.

따라서 Docker의 핵심적인 가치는 Linux Kernel의 기능을 활용하여 **애플리케이션을 패키징하고 배포하는 과정을 표준화했다는 것**에 있다.

---

### Docker Engine의 내부 구조

Docker를 이해할 때 자주 등장하는 구성 요소가 Docker Engine이다.

Docker Engine은 컨테이너를 생성하고 실행하며 관리하기 위한 구성 요소를 제공한다.

일반적으로 다음과 같은 요소를 중심으로 이해할 수 있다.

- Docker CLI
- Docker Daemon
- containerd
- runc
- Linux Kernel

전체 구조를 살펴보자.

```mermaid
flowchart TD
    A["Docker CLI"] --> B["Docker API"]

    B --> C["Docker Daemon: dockerd"]

    C --> D["containerd"]

    D --> E["OCI Runtime: runc"]

    E --> F["Linux Kernel"]

    F --> G["Namespaces"]
    F --> H["Cgroups"]
    F --> I["Filesystem"]
    F --> J["Networking"]
```

이 구조는 Docker Engine과 컨테이너 런타임의 책임을 이해하기 위한 개념적인 표현이다.

실제 구현에서는 containerd-shim과 같은 추가 구성 요소가 동작하며, 이미지 빌드에는 BuildKit도 사용된다.

각 요소의 역할을 알아보자.

#### Docker CLI

Docker CLI는 사용자가 Docker Engine에 명령을 전달하기 위한 도구이다.

대표적으로 다음 명령어를 사용한다.

```bash
docker run
```

```bash
docker ps
```

```bash
docker build
```

```bash
docker image ls
```

사용자가 CLI에서 명령어를 실행하면 Docker API를 통해 Docker Daemon에 요청을 전달할 수 있다.

#### Docker Daemon

Docker Daemon은 `dockerd`라는 프로세스로 실행된다.

Docker Engine의 주요 관리 기능을 제공한다.

대표적으로 컨테이너, 이미지, 네트워크, 볼륨 등의 관리 작업을 수행한다.

#### containerd

containerd는 컨테이너의 생명주기와 이미지 관리 등을 지원하는 컨테이너 런타임이다.

Docker뿐 아니라 다른 컨테이너 플랫폼에서도 사용할 수 있다.

#### runc

runc는 OCI Runtime Specification에 따라 컨테이너를 생성하고 실행하는 저수준 런타임이다.

Linux Namespace와 Cgroups 등의 기능을 활용하여 컨테이너 실행 환경을 구성한다.

#### Linux Kernel

최종적으로 컨테이너의 실제 프로세스 실행과 자원 관리는 Linux Kernel이 담당한다.

따라서 Docker 자체가 새로운 운영체제 커널을 구현하는 것은 아니다.

Docker는 Linux Kernel에서 제공하는 여러 기능을 사용하기 쉬운 형태로 결합하고 관리한다.

---

### Docker Image와 Container의 관계

컨테이너 기술을 이해하기 위해서는 이미지와 컨테이너를 명확하게 구분해야 한다.

Docker Image는 컨테이너를 생성하기 위한 패키지이다.

Docker Container는 이미지를 기반으로 실행되는 인스턴스이다.

예를 들어 Nginx Image가 하나 있다고 가정하자.

```text
nginx:stable-alpine
```

이 이미지로 여러 컨테이너를 생성할 수 있다.

```mermaid
flowchart TD
    A["Nginx Image"] --> B["Container A"]

    A --> C["Container B"]

    A --> D["Container C"]

    B --> E["Nginx Process"]
    C --> F["Nginx Process"]
    D --> G["Nginx Process"]
```

세 컨테이너는 동일한 이미지에서 생성되었다.

하지만 각각 독립적인 실행 인스턴스이다.

따라서 컨테이너마다 서로 다른 환경 변수나 네트워크 설정을 사용할 수 있다.

또한 각 컨테이너에는 자신만의 Writable Layer가 생성될 수 있다.

---

### Docker Image의 불변성과 Layer 구조

Docker Image는 여러 개의 Layer로 구성될 수 있다.

각 Layer는 파일의 추가, 변경 등의 내용을 나타낸다.

예를 들어 다음과 같은 이미지가 있다고 가정하자.

```text
Application Image
├── Base Image Layer
├── Runtime Layer
├── Dependencies Layer
└── Application Layer
```

이미지가 생성된 이후에는 해당 이미지의 Layer가 읽기 전용으로 사용된다.

컨테이너를 실행하면 이미지 Layer 위에 별도의 Writable Layer가 추가된다.

```mermaid
flowchart TD
    A["Container Writable Layer"] --> B["Application Layer"]

    B --> C["Dependencies Layer"]

    C --> D["Runtime Layer"]

    D --> E["Base Image Layer"]
```

컨테이너 내부에서 파일을 생성하거나 수정하면 변경 사항이 Writable Layer에 저장될 수 있다.

반면 원본 이미지의 Layer는 변경되지 않는다.

따라서 동일한 이미지로 생성한 여러 컨테이너는 이미지의 읽기 전용 Layer를 공유하면서 각자 독립적인 Writable Layer를 사용할 수 있다.

이러한 구조는 이미지 저장 공간을 효율적으로 활용하는 데 도움이 된다.

#### 컨테이너 삭제와 데이터

컨테이너를 삭제하면 해당 컨테이너의 Writable Layer도 제거된다.

예를 들어 컨테이너 내부에 파일을 생성했다고 가정하자.

```bash
docker run -d \
  --name data-demo \
  alpine:3.21 \
  sleep 300
```

컨테이너 내부에 파일을 생성한다.

```bash
docker exec data-demo \
  sh -c 'echo "Hello Docker" > /tmp/message.txt'
```

파일을 확인한다.

```bash
docker exec data-demo \
  cat /tmp/message.txt
```

실행 결과:

```text
Hello Docker
```

이제 컨테이너를 삭제한다.

```bash
docker rm -f data-demo
```

동일한 이미지로 새로운 컨테이너를 생성한다고 해도 이전 컨테이너의 Writable Layer는 복구되지 않는다.

따라서 이전에 생성한 `/tmp/message.txt` 파일도 새로운 컨테이너에서 자동으로 나타나지 않는다.

이러한 이유로 중요한 데이터를 저장해야 한다면 Docker Volume이나 Bind Mount 같은 외부 저장소를 사용해야 한다.

---

### 컨테이너는 무조건 Stateless일까?

컨테이너의 특성을 설명할 때 Stateless라는 표현이 자주 등장한다.

하지만 **모든 컨테이너가 반드시 Stateless인 것은 아니다.**

Stateless는 애플리케이션이 요청 처리에 필요한 상태를 인스턴스 내부에 지속적으로 보관하지 않는 설계 방식을 의미한다.

반면 Stateful은 상태를 유지해야 하는 애플리케이션을 의미한다.

예를 들어 다음과 같이 구분할 수 있다.

| 애플리케이션 | 일반적인 상태 관리 방식 |
|---|---|
| Nginx Reverse Proxy | Stateless 구성 가능 |
| Spring Boot API | Stateless 구성 가능 |
| Redis | Stateful 운영 가능 |
| PostgreSQL | Stateful |
| MySQL | Stateful |

Docker에서는 Stateless 애플리케이션뿐 아니라 Stateful 애플리케이션도 실행할 수 있다.

예를 들어 PostgreSQL을 Docker Container로 실행하고 Volume을 연결하면 컨테이너를 교체하더라도 데이터를 유지할 수 있다.

따라서 컨테이너는 기술적으로 Stateless만 지원하는 것이 아니다.

**컨테이너 자체의 생명주기와 애플리케이션 데이터의 생명주기를 분리할 수 있다는 점**이 중요하다.

이러한 설계는 컨테이너를 자유롭게 교체하고 확장할 수 있도록 만드는 데 도움이 된다.

---

### Docker Image는 왜 가벼울까?

컨테이너 이미지가 일반적인 VM 이미지보다 작은 경우가 많은 이유는 Guest OS Kernel을 포함할 필요가 없기 때문이다.

또한 필요한 애플리케이션과 라이브러리만 포함하도록 이미지를 구성할 수 있다.

예를 들어 Alpine Linux 기반 이미지는 매우 작은 크기로 제공된다.

Docker 공식 문서에서도 Alpine을 작은 크기의 Base Image로 소개하고 있다.

하지만 모든 컨테이너 이미지가 작은 것은 아니다.

예를 들어 다음과 같은 이미지는 크기가 크게 달라질 수 있다.

```text
Ubuntu Base Image
```

```text
Alpine Base Image
```

```text
Java Runtime Image
```

```text
Full JDK Image
```

이미지에 포함되는 패키지와 라이브러리, 런타임에 따라 크기가 달라진다.

따라서 Docker를 사용한다는 사실만으로 이미지가 자동으로 가벼워지는 것은 아니다.

#### Base Image 선택 기준

| 기준 | 설명 |
|---|---|
| 크기 | 이미지 다운로드와 배포에 필요한 용량 |
| 호환성 | 애플리케이션 및 라이브러리 실행 가능 여부 |
| 보안 | 취약점과 업데이트 정책 |
| 유지보수 | 이미지 제공자의 관리 상태 |
| CPU 아키텍처 | AMD64, ARM64 지원 여부 |
| 디버깅 편의성 | Shell과 진단 도구 제공 여부 |

특히 Alpine Linux는 musl libc를 사용하므로 glibc 기반으로 빌드된 일부 프로그램이나 Native Library와 호환성 문제가 발생할 수 있다.

따라서 무조건 작은 이미지를 선택하기보다 애플리케이션의 요구사항을 고려해야 한다.

Java 애플리케이션에서는 실제 사용하는 JDK 및 JRE 버전, Native Library, SSL 인증서, 시간대 데이터 등의 포함 여부를 확인하는 것이 중요하다.

---

### Dockerfile과 Container Image

Dockerfile은 Docker Image를 생성하기 위한 명령어를 정의한 파일이다.

개발자는 Dockerfile에서 Base Image와 애플리케이션 파일, 실행 명령 등을 지정할 수 있다.

예를 들어 다음과 같은 구조이다.

```text
Dockerfile
    ↓
docker build
    ↓
Docker Image
    ↓
docker run
    ↓
Docker Container
```

Dockerfile은 애플리케이션의 실행 환경을 코드로 관리한다는 점에서 Infrastructure as Code와 유사한 성격을 가진다.

다만 Dockerfile은 주로 **컨테이너 이미지 빌드 명세**를 정의한다.

Terraform이나 다른 인프라 관리 도구처럼 네트워크와 서버, 클라우드 자원 전체를 선언적으로 관리하는 기능과는 목적이 다르다.

#### 실제 GitHub 예제

기존에 공유된 GitHub Repository에는 다음 Dockerfile이 존재한다.

`ch02/Dockerfile`

```dockerfile
FROM nginx:1.25.0-alpine

COPY index-image.html /usr/share/nginx/html/index.html
COPY docker_logo.png /usr/share/nginx/html/docker_logo.png

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

위 코드는 실제 Repository에 저장된 파일의 내용이다.

각 명령어를 살펴보자.

| 명령어 | 의미 |
|---|---|
| `FROM` | Base Image 지정 |
| `COPY` | 파일을 이미지 내부로 복사 |
| `EXPOSE` | 컨테이너가 사용하는 포트 정보 선언 |
| `CMD` | 컨테이너의 기본 실행 명령 지정 |

`FROM nginx:1.25.0-alpine`은 Nginx의 Alpine 기반 이미지를 사용한다는 의미이다.

`COPY`는 웹페이지 파일과 이미지 파일을 Nginx의 정적 파일 제공 디렉터리로 복사한다.

`EXPOSE 80`은 컨테이너가 80번 포트를 사용한다는 정보를 명시한다.

`CMD`는 Nginx를 Foreground로 실행하도록 설정한다.

여기서 `daemon off;`는 Nginx가 백그라운드 Daemon으로 분리되지 않고 실행되도록 하는 설정이다.

컨테이너에서는 메인 프로세스가 종료되면 컨테이너도 종료될 수 있으므로 이러한 실행 방식이 중요하다.

참고로 `EXPOSE 80`만 작성한다고 호스트의 80번 포트가 자동으로 공개되지는 않는다.

호스트에서 접근하려면 `docker run -p`와 같은 Port Publishing 설정이 필요하다.

또한 위 Dockerfile의 Nginx 버전은 기존 예제의 버전이다. 신규 운영 이미지로 그대로 채택하기보다는 현재 지원 및 보안 업데이트 상태를 확인하는 것이 적절하다.

---

### Docker Image의 전체 생명주기

Docker Image는 일반적으로 다음 순서로 관리된다.

1. Dockerfile 작성
2. Image Build
3. Container 실행
4. 실행 결과 검증
5. Registry Push
6. 다른 환경에서 Image Pull
7. Container 배포

전체 구조를 살펴보자.

```mermaid
flowchart TD
    A["Application Source"] --> B["Dockerfile"]

    B --> C["docker build"]

    C --> D["Docker Image"]

    D --> E["docker run"]

    E --> F["Container Testing"]

    F --> G["docker push"]

    G --> H["Container Registry"]

    H --> I["docker pull"]

    I --> J["Development / Production"]

    J --> K["Application Container"]
```

이러한 방식으로 이미지를 관리하면 애플리케이션의 실행 환경을 패키지 단위로 공유할 수 있다.

#### Image Build

```bash
docker build -t myapp:1.0.0 .
```

이 명령어는 현재 디렉터리의 Dockerfile을 이용하여 이미지를 생성한다.

#### Image 확인

```bash
docker image ls
```

#### Container 실행

```bash
docker run -d \
  --name myapp \
  myapp:1.0.0
```

#### Registry 업로드

```bash
docker tag myapp:1.0.0 \
  <DOCKERHUB_USERNAME>/myapp:1.0.0
```

```bash
docker push \
  <DOCKERHUB_USERNAME>/myapp:1.0.0
```

#### 다른 환경에서 다운로드

```bash
docker pull \
  <DOCKERHUB_USERNAME>/myapp:1.0.0
```

이때 `<DOCKERHUB_USERNAME>`은 실제 Docker Hub 사용자 이름으로 변경해야 한다.

Registry에 이미지를 Push하려면 사전에 인증과 저장소 접근 권한이 필요하다.

---

### Docker Container의 이식성(Portability)

Docker의 중요한 특징 중 하나는 이식성이다.

동일한 이미지를 여러 환경에서 사용할 수 있다.

예를 들어 로컬 개발 환경에서 생성한 이미지를 Docker Hub에 업로드한 다음 다른 서버에서 다운로드하여 실행할 수 있다.

```mermaid
flowchart TD
    A["Developer Environment"] --> B["Docker Image"]

    B --> C["Container Registry"]

    C --> D["On-Premise Server"]
    C --> E["Cloud VM"]
    C --> F["Kubernetes Cluster"]
    C --> G["AWS ECS"]
```

다만 이식성이 있다는 말이 모든 이미지가 모든 환경에서 실행된다는 의미는 아니다.

운영체제와 CPU 아키텍처에 따른 제약이 존재한다.

예를 들어 Linux AMD64 환경을 대상으로 빌드된 이미지는 ARM64 환경에서 직접 실행되지 않을 수 있다.

이러한 경우 Multi-Platform Image를 사용하거나 에뮬레이션을 활용할 수 있다.

따라서 이식성을 이해할 때는 다음 조건을 고려해야 한다.

| 조건 | 확인 사항 |
|---|---|
| 운영체제 | Linux Container인지 Windows Container인지 |
| CPU 아키텍처 | AMD64, ARM64 등 |
| Runtime | OCI 호환 컨테이너 실행 환경 |
| 외부 의존성 | Database, Redis, Message Broker 등 |
| 네트워크 | 서비스 주소, Port, DNS |
| 설정 | 환경 변수, Secret, Volume |

Docker는 애플리케이션 실행 환경을 표준화하지만, 외부 인프라의 모든 차이까지 자동으로 해결하지는 않는다.

---

### Apple Silicon 환경에서 Docker Container가 실행되는 방식

Apple Silicon 기반 Mac에서는 Docker의 실행 구조를 조금 더 자세하게 이해할 필요가 있다.

macOS는 Linux Kernel을 사용하지 않는다.

하지만 일반적인 Linux Container는 Linux Kernel을 필요로 한다.

그렇다면 macOS에서는 어떻게 Linux Container를 실행할 수 있을까?

Docker Desktop은 내부적으로 Linux VM을 실행하여 Linux Container를 제공한다.

```mermaid
flowchart TD
    A["Apple Silicon Mac"] --> B["macOS"]

    B --> C["Docker Desktop"]

    C --> D["Linux Virtual Machine"]

    D --> E["Linux Kernel"]

    E --> F["Docker Engine"]

    F --> G["Nginx Container"]
    F --> H["Spring Boot Container"]
```

즉 macOS에서 실행하는 Linux Container는 macOS Kernel을 직접 공유하지 않는다.

Docker Desktop의 Linux VM 안에서 실행되며 해당 VM의 Linux Kernel을 공유한다.

이러한 구조 때문에 macOS에서는 컨테이너의 PID나 네트워크를 Linux 호스트와 동일하게 관찰하기 어려운 경우가 있다.

#### UTM을 이용하는 경우

Apple Silicon Mac에서 UTM을 이용하여 Ubuntu VM을 구성할 수도 있다.

이 경우 구조는 다음과 같다.

```mermaid
flowchart TD
    A["Apple Silicon Hardware"] --> B["macOS"]

    B --> C["UTM"]

    C --> D["Ubuntu ARM64 VM"]

    D --> E["Linux Kernel"]

    E --> F["Docker Engine"]

    F --> G["Docker Containers"]
```

UTM에서는 일반적으로 다음 두 가지 개념을 구분한다.

| 구분 | Virtualize | Emulate |
|---|---|---|
| 목적 | 호스트와 호환되는 CPU 아키텍처 가상화 | 다른 CPU 아키텍처 에뮬레이션 |
| 실행 방식 | 하드웨어 가상화 기능 활용 | CPU 명령어 변환 포함 |
| 성능 | 일반적으로 빠름 | 상대적으로 느릴 수 있음 |
| 대표 용도 | ARM64 Ubuntu 실행 | x86_64 환경 에뮬레이션 |

따라서 Apple Silicon 기반 Mac에서 ARM64 Ubuntu를 실행한다면 일반적으로 Virtualize 방식이 효율적이다.

반면 반드시 x86_64 전용 환경을 사용해야 한다면 에뮬레이션을 고려해야 한다.

다만 실행할 Docker Image도 ARM64를 지원하는지 확인해야 한다.

이미지의 플랫폼 정보를 확인하려면 다음 명령어를 활용할 수 있다.

```bash
docker buildx imagetools inspect nginx:stable-alpine
```

출력 결과에서 다음과 같은 플랫폼이 지원되는지 확인할 수 있다.

```text
linux/amd64
linux/arm64
```

실제 지원 플랫폼은 이미지와 태그에 따라 달라진다.

이렇게 CPU 아키텍처를 확인하면 Apple Silicon과 일반적인 x86 서버 사이에서 발생하는 이미지 호환성 문제를 줄일 수 있다.

---

### 컨테이너 가상화와 DevOps

컨테이너 기술은 단순히 개발자가 애플리케이션을 실행하는 방식을 바꾸는 데 그치지 않는다.

개발팀과 운영팀이 애플리케이션을 배포하고 관리하는 방식에도 영향을 준다.

기존에는 개발팀이 애플리케이션 파일을 전달하고 운영팀이 서버의 실행 환경을 구성하는 방식이 사용되었다.

이러한 구조에서는 환경 설정이 서로 다른 경우 문제가 발생할 수 있다.

반면 컨테이너를 사용하면 애플리케이션과 실행에 필요한 의존성을 이미지로 관리할 수 있다.

따라서 개발팀과 운영팀은 동일한 배포 산출물을 기준으로 협업할 수 있다.

```mermaid
flowchart TD
    A["Development Team"] --> B["Application Source"]

    B --> C["Dockerfile"]

    C --> D["CI Pipeline"]

    D --> E["Container Image"]

    E --> F["Container Registry"]

    F --> G["Operations / CD Pipeline"]

    G --> H["Production Environment"]
```

이러한 구조는 다음과 같은 장점을 제공한다.

개발자는 애플리케이션과 이미지 구성에 집중할 수 있다.

운영팀은 실행 환경과 배포 정책, 모니터링, 보안 등을 표준화할 수 있다.

CI/CD 시스템은 이미지 생성과 배포를 자동화할 수 있다.

또한 동일한 이미지 버전을 기준으로 문제가 발생한 배포를 추적할 수 있다.

다만 컨테이너를 사용한다고 해서 개발팀과 운영팀 사이의 협업 문제가 자동으로 해결되는 것은 아니다.

배포 책임과 보안 정책, 모니터링, 장애 대응 등의 운영 절차를 함께 정립해야 한다.

따라서 Docker는 DevOps를 구현하기 위한 중요한 기술 중 하나이지만 DevOps 자체와 동일한 개념은 아니다.

---

### 컨테이너와 MSA의 관계

컨테이너 기술은 Microservice Architecture와 함께 사용되는 경우가 많다.

MSA는 애플리케이션을 독립적인 서비스 단위로 분리하는 아키텍처 방식이다.

예를 들어 다음과 같은 서비스를 생각해보자.

```text
E-Commerce Platform
├── User Service
├── Order Service
├── Payment Service
└── Notification Service
```

각 서비스는 독립적으로 개발하고 배포할 수 있다.

Docker를 사용하면 서비스별로 서로 다른 이미지를 생성할 수 있다.

```mermaid
flowchart TD
    A["User Service"] --> E["User Image"]

    B["Order Service"] --> F["Order Image"]

    C["Payment Service"] --> G["Payment Image"]

    D["Notification Service"] --> H["Notification Image"]

    E --> I["Container Runtime"]
    F --> I
    G --> I
    H --> I
```

이러한 구조는 서비스별 실행 환경을 분리하는 데 유용하다.

예를 들어 User Service는 Java를 사용하고, Notification Service는 Python을 사용하더라도 각각 필요한 런타임을 포함하는 이미지를 생성할 수 있다.

하지만 컨테이너로 서비스를 분리했다고 해서 자동으로 MSA가 되는 것은 아니다.

MSA에서는 서비스별 책임과 도메인 경계, 데이터 소유권, 서비스 간 통신, 장애 격리 등을 함께 고려해야 한다.

따라서 Docker는 MSA 구현에 도움을 주는 기술이지만 MSA를 구성하기 위한 필수 조건은 아니다.

---

### Docker Container의 보안 격리

컨테이너는 Namespace와 Cgroups를 이용하여 실행 환경을 격리한다.

하지만 이러한 격리가 완전한 보안 경계를 의미하는 것은 아니다.

컨테이너는 호스트의 Linux Kernel을 공유한다.

따라서 Kernel 취약점이나 잘못된 컨테이너 권한 설정은 보안 위험을 발생시킬 수 있다.

예를 들어 다음과 같은 설정은 주의해야 한다.

```bash
docker run --privileged ...
```

`--privileged` 옵션은 컨테이너에 매우 높은 수준의 권한을 부여한다.

또한 Docker Socket을 컨테이너에 연결하는 경우에도 주의해야 한다.

```text
/var/run/docker.sock
```

Docker Daemon에 대한 접근 권한은 호스트의 컨테이너와 자원 관리에 큰 영향을 줄 수 있기 때문이다.

따라서 운영 환경에서는 다음과 같은 원칙을 고려하는 것이 좋다.

| 보안 항목 | 권장 방향 |
|---|---|
| Root 사용자 | 가능하면 비특권 사용자로 실행 |
| Privileged Container | 특별한 이유가 없다면 사용하지 않음 |
| Linux Capabilities | 필요한 권한만 허용 |
| 파일 시스템 | 가능한 경우 읽기 전용 구성 |
| 이미지 | 신뢰할 수 있는 출처 사용 |
| 이미지 버전 | 태그와 Digest 관리 |
| Docker Socket | 불필요하게 컨테이너에 노출하지 않음 |
| 네트워크 | 필요한 서비스만 통신하도록 구성 |

Docker는 기본적인 격리 기능을 제공하지만 운영 환경에서는 추가적인 보안 정책이 필요하다.

---

### Docker Container를 직접 실행해보기

지금까지 살펴본 컨테이너의 핵심 개념을 실제 명령어로 확인해보자.

이번에는 Nginx Container를 실행한다.

Docker Desktop 또는 Linux Docker Engine이 준비되어 있어야 한다.

#### 1. Docker 실행 환경 확인

먼저 Docker 버전을 확인한다.

```bash
docker version
```

이 명령어는 Docker Client와 Server의 버전 정보를 출력한다.

Docker Engine에 정상적으로 연결되어 있다면 Server 정보를 확인할 수 있다.

다음 명령어도 실행할 수 있다.

```bash
docker info
```

이 명령어는 Docker Engine의 저장소, Runtime, 실행 중인 컨테이너 수 등의 정보를 보여준다.

#### 2. Nginx 이미지 다운로드

```bash
docker pull nginx:stable-alpine
```

이 명령어는 Docker Registry에서 Nginx 이미지를 다운로드한다.

이미지 다운로드가 완료되었다면 다음 명령어로 확인한다.

```bash
docker image ls
```

출력 예시:

```text
REPOSITORY   TAG             IMAGE ID       SIZE
nginx        stable-alpine   abcdef123456   ...
```

Image ID와 크기는 이미지의 실제 버전 및 플랫폼에 따라 달라진다.

#### 3. Nginx 컨테이너 실행

이제 컨테이너를 실행한다.

```bash
docker run -d \
  --name nginx-demo \
  -p 127.0.0.1:8080:80 \
  nginx:stable-alpine
```

각 옵션의 의미를 살펴보자.

| 옵션 | 의미 |
|---|---|
| `docker run` | 컨테이너 생성 및 실행 |
| `-d` | 백그라운드 실행 |
| `--name nginx-demo` | 컨테이너 이름 지정 |
| `-p 127.0.0.1:8080:80` | 로컬 8080 포트와 컨테이너 80 포트 연결 |
| `nginx:stable-alpine` | 사용할 이미지 |

이번에는 보안을 고려하여 호스트의 `127.0.0.1` 인터페이스에만 포트를 바인딩했다.

반면 다음과 같이 작성하면,

```bash
docker run -p 8080:80 nginx:stable-alpine
```

기본 설정에서는 호스트의 모든 네트워크 인터페이스에 포트가 공개될 수 있다.

따라서 단순한 로컬 테스트라면 `127.0.0.1`을 명시하는 것이 안전하다.

#### 4. 실행 중인 컨테이너 확인

```bash
docker ps
```

출력 예시:

```text
CONTAINER ID   IMAGE                 STATUS       PORTS
abcdef123456   nginx:stable-alpine   Up 10 sec    127.0.0.1:8080->80/tcp
```

여기서 `STATUS`는 컨테이너의 실행 상태이다.

`PORTS`는 호스트와 컨테이너의 포트 연결 정보를 나타낸다.

#### 5. HTTP 요청 확인

이제 다음 명령어를 실행한다.

```bash
curl -I http://127.0.0.1:8080
```

정상적으로 실행되었다면 다음과 유사한 응답을 확인할 수 있다.

```text
HTTP/1.1 200 OK
Server: nginx
Content-Type: text/html
```

실제 Header는 Nginx 이미지 버전에 따라 달라질 수 있다.

HTTP 200 응답을 확인했다면 Nginx가 정상적으로 요청을 처리하고 있다는 의미이다.

브라우저에서도 다음 주소로 접근할 수 있다.

```text
http://127.0.0.1:8080
```

#### 6. 컨테이너 내부 확인

다음 명령어로 컨테이너 내부에서 Shell을 실행한다.

```bash
docker exec -it nginx-demo sh
```

이제 컨테이너 내부의 파일 시스템을 확인할 수 있다.

```bash
ls /
```

다음 명령어로 프로세스를 확인할 수도 있다.

```bash
ps
```

Nginx 프로세스와 Worker Process 등이 실행되고 있는 것을 확인할 수 있다.

다만 Alpine 기반 이미지는 일반적인 Ubuntu 환경보다 기본 명령어가 적게 제공될 수 있다.

이는 작은 이미지 크기를 유지하기 위해 필요한 도구만 포함했기 때문이다.

컨테이너 내부에서 빠져나오려면 다음 명령어를 실행한다.

```bash
exit
```

#### 7. 컨테이너 중지 및 삭제

컨테이너를 중지한다.

```bash
docker stop nginx-demo
```

중지된 컨테이너를 삭제한다.

```bash
docker rm nginx-demo
```

이렇게 하면 Nginx 컨테이너가 제거된다.

다만 다운로드한 Docker Image는 별도로 남아 있을 수 있다.

이미지와 컨테이너의 생명주기가 서로 다르기 때문이다.

---

### Play with Docker란?

Play with Docker(PWD)는 웹 브라우저에서 Docker 환경을 사용할 수 있도록 제공되었던 서비스이다.

별도로 Docker Engine을 설치하지 않고도 웹 기반 터미널을 통해 컨테이너 실행을 테스트할 수 있었다.

기존에는 다음과 같은 흐름으로 사용할 수 있었다.

```text
Play with Docker
    ↓
새로운 실행 환경 생성
    ↓
Docker CLI 실행
    ↓
Container 생성
    ↓
Port 공개
    ↓
브라우저에서 서비스 확인
```

이 서비스는 일정 시간 동안 사용할 수 있는 임시 Docker 환경을 제공했다.

과거에는 약 4시간의 세션 제한을 가진 형태로 제공되었다.

사용자는 해당 환경에서 Docker CLI를 실행하고, Nginx Container 등을 생성할 수 있었다.

예를 들어 다음과 같은 명령어를 실행하는 방식이었다.

```bash
docker pull nginx:stable-alpine
```

```bash
docker run -d \
  --name nginx-demo \
  -p 8080:80 \
  nginx:stable-alpine
```

이후 웹 환경에서 8080 포트를 공개하면 브라우저를 통해 Nginx에 접근할 수 있었다.

하지만 현재는 중요한 변경 사항이 있다.

#### Play with Docker 서비스 종료

Play with Docker 공식 사이트에는 **2026년 3월 1일부터 서비스를 사용할 수 없다는 안내**가 게시되어 있다.

따라서 과거처럼 새로운 PWD 인스턴스를 생성하여 컨테이너를 실행하는 과정을 현재도 동일하게 수행할 수 있다고 가정해서는 안 된다.

현재는 Docker Desktop이나 Linux Docker Engine을 이용하여 동일한 명령어를 실행할 수 있다.

또한 Docker에서 제공하는 컨테이너 실행 관련 공식 실습 환경을 활용할 수도 있다.

중요한 것은 특정 웹사이트의 사용 방법보다 그 안에서 실행하던 Docker 명령어의 동작 원리를 이해하는 것이다.

---

### Docker Swarm과 컨테이너 클러스터

Docker 컨테이너를 여러 개 실행하는 방법을 이해했다면 다음으로 클러스터 환경을 생각해볼 수 있다.

하나의 Docker Host에서는 여러 컨테이너를 실행할 수 있다.

하지만 여러 서버를 하나의 클러스터로 구성하여 컨테이너를 분산 실행해야 하는 경우에는 오케스트레이션 기능이 필요하다.

Docker Swarm은 이러한 목적을 위해 제공되는 Docker의 오케스트레이션 기능이다.

```mermaid
flowchart TD
    A["Docker Swarm Cluster"] --> B["Manager Node"]

    B --> C["Worker Node A"]
    B --> D["Worker Node B"]

    C --> E["Application Container"]
    C --> F["Application Container"]

    D --> G["Application Container"]
    D --> H["Application Container"]
```

Swarm에서는 Manager Node가 클러스터의 상태와 서비스 배치를 관리한다.

Worker Node에서는 실제 컨테이너 작업이 실행될 수 있다.

Docker Swarm은 서비스 배포와 Replica 관리, Rolling Update 등의 기능을 제공한다.

이러한 구조는 Kubernetes와 목적이 비슷하지만 내부 구현과 기능 범위는 다르다.

컨테이너 가상화의 관점에서 중요한 것은 Docker Swarm 역시 컨테이너 실행 기술 위에 구축된 상위 관리 계층이라는 사실이다.

즉 먼저 컨테이너가 어떻게 실행되는지 이해해야 여러 컨테이너를 클러스터에서 관리하는 방식도 이해할 수 있다.

---

### 컨테이너 가상화에 대한 대표적인 오해

컨테이너 기술을 처음 이해할 때 혼동하기 쉬운 개념들을 정리해보자.

| 오해 | 정확한 설명 |
|---|---|
| 컨테이너는 작은 VM이다 | 일반적인 컨테이너는 Linux Kernel을 공유하는 프로세스 기반 격리 환경이다 |
| 컨테이너마다 OS Kernel이 있다 | 일반적인 Linux 컨테이너는 호스트의 Kernel을 공유한다 |
| 컨테이너는 항상 Stateless다 | Stateful 애플리케이션도 실행할 수 있다 |
| 컨테이너는 항상 안전하게 격리된다 | Kernel 공유와 권한 설정에 따른 보안 위험이 존재한다 |
| 컨테이너는 항상 이미지 크기가 작다 | Base Image와 포함된 패키지에 따라 크기가 달라진다 |
| 모든 Docker Image는 모든 환경에서 실행된다 | OS 및 CPU 아키텍처 호환성이 필요하다 |
| `EXPOSE`를 사용하면 외부에서 접근할 수 있다 | 실제 외부 노출에는 Port Publishing 등의 설정이 필요하다 |
| Docker를 사용하면 MSA가 된다 | MSA는 서비스 책임과 도메인 경계를 설계하는 아키텍처이다 |
| Docker와 Kubernetes는 같은 기술이다 | Docker는 이미지 빌드 및 컨테이너 실행 기술을 제공하고 Kubernetes는 오케스트레이션을 지원한다 |
| 컨테이너가 종료되면 데이터가 모두 사라진다 | 컨테이너 Writable Layer와 Volume의 데이터는 생명주기가 다르다 |
| Dockerfile이 있으면 모든 인프라가 관리된다 | Dockerfile은 주로 이미지 빌드 구성을 정의한다 |
| 이미지 태그를 고정하면 항상 동일한 이미지다 | 태그는 변경될 수 있으므로 Digest 고정이 필요한 경우가 있다 |

이러한 차이를 명확하게 이해하면 실제 개발 환경에서 Docker를 사용할 때 발생하는 문제를 더 쉽게 분석할 수 있다.

---

### 실무에서 컨테이너 가상화를 활용하는 12가지 방법

컨테이너 가상화를 이해했다면 실제 개발 환경에서 어떤 방식으로 활용할 수 있을지 생각해볼 수 있다.

#### 1. 개발 환경을 컨테이너로 표준화한다

개발자마다 Java나 Python, Node.js 등의 버전을 직접 설치하도록 하는 대신 동일한 컨테이너 이미지를 사용할 수 있다.

이를 통해 개발 환경 구성에 필요한 반복 작업을 줄일 수 있다.

#### 2. 애플리케이션별 런타임을 분리한다

하나의 서버에서 Java 17과 Java 21 기반 애플리케이션을 각각 다른 컨테이너로 실행할 수 있다.

서로 다른 런타임이 호스트에 직접 설치되어 충돌하는 상황을 줄이는 데 도움이 된다.

#### 3. 컨테이너를 배포 가능한 산출물로 관리한다

소스 코드만 전달하는 것이 아니라 검증된 Docker Image를 Registry에 게시할 수 있다.

이렇게 하면 개발과 배포 과정에서 사용하는 실행 환경을 일관되게 관리할 수 있다.

#### 4. 이미지의 불변성을 활용한다

운영 환경에서 실행 중인 컨테이너 내부 파일을 직접 수정하기보다 새로운 이미지를 빌드하여 교체하는 방식을 사용할 수 있다.

이러한 방식은 변경 이력을 추적하고 배포를 재현하는 데 유용하다.

#### 5. 애플리케이션 상태를 외부 저장소로 분리한다

컨테이너가 교체되더라도 유지해야 하는 데이터는 Volume이나 Database 등에 저장한다.

이를 통해 컨테이너의 생성 및 삭제와 데이터의 생명주기를 분리할 수 있다.

#### 6. Namespace를 이용한 격리를 이해한다

프로세스와 네트워크, 파일 시스템이 어떤 방식으로 분리되는지 이해하면 컨테이너 사이의 접근 문제를 분석하기 쉬워진다.

특히 네트워크 Namespace와 Mount Namespace는 Docker Network와 Volume을 이해하는 데 도움이 된다.

#### 7. Cgroups 기반 자원 제한을 설정한다

애플리케이션의 CPU와 Memory 사용량을 관찰하고 적절한 제한을 설정한다.

특히 Java 애플리케이션에서는 JVM Heap뿐 아니라 Native Memory와 Thread Stack 등 전체 메모리 사용량을 고려해야 한다.

#### 8. PID 1과 종료 처리를 이해한다

컨테이너의 메인 프로세스가 종료되면 컨테이너도 종료될 수 있다.

따라서 애플리케이션이 종료 Signal을 어떻게 처리하는지 확인해야 한다.

Spring Boot 애플리케이션에서는 정상 종료 과정에서 진행 중인 요청을 처리할 수 있도록 Graceful Shutdown 설정을 고려할 수 있다.

#### 9. Base Image의 크기와 호환성을 함께 고려한다

단순히 이미지가 작다는 이유만으로 Base Image를 선택하지 않는다.

운영체제 라이브러리, 보안 업데이트, CPU 아키텍처 등을 고려하여 적절한 이미지를 선택해야 한다.

#### 10. Docker Image의 Digest를 활용한다

이미지 태그는 변경될 수 있다.

따라서 배포 재현성이 중요한 환경에서는 이미지 Digest를 이용하여 특정 이미지의 내용을 식별할 수 있다.

이를 통해 동일한 태그가 다른 이미지를 가리키는 문제를 줄일 수 있다.

#### 11. 컨테이너 실행 환경과 오케스트레이션을 구분한다

컨테이너를 생성하고 실행하는 기술과 여러 컨테이너를 관리하는 기술은 서로 다른 책임을 가진다.

예를 들어 Kubernetes는 컨테이너화된 애플리케이션의 배포, 확장, 상태 관리를 담당한다.

이러한 차이를 이해하면 시스템 구조를 설계할 때 도구의 역할을 명확하게 구분할 수 있다.

#### 12. VM과 컨테이너를 함께 활용한다

컨테이너를 사용한다고 해서 VM을 사용하지 않아도 되는 것은 아니다.

클라우드 환경에서는 VM 위에 컨테이너를 실행하는 방식이 널리 사용된다.

따라서 VM은 인프라 격리와 실행 환경을 제공하고, 컨테이너는 애플리케이션 실행 환경을 분리하는 방식으로 함께 활용할 수 있다.

---

### Docker와 Kubernetes의 관계

컨테이너의 내부 동작을 이해하면 Kubernetes를 이해하는 데도 도움이 된다.

Kubernetes는 컨테이너화된 애플리케이션을 배포하고 관리하기 위한 플랫폼이다.

하지만 Kubernetes가 반드시 Docker Engine을 사용해야 하는 것은 아니다.

현대적인 Kubernetes 환경에서는 containerd, CRI-O와 같은 CRI 호환 컨테이너 런타임을 사용할 수 있다.

따라서 Docker Engine과 Kubernetes의 관계를 다음과 같이 구분하는 것이 적절하다.

```mermaid
flowchart TD
    A["Application Source"] --> B["Dockerfile"]

    B --> C["OCI Compatible Image"]

    C --> D["Container Registry"]

    D --> E["Kubernetes Cluster"]

    E --> F["Container Runtime"]

    F --> G["Linux Kernel"]

    G --> H["Namespaces"]
    G --> I["Cgroups"]

    F --> J["Application Containers"]
```

Docker는 컨테이너 이미지를 생성하고 실행하는 데 사용될 수 있다.

Kubernetes는 컨테이너화된 애플리케이션의 원하는 상태를 관리한다.

실제 컨테이너 실행은 Kubernetes Node의 Container Runtime이 담당한다.

따라서 Docker를 이용하여 이미지를 빌드했다고 해서 Kubernetes가 Docker Engine을 직접 사용해야 하는 것은 아니다.

이러한 구조를 이해하면 Docker와 Kubernetes의 역할을 명확하게 구분할 수 있다.

---

### 참고 소스 코드 및 공식 문서

컨테이너의 기본 구조와 실제 Dockerfile 구현을 함께 확인하려면 다음 GitHub Repository를 참고할 수 있다.

#### Fastcampus Kubernetes DevOps

[Fastcampus Kubernetes DevOps GitHub](https://github.com/orgs/Fastcampus-Kubernetes-Devops/repositories?utm_source=chatgpt.com)

조직의 Repository는 여러 Part로 구분되어 있다.

컨테이너와 Kubernetes 관련 예제를 확인할 수 있으며, Part_1의 `ch01`에는 `notepad01.txt`가 존재한다.

현재 확인되는 `ch01/notepad01.txt`는 간단한 제목만 포함하므로 이번 글의 실행 예제 대부분은 Docker 공식 문서를 기준으로 별도로 구성했다.

#### Docker 및 CI/CD 예제 Repository

[hylee-kevin/fastcampus GitHub](https://github.com/hylee-kevin/fastcampus/tree/main?utm_source=chatgpt.com)

이 Repository에는 Dockerfile과 Docker Compose, 컨테이너 기반 애플리케이션 관련 예제들이 존재한다.

특히 다음 파일은 앞서 설명한 Nginx 이미지 생성 예제와 직접 연결된다.

[ch02/Dockerfile 원본 코드](https://github.com/hylee-kevin/fastcampus/blob/main/ch02/Dockerfile?utm_source=chatgpt.com)

이번 글에서 사용한 Nginx Dockerfile은 해당 파일의 내용을 그대로 반영했다.

#### Docker 공식 문서

컨테이너 구조와 Linux Namespace, Cgroups, Docker Engine의 내부 동작은 Docker 공식 문서를 참고할 수 있다.

[Docker Container 개념](https://docs.docker.com/learn/content/what-is-a-container/?utm_source=chatgpt.com)

[Docker Engine Security](https://docs.docker.com/engine/security/?utm_source=chatgpt.com)

[Docker Image Build Best Practices](https://docs.docker.com/build/building/best-practices/?utm_source=chatgpt.com)

[Docker Storage와 Writable Layer](https://docs.docker.com/engine/storage/?utm_source=chatgpt.com)

---

### 정리

컨테이너 가상화는 운영체제 수준에서 애플리케이션의 실행 환경을 격리하는 기술이다.

일반적인 Linux 컨테이너는 호스트의 Linux Kernel을 공유하면서 독립적인 프로세스 실행 환경을 제공한다.

이러한 구조 때문에 컨테이너는 별도의 Guest OS Kernel을 부팅하지 않고 애플리케이션을 실행할 수 있다.

VM 가상화는 Hypervisor를 이용하여 가상 하드웨어를 제공하고, 각 가상 머신에서 독립적인 운영체제를 실행한다.

반면 컨테이너 가상화는 Linux Kernel의 Namespace와 Cgroups 등의 기능을 이용하여 프로세스 실행 환경을 격리한다.

Namespace는 프로세스가 바라보는 시스템 자원을 격리한다.

Cgroups는 CPU와 Memory 등의 자원 사용량을 관리한다.

Docker는 이러한 Linux Kernel의 기능을 활용하여 컨테이너를 생성하고 실행한다.

또한 Docker Image를 통해 애플리케이션과 실행에 필요한 라이브러리, 런타임, 설정 등을 패키징할 수 있다.

Docker Image는 읽기 전용 Layer를 기반으로 구성된다.

컨테이너는 이미지 위에 Writable Layer를 추가하여 실행할 수 있다.

따라서 하나의 이미지로 여러 컨테이너를 생성할 수 있으며, 각 컨테이너는 독립적인 실행 상태를 가질 수 있다.

또한 컨테이너를 삭제하면 Writable Layer가 제거되므로 중요한 데이터는 Volume이나 외부 저장소로 분리하는 것이 좋다.

이러한 구조를 이해하면 Docker가 단순히 애플리케이션을 실행하는 도구가 아니라 **애플리케이션의 실행 환경을 표준화하고 패키징하며 배포하는 데 활용할 수 있는 플랫폼**이라는 사실을 알 수 있다.

전체 흐름은 다음과 같이 정리할 수 있다.

```text
Application Source
       ↓
Dockerfile
       ↓
Docker Image
       ↓
Container Registry
       ↓
Container Runtime
       ↓
Linux Kernel
       ↓
Namespace / Cgroups
       ↓
Isolated Application Process
```

Docker를 이해할 때 가장 중요한 것은 컨테이너가 별도의 운영체제를 실행하는 작은 컴퓨터가 아니라는 사실이다.

**컨테이너는 Linux Kernel을 공유하면서 격리된 환경에서 실행되는 프로세스 또는 프로세스 그룹이다.**

이 개념을 이해하면 Docker Image와 Container의 관계뿐 아니라 Docker Network, Volume, Resource Management, Docker Compose, Kubernetes 등의 구조를 훨씬 쉽게 이해할 수 있다.

#### 한 줄 요약

> 컨테이너 가상화는 Linux Kernel의 Namespace와 Cgroups 등의 기능을 활용하여 애플리케이션을 격리된 프로세스로 실행하는 기술이다. VM과 달리 일반적인 Linux 컨테이너는 별도의 Guest OS Kernel을 부팅하지 않고 호스트의 Kernel을 공유한다. Docker는 이러한 기술을 기반으로 애플리케이션의 실행 환경을 이미지로 패키징하고, 컨테이너를 생성하고 실행하며 관리할 수 있도록 지원한다.

## 02. docker 컨테이너 가상화와 VM 가상화 비교

### Docker 컨테이너 가상화와 VM 가상화 비교

애플리케이션을 서버에 배포하려면 실행에 필요한 컴퓨팅 자원을 확보해야 한다.

대표적으로 CPU, Memory, Storage, Network가 필요하며, 애플리케이션이 사용할 운영체제와 런타임 환경도 구성해야 한다.

과거에는 물리 서버에 운영체제를 설치하고 애플리케이션을 직접 배포하는 방식이 일반적이었다.

하지만 하나의 물리 서버에서 여러 서비스를 실행하면 다음과 같은 문제가 발생할 수 있다.

- 애플리케이션마다 필요한 런타임 버전이 다를 수 있다.
- 하나의 애플리케이션에서 발생한 장애가 다른 애플리케이션에 영향을 줄 수 있다.
- 특정 애플리케이션만 독립적으로 자원을 확장하거나 관리하기 어렵다.
- 서버를 새로 구축할 때 운영체제와 실행 환경을 반복적으로 설정해야 한다.

이러한 문제를 해결하기 위해 발전한 기술 중 하나가 가상화(Virtualization)이다.

가상화는 물리적인 컴퓨팅 자원을 논리적으로 분리하여 여러 실행 환경을 구성할 수 있도록 지원한다.

대표적인 가상화 방식에는 **VM 기반 가상화와 컨테이너 기반 가상화**가 있다.

두 기술은 모두 애플리케이션의 실행 환경을 분리한다는 공통점이 있지만, 그 구조와 구현 방식에는 중요한 차이가 존재한다.

가장 핵심적인 차이는 다음과 같다.

**VM은 하드웨어를 가상화하고, 컨테이너는 운영체제 수준에서 프로세스 실행 환경을 격리한다.**

이 차이를 이해하려면 먼저 가상화 기술이 어떻게 발전했는지 살펴볼 필요가 있다.

---

### 가상화 기술의 발전 과정

컨테이너 기술은 Docker가 등장하면서 처음 만들어진 것이 아니다.

운영체제에서 실행되는 프로세스를 격리하고, 자원 사용량을 제어하는 기술은 오랜 시간에 걸쳐 발전해 왔다.

또한 서버 가상화 기술도 컨테이너와 별도로 발전하면서 현대적인 클라우드 인프라의 기반이 되었다.

#### 주요 가상화 기술의 발전

| 시기 | 기술 | 주요 특징 |
|---|---|---|
| 1979년 | `chroot` | 프로세스가 바라보는 루트 디렉터리 변경 |
| 1990년대 | VMware 등 가상화 기술 발전 | 물리 하드웨어를 논리적으로 분리 |
| 2000년 | FreeBSD Jail | 운영체제 수준의 격리 환경 제공 |
| 2000년대 | Xen, KVM 등 | 서버 가상화 기술 발전 |
| 2002년 이후 | Linux Namespace | 프로세스와 시스템 자원 격리 기능 발전 |
| 2007~2008년 | Cgroups | 프로세스 그룹별 자원 관리 |
| 2008년 | LXC | Linux Namespace와 Cgroups 기반 컨테이너 관리 |
| 2013년 | Docker 공개 | 컨테이너 이미지의 생성·배포·실행 방식 대중화 |
| 2014년 | Docker libcontainer | LXC 의존성을 줄이고 Linux Kernel 기능 직접 활용 |
| 2014년 | Kubernetes 공개 | 컨테이너 오케스트레이션 기술 발전 |
| 2015년 이후 | OCI, runc, containerd | 컨테이너 이미지와 실행 환경의 표준화 |

이러한 흐름에서 중요한 점은 **Linux Kernel의 격리 기능이 먼저 발전했고, Docker가 이를 개발자가 쉽게 활용할 수 있는 플랫폼으로 만들었다는 것**이다.

Docker가 등장하기 전에도 LXC 등의 기술을 사용하여 컨테이너 환경을 구성할 수 있었다.

하지만 초기 컨테이너 기술은 설정과 관리가 비교적 복잡했다.

예를 들어 프로세스를 격리하려면 파일 시스템과 네트워크, 사용자 권한, CPU 및 Memory 제한 등을 각각 설정해야 했다.

Docker는 이러한 작업을 이미지와 명령어 중심으로 추상화했다.

```bash
docker run nginx
```

이제 개발자는 하나의 명령어로 필요한 이미지를 다운로드하고, 격리된 환경에서 애플리케이션을 실행할 수 있다.

물론 내부적으로는 다양한 작업이 수행된다.

Docker Engine은 이미지 파일 시스템을 준비하고, 네트워크와 프로세스 환경을 구성한 다음, Linux Kernel의 기능을 이용하여 애플리케이션을 실행한다.

따라서 Docker의 중요한 가치는 컨테이너 기술을 처음 발명했다는 것이 아니라 **기존의 격리 기술을 애플리케이션 중심의 개발·배포 플랫폼으로 발전시켰다는 것**에 있다.

---

### 가상화(Virtualization)란?

가상화는 물리적인 하드웨어 자원을 논리적인 자원으로 추상화하는 기술이다.

예를 들어 하나의 물리 서버에 다음과 같은 자원이 있다고 가정하자.

```text
Physical Server
├── CPU: 16 Core
├── Memory: 64GB
├── Storage: 2TB
└── Network Interface
```

하나의 애플리케이션이 이 서버의 모든 자원을 사용하지 않는다면 남는 자원이 발생할 수 있다.

또한 여러 애플리케이션을 직접 설치하면 실행 환경과 자원 관리가 복잡해질 수 있다.

가상화를 이용하면 이러한 물리 자원을 여러 실행 환경에 나누어 제공할 수 있다.

```mermaid
flowchart TD
    A["Physical Server"] --> B["Virtualization Layer"]

    B --> C["Environment A"]
    B --> D["Environment B"]
    B --> E["Environment C"]

    C --> F["Application A"]
    D --> G["Application B"]
    E --> H["Application C"]
```

가상화는 서버에만 적용되는 개념은 아니다.

대표적으로 다음 영역에서 사용된다.

| 가상화 영역 | 설명 |
|---|---|
| Server Virtualization | 물리 서버를 여러 가상 서버로 분리 |
| Storage Virtualization | 여러 저장 장치를 논리적으로 통합하거나 분리 |
| Network Virtualization | 가상 네트워크와 가상 네트워크 장치 구성 |
| Desktop Virtualization | 사용자별 가상 데스크톱 제공 |
| Application Virtualization | 애플리케이션 실행 환경의 분리 및 추상화 |
| Container Virtualization | 운영체제 수준에서 프로세스 실행 환경 격리 |

이러한 가상화 기술의 공통적인 목적은 물리 자원을 효율적으로 활용하고, 서로 다른 실행 환경을 독립적으로 관리할 수 있도록 하는 것이다.

이번에는 이 중 VM 가상화와 Docker 컨테이너 가상화를 비교해 보자.

---

### VM 가상화란?

VM은 Virtual Machine의 약자이다.

VM 가상화는 물리 서버의 하드웨어를 가상화하여 여러 개의 독립적인 가상 컴퓨터를 생성하는 기술이다.

각 VM은 가상의 CPU, Memory, Disk, Network Interface 등을 제공받는다.

그리고 각 VM 내부에서는 별도의 운영체제를 실행한다.

예를 들어 하나의 서버에 Ubuntu VM을 세 개 생성할 수 있다.

```text
Physical Server
├── Ubuntu VM 1
│   └── Spring Boot Application
│
├── Ubuntu VM 2
│   └── Nginx
│
└── Ubuntu VM 3
    └── PostgreSQL
```

각 VM은 서로 다른 운영체제 인스턴스를 가진다.

따라서 VM 1에 설치된 Java Runtime을 변경하더라도 VM 2의 실행 환경이 자동으로 변경되지는 않는다.

또한 각 VM에 독립적인 CPU와 Memory 할당 정책을 적용할 수 있다.

이러한 VM 환경을 제공하기 위해 사용되는 핵심 기술이 **Hypervisor**이다.

---

### Hypervisor란?

Hypervisor는 물리 하드웨어를 가상화하고 여러 Virtual Machine의 실행을 관리하는 소프트웨어 계층이다.

Hypervisor는 VM에 가상 하드웨어를 제공한다.

대표적으로 다음과 같은 자원을 관리한다.

- vCPU
- Virtual Memory
- Virtual Disk
- Virtual Network Interface
- Virtual Device

VM은 이러한 가상 하드웨어를 실제 컴퓨터의 하드웨어처럼 인식할 수 있다.

전체적인 구조를 살펴보자.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Hypervisor"]

    B --> C["Virtual Machine A"]
    B --> D["Virtual Machine B"]

    C --> E["Guest OS A"]
    D --> F["Guest OS B"]

    E --> G["Application A"]
    F --> H["Application B"]
```

VM에서는 각 Guest OS가 독립적인 Kernel을 실행한다.

따라서 물리 서버에서 하나의 Kernel만 실행되는 것이 아니라 VM별로 각각의 Kernel이 존재한다.

이러한 점이 컨테이너와 구별되는 중요한 특징이다.

#### Hypervisor의 종류

Hypervisor는 일반적으로 Type 1과 Type 2로 구분한다.

| 구분 | Type 1 | Type 2 |
|---|---|---|
| 구조 | 하드웨어 위에서 직접 실행 | 호스트 운영체제 위에서 실행 |
| 특징 | 서버 가상화에 적합 | 개인 개발 및 테스트 환경에 적합 |
| 대표 기술 | VMware ESXi, Xen 등 | VirtualBox, VMware Workstation 등 |
| 활용 | 데이터센터, 클라우드 | 개발 환경, 가상 OS 테스트 |

Type 1 Hypervisor는 물리 하드웨어 위에서 직접 가상 머신을 관리하는 구조이다.

반면 Type 2 Hypervisor는 일반적인 호스트 운영체제 위에서 실행되는 형태이다.

예를 들어 개인 PC에 VirtualBox를 설치하고 Ubuntu VM을 실행한다면 다음과 같은 구조로 이해할 수 있다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Host Operating System"]

    B --> C["VirtualBox"]

    C --> D["Ubuntu VM"]

    D --> E["Ubuntu Kernel"]

    E --> F["Application"]
```

여기서 Ubuntu VM은 별도의 운영체제 Kernel을 실행한다.

따라서 호스트 운영체제와 VM 내부의 운영체제는 서로 다른 Kernel을 사용한다.

---

### 컨테이너 가상화란?

컨테이너 가상화는 VM과 달리 일반적으로 하드웨어를 가상화하지 않는다.

대신 운영체제에서 실행되는 프로세스의 환경을 격리한다.

Linux 컨테이너는 Linux Kernel을 공유하면서 서로 다른 애플리케이션을 실행할 수 있다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Host Operating System"]

    B --> C["Linux Kernel"]

    C --> D["Container Runtime"]

    D --> E["Container A"]
    D --> F["Container B"]
    D --> G["Container C"]

    E --> H["Nginx"]
    F --> I["Spring Boot"]
    G --> J["Redis"]
```

여기서 각 컨테이너는 별도의 Guest OS Kernel을 실행하지 않는다.

Nginx, Spring Boot, Redis는 모두 호스트의 Linux Kernel을 사용한다.

하지만 각 컨테이너는 독립적인 실행 환경을 가진 것처럼 동작한다.

예를 들어 Nginx 컨테이너에서는 Nginx 프로세스가 실행된다.

Spring Boot 컨테이너에서는 Java 프로세스가 실행된다.

Redis 컨테이너에서는 Redis 프로세스가 실행된다.

이러한 프로세스들은 각각의 Namespace와 파일 시스템, 네트워크 구성을 사용할 수 있다.

즉 **컨테이너는 Linux Kernel을 공유하지만 프로세스가 바라보는 실행 환경은 분리할 수 있는 구조**이다.

---

### VM과 Docker 컨테이너의 아키텍처 비교

VM과 컨테이너의 차이를 가장 명확하게 이해하는 방법은 전체 아키텍처를 비교하는 것이다.

#### 일반적인 물리 서버

먼저 가상화가 없는 물리 서버를 생각해보자.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Host OS"]

    B --> C["Application A"]
    B --> D["Application B"]
    B --> E["Application C"]
```

모든 애플리케이션이 동일한 운영체제 환경에서 실행된다.

애플리케이션마다 서로 다른 런타임을 사용할 수는 있지만 OS 환경을 공유한다.

#### VM 기반 가상화

VM 환경에서는 Hypervisor가 가상 하드웨어를 제공한다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Hypervisor"]

    B --> C["VM 1"]
    B --> D["VM 2"]
    B --> E["VM 3"]

    C --> F["Guest OS + Kernel"]
    D --> G["Guest OS + Kernel"]
    E --> H["Guest OS + Kernel"]

    F --> I["Application A"]
    G --> J["Application B"]
    H --> K["Application C"]
```

각 VM에서는 독립적인 Guest OS를 실행한다.

따라서 VM이 세 개라면 일반적으로 세 개의 Guest OS 인스턴스가 존재한다.

#### Docker 컨테이너 기반 가상화

Docker에서는 하나의 Linux Kernel을 공유한다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Host OS"]

    B --> C["Shared Linux Kernel"]

    C --> D["Docker Engine"]

    D --> E["Container A"]
    D --> F["Container B"]
    D --> G["Container C"]

    E --> H["Application A"]
    F --> I["Application B"]
    G --> J["Application C"]
```

컨테이너별로 별도의 Guest OS Kernel을 실행하지 않는다.

대신 애플리케이션에 필요한 라이브러리와 Runtime 등을 이미지에 포함하여 사용한다.

이러한 구조적 차이가 실행 시간과 이미지 크기, 자원 사용량 등의 차이로 이어진다.

---

### VM 가상화와 컨테이너 가상화의 주요 차이

두 기술을 비교하면 다음과 같다.

| 비교 항목 | VM 가상화 | Docker 컨테이너 가상화 |
|---|---|---|
| 가상화 대상 | 하드웨어 | 운영체제 수준의 실행 환경 |
| 핵심 기술 | Hypervisor | Namespace, Cgroups 등 |
| 실행 단위 | Virtual Machine | Container |
| 운영체제 | Guest OS 실행 | 호스트 Kernel 공유 |
| Kernel | VM별 독립 Kernel | 일반적으로 공유 Kernel |
| 실행 방식 | Guest OS 부팅 | 프로세스 실행 |
| 실행 준비 시간 | OS 부팅 비용 발생 | 별도 Guest OS 부팅 불필요 |
| 이미지 크기 | OS 전체를 포함할 수 있음 | 필요한 파일만 패키징 가능 |
| 자원 오버헤드 | Guest OS 자원 사용 | Guest OS Kernel 실행 비용 없음 |
| 격리 경계 | Hypervisor 기반 | Kernel 격리 기능 기반 |
| OS 호환성 | 다른 OS Kernel 실행 가능 | 공유 Kernel과 호환되어야 함 |
| 주요 사용 환경 | 서버 가상화, 클라우드 VM | 애플리케이션 배포 및 실행 |
| 배포 단위 | VM Image | Container Image |
| 대표 기술 | VMware, KVM, VirtualBox | Docker, containerd 기반 환경 |

이 표에서 특히 중요한 부분은 Kernel과 실행 방식이다.

VM은 가상 컴퓨터를 생성하고 해당 컴퓨터에서 운영체제를 실행한다.

컨테이너는 이미 실행 중인 Linux Kernel 위에서 애플리케이션 프로세스를 실행한다.

따라서 컨테이너는 일반적으로 VM보다 가볍게 실행 환경을 구성할 수 있다.

하지만 이것이 VM보다 컨테이너가 모든 상황에서 우수하다는 의미는 아니다.

두 기술은 서로 다른 격리 요구사항과 운영 목적을 가지고 있다.

---

### VM은 Boot, 컨테이너는 Run

VM과 컨테이너를 비교할 때 자주 사용하는 표현이 있다.

**VM은 Boot하고, 컨테이너는 Run한다.**

이 표현은 두 기술의 실행 구조를 이해하는 데 도움이 된다.

#### VM의 부팅 과정

일반적인 VM을 처음 실행하면 Guest OS를 부팅해야 한다.

개념적으로 다음과 같은 과정을 거친다.

```text
Virtual Machine Start
        ↓
Virtual Firmware
        ↓
Bootloader
        ↓
Guest OS Kernel Loading
        ↓
System Initialization
        ↓
System Services
        ↓
Application Start
```

VM에서는 별도의 운영체제 Kernel을 초기화한다.

또한 시스템 서비스와 필요한 프로세스를 실행해야 한다.

따라서 애플리케이션을 실행하기 전에 운영체제 초기화 과정이 필요하다.

물론 VM의 종류와 부팅 방식, Snapshot, Resume 기능 등에 따라 실제 시작 시간은 달라질 수 있다.

#### Docker 컨테이너의 실행 과정

Docker에서는 일반적으로 이미 실행 중인 Linux Kernel을 활용한다.

```text
docker run
    ↓
Docker Engine
    ↓
Container Runtime
    ↓
Container Execution Environment
    ↓
Application Process Start
```

이 과정에서는 별도의 Guest OS Kernel을 부팅하지 않는다.

따라서 운영체제 부팅에 필요한 작업을 생략할 수 있다.

하지만 컨테이너 시작 시간이 항상 몇 초 이내라고 보장되는 것은 아니다.

예를 들어 다음 상황에서는 컨테이너 실행에 시간이 더 필요할 수 있다.

- 이미지가 로컬에 없어 다운로드해야 하는 경우
- 컨테이너 시작 시 대량의 초기화 작업이 수행되는 경우
- 애플리케이션 자체의 시작 시간이 긴 경우
- 외부 Database 연결을 기다리는 경우
- CPU 또는 Memory 자원이 부족한 경우

특히 Spring Boot 애플리케이션은 JVM 초기화와 Spring Context 생성, Bean 초기화 등의 작업을 수행해야 한다.

따라서 컨테이너 자체의 생성 시간과 애플리케이션이 요청을 처리할 수 있는 상태가 되는 시간은 구분해야 한다.

---

### 컨테이너는 어떻게 Kernel을 공유할 수 있을까?

일반적인 Linux 시스템에서는 여러 애플리케이션이 동일한 Kernel을 사용한다.

예를 들어 하나의 서버에서 다음 프로세스들이 실행되고 있다고 가정하자.

```text
Linux Host
├── Nginx Process
├── Java Process
├── Redis Process
└── PostgreSQL Process
```

각 프로세스는 System Call을 통해 Linux Kernel의 기능을 이용한다.

```mermaid
flowchart TD
    A["User Space"] --> B["Nginx"]
    A --> C["Java"]
    A --> D["Redis"]

    B --> E["System Call Interface"]
    C --> E
    D --> E

    E --> F["Linux Kernel"]

    F --> G["CPU Scheduler"]
    F --> H["Memory Management"]
    F --> I["Network Stack"]
    F --> J["File System"]
```

컨테이너에서도 이러한 원리는 동일하다.

차이점은 프로세스의 실행 환경이 격리된다는 것이다.

Docker는 Linux Kernel에서 제공하는 Namespace와 Cgroups 등의 기능을 활용한다.

Namespace는 프로세스가 바라보는 시스템 자원을 분리한다.

Cgroups는 프로세스가 사용할 수 있는 자원을 관리한다.

따라서 동일한 Kernel을 사용하면서도 서로 다른 실행 환경을 구성할 수 있다.

---

### Linux Namespace의 역할

Namespace는 프로세스가 시스템 자원을 독립적으로 사용하는 것처럼 보이도록 격리하는 기술이다.

대표적인 Namespace는 다음과 같다.

| Namespace | 격리 대상 |
|---|---|
| PID | 프로세스 ID 공간 |
| NET | 네트워크 인터페이스, IP, Routing 등 |
| MNT | 파일 시스템 Mount 정보 |
| UTS | Hostname, Domain Name |
| IPC | 프로세스 간 통신 자원 |
| USER | 사용자 및 그룹 ID Mapping |
| CGROUP | Cgroup 계층 정보에 대한 표시 범위 |
| TIME | 일부 시스템 시간 관련 정보 |

예를 들어 PID Namespace를 이용하면 각 컨테이너 내부에서 PID 1을 사용할 수 있다.

```text
Host Linux
├── PID 1000: Container A Main Process
└── PID 2000: Container B Main Process
```

하지만 각 컨테이너 내부에서는 다음과 같이 보일 수 있다.

```text
Container A
└── PID 1: Nginx
```

```text
Container B
└── PID 1: Java
```

호스트에서는 서로 다른 PID를 가진 프로세스들이지만 컨테이너 내부에서는 각각 PID 1로 보이는 것이다.

이것이 PID Namespace의 격리 기능이다.

다만 Namespace는 모든 자원을 완전히 분리하는 보안 경계가 아니다.

설정에 따라 Namespace를 공유할 수도 있으며, 파일 시스템이나 네트워크를 외부와 연결할 수도 있다.

따라서 실제 운영 환경에서는 Namespace뿐 아니라 권한 및 보안 설정도 함께 고려해야 한다.

---

### chroot와 Namespace의 차이

컨테이너 기술의 발전 과정에서 자주 등장하는 기능이 `chroot`이다.

`chroot`는 Change Root Directory를 의미한다.

프로세스가 바라보는 파일 시스템의 루트 디렉터리를 변경하는 기능이다.

예를 들어 일반적인 Linux 파일 시스템은 다음과 같다.

```text
/
├── bin/
├── etc/
├── home/
├── usr/
└── var/
```

특정 프로세스의 루트 디렉터리를 `/sandbox`로 변경하면 해당 프로세스에서는 `/sandbox`를 `/`처럼 사용할 수 있다.

```text
Host File System
/
└── sandbox/
    ├── bin/
    ├── etc/
    └── usr/
```

하지만 여기서 중요한 점이 있다.

**chroot 자체는 새로운 PID Namespace를 생성하지 않는다.**

따라서 `chroot`를 실행한다고 해서 새로운 PID 1이 생성되는 것은 아니다.

`chroot`가 변경하는 것은 파일 시스템 경로 해석의 기준이 되는 루트 디렉터리이다.

반면 PID Namespace는 프로세스 ID 공간을 격리한다.

| 기술 | 역할 |
|---|---|
| `chroot` | 프로세스의 루트 디렉터리 변경 |
| PID Namespace | 프로세스 ID 공간 격리 |
| Mount Namespace | Mount 정보 격리 |
| Cgroups | 프로세스 그룹의 자원 사용량 관리 |

또한 `chroot`만으로 완전한 보안 격리를 제공할 수는 없다.

Linux의 `chroot(2)` 문서에서도 이를 완전한 보안 메커니즘으로 간주해서는 안 된다고 설명한다.

따라서 현대적인 컨테이너는 단일 `chroot` 기능만 사용하는 것이 아니라 여러 Linux Kernel 기능을 결합하여 격리 환경을 구성한다.

---

### Linux Cgroups의 역할

Cgroups는 Control Groups의 약자이다.

프로세스 그룹의 CPU, Memory, I/O 등의 자원 사용량을 관리하는 Linux Kernel 기능이다.

예를 들어 하나의 서버에서 Spring Boot와 Redis를 실행한다고 가정하자.

두 애플리케이션을 컨테이너로 실행하더라도 CPU와 Memory는 동일한 물리 서버의 자원을 사용한다.

```mermaid
flowchart TD
    A["Physical Server"] --> B["Linux Kernel"]

    B --> C["Cgroups"]

    C --> D["Spring Boot Container"]
    C --> E["Redis Container"]

    D --> F["CPU: 1 Core"]
    D --> G["Memory: 512MiB"]

    E --> H["CPU: 0.5 Core"]
    E --> I["Memory: 256MiB"]
```

Cgroups를 이용하면 각 프로세스 그룹의 자원 사용량을 제한할 수 있다.

예를 들어 Docker CLI에서는 다음과 같은 옵션을 제공한다.

```bash
docker run -d \
  --name limited-nginx \
  --cpus="0.5" \
  --memory="256m" \
  nginx:stable-alpine
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `--cpus="0.5"` | CPU 0.5개에 해당하는 사용량 제한 |
| `--memory="256m"` | 메모리 사용량 제한 |
| `--name` | 컨테이너 이름 |
| `-d` | 백그라운드 실행 |

실제 Docker Engine은 이러한 설정을 Linux의 자원 관리 기능과 연결한다.

CPU 사용량이 제한을 초과하면 CPU 실행 시간이 조절될 수 있다.

반면 메모리 사용량이 제한을 초과하면 OOM이 발생할 수 있다.

이러한 차이를 이해해야 애플리케이션에 적절한 자원을 할당할 수 있다.

---

### Docker는 LXC에서 어떻게 발전했을까?

초기 Docker는 Linux Container 기술인 LXC를 활용했다.

LXC는 Linux Namespace와 Cgroups 등의 기능을 활용하여 컨테이너를 생성하고 관리하는 기술이다.

Docker가 등장하기 전에도 LXC를 이용하면 격리된 Linux 실행 환경을 구성할 수 있었다.

하지만 LXC를 직접 사용하려면 컨테이너의 설정과 실행 환경을 비교적 상세하게 관리해야 했다.

Docker는 이러한 작업을 이미지와 CLI 중심으로 추상화했다.

이후 Docker는 LXC에 의존하는 대신 Linux Kernel의 컨테이너 기능을 직접 활용하는 방향으로 발전했다.

#### Docker 실행 기술의 발전

```mermaid
flowchart TD
    A["Linux Kernel"] --> B["Namespaces / Cgroups"]

    B --> C["LXC"]

    C --> D["Early Docker"]

    D --> E["libcontainer"]

    E --> F["OCI Runtime: runc"]

    F --> G["containerd"]

    G --> H["Modern Docker Engine"]
```

이 그림은 기술의 발전 방향을 개념적으로 표현한 것이다.

실제 실행 구조에서는 `containerd`가 `runc` 등의 OCI Runtime을 호출하는 관계이며, 위 그림처럼 모든 구성 요소가 단순하게 교체되는 것은 아니다.

초기 Docker는 LXC를 활용했다.

2014년 Docker 0.9에서는 `libcontainer` 기반 실행 드라이버가 도입되었다.

이후 OCI 표준화와 함께 `runc` 등의 실행 기술이 발전했다.

현재 Docker Engine은 `containerd`와 OCI Runtime 등을 이용하여 컨테이너를 실행할 수 있다.

여기서 중요한 것은 구현에 사용되는 컴포넌트가 변화했더라도 **Linux Kernel의 격리 기능을 활용한다는 기본 원리는 유지되었다는 점**이다.

---

### Docker Engine의 내부 아키텍처

현재 Docker Engine의 주요 구성 요소를 살펴보자.

Docker를 사용하면서 일반적으로 가장 많이 접하는 명령어는 다음과 같다.

```bash
docker run
```

하지만 이 명령어를 실행한다고 해서 Docker CLI가 직접 Linux Kernel에 컨테이너를 생성하는 것은 아니다.

내부적으로 여러 구성 요소가 협력한다.

대표적인 구성 요소는 다음과 같다.

| 구성 요소 | 역할 |
|---|---|
| Docker CLI | 사용자 명령어 전달 |
| Docker API | Docker Client와 Daemon 사이의 인터페이스 |
| dockerd | Docker 객체와 실행 환경 관리 |
| containerd | 컨테이너 생명주기 관리 |
| containerd-shim | 실행 중인 컨테이너 프로세스 관리 지원 |
| runc | OCI 규격에 따라 컨테이너 생성 및 시작 |
| Linux Kernel | 실제 프로세스 실행과 Namespace, Cgroups 처리 |

전체 구조는 다음과 같다.

```mermaid
flowchart TD
    A["Docker CLI"] --> B["Docker Engine API"]

    B --> C["dockerd"]

    C --> D["containerd"]

    D --> E["containerd-shim"]

    E --> F["runc"]

    F --> G["Linux Kernel"]

    G --> H["Namespaces"]
    G --> I["Cgroups"]
    G --> J["Filesystem"]
    G --> K["Networking"]

    H --> L["Container Process"]
    I --> L
    J --> L
    K --> L
```

실제 구현에서는 Docker Engine 버전과 런타임 설정에 따라 세부 구성과 프로세스의 호출 관계가 달라질 수 있다.

위 그림은 일반적인 Linux Docker Engine의 컨테이너 실행 경로를 이해하기 위한 구조이다.

이제 각 구성 요소가 어떤 역할을 수행하는지 살펴보자.

---

### Docker CLI

Docker CLI는 사용자가 Docker Engine에 명령을 전달하기 위한 Client이다.

대표적으로 다음 명령어를 사용한다.

```bash
docker run nginx
```

```bash
docker ps
```

```bash
docker image ls
```

```bash
docker network ls
```

Docker CLI는 이러한 명령어를 해석하여 Docker Engine API에 요청을 전달한다.

일반적인 Linux 환경에서는 Unix Domain Socket을 이용하여 Docker Daemon과 통신할 수 있다.

대표적인 Socket 경로는 다음과 같다.

```text
/var/run/docker.sock
```

다만 Rootless Docker나 Docker Desktop, Remote Docker Context를 사용하는 환경에서는 실제 연결 경로가 달라질 수 있다.

중요한 점은 `docker.sock`이 Linux Kernel과 직접 통신하는 Socket이 아니라 **Docker Client가 Docker Daemon API에 접근하기 위한 인터페이스**라는 사실이다.

---

### Docker Daemon: dockerd

`dockerd`는 Docker Engine의 주요 관리 프로세스이다.

Docker Daemon은 Docker API 요청을 처리하고 다양한 Docker 객체를 관리한다.

대표적인 관리 대상은 다음과 같다.

- Container
- Image
- Network
- Volume
- Docker Service
- Logging
- Runtime 설정

예를 들어 사용자가 다음 명령어를 실행한다고 가정하자.

```bash
docker run -d nginx
```

Docker CLI는 요청을 Docker Daemon에 전달한다.

Docker Daemon은 필요한 이미지가 존재하는지 확인한다.

이미지가 없다면 Registry에서 다운로드할 수 있다.

그다음 컨테이너의 실행 설정을 준비하고 하위 런타임을 이용하여 컨테이너를 실행한다.

Docker Daemon 자체가 모든 저수준 실행 작업을 직접 수행하는 것은 아니다.

컨테이너 실행과 관련된 일부 작업은 `containerd`, `runc` 등의 구성 요소에 위임한다.

---

### containerd

`containerd`는 컨테이너의 생명주기를 관리하는 런타임이다.

대표적으로 다음 기능과 관련된다.

- Container 생성
- Container 시작
- Container 종료
- Container 삭제
- Container 상태 관리
- Container Image 관리

Docker Engine은 containerd를 통해 컨테이너의 실행을 관리할 수 있다.

containerd는 Docker에만 종속된 기술이 아니다.

다른 컨테이너 플랫폼에서도 사용할 수 있는 독립적인 프로젝트이다.

예를 들어 Kubernetes에서도 containerd를 Container Runtime으로 사용할 수 있다.

다만 Kubernetes가 containerd를 사용하는 것과 Docker Engine이 containerd를 사용하는 것은 상위 관리 인터페이스가 다르다.

Docker Engine은 Docker API를 제공한다.

Kubernetes는 CRI(Container Runtime Interface)를 통해 호환되는 컨테이너 런타임과 통신할 수 있다.

---

### containerd-shim

`containerd-shim`은 containerd와 실제 컨테이너 프로세스 사이에서 동작하는 구성 요소이다.

컨테이너의 실행 상태를 관리하고 표준 입출력 및 종료 상태 등의 처리를 지원한다.

중요한 역할 중 하나는 컨테이너를 실행한 이후에도 컨테이너 프로세스의 생명주기를 관리할 수 있도록 지원하는 것이다.

예를 들어 `runc`는 컨테이너를 생성하고 시작한 뒤 종료될 수 있다.

하지만 컨테이너 내부의 애플리케이션은 계속 실행된다.

이러한 구조에서 shim은 컨테이너의 실행 상태를 관리하는 역할을 수행한다.

---

### runc

`runc`는 OCI Runtime Specification을 기반으로 컨테이너를 생성하고 실행하는 저수준 런타임이다.

대표적으로 다음 작업과 관련된다.

- Container Namespace 구성
- Cgroups 설정
- Root Filesystem 구성
- Container Process 실행
- OCI Runtime 설정 처리

`runc`는 Linux Kernel의 기능을 이용하여 실제 컨테이너 실행 환경을 구성한다.

따라서 Docker CLI에서 단순하게 보이는 `docker run` 명령어는 내부적으로 여러 단계의 실행 작업을 거치게 된다.

---

### docker run 명령어의 내부 동작 과정

이제 실제 컨테이너 실행 흐름을 순서대로 살펴보자.

다음 명령어를 실행한다고 가정한다.

```bash
docker run -d \
  --name my-nginx \
  nginx:stable-alpine
```

내부에서는 개념적으로 다음 과정이 수행된다.

```mermaid
sequenceDiagram
    participant User as User
    participant CLI as Docker CLI
    participant Daemon as dockerd
    participant Containerd as containerd
    participant Shim as containerd-shim
    participant Runtime as runc
    participant Kernel as Linux Kernel

    User->>CLI: docker run nginx

    CLI->>Daemon: Docker API Request

    Daemon->>Daemon: Image 및 실행 설정 확인

    Daemon->>Containerd: Container 생성 요청

    Containerd->>Shim: Container 실행 준비

    Shim->>Runtime: OCI Container 실행

    Runtime->>Kernel: Namespace / Cgroups 설정

    Kernel-->>Runtime: 실행 환경 구성

    Runtime->>Kernel: Application Process 시작

    Kernel-->>Shim: Container Process 실행

    Shim-->>Containerd: 실행 상태 전달

    Containerd-->>Daemon: Container 상태 전달

    Daemon-->>CLI: Container ID 반환
```

이 흐름에서 중요한 점을 정리해보자.

첫째, 사용자는 Docker CLI를 통해 명령어를 실행한다.

둘째, Docker CLI는 Docker Daemon에 API 요청을 전달한다.

셋째, Docker Daemon은 이미지와 컨테이너 실행 설정을 관리한다.

넷째, containerd와 하위 Runtime이 컨테이너 실행을 처리한다.

다섯째, 실제 프로세스의 실행과 격리는 Linux Kernel에서 이루어진다.

이러한 구조 때문에 Docker는 Linux Kernel의 기능을 직접 구현하지 않고도 컨테이너를 관리할 수 있다.

---

### Docker Engine이 제공하는 주요 기능

Docker Engine은 단순히 컨테이너를 실행하는 역할만 수행하지 않는다.

Docker Daemon은 컨테이너 실행을 중심으로 여러 관리 기능을 제공한다.

| 기능 | 설명 |
|---|---|
| Container Management | 컨테이너 생성, 실행, 중지, 삭제 |
| Image Management | 이미지 다운로드, 저장 및 관리 |
| Network Management | Bridge, Overlay 등의 네트워크 구성 |
| Volume Management | 컨테이너 데이터 저장소 관리 |
| Logging | 컨테이너 표준 출력 및 오류 로그 관리 |
| Build | BuildKit 등을 이용한 이미지 빌드 |
| Swarm | Docker Swarm 기반 서비스 관리 |
| Resource Management | CPU 및 Memory 제한 설정 |
| Security | Capabilities, Seccomp 등 보안 기능 연계 |

각 기능을 간단하게 살펴보자.

#### Image Management

Docker는 이미지를 다운로드하고 로컬 저장소에 관리한다.

```bash
docker image ls
```

#### Network Management

Docker는 사용자 정의 네트워크를 생성할 수 있다.

```bash
docker network create my-network
```

#### Volume Management

Docker는 컨테이너와 별도로 데이터를 저장할 수 있는 Volume을 제공한다.

```bash
docker volume create my-volume
```

#### Container Logging

컨테이너의 표준 출력과 표준 오류를 조회할 수 있다.

```bash
docker logs my-nginx
```

#### Image Build

Dockerfile을 이용하여 이미지를 생성할 수 있다.

```bash
docker build -t myapp:1.0.0 .
```

현재 Docker에서는 일반적으로 Buildx와 BuildKit을 활용하여 이미지 빌드를 수행한다.

즉 Docker Engine은 컨테이너 실행뿐 아니라 이미지의 생성과 저장, 네트워크, 볼륨, 로그 등 컨테이너 운영에 필요한 다양한 기능을 제공한다.

---

### Docker의 이미지 저장 방식 변화

Docker의 이미지 저장 구조는 버전에 따라 달라질 수 있다.

기존 Docker Engine에서는 `overlay2`와 같은 Storage Driver를 사용하여 이미지와 컨테이너 파일 시스템을 관리하는 방식이 널리 사용되었다.

하지만 현재는 containerd 기반 이미지 저장 방식이 도입되어 사용되고 있다.

특히 **Docker Engine 29.0 이상을 새로 설치한 환경에서는 containerd image store가 기본 저장 방식**이다.

반면 이전 버전에서 업그레이드한 환경은 기존 Storage Driver를 계속 사용할 수 있다.

따라서 Docker의 실제 저장 방식을 설명할 때는 버전을 함께 고려해야 한다.

| 구분 | 기존 Storage Driver 기반 | containerd Image Store 기반 |
|---|---|---|
| 이미지 저장 | Docker Storage Driver | containerd Image Store |
| 주요 기술 | overlay2 등 | containerd Snapshotter |
| 이미지 관리 | Docker의 기존 이미지 저장 구조 | containerd 기반 관리 |
| 적용 환경 | 기존 Docker Engine 및 일부 설정 | Docker Engine 29 신규 설치 등 |

현재 환경에서 Storage Driver 관련 정보를 확인하려면 다음 명령어를 사용할 수 있다.

```bash
docker info
```

출력 내용에서 Storage Driver와 containerd Image Store 관련 정보를 확인할 수 있다.

실제 저장 방식은 Docker Engine의 버전과 설치 형태에 따라 달라진다.

따라서 특정 버전의 동작을 모든 Docker 환경에 동일하게 적용해서는 안 된다.

---

### Docker Content Trust와 이미지 보안

Docker는 컨테이너 이미지의 신뢰성을 검증하기 위한 기술도 제공해 왔다.

대표적인 기능 중 하나가 Docker Content Trust(DCT)이다.

Docker Content Trust는 이미지 서명을 통해 배포자의 신원과 이미지의 무결성을 검증하는 데 사용되었다.

하지만 현재는 버전과 서비스 지원 상태를 주의해서 구분해야 한다.

Docker 공식 문서에 따르면 기존 Docker Content Trust와 Docker Hub의 Notary v1 서비스는 종료 절차를 거쳤으며, **Notary v1 서비스는 2026년 12월 8일 종료되었다.**

따라서 새로운 시스템을 구축하면서 기존 DCT 기반 구성을 그대로 사용하는 것은 적절하지 않을 수 있다.

현재는 Sigstore/Cosign, Notation 등과 같은 대안을 검토할 수 있다.

여기서 중요한 것은 이미지 저장소와 이미지 신뢰성 검증이 서로 다른 문제라는 사실이다.

Registry는 이미지를 저장하고 배포한다.

이미지 서명 및 검증 기술은 이미지의 출처와 무결성을 확인하는 데 사용한다.

따라서 운영 환경에서는 두 기능을 함께 고려해야 한다.

---

### Docker 컨테이너와 VM의 자원 사용량 비교

VM과 컨테이너는 모두 CPU와 Memory를 사용한다.

하지만 자원을 사용하는 방식에는 차이가 있다.

#### VM의 자원 사용

VM은 Guest OS를 실행한다.

따라서 실제 애플리케이션이 사용하는 자원 외에도 운영체제를 유지하기 위한 자원이 필요하다.

예를 들어 Ubuntu VM을 실행하면 Kernel과 시스템 서비스, 백그라운드 프로세스 등이 자원을 사용한다.

```text
Virtual Machine
├── Guest OS Kernel
├── System Services
├── Background Processes
├── Runtime
└── Application
```

#### 컨테이너의 자원 사용

컨테이너에서는 일반적으로 별도의 Guest OS Kernel을 실행하지 않는다.

따라서 VM과 비교했을 때 Guest OS의 실행 비용을 줄일 수 있다.

```text
Docker Container
├── Application Runtime
├── Required Libraries
└── Application Process
```

다만 컨테이너에서도 파일 시스템, 네트워크, 런타임 및 프로세스 실행을 위한 자원이 필요하다.

따라서 컨테이너의 자원 사용량이 반드시 매우 작다고 단정할 수는 없다.

예를 들어 JVM 기반 애플리케이션을 컨테이너에서 실행한다면 Java Heap, Thread Stack, Metaspace, Native Memory 등이 필요하다.

이러한 자원 사용량은 Docker를 사용한다고 해서 자동으로 감소하지 않는다.

---

### VM과 컨테이너의 격리 수준 비교

VM과 컨테이너는 모두 서로 다른 실행 환경을 분리할 수 있다.

하지만 격리 경계는 다르다.

VM은 Hypervisor를 기반으로 서로 다른 Guest OS를 실행한다.

따라서 각 VM은 독립적인 Kernel을 사용한다.

반면 Linux 컨테이너는 호스트 Kernel을 공유한다.

이 차이는 보안 측면에서도 중요하다.

예를 들어 컨테이너 내부에서 Linux Kernel 취약점을 악용할 수 있다면 호스트 시스템에 영향을 줄 가능성이 있다.

VM 역시 보안 취약점이 없는 것은 아니다.

Hypervisor 취약점이나 VM Escape와 같은 문제가 발생할 수 있다.

따라서 어느 한쪽이 절대적으로 안전하다고 말할 수는 없다.

일반적으로 VM은 컨테이너보다 강한 격리 경계를 제공하는 경우가 많지만, 실제 보안 수준은 설정과 구현에 따라 달라진다.

#### 보안 비교

| 항목 | VM | Docker Container |
|---|---|---|
| Kernel | 독립적인 Guest Kernel | 공유 Kernel |
| 격리 경계 | Hypervisor | Namespace 등 Kernel 기능 |
| 주요 위험 | VM Escape, Hypervisor 취약점 | Container Escape, Kernel 취약점 |
| 권한 관리 | Guest OS 및 Hypervisor 설정 | Linux Capabilities, User Namespace 등 |
| 보안 정책 | VM별 정책 구성 | Seccomp, AppArmor, SELinux 등 활용 |
| 권장 방식 | Guest OS와 Hypervisor 보안 관리 | 이미지 및 Runtime 보안 정책 적용 |

컨테이너를 운영할 때는 다음과 같은 설정을 고려할 수 있다.

- Rootless Container
- Non-root User
- Linux Capabilities 제한
- Seccomp
- AppArmor
- SELinux
- Read-only Root Filesystem
- 불필요한 Host Mount 제한

또한 다음과 같은 옵션은 특별한 이유가 없다면 사용하지 않는 것이 좋다.

```bash
docker run --privileged ...
```

`--privileged`는 컨테이너에 높은 수준의 권한을 부여하기 때문이다.

---

### VM과 컨테이너는 서로 대체하는 기술일까?

VM과 Docker 컨테이너는 서로 다른 실행 환경을 제공하지만 실제 시스템에서는 함께 사용되는 경우가 많다.

예를 들어 AWS EC2 인스턴스는 가상 머신 기반의 컴퓨팅 환경을 제공한다.

해당 EC2 인스턴스에 Docker Engine을 설치하여 컨테이너를 실행할 수 있다.

```mermaid
flowchart TD
    A["Physical Server"] --> B["Hypervisor"]

    B --> C["Virtual Machine"]

    C --> D["Guest Linux Kernel"]

    D --> E["Docker Engine"]

    E --> F["Spring Boot Container"]
    E --> G["Redis Container"]
    E --> H["Nginx Container"]
```

이 구조에서는 두 종류의 가상화가 동시에 사용된다.

Hypervisor는 VM을 제공한다.

VM 내부에서는 Linux Kernel이 실행된다.

Docker Engine은 해당 Kernel을 이용하여 컨테이너를 실행한다.

이러한 구성은 매우 일반적이다.

특히 클라우드 환경에서는 VM을 인프라 격리 단위로 사용하고 컨테이너를 애플리케이션 배포 단위로 사용하는 방식이 활용된다.

따라서 VM과 컨테이너를 반드시 하나만 선택해야 하는 기술로 생각할 필요는 없다.

---

### Apple Silicon Mac에서 Docker가 실행되는 구조

Apple Silicon 기반 Mac에서는 일반적인 Linux 서버와 Docker 실행 구조가 다르다.

macOS는 Linux Kernel을 사용하지 않는다.

하지만 일반적인 Linux 컨테이너는 Linux Kernel의 기능을 필요로 한다.

그렇다면 macOS에서는 어떻게 Linux 컨테이너를 실행할 수 있을까?

Docker Desktop은 Linux VM을 이용하여 Linux 컨테이너 실행 환경을 제공한다.

```mermaid
flowchart TD
    A["Apple Silicon Mac"] --> B["macOS"]

    B --> C["Docker Desktop"]

    C --> D["Linux Virtual Machine"]

    D --> E["Linux Kernel"]

    E --> F["Docker Engine"]

    F --> G["Container A"]
    F --> H["Container B"]
```

여기서 컨테이너는 macOS Kernel을 직접 공유하는 것이 아니다.

Docker Desktop이 관리하는 Linux VM 내부에서 실행되며, 해당 VM의 Linux Kernel을 공유한다.

이러한 구조 때문에 macOS에서 확인하는 프로세스와 컨테이너 내부의 프로세스 정보가 서로 다를 수 있다.

#### UTM 환경

UTM을 이용하여 Ubuntu VM을 직접 생성했다면 다음과 같은 구조가 된다.

```mermaid
flowchart TD
    A["Apple Silicon Hardware"] --> B["macOS"]

    B --> C["UTM"]

    C --> D["Ubuntu ARM64 VM"]

    D --> E["Linux Kernel"]

    E --> F["Docker Engine"]

    F --> G["Container"]
```

이 환경에서는 Ubuntu VM 내부에 Docker Engine을 직접 설치한다.

따라서 컨테이너는 Ubuntu VM의 Linux Kernel을 공유한다.

이러한 방식은 Docker Engine과 Linux Kernel의 내부 동작을 확인하는 데 유용하다.

단, Apple Silicon에서는 ARM64와 AMD64 아키텍처의 호환성을 고려해야 한다.

컨테이너 이미지가 해당 아키텍처를 지원하는지 확인하는 것이 좋다.

---

### VM과 Docker 컨테이너의 구조를 직접 확인하기

이제 실제 Docker 명령어로 컨테이너의 실행 구조를 확인해보자.

이번에는 다음 내용을 확인한다.

1. Docker Engine이 사용하는 운영체제와 Kernel
2. 컨테이너 내부의 운영체제 정보
3. 컨테이너 내부 PID
4. 호스트 측 PID
5. Namespace
6. CPU 및 Memory 제한

Docker Engine이 준비된 Linux 환경을 기준으로 설명한다.

macOS Docker Desktop에서는 Linux VM 내부에서 실행되므로 호스트 측 PID 확인 결과를 해석할 때 차이가 있다.

#### 1. Docker 실행 환경 확인

먼저 Docker Engine이 실행 중인지 확인한다.

```bash
docker version
```

Docker Client와 Server 버전 정보가 출력된다.

다음으로 Docker Engine의 환경 정보를 확인한다.

```bash
docker info
```

출력 결과에서 다음 정보를 확인할 수 있다.

- Server Version
- Operating System
- OSType
- Architecture
- Cgroup Version
- Storage Driver
- Logging Driver
- Runtimes

이러한 정보는 현재 Docker가 어떤 환경에서 실행되고 있는지 파악하는 데 도움이 된다.

#### 2. Linux Kernel 정보 확인

Linux Docker Host에서 다음 명령어를 실행한다.

```bash
uname -r
```

출력 예시:

```text
6.x.x-generic
```

이 명령어는 현재 실행 중인 Linux Kernel의 Release 정보를 출력한다.

실제 결과는 운영체제와 Kernel 버전에 따라 달라진다.

#### 3. Alpine Container 실행

이제 Alpine Linux 이미지를 이용하여 컨테이너를 실행한다.

```bash
docker run -d \
  --name vm-compare \
  --hostname sandbox01 \
  --cpus="0.5" \
  --memory="256m" \
  alpine:3.21 \
  sleep 3600
```

각 옵션을 살펴보자.

| 옵션 | 의미 |
|---|---|
| `-d` | 백그라운드 실행 |
| `--name vm-compare` | 컨테이너 이름 |
| `--hostname sandbox01` | 컨테이너 Hostname |
| `--cpus="0.5"` | CPU 사용량 제한 |
| `--memory="256m"` | 메모리 사용량 제한 |
| `alpine:3.21` | 사용할 컨테이너 이미지 |
| `sleep 3600` | 3600초 동안 실행할 프로세스 |

이 명령어를 실행하면 Alpine Linux 기반의 컨테이너가 생성된다.

하지만 Alpine Linux의 Kernel이 새로 부팅되는 것은 아니다.

컨테이너는 호스트의 Linux Kernel을 사용한다.

#### 4. 컨테이너 내부 운영체제 확인

다음 명령어를 실행한다.

```bash
docker exec vm-compare cat /etc/os-release
```

출력 예시:

```text
NAME="Alpine Linux"
ID=alpine
VERSION_ID=3.21
```

이 정보는 컨테이너 이미지에 포함된 User Space 운영체제 정보를 나타낸다.

즉 컨테이너의 파일 시스템은 Alpine Linux 기반이다.

하지만 이것이 컨테이너가 Alpine Linux Kernel을 독립적으로 실행한다는 의미는 아니다.

#### 5. 컨테이너 Kernel 확인

다음 명령어를 실행한다.

```bash
docker exec vm-compare uname -r
```

Linux Docker Host에서 실행하는 경우 일반적으로 호스트에서 확인한 Kernel Version과 동일한 값이 출력된다.

그 이유는 컨테이너가 호스트의 Linux Kernel을 공유하기 때문이다.

따라서 다음 두 가지 정보를 구분해야 한다.

| 명령어 | 확인 대상 |
|---|---|
| `cat /etc/os-release` | 컨테이너 파일 시스템의 배포판 정보 |
| `uname -r` | 컨테이너가 사용하는 Linux Kernel |

컨테이너의 배포판 정보와 Kernel 정보가 서로 다른 출처에서 제공될 수 있다는 점이 중요하다.

---

### PID Namespace 직접 확인하기

이제 컨테이너 내부의 프로세스를 확인해보자.

```bash
docker exec vm-compare ps
```

출력 예시:

```text
PID   USER     TIME  COMMAND
1     root     0:00  sleep 3600
7     root     0:00  ps
```

여기서 `sleep 3600` 프로세스가 PID 1로 실행되고 있다.

하지만 호스트에서는 다른 PID를 가진다.

Linux Docker Host에서 다음 명령어를 실행해보자.

```bash
docker inspect vm-compare \
  --format '{{.State.Pid}}'
```

출력 예시:

```text
24581
```

실제 PID는 환경마다 달라진다.

컨테이너 내부에서는 PID 1이지만 호스트에서는 PID 24581처럼 다른 번호로 식별될 수 있다.

이것이 PID Namespace의 핵심적인 동작이다.

#### Namespace 정보 확인

컨테이너 내부의 PID Namespace를 확인한다.

```bash
docker exec vm-compare \
  readlink /proc/1/ns/pid
```

출력 예시:

```text
pid:[402653xxxx]
```

이 값은 프로세스가 속한 PID Namespace를 식별하는 데 사용할 수 있다.

Linux 호스트에서는 다음 명령어로 호스트 PID 1의 Namespace를 확인할 수 있다.

```bash
sudo readlink /proc/1/ns/pid
```

일반적인 격리 구성이라면 컨테이너와 호스트의 PID Namespace가 서로 다르게 나타난다.

이러한 방식으로 컨테이너가 별도의 PID Namespace를 사용한다는 사실을 확인할 수 있다.

---

### Cgroups 자원 제한 확인하기

앞서 컨테이너를 생성할 때 다음 옵션을 지정했다.

```bash
--cpus="0.5"
```

```bash
--memory="256m"
```

이 설정이 Docker에 어떻게 반영되었는지 확인해보자.

다음 명령어를 실행한다.

```bash
docker inspect vm-compare \
  --format 'Memory={{.HostConfig.Memory}} NanoCpus={{.HostConfig.NanoCpus}}'
```

출력 예시:

```text
Memory=268435456 NanoCpus=500000000
```

여기서 `Memory`는 Byte 단위이다.

268435456 Byte는 256MiB에 해당한다.

`NanoCpus`는 CPU 사용량 제한을 표현하는 설정값이다.

500000000은 CPU 0.5개에 해당한다.

Cgroup v2를 사용하는 Linux 환경에서는 다음 명령어로 컨테이너가 바라보는 메모리 제한 정보를 확인할 수도 있다.

```bash
docker exec vm-compare \
  cat /sys/fs/cgroup/memory.max
```

출력 예시:

```text
268435456
```

다만 이 경로와 결과는 Cgroup 버전 및 Namespace 설정에 따라 달라질 수 있다.

따라서 모든 Docker 환경에서 동일한 출력이 나타난다고 가정해서는 안 된다.

#### 실제 자원 사용량 확인

다음 명령어를 실행한다.

```bash
docker stats vm-compare
```

출력 예시:

```text
CONTAINER ID   NAME         CPU %   MEM USAGE / LIMIT
abc123         vm-compare   0.00%   1MiB / 256MiB
```

실제 사용량은 환경에 따라 달라진다.

이 결과를 통해 Docker가 컨테이너별 자원 사용량을 추적하고 제한할 수 있다는 사실을 확인할 수 있다.

---

### VM과 컨테이너의 실행 시간 비교

VM과 컨테이너의 실행 시간을 비교할 때는 측정 조건을 명확하게 구분해야 한다.

VM의 시작 시간은 Guest OS 부팅 시간을 포함할 수 있다.

반면 컨테이너의 시작 시간은 이미지가 준비된 상태에서 프로세스를 실행하는 시간을 측정할 수 있다.

따라서 두 측정값은 완전히 동일한 조건이 아니다.

특히 Docker에서 처음 컨테이너를 실행할 때는 이미지 다운로드 시간이 포함될 수 있다.

따라서 비교할 때는 이미지를 먼저 다운로드하는 것이 좋다.

```bash
docker pull alpine:3.21
```

이후 다음 명령어로 컨테이너 실행 시간을 측정할 수 있다.

```bash
time docker run --rm \
  --pull=never \
  alpine:3.21 \
  true
```

여기서 `true` 명령어는 즉시 정상 종료하는 간단한 프로그램이다.

따라서 애플리케이션 초기화 작업이 거의 없는 컨테이너의 실행 과정을 관찰할 수 있다.

다만 이 결과에는 Docker CLI와 Daemon 사이의 통신, 컨테이너 생성 및 종료에 필요한 작업이 포함된다.

또한 VM의 전체 운영체제 부팅 시간과 직접 비교하면 측정 대상이 다르다는 점을 고려해야 한다.

정확한 성능 비교를 위해서는 동일한 하드웨어와 운영 환경에서 측정 조건을 통일해야 한다.

---

### VM과 Docker 컨테이너는 언제 사용해야 할까?

두 기술은 목적에 따라 선택할 수 있다.

#### VM이 적합한 경우

VM은 다음 상황에서 유용하다.

- 서로 다른 운영체제 Kernel을 실행해야 하는 경우
- 강한 격리 경계가 중요한 경우
- 기존 운영체제 전체를 유지해야 하는 경우
- 특정 OS 또는 Kernel 버전이 필요한 경우
- 운영체제 수준의 설정을 독립적으로 관리해야 하는 경우

예를 들어 Windows Server와 Linux Server를 동일한 물리 인프라에서 실행해야 한다면 VM이 적합할 수 있다.

#### Docker 컨테이너가 적합한 경우

Docker는 다음 상황에서 유용하다.

- 애플리케이션을 독립적으로 배포해야 하는 경우
- 개발과 운영 환경을 표준화해야 하는 경우
- CI/CD 기반의 빠른 배포가 필요한 경우
- 여러 마이크로서비스를 독립적으로 실행해야 하는 경우
- 동일한 애플리케이션을 여러 인스턴스로 확장해야 하는 경우

예를 들어 Spring Boot 기반의 주문 서비스, 결제 서비스, 알림 서비스를 독립적으로 배포한다면 컨테이너가 유용할 수 있다.

다만 서비스별 격리 요구사항과 운영 환경에 따라 VM과 컨테이너를 함께 사용하는 구조가 더 적합할 수도 있다.

---

### 실무에서 고려할 12가지 아키텍처 설계 포인트

VM과 컨테이너의 구조적 차이를 이해했다면 실제 시스템을 설계할 때 다음 사항들을 고려할 수 있다.

#### 1. VM과 컨테이너의 역할을 분리한다

VM은 인프라 격리 단위로 활용하고 컨테이너는 애플리케이션 배포 단위로 활용할 수 있다.

이러한 구조는 온프레미스와 퍼블릭 클라우드 환경 모두에서 사용될 수 있다.

#### 2. Kernel 공유에 따른 보안 위험을 고려한다

컨테이너는 호스트 Kernel을 공유한다.

따라서 컨테이너 이미지뿐 아니라 호스트 Kernel과 Container Runtime의 보안 업데이트도 중요하다.

#### 3. 컨테이너의 자원 제한을 명시한다

컨테이너에 CPU와 Memory 제한을 지정하지 않으면 다른 애플리케이션에 영향을 줄 수 있다.

따라서 실제 사용량을 기반으로 적절한 자원 제한을 설정해야 한다.

#### 4. JVM의 전체 메모리 사용량을 고려한다

Spring Boot 애플리케이션은 Java Heap뿐 아니라 Thread Stack, Metaspace, Direct Memory 등의 자원을 사용한다.

따라서 Docker Memory Limit을 JVM Heap 크기와 동일하게 설정하는 것은 위험할 수 있다.

#### 5. 이미지와 컨테이너의 생명주기를 분리한다

이미지는 배포 가능한 산출물이다.

컨테이너는 이미지를 기반으로 생성되는 실행 인스턴스이다.

따라서 컨테이너 내부를 직접 수정하기보다 이미지를 새로 빌드하여 배포하는 방식이 적절하다.

#### 6. 데이터 저장소의 생명주기를 분리한다

컨테이너의 Writable Layer는 컨테이너 삭제와 함께 제거될 수 있다.

따라서 데이터베이스와 업로드 파일 등 중요한 데이터는 Volume이나 별도 저장소를 사용해야 한다.

#### 7. 컨테이너의 종료 처리를 고려한다

컨테이너의 메인 프로세스가 종료되면 컨테이너도 종료될 수 있다.

따라서 애플리케이션은 종료 Signal을 적절하게 처리해야 한다.

Spring Boot에서는 Graceful Shutdown 설정을 고려할 수 있다.

#### 8. 이미지의 CPU 아키텍처를 확인한다

Apple Silicon 기반 Mac은 ARM64 아키텍처를 사용한다.

반면 기존 서버 환경에서는 AMD64 아키텍처가 널리 사용된다.

따라서 동일한 이미지를 여러 환경에서 사용하려면 Multi-Platform 지원 여부를 확인해야 한다.

#### 9. Docker Engine과 Container Runtime을 구분한다

Docker Engine은 이미지와 컨테이너, 네트워크, 볼륨 등을 관리하는 상위 플랫폼이다.

반면 containerd와 runc는 컨테이너 실행에 필요한 하위 기능을 제공한다.

이러한 역할을 구분하면 컨테이너 실행 과정에서 발생하는 문제를 더 정확하게 분석할 수 있다.

#### 10. Docker의 저장 방식과 버전을 확인한다

기존 Docker Engine과 최신 Docker Engine의 이미지 저장 방식은 다를 수 있다.

따라서 특정 Storage Driver를 사용한다고 가정하기보다 현재 환경의 설정을 확인해야 한다.

#### 11. VM과 컨테이너의 성능을 동일한 조건에서 비교한다

VM Boot Time과 Container Process Startup Time은 서로 다른 측정 대상이다.

따라서 성능을 비교할 때는 이미지 다운로드와 애플리케이션 초기화 등 측정 범위를 명확하게 구분해야 한다.

#### 12. 인프라와 애플리케이션의 책임을 분리한다

VM은 인프라 환경을 제공할 수 있다.

Docker는 애플리케이션의 실행 환경을 패키징하고 관리할 수 있다.

Kubernetes나 Docker Swarm 등의 기술은 여러 컨테이너의 배포와 운영을 관리한다.

이처럼 각 기술의 책임을 명확하게 구분하면 시스템의 구조를 더 쉽게 이해하고 운영할 수 있다.

---

### Docker와 Kubernetes의 관계

Docker와 Kubernetes는 모두 컨테이너 기술과 관련되어 있지만 역할은 다르다.

Docker는 컨테이너 이미지를 빌드하고 실행하는 데 사용될 수 있다.

반면 Kubernetes는 컨테이너화된 애플리케이션의 배포와 상태를 관리하는 오케스트레이션 플랫폼이다.

Kubernetes가 반드시 Docker Engine을 직접 사용해야 하는 것은 아니다.

현대적인 Kubernetes에서는 containerd나 CRI-O와 같은 CRI 호환 Container Runtime을 사용할 수 있다.

```mermaid
flowchart TD
    A["Application Source"] --> B["Dockerfile"]

    B --> C["Container Image"]

    C --> D["Container Registry"]

    D --> E["Kubernetes Cluster"]

    E --> F["Container Runtime"]

    F --> G["Linux Kernel"]

    G --> H["Container Process"]
```

이러한 구조에서 Docker로 생성한 OCI 호환 이미지를 Kubernetes에서 사용할 수 있다.

다만 Kubernetes의 컨테이너 실행은 Node에 구성된 Container Runtime이 담당한다.

따라서 Docker와 Kubernetes를 동일한 기술로 이해해서는 안 된다.

또한 Kubernetes는 Google의 Borg와 Omega 등의 시스템에서 얻은 경험을 바탕으로 발전했다.

Borg의 이름을 단순히 Kubernetes로 변경한 것은 아니다.

Kubernetes는 이러한 운영 경험과 설계 원칙에서 영향을 받아 만들어진 별도의 오픈소스 프로젝트이다.

---

### 실습 소스 코드

Docker와 Kubernetes 관련 예제는 다음 GitHub Repository를 참고할 수 있다.

#### Docker 및 CI/CD

[hylee-kevin/fastcampus GitHub](https://github.com/hylee-kevin/fastcampus/tree/main?utm_source=chatgpt.com)

이 Repository에서는 Dockerfile과 컨테이너 기반 애플리케이션 예제 등을 확인할 수 있다.

특히 `ch02/Dockerfile`에는 Nginx 이미지를 기반으로 사용자 정의 이미지를 생성하는 코드가 포함되어 있다.

#### Kubernetes 및 DevOps

[Fastcampus Kubernetes DevOps GitHub](https://github.com/orgs/Fastcampus-Kubernetes-Devops/repositories?utm_source=chatgpt.com)

이 GitHub 조직에는 Kubernetes와 DevOps 관련 Repository들이 존재한다.

Docker에서 이해한 이미지와 Container Runtime 개념을 Kubernetes의 Pod와 Deployment 구조로 확장하여 살펴볼 때 참고할 수 있다.

---

### 정리

가상화는 물리적인 컴퓨팅 자원을 논리적으로 분리하고 효율적으로 활용하기 위한 기술이다.

대표적인 방식으로 VM 가상화와 컨테이너 가상화가 있다.

VM 가상화는 Hypervisor를 이용하여 가상 하드웨어를 제공한다.

그리고 각 VM에서 독립적인 Guest OS와 Kernel을 실행한다.

반면 일반적인 Linux 컨테이너는 호스트의 Linux Kernel을 공유한다.

따라서 별도의 Guest OS Kernel을 부팅하지 않고 애플리케이션을 격리된 프로세스로 실행할 수 있다.

이러한 컨테이너 격리를 구현하기 위해 Linux Kernel은 Namespace와 Cgroups 등의 기능을 제공한다.

Namespace는 프로세스가 바라보는 실행 환경을 격리한다.

Cgroups는 CPU와 Memory 등의 자원 사용량을 관리한다.

Docker는 이러한 기술을 바탕으로 컨테이너 실행 환경을 구성한다.

초기 Docker는 LXC 기술을 활용했지만 이후 libcontainer를 거쳐 OCI Runtime 기반 구조로 발전했다.

현재 Docker Engine에서는 dockerd, containerd, runc 등의 구성 요소가 협력하여 컨테이너를 관리하고 실행한다.

대표적인 실행 흐름은 다음과 같다.

```text
Docker CLI
    ↓
Docker Engine API
    ↓
dockerd
    ↓
containerd
    ↓
containerd-shim
    ↓
runc
    ↓
Linux Kernel
    ↓
Namespace / Cgroups
    ↓
Application Process
```

이러한 구조를 이해하면 `docker run`이라는 단순한 명령어가 내부적으로 어떤 작업을 수행하는지 파악할 수 있다.

또한 VM과 컨테이너는 반드시 경쟁하거나 서로 대체해야 하는 기술은 아니다.

실제 클라우드 환경에서는 VM을 생성한 뒤 해당 VM에서 Docker 컨테이너를 실행하는 구조가 일반적으로 활용된다.

따라서 VM은 인프라 격리 환경을 제공하고, 컨테이너는 애플리케이션 실행 환경을 분리하는 방식으로 함께 사용할 수 있다.

실무에서는 이러한 차이를 기반으로 실행 환경의 격리 수준과 자원 효율성, 보안 정책, 배포 자동화, 운영 복잡성 등을 종합적으로 고려해야 한다.

**컨테이너 가상화의 핵심은 별도의 운영체제 Kernel을 생성하는 것이 아니라, 기존 Linux Kernel의 기능을 활용하여 애플리케이션을 격리된 프로세스로 실행한다는 점이다.**

#### 한 줄 요약

> VM 가상화는 Hypervisor를 통해 가상 하드웨어를 제공하고 각 VM에서 독립적인 Guest OS와 Kernel을 실행하는 방식이다. 반면 Docker 컨테이너 가상화는 Linux Kernel의 Namespace와 Cgroups 등의 기능을 활용하여 프로세스 실행 환경을 격리한다. Docker Engine은 dockerd, containerd, runc 등의 구성 요소를 통해 이러한 컨테이너 실행 과정을 관리하며, VM과 컨테이너는 실제 인프라 환경에서 함께 활용될 수 있다.

## 03. Play with Docker (web docker instance)

### Play with Docker(PWD): Docker 설치 없이 컨테이너를 실행하는 환경

Docker를 활용하여 애플리케이션을 배포하려면 일반적으로 Docker Engine이 실행되는 환경이 필요하다.

예를 들어 Ubuntu Linux에서 Docker를 사용하려면 Docker Engine을 설치하고 Docker Daemon이 정상적으로 실행되는지 확인해야 한다.

또한 Docker Engine을 설치하는 과정에서는 운영체제 버전과 CPU 아키텍처, 패키지 저장소, 사용자 권한 등을 고려해야 한다.

이러한 작업은 Docker를 처음 접하는 사용자에게 다소 복잡할 수 있다.

하지만 Docker의 핵심 기능을 이해하기 위해 반드시 처음부터 별도의 Linux 서버를 구축해야 하는 것은 아니다.

기존에는 Docker를 직접 설치하지 않고도 웹 브라우저에서 Docker를 사용할 수 있는 **Play with Docker(PWD)**라는 환경이 제공되었다.

Play with Docker는 웹 브라우저에서 임시 Docker 실행 환경을 생성하고, Docker CLI를 통해 컨테이너를 실행할 수 있도록 지원하던 서비스이다.

사용자는 웹사이트에 접속하여 Docker가 준비된 인스턴스를 생성한 다음 Docker 명령어를 실행할 수 있었다.

대표적으로 다음 작업을 수행할 수 있었다.

- Docker 이미지 다운로드
- Docker 컨테이너 생성 및 실행
- 컨테이너 실행 상태 확인
- 호스트와 컨테이너 사이의 포트 매핑
- Nginx 웹 서버 실행 및 외부 접속
- 컨테이너 중지 및 삭제
- 여러 인스턴스를 이용한 Docker Swarm 구성

이번에는 Play with Docker가 어떤 구조로 동작했는지 알아보고, 실제 Docker CLI를 이용하여 Nginx 웹 서버를 배포하는 과정을 살펴본다.

또한 Docker CLI의 기본 동작과 네트워크 구조를 함께 이해하고, 현재 사용 가능한 Docker 환경에서 동일한 결과를 확인하는 방법까지 알아본다.

---

### Play with Docker란?

Play with Docker는 흔히 PWD라고 부른다.

PWD는 웹 브라우저를 통해 Docker 환경을 사용할 수 있도록 제공되었던 온라인 실습 서비스이다.

일반적으로 Docker를 사용하려면 다음과 같은 환경을 준비해야 한다.

```text
Physical Server 또는 Virtual Machine
    ↓
Operating System
    ↓
Docker Engine 설치
    ↓
Docker Daemon 실행
    ↓
Docker CLI 사용
    ↓
Container 실행
```

반면 PWD에서는 Docker가 준비된 임시 실행 환경을 제공했다.

사용자는 별도의 서버를 구축하거나 Docker Engine을 직접 설치하지 않고도 Docker CLI를 사용할 수 있었다.

```text
Web Browser
    ↓
Play with Docker
    ↓
Docker 실행 환경 생성
    ↓
Docker CLI
    ↓
Docker Container
```

이러한 방식은 Docker의 기본 명령어를 빠르게 확인하거나 컨테이너 실행 결과를 테스트하는 데 유용했다.

예를 들어 Nginx 웹 서버를 실행한다고 가정하자.

일반적인 Linux 환경에서는 Docker Engine이 설치되어 있어야 한다.

하지만 PWD에서는 이미 Docker가 준비된 환경을 제공했기 때문에 다음 명령어를 바로 실행할 수 있었다.

```bash
docker run -d \
  -p 8001:80 \
  --name webserver1 \
  nginx:1.23.1-alpine
```

이 명령어는 Nginx 컨테이너를 백그라운드에서 실행하고, 호스트의 8001번 포트를 컨테이너의 80번 포트에 연결한다.

이후 PWD에서 제공하는 포트 접근 기능을 이용하면 웹 브라우저에서 Nginx 화면을 확인할 수 있었다.

즉, PWD를 통해 Docker 이미지 다운로드부터 컨테이너 실행과 네트워크 연결까지 한 번에 테스트할 수 있었다.

---

### Play with Docker를 사용하는 이유

Play with Docker의 가장 큰 특징은 별도의 설치 과정 없이 Docker 환경을 사용할 수 있었다는 점이다.

Docker를 처음 사용할 때는 다음과 같은 작업이 필요할 수 있다.

1. 가상 머신 생성
2. Ubuntu 설치
3. 네트워크 구성
4. Docker Engine 설치
5. Docker Daemon 실행
6. Docker CLI 명령어 실행

이러한 과정은 Docker를 제대로 이해하는 데 도움이 된다.

하지만 단순히 `docker pull`, `docker run`, `docker ps` 등의 명령어를 확인하려는 목적이라면 환경 구축 과정이 부담스러울 수 있다.

PWD는 이러한 문제를 줄이기 위해 제공되었다.

#### 주요 특징

| 특징 | 설명 |
|---|---|
| 웹 기반 환경 | 브라우저에서 Docker CLI 사용 |
| 설치 과정 생략 | 별도의 로컬 Docker Engine 설치 불필요 |
| 임시 인스턴스 | 제한된 시간 동안 실행 환경 제공 |
| Docker CLI | 일반적인 Docker 명령어 사용 가능 |
| 웹 서비스 테스트 | 컨테이너에서 실행한 웹 서비스에 접근 가능 |
| 이미지 관리 | Docker Hub에서 이미지 다운로드 |
| 컨테이너 관리 | 컨테이너 생성, 시작, 중지, 삭제 |
| Docker Swarm | 여러 인스턴스를 이용한 클러스터 구성 가능 |

기존 PWD에서는 인스턴스를 약 4시간 동안 사용할 수 있었다.

세션이 종료되면 해당 임시 실행 환경도 정리될 수 있었다.

따라서 PWD는 중요한 데이터를 장기간 보관하는 서버보다는 임시 테스트 환경에 가까웠다.

#### 현재 Play with Docker의 서비스 상태

기존 Play with Docker 호스팅 서비스는 2026년 3월 1일을 기준으로 종료되었다.

따라서 과거에 제공되던 로그인, `Start`, `ADD NEW INSTANCE` 방식의 환경을 현재도 동일하게 사용할 수 있다고 가정해서는 안 된다.

그러나 PWD에서 사용하던 Docker 명령어와 컨테이너 실행 원리는 그대로 유효하다.

현재는 Docker Desktop, Linux Docker Engine 또는 별도의 브라우저 기반 Docker 실행 환경에서 동일한 명령어를 사용할 수 있다.

---

### Play with Docker의 내부 구조

PWD는 웹 브라우저에서 Docker CLI를 사용할 수 있는 환경을 제공했다.

여기서 중요한 점은 Docker가 실제로 웹 브라우저 내부에서 실행되는 것은 아니라는 사실이다.

브라우저는 사용자가 명령어를 입력하고 결과를 확인하기 위한 인터페이스이다.

실제 Docker Engine은 PWD에서 제공하는 원격 실행 환경에서 동작했다.

개념적인 구조는 다음과 같다.

```mermaid
flowchart TD
    A["사용자 웹 브라우저"] --> B["Play with Docker 웹 인터페이스"]

    B --> C["원격 Docker 실행 환경"]

    C --> D["Docker CLI"]

    D --> E["Docker Engine"]

    E --> F["Docker Container"]

    F --> G["Nginx 웹 서버"]
```

사용자가 브라우저에서 다음 명령어를 실행한다고 가정하자.

```bash
docker run nginx
```

이 명령어는 사용자의 PC에 설치된 Docker Engine에서 실행되는 것이 아니다.

PWD가 제공하는 원격 실행 환경의 Docker Engine에서 처리된다.

따라서 실제 컨테이너도 원격 실행 환경에 생성된다.

이 구조를 이해해야 이후 포트 매핑과 외부 접속 과정을 올바르게 이해할 수 있다.

---

### Play with Docker에 접속하는 방법

기존 PWD 환경은 Docker 웹사이트를 통해 접근할 수 있었다.

접속 주소는 다음과 같았다.

`https://www.docker.com/play-with-docker/`

기존 웹사이트에서는 다음과 같은 메뉴를 제공했다.

```text
Play with Docker
├── Tutorials
├── Lab Environment
└── Community Training
```

여기서 Docker 실행 환경을 생성하기 위해 사용했던 메뉴는 `Lab Environment`이다.

#### 1. Docker 계정 생성

PWD를 사용하려면 Docker 계정이 필요했다.

Docker Hub에서 사용하는 계정을 이용하여 로그인할 수 있었다.

Docker Hub는 컨테이너 이미지를 검색하고 다운로드하거나 업로드할 수 있는 서비스이다.

예를 들어 다음과 같은 이미지들이 Docker Hub에 등록되어 있다.

```text
nginx
redis
mysql
postgres
ubuntu
alpine
```

PWD에서는 Docker 계정으로 로그인한 다음 임시 실행 환경을 생성할 수 있었다.

#### 2. Lab Environment 선택

Docker 웹사이트에서 `Lab Environment` 메뉴를 선택하면 PWD 실행 페이지로 이동했다.

해당 화면에서 `Get Started`를 선택하는 방식이었다.

#### 3. PWD 로그인

`Get Started`를 선택하면 Docker 계정으로 로그인할 수 있었다.

로그인이 완료되면 PWD를 실행하기 위한 `Start` 버튼을 확인할 수 있었다.

#### 4. Start 선택

`Start` 버튼을 선택하면 새로운 세션이 생성되었다.

이 세션은 일정 시간 동안 사용할 수 있는 임시 환경이었다.

#### 5. ADD NEW INSTANCE 선택

세션을 시작하면 `ADD NEW INSTANCE` 버튼을 확인할 수 있었다.

이 버튼을 선택하면 Docker Engine이 준비된 새로운 실행 인스턴스를 생성할 수 있었다.

```text
PWD Session
    ↓
ADD NEW INSTANCE
    ↓
Docker Host 생성
    ↓
웹 기반 Terminal 제공
```

인스턴스가 생성되면 웹 화면에 Terminal이 제공되었다.

이 Terminal에서 Docker CLI를 직접 실행할 수 있었다.

기존 PWD에서는 여러 인스턴스를 생성하여 Docker Swarm을 구성하는 것도 가능했다.

이제 이러한 환경에서 어떤 명령어를 사용했는지 알아보자.

---

### Docker 이미지의 개념

컨테이너를 실행하려면 먼저 Docker Image가 필요하다.

Docker Image는 애플리케이션을 실행하기 위한 파일과 라이브러리, 설정 등을 포함하는 패키지이다.

예를 들어 Nginx 이미지는 Nginx 웹 서버를 실행하기 위해 필요한 파일과 설정을 포함한다.

Docker에서는 이미지를 기반으로 컨테이너를 생성한다.

```mermaid
flowchart TD
    A["Docker Hub"] --> B["Docker Image"]

    B --> C["docker run"]

    C --> D["Docker Container"]

    D --> E["Nginx Process"]
```

여기서 중요한 개념은 다음 두 가지이다.

**Docker Image는 컨테이너를 생성하기 위한 패키지이다.**

**Docker Container는 이미지를 기반으로 실행되는 인스턴스이다.**

하나의 이미지로 여러 컨테이너를 생성할 수도 있다.

```mermaid
flowchart TD
    A["nginx Image"] --> B["Nginx Container A"]
    A --> C["Nginx Container B"]
    A --> D["Nginx Container C"]
```

세 컨테이너는 동일한 이미지를 사용하지만 서로 독립적으로 실행될 수 있다.

---

### Docker 이미지 목록 확인하기

새로운 Docker 실행 환경을 생성했다면 가장 먼저 로컬에 어떤 이미지가 저장되어 있는지 확인할 수 있다.

다음 명령어를 실행한다.

```bash
docker images
```

또는 다음과 같이 사용할 수도 있다.

```bash
docker image ls
```

두 명령어 모두 로컬 Docker Image 목록을 확인하는 데 사용한다.

새로운 환경이라면 다음과 같이 이미지가 존재하지 않을 수 있다.

```text
REPOSITORY   TAG       IMAGE ID   CREATED   SIZE
```

이 출력은 현재 Docker Engine이 관리하는 로컬 이미지 목록이 비어 있다는 의미이다.

하지만 Docker가 설치되지 않았다는 뜻은 아니다.

Docker Engine은 정상적으로 실행 중이지만 아직 이미지를 다운로드하지 않은 상태일 수 있다.

이제 Nginx 이미지를 다운로드해 보자.

---

### Docker 이미지 다운로드: docker pull

Docker Hub와 같은 Container Registry에서 이미지를 다운로드할 때는 `docker pull` 명령어를 사용한다.

기본 문법은 다음과 같다.

```bash
docker pull <IMAGE_NAME>:<TAG>
```

`IMAGE_NAME`은 다운로드할 이미지의 이름이다.

`TAG`는 이미지의 특정 버전이나 변형을 식별하기 위해 사용하는 값이다.

예를 들어 다음과 같다.

```text
nginx:1.23.1-alpine
```

이 이미지 이름은 다음과 같이 구분할 수 있다.

| 구성 | 의미 |
|---|---|
| `nginx` | 이미지 Repository 이름 |
| `1.23.1-alpine` | 이미지 Tag |
| `1.23.1` | Nginx 버전 정보 |
| `alpine` | Alpine Linux 기반 이미지 변형 |

여기서 Tag를 반드시 소프트웨어 버전이라고 생각해서는 안 된다.

Tag는 `latest`, `stable`, `alpine`처럼 버전 이외의 의미를 가질 수도 있다.

또한 동일한 Tag가 시간이 지나면서 다른 이미지 Digest를 가리킬 수도 있다.

따라서 이미지의 정확한 내용을 식별해야 한다면 Digest를 활용할 수 있다.

#### Nginx 이미지 다운로드

기존 PWD에서는 다음 이미지를 사용했다.

```bash
docker pull nginx:1.23.1-alpine
```

이 명령어는 Docker Hub에서 해당 Nginx 이미지를 다운로드한다.

다운로드 과정에서는 다음과 유사한 출력이 나타날 수 있다.

```text
Pulling from library/nginx

...
Pull complete
...
Status: Downloaded newer image
```

실제 출력에는 여러 Layer의 다운로드 상태가 포함된다.

이미지의 구성과 Docker 버전에 따라 출력 형식은 달라질 수 있다.

여기서 중요한 점은 Docker가 이미지를 하나의 단일 파일로만 관리하는 것이 아니라 여러 Layer로 구성할 수 있다는 것이다.

이러한 Layer 구조는 이미지 재사용과 저장 공간 관리에 도움이 된다.

다만 `nginx:1.23.1-alpine`은 오래된 Nginx 버전이다.

새로운 환경에서 테스트할 때는 유지보수 중인 이미지를 사용하는 것이 적절하다.

예를 들어 다음과 같이 실행할 수 있다.

```bash
docker pull nginx:stable-alpine
```

이후 설명에서는 기존 실습의 명령어를 먼저 살펴보고, 현재 재현 가능한 명령어도 함께 구분한다.

---

### 다운로드한 이미지 확인하기

이미지를 다운로드한 다음 다시 다음 명령어를 실행한다.

```bash
docker images
```

출력 예시:

```text
REPOSITORY   TAG             IMAGE ID       CREATED      SIZE
nginx        1.23.1-alpine   abc123def456   ...          ...
```

기존 환경에서는 이미지 크기가 약 23.5MB 수준으로 표시되었다.

다만 이 값은 이미지의 플랫폼과 빌드 버전, Docker의 이미지 크기 표시 방식에 따라 달라질 수 있다.

따라서 모든 환경에서 동일한 크기가 출력된다고 가정해서는 안 된다.

#### Alpine 기반 이미지가 작은 이유

Alpine Linux는 비교적 작은 크기의 Linux 배포판이다.

컨테이너 이미지의 Base Image로 자주 사용된다.

일반적인 Ubuntu 기반 이미지보다 적은 패키지를 포함할 수 있으므로 이미지 크기를 줄이는 데 유리하다.

하지만 이미지 크기가 작다는 사실만으로 모든 애플리케이션에 적합하다고 판단해서는 안 된다.

Alpine Linux는 일반적인 glibc 기반 배포판과 달리 musl libc를 사용한다.

따라서 일부 Native Library나 바이너리와 호환성 문제가 발생할 수 있다.

특히 Java 애플리케이션을 컨테이너화할 때는 Runtime과 Native Library의 호환성을 함께 확인해야 한다.

---

### Docker 컨테이너 실행: docker run

이제 다운로드한 Nginx 이미지를 컨테이너로 실행해보자.

Docker에서 이미지를 기반으로 새로운 컨테이너를 생성하고 실행할 때는 `docker run`을 사용한다.

기본 문법은 다음과 같다.

```bash
docker run [OPTIONS] IMAGE [COMMAND] [ARG...]
```

`OPTIONS`에는 컨테이너 이름과 포트 매핑, 실행 방식 등을 지정할 수 있다.

`IMAGE`에는 실행할 이미지 이름을 입력한다.

필요하다면 이미지의 기본 실행 명령을 대체할 명령어도 지정할 수 있다.

#### Nginx 컨테이너 실행

기존 환경에서는 다음과 같은 명령어를 사용했다.

```bash
docker run -d \
  -p 8001:80 \
  --name webserver1 \
  nginx:1.23.1-alpine
```

각 옵션의 의미를 살펴보자.

| 옵션 | 의미 |
|---|---|
| `docker run` | 새로운 컨테이너 생성 및 실행 |
| `-d` | Detached Mode로 백그라운드 실행 |
| `-p 8001:80` | 호스트의 8001번 포트를 컨테이너의 80번 포트에 연결 |
| `--name webserver1` | 컨테이너 이름 지정 |
| `nginx:1.23.1-alpine` | 사용할 이미지 |

이 명령어가 정상적으로 실행되면 Docker는 컨테이너 ID를 출력한다.

출력 예시:

```text
b6f4d8a91c2e...
```

이 값은 생성된 컨테이너를 식별하기 위한 ID이다.

컨테이너 ID는 환경마다 다르게 생성된다.

여기서 `-d` 옵션은 컨테이너를 백그라운드에서 실행한다는 의미이다.

따라서 Nginx가 실행되는 동안에도 Terminal에서 다른 명령어를 사용할 수 있다.

---

### Docker의 Detached Mode란?

컨테이너를 실행할 때 `-d` 옵션을 사용하지 않으면 기본적으로 컨테이너의 표준 출력이 현재 Terminal에 연결된다.

예를 들어 다음 명령어를 실행해보자.

```bash
docker run nginx:stable-alpine
```

이 명령어는 Nginx 컨테이너를 실행하고 해당 프로세스의 출력과 Terminal을 연결한다.

Nginx가 계속 실행되는 동안 Terminal은 해당 실행과 연결되어 있을 수 있다.

반면 다음과 같이 `-d` 옵션을 사용하면,

```bash
docker run -d nginx:stable-alpine
```

컨테이너가 백그라운드에서 실행된다.

따라서 Terminal을 계속 사용할 수 있다.

두 방식의 차이를 정리하면 다음과 같다.

| 구분 | Foreground | Detached |
|---|---|---|
| 실행 방식 | Terminal에 연결 | 백그라운드 실행 |
| 옵션 | 기본 실행 방식 | `-d` |
| 로그 확인 | Terminal 출력 | `docker logs` |
| 대표 용도 | 직접 실행 및 디버깅 | 서버 애플리케이션 실행 |

여기서 Detached Mode는 애플리케이션이 반드시 Daemon 프로세스로 실행된다는 의미는 아니다.

Docker 컨테이너의 메인 프로세스는 계속 실행되고, Docker CLI가 해당 프로세스의 입출력에 직접 연결되지 않는 것이다.

이 차이는 컨테이너의 프로세스 생명주기를 이해할 때 중요하다.

---

### Docker Port Publishing의 개념

앞서 Nginx 컨테이너를 실행할 때 다음 옵션을 사용했다.

```bash
-p 8001:80
```

이 옵션은 Docker의 Port Publishing 기능이다.

컨테이너 내부에서 실행되는 서비스를 호스트의 네트워크 포트를 통해 접근할 수 있도록 연결한다.

기본 문법은 다음과 같다.

```bash
-p <HOST_PORT>:<CONTAINER_PORT>
```

각 포트의 의미를 살펴보자.

| 구분 | 포트 | 의미 |
|---|---:|---|
| Host Port | 8001 | Docker Host에서 요청을 받는 포트 |
| Container Port | 80 | 컨테이너 내부의 Nginx가 사용하는 포트 |

즉 사용자가 호스트의 8001번 포트로 요청을 보내면 해당 요청이 Nginx 컨테이너의 80번 포트로 전달될 수 있다.

전체 구조는 다음과 같다.

```mermaid
flowchart LR
    A["Web Browser"] -->|"HTTP :8001"| B["Docker Host"]

    B -->|"Port Publishing"| C["Container :80"]

    C --> D["Nginx Web Server"]

    D -->|"HTTP Response"| A
```

이 구조에서 사용자는 컨테이너의 내부 IP 주소를 직접 알 필요가 없다.

호스트의 IP 주소와 공개된 포트 번호를 이용해 서비스에 접근할 수 있다.

---

### 호스트 포트와 컨테이너 포트는 왜 다를까?

호스트 포트와 컨테이너 포트가 반드시 같은 번호일 필요는 없다.

예를 들어 Nginx는 일반적으로 컨테이너 내부에서 80번 포트를 사용한다.

하지만 하나의 Docker Host에서 Nginx 컨테이너를 여러 개 실행한다고 가정하자.

모든 컨테이너를 호스트의 80번 포트에 직접 연결할 수는 없다.

동일한 호스트 IP와 프로토콜에 대해 같은 포트를 여러 컨테이너가 동시에 사용할 수 없기 때문이다.

이때 서로 다른 Host Port를 사용하면 된다.

예를 들어 다음과 같이 구성할 수 있다.

```text
Docker Host
├── 8001 → Nginx Container A:80
├── 8002 → Nginx Container B:80
└── 8003 → Nginx Container C:80
```

각 Nginx 컨테이너는 내부적으로 동일한 80번 포트를 사용한다.

하지만 외부에서는 서로 다른 Host Port로 접근한다.

이를 실제 명령어로 표현하면 다음과 같다.

```bash
docker run -d \
  --name nginx-a \
  -p 8001:80 \
  nginx:stable-alpine
```

```bash
docker run -d \
  --name nginx-b \
  -p 8002:80 \
  nginx:stable-alpine
```

```bash
docker run -d \
  --name nginx-c \
  -p 8003:80 \
  nginx:stable-alpine
```

이제 각각의 컨테이너는 다음 주소로 접근할 수 있다.

```text
http://localhost:8001
http://localhost:8002
http://localhost:8003
```

이처럼 Host Port와 Container Port를 구분하면 하나의 서버에서 여러 웹 서비스를 실행할 수 있다.

---

### Docker 컨테이너 실행 상태 확인: docker ps

컨테이너를 실행한 다음에는 정상적으로 생성되었는지 확인해야 한다.

Docker에서는 `docker ps` 명령어를 사용한다.

```bash
docker ps
```

출력 예시:

```text
CONTAINER ID   IMAGE                 STATUS       PORTS                 NAMES
abc123def456   nginx:1.23.1-alpine   Up 17 sec    0.0.0.0:8001->80/tcp  webserver1
```

각 항목을 살펴보자.

| 항목 | 의미 |
|---|---|
| `CONTAINER ID` | 컨테이너 식별자 |
| `IMAGE` | 컨테이너 생성에 사용된 이미지 |
| `COMMAND` | 컨테이너에서 실행하는 기본 명령 |
| `CREATED` | 컨테이너 생성 시점 |
| `STATUS` | 컨테이너 실행 상태 |
| `PORTS` | 포트 노출 및 매핑 정보 |
| `NAMES` | 컨테이너 이름 |

여기서 가장 중요한 부분은 다음과 같다.

```text
0.0.0.0:8001->80/tcp
```

이 값은 Docker Host의 8001번 포트를 컨테이너의 80번 포트에 연결했다는 의미이다.

`0.0.0.0`은 기본적인 IPv4 구성에서 모든 호스트 네트워크 인터페이스를 대상으로 바인딩했다는 의미이다.

따라서 외부 접근을 제한하려면 Docker Port Publishing 설정과 호스트 네트워크, 방화벽 정책을 함께 고려해야 한다.

Docker 공식 문서에서도 호스트 IP를 지정하지 않고 포트를 게시하면 기본적으로 모든 인터페이스에 바인딩할 수 있다고 설명한다.

---

### Nginx 웹 서버 접속 확인하기

Nginx 컨테이너가 정상적으로 실행되었다면 웹 브라우저를 통해 접근할 수 있다.

기존 PWD에서는 포트를 공개하면 해당 포트에 연결되는 웹 주소를 제공했다.

예를 들어 8001번 포트를 사용했다면 PWD의 `OPEN PORT` 기능을 통해 접속 주소를 생성할 수 있었다.

사용자가 해당 주소에 접근하면 다음과 같은 화면을 확인할 수 있었다.

```text
Welcome to nginx!
```

이 문구는 Nginx 기본 웹페이지에 표시되는 내용이다.

즉 Docker 컨테이너 안에서 실행한 Nginx가 HTTP 요청을 처리하고 있다는 의미이다.

#### 내부에서 확인하는 방법

Docker Host에서 다음 명령어를 실행할 수 있다.

```bash
curl http://localhost:8001
```

정상적으로 실행되었다면 Nginx의 기본 HTML 문서가 출력된다.

출력 예시:

```html
<!DOCTYPE html>
<html>
<head>
    <title>Welcome to nginx!</title>
</head>
<body>
    <h1>Welcome to nginx!</h1>
</body>
</html>
```

실제 HTML 내용은 Nginx 이미지 버전에 따라 달라질 수 있다.

여기서 `localhost:8001`은 Docker Host의 8001번 포트를 의미한다.

컨테이너 내부에서는 Nginx가 80번 포트에서 실행되므로 요청 경로를 구분해야 한다.

```text
Docker Host → localhost:8001

Nginx Container → localhost:80
```

동일한 Nginx 웹 서버에 접근하더라도 요청을 보내는 위치에 따라 사용해야 하는 주소와 포트가 달라질 수 있다.

---

### Docker Port Publishing의 내부 동작 원리

Docker에서 다음 옵션을 사용했다고 가정하자.

```bash
-p 8001:80
```

이 설정은 단순히 두 포트 번호를 연결하는 문자열이 아니다.

Docker Engine은 해당 설정을 바탕으로 호스트의 네트워크 구성을 관리한다.

일반적인 Linux Bridge Network에서는 NAT 및 방화벽 규칙 등을 이용하여 포트 연결을 구현할 수 있다.

#### NAT란?

NAT는 Network Address Translation의 약자이다.

네트워크 패킷의 IP 주소나 포트 정보를 변환하는 기술이다.

Docker의 일반적인 Bridge Network 구성에서는 NAT를 이용해 호스트 포트로 들어온 요청을 컨테이너에 전달할 수 있다.

예를 들어 다음과 같은 환경을 생각해보자.

```text
Docker Host IP: 192.168.0.10
Host Port: 8001

Container IP: 172.17.0.2
Container Port: 80
```

사용자는 다음 주소로 요청한다.

```text
http://192.168.0.10:8001
```

Docker의 네트워크 구성에 따라 요청은 다음과 같이 전달될 수 있다.

```mermaid
sequenceDiagram
    participant Client as Client
    participant Host as Docker Host
    participant Network as NAT / Port Publishing
    participant Container as Nginx Container

    Client->>Host: 192.168.0.10:8001

    Host->>Network: TCP 요청 전달

    Network->>Container: 172.17.0.2:80

    Container-->>Network: HTTP Response

    Network-->>Host: 응답 전달

    Host-->>Client: HTTP Response
```

이 과정에서 중요한 부분은 Host Port와 Container Port가 서로 다르다는 사실이다.

호스트의 8001번 포트로 들어온 요청이 컨테이너의 80번 포트로 전달된다.

#### iptables의 역할

Linux에서는 `iptables`를 이용하여 패킷 필터링과 NAT 규칙을 관리할 수 있다.

Docker Engine은 Bridge Network와 Port Publishing을 구현하기 위해 방화벽 규칙을 생성하고 관리한다.

기존 환경에서는 다음 명령어로 NAT 관련 규칙을 확인할 수 있었다.

```bash
sudo iptables -t nat -L -n -v
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `-t nat` | NAT Table 선택 |
| `-L` | 규칙 목록 출력 |
| `-n` | IP와 Port를 숫자로 표시 |
| `-v` | 상세 정보 표시 |

Docker가 iptables 기반 방화벽을 사용하는 경우 Docker 관련 Chain에서 포트 매핑 규칙을 확인할 수 있다.

다만 모든 Docker 환경에서 동일한 iptables 규칙이 존재하는 것은 아니다.

현재 Docker Engine은 설정에 따라 nftables 기반 방화벽 기능도 사용할 수 있다.

또한 네트워크 모드와 플랫폼에 따라 Port Publishing 구현 방식이 달라질 수 있다.

따라서 Docker 포트 매핑을 이해할 때는 **Docker가 네트워크와 방화벽 규칙을 관리한다는 사실**이 핵심이며, 모든 환경에서 반드시 동일한 iptables 명령 결과가 나온다고 생각해서는 안 된다.

---

### Docker 컨테이너 중지하기: docker stop

이제 실행 중인 Nginx 컨테이너를 중지해보자.

Docker에서는 `docker stop` 명령어를 사용한다.

```bash
docker stop webserver1
```

정상적으로 실행되면 중지된 컨테이너 이름이 출력될 수 있다.

```text
webserver1
```

`docker stop`은 실행 중인 컨테이너에 종료 요청을 전달한다.

일반적으로 컨테이너의 메인 프로세스에 종료 Signal을 전달하고, 지정된 시간 안에 종료되지 않으면 강제 종료할 수 있다.

여기서 중요한 점은 `docker stop`이 컨테이너를 삭제하는 명령어가 아니라는 사실이다.

**docker stop은 컨테이너의 실행을 중지한다.**

**컨테이너 객체와 설정은 남아 있을 수 있다.**

이 차이를 이해하면 컨테이너의 생명주기를 더 쉽게 파악할 수 있다.

---

### docker ps와 docker ps -a의 차이

컨테이너를 중지한 다음 다음 명령어를 실행한다.

```bash
docker ps
```

중지된 컨테이너는 기본 목록에 나타나지 않는다.

`docker ps`는 기본적으로 현재 실행 중인 컨테이너를 보여주기 때문이다.

하지만 컨테이너가 삭제된 것은 아니다.

중지된 컨테이너까지 확인하려면 다음 명령어를 사용한다.

```bash
docker ps -a
```

`-a`는 `--all`의 약자이다.

모든 컨테이너를 조회한다는 의미이다.

출력 예시:

```text
CONTAINER ID   IMAGE                 STATUS                     NAMES
abc123def456   nginx:1.23.1-alpine   Exited (0) 10 seconds ago  webserver1
```

여기서 다음 부분을 살펴보자.

```text
Exited (0)
```

이는 컨테이너의 메인 프로세스가 종료 코드 0으로 종료되었다는 의미이다.

일반적으로 종료 코드 0은 정상적인 프로그램 종료를 나타낸다.

다만 종료 코드가 0이라는 사실만으로 Graceful Shutdown의 모든 과정이 성공했다고 보장할 수는 없다.

Graceful Shutdown은 애플리케이션이 종료 요청을 받았을 때 진행 중인 작업을 적절하게 마무리하고 자원을 정리하는 과정을 의미한다.

따라서 실제 애플리케이션이 정상적으로 종료되었는지는 종료 코드뿐 아니라 로그와 애플리케이션의 종료 처리 방식도 함께 확인해야 한다.

#### docker ps와 docker ps -a 비교

| 명령어 | 조회 대상 |
|---|---|
| `docker ps` | 실행 중인 컨테이너 |
| `docker ps -a` | 실행 중이거나 종료된 모든 컨테이너 |
| `docker container ls` | 실행 중인 컨테이너 |
| `docker container ls -a` | 모든 컨테이너 |

이처럼 Docker CLI는 동일한 기능을 여러 명령어 형태로 제공하기도 한다.

---

### 중지한 컨테이너 다시 실행하기: docker start

중지한 컨테이너는 삭제되지 않았다면 다시 실행할 수 있다.

다음 명령어를 사용한다.

```bash
docker start webserver1
```

정상적으로 실행되면 컨테이너 이름이 출력된다.

```text
webserver1
```

이제 다시 실행 중인 컨테이너 목록을 확인한다.

```bash
docker ps
```

출력 예시:

```text
CONTAINER ID   IMAGE                 STATUS      NAMES
abc123def456   nginx:1.23.1-alpine   Up 3 sec    webserver1
```

여기서 중요한 차이를 이해해야 한다.

`docker run`은 새로운 컨테이너를 생성하고 실행한다.

반면 `docker start`는 기존에 생성되어 있던 컨테이너를 다시 실행한다.

| 명령어 | 역할 |
|---|---|
| `docker run` | 새로운 컨테이너 생성 및 실행 |
| `docker stop` | 실행 중인 컨테이너 중지 |
| `docker start` | 중지된 컨테이너 재실행 |
| `docker restart` | 컨테이너 재시작 |

예를 들어 `docker stop` 이후 `docker start`를 실행한다면 기존 컨테이너의 설정을 사용하여 다시 실행할 수 있다.

반면 `docker run`으로 새 컨테이너를 생성하면 새로운 컨테이너 ID와 쓰기 가능한 파일 시스템 계층이 생성될 수 있다.

이러한 차이는 컨테이너에 저장된 데이터와 설정을 관리할 때 중요하다.

---

### Docker 컨테이너 삭제하기: docker rm

컨테이너가 더 이상 필요하지 않다면 삭제할 수 있다.

다음 명령어를 사용한다.

```bash
docker stop webserver1
```

컨테이너를 중지한 뒤 삭제한다.

```bash
docker rm webserver1
```

이 명령어는 `webserver1` 컨테이너를 삭제한다.

컨테이너가 삭제되면 해당 컨테이너의 설정과 쓰기 가능한 파일 시스템 계층도 제거된다.

하지만 이미지까지 자동으로 삭제되는 것은 아니다.

#### 컨테이너와 이미지의 차이

컨테이너를 삭제한 다음 다음 명령어를 실행해보자.

```bash
docker images
```

출력 예시:

```text
REPOSITORY   TAG
nginx        1.23.1-alpine
```

이미지는 여전히 존재할 수 있다.

따라서 동일한 이미지를 이용하여 새로운 컨테이너를 실행할 수 있다.

```bash
docker run -d \
  --name webserver2 \
  nginx:1.23.1-alpine
```

컨테이너와 이미지의 생명주기는 서로 다르다.

```mermaid
flowchart TD
    A["Docker Image"] --> B["Container A"]
    A --> C["Container B"]

    B --> D["docker rm"]

    D --> E["Container A 삭제"]

    A --> F["Docker Image 유지"]

    C --> G["Container B 실행 유지"]
```

이미지 자체를 삭제하려면 별도의 명령어를 사용해야 한다.

```bash
docker rmi nginx:1.23.1-alpine
```

다만 해당 이미지를 사용하는 컨테이너가 남아 있다면 삭제가 제한될 수 있다.

#### docker rm과 docker rmi 비교

| 명령어 | 삭제 대상 |
|---|---|
| `docker rm` | 컨테이너 |
| `docker rmi` | 이미지 |
| `docker container rm` | 컨테이너 |
| `docker image rm` | 이미지 |

따라서 컨테이너를 정리할 때는 무엇을 삭제하려는지 명확하게 구분해야 한다.

---

### Docker 컨테이너의 생명주기

지금까지 실행한 명령어를 바탕으로 컨테이너의 생명주기를 정리해보자.

```mermaid
stateDiagram-v2
    [*] --> Created: docker create

    Created --> Running: docker start

    Running --> Exited: docker stop

    Exited --> Running: docker start

    Running --> Exited: Process Exit

    Exited --> Removed: docker rm

    Removed --> [*]
```

대표적인 상태는 다음과 같다.

| 상태 | 설명 |
|---|---|
| Created | 컨테이너가 생성되었지만 실행되지 않은 상태 |
| Running | 컨테이너의 메인 프로세스가 실행 중인 상태 |
| Exited | 컨테이너의 메인 프로세스가 종료된 상태 |
| Removed | 컨테이너가 삭제된 상태 |

실제로 Docker에는 Paused, Restarting, Dead 등의 상태도 존재할 수 있다.

하지만 기본적인 컨테이너 관리에서는 생성, 실행, 중지, 삭제의 흐름을 먼저 이해하는 것이 중요하다.

여기서 핵심은 컨테이너를 독립적인 가상 머신이 아니라 **실행 상태를 가진 프로세스 환경**으로 이해하는 것이다.

컨테이너는 반드시 운영체제를 다시 부팅해야만 실행되는 구조가 아니다.

기존의 Linux Kernel을 이용하여 애플리케이션 프로세스를 실행한다.

---

### Docker 이미지를 미리 다운로드하지 않아도 실행할 수 있을까?

앞에서는 Nginx 이미지를 다음과 같이 먼저 다운로드했다.

```bash
docker pull nginx:1.23.1-alpine
```

이후 `docker run`으로 컨테이너를 실행했다.

하지만 이미지를 반드시 먼저 다운로드해야만 하는 것은 아니다.

Docker는 `docker run`을 실행할 때 필요한 이미지가 로컬에 존재하는지 확인한다.

로컬에 이미지가 없으면 기본 설정에서는 Registry에서 해당 이미지를 다운로드하려고 시도한다.

즉 다음 명령어만으로도 이미지를 다운로드하고 컨테이너를 실행할 수 있다.

```bash
docker run -d \
  --name nginx-auto \
  nginx:stable-alpine
```

이 명령어는 다음과 같은 흐름으로 처리된다.

```mermaid
flowchart TD
    A["docker run 실행"] --> B{"로컬 이미지 존재?"}

    B -->|"Yes"| C["기존 이미지 사용"]

    B -->|"No"| D["Registry에서 이미지 다운로드"]

    D --> E["Image Layer 저장"]

    C --> F["Container 생성"]
    E --> F

    F --> G["Container 실행"]
```

이 동작은 Docker의 기본 이미지 Pull 정책과 관련된다.

현재 `docker run`에서는 다음과 같은 Pull 정책을 사용할 수 있다.

| 옵션 | 동작 |
|---|---|
| `--pull=missing` | 로컬에 이미지가 없으면 다운로드 |
| `--pull=always` | 실행 전에 이미지 다운로드 시도 |
| `--pull=never` | 로컬 이미지만 사용 |

기본적인 동작은 `missing` 정책이다.

따라서 이미지가 로컬에 존재한다면 해당 이미지를 사용할 수 있다.

반대로 로컬에 이미지가 없다면 Registry에서 다운로드를 시도한다.

---

### Docker 샘플 애플리케이션 실행하기

Docker에서는 컨테이너 사용 방법을 이해하기 위한 샘플 애플리케이션도 제공해 왔다.

대표적인 예제가 `docker/getting-started` 이미지이다.

이 이미지는 Docker의 기본적인 사용 방법을 웹페이지 형태로 제공한다.

기존 PWD에서는 다음과 같은 이미지를 사용했다.

```text
docker/getting-started:pwd
```

이미지 이름을 구분하면 다음과 같다.

| 구성 | 의미 |
|---|---|
| `docker` | Docker Hub의 Namespace |
| `getting-started` | 이미지 Repository |
| `pwd` | 이미지 Tag |

#### 샘플 컨테이너 실행

기존 환경에서 사용한 명령어는 다음과 같은 형태이다.

```bash
docker run -d \
  -p 80:80 \
  --name pwd-container \
  docker/getting-started:pwd
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `-d` | 백그라운드 실행 |
| `-p 80:80` | 호스트 80번 포트를 컨테이너 80번 포트에 연결 |
| `--name pwd-container` | 컨테이너 이름 지정 |
| `docker/getting-started:pwd` | 사용할 Docker 샘플 이미지 |

이 명령어를 실행하면 로컬에 해당 이미지가 있는지 확인한다.

이미지가 없다면 Docker Hub에서 다운로드하려고 시도한다.

다운로드가 완료되면 컨테이너를 생성하고 실행한다.

이때 Docker Hub에서 이미지가 제공되지 않거나 실행 환경과 호환되지 않으면 실행에 실패할 수 있다.

`pwd` Tag는 기존 PWD 환경에서 사용하던 예제이므로 새로운 환경에서는 이미지의 지원 상태를 확인해야 한다.

#### Docker 샘플 웹페이지 확인

컨테이너가 실행되었다면 다음 명령어로 상태를 확인한다.

```bash
docker ps
```

출력 예시:

```text
CONTAINER ID   IMAGE                        PORTS               NAMES
abc123         docker/getting-started:pwd   0.0.0.0:80->80/tcp  pwd-container
```

Docker Host에서 다음 주소로 접근할 수 있다.

```text
http://localhost
```

또는 다음 명령어로 확인할 수 있다.

```bash
curl http://localhost:80
```

정상적으로 실행되면 Docker 사용 방법을 설명하는 웹페이지의 HTML을 확인할 수 있다.

단, 이 주소는 Docker Host에서 접속하는 경우의 예시이다.

다른 컴퓨터에서 원격 Docker Host에 접속하려면 해당 호스트의 IP 주소와 네트워크 설정을 확인해야 한다.

---

### Docker의 Getting Started 샘플은 무엇을 보여줄까?

Getting Started 샘플은 Docker의 기본적인 기능을 설명하기 위한 애플리케이션이다.

대표적으로 다음 개념을 확인할 수 있다.

- Docker Image
- Docker Container
- Detached Mode
- Port Publishing
- 이미지 다운로드
- 컨테이너 실행
- Docker CLI

예를 들어 다음 명령어를 살펴보자.

```bash
docker run -d \
  -p 80:80 \
  docker/getting-started
```

이 명령어는 Docker Getting Started 이미지를 기반으로 웹 애플리케이션을 실행한다.

호스트의 80번 포트와 컨테이너의 80번 포트를 연결한다.

정상적으로 실행되었다면 브라우저에서 다음 주소에 접근할 수 있다.

```text
http://localhost
```

현재 Docker Hub에는 `docker/getting-started` 이미지가 등록되어 있지만, 해당 이미지는 오래전에 업데이트된 예제이다.

따라서 Docker의 기본 구조를 이해하기 위한 참고 대상으로 활용하고, 실제 애플리케이션 배포에는 유지보수되는 최신 이미지를 선택하는 것이 좋다.

---

### Docker Port Publishing에서 -p와 -P의 차이

Docker의 Port Publishing에서는 소문자 `-p`와 대문자 `-P`를 구분해야 한다.

두 옵션은 서로 다른 의미를 가진다.

#### -p 옵션

`-p`는 호스트 포트와 컨테이너 포트를 명시적으로 연결한다.

예를 들어 다음과 같다.

```bash
docker run -d \
  -p 8001:80 \
  nginx:stable-alpine
```

이 명령어는 호스트의 8001번 포트를 컨테이너의 80번 포트에 연결한다.

#### -P 옵션

반면 `-P`는 이미지에서 노출 대상으로 선언된 포트를 호스트의 사용 가능한 포트에 자동으로 게시한다.

```bash
docker run -d \
  -P \
  nginx:stable-alpine
```

이 경우 Docker가 호스트 포트를 자동으로 할당할 수 있다.

예를 들어 다음과 같은 결과가 나타날 수 있다.

```text
0.0.0.0:32768->80/tcp
```

호스트 포트 번호는 환경에 따라 달라진다.

#### 비교

| 옵션 | 의미 | Host Port |
|---|---|---|
| `-p 8001:80` | 명시적인 포트 매핑 | 8001 |
| `-P` | 선언된 포트를 자동 게시 | 자동 할당 |

여기서 `-P`는 모든 컨테이너 내부 포트를 무조건 공개한다는 뜻이 아니다.

Dockerfile의 `EXPOSE` 또는 실행 옵션으로 노출 대상으로 선언된 포트를 기준으로 동작한다.

또한 `EXPOSE` 자체는 호스트 포트를 게시하지 않는다.

이 차이를 이해하면 실제 서비스의 외부 접근 설정을 더 정확하게 구성할 수 있다.

---

### Play with Docker Swarm이란?

PWD에서는 단일 Docker 컨테이너뿐 아니라 여러 Docker Host를 이용한 클러스터 구성도 테스트할 수 있었다.

여기서 사용하는 대표적인 기술이 Docker Swarm이다.

Docker Swarm은 여러 Docker Host를 하나의 클러스터로 구성하여 컨테이너 서비스를 배포하고 관리하는 기능이다.

일반적인 Docker CLI에서는 하나의 Docker Host에 컨테이너를 생성한다.

하지만 Docker Swarm에서는 여러 Node를 이용하여 서비스를 실행할 수 있다.

```mermaid
flowchart TD
    A["Docker Swarm Cluster"] --> B["Manager Node"]

    B --> C["Worker Node 1"]
    B --> D["Worker Node 2"]

    C --> E["Container A"]
    C --> F["Container B"]

    D --> G["Container C"]
    D --> H["Container D"]
```

Manager Node는 클러스터의 상태를 관리하고 서비스 실행을 조정한다.

Worker Node는 할당된 Task를 실행할 수 있다.

이러한 구조를 통해 여러 서버에 컨테이너를 분산 배포할 수 있다.

#### 기존 PWD에서 제공하던 Swarm 환경

PWD에서는 여러 인스턴스를 생성하여 Swarm을 구성할 수 있었다.

예를 들어 다음과 같이 두 개의 인스턴스를 생성한다고 가정하자.

```text
PWD Session
├── Instance 1
└── Instance 2
```

각 인스턴스에는 Docker 실행 환경이 제공되었다.

따라서 Instance 1을 Manager Node로 사용하고 Instance 2를 Worker Node로 연결하는 구성을 테스트할 수 있었다.

```mermaid
flowchart TD
    A["PWD Session"] --> B["Instance 1"]
    A --> C["Instance 2"]

    B --> D["Swarm Manager"]
    C --> E["Swarm Worker"]

    D --> F["Swarm Cluster"]
    E --> F
```

이러한 환경에서는 여러 서버를 직접 구축하지 않고도 Docker Swarm의 기본 동작을 확인할 수 있었다.

---

### Docker Swarm의 주요 기능

Docker Swarm은 여러 Docker Host를 관리하기 위한 기능을 제공한다.

대표적으로 다음과 같다.

| 기능 | 설명 |
|---|---|
| Cluster Management | 여러 Docker Host를 하나의 클러스터로 관리 |
| Service Deployment | 서비스 단위로 컨테이너 실행 |
| Replica Management | 원하는 컨테이너 수 유지 |
| Scheduling | 실행할 Node 결정 |
| Rolling Update | 서비스 버전의 점진적인 교체 |
| Service Discovery | 서비스 이름 기반 접근 |
| Overlay Network | 여러 Docker Host 사이의 컨테이너 네트워크 |
| Desired State | 선언한 서비스 상태 유지 |

예를 들어 Nginx 서비스를 Replica 3개로 실행한다고 가정하자.

```bash
docker service create \
  --name nginx-service \
  --replicas 3 \
  nginx:stable-alpine
```

이 명령어는 Swarm에 Nginx 서비스의 Replica를 3개 유지하도록 요청한다.

Docker Swarm은 해당 서비스를 클러스터의 Node에 배치한다.

단, `docker service create`는 Docker Engine이 Swarm Mode에 참여하고 있어야 사용할 수 있다.

또한 Replica가 3개라고 해서 반드시 서로 다른 세 개의 Node에 하나씩 배치된다는 의미는 아니다.

실제 배치는 Node의 가용 상태와 Scheduling 조건에 따라 달라진다.

---

### Docker Swarm 클러스터 구성 흐름

Docker Swarm을 구성하려면 먼저 Manager Node를 생성해야 한다.

Docker Engine이 설치된 Linux Host에서 다음 명령어를 실행할 수 있다.

```bash
docker swarm init
```

여러 네트워크 인터페이스가 존재한다면 광고할 주소를 명시해야 할 수 있다.

```bash
docker swarm init \
  --advertise-addr <MANAGER_IP>
```

이 명령어를 실행하면 해당 Docker Engine이 Swarm Manager로 초기화된다.

이후 Worker Node를 추가하려면 Join Token을 확인한다.

```bash
docker swarm join-token worker
```

출력되는 Join 명령어는 다음과 같은 형태이다.

```bash
docker swarm join \
  --token <WORKER_JOIN_TOKEN> \
  <MANAGER_IP>:2377
```

다른 Docker Host에서 이 명령어를 실행하면 해당 Host가 Swarm에 참여할 수 있다.

Join Token은 클러스터에 참여할 수 있는 권한과 관련되므로 외부에 공개하지 않아야 한다.

클러스터에 참여한 Node 목록은 Manager에서 다음 명령어로 확인할 수 있다.

```bash
docker node ls
```

출력 예시:

```text
ID        HOSTNAME    STATUS   AVAILABILITY   MANAGER STATUS
abc123    manager     Ready    Active         Leader
def456    worker1     Ready    Active
```

실제 Node ID와 Hostname은 환경에 따라 달라진다.

이렇게 여러 Docker Host를 연결하면 하나의 Swarm Cluster를 구성할 수 있다.

다만 실제 클러스터 환경에서는 Node 간 통신을 위한 네트워크 포트와 방화벽 설정도 필요하다.

특히 신뢰할 수 없는 네트워크에 Swarm 관리 포트를 무분별하게 공개해서는 안 된다.

---

### 현재 환경에서 동일한 실습을 재현하는 방법

기존 PWD의 호스팅 서비스는 종료되었지만 Docker CLI와 컨테이너 실행 기능은 그대로 사용할 수 있다.

따라서 현재는 Docker Desktop이나 Ubuntu Linux 환경에서 동일한 실습을 재현할 수 있다.

#### Docker Desktop 환경

macOS나 Windows에서는 Docker Desktop을 사용할 수 있다.

Docker Desktop은 Docker Engine을 실행하기 위한 환경과 관리 도구를 제공한다.

특히 macOS에서는 Linux 컨테이너 실행을 위해 내부적으로 Linux VM을 사용할 수 있다.

개념적으로 다음과 같은 구조이다.

```mermaid
flowchart TD
    A["Mac"] --> B["macOS"]

    B --> C["Docker Desktop"]

    C --> D["Linux VM"]

    D --> E["Docker Engine"]

    E --> F["Nginx Container"]
```

사용자는 macOS Terminal에서 Docker CLI를 실행할 수 있다.

하지만 실제 Linux Container는 Docker Desktop이 관리하는 Linux 실행 환경에서 동작한다.

#### Ubuntu Linux 환경

Ubuntu에 Docker Engine을 직접 설치했다면 다음과 같은 구조가 된다.

```mermaid
flowchart TD
    A["Physical Server 또는 VM"] --> B["Ubuntu Linux"]

    B --> C["Linux Kernel"]

    C --> D["Docker Engine"]

    D --> E["Nginx Container"]
```

이 환경에서는 Docker Engine이 Ubuntu의 Linux Kernel을 사용하여 컨테이너를 실행한다.

두 환경 모두 동일한 Docker CLI 명령어를 사용할 수 있다.

---

### 현재 Docker 환경에서 Nginx 실행하기

기존 PWD에서 수행했던 작업을 현재 Docker 환경에서 다시 실행해보자.

이번에는 유지보수되는 Nginx 이미지 계열을 사용한다.

#### 1. Docker 실행 상태 확인

먼저 다음 명령어를 실행한다.

```bash
docker version
```

정상적으로 연결되었다면 Docker Client와 Server의 버전 정보를 확인할 수 있다.

Docker Engine이 실행되지 않는다면 Server 정보 조회 과정에서 오류가 발생할 수 있다.

#### 2. Docker 이미지 목록 확인

```bash
docker images
```

현재 로컬에 저장된 이미지 목록을 확인한다.

#### 3. Nginx 이미지 다운로드

```bash
docker pull nginx:stable-alpine
```

정상적으로 다운로드되면 해당 이미지를 사용할 수 있다.

#### 4. Nginx 컨테이너 실행

```bash
docker run -d \
  --name webserver1 \
  -p 127.0.0.1:8001:80 \
  nginx:stable-alpine
```

여기서는 기존 실습과 달리 다음과 같이 명시했다.

```text
127.0.0.1:8001:80
```

이 설정은 호스트의 Loopback Interface에 포트를 바인딩하기 위한 것이다.

로컬 환경에서 간단하게 웹 서비스를 확인하는 목적이라면 모든 네트워크 인터페이스에 공개하는 것보다 적절하다.

다만 VM 내부에 Docker를 설치했다면 호스트 PC에서의 접근 방식은 VM 네트워크 설정에 따라 달라질 수 있다.

#### 5. 컨테이너 실행 상태 확인

```bash
docker ps
```

출력 예시:

```text
CONTAINER ID   IMAGE                 PORTS
abc123def456   nginx:stable-alpine   127.0.0.1:8001->80/tcp
```

#### 6. 웹 서버 접속 확인

```bash
curl -I http://127.0.0.1:8001
```

정상적인 경우 다음과 유사한 결과를 확인할 수 있다.

```text
HTTP/1.1 200 OK
Server: nginx
Content-Type: text/html
```

이 결과는 Nginx가 HTTP 요청을 정상적으로 처리하고 있다는 의미이다.

브라우저에서는 다음 주소에 접근한다.

```text
http://127.0.0.1:8001
```

정상적으로 접속된다면 Nginx 기본 화면이 표시된다.

#### 7. 컨테이너 로그 확인

```bash
docker logs webserver1
```

이 명령어는 컨테이너의 표준 출력 및 오류 로그를 조회한다.

Nginx에 요청을 보낸 기록 등이 표시될 수 있다.

로그를 실시간으로 확인하려면 다음 명령어를 사용할 수 있다.

```bash
docker logs -f webserver1
```

`-f`는 로그를 계속 따라가며 출력하는 옵션이다.

#### 8. 컨테이너 중지

```bash
docker stop webserver1
```

#### 9. 모든 컨테이너 조회

```bash
docker ps -a
```

#### 10. 컨테이너 삭제

```bash
docker rm webserver1
```

이 과정을 통해 기존 PWD에서 수행했던 주요 명령어를 로컬 Docker 환경에서도 동일하게 확인할 수 있다.

---

### UTM 환경에서 실습할 때 주의할 점

Apple Silicon 기반 Mac에서 UTM을 이용하여 Ubuntu VM을 구성했다면 Docker Engine은 VM 내부에서 실행된다.

따라서 macOS와 Ubuntu VM은 서로 다른 네트워크 환경을 가질 수 있다.

예를 들어 다음 구조를 생각해보자.

```mermaid
flowchart TD
    A["Mac Browser"] --> B["macOS Network"]

    B --> C["UTM Virtual Network"]

    C --> D["Ubuntu VM"]

    D --> E["Docker Host Port 8001"]

    E --> F["Nginx Container Port 80"]
```

Ubuntu VM 내부에서 다음 명령어를 실행했다고 가정하자.

```bash
docker run -d \
  -p 8001:80 \
  --name webserver1 \
  nginx:stable-alpine
```

Ubuntu VM 내부에서는 다음 명령어로 접속을 확인할 수 있다.

```bash
curl http://localhost:8001
```

하지만 macOS 브라우저에서 다음 주소를 입력한다고 해서 항상 Ubuntu VM의 Nginx에 접근할 수 있는 것은 아니다.

```text
http://localhost:8001
```

macOS의 `localhost`와 Ubuntu VM의 `localhost`는 서로 다른 네트워크 환경을 가리키기 때문이다.

따라서 macOS에서 접근하려면 UTM의 네트워크 설정을 확인해야 한다.

대표적인 방식은 다음과 같다.

| 네트워크 방식 | 특징 |
|---|---|
| Shared Network | NAT 기반 가상 네트워크 사용 |
| Bridged Network | VM이 물리 네트워크에 직접 연결되는 방식 |
| Port Forwarding | 호스트의 특정 포트를 VM으로 전달 |

예를 들어 Bridged Network를 사용하고 네트워크에서 직접 연결을 허용한다면 Ubuntu VM의 IP 주소를 이용하여 접근할 수 있다.

```text
http://<UBUNTU_VM_IP>:8001
```

이때 Docker 컨테이너의 포트가 VM의 외부 인터페이스에서 접근 가능한 상태여야 한다.

또한 Ubuntu의 방화벽과 VM 네트워크 설정을 함께 확인해야 한다.

이러한 과정은 기존 PWD에서 `OPEN PORT` 기능이 처리해 주던 외부 접속 흐름을 이해하는 데도 도움이 된다.

---

### Docker 컨테이너 실행 과정에서 자주 발생하는 문제

#### 1. 이미지가 존재하지 않는 경우

`docker run`을 실행했는데 로컬에 이미지가 없을 수 있다.

기본 설정에서는 Docker가 Registry에서 이미지를 다운로드하려고 시도한다.

다만 이미지 이름이 잘못되었거나 Registry에서 제공되지 않는다면 오류가 발생할 수 있다.

이때는 다음 명령어로 이미지 이름과 태그를 확인한다.

```bash
docker pull nginx:stable-alpine
```

#### 2. Host Port가 이미 사용 중인 경우

이미 다른 애플리케이션이 8001번 포트를 사용하고 있다면 새로운 컨테이너의 포트 게시가 실패할 수 있다.

Linux 환경에서는 다음 명령어로 포트 사용 상태를 확인할 수 있다.

```bash
sudo ss -lntp
```

또는 Docker 컨테이너 목록에서 포트 매핑을 확인할 수 있다.

```bash
docker ps
```

필요하다면 다른 Host Port를 사용한다.

```bash
docker run -d \
  -p 8002:80 \
  --name nginx-test \
  nginx:stable-alpine
```

#### 3. 컨테이너는 실행되지만 웹페이지가 열리지 않는 경우

다음 항목을 확인해야 한다.

- 컨테이너가 실제로 실행 중인지
- 애플리케이션이 올바른 Container Port에서 Listen하고 있는지
- Host Port와 Container Port가 올바르게 연결되었는지
- 호스트 방화벽에서 해당 포트를 허용하는지
- VM의 네트워크가 외부 접근을 허용하는지

먼저 다음 명령어로 컨테이너를 확인한다.

```bash
docker ps
```

그다음 포트 매핑을 확인한다.

```bash
docker port webserver1
```

출력 예시:

```text
80/tcp -> 127.0.0.1:8001
```

해당 결과는 컨테이너의 80번 포트가 호스트의 8001번 포트에 연결되어 있다는 의미이다.

#### 4. docker ps에 컨테이너가 나타나지 않는 경우

컨테이너가 종료되었을 수 있다.

다음 명령어를 사용한다.

```bash
docker ps -a
```

종료된 컨테이너가 있다면 로그를 확인한다.

```bash
docker logs <CONTAINER_NAME>
```

필요한 경우 컨테이너를 다시 실행한다.

```bash
docker start <CONTAINER_NAME>
```

단, 애플리케이션 자체에 문제가 있어 종료되었다면 다시 시작해도 동일한 문제가 발생할 수 있다.

따라서 종료 원인을 먼저 확인하는 것이 중요하다.

#### 5. 컨테이너를 삭제했는데 이미지가 남아 있는 경우

이는 정상적인 동작이다.

컨테이너와 이미지는 서로 다른 Docker 객체이기 때문이다.

```bash
docker rm webserver1
```

이 명령어는 컨테이너를 삭제한다.

이미지를 삭제하려면 별도의 명령어를 사용해야 한다.

```bash
docker image rm nginx:stable-alpine
```

---

### 실무에서 활용할 수 있는 12가지 아이디어

Play with Docker는 임시 Docker 환경이었지만 그 안에서 사용했던 명령어와 개념은 실제 운영 환경에서도 활용된다.

특히 이미지, 컨테이너, 네트워크, 프로세스 생명주기를 이해하면 Docker를 이용한 서비스 운영에 도움이 된다.

#### 1. 컨테이너 실행 환경을 일관되게 구성한다

Docker 이미지를 이용하면 개발과 테스트 환경에서 동일한 애플리케이션 패키지를 사용할 수 있다.

이러한 방식은 실행 환경 차이로 발생하는 문제를 줄이는 데 도움이 된다.

#### 2. 컨테이너 생성과 이미지 다운로드를 구분한다

`docker pull`은 이미지를 다운로드하는 명령어이다.

반면 `docker run`은 이미지를 기반으로 컨테이너를 생성하고 실행한다.

두 명령어의 책임을 구분하면 Docker의 이미지와 컨테이너 구조를 쉽게 이해할 수 있다.

#### 3. 이미지 Tag를 명확하게 관리한다

이미지 Tag를 사용하면 서로 다른 버전의 애플리케이션 이미지를 구분할 수 있다.

다만 Tag는 변경될 수 있으므로 운영 환경에서는 필요에 따라 Digest를 이용하여 이미지 내용을 고정할 수 있다.

#### 4. 애플리케이션별 Container Port를 명확하게 정의한다

컨테이너 내부에서 사용하는 포트와 호스트에서 공개하는 포트는 서로 다를 수 있다.

따라서 Dockerfile과 실행 설정에서 애플리케이션이 실제로 사용하는 포트를 명확하게 관리해야 한다.

#### 5. 불필요한 포트 공개를 줄인다

모든 컨테이너의 포트를 외부에 공개할 필요는 없다.

예를 들어 Backend와 Database 사이의 내부 통신에 사용하는 포트를 외부에 직접 공개하면 보안 위험이 증가할 수 있다.

따라서 외부에서 접근해야 하는 서비스만 필요한 범위에 공개하는 것이 좋다.

#### 6. 컨테이너 로그를 활용하여 오류를 분석한다

컨테이너가 정상적으로 시작되지 않는다면 `docker logs`를 이용하여 오류를 확인할 수 있다.

실제 운영 환경에서는 이러한 로그를 중앙 로그 수집 시스템과 연결할 수도 있다.

#### 7. 컨테이너의 종료 코드를 확인한다

컨테이너가 종료되었다면 종료 코드와 로그를 확인해야 한다.

종료 코드 0은 일반적으로 정상 종료를 의미하지만 애플리케이션의 모든 작업이 정상적으로 완료되었다는 보장은 아니다.

#### 8. 컨테이너 재시작 정책을 활용한다

운영 환경에서는 컨테이너가 예기치 않게 종료될 수 있다.

이러한 경우 Docker의 Restart Policy를 이용하여 재시작 동작을 설정할 수 있다.

다만 재시작 정책만으로 장애 원인을 해결할 수는 없으므로 로그와 모니터링을 함께 구성해야 한다.

#### 9. 컨테이너와 데이터의 생명주기를 분리한다

컨테이너는 삭제되거나 교체될 수 있다.

따라서 지속적으로 유지해야 하는 데이터는 Docker Volume이나 외부 저장소에 저장하는 것이 적절하다.

#### 10. Docker의 네트워크 구조를 이해한다

Port Publishing은 컨테이너와 호스트 사이의 네트워크 연결을 구성하는 기능이다.

이 구조를 이해하면 이후 Docker Bridge Network와 Overlay Network, Kubernetes Service 등의 개념도 쉽게 연결할 수 있다.

#### 11. Docker Swarm과 단일 Docker Host의 차이를 이해한다

단일 Docker Host에서는 하나의 서버에서 컨테이너를 실행한다.

반면 Docker Swarm은 여러 Docker Host를 하나의 클러스터로 구성할 수 있다.

이를 통해 서비스 배포와 Replica 관리, 장애 대응 등의 기능을 사용할 수 있다.

#### 12. 로컬 테스트와 운영 환경을 구분한다

로컬 테스트에서는 단순히 컨테이너가 실행되고 HTTP 응답이 반환되는지만 확인할 수 있다.

하지만 운영 환경에서는 추가적인 고려 사항이 필요하다.

예를 들어 다음과 같다.

- 이미지 보안
- CPU 및 Memory 제한
- Health Check
- 로그 수집
- 모니터링
- 네트워크 접근 제어
- 데이터 지속성
- 장애 복구
- 배포 자동화

따라서 Docker CLI를 이용하여 컨테이너를 실행하는 것은 서비스 운영의 시작 단계라고 이해해야 한다.

---

### Docker와 Kubernetes의 연결 관계

Docker의 기본적인 사용 방법을 이해하면 Kubernetes를 이해하는 데도 도움이 된다.

예를 들어 Docker에서는 다음 명령어로 컨테이너를 실행한다.

```bash
docker run -d nginx:stable-alpine
```

반면 Kubernetes에서는 Pod를 이용하여 컨테이너화된 애플리케이션을 실행할 수 있다.

두 기술은 목적과 관리 방식이 다르지만 모두 컨테이너 이미지를 활용할 수 있다.

```mermaid
flowchart TD
    A["Application Source"] --> B["Container Image"]

    B --> C["Container Registry"]

    C --> D["Docker Runtime Environment"]
    C --> E["Kubernetes Cluster"]

    D --> F["Docker Container"]

    E --> G["Pod"]

    G --> H["Application Container"]
```

Docker에서는 `docker run`을 이용하여 컨테이너를 실행한다.

Kubernetes에서는 Pod와 Deployment 등의 리소스를 사용하여 애플리케이션의 실행 상태를 관리한다.

또한 Docker의 Port Publishing과 Kubernetes의 Service는 모두 네트워크 연결에 관련된 개념이지만 구현 방식과 역할이 완전히 동일하지는 않다.

Docker Port Publishing은 호스트와 컨테이너 사이의 포트 연결을 설정한다.

Kubernetes Service는 Pod 집합에 대한 안정적인 네트워크 접근 지점을 제공한다.

이러한 차이를 구분하면 Docker와 Kubernetes의 네트워크 구조를 더 정확하게 이해할 수 있다.

---

### 전체 명령어 정리

이번에 사용한 Docker 명령어를 정리해보자.

| 명령어 | 역할 |
|---|---|
| `docker version` | Docker Client 및 Server 버전 확인 |
| `docker images` | 로컬 이미지 목록 조회 |
| `docker image ls` | 로컬 이미지 목록 조회 |
| `docker pull` | 이미지 다운로드 |
| `docker run` | 컨테이너 생성 및 실행 |
| `docker ps` | 실행 중인 컨테이너 조회 |
| `docker ps -a` | 모든 컨테이너 조회 |
| `docker stop` | 컨테이너 중지 |
| `docker start` | 중지한 컨테이너 실행 |
| `docker restart` | 컨테이너 재시작 |
| `docker rm` | 컨테이너 삭제 |
| `docker rmi` | 이미지 삭제 |
| `docker logs` | 컨테이너 로그 조회 |
| `docker port` | 컨테이너 포트 매핑 확인 |
| `docker swarm init` | Swarm 초기화 |
| `docker swarm join` | Swarm Cluster 참여 |
| `docker node ls` | Swarm Node 목록 확인 |
| `docker service create` | Swarm Service 생성 |

Docker CLI의 명령어 구조를 이해할 때는 Linux 명령어와 유사한 부분이 있다는 점도 참고할 수 있다.

예를 들어 Linux에서 `ps`는 프로세스 정보를 조회하는 명령어이다.

Docker에서도 `docker ps`를 이용하여 컨테이너의 실행 상태를 확인한다.

다만 Docker의 `ps`는 호스트의 모든 Linux 프로세스를 그대로 출력하는 것이 아니라 Docker Engine이 관리하는 컨테이너를 조회한다.

이러한 차이를 이해하면 Docker CLI의 역할을 명확하게 파악할 수 있다.

---

### 정리

Play with Docker(PWD)는 웹 브라우저에서 Docker를 사용할 수 있도록 제공되었던 온라인 실행 환경이다.

사용자는 별도로 Docker Engine을 설치하지 않고도 임시 Docker 인스턴스를 생성하고 Docker CLI를 실행할 수 있었다.

기존 PWD에서는 Docker 계정으로 로그인한 다음 `Start`와 `ADD NEW INSTANCE`를 이용하여 실행 환경을 생성했다.

이후 Docker CLI를 사용하여 이미지를 다운로드하고 컨테이너를 실행할 수 있었다.

대표적으로 다음 명령어를 사용했다.

```bash
docker pull nginx:1.23.1-alpine
```

이 명령어는 Docker Hub에서 Nginx 이미지를 다운로드한다.

이후 다음 명령어를 이용하여 컨테이너를 실행했다.

```bash
docker run -d \
  -p 8001:80 \
  --name webserver1 \
  nginx:1.23.1-alpine
```

여기서 `-d`는 컨테이너를 백그라운드에서 실행한다는 의미이다.

`-p 8001:80`은 Docker Host의 8001번 포트와 컨테이너 내부의 80번 포트를 연결한다.

`--name`은 컨테이너의 이름을 지정한다.

컨테이너가 정상적으로 실행되었는지는 다음 명령어로 확인할 수 있다.

```bash
docker ps
```

이후 브라우저에서 해당 서비스에 접근하면 Nginx의 기본 웹페이지를 확인할 수 있다.

컨테이너를 중지하려면 다음 명령어를 사용한다.

```bash
docker stop webserver1
```

중지된 컨테이너는 다음 명령어로 조회할 수 있다.

```bash
docker ps -a
```

컨테이너를 삭제하려면 다음 명령어를 사용한다.

```bash
docker rm webserver1
```

이러한 과정을 통해 Docker Image와 Container의 관계를 이해할 수 있다.

Docker Image는 애플리케이션을 실행하기 위한 패키지이다.

Docker Container는 이미지를 기반으로 실행되는 독립적인 인스턴스이다.

컨테이너를 삭제하더라도 원본 이미지가 반드시 함께 삭제되는 것은 아니다.

또한 Docker는 이미지가 로컬에 존재하지 않을 경우 Registry에서 자동으로 다운로드하여 컨테이너를 실행할 수도 있다.

이러한 특징은 Docker를 이용한 애플리케이션 배포를 단순화한다.

네트워크 측면에서는 Port Publishing을 이해하는 것이 중요하다.

Docker는 Host Port와 Container Port를 연결하여 컨테이너 내부의 서비스를 외부에서 접근할 수 있도록 구성할 수 있다.

일반적인 Linux Bridge Network에서는 NAT와 방화벽 규칙 등을 활용하여 이러한 기능을 구현한다.

또한 Docker Swarm을 이용하면 여러 Docker Host를 하나의 클러스터로 구성할 수 있다.

따라서 단일 컨테이너 실행뿐 아니라 여러 서버를 이용한 서비스 배포와 관리 기능까지 확장할 수 있다.

현재 기존 Play with Docker의 호스팅 서비스는 종료되었지만 Docker CLI와 컨테이너 실행 방식은 동일한 원리로 사용할 수 있다.

Docker Desktop이나 Ubuntu Linux 환경을 구성하면 이미지 다운로드부터 컨테이너 실행, 네트워크 연결, 컨테이너 관리까지 동일한 과정을 재현할 수 있다.

**Play with Docker의 핵심은 웹 기반 실행 환경 자체보다 Docker Image를 다운로드하고, 컨테이너를 실행하며, 네트워크를 통해 서비스를 제공하는 전체 과정을 이해하는 데 있다.**

이러한 기본적인 Docker CLI의 동작을 이해하면 이후 Docker Engine, Docker Image, Docker Network, Docker Volume, Docker Compose, Docker Swarm 등의 기술을 학습할 때도 개념을 쉽게 연결할 수 있다.

#### 한 줄 요약

> Play with Docker(PWD)는 Docker 설치 없이 웹 브라우저에서 컨테이너를 실행하고 테스트할 수 있도록 제공되었던 환경이다. `docker pull`로 이미지를 다운로드하고, `docker run`으로 컨테이너를 실행하며, `-p` 옵션으로 Host Port와 Container Port를 연결하여 웹 서비스를 제공할 수 있다. 또한 `docker ps`, `docker stop`, `docker start`, `docker rm` 등의 명령어로 컨테이너의 생명주기를 관리할 수 있다. 기존 PWD 서비스는 종료되었지만 Docker Desktop이나 Ubuntu 환경에서 동일한 Docker 기능을 사용할 수 있다.
