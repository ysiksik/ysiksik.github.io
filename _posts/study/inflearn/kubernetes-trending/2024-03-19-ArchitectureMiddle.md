---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: 아키택쳐 - 중급
date: '2024-03-19 00:00:03 +0900'
categories:
- kubernetes-trending
comments: true

---

### 쿠버네티스 아키텍처를 요청 흐름으로 읽기

Deployment를 적용한 뒤 Pod가 생성되고, HTTP 요청이 도착하고, 애플리케이션이 데이터를 기록하고, 운영자가 실패 원인을 찾는 상황을 따라가 보자. 각 과정은 API와 노드 구성요소, 서비스 네트워크, 스토리지, 관측 도구 가운데 서로 다른 경로를 사용한다.

* toc
{:toc}

#### API에 등록된 Deployment가 Pod가 되기까지

`kubectl apply`는 API 서버에 원하는 상태를 보낸다. API 서버는 요청을 인증·인가하고 정책을 적용한 뒤 오브젝트 상태를 etcd에 저장한다. Deployment 컨트롤러가 ReplicaSet을, ReplicaSet 컨트롤러가 Pod를 생성한다. 스케줄러는 아직 노드가 없는 Pod에 대해 요청 자원과 배치 조건을 평가하고 노드 바인딩을 API에 기록한다. kubelet은 자신에게 배정된 Pod를 보고 CRI 런타임에 컨테이너 시작을 요청한다.

```mermaid
sequenceDiagram
    participant User as kubectl
    participant API as kube-apiserver
    participant Store as etcd
    participant Manager as kube-controller-manager
    participant Scheduler as kube-scheduler
    participant Kubelet as Worker kubelet
    participant Runtime as CRI runtime
    User->>API: Deployment 적용
    API->>Store: 오브젝트 상태 저장
    Manager->>API: Deployment 관찰 후 ReplicaSet과 Pod 생성
    Scheduler->>API: 미배정 Pod의 바인딩 기록
    Kubelet->>API: 자신에게 배정된 Pod 관찰
    Kubelet->>Runtime: Pod 샌드박스와 컨테이너 실행 요청
    Kubelet->>API: Pod 상태 보고
```

| 구성요소 | 맡는 역할 |
| --- | --- |
| kube-apiserver | 클라이언트와 제어 루프가 사용하는 API 제공 |
| etcd | API 오브젝트의 일관성 있는 저장소 |
| kube-controller-manager | Deployment, ReplicaSet 등 여러 제어 루프 실행 |
| kube-scheduler | 배치할 노드를 선택하고 바인딩 |
| kubelet과 CRI 런타임 | 노드에서 Pod 상태 관리와 컨테이너 실행 |
| kube-proxy 또는 대체 구현 | Service의 가상 주소 및 백엔드 전달 규칙 적용 |

