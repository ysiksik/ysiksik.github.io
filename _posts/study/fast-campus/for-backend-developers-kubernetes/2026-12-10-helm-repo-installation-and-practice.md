---
layout: post
bigtitle: 'Helm'
subtitle: Ch 4. Helm Repo 설치 및 실습 
date: '2026-12-10 00:00:10 +0900'
categories:
    - for-backend-developers-kubernetes
comments: true
---

# Ch 4. Helm Repo 설치 및 실습

# Ch 4. Helm Repo 설치 및 실습
* toc
{:toc}

---

## 01. Helm Repo 구조

### Helm Chart Repository 완벽 이해: index.yaml 구조, Helm Repo 명령어 및 Chart 저장소 구축

Helm은 Kubernetes 애플리케이션을 설치하고 관리하기 위한 패키지 관리자이다.

Kubernetes에서 애플리케이션을 배포하려면 Deployment, Service, ConfigMap, Secret 등 다양한 리소스가 필요하다.

Helm은 이러한 리소스와 설정을 **Chart**라는 패키지로 구성하여 관리한다.

앞서 직접 작성한 Helm Chart도 다음과 같은 구조로 이루어져 있었다.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── pod.yaml
    └── service.yaml
```

이렇게 작성한 Chart는 로컬 디렉터리에서 직접 설치할 수 있다.

```bash
helm install myfirst-app ./myapp
```

그런데 여기서 한 가지 문제가 발생한다.

만약 여러 개발자가 동일한 Helm Chart를 사용해야 한다면 어떻게 해야 할까?

모든 개발자에게 Chart 디렉터리를 복사하여 전달하는 방식은 효율적이지 않다.

특히 다음과 같은 환경에서는 관리가 더욱 복잡해진다.

- 개발 환경과 운영 환경에서 동일한 Chart를 사용하는 경우
- 여러 Kubernetes 클러스터에 동일한 서비스를 배포하는 경우
- Chart를 여러 버전으로 관리해야 하는 경우
- CI/CD 시스템에서 특정 Chart Version을 다운로드해야 하는 경우
- 여러 개발팀이 공통 Chart를 재사용해야 하는 경우

이러한 상황에서는 Chart를 중앙에서 관리하고 필요한 사용자가 다운로드할 수 있도록 저장소를 구성하는 것이 좋다.

Helm은 이러한 목적을 위해 **Chart Repository**를 지원한다.

Chart Repository는 Helm Chart를 저장하고 배포하기 위한 저장소이다.

사용자는 Helm CLI를 통해 Repository를 등록하고, 원하는 Chart를 검색하거나 다운로드하여 Kubernetes에 설치할 수 있다.

이번에는 기존 HTTP 기반 Helm Chart Repository를 중심으로 구조와 동작 원리를 살펴본다.

---

### Helm Chart Repository란?

Helm Chart Repository는 Helm Chart 패키지를 저장하고 외부에 제공하는 저장소이다.

전통적인 Helm Chart Repository는 HTTP 또는 HTTPS 프로토콜을 이용하여 Helm CLI와 통신한다.

일반적으로 다음과 같은 구조를 가진다.

```mermaid
flowchart TD
    A["Helm CLI"] --> B["HTTP / HTTPS"]

    B --> C["Helm Chart Repository"]

    C --> D["index.yaml"]

    C --> E["myapp-0.1.0.tgz"]
    C --> F["myapp-0.2.0.tgz"]
    C --> G["backend-1.0.0.tgz"]

    D --> H["Chart 메타데이터"]
    D --> I["Chart Version 목록"]
    D --> J["다운로드 URL"]
    D --> K["Digest"]
```

사용자가 Helm CLI에서 Repository를 등록하면 Helm은 Repository의 `index.yaml` 파일을 확인한다.

이 파일에는 Repository에서 제공하는 Chart의 이름, 버전, 다운로드 URL 등의 정보가 저장되어 있다.

이후 사용자가 특정 Chart를 설치하면 Helm은 해당 Chart 패키지를 다운로드한다.

예를 들어 다음 명령어를 생각해보자.

```bash
helm install my-release bitnami/wordpress
```

이 명령어는 다음과 같이 구성된다.

| 구성 요소 | 의미 |
|---|---|
| `helm install` | Chart 설치 |
| `my-release` | 생성할 Release 이름 |
| `bitnami` | 등록된 Chart Repository 별칭 |
| `wordpress` | 다운로드하여 설치할 Chart 이름 |

Helm은 로컬에 등록된 `bitnami` Repository의 정보를 이용하여 WordPress Chart를 찾는다.

그다음 해당 Chart의 패키지를 다운로드하여 Kubernetes에 설치한다.

이때 Chart Repository와 Kubernetes 클러스터는 서로 다른 역할을 수행한다.

**Chart Repository는 Chart 파일을 배포한다.**

**Kubernetes 클러스터는 Chart를 통해 생성한 리소스를 실행한다.**

따라서 Helm Repository를 등록하는 작업 자체가 Kubernetes 리소스를 생성하는 것은 아니다.

---

### Helm Chart Repository는 왜 사용하는가?

Helm Chart Repository를 사용하면 Chart의 저장, 공유, 버전 관리를 중앙에서 수행할 수 있다.

예를 들어 백엔드 개발팀이 다음과 같은 서비스를 운영한다고 가정하자.

```text
Backend Services
├── payment-service
├── order-service
├── notification-service
└── user-service
```

각 서비스에는 Kubernetes에 배포하기 위한 Helm Chart가 존재한다.

Chart를 각 서비스 Repository에서만 관리한다면 CI/CD 시스템은 여러 저장소에서 파일을 가져와야 할 수 있다.

반면 Helm Chart Repository를 사용하면 패키징한 Chart를 하나의 위치에 보관할 수 있다.

```text
Helm Chart Repository
├── payment-service-1.0.0.tgz
├── payment-service-1.1.0.tgz
├── order-service-1.0.0.tgz
├── notification-service-1.0.0.tgz
└── user-service-1.0.0.tgz
```

이러한 구조를 통해 다음과 같은 이점을 얻을 수 있다.

| 장점 | 설명 |
|---|---|
| 중앙 집중식 관리 | 여러 Chart를 하나의 저장소에서 제공 |
| 버전 관리 | 동일한 Chart의 여러 버전 보관 |
| 배포 재현성 | 검증된 Chart Version을 지정하여 설치 |
| 팀 간 공유 | 공통 Chart와 애플리케이션 Chart 재사용 |
| CI/CD 연동 | 빌드 결과를 Chart 패키지로 배포 |
| 배포 표준화 | 환경별로 동일한 Chart 구조 사용 |
| 변경 이력 관리 | Chart 패키지의 버전을 기준으로 변경 추적 |

특히 여러 마이크로서비스를 운영하는 환경에서는 Chart를 애플리케이션 코드와 별도의 배포 산출물로 관리할 수 있다.

이러한 방식은 코드 배포와 Kubernetes 배포 설정을 명확하게 구분하는 데 도움이 된다.

---

### Helm Chart Repository의 기본 구조

전통적인 Helm Chart Repository는 기본적으로 HTTP 또는 HTTPS로 파일을 제공하는 웹 서버이다.

핵심 구성 요소는 다음과 같다.

1. `index.yaml`
2. Helm Chart 패키지인 `.tgz` 파일

선택적으로 `.prov`와 같은 서명 관련 파일도 제공할 수 있다.

예를 들어 다음과 같은 Repository 주소가 있다고 가정하자.

`https://charts.example.com/myrepo`

이 Repository의 파일 구조는 다음과 같을 수 있다.

```text
myrepo/
├── index.yaml
│
├── myapp-0.1.0.tgz
├── myapp-0.2.0.tgz
│
├── payment-service-1.0.0.tgz
├── payment-service-1.1.0.tgz
│
└── notification-service-1.0.0.tgz
```

각 파일의 역할은 다음과 같다.

| 파일 | 역할 |
|---|---|
| `index.yaml` | Repository에 등록된 Chart 목록과 버전 정보 관리 |
| `myapp-0.1.0.tgz` | MyApp Chart Version 0.1.0 |
| `myapp-0.2.0.tgz` | MyApp Chart Version 0.2.0 |
| `payment-service-1.0.0.tgz` | 결제 서비스 Chart Version 1.0.0 |
| `.prov` | Chart 출처와 무결성 검증에 사용하는 선택적 파일 |

여기서 가장 중요한 파일은 `index.yaml`이다.

Helm은 이 파일을 이용하여 Repository에 어떤 Chart가 있는지 확인할 수 있다.

또한 `index.yaml`에는 Chart 패키지를 다운로드할 URL도 포함된다.

따라서 Repository를 구성할 때는 Chart 패키지를 저장하는 것뿐 아니라 `index.yaml`을 올바르게 생성하는 것이 중요하다.

참고로 Chart 패키지와 `index.yaml`이 반드시 동일한 웹 서버에 존재해야 하는 것은 아니다.

`index.yaml`에 실제 Chart를 다운로드할 수 있는 올바른 URL이 있다면 다른 서버에 저장된 Chart도 참조할 수 있다.

---

### Helm Chart Repository의 핵심: index.yaml

`index.yaml`은 Helm Chart Repository에서 제공하는 Chart의 목록과 메타데이터를 저장하는 파일이다.

일반적인 Repository에서는 이 파일을 기준으로 Chart를 검색하고 다운로드할 수 있다.

예를 들어 Repository에 다음과 같은 Chart가 있다고 가정하자.

```text
myapp-0.1.0.tgz
myapp-0.2.0.tgz
payment-service-1.0.0.tgz
```

이 경우 `index.yaml`에는 다음과 같은 정보가 포함될 수 있다.

```yaml
apiVersion: v1

entries:
  myapp:
    - apiVersion: v2
      name: myapp
      version: 0.2.0
      description: My application Helm chart
      created: "2026-12-10T10:00:00Z"
      digest: "<SHA256_DIGEST>"
      urls:
        - https://charts.example.com/myrepo/myapp-0.2.0.tgz

    - apiVersion: v2
      name: myapp
      version: 0.1.0
      description: My application Helm chart
      created: "2026-12-09T10:00:00Z"
      digest: "<SHA256_DIGEST>"
      urls:
        - https://charts.example.com/myrepo/myapp-0.1.0.tgz

  payment-service:
    - apiVersion: v2
      name: payment-service
      version: 1.0.0
      description: Payment service Helm chart
      created: "2026-12-10T10:00:00Z"
      digest: "<SHA256_DIGEST>"
      urls:
        - https://charts.example.com/myrepo/payment-service-1.0.0.tgz

generated: "2026-12-10T10:00:00Z"
```

위 YAML은 구조를 설명하기 위한 예시이며, 실제 `digest`에는 SHA-256 해시값이 기록된다.

이 파일의 핵심적인 구성 요소는 다음과 같다.

| 필드 | 의미 |
|---|---|
| `apiVersion` | Repository Index 형식 버전 |
| `entries` | Chart별 메타데이터 목록 |
| `entries.myapp` | MyApp Chart의 버전별 정보 |
| `name` | Chart 이름 |
| `version` | Chart Version |
| `description` | Chart 설명 |
| `created` | Index에 기록된 Chart 엔트리 생성 시각 |
| `digest` | Chart 패키지의 해시값 |
| `urls` | Chart 패키지 다운로드 URL |
| `generated` | Index 파일 생성 시각 |

이러한 구조를 통해 하나의 Repository에서 여러 Chart와 여러 버전을 관리할 수 있다.

---

### index.yaml의 apiVersion과 Chart.yaml의 apiVersion

여기서 주의할 부분이 있다.

`index.yaml`과 `Chart.yaml`은 모두 `apiVersion`이라는 필드를 사용한다.

하지만 두 필드는 서로 다른 형식을 나타낸다.

예를 들어 `Chart.yaml`은 다음과 같을 수 있다.

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

반면 `index.yaml`의 최상위 필드는 다음과 같다.

```yaml
apiVersion: v1
entries:
  myapp:
    - apiVersion: v2
      name: myapp
      version: 0.1.0
```

여기서 각각의 `apiVersion`은 서로 다른 의미를 가진다.

| 위치 | 값 | 의미 |
|---|---|---|
| `Chart.yaml` | `v2` | Helm Chart API 버전 |
| `index.yaml` 최상위 | `v1` | Repository Index 형식 버전 |
| `index.yaml`의 Chart 엔트리 | `v2` | 해당 Chart의 API 버전 |

즉 Repository Index의 `apiVersion`과 Chart의 `apiVersion`은 동일한 개념이 아니다.

이 차이를 이해하면 `index.yaml`에서 `v1`과 `v2`가 동시에 등장하는 이유를 알 수 있다.

---

### entries는 어떤 역할을 할까?

`entries`는 Repository에 등록된 Chart 정보를 저장하는 Mapping이다.

Chart 이름을 Key로 사용하고, 해당 Chart의 버전별 메타데이터를 배열로 저장한다.

예를 들어 다음과 같다.

```yaml
entries:
  myapp:
    - name: myapp
      version: 0.2.0

    - name: myapp
      version: 0.1.0
```

여기서 `myapp`이라는 Chart는 두 개의 버전을 가지고 있다.

```text
myapp
├── 0.2.0
└── 0.1.0
```

Helm은 이러한 정보를 이용하여 원하는 Chart Version을 검색할 수 있다.

예를 들어 다음 명령어를 사용할 수 있다.

```bash
helm search repo myapp --versions
```

`--versions` 옵션을 사용하면 해당 Chart의 여러 버전을 확인할 수 있다.

실제 출력은 로컬에 등록된 Repository의 Index에 따라 달라진다.

또한 Chart를 설치할 때 다음과 같이 특정 버전을 지정할 수 있다.

```bash
helm install my-release myrepo/myapp \
  --version 0.1.0
```

이 경우 Helm은 Repository에서 MyApp Chart Version 0.1.0을 찾는다.

그다음 해당 버전의 다운로드 URL을 이용하여 Chart 패키지를 가져온다.

따라서 `entries`는 단순한 Chart 목록을 넘어 **Chart Version을 식별하고 해당 패키지를 찾기 위한 핵심 데이터 구조**라고 볼 수 있다.

---

### Chart.yaml과 index.yaml의 관계

Helm Chart 내부에는 `Chart.yaml`이 존재한다.

예를 들어 다음과 같은 Chart가 있다고 가정하자.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
```

`Chart.yaml`에는 다음과 같은 메타데이터가 들어 있다.

```yaml
apiVersion: v2

name: myapp

version: 0.1.0

appVersion: "1.0.0"

description: My application Helm chart

type: application

home: https://example.com

sources:
  - https://github.com/example/myapp
```

이 Chart를 패키징하여 Repository에 등록하면 `index.yaml`에는 Chart의 메타데이터를 반영한 엔트리가 생성된다.

```yaml
entries:
  myapp:
    - apiVersion: v2
      name: myapp
      version: 0.1.0
      appVersion: "1.0.0"
      description: My application Helm chart
      type: application
      home: https://example.com
      sources:
        - https://github.com/example/myapp

      created: "2026-12-10T10:00:00Z"
      digest: "<SHA256_DIGEST>"

      urls:
        - https://charts.example.com/myapp-0.1.0.tgz
```

여기서 `Chart.yaml`에 정의한 메타데이터가 포함되어 있다는 것을 확인할 수 있다.

하지만 `index.yaml`에는 `Chart.yaml`에 없던 정보도 추가된다.

대표적으로 다음 세 가지이다.

- `created`
- `digest`
- `urls`

이러한 정보는 Repository에서 Chart 패키지를 관리하고 다운로드하기 위해 필요하다.

```mermaid
flowchart TD
    A["Chart.yaml"] --> B["Helm Chart 패키징"]

    C["values.yaml"] --> B
    D["templates/"] --> B

    B --> E["myapp-0.1.0.tgz"]

    E --> F["helm repo index"]

    F --> G["index.yaml"]

    G --> H["Chart 메타데이터"]
    G --> I["다운로드 URL"]
    G --> J["Digest"]
```

따라서 두 파일의 역할은 명확하게 구분된다.

**`Chart.yaml`은 개별 Chart를 설명한다.**

**`index.yaml`은 Repository가 제공하는 Chart와 버전을 설명한다.**

---

### Digest란?

`index.yaml`에는 다음과 같은 필드가 존재한다.

```yaml
digest: "<SHA256_DIGEST>"
```

Digest는 Chart 패키지의 내용으로 계산한 해시값이다.

일반적으로 Helm Chart Repository의 Digest는 SHA-256을 사용한다.

예를 들어 다음 파일이 있다고 가정하자.

```text
myapp-0.1.0.tgz
```

이 파일의 SHA-256 해시값을 계산하면 파일 내용에 대응하는 Digest가 생성된다.

macOS에서는 다음 명령어를 사용할 수 있다.

```bash
shasum -a 256 myapp-0.1.0.tgz
```

Linux에서는 다음 명령어를 사용할 수 있다.

```bash
sha256sum myapp-0.1.0.tgz
```

두 명령어 모두 파일의 SHA-256 해시값을 계산한다.

출력 형식은 다음과 같다.

```text
<SHA256_DIGEST>  myapp-0.1.0.tgz
```

여기서 중요한 특징이 있다.

파일 내용이 변경되면 일반적으로 해시값도 달라진다.

따라서 Digest는 다운로드한 Chart 패키지의 내용이 예상한 내용과 일치하는지 확인할 때 사용할 수 있다.

하지만 Digest와 전자서명은 서로 다른 개념이다.

| 구분 | Digest | 전자서명 |
|---|---|---|
| 주요 목적 | 파일 내용의 무결성 확인 | 무결성 및 서명 주체 확인 |
| 대표 기술 | SHA-256 | OpenPGP 등 |
| 파일 변경 감지 | 가능 | 가능 |
| 배포자 신원 검증 | Digest만으로는 불가능 | 신뢰된 서명 키를 통해 가능 |

특히 Index와 Chart 패키지가 모두 공격자에 의해 변경될 수 있다면 Index의 Digest만으로는 배포자의 신뢰성을 보장하기 어렵다.

Chart의 출처를 검증하려면 `.prov` 파일과 서명 검증 등의 추가적인 방법을 고려해야 한다.

---

### urls는 어떤 역할을 할까?

`urls`는 Chart 패키지를 다운로드할 위치를 나타낸다.

예를 들어 다음과 같다.

```yaml
urls:
  - https://charts.example.com/myapp-0.1.0.tgz
```

Helm은 해당 URL을 이용하여 Chart 패키지를 다운로드할 수 있다.

전체 흐름을 살펴보자.

```mermaid
sequenceDiagram
    participant User as 사용자
    participant Helm as Helm CLI
    participant Repo as Chart Repository
    participant K8s as Kubernetes API Server

    User->>Helm: helm install my-release myrepo/myapp

    Helm->>Helm: 로컬 Repository Index 조회

    Helm->>Repo: Chart 패키지 다운로드 요청

    Repo-->>Helm: myapp-0.1.0.tgz

    Helm->>Helm: Chart 로딩
    Helm->>Helm: Values와 Template 렌더링

    Helm->>K8s: Kubernetes Manifest 적용

    K8s-->>Helm: 리소스 처리 결과
```

여기서 중요한 점은 Helm이 Repository의 URL을 이용하여 Chart를 가져온다는 것이다.

이때 Repository에 Kubernetes 클러스터가 존재할 필요는 없다.

Chart Repository는 패키지 파일을 제공하는 역할만 수행한다.

실제 Kubernetes 리소스 생성은 Helm이 연결된 Kubernetes API Server를 통해 이루어진다.

---

### 상대 경로와 절대 URL의 차이

`index.yaml`의 `urls`에는 상대 경로 또는 절대 URL이 포함될 수 있다.

예를 들어 다음과 같다.

**상대 경로**

```yaml
urls:
  - myapp-0.1.0.tgz
```

**절대 URL**

```yaml
urls:
  - https://charts.example.com/myapp-0.1.0.tgz
```

두 방식은 모두 Chart 파일의 위치를 지정한다.

상대 경로를 사용하면 Repository의 기본 URL을 기준으로 Chart 다운로드 경로를 해석할 수 있다.

반면 절대 URL을 사용하면 Chart 패키지를 다운로드할 위치가 명시적으로 기록된다.

이러한 차이는 Repository를 다른 서버로 이전하거나 CDN을 사용하는 경우 중요해진다.

예를 들어 다음과 같은 Repository가 있다고 가정하자.

```text
https://charts.example.com/myrepo/
```

상대 경로를 사용한다면 다음과 같은 구조이다.

```yaml
urls:
  - myapp-0.1.0.tgz
```

Helm은 Repository URL을 기준으로 Chart 패키지의 위치를 해석한다.

반면 절대 URL을 사용하면 다음처럼 지정할 수 있다.

```yaml
urls:
  - https://cdn.example.com/helm/myapp-0.1.0.tgz
```

이 경우 Index는 Chart Repository 서버에서 제공하면서 실제 패키지는 CDN에서 제공할 수도 있다.

따라서 **Repository의 Index가 존재하는 위치와 Chart 패키지가 존재하는 위치는 반드시 같을 필요가 없다.**

---

### Helm CLI의 Repository 관리 명령어

Helm은 Repository를 관리하기 위해 `helm repo` 명령어를 제공한다.

기본적으로 다음과 같은 명령어를 사용할 수 있다.

| 명령어 | 역할 |
|---|---|
| `helm repo add` | Chart Repository 등록 |
| `helm repo list` | 등록된 Repository 조회 |
| `helm repo remove` | Repository 등록 정보 삭제 |
| `helm repo update` | Repository Index 정보 갱신 |
| `helm repo index` | Chart Repository의 `index.yaml` 생성 |

여기서 명령어의 역할을 크게 두 가지로 구분할 수 있다.

첫 번째는 **Chart Repository를 사용하는 입장**에서 필요한 명령어이다.

대표적으로 `add`, `list`, `remove`, `update`가 있다.

두 번째는 **Chart Repository를 제공하는 입장**에서 필요한 명령어이다.

대표적으로 `helm repo index`가 있다.

이 구분을 이해하면 각 명령어가 어떤 목적으로 사용되는지 쉽게 파악할 수 있다.

---

### helm repo add: Repository 등록

`helm repo add`는 Helm CLI에 Chart Repository를 등록하는 명령어이다.

기본 문법은 다음과 같다.

```bash
helm repo add REPOSITORY_NAME REPOSITORY_URL
```

예를 들어 Bitnami Repository를 등록하려면 다음과 같이 작성한다.

```bash
helm repo add bitnami \
  https://charts.bitnami.com/bitnami
```

이 명령어에서 각 요소의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm repo add` | Repository 등록 |
| `bitnami` | 로컬에서 사용할 Repository 별칭 |
| URL | 실제 Chart Repository 주소 |

정상적으로 등록되었다면 다음과 유사한 결과가 출력된다.

```text
"bitnami" has been added to your repositories
```

여기서 `bitnami`는 Helm CLI에서 해당 Repository를 참조하기 위한 별칭이다.

따라서 사용자는 다음과 같은 명령어로 Chart를 설치할 수 있다.

```bash
helm install my-release bitnami/wordpress
```

이때 Helm은 `bitnami`라는 별칭에 연결된 Repository URL을 이용한다.

단, Repository의 등록 정보만 추가하는 것이 아니라 정상적인 Index를 제공하는지 확인하는 과정도 수행한다.

유효한 `index.yaml`을 제공하지 않는 서버는 일반적인 Helm Chart Repository로 등록할 수 없다.

---

### helm repo list: 등록된 Repository 조회

현재 Helm CLI에 등록된 Repository 목록을 확인하려면 다음 명령어를 사용한다.

```bash
helm repo list
```

출력 예시:

```text
NAME      URL
bitnami   https://charts.bitnami.com/bitnami
```

여러 Repository가 등록되어 있다면 다음과 같이 출력될 수 있다.

```text
NAME          URL
bitnami       https://charts.bitnami.com/bitnami
internal      https://charts.example.com/internal
monitoring    https://charts.example.com/monitoring
```

이 명령어를 통해 다음 정보를 확인할 수 있다.

- 등록된 Repository의 별칭
- Repository의 실제 URL
- 로컬 Helm CLI에서 사용할 수 있는 Repository 목록

여기서 중요한 점은 이 Repository 목록이 Kubernetes 클러스터의 리소스 목록이 아니라는 것이다.

Repository 등록 정보는 Helm CLI의 로컬 설정에 저장된다.

따라서 Kubernetes 클러스터에 연결하지 않은 상태에서도 Repository 목록을 확인할 수 있다.

---

### helm repo update: Repository Index 갱신

`helm repo update`는 등록된 Repository에서 최신 Chart 정보를 가져오는 명령어이다.

기본 문법은 다음과 같다.

```bash
helm repo update
```

이 명령어는 등록된 Repository의 Index 정보를 갱신한다.

특정 Repository만 갱신할 수도 있다.

```bash
helm repo update bitnami
```

이때 가장 중요한 것은 **무엇을 업데이트하는지 정확하게 이해하는 것**이다.

`helm repo update`는 Kubernetes에 설치된 애플리케이션을 업그레이드하지 않는다.

또한 모든 Chart 패키지를 최신 버전으로 다운로드하는 작업도 아니다.

Repository 서버에서 `index.yaml`을 가져와 로컬에 저장된 Repository 메타데이터를 갱신하는 작업이다.

```mermaid
flowchart TD
    A["helm repo update"] --> B["등록된 Repository 확인"]

    B --> C["HTTP GET /index.yaml"]

    C --> D["Chart Repository"]

    D --> E["최신 index.yaml 반환"]

    E --> F["Helm 로컬 Cache"]

    F --> G["Chart 검색 정보 갱신"]
```

예를 들어 Repository에 새로운 Chart Version이 등록되었다고 가정하자.

기존에는 다음과 같은 버전만 존재했다.

```text
myapp
└── 0.1.0
```

Repository에 새로운 버전이 추가되었다.

```text
myapp
├── 0.2.0
└── 0.1.0
```

하지만 로컬에 저장된 Repository Index가 오래된 상태라면 새로운 버전이 검색되지 않을 수 있다.

이때 다음 명령어를 실행한다.

```bash
helm repo update
```

그러면 Helm이 Repository에서 최신 Index를 가져온다.

이후 다음과 같이 검색할 수 있다.

```bash
helm search repo myapp --versions
```

이처럼 `helm repo update`는 Chart 검색을 위한 로컬 메타데이터를 갱신하는 역할을 한다.

---

### Helm Repository Index는 로컬 어디에 저장될까?

Helm은 Repository 정보를 로컬 환경에 저장한다.

이때 Repository의 등록 정보와 Index Cache는 서로 다른 위치에서 관리된다.

대표적으로 다음과 같은 구성을 사용한다.

```text
Helm Local Environment
│
├── Repository Configuration
│   └── repositories.yaml
│
└── Repository Cache
    ├── bitnami-index.yaml
    └── internal-index.yaml
```

`repositories.yaml`에는 등록된 Repository의 이름과 URL 등의 설정이 저장된다.

반면 Repository Cache에는 각 Repository에서 다운로드한 Index 정보가 저장된다.

정확한 경로는 운영체제와 Helm 설정에 따라 달라질 수 있다.

현재 Helm이 사용하는 경로를 확인하려면 다음 명령어를 실행한다.

```bash
helm env
```

출력 중 다음 환경 변수를 확인할 수 있다.

```text
HELM_REPOSITORY_CONFIG
HELM_REPOSITORY_CACHE
```

예를 들어 Linux 환경에서는 다음과 같은 경로를 사용할 수 있다.

```text
~/.config/helm/repositories.yaml
~/.cache/helm/repository/
```

하지만 이 경로를 모든 운영체제에서 동일하게 사용한다고 가정해서는 안 된다.

실제로는 `helm env`의 결과를 기준으로 확인하는 것이 정확하다.

#### Repository 설정 확인

다음 명령어를 사용하여 설정 파일의 위치를 확인할 수 있다.

```bash
helm env | grep HELM_REPOSITORY_CONFIG
```

출력 예시:

