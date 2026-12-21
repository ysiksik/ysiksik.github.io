---
layout: post
bigtitle: '대세는 쿠버네티스 [초급~중급]'
subtitle: 쿠버네티스 설치
date: '2023-12-20 00:00:02 +0900'
categories:
- kubernetes-trending
comments: true

---

### 가상 머신으로 쿠버네티스 클러스터 설치하기

제어 평면 한 대와 워커 두 대를 띄우면 노드가 클러스터에 등록되고, Pod가 워커에 배치되며, 서로 다른 노드의 Pod가 통신하는 과정까지 확인할 수 있다. 아래 절차는 VirtualBox가 가상 머신을 실행하고, Vagrant가 VM 생성과 SSH 접속을 관리하며, 각 Linux VM 안에서 kubeadm으로 클러스터를 구성하는 방식이다.

* toc
{:toc}

#### 호스트와 노드 네트워크

호스트의 CPU 아키텍처에 맞는 VirtualBox와 Vagrant를 설치하고, `VBoxManage --version`과 `vagrant --version`으로 실행 여부를 확인한다. SSH는 Vagrant에 포함된 접속 명령을 쓰거나 OpenSSH 등 기존 클라이언트를 사용해도 된다. [VirtualBox 다운로드](https://www.oracle.com/virtualization/technologies/vm/downloads/virtualbox-downloads.html) · [Vagrant 설치](https://developer.hashicorp.com/vagrant/install)

| 구성요소 | 역할 |
| --- | --- |
| VirtualBox와 Vagrant | VM과 가상 네트워크를 정의하고 실행한다 |
| SSH | 호스트에서 Linux VM의 셸에 접속한다. `vagrant ssh`나 사용하는 SSH 클라이언트를 이용할 수 있다 |
| 노드 간 사설 네트워크 | API 서버, 워커 노드, 호스트가 필요한 주소에 접근한다 |
| NAT 인터페이스 | VM에서 패키지 저장소와 이미지 레지스트리에 접근한다 |
| Pod CIDR과 Service CIDR | 각각 Pod와 가상 Service 주소에 쓸 범위를 지정한다 |

실습용 예시는 VM 사설망을 `192.168.56.0/24`, 제어 평면을 `192.168.56.30`, 워커를 `192.168.56.31`과 `192.168.56.32`로 두고, Pod에 `10.244.0.0/16`, Service에 `10.96.0.0/12`를 사용한다. 호스트 네트워크, VPN, 기존 클러스터와 주소 범위가 겹치면 값을 조정한다. Vagrant 박스는 호스트의 CPU 아키텍처와 가상화 공급자가 지원하는 이미지를 선택한다.

```mermaid
flowchart TD
    Host["호스트 PC: Vagrant와 SSH"] --> Private["VirtualBox 사설 네트워크"]
    Private --> Control["제어 평면: 192.168.56.30"]
    Private --> WorkerA["워커 1: 192.168.56.31"]
    Private --> WorkerB["워커 2: 192.168.56.32"]
    WorkerA -->|노드 등록| Control
    WorkerB -->|노드 등록| Control
    WorkerA <-->|CNI 연결| WorkerB
    Guest["각 VM의 NAT 인터페이스"] --> Internet["패키지 저장소와 이미지 레지스트리"]
```

#### 제어 평면을 초기화하고 워커 연결하기

1. Vagrantfile이 있는 디렉터리에서 `vagrant up`과 `vagrant status`를 실행한다. `vagrant ssh VM이름`으로 각 머신에 접속해 호스트 이름과 네트워크 주소가 의도대로 설정되었는지 확인한다.
2. 모든 노드에 CRI 런타임과 kubeadm, kubelet, kubectl을 설치한다. 배포판과 Kubernetes 마이너 버전에 맞는 공식 패키지 절차를 사용한다. systemd 환경에서는 런타임과 kubelet의 cgroup 드라이버를 맞춘다. 기본 설정에서는 swap이 켜져 있으면 kubelet이 시작하지 못할 수 있다. [kubeadm 설치](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/install-kubeadm/)
3. 제어 평면 VM에서 다음처럼 초기화한다. 여러 NIC가 있다면 지정한 API 주소로 워커가 접근할 수 있는지 확인한다. kubelet이 노드 주소로 NAT 쪽을 선택하는 환경에서는 VM별 kubelet 노드 IP도 지정한다.

```bash
sudo kubeadm init   --apiserver-advertise-address=192.168.56.30   --pod-network-cidr=10.244.0.0/16   --service-cidr=10.96.0.0/12

mkdir -p "$HOME/.kube"
sudo install -m 0600 -o "$(id -u)" -g "$(id -g)"   /etc/kubernetes/admin.conf "$HOME/.kube/config"
```

4. 사용할 CNI를 설치하고, CNI가 요구하는 주소 풀 설정을 Pod CIDR과 맞춘다. 초기화 직후 CoreDNS가 아직 준비되지 않을 수 있다. 관리용 kubeconfig에는 자격 증명이 들어 있으므로 저장소에 추가하지 않는다.
5. 초기화 결과에 나온 `kubeadm join` 명령을 워커마다 실행한다. 부트스트랩 토큰이 만료되면 제어 평면에서 `sudo kubeadm token create --print-join-command`로 다시 생성한다. [kubeadm 클러스터 구성](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/create-cluster-kubeadm/)

```mermaid
flowchart TD
    Provision["Linux VM과 노드 네트워크 준비"] --> Tools["런타임, kubelet, kubeadm 설치"]
    Tools --> Init["제어 평면에서 kubeadm init"]
    Init --> Config["관리 kubeconfig 설정"]
    Config --> CNI["CNI 설치"]
    Init --> Join["워커에서 kubeadm join"]
    CNI --> Check["노드와 CoreDNS 상태 확인"]
    Join --> Check
```

##### 노드 주소와 NAT 주소 확인하기

각 VM의 `ip -br address`와 `ip route`를 비교한다. VirtualBox에서 사설망과 NAT 인터페이스를 함께 만들면, 각 VM이 NAT에서 비슷하거나 같은 주소를 보더라도 노드 간 통신에는 서로 다른 사설망 주소를 사용한다. `kubectl get nodes -o wide`의 `INTERNAL-IP`도 그 사설망 주소여야 다른 노드에서 예측한 경로로 접근할 수 있다.

#### 설치 결과 확인하기

```bash
kubectl get nodes -o wide
kubectl get pods -A -o wide
kubectl -n kube-system rollout status deployment/coredns --timeout=120s
```

워커의 `STATUS`가 `Ready`인지, `INTERNAL-IP`가 계획한 사설망 주소인지, CNI와 CoreDNS가 동작하는지 차례로 본다. 워커가 등록되지 않으면 워커에서 제어 평면의 TCP 6443 포트까지의 경로와 kubelet 로그를 확인한다. 클러스터 상태는 CLI에서 확인할 수 있고, 웹 UI가 필요한 경우 운영 중인 UI를 별도로 설치하고 RBAC에 맞춘 계정으로 접근한다. [Kubernetes 웹 UI 안내](https://kubernetes.io/docs/tasks/access-application-cluster/web-ui-dashboard/)
