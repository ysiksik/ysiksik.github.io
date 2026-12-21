---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: 컨트롤러 - 중급
date: '2024-02-27 00:00:03 +0900'
categories:
- kubernetes-trending
comments: true

---

### StatefulSet, 외부 라우팅, 자동 확장

데이터를 가진 웹 서비스를 구성한다면 먼저 어떤 Pod에 고유한 이름과 저장소가 필요한지 결정한다. 외부 트래픽은 HTTP 라우팅 규칙으로 서비스에 나누고, 트래픽이 늘었을 때는 복제본 수와 워커 노드 용량을 별도로 확인한다.

* toc
{:toc}

#### StatefulSet의 이름, 네트워크, 저장소

| 구분 | Deployment가 관리하는 Pod | StatefulSet이 관리하는 Pod |
| --- | --- | --- |
| Pod 식별 | 같은 역할의 복제본 중 하나로 다룬다 | `storage-demo-0`처럼 ordinal을 가진 이름을 사용한다 |
| 네트워크 식별 | 보통 하나의 Service 주소로 묶는다 | Headless Service로 복제본마다 DNS 이름을 제공할 수 있다 |
| PVC 구성 | 템플릿에서 명시한 PVC를 참조한다 | `volumeClaimTemplates`로 복제본마다 별도 PVC를 생성한다 |
| 순서 | 설정된 전략에 맞춰 새 ReplicaSet으로 교체한다 | 기본 `OrderedReady`에서는 낮은 번호부터 만들고, 축소 시 높은 번호부터 제거한다 |

예를 들어 `storage-demo-1` Pod가 교체되면 새 UID를 받지만 같은 ordinal의 이름을 쓰며 기존 PVC가 보존되어 있으면 다시 사용할 수 있다. StatefulSet이 제공하는 식별자와 디스크는 DB 피어가 서로 찾아가는 데 쓸 수 있다. 데이터 복제, 리더 선출, 장애 시 역할 변경은 데이터베이스나 오퍼레이터의 기능이다.

```mermaid
flowchart TD
    Set["StatefulSet: storage-demo"] --> P0["Pod: storage-demo-0"]
    Set --> P1["Pod: storage-demo-1"]
    DNS["Headless Service: storage-demo"] --> P0
    DNS --> P1
    P0 --> C0["PVC: data-storage-demo-0"]
    P1 --> C1["PVC: data-storage-demo-1"]
    C0 --> V0["PV 0"]
    C1 --> V1["PV 1"]
```