```text
HELM_REPOSITORY_CONFIG="/home/user/.config/helm/repositories.yaml"
```

#### Repository Cache 확인

```bash
helm env | grep HELM_REPOSITORY_CACHE
```

출력 예시:

```text
HELM_REPOSITORY_CACHE="/home/user/.cache/helm/repository"
```

실제 경로가 확인되면 해당 디렉터리의 파일을 조회할 수 있다.

```bash
ls -lh ~/.cache/helm/repository/
```

위 명령어의 경로는 Linux에서 기본 설정을 사용하는 경우의 예시이다.

이렇게 하면 Helm이 어떤 Index를 로컬에 저장하고 있는지 확인할 수 있다.

---

### helm repo update가 중요한 이유

Helm은 Chart 검색을 수행할 때 로컬에 저장된 Repository 메타데이터를 활용한다.

예를 들어 다음 명령어를 실행한다고 가정하자.

```bash
helm search repo bitnami
```

Helm은 로컬에 등록된 Repository의 메타데이터에서 일치하는 Chart를 검색한다.

이때 매번 Repository에 존재하는 모든 `.tgz` 패키지를 다운로드하지는 않는다.

Chart 검색에 필요한 메타데이터는 `index.yaml`에 저장되어 있기 때문이다.

따라서 `index.yaml`을 이용하면 Chart 파일 자체를 다운로드하지 않고도 이름과 버전, 설명 등의 정보를 확인할 수 있다.

이러한 구조는 패키지 저장소의 일반적인 동작 방식과 유사하다.

예를 들어 Maven Repository에서도 실제 JAR 파일과 메타데이터를 구분하여 관리한다.

Helm 역시 Chart 패키지와 Repository Index를 구분하여 관리한다.

```mermaid
flowchart LR
    A["Chart Repository"] --> B["index.yaml"]
    A --> C["Chart Packages"]

    B --> D["Helm Local Cache"]

    D --> E["helm search repo"]

    C --> F["helm pull / install"]
```

이렇게 메타데이터와 패키지 다운로드를 분리하면 불필요한 Chart 다운로드를 줄일 수 있다.

---

### index.yaml이 커지면 어떤 문제가 발생할까?

Repository에 등록된 Chart와 버전이 많아지면 `index.yaml`도 커질 수 있다.

예를 들어 다음과 같은 구조가 있다고 가정하자.

```text
Chart A
├── 1.0.0
├── 1.1.0
└── 1.2.0

Chart B
├── 1.0.0
├── 1.1.0
└── 1.2.0

Chart C
├── 1.0.0
├── 1.1.0
└── 1.2.0
```

각 Chart Version마다 메타데이터와 다운로드 URL 등이 저장되어야 한다.

따라서 Chart 수와 버전이 증가할수록 Index의 크기도 증가할 수 있다.

특히 다음과 같은 상황에서는 주의가 필요하다.

- 수많은 Chart를 하나의 Repository에서 관리하는 경우
- 과거 Chart Version을 장기간 보존하는 경우
- CI/CD 시스템이 자주 Repository Index를 갱신하는 경우
- 여러 개발자가 동일한 Repository를 사용하는 경우

Index 크기가 증가하면 다운로드 및 처리에 더 많은 자원이 필요할 수 있다.

따라서 대규모 환경에서는 Repository의 버전 보존 정책이나 저장소 구성 방식을 고려해야 한다.

예를 들어 다음과 같이 역할별 Repository를 분리할 수 있다.

```text
Helm Repositories
├── backend-charts
├── infrastructure-charts
├── monitoring-charts
└── platform-charts
```

물론 Repository를 지나치게 세분화하면 설정 관리가 복잡해질 수 있다.

따라서 Chart 수, 팀 구조, 접근 권한, 배포 정책 등을 고려하여 적절한 단위로 구성해야 한다.

---

### helm repo remove: Repository 삭제

Helm CLI에 등록한 Repository를 제거하려면 `helm repo remove`를 사용한다.

기본 문법은 다음과 같다.

```bash
helm repo remove REPOSITORY_NAME
```

예를 들어 다음과 같이 실행할 수 있다.

```bash
helm repo remove bitnami
```

이 명령어는 로컬 Helm 환경에서 해당 Repository의 등록 정보를 제거한다.

여기서 중요한 점이 있다.

**`helm repo remove`는 원격 Chart Repository 서버를 삭제하는 명령어가 아니다.**

또한 Kubernetes에 이미 설치된 Release를 삭제하는 명령어도 아니다.

단순히 로컬 Helm CLI에서 해당 Repository를 더 이상 사용하지 않도록 등록 정보를 제거하는 것이다.

예를 들어 다음 두 명령어는 완전히 다른 동작을 수행한다.

```bash
helm repo remove bitnami
```

```bash
helm uninstall my-release
```

첫 번째는 Repository 등록 정보를 제거한다.

두 번째는 Kubernetes에 설치된 Helm Release를 제거한다.

이 차이를 명확하게 구분해야 한다.

---

### helm repo index: Repository Index 생성

지금까지는 외부 Repository를 등록하고 사용하는 명령어를 살펴보았다.

이제 직접 Chart Repository를 제공하는 입장에서 필요한 명령어를 살펴보자.

Helm Chart Repository를 구성하려면 `index.yaml`이 필요하다.

그렇다면 이 파일을 직접 작성해야 할까?

Helm은 패키징된 Chart를 분석하여 `index.yaml`을 자동으로 생성하는 명령어를 제공한다.

바로 `helm repo index`이다.

기본 문법은 다음과 같다.

```bash
helm repo index DIRECTORY
```

예를 들어 다음과 같은 디렉터리가 있다고 가정하자.

```text
myrepo/
├── myapp-0.1.0.tgz
├── backend-1.0.0.tgz
└── backend-1.1.0.tgz
```

이 상태에서 다음 명령어를 실행한다.

```bash
helm repo index ./myrepo
```

Helm은 디렉터리에 존재하는 Chart 패키지를 읽는다.

그다음 Chart의 메타데이터와 Digest, 다운로드 경로 등을 이용하여 `index.yaml`을 생성한다.

결과적으로 다음과 같은 구조가 된다.

```text
myrepo/
├── index.yaml
├── myapp-0.1.0.tgz
├── backend-1.0.0.tgz
└── backend-1.1.0.tgz
```

이렇게 생성한 `index.yaml`은 Helm Chart Repository의 핵심적인 구성 파일이 된다.

---

### 직접 Helm Chart를 패키징하기

이제 앞서 작성한 `myapp` Chart를 이용하여 Repository Index를 생성해보자.

현재 작업 디렉터리가 다음과 같다고 가정한다.

```text
helm-project/
└── myapp/
    ├── Chart.yaml
    ├── values.yaml
    └── templates/
        ├── pod.yaml
        └── service.yaml
```

먼저 Chart의 메타데이터를 확인한다.

**myapp/Chart.yaml**

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

이 Chart를 패키징하면 다음과 같은 파일이 생성될 것이다.

```text
myapp-0.1.0.tgz
```

먼저 Repository로 사용할 디렉터리를 생성한다.

```bash
mkdir -p myrepo
```

현재 구조는 다음과 같다.

```text
helm-project/
├── myapp/
└── myrepo/
```

이제 Chart를 패키징한다.

```bash
helm package ./myapp \
  --destination ./myrepo
```

여기서 `--destination`은 생성한 패키지의 저장 위치를 지정한다.

명령어의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm package` | Chart 패키징 |
| `./myapp` | 패키징할 Chart 디렉터리 |
| `--destination ./myrepo` | 패키지를 저장할 디렉터리 |

정상적으로 실행되면 다음과 유사한 메시지가 출력된다.

```text
Successfully packaged chart and saved it to:
myrepo/myapp-0.1.0.tgz
```

이제 파일을 확인한다.

```bash
ls -lh ./myrepo
```

출력 예시:

```text
myapp-0.1.0.tgz
```

이 파일에는 Chart의 메타데이터와 Values, Template 등이 포함된다.

패키지 내부를 확인하려면 다음 명령어를 사용할 수 있다.

```bash
tar -tzf ./myrepo/myapp-0.1.0.tgz
```

출력 예시:

```text
myapp/Chart.yaml
myapp/values.yaml
myapp/templates/pod.yaml
myapp/templates/service.yaml
```

이처럼 Helm Chart는 여러 파일을 포함하는 압축 패키지 형태로 관리된다.

---

### helm repo index로 index.yaml 생성하기

이제 패키징한 Chart가 저장된 `myrepo` 디렉터리에서 Index를 생성해보자.

다음 명령어를 실행한다.

```bash
helm repo index ./myrepo
```

Helm은 `myrepo` 디렉터리에 있는 Chart 패키지를 확인한다.

현재는 다음 파일이 존재한다.

```text
myapp-0.1.0.tgz
```

이를 분석하여 `index.yaml`을 생성한다.

```text
myrepo/
├── index.yaml
└── myapp-0.1.0.tgz
```

생성된 Index를 확인한다.

```bash
cat ./myrepo/index.yaml
```

다음과 유사한 구조를 확인할 수 있다.

```yaml
apiVersion: v1

entries:
  myapp:
    - apiVersion: v2
      name: myapp
      version: 0.1.0

      created: "2026-12-10T10:00:00Z"

      digest: "<SHA256_DIGEST>"

      urls:
        - myapp-0.1.0.tgz

generated: "2026-12-10T10:00:00Z"
```

실제 생성되는 메타데이터와 시간, Digest는 Chart 파일과 실행 환경에 따라 달라진다.

여기서 주목할 부분은 `urls`이다.

```yaml
urls:
  - myapp-0.1.0.tgz
```

현재는 별도의 Repository URL을 지정하지 않았으므로 Chart 패키지의 상대 경로가 기록되었다.

이렇게 생성한 Index도 HTTP 서버에서 제공할 수 있다.

하지만 실제 운영 환경에서는 다운로드할 주소를 명확하게 지정하는 것이 편리할 수 있다.

이때 사용하는 옵션이 `--url`이다.

---

### helm repo index --url 옵션

`helm repo index`는 Chart 패키지의 다운로드 URL을 지정하는 `--url` 옵션을 제공한다.

기본 문법은 다음과 같다.

```bash
helm repo index DIRECTORY \
  --url REPOSITORY_URL
```

예를 들어 다음과 같은 Repository 주소를 사용한다고 가정하자.

```text
https://charts.example.com/myrepo
```

이때 다음 명령어를 실행한다.

```bash
helm repo index ./myrepo \
  --url https://charts.example.com/myrepo
```

Helm은 Chart 패키지의 다운로드 URL을 생성할 때 지정한 주소를 사용한다.

결과적으로 `index.yaml`에는 다음과 같은 정보가 포함된다.

```yaml
entries:
  myapp:
    - name: myapp
      version: 0.1.0

      digest: "<SHA256_DIGEST>"

      urls:
        - https://charts.example.com/myrepo/myapp-0.1.0.tgz
```

이제 외부 사용자는 Repository를 등록한 뒤 해당 URL을 이용하여 Chart 패키지를 다운로드할 수 있다.

여기서 중요한 점은 `--url`이 실제 웹 서버를 생성하는 옵션은 아니라는 사실이다.

이 옵션은 Index에 기록할 Chart 다운로드 URL을 구성한다.

따라서 실제로 해당 주소에서 `.tgz` 파일을 제공할 수 있는 웹 서버나 스토리지가 존재해야 한다.

**`helm repo index`는 Index를 생성한다. 웹 서버를 실행하거나 Chart를 업로드하는 작업은 별도로 수행해야 한다.**

---

### helm repo index --merge 옵션

Chart Repository를 운영하다 보면 새로운 Chart Version을 추가해야 하는 상황이 발생한다.

예를 들어 기존 Repository에는 다음 파일이 존재한다고 가정하자.

```text
myrepo/
├── index.yaml
└── myapp-0.1.0.tgz
```

이후 새로운 버전을 추가했다.

```text
myrepo/
├── index.yaml
├── myapp-0.1.0.tgz
└── myapp-0.2.0.tgz
```

이 상태에서 다음 명령어를 실행할 수 있다.

```bash
helm repo index ./myrepo \
  --url https://charts.example.com/myrepo
```

Helm은 디렉터리에 있는 Chart 패키지를 읽고 Index를 다시 생성한다.

이때 중요한 특징이 있다.

**기본적으로 `helm repo index`는 현재 디렉터리에서 발견한 Chart 패키지를 기준으로 Index를 새로 생성한다.**

따라서 기존 Index에 있었던 Chart라도 현재 디렉터리에 패키지가 존재하지 않으면 새 Index에서 빠질 수 있다.

예를 들어 기존 Index에는 다음 버전이 존재했다.

```text
myapp
├── 0.1.0
└── 0.2.0
```

그런데 새로운 Index를 생성할 때 `myapp-0.2.0.tgz`만 존재한다면 `0.1.0`에 대한 정보가 사라질 수 있다.

이러한 상황에서 기존 Index의 정보를 유지하면서 새로운 Chart 정보를 병합하기 위해 `--merge` 옵션을 사용할 수 있다.

```bash
helm repo index ./myrepo \
  --url https://charts.example.com/myrepo \
  --merge ./myrepo/index.yaml
```

이 명령어는 기존 Index와 새롭게 발견한 Chart 정보를 병합한다.

동일한 Chart와 버전이 존재한다면 현재 디렉터리에서 발견한 Chart 정보가 우선한다.

다만 `--merge`를 사용하더라도 기존 Index가 참조하는 Chart 패키지가 실제 다운로드 가능한 위치에 계속 존재해야 한다.

Index에 URL이 남아 있다는 이유만으로 패키지가 보존되는 것은 아니다.

따라서 기존 버전을 유지하려면 Index뿐 아니라 실제 Chart 패키지도 함께 관리해야 한다.

---

### 로컬 HTTP Helm Chart Repository 구축하기

지금까지는 Repository의 구조와 Index 생성 방법을 살펴보았다.

이제 직접 작성한 Chart를 HTTP로 제공하는 간단한 Repository를 구성해보자.

이번에는 별도의 Chart Repository 전용 서버를 설치하지 않고 Python의 HTTP 서버 기능을 활용한다.

이 방식은 로컬 환경에서 Chart Repository의 동작을 확인하기에 적합하다.

운영 환경에서는 HTTPS, 인증, 접근 제어, 저장소 가용성 등을 추가로 고려해야 한다.

#### 1. Chart 패키지 준비

먼저 다음과 같은 파일 구조가 있다고 가정하자.

```text
helm-project/
├── myapp/
│   ├── Chart.yaml
│   ├── values.yaml
│   └── templates/
│       ├── pod.yaml
│       └── service.yaml
│
└── myrepo/
```

Chart를 패키징한다.

```bash
helm package ./myapp \
  --destination ./myrepo
```

결과는 다음과 같다.

```text
myrepo/
└── myapp-0.1.0.tgz
```

#### 2. Index 생성

이번에는 로컬 서버의 URL을 지정한다.

```bash
helm repo index ./myrepo \
  --url http://127.0.0.1:8879
```

이 명령어는 다음과 같은 파일을 생성한다.

```text
myrepo/
├── index.yaml
└── myapp-0.1.0.tgz
```

`index.yaml`에는 다음과 같은 다운로드 URL이 포함된다.

```yaml
urls:
  - http://127.0.0.1:8879/myapp-0.1.0.tgz
```

여기서 `127.0.0.1`은 현재 로컬 머신을 의미한다.

따라서 이 주소는 다른 컴퓨터에서 접근할 수 있는 공용 Repository URL이 아니다.

#### 3. HTTP 서버 실행

이제 `myrepo` 디렉터리를 HTTP로 제공한다.

```bash
python3 -m http.server 8879 \
  --bind 127.0.0.1 \
  --directory ./myrepo
```

이 명령어의 의미는 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `python3 -m http.server` | Python HTTP 서버 실행 |
| `8879` | 서버 포트 |
| `--bind 127.0.0.1` | 로컬 인터페이스에서만 요청 수신 |
| `--directory ./myrepo` | 파일을 제공할 디렉터리 |

서버가 실행되면 다음 주소로 요청할 수 있다.

```text
http://127.0.0.1:8879
```

이 서버는 `myrepo` 디렉터리에 존재하는 파일을 제공한다.

따라서 Helm CLI가 HTTP 요청을 통해 `index.yaml`과 Chart 패키지를 다운로드할 수 있게 된다.

---

### HTTP로 index.yaml 확인하기

별도의 터미널을 열고 다음 명령어를 실행한다.

```bash
curl -fsS http://127.0.0.1:8879/index.yaml
```

이 명령어는 HTTP 서버가 제공하는 `index.yaml`을 요청한다.

정상적으로 응답한다면 앞서 생성한 Index의 내용이 출력된다.

예를 들어 다음과 같은 구조를 확인할 수 있다.

```yaml
apiVersion: v1

entries:
  myapp:
    - apiVersion: v2
      name: myapp
      version: 0.1.0

      digest: "<SHA256_DIGEST>"

      urls:
        - http://127.0.0.1:8879/myapp-0.1.0.tgz
```

이번에는 Chart 패키지의 응답 Header를 확인해보자.

```bash
curl -I http://127.0.0.1:8879/myapp-0.1.0.tgz
```

정상적으로 파일이 제공되고 있다면 다음과 같은 응답이 나타날 수 있다.

```text
HTTP/1.0 200 OK
Content-Type: application/x-tar
Content-Length: ...
```

실제 Content-Type과 Header는 HTTP 서버 구현에 따라 달라질 수 있다.

중요한 것은 해당 URL에서 Chart 패키지를 정상적으로 다운로드할 수 있다는 사실이다.

이제 Helm CLI에 Repository를 등록할 수 있다.

---

### 직접 만든 Repository 등록하기

현재 HTTP 서버가 실행 중이라면 다음 명령어를 사용한다.

```bash
helm repo add local-myrepo \
  http://127.0.0.1:8879
```

이 명령어는 로컬 HTTP 서버를 Helm Chart Repository로 등록한다.

정상적으로 등록되었다면 다음과 유사한 메시지가 나타난다.

```text
"local-myrepo" has been added to your repositories
```

이제 Repository 목록을 확인한다.

```bash
helm repo list
```

출력 예시:

```text
NAME          URL
local-myrepo  http://127.0.0.1:8879
```

Helm은 이제 `local-myrepo`라는 별칭을 사용하여 Chart를 참조할 수 있다.

Repository의 최신 Index를 확인하려면 다음 명령어를 실행한다.

```bash
helm repo update local-myrepo
```

이 명령어는 HTTP 서버에서 Index 정보를 다시 가져와 로컬 Cache를 갱신한다.

---

### 등록한 Repository에서 Chart 검색하기

이제 직접 만든 Repository에 등록된 Chart를 검색해보자.

```bash
helm search repo local-myrepo
```

출력 예시:

```text
NAME                CHART VERSION   APP VERSION   DESCRIPTION
local-myrepo/myapp  0.1.0
```

이번 Chart에서는 `appVersion`과 `description`을 별도로 정의하지 않았으므로 해당 정보가 비어 있을 수 있다.

특정 Chart를 검색하려면 다음과 같이 작성한다.

```bash
helm search repo local-myrepo/myapp
```

여러 버전이 존재한다면 다음 옵션을 사용할 수 있다.

```bash
helm search repo local-myrepo/myapp \
  --versions
```

이처럼 Helm은 로컬 Cache에 저장된 Index 정보를 이용하여 Chart를 검색한다.

이 단계에서는 Kubernetes 클러스터에 Chart를 설치하지 않는다.

단순히 Repository에 어떤 Chart가 등록되어 있는지 확인하는 작업이다.

---

### Repository에서 Chart 다운로드하기

검색한 Chart를 로컬에 다운로드하려면 `helm pull`을 사용한다.

```bash
helm pull local-myrepo/myapp \
  --version 0.1.0
```

이 명령어는 `local-myrepo` Repository에서 MyApp Chart Version 0.1.0을 다운로드한다.

정상적으로 실행되면 현재 디렉터리에 다음 파일이 생성될 수 있다.

```text
myapp-0.1.0.tgz
```

이 과정에서 Helm은 로컬 Repository Index에 저장된 다운로드 URL을 이용한다.

```mermaid
sequenceDiagram
    participant User as 사용자
    participant Helm as Helm CLI
    participant Cache as Local Index Cache
    participant Server as HTTP Repository

    User->>Helm: helm pull local-myrepo/myapp

    Helm->>Cache: myapp Chart 정보 조회

    Cache-->>Helm: Version 및 다운로드 URL

    Helm->>Server: GET /myapp-0.1.0.tgz

    Server-->>Helm: Chart 패키지

    Helm-->>User: myapp-0.1.0.tgz 저장
```

이 흐름에서 `index.yaml`은 실제 패키지를 찾기 위한 메타데이터를 제공한다.

Chart의 실제 내용은 `.tgz` 파일에 포함되어 있다.

---

### Repository의 Chart 정보 확인하기

Chart를 직접 다운로드하지 않고 메타데이터를 확인하려면 `helm show` 명령어를 사용할 수 있다.

예를 들어 다음과 같다.

```bash
helm show chart local-myrepo/myapp
```

이 명령어는 Chart의 `Chart.yaml` 정보를 확인할 수 있도록 한다.

출력 예시:

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

Chart의 기본 Values도 확인할 수 있다.

```bash
helm show values local-myrepo/myapp
```

앞서 작성했던 Chart라면 다음과 같은 설정을 확인할 수 있다.

```yaml
app:
  name: myapp

pod:
  image: nginx:stable
  containerPort: 80

service:
  name: myservice
  type: LoadBalancer
  port: 80
  targetPort: 80
  protocol: TCP
```

이렇게 하면 Repository에서 제공하는 Chart가 어떤 기본 설정을 사용하는지 확인할 수 있다.

다만 `helm show chart`나 `helm show values`는 Chart 패키지 내용을 조회해야 하므로 단순한 Index 기반 검색과 달리 패키지 접근이 필요할 수 있다.

이 차이를 이해하면 `helm search repo`와 `helm show`의 역할을 구분할 수 있다.

---

### Repository에서 Chart 설치하기

이제 로컬 Repository에서 Chart를 직접 설치해보자.

먼저 설치할 Kubernetes Namespace를 지정한다.

```bash
helm install myrepo-app local-myrepo/myapp \
  --namespace helm-repo-lab \
  --create-namespace \
  --version 0.1.0
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `myrepo-app` | Release 이름 |
| `local-myrepo/myapp` | 설치할 Chart |
| `--namespace` | Kubernetes Namespace |
| `--create-namespace` | Namespace가 없으면 생성 |
| `--version 0.1.0` | 설치할 Chart Version |

이 명령어를 실행하면 Helm은 다음 작업을 수행한다.

1. 로컬 Index에서 `myapp`의 Version 0.1.0을 찾는다.
2. Index에 기록된 URL로 Chart를 다운로드한다.
3. Chart에 포함된 `values.yaml`과 Template을 읽는다.
4. Kubernetes Manifest를 생성한다.
5. Kubernetes API Server에 Manifest를 적용한다.
6. `myrepo-app`이라는 Release를 생성한다.

정상적으로 설치되면 다음과 같은 Release 정보를 확인할 수 있다.

```bash
helm list -n helm-repo-lab
```

출력 예시:

```text
NAME        NAMESPACE      REVISION   STATUS     CHART
myrepo-app  helm-repo-lab  1          deployed   myapp-0.1.0
```

Kubernetes 리소스도 확인할 수 있다.

```bash
kubectl get pods,services \
  -n helm-repo-lab
```

Chart가 올바르게 작성되어 있고 이미지 다운로드에 문제가 없다면 Nginx Pod와 Service가 생성될 수 있다.

이렇게 하면 직접 작성한 Chart를 패키징하여 Repository에 등록하고, Repository를 통해 다운로드 및 설치하는 전체 흐름을 확인할 수 있다.

---

### 여러 Chart Version을 Repository에 추가하기

이제 MyApp Chart의 새로운 버전을 추가한다고 가정하자.

기존 `Chart.yaml`은 다음과 같다.

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

새로운 버전을 만들기 위해 다음과 같이 수정한다.

```yaml
apiVersion: v2
name: myapp
version: 0.2.0
```

이제 다시 Chart를 패키징한다.

```bash
helm package ./myapp \
  --destination ./myrepo
```

결과적으로 다음 두 파일이 존재한다.

```text
myrepo/
├── index.yaml
├── myapp-0.1.0.tgz
└── myapp-0.2.0.tgz
```

이제 Index를 갱신한다.

```bash
helm repo index ./myrepo \
  --url http://127.0.0.1:8879
```

이 명령어는 현재 디렉터리에 있는 두 Chart 패키지를 기준으로 Index를 생성한다.

따라서 다음과 같은 정보가 포함될 수 있다.

```yaml
apiVersion: v1

entries:
  myapp:
    - name: myapp
      version: 0.2.0
      urls:
        - http://127.0.0.1:8879/myapp-0.2.0.tgz
      digest: "<SHA256_DIGEST>"

    - name: myapp
      version: 0.1.0
      urls:
        - http://127.0.0.1:8879/myapp-0.1.0.tgz
      digest: "<SHA256_DIGEST>"
```

실제 생성된 Index에는 Chart 메타데이터와 생성 시각 등의 정보가 추가된다.

이제 Helm CLI에서 Repository Index를 갱신한다.

```bash
helm repo update local-myrepo
```

버전 목록을 조회한다.

```bash
helm search repo local-myrepo/myapp \
  --versions
```

출력 예시:

```text
NAME                CHART VERSION
local-myrepo/myapp  0.2.0
local-myrepo/myapp  0.1.0
```

이처럼 동일한 Chart의 여러 버전을 Repository에서 관리할 수 있다.

---

### Chart Version과 Release Revision의 차이

여기서 자주 혼동하는 개념이 있다.

Chart Repository에서 관리하는 Chart Version과 Helm Release Revision은 서로 다르다.

Chart Version은 `Chart.yaml`에 정의한다.

```yaml
version: 0.2.0
```

반면 Release Revision은 Helm이 설치와 업그레이드 이력을 관리하기 위해 생성한다.

예를 들어 다음과 같은 상황을 생각해보자.

| 작업 | Chart Version | Release Revision |
|---|---|---:|
| 최초 설치 | 0.1.0 | 1 |
| Values 변경 | 0.1.0 | 2 |
| Chart 업그레이드 | 0.2.0 | 3 |
| 이전 배포로 Rollback | 0.1.0 | 4 |

Chart Version은 Chart 패키지의 버전이다.

Release Revision은 실제 배포 작업의 이력 번호이다.

따라서 Chart Repository의 `index.yaml`에서 관리하는 `version`과 `helm history`에서 확인하는 `REVISION`은 별개의 개념이다.

이 차이는 배포 이력을 추적하고 특정 Chart Version으로 복구할 때 중요하다.

---

### Helm Repository를 구축할 때 고려해야 할 12가지 사항

직접 Chart Repository를 운영할 때는 단순히 `index.yaml`과 `.tgz` 파일을 제공하는 것만으로 충분하지 않다.

실제 운영 환경에서는 저장소의 가용성과 보안, 버전 관리, 배포 재현성 등을 함께 고려해야 한다.

| 번호 | 고려사항 | 설명 |
|---|---|---|
| 1 | HTTPS 사용 | Chart 다운로드 과정의 통신 보호 |
| 2 | Chart Version 관리 | 동일한 Chart의 변경 이력을 명확하게 구분 |
| 3 | 기존 버전 보존 | 과거 배포에 사용한 Chart를 다시 다운로드할 수 있도록 관리 |
| 4 | Index 갱신 정책 | Chart 추가 시 `index.yaml`을 함께 갱신 |
| 5 | Digest 확인 | 패키지 무결성 확인 |
| 6 | 서명 검증 | 신뢰할 수 있는 Chart 배포자 확인 |
| 7 | Repository 접근 제어 | 내부 Chart에 대한 무단 접근 방지 |
| 8 | 저장소 가용성 | CI/CD 환경에서 안정적으로 Chart 다운로드 |
| 9 | Cache 정책 | 대규모 Index 다운로드 및 갱신 비용 고려 |
| 10 | Chart 패키지 불변성 | 동일 버전의 패키지를 임의로 변경하지 않도록 관리 |
| 11 | 자동 패키징 | CI/CD에서 Chart 검사 및 패키징 수행 |
| 12 | Repository 구조 표준화 | 여러 개발팀이 공통 규칙으로 Chart 배포 |

