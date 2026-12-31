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

## AsyncItemProcessor / AsyncItemWriter


### Spring Batch AsyncItemProcessor와 AsyncItemWriter의 비동기 처리 구조 및 내부 동작 원리

Spring Batch는 대량의 데이터를 읽고, 가공하고, 저장하기 위해 Chunk 기반 처리 모델을 제공합니다.

기본적인 처리 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Job"] --> B["Step"]
    B --> C["ItemReader"]
    C --> D["ItemProcessor"]
    D --> E["ItemWriter"]
    E --> F["Chunk Commit"]
```

일반적인 Chunk Step에서는 ItemReader가 데이터를 읽고, ItemProcessor가 데이터를 가공한 다음, ItemWriter가 결과를 저장합니다.

별도의 비동기 설정이 없다면 ItemProcessor는 전달받은 데이터를 순차적으로 처리합니다.

예를 들어 고객 데이터 100건을 처리하는 상황을 생각해 보겠습니다.

각 고객의 데이터를 가공하는 데 100ms가 소요된다면 단순 계산으로 다음과 같은 시간이 필요합니다.

```text
전체 데이터 = 100건

ItemProcessor 처리 시간 = 100ms

100건 × 100ms = 10,000ms

총 처리 시간 = 약 10초
```

여기에는 데이터베이스 조회, 저장, 트랜잭션 처리 시간은 포함하지 않았습니다.

그런데 각각의 고객 데이터를 가공하는 작업이 서로 독립적이라면 어떻게 될까요?

하나의 스레드가 모든 고객을 순차적으로 처리하는 대신 여러 스레드가 고객 데이터를 동시에 처리하도록 구성할 수 있습니다.

이러한 요구사항을 위해 Spring Batch는 `AsyncItemProcessor`와 `AsyncItemWriter`를 제공합니다.

`AsyncItemProcessor`는 실제 ItemProcessor의 작업을 다른 스레드에서 비동기적으로 실행하도록 위임합니다.

그리고 `AsyncItemWriter`는 비동기 작업의 결과가 완료될 때까지 기다린 다음 실제 ItemWriter에게 데이터를 전달합니다.

핵심은 다음과 같습니다.

**AsyncItemProcessor는 작업을 비동기로 실행하도록 위임하고, AsyncItemWriter는 비동기 결과를 수집하여 실제 저장 작업으로 연결합니다.**

두 구현체를 함께 사용하면 기존 ItemProcessor와 ItemWriter의 비즈니스 로직을 크게 변경하지 않고도 비동기 처리 구조를 구성할 수 있습니다.

---

### 개념

#### AsyncItemProcessor란?

`AsyncItemProcessor`는 Spring Batch에서 제공하는 ItemProcessor 구현체입니다.

일반적인 ItemProcessor와 달리 실제 데이터 가공 작업을 직접 수행하지 않습니다.

대신 내부에 설정된 ItemProcessor에게 처리를 위임합니다.

여기서 중요한 점은 위임한 작업을 별도의 스레드에서 실행할 수 있다는 사실입니다.

일반적인 ItemProcessor는 다음과 같이 동작합니다.

```java
public class CustomerItemProcessor
        implements ItemProcessor<Customer, Customer> {

    @Override
    public Customer process(Customer item) {

        return new Customer(
                item.getId(),
                item.getFirstName().toUpperCase(),
                item.getLastName().toUpperCase(),
                item.getBirthDate()
        );
    }
}
```

이 Processor는 Customer를 전달받아 이름을 대문자로 변환한 다음 새로운 Customer 객체를 반환합니다.

```text
입력

Customer(
    firstName = "john",
    lastName = "smith"
)
```

```text
출력

Customer(
    firstName = "JOHN",
    lastName = "SMITH"
)
```

일반적인 ItemProcessor는 `process()`가 완료되어야 반환값을 받을 수 있습니다.

반면 AsyncItemProcessor는 실제 작업의 완료를 기다리지 않고, 비동기 실행 결과를 나중에 확인할 수 있는 `Future` 객체를 반환합니다.

따라서 반환 타입에 차이가 있습니다.

| 구분 | 일반 ItemProcessor | AsyncItemProcessor |
|---|---|---|
| 입력 | Customer | Customer |
| 출력 | Customer | Future<Customer> |
| 실제 작업 | 직접 수행 | Delegate에게 위임 |
| 실행 스레드 | 호출 스레드 | 설정된 TaskExecutor에 따라 결정 |
| 결과 반환 | 작업 완료 후 반환 | Future 반환 |
| 결과 완료 대기 | process() 호출 중 | 일반적으로 AsyncItemWriter에서 수행 |

이러한 구조 덕분에 여러 Item을 동시에 처리할 수 있습니다.

---

### AsyncItemWriter란?

`AsyncItemWriter`는 AsyncItemProcessor가 반환한 Future 객체를 처리하는 ItemWriter 구현체입니다.

일반적인 ItemWriter는 다음과 같은 데이터를 전달받습니다.

```text
Chunk<Customer>

[
    Customer1,
    Customer2,
    Customer3
]
```

반면 AsyncItemProcessor와 연결된 AsyncItemWriter는 다음과 같은 데이터를 전달받습니다.

```text
Chunk<Future<Customer>>

[
    Future<Customer1>,
    Future<Customer2>,
    Future<Customer3>
]
```

이때 Future 안에 Customer 객체가 이미 존재할 수도 있고, 아직 작업이 완료되지 않았을 수도 있습니다.

AsyncItemWriter는 각 Future의 결과를 확인합니다.

대표적으로 다음과 같은 과정이 수행됩니다.

```java
Customer result = future.get();
```

`Future.get()`은 비동기 작업의 결과를 반환하는 메서드입니다.

작업이 아직 완료되지 않았다면 완료될 때까지 현재 스레드가 대기합니다.

따라서 AsyncItemWriter는 다음과 같은 역할을 수행합니다.

1. Future 객체를 전달받습니다.
2. 각 Future의 작업 완료를 기다립니다.
3. 완료된 결과를 추출합니다.
4. 결과를 실제 ItemWriter에게 전달합니다.

여기서 중요한 점은 **AsyncItemWriter 자체가 데이터베이스 저장 작업을 반드시 비동기적으로 실행하는 것은 아니라는 사실**입니다.

AsyncItemWriter는 Future 결과를 수집하는 역할을 하며, 실제 데이터 저장은 내부에 설정된 Delegate ItemWriter에게 위임합니다.

---

### 왜 AsyncItemProcessor와 AsyncItemWriter를 함께 사용하는가?

두 구현체는 서로 다른 역할을 담당하지만 함께 동작하도록 설계되었습니다.

다음 구조를 살펴보겠습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["AsyncItemProcessor"]

    B --> C["TaskExecutor"]

    C --> D["Worker Thread 1"]
    C --> E["Worker Thread 2"]
    C --> F["Worker Thread 3"]

    D --> G["Delegate ItemProcessor"]
    E --> H["Delegate ItemProcessor"]
    F --> I["Delegate ItemProcessor"]

    G --> J["Future 결과"]
    H --> K["Future 결과"]
    I --> L["Future 결과"]

    J --> M["AsyncItemWriter"]
    K --> M
    L --> M

    M --> N["Future.get()"]

    N --> O["Delegate ItemWriter"]

    O --> P["Database"]
```

처리 흐름을 구분하면 다음과 같습니다.

**첫 번째 단계는 데이터 읽기입니다.**

ItemReader는 일반적인 방식으로 데이터를 읽습니다.

**두 번째 단계는 비동기 작업 제출입니다.**

AsyncItemProcessor가 TaskExecutor에게 작업을 전달합니다.

**세 번째 단계는 실제 Processor 실행입니다.**

Worker Thread가 Delegate ItemProcessor의 `process()`를 호출합니다.

**네 번째 단계는 Future 반환입니다.**

AsyncItemProcessor는 실제 결과 대신 Future를 반환합니다.

**다섯 번째 단계는 비동기 결과 수집입니다.**

AsyncItemWriter가 Future의 작업 완료를 확인합니다.

**여섯 번째 단계는 데이터 저장입니다.**

AsyncItemWriter가 실제 ItemWriter에게 결과를 전달합니다.

이렇게 AsyncItemProcessor와 AsyncItemWriter를 함께 사용하면 기존 ItemProcessor의 비즈니스 로직을 별도의 스레드에서 처리할 수 있습니다.

---

### 주요 특징

#### 1. AsyncItemProcessor는 Delegate 패턴을 사용한다

AsyncItemProcessor의 핵심은 Delegate입니다.

Delegate는 실제 작업을 대신 수행하는 객체입니다.

AsyncItemProcessor는 비동기 작업의 실행을 관리하지만, 데이터 가공 로직은 실제 ItemProcessor가 담당합니다.

개념적으로 다음과 같은 구조입니다.

```java
public class AsyncItemProcessor<I, O>
        implements ItemProcessor<I, Future<O>> {

    private ItemProcessor<I, O> delegate;

    private TaskExecutor taskExecutor;

    // 비동기 실행 로직
}
```

실제 API의 제네릭 반환 타입은 `Future<O>`입니다.

여기서 각 타입은 다음과 같습니다.

| 타입 | 의미 |
|---|---|
| I | ItemReader에서 전달되는 입력 데이터 |
| O | 실제 ItemProcessor가 반환하는 결과 |
| Future<O> | 비동기 처리 결과를 담는 객체 |

예를 들어 다음과 같습니다.

```java
AsyncItemProcessor<Customer, Customer>
```

이 경우 실제로는 다음 인터페이스처럼 동작합니다.

```java
ItemProcessor<Customer, Future<Customer>>
```

즉, Customer를 전달받지만 즉시 Customer를 반환하지는 않습니다.

대신 나중에 Customer를 가져올 수 있는 Future를 반환합니다.

---

### 2. TaskExecutor를 이용하여 작업을 실행한다

AsyncItemProcessor는 내부적으로 TaskExecutor를 사용합니다.

TaskExecutor는 Spring Framework에서 제공하는 작업 실행 추상화입니다.

핵심 메서드는 다음과 같습니다.

```java
void execute(Runnable task);
```

TaskExecutor는 Runnable 형태의 작업을 전달받아 실행합니다.

다만 TaskExecutor를 사용한다고 반드시 별도 스레드에서 실행되는 것은 아닙니다.

어떤 구현체를 사용하는지에 따라 동작이 달라집니다.

| TaskExecutor | 실행 방식 |
|---|---|
| SyncTaskExecutor | 호출한 스레드에서 동기 실행 |
| SimpleAsyncTaskExecutor | 작업을 비동기 실행하며 일반적인 스레드 풀 재사용 방식은 사용하지 않음 |
| ThreadPoolTaskExecutor | 스레드 풀을 이용하여 작업 실행 |
| VirtualThreadTaskExecutor | 가상 스레드를 이용하여 작업 실행 |

특히 AsyncItemProcessor의 기본 TaskExecutor는 `SyncTaskExecutor`입니다.

따라서 별도의 TaskExecutor를 설정하지 않으면 기대했던 비동기 처리 효과가 나타나지 않을 수 있습니다.

Spring Batch 공식 API에서도 AsyncItemProcessor의 기본 TaskExecutor가 SyncTaskExecutor임을 명시하고 있습니다.

