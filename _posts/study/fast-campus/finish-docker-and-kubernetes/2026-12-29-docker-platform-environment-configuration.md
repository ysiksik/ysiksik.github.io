---
layout: post
bigtitle: 'Part 1. Docker 컨테이너 빌드업!'
subtitle: Ch 2. docker 플랫폼 환경 구성
date: '2026-12-29 00:00:10 +0900'
categories:
    - finish-docker-and-kubernetes
comments: true
---

# Ch 2. docker 플랫폼 환경 구성 

# Ch 2. docker 플랫폼 환경 구성
* toc
{:toc}

## 01. Oracle VirtualBox 설치

### Docker 플랫폼 환경 구성 01: Oracle VirtualBox 설치와 하드웨어 가상화 원리

Docker는 애플리케이션을 컨테이너로 패키징하고 실행할 수 있도록 지원하는 플랫폼이다.

Docker를 사용하면 애플리케이션의 실행 환경을 이미지로 관리할 수 있으며, 동일한 이미지를 여러 환경에 배포할 수 있다.

하지만 Docker 컨테이너를 실행하기 위해서는 컨테이너 런타임이 동작하는 환경이 필요하다.

일반적인 Linux 컨테이너는 Linux Kernel의 Namespace와 Cgroups 등의 기능을 사용한다.

따라서 Linux 환경에서는 Docker Engine을 직접 설치하여 컨테이너를 실행할 수 있다.

반면 Windows나 macOS에서 Linux 컨테이너를 실행하려면 Linux 실행 환경이 별도로 필요할 수 있다.

이를 구성하는 대표적인 방법 중 하나가 가상 머신(Virtual Machine)을 사용하는 것이다.

이번에는 Windows 환경에서 Oracle VirtualBox를 설치하고, 이후 Ubuntu Linux와 Docker Engine을 실행하기 위한 기반을 구성한다.

전체 구성은 다음과 같다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Windows Host OS"]

    B --> C["Oracle VirtualBox"]

    C --> D["Ubuntu Virtual Machine"]

    D --> E["Linux Kernel"]

    E --> F["Docker Engine"]

    F --> G["Docker Container"]

    G --> H["Application"]
```

이 구조에서는 두 가지 가상화 기술이 함께 사용된다.

첫 번째는 VirtualBox가 제공하는 VM 가상화이다.

VirtualBox는 물리 하드웨어의 CPU, Memory, Storage 등의 자원을 가상 머신에 할당하고, 가상 머신이 독립적인 운영체제를 실행할 수 있도록 지원한다.

두 번째는 Docker가 사용하는 컨테이너 가상화이다.

Ubuntu VM 내부에 Docker Engine을 설치하면 Docker는 Ubuntu의 Linux Kernel을 활용하여 컨테이너를 실행한다.

따라서 VirtualBox와 Docker는 서로 다른 계층에서 동작한다.

**VirtualBox는 운영체제를 실행하기 위한 가상 하드웨어 환경을 제공하고, Docker는 해당 운영체제에서 애플리케이션을 격리하여 실행한다.**

이러한 구조를 이해하면 Docker를 처음 구성할 때 왜 가상 머신과 Linux 운영체제가 필요한지 명확하게 파악할 수 있다.

---

### Docker 플랫폼 환경 구성의 전체 과정

Docker를 직접 설치하여 사용하는 환경을 구축하려면 여러 단계의 작업이 필요하다.

전체 과정은 다음과 같이 구분할 수 있다.

| 단계 | 주요 작업 | 목표 |
|---|---|---|
| 1 | Oracle VirtualBox 설치 | VM 가상화 플랫폼 준비 |
| 2 | Ubuntu 22.04 설치 | Linux 운영체제 환경 구성 |
| 3 | Ubuntu Network 및 원격 접속 설정 | SSH 기반 관리 환경 준비 |
| 4 | Docker Engine 설치 및 확인 | 컨테이너 실행 환경 구성 |
| 5 | 컨테이너 기반 서비스 구축 | Nginx, Database 등 실행 |
| 6 | Portainer 설치 | Docker 리소스를 웹 GUI로 관리 |

첫 번째 단계에서는 Windows에 VirtualBox를 설치한다.

두 번째 단계에서는 VirtualBox를 이용하여 Ubuntu Linux 가상 머신을 생성한다.

세 번째 단계에서는 Ubuntu의 네트워크를 구성하고 SSH 원격 접속 환경을 준비한다.

네 번째 단계에서는 Ubuntu에 Docker Engine을 설치한다.

다섯 번째 단계에서는 실제 Docker Image를 다운로드하고 컨테이너를 실행한다.

마지막 단계에서는 Portainer를 사용하여 Docker 환경을 웹 브라우저에서 관리한다.

전체 흐름은 다음과 같다.

```mermaid
flowchart TD
    A["Oracle VirtualBox 설치"] --> B["Ubuntu VM 생성"]

    B --> C["Ubuntu Linux 설치"]

    C --> D["Network 및 SSH 설정"]

    D --> E["Docker Engine 설치"]

    E --> F["Docker Container 실행"]

    F --> G["Portainer 설치"]

    G --> H["Docker 플랫폼 관리"]
```

이 과정은 단순히 Docker를 실행하는 것을 넘어 운영체제와 가상화, 네트워크, 컨테이너 런타임의 관계를 이해하는 데 도움이 된다.

이번에는 첫 번째 단계인 Oracle VirtualBox 설치와 사전 준비 작업을 중심으로 살펴본다.

---

### Oracle VirtualBox란?

Oracle VirtualBox는 Oracle에서 제공하는 가상화 소프트웨어이다.

하나의 물리 컴퓨터에서 여러 개의 가상 머신을 생성하고 실행할 수 있도록 지원한다.

예를 들어 Windows를 사용하는 PC에서 Ubuntu Linux를 실행할 수 있다.

```text
Physical Computer
└── Windows 11
    └── Oracle VirtualBox
        ├── Ubuntu VM
        ├── Debian VM
        └── Rocky Linux VM
```

각 가상 머신은 자신에게 할당된 가상 CPU와 Memory, Disk, Network Interface를 이용하여 동작한다.

또한 가상 머신마다 별도의 운영체제를 설치할 수 있다.

따라서 실제 물리 서버를 여러 대 준비하지 않고도 다양한 운영체제 환경을 구성할 수 있다.

#### VirtualBox의 주요 특징

| 특징 | 설명 |
|---|---|
| 가상 머신 생성 | 하나의 컴퓨터에서 여러 VM 생성 |
| 다양한 Guest OS | Linux, Windows 등 지원되는 운영체제 실행 |
| CPU 가상화 | 물리 CPU의 가상화 기능 활용 |
| Memory 할당 | 가상 머신별 메모리 구성 |
| Virtual Disk | VM에서 사용할 가상 디스크 생성 |
| Virtual Network | NAT, Bridged, Host-Only 등 지원 |
| Snapshot | 특정 시점의 VM 상태 저장 |
| Clone | 기존 VM을 복제하여 새로운 VM 생성 |
| GUI 관리 | VirtualBox Manager를 이용한 관리 |
| CLI 관리 | VBoxManage를 이용한 자동화 |

VirtualBox는 개인 개발 환경이나 운영체제 테스트, 네트워크 구성 검증 등 다양한 목적으로 사용할 수 있다.

특히 Docker를 학습할 때는 Ubuntu VM을 생성한 뒤 Docker Engine을 직접 설치하는 방식으로 활용할 수 있다.

---

### Oracle VirtualBox가 필요한 이유

Windows에서 Docker를 사용하려면 반드시 VirtualBox를 설치해야 하는 것은 아니다.

Docker Desktop이나 WSL2 기반 Linux 환경을 사용하는 방법도 있다.

하지만 Docker의 내부 구조를 깊이 이해하려면 Linux 운영체제를 직접 구성하는 방법이 유용하다.

예를 들어 Docker Desktop을 사용하면 Docker Engine을 실행하기 위한 환경이 대부분 자동으로 구성된다.

반면 VirtualBox를 사용하면 다음 요소를 직접 관리할 수 있다.

- Linux 운영체제 설치
- Linux Kernel 확인
- 네트워크 인터페이스 구성
- IP 주소 및 Routing 설정
- SSH 원격 접속
- Docker Engine 설치
- Docker Daemon 관리
- Docker Bridge Network 확인
- Linux 방화벽 및 NAT 규칙 확인

이러한 작업을 직접 수행하면 Docker의 실행 구조를 더 명확하게 이해할 수 있다.

#### Docker Desktop과 VirtualBox 비교

| 비교 항목 | Docker Desktop | VirtualBox + Ubuntu |
|---|---|---|
| 주요 목적 | Docker 사용 환경 제공 | 범용 가상 머신 실행 |
| Linux 환경 | 내부 Linux 환경 관리 | 직접 Ubuntu 설치 |
| Docker Engine 설치 | 대부분 자동 구성 | 직접 설치 및 관리 |
| 운영체제 관리 | 추상화된 환경 중심 | Ubuntu 시스템 직접 관리 |
| Kernel 확인 | Linux 실행 환경 접근 필요 | VM 내부에서 직접 확인 |
| 네트워크 구성 | Docker Desktop 기능 활용 | VM 네트워크와 Docker 네트워크 모두 설정 |
| 학습 난이도 | 상대적으로 낮음 | 상대적으로 높음 |
| 시스템 구조 이해 | Docker 사용 중심 | VM, Linux, Docker 구조까지 확인 가능 |

Docker Desktop은 빠르게 컨테이너를 실행하고 개발 환경을 구성할 때 편리하다.

반면 VirtualBox는 운영체제와 네트워크를 직접 구성하면서 Docker의 동작 원리를 이해하는 데 유용하다.

따라서 목적에 따라 적절한 방식을 선택할 수 있다.

---

### VirtualBox는 어떤 가상화 기술을 사용할까?

VirtualBox는 일반적으로 Type 2 Hypervisor로 분류한다.

Type 2 Hypervisor는 기존 운영체제 위에서 실행되는 가상화 소프트웨어이다.

예를 들어 Windows에 VirtualBox를 설치하면 다음과 같은 구조가 형성된다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Windows Host OS"]

    B --> C["VirtualBox Hypervisor"]

    C --> D["Virtual Hardware"]

    D --> E["Ubuntu Guest OS"]

    E --> F["Linux Application"]
```