이 중 특히 중요한 것은 **Chart 패키지의 불변성**이다.

예를 들어 `myapp-0.1.0.tgz`라는 패키지를 Repository에 배포했다고 가정하자.

이후 같은 버전 이름으로 내용을 수정한 패키지를 다시 업로드한다면 문제가 발생할 수 있다.

사용자는 동일한 Chart Version을 지정했지만 다운로드한 시점에 따라 서로 다른 파일을 받을 수 있기 때문이다.

따라서 운영 환경에서는 이미 배포한 Chart Version을 변경하지 않고 새로운 버전을 생성하는 방식을 사용하는 것이 좋다.

```text
myapp-0.1.0.tgz
myapp-0.1.1.tgz
myapp-0.2.0.tgz
```

이러한 버전 관리 정책은 Kubernetes 애플리케이션 배포의 재현성을 높이는 데 도움이 된다.

---

### HTTP Chart Repository와 OCI Registry의 차이

Helm Chart를 배포하는 방법에는 전통적인 HTTP 기반 Chart Repository 외에도 OCI Registry가 있다.

OCI Registry는 컨테이너 이미지 등의 아티팩트를 저장하기 위해 사용하는 Registry 형식을 활용한다.

Helm은 OCI Registry에도 Chart를 저장하고 다운로드할 수 있다.

두 방식의 차이를 살펴보자.

| 구분 | HTTP Chart Repository | OCI Registry |
|---|---|---|
| 저장 방식 | HTTP로 Chart 파일 제공 | OCI 아티팩트로 Chart 저장 |
| 주요 메타데이터 | `index.yaml` | OCI Manifest 및 Registry 메타데이터 |
| Chart 파일 | `.tgz` | OCI 아티팩트로 저장 |
| 등록 방식 | `helm repo add` | Registry 주소 직접 사용 |
| 검색 방식 | `helm search repo` | Registry 및 별도 검색 기능 활용 |
| 다운로드 | `helm pull repo/chart` | `helm pull oci://...` |
| 업로드 | 서버별 업로드 방식 | `helm push` |
| 대표 활용 | 정적 웹 서버, ChartMuseum | ECR, ACR, GHCR 등의 Registry |

예를 들어 HTTP Chart Repository에서는 다음과 같이 설치할 수 있다.

```bash
helm install my-release local-myrepo/myapp
```

반면 OCI Registry에서는 다음과 같은 형태로 설치한다.

```bash
helm install my-release \
  oci://registry.example.com/helm/myapp \
  --version 0.1.0
```

위 Registry 주소는 구조를 설명하기 위한 예시이다.

실제로 설치하려면 해당 위치에 Chart가 존재해야 한다.

여기서 중요한 차이는 OCI Registry에서는 전통적인 HTTP Chart Repository의 `index.yaml`을 사용하지 않는다는 점이다.

OCI Registry는 자체적인 아티팩트 저장 및 메타데이터 관리 구조를 사용한다.

따라서 `helm repo index`는 전통적인 HTTP Chart Repository를 구성하기 위한 명령어이며, OCI Registry에 Chart를 업로드하기 위한 명령어는 아니다.

---

### Artifact Hub와 Helm Chart Repository의 차이

Helm Chart를 검색하다 보면 Artifact Hub를 자주 접하게 된다.

Artifact Hub는 여러 제공자가 배포하는 패키지를 검색하고 탐색할 수 있도록 지원하는 서비스이다.

여기서 구분해야 할 점이 있다.

**Artifact Hub와 개별 Helm Chart Repository는 동일한 개념이 아니다.**

Artifact Hub는 여러 Chart를 발견할 수 있도록 메타데이터를 제공하는 카탈로그 역할을 한다.

반면 실제 Chart 파일은 개별 Repository나 OCI Registry에서 제공할 수 있다.

```mermaid
flowchart TD
    A["Artifact Hub"] --> B["Chart 검색 및 탐색"]

    B --> C["Chart A"]
    B --> D["Chart B"]
    B --> E["Chart C"]

    C --> F["HTTP Chart Repository"]
    D --> G["OCI Registry"]
    E --> H["다른 제공자의 Repository"]

    F --> I["Chart Package"]
    G --> J["OCI Artifact"]
    H --> K["Chart Package"]
```

예를 들어 사용자가 다음 명령어를 실행한다고 가정하자.

```bash
helm search hub wordpress
```

이 명령어는 Chart를 탐색하는 기능이다.

반면 다음 명령어는 로컬에 등록된 Repository를 검색한다.

```bash
helm search repo wordpress
```

두 명령어는 검색 대상과 방식이 다르다.

따라서 Artifact Hub에서 Chart를 발견했다면 실제 Chart의 다운로드 위치와 설치 방식을 확인해야 한다.

---

### Chart Repository 운영 시 자주 발생하는 문제

#### 1. Repository 등록에 실패하는 경우

예를 들어 다음 명령어를 실행했다고 가정하자.

```bash
helm repo add local-myrepo \
  http://127.0.0.1:8879
```

그런데 Repository를 등록할 수 없다면 먼저 HTTP 서버가 실행 중인지 확인해야 한다.

```bash
curl -I http://127.0.0.1:8879/index.yaml
```

정상적으로 응답하지 않는다면 다음 사항을 확인한다.

- HTTP 서버 실행 여부
- 포트 번호
- `index.yaml` 파일 존재 여부
- 파일 접근 권한
- 방화벽 및 네트워크 설정

#### 2. Chart가 검색되지 않는 경우

Repository를 등록했지만 새로운 Chart Version이 검색되지 않을 수 있다.

이 경우 먼저 Index를 갱신한다.

```bash
helm repo update local-myrepo
```

이후 다시 검색한다.

```bash
helm search repo local-myrepo/myapp \
  --versions
```

그래도 검색되지 않는다면 서버에서 제공하는 `index.yaml`에 해당 Chart가 등록되어 있는지 확인해야 한다.

#### 3. Chart 다운로드가 실패하는 경우

Index에는 Chart가 등록되어 있지만 실제 `.tgz` 파일을 다운로드할 수 없는 상황이다.

이 경우 `urls`에 기록된 주소를 확인한다.

```bash
curl -fsS http://127.0.0.1:8879/index.yaml
```

해당 Chart의 다운로드 URL을 확인한 다음 직접 요청해볼 수 있다.

```bash
curl -I http://127.0.0.1:8879/myapp-0.1.0.tgz
```

파일이 존재하지 않거나 URL이 잘못되었다면 다운로드에 실패한다.

#### 4. 새로운 버전을 추가했지만 이전 버전이 사라진 경우

`helm repo index`를 실행하면서 기존 Index에 있었던 Chart 패키지가 현재 디렉터리에 존재하지 않았을 수 있다.

이 경우 새롭게 생성된 Index에서 기존 버전이 빠질 수 있다.

따라서 모든 버전의 패키지를 유지한 상태에서 Index를 재생성하거나, 필요한 경우 `--merge` 옵션을 사용할 수 있다.

#### 5. Digest가 일치하지 않는 경우

Chart 패키지가 변경되었거나 Index에 기록된 Digest와 실제 파일이 일치하지 않을 수 있다.

이 경우 파일의 SHA-256 해시값을 계산하여 비교한다.

```bash
shasum -a 256 ./myrepo/myapp-0.1.0.tgz
```

Digest가 일치하지 않는다면 Chart 파일과 Index의 생성 및 배포 과정을 확인해야 한다.

운영 환경에서는 같은 Chart Version의 패키지를 임의로 덮어쓰지 않는 정책을 사용하는 것이 중요하다.

---

### Helm Chart Repository 전체 동작 구조

지금까지 살펴본 내용을 하나의 흐름으로 정리해보자.

```mermaid
flowchart TD
    A["Helm Chart 개발"] --> B["Chart.yaml"]
    A --> C["values.yaml"]
    A --> D["templates/"]

    B --> E["helm package"]
    C --> E
    D --> E

    E --> F["myapp-0.1.0.tgz"]

    F --> G["Chart Repository 디렉터리"]

    G --> H["helm repo index"]

    H --> I["index.yaml"]

    I --> J["HTTP / HTTPS 서버"]
    F --> J

    J --> K["helm repo add"]

    K --> L["로컬 Repository 설정"]

    J --> M["helm repo update"]
    M --> N["로컬 Index Cache"]

    N --> O["helm search repo"]

    O --> P["helm pull / install"]

    P --> Q["Chart 패키지 다운로드"]

    Q --> R["Template Rendering"]

    R --> S["Kubernetes API Server"]
```

이 구조는 크게 네 단계로 나눌 수 있다.

#### 첫 번째: Chart 개발

개발자는 `Chart.yaml`, `values.yaml`, `templates/` 등을 작성하여 Helm Chart를 만든다.

#### 두 번째: Chart 패키징

`helm package`를 이용하여 Chart를 `.tgz` 파일로 생성한다.

#### 세 번째: Repository 구성

패키징한 Chart를 저장하고 `helm repo index`를 이용하여 `index.yaml`을 생성한다.

이후 HTTP 또는 HTTPS 서버를 통해 파일을 제공한다.

#### 네 번째: Chart 다운로드 및 설치

사용자는 Repository를 등록하고 필요한 Chart를 검색하거나 다운로드하여 Kubernetes에 설치한다.

이러한 과정을 통해 Helm Chart를 중앙에서 관리하고 여러 환경에 배포할 수 있다.

---

### 전체 실행 명령어 정리

이번에 살펴본 Repository 구성 과정을 명령어 중심으로 정리해보자.

#### 1. 기존 Helm Chart 검사

```bash
helm lint ./myapp
```

#### 2. Repository 디렉터리 생성

```bash
mkdir -p myrepo
```

#### 3. Chart 패키징

```bash
helm package ./myapp \
  --destination ./myrepo
```

#### 4. Chart 패키지 확인

```bash
ls -lh ./myrepo
```

#### 5. Repository Index 생성

```bash
helm repo index ./myrepo \
  --url http://127.0.0.1:8879
```

#### 6. index.yaml 확인

```bash
cat ./myrepo/index.yaml
```

#### 7. HTTP 서버 실행

```bash
python3 -m http.server 8879 \
  --bind 127.0.0.1 \
  --directory ./myrepo
```

이 서버는 별도 터미널에서 계속 실행한다.

#### 8. Repository Index 응답 확인

```bash
curl -fsS http://127.0.0.1:8879/index.yaml
```

#### 9. Helm Repository 등록

```bash
helm repo add local-myrepo \
  http://127.0.0.1:8879
```

#### 10. Repository 목록 확인

```bash
helm repo list
```

#### 11. Repository Index 갱신

```bash
helm repo update local-myrepo
```

#### 12. Chart 검색

```bash
helm search repo local-myrepo/myapp
```

#### 13. Chart Version 목록 조회

```bash
helm search repo local-myrepo/myapp \
  --versions
```

#### 14. Chart 메타데이터 조회

```bash
helm show chart local-myrepo/myapp
```

#### 15. Chart 다운로드

```bash
helm pull local-myrepo/myapp \
  --version 0.1.0
```

#### 16. Chart 설치

```bash
helm install myrepo-app local-myrepo/myapp \
  --namespace helm-repo-lab \
  --create-namespace \
  --version 0.1.0
```

#### 17. Release 확인

```bash
helm list -n helm-repo-lab
```

#### 18. Kubernetes 리소스 확인

```bash
kubectl get pods,services \
  -n helm-repo-lab
```

#### 19. 설치한 Release 삭제

```bash
helm uninstall myrepo-app \
  -n helm-repo-lab
```

#### 20. Repository 등록 정보 삭제

```bash
helm repo remove local-myrepo
```

마지막으로 로컬 HTTP 서버를 실행한 터미널에서 `Ctrl+C`를 입력하여 서버를 종료할 수 있다.

이렇게 하면 Chart 개발부터 패키징, Index 생성, HTTP Repository 제공, Chart 다운로드 및 설치까지 전체 과정을 확인할 수 있다.

---

### 정리

Helm Chart Repository는 Kubernetes 애플리케이션을 배포하기 위한 Helm Chart를 저장하고 제공하는 저장소이다.

전통적인 Helm Chart Repository는 HTTP 또는 HTTPS 기반으로 동작한다.

Repository에는 기본적으로 다음 두 가지 핵심 파일 유형이 사용된다.

```text
myrepo/
├── index.yaml
└── myapp-0.1.0.tgz
```

`index.yaml`은 Repository에서 제공하는 Chart와 버전 정보를 저장한다.

반면 `.tgz` 파일은 실제 Helm Chart의 내용을 포함하는 패키지이다.

`index.yaml`에는 다음과 같은 정보가 포함된다.

```yaml
apiVersion: v1

entries:
  myapp:
    - name: myapp
      version: 0.1.0

      digest: "<SHA256_DIGEST>"

      urls:
        - https://charts.example.com/myapp-0.1.0.tgz
```

여기서 `entries`는 Chart 이름과 버전별 정보를 관리한다.

`digest`는 Chart 패키지의 해시값이다.

`urls`는 Chart 패키지를 다운로드할 위치를 나타낸다.

이러한 정보를 기반으로 Helm은 Repository에 등록된 Chart를 검색하고 다운로드할 수 있다.

Repository를 사용하는 입장에서는 다음 명령어들이 중요하다.

| 명령어 | 역할 |
|---|---|
| `helm repo add` | Repository 등록 |
| `helm repo list` | 등록된 Repository 조회 |
| `helm repo update` | Repository Index Cache 갱신 |
| `helm repo remove` | Repository 등록 정보 삭제 |
| `helm search repo` | 등록된 Repository에서 Chart 검색 |
| `helm pull` | Chart 패키지 다운로드 |
| `helm show chart` | Chart 메타데이터 확인 |
| `helm show values` | Chart 기본 Values 확인 |

반면 Repository를 구축하고 관리하는 입장에서는 다음 명령어가 중요하다.

```bash
helm repo index ./myrepo
```

이 명령어는 디렉터리에 저장된 Chart 패키지를 읽고 `index.yaml`을 생성한다.

Chart 패키지의 다운로드 URL을 지정하려면 `--url` 옵션을 사용할 수 있다.

```bash
helm repo index ./myrepo \
  --url https://charts.example.com/myrepo
```

기존 Index의 내용을 병합하려면 `--merge` 옵션을 사용할 수 있다.

```bash
helm repo index ./myrepo \
  --url https://charts.example.com/myrepo \
  --merge ./myrepo/index.yaml
```

이러한 기능을 이용하면 자체적인 Helm Chart Repository를 구성할 수 있다.

또한 Repository의 구조를 이해하면 Helm이 Chart를 검색하고 설치하는 과정도 명확하게 파악할 수 있다.

Helm CLI에서 `helm repo update`를 실행하면 Repository의 최신 Index를 로컬에 가져온다.

이후 `helm search repo`는 로컬 Cache에 저장된 메타데이터를 이용하여 Chart를 검색한다.

실제 Chart 패키지는 `helm pull`이나 `helm install` 등의 명령어를 수행하는 과정에서 다운로드할 수 있다.

즉 Chart 검색을 위한 메타데이터와 실제 설치할 Chart 패키지는 서로 구분하여 관리된다.

이러한 구조는 Maven Repository에서 메타데이터와 JAR 파일을 분리하는 방식과 유사하다.

또한 Helm은 기존 HTTP Chart Repository 외에 OCI Registry도 지원한다.

HTTP Chart Repository는 `index.yaml`을 중심으로 Chart를 관리한다.

반면 OCI Registry는 OCI 아티팩트 형식을 사용하므로 전통적인 `index.yaml`을 필요로 하지 않는다.

따라서 실제 운영 환경에서 Chart 저장소를 설계한다면 저장소 운영 방식, 접근 권한, 버전 관리, 배포 재현성 등을 고려하여 적절한 방식을 선택하는 것이 좋다.

**Helm Chart Repository의 핵심은 Chart 패키지를 중앙에서 제공하고, `index.yaml`을 통해 Chart의 이름·버전·다운로드 위치를 체계적으로 관리할 수 있다는 점이다.**

이러한 구조를 이해하면 자체 Chart Repository를 구축하거나 여러 Kubernetes 환경에서 공통 Helm Chart를 관리하는 작업을 더욱 안정적으로 수행할 수 있다.

#### 한 줄 요약

> Helm Chart Repository는 Helm Chart 패키지를 HTTP 또는 HTTPS로 제공하는 저장소이다. `index.yaml`은 Chart 이름, 버전, Digest, 다운로드 URL 등을 관리하며, `helm repo index`로 생성할 수 있다. 사용자는 `helm repo add`로 Repository를 등록하고, `helm repo update`로 로컬 Index를 갱신한 후 `helm search repo`, `helm pull`, `helm install` 등을 이용하여 원하는 Chart를 검색하고 다운로드하여 설치할 수 있다.

## 02. Github Pages를 이용한 Helm Repo 구축하기

### ChartMuseum 완벽 실습: 로컬 바이너리와 Kubernetes Helm Chart로 Helm Repository 구축하기

Helm은 Kubernetes 애플리케이션을 배포하고 관리하기 위한 패키지 관리자이다.

Helm에서는 Kubernetes 리소스와 설정을 Chart라는 패키지로 구성한다.

개발자가 직접 작성한 Chart는 로컬 디렉터리에서 설치할 수 있다.

```bash
helm install my-release ./myapp
```

하지만 여러 개발자와 CI/CD 시스템이 동일한 Chart를 사용해야 한다면 로컬 디렉터리만으로 관리하기 어렵다.

이러한 경우 Helm Chart Repository를 구축하여 Chart를 중앙에서 관리할 수 있다.

앞서 Helm Chart Repository의 기본 구조를 살펴보았다.

전통적인 HTTP 기반 Chart Repository는 다음 두 가지 요소를 중심으로 구성된다.

```text
Helm Chart Repository
├── index.yaml
├── myapp-0.1.0.tgz
├── myapp-0.2.0.tgz
└── payment-service-1.0.0.tgz
```

`index.yaml`에는 Chart의 이름, 버전, 다운로드 URL, Digest 등의 정보가 저장된다.

`.tgz` 파일은 실제 Helm Chart를 압축한 패키지이다.

이러한 파일을 HTTP 서버에서 제공하면 Helm CLI를 통해 Chart를 다운로드하고 설치할 수 있다.

하지만 직접 Repository를 관리한다면 새로운 Chart를 추가할 때마다 패키지를 저장하고 `index.yaml`을 갱신해야 한다.

Chart Version이 많아질수록 관리해야 할 파일도 증가한다.

이러한 작업을 보다 편리하게 수행하도록 만들어진 프로젝트가 **ChartMuseum**이다.

ChartMuseum을 사용하면 Helm Chart Repository를 HTTP 서버 형태로 구축하고 Chart의 업로드, 다운로드, 검색 및 버전 관리를 수행할 수 있다.

이번에는 다음 두 가지 방식으로 ChartMuseum을 실행한다.

| 구분 | 첫 번째 방식 | 두 번째 방식 |
|---|---|---|
| 실행 환경 | 로컬 운영체제 | Kubernetes 클러스터 |
| 설치 방법 | ChartMuseum 바이너리 | Helm Chart |
| 실행 방식 | 로컬 프로세스 | Kubernetes Pod |
| 저장소 | 로컬 파일 시스템 | PVC 기반 파일 시스템 |
| 접근 방식 | localhost:8080 | Service 및 Port Forwarding |
| Chart 업로드 | Helm 플러그인 또는 HTTP API | Helm 플러그인 또는 HTTP API |
| 주요 목적 | Repository의 동작 원리 이해 | Kubernetes 기반 Repository 운영 구조 이해 |

두 방식 모두 ChartMuseum이라는 동일한 서버를 사용한다.

차이는 ChartMuseum을 어디에서 실행하고, Chart 패키지를 어디에 저장하는지에 있다.

---

### ChartMuseum이란?

ChartMuseum은 Helm Chart Repository를 제공하기 위한 오픈소스 서버이다.

HTTP 또는 HTTPS를 통해 Helm Chart를 다운로드할 수 있도록 지원하며, Chart 패키지를 업로드하거나 삭제하는 API도 제공한다.

일반적인 Chart Repository는 `index.yaml`을 직접 생성하여 웹 서버에 배포할 수 있다.

반면 ChartMuseum은 저장소에 존재하는 Chart 패키지를 기준으로 Repository Index를 동적으로 제공한다.

즉 ChartMuseum을 이용하면 Chart를 업로드할 때마다 사용자가 직접 `helm repo index` 명령어를 실행할 필요가 없다.

ChartMuseum은 Chart 패키지의 메타데이터를 관리하고, `/index.yaml` 요청에 응답한다.

```mermaid
flowchart TD
    A["Helm CLI"] --> B["ChartMuseum"]

    B --> C["Repository API"]
    B --> D["Chart Storage"]

    C --> E["GET /index.yaml"]
    C --> F["POST /api/charts"]
    C --> G["GET /charts/*.tgz"]
    C --> H["DELETE /api/charts"]

    D --> I["Chart Packages"]
    I --> J["myapp-0.1.0.tgz"]
    I --> K["myapp-0.2.0.tgz"]
```

ChartMuseum을 사용하는 기본적인 흐름은 다음과 같다.

1. ChartMuseum 서버를 실행한다.
2. Helm CLI에 ChartMuseum Repository를 등록한다.
3. Chart 패키지를 ChartMuseum에 업로드한다.
4. Helm Repository Index를 갱신한다.
5. Chart를 검색한다.
6. 필요한 Chart를 Kubernetes에 설치한다.

여기서 중요한 것은 **ChartMuseum은 Kubernetes를 실행하는 서버가 아니라 Helm Chart를 저장하는 Repository 서버**라는 점이다.

ChartMuseum에 Chart를 업로드해도 Kubernetes 리소스가 생성되지는 않는다.

Kubernetes에 애플리케이션을 실행하려면 별도로 `helm install`을 수행해야 한다.

---

### ChartMuseum과 일반 HTTP Chart Repository의 차이

ChartMuseum은 전통적인 HTTP Chart Repository 형식을 지원한다.

따라서 Helm CLI에서는 일반적인 Chart Repository와 동일한 방식으로 사용할 수 있다.

```bash
helm repo add local http://127.0.0.1:8080
```

하지만 Repository 내부의 운영 방식에는 차이가 있다.

| 구분 | 일반 HTTP Chart Repository | ChartMuseum |
|---|---|---|
| Chart 파일 저장 | 직접 복사하거나 업로드 | HTTP API로 업로드 가능 |
| Index 생성 | `helm repo index` | 동적으로 제공 |
| Chart 업로드 API | 별도로 구현해야 함 | 기본 제공 |
| Chart 삭제 API | 별도로 구현해야 함 | 기본 제공 |
| Chart 검색 | Helm Index 사용 | Helm Index 사용 |
| 클라우드 스토리지 | 별도 구성 필요 | 여러 Storage Backend 지원 |
| Kubernetes 설치 | Helm CLI 사용 | Helm CLI 사용 |

예를 들어 일반 HTTP Repository에서는 새로운 Chart를 추가할 때 다음 작업이 필요하다.

```bash
helm package ./myapp --destination ./myrepo
```

```bash
helm repo index ./myrepo \
  --url https://charts.example.com
```

그리고 `index.yaml`과 Chart 패키지를 웹 서버에 배포해야 한다.

반면 ChartMuseum에서는 다음과 같이 Chart를 업로드할 수 있다.

```bash
helm cm-push ./myapp local
```

ChartMuseum이 업로드된 Chart를 저장하고 Index에 반영할 수 있도록 처리한다.

따라서 ChartMuseum은 단순히 Chart 파일을 제공하는 서버를 넘어 **Chart Repository 관리 기능까지 제공하는 서버**라고 이해할 수 있다.

---

### ChartMuseum이 지원하는 Storage Backend

ChartMuseum의 주요 특징 중 하나는 여러 저장소를 지원한다는 것이다.

대표적으로 다음과 같은 저장소를 사용할 수 있다.

| Storage Backend | 설명 |
|---|---|
| Local Filesystem | 서버의 파일 시스템에 Chart 저장 |
| Amazon S3 | AWS S3 Bucket에 Chart 저장 |
| Google Cloud Storage | GCS Bucket에 Chart 저장 |
| Azure Blob Storage | Azure Storage Container에 Chart 저장 |
| Oracle Object Storage | OCI Object Storage에 Chart 저장 |
| Alibaba Cloud OSS | Alibaba Cloud Object Storage에 저장 |
| OpenStack Swift | OpenStack Object Storage에 저장 |

저장소를 선택하는 방식은 ChartMuseum의 설정값에 따라 달라진다.

예를 들어 로컬 파일 시스템을 사용할 때는 다음 옵션을 지정한다.

```bash
--storage=local
```

Amazon S3를 사용한다면 다음과 같은 구성이 필요하다.

```bash
--storage=amazon
```

여기에 S3 Bucket과 Region 등의 설정을 추가한다.

이러한 Storage Backend 추상화 덕분에 ChartMuseum의 HTTP API를 변경하지 않고도 실제 저장 위치를 변경할 수 있다.

이번에는 외부 클라우드 서비스 없이 실행 흐름을 확인하기 위해 Local Filesystem을 사용한다.

---

### 실습을 위한 전체 구성

이번에는 다음과 같은 구조를 가정한다.

```text
workspace/
├── myapp/
│   ├── Chart.yaml
│   ├── values.yaml
│   └── templates/
│       ├── pod.yaml
│       └── service.yaml
│
└── chartmuseum-lab/
    ├── packages/
    ├── chartstorage/
    └── chartmuseum-values.yaml
```

`myapp`은 앞서 직접 작성한 Helm Chart이다.

Nginx Pod와 Service를 생성하는 Chart이며, 다음과 같은 메타데이터를 가지고 있다.

**myapp/Chart.yaml**

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

`chartmuseum-lab`은 ChartMuseum 실행 및 테스트를 위해 사용할 디렉터리이다.

`packages/`에는 업로드할 Chart 패키지를 준비한다.

`chartstorage/`는 바이너리 방식으로 실행한 ChartMuseum이 Chart를 저장할 디렉터리이다.

`chartmuseum-values.yaml`은 Kubernetes에 ChartMuseum을 설치할 때 사용할 설정 파일이다.

기존 `myapp` Chart가 다른 위치에 있다면 이후 명령어에서 해당 경로만 변경하면 된다.

---

### ChartMuseum 설치 방법 1: 로컬 바이너리 실행

첫 번째 방법은 ChartMuseum 바이너리를 직접 설치하는 것이다.

ChartMuseum은 Go로 작성된 서버이므로 배포 바이너리를 다운로드하여 실행할 수 있다.

이 방식은 Kubernetes를 사용하지 않고도 Helm Chart Repository를 구축할 수 있다는 장점이 있다.

실행 구조는 다음과 같다.

```mermaid
flowchart TD
    A["사용자 PC"] --> B["Helm CLI"]

    B --> C["http://127.0.0.1:8080"]

    C --> D["ChartMuseum Process"]

    D --> E["Local Filesystem"]

    E --> F["chartstorage/"]

    F --> G["myapp-0.1.0.tgz"]
    F --> H["기타 Chart 패키지"]
```

ChartMuseum이 로컬 프로세스로 실행되고, Chart 패키지는 지정한 로컬 디렉터리에 저장된다.

---

### ChartMuseum 바이너리 설치하기

ChartMuseum은 설치 스크립트를 제공한다.

공식 설치 스크립트 주소는 다음과 같다.

```text
https://raw.githubusercontent.com/helm/chartmuseum/main/scripts/get-chartmuseum
```

먼저 스크립트를 로컬에 다운로드한다.

