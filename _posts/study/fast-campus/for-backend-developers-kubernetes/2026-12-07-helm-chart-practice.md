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

## Helm 차트 실습

### Helm Chart 직접 만들기: Nginx Pod와 Service 생성부터 Lint, Template, Install까지

Helm은 Kubernetes 애플리케이션을 설치하고 관리하기 위한 패키지 관리자이다.

Helm을 이용하면 Deployment, Pod, Service, ConfigMap, Secret 등 여러 Kubernetes 리소스를 하나의 Chart로 정의하고 배포할 수 있다.

이미 공개된 Chart를 사용하는 것도 가능하지만, 실제 개발 환경에서는 애플리케이션에 맞는 Helm Chart를 직접 작성해야 하는 경우가 많다.

예를 들어 Spring Boot 애플리케이션을 Kubernetes에 배포한다고 가정하자.

애플리케이션을 실행하기 위한 Deployment가 필요하고, 다른 서비스에서 접근할 수 있도록 Service도 생성해야 한다.

또한 환경 설정과 인증 정보를 관리하기 위해 ConfigMap과 Secret을 사용할 수 있다.

이러한 리소스를 각각 YAML로 작성할 수도 있지만, Helm Chart를 사용하면 여러 리소스를 하나의 배포 단위로 관리할 수 있다.

이번에는 Helm Chart의 기본 구조를 이해하기 위해 Nginx Pod와 LoadBalancer Service를 배포하는 간단한 Chart를 직접 작성한다.

전체 과정은 다음과 같다.

```mermaid
flowchart TD
    A["Helm Chart 디렉터리 생성"] --> B["Chart.yaml 작성"]
    B --> C["values.yaml 작성"]
    C --> D["templates 디렉터리 생성"]

    D --> E["Nginx Pod YAML 생성"]
    D --> F["LoadBalancer Service YAML 생성"]

    E --> G["Label과 Selector 연결"]
    F --> G

    G --> H["helm lint"]
    H --> I["helm template"]
    I --> J["helm install"]

    J --> K["Kubernetes Pod 생성"]
    J --> L["Kubernetes Service 생성"]

    L --> M["Nginx 접속 확인"]
```

이 과정에서 Helm Chart에 어떤 파일이 필요한지, Chart Template이 어떻게 Kubernetes 리소스로 변환되는지, 그리고 설치 이후 Helm이 리소스를 어떻게 관리하는지 확인할 수 있다.

---

### Helm Chart의 기본 개념

Helm Chart는 Kubernetes 애플리케이션을 배포하기 위해 필요한 리소스 정의와 설정을 묶어 놓은 패키지이다.

일반적으로 다음 세 가지 구성 요소를 사용한다.

| 구성 요소 | 역할 |
|---|---|
| `Chart.yaml` | Chart의 이름, 버전 등 메타데이터 정의 |
| `values.yaml` | Kubernetes 리소스에 적용할 기본 설정값 |
| `templates/` | Kubernetes Manifest를 생성하기 위한 Template 저장 |

세 구성 요소의 관계를 살펴보자.

```mermaid
flowchart TD
    A["Helm Chart"] --> B["Chart.yaml"]
    A --> C["values.yaml"]
    A --> D["templates/"]

    B --> E["Chart 메타데이터"]
    C --> F["설정값"]
    D --> G["Kubernetes 리소스 정의"]

    E --> H["Helm CLI"]
    F --> H
    G --> H

    H --> I["Kubernetes Manifest"]
    I --> J["Kubernetes API Server"]
```

여기서 `Chart.yaml`은 Chart 자체의 정보를 정의한다.

`values.yaml`은 Template에서 사용할 설정값을 관리한다.

`templates/`에는 실제 Kubernetes 리소스를 생성하기 위한 YAML 파일을 저장한다.

엄밀히 말하면 Helm Chart 형식에서 반드시 필요한 파일은 `Chart.yaml`이며, `values.yaml`이나 `templates/`는 Chart의 목적에 따라 생략할 수 있다.

하지만 실제 애플리케이션을 배포하는 Chart에서는 세 가지를 함께 사용하는 것이 일반적이다.

이번에는 이 구조를 바탕으로 가장 단순한 Helm Chart를 작성해보자.

---

### Helm Chart 개발 환경 준비하기

Helm Chart를 생성하고 Kubernetes에 배포하려면 Helm CLI와 Kubernetes 클러스터가 필요하다.

먼저 Helm 버전을 확인한다.

```bash
helm version
```

**출력 예시**

```text
version.BuildInfo{Version:"v3.x.x", ...}
```

실제 출력은 설치된 Helm 버전에 따라 달라진다.

Helm 3과 Helm 4 모두 이번에 사용하는 기본적인 Chart 작성 및 설치 기능을 지원한다.

다음으로 Kubernetes 클러스터에 연결할 수 있는지 확인한다.

```bash
kubectl get nodes
```

**출력 예시**

```text
NAME       STATUS   ROLES           AGE   VERSION
minikube   Ready    control-plane   10m   v1.xx.x
```

여기서 확인해야 할 부분은 Node의 `STATUS`이다.

Node가 `Ready` 상태라면 Kubernetes가 해당 Node를 정상적으로 사용할 수 있는 상태라는 의미이다.

다만 애플리케이션을 실행하기 위한 CPU, Memory 등의 자원이 충분한지는 별도로 확인해야 한다.

Minikube를 사용하는 경우에는 다음 명령어로 실행 상태도 확인할 수 있다.

```bash
minikube status
```

**출력 예시**

```text
minikube: Running
host: Running
kubelet: Running
apiserver: Running
kubeconfig: Configured
```

이제 Helm Chart를 작성할 준비가 되었다.

---

### Helm Chart 디렉터리 생성하기

먼저 Chart를 저장할 디렉터리를 생성한다.

이번에는 `myapp`이라는 이름을 사용한다.

```bash
mkdir myapp
```

생성한 디렉터리로 이동한다.

```bash
cd myapp
```

현재 작업 위치를 확인한다.

```bash
pwd
```

**출력 예시**

```text
/home/user/myapp
```

이 디렉터리가 Helm Chart의 최상위 디렉터리가 된다.

앞으로 생성할 파일들은 모두 이 디렉터리 안에 저장한다.

최종적으로 다음과 같은 구조를 만들 예정이다.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── pod.yaml
    └── service.yaml
