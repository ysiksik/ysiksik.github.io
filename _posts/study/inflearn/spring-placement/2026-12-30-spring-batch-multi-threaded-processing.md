---
layout: post
bigtitle: '스프링 배치'
subtitle: 13. 스프링 배치 멀티 스레드 프로세싱
date: '2026-12-30 00:00:00 +0900'
categories:
- spring-placement
comments: true

---

# 13. 스프링 배치 멀티 스레드 프로세싱

# 13. 스프링 배치 멀티 스레드 프로세싱 

* toc
{:toc}

---

## 기본 개념


### Spring Batch 멀티스레드 프로세싱의 개념과 내부 아키텍처 및 병렬 처리 전략

Spring Batch는 대량의 데이터를 안정적으로 처리하기 위한 배치 프레임워크입니다.

일반적인 Spring Batch 애플리케이션은 ItemReader, ItemProcessor, ItemWriter를 이용하여 데이터를 읽고, 가공하고, 저장하는 작업을 수행합니다.

기본적인 Chunk 처리 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Job"] --> B["Step"]
    B --> C["ItemReader"]
    C --> D["ItemProcessor"]
    D --> E["ItemWriter"]
    E --> F["Chunk Commit"]
    F --> G{"남은 데이터 존재?"}
    G -->|"Yes"| C
    G -->|"No"| H["Step 종료"]
```

기본적으로 별도의 병렬 처리 설정이 없다면 하나의 Step은 데이터를 순차적으로 처리합니다.

예를 들어 100만 건의 고객 데이터를 처리한다고 가정하겠습니다.

각 고객의 데이터를 가공하는 데 평균 10ms가 소요된다면, 데이터 가공에 필요한 시간만 단순 계산해도 다음과 같습니다.

```text
전체 데이터 = 1,000,000건

Item당 처리 시간 = 10ms

총 처리 시간
= 1,000,000 × 10ms
= 10,000초
≈ 2시간 46분 40초
```

여기에는 데이터베이스 조회, 저장, 트랜잭션 처리 등의 시간은 포함하지 않았습니다.

만약 각 고객의 데이터 가공 작업이 서로 독립적이라면 여러 스레드를 사용하여 동시에 처리하는 방식을 고려할 수 있습니다.

예를 들어 네 개의 스레드가 동일한 작업량을 균등하게 처리한다면 이상적인 상황에서는 순차 처리보다 더 짧은 시간에 작업을 완료할 수 있습니다.

하지만 멀티스레드를 적용한다고 반드시 성능이 향상되는 것은 아닙니다.

스레드 간 작업 조율, 공유 자원 경합, 데이터베이스 커넥션 부족, 동기화 비용, 트랜잭션 관리 등 새로운 문제가 발생할 수 있기 때문입니다.

따라서 Spring Batch에서 멀티스레드를 적용할 때 가장 중요한 것은 **무조건 스레드 개수를 늘리는 것이 아니라 작업의 특성에 적합한 병렬 처리 전략을 선택하는 것**입니다.

Spring Batch는 이를 위해 다양한 병렬 처리 방식을 제공합니다.

대표적으로 다음과 같습니다.

- AsyncItemProcessor / AsyncItemWriter
- Multi-threaded Step
- Parallel Steps
- Partitioning
- Remote Chunking
- Local Chunking
- Remote Step

여기에 멀티스레드 환경에서 ItemReader의 동시 접근 문제를 완화하기 위한 `SynchronizedItemStreamReader`도 제공됩니다.

각 방식은 병렬화하는 대상과 처리 단위가 서로 다릅니다.

이번에는 이러한 방식들의 기본 개념을 살펴보고 Spring Batch 내부에서 실제로 어떤 구조를 통해 멀티스레드 처리가 이루어지는지 알아보겠습니다.

---

### 개념

#### 단일 스레드와 멀티스레드란?

Java 애플리케이션은 JVM 프로세스 안에서 여러 스레드를 생성하여 작업을 실행할 수 있습니다.

스레드는 하나의 프로세스 안에서 실행되는 작업 흐름의 단위입니다.

일반적인 Java 애플리케이션에는 main 메서드를 실행하는 메인 스레드가 존재합니다.

여기에 추가적인 Worker Thread를 생성하면 여러 작업을 동시에 실행할 수 있습니다.

다만 Spring Batch를 실행하는 스레드가 항상 JVM의 main 스레드인 것은 아닙니다.

스케줄러, JobLauncher 또는 외부 실행 환경에 따라 다른 스레드에서 Job이 시작될 수도 있습니다.

중요한 것은 **하나의 작업 흐름이 순차적으로 실행되는지, 여러 작업 흐름이 동시에 실행되는지**입니다.

#### 단일 스레드

단일 스레드 방식에서는 하나의 스레드가 작업을 순차적으로 처리합니다.

```mermaid
flowchart TD
    A["Thread-1"] --> B["작업 A"]
    B --> C["작업 B"]
    C --> D["작업 C"]
    D --> E["작업 완료"]
```

예를 들어 다음과 같은 세 가지 작업이 있다고 가정하겠습니다.

```text
작업 A = 고객 데이터 조회

작업 B = 고객 데이터 가공

작업 C = 고객 데이터 저장
```

단일 스레드에서는 작업 A가 종료된 다음 작업 B를 수행하고, 작업 B가 종료된 다음 작업 C를 수행합니다.

```text
시간 ───────────────────────────────────>

Thread-1

[작업 A][작업 B][작업 C]
```

이러한 구조는 실행 순서를 이해하기 쉽고 동시성 문제를 고려해야 하는 범위가 상대적으로 작다는 장점이 있습니다.

반면 하나의 작업에 오랜 시간이 걸리면 이후 작업이 해당 작업의 완료를 기다려야 합니다.

#### 멀티스레드

멀티스레드 방식에서는 여러 스레드가 서로 다른 작업을 동시에 수행할 수 있습니다.

```mermaid
flowchart TD
    A["작업 요청"] --> B["TaskExecutor"]

    B --> C["Worker-1"]
    B --> D["Worker-2"]
    B --> E["Worker-3"]

    C --> F["작업 A"]
    D --> G["작업 B"]
    E --> H["작업 C"]

    F --> I["결과 취합"]
    G --> I
    H --> I
```

작업 A, B, C가 서로 독립적이라면 다음과 같이 실행할 수 있습니다.

```text
시간 ───────────────────────────────────>

Worker-1  [작업 A]
Worker-2  [작업 B]
Worker-3  [작업 C]
```

각 작업을 동시에 실행하므로 전체 처리 시간을 줄일 가능성이 있습니다.

하지만 작업 사이에 의존성이 존재한다면 반드시 순차적인 실행이 필요할 수도 있습니다.

예를 들어 결제 승인 이후에만 정산 데이터를 생성할 수 있다면 두 작업을 아무런 제약 없이 동시에 실행해서는 안 됩니다.

---

### 동시성과 병렬성의 차이

멀티스레드를 이해할 때 동시성(Concurrency)과 병렬성(Parallelism)을 구분하는 것이 중요합니다.

두 개념은 비슷하지만 동일한 의미는 아닙니다.

#### 동시성

동시성은 여러 작업이 같은 시간 구간에 진행되는 구조입니다.

실제로는 하나의 CPU 코어가 작업을 번갈아 실행할 수도 있습니다.

```text
시간 ─────────────────────────>

CPU Core 1

[A][B][A][C][B][C][A]
```

여러 작업이 조금씩 진행되지만 반드시 같은 순간에 실제로 실행되는 것은 아닙니다.

#### 병렬성

병렬성은 여러 작업이 실제로 같은 시점에 실행되는 구조입니다.

```text
시간 ─────────────────────────>

CPU Core 1  [작업 A]

CPU Core 2  [작업 B]

CPU Core 3  [작업 C]
```

여러 CPU 코어를 이용하면 CPU 작업을 실제로 병렬 실행할 수 있습니다.

| 구분 | 동시성 | 병렬성 |
|---|---|---|
| 의미 | 여러 작업이 같은 시간 구간에 진행 | 여러 작업이 같은 순간에 실행 |
| CPU 코어 | 하나여도 가능 | 실제 병렬 실행에는 여러 실행 자원 필요 |
| 핵심 목적 | 작업 흐름의 효율적 조율 | 실제 처리량 향상 |
| 대표 기술 | 스레드, 비동기 처리 | 멀티코어, 멀티프로세싱 |
| 관계 | 병렬성 없이 동시성 가능 | 병렬 처리는 동시성의 한 형태 |

Spring Batch의 멀티스레드 기능은 동시 실행 구조를 제공하지만, 실제 성능 향상은 CPU 코어 수와 작업 특성에 영향을 받습니다.

---

### 왜 멀티스레드 프로세싱을 사용하는가?

#### 1. 전체 배치 실행 시간을 단축하기 위해

배치 작업에서 가장 쉽게 확인할 수 있는 성능 지표 중 하나는 전체 실행 시간입니다.

예를 들어 매일 새벽 2시에 실행되는 배치가 있다고 가정하겠습니다.

```text
배치 시작: 02:00

배치 종료: 06:00

전체 소요 시간: 4시간
```

그런데 이 배치 결과가 오전 5시 이전에 필요한 상황이라면 성능 개선이 필요합니다.

이 경우 데이터 조회, 데이터 가공, 저장 중 어떤 부분에서 시간이 많이 소요되는지 확인해야 합니다.

특히 독립적인 데이터 처리 작업이 많다면 멀티스레드를 통해 실행 시간을 단축할 수 있습니다.

#### 2. CPU 자원을 효율적으로 활용하기 위해

CPU 연산이 많은 작업에서는 여러 CPU 코어를 활용하는 것이 도움이 될 수 있습니다.

예를 들어 다음과 같은 작업입니다.

- 대량 데이터 암호화
- 이미지 변환
- 복잡한 데이터 검증
- 대규모 데이터 정규화
- 독립적인 계산 작업

다만 CPU 코어 수보다 스레드를 지나치게 많이 생성하면 컨텍스트 스위칭 비용이 증가할 수 있습니다.

따라서 CPU Bound 작업에서는 CPU 코어 수와 실제 연산량을 기준으로 병렬도를 결정하는 것이 좋습니다.

#### 3. I/O 대기 시간을 효율적으로 활용하기 위해

일부 배치 작업에서는 CPU 연산보다 외부 시스템의 응답을 기다리는 시간이 더 길 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
외부 API 호출

실제 CPU 작업 = 10ms

응답 대기 시간 = 490ms
```

