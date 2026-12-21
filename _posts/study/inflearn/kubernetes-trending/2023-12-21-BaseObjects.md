---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: 기본 오브젝트
date: '2023-12-21 00:00:03 +0900'
categories:
- kubernetes-trending
comments: true

---

### 기본 오브젝트로 웹 애플리케이션 구성하기

Pod는 컨테이너의 실행 환경을 지정한다. Service는 여러 Pod를 호출할 주소를 제공한다. Volume은 파일을 저장할 위치를 연결하고 ConfigMap과 Secret은 실행 설정을 넘긴다. 이 오브젝트들이 생성되는 네임스페이스에는 접근 범위와 자원 제한을 별도로 적용할 수 있다.

* toc
{:toc}

#### Pod의 네트워크와 노드 배치

Pod의 컨테이너들은 같은 노드에서 실행되고 IP 주소와 포트 공간을 공유한다. 컨테이너 A는 `localhost:8080`으로 같은 Pod의 컨테이너 B에 요청할 수 있다. 같은 주소와 포트에서 두 프로세스가 수신하면 포트가 충돌한다. `containerPort` 값은 사용할 포트를 설명하며, 프로세스가 실제로 그 포트에서 수신하도록 애플리케이션을 설정해야 한다. 새 Pod가 만들어지면 IP가 바뀔 수 있으므로 다른 애플리케이션이 반복해서 접근할 때는 Service를 둔다.

```mermaid
flowchart TD
    Client["다른 Pod의 클라이언트"] --> Service["Service: web"]
    Service -->|app=web 라벨로 대상 선택| Pod["Pod: 고유 IP와 공유 포트 공간"]
    Pod --> App["웹 컨테이너: 8080"]
    Pod --> Helper["보조 컨테이너"]
    Helper -->|localhost:8080| App
```

Pod의 labels는 `app: web`, `tier: frontend`처럼 용도나 역할을 나타낸다. Service의 selector에 두 키를 쓰면 두 조건을 모두 충족하는 같은 네임스페이스의 Pod가 후보가 된다. 배포와 서비스에 각각 selector가 있을 때 배포의 selector는 관리 대상을, 서비스의 selector는 트래픽 대상을 결정한다.

예를 들어 `app=web`인 Pod가 테스트와 운영에 모두 있다면 `app: web`과 환경 라벨을 함께 쓰는 Service가 한쪽 환경만 선택하게 할 수 있다. `kubectl -n objects-lab get pods -l app=web,tier=frontend`처럼 같은 라벨 조건을 조회해 어떤 Pod가 후보인지 먼저 확인한다.

스케줄러는 `resources.requests`와 노드의 할당 가능 자원, 제약 조건을 비교한다. 메모리 요청이 3Gi라면 기존 요청을 반영한 뒤 3Gi의 여유가 남은 노드가 필요하다. `limits`는 컨테이너 실행 중의 제한과 관련된다. CPU를 초과하면 일반적으로 스로틀링이 발생하고, 메모리 한도를 넘으면 OOM으로 종료될 수 있다. `nodeSelector`는 노드의 라벨과 일치해야 하는 배치 조건이고, `nodeName`을 지정하면 기본 스케줄러를 거치지 않고 그 이름을 가진 노드에 할당된다.

```mermaid
flowchart LR
    Request["Pod: 메모리 requests 3Gi"] --> Scheduler["스케줄러가 후보를 평가"]
    Scheduler -->|요청을 수용할 수 없음| A["노드 A: 1Gi 남음"]
    Scheduler -->|다른 조건도 충족| B["노드 B: 4Gi 남음"]
```

##### 두 컨테이너가 같은 Pod의 localhost를 사용하는 예제

다음 내용을 `pod-network.yaml`로 저장한다. `server`가 8080번에서 응답하고, `client`는 같은 Pod 안에서 `127.0.0.1:8080`으로 호출한다. 서버 컨테이너를 다른 Pod로 옮기면 같은 주소는 호출하는 Pod 자신을 가리키므로 그때는 Service 이름이나 대상 Pod IP를 사용한다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: pod-network
spec:
  containers:
    - name: server
      image: nginxinc/nginx-unprivileged:1.28-alpine
      ports:
        - containerPort: 8080
    - name: client
      image: busybox:1.37
      command: ["sleep", "3600"]
