---
layout: post
bigtitle: 'Part 1. Docker 컨테이너 빌드업!'
subtitle: Ch 0. 강의 소개  강의 소개
date: '2026-12-17 00:00:10 +0900'
categories:
    - finish-docker-and-kubernetes
comments: true
---

# Ch 0. 강의 소개

# Ch 0. 강의 소개
* toc
{:toc}

## 01. 강의 개요

### Docker 컨테이너 기술의 전체 구조 이해: 이미지부터 CI/CD, AWS ECS까지

현대적인 애플리케이션 개발 환경에서는 단순히 프로그램을 작성하는 것만으로 서비스를 제공하기 어렵다.

개발한 애플리케이션을 실행하기 위한 운영체제와 런타임 환경이 필요하고, 네트워크와 스토리지, CPU와 메모리 등의 자원을 관리해야 한다.

또한 애플리케이션이 변경되면 새로운 버전을 빌드하고 테스트한 뒤 안정적으로 배포해야 한다.

이러한 작업을 효율적으로 수행하기 위해 널리 사용되는 기술이 Docker이다.

Docker는 애플리케이션과 실행에 필요한 의존성을 컨테이너 이미지로 패키징하고, 이를 격리된 환경에서 실행할 수 있도록 지원하는 컨테이너 플랫폼이다.

Docker를 활용하면 개발 환경과 운영 환경 사이의 차이를 줄이고, 애플리케이션을 일관된 방식으로 배포할 수 있다.

하지만 Docker를 단순히 컨테이너를 실행하는 도구로만 이해해서는 충분하지 않다.

Docker를 제대로 활용하려면 다음 기술들이 어떤 관계를 가지고 있는지 이해해야 한다.

- 컨테이너 가상화
- Docker Engine
- Docker Image와 Registry
- Docker Container
- Docker Network
- CPU 및 Memory 자원 관리
- Docker Volume
- Dockerfile
- Docker Compose
- Docker Swarm
- CI/CD
- AWS ECS 및 ECR

이 기술들은 각각 독립적인 기능을 제공하지만, 실제 애플리케이션을 배포하는 과정에서는 서로 연결된다.

예를 들어 Spring Boot 애플리케이션을 배포한다고 가정하자.

먼저 애플리케이션을 빌드하고 Dockerfile을 이용하여 이미지를 생성한다.

생성한 이미지는 Registry에 저장한다.

이후 Docker Engine을 이용해 컨테이너를 실행하고, 네트워크와 볼륨을 연결하여 다른 애플리케이션과 통신하도록 구성한다.

여러 서비스를 함께 실행해야 한다면 Docker Compose를 사용할 수 있다.

나아가 GitHub와 Jenkins를 연결하면 애플리케이션 변경에 따른 이미지 빌드와 배포를 자동화할 수 있다.

최종적으로 이러한 배포 구조를 AWS ECS와 ECR을 이용하는 클라우드 환경으로 확장할 수 있다.

전체 흐름을 먼저 살펴보자.

```mermaid
flowchart TD
    A["애플리케이션 소스 코드"] --> B["Dockerfile"]

    B --> C["Docker Image Build"]

    C --> D["Docker Image"]

    D --> E["Container Registry"]

    E --> F["Docker Engine"]

    F --> G["Docker Container"]

    G --> H["Network"]
    G --> I["Volume"]
    G --> J["Resource Management"]

    H --> K["Application Service"]
    I --> K
    J --> K

    K --> L["Docker Compose"]

    L --> M["CI/CD"]

    M --> N["Docker Swarm 또는 AWS ECS"]

    N --> O["서비스 배포 및 운영"]
```

이러한 전체 구조를 이해하면 Docker의 각 기능을 개별적으로 외우는 것이 아니라, 실제 서비스 배포 과정에서 어떤 역할을 수행하는지 파악할 수 있다.

---

### Docker의 기본 개념

Docker를 이해하기 위해서는 먼저 컨테이너 가상화가 무엇인지 알아야 한다.

기존에는 하나의 물리 서버에서 여러 애플리케이션을 격리하여 실행하기 위해 가상 머신(Virtual Machine)을 많이 사용했다.

가상 머신은 Hypervisor를 이용하여 가상 하드웨어를 제공하고, 각 가상 머신에 별도의 운영체제를 실행하는 방식이다.

반면 컨테이너는 일반적으로 호스트 운영체제의 커널을 공유하면서 프로세스와 파일 시스템, 네트워크 등을 격리한다.

두 기술의 구조는 다음과 같다.

```mermaid
flowchart TD
    subgraph VM["가상 머신 기반"]
        A["Physical Server"] --> B["Host OS"]
        B --> C["Hypervisor"]

        C --> D["Virtual Machine A"]
        C --> E["Virtual Machine B"]

        D --> F["Guest OS A"]
        E --> G["Guest OS B"]

        F --> H["Application A"]
        G --> I["Application B"]
    end
```

```mermaid
flowchart TD
    subgraph Container["컨테이너 기반"]
        A["Physical Server"] --> B["Host OS"]
        B --> C["Docker Engine"]

        C --> D["Container A"]
        C --> E["Container B"]

        D --> F["Application A"]
        E --> G["Application B"]
    end
```

이 구조에서 중요한 차이는 운영체제 커널의 공유 여부이다.

가상 머신은 일반적으로 각 VM이 Guest OS를 실행한다.

반면 Linux 컨테이너는 호스트의 Linux 커널을 공유하면서 개별 프로세스에 격리된 실행 환경을 제공한다.

따라서 컨테이너는 일반적인 가상 머신보다 가볍고 빠르게 생성할 수 있는 경우가 많다.

다만 컨테이너와 가상 머신은 완전히 동일한 격리 수준을 제공하지 않는다.

가상 머신은 별도의 운영체제 커널을 실행하는 반면, 컨테이너는 공유 커널의 격리 기능을 활용하기 때문이다.

#### 가상 머신과 컨테이너 비교

| 구분 | 가상 머신 | 컨테이너 |
|---|---|---|
| 가상화 대상 | 하드웨어 | 운영체제 수준의 실행 환경 |
| 운영체제 | Guest OS 실행 | 호스트 커널 공유 |
| 실행 단위 | Virtual Machine | 격리된 프로세스 |
| 생성 속도 | 상대적으로 느릴 수 있음 | 일반적으로 빠름 |
| 자원 사용량 | Guest OS 오버헤드 존재 | 상대적으로 낮음 |
| 격리 방식 | Hypervisor 기반 | Namespace, Cgroups 등 |
| 대표 도구 | VirtualBox, VMware, KVM | Docker, containerd 기반 환경 |

여기서 Docker가 항상 가상 머신 없이 실행되는 것은 아니다.

macOS와 Windows 환경에서는 Linux 컨테이너를 실행하기 위해 내부적으로 Linux 가상 머신을 사용하는 구성이 일반적이다.

즉 컨테이너 가상화와 가상 머신은 반드시 서로 배타적인 기술이 아니다.

가상 머신 위에 Docker Engine을 설치하고 컨테이너를 실행하는 구조도 널리 사용된다.

---

### Docker를 사용하는 이유

Docker를 사용하는 대표적인 이유는 애플리케이션의 실행 환경을 표준화하기 위해서이다.

개발 과정에서는 다음과 같은 문제가 자주 발생한다.

개발자의 로컬 환경에서는 정상적으로 실행되지만 테스트 서버에서는 실행되지 않는 경우이다.

이러한 문제는 여러 원인으로 발생할 수 있다.

예를 들어 다음과 같다.

- Java Runtime 버전 차이
- 운영체제 라이브러리 차이
- 설치된 패키지 차이
- 환경 변수 차이
- 애플리케이션 실행 명령 차이
- 파일 경로 및 권한 차이

Docker는 애플리케이션과 실행에 필요한 구성 요소를 이미지로 패키징하여 이러한 차이를 줄이는 데 도움을 준다.

다만 Docker 이미지가 같더라도 CPU 아키텍처, 환경 변수, 외부 서비스, 볼륨, 네트워크 설정 등이 다르면 실행 결과가 달라질 수 있다.

따라서 Docker는 실행 환경의 일관성을 높이는 기술이지, 모든 환경 차이를 자동으로 제거하는 기술은 아니다.