전체 요청 시간은 500ms지만 CPU가 실제로 작업하는 시간은 일부입니다.

이런 경우 여러 요청을 동시에 실행하여 대기 시간을 활용할 수 있습니다.

특히 다음과 같은 작업에서 효과적일 수 있습니다.

- 외부 API 대량 호출
- 여러 파일 다운로드
- 독립적인 파일 업로드
- 네트워크 기반 데이터 수집
- 외부 시스템과의 데이터 동기화

물론 대상 시스템의 Rate Limit, 커넥션 제한, 타임아웃 등을 고려해야 합니다.

#### 4. 서로 독립적인 Step을 동시에 실행하기 위해

하나의 Job에서 서로 의존하지 않는 Step들이 존재한다면 병렬로 실행할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Step A = 고객 통계 생성

Step B = 상품 통계 생성

Step C = 주문 통계 생성
```

이 세 작업이 서로 독립적이라면 Parallel Steps를 이용하여 동시에 수행할 수 있습니다.

---

### 멀티스레드 프로세싱의 단점

멀티스레드 방식에는 성능 향상 가능성이 있지만 그만큼 복잡성도 증가합니다.

대표적인 문제는 다음과 같습니다.

| 문제 | 설명 |
|---|---|
| Race Condition | 여러 스레드가 공유 상태를 동시에 변경 |
| 데이터 중복 처리 | 같은 데이터를 여러 스레드가 처리 |
| 데이터 누락 | 읽기 위치나 처리 상태 충돌 |
| Deadlock | 여러 스레드 또는 트랜잭션이 서로 자원을 기다림 |
| Thread Pool Exhaustion | 실행 가능한 스레드 부족 |
| Connection Pool Exhaustion | DB 커넥션 부족 |
| 순서 보장 문제 | 처리 완료 순서가 입력 순서와 달라짐 |
| 트랜잭션 관리 | 스레드별 트랜잭션 경계 차이 |
| 재시작 복잡성 | 실패한 작업과 완료된 작업의 상태 관리 |
| 모니터링 복잡성 | 여러 스레드의 실행 상태와 오류 추적 |

따라서 멀티스레드는 성능 개선 수단인 동시에 새로운 운영 위험을 만드는 요소이기도 합니다.

Spring Batch가 병렬 처리 구조를 제공하더라도 사용자 정의 Reader, Processor, Writer의 스레드 안전성과 비즈니스 데이터의 정합성까지 자동으로 보장하는 것은 아닙니다.

---

### TaskExecutor

Spring Batch의 멀티스레드 프로세싱을 이해하려면 먼저 `TaskExecutor`를 알아야 합니다.

`TaskExecutor`는 Spring Framework에서 제공하는 작업 실행 추상화입니다.

핵심 인터페이스는 다음과 같습니다.

```java
public interface TaskExecutor extends Executor {

    void execute(Runnable task);
}
```

개발자는 Runnable 형태의 작업을 전달합니다.

그러면 TaskExecutor의 구현체가 설정된 실행 전략에 따라 작업을 실행합니다.

```java
taskExecutor.execute(() -> {

    System.out.println(
            Thread.currentThread().getName()
    );

});
```

여기서 중요한 점은 TaskExecutor 자체가 반드시 새로운 스레드를 생성한다는 의미는 아니라는 사실입니다.

어떤 구현체를 사용하는지에 따라 실행 방식이 달라집니다.

#### 대표적인 TaskExecutor 구현체

| 구현체 | 특징 |
|---|---|
| SyncTaskExecutor | 호출한 스레드에서 즉시 실행 |
| SimpleAsyncTaskExecutor | 비동기 작업 실행, 일반적인 스레드 풀 재사용 방식은 아님 |
| ThreadPoolTaskExecutor | 스레드 풀을 이용하여 작업 실행 |
| VirtualThreadTaskExecutor | Java 가상 스레드를 이용하여 작업 실행 |

특히 Spring Batch에서는 `ThreadPoolTaskExecutor`를 자주 사용합니다.

스레드 개수, 대기 큐, 최대 스레드 수 등을 제어할 수 있기 때문입니다.

---

### ThreadPoolTaskExecutor

ThreadPoolTaskExecutor는 스레드 풀을 이용하여 작업을 실행하는 구현체입니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
@Bean
public ThreadPoolTaskExecutor batchTaskExecutor() {

    ThreadPoolTaskExecutor executor =
            new ThreadPoolTaskExecutor();

    executor.setCorePoolSize(3);
    executor.setMaxPoolSize(3);
    executor.setQueueCapacity(20);
    executor.setThreadNamePrefix("batch-worker-");

    executor.setWaitForTasksToCompleteOnShutdown(true);

    return executor;
}
```

각 설정의 의미는 다음과 같습니다.

| 설정 | 값 | 의미 |
|---|---:|---|
| corePoolSize | 3 | 기본적으로 유지할 Worker Thread 규모 |
| maxPoolSize | 3 | 최대 Worker Thread 수 |
| queueCapacity | 20 | 대기 가능한 작업 수 |
| threadNamePrefix | batch-worker- | Worker Thread 이름 |
| waitForTasksToCompleteOnShutdown | true | 종료 시 진행 중인 작업 완료 대기 |

이 설정에서는 최대 세 개의 Worker Thread가 동시에 작업을 수행할 수 있습니다.

다만 Bean이 생성되었다고 모든 스레드가 즉시 생성되는 것은 아닙니다.

실제 스레드 생성 시점은 Executor의 설정과 작업 제출 상황에 따라 달라집니다.

#### 작업 실행 구조

```mermaid
flowchart TD
    A["Spring Batch"] --> B["ThreadPoolTaskExecutor"]

    B --> C["Task Queue"]

    C --> D["Worker-1"]
    C --> E["Worker-2"]
    C --> F["Worker-3"]

    D --> G["Runnable 실행"]
    E --> H["Runnable 실행"]
    F --> I["Runnable 실행"]

    G --> J["작업 완료"]
    H --> J
    I --> J

    J --> K["Worker 재사용"]
```

Thread Pool은 작업이 종료될 때마다 새로운 스레드를 반드시 생성하는 방식이 아닙니다.

기존 스레드를 재사용할 수 있기 때문에 반복적으로 많은 작업을 실행하는 환경에서 유용합니다.

---

### TaskExecutor와 FutureTask의 관계

TaskExecutor는 Runnable을 실행하는 역할을 합니다.

그런데 작업 결과가 필요한 경우에는 Future 또는 FutureTask와 같은 비동기 결과 관리 방식이 사용될 수 있습니다.

#### Runnable

Runnable은 반환값이 없는 작업을 표현합니다.

```java
Runnable task = () -> {

    System.out.println("작업 실행");

};
```

Runnable의 핵심 메서드는 다음과 같습니다.

```java
void run();
```

#### Callable

Callable은 작업 결과를 반환할 수 있습니다.

```java
Callable<String> task = () -> {

    return "작업 완료";

};
```

핵심 메서드는 다음과 같습니다.

```java
V call() throws Exception;
```

#### FutureTask

FutureTask는 Callable 또는 Runnable의 실행 결과를 관리할 수 있는 클래스입니다.

```java
Callable<String> callable = () -> {

    Thread.sleep(1000);

    return "SUCCESS";
};

FutureTask<String> futureTask =
        new FutureTask<>(callable);
```

TaskExecutor에 전달할 수 있습니다.

```java
taskExecutor.execute(futureTask);
```

이후 다음과 같이 결과를 확인할 수 있습니다.

```java
String result = futureTask.get();
```

`get()`은 작업이 완료되지 않았다면 완료될 때까지 대기합니다.

```text
Task 제출
    │
    ▼
Worker Thread 실행
    │
    ▼
Callable.call()
    │
    ▼
작업 결과 생성
    │
    ▼
FutureTask 완료
    │
    ▼
FutureTask.get()
```

다만 **Spring Batch의 모든 멀티스레드 방식이 반드시 FutureTask를 사용하는 것은 아닙니다.**

TaskExecutor는 실행을 위한 추상화이며, 실제 결과 관리 방식은 각 병렬 처리 구현체에 따라 다릅니다.

예를 들어 기존 TaskExecutorRepeatTemplate의 결과 관리 방식과 AsyncItemProcessor의 Future 기반 처리 방식은 서로 구분해야 합니다.

---

### Spring Batch의 기존 멀티스레드 아키텍처

Spring Batch 5.x의 Multi-threaded Step에서는 `TaskExecutorRepeatTemplate`이 중요한 역할을 했습니다.

기존 Chunk 기반 Step의 실행 구조를 먼저 살펴보겠습니다.

#### 단일 스레드 처리

기존 구조에서는 TaskletStep이 RepeatTemplate을 이용하여 ChunkOrientedTasklet을 반복 실행합니다.

```mermaid
flowchart TD
    A["TaskletStep"] --> B["RepeatTemplate"]

    B --> C["RepeatCallback"]

    C --> D["ChunkOrientedTasklet"]

    D --> E["ItemReader"]

    E --> F["ItemProcessor"]

    F --> G["ItemWriter"]

    G --> H["Chunk 처리 완료"]

    H --> B
```

이 구조에서는 하나의 스레드에서 Chunk 처리 과정이 순차적으로 실행됩니다.

반면 멀티스레드 처리를 활성화하면 반복 작업의 실행 방식이 달라집니다.

---

### TaskExecutorRepeatTemplate

`TaskExecutorRepeatTemplate`은 기존 RepeatTemplate을 확장한 구현체입니다.

RepeatTemplate이 반복 실행을 담당한다면 TaskExecutorRepeatTemplate은 TaskExecutor를 이용하여 반복 작업을 다른 스레드에서 실행하도록 구성할 수 있습니다.

