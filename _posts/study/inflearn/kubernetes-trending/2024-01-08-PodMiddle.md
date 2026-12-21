---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: Pod - 중급
date: '2024-01-08 00:00:03 +0900'
categories:
- kubernetes-trending
comments: true

---

### Pod가 준비되고 종료될 때까지 추적하기

Pod 조회 결과에 `Running`이 보여도 애플리케이션이 요청을 받을 준비가 끝났는지는 별도로 봐야 한다. 스케줄러가 노드를 고르는 단계, kubelet이 컨테이너를 실행하는 단계, Service가 트래픽을 보낼 대상을 선택하는 단계에 각각 다른 상태가 기록된다.

* toc
{:toc}

#### Pod phase, conditions, 컨테이너 상태

| 관찰 대상 | 예시 | 확인하는 내용 |
| --- | --- | --- |
| `status.phase` | `Pending`, `Running`, `Succeeded`, `Failed`, `Unknown` | Pod 수명의 큰 단계 |
| `status.conditions` | `PodScheduled`, `Initialized`, `ContainersReady`, `Ready` | 개별 단계의 충족 여부와 전환 사유 |
| `containerStatuses[].state` | `Waiting`, `Running`, `Terminated` | 특정 컨테이너의 실행 상태 |
| `kubectl get pods`의 STATUS | `Init:0/1`, `ContainerCreating`, `CrashLoopBackOff`, `Terminating` | 진단을 돕기 위해 CLI가 선택한 표시 |

노드 배치를 기다리거나 이미지가 다운로드되는 동안 Pod는 `Pending`일 수 있다. 일반 init 컨테이너들은 순서대로 완료된 뒤 앱 컨테이너가 시작한다. `Running` 단계는 모든 컨테이너가 만들어지고 최소 하나가 실행 중이거나 시작 또는 재시작 중이라는 뜻이다. 배치 작업처럼 모든 컨테이너가 성공적으로 종료하고 다시 시작할 일이 없으면 `Succeeded`가 된다. 모두 종료한 가운데 실패한 컨테이너가 있고 재시작하지 않으면 `Failed`가 된다. `Unknown`은 보통 노드와의 통신 문제로 상태를 얻기 어려울 때 나타날 수 있다.

```mermaid
flowchart TD
    Pending["Pending: 배치 또는 실행 준비 중"] --> Bound["PodScheduled: True"]
    Bound --> Waiting["이미지 다운로드 및 Pod 샌드박스·볼륨 준비"]
    Waiting --> Init["일반 init 컨테이너가 순서대로 완료"]
    Init --> Running["Running: 앱 컨테이너 실행 또는 재시작"]
    Running -->|조건 충족| Ready["Ready: 트래픽을 받을 조건 충족"]
    Running -->|준비 전 또는 반복 재시작| NotReady["Ready: False"]
    NotReady -->|준비 상태 회복| Ready
    Running --> Success["Succeeded: 성공 종료"]
    Running --> Failed["Failed: 실패 종료"]
    Bound -.->|상태를 확인하기 어려움| Unknown["Unknown"]
```

배치에 실패하면 `kubectl describe pod`에서 `FailedScheduling`을 본다. 이미지가 내려오지 않으면 `ErrImagePull` 또는 `ImagePullBackOff`와 그 이전 이벤트를 찾는다. 컨테이너가 반복 종료하면 `kubectl logs POD -c CONTAINER --previous`와 `lastState`에서 이전 종료 원인을 확인한다. 예를 들어 두 컨테이너 중 하나가 실행 중이고 다른 하나가 반복해서 종료된다면 Pod phase는 `Running`이어도 `Ready=False`일 수 있다. 컨테이너의 `restartCount`와 종료 사유, 종료 코드를 함께 보면 `CrashLoopBackOff` 표시가 가리키는 대상을 알 수 있다. 컨테이너 재시작은 같은 Pod 안에서 일어나며, 컨트롤러가 대체 Pod를 만들면 UID가 새로 부여된다. [Pod 수명 주기](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)

##### 초기화가 끝났는지 직접 확인하기

