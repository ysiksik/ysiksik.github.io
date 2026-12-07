---
layout: post
bigtitle: 'Helm'
subtitle: Ch 3. Helm 차트 실습 
date: '2026-12-07 00:00:10 +0900'
categories:
    - for-backend-developers-kubernetes
comments: true
---

# Ch 3. Helm 차트 실습

# Ch 3. Helm 차트 실습
* toc
{:toc}

---

## 01. Helm 차트 구조

### Helm Chart 구조 완벽 이해: Chart.yaml, values.yaml, templates, charts, crds와 의존성 관리

Helm은 Kubernetes 애플리케이션을 설치하고 관리하기 위한 패키지 관리자이다.

Kubernetes에서 애플리케이션을 실행하려면 Deployment, Service, ConfigMap, Secret 등 다양한 리소스가 필요하다.

예를 들어 Spring Boot 기반의 웹 서비스를 Kubernetes에 배포한다고 가정하자.

애플리케이션을 실행하기 위한 Deployment가 필요하고, 다른 애플리케이션이 접근할 수 있도록 Service도 생성해야 한다.

환경 설정을 관리하기 위한 ConfigMap과 인증 정보를 저장하기 위한 Secret이 필요할 수도 있다.

```text
Spring Boot Application
│
├── Deployment
│   └── Spring Boot Pod
│
├── Service
│   └── ClusterIP
│
├── ConfigMap
│   └── 애플리케이션 설정
│
└── Secret
    └── 인증 정보
```

이러한 Kubernetes 리소스를 각각 YAML 파일로 작성하고 관리할 수도 있다.

하지만 서비스가 많아지고 개발·스테이징·운영 환경마다 설정이 달라지면 YAML 파일을 관리하는 작업이 복잡해진다.

Helm은 이러한 문제를 해결하기 위해 **Kubernetes 리소스와 그 리소스를 생성하기 위한 설정을 하나의 패키지로 관리하는 방식**을 제공한다.

이 패키지를 **Helm Chart**라고 한다.

Helm Chart는 단순히 여러 Kubernetes YAML 파일을 압축해 놓은 것이 아니다.

Kubernetes Manifest를 생성하는 Template과 설정값, 의존성 정보, 메타데이터 등을 정해진 구조로 구성한 패키지이다.

이러한 구조 덕분에 동일한 Chart를 사용하면서 환경에 따라 서로 다른 Kubernetes 리소스를 생성할 수 있다.

이번에는 Helm Chart가 어떤 파일과 디렉터리로 이루어져 있으며, 각각 어떤 역할을 수행하는지 살펴보자.

---

### Helm Chart란?

Helm Chart는 Kubernetes 애플리케이션을 배포하기 위한 리소스 정의와 설정을 묶어 놓은 패키지이다.

일반적으로 Chart에는 다음과 같은 정보가 포함된다.

- Chart의 이름과 버전
- Kubernetes 리소스를 생성하기 위한 Template
- Template에서 사용할 기본 설정값
- 함께 설치할 의존성 Chart
- Custom Resource Definition
- 설치 및 사용 방법에 대한 설명

예를 들어 WordPress Chart가 있다고 가정하자.

WordPress는 웹 애플리케이션이므로 Deployment와 Service가 필요하다.

또한 MariaDB를 함께 사용한다면 데이터베이스에 필요한 Kubernetes 리소스도 생성해야 한다.

이러한 구성을 Helm Chart 하나로 정의할 수 있다.

```mermaid
flowchart TD
    A["WordPress Helm Chart"] --> B["Chart.yaml"]
    A --> C["values.yaml"]
    A --> D["templates/"]
    A --> E["charts/"]

    B --> F["Chart 정보 및 의존성 정의"]
    C --> G["기본 설정값"]
    D --> H["WordPress Kubernetes 리소스"]
    E --> I["MariaDB 등 의존성 Chart"]

    F --> J["Helm"]
    G --> J
    H --> J
    I --> J

    J --> K["Kubernetes Manifest 생성"]
```

Helm은 Chart에 정의된 정보를 읽고 Kubernetes에 필요한 리소스를 생성한다.

이때 사용자가 설정값을 변경하면 동일한 Chart로도 다른 배포 구성을 만들 수 있다.

따라서 Chart는 **Kubernetes 애플리케이션을 재사용 가능한 형태로 정의한 패키지**라고 이해할 수 있다.

---

### Helm Chart는 왜 사용하는가?

Helm Chart를 사용하는 이유는 단순히 Kubernetes YAML 파일을 하나의 디렉터리에 모으기 위해서가 아니다.

핵심은 **애플리케이션의 Kubernetes 리소스 구조와 환경별 설정을 분리하기 위해서**이다.

예를 들어 Spring Boot 애플리케이션을 다음 세 가지 환경에 배포한다고 가정하자.

| 환경 | Replica | CPU Requests | Memory Requests |
|---|---:|---:|---:|
| Development | 1 | 100m | 256Mi |
| Staging | 2 | 250m | 512Mi |
| Production | 3 | 500m | 1Gi |

세 환경에서는 기본적으로 동일한 Deployment 구조를 사용할 수 있다.

하지만 Replica 수량과 리소스 설정이 서로 다르다.

이러한 경우 환경마다 Deployment YAML 전체를 복사하여 관리할 수도 있다.

```text
development/
└── deployment.yaml

staging/
└── deployment.yaml

production/
└── deployment.yaml
```

하지만 이 방식은 공통 설정이 변경될 때 모든 파일을 수정해야 한다는 단점이 있다.

Helm은 Template을 공통으로 사용하고 환경별 Values만 변경하도록 구성할 수 있다.

```text
spring-boot-chart/
├── Chart.yaml
├── values.yaml
├── templates/
│   ├── deployment.yaml
│   └── service.yaml
│
└── environments/
    ├── values-dev.yaml
    ├── values-staging.yaml
    └── values-prod.yaml
```

여기서 `environments/`는 사용자가 프로젝트를 관리하기 위해 추가한 디렉터리이며 Helm의 필수 디렉터리는 아니다.

각 환경의 설정 파일을 Chart 설치 시 전달하면 동일한 Template을 재사용할 수 있다.

```bash
helm install backend-dev ./spring-boot-chart \
  -f ./spring-boot-chart/environments/values-dev.yaml
```

```bash
helm install backend-prod ./spring-boot-chart \
  -f ./spring-boot-chart/environments/values-prod.yaml
```

이러한 방식으로 Kubernetes Manifest의 중복을 줄이고 배포 구성을 표준화할 수 있다.

---

### Helm Chart 다운로드하기

Helm Chart의 내부 구조를 이해하는 가장 쉬운 방법은 실제 공개 Chart를 다운로드하여 확인하는 것이다.

Helm은 Repository에 저장된 Chart를 다운로드하기 위한 `helm pull` 명령어를 제공한다.

기본 문법은 다음과 같다.

```bash
helm pull CHART
```

예를 들어 Bitnami Repository가 등록되어 있다면 다음과 같이 WordPress Chart를 다운로드할 수 있다.

```bash
helm pull bitnami/wordpress
```

이 명령어는 Bitnami Repository에서 WordPress Chart 패키지를 다운로드한다.

정상적으로 다운로드되었다면 다음과 같은 파일이 생성된다.

```text
wordpress-<chart-version>.tgz
```

파일 이름은 Chart 이름과 Chart Version을 조합하여 생성된다.

여기서 `tgz`는 일반적으로 gzip으로 압축된 tar 파일이다.

Helm Chart는 이러한 형태로 패키징하여 Repository나 OCI Registry에 배포할 수 있다.

#### OCI Registry에서 Chart 다운로드하기

현재 Helm은 OCI Registry에 저장된 Chart도 지원한다.

예를 들어 Bitnami WordPress Chart를 다음과 같이 참조할 수 있다.

```bash
helm pull \
  oci://registry-1.docker.io/bitnamicharts/wordpress
```

위 명령어는 Chart 패키지를 다운로드하는 작업이다.

컨테이너 이미지를 다운로드하거나 Kubernetes 클러스터에 애플리케이션을 설치하는 작업은 수행하지 않는다.

따라서 Chart의 내부 구조만 확인하고 싶을 때 유용하다.

#### 특정 Chart 버전 다운로드하기

Chart Repository에는 동일한 이름의 여러 Chart Version이 저장될 수 있다.

이때 `--version` 옵션을 사용하면 원하는 버전을 지정할 수 있다.

```bash
helm pull bitnami/wordpress \
  --version 13.2.2
```

여기서 `13.2.2`는 Chart Version을 지정한 예시이다.