Docker를 통해 얻을 수 있는 주요 장점은 다음과 같다.

| 장점 | 설명 |
|---|---|
| 환경 일관성 | 동일한 이미지 기반으로 애플리케이션 실행 |
| 배포 편의성 | 이미지를 다운로드하여 컨테이너 생성 |
| 실행 환경 격리 | 애플리케이션별 프로세스와 네트워크 등 분리 |
| 빠른 실행 | 이미지 기반으로 컨테이너를 생성하고 시작 |
| 자원 관리 | CPU 및 Memory 사용량 제한 |
| 이미지 재사용 | 공통 Base Image 활용 |
| 자동화 | CI/CD와 연계하여 이미지 빌드 및 배포 |
| 확장성 | 컨테이너 오케스트레이션 환경으로 확장 |

이러한 장점을 충분히 활용하려면 Docker의 핵심 구성 요소를 이해해야 한다.

---

### Docker의 핵심 구성 요소

Docker 환경에서 기본적으로 관리해야 하는 대상은 크게 다섯 가지로 구분할 수 있다.

1. Image
2. Container
3. Network
4. Resource Management
5. Volume

이 다섯 가지는 Docker 애플리케이션 운영의 기초가 된다.

| 구성 요소 | 주요 역할 |
|---|---|
| Image | 애플리케이션 실행에 필요한 파일과 설정을 패키징 |
| Container | 이미지를 기반으로 실행되는 격리된 프로세스 환경 |
| Network | 컨테이너 간 또는 외부와의 통신 |
| Resource Management | CPU, Memory 등의 자원 사용 제어 |
| Volume | 컨테이너와 별도로 데이터를 저장하고 공유 |

이러한 구성 요소의 관계는 다음과 같다.

```mermaid
flowchart TD
    A["Docker Image"] --> B["Docker Container"]

    B --> C["Network"]
    B --> D["Resource Management"]
    B --> E["Volume"]

    C --> F["Container Communication"]
    D --> G["CPU / Memory Control"]
    E --> H["Data Persistence"]
```

컨테이너를 실행하는 것은 Docker를 사용하는 시작 단계일 뿐이다.

실제 서비스를 운영하려면 컨테이너가 어떤 네트워크에 연결되는지, 어느 정도의 자원을 사용할 수 있는지, 데이터는 어디에 저장하는지까지 함께 고려해야 한다.

---

### Docker Image의 개념

Docker Image는 컨테이너를 생성하기 위한 읽기 전용 템플릿이다.

애플리케이션의 실행 파일과 라이브러리, 런타임, 설정 등을 포함할 수 있다.

예를 들어 Spring Boot 애플리케이션을 실행하기 위한 이미지에는 다음과 같은 요소가 포함될 수 있다.

```text
Spring Boot Docker Image
├── Linux 기반 파일 시스템
├── Java Runtime
├── Application JAR
├── 실행 환경 설정
└── Container 시작 명령
```

Docker에서는 이러한 이미지를 기반으로 컨테이너를 생성한다.

즉 **Image는 실행을 위한 패키지이고, Container는 해당 이미지를 기반으로 실행되는 인스턴스**라고 이해할 수 있다.

하나의 이미지로 여러 컨테이너를 생성할 수도 있다.

```mermaid
flowchart TD
    A["Spring Boot Image"] --> B["Container 1"]
    A --> C["Container 2"]
    A --> D["Container 3"]
```

이러한 특징은 동일한 애플리케이션을 여러 개 실행해야 하는 상황에서 유용하다.

#### Docker Image 다운로드

Docker Hub에 등록된 이미지를 다운로드하려면 `docker pull`을 사용한다.

```bash
docker pull nginx:stable
```

이 명령어는 Docker Registry에서 `nginx:stable` 이미지를 다운로드한다.

정상적으로 다운로드되었다면 다음 명령어로 확인할 수 있다.

```bash
docker image ls
```

출력 예시:

```text
REPOSITORY   TAG      IMAGE ID       CREATED       SIZE
nginx        stable   abcdef123456   ...           ...
```

여기서 `REPOSITORY`는 이미지 이름을 나타낸다.

`TAG`는 이미지의 태그이다.

`IMAGE ID`는 로컬 Docker가 이미지를 식별하기 위해 사용하는 ID이다.

실제 값은 이미지 버전과 환경에 따라 달라진다.

#### Docker Image와 Registry

이미지를 여러 환경에서 사용하려면 저장하고 공유할 수 있는 저장소가 필요하다.

이러한 역할을 수행하는 것이 Container Registry이다.

대표적인 Registry는 다음과 같다.

| Registry | 특징 |
|---|---|
| Docker Hub | 공개 및 비공개 Docker 이미지 저장소 |
| Amazon ECR | AWS 기반 컨테이너 이미지 Registry |
| Azure Container Registry | Azure 기반 Registry |
| Google Artifact Registry | Google Cloud 기반 Artifact 저장소 |
| Private Registry | 조직 내부에서 직접 운영하는 Registry |

이미지를 다운로드하는 작업은 `pull`이라고 한다.

반대로 Registry에 이미지를 업로드하는 작업은 `push`라고 한다.

```mermaid
flowchart LR
    A["Docker Client"] -->|"docker push"| B["Container Registry"]

    B -->|"docker pull"| C["Docker Host"]

    C --> D["Docker Container"]
```

이러한 이미지 관리 방식은 이후 CI/CD와 클라우드 배포에서도 동일하게 활용된다.

---

### Docker Container의 개념

Docker Container는 이미지를 기반으로 생성된 격리된 실행 환경이다.

예를 들어 Nginx 이미지를 사용하여 컨테이너를 생성할 수 있다.

```bash
docker run -d \
  --name my-nginx \
  -p 8080:80 \
  nginx:stable
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 설명 |
|---|---|
| `docker run` | 이미지 기반으로 컨테이너 생성 및 실행 |
| `-d` | 백그라운드 실행 |
| `--name` | 컨테이너 이름 지정 |
| `-p 8080:80` | 호스트 8080 포트와 컨테이너 80 포트 연결 |
| `nginx:stable` | 사용할 이미지 |

컨테이너의 실행 상태를 확인한다.

```bash
docker ps
```

출력 예시:

```text
CONTAINER ID   IMAGE          STATUS       PORTS                  NAMES
abc123def456   nginx:stable   Up 10 sec    0.0.0.0:8080->80/tcp   my-nginx
```

이 결과에서 확인할 수 있는 내용은 다음과 같다.

`IMAGE`는 컨테이너 생성에 사용된 이미지를 의미한다.

`STATUS`는 컨테이너의 실행 상태를 의미한다.

`PORTS`는 호스트와 컨테이너 사이의 포트 연결 정보를 의미한다.

브라우저에서 다음 주소에 접근하면 Nginx 기본 화면을 확인할 수 있다.

```text
http://localhost:8080
```

컨테이너를 중지하려면 다음 명령어를 사용한다.

```bash
docker stop my-nginx
```

중지된 컨테이너를 다시 실행하려면 다음 명령어를 사용한다.

```bash
docker start my-nginx
```

컨테이너를 삭제하려면 다음 명령어를 사용한다.

```bash
docker rm -f my-nginx
```

여기서 컨테이너 중지와 삭제는 서로 다른 작업이다.

컨테이너를 중지해도 컨테이너 객체와 쓰기 가능한 파일 시스템 계층은 남아 있을 수 있다.

반면 컨테이너를 삭제하면 해당 컨테이너의 쓰기 가능한 계층도 제거된다.

따라서 중요한 데이터는 컨테이너 내부의 쓰기 계층에만 저장하지 않는 것이 좋다.

---

### Docker Network의 개념

컨테이너를 이용하여 서비스를 구축하려면 네트워크 통신이 필요하다.

예를 들어 Frontend와 Backend, Database가 각각 다른 컨테이너에서 실행된다고 가정하자.

Frontend는 Backend API를 호출해야 한다.

Backend는 Database에 접근해야 한다.

이러한 통신을 지원하기 위해 Docker는 네트워크 기능을 제공한다.

```mermaid
flowchart LR
    A["Client"] --> B["Frontend Container"]

    B --> C["Backend Container"]

    C --> D["Database Container"]
