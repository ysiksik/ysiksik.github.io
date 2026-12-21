---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: 기본 오브젝트 - 중급
date: '2024-01-16 00:00:03 +0900'
categories:
- kubernetes-trending
comments: true

---

### 서비스 연결, 스토리지 할당, API 접근 확인하기

Service 연결이 실패했을 때 DNS 응답과 실제 백엔드 주소를 따로 확인하면 원인을 좁힐 수 있다. PVC가 대기할 때는 어떤 StorageClass로 어느 시점에 볼륨을 만들지 확인한다. API의 접근 실패는 자격 증명과 권한을 구분해 진단한다.

* toc
{:toc}

#### Service DNS와 EndpointSlice

일반 Service의 DNS 이름은 Service의 ClusterIP에 대응한다. 같은 네임스페이스라면 `catalog`처럼 짧은 이름을 사용할 수 있고, 다른 네임스페이스에서는 이름과 네임스페이스를 함께 적은 `catalog.lab` 또는 전체 주소인 `catalog.lab.svc.cluster.local`을 사용한다. `cluster.local`은 일반적인 클러스터 도메인이며 설치 환경에서 바뀔 수 있다.

Headless Service에는 `clusterIP: None`을 지정한다. selector가 있는 경우 DNS에서 일반적으로 준비된 Pod의 IP를 반환한다. 클라이언트가 어떤 주소에 연결할지 선택하며, StatefulSet처럼 서로 다른 복제본을 개별 DNS 이름으로 찾아야 하는 상황에 쓰인다. `publishNotReadyAddresses`를 사용하면 준비 전에도 피어 이름을 찾을 수 있으므로 애플리케이션이 그 상태를 처리해야 한다.

```mermaid
flowchart TD
    DNS["클라이언트의 Service 이름 질의"] --> ClusterIP["일반 Service: 가상 IP 반환"]
    DNS --> Headless["Headless: Pod 주소 목록 반환"]
    DNS --> Alias["ExternalName: 외부 도메인 CNAME 반환"]
    ClusterIP --> Routing["서비스 데이터 경로에서 백엔드 선택"]
    Routing --> Pods["준비된 백엔드 Pod"]
    Headless -->|클라이언트가 주소 선택| Pods
    Alias --> External["외부 도메인으로 연결"]
```