실제로 다운로드할 수 있는 버전은 Repository에 등록된 버전에 따라 달라진다.

OCI Registry 방식에서도 버전을 지정할 수 있다.

```bash
helm pull \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  --version <chart-version>
```

운영 환경에서는 최신 버전을 무조건 사용하는 것보다 검증된 Chart Version을 명시적으로 관리하는 것이 좋다.

---

### 다운로드한 Helm Chart 압축 해제하기

다운로드한 Chart는 `.tgz` 파일 형태이다.

파일 내부를 확인하려면 압축을 해제해야 한다.

일반적인 tar 명령어를 사용할 수 있다.

```bash
tar -xzf wordpress-<chart-version>.tgz
```

압축을 해제하면 Chart 이름을 가진 디렉터리가 생성된다.

```text
wordpress/
```

이 디렉터리 안에 Chart를 구성하는 파일들이 저장되어 있다.

Helm에서는 다운로드와 압축 해제를 한 번에 수행하는 옵션도 제공한다.

```bash
helm pull \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  --untar
```

`--untar` 옵션은 Chart를 다운로드하면서 압축도 해제한다.

다음과 같은 옵션을 추가할 수도 있다.

```bash
helm pull \
  oci://registry-1.docker.io/bitnamicharts/wordpress \
  --untar \
  --untardir ./downloaded-charts
```

이 명령어는 Chart를 다운로드한 뒤 지정한 디렉터리에 압축을 해제한다.

| 옵션 | 의미 |
|---|---|
| `--untar` | Chart 압축 해제 |
| `--untardir` | 압축을 해제할 디렉터리 지정 |
| `--version` | 다운로드할 Chart Version 지정 |
| `--destination` | Chart 패키지를 저장할 위치 지정 |

이처럼 Helm Chart는 일반적인 파일 구조로 이루어져 있으므로 다운로드한 뒤 직접 내용을 분석할 수 있다.

---

### Helm Chart의 기본 디렉터리 구조

Helm Chart는 정해진 디렉터리 구조를 따른다.

대표적인 Chart 구조는 다음과 같다.

```text
my-chart/
│
├── Chart.yaml
├── Chart.lock
├── values.yaml
├── values.schema.json
│
├── templates/
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── configmap.yaml
│   ├── secret.yaml
│   ├── ingress.yaml
│   ├── _helpers.tpl
│   └── NOTES.txt
│
├── charts/
│   └── dependency-chart-1.0.0.tgz
│
├── crds/
│   └── example-crd.yaml
│
├── .helmignore
├── README.md
└── LICENSE
```

위 구조는 주요 구성 요소를 한 번에 보여주기 위한 예시이다.

실제 Chart에는 필요한 파일만 존재할 수 있다.

각 파일과 디렉터리의 역할을 살펴보자.

| 파일 또는 디렉터리 | 역할 | 구분 |
|---|---|---|
| `Chart.yaml` | Chart 메타데이터 정의 | 필수 |
| `values.yaml` | 기본 설정값 정의 | 일반적으로 사용 |
| `templates/` | Kubernetes 리소스 Template 저장 | 필요에 따라 사용 |
| `charts/` | 의존성 Chart 저장 | 선택 |
| `crds/` | Custom Resource Definition 저장 | 선택 |
| `Chart.lock` | 의존성 버전 고정 정보 | 선택 |
| `values.schema.json` | Values 구조 및 타입 검증 | 선택 |
| `_helpers.tpl` | 공통 Template 함수 정의 | 선택 |
| `NOTES.txt` | 설치 후 사용자 안내 메시지 | 선택 |
| `.helmignore` | 패키징 시 제외할 파일 정의 | 선택 |
| `README.md` | Chart 설명 및 사용 방법 | 선택 |
| `LICENSE` | 라이선스 정보 | 선택 |

여기서 중요한 점이 있다.

일반적인 Kubernetes 애플리케이션 Chart에서는 `Chart.yaml`, `values.yaml`, `templates/`가 핵심적인 구성 요소이다.

하지만 **Chart 형식에서 반드시 필요한 파일은 `Chart.yaml`이며, `values.yaml`과 `templates/`가 모든 Chart에 무조건 존재해야 하는 것은 아니다.**

Chart는 기본 Values 없이 작성할 수도 있으며, Template이 없거나 일반 애플리케이션 리소스를 직접 생성하지 않는 형태도 가능하다.

다만 실제 애플리케이션을 배포하기 위한 Chart를 작성한다면 일반적으로 세 구성 요소를 모두 사용한다.

Helm의 공식 Chart 형식에서도 이러한 디렉터리 구조를 정의하고 있다.

---

### Chart.yaml이란?

`Chart.yaml`은 Helm Chart의 메타데이터를 정의하는 파일이다.

Chart의 이름, 버전, 설명, 의존성 등의 정보를 저장한다.

Helm은 이 파일을 읽어 어떤 Chart인지 판단하고 관련 작업을 수행한다.

일반적으로 다음과 같은 형태이다.

```yaml
apiVersion: v2

name: my-chart

version: 1.0.0

appVersion: "2.0.0"

description: A Helm chart for my application

type: application

home: https://example.com

sources:
  - https://github.com/example/my-application
```

각 필드의 역할을 살펴보자.

| 필드 | 필수 여부 | 의미 |
|---|---|---|
| `apiVersion` | 필수 | Chart API 버전 |
| `name` | 필수 | Chart 이름 |
| `version` | 필수 | Chart 패키지 버전 |
| `appVersion` | 선택 | 애플리케이션 버전 |
| `description` | 선택 | Chart 설명 |
| `type` | 선택 | Chart 유형 |
| `home` | 선택 | 프로젝트 홈페이지 |
| `sources` | 선택 | 소스 코드 위치 |
| `dependencies` | 선택 | 의존성 Chart 정의 |
| `maintainers` | 선택 | Chart 유지관리자 |
| `keywords` | 선택 | Chart 검색을 위한 키워드 |
| `icon` | 선택 | Chart 아이콘 |
| `kubeVersion` | 선택 | 호환되는 Kubernetes 버전 |
| `deprecated` | 선택 | Chart 사용 중단 여부 |
| `annotations` | 선택 | 추가 메타데이터 |

`Chart.yaml`에서 필수 필드는 다음 세 가지이다.

```yaml
apiVersion: v2

name: my-chart

version: 1.0.0
```

이 세 가지 정보만으로 Chart의 기본 메타데이터를 정의할 수 있다.

---

### Chart.yaml의 apiVersion

`apiVersion`은 Helm Chart의 형식 버전을 의미한다.

예를 들어 다음과 같다.

```yaml
apiVersion: v2
```

이 값은 Kubernetes Deployment나 Service에서 사용하는 `apiVersion`과 다르다.

Kubernetes Deployment에서는 다음과 같은 값을 사용한다.

```yaml
apiVersion: apps/v1
kind: Deployment
```

반면 Helm Chart에서는 다음과 같이 작성한다.

```yaml
apiVersion: v2
```

두 값의 의미를 비교하면 다음과 같다.

| 구분 | 예시 | 의미 |
|---|---|---|
| Helm Chart API | `v2` | Helm Chart 파일 구조 및 형식 |
| Kubernetes Deployment API | `apps/v1` | Kubernetes Deployment 리소스 API |
| Kubernetes Service API | `v1` | Kubernetes Service 리소스 API |
| 애플리케이션 버전 | `appVersion: "2.0.0"` | Chart가 배포하는 애플리케이션의 버전 정보 |

즉 Chart의 `apiVersion`은 Helm이 Chart를 어떤 형식으로 처리할지 결정하는 정보이다.

Kubernetes API Server에 전달할 리소스 종류를 직접 지정하는 값은 아니다.

#### Helm 버전별 Chart API

Helm의 발전 과정에서 Chart API도 변화해 왔다.

| Helm 버전 | Chart API | 특징 |
|---|---|---|
| Helm 2 | `v1` | 기존 Chart 형식 |
| Helm 3 | `v2` | `Chart.yaml`의 의존성 및 Chart 유형 지원 |
| Helm 4 | `v2` | 기존 Chart 형식과 호환 |
| Helm 4 실험 기능 | `v3` | 실험적인 차세대 Chart API |

Helm 4에서도 기존 `apiVersion: v2` Chart를 계속 사용할 수 있다.

Helm 4에서는 Chart API `v3`도 실험적으로 제공되지만, 정식 운영용 Chart를 작성할 때 일반적으로 `v2`를 사용하는 것이 적절하다.

Chart API `v3`는 실험 기능으로 제공되므로 향후 구조와 동작이 변경될 수 있다.

---

### Chart.yaml의 name