이 Pod는 init 컨테이너가 `emptyDir`에 파일을 쓴 뒤 앱 컨테이너가 같은 파일을 읽는다. 기동 단계에 머무르면 `status.initContainerStatuses`를, 앱이 시작한 뒤 준비되지 않으면 `status.containerStatuses`와 `status.conditions`를 함께 본다. `lastTransitionTime`은 조건 값이 최근 바뀐 시각이다. `Ready=False`에 이유가 `ContainersNotReady`라면 어느 컨테이너가 준비되지 않았는지 내려가서 확인한다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: init-demo
spec:
  volumes:
    - name: work
      emptyDir: {}
  initContainers:
    - name: prepare
      image: busybox:1.37
      command: ["sh", "-c", "date > /work/prepared"]
      volumeMounts:
        - name: work
          mountPath: /work
  containers:
    - name: app
      image: busybox:1.37
      command: ["sh", "-c", "cat /work/prepared && exec sleep 3600"]
      volumeMounts:
        - name: work
          mountPath: /work
```

`kubectl describe pod init-demo`에서 init 컨테이너의 종료 코드와 시간, `kubectl logs init-demo -c app`에서 초기화 결과를 확인한다. init 단계가 실패했다면 `kubectl logs init-demo -c prepare`로 해당 단계의 로그를 본다. [Init Containers](https://kubernetes.io/docs/concepts/workloads/pods/init-containers/)

#### 종료 신호와 트래픽 정리

Pod가 삭제되면 API에는 삭제 시각이 기록되고, kubelet은 종료 유예 시간 안에서 `preStop` 훅이 있다면 실행한 뒤 컨테이너 런타임에 종료를 요청한다. 일반적으로 앱은 SIGTERM을 받아 신규 작업을 멈추고 처리 중인 요청을 정리한다. `terminationGracePeriodSeconds`는 `preStop`과 앱의 종료 처리가 공유하는 유예 시간이다. 그 시간이 지나도 남은 프로세스는 강제 종료될 수 있다. EndpointSlice에 종료 상태와 준비 상태가 반영되는 과정은 노드의 종료 처리와 병행된다. 연결을 받아온 프록시와 클라이언트가 상태 변화를 반영할 시간까지 포함해 애플리케이션의 종료 로그와 오류율을 확인한다.

```mermaid
flowchart TD
    Delete["Pod 삭제 요청"] --> Endpoint["EndpointSlice에 종료 상태 반영"]
    Delete --> Grace["kubelet의 유예 종료 시작"]
    Grace --> PreStop["설정된 preStop 실행"]
    PreStop --> Signal["종료 신호 전달"]
    Signal --> Drain["애플리케이션의 요청 마무리"]
    Signal --> Force["유예 시간이 지난 뒤 남은 프로세스 종료"]
```

#### Probe가 실패했을 때 달라지는 것

| Probe | 질문 | 실패가 임계치에 도달하면 |
| --- | --- | --- |
| startup | 애플리케이션이 기동을 마쳤는가 | kubelet이 컨테이너를 종료하고 재시작 정책을 적용한다 |
| readiness | 지금 이 컨테이너가 요청을 받을 수 있는가 | Pod가 준비되지 않은 상태로 표시되고 일반적인 Service 경로에서 제외된다 |
| liveness | 이 프로세스가 계속 동작할 수 있는가 | kubelet이 컨테이너를 종료하고 재시작 정책을 적용한다 |

startup probe를 설정하면 성공할 때까지 readiness와 liveness가 시작되지 않는다. HTTP probe는 보통 200번대와 300번대 응답을 성공으로 보고, exec probe는 종료 코드 0을 성공으로 본다. TCP probe는 포트 연결 가능 여부를 확인하고 gRPC probe는 gRPC Health Checking 응답을 사용한다. `initialDelaySeconds`, `periodSeconds`, `timeoutSeconds`, `failureThreshold`로 시점과 실패 기준을 조절한다. readiness의 `successThreshold`는 복구까지 연속 성공이 몇 번 필요한지 지정한다. startup과 liveness에서는 이 값을 1로 둔다.

```mermaid
flowchart TD
    Start["컨테이너 시작"] --> Startup{"startup probe 성공?"}
    Startup -->|임계치까지 실패| Restart["컨테이너 종료와 정책에 따른 재시작"]
    Startup -->|성공| Ready{"readiness probe"}
    Startup -->|성공| Live{"liveness probe"}
    Ready -->|성공| On["준비된 Service 대상"]
    Ready -->|실패| Off["요청 대상에서 제외"]
    Live -->|임계치까지 실패| Restart