```

Docker Engine은 여러 Network Driver를 지원한다.

대표적인 유형은 다음과 같다.

| Network Driver | 주요 역할 |
|---|---|
| bridge | 단일 Docker Host에서 컨테이너 간 통신 |
| host | 호스트의 네트워크 네임스페이스 사용 |
| none | 컨테이너 네트워크 연결 비활성화 |
| overlay | 여러 Docker Host 사이의 네트워크 연결 |
| macvlan | 컨테이너에 별도의 MAC 주소를 부여하는 구성 |

일반적인 Docker 환경에서는 Bridge Network를 가장 먼저 접하게 된다.

Bridge Network는 Linux Bridge와 네트워크 네임스페이스 등의 기능을 이용하여 컨테이너 간 통신을 지원한다.

#### 사용자 정의 Bridge Network 생성

다음 명령어를 실행한다.

```bash
docker network create my-network
```

생성된 네트워크를 확인한다.

```bash
docker network ls
```

출력 예시:

```text
NETWORK ID     NAME         DRIVER
abc123         my-network   bridge
```

이제 해당 네트워크에 컨테이너를 연결할 수 있다.

```bash
docker run -d \
  --name web-server \
  --network my-network \
  nginx:stable
```

사용자 정의 Bridge Network에서는 컨테이너 이름을 이용한 DNS 기반 통신을 활용할 수 있다.

예를 들어 같은 네트워크에 다른 컨테이너를 실행한 뒤 다음 명령어로 연결을 확인할 수 있다.

```bash
docker run --rm \
  --network my-network \
  curlimages/curl \
  http://web-server
```

Nginx가 정상적으로 실행 중이라면 HTTP 응답 본문을 확인할 수 있다.

테스트가 끝났다면 리소스를 정리한다.

```bash
docker rm -f web-server
```

```bash
docker network rm my-network
```

이처럼 Docker Network는 여러 컨테이너를 하나의 서비스로 연결하기 위한 기본 구성 요소이다.

---

### Docker Resource Management

컨테이너는 호스트의 CPU와 Memory 등의 자원을 사용한다.

여기서 중요한 점은 컨테이너를 생성했다고 해서 CPU와 Memory 사용량에 자동으로 적절한 제한이 설정되는 것은 아니라는 사실이다.

별도로 제한하지 않으면 컨테이너가 호스트의 자원을 많이 사용할 수 있다.

예를 들어 다음과 같은 상황을 생각해보자.

하나의 서버에서 세 개의 컨테이너가 실행되고 있다.

```text
Docker Host
├── Container A
├── Container B
└── Container C
```

Container A에서 메모리 사용량이 급격하게 증가한다면 다른 컨테이너와 호스트 시스템에도 영향을 줄 수 있다.

이러한 문제를 줄이기 위해 Docker는 CPU와 Memory 등의 자원 제한 기능을 제공한다.

#### CPU와 Memory 제한

다음 명령어를 살펴보자.

```bash
docker run -d \
  --name limited-nginx \
  --cpus="1.0" \
  --memory="512m" \
  nginx:stable
```

이 명령어는 CPU와 Memory에 제한을 지정하여 Nginx 컨테이너를 실행한다.

| 옵션 | 의미 |
|---|---|
| `--cpus="1.0"` | CPU 사용량을 CPU 1개에 해당하는 용량으로 제한 |
| `--memory="512m"` | 메모리 사용량을 512MiB 수준으로 제한 |

컨테이너의 자원 사용량은 다음 명령어로 확인할 수 있다.

```bash
docker stats
```

출력 예시:

```text
CONTAINER ID   NAME            CPU %   MEM USAGE / LIMIT
abc123         limited-nginx   0.10%   8MiB / 512MiB
```

이 정보를 통해 컨테이너가 현재 어느 정도의 CPU와 Memory를 사용하고 있는지 확인할 수 있다.

다만 CPU 제한과 Memory 제한은 서로 다른 방식으로 동작한다.

CPU는 제한된 범위에서 실행 시간이 조절될 수 있다.

반면 메모리가 제한을 초과하면 컨테이너의 프로세스가 OOM으로 종료될 수 있다.

따라서 리소스 제한은 단순히 설정값을 지정하는 것뿐 아니라 실제 애플리케이션의 사용량을 관찰하면서 조정해야 한다.

테스트가 끝났다면 컨테이너를 삭제한다.

```bash
docker rm -f limited-nginx
```

---

### Docker Monitoring과 Observability

컨테이너를 운영할 때는 자원 제한만큼이나 상태를 관찰하는 작업이 중요하다.

예를 들어 특정 컨테이너의 CPU 사용량이 갑자기 증가했다고 가정하자.

관리자는 단순히 CPU 사용량이 높다는 사실만 확인해서는 충분하지 않다.

다음과 같은 질문에 답할 수 있어야 한다.

- CPU 사용량은 언제부터 증가했는가?
- 어떤 컨테이너에서 문제가 발생했는가?
- 요청량이 증가한 것인가?
- 애플리케이션 내부의 특정 작업이 원인인가?
- 메모리 사용량이나 응답 시간에도 변화가 있는가?

이를 위해 Monitoring과 Observability 개념이 중요해진다.

#### Monitoring

Monitoring은 시스템의 상태와 성능을 지속적으로 수집하고 확인하는 활동이다.

대표적으로 다음 데이터를 활용한다.

- CPU 사용률
- Memory 사용량
- Network Traffic
- Disk I/O
- Container 상태
- 애플리케이션 응답 시간

Docker에서는 `docker stats`를 통해 기본적인 자원 사용량을 확인할 수 있다.

또한 cAdvisor와 같은 도구를 이용하여 컨테이너의 자원 지표를 수집할 수 있다.

#### Observability

Observability는 시스템이 외부로 제공하는 데이터를 이용하여 내부 상태와 문제의 원인을 이해할 수 있는 능력을 의미한다.

대표적으로 다음 세 가지 데이터를 활용한다.

| 데이터 | 역할 |
|---|---|
| Metrics | 시스템의 상태와 성능을 수치로 표현 |
| Logs | 애플리케이션과 시스템에서 발생한 이벤트 기록 |
| Traces | 요청이 여러 서비스에 걸쳐 처리되는 흐름 추적 |

예를 들어 Spring Boot 기반의 MSA에서 결제 요청이 느려졌다고 가정하자.

Metrics로는 응답 시간 증가를 확인할 수 있다.

Logs에서는 특정 API 오류를 확인할 수 있다.

Traces에서는 요청이 어떤 서비스와 데이터베이스를 거치면서 지연되었는지 분석할 수 있다.

이러한 데이터를 연결하면 단순히 장애가 발생했다는 사실을 넘어 원인을 추적할 수 있다.

다만 Monitoring과 Observability는 완전히 분리된 기술이 아니다.

Monitoring은 Observability를 구성하는 중요한 활동 중 하나이며, 두 개념은 함께 활용된다.

---

### Docker Volume과 데이터 지속성

컨테이너는 이미지를 기반으로 생성된다.

컨테이너 내부에는 쓰기 가능한 파일 시스템 계층이 존재한다.

따라서 실행 중인 컨테이너에서 새로운 파일을 생성하거나 기존 파일을 변경할 수 있다.

하지만 컨테이너를 삭제하면 해당 컨테이너의 쓰기 계층에 저장된 데이터는 함께 제거된다.

예를 들어 Database를 컨테이너에서 실행한다고 가정하자.

데이터베이스 파일을 컨테이너의 쓰기 계층에만 저장한다면 컨테이너 삭제 시 데이터가 손실될 수 있다.

이러한 문제를 해결하기 위해 Docker는 Volume과 Mount 기능을 제공한다.

#### Docker에서 사용하는 주요 Mount 방식

| 유형 | 설명 |
|---|---|
| Bind Mount | 호스트의 특정 경로를 컨테이너에 연결 |
| Volume | Docker가 관리하는 저장소를 컨테이너에 연결 |
| tmpfs Mount | 호스트 메모리를 이용한 임시 파일 시스템 |

이 중 Bind Mount와 Docker Volume은 데이터 지속성과 공유에 자주 사용된다.

#### Docker Volume 생성

다음 명령어를 실행한다.

```bash
docker volume create mydata
```

생성된 Volume을 확인한다.

```bash
docker volume ls
```

출력 예시:

```text
DRIVER    VOLUME NAME
local     mydata
```

이제 해당 Volume을 사용하는 컨테이너를 실행한다.

```bash
docker run --rm \
  --mount source=mydata,target=/data \
  busybox \
  sh -c 'echo "Docker Volume Test" > /data/message.txt'