```bash
curl -fsSL \
  https://raw.githubusercontent.com/helm/chartmuseum/main/scripts/get-chartmuseum \
  -o get-chartmuseum
```

이 명령어는 ChartMuseum 설치 스크립트를 `get-chartmuseum`이라는 파일로 저장한다.

각 옵션은 다음과 같다.

| 옵션 | 의미 |
|---|---|
| `-f` | HTTP 오류 발생 시 실패 처리 |
| `-s` | 진행 정보 출력 최소화 |
| `-S` | 실패 시 오류 표시 |
| `-L` | Redirect 응답 처리 |
| `-o` | 다운로드할 파일 이름 지정 |

스크립트를 바로 실행하기보다 내용을 확인하는 것이 좋다.

```bash
less get-chartmuseum
```

스크립트가 어떤 파일을 다운로드하고 어느 경로에 설치하는지 확인한 뒤 실행한다.

```bash
bash ./get-chartmuseum
```

설치 스크립트는 운영체제와 아키텍처에 적합한 ChartMuseum 바이너리를 다운로드하여 설치한다.

설치 과정에서 시스템 디렉터리에 파일을 복사하려면 관리자 권한이 필요할 수 있다.

설치가 완료되었다면 실행 파일의 위치를 확인한다.

```bash
command -v chartmuseum
```

출력 예시:

```text
/usr/local/bin/chartmuseum
```

실제 설치 경로는 환경에 따라 달라질 수 있다.

이제 ChartMuseum 버전을 확인한다.

```bash
chartmuseum --version
```

정상적으로 설치되었다면 ChartMuseum 버전 정보가 출력된다.

추가로 지원하는 실행 옵션을 확인한다.

```bash
chartmuseum --help
```

ChartMuseum은 Storage, Port, 로그, 인증 등의 기능을 설정할 수 있는 여러 옵션을 제공한다.

---

### 로컬 파일 시스템을 사용하는 ChartMuseum 실행

ChartMuseum을 실행하기 전에 Chart를 저장할 디렉터리를 생성한다.

현재 `workspace` 디렉터리에 있다고 가정하자.

```bash
mkdir -p chartmuseum-lab/chartstorage
```

```bash
mkdir -p chartmuseum-lab/packages
```

이제 작업 디렉터리로 이동한다.

```bash
cd chartmuseum-lab
```

현재 구조는 다음과 같다.

```text
chartmuseum-lab/
├── chartstorage/
└── packages/
```

이제 ChartMuseum을 실행한다.

```bash
chartmuseum \
  --debug \
  --port=8080 \
  --storage=local \
  --storage-local-rootdir="$(pwd)/chartstorage"
```

각 옵션을 살펴보자.

| 옵션 | 의미 |
|---|---|
| `--debug` | 상세 로그 출력 |
| `--port=8080` | HTTP 서버 포트 지정 |
| `--storage=local` | 로컬 파일 시스템 사용 |
| `--storage-local-rootdir` | Chart 패키지를 저장할 디렉터리 지정 |

이 명령어를 실행하면 ChartMuseum이 8080 포트에서 HTTP 요청을 수신한다.

Chart 패키지를 업로드하면 `chartstorage` 디렉터리에 저장한다.

여기서 `$(pwd)`는 현재 디렉터리의 절대 경로를 반환한다.

따라서 다음 설정은,

```bash
--storage-local-rootdir="$(pwd)/chartstorage"
```

다음과 같은 실제 경로로 해석된다.

```text
/home/user/workspace/chartmuseum-lab/chartstorage
```

절대 경로를 사용하면 ChartMuseum을 실행하는 현재 위치에 따른 혼동을 줄일 수 있다.

`--debug` 옵션을 사용했으므로 HTTP 요청과 서버 동작에 관한 로그를 확인할 수 있다.

이번에는 테스트 환경에서 사용하지만, 실제로 서버를 실행할 때는 외부에서 접근할 수 있는 네트워크 인터페이스와 방화벽 설정도 확인해야 한다.

인증 없이 Chart 업로드 API를 공개하는 것은 운영 환경에 적합하지 않다.

---

### ChartMuseum 실행 상태 확인하기

ChartMuseum을 실행한 터미널은 그대로 유지한다.

새로운 터미널을 열고 서버에 요청을 보내보자.

```bash
curl -i http://127.0.0.1:8080/health
```

ChartMuseum이 정상적으로 실행되고 있다면 다음과 같은 응답을 확인할 수 있다.

```text
HTTP/1.1 200 OK
```

`/health`는 ChartMuseum의 상태를 확인하기 위한 엔드포인트이다.

다음 주소에서는 서버 정보를 확인할 수 있다.

```bash
curl -fsS http://127.0.0.1:8080/info
```

ChartMuseum이 제공하는 Repository Index도 조회할 수 있다.

```bash
curl -fsS http://127.0.0.1:8080/index.yaml
```

아직 Chart를 업로드하지 않았다면 `entries`가 비어 있는 Index를 확인할 수 있다.

예를 들어 다음과 같은 형태이다.

```yaml
apiVersion: v1
entries: {}
generated: "..."
```

실제 출력에는 생성 시각 등의 정보가 포함된다.

여기서 중요한 점은 **Chart 패키지가 하나도 없어도 ChartMuseum이 유효한 Repository Index를 제공한다는 사실**이다.

따라서 Helm CLI에서 Repository를 등록할 수 있다.

---

### Helm CLI에 로컬 ChartMuseum 등록하기

이제 실행 중인 ChartMuseum을 Helm Repository로 등록한다.

```bash
helm repo add local \
  http://127.0.0.1:8080
```

여기서 `local`은 Repository 별칭이다.

`http://127.0.0.1:8080`은 ChartMuseum 서버 주소이다.

이 명령어가 실행되면 Helm은 ChartMuseum에 Repository Index를 요청한다.

개념적으로 다음과 같은 HTTP 요청이 발생한다.

```http
GET /index.yaml HTTP/1.1
Host: 127.0.0.1:8080
```

ChartMuseum은 이에 대한 응답으로 `index.yaml`을 제공한다.

```mermaid
sequenceDiagram
    participant User as 사용자
    participant Helm as Helm CLI
    participant CM as ChartMuseum

    User->>Helm: helm repo add local
    Helm->>CM: GET /index.yaml
    CM-->>Helm: Repository Index
    Helm-->>User: Repository 등록 완료
```

ChartMuseum에서 Debug 로그를 활성화했다면 `/index.yaml`에 대한 요청 기록을 확인할 수 있다.

Repository가 등록되었는지 조회한다.

```bash
helm repo list
```

출력 예시:

```text
NAME    URL
local   http://127.0.0.1:8080
```

이제 Helm CLI는 `local`이라는 이름으로 ChartMuseum을 사용할 수 있다.

---

### ChartMuseum에 업로드할 Chart 패키지 준비

이제 ChartMuseum에 저장할 Chart가 필요하다.

앞서 작성했던 `myapp` Chart를 사용한다.

현재 디렉터리가 `chartmuseum-lab`이라고 가정하면 상위 디렉터리에 `myapp`이 존재한다.

Chart의 기본 구조를 확인한다.

```bash
ls ../myapp
```

출력 예시:

```text
Chart.yaml
values.yaml
templates
```

먼저 Chart가 정상적인지 검사한다.

```bash
helm lint ../myapp
```

정상적으로 검사되면 다음과 유사한 결과가 출력된다.

```text
1 chart(s) linted, 0 chart(s) failed
```

이제 Chart를 패키징한다.

```bash
helm package ../myapp \
  --destination ./packages
```

정상적으로 실행되었다면 다음 파일이 생성된다.

```text
packages/
└── myapp-0.1.0.tgz
```

이 파일이 ChartMuseum에 업로드할 실제 Chart 패키지이다.

패키지 이름은 `Chart.yaml`의 다음 필드를 기준으로 결정된다.

```yaml
name: myapp
version: 0.1.0
```

따라서 `myapp-0.1.0.tgz`라는 파일이 생성된다.

---

### ChartMuseum에 Chart를 업로드하는 방법

ChartMuseum은 HTTP API를 통해 Chart 업로드 기능을 제공한다.

대표적인 방법은 두 가지이다.

| 방법 | 사용하는 도구 | 특징 |
|---|---|---|
| HTTP API | curl | 플러그인 없이 직접 업로드 |
| Helm Plugin | helm cm-push | Chart 디렉터리나 패키지를 편리하게 업로드 |

두 방식 모두 ChartMuseum의 업로드 API를 사용한다.

먼저 HTTP API를 살펴보고, 이후 Helm 플러그인으로 업로드해보자.

---

### HTTP API로 Helm Chart 업로드하기

ChartMuseum의 Chart 업로드 API는 다음과 같다.

```http
POST /api/charts
```

이 API는 Helm Chart 패키지를 업로드하는 기능을 제공한다.

다음 명령어를 사용할 수 있다.

```bash
curl -i \
  --data-binary "@./packages/myapp-0.1.0.tgz" \
  http://127.0.0.1:8080/api/charts
```

여기서 `--data-binary`는 파일의 내용을 바이너리 데이터로 전달하기 위한 옵션이다.

`@` 뒤에는 업로드할 파일 경로를 지정한다.

```text
@./packages/myapp-0.1.0.tgz
```

이 명령어는 Chart 패키지를 읽어 ChartMuseum 서버로 전송한다.

정상적으로 업로드되면 다음과 유사한 응답을 확인할 수 있다.

```json
{
  "saved": true
}
```

이후 ChartMuseum의 저장소를 확인해보자.

```bash
ls -lah ./chartstorage
```

ChartMuseum은 지정한 Storage Backend에 업로드된 패키지를 저장한다.

실제 저장 경로와 내부 파일 구조는 ChartMuseum의 Storage 구현 및 설정에 따라 달라질 수 있다.

업로드가 완료되면 ChartMuseum의 Index에서도 해당 Chart를 확인할 수 있다.

```bash
curl -fsS http://127.0.0.1:8080/index.yaml
```

출력 결과에는 `myapp` Chart가 추가된다.

```yaml
apiVersion: v1

entries:
  myapp:
    - name: myapp
      version: 0.1.0

      digest: "<SHA256_DIGEST>"

      urls:
        - charts/myapp-0.1.0.tgz
```

실제 Index에는 Chart 메타데이터와 생성 시각 등의 정보가 추가된다.

여기서 중요한 점은 `helm repo index` 명령어를 직접 실행하지 않았다는 것이다.

ChartMuseum이 저장된 Chart를 기준으로 Index 정보를 제공하기 때문이다.

---

### Helm Chart 업로드 플러그인: cm-push

ChartMuseum은 Helm CLI에서 Chart를 업로드하기 위한 플러그인도 제공한다.

프로젝트 이름은 `helm-push`이지만 현대적인 Helm 환경에서는 `cm-push`라는 명령어를 사용한다.

이름이 변경된 이유는 Helm 자체에서도 OCI Registry에 Chart를 업로드하는 `helm push` 명령어를 제공하기 때문이다.

따라서 두 명령어를 구분해야 한다.

```bash
helm push
```

```bash
helm cm-push
```

차이는 다음과 같다.

| 명령어 | 주요 목적 | 대상 |
|---|---|---|
| `helm push` | OCI Chart 업로드 | OCI Registry |
| `helm cm-push` | ChartMuseum에 Chart 업로드 | ChartMuseum Repository |

이 두 명령어는 이름이 비슷하지만 업로드 대상과 프로토콜이 다르다.

이번에는 ChartMuseum Repository를 사용하므로 `helm cm-push`를 이용한다.

---

### Helm cm-push 플러그인 설치하기

Helm 3 기반의 호환 환경에서는 다음 명령어로 ChartMuseum Push 플러그인을 설치할 수 있다.

```bash
helm plugin install \
  https://github.com/chartmuseum/helm-push
```

설치가 완료되면 플러그인 목록을 확인한다.

```bash
helm plugin list
```

출력 예시:

```text
NAME      VERSION   DESCRIPTION
cm-push   ...       Push chart package to ChartMuseum
```

이제 플러그인의 명령어를 확인한다.

```bash
helm cm-push --help
```

기본 문법은 다음과 같다.

```bash
helm cm-push CHART REPOSITORY
```

첫 번째 인자는 업로드할 Chart이다.

두 번째 인자는 업로드 대상 Repository이다.

Chart는 디렉터리 또는 `.tgz` 패키지 형태로 지정할 수 있다.

**버전 관련 주의사항**

Helm 4에서는 플러그인 패키징 및 검증 방식이 변경되어 설치할 플러그인의 버전과 호환성을 확인해야 한다.

플러그인 설치가 지원되지 않는 환경이라면 앞에서 설명한 `POST /api/charts` API를 직접 사용하는 방법으로 동일한 업로드 작업을 수행할 수 있다.

따라서 ChartMuseum 사용에 `cm-push`가 반드시 필요한 것은 아니다.

---

### Helm cm-push로 Chart 업로드하기

이제 플러그인으로 Chart를 업로드해보자.

앞서 HTTP API로 `myapp-0.1.0.tgz`를 업로드했다면 동일한 버전은 중복 등록될 수 있으므로 먼저 기존 패키지를 삭제하거나 새로운 Chart Version을 사용해야 한다.

이번에는 HTTP API 방식과 플러그인 방식을 각각 독립적인 테스트라고 가정한다.

Chart 디렉터리를 바로 업로드할 수 있다.

```bash
helm cm-push ../myapp local
```

이 명령어는 다음과 같이 동작한다.

1. `../myapp` 디렉터리의 Chart 정보를 읽는다.
2. Chart를 패키징한다.
3. `local` Repository의 URL을 확인한다.
4. ChartMuseum 업로드 API로 패키지를 전송한다.

정상적으로 완료되면 다음과 유사한 메시지가 나타난다.

```text
Pushing myapp-0.1.0.tgz to local...
Done.
```

이미 패키징한 파일을 업로드할 수도 있다.

```bash
helm cm-push \
  ./packages/myapp-0.1.0.tgz \
  local
```

이 방식은 CI/CD에서 생성한 Chart 패키지를 그대로 업로드할 때 유용하다.

예를 들어 여러 Chart 패키지가 존재한다면 각각 업로드할 수 있다.

```bash
helm cm-push \
  ./packages/payment-service-1.0.0.tgz \
  local
```

```bash
helm cm-push \
  ./packages/order-service-1.0.0.tgz \
  local
```

위 두 명령어는 해당 패키지가 실제로 준비되어 있는 경우에 사용할 수 있는 예시이다.

동일한 Chart Version을 반복해서 업로드하려고 하면 ChartMuseum의 덮어쓰기 설정에 따라 충돌이 발생할 수 있다.

따라서 운영 환경에서는 하나의 Chart Version을 불변 패키지로 관리하는 것이 좋다.

---

### ChartMuseum 업로드 이후 Repository Index 갱신

이제 ChartMuseum에 Chart를 업로드했다.

그렇다면 다음 명령어로 검색해보자.

```bash
helm search repo local
```

그런데 방금 업로드한 `myapp` Chart가 표시되지 않을 수 있다.

왜 이런 현상이 발생할까?

ChartMuseum에는 새로운 Chart가 저장되었지만 Helm CLI가 로컬에 보관하고 있는 Repository Index는 아직 이전 상태이기 때문이다.

Helm CLI는 등록된 Repository의 Index를 로컬 Cache에 저장하여 사용한다.

따라서 ChartMuseum 서버의 Index가 변경되더라도 로컬 Cache가 즉시 갱신되는 것은 아니다.

이를 그림으로 표현하면 다음과 같다.

```mermaid
flowchart TD
    A["helm cm-push"] --> B["ChartMuseum"]

    B --> C["Chart 저장"]
    C --> D["서버 Index 반영"]

    E["Helm Local Cache"] --> F["기존 Index 사용"]

    D --> G["helm repo update"]
    G --> E

    E --> H["helm search repo"]
```

이 문제를 해결하려면 `helm repo update`를 실행하면 된다.

```bash
helm repo update local
```

이 명령어는 ChartMuseum의 최신 Index를 가져와 로컬 Repository Cache를 갱신한다.

다시 검색한다.

```bash
helm search repo local
```

이제 `myapp` Chart를 확인할 수 있다.

출력 예시:

```text
NAME          CHART VERSION   APP VERSION   DESCRIPTION
local/myapp   0.1.0
```

`appVersion`과 `description`은 Chart에 정의된 메타데이터에 따라 표시된다.

특정 Chart만 검색할 수도 있다.

```bash
helm search repo local/myapp
```

여러 버전을 확인하려면 다음 옵션을 사용한다.

```bash
helm search repo local/myapp --versions
```

이러한 과정은 ChartMuseum에 새로운 Chart를 업로드할 때마다 반복할 수 있다.

---

### ChartMuseum에 등록된 Chart를 Kubernetes에 설치하기

이제 직접 구축한 Repository에서 Chart를 다운로드하여 Kubernetes에 설치해보자.

먼저 Kubernetes 클러스터에 연결할 수 있는지 확인한다.

```bash
kubectl get nodes
```

정상적으로 Node가 조회된다면 다음 명령어로 Chart를 설치한다.

```bash
helm install myapp-from-local local/myapp \
  --namespace chart-consumer \
  --create-namespace \
  --version 0.1.0
```

이 명령어의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `myapp-from-local` | Release 이름 |
| `local/myapp` | 설치할 Chart |
| `--namespace` | 설치 대상 Namespace |
| `--create-namespace` | Namespace가 없으면 생성 |
| `--version 0.1.0` | 설치할 Chart Version |

이 명령어를 실행하면 다음과 같은 과정이 수행된다.

```mermaid
sequenceDiagram
    participant User as 사용자
    participant Helm as Helm CLI
    participant CM as ChartMuseum
    participant K8s as Kubernetes

    User->>Helm: helm install myapp-from-local local/myapp

    Helm->>Helm: 로컬 Repository Index 조회

    Helm->>CM: Chart 패키지 다운로드

    CM-->>Helm: myapp-0.1.0.tgz

    Helm->>Helm: Chart 로딩
    Helm->>Helm: Template Rendering

    Helm->>K8s: Kubernetes Manifest 적용

    K8s-->>Helm: 리소스 처리 결과
```

설치가 완료되었다면 Release를 확인한다.

```bash
helm list -n chart-consumer
```

출력 예시:

```text
NAME               NAMESPACE        REVISION   STATUS     CHART
myapp-from-local   chart-consumer   1          deployed   myapp-0.1.0
```

Kubernetes 리소스도 확인한다.

```bash
kubectl get pods,services \
  -n chart-consumer
```

앞서 작성한 MyApp Chart가 정상적으로 실행된다면 Nginx Pod와 Service를 확인할 수 있다.

이렇게 하면 **ChartMuseum 실행 → Chart 업로드 → Repository 검색 → Chart 다운로드 → Kubernetes 설치**까지 전체 과정이 연결된다.

---

### ChartMuseum 설치 방법 2: Kubernetes에 Helm Chart로 설치

이번에는 ChartMuseum 바이너리를 직접 실행하는 대신 Kubernetes 클러스터에 ChartMuseum을 설치해보자.

ChartMuseum 자체도 Helm Chart로 제공된다.

따라서 Helm CLI를 이용하여 ChartMuseum 서버를 Kubernetes 애플리케이션처럼 배포할 수 있다.

```mermaid
flowchart TD
    A["Helm CLI"] --> B["Kubernetes Cluster"]

    B --> C["ChartMuseum Deployment"]

    C --> D["ChartMuseum Pod"]

    B --> E["ChartMuseum Service"]

    B --> F["PersistentVolumeClaim"]

    F --> G["PersistentVolume"]

    D --> F
    E --> D

    H["외부 Helm CLI"] --> E
```

이 구조에서는 ChartMuseum 서버가 Kubernetes Pod에서 실행된다.

Service를 통해 ChartMuseum의 HTTP API에 접근할 수 있다.

또한 PVC를 이용하여 Chart 패키지가 저장되는 디렉터리를 유지할 수 있다.

---

### ChartMuseum Helm Repository 등록하기

먼저 ChartMuseum Helm Chart를 제공하는 Repository를 등록한다.

```bash
helm repo add chartmuseum \
  https://chartmuseum.github.io/charts
```

Repository 정보를 갱신한다.

```bash
helm repo update chartmuseum
```

ChartMuseum Chart를 검색한다.

```bash
helm search repo chartmuseum/chartmuseum
```

여러 Chart Version을 확인하려면 다음 명령어를 사용한다.

```bash
helm search repo chartmuseum/chartmuseum \
  --versions
```

이제 ChartMuseum을 설치하기 위한 준비가 완료되었다.

하지만 기본 설정을 그대로 사용하면 이번에 필요한 기능 일부가 비활성화되어 있을 수 있다.

따라서 설치 전에 Values를 확인하고 변경해야 한다.

---

### ChartMuseum Helm Chart의 기본 Values 확인

다음 명령어를 실행한다.

```bash
helm show values chartmuseum/chartmuseum
```

이 명령어는 ChartMuseum Chart의 기본 설정값을 출력한다.

출력이 길다면 파일로 저장할 수 있다.

```bash
helm show values chartmuseum/chartmuseum \
  > chartmuseum-default-values.yaml
```

이제 파일을 열어 필요한 설정을 확인한다.

ChartMuseum Helm Chart에서는 대표적으로 다음과 같은 설정을 제공한다.

| Values | 역할 |
|---|---|
| `env.open.STORAGE` | Storage Backend |
| `env.open.DISABLE_API` | Chart 관리 API 비활성화 여부 |
| `env.open.DEBUG` | Debug 로그 활성화 |
| `service.type` | Kubernetes Service 타입 |
| `service.externalPort` | Service Port |
| `persistence.enabled` | PVC 사용 여부 |
| `persistence.accessMode` | PVC Access Mode |
| `persistence.size` | PVC 요청 용량 |
| `persistence.path` | 컨테이너 내부 저장 경로 |

특히 다음 두 가지 기본 설정을 확인해야 한다.

```yaml
env:
  open:
    STORAGE: local
    DISABLE_API: true
```

그리고 다음과 같은 설정이 있다.

```yaml
persistence:
  enabled: false
```

이 설정은 두 가지 중요한 의미를 가진다.

첫째, ChartMuseum 관리 API가 기본적으로 비활성화되어 있다.

둘째, 영구 저장소 사용이 기본적으로 비활성화되어 있다.

따라서 이번에는 Chart 업로드 API를 활성화하고, PVC를 사용하도록 설정을 변경한다.

---

### DISABLE_API 옵션이 중요한 이유

ChartMuseum에서는 Repository를 조회하기 위한 API와 Chart를 관리하기 위한 API를 구분할 수 있다.

예를 들어 다음 요청은 Repository Index 조회이다.

```http
GET /index.yaml
```

반면 다음 요청은 새로운 Chart 패키지 업로드이다.

```http
POST /api/charts
```

ChartMuseum Helm Chart에서는 기본적으로 다음 설정을 사용한다.

```yaml
DISABLE_API: true
```

이는 `/api`로 시작하는 관리 API를 비활성화하기 위한 설정이다.

따라서 기본 설정 상태에서는 Chart를 다운로드할 수 있더라도 새로운 Chart를 업로드하지 못할 수 있다.

이번에는 Chart 업로드 기능을 테스트해야 하므로 다음과 같이 변경한다.

```yaml
DISABLE_API: false
```

여기서 Boolean 값의 의미를 정확하게 구분해야 한다.

| 설정 | 의미 |
|---|---|
| `DISABLE_API: true` | 관리 API 비활성화 |
| `DISABLE_API: false` | 관리 API 활성화 |

하지만 **관리 API를 활성화하는 것과 해당 API를 안전하게 보호하는 것은 별개의 문제**이다.

인증이 설정되지 않은 상태에서 외부에 API를 노출하면 다른 사용자가 Chart를 업로드하거나 삭제할 수 있다.

따라서 이번 설정은 제한된 테스트 환경에서만 사용한다.

운영 환경에서는 인증과 HTTPS, 네트워크 접근 제어를 추가해야 한다.

---

### ChartMuseum에 Persistent Volume이 필요한 이유

ChartMuseum을 Kubernetes에서 실행하면 서버 프로세스는 Pod 내부의 컨테이너로 동작한다.

컨테이너 내부 파일 시스템에 Chart를 저장하는 구성이라면 Pod가 교체되었을 때 저장된 Chart를 잃을 수 있다.

예를 들어 다음과 같은 상황이다.

```mermaid
flowchart TD
    A["ChartMuseum Pod 생성"] --> B["Chart 패키지 업로드"]

    B --> C["컨테이너 내부 파일 저장"]

    C --> D["Pod 삭제 또는 교체"]

    D --> E["새로운 Pod 생성"]

    E --> F["기존 파일이 없는 상태로 시작 가능"]
```

이 문제를 줄이기 위해 Kubernetes의 PersistentVolumeClaim을 사용할 수 있다.

PVC를 사용하면 Pod의 생명주기와 별도로 저장소를 관리할 수 있다.

```mermaid
flowchart TD
    A["ChartMuseum Pod"] --> B["PVC"]

    B --> C["PersistentVolume"]

    C --> D["Chart Packages"]

    E["새로운 ChartMuseum Pod"] --> B
```

다만 PVC를 사용한다고 해서 어떠한 상황에서도 데이터가 보존되는 것은 아니다.

실제 데이터 보존 여부는 PV의 Reclaim Policy, StorageClass, PVC 삭제 여부, 저장소 자체의 상태 등에 영향을 받는다.

또한 Helm으로 ChartMuseum을 삭제할 때 Chart가 관리하는 PVC가 어떻게 처리되는지 확인해야 한다.

따라서 PVC는 Pod 재생성에 대비하기 위한 저장소 구성으로 이해하고, 중요한 Chart에 대해서는 별도의 백업 전략을 마련해야 한다.

---

### ChartMuseum Custom Values 작성하기

이제 ChartMuseum을 Kubernetes에 설치하기 위한 Values 파일을 작성한다.

파일 이름은 다음과 같다.

```text
chartmuseum-values.yaml
```

**chartmuseum-values.yaml**

```yaml
replicaCount: 1

env:
  open:
    STORAGE: local
    STORAGE_LOCAL_ROOTDIR: /storage
    DISABLE_API: false
    DEBUG: true

service:
  servicename: my-chartmuseum
  type: LoadBalancer
  externalPort: 8080

persistence:
  enabled: true
  accessMode: ReadWriteOnce
  size: 1Gi
  path: /storage

resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    memory: 512Mi
```

이 파일은 다음 요구사항을 만족하도록 구성했다.

| 설정 | 값 | 의미 |
|---|---|---|
| `replicaCount` | 1 | ChartMuseum Pod 한 개 실행 |
| `STORAGE` | local | 로컬 파일 시스템 사용 |
| `STORAGE_LOCAL_ROOTDIR` | /storage | Chart 저장 경로 |
| `DISABLE_API` | false | Chart 관리 API 활성화 |
| `DEBUG` | true | 상세 로그 출력 |
| `service.servicename` | my-chartmuseum | Service 이름 고정 |
| `service.type` | LoadBalancer | 외부 접근용 Service |
| `service.externalPort` | 8080 | Service Port |
| `persistence.enabled` | true | PVC 활성화 |
| `persistence.accessMode` | ReadWriteOnce | PVC 접근 모드 |
| `persistence.size` | 1Gi | 저장소 용량 |
| `persistence.path` | /storage | PVC 마운트 경로 |

여기서 중요한 것은 다음 두 경로가 일치한다는 점이다.

```yaml
STORAGE_LOCAL_ROOTDIR: /storage
```

```yaml
persistence:
  path: /storage
```

첫 번째는 ChartMuseum이 실제로 Chart 파일을 저장할 디렉터리이다.

두 번째는 Kubernetes Volume이 컨테이너 내부에 마운트되는 위치이다.

두 경로가 일치하지 않으면 ChartMuseum이 PVC가 아닌 다른 위치에 파일을 저장할 수 있다.

따라서 Local Storage를 사용할 때는 저장 경로와 Volume Mount 경로를 함께 확인해야 한다.