```

이번에는 `helm create`를 사용하지 않고 필요한 파일을 직접 생성한다.

`helm create`를 사용하면 기본 Chart 구조를 자동으로 생성할 수 있지만, 이번에는 각 파일이 어떤 역할을 하는지 명확하게 이해하기 위해 수동으로 구성한다.

---

### Chart.yaml 작성하기

먼저 Helm Chart의 메타데이터를 정의하는 `Chart.yaml` 파일을 작성한다.

```bash
touch Chart.yaml
```

`Chart.yaml`에는 Chart의 이름과 버전 등을 정의한다.

가장 기본적으로 다음 세 가지 필드가 필요하다.

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

각 필드의 의미는 다음과 같다.

| 필드 | 설정값 | 설명 |
|---|---|---|
| `apiVersion` | `v2` | Helm Chart API 버전 |
| `name` | `myapp` | Chart 이름 |
| `version` | `0.1.0` | Chart 패키지 버전 |

#### apiVersion

```yaml
apiVersion: v2
```

이 값은 Kubernetes API 버전이 아니라 Helm Chart의 형식 버전이다.

Helm 3에서는 Chart API `v2`를 사용하며, Helm 4에서도 기존 Chart API `v2`를 지원한다.

따라서 이번에는 `v2`를 사용한다.

#### name

```yaml
name: myapp
```

Chart 이름을 지정한다.

이 값은 Helm에서 Chart를 식별하는 데 사용된다.

예를 들어 설치 이후 다음과 같은 정보가 출력될 수 있다.

```text
CHART
myapp-0.1.0
```

#### version

```yaml
version: 0.1.0
```

Chart의 버전을 지정한다.

이 값은 Chart 패키지의 버전이다.

Chart 내부의 Kubernetes 리소스나 애플리케이션 설정이 변경되면 Chart Version도 적절하게 관리하는 것이 좋다.

여기서는 처음 작성하는 Chart이므로 `0.1.0`으로 지정한다.

#### appVersion은 반드시 필요할까?

Chart에는 다음과 같은 필드를 추가할 수 있다.

```yaml
appVersion: "1.0.0"
```

하지만 `appVersion`은 선택 필드이다.

이번에는 별도로 지정하지 않는다.

따라서 Chart Version은 존재하지만 App Version은 표시되지 않을 수 있다.

또한 `appVersion`은 애플리케이션 버전을 설명하는 메타데이터이다.

**`appVersion`을 변경한다고 해서 실제 컨테이너 이미지가 자동으로 변경되는 것은 아니다.**

실제 실행할 이미지는 Pod 또는 Deployment의 `image` 필드에 의해 결정된다.

---

### helm lint로 Chart 검증하기

이제 기본적인 `Chart.yaml`만 작성한 상태에서 Helm Chart를 검사해보자.

Helm은 Chart의 구조와 Template을 검사하기 위한 `helm lint` 명령어를 제공한다.

기본 문법은 다음과 같다.

```bash
helm lint CHART_PATH
```

현재 디렉터리에서 실행한다면 다음과 같이 작성할 수 있다.

```bash
helm lint .
```

여기서 `.`은 현재 디렉터리를 의미한다.

즉 `myapp` 디렉터리를 Chart로 해석하여 검사한다는 의미이다.

`helm lint`는 Chart의 메타데이터와 Template, Values 등에 대한 기본적인 검사를 수행한다.

#### Chart.yaml만 존재하는 경우

현재 구조는 다음과 같다.

```text
myapp/
└── Chart.yaml
```

이 상태에서 다음 명령어를 실행한다.

```bash
helm lint .
```

Helm 버전에 따라 다음과 같은 안내 메시지가 출력될 수 있다.

**출력 예시**

```text
==> Linting .
[INFO] Chart.yaml: icon is recommended
[INFO] values.yaml: file does not exist
[WARNING] templates/: directory not found

1 chart(s) linted, 0 chart(s) failed
```

위 결과는 Chart 구성 과정을 설명하기 위한 예시이며, 실제 메시지와 심각도는 Helm 버전에 따라 달라질 수 있다.

중요한 것은 각 메시지의 의미이다.

| 메시지 | 의미 |
|---|---|
| `icon is recommended` | Chart 아이콘을 추가하는 것이 권장됨 |
| `values.yaml: file does not exist` | 기본 Values 파일이 없음 |
| `templates/: directory not found` | Template 디렉터리가 없음 |
| `0 chart(s) failed` | Lint 검사에서 실패한 Chart가 없음 |

여기서 `INFO`와 `WARNING`, `ERROR`를 구분해야 한다.

`INFO`는 참고할 내용을 알려준다.

`WARNING`은 확인이 필요한 문제나 권장사항을 나타낸다.

반면 `ERROR`는 Chart의 구조나 Template 등에 문제가 있어 검사가 실패할 수 있음을 의미한다.

다만 **Lint가 성공했다고 해서 Kubernetes에서 실제로 정상 실행된다는 의미는 아니다.**

Helm Lint는 Chart의 정적 검사를 수행하는 도구이며 컨테이너 실행 여부나 애플리케이션의 기능적 정상 상태까지 검증하지는 않는다.

---

### values.yaml 생성하기

이제 `values.yaml` 파일을 생성한다.

```bash
touch values.yaml
```

현재 구조는 다음과 같다.

```text
myapp/
├── Chart.yaml
└── values.yaml
```

이번에는 `values.yaml`을 비워 둔다.

왜냐하면 먼저 Template에 변수를 사용하지 않고 Kubernetes 리소스를 그대로 정의한 Chart를 만들어볼 것이기 때문이다.

즉 초기 단계에서는 Template에서 `.Values`를 참조하지 않는다.

이 상태에서도 Chart를 설치할 수 있다.

`values.yaml`에 설정이 존재한다고 해서 반드시 사용해야 하는 것은 아니며, 반대로 파일이 비어 있어도 Template이 필요한 설정 없이 동작한다면 문제가 없다.

필요하다면 빈 Mapping을 명시할 수도 있다.

```yaml
{}
```

이제 Template 디렉터리를 생성하자.

---

### templates 디렉터리 생성하기

Helm Chart의 Kubernetes 리소스 정의는 일반적으로 `templates/` 디렉터리에 저장한다.

다음 명령어를 실행한다.

```bash
mkdir templates
```

현재 디렉터리 구조는 다음과 같다.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
```

이 상태에서 다시 Lint를 수행한다.

```bash
helm lint .
```

이전과 비교하면 `values.yaml`과 `templates/`가 존재하지 않는다는 메시지는 사라질 수 있다.

**출력 예시**

```text
==> Linting .
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed
```

이제 Chart의 기본 구조가 준비되었다.

하지만 아직 Kubernetes에 생성할 리소스를 작성하지 않았다.

따라서 다음 단계에서는 Nginx Pod와 Service를 정의한다.

---

### kubectl로 Kubernetes YAML 생성하기

Kubernetes 리소스를 작성할 때 반드시 YAML을 처음부터 직접 작성해야 하는 것은 아니다.

`kubectl`은 명령어 옵션을 기반으로 Kubernetes Manifest를 생성하는 기능을 제공한다.

특히 `--dry-run=client`와 `-o yaml`을 함께 사용하면 실제 리소스를 생성하지 않고 YAML만 출력할 수 있다.

예를 들어 다음 명령어를 살펴보자.

```bash
kubectl run nginx \
  --image=nginx:stable \
  --port=80 \
  --dry-run=client \
  -o yaml
```

각 옵션의 의미는 다음과 같다.

| 옵션 | 설명 |
|---|---|
| `kubectl run nginx` | `nginx`라는 이름의 Pod 생성 명세 작성 |
| `--image=nginx:stable` | Nginx 컨테이너 이미지 지정 |
| `--port=80` | 컨테이너 포트 지정 |
| `--dry-run=client` | 실제 리소스를 생성하지 않고 명세 작성 |
| `-o yaml` | 생성 결과를 YAML 형식으로 출력 |

`--dry-run=client`는 클라이언트 측에서 객체를 생성하고 출력하지만 Kubernetes API Server에 생성 요청을 보내지는 않는다.

따라서 실제 Pod가 생성되지 않은 상태에서 YAML 구조를 확인할 수 있다.

이 기능은 Kubernetes Manifest를 작성하는 시간을 줄이는 데 유용하다.

다만 자동 생성된 YAML을 운영 환경에서 그대로 사용하는 것은 적절하지 않을 수 있다.

필요한 Label, Resource Requests, SecurityContext 등의 설정을 검토해야 하기 때문이다.

---

### Nginx Pod YAML 생성하기

이번에는 Pod의 Label을 명시적으로 지정하여 YAML을 생성한다.

다음 명령어를 실행한다.

```bash
kubectl run nginx \
  --image=nginx:stable \
  --port=80 \
  --labels=app=nginx \
  --dry-run=client \
  -o yaml
```

`--labels=app=nginx`는 생성할 Pod에 다음 Label을 지정한다.

```yaml
labels:
  app: nginx
```

이 Label은 이후 Service가 연결할 Pod를 찾는 데 사용한다.

출력되는 YAML은 Kubernetes 버전에 따라 일부 필드가 달라질 수 있다.

핵심적인 구조는 다음과 같다.

**출력 예시**

```yaml
apiVersion: v1
kind: Pod

metadata:
  name: nginx
  labels:
    app: nginx

spec:
  containers:
    - name: nginx
      image: nginx:stable
      ports:
        - containerPort: 80
          protocol: TCP

  restartPolicy: Always
```

각 필드의 역할은 다음과 같다.