예를 들어 MongoDB 복제 세트에서 Primary는 쓰기 요청을 받고, Secondary는 데이터를 복제하며 읽기 설정에 따라 조회를 처리할 수 있다. Arbiter는 투표에 참여하지만 데이터 사본을 저장하지 않는다. 어떤 멤버가 Primary가 될지는 MongoDB의 선출 절차가 결정한다. StatefulSet의 번호는 안정된 이름과 PVC를 다시 연결할 때 쓰며 이 역할을 고정하지 않는다. [MongoDB Replica Set Members](https://www.mongodb.com/docs/manual/core/replica-set-members/)

공유 PVC 하나를 Pod 템플릿에 넣으면 모든 복제본이 같은 볼륨을 참조한다. 그 PV가 로컬 디스크라면 해당 노드에서만 사용할 수 있고, 원격 볼륨이라도 `ReadWriteOnce`라면 여러 노드 동시 쓰기용으로 사용할 수 없다. 볼륨이 특정 노드나 가용 영역에 속하는 경우에는 PV의 node affinity 등 저장소 제약도 함께 확인한다. 복제본마다 독립된 데이터가 필요하면 `volumeClaimTemplates`가 PVC를 분리한다. 사용할 StorageClass가 정해져 있다면 아래 템플릿의 `spec.storageClassName`으로 지정할 수 있다.

기본 RollingUpdate는 큰 ordinal의 Pod부터 작은 ordinal 방향으로 교체하며, `partition`으로 업데이트할 번호의 범위를 제한할 수 있다. `Parallel` 정책은 스케일 변경 시 개별 Pod의 준비를 기다리는 제약을 줄인다. 기본 PVC 보존 정책은 `Retain`이며, `persistentVolumeClaimRetentionPolicy`로 StatefulSet 삭제나 축소 시의 정책을 조절할 수 있다. PVC를 삭제하는 정책과 PV 백엔드의 회수 정책은 각각 확인한다. [StatefulSets](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/)

##### ReplicaSet에서 PVC 하나를 참조하는 구성

다음 `shared-claim-demo.yaml`에서는 Redis나 데이터베이스를 올리기 전에, 일반 ReplicaSet 템플릿에서 `claimName`으로 PVC를 고정했을 때 어떤 일이 생기는지 확인한다. 실습에는 동적 프로비저닝을 지원하는 기본 StorageClass가 필요하다.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: shared-claim-demo
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: shared-claim-demo
spec:
  replicas: 1
  selector:
    matchLabels:
      app: shared-claim-demo
  template:
    metadata:
      labels:
        app: shared-claim-demo
    spec:
      containers:
        - name: reader
          image: busybox:1.37
          command: ["sleep", "3600"]
          volumeMounts:
            - name: shared
              mountPath: /data
              readOnly: true
      volumes:
        - name: shared
          persistentVolumeClaim:
            claimName: shared-claim-demo
```

`kubectl apply -f shared-claim-demo.yaml`을 실행하고 `kubectl get rs shared-claim-demo`, `kubectl get pods -l app=shared-claim-demo -o wide`, `kubectl get pvc shared-claim-demo`를 실행해 복제본, 배치 노드, 바인딩 상태를 확인한다. 격리된 실습에서 ReplicaSet의 복제본을 두 개로 올려도 템플릿의 `claimName`은 동일하고 새 PVC는 생기지 않는다. `ReadWriteOnce` 볼륨을 같은 노드의 두 Pod에서 사용할 수 있는 드라이버도 있고, 다른 노드에 배치되면 볼륨 연결 제약으로 대기할 수 있다. 아래 StatefulSet 실습에서는 두 번째 복제본에도 별도의 클레임이 생기는 것을 비교한다.

##### 복제본마다 다른 PVC를 쓰는 실습

`storage-demo.yaml`로 저장한다. 동적 볼륨을 지원하는 기본 StorageClass가 필요하다. 파일이 없는 경우에만 Pod 이름을 기록해서 같은 이름의 Pod를 다시 만들었을 때 파일이 남는지 확인할 수 있다. Headless Service의 selector와 StatefulSet의 labels, `serviceName`을 일치시킨다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: storage-demo
spec:
  clusterIP: None
  selector:
    app: storage-demo
  ports:
    - name: http
      port: 8080
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: storage-demo
spec:
  serviceName: storage-demo
  replicas: 2
  selector:
    matchLabels:
      app: storage-demo
  template:
    metadata:
      labels:
        app: storage-demo
    spec:
      containers:
        - name: web
          image: busybox:1.37
          command:
            - sh
            - -c
            - |
              if [ ! -f /data/index.html ]; then
                printf '%s recorded at %s\n' "$(hostname)" "$(date)" > /data/index.html
              fi
              exec httpd -f -p 8080 -h /data
          ports:
            - name: http
              containerPort: 8080
          readinessProbe:
            httpGet:
              path: /
              port: http
          volumeMounts:
            - name: data
              mountPath: /data
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 1Gi
```

```bash
kubectl apply -f storage-demo.yaml
kubectl rollout status statefulset/storage-demo --timeout=180s
kubectl get pod,pvc
kubectl exec storage-demo-1 -- cat /data/index.html
kubectl run peer-check --rm -it --restart=Never --image=busybox:1.37   -- wget -qO- http://storage-demo-1.storage-demo:8080
```

격리된 실습 네임스페이스에서는 `kubectl delete pod storage-demo-1`로 교체를 확인할 수 있다. 같은 이름의 새 Pod가 준비된 뒤 UID가 바뀌었는지, `data-storage-demo-1`과 파일 내용이 보존됐는지 본다. 스토리지 드라이버 자체를 제거하기 전에는 해당 클래스를 쓰는 PVC와 볼륨, 백업 상태를 확인한다. 클러스터에서 드라이버를 제거하는 절차와 개별 StatefulSet 실습을 정리하는 절차의 영향 범위가 다르다.

기본 보존 정책을 사용하는 실습에서는 `kubectl scale statefulset/storage-demo --replicas=1`을 실행한 뒤 `kubectl get pods,pvc`로 두 번째 Pod만 제거되고 두 번째 PVC는 남는지 확인할 수 있다. 다시 복제본을 2로 늘렸을 때 `storage-demo-1`이 같은 PVC를 사용하는지 파일 기록과 함께 본다.

#### Ingress가 HTTP 요청을 Service로 연결하는 방법

Ingress에는 호스트와 경로별 Service를 선언한다. 해당 `IngressClass`를 담당하는 컨트롤러가 규칙을 적용한다. 클라이언트가 그 컨트롤러에 접근할 주소는 구현에 따라 LoadBalancer나 NodePort를 사용할 수 있다. 호스트 기반 규칙을 확인할 때는 DNS 또는 요청의 Host 헤더를 맞춘다. TLS를 종료하려면 컨트롤러의 HTTPS 리스너와 지정한 호스트를 담은 인증서가 필요하다.

```mermaid
flowchart TD
    Browser["브라우저: shop.example.test"] --> Entry["로드 밸런서 또는 접근 가능한 노드 포트"]
    Entry --> Controller["Ingress 컨트롤러: Host와 경로 확인"]
    Rule["Ingress: 규칙과 TLS Secret 참조"] -.-> Controller
    Controller -->|/orders| Order["Service: orders"]
    Controller -->|/support| Support["Service: support"]
    Controller -->|/| Shop["Service: shop"]
```

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop
spec:
  ingressClassName: lab-ingress
  tls:
    - hosts: [shop.example.test]
      secretName: shop-tls
  rules:
    - host: shop.example.test
      http:
        paths:
          - path: /orders
            pathType: Prefix
            backend:
              service:
                name: orders
                port:
                  number: 80
          - path: /support
            pathType: Prefix
            backend:
              service:
                name: support
                port:
                  number: 80
          - path: /
            pathType: Prefix
            backend:
              service:
                name: shop
                port:
                  number: 80
```

실습에서는 `lab-ingress`를 설치된 클래스 이름으로 바꾸고, 같은 네임스페이스에 `orders`, `support`, `shop` Service와 `shop-tls` Secret을 준비한다. `Prefix` 규칙은 경로 요소 단위로 평가되고, 접두어를 백엔드에 전달하기 전에 제거할지는 구현의 설정에 따른다. `kubectl get ingressclass`와 `kubectl describe ingress shop`으로 컨트롤러 연동과 이벤트를 확인한다. [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/)

##### HTTPS 요청이 어디에서 종료되는지 확인하기

이 예제는 브라우저가 Ingress 컨트롤러의 HTTPS 리스너에 접속하고, 컨트롤러가 TLS를 종료한 뒤 `orders`나 `shop`의 HTTP 포트 80으로 요청을 전달하는 구성이다. `shop-tls`는 같은 네임스페이스의 `kubernetes.io/tls` Secret이며 `tls.crt`와 `tls.key`를 제공한다. 인증서의 이름은 `shop.example.test`와 일치해야 한다.

컨트롤러의 HTTPS 진입 주소가 `192.0.2.20`이고 테스트 CA를 사용하는 환경이라면 다음처럼 확인한다. 예시 주소와 CA 파일은 실습 환경의 값으로 바꾼다.

```bash
curl --resolve shop.example.test:443:192.0.2.20 \
  --cacert ./lab-ca.crt https://shop.example.test/orders
```

`--resolve`를 쓰면 실제 DNS 레코드를 추가하지 않고도 TLS의 이름 검증과 HTTP Host 라우팅을 확인할 수 있다. 컨트롤러가 HTTPS용 NodePort를 제공한다면 `--resolve`와 URL에 할당된 포트를 함께 지정한다. [Ingress TLS](https://kubernetes.io/docs/concepts/services-networking/ingress/#tls)

##### 가중치와 헤더를 사용하는 카나리

커뮤니티의 Ingress NGINX 컨트롤러는 구현 전용 annotation으로 가중치 또는 헤더 기반 카나리를 구성했다. 기존 구성의 `canary-weight`는 무작위 분배 비중이고, `canary-by-header`는 지정된 헤더를 먼저 평가한다. [Ingress NGINX 카나리 설정](https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/annotations/#canary) 해당 컨트롤러는 2026년 3월 유지보수가 종료되었다. 기존 규칙을 읽을 때는 Ingress 표준 필드와 컨트롤러 전용 annotation을 구분한다. Gateway API의 `HTTPRoute`를 지원하는 환경에서는 `backendRefs.weight`로 서비스 간 상대 비중을, `matches.headers`로 테스트 요청의 경로를 선언할 수 있다. [Ingress NGINX 종료 공지](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/) · [Gateway API의 HTTP 트래픽 분할](https://gateway-api.sigs.k8s.io/guides/user-guides/traffic-splitting/)

```mermaid
flowchart TD
    Route["Gateway의 shop HTTPRoute"] --> Match{"X-Release가 canary인가?"}
    Match -->|예| Canary["후보 서비스 shop-v2"]
    Match -->|아니요| Weight["가중치 90 대 10으로 서비스 선택"]
    Weight --> Stable["안정 서비스 shop-v1"]
    Weight --> Canary
```

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop-split
spec:
  parentRefs:
    - name: lab-gateway
  hostnames: [shop.example.test]
  rules:
    - matches:
        - headers:
            - name: X-Release
              value: canary
      backendRefs:
        - name: shop-v2
          port: 80
    - backendRefs:
        - name: shop-v1
          port: 80
          weight: 90
        - name: shop-v2
          port: 80
          weight: 10
```

이 라우트는 같은 네임스페이스의 `lab-gateway`와 v1·v2 서비스가 준비된 경우를 가정한다. 적용 후 `kubectl describe httproute shop-split`의 `Accepted`, `ResolvedRefs` 조건으로 리스너와 서비스 참조를 확인한다. 테스트 헤더를 넣은 요청을 먼저 확인하고, 헤더를 생략한 충분한 수의 요청에서 두 버전의 응답을 비교한다.

#### HPA, VPA, Cluster Autoscaler의 조정 대상

| 구성요소 | 조정 범위 | 기준과 확인할 점 |
| --- | --- | --- |
| HPA | Deployment·StatefulSet처럼 scale 하위 리소스를 지원하는 대상의 복제본 수 | CPU·메모리, 사용자 정의 메트릭, 외부 메트릭 등 |
| VPA | 각 컨테이너의 요청량과 설정에 따른 제한값 | 권장값, 생성 시 반영, 재생성 또는 지원되는 제자리 조정 방식 |
| Cluster Autoscaler | 연동된 노드 그룹의 크기 | 배치 가능한 노드가 없는 Pod, 노드 그룹 조건과 상한 |

VPA는 별도로 설치되는 구성요소다. HPA의 CPU 사용률은 request를 분모로 쓰므로 VPA가 같은 CPU request를 바꾸면 HPA의 판단에도 영향을 준다. 사용량을 조정하고 복제본을 조정하는 제어가 겹칠 때는 어떤 지표와 리소스를 각각 쓸지 결정한다. Cluster Autoscaler는 배치 불가 Pod를 관찰해 적절한 노드 그룹을 확장하는 방식을 사용한다. Pod가 요구하는 affinity나 볼륨 제약을 제공할 수 있는 노드 그룹이 있어야 한다. 규모가 줄어든 뒤에는 이동해야 할 Pod를 다른 노드가 수용할 수 있는지, PodDisruptionBudget이 자발적 축출을 허용하는지에 따라 노드 제거가 가능한지도 달라진다. [Vertical Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/vertical-pod-autoscale/) · [Node Autoscaling](https://kubernetes.io/docs/concepts/cluster-administration/node-autoscaling/)

```mermaid
flowchart TD
    Kubelet["노드 kubelet의 CPU와 메모리 측정"] --> Metrics["Metrics Server"]
    Metrics --> API["metrics.k8s.io API"]
    API --> HPA["HPA가 목표 복제본 계산"]
    HPA --> Scale["Deployment의 scale 값 변경"]
    Scale --> Pods["ReplicaSet이 Pod 수 조정"]
    Pods -->|배치 불가 Pod가 생김| Autoscaler["Cluster Autoscaler가 노드 그룹 검토"]
```

##### CPU 사용률 계산과 실습

각 Pod의 CPU request가 `200m`이고 목표 평균 사용률이 `50%`라면 목표 평균 사용량은 Pod당 `100m`다. 현재 복제본이 2개이고 평균 사용량이 `300m`라면 기본 공식의 결과는 `ceil(2 × 300 / 100) = 6`이다. 복제본이 6개가 된 뒤 평균이 `50m`이면 공식상 `3`이 된다. 3개 상태에서도 같은 평균이 이어진다고 가정하면 `ceil(3 × 50 / 100) = 2`로 계산한다. 실제 변경은 허용 오차, 지표 누락, 기동 중인 Pod, 최소·최대 복제본, `behavior` 정책의 영향을 받는다. [Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: cpu-demo
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: cpu-demo
  minReplicas: 2
  maxReplicas: 6
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 50
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
```

실습용 클러스터에 Metrics Server가 있고, CPU 부하를 만드는 HTTP 서비스가 필요하다. 아래 Kubernetes 실습용 이미지를 사용할 수 있다.

```bash
kubectl create deployment cpu-demo --image=registry.k8s.io/hpa-example --replicas=2
kubectl set resources deployment/cpu-demo --requests=cpu=200m --limits=cpu=500m
kubectl expose deployment cpu-demo --port=80
kubectl apply -f cpu-demo-hpa.yaml
kubectl top pods
kubectl get hpa cpu-demo -w
```

다른 터미널에서 다음 Pod로 부하를 만든 뒤 Ctrl+C로 종료한다. HPA의 CPU 값이 `<unknown>`이면 `kubectl describe hpa cpu-demo`로 메트릭 상태를 살펴보고, 대상 Pod의 CPU request와 Metrics API 등록 여부를 확인한다.

```bash
kubectl run cpu-demo-load --rm -it --restart=Never --image=busybox:1.37 --   sh -c 'while true; do wget -qO- http://cpu-demo >/dev/null; done'
```

CPU·메모리 `Resource` 지표에 더해, 메트릭 어댑터가 제공한다면 Pod당 요청 수에는 `Pods`, 특정 오브젝트의 지표에는 `Object`, 외부 큐 적재량에는 `External`을 선택할 수 있다. `Utilization`은 request 대비 비율, `AverageValue`는 Pod당 평균값, `Value`는 해당 지표의 목표값을 비교하는 방식이다. 예를 들어 CPU는 Metrics Server를 이용하고, HTTP 요청률은 메트릭 어댑터가 제공하는 Kubernetes 사용자 정의 메트릭 API에서 가져올 수 있다. 여러 지표가 있으면 HPA는 일반적으로 각각 제안한 값 중 가장 큰 복제본 수를 사용한다.