또한 `ReadWriteOnce`는 모든 환경에서 여러 Node에 걸친 동시 쓰기를 허용하는 방식이 아니다.

이번처럼 단일 Replica로 실행하는 구성에 적합하다.

---

### Kubernetes StorageClass 확인하기

PVC를 사용하려면 Kubernetes에서 저장소를 제공할 수 있어야 한다.

먼저 StorageClass를 조회한다.

```bash
kubectl get storageclass
```

출력 예시:

```text
NAME                 PROVISIONER
standard (default)   ...
```

Minikube에서는 환경에 따라 기본 StorageClass가 제공될 수 있다.

하지만 반드시 존재한다고 가정해서는 안 된다.

기본 StorageClass가 없거나 동적 볼륨 프로비저닝이 지원되지 않는다면 PVC가 `Pending` 상태에 머무를 수 있다.

현재 StorageClass를 확인한 뒤 ChartMuseum 설치를 진행한다.

---

### Kubernetes에 ChartMuseum 설치하기

먼저 Kubernetes Namespace를 생성한다.

```bash
kubectl create namespace chartmuseum-lab
```

이제 ChartMuseum을 설치한다.

```bash
helm install my-chartmuseum \
  chartmuseum/chartmuseum \
  --namespace chartmuseum-lab \
  -f chartmuseum-values.yaml
```

이 명령어는 ChartMuseum Helm Chart를 이용하여 Kubernetes에 ChartMuseum 서버를 배포한다.

설치가 성공적으로 처리되면 다음과 같은 Release 정보를 확인할 수 있다.

```text
NAME: my-chartmuseum
NAMESPACE: chartmuseum-lab
STATUS: deployed
REVISION: 1
```

다만 Helm Release가 `deployed` 상태라고 해서 ChartMuseum Pod가 정상 실행 중이라는 사실까지 보장되지는 않는다.

따라서 다음 명령어로 리소스 상태를 확인한다.

```bash
kubectl get pods \
  -n chartmuseum-lab
```

```bash
kubectl get deployments \
  -n chartmuseum-lab
```

```bash
kubectl get services \
  -n chartmuseum-lab
```

```bash
kubectl get pvc \
  -n chartmuseum-lab
```

ChartMuseum Pod가 `Running` 상태이고 PVC가 `Bound` 상태인지 확인한다.

PVC가 `Pending`이라면 StorageClass 또는 PV 연결 상태를 먼저 확인해야 한다.

---

### ChartMuseum PVC 확인하기

다음 명령어를 실행한다.

```bash
kubectl get pvc \
  -n chartmuseum-lab
```

정상적으로 볼륨이 연결되었다면 다음과 유사한 결과를 확인할 수 있다.

```text
NAME             STATUS   VOLUME       CAPACITY   ACCESS MODES
my-chartmuseum   Bound    pvc-xxxxx    1Gi        RWO
```

실제 PVC 이름은 Helm Chart 버전과 설정에 따라 다를 수 있다.

여기서 `Bound`는 PVC가 사용할 PV에 연결되었다는 의미이다.

다만 `Bound` 상태만으로 실제 파일 쓰기가 정상적으로 수행된다고 단정할 수는 없다.

ChartMuseum Pod 내부에서 파일을 저장할 수 있는 권한도 필요하다.

ChartMuseum 컨테이너가 사용하는 사용자와 Volume의 소유권이 일치하지 않으면 Permission Denied 오류가 발생할 수 있다.

이 경우 ChartMuseum Helm Chart의 `securityContext.fsGroup` 또는 저장소 권한 설정을 확인해야 한다.

---

### ChartMuseum Service 확인하기

이제 Service를 조회한다.

```bash
kubectl get svc \
  -n chartmuseum-lab
```

앞에서 다음과 같이 설정했다.

```yaml
service:
  servicename: my-chartmuseum
  type: LoadBalancer
  externalPort: 8080
```

따라서 `my-chartmuseum`이라는 Service가 생성된다.

출력 예시:

```text
NAME             TYPE           CLUSTER-IP      EXTERNAL-IP   PORT(S)
my-chartmuseum   LoadBalancer   10.96.100.10    <pending>     8080:xxxxx/TCP
```

Service 타입은 `LoadBalancer`이다.

하지만 Minikube에서는 외부 IP가 자동으로 할당되지 않을 수 있다.

이 경우 `minikube tunnel`을 사용하거나 Port Forwarding을 통해 접근할 수 있다.

---

### Minikube에서 ChartMuseum 외부 접근하기

Minikube 환경에서는 다음 명령어를 사용할 수 있다.

```bash
minikube tunnel
```

이 명령어는 별도의 터미널에서 실행하고 유지한다.

이후 Service를 다시 확인한다.

```bash
kubectl get svc my-chartmuseum \
  -n chartmuseum-lab
```

환경에 따라 External IP가 할당될 수 있다.

```text
NAME             TYPE           EXTERNAL-IP
my-chartmuseum   LoadBalancer   10.x.x.x
```

하지만 External IP가 표시되었다고 해서 모든 운영체제에서 해당 IP로 바로 접근할 수 있다고 보장할 수는 없다.

실제 접근 가능 여부는 Minikube Driver와 로컬 네트워크 구성에 따라 달라진다.

따라서 가장 재현하기 쉬운 방식으로 Port Forwarding도 확인해보자.

---

### Port Forwarding으로 ChartMuseum 접근하기

다음 명령어를 실행한다.

```bash
kubectl port-forward \
  -n chartmuseum-lab \
  svc/my-chartmuseum \
  8081:8080
```

이 명령어는 로컬 컴퓨터의 8081 포트를 Kubernetes Service의 8080 포트에 연결한다.

```mermaid
flowchart LR
    A["Helm CLI"] --> B["localhost:8081"]

    B --> C["kubectl port-forward"]

    C --> D["Service: my-chartmuseum"]

    D --> E["ChartMuseum Pod:8080"]

    E --> F["PVC: /storage"]
```

이제 다음 주소로 ChartMuseum에 접근할 수 있다.

```text
http://127.0.0.1:8081
```

HTTP 상태를 확인한다.

```bash
curl -i http://127.0.0.1:8081/health
```

정상적인 경우 `200 OK` 응답을 확인할 수 있다.

Repository Index도 조회한다.

```bash
curl -fsS http://127.0.0.1:8081/index.yaml
```

아직 Chart를 업로드하지 않았다면 빈 Repository Index가 표시될 수 있다.

여기서는 바이너리 방식으로 실행한 ChartMuseum과 포트가 충돌하지 않도록 8081 포트를 사용했다.

단, Port Forwarding으로 생성된 localhost 주소는 현재 컴퓨터에서 접근하기 위한 임시 경로이다.

다른 컴퓨터에서 Repository를 사용해야 한다면 별도의 접근 가능한 주소와 네트워크 구성이 필요하다.

---

### Kubernetes ChartMuseum을 Helm Repository로 등록하기

이제 Kubernetes에서 실행 중인 ChartMuseum을 새로운 Helm Repository로 등록한다.

```bash
helm repo add cluster-repo \
  http://127.0.0.1:8081
```

여기서 `cluster-repo`는 Kubernetes에 설치한 ChartMuseum을 구분하기 위한 별칭이다.

앞서 바이너리 방식에서 사용했던 `local` Repository와는 별개로 관리한다.

현재 Repository 목록을 확인한다.

```bash
helm repo list
```

출력 예시:

```text
NAME          URL
local         http://127.0.0.1:8080
cluster-repo  http://127.0.0.1:8081
chartmuseum   https://chartmuseum.github.io/charts
```

여기서 각 Repository의 역할은 다르다.

| Repository | 역할 |
|---|---|
| `local` | 로컬 바이너리로 실행한 ChartMuseum |
| `cluster-repo` | Kubernetes에 설치한 ChartMuseum |
| `chartmuseum` | ChartMuseum 서버를 설치하기 위한 공개 Chart Repository |

특히 세 번째 Repository는 ChartMuseum 서버 자체의 Helm Chart를 제공하는 곳이다.

반면 `local`과 `cluster-repo`는 직접 구축한 Chart Repository이다.

이러한 구분은 Helm Chart Repository를 직접 운영할 때 중요하다.

---

### Kubernetes ChartMuseum에 Chart 업로드하기

이제 앞서 작성했던 MyApp Chart를 Kubernetes ChartMuseum에 업로드해보자.

Helm cm-push 플러그인을 사용할 수 있다면 다음 명령어를 실행한다.

```bash
helm cm-push ../myapp cluster-repo
```

이 명령어는 MyApp Chart를 패키징한 뒤 `cluster-repo` Repository에 업로드한다.

내부적으로는 다음과 같은 요청이 발생한다.

```http
POST /api/charts
```

ChartMuseum은 업로드된 Chart를 PVC에 연결된 저장소에 기록한다.

플러그인을 사용할 수 없다면 HTTP API를 직접 호출해도 된다.

```bash
curl -i \
  --data-binary "@./packages/myapp-0.1.0.tgz" \
  http://127.0.0.1:8081/api/charts
```

이 명령어도 같은 ChartMuseum 업로드 API를 사용한다.

두 방식 중 하나를 선택하여 수행하면 된다.

---

### 업로드된 Chart 검색하기

이제 ChartMuseum에 Chart가 정상적으로 저장되었는지 확인한다.

먼저 Repository Index를 조회한다.

```bash
curl -fsS http://127.0.0.1:8081/index.yaml
```

정상적으로 업로드되었다면 `entries`에 `myapp`이 포함된다.

```yaml
entries:
  myapp:
    - name: myapp
      version: 0.1.0
```

다음으로 Helm의 Repository Cache를 갱신한다.

```bash
helm repo update cluster-repo
```

이제 Chart를 검색한다.

```bash
helm search repo cluster-repo
```

출력 예시:

```text
NAME                 CHART VERSION
cluster-repo/myapp   0.1.0
```

특정 버전을 조회할 수도 있다.

```bash
helm search repo cluster-repo/myapp \
  --versions
```

이렇게 하면 Kubernetes에 설치한 ChartMuseum이 Repository로 정상 동작하고 있음을 확인할 수 있다.

---

### Kubernetes ChartMuseum에 저장된 Chart 설치하기

이제 ChartMuseum에서 MyApp Chart를 다운로드하여 Kubernetes에 설치한다.

앞서 로컬 ChartMuseum을 통해 설치했던 Release와 구분하기 위해 새로운 Namespace를 사용한다.

```bash
helm install myapp-from-cluster \
  cluster-repo/myapp \
  --namespace chart-consumer-2 \
  --create-namespace \
  --version 0.1.0
```

이 명령어는 다음 작업을 수행한다.

1. `cluster-repo` Repository의 Index에서 MyApp Chart를 찾는다.
2. ChartMuseum에 Chart 패키지 다운로드를 요청한다.
3. 다운로드한 Chart를 로딩한다.
4. Values와 Template을 이용하여 Kubernetes Manifest를 생성한다.
5. Kubernetes API Server에 Manifest를 적용한다.
6. `myapp-from-cluster`라는 Release를 생성한다.

정상적으로 설치되었는지 확인한다.

```bash
helm list \
  -n chart-consumer-2
```

출력 예시:

```text
NAME                  NAMESPACE         REVISION   STATUS     CHART
myapp-from-cluster    chart-consumer-2  1          deployed   myapp-0.1.0
```

Kubernetes 리소스도 확인한다.

```bash
kubectl get pods,services \
  -n chart-consumer-2
```

이렇게 하면 Kubernetes에 설치한 ChartMuseum을 통해 Helm Chart를 업로드하고, 다시 Kubernetes에 애플리케이션을 설치하는 전체 과정이 완성된다.

---

### ChartMuseum을 통한 Chart 배포 전체 구조

지금까지 진행한 두 번째 방식의 전체 구조는 다음과 같다.

```mermaid
flowchart TD
    A["개발자"] --> B["Helm Chart 작성"]

    B --> C["helm package"]
    C --> D["myapp-0.1.0.tgz"]

    D --> E["helm cm-push"]

    E --> F["ChartMuseum Service"]

    F --> G["ChartMuseum Pod"]

    G --> H["PersistentVolumeClaim"]

    H --> I["PersistentVolume"]

    J["Helm CLI"] --> K["helm repo update"]

    K --> F

    J --> L["helm search repo"]
    J --> M["helm install"]

    M --> F

    F --> N["Chart 패키지 다운로드"]

    N --> O["Template Rendering"]

    O --> P["Kubernetes API Server"]

    P --> Q["MyApp Pod"]
    P --> R["MyApp Service"]
```

여기서 ChartMuseum과 MyApp의 실행 환경을 구분해야 한다.

ChartMuseum은 Helm Chart를 저장하고 제공하는 서버이다.

MyApp은 ChartMuseum에서 다운로드한 Chart를 이용하여 Kubernetes에 배포한 애플리케이션이다.

따라서 ChartMuseum과 MyApp은 서로 다른 Deployment 또는 Pod로 실행될 수 있다.

또한 ChartMuseum 서버가 중단되더라도 이미 설치되어 실행 중인 MyApp이 즉시 삭제되는 것은 아니다.

하지만 이후 Helm Chart 다운로드나 신규 배포에는 영향을 줄 수 있다.

이러한 특성 때문에 실제 운영 환경에서는 Chart Repository의 가용성도 중요한 고려사항이 된다.

---

### Helm Repository에서 Index가 갱신되는 과정

ChartMuseum을 이해할 때 중요한 부분은 서버의 Index와 Helm CLI의 로컬 Cache가 서로 다르다는 것이다.

ChartMuseum에 Chart를 업로드하면 서버의 Repository 정보가 변경된다.

하지만 Helm CLI는 기존 Index Cache를 계속 사용할 수 있다.

```mermaid
sequenceDiagram
    participant User as 사용자
    participant Helm as Helm CLI
    participant CM as ChartMuseum
    participant Storage as Chart Storage

    User->>Helm: helm cm-push myapp
    Helm->>CM: POST /api/charts

    CM->>Storage: Chart 패키지 저장
    Storage-->>CM: 저장 완료

    CM-->>Helm: 업로드 완료

    User->>Helm: helm search repo
    Helm->>Helm: 기존 Index Cache 검색

    User->>Helm: helm repo update
    Helm->>CM: GET /index.yaml

    CM-->>Helm: 최신 Index

    Helm->>Helm: 로컬 Cache 갱신

    User->>Helm: helm search repo
    Helm-->>User: 새로운 Chart 표시
```

여기서 핵심은 다음과 같다.

**ChartMuseum의 Index 갱신과 Helm CLI의 로컬 Index 갱신은 서로 다른 작업이다.**

ChartMuseum은 서버에 저장된 Chart를 기준으로 Index를 제공한다.

반면 `helm repo update`는 해당 Index를 Helm CLI의 로컬 환경으로 가져오는 명령어이다.

따라서 Chart를 업로드한 뒤 검색 결과가 갱신되지 않았다면 먼저 `helm repo update`를 확인하는 것이 좋다.

---

### ChartMuseum에서 자주 사용하는 HTTP API

ChartMuseum은 Helm CLI뿐 아니라 일반 HTTP 클라이언트에서도 사용할 수 있는 API를 제공한다.

대표적인 API는 다음과 같다.

| HTTP Method | Endpoint | 기능 |
|---|---|---|
| GET | `/` | 서버 안내 화면 |
| GET | `/health` | 서버 상태 확인 |
| GET | `/info` | 서버 정보 확인 |
| GET | `/index.yaml` | Helm Repository Index 조회 |
| GET | `/charts/{chart}.tgz` | Chart 패키지 다운로드 |
| GET | `/api/charts` | Chart 목록 조회 |
| GET | `/api/charts/{name}` | 특정 Chart의 버전 목록 조회 |
| GET | `/api/charts/{name}/{version}` | 특정 Chart Version 정보 조회 |
| POST | `/api/charts` | Chart 패키지 업로드 |
| DELETE | `/api/charts/{name}/{version}` | 특정 Chart Version 삭제 |

API를 이용하면 Helm 플러그인 없이도 Repository 관리 기능을 구현할 수 있다.

예를 들어 Chart 목록을 조회한다.

```bash
curl -fsS http://127.0.0.1:8081/api/charts
```

특정 Chart의 버전을 조회한다.

```bash
curl -fsS \
  http://127.0.0.1:8081/api/charts/myapp
```

특정 버전의 메타데이터를 조회한다.

```bash
curl -fsS \
  http://127.0.0.1:8081/api/charts/myapp/0.1.0
```

이러한 API는 자체적인 Chart 관리 도구를 개발하거나 CI/CD 파이프라인에서 Chart 업로드를 자동화할 때 활용할 수 있다.

단, `/api`로 시작하는 관리 API는 서버 설정과 인증 정책에 따라 접근이 제한될 수 있다.

---

### ChartMuseum에서 발생할 수 있는 주요 문제

#### 1. Repository 등록에 실패하는 경우

먼저 서버가 실행 중인지 확인한다.

```bash
curl -i http://127.0.0.1:8080/health
```

또는 Kubernetes에 설치한 ChartMuseum이라면 다음 명령어를 사용한다.

```bash
curl -i http://127.0.0.1:8081/health
```

서버가 정상적으로 응답하지 않는다면 프로세스 실행 상태, Service, Port Forwarding 설정을 확인한다.

특히 Port Forwarding은 명령어를 실행한 터미널이 종료되면 연결이 끊긴다.

#### 2. Chart 업로드가 실패하는 경우

ChartMuseum API가 비활성화되어 있을 수 있다.

Kubernetes 설치 설정에서 다음 값을 확인한다.

```yaml
env:
  open:
    DISABLE_API: false
```

또한 Chart 패키지가 정상적으로 생성되었는지 확인해야 한다.

```bash
helm lint ../myapp
```

```bash
helm package ../myapp \
  --destination ./packages
```

이미 동일한 이름과 버전의 Chart가 업로드되어 있다면 중복 업로드로 실패할 수 있다.

이 경우 Chart Version을 증가시키는 것이 일반적인 해결 방법이다.

#### 3. Chart를 업로드했지만 검색되지 않는 경우

Repository Index Cache가 갱신되지 않았을 수 있다.

```bash
helm repo update cluster-repo
```

다시 검색한다.

```bash
helm search repo cluster-repo/myapp
```

서버의 Index도 직접 확인할 수 있다.

```bash
curl -fsS http://127.0.0.1:8081/index.yaml
```

#### 4. PVC가 Pending 상태인 경우

다음 명령어를 실행한다.

```bash
kubectl get pvc \
  -n chartmuseum-lab
```

PVC가 `Pending` 상태라면 StorageClass와 PV 구성을 확인한다.

```bash
kubectl get storageclass
```

```bash
kubectl get pv
```

PVC의 이벤트를 확인하려면 다음 명령어를 사용할 수 있다.

```bash
kubectl describe pvc \
  -n chartmuseum-lab
```

실제 PVC 이름은 `kubectl get pvc` 결과에서 확인해야 한다.

#### 5. ChartMuseum Pod가 실행되지 않는 경우

Pod 상태를 확인한다.

```bash
kubectl get pods \
  -n chartmuseum-lab
```

ChartMuseum 로그를 확인한다.

```bash
kubectl logs deployment/my-chartmuseum \
  -n chartmuseum-lab
```

로그에서 Storage 접근 오류, 파일 시스템 권한 문제, 설정값 오류 등을 확인할 수 있다.

#### 6. LoadBalancer IP로 접근할 수 없는 경우

Minikube에서 External IP가 할당되었더라도 로컬 운영체제의 네트워크 구성에 따라 접근이 제한될 수 있다.

이 경우 다음 명령어를 사용한다.

```bash
kubectl port-forward \
  -n chartmuseum-lab \
  svc/my-chartmuseum \
  8081:8080
```

이후 localhost 주소로 접근한다.

```bash
curl -i http://127.0.0.1:8081/health
```

---

### ChartMuseum 운영 시 고려해야 할 12가지 사항

ChartMuseum을 실제 운영 환경에서 사용하려면 단순히 서버를 실행하는 것뿐 아니라 저장소의 신뢰성과 보안, 데이터 보존 정책을 함께 고려해야 한다.

| 번호 | 고려사항 | 이유 |
|---|---|---|
| 1 | HTTPS 적용 | Chart 패키지와 인증 정보의 전송 구간 보호 |
| 2 | 업로드 인증 | 허가되지 않은 사용자의 Chart 업로드 방지 |
| 3 | 삭제 권한 제한 | 운영 Chart의 실수 또는 무단 삭제 방지 |
| 4 | Chart Version 불변성 | 동일 버전의 패키지가 변경되지 않도록 관리 |
| 5 | PVC 사용 | Pod 재생성 과정에서 Chart 데이터 보존 |
| 6 | 저장소 백업 | Volume 손상이나 삭제에 대비 |
| 7 | Storage Backend 선택 | 데이터 규모와 운영 환경에 적합한 저장소 사용 |
| 8 | Chart Digest 검증 | 다운로드한 패키지의 무결성 확인 |
| 9 | Chart 서명 | 신뢰할 수 있는 배포자 확인 |
| 10 | Repository 접근 제어 | 내부 Chart의 무단 조회 방지 |
| 11 | CI/CD 자동화 | Chart 검사, 패키징, 업로드 과정 표준화 |
| 12 | 모니터링 구성 | ChartMuseum의 상태와 오류를 지속적으로 확인 |

특히 중요한 사항을 조금 더 살펴보자.

#### 1. ChartMuseum API를 외부에 그대로 공개하지 않는다

이번에는 다음 설정을 사용했다.

```yaml
DISABLE_API: false
```

이는 Chart 업로드와 삭제 등의 관리 기능을 활성화한다.

하지만 별도 인증 없이 인터넷에 노출하면 누구나 API를 호출할 수 있는 위험이 있다.

따라서 실제 운영에서는 인증된 사용자만 Chart를 업로드하도록 구성하는 것이 좋다.

예를 들어 개발자와 CI/CD 시스템에 서로 다른 권한을 부여할 수 있다.

#### 2. Chart Version을 변경 불가능한 산출물로 관리한다

예를 들어 다음 Chart가 있다고 가정하자.

```text
payment-service-1.0.0.tgz
```

이미 배포된 이 파일의 내용을 변경하면서 같은 버전으로 다시 업로드하면 배포 재현성이 떨어진다.

따라서 수정이 발생했다면 새로운 버전을 생성하는 것이 좋다.

```text
payment-service-1.0.0.tgz
payment-service-1.0.1.tgz
payment-service-1.1.0.tgz
```

이러한 방식으로 관리하면 과거에 사용했던 Chart를 동일한 버전으로 다시 배포하기 쉬워진다.

#### 3. PVC와 데이터 백업은 서로 다른 개념이다

PVC는 Pod가 교체되어도 저장소를 다시 사용할 수 있도록 지원한다.

하지만 PVC를 삭제하거나 실제 저장소에 문제가 발생하면 Chart 패키지를 잃을 수 있다.

따라서 중요한 Chart를 보관하는 Repository라면 별도의 백업 정책이 필요하다.

특히 Helm Uninstall 과정에서 PVC가 함께 삭제될 수 있으므로 데이터를 유지해야 한다면 삭제 전에 반드시 확인해야 한다.

#### 4. 여러 Replica를 실행할 때 저장소 구조를 고려한다

이번에는 ChartMuseum Replica를 하나로 설정했다.

```yaml
replicaCount: 1
```

그리고 다음 Access Mode를 사용했다.

```yaml
accessMode: ReadWriteOnce
```

이 구성은 단일 Pod가 로컬 저장소를 사용하는 테스트에 적합하다.

하지만 여러 Node에서 ChartMuseum Replica를 실행하려면 저장소의 공유 방식과 동시 접근 정책을 고려해야 한다.

클라우드 환경에서는 S3나 Azure Blob Storage 같은 Object Storage를 사용하는 방식도 고려할 수 있다.

#### 5. Repository와 애플리케이션의 생명주기를 분리한다

ChartMuseum에 Chart를 업로드한 뒤 Kubernetes에 애플리케이션을 설치했다고 가정하자.

이때 ChartMuseum Repository가 중단되더라도 이미 실행 중인 애플리케이션이 자동으로 제거되지는 않는다.

반면 새로운 Chart를 다운로드하거나 설치하는 작업은 영향을 받을 수 있다.

따라서 Repository는 애플리케이션 배포 과정의 중요한 외부 의존성으로 관리해야 한다.

---

### 실무에서 ChartMuseum을 활용하는 방법

여러 백엔드 서비스를 운영하는 환경에서는 ChartMuseum을 Chart 배포 결과물을 관리하는 중앙 저장소로 사용할 수 있다.

예를 들어 다음과 같은 서비스를 운영한다고 가정하자.

```text
Backend Platform
├── Payment Service
├── Order Service
├── User Service
└── Notification Service
```

각 서비스는 독립적인 Helm Chart를 가지고 있다.

```text
Helm Charts
├── payment-service/
├── order-service/
├── user-service/
└── notification-service/
```

CI/CD에서 Chart를 검사하고 패키징한다.

```bash
helm lint ./payment-service
```

```bash
helm package ./payment-service
```

이후 ChartMuseum에 업로드한다.

```bash
helm cm-push \
  payment-service-1.0.0.tgz \
  internal-repo
```

배포 시스템은 검증된 Chart Version을 지정하여 설치한다.

```bash
helm upgrade --install payment-service \
  internal-repo/payment-service \
  --version 1.0.0 \
  --namespace production
```

이러한 구성에서는 ChartMuseum이 애플리케이션 코드 저장소와 Kubernetes 사이에서 배포 산출물을 보관하는 역할을 한다.

```mermaid
flowchart TD
    A["Git Repository"] --> B["CI Pipeline"]

    B --> C["Helm Lint"]
    C --> D["Helm Package"]

    D --> E["ChartMuseum"]

    E --> F["Chart Version 관리"]

    F --> G["CD Pipeline"]

    G --> H["Development Cluster"]
    G --> I["Staging Cluster"]
    G --> J["Production Cluster"]
```

여기서 핵심은 동일한 Chart Version을 여러 환경에서 재사용할 수 있다는 점이다.

개발 환경에서 검증한 Chart를 운영 환경에서도 동일한 버전으로 사용할 수 있다.

다만 환경별 설정은 별도의 Values 파일을 통해 관리할 수 있다.

따라서 Chart의 구조와 환경별 설정을 분리하는 것이 좋다.

---

### ChartMuseum과 OCI Registry 중 어떤 방식을 사용할까?

Helm Chart를 중앙에서 관리하는 방법이 ChartMuseum만 있는 것은 아니다.

Helm은 OCI Registry도 지원한다.

예를 들어 GitHub Container Registry, Amazon ECR, Azure Container Registry 등과 같은 Registry를 이용하여 Helm Chart를 관리할 수 있다.

두 방식을 비교하면 다음과 같다.

| 항목 | ChartMuseum | OCI Registry |
|---|---|---|
| 주요 목적 | HTTP 기반 Helm Chart Repository | OCI 아티팩트 저장 |
| Index 방식 | `index.yaml` | OCI Manifest |
| Chart 업로드 | `helm cm-push` 또는 HTTP API | `helm push` |
| Chart 다운로드 | `helm pull repo/chart` | `helm pull oci://...` |
| Repository 등록 | `helm repo add` | Registry 주소 직접 사용 |
| Storage | 로컬 및 클라우드 저장소 | Registry Backend |
| 운영 방식 | ChartMuseum 서버 관리 | 기존 Registry 활용 가능 |

예를 들어 ChartMuseum에 업로드할 때는 다음과 같이 작성한다.

```bash
helm cm-push \
  myapp-0.1.0.tgz \
  local
```

반면 OCI Registry에서는 다음과 같이 작성한다.

```bash
helm push \
  myapp-0.1.0.tgz \
  oci://registry.example.com/helm
```

위 OCI Registry 주소는 구조를 설명하기 위한 예시이다.

현재 이미 OCI Registry를 사용하고 있는 조직이라면 동일한 Registry에서 컨테이너 이미지와 Helm Chart를 관리하는 방식도 검토할 수 있다.