```

```bash
kubectl apply -f pod-network.yaml
kubectl wait --for=condition=Ready pod/pod-network --timeout=120s
kubectl exec pod-network -c client -- wget -qO- http://127.0.0.1:8080
kubectl get pod pod-network -o wide
```

`kubectl get pod -o wide`에 보이는 IP는 Pod에 할당된 주소다. 두 프로세스가 같은 인터페이스와 포트를 동시에 쓰려 한다면 애플리케이션 로그에서 포트 바인딩 실패를 확인한다. 서로 다른 Pod에 같은 컨테이너 포트를 쓰는 경우에는 각 Pod의 네트워크 네임스페이스가 따로 있다.

#### Service의 유형과 포트

| 유형 | 클라이언트가 호출하는 주소 | 확인할 점 |
| --- | --- | --- |
| ClusterIP | 클러스터 안에서 Service DNS 또는 가상 IP | selector, 대상 포트, EndpointSlice의 상태 |
| NodePort | 접근 가능한 노드 IP와 할당된 포트 | 방화벽, 노드 경로, `externalTrafficPolicy` |
| LoadBalancer | 로드 밸런서의 IP나 호스트 이름 | 로드 밸런서 구현, 외부 주소 할당, 백엔드 상태 |

서비스의 `port`는 클라이언트가 호출하는 포트이고 `targetPort`는 백엔드가 수신하는 포트다. `nodePort`를 별도로 지정하지 않으면 보통 API 서버가 범위 안에서 할당한다. LoadBalancer 구현은 환경에 따라 NodePort를 사용하거나 백엔드에 직접 전달할 수 있다. [Kubernetes Service](https://kubernetes.io/docs/concepts/services-networking/service/)

```mermaid
flowchart TD
    Inside["클러스터 내부 클라이언트"] --> Address["Service: web의 포트 80"]
    Outside["클러스터 외부 클라이언트"] --> NodePort["노드 IP와 NodePort"]
    Outside --> LB["외부 로드 밸런서"]
    NodePort --> Dataplane["서비스 구현이 백엔드 선택"]
    LB --> Dataplane
    Address --> Dataplane
    Dataplane --> A["Pod A: targetPort 8080"]
    Dataplane --> B["Pod B: targetPort 8080"]
```

다음 내용을 `web.yaml`로 저장한다. NGINX가 비특권 이미지에서 8080 포트를 수신하도록 구성된 예시다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
        tier: frontend
    spec:
      containers:
        - name: web
          image: nginxinc/nginx-unprivileged:1.28-alpine
          ports:
            - name: http
              containerPort: 8080
          resources:
            requests:
              cpu: 100m
              memory: 64Mi
            limits:
              memory: 128Mi
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
    tier: frontend
  ports:
    - name: http
      port: 80
      targetPort: http
```

```bash
kubectl create namespace objects-lab
kubectl -n objects-lab apply -f web.yaml
kubectl -n objects-lab get pods -l app=web -o wide
kubectl -n objects-lab get endpointslices -l kubernetes.io/service-name=web
kubectl -n objects-lab port-forward service/web 8080:80
```

다른 터미널에서 `curl http://127.0.0.1:8080`으로 응답을 확인한다. Service에 연결할 대상이 없다면 포트 전달부터 실패할 수 있다. Pod 라벨과 서비스 selector를 먼저 비교한다.

##### 같은 백엔드에 NodePort와 LoadBalancer로 접근하기

앞의 `web` Deployment를 그대로 두고 `app: web`, `tier: frontend`를 선택하는 Service를 추가한다. 다음 예시를 `web-exposure.yaml`로 저장한다. NodePort는 클러스터가 사용할 포트를 자동으로 선택하고, LoadBalancer의 외부 주소는 이를 지원하는 구현이 있을 때 할당된다. LoadBalancer 예제는 외부 주소 할당이 허용된 실습 클러스터에서 사용한다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web-nodeport
spec:
  type: NodePort
  selector:
    app: web
    tier: frontend
  ports:
    - name: http
      port: 80
      targetPort: http