| 필드 | 역할 |
|---|---|
| `apiVersion: v1` | Kubernetes Pod API 버전 |
| `kind: Pod` | 생성할 리소스 종류 |
| `metadata.name` | Pod 이름 |
| `metadata.labels` | Pod를 식별하기 위한 Label |
| `spec.containers` | 실행할 컨테이너 목록 |
| `containers.name` | 컨테이너 이름 |
| `containers.image` | 컨테이너 이미지 |
| `containerPort` | 컨테이너가 사용하는 포트 |
| `restartPolicy` | 컨테이너 재시작 정책 |

여기서 중요한 부분은 `metadata.labels`이다.

```yaml
metadata:
  labels:
    app: nginx
```

이 Label은 Service가 해당 Pod를 찾아 트래픽을 전달할 때 사용한다.

이제 생성된 YAML을 Helm Chart의 Template으로 저장하자.

---

### Pod YAML을 templates/pod.yaml에 저장하기

앞서 생성한 YAML을 파일로 저장하려면 Shell의 출력 리다이렉션을 사용할 수 있다.

```bash
kubectl run nginx \
  --image=nginx:stable \
  --port=80 \
  --labels=app=nginx \
  --dry-run=client \
  -o yaml > templates/pod.yaml
```

여기서 `>`는 명령어의 표준 출력을 파일에 저장하는 역할을 한다.

따라서 출력된 YAML이 `templates/pod.yaml`에 저장된다.

파일을 확인한다.

```bash
cat templates/pod.yaml
```

최종적으로 다음과 같이 정리할 수 있다.

**templates/pod.yaml**

```yaml
apiVersion: v1
kind: Pod

metadata:
  name: nginx
  labels:
    app: nginx

spec:
  containers:
    - name: nginx
      image: nginx:stable

      ports:
        - name: http
          containerPort: 80
          protocol: TCP

  restartPolicy: Always
```

이 파일은 일반적인 Kubernetes Pod Manifest와 동일한 형태이다.

아직 Helm Template 표현식인 `{{ ... }}`은 사용하지 않았다.

따라서 Helm이 이 파일을 렌더링하더라도 실질적인 설정값 치환은 발생하지 않는다.

즉 현재 단계에서 Helm은 Pod YAML을 그대로 Kubernetes Manifest로 사용할 수 있다.

---

### Kubernetes Service란?

Pod를 생성했다면 해당 Pod에 네트워크 요청을 전달할 방법이 필요하다.

Kubernetes에서는 Service를 이용하여 Pod에 대한 안정적인 네트워크 접근 지점을 제공할 수 있다.

Pod는 생성과 삭제를 반복하면서 IP 주소가 변경될 수 있다.

반면 Service는 Pod를 선택하여 일정한 네트워크 접근 경로를 제공한다.

```mermaid
flowchart TD
    A["Client"] --> B["Kubernetes Service"]

    B --> C["Nginx Pod"]

    C --> D["Nginx Container"]
```

Service는 여러 유형을 지원한다.

| Service Type | 역할 |
|---|---|
| ClusterIP | 클러스터 내부 통신 |
| NodePort | Node의 특정 포트를 통해 접근 |
| LoadBalancer | 외부 Load Balancer를 이용한 접근 |
| ExternalName | 외부 DNS 이름과 연결 |

이번에는 브라우저에서 Nginx에 접근할 수 있도록 `LoadBalancer` 타입의 Service를 생성한다.

다만 로컬 Minikube 환경에서는 LoadBalancer를 자동으로 제공하지 않을 수 있으므로 이후 `minikube tunnel`을 사용할 예정이다.

---

### LoadBalancer Service YAML 생성하기

`kubectl create service` 명령어를 사용하면 Service Manifest를 생성할 수 있다.

먼저 지원하는 Service 유형을 확인한다.

```bash
kubectl create service --help
```

대표적으로 다음과 같은 명령어를 제공한다.

```text
clusterip
externalname
loadbalancer
nodeport
```

이번에는 `loadbalancer`를 사용한다.

다음 명령어를 실행한다.

```bash
kubectl create service loadbalancer myservice \
  --tcp=80:80 \
  --dry-run=client \
  -o yaml
```

각 옵션은 다음과 같다.

| 옵션 | 설명 |
|---|---|
| `service loadbalancer` | LoadBalancer 타입의 Service 생성 |
| `myservice` | Service 이름 |
| `--tcp=80:80` | Service Port 80을 Target Port 80으로 연결 |
| `--dry-run=client` | 실제 생성 없이 객체 생성 |
| `-o yaml` | YAML 형식으로 출력 |

`--tcp=80:80`에서 첫 번째 `80`은 Service Port이고, 두 번째 `80`은 Pod로 전달할 Target Port이다.

명령어를 실행하면 다음과 같은 구조의 YAML이 출력될 수 있다.

**출력 예시**

```yaml
apiVersion: v1
kind: Service

metadata:
  name: myservice

spec:
  type: LoadBalancer

  ports:
    - port: 80
      targetPort: 80
      protocol: TCP

  selector:
    app: myservice
```

여기서 주의해야 할 부분이 있다.

바로 `selector`이다.

자동 생성된 Service의 Selector가 현재 Pod의 Label과 다를 수 있다.

이 경우 Service를 생성하더라도 Nginx Pod로 요청을 전달하지 못할 수 있다.

따라서 Service YAML을 저장한 뒤 반드시 Selector를 확인해야 한다.

---

### Service Selector와 Pod Label의 관계

Kubernetes Service는 Selector를 사용하여 요청을 전달할 Pod를 찾는다.

예를 들어 Nginx Pod의 Label은 다음과 같다.

```yaml
metadata:
  labels:
    app: nginx
```

그런데 Service가 다음과 같은 Selector를 사용한다고 가정하자.

```yaml
spec:
  selector:
    app: myservice
```

이 경우 Service가 찾는 Label과 Pod가 가진 Label이 서로 다르다.

| 구분 | Key | Value |
|---|---|---|
| Pod Label | `app` | `nginx` |
| Service Selector | `app` | `myservice` |

따라서 Service가 해당 Pod를 선택하지 못한다.

```mermaid
flowchart TD
    A["Service"] --> B["selector: app=myservice"]

    C["Nginx Pod"] --> D["label: app=nginx"]

    B --> E{"Label 일치?"}
    D --> E

    E -->|"No"| F["Pod 선택 실패"]
```

이 상태에서는 Pod가 정상적으로 실행되고 Service가 존재하더라도 Service를 통한 접속이 실패할 수 있다.

**Service는 Pod의 이름으로 연결되는 것이 아니라 Selector와 Pod Label을 비교하여 연결된다.**

따라서 두 값을 일치시켜야 한다.

---

### Service Selector 수정하기

앞서 생성한 Pod에는 다음 Label이 존재한다.

```yaml
labels:
  app: nginx
```

따라서 Service Selector를 다음과 같이 수정한다.

```yaml
selector:
  app: nginx
```

이제 Service는 `app=nginx`라는 Label을 가진 Pod를 선택할 수 있다.

```mermaid
flowchart TD
    A["LoadBalancer Service"] --> B["selector: app=nginx"]

    C["Nginx Pod"] --> D["label: app=nginx"]

    B --> E{"Label 일치?"}
    D --> E

    E -->|"Yes"| F["Service Endpoint 연결"]

    F --> G["Nginx Container: 80"]
```

이렇게 Label과 Selector를 일치시키는 것이 Kubernetes 네트워크 연결에서 중요한 부분이다.

Pod의 Label은 단순한 설명 정보가 아니다.

Service뿐 아니라 다양한 Kubernetes 리소스에서 대상을 선택하고 그룹화하는 데 사용된다.

---

### Service YAML을 templates/service.yaml에 저장하기

먼저 생성 명령어의 결과를 파일로 저장한다.

```bash
kubectl create service loadbalancer myservice \
  --tcp=80:80 \
  --dry-run=client \
  -o yaml > templates/service.yaml
```

이후 파일을 열어 불필요한 필드를 정리하고 Selector를 수정한다.

최종적인 파일은 다음과 같다.

**templates/service.yaml**

```yaml
apiVersion: v1
kind: Service

metadata:
  name: myservice

spec:
  type: LoadBalancer

  selector:
    app: nginx

  ports:
    - name: http
      port: 80
      targetPort: 80
      protocol: TCP
```