반면 전통적인 HTTP Chart Repository와 ChartMuseum API를 사용해야 하는 환경이라면 ChartMuseum이 적합하다.

즉 ChartMuseum과 OCI Registry는 서로 경쟁하는 개념이라기보다 저장소 운영 방식과 요구사항에 따라 선택할 수 있는 대안이다.

---

### 전체 명령어 정리

이번에 살펴본 과정을 명령어 중심으로 정리해보자.

#### 첫 번째: 로컬 바이너리 방식

ChartMuseum 설치 스크립트를 다운로드한다.

```bash
curl -fsSL \
  https://raw.githubusercontent.com/helm/chartmuseum/main/scripts/get-chartmuseum \
  -o get-chartmuseum
```

스크립트를 확인한다.

```bash
less get-chartmuseum
```

ChartMuseum을 설치한다.

```bash
bash ./get-chartmuseum
```

버전을 확인한다.

```bash
chartmuseum --version
```

Chart를 저장할 디렉터리를 생성한다.

```bash
mkdir -p chartmuseum-lab/chartstorage
```

ChartMuseum을 실행한다.

```bash
chartmuseum \
  --debug \
  --port=8080 \
  --storage=local \
  --storage-local-rootdir="./chartstorage"
```

별도 터미널에서 Repository를 등록한다.

```bash
helm repo add local \
  http://127.0.0.1:8080
```

Chart를 패키징한다.

```bash
helm package ./myapp
```

Chart를 업로드한다.

```bash
helm cm-push ./myapp local
```

Repository Index를 갱신한다.

```bash
helm repo update local
```

Chart를 검색한다.

```bash
helm search repo local
```

Chart를 설치한다.

```bash
helm install myapp-from-local \
  local/myapp \
  --version 0.1.0 \
  --namespace chart-consumer \
  --create-namespace
```

#### 두 번째: Kubernetes Helm Chart 방식

ChartMuseum Helm Repository를 등록한다.

```bash
helm repo add chartmuseum \
  https://chartmuseum.github.io/charts
```

Repository 정보를 갱신한다.

```bash
helm repo update chartmuseum
```

ChartMuseum 기본 Values를 확인한다.

```bash
helm show values chartmuseum/chartmuseum
```

Custom Values 파일을 작성한다.

```yaml
replicaCount: 1

env:
  open:
    STORAGE: local
    STORAGE_LOCAL_ROOTDIR: /storage
    DISABLE_API: false
    DEBUG: true

service:
  servicename: my-chartmuseum
  type: LoadBalancer
  externalPort: 8080

persistence:
  enabled: true
  accessMode: ReadWriteOnce
  size: 1Gi
  path: /storage
```

ChartMuseum을 설치한다.

```bash
helm install my-chartmuseum \
  chartmuseum/chartmuseum \
  --namespace chartmuseum-lab \
  --create-namespace \
  -f chartmuseum-values.yaml
```

Pod와 Service를 확인한다.

```bash
kubectl get pods,services \
  -n chartmuseum-lab
```

PVC를 확인한다.

```bash
kubectl get pvc \
  -n chartmuseum-lab
```

Port Forwarding을 실행한다.

```bash
kubectl port-forward \
  -n chartmuseum-lab \
  svc/my-chartmuseum \
  8081:8080
```

별도 터미널에서 Repository를 등록한다.

```bash
helm repo add cluster-repo \
  http://127.0.0.1:8081
```

Chart를 업로드한다.

```bash
helm cm-push ./myapp cluster-repo
```

Repository Index를 갱신한다.

```bash
helm repo update cluster-repo
```

Chart를 검색한다.

```bash
helm search repo cluster-repo
```

Chart를 설치한다.

```bash
helm install myapp-from-cluster \
  cluster-repo/myapp \
  --version 0.1.0 \
  --namespace chart-consumer-2 \
  --create-namespace
```

Release를 확인한다.

```bash
helm list -n chart-consumer-2
```

Kubernetes 리소스를 확인한다.

```bash
kubectl get pods,services \
  -n chart-consumer-2
```

위 두 과정에서 실행하는 명령어의 경로는 실제 작업 디렉터리에 맞춰 지정해야 한다.

---

### 정리

ChartMuseum은 Helm Chart Repository를 직접 구축하고 관리할 수 있도록 지원하는 오픈소스 서버이다.

전통적인 HTTP Chart Repository는 `index.yaml`과 Chart 패키지를 HTTP 서버에서 제공하는 방식이다.

ChartMuseum은 여기에 Chart 업로드, 다운로드, 삭제 등의 HTTP API를 추가하고 Repository Index를 동적으로 제공한다.

따라서 새로운 Chart를 추가할 때마다 사용자가 직접 `helm repo index`를 실행하지 않아도 된다.

이번에는 ChartMuseum을 두 가지 방법으로 실행했다.

첫 번째는 바이너리를 로컬 운영체제에서 직접 실행하는 방식이다.

```bash
chartmuseum \
  --debug \
  --port=8080 \
  --storage=local \
  --storage-local-rootdir="./chartstorage"
```

이 방식은 Kubernetes를 사용하지 않고도 Chart Repository를 구축할 수 있다는 장점이 있다.

두 번째는 ChartMuseum Helm Chart를 Kubernetes 클러스터에 설치하는 방식이다.

```bash
helm install my-chartmuseum \
  chartmuseum/chartmuseum \
  -n chartmuseum-lab \
  -f chartmuseum-values.yaml
```

이 방식에서는 ChartMuseum을 Kubernetes Pod로 실행하고 Service를 통해 접근할 수 있다.

또한 PVC를 사용하여 Chart 패키지를 저장할 수 있다.

ChartMuseum을 설치한 이후에는 Helm CLI에서 Repository를 등록한다.

```bash
helm repo add local http://127.0.0.1:8080
```

Chart를 업로드하려면 `helm cm-push` 플러그인을 사용할 수 있다.

```bash
helm cm-push ./myapp local
```

또는 ChartMuseum의 HTTP API를 이용할 수도 있다.

```bash
curl \
  --data-binary "@myapp-0.1.0.tgz" \
  http://127.0.0.1:8080/api/charts
```

업로드가 완료되면 ChartMuseum은 Chart 정보를 Repository Index에 반영한다.

다만 Helm CLI의 로컬 Repository Cache는 별도로 갱신해야 할 수 있다.

```bash
helm repo update local
```

이후 Chart를 검색할 수 있다.

```bash
helm search repo local
```

마지막으로 ChartMuseum에 저장된 Chart를 Kubernetes에 설치할 수 있다.

```bash
helm install my-release local/myapp \
  --version 0.1.0
```

이 과정에서 ChartMuseum과 Kubernetes는 서로 다른 역할을 수행한다.

ChartMuseum은 Chart 패키지를 저장하고 제공한다.

Helm CLI는 Chart를 다운로드하고 Kubernetes Manifest로 변환한다.

Kubernetes는 생성된 Manifest를 기반으로 실제 애플리케이션을 실행한다.

이러한 책임 구분을 이해하면 Chart Repository 관련 문제와 Kubernetes 애플리케이션 실행 문제를 더 명확하게 분리할 수 있다.

ChartMuseum을 실제 운영 환경에서 사용할 때는 HTTPS와 인증, Chart Version 관리, 저장소 백업, PVC 생명주기, CI/CD 연동 등을 함께 고려해야 한다.

특히 여러 마이크로서비스를 운영하는 환경에서는 ChartMuseum을 중앙 Chart Repository로 활용하여 각 서비스의 배포 설정을 버전별로 관리할 수 있다.

**ChartMuseum의 핵심적인 가치는 Helm Chart를 단순한 로컬 파일이 아니라 여러 개발자와 배포 시스템이 공유할 수 있는 버전 관리형 배포 산출물로 제공한다는 점이다.**

#### 한 줄 요약

> ChartMuseum은 Helm Chart의 업로드, 다운로드, 삭제 및 Repository Index 관리를 지원하는 서버이다. 로컬 바이너리 또는 Kubernetes Helm Chart로 설치할 수 있으며, `helm cm-push`나 HTTP API로 Chart를 업로드하고 `helm repo update`, `helm search repo`, `helm install`을 통해 Chart 검색부터 Kubernetes 배포까지 수행할 수 있다.

## Github Pages를 이용한 Helm Repo 구축하기

### GitHub Pages로 Helm Chart Repository 구축하기: GitHub Actions 기반 Chart 자동 배포

Helm은 Kubernetes 애플리케이션을 배포하고 관리하기 위한 패키지 관리자이다.

Helm을 이용하면 Deployment, Service, ConfigMap, Secret 등 다양한 Kubernetes 리소스를 Chart라는 패키지로 관리할 수 있다.

앞서 Helm Chart를 직접 작성하면서 다음과 같은 구조를 만들었다.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── pod.yaml
    └── service.yaml
```

이렇게 작성한 Chart는 로컬 디렉터리에서 직접 설치할 수 있다.

```bash
helm install my-release ./myapp
```

하지만 여러 개발자와 CI/CD 시스템이 동일한 Chart를 사용해야 한다면 중앙에서 Chart를 관리하는 저장소가 필요하다.

이를 위해 Helm은 Chart Repository를 지원한다.

전통적인 Helm Chart Repository는 HTTP 또는 HTTPS를 통해 다음과 같은 파일을 제공한다.

```text
Helm Chart Repository
├── index.yaml
├── myapp-0.1.0.tgz
├── myapp-0.2.0.tgz
└── payment-service-1.0.0.tgz
```

`index.yaml`은 Repository에 등록된 Chart의 메타데이터를 관리한다.

`.tgz` 파일은 실제 Helm Chart를 압축한 패키지이다.

앞서 ChartMuseum을 이용하여 이러한 Repository를 직접 구축했다.

ChartMuseum은 HTTP API를 통해 Chart 업로드와 삭제를 지원하고, Repository Index를 동적으로 관리한다.

하지만 단순히 공개 Helm Chart를 배포하려는 목적이라면 별도의 ChartMuseum 서버를 운영하지 않고도 Repository를 구축할 수 있다.

이때 활용할 수 있는 서비스가 **GitHub Pages**이다.

GitHub Pages는 GitHub Repository에 저장된 파일을 웹사이트로 제공하는 서비스이다.

따라서 GitHub Pages를 통해 `index.yaml`과 Chart 패키지를 제공하면 별도의 웹 서버 없이도 Helm Chart Repository를 구축할 수 있다.

여기에 GitHub Actions를 결합하면 Chart의 검사, 패키징, Index 갱신 및 배포까지 자동화할 수 있다.

---

### GitHub Pages란?

GitHub Pages는 GitHub Repository의 파일을 기반으로 정적 웹사이트를 제공하는 서비스이다.

일반적으로 프로젝트 문서, 기술 블로그, 라이브러리 소개 사이트 등을 공개할 때 사용한다.

하지만 GitHub Pages가 반드시 HTML 문서만 제공해야 하는 것은 아니다.

웹 서버에서 접근 가능한 정적 파일을 제공할 수 있으므로 Helm Chart Repository를 구축하는 용도로도 활용할 수 있다.

예를 들어 다음과 같은 파일을 GitHub Pages를 통해 제공한다고 가정하자.

```text
GitHub Pages
├── index.html
├── index.yaml
├── myapp-0.1.0.tgz
└── hello-world-0.1.0.tgz
```

각 파일의 역할은 다음과 같다.

| 파일 | 역할 |
|---|---|
| `index.html` | Repository 소개 웹페이지 |
| `index.yaml` | Helm Chart 목록과 버전 정보 |
| `myapp-0.1.0.tgz` | MyApp Chart 패키지 |
| `hello-world-0.1.0.tgz` | Hello World Chart 패키지 |

사용자가 브라우저에서 Repository 주소에 접근하면 `index.html`을 확인할 수 있다.

반면 Helm CLI는 해당 주소의 `index.yaml`을 요청하여 Chart 목록을 확인한다.

즉 동일한 GitHub Pages 사이트가 일반 사용자에게는 웹페이지를 제공하고, Helm CLI에는 Chart Repository 역할을 수행할 수 있다.

---

### GitHub Pages로 Helm Repository를 구축하는 이유

GitHub Pages를 사용하면 별도의 Repository 서버를 직접 설치하고 운영할 필요가 없다.

예를 들어 ChartMuseum을 직접 운영한다면 다음 구성 요소를 관리해야 할 수 있다.

- ChartMuseum 서버
- Kubernetes Deployment 또는 별도 실행 프로세스
- Chart 저장소
- Service 및 Ingress
- 서버 장애 대응
- 저장소 백업
- 접근 권한

반면 GitHub Pages에서는 GitHub Repository와 GitHub Actions를 이용하여 Chart를 배포할 수 있다.

두 방식을 비교하면 다음과 같다.

| 구분 | ChartMuseum | GitHub Pages |
|---|---|---|
| 저장소 유형 | Helm Chart Repository 서버 | 정적 파일 호스팅 |
| 서버 운영 | 필요 | 별도 서버 운영 불필요 |
| Chart 업로드 | HTTP API | Git Push 및 GitHub Actions |
| Index 관리 | ChartMuseum에서 동적 처리 | GitHub Actions로 생성 |
| Chart 버전 관리 | ChartMuseum 저장소 | GitHub Release 또는 GitHub Pages |
| 접근 방식 | HTTP/HTTPS | HTTPS |
| 인증 | 서버에서 구성 | Repository 및 GitHub 권한에 따름 |
| 적합한 환경 | 내부 또는 전용 Chart 저장소 | 공개 Chart Repository |

GitHub Pages의 가장 큰 장점은 GitHub의 코드 관리 기능과 Chart 배포 자동화를 하나로 연결할 수 있다는 점이다.

개발자는 GitHub Repository에 Chart를 추가한다.

GitHub Actions는 변경된 Chart를 검사하고 패키징한다.

이후 패키지와 Repository Index를 GitHub Pages에 게시한다.

최종 사용자는 Helm CLI를 통해 Chart를 다운로드하고 설치한다.

```mermaid
flowchart TD
    A["개발자"] --> B["GitHub Repository"]

    B --> C["GitHub Actions"]

    C --> D["Helm Lint"]
    D --> E["Helm Package"]

    E --> F["Repository Index 생성"]

    F --> G["GitHub Pages"]

    G --> H["Helm CLI"]

    H --> I["Kubernetes Cluster"]
```

이러한 구조를 사용하면 Chart 개발부터 배포까지 일관된 과정을 구성할 수 있다.

---

### GitHub Pages 기반 Helm Repository의 전체 구조

이번에는 다음과 같은 Repository를 생성한다고 가정하자.

```text
helm-chart-repo
```

GitHub 사용자 이름은 설명을 위해 `<GITHUB_USERNAME>`으로 표기한다.

최종적으로 제공할 Repository 주소는 다음과 같은 형태이다.

```text
https://<GITHUB_USERNAME>.github.io/helm-chart-repo/
```

GitHub Pages의 프로젝트 사이트는 일반적으로 다음 URL 구조를 사용한다.

```text
https://<OWNER>.github.io/<REPOSITORY>/
```

이번에는 다음 두 브랜치를 활용한다.

| 브랜치 | 역할 |
|---|---|
| `main` | Helm Chart 소스 코드와 GitHub Actions 관리 |
| `gh-pages` | Helm Chart Repository의 배포 결과물 관리 |

전체 구조는 다음과 같다.

```mermaid
flowchart TD
    A["GitHub Repository"] --> B["main Branch"]
    A --> C["gh-pages Branch"]

    B --> D["charts/"]
    B --> E[".github/workflows/"]

    D --> F["Chart.yaml / values.yaml / templates"]
    E --> G["GitHub Actions"]

    F --> G

    G --> H["Chart 검사"]
    H --> I["Chart 패키징"]
    I --> J["index.yaml 생성"]

    J --> C

    C --> K["GitHub Pages 배포"]

    K --> L["Helm Chart Repository"]

    L --> M["helm repo add"]
    M --> N["helm install"]
```

여기서 중요한 것은 `main`과 `gh-pages`가 서로 다른 목적을 가진다는 사실이다.

`main`은 개발자가 관리하는 원본 Chart를 보관한다.

`gh-pages`는 외부에 게시할 결과물을 보관한다.

따라서 Chart의 소스 파일과 실제 배포 산출물을 분리할 수 있다.

---

### GitHub Repository 생성하기

먼저 GitHub에서 새로운 Repository를 생성한다.

Repository 이름은 다음과 같이 지정한다.

```text
helm-chart-repo
```

Repository는 공개 Chart를 제공할 예정이므로 Public으로 생성한다.

그리고 README 파일을 함께 생성하도록 설정한다.

초기 구조는 다음과 같다.

```text
helm-chart-repo/
└── README.md
```

README를 추가하는 이유는 초기 `main` 브랜치를 생성하기 위해서이다.

이후 로컬에서 Repository를 Clone하고 필요한 파일을 추가할 수 있다.

공개 Repository를 사용할 경우 GitHub Pages의 정적 파일도 공개적으로 제공되므로 민감한 정보가 포함된 Chart나 인증 정보를 업로드해서는 안 된다.

---

### GitHub Repository Clone하기

이제 로컬 환경에 Repository를 Clone한다.

```bash
git clone \
  https://github.com/<GITHUB_USERNAME>/helm-chart-repo.git
```

실제로는 `<GITHUB_USERNAME>`을 자신의 GitHub 사용자 이름으로 변경해야 한다.

Clone이 완료되면 디렉터리로 이동한다.

```bash
cd helm-chart-repo
```

현재 파일을 확인한다.

```bash
ls -la
```

초기에는 다음과 같은 구조를 확인할 수 있다.

```text
helm-chart-repo/
├── .git/
└── README.md
```

현재 브랜치도 확인한다.

```bash
git branch
```

출력 예시:

```text
* main
```

이제 Helm Chart 소스를 관리할 `main` 브랜치가 준비되었다.

---

### gh-pages 브랜치란?

GitHub Pages에서는 특정 브랜치의 파일을 웹사이트 배포 대상으로 사용할 수 있다.

일반적으로 `gh-pages`라는 이름의 브랜치를 많이 사용한다.

다만 `gh-pages`라는 이름 자체가 반드시 필요한 것은 아니다.

GitHub Pages 설정에서 지정한 브랜치를 배포 대상으로 사용할 수 있다.

이번에는 Helm Chart의 원본과 배포 결과물을 분리하기 위해 `gh-pages` 브랜치를 사용한다.

```text
main
├── README.md
├── charts/
└── .github/workflows/

gh-pages
├── index.html
├── index.yaml
└── Chart Packages
```

두 브랜치에는 서로 다른 종류의 파일이 존재한다.

`main`에는 Chart를 작성하기 위한 YAML과 Template이 존재한다.

`gh-pages`에는 Helm CLI가 다운로드할 수 있는 Chart 패키지와 Index가 존재한다.

이 구조를 통해 소스 코드 관리와 배포 산출물 관리를 분리할 수 있다.

---

### Orphan 브랜치 생성하기

일반적인 Git 브랜치는 기존 브랜치의 커밋을 기반으로 생성된다.

예를 들어 다음 명령어를 실행한다면,

```bash
git switch -c test
```

현재 브랜치의 커밋 이력을 공유하는 새로운 브랜치가 생성된다.

하지만 `gh-pages`에는 `main`의 파일이나 커밋 이력을 그대로 가져올 필요가 없다.

이를 위해 **Orphan 브랜치**를 사용할 수 있다.

Orphan 브랜치는 기존 브랜치의 커밋 이력과 연결되지 않는 새로운 시작점을 만드는 방식이다.

먼저 작업 디렉터리에 커밋하지 않은 변경이 없는지 확인한다.

```bash
git status
```

변경 사항이 없는 상태라면 다음 명령어를 실행한다.

```bash
git switch --orphan gh-pages
```

이 명령어는 `gh-pages`라는 새로운 Orphan 브랜치로 전환한다.

`git switch --orphan`은 기존 브랜치의 커밋 이력과 분리된 브랜치를 생성하며, Git이 추적하던 파일을 작업 디렉터리에서 제거한다.

따라서 작업 중인 파일을 잃지 않도록 실행 전에 변경 사항을 커밋하거나 별도로 보관해야 한다.

현재 브랜치를 확인한다.

```bash
git branch --show-current
```

출력 예시:

```text
gh-pages
```

이제 GitHub Pages에서 제공할 파일을 생성할 수 있다.

---

### index.html 생성하기

`gh-pages` 브랜치에 간단한 HTML 파일을 작성한다.

파일 이름은 다음과 같다.

```text
index.html
```

내용은 다음과 같이 작성한다.

```html
<!DOCTYPE html>
<html lang="ko">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Helm Chart Repository</title>
</head>

<body>
    <h1>Welcome to My Helm Chart Repository</h1>

    <p>
        This repository provides Helm charts
        for Kubernetes applications.
    </p>

    <h2>Repository URL</h2>

    <p>
        https://&lt;GITHUB_USERNAME&gt;.github.io/helm-chart-repo/
    </p>

    <h2>Usage</h2>

    <pre>
helm repo add myrepo https://&lt;GITHUB_USERNAME&gt;.github.io/helm-chart-repo/
helm repo update myrepo
helm search repo myrepo
    </pre>
</body>
</html>
```

이 HTML은 GitHub Pages에 접속했을 때 보여줄 안내 화면이다.

Helm CLI에서 직접 사용하는 파일은 아니다.

Helm은 Repository URL에 접근할 때 `index.yaml`을 사용한다.

반면 일반 사용자는 브라우저를 통해 `index.html`을 확인할 수 있다.

추가로 Jekyll 처리를 사용하지 않도록 다음 파일을 생성할 수 있다.

```bash
touch .nojekyll
```

이 파일은 GitHub Pages에서 Jekyll 기반 처리를 생략하는 데 사용된다.

Helm Chart Repository는 일반적인 정적 파일 제공만 필요하므로 Jekyll을 사용하지 않아도 된다.

현재 구조는 다음과 같다.

```text
gh-pages
├── index.html
└── .nojekyll
```

아직 `index.yaml`은 존재하지 않는다.

이 파일은 이후 GitHub Actions에서 자동으로 생성할 것이다.

---

### gh-pages 브랜치를 원격 Repository에 Push하기

이제 생성한 파일을 커밋한다.

```bash
git add index.html .nojekyll
```

```bash
git commit -m "Initialize Helm Chart Pages"
```

원격 Repository에 Push한다.

```bash
git push -u origin gh-pages
```

이제 GitHub Repository에는 다음 두 브랜치가 존재한다.

```text
main
gh-pages
```

GitHub에서 브랜치 목록을 확인하면 `gh-pages`가 추가된 것을 볼 수 있다.

이때 중요한 점은 **브랜치가 존재한다는 사실과 GitHub Pages가 실제로 활성화되었다는 사실은 다르다**는 것이다.

현재 GitHub Pages에서는 배포 소스를 명시적으로 설정할 수 있다.

브랜치 배포 방식과 GitHub Actions 배포 방식이 있으며, 이번에는 이후 자동화까지 연결하기 위해 GitHub Actions 기반 배포 방식을 사용한다.

---

### GitHub Pages 활성화하기

GitHub Repository에서 다음 설정으로 이동한다.

**Settings → Pages → Build and deployment**

GitHub Pages에서는 대표적으로 다음 두 가지 배포 방식을 제공한다.

| 배포 방식 | 설명 |
|---|---|
| Deploy from a branch | 지정한 브랜치의 파일을 게시 |
| GitHub Actions | Workflow에서 생성한 파일을 게시 |

단순히 `gh-pages` 브랜치의 파일을 게시하려면 다음과 같이 설정할 수 있다.

```text
Source: Deploy from a branch
Branch: gh-pages
Folder: /(root)
```

하지만 이번에는 GitHub Actions가 Chart를 패키징하고 배포 파일을 생성하도록 구성할 예정이다.

특히 GitHub Actions의 `GITHUB_TOKEN`으로 생성한 브랜치 커밋은 GitHub Pages의 새로운 빌드를 자동으로 발생시키지 않을 수 있다.

따라서 이번 구성에서는 다음 방식을 사용한다.

```text
Source: GitHub Actions
```

이렇게 설정하면 Workflow가 생성한 배포 아티팩트를 GitHub Pages에 직접 게시하도록 구성할 수 있다.

전체 흐름은 다음과 같다.

```mermaid
flowchart TD
    A["main Branch 변경"] --> B["GitHub Actions 실행"]

    B --> C["Chart 패키징"]

    C --> D["gh-pages 갱신"]

    D --> E["Pages 배포 아티팩트 생성"]

    E --> F["GitHub Pages 배포"]

    F --> G["Public Helm Repository"]
```

이 방식은 브랜치 변경을 별도의 Pages 빌드 트리거로 기다리는 대신, 같은 Workflow 안에서 게시까지 명시적으로 처리한다.

---

### main 브랜치로 돌아가기

이제 Chart 소스와 GitHub Actions를 작성해야 한다.

따라서 다시 `main` 브랜치로 이동한다.

```bash
git switch main
```

현재 브랜치를 확인한다.

```bash
git branch --show-current
```

출력 예시:

```text
main
```

이제부터 작성하는 Chart와 Workflow는 `main` 브랜치에서 관리한다.

---

### Helm Chart 소스 디렉터리 생성하기

먼저 Chart를 보관할 디렉터리를 생성한다.

```bash
mkdir -p charts
```

이 디렉터리에는 배포할 Helm Chart의 소스 파일을 보관한다.

예를 들어 다음과 같은 구조를 만들 수 있다.

```text
helm-chart-repo/
├── README.md
└── charts/
    ├── myapp/
    ├── hello-world/
    ├── payment-service/
    └── notification-service/
```

각 Chart 디렉터리에는 다음과 같은 파일이 존재한다.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── deployment.yaml
    └── service.yaml
```

이번에는 앞서 작성했던 `myapp` Chart를 사용할 것이다.

기존 Chart가 현재 Repository의 상위 디렉터리에 있다면 다음과 같이 복사할 수 있다.

```bash
cp -R ../myapp ./charts/myapp
```

실제 Chart의 위치에 따라 복사 경로는 변경해야 한다.

새로운 Chart를 생성하려면 다음 명령어도 사용할 수 있다.

```bash
helm create charts/hello-world
```

이 명령어는 Helm에서 제공하는 기본 Chart 구조를 생성한다.

```text
charts/hello-world/
├── Chart.yaml
├── values.yaml
├── templates/
└── charts/
```

이렇게 생성한 Chart는 필요에 따라 Template과 Values를 수정하여 사용할 수 있다.

---

### Helm Chart의 버전 확인하기

Chart를 GitHub Pages에 배포하려면 Chart Version을 명확하게 관리해야 한다.

예를 들어 다음과 같은 `Chart.yaml`이 있다고 가정하자.

```yaml
apiVersion: v2

name: myapp

description: My Kubernetes application

type: application

version: 0.1.0

appVersion: "1.0.0"
```

여기서 `version`은 Chart 패키지의 버전이다.

```yaml
version: 0.1.0
```

반면 `appVersion`은 해당 Chart가 배포하는 애플리케이션의 버전 정보를 나타낸다.

```yaml
appVersion: "1.0.0"
```

두 값은 서로 다른 개념이다.

Chart를 패키징하면 다음과 같은 파일이 생성된다.

```text
myapp-0.1.0.tgz
```

Chart Version을 `0.2.0`으로 변경하면 다음 패키지를 생성할 수 있다.

```text
myapp-0.2.0.tgz
```

이처럼 Chart Version은 배포 산출물을 식별하는 데 사용된다.

GitHub Actions에서 Chart를 자동 배포할 때도 이 버전 정보가 중요하다.

---

### GitHub Actions란?

GitHub Actions는 GitHub Repository에서 발생하는 이벤트를 기반으로 자동화 작업을 수행하는 기능이다.

대표적으로 다음과 같은 이벤트를 사용할 수 있다.

- 브랜치에 새로운 커밋이 Push된 경우
- Pull Request가 생성된 경우
- Pull Request가 Merge된 경우
- Git Tag가 생성된 경우
- 사용자가 Workflow를 직접 실행한 경우