`name`은 Chart의 이름을 의미한다.

```yaml
name: wordpress
```

Helm Chart를 설치할 때 Chart 이름을 사용한다.

예를 들어 다음 명령어가 있다고 가정하자.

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

여기서 `wordpress`는 Chart 이름이다.

`my-release`는 설치되는 Release의 이름이다.

두 이름은 서로 다른 개념이다.

동일한 Chart를 서로 다른 Release 이름으로 여러 번 설치할 수 있다.

예를 들어 다음과 같이 작성할 수 있다.

```bash
helm install wordpress-dev bitnami/wordpress \
  -n development
```

```bash
helm install wordpress-prod bitnami/wordpress \
  -n production
```

두 명령어는 같은 Chart를 사용하지만 서로 다른 Release를 생성한다.

따라서 Chart 이름은 애플리케이션 패키지를 식별하는 데 사용하고, Release 이름은 실제 설치된 애플리케이션 인스턴스를 식별하는 데 사용한다.

---

### Chart.yaml의 version

`version`은 Helm Chart 패키지의 버전이다.

```yaml
version: 1.0.0
```

Helm은 이 값을 사용하여 Chart의 버전을 구분한다.

예를 들어 Chart 이름이 다음과 같다고 가정하자.

```yaml
name: my-chart
```

버전은 다음과 같다.

```yaml
version: 1.0.0
```

이 Chart를 패키징하면 일반적으로 다음 파일이 생성된다.

```text
my-chart-1.0.0.tgz
```

Chart의 버전을 변경하면 다른 패키지로 관리할 수 있다.

```text
my-chart-1.0.0.tgz
my-chart-1.1.0.tgz
my-chart-2.0.0.tgz
```

Helm Chart Version은 일반적으로 Semantic Versioning 형식을 사용한다.

대표적으로 다음과 같은 형태이다.

```text
MAJOR.MINOR.PATCH
```

각 버전은 다음과 같은 의미로 관리할 수 있다.

| 구분 | 의미 |
|---|---|
| MAJOR | 호환성이 깨지는 변경 |
| MINOR | 하위 호환되는 기능 추가 |
| PATCH | 하위 호환되는 수정 |

이러한 버전 관리를 통해 Chart의 변경 이력을 관리하고 필요한 버전을 선택하여 설치할 수 있다.

---

### Chart Version과 App Version의 차이

Helm Chart에서는 Chart Version과 App Version을 구분한다.

예를 들어 다음과 같은 설정이 있다고 가정하자.

```yaml
name: mariadb

version: 12.0.0

appVersion: "11.4.0"
```

위 값들은 설명을 위한 예시이다.

여기서 Chart Version은 `12.0.0`이다.

App Version은 `11.4.0`이다.

두 버전은 서로 다른 의미를 가진다.

| 항목 | Chart Version | App Version |
|---|---|---|
| 설정 필드 | `version` | `appVersion` |
| 의미 | Chart 패키지 버전 | 애플리케이션 버전 정보 |
| 주요 사용처 | Chart 패키징 및 버전 선택 | 애플리케이션 버전 표시 |
| 변경 시점 | Chart 설정 또는 Template 변경 | 애플리케이션 버전 변경 |
| 필수 여부 | 필수 | 선택 |

예를 들어 MariaDB 버전은 변경하지 않고 Chart의 Service 설정만 수정했다고 가정하자.

이 경우 App Version은 그대로 유지하면서 Chart Version만 변경할 수 있다.

반대로 애플리케이션 버전이 변경되면서 Chart Version도 함께 증가할 수 있다.

다만 **`appVersion`은 애플리케이션 버전에 대한 메타데이터이며, 해당 값만 변경한다고 컨테이너 이미지가 자동으로 바뀌는 것은 아니다.**

실제로 어떤 이미지가 실행되는지는 Chart Template과 Values의 설정에 따라 결정된다.

이 점은 Chart를 업그레이드하거나 실행 이미지를 추적할 때 중요하다.

---

### templates 디렉터리란?

`templates/`는 Kubernetes 리소스를 생성하기 위한 Template 파일들이 저장되는 디렉터리이다.

예를 들어 다음과 같은 구조를 가질 수 있다.

```text
my-chart/
└── templates/
    ├── deployment.yaml
    ├── service.yaml
    ├── configmap.yaml
    ├── secret.yaml
    └── ingress.yaml
```

각 파일은 Kubernetes 리소스를 생성하기 위한 정의를 담고 있다.

하지만 일반적인 Kubernetes YAML과는 차이가 있다.

Helm Template에는 다음과 같은 문법을 사용할 수 있다.

```yaml
replicas: {{ .Values.replicaCount }}
```

이 코드는 Kubernetes API Server가 직접 처리하는 YAML이 아니다.

Helm이 해석하는 Template 문법이다.

Helm은 `.Values.replicaCount`에 해당하는 값을 읽고 실제 값으로 치환한다.

예를 들어 다음 설정이 있다고 가정하자.

```yaml
replicaCount: 3
```

Helm은 Template을 렌더링하여 다음과 같은 Kubernetes Manifest를 생성한다.

```yaml
replicas: 3
```

이러한 과정을 **Template Rendering**이라고 한다.

```mermaid
flowchart TD
    A["templates/deployment.yaml"] --> C["Helm Template Engine"]
    B["values.yaml"] --> C

    C --> D["Kubernetes Manifest"]

    D --> E["apiVersion: apps/v1"]
    E --> F["kind: Deployment"]
    F --> G["spec.replicas: 3"]

    G --> H["Kubernetes API Server"]
```

이처럼 Template은 Kubernetes 리소스의 구조를 정의하고 Values는 그 구조에 적용할 설정값을 제공한다.

---

### Helm Template 문법

Helm Template은 Go Template 문법을 기반으로 한다.

기본적으로 다음과 같은 형태를 사용한다.

```text
{{ 표현식 }}
```

예를 들어 다음과 같이 작성할 수 있다.

```yaml
name: {{ .Values.name }}
```

이 표현식은 Values에 정의된 `name` 값을 참조한다.

다음과 같은 Values가 있다고 가정하자.

```yaml
name: myworld
```

Helm은 Template을 렌더링하면서 다음과 같이 변환한다.

```yaml
name: myworld
```

중첩된 Mapping에 접근할 수도 있다.

예를 들어 다음 Values가 있다.

```yaml
application:
  name: myworld

  replicaCount: 3
```

Template에서는 다음과 같이 접근한다.

```yaml
metadata:
  name: {{ .Values.application.name }}

spec:
  replicas: {{ .Values.application.replicaCount }}
```

이러한 구조는 YAML Mapping의 Key를 따라 접근하는 방식이다.

`.Values`는 Helm이 Template에 제공하는 객체이며, Chart의 기본 Values와 사용자 설정값 등을 참조할 수 있다.

---

### Helm Template과 Values를 이용한 ConfigMap 생성

이제 간단한 ConfigMap 예제를 통해 Template Rendering 과정을 살펴보자.

일반적인 Kubernetes ConfigMap은 다음과 같이 작성할 수 있다.

```yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: myworld.config.map

data:
  message: "Hello World"
```

이 ConfigMap의 이름은 `myworld.config.map`이다.

그런데 환경마다 ConfigMap의 이름을 변경해야 한다고 가정하자.

예를 들어 개발 환경에서는 다음 이름을 사용한다.

```text
development.config.map
```

운영 환경에서는 다음 이름을 사용한다.

```text
production.config.map
```

이러한 경우 ConfigMap YAML을 환경별로 복사하여 작성할 수도 있다.

하지만 Helm Template을 사용하면 이름을 변수로 처리할 수 있다.

#### ConfigMap Template 작성

**templates/configmap.yaml**

```yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: {{ .Values.name }}.config.map

data:
  message: {{ .Values.message | quote }}
```

여기서 다음 부분이 Template 표현식이다.

```text
{{ .Values.name }}
```

이 표현식은 Values의 `name` 값을 참조한다.

`message`도 마찬가지이다.

```text
{{ .Values.message | quote }}
```

여기서 `quote`는 값을 YAML 문자열로 표현하도록 도와주는 Helm Template 함수이다.

이제 Values 파일을 작성한다.

#### values.yaml 작성

```yaml
name: myworld

message: Hello World
```

Helm은 두 파일을 조합한다.

```mermaid
flowchart LR
    A["ConfigMap Template"] --> C["Helm Rendering"]
    B["values.yaml"] --> C

    C --> D["ConfigMap Manifest"]

    D --> E["name: myworld.config.map"]
    D --> F["message: Hello World"]
```

최종적으로 다음 Manifest가 생성된다.

```yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: myworld.config.map

data:
  message: "Hello World"
```

이렇게 Template과 Values를 분리하면 Kubernetes 리소스의 구조를 유지하면서 설정값만 변경할 수 있다.

---

### values.yaml이란?

`values.yaml`은 Helm Chart에서 사용하는 기본 설정값을 정의하는 파일이다.

Template은 이 파일에 정의된 설정값을 참조한다.

예를 들어 다음과 같은 Values를 작성할 수 있다.

```yaml
replicaCount: 2

image:
  repository: nginx
  tag: "1.27"

service:
  type: ClusterIP
  port: 80

resources:
  requests:
    cpu: 100m
    memory: 128Mi

  limits:
    cpu: 500m
    memory: 512Mi
```

위 설정은 Kubernetes 애플리케이션에서 자주 사용하는 값들을 나타낸 것이다.

각 항목의 의미는 다음과 같다.

| Key | 역할 |
|---|---|
| `replicaCount` | Pod Replica 수량 |
| `image.repository` | 컨테이너 이미지 Repository |
| `image.tag` | 컨테이너 이미지 태그 |
| `service.type` | Kubernetes Service 타입 |
| `service.port` | Service 포트 |
| `resources.requests.cpu` | CPU 요청량 |
| `resources.requests.memory` | Memory 요청량 |
| `resources.limits.cpu` | CPU 제한량 |
| `resources.limits.memory` | Memory 제한량 |

이러한 값을 실제 Kubernetes Manifest에 적용하려면 Template에서 해당 Key를 참조해야 한다.

예를 들어 Deployment Template에서 다음과 같이 사용할 수 있다.

```yaml
spec:
  replicas: {{ .Values.replicaCount }}

  template:
    spec:
      containers:
        - name: nginx
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"

          resources:
            requests:
              cpu: {{ .Values.resources.requests.cpu | quote }}
              memory: {{ .Values.resources.requests.memory | quote }}

            limits:
              cpu: {{ .Values.resources.limits.cpu | quote }}
              memory: {{ .Values.resources.limits.memory | quote }}
```

위 코드는 Deployment Template의 일부이다.

Helm은 Values를 읽고 각 필드에 적용한다.

결과적으로 다음과 같은 설정을 가진 Kubernetes 리소스를 생성할 수 있다.

```yaml
spec:
  replicas: 2

  template:
    spec:
      containers:
        - name: nginx
          image: "nginx:1.27"

          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"

            limits:
              cpu: "500m"
              memory: "512Mi"
```

여기서 중요한 점이 있다.

**Values에 어떤 Key가 존재한다고 해서 Kubernetes 리소스에 자동으로 적용되는 것은 아니다.**

Chart Template이 해당 Key를 참조하도록 작성되어 있어야 한다.

예를 들어 Values에 다음 설정을 추가했다고 가정하자.

```yaml
myCustomValue: hello
```

하지만 Chart Template 어디에서도 `.Values.myCustomValue`를 사용하지 않는다면 이 값은 Kubernetes Manifest에 반영되지 않을 수 있다.

따라서 Chart의 설정을 변경할 때는 Values와 Template의 연결 관계를 이해해야 한다.

---

### Values Override란?

Helm은 Chart의 기본 Values를 그대로 사용할 수도 있지만 사용자가 새로운 설정값을 전달하여 변경할 수도 있다.

이러한 방식을 **Values Override**라고 한다.

예를 들어 Chart의 기본 설정이 다음과 같다고 가정하자.

```yaml
replicaCount: 1

service:
  type: ClusterIP
```

그런데 운영 환경에서는 Replica를 3개로 사용하고 싶다.

이때 별도의 Values 파일을 작성할 수 있다.

**values-production.yaml**

```yaml
replicaCount: 3
```

이 파일을 Chart 설치 시 전달한다.

```bash
helm install my-release ./my-chart \
  -f values-production.yaml
```

Helm은 기본 Values와 사용자 설정값을 병합한다.

최종 설정은 다음과 같다.

```yaml
replicaCount: 3

service:
  type: ClusterIP
```

`replicaCount`는 사용자 설정값으로 변경되었다.

반면 `service.type`은 별도로 변경하지 않았으므로 기본값을 유지한다.

CLI에서 직접 값을 지정할 수도 있다.

```bash
helm install my-release ./my-chart \
  --set replicaCount=3
```

여러 값을 함께 지정할 수도 있다.

```bash
helm install my-release ./my-chart \
  --set replicaCount=3 \
  --set service.type=LoadBalancer
```

이러한 방식을 통해 동일한 Helm Chart를 여러 환경에서 재사용할 수 있다.

---

### Helm Template의 기본 제공 객체

Helm Template에서는 사용자 Values 외에도 여러 기본 객체를 사용할 수 있다.

대표적인 객체는 다음과 같다.

| 객체 | 역할 |
|---|---|
| `.Values` | Chart 및 사용자가 지정한 설정값 |
| `.Release` | Release 관련 정보 |
| `.Chart` | Chart 메타데이터 |
| `.Capabilities` | Kubernetes API 및 버전 관련 정보 |
| `.Files` | Chart에 포함된 일반 파일 접근 |
| `.Template` | 현재 Template 관련 정보 |

예를 들어 다음과 같은 Template을 작성할 수 있다.

```yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: {{ .Release.Name }}-config

  labels:
    chart-name: {{ .Chart.Name }}

data:
  namespace: {{ .Release.Namespace | quote }}
  message: {{ .Values.message | quote }}
```

여기서 `.Release.Name`은 설치할 Release의 이름을 의미한다.

`.Chart.Name`은 Chart의 이름을 의미한다.

`.Release.Namespace`는 Release가 설치되는 Namespace를 의미한다.

따라서 Chart를 설치할 때 다음 명령어를 사용한다면,

```bash
helm install my-release ./my-chart \
  -n development
```

Template은 Release 이름과 Namespace를 참조하여 Manifest를 생성할 수 있다.

이러한 기본 객체는 Chart를 재사용 가능한 형태로 작성할 때 유용하다.

---

### charts 디렉터리란?

`charts/`는 Helm Chart가 의존하는 다른 Chart를 저장하는 디렉터리이다.

예를 들어 WordPress 애플리케이션을 배포한다고 가정하자.

WordPress는 애플리케이션 데이터를 저장하기 위해 MariaDB를 사용할 수 있다.

이 경우 WordPress Chart가 MariaDB Chart를 의존성으로 사용할 수 있다.

```mermaid
flowchart TD
    A["WordPress Chart"] --> B["WordPress Templates"]
    A --> C["MariaDB Chart"]

    B --> D["WordPress Deployment"]
    B --> E["WordPress Service"]

    C --> F["MariaDB StatefulSet"]
    C --> G["MariaDB Service"]
```

여기서 WordPress Chart를 **부모 Chart**라고 할 수 있다.

MariaDB Chart는 WordPress Chart가 사용하는 **의존성 Chart 또는 Subchart**이다.

Helm Chart 내부에서는 다음과 같은 구조를 사용할 수 있다.

```text
wordpress/
├── Chart.yaml
├── values.yaml
│
├── templates/
│   ├── deployment.yaml
│   └── service.yaml
│
└── charts/
    └── mariadb/
        ├── Chart.yaml
        ├── values.yaml
        └── templates/
            ├── statefulset.yaml
            └── service.yaml
```

또는 의존성 Chart를 압축된 패키지로 보관할 수 있다.

```text
wordpress/
└── charts/
    └── mariadb-1.0.0.tgz
```

이처럼 `charts/` 디렉터리는 부모 Chart와 함께 처리할 의존성 Chart를 저장하는 역할을 한다.

---

### Chart.yaml에서 의존성 정의하기

Helm은 `charts/` 디렉터리에 의존성 Chart를 직접 배치하는 방식 외에도 `Chart.yaml`의 `dependencies` 필드를 통해 의존성을 선언할 수 있다.

예를 들어 다음과 같다.

```yaml
apiVersion: v2

name: wordpress

version: 1.0.0

dependencies:
  - name: mariadb
    version: 1.0.0
    repository: https://charts.example.com
```

여기서 `https://charts.example.com`은 의존성 설정 구조를 설명하기 위한 가상의 Repository 주소이다.

각 필드의 역할은 다음과 같다.

| 필드 | 의미 |
|---|---|
| `dependencies` | 의존성 Chart 목록 |
| `name` | 의존할 Chart 이름 |
| `version` | 의존성 Chart 버전 |
| `repository` | 의존성 Chart를 다운로드할 Repository |

이렇게 작성하면 부모 Chart가 어떤 Chart에 의존하는지 명시적으로 표현할 수 있다.