EndpointSlice에는 Service가 연결할 주소, 포트, 준비 상태가 기록된다. selector가 없는 Service라면 같은 네임스페이스에 수동으로 EndpointSlice를 만들어 실제 백엔드에 연결할 수 있다. 과거의 `Endpoints`는 일부 조회 환경에서 보일 수 있지만, 새 연동에는 EndpointSlice를 사용한다. `ExternalName`은 CNAME을 돌려주는 DNS 별칭이다. 외부 서비스가 요청의 HTTP Host나 TLS 서버 이름을 검사한다면 별칭으로 호출할 때 인증서나 가상 호스트 설정이 맞지 않을 수 있다. [Service 유형과 selector 없는 Service](https://kubernetes.io/docs/concepts/services-networking/service/) · [EndpointSlices](https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/)

##### 같은 Pod를 일반 Service와 Headless Service로 조회하기

다음 예시는 같은 `app=catalog` Pod를 선택하는 두 가지 Service를 만든다. `catalog-dns.yaml` 파일로 저장하고 아래 명령에 따라 적용한다. `package-docs`는 외부 도메인에 대한 DNS 별칭의 예시다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: catalog
  namespace: objects-middle
spec:
  selector:
    app: catalog
  ports:
    - port: 80
      targetPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: catalog-headless
  namespace: objects-middle
spec:
  clusterIP: None
  selector:
    app: catalog
  ports:
    - port: 80
      targetPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: package-docs
  namespace: objects-middle
spec:
  type: ExternalName
  externalName: kubernetes.io
```

```bash
kubectl create namespace objects-middle --dry-run=client -o yaml | kubectl apply -f -
kubectl -n objects-middle create deployment catalog --image=nginx:1.28-alpine --replicas=2
kubectl -n objects-middle rollout status deployment/catalog --timeout=120s
kubectl apply -f catalog-dns.yaml
kubectl -n objects-middle get svc,pods -o wide
kubectl -n objects-middle run dns-shell --rm -it --restart=Never --image=busybox:1.37 -- sh
```

실습용 셸에서 `nslookup catalog`, `nslookup catalog-headless`, `nslookup package-docs`를 실행한다. 첫 결과는 Service IP, 두 번째는 개별 Pod IP들, 세 번째는 외부 도메인의 별칭과 이를 해석한 주소를 확인하는 용도다. 일반 Service와 Headless Service 모두 `wget -qO- http://서비스이름`으로 요청할 수 있지만, DNS가 돌려준 IP와 백엔드를 선택하는 주체가 다르다. `exit`로 셸을 종료한다.

##### 이름으로 특정 Pod에 연결하기

일반 Service는 `서비스.네임스페이스.svc.클러스터도메인` 형식의 이름을 가진다. Pod에 `hostname: catalog-a`와 `subdomain: catalog-headless`를 지정하고, 같은 네임스페이스에 해당 이름의 Headless Service를 두면 개별 Pod의 DNS 이름은 `catalog-a.catalog-headless.objects-middle.svc.cluster.local`이 된다. 이 Pod도 서비스의 selector와 일치하고 준비 상태여야 일반적인 구성에서 DNS 레코드에 포함된다. Pod마다 부여하는 이름이 필요한 경우 이 방식을 사용하거나 StatefulSet의 ordinal 기반 이름을 이용할 수 있다.

앞 절의 `catalog-headless`를 그대로 사용할 경우 아래 Pod를 `catalog-peer.yaml`로 만들어 적용할 수 있다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: catalog-peer
  namespace: objects-middle
  labels:
    app: catalog
spec:
  hostname: catalog-a
  subdomain: catalog-headless
  containers:
    - name: web
      image: nginx:1.28-alpine
      ports:
        - containerPort: 80
```

```bash
kubectl apply -f catalog-peer.yaml
kubectl -n objects-middle wait --for=condition=Ready pod/catalog-peer --timeout=120s
kubectl -n objects-middle run dns-peer-check --rm -it --restart=Never \
  --image=busybox:1.37 -- nslookup catalog-a.catalog-headless
```

일부 클러스터 DNS 설정에서는 `10-244-1-8.objects-middle.pod.cluster.local` 같은 Pod IP 기반 이름도 조회된다. IP가 바뀌면 해당 이름도 달라지므로 계속 찾아야 할 백엔드에는 Service 이름이나 Hostname 기반 주소를 사용한다. ExternalName의 대상 도메인을 바꾸면 앱이 사용하는 서비스 이름은 그대로 유지할 수 있다. 클라이언트나 DNS 캐시가 이전 응답을 가지고 있으면 변경이 즉시 반영되지는 않는다. [Services와 Pods의 DNS](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/)

##### selector 없이 백엔드 연결하기

아래 예제는 `objects-middle`에 이미 운영 중인 내부 HTTP 백엔드를 연결하는 구성이다. 문서용 IP `192.0.2.10`을 클러스터에서 접근할 수 있는 실제 백엔드 주소로 교체한다. `kubernetes.io/service-name`과 포트 이름이 두 리소스에서 일치해야 한다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: catalog-bridge
  namespace: objects-middle
spec:
  ports:
    - name: http
      port: 80
      targetPort: 8080
---
apiVersion: discovery.k8s.io/v1
kind: EndpointSlice
metadata:
  name: catalog-bridge-1
  namespace: objects-middle
  labels:
    kubernetes.io/service-name: catalog-bridge
    endpointslice.kubernetes.io/managed-by: manual-lab
addressType: IPv4
ports:
  - name: http
    protocol: TCP
    port: 8080
endpoints:
  - addresses: ["192.0.2.10"]
    conditions:
      ready: true
```

```bash
kubectl apply -f catalog-bridge.yaml
kubectl -n objects-middle get endpointslices -l kubernetes.io/service-name=catalog-bridge
kubectl -n objects-middle run dns-check --rm -it --restart=Never   --image=busybox:1.37 -- nslookup catalog-bridge
kubectl -n objects-middle run http-check --rm -it --restart=Never   --image=busybox:1.37 -- wget -T 5 -qO- http://catalog-bridge
```

수동 EndpointSlice는 selector로 관리되지 않으므로 등록했던 Pod IP나 사내 서버 주소가 바뀌면 운영자가 갱신해야 한다. 이름으로 추적할 수 있는 외부 서비스라면 ExternalName을 쓰는 편이 주소 변경을 따라가기 쉽다. 두 방식 모두 네트워크 경로, HTTP Host, TLS 인증서 검증 조건은 별도로 충족해야 한다.

DNS는 풀리는데 요청이 실패한다면 포트 매핑, 엔드포인트 준비 상태, Pod 또는 노드에서 백엔드로 가는 네트워크를 순서대로 확인한다. selector 없는 서비스에는 API 서버를 경유하는 `kubectl port-forward service/...`를 사용할 수 없으므로 위와 같이 클러스터 안의 Pod에서 시험한다.

#### PVC에서 StorageClass와 PV까지

정적 프로비저닝은 관리자가 마련한 PV와 조건이 맞는 PVC를 묶는다. 동적 프로비저닝은 PVC의 StorageClass를 읽고 그 클래스의 프로비저너가 새 볼륨을 생성한다. 바인딩에는 클래스, 요청 용량, access mode, volume mode 등 여러 조건이 적용된다. selector를 지정한 PVC는 동적 프로비저닝을 사용할 수 없으므로 기존 PV와 조건을 확인한다.

| PVC의 클래스 지정 | 동작 |
| --- | --- |
| `storageClassName` 필드 생략 | 기본 StorageClass가 있으면 사용하고, 설정되어 있지 않으면 기본 클래스가 생길 때까지 미할당일 수 있다 |
| `storageClassName: ""` | 클래스가 없는 PV를 대상으로 하며 기본 StorageClass 설정으로 바뀌지 않는다 |
| `storageClassName: fast` | 해당 클래스로 기존 PV를 찾거나 동적 프로비저닝을 요청한다 |

예를 들어 PVC가 `1Gi`, `ReadWriteOnce`를 요청하면 나머지 조건이 같을 때 `2Gi` PV와도 연결될 수 있다. 반면 `1Gi` PV라도 요청한 access mode나 클래스가 다르면 후보에서 제외된다. 기본 클래스는 StorageClass에 `storageclass.kubernetes.io/is-default-class: "true"`를 지정해 정한다. 클래스가 이미 설정된 PVC와 새 PVC가 어느 드라이버에 연결되는지 구분하려면 PVC의 `spec.storageClassName`과 PV의 클래스 값을 같이 확인한다.

```mermaid
flowchart TD
    PVC["PVC: 용량, 접근 모드, 클래스 지정"] --> Existing{"조건에 맞는 기존 PV가 있는가?"}
    Existing -->|있음| Bound["PVC와 PV 바인딩"]
    Existing -->|없음| Class["StorageClass의 프로비저너"]
    Class -->|Immediate| Now["볼륨 생성 요청"]
    Class -->|WaitForFirstConsumer| Placement["Pod의 배치 조건을 확인한 뒤 볼륨 요청"]
    Now --> Bound
    Placement --> Bound
    Bound --> Mount["노드에서 Pod에 볼륨 제공"]
```

`WaitForFirstConsumer`는 스토리지를 소비할 Pod의 배치 정보를 고려해 바인딩과 프로비저닝을 진행한다. 이때 Pod의 `nodeName`으로 스케줄러를 건너뛰면 PVC가 계속 대기할 수 있으므로 라벨 기반 노드 선택을 사용한다. StorageClass에는 드라이버 이름, 드라이버별 parameters, 바인딩 시점, 회수 정책, 볼륨 확장 허용 여부를 둘 수 있다. 프로비저너 이름과 파라미터는 설치된 CSI 드라이버 문서에서 확인한다. [Storage Classes](https://kubernetes.io/docs/concepts/storage/storage-classes/)

다음은 기본 StorageClass가 있는 실습 클러스터용 구성이다. 클래스가 여러 개라면 사용할 이름을 PVC에 명시한다.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: scratch-data
  namespace: objects-middle
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: scratch-writer
  namespace: objects-middle
spec:
  containers:
    - name: writer
      image: busybox:1.37
      command: ["sh", "-c", "date >> /data/writes.log; sleep 3600"]
      volumeMounts:
        - name: data
          mountPath: /data
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: scratch-data
```

```bash
kubectl get storageclass
kubectl apply -f scratch-writer.yaml
kubectl -n objects-middle get pvc,pod
kubectl get pv
kubectl -n objects-middle describe pvc scratch-data
kubectl -n objects-middle exec scratch-writer -- cat /data/writes.log
```

`Available`은 아직 연결할 PVC가 없는 상태, `Bound`는 PVC에 연결된 상태, `Released`는 기존 PVC가 사라졌지만 회수 작업이 끝나지 않은 상태다. `Failed`는 PV의 자동 회수 과정에서 오류가 난 상태일 수 있으므로 PV의 이벤트와 스토리지 드라이버 로그를 확인한다. Pod만 지우고 PVC를 유지하면 일반적으로 PV는 `Bound`로 남는다. `Delete` 정책은 지원하는 드라이버에서 PV와 실제 저장 자원의 삭제로 이어질 수 있다. `Retain`은 데이터가 남으므로 재사용이나 정리 절차를 관리자가 수행한다. 수동 생성 PV의 기본 회수 정책은 `Retain`이고, 동적 PV는 StorageClass의 정책을 상속한다. 클래스를 만들 때 회수 정책을 비웠다면 동적 PV의 기본은 `Delete`다. 과거 `Recycle`은 볼륨의 데이터를 지운 뒤 다시 사용하도록 했지만, 현재는 사용이 권장되지 않는다. PVC 삭제가 지연되면 참조 중인 Pod와 CSI 드라이버 이벤트를 먼저 확인한다. [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)

```mermaid
flowchart TD
    Existing["Available: 아직 PVC에 바인딩되지 않은 PV"] --> Bound["Bound: PVC와 PV가 연결됨"]
    Bound -->|Pod만 삭제하고 PVC 유지| Bound
    Bound --> Release["PVC 삭제 후 PV 회수 정책 적용"]
    Release -->|자동 회수 실패| Failed["Failed: PV와 드라이버 이벤트 확인"]
    Release -->|Retain| Retain["Released: PV와 백엔드 데이터 보존"]
    Release -->|Delete| Delete["드라이버가 지원하면 백엔드 볼륨과 PV 삭제"]
```

`kubectl get all -n objects-middle`의 `all`에는 PVC나 ConfigMap 같은 리소스가 전부 포함되지 않는다. 볼륨을 추적할 때는 `kubectl -n objects-middle get pvc`와 `kubectl get pv,storageclass`로 각각 조회한다.

##### 로컬 디스크의 위치를 고려해 바인딩하기

로컬 PV의 경로는 특정 워커 노드에 존재한다. 이 경우 `kubernetes.io/no-provisioner`와 `WaitForFirstConsumer`를 가진 StorageClass를 만들어 두면 PVC 바인딩 시점에 스케줄러가 사용할 노드와 로컬 PV의 위치를 함께 고려한다. StorageClass는 이 예시의 디스크나 디렉터리를 생성하지 않으므로 관리자가 로컬 경로와 PV를 준비한다.

아래 `local-volume.yaml`에서 `worker-lab-1`을 실습 노드의 `kubernetes.io/hostname` 라벨 값으로 바꾸고, 그 노드에 Pod가 읽을 수 있는 `/var/local/pv-demo` 경로를 준비한다.

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: lab-local
provisioner: kubernetes.io/no-provisioner
volumeBindingMode: WaitForFirstConsumer
---
apiVersion: v1
kind: PersistentVolume
metadata:
  name: lab-local-pv
spec:
  capacity:
    storage: 1Gi
  accessModes: ["ReadWriteOnce"]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: lab-local
  local:
    path: /var/local/pv-demo
  nodeAffinity:
    required:
      nodeSelectorTerms:
        - matchExpressions:
            - key: kubernetes.io/hostname
              operator: In
              values: ["worker-lab-1"]
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: lab-local-claim
  namespace: objects-middle
spec:
  storageClassName: lab-local
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: local-volume-reader
  namespace: objects-middle
spec:
  containers:
    - name: reader
      image: busybox:1.37
      command: ["sleep", "3600"]
      volumeMounts:
        - name: data
          mountPath: /data
          readOnly: true
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: lab-local-claim
```

```bash
kubectl apply -f local-volume.yaml
kubectl get pv lab-local-pv
kubectl -n objects-middle get pvc lab-local-claim
kubectl -n objects-middle get pod local-volume-reader -o wide
kubectl -n objects-middle exec local-volume-reader -- ls -la /data
```

Pod가 `Pending`이면 `kubectl describe pod`의 스케줄링 이벤트에서 노드 라벨과 PV의 node affinity를 점검한다. 이 예제의 로컬 디스크가 있는 워커가 사라지면 데이터를 남긴 위치도 그 워커에 묶인다. NFS나 CSI 원격 볼륨에서 새 노드에 연결할 수 있는 경우와 장애 복구 절차가 다르다. [Storage Classes](https://kubernetes.io/docs/concepts/storage/storage-classes/) · [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)

#### API 요청의 인증, 인가, 어드미션

`kubectl`은 API 서버에 접근할 네트워크 경로와 kubeconfig가 있다면 개발자의 PC에서도 사용할 수 있다. 제어 평면에서 실행하는 명령과 마찬가지로 서버 주소, 클러스터의 인증서 검증 설정, 사용자 자격 증명부터 확인한다.

인증은 요청 주체가 누구인지, 인가는 해당 주체가 특정 동작을 할 수 있는지 확인한다. 객체 생성이나 변경 요청에는 인가 이후 어드미션 검사가 적용될 수 있다. 인증에 실패하면 일반적으로 `401`, 인증된 주체의 권한이 없으면 `403`이다. 어드미션 정책이 요청을 거절해도 에러가 반환되므로 응답 메시지와 요청 단계를 같이 확인한다. 예를 들어 사용자가 RBAC로 Pod 생성 권한을 가지고 있어도 네임스페이스의 ResourceQuota를 초과하면 어드미션에서 거절된다. LimitRange가 누락된 리소스 request 기본값을 채우는 동작도 어드미션 단계에서 일어난다. [Admission Control](https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/)

```mermaid
flowchart TD
    Client["kubectl, 애플리케이션, 컨트롤러"] --> Authn{"인증: 요청 주체 확인"}
    Authn -->|실패| Unauthorized["401"]
    Authn -->|성공| Authz{"인가: 리소스와 동작 평가"}
    Authz -->|거부| Forbidden["403"]
    Authz -->|읽기 허용| Read["리소스 조회"]
    Authz -->|변경 허용| Admission["어드미션 정책 적용"]
    Admission -->|통과| Store["리소스 저장"]
```

##### kubeconfig와 X.509 클라이언트 인증서

kubeconfig의 `clusters`는 API 주소와 서버 인증서를 검증할 CA 설정을 담고, `users`는 사용자 인증 방식을 담는다. `contexts`는 클러스터와 사용자, 기본 네임스페이스의 조합이다. X.509 클라이언트 인증에서는 API 서버가 신뢰하는 CA가 발급한 인증서의 CN이 사용자 이름, O가 그룹으로 사용된다. 클라이언트는 서버 인증서도 검증한다. kubeconfig의 인증은 인증서 외에 토큰이나 exec 플러그인일 수도 있다.

```bash
kubectl config get-contexts
kubectl config current-context
kubectl config view --minify
kubectl get --raw /version
kubectl --context=lab get namespaces
```

`lab`은 실제 컨텍스트 이름으로 바꾼다. 인증서와 키를 별도 파일로 발급받은 환경에서는 다음처럼 HTTPS 요청을 검증할 수 있다.

```bash
curl --cacert ./ca.crt --cert ./client.crt --key ./client.key   https://api.lab.example:6443/api/v1/namespaces/objects-middle/pods
```

로컬 확인에 쓰는 `kubectl proxy --address=127.0.0.1 --port=8001`은 kubectl의 현재 자격 증명으로 API 서버에 연결한다. 로컬에서 `curl http://127.0.0.1:8001/version`으로 확인할 수 있다. 다른 PC에서 접근할 수 있도록 프록시를 공개하면 같은 자격 증명이 사용될 수 있으므로 루프백 범위에서 사용한다. [Authentication](https://kubernetes.io/docs/reference/access-authn-authz/authentication/)

직접 HTTPS 요청을 보내는 방식과 `kubectl proxy`를 통하는 방식은 로컬 구간이 다르다. 직접 요청은 클라이언트가 API 서버의 CA와 사용자 인증서를 사용한다. 프록시 방식에서는 로컬 클라이언트가 루프백의 프록시에 HTTP로 요청할 수 있고, 프록시가 kubeconfig의 자격 증명으로 API 서버에 HTTPS 요청을 보낸다. `kubectl auth whoami`를 실행하면 선택한 컨텍스트에서 서버가 인식한 사용자와 그룹을 확인할 수 있다.

```mermaid
flowchart TD
    Direct["외부 PC의 kubectl 또는 HTTPS 클라이언트"] -->|HTTPS와 클라이언트 자격 증명| API["kube-apiserver"]
    Local["로컬 HTTP 클라이언트"] -->|루프백 HTTP| Proxy["kubectl proxy"]
    Proxy -->|kubeconfig로 인증하여 HTTPS 요청| API
    Workload["Pod의 API 클라이언트"] -->|투영된 ServiceAccount 토큰과 CA 사용| API
```

스크립트나 실습에서 두 클러스터를 함께 다룰 경우 각각의 kubeconfig를 `--kubeconfig=./lab-a.config`로 지정하거나 `KUBECONFIG`에 파일 목록을 전달해 함께 읽을 수 있다. Linux와 macOS에서는 콜론, Windows에서는 세미콜론으로 경로를 구분한다. 파일을 합쳐 읽을 때 같은 이름의 클러스터나 사용자가 충돌할 수 있으므로 이름을 구분하고, 명령마다 `--context`를 지정해 실행 대상을 확인한다. [여러 클러스터에 접근하기](https://kubernetes.io/docs/tasks/access-application-cluster/configure-access-multiple-clusters/)

##### ServiceAccount와 워크로드 자격 증명

ServiceAccount는 네임스페이스에 속한 워크로드의 API 신원이다. Kubernetes는 네임스페이스마다 `default` ServiceAccount를 만든다. 별도 이름을 지정하지 않은 Pod가 사용하는 기본 계정이며, 계정이 존재하는 것만으로 Pod 조회 권한이 부여되지는 않는다. Pod에 `serviceAccountName`을 지정하면 일반적인 구성에서 제한된 수명의 토큰과 CA 파일이 투영된다. 애플리케이션은 클러스터 내부의 `https://kubernetes.default.svc`에 요청하고, 서버를 검증한 뒤 Bearer 토큰으로 인증한다. API 호출이 필요 없는 Pod는 `automountServiceAccountToken: false`로 자동 마운트를 끌 수 있다. 기본 토큰 발급 방식은 수명이 제한된 토큰을 Pod에 투영하는 방식이다. 오래된 환경에 있던 자동 생성 Secret과 구분해서, 컨테이너에서 토큰 파일과 CA 파일이 필요한지, 대상 계정에 정확한 권한이 바인딩됐는지 확인한다. [Service Accounts](https://kubernetes.io/docs/concepts/security/service-accounts/)

#### RBAC로 읽기 권한만 연결하는 실습

`Role`은 네임스페이스 안의 규칙이고 `ClusterRole`은 클러스터 범위의 규칙을 정의하거나 여러 네임스페이스에서 재사용할 수 있다. `RoleBinding`은 Role 또는 ClusterRole의 권한을 바인딩이 위치한 네임스페이스 범위에 부여한다. `ClusterRoleBinding`은 ClusterRole의 권한을 클러스터 전체에 연결한다. 하나의 바인딩은 `roleRef` 한 개를 가리키며, `subjects`에는 여러 사용자나 그룹, ServiceAccount를 둘 수 있다. 예를 들어 Pod와 같은 코어 리소스는 `apiGroups: [""]`, Job은 `apiGroups: ["batch"]`로 지정한다. Role과 RoleBinding의 네임스페이스가 권한의 범위를 정한다. ServiceAccount의 네임스페이스는 주체가 속한 곳이며, 다른 네임스페이스의 RoleBinding에서 그 계정을 명시할 수도 있다.

아래 예제의 ServiceAccount는 `objects-middle`에서 Pod를 조회할 수 있다.

```mermaid
flowchart LR
    Workload["Pod가 사용하는 ServiceAccount"] --> Binding["objects-middle의 RoleBinding"]
    Binding --> Role["Role: pods의 get과 list"]
    Role --> NS["objects-middle 범위의 Pod 조회"]
```

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: pod-reader
  namespace: objects-middle
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: pod-reader
  namespace: objects-middle
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: pod-reader
  namespace: objects-middle
subjects:
  - kind: ServiceAccount
    name: pod-reader
    namespace: objects-middle
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: pod-reader
```

```bash
kubectl apply -f pod-reader.yaml
kubectl auth can-i list pods -n objects-middle   --as=system:serviceaccount:objects-middle:pod-reader
kubectl auth can-i delete pods -n objects-middle   --as=system:serviceaccount:objects-middle:pod-reader
kubectl auth can-i list pods -n default   --as=system:serviceaccount:objects-middle:pod-reader
```

`--as`를 사용하는 계정에는 impersonation 권한이 필요하다. 다른 바인딩이 추가되어 있지 않은 실습 환경의 예상 결과는 `yes`, `no`, `no`다. 클러스터 전체에서 노드를 조회해야 한다면 `nodes`에 대한 읽기 규칙을 별도의 ClusterRole로 만들고 그 권한이 필요한 주체에 연결한다. Pod 본문에 대한 조회와 로그 조회(`pods/log`)도 RBAC에서 별도로 지정한다. [Using RBAC Authorization](https://kubernetes.io/docs/reference/access-authn-authz/rbac/)

##### 같은 ServiceAccount로 Pod 안에서 API 호출하기

앞의 `pod-reader` RoleBinding을 생성한 네임스페이스에 아래 `api-reader.yaml`을 적용한다. Pod가 사용하려는 계정은 `serviceAccountName`에 적는다. 앞 절에서 `--as`로 확인한 권한을 실제 Pod에서도 재현한다. Pod에 투영된 자격 증명과 CA로 API 요청을 보낸다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: api-reader
  namespace: objects-middle
spec:
  serviceAccountName: pod-reader
  containers:
    - name: curl
      image: curlimages/curl:8.12.1
      command: ["sleep", "3600"]
```

```bash
kubectl apply -f api-reader.yaml
kubectl -n objects-middle wait --for=condition=Ready pod/api-reader --timeout=120s
kubectl -n objects-middle exec api-reader -- sh -c '
  account=/var/run/secrets/kubernetes.io/serviceaccount
  for namespace in objects-middle default; do
    printf "%s " "$namespace"
    printf "Authorization: Bearer %s\n" "$(cat "$account/token")" |
      curl --silent --show-error --output /dev/null --write-out "%{http_code}\n" \
        --cacert "$account/ca.crt" --header @- \
        "https://kubernetes.default.svc/api/v1/namespaces/$namespace/pods"
  done
'
```

추가 바인딩이 없는 실습 환경에서는 `objects-middle`에서 `200`, `default`에서 `403`이 예상된다. TLS 오류는 서버 신뢰 설정, `401`은 Pod의 자격 증명, `403`은 인증된 주체의 권한을 조사한다. 학습용 요청은 응답 코드만 출력한다. [Pod에서 Kubernetes API에 접근하기](https://kubernetes.io/docs/tasks/run-application/access-api-from-pod/)

##### 권한 범위를 잘못 넓히지 않으면서 진단하기

예를 들어 두 팀에 Pod 조회 규칙을 공통으로 제공할 때는 하나의 ClusterRole을 만들고 두 네임스페이스에 RoleBinding을 각각 둔다. 반면 `nodes`처럼 네임스페이스에 속하지 않는 리소스에 대한 규칙은 ClusterRole에 작성하고, 그 범위가 필요한 계정에만 ClusterRoleBinding으로 연결한다. `kubectl auth can-i get nodes`와 `kubectl auth can-i list pods -n objects-middle`을 각각 실행하면 범위 차이를 확인할 수 있다. RBAC 권한은 바인딩 전체의 합집합이므로, 예상 밖으로 `yes`가 나오면 해당 계정이 속한 그룹과 다른 바인딩도 확인한다. [Kubernetes RBAC](https://kubernetes.io/docs/reference/access-authn-authz/rbac/)

#### 웹 UI의 로그인과 조회 권한

기존 Kubernetes Dashboard 프로젝트는 보관 상태이며 유지보수가 종료되었다. 관리되는 웹 UI가 필요하면 Kubernetes 문서에 안내된 Headlamp 같은 도구의 배포 방식과 인증 연동을 확인한다. 오래된 Dashboard 예제에서 UI Pod의 ServiceAccount를 통해 클러스터의 리소스를 조회하던 구조에서는 UI의 권한 범위를 해당 서비스 계정이 결정했다. 사용자 인증이 분리된 구성에서는 로그인한 사용자가 사용할 자격 증명에 따라 API 권한을 평가한다. 로컬 검증은 설치된 UI의 Service로 포트 전달을 사용하고, 팀에 공개할 때는 HTTPS와 사용자별 인증을 배치 방식에 맞게 설정한다. 화면에 로그인할 수 있는지와 리소스를 조회할 수 있는지는 별개의 문제다. 예를 들어 Pod 목록은 조회되는데 로그만 실패한다면 사용자의 `pods/log` 권한을 확인한다. CPU나 메모리 그래프만 비어 있다면 워크로드 조회 RBAC와 별도로 `kubectl top pods`에서 Metrics API가 데이터를 제공하는지 확인한다. [Dashboard에서 Headlamp로의 전환](https://kubernetes.io/blog/2026/06/01/dashboard-to-headlamp/) · [Headlamp 클러스터 배포](https://headlamp.dev/docs/latest/installation/in-cluster/)

```mermaid
flowchart TD
    Browser["브라우저에서 클러스터 UI 접속"] --> Login["인증 제공자가 사용자 신원 확인"]
    Login --> Kubernetes["UI가 사용자 권한으로 API 요청"]
    Kubernetes --> RBAC["RBAC가 목록, 로그 등 동작을 평가"]
    RBAC -->|허용| View["리소스 표시"]
    RBAC -->|거절| Error["권한 오류를 표시"]
```