Spring Batch 5.x의 기존 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["TaskletStep"] --> B["TaskExecutorRepeatTemplate"]

    B --> C["TaskExecutor"]

    C --> D["Worker-1"]
    C --> E["Worker-2"]
    C --> F["Worker-3"]

    D --> G["ExecutingRunnable"]
    E --> H["ExecutingRunnable"]
    F --> I["ExecutingRunnable"]

    G --> J["RepeatCallback"]
    H --> K["RepeatCallback"]
    I --> L["RepeatCallback"]

    J --> M["ChunkOrientedTasklet"]
    K --> N["ChunkOrientedTasklet"]
    L --> O["ChunkOrientedTasklet"]

    M --> P["Chunk 처리"]
    N --> Q["Chunk 처리"]
    O --> R["Chunk 처리"]
```

여기서 중요한 점은 TaskExecutorRepeatTemplate이 직접 ItemReader나 ItemWriter의 비즈니스 로직을 수행하는 것은 아니라는 사실입니다.

TaskExecutorRepeatTemplate은 반복 실행을 여러 스레드에 분배합니다.

그리고 각 Worker Thread가 실행하는 RepeatCallback 내부에서 ChunkOrientedTasklet이 실행됩니다.

따라서 여러 Worker Thread가 각각 Chunk 처리 작업을 수행할 수 있습니다.

---

### ExecutingRunnable

기존 TaskExecutorRepeatTemplate의 내부에는 반복 작업을 실행하는 Runnable 구현체가 존재합니다.

대표적인 역할을 하는 것이 `ExecutingRunnable`입니다.

이 객체는 RepeatCallback을 실행하고 결과를 관리합니다.

개념적으로 다음과 같은 형태입니다.

```java
// 내부 동작을 이해하기 위한 의사 코드

class ExecutingRunnable implements Runnable {

    private final RepeatCallback callback;

    private RepeatStatus result;

    @Override
    public void run() {

        result = callback.doInIteration(
                repeatContext
        );
    }
}
```

실제 구현은 예외 처리, 결과 전달, 반복 상태 관리 등의 로직을 포함하므로 위 코드보다 복잡합니다.

여기서는 핵심적인 책임을 이해하는 것이 중요합니다.

ExecutingRunnable의 주요 책임은 다음과 같습니다.

1. Worker Thread에서 RepeatCallback 실행
2. 반복 작업의 실행 결과 관리
3. 완료 상태 또는 예외 정보 전달
4. TaskExecutorRepeatTemplate이 결과를 확인할 수 있도록 지원

즉, 기존 RepeatTemplate에서는 반복 작업을 호출 스레드에서 수행했다면, TaskExecutorRepeatTemplate은 Worker Thread에서 해당 작업을 수행할 수 있도록 구조를 확장한 것입니다.

---

### BlockingQueue를 이용한 결과 관리

멀티스레드 환경에서는 작업을 실행하는 스레드와 실행 결과를 취합하는 스레드가 다를 수 있습니다.

따라서 실행 결과를 안전하게 전달하기 위한 구조가 필요합니다.

기존 TaskExecutorRepeatTemplate은 이러한 목적을 위해 BlockingQueue 기반의 결과 관리 구조를 사용합니다.

전체적인 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Main as Step 실행 스레드
    participant Repeat as TaskExecutorRepeatTemplate
    participant Executor as TaskExecutor
    participant Worker as Worker Thread
    participant Queue as BlockingQueue

    Main->>Repeat: iterate()

    Repeat->>Executor: execute(Runnable)

    Executor->>Worker: Runnable 실행

    Worker->>Worker: RepeatCallback 실행

    Worker->>Worker: ChunkOrientedTasklet 실행

    Worker->>Worker: RepeatStatus 생성

    Worker->>Queue: 실행 결과 전달

    Repeat->>Queue: 결과 조회

    Queue-->>Repeat: RepeatStatus 및 실행 결과

    Repeat->>Repeat: 반복 지속 여부 판단
```

Worker Thread가 작업을 완료하면 그 결과를 결과 큐를 통해 전달합니다.

TaskExecutorRepeatTemplate은 완료된 작업의 결과를 확인하여 다음 반복 작업을 진행할지 판단합니다.

#### BlockingQueue를 사용하는 이유

BlockingQueue는 여러 스레드가 데이터를 안전하게 전달하도록 지원하는 자료구조입니다.

대표적인 메서드는 다음과 같습니다.

```java
queue.put(value);
```

```java
queue.take();
```

`put()`은 큐에 데이터를 넣습니다.

큐가 가득 찬 경우 대기할 수 있습니다.

`take()`는 큐에서 데이터를 꺼냅니다.

꺼낼 데이터가 없다면 데이터가 도착할 때까지 대기합니다.

이러한 특성을 이용하면 Worker Thread가 완료한 작업 결과를 다른 스레드에 전달할 수 있습니다.

다만 BlockingQueue가 모든 동시성 문제를 해결하는 것은 아닙니다.

Reader나 Writer가 공유하는 데이터의 정합성은 별도로 관리해야 합니다.

---

### Spring Batch 6.x에서 변경된 멀티스레드 구조

여기서 매우 중요한 변경사항이 있습니다.

지금까지 살펴본 `TaskExecutorRepeatTemplate` 중심의 구조는 기존 Spring Batch Chunk 처리 모델에 해당합니다.

Spring Batch 6.x에서는 새로운 `ChunkOrientedStep`이 도입되면서 병렬 처리 방식이 달라졌습니다.

새로운 `ChunkOrientedStep`에서는 TaskExecutor를 이용하여 **ItemProcessor의 개별 Item을 병렬로 처리**할 수 있습니다.

반면 ItemReader와 ItemWriter는 Step을 실행하는 스레드에서 수행됩니다.

```mermaid
flowchart TD
    A["ChunkOrientedStep"] --> B["ItemReader"]

    B --> C["Chunk 생성"]

    C --> D["TaskExecutor"]

    D --> E["Worker-1: process(item1)"]
    D --> F["Worker-2: process(item2)"]
    D --> G["Worker-3: process(item3)"]

    E --> H["처리 결과 수집"]
    F --> H
    G --> H

    H --> I["ItemWriter"]

    I --> J["Chunk Commit"]
```

이 구조에서 Reader와 Writer는 Step 실행 스레드에서 처리합니다.

Processor만 여러 Worker Thread에서 실행할 수 있습니다.

따라서 기존 Multi-threaded Step과 새로운 ChunkOrientedStep의 동작을 구분해야 합니다.

| 구분 | 기존 Chunk 처리 모델 | 새로운 ChunkOrientedStep |
|---|---|---|
| 병렬화 대상 | Chunk 처리 반복 작업 | 개별 Item의 Processor 작업 |
| 핵심 구성 요소 | TaskExecutorRepeatTemplate | ChunkOrientedStep |
| Reader | 여러 Chunk 처리 스레드에서 호출 가능 | Step 실행 스레드 |
| Processor | 여러 Chunk 처리 스레드에서 호출 | Worker Thread |
| Writer | 여러 Chunk 처리 스레드에서 호출 가능 | Step 실행 스레드 |
| Chunk 단위 동시 실행 | 가능 | 기본적으로 Item 처리 병렬화 |
| Reader의 동기화 | 필수 검토 | 일반적인 구조에서 동시 호출되지 않음 |
| Writer의 동기화 | 필수 검토 | 일반적인 구조에서 동시 호출되지 않음 |

이 변경은 Spring Batch 6.x에서 멀티스레드 기능을 이해할 때 가장 중요한 부분 중 하나입니다.

Spring Batch 6.1의 공식 API에서도 `taskExecutor()`가 Chunk 내부의 ItemProcessor 작업을 병렬 실행하며 Reader와 Writer는 Step 실행 스레드에서 동작한다고 설명합니다.

---

### Spring Batch의 주요 멀티스레드 처리 방식

Spring Batch는 여러 병렬 처리 전략을 제공합니다.

이제 각각의 방식이 무엇을 병렬화하는지 살펴보겠습니다.

#### 주요 처리 방식 비교

| 처리 방식 | 병렬 처리 단위 | 주요 목적 |
|---|---|---|
| AsyncItemProcessor / AsyncItemWriter | 개별 Item의 Processor 작업 | 데이터 가공 비동기 처리 |
| Multi-threaded Step | Step 내부의 Chunk 또는 Item 처리 | Step 처리량 향상 |
| Parallel Steps | 서로 다른 Flow와 Step | 독립적인 작업 병렬 실행 |
| Partitioning | 데이터 파티션별 Worker Step | 대규모 데이터 분할 처리 |
| Remote Chunking | 원격 Worker로 전달한 Chunk | 분산 환경에서 Chunk 처리 |
| Local Chunking | 같은 JVM의 Worker가 처리하는 Chunk | Chunk 단위 병렬 처리 |
| Remote Step | 원격 환경의 Step | 원격 Step 실행 |

각 방식은 모두 멀티스레드 또는 분산 처리와 관련되어 있지만 적용하는 위치가 다릅니다.

이 차이를 이해해야 적절한 아키텍처를 선택할 수 있습니다.

---

### AsyncItemProcessor / AsyncItemWriter

`AsyncItemProcessor`는 ItemProcessor의 작업을 별도 스레드에서 비동기로 실행할 수 있도록 지원합니다.

일반적인 Processor는 다음과 같이 동작합니다.

```text
ItemReader
    │
    ▼
ItemProcessor.process(item1)
    │
    ▼
처리 완료
    │
    ▼
ItemProcessor.process(item2)
    │
    ▼
처리 완료
    │
    ▼
ItemWriter
```

하지만 AsyncItemProcessor를 사용하면 여러 Item을 동시에 처리할 수 있습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["AsyncItemProcessor"]

    B --> C["TaskExecutor"]

    C --> D["Worker-1: process(item1)"]
    C --> E["Worker-2: process(item2)"]
    C --> F["Worker-3: process(item3)"]

    D --> G["Future 결과"]
    E --> H["Future 결과"]
    F --> I["Future 결과"]

    G --> J["AsyncItemWriter"]
    H --> J
    I --> J

    J --> K["Future 결과 확인"]

    K --> L["실제 ItemWriter"]