이때 Windows는 Host OS이다.

VirtualBox 내부에 설치하는 Ubuntu는 Guest OS이다.

#### Host OS와 Guest OS의 차이

| 구분 | Host OS | Guest OS |
|---|---|---|
| 의미 | 물리 컴퓨터에서 실행되는 운영체제 | VM 내부에서 실행되는 운영체제 |
| 예시 | Windows 11 | Ubuntu 22.04 |
| 주요 역할 | 실제 하드웨어와 VirtualBox 실행 환경 관리 | VM 내부의 애플리케이션 실행 |
| Kernel | Windows Kernel | Linux Kernel |
| 자원 관리 | 실제 물리 자원 관리 | 할당된 가상 하드웨어 사용 |

여기서 중요한 사실은 Ubuntu VM이 Windows와 다른 Kernel을 실행한다는 것이다.

Windows는 Windows Kernel을 사용한다.

Ubuntu VM은 Linux Kernel을 사용한다.

VirtualBox는 Ubuntu가 가상 하드웨어에서 정상적으로 실행될 수 있도록 지원한다.

이것이 VM 가상화의 핵심 구조이다.

---

### VM 가상화를 위한 하드웨어 지원 기술

VirtualBox를 설치하기 전에 확인해야 하는 중요한 사항이 있다.

바로 CPU의 하드웨어 가상화 지원 여부이다.

가상 머신은 CPU와 Memory, I/O 등의 자원을 사용한다.

VM에서는 Guest OS가 독립적인 운영체제로 실행되기 때문에 CPU 명령어와 메모리 접근 등을 적절하게 처리해야 한다.

현대적인 CPU는 이러한 가상화 작업을 지원하기 위한 하드웨어 기능을 제공한다.

대표적으로 Intel VT-x와 AMD-V가 있다.

#### Intel VT-x

Intel VT-x는 Intel에서 제공하는 하드웨어 가상화 지원 기술이다.

VT-x는 Intel Virtualization Technology의 약자이다.

가상 머신을 실행할 때 Hypervisor가 CPU의 가상화 기능을 활용할 수 있도록 지원한다.

#### AMD-V

AMD-V는 AMD에서 제공하는 하드웨어 가상화 지원 기술이다.

AMD CPU에서는 BIOS/UEFI에 SVM Mode라는 이름으로 표시되는 경우도 있다.

SVM은 Secure Virtual Machine의 약자이다.

#### 비교

| 구분 | Intel | AMD |
|---|---|---|
| 대표 기술 | Intel VT-x | AMD-V |
| 주요 역할 | CPU 하드웨어 가상화 지원 | CPU 하드웨어 가상화 지원 |
| BIOS/UEFI 표시 예시 | Intel Virtualization Technology | SVM Mode |
| 활용 | Hypervisor 기반 VM 실행 | Hypervisor 기반 VM 실행 |

두 기술은 서로 다른 CPU 제조사의 가상화 지원 기술이지만 목적은 유사하다.

가상 머신을 실행하는 Hypervisor가 CPU의 하드웨어 지원 기능을 활용할 수 있도록 하는 것이다.

---

### 하드웨어 가상화 기능이 필요한 이유

일반적인 애플리케이션은 Host OS에서 직접 실행된다.

반면 가상 머신은 Guest OS를 실행한다.

Guest OS는 실제 하드웨어를 사용하는 것처럼 동작하지만 해당 하드웨어는 Hypervisor가 제공하는 가상 하드웨어이다.

따라서 Hypervisor는 Guest OS의 실행을 적절하게 관리해야 한다.

하드웨어 가상화 기술은 이 과정에서 CPU가 Hypervisor를 지원하도록 한다.

개념적으로 다음과 같다.

```mermaid
flowchart TD
    A["Physical CPU"] --> B["VT-x / AMD-V"]

    B --> C["VirtualBox Hypervisor"]

    C --> D["Virtual CPU"]

    D --> E["Guest OS Kernel"]

    E --> F["Guest Application"]
```

여기서 VT-x와 AMD-V는 가상 CPU를 독립적인 물리 CPU처럼 새로 만드는 기술이 아니다.

실제 CPU의 실행 기능을 활용하여 Guest OS가 안전하고 효율적으로 실행되도록 지원하는 기술이다.

또한 모든 가상화 기능이 CPU만으로 처리되는 것은 아니다.

메모리 가상화와 장치 가상화, I/O 처리 등은 여러 하드웨어 및 소프트웨어 기능이 함께 사용된다.

---

### BIOS와 UEFI란?

하드웨어 가상화 기능을 확인할 때 자주 등장하는 용어가 BIOS와 UEFI이다.

BIOS는 Basic Input/Output System의 약자이다.

컴퓨터가 시작될 때 하드웨어를 초기화하고 운영체제의 부팅을 준비하는 펌웨어이다.

UEFI는 Unified Extensible Firmware Interface의 약자이다.

현대적인 시스템에서는 기존 BIOS 대신 UEFI를 사용하는 경우가 많다.

BIOS와 UEFI는 CPU와 Memory, Storage 등 하드웨어 관련 설정을 제공할 수 있다.

이 중 CPU 가상화 기능도 BIOS/UEFI에서 활성화하거나 비활성화할 수 있는 경우가 있다.

#### BIOS와 UEFI의 주요 역할

| 기능 | 설명 |
|---|---|
| 하드웨어 초기화 | CPU, Memory, Storage 등의 초기화 |
| 부팅 관리 | 운영체제 실행 준비 |
| 장치 설정 | 일부 하드웨어 장치의 설정 |
| 보안 설정 | Secure Boot 등의 기능 |
| CPU 설정 | 가상화 기능 등 지원되는 CPU 옵션 관리 |

따라서 VirtualBox에서 하드웨어 가상화를 사용할 수 없는 경우 BIOS/UEFI 설정을 확인해야 할 수 있다.

---

### Windows에서 가상화 활성화 여부 확인하기

BIOS/UEFI에 접근하기 전에 Windows에서 현재 가상화 기능이 활성화되어 있는지 확인할 수 있다.

가장 간단한 방법은 작업 관리자를 사용하는 것이다.

#### 1. 작업 관리자 실행

Windows에서 다음 단축키를 사용한다.

```text
Ctrl + Shift + Esc
```

작업 관리자가 실행되면 성능 관련 정보를 확인할 수 있다.

#### 2. CPU 정보 선택

작업 관리자에서 다음 메뉴로 이동한다.

```text
작업 관리자
    ↓
성능
    ↓
CPU
```

CPU 상세 정보에서 가상화 항목을 확인한다.

예를 들어 다음과 같이 표시될 수 있다.

```text
Virtualization: Enabled
```

또는 Windows 언어 설정에 따라 다음과 같이 나타난다.

```text
가상화: 사용
```

이 결과는 Windows가 CPU 가상화 기능을 사용할 수 있도록 설정되어 있다는 의미이다.

반면 다음과 같이 표시된다면,

```text
Virtualization: Disabled
```

CPU 가상화 기능이 비활성화되어 있을 가능성이 있다.