실제 비동기 처리를 수행하려면 다음과 같이 별도의 TaskExecutor를 설정해야 합니다.

```java
asyncItemProcessor.setTaskExecutor(
        batchTaskExecutor
);
```

---

### 3. FutureTask를 이용하여 비동기 결과를 관리한다

AsyncItemProcessor의 내부 동작을 이해하려면 `FutureTask`를 알아야 합니다.

FutureTask는 Java의 `java.util.concurrent` 패키지에서 제공하는 클래스입니다.

다음 인터페이스를 구현합니다.

```java
public class FutureTask<V>
        implements RunnableFuture<V> {

    // ...
}
```

그리고 RunnableFuture는 Runnable과 Future를 함께 확장합니다.

```java
public interface RunnableFuture<V>
        extends Runnable, Future<V> {

    // ...
}
```

따라서 FutureTask는 두 가지 특징을 가지고 있습니다.

첫 번째는 Runnable이므로 실행 가능한 작업이라는 점입니다.

두 번째는 Future이므로 작업 결과를 나중에 조회할 수 있다는 점입니다.

```mermaid
classDiagram
    class Runnable {
        <<interface>>
        +run()
    }

    class Future {
        <<interface>>
        +get()
        +isDone()
        +cancel()
    }

    class RunnableFuture {
        <<interface>>
    }

    class FutureTask {
        +run()
        +get()
        +isDone()
    }

    Runnable <|-- RunnableFuture
    Future <|-- RunnableFuture
    RunnableFuture <|.. FutureTask
```

이러한 구조 때문에 FutureTask는 실행할 작업과 실행 결과를 하나의 객체로 관리할 수 있습니다.

---

### Runnable과 Callable의 차이

FutureTask를 이해하려면 Runnable과 Callable의 차이도 알아야 합니다.

#### Runnable

Runnable은 반환값이 없는 작업을 표현합니다.

```java
Runnable task = () -> {

    System.out.println("작업 실행");

};
```

핵심 메서드는 다음과 같습니다.

```java
void run();
```

반환 타입은 void입니다.

#### Callable

Callable은 작업 결과를 반환할 수 있습니다.

```java
Callable<String> task = () -> {

    return "SUCCESS";

};
```

핵심 메서드는 다음과 같습니다.

```java
V call() throws Exception;
```

Callable은 제네릭 타입을 통해 반환값의 타입을 지정할 수 있습니다.

또한 checked exception을 선언할 수 있습니다.

두 인터페이스를 비교하면 다음과 같습니다.

| 구분 | Runnable | Callable |
|---|---|---|
| 핵심 메서드 | run() | call() |
| 반환 타입 | void | V |
| Checked Exception 선언 | 불가능 | 가능 |
| 대표 사용 | 반환값이 없는 작업 | 반환값이 필요한 작업 |
| FutureTask와의 관계 | 실행 작업 제공 가능 | 실행 작업과 결과 제공 가능 |

AsyncItemProcessor에서는 Callable을 이용하여 실제 ItemProcessor의 실행 결과를 반환하도록 구성합니다.

---

### FutureTask의 내부 실행 과정

다음 코드를 살펴보겠습니다.

```java
Callable<Customer> callable = () -> {

    return customerItemProcessor.process(customer);
};
```

이 Callable은 실제 ItemProcessor를 호출합니다.

이제 FutureTask를 생성합니다.

```java
FutureTask<Customer> futureTask =
        new FutureTask<>(callable);
```

그리고 TaskExecutor에게 전달합니다.

```java
taskExecutor.execute(futureTask);
```

TaskExecutor가 FutureTask를 실행하면 내부적으로 Runnable의 `run()`이 호출됩니다.

FutureTask는 내부적으로 Callable의 `call()`을 실행합니다.

```mermaid
sequenceDiagram
    participant Step as Step Thread
    participant Async as AsyncItemProcessor
    participant Executor as TaskExecutor
    participant Task as FutureTask
    participant Delegate as ItemProcessor

    Step->>Async: process(customer)

    Async->>Task: FutureTask 생성

    Async->>Executor: execute(futureTask)

    Executor->>Task: run()

    Task->>Delegate: process(customer)

    Delegate-->>Task: Customer 반환

    Task->>Task: 결과 저장

    Async-->>Step: Future 반환
```

이 그림에서 주의할 점이 있습니다.

FutureTask의 실행과 Future 반환은 서로 독립적으로 진행될 수 있습니다.

따라서 실제 Worker Thread에서 Processor가 실행되는 동안, 호출 스레드는 Future를 먼저 전달받을 수 있습니다.

이것이 AsyncItemProcessor가 비동기적으로 동작하는 핵심입니다.

---

### AsyncItemProcessor의 process() 내부 동작

AsyncItemProcessor의 처리 과정을 단순화하면 다음과 같습니다.

```java
// 실제 내부 실행 원리를 설명하기 위한 의사 코드

public Future<O> process(I item) throws Exception {

    Callable<O> callable = () -> {

        return delegate.process(item);
    };

    FutureTask<O> futureTask =
            new FutureTask<>(callable);

    taskExecutor.execute(futureTask);

    return futureTask;
}
```

실제 구현에는 추가적인 검증 및 예외 처리 로직이 존재할 수 있습니다.

핵심적인 과정은 다음과 같습니다.

1. 전달받은 Item을 처리할 Callable을 생성합니다.
2. Callable을 FutureTask로 감쌉니다.
3. FutureTask를 TaskExecutor에 전달합니다.
4. TaskExecutor가 작업을 실행합니다.
5. AsyncItemProcessor는 FutureTask를 반환합니다.

여기서 중요한 부분은 마지막입니다.

```java
return futureTask;
```

AsyncItemProcessor는 실제 ItemProcessor의 결과를 기다리는 대신 FutureTask를 반환합니다.

따라서 ItemProcessor가 오래 걸리는 작업을 수행하더라도 다음 Item에 대한 작업을 제출할 수 있습니다.

단, 실제 TaskExecutor의 실행 방식과 큐 상태에 따라 작업 제출 자체가 지연되거나 거부될 수 있습니다.

---

### AsyncItemWriter의 내부 동작

AsyncItemProcessor가 반환한 결과는 다음과 같은 형태입니다.

```java
Future<Customer>
```

여러 Item을 처리했다면 Chunk에는 다음과 같은 값이 포함됩니다.

```java
Chunk<Future<Customer>>
```

AsyncItemWriter는 이 Future들을 하나씩 처리합니다.

개념적인 내부 동작은 다음과 같습니다.

```java
// 실제 내부 실행 원리를 설명하기 위한 의사 코드

public void write(
        Chunk<? extends Future<Customer>> chunk
) throws Exception {

    List<Customer> results = new ArrayList<>();

    for (Future<Customer> future : chunk) {

        Customer customer = future.get();

        if (customer != null) {
            results.add(customer);
        }
    }

    delegate.write(new Chunk<>(results));
}
```

여기서 가장 중요한 코드는 다음과 같습니다.

```java
Customer customer = future.get();
```

Future가 아직 완료되지 않았다면 해당 결과가 준비될 때까지 대기합니다.

이후 결과를 리스트에 추가합니다.

그리고 최종적으로 실제 ItemWriter를 호출합니다.

```java
delegate.write(new Chunk<>(results));
```

따라서 **AsyncItemWriter는 Future를 실제 데이터로 변환한 다음 Delegate ItemWriter에게 저장 작업을 위임하는 구조**입니다.

Spring Batch 6.1의 AsyncItemWriter는 `ItemStreamWriter<Future<T>>`를 구현하며, Future에서 null이 반환되면 해당 결과를 Delegate Writer에 전달하지 않도록 구성되어 있습니다.

---

### Future.get()은 어떻게 동작하는가?

Future의 핵심 메서드는 다음과 같습니다.

```java
V get()
        throws InterruptedException, ExecutionException;
```

작업이 이미 완료되어 있다면 결과를 즉시 반환할 수 있습니다.

반면 작업이 아직 진행 중이라면 완료될 때까지 기다립니다.

다음과 같은 상황을 생각해 보겠습니다.

```text
ItemProcessor 1 → 100ms 소요

ItemProcessor 2 → 300ms 소요

ItemProcessor 3 → 200ms 소요
```

세 작업을 비동기적으로 제출했습니다.

```text
시간 ─────────────────────────>

Worker-1  [------100ms------]

Worker-2  [----------------300ms----------------]

Worker-3  [------------200ms------------]
```

AsyncItemWriter는 Future를 전달받습니다.

첫 번째 Future의 작업은 이미 완료되었을 수 있습니다.

```java
future1.get();
```

정상 결과를 반환합니다.

두 번째 Future는 아직 작업 중일 수 있습니다.

```java
future2.get();
```

이 경우 두 번째 작업이 완료될 때까지 대기합니다.

세 번째 Future는 이미 완료되었을 수도 있습니다.

```java
future3.get();
```

따라서 AsyncItemWriter는 작업의 완료 순서가 아니라 **전달받은 Future의 순서에 따라 결과를 수집**합니다.

이러한 특성은 결과 순서를 유지하는 데 도움이 될 수 있지만, 앞선 Future가 느리게 완료된다면 뒤에 있는 Future가 이미 완료되었더라도 기다리는 상황이 발생합니다.

이를 Head-of-Line Blocking이라고 볼 수 있습니다.

---

### AsyncItemProcessor와 AsyncItemWriter의 전체 실행 구조

지금까지 살펴본 내부 구조를 통합하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Job"] --> B["Step"]

    B --> C["ItemReader"]

    C --> D["Chunk 생성"]

    D --> E["AsyncItemProcessor"]

    E --> F["FutureTask 생성"]

    F --> G["TaskExecutor"]

    G --> H["Worker Thread 1"]
    G --> I["Worker Thread 2"]
    G --> J["Worker Thread 3"]

    H --> K["Callable.call()"]
    I --> L["Callable.call()"]
    J --> M["Callable.call()"]

    K --> N["Delegate ItemProcessor"]
    L --> O["Delegate ItemProcessor"]
    M --> P["Delegate ItemProcessor"]

    N --> Q["Future<Customer>"]
    O --> R["Future<Customer>"]
    P --> S["Future<Customer>"]

    Q --> T["AsyncItemWriter"]
    R --> T
    S --> T

    T --> U["Future.get()"]

    U --> V["Chunk<Customer>"]

    V --> W["Delegate ItemWriter"]

    W --> X["Database"]
