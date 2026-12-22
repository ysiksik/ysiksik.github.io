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