```

이 명령어는 컨테이너 내부의 `/data`에 연결된 Volume에 파일을 생성한다.

`--rm` 옵션을 사용했으므로 명령이 종료되면 컨테이너는 자동으로 삭제된다.

하지만 Volume은 별도로 남아 있다.

이제 다른 컨테이너에서 같은 Volume을 연결한다.

```bash
docker run --rm \
  --mount source=mydata,target=/data \
  busybox \
  cat /data/message.txt
```

출력 결과:

```text
Docker Volume Test
```

첫 번째 컨테이너가 삭제되었지만 데이터는 유지되었다.

이것이 Docker Volume을 사용하는 중요한 이유이다.

Volume은 컨테이너와 데이터의 생명주기를 분리할 수 있도록 지원한다.

---

### Dockerfile의 개념

지금까지는 Docker Hub에서 제공하는 이미지를 다운로드하여 사용했다.

하지만 실제 애플리케이션을 개발하는 환경에서는 직접 이미지를 생성해야 하는 경우가 많다.

예를 들어 Spring Boot 애플리케이션을 개발했다고 가정하자.

이 애플리케이션을 Docker 컨테이너로 실행하려면 Java Runtime과 애플리케이션 JAR 등의 파일이 필요하다.

Dockerfile을 사용하면 이러한 이미지 생성 과정을 코드로 정의할 수 있다.

Dockerfile은 Docker Image를 빌드하기 위한 명령어와 설정을 작성한 파일이다.

#### Dockerfile 예제

먼저 기본적인 Nginx 이미지를 이용하여 간단한 사용자 정의 이미지를 만들어보자.

```dockerfile
FROM nginx:stable

RUN printf '%s\n' \
    '<html>' \
    '<body>' \
    '<h1>My Docker Application</h1>' \
    '</body>' \
    '</html>' \
    > /usr/share/nginx/html/index.html

EXPOSE 80
```

각 명령어의 의미는 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `FROM` | Base Image 지정 |
| `RUN` | 이미지 빌드 과정에서 명령 실행 |
| `EXPOSE` | 컨테이너에서 사용하는 포트 문서화 |

여기서 `EXPOSE 80`은 컨테이너가 80번 포트를 사용한다는 정보를 명시하는 것이다.

이 명령어 자체가 호스트의 80번 포트를 공개하는 것은 아니다.

실제로 호스트에서 접근할 포트를 연결하려면 `docker run -p` 등의 설정이 필요하다.

#### Docker Image 빌드

작성한 Dockerfile을 이용하여 이미지를 생성한다.

```bash
docker build -t my-nginx:0.1.0 .
```

여기서 `-t`는 이미지 이름과 태그를 지정한다.

마지막의 `.`은 현재 디렉터리를 Build Context로 사용한다는 의미이다.

빌드한 이미지를 확인한다.

```bash
docker image ls
```

이미지가 정상적으로 생성되었다면 다음과 같은 정보를 확인할 수 있다.

```text
REPOSITORY   TAG
my-nginx     0.1.0
```

이제 이미지를 실행한다.

```bash
docker run -d \
  --name my-nginx-app \
  -p 8080:80 \
  my-nginx:0.1.0
```

브라우저에서 다음 주소에 접근한다.

```text
http://localhost:8080
```

정상적으로 실행되었다면 다음 문구를 확인할 수 있다.

```text
My Docker Application
```

이 과정을 통해 Dockerfile이 어떻게 Docker Image를 생성하고, 생성한 이미지가 컨테이너로 실행되는지 이해할 수 있다.

---

### Docker Compose의 개념

Dockerfile을 이용하면 개별 애플리케이션 이미지를 생성할 수 있다.

하지만 실제 서비스는 하나의 컨테이너만으로 구성되지 않는 경우가 많다.

예를 들어 다음과 같은 서비스 구조를 생각해보자.

```text
Application
├── Frontend
├── Backend
└── Database
```

이 서비스를 개별적인 `docker run` 명령어로 실행하려면 각각의 컨테이너를 생성하고 네트워크와 볼륨 등을 설정해야 한다.

서비스가 늘어날수록 실행 명령어와 설정이 복잡해질 수 있다.

Docker Compose는 이러한 문제를 해결하기 위한 도구이다.

Compose는 YAML 파일을 이용하여 여러 컨테이너로 구성된 애플리케이션을 정의하고 실행할 수 있도록 지원한다.

#### Docker CLI와 Docker Compose의 차이

| 구분 | Docker CLI | Docker Compose |
|---|---|---|
| 구성 방식 | 명령어와 옵션 | YAML 파일 |
| 실행 대상 | 개별 컨테이너 중심 | 여러 서비스로 구성된 애플리케이션 |
| 네트워크 설정 | 개별 명령어로 지정 | Compose 파일에서 정의 |
| 볼륨 설정 | 개별 명령어로 지정 | Compose 파일에서 정의 |
| 환경 변수 | CLI 옵션 사용 | Compose 파일 및 환경 변수 파일 |
| 재현성 | 실행 명령 관리 필요 | 선언적인 구성 파일 사용 |

Compose는 Docker CLI와 완전히 다른 기술이 아니다.

기존에 Docker에서 사용하던 이미지, 네트워크, 볼륨 등의 기능을 YAML로 정의하여 관리하는 방식이다.

따라서 Docker Compose를 제대로 이해하려면 먼저 다음 명령어의 역할을 알아야 한다.

```bash
docker run
```

```bash
docker network create
```

```bash
docker volume create
```

```bash
docker build
```

이러한 기능을 이해하면 Compose 파일의 설정이 실제 Docker 환경에 어떻게 반영되는지 파악하기 쉬워진다.

현재 일반적으로 사용하는 명령어 형식은 다음과 같다.

```bash
docker compose up -d
```

이전에는 다음 형태의 독립 실행형 Compose 명령어가 널리 사용되었다.

```bash
docker-compose up -d
```

현대적인 Docker Compose 환경에서는 Docker CLI 플러그인 형태인 `docker compose`를 사용하는 것이 일반적이다.

---

### Docker Compose와 MSA의 관계

여기서 한 가지 개념을 명확히 구분해야 한다.

여러 컨테이너를 실행한다고 해서 반드시 Microservice Architecture가 되는 것은 아니다.

MSA는 애플리케이션의 기능과 책임을 독립적인 서비스 단위로 분리하는 아키텍처이다.

반면 Docker Compose는 여러 컨테이너의 실행과 설정을 관리하는 도구이다.

예를 들어 하나의 애플리케이션을 Frontend, Backend, Database로 구분했다고 해서 반드시 MSA라고 볼 수는 없다.

이 구조는 일반적인 3-Tier Architecture일 수도 있다.

반면 결제, 주문, 회원 등의 기능을 독립적인 서비스로 분리하고 각각의 배포와 데이터 관리 전략을 가진다면 MSA의 특징을 갖게 된다.

Docker Compose는 이러한 서비스들을 로컬 환경에서 함께 실행하는 데 사용할 수 있다.

하지만 Compose 자체가 서비스의 도메인 경계나 데이터 소유권을 설계해 주는 것은 아니다.

따라서 **Docker Compose는 여러 컨테이너의 실행을 관리하는 기술이고, MSA는 애플리케이션을 설계하는 아키텍처 방식**이라고 구분하는 것이 정확하다.

---

### Docker Swarm과 컨테이너 오케스트레이션

Docker Compose를 이용하면 하나의 Docker Host에서 여러 컨테이너로 구성된 애플리케이션을 편리하게 실행할 수 있다.

하지만 여러 서버에서 컨테이너를 분산 실행해야 한다면 어떻게 해야 할까?

예를 들어 다음과 같은 서버가 존재한다고 가정하자.

```text
Server A
Server B
Server C
```

각 서버에서 Docker Engine이 실행 중이다.

여러 서버를 하나의 클러스터처럼 관리하고 서비스를 분산 배포하고 싶다면 컨테이너 오케스트레이션 기술을 사용할 수 있다.

Docker Swarm은 Docker Engine에서 제공하는 컨테이너 오케스트레이션 기능이다.

Docker Swarm에서는 여러 Docker Host를 하나의 Swarm Cluster로 구성할 수 있다.

```mermaid
flowchart TD
    A["Docker Swarm Cluster"] --> B["Manager Node"]

    B --> C["Worker Node A"]
    B --> D["Worker Node B"]
    B --> E["Worker Node C"]

    C --> F["Container"]
    D --> G["Container"]
    E --> H["Container"]