```

이 구조에서 비동기 실행의 핵심은 Delegate ItemProcessor입니다.

반면 Reader와 실제 Writer는 일반적인 Chunk 처리 흐름에 따라 실행됩니다.

따라서 모든 구간이 자동으로 병렬화되는 것은 아닙니다.

---

### Spring Batch 버전에 따른 차이

기존 Spring Batch에서는 AsyncItemProcessor와 AsyncItemWriter를 사용하기 위해 `spring-batch-integration` 의존성이 필요했습니다.

다음과 같은 패키지를 사용했습니다.

```java
import org.springframework.batch.integration.async.AsyncItemProcessor;
import org.springframework.batch.integration.async.AsyncItemWriter;
```

하지만 Spring Batch 6.1에서는 두 클래스가 `spring-batch-core`로 이동했습니다.

새로운 패키지는 다음과 같습니다.

```java
import org.springframework.batch.core.step.item.AsyncItemProcessor;
import org.springframework.batch.core.step.item.AsyncItemWriter;
```

따라서 Spring Batch 6.1에서는 이 기능만을 사용하기 위해 별도로 Spring Batch Integration을 추가할 필요가 없습니다.

공식 변경사항에 따르면 이는 **기능 변경이 아니라 패키지 및 모듈 이동**입니다. 기존 Integration 패키지의 클래스는 호환성을 위해 Deprecated된 형태로 유지됩니다.

| 구분 | Spring Batch 5.x | Spring Batch 6.1 |
|---|---|---|
| 모듈 | spring-batch-integration | spring-batch-core |
| AsyncItemProcessor 패키지 | integration.async | core.step.item |
| AsyncItemWriter 패키지 | integration.async | core.step.item |
| Future 기반 처리 | 지원 | 지원 |
| Delegate 방식 | 지원 | 지원 |
| TaskExecutor 설정 | 지원 | 지원 |
| 주요 변경 | 기존 API | 패키지 이동 |

이번 예제에서는 Spring Batch 6.1을 기준으로 작성하겠습니다.

---

### 예제

이번에는 동기식 ItemProcessor와 비동기식 AsyncItemProcessor의 처리 시간을 비교하겠습니다.

실제 데이터베이스에서 Customer 데이터를 읽고, 이름을 대문자로 변환한 다음 결과를 저장하는 구조입니다.

#### 구현 요구사항

다음과 같이 구성하겠습니다.

1. H2 데이터베이스에 Customer 데이터 100건을 생성합니다.
2. JdbcPagingItemReader를 이용하여 데이터를 조회합니다.
3. ItemProcessor는 firstName과 lastName을 대문자로 변환합니다.
4. 성능 비교를 위해 Item당 40ms의 처리 지연을 설정합니다.
5. 동기식 Step과 비동기식 Step을 각각 구현합니다.
6. AsyncItemProcessor는 최대 8개의 Worker Thread를 사용합니다.
7. AsyncItemWriter는 비동기 결과를 수집합니다.
8. JdbcBatchItemWriter로 데이터를 저장합니다.
9. 각각의 Step 실행 시간을 측정합니다.
10. 두 방식의 최종 저장 결과가 동일한지 확인합니다.

동기식과 비동기식에서 동일한 원본 테이블을 사용하겠습니다.

다만 결과 테이블은 서로 분리합니다.

```text
customer
    │
    ├── Sync Step
    │       └── customer_sync
    │
    └── Async Step
            └── customer_async
```

이렇게 하면 두 Step을 순차적으로 실행해도 Primary Key 중복 오류가 발생하지 않습니다.

또한 두 방식의 저장 결과를 직접 비교할 수 있습니다.

---

### 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── config
     │       │   └── AsyncBatchConfig.java
     │       ├── domain
     │       │   └── Customer.java
     │       └── listener
     │           └── StepTimingListener.java
     │
     └── resources
         ├── application.yml
         ├── schema.sql
         └── data.sql
```

---

### 1. Gradle 설정

Spring Boot 4.2.x와 Spring Batch 6.1.x를 기준으로 구성하겠습니다.

Java는 21을 사용합니다.

`build.gradle`

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.1'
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
    testImplementation 'org.springframework.batch:spring-batch-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

이번 예제에서는 `spring-batch-integration` 의존성을 추가하지 않았습니다.

Spring Batch 6.1에서 AsyncItemProcessor와 AsyncItemWriter가 Core 모듈에 포함되기 때문입니다.

---

### 2. 데이터베이스 테이블 생성

먼저 원본 데이터와 결과 데이터를 저장할 테이블을 생성하겠습니다.

`schema.sql`

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    birth_date DATE
);

CREATE TABLE customer_sync (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    birth_date DATE
);

CREATE TABLE customer_async (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    birth_date DATE
);
```

각 테이블의 역할은 다음과 같습니다.

| 테이블 | 역할 |
|---|---|
| customer | 원본 고객 데이터 |
| customer_sync | 동기식 처리 결과 |
| customer_async | 비동기식 처리 결과 |

두 결과 테이블은 동일한 구조로 생성했습니다.

따라서 최종 저장 결과를 비교하기 쉽습니다.

---

### 3. 테스트 데이터 생성

이번에는 100건의 고객 데이터를 생성하겠습니다.

`data.sql`

```sql
INSERT INTO customer (
    id,
    first_name,
    last_name,
    birth_date
)
SELECT
    X,
    CONCAT('first', X),
    CONCAT('last', X),
    DATE '1990-01-01'
FROM SYSTEM_RANGE(1, 100);
```

H2의 `SYSTEM_RANGE()`를 이용하여 1부터 100까지의 데이터를 생성합니다.

생성되는 데이터는 다음과 같은 형태입니다.

```text
ID | FIRST_NAME | LAST_NAME | BIRTH_DATE
-----------------------------------------
1  | first1     | last1     | 1990-01-01
2  | first2     | last2     | 1990-01-01
3  | first3     | last3     | 1990-01-01
...
100| first100   | last100   | 1990-01-01
```

---

### 4. Customer 클래스 구현

원본 데이터를 매핑할 Customer 클래스를 생성하겠습니다.

`Customer.java`

```java
package com.example.batch.domain;

import java.time.LocalDate;

public class Customer {

    private final Long id;
    private final String firstName;
    private final String lastName;
    private final LocalDate birthDate;

    public Customer(
            Long id,
            String firstName,
            String lastName,
            LocalDate birthDate
    ) {
        this.id = id;
        this.firstName = firstName;
        this.lastName = lastName;
        this.birthDate = birthDate;
    }

    public Long getId() {
        return id;
    }