각 설정의 의미는 다음과 같다.

| 필드 | 설정 | 의미 |
|---|---|---|
| `kind` | Service | Kubernetes Service 생성 |
| `metadata.name` | myservice | Service 이름 |
| `spec.type` | LoadBalancer | LoadBalancer 타입 |
| `spec.selector.app` | nginx | `app=nginx` Pod 선택 |
| `ports.name` | http | Service Port 이름 |
| `ports.port` | 80 | Service가 제공하는 포트 |
| `ports.targetPort` | 80 | Pod로 전달할 포트 |
| `ports.protocol` | TCP | 통신 프로토콜 |

여기서 가장 중요한 부분은 다음 설정이다.

```yaml
selector:
  app: nginx
```

이 설정이 앞서 작성한 Pod의 Label과 정확히 일치해야 한다.

---

### Helm Chart의 전체 파일 확인하기

현재까지 작성한 Chart의 구조는 다음과 같다.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── pod.yaml
    └── service.yaml
```

각 파일의 내용을 다시 정리하면 다음과 같다.

#### Chart.yaml

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

#### values.yaml

```yaml
{}
```

#### templates/pod.yaml

```yaml
apiVersion: v1
kind: Pod

metadata:
  name: nginx
  labels:
    app: nginx

spec:
  containers:
    - name: nginx
      image: nginx:stable

      ports:
        - name: http
          containerPort: 80
          protocol: TCP

  restartPolicy: Always
```

#### templates/service.yaml

```yaml
apiVersion: v1
kind: Service

metadata:
  name: myservice

spec:
  type: LoadBalancer

  selector:
    app: nginx

  ports:
    - name: http
      port: 80
      targetPort: 80
      protocol: TCP
```

이제 Helm Chart에 필요한 기본 구성이 완성되었다.

현재는 Values를 이용한 동적 치환 기능이 없다.

즉 Helm Chart가 두 개의 Kubernetes 리소스를 그대로 생성하도록 구성한 상태이다.

이러한 Chart도 정상적인 Helm Chart로 사용할 수 있다.

---

### helm lint로 Chart 검증하기

이제 작성한 Chart에 문제가 없는지 확인해보자.

현재 위치가 `myapp` 디렉터리라면 다음 명령어를 실행한다.

```bash
helm lint .
```

**출력 예시**

```text
==> Linting .
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed
```

이 결과는 Helm이 Chart를 검사했으며 실패한 항목이 없음을 의미한다.

`icon is recommended`는 Chart에 아이콘을 추가하면 좋겠다는 권장사항이다.

이번처럼 간단한 Chart에서는 반드시 아이콘을 추가할 필요가 없다.

다만 여기서 주의할 점이 있다.

**`helm lint`가 성공했다고 해서 Kubernetes에서 Pod와 Service가 정상적으로 연결된다는 의미는 아니다.**

예를 들어 다음과 같은 설정이 있다고 가정하자.

Pod:

```yaml
labels:
  app: nginx
```

Service:

```yaml
selector:
  app: myservice
```

이러한 구성은 Kubernetes YAML 문법상 유효하다.

따라서 Lint 검사가 성공할 수 있다.

하지만 Service는 Nginx Pod를 선택하지 못한다.

즉 Lint는 Helm Chart의 기본적인 문제를 검사할 수 있지만, Kubernetes 리소스 간 논리적 관계를 모두 검증하지는 못한다.

그래서 실제 설치 이후 Service Endpoint까지 확인하는 과정이 필요하다.

---

### helm template으로 Kubernetes Manifest 확인하기

Helm Chart를 실제로 설치하기 전에 렌더링된 Manifest를 확인할 수 있다.

이때 사용하는 명령어가 `helm template`이다.

기본 문법은 다음과 같다.

```bash
helm template RELEASE_NAME CHART_PATH
```

예를 들어 다음과 같이 실행한다.

```bash
helm template myfirst-app .
```

이 명령어는 현재 Chart를 `myfirst-app`이라는 Release 이름으로 렌더링한다.

실제 Kubernetes 클러스터에 리소스를 생성하지는 않는다.

출력에는 Pod와 Service의 Kubernetes Manifest가 포함된다.

**출력 예시**

```yaml
---
# Source: myapp/templates/pod.yaml
apiVersion: v1
kind: Pod

metadata:
  name: nginx
  labels:
    app: nginx

spec:
  containers:
    - name: nginx
      image: nginx:stable

      ports:
        - name: http
          containerPort: 80
          protocol: TCP

  restartPolicy: Always

---
# Source: myapp/templates/service.yaml
apiVersion: v1
kind: Service

metadata:
  name: myservice

spec:
  type: LoadBalancer

  selector:
    app: nginx

  ports:
    - name: http
      port: 80
      targetPort: 80
      protocol: TCP
```

여기서 `---`는 YAML 문서를 구분하는 구분자이다.

또한 다음과 같은 주석이 포함되어 있다.

```yaml
# Source: myapp/templates/pod.yaml
```

이 주석은 해당 Kubernetes Manifest가 어떤 Chart Template에서 생성되었는지 나타낸다.

`helm template`은 Chart가 실제로 어떤 Kubernetes YAML로 변환되는지 확인할 수 있다는 점에서 중요하다.

특히 Values와 Template을 사용하는 복잡한 Chart에서는 배포 전에 반드시 확인하는 것이 좋다.

Helm은 Chart에 포함된 Template 파일들을 렌더링하여 Kubernetes Manifest를 생성한다.

---

### Helm Chart 설치하기

이제 실제 Kubernetes 클러스터에 Chart를 설치해보자.

먼저 별도의 Namespace를 생성한다.

```bash
kubectl create namespace helm-lab
```

**출력 예시**

```text
namespace/helm-lab created
```

다음으로 현재 Chart를 설치한다.

```bash
helm install myfirst-app . \
  -n helm-lab
```

이 명령어의 의미는 다음과 같다.

| 구성 요소 | 의미 |
|---|---|
| `helm install` | 새로운 Release 설치 |
| `myfirst-app` | Release 이름 |
| `.` | 현재 디렉터리의 Chart 사용 |
| `-n helm-lab` | 설치 대상 Namespace |

여기서 `myfirst-app`은 Release 이름이다.

`myapp`은 `Chart.yaml`에 정의한 Chart 이름이다.

두 개념은 서로 다르다.

정상적으로 설치되면 다음과 유사한 결과가 출력될 수 있다.

**출력 예시**

```text
NAME: myfirst-app
NAMESPACE: helm-lab
STATUS: deployed
REVISION: 1
```

이 결과는 Helm이 Release를 생성했다는 의미이다.

하지만 실제 Pod가 정상적으로 실행되고 Service를 통해 접근할 수 있는지는 아직 확인하지 않았다.

따라서 이후 Kubernetes 리소스를 조회해야 한다.

---

### Helm Release 확인하기

설치된 Release 목록을 확인한다.

```bash
helm list -n helm-lab
```

**출력 예시**

```text
NAME          NAMESPACE   REVISION   STATUS     CHART
myfirst-app   helm-lab    1          deployed   myapp-0.1.0
```

여기서 중요한 정보는 다음과 같다.

| 필드 | 의미 |
|---|---|
| NAME | Release 이름 |
| NAMESPACE | Release가 설치된 Namespace |
| REVISION | Release Revision |
| STATUS | Helm Release 상태 |
| CHART | Chart 이름 및 Chart Version |

`CHART` 항목에는 다음과 같은 값이 표시된다.

```text
myapp-0.1.0
```

이 값은 `Chart.yaml`에 정의했던 설정을 기반으로 한다.

```yaml
name: myapp
version: 0.1.0
```

또한 최초 설치이므로 Revision은 1이다.

이후 Upgrade를 수행하면 새로운 Revision이 생성될 수 있다.

---

### Kubernetes에 생성된 Pod 확인하기

Helm Release가 생성되었다면 실제 Pod를 조회한다.

```bash
kubectl get pods -n helm-lab
```

Nginx 이미지가 정상적으로 다운로드되고 Pod가 실행되었다면 다음과 같은 결과가 나타날 수 있다.

**출력 예시**

```text
NAME    READY   STATUS    RESTARTS   AGE
nginx   1/1     Running   0          30s
```

여기서 `nginx`라는 이름의 Pod가 생성되었다.

이 이름은 `templates/pod.yaml`에서 지정한 값이다.

```yaml
metadata:
  name: nginx