```

여기서 핵심은 **AsyncItemProcessor가 실제 결과를 즉시 반환하는 것이 아니라 Future를 반환한다는 점**입니다.

예를 들어 일반적인 ItemProcessor는 다음 타입을 가집니다.

```java
ItemProcessor<Customer, CustomerDto>
```

반면 AsyncItemProcessor는 다음과 같은 구조입니다.

```java
ItemProcessor<Customer, Future<CustomerDto>>
```

따라서 다음 단계에서는 Future를 처리할 수 있어야 합니다.

이 역할을 담당하는 것이 AsyncItemWriter입니다.

#### AsyncItemWriter의 역할

AsyncItemWriter는 전달받은 Future의 결과를 확인합니다.

```java
Future<CustomerDto> future = ...;

CustomerDto result = future.get();
```

아직 작업이 완료되지 않았다면 `get()`에서 대기할 수 있습니다.

모든 필요한 결과를 확보하면 실제 ItemWriter에게 데이터를 전달합니다.

따라서 AsyncItemWriter는 단순히 별도 스레드에서 Writer를 실행하는 구현체가 아닙니다.

**비동기 Processor의 결과를 수집하고 실제 Writer에게 위임하는 역할**을 합니다.

#### Spring Batch 6.1의 패키지 변경

기존 AsyncItemProcessor와 AsyncItemWriter는 `spring-batch-integration` 모듈에 포함되어 있었습니다.

```java
import org.springframework.batch.integration.async.AsyncItemProcessor;
import org.springframework.batch.integration.async.AsyncItemWriter;
```

하지만 Spring Batch 6.1에서는 두 클래스가 `spring-batch-core` 모듈로 이동했습니다.

```java
import org.springframework.batch.core.step.item.AsyncItemProcessor;
import org.springframework.batch.core.step.item.AsyncItemWriter;
```

따라서 Spring Batch 6.1에서는 단순히 비동기 Processor와 Writer를 사용하기 위해 별도의 Spring Batch Integration 의존성을 추가할 필요가 없습니다.

기존 패키지는 호환성을 위해 Deprecated된 형태로 유지됩니다.

#### AsyncItemProcessor 사용 시 주의사항

AsyncItemProcessor는 Future 기반으로 결과를 전달하기 때문에 일부 Spring Batch 통계와 Listener 동작에 제한이 있습니다.

예를 들어 실제 Processor에서 null을 반환하여 데이터를 Filtering하더라도 기본 Step의 FilterCount가 기대한 대로 집계되지 않을 수 있습니다.

또한 실제 delegate Processor에서 발생한 예외가 비동기 결과를 회수하는 과정에서 확인되므로 일반적인 ItemProcessListener의 오류 콜백과 차이가 생길 수 있습니다.

따라서 이러한 비동기 처리에서는 처리 성공 건수와 오류 건수를 별도로 관찰하는 것이 좋습니다.

---

### Multi-threaded Step

Multi-threaded Step은 하나의 Step에서 여러 스레드를 사용하여 작업을 수행하는 방식입니다.

다만 앞에서 살펴본 것처럼 Spring Batch 버전에 따라 내부 실행 단위가 달라집니다.

#### 기존 Chunk 기반 멀티스레드 처리

기존 구조에서는 여러 Worker Thread가 각각 Chunk 처리 작업을 수행할 수 있습니다.

```mermaid
flowchart TD
    A["Job"] --> B["Multi-threaded Step"]

    B --> C["TaskExecutorRepeatTemplate"]

    C --> D["Worker-1"]
    C --> E["Worker-2"]
    C --> F["Worker-3"]

    D --> G["Chunk 1"]
    E --> H["Chunk 2"]
    F --> I["Chunk 3"]

    G --> J["Reader → Processor → Writer"]
    H --> K["Reader → Processor → Writer"]
    I --> L["Reader → Processor → Writer"]
```

이 경우 하나의 Reader나 Writer 인스턴스를 여러 스레드가 동시에 호출할 가능성이 있습니다.

따라서 Reader와 Writer의 스레드 안전성을 검토해야 합니다.

특히 상태를 가지는 Reader는 중복 조회나 데이터 누락을 일으킬 수 있습니다.

#### Spring Batch 6.x의 새로운 Chunk 기반 멀티스레드 처리

새로운 ChunkOrientedStep에서는 Processor의 개별 Item을 병렬로 처리할 수 있습니다.

```text
Step 실행 스레드
    │
    ▼
ItemReader
    │
    ▼
Chunk 생성
    │
    ▼
Worker Thread에 ItemProcessor 작업 분배
    │
    ▼
결과 수집
    │
    ▼
ItemWriter
    │
    ▼
Chunk Commit
```

따라서 Reader와 Writer가 여러 스레드에서 호출되는 기존 구조와는 다릅니다.

이 차이는 스레드 안전성뿐 아니라 트랜잭션 관리에도 영향을 미칩니다.

---

### Parallel Steps

Parallel Steps는 하나의 Step 내부가 아니라 **서로 다른 Step을 병렬로 실행하는 방식**입니다.

예를 들어 다음과 같은 Job이 있다고 가정하겠습니다.

```text
Job

Step A = 고객 통계 생성

Step B = 주문 통계 생성

Step C = 상품 통계 생성
```

세 Step이 서로 독립적인 작업이라면 동시에 실행할 수 있습니다.

```mermaid
flowchart TD
    A["Job"] --> B["Split Flow"]

    B --> C["Flow A"]
    B --> D["Flow B"]
    B --> E["Flow C"]

    C --> F["고객 통계 Step"]
    D --> G["주문 통계 Step"]
    E --> H["상품 통계 Step"]

    F --> I["Flow 결과 취합"]
    G --> I
    H --> I

    I --> J["후속 Step"]
```

Parallel Steps에서는 Flow를 병렬로 실행합니다.

각 Flow는 하나 이상의 Step을 포함할 수 있습니다.

따라서 다음과 같은 구성도 가능합니다.

```text
Flow A

Step A1 → Step A2
```

```text
Flow B

Step B1 → Step B2
```

Flow A와 Flow B는 동시에 실행하지만, 각 Flow 내부의 Step은 설정된 순서에 따라 실행할 수 있습니다.

#### SplitState

기존 Spring Batch 아키텍처에서 Parallel Steps는 `SplitState`를 이용한 병렬 Flow 실행 구조와 관련됩니다.

SplitState는 여러 Flow를 TaskExecutor를 통해 실행하고, 실행 결과를 취합합니다.

실행 결과는 FlowExecutionStatus를 통해 표현할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Flow A → COMPLETED

Flow B → COMPLETED

Flow C → COMPLETED
```

모든 Flow가 완료되면 결과를 집계하고 다음 Step으로 진행할 수 있습니다.

반면 일부 Flow가 실패했다면 최종 Flow 상태와 Job의 전이 설정에 따라 이후 실행 경로가 달라질 수 있습니다.

Parallel Steps는 서로 독립적인 업무를 병렬 처리할 때 특히 유용합니다.

---

### Partitioning

Partitioning은 하나의 대규모 데이터 집합을 여러 구간으로 나누고 각 구간을 별도의 Worker Step에서 처리하는 방식입니다.

예를 들어 100만 건의 데이터를 처리한다고 가정하겠습니다.

전체 데이터를 하나의 Step에서 처리하는 대신 네 개의 파티션으로 나눌 수 있습니다.

```text
전체 데이터: 1 ~ 1,000,000
```

```text
Partition 1: 1 ~ 250,000

Partition 2: 250,001 ~ 500,000

Partition 3: 500,001 ~ 750,000

Partition 4: 750,001 ~ 1,000,000
```

각 파티션을 독립적으로 처리합니다.

```mermaid
flowchart TD
    A["Job"] --> B["PartitionStep"]

    B --> C["Partitioner"]

    C --> D["Partition 1"]
    C --> E["Partition 2"]
    C --> F["Partition 3"]
    C --> G["Partition 4"]

    D --> H["Worker Step 1"]
    E --> I["Worker Step 2"]
    F --> J["Worker Step 3"]
    G --> K["Worker Step 4"]

    H --> L["실행 결과 취합"]
    I --> L
    J --> L
    K --> L
```

이 구조에서 중요한 것은 각 Worker Step이 독립적인 StepExecution을 가진다는 점입니다.

#### PartitionStep

PartitionStep은 파티셔닝 실행을 관리합니다.

#### Partitioner

Partitioner는 처리할 데이터의 범위를 나눕니다.

대표적인 인터페이스는 다음과 같습니다.

```java
public interface Partitioner {

    Map<String, ExecutionContext> partition(
            int gridSize
    );
}
```

각 파티션에는 고유한 ExecutionContext를 설정할 수 있습니다.

예를 들어 다음과 같습니다.

```text
partition0

minId = 1
maxId = 250000
```

```text
partition1

minId = 250001
maxId = 500000
```

이렇게 하면 각 Worker Step은 자신에게 할당된 데이터 범위만 처리할 수 있습니다.

#### PartitionHandler

PartitionHandler는 생성된 Worker Step을 실행하는 역할을 담당합니다.

로컬 환경에서는 `TaskExecutorPartitionHandler`를 이용하여 여러 스레드에서 Worker Step을 실행할 수 있습니다.

분산 환경에서는 원격 실행 전략을 구성할 수도 있습니다.

Partitioning의 장점은 단순히 여러 스레드로 작업을 나누는 것에 그치지 않습니다.

**각 파티션이 독립적인 StepExecution을 가지므로 파티션별 실행 상태와 재시작 범위를 관리할 수 있다는 점**도 중요합니다.

---

### Parallel Steps와 Partitioning의 차이

두 방식은 모두 여러 Step을 병렬로 실행할 수 있습니다.

하지만 병렬화의 목적이 다릅니다.