이번에는 `main` 브랜치에 새로운 Chart가 추가되거나 변경되었을 때 자동으로 배포 작업을 수행하도록 구성한다.

예를 들어 다음과 같은 흐름이다.

```text
개발자가 Chart 변경
        ↓
Pull Request 생성
        ↓
코드 검토
        ↓
main 브랜치 Merge
        ↓
GitHub Actions 실행
        ↓
Helm Chart 검사
        ↓
Helm Chart 패키징
        ↓
Repository Index 갱신
        ↓
GitHub Pages 게시
```

이러한 구조에서는 개발자가 직접 Chart를 압축하거나 Index를 생성할 필요가 없다.

GitHub Actions가 정해진 Workflow에 따라 해당 작업을 수행한다.

---

### Helm Chart Publisher Action

Helm Chart를 GitHub Pages에 게시하기 위해 기존에 사용되던 대표적인 프로젝트 중 하나가 Helm Publisher이다.

해당 Action은 `stefanprodan/helm-gh-pages` 프로젝트로 제공되었다.

이 Action은 다음과 같은 기능을 수행한다.

1. Chart 디렉터리에서 Chart를 검색한다.
2. Chart를 검사한다.
3. Chart를 패키징한다.
4. `gh-pages` 브랜치에 Chart 패키지를 게시한다.
5. `index.yaml`을 생성하거나 갱신한다.

개념적으로 다음과 같은 Workflow에서 사용할 수 있다.

```yaml
- name: Publish Helm Charts
  uses: stefanprodan/helm-gh-pages@v1.7.0
  with:
    token: ${{ secrets.GITHUB_TOKEN }}
    charts_dir: charts
    branch: gh-pages
```

이러한 방식은 Chart를 GitHub Pages에 직접 게시한다는 점에서 이해하기 쉽다.

다만 기존 GitHub Actions와 플러그인은 시간이 지나면서 유지보수 상태나 호환성이 변경될 수 있다.

현재는 Helm 프로젝트에서 제공하는 **Chart Releaser Action**을 사용하는 방법도 지원된다.

이번에는 Chart 검사와 패키징, GitHub Release 및 Pages 배포를 함께 관리할 수 있도록 Chart Releaser Action을 사용한다.

---

### Chart Releaser Action이란?

Chart Releaser Action은 Helm 프로젝트에서 제공하는 GitHub Action이다.

GitHub Repository에 저장된 Helm Chart를 확인하고, Chart 패키지와 Release를 생성하며, GitHub Pages에서 사용할 `index.yaml`을 갱신한다.

대표적인 프로젝트는 다음과 같다.

```text
helm/chart-releaser-action
```

Chart Releaser Action을 사용하면 다음 작업을 자동화할 수 있다.

```mermaid
flowchart TD
    A["main Branch 변경"] --> B["Chart Releaser Action"]

    B --> C["변경된 Chart 확인"]

    C --> D["Chart 패키징"]

    D --> E["GitHub Release 생성"]

    E --> F["Chart 패키지 게시"]

    F --> G["index.yaml 생성 및 갱신"]

    G --> H["gh-pages Branch"]
```

일반적으로 Chart Releaser Action은 GitHub Release에 Chart 패키지를 저장하고, `gh-pages` 브랜치에 `index.yaml`을 생성한다.

이때 Index에는 GitHub Release에서 Chart 패키지를 다운로드할 수 있는 URL이 포함된다.

또한 `packages_with_index` 옵션을 사용하면 Chart 패키지도 `gh-pages` 브랜치에 함께 저장할 수 있다.

이번에는 Chart 패키지와 Index가 동일한 배포 브랜치에 존재하도록 다음 설정을 사용할 것이다.

```yaml
packages_with_index: true
```

이렇게 하면 전통적인 Helm Chart Repository 구조를 직접 확인하기도 쉽다.

---

### GitHub Actions Workflow 디렉터리 생성하기

GitHub Actions Workflow는 다음 디렉터리에서 관리한다.

```text
.github/workflows/
```

먼저 디렉터리를 생성한다.

```bash
mkdir -p .github/workflows
```

그다음 다음 파일을 작성한다.

```text
.github/workflows/publish.yaml
```

현재 Repository 구조는 다음과 같다.

```text
helm-chart-repo/
├── README.md
│
├── charts/
│   └── myapp/
│       ├── Chart.yaml
│       ├── values.yaml
│       └── templates/
│           ├── pod.yaml
│           └── service.yaml
│
└── .github/
    └── workflows/
        └── publish.yaml
```

이제 Chart가 변경되었을 때 실행할 Workflow를 작성한다.

---

### GitHub Actions Workflow 전체 코드

이번에는 다음 기능을 포함한 Workflow를 작성한다.

- `main` 브랜치 변경 감지
- Chart 검사
- Chart 패키징 및 게시
- `gh-pages` 브랜치 갱신
- GitHub Pages 배포 아티팩트 생성
- GitHub Pages 배포

**.github/workflows/publish.yaml**

```yaml
name: Publish Helm Charts

on:
  push:
    branches:
      - main
    paths:
      - "charts/**"
      - ".github/workflows/publish.yaml"

  workflow_dispatch:

permissions:
  contents: write
  pages: write
  id-token: write

concurrency:
  group: helm-chart-pages
  cancel-in-progress: false

jobs:
  publish:
    name: Publish Helm Repository

    runs-on: ubuntu-latest

    environment:
      name: github-pages
      url: ${{ steps.deploy.outputs.page_url }}

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v7
        with:
          fetch-depth: 0
          persist-credentials: true

      - name: Install Helm
        uses: azure/setup-helm@v5
        with:
          version: v3.19.0

      - name: Validate Helm Charts
        shell: bash
        run: |
          set -euo pipefail

          shopt -s nullglob

          charts=(charts/*/)

          if (( ${#charts[@]} == 0 )); then
            echo "No Helm charts found."
            exit 1
          fi

          for chart in "${charts[@]}"; do
            echo "Linting $chart"
            helm lint "$chart"
          done

      - name: Configure Git
        run: |
          git config user.name "github-actions[bot]"
          git config user.email \
            "41898282+github-actions[bot]@users.noreply.github.com"

      - name: Publish Helm Charts
        uses: helm/chart-releaser-action@v1.7.0
        with:
          charts_dir: charts
          pages_branch: gh-pages
          packages_with_index: true
        env:
          CR_TOKEN: ${{ secrets.GITHUB_TOKEN }}

      - name: Checkout Published Charts
        uses: actions/checkout@v7
        with:
          ref: gh-pages
          path: pages-site

      - name: Verify Published Files
        run: |
          test -f pages-site/index.html
          test -f pages-site/index.yaml

          ls -lh pages-site/

      - name: Upload GitHub Pages Artifact
        uses: actions/upload-pages-artifact@v5
        with:
          path: ./pages-site

      - name: Deploy GitHub Pages
        id: deploy
        uses: actions/deploy-pages@v5
```

위 Workflow는 `main`의 Chart 변경을 기준으로 Chart를 배포하고, 생성된 `gh-pages` 파일을 GitHub Pages에 직접 게시하도록 구성한 예시이다.

이번 구성에서는 GitHub Pages의 Source가 **GitHub Actions**로 설정되어 있어야 한다.

`gh-pages`는 게시 파일을 보관하는 브랜치이고, 실제 사이트 배포는 `actions/deploy-pages`가 수행한다.

이제 각 설정이 어떤 의미를 갖는지 살펴보자.

---

### Workflow의 실행 조건: on

가장 먼저 다음 부분을 살펴보자.

```yaml
on:
  push:
    branches:
      - main

    paths:
      - "charts/**"
      - ".github/workflows/publish.yaml"

  workflow_dispatch:
```

이 설정은 Workflow의 실행 조건을 정의한다.

`push`는 Git Push 이벤트가 발생했을 때 실행한다는 의미이다.

```yaml
push:
  branches:
    - main
```

따라서 `main` 브랜치에 변경 사항이 Push되면 Workflow가 실행될 수 있다.

하지만 이번에는 `paths` 옵션도 설정했다.

```yaml
paths:
  - "charts/**"
  - ".github/workflows/publish.yaml"
```

이는 다음 파일들이 변경되었을 때 Workflow를 실행하도록 제한한다.

- `charts/` 아래의 Chart 파일
- 배포 Workflow 자체

예를 들어 README만 변경했다면 불필요한 Chart 배포를 피할 수 있다.

반면 `charts/myapp/Chart.yaml`을 수정했다면 Workflow가 실행될 수 있다.

`workflow_dispatch`는 사용자가 GitHub Actions 화면에서 Workflow를 직접 실행할 수 있도록 하는 설정이다.

```yaml
workflow_dispatch:
```

이 기능은 배포 과정을 다시 확인하거나 수동으로 실행해야 하는 상황에서 유용하다.

다만 Workflow를 재실행했다고 해서 동일한 Chart Version이 반드시 다시 게시되는 것은 아니다.

Chart Releaser Action은 Chart 변경과 버전 정보를 기준으로 게시 대상을 판단하기 때문이다.

---

### permissions 설정

다음 설정은 GitHub Actions가 사용할 권한을 정의한다.

```yaml
permissions:
  contents: write
  pages: write
  id-token: write
```

각 권한의 의미는 다음과 같다.

| 권한 | 역할 |
|---|---|
| `contents: write` | GitHub Release 및 브랜치 갱신 |
| `pages: write` | GitHub Pages 게시 |
| `id-token: write` | GitHub Pages 배포 인증을 위한 OIDC 토큰 사용 |

Chart Releaser Action은 Chart 패키지를 게시하고 `gh-pages` 브랜치를 갱신해야 한다.

따라서 Repository에 쓰기 권한이 필요하다.

또한 GitHub Pages에 아티팩트를 배포하려면 Pages 관련 권한이 필요하다.

여기서 사용하는 토큰은 다음과 같다.

```yaml
CR_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

`GITHUB_TOKEN`은 GitHub Actions가 실행될 때 제공되는 자동 생성 토큰이다.

따라서 이 예제에서는 별도의 Personal Access Token을 직접 생성할 필요가 없다.

다만 조직의 보안 정책이나 Repository 설정에 따라 Workflow의 쓰기 권한이 제한될 수 있다.

이러한 경우 GitHub Actions의 권한 설정을 확인해야 한다.

---

### GitHub Repository Checkout

다음 단계는 Repository의 파일을 가져오는 작업이다.

```yaml
- name: Checkout Repository
  uses: actions/checkout@v7
  with:
    fetch-depth: 0
    persist-credentials: true
```

`actions/checkout`은 GitHub Actions 실행 환경에 Repository를 Checkout하는 Action이다.

이를 통해 Workflow에서 다음 파일에 접근할 수 있다.

```text
charts/myapp/Chart.yaml
charts/myapp/values.yaml
charts/myapp/templates/
```

여기서 중요한 설정은 다음과 같다.

```yaml
fetch-depth: 0
```

기본 Checkout은 필요한 일부 커밋 이력만 가져올 수 있다.

반면 `fetch-depth: 0`은 전체 Git 이력을 가져오도록 설정한다.

Chart Releaser는 Git 이력과 Tag 정보를 이용하여 Chart 변경 여부를 판단할 수 있으므로 전체 이력을 가져오는 구성이 적절하다.

다음 옵션도 중요하다.

```yaml
persist-credentials: true
```

이는 이후 Git 작업에서 인증 정보를 사용할 수 있도록 하는 설정이다.

Chart Releaser가 `gh-pages` 브랜치에 변경 사항을 게시하려면 적절한 Git 인증이 필요하다.

---

### Helm 설치

다음 단계에서는 Helm CLI를 설치한다.

```yaml
- name: Install Helm
  uses: azure/setup-helm@v5
  with:
    version: v3.19.0