```

컨테이너 이미지도 마찬가지이다.

```yaml
containers:
  - name: nginx
    image: nginx:stable
```

Helm은 Template에서 생성한 Manifest를 Kubernetes API Server에 전달한다.

Kubernetes는 해당 Manifest에 따라 Pod를 생성한다.

즉 Helm이 Nginx 컨테이너를 직접 실행하는 것은 아니다.

Helm은 Kubernetes에 리소스 생성을 요청하고, 실제 컨테이너 실행은 Kubernetes가 수행한다.

---

### Helm이 생성한 Pod의 YAML 확인하기

이제 실제 Kubernetes에 생성된 Pod의 YAML을 확인해보자.

```bash
kubectl get pod nginx \
  -n helm-lab \
  -o yaml
```

출력에는 Pod의 메타데이터와 실제 상태 등이 포함된다.

여기서 다음과 같은 메타데이터를 확인할 수 있다.

```yaml
metadata:
  name: nginx
  namespace: helm-lab

  labels:
    app: nginx
    app.kubernetes.io/managed-by: Helm

  annotations:
    meta.helm.sh/release-name: myfirst-app
    meta.helm.sh/release-namespace: helm-lab
```

이 정보는 Helm이 생성한 리소스의 소유권을 식별하는 데 사용된다.

특히 다음 Annotation이 중요하다.

```yaml
meta.helm.sh/release-name: myfirst-app
```

이 값은 해당 리소스가 어떤 Helm Release에 속해 있는지를 나타낸다.

다음 Annotation도 확인할 수 있다.

```yaml
meta.helm.sh/release-namespace: helm-lab
```

이 값은 Release가 설치된 Namespace를 나타낸다.

또한 Helm은 리소스의 관리 주체를 식별하기 위해 다음 Label을 활용한다.

```yaml
app.kubernetes.io/managed-by: Helm
```

Helm은 Release에 속한 리소스를 관리하기 위해 이러한 소유권 메타데이터를 사용한다.

이러한 정보는 Helm으로 생성한 리소스와 다른 방법으로 생성한 리소스를 구분할 때 중요하다.

---

### Helm이 추가하는 메타데이터의 의미

Helm Release의 소유권 정보는 단순히 보기 좋은 설명용 데이터가 아니다.

Helm은 Install과 Upgrade 과정에서 기존 Kubernetes 리소스를 관리할 수 있는지 판단해야 한다.

예를 들어 다음과 같은 상황을 가정하자.

이미 Kubernetes에 `nginx`라는 Pod가 존재한다.

```bash
kubectl get pod nginx -n helm-lab
```

그런데 다른 Helm Release에서 같은 이름의 Pod를 생성하려고 한다.

이 경우 Helm은 기존 리소스가 해당 Release의 관리 대상인지 확인해야 한다.

그렇지 않으면 다른 애플리케이션이 사용하는 리소스를 의도하지 않게 덮어쓸 수 있기 때문이다.

Helm은 Release 소유권 정보를 이용하여 이러한 충돌을 방지한다.

따라서 다음과 같은 메타데이터는 중요한 역할을 수행한다.

| 메타데이터 | 역할 |
|---|---|
| `meta.helm.sh/release-name` | Release 이름 |
| `meta.helm.sh/release-namespace` | Release Namespace |
| `app.kubernetes.io/managed-by` | 관리 주체 식별 |

다만 Helm이 추가하는 소유권 메타데이터와 Chart 작성자가 직접 정의하는 Label을 구분해야 한다.

예를 들어 다음 Label은 이번 Chart에서 직접 작성했다.

```yaml
app: nginx
```

이 Label은 Service가 Pod를 선택하기 위해 사용한다.

반면 Helm Release 소유권 메타데이터는 해당 리소스를 어떤 Release가 관리하는지 식별하기 위한 것이다.

두 메타데이터는 사용 목적이 다르다.

---

### Kubernetes Service 확인하기

이제 Service가 생성되었는지 확인한다.

```bash
kubectl get services -n helm-lab
```

**출력 예시**

```text
NAME        TYPE           CLUSTER-IP      EXTERNAL-IP
myservice   LoadBalancer   10.96.100.10    <pending>
```

여기서 Service 이름은 `myservice`이다.

이는 `templates/service.yaml`에 지정한 값이다.

```yaml
metadata:
  name: myservice
```

Service 타입은 LoadBalancer이다.

```yaml
spec:
  type: LoadBalancer
```

따라서 Kubernetes는 외부 접근을 위한 LoadBalancer 구성을 요청한다.

하지만 로컬 Minikube 환경에서는 `EXTERNAL-IP`가 `<pending>`으로 표시될 수 있다.

이 상태는 LoadBalancer Service 자체가 잘못되었다는 의미가 아니다.

외부 LoadBalancer를 제공하는 구성 요소가 아직 외부 IP를 할당하지 않았을 수 있다는 의미이다.

---

### Service와 Pod가 연결되었는지 확인하기

Service가 생성되었다고 해서 Pod와 정상적으로 연결되었다는 사실까지 보장되지는 않는다.

앞에서 설명한 것처럼 Service의 Selector와 Pod의 Label이 일치해야 한다.

이번에 작성한 Pod의 Label은 다음과 같다.

```yaml
labels:
  app: nginx
```

Service의 Selector도 다음과 같다.

```yaml
selector:
  app: nginx
```

따라서 Service는 Nginx Pod를 선택할 수 있다.

실제로 연결된 Endpoint를 확인해보자.

```bash
kubectl get endpoints myservice \
  -n helm-lab
```

**출력 예시**

```text
NAME        ENDPOINTS       AGE
myservice   10.244.0.5:80   1m
```

이 결과는 Service가 Nginx Pod로 요청을 전달할 수 있는 Endpoint를 가지고 있음을 나타낸다.

실제 Pod IP는 Kubernetes 환경에 따라 달라진다.

최신 Kubernetes에서는 EndpointSlice를 이용하여 Service의 Endpoint 정보를 관리하므로 다음 명령어도 함께 사용할 수 있다.

```bash
kubectl get endpointslices \
  -n helm-lab \
  -l kubernetes.io/service-name=myservice
```

이렇게 하면 Service와 연결된 EndpointSlice를 확인할 수 있다.

만약 Selector가 잘못되었다면 Endpoint가 비어 있을 수 있다.

예를 들어 다음과 같은 구성이다.

```yaml
selector:
  app: myservice
```

반면 Pod에는 다음 Label이 존재한다.

```yaml
labels:
  app: nginx
```

이 경우 Service가 Pod를 선택하지 못한다.

따라서 Service는 존재하지만 Nginx로 요청을 전달하지 못하는 상황이 발생할 수 있다.

**Kubernetes에서 네트워크 접속이 실패한다면 Service의 존재 여부뿐 아니라 Selector, Pod Label, Endpoint를 함께 확인해야 한다.**

---

### Minikube에서 LoadBalancer 접속하기

이제 Nginx에 실제로 접근해보자.

LoadBalancer Service는 일반적으로 외부에서 접근할 수 있는 IP를 제공하는 데 사용된다.

하지만 Minikube에서는 클라우드 환경과 달리 외부 LoadBalancer가 자동으로 제공되지 않을 수 있다.

이때 사용할 수 있는 기능이 `minikube tunnel`이다.

별도의 터미널을 실행하고 다음 명령어를 입력한다.

```bash
minikube tunnel
```

Minikube Tunnel은 로컬 시스템에서 LoadBalancer Service에 접근할 수 있도록 네트워크 경로를 구성한다.

환경에 따라 관리자 권한이 필요할 수 있다.

명령어를 실행한 터미널은 계속 열어 두어야 한다.

다시 다른 터미널에서 Service를 확인한다.

```bash
kubectl get svc myservice \
  -n helm-lab