    public String getFirstName() {
        return firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public LocalDate getBirthDate() {
        return birthDate;
    }
}
```

이번에는 불변 객체에 가까운 구조로 구현했습니다.

Processor가 전달받은 Customer의 필드를 직접 변경하지 않고 새로운 Customer 객체를 반환하도록 만들겠습니다.

이러한 방식은 비동기 처리 환경에서 공유 객체의 변경으로 인한 문제를 줄이는 데 도움이 됩니다.

---

### 5. JdbcPagingItemReader 구현

이번에는 `JdbcPagingItemReader`를 이용하여 Customer 데이터를 조회하겠습니다.

동기식 Step과 비동기식 Step은 각각 별도의 Reader를 사용합니다.

Reader는 내부적으로 읽기 위치와 페이지 상태를 관리할 수 있기 때문입니다.

먼저 공통 생성 메서드를 만들겠습니다.

```java
private JdbcPagingItemReader<Customer> createReader(
        DataSource dataSource,
        String name
) throws Exception {

    return new JdbcPagingItemReaderBuilder<Customer>()
            .name(name)
            .dataSource(dataSource)
            .pageSize(20)
            .selectClause(
                    "SELECT id, first_name, last_name, birth_date"
            )
            .fromClause("FROM customer")
            .sortKeys(
                    Map.of("id", Order.ASCENDING)
            )
            .rowMapper((rs, rowNum) -> new Customer(
                    rs.getLong("id"),
                    rs.getString("first_name"),
                    rs.getString("last_name"),
                    rs.getDate("birth_date").toLocalDate()
            ))
            .saveState(true)
            .build();
}
```

Spring Batch 6.1에서는 다음 패키지를 사용합니다.

```java
import org.springframework.batch.infrastructure.item.database.Order;
import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;
```

Reader에서 중요한 설정은 다음과 같습니다.

```java
.pageSize(20)
```

데이터를 한 번에 20건씩 조회하도록 설정했습니다.

또한 다음 설정을 사용했습니다.

```java
.sortKeys(
        Map.of("id", Order.ASCENDING)
)
```

Paging Reader에서는 정렬 기준이 중요합니다.

페이지를 이동하면서 데이터가 중복되거나 누락되는 문제를 줄이려면 안정적이고 고유한 정렬 기준을 사용하는 것이 좋습니다.

이번에는 Primary Key인 id를 기준으로 정렬했습니다.

동기식과 비동기식 Reader는 다음과 같이 생성합니다.

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> syncReader(
        DataSource dataSource
) throws Exception {

    return createReader(
            dataSource,
            "syncCustomerReader"
    );
}
```

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> asyncReader(
        DataSource dataSource
) throws Exception {

    return createReader(
            dataSource,
            "asyncCustomerReader"
    );
}
```

두 Reader는 동일한 데이터를 조회하지만 서로 독립적인 실행 상태를 관리합니다.

---

### 6. ItemProcessor 구현

이제 실제 데이터를 가공할 ItemProcessor를 구현하겠습니다.

이번 Processor에서는 다음 두 가지 작업을 수행합니다.

첫 번째는 firstName과 lastName을 대문자로 변환하는 것입니다.

두 번째는 동기식과 비동기식의 실행 시간을 비교하기 위해 일정한 처리 지연을 발생시키는 것입니다.

```java
@Bean
public ItemProcessor<Customer, Customer> customerProcessor() {

    return item -> {

        Thread.sleep(40);

        String threadName =
                Thread.currentThread().getName();

        if (item.getId() <= 4) {

            System.out.printf(
                    "[PROCESSOR] id=%d, thread=%s%n",
                    item.getId(),
                    threadName
            );
        }

        return new Customer(
                item.getId(),
                item.getFirstName().toUpperCase(),
                item.getLastName().toUpperCase(),
                item.getBirthDate()
        );
    };
}
```

이 코드의 핵심은 다음과 같습니다.

```java
Thread.sleep(40);
```

각 Item의 처리에 40ms가 소요되도록 구성했습니다.

그리고 다음 코드로 실제 실행 스레드를 확인할 수 있습니다.

```java
Thread.currentThread().getName();
```

동기식 Step에서는 Step 실행 스레드가 출력됩니다.

반면 AsyncItemProcessor를 사용하는 경우에는 TaskExecutor가 제공하는 Worker Thread의 이름을 확인할 수 있습니다.

여기서 중요한 점은 동기식과 비동기식 모두 동일한 Processor를 사용한다는 사실입니다.

즉, 데이터 변환 로직 자체는 변경하지 않습니다.

**처리 방식을 결정하는 것은 Processor의 비즈니스 로직이 아니라 Processor를 실행하는 구조입니다.**

---

### 7. JdbcBatchItemWriter 구현

이번에는 `JdbcBatchItemWriter`를 이용하여 결과를 저장하겠습니다.

동기식과 비동기식 결과 테이블이 다르므로 Writer도 각각 생성합니다.

먼저 동기식 Writer입니다.

```java
@Bean
public JdbcBatchItemWriter<Customer> syncWriter(
        DataSource dataSource
) {

    return new JdbcBatchItemWriterBuilder<Customer>()
            .dataSource(dataSource)
            .sql("""
                    INSERT INTO customer_sync (
                        id,
                        first_name,
                        last_name,
                        birth_date
                    )
                    VALUES (
                        :id,
                        :firstName,
                        :lastName,
                        :birthDate
                    )
                    """)
            .beanMapped()
            .build();
}
```

비동기식 결과를 저장할 Writer는 다음과 같습니다.

```java
@Bean
public JdbcBatchItemWriter<Customer> asyncJdbcWriter(
        DataSource dataSource
) {

    return new JdbcBatchItemWriterBuilder<Customer>()
            .dataSource(dataSource)
            .sql("""
                    INSERT INTO customer_async (
                        id,
                        first_name,
                        last_name,
                        birth_date
                    )
                    VALUES (
                        :id,
                        :firstName,
                        :lastName,
                        :birthDate
                    )
                    """)
            .beanMapped()
            .build();
}
```

두 Writer는 저장 테이블만 다릅니다.

나머지 저장 방식은 동일합니다.

JdbcBatchItemWriter의 `beanMapped()`는 Customer의 Getter를 이용하여 SQL의 Named Parameter를 매핑합니다.

예를 들어 다음과 같습니다.

```sql
:firstName
```

Customer의 다음 Getter와 연결됩니다.

```java
getFirstName()
```

이렇게 하면 별도의 PreparedStatement 파라미터 설정 코드를 작성하지 않아도 됩니다.

---

### 8. ThreadPoolTaskExecutor 구현

이제 비동기 작업을 실행할 TaskExecutor를 생성하겠습니다.

이번에는 `ThreadPoolTaskExecutor`를 사용합니다.

```java
@Bean
public ThreadPoolTaskExecutor batchTaskExecutor() {

    ThreadPoolTaskExecutor executor =
            new ThreadPoolTaskExecutor();

    executor.setCorePoolSize(8);
    executor.setMaxPoolSize(8);
    executor.setQueueCapacity(40);

    executor.setThreadNamePrefix(
            "async-customer-"
    );

    executor.setWaitForTasksToCompleteOnShutdown(true);

    return executor;
}
```

설정은 다음과 같습니다.

| 설정 | 값 | 의미 |
|---|---:|---|
| Core Pool Size | 8 | 기본 Worker Thread 수 |
| Max Pool Size | 8 | 최대 Worker Thread 수 |
| Queue Capacity | 40 | 대기 가능한 작업 수 |
| Thread Name Prefix | async-customer- | 스레드 식별 |
| Shutdown 대기 | true | 종료 시 실행 중인 작업 완료 대기 |

여기서 중요한 점이 있습니다.

**고객 데이터가 100건이라고 해서 100개의 스레드가 생성되는 것은 아닙니다.**

이번 설정에서는 동시에 실행할 수 있는 Worker Thread가 최대 8개입니다.

나머지 작업은 큐에서 대기하거나 실행 중인 작업이 완료된 후 처리됩니다.

즉, 100개의 Item을 비동기 처리하더라도 ThreadPool을 이용하면 제한된 스레드를 재사용할 수 있습니다.

---

### 9. AsyncItemProcessor 구현

이제 AsyncItemProcessor를 생성하겠습니다.

```java
@Bean
public AsyncItemProcessor<Customer, Customer> asyncItemProcessor(
        ItemProcessor<Customer, Customer> customerProcessor,
        ThreadPoolTaskExecutor batchTaskExecutor
) {

    AsyncItemProcessor<Customer, Customer> processor =
            new AsyncItemProcessor<>(customerProcessor);

    processor.setTaskExecutor(batchTaskExecutor);

    return processor;
}
```

이번 코드의 핵심은 두 부분입니다.

첫 번째는 실제 Processor를 Delegate로 설정하는 것입니다.

```java
new AsyncItemProcessor<>(customerProcessor);
```

실제 Customer 데이터 가공은 customerProcessor가 수행합니다.

AsyncItemProcessor는 비동기 실행을 위한 구조를 제공합니다.

두 번째는 TaskExecutor를 설정하는 것입니다.

```java
processor.setTaskExecutor(batchTaskExecutor);
```

이 설정을 통해 Delegate ItemProcessor가 별도 Worker Thread에서 실행될 수 있습니다.

따라서 다음과 같은 구조가 완성됩니다.

```text
AsyncItemProcessor
    │
    ├── Delegate
    │     └── CustomerItemProcessor
    │
    └── TaskExecutor
          └── ThreadPoolTaskExecutor
```

---

### 10. AsyncItemWriter 구현

AsyncItemProcessor는 `Future<Customer>`를 반환합니다.

따라서 일반적인 JdbcBatchItemWriter를 바로 연결하는 대신 AsyncItemWriter를 사용해야 합니다.

```java
@Bean
public AsyncItemWriter<Customer> asyncItemWriter(
        JdbcBatchItemWriter<Customer> asyncJdbcWriter
) {

    return new AsyncItemWriter<>(asyncJdbcWriter);
}
```

이 코드에서는 asyncJdbcWriter를 Delegate로 설정했습니다.

처리 흐름은 다음과 같습니다.

```text
AsyncItemWriter
    │
    ▼
Future<Customer> 수신
    │
    ▼
Future.get()
    │
    ▼
Customer 결과 추출
    │
    ▼
JdbcBatchItemWriter
    │
    ▼
customer_async 테이블 저장
```

AsyncItemWriter는 Future를 해제한 다음 실제 Writer에게 Customer 객체를 전달합니다.

---

### 11. Step 실행 시간 측정

동기식과 비동기식 Step의 실행 시간을 비교하려면 각각의 Step 실행 시간을 측정해야 합니다.

하나의 Job에서 두 Step을 순차적으로 실행할 예정이므로 Job 전체 시간을 측정하는 것보다 Step별 시간을 측정하는 것이 적절합니다.

이번에는 StepExecutionListener를 사용하겠습니다.

`StepTimingListener.java`

```java
package com.example.batch.listener;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import org.springframework.batch.core.StepExecution;
import org.springframework.batch.core.ExitStatus;
import org.springframework.batch.core.listener.StepExecutionListener;

public class StepTimingListener
        implements StepExecutionListener {

    private final Map<Long, Long> startedTimes =
            new ConcurrentHashMap<>();

    @Override
    public void beforeStep(
            StepExecution stepExecution
    ) {

        startedTimes.put(
                stepExecution.getId(),
                System.nanoTime()
        );
    }

    @Override
    public ExitStatus afterStep(
            StepExecution stepExecution
    ) {

        Long startedAt = startedTimes.remove(
                stepExecution.getId()
        );

        if (startedAt != null) {

            long elapsedNanos =
                    System.nanoTime() - startedAt;

            long elapsedMillis =
                    TimeUnit.NANOSECONDS.toMillis(elapsedNanos);

            System.out.printf(
                    "[STEP TIME] step=%s, elapsed=%dms%n",
                    stepExecution.getStepName(),
                    elapsedMillis
            );
        }

        return null;
    }
}
```

이번에는 `System.nanoTime()`을 이용하여 경과 시간을 측정했습니다.

`System.currentTimeMillis()`는 현재 시각을 나타내는 데 적합하지만, 실행 소요 시간 측정에는 `System.nanoTime()`을 사용하는 것이 적절합니다.

또한 여러 StepExecution을 구분하기 위해 ConcurrentHashMap을 사용했습니다.

---

### 12. 동기식 Step 구현

먼저 일반적인 동기식 Step을 구현하겠습니다.

```java
@Bean
public Step syncStep(
        JobRepository jobRepository,
        PlatformTransactionManager transactionManager,
        @Qualifier("syncReader")
        JdbcPagingItemReader<Customer> syncReader,
        ItemProcessor<Customer, Customer> customerProcessor,
        @Qualifier("syncWriter")
        JdbcBatchItemWriter<Customer> syncWriter,
        StepTimingListener timingListener
) {

    return new StepBuilder(
            "syncStep",
            jobRepository
    )
            .<Customer, Customer>chunk(20)
            .transactionManager(transactionManager)
            .reader(syncReader)
            .processor(customerProcessor)
            .writer(syncWriter)
            .listener(timingListener)
            .build();
}
```

이번 Step에서는 일반적인 ItemProcessor를 사용합니다.

```java
.processor(customerProcessor)
```

따라서 ItemProcessor는 각 Item을 순차적으로 처리합니다.

Chunk Size는 20입니다.

```java
.chunk(20)
```

하나의 Chunk에 20건의 고객 데이터가 포함됩니다.

Customer 100건을 처리하므로 총 다섯 개의 Chunk가 생성됩니다.

---

### 13. 비동기식 Step 구현

이번에는 AsyncItemProcessor와 AsyncItemWriter를 사용하는 Step을 구성하겠습니다.

```java
@Bean
public Step asyncStep(
        JobRepository jobRepository,
        PlatformTransactionManager transactionManager,
        @Qualifier("asyncReader")
        JdbcPagingItemReader<Customer> asyncReader,
        AsyncItemProcessor<Customer, Customer> asyncItemProcessor,
        AsyncItemWriter<Customer> asyncItemWriter,
        StepTimingListener timingListener
) {

    return new StepBuilder(
            "asyncStep",
            jobRepository
    )
            .<Customer, Future<Customer>>chunk(20)
            .transactionManager(transactionManager)
            .reader(asyncReader)
            .processor(asyncItemProcessor)
            .writer(asyncItemWriter)
            .listener(timingListener)
            .build();
}
```

여기서 가장 중요한 부분은 제네릭 타입입니다.

```java
.<Customer, Future<Customer>>chunk(20)
```

동기식에서는 다음과 같았습니다.

```java
.<Customer, Customer>chunk(20)
```

하지만 비동기식에서는 AsyncItemProcessor의 반환 타입이 Future이므로 다음과 같이 설정해야 합니다.

```java
<Customer, Future<Customer>>
```

입력은 Customer입니다.

출력은 Future<Customer>입니다.

따라서 Writer 역시 Future<Customer>를 처리할 수 있는 AsyncItemWriter를 사용해야 합니다.

```java
.processor(asyncItemProcessor)
.writer(asyncItemWriter)
```

이렇게 하면 비동기 처리 구조가 완성됩니다.

---

### 14. Job 구현

이제 두 Step을 하나의 Job으로 연결하겠습니다.

```java
@Bean
public Job compareJob(
        JobRepository jobRepository,
        Step syncStep,
        Step asyncStep
) {

    return new JobBuilder(
            "compareJob",
            jobRepository
    )
            .start(syncStep)
            .next(asyncStep)
            .build();
}
```

이번에는 두 Step을 순차적으로 실행합니다.

```text
compareJob
    │
    ▼
syncStep
    │
    ▼
asyncStep
    │
    ▼
Job 종료
```

이렇게 구성한 이유는 동일한 환경에서 두 처리 방식의 실행 시간을 비교하기 위해서입니다.

다만 실제 성능 검증에서는 실행 순서에 따른 JVM JIT 컴파일, 데이터베이스 캐시, 커넥션 풀 초기화 등의 영향을 고려해야 합니다.

따라서 이번 구성은 기능과 기본 성능 차이를 확인하는 예제이며, 정확한 벤치마크를 수행하려면 여러 차례 반복 실행해야 합니다.

---

### 15. 전체 설정 코드

지금까지 작성한 주요 구성 요소를 하나의 설정 클래스로 정리하겠습니다.

`AsyncBatchConfig.java`

```java
package com.example.batch.config;

import java.util.Map;
import java.util.concurrent.Future;

import javax.sql.DataSource;

import com.example.batch.domain.Customer;
import com.example.batch.listener.StepTimingListener;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.core.step.item.AsyncItemProcessor;
import org.springframework.batch.core.step.item.AsyncItemWriter;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.batch.infrastructure.item.database.Order;
import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.JdbcBatchItemWriter;

import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;
import org.springframework.batch.infrastructure.item.database.builder.JdbcBatchItemWriterBuilder;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class AsyncBatchConfig {

    @Bean
    public Job compareJob(
            JobRepository jobRepository,
            @Qualifier("syncStep") Step syncStep,
            @Qualifier("asyncStep") Step asyncStep
    ) {

        return new JobBuilder("compareJob", jobRepository)
                .start(syncStep)
                .next(asyncStep)
                .build();
    }

    @Bean
    public Step syncStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            @Qualifier("syncReader")
            JdbcPagingItemReader<Customer> syncReader,
            ItemProcessor<Customer, Customer> customerProcessor,
            @Qualifier("syncWriter")
            JdbcBatchItemWriter<Customer> syncWriter,
            StepTimingListener timingListener
    ) {

        return new StepBuilder("syncStep", jobRepository)
                .<Customer, Customer>chunk(20)
                .transactionManager(transactionManager)
                .reader(syncReader)
                .processor(customerProcessor)
                .writer(syncWriter)
                .listener(timingListener)
                .build();
    }