다만 `dependencies`를 선언했다고 해서 의존성 Chart 파일이 항상 자동으로 준비되어 있는 것은 아니다.

로컬 Chart 작업에서는 의존성을 다운로드하고 관리하는 과정이 필요하다.

이때 사용하는 명령어가 `helm dependency update`이다.

---

### helm dependency update

`helm dependency update`는 `Chart.yaml`에 선언된 의존성을 기준으로 필요한 Chart를 다운로드한다.

기본 문법은 다음과 같다.

```bash
helm dependency update CHART_DIRECTORY
```

예를 들어 WordPress Chart의 의존성을 관리하려면 다음과 같이 작성한다.

```bash
helm dependency update ./wordpress
```

Helm은 `Chart.yaml`에 선언된 의존성 Chart를 확인한다.

그다음 필요한 Chart를 다운로드하여 `charts/` 디렉터리에 저장한다.

```mermaid
flowchart TD
    A["Chart.yaml"] --> B["dependencies 확인"]

    B --> C["helm dependency update"]

    C --> D["Chart Repository"]
    C --> E["OCI Registry"]

    D --> F["charts/ 디렉터리"]
    E --> F

    F --> G["의존성 Chart 준비"]
```

이 과정에서 의존성 정보를 고정하기 위한 `Chart.lock` 파일도 생성할 수 있다.

예를 들어 다음과 같은 구조가 된다.

```text
wordpress/
├── Chart.yaml
├── Chart.lock
├── values.yaml
│
├── templates/
│
└── charts/
    └── mariadb-1.0.0.tgz
```

이를 통해 의존성 Chart의 버전을 관리할 수 있다.

---

### Chart.lock이란?

`Chart.lock`은 Helm Chart의 의존성 버전을 고정하는 데 사용하는 파일이다.

예를 들어 다음과 같은 의존성이 선언되어 있다고 가정하자.

```yaml
dependencies:
  - name: mariadb
    version: "~1.0.0"
    repository: https://charts.example.com
```

이 설정은 조건에 맞는 MariaDB Chart 버전을 사용하도록 지정한다.

하지만 시간이 지나면 Repository에 새로운 버전이 등록될 수 있다.

이러한 상황에서 동일한 Chart를 다시 빌드했을 때 의존성 버전이 달라질 가능성이 있다.

Helm은 `Chart.lock`을 통해 실제 선택한 의존성 버전을 기록할 수 있다.

따라서 다음 두 명령어는 역할이 다르다.

```bash
helm dependency update ./wordpress
```

```bash
helm dependency build ./wordpress
```

차이를 비교하면 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `helm dependency update` | 의존성 조건을 확인하고 Chart 다운로드 및 Lock 갱신 |
| `helm dependency build` | `Chart.lock`을 기준으로 의존성 구성 재생성 |
| `helm dependency list` | Chart의 의존성 목록 확인 |

`Chart.lock`이 존재한다면 `helm dependency build`를 이용하여 고정된 의존성 구성을 재현할 수 있다.

따라서 CI/CD 환경에서는 Chart와 함께 `Chart.lock`을 관리하는 것이 배포 재현성에 도움이 된다.

단, Lock 파일만 보존한다고 해서 외부 저장소에 존재하는 Chart가 영구적으로 다운로드 가능하다는 사실까지 보장되는 것은 아니다.

---

### 의존성 Chart를 선택적으로 설치하기

Helm에서는 의존성 Chart를 조건에 따라 활성화하거나 비활성화할 수 있다.

예를 들어 WordPress Chart가 MariaDB에 의존한다고 가정하자.

하지만 운영 환경에서는 별도로 관리하는 MariaDB 서버를 사용할 수도 있다.

이런 경우 MariaDB Chart를 함께 설치할 필요가 없을 수 있다.

Helm에서는 의존성 선언에 `condition`을 지정하여 설치 여부를 제어할 수 있다.

```yaml
apiVersion: v2

name: wordpress

version: 1.0.0

dependencies:
  - name: mariadb
    version: 1.0.0
    repository: https://charts.example.com
    condition: mariadb.enabled
```

이제 `values.yaml`에서 다음과 같이 작성한다.

```yaml
mariadb:
  enabled: true
```

이 경우 MariaDB 의존성 Chart가 활성화된다.

반대로 다음과 같이 변경할 수 있다.

```yaml
mariadb:
  enabled: false
```

이 경우 MariaDB 의존성 Chart를 비활성화할 수 있다.

다만 의존성을 비활성화했다고 해서 WordPress가 별도의 데이터베이스 설정 없이 정상적으로 실행되는 것은 아니다.

외부 MariaDB를 사용하려면 데이터베이스 주소와 인증 정보 등을 별도로 설정해야 한다.

이러한 방식은 애플리케이션과 인프라 구성 요소를 분리할 때 유용하다.

---

### Subchart와 Library Chart의 차이

Helm에서 의존성 Chart가 항상 Kubernetes 리소스를 직접 생성하는 것은 아니다.

일반적으로 Chart는 다음과 같은 유형으로 구분할 수 있다.

| 유형 | 역할 |
|---|---|
| Application Chart | Kubernetes 애플리케이션 리소스 생성 |
| Library Chart | 다른 Chart에서 재사용할 Template 기능 제공 |

예를 들어 MariaDB Chart는 StatefulSet과 Service 같은 실제 Kubernetes 리소스를 생성할 수 있다.

반면 Library Chart는 여러 Chart에서 공통으로 사용할 Template 함수와 로직을 제공한다.

대표적으로 다음과 같은 공통 기능을 만들 수 있다.

- Kubernetes 리소스 이름 생성
- 공통 Label 생성
- 공통 Annotation 생성
- 이미지 이름 조합
- 공통 SecurityContext 구성
- 공통 Template 함수 제공

Library Chart는 일반적인 Application Chart처럼 독립적인 Kubernetes 리소스를 배포하기 위한 목적이 아니다.

이러한 구분은 여러 서비스에서 공통 Chart 구조를 재사용할 때 중요하다.

예를 들어 Spring Boot 서비스가 여러 개라면 공통 Label이나 배포 정책을 Library Chart로 추상화할 수 있다.

---

### crds 디렉터리란?

Kubernetes는 Deployment, Service, Pod, ConfigMap 등의 기본 리소스를 제공한다.

하지만 모든 애플리케이션의 요구사항을 이러한 기본 리소스만으로 표현할 수 있는 것은 아니다.

예를 들어 Kubernetes에서 데이터베이스 클러스터를 직접 관리하는 Operator를 만든다고 가정하자.

관리자는 다음과 같은 정보를 Kubernetes 리소스로 정의하고 싶을 수 있다.

```yaml
apiVersion: database.example.com/v1
kind: DatabaseCluster

metadata:
  name: payment-database

spec:
  replicas: 3
```

하지만 Kubernetes는 기본적으로 `DatabaseCluster`라는 리소스를 알지 못한다.

따라서 이 리소스를 Kubernetes API에 등록해야 한다.

이때 사용하는 기능이 **Custom Resource Definition(CRD)**이다.

CRD는 Kubernetes에 새로운 리소스 유형을 정의하는 방법이다.

예를 들어 `DatabaseCluster`라는 리소스를 사용할 수 있도록 리소스의 이름과 구조를 정의할 수 있다.

Helm Chart에서는 이러한 CRD 파일을 `crds/` 디렉터리에 저장할 수 있다.

```text
database-operator/
├── Chart.yaml
├── values.yaml
│
├── crds/
│   └── databasecluster-crd.yaml
│
└── templates/
    ├── controller-deployment.yaml
    └── databasecluster.yaml
```

여기서 `crds/` 디렉터리에는 Custom Resource Definition을 저장한다.

반면 `templates/`에는 해당 Custom Resource의 인스턴스나 Operator 관련 Kubernetes 리소스를 정의할 수 있다.

---

### CRD와 Custom Resource의 차이

CRD와 Custom Resource는 서로 다른 개념이다.

CRD는 새로운 리소스 유형을 정의한다.

Custom Resource는 CRD를 기반으로 실제 생성한 리소스 객체이다.

예를 들어 다음 관계를 생각해보자.

```text
CRD
 └── DatabaseCluster라는 리소스 유형 정의

Custom Resource
 └── payment-database라는 실제 DatabaseCluster 객체 생성
```

객체지향 프로그래밍에 비유하면 CRD는 클래스의 구조를 정의하는 것과 비슷하다.

Custom Resource는 해당 구조를 기반으로 생성한 객체와 비슷하다.