kubeadm 제어 평면에서는 일반적으로 `/etc/kubernetes/manifests`의 매니페스트를 kubelet이 읽고 API 서버, 스케줄러, 컨트롤러 매니저 등을 static Pod로 올린다. 로컬 etcd 구성이라면 etcd도 여기에 포함된다. kubelet은 API 서버가 동작하기 전에도 이 로컬 파일을 읽을 수 있다. 관리형 클러스터에서는 제어 평면의 프로세스나 매니페스트에 접근할 수 있는 범위가 다르다. [Kubernetes Components](https://kubernetes.io/docs/concepts/overview/components/) · [Static Pods](https://kubernetes.io/docs/tasks/configure-pod-container/static-pod/)

API Watch를 통해 스케줄러와 kubelet은 필요한 상태 변경을 받는다. 스케줄러는 배정할 노드를 기록하고 kubelet은 그 노드에서 실행한다. kube-proxy도 API 상태를 읽지만, Pod를 시작하는 과정에는 관여하지 않는다. Service가 추가되거나 백엔드가 바뀔 때 노드의 전달 규칙을 업데이트한다.

##### 배포가 멈춘 지점 확인하기

```bash
kubectl get deployment,rs,pods -o wide
kubectl describe pod POD
kubectl get events --sort-by=.metadata.creationTimestamp
```

ReplicaSet이 보이지만 Pod가 만들어지지 않으면 ReplicaSet 이벤트의 quota나 정책 오류를 확인한다. Pod가 만들어졌지만 `NODE`가 없다면 스케줄링 조건을 확인한다. 노드에 배정된 뒤에는 sandbox 생성, 이미지 pull, 볼륨 마운트 이벤트를 확인한다.

#### Pod 네트워크와 Calico

보통 하나의 Pod 안에 있는 컨테이너는 네트워크 네임스페이스를 공유하여 서로 `localhost`로 접근할 수 있다. Linux 런타임은 흔히 pause 컨테이너를 둔 Pod 샌드박스를 사용해 이 공유 환경을 유지한다. `hostNetwork`를 쓰는 경우에는 노드 네트워크 네임스페이스를 사용한다.

일반 Pod에 CNI가 네트워크 인터페이스와 주소를 설정한다. Calico의 Linux 구성에서 가상 인터페이스 쌍은 Pod의 인터페이스와 노드 쪽 인터페이스를 연결한다. 같은 노드의 Pod는 노드 안에서 라우팅된다. 다른 노드에 있는 Pod는 환경에 따라 노드 간 경로를 직접 사용하거나, IP-in-IP 혹은 VXLAN으로 원래 패킷을 캡슐화해 상대 노드로 보낸다. 수신 노드는 캡슐화를 벗기고 목적지 Pod로 전달한다. 캡슐화 유무와 방식은 Calico 주소 풀과 네트워크 구성에 달려 있다. [Calico Overlay Networking](https://docs.tigera.io/calico/latest/networking/configuring/vxlan-ipip)

```mermaid
flowchart TD
    A["Pod A: eth0"] --> VethA["워커 A: veth와 라우팅"]
    VethA -->|같은 노드| Local["워커 A의 다른 Pod"]
    VethA -->|다른 노드| Transport["직접 라우팅 또는 IP-in-IP나 VXLAN"]
    Transport --> VethB["워커 B: 라우팅과 veth"]
    VethB --> B["Pod B: eth0"]
```

예를 들어 Pod A의 `10.244.1.10`에서 다른 노드의 Pod B `10.244.2.20`로 IP-in-IP 트래픽을 보낸다고 하자. 안쪽 IP 헤더에는 두 Pod의 주소가 남고, 바깥 IP 헤더에는 출발 노드와 도착 노드의 주소가 들어간다. 수신 노드가 바깥 헤더를 제거하면 목적지 Pod IP로 라우팅할 수 있다. 네트워크가 캡슐화를 막거나 MTU가 충분하지 않으면 같은 노드에서는 동작해도 다른 노드로 보내는 요청이 실패할 수 있다. [Calico 네트워크 선택 기준](https://docs.tigera.io/calico/latest/networking/determine-best-networking)

표준 Pod 네트워크에서는 Pod의 IP로 다른 Pod에 도달할 경로가 있어야 한다. 두 노드의 Pod IP가 직접 통신하지 못하면 CIDR 중복, 노드 경로, 오버레이에 필요한 프로토콜과 방화벽을 본다. 특정 네임스페이스나 포트에서만 실패하면 NetworkPolicy와 플러그인의 정책 적용 상태도 확인한다.

같은 veth 쌍을 쓰더라도 노드에서 연결하는 방식은 네트워크 구현에 따라 다르다. 브리지 기반 CNI 구성에서는 호스트 쪽 veth가 `cni0` 같은 브리지에 연결된다. 앞 그림의 Calico 라우팅 예에서는 호스트 쪽 veth를 통해 목적지 Pod의 경로를 선택한다. 노드에서 Pod IP를 추적할 때는 먼저 현재 CNI가 구성한 인터페이스와 경로를 확인한다. [Kubernetes 브리지 네트워크 예제](https://v1-34.docs.kubernetes.io/docs/tutorials/cluster-management/kubelet-standalone/)

#### Service의 가상 IP에서 실제 Pod IP까지

DNS로 `api.default.svc.cluster.local`을 조회하면 일반 Service의 주소를 받는다. Linux iptables 모드에서는 kube-proxy가 Service와 EndpointSlice를 관찰해 커널 규칙을 갱신하고, 트래픽을 처리하는 커널이 백엔드 Pod IP와 포트로 목적지를 변환한다. 목적지가 원격 노드의 Pod면 앞 절의 Pod 네트워크 경로를 사용한다.

```mermaid
flowchart TD
    Client["클러스터 내부 클라이언트"] --> DNS["Service 이름으로 DNS 조회"]
    DNS --> VIP["ClusterIP와 Service 포트로 요청"]
    External["외부 클라이언트"] --> NodePort["노드 IP와 NodePort로 요청"]
    VIP --> Translate["서비스 데이터 경로에서 백엔드 선택 및 전달"]
    NodePort --> Translate
    Slice["EndpointSlice: Pod IP, 포트, 준비 상태"] -.-> Translate
    Translate --> Network["Pod 네트워크의 로컬 또는 노드 간 라우팅"]
    Network --> Backend["백엔드 Pod의 targetPort"]
```

과거 userspace 방식은 사용자 공간 프록시가 직접 패킷 처리 경로에 들어갔다. 현대 Linux 환경의 kube-proxy는 배포 버전과 설정에 따라 iptables, nftables 또는 IPVS 구성을 볼 수 있다. kube-proxy를 대체하는 데이터 경로를 제공하는 네트워크 구현도 있다. 모드별 NAT, 클라이언트 IP 보존, NodePort 수신 주소 동작이 달라질 수 있으므로 실제 구현과 `externalTrafficPolicy`를 확인한다. [Virtual IPs and Service Proxies](https://kubernetes.io/docs/reference/networking/virtual-ips/)

##### 네트워크 문제를 DNS부터 분리하기

```bash
kubectl get pods -o wide
kubectl get svc
kubectl get endpointslices -l kubernetes.io/service-name=api -o wide
kubectl run net-check --rm -it --restart=Never --image=busybox:1.37 -- sh
```

실습용 셸에서 `nslookup api`, `wget -T 5 -qO- http://api`를 차례로 실행한다. 같은 백엔드의 Pod IP와 실제 포트로도 요청해 두 경로를 비교한다. DNS 조회만 실패하면 DNS 주소와 네임스페이스를, Pod IP 접속까지 실패하면 네트워크 정책, 노드 간 경로, 프로세스 수신 포트를 조사한다.

##### 동일 노드와 다른 노드에서 통신 경로 비교하기

먼저 `kubectl get pods -o wide`로 백엔드 Pod와 검사용 Pod가 어느 노드에 있는지 확인한다. 실행 중인 검사용 Pod 두 개가 서로 다른 노드에 있다면 각 Pod에서 같은 백엔드 IP와 포트로 요청하고, Service 이름으로 재시도한다. 모든 요청은 해당 실습 애플리케이션을 대상으로 한다.

| 관찰 결과 | 뒤이어 확인할 위치 |
| --- | --- |
| 같은 노드의 Pod 통신은 성공하고 다른 노드에서만 실패 | Calico의 Pod CIDR 경로, 캡슐화 방식, 노드 간 방화벽과 MTU |
| 두 노드에서 Pod IP로 성공하지만 Service를 통해 실패 | Service selector와 EndpointSlice, kube-proxy 또는 대체 구현의 전달 규칙 |
| Service IP로 성공하지만 DNS 이름만 실패 | CoreDNS 상태, 검색 도메인, 조회한 Service의 네임스페이스 |
| 한 Pod 안의 두 컨테이너는 서로 호출되지만 다른 Pod에서 모두 실패 | 앱이 루프백 주소에만 바인딩했는지, Pod 네트워크 정책이 적용되는지 |

Service의 NodePort로 들어오는 외부 요청도 백엔드가 원격 노드에 있으면 Pod 네트워크를 거칠 수 있다. `externalTrafficPolicy: Local`인 경우에는 요청이 들어온 노드의 백엔드 상태부터 확인한다.

#### NFS 파일 스토리지와 Longhorn 블록 스토리지

| 유형 | 접근 경로 | 주로 확인할 조건 |
| --- | --- | --- |
| 노드 로컬 디스크 | 배치된 워커의 경로나 장치 | 노드 종속성, 로컬 PV의 node affinity |
| NFS 파일 스토리지 | 노드의 NFS 클라이언트가 서버의 export를 마운트 | export 권한, 서버 접근성, UID·GID와 접근 모드 |
| 블록 스토리지 | 노드에 볼륨을 연결한 뒤 파일시스템 마운트 또는 장치로 제공 | 연결 가능 위치, 드라이버의 동시 연결 제한, detach 완료 여부 |
| 오브젝트 스토리지 | 애플리케이션의 HTTP API 또는 별도 어댑터 | 키와 권한, 보존 정책, 파일시스템과 다른 쓰기·갱신 의미 |

`ReadWriteOnce`는 하나의 노드에서 읽기·쓰기하도록 제공하는 모드이며 같은 노드의 여러 Pod가 사용하는 경우가 가능하다. Pod 하나로 제한하려면 지원되는 CSI 환경에서 `ReadWriteOncePod`를 고려한다. `ReadOnlyMany`와 `ReadWriteMany`는 여러 노드에서의 접근을 표현하며 실제 지원 여부는 드라이버와 백엔드에 달려 있다. `volumeMode: Filesystem`은 파일시스템으로, `Block`은 원시 블록 장치로 노출한다. Volume access mode 하나로 애플리케이션 수준의 쓰기 동시성까지 보장되지는 않는다. [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)

##### 마련된 NFS 경로를 PV와 PVC로 연결하기

NFS 서버가 이미 파일시스템을 내보내고 있다면 해당 경로를 정적 PV로 등록해서 쓸 수 있다. 서버 주소 `192.0.2.25`와 경로는 문서용 예시이므로 실습용 NFS 서버의 값으로 교체한다. Pod가 배치될 노드는 NFS 서버에 접근할 수 있어야 하고, 마운트 보조 프로그램이 필요한 구성이라면 노드에 준비한다. [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: shared-nfs-demo
spec:
  capacity:
    storage: 1Gi
  accessModes: ["ReadWriteMany"]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: ""
  nfs:
    server: 192.0.2.25
    path: /export/k8s-demo
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: shared-nfs-demo
  namespace: default
spec:
  accessModes: ["ReadWriteMany"]
  storageClassName: ""
  volumeName: shared-nfs-demo
  resources:
    requests:
      storage: 1Gi
```

`storageClassName: ""`로 기본 StorageClass의 동적 생성 대상에서 제외하고 `volumeName`으로 준비된 PV를 지정했다. `kubectl get pv shared-nfs-demo`와 `kubectl -n default get pvc shared-nfs-demo`에서 두 리소스의 `Bound` 상태를 확인한다. 실제 파일 읽기·쓰기는 PVC를 마운트한 Pod에서 별도로 검증한다. 이 구성의 PV 용량 표기는 PVC 바인딩에 쓰며, NFS 공유 경로의 저장 한도는 서버 쪽 정책에 따른다.

##### CSI의 생성, 연결, 마운트 책임

PVC가 StorageClass를 요청하면 외부 프로비저너가 드라이버에 볼륨 생성을 요청하고 결과를 PV에 기록한다. 연결이 필요한 드라이버에서는 VolumeAttachment를 토대로 CSI attacher가 노드에 볼륨이 연결되도록 한다. 노드의 CSI 플러그인은 kubelet의 요청에 따라 장치 준비와 컨테이너에 노출할 경로 게시를 맡는다. 확장과 스냅샷은 드라이버와 관련 컨트롤러가 지원할 때 사용할 수 있다.

```mermaid
flowchart TD
    Claim["PVC와 StorageClass"] --> Provision["CSI 프로비저너: 볼륨 생성"]
    Provision --> PV["PV에 백엔드 볼륨 식별자 기록"]
    PV --> Attachment["필요 시 VolumeAttachment로 노드 연결"]
    Attachment --> Plugin["CSI 노드 플러그인: 마운트 또는 장치 준비"]
    Plugin --> Pod["Pod에 지정한 볼륨 경로 제공"]
    Snapshot["VolumeSnapshot"] -.->|드라이버 지원 필요| PV
```

CSI 컨트롤러 쪽에는 보통 `csi-provisioner`, `csi-attacher`, `csi-resizer` 같은 보조 컨테이너가 있다. 각 노드의 플러그인은 일반적으로 DaemonSet으로 설치한다. PVC의 요청 용량을 늘릴 때는 StorageClass의 `allowVolumeExpansion`과 드라이버 지원을 확인한다. 스냅샷은 `VolumeSnapshot` 오브젝트, 스냅샷 컨트롤러, 드라이버의 스냅샷 지원이 연결되어야 사용할 수 있다.

Longhorn은 볼륨별 엔진을 두고 데이터를 여러 노드에 있는 복제본으로 동기 복제할 수 있다. Longhorn Manager는 볼륨과 복제본 상태를 관리한다. RWX 볼륨은 Longhorn의 share manager를 통해 NFS로 제공할 수 있다. 엔진 버전과 배포 방식에 따라 노드 요구사항이 달라지므로 NFS 클라이언트나 iSCSI 관련 패키지의 필요 여부는 설치 문서에서 확인한다. 볼륨 복제본은 가용성에 사용되며, 클러스터 외부에 보존할 복구 지점은 백업 구성에서 별도로 준비한다. [Longhorn 문서](https://longhorn.io/docs/) · [Longhorn RWX Volumes](https://longhorn.io/docs/latest/nodes-and-volumes/volumes/rwx-volumes/)

```mermaid
flowchart LR
    App["Pod의 블록 볼륨 I/O"] --> Engine["Longhorn의 볼륨 엔진"]
    Engine -->|동기 복제| A["워커 A에 있는 복제본"]
    Engine -->|동기 복제| B["워커 B에 있는 복제본"]
    Manager["Longhorn Manager"] -.->|엔진과 복제본 관리| Engine
```

볼륨 사용을 기다리는 Pod는 `kubectl describe pvc PVC`와 `kubectl describe pod POD`에서 각각 PVC 생성과 마운트 이벤트를 확인한다. `kubectl get volumeattachments`는 연결 단계가 있는 드라이버를 진단하는 데 사용한다. Longhorn에서는 Longhorn 네임스페이스의 CSI Pod, 엔진, 복제본 상태를 함께 확인한다.

#### 노드 로그와 중앙 수집 경로

애플리케이션이 stdout이나 stderr로 쓰면 컨테이너 런타임이 로그를 노드에 기록한다. kubelet은 로그 회전과 보존을 관리하며, `kubectl logs`는 API 서버와 kubelet을 통해 컨테이너 로그를 읽는다. 일반적인 Linux 경로는 `/var/log/pods`이며 `/var/log/containers`에는 컨테이너별 로그를 가리키는 링크가 있을 수 있다. 다른 파일에 직접 쓴 로그는 stdout으로 보내거나 별도 수집 경로를 구성해야 한다. 이전 컨테이너의 로그는 남아 있으면 `--previous`로 볼 수 있고, Pod와 노드의 삭제에 대비하려면 외부 저장소에 수집해야 한다.

```mermaid
flowchart TD
    App["애플리케이션 stdout과 stderr"] --> Node["CRI 런타임의 노드 로그 파일"]
    Node --> Kubelet["kubelet이 제공하는 컨테이너 로그"]
    Kubelet --> CLI["kubectl logs"]
    Node --> Agent["노드별 DaemonSet의 로그 수집기"]
    Agent --> Loki["Loki: 저장과 조회 API"]
    UI["Grafana Explore"] -->|LogQL 조회| Loki
```

##### 노드에서 로그가 회전할 때

CRI 기반 환경에서는 kubelet의 `containerLogMaxSize`와 `containerLogMaxFiles`로 로그 회전 범위를 구성할 수 있다. `kubectl logs`로 읽는 범위는 최신 로그 파일로 제한되므로 이미 회전된 로그를 계속 조회해야 한다면 노드 수집기의 파일 추적과 중앙 보존 기간을 확인한다. 오래된 Docker Engine 예시에서 나오는 `json-file` 로그 드라이버 설정은 Docker 쪽 회전 정책이며, Kubernetes kubelet의 설정과 적용 위치가 다르다. [Kubernetes Logging Architecture](https://kubernetes.io/docs/concepts/cluster-administration/logging/)

##### 수집 방식 선택하기

- 노드 수집기는 DaemonSet을 사용해 노드의 컨테이너 로그에 접근한다. 애플리케이션별 수집기를 반복해서 배포하는 비용을 줄일 수 있다.
- 스트리밍 사이드카는 기존 애플리케이션이 볼륨에 쓴 `access.log`와 `app.log` 등을 읽어 stdout으로 보낸다. 컨테이너별 로그로 분리할 수 있고 파일 회전과 수명은 애플리케이션과 함께 관리해야 한다.
- 수집 사이드카는 볼륨의 로그를 중앙 저장소에 직접 전송한다. 워크로드별 파싱 규칙을 적용할 수 있는 대신 Pod마다 수집기의 자원을 사용한다.

실패 원인을 짧게 기록할 때는 `/dev/termination-log`를 사용할 수 있다. kubelet이 내용을 컨테이너 종료 상태의 메시지로 올린다. 재시작 이유와 당시 애플리케이션 로그를 함께 보는 것이 좋다. [Kubernetes Logging Architecture](https://kubernetes.io/docs/concepts/cluster-administration/logging/)

##### 컨테이너가 다시 시작된 시점의 기록 확인하기

하나의 Pod에 애플리케이션과 사이드카가 있으면 `-c`로 컨테이너를 지정한다. 현재 인스턴스의 로그와 이전 인스턴스의 로그를 비교하고, 같은 시각의 Pod 이벤트를 확인한다. 아래 명령은 각각 실습 환경의 Pod와 컨테이너 이름으로 바꾼 뒤 사용한다.

```bash
kubectl describe pod api-pod
kubectl logs api-pod -c app --timestamps --tail=100
kubectl logs api-pod -c app --previous --timestamps --tail=100
kubectl get events --field-selector involvedObject.name=api-pod
```

`--previous`는 같은 Pod에서 재시작하기 전 컨테이너 인스턴스의 기록을 읽는다. Deployment에서 Pod가 교체되어 이름이나 UID가 바뀌었다면 오래된 Pod를 대상으로 수집된 중앙 로그에서 시각, 컨테이너, Pod 이름을 함께 조회한다. 장애 시점을 애플리케이션 로그에서 확인할 수 없을 때는 종료 코드와 `lastState`, `/dev/termination-log`에 남은 메시지도 확인한다.

##### 로그 파이프라인의 구성요소 비교

| 구성 | 로그 처리와 저장 | 조회 화면 |
| --- | --- | --- |
| ELK | Logstash가 수집·변환하고 Elasticsearch가 로그를 인덱싱한다 | Kibana |
| EFK | Fluentd 계열 수집기와 Elasticsearch를 연결한다. 노드 에이전트로 Fluent Bit을 사용할 수 있다 | Kibana |
| PLG | Promtail이 전송하고 Loki가 라벨을 인덱싱해 로그를 조회한다. 새 배포의 수집기는 Alloy나 Fluent Bit으로 구성할 수 있다 | Grafana |

수집기에서 전송할 로그 경로와 Kubernetes 메타데이터를 설정한다. Loki의 로그 라벨은 조회할 스트림을 찾는 데 쓰고, 메시지의 세부값은 LogQL에서 파싱해 조회할 수 있다. [Loki 개요](https://grafana.com/docs/loki/latest/get-started/overview/) · [Loki에 Fluent Bit 연결하기](https://grafana.com/docs/loki/latest/send-data/fluentbit/)

##### Loki·Grafana와 메트릭 조회 실습

PLG는 Promtail이 노드 로그를 읽어 Loki에 보내고 Grafana가 이를 조회하는 구성이다. Promtail은 2026년 3월 2일에 지원이 종료되었으므로 새 구성에서는 Grafana Alloy 같은 지원 중인 수집기로 전달 경로를 구성할 수 있다. 로그의 네임스페이스, 앱, 컨테이너 이름을 라벨로 사용하면 범위를 좁히기 쉽다. 요청 ID처럼 값이 계속 증가하는 필드는 조회 시 파싱할 필드로 남긴다. [Promtail 지원 종료 안내](https://grafana.com/docs/loki/latest/send-data/promtail/)

예를 들어 노드마다 수집기 DaemonSet을 두고 ConfigMap에 수집 경로와 라벨 정책을 지정한다. 수집기는 Loki의 클러스터 내부 쓰기 주소로 전송하고, Grafana는 조회 주소를 데이터 소스로 쓴다. 제어 평면 노드의 Pod 로그까지 포함하려면 수집기가 그 노드에 배치될 수 있는지 확인한다. 예제 구성에서 Loki 데이터의 지속성을 위해 PVC를 사용했다면, Grafana 서비스의 외부 공개 여부와 Loki 스토리지 보존은 각각 설정해야 한다.

메트릭은 별도의 수집 경로를 사용한다. Metrics Server가 kubelet의 CPU·메모리 정보를 `metrics.k8s.io` API로 제공하면 `kubectl top`이나 HPA에서 사용할 수 있다. Prometheus를 설치한 경우 애플리케이션·노드 메트릭을 수집하고 저장해 장기간 변화나 경보 조건을 볼 수 있다. Grafana에서는 Loki와 Prometheus를 각각 데이터 소스로 연결할 수 있다. [Resource Metrics Pipeline](https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/)

```bash
kubectl logs deployment/api --tail=100
kubectl logs POD -c CONTAINER --previous --tail=100
kubectl top pods
kubectl -n observability port-forward service/grafana 3000:80
```

위 명령의 Deployment, Pod, 네임스페이스, Grafana Service 포트는 실습 환경에 맞춘다. Grafana에서 Loki 데이터 소스를 선택하고 수집기가 `namespace`와 `app` 라벨을 추가하도록 구성했다면 `{namespace="default", app="api"} |= "error"`로 조회할 수 있다. 로그가 보이지 않으면 먼저 `kubectl logs`에서 stdout 기록을 확인하고, 수집기가 해당 노드의 로그를 읽는지, Loki 전송과 라벨 설정이 성공했는지 점검한다.