다만 사용 중인 Windows 환경과 하드웨어 구성에 따라 표시 방식은 다를 수 있다.

#### PowerShell로 확인하기

PowerShell에서도 CPU 관련 정보를 확인할 수 있다.

```powershell
Get-CimInstance -ClassName Win32_Processor |
    Select-Object Name,
                  VMMonitorModeExtensions,
                  VirtualizationFirmwareEnabled,
                  SecondLevelAddressTranslationExtensions
```

출력 예시:

```text
Name                                      : Intel(R) Core(TM) Processor
VMMonitorModeExtensions                   : True
VirtualizationFirmwareEnabled             : True
SecondLevelAddressTranslationExtensions   : True
```

각 항목은 다음과 같은 의미를 가진다.

| 항목 | 의미 |
|---|---|
| `VMMonitorModeExtensions` | CPU의 가상화 관련 기능 지원 |
| `VirtualizationFirmwareEnabled` | 펌웨어 수준의 가상화 활성화 정보 |
| `SecondLevelAddressTranslationExtensions` | 2단계 주소 변환 관련 CPU 기능 지원 |

다만 Hyper-V와 같은 Hypervisor가 이미 실행되고 있는 환경에서는 일부 속성의 표시가 달라질 수 있다.

따라서 PowerShell 출력 하나만으로 모든 VirtualBox 호환성을 판단하기보다는 작업 관리자와 실제 VM 실행 상태를 함께 확인하는 것이 적절하다.

---

### BIOS/UEFI에서 가상화 기능 활성화하기

Windows에서 가상화 기능이 비활성화되어 있다면 BIOS/UEFI 설정을 확인해야 할 수 있다.

BIOS/UEFI에 접근하는 방식은 컴퓨터 제조사와 메인보드에 따라 다르다.

대표적으로 다음 키가 사용된다.

| 키 | 사용 예시 |
|---|---|
| `Del` | 데스크톱 메인보드에서 자주 사용 |
| `F2` | 일부 노트북 및 메인보드 |
| `F10` | 일부 제조사 |
| `F12` | 부팅 메뉴 등 제조사별 기능 |

정확한 진입 키는 제조사와 장치 모델에 따라 다르다.

#### Windows에서 UEFI 설정에 접근하는 방법

Windows에서는 시스템 설정을 통해 UEFI Firmware Settings에 접근할 수도 있다.

Windows 11을 기준으로 다음 메뉴를 사용할 수 있다.

```text
설정
    ↓
시스템
    ↓
복구
    ↓
고급 시작 옵션
    ↓
지금 다시 시작
```

이후 고급 시작 화면에서 다음 항목을 선택할 수 있다.

```text
문제 해결
    ↓
고급 옵션
    ↓
UEFI 펌웨어 설정
```

단, 모든 시스템에서 이 메뉴가 제공되는 것은 아니다.

Legacy BIOS 기반 시스템이나 일부 제조사 환경에서는 메뉴 구성이 다를 수 있다.

---

### Intel CPU의 가상화 설정

Intel CPU를 사용하는 컴퓨터라면 BIOS/UEFI에서 다음과 같은 항목을 찾을 수 있다.

```text
Intel Virtualization Technology
```

또는 다음과 같이 표시될 수도 있다.

```text
Intel VT-x
```

설정값은 일반적으로 다음과 같이 구분된다.

```text
Disabled
Enabled
```

필요한 경우 `Enabled`로 변경한다.

그다음 설정을 저장하고 시스템을 재부팅한다.

단, CPU와 메인보드에 따라 메뉴 이름과 위치가 다를 수 있다.

또한 일부 컴퓨터에서는 가상화 기능이 이미 활성화되어 있으므로 반드시 설정을 변경해야 하는 것은 아니다.

---

### AMD CPU의 가상화 설정

AMD CPU를 사용하는 경우 다음과 같은 항목을 찾을 수 있다.

```text
SVM Mode
```

또는 다음과 같이 표시될 수 있다.

```text
AMD-V
```

설정을 활성화한 다음 변경 사항을 저장하고 재부팅한다.

여기서 주의할 점은 SVM Mode와 IOMMU를 동일한 설정으로 이해해서는 안 된다는 것이다.

SVM은 CPU 가상화 지원과 관련된다.

IOMMU는 장치의 DMA 주소 변환 및 격리 등과 관련된 기능이다.

두 기술 모두 가상화 환경에서 활용될 수 있지만 담당하는 역할은 다르다.

---

### BIOS/UEFI 설정 시 주의할 점

BIOS/UEFI는 컴퓨터의 하드웨어 동작과 직접 관련된 설정을 제공한다.

따라서 불필요한 설정을 임의로 변경하지 않는 것이 좋다.

VirtualBox 사용을 위해 확인해야 하는 핵심 항목은 CPU 가상화 지원 여부이다.

다음 항목들을 구분해야 한다.

| 설정 | 설명 |
|---|---|
| Intel VT-x | Intel CPU의 가상화 기능 |
| AMD-V / SVM | AMD CPU의 가상화 기능 |
| VT-d | Intel의 I/O 가상화 관련 기술 |
| IOMMU | DMA 주소 변환 및 장치 격리 기능 |
| Secure Boot | 부팅 과정의 신뢰성 검증 |
| TPM | 보안 기능을 위한 하드웨어 또는 펌웨어 기반 구성 요소 |

VirtualBox에서 Ubuntu VM을 실행한다고 해서 위의 모든 설정을 반드시 활성화해야 하는 것은 아니다.

실행 목적에 맞게 필요한 기능을 확인하면 된다.

---

### VirtualBox 설치 파일 다운로드

가상화 지원 여부를 확인했다면 VirtualBox를 설치할 수 있다.

VirtualBox는 Oracle 공식 다운로드 사이트에서 제공된다.

공식 다운로드 주소는 다음과 같다.