다만 Kubernetes CRD는 API 스키마와 리소스 등록을 담당한다는 점에서 일반적인 프로그래밍 언어의 클래스와 완전히 동일한 개념은 아니다.

다음과 같이 구분할 수 있다.

| 구분 | CRD | Custom Resource |
|---|---|---|
| 의미 | 리소스 유형 정의 | 실제 리소스 객체 |
| 역할 | Kubernetes API 확장 | 원하는 상태 저장 |
| 예시 | DatabaseCluster 정의 | payment-database 객체 |
| 생성 방식 | CRD Manifest 적용 | CR Manifest 적용 |
| Controller 필요 여부 | 정의 자체에는 불필요 | 원하는 동작을 자동 수행하려면 Controller 필요 |

여기서 중요한 점은 **CRD와 Custom Resource를 생성했다고 해서 자동으로 원하는 동작이 수행되는 것은 아니라는 것**이다.

실제로 원하는 상태를 유지하려면 해당 리소스를 감시하고 처리하는 Controller가 필요할 수 있다.

---

### CRD와 Controller의 관계

Custom Resource의 동작을 이해하기 위해 간단한 예제를 생각해보자.

`Dog`라는 사용자 정의 리소스를 Kubernetes에서 관리한다고 가정하자.

각 Dog에는 다음과 같은 원하는 상태가 있을 수 있다.

```yaml
apiVersion: example.com/v1
kind: Dog

metadata:
  name: dog-a

spec:
  position: sitting
  newspaper: true
```

이 Custom Resource는 `dog-a`가 앉아 있고 신문을 물고 있는 상태를 원한다는 의미로 정의했다고 가정하자.

하지만 Kubernetes가 이러한 YAML을 저장했다고 해서 실제 Dog의 상태가 자동으로 변경되는 것은 아니다.

이를 처리할 Controller가 필요하다.

Controller는 Custom Resource를 감시하면서 현재 상태와 원하는 상태를 비교한다.

두 상태가 다르면 원하는 상태로 조정하기 위한 작업을 수행한다.

```mermaid
flowchart TD
    A["Dog Custom Resource"] --> B["Kubernetes API Server"]

    B --> C["Dog Controller"]

    C --> D["원하는 상태 확인"]

    D --> E["현재 상태 확인"]

    E --> F{"상태 일치 여부"}

    F -->|"일치"| G["상태 유지"]
    F -->|"불일치"| H["조정 작업 수행"]

    H --> E
```

이러한 과정을 **Reconciliation**이라고 한다.

Kubernetes의 Deployment Controller도 유사한 방식으로 동작한다.

예를 들어 Deployment의 원하는 Replica 수량이 3개인데 실제 Pod가 2개라면 Controller는 Pod를 추가로 생성하도록 조정한다.

Custom Resource와 Controller를 이용하면 이러한 Kubernetes의 선언적 관리 방식을 사용자 정의 리소스로 확장할 수 있다.

---

### Helm Chart의 CRD 설치 과정

Helm Chart의 `crds/` 디렉터리에 CRD가 존재하면 Helm은 일반적인 Template과 다르게 처리한다.

전통적인 Chart API `v2`에서는 일반적으로 다음 순서로 동작한다.

```mermaid
flowchart TD
    A["helm install"] --> B["Chart 로딩"]

    B --> C["crds/ 확인"]

    C --> D["CRD 설치"]

    D --> E["Kubernetes API에서 CRD 사용 가능 여부 확인"]

    E --> F["Template Rendering"]

    F --> G["Custom Resource Manifest 생성"]

    G --> H["Kubernetes API Server"]

    H --> I["Custom Resource 생성"]
```

여기서 CRD는 일반적인 Kubernetes Template보다 먼저 처리된다.

이유는 간단하다.

Kubernetes에 새로운 리소스 유형이 정의되지 않은 상태에서는 해당 유형의 Custom Resource를 정상적으로 생성할 수 없기 때문이다.

예를 들어 `DatabaseCluster`라는 Custom Resource를 만들려면 먼저 해당 CRD가 Kubernetes에 등록되어 있어야 한다.

따라서 Helm은 CRD를 먼저 설치하고 Kubernetes API에서 사용할 수 있도록 한 다음 Template을 처리한다.

또한 `crds/`에 위치한 CRD YAML은 일반적인 Helm Template 문법을 사용할 수 없다.

예를 들어 다음과 같은 표현식은 `crds/` 파일에서 일반적인 Template처럼 렌더링되지 않는다.

```yaml
metadata:
  name: {{ .Values.crdName }}
```

따라서 `crds/`에 저장하는 CRD는 일반적인 YAML 문서로 작성해야 한다.

이러한 동작은 Helm의 CRD 처리 방식에서 중요한 특징이다.

---

### Helm Chart에서 CRD를 관리할 때 주의할 점

CRD는 일반적인 Kubernetes 리소스와 생명주기가 다르다.

특히 전통적인 Helm Chart의 `crds/` 처리 방식에서는 다음 특징을 이해해야 한다.

| 작업 | CRD 처리 |
|---|---|
| Helm Install | 필요한 CRD 설치 시도 |
| Helm Upgrade | 기존 CRD를 자동 업그레이드하지 않음 |
| Helm Rollback | CRD를 이전 버전으로 자동 복구하지 않음 |
| Helm Uninstall | CRD를 자동 삭제하지 않음 |

Helm이 CRD를 자동으로 삭제하지 않는 이유는 CRD가 클러스터 전체에 영향을 줄 수 있기 때문이다.

예를 들어 `DatabaseCluster`라는 CRD를 삭제하면 해당 CRD를 사용하여 생성한 Custom Resource에도 영향을 줄 수 있다.

따라서 CRD 삭제는 일반적인 Deployment 삭제와 다르게 신중하게 처리해야 한다.

또한 CRD의 스키마를 변경하는 경우 기존 Custom Resource와의 호환성을 고려해야 한다.

이러한 이유로 운영 환경에서는 CRD를 애플리케이션 Chart와 별도의 생명주기로 관리하는 방식도 사용한다.

단, Helm 4에서는 차세대 Chart API `v3`가 실험적으로 제공되고 있으므로 새로운 기능을 사용하는 경우에는 해당 Chart API의 별도 동작을 확인해야 한다.

---

### CRD와 Operator의 관계

CRD를 사용하는 대표적인 사례가 Kubernetes Operator이다.

Operator는 Kubernetes의 선언적 관리 기능을 특정 애플리케이션 도메인으로 확장하는 방식이다.

예를 들어 Prometheus Operator를 생각해보자.

Prometheus Operator는 모니터링 시스템과 관련된 Custom Resource를 관리할 수 있다.

대표적으로 다음과 같은 Custom Resource가 있다.

| Custom Resource | 역할 |
|---|---|
| Prometheus | Prometheus 인스턴스 구성 |
| ServiceMonitor | Service 기반 메트릭 수집 대상 정의 |
| PodMonitor | Pod 기반 메트릭 수집 대상 정의 |
| PrometheusRule | Prometheus 알림 및 기록 규칙 관리 |
| Alertmanager | Alertmanager 인스턴스 구성 |

이러한 리소스는 Kubernetes의 기본 리소스가 아니다.

따라서 관련 CRD가 필요하다.

예를 들어 `ServiceMonitor`를 생성하려면 Kubernetes에 해당 CRD가 등록되어 있어야 한다.

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor

metadata:
  name: backend-monitor

spec:
  selector:
    matchLabels:
      app: backend

  endpoints:
    - port: http
```

이 YAML은 ServiceMonitor 리소스의 구조를 설명하기 위한 예시이다.

실제로 사용하려면 Prometheus Operator가 설치되어 있고 해당 CRD가 등록되어 있어야 한다.

또한 Service의 Port 이름과 Label 등이 실제 환경과 일치해야 한다.

Prometheus Operator는 이러한 Custom Resource를 감시하고 모니터링 시스템의 구성을 관리한다.

이처럼 Helm Chart는 일반적인 Deployment와 Service뿐 아니라 Operator를 구성하는 CRD와 Custom Resource도 배포할 수 있다.

---

### Helm Chart의 전체 구조와 동작 원리

지금까지 살펴본 구성 요소를 하나로 연결해보자.

```mermaid
flowchart TD
    A["Helm Chart"] --> B["Chart.yaml"]
    A --> C["values.yaml"]
    A --> D["templates/"]
    A --> E["charts/"]
    A --> F["crds/"]

    B --> G["Chart 메타데이터 및 의존성"]
    C --> H["기본 설정값"]
    D --> I["Kubernetes Resource Templates"]
    E --> J["Dependency Charts"]
    F --> K["Custom Resource Definitions"]

    G --> L["Helm Install"]
    H --> L
    I --> L
    J --> L
    K --> L

    L --> M["CRD 설치 처리"]
    M --> N["Template Rendering"]

    N --> O["Kubernetes Manifests"]

    O --> P["Kubernetes API Server"]

    P --> Q["Deployment / Service / ConfigMap 등"]
    P --> R["Custom Resources"]
