---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: 컨트롤러
date: '2023-12-28 00:00:03 +0900'
categories:
- kubernetes-trending
comments: true

---

### 컨트롤러가 워크로드의 상태를 맞추는 방법

Pod를 한 번 생성하는 것과 애플리케이션을 계속 운영하는 것은 별개의 일이다. 컨트롤러는 현재 상태를 관찰하며 복제본 수, 버전 교체, 작업 완료 등 오브젝트에 명시한 조건을 만족시키도록 동작한다.

* toc
{:toc}

#### ReplicaSet의 template, replicas, selector

`template`은 새 Pod를 만들 때 사용할 명세, `replicas`는 유지할 개수, `selector`는 후보 Pod를 식별하는 규칙이다. 템플릿의 labels는 selector에 맞아야 한다. 동일한 selector를 가진 서로 다른 컨트롤러를 한 네임스페이스에 두면 의도치 않은 관리가 발생할 수 있다. 실제 소유 관계는 Pod의 `ownerReferences`로 확인한다.

```mermaid
flowchart TD
    Spec["ReplicaSet: replicas 3과 Pod 템플릿"] --> Compare["소유한 활성 Pod 수와 비교"]
    Compare -->|2개| Create["템플릿으로 Pod 1개 생성"]
    Compare -->|3개| Wait["다음 상태 변경 감시"]
    Compare -->|4개| Remove["여분의 Pod 정리"]
```

`replicas`를 3에서 2로 바꾸면 활성 Pod가 두 개로 줄고, 다시 3으로 올리면 템플릿으로 새 Pod가 하나 만들어진다. 복제본이 세 개인 상태에서 ReplicaSet의 템플릿만 v2로 바꾸면 이미 존재한 v1 Pod는 실행을 계속한다. 이후 장애로 대체할 Pod나 확장으로 추가할 Pod는 바뀐 템플릿에서 만들어지므로 한 ReplicaSet에서도 v1과 v2가 함께 실행되는 상황이 생길 수 있다.