---
apiVersion: v1
kind: Service
metadata:
  name: web-loadbalancer
spec:
  type: LoadBalancer
  selector:
    app: web
    tier: frontend
  ports:
    - name: http
      port: 80
      targetPort: http
```

`kubectl -n objects-lab apply -f web-exposure.yaml`을 실행한 뒤 `kubectl -n objects-lab get svc web-nodeport web-loadbalancer`로 주소를 비교한다. 예를 들어 NodePort가 30080이라면 접근 가능한 노드의 `노드IP:30080`으로 접속한다. LoadBalancer에는 할당된 IP나 호스트 이름의 80번 포트로 접속한다. 로컬 클러스터에서 `EXTERNAL-IP`가 계속 `<pending>`이면 로드 밸런서를 제공하는 구성요소가 있는지 살펴본다. 기존 ClusterIP Service까지 모두 같은 selector를 사용하므로 각 EndpointSlice의 백엔드 목록도 함께 비교할 수 있다.

#### Volume의 수명과 접근 범위

| 방식 | 데이터가 놓이는 곳 | 사용 예 |
| --- | --- | --- |
| `emptyDir` | Pod 수명에 묶인 저장 공간 | 임시 데이터, 같은 Pod의 컨테이너 간 파일 전달 |
| `hostPath` | 현재 노드의 특정 경로 | 노드 로그나 소켓이 필요한 에이전트 |
| `persistentVolumeClaim` | PVC에 바인딩된 PV의 실제 백엔드 | Pod 재생성 후에도 남겨야 하는 파일이나 DB 데이터 |

`emptyDir`는 컨테이너 재시작 후에도 남고 Pod가 제거되면 삭제된다. 아래에서는 writer가 `/write`에 생성한 파일을 reader가 `/read`에서 읽는다. `hostPath`의 경로는 노드마다 다를 수 있다. 다른 노드에서 같은 경로를 마운트해도 기존 파일을 가져오지 못할 수 있고, `Directory` 유형을 사용하면 디렉터리가 배치된 노드에 존재해야 한다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: shared-files
spec:
  volumes:
    - name: shared
      emptyDir: {}
  containers:
    - name: writer
      image: busybox:1.37
      command: ["sh", "-c", "date > /write/time.txt; sleep 3600"]
      volumeMounts:
        - name: shared
          mountPath: /write
    - name: reader
      image: busybox:1.37
      command: ["sleep", "3600"]
      volumeMounts:
        - name: shared
          mountPath: /read
          readOnly: true
```

```mermaid
flowchart LR
    Writer["writer: /write"] --> Shared["같은 Pod의 emptyDir"]
    Shared --> Reader["reader: /read"]
    Workload["영속 데이터가 필요한 Pod"] --> Claim["네임스페이스의 PVC"]
    Claim --> Volume["클러스터 범위의 PV"]
    Volume --> Storage["실제 디스크 또는 공유 파일시스템"]
```