    @Bean
    public Step asyncStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            @Qualifier("asyncReader")
            JdbcPagingItemReader<Customer> asyncReader,
            AsyncItemProcessor<Customer, Customer> asyncItemProcessor,
            AsyncItemWriter<Customer> asyncItemWriter,
            StepTimingListener timingListener
    ) {

        return new StepBuilder("asyncStep", jobRepository)
                .<Customer, Future<Customer>>chunk(20)
                .transactionManager(transactionManager)
                .reader(asyncReader)
                .processor(asyncItemProcessor)
                .writer(asyncItemWriter)
                .listener(timingListener)
                .build();
    }

    @Bean
    @StepScope
    public JdbcPagingItemReader<Customer> syncReader(
            DataSource dataSource
    ) throws Exception {

        return createReader(
                dataSource,
                "syncCustomerReader"
        );
    }

    @Bean
    @StepScope
    public JdbcPagingItemReader<Customer> asyncReader(
            DataSource dataSource
    ) throws Exception {

        return createReader(
                dataSource,
                "asyncCustomerReader"
        );
    }

    private JdbcPagingItemReader<Customer> createReader(
            DataSource dataSource,
            String name
    ) throws Exception {

        return new JdbcPagingItemReaderBuilder<Customer>()
                .name(name)
                .dataSource(dataSource)
                .pageSize(20)
                .selectClause(
                        "SELECT id, first_name, last_name, birth_date"
                )
                .fromClause("FROM customer")
                .sortKeys(
                        Map.of("id", Order.ASCENDING)
                )
                .rowMapper((rs, rowNum) -> new Customer(
                        rs.getLong("id"),
                        rs.getString("first_name"),
                        rs.getString("last_name"),
                        rs.getDate("birth_date").toLocalDate()
                ))
                .saveState(true)
                .build();
    }

    @Bean
    public ItemProcessor<Customer, Customer> customerProcessor() {

        return item -> {

            Thread.sleep(40);

            if (item.getId() <= 4) {

                System.out.printf(
                        "[PROCESSOR] id=%d, thread=%s%n",
                        item.getId(),
                        Thread.currentThread().getName()
                );
            }

            return new Customer(
                    item.getId(),
                    item.getFirstName().toUpperCase(),
                    item.getLastName().toUpperCase(),
                    item.getBirthDate()
            );
        };
    }

    @Bean
    public ThreadPoolTaskExecutor batchTaskExecutor() {

        ThreadPoolTaskExecutor executor =
                new ThreadPoolTaskExecutor();

        executor.setCorePoolSize(8);
        executor.setMaxPoolSize(8);
        executor.setQueueCapacity(40);

        executor.setThreadNamePrefix(
                "async-customer-"
        );

        executor.setWaitForTasksToCompleteOnShutdown(true);

        return executor;
    }

    @Bean
    public AsyncItemProcessor<Customer, Customer> asyncItemProcessor(
            ItemProcessor<Customer, Customer> customerProcessor,
            ThreadPoolTaskExecutor batchTaskExecutor
    ) {

        AsyncItemProcessor<Customer, Customer> processor =
                new AsyncItemProcessor<>(customerProcessor);

        processor.setTaskExecutor(batchTaskExecutor);

        return processor;
    }

    @Bean
    public JdbcBatchItemWriter<Customer> syncWriter(
            DataSource dataSource
    ) {

        return createWriter(
                dataSource,
                "customer_sync"
        );
    }

    @Bean
    public JdbcBatchItemWriter<Customer> asyncJdbcWriter(
            DataSource dataSource
    ) {

        return createWriter(
                dataSource,
                "customer_async"
        );
    }

    private JdbcBatchItemWriter<Customer> createWriter(
            DataSource dataSource,
            String tableName
    ) {

        String sql = """
                INSERT INTO %s (
                    id,
                    first_name,
                    last_name,
                    birth_date
                )
                VALUES (
                    :id,
                    :firstName,
                    :lastName,
                    :birthDate
                )
                """.formatted(tableName);

        return new JdbcBatchItemWriterBuilder<Customer>()
                .dataSource(dataSource)
                .sql(sql)
                .beanMapped()
                .build();
    }

    @Bean
    public AsyncItemWriter<Customer> asyncItemWriter(
            @Qualifier("asyncJdbcWriter")
            JdbcBatchItemWriter<Customer> asyncJdbcWriter
    ) {

        return new AsyncItemWriter<>(asyncJdbcWriter);
    }

    @Bean
    public StepTimingListener timingListener() {

        return new StepTimingListener();
    }
}
```

이번 설정에서 중요한 부분을 다시 확인하겠습니다.

동기식 Step은 다음과 같습니다.

```java
.<Customer, Customer>chunk(20)
.processor(customerProcessor)
.writer(syncWriter)
```

반면 비동기식 Step은 다음과 같습니다.

```java
.<Customer, Future<Customer>>chunk(20)
.processor(asyncItemProcessor)
.writer(asyncItemWriter)
```

두 Step은 동일한 Customer 데이터와 동일한 변환 로직을 사용합니다.

차이는 Processor를 실행하는 방식입니다.

---

### 16. Spring Boot 설정

`application.yml`

```yaml
spring:
  application:
    name: spring-batch-async

  datasource:
    url: jdbc:h2:mem:batchdb
    driver-class-name: org.h2.Driver
    username: sa
    password:

  sql:
    init:
      mode: always

  batch:
    jdbc:
      initialize-schema: always

    job:
      enabled: true

logging:
  level:
    org.springframework.batch: INFO
```

이번 예제에서는 H2 데이터베이스를 사용합니다.

애플리케이션을 실행할 때 schema.sql과 data.sql을 이용하여 비즈니스 테이블과 원본 데이터를 초기화합니다.

Spring Batch의 JobRepository 메타데이터 테이블은 Spring Boot의 Batch JDBC 초기화 기능을 사용합니다.

---

### 17. Spring Boot 실행 클래스

`BatchApplication.java`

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

애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

등록된 compareJob이 실행되면서 syncStep과 asyncStep을 순차적으로 처리합니다.

---

### 실행 결과

#### 동기식 Step 실행

먼저 syncStep이 실행됩니다.

Processor에서는 다음과 같은 로그를 확인할 수 있습니다.

```text
[PROCESSOR] id=1, thread=main

[PROCESSOR] id=2, thread=main

[PROCESSOR] id=3, thread=main

[PROCESSOR] id=4, thread=main
```

실제 스레드 이름은 Job 실행 방식에 따라 달라질 수 있습니다.

중요한 것은 ItemProcessor가 동일한 실행 스레드에서 순차적으로 처리된다는 점입니다.

각 Item의 처리에는 40ms가 필요합니다.

따라서 100건을 처리한다면 Processor의 총 처리 시간은 단순 계산으로 다음과 같습니다.

```text
100건 × 40ms

= 4,000ms

= 약 4초
```

여기에 데이터베이스 조회 및 저장, 트랜잭션 처리 시간이 추가됩니다.

따라서 실제 Step 실행 시간은 4초보다 길 수 있습니다.

---

### 비동기식 Step 실행

이제 asyncStep이 실행됩니다.

이번에는 AsyncItemProcessor가 TaskExecutor를 이용하여 실제 Processor를 Worker Thread에서 실행합니다.

따라서 다음과 같은 로그를 확인할 수 있습니다.

```text
[PROCESSOR] id=1, thread=async-customer-1

[PROCESSOR] id=2, thread=async-customer-2

[PROCESSOR] id=3, thread=async-customer-3

[PROCESSOR] id=4, thread=async-customer-4
```

이번에는 서로 다른 Worker Thread가 각 Item을 처리합니다.

따라서 여러 Item을 동시에 처리할 수 있습니다.

---

### 동기식과 비동기식 성능 비교

이번에는 이론적인 Processor 처리 시간을 비교하겠습니다.

전체 데이터는 100건입니다.

Chunk Size는 20입니다.

Worker Thread 수는 8개입니다.

Item당 처리 시간은 40ms입니다.

#### 동기식

```text
100건 × 40ms

= 4,000ms
```

따라서 Processor 작업에 약 4초가 필요합니다.

#### 비동기식

하나의 Chunk에는 20건의 Item이 포함됩니다.

Worker Thread는 최대 8개입니다.

따라서 한 번에 최대 8개의 Item을 처리할 수 있습니다.

20건을 처리하려면 이상적인 상황에서 세 차례의 실행 구간이 필요합니다.

```text
1차 실행: 8건

2차 실행: 8건

3차 실행: 4건
```

각 구간의 처리 시간이 40ms라면 다음과 같습니다.

```text
Chunk 1개 처리 시간

≈ 40ms × 3

≈ 120ms
```

전체 100건은 Chunk Size 20을 기준으로 다섯 개의 Chunk로 구성됩니다.

따라서 이론적인 Processor 처리 시간은 다음과 같습니다.

```text
120ms × 5

≈ 600ms
```

즉, 이상적인 상황에서는 다음과 같은 차이가 발생할 수 있습니다.

| 항목 | 동기식 | 비동기식 |
|---|---:|---:|
| 전체 데이터 | 100건 | 100건 |
| Chunk Size | 20 | 20 |
| Worker Thread | 1개 | 최대 8개 |
| Item당 처리 시간 | 40ms | 40ms |
| 이론적인 Processor 시간 | 약 4,000ms | 약 600ms |

여기서 중요한 점은 **600ms가 실제 Job 실행 시간을 보장하는 값이 아니라는 사실**입니다.

Thread Pool 작업 제출, Future 결과 수집, 데이터베이스 조회, 데이터베이스 저장, 트랜잭션 Commit 등이 추가로 발생하기 때문입니다.

또한 Thread.sleep()은 실제 CPU 연산을 수행하는 것이 아니라 대기 시간을 발생시키므로, CPU Bound 작업에서 동일한 성능 향상이 발생한다고 일반화해서는 안 됩니다.

실제 성능 비교에서는 StepTimingListener가 출력한 값을 확인해야 합니다.

---

### 비동기 처리가 더 빠른 이유

비동기 처리가 빠른 이유를 이해하려면 ItemProcessor의 반환 시점을 비교해야 합니다.

#### 동기식 ItemProcessor

일반적인 ItemProcessor는 작업이 완료되어야 반환합니다.

```mermaid
sequenceDiagram
    participant Step as Step Thread
    participant Processor as ItemProcessor

    Step->>Processor: process(item1)

    Processor->>Processor: 40ms 작업

    Processor-->>Step: Customer1

    Step->>Processor: process(item2)

    Processor->>Processor: 40ms 작업

    Processor-->>Step: Customer2