```

Docker Swarm은 다음과 같은 기능을 제공한다.

- 클러스터 구성
- 서비스 배포
- Replica 관리
- 서비스 확장
- Rolling Update
- 장애 발생 시 작업 재스케줄링
- 서비스 네트워킹

#### Docker Swarm 초기화

Docker Engine이 설치된 환경에서 다음 명령어를 사용할 수 있다.

```bash
docker swarm init
```

이 명령어는 현재 Docker Engine을 Swarm Manager로 초기화한다.

초기화가 완료되면 클러스터에 다른 Node를 연결할 수 있는 명령어가 표시된다.

Swarm에서는 다음 명령어로 서비스를 생성할 수 있다.

```bash
docker service create \
  --name nginx-service \
  --replicas 3 \
  nginx:stable
```

이 명령어는 Nginx 서비스를 Replica 3개로 실행하도록 요청한다.

생성된 서비스를 확인한다.

```bash
docker service ls
```

서비스의 작업을 확인한다.

```bash
docker service ps nginx-service
```

이처럼 Docker Swarm은 개별 컨테이너보다 상위 수준의 서비스 관리 기능을 제공한다.

Docker Swarm과 Kubernetes는 모두 컨테이너 오케스트레이션을 지원하지만, 기능 범위와 생태계, 운영 방식에는 차이가 있다.

---

### Docker와 CI/CD

Docker를 이용하여 이미지를 만들고 컨테이너를 배포하는 방법을 이해했다면 다음 단계는 이러한 작업을 자동화하는 것이다.

실제 개발 환경에서는 애플리케이션이 지속적으로 변경된다.

새로운 기능을 추가하거나 버그를 수정하면 새로운 버전의 애플리케이션을 배포해야 한다.

이때 매번 개발자가 직접 다음 작업을 수행한다면 비효율적이다.

```text
소스 코드 변경
    ↓
애플리케이션 빌드
    ↓
Docker Image 생성
    ↓
Registry 업로드
    ↓
기존 컨테이너 교체
    ↓
새로운 버전 확인
```

CI/CD는 이러한 과정을 자동화하는 데 활용된다.

#### CI란?

CI는 Continuous Integration의 약자이다.

지속적 통합이라는 의미이며 개발자가 변경한 코드를 지속적으로 통합하고 빌드, 테스트 등의 검증을 수행하는 방식이다.

대표적인 작업은 다음과 같다.

- 소스 코드 Checkout
- 의존성 다운로드
- 애플리케이션 빌드
- 단위 테스트
- 정적 분석
- Docker Image 생성

#### CD란?

CD는 Continuous Delivery 또는 Continuous Deployment를 의미할 수 있다.

Continuous Delivery는 배포 가능한 상태를 지속적으로 유지하고, 필요할 때 배포할 수 있도록 하는 방식이다.

Continuous Deployment는 사전에 정의된 검증을 통과한 변경 사항을 자동으로 운영 환경까지 배포하는 방식이다.

두 개념의 차이를 이해해야 한다.

| 구분 | Continuous Integration | Continuous Delivery | Continuous Deployment |
|---|---|---|---|
| 주요 목적 | 코드 통합 및 검증 | 배포 가능한 상태 유지 | 자동 배포 |
| 빌드 | 수행 | 활용 | 활용 |
| 테스트 | 수행 | 활용 | 활용 |
| 배포 준비 | 일부 포함 | 핵심 목표 | 자동 배포의 전제 |
| 운영 배포 | 필수 아님 | 승인 후 수행 가능 | 자동 수행 |

이러한 CI/CD를 구현하기 위한 대표적인 도구로 GitHub Actions와 Jenkins 등이 있다.

---

### Docker 기반 CI/CD의 전체 구조

일반적인 Docker 기반 CI/CD 구조를 살펴보자.

```mermaid
flowchart TD
    A["Developer"] --> B["Git Repository"]

    B -->|"Push / Webhook"| C["CI/CD Pipeline"]

    C --> D["Build"]
    D --> E["Test"]
    E --> F["Docker Image Build"]

    F --> G["Container Registry"]

    G --> H["Deployment"]

    H --> I["Docker Host 또는 Container Platform"]

    I --> J["Application Service"]
```

개발자는 Git Repository에 코드를 Push한다.

CI/CD 시스템은 변경을 감지한 뒤 애플리케이션을 빌드하고 테스트한다.

검증이 완료되면 Docker Image를 생성한다.

생성한 이미지는 Registry에 업로드한다.

배포 환경은 Registry에서 이미지를 다운로드하여 새로운 컨테이너를 실행한다.

이때 중요한 점은 소스 코드와 컨테이너 이미지의 역할이 다르다는 사실이다.

Git Repository는 소스 코드를 관리한다.

Container Registry는 빌드한 이미지를 관리한다.

CI/CD 시스템은 두 요소를 연결하여 배포 가능한 결과물을 생성한다.

이러한 역할 분리는 배포 파이프라인을 설계할 때 중요하다.

---

### AWS ECS와 ECR

Docker를 이용한 애플리케이션 배포는 로컬 서버나 가상 머신 환경에만 한정되지 않는다.

AWS와 같은 클라우드 환경에서도 컨테이너를 실행할 수 있다.

AWS에서는 대표적으로 다음 두 서비스를 사용할 수 있다.

| 서비스 | 역할 |
|---|---|
| Amazon ECR | 컨테이너 이미지 저장 및 관리 |
| Amazon ECS | 컨테이너 애플리케이션 실행 및 관리 |

#### Amazon ECR

Amazon ECR은 Elastic Container Registry의 약자이다.

AWS에서 제공하는 관리형 컨테이너 이미지 Registry이다.

Docker Image를 ECR에 업로드하면 AWS 환경에서 해당 이미지를 사용할 수 있다.

```mermaid
flowchart LR
    A["Docker Image"] -->|"Push"| B["Amazon ECR"]

    B -->|"Pull"| C["Amazon ECS"]
```

#### Amazon ECS

Amazon ECS는 Elastic Container Service의 약자이다.

AWS에서 컨테이너 기반 애플리케이션을 실행하고 관리하는 데 사용하는 서비스이다.

ECS에서는 Task Definition을 이용하여 컨테이너 실행 설정을 정의한다.

Task Definition에는 대표적으로 다음 정보가 포함된다.

- Container Image
- CPU 및 Memory 설정
- Container Port
- 환경 변수
- 로그 설정
- Volume 구성

ECS Service는 Task Definition을 기준으로 원하는 수의 Task를 실행하고 유지하도록 관리한다.

이러한 개념은 Docker의 이미지, 컨테이너, 자원 관리 기능을 이해하면 더 쉽게 접근할 수 있다.

---

### Docker 기반 3-Tier Architecture

지금까지 살펴본 기술을 실제 애플리케이션에 적용하기 위해 3-Tier 구조를 생각해보자.

3-Tier Architecture는 일반적으로 애플리케이션을 다음 세 계층으로 나누는 방식이다.

1. Presentation Tier
2. Application Tier
3. Data Tier

각 계층은 다음 역할을 수행한다.

| 계층 | 역할 |
|---|---|
| Frontend | 사용자 화면과 요청 처리 |
| Backend | 비즈니스 로직 및 API 처리 |
| Database | 데이터 저장 및 조회 |

예를 들어 간단한 일기 작성 서비스인 My Diary를 구성한다고 가정하자.

사용자는 Frontend에서 일기 제목과 내용을 입력한다.

Frontend는 해당 데이터를 Backend API에 전달한다.

Backend는 요청을 검증하고 Database에 저장한다.

이후 사용자가 일기 목록을 조회하면 Backend는 Database에서 데이터를 가져와 Frontend에 전달한다.

전체 흐름은 다음과 같다.

```mermaid
flowchart LR
    A["User"] --> B["Frontend"]

    B --> C["Backend API"]

    C --> D["Database"]