```

아래 예제는 시작과 생존을 HTTP로 검사하고, 준비 여부는 `/tmp/ready` 파일로 제어한다. 실습용 NGINX의 루트 경로가 정상 응답해야 startup과 liveness가 통과한다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: probe-web
  labels:
    app: probe-web
spec:
  containers:
    - name: web
      image: nginx:1.28-alpine
      command: ["sh", "-c", "touch /tmp/ready; exec nginx -g 'daemon off;'"]
      startupProbe:
        httpGet: {path: /, port: 80}
        periodSeconds: 2
        failureThreshold: 15
      readinessProbe:
        exec:
          command: ["test", "-f", "/tmp/ready"]
        periodSeconds: 3
        failureThreshold: 2
        successThreshold: 3
      livenessProbe:
        httpGet: {path: /, port: 80}
        periodSeconds: 10
        failureThreshold: 3
---
apiVersion: v1
kind: Service
metadata:
  name: probe-web
spec:
  selector:
    app: probe-web
  ports:
    - port: 80
      targetPort: 80
```

```bash
kubectl apply -f probe-web.yaml
kubectl wait --for=condition=Ready pod/probe-web --timeout=90s
kubectl exec probe-web -- rm /tmp/ready
kubectl wait --for=condition=Ready=false pod/probe-web --timeout=30s
kubectl get endpointslices -l kubernetes.io/service-name=probe-web -o yaml
kubectl get pod probe-web
kubectl exec probe-web -- touch /tmp/ready
kubectl wait --for=condition=Ready pod/probe-web --timeout=30s
```

`endpoints[].conditions.ready`와 Pod의 재시작 횟수를 같이 보면 readiness가 실패했을 때 트래픽만 빠지는지 확인할 수 있다. readiness는 정상 상태로 돌아올 때 연속 세 번의 성공을 요구하도록 설정했다. 반면 liveness는 실패 임계치를 넘으면 컨테이너를 다시 시작하므로 `kubectl get pod probe-web`의 재시작 횟수와 `lastState`로 차이를 확인할 수 있다. 실제 서비스의 liveness를 외부 DB 응답에 묶으면 DB 장애 동안 여러 컨테이너의 재시작이 겹칠 수 있다. 살아 있는 프로세스를 재시작할 상황과 일시적으로 트래픽을 차단할 상황을 구분해 검사한다. [Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)

#### QoS 등급과 노드 자원 압박

| 클래스 | 일반적인 컨테이너 수준 설정 |
| --- | --- |
| Guaranteed | 모든 컨테이너에 CPU와 메모리 request·limit가 각각 있고, 각 자원마다 request와 limit가 같다 |
| Burstable | Guaranteed 조건에 못 미치며, 하나 이상의 컨테이너에 CPU 또는 메모리의 request나 limit가 있다 |
| BestEffort | 컨테이너들에 CPU와 메모리의 request와 limit가 없다 |

limit만 지정한 경우 다른 기본 request가 없다면 그 limit가 request로 복사될 수 있다. 서버가 적용한 최종 값을 `kubectl get pod POD -o yaml`에서 확인한다. 노드가 메모리 압박을 받으면 kubelet은 사용량이 request를 초과하는지, Pod Priority, request 대비 사용량 등을 바탕으로 축출 대상을 정한다. 따라서 QoS 이름만 보고 정확한 축출 순서를 단정할 수 없다. 같은 Priority의 두 Pod가 모두 메모리 request를 초과한다면, 예를 들어 256Mi를 요청해 512Mi를 쓰는 Pod와 512Mi를 요청해 640Mi를 쓰는 Pod 중에는 초과 폭이 더 큰 앞쪽 Pod가 먼저 고려된다. kubelet이 축출하기 전에 노드에서 커널 OOM이 발생할 수도 있다. 커널의 OOM 선택과 kubelet의 축출 판단은 서로 다른 동작이다. 컨테이너가 자신의 메모리 limit를 초과해 `OOMKilled`된 경우는 노드 압박에 따른 Pod 축출과 구분한다. [Pod QoS Classes](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/) · [Node-pressure Eviction](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/)