```

첫 번째 Item의 처리가 완료되어야 두 번째 Item을 처리합니다.

따라서 작업 시간이 누적됩니다.

#### AsyncItemProcessor

AsyncItemProcessor는 실제 처리 결과 대신 Future를 반환합니다.

```mermaid
sequenceDiagram
    participant Step as Step Thread
    participant Async as AsyncItemProcessor
    participant Executor as TaskExecutor
    participant Worker1 as Worker 1
    participant Worker2 as Worker 2

    Step->>Async: process(item1)

    Async->>Executor: FutureTask1 제출

    Executor->>Worker1: 작업 실행

    Async-->>Step: Future1 반환

    Step->>Async: process(item2)

    Async->>Executor: FutureTask2 제출

    Executor->>Worker2: 작업 실행

    Async-->>Step: Future2 반환

    Worker1->>Worker1: 실제 Processor 실행

    Worker2->>Worker2: 실제 Processor 실행
```

따라서 첫 번째 Item의 실제 처리가 완료되지 않았더라도 두 번째 Item의 작업을 제출할 수 있습니다.

이러한 구조 덕분에 여러 작업을 동시에 실행할 수 있습니다.

하지만 AsyncItemWriter에서는 실제 결과를 기다려야 합니다.

즉, **작업 완료 대기 시간이 사라지는 것이 아니라 여러 작업의 대기 시간을 겹쳐서 처리할 수 있는 것**입니다.

이 점이 비동기 처리 성능 향상의 본질입니다.

---

### 최종 데이터 검증

이번에는 실제 저장된 데이터를 확인하겠습니다.

먼저 동기식 결과입니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer_sync
ORDER BY id;
```

비동기식 결과는 다음과 같이 조회합니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer_async
ORDER BY id;
```

두 테이블 모두 정상적으로 처리되었다면 100건의 데이터가 저장됩니다.

이름은 대문자로 변환되어 있어야 합니다.

```text
ID | FIRST_NAME | LAST_NAME
---------------------------
1  | FIRST1     | LAST1
2  | FIRST2     | LAST2
3  | FIRST3     | LAST3
...
100| FIRST100   | LAST100
```

데이터 건수를 확인하겠습니다.

```sql
SELECT COUNT(*)
FROM customer_sync;
```

```sql
SELECT COUNT(*)
FROM customer_async;
```

두 결과 모두 다음과 같아야 합니다.

```text
100
```

이제 동기식과 비동기식 결과가 동일한지 확인하겠습니다.

```sql
SELECT
    s.id,
    s.first_name AS sync_first_name,
    a.first_name AS async_first_name,
    s.last_name AS sync_last_name,
    a.last_name AS async_last_name
FROM customer_sync s
JOIN customer_async a
    ON s.id = a.id
WHERE
    s.first_name <> a.first_name
    OR s.last_name <> a.last_name;
```

정상적인 경우 조회 결과가 없어야 합니다.

또한 데이터 건수와 실제 저장 결과를 함께 확인해야 비동기 처리 과정에서 데이터 누락이 발생하지 않았는지 검증할 수 있습니다.

---

### AsyncItemProcessor의 내부 동작을 더 깊이 이해하기

#### FutureTask가 반환되었다고 작업이 완료된 것은 아니다

AsyncItemProcessor는 Future를 반환합니다.

```java
Future<Customer> future =
        asyncItemProcessor.process(customer);
```

하지만 이 시점에서 실제 Customer 변환이 완료되었다고 보장할 수 없습니다.

Future는 작업 완료 여부를 확인할 수 있는 인터페이스를 제공합니다.

```java
future.isDone();
```

작업이 완료되었다면 true를 반환합니다.

아직 실행 중이라면 false를 반환할 수 있습니다.

```java
Customer result = future.get();
```

이 코드는 실제 결과를 기다립니다.

따라서 다음 두 개념을 구분해야 합니다.

**Future 객체가 반환되었다는 사실**

**실제 작업이 완료되었다는 사실**

두 사건은 서로 다른 시점에 발생할 수 있습니다.

이 차이를 이해하면 AsyncItemProcessor가 비동기 처리를 수행하는 이유를 쉽게 이해할 수 있습니다.

---

### FutureTask의 상태 변화

FutureTask는 작업의 실행 상태를 관리합니다.

대표적으로 다음과 같은 상태 변화가 발생할 수 있습니다.

```mermaid
stateDiagram-v2
    [*] --> NEW

    NEW --> RUNNING: 작업 실행 시작

    RUNNING --> COMPLETED: 정상 종료

    RUNNING --> EXCEPTIONAL: 예외 발생

    NEW --> CANCELLED: 작업 취소

    RUNNING --> INTERRUPTED: 취소 및 인터럽트

    COMPLETED --> [*]
    EXCEPTIONAL --> [*]
    CANCELLED --> [*]
    INTERRUPTED --> [*]
```

이 다이어그램은 FutureTask의 실행 상태를 이해하기 위한 개념적 표현입니다.

실제 JDK의 FutureTask 내부 상태 상수와 전이 과정은 구현에 따라 더 세분화되어 있습니다.

정상적으로 완료되면 결과를 반환합니다.

예외가 발생했다면 Future.get()에서 ExecutionException이 발생할 수 있습니다.

취소된 작업이라면 CancellationException이 발생할 수 있습니다.

따라서 비동기 처리에서는 성공 결과뿐 아니라 실패 상태도 함께 고려해야 합니다.

---

### AsyncItemProcessor에서 예외가 발생하면 어떻게 될까?

일반적인 ItemProcessor에서는 다음과 같이 예외가 발생합니다.

```java
@Override
public Customer process(Customer item) {

    throw new IllegalStateException(
            "Processor 처리 실패"
    );
}
```

동기식이라면 process()를 호출하는 과정에서 예외가 전달됩니다.

하지만 AsyncItemProcessor에서는 실제 Delegate Processor가 별도의 Worker Thread에서 실행됩니다.

따라서 예외가 발생하더라도 AsyncItemProcessor의 process()가 즉시 동일한 예외를 던지는 형태로 처리되지 않을 수 있습니다.

대신 FutureTask가 작업의 실패 상태를 보관합니다.

이후 AsyncItemWriter가 다음 메서드를 호출하면 실패가 확인됩니다.

```java
future.get();
```

따라서 다음과 같은 흐름이 발생합니다.

```mermaid
flowchart TD
    A["AsyncItemProcessor"] --> B["FutureTask 생성"]

    B --> C["Worker Thread"]

    C --> D["Delegate ItemProcessor"]

    D --> E["예외 발생"]

    E --> F["Future에 실패 상태 기록"]

    F --> G["AsyncItemWriter"]

    G --> H["Future.get()"]

    H --> I["예외 확인"]

    I --> J["Spring Batch 오류 처리"]
```

여기서 중요한 사실이 있습니다.

**실제 오류는 Processor에서 발생했지만, Spring Batch가 예외를 확인하는 시점은 Writer 단계가 될 수 있습니다.**

이 때문에 기존 동기식 ItemProcessor와 비교했을 때 Listener 및 Skip/Retry 통계에서 차이가 나타날 수 있습니다.

---

### AsyncItemProcessor의 Listener와 통계 처리 문제

Spring Batch는 ItemProcessor의 처리 상태를 추적하기 위해 다양한 통계를 관리합니다.

대표적으로 다음과 같습니다.

```java
StepExecution.getFilterCount();
```

```java
ItemProcessListener.onProcessError();
```

하지만 AsyncItemProcessor를 사용하면 일부 통계나 Listener가 예상과 다르게 동작할 수 있습니다.

그 이유는 Spring Batch가 AsyncItemProcessor의 반환값으로 실제 Item이 아니라 Future를 받기 때문입니다.

예를 들어 실제 Delegate Processor가 다음과 같이 null을 반환한다고 가정하겠습니다.

```java
@Override
public Customer process(Customer item) {

    if (item.getId() == 10) {
        return null;
    }

    return item;
}
```

일반적인 ItemProcessor에서는 null을 반환하면 Filtering으로 처리됩니다.

하지만 AsyncItemProcessor는 실제 Delegate Processor의 실행이 완료되기 전에 Future를 반환할 수 있습니다.

따라서 Spring Batch는 이 시점에서 해당 Item이 Filtering되었는지 알 수 없습니다.

이러한 이유로 `StepExecution.getFilterCount()`에 실제 Filtering 건수가 정확하게 반영되지 않을 수 있습니다.

마찬가지로 실제 Delegate Processor에서 발생한 예외가 AsyncItemWriter의 Future 결과 수집 시점에 확인되므로 ItemProcessListener의 오류 콜백이 일반적인 방식으로 호출되지 않을 수 있습니다.

이는 Spring Batch 공식 AsyncItemProcessor API에서도 명시하는 제약사항입니다.

따라서 비동기 처리에서는 다음 정보를 별도로 모니터링하는 것이 좋습니다.

| 지표 | 설명 |
|---|---|
| Processor 실행 건수 | 실제 Delegate Processor 호출 횟수 |
| Processor 정상 완료 건수 | 비동기 작업 성공 건수 |
| Processor 실패 건수 | Future에 기록된 실패 건수 |
| Filtering 건수 | 실제 null 반환 건수 |
| Writer 저장 건수 | 최종 데이터베이스 저장 건수 |
| 전체 처리 시간 | Step 실행 시간 |

특히 최종 데이터베이스 저장 건수를 함께 확인해야 실제 데이터 누락 여부를 정확하게 판단할 수 있습니다.

---

### AsyncItemProcessor와 트랜잭션

비동기 처리에서 가장 중요한 주제 중 하나가 트랜잭션입니다.

Spring의 일반적인 명령형 트랜잭션은 현재 스레드와 연결된 상태로 관리됩니다.

그런데 AsyncItemProcessor는 실제 Processor를 별도 Worker Thread에서 실행할 수 있습니다.

따라서 **Step 실행 스레드의 Chunk 트랜잭션이 Worker Thread로 자동 전파되는 것은 아닙니다.**

다음 구조를 살펴보겠습니다.

```mermaid
flowchart TD
    A["Step Thread"] --> B["Chunk Transaction 시작"]

    B --> C["ItemReader"]

    C --> D["AsyncItemProcessor"]

    D --> E["Worker Thread"]

    E --> F["Delegate ItemProcessor"]

    F --> G["별도 트랜잭션 컨텍스트"]

    D --> H["Future 반환"]

    H --> I["AsyncItemWriter"]

    I --> J["Delegate ItemWriter"]

    J --> K["Chunk Transaction Commit"]