```

**출력 예시**

```text
NAME        TYPE           CLUSTER-IP      EXTERNAL-IP
myservice   LoadBalancer   10.96.100.10    10.96.100.10
```

실제 출력되는 IP 주소는 환경에 따라 달라진다.

Minikube에서는 Tunnel을 사용하여 LoadBalancer Service에 접근할 수 있으며, 사용 중인 Driver와 운영체제의 네트워크 환경에 따라 접근 방식이 달라질 수 있다.

이제 브라우저에서 할당된 주소로 접근할 수 있다.

```text
http://10.96.100.10
```

정상적으로 연결된다면 Nginx 기본 웹 화면이 표시된다.

---

### Port Forwarding으로 접속하기

LoadBalancer의 External IP에 접근하기 어려운 환경이라면 Port Forwarding을 사용할 수 있다.

예를 들어 macOS에서 Minikube의 Docker Driver를 사용하는 경우 네트워크 구성에 따라 직접 접근이 제한될 수 있다.

이때 다음 명령어를 실행한다.

```bash
kubectl port-forward \
  -n helm-lab \
  svc/myservice \
  8080:80
```

이 명령어는 로컬 시스템의 8080 포트를 Kubernetes Service의 80 포트에 연결한다.

```mermaid
flowchart LR
    A["Browser localhost:8080"] --> B["kubectl port-forward"]

    B --> C["Service: myservice"]

    C --> D["Nginx Pod"]

    D --> E["Nginx Container: 80"]
```

이제 브라우저에서 다음 주소로 접근한다.

```text
http://localhost:8080
```

정상적으로 연결된다면 Nginx의 기본 페이지를 확인할 수 있다.

LoadBalancer와 Port Forwarding은 서로 다른 접근 방식이다.

| 구분 | LoadBalancer | Port Forwarding |
|---|---|---|
| 목적 | Service를 외부 네트워크에 노출 | 로컬 포트를 Kubernetes 리소스에 연결 |
| 사용 방식 | 외부 IP 및 LoadBalancer | `kubectl port-forward` |
| 로컬 Minikube | Tunnel이 필요할 수 있음 | 별도 외부 IP 없이 사용 가능 |
| 주요 활용 | 서비스 노출 | 로컬 개발 및 디버깅 |

이번처럼 단순히 Nginx의 실행 여부를 확인하는 상황에서는 Port Forwarding이 더 간단할 수 있다.

---

### Helm Chart에서 Values를 사용하지 않아도 될까?

이번에 작성한 Helm Chart에서는 `values.yaml`을 비워 두었다.

```yaml
{}
```

또한 Pod와 Service Template에서는 다음과 같은 Helm 표현식을 사용하지 않았다.

```text
{{ .Values.name }}
```

따라서 Helm이 Template을 렌더링하더라도 별도의 값 치환이 발생하지 않는다.

예를 들어 현재 Pod Template은 다음과 같다.

```yaml
apiVersion: v1
kind: Pod

metadata:
  name: nginx
  labels:
    app: nginx

spec:
  containers:
    - name: nginx
      image: nginx:stable

      ports:
        - containerPort: 80
```

Helm은 이 YAML을 Kubernetes Manifest로 생성할 수 있다.

그렇다면 일반적인 Kubernetes YAML을 `kubectl apply`로 배포하는 것과 어떤 차이가 있을까?

핵심적인 차이는 Helm이 **Release라는 관리 단위를 생성한다는 점**이다.

예를 들어 다음 명령어를 실행하면,

```bash
helm install myfirst-app .
```

Helm은 Chart를 설치하고 `myfirst-app`이라는 Release를 생성한다.

이후 다음과 같은 명령어를 사용할 수 있다.

```bash
helm list
```

```bash
helm history myfirst-app
```

```bash
helm get manifest myfirst-app
```

```bash
helm uninstall myfirst-app
```

즉 Template에 Values를 사용하지 않더라도 Helm의 Release 관리 기능은 활용할 수 있다.

다만 환경별 설정이나 재사용성을 높이려면 Values를 사용하는 방식이 더 유용하다.

---

### Helm Template을 사용하면 무엇이 달라질까?

현재는 Pod의 이름이 고정되어 있다.

```yaml
metadata:
  name: nginx
```

Service 이름도 고정되어 있다.

```yaml
metadata:
  name: myservice
```

이러한 방식에는 한계가 있다.

예를 들어 동일한 Namespace에 같은 Chart를 여러 번 설치한다고 가정하자.

첫 번째 Release는 다음과 같다.

```bash
helm install first-app .
```

두 번째 Release는 다음과 같다.

```bash
helm install second-app .
```

두 Release 모두 다음 Pod를 생성하려고 한다.

```text
nginx
```

Service도 동일한 이름을 사용한다.

```text
myservice
```

따라서 두 번째 설치에서는 기존 Kubernetes 리소스와 이름이 충돌할 수 있다.

이 문제를 해결하려면 Release 이름을 이용해 리소스 이름을 동적으로 생성하는 것이 좋다.

예를 들어 다음과 같이 작성할 수 있다.

```yaml
metadata:
  name: {{ .Release.Name }}-nginx
```

이 표현식은 Helm에서 제공하는 `.Release.Name` 값을 사용한다.

Release 이름이 `first-app`이라면 다음과 같이 렌더링된다.

```yaml
metadata:
  name: first-app-nginx
```

Release 이름이 `second-app`이라면 다음과 같이 렌더링된다.

```yaml
metadata:
  name: second-app-nginx
```

이처럼 Helm Template을 사용하면 동일한 Chart를 여러 Release로 설치할 때 발생하는 리소스 이름 충돌을 줄일 수 있다.

이번에는 Helm Chart의 가장 기본적인 구성에 집중했으며, 이러한 동적 설정은 Values와 Template의 관계를 이해할 때 더 자세히 살펴볼 수 있다.

---

### Pod를 직접 생성하는 방식의 한계

이번에는 Kubernetes Pod를 직접 생성하는 Chart를 작성했다.

```yaml
kind: Pod
```

하지만 실제 운영 환경에서는 일반적으로 Pod를 직접 생성하는 것보다 Deployment를 사용하는 것이 적절하다.

이유는 Kubernetes의 Controller를 활용할 수 있기 때문이다.

직접 생성한 Pod는 삭제되거나 Node 장애로 실행할 수 없게 되었을 때 원하는 Pod 수량을 유지해 주는 별도의 Workload Controller가 없다.

반면 Deployment는 ReplicaSet을 통해 원하는 Replica 수량을 유지한다.

예를 들어 다음과 같은 설정이 있다고 가정하자.

```yaml
apiVersion: apps/v1
kind: Deployment

metadata:
  name: nginx

spec:
  replicas: 3
```

Deployment는 세 개의 Pod를 유지하도록 Kubernetes에 원하는 상태를 선언한다.

```mermaid
flowchart TD
    A["Deployment"] --> B["ReplicaSet"]

    B --> C["Pod 1"]
    B --> D["Pod 2"]
    B --> E["Pod 3"]

    F["Pod 장애"] --> B
    B --> G["필요한 Pod 재생성"]