[Oracle VirtualBox 공식 다운로드](https://www.virtualbox.org/wiki/Downloads?utm_source=chatgpt.com)

다운로드 화면에서는 Host OS에 맞는 설치 파일을 선택해야 한다.

대표적인 구분은 다음과 같다.

| 설치 대상 | 설치 파일 유형 |
|---|---|
| Windows Host | Windows Installer |
| macOS Host | macOS용 설치 파일 |
| Linux Host | 배포판별 패키지 |
| Solaris Host | Solaris용 패키지 |

Windows에서 Ubuntu VM을 실행할 예정이라면 Windows Host용 VirtualBox를 다운로드한다.

여기서 중요한 것은 **Host OS에 맞는 VirtualBox 설치 파일을 선택해야 한다는 점**이다.

Ubuntu를 Guest OS로 설치할 예정이라고 해서 Ubuntu용 VirtualBox 설치 파일을 다운로드하는 것이 아니다.

Windows에서 VirtualBox를 실행하는 것이므로 Windows Installer가 필요하다.

---

### VirtualBox 버전 선택

기존 환경에서는 VirtualBox 7.0.8을 사용했다.

하지만 VirtualBox는 이후 버전으로 계속 발전했다.

2026년 12월 29일 기준 Oracle에서 제공하는 최신 안정 버전은 VirtualBox 7.2.24이다.

| 구분 | 버전 | 설명 |
|---|---|---|
| 기존 예제 | 7.0.8 | 당시 사용한 버전 |
| 현재 안정 버전 | 7.2.24 | 2026년 12월 29일 기준 |
| 설치 권장 방향 | 지원되는 최신 안정 버전 | 보안 및 호환성 개선 사항 반영 |

버전이 달라지면 설치 화면과 일부 메뉴 이름이 변경될 수 있다.

예를 들어 VirtualBox Manager의 디자인이나 Network Manager의 메뉴 위치가 달라질 수 있다.

하지만 VM을 생성하고 가상 하드웨어를 구성하는 기본 개념은 동일하다.

따라서 특정 설치 화면을 그대로 따라 하기보다는 각 설정이 어떤 기능을 제공하는지 이해하는 것이 중요하다.

---

### Oracle VirtualBox 설치하기

Windows용 설치 파일을 다운로드했다면 설치 프로그램을 실행한다.

VirtualBox Installer는 일반적인 Windows 프로그램과 유사한 설치 과정을 제공한다.

다만 가상화 및 네트워크 관련 드라이버를 설치하므로 일반적인 애플리케이션 설치와는 일부 차이가 있다.

#### 1. 설치 프로그램 실행

다운로드한 Windows 설치 파일을 실행한다.

파일 이름은 버전에 따라 달라진다.

예를 들어 다음과 같은 형태이다.

```text
VirtualBox-7.2.x-xxxxxx-Win.exe
```

설치 프로그램을 실행하면 Setup Wizard가 시작된다.

#### 2. 설치 구성 요소 확인

설치 과정에서 VirtualBox와 관련된 구성 요소를 선택할 수 있다.

일반적으로 다음과 같은 항목이 포함될 수 있다.

- VirtualBox Application
- USB Support
- Networking Components
- Command Line Utilities

VirtualBox를 이용하여 VM을 생성하고 실행하려면 기본 구성 요소를 설치하는 것이 일반적이다.

USB 관련 기능이나 확장 기능은 필요한 경우 별도로 검토할 수 있다.

#### 3. 설치 경로 설정

설치 프로그램에서는 VirtualBox의 설치 경로를 지정할 수 있다.

기본 설치 경로는 일반적으로 다음과 같은 형태이다.

```text
C:\Program Files\Oracle\VirtualBox
```

특별한 이유가 없다면 기본 경로를 사용할 수 있다.

#### 4. 네트워크 드라이버 설치

설치 과정에서는 VirtualBox Networking 관련 드라이버가 설치될 수 있다.

이때 Windows에서 네트워크 연결이 일시적으로 끊길 수 있다는 경고가 나타날 수 있다.

이는 VirtualBox가 가상 머신의 네트워크 연결을 제공하기 위한 구성 요소를 설치하기 때문이다.

#### 5. 설치 완료

설치에 필요한 설정을 확인한 다음 Install을 선택한다.

설치가 완료되면 Finish 버튼을 통해 설치 프로그램을 종료한다.

버전에 따라 설치 직후 VirtualBox Manager를 실행하는 옵션이 제공될 수 있다.

여기서 중요한 것은 VirtualBox 설치가 완료되었다고 해서 Ubuntu VM이 자동으로 생성되는 것은 아니라는 사실이다.

VirtualBox는 VM을 생성하고 실행하기 위한 플랫폼이다.

Ubuntu Linux는 이후 별도로 설치해야 한다.

---

### VirtualBox 설치 시 네트워크 드라이버가 필요한 이유

VirtualBox는 VM이 네트워크 통신을 할 수 있도록 가상 네트워크 기능을 제공한다.

예를 들어 Windows Host 위에 Ubuntu VM을 생성했다고 가정하자.

Ubuntu VM에서는 인터넷에 접근해야 할 수 있다.

또한 Windows에서 Ubuntu VM으로 SSH 접속을 수행할 수도 있다.

이러한 네트워크 연결을 지원하기 위해 VirtualBox는 다양한 가상 네트워크 구성 방식을 제공한다.

대표적으로 다음과 같다.

- NAT
- NAT Network
- Bridged Network
- Host-Only Network
- Internal Network

각 네트워크 모드는 서로 다른 통신 목적을 가진다.

#### 주요 네트워크 모드 비교

| 모드 | Host와 VM 통신 | VM의 인터넷 접근 | VM 간 통신 | 주요 용도 |
|---|---|---|---|---|
| NAT | 가능하나 Host→VM은 별도 설정 필요 | 가능 | 기본적으로 제한적 | 일반적인 인터넷 접근 |
| NAT Network | 설정에 따라 가능 | 가능 | 가능 | VM 간 네트워크 및 인터넷 |
| Bridged | 가능 | 가능 | 가능 | 실제 LAN에 VM 연결 |
| Host-Only | 가능 | 단독으로는 불가능 | 가능 | Host와 VM 간 내부 통신 |
| Internal | 기본적으로 불가능 | 불가능 | 동일 Internal Network 내 가능 | VM 간 격리 통신 |

각 모드는 VM이 실제 네트워크에 어떻게 연결되는지를 결정한다.

VirtualBox를 설치하면 이러한 네트워크 기능을 활용하기 위한 드라이버가 함께 설치될 수 있다.

이 중 Host-Only Network는 Windows에서 Ubuntu VM으로 직접 접속하는 환경을 구성할 때 유용하다.

---

### VirtualBox Host-Only Network란?

Host-Only Network는 Host OS와 VM이 서로 통신할 수 있도록 구성하는 가상 네트워크이다.

예를 들어 Windows와 Ubuntu VM이 있다고 가정하자.

```mermaid
flowchart TD
    A["Windows Host"] --> B["VirtualBox Host-Only Network"]

    B --> C["Ubuntu VM 1"]
    B --> D["Ubuntu VM 2"]
```

이 구조에서는 Windows Host와 Ubuntu VM이 동일한 가상 네트워크에 연결된다.

따라서 Windows에서 Ubuntu VM으로 SSH 접속하거나 VM 내부에서 실행한 웹 서비스에 접근할 수 있다.

Host-Only Network는 물리 네트워크와 직접 연결되지 않는 별도의 가상 네트워크이다.

따라서 Host-Only Network만으로는 일반적으로 외부 인터넷에 접근할 수 없다.

이러한 제한은 네트워크 보안이나 격리 테스트에서는 장점이 될 수 있다.

하지만 Ubuntu에서 패키지를 다운로드하고 Docker Image를 Pull하려면 외부 네트워크 접근도 필요하다.

따라서 Docker 실습 환경에서는 NAT와 Host-Only Network를 함께 사용하는 구성이 유용하다.

---

### VirtualBox Host-Only Ethernet Adapter

Windows 환경에서는 VirtualBox의 Host-Only 기능을 구성할 때 가상 네트워크 어댑터가 생성될 수 있다.

기존 환경에서는 다음과 같은 이름으로 표시되었다.

```text
VirtualBox Host-Only Ethernet Adapter
```

이 어댑터는 실제 물리 네트워크 카드가 아니다.

VirtualBox가 제공하는 가상 네트워크 인터페이스이다.

Windows에서는 네트워크 연결 관리 화면에서 이러한 어댑터를 확인할 수 있다.

예를 들어 다음과 같은 구조가 된다.

```text
Windows Network Adapters
├── Wi-Fi
├── Ethernet
└── VirtualBox Host-Only Ethernet Adapter
```

여기서 Wi-Fi와 Ethernet은 물리 네트워크 인터페이스에 해당할 수 있다.

VirtualBox Host-Only Ethernet Adapter는 가상 머신과의 통신을 위한 가상 인터페이스이다.

단, VirtualBox 버전과 Host OS에 따라 표시되는 이름과 네트워크 구성 방식은 달라질 수 있다.

또한 VirtualBox를 설치했다고 해서 모든 환경에서 Host-Only Adapter가 자동으로 생성되는 것은 아니다.

필요한 경우 VirtualBox의 Network Manager에서 직접 생성해야 한다.

---

### Host-Only Network의 IP 주소 구조

Host-Only Network를 구성할 때 자주 사용하는 IP 대역 중 하나는 다음과 같다.

```text
192.168.56.0/24
```

예를 들어 다음과 같이 구성할 수 있다.

| 구성 요소 | IP 주소 |
|---|---|
| Windows Host-Only Adapter | 192.168.56.1 |
| Ubuntu VM 1 | 192.168.56.101 |
| Ubuntu VM 2 | 192.168.56.102 |
| Subnet Mask | 255.255.255.0 |

이러한 네트워크를 구성하면 Windows에서 Ubuntu VM의 IP 주소로 접근할 수 있다.

예를 들어 Ubuntu VM에 SSH Server가 설치되어 있다면 다음과 같은 명령어를 사용할 수 있다.

```powershell
ssh ubuntu@192.168.56.101
```

이 명령어는 Windows에서 Ubuntu VM으로 SSH 접속을 요청한다.

단, Ubuntu VM에 SSH Server가 설치되어 있고, 해당 IP 주소가 실제로 설정되어 있어야 한다.

#### 192.168.56.1은 Gateway일까?

여기서 한 가지 중요한 점을 구분해야 한다.

Host-Only Network에서 `192.168.56.1`은 일반적으로 Windows Host에 설정된 가상 네트워크 인터페이스의 IP 주소로 사용할 수 있다.

하지만 해당 주소가 반드시 Ubuntu VM의 기본 Gateway가 되는 것은 아니다.

Host-Only Network는 Host와 VM 간 통신을 위한 네트워크이다.

반면 인터넷 접근을 위한 기본 Gateway는 NAT 네트워크 등 다른 인터페이스에서 제공할 수 있다.

따라서 Host-Only IP와 Default Gateway를 동일한 개념으로 이해해서는 안 된다.

---

### NAT Network의 역할

NAT는 Network Address Translation의 약자이다.

VirtualBox의 일반적인 NAT 모드는 VM이 Host를 통해 외부 네트워크에 접근할 수 있도록 지원한다.

예를 들어 Ubuntu VM에서 다음 명령어를 실행한다고 가정하자.

```bash
sudo apt update
```

이 명령어는 Ubuntu의 패키지 저장소에서 패키지 정보를 다운로드한다.

따라서 외부 네트워크에 접근할 수 있어야 한다.

NAT 모드를 사용하면 Ubuntu VM이 VirtualBox의 NAT 기능을 통해 외부 네트워크에 접근할 수 있다.

```mermaid
flowchart TD
    A["Ubuntu VM"] --> B["VirtualBox NAT"]

    B --> C["Windows Network"]

    C --> D["Internet"]

    D --> E["Ubuntu Package Repository"]
```

VirtualBox의 기본 NAT 구성에서는 다음과 같은 IP 정보가 사용될 수 있다.

| 항목 | 기본 구성 예시 |
|---|---|
| Network | 10.0.2.0/24 |
| VM IP | 10.0.2.15 |
| Gateway | 10.0.2.2 |
| DNS | 10.0.2.3 |

이 값은 기본 NAT 구성을 기준으로 한 예시이다.

실제 네트워크 설정을 변경했다면 다른 주소가 사용될 수 있다.

중요한 것은 NAT가 VM의 외부 네트워크 접근을 담당한다는 점이다.

---

### NAT와 Host-Only Network를 함께 사용하는 이유

Docker를 설치하기 위한 Ubuntu VM에서는 다음 두 가지 통신이 필요하다.

첫째, Ubuntu VM에서 인터넷에 접근해야 한다.

둘째, Windows Host에서 Ubuntu VM으로 접근할 수 있어야 한다.

이 두 요구사항을 충족하기 위해 NAT와 Host-Only Network를 함께 사용할 수 있다.

예를 들어 다음과 같은 구조이다.

```mermaid
flowchart TD
    A["Windows Host"] --> B["VirtualBox"]

    B --> C["Ubuntu VM"]

    C --> D["Adapter 1: NAT"]
    C --> E["Adapter 2: Host-Only"]

    D --> F["Internet"]

    E --> G["Windows SSH Client"]
```

이 구성에서는 각각의 네트워크 인터페이스가 서로 다른 역할을 수행한다.

#### Adapter 1: NAT

Ubuntu VM이 외부 인터넷에 접근할 수 있도록 한다.

대표적으로 다음 작업에 사용된다.

- Ubuntu 패키지 업데이트
- Docker Engine 설치
- Docker Image 다운로드
- 외부 API 호출
- GitHub 접근

#### Adapter 2: Host-Only

Windows Host와 Ubuntu VM 사이의 내부 통신에 사용된다.

대표적으로 다음 작업에 사용된다.

- SSH 원격 접속
- SCP 및 SFTP 파일 전송
- VM 내부의 웹 서비스 확인
- 여러 VM 간 내부 네트워크 통신

#### 두 네트워크 구성 비교

| 항목 | NAT | Host-Only |
|---|---|---|
| 주요 목적 | 인터넷 접근 | Host와 VM 간 통신 |
| 외부 인터넷 | 가능 | 단독으로는 불가능 |
| Windows에서 VM 직접 접근 | 기본적으로 Port Forwarding 필요 | 가능 |
| 주요 사용 사례 | 패키지 설치, 이미지 다운로드 | SSH, SFTP, 내부 서비스 테스트 |
| 기본 Gateway 역할 | 제공 | 일반적으로 별도 설정 필요 |

이러한 구조를 이용하면 인터넷 접근과 내부 관리 네트워크를 분리할 수 있다.

---

### Windows에서 Host-Only Adapter 확인하기

VirtualBox 설치가 완료되었다면 Windows에서 가상 네트워크 어댑터를 확인할 수 있다.

#### 방법 1. Windows 네트워크 연결 확인

다음 단축키를 사용한다.

```text
Win + R
```

실행 창에서 다음 명령어를 입력한다.

```text
ncpa.cpl
```

네트워크 연결 관리 화면이 실행된다.

이곳에서 VirtualBox와 관련된 가상 네트워크 어댑터를 확인할 수 있다.

Host-Only Adapter가 생성되어 있다면 다음과 유사한 이름으로 표시될 수 있다.

```text
VirtualBox Host-Only Ethernet Adapter
```

어댑터가 존재하지 않는다면 VirtualBox의 Network Manager에서 Host-Only Network를 생성해야 할 수 있다.

#### 방법 2. PowerShell로 확인하기

PowerShell에서는 다음 명령어를 사용할 수 있다.

```powershell
Get-NetAdapter
```

이 명령어는 Windows가 인식하는 네트워크 어댑터 목록을 출력한다.

VirtualBox와 관련된 네트워크 인터페이스만 확인하려면 다음과 같이 필터링할 수 있다.

```powershell
Get-NetAdapter |
    Where-Object {
        $_.Name -match "VirtualBox" -or
        $_.InterfaceDescription -match "VirtualBox"
    }
```

출력 예시:

```text
Name                                   Status
----                                   ------
VirtualBox Host-Only Ethernet Adapter  Up
```

실제 이름과 상태는 Windows 및 VirtualBox 버전에 따라 달라진다.

#### 방법 3. IP 주소 확인

다음 명령어를 사용할 수 있다.

```powershell
ipconfig /all
```

이 명령어는 Windows의 네트워크 인터페이스와 IP 주소 설정을 출력한다.

Host-Only Adapter가 존재한다면 해당 인터페이스에 설정된 IPv4 주소를 확인할 수 있다.

예를 들어 다음과 같다.

```text
Ethernet adapter VirtualBox Host-Only:

   IPv4 Address . . . . . . . . . : 192.168.56.1
   Subnet Mask  . . . . . . . . . : 255.255.255.0
```

이 값은 구성 예시이며 모든 VirtualBox 환경에서 동일하게 설정되는 것은 아니다.

---

### VirtualBox 설치 후 재부팅이 필요한 이유

VirtualBox는 일반적인 사용자 애플리케이션과 달리 가상화 및 네트워크 관련 시스템 구성 요소를 설치한다.

대표적으로 다음과 같은 요소가 포함될 수 있다.

- VirtualBox 가상화 관련 구성 요소
- VirtualBox 네트워크 드라이버
- VirtualBox USB 지원 구성 요소
- VirtualBox 시스템 서비스

이러한 구성 요소는 Windows의 시스템 상태와 밀접하게 관련된다.

설치 과정에서 새로운 드라이버를 등록하거나 기존 네트워크 구성에 변경 사항을 적용할 수 있다.

따라서 설치 후 재부팅이 필요한 경우가 있다.

다만 VirtualBox를 설치할 때마다 반드시 재부팅해야 하는 것은 아니다.

설치 프로그램에서 재부팅을 요청하거나, 드라이버 및 네트워크 구성 요소가 정상적으로 동작하지 않는다면 재부팅이 필요할 수 있다.

기존 환경에서는 설치 완료 후 Windows를 한 번 재부팅하는 방식으로 구성했다.

이러한 방법은 설치 후 네트워크 관련 구성 요소의 상태를 점검하는 데 도움이 될 수 있다.

---

### VirtualBox 설치 완료 확인하기

VirtualBox 설치가 완료되었다면 프로그램이 정상적으로 실행되는지 확인해야 한다.

먼저 Windows 시작 메뉴에서 VirtualBox를 검색한다.

```text
Oracle VirtualBox
```

VirtualBox Manager를 실행한다.

프로그램이 정상적으로 실행되면 가상 머신 목록과 관리 메뉴를 확인할 수 있다.

처음 설치한 환경이라면 가상 머신 목록이 비어 있을 수 있다.

이는 정상적인 상태이다.

아직 가상 머신을 생성하지 않았기 때문이다.

#### VirtualBox CLI 확인

VirtualBox는 GUI뿐 아니라 명령어 기반 관리 도구도 제공한다.

대표적인 도구가 VBoxManage이다.

Windows PowerShell에서 다음 명령어를 실행할 수 있다.

```powershell
& "$env:ProgramFiles\Oracle\VirtualBox\VBoxManage.exe" --version
```

정상적으로 설치되었다면 VirtualBox의 버전 정보가 출력된다.

출력 예시:

```text
7.2.24r...
```

실제 출력값은 설치된 VirtualBox 버전과 빌드에 따라 달라진다.

#### VBoxManage란?

VBoxManage는 VirtualBox를 명령어로 관리하기 위한 CLI 도구이다.

VirtualBox Manager에서 수행할 수 있는 여러 작업을 CLI로 실행할 수 있다.

예를 들어 다음과 같은 작업이 가능하다.

- 가상 머신 목록 확인
- 가상 머신 생성
- 가상 머신 실행
- 가상 머신 종료
- 가상 디스크 관리
- 네트워크 설정
- Snapshot 관리

대표적으로 다음 명령어를 사용할 수 있다.

```powershell
& "$env:ProgramFiles\Oracle\VirtualBox\VBoxManage.exe" list vms
```

이 명령어는 등록된 가상 머신 목록을 출력한다.

처음 설치한 환경에서는 목록이 비어 있을 수 있다.

가상 머신이 생성되었다면 다음과 유사한 결과가 출력된다.

```text
"ubuntu-hostos1" {xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx}
```

이러한 방식으로 VirtualBox는 GUI와 CLI를 모두 지원한다.

---

### Windows Hyper-V와 VirtualBox의 관계

Windows 환경에서 VirtualBox를 사용할 때 주의해야 하는 요소 중 하나가 Hyper-V이다.

Hyper-V는 Microsoft에서 제공하는 가상화 플랫폼이다.

Windows에서는 Hyper-V를 이용하여 가상 머신을 실행할 수 있다.

그런데 VirtualBox 역시 CPU의 하드웨어 가상화 기능을 사용한다.

따라서 Hyper-V와 VirtualBox가 동일한 호스트에서 동작할 때 성능이나 호환성 문제가 발생할 수 있다.

다만 **Hyper-V가 활성화되어 있다고 해서 VirtualBox를 무조건 실행할 수 없는 것은 아니다.**

현재 VirtualBox는 Windows Hypervisor Platform을 활용하여 Hyper-V가 실행되는 환경에서도 동작할 수 있다.

하지만 환경에 따라 성능 저하나 일부 기능의 제한이 발생할 수 있다.

#### Hyper-V 관련 주요 구성 요소

Windows에서는 다음 기능이 가상화 환경과 관련될 수 있다.

| 기능 | 역할 |
|---|---|
| Hyper-V | Microsoft의 가상화 플랫폼 |
| Windows Hypervisor Platform | Hypervisor 기능을 활용하기 위한 플랫폼 인터페이스 |
| Virtual Machine Platform | WSL2 등에서 활용하는 가상 머신 기반 기능 |
| Windows Sandbox | 격리된 Windows 실행 환경 |
| Memory Integrity | 가상화 기반 보안 기능과 관련 |
| Credential Guard | 인증 정보 보호를 위한 보안 기능 |

이러한 기능들은 서로 관련되어 있지만 동일한 역할을 수행하는 것은 아니다.

특히 WSL2나 Docker Desktop을 이미 사용하는 환경에서는 가상화 관련 Windows 기능이 활성화되어 있을 수 있다.

따라서 VirtualBox 실행에 문제가 발생한다고 해서 Hyper-V와 보안 기능을 무조건 비활성화하는 것은 적절하지 않다.

먼저 실제 오류 메시지와 VirtualBox의 실행 상태를 확인해야 한다.

---

### Hyper-V와 VirtualBox 충돌이 발생하는 이유

Hypervisor는 가상 머신이 CPU와 Memory 등의 자원을 사용할 수 있도록 관리한다.

Windows에서 Hyper-V가 실행 중인 경우 다른 가상화 소프트웨어가 하드웨어 가상화 기능을 직접 사용하는 데 제약이 발생할 수 있다.

현재 VirtualBox는 이러한 환경에서 Windows Hypervisor Platform을 이용하는 방식을 지원한다.

하지만 모든 환경에서 동일한 성능을 보장하는 것은 아니다.

대표적으로 다음과 같은 문제가 발생할 수 있다.

- VM 실행 속도 저하
- VM 시작 실패
- 일부 가상화 기능 제한
- Nested Virtualization 관련 문제
- 다른 가상화 도구와의 호환성 문제

따라서 VirtualBox를 사용할 때는 Windows의 가상화 기능 구성도 함께 확인하는 것이 좋다.

#### 문제 해결 순서

VirtualBox에서 VM이 실행되지 않는다면 다음 순서로 확인할 수 있다.

1. BIOS/UEFI에서 가상화 기능이 활성화되어 있는지 확인한다.
2. VirtualBox 버전이 현재 Windows 환경을 지원하는지 확인한다.
3. VirtualBox의 오류 메시지를 확인한다.
4. Hyper-V 및 Windows Hypervisor Platform의 활성화 상태를 확인한다.
5. 가상 머신에 할당된 CPU와 Memory가 적절한지 확인한다.
6. 필요한 경우 VirtualBox를 최신 안정 버전으로 업데이트한다.

Hyper-V나 Windows 보안 기능을 변경해야 한다면 해당 기능이 WSL2, Docker Desktop 및 시스템 보안에 미치는 영향도 고려해야 한다.

---

### Apple Silicon 환경에서는 어떻게 구성해야 할까?

지금까지 설명한 환경은 Windows 기반의 x86_64 컴퓨터를 중심으로 구성한 것이다.

하지만 Apple Silicon 기반 Mac에서는 가상화 환경을 구성하는 방법이 다르다.

예를 들어 M1, M2, M3 등의 Apple Silicon은 ARM64 아키텍처를 사용한다.

반면 일반적인 Intel 및 AMD 기반 PC는 x86_64 아키텍처를 사용하는 경우가 많다.

따라서 사용하는 CPU 아키텍처에 따라 실행할 수 있는 Guest OS와 가상화 방식이 달라진다.

#### Windows x86_64 환경

```mermaid
flowchart TD
    A["Intel / AMD Hardware"] --> B["Windows"]

    B --> C["VirtualBox"]

    C --> D["Ubuntu x86_64 VM"]

    D --> E["Docker Engine"]

    E --> F["Linux AMD64 Container"]
```

#### Apple Silicon 환경

```mermaid
flowchart TD
    A["Apple Silicon Hardware"] --> B["macOS"]

    B --> C["Virtualization Platform"]

    C --> D["Ubuntu ARM64 VM"]

    D --> E["Docker Engine"]

    E --> F["Linux ARM64 Container"]
```

Apple Silicon에서도 가상 머신을 실행할 수 있다.

다만 x86_64 환경과 ARM64 환경은 CPU 아키텍처가 다르다.

따라서 Intel 기반 Ubuntu ISO를 Apple Silicon VM에 그대로 사용하는 것은 적절하지 않다.

Oracle VirtualBox 7.2는 Apple Silicon Host를 지원하지만, ARM64 환경에는 Guest OS 및 일부 기능에 제약이 존재한다.

특히 x86 기반 Guest OS를 ARM Host에서 직접 실행하는 기능은 일반적인 VirtualBox 가상화 기능으로 지원되지 않는다.

따라서 Apple Silicon 환경에서는 ARM64용 Guest OS 이미지를 선택해야 한다.

#### Apple Silicon에서 사용할 수 있는 방법

Apple Silicon 환경에서는 다음과 같은 방법을 고려할 수 있다.

| 방식 | 특징 |
|---|---|
| Docker Desktop | Docker 실행 환경을 간단하게 구성 |
| UTM | Linux VM을 직접 생성하고 관리 |
| VMware Fusion | 지원되는 ARM64 Guest OS 실행 |
| VirtualBox ARM64 | 지원되는 ARM Guest OS와 기능 범위 확인 필요 |

Docker 내부 구조를 학습하는 목적이라면 UTM을 이용하여 Ubuntu ARM64 VM을 생성하고, 해당 VM에 Docker Engine을 직접 설치하는 방식도 활용할 수 있다.

이 경우 전체 구조는 다음과 같다.

```mermaid
flowchart TD
    A["Apple Silicon Mac"] --> B["UTM"]

    B --> C["Ubuntu ARM64"]

    C --> D["Docker Engine"]

    D --> E["Docker Container"]
```

이러한 방식으로도 Linux Kernel과 Docker Engine, Container Runtime의 동작을 확인할 수 있다.

---

### VirtualBox와 UTM의 차이

VirtualBox와 UTM은 모두 가상 머신 실행 환경을 제공할 수 있다.

하지만 사용하는 플랫폼과 내부 구현 방식에는 차이가 있다.

| 구분 | VirtualBox | UTM |
|---|---|---|
| 주요 활용 플랫폼 | Windows, Linux, macOS 등 | macOS 중심 |
| 가상화 기반 | VirtualBox Hypervisor | QEMU 및 Apple 가상화 관련 기술 활용 |
| Intel/AMD 환경 | 지원 | 지원 가능한 구성 존재 |
| Apple Silicon | ARM64 Host 지원 범위 확인 필요 | ARM64 가상화에 활용 가능 |
| Guest OS | 지원되는 다양한 OS | 지원되는 다양한 OS |
| 네트워크 | NAT, Bridged, Host-Only 등 | Shared, Bridged 등 구성 가능 |
| 주요 활용 | 범용 VM 환경 | macOS 기반 VM 환경 |

UTM의 Virtualize와 Emulate도 구분해야 한다.

Virtualize는 호스트와 호환되는 CPU 아키텍처를 가상화하는 방식이다.

Emulate는 다른 CPU 아키텍처의 실행을 소프트웨어적으로 구현하는 방식이다.

예를 들어 Apple Silicon에서 Ubuntu ARM64를 실행한다면 Virtualize 방식을 활용할 수 있다.

반면 x86_64 전용 환경을 실행해야 한다면 Emulate 방식을 고려해야 할 수 있다.

다만 에뮬레이션은 일반적으로 가상화보다 성능 부담이 크다.

따라서 Apple Silicon 기반 Docker 환경에서는 ARM64 Ubuntu와 ARM64 또는 Multi-Platform Docker Image를 사용하는 구성이 효율적이다.

---

### VirtualBox 환경에서 Docker를 실행할 때의 자원 구조

VirtualBox를 통해 Ubuntu VM을 생성하면 Host의 CPU와 Memory를 VM에 할당한다.

이후 Ubuntu VM에 Docker Engine을 설치하면 컨테이너는 해당 VM에 제공된 자원을 사용한다.

예를 들어 Windows Host가 다음과 같은 사양을 가진다고 가정하자.

```text
Windows Host
├── CPU: 8 Core
├── Memory: 16GB
└── Storage: 512GB
```

Ubuntu VM에 다음과 같은 자원을 할당할 수 있다.

```text
Ubuntu VM
├── vCPU: 4
├── Memory: 4GB
└── Virtual Disk: 100GB
```

Docker Container는 Ubuntu VM에 할당된 자원의 범위 안에서 실행된다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Windows Host"]

    B --> C["VirtualBox"]

    C --> D["Ubuntu VM"]

    D --> E["vCPU: 4"]
    D --> F["Memory: 4GB"]
    D --> G["Disk: 100GB"]

    E --> H["Docker Engine"]
    F --> H
    G --> H

    H --> I["Container A"]
    H --> J["Container B"]
```

여기서 주의할 점은 VirtualBox에 CPU 4개를 할당했다고 해서 해당 CPU가 항상 물리적으로 독점 할당되는 것은 아니라는 것이다.

Hypervisor는 Host의 CPU 자원을 스케줄링하여 VM이 사용할 수 있도록 한다.

또한 Memory 할당 방식과 실제 자원 사용량은 VM 설정 및 Host 환경에 따라 달라질 수 있다.

따라서 VM에 지나치게 많은 자원을 할당하면 Windows Host의 성능이 저하될 수 있다.

반대로 너무 적은 자원을 할당하면 Ubuntu와 Docker의 실행 성능이 저하될 수 있다.

---

### Docker 실습 환경에 적합한 VM 자원 설정

이후 Ubuntu와 Docker Engine을 실행할 예정이라면 VM 자원을 적절하게 구성해야 한다.

예를 들어 다음과 같은 사양을 고려할 수 있다.

| 항목 | 기본 실습 | 여러 컨테이너 실습 |
|---|---|---|
| vCPU | 2개 | 4개 |
| Memory | 4GB | 8GB 이상 |
| Virtual Disk | 30GB 이상 | 60~100GB 이상 |
| Network | NAT + Host-Only | NAT + Host-Only |
| Guest OS | Ubuntu 22.04 LTS | Ubuntu 22.04 LTS |

위 값은 Docker 사용 목적에 따른 구성 예시이다.

실제 필요한 자원은 실행할 애플리케이션에 따라 달라진다.

예를 들어 Nginx 컨테이너 하나만 실행한다면 비교적 적은 자원으로도 충분할 수 있다.

하지만 다음과 같은 애플리케이션을 함께 실행한다면 더 많은 Memory가 필요할 수 있다.

- Spring Boot
- MySQL
- Redis
- Jenkins
- Portainer

또한 Host의 자원을 모두 VM에 할당해서는 안 된다.

Windows 운영체제와 다른 애플리케이션도 자원을 사용하기 때문이다.

따라서 Host의 전체 자원과 VM의 사용 목적을 함께 고려해야 한다.

---

### VirtualBox 설치 과정에서 자주 발생하는 문제

#### 1. VirtualBox를 설치했지만 VM이 실행되지 않는 경우

먼저 CPU 가상화 기능이 활성화되어 있는지 확인해야 한다.

Windows 작업 관리자에서 다음 항목을 확인할 수 있다.

```text
성능 → CPU → 가상화
```

가상화 기능이 비활성화되어 있다면 BIOS/UEFI에서 관련 설정을 확인한다.

또한 Hyper-V와의 호환성 문제도 고려해야 한다.

#### 2. VirtualBox 설치 후 네트워크 연결이 불안정한 경우

VirtualBox 설치 과정에서는 네트워크 관련 드라이버가 추가될 수 있다.

따라서 설치 중 네트워크 연결이 일시적으로 변경될 수 있다.

설치가 완료되었는데도 네트워크 문제가 지속된다면 Windows의 네트워크 어댑터 상태와 VirtualBox 관련 드라이버를 확인해야 한다.

#### 3. Host-Only Adapter가 나타나지 않는 경우

VirtualBox 설치 후 Host-Only Adapter가 바로 나타나지 않을 수 있다.

이 경우 VirtualBox의 Network Manager에서 Host-Only Network를 생성해야 할 수 있다.

또한 VirtualBox 버전에 따라 네트워크 구성 메뉴와 표시 방식이 다를 수 있다.

#### 4. 가상 머신 실행 속도가 느린 경우

다음 항목을 확인해야 한다.

- CPU 가상화 기능 활성화 여부
- Hyper-V와 VirtualBox의 실행 방식
- VM에 할당한 Memory
- Host의 실제 Memory 사용량
- Virtual Disk의 저장 장치 성능
- Guest OS의 백그라운드 작업

특히 Windows의 Hyper-V 관련 기능이 활성화되어 있다면 VirtualBox가 Windows Hypervisor Platform을 활용하는 방식으로 실행될 수 있다.

이 경우 환경에 따라 성능 차이가 발생할 수 있다.

#### 5. Ubuntu VM에서 인터넷에 접근할 수 없는 경우

VirtualBox의 Network 설정을 확인해야 한다.

Host-Only Network만 연결되어 있다면 외부 인터넷에 접근할 수 없을 수 있다.

인터넷에 접근하려면 NAT 또는 Bridged 등의 적절한 네트워크 구성이 필요하다.

또한 Ubuntu 내부의 IP 주소와 기본 Gateway, DNS 설정도 확인해야 한다.

---

### VirtualBox 설치 완료 체크리스트

Oracle VirtualBox 설치가 완료되었다면 다음 항목을 확인할 수 있다.

| 확인 항목 | 확인 방법 | 정상 상태 |
|---|---|---|
| CPU 가상화 지원 | 작업 관리자 CPU 정보 | 가상화 사용 가능 |
| VirtualBox 설치 | Windows 시작 메뉴 | 프로그램 확인 |
| VirtualBox 실행 | VirtualBox Manager | 정상 실행 |
| VBoxManage 실행 | `VBoxManage --version` | 버전 정보 출력 |
| 네트워크 구성 요소 | Windows 네트워크 연결 | 필요한 드라이버 확인 |
| Host-Only Network | VirtualBox Network Manager | 필요 시 생성 가능 |
| VM 목록 | VirtualBox Manager | 신규 설치 시 비어 있어도 정상 |

여기까지 확인했다면 VirtualBox를 이용하여 Ubuntu VM을 생성할 수 있는 기본적인 환경이 준비된 것이다.

다만 실제로 CPU와 Memory를 할당하고 Ubuntu를 설치하는 작업은 별도로 수행해야 한다.

---

### 실무에서 VirtualBox를 활용하는 10가지 방법

#### 1. 개발 환경과 운영 환경을 분리한다

가상 머신을 이용하면 Host OS에 직접 영향을 주지 않고 별도의 개발 환경을 구성할 수 있다.

예를 들어 Windows에서는 개발 도구를 사용하고 Ubuntu VM에서는 Docker 기반 서비스를 실행할 수 있다.

#### 2. 여러 운영체제 환경을 테스트한다

가상 머신마다 서로 다른 운영체제를 설치할 수 있다.

이를 통해 특정 운영체제나 Kernel 버전에 따른 애플리케이션 동작을 비교할 수 있다.

#### 3. Docker Engine을 직접 설치하고 관리한다

Docker Desktop에서는 추상화되어 있는 Linux 실행 환경을 직접 구성할 수 있다.

이를 통해 Docker Daemon과 Container Runtime, Linux Kernel의 관계를 이해할 수 있다.

#### 4. 네트워크 구조를 직접 구성한다

NAT, Host-Only, Bridged 등의 네트워크 모드를 이용하여 다양한 통신 환경을 구성할 수 있다.

특히 Docker의 Port Publishing과 NAT 구조를 이해하는 데 도움이 된다.

#### 5. SSH 기반 관리 환경을 구축한다

Host-Only Network를 이용하여 Windows에서 Linux VM으로 SSH 접속할 수 있다.

이를 통해 실제 Linux 서버를 관리하는 것과 유사한 환경을 구성할 수 있다.

#### 6. Snapshot을 활용하여 환경을 복구한다

VirtualBox는 Snapshot 기능을 제공한다.

Ubuntu와 Docker를 설치한 다음 특정 시점의 VM 상태를 저장할 수 있다.

이후 설정 변경으로 문제가 발생하면 Snapshot을 이용하여 이전 상태로 복구할 수 있다.

다만 Snapshot은 정식 백업을 완전히 대체하지 않으므로 중요한 데이터는 별도로 관리해야 한다.

#### 7. VM Clone을 이용하여 여러 서버를 구성한다

하나의 Ubuntu VM을 구성한 다음 복제하여 여러 VM을 생성할 수 있다.

이 방식은 Docker Swarm이나 Kubernetes 클러스터 환경을 테스트할 때 유용하다.

단, 복제 후에는 Hostname, IP 주소, SSH Host Key 등 중복되면 문제가 되는 식별 정보를 확인해야 한다.

#### 8. 컨테이너와 VM의 자원 사용량을 비교한다

동일한 애플리케이션을 VM 환경과 컨테이너 환경에서 실행하여 자원 사용량과 실행 방식을 비교할 수 있다.

이를 통해 두 가상화 기술의 구조적 차이를 실제로 확인할 수 있다.

#### 9. 장애 상황을 재현한다

VM의 CPU와 Memory를 제한하거나 네트워크 연결을 변경하여 장애 상황을 테스트할 수 있다.

예를 들어 네트워크 인터페이스를 비활성화한 뒤 애플리케이션의 연결 실패 동작을 관찰할 수 있다.

#### 10. Docker 기반 CI/CD 환경을 구축한다

Ubuntu VM에 Docker Engine과 Jenkins를 설치하면 로컬 환경에서도 컨테이너 기반 CI/CD 구조를 구성할 수 있다.

또한 여러 VM을 이용하여 Build Server와 Application Server를 분리하는 환경도 구성할 수 있다.

이러한 방식은 실제 클라우드 환경에 배포하기 전에 시스템 구조를 검증하는 데 도움이 된다.

---

### Oracle VirtualBox와 Docker의 관계 정리

VirtualBox와 Docker는 모두 가상화 기술과 관련되어 있지만 서로 다른 역할을 수행한다.

VirtualBox는 Hypervisor 기반 VM 가상화를 제공한다.

Docker는 운영체제 수준의 컨테이너 실행 환경을 제공한다.

이러한 차이를 정리하면 다음과 같다.

| 구분 | Oracle VirtualBox | Docker |
|---|---|---|
| 주요 목적 | 가상 머신 실행 | 컨테이너 실행 및 관리 |
| 가상화 방식 | 하드웨어 가상화 | 운영체제 수준의 격리 |
| 실행 단위 | Virtual Machine | Container |
| Kernel | Guest OS의 독립 Kernel | 일반적으로 Host Kernel 공유 |
| 주요 구성 요소 | Hypervisor, Virtual Hardware | Docker Engine, Container Runtime |
| 자원 관리 | VM별 vCPU, Memory, Disk | Container별 CPU, Memory 등 |
| 네트워크 | NAT, Host-Only, Bridged 등 | Bridge, Host, Overlay 등 |
| 대표 사용 목적 | 운영체제 환경 분리 | 애플리케이션 배포 및 실행 |

두 기술은 서로를 완전히 대체하는 관계가 아니다.

VirtualBox에서 Ubuntu VM을 실행하고 그 안에 Docker Engine을 설치하면 두 기술을 함께 사용할 수 있다.

이 구조에서는 VirtualBox가 Ubuntu에 가상 하드웨어를 제공한다.

Ubuntu는 Linux Kernel을 실행한다.

Docker Engine은 Linux Kernel을 활용하여 컨테이너를 생성한다.

따라서 전체 구조는 다음과 같다.

```mermaid
flowchart TD
    A["Physical Hardware"] --> B["Windows Host OS"]

    B --> C["Oracle VirtualBox"]

    C --> D["Virtual Hardware"]

    D --> E["Ubuntu Guest OS"]

    E --> F["Linux Kernel"]

    F --> G["Docker Engine"]

    G --> H["Container Runtime"]

    H --> I["Container A"]
    H --> J["Container B"]
    H --> K["Container C"]
```

이러한 구조를 이해하면 Docker가 실행되는 위치와 실제 Linux Kernel의 역할을 명확하게 구분할 수 있다.

---

### 정리

Docker를 직접 설치하여 사용하려면 먼저 컨테이너 런타임을 실행할 수 있는 환경이 필요하다.

Windows에서 Linux 컨테이너를 실행하는 방법은 여러 가지가 있지만, Oracle VirtualBox를 이용하여 Ubuntu VM을 구성하는 방식도 활용할 수 있다.

Oracle VirtualBox는 Hypervisor 기반의 가상화 소프트웨어이다.

Windows와 같은 Host OS 위에서 Virtual Machine을 생성하고 독립적인 Guest OS를 실행할 수 있도록 지원한다.

VirtualBox를 이용하면 하나의 물리 컴퓨터에서 여러 개의 Linux 가상 머신을 실행할 수 있다.

이러한 VM은 CPU와 Memory, Storage, Network 등의 가상 하드웨어를 제공받는다.

VM 가상화를 위해서는 CPU의 하드웨어 가상화 지원 기능이 중요하다.

대표적으로 Intel VT-x와 AMD-V가 있다.

이러한 기능은 BIOS/UEFI에서 설정할 수 있으며 Windows 작업 관리자에서도 활성화 상태를 확인할 수 있다.

VirtualBox를 설치할 때는 Host OS에 맞는 설치 파일을 선택해야 한다.

Windows 환경에서는 Windows Installer를 사용한다.

설치 과정에서는 가상화와 네트워크 관련 구성 요소가 추가될 수 있다.

특히 VirtualBox는 NAT와 Host-Only Network 등의 가상 네트워크 기능을 제공한다.

NAT는 Ubuntu VM이 외부 인터넷에 접근하도록 구성할 때 사용할 수 있다.

Host-Only Network는 Windows Host와 Ubuntu VM 사이의 내부 통신에 사용할 수 있다.

따라서 Docker 실습 환경에서는 NAT와 Host-Only Network를 함께 활용하는 구성이 유용하다.

또한 Windows의 Hyper-V 관련 기능과 VirtualBox가 함께 사용되는 환경에서는 성능 및 호환성을 확인해야 한다.

Apple Silicon 기반 Mac에서는 CPU 아키텍처가 다르므로 ARM64용 Guest OS와 지원되는 가상화 플랫폼을 사용해야 한다.

이러한 점을 고려하여 VirtualBox를 설치하면 이후 Ubuntu Linux와 Docker Engine을 실행하기 위한 기반을 구성할 수 있다.

전체 과정은 다음과 같이 정리할 수 있다.

```text
Physical Hardware
        ↓
Windows Host OS
        ↓
CPU Virtualization
  (Intel VT-x / AMD-V)
        ↓
Oracle VirtualBox
        ↓
Ubuntu Virtual Machine
        ↓
Linux Kernel
        ↓
Docker Engine
        ↓
Docker Container
        ↓
Application Service
```

여기서 가장 중요한 점은 **Docker와 VirtualBox가 서로 다른 가상화 계층에서 동작한다는 사실**이다.

VirtualBox는 가상 하드웨어를 제공하고 Guest OS를 실행한다.

Docker는 Linux Kernel을 공유하는 격리된 프로세스 실행 환경을 제공한다.

이러한 차이를 이해하면 VM 가상화와 컨테이너 가상화가 실제 시스템에서 어떻게 함께 사용되는지 파악할 수 있다.

또한 이후 Ubuntu 설치와 Docker Engine 구성, Docker Network 및 Container Runtime을 이해할 때도 전체 구조를 자연스럽게 연결할 수 있다.

#### 한 줄 요약

> Oracle VirtualBox는 Hypervisor 기반의 VM 가상화 플랫폼으로, 하나의 물리 컴퓨터에서 Ubuntu와 같은 독립적인 Guest OS를 실행할 수 있도록 지원한다. Docker를 직접 설치하기 위한 Linux 환경을 구성할 때 VirtualBox를 활용할 수 있으며, CPU 가상화 지원 기능과 NAT, Host-Only Network 등의 네트워크 구성을 이해하는 것이 중요하다. VirtualBox는 운영체제 실행 환경을 제공하고 Docker는 해당 운영체제의 Linux Kernel을 활용하여 컨테이너를 실행한다.