| 구분 | Parallel Steps | Partitioning |
|---|---|---|
| 병렬화 대상 | 서로 다른 Flow와 Step | 동일한 작업을 수행하는 여러 파티션 |
| 주요 목적 | 독립적인 업무 병렬 실행 | 하나의 대규모 데이터 집합 분할 |
| 데이터 분할 | 일반적으로 개발자가 각 Step별로 구성 | Partitioner가 처리 범위 생성 |
| 실행 구성 | Split Flow | PartitionStep |
| Worker | 각각 다른 업무를 수행할 수 있음 | 동일한 처리 로직을 반복 사용 가능 |
| ExecutionContext | 각 Step의 상태 관리 | 파티션별 독립적인 처리 범위 전달 |
| 대표 사례 | 고객 통계와 주문 통계 동시 생성 | 100만 건 고객 데이터 4분할 |

예를 들어 고객 통계와 주문 통계를 동시에 생성한다면 Parallel Steps가 적합할 수 있습니다.

반면 고객 데이터 100만 건을 네 구간으로 나누어 동일한 변환 작업을 수행한다면 Partitioning이 적합할 수 있습니다.

---

### Remote Chunking

Remote Chunking은 Chunk 처리 작업을 원격 Worker에게 분산하는 방식입니다.

일반적인 Chunk 기반 Step에서는 하나의 프로세스가 Reader, Processor, Writer를 모두 수행합니다.

하지만 Remote Chunking에서는 역할을 분리할 수 있습니다.

```mermaid
flowchart TD
    A["Manager"] --> B["ItemReader"]

    B --> C["Chunk 생성"]

    C --> D["Message Broker"]

    D --> E["Remote Worker 1"]
    D --> F["Remote Worker 2"]
    D --> G["Remote Worker 3"]

    E --> H["Processor / Writer"]
    F --> I["Processor / Writer"]
    G --> J["Processor / Writer"]

    H --> K["처리 결과 응답"]
    I --> K
    J --> K

    K --> L["Manager"]
```

이 구조에서는 Manager가 데이터를 읽고 Chunk를 생성합니다.

이후 Chunk를 메시징 시스템을 통해 원격 Worker에게 전달합니다.

각 Worker는 전달받은 Chunk를 처리합니다.

이러한 방식은 하나의 JVM을 넘어 여러 서버에서 작업을 분산할 때 활용할 수 있습니다.

다만 메시지 전달의 신뢰성, 중복 처리, 장애 복구, Worker 상태 관리 등을 별도로 고려해야 합니다.

또한 Remote Chunking은 일반적인 멀티스레드 처리보다 구성이 복잡하며, Spring Integration과 메시징 인프라를 이용하는 방식이 사용됩니다.

---

### Local Chunking

Spring Batch 6.x에서는 Local Chunking도 제공합니다.

Local Chunking은 원격 서버로 Chunk를 전달하는 대신 **같은 JVM 안에서 여러 Worker Thread가 Chunk 단위 작업을 처리하는 방식**입니다.

```mermaid
flowchart TD
    A["ChunkOrientedStep"] --> B["Chunk 생성"]

    B --> C["ChunkTaskExecutorItemWriter"]

    C --> D["TaskExecutor"]

    D --> E["Worker-1: Chunk A"]
    D --> F["Worker-2: Chunk B"]
    D --> G["Worker-3: Chunk C"]

    E --> H["결과 취합"]
    F --> H
    G --> H
```

이 방식에서는 `ChunkTaskExecutorItemWriter`를 사용할 수 있습니다.

이름에서 알 수 있듯이 Chunk를 Worker에게 전달하는 역할을 수행합니다.

Local Chunking은 개별 Item 처리 병렬화와 다릅니다.

| 구분 | 개별 Item 병렬화 | Local Chunking |
|---|---|---|
| 병렬화 단위 | Item | Chunk |
| 주요 실행 주체 | ItemProcessor | ChunkProcessor |
| Reader | Step 실행 스레드 | Manager 측에서 데이터 수집 |
| 작업 결과 | Item 처리 결과 | Chunk 처리 결과 |
| 적합한 작업 | Item 단위 계산 및 변환 | Chunk 단위로 독립적인 처리 |

Spring Batch 공식 문서에서는 Local Chunking을 Spring Batch 6.0부터 제공하는 기능으로 설명합니다.

---

### SynchronizedItemStreamReader

멀티스레드 환경에서 가장 주의해야 할 구성 요소 중 하나가 ItemReader입니다.

일부 ItemReader는 내부적으로 읽기 위치를 관리합니다.

예를 들어 다음과 같은 Reader를 생각해 보겠습니다.

```java
public class NumberItemReader implements ItemReader<Integer> {

    private int index = 0;

    @Override
    public Integer read() {

        return ++index;
    }
}
```

이 Reader는 내부 index를 변경합니다.

그런데 여러 스레드가 동시에 read()를 호출하면 어떻게 될까요?

```text
Worker-1 → index 읽기

Worker-2 → index 읽기

Worker-1 → index 증가

Worker-2 → index 증가
```

상태 변경이 안전하게 조율되지 않으면 중복 값이나 예상하지 못한 결과가 발생할 수 있습니다.

이러한 문제를 완화하기 위한 구현체가 `SynchronizedItemStreamReader`입니다.

#### 내부 역할

SynchronizedItemStreamReader는 다른 ItemStreamReader를 감싸는 Decorator입니다.

핵심적인 동작은 다음과 같습니다.

```java
// 동작 원리를 표현한 의사 코드

public synchronized T read() throws Exception {

    return delegate.read();
}
```

즉, 여러 스레드가 동시에 read()를 호출하더라도 실제 delegate Reader의 read()는 한 번에 하나의 스레드만 실행하도록 합니다.

```mermaid
flowchart TD
    A["Worker-1"] --> D["SynchronizedItemStreamReader"]

    B["Worker-2"] --> D

    C["Worker-3"] --> D

    D --> E["synchronized read()"]

    E --> F["실제 ItemReader"]

    F --> G["Data Source"]
```

이러한 구조는 여러 Chunk 처리 스레드가 하나의 Reader에 접근하는 기존 Multi-threaded Step에서 유용할 수 있습니다.

#### Spring Batch 6.x에서의 주의사항

Spring Batch 6.x의 새로운 ChunkOrientedStep에서 `taskExecutor()`를 이용해 Processor만 병렬로 실행한다면 Reader는 Step 실행 스레드에서 호출됩니다.

따라서 이 구조에서는 Reader를 병렬 호출하는 문제 때문에 SynchronizedItemStreamReader를 반드시 사용해야 하는 것은 아닙니다.

또한 SynchronizedItemStreamReader는 `read()` 호출을 동기화하는 구현체이지 모든 재시작 문제를 해결하는 구현체가 아닙니다.

특히 Item 재처리와 읽기 위치 복원이 복잡하게 얽히는 경우 재시작 안정성을 별도로 검증해야 합니다.

---

### 예제

이번에는 실제로 멀티스레드 처리가 어떻게 실행되는지 확인하겠습니다.

Spring Batch 6.1의 새로운 ChunkOrientedStep을 기준으로 구성합니다.

#### 구현 요구사항

다음과 같은 구조를 구현하겠습니다.

1. ItemReader가 1부터 12까지 총 12건의 데이터를 읽습니다.
2. Chunk Size는 4로 설정합니다.
3. ItemProcessor는 각 데이터를 처리하는 데 200ms가 걸리도록 구현합니다.
4. ThreadPoolTaskExecutor의 Worker Thread는 최대 4개로 설정합니다.
5. ItemProcessor는 별도 Worker Thread에서 실행합니다.
6. ItemWriter는 처리된 데이터를 출력합니다.
7. 스레드 이름을 출력하여 실제 실행 구조를 확인합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["Chunk Size = 4"]

    B --> C["TaskExecutor"]

    C --> D["Worker-1"]
    C --> E["Worker-2"]
    C --> F["Worker-3"]
    C --> G["Worker-4"]

    D --> H["process(item1)"]
    E --> I["process(item2)"]
    F --> J["process(item3)"]
    G --> K["process(item4)"]

    H --> L["결과 수집"]
    I --> L
    J --> L
    K --> L

    L --> M["ItemWriter"]

    M --> N["Chunk Commit"]