```

이러한 구조를 Docker 컨테이너로 구현하면 각 계층을 독립적인 컨테이너로 실행할 수 있다.

예를 들어 Frontend와 Backend를 각각 여러 개의 컨테이너로 실행하고, Database는 별도의 컨테이너로 구성할 수 있다.

서비스의 요구사항에 따라 Reverse Proxy나 Load Balancer를 추가할 수도 있다.

---

### VM 기반 My Diary 서비스 아키텍처

먼저 가상 머신 기반의 Docker 환경을 생각해보자.

이 구조에서는 하나 이상의 가상 머신에 Docker Engine을 설치하고 애플리케이션 컨테이너를 실행한다.

GitHub에서 소스 코드를 관리하고 Jenkins를 이용해 빌드와 배포를 자동화할 수 있다.

또한 Docker Hub 또는 Private Registry를 이용하여 이미지를 저장한다.

전체 아키텍처는 다음과 같다.

```mermaid
flowchart TD
    A["Developer"] --> B["GitHub Repository"]

    B -->|"Webhook"| C["Jenkins"]

    C --> D["Build"]
    D --> E["Test"]
    E --> F["Docker Image Build"]

    F --> G["Container Registry"]

    G --> H["Docker Host"]

    H --> I["Reverse Proxy / Load Balancer"]

    I --> J["Frontend Containers"]
    J --> K["Backend Containers"]
    K --> L["Database"]
```

이 구조에서 각 구성 요소의 역할은 다음과 같다.

#### GitHub

소스 코드를 관리한다.

개발자가 코드를 변경하고 Push하면 GitHub Webhook을 통해 Jenkins에 이벤트를 전달할 수 있다.

#### Jenkins

애플리케이션 빌드와 테스트, 이미지 생성, 배포 등을 자동화한다.

Jenkins Pipeline을 이용하면 각 작업을 단계별로 구성할 수 있다.

#### Container Registry

Jenkins가 생성한 Docker Image를 저장한다.

Docker Hub나 Private Registry를 사용할 수 있다.

#### Reverse Proxy

사용자의 요청을 적절한 애플리케이션 컨테이너로 전달한다.

Nginx나 HAProxy 등의 기술을 활용할 수 있다.

#### Frontend

사용자의 요청을 받아 화면을 제공한다.

#### Backend

비즈니스 로직과 API를 처리한다.

#### Database

애플리케이션 데이터를 저장한다.

이러한 구조를 구현하려면 앞서 살펴본 이미지, 컨테이너, 네트워크, 볼륨, 리소스 관리 기능이 모두 필요하다.

따라서 3-Tier 애플리케이션은 Docker의 개별 기능을 종합적으로 활용하는 좋은 예제이다.

---

### AWS ECS 기반 My Diary 서비스 아키텍처

이제 동일한 애플리케이션을 AWS 환경으로 확장한다고 가정하자.

기존 VM 환경에서는 Docker Host와 Container Registry를 직접 관리했다.

반면 AWS 환경에서는 ECS와 ECR 등의 서비스를 활용할 수 있다.

전체적인 애플리케이션 구조는 여전히 Frontend, Backend, Database로 구성된다.

하지만 배포 환경과 인프라 관리 방식이 달라진다.

```mermaid
flowchart TD
    A["Developer"] --> B["AWS CodeCommit"]

    B --> C["CI/CD Trigger"]

    C --> D["Jenkins Pipeline"]

    D --> E["Build"]
    E --> F["Test"]
    F --> G["Docker Image Build"]

    G --> H["Amazon ECR"]

    H --> I["Amazon ECS"]

    I --> J["Frontend Tasks"]
    I --> K["Backend Tasks"]
    I --> L["Database Tier"]

    J --> K
    K --> L
```

여기서 중요한 것은 애플리케이션의 논리적인 구조가 반드시 변경되는 것은 아니라는 사실이다.

Frontend는 여전히 Backend API를 호출한다.

Backend는 여전히 Database에 접근한다.

하지만 컨테이너 실행 환경은 기존 VM 기반 Docker Host에서 AWS ECS로 변경된다.

이미지 저장소도 Docker Hub나 Private Registry 대신 ECR을 사용할 수 있다.

이러한 구조를 통해 기존 Docker 기술이 클라우드 환경에서 어떻게 활용되는지 이해할 수 있다.

다만 실제 운영 환경에서 Database를 반드시 ECS 컨테이너로 실행해야 하는 것은 아니다.

데이터의 안정성과 백업, 복구, 가용성 등을 고려하여 Amazon RDS와 같은 관리형 데이터베이스 서비스를 사용하는 방법도 있다.

---

### VM 환경과 AWS ECS 환경 비교

두 환경은 동일한 애플리케이션을 실행한다는 공통점이 있다.

하지만 인프라의 관리 책임과 배포 방식에는 차이가 있다.

| 비교 항목 | VM 기반 Docker | AWS ECS |
|---|---|---|
| 서버 구성 | VM 직접 구성 | ECS 실행 환경 활용 |
| 컨테이너 실행 | Docker Engine | ECS Task |
| 이미지 저장 | Docker Hub, Private Registry | Amazon ECR 등 |
| 서비스 관리 | Docker CLI, Compose, Swarm 등 | ECS Service |
| 네트워크 | Docker Network와 호스트 네트워크 | VPC 및 ECS 네트워크 구성 |
| 자원 관리 | Docker Resource 설정 | ECS Task 및 Container 설정 |
| 배포 자동화 | Jenkins, GitHub Actions 등 | Jenkins 및 AWS 서비스 연동 가능 |
| 서버 운영 | 직접 관리 범위가 큼 | 실행 방식에 따라 관리 범위가 달라짐 |

ECS에서는 EC2 기반 실행과 Fargate 기반 실행 등 서로 다른 방식으로 컨테이너를 운영할 수 있다.

따라서 ECS를 사용한다고 해서 모든 인프라 관리 작업이 자동으로 사라지는 것은 아니다.

어떤 실행 방식을 선택하는지에 따라 관리해야 할 항목이 달라진다.

이러한 차이를 이해하는 것은 온프레미스 기반 컨테이너 환경을 클라우드로 이전할 때 중요하다.

---

### Docker를 처음부터 순서대로 이해해야 하는 이유

Docker의 기능들은 개별적으로 사용할 수 있지만 실제 서비스에서는 서로 연결된다.

예를 들어 Docker Compose를 이용하여 여러 컨테이너를 실행하려고 한다면 다음 내용을 이해해야 한다.

먼저 Image가 무엇인지 알아야 한다.

그래야 Compose에서 어떤 Image를 사용할지 결정할 수 있다.

Container의 실행 방식을 알아야 한다.

그래야 Port와 환경 변수, 실행 명령을 설정할 수 있다.

Network의 개념을 알아야 한다.

그래야 Frontend와 Backend, Database 사이의 연결을 구성할 수 있다.

Volume의 역할을 알아야 한다.

그래야 Database 데이터를 컨테이너와 별도로 저장할 수 있다.

Resource Management를 이해해야 한다.

그래야 컨테이너가 호스트 자원을 과도하게 사용하지 않도록 제어할 수 있다.

이러한 개념이 연결된 것이 Docker Compose이다.

또한 CI/CD를 구성하려면 Dockerfile과 Image Build, Registry Push 및 Pull 과정을 이해해야 한다.

AWS ECS 환경으로 확장하려면 이러한 개념에 클라우드 네트워크와 IAM, ECS Task 및 Service 관리 등이 추가된다.

즉 다음과 같은 관계가 형성된다.

```mermaid
flowchart TD
    A["Container Virtualization"] --> B["Docker Engine"]

    B --> C["Image"]
    B --> D["Container"]

    C --> E["Dockerfile"]
    D --> F["Network"]
    D --> G["Volume"]
    D --> H["Resource Management"]

    E --> I["Docker Compose"]
    F --> I
    G --> I
    H --> I

    I --> J["CI/CD"]
    J --> K["Container Registry"]

    K --> L["Docker Swarm"]
    K --> M["AWS ECS"]

    L --> N["Container Service"]
    M --> N