```

예를 들어 실제 Processor에서 다음과 같은 코드를 실행한다고 가정하겠습니다.

```java
@Transactional
public Customer process(Customer customer) {

    customerRepository.save(customer);

    return customer;
}
```

이 메서드가 Spring의 트랜잭션 프록시를 통해 Worker Thread에서 호출된다면, 해당 Worker Thread에서 별도의 트랜잭션이 시작될 수 있습니다.

반면 Step의 Chunk 트랜잭션과 동일한 트랜잭션에 참여한다고 보장할 수는 없습니다.

이러한 상태에서 다음과 같은 상황이 발생하면 문제가 생길 수 있습니다.

```text
Worker Thread

Processor의 DB 저장 성공
    │
    ▼
별도 트랜잭션 Commit
```

```text
Step Thread

AsyncItemWriter 실행
    │
    ▼
Writer 오류 발생
    │
    ▼
Chunk Transaction Rollback
```

Processor의 별도 트랜잭션에서 이미 Commit한 변경 사항은 Step의 Chunk 트랜잭션이 롤백되더라도 함께 되돌려지지 않을 수 있습니다.

따라서 AsyncItemProcessor 내부에서는 가능하면 외부 부작용이 없는 데이터 변환이나 검증을 수행하는 것이 좋습니다.

데이터베이스 저장은 실제 ItemWriter에서 수행하도록 책임을 분리하면 트랜잭션 구조를 이해하기 쉽습니다.

---

### SimpleAsyncTaskExecutor와 ThreadPoolTaskExecutor의 차이

기존 예제에서는 SimpleAsyncTaskExecutor를 사용하는 경우도 많습니다.

하지만 실제 운영 환경에서는 ThreadPoolTaskExecutor가 더 적합한 경우가 많습니다.

두 구현체의 차이를 살펴보겠습니다.

| 구분 | SimpleAsyncTaskExecutor | ThreadPoolTaskExecutor |
|---|---|---|
| 작업 실행 | 비동기 실행 | 비동기 실행 |
| 스레드 재사용 | 일반적인 스레드 풀 재사용 방식 아님 | 스레드 풀 재사용 |
| 동시성 제한 | 별도 설정 가능 | Pool Size 기반 |
| Queue | 일반적인 ThreadPool 작업 큐와 다름 | Queue Capacity 설정 |
| 운영 제어 | 상대적으로 단순 | 세밀한 설정 가능 |
| 적합한 경우 | 간단한 비동기 작업 | 지속적인 대량 배치 처리 |

SimpleAsyncTaskExecutor를 사용할 경우 작업마다 새로운 플랫폼 스레드를 생성하는 설정에서는 스레드 생성 비용이 증가할 수 있습니다.

반면 ThreadPoolTaskExecutor는 제한된 수의 스레드를 재사용할 수 있습니다.

따라서 대량의 Item을 처리하는 환경에서는 TaskExecutor의 동시 실행 수를 명확하게 제한하는 것이 중요합니다.

---

### Chunk Size와 Thread Pool Size의 관계

AsyncItemProcessor의 성능을 결정하는 중요한 요소는 Chunk Size와 Thread Pool Size입니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
.chunk(20)
```

그리고 Thread Pool Size는 다음과 같습니다.

```java
executor.setCorePoolSize(8);
executor.setMaxPoolSize(8);
```

이 경우 하나의 Chunk에는 20건의 Item이 존재합니다.

하지만 동시에 실행할 수 있는 Worker Thread는 최대 8개입니다.

따라서 모든 Item이 동시에 처리되는 것은 아닙니다.

```text
Chunk Size = 20

Thread Pool Size = 8
```

```text
첫 번째 실행 구간

Item 1 ~ 8
```

```text
두 번째 실행 구간

Item 9 ~ 16
```

```text
세 번째 실행 구간

Item 17 ~ 20
```

반대로 Chunk Size가 5인데 Thread Pool Size를 20으로 설정했다면 어떻게 될까요?

하나의 Chunk에서는 최대 다섯 건의 Processor 작업만 제출됩니다.

따라서 해당 Chunk만 처리하는 상황이라면 20개의 Worker Thread를 모두 활용하지 못할 수 있습니다.

이처럼 Chunk Size와 Thread Pool Size는 함께 고려해야 합니다.

다만 Chunk Size를 지나치게 크게 설정하면 트랜잭션 유지 시간과 메모리 사용량이 증가할 수 있습니다.

따라서 단순히 더 많은 Item을 동시에 제출하기 위해 Chunk Size를 무조건 늘리는 것은 적절하지 않습니다.

---

### 실무에서의 활용

#### 1. CPU Bound 작업과 I/O Bound 작업을 구분하자

AsyncItemProcessor가 효과적인지는 작업 특성에 따라 달라집니다.

CPU 연산이 많은 작업에서는 CPU 코어 수에 따라 성능 향상 폭이 제한됩니다.

반면 외부 API 호출처럼 I/O 대기 시간이 많은 작업에서는 여러 요청을 동시에 실행하여 처리량을 향상시킬 수 있습니다.

따라서 비동기 처리 적용 전에 작업의 병목을 먼저 확인해야 합니다.

#### 2. Processor는 가능한 한 무상태로 설계하자

AsyncItemProcessor는 동일한 Delegate Processor 인스턴스를 여러 Worker Thread에서 동시에 호출할 수 있습니다.

따라서 Processor 내부에 변경 가능한 공유 상태가 존재하면 동시성 문제가 발생할 수 있습니다.

가능하면 입력값을 전달받아 새로운 결과를 반환하는 형태로 구현하는 것이 좋습니다.

#### 3. Reader와 Writer의 역할을 분리하자

AsyncItemProcessor를 사용한다고 Reader와 Writer까지 자동으로 비동기 실행되는 것은 아닙니다.

따라서 Reader가 병목이라면 Processor 병렬화만으로는 성능 향상이 제한될 수 있습니다.

반대로 Writer가 병목이라면 AsyncItemWriter만 적용한다고 저장 성능이 향상되는 것도 아닙니다.

#### 4. TaskExecutor의 기본값을 확인하자

AsyncItemProcessor의 기본 TaskExecutor는 SyncTaskExecutor입니다.

따라서 명시적인 TaskExecutor 설정이 없다면 비동기 처리 효과가 발생하지 않을 수 있습니다.

실제 운영 환경에서는 적절한 ThreadPoolTaskExecutor 등을 설정하는 것이 좋습니다.

#### 5. Thread Pool을 무조건 크게 설정하지 말자

Worker Thread가 많아질수록 외부 시스템의 부하도 증가할 수 있습니다.

특히 외부 API의 Rate Limit이나 데이터베이스 커넥션 제한을 초과하면 오히려 전체 배치 성능이 악화될 수 있습니다.

따라서 실제 처리 자원의 한계를 고려해야 합니다.

#### 6. Future.get()의 대기 시간을 고려하자

AsyncItemWriter는 비동기 결과가 완료될 때까지 기다릴 수 있습니다.

따라서 일부 작업이 매우 오래 걸리면 전체 Chunk 처리가 지연될 수 있습니다.

특히 하나의 Future가 오랫동안 완료되지 않는다면 뒤에 있는 작업들이 이미 완료되었더라도 Writer는 해당 결과를 기다릴 수 있습니다.

#### 7. 비동기 작업의 타임아웃을 설계하자

AsyncItemWriter의 Future.get()은 작업이 완료될 때까지 대기할 수 있습니다.

따라서 외부 API 호출이나 네트워크 작업에서는 적절한 타임아웃을 설정해야 합니다.

다만 Future.get() 호출에 대한 제한 시간을 직접 설정하는 것만으로 전체 배치의 안전한 취소와 복구가 보장되는 것은 아닙니다.

실제 외부 호출의 타임아웃, 작업 취소 및 재처리 정책을 함께 설계해야 합니다.

#### 8. 비동기 처리에서는 예외 발생 위치를 구분하자

실제 오류는 Delegate Processor에서 발생했지만, Spring Batch가 Future 결과를 수집하는 Writer 단계에서 오류를 확인할 수 있습니다.

따라서 기존 동기식 Processor와 Skip/Retry 및 Listener의 동작이 달라질 수 있습니다.

이러한 차이를 고려하여 오류 처리 정책을 검증해야 합니다.

#### 9. 데이터베이스 변경은 트랜잭션 경계를 고려하자

Worker Thread에서 실행되는 Processor는 Step의 Chunk 트랜잭션에 자동으로 참여하지 않습니다.

따라서 Processor에서 데이터베이스 변경을 수행하면 별도의 트랜잭션이 생성될 수 있습니다.

가능하면 Processor에서는 데이터 변환을 수행하고 Writer에서 저장하도록 설계하는 것이 안전합니다.

#### 10. 작업 순서가 항상 동일하다고 가정하지 말자

여러 Worker Thread가 동시에 실행되므로 Processor 작업의 완료 순서는 입력 순서와 달라질 수 있습니다.

AsyncItemWriter는 전달받은 Future의 순서대로 결과를 수집하지만, Processor 내부에서 발생하는 외부 부작용의 실행 순서까지 보장하는 것은 아닙니다.

따라서 순서가 중요한 작업이라면 별도의 순서 보장 전략이 필요합니다.

#### 11. 공유 객체 변경을 피하자

비동기 Processor에서 전달받은 객체를 직접 변경하는 경우 다른 스레드와 상태를 공유하는 문제가 발생할 수 있습니다.

특히 동일한 객체를 여러 작업에서 참조한다면 예상하지 못한 결과가 발생할 수 있습니다.

가능하면 새로운 결과 객체를 생성하는 방식이 적절합니다.

#### 12. 데이터 중복 처리에 대비하자

Retry나 Job 재시작 과정에서 같은 데이터가 다시 처리될 수 있습니다.

따라서 외부 시스템에 요청하거나 데이터베이스에 저장할 때는 멱등성을 고려해야 합니다.

결제, 쿠폰 발급, 포인트 지급처럼 중복 실행이 위험한 작업에서는 특히 중요합니다.

#### 13. 실제 저장 건수를 검증하자

AsyncItemProcessor에서는 일부 FilterCount나 Listener가 예상과 다르게 동작할 수 있습니다.

따라서 StepExecution의 통계만 확인하는 것보다 실제 데이터베이스 저장 건수를 함께 검증하는 것이 좋습니다.

이번 예제에서도 customer_sync와 customer_async 테이블의 저장 건수를 비교하도록 구성했습니다.

#### 14. 성능 비교에서는 동일한 조건을 사용하자

동기식과 비동기식의 성능을 비교할 때는 데이터 수, Chunk Size, 데이터베이스 상태, Processor 로직을 동일하게 유지해야 합니다.

또한 JVM 초기화와 캐시의 영향을 줄이기 위해 여러 번 반복 실행하는 것이 좋습니다.

한 번의 실행 결과만으로 성능 향상 비율을 확정해서는 안 됩니다.

#### 15. 로그 출력 비용을 고려하자

Processor가 실행될 때마다 로그를 출력하면 콘솔 출력 자체가 성능에 영향을 줄 수 있습니다.