```

Helm이 Chart를 설치할 때 수행하는 주요 작업은 다음과 같다.

#### 1. Chart 메타데이터 확인

`Chart.yaml`을 읽어 Chart 이름과 버전, 의존성 등의 정보를 확인한다.

#### 2. 의존성 Chart 확인

Chart에 의존성이 정의되어 있다면 필요한 의존성 Chart가 준비되어 있는지 확인한다.

#### 3. Values 병합

Chart의 기본 Values와 사용자가 전달한 설정값을 병합한다.

#### 4. CRD 처리

`crds/`에 CRD가 존재하면 필요한 CRD를 먼저 설치한다.

#### 5. Template Rendering

`templates/`에 저장된 Template에 Values를 적용한다.

#### 6. Kubernetes Manifest 생성

렌더링된 결과를 Kubernetes Manifest로 생성한다.

#### 7. Kubernetes API Server에 적용

생성된 Manifest를 Kubernetes API Server에 전달하여 리소스를 생성하거나 변경한다.

이러한 과정을 통해 하나의 Chart에서 여러 Kubernetes 리소스를 생성할 수 있다.

---

### 직접 Helm Chart 만들기

이제 지금까지 살펴본 내용을 바탕으로 간단한 Helm Chart를 만들어보자.

이번에는 ConfigMap을 생성하는 Chart를 작성한다.

Chart의 구조는 다음과 같다.

```text
myworld-chart/
├── Chart.yaml
├── values.yaml
└── templates/
    └── configmap.yaml
```

이 구조는 Helm Chart의 핵심 구성 요소를 이해하기 위한 최소한의 예제이다.

#### 1. Chart 디렉터리 생성

먼저 Chart 디렉터리를 생성한다.

```bash
mkdir -p myworld-chart/templates
```

#### 2. Chart.yaml 작성

다음 파일을 작성한다.

**myworld-chart/Chart.yaml**

```yaml
apiVersion: v2

name: myworld-chart

description: A simple ConfigMap Helm chart

type: application

version: 0.1.0

appVersion: "1.0.0"
```

각 설정은 다음과 같다.

| 필드 | 값 | 의미 |
|---|---|---|
| `apiVersion` | v2 | Chart API 버전 |
| `name` | myworld-chart | Chart 이름 |
| `description` | A simple ConfigMap Helm chart | Chart 설명 |
| `type` | application | Application Chart |
| `version` | 0.1.0 | Chart Version |
| `appVersion` | 1.0.0 | 애플리케이션 버전 메타데이터 |

#### 3. values.yaml 작성

다음 파일을 작성한다.

**myworld-chart/values.yaml**

```yaml
name: myworld

message: Hello World
```

이 파일은 Template에서 사용할 기본 설정값을 정의한다.

#### 4. ConfigMap Template 작성

다음 파일을 작성한다.

**myworld-chart/templates/configmap.yaml**

```yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: {{ .Values.name }}.config.map

data:
  message: {{ .Values.message | quote }}
```

이 파일은 Kubernetes ConfigMap을 생성하기 위한 Template이다.

`name`과 `message`를 Values에서 참조한다.

---

### helm lint로 Chart 검사하기

Chart를 작성했다면 먼저 기본적인 검사를 수행하는 것이 좋다.

Helm은 `helm lint` 명령어를 제공한다.

```bash
helm lint ./myworld-chart
```

정상적으로 검사되면 다음과 유사한 결과가 출력된다.

```text
1 chart(s) linted, 0 chart(s) failed
```

이 명령어는 Chart의 구조와 Template에 대한 기본적인 검사를 수행한다.

하지만 모든 Kubernetes 실행 오류를 검출하는 것은 아니다.

따라서 최종 Manifest도 확인해야 한다.

---

### helm template으로 Manifest 생성하기

Helm은 실제 Kubernetes 클러스터에 설치하지 않고 Template을 렌더링하는 기능을 제공한다.

```bash
helm template my-release ./myworld-chart
```

이 명령어는 `my-release`라는 Release 이름을 가정하고 Chart를 렌더링한다.

출력 예시:

```yaml
---
# Source: myworld-chart/templates/configmap.yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: myworld.config.map

data:
  message: "Hello World"
```

여기서 `# Source`는 어떤 Chart Template에서 Manifest가 생성되었는지 표시하는 정보이다.

이 출력은 Helm이 Template을 정상적으로 렌더링했다는 것을 의미한다.

하지만 실제 Kubernetes 클러스터에 ConfigMap을 생성한 것은 아니다.

`helm template`은 최종 Manifest를 확인하기 위한 명령어이기 때문이다.

---

### Values를 변경하여 다시 렌더링하기

이번에는 기본 Values를 변경해보자.

별도의 Values 파일을 작성한다.

**values-production.yaml**

```yaml
name: production

message: Hello Production
```

이 파일을 전달하여 렌더링한다.

```bash
helm template my-release ./myworld-chart \
  -f values-production.yaml
```

출력 예시:

```yaml
---
# Source: myworld-chart/templates/configmap.yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: production.config.map

data:
  message: "Hello Production"
```

기존에는 ConfigMap 이름이 다음과 같았다.

```text
myworld.config.map
```

Values를 변경한 이후에는 다음과 같이 바뀌었다.

```text
production.config.map
```

이러한 변화는 Template을 수정하지 않고 Values만 변경하여 만들어졌다.

이것이 Helm Chart를 재사용할 수 있는 핵심적인 이유이다.

---

### Kubernetes에 직접 설치하기

이제 실제 Kubernetes 클러스터에 Chart를 설치해보자.

먼저 Namespace를 생성한다.

```bash
kubectl create namespace helm-chart-lab
```

그다음 Chart를 설치한다.

```bash
helm install my-release ./myworld-chart \
  -n helm-chart-lab \
  -f values-production.yaml
```

정상적으로 설치되었다면 다음과 같은 Release 정보가 출력될 수 있다.

```text
NAME: my-release
NAMESPACE: helm-chart-lab
STATUS: deployed
REVISION: 1
```

이제 ConfigMap을 확인한다.

```bash
kubectl get configmaps \
  -n helm-chart-lab
```

출력 예시:

```text
NAME                    DATA
production.config.map   1
```

ConfigMap의 실제 내용도 확인한다.

```bash
kubectl get configmap production.config.map \
  -n helm-chart-lab \
  -o yaml
```

주요 결과는 다음과 같다.

```yaml
apiVersion: v1
kind: ConfigMap

metadata:
  name: production.config.map

data:
  message: Hello Production
```

이처럼 Helm은 Chart와 Values를 이용하여 Kubernetes 리소스를 생성한다.

필요하지 않다면 Release를 제거할 수 있다.

```bash
helm uninstall my-release \
  -n helm-chart-lab
```

---

### values.schema.json을 이용한 설정 검증

Helm Chart에서는 Values 파일의 구조와 타입을 검증하기 위한 Schema를 정의할 수 있다.

이때 사용하는 파일이 `values.schema.json`이다.

예를 들어 다음과 같은 Values가 있다고 가정하자.

```yaml
replicaCount: 3

service:
  type: ClusterIP
```

여기서 `replicaCount`는 정수여야 한다.

또한 1 이상의 값을 사용하도록 제한하고 싶을 수 있다.

`service.type`은 Kubernetes에서 사용할 수 있는 Service 타입 중 하나여야 한다.

이러한 조건을 JSON Schema로 정의할 수 있다.

**values.schema.json**

```json
{
  "$schema": "https://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "replicaCount": {
      "type": "integer",
      "minimum": 1
    },
    "service": {
      "type": "object",
      "properties": {
        "type": {
          "type": "string",
          "enum": [
            "ClusterIP",
            "NodePort",
            "LoadBalancer"
          ]
        }
      }
    }
  }
}
```

이 설정은 다음 규칙을 정의한다.

| 필드 | 검증 규칙 |
|---|---|
| `replicaCount` | 정수 |
| `replicaCount` | 1 이상 |
| `service.type` | 허용된 Service Type 중 하나 |

예를 들어 다음 설정은 문제가 있다.

```yaml
replicaCount: -1
```

Schema에서는 Replica 수량이 1 이상이어야 한다고 정의했기 때문이다.

