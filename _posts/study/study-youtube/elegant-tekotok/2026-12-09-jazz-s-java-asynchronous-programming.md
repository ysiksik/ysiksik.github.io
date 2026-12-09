---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 재즈의 자바 비동기 프로그래밍 이해
date: '2026-12-09 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 재즈의 자바 비동기 프로그래밍 이해
[https://youtu.be/uiWIPhhFtcw?si=cyPNheMQ0jfnqDTW](https://youtu.be/uiWIPhhFtcw?si=cyPNheMQ0jfnqDTW)
# 재즈의 자바 비동기 프로그래밍 이해
* toc
{:toc}

---


### Java 비동기 프로그래밍 완벽 이해 - 동기·비동기, Blocking·Non-Blocking, Future, Callback, CompletableFuture

백엔드 애플리케이션을 개발하다 보면 하나의 요청을 처리하기 위해 여러 작업을 수행해야 하는 상황이 발생합니다.

예를 들어 사용자가 상품 상세 페이지에 접속했다고 가정하겠습니다.

서버는 다음 정보를 조회해야 합니다.

- 상품 정보
- 상품 재고
- 사용자별 할인 쿠폰
- 배송 예상일

각 정보는 서로 다른 데이터베이스 테이블이나 외부 서비스에서 조회할 수 있습니다.

이때 모든 작업을 순서대로 실행한다면 어떻게 될까요?

```text
상품 정보 조회
    |
    v
재고 조회
    |
    v
쿠폰 조회
    |
    v
배송 예상일 조회
    |
    v
최종 응답
```

각 작업에 300ms가 소요된다면 전체 응답에는 약 1,200ms가 필요할 수 있습니다.

하지만 네 작업이 서로 독립적이라면 반드시 순서대로 실행할 필요는 없습니다.

```text
             상품 정보 조회
             /
요청 수신 --- 재고 조회
             \
              쿠폰 조회
               \
                배송 예상일 조회

                    |
                    v

                결과 조합
                    |
                    v

                  응답
```

네 작업을 동시에 진행할 수 있는 환경이라면 전체 응답 시간은 가장 오래 걸리는 작업의 시간에 가까워질 수 있습니다.

물론 실제 응답 시간에는 스레드 스케줄링, 네트워크 지연, 데이터베이스 처리 시간, 결과 조합 비용 등이 포함되므로 항상 정확히 300ms가 되는 것은 아닙니다.

중요한 것은 **서로 독립적인 작업을 반드시 순서대로 처리할 필요는 없다는 점**입니다.

Java에서는 이를 구현하기 위해 다양한 동시성 및 비동기 프로그래밍 기술을 제공합니다.

대표적으로 다음과 같습니다.

- `Thread`
- `Runnable`
- `Callable`
- `Future`
- `Callback`
- `CompletableFuture`
- `ExecutorService`
- Java NIO
- Virtual Thread

그런데 이러한 기술을 학습하다 보면 자주 혼동하는 개념이 있습니다.

바로 동기, 비동기, 블로킹, 논블로킹입니다.

많은 개발자가 다음과 같이 이해하기도 합니다.

> 동기는 블로킹이고, 비동기는 논블로킹이다.

하지만 이 설명은 정확하지 않습니다.

동기와 비동기는 작업 결과를 처리하는 방식에 관한 개념이고, 블로킹과 논블로킹은 작업을 수행하거나 결과를 기다리는 동안 현재 스레드가 대기하는지에 관한 개념입니다.

따라서 두 개념은 별도로 구분해야 합니다.

실제로 다음 네 가지 조합이 모두 가능합니다.

| 조합 | 특징 |
|---|---|
| 동기 + 블로킹 | 작업 결과를 기다리는 동안 현재 스레드가 멈춤 |
| 동기 + 논블로킹 | 호출이 즉시 반환되고 호출자가 결과를 직접 확인 |
| 비동기 + 블로킹 | 작업은 별도로 실행되지만 일부 단계나 실행 스레드에서 블로킹 발생 |
| 비동기 + 논블로킹 | 작업을 요청한 후 기다리지 않고 완료 시 결과를 전달받음 |

이번 글에서는 이 네 가지 조합을 먼저 정확하게 이해한 뒤, Java의 `Future`, `Callback`, `CompletableFuture`가 각각 어떤 문제를 해결하기 위해 등장했는지 살펴보겠습니다.

---

### 개념

#### 동기(Synchronous)란?

동기란 호출자와 작업의 결과 처리가 연결된 방식입니다.

일반적인 동기 메서드 호출에서는 호출자가 메서드를 실행하고, 해당 호출의 결과를 전달받은 다음 후속 로직을 수행합니다.

예를 들어 다음 코드를 살펴보겠습니다.

```java
public class SynchronousExample {

    public static void main(String[] args) {

        System.out.println("작업 A 시작");

        String result = executeTask();

        System.out.println("작업 결과: " + result);

        System.out.println("작업 B 시작");
    }

    private static String executeTask() {

        return "완료";
    }
}
```

실행 흐름은 다음과 같습니다.

```text
Main Thread
    |
    v
작업 A 시작
    |
    v
executeTask()
    |
    v
결과 반환
    |
    v
작업 B 시작
```

호출자는 `executeTask()`의 결과를 받은 다음 후속 로직을 진행합니다.

동기 방식의 중요한 특징은 **작업 결과가 현재 호출 흐름의 일부로 전달된다는 점**입니다.

다만 동기라고 해서 애플리케이션 전체에서 여러 작업이 동시에 실행될 수 없다는 의미는 아닙니다.

예를 들어 여러 스레드가 각각 동기 메서드를 실행할 수도 있습니다.

따라서 동기를 단순히 하나의 스레드에서 모든 작업을 순차적으로 수행하는 것으로만 이해하면 안 됩니다.

---

#### 비동기(Asynchronous)란?

비동기는 작업을 요청한 뒤 해당 작업의 완료를 기다리지 않고 호출자가 다른 작업을 진행할 수 있는 방식입니다.

작업 결과는 나중에 별도의 수단으로 전달받습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

사용자가 파일 업로드를 요청합니다.

파일 업로드에는 시간이 걸리지만 사용자는 그동안 다른 기능을 사용할 수 있어야 합니다.

이 경우 다음과 같은 흐름을 만들 수 있습니다.

```mermaid
sequenceDiagram
    participant A as Main Thread
    participant B as Worker Thread

    A->>B: 파일 업로드 작업 요청

    Note over A: 다른 작업 계속 수행

    B->>B: 파일 업로드 처리

    B-->>A: 완료 결과 전달
```

핵심은 파일 업로드가 완료될 때까지 호출자가 반드시 멈춰 있을 필요가 없다는 점입니다.

이처럼 비동기 프로그래밍에서는 작업 요청과 작업 완료 시점이 분리됩니다.

작업 결과는 `Future`, `Callback`, `CompletableFuture` 등을 통해 전달받을 수 있습니다.

---

### Blocking과 Non-Blocking

동기와 비동기를 이해했다면 블로킹과 논블로킹도 구분해야 합니다.

두 개념은 매우 밀접하게 사용되지만 서로 동일하지 않습니다.

#### Blocking이란?

블로킹은 특정 작업을 수행하거나 결과를 기다리는 동안 현재 스레드가 다음 작업을 진행하지 못하고 대기하는 상황을 의미합니다.

대표적인 예가 다음 코드입니다.

```java
Thread.sleep(1000);
```

이 코드를 실행한 스레드는 약 1초 동안 대기합니다.

또 다른 예로 다음 코드가 있습니다.

```java
String result = future.get();
```

`Future`의 작업이 아직 완료되지 않았다면 `get()`을 호출한 스레드는 결과가 준비될 때까지 기다립니다.

블로킹의 핵심은 **작업이 완료될 때까지 호출 스레드가 진행하지 못할 수 있다는 점**입니다.

다만 여기서 주의할 점이 있습니다.

Java의 `Thread.State.BLOCKED`와 일반적으로 말하는 블로킹은 완전히 같은 개념이 아닙니다.

예를 들어 다음과 같은 상황이 있습니다.

| 상황 | 대표적인 Java 스레드 상태 |
|---|---|
| `synchronized` 모니터 진입 대기 | `BLOCKED` |
| `Object.wait()` 호출 | `WAITING` |
| `Thread.sleep()` 호출 | `TIMED_WAITING` |
| `Future.get()` 결과 대기 | 구현과 상황에 따라 `WAITING` 등 |

즉, 블로킹 호출이라고 해서 반드시 Java 스레드 상태가 `BLOCKED`가 되는 것은 아닙니다.

---

#### Non-Blocking이란?

논블로킹은 작업이 즉시 완료될 수 없더라도 호출자가 계속 대기하지 않도록 설계된 방식입니다.

대표적인 예가 Java NIO의 논블로킹 채널입니다.

```java
channel.configureBlocking(false);
```

논블로킹 모드로 설정한 `SocketChannel`에서는 읽을 데이터가 준비되지 않았을 때 `read()`가 0을 반환할 수 있습니다.

```java
int bytesRead = channel.read(buffer);
```

즉, 데이터를 읽을 수 있을 때까지 무조건 기다리는 것이 아닙니다.

현재 읽을 수 있는 데이터가 없다면 즉시 반환하고 호출자는 다른 작업을 수행할 수 있습니다.

논블로킹의 핵심은 다음과 같습니다.

**작업을 완료할 수 없는 상황에서도 현재 스레드가 불필요하게 대기하지 않도록 하는 것**입니다.

---

### 동기·비동기와 Blocking·Non-Blocking의 차이

두 개념을 다음과 같이 구분할 수 있습니다.

| 구분 | 동기·비동기 | 블로킹·논블로킹 |
|---|---|---|
| 주요 관심사 | 작업 완료와 결과를 어떻게 처리하는가? | 작업 중 호출 스레드가 대기하는가? |
| 동기 | 호출자가 결과를 직접 처리하는 흐름 | |
| 비동기 | 완료를 나중에 통지받거나 후속 작업에 연결 | |
| 블로킹 | | 현재 스레드의 실행이 대기 상태에 들어갈 수 있음 |
| 논블로킹 | | 작업이 준비되지 않아도 호출이 반환될 수 있음 |

이를 이해하기 위해 다음 두 가지 질문을 구분하면 좋습니다.

**첫 번째 질문**

> 작업 결과를 누가, 어떤 방식으로 처리하는가?

이 질문은 동기와 비동기를 구분하는 기준입니다.

**두 번째 질문**

> 작업을 요청하거나 결과를 확인하는 동안 현재 스레드가 기다려야 하는가?

이 질문은 블로킹과 논블로킹을 구분하는 기준입니다.

이제 네 가지 조합을 실제 Java 코드로 살펴보겠습니다.

---

### 동기 + 블로킹(Synchronous + Blocking)

가장 직관적인 조합입니다.

호출자가 작업을 실행하고 결과가 반환될 때까지 대기합니다.

예를 들어 외부 HTTP API를 호출한다고 가정하겠습니다.

```java
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

public class SyncBlockingExample {

    public static void main(String[] args) throws Exception {

        HttpClient client = HttpClient.newHttpClient();

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://example.com"))
                .GET()
                .build();

        System.out.println("API 요청 시작");

        HttpResponse<String> response = client.send(
                request,
                HttpResponse.BodyHandlers.ofString()
        );

        System.out.println("응답 코드: " + response.statusCode());

        System.out.println("다음 작업 실행");
    }
}
```

중요한 부분은 다음입니다.

```java
HttpResponse<String> response = client.send(
        request,
        HttpResponse.BodyHandlers.ofString()
);
```

`HttpClient.send()`는 동기 HTTP 요청 API입니다.

호출자는 HTTP 응답을 받을 때까지 해당 호출에서 대기할 수 있습니다.

실행 흐름을 표현하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant M as Main Thread
    participant S as External Server

    M->>S: HTTP 요청

    Note over M: 응답 대기<br/>Blocking

    S-->>M: HTTP 응답

    Note over M: 후속 작업 실행
```

이 방식의 장점은 코드 흐름이 직관적이라는 점입니다.

요청을 보내고 결과를 확인한 다음 후속 작업을 수행합니다.

반면 외부 API의 응답이 지연되면 호출 스레드도 그동안 대기해야 합니다.

특히 제한된 스레드 풀에서 많은 요청이 동시에 블로킹된다면 스레드 부족 문제가 발생할 수 있습니다.

---

### 동기 + 논블로킹(Synchronous + Non-Blocking)

동기와 논블로킹의 조합은 처음에는 이해하기 어려울 수 있습니다.

동기라면 결과를 기다려야 할 것 같은데 어떻게 논블로킹이 가능할까요?

이를 이해하려면 **완료되지 않은 작업을 기다리지 않고 현재 확인 가능한 결과만 반환하는 방식**을 생각하면 됩니다.

예를 들어 Java의 `ReentrantLock.tryLock()`이 있습니다.

```java
import java.util.concurrent.locks.ReentrantLock;

public class SyncNonBlockingExample {

    private static final ReentrantLock lock =
            new ReentrantLock();

    public static void main(String[] args) {

        boolean acquired = lock.tryLock();

        if (!acquired) {
            System.out.println("현재 작업을 수행할 수 없습니다.");
            return;
        }

        try {
            System.out.println("작업 수행");
        } finally {
            lock.unlock();
        }
    }
}
```

다음 코드를 살펴보겠습니다.

```java
boolean acquired = lock.tryLock();
```

`tryLock()`은 락을 획득할 수 있다면 획득하고 `true`를 반환합니다.

반면 다른 스레드가 락을 소유하고 있다면 기다리지 않고 `false`를 반환합니다.

호출 결과는 동기적으로 즉시 전달됩니다.

하지만 락을 획득할 수 없다고 해서 스레드가 락 해제를 기다리지는 않습니다.

따라서 동기적인 호출이면서 논블로킹인 작업의 예로 볼 수 있습니다.

#### 네트워크 I/O에서는 어떻게 동작할까?

Java NIO에서도 비슷한 구조를 사용할 수 있습니다.

```java
socketChannel.configureBlocking(false);

ByteBuffer buffer = ByteBuffer.allocate(1024);

int bytesRead = socketChannel.read(buffer);

if (bytesRead == 0) {
    System.out.println("현재 읽을 데이터가 없습니다.");
}
```

이 코드는 이미 연결된 `SocketChannel`을 전제로 합니다.

데이터가 준비되지 않았다면 기다리지 않고 반환할 수 있습니다.

다만 실제 애플리케이션에서는 읽기 작업을 반복해야 할 수 있습니다.

이때 아무런 제어 없이 다음과 같은 코드를 작성하면 문제가 발생합니다.

```java
while (socketChannel.read(buffer) == 0) {
    // 계속 확인
}
```

이 방식은 데이터를 읽을 수 있는지 끊임없이 확인합니다.

이러한 반복 확인을 Busy Waiting이라고 합니다.

Busy Waiting은 CPU 자원을 불필요하게 사용할 수 있습니다.

따라서 실제 논블로킹 네트워크 서버에서는 `Selector` 등을 이용해 I/O 준비 상태를 효율적으로 관리합니다.

---

### 비동기 + 블로킹(Asynchronous + Blocking)

비동기와 블로킹도 함께 존재할 수 있습니다.

대표적인 예는 **별도의 스레드에서 블로킹 작업을 실행하는 구조**입니다.

호출자는 비동기적으로 작업을 요청합니다.

하지만 실제 작업을 수행하는 Worker Thread에서는 블로킹 I/O가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

```java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class AsyncBlockingExample {

    public static void main(String[] args) throws Exception {

        ExecutorService executor =
                Executors.newFixedThreadPool(2);

        try {

            Future<String> future = executor.submit(() -> {

                System.out.println("Worker Thread: 작업 시작");

                Thread.sleep(2000);

                return "작업 완료";
            });

            System.out.println("Main Thread: 다른 작업 수행");

            String result = future.get();

            System.out.println("결과: " + result);

        } finally {
            executor.shutdown();
        }
    }
}
```

이 코드를 단계별로 살펴보겠습니다.

**첫 번째: 비동기 작업 요청**

```java
Future<String> future = executor.submit(() -> {
    Thread.sleep(2000);
    return "작업 완료";
});
```

Main Thread는 작업을 Thread Pool에 제출합니다.

작업이 완료되지 않았더라도 `Future`를 전달받고 계속 실행할 수 있습니다.

**두 번째: Worker Thread에서 블로킹**

```java
Thread.sleep(2000);
```

Worker Thread는 2초 동안 대기합니다.

즉, 비동기적으로 실행된 작업 내부에서도 블로킹이 발생합니다.

**세 번째: Main Thread에서도 블로킹 가능**

```java
String result = future.get();
```

작업이 완료되지 않았다면 `get()`을 호출한 Main Thread도 대기합니다.

따라서 이 예제에는 두 가지 관점이 존재합니다.

| 관점 | 동작 |
|---|---|
| Main Thread의 작업 제출 | 비동기 |
| Worker Thread의 `sleep()` | 블로킹 |
| Main Thread의 `future.get()` | 블로킹 결과 대기 |

여기서 중요한 점이 있습니다.

**비동기적으로 시작한 작업이라고 해서 이후의 모든 호출까지 비동기가 되는 것은 아닙니다.**

작업을 제출하는 단계는 비동기적이지만 `get()`을 호출하는 순간 결과를 기다리는 동기적·블로킹 흐름이 만들어집니다.

---

### 비동기 + 논블로킹(Asynchronous + Non-Blocking)

비동기와 논블로킹을 조합하면 호출자는 작업을 시작한 뒤 결과를 기다리지 않고 다른 작업을 수행할 수 있습니다.

작업 결과는 완료 시점에 전달받습니다.

Java에서는 `CompletableFuture`와 비동기 I/O API 등을 활용할 수 있습니다.

예를 들어 `HttpClient.sendAsync()`를 살펴보겠습니다.

```java
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.concurrent.CompletableFuture;

public class AsyncNonBlockingExample {

    private final HttpClient client =
            HttpClient.newHttpClient();

    public CompletableFuture<String> requestAsync() {

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://example.com"))
                .GET()
                .build();

        return client.sendAsync(
                request,
                HttpResponse.BodyHandlers.ofString()
        ).thenApply(HttpResponse::body);
    }
}
```

다음 코드를 살펴보겠습니다.

```java
client.sendAsync(
        request,
        HttpResponse.BodyHandlers.ofString()
)
```

`sendAsync()`는 HTTP 응답이 완료되기를 기다리지 않고 `CompletableFuture`를 반환합니다.

그리고 다음 코드를 통해 결과를 처리합니다.

```java
.thenApply(HttpResponse::body)
```

HTTP 응답이 완료되면 응답 본문을 추출합니다.

호출자는 다음과 같이 작성할 수 있습니다.

```java
CompletableFuture<String> future = requestAsync();
```

이 시점에서 HTTP 응답이 아직 도착하지 않았더라도 호출자는 다른 작업을 진행할 수 있습니다.

```mermaid
sequenceDiagram
    participant M as Main Thread
    participant H as Async HTTP Client
    participant S as External Server

    M->>H: sendAsync()

    H-->>M: CompletableFuture 즉시 반환

    Note over M: 다른 작업 수행

    H->>S: HTTP 요청

    S-->>H: HTTP 응답

    H->>H: Future 완료

    Note over H: 후속 콜백 실행
```

여기서 주의할 점이 있습니다.

**`CompletableFuture`를 사용한다는 사실만으로 내부의 모든 I/O가 논블로킹이라는 의미는 아닙니다.**

`CompletableFuture.supplyAsync()` 내부에서 JDBC 조회나 `Thread.sleep()`처럼 블로킹 작업을 실행하면 Worker Thread는 여전히 대기할 수 있습니다.

반면 `HttpClient.sendAsync()`는 비동기 HTTP API를 제공합니다.

따라서 다음 두 가지를 구분해야 합니다.

```text
CompletableFuture + 블로킹 작업

호출자는 기다리지 않을 수 있지만
Worker Thread는 블로킹될 수 있음
```

```text
CompletableFuture + 비동기 I/O

호출자는 결과를 기다리지 않고
I/O 완료를 비동기적으로 전달받음
```

실무에서는 이 차이를 반드시 이해해야 합니다.

---

### 네 가지 조합 비교 정리

지금까지 살펴본 네 가지 조합을 정리하면 다음과 같습니다.

| 조합 | 호출자 동작 | 대표적인 Java API | 특징 |
|---|---|---|---|
| 동기 + 블로킹 | 작업 완료까지 대기 | `HttpClient.send()` | 직관적이지만 대기 발생 |
| 동기 + 논블로킹 | 현재 가능한 결과를 즉시 확인 | `tryLock()`, NIO `read()` | 호출이 즉시 반환될 수 있음 |
| 비동기 + 블로킹 | 별도 작업을 실행하지만 대기 구간 존재 | `ExecutorService`, `Future.get()` | 비동기 실행과 블로킹 대기가 공존 |
| 비동기 + 논블로킹 | 작업 요청 후 완료를 나중에 처리 | `HttpClient.sendAsync()` | 호출 스레드가 결과를 기다리지 않음 |

이 표는 네 가지 동작의 이해를 돕기 위한 분류입니다.

실제 시스템에서는 작업의 단계마다 성격이 달라질 수 있습니다.

예를 들어 하나의 요청에서 다음 과정이 모두 발생할 수 있습니다.

```text
HTTP 비동기 요청 시작
    |
    v
Worker Thread에서 블로킹 JDBC 조회
    |
    v
CompletableFuture 완료
    |
    v
후속 Callback 실행
    |
    v
최종 결과를 join()으로 대기
```

따라서 전체 시스템을 단순히 하나의 조합으로 분류하기보다 **어떤 스레드에서 어떤 작업이 대기하는지** 분석하는 것이 중요합니다.

---

### 동시성(Concurrency)과 병렬성(Parallelism)의 차이

비동기 프로그래밍을 이해할 때 함께 알아야 하는 개념이 있습니다.

바로 동시성과 병렬성입니다.

두 개념 역시 동일하지 않습니다.

#### 동시성(Concurrency)

동시성은 여러 작업이 겹치는 시간 구간에 진행될 수 있도록 구성하는 것을 의미합니다.

반드시 여러 작업이 물리적으로 같은 순간에 CPU에서 실행되어야 하는 것은 아닙니다.

예를 들어 하나의 CPU 코어에서 여러 작업을 번갈아 실행할 수 있습니다.

```text
시간 ─────────────────────────>

CPU

작업 A ────
          작업 B ────
                    작업 A ────
                              작업 B ────
```

이처럼 여러 작업이 번갈아 진행되더라도 시스템 전체에서는 동시에 진행되는 것처럼 보일 수 있습니다.

#### 병렬성(Parallelism)

병렬성은 여러 작업을 실제로 동시에 실행하는 것입니다.

예를 들어 CPU 코어가 여러 개라면 다음과 같은 실행이 가능합니다.

```text
시간 ─────────────────────────>

CPU Core 1

작업 A ──────────────────>

CPU Core 2

작업 B ──────────────────>
```

두 작업이 실제로 같은 시간에 실행됩니다.

#### 비동기와 병렬성의 관계

비동기 프로그래밍이 반드시 병렬 실행을 의미하지는 않습니다.

예를 들어 하나의 이벤트 루프가 여러 I/O 요청을 비동기적으로 관리할 수 있습니다.

반대로 여러 스레드가 각각 동기적으로 작업을 수행하면서 병렬로 실행될 수도 있습니다.

따라서 다음처럼 구분하는 것이 좋습니다.

| 개념 | 핵심 의미 |
|---|---|
| 동기 | 작업 결과를 현재 호출 흐름에서 처리 |
| 비동기 | 작업 완료와 결과 처리를 분리 |
| 블로킹 | 호출 스레드가 대기 |
| 논블로킹 | 호출 스레드가 불필요하게 대기하지 않음 |
| 동시성 | 여러 작업이 시간적으로 겹쳐 진행 |
| 병렬성 | 여러 작업이 실제로 동시에 실행 |

---

### Java에서 비동기 프로그래밍이 발전한 과정

Java는 초기부터 `Thread`를 이용한 동시성 프로그래밍을 지원했습니다.

하지만 비동기 작업 결과를 관리하고 여러 작업을 조합하는 기능은 시간이 지나면서 발전했습니다.

주요 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Thread / Runnable"]

    B["Callable / Future<br/>Java 5"]

    C["Callback 기반 처리"]

    D["CompletableFuture<br/>Java 8"]

    E["Virtual Threads<br/>Java 21"]

    A --> B

    B --> D

    C --> D

    D -.-> E
```

여기서 Virtual Thread는 `CompletableFuture`를 직접 대체하는 기능이 아닙니다.

비동기 콜백 중심의 코드와는 다른 방식으로 많은 동시 작업을 효율적으로 처리할 수 있도록 지원하는 기술입니다.

먼저 `Runnable`부터 살펴보겠습니다.

---

### Runnable이란?

`Runnable`은 스레드에서 실행할 작업을 표현하는 인터페이스입니다.

다음과 같이 정의되어 있습니다.

```java
@FunctionalInterface
public interface Runnable {

    void run();
}
```

핵심은 반환 타입입니다.

```java
void run();
```

`run()`은 결과를 반환하지 않습니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
public class RunnableExample {

    public static void main(String[] args) {

        Runnable task = () -> {

            System.out.println(
                    "작업 실행: "
                            + Thread.currentThread().getName()
            );
        };

        Thread thread = new Thread(task);

        thread.start();
    }
}
```

이 코드는 별도의 스레드에서 작업을 실행합니다.

하지만 `Runnable`의 `run()` 메서드는 반환값이 없습니다.

따라서 다음과 같이 직접 결과를 받을 수 없습니다.

```java
String result = task.run();
```

`run()`의 반환 타입이 `void`이기 때문입니다.

물론 공유 변수나 다른 동기화 수단을 이용해 결과를 전달할 수는 있습니다.

하지만 작업 결과를 표현하는 전용 인터페이스가 있다면 더 편리할 것입니다.

이러한 목적에서 Java 5부터 `Callable`을 사용할 수 있습니다.

---

### Callable이란?

`Callable`은 작업을 수행하고 결과를 반환할 수 있는 함수형 인터페이스입니다.

다음과 같이 정의되어 있습니다.

```java
@FunctionalInterface
public interface Callable<V> {

    V call() throws Exception;
}
```

`Runnable`과 비교하면 다음과 같습니다.

| 구분 | Runnable | Callable |
|---|---|---|
| 메서드 | `run()` | `call()` |
| 반환 타입 | `void` | `V` |
| 검사 예외 선언 | 메서드 시그니처에 없음 | `throws Exception` |
| 대표적인 사용 | 결과가 필요 없는 작업 | 결과를 반환하는 작업 |
| ExecutorService 활용 | `execute()`, `submit()` | `submit()` |

`Callable`은 `Runnable`을 상속한 인터페이스가 아닙니다.

둘은 서로 다른 함수형 인터페이스입니다.

다만 모두 Executor 기반의 작업 실행에 활용할 수 있습니다.

#### Callable 예제

```java
import java.util.concurrent.Callable;

public class CallableExample {

    public static void main(String[] args) throws Exception {

        Callable<Integer> task = () -> {

            int a = 10;
            int b = 20;

            return a + b;
        };

        Integer result = task.call();

        System.out.println(result);
    }
}
```

실행 결과는 다음과 같습니다.

```text
30
```

다만 위 코드는 `call()`을 직접 실행했기 때문에 비동기 실행이 아닙니다.

단순히 결과를 반환하는 메서드를 호출한 것입니다.

비동기적으로 실행하려면 Executor에 작업을 제출해야 합니다.

---

### ExecutorService를 이용한 비동기 실행

`ExecutorService`는 작업 실행을 관리하는 인터페이스입니다.

개발자가 매번 직접 스레드를 생성하지 않고도 작업을 제출할 수 있습니다.

예를 들어 다음과 같습니다.

```java
ExecutorService executor =
        Executors.newFixedThreadPool(2);
```

이 코드는 고정 크기의 스레드 풀을 생성합니다.

이제 `Callable`을 제출할 수 있습니다.

```java
Future<Integer> future = executor.submit(() -> {

    Thread.sleep(1000);

    return 10 + 20;
});
```

여기서 중요한 메서드는 다음과 같습니다.

```java
submit()
```

`submit()`은 작업을 제출하고 그 결과를 표현하는 `Future`를 반환합니다.

즉, 작업이 완료될 때까지 기다렸다가 결과를 반환하는 구조가 아닙니다.

**작업의 실행과 결과 조회를 분리할 수 있습니다.**

---

### Future란?

`Future<V>`는 비동기 작업의 결과를 표현하는 인터페이스입니다.

작업이 완료되기 전에는 실제 결과가 준비되지 않았을 수 있습니다.

하지만 호출자는 `Future` 객체를 통해 작업 상태를 확인하거나 나중에 결과를 가져올 수 있습니다.

대표적인 메서드는 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| `get()` | 결과 반환, 미완료 시 대기 |
| `get(timeout, unit)` | 지정된 시간까지만 결과 대기 |
| `isDone()` | 작업 완료 여부 확인 |
| `isCancelled()` | 취소 여부 확인 |
| `cancel()` | 작업 취소 시도 |

예를 들어 다음과 같습니다.

```java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

public class FutureExample {

    public static void main(String[] args) throws Exception {

        ExecutorService executor =
                Executors.newFixedThreadPool(2);

        try {

            Future<Integer> future = executor.submit(() -> {

                Thread.sleep(1000);

                return 10 + 20;
            });

            System.out.println("작업을 제출했습니다.");

            System.out.println("다른 작업을 수행합니다.");

            Integer result = future.get(
                    2,
                    TimeUnit.SECONDS
            );

            System.out.println("결과: " + result);

        } finally {
            executor.shutdown();
        }
    }
}
```

실행 결과는 다음과 비슷할 수 있습니다.

```text
작업을 제출했습니다.

다른 작업을 수행합니다.

결과: 30
```

핵심은 다음 코드입니다.

```java
Future<Integer> future = executor.submit(...);
```

이 시점에서는 결과가 아직 준비되지 않았을 수 있습니다.

하지만 `Future` 객체는 반환됩니다.

그리고 나중에 다음 코드를 통해 실제 결과를 조회합니다.

```java
Integer result = future.get();
```

이러한 이유로 `Future`는 미래에 완료될 작업의 결과를 표현하는 객체라고 이해할 수 있습니다.

---

### Future의 내부 동작 원리

`Future`의 동작을 조금 더 깊게 살펴보겠습니다.

`ExecutorService.submit()`을 호출하면 작업을 Executor에 제출합니다.

일반적인 `ThreadPoolExecutor` 구현에서는 작업을 `FutureTask` 형태로 감싸 실행할 수 있습니다.

이때 중요한 구성요소는 다음과 같습니다.

```text
Callable

RunnableFuture

FutureTask

Worker Thread
```

#### RunnableFuture란?

`RunnableFuture`는 `Runnable`과 `Future`를 함께 확장하는 인터페이스입니다.

개념적으로 다음과 같습니다.

```java
public interface RunnableFuture<V>
        extends Runnable, Future<V> {
}
```

즉, 다음 두 가지 역할을 함께 제공합니다.

**Runnable**

작업을 실행할 수 있습니다.

**Future**

작업의 결과를 조회하거나 상태를 확인할 수 있습니다.

이 인터페이스의 대표적인 구현체가 `FutureTask`입니다.

---

### FutureTask란?

`FutureTask`는 비동기 작업을 실행하고 결과를 관리하는 클래스입니다.

다음과 같은 관계를 가집니다.

```mermaid
flowchart TD
    A["Runnable"]

    B["Future"]

    C["RunnableFuture"]

    D["FutureTask"]

    A --> C
    B --> C
    C --> D
```

`FutureTask`는 `Callable`을 감싸 실행할 수 있습니다.

예를 들어 다음과 같습니다.

```java
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;

public class FutureTaskExample {

    public static void main(String[] args) throws Exception {

        Callable<Integer> callable = () -> {

            Thread.sleep(1000);

            return 100;
        };

        FutureTask<Integer> futureTask =
                new FutureTask<>(callable);

        Thread worker = new Thread(futureTask);

        worker.start();

        System.out.println("Main Thread 작업 수행");

        Integer result = futureTask.get();

        System.out.println("결과: " + result);
    }
}
```

전체 실행 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant M as Main Thread
    participant F as FutureTask
    participant W as Worker Thread

    M->>F: Callable을 FutureTask로 감싸기

    M->>W: start()

    W->>F: run()

    F->>F: Callable.call() 실행

    Note over M: 다른 작업 수행 가능

    M->>F: get()

    Note over M: 작업 미완료 시 대기

    F-->>M: 결과 반환
```

실제 `ExecutorService.submit()`에서는 Executor 구현이 이러한 과정을 관리합니다.

따라서 개발자가 일반적으로 `FutureTask`를 직접 생성할 필요는 없습니다.

다만 내부 동작을 이해하면 `Future`가 어떻게 작업과 결과를 연결하는지 파악할 수 있습니다.

---

### Future.get()이 Blocking되는 이유

다음 코드를 생각해 보겠습니다.

```java
Future<Integer> future = executor.submit(() -> {

    Thread.sleep(3000);

    return 100;
});
```

작업에는 약 3초가 필요합니다.

그런데 Main Thread가 작업 제출 직후 다음 메서드를 호출합니다.

```java
Integer result = future.get();
```

아직 작업이 완료되지 않았습니다.

따라서 결과를 반환할 수 없습니다.

이때 Main Thread는 결과가 준비될 때까지 대기할 수 있습니다.

```mermaid
sequenceDiagram
    participant M as Main Thread
    participant W as Worker Thread
    participant F as Future

    M->>W: Callable 제출

    W->>W: 작업 시작

    M->>F: get()

    Note over M: 결과 미완료<br/>Blocking

    W->>F: 결과 저장

    F-->>M: 결과 전달

    Note over M: 후속 로직 실행
```

여기서 중요한 것은 다음과 같습니다.

**Future는 비동기 작업을 표현하지만 `get()`은 블로킹될 수 있습니다.**

Java의 `Future.get()` 공식 API도 결과가 준비되지 않았다면 대기할 수 있다고 정의합니다.

#### 내부적으로 Object.wait()을 사용할까?

`get()`이 블로킹된다고 해서 반드시 `Object.wait()`이 호출되는 것은 아닙니다.

대표적인 `FutureTask` 구현에서는 결과를 기다리는 스레드를 관리하기 위해 `LockSupport`와 같은 저수준 동기화 메커니즘을 사용합니다.

따라서 다음처럼 구분해야 합니다.

```text
Future.get()

결과 미완료 시 대기
```

```text
Object.wait()

Java의 특정 모니터 기반 대기 API
```

두 개념은 동일하지 않습니다.

`Future.get()`의 핵심 계약은 호출자가 결과가 준비될 때까지 대기할 수 있다는 것이며, 내부적으로 어떤 대기 메커니즘을 사용하는지는 구현에 따라 달라질 수 있습니다.

---

### Future의 한계

`Future`는 비동기 작업 결과를 관리하는 데 유용합니다.

하지만 여러 비동기 작업을 복잡하게 조합하기에는 한계가 있습니다.

대표적인 문제는 다음과 같습니다.

#### 1. 결과를 가져올 때 Blocking될 수 있다

```java
String result = future.get();
```

작업이 완료되지 않았다면 현재 스레드가 대기할 수 있습니다.

#### 2. 작업 완료 이후의 행동을 자연스럽게 연결하기 어렵다

예를 들어 다음과 같은 작업을 수행해야 한다고 가정하겠습니다.

```text
회원 정보 조회
    |
    v
회원 포인트 계산
    |
    v
등급 결정
    |
    v
알림 발송
```

단순한 `Future`만으로는 각 작업이 완료된 이후 실행할 후속 동작을 선언적으로 조합하기 어렵습니다.

#### 3. 여러 작업의 결과를 조합하기 어렵다

예를 들어 다음과 같이 두 작업을 비동기적으로 실행했다고 가정하겠습니다.

```java
Future<Member> memberFuture = ...;

Future<Coupon> couponFuture = ...;
```

이 두 결과를 조합하려면 일반적인 `Future`에서는 개발자가 결과를 기다리고 조합하는 코드를 작성해야 합니다.

```java
Member member = memberFuture.get();

Coupon coupon = couponFuture.get();
```

결과 조회 과정에서 블로킹이 발생할 수 있습니다.

#### 4. 예외 처리가 복잡해질 수 있다

`Future.get()`에서는 작업 내부에서 발생한 예외가 `ExecutionException`으로 감싸져 전달될 수 있습니다.

따라서 다음과 같은 예외를 고려해야 합니다.

```text
InterruptedException

ExecutionException

TimeoutException
```

이러한 한계를 해결하는 데 중요한 개념이 Callback입니다.

---

### Callback이란?

Callback은 특정 작업이 완료되거나 특정 이벤트가 발생했을 때 실행할 동작을 미리 전달하는 방식입니다.

예를 들어 다음과 같은 작업을 생각해 보겠습니다.

```text
파일 업로드 시작
    |
    v
파일 업로드 진행
    |
    v
파일 업로드 완료
    |
    v
완료 메시지 출력
```

파일 업로드가 완료된 뒤 실행할 코드를 미리 전달할 수 있다면 호출자는 계속해서 작업 완료 여부를 확인할 필요가 줄어듭니다.

이러한 구조에서 사용하는 것이 Callback입니다.

다만 Callback 자체가 반드시 비동기라는 의미는 아닙니다.

동기적인 메서드 내부에서도 Callback을 호출할 수 있습니다.

비동기 프로그래밍에서는 Callback을 **작업 완료 이후의 동작을 정의하는 수단**으로 활용합니다.

---

### Callback이 필요한 상황

채팅 애플리케이션에서 파일을 전송한다고 가정하겠습니다.

다음 두 가지 요구사항이 있습니다.

1. 파일을 전송하는 동안에도 채팅을 입력할 수 있어야 합니다.
2. 파일 전송 완료 시 채팅창에 완료 메시지를 표시해야 합니다.

만약 채팅을 처리하는 스레드에서 파일 전송까지 모두 수행한다면 파일 전송이 완료될 때까지 채팅 입력을 처리하지 못할 수 있습니다.

```text
Chat Thread
    |
    v
파일 전송
    |
    | 오랜 시간 소요
    |
    v
파일 전송 완료
    |
    v
채팅 입력 처리
```

이 문제를 해결하기 위해 파일 전송을 별도의 스레드에 맡길 수 있습니다.

그런데 파일 전송 완료 여부는 어떻게 알 수 있을까요?

한 가지 방법은 지속적으로 상태를 확인하는 것입니다.

```java
while (!fileTransfer.isCompleted()) {

    // 전송 완료 여부 확인
}
```

하지만 이렇게 반복적으로 상태를 확인하면 CPU 자원을 낭비할 수 있습니다.

이러한 방식을 Polling이라고 합니다.

Polling 자체가 항상 나쁜 것은 아닙니다.

하지만 불필요하게 짧은 간격으로 반복 조회하는 Busy Waiting은 피하는 것이 좋습니다.

Callback을 사용하면 완료 시점에 필요한 동작을 실행하도록 구성할 수 있습니다.

---

### Callback을 이용한 파일 전송 예제

먼저 완료 이벤트를 전달하기 위한 인터페이스를 정의하겠습니다.

```java
public interface TransferCallback {

    void onProgress(int progress);

    void onComplete(String fileName);

    void onError(Throwable error);
}
```

세 가지 메서드를 정의했습니다.

| 메서드 | 역할 |
|---|---|
| `onProgress()` | 진행 상황 전달 |
| `onComplete()` | 작업 완료 시 호출 |
| `onError()` | 오류 발생 시 호출 |

이제 파일 전송 서비스를 구현하겠습니다.

```java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class FileTransferService {

    private final ExecutorService executor =
            Executors.newFixedThreadPool(2);

    public void transfer(
            String fileName,
            TransferCallback callback
    ) {

        executor.execute(() -> {

            try {

                for (int progress = 20;
                     progress <= 100;
                     progress += 20) {

                    Thread.sleep(300);

                    callback.onProgress(progress);
                }

                callback.onComplete(fileName);

            } catch (InterruptedException e) {

                Thread.currentThread().interrupt();

                callback.onError(e);

            } catch (Exception e) {

                callback.onError(e);
            }
        });
    }

    public void shutdown() {
        executor.shutdown();
    }
}
```

이제 Callback을 전달하여 실행할 수 있습니다.

```java
public class CallbackExample {

    public static void main(String[] args) {

        FileTransferService service =
                new FileTransferService();

        service.transfer(
                "document.pdf",
                new TransferCallback() {

                    @Override
                    public void onProgress(int progress) {

                        System.out.println(
                                "전송 진행률: " + progress + "%"
                        );
                    }

                    @Override
                    public void onComplete(String fileName) {

                        System.out.println(
                                fileName + " 전송 완료"
                        );
                    }

                    @Override
                    public void onError(Throwable error) {

                        System.out.println(
                                "전송 실패: " + error.getMessage()
                        );
                    }
                }
        );

        System.out.println("채팅 입력은 계속 가능합니다.");

        service.shutdown();
    }
}
```

여기서는 파일 전송을 별도의 스레드에서 실행합니다.

따라서 Main Thread는 작업을 요청한 뒤 다른 작업을 진행할 수 있습니다.

파일 전송이 완료되면 `onComplete()`가 호출됩니다.

```mermaid
sequenceDiagram
    participant C as Chat Thread
    participant F as File Transfer Thread

    C->>F: transfer(file, callback)

    Note over C: 채팅 작업 계속 수행

    F->>F: 파일 전송

    F-->>C: 완료 Callback 실행

    Note over C: 완료 이벤트 처리
```

위 다이어그램은 개념적인 이벤트 흐름입니다.

실제 예제에서는 Callback 메서드가 파일 전송을 수행하는 Worker Thread에서 실행됩니다.

따라서 Callback이 자동으로 원래의 Chat Thread에서 실행되는 것은 아닙니다.

이 차이는 UI 애플리케이션에서 매우 중요합니다.

Android처럼 UI 스레드에서만 특정 UI 작업을 처리해야 하는 환경에서는 Callback 결과를 메인 스레드로 전달하는 과정이 필요할 수 있습니다.

---

### Callback의 장점과 한계

Callback의 가장 큰 장점은 작업 완료 여부를 지속적으로 확인하지 않아도 된다는 점입니다.

작업이 완료되면 미리 등록한 동작을 실행할 수 있습니다.

하지만 Callback에도 한계가 있습니다.

예를 들어 다음과 같은 작업을 생각해 보겠습니다.

```text
회원 조회
    |
    v
주문 조회
    |
    v
결제 정보 조회
    |
    v
알림 발송
```

각 작업을 Callback으로 연결하면 다음과 같은 중첩 구조가 발생할 수 있습니다.

```java
findMember(member -> {

    findOrders(member.id(), orders -> {

        findPayment(orders, payment -> {

            sendNotification(payment, result -> {

                System.out.println("처리 완료");

            });
        });
    });
});
```

이 코드는 Callback의 중첩 구조를 설명하기 위한 의사 코드입니다.

여기서는 각 작업을 처리하기 위한 Callback이 계속 중첩됩니다.

이러한 구조에서는 다음 문제가 발생할 수 있습니다.

- 코드 가독성 저하
- 예외 처리 복잡성 증가
- 작업 조합의 어려움
- 흐름 제어의 복잡성 증가
- 테스트와 유지보수의 어려움

이러한 문제를 Callback Hell이라고 부르기도 합니다.

Java에서는 이러한 복잡한 비동기 작업을 더 쉽게 구성하기 위해 `CompletableFuture`를 제공합니다.

---

### CompletableFuture란?

`CompletableFuture`는 Java 8부터 제공되는 비동기 작업 처리 클래스입니다.

`Future`의 결과 관리 기능과 `CompletionStage`의 후속 작업 연결 기능을 함께 제공합니다.

클래스의 주요 관계는 다음과 같습니다.

```java
public class CompletableFuture<T>
        implements Future<T>, CompletionStage<T> {
}
```

여기서 중요한 인터페이스는 두 가지입니다.

**Future**

비동기 작업의 상태와 결과를 관리합니다.

**CompletionStage**

작업 완료 이후 실행할 후속 작업을 정의합니다.

이 두 기능을 결합하면 기존 `Future`보다 복잡한 비동기 작업을 쉽게 표현할 수 있습니다.

---

### CompletionStage란?

`CompletionStage`는 비동기 작업의 특정 단계가 완료된 이후 수행할 후속 작업을 정의하는 인터페이스입니다.

예를 들어 다음과 같은 흐름을 정의할 수 있습니다.

```text
회원 정보 조회
    |
    v
회원 이름 추출
    |
    v
이름 가공
    |
    v
결과 출력
```

이러한 구조를 비동기 파이프라인이라고 할 수 있습니다.

`CompletableFuture`에서는 다음과 같이 작성할 수 있습니다.

```java
CompletableFuture.supplyAsync(() -> "홍길동")
        .thenApply(name -> name.toUpperCase())
        .thenApply(name -> "회원: " + name)
        .thenAccept(System.out::println);
```

각 단계의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| `supplyAsync()` | 결과를 반환하는 비동기 작업 시작 |
| `runAsync()` | 반환값이 없는 비동기 작업 시작 |
| `thenApply()` | 이전 결과를 새로운 값으로 변환 |
| `thenAccept()` | 이전 결과를 소비 |
| `thenRun()` | 이전 결과를 사용하지 않는 후속 작업 실행 |
| `thenCompose()` | 비동기 작업을 순차적으로 연결 |
| `thenCombine()` | 두 비동기 작업 결과 조합 |
| `allOf()` | 여러 작업이 모두 완료되었는지 관리 |
| `anyOf()` | 여러 작업 중 하나가 먼저 완료되면 결과 전달 |
| `exceptionally()` | 예외 발생 시 대체 결과 제공 |
| `handle()` | 성공과 실패를 모두 처리 |
| `whenComplete()` | 완료 결과를 관찰하거나 후처리 |

중요한 점은 이러한 메서드들이 후속 작업을 표현하는 `CompletionStage`를 반환한다는 사실입니다.

따라서 여러 작업을 체인으로 연결할 수 있습니다.

---

### CompletableFuture를 이용한 비동기 파이프라인

먼저 간단한 예제를 살펴보겠습니다.

```java
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class CompletableFutureExample {

    public static void main(String[] args) {

        ExecutorService executor =
                Executors.newFixedThreadPool(3);

        try {

            CompletableFuture<String> future =
                    CompletableFuture
                            .supplyAsync(() -> {

                                System.out.println("1. 회원 조회");

                                return "홍길동";

                            }, executor)
                            .thenApply(name -> {

                                System.out.println("2. 회원 이름 가공");

                                return "회원: " + name;

                            })
                            .thenApply(result -> {

                                System.out.println("3. 응답 생성");

                                return result + "님, 환영합니다.";

                            });

            System.out.println("Main Thread 작업 진행");

            String result = future.join();

            System.out.println(result);

        } finally {
            executor.shutdown();
        }
    }
}
```

여기서 가장 중요한 부분은 다음과 같습니다.

```java
CompletableFuture
        .supplyAsync(...)
        .thenApply(...)
        .thenApply(...);
```

각 단계는 이전 단계가 완료되었을 때 실행될 후속 작업을 정의합니다.

따라서 모든 단계마다 직접 `get()`을 호출할 필요가 없습니다.

다만 마지막의 다음 코드는 블로킹될 수 있습니다.

```java
String result = future.join();
```

이 예제는 콘솔 프로그램이 결과를 출력할 때까지 유지되도록 마지막에 `join()`을 호출했습니다.

실제 비동기 API에서는 `CompletableFuture` 자체를 반환하여 호출자가 결과를 비동기적으로 처리하도록 구성할 수 있습니다.

---

### Future와 CompletableFuture의 차이

두 기술의 가장 중요한 차이를 비교해 보겠습니다.

| 구분 | Future | CompletableFuture |
|---|---|---|
| 최초 도입 | Java 5 | Java 8 |
| 결과 조회 | `get()` | `get()`, `join()` |
| 후속 작업 연결 | 기본 인터페이스에서 제한적 | `thenApply()`, `thenAccept()` 등 |
| 비동기 작업 연결 | 직접 구현 필요 | `thenCompose()` |
| 결과 조합 | 직접 처리 필요 | `thenCombine()`, `allOf()` |
| 예외 처리 | `ExecutionException` 등 | `exceptionally()`, `handle()` |
| 직접 완료 처리 | 기본 Future에는 없음 | `complete()` 등 |
| 비동기 파이프라인 | 구성하기 불편 | 선언적으로 구성 가능 |

여기서 반드시 이해해야 할 점이 있습니다.

**CompletableFuture가 `get()`의 블로킹 동작 자체를 제거한 것은 아닙니다.**

`CompletableFuture.get()`과 `join()`도 작업이 완료되지 않았다면 대기할 수 있습니다.

대신 `thenApply()`, `thenCompose()` 등의 메서드를 이용하면 중간 단계마다 결과를 기다리지 않고 후속 작업을 연결할 수 있습니다.

이것이 `CompletableFuture`의 중요한 장점입니다.

---

### thenApply()와 thenApplyAsync()의 차이

`CompletableFuture`를 사용할 때 자주 혼동하는 부분이 있습니다.

바로 `thenApply()`와 `thenApplyAsync()`입니다.

두 메서드는 모두 이전 단계의 결과를 변환합니다.

하지만 후속 작업을 실행하는 스레드 정책이 다릅니다.

#### thenApply()

```java
CompletableFuture.supplyAsync(() -> "Hello")
        .thenApply(value -> value + " Java");
```

`thenApply()`는 별도의 Executor를 반드시 사용하지 않습니다.

앞선 작업을 완료한 스레드에서 후속 작업이 실행될 수 있습니다.

또한 해당 단계가 이미 완료된 상태라면 등록하는 스레드에서 실행될 수도 있습니다.

따라서 항상 동일한 스레드에서 실행된다고 보장해서는 안 됩니다.

#### thenApplyAsync()

```java
CompletableFuture.supplyAsync(() -> "Hello")
        .thenApplyAsync(value -> value + " Java");
```

`thenApplyAsync()`는 비동기 실행 정책에 따라 후속 작업을 실행합니다.

별도의 Executor를 지정하지 않았다면 일반적으로 `ForkJoinPool.commonPool()`을 사용합니다.

명시적으로 Executor를 지정할 수도 있습니다.

```java
ExecutorService executor =
        Executors.newFixedThreadPool(4);

CompletableFuture.supplyAsync(() -> "Hello", executor)
        .thenApplyAsync(value -> value + " Java", executor);
```

두 메서드를 비교하면 다음과 같습니다.

| 구분 | thenApply() | thenApplyAsync() |
|---|---|---|
| 목적 | 결과 변환 | 결과 변환 |
| 실행 정책 | 완료 스레드 또는 등록 스레드 등에서 실행 가능 | 비동기 실행 정책 사용 |
| 별도 Executor | 필수 아님 | 지정 가능 |
| 주의사항 | 무거운 작업이 완료 스레드를 점유할 수 있음 | 스케줄링 비용 및 스레드 풀 관리 필요 |

실무에서 중요한 것은 **Async 접미사가 없다고 무조건 동기·블로킹이고, Async 접미사가 있다고 무조건 논블로킹 I/O라는 의미는 아니라는 점**입니다.

---

### thenCompose() - 비동기 작업을 순차적으로 연결하기

두 비동기 작업이 서로 의존하는 상황을 생각해 보겠습니다.

예를 들어 다음과 같습니다.

```text
회원 조회
    |
    v
회원 ID 확인
    |
    v
해당 회원의 주문 조회
```

주문을 조회하려면 먼저 회원 조회 결과가 필요합니다.

이러한 경우 `thenCompose()`를 사용할 수 있습니다.

```java
CompletableFuture<Member> memberFuture =
        findMemberAsync(memberId);

CompletableFuture<Order> orderFuture =
        memberFuture.thenCompose(
                member -> findLatestOrderAsync(member.id())
        );
```

이 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["findMemberAsync()"]

    B["Member"]

    C["findLatestOrderAsync()"]

    D["Order"]

    A --> B
    B --> C
    C --> D
```

여기서 `thenCompose()`는 이전 단계의 결과를 이용해 또 다른 비동기 작업을 시작하고 연결합니다.

---

### thenApply()와 thenCompose()의 차이

두 메서드는 비슷하지만 중요한 차이가 있습니다.

#### thenApply()

```java
CompletableFuture<CompletableFuture<Order>> result =
        memberFuture.thenApply(
                member -> findLatestOrderAsync(member.id())
        );
```

`findLatestOrderAsync()`가 `CompletableFuture<Order>`를 반환한다고 가정하면 `thenApply()`의 결과는 중첩된 Future가 됩니다.

```text
CompletableFuture<CompletableFuture<Order>>
```

#### thenCompose()

```java
CompletableFuture<Order> result =
        memberFuture.thenCompose(
                member -> findLatestOrderAsync(member.id())
        );
```

`thenCompose()`는 비동기 작업을 연결하고 중첩된 구조를 평탄화합니다.

```text
CompletableFuture<Order>
```

따라서 다음과 같이 구분할 수 있습니다.

| 메서드 | 사용 상황 |
|---|---|
| `thenApply()` | 이전 결과를 일반 값으로 변환 |
| `thenCompose()` | 이전 결과를 이용해 새로운 비동기 작업 실행 |

이를 기억하면 비동기 파이프라인을 구성할 때 도움이 됩니다.

---

### thenCombine() - 독립적인 비동기 작업의 결과 조합

이번에는 서로 독립적인 두 작업을 생각해 보겠습니다.

사용자가 상품 정보를 요청했습니다.

이때 다음 두 정보가 필요합니다.

```text
상품 기본 정보

상품 재고
```

두 작업은 독립적으로 실행할 수 있습니다.

```java
CompletableFuture<Product> productFuture =
        findProductAsync(productId);

CompletableFuture<Inventory> inventoryFuture =
        findInventoryAsync(productId);
```

두 작업의 결과가 모두 준비되면 조합합니다.

```java
CompletableFuture<ProductDetail> result =
        productFuture.thenCombine(
                inventoryFuture,
                (product, inventory) ->
                        new ProductDetail(
                                product,
                                inventory
                        )
        );
```

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["상품 상세 요청"]

    A --> B["상품 정보 조회"]
    A --> C["재고 조회"]

    B --> D["thenCombine()"]
    C --> D

    D --> E["ProductDetail 생성"]
```

이 방식은 서로 독립적인 외부 API 호출을 조합할 때 유용합니다.

다만 실제로 병렬 실행되는지는 각각의 작업이 어떤 Executor나 I/O 메커니즘을 사용하는지에 따라 달라집니다.

---

### allOf() - 여러 비동기 작업 완료 기다리기

여러 작업을 동시에 실행하고 모두 완료된 시점에 후속 작업을 수행하고 싶을 수 있습니다.

예를 들어 다음과 같습니다.

```text
상품 조회

쿠폰 조회

배송비 조회

재고 조회
```

이러한 경우 `allOf()`를 사용할 수 있습니다.

```java
CompletableFuture<Product> productFuture =
        findProductAsync(productId);

CompletableFuture<Coupon> couponFuture =
        findCouponAsync(memberId);

CompletableFuture<Shipping> shippingFuture =
        findShippingAsync(productId);

CompletableFuture<Void> all =
        CompletableFuture.allOf(
                productFuture,
                couponFuture,
                shippingFuture
        );
```

이제 모든 작업이 완료된 이후 실행할 동작을 연결할 수 있습니다.

```java
CompletableFuture<ProductDetail> result =
        all.thenApply(ignored -> {

            Product product = productFuture.join();

            Coupon coupon = couponFuture.join();

            Shipping shipping = shippingFuture.join();

            return new ProductDetail(
                    product,
                    coupon,
                    shipping
            );
        });
```

여기서는 `allOf()`가 정상 완료된 뒤 `thenApply()`가 실행됩니다.

따라서 해당 시점에 정상 완료된 개별 Future에서 결과를 조회하는 `join()`은 일반적으로 대기하지 않습니다.

하지만 어느 작업에서든 예외가 발생했다면 전체 조합도 예외적으로 완료될 수 있습니다.

따라서 예외 처리 전략을 함께 고려해야 합니다.

---

### CompletableFuture의 예외 처리

비동기 작업에서는 예외를 어떻게 처리할지도 중요합니다.

예를 들어 외부 API를 호출하는 작업이 있다고 가정하겠습니다.

```java
CompletableFuture<String> future =
        CompletableFuture.supplyAsync(() -> {

            throw new IllegalStateException("외부 API 오류");
        });
```

이 경우 작업은 정상적으로 완료되지 않고 예외적으로 완료됩니다.

이때 `exceptionally()`를 이용해 대체 결과를 반환할 수 있습니다.

```java
CompletableFuture<String> result =
        future.exceptionally(error -> {

            return "기본 응답";
        });
```

#### exceptionally()

예외가 발생한 경우 대체 결과를 반환합니다.

```java
.exceptionally(error -> "기본값")
```

#### handle()

정상 결과와 예외를 모두 처리합니다.

```java
.handle((value, error) -> {

    if (error != null) {
        return "실패";
    }

    return value;
})
```

#### whenComplete()

작업 완료 후 결과나 예외를 확인할 수 있습니다.

```java
.whenComplete((value, error) -> {

    if (error != null) {
        System.out.println("오류 발생");
    }
})
```

`whenComplete()`는 주로 결과 관찰이나 후처리에 적합합니다.

예외가 발생했다고 해서 자동으로 예외를 복구하는 것은 아닙니다.

세 메서드의 차이를 정리하면 다음과 같습니다.

| 메서드 | 주요 목적 |
|---|---|
| `exceptionally()` | 예외 발생 시 대체 값 반환 |
| `handle()` | 성공과 실패 결과를 변환 |
| `whenComplete()` | 완료 결과 관찰 및 후처리 |

---

### CompletableFuture의 Timeout 처리

외부 API를 호출하는 작업에서 응답이 무한정 지연되는 것은 위험합니다.

따라서 Timeout 설정이 중요합니다.

Java 9부터 `CompletableFuture`에서 다음 메서드를 사용할 수 있습니다.

```java
orTimeout()
```

```java
completeOnTimeout()
```

#### orTimeout()

지정한 시간까지 작업이 완료되지 않으면 Future를 예외적으로 완료합니다.

```java
CompletableFuture<String> future =
        CompletableFuture.supplyAsync(() -> {

            return callExternalApi();
        });

future.orTimeout(
        3,
        TimeUnit.SECONDS
);
```

3초 안에 작업이 완료되지 않으면 `TimeoutException`을 이용해 예외적으로 완료될 수 있습니다.

#### completeOnTimeout()

지정한 시간까지 결과가 준비되지 않으면 기본값으로 완료합니다.

```java
future.completeOnTimeout(
        "기본 응답",
        3,
        TimeUnit.SECONDS
);
```

두 메서드를 비교하면 다음과 같습니다.

| 메서드 | Timeout 발생 시 |
|---|---|
| `orTimeout()` | 예외적으로 완료 |
| `completeOnTimeout()` | 지정한 기본값으로 완료 |

여기서 반드시 이해해야 할 점이 있습니다.

**Future가 Timeout으로 완료되었다고 해서 내부에서 실행 중이던 실제 작업이 반드시 중단되는 것은 아닙니다.**

예를 들어 Worker Thread에서 오래 걸리는 JDBC 작업이 실행되고 있다면 해당 작업이 계속 진행될 수 있습니다.

따라서 실제 시스템에서는 Future Timeout과 함께 HTTP Client Timeout, JDBC Query Timeout 등의 설정도 고려해야 합니다.

---

### CompletableFuture와 Non-Blocking I/O의 관계

이제 처음 살펴본 네 가지 조합으로 돌아가 보겠습니다.

`CompletableFuture`는 비동기 파이프라인을 구현하는 데 유용합니다.

하지만 내부에서 수행하는 작업에 따라 블로킹 여부가 달라집니다.

#### 블로킹 작업을 비동기로 실행하는 경우

```java
CompletableFuture.supplyAsync(() -> {

    return memberRepository.findById(memberId)
            .orElseThrow();
}, executor);
```

이 코드는 `CompletableFuture`를 사용합니다.

하지만 일반적인 JDBC 기반 JPA 조회는 블로킹 I/O입니다.

따라서 작업을 수행하는 Worker Thread는 데이터베이스 응답을 기다리는 동안 블로킹될 수 있습니다.

즉, 다음과 같습니다.

```text
호출자

비동기
```

```text
Worker Thread

블로킹 JDBC 작업
```

#### 비동기 HTTP API를 사용하는 경우

```java
httpClient.sendAsync(
        request,
        HttpResponse.BodyHandlers.ofString()
);
```

이 코드는 비동기 HTTP 요청 API를 사용합니다.

호출자는 응답을 기다리지 않고 Future를 반환받습니다.

따라서 호출 스레드에서 응답 완료까지 대기하지 않아도 됩니다.

이처럼 **비동기 실행과 논블로킹 I/O는 함께 사용할 수 있지만 반드시 동일한 개념은 아닙니다.**

---

### 구조

#### Java 비동기 프로그래밍의 전체 흐름

지금까지 살펴본 기술을 하나의 구조로 정리해 보겠습니다.

```mermaid
flowchart TD
    A["비동기 작업이 필요한 상황"]

    A --> B{"작업 결과가 필요한가?"}

    B -->|"아니요"| C["Runnable"]

    B -->|"예"| D["Callable"]

    C --> E["ExecutorService"]

    D --> E

    E --> F["Future"]

    F --> G{"후속 작업을 조합해야 하는가?"}

    G -->|"아니요"| H["Future 결과 관리"]

    G -->|"예"| I["CompletableFuture"]

    I --> J["CompletionStage"]

    J --> K["thenApply"]
    J --> L["thenCompose"]
    J --> M["thenCombine"]
    J --> N["exceptionally"]
```

이 그림은 개념적인 학습 흐름입니다.

실제 코드에서는 `Runnable`을 반드시 `Callable`로 변환하거나, `Future`를 먼저 사용한 뒤 `CompletableFuture`를 사용해야 하는 것은 아닙니다.

`CompletableFuture.supplyAsync()`를 직접 호출하여 비동기 작업을 시작할 수도 있습니다.

---

### 실무에서의 활용

Java 비동기 프로그래밍을 실제 백엔드 서비스에 적용할 때는 단순히 비동기 메서드를 사용하는 것보다 어떤 작업에서 어떤 스레드가 사용되는지 이해하는 것이 중요합니다.

다음은 실무에서 고려할 수 있는 주요 설계 전략입니다.

#### 1. 독립적인 외부 API 호출을 병렬화하기

하나의 요청에서 여러 외부 API를 호출하는 경우가 있습니다.

예를 들어 다음과 같습니다.

```text
회원 정보 API

쿠폰 API

포인트 API
```

서로 독립적이라면 병렬 실행을 고려할 수 있습니다.

```java
CompletableFuture<Member> memberFuture =
        findMemberAsync(memberId);

CompletableFuture<Coupon> couponFuture =
        findCouponAsync(memberId);

CompletableFuture<Point> pointFuture =
        findPointAsync(memberId);
```

이후 결과를 조합할 수 있습니다.

```java
CompletableFuture<MemberSummary> result =
        CompletableFuture.allOf(
                memberFuture,
                couponFuture,
                pointFuture
        ).thenApply(ignored ->
                new MemberSummary(
                        memberFuture.join(),
                        couponFuture.join(),
                        pointFuture.join()
                )
        );
```

이러한 방식은 서로 독립적인 I/O 작업이 많은 서비스에서 응답 시간 개선에 도움이 될 수 있습니다.

하지만 외부 서비스의 동시 처리 능력과 호출 제한도 고려해야 합니다.

#### 2. 블로킹 작업과 논블로킹 작업을 구분하기

다음 두 코드는 모두 비동기 인터페이스를 제공할 수 있습니다.

```java
CompletableFuture.supplyAsync(
        () -> jdbcRepository.findAll(),
        executor
);
```

```java
httpClient.sendAsync(
        request,
        HttpResponse.BodyHandlers.ofString()
);
```

하지만 내부 동작은 다릅니다.

첫 번째 코드는 일반적인 JDBC 작업을 Worker Thread에서 실행합니다.

두 번째 코드는 HTTP Client의 비동기 API를 사용합니다.

따라서 단순히 `CompletableFuture`를 사용했다는 사실만으로 논블로킹 시스템이라고 판단해서는 안 됩니다.

#### 3. Worker Thread Pool을 분리하기

외부 API 호출과 CPU 연산을 동일한 스레드 풀에서 수행하면 문제가 발생할 수 있습니다.

예를 들어 다음 작업이 있다고 가정하겠습니다.

```text
이미지 처리

외부 API 호출

데이터베이스 조회
```

이미지 처리는 CPU 연산을 많이 사용할 수 있습니다.

반면 외부 API 호출과 일반적인 JDBC 조회는 I/O 대기 시간이 길 수 있습니다.

이러한 작업을 하나의 스레드 풀에서 처리하면 특정 작업의 지연이 다른 작업에도 영향을 줄 수 있습니다.

따라서 작업의 특성에 따라 Executor를 분리하는 것이 좋습니다.

```text
CPU 작업

CPU 전용 Executor
```

```text
외부 API 및 Blocking I/O

I/O 전용 Executor
```

물론 스레드 풀을 많이 나눈다고 무조건 성능이 좋아지는 것은 아닙니다.

각 풀의 크기와 큐 용량, 외부 시스템의 처리 능력을 함께 고려해야 합니다.

#### 4. CompletableFuture의 기본 Thread Pool을 무조건 사용하지 않기

다음 코드는 별도의 Executor를 지정하지 않았습니다.

```java
CompletableFuture.supplyAsync(() -> {

    return callExternalApi();
});
```

이 경우 일반적으로 `ForkJoinPool.commonPool()`을 사용합니다.

문제는 여러 비동기 작업이 동일한 공용 풀을 사용할 수 있다는 점입니다.

특히 오래 걸리는 블로킹 작업을 공용 풀에 많이 제출하면 다른 작업에도 영향을 줄 수 있습니다.

따라서 장시간 수행되는 작업이나 블로킹 I/O에서는 별도의 Executor를 지정하는 방식을 고려하는 것이 좋습니다.

```java
ExecutorService ioExecutor =
        Executors.newFixedThreadPool(16);

CompletableFuture.supplyAsync(
        () -> callExternalApi(),
        ioExecutor
);
```

다만 `newFixedThreadPool()`의 작업 대기 큐는 사실상 제한 없이 증가할 수 있으므로 운영 환경에서는 큐 용량과 거부 정책까지 함께 검토해야 합니다.

#### 5. 모든 작업을 비동기로 변경하지 않기

비동기 프로그래밍이 항상 더 빠른 것은 아닙니다.

예를 들어 다음과 같은 단순한 계산을 생각해 보겠습니다.

```java
int result = 10 + 20;
```

이 작업을 비동기로 실행한다면 스레드 스케줄링과 작업 전달 비용이 추가됩니다.

따라서 매우 짧은 작업에서는 오히려 성능이 나빠질 수도 있습니다.

비동기 처리가 적합한 대표적인 상황은 다음과 같습니다.

```text
독립적인 외부 API 호출

시간이 오래 걸리는 I/O 작업

후속 처리를 분리할 수 있는 작업

여러 결과를 조합하는 작업
```

즉, 비동기는 목적이 아니라 문제를 해결하기 위한 수단입니다.

#### 6. 작업의 의존성을 먼저 분석하기

작업을 병렬화하기 전에 서로 독립적인지 확인해야 합니다.

예를 들어 다음과 같은 흐름을 생각해 보겠습니다.

```text
주문 생성
    |
    v
결제 요청
    |
    v
결제 성공
    |
    v
주문 상태 변경
```

이 작업들은 서로 의존합니다.

결제가 완료되지 않았는데 결제 성공 이후의 상태 변경을 수행하면 문제가 발생할 수 있습니다.

반면 다음 작업들은 결제 완료 이후 독립적으로 실행할 수 있을 수 있습니다.

```text
결제 완료
    |
    ├── 알림 발송
    |
    ├── 통계 수집
    |
    └── 감사 로그 기록
```

따라서 먼저 작업 간 의존성을 분석하고 비동기로 분리할 수 있는 영역을 선택해야 합니다.

#### 7. 비동기 작업의 예외를 반드시 처리하기

비동기 작업에서 발생한 예외는 호출자가 즉시 확인하지 못할 수 있습니다.

예를 들어 다음과 같습니다.

```java
CompletableFuture.runAsync(() -> {

    throw new IllegalStateException("작업 실패");
});
```

이 Future를 아무도 관찰하지 않는다면 실패를 놓칠 수 있습니다.

따라서 다음과 같이 예외를 처리할 수 있습니다.

```java
CompletableFuture.runAsync(() -> {

    executeTask();

}, executor).whenComplete((result, error) -> {

    if (error != null) {

        log.error("비동기 작업 실패", error);
    }
});
```

실무에서는 로그뿐 아니라 모니터링 시스템과 연결하여 실패율을 관리하는 것이 좋습니다.

#### 8. Timeout을 다층적으로 관리하기

비동기 작업은 완료되지 않은 상태로 오래 남을 수 있습니다.

따라서 Timeout이 필요합니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
CompletableFuture<String> future =
        CompletableFuture.supplyAsync(
                () -> callExternalApi(),
                executor
        ).orTimeout(
                3,
                TimeUnit.SECONDS
        );
```

하지만 이 설정만으로 내부 네트워크 요청이나 데이터베이스 쿼리가 반드시 중단되는 것은 아닙니다.

따라서 다음 설정도 함께 고려해야 합니다.

```text
HTTP Connection Timeout

HTTP Read / Response Timeout

JDBC Query Timeout

CompletableFuture Timeout

전체 요청 처리 Timeout
```

특히 여러 외부 서비스를 호출하는 구조에서는 개별 호출의 Timeout과 전체 요청의 Timeout을 구분하는 것이 좋습니다.

#### 9. 취소(Cancellation)의 의미를 이해하기

`Future`에서는 다음과 같이 작업 취소를 요청할 수 있습니다.

```java
future.cancel(true);
```

하지만 취소 요청이 실제 작업의 즉각적인 종료를 보장하는 것은 아닙니다.

작업의 구현과 인터럽트 처리 여부에 따라 종료 동작이 달라질 수 있습니다.

특히 `CompletableFuture.cancel()`에서는 `mayInterruptIfRunning` 값이 일반적인 스레드 인터럽트 제어에 사용되지 않습니다.

따라서 Future가 취소되었다는 사실과 내부 작업이 실제로 중단되었다는 사실을 구분해야 합니다.

#### 10. Spring 트랜잭션의 스레드 경계 이해하기

Spring의 일반적인 선언적 트랜잭션은 현재 스레드의 실행 컨텍스트와 연결됩니다.

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
@Transactional
public void processOrder() {

    CompletableFuture.runAsync(() -> {

        orderRepository.save(new Order());

    });
}
```

이 코드는 트랜잭션 관점에서 주의가 필요합니다.

`runAsync()` 내부의 작업은 다른 스레드에서 실행될 수 있습니다.

따라서 호출 스레드의 트랜잭션이 Worker Thread로 자동 전파된다고 가정해서는 안 됩니다.

이러한 구조에서는 별도의 트랜잭션 경계를 정의하거나 처리 방식을 변경해야 할 수 있습니다.

특히 결제, 정산, 재고 차감처럼 데이터 일관성이 중요한 작업에서는 더욱 신중하게 설계해야 합니다.

#### 11. ThreadLocal과 MDC 전파 문제 고려하기

Spring Boot에서는 요청 추적을 위해 MDC를 사용하기도 합니다.

예를 들어 다음과 같습니다.

```text
traceId

requestId

userId
```

이러한 정보는 일반적으로 현재 스레드와 연결되어 관리될 수 있습니다.

그런데 `CompletableFuture`에서 다른 스레드로 작업을 전달하면 호출 스레드의 `ThreadLocal` 정보가 자동으로 전달되지 않을 수 있습니다.

따라서 다음과 같은 문제가 발생할 수 있습니다.

```text
Main Thread

traceId = ABC123
```

```text
Worker Thread

traceId = null
```

이 문제를 방지하려면 작업 실행 시 필요한 컨텍스트를 명시적으로 전달하거나 적절한 컨텍스트 전파 메커니즘을 사용해야 합니다.

#### 12. Callback 실행 스레드를 확인하기

Callback은 작업 완료 이후 실행되지만 원래 호출한 스레드에서 실행된다고 보장할 수 없습니다.

예를 들어 다음 코드가 있습니다.

```java
future.thenAccept(result -> {

    processResult(result);
});
```

이 코드는 Future 완료 상황에 따라 완료 스레드 등에서 실행될 수 있습니다.

따라서 Callback 안에 시간이 오래 걸리는 작업을 작성하면 해당 스레드가 점유될 수 있습니다.

필요하다면 명시적인 Executor를 사용할 수 있습니다.

```java
future.thenAcceptAsync(
        result -> processResult(result),
        callbackExecutor
);
```

실무에서는 Callback이 실행되는 스레드와 그 안에서 수행하는 작업의 특성을 함께 고려해야 합니다.

#### 13. Virtual Thread와 비교하기

Java 21부터 Virtual Thread를 정식으로 사용할 수 있습니다.

Virtual Thread는 기존 플랫폼 스레드보다 많은 동시 작업을 효율적으로 처리할 수 있도록 설계된 경량 스레드입니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
import java.util.concurrent.Executors;

public class VirtualThreadExample {

    public static void main(String[] args) throws Exception {

        try (var executor =
                     Executors.newVirtualThreadPerTaskExecutor()) {

            var future = executor.submit(() -> {

                Thread.sleep(1000);

                return "작업 완료";
            });

            System.out.println(future.get());
        }
    }
}
```

여기서 중요한 것은 Virtual Thread가 비동기 콜백 API를 요구하지 않는다는 점입니다.

개발자는 기존과 비슷한 동기적인 코드 스타일을 사용할 수 있습니다.

하지만 Virtual Thread가 블로킹 메서드를 모두 논블로킹 메서드로 바꾸는 것은 아닙니다.

Java 런타임은 지원되는 블로킹 작업에서 Virtual Thread를 효율적으로 스케줄링할 수 있습니다.

따라서 다음과 같이 구분할 수 있습니다.

| 기술 | 주요 특징 |
|---|---|
| 플랫폼 스레드 | OS 스레드 기반 실행 |
| CompletableFuture | 비동기 작업의 완료와 결과 조합 |
| 논블로킹 I/O | I/O 준비를 기다리며 호출 스레드를 불필요하게 점유하지 않음 |
| Virtual Thread | 동기적인 코드 스타일로 많은 동시 작업 처리 지원 |

Virtual Thread는 `CompletableFuture`의 모든 사용 사례를 대체하지 않습니다.

여러 비동기 결과를 조합하거나 완료 이벤트를 연결해야 하는 경우에는 `CompletableFuture`가 여전히 유용합니다.

#### 14. Java NIO와 이벤트 루프의 차이 이해하기

Java NIO에서는 `Selector`를 이용해 여러 채널의 I/O 준비 상태를 관리할 수 있습니다.

예를 들어 하나의 스레드가 여러 네트워크 연결을 관리할 수 있습니다.

```mermaid
flowchart TD
    A["Event Loop"]

    A --> B["Selector"]

    B --> C["Socket Channel A"]
    B --> D["Socket Channel B"]
    B --> E["Socket Channel C"]

    C --> F["I/O Ready Event"]
    D --> F
    E --> F

    F --> A
```

이러한 구조에서는 각 연결마다 별도의 스레드가 계속 대기할 필요가 줄어듭니다.

하지만 여기서도 중요한 차이가 있습니다.

`Selector.select()`는 준비된 이벤트를 기다리기 위해 블로킹될 수 있습니다.

반면 `selectNow()`는 즉시 반환하는 논블로킹 선택 연산입니다.

즉, 이벤트 루프 기반 서버에서도 모든 메서드가 논블로킹인 것은 아닙니다.

중요한 것은 **I/O 대기 동안 많은 개별 스레드를 점유하지 않고 여러 연결을 효율적으로 관리하는 구조**입니다.

#### 15. 성능을 평가할 때 Throughput과 Latency를 구분하기

비동기 프로그래밍을 도입하면 성능이 좋아진다고 생각하기 쉽습니다.

하지만 어떤 성능이 개선되는지 구분해야 합니다.

대표적인 지표는 다음과 같습니다.

| 지표 | 의미 |
|---|---|
| Latency | 하나의 요청을 처리하는 데 걸리는 시간 |
| Throughput | 일정 시간 동안 처리한 요청 수 |
| CPU Usage | CPU 자원 사용량 |
| Thread Count | 사용 중인 스레드 수 |
| Queue Size | 처리 대기 중인 작업 수 |
| Error Rate | 요청 실패 비율 |

예를 들어 비동기 호출을 이용해 서로 독립적인 외부 API 요청을 병렬화하면 개별 요청의 Latency를 줄일 수 있습니다.

반면 Virtual Thread를 이용하면 많은 블로킹 I/O 작업을 효율적으로 처리하여 Throughput을 개선할 수 있는 상황이 있습니다.

하지만 어떤 방식이든 외부 데이터베이스나 API가 병목이라면 기대한 성능 개선이 나타나지 않을 수 있습니다.

따라서 실제 성능은 부하 테스트와 모니터링 결과를 기준으로 판단해야 합니다.

---

### Java 비동기 프로그래밍에서 자주 발생하는 오해

#### 1. 비동기는 논블로킹이다

그렇지 않습니다.

비동기 작업 내부에서도 블로킹 I/O가 발생할 수 있습니다.

#### 2. 동기는 반드시 단일 스레드로 실행된다

그렇지 않습니다.

서로 다른 스레드가 각각 동기적인 작업을 실행할 수 있습니다.

#### 3. Future는 블로킹 API다

정확한 표현은 아닙니다.

`Future`는 비동기 작업 결과를 표현하는 인터페이스입니다.

하지만 `get()`은 블로킹될 수 있습니다.

#### 4. CompletableFuture는 Blocking을 완전히 제거한다

그렇지 않습니다.

`get()`과 `join()`은 여전히 블로킹될 수 있습니다.

또한 `supplyAsync()` 내부에서 블로킹 작업을 수행할 수도 있습니다.

#### 5. Callback은 반드시 다른 스레드에서 실행된다

그렇지 않습니다.

Callback의 실행 스레드는 해당 비동기 API와 실행 정책에 따라 달라집니다.

#### 6. thenApply()는 항상 같은 스레드에서 실행된다

그렇지 않습니다.

앞선 작업의 완료 상태와 후속 작업 등록 시점 등에 따라 실행 스레드가 달라질 수 있습니다.

#### 7. thenApplyAsync()는 논블로킹 I/O를 보장한다

그렇지 않습니다.

비동기 실행 정책을 사용한다는 의미이며, 내부 작업이 블로킹 I/O일 수도 있습니다.

#### 8. CompletableFuture를 많이 사용하면 성능이 좋아진다

그렇지 않습니다.

작업의 특성과 스레드 풀 설정, 외부 서비스의 처리 능력에 따라 결과가 달라집니다.

#### 9. Timeout을 설정하면 실제 작업이 자동으로 중단된다

반드시 그렇지는 않습니다.

Future의 완료 상태와 실제 실행 중인 작업의 종료는 별도로 고려해야 합니다.

#### 10. Virtual Thread는 Non-Blocking I/O와 동일하다

그렇지 않습니다.

Virtual Thread는 동기적인 블로킹 코드 스타일을 유지하면서 많은 동시 작업을 효율적으로 처리할 수 있도록 지원합니다.

---

### 정리

Java 비동기 프로그래밍을 이해하기 위해서는 먼저 동기와 비동기, 블로킹과 논블로킹을 정확하게 구분해야 합니다.

동기와 비동기는 작업 완료와 결과를 처리하는 방식을 설명합니다.

반면 블로킹과 논블로킹은 작업을 수행하거나 결과를 기다리는 동안 호출 스레드가 대기하는지에 관한 개념입니다.

따라서 다음 네 가지 조합이 가능합니다.

| 조합 | 핵심 특징 |
|---|---|
| 동기 + 블로킹 | 호출자가 결과를 기다리며 대기 |
| 동기 + 논블로킹 | 호출자가 즉시 결과나 현재 상태를 확인 |
| 비동기 + 블로킹 | 비동기 실행 중에도 일부 스레드에서 대기 발생 |
| 비동기 + 논블로킹 | 호출자는 기다리지 않고 완료 결과를 나중에 처리 |

Java에서는 이러한 작업을 처리하기 위해 다양한 기술이 발전했습니다.

초기의 `Runnable`은 스레드에서 실행할 작업을 정의할 수 있지만 반환값이 없습니다.

Java 5부터 제공된 `Callable`은 작업의 결과를 반환할 수 있습니다.

`Callable`을 `ExecutorService`에 제출하면 `Future`를 통해 비동기 작업의 결과를 관리할 수 있습니다.

하지만 `Future`에는 한계가 있습니다.

결과를 조회하는 `get()`은 작업이 완료되지 않았다면 현재 스레드를 대기시킬 수 있습니다.

또한 여러 비동기 작업의 결과를 연결하거나 조합하는 기능이 제한적입니다.

Callback은 이러한 문제를 해결하는 중요한 개념입니다.

작업이 완료되었을 때 수행할 동작을 미리 정의하면 호출자가 계속해서 작업 완료 여부를 확인할 필요가 줄어듭니다.

다만 Callback을 여러 단계로 중첩하면 코드가 복잡해질 수 있습니다.

Java 8부터 제공된 `CompletableFuture`는 이러한 비동기 작업을 더 편리하게 구성할 수 있도록 지원합니다.

`CompletableFuture`는 `Future`와 `CompletionStage`를 함께 구현합니다.

이를 통해 작업 결과를 관리하면서 후속 작업을 연결할 수 있습니다.

대표적으로 다음과 같은 기능을 제공합니다.

```text
supplyAsync()

비동기 작업 시작
```

```text
thenApply()

결과 변환
```

```text
thenCompose()

의존적인 비동기 작업 연결
```

```text
thenCombine()

독립적인 작업의 결과 조합
```

```text
allOf()

여러 작업 완료 관리
```

```text
exceptionally()

예외 처리
```

이러한 기능을 이용하면 여러 비동기 작업을 하나의 파이프라인으로 구성할 수 있습니다.

하지만 `CompletableFuture`를 사용한다고 해서 모든 작업이 논블로킹으로 변경되는 것은 아닙니다.

예를 들어 JDBC 조회를 `supplyAsync()`에서 실행하면 호출자는 대기하지 않을 수 있지만 Worker Thread에서는 블로킹이 발생할 수 있습니다.

반대로 Java의 비동기 HTTP API나 NIO 기반의 논블로킹 I/O를 활용하면 호출 스레드의 대기를 줄일 수 있습니다.

또한 Java 21의 Virtual Thread는 동기적인 코드 스타일을 유지하면서 많은 동시 작업을 효율적으로 처리할 수 있는 또 다른 선택지를 제공합니다.

따라서 실무에서는 어떤 기술이 무조건 더 좋다고 판단하기보다 작업의 특성을 먼저 분석해야 합니다.

CPU 연산이 많은 작업인지, I/O 대기 시간이 긴 작업인지, 서로 독립적으로 실행할 수 있는 작업인지, 후속 결과를 조합해야 하는 작업인지 구분해야 합니다.

그리고 스레드 풀 크기, Timeout, 예외 처리, 트랜잭션 경계, 컨텍스트 전파, 모니터링 등을 함께 고려해야 합니다.

결국 Java 비동기 프로그래밍의 핵심은 단순히 여러 스레드를 사용하는 것이 아닙니다.

**작업의 실행과 완료 시점을 분리하고, 필요한 시점에 결과를 효율적으로 처리하도록 실행 흐름을 설계하는 것**입니다.

#### 한 줄 요약

**Java 비동기 프로그래밍은 작업의 실행과 결과 처리를 분리하는 방식이며, `Future`로 작업 결과를 관리하고, `Callback`으로 완료 이후의 행동을 정의하며, `CompletableFuture`로 여러 비동기 작업을 연결하고 조합할 수 있습니다. 이때 동기·비동기와 블로킹·논블로킹은 서로 다른 개념이므로 실제 작업과 호출 스레드의 대기 여부를 구분하여 이해해야 합니다.**
