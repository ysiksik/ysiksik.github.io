---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: 기초 다지기
date: '2023-12-19 00:00:02 +0900'
categories:
- kubernetes-trending
comments: true

---

### 서버 자원과 배포 단위

업무 시간에 조회 요청이 몰리고 야간에는 배치 작업이 많은 시스템을 생각해 보자. 각 서비스에 전용 서버를 배정하면 서로 다른 시간대의 최대 부하를 따로 준비하게 된다. 클러스터에서는 노드의 여유 자원을 여러 워크로드에 나눠 쓸 수 있다. 스케줄러는 Pod가 선언한 requests 등을 기준으로 배치하고, 여유가 모자라면 Pod는 배치를 기다린다.

* toc
{:toc}

#### 확장, 복구, 업데이트가 해결하는 문제

- 수평 확장은 같은 애플리케이션의 복제본을 늘린다. HPA를 구성하면 CPU 사용률이나 제공되는 다른 메트릭을 기준으로 복제본 수를 조정할 수 있다. 새 Pod를 받아줄 노드 자원도 필요하다.
- 자체 복구는 컨테이너를 재시작하거나 컨트롤러가 대체 Pod를 만드는 방식으로 이루어진다. 재배치 가능한 저장소, 충분한 노드 용량, 가용 복제본 수에 따라 복구 시간이 달라진다.
- 순차 업데이트는 구버전과 신버전의 복제본을 단계적으로 교체한다. 요청을 계속 처리하려면 신버전의 readiness, 종료 중 연결 처리, 두 버전의 호환성을 함께 확인한다.

```mermaid
flowchart TD
    Demand["조회 서비스의 부하 증가"] --> Scale["조회 Deployment의 복제본 증가"]
    Failure["워커 노드 장애"] --> Replace["컨트롤러가 대체 Pod 생성"]
    Version["새 컨테이너 이미지 지정"] --> Rollout["Deployment가 준비 상태를 보며 Pod 교체"]
    Scale --> Pool["클러스터 노드의 가용 자원"]
    Replace --> Pool
    Rollout --> Pool
```

#### VM과 컨테이너의 실행 환경

VM마다 게스트 OS가 부팅된다. 하이퍼바이저가 지원하면 Windows 호스트에서 Linux 게스트를 실행할 수 있다. namespace별로 분리하는 대상에는 프로세스 ID, 마운트, 네트워크 등이 있다. cgroup의 CPU·메모리 제어는 같은 커널에서 여러 작업이 자원을 나눠 쓰게 한다. Linux 컨테이너는 Linux 커널 위에서 동작하므로 Windows나 macOS의 Docker Desktop은 Linux VM을 통해 이를 제공한다. 이미지로 Node.js나 JDK 버전을 통일해도 CPU 아키텍처와 커널 기능의 호환성은 확인해야 한다.

```mermaid
flowchart TD
    Host["호스트의 CPU, 메모리, 디스크"] --> Hypervisor["하이퍼바이저"]
    Hypervisor --> GuestA["VM A: 게스트 OS와 앱"]
    Hypervisor --> GuestB["VM B: 게스트 OS와 앱"]
    Host --> Kernel["Linux 커널"]
    Kernel --> A["컨테이너 A: 앱과 의존성"]
    Kernel --> B["컨테이너 B: 앱과 의존성"]
```