```mermaid
flowchart TD
    Memory["메모리 관련 종료 발생"] --> Container["컨테이너가 자신의 memory limit에 도달"]
    Memory --> Node["노드가 메모리 압박을 감지"]
    Container --> OOM["컨테이너 lastState와 OOMKilled 확인"]
    Node --> Evicted["Pod 상태와 노드 이벤트에서 Evicted 확인"]
```

##### 리소스 선언을 비교해 실제 QoS 등급 보기

일반 컨테이너가 하나인 Pod에서 CPU request와 limit를 모두 `100m`, 메모리 request와 limit를 모두 `64Mi`로 설정하면 `Guaranteed`가 된다. 메모리 limit를 `128Mi`로 바꾸면 request와 달라져 `Burstable`이 된다. 두 자원 설정을 모두 생략하면 일반적으로 `BestEffort`가 되지만, 네임스페이스의 LimitRange가 기본값을 채우는 환경이라면 결과가 달라질 수 있다. `kubectl get pod POD -o jsonpath='{.status.qosClass}'`와 `kubectl get pod POD -o yaml`을 함께 보면 API에 반영된 값으로 분류를 확인할 수 있다.

#### 노드 선택은 자원과 배치 조건의 교집합

- `nodeName`은 특정 노드에 직접 할당할 때 사용한다. 기본 스케줄러의 필터링을 건너뛴다.
- `nodeSelector`는 지정한 노드 라벨과 정확히 일치해야 한다. `nodeAffinity`의 required 규칙은 후보를 제한하고 preferred 규칙은 점수에 반영된다. 같은 term 안의 expression은 모두 충족해야 하고 서로 다른 term은 하나라도 충족하면 된다. `nodeSelector`를 함께 설정하면 두 조건을 모두 충족해야 한다.
- `podAffinity`는 지정된 라벨의 다른 Pod가 있는 토폴로지에 가깝게 배치한다. `podAntiAffinity`는 함께 배치하기를 피한다. `topologyKey`를 `kubernetes.io/hostname`으로 지정하면 노드 단위, `topology.kubernetes.io/zone`으로 두면 가용 영역 단위로 평가한다. 빈 클러스터에서 자기 자신과 일치하는 첫 Pod를 배치하는 경우에는 교착을 방지하는 예외가 적용될 수 있다.
- Taint는 노드 쪽에 두는 제한이다. 대응하는 toleration이 있는 Pod는 후보로 남을 수 있다. 그 노드로 보내려면 node affinity나 selector를 추가한다. `NoSchedule`은 새 배치를 제한하고, `PreferNoSchedule`은 가능하면 피한다. `NoExecute`는 기존 Pod에도 적용되며 `tolerationSeconds`로 유예할 수 있다.

```mermaid
flowchart TD
    Pod["새 Pod"] --> Hard["requests, 필수 affinity, taint 조건 검사"]
    Hard -->|후보 없음| Pending["Pending: FailedScheduling 확인"]
    Hard -->|후보 있음| Score["선호 affinity 등으로 후보 점수 계산"]
    Score --> Node["선택한 노드에 할당"]
```

##### Pod를 같은 가용 영역에 두거나 서로 다른 노드에 두는 경우

영역 A의 노드에 `app=cache` Pod가 있고, 영역 B에는 같은 라벨의 Pod가 없다고 가정한다. `podAffinity`의 필수 조건으로 `app=cache`를 선택하고 `topology.kubernetes.io/zone`을 지정하면 새 서버는 영역 A의 다른 노드에도 배치될 수 있다. 같은 서버 복제본을 한 노드에 몰지 않으려면 해당 서버 라벨을 선택한 `podAntiAffinity`의 `topologyKey`에 `kubernetes.io/hostname`을 사용한다. 필수 조건을 충족하는 노드가 없다면 Pod가 대기하고, 선호 조건만 있으면 나머지 조건을 충족하는 노드로 배치될 수 있다.

##### 필수 Pod affinity가 노드 선택을 제한하는 예제

두 Pod를 `cache-affinity.yaml`에 저장해 같은 네임스페이스에 적용한다. `cache-affinity-api`에는 `app=cache-affinity-cache`인 Pod가 놓인 노드에서만 실행한다는 조건이 있다. 그 노드에 자원 여유가 없다면 다른 노드가 비어 있어도 새 Pod는 대기할 수 있다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: cache-affinity-cache
  labels:
    app: cache-affinity-cache
spec:
  containers:
    - name: worker
      image: busybox:1.37
      command: ["sleep", "3600"]