```

---

### 1. Gradle 설정

Java 21과 Spring Boot 4.2, Spring Batch 6.1을 기준으로 구성합니다.

`build.gradle`

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.0'
    id 'io.spring.dependency-management' version '1.1.7'
}

group = 'com.example'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-batch-jdbc'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

H2는 Spring Batch 메타데이터를 저장하는 용도로 사용합니다.

이번 예제에서 실제 데이터를 데이터베이스에 저장하지는 않습니다.

ItemWriter에서는 처리 결과를 로그로 출력하겠습니다.

---

### 2. TaskExecutor 생성

멀티스레드 처리를 위한 ThreadPoolTaskExecutor를 생성하겠습니다.

```java
@Bean
public ThreadPoolTaskExecutor batchTaskExecutor() {

    ThreadPoolTaskExecutor executor =
            new ThreadPoolTaskExecutor();

    executor.setCorePoolSize(4);
    executor.setMaxPoolSize(4);
    executor.setQueueCapacity(10);
    executor.setThreadNamePrefix("batch-worker-");

    executor.setWaitForTasksToCompleteOnShutdown(true);

    return executor;
}
```

최대 네 개의 Worker Thread가 작업을 수행할 수 있습니다.

이번에는 Chunk Size가 4이므로 하나의 Chunk에 포함된 최대 네 개의 Item을 동시에 처리할 수 있도록 구성한 것입니다.

스레드 개수와 Chunk Size는 반드시 동일할 필요는 없습니다.

하지만 Chunk Size가 4라면 하나의 Chunk에서 Processor 작업으로 제출되는 Item 수도 최대 4개입니다.

따라서 이 예제에서는 Worker Thread를 8개로 늘리더라도 하나의 Chunk에서 동시에 실행할 Processor 작업은 최대 4개입니다.

이처럼 **Chunk Size와 스레드 풀 크기는 함께 고려해야 합니다.**

---

### 3. ItemReader 구현

1부터 12까지의 데이터를 생성하겠습니다.

```java
@Bean
@StepScope
public ItemReader<Integer> itemReader() {

    List<Integer> items =
            IntStream.rangeClosed(1, 12)
                    .boxed()
                    .toList();

    return new ListItemReader<>(items);
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.List;
import java.util.stream.IntStream;

import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.support.ListItemReader;
```

생성되는 데이터는 다음과 같습니다.

```text
1
2
3
4
5
6
7
8
9
10
11
12
```

이번 예제에서는 ListItemReader를 사용합니다.

ListItemReader는 스레드 안전한 Reader가 아니지만, Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Reader가 Step 실행 스레드에서 순차적으로 호출되므로 이 예제의 Processor 병렬화에 사용할 수 있습니다.

단, ListItemReader 자체는 읽기 위치를 ExecutionContext에 저장하는 Reader가 아니므로 운영 환경의 재시작 요구사항까지 만족하는 것은 아닙니다.

---

### 4. ItemProcessor 구현

이번에는 각 Item을 처리하는 데 200ms가 걸리도록 구현하겠습니다.

```java
@Bean
public ItemProcessor<Integer, String> itemProcessor() {

    return item -> {

        String threadName =
                Thread.currentThread().getName();

        System.out.printf(
                "[PROCESSOR] item=%d, thread=%s%n",
                item,
                threadName
        );

        Thread.sleep(200);

        return "PROCESSED-" + item;
    };
}
```

여기서 중요한 부분은 다음 코드입니다.

```java
Thread.currentThread().getName();
```

현재 ItemProcessor를 실행하고 있는 스레드의 이름을 반환합니다.

멀티스레드 처리가 정상적으로 설정되었다면 다음과 같은 이름을 확인할 수 있습니다.

```text
batch-worker-1

batch-worker-2

batch-worker-3

batch-worker-4
```

그리고 다음 코드는 각 데이터의 처리 시간을 표현합니다.

```java
Thread.sleep(200);
```

실제 운영 환경에서는 외부 API 호출이나 복잡한 데이터 계산 작업이 이러한 지연을 발생시킬 수 있습니다.

---

### 5. ItemWriter 구현

Writer에서는 최종 처리 결과를 출력하겠습니다.

```java
@Bean
public ItemWriter<String> itemWriter() {

    return chunk -> {

        String threadName =
                Thread.currentThread().getName();

        System.out.printf(
                "[WRITER] thread=%s, chunkSize=%d%n",
                threadName,
                chunk.size()
        );

        for (String item : chunk) {

            System.out.println(item);
        }
    };
}
```

이번 예제에서는 Writer의 스레드 이름도 함께 출력합니다.

이렇게 하면 Processor가 Worker Thread에서 실행되고 Writer가 Step 실행 스레드에서 실행되는지 확인할 수 있습니다.

---

### 6. Job과 Step 전체 구성

`MultiThreadBatchConfig.java`

```java
package com.example.batch.config;

import java.util.List;
import java.util.stream.IntStream;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.support.ListItemReader;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class MultiThreadBatchConfig {

    @Bean
    public Job multiThreadJob(
            JobRepository jobRepository,
            Step multiThreadStep
    ) {

        return new JobBuilder(
                "multiThreadJob",
                jobRepository
        )
                .start(multiThreadStep)
                .build();
    }

    @Bean
    public Step multiThreadStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<Integer> itemReader,
            ItemProcessor<Integer, String> itemProcessor,
            ItemWriter<String> itemWriter,
            ThreadPoolTaskExecutor batchTaskExecutor
    ) {

        return new StepBuilder(
                "multiThreadStep",
                jobRepository
        )
                .<Integer, String>chunk(4)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .taskExecutor(batchTaskExecutor)
                .build();
    }

    @Bean
    public ThreadPoolTaskExecutor batchTaskExecutor() {

        ThreadPoolTaskExecutor executor =
                new ThreadPoolTaskExecutor();

        executor.setCorePoolSize(4);
        executor.setMaxPoolSize(4);
        executor.setQueueCapacity(10);

        executor.setThreadNamePrefix(
                "batch-worker-"
        );

        executor.setWaitForTasksToCompleteOnShutdown(true);

        return executor;
    }

    @Bean
    @StepScope
    public ItemReader<Integer> itemReader() {

        List<Integer> items =
                IntStream.rangeClosed(1, 12)
                        .boxed()
                        .toList();

        return new ListItemReader<>(items);
    }

    @Bean
    public ItemProcessor<Integer, String> itemProcessor() {

        return item -> {

            String threadName =
                    Thread.currentThread().getName();

            System.out.printf(
                    "[PROCESSOR] item=%d, thread=%s%n",
                    item,
                    threadName
            );

            Thread.sleep(200);

            return "PROCESSED-" + item;
        };
    }

    @Bean
    public ItemWriter<String> itemWriter() {

        return chunk -> {

            String threadName =
                    Thread.currentThread().getName();

            System.out.printf(
                    "[WRITER] thread=%s, chunkSize=%d%n",
                    threadName,
                    chunk.size()
            );

            for (String item : chunk) {

                System.out.println(item);
            }
        };
    }
}
```

이번 예제의 핵심 설정은 다음과 같습니다.

```java
.taskExecutor(batchTaskExecutor)
```

이 설정을 통해 Spring Batch 6.x의 새로운 ChunkOrientedStep이 ItemProcessor 작업을 TaskExecutor에 제출하도록 구성합니다.

---

### 7. Spring Boot 설정

`application.yml`

```yaml
spring:
  application:
    name: spring-batch-multithreading

  datasource:
    url: jdbc:h2:mem:batchdb
    driver-class-name: org.h2.Driver
    username: sa
    password:

  batch:
    jdbc:
      initialize-schema: always

    job:
      enabled: true

logging:
  level:
    org.springframework.batch: INFO
```

Spring Batch의 메타데이터 저장을 위해 H2를 설정했습니다.

---

### 8. Spring Boot 실행 클래스

```java
package com.example.batch;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BatchApplication {

    public static void main(String[] args) {

        SpringApplication.run(
                BatchApplication.class,
                args
        );
    }
}
```

이제 애플리케이션을 실행하겠습니다.

```bash
./gradlew bootRun
```

이 명령은 Gradle을 통해 Spring Boot 애플리케이션을 실행합니다.

등록된 Spring Batch Job이 시작되면서 Reader, Processor, Writer가 순서대로 실행됩니다.

---

### 9. 실행 결과

실행하면 다음과 유사한 로그를 확인할 수 있습니다.

```text
[PROCESSOR] item=1, thread=batch-worker-1

[PROCESSOR] item=2, thread=batch-worker-2

[PROCESSOR] item=3, thread=batch-worker-3

[PROCESSOR] item=4, thread=batch-worker-4
```

네 개의 Item이 서로 다른 Worker Thread에서 처리되는 것을 확인할 수 있습니다.

각 작업은 200ms의 지연을 가지고 있지만 동시에 실행될 수 있습니다.

따라서 네 건을 순차적으로 처리하는 것보다 전체 처리 시간이 줄어들 가능성이 있습니다.

처리가 완료되면 Writer가 호출됩니다.

```text
[WRITER] thread=main, chunkSize=4

PROCESSED-1
PROCESSED-2
PROCESSED-3
PROCESSED-4
```

여기서 Writer의 스레드 이름은 실제 Job을 시작한 스레드에 따라 달라질 수 있습니다.

중요한 것은 Processor의 Worker Thread와 Writer의 실행 스레드가 구분된다는 점입니다.

다음 Chunk에서도 동일한 작업이 반복됩니다.

```text
[PROCESSOR] item=5, thread=batch-worker-1

[PROCESSOR] item=6, thread=batch-worker-2

[PROCESSOR] item=7, thread=batch-worker-3

[PROCESSOR] item=8, thread=batch-worker-4
```

마지막 Chunk까지 처리하면 총 12건의 데이터가 Writer에 전달됩니다.

```text
ReadCount = 12

WriteCount = 12

Step Status = COMPLETED
```

위 결과는 모든 Item이 정상적으로 처리되었다는 전제에서 기대할 수 있는 결과입니다.

실제 Worker의 실행 순서와 로그 출력 순서는 스레드 스케줄링에 따라 달라질 수 있습니다.

---

### 10. 단일 스레드와 멀티스레드의 실행 시간 비교

이번 예제에서는 각 Item의 처리 시간이 200ms입니다.

전체 Item 수는 12건입니다.

#### 단일 스레드

단일 스레드에서는 데이터를 순차적으로 처리합니다.

```text
12건 × 200ms

= 2,400ms
```

따라서 Processor 작업에만 이론적으로 약 2.4초가 소요됩니다.

#### 멀티스레드

Worker Thread는 네 개입니다.

Chunk Size도 4입니다.

하나의 Chunk에서 네 건을 동시에 처리할 수 있습니다.

따라서 이상적인 상황에서는 다음과 같이 계산할 수 있습니다.

```text
Chunk 1 = 약 200ms

Chunk 2 = 약 200ms

Chunk 3 = 약 200ms

총 Processor 작업 시간 ≈ 600ms
```

물론 실제 실행 시간은 Thread Pool 스케줄링, 작업 제출, 결과 수집, 트랜잭션 처리 등의 비용에 영향을 받습니다.

따라서 반드시 600ms에 종료된다고 보장할 수는 없습니다.

#### 비교

| 항목 | 단일 스레드 | Worker Thread 4개 |
|---|---:|---:|
| 전체 Item | 12 | 12 |
| Item당 처리 시간 | 200ms | 200ms |
| 동시에 처리 가능한 Item | 1 | 최대 4 |
| 이론적인 Processor 시간 | 약 2,400ms | 약 600ms |
| 실제 실행 시간 | 추가 비용 발생 | 추가 비용 발생 |

이러한 계산은 작업이 서로 독립적이고 외부 자원 경합이 거의 없는 이상적인 상황을 가정한 것입니다.

실제 운영에서는 반드시 동일한 입력 데이터로 성능 측정을 수행해야 합니다.

---

### 멀티스레드와 트랜잭션의 관계

Spring Batch에서 멀티스레드를 적용할 때 매우 중요한 부분이 있습니다.

바로 트랜잭션입니다.

Spring의 일반적인 명령형 트랜잭션은 스레드와 연결된 상태로 관리됩니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
Step 실행 스레드
    │
    ▼
Chunk Transaction 시작
    │
    ▼
ItemReader
    │
    ▼
ItemProcessor를 Worker Thread에서 실행
```