컨테이너는 커널을 공유하므로 커널 보안 업데이트와 컨테이너 권한 설정이 중요하다. 확장 단위는 VM이나 컨테이너의 종류보다 애플리케이션을 어떻게 패키징했는지에 좌우된다. 예를 들어 조회 API와 리포트 생성기가 별도 Deployment라면 리포트 쪽만 복제본을 늘릴 수 있다. 한 Pod의 컨테이너들은 Pod가 복제될 때 함께 복제된다. [Pod의 실행 모델](https://kubernetes.io/docs/concepts/workloads/pods/)

#### 같은 웹 앱을 세 환경에서 실행하기

먼저 `hello.js`로 응답을 만들어 본다. 외부에서 넘겨준 포트를 받을 수 있도록 모든 인터페이스의 8000번 포트에서 수신한다.

```javascript
const http = require('node:http');

http.createServer((_request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end('Hello Kubernetes!\n');
}).listen(8000, '0.0.0.0');
```

```bash
node hello.js
# 다른 터미널에서 실행
curl http://127.0.0.1:8000
```

같은 디렉터리에 `Dockerfile`을 만든다. 이미지를 실행하면 호스트에 Node.js를 별도로 설치하지 않아도 이미지 안의 런타임이 애플리케이션을 실행한다.

```dockerfile
FROM node:24-slim
WORKDIR /app
COPY hello.js .
USER node
EXPOSE 8000
CMD ["node", "hello.js"]
```

```bash
docker build -t hello-k8s:1.0 .
docker run --rm -p 127.0.0.1:8100:8000 hello-k8s:1.0
# 다른 터미널에서 실행
curl http://127.0.0.1:8100
```

워커 노드에서 이미지를 받을 수 있도록 본인이 사용할 수 있는 레지스트리에 올린다. Bash에서 아래 값을 자기 계정명으로 바꾸고, 비공개 저장소라면 클러스터에 이미지 풀 인증을 추가한다.

```bash
IMAGE=docker.io/YOUR_ACCOUNT/hello-k8s:1.0
docker login
docker tag hello-k8s:1.0 "$IMAGE"
docker push "$IMAGE"

kubectl create deployment hello --image="$IMAGE"
kubectl expose deployment hello --name=hello --port=8200 --target-port=8000
kubectl rollout status deployment/hello --timeout=120s
kubectl get pods -l app=hello
kubectl port-forward service/hello 8200:8200
# 다른 터미널에서 실행
curl http://127.0.0.1:8200
```

```mermaid
flowchart TD
    Code["hello.js"] --> Local["Node.js에서 직접 실행"]
    Code --> Image["Docker 이미지 빌드"]
    Image --> Docker["로컬 Docker: 8100에서 8000으로 전달"]
    Image --> Registry["이미지 레지스트리"]
    Registry --> Pod["Deployment의 Pod: 8000"]
    Terminal["로컬 터미널: 8200"] --> Service["Service: 8200"]
    Service --> Pod
```

##### 매니페스트로 Pod와 Service의 연결 관계 보기

`kubectl get deployment hello -o yaml`과 `kubectl get service hello -o yaml`을 실행하면 Deployment의 `spec.template.metadata.labels`와 Service의 `spec.selector`가 같은 `app=hello`를 쓰는 것을 볼 수 있다. 앞에서 배포한 이미지로 독립적인 Pod 하나를 직접 실행하려면 아래 구성을 `hello-standalone.yaml`에 적고 이미지 경로를 자신의 레지스트리로 바꾼다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: hello-standalone
  labels:
    app: hello-standalone
spec:
  containers:
    - name: hello
      image: docker.io/your-account/hello-k8s:1.0
      ports:
        - name: http
          containerPort: 8000
---
apiVersion: v1
kind: Service
metadata:
  name: hello-standalone
spec:
  selector:
    app: hello-standalone
  ports:
    - port: 8200
      targetPort: http
```

`kubectl apply -f hello-standalone.yaml`로 적용하고 `kubectl get pods,endpointslices`의 변화를 본다. 격리된 실습에서 이 Pod를 지우면 Service의 백엔드가 비어 있는 채로 유지된다. 앞에서 만든 Deployment가 관리하는 Pod를 지우면 ReplicaSet이 대체 Pod를 만들고, 새 Pod가 준비되면 Service의 대상 주소가 갱신된다. 두 실습이 서로 영향을 주지 않도록 Service selector를 구분했다.

`kubectl port-forward service/hello`는 Service의 가상 IP를 경유하는 대신, Service가 가리키는 Pod 하나를 선택해 로컬 요청을 터널링한다. Service의 가상 IP 경로를 확인하려면 클러스터 안의 다른 Pod에서 Service 이름으로 요청한다.

`ImagePullBackOff`라면 `kubectl describe pod`에서 이미지 이름, 태그, 레지스트리 인증 관련 이벤트를 확인한다. Pod가 준비됐는데 요청이 실패하면 `kubectl get endpointslices -l kubernetes.io/service-name=hello`로 서비스 백엔드가 등록됐는지 확인한다.

실습 이후 다른 장비에서도 접속해야 한다면 노드 네트워크의 NodePort 또는 환경에서 지원하는 LoadBalancer를 사용할 수 있다. `spec.externalIPs`는 예전 매니페스트에서 볼 수 있다. 이 필드는 사용자가 이미 노드로 라우팅한 외부 주소에 Service를 연결하며, 주소를 새로 할당해 주지는 않는다. Kubernetes v1.36부터 이 필드가 사용 중단 권고 대상이 되었다. [Service ExternalIPs 사용 중단 안내](https://kubernetes.io/blog/2026/05/14/kubernetes-v1-36-deprecation-and-removal-of-service-externalips/)

#### 클러스터 안에서 각 오브젝트가 맡는 일

| 구성요소 | 맡는 일 |
| --- | --- |
| 제어 평면과 워커 노드 | 상태를 관리하고 설정된 워크로드를 실행한다 |
| Namespace | Pod와 Service 같은 오브젝트의 이름과 정책 범위를 나눈다 |
| Service와 Volume | 요청을 백엔드로 연결하고 파일시스템이나 외부 저장소를 제공한다 |
| ConfigMap과 Secret | 설정값이나 인증 정보를 환경 변수 또는 파일로 전달한다 |
| ResourceQuota와 LimitRange | 네임스페이스 총량을 제한하거나 개별 리소스의 기본값과 범위를 설정한다 |
| Deployment와 DaemonSet | 복제본의 버전을 교체하거나 조건에 맞는 노드마다 에이전트를 배치한다 |
| Job과 CronJob | 완료를 추적하는 작업을 실행하거나 일정에 맞춰 Job을 생성한다 |

Service의 selector는 같은 Namespace의 Pod를 대상으로 평가한다. 다른 Namespace의 클라이언트도 서비스의 DNS 이름을 사용해 요청할 수 있으며, 네임스페이스 사이의 트래픽을 제어하려면 이를 지원하는 네트워크 구현과 NetworkPolicy가 필요하다. [Kubernetes Service](https://kubernetes.io/docs/concepts/services-networking/service/)