```

따라서 실무에서는 다음과 같이 구분할 수 있다.

| 구분 | 직접 생성한 Pod | Deployment |
|---|---|---|
| 주요 목적 | 단순 테스트, 일회성 확인 | 일반적인 애플리케이션 운영 |
| Replica 관리 | 직접 수행 | ReplicaSet 이용 |
| Pod 수량 유지 | Workload Controller 없음 | 원하는 Replica 수량 유지 |
| Rolling Update | 직접 관리 필요 | 지원 |
| 장애 대응 | 제한적 | Controller를 통한 복구 |
| 실무 활용 | 간단한 검증 | 웹 서버, API 서버 등 |

이번 예제에서 Pod를 직접 생성한 이유는 Helm Chart가 Kubernetes 리소스를 어떻게 배포하는지 단순하게 이해하기 위해서이다.

실제 Spring Boot API 서버나 Nginx 웹 서버를 운영할 때는 Deployment를 사용하는 것이 일반적이다.

---

### Helm Chart 개발 시 고려해야 할 10가지 사항

직접 Helm Chart를 작성할 때는 단순히 `helm install`에 성공하는 것보다 리소스의 관리 가능성과 재사용성을 함께 고려해야 한다.

| 번호 | 고려사항 | 이유 및 적용 방법 |
|---|---|---|
| 1 | Chart 메타데이터 관리 | `Chart.yaml`의 이름과 버전을 명확하게 정의하여 변경 이력을 관리한다. |
| 2 | Chart 검사 | `helm lint`를 이용하여 기본적인 구조와 Template 오류를 확인한다. |
| 3 | Manifest 사전 확인 | `helm template`으로 최종 Kubernetes 리소스 정의를 검토한다. |
| 4 | Label과 Selector 일치 | Service가 올바른 Pod를 선택할 수 있도록 설정한다. |
| 5 | Release별 리소스 이름 구분 | `.Release.Name` 등을 이용하여 이름 충돌을 방지한다. |
| 6 | 이미지 버전 관리 | 재현 가능한 배포를 위해 이미지 태그나 Digest를 명시적으로 관리한다. |
| 7 | Deployment 활용 | 운영용 애플리케이션에는 Pod 수량 유지와 Rolling Update를 지원하는 Controller를 사용한다. |
| 8 | Resource Requests 및 Limits | 애플리케이션이 사용할 CPU와 Memory를 적절하게 설정한다. |
| 9 | Network 접근 방식 구분 | ClusterIP, NodePort, LoadBalancer, Port Forwarding의 목적을 구분한다. |
| 10 | 배포 후 상태 검증 | Helm Release뿐 아니라 Pod, Service, Endpoint, 실제 HTTP 응답까지 확인한다. |

이 중에서 특히 중요한 항목을 조금 더 살펴보자.

#### 이미지 버전을 고정하는 이유

현재 예제에서는 다음 이미지를 사용한다.

```yaml
image: nginx:stable
```

`stable`과 같은 이동 가능한 태그는 시간이 지나면 다른 이미지 내용을 가리킬 수 있다.

따라서 동일한 Chart를 다시 설치해도 실제 실행 이미지가 달라질 가능성이 있다.

운영 환경에서는 검증한 이미지 버전을 명시하거나 이미지 Digest를 사용하는 방식이 재현성을 높이는 데 도움이 된다.

#### Resource Requests와 Limits를 설정하는 이유

이번 Pod Template에는 Resource 설정을 추가하지 않았다.

하지만 실제 운영에서는 다음과 같이 설정하는 것이 좋다.

```yaml
resources:
  requests:
    cpu: 100m
    memory: 128Mi

  limits:
    memory: 256Mi
```

`requests`는 Pod의 스케줄링과 자원 보장에 사용된다.

`limits`는 컨테이너의 자원 사용을 제한하는 데 사용된다.

CPU Limit은 상황에 따라 CPU Throttling을 유발할 수 있으므로 워크로드의 특성을 고려하여 설정해야 한다.

특히 JVM 기반 Spring Boot 애플리케이션은 Heap뿐 아니라 Metaspace, Thread Stack, Direct Memory 등의 사용량도 고려해야 한다.

따라서 단순히 Java Heap 크기와 Kubernetes Memory Limit을 동일하게 설정하는 것은 적절하지 않을 수 있다.

---

### Helm과 Kubernetes의 역할 구분하기

이번 과정에서 사용한 Helm과 Kubernetes의 역할을 정리해보자.

Helm은 Chart를 읽고 Kubernetes Manifest를 생성한다.

Kubernetes는 전달된 Manifest를 기반으로 실제 리소스를 생성하고 관리한다.

```mermaid
flowchart TD
    A["Chart.yaml"] --> D["Helm CLI"]
    B["values.yaml"] --> D
    C["templates/"] --> D

    D --> E["Template Rendering"]

    E --> F["Kubernetes Manifest"]

    F --> G["Kubernetes API Server"]

    G --> H["Pod"]
    G --> I["Service"]

    I --> J["EndpointSlice"]
    J --> H

    H --> K["Nginx Container"]
```

각 구성 요소의 책임은 다음과 같다.

| 구성 요소 | 역할 |
|---|---|
| Helm Chart | 애플리케이션 배포 정의 |
| Helm CLI | Template Rendering 및 Release 관리 |
| Kubernetes API Server | 리소스 생성 및 변경 요청 처리 |
| Scheduler | Pod를 실행할 Node 결정 |
| Kubelet | 컨테이너 실행 및 상태 관리 |
| Service | Pod에 대한 네트워크 접근 제공 |
| EndpointSlice | Service와 연결할 Endpoint 정보 관리 |

여기서 Helm은 컨테이너를 직접 실행하지 않는다.

Kubernetes도 Helm Chart의 Template 문법을 직접 해석하지 않는다.

Helm이 Template을 Kubernetes Manifest로 변환하고, Kubernetes가 그 Manifest를 이용해 리소스를 관리한다.

이 책임 구분을 이해하면 Helm을 사용할 때 발생하는 문제를 더 정확하게 분석할 수 있다.

---

### 배포 과정에서 발생할 수 있는 주요 문제

#### 1. helm lint는 성공하지만 Pod가 실행되지 않는 경우

Chart의 문법이 정상적이더라도 컨테이너 이미지 다운로드나 실행 과정에서 오류가 발생할 수 있다.

다음 명령어로 Pod 상태를 확인한다.

```bash
kubectl get pods -n helm-lab
```

Pod가 `ImagePullBackOff` 상태라면 다음 명령어로 상세 정보를 확인한다.

```bash
kubectl describe pod nginx -n helm-lab
```

출력의 Events 부분에서 이미지 다운로드 실패 원인을 확인할 수 있다.

#### 2. Service는 존재하지만 접속되지 않는 경우

먼저 Service를 확인한다.

```bash
kubectl get svc myservice -n helm-lab
```

다음으로 Endpoint를 확인한다.

```bash
kubectl get endpoints myservice -n helm-lab
```

Endpoint가 비어 있다면 Service Selector와 Pod Label을 확인해야 한다.

Pod의 Label을 조회한다.

```bash
kubectl get pod nginx \
  -n helm-lab \
  --show-labels
```

Service의 Selector를 확인한다.

```bash
kubectl get svc myservice \
  -n helm-lab \
  -o jsonpath='{.spec.selector}'
```

두 값이 일치하는지 비교한다.

#### 3. EXTERNAL-IP가 pending인 경우

Minikube에서는 LoadBalancer에 외부 IP가 자동으로 할당되지 않을 수 있다.

다음 명령어를 실행한다.

```bash
minikube tunnel
```

또는 Port Forwarding을 사용한다.

```bash
kubectl port-forward \
  -n helm-lab \
  svc/myservice \
  8080:80
```

#### 4. 두 번째 Release 설치가 실패하는 경우

현재 Chart에서는 Pod와 Service의 이름이 고정되어 있다.

```yaml
metadata:
  name: nginx
```

```yaml
metadata:
  name: myservice
```

따라서 동일한 Namespace에 다른 Release 이름으로 설치하면 기존 리소스와 이름이 충돌할 수 있다.

이 문제는 Template에서 Release 이름을 사용하도록 변경하여 해결할 수 있다.

```yaml
metadata:
  name: {{ .Release.Name }}-nginx
```

#### 5. Helm Release는 deployed인데 애플리케이션이 동작하지 않는 경우

Helm Release의 `deployed` 상태와 실제 애플리케이션의 정상 동작은 서로 다르다.

다음 항목들을 함께 확인해야 한다.

```bash
helm status myfirst-app -n helm-lab
```

```bash
kubectl get pods -n helm-lab
```

```bash
kubectl get svc -n helm-lab
```

```bash
kubectl get endpoints -n helm-lab
```

```bash
kubectl logs nginx -n helm-lab
```

이러한 명령어를 통해 Helm 배포 문제인지, Kubernetes 네트워크 문제인지, 애플리케이션 실행 문제인지 구분할 수 있다.

---

### Helm Chart 전체 실행 과정 정리

지금까지 작성한 Chart를 처음부터 생성하고 설치하는 과정을 명령어 중심으로 정리해보자.

#### 1. Chart 디렉터리 생성

```bash
mkdir -p myapp/templates
cd myapp
```

#### 2. Chart.yaml 작성

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

#### 3. values.yaml 작성

```yaml
{}
```

#### 4. Pod YAML 생성

```bash
kubectl run nginx \
  --image=nginx:stable \
  --port=80 \
  --labels=app=nginx \
  --dry-run=client \
  -o yaml > templates/pod.yaml