ItemProcessor가 별도의 Worker Thread에서 실행된다면 Step 실행 스레드의 트랜잭션 컨텍스트가 자동으로 전파되는 것은 아닙니다.

따라서 Worker Thread에서 실행되는 Processor가 데이터베이스 변경 작업을 수행한다면 별도의 트랜잭션 처리가 필요할 수 있습니다.

```mermaid
flowchart TD
    A["Step 실행 스레드"] --> B["Chunk Transaction"]

    B --> C["ItemReader"]

    C --> D["TaskExecutor"]

    D --> E["Worker Thread"]

    E --> F["ItemProcessor"]

    F --> G["별도 트랜잭션 필요 가능"]

    B --> H["ItemWriter"]

    H --> I["Chunk Commit"]
```

이 점 때문에 새로운 ChunkOrientedStep에서 Processor를 병렬화할 때는 Processor의 책임을 신중하게 설계해야 합니다.

일반적으로 Processor는 데이터 변환이나 검증처럼 외부 부작용이 적은 작업을 수행하도록 구성하는 것이 안전합니다.

반면 Processor가 데이터베이스를 변경하거나 외부 시스템에 요청을 전송한다면 별도의 트랜잭션과 멱등성 전략을 고려해야 합니다.

Spring Batch 공식 문서에서도 Worker Thread에서 실행되는 Processor는 Step에 설정된 Chunk 트랜잭션에 자동으로 참여하지 않는다는 점을 명시하고 있습니다.

---

### 멀티스레드 환경에서 발생할 수 있는 Race Condition

이번에는 간단한 예제를 살펴보겠습니다.

다음과 같은 Processor가 있다고 가정하겠습니다.

```java
public class CountingItemProcessor
        implements ItemProcessor<Integer, Integer> {

    private int count = 0;

    @Override
    public Integer process(Integer item) {

        count++;

        return item;
    }
}
```

이 Processor는 전달받은 Item을 처리할 때마다 count를 증가시킵니다.

단일 스레드에서는 일반적으로 예상한 결과를 얻을 수 있습니다.

하지만 여러 스레드가 동시에 count를 변경하면 문제가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

```text
현재 count = 10
```

```text
Worker-1 → count 읽기 = 10

Worker-2 → count 읽기 = 10

Worker-1 → count + 1

Worker-2 → count + 1
```

두 스레드가 각각 한 번씩 증가시켰지만 최종 결과는 12가 아니라 11이 될 수 있습니다.

이러한 문제가 Race Condition입니다.

#### AtomicInteger를 이용한 개선

```java
public class CountingItemProcessor
        implements ItemProcessor<Integer, Integer> {

    private final AtomicInteger count =
            new AtomicInteger();

    @Override
    public Integer process(Integer item) {

        count.incrementAndGet();

        return item;
    }
}
```

AtomicInteger를 사용하면 증가 연산을 원자적으로 수행할 수 있습니다.

하지만 AtomicInteger가 모든 동시성 문제를 해결하는 것은 아닙니다.

예를 들어 여러 필드를 함께 변경해야 한다면 개별 원자 연산만으로 전체 정합성을 보장하지 못할 수 있습니다.

또한 Retry가 발생하면 같은 Item이 여러 번 처리될 수 있으므로 단순한 process() 호출 횟수와 실제 완료 건수를 구분해야 합니다.

---

### 멀티스레드 환경에서 반드시 확인해야 할 사항

Spring Batch에서 멀티스레드를 적용할 때는 다음 사항을 함께 고려하는 것이 좋습니다.

| 점검 항목 | 확인 내용 |
|---|---|
| Reader 안전성 | 여러 스레드의 동시 read() 호출 가능 여부 |
| Processor 안전성 | 공유 상태 변경 여부 |
| Writer 안전성 | 동시 write() 호출 가능 여부 |
| 데이터베이스 커넥션 | Worker 수에 맞는 커넥션 확보 |
| 트랜잭션 | 스레드별 트랜잭션 경계 |
| 데이터 중복 | 동일 Item 중복 처리 가능성 |
| 처리 순서 | 입력 순서와 완료 순서의 차이 |
| 재시작 | 실패 이후 읽기 위치 및 처리 상태 |
| Thread Pool | 최대 스레드 수와 Queue 용량 |
| 외부 API | 동시 요청 제한 및 Rate Limit |
| 메모리 | 대기 중인 Task와 Chunk의 메모리 사용량 |
| 장애 처리 | 예외 전파와 Retry·Skip 정책 |

특히 Reader와 Writer의 스레드 안전성은 사용하는 멀티스레드 방식에 따라 다르게 판단해야 합니다.

기존 Chunk 기반 멀티스레드 방식에서는 Reader와 Writer가 여러 스레드에서 호출될 수 있습니다.

반면 새로운 ChunkOrientedStep의 Processor 병렬화에서는 Reader와 Writer가 Step 실행 스레드에서 수행됩니다.

따라서 적용하려는 아키텍처를 먼저 확인해야 합니다.

---

### 실무에서의 활용

#### 1. 멀티스레드 적용 전에 병목을 먼저 측정하자

배치가 느리다고 해서 무조건 스레드를 늘려서는 안 됩니다.

먼저 전체 처리 시간을 다음 구간으로 나누어 확인하는 것이 좋습니다.

```text
전체 실행 시간

= Reader 처리 시간

+ Processor 처리 시간

+ Writer 처리 시간

+ 트랜잭션 및 기타 비용
```

예를 들어 전체 시간의 80%가 데이터베이스 조회에 사용된다면 Processor만 병렬화해도 성능 개선 효과는 제한적일 수 있습니다.

반대로 Processor가 전체 시간의 대부분을 차지한다면 병렬 처리의 효과가 클 수 있습니다.

#### 2. CPU Bound 작업과 I/O Bound 작업을 구분하자

CPU 연산이 많은 작업에서는 CPU 코어 수를 기준으로 병렬도를 조정해야 합니다.

반면 외부 API처럼 I/O 대기 시간이 많은 작업에서는 CPU 코어 수보다 많은 동시 요청이 효과적일 수 있습니다.

하지만 I/O Bound 작업에서도 외부 시스템의 Rate Limit과 Connection Pool 크기를 고려해야 합니다.

#### 3. Thread Pool을 무조건 크게 설정하지 말자

스레드가 많아질수록 성능이 계속 향상되는 것은 아닙니다.

특히 데이터베이스 커넥션이 부족하거나 외부 API가 처리할 수 있는 요청 수를 초과하면 오히려 전체 시간이 증가할 수 있습니다.

따라서 Worker Thread 수는 실제 처리 자원의 한계에 맞춰 설정해야 합니다.

#### 4. Task Queue의 용량을 함께 설정하자

ThreadPoolTaskExecutor에서는 스레드 수뿐 아니라 Queue 용량도 중요합니다.

특히 Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Chunk에 포함된 각 Item에 대해 Processor 작업을 제출합니다.

따라서 TaskExecutor의 Queue 용량과 거부 정책을 고려해야 합니다.

작업을 수용할 수 없는 상황에서는 TaskRejectedException과 같은 오류가 발생할 수 있습니다.

#### 5. Reader와 Writer의 스레드 안전성을 확인하자

기존 Multi-threaded Step처럼 여러 Chunk가 동시에 처리되는 구조에서는 Reader와 Writer가 여러 스레드에서 호출될 수 있습니다.

이 경우 내부적으로 읽기 위치나 쓰기 상태를 관리하는 구현체는 동시성 문제가 발생할 수 있습니다.

따라서 SynchronizedItemStreamReader나 파티션별 독립 Reader 구성을 검토해야 합니다.

#### 6. Processor는 가능한 한 무상태로 설계하자

Processor는 여러 스레드에서 동시에 실행될 수 있습니다.

따라서 내부적으로 변경 가능한 필드를 공유하면 동시성 문제가 발생할 수 있습니다.

가능하면 입력 데이터를 전달받아 새로운 결과를 반환하는 형태로 설계하는 것이 좋습니다.

#### 7. 외부 API 호출은 동시 요청 제한을 고려하자

여러 Worker Thread가 동시에 외부 API를 호출하면 상대 시스템의 Rate Limit을 초과할 수 있습니다.

이러한 경우 Retry를 반복하면 외부 시스템에 더 큰 부하를 발생시킬 수 있습니다.

따라서 동시 요청 제한과 BackOff 정책을 함께 설계해야 합니다.

#### 8. 중복 실행에 대비한 멱등성을 확보하자

멀티스레드 배치에서는 Retry, 재시작, 장애 복구 과정에서 동일한 데이터가 다시 처리될 가능성이 있습니다.

따라서 데이터베이스의 Unique Key, 처리 이력, 멱등성 키 등을 활용하여 중복 처리를 방지하는 것이 좋습니다.

#### 9. 데이터 파티션은 서로 겹치지 않도록 설계하자

Partitioning에서는 각 Worker Step이 독립적인 데이터 범위를 처리해야 합니다.

예를 들어 ID 범위를 기준으로 파티션을 구성한다면 각 범위가 서로 겹치지 않도록 설정해야 합니다.

```text
Partition 1: 1 ~ 100

Partition 2: 101 ~ 200

Partition 3: 201 ~ 300
```

범위가 겹치면 동일한 데이터가 여러 Worker에서 처리될 수 있습니다.

반대로 범위가 비어 있으면 데이터가 누락될 수 있습니다.

#### 10. 파티션별 처리량의 불균형을 고려하자

데이터를 네 개의 파티션으로 나누었다고 해서 네 파티션의 처리 시간이 동일한 것은 아닙니다.

예를 들어 특정 구간에 복잡한 데이터가 집중되어 있다면 해당 파티션만 오랫동안 실행될 수 있습니다.