```

이러한 구조를 이해하면 Docker Compose나 ECS를 학습할 때 새로운 개념처럼 보이는 설정도 기존 Docker 기능의 확장으로 이해할 수 있다.

---

### Docker 전체 기술 구성

Docker를 단계적으로 이해하기 위한 전체 기술 영역은 다음과 같이 정리할 수 있다.

| 단계 | 기술 영역 | 핵심 목표 |
|---|---|---|
| 1 | 컨테이너 가상화 | VM과 컨테이너의 차이 이해 |
| 2 | Docker Platform | Docker 실행 환경과 구성 요소 이해 |
| 3 | Docker Engine | Docker Engine 설치 및 관리 |
| 4 | Docker Image | 이미지 다운로드, 업로드, Registry 이해 |
| 5 | Docker Container | 컨테이너 생성 및 CLI 관리 |
| 6 | Docker Network | 컨테이너 네트워크 구성 |
| 7 | Resource Management | CPU, Memory, Monitoring |
| 8 | Docker Volume | 데이터 지속성 및 Mount |
| 9 | Dockerfile | 사용자 정의 이미지 생성 |
| 10 | Docker Compose | 멀티 컨테이너 서비스 구성 |
| 11 | Docker Swarm | 컨테이너 클러스터 및 오케스트레이션 |
| 12 | Docker CI | GitHub Actions 및 Jenkins 기반 자동화 |
| 13 | AWS ECS / ECR | AWS 기반 컨테이너 실행 및 이미지 관리 |
| 14 | My Diary Project | 3-Tier 애플리케이션과 CI/CD 통합 |

전체 과정은 크게 세 가지 단계로 구분할 수 있다.

#### 첫 번째: Docker 기본 구조 이해

컨테이너 가상화와 Docker Engine, Image, Container의 개념을 이해한다.

이 단계에서는 Docker가 어떻게 컨테이너를 생성하고 실행하는지 파악하는 것이 중요하다.

#### 두 번째: Docker 운영 기능 이해

Network, Resource Management, Volume 등을 활용하여 컨테이너를 서비스로 구성한다.

Dockerfile과 Docker Compose를 이용해 이미지 생성과 멀티 컨테이너 구성을 코드로 관리할 수 있다.

#### 세 번째: Docker 기반 서비스 자동화

Docker Swarm과 CI/CD를 이용하여 컨테이너 배포와 운영을 자동화한다.

나아가 AWS ECS와 ECR을 이용하여 클라우드 환경에서 애플리케이션을 실행한다.

마지막으로 이러한 기술을 하나의 3-Tier 프로젝트에 적용할 수 있다.

---

### 실습 환경 구성 시 고려할 사항

Docker를 이용한 실습은 다양한 환경에서 수행할 수 있다.

대표적으로 다음과 같은 환경을 사용할 수 있다.

| 환경 | 특징 |
|---|---|
| Ubuntu Linux | Docker Engine을 직접 설치하여 실행 |
| VirtualBox VM | 가상 머신에 Ubuntu를 설치 |
| macOS Docker Desktop | macOS에서 Linux 컨테이너 실행 |
| UTM | Apple Silicon 환경에서 가상 머신 구성 |
| AWS EC2 | 클라우드 VM에 Docker 설치 |
| AWS ECS | AWS 관리형 컨테이너 오케스트레이션 |

기존 Ubuntu 기반 예제에서는 Ubuntu 22.04와 Docker Engine 24 계열을 사용하는 구성이 있다.

다만 이는 해당 예제가 작성된 당시의 환경이다.

현재 Docker Engine은 이후 버전까지 발전했으므로 설치 환경에 따라 지원되는 명령어와 기본 설정을 확인해야 한다.

특히 Docker Compose는 현재 `docker compose` 형태를 사용하는 것이 일반적이다.

#### Apple Silicon 환경

Apple Silicon 기반 Mac에서는 x86_64 환경과 ARM64 환경의 차이를 고려해야 한다.

예를 들어 UTM을 이용하여 Linux 가상 머신을 생성할 때는 크게 두 가지 방식을 생각할 수 있다.

| 방식 | 의미 | 특징 |
|---|---|---|
| Virtualize | 호스트와 호환되는 아키텍처의 가상화 | 일반적으로 빠른 실행 |
| Emulate | 다른 CPU 아키텍처를 에뮬레이션 | 호환성 확보 가능하지만 성능 부담 |

ARM64 Ubuntu 환경을 사용한다면 가능한 경우 Virtualize 방식을 활용할 수 있다.

반면 반드시 x86_64 전용 운영체제나 실행 파일을 사용해야 한다면 에뮬레이션이 필요할 수 있다.

또한 VM에서 Docker 컨테이너의 서비스를 외부로 노출하려면 VM의 네트워크 구성을 함께 확인해야 한다.

일반적으로 Bridged Network와 NAT 기반 Shared Network는 서로 다른 접근 방식을 제공한다.

따라서 동일한 `docker run -p 8080:80` 명령어를 사용하더라도 VM 네트워크 설정에 따라 호스트에서 접근하는 방법이 달라질 수 있다.

---

### 실무에서 Docker를 활용하기 위한 핵심 전략 12가지

Docker를 실제 서비스에 적용할 때는 명령어를 사용하는 방법뿐 아니라 운영 효율성과 안정성을 함께 고려해야 한다.

#### 1. 이미지와 컨테이너를 명확하게 구분한다

이미지는 실행을 위한 패키지이고, 컨테이너는 이미지를 기반으로 실행되는 인스턴스이다.

이 차이를 이해하면 배포 과정에서 발생하는 문제를 더 정확하게 분석할 수 있다.

#### 2. Base Image를 신중하게 선택한다

이미지의 크기와 보안 업데이트, CPU 아키텍처, 런타임 호환성 등을 고려해야 한다.

특히 운영 환경에서는 검증된 이미지 태그나 Digest를 사용하는 것이 좋다.

#### 3. 컨테이너 내부에 중요한 데이터를 직접 저장하지 않는다

컨테이너가 삭제되거나 교체될 수 있다는 점을 고려해야 한다.

데이터베이스와 업로드 파일 등은 Volume이나 별도 스토리지를 활용하는 것이 적절하다.

#### 4. 서비스별 네트워크를 분리한다

모든 컨테이너를 하나의 네트워크에 연결하기보다 통신이 필요한 서비스들을 적절하게 분리할 수 있다.

이렇게 하면 불필요한 네트워크 접근을 줄이는 데 도움이 된다.

#### 5. CPU와 Memory 제한을 고려한다

컨테이너의 리소스 사용량을 관찰하고 적절한 제한을 설정해야 한다.

특히 Java 애플리케이션에서는 Heap뿐 아니라 JVM의 전체 메모리 사용량을 함께 고려해야 한다.

#### 6. Dockerfile을 재현 가능하게 작성한다

이미지 빌드 과정에 필요한 의존성과 실행 설정을 명확하게 정의한다.

특히 불필요한 패키지 설치를 줄이고, 검증된 Base Image를 사용하는 것이 중요하다.

#### 7. Docker CLI와 Compose의 역할을 구분한다

Docker CLI는 개별 Docker 리소스의 생성과 관리 기능을 제공한다.

Compose는 이러한 기능을 선언적인 YAML 구성으로 관리한다.

따라서 Docker CLI의 동작을 이해하면 Compose의 설정도 더 쉽게 파악할 수 있다.

#### 8. 컨테이너의 상태를 지속적으로 관찰한다

CPU와 Memory 사용량만으로 서비스의 정상 상태를 판단하지 않는다.

애플리케이션 로그와 오류율, 응답 시간 등의 정보를 함께 확인해야 한다.

#### 9. 이미지 Registry를 배포 과정의 핵심 구성 요소로 관리한다

이미지를 저장하는 Registry에 문제가 발생하면 신규 배포와 이미지 다운로드에 영향을 줄 수 있다.

따라서 Registry의 접근 권한과 가용성, 이미지 보존 정책 등을 고려해야 한다.

#### 10. CI/CD에서 빌드와 배포를 분리한다

이미지를 생성하는 단계와 실제 운영 환경에 배포하는 단계를 구분한다.

이를 통해 검증된 이미지를 여러 환경에서 재사용할 수 있다.

#### 11. 컨테이너 오케스트레이션의 역할을 이해한다

Docker Compose는 여러 컨테이너의 구성을 관리한다.

Docker Swarm과 Kubernetes, AWS ECS 등의 오케스트레이션 플랫폼은 여러 서버 또는 관리형 실행 환경에서 서비스의 배포와 운영을 지원한다.

각 도구의 책임을 구분해야 한다.

#### 12. 애플리케이션 구조와 인프라 구조를 분리한다

Frontend, Backend, Database의 논리적인 책임은 VM 환경에서도 유지될 수 있고 AWS ECS 환경에서도 유지될 수 있다.

따라서 애플리케이션 구조를 명확하게 설계하면 실행 환경을 변경할 때 필요한 작업을 체계적으로 분석할 수 있다.

---

### Docker와 Kubernetes, Helm의 관계

Docker에 익숙해지면 Kubernetes와 Helm을 이해하는 데도 도움이 된다.

다만 각 기술의 역할은 구분해야 한다.

Docker는 컨테이너 이미지를 생성하고 컨테이너를 실행하는 기능을 제공한다.

Kubernetes는 컨테이너화된 애플리케이션의 배포와 확장, 상태 관리를 지원하는 오케스트레이션 플랫폼이다.

Helm은 Kubernetes 리소스를 Chart라는 패키지로 관리하는 도구이다.

```mermaid
flowchart TD
    A["Application Source"] --> B["Dockerfile"]

    B --> C["Container Image"]

    C --> D["Container Registry"]

    D --> E["Kubernetes Cluster"]

    F["Helm Chart"] --> E

    E --> G["Deployment"]
    E --> H["Service"]
    E --> I["ConfigMap"]
    E --> J["Secret"]

    G --> K["Application Pods"]