```

`azure/setup-helm`은 GitHub Actions 실행 환경에 Helm CLI를 설치하는 Action이다.

여기서는 Helm 3 버전의 기본 Chart 작업을 재현하도록 명시적으로 버전을 지정했다.

Helm 버전을 명시하지 않으면 Action의 기본 설정에 따라 설치 버전이 변경될 수 있다.

이러한 변화는 CI/CD에서 예상하지 못한 호환성 문제를 발생시킬 수 있다.

따라서 운영 환경에서는 검증된 Helm 버전을 지정하는 것이 좋다.

특히 Helm의 Major Version이 변경되면 CLI나 플러그인의 동작에 차이가 발생할 수 있으므로 버전 고정은 배포 재현성에 도움이 된다.

---

### Helm Chart 검증하기

다음 단계에서는 Chart를 검사한다.

```yaml
- name: Validate Helm Charts
  shell: bash
  run: |
    set -euo pipefail

    shopt -s nullglob

    charts=(charts/*/)

    if (( ${#charts[@]} == 0 )); then
      echo "No Helm charts found."
      exit 1
    fi

    for chart in "${charts[@]}"; do
      echo "Linting $chart"
      helm lint "$chart"
    done
```

이 코드는 `charts/` 디렉터리 안에 있는 Chart를 순회하며 `helm lint`를 실행한다.

예를 들어 다음과 같은 구조가 있다고 가정하자.

```text
charts/
├── myapp/
├── hello-world/
└── payment-service/
```

Workflow는 각 Chart에 대해 다음과 같은 검사를 수행한다.

```bash
helm lint charts/myapp
```

```bash
helm lint charts/hello-world
```

```bash
helm lint charts/payment-service
```

Chart 중 하나라도 Lint에 실패하면 해당 작업이 실패하도록 구성했다.

여기서 다음 명령어의 의미를 살펴보자.

```bash
set -euo pipefail
```

이 명령어는 Shell Script의 오류를 보다 엄격하게 처리하기 위한 설정이다.

| 옵션 | 의미 |
|---|---|
| `-e` | 명령어 실패 시 스크립트 종료 |
| `-u` | 정의되지 않은 변수 사용 시 오류 처리 |
| `-o pipefail` | Pipeline에서 발생한 오류를 실패로 처리 |

이러한 설정은 CI/CD에서 오류가 발생했는데도 다음 단계가 진행되는 상황을 줄이는 데 도움이 된다.

단, 의존성 Chart를 사용하는 경우에는 Lint 전에 `helm dependency build`를 수행하여 필요한 의존성 패키지를 준비해야 할 수 있다.

또한 `helm lint`는 Chart의 기본 구조와 Template을 검증하는 도구이다.

실제 Kubernetes에서 Pod가 정상적으로 실행되는지까지 검증하는 기능은 아니다.

---

### Chart Releaser Action 실행하기

다음 단계가 이번 Workflow의 핵심이다.

```yaml
- name: Publish Helm Charts
  uses: helm/chart-releaser-action@v1.7.0
  with:
    charts_dir: charts
    pages_branch: gh-pages
    packages_with_index: true
  env:
    CR_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

각 설정의 의미는 다음과 같다.

| 설정 | 의미 |
|---|---|
| `uses` | 실행할 Chart Releaser Action |
| `charts_dir` | Chart 소스가 저장된 디렉터리 |
| `pages_branch` | Repository Index를 게시할 브랜치 |
| `packages_with_index` | Chart 패키지를 Index와 같은 브랜치에 저장 |
| `CR_TOKEN` | GitHub API 및 Repository 작업에 사용하는 토큰 |

이번에는 다음 설정을 사용했다.

```yaml
charts_dir: charts
```

따라서 Action은 `charts/` 디렉터리의 Chart를 확인한다.

다음 설정은 게시 브랜치를 지정한다.

```yaml
pages_branch: gh-pages
```

즉 Chart Repository 배포 결과물을 `gh-pages` 브랜치에 저장한다.

마지막으로 다음 옵션을 사용했다.

```yaml
packages_with_index: true
```

이 설정을 활성화하면 `index.yaml`뿐 아니라 Chart 패키지도 게시 브랜치에 저장하도록 구성할 수 있다.

따라서 다음과 같은 구조를 만들 수 있다.

```text
gh-pages/
├── index.html
├── .nojekyll
├── index.yaml
├── myapp-0.1.0.tgz
└── hello-world-0.1.0.tgz
```

기본 설정에서는 Chart 패키지가 GitHub Release의 Asset으로 제공될 수 있다.

그러나 이번에는 Chart 패키지와 Index의 관계를 명확하게 확인하기 위해 `gh-pages`에 패키지도 저장하도록 설정했다.

---

### GitHub Release와 gh-pages의 차이

Chart Releaser Action을 사용할 때는 GitHub Release와 GitHub Pages의 역할을 구분해야 한다.

GitHub Release는 소프트웨어의 특정 버전과 배포 파일을 관리하는 기능이다.

GitHub Pages는 정적 파일을 웹사이트로 제공하는 기능이다.

Chart Releaser Action은 일반적으로 다음과 같은 구조를 사용할 수 있다.

```text
GitHub Repository
│
├── main
│   └── Helm Chart Source
│
├── GitHub Releases
│   ├── myapp-0.1.0.tgz
│   └── hello-world-0.1.0.tgz
│
└── gh-pages
    └── index.yaml
```

이때 `index.yaml`에는 GitHub Release Asset의 다운로드 URL이 들어갈 수 있다.

반면 `packages_with_index: true`를 사용하면 Chart 패키지를 `gh-pages`에도 게시할 수 있다.

```text
GitHub Repository
│
├── main
│   └── Helm Chart Source
│
├── GitHub Releases
│   └── Release Assets
│
└── gh-pages
    ├── index.yaml
    ├── myapp-0.1.0.tgz
    └── hello-world-0.1.0.tgz
```

두 구성 모두 Helm Chart Repository로 사용할 수 있다.

중요한 것은 `index.yaml`에 기록된 URL에서 실제 Chart 패키지를 다운로드할 수 있어야 한다는 점이다.

---

### GitHub Pages 배포 단계

Chart Releaser Action이 `gh-pages` 브랜치를 갱신했다면 실제 GitHub Pages에 게시해야 한다.

이번 Workflow에서는 다음 과정을 수행한다.

```yaml
- name: Checkout Published Charts
  uses: actions/checkout@v7
  with:
    ref: gh-pages
    path: pages-site
```

이 단계는 `gh-pages` 브랜치의 파일을 가져온다.

로컬 Workflow 작업 디렉터리에서는 다음과 같은 구조로 사용할 수 있다.

```text
pages-site/
├── index.html
├── index.yaml
├── .nojekyll
└── myapp-0.1.0.tgz
```

다음으로 게시 파일이 존재하는지 확인한다.

```yaml
- name: Verify Published Files
  run: |
    test -f pages-site/index.html
    test -f pages-site/index.yaml

    ls -lh pages-site/
```

`test -f`는 해당 파일이 존재하는지 확인한다.

파일이 없다면 명령어가 실패한다.

따라서 Repository Index가 생성되지 않은 상태에서 잘못된 사이트를 게시하는 상황을 방지할 수 있다.

이제 GitHub Pages 배포용 아티팩트를 생성한다.

```yaml
- name: Upload GitHub Pages Artifact
  uses: actions/upload-pages-artifact@v5
  with:
    path: ./pages-site
```

마지막으로 GitHub Pages에 게시한다.

```yaml
- name: Deploy GitHub Pages
  id: deploy
  uses: actions/deploy-pages@v5
```

이 과정이 완료되면 GitHub Pages에서 `gh-pages`의 정적 파일을 제공할 수 있다.

즉 다음 두 작업이 구분된다.

1. Chart Releaser가 Chart 패키지와 `index.yaml`을 만든다.
2. GitHub Pages 배포 Action이 해당 파일을 웹사이트에 게시한다.

이렇게 구성하면 `GITHUB_TOKEN`으로 생성된 브랜치 커밋이 별도의 Pages 빌드를 자동으로 발생시키는지에 의존하지 않아도 된다.

---

### GitHub Actions Workflow 등록하기

이제 작성한 Workflow를 GitHub Repository에 추가한다.

현재 디렉터리 구조를 확인한다.

```bash
tree -a -L 4
```

`tree` 명령어가 설치되어 있다면 다음과 같은 구조를 확인할 수 있다.

```text
helm-chart-repo/
├── .github/
│   └── workflows/
│       └── publish.yaml
│
├── charts/
│   └── myapp/
│       ├── Chart.yaml
│       ├── values.yaml
│       └── templates/
│
└── README.md
```

이제 변경 사항을 Git에 추가한다.

```bash
git add .github/workflows/publish.yaml
```

Chart 파일도 함께 추가할 수 있다.

```bash
git add charts/
```

커밋한다.

```bash
git commit -m "Configure Helm chart publishing"
```

원격 Repository에 Push한다.

```bash
git push origin main
```

이제 GitHub Actions에서 Workflow가 실행될 수 있다.

이번 Workflow는 `main` 브랜치의 `charts/` 또는 Workflow 파일 변경을 감지하도록 구성했다.

따라서 처음 Workflow를 등록할 때도 실행 조건에 부합한다.

---

### GitHub Actions 실행 결과 확인하기

GitHub Repository의 Actions 메뉴에서 다음 Workflow를 확인할 수 있다.

```text
Publish Helm Charts
```

Workflow를 선택하면 각 단계의 실행 상태가 표시된다.

예를 들어 다음과 같은 순서로 진행된다.

```text
Checkout Repository
        ↓
Install Helm
        ↓
Validate Helm Charts
        ↓
Configure Git
        ↓
Publish Helm Charts
        ↓
Checkout Published Charts
        ↓
Verify Published Files
        ↓
Upload GitHub Pages Artifact
        ↓
Deploy GitHub Pages
```

각 단계가 정상적으로 완료되었는지 확인한다.

특히 다음 세 단계는 중요하다.

**첫 번째는 Chart 검증이다.**

```text
Validate Helm Charts
```

이 단계에서는 Chart의 Lint 결과를 확인한다.

**두 번째는 Chart 게시이다.**

```text
Publish Helm Charts
```

이 단계에서는 Chart 패키징과 Repository Index 생성, GitHub Release 등의 작업을 확인한다.

**세 번째는 GitHub Pages 배포이다.**

```text
Deploy GitHub Pages
```

이 단계에서는 실제 정적 파일이 GitHub Pages에 게시되었는지 확인한다.

각 단계에서 오류가 발생한다면 해당 Step의 로그를 확인하여 원인을 분석할 수 있다.

---

### gh-pages 브랜치의 배포 결과 확인하기

Workflow가 정상적으로 완료되었다면 GitHub Repository에서 `gh-pages` 브랜치를 확인한다.

다음과 같은 파일이 추가되었을 수 있다.

```text
gh-pages/
├── index.html
├── .nojekyll
├── index.yaml
└── myapp-0.1.0.tgz
```

여기서 `myapp-0.1.0.tgz`는 Chart Releaser가 패키징한 Chart이다.

`index.yaml`은 Chart Repository의 메타데이터 파일이다.

이제 Index를 열어보자.

```yaml
apiVersion: v1

entries:
  myapp:
    - apiVersion: v2
      name: myapp
      version: 0.1.0

      digest: "<SHA256_DIGEST>"

      urls:
        - myapp-0.1.0.tgz
```

위 코드는 Index 구조를 설명하기 위한 예시이다.

실제 생성된 파일에는 Chart의 메타데이터와 생성 시각, Digest 등의 정보가 포함된다.

`packages_with_index: true`를 사용했으므로 동일한 Pages 경로에 존재하는 Chart 패키지를 상대 경로로 참조할 수 있다.

따라서 Repository URL이 다음과 같다면,

```text
https://<GITHUB_USERNAME>.github.io/helm-chart-repo/
```

Chart 패키지는 다음과 같은 주소에서 다운로드할 수 있다.

```text
https://<GITHUB_USERNAME>.github.io/helm-chart-repo/myapp-0.1.0.tgz
```

이 구조는 일반적인 HTTP 기반 Helm Chart Repository와 동일하다.

---

### GitHub Pages의 Repository Index 확인하기

이제 실제 공개된 GitHub Pages 사이트에 접근해보자.

먼저 브라우저에서 다음 주소를 확인한다.

```text
https://<GITHUB_USERNAME>.github.io/helm-chart-repo/
```

정상적으로 게시되었다면 앞서 작성한 `index.html`이 표시된다.

```text
Welcome to My Helm Chart Repository
```

하지만 Helm CLI가 사용하는 파일은 `index.html`이 아니다.

Helm CLI는 `index.yaml`을 요청한다.

따라서 다음 주소도 확인해야 한다.

```text
https://<GITHUB_USERNAME>.github.io/helm-chart-repo/index.yaml
```

HTTP 요청으로 확인하려면 다음 명령어를 사용한다.

```bash
curl -fsS \
  https://<GITHUB_USERNAME>.github.io/helm-chart-repo/index.yaml
```

정상적으로 응답한다면 Repository에 등록된 Chart 정보를 확인할 수 있다.

Chart 패키지 다운로드도 확인한다.

```bash
curl -I \
  https://<GITHUB_USERNAME>.github.io/helm-chart-repo/myapp-0.1.0.tgz
```

파일이 정상적으로 제공되고 있다면 HTTP 200 응답을 확인할 수 있다.

여기서 중요한 것은 **`index.yaml`이 정상적으로 게시되었더라도 Chart 패키지의 다운로드 URL이 올바르지 않으면 Helm 설치가 실패할 수 있다**는 사실이다.

따라서 Index와 Chart 패키지를 모두 확인해야 한다.

---

### GitHub Pages Repository를 Helm CLI에 등록하기

이제 공개된 GitHub Pages를 Helm Chart Repository로 등록한다.

다음 명령어를 사용한다.

```bash
helm repo add myrepo \
  https://<GITHUB_USERNAME>.github.io/helm-chart-repo/
```

`myrepo`는 로컬 Helm CLI에서 사용할 Repository 별칭이다.

Repository 등록에 성공했다면 다음 명령어로 확인한다.

```bash
helm repo list
```

출력 예시:

```text
NAME     URL
myrepo   https://<GITHUB_USERNAME>.github.io/helm-chart-repo/
```

여기서 중요한 점이 있다.

`helm repo add`는 Kubernetes에 Helm Chart를 설치하지 않는다.

단순히 Chart Repository를 Helm CLI에 등록하는 작업이다.

등록 이후에는 해당 Repository에 존재하는 Chart를 검색할 수 있다.

---

### Helm Repository Index 갱신하기

다음 명령어를 실행한다.

```bash
helm repo update myrepo
```

이 명령어는 GitHub Pages에서 최신 `index.yaml`을 다운로드하여 로컬 Repository Cache를 갱신한다.

```mermaid
sequenceDiagram
    participant User as 사용자
    participant Helm as Helm CLI
    participant Pages as GitHub Pages

    User->>Helm: helm repo update myrepo

    Helm->>Pages: GET /helm-chart-repo/index.yaml

    Pages-->>Helm: 최신 index.yaml

    Helm->>Helm: 로컬 Repository Cache 갱신

    Helm-->>User: Update Complete
```

이 과정에서 모든 Chart 패키지가 다운로드되는 것은 아니다.

Repository 검색에 필요한 메타데이터를 갱신하는 작업이다.

따라서 새로운 Chart를 GitHub Pages에 게시한 이후 Helm CLI에서 검색되지 않는다면 먼저 `helm repo update`를 확인해야 한다.

---

### Helm Repository에서 Chart 검색하기

이제 등록된 Repository의 Chart 목록을 검색해보자.

```bash
helm search repo myrepo
```

출력 예시:

```text
NAME          CHART VERSION   APP VERSION   DESCRIPTION
myrepo/myapp  0.1.0           1.0.0         My Kubernetes application
```

실제 출력은 Chart의 `Chart.yaml`에 정의된 메타데이터에 따라 달라진다.

여러 Chart가 등록되어 있다면 다음과 같이 표시될 수 있다.

```text
NAME                         CHART VERSION
myrepo/myapp                 0.1.0
myrepo/hello-world           0.1.0
myrepo/payment-service       1.0.0
myrepo/notification-service  1.0.0
```

특정 Chart만 검색할 수도 있다.

```bash
helm search repo myrepo/myapp
```

여러 버전을 확인하려면 다음 옵션을 사용한다.

```bash
helm search repo myrepo/myapp \
  --versions
```

이 명령어는 해당 Chart의 버전별 정보를 확인한다.

---

### GitHub Pages에서 Chart 다운로드하기

이제 공개된 Helm Repository에서 Chart 패키지를 다운로드해보자.

다음 명령어를 실행한다.

```bash
helm pull myrepo/myapp \
  --version 0.1.0
```

Helm은 Repository Index를 확인하고 해당 버전의 Chart 패키지를 다운로드한다.

정상적으로 다운로드되었다면 다음 파일이 생성될 수 있다.

```text
myapp-0.1.0.tgz
```

Chart 패키지의 내부 파일도 확인할 수 있다.

```bash
tar -tzf myapp-0.1.0.tgz
```

출력 예시:

```text
myapp/Chart.yaml
myapp/values.yaml
myapp/templates/pod.yaml
myapp/templates/service.yaml
```

이렇게 하면 GitHub Pages에 게시된 Chart가 정상적으로 다운로드되는지 확인할 수 있다.

---

### GitHub Pages의 Chart를 Kubernetes에 설치하기

이제 최종적으로 Kubernetes 클러스터에 Chart를 설치해보자.

먼저 Kubernetes 연결 상태를 확인한다.

```bash
kubectl get nodes
```

정상적으로 Node가 조회된다면 Chart를 설치할 수 있다.

다음 명령어를 실행한다.

```bash
helm install myapp3 myrepo/myapp \
  --namespace helm-pages-lab \
  --create-namespace \
  --version 0.1.0
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 역할 |
|---|---|
| `helm install` | 새로운 Release 설치 |
| `myapp3` | Release 이름 |
| `myrepo/myapp` | 설치할 Chart |
| `--namespace` | 설치할 Kubernetes Namespace |
| `--create-namespace` | Namespace가 없으면 생성 |
| `--version` | Chart Version 지정 |

이 명령어는 GitHub Pages에서 Chart를 다운로드한 뒤 Kubernetes에 설치한다.

```mermaid
sequenceDiagram
    participant User as 사용자
    participant Helm as Helm CLI
    participant Pages as GitHub Pages
    participant K8s as Kubernetes

    User->>Helm: helm install myapp3 myrepo/myapp

    Helm->>Helm: Repository Index 조회

    Helm->>Pages: Chart 패키지 다운로드 요청

    Pages-->>Helm: myapp-0.1.0.tgz

    Helm->>Helm: Chart 로딩

    Helm->>Helm: Values와 Template 렌더링

    Helm->>K8s: Kubernetes Manifest 적용

    K8s-->>Helm: 리소스 생성 결과
```

설치가 완료되었다면 Release 목록을 확인한다.

```bash
helm list \
  -n helm-pages-lab
```

출력 예시:

```text
NAME     NAMESPACE        REVISION   STATUS     CHART
myapp3   helm-pages-lab   1          deployed   myapp-0.1.0
```

이제 Kubernetes 리소스를 조회한다.

```bash
kubectl get pods,services \
  -n helm-pages-lab
```

정상적으로 설치되었다면 Chart에서 정의한 Pod 또는 Deployment와 Service를 확인할 수 있다.

이때 Helm Release 이름인 `myapp3`와 Kubernetes Pod 이름이 반드시 같아야 하는 것은 아니다.

Pod 이름은 Chart Template이 어떻게 작성되어 있는지에 따라 달라진다.

예를 들어 다음과 같이 작성했다면,

```yaml
metadata:
  name: {{ .Values.app.name }}
```

Pod 이름은 Values의 `app.name`을 사용한다.

반면 다음과 같이 작성했다면,

```yaml
metadata:
  name: {{ .Release.Name }}-pod
```

Pod 이름은 Release 이름을 기반으로 생성된다.

따라서 실제 리소스 이름을 확인하려면 Chart의 Template을 살펴봐야 한다.

---

### Pull Request를 이용한 Chart 배포

지금까지는 `main` 브랜치에 직접 Chart를 추가하는 방식으로 설명했다.

하지만 실제 협업 환경에서는 Pull Request를 사용하는 것이 적절하다.

예를 들어 새로운 Chart를 추가한다고 가정하자.

먼저 별도의 브랜치를 생성한다.

```bash
git switch -c feature/add-hello-world-chart
```

이제 새로운 Chart를 추가한다.

```bash
helm create charts/hello-world
```

Chart를 검사한다.

```bash
helm lint charts/hello-world
```

문제가 없다면 변경 사항을 커밋한다.

```bash
git add charts/hello-world
```

```bash
git commit -m "Add hello-world Helm chart"
```

원격 Repository에 Push한다.

```bash
git push -u origin feature/add-hello-world-chart
```

이제 GitHub에서 Pull Request를 생성한다.

Pull Request를 통해 다음 항목들을 확인할 수 있다.

- 새로운 Chart의 메타데이터
- Kubernetes 리소스 정의
- Values 기본 설정
- Chart Version
- 의존성 Chart
- 배포 관련 설정 변경

검토가 완료되면 Pull Request를 `main`에 Merge한다.

그러면 `main` 브랜치에 변경 사항이 반영된다.

GitHub Actions는 해당 변경을 감지하고 Chart 배포 과정을 실행한다.

```mermaid
flowchart TD
    A["Feature Branch"] --> B["Chart 추가 또는 수정"]

    B --> C["Pull Request"]

    C --> D["코드 리뷰"]

    D --> E["main Merge"]

    E --> F["GitHub Actions"]

    F --> G["Chart Lint"]

    G --> H["Chart Release"]

    H --> I["GitHub Pages"]

    I --> J["Helm Repository"]
```

이렇게 하면 Chart 변경을 검토한 뒤 배포할 수 있다.

단, 이번 Workflow의 Lint 검사는 `main`에 Merge된 후 실행된다.

Pull Request 단계에서 미리 Chart 오류를 차단하려면 별도의 PR 검증 Workflow를 구성하는 것이 좋다.

---

### Chart Version을 변경했을 때 발생하는 동작

이미 `myapp` Chart Version 0.1.0을 배포했다고 가정하자.

이후 Chart의 내용을 수정하여 새로운 버전을 배포하고 싶다면 `Chart.yaml`의 버전을 변경한다.

기존 설정:

```yaml
version: 0.1.0
```

변경된 설정:

```yaml
version: 0.2.0
```

이제 새로운 Chart Version을 커밋하고 `main`에 Merge한다.

GitHub Actions가 정상적으로 실행되면 새로운 패키지를 생성할 수 있다.

```text
myapp-0.2.0.tgz
```

Repository에서는 다음과 같은 버전들을 관리하게 된다.

```text
myapp
├── 0.2.0
└── 0.1.0
```

사용자는 필요한 버전을 선택하여 설치할 수 있다.

```bash
helm install myapp-old myrepo/myapp \
  --version 0.1.0
```

```bash
helm install myapp-new myrepo/myapp \
  --version 0.2.0
```

이러한 기능은 버전별 배포와 변경 이력 관리에 유용하다.

다만 주의할 점이 있다.

**이미 배포한 Chart Version의 내용을 수정하면서 같은 버전으로 다시 배포하는 것은 피하는 것이 좋다.**

동일한 Chart Version이 서로 다른 파일 내용을 의미하면 배포 재현성이 떨어질 수 있기 때문이다.

따라서 Chart에 변경이 발생했다면 새로운 Chart Version을 사용하는 정책이 적절하다.

---

### Chart Version과 Release Revision은 다르다

Helm에서는 Chart Version과 Release Revision을 구분한다.

예를 들어 다음과 같은 배포 이력이 있다고 가정하자.

| 작업 | Chart Version | Release Revision |
|---|---|---:|
| 최초 설치 | 0.1.0 | 1 |
| Values 변경 | 0.1.0 | 2 |
| 새로운 Chart 설치 | 0.2.0 | 3 |
| 이전 설정으로 Rollback | 0.1.0 | 4 |

Chart Version은 Helm Chart 패키지 자체의 버전이다.

Release Revision은 특정 Kubernetes 환경에 설치된 Release의 변경 이력이다.

따라서 GitHub Pages의 Chart Repository에서 관리하는 버전과 Kubernetes에서 Helm이 관리하는 Revision은 서로 다른 개념이다.

GitHub Pages는 Chart 패키지의 버전을 제공한다.

Helm Release는 실제 설치 및 변경 이력을 관리한다.

이 차이를 이해하면 배포 과정에서 어떤 버전이 사용되었는지 정확하게 추적할 수 있다.

---

### GitHub Pages 기반 Chart Repository에서 자주 발생하는 문제

#### 1. gh-pages 브랜치를 생성했지만 웹사이트가 열리지 않는 경우

먼저 GitHub Pages 설정을 확인한다.

이번 Workflow에서는 다음 설정을 사용해야 한다.

```text
Settings
  → Pages
  → Build and deployment
  → Source: GitHub Actions
```

다음으로 GitHub Actions의 Pages 배포 작업이 정상적으로 완료되었는지 확인한다.

```text
Deploy GitHub Pages
```

이 단계가 실패했다면 GitHub Pages에 파일이 게시되지 않았을 수 있다.

특히 브랜치를 생성했다는 사실만으로 사이트가 반드시 활성화되었다고 판단해서는 안 된다.

#### 2. GitHub Actions에서 Permission 오류가 발생하는 경우

다음 설정을 확인한다.

```yaml
permissions:
  contents: write
  pages: write
  id-token: write
```

또한 Repository 또는 조직의 GitHub Actions 권한 정책을 확인해야 한다.

특히 Chart Releaser가 GitHub Release를 생성하거나 `gh-pages` 브랜치를 갱신하려면 쓰기 권한이 필요하다.

#### 3. Chart Releaser가 Chart를 게시하지 않는 경우

Chart Version을 변경하지 않았을 수 있다.

예를 들어 기존 Chart와 변경된 Chart가 모두 다음 버전을 사용한다고 가정하자.

```yaml
version: 0.1.0
```

Chart Releaser는 기존에 게시된 버전과 충돌할 수 있다.

따라서 새로운 변경을 게시하려면 Chart Version을 증가시키는 것이 좋다.

```yaml
version: 0.1.1
```

이후 다시 커밋하고 배포한다.

#### 4. index.yaml은 있지만 Chart가 다운로드되지 않는 경우

먼저 `index.yaml`의 `urls` 항목을 확인한다.

```yaml
urls:
  - myapp-0.1.0.tgz
```

이 URL이 실제 Chart 패키지 위치와 일치해야 한다.

다음 주소에서 다운로드할 수 있는지 확인한다.

```bash
curl -I \
  https://<GITHUB_USERNAME>.github.io/helm-chart-repo/myapp-0.1.0.tgz
```

HTTP 404가 발생한다면 패키지가 게시되지 않았거나 URL이 잘못되었을 수 있다.

#### 5. Chart가 GitHub Pages에 게시되었지만 Helm 검색에 표시되지 않는 경우

Helm CLI의 Repository Cache가 오래된 상태일 수 있다.

다음 명령어를 실행한다.

```bash
helm repo update myrepo
```

이후 다시 검색한다.

```bash
helm search repo myrepo --versions
```

그래도 검색되지 않는다면 GitHub Pages에서 제공하는 `index.yaml`에 해당 Chart가 포함되어 있는지 확인한다.

#### 6. GitHub Actions는 성공했지만 Kubernetes 설치에 실패하는 경우

Chart Repository와 Kubernetes 배포는 서로 다른 단계이다.

Chart를 정상적으로 다운로드했다는 사실만으로 Kubernetes에서 실행 가능한 Chart라고 보장할 수는 없다.

먼저 Chart의 Template을 확인한다.

```bash
helm template test-release myrepo/myapp \
  --version 0.1.0
```

이후 Kubernetes에 설치할 때 발생하는 오류를 확인한다.

예를 들어 다음과 같은 문제가 발생할 수 있다.

- Kubernetes API 버전 호환성
- 컨테이너 이미지 다운로드 실패
- Service Selector와 Pod Label 불일치
- Pod 리소스 부족
- PVC 생성 실패
- 기존 Kubernetes 리소스와 이름 충돌

따라서 Chart 다운로드 성공과 Kubernetes 실행 성공을 구분해서 검증해야 한다.

---

### GitHub Pages와 ChartMuseum의 구조 비교

지금까지 두 종류의 Helm Chart Repository를 구축했다.

첫 번째는 ChartMuseum이다.

ChartMuseum은 Helm Chart Repository 서버를 직접 실행하는 방식이다.

두 번째는 GitHub Pages이다.

GitHub Pages는 GitHub Repository와 GitHub Actions를 이용하여 정적 Chart Repository를 구성하는 방식이다.

전체 구조를 비교해보자.

```mermaid
flowchart TD
    A["Helm Chart Source"] --> B["ChartMuseum 방식"]
    A --> C["GitHub Pages 방식"]

    B --> D["Chart 업로드 API"]
    D --> E["ChartMuseum Server"]
    E --> F["Storage Backend"]

    C --> G["Git Push"]
    G --> H["GitHub Actions"]
    H --> I["GitHub Pages"]

    F --> J["Helm CLI"]
    I --> J

    J --> K["Kubernetes Cluster"]
```

두 방식의 특징은 다음과 같다.

| 비교 항목 | ChartMuseum | GitHub Pages |
|---|---|---|
| Repository 서버 | 직접 운영 | GitHub에서 제공 |
| Chart 업로드 | HTTP API | GitHub Actions |
| Index 생성 | 동적 관리 | 자동화 Workflow |
| 저장소 | 로컬, S3, Blob Storage 등 | GitHub Release 및 Pages |
| 업로드 인증 | ChartMuseum 설정 | GitHub 권한 |
| 내부망 운영 | 가능 | 별도 제약 고려 필요 |
| 공개 Chart 제공 | 가능 | 적합 |
| 운영 복잡성 | 서버 운영 필요 | 상대적으로 낮음 |
| Chart 삭제 | API 지원 | GitHub 파일 및 Release 관리 |
| CI/CD 연동 | API 기반 | GitHub Actions 기반 |

ChartMuseum은 내부망에서 직접 운영해야 하거나 Chart를 HTTP API로 업로드해야 하는 환경에 적합하다.

GitHub Pages는 공개 Chart를 간단하게 제공하고 싶거나 GitHub 중심의 개발 환경을 사용하는 경우에 유용하다.

반면 이미 OCI Registry를 운영하고 있다면 해당 Registry에서 Helm Chart를 관리하는 방식도 고려할 수 있다.

---

### GitHub Pages 기반 Helm Repository의 실무 활용 아이디어 12가지

GitHub Pages를 이용한 Chart Repository는 단순히 Helm Chart를 공개하는 용도에만 사용할 필요가 없다.

GitHub Actions와 결합하면 여러 형태의 배포 자동화를 구성할 수 있다.

#### 1. 공통 Helm Chart Repository 구축

여러 Spring Boot 서비스가 사용하는 공통 Deployment 및 Service 구조를 Chart로 정의한다.

예를 들어 다음과 같은 Chart를 만들 수 있다.

```text
charts/
└── spring-boot-common/
    ├── Chart.yaml
    ├── values.yaml
    └── templates/
        ├── deployment.yaml
        ├── service.yaml
        ├── configmap.yaml
        └── hpa.yaml
```

이를 이용하면 서비스마다 동일한 Kubernetes 설정을 반복해서 작성할 필요가 줄어든다.

#### 2. 환경별 Values 표준화

Chart는 공통으로 유지하고 환경별 Values를 분리한다.

```text
values/
├── development.yaml
├── staging.yaml
└── production.yaml
```

개발 환경에서는 Replica를 1개로 사용하고, 운영 환경에서는 3개로 사용할 수 있다.

```yaml
replicaCount: 3
```

이렇게 하면 Kubernetes 리소스의 구조와 환경별 설정을 분리할 수 있다.

#### 3. Chart Version과 애플리케이션 버전 구분

Chart Version은 배포 구조의 변경을 관리한다.

App Version은 실제 애플리케이션의 버전을 설명한다.

두 버전을 구분하면 Kubernetes 설정 변경과 애플리케이션 변경을 독립적으로 추적하기 쉬워진다.

#### 4. Pull Request에서 Chart 자동 검증

Chart를 `main`에 Merge하기 전에 Lint를 수행한다.

또한 `helm template`으로 생성된 Kubernetes Manifest를 검토할 수 있다.

이를 통해 문법 오류와 기본적인 Template 문제를 사전에 확인할 수 있다.

#### 5. Chart 패키지 불변성 유지

동일한 Chart Version은 동일한 패키지를 의미하도록 관리한다.

기존 패키지를 수정하지 않고 새로운 버전을 생성한다.

이는 배포 재현성과 변경 이력 추적에 도움이 된다.

#### 6. GitHub Release와 Chart Version 연결

Chart Releaser를 통해 Chart Version에 대응하는 GitHub Release를 생성한다.

이렇게 하면 Chart의 릴리스 이력과 패키지를 GitHub에서 함께 관리할 수 있다.

#### 7. Chart Repository의 자동 배포

Chart가 `main`에 Merge되면 GitHub Actions가 자동으로 Chart를 패키징하고 게시하도록 구성한다.

개발자가 수동으로 `helm package`와 `helm repo index`를 반복하지 않아도 된다.

#### 8. 여러 Kubernetes 클러스터에서 Chart 재사용

동일한 Chart Repository를 개발, 스테이징, 운영 클러스터에서 사용할 수 있다.

예를 들어 다음과 같이 구성할 수 있다.

```text
GitHub Pages Helm Repository
           │
           ├── Development Cluster
           │
           ├── Staging Cluster
           │
           └── Production Cluster
```

이때 각 클러스터는 필요한 Values를 별도로 지정한다.

#### 9. Chart Template의 변경 영향도 분석

Chart Version을 올리기 전에 기존 Manifest와 새로운 Manifest를 비교한다.

이를 통해 Deployment, Service, ConfigMap 등의 변경 사항을 확인할 수 있다.

이러한 검증은 Kubernetes에 예상하지 못한 리소스 변경이 발생하는 상황을 줄이는 데 도움이 된다.

#### 10. Chart 보안 검증 추가

Helm Chart에는 컨테이너 이미지나 Kubernetes SecurityContext 등의 설정이 포함될 수 있다.

따라서 Chart를 게시하기 전에 보안 정책에 적합한지 검사하는 과정을 추가할 수 있다.

예를 들어 다음 항목을 확인할 수 있다.

- Privileged Container 사용 여부
- Root 사용자 실행 여부
- Resource Limits 설정
- 이미지 버전 고정 여부
- Service 외부 노출 여부

#### 11. Chart Dependency 관리 자동화

Chart가 다른 Chart에 의존한다면 `Chart.yaml`의 `dependencies`를 관리해야 한다.

CI/CD에서 `helm dependency build`를 수행하여 필요한 의존성을 준비할 수 있다.

또한 `Chart.lock`을 함께 관리하여 의존성 버전의 재현성을 높일 수 있다.

#### 12. GitHub Pages와 OCI Registry 병행 운영

전통적인 Helm Chart Repository를 지원하기 위해 GitHub Pages를 유지하면서 OCI Registry에도 Chart를 게시할 수 있다.

예를 들어 GitHub Pages와 GitHub Container Registry를 함께 사용할 수 있다.

```text
Helm Chart Source
       │
       ▼
GitHub Actions
       │
       ├── GitHub Pages
       │   └── HTTP Chart Repository
       │
       └── OCI Registry
           └── OCI Helm Artifacts
```

이러한 구성은 기존 HTTP Chart Repository 사용자와 OCI Registry 사용자를 동시에 지원해야 하는 경우 유용하다.

---

### 전체 실습 명령어 정리

이번에 수행한 과정을 명령어 중심으로 정리해보자.

#### 1. GitHub Repository Clone

```bash
git clone \
  https://github.com/<GITHUB_USERNAME>/helm-chart-repo.git
```

#### 2. Repository 디렉터리 이동

```bash
cd helm-chart-repo
```

#### 3. gh-pages Orphan 브랜치 생성

```bash
git switch --orphan gh-pages
```

#### 4. index.html 작성

```bash
cat > index.html <<'EOF'
<!DOCTYPE html>
<html lang="ko">
<head>
    <meta charset="UTF-8">
    <title>Helm Chart Repository</title>
</head>
<body>
    <h1>Welcome to My Helm Chart Repository</h1>
    <p>Helm Charts for Kubernetes Applications</p>
</body>
</html>
EOF
```

#### 5. Jekyll 처리 제외 파일 생성

```bash
touch .nojekyll
```

#### 6. gh-pages 커밋

```bash
git add index.html .nojekyll
```

```bash
git commit -m "Initialize GitHub Pages"
```

#### 7. gh-pages Push

```bash
git push -u origin gh-pages
```

#### 8. main 브랜치로 이동

```bash
git switch main
```

#### 9. Chart 디렉터리 생성

```bash
mkdir -p charts
```

#### 10. 기존 Chart 복사

```bash
cp -R ../myapp ./charts/myapp
```

위 명령어는 기존 `myapp` Chart가 상위 디렉터리에 존재하는 경우의 예시이다.

#### 11. Chart 검사

```bash
helm lint charts/myapp
```

#### 12. GitHub Actions 디렉터리 생성

```bash
mkdir -p .github/workflows
```

#### 13. Publish Workflow 작성

다음 파일을 작성한다.

```text
.github/workflows/publish.yaml
```

앞에서 설명한 전체 Workflow를 저장한다.

#### 14. GitHub Repository에 변경 사항 추가

```bash
git add charts/ .github/workflows/
```

#### 15. 커밋 생성

```bash
git commit -m "Add Helm charts and publishing workflow"
```

#### 16. main 브랜치 Push

```bash
git push origin main
```

#### 17. GitHub Pages 설정

GitHub Repository에서 다음 설정을 확인한다.

```text
Settings
  → Pages
  → Build and deployment
  → Source: GitHub Actions
```

#### 18. GitHub Actions 배포 확인

다음 Workflow의 성공 여부를 확인한다.

```text
Publish Helm Charts
```

#### 19. GitHub Pages Index 확인

```bash
curl -fsS \
  https://<GITHUB_USERNAME>.github.io/helm-chart-repo/index.yaml
```

#### 20. Helm Repository 등록

```bash
helm repo add myrepo \
  https://<GITHUB_USERNAME>.github.io/helm-chart-repo/
```

#### 21. Repository Index 갱신

```bash
helm repo update myrepo
```

#### 22. Chart 검색

```bash
helm search repo myrepo
```

#### 23. Chart Version 확인

```bash
helm search repo myrepo/myapp \
  --versions
```

#### 24. Chart 다운로드

```bash
helm pull myrepo/myapp \
  --version 0.1.0
```

#### 25. Kubernetes에 Chart 설치

```bash
helm install myapp3 myrepo/myapp \
  --namespace helm-pages-lab \
  --create-namespace \
  --version 0.1.0
```

#### 26. Helm Release 확인

```bash
helm list \
  -n helm-pages-lab
```

#### 27. Kubernetes 리소스 확인

```bash
kubectl get pods,services \
  -n helm-pages-lab
```

#### 28. 설치한 Release 삭제

```bash
helm uninstall myapp3 \
  -n helm-pages-lab
```

이렇게 하면 GitHub Repository 생성부터 Helm Chart 자동 게시와 Kubernetes 설치까지 전체 과정을 확인할 수 있다.

---

### 정리

GitHub Pages는 GitHub Repository의 파일을 정적 웹사이트로 제공하는 서비스이다.

이러한 기능을 활용하면 별도의 Chart Repository 서버를 직접 운영하지 않고도 공개 Helm Chart Repository를 구축할 수 있다.

전통적인 Helm Chart Repository는 다음 파일을 중심으로 구성된다.

```text
Helm Chart Repository
├── index.yaml
├── myapp-0.1.0.tgz
└── hello-world-0.1.0.tgz
```

`index.yaml`은 Repository에 등록된 Chart의 이름과 버전, Digest, 다운로드 URL 등의 정보를 관리한다.

Chart 패키지는 실제 Kubernetes 애플리케이션 배포에 필요한 리소스와 설정을 포함한다.

이번에는 GitHub Repository를 다음 두 브랜치로 구분했다.

```text
main
gh-pages
```

`main`은 Helm Chart의 소스 코드와 GitHub Actions Workflow를 관리한다.

`gh-pages`는 Chart Repository의 배포 산출물을 관리한다.

이 과정에서 Orphan 브랜치를 사용하면 기존 `main` 브랜치의 커밋 이력과 분리된 `gh-pages`를 생성할 수 있다.

```bash
git switch --orphan gh-pages
```

또한 GitHub Actions를 활용하여 Chart 배포 과정을 자동화했다.

대표적인 처리 과정은 다음과 같다.

```text
Helm Chart 변경
       ↓
Git Push
       ↓
GitHub Actions 실행
       ↓
Helm Lint
       ↓
Helm Package
       ↓
index.yaml 생성
       ↓
gh-pages 갱신
       ↓
GitHub Pages 배포
```

이를 위해 Helm 프로젝트의 Chart Releaser Action을 사용했다.

```yaml
- name: Publish Helm Charts
  uses: helm/chart-releaser-action@v1.7.0
  with:
    charts_dir: charts
    pages_branch: gh-pages
    packages_with_index: true
  env:
    CR_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

이 Action은 Chart 소스를 확인하고 패키징하여 Repository Index를 갱신하는 작업을 수행한다.

`packages_with_index: true`를 사용하면 Chart 패키지도 `gh-pages`에 함께 게시할 수 있다.

이후 GitHub Pages 배포 Action을 사용하여 실제 웹사이트에 파일을 게시한다.

GitHub Pages가 정상적으로 제공되면 Helm CLI에서 Repository를 등록할 수 있다.

```bash
helm repo add myrepo \
  https://<GITHUB_USERNAME>.github.io/helm-chart-repo/
```

그다음 Repository 정보를 갱신한다.

```bash
helm repo update myrepo
```

Chart를 검색한다.

```bash
helm search repo myrepo
```

원하는 Chart를 다운로드할 수도 있다.

```bash
helm pull myrepo/myapp \
  --version 0.1.0
```

마지막으로 Kubernetes 클러스터에 설치한다.

```bash
helm install myapp3 myrepo/myapp \
  --version 0.1.0
```

이러한 과정을 통해 GitHub에서 관리하는 Helm Chart를 외부 사용자와 배포 시스템이 재사용할 수 있다.

ChartMuseum과 비교했을 때 GitHub Pages는 별도의 서버 운영 없이 공개 Chart Repository를 구축할 수 있다는 장점이 있다.

반면 Chart 업로드 API나 세밀한 인증 정책, 내부망 전용 운영이 필요하다면 ChartMuseum 또는 다른 전용 저장소가 더 적합할 수 있다.

또한 현재는 OCI Registry를 이용하여 Helm Chart를 관리하는 방식도 지원된다.

따라서 실제 운영 환경에서는 조직의 배포 구조와 저장소 운영 정책에 따라 적절한 방식을 선택해야 한다.

**GitHub Pages 기반 Helm Repository의 핵심은 Chart 소스 관리와 배포 자동화를 GitHub에 통합하여, 개발자가 Chart를 변경하면 검증과 패키징, Repository 게시까지 일관된 과정으로 수행할 수 있다는 점이다.**

이러한 구조를 이해하면 단순히 Helm Chart를 설치하는 수준을 넘어, 여러 Kubernetes 환경에서 사용할 공통 Chart를 직접 개발하고 배포하는 체계까지 구성할 수 있다.

#### 한 줄 요약

> GitHub Pages를 이용하면 별도의 서버 없이 공개 Helm Chart Repository를 구축할 수 있다. `main` 브랜치에서 Chart 소스를 관리하고, GitHub Actions로 Chart 검사와 패키징, `index.yaml` 생성을 자동화한 뒤 `gh-pages`의 결과물을 GitHub Pages에 게시한다. 이후 사용자는 `helm repo add`, `helm repo update`, `helm search repo`, `helm pull`, `helm install`을 통해 공개된 Chart를 검색하고 Kubernetes에 설치할 수 있다.