이러한 현상은 데이터 편중(Data Skew)으로 볼 수 있습니다.

따라서 파티션의 크기와 분배 방식을 실제 데이터 분포에 맞춰 설계하는 것이 좋습니다.

#### 11. Parallel Steps에서는 업무 의존성을 명확하게 확인하자

서로 독립적인 Step은 병렬 실행이 가능합니다.

하지만 Step B가 Step A의 결과를 필요로 한다면 병렬로 실행해서는 안 됩니다.

예를 들어 정산 데이터 생성 이후 대사 작업을 수행해야 한다면 두 작업 사이에는 순차적인 실행 관계가 필요합니다.

따라서 병렬화 전에 Step 간 데이터 의존성을 명확하게 확인해야 합니다.

#### 12. 멀티스레드 환경의 로그에는 식별자를 포함하자

여러 스레드가 동시에 실행되면 로그가 서로 섞일 수 있습니다.

따라서 다음 정보를 함께 기록하는 것이 좋습니다.

```text
JobExecutionId

StepExecutionId

ThreadName

PartitionName

ItemId

ExecutionTime
```

이러한 정보가 있으면 특정 Worker에서 발생한 오류를 추적하기 쉬워집니다.

#### 13. 데이터베이스 커넥션 풀을 함께 조정하자

Worker Thread가 네 개라고 해서 데이터베이스 커넥션이 반드시 네 개만 필요한 것은 아닙니다.

별도의 Job 실행, 메타데이터 처리, 외부 요청 등이 함께 커넥션을 사용할 수 있습니다.

따라서 동시 실행되는 Job과 Step의 개수를 고려하여 Connection Pool 크기를 설정해야 합니다.

#### 14. Retry와 Skip의 동작을 병렬 환경에서 다시 검증하자

단일 스레드에서 정상적으로 동작하던 Retry와 Skip이 멀티스레드 환경에서도 동일한 호출 순서로 동작한다고 가정해서는 안 됩니다.

특히 처리 완료 순서와 트랜잭션 경계가 달라질 수 있습니다.

따라서 오류를 의도적으로 발생시키는 테스트를 통해 실제 처리 결과를 확인해야 합니다.

#### 15. 전체 실행 시간뿐 아니라 처리량을 함께 측정하자

멀티스레드 성능을 평가할 때는 전체 실행 시간뿐 아니라 처리량도 중요합니다.

대표적인 지표는 다음과 같습니다.

```text
처리량 = 완료된 Item 수 / 전체 실행 시간
```

예를 들어 다음과 같습니다.

```text
처리 데이터 = 100,000건

소요 시간 = 100초

처리량 = 1,000건/초
```

멀티스레드를 적용한 이후 처리량이 실제로 증가했는지 확인해야 합니다.

#### 16. 병렬화 전략은 가장 작은 변경부터 적용하자

처음부터 복잡한 Partitioning이나 Remote Chunking을 적용할 필요는 없습니다.

먼저 단일 스레드에서 성능을 측정하고 병목을 확인합니다.

이후 Processor 병렬화처럼 상대적으로 변경 범위가 작은 방법부터 검토할 수 있습니다.

그다음 데이터의 분할 처리나 원격 분산이 필요하다면 Partitioning 또는 Remote Chunking을 고려하는 것이 좋습니다.

---

### 어떤 병렬 처리 방식을 선택해야 할까?

지금까지 살펴본 내용을 기준으로 상황에 맞는 전략을 정리해 보겠습니다.

| 요구사항 | 우선 검토할 방식 |
|---|---|
| 현재 처리량으로 충분함 | 단일 스레드 |
| Processor 연산이 오래 걸림 | Processor 병렬화 |
| 기존 Processor를 비동기로 실행하고 싶음 | AsyncItemProcessor / AsyncItemWriter |
| 서로 독립적인 Step이 여러 개 존재 | Parallel Steps |
| 하나의 대규모 데이터 집합을 분할 | Partitioning |
| 여러 Chunk를 동일 JVM에서 병렬 처리 | Local Chunking |
| 여러 서버로 Chunk 처리 분산 | Remote Chunking |
| 원격 서버에서 Step 전체를 실행 | Remote Step |
| 기존 멀티스레드 구조에서 Reader 공유 상태 문제 | SynchronizedItemStreamReader 검토 |

선택할 때는 다음 네 가지 기준이 중요합니다.

첫 번째는 **무엇을 병렬화할 것인가**입니다.

Item인지, Chunk인지, Step인지 먼저 결정해야 합니다.

두 번째는 **데이터를 독립적으로 처리할 수 있는가**입니다.

데이터 사이에 의존성이 존재하면 단순 병렬화가 어려울 수 있습니다.

세 번째는 **트랜잭션을 어떻게 관리할 것인가**입니다.

특히 데이터베이스 변경 작업에서는 트랜잭션 경계가 중요합니다.

네 번째는 **실제 성능이 향상되는가**입니다.

스레드 수를 증가시키는 것이 목적이 아니라 안정적인 처리량 개선이 목적이어야 합니다.

---

### 전체 구조

지금까지 살펴본 Spring Batch 멀티스레드 처리 방식을 하나의 구조로 정리하겠습니다.

```mermaid
flowchart TD
    A["Spring Batch Parallel Processing"] --> B["Item 단위 병렬화"]
    A --> C["Chunk 단위 병렬화"]
    A --> D["Step 단위 병렬화"]
    A --> E["원격 분산 처리"]

    B --> F["AsyncItemProcessor"]
    B --> G["ChunkOrientedStep + TaskExecutor"]

    C --> H["기존 Multi-threaded Step"]
    C --> I["Local Chunking"]

    D --> J["Parallel Steps"]
    D --> K["Partitioning"]

    E --> L["Remote Chunking"]
    E --> M["Remote Step"]
    E --> N["Remote Partitioning"]

    F --> O["Worker Thread"]
    G --> O

    H --> P["Worker별 Chunk 처리"]
    I --> P

    J --> Q["Flow별 병렬 실행"]
    K --> R["Partition별 StepExecution"]

    L --> S["Message Broker"]
    M --> S
    N --> S
```

이 구조에서 알 수 있듯이 Spring Batch의 멀티스레드는 단순히 여러 스레드를 생성하는 기능이 아닙니다.

**작업을 어떤 단위로 나누고, 어떤 실행 주체에게 할당하며, 결과를 어떻게 관리할 것인지 결정하는 아키텍처**입니다.

---

### 정리

Spring Batch는 기본적으로 단일 스레드 방식으로 데이터를 처리합니다.

별도의 병렬 처리 설정이 없다면 ItemReader, ItemProcessor, ItemWriter가 순차적으로 실행됩니다.

하지만 처리할 데이터가 많거나 개별 작업에 오랜 시간이 걸리는 경우에는 멀티스레드를 이용하여 전체 실행 시간을 단축할 수 있습니다.

Spring Batch는 이러한 요구사항을 처리하기 위해 다양한 병렬 처리 방식을 제공합니다.

AsyncItemProcessor와 AsyncItemWriter는 ItemProcessor의 작업을 비동기적으로 실행하고 Future를 이용하여 처리 결과를 관리합니다.

Multi-threaded Step은 하나의 Step에서 여러 스레드를 사용하는 방식입니다.

다만 Spring Batch 5.x와 6.x의 내부 구현에는 중요한 차이가 있습니다.

기존 Spring Batch의 Multi-threaded Step에서는 TaskExecutorRepeatTemplate을 이용하여 Chunk 처리 작업을 여러 스레드에서 실행할 수 있었습니다.

이 과정에서 ExecutingRunnable이 RepeatCallback을 실행하고, BlockingQueue를 통해 실행 결과를 전달하는 구조가 사용되었습니다.

반면 Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Reader와 Writer가 Step 실행 스레드에서 동작하고, Processor의 개별 Item을 Worker Thread에서 병렬로 처리할 수 있습니다.

따라서 사용하는 버전에 따라 스레드 안전성과 트랜잭션 경계를 다르게 이해해야 합니다.

Parallel Steps는 독립적인 Flow와 Step을 병렬로 실행하는 방식입니다.

Partitioning은 하나의 대규모 데이터 집합을 여러 구간으로 나누고 각각의 Worker Step에서 처리하는 방식입니다.

Remote Chunking은 Chunk를 원격 Worker에게 전달하여 처리하는 분산 방식입니다.

Local Chunking은 동일한 JVM에서 여러 Worker Thread가 Chunk를 처리하도록 구성하는 방식입니다.

SynchronizedItemStreamReader는 여러 스레드가 상태를 공유하는 Reader에 접근할 때 read() 호출을 동기화할 수 있도록 지원합니다.

하지만 이러한 구현체가 모든 동시성 문제와 재시작 문제를 자동으로 해결하는 것은 아닙니다.

실무에서는 멀티스레드를 적용하기 전에 먼저 처리 성능을 측정해야 합니다.

그리고 Reader, Processor, Writer 중 어느 구간에서 병목이 발생하는지 확인해야 합니다.

또한 CPU Bound 작업인지 I/O Bound 작업인지 구분하고 적절한 스레드 수와 실행 전략을 결정해야 합니다.

마지막으로 공유 상태, 데이터 정합성, 트랜잭션, 재시작, 멱등성 및 오류 처리 정책까지 함께 고려해야 합니다.

결국 Spring Batch에서 멀티스레드를 안정적으로 활용하기 위해 가장 중요한 것은 **스레드 개수를 늘리는 것이 아니라 병렬화할 작업 단위를 명확하게 구분하고, 데이터 정합성을 유지하면서 실제 처리량을 개선하는 구조를 설계하는 것**입니다.

#### 한 줄 요약

**Spring Batch의 멀티스레드 프로세싱은 TaskExecutor를 기반으로 Item, Chunk, Step 또는 데이터 파티션을 병렬 처리하는 기능으로, AsyncItemProcessor, Multi-threaded Step, Parallel Steps, Partitioning, Local/Remote Chunking 등의 전략을 제공하며 Spring Batch 버전별 실행 구조와 스레드 안전성, 트랜잭션 및 데이터 정합성을 함께 고려해야 한다.**