기존 ReplicationController는 라벨의 동등 비교를 사용하며, ReplicaSet은 `matchLabels`와 `matchExpressions`를 사용할 수 있다. `In`과 `NotIn`에는 값 목록을, `Exists`와 `DoesNotExist`에는 키를 사용한다. 같은 selector 안의 요구사항은 모두 충족해야 한다. ReplicaSet만 수정하면 이미 실행 중인 Pod가 자동으로 새 이미지로 바뀌지 않는다. 일반적인 웹 배포에서는 Deployment가 버전마다 ReplicaSet을 관리한다. [Kubernetes 워크로드](https://kubernetes.io/docs/concepts/workloads/)

##### ReplicaSet의 selector와 대체 Pod 확인하기

다음 매니페스트를 `replica-demo.yaml`로 저장한다. `matchLabels`와 `matchExpressions`를 모두 통과해야 하므로 `app=replica-demo`이면서 `track=stable`인 Pod가 대상이다. 템플릿의 라벨도 두 조건을 만족한다.

```yaml
apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: replica-demo
spec:
  replicas: 2
  selector:
    matchLabels:
      app: replica-demo
    matchExpressions:
      - key: track
        operator: In
        values: ["stable"]
  template:
    metadata:
      labels:
        app: replica-demo
        track: stable
    spec:
      containers:
        - name: worker
          image: busybox:1.37
          command: ["sleep", "3600"]
```

```bash
kubectl apply -f replica-demo.yaml
kubectl get rs replica-demo
kubectl get pods -l app=replica-demo,track=stable
kubectl scale rs/replica-demo --replicas=3
kubectl get rs replica-demo -w
```

격리된 실습 환경에서 목록에 나온 Pod 하나를 삭제한 뒤 다시 조회하면 이름과 UID가 다른 대체 Pod를 볼 수 있다. `kubectl describe pod`의 `Controlled By`에서 어느 ReplicaSet이 소유하는지도 확인한다. 같은 라벨을 가진 독립 Pod를 먼저 생성한 경우에는 ReplicaSet이 소유자 없는 Pod를 받아들일 수 있으므로, 다른 실습과 selector가 겹치지 않도록 한다. [ReplicaSet](https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/)

#### Deployment의 교체 전략

`Recreate`는 업데이트 시 구버전의 Pod를 종료한 뒤 새 버전을 올린다. 버전이 동시에 실행되기 어려운 환경에서 교체 시점을 명확히 할 수 있고, 종료부터 새 복제본 준비까지 요청을 처리할 Pod가 없는 구간이 생길 수 있다.

`RollingUpdate`는 새 ReplicaSet과 기존 ReplicaSet의 개수를 단계적으로 조정한다. `maxSurge`는 목표 개수보다 더 만들 수 있는 양이고 `maxUnavailable`은 업데이트 중 가용 상태가 아니어도 되는 양이다. 아래는 복제본 두 개와 `maxSurge: 1`, `maxUnavailable: 0`을 사용한 예시다. 여분 자원이 없거나 신버전의 readiness가 계속 실패하면 진행이 멈출 수 있다.

| 진행 상태 | v1 ReplicaSet 목표 수 | v2 ReplicaSet 목표 수 |
| --- | ---: | ---: |
| 변경 전 | 2 | 0 |
| 새 Pod 하나 생성 | 2 | 1 |
| 새 Pod가 가용 상태가 된 뒤 교체 계속 | 1 | 2 |
| 교체 완료 | 0 | 2 |

`minReadySeconds: 5`가 설정된 예제에서는 신버전 Pod가 Ready로 전환된 뒤 그 상태가 5초 동안 유지돼야 가용 상태로 집계된다. 백분율을 사용할 때는 `maxSurge`를 올림하고 `maxUnavailable`을 내림한다.

```mermaid
flowchart TD
    Old["시작: v1 2개가 요청 처리"] --> Extra["v1 2개와 새 v2 1개"]
    Extra --> Check{"v2가 가용 상태인가?"}
    Check -->|대기| Extra
    Check -->|예| Shift["v1 1개를 종료하고 다음 v2 생성"]
    Shift --> Done["완료: v2 2개가 요청 처리"]
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: rollout-web
spec:
  replicas: 2
  minReadySeconds: 5
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: rollout-web
  template:
    metadata:
      labels:
        app: rollout-web
    spec:
      containers:
        - name: web
          image: nginx:1.27-alpine
          readinessProbe:
            httpGet:
              path: /
              port: 80
            periodSeconds: 3
```

```bash
kubectl apply -f rollout-web.yaml
kubectl rollout status deployment/rollout-web --timeout=120s
kubectl set image deployment/rollout-web web=nginx:1.28-alpine
kubectl get rs,pods -l app=rollout-web
kubectl rollout status deployment/rollout-web --timeout=120s
kubectl rollout history deployment/rollout-web
kubectl rollout undo deployment/rollout-web
```

롤백은 보존된 리비전의 Pod 템플릿으로 배포를 다시 진행한다. 이미 실행된 DB 마이그레이션이나 외부 시스템 변경은 별도의 복구 절차가 필요하다. 롤아웃이 지연되면 Deployment 조건, 새 ReplicaSet의 생성 이벤트, 신버전 Pod의 readiness를 확인한다. [Deployment 업데이트와 롤백](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)

##### 같은 Deployment에서 Recreate 절차 비교하기

격리된 실습 네임스페이스에 위 예제를 전용 이름으로 적용한 상태에서 `spec.strategy`를 `type: Recreate`만 포함하도록 바꾼다. `rollingUpdate` 필드도 같이 제거한 뒤 매니페스트를 적용한다. 전략 변경만으로 기존 Pod의 이미지가 바뀌지는 않으므로, 이후 컨테이너의 이미지 태그를 변경하면서 `kubectl get rs,pods -w`를 관찰한다.

Recreate 업데이트에서는 이전 버전 Pod의 종료 시각과 새 ReplicaSet의 준비 시각 사이에 가용 복제본이 없는 구간이 있을 수 있다. RollingUpdate 실습에서는 새 버전 Pod가 가용해지는 과정과 이전 복제본의 감소 시점을 비교한다. 테스트에 Service를 연결했다면 같은 위치에서 요청을 보내면서 반환 코드까지 관찰할 수 있다.

#### Blue/Green과 Canary의 트래픽 전환

Blue/Green은 구버전과 신버전을 별도로 띄우고, 검증 후 서비스가 가리키는 대상을 바꾼다. 전환 전 두 버전의 용량이 필요하다. Canary는 소수의 요청부터 신버전으로 보내 보고 오류율이나 응답 시간을 비교하며 비중을 조정한다. Blue/Green에서는 버전별 Pod 라벨을 두고 운영 Service의 selector를 `version: v1`에서 `version: v2`로 바꿀 수 있다. 전환 전에는 테스트용 Service나 별도 호스트 경로로 신버전을 검증한다. Canary에서는 버전별 Service를 유지하면서 테스트 경로나 헤더 기반 규칙과 가중치를 함께 적용할 수 있다. 두 버전의 Pod를 한 Service selector에 묶는 방법도 있지만, 연결이 재사용되거나 세션 고정이 있으면 Pod 개수 비율을 HTTP 요청 비율로 해석하기 어렵다. 특정 비율을 재현하려면 가중치 라우팅을 지원하는 구현이 필요하다.

```mermaid
flowchart TD
    BlueGreen["Blue/Green: 전환 시점 결정"] --> Blue["전환 전: 구버전 Service"]
    BlueGreen --> Green["전환 후: 신버전 Service"]
    Canary["Canary: 같은 시점에 두 버전으로 분배"] --> Stable["예: 안정 버전 95%"]
    Canary --> Candidate["예: 후보 버전 5%"]
```

#### DaemonSet은 노드마다 Pod를 유지한다

노드 로그 수집이나 네트워크 플러그인처럼 배치 위치가 중요한 워크로드에 사용한다. 노드가 추가되면 DaemonSet의 selector, affinity, toleration 등 배치 조건에 해당하는 노드에 Pod가 추가된다. 노드마다 하나씩 유지하므로 여러 복제본을 한 노드에 모으는 ReplicaSet의 목적과 다르다.

```mermaid
flowchart LR
    DS["DaemonSet: 노드 에이전트"] --> A["조건을 충족하는 워커 A의 Pod"]
    DS --> B["조건을 충족하는 워커 B의 Pod"]
    DS -.->|배치 조건 불충족| C["워커 C"]
```

`nodeSelector`에 `kubernetes.io/os: linux`를 설정하면 Linux 노드마다 에이전트를 하나씩 실행할 수 있다. 노드별로 접근 주소가 필요할 때는 두 가지 경로를 구분한다. `hostPort: 18080`은 Pod가 실행 중인 노드의 18080번 포트를 그 컨테이너 포트와 연결하며, 이미 점유된 포트는 배치에 영향을 준다. NodePort Service에 `externalTrafficPolicy: Local`을 설정하면 외부 트래픽을 요청이 들어온 노드의 준비된 백엔드로 전달한다. 그 노드에서 사용할 수 있는 백엔드가 없다면 다른 노드로 대신 넘기지 않는다. [DaemonSet](https://kubernetes.io/docs/concepts/workloads/controllers/daemonset/) · [Service](https://kubernetes.io/docs/concepts/services-networking/service/)

```mermaid
flowchart TD
    Client["외부 클라이언트"] --> HostPort["에이전트가 실행된 노드의 hostPort"]
    HostPort --> Pod["해당 노드의 에이전트 Pod"]
    Client --> NodePort["Service NodePort: externalTrafficPolicy Local"]
    NodePort --> Local{"요청을 받은 노드에 전달 가능한 백엔드가 있는가?"}
    Local -->|있음| Pod
    Local -->|없음| Drop["전달할 로컬 대상 없음"]
```

##### DaemonSet이 배치된 노드 확인하기

`daemon-demo.yaml`은 Linux 노드마다 8080번을 수신하는 컨테이너를 만든다. 실습 노드의 포트 18080이 비어 있고 클러스터가 `hostPort` 사용을 허용하는 환경에서 적용한다.

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: daemon-demo
spec:
  selector:
    matchLabels:
      app: daemon-demo
  template:
    metadata:
      labels:
        app: daemon-demo
    spec:
      nodeSelector:
        kubernetes.io/os: linux
      containers:
        - name: agent
          image: busybox:1.37
          command:
            - sh
            - -c
            - |
              hostname > /tmp/index.html
              exec httpd -f -p 8080 -h /tmp
          ports:
            - name: http
              containerPort: 8080
              hostPort: 18080
```

```bash
kubectl apply -f daemon-demo.yaml
kubectl get nodes -L kubernetes.io/os
kubectl get daemonset daemon-demo
kubectl get pods -l app=daemon-demo -o wide
```

`DESIRED` 값과 노드 조건을 비교하고, `READY`가 부족하면 Pod 배치 이벤트를 확인한다. 노드 주소에 접근할 수 있다면 `http://노드IP:18080`으로 접속해 각 노드의 에이전트가 응답하는지 확인한다. 다른 애플리케이션의 Pod 수에 따라 자동으로 늘어나는 유형과 달리, 여기서는 DaemonSet 조건을 충족하는 노드 수가 목표 수를 정한다.

#### 노드가 중단되면 누가 대체 Pod를 만드는가

| 기존 Pod의 소유 관계 | 관찰할 복구 동작 |
| --- | --- |
| 단독 Pod | 노드가 사라져도 다른 노드로 옮길 컨트롤러가 없다 |
| ReplicaSet이 관리하는 Pod | 기존 Pod를 더 이상 활성 복제본으로 세지 않는 시점에 원하는 개수를 맞추려고 대체 Pod를 만든다 |
| DaemonSet이 관리하는 Pod | 노드별 에이전트 수를 맞춘다. 정상 노드의 에이전트 수를 늘려 장애 노드 몫을 대신하지 않는다 |
| Job이 관리하는 Pod | 작업 완료를 위해 실패·대체 규칙과 실행 제한에 따라 새 시도를 만든다 |

Pod의 재배치와 컨테이너 재시작은 따로 관찰한다. kubelet은 같은 Pod의 컨테이너를 재시작할 수 있고, 컨트롤러는 UID가 다른 Pod를 생성한다. [Kubernetes 워크로드](https://kubernetes.io/docs/concepts/workloads/) · [Job](https://kubernetes.io/docs/concepts/workloads/controllers/job/)

#### Job과 CronJob은 작업 완료를 추적한다

Job의 `completions`는 필요한 성공 횟수, `parallelism`은 동시에 활성 상태로 둘 작업 수의 목표다. `backoffLimit`은 실패 재시도에 관여하고 `activeDeadlineSeconds`는 Job 전체에 허용된 실행 시간이다. Pod의 `restartPolicy`를 `OnFailure`로 두면 컨테이너 재시작도 가능하고, `Never`로 두면 실패한 Pod와 이후 시도를 구분해 볼 수 있다.

예를 들어 `completions: 6`과 `parallelism: 2`라면 최대 두 개를 병렬로 처리하면서 성공 여섯 건을 채운다. 작업 전체가 `activeDeadlineSeconds`에 도달하면 아직 성공 횟수가 남아 있어도 Job이 실패할 수 있다.

CronJob은 일정마다 Job을 생성한다. `suspend: true`는 이후 일정에 따른 Job 생성을 일시 정지하고 진행 중인 Job은 계속 실행하도록 둔다. `Allow`는 이전 작업과 겹칠 수 있게 하고, `Forbid`는 이전 작업이 실행 중일 때 겹치는 실행을 건너뛰며, `Replace`는 이전 작업을 새로운 실행으로 바꾼다. 정책은 같은 CronJob에서 만든 Job에 적용된다. 일정에 따른 실행이 누락되거나 중복되는 상황에 대비해 작업에서 같은 입력을 다시 처리할 수 있도록 구성한다.

```mermaid
flowchart TD
    Schedule["CronJob 일정 도달"] --> CreateJob["동시성 정책을 확인하고 Job 생성"]
    CreateJob --> Pods["Job이 parallelism 범위에서 Pod 실행"]
    Pods -->|성공 횟수 충족| Success["Job 완료"]
    Pods -->|실패 또는 제한 시간 초과| Retry["재시도 조건을 평가하거나 Job 실패 처리"]
```

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: sample-report
spec:
  schedule: "*/15 * * * *"
  timeZone: Asia/Seoul
  concurrencyPolicy: Forbid
  startingDeadlineSeconds: 120
  successfulJobsHistoryLimit: 2
  failedJobsHistoryLimit: 1
  jobTemplate:
    spec:
      completions: 1
      parallelism: 1
      backoffLimit: 2
      activeDeadlineSeconds: 180
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: report
              image: busybox:1.37
              command: ["sh", "-c", "echo report-started; date"]
```

##### 한 번 실행하는 Job의 병렬 처리 확인하기

CronJob의 일정을 기다릴 필요 없이 한 번만 실행한다면 `Job`을 직접 만든다. 다음 `parallel-demo.yaml`은 두 개씩 실행해 총 여섯 건의 성공을 수집한다. `activeDeadlineSeconds`는 개별 컨테이너가 실행되는 시간 대신 Job 전체를 제한한다.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: parallel-demo
spec:
  completions: 6
  parallelism: 2
  backoffLimit: 2
  activeDeadlineSeconds: 180
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: echo
          image: busybox:1.37
          command: ["sh", "-c", "hostname; sleep 8; date"]
```

```bash
kubectl apply -f parallel-demo.yaml
kubectl get pods -l batch.kubernetes.io/job-name=parallel-demo -w
# 다른 터미널에서 완료 여부를 확인한다.
kubectl wait --for=condition=complete job/parallel-demo --timeout=180s
kubectl get jobs parallel-demo
```

Pod의 `Completed` 표시와 Job의 `COMPLETIONS` 값을 비교한다. 특정 Pod의 출력을 볼 때는 이름을 지정해 `kubectl logs`를 실행한다. 실패한 작업을 진단하려면 `kubectl describe job parallel-demo`에서 실행 제한과 완료 조건을 보고, 실패한 Pod의 종료 상태와 로그를 함께 확인한다.

##### CronJob 템플릿을 수동으로 실행하기

현재 안정 API인 `batch/v1`을 사용한다. `timeZone`은 Kubernetes 1.27부터 안정 기능이다. 다음 명령으로 예약 시간까지 기다리지 않고 템플릿을 시험할 수 있다. [Job](https://kubernetes.io/docs/concepts/workloads/controllers/job/) · [CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)

```bash
kubectl apply -f sample-report.yaml
kubectl create job sample-report-manual --from=cronjob/sample-report
kubectl wait --for=condition=complete job/sample-report-manual --timeout=120s
kubectl logs job/sample-report-manual
```