```

여기서 Kubernetes가 반드시 Docker Engine을 직접 사용해야 하는 것은 아니다.

현대적인 Kubernetes 환경에서는 containerd나 CRI-O와 같은 CRI 호환 컨테이너 런타임을 사용할 수 있다.

하지만 Docker로 빌드한 OCI 호환 컨테이너 이미지는 Kubernetes 환경에서도 활용할 수 있다.

따라서 Docker Image와 Registry, Network, Volume 등의 개념을 이해하면 Kubernetes의 Deployment, Service, PersistentVolume 등을 이해할 때 도움이 된다.

Helm은 이러한 Kubernetes 리소스의 생성과 관리를 패키지 단위로 자동화하는 역할을 한다.

---

### 실습 소스 코드

Docker와 Kubernetes 관련 예제 코드는 다음 GitHub Repository를 참고할 수 있다.

**Docker 및 CI/CD 예제**

[hylee-kevin/fastcampus GitHub Repository](https://github.com/hylee-kevin/fastcampus/tree/main?utm_source=chatgpt.com)

이 Repository는 `ch01`, `ch02` 등과 같이 주제별 디렉터리로 구성되어 있다.

Docker의 기본 기능부터 실제 애플리케이션 구성으로 이어지는 내용을 확인할 때 참고할 수 있다.

**Kubernetes 및 DevOps 예제**

[Fastcampus Kubernetes DevOps GitHub Repository 목록](https://github.com/orgs/Fastcampus-Kubernetes-Devops/repositories?utm_source=chatgpt.com)

이 GitHub 조직에서는 Kubernetes와 DevOps 관련 예제를 확인할 수 있다.

Docker에서 이해한 이미지와 컨테이너의 개념을 Kubernetes의 Pod, Deployment, Service 및 Helm Chart와 연결하는 데 참고할 수 있다.

다만 예제의 작성 시점에 따라 Docker, Kubernetes, Helm의 API와 설정 방식이 현재 버전과 다를 수 있다.

따라서 기존 구현이 어떤 목적으로 작성되었는지 이해하고, 현재 환경에 적용할 때는 해당 버전의 공식 문서를 함께 확인하는 것이 좋다.

---

### 정리

Docker는 애플리케이션을 컨테이너 이미지로 패키징하고 실행할 수 있도록 지원하는 플랫폼이다.

하지만 Docker를 실제 서비스에 활용하려면 단순히 컨테이너를 생성하고 실행하는 방법만 이해해서는 충분하지 않다.

Docker의 주요 관리 대상인 Image, Container, Network, Resource Management, Volume을 함께 이해해야 한다.

이미지는 컨테이너를 실행하기 위한 패키지이다.

컨테이너는 이미지를 기반으로 실행되는 격리된 프로세스 환경이다.

네트워크는 컨테이너 사이의 통신을 지원한다.

자원 관리는 CPU와 Memory 등의 사용량을 제어한다.

볼륨은 컨테이너와 데이터의 생명주기를 분리하는 역할을 한다.

이 다섯 가지 요소는 Docker 애플리케이션 운영의 기본이 된다.

이후 Dockerfile을 이용하면 직접 Docker Image를 생성할 수 있다.

Docker Compose를 사용하면 여러 컨테이너로 구성된 애플리케이션을 YAML 파일로 정의하고 실행할 수 있다.

Docker Swarm은 여러 Docker Host를 하나의 클러스터로 관리하는 기능을 제공한다.

GitHub Actions와 Jenkins 등의 CI/CD 도구를 연결하면 이미지 빌드와 테스트, 배포를 자동화할 수 있다.

이러한 기술은 AWS ECS 및 ECR을 이용한 클라우드 환경으로도 확장할 수 있다.

최종적으로 Frontend, Backend, Database로 구성된 3-Tier 애플리케이션을 Docker 컨테이너로 실행하고, Jenkins와 Container Registry를 연결하여 자동화된 배포 환경을 구성할 수 있다.

전체적인 관계는 다음과 같다.

```text
Container Virtualization
         ↓
Docker Engine
         ↓
Docker Image
         ↓
Docker Container
         ↓
Network / Resource / Volume
         ↓
Dockerfile
         ↓
Docker Compose
         ↓
Docker Swarm
         ↓
CI/CD
         ↓
Container Registry
         ↓
AWS ECS / ECR
         ↓
3-Tier Application Deployment
```

여기서 중요한 점은 모든 기술이 반드시 하나의 순서로 실행되어야 하는 것은 아니라는 사실이다.

각 기술은 서로 다른 역할을 수행하며, 요구사항에 따라 필요한 기술을 조합하여 사용한다.

예를 들어 단일 애플리케이션을 실행한다면 Docker Engine과 Image, Container만으로도 충분할 수 있다.

여러 애플리케이션을 함께 실행하려면 Docker Compose를 사용할 수 있다.

여러 서버에서 서비스를 운영하려면 컨테이너 오케스트레이션 기술을 고려할 수 있다.

지속적인 코드 변경과 배포 자동화가 필요하다면 CI/CD를 구성할 수 있다.

따라서 Docker를 학습할 때 가장 중요한 것은 개별 명령어를 암기하는 것이 아니라 **각 기술이 어떤 문제를 해결하고, 실제 애플리케이션의 개발부터 배포까지 어떤 역할을 수행하는지 이해하는 것**이다.

이러한 관점으로 Docker를 이해하면 Kubernetes와 Helm, AWS ECS 등으로 기술을 확장할 때도 전체 구조를 더 쉽게 파악할 수 있다.

#### 한 줄 요약

> Docker는 애플리케이션을 이미지로 패키징하고 컨테이너로 실행하는 플랫폼이다. Image, Container, Network, Resource Management, Volume은 Docker 운영의 핵심 구성 요소이며, Dockerfile과 Compose를 통해 이미지 생성과 멀티 컨테이너 구성을 코드로 관리할 수 있다. 여기에 Docker Swarm, CI/CD, Container Registry, AWS ECS와 ECR을 결합하면 컨테이너 기반 애플리케이션의 빌드부터 배포와 운영까지 연결되는 자동화된 시스템을 구축할 수 있다.
