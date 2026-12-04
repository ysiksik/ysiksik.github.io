---
layout: post
bigtitle: 'Helm'
subtitle: Ch 2. Helm 설치 및 실습 
date: '2026-11-27 00:00:10 +0900'
categories:
    - for-backend-developers-kubernetes
comments: true
---

# Ch 2. Helm 설치 및 실습

# Ch 2. Helm 설치 및 실습
* toc
{:toc}

---

## Helm 설치하기

### Helm CLI 설치 완벽 가이드: Minikube 환경 구성부터 Kubernetes 연결 및 실행 확인까지

Helm은 Kubernetes 애플리케이션을 설치하고 관리하기 위한 패키지 관리자이다.

Kubernetes에서는 일반적으로 Deployment, Service, ConfigMap, Secret, StatefulSet 등의 리소스를 조합하여 애플리케이션을 실행한다.

이러한 리소스들을 개별적으로 생성하고 관리할 수도 있지만, 애플리케이션이 복잡해질수록 설치와 변경, 삭제 과정에서 관리해야 하는 요소가 증가한다.

Helm은 이러한 Kubernetes 리소스들을 Chart라는 패키지로 구성하고, Release라는 단위로 관리한다.

대표적으로 다음과 같은 기능을 제공한다.

| 명령어 | 주요 기능 |
|---|---|
| `helm install` | Chart를 이용하여 애플리케이션 설치 |
| `helm upgrade` | 설치된 Release의 Chart 또는 설정 변경 |
| `helm rollback` | 이전 Release Revision으로 복구 |
| `helm uninstall` | Release 삭제 |
| `helm list` | 설치된 Release 조회 |
| `helm history` | Release 변경 이력 확인 |
| `helm template` | Chart를 Kubernetes Manifest로 렌더링 |
| `helm lint` | Chart의 구조와 Template 검사 |

이러한 기능을 사용하려면 먼저 Helm CLI를 설치해야 한다.

다행히 Helm은 Go 언어로 개발된 실행 파일을 제공하므로 복잡한 런타임 환경을 별도로 구성할 필요가 없다.

운영체제에 맞는 Helm CLI를 설치하고 Kubernetes 클러스터에 접근할 수 있도록 설정하면 된다.

전체 준비 과정은 다음과 같다.

```mermaid
flowchart TD
    A["실행 환경 준비"] --> B["Kubernetes 클러스터 구성"]
    B --> C["Minikube 실행"]
    C --> D["kubectl 연결 확인"]

    D --> E["Helm CLI 설치"]
    E --> F["Helm 버전 확인"]
    F --> G["Kubernetes 연결 확인"]

    G --> H["Chart 검사 및 렌더링"]
    H --> I["Helm 사용 준비 완료"]
```

여기서는 Minikube를 이용하여 로컬 Kubernetes 환경을 구성하고 Helm CLI를 설치하는 과정을 살펴본다.

다만 Minikube는 필수 조건이 아니다.

이미 Kubernetes 클러스터를 사용하고 있다면 Minikube 설치 과정을 생략하고 Helm CLI 설치부터 진행할 수 있다.

---

### Helm 설치에 필요한 환경

Helm을 사용하기 위해 필요한 요소는 크게 세 가지이다.

첫 번째는 Helm CLI이다.

두 번째는 Kubernetes 클러스터이다.

세 번째는 Kubernetes API Server에 접근하기 위한 인증 및 권한 정보이다.

각 요소의 역할은 다음과 같다.

| 구성 요소 | 역할 |
|---|---|
| Helm CLI | Chart 설치 및 Release 관리 |
| Kubernetes Cluster | 애플리케이션이 실행되는 환경 |
| kubectl | Kubernetes 리소스 관리 및 상태 확인 |
| Kubeconfig | Kubernetes 클러스터 연결 정보 |
| Kubernetes API Server | Kubernetes 리소스 생성 및 관리 요청 처리 |
| RBAC | 사용자가 수행할 수 있는 Kubernetes 작업 제한 |

Helm은 Kubernetes 클러스터 외부에서 실행할 수 있다.

예를 들어 개발자의 로컬 PC에 Helm을 설치하고 원격 Kubernetes 클러스터에 애플리케이션을 배포할 수 있다.

```mermaid
flowchart LR
    subgraph Local["Local Development Environment"]
        A["Helm CLI"]
        B["kubectl"]
        C["Kubeconfig"]
    end

    A --> C
    B --> C

    C --> D["Kubernetes API Server"]

    subgraph Cluster["Kubernetes Cluster"]
        D --> E["Deployment"]
        D --> F["Service"]
        D --> G["ConfigMap"]
        E --> H["Pod"]
    end
```

Helm 3 이후에는 클러스터 내부에 별도의 Tiller 서버를 설치하지 않는다.

Helm CLI가 Kubernetes API Server와 직접 통신하기 때문이다.

따라서 Helm CLI 설치 자체는 Kubernetes 클러스터에 새로운 리소스를 생성하지 않는다.

실제 애플리케이션을 배포하는 명령어를 실행할 때 Kubernetes API Server에 요청을 전달한다.

---

### Minikube란?

Minikube는 로컬 환경에서 Kubernetes 클러스터를 실행할 수 있도록 지원하는 도구이다.

일반적으로 Kubernetes 클러스터를 구축하려면 Control Plane과 Worker Node, Container Runtime, 네트워크 구성 요소 등을 설정해야 한다.

하지만 Helm의 동작을 확인하기 위해 처음부터 복잡한 Kubernetes 인프라를 구축할 필요는 없다.

Minikube를 사용하면 로컬 PC에서 Kubernetes 환경을 비교적 간편하게 구성할 수 있다.

```mermaid
flowchart TD
    A["Local PC"] --> B["Minikube"]

    B --> C["Container 또는 VM"]

    C --> D["Kubernetes Node"]

    D --> E["Control Plane"]
    D --> F["Kubelet"]
    D --> G["Container Runtime"]

    G --> H["Application Pod"]
```

Minikube는 Docker와 같은 Container Runtime 환경이나 가상 머신 기반 Driver를 이용하여 Kubernetes 클러스터를 실행한다.

개발자가 별도의 클라우드 Kubernetes 서비스를 구성하지 않고도 Pod, Deployment, Service 등의 리소스를 생성하고 관리할 수 있다는 장점이 있다.

공식적으로 안내되는 기본 요구사항은 다음과 같다.

| 항목 | 기본 요구사항 |
|---|---|
| CPU | 2개 이상의 CPU |
| Memory | 2GB 이상의 사용 가능한 메모리 |
| Disk | 20GB 이상의 사용 가능한 공간 |
| Network | 필요한 이미지 및 구성 요소 다운로드를 위한 네트워크 |
| 실행 환경 | Docker 또는 호환 가능한 Container/VM Driver |

이는 기본적인 시작 요구사항이다.

Helm Chart를 설치하고 여러 Pod를 실행할 예정이라면 4GB 이상의 메모리를 사용할 수 있도록 구성하는 편이 유리하다.

실제 필요한 자원은 배포하는 애플리케이션의 종류와 개수에 따라 달라진다.

---

### Minikube 설치하기

Minikube는 Linux, macOS, Windows 등 다양한 운영체제를 지원한다.

운영체제와 아키텍처에 따라 설치 방법이 다르다.

대표적인 설치 방법은 다음과 같다.

| 환경 | 설치 방법 |
|---|---|
| macOS | Homebrew 또는 바이너리 설치 |
| Ubuntu | 바이너리 또는 DEB 패키지 설치 |
| Fedora/RHEL 계열 | 바이너리 또는 RPM 패키지 설치 |
| Windows | Windows Package Manager 또는 실행 파일 설치 |

여기서는 macOS와 Ubuntu를 기준으로 설명한다.

#### macOS에서 Minikube 설치하기

Homebrew가 설치되어 있다면 다음 명령어로 Minikube를 설치할 수 있다.

```bash
brew install minikube
```

설치 후 버전을 확인한다.

```bash
minikube version
```

출력 예시:

```text
minikube version: v1.x.x
```

실제 버전은 설치 시점에 따라 달라진다.

Mac에서 Homebrew를 사용하는 경우 설치 경로는 CPU 아키텍처에 따라 달라질 수 있다.

일반적으로 Apple Silicon 환경에서는 다음 경로를 사용한다.

```text
/opt/homebrew/bin
```

Intel Mac에서는 다음 경로가 사용될 수 있다.

```text
/usr/local/bin
```

실제 설치된 위치는 다음 명령어로 확인한다.

```bash
command -v minikube
```

#### Ubuntu에서 Minikube 설치하기

Ubuntu x86-64 환경에서는 공식 바이너리를 다운로드할 수 있다.

```bash
curl -LO \
  https://github.com/kubernetes/minikube/releases/latest/download/minikube-linux-amd64
```

다운로드한 파일을 실행 가능한 위치에 설치한다.

```bash
sudo install minikube-linux-amd64 /usr/local/bin/minikube
```

설치가 완료되었다면 다운로드한 파일을 정리한다.

```bash
rm minikube-linux-amd64
```

버전을 확인한다.

```bash
minikube version
```

여기서 `install`은 Linux에서 제공하는 파일 설치 명령어이다.

실행 파일을 적절한 위치에 복사하고 권한을 설정하는 데 사용할 수 있다.

ARM64 Linux 환경에서는 `minikube-linux-arm64` 바이너리를 선택해야 한다.

운영체제와 CPU 아키텍처에 맞는 실행 파일을 선택하는 것이 중요하다.

---

### Minikube 실행하기

Minikube 설치가 완료되었다면 Kubernetes 클러스터를 실행해보자.

다음 명령어를 실행한다.

```bash
minikube start
```

이 명령어는 필요한 Kubernetes 구성 요소를 준비하고 로컬 Kubernetes 클러스터를 시작한다.

최초 실행 시에는 다음 작업이 이루어질 수 있다.

- Kubernetes 실행에 필요한 이미지 다운로드
- Container 또는 Virtual Machine 생성
- Kubernetes Control Plane 설정
- Kubelet 및 Container Runtime 구성
- Kubernetes 네트워크 구성
- Kubeconfig 설정

따라서 최초 실행은 이미 설치된 클러스터를 시작하는 경우보다 많은 준비 작업이 필요할 수 있다.

Docker Driver를 명시적으로 사용하려면 다음과 같이 실행할 수 있다.

```bash
minikube start --driver=docker
```

이 명령어를 사용하려면 Docker가 설치되어 있고 정상적으로 실행 중이어야 한다.

자원을 지정하여 실행할 수도 있다.

```bash
minikube start \
  --driver=docker \
  --cpus=2 \
  --memory=4096
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 설명 |
|---|---|
| `--driver=docker` | Docker Driver 사용 |
| `--cpus=2` | CPU 2개 할당 |
| `--memory=4096` | 메모리 4096MiB 할당 |

이미 생성된 Minikube 클러스터가 있다면 기존 구성과 Driver 설정에 따라 별도의 조정이 필요할 수 있다.

정상적으로 시작되면 Minikube는 Kubernetes 클러스터와 연결할 수 있도록 Kubeconfig를 설정한다.

---

### Minikube 실행 상태 확인하기

클러스터가 정상적으로 실행 중인지 확인하려면 다음 명령어를 사용한다.

```bash
minikube status
```

정상적인 경우 다음과 유사한 결과가 출력될 수 있다.

```text
minikube
type: Control Plane
host: Running
kubelet: Running
apiserver: Running
kubeconfig: Configured
```

각 항목의 의미를 살펴보자.

| 항목 | 의미 |
|---|---|
| `host` | Minikube 실행 환경의 상태 |
| `kubelet` | Kubernetes Node Agent 상태 |
| `apiserver` | Kubernetes API Server 상태 |
| `kubeconfig` | 클러스터 연결 설정 상태 |

여기서 중요한 것은 API Server와 Kubeconfig 상태이다.

Helm은 Kubernetes API Server에 접근하여 리소스를 관리하기 때문이다.

Minikube가 정상적으로 실행되고 API Server에 접근할 수 있다면 Helm을 사용할 수 있는 기본적인 클러스터 환경이 준비된 것이다.

---

### kubectl로 Kubernetes 클러스터 확인하기

Minikube를 실행했다면 실제 Kubernetes API Server에 접근할 수 있는지 확인해야 한다.

먼저 다음 명령어를 실행한다.

```bash
kubectl get nodes
```

정상적인 경우 다음과 유사한 결과가 출력된다.

```text
NAME       STATUS   ROLES           AGE   VERSION
minikube   Ready    control-plane   2m    v1.xx.x
```

여기서 `STATUS`가 `Ready`인지 확인한다.

각 필드의 의미는 다음과 같다.

| 필드 | 설명 |
|---|---|
| NAME | Kubernetes Node 이름 |
| STATUS | Node 상태 |
| ROLES | Node가 수행하는 역할 |
| AGE | Node가 생성된 이후 경과 시간 |
| VERSION | Kubelet의 Kubernetes 버전 |

Minikube를 기본 구성으로 시작하면 하나의 Node에서 Control Plane과 애플리케이션 실행 기능을 함께 제공하는 경우가 일반적이다.

하지만 Minikube는 다중 Node 구성도 지원하므로 반드시 Node가 하나만 존재하는 것은 아니다.

시스템 Pod도 확인할 수 있다.

```bash
kubectl get pods -n kube-system
```

이 명령어는 Kubernetes 시스템 구성 요소들이 사용하는 Pod를 조회한다.

환경에 따라 CoreDNS, 네트워크 관련 구성 요소 등이 표시될 수 있다.

---

### kubectl이 설치되어 있지 않은 경우

Minikube를 사용하기 위해 반드시 별도의 `kubectl` 바이너리를 설치해야 하는 것은 아니다.

Minikube는 Kubernetes 클러스터와 호환되는 kubectl을 사용할 수 있도록 기능을 제공한다.

다음 명령어를 실행하면 된다.

```bash
minikube kubectl -- get nodes
```

출력 예시:

```text
NAME       STATUS   ROLES           AGE   VERSION
minikube   Ready    control-plane   2m    v1.xx.x
```

여기서 명령어의 구조를 이해해보자.

```text
minikube kubectl -- get nodes
│        │       │  │
│        │       │  └── kubectl에 전달할 명령어
│        │       │
│        │       └── Minikube 옵션과 kubectl 인자 구분
│        │
│        └── kubectl 실행 기능
│
└── Minikube CLI
```

`--` 뒤에 작성한 인자는 kubectl에 전달된다.

따라서 다음 명령어도 사용할 수 있다.

```bash
minikube kubectl -- get pods -A
```

```bash
minikube kubectl -- get services
```

```bash
minikube kubectl -- cluster-info
```

Minikube 공식 문서에서도 이 방식을 안내하고 있다.

---

### kubectl Alias 설정하기

매번 다음과 같이 입력하는 것은 번거로울 수 있다.

```bash
minikube kubectl -- get nodes
```

이를 간단하게 사용하기 위해 Shell Alias를 설정할 수 있다.

```bash
alias kubectl="minikube kubectl --"
```

이제 다음 명령어를 실행하면,

```bash
kubectl get nodes
```

Shell은 내부적으로 다음 명령어를 실행한다.

```bash
minikube kubectl -- get nodes
```

Alias의 동작을 구조적으로 표현하면 다음과 같다.

```mermaid
flowchart LR
    A["kubectl get nodes"] --> B["Shell Alias"]
    B --> C["minikube kubectl -- get nodes"]
    C --> D["Kubernetes API Server"]
```

이렇게 하면 별도의 kubectl을 직접 설치하지 않고도 Minikube에서 제공하는 kubectl을 사용할 수 있다.

#### Alias를 영구적으로 적용하기

앞에서 실행한 Alias 명령어는 현재 Shell 세션에서만 적용될 수 있다.

새로운 터미널을 열었을 때도 사용하려면 Shell 설정 파일에 추가해야 한다.

macOS에서 기본적으로 사용하는 Zsh 환경이라면 다음 파일을 수정한다.

```bash
vi ~/.zshrc
```

다음 내용을 추가한다.

```bash
alias kubectl="minikube kubectl --"
```

변경된 설정을 현재 터미널에 반영한다.

```bash
source ~/.zshrc
```

Bash를 사용한다면 일반적으로 다음 파일을 사용한다.

```bash
vi ~/.bashrc
```

설정 반영:

```bash
source ~/.bashrc
```

이후 다음 명령어로 Alias가 정상적으로 설정되었는지 확인한다.

```bash
type kubectl
```

Alias가 적용되어 있다면 관련 정보가 출력된다.

다만 이 Alias는 Shell에서 `kubectl` 명령어를 입력할 때 적용되는 기능이다.

**Helm이 Kubernetes API Server에 접근할 때 이 Alias를 호출하는 것은 아니다.**

Helm은 자체 Kubernetes Client와 Kubeconfig를 사용하여 API Server에 접근한다.

따라서 kubectl Alias 설정과 Helm의 Kubernetes 연결 설정은 서로 구분해야 한다.

---

### Kubernetes Context 확인하기

Helm을 설치하기 전에 현재 어떤 Kubernetes 클러스터에 연결되어 있는지 확인하는 것이 좋다.

Kubernetes에서는 Kubeconfig를 통해 여러 클러스터에 접근할 수 있다.

현재 Context를 확인한다.

```bash
kubectl config current-context
```

Minikube를 사용하는 경우 다음과 같이 출력될 수 있다.

```text
minikube
```

현재 Context의 연결 정보를 확인할 수도 있다.

```bash
kubectl config view --minify
```

이 명령어는 현재 선택된 클러스터와 사용자, Context 설정을 확인하는 데 사용한다.

일반적으로 Kubeconfig는 다음 위치에 존재한다.

```text
~/.kube/config
```

Helm 역시 기본적으로 Kubernetes 연결 설정을 이용한다.

따라서 현재 Context가 운영 클러스터를 가리키고 있다면 Helm 명령어도 운영 클러스터를 대상으로 실행될 수 있다.

실무에서는 Helm 명령어를 실행하기 전에 대상 클러스터와 Namespace를 확인하는 습관이 중요하다.

---

### Helm CLI 설치 방법

이제 Helm CLI를 설치해보자.

Helm은 여러 설치 방식을 제공한다.

대표적으로 다음과 같다.

| 설치 방법 | 특징 |
|---|---|
| 공식 설치 스크립트 | OS와 아키텍처를 판단하여 바이너리 설치 |
| 공식 바이너리 | 원하는 버전과 아키텍처를 직접 선택 |
| Homebrew | macOS에서 간편하게 설치 및 업데이트 |
| APT | Ubuntu/Debian 계열의 패키지 관리 |
| DNF | Fedora 계열의 패키지 관리 |
| Windows Package Manager | Windows에서 설치 |

이 중 공식 프로젝트에서 직접 제공하는 방식은 바이너리 설치와 설치 스크립트 방식이다.

운영체제별 패키지 관리자를 통한 설치 방식은 별도의 패키지 유지관리 주체가 관여할 수 있다.

따라서 버전 고정이나 바이너리 공급망 검증이 중요한 환경에서는 공식 바이너리를 직접 사용하는 방식도 고려할 수 있다.

---

### Helm 버전 선택하기

Helm을 설치하기 전에 먼저 버전을 결정해야 한다.

Helm은 주요 버전에 따라 내부 구조와 일부 기능이 달라질 수 있다.

Helm 3은 2019년에 출시되었으며, Helm 4는 2025년 11월에 출시되었다.

2026년 11월 기준으로 Helm 4가 현재 주력 버전이다.

다만 기존 Kubernetes 운영 환경에서는 Helm 3을 사용하고 있을 수 있다.

Helm 3의 보안 수정 지원 종료 예정일은 2027년 2월 10일이다.

주요 차이는 다음과 같다.

| 항목 | Helm 3 | Helm 4 |
|---|---|---|
| Tiller | 사용하지 않음 | 사용하지 않음 |
| Kubernetes API 통신 | Helm CLI에서 직접 수행 | Helm CLI에서 직접 수행 |
| Chart 설치 | 지원 | 지원 |
| Upgrade 및 Rollback | 지원 | 지원 |
| Release 관리 | 지원 | 지원 |
| 새로운 기능 개발 | 유지보수 단계 | 주력 개발 버전 |
| 설치 스크립트 | `get-helm-3` | `get-helm-4` |

기존 Helm 3.8.2 환경과 동일한 버전을 재현해야 한다면 해당 버전을 명시적으로 설치할 수 있다.

하지만 새로운 환경을 구성한다면 최신 안정 버전의 Helm 4를 기준으로 시작하는 것이 합리적이다.

이후 예제에서는 Helm 4를 기본으로 사용하며, 필요한 경우 Helm 3 설치 방법도 구분하여 설명한다.

---

### 공식 설치 스크립트로 Helm 설치하기

Helm 프로젝트는 운영체제와 CPU 아키텍처를 확인하고 적절한 바이너리를 설치할 수 있는 스크립트를 제공한다.

공식 설치 스크립트를 이용하면 사용자가 직접 바이너리 파일 이름을 선택하고 압축을 해제하는 과정을 줄일 수 있다.

Helm 4에서는 다음 스크립트를 사용한다.

```text
get-helm-4
```

공식 설치 과정은 다음과 같다.

```mermaid
flowchart TD
    A["설치 스크립트 다운로드"] --> B["스크립트 내용 확인"]
    B --> C["실행 권한 부여"]
    C --> D["스크립트 실행"]

    D --> E["운영체제 확인"]
    E --> F["CPU 아키텍처 확인"]
    F --> G["Helm 버전 결정"]
    G --> H["바이너리 다운로드"]
    H --> I["파일 검증"]
    I --> J["Helm 설치"]
    J --> K["설치 결과 확인"]
```

#### 1. 설치 스크립트 다운로드

다음 명령어를 실행한다.

```bash
curl -fsSL -o get_helm.sh \
  https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-4
```

각 옵션은 다음과 같은 의미를 가진다.

| 옵션 | 의미 |
|---|---|
| `-f` | HTTP 오류 응답을 실패로 처리 |
| `-s` | 진행 정보 등을 간략하게 표시 |
| `-S` | 오류가 발생하면 메시지 표시 |
| `-L` | HTTP Redirect를 따라 이동 |
| `-o get_helm.sh` | 다운로드한 파일을 지정한 이름으로 저장 |

이 명령어를 실행하면 현재 디렉터리에 다음 파일이 생성된다.

```text
get_helm.sh
```

다운로드 여부를 확인한다.

```bash
ls -lh get_helm.sh
```

정상적으로 다운로드되었다면 파일의 크기와 권한 정보가 표시된다.

#### 2. 설치 스크립트 확인

다운로드한 스크립트를 실행하기 전에 내용을 확인하는 것이 좋다.

```bash
less get_helm.sh
```

또는 다음과 같이 앞부분을 확인할 수 있다.

```bash
head -n 60 get_helm.sh
```

스크립트에는 운영체제 확인, 버전 확인, 바이너리 다운로드, 설치 및 검증 등을 위한 Shell 함수와 명령어가 포함되어 있다.

공식 설치 스크립트는 이러한 절차를 자동화하지만, 외부 스크립트를 실행한다는 점은 동일하다.

따라서 특히 운영 서버나 CI/CD 환경에서는 스크립트를 검토하고 버전을 고정하는 방식을 고려하는 것이 좋다.

Helm 공식 문서에서도 설치 스크립트를 실행하기 전에 내용을 확인하도록 안내한다.

#### 3. 실행 권한 부여

다운로드한 파일은 Shell Script이다.

실행 권한을 부여한다.

```bash
chmod 700 get_helm.sh
```

여기서 `700`은 파일 소유자에게 읽기, 쓰기, 실행 권한을 부여하고 다른 사용자에게는 권한을 부여하지 않는 설정이다.

권한을 확인한다.

```bash
ls -l get_helm.sh
```

출력 예시:

```text
-rwx------ 1 user staff 15000 Nov 27 18:00 get_helm.sh
```

실제 파일 크기와 날짜는 환경에 따라 달라진다.

#### 4. 설치 스크립트 실행

이제 스크립트를 실행한다.

```bash
./get_helm.sh
```

스크립트는 운영체제와 아키텍처를 판단하고 적절한 Helm 바이너리를 다운로드하여 설치한다.

일반적인 설치 과정에서는 다음 작업이 이루어진다.

1. 설치 환경 확인
2. Helm 버전 확인
3. 플랫폼에 적합한 바이너리 다운로드
4. 다운로드한 파일 검증
5. 바이너리 압축 해제
6. 설치 디렉터리에 Helm 실행 파일 배치
7. 설치 결과 확인
8. 임시 파일 정리

설치 위치에 따라 관리자 권한이 필요할 수 있다.

예를 들어 `/usr/local/bin`에 파일을 설치하려면 `sudo` 권한이 필요할 수 있다.

설치가 완료되면 다음 명령어로 Helm을 실행할 수 있다.

```bash
helm version
```

정상적으로 실행되면 설치된 Helm 버전이 출력된다.

---

### Helm 3 설치 스크립트와의 차이

Helm 3 환경을 재현하려면 설치 스크립트가 다르다.

Helm 3의 설치 스크립트는 다음과 같다.

```bash
curl -fsSL -o get_helm_3.sh \
  https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3
```

실행 권한을 부여한다.

```bash
chmod 700 get_helm_3.sh
```

특정 버전을 설치할 수도 있다.

예를 들어 Helm 3.8.2를 설치하려면 다음과 같이 작성한다.

```bash
./get_helm_3.sh --version v3.8.2
```

이는 기존 실행 환경을 재현하기 위한 예시이다.

Helm 3.8.2는 오래된 버전이므로 새로운 운영 환경에 사용하는 것은 적절하지 않다.

또한 Helm 3과 Helm 4의 설치 스크립트는 동일한 `helm` 실행 파일 이름을 사용한다.

따라서 같은 설치 경로에 설치하면 기존 바이너리가 교체될 수 있다.

여러 버전을 병행해야 한다면 실행 파일 이름과 설치 경로를 분리하거나 별도의 컨테이너 환경을 활용하는 것이 좋다.

---

### Helm 설치 스크립트는 운영체제를 어떻게 판단할까?

Helm 설치 스크립트는 실행 환경의 정보를 확인하여 적절한 바이너리를 선택한다.

대표적으로 다음 두 가지 정보가 중요하다.

첫 번째는 운영체제이다.

두 번째는 CPU 아키텍처이다.

사용자도 직접 확인할 수 있다.

#### 운영체제 확인

```bash
uname -s
```

macOS에서는 다음과 같이 출력된다.

```text
Darwin
```

Linux에서는 다음과 같이 출력된다.

```text
Linux
```

#### CPU 아키텍처 확인

```bash
uname -m
```

Apple Silicon Mac에서는 일반적으로 다음과 같이 출력된다.

```text
arm64
```

Linux x86-64 환경에서는 다음과 같이 출력된다.

```text
x86_64
```

Linux ARM64 환경에서는 다음과 같이 출력될 수 있다.

```text
aarch64
```

Helm은 이 정보를 바탕으로 적절한 바이너리를 선택한다.

대표적인 플랫폼 이름은 다음과 같다.

| 운영체제 | 아키텍처 | Helm 바이너리 플랫폼 |
|---|---|---|
| Linux | x86-64 | `linux-amd64` |
| Linux | ARM64 | `linux-arm64` |
| macOS | Intel | `darwin-amd64` |
| macOS | Apple Silicon | `darwin-arm64` |
| Windows | x86-64 | `windows-amd64` |

예를 들어 Apple Silicon Mac에서는 다음과 같은 이름의 패키지를 사용한다.

```text
helm-v4.x.x-darwin-arm64.tar.gz
```

Ubuntu x86-64 환경에서는 다음과 같은 패키지를 사용한다.

```text
helm-v4.x.x-linux-amd64.tar.gz
```

운영체제와 CPU 아키텍처가 맞지 않는 바이너리를 다운로드하면 실행할 수 없거나 호환성 문제가 발생할 수 있다.

이러한 이유로 공식 설치 스크립트를 사용하면 환경에 맞는 바이너리를 자동으로 선택할 수 있다는 장점이 있다.

---

### 공식 바이너리로 Helm 직접 설치하기

자동 설치 스크립트를 사용하는 대신 바이너리를 직접 다운로드할 수도 있다.

이 방식은 설치할 버전과 플랫폼을 명시적으로 관리할 수 있다는 장점이 있다.

특히 CI/CD 환경이나 운영 서버에서 동일한 Helm 버전을 재현해야 하는 경우 유용하다.

예를 들어 Helm 4.3.2를 Linux x86-64 환경에 설치한다고 가정하자.

먼저 버전을 지정한다.

```bash
HELM_VERSION=v4.3.2
```

플랫폼을 지정한다.

```bash
HELM_PLATFORM=linux-amd64
```

다운로드한다.

```bash
curl -fLO \
  "https://get.helm.sh/helm-${HELM_VERSION}-${HELM_PLATFORM}.tar.gz"
```

다운로드한 파일은 다음과 같은 이름이다.

```text
helm-v4.3.2-linux-amd64.tar.gz
```

이후 공식 릴리스의 체크섬과 서명을 검증한 뒤 압축을 해제한다.

```bash
tar -zxvf helm-v4.3.2-linux-amd64.tar.gz
```

압축을 해제하면 일반적으로 다음과 같은 구조가 생성된다.

```text
linux-amd64/
├── helm
├── LICENSE
└── README.md
```

여기서 `helm`이 실제 실행 파일이다.

다음 명령어로 설치할 수 있다.

```bash
sudo install -m 755 linux-amd64/helm /usr/local/bin/helm
```

각 요소의 의미는 다음과 같다.

| 요소 | 설명 |
|---|---|
| `sudo` | 관리자 권한으로 실행 |
| `install` | 파일 설치 |
| `-m 755` | 설치할 파일 권한 지정 |
| `linux-amd64/helm` | 원본 실행 파일 |
| `/usr/local/bin/helm` | 최종 설치 경로 |

설치 후 버전을 확인한다.

```bash
helm version
```

이처럼 직접 설치하면 어떤 버전의 바이너리를 사용하고 있는지 명확하게 관리할 수 있다.

공식 Helm 설치 문서는 바이너리 다운로드 후 체크섬과 PGP 서명을 검증하는 방법도 제공한다.

---

### macOS에서 Homebrew로 Helm 설치하기

macOS에서는 Homebrew를 이용하는 방법도 간단하다.

다음 명령어를 실행한다.

```bash
brew install helm
```

설치 후 버전을 확인한다.

```bash
helm version
```

Helm 실행 파일의 위치도 확인할 수 있다.

```bash
command -v helm
```

Apple Silicon Mac에서는 일반적으로 다음 경로가 출력될 수 있다.

```text
/opt/homebrew/bin/helm
```

정확한 위치는 Homebrew 설치 방식과 환경 설정에 따라 달라질 수 있다.

Homebrew로 설치된 Helm을 업그레이드하려면 다음 명령어를 사용할 수 있다.

```bash
brew upgrade helm
```

설치된 Helm 패키지의 정보를 확인하려면 다음 명령어를 사용한다.

```bash
brew info helm
```

Homebrew를 사용하면 설치와 업데이트가 간단하다는 장점이 있다.

다만 일반적인 `brew upgrade`는 패키지 관리자가 제공하는 버전으로 업그레이드하므로, 특정 패치 버전을 장기간 고정해야 하는 환경에서는 별도의 버전 관리 전략이 필요하다.

---

### Helm 설치 경로 확인하기

설치가 완료되었다면 실제 Helm 실행 파일이 어디에 존재하는지 확인해야 한다.

다음 명령어를 실행한다.

```bash
command -v helm
```

출력 예시:

```text
/usr/local/bin/helm
```

실행 파일에 대한 상세 정보도 확인할 수 있다.

```bash
ls -lh "$(command -v helm)"
```

이 명령어는 현재 Shell에서 검색되는 Helm 실행 파일의 경로를 이용하여 파일 정보를 출력한다.

Helm 바이너리가 여러 위치에 존재하는지도 확인할 수 있다.

```bash
type -a helm
```

예를 들어 다음과 같은 상황이 있을 수 있다.

```text
helm is /opt/homebrew/bin/helm
helm is /usr/local/bin/helm
```

이 경우 실제 실행되는 Helm은 Shell의 PATH 검색 순서에 영향을 받는다.

따라서 원하는 버전을 설치했는데도 다른 버전이 실행된다면 PATH와 설치 경로를 확인해야 한다.

---

### PATH 환경 변수 이해하기

운영체제에 프로그램을 설치할 때 PATH는 중요한 역할을 한다.

예를 들어 다음 명령어를 입력했다고 가정하자.

```bash
helm version
```

Shell은 `helm`이라는 실행 파일을 찾기 위해 PATH에 등록된 디렉터리를 검색한다.

```mermaid
flowchart TD
    A["helm version 입력"] --> B["Shell"]

    B --> C["PATH 검색"]

    C --> D["/usr/local/bin"]
    C --> E["/usr/bin"]
    C --> F["기타 실행 파일 경로"]

    D --> G["helm 실행 파일 발견"]

    G --> H["Helm 실행"]
```

현재 PATH는 다음 명령어로 확인할 수 있다.

```bash
echo "$PATH"
```

예를 들어 다음과 같은 값이 출력될 수 있다.

```text
/usr/local/bin:/usr/bin:/bin
```

여기서 각 경로는 콜론(`:`)으로 구분된다.

Helm 실행 파일을 `/usr/local/bin`에 설치했다면 해당 디렉터리가 PATH에 포함되어 있어야 `helm` 명령어를 바로 사용할 수 있다.

반면 PATH에 포함되지 않은 디렉터리에 설치했다면 다음과 같은 오류가 발생할 수 있다.

```text
helm: command not found
```

이 경우 설치 파일의 위치와 PATH 환경 변수를 확인해야 한다.

---

### Helm 설치 확인하기

Helm 바이너리가 정상적으로 설치되었는지 확인하는 가장 기본적인 명령어는 다음과 같다.

```bash
helm version
```

정상적으로 설치되었다면 Helm의 버전과 빌드 정보가 출력된다.

출력 형태는 Helm 버전에 따라 달라질 수 있다.

예를 들어 Helm 3에서는 다음과 유사한 정보가 표시된다.

```text
version.BuildInfo{Version:"v3.x.x", GitCommit:"...", GoVersion:"..."}
```

Helm 4에서는 버전 정보의 출력 형식이 다를 수 있다.

중요한 것은 설치한 Helm의 Major Version과 실제 실행 버전이 의도한 버전인지 확인하는 것이다.

#### Helm 기본 명령어 확인

다음 명령어를 실행한다.

```bash
helm
```

또는 다음과 같이 실행한다.

```bash
helm help
```

Helm에서 사용할 수 있는 주요 명령어와 설명이 출력된다.

대표적인 명령어는 다음과 같다.

| 명령어 | 기능 |
|---|---|
| `helm install` | Chart 설치 |
| `helm upgrade` | Release 업그레이드 |
| `helm rollback` | 이전 Revision으로 롤백 |
| `helm uninstall` | Release 삭제 |
| `helm list` | Release 목록 확인 |
| `helm status` | Release 상태 확인 |
| `helm repo` | Chart Repository 관리 |
| `helm search` | Chart 검색 |
| `helm create` | Chart 기본 구조 생성 |
| `helm lint` | Chart 검사 |
| `helm template` | Chart Template 렌더링 |
| `helm get` | 설치된 Release 정보 조회 |
| `helm history` | Release 변경 이력 조회 |

특정 명령어의 상세 옵션도 확인할 수 있다.

```bash
helm install --help
```

```bash
helm upgrade --help
```

```bash
helm rollback --help
```

각 명령어의 옵션과 사용 방법을 확인할 수 있다.

---

### Helm이 Kubernetes와 정상적으로 연결되는지 확인하기

Helm CLI가 설치되었다고 해서 Kubernetes 연결까지 검증된 것은 아니다.

Helm은 로컬에서 버전 정보를 출력하는 기능과 실제 Kubernetes API를 사용하는 기능을 모두 제공하기 때문이다.

예를 들어 다음 명령어는 Helm 바이너리만 정상적으로 실행되면 사용할 수 있다.

```bash
helm version
```

하지만 다음 명령어는 Kubernetes 클러스터에 접근해야 한다.

```bash
helm list
```

Helm은 Kubernetes API Server와 통신하여 설치된 Release 정보를 조회한다.

정상적으로 연결되었다면 Release 목록이 출력된다.

아직 설치된 Release가 없다면 빈 목록이 나타날 수 있다.

```text
NAME    NAMESPACE    REVISION    UPDATED    STATUS    CHART    APP VERSION
```

출력 형식은 Helm 버전에 따라 달라질 수 있다.

여기서 중요한 점은 **Release가 없어서 목록이 비어 있는 상황과 Kubernetes 연결 자체가 실패한 상황을 구분해야 한다는 것**이다.

Kubernetes API에 접근할 수 없다면 연결 관련 오류 메시지가 출력될 수 있다.

---

### Helm과 Kubeconfig의 관계

Helm은 Kubernetes 클러스터에 접근하기 위해 Kubeconfig를 사용한다.

일반적으로 kubectl과 동일한 Kubernetes Context를 활용할 수 있다.

```mermaid
flowchart TD
    A["Helm CLI"] --> B["Kubeconfig"]

    B --> C["Cluster 정보"]
    B --> D["User 인증 정보"]
    B --> E["Context"]

    C --> F["Kubernetes API Server"]
    D --> F
    E --> F

    F --> G["RBAC 권한 검증"]
    G --> H["Helm 작업 수행"]
```

현재 Context를 확인한다.

```bash
kubectl config current-context
```

Minikube를 사용한다면 다음과 같이 출력될 수 있다.

```text
minikube
```

Helm에서도 특정 Context를 명시적으로 사용할 수 있다.

```bash
helm list --kube-context minikube
```

별도의 Kubeconfig 파일을 지정할 수도 있다.

```bash
helm list --kubeconfig ~/.kube/config
```

이러한 옵션은 여러 Kubernetes 클러스터를 운영하는 환경에서 유용하다.

예를 들어 개발 환경과 운영 환경을 동시에 관리하고 있다면 명령어를 실행하는 시점에 대상 클러스터를 명확하게 지정할 수 있다.

---

### Helm CLI 설치와 Kubernetes 배포의 차이

Helm을 설치하는 과정과 Helm으로 애플리케이션을 배포하는 과정은 별개이다.

예를 들어 다음 명령어는 Helm 바이너리의 버전을 확인한다.

```bash
helm version
```

이 명령어는 Kubernetes 클러스터에 애플리케이션을 설치하지 않는다.

반면 다음 명령어는 Chart를 이용하여 Release를 설치한다.

```bash
helm install my-app ./my-chart
```

이때 Helm은 다음과 같은 작업을 수행한다.

```mermaid
flowchart TD
    A["helm install"] --> B["Chart 로딩"]

    B --> C["Values 적용"]
    C --> D["Template Rendering"]

    D --> E["Kubernetes Manifest 생성"]

    E --> F["Kubernetes API Server"]

    F --> G["Kubernetes 리소스 생성"]
    F --> H["Release 정보 저장"]

    G --> I["Deployment / Service 등"]
    H --> J["Release Storage"]
```

따라서 Helm CLI만 설치한 상태에서는 Kubernetes에 별도의 Release가 생성되지 않는다.

실제 Chart를 설치해야 Release가 생성된다.

---

### Helm 설치 후 간단한 Chart 생성해보기

이제 Helm CLI가 정상적으로 실행되는지 추가로 확인해보자.

Helm은 기본 Chart 구조를 생성하는 기능을 제공한다.

다음 명령어를 실행한다.

```bash
helm create hello-helm
```

이 명령어는 `hello-helm`이라는 디렉터리에 Chart의 기본 구조를 생성한다.

Helm 4에서는 Chart API v3를 사용할 수 있으며, Helm 3과의 호환성을 고려해야 하는 환경에서는 Chart API 버전을 명시적으로 선택할 필요가 있다.

생성된 파일을 확인한다.

```bash
ls -R hello-helm
```

일반적으로 다음과 같은 파일들이 생성된다.

```text
hello-helm/
├── Chart.yaml
├── values.yaml
├── charts/
└── templates/
    ├── deployment.yaml
    ├── service.yaml
    ├── serviceaccount.yaml
    └── ...
```

실제 파일 구성은 Helm 버전에 따라 달라질 수 있다.

여기서 `Chart.yaml`은 Chart의 메타데이터를 정의한다.

`values.yaml`은 기본 설정값을 저장한다.

`templates` 디렉터리에는 Kubernetes Manifest를 생성하기 위한 Template이 포함된다.

이러한 구조를 통해 Helm은 Chart를 렌더링하고 Kubernetes에 배포할 수 있다.

---

### Helm Chart 유효성 검사하기

Chart를 생성했다면 `helm lint`를 이용하여 기본적인 구조를 확인할 수 있다.

```bash
helm lint ./hello-helm
```

정상적으로 검사되면 다음과 유사한 메시지가 출력될 수 있다.

```text
1 chart(s) linted, 0 chart(s) failed
```

이 명령어는 Chart의 메타데이터와 Template 구성 등에서 발생할 수 있는 문제를 검사한다.

하지만 실제 Kubernetes 클러스터에 리소스를 생성하지는 않는다.

따라서 Chart를 개발할 때 실제 배포 이전에 실행하기 좋은 명령어이다.

---

### Helm Template 렌더링 확인하기

Chart가 Kubernetes Manifest로 어떻게 변환되는지도 확인할 수 있다.

다음 명령어를 실행한다.

```bash
helm template hello-release ./hello-helm
```

이 명령어는 `hello-release`라는 Release 이름을 사용한다고 가정하고 Chart를 렌더링한다.

Chart에 포함된 Template과 Values를 이용하여 최종 Kubernetes Manifest를 생성한다.

```mermaid
flowchart LR
    A["Chart Template"] --> C["Helm Template Engine"]

    B["values.yaml"] --> C

    C --> D["Rendered Kubernetes YAML"]
```

출력에는 Deployment, Service 등 여러 Kubernetes 리소스의 YAML이 포함될 수 있다.

중요한 점은 다음과 같다.

**`helm template`은 Kubernetes Manifest를 생성하여 출력할 뿐, 실제 클러스터에 리소스를 설치하지 않는다.**

따라서 Helm이 정상적으로 설치되었는지 확인하는 동시에 Chart의 렌더링 결과도 분석할 수 있다.

설치 이후에는 다음과 같은 명령어를 사용할 수 있다.

```bash
helm install hello-release ./hello-helm
```

다만 실제 설치를 수행하려면 클러스터 연결과 권한, 생성할 리소스의 유효성이 모두 충족되어야 한다.

---

### Helm 설치 과정에서 발생하는 주요 오류

Helm은 단일 실행 파일 형태로 제공되므로 설치가 비교적 간단하지만, 환경에 따라 다양한 문제가 발생할 수 있다.

대표적인 오류를 살펴보자.

#### 1. helm: command not found

다음 명령어를 실행했다고 가정하자.

```bash
helm version
```

그런데 다음 오류가 발생한다.

```text
helm: command not found
```

이 경우 Shell이 Helm 실행 파일을 찾지 못한 것이다.

먼저 실행 파일의 위치를 확인한다.

```bash
command -v helm
```

아무 결과도 출력되지 않는다면 PATH에서 Helm을 찾지 못하는 상황이다.

설치 디렉터리를 확인한다.

```bash
ls -l /usr/local/bin/helm
```

Apple Silicon Mac에서 Homebrew로 설치했다면 다음 경로도 확인할 수 있다.

```bash
ls -l /opt/homebrew/bin/helm
```

실행 파일이 존재하지만 명령어를 사용할 수 없다면 PATH 설정을 확인해야 한다.

#### 2. Permission denied

다운로드한 바이너리를 실행하려는데 권한 오류가 발생할 수 있다.

```text
Permission denied
```

이 경우 실행 권한을 확인한다.

```bash
ls -l ./helm
```

필요하다면 실행 권한을 부여한다.

```bash
chmod +x ./helm
```

이후 다시 실행한다.

```bash
./helm version
```

#### 3. Exec format error

운영체제와 아키텍처에 맞지 않는 바이너리를 다운로드했다면 실행에 실패할 수 있다.

예를 들어 Linux ARM64 환경에서 Linux AMD64 바이너리를 실행하려는 경우이다.

먼저 현재 아키텍처를 확인한다.

```bash
uname -m
```

다운로드한 실행 파일도 확인한다.

```bash
file ./helm
```

두 정보를 비교하여 적절한 바이너리를 사용하고 있는지 확인해야 한다.

#### 4. Kubernetes API Server 연결 오류

Helm은 정상적으로 설치되었지만 다음 명령어가 실패할 수 있다.

```bash
helm list
```

이 경우 Helm 바이너리의 설치 문제와 Kubernetes 연결 문제를 구분해야 한다.

먼저 다음 명령어를 실행한다.

```bash
kubectl cluster-info
```

API Server에 접근할 수 있는지 확인한다.

현재 Context도 확인한다.

```bash
kubectl config current-context
```

Minikube 환경이라면 실행 상태를 확인한다.

```bash
minikube status
```

필요하다면 Minikube를 시작한다.

```bash
minikube start
```

이처럼 Helm 설치가 완료되었더라도 Kubernetes 클러스터의 상태와 연결 설정을 함께 확인해야 한다.

#### 5. Kubernetes RBAC 권한 오류

다음과 같은 오류가 발생할 수 있다.

```text
Error: forbidden
```

이는 Helm이 Kubernetes API Server에 요청했지만 해당 작업을 수행할 권한이 없는 경우에 발생할 수 있다.

예를 들어 Deployment 생성 권한을 확인하려면 다음과 같이 실행한다.

```bash
kubectl auth can-i create deployments -n default
```

출력 예시:

```text
yes
```

또는 다음과 같이 출력될 수 있다.

```text
no
```

Helm Chart는 Deployment 외에도 Service, ConfigMap, Secret, ClusterRole 등 다양한 Kubernetes 리소스를 생성할 수 있다.

따라서 특정 리소스 하나에 대한 권한만 확인하는 것으로는 Chart 전체의 설치 가능 여부를 보장할 수 없다.

---

### Helm 설치 시 고려해야 할 보안 사항

Helm은 Kubernetes 클러스터의 리소스를 생성하거나 변경할 수 있는 도구이다.

따라서 설치 과정뿐 아니라 실행 환경의 보안도 고려해야 한다.

#### 공식 배포 경로 사용

Helm 바이너리는 공식적으로 제공되는 배포 경로를 사용하는 것이 좋다.

공식 릴리스의 체크섬과 서명을 확인하면 다운로드한 파일의 무결성과 출처를 검증하는 데 도움이 된다.

#### 설치 스크립트 확인

설치 스크립트는 운영체제에서 명령어를 실행한다.

따라서 외부 스크립트를 다운로드한 후 곧바로 실행하는 것보다는 내용을 검토하는 편이 안전하다.

특히 다음과 같은 형태는 신중하게 사용해야 한다.

```bash
curl -fsSL <script-url> | bash
```

이 방식은 다운로드한 스크립트를 곧바로 Shell에 전달한다.

따라서 스크립트를 별도로 저장하고 내용을 확인한 후 실행하는 방식이 더 적절할 수 있다.

#### Helm 버전 고정

운영 환경에서는 설치 시점마다 서로 다른 Helm 버전이 설치되지 않도록 관리하는 것이 중요하다.

예를 들어 개발 환경과 CI/CD 환경에서 사용하는 Helm 버전이 다르면 Chart 렌더링이나 명령어의 일부 동작에서 차이가 발생할 수 있다.

따라서 자동화 환경에서는 검증된 버전을 명시적으로 사용하는 것이 좋다.

#### Kubeconfig 접근 권한 관리

Helm은 Kubeconfig를 이용해 Kubernetes API Server에 접근한다.

따라서 Kubeconfig에는 클러스터 접근에 필요한 인증 정보가 포함될 수 있다.

해당 파일이 불필요하게 외부로 노출되지 않도록 관리해야 한다.

또한 Helm을 실행하는 계정에는 필요한 최소한의 Kubernetes 권한을 부여하는 것이 적절하다.

---

### 실무에서 Helm CLI 설치를 관리하는 10가지 방법

Helm은 개발자 개인 PC뿐 아니라 CI/CD 서버, 운영 자동화 환경, 클라우드 기반 Kubernetes 관리 시스템에서도 사용된다.

따라서 단순히 명령어가 실행되는 것만 확인하기보다는 설치 방식과 운영 환경을 표준화하는 것이 중요하다.

다음은 Helm을 안정적으로 사용하기 위해 고려할 수 있는 주요 항목이다.

| 항목 | 관리 방법 | 기대 효과 |
|---|---|---|
| 1. Helm 버전 고정 | 검증된 버전을 명시적으로 설치 | 환경 간 동작 차이 감소 |
| 2. OS·아키텍처 확인 | `uname -s`, `uname -m` 활용 | 잘못된 바이너리 설치 방지 |
| 3. 바이너리 검증 | Checksum 및 서명 검증 | 공급망 위험 감소 |
| 4. 설치 경로 표준화 | PATH와 실행 파일 위치 관리 | 버전 충돌 예방 |
| 5. Kubernetes Context 확인 | 배포 전 대상 클러스터 확인 | 잘못된 클러스터 배포 방지 |
| 6. Kubeconfig 분리 | 개발·운영 환경의 인증 정보 구분 | 환경 간 접근 통제 |
| 7. RBAC 최소 권한 적용 | 필요한 리소스에 대한 권한만 부여 | 보안 위험 감소 |
| 8. Chart 사전 검증 | `helm lint` 실행 | 기본적인 Chart 오류 탐지 |
| 9. Template 사전 확인 | `helm template` 실행 | 실제 Manifest 구조 확인 |
| 10. CI/CD 환경 표준화 | 동일한 Helm 바이너리 사용 | 배포 재현성 향상 |
| 11. 설치 방식 문서화 | 설치 버전과 명령어 기록 | 신규 환경 구성 단순화 |
| 12. Helm과 Kubernetes 버전 호환성 확인 | 공식 지원 정책 기준 점검 | API 호환성 문제 예방 |

특히 여러 백엔드 서비스를 운영하는 환경에서는 개발자가 사용하는 Helm 버전과 CI/CD에서 사용하는 Helm 버전이 서로 다르지 않도록 관리하는 것이 좋다.

예를 들어 다음과 같은 구성을 생각할 수 있다.

```text
Developer Local
    └── Helm 4.x

CI/CD Pipeline
    └── Helm 4.x

Kubernetes Cluster
    └── 지원되는 Kubernetes Version
```

여기서 중요한 것은 단순히 Major Version이 같다는 사실만이 아니다.

실제 배포에 사용하는 Helm의 정확한 버전과 Kubernetes 호환성, Chart의 API 버전까지 검증하는 것이 바람직하다.

---

### Helm 설치와 Chart 배포의 전체 구조

지금까지 살펴본 내용을 하나로 연결해보자.

먼저 Minikube를 실행한다.

```bash
minikube start
```

Kubernetes Node를 확인한다.

```bash
kubectl get nodes
```

그다음 Helm CLI를 설치한다.

```bash
curl -fsSL -o get_helm.sh \
  https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-4
```

```bash
chmod 700 get_helm.sh
```

```bash
./get_helm.sh
```

Helm 버전을 확인한다.

```bash
helm version
```

Kubernetes와의 연결 상태를 확인한다.

```bash
helm list
```

이제 Chart를 생성할 수 있다.

```bash
helm create hello-helm
```

Chart를 검사한다.

```bash
helm lint ./hello-helm
```

최종 Kubernetes Manifest를 확인한다.

```bash
helm template hello-release ./hello-helm
```

여기까지 정상적으로 실행되었다면 Helm CLI 설치와 기본적인 Chart 처리 기능을 사용할 준비가 된 것이다.

전체 관계를 표현하면 다음과 같다.

```mermaid
flowchart TD
    A["Local PC"] --> B["Minikube"]
    B --> C["Kubernetes Cluster"]

    A --> D["Helm CLI"]

    D --> E["Chart"]
    E --> F["Values"]
    F --> G["Template Rendering"]

    G --> H["Kubernetes Manifest"]

    H --> I["Kubernetes API Server"]
    C --> I

    I --> J["Kubernetes Resources"]
    I --> K["Release Storage"]
```

이 구조에서 각각의 책임은 명확하다.

Minikube는 Kubernetes 클러스터를 제공한다.

kubectl은 Kubernetes API를 이용해 리소스를 관리하고 상태를 확인한다.

Helm은 Chart를 렌더링하고 Release 단위로 애플리케이션을 관리한다.

실제 Kubernetes 리소스의 지속적인 상태 관리는 Kubernetes Controller가 담당한다.

이러한 역할을 구분하면 Helm 설치부터 실제 애플리케이션 배포까지의 동작을 쉽게 이해할 수 있다.

---

### 정리

Helm은 Kubernetes 애플리케이션을 패키지 단위로 설치하고 관리하기 위한 도구이다.

Helm을 사용하기 위해서는 Helm CLI와 접근 가능한 Kubernetes 클러스터가 필요하다.

로컬 환경에서는 Minikube를 이용하여 Kubernetes 클러스터를 구성할 수 있다.

Minikube는 Docker 또는 Virtual Machine 기반으로 Kubernetes를 실행하며, kubectl을 통해 리소스를 조회하고 관리할 수 있도록 지원한다.

Minikube가 제공하는 kubectl 기능을 사용하면 별도의 kubectl 설치 없이도 Kubernetes API Server에 접근할 수 있다.

```bash
minikube kubectl -- get nodes
```

또한 Alias를 설정하면 일반적인 kubectl 명령어와 유사한 형태로 사용할 수 있다.

```bash
alias kubectl="minikube kubectl --"
```

Helm CLI는 공식 설치 스크립트나 바이너리, 운영체제별 패키지 관리자를 통해 설치할 수 있다.

Helm 4의 공식 설치 스크립트는 다음과 같다.

```bash
curl -fsSL -o get_helm.sh \
  https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-4
```

스크립트를 확인한 후 실행 권한을 부여한다.

```bash
chmod 700 get_helm.sh
```

설치를 수행한다.

```bash
./get_helm.sh
```

설치가 완료되면 다음 명령어로 버전을 확인할 수 있다.

```bash
helm version
```

이후 Kubernetes 연결 상태를 확인한다.

```bash
helm list
```

여기서 중요한 점은 Helm CLI 설치와 Kubernetes 클러스터 연결이 별도의 단계라는 것이다.

Helm은 로컬에서 단독으로 실행되는 CLI이지만 실제 Chart를 설치하려면 Kubernetes API Server에 접근할 수 있어야 한다.

따라서 Kubeconfig와 Kubernetes Context, RBAC 권한을 함께 확인해야 한다.

또한 Helm 버전은 설치 시점과 배포 환경에 따라 명시적으로 관리하는 것이 좋다.

현재 Helm 4가 주력 버전이므로 새로운 환경에서는 Helm 4를 기준으로 구성할 수 있다.

다만 기존 Helm 3 환경을 운영하고 있다면 Chart와 CLI, SDK의 호환성을 검토하여 업그레이드해야 한다.

이번에 살펴본 주요 명령어를 정리하면 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `minikube version` | Minikube 버전 확인 |
| `minikube start` | Kubernetes 클러스터 시작 |
| `minikube status` | Minikube 상태 확인 |
| `minikube kubectl -- get nodes` | Minikube에서 kubectl 실행 |
| `kubectl get nodes` | Kubernetes Node 확인 |
| `kubectl config current-context` | 현재 Kubernetes Context 확인 |
| `helm version` | Helm 버전 확인 |
| `helm help` | Helm 명령어 확인 |
| `helm list` | 현재 Namespace의 Release 조회 |
| `helm list -A` | 모든 Namespace의 Release 조회 |
| `helm create` | Chart 기본 구조 생성 |
| `helm lint` | Chart 유효성 검사 |
| `helm template` | Chart의 Kubernetes Manifest 렌더링 |
| `helm install` | Chart 설치 |
| `helm upgrade` | Release 업그레이드 |
| `helm rollback` | 이전 Revision으로 복구 |
| `helm uninstall` | Release 삭제 |

결국 Helm 설치에서 가장 중요한 것은 바이너리 설치 자체가 아니다.

**올바른 Helm 버전을 사용하고 있는지, Kubernetes 클러스터에 정상적으로 접근할 수 있는지, 실제 배포에 필요한 권한이 준비되어 있는지를 함께 확인하는 것**이다.

이러한 환경을 구성하면 Helm Chart를 이용한 애플리케이션 설치뿐 아니라 Upgrade, Rollback, Release 관리 등의 기능도 안정적으로 활용할 수 있다.

#### 한 줄 요약

> Helm은 운영체제에 맞는 CLI 바이너리를 설치하면 사용할 수 있는 Kubernetes 패키지 관리자이다. Minikube로 Kubernetes 클러스터를 구성하고 Kubeconfig를 통해 API Server 연결을 확인한 뒤, `helm version`, `helm list`, `helm lint`, `helm template` 등의 명령어로 설치 및 실행 환경을 검증할 수 있다.

## Helm 차트 설치

### Helm Chart 설치 완벽 이해: WordPress 배포부터 Repository, Release, Kubernetes 리소스 및 Minikube 접속까지

Helm은 Kubernetes 애플리케이션을 설치하고 관리하기 위한 패키지 관리자이다.

Kubernetes에서 애플리케이션 하나를 배포하려면 일반적으로 여러 리소스가 필요하다.

예를 들어 WordPress를 Kubernetes에 설치한다고 가정하자.

WordPress는 PHP 기반의 웹 애플리케이션이며, 게시글과 사용자 정보 등을 저장하기 위한 데이터베이스가 필요하다.

따라서 Kubernetes에서 WordPress를 실행하려면 다음과 같은 리소스들이 필요할 수 있다.

| Kubernetes 리소스 | 역할 |
|---|---|
| Deployment | WordPress Pod 생성 및 관리 |
| StatefulSet | MariaDB Pod의 상태 및 배포 관리 |
| Service | WordPress와 MariaDB에 대한 네트워크 접근 제공 |
| ConfigMap | 애플리케이션 설정 데이터 관리 |
| Secret | WordPress 및 데이터베이스 인증 정보 관리 |
| PersistentVolumeClaim | WordPress 파일과 MariaDB 데이터 저장 |
| ServiceAccount | Pod의 Kubernetes API 접근에 사용할 계정 |
| Ingress | HTTP/HTTPS 요청을 애플리케이션으로 전달 |
| HorizontalPodAutoscaler | 조건에 따른 Pod 수량 자동 조정 |

이러한 리소스를 모두 직접 작성하고 설치할 수도 있다.

하지만 Helm을 사용하면 애플리케이션에 필요한 Kubernetes 리소스를 하나의 Chart로 묶어 관리할 수 있다.

사용자는 Chart를 설치하기 위한 명령어를 실행하고, Helm은 Chart와 Values를 이용하여 Kubernetes 리소스를 생성한다.

```mermaid
flowchart TD
    A["Helm Chart"] --> B["Helm Install"]
    B --> C["Kubernetes API Server"]

    C --> D["WordPress Deployment"]
    C --> E["MariaDB StatefulSet"]
    C --> F["Service"]
    C --> G["Secret"]
    C --> H["ConfigMap"]
    C --> I["PersistentVolumeClaim"]

    D --> J["WordPress Pod"]
    E --> K["MariaDB Pod"]

    J --> K
    F --> J
    G --> J
    G --> K
    I --> J
    I --> K
```

이 과정에서 Helm은 설치된 애플리케이션을 Release라는 단위로 관리한다.

이후 Release를 기준으로 업그레이드하거나 이전 버전으로 롤백할 수 있다.

이번에는 WordPress Chart를 사용하여 실제 설치 과정을 살펴보고, Helm이 생성한 Kubernetes 리소스들을 분석해보자.

---

### Helm Chart 설치의 기본 개념

Helm을 사용하여 애플리케이션을 설치하려면 먼저 Chart가 필요하다.

Chart는 Kubernetes 애플리케이션의 설치에 필요한 Template, Values, 메타데이터 등을 포함하는 패키지이다.

Helm에서 Chart를 설치하는 기본 명령어는 다음과 같다.

```bash
helm install [RELEASE_NAME] [CHART] [FLAGS]
```

각 요소의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm` | Helm CLI |
| `install` | Chart를 설치하는 명령어 |
| `RELEASE_NAME` | 설치할 Release의 이름 |
| `CHART` | 설치할 Helm Chart |
| `FLAGS` | 설치 과정에서 사용할 추가 옵션 |

예를 들어 다음과 같은 명령어가 있다고 가정하자.

```bash
helm install my-release bitnami/wordpress
```

이 명령어는 다음과 같이 해석할 수 있다.

```text
helm install my-release bitnami/wordpress
│     │        │         │       │
│     │        │         │       └── Chart 이름
│     │        │         │
│     │        │         └── Repository 별칭
│     │        │
│     │        └── Release 이름
│     │
│     └── 설치 명령어
│
└── Helm CLI
```

즉 `bitnami`라는 이름으로 등록된 Chart Repository에서 `wordpress` Chart를 찾아 `my-release`라는 이름으로 설치하겠다는 의미이다.

여기서 중요한 개념이 있다.

**Chart 이름과 Release 이름은 서로 다른 것이다.**

Chart는 설치에 사용할 패키지이고, Release는 해당 Chart를 이용하여 설치한 애플리케이션 인스턴스이다.

동일한 Chart를 이용하여 서로 다른 Release를 설치할 수도 있다.

```mermaid
flowchart TD
    A["WordPress Chart"] --> B["Release: wordpress-dev"]
    A --> C["Release: wordpress-stage"]
    A --> D["Release: wordpress-prod"]

    B --> E["Development Namespace"]
    C --> F["Staging Namespace"]
    D --> G["Production Namespace"]
```

각 Release는 서로 다른 설정값을 적용할 수 있다.

따라서 같은 WordPress Chart를 사용하더라도 개발 환경과 운영 환경을 서로 다른 구성으로 설치할 수 있다.

---

### Helm Install에서 사용할 수 있는 주요 옵션

Helm의 설치 명령어는 다양한 옵션을 제공한다.

전체 옵션을 확인하려면 다음 명령어를 사용한다.

```bash
helm install --help
```

대표적으로 다음과 같은 옵션들이 있다.

| 옵션 | 역할 |
|---|---|
| `-n`, `--namespace` | Release를 설치할 Namespace 지정 |
| `--create-namespace` | Namespace가 존재하지 않으면 생성 |
| `-f`, `--values` | 별도의 Values 파일 적용 |
| `--set` | CLI에서 Values 설정 |
| `--set-string` | 설정값을 문자열로 지정 |
| `--version` | 설치할 Chart 버전 지정 |
| `--dry-run=client` | 클러스터에 설치하지 않고 설치 결과 검토 |
| `--dry-run=server` | Kubernetes API Server와 연동하여 설치 요청 검증 |
| `--debug` | 상세한 디버그 정보 출력 |
| `--wait` | 지정된 리소스의 준비 상태를 확인하며 대기 |
| `--timeout` | 작업에 사용할 제한 시간 지정 |
| `--rollback-on-failure` | 설치에 실패했을 때 Release 제거 |

Helm 4에서는 기존 Helm 3에서 사용하던 `--atomic`과 관련하여 변경 사항이 있다.

Helm 4에서는 `--rollback-on-failure`를 사용한다.

Helm 3에서는 다음과 같은 형태를 사용할 수 있었다.

```bash
helm install my-release ./my-chart \
  --atomic \
  --timeout 5m
```

Helm 4에서는 다음과 같이 작성한다.

```bash
helm install my-release ./my-chart \
  --rollback-on-failure \
  --timeout 5m
```

설치가 실패하면 설치 작업으로 생성된 Release를 제거하는 방식이다.

다만 애플리케이션이 외부에 저장한 데이터나 별도로 보존하도록 설정한 스토리지까지 완전히 되돌리는 기능은 아니다.

Helm 4에서는 설치 실패 시 복구를 위한 옵션 이름과 동작이 변경되었으므로 사용 중인 Helm 버전에 맞게 명령어를 작성해야 한다.

---

### Helm Chart는 어디에서 찾을 수 있을까?

Helm Chart는 직접 작성할 수도 있지만, 이미 공개된 Chart를 사용할 수도 있다.

Kubernetes 생태계에서는 다양한 오픈소스 애플리케이션의 Helm Chart가 제공된다.

대표적으로 다음과 같은 애플리케이션이 있다.

| 애플리케이션 | 주요 목적 |
|---|---|
| WordPress | 웹사이트 및 콘텐츠 관리 |
| MariaDB | 관계형 데이터베이스 |
| PostgreSQL | 관계형 데이터베이스 |
| Redis | 캐시 및 데이터 저장 |
| Prometheus | 메트릭 수집 및 모니터링 |
| Grafana | 모니터링 데이터 시각화 |
| Nginx | 웹 서버 및 Reverse Proxy |
| Crossplane | Kubernetes 기반 클라우드 리소스 관리 |

이러한 Chart를 검색할 때 사용할 수 있는 서비스가 **Artifact Hub**이다.

Artifact Hub는 여러 Chart Repository와 OCI Registry에 존재하는 패키지를 검색하고 정보를 확인할 수 있도록 지원한다.

Artifact Hub에서는 일반적으로 다음 정보를 확인할 수 있다.

- Chart 이름
- Chart Version
- App Version
- Chart 설명
- 설치 방법
- Repository 정보
- 기본 Values
- Template
- 유지관리 정보

다만 Artifact Hub의 역할을 정확하게 이해해야 한다.

**Artifact Hub는 여러 저장소의 패키지 정보를 검색할 수 있게 하는 카탈로그이며, 실제 Chart 파일은 해당 Chart를 제공하는 Repository나 OCI Registry에서 다운로드한다.**

예를 들어 Bitnami가 제공하는 WordPress Chart를 설치한다면 다음과 같은 흐름이 된다.

```mermaid
flowchart TD
    A["사용자"] --> B["Artifact Hub"]

    B --> C["WordPress Chart 검색"]
    C --> D["Repository 및 설치 정보 확인"]

    D --> E["Helm CLI"]
    E --> F["Chart Repository 또는 OCI Registry"]

    F --> G["WordPress Chart 다운로드"]

    G --> H["Kubernetes 설치"]
```

이처럼 Artifact Hub와 Chart Repository는 서로 다른 역할을 수행한다.

---

### Bitnami WordPress Chart

WordPress 설치에는 Bitnami에서 제공하는 Helm Chart를 사용할 수 있다.

Bitnami WordPress Chart는 WordPress 애플리케이션과 관련 Kubernetes 리소스를 정의한다.

필요한 경우 MariaDB를 의존 Chart로 함께 배포할 수도 있다.

WordPress Chart의 구조를 개념적으로 표현하면 다음과 같다.

```text
WordPress Chart
│
├── Chart.yaml
├── values.yaml
│
├── templates/
│   ├── Deployment
│   ├── Service
│   ├── Secret
│   ├── ConfigMap
│   ├── ServiceAccount
│   ├── Ingress
│   ├── HPA
│   └── PVC
│
└── charts/
    └── MariaDB Chart
        ├── StatefulSet
        ├── Service
        ├── Secret
        └── PVC
```

위 구조는 Chart가 제공하는 주요 리소스를 개념적으로 나타낸 것이다.

**Chart에 Template이 존재한다고 해서 해당 리소스가 무조건 생성되는 것은 아니다.**

예를 들어 HPA와 Ingress는 Chart의 Values 설정에 따라 생성 여부가 결정될 수 있다.

WordPress Chart의 현재 기본 설정에서는 Ingress가 비활성화되어 있으며, MariaDB와 데이터 영속성 기능은 기본적으로 활성화되어 있다.

이제 이러한 Chart를 어떻게 검색하고 설치하는지 살펴보자.

---

### 2026년 기준 Bitnami Chart 사용 시 주의사항

기존에는 Bitnami Chart Repository에 WordPress Chart를 등록한 뒤 다음과 같이 설치하는 방식이 널리 사용되었다.

```bash
helm repo add bitnami https://charts.bitnami.com/bitnami
```

```bash
helm install my-release bitnami/wordpress
```

하지만 현재는 한 가지 중요한 차이가 있다.

Bitnami는 2025년 8월 28일부터 공개 컨테이너 이미지 제공 정책을 변경했다.

기존의 많은 컨테이너 이미지가 `bitnamilegacy` 저장소로 이동했고, 지속적인 보안 업데이트를 제공하는 이미지의 이용 방식도 변경되었다.

따라서 현재 환경에서는 다음 두 가지를 구분해야 한다.

| 구분 | 확인할 사항 |
|---|---|
| Helm Chart 다운로드 | Chart Repository나 OCI Registry에서 Chart를 가져올 수 있는가? |
| 컨테이너 이미지 다운로드 | Chart에 정의된 WordPress와 MariaDB 이미지를 실제로 가져올 수 있는가? |

Chart 다운로드에 성공했다고 해서 Pod가 정상적으로 실행되는 것은 아니다.

예를 들어 Chart는 정상적으로 설치되었지만 이미지에 접근할 수 없다면 Pod가 `ImagePullBackOff` 상태에 빠질 수 있다.

Bitnami의 현재 WordPress Chart는 OCI Registry 방식도 안내하고 있다.

```bash
helm install my-release \
  oci://registry-1.docker.io/bitnamicharts/wordpress
```

다만 해당 Chart가 참조하는 컨테이너 이미지의 접근 권한과 사용 가능한 태그는 별도로 확인해야 한다.

기존의 `docker.io/bitnamilegacy` 이미지는 보안 업데이트가 제공되지 않는 보관용 이미지이므로 운영 환경의 장기적인 해결책으로 사용하지 않는 것이 좋다.

이후에는 전통적인 HTTP Repository 방식을 먼저 이해하고, 현재 환경에서 활용할 수 있는 OCI 방식까지 살펴본다.

---

### Helm Repository 등록하기

Helm에서는 `helm repo` 명령어를 이용하여 Chart Repository를 관리한다.

먼저 다음 명령어를 실행한다.

```bash
helm repo --help
```

Repository 관리에 사용할 수 있는 명령어들을 확인할 수 있다.

대표적으로 다음과 같다.

| 명령어 | 기능 |
|---|---|
| `helm repo add` | Chart Repository 등록 |
| `helm repo list` | 등록된 Repository 조회 |
| `helm repo update` | Repository 인덱스 갱신 |
| `helm repo remove` | 등록된 Repository 제거 |
| `helm repo index` | Chart Repository 인덱스 생성 |

#### 현재 등록된 Repository 확인하기

```bash
helm repo list
```

처음 Helm을 설치한 환경에서는 등록된 Repository가 없을 수 있다.

이 경우 다음과 같은 메시지가 출력될 수 있다.

```text
Error: no repositories to show
```

이는 Helm이 정상적으로 설치되지 않았다는 의미가 아니다.

아직 Chart Repository가 등록되지 않은 상태일 뿐이다.

#### Bitnami Repository 등록하기

다음 명령어를 실행한다.

```bash
helm repo add bitnami https://charts.bitnami.com/bitnami
```

성공하면 다음과 유사한 메시지가 출력된다.

```text
"bitnami" has been added to your repositories
```

이제 다시 Repository 목록을 확인한다.

```bash
helm repo list
```

출력 예시:

```text
NAME      URL
bitnami   https://charts.bitnami.com/bitnami
```

여기서 `bitnami`는 Repository의 별칭이다.

`https://charts.bitnami.com/bitnami`는 Repository에 접근하기 위한 URL이다.

이 별칭을 통해 이후 다음과 같은 형태로 Chart를 참조할 수 있다.

```text
bitnami/wordpress
```

---

### Helm Repository 등록 시 내부적으로 발생하는 일

`helm repo add`를 실행하면 Helm은 Repository의 접근 정보를 로컬에 등록한다.

이때 중요한 점이 있다.

**Repository를 등록했다고 해서 Repository에 존재하는 모든 Chart가 다운로드되는 것은 아니다.**

Helm은 Repository 주소와 인덱스 정보를 이용하여 어떤 Chart가 존재하는지 확인한다.

전통적인 HTTP Chart Repository에는 일반적으로 다음과 같은 파일이 존재한다.

```text
Chart Repository
│
├── index.yaml
│
├── wordpress-1.0.0.tgz
│
├── wordpress-1.1.0.tgz
│
├── mariadb-1.0.0.tgz
│
└── mariadb-1.1.0.tgz
```

여기서 `index.yaml`은 Chart의 목록과 버전, 다운로드 위치 등을 제공하는 파일이다.

Helm은 Repository를 검색할 때 이 인덱스를 활용한다.

실제 Chart를 설치할 때는 필요한 Chart 패키지를 가져온다.

```mermaid
flowchart TD
    A["helm repo add"] --> B["Repository 등록"]

    B --> C["Repository Metadata"]
    C --> D["index.yaml"]

    D --> E["Chart 이름 검색"]
    E --> F["Chart 버전 확인"]

    F --> G["helm install"]
    G --> H["Chart 패키지 다운로드"]
```

이처럼 Repository는 Chart를 설치하기 전에 패키지를 탐색하고 다운로드할 수 있도록 하는 역할을 담당한다.

---

### Repository 정보 갱신하기

Repository를 등록했다면 인덱스를 갱신할 수 있다.

```bash
helm repo update
```

특정 Repository만 갱신할 수도 있다.

```bash
helm repo update bitnami
```

이 명령어는 등록된 Chart Repository에서 새로운 인덱스 정보를 가져온다.

다음과 같은 상황에서 유용하다.

- 새 Chart 버전이 공개된 경우
- 기존 Chart의 메타데이터가 변경된 경우
- Repository에서 새로운 Chart가 추가된 경우
- 오래된 로컬 인덱스를 사용하고 있는 경우

다만 이 명령어는 **설치된 Release를 업그레이드하지 않는다.**

Repository 인덱스를 갱신하는 작업과 Kubernetes에 설치된 애플리케이션을 업그레이드하는 작업은 별개이다.

| 명령어 | 변경 대상 |
|---|---|
| `helm repo update` | 로컬 Repository 인덱스 |
| `helm upgrade` | Kubernetes에 설치된 Release |

이 두 명령어를 혼동하지 않는 것이 중요하다.

---

### Helm Repository에서 Chart 검색하기

등록된 Repository의 Chart를 검색하려면 `helm search repo`를 사용한다.

기본적인 형식은 다음과 같다.

```bash
helm search repo [KEYWORD]
```

예를 들어 다음과 같이 검색할 수 있다.

```bash
helm search repo bitnami
```

이 명령어는 등록된 Repository 인덱스에서 `bitnami`와 관련된 Chart들을 검색한다.

WordPress Chart만 확인하려면 다음과 같이 작성할 수 있다.

```bash
helm search repo bitnami/wordpress
```

출력 결과는 Repository에 등록된 Chart 버전에 따라 달라진다.

일반적으로 다음과 같은 필드가 표시된다.

```text
NAME                CHART VERSION   APP VERSION   DESCRIPTION
bitnami/wordpress   <chart-version> <app-version> WordPress ...
```

각 필드는 다음 의미를 가진다.

| 필드 | 의미 |
|---|---|
| NAME | Repository 별칭과 Chart 이름 |
| CHART VERSION | Chart 패키지 버전 |
| APP VERSION | 애플리케이션 버전 |
| DESCRIPTION | Chart 설명 |

여기서 Chart Version과 App Version은 서로 다른 값이다.

예를 들어 다음과 같은 결과가 있다고 가정하자.

```text
CHART VERSION: 13.2.2
APP VERSION:   5.x.x
```

이 경우 Chart 패키지 버전은 `13.2.2`이고, 해당 Chart가 배포하는 애플리케이션의 버전 정보는 별도로 관리된다.

또한 실제 컨테이너 이미지 태그는 Chart의 Values 설정에 따라 결정될 수 있다.

따라서 Chart Version만 보고 실행되는 WordPress의 정확한 버전을 판단해서는 안 된다.

---

### Chart의 모든 버전 검색하기

기본적인 `helm search repo`는 일반적으로 최신 안정 버전의 Chart를 중심으로 결과를 보여준다.

사용할 수 있는 Chart 버전들을 확인하려면 다음 옵션을 사용한다.

```bash
helm search repo bitnami/wordpress --versions
```

이 명령어는 Repository 인덱스에 등록된 여러 버전의 Chart를 조회한다.

Chart 버전이 변경되면 다음 요소들이 함께 변경될 수 있다.

- WordPress 이미지
- MariaDB 이미지
- Kubernetes 리소스 Template
- 기본 Values
- 의존 Chart 버전
- 보안 설정
- Storage 설정

따라서 운영 환경에서는 단순히 가장 최신 Chart를 자동으로 설치하기보다, 검증한 Chart 버전을 명시적으로 사용하는 것이 좋다.

예를 들어 다음과 같은 형태이다.

```bash
helm install my-release bitnami/wordpress \
  --version <chart-version>
```

실제로 사용 가능한 버전은 현재 Repository에서 조회한 결과를 기준으로 선택해야 한다.

---

### Chart의 기본 설정값 확인하기

Helm Chart는 다양한 설정값을 제공한다.

기본 설정은 일반적으로 `values.yaml`에 정의되어 있다.

해당 Chart의 기본 Values를 확인하려면 다음 명령어를 사용한다.

```bash
helm show values bitnami/wordpress
```

출력에는 상당히 많은 설정값이 포함될 수 있다.

이러한 설정 중 대표적인 항목들을 살펴보자.

```yaml
replicaCount: 1

wordpressUsername: user

service:
  type: LoadBalancer

ingress:
  enabled: false

persistence:
  enabled: true
  size: 10Gi

mariadb:
  enabled: true

  primary:
    persistence:
      enabled: true
      size: 8Gi
```

위 YAML은 주요 설정을 이해하기 위해 현재 Chart의 일부 기본값만 정리한 예시이다.

실제 `values.yaml`에는 훨씬 많은 설정이 포함되어 있다.

각 설정의 의미는 다음과 같다.

| 설정 | 의미 |
|---|---|
| `replicaCount` | WordPress Replica 수 |
| `wordpressUsername` | WordPress 관리자 계정 이름 |
| `service.type` | WordPress Service 타입 |
| `ingress.enabled` | Ingress 생성 여부 |
| `persistence.enabled` | WordPress 데이터 영속성 사용 여부 |
| `persistence.size` | WordPress 데이터 PVC 크기 |
| `mariadb.enabled` | MariaDB 배포 여부 |
| `mariadb.primary.persistence.enabled` | MariaDB 데이터 영속성 사용 여부 |
| `mariadb.primary.persistence.size` | MariaDB PVC 크기 |

설정값을 변경하지 않고 Chart를 설치하면 기본 Values가 적용된다.

하지만 실제로 생성되는 리소스는 Chart의 버전과 사용자의 추가 설정에 따라 달라진다.

---

### Chart Template 확인하기

Values가 설정값이라면 Template은 그 설정값을 사용하여 Kubernetes 리소스를 생성하기 위한 정의이다.

예를 들어 WordPress Deployment Template에는 다음과 같은 표현식이 포함될 수 있다.

```yaml
spec:
  replicas: {{ .Values.replicaCount }}
```

이 표현식은 일반적인 Kubernetes YAML이 아니라 Helm Template 문법이다.

Helm은 Template을 렌더링하면서 Values를 실제 값으로 적용한다.

예를 들어 다음 설정이 있다면,

```yaml
replicaCount: 1
```

최종 Manifest는 다음과 같이 생성된다.

```yaml
spec:
  replicas: 1
```

이러한 과정을 **Template Rendering**이라고 한다.

```mermaid
flowchart TD
    A["Helm Chart"] --> B["Deployment Template"]
    A --> C["Service Template"]
    A --> D["Secret Template"]

    E["values.yaml"] --> F["Helm Template Engine"]

    B --> F
    C --> F
    D --> F

    F --> G["Rendered Kubernetes Manifest"]
```

따라서 Chart에 어떤 Template이 존재하고 어떤 Values를 사용하는지 확인하면 Helm이 설치 과정에서 어떤 Kubernetes 리소스를 생성할지 이해할 수 있다.

---

### OCI Registry에서 WordPress Chart 조회하기

현재 Bitnami는 OCI Registry를 통한 Chart 설치도 안내하고 있다.

OCI Registry 방식에서는 전통적인 HTTP Repository를 로컬에 별칭으로 등록하지 않고 Chart를 직접 참조할 수 있다.

다음과 같은 형식을 사용한다.

```text
oci://registry-1.docker.io/bitnamicharts/wordpress
```

이 주소에서 각 부분의 의미는 다음과 같다.

| 부분 | 의미 |
|---|---|
| `oci://` | OCI Registry 기반 Chart 참조 |
| `registry-1.docker.io` | Registry 서버 |
| `bitnamicharts` | Chart가 저장된 Repository 경로 |
| `wordpress` | Chart 이름 |

Chart 메타데이터를 확인하려면 다음과 같이 작성한다.

```bash
helm show chart \
  oci://registry-1.docker.io/bitnamicharts/wordpress
```

기본 Values도 조회할 수 있다.

```bash
helm show values \
  oci://registry-1.docker.io/bitnamicharts/wordpress
```

이 방식은 기존의 `bitnami/wordpress`라는 Repository 별칭을 사용하는 방식과 다르다.

| 구분 | HTTP Chart Repository | OCI Registry |
|---|---|---|
| Chart 참조 | `bitnami/wordpress` | `oci://registry-1.docker.io/bitnamicharts/wordpress` |
| Repository 등록 | 일반적으로 필요 | 별도 `helm repo add` 불필요 |
| Chart 검색 | `helm search repo` | Registry 또는 카탈로그 검색 |
| 메타데이터 | `index.yaml` 활용 | OCI Manifest 활용 |
| 다운로드 | Helm Repository | OCI Registry |

OCI 방식이라고 해서 컨테이너 이미지에 대한 인증 문제까지 자동으로 해결되는 것은 아니다.

Chart 패키지 접근과 WordPress·MariaDB 이미지 접근은 별도로 검증해야 한다.

---

### WordPress 설치를 위한 환경 확인

이제 Kubernetes에 WordPress를 설치하기 위한 환경을 확인해보자.

먼저 Helm 버전을 확인한다.

```bash
helm version
```

Kubernetes 클러스터에 연결할 수 있는지도 확인한다.

```bash
kubectl get nodes
```

Minikube를 사용한다면 다음과 같은 결과가 나타날 수 있다.

```text
NAME       STATUS   ROLES           AGE   VERSION
minikube   Ready    control-plane   5m    v1.xx.x
```

여기서 Node가 `Ready` 상태인지 확인한다.

다음으로 StorageClass를 확인한다.

```bash
kubectl get storageclass
```

출력 예시:

```text
NAME                 PROVISIONER                  RECLAIMPOLICY
standard (default)   k8s.io/minikube-hostpath    Delete
```

실제 StorageClass 이름과 Provisioner는 환경에 따라 달라진다.

WordPress Chart는 데이터 영속성을 위해 PVC를 생성할 수 있다.

따라서 PVC를 처리할 수 있는 StorageClass 또는 PV가 필요하다.

다음으로 충분한 자원이 있는지 확인한다.

```bash
kubectl top nodes
```

이 명령어는 Metrics Server가 설치되어 있어야 정상적으로 동작한다.

Metrics Server가 없다면 다음 명령어로 Node의 할당 가능한 자원을 확인할 수 있다.

```bash
kubectl describe node minikube
```

WordPress와 MariaDB를 함께 실행하려면 두 애플리케이션이 사용할 메모리와 CPU가 충분해야 한다.

특히 로컬 Minikube의 자원이 부족하면 Pod가 `Pending` 상태에 머무르거나 `OOMKilled`로 종료될 수 있다.

---

### WordPress 설치용 Namespace 생성하기

리소스를 구분해서 관리하기 위해 별도의 Namespace를 사용하자.

다음 명령어로 Namespace를 생성한다.

```bash
kubectl create namespace wordpress-lab
```

정상적으로 생성되면 다음과 같은 메시지가 출력된다.

```text
namespace/wordpress-lab created
```

Namespace를 확인한다.

```bash
kubectl get namespace wordpress-lab
```

출력 예시:

```text
NAME            STATUS   AGE
wordpress-lab   Active   10s
```

Helm은 Namespace를 기준으로 Release를 관리한다.

따라서 이후 설치할 WordPress Release는 `wordpress-lab` Namespace에 속하게 된다.

---

### WordPress 설치용 Values 파일 작성하기

기본 Values를 그대로 사용할 수도 있지만, 설치에 사용할 설정을 명시적으로 관리하면 어떤 값이 적용되는지 이해하기 쉽다.

이번에는 간단한 설정 파일을 작성해보자.

**wordpress-values.yaml**

```yaml
# WordPress 설정
replicaCount: 1

wordpressUsername: user
wordpressBlogName: Helm WordPress Lab

# 네트워크 설정
service:
  type: LoadBalancer

# Ingress는 별도로 사용하지 않음
ingress:
  enabled: false

# WordPress 데이터 저장
persistence:
  enabled: true
  size: 2Gi

# MariaDB 사용
mariadb:
  enabled: true

  primary:
    persistence:
      enabled: true
      size: 2Gi

# 선택 기능
metrics:
  enabled: false
```

이 설정은 로컬에서 Chart의 구조를 이해하기 위한 예시이다.

WordPress의 Replica를 1개로 설정하고, 외부 접근을 확인하기 위해 Service 타입을 `LoadBalancer`로 지정했다.

또한 WordPress와 MariaDB에 PVC를 사용하도록 설정했다.

설정값은 다음과 같은 의미를 가진다.

| 설정 | 값 | 목적 |
|---|---|---|
| `replicaCount` | 1 | WordPress Pod 1개 실행 |
| `wordpressUsername` | user | 관리자 계정 이름 |
| `wordpressBlogName` | Helm WordPress Lab | 사이트 이름 |
| `service.type` | LoadBalancer | 외부 접근용 Service 생성 |
| `ingress.enabled` | false | Ingress 생성 비활성화 |
| `persistence.enabled` | true | WordPress 데이터 영속성 활성화 |
| `persistence.size` | 2Gi | WordPress PVC 크기 |
| `mariadb.enabled` | true | MariaDB 설치 |
| `mariadb.primary.persistence.enabled` | true | MariaDB 데이터 영속성 활성화 |
| `mariadb.primary.persistence.size` | 2Gi | MariaDB PVC 크기 |

여기서는 관리자 비밀번호를 Values에 직접 작성하지 않았다.

Chart가 비밀번호를 생성하도록 하는 방식이다.

운영 환경에서는 기존 Kubernetes Secret을 참조하도록 설정하거나 별도의 Secret 관리 시스템을 사용하는 것이 좋다.

또한 여러 Replica를 사용하는 WordPress 환경에서는 공유 파일 스토리지, 세션, 데이터베이스 부하 등을 함께 고려해야 하므로 단순히 `replicaCount`만 증가시키는 것은 적절하지 않을 수 있다.

---

### 실제 설치 전에 Chart 검사하기

Chart를 실제 Kubernetes에 설치하기 전에 렌더링 결과를 확인할 수 있다.

먼저 OCI Chart의 Values를 저장해보자.

```bash
helm show values \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  > wordpress-default-values.yaml
```

이 명령어는 Chart의 기본 Values를 파일로 저장한다.

다음으로 Chart를 다운로드할 수 있다.

```bash
helm pull \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  --untar
```

정상적으로 다운로드되면 `wordpress` 디렉터리가 생성된다.

Chart의 구조를 확인한다.

```bash
ls wordpress
```

일반적으로 다음과 같은 항목이 존재한다.

```text
Chart.yaml
values.yaml
templates
charts
```

이제 Chart를 검사한다.

```bash
helm lint ./wordpress \
  -f wordpress-values.yaml
```

이 명령어는 Chart의 구조와 Template에 대한 기본적인 검사를 수행한다.

정상적으로 검사되면 다음과 유사한 결과가 나타날 수 있다.

```text
1 chart(s) linted, 0 chart(s) failed
```

실제 검사 결과는 Chart 버전과 설정에 따라 달라진다.

다음으로 Kubernetes Manifest를 렌더링한다.

```bash
helm template my-release ./wordpress \
  -n wordpress-lab \
  -f wordpress-values.yaml
```

이 명령어는 Chart와 Values를 조합하여 최종 Kubernetes Manifest를 출력한다.

하지만 Kubernetes 클러스터에 실제로 리소스를 생성하지는 않는다.

출력되는 Manifest에 다음과 같은 리소스가 포함되는지 확인할 수 있다.

- Deployment
- StatefulSet
- Service
- Secret
- PersistentVolumeClaim
- ConfigMap

단, 실제 생성되는 리소스는 Chart 버전과 Values 조건에 따라 달라진다.

또한 렌더링 결과에는 Secret의 데이터가 포함될 수 있으므로 운영 환경의 실제 인증 정보를 사용하는 경우 출력 파일과 로그에 주의해야 한다.

---

### Helm Chart 설치하기

이제 WordPress Chart를 설치해보자.

먼저 전통적인 HTTP Repository 방식의 설치 명령어는 다음과 같다.

```bash
helm install my-release bitnami/wordpress \
  --namespace wordpress-lab \
  --values wordpress-values.yaml
```

이 명령어는 로컬에 `bitnami` Repository가 등록되어 있고 WordPress Chart를 제공하는 경우 사용할 수 있다.

현재 Bitnami의 OCI Chart를 사용하는 방식은 다음과 같다.

```bash
helm install my-release \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  --namespace wordpress-lab \
  --values wordpress-values.yaml
```

각 요소를 분석하면 다음과 같다.

| 요소 | 의미 |
|---|---|
| `helm install` | Chart 설치 |
| `my-release` | Release 이름 |
| `oci://.../wordpress` | 설치할 Chart |
| `--namespace wordpress-lab` | 설치 대상 Namespace |
| `--values wordpress-values.yaml` | 사용자 설정값 적용 |

Chart를 특정 버전으로 고정하려면 `--version`을 추가할 수 있다.

```bash
helm install my-release \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  --namespace wordpress-lab \
  --values wordpress-values.yaml \
  --version <chart-version>
```

`<chart-version>`에는 실제 Registry에서 제공하며 검증한 Chart 버전을 지정해야 한다.

이번 예제에서는 Helm의 설치 흐름을 확인하기 위해 별도의 대기 옵션을 사용하지 않았다.

따라서 설치 명령어가 성공하더라도 Pod가 즉시 `Running` 또는 `Ready` 상태라는 의미는 아니다.

**Helm Release가 생성되는 것과 애플리케이션이 정상적으로 실행되는 것은 구분해야 한다.**

또한 현재 Bitnami Chart는 컨테이너 이미지 접근 권한이 필요할 수 있으므로, 위 명령어가 모든 환경에서 WordPress의 정상 실행까지 보장하는 것은 아니다.

---

### Helm Install의 내부 동작

Helm이 Chart를 설치할 때 어떤 일이 발생하는지 살펴보자.

전체 과정은 다음과 같다.

```mermaid
flowchart TD
    A["helm install"] --> B["Chart 로딩"]

    B --> C["Values 병합"]
    C --> D["Template Rendering"]

    D --> E["Kubernetes Manifest 생성"]

    E --> F["Kubernetes API Server"]

    F --> G["리소스 생성"]
    F --> H["Release 정보 저장"]

    G --> I["WordPress Deployment"]
    G --> J["MariaDB StatefulSet"]
    G --> K["Service"]
    G --> L["Secret"]
    G --> M["PVC"]

    H --> N["Helm Release Secret"]
```

각 단계의 의미는 다음과 같다.

#### 1. Chart 확인

Helm은 설치할 Chart의 위치와 버전을 확인한다.

#### 2. Chart 로딩

Repository나 OCI Registry에서 Chart를 가져와 내부 구조를 읽는다.

#### 3. Values 병합

Chart의 기본 Values와 사용자가 전달한 Values를 병합한다.

#### 4. Template Rendering

Chart에 정의된 Template을 렌더링하여 Kubernetes Manifest를 생성한다.

#### 5. Kubernetes 리소스 생성

렌더링된 Manifest를 Kubernetes API Server에 전달한다.

#### 6. Release 정보 저장

설치에 사용한 Chart, Values, Manifest, Revision 등의 정보를 Release Storage에 저장한다.

#### 7. Kubernetes Controller 동작

생성된 Deployment와 StatefulSet 등을 기반으로 Kubernetes Controller가 Pod를 생성하고 관리한다.

즉 Helm이 직접 WordPress 프로세스를 실행하는 것은 아니다.

Helm은 Kubernetes에 필요한 리소스를 생성하고, Kubernetes가 실제 컨테이너 실행을 담당한다.

---

### Helm Install 실행 결과 확인하기

설치 요청이 정상적으로 처리되면 Helm은 Release에 대한 정보를 출력한다.

예를 들어 다음과 같은 결과가 나타날 수 있다.

```text
NAME: my-release
NAMESPACE: wordpress-lab
STATUS: deployed
REVISION: 1
```

실제 출력에는 설치 시각, Chart 정보, 설치 후 안내 메시지 등이 추가될 수 있다.

각 항목의 의미는 다음과 같다.

| 항목 | 의미 |
|---|---|
| NAME | Release 이름 |
| NAMESPACE | Release가 속한 Namespace |
| STATUS | Helm Release 상태 |
| REVISION | Release 변경 이력 번호 |

여기서 `REVISION: 1`은 최초 설치를 의미한다.

이후 Upgrade를 수행하면 Revision이 증가한다.

```text
최초 설치
Revision 1

       ↓

첫 번째 Upgrade
Revision 2

       ↓

두 번째 Upgrade
Revision 3
```

Rollback을 수행하더라도 Revision 번호가 이전 값으로 감소하지 않는다.

Rollback 자체도 새로운 Revision으로 기록된다.

Helm은 이러한 Release 이력을 이용하여 이전 배포 상태를 추적하고 복구할 수 있다.

---

### Helm Install 이후 출력되는 NOTES.txt

일부 Helm Chart는 설치가 완료된 후 사용자에게 추가적인 안내 메시지를 제공한다.

이러한 메시지는 Chart 내부의 `templates/NOTES.txt`에서 정의할 수 있다.

예를 들어 WordPress Chart에서는 다음과 같은 정보를 안내할 수 있다.

- 웹사이트 접근 방법
- 관리자 페이지 접근 방법
- 관리자 계정 이름
- 관리자 비밀번호 확인 방법
- Service의 IP 확인 방법
- Port Forwarding 방법

설치 시 출력되는 내용은 Chart의 Version과 Values에 따라 달라질 수 있다.

이 안내 메시지는 Kubernetes가 자동으로 만들어주는 정보가 아니다.

Chart 작성자가 Template을 통해 제공하는 설치 후 안내 메시지이다.

이미 설치된 Release의 안내 메시지를 다시 확인하려면 다음 명령어를 사용할 수 있다.

```bash
helm get notes my-release \
  -n wordpress-lab
```

이를 통해 설치 시 출력되었던 접속 방법과 인증 정보 확인 명령어를 다시 볼 수 있다.

---

### 설치된 Helm Release 조회하기

설치된 Release를 조회하려면 `helm list`를 사용한다.

```bash
helm list -n wordpress-lab
```

축약형인 `helm ls`도 사용할 수 있다.

```bash
helm ls -n wordpress-lab
```

출력 예시는 다음과 같다.

```text
NAME         NAMESPACE      REVISION   STATUS     CHART
my-release   wordpress-lab  1          deployed   wordpress-<version>
```

여기서 `CHART`에는 실제 설치한 Chart 이름과 버전이 표시된다.

기본적으로 `helm list`는 현재 Namespace의 Release를 조회한다.

특정 Namespace를 확인하려면 `-n`을 사용한다.

모든 Namespace의 Release를 확인하려면 다음과 같이 실행한다.

```bash
helm list -A
```

여기서 `-A`는 `--all-namespaces`의 축약형이다.

---

### Helm Status로 Release 상태 확인하기

Release의 상세 상태를 확인하려면 다음 명령어를 사용한다.

```bash
helm status my-release \
  -n wordpress-lab
```

이 명령어는 Release의 상태와 Revision 등의 정보를 보여준다.

여기서 중요한 점은 Helm의 `STATUS`와 Kubernetes Pod의 상태가 서로 다른 개념이라는 것이다.

예를 들어 다음과 같은 상황이 발생할 수 있다.

```text
Helm Release
STATUS: deployed

WordPress Pod
STATUS: ImagePullBackOff
```

이는 Helm이 Kubernetes 리소스 생성 요청을 처리했지만, 실제 컨테이너 이미지를 다운로드하지 못한 상황일 수 있다.

따라서 다음 두 가지를 함께 확인해야 한다.

```bash
helm status my-release -n wordpress-lab
```

```bash
kubectl get pods -n wordpress-lab
```

**Helm Release의 상태와 Kubernetes에서 실제 실행 중인 애플리케이션의 상태를 구분하는 것이 중요하다.**

---

### Kubernetes에서 생성된 리소스 확인하기

이제 Helm이 Kubernetes에 어떤 리소스를 생성했는지 살펴보자.

먼저 Pod를 조회한다.

```bash
kubectl get pods -n wordpress-lab
```

WordPress와 MariaDB 이미지에 정상적으로 접근할 수 있고 필요한 자원이 충분하다면 다음과 유사한 구조의 Pod들이 실행될 수 있다.

```text
NAME                                    READY   STATUS    RESTARTS
my-release-wordpress-xxxxxxxxxx-xxxxx  1/1     Running   0
my-release-mariadb-0                    1/1     Running   0
```

실제 이름과 Pod 수량은 Chart 버전 및 설정에 따라 달라진다.

여기서 중요한 점은 WordPress와 MariaDB가 서로 다른 Kubernetes 리소스에 의해 관리될 수 있다는 것이다.

WordPress는 Deployment로 관리되고, MariaDB는 StatefulSet으로 관리되는 구성이 일반적이다.

따라서 다음 명령어로 각각 확인할 수 있다.

```bash
kubectl get deployments -n wordpress-lab
```

```bash
kubectl get statefulsets -n wordpress-lab
```

정상적인 경우 다음과 같은 리소스가 나타날 수 있다.

```text
Deployment
my-release-wordpress

StatefulSet
my-release-mariadb
```

이 이름 역시 Chart의 Naming Template에 따라 달라질 수 있다.

---

### Deployment와 StatefulSet의 차이

WordPress와 MariaDB를 서로 다른 Kubernetes Workload로 관리하는 이유를 이해해보자.

Deployment는 일반적으로 상태를 외부에 저장하는 애플리케이션을 관리하는 데 적합하다.

반면 StatefulSet은 Pod의 안정적인 식별자와 스토리지 연결이 중요한 애플리케이션에 사용한다.

| 구분 | Deployment | StatefulSet |
|---|---|---|
| 대표 사용처 | 웹 애플리케이션, API 서버 | 데이터베이스, 상태 저장 시스템 |
| Pod 이름 | ReplicaSet에 의해 동적으로 생성 | 순서가 있는 안정적인 이름 |
| Pod 식별자 | 교체 시 변경 가능 | 안정적인 식별자 제공 |
| 스토리지 | PVC 연결 가능 | VolumeClaimTemplate 등 활용 |
| 배포 관리 | 롤링 업데이트 등 | 순서와 상태를 고려한 관리 |

WordPress는 웹 애플리케이션이므로 Deployment로 관리할 수 있다.

MariaDB는 데이터 저장이 중요한 애플리케이션이므로 StatefulSet으로 관리하는 경우가 많다.

다만 StatefulSet을 사용한다고 해서 데이터베이스의 백업이나 고가용성이 자동으로 보장되는 것은 아니다.

실제 운영에서는 스토리지 안정성과 데이터베이스 백업, 복구 전략을 별도로 구성해야 한다.

---

### ConfigMap 확인하기

Chart에서 ConfigMap을 생성하도록 설정했다면 다음 명령어로 확인할 수 있다.

```bash
kubectl get configmaps -n wordpress-lab
```

Helm Chart는 설정값을 ConfigMap으로 제공할 수 있다.

예를 들어 MariaDB 설정이나 WordPress 관련 파일 구성이 ConfigMap으로 관리될 수 있다.

특정 ConfigMap의 내용을 확인하려면 다음과 같이 작성한다.

```bash
kubectl get configmap <configmap-name> \
  -n wordpress-lab \
  -o yaml
```

하지만 모든 설정이 ConfigMap에 저장되는 것은 아니다.

일부 설정은 Deployment의 환경 변수로 직접 전달될 수도 있고, 민감한 정보는 Secret에 저장될 수 있다.

따라서 생성된 ConfigMap의 개수와 내용은 Chart마다 다르다.

---

### Service 확인하기

WordPress와 MariaDB는 서로 네트워크 통신을 수행한다.

WordPress는 MariaDB에 접속하여 게시글과 사용자 정보 등을 읽고 저장한다.

이를 위해 Kubernetes에서는 Service를 사용할 수 있다.

다음 명령어로 Service를 조회한다.

```bash
kubectl get services -n wordpress-lab
```

예를 들어 다음과 같은 구성이 나타날 수 있다.

```text
NAME                   TYPE           CLUSTER-IP      EXTERNAL-IP
my-release-wordpress   LoadBalancer   10.96.100.10    <pending>
my-release-mariadb     ClusterIP      10.96.200.20    <none>
```

실제 IP 주소와 리소스 이름은 환경에 따라 다르다.

여기서 두 Service는 역할이 다르다.

| Service | Type | 목적 |
|---|---|---|
| WordPress | LoadBalancer | 클러스터 외부에서 웹사이트 접근 |
| MariaDB | ClusterIP | 클러스터 내부에서 데이터베이스 접근 |

전체 통신 구조는 다음과 같다.

```mermaid
flowchart TD
    A["Web Browser"] --> B["WordPress LoadBalancer Service"]

    B --> C["WordPress Pod"]

    C --> D["MariaDB ClusterIP Service"]

    D --> E["MariaDB Pod"]

    F["WordPress PVC"] --> C
    G["MariaDB PVC"] --> E
```

WordPress Service는 사용자의 HTTP 요청을 WordPress Pod로 전달한다.

MariaDB Service는 WordPress가 데이터베이스에 접근할 수 있는 내부 네트워크 경로를 제공한다.

---

### PersistentVolumeClaim 확인하기

WordPress와 MariaDB는 데이터를 저장해야 한다.

예를 들어 WordPress는 업로드한 이미지와 플러그인 파일 등을 저장한다.

MariaDB는 게시글과 사용자 정보 등 관계형 데이터를 저장한다.

이러한 데이터를 Pod의 임시 파일 시스템에만 저장하면 Pod가 교체되었을 때 데이터가 유실될 수 있다.

따라서 PersistentVolumeClaim을 이용하여 영속적인 스토리지를 요청한다.

다음 명령어로 PVC를 확인한다.

```bash
kubectl get pvc -n wordpress-lab
```

출력 예시:

```text
NAME                           STATUS   VOLUME       CAPACITY
data-my-release-mariadb-0      Bound    pvc-xxxx     2Gi
my-release-wordpress           Bound    pvc-yyyy     2Gi
```

PVC 이름은 Chart 버전에 따라 달라질 수 있다.

여기서 중요한 필드는 `STATUS`이다.

`Bound`는 PVC가 PV와 바인딩되었다는 의미이다.

다만 **PVC가 Bound 상태라고 해서 애플리케이션 Pod에 정상적으로 마운트되었다는 사실까지 보장하는 것은 아니다.**

실제 마운트 상태를 확인하려면 Pod의 상태와 이벤트를 함께 조회해야 한다.

```bash
kubectl describe pod <pod-name> \
  -n wordpress-lab
```

PVC의 상세 정보도 확인할 수 있다.

```bash
kubectl describe pvc <pvc-name> \
  -n wordpress-lab
```

일반적인 관계는 다음과 같다.

```mermaid
flowchart TD
    A["Pod"] --> B["Volume Mount"]

    B --> C["PersistentVolumeClaim"]

    C --> D["PersistentVolume"]

    D --> E["Storage Backend"]
```

PVC는 필요한 저장 공간을 요청하는 Kubernetes 리소스이다.

PV는 실제 저장소를 나타낸다.

StorageClass와 Provisioner를 사용하면 PVC 요청에 따라 PV가 동적으로 생성될 수 있다.

---

### Secret 확인하기

WordPress와 MariaDB는 인증 정보를 사용한다.

예를 들어 WordPress 관리자 비밀번호와 MariaDB 사용자 비밀번호가 필요하다.

Helm Chart는 이러한 정보를 Kubernetes Secret으로 관리할 수 있다.

Secret 목록을 조회한다.

```bash
kubectl get secrets -n wordpress-lab
```

여기서 다음과 같은 종류의 Secret을 확인할 수 있다.

```text
WordPress 인증 정보 Secret

MariaDB 인증 정보 Secret

Helm Release Secret
```

이 중 Helm Release Secret은 애플리케이션 인증 정보를 저장하는 Secret과 역할이 다르다.

Helm Release Secret은 Release의 메타데이터와 변경 이력 등을 저장하기 위한 리소스이다.

일반적으로 다음과 같은 이름을 가진다.

```text
sh.helm.release.v1.my-release.v1
```

이는 `my-release`라는 Release의 첫 번째 Revision에 해당한다.

Helm Release Secret만 조회하려면 다음 명령어를 사용할 수 있다.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm
```

이러한 구조를 통해 Helm은 별도의 Tiller 서버 없이 Release 이력을 관리할 수 있다.

---

### WordPress 관리자 비밀번호 확인하기

WordPress에 로그인하려면 관리자 계정과 비밀번호가 필요하다.

현재 Bitnami WordPress Chart의 기본 관리자 계정 이름은 일반적으로 `user`이다.

다만 사용자가 `wordpressUsername`을 변경했다면 해당 값이 적용된다.

비밀번호는 Kubernetes Secret에서 확인할 수 있다.

예를 들어 WordPress 인증 정보 Secret의 이름이 `my-release-wordpress`라면 다음 명령어를 사용할 수 있다.

Linux 환경:

```bash
kubectl get secret my-release-wordpress \
  -n wordpress-lab \
  -o jsonpath='{.data.wordpress-password}' |
  base64 --decode
```

macOS 환경:

```bash
kubectl get secret my-release-wordpress \
  -n wordpress-lab \
  -o jsonpath='{.data.wordpress-password}' |
  base64 -D
```

이 명령어는 Kubernetes Secret에 Base64 형태로 저장된 비밀번호를 출력한다.

여기서 주의할 점이 있다.

**Base64는 암호화가 아니라 인코딩이다.**

Secret에 저장된 값이 Base64로 표현되어 있다고 해서 해당 값이 암호학적으로 보호되는 것은 아니다.

따라서 Kubernetes Secret에 대한 RBAC 권한을 적절하게 제한해야 한다.

또한 비밀번호를 터미널에 출력하면 화면 기록 등에 남을 수 있으므로 운영 환경에서는 노출에 주의해야 한다.

---

### Minikube에서 LoadBalancer가 바로 동작하지 않는 이유

이제 WordPress 웹사이트에 접근해보자.

WordPress Service를 조회한다.

```bash
kubectl get svc -n wordpress-lab
```

다음과 같은 결과가 나타날 수 있다.

```text
NAME                   TYPE           CLUSTER-IP      EXTERNAL-IP
my-release-wordpress   LoadBalancer   10.96.100.10    <pending>
```

여기서 `EXTERNAL-IP`가 `<pending>`으로 표시되어 있다.

왜 외부 IP가 할당되지 않았을까?

일반적인 클라우드 Kubernetes 환경에서는 LoadBalancer 타입의 Service를 생성하면 클라우드의 Load Balancer Controller 또는 관련 구성 요소가 외부 Load Balancer를 준비한다.

예를 들어 AWS EKS 환경에서는 적절한 클라우드 통합 구성을 통해 외부 Load Balancer가 생성될 수 있다.

하지만 Minikube는 로컬 개발 환경이다.

따라서 클라우드 환경처럼 외부 Load Balancer가 자동으로 생성되지 않을 수 있다.

이 문제를 해결하기 위해 Minikube는 `minikube tunnel` 기능을 제공한다.

---

### Minikube Tunnel이란?

`minikube tunnel`은 Minikube에서 LoadBalancer 타입의 Service에 접근할 수 있도록 네트워크 경로를 구성하는 기능이다.

Minikube에서 일반적으로 다음과 같은 상황이 발생한다.

```mermaid
flowchart TD
    A["Web Browser"] --> B["LoadBalancer Service"]

    B --> C["EXTERNAL-IP: pending"]

    C --> D["외부 접근 경로 없음"]
```

여기서 Minikube Tunnel을 실행하면 다음과 같은 경로가 구성될 수 있다.

```mermaid
flowchart TD
    A["Web Browser"] --> B["Minikube Tunnel"]

    B --> C["LoadBalancer Service"]

    C --> D["WordPress Pod"]
```

Minikube Tunnel은 호스트 시스템에서 실행되며 Service에 접근하기 위한 네트워크 라우팅을 구성한다.

환경에 따라 관리자 권한을 요구할 수 있다.

이 기능을 사용하면 로컬 Kubernetes에서도 LoadBalancer 타입의 Service에 접근할 수 있다.

---

### Minikube Tunnel 실행하기

먼저 별도의 터미널을 실행한다.

첫 번째 터미널에서는 Kubernetes 리소스를 조회하고, 두 번째 터미널에서는 Minikube Tunnel을 실행하는 방식이다.

두 번째 터미널에서 다음 명령어를 실행한다.

```bash
minikube tunnel
```

정상적으로 실행되면 다음과 유사한 상태 정보가 표시될 수 있다.

```text
Status:
    machine: minikube
    minikube: Running
    services: [my-release-wordpress]
    errors:
        minikube: no errors
        router: no errors
        loadbalancer emulator: no errors
```

실제 출력은 Minikube 버전과 실행 환경에 따라 달라질 수 있다.

Tunnel은 계속 실행 중인 상태를 유지해야 한다.

따라서 해당 터미널을 종료하면 네트워크 라우팅이 제거될 수 있다.

이제 첫 번째 터미널에서 Service를 다시 조회한다.

```bash
kubectl get svc -n wordpress-lab
```

다음과 같은 형태로 `EXTERNAL-IP`가 할당될 수 있다.

```text
NAME                   TYPE           CLUSTER-IP      EXTERNAL-IP
my-release-wordpress   LoadBalancer   10.96.100.10    10.96.100.10
```

실제 IP 주소는 환경에 따라 달라진다.

또한 macOS의 Docker Driver처럼 네트워크 구조가 다른 환경에서는 할당된 IP에 직접 접근하는 방식에 제약이 있을 수 있다.

이 경우 Port Forwarding을 이용하는 것이 더 간단할 수 있다.

---

### WordPress 웹사이트에 접근하기

LoadBalancer의 외부 IP가 할당되었다면 해당 IP로 접속할 수 있다.

예를 들어 다음과 같은 주소가 할당되었다고 가정하자.

```text
10.96.100.10
```

브라우저에서 다음 주소로 접근한다.

```text
http://10.96.100.10
```

WordPress가 정상적으로 실행되고 Service에 접근할 수 있다면 WordPress 웹사이트가 표시된다.

관리자 페이지는 일반적으로 다음 경로를 사용한다.

```text
http://10.96.100.10/wp-admin
```

다만 WordPress는 설치 시 설정한 URL이나 Hostname을 기준으로 Redirect를 수행할 수 있다.

따라서 실제 접속 주소와 WordPress 설정의 URL이 일치하지 않으면 다른 주소로 이동할 수 있다.

이러한 경우에는 WordPress URL 설정과 Chart의 네트워크 관련 Values를 함께 확인해야 한다.

---

### Port Forwarding으로 WordPress 접속하기

Minikube Tunnel을 사용하지 않고도 WordPress에 접근할 수 있다.

이때 사용할 수 있는 기능이 `kubectl port-forward`이다.

예를 들어 WordPress Service 이름이 `my-release-wordpress`라면 다음 명령어를 실행한다.

```bash
kubectl port-forward \
  -n wordpress-lab \
  svc/my-release-wordpress \
  8080:80
```

이 명령어는 로컬 시스템의 8080 포트를 Kubernetes Service의 80 포트에 연결한다.

```mermaid
flowchart LR
    A["Browser localhost:8080"] --> B["kubectl port-forward"]

    B --> C["WordPress Service: 80"]

    C --> D["WordPress Pod"]
```

이제 브라우저에서 다음 주소로 접근할 수 있다.

```text
http://localhost:8080
```

관리자 페이지는 다음과 같다.

```text
http://localhost:8080/wp-admin
```

Port Forwarding은 로컬에서 실행되는 프로세스이므로 명령어를 실행한 터미널을 종료하면 연결도 종료된다.

또한 WordPress의 URL 설정에 따라 Redirect가 발생할 수 있다는 점은 LoadBalancer 방식과 동일하다.

Minikube를 사용하는 로컬 환경에서는 이러한 방법이 네트워크 문제를 확인하는 데 유용하다.

---

### Helm으로 설치한 Kubernetes 리소스 전체 확인하기

지금까지 생성된 리소스를 종류별로 확인했다.

하지만 한 번에 여러 리소스를 조회할 수도 있다.

```bash
kubectl get all -n wordpress-lab
```

이 명령어는 Namespace에 존재하는 주요 Workload와 Service 등을 보여준다.

다만 이름과 달리 Kubernetes의 모든 리소스 유형을 표시하는 것은 아니다.

예를 들어 ConfigMap, Secret, PVC 등은 별도로 조회해야 한다.

따라서 다음처럼 필요한 리소스 종류를 명시하는 것이 더 정확하다.

```bash
kubectl get \
  deployments,statefulsets,pods,services,configmaps,secrets,pvc \
  -n wordpress-lab
```

이 명령어를 통해 WordPress와 MariaDB를 구성하는 주요 리소스를 확인할 수 있다.

Helm Release의 관점에서 어떤 리소스가 생성되었는지도 확인할 수 있다.

```bash
helm get manifest my-release \
  -n wordpress-lab
```

이 명령어는 Helm이 Release에 사용한 Kubernetes Manifest를 출력한다.

다만 의존 Chart에서 생성된 리소스나 Hook 리소스 등은 각각의 관리 방식에 따라 확인 결과를 해석해야 한다.

---

### Helm Release Secret과 애플리케이션 Secret의 차이

WordPress를 설치하면 여러 Secret이 생성될 수 있다.

이때 Secret을 모두 같은 목적으로 이해해서는 안 된다.

예를 들어 다음 두 Secret은 역할이 다르다.

```text
my-release-wordpress
```

```text
sh.helm.release.v1.my-release.v1
```

첫 번째 Secret은 WordPress 인증 정보 등을 저장하는 용도로 사용될 수 있다.

두 번째 Secret은 Helm Release의 정보를 저장하는 용도이다.

비교하면 다음과 같다.

| 구분 | 애플리케이션 Secret | Helm Release Secret |
|---|---|---|
| 목적 | 애플리케이션 인증 정보 관리 | Release 정보 및 이력 관리 |
| 저장 데이터 | 비밀번호, 인증 정보 등 | Chart, Values, Manifest, Revision 등 |
| 사용 주체 | Pod 및 애플리케이션 | Helm |
| 이름 규칙 | Chart 설정에 따라 결정 | `sh.helm.release.v1...` |
| 생성 시점 | Chart의 Secret Template 등에 따라 생성 | Helm Release 생성 과정 |

이 차이를 이해하면 Kubernetes Secret 목록에서 Helm이 관리하는 데이터와 애플리케이션이 사용하는 데이터를 쉽게 구분할 수 있다.

---

### Helm Release에 적용된 Values 확인하기

설치한 WordPress에 어떤 설정이 적용되었는지 확인하려면 다음 명령어를 사용한다.

```bash
helm get values my-release \
  -n wordpress-lab
```

이 명령어는 사용자가 Release에 전달한 Values를 조회한다.

기본 Values까지 포함하여 확인하려면 다음과 같이 작성한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --all
```

두 명령어의 차이를 이해해야 한다.

| 명령어 | 조회 내용 |
|---|---|
| `helm get values` | 사용자가 지정한 Values |
| `helm get values --all` | 기본값과 사용자 설정을 반영한 Values |

예를 들어 다음 설정 파일을 전달했다면,

```yaml
replicaCount: 1

service:
  type: LoadBalancer
```

해당 값들이 Release 설정에 반영된다.

Helm은 이러한 값을 저장하기 때문에 이후 Upgrade 과정에서 기존 설정을 확인할 수 있다.

---

### Helm Chart 설치를 분석하는 10가지 관점

Helm의 설치 기능을 제대로 이해하려면 명령어 실행 결과만 확인하는 것보다 각 구성 요소가 어떤 역할을 수행하는지 분석하는 것이 중요하다.

#### 1. Chart와 Release를 구분한다

Chart는 설치할 패키지이다.

Release는 실제 설치된 인스턴스이다.

하나의 Chart에서 여러 Release를 생성할 수 있다.

#### 2. Repository와 Release를 구분한다

`helm repo list`는 등록된 Chart Repository를 조회한다.

`helm list`는 설치된 Release를 조회한다.

두 명령어의 관리 대상은 서로 다르다.

#### 3. Chart Version과 App Version을 구분한다

Chart Version은 Chart 패키지의 버전이다.

App Version은 애플리케이션의 버전 메타데이터이다.

실제 컨테이너 이미지 버전은 Template과 Values를 함께 확인해야 한다.

#### 4. Chart 설치와 Pod 실행을 구분한다

Helm Install에 성공했더라도 Pod가 `Running` 상태가 아닐 수 있다.

따라서 Helm 상태뿐 아니라 Kubernetes Pod의 상태를 함께 확인해야 한다.

#### 5. Template 존재 여부와 실제 생성 여부를 구분한다

Chart에 HPA나 Ingress Template이 존재하더라도 Values 설정에 따라 실제 리소스는 생성되지 않을 수 있다.

#### 6. WordPress와 MariaDB의 책임을 구분한다

WordPress는 웹 애플리케이션이다.

MariaDB는 데이터를 저장하는 데이터베이스이다.

둘은 서로 다른 Pod와 Service, 스토리지를 사용할 수 있다.

#### 7. PVC Bound와 실제 마운트 상태를 구분한다

PVC가 Bound 상태라는 것은 PV와 바인딩되었다는 의미이다.

실제 Pod에 정상적으로 마운트되었는지는 Pod 상태와 이벤트를 확인해야 한다.

#### 8. Helm Release Secret과 애플리케이션 Secret을 구분한다

Helm Release Secret은 Helm의 설치 이력을 저장한다.

애플리케이션 Secret은 WordPress나 MariaDB의 인증 정보를 저장할 수 있다.

#### 9. LoadBalancer 생성과 외부 접근 가능 여부를 구분한다

Service가 LoadBalancer 타입이더라도 실제 외부 IP가 할당되지 않을 수 있다.

Minikube에서는 Tunnel이나 Port Forwarding을 활용할 수 있다.

#### 10. Chart 다운로드와 컨테이너 이미지 다운로드를 구분한다

Chart Repository나 OCI Registry에 접근할 수 있다고 해서 Pod에서 사용하는 이미지까지 다운로드할 수 있다는 의미는 아니다.

특히 Bitnami처럼 이미지 제공 정책이 변경된 프로젝트에서는 두 가지를 별도로 확인해야 한다.

---

### Helm Chart 설치 시 발생하는 주요 문제

#### 1. Chart를 찾을 수 없는 경우

다음과 같은 명령어를 실행했다고 가정하자.

```bash
helm install my-release bitnami/wordpress
```

그런데 Chart를 찾을 수 없다는 오류가 발생할 수 있다.

이 경우 다음 항목을 확인한다.

```bash
helm repo list
```

Repository가 등록되어 있는지 확인한다.

```bash
helm repo update
```

Repository 인덱스를 갱신한다.

```bash
helm search repo bitnami/wordpress
```

해당 Chart가 검색되는지 확인한다.

OCI Chart를 사용한다면 주소와 인증 상태를 별도로 확인해야 한다.

---

#### 2. ImagePullBackOff가 발생하는 경우

Pod가 다음과 같은 상태에 머무를 수 있다.

```text
STATUS
ImagePullBackOff
```

이 경우 Kubernetes가 컨테이너 이미지를 가져오지 못한 것이다.

먼저 Pod의 상세 정보를 조회한다.

```bash
kubectl describe pod <pod-name> \
  -n wordpress-lab
```

출력의 Events 부분을 확인한다.

이미지 다운로드 실패 원인은 다양하다.

- 이미지 Repository 주소 오류
- 이미지 태그가 존재하지 않음
- Private Registry 인증 실패
- 네트워크 또는 DNS 문제
- Registry 접근 제한
- 이미지 제공 정책 변경

특히 Bitnami WordPress Chart에서는 현재 사용 중인 이미지 Repository와 접근 권한을 확인해야 한다.

단순히 Helm을 다시 실행한다고 해결되는 문제는 아니다.

---

#### 3. PVC가 Pending 상태인 경우

다음과 같은 결과가 나타날 수 있다.

```text
NAME                   STATUS
my-release-wordpress   Pending
```

이 경우 PVC가 사용할 PV를 확보하지 못한 상태일 수 있다.

StorageClass를 확인한다.

```bash
kubectl get storageclass
```

PVC의 상세 정보를 확인한다.

```bash
kubectl describe pvc <pvc-name> \
  -n wordpress-lab
```

대표적인 원인은 다음과 같다.

- 기본 StorageClass가 없음
- 동적 Provisioner가 정상적으로 동작하지 않음
- 요청한 Storage 크기를 제공할 수 없음
- Access Mode가 지원되지 않음
- 스토리지 자원이 부족함

WordPress와 MariaDB는 데이터를 저장해야 하므로 스토리지 구성이 중요하다.

---

#### 4. Helm Release는 deployed인데 Pod가 정상적으로 실행되지 않는 경우

다음과 같은 상황을 생각해보자.

```text
Helm Status: deployed

Pod Status: CrashLoopBackOff
```

이 경우 Helm이 리소스를 생성한 이후 애플리케이션이 실행 과정에서 실패했을 수 있다.

Pod 로그를 조회한다.

```bash
kubectl logs <pod-name> \
  -n wordpress-lab
```

컨테이너가 여러 개라면 이름을 지정한다.

```bash
kubectl logs <pod-name> \
  -n wordpress-lab \
  -c <container-name>
```

Pod의 상세 정보도 확인한다.

```bash
kubectl describe pod <pod-name> \
  -n wordpress-lab
```

애플리케이션 실행 실패는 데이터베이스 연결 문제, 설정 오류, 메모리 부족 등 다양한 원인으로 발생할 수 있다.

따라서 Helm의 오류인지, Kubernetes 리소스 생성의 오류인지, 애플리케이션 자체의 오류인지 구분해야 한다.

---

#### 5. Minikube에서 External IP가 할당되지 않는 경우

다음과 같은 상황이다.

```text
EXTERNAL-IP
<pending>
```

Minikube Tunnel을 실행한다.

```bash
minikube tunnel
```

다른 터미널에서 Service를 확인한다.

```bash
kubectl get svc -n wordpress-lab
```

여전히 접근할 수 없다면 Port Forwarding을 사용할 수 있다.

```bash
kubectl port-forward \
  -n wordpress-lab \
  svc/my-release-wordpress \
  8080:80
```

이 경우 브라우저에서 다음 주소로 접근한다.

```text
http://localhost:8080
```

---

### 설치된 WordPress의 전체 구조

지금까지 생성한 리소스들의 관계를 정리해보자.

```mermaid
flowchart TD
    A["Helm Chart"] --> B["Helm Install"]

    B --> C["Release: my-release"]

    C --> D["WordPress Deployment"]
    C --> E["MariaDB StatefulSet"]

    D --> F["WordPress Pod"]
    E --> G["MariaDB Pod"]

    H["Web Browser"] --> I["LoadBalancer Service"]
    I --> F

    F --> J["MariaDB ClusterIP Service"]
    J --> G

    K["WordPress Secret"] --> F
    L["MariaDB Secret"] --> G

    M["WordPress PVC"] --> F
    N["MariaDB PVC"] --> G

    O["Helm Release Secret"] --> C
```

이 구조에서 각 구성 요소의 역할은 다음과 같다.

**Helm Chart**는 애플리케이션의 Kubernetes 리소스 정의와 설정값을 제공한다.

**Helm Release**는 Chart를 이용하여 설치한 애플리케이션의 관리 단위이다.

**WordPress Deployment**는 WordPress Pod를 관리한다.

**MariaDB StatefulSet**은 MariaDB Pod를 관리한다.

**LoadBalancer Service**는 WordPress에 접근하기 위한 네트워크 경로를 제공한다.

**ClusterIP Service**는 WordPress와 MariaDB 사이의 내부 통신에 사용된다.

**PVC**는 애플리케이션의 영속적인 데이터 저장을 지원한다.

**Secret**은 애플리케이션 인증 정보 등을 저장한다.

**Helm Release Secret**은 Release의 설치 정보와 변경 이력을 저장한다.

이러한 리소스들을 Helm Chart 하나를 통해 생성하고 관리할 수 있다는 것이 Helm의 중요한 장점이다.

---

### Helm Chart 설치 후 반드시 확인해야 할 사항

Helm Chart 설치가 완료되었다면 다음 항목들을 확인하는 것이 좋다.

| 확인 항목 | 명령어 | 확인 목적 |
|---|---|---|
| Helm Release | `helm list` | Release 생성 여부 |
| Release 상태 | `helm status` | Helm 관점의 배포 상태 |
| Pod | `kubectl get pods` | 애플리케이션 실행 상태 |
| Deployment | `kubectl get deploy` | WordPress Workload 확인 |
| StatefulSet | `kubectl get sts` | MariaDB Workload 확인 |
| Service | `kubectl get svc` | 네트워크 구성 확인 |
| ConfigMap | `kubectl get cm` | 설정 리소스 확인 |
| Secret | `kubectl get secret` | 인증 및 Release 저장 구조 확인 |
| PVC | `kubectl get pvc` | 스토리지 바인딩 상태 확인 |
| Pod Events | `kubectl describe pod` | 실행 실패 원인 확인 |
| Container Logs | `kubectl logs` | 애플리케이션 오류 확인 |
| Rendered Manifest | `helm get manifest` | 실제 설치에 사용한 Kubernetes Manifest 확인 |

특히 Helm Release의 `deployed` 상태와 Pod의 `Running` 상태는 다르므로 반드시 함께 확인해야 한다.

또한 `Running` 상태이더라도 애플리케이션이 정상적으로 요청을 처리한다는 사실까지 보장되지는 않는다.

따라서 웹사이트 접속이나 HTTP 응답 확인까지 수행하면 배포 결과를 더 정확하게 검증할 수 있다.

---

### 실무에서 Helm Chart를 안전하게 설치하는 방법

실제 운영 환경에서는 다음과 같은 절차를 사용하는 것이 적절하다.

먼저 설치할 Chart를 선택한다.

```bash
helm show chart \
  oci://registry-1.docker.io/bitnamicharts/wordpress
```

Chart의 기본 Values를 확인한다.

```bash
helm show values \
  oci://registry-1.docker.io/bitnamicharts/wordpress
```

Chart를 다운로드한다.

```bash
helm pull \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  --untar
```

Chart의 구조를 확인한다.

```bash
helm lint ./wordpress \
  -f wordpress-values.yaml
```

최종 Manifest를 확인한다.

```bash
helm template my-release ./wordpress \
  -n wordpress-lab \
  -f wordpress-values.yaml
```

실제 설치를 수행한다.

```bash
helm install my-release ./wordpress \
  -n wordpress-lab \
  -f wordpress-values.yaml
```

단, 설치 전에 컨테이너 이미지 접근 권한과 StorageClass, Kubernetes 버전 호환성 등을 확인해야 한다.

설치한 Release를 조회한다.

```bash
helm list -n wordpress-lab
```

Kubernetes 리소스를 확인한다.

```bash
kubectl get pods,svc,pvc \
  -n wordpress-lab
```

마지막으로 실제 애플리케이션의 HTTP 접근까지 검증한다.

이러한 절차를 자동화하면 개발 환경과 운영 환경에서 동일한 Chart를 일관된 방식으로 관리할 수 있다.

---

### 정리

Helm은 Kubernetes 애플리케이션을 Chart라는 패키지로 설치하고 관리하는 도구이다.

Chart에는 Kubernetes 리소스를 생성하기 위한 Template과 기본 Values 등이 포함되어 있다.

사용자는 `helm install` 명령어를 이용하여 Chart를 Kubernetes 클러스터에 설치할 수 있다.

기본적인 설치 명령어는 다음과 같다.

```bash
helm install [RELEASE_NAME] [CHART]
```

예를 들어 WordPress Chart를 설치하려면 다음과 같은 형태를 사용할 수 있다.

```bash
helm install my-release bitnami/wordpress
```

또는 OCI Registry를 통해 Chart를 직접 참조할 수도 있다.

```bash
helm install my-release \
  oci://registry-1.docker.io/bitnamicharts/wordpress
```

Chart가 설치되면 Helm은 Chart에 정의된 Template과 Values를 이용하여 Kubernetes Manifest를 생성한다.

이 Manifest는 Kubernetes API Server에 전달되고, Kubernetes는 Deployment, StatefulSet, Service, Secret, PVC 등의 리소스를 생성한다.

설치된 애플리케이션은 Helm에서 Release라는 단위로 관리한다.

Release는 이름과 Namespace, Chart Version, Revision, 상태 등의 정보를 가진다.

이러한 정보를 확인하려면 다음 명령어를 사용할 수 있다.

```bash
helm list -n wordpress-lab
```

또한 Release의 상세 상태는 다음 명령어로 확인할 수 있다.

```bash
helm status my-release -n wordpress-lab
```

하지만 Helm Release가 `deployed` 상태라고 해서 실제 애플리케이션이 정상적으로 실행되고 있다는 의미는 아니다.

따라서 Kubernetes 리소스의 상태도 함께 확인해야 한다.

```bash
kubectl get pods -n wordpress-lab
```

```bash
kubectl get svc -n wordpress-lab
```

```bash
kubectl get pvc -n wordpress-lab
```

WordPress Chart를 이용하면 WordPress와 MariaDB를 구성하는 다양한 Kubernetes 리소스의 관계도 확인할 수 있다.

WordPress는 Deployment로 관리될 수 있고, MariaDB는 StatefulSet으로 관리될 수 있다.

WordPress Service는 웹사이트에 접근하기 위한 네트워크 경로를 제공하며, MariaDB Service는 내부 데이터베이스 접근 경로를 제공한다.

PVC는 영속적인 데이터 저장을 지원하며, Secret은 애플리케이션 인증 정보와 Helm Release 정보 등을 저장하는 데 사용된다.

또한 Minikube 환경에서는 LoadBalancer 타입의 Service에 외부 IP가 바로 할당되지 않을 수 있다.

이 경우 다음 명령어를 사용할 수 있다.

```bash
minikube tunnel
```

또는 Port Forwarding을 이용해 로컬에서 접근할 수 있다.

```bash
kubectl port-forward \
  -n wordpress-lab \
  svc/my-release-wordpress \
  8080:80
```

이번에 살펴본 주요 명령어를 정리하면 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `helm repo add` | Chart Repository 등록 |
| `helm repo list` | 등록된 Repository 조회 |
| `helm repo update` | Repository 인덱스 갱신 |
| `helm search repo` | 등록된 Repository에서 Chart 검색 |
| `helm show chart` | Chart 메타데이터 조회 |
| `helm show values` | Chart 기본 Values 조회 |
| `helm pull` | Chart 다운로드 |
| `helm lint` | Chart 검사 |
| `helm template` | 최종 Kubernetes Manifest 렌더링 |
| `helm install` | Chart 설치 |
| `helm list` | Release 목록 조회 |
| `helm status` | Release 상태 확인 |
| `helm get values` | Release에 적용된 Values 조회 |
| `helm get manifest` | 설치된 Release의 Manifest 조회 |
| `helm get notes` | 설치 후 안내 메시지 확인 |
| `kubectl get pods` | Pod 상태 확인 |
| `kubectl get svc` | Service 조회 |
| `kubectl get pvc` | PVC 상태 확인 |
| `kubectl get secrets` | Secret 조회 |
| `minikube tunnel` | LoadBalancer 접근을 위한 네트워크 구성 |
| `kubectl port-forward` | 로컬 포트를 Kubernetes 리소스에 연결 |

Helm의 핵심 가치는 여러 Kubernetes 리소스를 한 번에 생성할 수 있다는 사실에만 있지 않다.

**여러 리소스를 하나의 애플리케이션 패키지로 정의하고, Release라는 관리 단위를 통해 설치 정보와 변경 이력을 일관되게 유지할 수 있다는 점이 중요하다.**

이를 통해 애플리케이션 설치뿐 아니라 이후 Upgrade, Rollback, Uninstall 등의 작업도 체계적으로 수행할 수 있다.

#### 한 줄 요약

> Helm Chart는 Kubernetes 애플리케이션에 필요한 리소스를 하나의 패키지로 정의하며, `helm install`은 Chart와 Values를 이용해 Kubernetes 리소스를 생성하고 Release를 관리한다. 설치 후에는 Helm Release 상태와 Kubernetes 리소스의 실제 실행 상태를 함께 확인해야 하며, Minikube 환경에서는 Tunnel 또는 Port Forwarding을 활용하여 애플리케이션에 접근할 수 있다.

## Helm 차트 업그레이드

### Helm Upgrade 완벽 이해: Values 변경, Release Revision 관리 및 Helm Diff 활용

Kubernetes에서 Helm을 사용하면 여러 리소스를 하나의 Chart로 구성하고 Release 단위로 관리할 수 있다.

예를 들어 WordPress를 Kubernetes에 설치한다고 가정하자.

Helm은 WordPress Chart에 정의된 Deployment, Service, ConfigMap, Secret, PersistentVolumeClaim 등의 리소스를 Kubernetes에 생성한다.

이렇게 설치된 애플리케이션은 Helm에서 Release라는 단위로 관리된다.

그런데 애플리케이션을 운영하다 보면 최초 설치한 설정을 그대로 유지하는 경우는 많지 않다.

서비스에 접속하는 사용자가 증가하면 Pod 수량을 늘려야 할 수 있다.

애플리케이션의 새로운 버전이 출시되면 컨테이너 이미지를 변경해야 한다.

운영 환경에 맞게 CPU와 Memory 설정을 변경하거나 새로운 환경 변수를 추가해야 할 수도 있다.

이처럼 이미 설치한 애플리케이션의 설정을 변경할 때 사용하는 기능이 **Helm Upgrade**이다.

Helm Upgrade는 기존 Release에 새로운 Chart 또는 Values를 적용하여 Kubernetes 리소스의 구성을 변경하는 기능이다.

```mermaid
flowchart TD
    A["Helm Release Revision 1"] --> B["Chart + Values"]

    B --> C["Deployment"]
    C --> D["replicas: 1"]

    E["새로운 Values"] --> F["helm upgrade"]

    A --> F
    F --> G["Helm Release Revision 2"]

    G --> H["Deployment"]
    H --> I["replicas: 3"]
```

예를 들어 최초 설치 시에는 WordPress Pod를 하나만 실행했다고 가정하자.

```yaml
replicaCount: 1
```

이후 다음과 같이 설정을 변경한다.

```yaml
replicaCount: 3
```

그리고 Helm Upgrade를 실행하면 Deployment의 원하는 Replica 수량이 3개로 변경될 수 있다.

이 과정에서 Helm Release의 Revision도 1에서 2로 증가한다.

이번에는 Helm Upgrade의 개념부터 Values 변경, Revision 관리, 변경 사항 비교까지 자세히 살펴보자.

---

### Helm Upgrade란?

Helm Upgrade는 이미 설치된 Release를 새로운 설정으로 업데이트하는 명령어이다.

기본적인 사용 방법은 다음과 같다.

```bash
helm upgrade [RELEASE_NAME] [CHART] [FLAGS]
```

각 요소의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm` | Helm CLI |
| `upgrade` | 기존 Release를 변경하는 명령어 |
| `RELEASE_NAME` | 변경할 Release 이름 |
| `CHART` | 적용할 Helm Chart |
| `FLAGS` | Values 및 배포 동작을 제어하는 옵션 |

예를 들어 다음 명령어가 있다고 가정하자.

```bash
helm upgrade my-release bitnami/wordpress
```

이 명령어는 `my-release`라는 Release에 `bitnami/wordpress` Chart를 적용하여 업그레이드한다는 의미이다.

Chart의 기본 설정이나 사용자가 전달한 Values에 따라 최종 Kubernetes Manifest가 생성된다.

Helm은 기존 Release의 Manifest와 새롭게 생성한 Manifest를 기준으로 Kubernetes 리소스를 변경한다.

여기서 중요한 점이 있다.

**Helm Upgrade는 반드시 애플리케이션의 버전을 변경하는 작업만 의미하지 않는다.**

동일한 Chart Version을 사용하더라도 설정값을 변경하면 Upgrade를 수행할 수 있다.

예를 들어 다음과 같은 상황도 모두 Upgrade에 해당한다.

| 변경 대상 | 기존 설정 | 변경 설정 |
|---|---|---|
| Replica 수 | 1 | 3 |
| Container Image | 1.0.0 | 1.1.0 |
| CPU Requests | 100m | 500m |
| Memory Limits | 512Mi | 1Gi |
| Service Type | ClusterIP | LoadBalancer |
| 환경 변수 | development | production |
| Chart Version | 1.0.0 | 1.1.0 |

물론 모든 Kubernetes 필드가 자유롭게 변경되는 것은 아니다.

Kubernetes에서 변경할 수 없도록 정의한 필드를 수정하려는 경우에는 Helm Upgrade도 실패할 수 있다.

따라서 Helm Upgrade는 **기존 Release에 새로운 원하는 상태를 적용하는 작업**이라고 이해하는 것이 정확하다.

Helm 공식 문서에서도 Upgrade를 기존 Release에 새로운 Chart 또는 설정을 적용하는 작업으로 설명한다.

---

### Helm Install과 Helm Upgrade의 차이

Helm Install과 Helm Upgrade는 모두 Chart를 사용하여 Kubernetes 리소스를 관리한다.

하지만 관리 대상에 차이가 있다.

Helm Install은 새로운 Release를 생성한다.

반면 Helm Upgrade는 기존 Release를 변경한다.

| 구분 | Helm Install | Helm Upgrade |
|---|---|---|
| 목적 | 새로운 애플리케이션 설치 | 기존 애플리케이션 변경 |
| 대상 Release | 새롭게 생성 | 기존 Release |
| 대표 명령어 | `helm install` | `helm upgrade` |
| 최초 Revision | 1 | 기존 Revision에서 증가 |
| Values 적용 | Chart 기본값 및 사용자 설정 | Chart 및 Values 변경 적용 |
| Kubernetes 리소스 | 새로운 리소스 생성 | 필요한 리소스 생성·수정·삭제 |
| 변경 이력 | 최초 설치 이력 | 새로운 Revision 기록 |

예를 들어 다음과 같이 WordPress를 처음 설치했다고 가정하자.

```bash
helm install my-release bitnami/wordpress \
  --namespace wordpress-lab
```

설치가 완료되면 다음과 같은 Release가 생성된다.

```text
Release Name: my-release
Revision: 1
Status: deployed
```

이후 설정값을 변경하여 Upgrade를 수행한다.

```bash
helm upgrade my-release bitnami/wordpress \
  --namespace wordpress-lab \
  --set replicaCount=3
```

정상적으로 업그레이드되면 새로운 Revision이 기록된다.

```text
Release Name: my-release
Revision: 2
Status: deployed
```

이처럼 Helm은 동일한 Release를 유지하면서 변경 이력을 관리한다.

---

### Helm Release와 Revision의 관계

Helm에서 Revision은 Release의 변경 이력을 나타내는 번호이다.

처음 설치한 Release는 일반적으로 Revision 1부터 시작한다.

이후 Upgrade를 수행하면 Revision이 증가한다.

```mermaid
flowchart TD
    A["helm install"] --> B["Revision 1"]

    B --> C["helm upgrade"]
    C --> D["Revision 2"]

    D --> E["helm upgrade"]
    E --> F["Revision 3"]

    F --> G["helm rollback"]
    G --> H["Revision 4"]
```

여기서 중요한 점은 **Rollback을 실행하더라도 Revision 번호가 감소하지 않는다는 것**이다.

예를 들어 Revision 3에서 Revision 1의 설정으로 되돌리더라도 새로운 Revision 4가 생성된다.

이유는 Rollback 자체도 Release의 변경 작업이기 때문이다.

Release의 변경 이력이 다음과 같다고 가정하자.

| Revision | 작업 | Replica | 상태 |
|---|---|---:|---|
| 1 | 최초 설치 | 1 | superseded |
| 2 | 첫 번째 Upgrade | 3 | superseded |
| 3 | 두 번째 Upgrade | 5 | superseded |
| 4 | Revision 1로 Rollback | 1 | deployed |

Revision 4의 설정은 Revision 1을 기반으로 하지만, Revision 4는 새로운 변경 이력으로 관리된다.

따라서 Revision과 Chart Version, App Version은 서로 구분해야 한다.

#### Chart Version, App Version, Revision

| 항목 | 의미 | 예시 |
|---|---|---|
| Chart Version | Chart 패키지의 버전 | 1.2.0 |
| App Version | 애플리케이션 버전 메타데이터 | 2.0.0 |
| Revision | Release의 변경 이력 번호 | 3 |

동일한 Chart Version으로 Upgrade하더라도 Revision은 증가할 수 있다.

---

### 현재 설치된 Helm Release 확인하기

이제 WordPress를 설치한 상태에서 Upgrade를 진행한다고 가정하자.

Release 이름은 `my-release`, Namespace는 `wordpress-lab`이다.

먼저 Helm Release 목록을 확인한다.

```bash
helm list -n wordpress-lab
```

출력 예시:

```text
NAME         NAMESPACE      REVISION   STATUS     CHART
my-release   wordpress-lab  1          deployed   wordpress-<version>
```

각 필드의 의미는 다음과 같다.

| 필드 | 설명 |
|---|---|
| NAME | Release 이름 |
| NAMESPACE | Release가 속한 Namespace |
| REVISION | 현재 변경 이력 번호 |
| STATUS | Helm에서 관리하는 배포 상태 |
| CHART | 설치에 사용된 Chart 및 버전 |

여기서는 현재 Revision이 1이다.

즉 최초 설치 이후 Upgrade가 수행되지 않은 상태라고 가정할 수 있다.

현재 Release의 상세 정보도 확인할 수 있다.

```bash
helm status my-release \
  -n wordpress-lab
```

Release의 변경 이력을 조회하려면 다음 명령어를 사용한다.

```bash
helm history my-release \
  -n wordpress-lab
```

최초 설치만 수행한 상태라면 다음과 같은 결과가 나타날 수 있다.

```text
REVISION   STATUS     CHART
1          deployed   wordpress-<version>
```

이제 WordPress의 Replica 수량을 변경해보자.

---

### WordPress의 Replica 수 확인하기

WordPress Chart에서는 일반적으로 `replicaCount`라는 Values를 사용하여 WordPress Deployment의 Replica 수량을 설정한다.

기본값은 1이다.

```yaml
replicaCount: 1
```

이 값은 WordPress Deployment Template에서 사용된다.

개념적으로 다음과 같은 구조이다.

```yaml
apiVersion: apps/v1
kind: Deployment

metadata:
  name: my-release-wordpress

spec:
  replicas: 1
```

실제 Helm Template에서는 다음과 같은 표현식을 사용할 수 있다.

```yaml
spec:
  replicas: {{ .Values.replicaCount }}
```

Helm은 Template Rendering 과정에서 `.Values.replicaCount`를 실제 값으로 변경한다.

따라서 `replicaCount`가 1이라면 다음과 같은 Manifest가 생성된다.

```yaml
spec:
  replicas: 1
```

3으로 변경하면 다음과 같이 렌더링된다.

```yaml
spec:
  replicas: 3
```

이렇게 생성된 새로운 Manifest를 Kubernetes API Server에 전달하는 것이 Helm Upgrade의 주요 동작이다.

#### 현재 Deployment 확인

다음 명령어를 실행한다.

```bash
kubectl get deployments -n wordpress-lab
```

출력 예시:

```text
NAME                   READY   UP-TO-DATE   AVAILABLE
my-release-wordpress   1/1     1            1
```

WordPress Pod도 확인한다.

```bash
kubectl get pods -n wordpress-lab
```

출력 예시:

```text
NAME                                    READY   STATUS
my-release-wordpress-xxxxxxxxxx-xxxxx  1/1     Running
my-release-mariadb-0                    1/1     Running
```

여기서 WordPress Pod는 1개이다.

MariaDB Pod는 별도로 존재한다.

따라서 `replicaCount`를 변경하더라도 일반적으로 WordPress Deployment의 Replica 수량이 변경되는 것이지 MariaDB의 Replica 수량까지 함께 증가하는 것은 아니다.

---

### Helm Upgrade에서 Values를 변경하는 방법

Helm Upgrade에서는 새로운 설정값을 여러 방법으로 전달할 수 있다.

대표적으로 두 가지 방법이 있다.

첫 번째는 Values 파일을 사용하는 방법이다.

두 번째는 CLI의 `--set` 옵션을 사용하는 방법이다.

| 방법 | 명령어 | 특징 |
|---|---|---|
| Values 파일 | `-f values.yaml` | 여러 설정을 파일로 관리 |
| CLI 직접 설정 | `--set replicaCount=3` | 특정 값만 빠르게 변경 |
| 문자열 직접 설정 | `--set-string key=value` | 값을 문자열로 전달 |
| 여러 Values 파일 | `-f a.yaml -f b.yaml` | 환경별 설정 조합 |
| 기존 Values 재사용 | `--reuse-values` | 이전 Release의 사용자 설정 유지 |

설정이 많지 않은 경우에는 `--set`을 사용하는 것이 편리하다.

반면 운영 환경에서는 Values 파일을 사용하여 설정 변경 이력을 Git으로 관리하는 방식이 더 적합할 수 있다.

각 방법을 살펴보자.

---

### Values 파일을 이용한 Helm Upgrade

먼저 새로운 Values 파일을 작성한다.

파일 이름은 `my-values.yaml`로 지정하자.

**my-values.yaml**

```yaml
replicaCount: 3
```

이 파일에는 변경할 설정만 포함되어 있다.

기존에는 Replica 수량이 1이었다.

```yaml
replicaCount: 1
```

이제 새로운 Values에서는 Replica 수량을 3으로 지정했다.

```yaml
replicaCount: 3
```

다음 명령어로 업그레이드한다.

```bash
helm upgrade my-release bitnami/wordpress \
  --namespace wordpress-lab \
  --values my-values.yaml
```

여기서 `--values`는 `-f`로 줄여 사용할 수 있다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

각 옵션의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm upgrade` | 기존 Release 업그레이드 |
| `my-release` | 변경할 Release 이름 |
| `bitnami/wordpress` | 적용할 Chart |
| `-n wordpress-lab` | Release Namespace |
| `-f my-values.yaml` | 새로운 Values 파일 |

위 명령어는 전통적인 HTTP Chart Repository를 사용하는 형식이다.

OCI Registry를 사용하는 경우에는 다음과 같이 작성할 수 있다.

```bash
helm upgrade my-release \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

단, 기존 Release와 동일한 Chart Version을 사용하려면 `--version`을 명시해야 한다.

```bash
helm upgrade my-release \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  -n wordpress-lab \
  -f my-values.yaml \
  --version <chart-version>
```

여기서 `<chart-version>`은 현재 Release에서 사용 중인 Chart Version으로 대체한다.

Chart Version을 고정하지 않으면 새로운 Chart Version이 선택되어 Replica 외의 설정까지 변경될 수 있다.

따라서 **Replica 변경만 검증하려는 경우에는 기존 Chart Version을 유지하는 것이 중요하다.**

---

### --set 옵션을 이용한 Helm Upgrade

Values 파일을 작성하지 않고 CLI에서 직접 값을 지정할 수도 있다.

다음 명령어를 실행한다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  --set replicaCount=3
```

이 명령어는 `replicaCount`를 3으로 설정한다.

다른 설정도 함께 변경할 수 있다.

예를 들어 다음과 같이 작성할 수 있다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  --set replicaCount=3 \
  --set service.type=ClusterIP
```

이 경우 두 가지 설정이 적용된다.

```yaml
replicaCount: 3

service:
  type: ClusterIP
```

중첩된 Mapping에 접근할 때는 점(`.`)을 사용한다.

이는 yq에서 Mapping의 하위 Key에 접근하는 방식과 유사하다.

#### 같은 Key를 여러 번 지정하면?

다음 명령어를 살펴보자.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  --set replicaCount=2 \
  --set replicaCount=3
```

동일한 Key를 여러 번 지정했다.

이 경우 나중에 지정한 값이 우선 적용된다.

따라서 최종 설정은 다음과 같다.

```yaml
replicaCount: 3
```

이러한 규칙은 Values 파일을 여러 개 지정할 때도 적용된다.

---

### 여러 Values 파일을 사용하는 방법

운영 환경에서는 하나의 Values 파일에 모든 설정을 작성하기보다 역할별로 분리하기도 한다.

예를 들어 다음과 같은 구조를 사용할 수 있다.

```text
helm-values/
├── values-common.yaml
├── values-development.yaml
└── values-production.yaml
```

공통 설정은 `values-common.yaml`에 작성한다.

**values-common.yaml**

```yaml
service:
  type: ClusterIP

replicaCount: 1
```

운영 환경 설정은 `values-production.yaml`에 작성한다.

**values-production.yaml**

```yaml
replicaCount: 3
```

다음과 같이 두 파일을 함께 적용할 수 있다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f values-common.yaml \
  -f values-production.yaml
```

이 경우 나중에 지정한 `values-production.yaml`의 값이 우선 적용된다.

최종적으로 다음 설정이 사용된다.

```yaml
service:
  type: ClusterIP

replicaCount: 3
```

두 파일에 서로 다른 Key가 존재하면 설정을 병합할 수 있다.

동일한 Key가 있다면 우선순위가 높은 값이 적용된다.

이 방식은 개발·스테이징·운영 환경의 설정을 구분할 때 유용하다.

---

### Helm Upgrade에서 Values 병합 시 주의할 점

Helm Upgrade에서는 기존 Release의 Values를 어떻게 처리할지 결정하는 것이 중요하다.

예를 들어 기존 Release가 다음과 같은 사용자 설정을 가지고 있다고 가정하자.

```yaml
replicaCount: 1

service:
  type: LoadBalancer

wordpressBlogName: Production Blog
```

이후 다음 파일만 전달하여 업그레이드한다고 가정하자.

```yaml
replicaCount: 3
```

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

이 경우 기존에 사용자가 지정한 모든 설정이 무조건 유지된다고 생각하면 안 된다.

Helm은 Upgrade 시 사용자가 새로운 Values를 전달하는지, 기존 Values를 재사용하도록 지정했는지에 따라 설정을 처리한다.

대표적인 옵션은 다음과 같다.

| 옵션 | 동작 |
|---|---|
| `--reset-values` | Chart 기본값을 기준으로 새 설정 적용 |
| `--reuse-values` | 이전 Release의 Values를 재사용하면서 새 설정 병합 |
| `--reset-then-reuse-values` | Chart 기본값에 이전 Release의 Values와 새 설정을 순서대로 반영 |

Helm은 명시적으로 Values를 제공한 경우와 제공하지 않은 경우에 기본 병합 동작이 달라질 수 있다.

따라서 어떤 설정이 유지되는지 명확하게 관리하려면 관련 옵션을 사용하는 것이 좋다.

#### 기존 Values를 유지하면서 일부만 변경하기

기존 사용자 설정을 유지하면서 `replicaCount`만 변경하려면 다음과 같이 작성할 수 있다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  --reuse-values \
  --set replicaCount=3
```

이 명령어는 기존 Release의 Values를 재사용하면서 Replica 수량을 변경한다.

하지만 운영 환경에서는 장기적으로 Values 전체를 Git에서 관리하고, 변경할 때마다 완전한 환경 설정을 전달하는 방식도 고려할 만하다.

그렇게 하면 현재 운영 상태를 Helm Release에만 의존하지 않고 Git에 저장된 설정으로 재현할 수 있다.

---

### Helm Upgrade 실행 전 변경 사항 확인하기

실제 운영 환경에서는 변경 사항을 적용하기 전에 최종 Manifest가 어떻게 달라지는지 확인하는 과정이 중요하다.

특히 WordPress처럼 여러 Kubernetes 리소스를 생성하는 Chart에서는 하나의 Values 변경이 예상보다 많은 리소스에 영향을 줄 수 있다.

먼저 Chart Template을 렌더링해보자.

```bash
helm template my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

이 명령어는 Chart를 렌더링하여 Kubernetes Manifest를 출력한다.

실제 Kubernetes 리소스를 변경하지는 않는다.

렌더링 결과에서 WordPress Deployment의 Replica 수량을 확인할 수 있다.

예를 들어 다음과 같은 YAML이 생성될 수 있다.

```yaml
apiVersion: apps/v1
kind: Deployment

metadata:
  name: my-release-wordpress

spec:
  replicas: 3
```

Helm의 Dry Run 기능도 사용할 수 있다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml \
  --dry-run=client
```

`--dry-run=client`는 실제 리소스를 변경하지 않고 Upgrade 결과를 확인하기 위한 옵션이다.

단, 클러스터에 저장된 이전 Release 정보나 Chart의 구성에 따라 일부 Kubernetes 접근이 필요할 수 있다.

또한 Dry Run으로 생성된 Manifest가 유효하다고 해서 실제 Pod가 정상적으로 실행된다는 사실까지 보장되지는 않는다.

예를 들어 다음 문제들은 실제 배포 이후에 발견될 수 있다.

- 컨테이너 이미지 다운로드 실패
- PVC 마운트 실패
- 리소스 부족
- 애플리케이션 시작 오류
- Readiness Probe 실패

따라서 Template 검사와 실제 실행 상태 검증은 별도로 수행해야 한다.

---

### Helm Upgrade 실행 결과 확인하기

Upgrade가 정상적으로 수행되었다고 가정하자.

다음 명령어를 사용한다.

```bash
helm list -n wordpress-lab
```

출력 예시:

```text
NAME         NAMESPACE      REVISION   STATUS     CHART
my-release   wordpress-lab  2          deployed   wordpress-<version>
```

이전에는 Revision이 1이었다.

```text
REVISION: 1
```

이제 Revision이 2로 변경되었다.

```text
REVISION: 2
```

이 의미는 Helm이 새로운 Release 변경 이력을 생성했다는 것이다.

하지만 여기서도 중요한 차이가 있다.

**Release Revision이 증가했다는 사실만으로 애플리케이션의 모든 Pod가 정상적으로 실행되고 있다고 판단할 수는 없다.**

따라서 Kubernetes 리소스의 상태를 함께 확인해야 한다.

---

### Kubernetes Deployment의 Replica 수 확인하기

먼저 Deployment를 조회한다.

```bash
kubectl get deployments -n wordpress-lab
```

출력 예시:

```text
NAME                   READY   UP-TO-DATE   AVAILABLE
my-release-wordpress   3/3     3            3
```

여기서 `READY`가 `3/3`이라면 세 개의 Replica가 Ready 상태라는 의미이다.

하지만 이는 모든 Pod가 정상적으로 준비되었을 때의 결과이다.

Replica 변경 직후에는 다음과 같이 표시될 수 있다.

```text
NAME                   READY   UP-TO-DATE   AVAILABLE
my-release-wordpress   1/3     3            1
```

Kubernetes는 원하는 Replica 수량을 3개로 변경했지만 아직 모든 Pod가 Ready 상태는 아닌 것이다.

이는 Deployment Controller가 새로운 Pod를 생성하고 준비 상태를 확인하는 과정에서 발생할 수 있다.

Pod 상태도 확인한다.

```bash
kubectl get pods -n wordpress-lab
```

출력 예시:

```text
NAME                                    READY   STATUS
my-release-wordpress-xxxxxxxxxx-aaaaa  1/1     Running
my-release-wordpress-xxxxxxxxxx-bbbbb  1/1     Running
my-release-wordpress-xxxxxxxxxx-ccccc  1/1     Running
my-release-mariadb-0                    1/1     Running
```

여기서 WordPress Pod는 3개이다.

MariaDB Pod는 1개이다.

이것이 정상적으로 확장된 상태의 예시이다.

---

### WordPress Replica를 3개로 늘릴 때 주의할 점

여기서는 반드시 고려해야 할 사항이 있다.

**Bitnami WordPress Chart에서 `replicaCount`를 3으로 설정한다고 해서 모든 Kubernetes 환경에서 WordPress Pod 3개가 정상적으로 실행되는 것은 아니다.**

가장 중요한 이유 중 하나는 스토리지이다.

WordPress는 업로드 파일, 플러그인, 테마 등의 데이터를 파일 시스템에 저장할 수 있다.

따라서 여러 WordPress Pod를 운영할 때는 Pod 사이에서 필요한 파일을 공유할 수 있어야 한다.

Bitnami WordPress Chart의 기본 영속성 설정에서는 일반적으로 `ReadWriteOnce`를 사용한다.

```yaml
persistence:
  enabled: true

  accessModes:
    - ReadWriteOnce
```

하지만 Bitnami WordPress Chart는 Replica를 2개 이상 사용하는 경우 `ReadWriteMany`를 지원하는 PVC가 필요하다고 명시한다.

#### ReadWriteOnce와 ReadWriteMany

| Access Mode | 의미 |
|---|---|
| ReadWriteOnce | 하나의 Node에서 읽기·쓰기 형태로 마운트 |
| ReadOnlyMany | 여러 Node에서 읽기 전용 마운트 |
| ReadWriteMany | 여러 Node에서 읽기·쓰기 형태로 마운트 |
| ReadWriteOncePod | 하나의 Pod에서 읽기·쓰기 형태로 사용 |

여기서 `ReadWriteOnce`는 반드시 Pod 하나만 마운트할 수 있다는 의미는 아니다.

동일한 Node에 존재하는 여러 Pod가 해당 볼륨을 사용할 수 있는 경우도 있다.

하지만 여러 Node에 분산된 WordPress Pod가 동일한 파일을 안정적으로 공유하려면 적절한 공유 스토리지 구성이 필요하다.

따라서 단순히 Replica 수량만 증가시키는 방식은 운영 환경에서 문제가 될 수 있다.

예를 들어 다음과 같은 구성이 필요할 수 있다.

```yaml
replicaCount: 3

persistence:
  enabled: true

  accessModes:
    - ReadWriteMany
```

다만 위 설정을 적용하려면 실제 StorageClass와 스토리지 시스템이 `ReadWriteMany`를 지원해야 한다.

또한 기존 PVC의 Access Mode를 단순히 변경할 수 없는 환경도 있다.

따라서 기존 PVC를 유지하면서 Replica 수량을 늘리는 작업에는 별도의 스토리지 이전이나 재구성이 필요할 수 있다.

WordPress에서 여러 Replica를 운영하려면 스토리지뿐 아니라 세션, 캐시, 파일 동기화, 데이터베이스 부하도 함께 고려해야 한다.

이러한 이유로 **Replica 1에서 3으로 변경하는 작업은 Helm Upgrade의 동작을 이해하기 위한 예제로 활용하되, 실제 운영에서는 WordPress의 다중 Pod 구성을 별도로 검증해야 한다.**

---

### Helm Upgrade와 Kubernetes Controller의 관계

Helm Upgrade가 실제 Pod를 직접 3개 생성하는 것은 아니다.

Helm은 Deployment의 원하는 상태를 변경한다.

예를 들어 기존 Deployment는 다음과 같았다.

```yaml
spec:
  replicas: 1
```

Upgrade 이후에는 다음과 같이 변경된다.

```yaml
spec:
  replicas: 3
```

Kubernetes Deployment Controller는 이 변경된 상태를 확인한다.

그리고 필요한 Replica 수량을 맞추기 위해 ReplicaSet을 통해 Pod를 생성한다.

```mermaid
flowchart TD
    A["Helm Upgrade"] --> B["Deployment Manifest 변경"]

    B --> C["spec.replicas: 3"]

    C --> D["Kubernetes API Server"]

    D --> E["Deployment Controller"]

    E --> F["ReplicaSet"]

    F --> G["Pod 1"]
    F --> H["Pod 2"]
    F --> I["Pod 3"]
```

즉 각 구성 요소의 책임은 다음과 같다.

| 구성 요소 | 역할 |
|---|---|
| Helm | Chart와 Values를 기반으로 Manifest 생성 및 변경 |
| Kubernetes API Server | 리소스 변경 요청 처리 |
| Deployment Controller | Deployment의 원하는 상태 관리 |
| ReplicaSet | 원하는 Pod 수량 유지 |
| Scheduler | Pod를 실행할 Node 선택 |
| Kubelet | Node에서 컨테이너 실행 및 상태 관리 |

이렇게 보면 Helm Upgrade와 Kubernetes의 동작을 명확하게 구분할 수 있다.

---

### Helm Release의 변경 이력 확인하기

Upgrade 이후에는 Release의 변경 이력을 확인할 수 있다.

다음 명령어를 실행한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS       CHART
1          superseded   wordpress-<version>
2          deployed     wordpress-<version>
```

Revision 1은 이전에 사용하던 상태이다.

Revision 2는 현재 배포된 상태이다.

여기서 `superseded`는 새로운 Revision에 의해 이전 Revision이 대체되었다는 의미이다.

`deployed`는 현재 배포된 Release Revision이라는 의미이다.

이러한 이력을 통해 어떤 Revision이 현재 사용되고 있는지 확인할 수 있다.

또한 각 Revision에서 사용한 설정도 조회할 수 있다.

---

### Helm Release 정보는 어디에 저장될까?

Helm 3 이후에는 기본적으로 Kubernetes Secret을 사용하여 Release 정보를 저장한다.

Secret에는 Release의 Chart, Values, Manifest, Revision 등의 정보가 포함된다.

예를 들어 최초 설치한 Release의 Revision이 1이라면 다음과 같은 Secret이 생성될 수 있다.

```text
sh.helm.release.v1.my-release.v1
```

Upgrade를 수행하여 Revision이 2가 되면 다음과 같은 Secret이 추가로 생성될 수 있다.

```text
sh.helm.release.v1.my-release.v2
```

즉 다음과 같은 구조가 된다.

```text
wordpress-lab Namespace
│
├── sh.helm.release.v1.my-release.v1
│   └── Revision 1 정보
│
└── sh.helm.release.v1.my-release.v2
    └── Revision 2 정보
```

이를 그림으로 표현하면 다음과 같다.

```mermaid
flowchart TD
    A["Helm Release: my-release"] --> B["Revision 1"]
    A --> C["Revision 2"]

    B --> D["Kubernetes Secret v1"]
    C --> E["Kubernetes Secret v2"]

    D --> F["Chart / Values / Manifest"]
    E --> G["Chart / Values / Manifest"]
```

이렇게 Revision별 정보를 저장하기 때문에 Helm은 과거의 배포 구성을 조회하거나 이전 상태로 되돌릴 수 있다.

다만 Release 이력의 보존 개수는 Helm 설정과 작업 옵션에 따라 제한될 수 있다.

따라서 모든 Revision이 영구적으로 보존된다고 가정해서는 안 된다.

---

### Kubernetes Secret에서 Release Revision 확인하기

실제로 Helm Release Secret을 조회해보자.

다음 명령어를 실행한다.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm
```

출력 예시:

```text
NAME                                TYPE                 DATA
sh.helm.release.v1.my-release.v1    helm.sh/release.v1   1
sh.helm.release.v1.my-release.v2    helm.sh/release.v1   1
```

이 결과에서 두 개의 Revision이 저장되어 있음을 확인할 수 있다.

특정 Release의 Secret만 조회하고 싶다면 다음과 같이 작성한다.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm,name=my-release
```

Secret의 Label을 확인할 수도 있다.

```bash
kubectl get secret \
  sh.helm.release.v1.my-release.v2 \
  -n wordpress-lab \
  -o yaml
```

주요 메타데이터는 다음과 같은 형태를 가질 수 있다.

```yaml
metadata:
  name: sh.helm.release.v1.my-release.v2

  labels:
    name: my-release
    owner: helm
    status: deployed
    version: "2"

type: helm.sh/release.v1
```

여기서 `version: "2"`는 Release Revision을 나타낸다.

Chart Version이나 WordPress 애플리케이션 버전을 의미하지 않는다.

---

### helm get 명령어란?

Helm은 이미 설치된 Release의 정보를 조회하기 위해 `helm get` 명령어를 제공한다.

대표적으로 다음과 같은 하위 명령어가 있다.

| 명령어 | 역할 |
|---|---|
| `helm get values` | Release에 적용된 Values 조회 |
| `helm get manifest` | Release에 사용된 Manifest 조회 |
| `helm get notes` | 설치 후 안내 메시지 조회 |
| `helm get hooks` | Release Hook 정보 조회 |
| `helm get metadata` | Release 메타데이터 조회 |
| `helm get all` | Release 관련 주요 정보 조회 |

Upgrade를 분석할 때 특히 중요한 명령어는 다음 두 가지이다.

```bash
helm get values
```

```bash
helm get manifest
```

첫 번째 명령어는 설정값을 조회한다.

두 번째 명령어는 실제 Kubernetes Manifest를 조회한다.

이 두 가지를 함께 사용하면 **어떤 설정값을 변경했으며, 그 결과 어떤 Kubernetes 리소스가 달라졌는지** 확인할 수 있다.

---

### helm get values로 현재 설정 확인하기

먼저 현재 Release의 사용자 설정값을 조회해보자.

```bash
helm get values my-release \
  -n wordpress-lab \
  -o yaml
```

예를 들어 Replica 수량만 변경했다면 다음과 같은 결과가 나타날 수 있다.

```yaml
replicaCount: 3
```

이 결과는 사용자가 지정한 Values를 보여준다.

여기서 주의해야 할 점은 `helm get values`가 기본적으로 Chart의 모든 기본값을 보여주는 명령어는 아니라는 것이다.

Chart의 기본값까지 포함하여 확인하려면 `--all` 옵션을 사용한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --all \
  -o yaml
```

이 명령어는 기본값과 사용자 설정을 반영한 Values를 조회한다.

따라서 훨씬 많은 설정값이 출력될 수 있다.

두 명령어를 비교하면 다음과 같다.

| 명령어 | 조회 대상 |
|---|---|
| `helm get values` | 사용자가 전달한 Values |
| `helm get values --all` | 최종적으로 계산된 Values |

Helm 4에서도 `--revision`, `--all` 등의 옵션을 지원한다.

---

### 특정 Revision의 Values 조회하기

Helm은 현재 Revision뿐 아니라 이전 Revision의 Values도 조회할 수 있다.

이때 사용하는 옵션이 `--revision`이다.

먼저 Revision 1의 값을 조회해보자.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 1 \
  -o yaml
```

최초 설치 시 별도의 Values를 전달하지 않았다면 사용자 지정 값이 없다는 결과가 출력될 수 있다.

출력 형태는 Helm 버전에 따라 달라질 수 있다.

반면 최초 설치 시 별도의 Values 파일을 전달했다면 해당 설정값이 출력된다.

이제 Revision 2를 조회한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 2 \
  -o yaml
```

출력 예시:

```yaml
replicaCount: 3
```

이렇게 하면 특정 Revision에 어떤 사용자 설정값이 적용되었는지 확인할 수 있다.

다만 Revision 간에 실제로 변경된 Kubernetes 리소스를 확인하려면 Values만 비교하는 것으로는 부족할 수 있다.

Chart Version이나 Template이 변경되었을 가능성도 있기 때문이다.

따라서 최종 Manifest도 함께 비교하는 것이 좋다.

---

### helm get manifest로 실제 리소스 설정 확인하기

`helm get manifest`는 해당 Release의 렌더링된 Kubernetes Manifest를 조회한다.

다음 명령어를 실행한다.

```bash
helm get manifest my-release \
  -n wordpress-lab
```

이 명령어는 Release에 포함된 Kubernetes 리소스의 Manifest를 출력한다.

WordPress Chart라면 Deployment, Service, Secret 등 여러 리소스가 포함될 수 있다.

특정 Revision의 Manifest도 조회할 수 있다.

Revision 1:

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 1
```

Revision 2:

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 2
```

여기서 WordPress Deployment의 Replica 수량을 비교해보면 다음과 같은 차이를 확인할 수 있다.

Revision 1:

```yaml
spec:
  replicas: 1
```

Revision 2:

```yaml
spec:
  replicas: 3
```

즉 사용자 Values의 변경이 실제 Kubernetes Manifest에 어떻게 반영되었는지 확인할 수 있다.

Helm은 `helm get manifest` 명령어에서도 `--revision` 옵션을 지원한다.

---

### Revision별 Manifest를 직접 비교하기

Helm Diff 플러그인을 설치하지 않아도 기본 명령어를 조합하여 Revision을 비교할 수 있다.

먼저 Revision 1의 Manifest를 파일로 저장한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 1 \
  > revision-1.yaml
```

다음으로 Revision 2의 Manifest를 저장한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 2 \
  > revision-2.yaml
```

이제 두 파일을 비교한다.

```bash
diff -u revision-1.yaml revision-2.yaml
```

출력 예시는 다음과 같다.

```diff
 spec:
-  replicas: 1
+  replicas: 3
```

여기서 `-`는 이전 Manifest에 존재하던 값을 의미한다.

`+`는 새로운 Manifest에 적용된 값을 의미한다.

따라서 Replica 수량이 1에서 3으로 변경되었음을 확인할 수 있다.

이 방법은 별도의 Helm 플러그인이 없어도 사용할 수 있다는 장점이 있다.

하지만 복잡한 Chart에서는 YAML의 순서나 포맷 차이까지 함께 나타날 수 있다.

이러한 문제를 줄이고 Helm Release의 변경 사항을 더 편리하게 확인하기 위해 사용할 수 있는 도구가 Helm Diff 플러그인이다.

---

### Helm Diff란?

Helm Diff는 Helm Release의 변경 사항을 비교할 수 있는 플러그인이다.

Helm 자체의 기본 설치 명령어와는 별도로 제공된다.

대표적으로 다음 두 가지 기능을 사용할 수 있다.

첫 번째는 Upgrade를 실행하기 전에 변경될 Manifest를 미리 확인하는 것이다.

두 번째는 이미 저장된 두 Revision의 Manifest를 비교하는 것이다.

대표적인 명령어는 다음과 같다.

```bash
helm diff upgrade
```

```bash
helm diff revision
```

두 명령어의 목적은 서로 다르다.

| 명령어 | 목적 |
|---|---|
| `helm diff upgrade` | 현재 Release와 새롭게 적용할 Chart·Values 비교 |
| `helm diff revision` | 이미 저장된 두 Revision 비교 |

따라서 다음처럼 구분할 수 있다.

**Upgrade 전에는 `helm diff upgrade`를 사용한다.**

**Upgrade 후에는 `helm diff revision`을 사용한다.**

Helm Diff는 현재 Release의 Manifest와 새롭게 렌더링할 Manifest를 비교하거나, 저장된 두 Revision을 비교하는 기능을 제공한다.

---

### Helm Diff 플러그인 설치하기

Helm Diff는 별도로 설치해야 한다.

먼저 현재 설치된 플러그인을 확인한다.

```bash
helm plugin list
```

Helm Diff가 이미 설치되어 있다면 `diff`라는 플러그인을 확인할 수 있다.

#### Helm 3에서 설치하기

최신 Helm Diff 플러그인은 Helm 3.18 이상의 버전을 요구한다.

호환되는 Helm 3 환경에서는 다음 명령어로 설치할 수 있다.

```bash
helm plugin install https://github.com/databus23/helm-diff
```

설치 후 확인한다.

```bash
helm plugin list
```

또는 다음 명령어를 실행한다.

```bash
helm diff version
```

Helm Diff의 버전 정보가 출력된다면 설치가 완료된 것이다.

#### Helm 4에서 설치하기

Helm 4에서는 플러그인 검증 체계가 변경되었다.

따라서 Helm 3에서 사용하던 Git Repository 기반 설치 명령어를 그대로 사용하면 검증 과정에서 문제가 발생할 수 있다.

Helm Diff 프로젝트는 Helm 4에서 서명된 플러그인 패키지를 설치하는 방법을 제공한다.

먼저 GPG 공개키를 다운로드한다.

```bash
curl -fsSLo helm-diff-public-key.asc \
  https://github.com/databus23.gpg
```

공개키를 가져온다.

```bash
gpg --import helm-diff-public-key.asc
```

공개키의 Fingerprint를 확인한다.

```bash
gpg --fingerprint EA17A2A206AFF8CD
```

공식적으로 게시된 Fingerprint와 일치하는지 확인한다.

```text
C564 5EF4 7482 257A 1F80
6D2B EA17 A2A2 06AF F8CD
```

다음으로 운영체제와 아키텍처를 확인한다.

```bash
OS_NAME=$(uname -s | tr '[:upper:]' '[:lower:]' | sed 's/darwin/macos/')
ARCH=$(uname -m | sed -e 's/x86_64/amd64/' -e 's/aarch64/arm64/')
```

Apple Silicon Mac이라면 일반적으로 다음과 같은 값이 설정된다.

```text
OS_NAME=macos
ARCH=arm64
```

이제 공식 릴리스 패키지를 설치한다.

```bash
helm plugin install \
  "https://github.com/databus23/helm-diff/releases/latest/download/helm-diff-${OS_NAME}-${ARCH}.tgz"
```

Helm 4는 플러그인의 출처와 무결성을 확인하기 위한 검증 체계를 사용한다.

따라서 플러그인 배포자의 공개키를 확인한 후 서명된 릴리스 패키지를 설치하는 것이 적절하다.

위 과정은 Helm Diff 프로젝트의 Helm 4 설치 지침을 기준으로 한다.

설치가 완료되었다면 다음 명령어를 실행한다.

```bash
helm diff version
```

그리고 사용 가능한 명령어를 확인한다.

```bash
helm diff --help
```

---

### Helm Diff로 Upgrade 전에 변경 사항 확인하기

Helm Diff가 설치되었다면 Upgrade를 수행하기 전에 변경 사항을 확인할 수 있다.

기존 Release는 다음과 같은 설정을 사용한다고 가정하자.

```yaml
replicaCount: 1
```

새로운 Values 파일에는 다음 설정이 있다.

**my-values.yaml**

```yaml
replicaCount: 3
```

이제 다음 명령어로 변경 사항을 확인한다.

```bash
helm diff upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

이 명령어는 실제 Upgrade를 실행하지 않는다.

현재 Release의 Manifest와 새로운 설정으로 렌더링한 Manifest를 비교한다.

따라서 다음과 같은 변경 사항을 확인할 수 있다.

```diff
 spec:
-  replicas: 1
+  replicas: 3
```

출력에는 변경된 Kubernetes 리소스의 이름과 종류, 관련 Template 정보 등이 함께 표시될 수 있다.

실제 Chart의 변경 내용에 따라 Replica 외의 설정 차이도 표시될 수 있다.

이러한 이유로 Upgrade 전 변경 사항 확인은 운영 환경에서 특히 중요하다.

---

### Helm Diff로 Revision 1과 Revision 2 비교하기

이번에는 이미 저장된 두 Revision을 비교해보자.

먼저 Release 이력을 확인한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS       CHART
1          superseded   wordpress-<version>
2          deployed     wordpress-<version>
```

이제 다음 명령어로 두 Revision을 비교한다.

```bash
helm diff revision my-release 1 2 \
  -n wordpress-lab
```

명령어의 구조를 분석하면 다음과 같다.

```text
helm diff revision my-release 1 2
│    │      │         │      │ │
│    │      │         │      │ └── Revision 2
│    │      │         │      │
│    │      │         │      └── Revision 1
│    │      │         │
│    │      │         └── Release 이름
│    │      │
│    │      └── Revision 비교
│    │
│    └── Diff 플러그인
│
└── Helm CLI
```

이 명령어는 Revision 1과 Revision 2에 저장된 Manifest를 비교한다.

예를 들어 다음과 같은 결과를 확인할 수 있다.

```diff
# Source: wordpress/templates/deployment.yaml

 spec:
-  replicas: 1
+  replicas: 3
```

여기서 `Source`는 변경된 Kubernetes 리소스가 어떤 Chart Template에서 생성되었는지 나타낼 수 있다.

즉 WordPress Deployment Template을 통해 생성된 Deployment의 Replica 수량이 변경되었음을 알 수 있다.

Helm Diff는 두 Revision을 지정하는 다음 형식을 지원한다.

```bash
helm diff revision RELEASE REVISION1 REVISION2
```

이러한 기능은 배포 이력을 분석할 때 유용하다.

---

### Values 비교와 Manifest 비교의 차이

여기서 중요한 개념을 구분해야 한다.

Helm은 Values와 Manifest를 모두 관리한다.

하지만 두 데이터의 역할은 다르다.

Values는 사용자가 전달한 설정값이다.

Manifest는 Chart Template에 Values를 적용하여 생성한 Kubernetes 리소스 정의이다.

예를 들어 다음 Values가 있다고 가정하자.

```yaml
replicaCount: 3
```

이 값은 Helm Template에서 사용된다.

```yaml
spec:
  replicas: {{ .Values.replicaCount }}
```

최종 결과는 다음과 같다.

```yaml
spec:
  replicas: 3
```

따라서 다음 두 명령어는 서로 다른 정보를 보여준다.

```bash
helm get values my-release
```

```bash
helm get manifest my-release
```

차이를 정리하면 다음과 같다.

| 구분 | Values | Manifest |
|---|---|---|
| 의미 | Chart에 전달한 설정값 | 렌더링된 Kubernetes 리소스 정의 |
| 대표 명령어 | `helm get values` | `helm get manifest` |
| 주요 목적 | 사용자가 어떤 값을 설정했는지 확인 | 실제 어떤 Kubernetes 설정이 생성되었는지 확인 |
| 변경 원인 | Values 수정 | Values 또는 Template·Chart 변경 |
| 분석 활용 | 환경별 설정 비교 | 실제 배포 리소스 비교 |

실무에서는 두 가지를 함께 확인하는 것이 좋다.

예를 들어 Replica 수량이 달라졌다면 다음과 같은 순서로 분석할 수 있다.

```mermaid
flowchart TD
    A["Replica 수 변경 발견"] --> B["helm get values"]

    B --> C["replicaCount 변경 확인"]

    C --> D["helm get manifest"]

    D --> E["Deployment spec.replicas 확인"]

    E --> F["helm diff revision"]

    F --> G["Revision 간 변경 사항 확인"]
```

이렇게 하면 변경 원인과 실제 Kubernetes에 반영된 결과를 함께 추적할 수 있다.

---

### Helm Upgrade 시 Chart Version을 고정해야 하는 이유

Helm Upgrade에서는 기존 Release와 동일한 Chart Version을 사용하는지 확인해야 한다.

예를 들어 최초 설치 당시 다음 Chart를 사용했다고 가정하자.

```text
wordpress-13.2.2
```

이후 Upgrade를 실행한다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

만약 Repository에서 새로운 Chart Version이 제공되고 있다면 다른 Chart Version이 선택될 수 있다.

그렇다면 Replica 수량 변경뿐 아니라 다음과 같은 변화가 함께 발생할 수 있다.

- Deployment Template 변경
- Container Image 변경
- SecurityContext 변경
- Service 설정 변경
- 의존 Chart 변경
- 새로운 Kubernetes 리소스 추가
- 기존 리소스 삭제

따라서 Replica 수량만 변경하려는 작업에서는 Chart Version을 고정하는 것이 좋다.

예를 들어 다음과 같이 작성한다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml \
  --version <current-chart-version>
```

실제 버전은 현재 Release에서 사용하고 있는 Chart Version을 확인하여 지정해야 한다.

이러한 방식은 원하지 않는 Chart 업데이트가 함께 발생하는 상황을 줄이는 데 도움이 된다.

---

### Upgrade 전에 변경 사항을 검증하는 절차

운영 환경에서는 다음과 같은 순서로 Upgrade를 수행하는 것이 좋다.

```mermaid
flowchart TD
    A["현재 Release 확인"] --> B["현재 Values 백업"]

    B --> C["새로운 Values 작성"]

    C --> D["Chart Version 고정"]

    D --> E["helm lint"]

    E --> F["helm template"]

    F --> G["helm diff upgrade"]

    G --> H{"변경 사항 검토"}

    H -->|"문제 발견"| I["Values 수정"]
    I --> F

    H -->|"정상"| J["helm upgrade"]

    J --> K["Release Revision 확인"]

    K --> L["Kubernetes 리소스 상태 확인"]

    L --> M["애플리케이션 동작 검증"]
```

구체적인 작업 순서를 살펴보자.

#### 1. 현재 Release 확인

```bash
helm list -n wordpress-lab
```

#### 2. 현재 Values 백업

```bash
helm get values my-release \
  -n wordpress-lab \
  --all \
  -o yaml \
  > current-values.yaml
```

이 명령어는 현재 계산된 Values를 파일로 저장한다.

다만 이 파일에는 민감한 정보가 포함될 수 있으므로 저장 위치와 접근 권한에 주의해야 한다.

#### 3. 새로운 Values 작성

```yaml
replicaCount: 3
```

#### 4. Chart 검사

Chart를 로컬에 다운로드한 상태라면 다음과 같이 검사할 수 있다.

```bash
helm lint ./wordpress \
  -f my-values.yaml
```

#### 5. Template 확인

```bash
helm template my-release ./wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

#### 6. 변경 사항 비교

```bash
helm diff upgrade my-release ./wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

#### 7. Upgrade 실행

```bash
helm upgrade my-release ./wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

#### 8. Release 이력 확인

```bash
helm history my-release \
  -n wordpress-lab
```

#### 9. Kubernetes 상태 확인

```bash
kubectl get deployments,pods \
  -n wordpress-lab
```

#### 10. 변경 사항 확인

```bash
helm diff revision my-release 1 2 \
  -n wordpress-lab
```

이 과정을 거치면 어떤 변경 사항을 적용했으며, 실제 Kubernetes에서 어떤 결과가 발생했는지 체계적으로 확인할 수 있다.

---

### Helm Upgrade에서 --wait 옵션 사용하기

앞에서 살펴본 Helm Upgrade는 새로운 리소스 설정을 Kubernetes에 적용한다.

하지만 명령어가 성공했다고 해서 모든 Pod가 준비된 상태라는 의미는 아니다.

예를 들어 다음과 같은 상황이 발생할 수 있다.

```text
Helm Release: deployed

Deployment:
READY 1/3
```

Helm은 Upgrade 요청을 처리했지만 Kubernetes는 아직 추가 Pod를 생성하거나 준비하는 중일 수 있다.

이러한 상황에서 사용할 수 있는 옵션이 `--wait`이다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml \
  --wait \
  --timeout 5m
```

이 명령어는 관련 Kubernetes 리소스가 준비될 때까지 지정된 시간 내에서 상태를 확인한다.

대표적으로 다음 사항들이 확인 대상이 될 수 있다.

- Deployment의 준비 상태
- Pod의 Ready 상태
- PVC의 바인딩 상태
- Service의 준비 상태

실제 대기 조건은 Helm 버전과 옵션에 따라 달라질 수 있다.

중요한 것은 **`--wait`를 사용하더라도 애플리케이션의 모든 비즈니스 기능이 정상적으로 동작한다고 보장되는 것은 아니라는 점**이다.

예를 들어 Spring Boot 애플리케이션의 Readiness Probe는 성공하지만 실제 결제 API가 외부 PG사에 접근하지 못하는 문제가 있을 수 있다.

따라서 배포 완료 여부와 애플리케이션의 기능적 정상 여부는 구분해야 한다.

---

### Helm Upgrade 실패 시 이전 상태로 복구하기

Helm 4에서는 Upgrade에 실패했을 때 이전의 성공한 Release로 되돌리는 옵션을 제공한다.

대표적으로 다음과 같이 사용할 수 있다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml \
  --rollback-on-failure \
  --timeout 5m
```

이 옵션은 Upgrade에 실패하면 이전 성공 상태로 되돌리는 동작을 수행한다.

Helm 3에서는 유사한 목적으로 `--atomic`을 사용해 왔다.

Helm 4에서는 `--rollback-on-failure`를 사용한다.

하지만 이러한 자동 복구에도 한계가 있다.

예를 들어 Upgrade와 함께 데이터베이스 스키마를 변경했다면 Helm이 Kubernetes 리소스를 이전 상태로 되돌려도 데이터베이스 스키마까지 자동으로 복구되지는 않는다.

또한 PVC의 데이터나 외부 시스템에 전달한 메시지도 자동으로 되돌아가지 않는다.

따라서 Helm의 Rollback은 Kubernetes 리소스 구성의 복구를 지원하는 기능이지, 애플리케이션 전체의 데이터와 외부 상태를 모두 복구하는 기능은 아니다.

---

### Helm Upgrade와 kubectl scale의 차이

Replica 수량을 변경하는 방법은 Helm Upgrade만 있는 것은 아니다.

Kubernetes에서는 다음 명령어로 Deployment의 Replica 수량을 직접 변경할 수도 있다.

```bash
kubectl scale deployment/my-release-wordpress \
  --replicas=3 \
  -n wordpress-lab
```

이 명령어는 Deployment의 원하는 Replica 수량을 3으로 변경한다.

그렇다면 Helm Upgrade와 무엇이 다를까?

| 구분 | helm upgrade | kubectl scale |
|---|---|---|
| 변경 대상 | Helm Release를 통해 관리되는 리소스 | Kubernetes Deployment 등 |
| 설정 기준 | Chart 및 Values | 직접 지정한 Replica 수량 |
| Release Revision 증가 | 일반적으로 증가 | 증가하지 않음 |
| Helm 변경 이력 | 기록됨 | 직접적인 Release 이력 없음 |
| Values 변경 | 가능 | 불가능 |
| 적합한 상황 | 지속적으로 유지할 설정 변경 | 임시적인 Replica 조정 |

예를 들어 Helm으로 다음 설정을 사용하고 있다고 가정하자.

```yaml
replicaCount: 1
```

그런데 `kubectl scale`로 Replica를 3으로 변경했다.

```bash
kubectl scale deployment/my-release-wordpress \
  --replicas=3 \
  -n wordpress-lab
```

Kubernetes의 실제 Deployment는 3개를 원하게 된다.

하지만 Helm Release에는 여전히 `replicaCount: 1`이라는 설정이 저장되어 있을 수 있다.

이후 Helm Upgrade를 수행하면 Helm에서 관리하는 설정과 Kubernetes의 실제 상태 사이에서 다시 변경이 발생할 수 있다.

따라서 Helm으로 지속적으로 관리하는 리소스라면 Replica 수량도 Helm Values를 통해 관리하는 것이 일관성을 유지하는 데 도움이 된다.

이 문제는 GitOps 도구와 Helm을 함께 사용하는 환경에서도 중요하다.

---

### 실무에서 Helm Upgrade를 활용하는 10가지 방법

Helm Upgrade는 단순히 Replica 수량을 늘리는 기능에 그치지 않는다.

애플리케이션 배포 및 운영 과정에서 다양한 설정 변경을 관리하는 데 활용할 수 있다.

#### 1. 애플리케이션 Replica 변경

```yaml
replicaCount: 3
```

트래픽 증가에 따라 애플리케이션의 수평 확장을 수행할 수 있다.

다만 상태 저장 애플리케이션에서는 공유 스토리지와 세션 관리 등을 함께 고려해야 한다.

#### 2. 컨테이너 이미지 변경

```yaml
image:
  repository: example/payment-service
  tag: "1.2.0"
```

새로운 애플리케이션 버전을 배포할 수 있다.

운영 환경에서는 이미지 Digest를 사용하여 실행 이미지를 명확하게 고정하는 방식도 고려할 수 있다.

#### 3. CPU Requests 변경

```yaml
resources:
  requests:
    cpu: "500m"
```

애플리케이션이 필요로 하는 CPU 자원을 조정할 수 있다.

#### 4. Memory Limits 변경

```yaml
resources:
  limits:
    memory: "1Gi"
```

애플리케이션에 허용할 메모리 사용량을 변경할 수 있다.

#### 5. 환경 변수 변경

```yaml
app:
  environment: production
```

Chart에서 해당 값을 환경 변수나 ConfigMap에 반영하도록 구성할 수 있다.

#### 6. Service 타입 변경

```yaml
service:
  type: ClusterIP
```

서비스의 네트워크 노출 방식을 변경할 수 있다.

다만 Service 타입 변경이 실제 외부 접근 경로에 미치는 영향을 검토해야 한다.

#### 7. Ingress 설정 변경

```yaml
ingress:
  enabled: true
```

Chart가 지원하는 경우 Ingress를 생성하거나 관련 설정을 변경할 수 있다.

#### 8. 모니터링 설정 활성화

```yaml
metrics:
  enabled: true
```

Chart가 지원한다면 Metrics Exporter 등의 기능을 활성화할 수 있다.

#### 9. Chart Version 업그레이드

```bash
helm upgrade my-release bitnami/wordpress \
  --version <target-version> \
  -n wordpress-lab
```

Chart의 새로운 버전을 적용할 수 있다.

이 경우 Template과 의존성의 변경 사항도 함께 검토해야 한다.

#### 10. 장애 발생 시 이전 설정으로 복구

```bash
helm rollback my-release 1 \
  -n wordpress-lab
```

이전 Revision의 Kubernetes 리소스 구성으로 복구할 수 있다.

Rollback은 새로운 Revision을 생성하며, 데이터베이스나 외부 시스템의 상태까지 자동으로 되돌리지는 않는다.

---

### Helm Upgrade에서 반드시 주의해야 할 사항

#### 1. Chart Version을 고정한다

Replica 변경만 수행하려는 상황에서 Chart Version까지 함께 변경되면 실제 수정 범위를 파악하기 어려워진다.

따라서 원하는 변경 범위를 명확하게 정의하고 Chart Version을 고정하는 것이 좋다.

#### 2. 기존 Values의 유지 여부를 확인한다

Upgrade 시 새로운 Values를 전달하면 기존 사용자 설정이 예상과 다르게 처리될 수 있다.

따라서 `--reuse-values`, `--reset-values` 등의 동작을 이해해야 한다.

#### 3. Upgrade 전에 Manifest를 확인한다

```bash
helm template my-release ./my-chart \
  -f my-values.yaml
```

렌더링 결과를 확인하면 Kubernetes에 실제로 적용할 리소스 구성을 검토할 수 있다.

#### 4. Helm Diff를 이용해 변경 범위를 확인한다

```bash
helm diff upgrade my-release ./my-chart \
  -f my-values.yaml
```

어떤 리소스가 생성·수정·삭제되는지 미리 확인하는 것이 좋다.

#### 5. Release 상태와 Pod 상태를 구분한다

Helm Upgrade가 성공했더라도 Pod가 정상적으로 실행되지 않을 수 있다.

따라서 Kubernetes Workload의 상태도 함께 확인해야 한다.

#### 6. Replica 증가 시 스토리지를 고려한다

WordPress처럼 파일 시스템에 데이터를 저장하는 애플리케이션은 여러 Replica가 공유 스토리지에 접근해야 할 수 있다.

#### 7. Secret과 민감한 Values를 보호한다

Helm Release 정보에는 Values가 포함될 수 있다.

따라서 비밀번호나 API Key를 Values에 직접 기록하는 방식은 신중하게 사용해야 한다.

#### 8. Upgrade와 Rollback의 범위를 이해한다

Helm은 Kubernetes 리소스의 구성을 관리한다.

데이터베이스 스키마나 외부 서비스의 데이터 변경까지 자동으로 복구하지는 않는다.

#### 9. 현재 상태와 Release에 기록된 상태를 구분한다

운영 중 `kubectl`로 직접 변경한 설정은 Helm Release에 저장된 설정과 다를 수 있다.

이러한 차이를 관리하지 않으면 이후 Upgrade 과정에서 예상하지 못한 변경이 발생할 수 있다.

#### 10. Release 이력을 영구적인 백업으로 생각하지 않는다

Helm은 Revision별 변경 이력을 제공하지만 이력 보존 정책에 따라 과거 Revision이 삭제될 수 있다.

따라서 중요한 배포 설정은 Git 등 별도의 버전 관리 시스템에서도 관리하는 것이 좋다.

---

### Helm Upgrade의 전체 동작 구조

지금까지 살펴본 내용을 하나의 흐름으로 정리해보자.

```mermaid
flowchart TD
    A["기존 Release"] --> B["Revision 1"]

    C["새로운 Values"] --> D["Helm Upgrade"]

    B --> D

    D --> E["Chart + Values"]

    E --> F["Template Rendering"]

    F --> G["새로운 Kubernetes Manifest"]

    G --> H["Kubernetes API Server"]

    H --> I["Deployment 변경"]

    I --> J["ReplicaSet"]
    J --> K["Pod 수량 조정"]

    D --> L["Release Revision 2"]

    L --> M["Kubernetes Secret"]

    M --> N["helm get / helm history"]
    M --> O["helm diff revision"]
    M --> P["helm rollback"]
```

이 구조에서 중요한 개념은 다음과 같다.

**Helm Upgrade는 기존 Release에 새로운 Chart와 Values를 적용한다.**

**Helm은 새롭게 렌더링된 Manifest를 Kubernetes API Server에 전달한다.**

**Kubernetes Controller는 변경된 원하는 상태에 따라 실제 리소스를 조정한다.**

**Helm은 새로운 Release Revision을 저장하여 변경 이력을 관리한다.**

이러한 구조 덕분에 변경된 설정을 추적하고 필요할 때 이전 Revision으로 되돌릴 수 있다.

---

### 정리

Helm Upgrade는 이미 설치된 Release의 Chart 또는 Values를 변경하기 위한 기능이다.

최초 설치 시 생성된 Release는 일반적으로 Revision 1부터 시작한다.

이후 Upgrade를 수행하면 새로운 Revision이 생성된다.

예를 들어 WordPress의 Replica 수량을 1에서 3으로 변경한다고 가정하자.

기존 설정은 다음과 같다.

```yaml
replicaCount: 1
```

변경할 설정은 다음과 같다.

```yaml
replicaCount: 3
```

이 값을 `my-values.yaml`에 저장하고 다음 명령어를 실행할 수 있다.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

업그레이드가 정상적으로 수행되면 새로운 Release Revision이 생성된다.

```text
Revision 1
    ↓
Revision 2
```

이후 Kubernetes의 Deployment를 확인하면 변경된 Replica 수량을 확인할 수 있다.

```bash
kubectl get deployments -n wordpress-lab
```

다만 실제 Pod가 3개 모두 정상적으로 실행되는지는 스토리지, 리소스, 컨테이너 이미지 등 다양한 조건에 영향을 받는다.

특히 WordPress는 여러 Replica를 사용할 때 공유 스토리지를 고려해야 한다.

Helm은 Release의 변경 이력도 관리한다.

```bash
helm history my-release \
  -n wordpress-lab
```

각 Revision의 사용자 설정은 다음과 같이 조회할 수 있다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 1 \
  -o yaml
```

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 2 \
  -o yaml
```

실제 Kubernetes Manifest는 다음과 같이 조회한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 1
```

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 2
```

Helm Diff 플러그인을 사용하면 두 Revision의 차이도 확인할 수 있다.

```bash
helm diff revision my-release 1 2 \
  -n wordpress-lab
```

또한 Upgrade 전에 변경될 Manifest를 확인할 수도 있다.

```bash
helm diff upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  -f my-values.yaml
```

이번에 살펴본 주요 명령어를 정리하면 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `helm upgrade` | 기존 Release 업그레이드 |
| `--values`, `-f` | Values 파일 지정 |
| `--set` | CLI에서 Values 직접 지정 |
| `--reuse-values` | 이전 Release의 Values 재사용 |
| `--reset-values` | Chart 기본값 기준으로 설정 초기화 |
| `--version` | Chart Version 지정 |
| `--dry-run=client` | 실제 적용 없이 Upgrade 결과 검토 |
| `--wait` | 리소스 준비 상태 확인 |
| `--timeout` | Upgrade 대기 시간 설정 |
| `--rollback-on-failure` | 실패 시 이전 성공 Release로 복구 |
| `helm list` | Release 목록 확인 |
| `helm status` | Release 상태 확인 |
| `helm history` | Revision 변경 이력 조회 |
| `helm get values` | Release Values 조회 |
| `helm get manifest` | Release Manifest 조회 |
| `helm plugin install` | Helm 플러그인 설치 |
| `helm plugin list` | 설치된 플러그인 목록 확인 |
| `helm diff upgrade` | Upgrade 전 변경 사항 비교 |
| `helm diff revision` | 저장된 Revision 간 변경 사항 비교 |
| `kubectl get deployments` | Deployment 상태 확인 |
| `kubectl get pods` | Pod 실행 상태 확인 |

Helm Upgrade의 가장 중요한 가치는 단순히 새로운 설정을 적용하는 것만이 아니다.

**변경된 설정과 Kubernetes Manifest를 Release Revision으로 관리하여 배포 이력을 추적하고, 문제가 발생했을 때 이전 상태로 복구할 수 있도록 지원한다는 점**이 중요하다.

실제 운영에서는 Upgrade 전에 변경 사항을 검증하고, Upgrade 이후 Kubernetes 리소스와 애플리케이션의 정상 동작을 확인하는 절차를 함께 구성하는 것이 좋다.

이러한 과정을 표준화하면 Kubernetes 애플리케이션을 더욱 안정적이고 일관된 방식으로 배포하고 관리할 수 있다.

#### 한 줄 요약

> Helm Upgrade는 기존 Release에 새로운 Chart 또는 Values를 적용하여 Kubernetes 리소스를 변경하는 기능이다. 변경 사항은 새로운 Revision으로 관리되며, `helm get`, `helm history`, `helm diff`를 이용하면 Revision별 설정과 Manifest의 차이를 확인하고 이후 Rollback에 활용할 수 있다.

## Helm 차트 콜백

### Helm Rollback 완벽 이해: Release Revision 복구, Kubernetes Secret 및 배포 이력 관리

Kubernetes에서 Helm을 사용하면 Chart를 이용하여 애플리케이션을 설치하고, Values를 변경하여 기존 Release를 업그레이드할 수 있다.

하지만 애플리케이션을 업그레이드했다고 해서 항상 정상적으로 동작하는 것은 아니다.

예를 들어 새로운 애플리케이션 버전을 배포했는데 기존에 정상적으로 처리되던 API에서 오류가 발생할 수 있다.

또는 Deployment의 Replica 수량을 변경했지만 스토리지 문제로 새로운 Pod가 정상적으로 실행되지 않을 수도 있다.

이처럼 배포 이후 문제가 발생했을 때는 이전에 정상적으로 동작하던 설정으로 복구해야 하는 상황이 생긴다.

Helm에서는 이러한 작업을 수행하기 위해 **Rollback** 기능을 제공한다.

Helm Rollback은 이미 설치된 Release를 특정 Revision의 설정과 Kubernetes 리소스 구성으로 되돌리는 기능이다.

예를 들어 WordPress 애플리케이션을 다음과 같이 설치했다고 가정하자.

```yaml
replicaCount: 1
```

이후 사용자가 증가하여 Replica 수량을 3개로 변경했다.

```yaml
replicaCount: 3
```

Helm Upgrade를 수행하면 새로운 Release Revision이 생성된다.

그런데 업그레이드 이후 애플리케이션에 문제가 발생했다면 Helm Rollback을 통해 이전 Replica 설정으로 돌아갈 수 있다.

```mermaid
flowchart TD
    A["Helm Install"] --> B["Revision 1"]
    B --> C["replicaCount: 1"]

    C --> D["Helm Upgrade"]
    D --> E["Revision 2"]
    E --> F["replicaCount: 3"]

    F --> G["Helm Rollback"]
    G --> H["Revision 3"]
    H --> I["replicaCount: 1"]
```

여기서 중요한 사실이 있다.

Rollback을 수행하면 기존 Revision 1이 현재 Revision으로 다시 지정되는 것이 아니다.

**Revision 1의 설정을 기반으로 새로운 Revision 3이 생성된다.**

이것이 Helm Rollback을 이해하는 핵심 개념이다.

---

### Helm Rollback이란?

Helm Rollback은 특정 Release를 이전에 저장된 Revision의 상태로 되돌리는 명령어이다.

기본 문법은 다음과 같다.

```bash
helm rollback <RELEASE_NAME> [REVISION] [FLAGS]
```

각 구성 요소의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm` | Helm CLI |
| `rollback` | Release 복구 명령어 |
| `RELEASE_NAME` | 복구할 Release 이름 |
| `REVISION` | 복구 대상으로 사용할 Revision 번호 |
| `FLAGS` | Namespace, Dry Run, Wait 등의 옵션 |

예를 들어 다음 명령어를 살펴보자.

```bash
helm rollback my-release 1
```

이 명령어는 `my-release`라는 Release를 Revision 1의 배포 구성으로 되돌린다는 의미이다.

여기서 `1`은 Chart Version이나 애플리케이션 버전이 아니다.

Helm이 관리하는 **Release Revision 번호**이다.

특정 Namespace에 설치된 Release를 복구하려면 다음과 같이 작성한다.

```bash
helm rollback my-release 1 \
  --namespace wordpress-lab
```

`--namespace`는 `-n`으로 줄여 사용할 수 있다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab
```

Revision 번호를 생략하거나 `0`으로 지정하면 Helm은 이전 Release Revision을 대상으로 Rollback을 수행한다.

다만 실무에서는 어떤 Revision으로 돌아갈지 명확하게 확인한 후 번호를 직접 지정하는 것이 좋다.

---

### Helm Upgrade와 Rollback의 차이

Helm Upgrade와 Rollback은 모두 기존 Release의 Kubernetes 리소스를 변경할 수 있다.

하지만 적용하는 설정의 출처가 다르다.

**Upgrade는 새로운 Chart 또는 Values를 적용한다.**

반면 **Rollback은 이전 Revision에 저장된 배포 구성을 다시 적용한다.**

| 구분 | Helm Upgrade | Helm Rollback |
|---|---|---|
| 주요 목적 | 새로운 설정이나 버전 적용 | 과거 배포 구성으로 복구 |
| 설정 출처 | Chart 및 새로운 Values | 과거 Revision에 저장된 정보 |
| 대표 명령어 | `helm upgrade` | `helm rollback` |
| Revision 증가 | 증가 | 증가 |
| Chart 지정 | 일반적으로 필요 | 별도 Chart 경로 불필요 |
| Values 파일 지정 | 가능 | 과거 Revision의 설정 사용 |
| 주요 활용 | 기능 배포, 환경 변경 | 장애 복구, 설정 복원 |

예를 들어 기존 WordPress Release를 다음과 같이 업그레이드했다고 가정하자.

```bash
helm upgrade my-release bitnami/wordpress \
  -n wordpress-lab \
  --set replicaCount=3
```

이때 Helm은 Chart와 변경된 Values를 이용하여 새로운 Manifest를 생성한다.

반면 다음 명령어는 별도로 Chart를 지정하지 않는다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab
```

Helm이 과거 Revision에 저장된 Chart 정보와 Manifest 등을 활용할 수 있기 때문이다.

이러한 구조 덕분에 기존 Chart Repository에서 더 이상 과거 Chart를 다운로드할 수 없는 상황에서도, 해당 Release의 이력이 남아 있다면 Rollback을 수행할 수 있다.

물론 Rollback할 Manifest가 참조하는 컨테이너 이미지나 외부 리소스까지 모두 사용할 수 있어야 실제 애플리케이션이 정상적으로 복구된다.

---

### Helm Rollback과 Release Revision

Helm Release는 설치와 변경 작업에 대한 이력을 Revision으로 관리한다.

최초 설치 시에는 일반적으로 Revision 1이 생성된다.

이후 Upgrade를 수행하면 Revision 2가 생성된다.

Rollback을 수행하면 Revision 3이 생성된다.

```mermaid
flowchart LR
    A["Revision 1"] --> B["Revision 2"]
    B --> C["Revision 3"]
    C --> D["Revision 4"]

    A1["Install"] --- A
    B1["Upgrade"] --- B
    C1["Rollback to 1"] --- C
    D1["Rollback to 2"] --- D
```

이러한 동작은 일반적인 Git의 변경 이력과 비교하면 이해하기 쉽다.

기존에 적용했던 내용을 다시 사용하더라도 새로운 변경 이력으로 기록하는 것이다.

따라서 Release Revision은 단순히 현재 설정의 버전을 표시하는 숫자가 아니다.

**어떤 변경 작업을 어떤 순서로 수행했는지 추적할 수 있도록 관리하는 이력 번호**이다.

#### Revision별 상태 예시

| Revision | 수행 작업 | replicaCount | 결과 |
|---|---|---:|---|
| 1 | 최초 설치 | 1 | WordPress Pod 1개 |
| 2 | Upgrade | 3 | WordPress Pod 3개 |
| 3 | Revision 1로 Rollback | 1 | WordPress Pod 1개 |
| 4 | Revision 2로 Rollback | 3 | WordPress Pod 3개 |
| 5 | Revision 3으로 Rollback | 1 | WordPress Pod 1개 |

이 표에서 주목할 점은 Revision 1, 3, 5가 동일한 Replica 설정을 사용할 수 있다는 것이다.

하지만 서로 다른 작업을 통해 생성되었기 때문에 독립적인 Revision으로 관리된다.

동일하게 Revision 2와 Revision 4도 같은 설정을 가질 수 있지만 변경 이력은 서로 다르다.

---

### 실습 환경 구성

이번 예제에서는 WordPress가 이미 Helm으로 설치되어 있다고 가정한다.

설치된 Release의 정보는 다음과 같다.

| 항목 | 값 |
|---|---|
| Chart | WordPress |
| Release Name | `my-release` |
| Namespace | `wordpress-lab` |
| 현재 Revision | 2 |
| 기존 Replica | 1 |
| 현재 Replica | 3 |

다음과 같은 과정으로 Revision 2가 생성되었다고 가정한다.

**최초 설치: Revision 1**

```yaml
replicaCount: 1
```

**Upgrade: Revision 2**

```yaml
replicaCount: 3
```

이후 Rollback을 수행하여 이전 설정으로 돌아가는 과정을 확인한다.

참고로 현재 Bitnami WordPress Chart는 컨테이너 이미지 제공 정책과 접근 방식이 변경되었으므로, 기존 Release가 설치되어 있지 않다면 Chart와 이미지의 사용 가능 여부를 먼저 확인해야 한다.

이번 예제에서는 새로운 WordPress Chart를 설치하지 않고 기존 Release를 대상으로 Rollback을 수행한다.

---

### 현재 설치된 Helm Release 확인하기

먼저 현재 설치되어 있는 Release를 조회한다.

```bash
helm list -n wordpress-lab
```

출력 예시:

```text
NAME         NAMESPACE      REVISION   STATUS     CHART
my-release   wordpress-lab  2          deployed   wordpress-<version>
```

여기서 확인할 수 있는 정보는 다음과 같다.

| 필드 | 설명 |
|---|---|
| NAME | Release 이름 |
| NAMESPACE | Release가 설치된 Namespace |
| REVISION | 현재 Revision |
| STATUS | Helm Release 상태 |
| CHART | 설치에 사용된 Chart와 버전 |

현재 Revision은 2이다.

이는 최초 설치 이후 Upgrade가 수행되었다는 의미이다.

다만 Revision 번호만으로 어떤 설정이 변경되었는지 알 수는 없다.

실제로 어떤 설정이 적용되어 있는지 확인하려면 Values와 Manifest를 조회해야 한다.

---

### Helm History로 Release 변경 이력 확인하기

Helm에서는 `helm history` 명령어를 통해 Release의 변경 이력을 확인할 수 있다.

기본 문법은 다음과 같다.

```bash
helm history <RELEASE_NAME>
```

특정 Namespace의 Release를 조회하려면 다음과 같이 작성한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS       CHART                 DESCRIPTION
1          superseded   wordpress-<version>   Initial install
2          deployed     wordpress-<version>   Upgrade complete
```

실제 Description과 출력 형식은 Helm 버전에 따라 달라질 수 있다.

여기서 중요한 상태는 `superseded`와 `deployed`이다.

#### superseded

이전에 배포되었지만 현재는 새로운 Revision으로 대체된 상태를 의미한다.

Revision 1은 최초 설치된 상태였지만 Revision 2가 배포되었으므로 `superseded`로 표시될 수 있다.

#### deployed

현재 정상적으로 배포된 Release Revision을 의미한다.

여기서는 Revision 2가 현재 사용 중인 설정이다.

이 상태는 Helm 관점의 배포 상태이다.

따라서 Kubernetes Pod가 모두 Ready 상태인지 확인하려면 별도의 조회가 필요하다.

---

### Chart Version과 App Version이 동일해도 Revision이 변경되는 이유

다음과 같은 Release 이력이 있다고 가정하자.

```text
REVISION   CHART                 APP VERSION
1          wordpress-13.2.2      5.x.x
2          wordpress-13.2.2      5.x.x
```

Chart Version과 App Version은 동일하다.

그런데 Revision은 1에서 2로 증가했다.

왜 그럴까?

그 이유는 **동일한 Chart를 사용하더라도 Values를 변경하여 Upgrade할 수 있기 때문**이다.

예를 들어 Revision 1에서는 다음 값을 사용했다.

```yaml
replicaCount: 1
```

Revision 2에서는 다음 값을 사용했다.

```yaml
replicaCount: 3
```

Chart와 애플리케이션 버전이 동일하더라도 실제 Kubernetes Manifest의 내용은 달라진다.

```yaml
spec:
  replicas: 1
```

```yaml
spec:
  replicas: 3
```

따라서 Helm은 변경된 Release를 새로운 Revision으로 관리한다.

이러한 차이를 구분하면 Chart Version을 변경하지 않았는데 Revision이 증가하는 상황을 이해할 수 있다.

---

### 현재 Kubernetes Deployment 상태 확인하기

Rollback을 수행하기 전에 현재 Kubernetes 상태를 확인해보자.

먼저 Deployment 목록을 조회한다.

```bash
kubectl get deployments \
  -n wordpress-lab
```

출력 예시:

```text
NAME                   READY   UP-TO-DATE   AVAILABLE
my-release-wordpress   3/3     3            3
```

여기서는 WordPress Deployment가 Replica 3개를 유지하고 있다.

Pod도 확인한다.

```bash
kubectl get pods \
  -n wordpress-lab
```

출력 예시:

```text
NAME                                    READY   STATUS
my-release-wordpress-xxxxxxxxxx-aaaaa  1/1     Running
my-release-wordpress-xxxxxxxxxx-bbbbb  1/1     Running
my-release-wordpress-xxxxxxxxxx-ccccc  1/1     Running
my-release-mariadb-0                    1/1     Running
```

WordPress Pod는 3개이고 MariaDB Pod는 1개이다.

실제 Pod 이름은 Kubernetes가 생성한 ReplicaSet 식별자 등에 따라 달라진다.

또한 Chart의 버전에 따라 리소스 이름도 달라질 수 있다.

여기서는 WordPress Deployment의 Replica 수량이 3개라는 점을 확인하는 것이 중요하다.

---

### Revision 1로 Rollback하기

이제 현재 Revision 2에서 Revision 1로 돌아가보자.

기존 설정은 다음과 같다.

```yaml
replicaCount: 3
```

Rollback 이후에는 다음 값이 적용될 예정이다.

```yaml
replicaCount: 1
```

그러나 실제 Rollback을 수행하기 전에 결과를 미리 확인해보는 것이 좋다.

이때 사용하는 기능이 Dry Run이다.

---

### Helm Rollback Dry Run

Dry Run은 실제 Kubernetes 리소스를 변경하지 않고 작업을 모의 실행하는 기능이다.

Rollback을 수행하기 전에 어떤 Revision으로 복구할 수 있는지 확인하는 데 사용할 수 있다.

Helm 3과 Helm 4에서는 Dry Run 옵션의 표현 방식에 차이가 있다.

#### Helm 3

Helm 3에서는 다음과 같이 작성한다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab \
  --dry-run
```

#### Helm 4

Helm 4에서는 Dry Run의 실행 방식을 명시적으로 지정할 수 있다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab \
  --dry-run=client
```

또는 다음과 같이 서버 측 검증을 요청할 수 있다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab \
  --dry-run=server
```

두 방식의 차이는 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `--dry-run=client` | 클라이언트 측에서 모의 실행 |
| `--dry-run=server` | Kubernetes 서버 측 검증을 포함한 모의 실행 |
| `--dry-run=none` | 모의 실행 없이 실제 작업 수행 |

Dry Run을 통해 Rollback 명령어의 실행 가능성을 일부 확인할 수 있다.

하지만 Dry Run이 성공했다고 해서 실제 Rollback 이후 애플리케이션이 반드시 정상적으로 실행된다는 의미는 아니다.

예를 들어 다음과 같은 문제는 실제 Kubernetes 리소스 변경 과정에서 발생할 수 있다.

- 컨테이너 이미지 다운로드 실패
- PVC 마운트 실패
- Kubernetes 리소스 부족
- Readiness Probe 실패
- 애플리케이션 실행 오류
- Kubernetes API 권한 문제

따라서 Dry Run은 사전 검증 수단으로 활용하되 실제 배포 상태 검증과 구분해야 한다.

---

### 실제 Helm Rollback 실행하기

이제 Revision 1로 Rollback을 수행해보자.

```bash
helm rollback my-release 1 \
  -n wordpress-lab
```

정상적으로 수행되면 다음과 유사한 메시지가 출력될 수 있다.

```text
Rollback was a success! Happy Helming!
```

이 명령어는 다음과 같은 의미를 가진다.

```text
helm rollback my-release 1
│    │        │        │
│    │        │        └── 복구 대상 Revision
│    │        │
│    │        └── Release 이름
│    │
│    └── Rollback 명령어
│
└── Helm CLI
```

Helm은 Revision 1에 저장된 배포 구성을 사용하여 Kubernetes 리소스에 변경 사항을 적용한다.

여기서 다시 강조할 점이 있다.

**Rollback은 Revision 번호를 2에서 1로 감소시키는 작업이 아니다.**

Rollback을 수행한 이력이 새롭게 기록되므로 Revision 3이 생성된다.

---

### Rollback 이후 Revision 확인하기

Rollback이 완료되었다면 다음 명령어를 실행한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS       CHART                 DESCRIPTION
1          superseded   wordpress-<version>   Initial install
2          superseded   wordpress-<version>   Upgrade complete
3          deployed     wordpress-<version>   Rolled back to 1
```

현재 Revision은 3이다.

Revision 3은 Revision 1의 배포 구성을 기반으로 생성되었다.

따라서 다음과 같은 관계가 형성된다.

```mermaid
flowchart TD
    A["Revision 1"] --> B["replicaCount: 1"]

    C["Revision 2"] --> D["replicaCount: 3"]

    E["Revision 3"] --> F["replicaCount: 1"]

    C --> G["Rollback to Revision 1"]
    A --> G

    G --> E
```

여기서 Revision 1과 Revision 3의 설정은 동일할 수 있다.

하지만 두 Revision이 생성된 시점과 작업 이력은 다르다.

Helm은 이러한 이력을 유지하여 사용자가 어떤 작업을 수행했는지 추적할 수 있도록 한다.

---

### Helm 4에서 Rollback 대상 Revision 확인하기

Helm 4에서는 `helm history`에 Rollback 대상 Revision을 표시하는 옵션을 사용할 수 있다.

다음 명령어를 실행한다.

```bash
helm history my-release \
  -n wordpress-lab \
  --show-rollback-revision
```

출력 예시:

```text
REVISION   STATUS       ROLLBACK   DESCRIPTION
1          superseded              Initial install
2          superseded              Upgrade complete
3          deployed     1          Rolled back to 1
```

여기서 `ROLLBACK` 컬럼은 해당 Revision을 생성한 Rollback의 대상 Revision을 나타낸다.

Revision 3의 Rollback 대상은 Revision 1이다.

이처럼 어떤 과거 Revision을 기반으로 새로운 Revision이 생성되었는지 확인할 수 있다.

특히 여러 번 Upgrade와 Rollback을 반복한 Release에서는 변경 이력을 추적하는 데 유용하다.

---

### Rollback 이후 Values 확인하기

Rollback을 수행했다면 실제로 어떤 Values가 적용되었는지 확인해야 한다.

이때 사용하는 명령어가 `helm get values`이다.

기본 문법은 다음과 같다.

```bash
helm get values <RELEASE_NAME>
```

특정 Revision의 Values를 확인하려면 `--revision` 옵션을 사용한다.

먼저 Revision 1을 확인해보자.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 1 \
  -o yaml
```

최초 설치 시 별도의 사용자 Values를 전달하지 않았다면 출력할 사용자 설정이 없을 수 있다.

환경에 따라 빈 출력이나 `null`에 해당하는 결과가 나타날 수 있다.

반면 최초 설치 시 Values 파일을 전달했다면 해당 파일의 사용자 설정값이 나타난다.

따라서 **사용자 Values가 출력되지 않는다는 사실과 실제 설정값이 존재하지 않는다는 사실을 혼동하면 안 된다.**

Chart의 기본 Values는 별도로 존재하기 때문이다.

---

### Revision 2의 Values 확인하기

다음으로 Revision 2의 설정을 확인하자.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 2 \
  -o yaml
```

Replica 수량만 변경했다면 다음과 같은 결과가 나타날 수 있다.

```yaml
replicaCount: 3
```

이는 Revision 2에서 사용자가 지정한 Values이다.

이제 Rollback으로 생성된 Revision 3을 확인한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 3 \
  -o yaml
```

Revision 1에서 별도의 사용자 설정을 전달하지 않았다면 Revision 3에서도 사용자 지정 Values가 비어 있을 수 있다.

반대로 Revision 1에서 사용자가 설정한 Values가 있었다면 해당 값들이 Revision 3에 다시 적용된다.

즉 Rollback은 단순히 특정 Key 하나를 제거하는 기능이 아니다.

**이전 Revision에서 사용하던 Chart 및 설정을 기준으로 배포 구성을 복구하는 기능**이다.

---

### --all 옵션으로 실제 Values 확인하기

`helm get values`는 기본적으로 사용자 지정 Values를 조회한다.

그렇다면 Chart의 기본값까지 포함된 설정을 확인하려면 어떻게 해야 할까?

이때 `--all` 옵션을 사용한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 1 \
  --all \
  -o yaml
```

이 명령어는 Revision 1에서 계산된 전체 Values를 출력한다.

WordPress의 Replica 수량만 확인하려면 yq를 함께 사용할 수 있다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 1 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력:

```text
1
```

Revision 2도 확인한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 2 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력:

```text
3
```

Rollback으로 생성된 Revision 3을 확인한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 3 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력:

```text
1
```

이렇게 하면 Revision별 Replica 설정을 명확하게 비교할 수 있다.

| Revision | replicaCount | 작업 |
|---|---:|---|
| 1 | 1 | 최초 설치 |
| 2 | 3 | Upgrade |
| 3 | 1 | Revision 1로 Rollback |

`--all` 옵션은 Chart 기본값과 사용자 설정을 반영하여 계산된 Values를 조회한다.

따라서 특정 설정이 사용자 지정 값인지 Chart의 기본값인지 구분해야 할 때는 `--all`을 사용한 출력과 일반 출력을 함께 확인하는 것이 좋다.

---

### Helm Manifest로 Rollback 결과 확인하기

Values는 Helm Template에 전달되는 설정값이다.

하지만 실제 Kubernetes에 적용된 리소스 구성을 확인하려면 Manifest를 살펴보는 것이 더 정확하다.

Helm은 `helm get manifest` 명령어를 제공한다.

```bash
helm get manifest my-release \
  -n wordpress-lab
```

이 명령어는 현재 Release에 저장된 Kubernetes Manifest를 출력한다.

특정 Revision의 Manifest도 확인할 수 있다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 1
```

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 2
```

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 3
```

각 Revision에 저장된 Deployment의 Replica 설정은 다음과 같을 수 있다.

**Revision 1**

```yaml
spec:
  replicas: 1
```

**Revision 2**

```yaml
spec:
  replicas: 3
```

**Revision 3**

```yaml
spec:
  replicas: 1
```

이렇게 Values의 변경이 실제 Kubernetes Manifest에 반영되었는지 확인할 수 있다.

---

### yq로 Deployment의 Replica 설정만 추출하기

WordPress Chart는 여러 Kubernetes 리소스를 생성할 수 있다.

따라서 `helm get manifest`를 실행하면 상당히 많은 YAML이 출력될 수 있다.

이때 yq를 활용하면 필요한 부분만 추출할 수 있다.

예를 들어 Revision 1의 Deployment Replica 수량만 조회한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 1 |
  yq '
    select(.kind == "Deployment")
    | .spec.replicas
  '
```

출력 예시:

```text
1
```

Revision 2를 확인한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 2 |
  yq '
    select(.kind == "Deployment")
    | .spec.replicas
  '
```

출력 예시:

```text
3
```

Revision 3도 확인한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 3 |
  yq '
    select(.kind == "Deployment")
    | .spec.replicas
  '
```

출력 예시:

```text
1
```

이 예제에서는 WordPress Deployment 하나만 조회된다고 가정한다.

Chart에 여러 Deployment가 포함되어 있다면 `.metadata.name` 등을 이용해 대상 리소스를 추가로 필터링해야 한다.

이러한 방법을 사용하면 Helm Revision별 Kubernetes 리소스의 차이를 구조적으로 분석할 수 있다.

---

### Rollback 이후 실제 Deployment 확인하기

지금까지 Helm에 저장된 Values와 Manifest를 확인했다.

하지만 여기서 끝내서는 안 된다.

Helm이 기억하는 설정과 Kubernetes에서 실제 실행 중인 상태는 서로 다를 수 있기 때문이다.

따라서 실제 Deployment를 조회해야 한다.

```bash
kubectl get deployments \
  -n wordpress-lab
```

정상적으로 반영되었다면 다음과 같은 결과가 나타날 수 있다.

```text
NAME                   READY   UP-TO-DATE   AVAILABLE
my-release-wordpress   1/1     1            1
```

이전에는 다음과 같았다.

```text
READY
3/3
```

Rollback 이후에는 다음과 같이 변경되었다.

```text
READY
1/1
```

WordPress Pod도 확인한다.

```bash
kubectl get pods \
  -n wordpress-lab
```

출력 예시:

```text
NAME                                    READY   STATUS
my-release-wordpress-xxxxxxxxxx-aaaaa  1/1     Running
my-release-mariadb-0                    1/1     Running
```

WordPress Pod가 1개로 줄어든 것을 확인할 수 있다.

여기서 Helm과 Kubernetes의 역할을 구분해야 한다.

Helm은 Deployment의 `spec.replicas`를 이전 설정으로 변경한다.

실제 Pod 수량을 줄이는 작업은 Kubernetes의 Deployment Controller와 ReplicaSet이 수행한다.

---

### Helm Rollback과 Kubernetes Controller의 관계

Helm Rollback이 실행되면 Kubernetes 리소스에는 어떤 변화가 발생할까?

먼저 Rollback 대상 Revision에 저장된 Kubernetes Manifest가 사용된다.

이 Manifest에는 다음과 같은 설정이 포함되어 있다.

```yaml
spec:
  replicas: 1
```

Helm은 Kubernetes API Server에 변경 요청을 전달한다.

Kubernetes Deployment Controller는 원하는 Replica 수량이 1개라는 사실을 확인한다.

기존 Replica가 3개라면 ReplicaSet을 통해 Pod 수량을 조정한다.

```mermaid
flowchart TD
    A["helm rollback my-release 1"] --> B["Revision 1 Manifest 조회"]

    B --> C["spec.replicas: 1"]

    C --> D["Kubernetes API Server"]

    D --> E["Deployment 변경"]

    E --> F["Deployment Controller"]

    F --> G["ReplicaSet"]

    G --> H["Pod 수량 3개에서 1개로 조정"]
```

이처럼 Helm이 직접 Pod를 삭제하거나 실행하는 것은 아니다.

Helm은 Kubernetes 리소스의 원하는 상태를 변경한다.

Kubernetes Controller가 실제 상태를 원하는 상태에 맞춰 조정한다.

이것은 Helm Upgrade와 Rollback에 공통으로 적용되는 중요한 원리이다.

---

### Rollback이 항상 새로운 Pod를 생성하는 것은 아니다

Helm Rollback을 실행하면 모든 Pod가 새롭게 생성된다고 생각할 수 있다.

하지만 실제 동작은 변경되는 Kubernetes 필드에 따라 달라진다.

예를 들어 이번 예제에서는 다음 값만 변경했다.

```yaml
spec:
  replicas: 3
```

Rollback 이후에는 다음과 같이 변경된다.

```yaml
spec:
  replicas: 1
```

이 경우 Deployment의 Pod Template은 변경되지 않았다.

따라서 기존 ReplicaSet을 그대로 사용하면서 Pod 수량만 감소할 수 있다.

반면 다음과 같이 컨테이너 이미지가 변경되는 Rollback이라면,

```yaml
containers:
  - name: wordpress
    image: wordpress:6.8
```

이전 Revision의 이미지가 다음과 같을 수 있다.

```yaml
containers:
  - name: wordpress
    image: wordpress:6.7
```

이 경우 Pod Template이 달라지므로 Deployment의 Rolling Update 과정에서 기존 ReplicaSet으로 전환하거나 새로운 Pod가 생성되는 등의 작업이 발생할 수 있다.

즉 Rollback의 실제 영향은 다음과 같이 구분할 수 있다.

| 변경 항목 | Kubernetes에서 발생할 수 있는 동작 |
|---|---|
| Replica 수량 | Pod 수량 증가 또는 감소 |
| Container Image | Pod 교체 및 Rolling Update |
| 환경 변수 | Pod Template 변경에 따른 Pod 교체 |
| Resource Requests | Pod Template 변경에 따른 Pod 교체 |
| Service Type | Service 네트워크 설정 변경 |
| ConfigMap 데이터 | ConfigMap 변경, 애플리케이션 반영 방식은 별도 |
| PVC 설정 | 필드의 변경 가능 여부와 스토리지 정책에 따라 동작 |

따라서 Rollback을 단순히 모든 Pod를 이전 버전으로 재시작하는 기능이라고 이해하면 안 된다.

**Rollback은 Kubernetes 리소스의 이전 구성을 적용하는 기능이며, 실제 변경 동작은 Kubernetes 리소스의 종류와 변경된 필드에 따라 결정된다.**

---

### Revision 2로 다시 Rollback하기

이번에는 Rollback을 한 번 더 수행해보자.

현재 Release 상태는 다음과 같다.

```text
Current Revision: 3
replicaCount: 1
```

이번에는 Revision 2의 설정으로 돌아가려고 한다.

Revision 2에서는 다음 값을 사용했다.

```yaml
replicaCount: 3
```

따라서 다음 명령어를 실행한다.

```bash
helm rollback my-release 2 \
  -n wordpress-lab
```

이 명령어는 현재 Revision 3을 Revision 2로 변경하는 것이 아니다.

Revision 2에 저장된 배포 구성을 기반으로 새로운 Revision을 생성한다.

따라서 새로운 Revision 번호는 4가 된다.

```mermaid
flowchart TD
    A["Revision 1"] --> B["replicaCount: 1"]
    C["Revision 2"] --> D["replicaCount: 3"]
    E["Revision 3"] --> F["replicaCount: 1"]

    E --> G["Rollback to Revision 2"]
    C --> G

    G --> H["Revision 4"]
    H --> I["replicaCount: 3"]
```

이처럼 Helm은 이전에 적용했던 Revision을 다시 사용할 수 있다.

단, 해당 Revision의 이력이 Release Storage에 남아 있어야 한다.

---

### 두 번째 Rollback 결과 확인하기

Rollback 이후 Release 이력을 확인한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS       DESCRIPTION
1          superseded   Initial install
2          superseded   Upgrade complete
3          superseded   Rolled back to 1
4          deployed     Rolled back to 2
```

이제 현재 Revision은 4이다.

각 Revision의 설정은 다음과 같다.

| Revision | 작업 | replicaCount |
|---|---|---:|
| 1 | Install | 1 |
| 2 | Upgrade | 3 |
| 3 | Rollback to 1 | 1 |
| 4 | Rollback to 2 | 3 |

현재 Revision 4의 Values를 확인한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 4 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력:

```text
3
```

Kubernetes Deployment도 확인한다.

```bash
kubectl get deployments \
  -n wordpress-lab
```

WordPress를 여러 Replica로 실행할 수 있는 스토리지와 실행 환경이 구성되어 있다면 다음과 같은 결과가 나타날 수 있다.

```text
NAME                   READY   UP-TO-DATE   AVAILABLE
my-release-wordpress   3/3     3            3
```

이렇게 Revision 2의 설정으로 다시 돌아갈 수 있다.

---

### Rollback을 여러 번 수행하면 어떻게 될까?

이번에는 현재 Revision 4에서 Revision 3으로 돌아간다고 가정하자.

```bash
helm rollback my-release 3 \
  -n wordpress-lab
```

Revision 3은 Replica 수량 1개를 사용했다.

따라서 새로운 Revision 5는 해당 배포 구성을 기반으로 생성된다.

```text
Revision 1: replicaCount = 1
Revision 2: replicaCount = 3
Revision 3: replicaCount = 1
Revision 4: replicaCount = 3
Revision 5: replicaCount = 1
```

이를 그래프로 표현하면 다음과 같다.

```mermaid
flowchart LR
    A["R1: 1 Pod"] --> B["R2: 3 Pods"]
    B --> C["R3: 1 Pod"]
    C --> D["R4: 3 Pods"]
    D --> E["R5: 1 Pod"]
```

여기서 중요한 점은 Revision 번호와 Replica 수량이 서로 다른 개념이라는 것이다.

Revision은 작업 이력이다.

Replica 수량은 Kubernetes Deployment의 설정이다.

따라서 Revision이 증가한다고 해서 Replica 수량도 반드시 증가하는 것은 아니다.

또한 Rollback이 항상 직전 Revision으로만 돌아가는 기능도 아니다.

과거에 저장된 특정 Revision을 지정하여 복구할 수 있다.

---

### Helm Release 정보를 Kubernetes Secret으로 관리하는 원리

Helm이 과거 Revision을 복구할 수 있는 이유는 Release의 변경 이력을 저장하고 있기 때문이다.

Helm 3 이후에는 기본적으로 Kubernetes Secret을 Release Storage로 사용한다.

Release Secret에는 일반적으로 다음과 같은 정보가 포함된다.

- Release 이름
- Namespace
- Revision
- Chart 정보
- Values
- 렌더링된 Kubernetes Manifest
- Release 상태
- Hook 정보
- 배포 관련 메타데이터

Release Revision이 증가할 때마다 새로운 Release 정보가 저장된다.

예를 들어 Revision 4까지 생성되었다면 다음과 같은 Secret이 존재할 수 있다.

```text
wordpress-lab Namespace
│
├── sh.helm.release.v1.my-release.v1
│   └── Revision 1
│
├── sh.helm.release.v1.my-release.v2
│   └── Revision 2
│
├── sh.helm.release.v1.my-release.v3
│   └── Revision 3
│
└── sh.helm.release.v1.my-release.v4
    └── Revision 4
```

여기서 마지막 `v1`, `v2`, `v3`, `v4`는 Revision 번호를 의미한다.

Helm은 이러한 데이터를 기반으로 과거 Revision의 배포 구성을 확인할 수 있다.

---

### Kubernetes에서 Helm Release Secret 확인하기

실제로 Release Secret을 확인해보자.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm,name=my-release
```

출력 예시:

```text
NAME                                TYPE
sh.helm.release.v1.my-release.v1    helm.sh/release.v1
sh.helm.release.v1.my-release.v2    helm.sh/release.v1
sh.helm.release.v1.my-release.v3    helm.sh/release.v1
sh.helm.release.v1.my-release.v4    helm.sh/release.v1
```

이러한 결과를 통해 Helm이 Revision별 이력을 저장한다는 것을 확인할 수 있다.

각 Secret의 상태를 확인할 수도 있다.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm,name=my-release \
  -o yaml
```

각 Secret에는 다음과 같은 Label이 포함될 수 있다.

```yaml
metadata:
  labels:
    name: my-release
    owner: helm
    status: deployed
    version: "4"
```

여기서 `version: "4"`는 Helm Release Revision이다.

Chart Version이나 애플리케이션 버전이 아니다.

다만 저장된 Revision 이력은 보존 개수 설정에 따라 정리될 수 있다.

따라서 Helm Secret이 모든 과거 Revision을 영구적으로 보관하는 것으로 이해해서는 안 된다.

---

### Rollback은 과거 Secret을 현재 Secret으로 교체하는 작업일까?

Rollback의 동작을 이해할 때 자주 혼동하는 부분이 있다.

예를 들어 현재 Revision 2에서 Revision 1로 Rollback한다고 가정하자.

이때 Helm이 Revision 2의 Secret을 삭제하고 Revision 1의 Secret을 다시 현재 상태로 사용하는 것은 아니다.

일반적인 Rollback 과정은 다음과 같이 이해할 수 있다.

```mermaid
flowchart TD
    A["현재 Release Revision 2"] --> B["helm rollback my-release 1"]

    B --> C["Revision 1 정보 조회"]

    C --> D["이전 Manifest 및 설정 복원"]

    D --> E["Kubernetes 리소스 변경"]

    E --> F["새로운 Release Revision 3"]

    F --> G["Release Storage에 Revision 3 기록"]
```

즉 Helm은 과거 Revision의 정보를 참조하여 새로운 Release 상태를 생성한다.

이렇게 하는 이유는 Rollback 작업 자체를 변경 이력으로 관리하기 위해서이다.

만약 Rollback할 때마다 Revision 번호를 과거로 되돌린다면 어떤 시점에 어떤 작업을 수행했는지 추적하기 어려워진다.

따라서 Helm은 Rollback도 새로운 변경 이력으로 기록한다.

---

### Helm Rollback에 사용할 수 있는 주요 옵션

Helm Rollback은 단순히 이전 Revision을 지정하는 것 외에도 다양한 옵션을 제공한다.

전체 옵션은 다음 명령어로 확인할 수 있다.

```bash
helm rollback --help
```

대표적인 옵션은 다음과 같다.

| 옵션 | 주요 기능 |
|---|---|
| `-n`, `--namespace` | 대상 Namespace 지정 |
| `--dry-run` | Rollback 모의 실행 |
| `--wait` | Kubernetes 리소스의 준비 상태 확인 |
| `--timeout` | Kubernetes 작업에 대한 제한 시간 설정 |
| `--wait-for-jobs` | Job 완료까지 대기 |
| `--cleanup-on-fail` | Rollback 실패 시 새롭게 생성한 일부 리소스 정리 |
| `--no-hooks` | Rollback Hook 실행 생략 |
| `--history-max` | 저장할 Release Revision 이력 개수 제한 |
| `--description` | Rollback 설명 지정 |

Helm 4에서는 `--dry-run=client`, `--dry-run=server`처럼 Dry Run 유형을 지정할 수 있다.

또한 `--wait`는 `watcher`, `legacy`, `hookOnly` 등의 전략을 지원한다.

Helm 3에서는 일부 옵션의 이름이나 동작이 다르므로 실제 사용하는 버전의 `--help`를 확인하는 것이 좋다.

---

### --wait 옵션을 이용한 Rollback

Rollback 명령어가 성공했다고 해서 모든 Pod가 즉시 Ready 상태가 되는 것은 아니다.

예를 들어 Revision 2에서 Revision 1로 Rollback한다고 가정하자.

Helm은 Deployment의 Replica 수량을 변경한다.

하지만 Kubernetes가 실제 Pod 수량을 조정하는 데는 시간이 필요할 수 있다.

이러한 상황에서 `--wait` 옵션을 사용할 수 있다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab \
  --wait \
  --timeout 5m
```

이 명령어는 Rollback을 수행한 후 관련 리소스의 준비 상태를 확인한다.

`--timeout 5m`은 Kubernetes 작업에 대한 제한 시간을 지정한다.

다만 `--wait`가 성공하더라도 애플리케이션의 모든 기능이 정상적으로 동작한다고 보장되는 것은 아니다.

예를 들어 Spring Boot 애플리케이션의 Pod가 Ready 상태이더라도 실제 결제 API가 외부 시스템과 정상적으로 통신하지 못할 수 있다.

따라서 실무에서는 Kubernetes 리소스의 준비 상태와 애플리케이션의 기능적 정상 상태를 구분해야 한다.

---

### Helm Rollback 실패 시 확인할 사항

Rollback은 이전에 정상적으로 동작하던 설정을 다시 적용하는 기능이지만 항상 성공하는 것은 아니다.

대표적인 실패 원인은 다음과 같다.

#### 1. Rollback 대상 Revision이 존재하지 않는 경우

예를 들어 다음 명령어를 실행했다고 가정하자.

```bash
helm rollback my-release 100 \
  -n wordpress-lab
```

그런데 Revision 100이 존재하지 않는다면 Rollback을 수행할 수 없다.

따라서 먼저 다음 명령어로 이력을 확인해야 한다.

```bash
helm history my-release \
  -n wordpress-lab
```

저장된 Revision을 확인한 후 적절한 번호를 선택해야 한다.

#### 2. 이전 컨테이너 이미지를 사용할 수 없는 경우

Rollback 대상 Revision에서 과거의 컨테이너 이미지를 사용하고 있을 수 있다.

예를 들어 다음 이미지가 있다고 가정하자.

```yaml
image: example/payment-service:1.0.0
```

하지만 해당 이미지가 Container Registry에서 삭제되었다면 Kubernetes가 이미지를 다운로드하지 못할 수 있다.

이 경우 Pod는 `ImagePullBackOff` 상태가 될 수 있다.

따라서 Rollback을 안정적으로 수행하려면 과거에 사용한 컨테이너 이미지도 일정 기간 보존하는 정책이 필요하다.

#### 3. Kubernetes API에서 변경을 허용하지 않는 경우

Kubernetes의 모든 리소스 필드가 자유롭게 변경되는 것은 아니다.

일부 필드는 생성 후 변경할 수 없도록 제한된다.

따라서 Rollback 대상 Manifest가 현재 Kubernetes 리소스와 호환되지 않으면 변경 요청이 거부될 수 있다.

이러한 상황에서는 어떤 필드가 변경되었는지 확인하고, 별도의 마이그레이션이나 리소스 교체 전략을 검토해야 한다.

#### 4. PVC와 스토리지 문제가 발생하는 경우

Rollback 대상 Revision의 스토리지 설정이 현재 환경과 맞지 않을 수 있다.

예를 들어 이전 Revision에서 사용하던 PVC가 이미 삭제되었거나 StorageClass가 변경되었다면 Rollback 이후 Pod가 정상적으로 실행되지 않을 수 있다.

특히 데이터베이스처럼 영속적인 데이터를 저장하는 시스템에서는 주의해야 한다.

#### 5. Kubernetes 리소스가 부족한 경우

Rollback 대상 Revision에서 더 많은 Replica를 사용한다면 클러스터의 CPU와 Memory가 부족할 수 있다.

예를 들어 현재 Replica 1개에서 과거 Replica 5개로 복구하는 상황이다.

이 경우 Scheduler가 필요한 Pod를 배치하지 못할 수 있다.

---

### Helm Rollback은 데이터베이스도 이전 상태로 되돌릴까?

Helm Rollback을 사용할 때 가장 중요한 주의사항 중 하나이다.

**Helm Rollback은 Kubernetes 리소스의 배포 구성을 복구하는 기능이지 애플리케이션의 모든 데이터를 과거 시점으로 되돌리는 기능이 아니다.**

예를 들어 Spring Boot 애플리케이션에서 데이터베이스 스키마를 변경했다고 가정하자.

Revision 1에서는 다음과 같은 테이블 구조를 사용했다.

```sql
CREATE TABLE payments (
    id BIGINT PRIMARY KEY,
    amount DECIMAL(15, 2)
);
```

이후 Revision 2를 배포하면서 컬럼을 추가했다.

```sql
ALTER TABLE payments
ADD COLUMN payment_status VARCHAR(30);
```

그런데 Revision 2에서 애플리케이션 오류가 발생하여 Revision 1로 Rollback한다고 가정하자.

```bash
helm rollback payment-service 1
```

이 명령어는 Helm에서 관리하는 Kubernetes 리소스의 구성을 이전 Revision으로 되돌릴 수 있다.

하지만 다음 SQL을 자동으로 실행하지는 않는다.

```sql
ALTER TABLE payments
DROP COLUMN payment_status;
```

즉 Kubernetes 애플리케이션은 이전 버전으로 돌아갔지만 데이터베이스는 새로운 스키마를 유지할 수 있다.

```mermaid
flowchart TD
    A["Revision 2 배포"] --> B["애플리케이션 버전 변경"]
    A --> C["DB 스키마 변경"]

    B --> D["애플리케이션 오류"]
    D --> E["Helm Rollback"]

    E --> F["애플리케이션 배포 구성 복구"]

    C --> G["DB 스키마는 그대로 유지"]

    F --> H["이전 애플리케이션 + 변경된 DB 스키마"]
    G --> H
```

이러한 문제를 방지하려면 데이터베이스 스키마 변경을 이전 애플리케이션과 호환되도록 설계하는 것이 중요하다.

대표적으로 Expand-Contract 방식의 마이그레이션 전략을 고려할 수 있다.

예를 들어 새로운 컬럼을 추가하더라도 기존 애플리케이션이 정상적으로 동작하도록 유지한다.

이후 모든 애플리케이션이 새로운 스키마를 사용하도록 전환한 후 불필요한 컬럼을 제거하는 방식이다.

이러한 전략은 Helm Rollback이 발생하더라도 애플리케이션과 데이터베이스 사이의 호환성 문제를 줄이는 데 도움이 된다.

---

### WordPress Rollback에서 주의해야 할 스토리지 문제

WordPress는 단순한 Stateless 애플리케이션이 아니다.

게시글과 사용자 정보는 데이터베이스에 저장되며, 업로드 파일이나 플러그인 등의 데이터는 파일 시스템에 저장될 수 있다.

따라서 WordPress의 Replica를 1개에서 3개로 증가시키는 경우 스토리지 구성을 함께 고려해야 한다.

특히 Bitnami WordPress Chart에서는 여러 Replica를 사용하는 경우 `ReadWriteMany`를 지원하는 스토리지 구성이 필요하다고 안내한다.

예를 들어 다음과 같은 설정을 사용할 수 있다.

```yaml
replicaCount: 3

persistence:
  enabled: true
  accessModes:
    - ReadWriteMany
```

이 설정은 실제 스토리지가 `ReadWriteMany`를 지원할 때 사용할 수 있다.

기존 PVC가 `ReadWriteOnce`로 생성되어 있다면 단순히 Values만 변경한다고 PVC의 접근 모드가 자유롭게 변경되는 것은 아니다.

따라서 기존 PVC와 스토리지 정책을 확인해야 한다.

특히 Rollback을 통해 Replica를 다시 3개로 증가시키는 경우 이러한 문제가 재발할 수 있다.

즉 Rollback으로 과거의 설정을 복구할 수 있다고 해서 그 설정이 현재 클러스터 환경에서도 정상적으로 동작한다고 보장되지는 않는다.

---

### Rollback 이전에 변경 사항 비교하기

실무에서는 Rollback 대상 Revision의 설정을 확인한 후 작업을 수행하는 것이 좋다.

예를 들어 현재 Revision이 4이고 Revision 1로 돌아간다고 가정하자.

먼저 현재 Manifest를 저장한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 4 \
  > revision-4.yaml
```

이전 Revision의 Manifest도 저장한다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 1 \
  > revision-1.yaml
```

이제 두 파일을 비교한다.

```bash
diff -u revision-4.yaml revision-1.yaml
```

출력 예시:

```diff
 spec:
-  replicas: 3
+  replicas: 1
```

이렇게 하면 Rollback 이후 어떤 Kubernetes 설정이 변경될지 예상할 수 있다.

단, Manifest에는 Secret 데이터가 포함될 수 있으므로 결과 파일을 보관하거나 공유할 때 주의해야 한다.

실제 배포된 Kubernetes 리소스에는 Helm 외부에서 직접 수정한 설정이 존재할 수도 있다.

따라서 중요한 Rollback에서는 Helm Manifest뿐 아니라 현재 클러스터의 실제 리소스 상태도 함께 확인해야 한다.

---

### Helm Diff로 Revision 비교하기

Helm Diff 플러그인을 설치했다면 더 간단하게 Revision의 차이를 확인할 수 있다.

예를 들어 Revision 1과 Revision 2를 비교한다.

```bash
helm diff revision my-release 1 2 \
  -n wordpress-lab
```

출력 예시:

```diff
 spec:
-  replicas: 1
+  replicas: 3
```

이번에는 Revision 2와 Revision 3을 비교한다.

```bash
helm diff revision my-release 2 3 \
  -n wordpress-lab
```

출력 예시:

```diff
 spec:
-  replicas: 3
+  replicas: 1
```

이렇게 하면 Upgrade와 Rollback 과정에서 변경된 Kubernetes Manifest를 비교할 수 있다.

다만 Helm Diff는 별도 플러그인이므로 사전에 설치되어 있어야 한다.

설치된 플러그인은 다음 명령어로 확인한다.

```bash
helm plugin list
```

또한 Helm Diff가 보여주는 것은 주로 Release에 저장된 Manifest의 차이이다.

실제 클러스터에서 Helm 외부의 변경 작업이 발생했는지까지 모든 상황을 자동으로 판단하는 것은 아니다.

---

### Helm History는 모든 Revision을 영구적으로 저장할까?

Helm은 Release Revision을 기록하지만 모든 이력을 영구적으로 저장한다고 보장하지 않는다.

Helm에는 저장할 Release Revision의 개수를 제한하는 설정이 존재한다.

대표적으로 Rollback 명령어에서는 `--history-max` 옵션을 사용할 수 있다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab \
  --history-max 20
```

이 옵션은 해당 Rollback 작업에서 보존할 Release 이력 개수의 제한을 지정한다.

Helm Rollback의 일반적인 기본 보존 제한은 10개이며, `0`을 지정하면 해당 옵션의 이력 개수 제한을 두지 않는다.

반면 다음 명령어의 `--max`는 이미 저장된 이력을 화면에 최대 몇 개까지 출력할지 결정하는 옵션이다.

```bash
helm history my-release \
  -n wordpress-lab \
  --max 20
```

이 두 옵션은 서로 다르다.

| 옵션 | 역할 |
|---|---|
| `helm history --max` | 조회할 Revision 목록의 최대 개수 |
| `helm rollback --history-max` | 작업 시 보존할 Release 이력의 최대 개수 |

따라서 과거 Revision으로 Rollback하려면 먼저 해당 Revision이 Release Storage에 실제로 남아 있는지 확인해야 한다.

---

### Helm Rollback 이후 반드시 확인해야 할 사항

Rollback 명령어가 성공했다면 다음 항목을 순서대로 확인하는 것이 좋다.

#### 1. Release Revision 확인

```bash
helm list -n wordpress-lab
```

현재 Revision이 증가했는지 확인한다.

#### 2. Release History 확인

```bash
helm history my-release \
  -n wordpress-lab
```

Rollback 대상 Revision과 새롭게 생성된 Revision을 확인한다.

#### 3. Values 확인

```bash
helm get values my-release \
  -n wordpress-lab \
  --all \
  -o yaml
```

현재 적용된 Values를 확인한다.

#### 4. Manifest 확인

```bash
helm get manifest my-release \
  -n wordpress-lab
```

이전 Revision의 Kubernetes Manifest가 적용되었는지 확인한다.

#### 5. Deployment 상태 확인

```bash
kubectl get deployments \
  -n wordpress-lab
```

원하는 Replica 수량이 적용되었는지 확인한다.

#### 6. Pod 상태 확인

```bash
kubectl get pods \
  -n wordpress-lab
```

Pod가 정상적으로 실행되고 Ready 상태인지 확인한다.

#### 7. Pod 이벤트 확인

```bash
kubectl get events \
  -n wordpress-lab \
  --sort-by=.metadata.creationTimestamp
```

Pod 생성, 이미지 다운로드, 스토리지 마운트 등의 오류가 발생했는지 확인한다.

#### 8. 애플리케이션 로그 확인

```bash
kubectl logs deployment/my-release-wordpress \
  -n wordpress-lab \
  --tail=100
```

애플리케이션 실행 과정에서 오류가 발생했는지 확인한다.

실제 Deployment 이름은 Chart에 따라 달라질 수 있다.

#### 9. Service 접근 확인

```bash
kubectl get services \
  -n wordpress-lab
```

서비스의 네트워크 설정이 정상적으로 유지되고 있는지 확인한다.

#### 10. 애플리케이션 기능 확인

마지막으로 실제 HTTP 요청을 통해 애플리케이션이 정상적으로 동작하는지 확인해야 한다.

이는 Helm이나 Kubernetes의 배포 상태만으로는 확인할 수 없는 영역이다.

---

### 실무에서 Helm Rollback을 활용하는 10가지 상황

Helm Rollback은 다양한 운영 상황에서 활용할 수 있다.

| 상황 | Rollback 활용 방법 | 추가 확인 사항 |
|---|---|---|
| 1. 신규 배포 후 API 오류 | 이전 애플리케이션 버전으로 복구 | API 호환성, DB 스키마 |
| 2. Replica 증가 후 장애 | 이전 Replica 설정으로 복구 | CPU, Memory, 스토리지 |
| 3. 환경 변수 설정 오류 | 이전 Values로 복구 | Secret, ConfigMap |
| 4. 컨테이너 이미지 문제 | 기존 이미지 설정으로 복구 | 이미지 보존 여부 |
| 5. Resource Limits 오류 | 이전 Resource 설정으로 복구 | OOMKilled, CPU Throttling |
| 6. Service 설정 오류 | 이전 Service 구성으로 복구 | 네트워크 연결 |
| 7. Ingress 변경 장애 | 이전 라우팅 설정으로 복구 | DNS, TLS, Ingress Controller |
| 8. Chart Version 변경 문제 | 이전 Chart 구성으로 복구 | Kubernetes API 호환성 |
| 9. 배포 정책 변경 오류 | 이전 Deployment 설정으로 복구 | Rolling Update, Probe |
| 10. 설정 변경 범위가 예상보다 큰 경우 | 검증된 Revision으로 복구 | Manifest Diff 및 배포 이력 |

이러한 상황에서 Rollback은 빠른 복구를 위한 중요한 수단이다.

하지만 Rollback 가능 여부를 배포 당시에 처음 확인하는 것은 적절하지 않다.

실제 운영 환경에서는 사전에 다음 사항을 준비하는 것이 좋다.

**첫째, 과거 컨테이너 이미지를 일정 기간 보존해야 한다.**

과거 Chart와 Manifest가 저장되어 있어도 이미지가 삭제되었다면 정상적인 복구가 어려울 수 있다.

**둘째, 데이터베이스 스키마의 하위 호환성을 고려해야 한다.**

이전 애플리케이션이 새로운 데이터베이스 스키마에서도 동작할 수 있도록 설계하는 것이 중요하다.

**셋째, Release Revision의 보존 정책을 관리해야 한다.**

필요한 이전 Revision이 이미 삭제되었다면 Helm Rollback을 사용할 수 없다.

**넷째, Kubernetes 리소스의 상태와 실제 애플리케이션의 정상 동작을 구분해야 한다.**

Pod가 Ready 상태여도 외부 API 연결이나 데이터 처리에서 문제가 발생할 수 있다.

**다섯째, Helm에서 관리하지 않는 외부 리소스의 변경은 별도 복구 절차를 준비해야 한다.**

예를 들어 데이터베이스, 메시지 큐, 외부 스토리지 등의 데이터는 Helm Rollback만으로 복구되지 않는다.

이러한 사항을 사전에 준비하면 장애 발생 시 Rollback의 성공 가능성을 높일 수 있다.

---

### Helm Upgrade와 Rollback을 함께 사용하는 운영 전략

Helm을 실무에서 사용할 때는 Upgrade와 Rollback을 독립적인 기능으로만 생각하지 않는 것이 좋다.

두 기능은 하나의 배포 관리 흐름 안에서 연결된다.

예를 들어 다음과 같은 배포 전략을 사용할 수 있다.

```mermaid
flowchart TD
    A["현재 안정적인 Release"] --> B["새로운 Chart 및 Values 준비"]

    B --> C["Manifest 검증"]
    C --> D["Helm Diff 확인"]

    D --> E["Helm Upgrade"]

    E --> F["Kubernetes 상태 확인"]

    F --> G{"애플리케이션 정상?"}

    G -->|"Yes"| H["새 Revision 유지"]

    G -->|"No"| I["이전 Revision 확인"]

    I --> J["Helm Rollback"]

    J --> K["Kubernetes 리소스 복구"]

    K --> L["애플리케이션 정상 여부 재검증"]
```

이러한 방식은 단순한 명령어 실행보다 더 안정적인 배포 절차를 구성하는 데 도움이 된다.

대표적인 배포 절차는 다음과 같다.

| 단계 | 작업 |
|---|---|
| 1 | 현재 Release Revision 확인 |
| 2 | 신규 Chart 및 Values 준비 |
| 3 | Template Rendering 검증 |
| 4 | Helm Diff로 변경 사항 확인 |
| 5 | Helm Upgrade 수행 |
| 6 | Kubernetes 리소스 상태 확인 |
| 7 | 애플리케이션 기능 검증 |
| 8 | 장애 발생 시 이전 Revision 확인 |
| 9 | Helm Rollback 수행 |
| 10 | 복구된 애플리케이션 정상 여부 검증 |

특히 CI/CD 환경에서는 이러한 흐름을 자동화할 수 있다.

다만 장애를 자동으로 탐지하여 Rollback하는 시스템을 구성하려면 단순히 Helm 명령어만 연결하는 것으로는 부족하다.

애플리케이션의 Health Check, 오류율, 응답 시간, 외부 의존성 상태 등을 함께 고려해야 한다.

예를 들어 Spring Boot 기반 결제 서비스라면 Pod가 정상적으로 실행된다는 이유만으로 배포 성공을 판단해서는 안 된다.

실제 결제 요청, 구독 상태 변경, Webhook 처리 등 핵심 비즈니스 흐름이 정상적으로 동작하는지를 검증해야 한다.

이러한 검증을 통과하지 못하면 이전 Release로 되돌리는 방식을 고려할 수 있다.

---

### Helm Rollback 전체 실습 명령어 정리

지금까지의 내용을 하나의 흐름으로 정리해보자.

먼저 현재 Release를 확인한다.

```bash
helm list -n wordpress-lab
```

Release 변경 이력을 확인한다.

```bash
helm history my-release \
  -n wordpress-lab
```

현재 Deployment의 Replica 수량을 확인한다.

```bash
kubectl get deployments \
  -n wordpress-lab
```

Helm 4를 사용하는 경우 Revision 1로 Rollback하기 전에 Dry Run을 수행한다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab \
  --dry-run=client
```

실제 Rollback을 실행한다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab \
  --wait \
  --timeout 5m
```

Rollback 이후 새로운 Revision을 확인한다.

```bash
helm history my-release \
  -n wordpress-lab
```

Revision 3의 Replica 설정을 확인한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 3 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력:

```text
1
```

실제 Deployment 상태를 확인한다.

```bash
kubectl get deployments \
  -n wordpress-lab
```

이제 다시 Revision 2로 Rollback한다.

```bash
helm rollback my-release 2 \
  -n wordpress-lab
```

새로운 Revision을 확인한다.

```bash
helm history my-release \
  -n wordpress-lab
```

Revision 4의 Replica 설정을 확인한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 4 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력:

```text
3
```

필요하다면 Revision별 Manifest를 비교한다.

```bash
helm diff revision my-release 3 4 \
  -n wordpress-lab
```

최종적으로 Kubernetes Pod 상태를 확인한다.

```bash
kubectl get pods \
  -n wordpress-lab
```

이렇게 하면 Install, Upgrade, Rollback을 통해 Release Revision이 어떻게 변경되는지 확인할 수 있다.

---

### 정리

Helm Rollback은 이미 설치된 Release를 이전 Revision의 배포 구성으로 되돌리기 위한 기능이다.

Helm은 Install과 Upgrade를 수행하면서 Release Revision을 관리한다.

각 Revision에는 배포에 사용한 Chart, Values, Manifest 등의 정보가 저장된다.

이러한 정보를 이용하여 Helm은 특정 Revision의 Kubernetes 리소스 구성을 복구할 수 있다.

기본적인 Rollback 명령어는 다음과 같다.

```bash
helm rollback <RELEASE_NAME> <REVISION>
```

예를 들어 `my-release`를 Revision 1로 되돌리려면 다음과 같이 작성한다.

```bash
helm rollback my-release 1 \
  -n wordpress-lab
```

여기서 중요한 점은 Rollback을 수행하더라도 Revision 번호가 이전 값으로 감소하지 않는다는 것이다.

예를 들어 다음과 같은 변경 이력이 있다고 가정하자.

| Revision | 작업 | Replica |
|---|---|---:|
| 1 | Install | 1 |
| 2 | Upgrade | 3 |
| 3 | Rollback to 1 | 1 |
| 4 | Rollback to 2 | 3 |

Revision 3은 Revision 1의 배포 구성을 기반으로 생성된다.

Revision 4는 Revision 2의 배포 구성을 기반으로 생성된다.

하지만 각 Revision은 새로운 변경 이력으로 관리된다.

이러한 방식으로 Helm은 배포 변경 이력을 유지하면서 과거 설정을 재사용할 수 있다.

Helm의 Release 정보는 기본적으로 Kubernetes Secret에 저장된다.

일반적인 Secret 이름은 다음과 같은 형태이다.

```text
sh.helm.release.v1.<release-name>.v<revision>
```

이러한 Release Storage를 기반으로 과거 Revision의 정보를 확인할 수 있다.

다음 명령어는 Release의 변경 이력을 조회한다.

```bash
helm history my-release \
  -n wordpress-lab
```

특정 Revision의 Values를 확인하려면 다음 명령어를 사용한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 1 \
  --all
```

특정 Revision의 Manifest는 다음 명령어로 확인할 수 있다.

```bash
helm get manifest my-release \
  -n wordpress-lab \
  --revision 1
```

이러한 명령어를 조합하면 Rollback이 어떤 설정을 복구했는지 분석할 수 있다.

이번에 사용한 주요 명령어를 다시 정리하면 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `helm rollback` | 특정 Revision으로 Rollback |
| `helm rollback --dry-run` | Rollback 모의 실행 |
| `helm rollback --wait` | 리소스 준비 상태 확인 |
| `helm rollback --timeout` | 작업 제한 시간 설정 |
| `helm history` | Release Revision 이력 조회 |
| `helm history --show-rollback-revision` | Rollback 대상 Revision 확인 |
| `helm list` | 설치된 Release 조회 |
| `helm get values` | Release 사용자 설정 조회 |
| `helm get values --all` | 기본값을 포함한 Values 조회 |
| `helm get values --revision` | 특정 Revision의 Values 조회 |
| `helm get manifest` | Release Manifest 조회 |
| `helm diff revision` | 두 Revision의 Manifest 비교 |
| `kubectl get deployments` | Deployment 상태 확인 |
| `kubectl get pods` | Pod 상태 확인 |
| `kubectl get secrets` | Release Storage 확인 |

다만 Rollback이 항상 모든 환경에서 성공하는 것은 아니다.

과거 Revision에 사용된 컨테이너 이미지가 삭제되었거나, 스토리지 설정이 변경되었거나, Kubernetes API에서 변경을 허용하지 않는 필드가 존재한다면 Rollback이 실패할 수 있다.

또한 데이터베이스의 스키마나 외부 시스템에 저장된 데이터는 Helm Rollback만으로 복구되지 않는다.

따라서 운영 환경에서는 과거 이미지 보존 정책, Release Revision 보존 정책, 데이터베이스 마이그레이션 전략, 애플리케이션 검증 절차를 함께 구성하는 것이 중요하다.

결국 Helm Rollback의 가장 중요한 가치는 단순히 이전 설정으로 돌아갈 수 있다는 사실만이 아니다.

**변경된 배포 설정을 Revision 단위로 추적하고, 문제가 발생했을 때 검증된 이전 구성을 다시 적용할 수 있도록 지원한다는 점**이다.

이를 통해 Kubernetes 애플리케이션의 배포 이력을 체계적으로 관리하고 장애 발생 시 복구 절차를 더욱 일관되게 수행할 수 있다.

#### 한 줄 요약

> Helm Rollback은 이전 Release Revision에 저장된 Chart와 Kubernetes 리소스 구성을 다시 적용하는 기능이다. Rollback을 실행하면 과거 Revision의 설정을 기반으로 새로운 Revision이 생성되며, Helm은 이 변경 이력을 기본적으로 Kubernetes Secret에 저장하여 추적하고 관리한다.

## Helm 차트 삭제

### Helm Uninstall 완벽 이해: Release 삭제, --keep-history, Rollback 복구 및 Kubernetes 리소스 정리

Helm은 Kubernetes 애플리케이션을 Chart라는 패키지로 설치하고, Release라는 단위로 관리하는 패키지 관리자이다.

Helm을 사용하면 애플리케이션 설치뿐 아니라 Upgrade, Rollback, Uninstall 등의 작업을 수행할 수 있다.

예를 들어 WordPress를 Kubernetes에 설치한다고 가정하자.

WordPress를 실행하기 위해서는 Deployment, Service, Secret, ConfigMap, PersistentVolumeClaim 등의 리소스가 필요할 수 있다.

MariaDB를 함께 사용한다면 StatefulSet과 데이터베이스 전용 Service, Secret, PVC 등도 추가된다.

이러한 리소스들은 모두 Kubernetes에서 독립적인 객체로 관리된다.

Helm을 사용하지 않는다면 애플리케이션을 제거할 때 관련 리소스를 하나씩 확인하고 삭제해야 할 수 있다.

하지만 Helm은 Chart를 통해 설치한 리소스들을 Release 단위로 관리하기 때문에 하나의 명령어로 애플리케이션 제거 작업을 수행할 수 있다.

```bash
helm uninstall my-release
```

이 명령어는 `my-release`라는 이름의 Helm Release를 제거한다.

그런데 여기서 중요한 질문이 있다.

**Helm Release를 삭제하면 Kubernetes에 생성된 모든 데이터와 리소스가 완전히 사라지는 것일까?**

또한 Release를 삭제한 이후에도 이전에 설치한 애플리케이션을 복구할 수 있을까?

이 질문을 이해하려면 Helm의 삭제 동작과 Release 이력 관리 방식을 알아야 한다.

특히 Helm은 `--keep-history` 옵션을 제공하는데, 이 옵션을 사용하면 Kubernetes 리소스를 제거하면서도 Release의 변경 이력을 보존할 수 있다.

이번에는 Helm Uninstall의 개념과 내부 동작, Release 이력 보존, Rollback을 통한 복구, 완전한 삭제 시 주의사항까지 자세히 살펴본다.

---

### Helm Uninstall이란?

Helm Uninstall은 기존에 설치한 Release를 Kubernetes 클러스터에서 제거하는 명령어이다.

기본적인 문법은 다음과 같다.

```bash
helm uninstall RELEASE_NAME [FLAGS]
```

여러 Release를 한 번에 삭제할 수도 있다.

```bash
helm uninstall RELEASE_NAME1 RELEASE_NAME2
```

각 요소의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm` | Helm CLI |
| `uninstall` | 기존 Release 삭제 |
| `RELEASE_NAME` | 삭제할 Release 이름 |
| `FLAGS` | 삭제 과정에서 적용할 추가 옵션 |

예를 들어 다음과 같이 WordPress를 설치했다고 가정하자.

```bash
helm install my-release bitnami/wordpress \
  --namespace wordpress-lab
```

Helm은 Chart와 Values를 바탕으로 여러 Kubernetes 리소스를 생성한다.

```mermaid
flowchart TD
    A["Helm Release: my-release"] --> B["WordPress Deployment"]
    A --> C["MariaDB StatefulSet"]
    A --> D["Service"]
    A --> E["Secret"]
    A --> F["ConfigMap"]
    A --> G["PersistentVolumeClaim"]

    B --> H["WordPress Pod"]
    C --> I["MariaDB Pod"]
```

이 상태에서 다음 명령어를 실행한다.

```bash
helm uninstall my-release \
  --namespace wordpress-lab
```

Helm은 해당 Release가 관리하는 Kubernetes 리소스를 삭제하도록 API Server에 요청한다.

Deployment와 StatefulSet 등이 삭제되면 Kubernetes Controller와 Garbage Collector에 의해 관련 Pod도 정리된다.

다만 실제 삭제 대상과 보존 여부는 리소스의 생성 방식, 소유 관계, 삭제 정책 등에 따라 달라질 수 있다.

따라서 Helm Uninstall은 **Release가 관리하는 애플리케이션 리소스를 제거하기 위한 기능**이라고 이해하는 것이 정확하다.

---

### Helm Delete와 Helm Uninstall의 차이

기존 Helm 사용 방법을 살펴보면 다음과 같은 명령어를 발견할 수 있다.

```bash
helm delete my-release
```

또는 다음과 같이 작성할 수도 있다.

```bash
helm uninstall my-release
```

두 명령어는 어떤 차이가 있을까?

Helm 2에서는 Release를 삭제할 때 `helm delete`를 사용했다.

Helm 3에서는 일반적인 패키지 관리자의 용어와 일관성을 맞추기 위해 명령어 이름을 `helm uninstall`로 변경했다.

하지만 기존 사용자와의 호환성을 위해 `delete`를 별칭으로 유지했다.

현재 Helm 4에서도 이러한 별칭을 사용할 수 있다.

대표적인 명령어는 다음과 같다.

```bash
helm uninstall my-release
```

```bash
helm delete my-release
```

```bash
helm del my-release
```

```bash
helm un my-release
```

이들은 모두 Release 제거를 수행하는 명령어이다.

| 명령어 | 역할 |
|---|---|
| `helm uninstall` | Release 제거를 위한 기본 명령어 |
| `helm delete` | Uninstall의 별칭 |
| `helm del` | Uninstall의 축약 별칭 |
| `helm un` | Uninstall의 축약 별칭 |

새로운 스크립트나 운영 자동화에서는 의미가 명확한 `helm uninstall`을 사용하는 것이 좋다.

공식 문서에서도 Release 제거를 위한 기본 명령어로 `helm uninstall`을 사용한다.

---

### Helm Uninstall이 필요한 이유

Kubernetes 애플리케이션은 일반적으로 하나의 리소스로 구성되지 않는다.

예를 들어 WordPress를 설치하면 다음과 같은 리소스가 생성될 수 있다.

```text
WordPress Application
│
├── Deployment
│   └── WordPress Pod
│
├── StatefulSet
│   └── MariaDB Pod
│
├── Service
│   ├── WordPress Service
│   └── MariaDB Service
│
├── Secret
│   ├── WordPress Credentials
│   └── MariaDB Credentials
│
├── ConfigMap
│
└── PersistentVolumeClaim
```

이러한 리소스를 모두 직접 삭제하려면 어떤 리소스가 해당 애플리케이션과 관련되어 있는지 파악해야 한다.

예를 들어 다음과 같은 명령어가 필요할 수 있다.

```bash
kubectl delete deployment my-release-wordpress \
  -n wordpress-lab
```

```bash
kubectl delete statefulset my-release-mariadb \
  -n wordpress-lab
```

```bash
kubectl delete service my-release-wordpress \
  -n wordpress-lab
```

```bash
kubectl delete service my-release-mariadb \
  -n wordpress-lab
```

이 외에도 Secret, ConfigMap, PVC 등을 확인해야 한다.

문제는 리소스를 하나라도 빠뜨릴 수 있다는 것이다.

예를 들어 Deployment만 삭제했다면 Service나 ConfigMap이 계속 남아 있을 수 있다.

또한 애플리케이션을 설치할 때 생성한 리소스를 모두 기억하고 있어야 한다.

Helm은 이러한 작업을 Release 단위로 관리한다.

```mermaid
flowchart TD
    A["helm uninstall my-release"] --> B["Helm Release 조회"]
    B --> C["Release Manifest 확인"]

    C --> D["Kubernetes API Server"]

    D --> E["Deployment 삭제"]
    D --> F["StatefulSet 삭제"]
    D --> G["Service 삭제"]
    D --> H["Secret 삭제"]
    D --> I["ConfigMap 삭제"]

    E --> J["관련 Pod 정리"]
    F --> J
```

Helm은 Release에 기록된 리소스 구성을 바탕으로 삭제 작업을 수행한다.

따라서 여러 Kubernetes 리소스를 하나의 애플리케이션 단위로 관리할 수 있다.

---

### Helm Uninstall의 주요 옵션

Helm Uninstall은 여러 가지 옵션을 제공한다.

전체 옵션을 확인하려면 다음 명령어를 사용한다.

```bash
helm uninstall --help
```

대표적인 옵션은 다음과 같다.

| 옵션 | 설명 |
|---|---|
| `-n`, `--namespace` | Release가 설치된 Namespace 지정 |
| `--keep-history` | 리소스를 삭제하되 Release 이력 보존 |
| `--dry-run` | 실제 삭제 없이 제거 작업 모의 실행 |
| `--wait` | 삭제 작업의 완료를 기다림 |
| `--timeout` | Kubernetes 작업의 제한 시간 지정 |
| `--cascade` | Kubernetes 종속 리소스 삭제 방식 지정 |
| `--no-hooks` | Uninstall Hook 실행 생략 |
| `--ignore-not-found` | Release가 없어도 성공으로 처리 |
| `--description` | Uninstall 작업에 설명 추가 |

이 중에서 중요한 옵션은 `--keep-history`이다.

일반적인 Uninstall과 `--keep-history`를 사용한 Uninstall은 Release 정보를 처리하는 방식이 다르다.

---

### 일반 Uninstall과 --keep-history의 차이

Helm은 기본적으로 Release를 제거하면서 Release의 변경 이력도 삭제한다.

반면 `--keep-history`를 사용하면 Kubernetes 리소스는 삭제하지만 Release 이력은 보존한다.

두 가지를 비교하면 다음과 같다.

| 구분 | 일반 Uninstall | `--keep-history` |
|---|---|---|
| Release 관리 리소스 삭제 | 수행 | 수행 |
| Deployment 삭제 | 일반적으로 수행 | 일반적으로 수행 |
| Service 삭제 | 일반적으로 수행 | 일반적으로 수행 |
| 애플리케이션 Secret 삭제 | 일반적으로 수행 | 일반적으로 수행 |
| Release History 보존 | 보존하지 않음 | 보존 |
| Release Secret | 기본적으로 삭제 | 보존 |
| Release 상태 | 기록 제거 | `uninstalled` |
| `helm history` 조회 | 불가능 | 가능 |
| Rollback 복구 | 기존 이력으로는 불가능 | 보존된 Revision을 활용할 수 있음 |

단, 표의 리소스 삭제는 Helm이 해당 리소스를 관리하고 있으며 별도의 보존 정책이 적용되지 않은 일반적인 상황을 의미한다.

PVC, PV, CRD 등 일부 리소스는 삭제 후에도 남을 수 있다.

`--keep-history`는 삭제할 Kubernetes 리소스의 종류를 바꾸는 옵션이 아니라 **Release 이력을 보존하는 옵션**이다.

두 동작을 그림으로 표현하면 다음과 같다.

```mermaid
flowchart TD
    A["Helm Release"] --> B{"Uninstall 방식"}

    B --> C["helm uninstall"]
    B --> D["helm uninstall --keep-history"]

    C --> E["관리 리소스 삭제"]
    C --> F["Release History 삭제"]

    D --> G["관리 리소스 삭제"]
    D --> H["Release History 보존"]

    H --> I["Revision 조회 가능"]
    I --> J["Rollback 복구 가능"]
```

---

### 실습 환경 확인하기

이번에는 WordPress를 설치하고 Upgrade한 상태에서 Uninstall을 진행한다고 가정하자.

기존 환경은 다음과 같다.

| 항목 | 설정 |
|---|---|
| Chart | WordPress |
| Release Name | `my-release` |
| Namespace | `wordpress-lab` |
| 현재 Revision | 2 |
| WordPress Replica | 3 |
| MariaDB | 사용 중 |

Revision별 설정은 다음과 같다.

**Revision 1**

```yaml
replicaCount: 1
```

**Revision 2**

```yaml
replicaCount: 3
```

현재 Release는 Revision 2이며 WordPress Pod 3개를 실행하도록 설정되어 있다.

실제 Pod 수량이 3개 모두 Ready 상태가 되려면 스토리지와 클러스터 자원이 적절하게 구성되어 있어야 한다.

이제 현재 상태를 확인한 뒤 삭제와 복구를 진행해보자.

---

### 현재 Helm Release 확인하기

먼저 설치되어 있는 Release를 조회한다.

```bash
helm list \
  -n wordpress-lab
```

출력 예시:

```text
NAME         NAMESPACE      REVISION   STATUS     CHART
my-release   wordpress-lab  2          deployed   wordpress-<version>
```

현재 Revision은 2이다.

Release 이름은 `my-release`이며 Namespace는 `wordpress-lab`이다.

실제 배포 중인 Release만 확인하려면 다음 명령어를 사용할 수도 있다.

```bash
helm list \
  -n wordpress-lab \
  --deployed
```

`--deployed`는 현재 배포 상태의 Release만 조회하는 옵션이다.

다음으로 Release의 변경 이력을 확인한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS       DESCRIPTION
1          superseded   Install complete
2          deployed     Upgrade complete
```

현재 Revision 2가 배포 중이고 Revision 1은 이전 이력으로 보존되어 있다.

이 두 Revision을 보존한 상태로 Release를 삭제해보자.

---

### Kubernetes에서 현재 실행 중인 리소스 확인하기

Release를 삭제하기 전에 실제 Kubernetes 리소스를 조회한다.

먼저 Deployment를 확인한다.

```bash
kubectl get deployments \
  -n wordpress-lab
```

출력 예시:

```text
NAME                   READY   UP-TO-DATE   AVAILABLE
my-release-wordpress   3/3     3            3
```

WordPress Deployment는 Replica 3개를 사용하고 있다.

Pod도 확인한다.

```bash
kubectl get pods \
  -n wordpress-lab
```

출력 예시:

```text
NAME                                    READY   STATUS
my-release-wordpress-xxxxxxxxxx-aaaaa  1/1     Running
my-release-wordpress-xxxxxxxxxx-bbbbb  1/1     Running
my-release-wordpress-xxxxxxxxxx-ccccc  1/1     Running
my-release-mariadb-0                    1/1     Running
```

WordPress Pod는 3개이며 MariaDB Pod는 1개이다.

Service도 확인한다.

```bash
kubectl get services \
  -n wordpress-lab
```

ConfigMap과 Secret도 확인한다.

```bash
kubectl get configmaps \
  -n wordpress-lab
```

```bash
kubectl get secrets \
  -n wordpress-lab
```

PVC도 확인한다.

```bash
kubectl get pvc \
  -n wordpress-lab
```

이처럼 다양한 Kubernetes 리소스가 존재하는 상태에서 Helm Uninstall을 수행할 예정이다.

---

### --keep-history를 사용하여 Release 삭제하기

먼저 Release의 변경 이력을 보존하면서 애플리케이션을 삭제해보자.

다음 명령어를 실행한다.

```bash
helm uninstall my-release \
  -n wordpress-lab \
  --keep-history
```

명령어를 분석하면 다음과 같다.

```text
helm uninstall my-release -n wordpress-lab --keep-history
│    │        │         │                  │
│    │        │         │                  └── Release 이력 보존
│    │        │         │
│    │        │         └── Namespace 지정
│    │        │
│    │        └── 삭제할 Release
│    │
│    └── Uninstall 실행
│
└── Helm CLI
```

정상적으로 수행되면 다음과 유사한 메시지가 출력된다.

```text
release "my-release" uninstalled
```

여기서 중요한 점은 두 가지이다.

첫 번째로 Helm이 관리하던 애플리케이션 리소스가 삭제 대상이 된다.

두 번째로 Release의 변경 이력은 보존된다.

즉 애플리케이션은 제거되지만 Helm에서 이전 배포에 대한 정보를 조회할 수 있다.

---

### Uninstall 이후 Kubernetes 리소스 확인하기

이제 Kubernetes 리소스를 다시 조회해보자.

```bash
kubectl get deployments \
  -n wordpress-lab
```

WordPress Deployment가 제거되었다면 해당 리소스가 조회되지 않는다.

Pod도 확인한다.

```bash
kubectl get pods \
  -n wordpress-lab
```

삭제 처리가 완료된 상태라면 WordPress와 MariaDB Pod가 더 이상 존재하지 않을 수 있다.

Service도 확인한다.

```bash
kubectl get services \
  -n wordpress-lab
```

WordPress와 MariaDB를 위해 생성되었던 Service가 삭제되었는지 확인한다.

ConfigMap도 확인한다.

```bash
kubectl get configmaps \
  -n wordpress-lab
```

애플리케이션 인증 정보 Secret도 삭제되었을 수 있다.

```bash
kubectl get secrets \
  -n wordpress-lab
```

다만 여기서는 Helm Release Secret이 남아 있다는 점이 중요하다.

또한 PVC와 PV 등 일부 리소스는 보존 정책에 따라 남을 수 있으므로 따로 확인해야 한다.

---

### Uninstall 이후 Helm List 확인하기

Release를 삭제했으므로 현재 배포된 Release 목록에서는 더 이상 나타나지 않아야 한다.

다음 명령어를 실행한다.

```bash
helm list \
  -n wordpress-lab \
  --deployed
```

`my-release`는 더 이상 배포 중인 Release가 아니므로 표시되지 않는다.

그런데 `--keep-history`를 사용했으므로 Release 정보 자체는 보존되어 있다.

삭제된 Release를 확인하려면 다음 명령어를 사용한다.

```bash
helm list \
  -n wordpress-lab \
  --uninstalled
```

출력 예시:

```text
NAME         NAMESPACE      REVISION   STATUS        CHART
my-release   wordpress-lab  2          uninstalled   wordpress-<version>
```

여기서 중요한 필드는 `STATUS`이다.

기존에는 다음 상태였다.

```text
STATUS: deployed
```

Uninstall 이후에는 다음 상태로 변경되었다.

```text
STATUS: uninstalled
```

즉 Helm은 애플리케이션이 제거되었다는 사실을 Release 정보에 기록한다.

Helm 4에서는 기본 `helm list`가 보존된 여러 상태의 Release를 표시할 수 있으므로, 삭제 여부를 확인할 때는 `--deployed`와 `--uninstalled`를 명시적으로 사용하는 것이 정확하다.

---

### Helm History로 삭제된 Release 확인하기

Release를 삭제했지만 `--keep-history`를 사용했기 때문에 이전 Revision을 조회할 수 있다.

다음 명령어를 실행한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS        DESCRIPTION
1          superseded    Install complete
2          uninstalled   Uninstallation complete
```

여기서 Revision 2의 상태가 `uninstalled`로 변경되었다.

하지만 Revision 1과 Revision 2의 이력은 남아 있다.

이것은 Helm이 설치 당시의 Chart와 Values, Manifest 등의 정보를 Release Storage에 저장하고 있기 때문이다.

이러한 정보는 이후 특정 Revision의 배포 구성을 다시 적용하는 데 활용될 수 있다.

Helm 공식 문서에서도 `--keep-history`로 삭제한 Release의 이력을 조회하고 Rollback을 통해 복구할 수 있다고 설명한다.

---

### --keep-history는 새로운 Revision을 생성할까?

여기서 한 가지 구분해야 할 점이 있다.

앞서 Upgrade와 Rollback은 새로운 Revision을 생성한다고 설명했다.

그렇다면 Uninstall도 새로운 Revision을 생성할까?

일반적인 `helm uninstall --keep-history`는 기존 Release의 마지막 Revision을 `uninstalled` 상태로 변경하고 이력을 보존한다.

이번 예제에서는 다음과 같다.

```text
Revision 1: superseded
Revision 2: deployed
```

Uninstall 이후에는 다음과 같은 상태가 된다.

```text
Revision 1: superseded
Revision 2: uninstalled
```

즉 이 예제에서는 Uninstall을 수행했다고 해서 반드시 Revision 3이 생성되는 것은 아니다.

반면 이후 Rollback을 수행하면 새로운 Revision 3이 생성될 수 있다.

| 작업 | Revision | 상태 |
|---|---:|---|
| Install | 1 | superseded |
| Upgrade | 2 | deployed |
| Uninstall --keep-history | 2 | uninstalled |
| Rollback to 2 | 3 | deployed |

이 차이를 이해하면 Helm History를 더 정확하게 분석할 수 있다.

---

### Helm Release Secret 확인하기

Helm 3 이후에는 기본적으로 Kubernetes Secret에 Release 정보를 저장한다.

따라서 `--keep-history`로 삭제한 Release는 Release Secret이 보존된다.

다음 명령어를 실행한다.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm
```

출력 예시:

```text
NAME                                TYPE
sh.helm.release.v1.my-release.v1    helm.sh/release.v1
sh.helm.release.v1.my-release.v2    helm.sh/release.v1
```

이 두 Secret은 각각 Revision 1과 Revision 2에 대한 정보를 저장한다.

구조적으로 표현하면 다음과 같다.

```mermaid
flowchart TD
    A["wordpress-lab Namespace"] --> B["Release Secret v1"]
    A --> C["Release Secret v2"]

    B --> D["Revision 1 정보"]
    C --> E["Revision 2 정보"]

    D --> F["Chart / Values / Manifest"]
    E --> G["Chart / Values / Manifest"]

    H["WordPress 리소스"] --> I["Uninstall로 제거"]
    J["MariaDB 리소스"] --> I
```

애플리케이션 리소스는 삭제되었지만 Release의 변경 이력은 남아 있다.

이것이 `--keep-history`의 핵심 동작이다.

---

### Helm Secret에는 어떤 정보가 저장될까?

Release Secret의 기본적인 이름 규칙은 다음과 같다.

```text
sh.helm.release.v1.<release-name>.v<revision>
```

예를 들어 다음 Secret은 Revision 2에 해당한다.

```text
sh.helm.release.v1.my-release.v2
```

Secret의 메타데이터를 확인한다.

```bash
kubectl get secret \
  sh.helm.release.v1.my-release.v2 \
  -n wordpress-lab \
  -o yaml
```

주요 정보는 다음과 같은 형태이다.

```yaml
apiVersion: v1
kind: Secret

metadata:
  name: sh.helm.release.v1.my-release.v2
  namespace: wordpress-lab

  labels:
    name: my-release
    owner: helm
    status: uninstalled
    version: "2"

type: helm.sh/release.v1

data:
  release: <encoded-release-data>
```

여기서 `status: uninstalled`는 해당 Release가 제거된 상태라는 의미이다.

`version: "2"`는 Release Revision이다.

`data.release`에는 Helm이 직렬화하고 압축 및 인코딩한 Release 정보가 저장된다.

이 정보에는 Chart, Values, Manifest 등의 데이터가 포함될 수 있다.

따라서 Kubernetes Secret을 조회할 권한이 있는 사용자는 적절한 처리를 통해 Release에 포함된 정보를 확인할 수 있다.

운영 환경에서는 Release Secret에 민감한 값이 포함될 수 있다는 점을 고려하여 RBAC와 저장 시 암호화를 적절하게 구성해야 한다.

---

### --keep-history를 사용하면 Rollback으로 복구할 수 있을까?

`--keep-history`를 사용하여 Release를 제거했지만 이전 Revision이 남아 있다면 Rollback으로 다시 배포 구성을 복구할 수 있다.

앞서 다음과 같은 상태로 Release를 삭제했다고 가정하자.

```text
Release: my-release
Status: uninstalled
Last Revision: 2
```

현재 Kubernetes에는 WordPress와 MariaDB의 실행 리소스가 제거된 상태이다.

하지만 Helm Release Storage에는 Revision 1과 Revision 2의 배포 정보가 남아 있다.

따라서 Revision 2를 이용해 복구를 시도할 수 있다.

```bash
helm rollback my-release 2 \
  -n wordpress-lab
```

이 명령어는 Revision 2에 저장된 배포 구성을 다시 적용한다.

Helm은 새로운 Revision을 생성하여 복구 작업을 기록한다.

```mermaid
flowchart TD
    A["Revision 1"] --> B["Install"]
    B --> C["replicaCount: 1"]

    D["Revision 2"] --> E["Upgrade"]
    E --> F["replicaCount: 3"]

    G["Uninstall --keep-history"] --> H["리소스 삭제"]
    G --> I["Revision 1, 2 보존"]

    I --> J["Rollback to Revision 2"]
    J --> K["Revision 3 생성"]

    K --> L["WordPress 리소스 복구"]
    K --> M["MariaDB 리소스 복구"]
```

단, 복구가 실제로 성공하려면 과거 Manifest가 현재 Kubernetes 환경에서도 적용 가능해야 한다.

예를 들어 다음과 같은 문제가 있다면 Rollback이 실패하거나 애플리케이션이 정상적으로 실행되지 않을 수 있다.

- 과거 컨테이너 이미지가 삭제됨
- 필요한 Secret이나 외부 인증 정보가 더 이상 유효하지 않음
- 기존 PVC 또는 스토리지 구성이 달라짐
- Kubernetes API에서 특정 필드 변경을 허용하지 않음
- 보존된 리소스와 이름 또는 소유권 충돌이 발생함
- 클러스터에 필요한 CPU나 Memory가 부족함

따라서 `--keep-history`는 복구 가능성을 제공하지만, 모든 데이터와 실행 환경을 보장하는 백업 기능은 아니다.

---

### Helm Rollback으로 삭제된 WordPress 복구하기

이제 실제 복구 과정을 살펴보자.

먼저 현재 Release 상태를 확인한다.

```bash
helm status my-release \
  -n wordpress-lab
```

`--keep-history`를 사용했다면 다음과 같은 상태 정보를 확인할 수 있다.

```text
STATUS: uninstalled
```

다음으로 보존된 Revision을 확인한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS        DESCRIPTION
1          superseded    Install complete
2          uninstalled   Uninstallation complete
```

이제 Revision 2로 Rollback을 수행한다.

```bash
helm rollback my-release 2 \
  -n wordpress-lab \
  --wait \
  --timeout 5m
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 설명 |
|---|---|
| `my-release` | 복구할 Release |
| `2` | 복구 대상으로 사용할 Revision |
| `-n wordpress-lab` | Release Namespace |
| `--wait` | 관련 Kubernetes 리소스의 준비 상태 확인 |
| `--timeout 5m` | 작업 제한 시간 지정 |

Rollback이 정상적으로 완료되면 Revision 2의 Manifest를 기반으로 Kubernetes 리소스가 다시 생성될 수 있다.

`--wait`를 사용했더라도 실제 애플리케이션의 모든 기능이 정상적이라는 사실까지 보장되지는 않는다.

따라서 이후 Kubernetes 리소스의 상태를 별도로 확인해야 한다.

---

### Rollback 이후 새로운 Revision 확인하기

Rollback이 완료되었다면 History를 다시 조회한다.

```bash
helm history my-release \
  -n wordpress-lab
```

출력 예시:

```text
REVISION   STATUS       DESCRIPTION
1          superseded   Install complete
2          uninstalled  Uninstallation complete
3          deployed     Rolled back to 2
```

이제 Revision 3이 생성되었다.

여기서 중요한 점은 다음과 같다.

**삭제된 Revision 2를 다시 활성화한 것이 아니라, Revision 2의 설정을 기반으로 Revision 3을 새로 생성한 것이다.**

현재 Release는 Revision 3이다.

```bash
helm list \
  -n wordpress-lab \
  --deployed
```

출력 예시:

```text
NAME         NAMESPACE      REVISION   STATUS
my-release   wordpress-lab  3          deployed
```

이제 새로운 Revision에 대한 Secret도 생성될 수 있다.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm,name=my-release
```

출력 예시:

```text
NAME
sh.helm.release.v1.my-release.v1
sh.helm.release.v1.my-release.v2
sh.helm.release.v1.my-release.v3
```

이처럼 Helm은 복구 작업도 Release Revision으로 관리한다.

---

### 복구된 Kubernetes 리소스 확인하기

Rollback이 수행되었다면 WordPress와 MariaDB의 리소스가 복구되었는지 확인해야 한다.

먼저 Deployment를 조회한다.

```bash
kubectl get deployments \
  -n wordpress-lab
```

Revision 2의 Replica 설정은 3이었다.

따라서 복구된 Deployment에도 다음 설정이 적용될 수 있다.

```yaml
spec:
  replicas: 3
```

실제 Deployment의 Replica 수량을 확인하려면 다음과 같이 실행한다.

```bash
kubectl get deployment my-release-wordpress \
  -n wordpress-lab \
  -o jsonpath='{.spec.replicas}{"\n"}'
```

출력:

```text
3
```

이는 Kubernetes에 저장된 Deployment의 원하는 Replica 수량이다.

하지만 실제로 세 개의 Pod가 모두 정상적으로 실행되는지는 별도로 확인해야 한다.

```bash
kubectl get pods \
  -n wordpress-lab
```

스토리지와 컨테이너 이미지 등의 조건이 충족된다면 다음과 같은 결과가 나타날 수 있다.

```text
NAME                                    READY   STATUS
my-release-wordpress-xxxxxxxxxx-aaaaa  1/1     Running
my-release-wordpress-xxxxxxxxxx-bbbbb  1/1     Running
my-release-wordpress-xxxxxxxxxx-ccccc  1/1     Running
my-release-mariadb-0                    1/1     Running
```

WordPress Pod 3개와 MariaDB Pod 1개가 복구된 상태이다.

다만 WordPress의 다중 Replica 구성에는 공유 스토리지 등의 추가 조건이 필요할 수 있다.

---

### Rollback 이후 Values 확인하기

복구한 Release에 어떤 설정이 적용되었는지 확인하려면 `helm get values`를 사용한다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 3 \
  --all \
  -o yaml
```

많은 설정이 출력될 수 있으므로 yq를 이용하여 Replica 값만 추출할 수 있다.

```bash
helm get values my-release \
  -n wordpress-lab \
  --revision 3 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력:

```text
3
```

이것은 Revision 3이 Revision 2의 Replica 설정을 복구했다는 의미이다.

Revision별 Values를 비교하면 다음과 같다.

| Revision | 상태 | replicaCount |
|---|---|---:|
| 1 | superseded | 1 |
| 2 | uninstalled | 3 |
| 3 | deployed | 3 |

이처럼 삭제한 Release를 이전 Revision의 정보로 복구한 뒤에도 Helm은 새로운 변경 이력을 유지한다.

---

### 이번에는 --keep-history 없이 삭제하기

이제 다시 복구된 WordPress Release를 완전히 제거해보자.

현재 상태는 다음과 같다.

```text
Release: my-release
Revision: 3
Status: deployed
```

이번에는 `--keep-history`를 사용하지 않는다.

```bash
helm uninstall my-release \
  -n wordpress-lab
```

정상적으로 삭제되면 다음과 같은 메시지가 출력된다.

```text
release "my-release" uninstalled
```

이 명령어는 Release가 관리하는 Kubernetes 리소스를 제거하고, Release의 이력도 삭제한다.

이번에는 이전과 달리 Helm Release Secret이 기본적으로 제거된다.

따라서 Helm이 기존 Release의 Revision을 조회할 수 없게 된다.

---

### 일반 Uninstall 이후 Helm History 확인하기

이제 Release 목록을 조회해보자.

```bash
helm list \
  -n wordpress-lab
```

`my-release`에 관한 Release 기록은 더 이상 조회되지 않는다.

이번에는 `--keep-history`를 사용하지 않았기 때문에 삭제 상태의 Release 정보도 보존되지 않았다.

다음 명령어를 실행한다.

```bash
helm history my-release \
  -n wordpress-lab
```

이 경우 일반적으로 Release를 찾을 수 없다는 오류가 발생한다.

```text
Error: release: not found
```

실제 오류 메시지의 표현은 Helm 버전에 따라 달라질 수 있다.

이제 Helm은 이전 Revision의 정보를 조회할 수 없다.

따라서 기존 Release History를 이용한 Rollback도 수행할 수 없다.

---

### Helm Release Secret이 삭제되었는지 확인하기

다음 명령어를 실행한다.

```bash
kubectl get secrets \
  -n wordpress-lab \
  -l owner=helm,name=my-release
```

Release 정보가 완전히 삭제되었다면 `my-release`에 해당하는 Secret이 조회되지 않는다.

이전에는 다음과 같은 Secret이 존재했다.

```text
sh.helm.release.v1.my-release.v1
sh.helm.release.v1.my-release.v2
sh.helm.release.v1.my-release.v3
```

일반 Uninstall 이후에는 해당 Release의 이력이 삭제된다.

이것은 Helm이 과거 Revision의 Chart와 Values, Manifest를 더 이상 조회할 수 없다는 의미이다.

하지만 반드시 구분해야 할 점이 있다.

**Helm Release Secret이 삭제되었다고 해서 Kubernetes에 존재했던 모든 데이터가 완전히 삭제되었다는 의미는 아니다.**

일부 PVC나 PV, 외부 데이터베이스, Object Storage 등의 데이터는 여전히 남아 있을 수 있다.

---

### Helm Uninstall은 모든 Kubernetes 리소스를 삭제할까?

Helm Uninstall을 이해할 때 가장 중요한 주의사항이다.

Helm Uninstall은 해당 Release가 관리하는 리소스를 제거한다.

하지만 Kubernetes 클러스터에 존재하는 모든 관련 데이터를 무조건 삭제하는 기능은 아니다.

특히 다음과 같은 리소스는 별도의 확인이 필요하다.

| 리소스 | Uninstall 이후 동작 |
|---|---|
| Deployment | 일반적으로 삭제 |
| Service | 일반적으로 삭제 |
| ConfigMap | 일반적으로 삭제 |
| 일반적인 애플리케이션 Secret | Helm 관리 대상이면 일반적으로 삭제 |
| Helm Release Secret | 기본 삭제, `--keep-history`면 보존 |
| StatefulSet | 일반적으로 삭제 |
| StatefulSet이 생성한 PVC | 보존 정책에 따라 남을 수 있음 |
| PersistentVolume | Reclaim Policy에 따라 처리 |
| CRD | Chart의 `crds/`에서 설치한 경우 보존 |
| Hook으로 생성한 리소스 | Hook 삭제 정책에 따라 남을 수 있음 |
| `resource-policy: keep` 리소스 | Helm이 삭제하지 않도록 처리 |
| Namespace | 일반적으로 삭제하지 않음 |
| 외부 데이터베이스 | Helm에서 직접 관리하지 않으면 삭제되지 않음 |
| Object Storage 데이터 | 별도 삭제 절차 필요 |

이러한 차이를 이해하지 못하면 두 가지 문제가 발생할 수 있다.

첫 번째는 애플리케이션을 제거했는데도 사용하지 않는 리소스가 남아 비용을 발생시키는 문제이다.

두 번째는 반대로 삭제해도 데이터가 남을 것이라고 예상했지만 실제로 데이터가 삭제되는 문제이다.

따라서 Uninstall 이전에 어떤 리소스를 보존해야 하는지 명확하게 확인해야 한다.

Helm 공식 문서에서도 Hook 리소스와 `helm.sh/resource-policy: keep`이 설정된 리소스는 일반적인 삭제 대상과 다르게 처리될 수 있다고 설명한다.

---

### PersistentVolumeClaim은 어떻게 처리될까?

WordPress와 MariaDB는 데이터를 저장하기 위해 PVC를 사용할 수 있다.

예를 들어 다음과 같은 구성을 생각해보자.

```mermaid
flowchart TD
    A["WordPress Pod"] --> B["WordPress PVC"]
    C["MariaDB Pod"] --> D["MariaDB PVC"]

    B --> E["PersistentVolume"]
    D --> F["PersistentVolume"]

    E --> G["Storage Backend"]
    F --> G
```

Helm Uninstall을 수행하면 WordPress Deployment와 MariaDB StatefulSet이 삭제될 수 있다.

하지만 PVC의 삭제 여부는 PVC가 어떻게 생성되었는지에 따라 달라진다.

예를 들어 Helm Chart의 일반 Template으로 생성된 PVC라면 Helm이 직접 관리하는 삭제 대상일 수 있다.

반면 StatefulSet의 `volumeClaimTemplates`를 통해 생성된 PVC는 기본적으로 StatefulSet 삭제 이후에도 남을 수 있다.

따라서 다음 명령어로 반드시 확인해야 한다.

```bash
kubectl get pvc \
  -n wordpress-lab
```

PVC가 남아 있다면 상세 정보를 확인한다.

```bash
kubectl describe pvc <pvc-name> \
  -n wordpress-lab
```

PV의 Reclaim Policy도 확인해야 한다.

```bash
kubectl get pv
```

대표적인 Reclaim Policy는 다음과 같다.

| Reclaim Policy | 설명 |
|---|---|
| `Delete` | PVC 해제 이후 스토리지 삭제 작업이 수행될 수 있음 |
| `Retain` | PV 및 실제 데이터의 보존을 위해 관리자가 별도 처리 |
| `Recycle` | 과거에 사용되던 정책으로 현재는 일반적으로 사용하지 않음 |

데이터베이스와 같이 중요한 데이터를 저장하는 경우에는 Helm Uninstall 이전에 PVC와 PV의 정책을 확인해야 한다.

---

### --keep-history와 resource-policy: keep의 차이

두 기능은 이름이 비슷하지만 역할이 완전히 다르다.

`--keep-history`는 Helm Release 이력을 보존한다.

반면 `helm.sh/resource-policy: keep`은 특정 Kubernetes 리소스를 삭제하지 않도록 하는 Annotation이다.

예를 들어 다음과 같은 Secret이 있다고 가정하자.

```yaml
apiVersion: v1
kind: Secret

metadata:
  name: application-secret

  annotations:
    helm.sh/resource-policy: keep

type: Opaque

stringData:
  example: "example-value"
```

이 리소스에는 다음 Annotation이 지정되어 있다.

```yaml
helm.sh/resource-policy: keep
```

이 Annotation은 Helm이 해당 리소스를 삭제 대상으로 처리할 때 보존하도록 지정하는 역할을 한다.

두 기능을 비교하면 다음과 같다.

| 구분 | `--keep-history` | `resource-policy: keep` |
|---|---|---|
| 적용 대상 | Helm Release | 개별 Kubernetes 리소스 |
| 설정 위치 | Helm CLI 옵션 | 리소스 Annotation |
| 주요 목적 | Revision 이력 보존 | 특정 리소스 보존 |
| Deployment 보존 | 직접적인 목적 아님 | 적용 대상이면 보존 가능 |
| Release Secret 보존 | 보존 | 별개 |
| Rollback 정보 유지 | 가능 | 보장하지 않음 |

즉 다음 명령어를 실행했다고 해서 애플리케이션의 PVC가 무조건 보존되는 것은 아니다.

```bash
helm uninstall my-release \
  --keep-history
```

이 명령어는 Release 이력을 보존하는 것이다.

반대로 특정 PVC에 `resource-policy: keep`을 설정했다고 해서 Release History가 보존되는 것도 아니다.

두 기능의 목적과 적용 범위를 명확하게 구분해야 한다.

---

### Namespace까지 삭제하면 어떻게 될까?

Helm Release 정보는 일반적으로 Namespace에 속한 Kubernetes Secret에 저장된다.

예를 들어 다음과 같은 구조를 생각해보자.

```text
wordpress-lab Namespace
│
├── WordPress Deployment
├── MariaDB StatefulSet
├── Service
├── ConfigMap
├── Application Secret
│
└── Helm Release Secret
    ├── Revision 1
    └── Revision 2
```

`--keep-history`를 사용하여 Uninstall을 수행하면 애플리케이션 리소스는 제거되지만 Release Secret은 남을 수 있다.

```text
wordpress-lab Namespace
│
└── Helm Release Secret
    ├── Revision 1
    └── Revision 2
```

그런데 여기서 Namespace 자체를 삭제한다면 어떻게 될까?

```bash
kubectl delete namespace wordpress-lab
```

Namespace가 삭제되면 그 안에 존재하는 Namespace 범위의 리소스들도 삭제 대상이 된다.

따라서 Helm Release Secret 역시 삭제된다.

```mermaid
flowchart TD
    A["wordpress-lab Namespace"] --> B["Release Secret v1"]
    A --> C["Release Secret v2"]

    D["kubectl delete namespace"] --> A

    A --> E["Namespace 리소스 삭제"]
    E --> F["Release History 손실"]
```

이 경우 기존 Helm Release Storage를 이용한 Rollback은 불가능해진다.

즉 `--keep-history`는 Namespace가 삭제되는 상황까지 대비한 백업 방식이 아니다.

또한 Namespace 삭제가 모든 클러스터 범위 리소스나 외부 데이터를 삭제한다는 의미도 아니다.

PV나 외부 스토리지 등은 별도의 정책에 따라 남을 수 있다.

---

### --keep-history는 백업 기능일까?

`--keep-history`는 Release 이력을 보존하므로 장애 복구에 활용할 수 있다.

하지만 이를 일반적인 백업 시스템과 동일하게 생각해서는 안 된다.

Helm Release History에는 Chart, Values, Manifest 등의 정보가 포함될 수 있다.

반면 애플리케이션의 실제 데이터까지 모두 저장되지는 않는다.

예를 들어 WordPress를 삭제했다고 가정하자.

Helm Release History에는 다음과 같은 정보가 남을 수 있다.

```text
Helm Release History
├── Chart
├── Values
├── Manifest
├── Revision
└── Metadata
```

하지만 다음 데이터는 별도 관리 대상이다.

```text
Application Data
├── MariaDB 데이터
├── WordPress 업로드 파일
├── 외부 Object Storage
├── 사용자 생성 데이터
└── 외부 시스템 상태
```

따라서 WordPress의 Release를 복구하더라도 MariaDB 데이터가 삭제되었다면 기존 게시글과 사용자 정보까지 자동으로 복구되는 것은 아니다.

**Helm Rollback은 배포 구성의 복구이고, 데이터베이스 백업 복원은 실제 데이터의 복구이다.**

두 기능은 함께 사용할 수 있지만 서로 다른 영역을 담당한다.

실무에서는 다음과 같은 복구 전략을 고려할 수 있다.

| 복구 대상 | 활용할 수 있는 방법 |
|---|---|
| Helm Release 설정 | Release History 또는 Git |
| Kubernetes Manifest | Helm Chart 및 Values |
| Container Image | 이미지 Registry의 버전 보존 |
| 데이터베이스 | DB 백업 및 복구 |
| PVC 데이터 | Storage Snapshot 또는 백업 |
| Object Storage | 버전 관리 및 백업 |
| Secret | 별도의 Secret 관리 시스템 |

이러한 구성을 갖추면 Helm Release가 완전히 삭제되더라도 애플리케이션을 다시 배포하고 필요한 데이터를 복구할 수 있는 기반을 마련할 수 있다.

---

### --keep-history를 항상 사용해야 할까?

`--keep-history`는 유용하지만 모든 환경에서 반드시 사용해야 하는 옵션은 아니다.

대표적인 장단점은 다음과 같다.

| 구분 | 장점 | 주의사항 |
|---|---|---|
| 이력 보존 | 과거 Revision 조회 가능 | Release 정보가 계속 저장됨 |
| 복구 가능성 | Rollback에 활용 가능 | 실제 데이터 복구는 별도 |
| 변경 이력 추적 | 이전 Chart와 Values 분석 가능 | 민감한 설정값이 포함될 수 있음 |
| 운영 편의성 | 삭제 후에도 배포 구성 확인 가능 | 동일한 Release 이름 재사용에 제약 발생 가능 |
| 스토리지 사용 | 별도 백업 없이 Release 메타데이터 유지 | Revision 수만큼 저장 공간 사용 |

특히 `--keep-history`를 사용하면 삭제된 Release의 이름이 Namespace에 남아 있을 수 있다.

따라서 동일한 이름으로 새로운 Release를 설치할 때 충돌이 발생할 수 있다.

Helm은 이러한 상황을 위해 `helm install --replace` 옵션을 제공하지만, 공식 문서에서는 운영 환경에서 주의가 필요한 기능으로 설명한다.

일반적으로는 다음과 같이 구분하여 사용할 수 있다.

**일시적으로 서비스를 제거하지만 배포 이력을 유지해야 하는 경우**

```bash
helm uninstall my-release \
  -n wordpress-lab \
  --keep-history
```

**더 이상 사용하지 않는 애플리케이션의 Release를 정리하는 경우**

```bash
helm uninstall my-release \
  -n wordpress-lab
```

여기서 어느 방법이 적절한지는 서비스의 운영 정책과 데이터 보존 요구사항에 따라 달라진다.

---

### Helm Uninstall에서 --dry-run 사용하기

실제 Release를 삭제하기 전에 삭제 대상이 올바른지 확인하는 것도 중요하다.

Helm Uninstall은 Dry Run 옵션을 제공한다.

```bash
helm uninstall my-release \
  -n wordpress-lab \
  --dry-run
```

이 명령어는 실제 Release를 삭제하지 않고 제거 작업을 모의 실행한다.

다만 Uninstall의 Dry Run은 삭제 대상 Release를 확인하는 데 사용하는 기능이며, 모든 Kubernetes 리소스의 삭제 영향과 종속 데이터의 소멸 여부를 완전하게 검증하는 도구는 아니다.

따라서 실제 삭제 전에 다음 정보를 함께 확인하는 것이 좋다.

```bash
helm status my-release \
  -n wordpress-lab
```

```bash
helm get manifest my-release \
  -n wordpress-lab
```

```bash
kubectl get pvc \
  -n wordpress-lab
```

특히 운영 환경에서는 Release 이름뿐 아니라 대상 Kubernetes Context와 Namespace도 확인해야 한다.

---

### Helm Uninstall에서 --wait와 --cascade 활용하기

Kubernetes에서 리소스를 삭제하는 작업은 즉시 완료되지 않을 수 있다.

예를 들어 Deployment를 삭제하면 관련 ReplicaSet과 Pod가 순차적으로 정리된다.

또한 리소스에 Finalizer가 존재하면 삭제 처리가 지연될 수 있다.

Helm Uninstall은 Kubernetes 삭제 전파 방식을 제어하는 `--cascade` 옵션을 제공한다.

대표적인 값은 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `background` | 종속 리소스 정리를 백그라운드에서 수행 |
| `foreground` | 종속 리소스 삭제가 완료되는 과정을 고려하여 삭제 |
| `orphan` | 종속 리소스를 남기는 방식으로 삭제 |

기본값은 일반적으로 `background`이다.

예를 들어 종속 리소스의 삭제 완료까지 확인하고 싶다면 다음과 같이 작성할 수 있다.

```bash
helm uninstall my-release \
  -n wordpress-lab \
  --cascade foreground \
  --wait \
  --timeout 5m
```

이 명령어는 Kubernetes의 Foreground 삭제 방식을 활용하고 삭제 작업의 완료를 기다린다.

하지만 Helm이 관리하지 않는 외부 리소스나 데이터까지 모두 제거하는 것은 아니다.

또한 Finalizer에 문제가 있는 경우 삭제가 장시간 지연되거나 Timeout이 발생할 수 있다.

이러한 옵션은 운영 환경에서 리소스의 실제 삭제 완료 여부를 확인할 때 유용하다.

---

### Helm Uninstall에서 --ignore-not-found 활용하기

CI/CD 환경이나 자동화 스크립트에서는 이미 삭제된 Release를 다시 제거하려는 경우가 발생할 수 있다.

예를 들어 다음 명령어를 실행했다고 가정하자.

```bash
helm uninstall my-release \
  -n wordpress-lab
```

그런데 `my-release`가 존재하지 않는다면 오류가 발생할 수 있다.

자동화 스크립트에서는 이러한 오류 때문에 전체 작업이 중단될 수 있다.

이때 `--ignore-not-found` 옵션을 사용할 수 있다.

```bash
helm uninstall my-release \
  -n wordpress-lab \
  --ignore-not-found
```

이 옵션은 Release를 찾을 수 없는 상황을 성공으로 처리한다.

따라서 다음과 같은 용도로 활용할 수 있다.

- 임시 테스트 환경 정리
- CI/CD 배포 환경 초기화
- 반복 실행 가능한 정리 스크립트
- 이미 삭제된 Release에 대한 오류 방지

하지만 모든 환경에서 무조건 사용하는 것은 적절하지 않다.

실제로 삭제해야 할 Release가 예상과 다른 Namespace에 존재한다면 이를 놓칠 수 있기 때문이다.

따라서 운영 환경에서는 명령어를 실행할 대상 클러스터와 Namespace를 명확하게 확인해야 한다.

---

### Helm Uninstall 이후 리소스가 남아 있는 경우

Uninstall을 실행했지만 Kubernetes 리소스가 남아 있는 상황이 발생할 수 있다.

대표적인 원인은 다음과 같다.

#### 1. resource-policy: keep

Chart에서 특정 리소스를 보존하도록 설정한 경우이다.

```yaml
metadata:
  annotations:
    helm.sh/resource-policy: keep
```

이 경우 Helm은 해당 리소스를 삭제하지 않을 수 있다.

#### 2. StatefulSet PVC 보존

StatefulSet에서 생성한 PVC는 StatefulSet 삭제 후에도 남을 수 있다.

따라서 데이터베이스를 제거한 이후에도 PVC가 존재할 수 있다.

#### 3. CRD 보존

Chart의 `crds/` 디렉터리를 통해 설치한 CRD는 일반적인 Helm Uninstall로 삭제되지 않는다.

CRD를 삭제하면 해당 CRD를 사용하는 다른 애플리케이션에도 영향을 줄 수 있으므로 신중하게 처리해야 한다.

#### 4. Hook 리소스 보존

Helm Hook으로 생성된 Job 등의 리소스는 Hook 삭제 정책에 따라 남을 수 있다.

예를 들어 Hook에 다음 Annotation을 지정할 수 있다.

```yaml
metadata:
  annotations:
    helm.sh/hook: pre-delete
    helm.sh/hook-delete-policy: hook-succeeded
```

이 설정은 삭제 작업 전에 Hook을 실행하고, 성공적으로 완료되면 해당 Hook 리소스를 삭제하도록 하는 예시이다.

#### 5. 외부에서 생성한 리소스

Helm Chart가 생성하지 않았거나 Release의 관리 대상이 아닌 리소스는 Helm Uninstall로 제거되지 않을 수 있다.

이러한 경우 실제 리소스의 생성 주체와 소유 관계를 확인해야 한다.

---

### Helm Uninstall 이후 남은 리소스 확인하기

Helm Release를 삭제했다면 다음 명령어로 주요 Kubernetes 리소스를 확인할 수 있다.

```bash
kubectl get deployment,statefulset,pod,service \
  -n wordpress-lab
```

ConfigMap과 Secret도 확인한다.

```bash
kubectl get configmap,secret \
  -n wordpress-lab
```

PVC도 확인한다.

```bash
kubectl get pvc \
  -n wordpress-lab
```

PV는 클러스터 범위의 리소스이므로 별도로 조회한다.

```bash
kubectl get pv
```

해당 Namespace에서 사용 중인 주요 리소스를 한 번에 확인하려면 다음 명령어를 사용할 수 있다.

```bash
kubectl get all \
  -n wordpress-lab
```

다만 `kubectl get all`은 이름과 달리 모든 Kubernetes 리소스 유형을 출력하지 않는다.

PVC, Secret, ConfigMap 등은 별도로 확인해야 한다.

특히 운영 환경에서는 단순히 Pod가 사라졌다는 이유만으로 리소스 정리가 완료되었다고 판단해서는 안 된다.

---

### 운영 환경에서 Helm Uninstall을 안전하게 수행하는 방법

실제 서비스를 운영하는 환경에서는 Release를 삭제하기 전에 영향을 분석해야 한다.

특히 데이터베이스나 외부 시스템과 연결된 애플리케이션은 신중하게 처리해야 한다.

다음과 같은 절차를 사용할 수 있다.

```mermaid
flowchart TD
    A["삭제 대상 Release 확인"] --> B["Kubernetes Context 확인"]

    B --> C["Namespace 확인"]

    C --> D["Release Manifest 확인"]

    D --> E["PVC 및 Secret 확인"]

    E --> F["데이터 보존 정책 확인"]

    F --> G{"Release 이력 보존 필요?"}

    G -->|"Yes"| H["Uninstall --keep-history"]
    G -->|"No"| I["일반 Uninstall"]

    H --> J["Kubernetes 리소스 확인"]
    I --> J

    J --> K["잔여 리소스 확인"]

    K --> L["필요한 데이터 및 리소스 정리"]
```

구체적으로 살펴보자.

#### 1. 현재 Kubernetes Context 확인

```bash
kubectl config current-context
```

실제 삭제할 대상 클러스터인지 확인한다.

#### 2. Release 확인

```bash
helm status my-release \
  -n wordpress-lab
```

Release 이름과 Namespace를 확인한다.

#### 3. Release 이력 확인

```bash
helm history my-release \
  -n wordpress-lab
```

복구에 사용할 수 있는 Revision이 있는지 확인한다.

#### 4. Values 확인

```bash
helm get values my-release \
  -n wordpress-lab \
  --all \
  -o yaml
```

현재 설정을 확인한다.

필요한 경우 접근 권한이 제한된 안전한 위치에 백업할 수 있다.

이때 비밀번호 등 민감한 정보가 포함될 수 있으므로 주의해야 한다.

#### 5. Manifest 확인

```bash
helm get manifest my-release \
  -n wordpress-lab
```

Helm이 관리하는 Kubernetes 리소스 구성을 확인한다.

#### 6. PVC 확인

```bash
kubectl get pvc \
  -n wordpress-lab
```

스토리지와 데이터 보존 정책을 확인한다.

#### 7. Uninstall 수행

이력 보존이 필요하다면 다음 명령어를 사용한다.

```bash
helm uninstall my-release \
  -n wordpress-lab \
  --keep-history
```

이력 보존이 필요하지 않다면 일반 Uninstall을 수행한다.

```bash
helm uninstall my-release \
  -n wordpress-lab
```

#### 8. 삭제 결과 확인

```bash
helm list \
  -n wordpress-lab \
  --deployed
```

배포 중인 Release 목록에서 제거되었는지 확인한다.

#### 9. 잔여 리소스 확인

```bash
kubectl get pvc \
  -n wordpress-lab
```

```bash
kubectl get secrets \
  -n wordpress-lab
```

삭제 대상이 아닌 리소스가 남아 있는지 확인한다.

#### 10. 필요 시 이력 기반 복구

`--keep-history`를 사용했고 필요한 Revision이 남아 있다면 Rollback을 검토할 수 있다.

```bash
helm rollback my-release 2 \
  -n wordpress-lab
```

다만 Rollback이 성공하더라도 데이터와 외부 시스템의 상태가 함께 복구된 것은 아니므로 실제 애플리케이션 동작을 검증해야 한다.

---

### Helm Uninstall을 실무에서 활용하는 10가지 방법

Helm Uninstall은 단순히 애플리케이션을 삭제하는 기능이지만 다양한 운영 상황에서 활용할 수 있다.

| 상황 | 활용 방법 | 주의사항 |
|---|---|---|
| 1. 개발 환경 정리 | 불필요한 Release 삭제 | Namespace와 PVC 확인 |
| 2. 테스트 환경 초기화 | 반복적으로 설치한 애플리케이션 제거 | `--ignore-not-found` 활용 가능 |
| 3. 임시 서비스 종료 | Release 제거 | 데이터 보존 정책 확인 |
| 4. 배포 이력 보존 | `--keep-history` 사용 | Release Secret 관리 필요 |
| 5. 삭제 후 재배포 | 이전 Revision으로 Rollback | 이미지 및 리소스 호환성 확인 |
| 6. 서비스 교체 | 기존 Release 제거 | 트래픽 전환 시점 관리 |
| 7. 사용하지 않는 리소스 정리 | Deployment 및 Service 제거 | 잔여 PVC 확인 |
| 8. 비용 최적화 | 불필요한 Workload 제거 | 스토리지 및 LoadBalancer 비용 확인 |
| 9. CI/CD 환경 정리 | 자동화된 Uninstall 실행 | 클러스터 및 Namespace 검증 |
| 10. 장애 복구 테스트 | 삭제 후 Rollback 검증 | DB 백업 및 복구 별도 준비 |

특히 비용 관리 관점에서도 Helm Uninstall은 중요하다.

예를 들어 Kubernetes에서 Service 타입을 `LoadBalancer`로 사용하고 있다면 실제 클라우드 Load Balancer가 생성되어 비용이 발생할 수 있다.

애플리케이션이 더 이상 필요하지 않다면 해당 Release를 제거하여 관련 리소스를 정리할 수 있다.

하지만 PVC와 PV 등 스토리지 리소스는 별도로 남아 비용을 발생시킬 수 있으므로 삭제 후 확인해야 한다.

---

### Helm Uninstall과 Rollback을 함께 이해하기

지금까지의 과정을 하나로 연결해보자.

먼저 WordPress를 설치했다.

```text
Revision 1
replicaCount: 1
```

이후 Upgrade를 수행했다.

```text
Revision 2
replicaCount: 3
```

그다음 `--keep-history`를 사용하여 Release를 제거했다.

```text
Revision 2
Status: uninstalled
```

하지만 Release History가 남아 있으므로 Revision 2로 Rollback할 수 있었다.

```text
Revision 3
replicaCount: 3
Status: deployed
```

마지막으로 `--keep-history`를 사용하지 않고 Uninstall을 수행했다.

이때는 Release의 이력도 함께 제거되었다.

전체 흐름을 표현하면 다음과 같다.

```mermaid
flowchart TD
    A["Helm Install"] --> B["Revision 1"]
    B --> C["replicaCount: 1"]

    C --> D["Helm Upgrade"]
    D --> E["Revision 2"]
    E --> F["replicaCount: 3"]

    F --> G["Uninstall --keep-history"]

    G --> H["Kubernetes 리소스 삭제"]
    G --> I["Release History 보존"]

    I --> J["Rollback to Revision 2"]

    J --> K["Revision 3 생성"]
    K --> L["Kubernetes 리소스 복구"]

    L --> M["일반 Helm Uninstall"]

    M --> N["관리 리소스 삭제"]
    M --> O["Release History 삭제"]
```

여기서 가장 중요한 차이는 다음과 같다.

**Helm Upgrade는 새로운 설정을 적용한다.**

**Helm Rollback은 과거 Revision의 배포 구성을 다시 적용한다.**

**Helm Uninstall은 Release가 관리하는 애플리케이션을 제거한다.**

**`--keep-history`는 리소스를 제거하면서 Release의 변경 이력을 보존한다.**

이 네 가지 개념을 함께 이해하면 Helm의 애플리케이션 생명주기를 체계적으로 관리할 수 있다.

---

### 정리

Helm Uninstall은 Kubernetes에 설치된 Helm Release를 제거하는 기능이다.

기본 명령어는 다음과 같다.

```bash
helm uninstall RELEASE_NAME
```

예를 들어 `my-release`를 삭제하려면 다음과 같이 작성한다.

```bash
helm uninstall my-release \
  -n wordpress-lab
```

Helm은 해당 Release가 관리하는 Kubernetes 리소스를 삭제하고 기본적으로 Release History도 제거한다.

다만 리소스에 적용된 삭제 정책과 생성 방식에 따라 일부 리소스는 남을 수 있다.

Helm은 `--keep-history` 옵션도 제공한다.

```bash
helm uninstall my-release \
  -n wordpress-lab \
  --keep-history
```

이 옵션은 애플리케이션 리소스를 제거하면서 Release History를 보존한다.

따라서 다음 명령어로 과거 Revision을 확인할 수 있다.

```bash
helm history my-release \
  -n wordpress-lab
```

삭제된 Release를 조회할 수도 있다.

```bash
helm list \
  -n wordpress-lab \
  --uninstalled
```

필요한 Revision이 보존되어 있다면 Rollback으로 복구할 수 있다.

```bash
helm rollback my-release 2 \
  -n wordpress-lab
```

이 경우 Rollback은 새로운 Revision을 생성한다.

예를 들어 Revision 2가 삭제된 상태에서 Revision 2로 Rollback하면 새로운 Revision 3이 생성될 수 있다.

반면 일반 Uninstall은 기본적으로 Release History를 제거하므로 기존 Revision을 조회하거나 해당 이력을 이용해 Rollback할 수 없게 된다.

또한 Helm Release 정보는 기본적으로 Kubernetes Secret에 저장된다.

따라서 Namespace까지 삭제하면 해당 Namespace에 저장된 Release Secret도 함께 삭제된다.

여기서 중요한 점은 Release 이력 보존과 실제 데이터 보존을 구분하는 것이다.

`--keep-history`는 Chart, Values, Manifest 등의 배포 정보를 보존하는 기능이다.

WordPress와 MariaDB의 실제 데이터까지 모두 백업하는 기능은 아니다.

따라서 PVC와 PV, 데이터베이스, 외부 스토리지 등에 대해서는 별도의 보존 및 복구 전략이 필요하다.

이번에 사용한 주요 명령어를 정리하면 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `helm uninstall` | Release 삭제 |
| `helm delete` | Uninstall 별칭 |
| `helm uninstall --keep-history` | Release 이력 보존 |
| `helm uninstall --dry-run` | 삭제 모의 실행 |
| `helm uninstall --wait` | 삭제 작업 완료 대기 |
| `helm uninstall --cascade` | Kubernetes 삭제 전파 방식 지정 |
| `helm uninstall --ignore-not-found` | Release가 없어도 성공 처리 |
| `helm list` | Release 목록 조회 |
| `helm list --deployed` | 배포 중인 Release 조회 |
| `helm list --uninstalled` | 이력이 보존된 삭제 Release 조회 |
| `helm history` | Release 변경 이력 조회 |
| `helm status` | Release 상태 조회 |
| `helm get values` | Release Values 조회 |
| `helm get manifest` | Release Manifest 조회 |
| `helm rollback` | 이전 Revision의 배포 구성 복구 |
| `kubectl get pods` | Pod 확인 |
| `kubectl get secrets` | Secret 및 Release Storage 확인 |
| `kubectl get pvc` | PVC 확인 |
| `kubectl get pv` | PV 확인 |

Helm의 가장 중요한 장점은 애플리케이션을 설치하는 것뿐 아니라 설치 이후의 변경과 삭제까지 Release 단위로 관리할 수 있다는 것이다.

애플리케이션이 여러 Kubernetes 리소스로 구성되어 있더라도 Helm을 사용하면 하나의 Release를 기준으로 관리할 수 있다.

또한 Release History를 활용하면 과거 설정을 조회하고 특정 Revision의 배포 구성을 다시 적용할 수 있다.

다만 Helm Uninstall이 모든 Kubernetes 데이터의 삭제를 의미하지는 않으며, `--keep-history` 역시 완전한 백업 기능은 아니다.

따라서 운영 환경에서는 Release 이력과 애플리케이션 데이터의 보존 정책을 구분하고, 삭제 이후 남아 있는 리소스를 확인하는 절차를 함께 구성하는 것이 중요하다.

#### 한 줄 요약

> Helm Uninstall은 Release가 관리하는 Kubernetes 리소스를 제거하는 명령어이다. 기본적으로 Release 이력까지 삭제하지만, `--keep-history` 옵션을 사용하면 Kubernetes 리소스를 제거하면서도 Revision 정보를 보존할 수 있다. 보존된 Revision은 Rollback을 통한 배포 구성 복구에 활용할 수 있으며, PVC·PV·데이터베이스 등의 실제 데이터는 별도의 삭제 및 백업 정책으로 관리해야 한다.

## 유용한 Helm 명령어

### Helm 유용한 명령어 완벽 정리: 자동 배포, 실패 복구, Chart 관리, Helm Diff 및 Helm Secrets

Helm은 Kubernetes 애플리케이션을 설치하고 관리하기 위한 패키지 관리자이다.

Helm을 사용하면 여러 Kubernetes 리소스를 Chart라는 패키지로 구성하고, Release라는 단위로 관리할 수 있다.

대표적으로 다음 명령어를 제공한다.

| 명령어 | 기능 |
|---|---|
| `helm install` | 새로운 Release 설치 |
| `helm upgrade` | 기존 Release 업그레이드 |
| `helm rollback` | 이전 Revision으로 복구 |
| `helm uninstall` | Release 삭제 |
| `helm history` | Release 변경 이력 조회 |

하지만 Helm을 실제로 사용하다 보면 이러한 기본 명령어만으로는 부족한 상황이 발생한다.

예를 들어 CI/CD 환경에서는 애플리케이션이 처음 배포되는 것인지, 이미 배포된 애플리케이션을 업그레이드하는 것인지에 따라 명령어를 구분해야 한다.

새로운 버전을 배포하는 과정에서 문제가 발생했다면 이전에 정상적으로 실행되던 버전으로 자동 복구해야 할 수도 있다.

또한 특정 Release가 어떤 Kubernetes Manifest를 사용하고 있는지 확인하거나, 새로운 Chart를 직접 만들어 배포해야 할 수도 있다.

비밀번호와 API Key 등의 민감한 설정을 Helm Values 파일에서 관리하는 경우에는 암호화도 필요하다.

Helm은 이러한 요구사항을 해결하기 위한 다양한 명령어와 플러그인을 제공한다.

이번에는 다음 기능들을 중심으로 살펴본다.

| 구분 | 명령어 | 주요 목적 |
|---|---|---|
| 자동 설치 및 업그레이드 | `helm upgrade --install` | Release 존재 여부에 따라 설치 또는 변경 |
| 배포 실패 복구 | `--atomic`, `--rollback-on-failure` | 실패한 배포를 이전 상태로 복구 |
| Release 정보 조회 | `helm get` | Values와 Manifest 확인 |
| Chart 검색 | `helm search` | 공개 Chart 및 등록된 Repository 검색 |
| Release 상태 확인 | `helm status` | 현재 배포 상태 및 안내 정보 조회 |
| Chart 생성 | `helm create` | 새로운 Chart 기본 구조 생성 |
| Chart 패키징 | `helm package` | Chart를 `.tgz` 파일로 생성 |
| 플러그인 관리 | `helm plugin` | Helm 확장 기능 설치 및 관리 |
| 변경 사항 비교 | `helm diff` | Upgrade와 Rollback 전후 비교 |
| Secret 암호화 | `helm secrets` | 암호화된 Values 파일 관리 |

이러한 기능들을 이해하면 Helm을 단순한 Kubernetes 설치 도구가 아니라 배포 자동화와 운영 관리에 활용할 수 있다.

---

### Helm Upgrade --install이란?

Helm에는 애플리케이션을 설치하는 명령어와 업그레이드하는 명령어가 존재한다.

새로운 애플리케이션을 설치하려면 다음 명령어를 사용한다.

```bash
helm install my-release ./my-chart
```

이미 설치된 애플리케이션을 변경하려면 다음 명령어를 사용한다.

```bash
helm upgrade my-release ./my-chart
```

여기서 문제가 발생한다.

CI/CD 파이프라인을 통해 애플리케이션을 배포한다고 가정하자.

최초 배포에서는 Release가 존재하지 않는다.

하지만 두 번째 배포부터는 이미 Release가 존재한다.

따라서 다음과 같이 분기 처리를 해야 한다고 생각할 수 있다.

```bash
if helm status my-release -n default >/dev/null 2>&1; then
    helm upgrade my-release ./my-chart
else
    helm install my-release ./my-chart
fi
```

이 스크립트는 Release가 존재하는지 확인하고 설치 또는 업그레이드 명령어를 실행한다.

하지만 Helm은 이러한 작업을 하나의 명령어로 처리할 수 있도록 지원한다.

바로 `--install` 옵션이다.

---

### --install 옵션의 동작 원리

`helm upgrade`에 `--install` 옵션을 추가하면 Release가 존재하는지에 따라 설치 또는 업그레이드를 수행한다.

기본 문법은 다음과 같다.

```bash
helm upgrade --install RELEASE_NAME CHART
```

예를 들어 다음 명령어를 실행한다.

```bash
helm upgrade --install my-release ./my-chart
```

Helm은 Release의 상태를 확인한다.

설치 대상 Release가 존재하지 않는다면 새로운 Release를 설치한다.

반대로 이미 설치된 Release가 존재한다면 해당 Release를 업그레이드한다.

```mermaid
flowchart TD
    A["helm upgrade --install"] --> B{"Release 존재 여부"}

    B -->|"존재하지 않음"| C["Helm Install"]
    B -->|"존재함"| D["Helm Upgrade"]

    C --> E["Revision 1 생성"]
    D --> F["새로운 Revision 생성"]

    E --> G["Kubernetes 리소스 적용"]
    F --> G
```

이 기능은 특히 배포 자동화에서 유용하다.

애플리케이션이 처음 배포되는지, 기존 애플리케이션을 변경하는 것인지에 관계없이 동일한 명령어를 사용할 수 있기 때문이다.

다만 `--install`은 **모든 Upgrade 실패를 Install로 처리하는 옵션이 아니다.**

Release가 존재하지만 권한 문제, 잘못된 Manifest, 리소스 충돌 등으로 Upgrade가 실패하면 해당 오류가 발생한다.

따라서 단순히 실패하면 무조건 새로 설치하는 기능으로 이해해서는 안 된다.

---

### --install 옵션을 이용한 배포

먼저 Release가 존재하지 않는다고 가정하자.

```bash
helm list -n helm-lab
```

아직 설치된 Release가 없다면 목록이 비어 있을 수 있다.

이 상태에서 일반적인 Upgrade를 실행하면 실패한다.

```bash
helm upgrade my-release ./my-chart \
  -n helm-lab
```

Release를 찾을 수 없다는 오류가 발생할 수 있다.

이제 `--install` 옵션을 추가한다.

```bash
helm upgrade --install my-release ./my-chart \
  -n helm-lab \
  --create-namespace
```

이 명령어에서는 Release가 존재하지 않으므로 Install이 수행된다.

정상적으로 설치되었다면 다음과 같은 정보를 확인할 수 있다.

```text
NAME: my-release
NAMESPACE: helm-lab
STATUS: deployed
REVISION: 1
```

이후 동일한 명령어를 다시 실행한다.

```bash
helm upgrade --install my-release ./my-chart \
  -n helm-lab
```

이번에는 기존 Release가 존재하므로 Upgrade가 수행된다.

성공적으로 새로운 Revision이 생성되었다면 다음과 같이 확인할 수 있다.

```text
NAME: my-release
NAMESPACE: helm-lab
STATUS: deployed
REVISION: 2
```

여기서 `--create-namespace`는 Install이 수행될 때 대상 Namespace가 존재하지 않으면 생성하도록 하는 옵션이다.

이미 존재하는 Namespace라면 별도로 생성하지 않는다.

---

### --install과 Values 파일을 함께 사용하기

실제 배포에서는 Chart의 기본 설정을 그대로 사용하기보다 환경별 Values 파일을 지정하는 경우가 많다.

예를 들어 다음 파일이 있다고 가정하자.

**values-production.yaml**

```yaml
replicaCount: 3

image:
  repository: example/backend-service
  tag: "1.2.0"

service:
  type: ClusterIP
  port: 8080
```

이 설정은 Replica를 3개 사용하고, 지정한 컨테이너 이미지로 애플리케이션을 배포하기 위한 예시이다.

실제 적용하려면 Chart Template이 해당 Values를 참조하도록 구현되어 있어야 한다.

다음 명령어로 배포한다.

```bash
helm upgrade --install my-release ./my-chart \
  -n production \
  --create-namespace \
  -f values-production.yaml
```

이 명령어는 Release가 존재하지 않으면 설치하고, 이미 존재한다면 설정을 적용하여 업그레이드한다.

다만 `--install` 옵션을 사용한다고 해서 항상 동일한 실행 결과가 보장되는 것은 아니다.

새로운 Chart 버전이나 Values가 전달되면 기존 리소스가 변경될 수 있다.

또한 기본값에 대한 변경과 기존 사용자 Values의 병합 규칙도 고려해야 한다.

따라서 운영 환경에서는 Chart 버전과 Values를 명시적으로 관리하는 것이 좋다.

---

### Helm Atomic과 자동 Rollback

Helm을 통해 애플리케이션을 업그레이드하는 과정에서는 다양한 오류가 발생할 수 있다.

예를 들어 Deployment의 Replica 수량을 변경했다고 가정하자.

기존 설정은 다음과 같다.

```yaml
replicaCount: 2
```

새로운 설정은 다음과 같다.

```yaml
replicaCount: 3
```

Helm Upgrade를 수행하면 Kubernetes Deployment의 원하는 Replica 수량이 변경된다.

하지만 새로운 Pod가 정상적으로 실행되지 않을 수도 있다.

대표적인 원인은 다음과 같다.

| 원인 | 발생할 수 있는 문제 |
|---|---|
| 잘못된 컨테이너 이미지 | `ImagePullBackOff` |
| 애플리케이션 시작 오류 | `CrashLoopBackOff` |
| CPU 또는 Memory 부족 | Pod 스케줄링 실패 |
| PVC 마운트 문제 | Pod 생성 및 실행 지연 |
| Readiness Probe 실패 | Pod가 Ready 상태로 전환되지 않음 |
| Kubernetes 리소스 설정 오류 | API 요청 실패 |

이러한 문제가 발생했을 때 이전에 성공한 Release로 복구하도록 지원하는 기능이 있다.

Helm 3에서는 일반적으로 `--atomic` 옵션을 사용했다.

Helm 4에서는 `--rollback-on-failure` 옵션을 사용한다.

---

### Helm 3의 --atomic 옵션

Helm 3에서는 다음과 같이 사용할 수 있다.

```bash
helm upgrade my-release ./my-chart \
  -n helm-lab \
  --atomic \
  --timeout 5m
```

이 명령어는 Upgrade 중 문제가 발생했을 때 이전에 성공한 Release로 Rollback을 수행한다.

`--atomic`을 사용하면 관련 리소스가 준비될 때까지 대기하는 기능도 활성화된다.

전체 동작은 다음과 같다.

```mermaid
flowchart TD
    A["Helm Upgrade"] --> B["새로운 Manifest 적용"]

    B --> C["Kubernetes 리소스 준비 확인"]

    C --> D{"Upgrade 성공 여부"}

    D -->|"성공"| E["새로운 Revision 유지"]

    D -->|"실패"| F["이전 성공 Revision 조회"]

    F --> G["Helm Rollback"]

    G --> H["이전 배포 구성 복구"]
```

여기서 Rollback이 성공했다면 Kubernetes 리소스의 구성을 이전 Release 기준으로 되돌릴 수 있다.

그러나 데이터베이스 변경이나 외부 시스템의 상태까지 모두 복구하는 것은 아니다.

따라서 `--atomic`이 애플리케이션 전체의 데이터 정합성을 완벽하게 보장한다고 이해해서는 안 된다.

---

### Helm 4의 --rollback-on-failure 옵션

Helm 4에서는 다음과 같이 작성한다.

```bash
helm upgrade my-release ./my-chart \
  -n helm-lab \
  --rollback-on-failure \
  --timeout 5m
```

이 옵션은 Upgrade가 실패했을 때 이전에 성공한 Release로 Rollback을 시도한다.

Helm 4에서는 `--rollback-on-failure`가 설정되면 `--wait`의 기본 전략으로 `watcher`가 적용된다.

따라서 Kubernetes 리소스의 준비 상태를 확인하면서 Upgrade 작업을 수행할 수 있다.

주요 옵션을 비교하면 다음과 같다.

| 항목 | Helm 3 | Helm 4 |
|---|---|---|
| 실패 시 복구 | `--atomic` | `--rollback-on-failure` |
| 복구 대상 | 이전 성공 Release | 이전 성공 Release |
| 준비 상태 대기 | 자동 활성화 | Watcher 대기 전략 적용 |
| Timeout | `--timeout` | `--timeout` |
| 복구 실패 가능성 | 존재 | 존재 |

다음 두 명령어는 의도하는 목적이 유사하다.

**Helm 3**

```bash
helm upgrade my-release ./my-chart \
  --atomic
```

**Helm 4**

```bash
helm upgrade my-release ./my-chart \
  --rollback-on-failure
```

하지만 옵션 이름과 내부 대기 전략이 완전히 동일하지는 않다.

실제 환경에서는 설치된 Helm 버전을 확인하고 그 버전에 맞는 옵션을 사용해야 한다.

---

### Timeout으로 자동 Rollback 동작 확인하기

자동 Rollback을 이해하기 위해 의도적으로 짧은 Timeout을 설정할 수 있다.

먼저 현재 Release의 상태를 확인한다.

```bash
helm list -n helm-lab
```

현재 Replica가 2개라고 가정하자.

```bash
kubectl get deployments -n helm-lab
```

출력 예시:

```text
NAME          READY   UP-TO-DATE   AVAILABLE
my-release    2/2     2            2
```

이제 Replica를 3개로 변경하면서 Timeout을 2초로 설정한다.

Helm 4에서는 다음과 같이 작성할 수 있다.

```bash
helm upgrade my-release ./my-chart \
  -n helm-lab \
  --set replicaCount=3 \
  --rollback-on-failure \
  --timeout 2s
```

여기서 옵션의 의미는 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `--set replicaCount=3` | Replica 수량을 3으로 지정 |
| `--rollback-on-failure` | Upgrade 실패 시 이전 성공 Release로 복구 |
| `--timeout 2s` | Kubernetes 작업에 대한 제한 시간을 2초로 설정 |

Kubernetes가 지정된 시간 안에 필요한 작업을 완료하지 못하면 Timeout으로 실패할 수 있다.

이 경우 Helm은 이전 성공 Release로 Rollback을 시도한다.

하지만 **Timeout을 2초로 설정했다고 해서 반드시 Upgrade가 실패하는 것은 아니다.**

리소스가 매우 빠르게 준비된다면 성공할 수도 있다.

반대로 Timeout이 지나치게 짧으면 실패한 Upgrade를 복구하는 Rollback 작업도 정상적으로 완료되지 못할 수 있다.

따라서 이 방법은 제한된 테스트 환경에서만 사용하는 것이 좋다.

실제 운영에서는 애플리케이션의 시작 시간, Readiness Probe, 데이터베이스 연결 시간 등을 고려하여 Timeout을 설정해야 한다.

---

### 자동 Rollback 이후 Revision 확인하기

Upgrade가 실패하고 자동 Rollback이 수행되었다면 Release History를 확인할 수 있다.

```bash
helm history my-release \
  -n helm-lab
```

예를 들어 다음과 같은 변경 이력이 생성될 수 있다.

```text
REVISION   STATUS       DESCRIPTION
1          superseded   Install complete
2          superseded   Upgrade complete
3          failed       Upgrade failed
4          deployed     Rollback to 2
```

여기서는 Revision 3의 Upgrade가 실패했다.

이후 이전에 성공했던 Revision 2로 Rollback되면서 Revision 4가 생성되었다.

중요한 점은 실패한 Revision이 반드시 사라지는 것은 아니라는 사실이다.

Helm은 실패한 배포 이력을 남기고 새로운 Revision으로 복구 작업을 기록할 수 있다.

따라서 현재 배포된 Revision이 4라고 해서 네 번의 정상적인 배포가 이루어졌다고 판단해서는 안 된다.

Revision은 성공한 배포뿐 아니라 실패와 Rollback을 포함한 변경 이력이다.

실제 상태를 확인하려면 다음 명령어를 함께 사용해야 한다.

```bash
helm history my-release -n helm-lab
```

```bash
helm status my-release -n helm-lab
```

```bash
kubectl get deployments,pods -n helm-lab
```

이렇게 Helm과 Kubernetes 상태를 함께 확인하면 배포 실패와 복구 과정을 더 정확하게 추적할 수 있다.

---

### Helm Get이란?

Helm은 설치된 Release에 대한 다양한 정보를 조회할 수 있도록 `helm get` 명령어를 제공한다.

대표적인 명령어는 다음과 같다.

| 명령어 | 기능 |
|---|---|
| `helm get manifest` | Release의 Kubernetes Manifest 조회 |
| `helm get values` | Release에 적용된 Values 조회 |
| `helm get notes` | Chart의 설치 후 안내 정보 조회 |
| `helm get hooks` | Release Hook 정보 조회 |
| `helm get metadata` | Release 메타데이터 조회 |
| `helm get all` | Release 관련 주요 정보 조회 |

이 중에서 가장 자주 활용하는 명령어는 `helm get manifest`와 `helm get values`이다.

두 명령어는 비슷해 보이지만 조회하는 데이터가 다르다.

---

### helm get manifest

`helm get manifest`는 해당 Release에 저장된 Kubernetes Manifest를 조회하는 명령어이다.

기본 문법은 다음과 같다.

```bash
helm get manifest RELEASE_NAME
```

예를 들어 다음 명령어를 실행한다.

```bash
helm get manifest my-release \
  -n helm-lab
```

이 명령어는 `my-release`를 배포할 때 사용된 Kubernetes Manifest를 출력한다.

WordPress Chart라면 다음과 같은 리소스가 포함될 수 있다.

```text
WordPress Release Manifest
├── Deployment
├── StatefulSet
├── Service
├── ConfigMap
├── Secret
└── PersistentVolumeClaim
```

실제 Manifest는 Chart 버전과 Values에 따라 달라진다.

또한 Helm Hook 등 일부 리소스는 별도의 명령어로 확인해야 할 수 있다.

#### Manifest를 파일로 저장하기

출력 결과가 너무 길다면 파일로 저장할 수 있다.

```bash
helm get manifest my-release \
  -n helm-lab \
  > my-release-manifest.yaml
```

이제 다음 명령어로 파일을 확인한다.

```bash
less my-release-manifest.yaml
```

특정 Kubernetes 리소스만 검색할 수도 있다.

```bash
grep -n "kind: Deployment" my-release-manifest.yaml
```

또는 yq를 활용하여 Deployment 정보만 추출할 수 있다.

```bash
yq '
  select(.kind == "Deployment")
' my-release-manifest.yaml
```

이렇게 하면 여러 Kubernetes 리소스가 포함된 Manifest에서 원하는 리소스만 확인할 수 있다.

#### 특정 Revision의 Manifest 확인하기

이전 Revision의 Manifest도 조회할 수 있다.

```bash
helm get manifest my-release \
  -n helm-lab \
  --revision 1
```

```bash
helm get manifest my-release \
  -n helm-lab \
  --revision 2
```

이 기능을 활용하면 Revision별 Kubernetes 리소스 구성을 비교할 수 있다.

다만 `helm get manifest`는 Helm Release에 저장된 Manifest를 조회한다.

운영 중 `kubectl edit` 등의 명령어로 직접 변경한 현재 리소스 상태와는 다를 수 있다.

실제 Kubernetes에 적용된 상태를 확인하려면 `kubectl get -o yaml`도 함께 사용해야 한다.

---

### helm get values

Helm Chart는 다양한 설정값을 사용한다.

예를 들어 다음과 같은 Values가 있다고 가정하자.

```yaml
replicaCount: 2

image:
  repository: nginx
  tag: "1.27"

service:
  type: ClusterIP
```

이러한 Values는 Helm Template Rendering 과정에서 Kubernetes Manifest를 생성하는 데 사용된다.

설치된 Release에 사용자가 어떤 값을 전달했는지 확인하려면 다음 명령어를 사용한다.

```bash
helm get values my-release \
  -n helm-lab
```

예를 들어 사용자가 다음 설정만 전달했다고 가정하자.

```yaml
replicaCount: 2
```

그러면 `helm get values`는 사용자 지정 Values를 중심으로 출력한다.

```yaml
replicaCount: 2
```

여기서 중요한 사실이 있다.

**`helm get values`는 기본적으로 Chart에 정의된 모든 기본값을 출력하는 명령어가 아니다.**

사용자가 전달한 Values를 조회한다.

Chart의 기본값까지 반영된 전체 설정을 확인하려면 `--all` 옵션을 사용해야 한다.

```bash
helm get values my-release \
  -n helm-lab \
  --all \
  -o yaml
```

두 명령어의 차이를 정리하면 다음과 같다.

| 명령어 | 조회 내용 |
|---|---|
| `helm get values` | 사용자 지정 Values |
| `helm get values --all` | Chart 기본값과 사용자 설정을 반영한 계산된 Values |
| `helm get values --revision 1` | Revision 1의 사용자 지정 Values |
| `helm get values --revision 1 --all` | Revision 1의 전체 계산된 Values |

이 기능을 이용하면 현재 Release가 어떤 설정을 사용하고 있는지 확인할 수 있다.

---

### Revision별 Values 비교하기

Helm의 Revision은 Release 변경 이력을 나타낸다.

예를 들어 다음과 같은 상황을 생각해보자.

| Revision | 작업 | replicaCount |
|---|---|---:|
| 1 | 최초 설치 | 1 |
| 2 | Upgrade | 2 |
| 3 | 실패한 Upgrade | 3 |
| 4 | Rollback | 2 |

각 Revision에서 어떤 Values를 사용했는지 확인하려면 다음과 같이 작성한다.

```bash
helm get values my-release \
  -n helm-lab \
  --revision 2 \
  --all \
  -o yaml
```

Replica 수량만 확인하고 싶다면 yq를 사용할 수 있다.

```bash
helm get values my-release \
  -n helm-lab \
  --revision 2 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력 예시:

```text
2
```

Revision 3도 조회한다.

```bash
helm get values my-release \
  -n helm-lab \
  --revision 3 \
  --all \
  -o yaml |
  yq '.replicaCount'
```

출력 예시:

```text
3
```

이렇게 하면 실패한 Revision에서 Replica 수량이 변경되었다는 사실을 확인할 수 있다.

다만 값이 달라졌다는 사실만으로 해당 값이 장애의 직접적인 원인이라고 판단할 수는 없다.

실제 장애 원인을 파악하려면 Kubernetes 이벤트, Pod 로그, Resource 설정, 외부 의존성 등을 함께 확인해야 한다.

---

### Helm Search란?

Helm Chart는 직접 작성할 수도 있지만 이미 공개된 Chart를 사용할 수도 있다.

예를 들어 다음과 같은 애플리케이션의 Chart가 제공된다.

| 애플리케이션 | 목적 |
|---|---|
| WordPress | 웹사이트 및 콘텐츠 관리 |
| MariaDB | 관계형 데이터베이스 |
| PostgreSQL | 관계형 데이터베이스 |
| Redis | 캐싱 및 데이터 저장 |
| Prometheus | 메트릭 수집 |
| Grafana | 모니터링 시각화 |
| Nginx | 웹 서버 |

이러한 Chart를 검색하기 위해 Helm은 `helm search` 명령어를 제공한다.

대표적인 검색 방식은 다음 두 가지이다.

```bash
helm search hub
```

```bash
helm search repo
```

두 명령어는 검색 대상이 다르다.

---

### helm search hub

`helm search hub`는 Artifact Hub 또는 지정된 Hub에서 Chart를 검색하는 명령어이다.

Artifact Hub는 여러 저장소에 공개된 Helm Chart를 검색할 수 있도록 지원하는 서비스이다.

예를 들어 다음 명령어를 실행한다.

```bash
helm search hub wordpress
```

이 명령어는 Artifact Hub에서 WordPress와 관련된 Chart를 검색한다.

검색 결과에는 서로 다른 제공자가 관리하는 WordPress Chart가 포함될 수 있다.

일반적으로 Chart 이름과 버전, 설명 등의 정보를 확인할 수 있다.

Repository URL까지 확인하려면 다음 옵션을 사용할 수 있다.

```bash
helm search hub wordpress --list-repo-url
```

이 옵션은 Chart를 제공하는 Repository 주소를 확인할 때 유용하다.

다만 Artifact Hub는 Chart 검색을 위한 카탈로그 역할을 한다.

실제 Chart 파일은 Chart Repository 또는 OCI Registry에서 제공한다.

따라서 검색 결과에 나타난 Chart가 현재 설치 가능한지, 실제 컨테이너 이미지까지 다운로드할 수 있는지는 별도로 확인해야 한다.

---

### helm search repo

`helm search repo`는 로컬에 등록된 Chart Repository를 검색한다.

먼저 등록된 Repository를 조회한다.

```bash
helm repo list
```

예를 들어 다음 Repository가 등록되어 있다고 가정하자.

```text
NAME      URL
bitnami   https://charts.bitnami.com/bitnami
```

이 상태에서 다음 명령어를 실행한다.

```bash
helm search repo wordpress
```

Helm은 로컬에 등록된 Repository의 인덱스 정보를 이용하여 WordPress Chart를 검색한다.

특정 Repository를 지정하여 검색할 수도 있다.

```bash
helm search repo bitnami/wordpress
```

MariaDB를 검색하려면 다음과 같이 작성한다.

```bash
helm search repo bitnami/mariadb
```

Chart의 여러 버전을 확인할 수도 있다.

```bash
helm search repo bitnami/wordpress --versions
```

두 검색 방식을 비교하면 다음과 같다.

| 항목 | `helm search hub` | `helm search repo` |
|---|---|---|
| 검색 대상 | Artifact Hub 또는 지정 Hub | 로컬에 등록된 Repository |
| Repository 등록 | 필요하지 않음 | 일반적으로 필요 |
| 검색 범위 | 여러 제공자의 Chart | 등록된 Repository |
| 검색 정보 | Hub의 패키지 메타데이터 | 로컬 Repository 인덱스 |
| 주요 목적 | 새로운 Chart 탐색 | 등록된 Chart 검색 및 버전 확인 |

새로운 오픈소스 Chart를 찾을 때는 `helm search hub`가 유용하다.

반면 이미 등록한 Repository에서 Chart를 검색하거나 특정 버전을 확인할 때는 `helm search repo`를 사용할 수 있다.

참고로 OCI Registry의 Chart는 전통적인 HTTP Repository와 검색 방식이 다를 수 있다.

OCI Chart는 Registry 주소를 이용해 직접 참조하거나 별도의 카탈로그에서 확인하는 방식으로 사용할 수 있다.

---

### Helm Status란?

`helm status`는 특정 Release의 현재 상태를 확인하는 명령어이다.

기본 문법은 다음과 같다.

```bash
helm status RELEASE_NAME
```

예를 들어 다음과 같이 실행한다.

```bash
helm status my-release \
  -n helm-lab
```

출력 예시:

```text
NAME: my-release
LAST DEPLOYED: <deployment-time>
NAMESPACE: helm-lab
STATUS: deployed
REVISION: 2
```

실제 출력에는 Chart가 제공하는 설치 후 안내 정보가 추가될 수 있다.

대표적인 조회 항목은 다음과 같다.

| 항목 | 의미 |
|---|---|
| NAME | Release 이름 |
| LAST DEPLOYED | 마지막 배포 시각 |
| NAMESPACE | Release가 속한 Namespace |
| STATUS | 현재 Helm Release 상태 |
| REVISION | 현재 Revision |
| NOTES | Chart의 설치 후 안내 정보 |

특히 WordPress Chart처럼 설치 이후 접속 주소와 관리자 계정 확인 방법을 제공하는 Chart에서는 `helm status`가 유용하다.

Chart는 `templates/NOTES.txt`를 통해 사용자에게 설치 후 안내 메시지를 제공할 수 있다.

이러한 안내 메시지만 확인하려면 다음 명령어를 사용할 수 있다.

```bash
helm get notes my-release \
  -n helm-lab
```

여기서 `helm status`는 Helm Release의 상태를 확인하는 명령어이다.

Kubernetes Pod가 실제로 Ready 상태인지 확인하려면 다음 명령어를 함께 사용해야 한다.

```bash
kubectl get pods -n helm-lab
```

Helm Release가 `deployed` 상태여도 Pod가 `CrashLoopBackOff`나 `ImagePullBackOff` 상태일 수 있다.

따라서 Helm 상태와 Kubernetes 실행 상태를 구분하는 것이 중요하다.

---

### Helm Create란?

Helm은 이미 만들어진 Chart를 설치하는 것뿐 아니라 사용자가 직접 Chart를 생성할 수 있도록 지원한다.

이때 사용하는 명령어가 `helm create`이다.

기본 문법은 다음과 같다.

```bash
helm create CHART_NAME
```

예를 들어 다음 명령어를 실행한다.

```bash
helm create my-own-chart
```

Helm은 `my-own-chart`라는 디렉터리를 생성한다.

이 디렉터리에는 Helm Chart를 만들기 위한 기본 파일과 Template이 포함된다.

대표적인 구조는 다음과 같다.

```text
my-own-chart/
├── .helmignore
├── Chart.yaml
├── values.yaml
├── charts/
└── templates/
    ├── deployment.yaml
    ├── service.yaml
    ├── ingress.yaml
    ├── serviceaccount.yaml
    ├── _helpers.tpl
    ├── NOTES.txt
    └── tests/
```

실제 생성되는 파일은 Helm 버전에 따라 달라질 수 있다.

각 파일의 역할을 살펴보자.

| 파일 | 역할 |
|---|---|
| `Chart.yaml` | Chart 이름, 버전, 설명 등의 메타데이터 |
| `values.yaml` | Template에서 사용하는 기본 설정값 |
| `templates/` | Kubernetes Manifest를 생성하기 위한 Template |
| `charts/` | 의존 Chart 저장 |
| `.helmignore` | Chart 패키징에서 제외할 파일 지정 |
| `_helpers.tpl` | Chart Template에서 재사용할 함수 정의 |
| `NOTES.txt` | 설치 후 사용자에게 제공할 안내 정보 |
| `tests/` | Chart 테스트를 위한 리소스 정의 |

Helm Create는 완성된 운영용 Chart를 자동으로 생성하는 기능은 아니다.

애플리케이션에 맞게 수정할 수 있는 기본 구조를 생성한다.

따라서 사용자는 자신의 애플리케이션 요구사항에 따라 Template과 Values를 수정해야 한다.

---

### Helm Chart의 Chart.yaml 이해하기

`helm create`로 생성된 Chart에는 `Chart.yaml` 파일이 존재한다.

이 파일은 Chart의 메타데이터를 정의한다.

예를 들어 다음과 같은 내용을 가질 수 있다.

```yaml
apiVersion: v2
name: my-own-chart
description: A Helm chart for Kubernetes
type: application
version: 0.1.0
appVersion: "1.0.0"
```

위 YAML은 Helm 3에서 사용하는 Chart API v2 형식의 예시이다.

Helm 4에서는 Chart API v3도 지원하므로 실제 생성되는 파일의 `apiVersion`은 설치된 Helm 버전과 생성 옵션에 따라 달라질 수 있다.

각 필드의 의미는 다음과 같다.

| 필드 | 의미 |
|---|---|
| `apiVersion` | Chart API 버전 |
| `name` | Chart 이름 |
| `description` | Chart 설명 |
| `type` | Chart 유형 |
| `version` | Chart 패키지 버전 |
| `appVersion` | 애플리케이션 버전 메타데이터 |

여기서 중요한 필드는 `version`이다.

Helm은 Chart를 패키징할 때 이 값을 파일 이름에 사용한다.

예를 들어 Chart 이름이 `my-own-chart`이고 버전이 `0.1.0`이라면 다음과 같은 파일이 생성된다.

```text
my-own-chart-0.1.0.tgz
```

이러한 구조를 통해 Helm은 Chart의 버전을 구분하고 관리할 수 있다.

---

### Helm Values와 Template의 관계

Helm Chart의 핵심은 Values와 Template의 조합이다.

예를 들어 다음과 같은 Values 파일을 작성했다고 가정하자.

**values.yaml**

```yaml
replicaCount: 2

image:
  repository: nginx
  tag: "1.27"

service:
  type: ClusterIP
  port: 80
```

이제 Deployment Template에서 해당 값을 사용할 수 있다.

**templates/deployment.yaml의 주요 부분**

```yaml
spec:
  replicas: {{ .Values.replicaCount }}

  template:
    spec:
      containers:
        - name: nginx
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
```

이 코드는 Helm Template 문법을 사용한다.

`.Values.replicaCount`는 `values.yaml`에 정의한 Replica 수량을 참조한다.

`.Values.image.repository`는 컨테이너 이미지 Repository를 참조한다.

`.Values.image.tag`는 이미지 태그를 참조한다.

Helm이 Template을 렌더링하면 다음과 같은 Kubernetes Manifest가 생성된다.

```yaml
spec:
  replicas: 2

  template:
    spec:
      containers:
        - name: nginx
          image: "nginx:1.27"
```

이러한 과정을 Template Rendering이라고 한다.

```mermaid
flowchart TD
    A["values.yaml"] --> B["Helm Template Engine"]

    C["templates/deployment.yaml"] --> B

    B --> D["Rendered Deployment"]

    D --> E["replicas: 2"]
    D --> F["image: nginx:1.27"]
```

이처럼 Helm Chart는 설정과 Kubernetes 리소스 구조를 분리할 수 있도록 지원한다.

따라서 동일한 Chart를 개발 환경과 운영 환경에서 재사용하면서 각 환경에 맞는 Values를 적용할 수 있다.

---

### Helm Create 이후 Chart 검사하기

Chart를 생성했다면 실제로 설치하기 전에 기본적인 검사를 수행하는 것이 좋다.

Helm은 `helm lint` 명령어를 제공한다.

```bash
helm lint ./my-own-chart
```

정상적으로 검사되면 다음과 유사한 결과가 출력된다.

```text
1 chart(s) linted, 0 chart(s) failed
```

`helm lint`는 Chart의 기본적인 구조와 Template 관련 문제를 확인하는 데 사용한다.

하지만 모든 Kubernetes 실행 오류를 검출하는 것은 아니다.

따라서 최종 Manifest도 확인해야 한다.

```bash
helm template happy-dogs ./my-own-chart
```

이 명령어는 `happy-dogs`라는 Release 이름을 사용한다고 가정하고 Chart Template을 렌더링한다.

실제 Kubernetes 클러스터에 리소스를 생성하지는 않는다.

이렇게 하면 Chart가 어떤 Kubernetes Manifest로 변환되는지 확인할 수 있다.

---

### Helm Package란?

`helm create`를 사용하면 Chart가 디렉터리 형태로 생성된다.

하지만 Helm Chart를 다른 환경에 전달하거나 Repository에 업로드하려면 패키지 형태로 만드는 것이 편리하다.

이때 사용하는 명령어가 `helm package`이다.

기본 문법은 다음과 같다.

```bash
helm package CHART_DIRECTORY
```

앞에서 생성한 Chart를 패키징해보자.

```bash
helm package ./my-own-chart
```

Helm은 Chart의 `Chart.yaml`에 정의된 이름과 버전을 확인한다.

예를 들어 다음과 같은 정보가 있다면,

```yaml
name: my-own-chart
version: 0.1.0
```

다음 패키지를 생성한다.

```text
my-own-chart-0.1.0.tgz
```

출력 예시:

```text
Successfully packaged chart and saved it to:
my-own-chart-0.1.0.tgz
```

실제 경로와 버전은 Chart의 설정에 따라 달라진다.

이 `.tgz` 파일에는 Chart의 주요 구성 파일들이 포함된다.

```text
my-own-chart-0.1.0.tgz
│
└── my-own-chart/
    ├── Chart.yaml
    ├── values.yaml
    ├── templates/
    └── charts/
```

패키징 과정에서는 `.helmignore`에 지정된 파일들이 제외될 수 있다.

따라서 Chart를 패키징하기 전에 불필요한 파일이나 민감한 정보가 포함되지 않았는지 확인하는 것이 좋다.

---

### 패키징한 Chart 설치하기

Helm은 디렉터리뿐 아니라 `.tgz` 형태의 Chart 패키지도 설치할 수 있다.

예를 들어 다음 패키지가 있다고 가정하자.

```text
my-own-chart-0.1.0.tgz
```

이 패키지를 설치하려면 다음과 같이 작성한다.

```bash
helm install happy-dogs ./my-own-chart-0.1.0.tgz \
  -n helm-lab \
  --create-namespace
```

이 명령어에서 `happy-dogs`는 Release 이름이다.

`my-own-chart-0.1.0.tgz`는 설치에 사용할 Chart 패키지이다.

즉 Chart 이름과 Release 이름은 다르다.

설치 이후 Release를 확인한다.

```bash
helm list -n helm-lab
```

출력 예시:

```text
NAME         NAMESPACE   REVISION   STATUS
happy-dogs   helm-lab    1          deployed
```

Kubernetes 리소스도 확인한다.

```bash
kubectl get deployments,pods,services \
  -n helm-lab
```

Chart의 Template과 Values가 정상적으로 구성되어 있고 이미지 다운로드에 문제가 없다면 관련 Kubernetes 리소스가 실행될 수 있다.

이처럼 Helm은 Chart를 로컬 디렉터리 또는 패키지 파일 형태로 설치할 수 있다.

---

### Helm Chart 패키징과 배포 구조

Chart를 생성하고 배포하는 전체 과정은 다음과 같다.

```mermaid
flowchart TD
    A["helm create"] --> B["Chart Directory 생성"]

    B --> C["Chart.yaml 작성"]
    B --> D["values.yaml 작성"]
    B --> E["templates 작성"]

    C --> F["helm lint"]
    D --> F
    E --> F

    F --> G["helm template"]

    G --> H["helm package"]

    H --> I["my-own-chart-0.1.0.tgz"]

    I --> J["helm install"]

    J --> K["Kubernetes Resources"]
```

실무에서는 생성한 Chart를 Git Repository에서 관리하고, CI/CD 파이프라인에서 검사한 다음 패키징할 수 있다.

또한 패키지를 Chart Repository나 OCI Registry에 업로드하여 여러 환경에서 재사용할 수도 있다.

이러한 방식은 애플리케이션 배포 구성을 버전별로 관리하는 데 유용하다.

---

### Helm Plugin이란?

Helm은 기본 명령어 외에도 플러그인을 통해 기능을 확장할 수 있다.

플러그인은 Helm 프로젝트 외부에서 개발된 기능을 Helm CLI 명령어 형태로 사용할 수 있도록 지원한다.

예를 들어 Helm Diff 플러그인을 설치하면 다음 명령어를 사용할 수 있다.

```bash
helm diff
```

Helm Secrets 플러그인을 설치하면 다음과 같은 명령어를 사용할 수 있다.

```bash
helm secrets
```

이처럼 플러그인은 Helm의 기본 명령 체계를 확장하는 역할을 한다.

대표적으로 다음과 같은 플러그인이 있다.

| 플러그인 | 목적 |
|---|---|
| Helm Diff | Release 변경 사항 비교 |
| Helm Secrets | 암호화된 Values 관리 |
| Helm Push 관련 도구 | Chart 패키지 배포 및 저장소 연동 |
| 다양한 운영 확장 플러그인 | 특정 환경의 배포 및 관리 기능 확장 |

플러그인의 지원 버전과 설치 방식은 프로젝트마다 다르다.

특히 Helm 4에서는 플러그인 패키징과 검증 방식이 변경되었으므로 호환성을 확인해야 한다.

---

### Helm Plugin 명령어

설치된 플러그인을 확인하려면 다음 명령어를 사용한다.

```bash
helm plugin list
```

출력 예시:

```text
NAME      VERSION   DESCRIPTION
diff      ...       Preview helm upgrade changes
secrets   ...       Secrets management
```

설치한 플러그인에 따라 목록은 달라진다.

주요 플러그인 관리 명령어는 다음과 같다.

| 명령어 | 기능 |
|---|---|
| `helm plugin install` | 플러그인 설치 |
| `helm plugin list` | 설치된 플러그인 조회 |
| `helm plugin update` | 플러그인 업데이트 |
| `helm plugin uninstall` | 플러그인 삭제 |

예를 들어 Helm Diff 플러그인을 제거하려면 다음과 같이 실행한다.

```bash
helm plugin uninstall diff
```

플러그인 설치는 외부 프로그램을 실행할 수 있는 기능을 추가하는 작업이다.

따라서 신뢰할 수 있는 프로젝트인지 확인하고, 플러그인의 버전과 배포 파일의 출처를 검증하는 것이 좋다.

---

### Helm Diff란?

Helm Diff는 Kubernetes에 배포된 Release와 새롭게 적용할 Chart 또는 Values의 차이를 비교하는 플러그인이다.

Helm Upgrade를 실행하면 Kubernetes 리소스가 실제로 변경된다.

하지만 운영 환경에서는 변경 사항을 적용하기 전에 어떤 리소스가 수정될지 확인하는 것이 중요하다.

예를 들어 다음과 같은 기존 설정이 있다고 가정하자.

```yaml
replicaCount: 2
```

이제 Replica 수량을 3으로 변경하려고 한다.

```yaml
replicaCount: 3
```

일반적인 Helm Upgrade를 실행하면 다음과 같다.

```bash
helm upgrade happy-dogs ./my-own-chart \
  -n helm-lab \
  --set replicaCount=3
```

이 명령어는 Kubernetes 리소스를 실제로 변경한다.

반면 Helm Diff를 사용하면 변경될 내용을 먼저 확인할 수 있다.

```bash
helm diff upgrade happy-dogs ./my-own-chart \
  -n helm-lab \
  --set replicaCount=3
```

이 명령어는 현재 Release의 Manifest와 새로운 설정으로 렌더링한 Manifest를 비교한다.

실제 Upgrade를 수행하지 않는다.

---

### Helm Diff 설치하기

Helm 3.18 이상에서는 호환되는 Helm Diff 버전을 다음과 같이 설치할 수 있다.

```bash
helm plugin install https://github.com/databus23/helm-diff
```

다만 Helm 4에서는 플러그인 서명 검증 방식이 변경되었다.

Helm Diff 프로젝트는 Helm 4에서 서명된 패키지를 설치하는 방법을 제공한다.

먼저 배포자의 공개키를 가져온다.

```bash
curl -fsSL \
  https://github.com/databus23.gpg \
  -o helm-diff-public-key.asc
```

공개키를 가져오기 전에 공식적으로 게시된 Fingerprint와 일치하는지 확인해야 한다.

```bash
gpg --show-keys --with-fingerprint helm-diff-public-key.asc
```

공식 프로젝트에서 게시한 Fingerprint를 확인한 뒤 신뢰할 수 있는 키를 가져온다.

```bash
gpg --import helm-diff-public-key.asc
```

운영체제와 아키텍처를 확인한다.

```bash
OS_NAME=$(uname -s | tr '[:upper:]' '[:lower:]' | sed 's/darwin/macos/')

ARCH=$(uname -m | sed \
  -e 's/x86_64/amd64/' \
  -e 's/aarch64/arm64/')
```

Helm 4에서는 공식 릴리스 패키지를 이용하여 설치할 수 있다.

```bash
helm plugin install \
  "https://github.com/databus23/helm-diff/releases/latest/download/helm-diff-${OS_NAME}-${ARCH}.tgz"
```

정상적으로 설치되었다면 다음 명령어를 실행할 수 있다.

```bash
helm diff version
```

또는 다음 명령어로 사용 가능한 기능을 확인한다.

```bash
helm diff --help
```

실제 운영 환경에서는 최신 버전을 자동으로 사용하는 방식보다 검증된 플러그인 버전을 명시적으로 설치하는 방식이 재현성 측면에서 유리하다.

---

### Helm Diff Revision

Helm Diff는 이미 생성된 두 Revision을 비교할 수 있다.

기본 문법은 다음과 같다.

```bash
helm diff revision RELEASE_NAME REVISION1 REVISION2
```

예를 들어 다음 명령어를 실행한다.

```bash
helm diff revision happy-dogs 1 2 \
  -n helm-lab
```

이 명령어는 Revision 1과 Revision 2의 Manifest를 비교한다.

예를 들어 다음과 같은 차이가 있다고 가정하자.

**Revision 1**

```yaml
spec:
  replicas: 1
```

**Revision 2**

```yaml
spec:
  replicas: 2
```

Helm Diff는 다음과 유사한 결과를 출력할 수 있다.

```diff
 spec:
-  replicas: 1
+  replicas: 2
```

여기서 `-`는 이전 Revision에 존재하던 값을 나타낸다.

`+`는 새로운 Revision에 적용된 값을 나타낸다.

따라서 Replica 수량이 1에서 2로 변경되었음을 확인할 수 있다.

이 기능은 Upgrade 이후 어떤 Kubernetes 설정이 변경되었는지 추적할 때 유용하다.

---

### Helm Diff Upgrade

`helm diff revision`은 이미 저장된 두 Revision을 비교한다.

반면 `helm diff upgrade`는 실제 Upgrade를 실행하기 전에 변경 사항을 확인한다.

기본 문법은 다음과 같다.

```bash
helm diff upgrade RELEASE_NAME CHART [FLAGS]
```

예를 들어 현재 Replica 수량이 2개라고 가정하자.

다음 명령어를 실행한다.

```bash
helm diff upgrade happy-dogs ./my-own-chart \
  -n helm-lab \
  --set replicaCount=3
```

이 명령어는 현재 Manifest와 새로운 설정을 적용한 Manifest를 비교한다.

출력 예시:

```diff
 spec:
-  replicas: 2
+  replicas: 3
```

이 결과를 통해 Upgrade를 수행하면 Replica 수량이 2에서 3으로 변경된다는 사실을 미리 확인할 수 있다.

다만 Helm Diff가 모든 실제 실행 결과를 보장하는 것은 아니다.

예를 들어 Manifest가 정상적으로 생성되더라도 컨테이너 이미지 다운로드나 애플리케이션 실행 단계에서 문제가 발생할 수 있다.

따라서 Helm Diff는 배포 전 변경 사항을 검토하기 위한 기능으로 이해해야 한다.

---

### Helm Diff Rollback

Helm Diff는 Rollback을 수행하기 전에도 변경 사항을 확인할 수 있다.

기본 문법은 다음과 같다.

```bash
helm diff rollback RELEASE_NAME REVISION
```

예를 들어 현재 Revision이 2이고 Revision 1로 되돌리려고 한다고 가정하자.

```bash
helm diff rollback happy-dogs 1 \
  -n helm-lab
```

이 명령어는 현재 배포된 Release와 Revision 1의 Manifest를 비교한다.

현재 Replica 수량이 2이고 Revision 1의 Replica 수량이 1이었다면 다음과 같은 결과를 확인할 수 있다.

```diff
 spec:
-  replicas: 2
+  replicas: 1
```

이렇게 Rollback을 실제로 수행하기 전에 어떤 변경이 발생할지 확인할 수 있다.

세 가지 Helm Diff 명령어의 차이는 다음과 같다.

| 명령어 | 비교 대상 | 주요 목적 |
|---|---|---|
| `helm diff revision` | 저장된 두 Revision | 과거 변경 이력 분석 |
| `helm diff upgrade` | 현재 Release와 새로운 Chart/Values | Upgrade 전 변경 사항 확인 |
| `helm diff rollback` | 현재 Release와 Rollback 대상 Revision | Rollback 전 변경 사항 확인 |

실무에서는 이러한 기능을 배포 승인 과정에 포함할 수 있다.

예를 들어 CI/CD 파이프라인에서 Helm Diff 결과를 생성하고, 실제 변경될 리소스를 검토한 후 배포하는 방식이다.

---

### Helm Secrets란?

Helm Chart는 Values 파일을 사용하여 애플리케이션 설정을 관리한다.

하지만 모든 설정을 평문으로 저장하는 것은 적절하지 않다.

예를 들어 다음과 같은 값들이 존재할 수 있다.

```yaml
mariadb:
  auth:
    rootPassword: "example-root-password"
    password: "example-user-password"

wordpressPassword: "example-wordpress-password"
```

이러한 파일이 Git Repository에 그대로 저장된다면 Repository 접근 권한을 가진 사용자가 비밀번호를 확인할 수 있다.

또한 실수로 외부 Repository에 Push하거나 로그에 출력하는 경우 민감한 정보가 노출될 수 있다.

이를 방지하기 위해 Helm Secrets를 사용할 수 있다.

Helm Secrets는 SOPS 등의 암호화 도구와 연동하여 **암호화된 Helm Values 파일을 관리하고, 배포 시 필요한 값을 복호화하여 Helm에 전달하는 플러그인**이다.

전체 구조는 다음과 같다.

```mermaid
flowchart TD
    A["평문 Values 파일"] --> B["SOPS 암호화"]

    B --> C["암호화된 secrets.yaml"]

    C --> D["Git Repository"]

    D --> E["Helm Secrets"]

    E --> F["복호화 키 접근"]

    F --> G["배포 시 복호화"]

    G --> H["Helm Install / Upgrade"]

    H --> I["Kubernetes API Server"]

    I --> J["Kubernetes Secret"]
```

여기서 중요한 점은 Helm Secrets 자체가 모든 암호화 기능을 직접 구현하는 것이 아니라는 사실이다.

Helm Secrets는 SOPS와 같은 암호화 도구를 활용하여 Helm과 연결하는 역할을 한다.

---

### Kubernetes Secret과 Helm Secrets의 차이

두 기능은 이름이 비슷하지만 목적이 다르다.

Kubernetes Secret은 Kubernetes 리소스이다.

Helm Secrets는 Helm Values 파일의 암호화와 복호화를 지원하는 플러그인이다.

| 구분 | Kubernetes Secret | Helm Secrets |
|---|---|---|
| 종류 | Kubernetes API 리소스 | Helm 플러그인 |
| 목적 | 클러스터에서 민감한 데이터 관리 | 배포 설정 파일의 민감한 값 보호 |
| 데이터 저장 | Kubernetes API 및 저장소 | 암호화된 파일 또는 외부 Secret Backend |
| 암호화 | 클러스터 저장 시 암호화 설정 가능 | SOPS 등의 도구 활용 |
| 사용 시점 | 애플리케이션 실행 | 배포 전 설정 처리 |
| 대표 도구 | kubectl | Helm Secrets, SOPS |

Kubernetes Secret의 `data` 필드는 Base64 인코딩 형태로 표현된다.

하지만 Base64는 암호화가 아니다.

따라서 Base64로 저장된 값은 쉽게 디코딩할 수 있다.

반면 SOPS는 실제 암호화 알고리즘을 사용하여 값을 보호한다.

이러한 차이를 이해해야 한다.

---

### Helm Secrets를 사용하기 위한 구성 요소

Helm Secrets를 사용하려면 다음과 같은 도구가 필요하다.

| 도구 | 역할 |
|---|---|
| Helm CLI | Kubernetes Chart 설치 및 관리 |
| Helm Secrets | 암호화된 Values 파일과 Helm 연결 |
| SOPS | Values 파일 암호화 및 복호화 |
| GPG 또는 age | 암호화 키 관리 |
| Kubernetes | 애플리케이션 실행 환경 |

SOPS는 GPG, age, AWS KMS, Google Cloud KMS, Azure Key Vault 등 여러 키 관리 방식을 지원한다.

여기서는 GPG를 사용하는 방법을 살펴본다.

GPG는 공개키와 개인키를 이용한 암호화 및 서명 기능을 제공한다.

일반적으로 공개키는 데이터를 암호화하는 데 사용하고, 개인키는 복호화에 필요한 역할을 수행한다.

SOPS는 이러한 키 관리 기능을 이용하여 파일의 데이터를 암호화한다.

실제 운영에서는 키를 안전하게 보관하고 접근 권한을 관리하는 것이 중요하다.

---

### SOPS 설치하기

macOS에서는 Homebrew를 사용하여 SOPS와 GPG를 설치할 수 있다.

```bash
brew install sops gnupg
```

설치 후 SOPS 버전을 확인한다.

```bash
sops --version
```

GPG 버전도 확인한다.

```bash
gpg --version
```

정상적으로 설치되었다면 각 도구의 버전 정보가 출력된다.

Linux 환경에서는 운영체제에서 제공하는 패키지 관리자나 공식 배포 바이너리를 이용할 수 있다.

다만 SOPS와 GPG는 별도 도구이므로 둘 다 설치되어 있는지 확인해야 한다.

---

### GPG 키 생성하기

SOPS를 이용해 GPG 기반으로 파일을 암호화하려면 사용할 키가 필요하다.

GPG 키를 생성하려면 다음 명령어를 실행한다.

```bash
gpg --full-generate-key
```

이 명령어는 대화형으로 키 생성 과정을 진행한다.

일반적으로 다음 정보를 지정하게 된다.

| 항목 | 의미 |
|---|---|
| Key Type | 생성할 키의 유형 |
| Key Size 또는 Curve | 암호화 알고리즘에 따른 키 설정 |
| Expiration | 키 만료 기간 |
| Name | 키 소유자 식별 정보 |
| Email | 키 소유자 식별 정보 |
| Passphrase | 개인키 보호를 위한 암호 |

키 생성이 완료되었다면 다음 명령어로 확인한다.

```bash
gpg --list-keys
```

개인키 목록도 확인할 수 있다.

```bash
gpg --list-secret-keys
```

생성한 키의 Fingerprint를 확인하려면 다음과 같이 실행한다.

```bash
gpg --fingerprint
```

출력 예시:

```text
pub   rsa4096 2026-12-01 [SC]
      1234 5678 90AB CDEF 1234  5678 90AB CDEF 1234 5678
uid           Example User <example@example.com>
```

위 Fingerprint는 형식을 설명하기 위한 예시이다.

실제로 사용할 때는 자신의 GPG 키에 해당하는 Fingerprint를 확인해야 한다.

운영 환경에서는 개인키에 Passphrase를 설정하고 안전하게 관리해야 한다.

개인키를 분실하면 해당 키로만 복호화할 수 있는 파일에 접근하지 못할 수 있다.

따라서 키 백업과 복구 정책도 함께 마련하는 것이 좋다.

---

### SOPS 설정 파일 작성하기

SOPS는 `.sops.yaml` 파일을 이용하여 암호화 규칙을 정의할 수 있다.

예를 들어 다음과 같은 프로젝트 구조가 있다고 가정하자.

```text
helm-project/
├── .sops.yaml
├── values.yaml
├── secrets.yaml
└── my-own-chart/
```

여기서 `secrets.yaml`은 민감한 설정값을 저장하는 파일이다.

`.sops.yaml`에서는 어떤 키를 사용하여 파일을 암호화할지 지정한다.

```yaml
creation_rules:
  - path_regex: 'secrets\.yaml$'
    pgp: 'YOUR_GPG_FINGERPRINT'
```

`YOUR_GPG_FINGERPRINT`에는 실제 GPG 키의 Fingerprint를 입력한다.

각 설정의 의미는 다음과 같다.

| 설정 | 의미 |
|---|---|
| `creation_rules` | 암호화 규칙 목록 |
| `path_regex` | 암호화 규칙을 적용할 파일 경로 패턴 |
| `pgp` | 암호화에 사용할 GPG 공개키 Fingerprint |

이 설정은 `secrets.yaml`에 해당하는 파일을 암호화할 때 지정한 GPG 키를 사용하도록 하는 예시이다.

SOPS는 이 설정을 기반으로 암호화에 필요한 키 정보를 결정한다.

`.sops.yaml`에는 일반적으로 공개키의 Fingerprint를 저장한다.

개인키 자체를 저장해서는 안 된다.

---

### Secret Values 파일 작성하기

이제 WordPress와 MariaDB에서 사용할 민감한 값을 작성해보자.

**secrets.yaml**

```yaml
mariadb:
  auth:
    rootPassword: "change-this-root-password"
    password: "change-this-user-password"

wordpressPassword: "change-this-wordpress-password"
```

이 YAML은 Bitnami WordPress Chart에서 사용하는 주요 인증 관련 Values의 구조를 나타낸다.

실제 설정 가능한 Key는 Chart 버전에 따라 확인해야 한다.

여기서 `rootPassword`는 MariaDB의 root 계정 비밀번호를 의미한다.

`password`는 WordPress가 데이터베이스에 접속할 때 사용하는 계정의 비밀번호이다.

`wordpressPassword`는 WordPress 관리자 계정 비밀번호를 의미한다.

위 값들은 구조를 설명하기 위한 예시이며 실제 서비스에서는 충분히 강한 비밀번호를 사용해야 한다.

또한 이 파일은 아직 평문 상태이다.

따라서 Git에 저장하기 전에 암호화해야 한다.

---

### SOPS로 Values 파일 암호화하기

작성한 `secrets.yaml`을 암호화하려면 다음 명령어를 사용할 수 있다.

```bash
sops --encrypt --in-place secrets.yaml
```

이 명령어는 다음과 같이 동작한다.

| 옵션 | 의미 |
|---|---|
| `--encrypt` | 파일 암호화 |
| `--in-place` | 원본 파일에 결과 반영 |
| `secrets.yaml` | 암호화할 파일 |

SOPS는 `.sops.yaml`에 정의된 암호화 규칙을 확인하고 파일을 암호화한다.

암호화가 완료되면 다음과 유사한 형태가 된다.

```yaml
mariadb:
  auth:
    rootPassword: ENC[AES256_GCM,data:...,iv:...,tag:...,type:str]
    password: ENC[AES256_GCM,data:...,iv:...,tag:...,type:str]

wordpressPassword: ENC[AES256_GCM,data:...,iv:...,tag:...,type:str]

sops:
  pgp:
    - fp: YOUR_GPG_FINGERPRINT
      enc: |
        -----BEGIN PGP MESSAGE-----
        ...
        -----END PGP MESSAGE-----

  version: "..."
```

위 내용은 구조를 설명하기 위한 축약 예시이다.

실제 SOPS 파일에는 암호화된 값과 복호화에 필요한 추가 메타데이터가 포함된다.

여기서 중요한 점이 있다.

**SOPS는 기본적으로 YAML의 Key 구조를 유지하면서 Value를 암호화한다.**

따라서 암호화된 파일을 열어보면 어떤 설정 항목이 존재하는지는 확인할 수 있다.

하지만 암호화된 값 자체는 복호화 권한 없이는 확인하기 어렵다.

이러한 구조 덕분에 파일의 형태를 유지하면서 민감한 정보를 보호할 수 있다.

---

### SOPS 암호화와 복호화의 내부 구조

SOPS는 일반적으로 데이터 암호화 키를 이용하여 값을 암호화하고, 해당 데이터 키를 GPG 등의 키 관리 방식으로 보호한다.

개념적으로 다음과 같은 구조이다.

```mermaid
flowchart TD
    A["평문 secrets.yaml"] --> B["SOPS"]

    B --> C["데이터 암호화 키 생성"]

    C --> D["AES-GCM 기반 데이터 암호화"]

    C --> E["GPG 공개키로 데이터 키 보호"]

    D --> F["암호화된 YAML 값"]
    E --> G["암호화된 데이터 키"]

    F --> H["암호화된 secrets.yaml"]
    G --> H

    H --> I["SOPS Decrypt"]

    I --> J["GPG 개인키로 데이터 키 복구"]

    J --> K["YAML 값 복호화"]
```

여기서 GPG 공개키와 개인키의 역할을 구분해야 한다.

공개키는 암호화를 수행하는 데 활용할 수 있다.

개인키는 복호화 과정에서 필요하다.

따라서 공개키 정보는 프로젝트의 암호화 설정에 포함할 수 있지만 개인키는 별도로 안전하게 관리해야 한다.

---

### SOPS로 암호화된 파일 복호화하기

암호화한 파일을 다시 확인하려면 다음 명령어를 사용한다.

```bash
sops --decrypt secrets.yaml
```

이 명령어는 암호화된 파일을 복호화하여 출력한다.

복호화에 필요한 GPG 개인키에 접근할 수 있어야 한다.

출력 예시:

```yaml
mariadb:
  auth:
    rootPassword: "change-this-root-password"
    password: "change-this-user-password"

wordpressPassword: "change-this-wordpress-password"
```

복호화된 내용을 별도의 파일로 저장할 수도 있다.

```bash
sops --decrypt secrets.yaml > secrets.dec.yaml
```

이 경우 `secrets.dec.yaml`에는 평문 비밀번호가 저장되므로 보안에 주의해야 한다.

특히 해당 파일을 Git에 추가하거나 외부에 공유해서는 안 된다.

필요한 작업이 완료되면 평문 파일이 불필요하게 남아 있지 않도록 관리해야 한다.

또한 민감한 파일을 암호화하기 전에 Git에 이미 평문으로 커밋했다면 단순히 파일을 암호화하는 것만으로 과거 Git 이력의 노출이 해결되는 것은 아니다.

이 경우 노출된 인증 정보를 교체하고 저장소의 접근 및 이력 관리까지 검토해야 한다.

---

### Helm Secrets 플러그인 설치하기

이제 SOPS를 Helm과 연동하기 위해 Helm Secrets 플러그인을 설치해보자.

Helm Secrets는 Helm 버전에 따라 설치 방식이 다르다.

#### Helm 3에서 설치하기

호환되는 Helm 3 환경에서는 다음과 같이 설치할 수 있다.

```bash
helm plugin install \
  https://github.com/jkroepke/helm-secrets \
  --version v4.7.11
```

여기서 플러그인 버전은 예시이며 실제 사용 중인 Helm과 호환되는 버전을 선택해야 한다.

#### Helm 4에서 설치하기

Helm 4에서는 플러그인의 기능에 따라 별도 패키지를 설치할 수 있다.

Helm Secrets 프로젝트는 다음 구성 요소를 제공한다.

| 플러그인 | 역할 |
|---|---|
| `helm-secrets` | 기본 명령어와 파일 암호화·복호화 |
| `helm-secrets-getter` | `secrets://` 프로토콜 지원 |
| `helm-secrets-post-renderer` | Post Renderer 연동 |

Helm 4에서는 특정 버전의 OCI 플러그인을 설치할 수 있다.

예를 들어 다음과 같은 형태이다.

```bash
helm plugin install \
  oci://ghcr.io/jkroepke/helm-secrets/secrets:4.7.4
```

`secrets://` 프로토콜을 사용하려면 Getter 플러그인이 필요할 수 있다.

```bash
helm plugin install \
  oci://ghcr.io/jkroepke/helm-secrets/secrets-getter:4.7.4
```

플러그인 검증이 활성화된 Helm 4에서는 배포자의 공개키를 신뢰할 수 있는 방법으로 확인하고 필요한 검증 환경을 구성해야 한다.

실제 설치에 사용할 버전과 패키지 구성은 해당 플러그인의 공식 설치 지침을 기준으로 확인하는 것이 좋다.

설치가 완료되었다면 다음 명령어를 실행한다.

```bash
helm plugin list
```

이제 Helm Secrets를 사용할 수 있는지 확인한다.

```bash
helm secrets --help
```

정상적으로 설치되었다면 암호화, 복호화, 파일 편집 등의 명령어를 확인할 수 있다.

---

### Helm Secrets로 파일 암호화하기

Helm Secrets는 SOPS와 연동하여 파일 암호화를 수행할 수 있다.

다음 명령어를 사용한다.

```bash
helm secrets encrypt secrets.yaml
```

이 명령어는 SOPS Backend를 이용하여 파일을 암호화한다.

이미 암호화된 파일을 다시 암호화하기보다 평문 파일에서 처음 암호화를 수행할 때 사용한다.

SOPS 설정을 이용하여 암호화에 사용할 키를 결정할 수 있다.

암호화된 파일을 복호화하려면 다음 명령어를 사용한다.

```bash
helm secrets decrypt secrets.yaml
```

플러그인의 옵션에 따라 표준 출력으로 복호화 결과를 표시하거나 별도의 파일에 저장할 수 있다.

Helm Secrets에서 복호화된 파일을 저장할 때는 `.dec` 접미사를 사용하는 구성이 일반적이다.

예를 들어 다음과 같은 파일이 생성될 수 있다.

```text
secrets.yaml.dec
```

이 파일에는 평문 인증 정보가 포함되므로 불필요하게 보관하지 않아야 한다.

또한 Helm Secrets는 암호화된 파일을 수정하기 위한 명령어도 제공한다.

```bash
helm secrets edit secrets.yaml
```

이 명령어는 암호화된 파일을 편집하고 변경 내용을 다시 암호화하는 작업을 지원한다.

따라서 매번 수동으로 복호화 파일을 생성하고 다시 암호화하는 과정을 줄일 수 있다.

---

### Helm Secrets를 이용한 Chart 설치

이제 암호화된 Values 파일을 실제 Helm 배포에 적용해보자.

다음과 같은 프로젝트 구조가 있다고 가정한다.

```text
wordpress-project/
├── .sops.yaml
├── values.yaml
├── secrets.yaml
└── README.md
```

`values.yaml`에는 일반 설정이 포함된다.

```yaml
replicaCount: 1

service:
  type: ClusterIP

mariadb:
  enabled: true
```

`secrets.yaml`에는 암호화된 인증 정보가 포함된다.

```yaml
mariadb:
  auth:
    rootPassword: ENC[AES256_GCM,...]
    password: ENC[AES256_GCM,...]

wordpressPassword: ENC[AES256_GCM,...]
```

Helm Secrets를 사용하면 암호화된 파일을 배포 과정에서 복호화하여 적용할 수 있다.

예를 들어 다음과 같이 작성할 수 있다.

```bash
helm secrets upgrade --install my-release \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  -n wordpress-lab \
  --create-namespace \
  -f values.yaml \
  -f secrets.yaml
```

명령어의 역할은 다음과 같다.

| 요소 | 의미 |
|---|---|
| `helm secrets` | Helm Secrets 플러그인 실행 |
| `upgrade --install` | Release 설치 또는 업그레이드 |
| `my-release` | Release 이름 |
| `oci://.../wordpress` | WordPress Chart |
| `-n wordpress-lab` | Kubernetes Namespace |
| `-f values.yaml` | 일반 설정 |
| `-f secrets.yaml` | 암호화된 설정 |

Helm Secrets는 필요한 파일을 복호화하여 Helm에 전달한다.

이후 Helm은 Values를 병합하고 Chart Template을 렌더링한다.

Kubernetes에는 최종적으로 생성된 Manifest가 적용된다.

다만 Bitnami WordPress Chart의 실제 설치 가능 여부는 현재 Chart 버전과 컨테이너 이미지 접근 권한에 따라 달라질 수 있다.

특히 2025년 이후 Bitnami 이미지 제공 정책이 변경되었으므로 Chart 다운로드 성공과 이미지 다운로드 성공을 별도로 확인해야 한다.

---

### Helm Secrets로 배포하면 Kubernetes에도 암호화된 값이 저장될까?

이 부분은 반드시 구분해야 한다.

Helm Secrets로 Values 파일을 암호화했다면 Git Repository에는 암호화된 설정을 저장할 수 있다.

하지만 배포 과정에서는 Helm이 실제 값을 사용해야 한다.

따라서 복호화된 값은 최종 Kubernetes Manifest를 생성하는 과정에서 사용된다.

예를 들어 Helm Chart에서 다음과 같은 Secret Template을 가지고 있다고 가정하자.

```yaml
apiVersion: v1
kind: Secret

metadata:
  name: application-secret

type: Opaque

stringData:
  password: {{ .Values.application.password | quote }}
```

Values에 암호화되어 있던 비밀번호가 배포 과정에서 복호화되면 Helm은 실제 값을 이용하여 Kubernetes Secret을 생성한다.

즉 Helm Secrets를 사용한다고 해서 Kubernetes 내부에 모든 값이 SOPS 암호화 상태로 저장되는 것은 아니다.

Kubernetes Secret의 보호는 Kubernetes의 RBAC, 저장 시 암호화, Secret 접근 정책 등과 관련된다.

또한 Helm Release Storage에는 Chart와 Values, Manifest 등의 정보가 저장될 수 있다.

따라서 민감한 Values를 사용하는 경우 Helm Release Secret에 대한 접근 권한도 중요하다.

**Helm Secrets는 주로 Git과 배포 설정 파일의 평문 노출을 줄이기 위한 수단이며, Kubernetes 내부의 모든 비밀 정보 보호를 대체하지 않는다.**

---

### MariaDB에 실제 비밀번호가 적용되었는지 확인하기

Helm Secrets를 통해 배포한 설정이 실제 애플리케이션에 적용되었는지 확인하려면 MariaDB의 인증을 테스트할 수 있다.

먼저 MariaDB Pod를 조회한다.

```bash
kubectl get pods \
  -n wordpress-lab
```

출력 예시:

```text
NAME                  READY   STATUS
my-release-mariadb-0  1/1     Running
```

여기서는 MariaDB Pod 이름이 `my-release-mariadb-0`이라고 가정한다.

실제 이름은 Chart 버전에 따라 달라질 수 있다.

이제 MariaDB Pod에 접속한다.

```bash
kubectl exec -it my-release-mariadb-0 \
  -n wordpress-lab \
  -- bash
```

컨테이너에 Bash가 존재하지 않는 경우에는 사용 가능한 Shell을 확인해야 한다.

컨테이너 안에서 MariaDB Client를 실행한다.

```bash
mariadb -u root -p
```

이 명령어는 root 계정으로 MariaDB에 접속한다.

`-p` 옵션은 비밀번호를 입력받도록 한다.

잘못된 비밀번호를 입력하면 인증에 실패할 수 있다.

```text
ERROR 1045 (28000): Access denied for user 'root'
```

반면 배포에 적용한 올바른 비밀번호를 입력하면 MariaDB에 접속할 수 있다.

```text
MariaDB [(none)]>
```

이렇게 하면 암호화된 Values 파일에서 설정한 비밀번호가 애플리케이션에 적용되었는지 확인할 수 있다.

다만 기존 PVC에 데이터베이스가 초기화되어 있다면 Values의 비밀번호를 변경하는 것만으로 실제 데이터베이스 계정 비밀번호가 자동 변경되지 않을 수 있다.

일부 Chart는 비밀번호 갱신 기능을 제공하지만 해당 기능의 동작 여부를 Chart 버전별로 확인해야 한다.

따라서 새로운 배포와 기존 데이터베이스의 인증 정보 변경은 구분하여 처리해야 한다.

---

### Helm Secrets 사용 시 주의할 보안 사항

Helm Secrets를 사용하더라도 다음 사항을 고려해야 한다.

#### 1. 개인키를 Git Repository에 저장하지 않는다

암호화된 Values 파일과 개인키를 동일한 Repository에 저장하면 암호화의 보호 효과가 크게 약화된다.

개인키는 별도의 보안 저장소에서 관리해야 한다.

#### 2. 복호화된 파일을 불필요하게 남기지 않는다

예를 들어 다음 파일은 평문 데이터일 수 있다.

```text
secrets.yaml.dec
```

따라서 Git에 실수로 추가하지 않도록 관리해야 한다.

`.gitignore`에 다음과 같은 패턴을 지정할 수 있다.

```gitignore
*.dec
*.dec.yaml
```

다만 `.gitignore`는 파일의 Git 추가를 방지하는 보조 수단일 뿐, 평문 파일 자체를 보호하는 기능은 아니다.

#### 3. Helm의 출력에 민감한 값이 포함될 수 있다

`helm template`, `helm get manifest`, `helm get values` 등은 민감한 설정을 출력할 수 있다.

따라서 해당 명령어의 출력 결과를 외부에 공유하거나 CI/CD 로그에 그대로 저장하지 않도록 주의해야 한다.

#### 4. Kubernetes Secret에 대한 접근 권한을 제한한다

Kubernetes Secret은 Base64 인코딩만으로 보호되지 않는다.

따라서 RBAC를 이용하여 Secret 조회 권한을 제한하고 저장 시 암호화 설정도 고려해야 한다.

#### 5. 운영 환경에서는 중앙 키 관리 시스템을 고려한다

개발자 로컬 GPG 키를 사용하는 방식은 소규모 환경에서 유용하다.

하지만 여러 개발자와 CI/CD 서버가 동일한 암호화 파일을 사용해야 한다면 키 배포와 회수, 권한 관리가 복잡해질 수 있다.

이 경우 AWS KMS, Azure Key Vault, Google Cloud KMS, age 등을 활용한 키 관리 전략을 고려할 수 있다.

#### 6. Helm Secrets가 데이터베이스 비밀번호 변경을 자동화하지는 않는다

Helm Secrets는 암호화된 설정값을 안전하게 전달하는 데 도움을 준다.

하지만 실제 데이터베이스 사용자의 비밀번호 변경은 애플리케이션과 데이터베이스의 동작에 따라 별도로 처리해야 할 수 있다.

따라서 Secret 파일 변경과 실제 인증 정보 변경을 구분해야 한다.

---

### 실무에서 Helm 명령어와 플러그인을 활용하는 12가지 방법

Helm의 다양한 기능은 단순한 명령어 편의를 넘어 배포 자동화와 운영 안정성을 높이는 데 활용할 수 있다.

| 번호 | 활용 방법 | 핵심 명령어 또는 도구 | 기대 효과 |
|---|---|---|---|
| 1 | 최초 설치와 재배포 통합 | `helm upgrade --install` | 배포 스크립트 단순화 |
| 2 | 배포 실패 시 이전 상태 복구 | `--rollback-on-failure` | 장애 지속 시간 감소에 도움 |
| 3 | Release 설정 분석 | `helm get values` | 환경 설정 추적 |
| 4 | 실제 Manifest 확인 | `helm get manifest` | 배포 리소스 구성 분석 |
| 5 | Revision별 변경 이력 확인 | `helm history` | 배포 변경 원인 추적 |
| 6 | 공개 Chart 탐색 | `helm search hub` | 기존 솔루션 재사용 |
| 7 | Repository별 Chart 검색 | `helm search repo` | 설치 가능한 Chart 탐색 |
| 8 | 신규 서비스 Chart 생성 | `helm create` | 서비스 배포 구조 표준화 |
| 9 | Chart 패키지 버전 관리 | `helm package` | 배포 재현성 향상 |
| 10 | 배포 전 Manifest 차이 확인 | `helm diff upgrade` | 의도하지 않은 변경 예방 |
| 11 | Rollback 전 변경 사항 검토 | `helm diff rollback` | 복구 영향도 분석 |
| 12 | 민감한 Values 암호화 | Helm Secrets + SOPS | Git Repository의 비밀 정보 노출 감소 |

이러한 기능을 활용하면 애플리케이션 배포를 보다 일관된 방식으로 관리할 수 있다.

특히 여러 Spring Boot 서비스를 운영하는 환경에서는 Chart와 Values를 표준화하는 것이 유용하다.

예를 들어 주문 서비스, 결제 서비스, 알림 서비스가 서로 다른 Kubernetes Deployment로 실행된다고 가정하자.

각 서비스마다 Deployment와 Service, ConfigMap을 별도로 작성하는 대신 공통 Chart 구조를 만들 수 있다.

```text
backend-platform/
├── charts/
│   └── spring-boot/
│
├── services/
│   ├── payment/
│   │   ├── values.yaml
│   │   └── secrets.yaml
│   │
│   ├── order/
│   │   ├── values.yaml
│   │   └── secrets.yaml
│   │
│   └── notification/
│       ├── values.yaml
│       └── secrets.yaml
│
└── .sops.yaml
```

이 구조에서는 공통 Chart를 재사용하면서 서비스별 Values만 다르게 설정할 수 있다.

또한 민감한 값은 SOPS로 암호화하여 관리할 수 있다.

이러한 방식은 서비스가 많아질수록 설정 관리의 일관성을 유지하는 데 도움이 된다.

---

### Helm을 이용한 배포 자동화 구조

지금까지 살펴본 기능을 하나의 CI/CD 파이프라인으로 연결해보자.

```mermaid
flowchart TD
    A["Git Push"] --> B["CI Pipeline"]

    B --> C["Application Build"]
    C --> D["Container Image Build"]

    D --> E["Container Registry Push"]

    E --> F["Helm Chart 및 Values 준비"]

    F --> G["SOPS Secret 복호화"]

    G --> H["Helm Lint / Template"]

    H --> I["Helm Diff"]

    I --> J{"변경 사항 승인"}

    J -->|"승인"| K["Helm Upgrade --install"]

    J -->|"거부"| L["배포 중단"]

    K --> M["Kubernetes 리소스 적용"]

    M --> N["Readiness 및 배포 결과 확인"]

    N --> O{"배포 성공 여부"}

    O -->|"성공"| P["새로운 Revision 유지"]

    O -->|"실패"| Q["이전 성공 Revision으로 Rollback"]

    Q --> R["복구 상태 검증"]
```

이 구조에서는 Helm의 주요 기능들이 서로 연결된다.

첫 번째로 Chart와 Values를 준비한다.

두 번째로 SOPS를 통해 암호화된 Values를 배포 과정에서 사용할 수 있도록 처리한다.

세 번째로 Helm Lint와 Template을 이용하여 Kubernetes Manifest를 검증한다.

네 번째로 Helm Diff를 통해 실제 변경 사항을 확인한다.

다섯 번째로 Helm Upgrade를 수행한다.

마지막으로 실패가 발생하면 이전에 성공한 Release로 Rollback을 시도한다.

다만 실제 CI/CD 환경에서는 Helm의 명령어만으로 모든 안정성을 확보할 수는 없다.

애플리케이션의 Health Check, 데이터베이스 마이그레이션, 외부 API 연결, 메시지 처리 상태 등을 함께 고려해야 한다.

특히 결제 시스템처럼 데이터 정합성이 중요한 서비스에서는 Kubernetes 리소스의 Rollback과 실제 비즈니스 데이터의 복구를 구분해야 한다.

---

### Helm의 자동 복구가 보장하지 않는 것

Helm의 `--rollback-on-failure`는 배포 안정성을 높이는 데 유용하다.

하지만 자동 복구에도 한계가 있다.

예를 들어 Spring Boot 애플리케이션을 새 버전으로 배포하면서 데이터베이스 스키마를 변경했다고 가정하자.

```sql
ALTER TABLE payments
ADD COLUMN payment_status VARCHAR(30);
```

이후 애플리케이션 실행에 실패하여 Helm이 이전 Revision으로 Rollback했다고 가정하자.

Helm은 Deployment의 컨테이너 이미지와 Kubernetes 설정 등을 이전 배포 구성으로 되돌릴 수 있다.

하지만 위 SQL이 자동으로 취소되는 것은 아니다.

또한 새로운 애플리케이션이 이미 외부 시스템에 메시지를 발행했다면 해당 메시지까지 자동으로 회수되지 않는다.

```mermaid
flowchart TD
    A["새 버전 배포"] --> B["Kubernetes 설정 변경"]
    A --> C["DB 스키마 변경"]
    A --> D["외부 메시지 발행"]

    B --> E["Helm Upgrade 실패"]

    E --> F["Helm Rollback"]

    F --> G["Kubernetes 배포 구성 복구"]

    C --> H["DB 변경은 별도 처리"]
    D --> I["발행된 메시지는 별도 처리"]
```

따라서 자동 Rollback을 활용하더라도 데이터베이스와 외부 시스템의 정합성을 보장하기 위한 별도의 전략이 필요하다.

대표적으로 하위 호환 가능한 데이터베이스 마이그레이션, 멱등성 처리, 메시지 재처리 및 보상 작업 등을 고려할 수 있다.

이러한 영역은 Helm 자체가 아니라 애플리케이션 아키텍처와 운영 정책에서 해결해야 한다.

---

### Helm 명령어 전체 실습 흐름 정리

지금까지 다룬 명령어를 하나의 과정으로 정리해보자.

먼저 Helm Chart를 생성한다.

```bash
helm create my-own-chart
```

Chart의 구조를 확인한다.

```bash
ls my-own-chart
```

Chart를 검사한다.

```bash
helm lint ./my-own-chart
```

Manifest를 렌더링한다.

```bash
helm template happy-dogs ./my-own-chart
```

Chart를 패키징한다.

```bash
helm package ./my-own-chart
```

패키징된 Chart를 설치한다.

```bash
helm install happy-dogs ./my-own-chart-0.1.0.tgz \
  -n helm-lab \
  --create-namespace
```

설치된 Release를 확인한다.

```bash
helm list -n helm-lab
```

현재 Release의 상태를 확인한다.

```bash
helm status happy-dogs -n helm-lab
```

사용자가 지정한 Values를 확인한다.

```bash
helm get values happy-dogs \
  -n helm-lab
```

최종 Manifest를 확인한다.

```bash
helm get manifest happy-dogs \
  -n helm-lab
```

변경할 설정을 미리 비교한다.

```bash
helm diff upgrade happy-dogs ./my-own-chart \
  -n helm-lab \
  --set replicaCount=2
```

Helm 4에서는 실패 시 복구 옵션을 적용하여 Upgrade를 수행할 수 있다.

```bash
helm upgrade --install happy-dogs ./my-own-chart \
  -n helm-lab \
  --set replicaCount=2 \
  --rollback-on-failure \
  --timeout 5m
```

배포 이력을 확인한다.

```bash
helm history happy-dogs \
  -n helm-lab
```

Revision의 차이를 비교한다.

```bash
helm diff revision happy-dogs 1 2 \
  -n helm-lab
```

Rollback 전에 변경 사항을 확인한다.

```bash
helm diff rollback happy-dogs 1 \
  -n helm-lab
```

필요하다면 실제 Rollback을 수행한다.

```bash
helm rollback happy-dogs 1 \
  -n helm-lab
```

마지막으로 Release를 삭제한다.

```bash
helm uninstall happy-dogs \
  -n helm-lab
```

이러한 과정을 통해 Chart 생성부터 설치, 설정 조회, Upgrade, 변경 사항 비교, Rollback, Uninstall까지 Helm의 주요 생명주기 관리 기능을 사용할 수 있다.

---

### 정리

Helm은 Kubernetes 애플리케이션을 설치하고 관리하는 패키지 관리자이며, 다양한 명령어와 플러그인을 통해 기능을 확장할 수 있다.

먼저 `helm upgrade --install`을 사용하면 Release의 존재 여부에 따라 새로운 설치 또는 업그레이드를 수행할 수 있다.

```bash
helm upgrade --install my-release ./my-chart
```

이 기능은 CI/CD 환경에서 설치와 업그레이드 명령어를 하나로 통합할 때 유용하다.

다음으로 배포 실패 시 자동 복구 기능을 사용할 수 있다.

Helm 3에서는 `--atomic`을 사용한다.

```bash
helm upgrade my-release ./my-chart \
  --atomic
```

Helm 4에서는 `--rollback-on-failure`를 사용한다.

```bash
helm upgrade my-release ./my-chart \
  --rollback-on-failure
```

이 기능은 Upgrade에 실패하면 이전에 성공한 Release로 Rollback을 시도한다.

다만 데이터베이스와 외부 시스템의 상태까지 모두 복구하는 것은 아니다.

또한 `helm get`을 사용하면 설치된 Release의 정보를 확인할 수 있다.

```bash
helm get manifest my-release
```

```bash
helm get values my-release
```

`helm get manifest`는 Release에 저장된 Kubernetes Manifest를 조회한다.

`helm get values`는 사용자 지정 Values를 조회한다.

기본값까지 포함하려면 `--all` 옵션을 사용한다.

Chart를 검색할 때는 `helm search`를 사용할 수 있다.

```bash
helm search hub wordpress
```

```bash
helm search repo bitnami/wordpress
```

첫 번째 명령어는 Artifact Hub에서 Chart를 검색한다.

두 번째 명령어는 로컬에 등록된 Repository에서 Chart를 검색한다.

새로운 Chart를 직접 작성하려면 `helm create`를 사용한다.

```bash
helm create my-own-chart
```

작성한 Chart를 패키지로 생성하려면 `helm package`를 사용한다.

```bash
helm package my-own-chart
```

이 명령어는 Chart의 이름과 버전을 이용하여 `.tgz` 파일을 생성한다.

또한 Helm은 플러그인을 통해 기능을 확장할 수 있다.

대표적인 플러그인이 Helm Diff와 Helm Secrets이다.

Helm Diff는 Revision 간 변경 사항과 Upgrade 또는 Rollback으로 발생할 차이를 확인할 수 있도록 지원한다.

```bash
helm diff revision my-release 1 2
```

```bash
helm diff upgrade my-release ./my-chart
```

```bash
helm diff rollback my-release 1
```

이러한 기능은 배포 전에 실제 변경될 Kubernetes Manifest를 검토할 때 유용하다.

Helm Secrets는 암호화된 Values 파일을 관리하기 위한 플러그인이다.

SOPS와 GPG 등의 도구를 이용하여 민감한 설정값을 암호화하고, 배포 과정에서 필요한 값을 복호화하여 Helm에 전달할 수 있다.

```bash
helm secrets encrypt secrets.yaml
```

```bash
helm secrets decrypt secrets.yaml
```

```bash
helm secrets upgrade --install my-release ./my-chart \
  -f values.yaml \
  -f secrets.yaml
```

다만 Helm Secrets를 사용하더라도 Kubernetes 내부의 Secret과 Helm Release Storage에 대한 보안 관리가 별도로 필요하다.

이번에 살펴본 주요 명령어를 다시 정리하면 다음과 같다.

| 명령어 | 주요 기능 |
|---|---|
| `helm upgrade --install` | Release가 없으면 설치, 있으면 업그레이드 |
| `helm upgrade --atomic` | Helm 3의 실패 시 자동 Rollback |
| `helm upgrade --rollback-on-failure` | Helm 4의 실패 시 자동 Rollback |
| `helm get manifest` | Release Manifest 조회 |
| `helm get values` | 사용자 지정 Values 조회 |
| `helm get values --all` | 계산된 전체 Values 조회 |
| `helm search hub` | Artifact Hub 검색 |
| `helm search repo` | 등록된 Chart Repository 검색 |
| `helm status` | Release 상태 조회 |
| `helm create` | 새로운 Helm Chart 생성 |
| `helm lint` | Helm Chart 검사 |
| `helm template` | Kubernetes Manifest 렌더링 |
| `helm package` | Chart 패키지 생성 |
| `helm plugin list` | 설치된 플러그인 목록 |
| `helm plugin install` | 플러그인 설치 |
| `helm diff revision` | Revision 간 Manifest 비교 |
| `helm diff upgrade` | Upgrade 전 변경 사항 확인 |
| `helm diff rollback` | Rollback 전 변경 사항 확인 |
| `helm secrets encrypt` | Values 파일 암호화 |
| `helm secrets decrypt` | 암호화된 Values 파일 복호화 |
| `helm secrets upgrade` | 암호화된 Values를 이용한 Upgrade |

Helm의 중요한 가치는 애플리케이션 설치 작업을 단순화하는 데만 있지 않다.

**Chart를 통해 Kubernetes 리소스 구성을 표준화하고, Release를 통해 배포 이력을 관리하며, 플러그인을 이용하여 변경 사항 검증과 민감한 설정 정보 보호까지 확장할 수 있다는 점**이 중요하다.

특히 CI/CD 환경에서는 이러한 기능들을 조합하여 보다 일관된 배포 프로세스를 구성할 수 있다.

다만 배포 자동화의 안정성은 Helm 명령어뿐 아니라 애플리케이션의 준비 상태, 데이터베이스 호환성, Kubernetes 리소스 정책, Secret 접근 제어 등 다양한 요소에 영향을 받는다.

따라서 Helm을 활용할 때는 설치와 업그레이드뿐 아니라 배포 전 검증, 실패 시 복구, 민감한 정보 보호, 실제 서비스 동작 검증까지 하나의 운영 과정으로 관리하는 것이 좋다.

#### 한 줄 요약

> Helm은 `upgrade --install`을 통해 설치와 업그레이드를 자동화하고, `--rollback-on-failure`로 실패한 배포의 복구를 지원한다. 또한 `helm get`, `helm search`, `helm create`, `helm package`를 통해 Release와 Chart를 관리할 수 있으며, Helm Diff와 Helm Secrets를 활용하면 배포 변경 사항 검증과 민감한 Values 파일의 암호화까지 수행할 수 있다.