Helm은 Chart를 검사하거나 Template을 렌더링하는 과정에서 Schema 검증을 수행할 수 있다.

대표적으로 다음 명령어들이 있다.

```bash
helm lint ./my-chart
```

```bash
helm template my-release ./my-chart
```

```bash
helm install my-release ./my-chart
```

```bash
helm upgrade my-release ./my-chart
```

이렇게 하면 잘못된 설정값을 Kubernetes에 적용하기 전에 검출하는 데 도움이 된다.

특히 여러 개발자가 동일한 Chart를 사용하는 환경에서는 설정값의 타입과 범위를 명확하게 정의하는 것이 유용하다.

---

### Helm Chart를 관리할 때 고려해야 할 10가지 사항

Helm Chart는 단순히 Template과 Values를 분리하는 것만으로 충분하지 않다.

실제 운영 환경에서는 Chart의 유지보수와 재현성, 보안, 확장성 등을 함께 고려해야 한다.

| 번호 | 고려사항 | 이유 |
|---|---|---|
| 1 | Chart Version 명시 | 배포 구성의 변경 이력 관리 |
| 2 | App Version 구분 | Chart 변경과 애플리케이션 변경의 차이 관리 |
| 3 | 환경별 Values 분리 | 개발·스테이징·운영 환경의 설정 관리 |
| 4 | Values Schema 정의 | 잘못된 설정값 사전 검증 |
| 5 | 의존성 버전 고정 | 의존성 Chart의 변경으로 인한 예기치 않은 영향 감소 |
| 6 | Chart.lock 관리 | CI/CD 환경에서 동일한 의존성 구성 재현 |
| 7 | 민감한 Values 보호 | 비밀번호와 API Key 노출 방지 |
| 8 | CRD 생명주기 분리 | CRD 업그레이드 및 삭제 시 클러스터 영향 관리 |
| 9 | Template 함수 재사용 | Chart 구조의 중복 감소 |
| 10 | 배포 전 Manifest 검증 | Kubernetes 리소스의 예상 변경 사항 확인 |

특히 Spring Boot 기반의 여러 서비스를 운영하는 환경에서는 공통 Chart 구조를 작성하는 것이 유용하다.

예를 들어 주문 서비스, 결제 서비스, 알림 서비스가 모두 Deployment와 Service, ConfigMap을 사용한다고 가정하자.

각 서비스의 Kubernetes Manifest를 개별적으로 작성하는 대신 공통 Chart를 활용할 수 있다.

```text
backend-platform/
│
├── charts/
│   └── spring-boot/
│       ├── Chart.yaml
│       ├── values.yaml
│       └── templates/
│           ├── deployment.yaml
│           ├── service.yaml
│           └── configmap.yaml
│
└── services/
    ├── order/
    │   └── values.yaml
    │
    ├── payment/
    │   └── values.yaml
    │
    └── notification/
        └── values.yaml
```

이 구조에서는 공통 Chart를 사용하면서 서비스별 설정을 다르게 적용할 수 있다.

또한 공통 Deployment 구조를 변경해야 할 때 Chart Template을 수정하여 여러 서비스에 동일한 정책을 적용할 수 있다.

다만 공통 Chart의 변경이 모든 서비스에 영향을 줄 수 있으므로 Chart Version을 관리하고 환경별로 검증하는 것이 중요하다.

---

### Helm Chart 구조를 분석할 때 사용하는 주요 명령어

Helm Chart를 분석하거나 직접 작성할 때 자주 사용하는 명령어를 정리하면 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `helm pull` | Chart 패키지 다운로드 |
| `helm pull --untar` | Chart 다운로드 및 압축 해제 |
| `helm show chart` | Chart 메타데이터 조회 |
| `helm show values` | Chart 기본 Values 조회 |
| `helm show crds` | Chart에 포함된 CRD 조회 |
| `helm dependency list` | Chart 의존성 확인 |
| `helm dependency update` | 의존성 Chart 다운로드 및 Lock 갱신 |
| `helm dependency build` | Chart.lock 기반 의존성 재구성 |
| `helm create` | Chart 기본 구조 생성 |
| `helm lint` | Chart 구조 및 Template 검사 |
| `helm template` | Kubernetes Manifest 렌더링 |
| `helm install` | Chart 설치 |
| `helm upgrade` | 기존 Release 변경 |
| `helm package` | Chart 패키지 생성 |

이러한 명령어를 사용하면 Chart 다운로드부터 내부 분석, Template 검증, 의존성 관리, 실제 배포까지 수행할 수 있다.

---

### 정리

Helm Chart는 Kubernetes 애플리케이션을 배포하기 위한 리소스 정의와 설정을 묶어 놓은 패키지이다.

Helm Chart는 정해진 파일과 디렉터리 구조를 사용한다.

대표적인 구조는 다음과 같다.

```text
my-chart/
├── Chart.yaml
├── values.yaml
├── templates/
├── charts/
└── crds/
```

각 구성 요소는 서로 다른 역할을 수행한다.

`Chart.yaml`은 Chart의 메타데이터를 정의한다.

대표적으로 다음 필드가 필요하다.

```yaml
apiVersion: v2

name: my-chart

version: 1.0.0
```

여기서 `apiVersion`은 Chart API 버전이고, `name`은 Chart의 이름이며, `version`은 Chart 패키지 버전이다.

추가적으로 `appVersion`, `description`, `home`, `sources`, `dependencies` 등의 정보를 정의할 수 있다.

`templates/`는 Kubernetes Manifest를 생성하기 위한 Template을 저장한다.

Template에서는 다음과 같은 표현식을 사용할 수 있다.

```yaml
replicas: {{ .Values.replicaCount }}
```

`values.yaml`에는 Template에서 사용할 기본 설정값을 정의한다.

```yaml
replicaCount: 3
```

Helm은 Values를 Template에 적용하여 다음과 같은 Kubernetes Manifest를 생성한다.

```yaml
replicas: 3
```

이처럼 Template과 Values를 분리하면 Kubernetes 리소스의 구조를 유지하면서 환경에 따라 설정값을 변경할 수 있다.

`charts/` 디렉터리는 의존성 Chart를 저장한다.

예를 들어 WordPress Chart가 MariaDB Chart에 의존한다면 해당 Chart를 함께 관리할 수 있다.

또한 `Chart.yaml`에 `dependencies`를 선언하여 의존성 정보를 관리할 수 있다.

의존성을 준비할 때는 다음 명령어를 사용한다.

```bash
helm dependency update ./my-chart
```

의존성 버전을 재현하려면 `Chart.lock`과 `helm dependency build`를 활용할 수 있다.

`crds/` 디렉터리는 Custom Resource Definition을 저장한다.

CRD를 이용하면 Kubernetes에 새로운 리소스 유형을 정의할 수 있다.

Custom Resource는 CRD를 기반으로 생성한 실제 리소스 객체이며, 해당 리소스의 원하는 상태를 자동으로 관리하려면 Controller가 필요할 수 있다.

전통적인 Chart API `v2`에서는 Helm이 `crds/`의 CRD를 일반 Template보다 먼저 처리한다.

하지만 CRD의 업그레이드와 삭제는 일반적인 애플리케이션 리소스와 다르게 관리되므로 별도의 생명주기 전략을 고려해야 한다.

또한 Helm Chart를 직접 작성한다면 `values.schema.json`을 사용하여 Values의 타입과 범위를 검증할 수 있다.

이러한 구성 요소를 이해하면 공개 Chart를 다운로드하여 내부 구조를 분석하는 것뿐 아니라 직접 Chart를 작성하고 유지보수하는 작업도 수행할 수 있다.

Helm Chart의 핵심은 Kubernetes YAML 파일을 단순히 모아 놓는 것이 아니다.

**애플리케이션의 Kubernetes 리소스 구조를 Template으로 정의하고, 환경별 설정을 Values로 분리하며, 의존성과 메타데이터를 하나의 버전 관리 가능한 패키지로 관리한다는 점**이다.

이러한 구조를 활용하면 동일한 Chart를 여러 환경에서 재사용하고, 애플리케이션의 배포 구성을 일관된 방식으로 관리할 수 있다.

#### 한 줄 요약

> Helm Chart는 Kubernetes 리소스를 배포하기 위한 Template, Values, 메타데이터 및 의존성을 하나의 패키지로 구성한 것이다. `Chart.yaml`은 Chart 정보를 정의하고, `templates/`는 Kubernetes 리소스 구조를, `values.yaml`은 기본 설정값을 관리한다. 또한 `charts/`를 통해 의존성 Chart를 관리하고, `crds/`를 통해 Kubernetes의 사용자 정의 리소스를 지원할 수 있다.