---
apiVersion: v1
kind: Pod
metadata:
  name: cache-affinity-api
  labels:
    app: cache-affinity-api
spec:
  affinity:
    podAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        - labelSelector:
            matchLabels:
              app: cache-affinity-cache
          topologyKey: kubernetes.io/hostname
  containers:
    - name: worker
      image: busybox:1.37
      command: ["sleep", "3600"]
```

`kubectl apply -f cache-affinity.yaml`을 실행하고 `kubectl get pod cache-affinity-cache cache-affinity-api -o wide`에서 두 `NODE` 값을 비교한다. 대상 Pod가 없을 때는 API Pod가 `Pending`에 머물 수 있고, `kubectl describe pod cache-affinity-api`에서 `FailedScheduling` 이유를 확인한다. `IgnoredDuringExecution`은 배치 후 대상 Pod의 라벨이나 위치가 바뀌어도 이 조건 때문에 실행 중인 API Pod를 재배치하지 않는다는 뜻이다.

##### 노드와 Pod의 라벨 조건을 함께 실습하기

아래 `nodeAffinity`의 `matchExpressions`는 노드 라벨을 본다. `In`은 값 목록 중 하나와 일치해야 하고 `Exists`는 키가 있어야 하며, 숫자 라벨에는 `Gt`와 `Lt`를 사용할 수 있다. 반면 `podAntiAffinity` 안의 `labelSelector`는 기존 Pod의 라벨을 비교한다. 노드의 `topologyKey` 값은 비교 단위를 정한다.

다음 예시는 `workload=compute` 노드만 사용한다. 그 안에서 `disk=ssd`를 선호하고, 같은 노드의 `app=report-worker` Pod를 가능하면 피한다. 실습용 노드에 `dedicated=compute:NoSchedule` taint가 설정되어 있다면 같은 값의 toleration으로 그 조건을 충족할 수 있다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: report-worker
  labels:
    app: report-worker
spec:
  tolerations:
    - key: dedicated
      operator: Equal
      value: compute
      effect: NoSchedule
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
          - matchExpressions:
              - key: workload
                operator: In
                values: ["compute"]
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 50
          preference:
            matchExpressions:
              - key: disk
                operator: In
                values: ["ssd"]
    podAntiAffinity:
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 80
          podAffinityTerm:
            labelSelector:
              matchLabels:
                app: report-worker
            topologyKey: kubernetes.io/hostname
  containers:
    - name: worker
      image: busybox:1.37
      command: ["sleep", "3600"]
      resources:
        requests:
          cpu: 100m
          memory: 64Mi
```

`kubectl get nodes -L workload,disk,topology.kubernetes.io/zone`으로 노드 라벨을 확인하고 `kubectl describe node NODE`에서 taint와 이미 할당된 자원을 확인한다. required anti-affinity를 노드 기준으로 적용하면 매칭되는 복제본 수가 사용 가능한 노드 수를 넘어설 때 일부 Pod가 `Pending`에 머물 수 있다. [Assigning Pods to Nodes](https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/)

##### NoExecute가 이미 배치된 Pod에 미치는 영향

`maintenance=planned:NoExecute` taint를 가진 노드에 Pod가 이미 실행되고 있다고 가정하자. 해당 taint에 대응하는 toleration을 설정하지 않은 Pod는 축출 대상이 된다. `tolerationSeconds: 60`을 지정한 Pod는 taint가 계속 있으면 60초 동안 유지된 뒤 축출되고, 시간이 지나기 전에 taint가 제거되면 이 규칙으로 인한 축출은 피한다. `tolerationSeconds`를 생략한 일치 toleration은 taint가 유지되어도 허용한다. [Taints and Tolerations](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/)

```mermaid
flowchart TD
    Node["이미 Pod가 실행 중인 노드에 NoExecute taint 적용"] --> Match{"일치하는 toleration이 있는가?"}
    Match -->|없음| Evict["축출 대상"]
    Match -->|있음| Duration{"tolerationSeconds가 있는가?"}
    Duration -->|없음| Stay["현재 Pod 유지"]
    Duration -->|있음| Wait["지정한 시간 동안 대기"]
    Wait -->|시간 내에 taint 제거| Stay
    Wait -->|시간이 지나도 taint 유지| Evict
```