```

생성된 YAML을 확인하고 필요한 필드를 정리한다.

#### 5. Service YAML 생성

```bash
kubectl create service loadbalancer myservice \
  --tcp=80:80 \
  --dry-run=client \
  -o yaml > templates/service.yaml
```

이후 Service의 Selector를 수정한다.

```yaml
selector:
  app: nginx
```

#### 6. Chart 검사

```bash
helm lint .
```

#### 7. Manifest Rendering

```bash
helm template myfirst-app .
```

#### 8. Namespace 생성

```bash
kubectl create namespace helm-lab
```

#### 9. Helm Chart 설치

```bash
helm install myfirst-app . \
  -n helm-lab
```

#### 10. Release 확인

```bash
helm list -n helm-lab
```

#### 11. Pod 확인

```bash
kubectl get pods -n helm-lab
```

#### 12. Service 확인

```bash
kubectl get services -n helm-lab
```

#### 13. Service Endpoint 확인

```bash
kubectl get endpoints myservice \
  -n helm-lab
```

#### 14. Nginx 접속 확인

```bash
kubectl port-forward \
  -n helm-lab \
  svc/myservice \
  8080:80
```

브라우저에서 다음 주소로 접근한다.

```text
http://localhost:8080
```

#### 15. Release 삭제

더 이상 필요하지 않다면 다음 명령어로 Release를 제거한다.

```bash
helm uninstall myfirst-app \
  -n helm-lab
```

Helm이 관리하던 Pod와 Service가 삭제되었는지 확인한다.

```bash
kubectl get pods,services -n helm-lab
```

이렇게 하면 Helm Chart 생성부터 검사, 설치, 실행 확인, 삭제까지 전체 생명주기를 확인할 수 있다.

---

### 정리

Helm Chart는 Kubernetes 애플리케이션을 배포하기 위한 리소스 정의와 설정을 하나의 패키지로 관리하는 기능이다.

이번에는 Nginx Pod와 LoadBalancer Service를 생성하는 가장 간단한 Helm Chart를 직접 작성했다.

기본 구조는 다음과 같다.

```text
myapp/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── pod.yaml
    └── service.yaml
```

`Chart.yaml`은 Chart의 이름과 버전을 정의한다.

```yaml
apiVersion: v2
name: myapp
version: 0.1.0
```

`values.yaml`은 Template에 사용할 기본 설정값을 정의한다.

이번에는 아직 Values를 사용하지 않으므로 비워 두었다.

```yaml
{}
```

`templates/`에는 Kubernetes 리소스를 생성하기 위한 YAML 파일을 저장했다.

Pod는 Nginx 컨테이너를 실행하도록 구성했다.

```yaml
kind: Pod

metadata:
  name: nginx

  labels:
    app: nginx
```

Service는 LoadBalancer 타입으로 생성했다.

```yaml
kind: Service

metadata:
  name: myservice

spec:
  type: LoadBalancer

  selector:
    app: nginx
```

이때 중요한 점은 Pod의 Label과 Service의 Selector가 일치해야 한다는 것이다.

Service는 Pod의 이름이 아니라 Label을 이용하여 연결할 Pod를 선택한다.

따라서 Pod가 실행되고 Service가 존재하더라도 Label과 Selector가 일치하지 않으면 트래픽이 정상적으로 전달되지 않을 수 있다.

이후 `helm lint`를 이용하여 Chart를 검사했다.

```bash
helm lint .
```

`helm template`을 사용하면 실제 Kubernetes 리소스를 생성하지 않고 최종 Manifest를 확인할 수 있다.

```bash
helm template myfirst-app .
```

이러한 검증이 완료되면 `helm install`로 Chart를 설치한다.

```bash
helm install myfirst-app . \
  -n helm-lab
```

Helm은 Chart에 정의된 Kubernetes 리소스를 생성하고, `myfirst-app`이라는 Release를 관리한다.

실제로 생성된 리소스는 `kubectl`을 통해 확인할 수 있다.

```bash
kubectl get pods -n helm-lab
```

```bash
kubectl get services -n helm-lab
```

또한 Helm이 관리하는 리소스에는 Release 소유권을 식별하기 위한 메타데이터가 추가될 수 있다.

대표적으로 다음과 같은 정보이다.

```yaml
metadata:
  labels:
    app.kubernetes.io/managed-by: Helm

  annotations:
    meta.helm.sh/release-name: myfirst-app
    meta.helm.sh/release-namespace: helm-lab
```

이를 통해 Helm은 어떤 Release가 해당 Kubernetes 리소스를 관리하고 있는지 식별할 수 있다.

마지막으로 LoadBalancer Service에 접근하려면 실제 네트워크 환경을 고려해야 한다.

Minikube에서는 `minikube tunnel`을 사용하거나 `kubectl port-forward`로 로컬에서 Nginx에 접근할 수 있다.

이번에 사용한 주요 명령어는 다음과 같다.

| 명령어 | 역할 |
|---|---|
| `mkdir` | Chart 디렉터리 생성 |
| `kubectl run` | Pod 생성 또는 Manifest 작성 |
| `kubectl create service loadbalancer` | LoadBalancer Service 생성 또는 Manifest 작성 |
| `--dry-run=client` | 실제 생성 없이 객체 구성 |
| `-o yaml` | YAML 형식으로 출력 |
| `helm lint` | Chart 구조 및 Template 검사 |
| `helm template` | Kubernetes Manifest 렌더링 |
| `helm install` | Helm Chart 설치 |
| `helm list` | Release 목록 확인 |
| `helm status` | Release 상태 확인 |
| `kubectl get pods` | Pod 확인 |
| `kubectl get services` | Service 확인 |
| `kubectl get endpoints` | Service Endpoint 확인 |
| `minikube tunnel` | LoadBalancer 네트워크 접근 경로 구성 |
| `kubectl port-forward` | 로컬 포트와 Kubernetes 리소스 연결 |
| `helm uninstall` | Release 삭제 |

이번 예제에서는 Template에서 `.Values`를 사용하지 않았기 때문에 Helm Chart에 작성한 Kubernetes YAML이 거의 그대로 Manifest로 생성되었다.

하지만 실제 운영 환경에서는 동일한 Chart를 여러 Namespace와 Release에서 재사용해야 하는 경우가 많다.

따라서 리소스 이름, 컨테이너 이미지, 포트, Replica 수량, Resource Requests 등의 설정을 Values로 분리하는 것이 좋다.

**Helm Chart를 직접 작성하는 과정에서 가장 중요한 것은 Chart의 파일 구조를 이해하고, Template이 Kubernetes Manifest로 변환되는 과정과 Kubernetes 리소스 간 연결 관계를 정확하게 파악하는 것이다.**

이러한 기본 구조를 이해하면 이후 Values를 이용한 동적 설정, 공통 Template 작성, 환경별 배포, Chart 재사용 등의 기능도 자연스럽게 확장할 수 있다.

#### 한 줄 요약

> Helm Chart는 `Chart.yaml`, `values.yaml`, `templates/` 등을 이용하여 Kubernetes 리소스를 패키지로 관리한다. `kubectl --dry-run=client -o yaml`로 Pod와 Service의 기본 YAML을 생성할 수 있으며, `helm lint`와 `helm template`으로 검증한 후 `helm install`을 통해 Kubernetes에 배포할 수 있다. 이때 Service의 Selector와 Pod의 Label이 일치해야 하며, Helm이 생성한 Release의 상태와 Kubernetes 리소스의 실제 실행 상태를 함께 확인하는 것이 중요하다.