로컬에서 `hostPath` 동작을 확인한다면 `Directory`는 경로가 이미 있어야 하며 `DirectoryOrCreate`는 없을 때 현재 노드에 디렉터리를 만든다. Pod가 교체돼 다른 노드에서 `DirectoryOrCreate`로 같은 경로를 만들어도 이전 노드의 파일은 복사되지 않는다. 실습용으로 노드의 기존 파일을 조회할 때는 마운트에 `readOnly: true`를 사용한다. [Kubernetes 볼륨 유형](https://kubernetes.io/docs/reference/storage/volume-types/)

PV는 클러스터의 저장 자원이고 PVC는 용량과 접근 모드 등의 요구사항이다. 관리자가 PV를 미리 만들거나 StorageClass의 프로비저너가 생성할 수 있다. 기본 StorageClass가 있는 환경에서 다음 PVC를 만들고, 같은 네임스페이스의 Pod에 `claimName: web-data`로 참조하면 된다. 볼륨의 데이터 보존은 PV의 회수 정책과 백엔드 구성에 따라 달라진다. [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: web-data
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
```

##### 파일이 실제로 남는 위치를 확인하기

`shared-files` Pod를 실행한 뒤 `kubectl exec shared-files -c reader -- cat /read/time.txt`를 실행하면 writer가 남긴 파일이 출력된다. 앱 두 개가 서로 다른 경로를 사용해도 Pod 명세에서 같은 볼륨 이름을 지정하면 파일을 공유한다. Pod를 다시 만들면 새 writer가 새 `emptyDir`에 현재 시각을 기록하므로 파일의 존재 여부와 함께 내용도 비교한다.

다음 예시를 `persistent-writer.yaml`로 저장하고 앞의 `web-data` PVC와 같은 네임스페이스에 적용한다. PVC가 `WaitForFirstConsumer`인 클래스를 사용한다면 이 Pod가 생긴 뒤에 바인딩이 시작될 수 있다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: persistent-writer
spec:
  containers:
    - name: writer
      image: busybox:1.37
      command: ["sh", "-c", "date >> /data/starts.txt; exec sleep 3600"]
      volumeMounts:
        - name: data
          mountPath: /data
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: web-data
```

실습 네임스페이스에서 `kubectl exec persistent-writer -- cat /data/starts.txt`로 기록을 본다. Pod만 교체한 뒤 동일한 PVC에 연결하면 이전 기록에 새 시각이 추가된다. PVC를 삭제할 때는 PV 회수 정책과 백엔드에 따라 데이터의 존속 여부가 달라진다.

#### ConfigMap과 Secret을 전달하는 방식

ConfigMap에는 로그 레벨이나 기능 플래그를 두고, Secret에는 인증에 쓰는 값을 둔다. Secret `data`의 Base64는 인코딩이다. 운영 환경에서는 접근을 RBAC로 제한하고 필요에 맞춰 저장 시 암호화를 설정한다. 환경 변수로 주입된 값은 컨테이너가 시작할 때 정해진다. 볼륨으로 투영한 파일은 kubelet 동기화 이후 갱신될 수 있지만, `subPath`로 마운트한 파일은 갱신을 받지 않는다. 애플리케이션도 파일을 다시 읽을 수 있어야 한다.

```mermaid
flowchart TD
    Config["ConfigMap: 앱의 일반 설정"] --> Env["환경 변수: 컨테이너 시작 시 반영"]
    Secret["Secret: 인증에 쓰는 값"] --> Env
    Config --> Files["볼륨 투영: 파일로 전달"]
    Secret --> Files
    Env --> App["애플리케이션이 읽음"]
    Files --> App
```

```bash
printf 'LOG_LEVEL=info\n' > app.env
kubectl -n objects-lab create configmap web-config --from-env-file=app.env
# 실습용 파일을 사용하고 실제 인증 정보는 저장소에 추가하지 않는다.
kubectl -n objects-lab create secret generic web-secret --from-file=token=./token.txt
```

컨테이너의 `env[].valueFrom.configMapKeyRef`로 `web-config`의 `LOG_LEVEL`을, `secretKeyRef`로 `web-secret`의 `token`을 선택할 수 있다. 파일로 쓰려면 Pod의 `volumes[].configMap.name` 또는 `volumes[].secret.secretName`으로 소스를 지정하고, 컨테이너의 `volumeMounts`에 경로를 적는다. `--from-file`을 주면 파일 내용 전체가 키 하나에, `--from-env-file`을 주면 파일의 각 키와 값이 별도 항목에 들어간다. [ConfigMap](https://kubernetes.io/docs/concepts/configuration/configmap/) · [Secret](https://kubernetes.io/docs/concepts/configuration/secret/)

##### 같은 이미지를 개발·운영 환경 설정으로 실행하기

같은 컨테이너 이미지를 두 환경에서 배포하면서 로그 레벨이나 서비스 주소만 다르게 줄 수 있다. 아래 Pod는 ConfigMap 전체를 `envFrom`으로 환경 변수에 가져오고, Secret의 `token` 키는 `/run/credentials/token` 파일로 읽는다. `token.txt`에는 로컬 실습에만 쓸 값을 준비한다. 파일 내용이 필요한 설정은 `--from-file=키=경로`로 키 한 개에 저장하고, 여러 환경 변수를 줄 단위로 정의한 설정은 `--from-env-file`로 가져온다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: config-reader
  namespace: objects-lab
spec:
  containers:
    - name: app
      image: busybox:1.37
      command: ["sleep", "3600"]
      envFrom:
        - configMapRef:
            name: web-config
      volumeMounts:
        - name: credentials
          mountPath: /run/credentials
          readOnly: true
  volumes:
    - name: credentials
      secret:
        secretName: web-secret
        items:
          - key: token
            path: token
```

파일 본문을 환경 변수 하나에 넣는 방법도 있다. `kubectl -n objects-lab create configmap web-file --from-file=app.conf`는 `app.conf`라는 키의 값에 파일 전체를 넣는다. `configMapKeyRef`로 이 키를 선택하면 예를 들어 `APP_CONFIG` 환경 변수 하나에 파일 본문이 들어간다. 같은 키를 볼륨으로 마운트했다면 `app.conf` 파일을 경로에서 직접 읽는다. 여러 줄 설정을 파일로 읽는 애플리케이션과, 값을 환경 변수에서 읽는 애플리케이션에 각각 맞는 방식이다.

앞 절에서 만든 `web-config`와 `web-secret`이 있는 상태에서 이 매니페스트를 적용한다. `kubectl -n objects-lab exec config-reader -- printenv LOG_LEVEL`로 일반 설정을 확인하고, `kubectl -n objects-lab exec config-reader -- test -s /run/credentials/token`으로 Secret 파일이 비어 있지 않은지 확인한다. [Pod에서 ConfigMap 사용하기](https://kubernetes.io/docs/tasks/configure-pod-container/configure-pod-configmap/)

#### Namespace, ResourceQuota, LimitRange

서로 다른 네임스페이스에 이름이 같은 Deployment를 생성할 수 있다. Node와 PV는 클러스터 범위에 존재한다. ResourceQuota로 네임스페이스 전체의 Pod 수나 CPU·메모리 요청량을 제한하고, LimitRange로 컨테이너별 기본 요청량과 상한·하한을 설정할 수 있다. `maxLimitRequestRatio`는 limit가 request보다 얼마나 커질 수 있는지 제한한다.

```mermaid
flowchart TD
    Create["네임스페이스 안에 Pod 생성 요청"] --> Defaults["LimitRange: 기본 request와 limit 적용"]
    Defaults --> Item["LimitRange: 개별 자원 범위 검사"]
    Item --> Total["ResourceQuota: 사용량 합계와 오브젝트 수 검사"]
    Total -->|조건 충족| Admit["Pod 저장 후 스케줄링"]
    Total -->|한도 초과| Reject["API가 생성 거절"]
```

```yaml
apiVersion: v1
kind: LimitRange
metadata:
  name: workload-defaults
spec:
  limits:
    - type: Container
      defaultRequest:
        cpu: 100m
        memory: 64Mi
      default:
        cpu: 500m
        memory: 128Mi
      max:
        memory: 512Mi
---
apiVersion: v1
kind: ResourceQuota
metadata:
  name: workload-budget
spec:
  hard:
    pods: "10"
    requests.cpu: "2"
    requests.memory: 1Gi
    limits.memory: 2Gi
```

예를 들어 `requests.memory`와 `limits.memory` 합계의 쿼터가 각각 1Gi라면 512Mi를 요청하고 제한도 512Mi인 Pod 두 개로 그 네임스페이스의 메모리 쿼터를 채운다. 세 번째 같은 Pod 요청은 노드에 여유가 있어도 거절된다. LimitRange가 없는 상태에서 쿼터가 요구하는 CPU나 메모리 필드가 빠져도 생성이 거절될 수 있다. LimitRange에 기본값을 두었다면 값이 생략된 컨테이너에 기본값이 적용된 후 합계를 평가한다.

Pod 생성이 거절되면 `kubectl -n objects-lab describe resourcequota`와 `kubectl -n objects-lab describe limitrange`로 적용된 한도를 확인한다. Deployment의 Pod가 생성되지 않을 때는 ReplicaSet의 이벤트에도 거절 사유가 기록된다. [ResourceQuota](https://kubernetes.io/docs/concepts/policy/resource-quotas/) · [LimitRange](https://kubernetes.io/docs/concepts/policy/limit-range/)