특히 대량 데이터 처리에서는 로그 출력이 새로운 병목이 될 수 있습니다.

따라서 성능 측정 시에는 필요한 로그만 남기는 것이 좋습니다.

#### 16. Thread Pool과 데이터베이스 커넥션 풀을 함께 확인하자

Processor 내부에서 데이터베이스 조회를 수행한다면 Worker Thread 수만큼 동시 데이터베이스 요청이 발생할 수 있습니다.

따라서 Thread Pool 크기와 데이터베이스 Connection Pool 크기를 함께 고려해야 합니다.

커넥션 풀이 부족하면 여러 Worker Thread가 동시에 실행되더라도 커넥션을 기다리느라 처리량이 향상되지 않을 수 있습니다.

#### 17. 비동기 처리와 병렬 Chunk 처리를 구분하자

AsyncItemProcessor는 개별 Item의 Processor 작업을 비동기로 실행합니다.

반면 Local Chunking이나 기존 Multi-threaded Step은 Chunk 단위 병렬화와 관련됩니다.

따라서 병목이 발생하는 위치에 따라 적절한 병렬 처리 방식을 선택해야 합니다.

#### 18. Spring Batch 6.x의 기본 Processor 병렬화와 비교하자

Spring Batch 6.x의 새로운 ChunkOrientedStep은 TaskExecutor를 이용하여 개별 ItemProcessor 작업을 병렬화할 수 있습니다.

따라서 단순히 Processor의 병렬 실행만 필요하다면 AsyncItemProcessor 대신 새로운 ChunkOrientedStep의 `taskExecutor()` 기능도 검토할 수 있습니다.

두 방식은 모두 Processor 병렬화에 활용할 수 있지만 내부 구성과 통계 및 오류 처리 방식이 다를 수 있습니다.

---

### AsyncItemProcessor와 Multi-threaded Step의 차이

두 방식 모두 멀티스레드를 사용하지만 내부 처리 단위가 다를 수 있습니다.

| 구분 | AsyncItemProcessor | 기존 Multi-threaded Step |
|---|---|---|
| 병렬화 단위 | 개별 ItemProcessor 작업 | Chunk 처리 작업 |
| 핵심 구현 | AsyncItemProcessor | TaskExecutorRepeatTemplate |
| 실행 주체 | Delegate ItemProcessor | ChunkOrientedTasklet |
| Reader 병렬화 | 일반적으로 없음 | 가능 |
| Writer 병렬화 | 일반적으로 없음 | 가능 |
| 결과 관리 | Future | Repeat 실행 결과 |
| 스레드 안전성 | Delegate Processor 중심 | Reader·Processor·Writer 모두 검토 |
| 대표 사용 | 데이터 가공 병렬화 | Chunk 처리량 향상 |

여기서 기존 Multi-threaded Step은 Spring Batch 5.x의 Chunk 처리 구조를 기준으로 설명한 것입니다.

Spring Batch 6.x에서는 새로운 ChunkOrientedStep이 도입되었으므로 기존 구조와 구분해야 합니다.

---

### AsyncItemProcessor와 Spring Batch 6.x의 taskExecutor() 비교

Spring Batch 6.x에서는 새로운 ChunkOrientedStep의 `taskExecutor()`를 통해 Processor 작업을 병렬로 실행할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```java
return new StepBuilder(
        "parallelProcessorStep",
        jobRepository
)
        .<Customer, Customer>chunk(20)
        .transactionManager(transactionManager)
        .reader(customerReader)
        .processor(customerProcessor)
        .writer(customerWriter)
        .taskExecutor(batchTaskExecutor)
        .build();
```

이 방식에서는 별도의 AsyncItemProcessor와 AsyncItemWriter를 사용하지 않습니다.

| 구분 | AsyncItemProcessor 방식 | ChunkOrientedStep taskExecutor 방식 |
|---|---|---|
| 비동기 처리 구성 | 별도 Processor와 Writer 사용 | Step Builder에서 설정 |
| Processor 출력 | Future<O> | O |
| Future 해제 | AsyncItemWriter | Step 내부 처리 |
| 기존 Processor 재사용 | 가능 | 가능 |
| Writer 구성 | AsyncItemWriter 필요 | 일반 ItemWriter 사용 |
| Filter 및 Listener 처리 | Future 기반 제약 존재 | 별도 구현 구조에 따라 처리 |
| 사용 환경 | 기존 비동기 처리 구조와 호환 | Spring Batch 6.x의 새로운 Chunk 모델 |

따라서 Spring Batch 6.x의 새로운 Chunk 모델을 사용한다면 단순한 Processor 병렬화 요구사항에 대해 `taskExecutor()` 방식을 먼저 검토할 수 있습니다.

반면 기존 AsyncItemProcessor 기반 시스템을 유지하거나 Future 기반 실행을 명시적으로 구성해야 한다면 AsyncItemProcessor와 AsyncItemWriter를 사용할 수 있습니다.

---

### 전체 구조

지금까지 살펴본 내용을 정리하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step as Step Thread
    participant Reader as ItemReader
    participant AsyncProcessor as AsyncItemProcessor
    participant Executor as TaskExecutor
    participant Worker as Worker Thread
    participant Processor as Delegate Processor
    participant AsyncWriter as AsyncItemWriter
    participant Writer as Delegate Writer
    participant DB as Database

    Step->>Reader: read()

    Reader-->>Step: Customer

    Step->>AsyncProcessor: process(Customer)

    AsyncProcessor->>Executor: FutureTask 제출

    Executor->>Worker: FutureTask.run()

    Worker->>Processor: process(Customer)

    AsyncProcessor-->>Step: Future<Customer>

    Processor-->>Worker: 변환된 Customer

    Worker->>Worker: FutureTask 결과 저장

    Step->>AsyncWriter: write(Chunk<Future<Customer>>)

    AsyncWriter->>AsyncWriter: Future.get()

    AsyncWriter->>AsyncWriter: Chunk<Customer> 구성

    AsyncWriter->>Writer: write(Chunk<Customer>)

    Writer->>DB: JDBC Batch INSERT

    DB-->>Writer: 저장 결과

    Writer-->>AsyncWriter: 완료

    AsyncWriter-->>Step: 완료

    Step->>Step: Chunk Commit
```

이 구조에서 가장 중요한 부분은 AsyncItemProcessor의 반환 시점입니다.

AsyncItemProcessor는 실제 Processor 작업의 완료를 기다리는 대신 Future를 반환할 수 있습니다.

따라서 여러 Item의 작업을 동시에 제출할 수 있습니다.

이후 AsyncItemWriter가 Future의 결과를 수집하고 실제 Writer에게 전달합니다.

결국 AsyncItemProcessor와 AsyncItemWriter는 **작업 실행과 결과 수집을 분리하여 ItemProcessor의 병렬 처리를 가능하게 하는 구조**입니다.

---

### 정리

Spring Batch의 AsyncItemProcessor와 AsyncItemWriter는 ItemProcessor의 비동기 처리를 지원하는 구현체입니다.

일반적인 ItemProcessor는 전달받은 Item을 직접 처리하고 결과를 반환합니다.

반면 AsyncItemProcessor는 실제 데이터 처리를 Delegate ItemProcessor에게 위임합니다.

이때 TaskExecutor를 이용하여 별도의 Worker Thread에서 작업을 실행할 수 있습니다.

AsyncItemProcessor는 비동기 작업을 FutureTask로 관리하며, 실제 처리 결과 대신 Future 객체를 반환합니다.

FutureTask는 RunnableFuture 인터페이스를 구현합니다.

RunnableFuture는 Runnable과 Future를 함께 확장하므로 작업 실행과 결과 조회 기능을 모두 제공합니다.

AsyncItemProcessor는 Callable을 이용하여 실제 Delegate ItemProcessor의 process()를 호출합니다.

이 과정에서 작업이 완료되면 결과가 FutureTask에 저장됩니다.

이후 AsyncItemWriter는 전달받은 Future 객체의 결과를 확인합니다.

Future.get()을 호출했을 때 작업이 아직 완료되지 않았다면 완료될 때까지 기다립니다.

결과가 준비되면 실제 Item을 추출하여 Delegate ItemWriter에게 전달합니다.

따라서 AsyncItemWriter는 실제 데이터를 비동기적으로 저장하는 구현체라기보다 **비동기 Processor의 실행 결과를 수집하고 실제 Writer에게 연결하는 구현체**입니다.

이번 예제에서는 Customer 데이터 100건을 대상으로 동기식과 비동기식 처리를 비교했습니다.

동기식 Step은 일반적인 ItemProcessor를 사용했습니다.

비동기식 Step은 AsyncItemProcessor와 AsyncItemWriter를 사용했습니다.

두 Step은 동일한 데이터를 읽고 동일한 변환 로직을 수행하도록 구성했습니다.

각 Item의 처리 시간이 40ms인 상황에서 동기식 Processor의 이론적인 처리 시간은 약 4초입니다.

반면 Worker Thread 8개와 Chunk Size 20을 사용한 비동기식 Processor의 이상적인 처리 시간은 약 600ms로 계산할 수 있습니다.

물론 실제 실행 시간은 TaskExecutor의 작업 제출, Future 결과 수집, 데이터베이스 조회와 저장, 트랜잭션 처리 등의 영향을 받습니다.

따라서 실제 성능 향상 비율은 반드시 측정을 통해 확인해야 합니다.

또한 비동기 처리에서는 몇 가지 주의사항이 존재합니다.

첫 번째는 Delegate Processor의 스레드 안전성입니다.

두 번째는 Worker Thread와 Step 실행 스레드 사이의 트랜잭션 경계입니다.

세 번째는 Future를 통한 예외 전달과 Listener 및 FilterCount의 차이입니다.

네 번째는 Thread Pool과 데이터베이스 Connection Pool의 크기입니다.

다섯 번째는 Retry와 재시작 과정에서 발생할 수 있는 중복 실행 문제입니다.

마지막으로 Spring Batch 6.1에서는 AsyncItemProcessor와 AsyncItemWriter가 spring-batch-core로 이동했습니다.

따라서 기존 버전과 패키지 구성이 다르다는 점을 확인해야 합니다.

또한 새로운 ChunkOrientedStep에서는 taskExecutor()를 이용한 Processor 병렬화도 지원하므로 요구사항에 따라 두 방식을 비교할 필요가 있습니다.

결국 AsyncItemProcessor와 AsyncItemWriter를 안정적으로 사용하기 위해 가장 중요한 것은 **실제 처리 작업을 별도의 스레드로 분리하고 Future를 통해 결과를 수집하는 원리를 이해하면서, 동시성·트랜잭션·예외 처리 및 성능을 함께 설계하는 것**입니다.

#### 한 줄 요약

**Spring Batch의 AsyncItemProcessor는 TaskExecutor와 FutureTask를 이용하여 Delegate ItemProcessor를 비동기적으로 실행하고 Future를 반환하며, AsyncItemWriter는 Future.get()으로 처리 결과를 수집하여 실제 ItemWriter에 위임하는 구조로, 처리량 향상과 함께 스레드 안전성·트랜잭션 및 오류 처리 제약을 반드시 고려해야 합니다.**
