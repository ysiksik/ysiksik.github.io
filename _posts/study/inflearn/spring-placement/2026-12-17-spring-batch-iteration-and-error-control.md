---
layout: post
bigtitle: '스프링 배치'
subtitle: 12. 스프링 배치 반복 및 오류 제어
date: '2026-12-17 00:00:00 +0900'
categories:
- spring-placement
comments: true

---

# 12. 스프링 배치 반복 및 오류 제어

# 12. 스프링 배치 반복 및 오류 제어

* toc
{:toc}

---

## Repeat


### Spring Batch RepeatTemplate의 개념과 내부 동작 및 반복 종료 정책 구현

Spring Batch는 대량의 데이터를 안정적으로 처리하기 위한 배치 프레임워크입니다.

일반적인 배치 애플리케이션에서는 하나의 데이터만 처리하고 종료하는 경우보다 여러 데이터를 반복적으로 읽고, 가공하고, 저장하는 경우가 많습니다.

예를 들어 데이터베이스에 고객 데이터가 10,000건 존재한다고 가정하겠습니다.

이 데이터를 읽어 다른 테이블에 저장하려면 다음과 같은 작업이 필요합니다.

```text
1. 고객 데이터 조회
2. 조회한 데이터 가공
3. 데이터베이스에 저장
4. 다음 데이터 조회
5. 모든 데이터가 처리될 때까지 반복
```

Spring Batch는 이러한 반복 처리를 내부적으로 관리합니다.

개발자는 일반적으로 ItemReader, ItemProcessor, ItemWriter를 구현하고 Chunk Size를 설정하면 됩니다.

```java
return new StepBuilder("customerStep", jobRepository)
        .<Customer, Customer>chunk(100)
        .transactionManager(transactionManager)
        .reader(customerReader)
        .processor(customerProcessor)
        .writer(customerWriter)
        .build();
```

이 코드에서는 Chunk Size를 100으로 설정했습니다.

Spring Batch는 최대 100건의 데이터를 읽어 하나의 Chunk를 구성하고, 데이터를 가공한 후 ItemWriter에 전달합니다.

그런데 여기서 몇 가지 의문이 생깁니다.

Spring Batch는 어떻게 ItemReader를 반복해서 호출할까요?

언제 반복을 종료해야 하는지 어떻게 판단할까요?

반복 중 예외가 발생하면 반드시 작업이 종료될까요?

일정 횟수만 반복하거나 특정 시간이 지나면 반복을 종료하도록 설정할 수 있을까요?

이러한 반복 제어를 이해하는 데 중요한 개념이 바로 **RepeatOperations와 RepeatTemplate**입니다.

Spring Batch는 반복 처리를 추상화하기 위한 인터페이스를 제공하며, 대표적인 구현체로 RepeatTemplate을 제공합니다.

이번에는 RepeatTemplate의 구조와 동작 원리를 살펴보고, 반복을 종료하는 세 가지 주요 요소를 실제 코드로 구현하겠습니다.

---

### 개념

#### Repeat란?

Repeat는 특정 작업을 반복적으로 실행하는 것을 의미합니다.

일반적인 Java에서는 반복 작업을 구현하기 위해 for문이나 while문을 사용합니다.

예를 들어 다음과 같이 작성할 수 있습니다.

```java
for (int i = 0; i < 3; i++) {

    System.out.println("반복 작업 실행");
}
```

실행 결과는 다음과 같습니다.

```text
반복 작업 실행
반복 작업 실행
반복 작업 실행
```

이 코드는 세 번의 반복을 수행합니다.

하지만 실제 배치 시스템에서는 단순히 반복 횟수만 고려하는 것이 아닙니다.

다음과 같은 조건도 필요할 수 있습니다.

| 조건 | 처리 방식 |
|---|---|
| 정해진 횟수만큼 실행 | 100번 실행 후 종료 |
| 데이터가 존재하는 동안 실행 | 더 이상 데이터가 없으면 종료 |
| 일정 시간 동안 실행 | 3초가 지나면 종료 |
| 특정 결과가 나올 때까지 실행 | 완료 상태가 반환되면 종료 |
| 예외가 발생한 경우 | 예외 유형과 발생 횟수에 따라 처리 |
| 여러 종료 조건을 동시에 사용 | 먼저 만족한 조건에 따라 종료 |

이러한 조건을 모두 직접 while문으로 구현할 수도 있습니다.

하지만 반복 조건과 예외 처리, 상태 관리가 복잡해질수록 코드의 유지보수가 어려워질 수 있습니다.

Spring Batch는 이를 해결하기 위해 반복 처리를 추상화했습니다.

반복 실행과 종료 판단을 분리함으로써 개발자가 다양한 종료 정책을 적용할 수 있도록 지원합니다.

---

### 왜 RepeatTemplate을 사용하는가?

#### 반복 실행과 종료 조건을 분리하기 위해

일반적인 반복문을 생각해 보겠습니다.

```java
int count = 0;

while (true) {

    System.out.println("작업 실행");

    count++;

    if (count >= 3) {
        break;
    }
}
```

이 코드에서는 두 가지 책임이 하나의 반복문 안에 존재합니다.

첫 번째는 실제 작업 실행입니다.

두 번째는 반복 종료 조건 판단입니다.

RepeatTemplate은 이 두 가지 책임을 분리합니다.

```mermaid
flowchart TD
    A["RepeatTemplate"] --> B["RepeatCallback"]
    B --> C["비즈니스 로직 실행"]
    C --> D["CompletionPolicy"]
    D --> E{"반복 종료?"}

    E -->|"아니요"| B
    E -->|"예"| F["반복 종료"]
```

RepeatCallback은 반복할 작업을 정의합니다.

CompletionPolicy는 반복을 언제 종료할지 결정합니다.

이를 통해 반복 대상 로직을 수정하지 않고 종료 정책만 변경할 수 있습니다.

예를 들어 동일한 작업을 세 번 반복하도록 설정할 수 있습니다.

```java
RepeatTemplate repeatTemplate = new RepeatTemplate();

repeatTemplate.setCompletionPolicy(
        new SimpleCompletionPolicy(3)
);

repeatTemplate.iterate(context -> {

    System.out.println("반복 작업 실행");

    return RepeatStatus.CONTINUABLE;
});
```

이 코드는 RepeatCallback을 세 번 실행한 후 종료합니다.

종료 조건은 RepeatCallback 내부에 작성하지 않았습니다.

대신 SimpleCompletionPolicy가 반복 횟수를 관리합니다.

이러한 구조는 반복 실행 로직과 반복 제어 로직을 분리한다는 장점이 있습니다.

---

### Spring Batch의 반복 구조

Spring Batch는 Job, Step, Tasklet, Chunk 등의 개념을 통해 배치 작업을 수행합니다.

이때 반복은 크게 두 가지 관점에서 이해할 수 있습니다.

첫 번째는 Step에서 실제 작업을 반복하는 과정입니다.

두 번째는 하나의 Chunk를 구성하기 위해 ItemReader를 반복적으로 호출하는 과정입니다.

전통적인 TaskletStep과 ChunkOrientedTasklet 기반 구현에서는 이러한 반복을 RepeatOperations를 통해 처리합니다.

#### Step의 작업 반복

Tasklet 기반 Step은 Tasklet의 실행 결과에 따라 반복을 계속하거나 종료할 수 있습니다.

```mermaid
flowchart TD
    A["Job"] --> B["Step"]
    B --> C["RepeatOperations"]
    C --> D["Tasklet.execute()"]
    D --> E{"RepeatStatus"}

    E -->|"CONTINUABLE"| D
    E -->|"FINISHED"| F["Step 종료"]
```

Tasklet의 execute()는 RepeatStatus를 반환할 수 있습니다.

CONTINUABLE이면 추가 작업을 수행할 수 있음을 나타냅니다.

FINISHED이면 더 이상 반복할 작업이 없음을 나타냅니다.

다만 Spring Batch의 실제 내부 클래스와 반복 처리 방식은 버전 및 Step 구현체에 따라 달라질 수 있습니다.

따라서 모든 Spring Batch 버전이 동일한 내부 객체 구성으로 반복을 처리한다고 이해해서는 안 됩니다.

#### Chunk 내부의 ItemReader 반복

Chunk 기반 Step에서는 데이터를 정해진 개수만큼 읽어야 합니다.

예를 들어 Chunk Size가 3이라고 가정하겠습니다.

```java
.<String, String>chunk(3)
```

ItemReader는 다음과 같은 데이터를 반환합니다.

```text
read() → item1
read() → item2
read() → item3
```

Spring Batch는 읽은 Item을 모아 하나의 Chunk를 구성합니다.

```text
Chunk<String>

[
    item1,
    item2,
    item3
]
```

이 과정에서도 반복 제어가 필요합니다.

```mermaid
flowchart TD
    A["Chunk 처리 시작"] --> B["ItemReader.read()"]
    B --> C{"데이터 존재?"}

    C -->|"예"| D["Chunk에 Item 추가"]
    D --> E{"Chunk Size 충족?"}

    E -->|"아니요"| B
    E -->|"예"| F["ItemProcessor / ItemWriter"]

    C -->|"아니요"| G["입력 종료 처리"]
```

이처럼 Spring Batch의 반복은 단순히 같은 메서드를 여러 번 호출하는 것보다 더 복잡한 구조를 가집니다.

반복 횟수와 데이터 종료 조건, 예외 발생 여부, 트랜잭션 경계 등을 함께 고려해야 합니다.

---

### RepeatOperations 인터페이스

Spring Batch는 반복 작업을 추상화하기 위해 `RepeatOperations` 인터페이스를 제공합니다.

핵심 메서드는 다음과 같습니다.

```java
public interface RepeatOperations {

    RepeatStatus iterate(RepeatCallback callback)
            throws RepeatException;
}
```

이 인터페이스는 반복할 작업을 RepeatCallback으로 전달받습니다.

`iterate()`는 전달된 RepeatCallback을 반복적으로 실행합니다.

반복 종료 여부는 구현체의 종료 정책에 따라 결정됩니다.

#### RepeatOperations의 역할

RepeatOperations는 반복 작업을 실행하기 위한 추상화입니다.

개발자는 RepeatOperations를 사용하여 반복 실행 기능을 호출할 수 있습니다.

반면 실제 반복을 어떻게 수행할지는 구현체에서 결정합니다.

대표적인 구현체는 RepeatTemplate입니다.

```mermaid
classDiagram
    class RepeatOperations {
        <<interface>>
        +iterate(RepeatCallback) RepeatStatus
    }

    class RepeatTemplate {
        +setCompletionPolicy(CompletionPolicy)
        +setExceptionHandler(ExceptionHandler)
        +iterate(RepeatCallback) RepeatStatus
    }

    RepeatOperations <|.. RepeatTemplate
```

RepeatTemplate은 반복 실행을 위한 기본적인 기능을 제공합니다.

---

### RepeatTemplate

`RepeatTemplate`은 RepeatOperations의 대표적인 구현체입니다.

RepeatCallback을 반복해서 실행하고, 설정된 정책에 따라 반복을 종료합니다.

기본적인 사용 방법은 다음과 같습니다.

```java
RepeatTemplate repeatTemplate = new RepeatTemplate();

repeatTemplate.iterate(context -> {

    System.out.println("작업 실행");

    return RepeatStatus.FINISHED;
});
```

이 코드에서는 RepeatCallback이 FINISHED를 반환합니다.

따라서 정상적으로 한 번 실행한 후 반복이 종료됩니다.

반면 CONTINUABLE을 반환하면 다음 반복을 수행할 수 있습니다.

```java
repeatTemplate.iterate(context -> {

    System.out.println("작업 실행");

    return RepeatStatus.CONTINUABLE;
});
```

다만 이 코드는 별도의 반복 횟수 제한이 없습니다.

따라서 작업이 계속 CONTINUABLE을 반환한다면 반복이 계속될 수 있습니다.

**반복 작업을 구성할 때는 반드시 종료 조건이 존재하도록 설계해야 합니다.**

---

### RepeatCallback

RepeatCallback은 반복적으로 실행할 작업을 정의하는 인터페이스입니다.

핵심 메서드는 다음과 같습니다.

```java
public interface RepeatCallback {

    RepeatStatus doInIteration(RepeatContext context)
            throws Exception;
}
```

`doInIteration()`은 실제 비즈니스 로직을 작성하는 메서드입니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
RepeatTemplate template = new RepeatTemplate();

template.setCompletionPolicy(
        new SimpleCompletionPolicy(3)
);

template.iterate(context -> {

    System.out.println("반복 작업 실행");

    return RepeatStatus.CONTINUABLE;
});
```

이 코드는 doInIteration()을 세 번 실행합니다.

실행 결과는 다음과 같습니다.

```text
반복 작업 실행
반복 작업 실행
반복 작업 실행
```

RepeatCallback은 RepeatStatus를 반환합니다.

이 값은 RepeatTemplate이 다음 작업을 계속 수행할지 판단하는 데 사용됩니다.

---

### RepeatStatus

`RepeatStatus`는 반복 작업의 상태를 나타내는 Enum입니다.

두 가지 값을 제공합니다.

| 값 | 의미 |
|---|---|
| CONTINUABLE | 추가로 수행할 작업이 있음 |
| FINISHED | 더 이상 수행할 반복 작업이 없음 |

#### CONTINUABLE

```java
return RepeatStatus.CONTINUABLE;
```

이 값은 반복 작업을 계속 수행할 수 있다는 의미입니다.

하지만 반드시 무조건 다음 작업을 실행한다는 의미는 아닙니다.

CompletionPolicy가 종료 조건을 만족했다면 CONTINUABLE을 반환하더라도 반복이 종료될 수 있습니다.

#### FINISHED

```java
return RepeatStatus.FINISHED;
```

이 값은 더 이상 반복할 작업이 없다는 의미입니다.

따라서 일반적인 반복 처리에서는 FINISHED를 반환하면 반복이 종료됩니다.

#### 반복 횟수와 RepeatStatus의 관계

다음과 같이 설정했다고 가정하겠습니다.

```java
RepeatTemplate template = new RepeatTemplate();

template.setCompletionPolicy(
        new SimpleCompletionPolicy(10)
);
```

최대 반복 횟수는 10입니다.

하지만 RepeatCallback이 첫 번째 실행에서 FINISHED를 반환하면 실제 반복은 한 번만 수행됩니다.

```java
template.iterate(context -> {

    System.out.println("실행");

    return RepeatStatus.FINISHED;
});
```

실행 결과는 다음과 같습니다.

```text
실행
```

이처럼 RepeatStatus와 CompletionPolicy는 함께 반복 종료 여부를 결정합니다.

---

### RepeatContext

RepeatCallback의 doInIteration()은 RepeatContext를 전달받습니다.

```java
RepeatStatus doInIteration(RepeatContext context)
```

RepeatContext는 현재 반복 작업과 관련된 정보를 관리하는 객체입니다.

반복 실행 중 일시적으로 사용할 데이터를 저장할 수 있습니다.

대표적으로 Key-Value 형태의 속성을 저장할 수 있습니다.

```java
context.setAttribute("count", 1);
```

저장한 값은 다음과 같이 조회할 수 있습니다.

```java
Object count = context.getAttribute("count");
```

#### RepeatContext를 활용한 카운터

다음 예제를 살펴보겠습니다.

```java
RepeatTemplate template = new RepeatTemplate();

template.setCompletionPolicy(
        new SimpleCompletionPolicy(3)
);

template.iterate(context -> {

    Integer previous =
            (Integer) context.getAttribute("count");

    int current =
            previous == null ? 1 : previous + 1;

    context.setAttribute("count", current);

    System.out.println(
            "현재 반복 횟수: " + current
    );

    return RepeatStatus.CONTINUABLE;
});
```

실행 결과는 다음과 같습니다.

```text
현재 반복 횟수: 1
현재 반복 횟수: 2
현재 반복 횟수: 3
```

RepeatContext는 동일한 iterate() 실행 과정에서 반복 간 상태를 공유하는 데 사용할 수 있습니다.

#### RepeatContext와 ExecutionContext의 차이

여기서 반드시 알아야 할 점이 있습니다.

**RepeatContext와 ExecutionContext는 서로 다른 개념입니다.**

| 구분 | RepeatContext | ExecutionContext |
|---|---|---|
| 주요 목적 | 반복 중 임시 상태 관리 | 배치 실행 상태 관리 |
| 사용 범위 | RepeatOperations 실행 | JobExecution 또는 StepExecution |
| 데이터 저장 | 일시적인 메모리 상태 | JobRepository를 통한 영속화 가능 |
| 재시작 지원 | 직접 제공하지 않음 | 지원 |
| 대표 활용 | 반복 카운터, 임시 속성 | Reader 위치, 재시작 상태 |

RepeatContext는 iterate() 실행이 끝나면 해당 반복 범위의 상태도 종료됩니다.

따라서 RepeatContext에 저장한 데이터를 Job 재시작 시 자동으로 복원할 수 있다고 이해해서는 안 됩니다.

배치 재시작에 필요한 데이터는 ExecutionContext를 사용하는 것이 적절합니다.

---

### 반복 종료를 결정하는 세 가지 요소

RepeatTemplate의 반복 종료를 이해할 때 중요한 구성 요소는 다음 세 가지입니다.

| 구성 요소 | 역할 |
|---|---|
| RepeatStatus | 작업 자체의 계속 실행 여부 표현 |
| CompletionPolicy | 정상적인 반복 종료 조건 판단 |
| ExceptionHandler | 예외 발생 시 전파 여부 판단 |

세 가지 요소는 모두 반복 실행에 영향을 주지만 역할이 서로 다릅니다.

#### RepeatStatus

작업이 추가 실행을 필요로 하는지 나타냅니다.

#### CompletionPolicy

반복 횟수나 시간 등의 종료 조건을 관리합니다.

#### ExceptionHandler

반복 중 예외가 발생했을 때 해당 예외를 다시 던질지 결정합니다.

전체 흐름을 단순화하면 다음과 같습니다.

```mermaid
flowchart TD
    A["RepeatTemplate.iterate()"] --> B["RepeatCallback.doInIteration()"]

    B --> C{"예외 발생?"}

    C -->|"예"| D["ExceptionHandler"]
    D --> E{"예외 전파?"}

    E -->|"예"| F["예외로 반복 종료"]
    E -->|"아니요"| G["CompletionPolicy 확인"]

    C -->|"아니요"| G

    G --> H{"종료 조건 만족?"}

    H -->|"예"| I["정상 종료"]

    H -->|"아니요"| J{"RepeatStatus"}

    J -->|"FINISHED"| I
    J -->|"CONTINUABLE"| B
```

이 그림은 주요 판단 요소의 관계를 설명하기 위한 개념도입니다.

실제 RepeatTemplate의 내부 구현에서는 예외를 누적하거나 종료 정책을 확인하는 순서 등이 조금 더 복잡하게 처리됩니다.

특히 예외를 처리하는 경우에는 CompletionPolicy의 동작과 ExceptionHandler의 동작을 함께 고려해야 합니다.

---

### CompletionPolicy

`CompletionPolicy`는 반복을 정상적으로 종료할 조건을 정의하는 인터페이스입니다.

RepeatTemplate은 CompletionPolicy를 이용하여 반복을 언제 종료할지 판단합니다.

CompletionPolicy는 반복 횟수나 실행 시간 등의 조건을 관리할 수 있습니다.

핵심 메서드는 다음과 같습니다.

```java
boolean isComplete(
        RepeatContext context,
        RepeatStatus result
);
```

```java
boolean isComplete(
        RepeatContext context
);
```

이 두 메서드의 차이를 이해하는 것이 중요합니다.

#### isComplete(RepeatContext, RepeatStatus)

```java
boolean isComplete(
        RepeatContext context,
        RepeatStatus result
);
```

가장 최근 RepeatCallback의 실행 결과를 이용하여 반복 종료 여부를 판단합니다.

따라서 RepeatStatus를 기준으로 종료 여부를 판단하는 정책을 구성할 수 있습니다.

#### isComplete(RepeatContext)

```java
boolean isComplete(
        RepeatContext context
);
```

현재 반복 상태만으로 종료 조건을 확인할 수 있습니다.

대표적으로 반복 횟수나 경과 시간 등을 확인할 수 있습니다.

#### CompletionPolicy의 주요 메서드

CompletionPolicy는 종료 여부를 확인하는 메서드 외에도 다음 메서드를 제공합니다.

| 메서드 | 역할 |
|---|---|
| start() | 새로운 반복 Context 생성 |
| update() | 반복 상태 갱신 |
| isComplete(context) | 현재 상태로 종료 여부 확인 |
| isComplete(context, result) | 최근 실행 결과까지 고려하여 종료 여부 확인 |

이러한 구조를 통해 각 CompletionPolicy 구현체는 자신의 종료 조건을 독립적으로 관리할 수 있습니다.

---

### SimpleCompletionPolicy

`SimpleCompletionPolicy`는 정해진 횟수만큼 반복한 후 종료하는 정책입니다.

대표적인 사용 방법은 다음과 같습니다.

```java
RepeatTemplate template = new RepeatTemplate();

template.setCompletionPolicy(
        new SimpleCompletionPolicy(3)
);
```

여기서는 최대 반복 횟수를 3으로 설정했습니다.

이제 다음 코드를 실행하겠습니다.

```java
AtomicInteger count = new AtomicInteger();

template.iterate(context -> {

    int current = count.incrementAndGet();

    System.out.println(
            "반복 횟수: " + current
    );

    return RepeatStatus.CONTINUABLE;
});
```

실행 결과는 다음과 같습니다.

```text
반복 횟수: 1
반복 횟수: 2
반복 횟수: 3
```

총 세 번 실행됩니다.

#### 내부 동작

SimpleCompletionPolicy는 반복이 진행될 때마다 내부 카운터를 갱신합니다.

그리고 설정한 제한 횟수에 도달하면 반복이 완료되었다고 판단합니다.

예를 들어 다음과 같습니다.

| 현재 반복 횟수 | 제한 횟수 | 종료 여부 |
|---:|---:|---|
| 1 | 3 | 계속 |
| 2 | 3 | 계속 |
| 3 | 3 | 종료 |

**반복 횟수가 3을 초과한 다음에 종료되는 것이 아니라, 세 번째 반복을 완료하면 종료됩니다.**

따라서 `new SimpleCompletionPolicy(3)`은 일반적인 상황에서 RepeatCallback을 정확히 세 번 실행하도록 제한합니다.

다만 RepeatCallback이 먼저 FINISHED를 반환하거나 예외가 발생한다면 세 번보다 적게 실행될 수도 있습니다.

---

### TimeoutTerminationPolicy

`TimeoutTerminationPolicy`는 일정 시간이 경과하면 반복을 종료하는 정책입니다.

예를 들어 반복 작업을 최대 3초 동안 수행하고 싶다고 가정하겠습니다.

다음과 같이 설정할 수 있습니다.

```java
RepeatTemplate template = new RepeatTemplate();

template.setCompletionPolicy(
        new TimeoutTerminationPolicy(3000)
);
```

생성자에 전달한 값의 단위는 밀리초입니다.

```text
3000ms = 3초
```

이후 RepeatCallback을 실행합니다.

```java
template.iterate(context -> {

    System.out.println("반복 작업 실행");

    return RepeatStatus.CONTINUABLE;
});
```

RepeatTemplate은 반복 시작 이후 경과 시간을 확인합니다.

설정된 시간이 지나면 종료 조건을 만족했다고 판단합니다.

#### TimeoutTerminationPolicy의 동작

```mermaid
flowchart TD
    A["반복 시작"] --> B["시작 시간 기록"]

    B --> C["RepeatCallback 실행"]

    C --> D["경과 시간 확인"]

    D --> E{"3초 경과?"}

    E -->|"아니요"| C
    E -->|"예"| F["반복 종료"]
```

여기서 중요한 점이 있습니다.

**TimeoutTerminationPolicy는 실행 중인 작업을 강제로 중단하는 타임아웃 기능이 아닙니다.**

예를 들어 RepeatCallback 하나가 10초 동안 블로킹되었다고 가정하겠습니다.

TimeoutTerminationPolicy를 3초로 설정했더라도 실행 중인 콜백을 정확히 3초 시점에 강제로 중단하는 것은 아닙니다.

일반적으로 콜백 실행 결과가 반환되고 종료 조건을 확인하는 시점에 반복을 종료할 수 있습니다.

따라서 TimeoutTerminationPolicy는 반복을 정상적으로 종료하기 위한 정책에 가깝습니다.

#### 실제 작업 타임아웃과의 차이

| 구분 | TimeoutTerminationPolicy | 트랜잭션 타임아웃 |
|---|---|---|
| 목적 | 반복 종료 시점 제어 | 트랜잭션 실행 시간 제한 |
| 대상 | RepeatTemplate | 데이터베이스 트랜잭션 |
| 시간 초과 | 정상적인 반복 종료 가능 | 예외 및 롤백 가능 |
| 실행 중 작업 강제 중단 | 일반적으로 제공하지 않음 | 트랜잭션 관리자 및 DB 동작에 의존 |

따라서 외부 API 요청이나 데이터베이스 작업에 대한 실제 타임아웃이 필요하다면 해당 클라이언트 및 트랜잭션 계층에서도 별도의 타임아웃을 설정해야 합니다.

---

### CompositeCompletionPolicy

실무에서는 반복 횟수와 실행 시간을 함께 제한해야 하는 경우가 있습니다.

예를 들어 다음과 같은 요구사항이 있다고 가정하겠습니다.

**최대 100번 반복하되, 3초가 경과하면 즉시 다음 반복을 진행하지 않고 종료한다.**

이러한 요구사항에서는 두 가지 종료 조건을 함께 적용해야 합니다.

첫 번째는 반복 횟수입니다.

```java
new SimpleCompletionPolicy(100)
```

두 번째는 경과 시간입니다.

```java
new TimeoutTerminationPolicy(3000)
```

그런데 RepeatTemplate에 setCompletionPolicy()를 두 번 호출하면 어떻게 될까요?

```java
template.setCompletionPolicy(
        new SimpleCompletionPolicy(100)
);

template.setCompletionPolicy(
        new TimeoutTerminationPolicy(3000)
);
```

이 방식은 두 정책을 동시에 적용하는 것이 아닙니다.

마지막에 설정한 CompletionPolicy가 기존 설정을 대체합니다.

따라서 이 경우 TimeoutTerminationPolicy만 적용됩니다.

두 정책을 함께 적용하려면 `CompositeCompletionPolicy`를 사용해야 합니다.

#### CompositeCompletionPolicy 설정

```java
CompletionPolicy countPolicy =
        new SimpleCompletionPolicy(100);

CompletionPolicy timeoutPolicy =
        new TimeoutTerminationPolicy(3000);

CompositeCompletionPolicy compositePolicy =
        new CompositeCompletionPolicy();

compositePolicy.setPolicies(
        new CompletionPolicy[] {
                countPolicy,
                timeoutPolicy
        }
);

RepeatTemplate template = new RepeatTemplate();

template.setCompletionPolicy(compositePolicy);
```

이제 두 정책을 함께 사용할 수 있습니다.

#### 종료 조건

CompositeCompletionPolicy는 등록된 정책 중 하나라도 완료 조건을 만족하면 반복을 종료합니다.

즉, OR 조건입니다.

```text
반복 횟수 >= 100

OR

경과 시간 >= 3초
```

둘 중 하나라도 만족하면 종료됩니다.

```mermaid
flowchart TD
    A["RepeatCallback 실행"] --> B["CompositeCompletionPolicy"]

    B --> C["SimpleCompletionPolicy"]
    B --> D["TimeoutTerminationPolicy"]

    C --> E{"100회 도달?"}
    D --> F{"3초 경과?"}

    E -->|"예"| G["반복 종료"]
    F -->|"예"| G

    E -->|"아니요"| H["다른 종료 조건 확인"]
    F -->|"아니요"| H

    H --> I["종료 조건 미충족 시 계속 반복"]
```

이 방식은 다음과 같은 상황에서 유용합니다.

| 상황 | 적용 가능한 종료 조건 |
|---|---|
| 정해진 처리량 제한 | 최대 반복 횟수 |
| 작업 시간 제한 | 최대 실행 시간 |
| API 호출 제한 | 최대 호출 횟수와 실행 시간 |
| 데이터 수집 | 최대 수집 건수와 수집 시간 |
| 대량 데이터 처리 | 최대 처리 건수와 허용 시간 |

---

### CountingCompletionPolicy

`CountingCompletionPolicy` 역시 카운트 기반 종료 정책을 구현하는 데 사용됩니다.

일정한 이벤트의 발생 횟수를 계산하여 제한 조건을 만족하면 반복을 종료할 수 있습니다.

SimpleCompletionPolicy가 고정된 횟수의 반복에 집중한다면, CountingCompletionPolicy는 카운트 기반 종료 정책을 확장하기 위한 기반으로 이해할 수 있습니다.

이러한 정책은 다음과 같은 상황에서 활용할 수 있습니다.

```text
처리한 데이터 개수

반복 실행 횟수

특정 이벤트 발생 횟수
```

다만 일반적인 고정 횟수 반복에서는 SimpleCompletionPolicy만으로 충분한 경우가 많습니다.

복잡한 종료 조건이 필요한 경우에는 CountingCompletionPolicy를 확장하거나 직접 CompletionPolicy를 구현하는 방법을 고려할 수 있습니다.

---

### ExceptionHandler

지금까지는 정상적인 반복 종료 조건을 살펴봤습니다.

이번에는 반복 중 예외가 발생했을 때의 동작을 살펴보겠습니다.

RepeatTemplate은 RepeatCallback에서 예외가 발생하면 ExceptionHandler를 이용하여 해당 예외를 처리할 수 있습니다.

ExceptionHandler는 다음과 같은 인터페이스입니다.

```java
public interface ExceptionHandler {

    void handleException(
            RepeatContext context,
            Throwable throwable
    ) throws Throwable;
}
```

핵심 메서드는 `handleException()`입니다.

이 메서드는 발생한 예외를 전달받습니다.

그리고 예외를 다시 던질지 결정합니다.

#### 예외를 다시 던지는 경우

예외를 다시 던지면 RepeatTemplate의 반복 실행이 비정상적으로 종료될 수 있습니다.

```text
RepeatCallback
    │
    ▼
예외 발생
    │
    ▼
ExceptionHandler
    │
    ▼
예외 재전파
    │
    ▼
반복 실패
```

#### 예외를 다시 던지지 않는 경우

ExceptionHandler가 예외를 전파하지 않으면 반복을 계속 진행할 수 있습니다.

하지만 **예외를 무시하도록 설정했다고 해서 반드시 다음 반복이 실행되는 것은 아닙니다.**

CompletionPolicy가 예외 발생 결과를 완료 조건으로 판단한다면 반복이 종료될 수 있기 때문입니다.

따라서 예외 처리 정책과 완료 정책을 함께 확인해야 합니다.

---

### SimpleLimitExceptionHandler

`SimpleLimitExceptionHandler`는 특정 유형의 예외가 발생한 횟수를 계산하고, 제한 횟수를 초과하면 예외를 다시 던지는 구현체입니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
SimpleLimitExceptionHandler handler =
        new SimpleLimitExceptionHandler(3);
```

이 설정은 지정된 예외의 허용 횟수를 3으로 제한하는 의도입니다.

예를 들어 동일한 유형의 예외가 반복해서 발생한다고 가정하겠습니다.

| 예외 발생 횟수 | 처리 |
|---:|---|
| 1 | 허용 |
| 2 | 허용 |
| 3 | 허용 |
| 4 | 제한 초과로 예외 전파 |

제한값을 초과하면 예외가 전파됩니다.

단, 이 결과는 해당 예외가 처리 대상으로 등록되어 있고, ExceptionHandler가 정상적으로 초기화되었으며, CompletionPolicy가 그 전에 반복을 종료하지 않는다는 전제에서 이해해야 합니다.

#### 주요 설정

SimpleLimitExceptionHandler는 다음과 같은 설정을 제공합니다.

| API | 역할 |
|---|---|
| setLimit() | 허용할 예외 발생 횟수 |
| setExceptionClasses() | 카운트할 예외 유형 |
| setFatalExceptionClasses() | 발생 즉시 전파할 예외 유형 |
| setUseParent() | 상위 RepeatContext의 카운터 공유 여부 |
| afterPropertiesSet() | 내부 처리 전략 초기화 |

이 중 `afterPropertiesSet()`이 중요합니다.

SimpleLimitExceptionHandler는 Spring의 InitializingBean을 구현합니다.

따라서 Spring Bean으로 등록하면 컨테이너가 초기화 과정에서 afterPropertiesSet()을 호출합니다.

하지만 일반 Java 객체로 직접 생성해 사용하는 경우에는 필요한 초기화가 수행되었는지 확인해야 합니다.

#### Spring Bean으로 등록하기

다음과 같이 Bean으로 생성할 수 있습니다.

```java
@Bean
public SimpleLimitExceptionHandler repeatExceptionHandler() {

    SimpleLimitExceptionHandler handler =
            new SimpleLimitExceptionHandler(3);

    handler.setExceptionClasses(
            List.of(IllegalStateException.class)
    );

    return handler;
}
```

이렇게 하면 Spring 컨테이너가 Bean 생명주기를 관리합니다.

따라서 InitializingBean의 초기화 메서드도 실행됩니다.

#### 반복마다 새로운 Handler를 생성하면 발생할 수 있는 문제

다음과 같은 코드는 주의해야 합니다.

```java
public void process() {

    SimpleLimitExceptionHandler handler =
            new SimpleLimitExceptionHandler(3);

    // 별도의 초기화 없이 사용
}
```

이 객체는 일반적인 Java 객체 생성 방식으로 만들어집니다.

따라서 Spring 컨테이너가 자동으로 afterPropertiesSet()을 실행해 주지 않습니다.

또한 처리할 때마다 새로운 객체를 생성한다면 기존 설정과 상태 관리가 의도대로 유지되는지 확인하기 어려워질 수 있습니다.

중요한 점은 **예외 발생 횟수 자체는 RepeatContext를 통해 관리될 수 있으며, Handler 객체를 Singleton으로 만든다고 해서 모든 반복 실행에서 카운터가 무조건 누적되는 것은 아니라는 사실**입니다.

객체 초기화와 반복 범위별 상태 관리는 구분해서 이해해야 합니다.

---

### ExceptionHandler의 예외 카운트 범위

SimpleLimitExceptionHandler는 RepeatContext를 이용하여 예외 발생 횟수를 관리할 수 있습니다.

그런데 Spring Batch에는 중첩된 반복 구조가 존재할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
상위 반복
    │
    ├── 하위 반복 1
    │
    ├── 하위 반복 2
    │
    └── 하위 반복 3
```

기본적으로 예외 횟수는 현재 RepeatContext를 기준으로 관리됩니다.

따라서 서로 다른 하위 반복의 예외 횟수가 항상 공유되는 것은 아닙니다.

이때 다음 설정을 사용할 수 있습니다.

```java
handler.setUseParent(true);
```

이 설정은 중첩 반복에서 상위 Context를 이용해 예외 카운터를 공유하도록 하는 데 사용됩니다.

예를 들어 여러 Chunk에 걸쳐 동일한 예외 유형의 발생 횟수를 관리해야 한다면 이러한 기능을 검토할 수 있습니다.

다만 실제 Batch의 Skip 또는 Retry 정책을 구현하려는 목적이라면 RepeatTemplate의 ExceptionHandler를 직접 사용하는 것보다 Spring Batch의 Fault Tolerance 기능을 사용하는 것이 더 적절할 수 있습니다.

---

### ExceptionHandler와 Retry의 차이

여기서 반드시 구분해야 하는 개념이 있습니다.

**ExceptionHandler가 예외를 무시한다고 해서 실패한 작업을 자동으로 재시도하는 것은 아닙니다.**

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
repeatTemplate.iterate(context -> {

    callExternalApi();

    return RepeatStatus.CONTINUABLE;
});
```

외부 API 호출 과정에서 예외가 발생했다고 가정하겠습니다.

ExceptionHandler가 해당 예외를 전파하지 않도록 설정할 수 있습니다.

하지만 이것이 곧 실패한 API 요청을 동일한 조건으로 다시 실행한다는 의미는 아닙니다.

RepeatTemplate은 다음 반복을 실행할 수 있지만, 그 동작은 반복 종료 정책과 Callback 구현에 따라 달라집니다.

반면 Retry는 실패한 작업을 다시 수행하기 위한 별도의 개념입니다.

| 구분 | Repeat | Retry |
|---|---|---|
| 주요 목적 | 작업을 반복적으로 실행 | 실패한 작업을 재시도 |
| 반복 원인 | 작업이나 정책에 따른 반복 | 예외 또는 실패 |
| 주요 조건 | RepeatStatus, CompletionPolicy | RetryPolicy |
| 대표 구현 | RepeatTemplate | RetryTemplate 및 Spring Batch Retry 기능 |
| 예외 처리 | ExceptionHandler | RetryPolicy, 예외 분류 등 |
| 활용 | 반복 작업 제어 | 일시적 오류 복구 |

따라서 반복 실행과 장애 복구를 동일한 개념으로 이해해서는 안 됩니다.

---

### LogOrRethrowExceptionHandler

Spring Batch는 예외를 로그로 남기거나 다시 던지는 방식의 ExceptionHandler도 제공합니다.

대표적인 구현체가 `LogOrRethrowExceptionHandler`입니다.

이 구현체는 설정된 조건에 따라 예외를 로그로 기록하거나 다시 전파하는 데 사용할 수 있습니다.

이러한 구조는 반복 중 발생한 예외를 어떻게 처리할지 결정하는 데 도움이 됩니다.

다만 예외를 로그로만 남기는 정책을 사용할 때는 주의해야 합니다.

실제로 실패한 작업이 있는데도 예외를 무조건 무시한다면 배치 실행 결과가 정상으로 보일 수 있기 때문입니다.

따라서 중요한 비즈니스 작업에서는 예외를 무시하는 이유와 데이터 정합성에 미치는 영향을 명확하게 검토해야 합니다.

---

### 예제: RepeatTemplate을 ItemProcessor에서 사용하기

이제 실제 Spring Batch Job을 구성하겠습니다.

이번에는 ItemReader가 문자열 세 개를 반환하도록 구현합니다.

그리고 ItemProcessor에서 RepeatTemplate을 실행합니다.

RepeatTemplate은 각 Item에 대해 동일한 작업을 세 번 반복하도록 설정합니다.

마지막으로 ItemWriter에서 최종 결과를 출력합니다.

#### 구현 요구사항

| 구성 요소 | 역할 |
|---|---|
| ItemReader | item1, item2, item3 반환 |
| ItemProcessor | RepeatTemplate으로 작업 반복 |
| RepeatTemplate | SimpleCompletionPolicy(3) 적용 |
| ItemWriter | 최종 처리 결과 출력 |
| Chunk Size | 3 |

이번 예제에서 중요한 점은 **ItemProcessor가 호출될 때마다 RepeatTemplate이 세 번 반복 실행된다는 것**입니다.

따라서 ItemProcessor가 세 개의 Item을 처리한다면 RepeatCallback은 총 아홉 번 실행됩니다.

---

### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       │
     │       └── config
     │           └── RepeatBatchConfig.java
     │
     └── resources
         └── application.yml
```

이번 예제에서는 별도의 도메인 클래스 없이 String 타입의 Item을 사용하겠습니다.

---

### 2. Gradle 설정

Spring Boot 4.x 및 Spring Batch 6.x 환경을 기준으로 다음 의존성을 사용하겠습니다.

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

Spring Batch의 Repeat 관련 클래스는 별도의 라이브러리를 추가하지 않고 Spring Batch 의존성을 통해 사용할 수 있습니다.

---

### 3. RepeatTemplate Bean 생성

먼저 RepeatTemplate을 생성하겠습니다.

```java
@Bean
public RepeatTemplate repeatTemplate() {

    RepeatTemplate template = new RepeatTemplate();

    template.setCompletionPolicy(
            new SimpleCompletionPolicy(3)
    );

    return template;
}
```

여기서는 SimpleCompletionPolicy를 사용했습니다.

따라서 RepeatCallback을 최대 세 번 실행합니다.

```text
RepeatCallback 1회

RepeatCallback 2회

RepeatCallback 3회

반복 종료
```

RepeatTemplate은 매번 iterate()를 실행할 때 새로운 반복 Context를 구성합니다.

따라서 같은 RepeatTemplate을 사용하더라도 일반적인 경우 각 iterate() 호출은 별도의 반복 범위를 가집니다.

---

### 4. ItemReader 생성

ItemReader에서는 문자열 세 개를 반환하겠습니다.

```java
@Bean
@StepScope
public ItemReader<String> itemReader() {

    return new ListItemReader<>(
            List.of(
                    "item1",
                    "item2",
                    "item3"
            )
    );
}
```

Reader의 반환값은 다음과 같습니다.

```text
item1

item2

item3

null
```

마지막에 null을 반환하여 데이터 읽기가 종료되었음을 알립니다.

`@StepScope`를 적용하여 Step 실행마다 Reader를 새롭게 생성하도록 하겠습니다.

다만 ListItemReader는 읽기 위치를 ExecutionContext에 저장하는 구현체가 아닙니다.

따라서 정확한 재시작 위치 복원이 중요한 배치에서는 별도의 재시작 가능한 Reader를 사용해야 합니다.

---

### 5. ItemProcessor 생성

이번 예제의 핵심입니다.

ItemProcessor 내부에서 RepeatTemplate을 실행하겠습니다.

```java
@Bean
public ItemProcessor<String, String> itemProcessor(
        RepeatTemplate repeatTemplate
) {

    return item -> {

        repeatTemplate.iterate(context -> {

            System.out.println(
                    "RepeatTemplate 실행: " + item
            );

            return RepeatStatus.CONTINUABLE;
        });

        return item.toUpperCase(Locale.ROOT);
    };
}
```

ItemProcessor는 Item 하나를 전달받습니다.

그리고 RepeatTemplate의 iterate()를 호출합니다.

RepeatCallback에서는 현재 Item을 출력합니다.

```java
System.out.println(
        "RepeatTemplate 실행: " + item
);
```

마지막에는 CONTINUABLE을 반환합니다.

```java
return RepeatStatus.CONTINUABLE;
```

하지만 SimpleCompletionPolicy(3)가 적용되어 있기 때문에 반복은 세 번만 수행됩니다.

반복이 종료되면 ItemProcessor는 Item을 대문자로 변환하여 반환합니다.

```java
return item.toUpperCase(Locale.ROOT);
```

따라서 첫 번째 Item의 처리 흐름은 다음과 같습니다.

```text
item1
    │
    ▼
RepeatTemplate
    │
    ├── item1 출력
    ├── item1 출력
    └── item1 출력
    │
    ▼
ITEM1 반환
```

두 번째 Item도 동일하게 세 번 실행됩니다.

세 번째 Item 역시 동일합니다.

---

### 6. ItemWriter 생성

ItemWriter는 최종적으로 전달받은 결과를 출력합니다.

```java
@Bean
public ItemWriter<String> itemWriter() {

    return chunk -> {

        for (String item : chunk) {

            System.out.println(
                    "Writer 처리 결과: " + item
            );
        }
    };
}
```

ItemProcessor는 각각의 Item을 대문자로 변환합니다.

따라서 Writer에는 다음 데이터가 전달됩니다.

```text
ITEM1

ITEM2

ITEM3
```

---

### 7. Job과 Step 전체 구성

이제 모든 구성을 연결하겠습니다.

```java
package com.example.batch.config;

import java.util.List;
import java.util.Locale;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.support.ListItemReader;

import org.springframework.batch.infrastructure.repeat.RepeatStatus;

import org.springframework.batch.infrastructure.repeat.policy.SimpleCompletionPolicy;

import org.springframework.batch.infrastructure.repeat.support.RepeatTemplate;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class RepeatBatchConfig {

    @Bean
    public Job repeatJob(
            JobRepository jobRepository,
            Step repeatStep
    ) {

        return new JobBuilder(
                "repeatJob",
                jobRepository
        )
                .start(repeatStep)
                .build();
    }

    @Bean
    public Step repeatStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> itemReader,
            ItemProcessor<String, String> itemProcessor,
            ItemWriter<String> itemWriter
    ) {

        return new StepBuilder(
                "repeatStep",
                jobRepository
        )
                .<String, String>chunk(3)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .build();
    }

    @Bean
    public RepeatTemplate repeatTemplate() {

        RepeatTemplate template = new RepeatTemplate();

        template.setCompletionPolicy(
                new SimpleCompletionPolicy(3)
        );

        return template;
    }

    @Bean
    @StepScope
    public ItemReader<String> itemReader() {

        return new ListItemReader<>(
                List.of(
                        "item1",
                        "item2",
                        "item3"
                )
        );
    }

    @Bean
    public ItemProcessor<String, String> itemProcessor(
            RepeatTemplate repeatTemplate
    ) {

        return item -> {

            repeatTemplate.iterate(context -> {

                System.out.println(
                        "RepeatTemplate 실행: " + item
                );

                return RepeatStatus.CONTINUABLE;
            });

            return item.toUpperCase(Locale.ROOT);
        };
    }

    @Bean
    public ItemWriter<String> itemWriter() {

        return chunk -> {

            for (String item : chunk) {

                System.out.println(
                        "Writer 처리 결과: " + item
                );
            }
        };
    }
}
```

여기서 중요한 부분을 살펴보겠습니다.

Step의 Chunk Size는 3입니다.

```java
.<String, String>chunk(3)
```

ItemProcessor 내부의 RepeatTemplate도 세 번 반복하도록 설정했습니다.

```java
new SimpleCompletionPolicy(3)
```

하지만 이 두 값은 서로 다른 의미입니다.

**Chunk Size는 Spring Batch가 하나의 Chunk에서 처리할 Item 수를 의미합니다.**

**SimpleCompletionPolicy의 3은 RepeatTemplate의 한 번의 iterate() 실행에서 허용할 반복 횟수를 의미합니다.**

따라서 두 설정을 혼동해서는 안 됩니다.

---

### 8. Spring Boot 설정

`application.yml`을 작성하겠습니다.

```yaml
spring:
  application:
    name: spring-batch-repeat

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
```

이번 예제에서는 실제 비즈니스 데이터를 데이터베이스에 저장하지 않습니다.

H2는 Spring Batch의 JobRepository가 실행 정보를 저장하기 위해 사용합니다.

---

### 9. Spring Boot 실행 클래스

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

이 명령은 Spring Boot 애플리케이션을 실행합니다.

Spring Batch Job이 시작되면 Reader, Processor, Writer가 순서대로 실행됩니다.

---

### 10. 실행 결과

예상되는 출력은 다음과 같습니다.

```text
RepeatTemplate 실행: item1
RepeatTemplate 실행: item1
RepeatTemplate 실행: item1

RepeatTemplate 실행: item2
RepeatTemplate 실행: item2
RepeatTemplate 실행: item2

RepeatTemplate 실행: item3
RepeatTemplate 실행: item3
RepeatTemplate 실행: item3

Writer 처리 결과: ITEM1
Writer 처리 결과: ITEM2
Writer 처리 결과: ITEM3
```

ItemProcessor는 총 세 번 호출됩니다.

하지만 각 ItemProcessor 실행 내부에서 RepeatTemplate이 세 번 반복됩니다.

따라서 RepeatCallback은 총 아홉 번 실행됩니다.

| 구성 요소 | 실행 횟수 |
|---|---:|
| 정상 데이터를 반환한 ItemReader | 3회 |
| ItemProcessor.process() | 3회 |
| RepeatTemplate.iterate() | 3회 |
| RepeatCallback.doInIteration() | 9회 |
| ItemWriter.write() | 1회 |
| Writer에 전달된 Item | 3건 |

이 예제에서 가장 중요한 점은 **Spring Batch의 Chunk 반복과 ItemProcessor 내부에서 직접 실행한 RepeatTemplate의 반복이 서로 다른 범위라는 사실**입니다.

---

### RepeatTemplate의 중첩 반복 구조

앞서 구현한 예제를 보면 다음과 같은 반복 관계가 존재합니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["Chunk 처리"]
    B --> C["ItemReader"]

    C --> D["ItemProcessor"]

    D --> E["RepeatTemplate.iterate()"]

    E --> F["RepeatCallback 1"]
    F --> G["RepeatCallback 2"]
    G --> H["RepeatCallback 3"]

    H --> I["ItemProcessor 결과 반환"]

    I --> J{"다음 Item?"}

    J -->|"예"| C
    J -->|"아니요"| K["ItemWriter"]
```

바깥쪽에서는 Spring Batch가 Item을 읽고 처리합니다.

안쪽에서는 ItemProcessor가 RepeatTemplate을 이용하여 특정 작업을 반복합니다.

따라서 전체 반복 횟수는 다음과 같이 계산할 수 있습니다.

```text
ItemProcessor 실행 횟수 = 3

ItemProcessor당 RepeatCallback 실행 횟수 = 3

총 RepeatCallback 실행 횟수 = 3 × 3

최종 결과 = 9회
```

이처럼 RepeatTemplate은 Spring Batch 내부뿐 아니라 개발자가 구현한 비즈니스 로직에서도 사용할 수 있습니다.

다만 무조건 반복을 추가하는 것이 성능 개선을 의미하지는 않습니다.

반복 작업이 늘어나면 전체 처리 시간도 증가할 수 있습니다.

---

### SimpleCompletionPolicy 단위 테스트

이번에는 Spring Batch Job을 실행하지 않고 RepeatTemplate만 테스트하겠습니다.

```java
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.repeat.RepeatStatus;

import org.springframework.batch.infrastructure.repeat.policy.SimpleCompletionPolicy;

import org.springframework.batch.infrastructure.repeat.support.RepeatTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RepeatTemplateTest {

    @Test
    void SimpleCompletionPolicy는_설정된_횟수만큼_반복한다() {

        RepeatTemplate template = new RepeatTemplate();

        template.setCompletionPolicy(
                new SimpleCompletionPolicy(3)
        );

        AtomicInteger count = new AtomicInteger();

        template.iterate(context -> {

            count.incrementAndGet();

            return RepeatStatus.CONTINUABLE;
        });

        assertEquals(
                3,
                count.get()
        );
    }
}
```

이 테스트는 RepeatCallback이 정확히 세 번 실행되는지 검증합니다.

---

### RepeatStatus.FINISHED 단위 테스트

이번에는 CompletionPolicy에 설정한 횟수보다 먼저 종료되는 상황을 확인하겠습니다.

```java
@Test
void FINISHED를_반환하면_반복을_종료한다() {

    RepeatTemplate template = new RepeatTemplate();

    template.setCompletionPolicy(
            new SimpleCompletionPolicy(100)
    );

    AtomicInteger count = new AtomicInteger();

    template.iterate(context -> {

        count.incrementAndGet();

        return RepeatStatus.FINISHED;
    });

    assertEquals(
            1,
            count.get()
    );
}
```

SimpleCompletionPolicy에는 100을 설정했습니다.

하지만 RepeatCallback이 첫 번째 실행에서 FINISHED를 반환합니다.

따라서 실제 반복은 한 번만 수행됩니다.

이러한 결과를 통해 RepeatStatus와 CompletionPolicy가 함께 반복 종료 여부를 결정한다는 사실을 확인할 수 있습니다.

---

### CompositeCompletionPolicy 단위 테스트

이번에는 반복 횟수와 실행 시간 조건을 함께 적용하겠습니다.

```java
@Test
void CompositeCompletionPolicy는_먼저_만족한_조건으로_종료한다() {

    SimpleCompletionPolicy countPolicy =
            new SimpleCompletionPolicy(3);

    TimeoutTerminationPolicy timeoutPolicy =
            new TimeoutTerminationPolicy(3000);

    CompositeCompletionPolicy compositePolicy =
            new CompositeCompletionPolicy();

    compositePolicy.setPolicies(
            new CompletionPolicy[] {
                    countPolicy,
                    timeoutPolicy
            }
    );

    RepeatTemplate template = new RepeatTemplate();

    template.setCompletionPolicy(compositePolicy);

    AtomicInteger count = new AtomicInteger();

    template.iterate(context -> {

        count.incrementAndGet();

        return RepeatStatus.CONTINUABLE;
    });

    assertEquals(
            3,
            count.get()
    );
}
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.batch.infrastructure.repeat.CompletionPolicy;

import org.springframework.batch.infrastructure.repeat.policy.CompositeCompletionPolicy;

import org.springframework.batch.infrastructure.repeat.policy.SimpleCompletionPolicy;

import org.springframework.batch.infrastructure.repeat.policy.TimeoutTerminationPolicy;
```

이 예제에서는 세 번의 반복이 일반적으로 3초보다 먼저 완료됩니다.

따라서 횟수 제한 조건에 의해 종료됩니다.

하지만 처리 시간이 길어져 3초가 먼저 경과한다면 시간 제한 조건에 따라 종료될 수 있습니다.

이처럼 CompositeCompletionPolicy는 여러 종료 조건을 함께 적용하는 데 사용할 수 있습니다.

---

### SimpleLimitExceptionHandler 예제

이번에는 예외 발생 횟수에 따라 처리 방식을 변경하는 방법을 살펴보겠습니다.

먼저 ExceptionHandler를 Bean으로 등록합니다.

```java
@Bean
public SimpleLimitExceptionHandler repeatExceptionHandler() {

    SimpleLimitExceptionHandler handler =
            new SimpleLimitExceptionHandler(3);

    handler.setExceptionClasses(
            List.of(IllegalStateException.class)
    );

    return handler;
}
```

그리고 RepeatTemplate에 설정합니다.

```java
@Bean
public RepeatTemplate exceptionRepeatTemplate(
        SimpleLimitExceptionHandler repeatExceptionHandler
) {

    RepeatTemplate template = new RepeatTemplate();

    template.setCompletionPolicy(
            new TimeoutTerminationPolicy(5000)
    );

    template.setExceptionHandler(
            repeatExceptionHandler
    );

    return template;
}
```

여기서는 최대 실행 시간을 제한하는 CompletionPolicy도 함께 설정했습니다.

예외를 전파하지 않는 반복에서는 별도의 종료 조건이 중요하기 때문입니다.

예를 들어 다음과 같이 예외를 계속 발생시키는 Callback을 구성할 수 있습니다.

```java
AtomicInteger attempts = new AtomicInteger();

exceptionRepeatTemplate.iterate(context -> {

    int attempt = attempts.incrementAndGet();

    System.out.println(
            "예외 발생 시도: " + attempt
    );

    throw new IllegalStateException(
            "반복 처리 실패"
    );
});
```

이 예제는 예외 처리 정책의 동작을 관찰하기 위한 코드입니다.

일정 횟수의 예외는 허용하고, 제한 횟수를 초과하면 예외를 전파하도록 구성했습니다.

실제로 허용되는 횟수와 종료 시점은 등록한 예외 유형, Handler 초기화 상태, CompletionPolicy의 동작에 영향을 받습니다.

#### 주의할 점

SimpleLimitExceptionHandler는 Spring Batch Step의 Retry 정책을 대체하는 기능이 아닙니다.

반복 실행 과정에서 특정 예외를 어떻게 처리할지 결정하는 전략입니다.

실제로 실패한 Item을 재시도하거나 Skip해야 한다면 Spring Batch의 Fault Tolerance 기능을 사용하는 것이 적절합니다.

---

### RepeatTemplate과 무한 반복

RepeatTemplate을 사용할 때 가장 주의해야 하는 부분은 무한 반복입니다.

예를 들어 다음 코드를 생각해 보겠습니다.

```java
RepeatTemplate template = new RepeatTemplate();

template.iterate(context -> {

    System.out.println("작업 실행");

    return RepeatStatus.CONTINUABLE;
});
```

이 코드에는 종료 조건이 없습니다.

RepeatCallback은 항상 CONTINUABLE을 반환합니다.

따라서 반복이 계속될 수 있습니다.

이러한 코드는 애플리케이션의 CPU 자원을 지속적으로 사용하고, 다른 작업에도 영향을 줄 수 있습니다.

따라서 다음과 같이 종료 조건을 명확하게 설정해야 합니다.

```java
template.setCompletionPolicy(
        new SimpleCompletionPolicy(100)
);
```

또는 다음과 같이 종료 상태를 반환하도록 구성할 수 있습니다.

```java
AtomicInteger count = new AtomicInteger();

template.iterate(context -> {

    int current = count.incrementAndGet();

    if (current >= 100) {
        return RepeatStatus.FINISHED;
    }

    return RepeatStatus.CONTINUABLE;
});
```

반복 종료 조건은 정상적인 데이터 처리뿐 아니라 장애 상황에서도 반드시 만족할 수 있도록 설계해야 합니다.

---

### RepeatTemplate의 내부 실행 흐름

지금까지 살펴본 내용을 기반으로 RepeatTemplate의 내부 동작을 정리하겠습니다.

RepeatTemplate은 기본적으로 다음과 같은 작업을 수행합니다.

1. CompletionPolicy를 이용하여 RepeatContext를 생성합니다.
2. RepeatCallback을 실행합니다.
3. 실행 결과 또는 예외를 확인합니다.
4. 반복 상태를 갱신합니다.
5. CompletionPolicy에 종료 여부를 확인합니다.
6. 필요한 경우 ExceptionHandler를 이용하여 예외 전파 여부를 판단합니다.
7. 종료 조건을 만족하지 않으면 다음 반복을 실행합니다.

이를 단순화하면 다음과 같은 구조입니다.

```java
// 실제 구현을 이해하기 위한 의사 코드

RepeatContext context = completionPolicy.start(null);

while (true) {

    if (completionPolicy.isComplete(context)) {
        break;
    }

    RepeatStatus result;

    try {

        result = callback.doInIteration(context);

    } catch (Throwable throwable) {

        exceptionHandler.handleException(
                context,
                throwable
        );

        // 실제 구현에서는 예외 결과와
        // 반복 정책을 추가로 처리한다.

        continue;
    }

    completionPolicy.update(context);

    if (completionPolicy.isComplete(context, result)) {
        break;
    }

    if (result == RepeatStatus.FINISHED) {
        break;
    }
}
```

이 코드는 RepeatTemplate의 실행 원리를 이해하기 위한 의사 코드입니다.

실제 Spring Batch 구현에서는 RepeatListener, 예외 누적 처리, 중첩 Context, 비동기 결과 처리 등 추가적인 기능이 포함됩니다.

특히 예외가 발생했을 때 반드시 위 코드와 동일한 순서로 처리되는 것은 아닙니다.

핵심은 반복 실행 로직과 종료 정책, 예외 처리 정책이 분리되어 있다는 사실입니다.

---

### 실무에서의 활용

#### 1. 반복 횟수와 실행 시간에 동시에 제한을 두자

운영 환경에서 반복 작업을 실행할 때는 최대 반복 횟수와 최대 실행 시간을 함께 제한하는 것이 안전합니다.

예를 들어 다음과 같은 요구사항이 있다고 가정하겠습니다.

```text
최대 처리 횟수 = 100회

최대 실행 시간 = 5초
```

이 경우 CompositeCompletionPolicy를 활용할 수 있습니다.

```java
CompositeCompletionPolicy policy =
        new CompositeCompletionPolicy();

policy.setPolicies(
        new CompletionPolicy[] {
                new SimpleCompletionPolicy(100),
                new TimeoutTerminationPolicy(5000)
        }
);
```

이렇게 하면 두 조건 중 하나가 먼저 충족되었을 때 반복을 종료할 수 있습니다.

---

#### 2. 외부 API 호출의 반복과 Retry를 구분하자

외부 API에서 여러 페이지의 데이터를 조회해야 한다고 가정하겠습니다.

이 경우 다음 페이지를 계속 조회하는 작업은 반복 처리에 해당합니다.

반면 API 요청이 일시적으로 실패하여 동일한 요청을 다시 보내는 작업은 Retry입니다.

```text
API 1페이지 조회
    │
    ▼
API 2페이지 조회
    │
    ▼
API 3페이지 조회
```

이것은 Repeat의 관점입니다.

반면 다음과 같은 구조는 Retry의 관점입니다.

```text
API 2페이지 조회 실패
    │
    ▼
일정 시간 대기
    │
    ▼
API 2페이지 재요청
```

두 개념을 구분하면 외부 연동 배치의 오류 처리 구조를 더 명확하게 설계할 수 있습니다.

---

#### 3. RepeatTemplate 안에서 무거운 작업을 무제한 반복하지 말자

RepeatCallback은 설정한 종료 정책에 따라 여러 번 실행됩니다.

따라서 Callback 내부에 데이터베이스 조회나 외부 API 호출이 존재한다면 반복 횟수에 비례하여 부하가 증가할 수 있습니다.

예를 들어 하나의 API 요청이 500ms 걸리고 이를 100번 반복한다면, 단순 계산으로 요청 처리 시간만 약 50초가 필요할 수 있습니다.

따라서 반복 작업의 실행 비용을 고려해야 합니다.

특히 반복 횟수가 증가할수록 데이터베이스 커넥션, 네트워크, CPU 사용량이 증가할 수 있습니다.

---

#### 4. TimeoutTerminationPolicy를 강제 타임아웃으로 사용하지 말자

TimeoutTerminationPolicy는 반복을 정상적으로 종료하는 정책입니다.

따라서 이미 실행 중인 Callback을 강제로 취소하는 기능으로 이해해서는 안 됩니다.

외부 API 요청에는 HTTP 클라이언트의 연결 및 응답 타임아웃을 적용해야 합니다.

데이터베이스 작업에는 적절한 Query Timeout이나 Transaction Timeout을 설정할 수 있습니다.

이러한 기능을 조합하여 전체 작업의 실행 시간을 관리하는 것이 좋습니다.

---

#### 5. RepeatContext와 ExecutionContext를 구분하자

RepeatContext는 반복 중 일시적인 상태를 저장합니다.

ExecutionContext는 Job 또는 Step의 재시작을 위해 상태를 저장하는 데 사용할 수 있습니다.

예를 들어 다음과 같은 값은 RepeatContext에 적합할 수 있습니다.

```text
현재 반복 중 임시 카운터

반복 범위 내 임시 계산 결과
```

반면 다음과 같은 값은 ExecutionContext를 검토해야 합니다.

```text
마지막으로 읽은 데이터 ID

파일 처리 위치

다음 재시작 위치
```

두 Context의 목적이 다르기 때문에 저장해야 할 상태의 생명주기를 기준으로 선택하는 것이 중요합니다.

---

#### 6. 예외를 무시할 때는 데이터 정합성을 확인하자

ExceptionHandler를 이용하면 일부 예외를 다시 전파하지 않을 수 있습니다.

하지만 예외가 발생했다는 것은 해당 작업이 정상적으로 완료되지 않았을 수 있다는 의미입니다.

예를 들어 데이터베이스 INSERT 과정에서 오류가 발생했는데 해당 예외를 무시했다고 가정하겠습니다.

이후 작업이 계속 진행된다면 일부 데이터가 누락될 수 있습니다.

따라서 예외를 무시하는 정책을 적용할 때는 해당 오류가 비즈니스적으로 허용되는 상황인지 확인해야 합니다.

---

#### 7. SimpleLimitExceptionHandler의 카운터 범위를 확인하자

SimpleLimitExceptionHandler는 RepeatContext를 기준으로 예외 횟수를 관리할 수 있습니다.

따라서 여러 반복 범위에서 예외 횟수를 공유하려면 Context의 관계를 이해해야 합니다.

중첩 반복에서 카운터를 공유해야 한다면 setUseParent()를 고려할 수 있습니다.

```java
handler.setUseParent(true);
```

하지만 모든 예외 횟수를 하나의 전역 카운터로 관리한다고 가정해서는 안 됩니다.

실제 예외 카운트 범위는 RepeatContext의 구조에 따라 달라집니다.

---

#### 8. RepeatTemplate을 매번 새로 생성할 필요는 없다

RepeatTemplate은 종료 정책과 ExceptionHandler 등의 설정을 통해 반복 처리를 수행합니다.

따라서 동일한 정책을 사용하는 반복 작업에서는 RepeatTemplate을 Bean으로 구성하여 재사용할 수 있습니다.

```java
@Bean
public RepeatTemplate repeatTemplate() {

    RepeatTemplate template = new RepeatTemplate();

    template.setCompletionPolicy(
            new SimpleCompletionPolicy(10)
    );

    return template;
}
```

단, 공유하는 RepeatTemplate의 설정을 실행 도중 변경하거나 상태를 가지는 사용자 정의 정책을 공유한다면 동시성 문제가 발생할 수 있습니다.

따라서 설정은 초기화 단계에서 완료하고, 반복 범위의 상태는 RepeatContext를 통해 관리하는 구조가 좋습니다.

---

#### 9. 중첩 반복의 실행 횟수를 계산하자

RepeatTemplate을 ItemProcessor 내부에서 사용하면 반복이 중첩됩니다.

예를 들어 다음과 같은 상황입니다.

```text
ItemReader가 100개 Item 반환

각 ItemProcessor에서 RepeatTemplate 10회 실행
```

이 경우 RepeatCallback의 총 실행 횟수는 다음과 같습니다.

```text
100 × 10 = 1,000회
```

Item 수가 증가하면 내부 반복 횟수도 비례하여 증가합니다.

따라서 중첩 반복이 있는 배치에서는 전체 실행 횟수를 명확하게 파악하는 것이 중요합니다.

---

#### 10. 반복 로직의 멱등성을 고려하자

반복 작업에서는 동일한 비즈니스 로직이 여러 번 실행됩니다.

따라서 반복 실행으로 인해 데이터가 중복 저장되지 않도록 설계해야 합니다.

예를 들어 동일한 고객에게 쿠폰을 발급하는 작업을 RepeatTemplate으로 여러 번 실행한다면 중복 발급 문제가 발생할 수 있습니다.

이러한 경우에는 고객 ID와 쿠폰 ID를 이용한 중복 검증이나 Unique Key 등의 보호 장치를 마련해야 합니다.

특히 재시작과 Retry가 결합되는 배치에서는 멱등성이 중요합니다.

---

#### 11. 반복 종료 조건을 테스트하자

RepeatTemplate을 사용할 때는 단순히 반복이 실행되는지만 테스트해서는 안 됩니다.

다음과 같은 상황을 검증해야 합니다.

| 테스트 대상 | 검증 내용 |
|---|---|
| SimpleCompletionPolicy | 지정한 횟수에서 종료하는가? |
| TimeoutTerminationPolicy | 제한 시간이 지나면 종료하는가? |
| CompositeCompletionPolicy | 하나의 조건만 충족해도 종료하는가? |
| RepeatStatus.FINISHED | 최대 횟수 이전에 종료하는가? |
| ExceptionHandler | 예외 전파 정책이 적용되는가? |
| RepeatContext | 반복 범위 내 상태가 유지되는가? |

특히 예외 처리 정책은 정상적인 실행과 실패 상황을 모두 검증하는 것이 좋습니다.

---

#### 12. 반복 작업과 배치의 트랜잭션 경계를 함께 확인하자

RepeatTemplate은 반복 실행을 관리합니다.

하지만 RepeatTemplate 자체가 반복마다 새로운 데이터베이스 트랜잭션을 자동으로 시작하는 것은 아닙니다.

예를 들어 ItemProcessor 내부에서 RepeatTemplate을 실행한다면 해당 작업은 일반적으로 Step의 Chunk 트랜잭션 안에서 수행됩니다.

따라서 RepeatCallback을 세 번 실행하더라도 반드시 세 개의 데이터베이스 트랜잭션이 생성되는 것은 아닙니다.

```text
Chunk 트랜잭션 시작
    │
    ▼
ItemProcessor
    │
    ▼
RepeatTemplate
    │
    ├── Callback 1
    ├── Callback 2
    └── Callback 3
    │
    ▼
ItemWriter
    │
    ▼
Chunk 트랜잭션 Commit
```

따라서 반복 횟수와 트랜잭션 횟수는 구분해야 합니다.

실제 트랜잭션 범위는 Step의 TransactionManager와 내부 서비스의 트랜잭션 설정에 영향을 받습니다.

---

### RepeatTemplate과 Spring Batch Fault Tolerance의 관계

RepeatTemplate은 반복 실행을 제어하기 위한 기능입니다.

반면 Fault Tolerance는 배치 실행 중 오류가 발생했을 때 복구할 수 있도록 지원하는 기능입니다.

대표적으로 Skip과 Retry가 있습니다.

| 구분 | RepeatTemplate | Fault Tolerance |
|---|---|---|
| 주요 목적 | 반복 실행 제어 | 오류 복구 |
| 핵심 기능 | 반복 횟수, 종료 조건 | Skip, Retry |
| 주요 정책 | CompletionPolicy | SkipPolicy, RetryPolicy |
| 예외 처리 | ExceptionHandler | 예외 분류 및 재시도 정책 |
| 사용 위치 | 반복 작업 전반 | 주로 Chunk 기반 Step |
| 대표 상황 | 작업을 최대 100번 실행 | 특정 오류 발생 시 재시도 |

두 기능은 서로 다른 역할을 수행하지만 Spring Batch 내부의 반복 및 오류 처리 구조에서 함께 사용될 수 있습니다.

따라서 RepeatTemplate을 이해하면 이후 Skip과 Retry의 내부 동작을 파악하는 데도 도움이 됩니다.

---

### Spring Batch 버전별 주요 차이

Spring Batch 5.x와 6.x에서는 Repeat 관련 클래스의 패키지가 변경되었습니다.

| 클래스 | Spring Batch 5.x | Spring Batch 6.x |
|---|---|---|
| RepeatOperations | `org.springframework.batch.repeat` | `org.springframework.batch.infrastructure.repeat` |
| RepeatCallback | `org.springframework.batch.repeat` | `org.springframework.batch.infrastructure.repeat` |
| RepeatContext | `org.springframework.batch.repeat` | `org.springframework.batch.infrastructure.repeat` |
| RepeatStatus | `org.springframework.batch.repeat` | `org.springframework.batch.infrastructure.repeat` |
| RepeatTemplate | `org.springframework.batch.repeat.support` | `org.springframework.batch.infrastructure.repeat.support` |
| CompletionPolicy | `org.springframework.batch.repeat` | `org.springframework.batch.infrastructure.repeat` |
| SimpleCompletionPolicy | `org.springframework.batch.repeat.policy` | `org.springframework.batch.infrastructure.repeat.policy` |
| CompositeCompletionPolicy | `org.springframework.batch.repeat.policy` | `org.springframework.batch.infrastructure.repeat.policy` |
| TimeoutTerminationPolicy | `org.springframework.batch.repeat.policy` | `org.springframework.batch.infrastructure.repeat.policy` |
| ExceptionHandler | `org.springframework.batch.repeat.exception` | `org.springframework.batch.infrastructure.repeat.exception` |
| SimpleLimitExceptionHandler | `org.springframework.batch.repeat.exception` | `org.springframework.batch.infrastructure.repeat.exception` |

Spring Batch 6.x에서는 다음 import를 사용합니다.

```java
import org.springframework.batch.infrastructure.repeat.RepeatCallback;
import org.springframework.batch.infrastructure.repeat.RepeatContext;
import org.springframework.batch.infrastructure.repeat.RepeatOperations;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;
import org.springframework.batch.infrastructure.repeat.CompletionPolicy;

import org.springframework.batch.infrastructure.repeat.support.RepeatTemplate;

import org.springframework.batch.infrastructure.repeat.policy.SimpleCompletionPolicy;
import org.springframework.batch.infrastructure.repeat.policy.CompositeCompletionPolicy;
import org.springframework.batch.infrastructure.repeat.policy.TimeoutTerminationPolicy;

import org.springframework.batch.infrastructure.repeat.exception.ExceptionHandler;
import org.springframework.batch.infrastructure.repeat.exception.SimpleLimitExceptionHandler;
```

Spring Batch 5.x에서는 다음 import를 사용합니다.

```java
import org.springframework.batch.repeat.RepeatCallback;
import org.springframework.batch.repeat.RepeatContext;
import org.springframework.batch.repeat.RepeatOperations;
import org.springframework.batch.repeat.RepeatStatus;
import org.springframework.batch.repeat.CompletionPolicy;

import org.springframework.batch.repeat.support.RepeatTemplate;

import org.springframework.batch.repeat.policy.SimpleCompletionPolicy;
import org.springframework.batch.repeat.policy.CompositeCompletionPolicy;
import org.springframework.batch.repeat.policy.TimeoutTerminationPolicy;

import org.springframework.batch.repeat.exception.ExceptionHandler;
import org.springframework.batch.repeat.exception.SimpleLimitExceptionHandler;
```

따라서 Spring Batch 5.x 프로젝트에서 사용하던 예제를 6.x 환경으로 이전할 때는 관련 패키지를 변경해야 합니다.

또한 Spring Batch 6.x에서는 Chunk 기반 Step을 구성하는 API에도 변화가 있으므로 프로젝트 버전에 맞는 StepBuilder 사용법을 확인해야 합니다.

---

### 전체 구조

지금까지 살펴본 RepeatTemplate의 전체 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["RepeatOperations"] --> B["RepeatTemplate"]

    B --> C["RepeatCallback"]

    C --> D["doInIteration()"]

    D --> E{"예외 발생?"}

    E -->|"예"| F["ExceptionHandler"]

    F --> G{"예외 전파?"}

    G -->|"예"| H["반복 실패"]

    G -->|"아니요"| I["종료 정책 확인"]

    E -->|"아니요"| I

    I --> J["CompletionPolicy"]

    J --> K{"종료 조건 만족?"}

    K -->|"예"| L["정상 종료"]

    K -->|"아니요"| M["RepeatStatus"]

    M -->|"FINISHED"| L

    M -->|"CONTINUABLE"| C
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| RepeatOperations | 반복 실행 추상화 |
| RepeatTemplate | 반복 실행 구현체 |
| RepeatCallback | 반복적으로 실행할 비즈니스 로직 |
| doInIteration() | 실제 반복 작업 실행 |
| RepeatContext | 반복 중 임시 상태 관리 |
| RepeatStatus | 반복을 계속할지 나타내는 상태 |
| CompletionPolicy | 정상 종료 조건 관리 |
| SimpleCompletionPolicy | 반복 횟수 제한 |
| TimeoutTerminationPolicy | 실행 시간 제한 |
| CompositeCompletionPolicy | 여러 종료 조건 조합 |
| ExceptionHandler | 예외 전파 여부 결정 |
| SimpleLimitExceptionHandler | 예외 발생 횟수 제한 |

RepeatTemplate에서 가장 중요한 것은 반복 실행 로직과 반복 제어 로직이 분리되어 있다는 사실입니다.

RepeatCallback은 실제 작업을 수행합니다.

RepeatStatus는 작업이 계속 필요한지 나타냅니다.

CompletionPolicy는 반복을 정상적으로 종료할 조건을 관리합니다.

ExceptionHandler는 예외 발생 시 처리 방향을 결정합니다.

RepeatContext는 반복 과정에서 필요한 임시 상태를 관리합니다.

이러한 구성 요소가 결합되어 반복 작업을 유연하게 제어할 수 있습니다.

---

### 정리

Spring Batch의 `RepeatTemplate`은 반복 작업을 실행하고 종료 조건을 관리하기 위한 핵심 구현체입니다.

RepeatTemplate은 RepeatOperations 인터페이스를 구현하며, RepeatCallback을 반복적으로 실행합니다.

RepeatCallback의 doInIteration()에서는 실제 비즈니스 로직을 구현합니다.

반복 종료 여부는 크게 세 가지 요소에 영향을 받습니다.

첫 번째는 RepeatStatus입니다.

RepeatStatus는 CONTINUABLE과 FINISHED를 제공합니다.

CONTINUABLE은 추가 작업이 존재함을 나타내고, FINISHED는 더 이상 반복할 작업이 없음을 나타냅니다.

두 번째는 CompletionPolicy입니다.

CompletionPolicy는 반복 횟수나 실행 시간 등을 기준으로 정상적인 종료 조건을 관리합니다.

대표적인 구현체로 SimpleCompletionPolicy와 TimeoutTerminationPolicy가 있습니다.

여러 종료 조건을 함께 적용해야 한다면 CompositeCompletionPolicy를 사용할 수 있습니다.

세 번째는 ExceptionHandler입니다.

ExceptionHandler는 RepeatCallback에서 예외가 발생했을 때 해당 예외를 다시 전파할지 결정합니다.

대표적으로 SimpleLimitExceptionHandler를 이용하면 특정 예외 유형의 발생 횟수를 제한할 수 있습니다.

다만 예외를 무시하는 것과 실패한 작업을 재시도하는 것은 다른 개념입니다.

또한 RepeatTemplate은 반복 처리에 필요한 임시 상태를 관리하기 위한 RepeatContext를 제공합니다.

RepeatContext는 반복 범위 내에서만 사용되는 상태 관리 객체이며, Job 또는 Step 재시작에 필요한 ExecutionContext와는 구분해야 합니다.

이번 예제에서는 ItemReader가 세 개의 Item을 반환하고, ItemProcessor에서 RepeatTemplate을 세 번씩 실행하도록 구성했습니다.

따라서 ItemProcessor는 세 번 실행되지만 RepeatCallback은 총 아홉 번 실행됩니다.

이러한 결과를 통해 Spring Batch의 Chunk 처리와 개발자가 직접 구성한 RepeatTemplate의 반복은 서로 다른 범위를 가진다는 사실을 확인할 수 있습니다.

실무에서는 RepeatTemplate을 사용할 때 최대 반복 횟수와 실행 시간, 예외 처리 정책, 트랜잭션 경계, 멱등성을 함께 고려해야 합니다.

특히 무한 반복이나 예외 무시로 인한 데이터 정합성 문제가 발생하지 않도록 명확한 종료 조건을 정의하는 것이 중요합니다.

결국 RepeatTemplate을 이해하는 핵심은 **반복할 작업과 반복을 언제 종료할지 결정하는 정책을 분리하고, RepeatStatus·CompletionPolicy·ExceptionHandler를 적절하게 조합하는 것**입니다.

#### 한 줄 요약

**RepeatTemplate은 RepeatCallback을 반복 실행하고 RepeatStatus, CompletionPolicy, ExceptionHandler를 통해 반복 종료 여부를 제어하는 Spring Batch의 핵심 반복 처리 구현체로, 반복 횟수·실행 시간·예외 처리 정책을 유연하게 구성할 수 있으며 트랜잭션과 재시작, 멱등성까지 함께 고려해야 합니다.**

## FaultTolerant


### Spring Batch Fault Tolerance의 개념과 내부 동작 및 Skip, Retry, Rollback 구현 방법

Spring Batch는 대량의 데이터를 안정적으로 처리하기 위한 배치 프레임워크입니다.

일반적인 배치 애플리케이션은 수천 건에서 수백만 건 이상의 데이터를 읽고, 가공하고, 저장하는 작업을 수행합니다.

그런데 이렇게 많은 데이터를 처리하는 과정에서는 다양한 오류가 발생할 수 있습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

- 데이터베이스에서 데이터를 조회하다가 형식이 잘못된 데이터를 발견한 경우
- 필수값이 누락된 데이터를 처리하는 경우
- 일시적인 네트워크 오류로 외부 API 호출에 실패한 경우
- 데이터베이스의 일시적인 잠금 경합으로 작업이 실패한 경우
- 데이터베이스에 데이터를 저장하는 과정에서 제약 조건 위반이 발생한 경우

일반적인 Chunk 기반 Step에서 이러한 예외가 발생하면 해당 Step이 실패할 수 있습니다.

하지만 모든 오류에 대해 전체 배치 작업을 즉시 실패시켜야 하는 것은 아닙니다.

예를 들어 10만 건의 고객 데이터를 처리하는 과정에서 한 건의 데이터 형식이 잘못되었다고 가정하겠습니다.

해당 데이터가 비즈니스적으로 제외 가능한 데이터라면, 한 건의 오류 때문에 나머지 99,999건의 처리를 중단하는 것은 비효율적일 수 있습니다.

반대로 데이터베이스의 일시적인 연결 오류로 처리가 실패했다면, 일정 횟수 재시도하여 정상적으로 처리할 수도 있습니다.

이러한 상황을 처리하기 위해 Spring Batch는 **Fault Tolerance(내결함성)** 기능을 제공합니다.

Fault Tolerance는 일부 오류가 발생하더라도 사전에 정의된 정책에 따라 해당 오류를 처리하고, 가능한 경우 배치 작업을 계속 수행할 수 있도록 지원하는 기능입니다.

Spring Batch에서 내결함성을 구현하기 위한 대표적인 기능은 다음과 같습니다.

| 기능 | 설명 |
|---|---|
| Skip | 처리할 수 없는 데이터를 건너뛰고 다음 데이터 처리 |
| Retry | 일시적인 오류가 발생한 작업을 다시 시도 |
| Rollback | 트랜잭션에서 수행한 변경 사항을 되돌림 |

이번에는 Fault Tolerance의 개념과 주요 API를 살펴보고, 실제로 ItemReader에서 Skip이 발생하고 ItemProcessor에서 Retry가 발생하는 과정을 구현하겠습니다.

또한 Spring Batch 5.x와 6.x에서 내부 처리 방식이 어떻게 달라졌는지도 함께 살펴보겠습니다.

---

### 개념

#### Fault Tolerance란?

Fault Tolerance는 시스템 일부에서 오류나 장애가 발생하더라도 전체 시스템이 가능한 범위에서 정상적인 기능을 유지하도록 설계하는 특성을 의미합니다.

Spring Batch에서는 데이터 처리 중 발생한 오류를 정책에 따라 처리하여 Step의 불필요한 실패를 줄이는 데 활용합니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
item1
item2
item3
item4
item5
```

그런데 item2의 데이터가 잘못되었다고 가정하겠습니다.

일반적인 처리 구조에서는 다음과 같이 동작할 수 있습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["item1 처리"]
    B --> C["item2 처리"]
    C --> D["예외 발생"]
    D --> E["Step FAILED"]
```

item2에서 예외가 발생하면 Step이 실패합니다.

따라서 이후 데이터를 처리하지 못할 수 있습니다.

하지만 해당 오류를 Skip하도록 설정하면 결과가 달라집니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["item1"]
    B --> C["item2"]
    C --> D["예외 발생"]
    D --> E{"Skip 대상?"}
    E -->|"예"| F["item2 제외"]
    F --> G["item3 처리"]
    G --> H["item4 처리"]
    H --> I["item5 처리"]
    I --> J["Step COMPLETED"]
    E -->|"아니요"| K["Step FAILED"]
```

item2의 오류를 건너뛰고 나머지 데이터를 처리할 수 있습니다.

물론 실제로 Step이 COMPLETED 상태가 되려면 이후 작업에서 추가적인 오류가 발생하지 않아야 합니다.

이처럼 Fault Tolerance는 **개별 데이터의 오류와 전체 배치 실행의 실패를 구분하여 처리하도록 지원하는 기능**입니다.

---

### 왜 Fault Tolerance를 사용하는가?

#### 1. 일부 데이터의 오류 때문에 전체 배치가 실패하는 것을 방지하기 위해

예를 들어 외부 시스템에서 50만 건의 데이터를 수집한다고 가정하겠습니다.

그중 일부 데이터는 다음과 같은 문제를 가지고 있을 수 있습니다.

```text
정상 데이터
정상 데이터
잘못된 데이터
정상 데이터
정상 데이터
```

잘못된 데이터 한 건 때문에 전체 처리를 중단하는 것보다, 해당 데이터를 기록하고 나머지 데이터를 처리하는 것이 적절할 수 있습니다.

이러한 경우 Skip 기능을 사용할 수 있습니다.

다만 결제 금액이나 정산 금액과 같이 데이터 누락이 허용되지 않는 작업에서는 Skip 사용을 신중하게 결정해야 합니다.

#### 2. 일시적인 오류를 복구하기 위해

데이터베이스나 외부 API에서 발생하는 오류는 항상 영구적인 오류가 아닙니다.

일시적인 네트워크 장애나 잠금 경합은 잠시 후 다시 실행하면 성공할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
첫 번째 요청 → 일시적인 오류

두 번째 요청 → 정상 처리
```

이러한 경우 Retry 기능을 사용하여 작업을 다시 시도할 수 있습니다.

#### 3. 오류 유형에 따라 서로 다른 정책을 적용하기 위해

모든 예외를 동일하게 처리하는 것은 적절하지 않습니다.

예를 들어 다음과 같은 정책을 구성할 수 있습니다.

| 오류 유형 | 처리 정책 |
|---|---|
| 잘못된 데이터 형식 | Skip |
| 필수값 누락 | Skip 또는 실패 |
| 일시적인 API 오류 | Retry |
| 일시적인 연결 장애 | Retry 검토 |
| 인증 실패 | 즉시 실패 |
| 데이터 정합성 위반 | 즉시 실패 |
| 예상하지 못한 시스템 오류 | 즉시 실패 |

이러한 정책을 통해 배치의 안정성과 데이터 정합성을 함께 관리할 수 있습니다.

---

### 주요 특징

#### Fault Tolerance의 핵심 구성 요소

Spring Batch의 Fault Tolerance는 Chunk 기반 처리 구조에 Skip과 Retry 기능을 추가하는 방식으로 구성됩니다.

개념적인 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["Chunk Processing"]

    C --> D["ItemReader"]
    C --> E["ItemProcessor"]
    C --> F["ItemWriter"]

    D --> G["Skip Policy"]

    E --> H["Retry Policy"]
    E --> G

    F --> H
    F --> G

    G --> I["건너뛰기 또는 실패"]
    H --> J["재시도 또는 실패"]
```

여기서 중요한 점은 Skip과 Retry가 서로 다른 역할을 수행한다는 것입니다.

Skip은 오류가 발생한 데이터를 처리 대상에서 제외하는 기능입니다.

Retry는 오류가 발생한 작업을 다시 시도하는 기능입니다.

두 기능은 서로 대체하는 관계가 아닙니다.

하나의 Step에 함께 설정할 수도 있습니다.

---

### Skip

Skip은 데이터 처리 중 설정된 예외가 발생했을 때 해당 데이터의 처리를 건너뛰는 기능입니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
item1
item2
item3
item4
```

item2에서 예외가 발생합니다.

```text
item1 → 정상

item2 → 오류

item3 → 정상

item4 → 정상
```

item2의 예외가 Skip 대상으로 등록되어 있다면 Spring Batch는 item2를 건너뛰고 나머지 데이터를 처리할 수 있습니다.

최종적으로 Writer에는 다음 데이터가 전달될 수 있습니다.

```text
item1
item3
item4
```

#### Skip을 적용할 수 있는 구간

Spring Batch에서는 다음 구간에서 Skip을 적용할 수 있습니다.

| 처리 구간 | Skip 가능 여부 |
|---|---|
| ItemReader | 가능 |
| ItemProcessor | 가능 |
| ItemWriter | 가능 |

하지만 각 구간에서 Skip이 동작하는 방식에는 차이가 있습니다.

ItemReader는 데이터를 한 건씩 읽습니다.

따라서 읽기 과정에서 발생한 예외를 Skip하면 다음 read() 호출로 진행할 수 있습니다.

ItemProcessor 역시 Item 단위로 실행되기 때문에 문제가 발생한 Item을 제외할 수 있습니다.

반면 ItemWriter는 Chunk 전체를 전달받습니다.

따라서 Writer에서 오류가 발생하면 어떤 Item이 문제를 일으켰는지 확인하기 위해 추가적인 처리가 필요할 수 있습니다.

이 차이는 뒤에서 자세히 살펴보겠습니다.

---

### Retry

Retry는 작업을 실행하다가 예외가 발생했을 때 동일한 작업을 다시 시도하는 기능입니다.

예를 들어 ItemProcessor에서 일시적인 오류가 발생했다고 가정하겠습니다.

```text
ItemProcessor.process(item1)

첫 번째 실행 → 예외 발생

두 번째 실행 → 정상 처리
```

이러한 경우 Retry를 이용하여 Step 전체를 즉시 실패시키지 않고 처리를 이어갈 수 있습니다.

#### Retry가 적합한 상황

대표적인 예시는 다음과 같습니다.

| 상황 | Retry 적합성 |
|---|---|
| 일시적인 네트워크 오류 | 적합 |
| 잠깐 발생한 외부 API 오류 | 적합 |
| 일시적인 리소스 경합 | 적합할 수 있음 |
| 데이터 형식 오류 | 부적합 |
| 필수값 누락 | 부적합 |
| 잘못된 비즈니스 상태 | 부적합 |

여기서 중요한 기준은 **동일한 작업을 다시 실행했을 때 성공할 가능성이 있는가**입니다.

입력 데이터 자체가 잘못되었다면 Retry를 반복해도 같은 오류가 발생할 가능성이 높습니다.

반면 외부 시스템의 일시적인 상태 때문에 실패했다면 Retry가 효과적일 수 있습니다.

---

### Skip과 Retry의 차이

두 기능을 비교하면 다음과 같습니다.

| 구분 | Skip | Retry |
|---|---|---|
| 목적 | 오류 데이터 제외 | 실패한 작업 재시도 |
| 처리 대상 | 건너뛸 수 있는 데이터 | 재시도 가능한 작업 |
| 주요 기준 | SkipPolicy | RetryPolicy |
| 제한 설정 | skipLimit | retryLimit |
| 처리 결과 | 해당 Item 제외 | 성공 시 정상 처리 |
| 적용 구간 | Reader, Processor, Writer | 버전별 구현 차이 존재 |
| 대표 상황 | 잘못된 데이터 형식 | 일시적인 외부 시스템 오류 |

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
item1 → 정상
item2 → 데이터 오류
item3 → 일시적인 오류
item4 → 정상
```

item2에는 Skip을 적용할 수 있습니다.

item3에는 Retry를 적용할 수 있습니다.

따라서 최종적으로 다음과 같은 결과가 가능합니다.

```text
item1 → 처리 완료
item2 → Skip
item3 → Retry 후 처리 완료
item4 → 처리 완료
```

이러한 방식은 모든 오류를 무조건 실패로 처리하는 것보다 유연합니다.

---

### Fault Tolerance의 주요 API

Spring Batch는 Fault Tolerance를 구성하기 위한 다양한 API를 제공합니다.

기존 Chunk 기반 Step에서는 다음과 같이 설정할 수 있습니다.

```java
return new StepBuilder("faultTolerantStep", jobRepository)
        .<String, String>chunk(10)
        .transactionManager(transactionManager)
        .reader(itemReader)
        .processor(itemProcessor)
        .writer(itemWriter)
        .faultTolerant()
        .skip(IllegalArgumentException.class)
        .skipLimit(2)
        .retry(IllegalStateException.class)
        .retryLimit(1)
        .build();
```

이 코드는 Spring Batch 6.x의 새로운 Chunk 기반 StepBuilder 사용 방식을 기준으로 작성했습니다.

여기서 핵심은 다음 설정입니다.

```java
.faultTolerant()
```

이 설정을 통해 Fault Tolerance 처리를 활성화합니다.

이후 Skip과 Retry 관련 정책을 추가할 수 있습니다.

#### 주요 API

| API | 역할 |
|---|---|
| faultTolerant() | 내결함성 처리 활성화 |
| skip() | Skip 대상 예외 설정 |
| skipLimit() | 최대 Skip 허용 횟수 설정 |
| skipPolicy() | 사용자 정의 Skip 정책 적용 |
| retry() | Retry 대상 예외 설정 |
| retryLimit() | Retry 제한 횟수 설정 |
| retryPolicy() | 사용자 정의 Retry 정책 적용 |
| skipListener() | Skip 발생 시 콜백 처리 |
| retryListener() | Retry 발생 시 콜백 처리 |

Spring Batch 5.x의 기존 FaultTolerantStepBuilder에서는 여기에 다음 설정도 제공했습니다.

| 기존 API | 역할 |
|---|---|
| noSkip() | 특정 예외를 Skip 대상에서 제외 |
| noRetry() | 특정 예외를 Retry 대상에서 제외 |
| noRollback() | 특정 예외에 대한 Rollback 정책 조정 |
| backOffPolicy() | Retry 사이의 대기 시간 설정 |

다만 Spring Batch 6.x의 새로운 `ChunkOrientedStepBuilder`에서는 일부 API가 더 이상 동일한 형태로 제공되지 않습니다.

따라서 프로젝트에서 사용하는 Spring Batch 버전에 맞추어 설정해야 합니다.

---

### faultTolerant()

`faultTolerant()`는 Chunk 기반 Step의 내결함성 처리를 활성화하는 API입니다.

```java
.faultTolerant()
```

일반적인 Chunk 기반 Step은 다음과 같이 구성합니다.

```java
return new StepBuilder("step", jobRepository)
        .<String, String>chunk(10)
        .transactionManager(transactionManager)
        .reader(itemReader)
        .processor(itemProcessor)
        .writer(itemWriter)
        .build();
```

여기에 Fault Tolerance를 적용하려면 다음과 같이 설정합니다.

```java
return new StepBuilder("step", jobRepository)
        .<String, String>chunk(10)
        .transactionManager(transactionManager)
        .reader(itemReader)
        .processor(itemProcessor)
        .writer(itemWriter)
        .faultTolerant()
        .skip(IllegalArgumentException.class)
        .skipLimit(2)
        .build();
```

이제 IllegalArgumentException이 발생했을 때 지정된 Skip 정책에 따라 처리할 수 있습니다.

단, faultTolerant()를 호출한다고 해서 모든 예외가 자동으로 Skip되거나 Retry되는 것은 아닙니다.

어떤 예외를 처리할지 정책을 명확하게 구성해야 합니다.

---

### skip()

`skip()`은 특정 예외를 Skip 대상으로 등록하는 API입니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
.skip(IllegalArgumentException.class)
```

이 설정은 IllegalArgumentException이 발생했을 때 해당 오류를 Skip 정책의 대상으로 처리하도록 지정합니다.

하지만 skip()만 이해해서는 충분하지 않습니다.

실제로 Skip할 수 있는 횟수는 skipLimit()과 함께 결정됩니다.

---

### skipLimit()

`skipLimit()`은 Step에서 허용할 최대 Skip 횟수를 설정합니다.

```java
.skipLimit(2)
```

이 설정에서는 최대 두 건의 Skip을 허용합니다.

예를 들어 다음과 같습니다.

| Skip 발생 횟수 | 결과 |
|---:|---|
| 1 | 계속 처리 |
| 2 | 계속 처리 |
| 3 | 제한 초과로 실패 |

여기서 중요한 점은 `skipLimit(2)`가 예외를 두 번 재시도한다는 의미가 아니라는 사실입니다.

**Skip은 오류가 발생한 Item을 제외하는 기능입니다.**

또한 Skip Limit은 Reader, Processor, Writer 각각에 독립적으로 적용되는 제한이 아닙니다.

일반적으로 Step 전체의 Skip 횟수를 기준으로 판단합니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Reader Skip   = 1

Processor Skip = 1

Writer Skip    = 1
```

전체 Skip Count는 3입니다.

따라서 skipLimit(2)를 설정했다면 제한을 초과하게 됩니다.

#### Skip Count의 구성

Spring Batch는 Skip 횟수를 구간별로 관리할 수 있습니다.

```text
ReadSkipCount

ProcessSkipCount

WriteSkipCount
```

전체 Skip Count는 다음과 같이 계산합니다.

```text
SkipCount
    = ReadSkipCount
    + ProcessSkipCount
    + WriteSkipCount
```

이러한 정보를 통해 실제로 어떤 구간에서 오류가 발생했는지 확인할 수 있습니다.

---

### skipPolicy()

`skipPolicy()`는 Skip 여부를 직접 결정하기 위한 정책을 설정합니다.

```java
.skipPolicy(customSkipPolicy)
```

기본적인 예외 타입 분류보다 복잡한 조건이 필요한 경우 사용할 수 있습니다.

예를 들어 다음과 같은 정책을 생각할 수 있습니다.

```text
데이터 형식 오류 → Skip

필수값 오류 → Skip

DB 연결 오류 → 실패

정합성 위반 → 실패
```

Spring Batch는 SkipPolicy를 통해 이러한 조건을 판단할 수 있습니다.

일반적으로 SkipPolicy는 예외 객체와 현재 Skip Count 등을 이용하여 Skip 여부를 결정합니다.

예를 들어 Spring Batch 6.x에서는 다음과 같은 클래스를 사용할 수 있습니다.

```java
SkipPolicy skipPolicy =
        new LimitCheckingExceptionHierarchySkipPolicy(
                Set.of(IllegalArgumentException.class),
                2
        );
```

이 정책은 지정된 예외 유형과 Skip 제한 횟수를 기반으로 Skip 여부를 판단합니다.

사용자 정의 SkipPolicy를 적용하는 경우에는 해당 정책이 제한 횟수까지 올바르게 관리하는지 확인해야 합니다.

---

### noSkip()

Spring Batch 5.x의 기존 FaultTolerantStepBuilder는 `noSkip()`을 제공합니다.

```java
.noSkip(IllegalStateException.class)
```

이 설정은 특정 예외를 Skip 대상에서 제외하는 데 사용합니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
.skip(Exception.class)
.noSkip(IllegalStateException.class)
.skipLimit(10)
```

이 경우 일반적인 Exception은 Skip 대상으로 처리할 수 있지만, IllegalStateException은 Skip하지 않도록 지정할 수 있습니다.

다만 Spring Batch 6.x의 새로운 ChunkOrientedStepBuilder에서는 같은 API를 그대로 사용하지 않습니다.

새로운 구현에서는 Skip 대상 예외를 명확하게 지정하거나 SkipPolicy로 분류 규칙을 구성하는 방식을 사용할 수 있습니다.

---

### retry()

`retry()`는 특정 예외를 재시도 대상으로 등록하는 API입니다.

예를 들어 다음과 같이 설정합니다.

```java
.retry(IllegalStateException.class)
```

이 설정에서는 IllegalStateException이 발생했을 때 Retry 정책을 적용할 수 있습니다.

하지만 실제 재시도 횟수는 retryLimit()에 따라 달라집니다.

---

### retryLimit()

`retryLimit()`은 허용할 재시도 횟수를 설정합니다.

여기서는 버전에 따른 차이를 정확하게 이해해야 합니다.

Spring Batch 5.x의 기존 FaultTolerantStepBuilder는 **최초 실행을 포함한 전체 시도 횟수**를 기준으로 제한값을 다룹니다.

반면 Spring Batch 6.x의 새로운 ChunkOrientedStepBuilder에서는 **최초 실행 이후의 추가 재시도 횟수**를 기준으로 설정합니다.

따라서 같은 숫자를 설정해도 실행 횟수가 달라질 수 있습니다.

#### Spring Batch 5.x

```java
.retryLimit(3)
```

기존 구현에서는 일반적으로 다음과 같이 해석합니다.

```text
최초 실행 1회

추가 재시도 2회

총 실행 횟수 3회
```

#### Spring Batch 6.x의 새로운 Chunk 모델

```java
.retryLimit(3)
```

새로운 구현에서는 다음과 같이 해석합니다.

```text
최초 실행 1회

추가 재시도 3회

총 실행 횟수 4회
```

이 차이는 매우 중요합니다.

| 설정 | Spring Batch 5.x 기존 구현 | Spring Batch 6.x 새 Chunk 구현 |
|---|---:|---:|
| retryLimit(1) | 총 1회 시도 | 총 2회 시도 |
| retryLimit(2) | 총 2회 시도 | 총 3회 시도 |
| retryLimit(3) | 총 3회 시도 | 총 4회 시도 |

따라서 기존 배치를 Spring Batch 6.x의 새로운 Chunk 구현으로 이전하는 경우 재시도 횟수가 변경되지 않도록 설정을 검토해야 합니다.

---

### retryPolicy()

`retryPolicy()`는 사용자 정의 재시도 정책을 적용할 때 사용합니다.

Spring Batch 6.x의 새로운 Chunk 구현은 Spring Framework의 RetryPolicy를 활용합니다.

다음과 같이 설정할 수 있습니다.

```java
RetryPolicy retryPolicy = RetryPolicy.builder()
        .maxRetries(3)
        .includes(Set.of(IllegalStateException.class))
        .delay(Duration.ofSeconds(1))
        .build();
```

필요한 import는 다음과 같습니다.

```java
import java.time.Duration;
import java.util.Set;

import org.springframework.core.retry.RetryPolicy;
```

각 설정의 의미는 다음과 같습니다.

| API | 역할 |
|---|---|
| maxRetries(3) | 최초 실행 이후 최대 3회 재시도 |
| includes() | 재시도 대상 예외 지정 |
| delay() | 재시도 사이의 기본 대기 시간 |
| build() | RetryPolicy 생성 |

Step에는 다음과 같이 적용합니다.

```java
.faultTolerant()
.retryPolicy(retryPolicy)
```

이렇게 하면 재시도 횟수와 예외 유형, 대기 시간을 하나의 정책으로 관리할 수 있습니다.

---

### backOffPolicy()

Spring Batch 5.x의 기존 FaultTolerantStepBuilder에서는 backOffPolicy()를 사용하여 재시도 사이의 대기 시간을 설정할 수 있습니다.

예를 들어 다음과 같습니다.

```java
.backOffPolicy(backOffPolicy)
```

이 설정은 Retry를 즉시 반복하지 않고 일정 시간 대기하도록 하는 데 사용합니다.

하지만 Spring Batch 6.x의 새로운 ChunkOrientedStepBuilder에서는 동일한 방식으로 backOffPolicy()를 설정하지 않습니다.

대신 Spring Framework의 RetryPolicy를 이용하여 지연 시간을 구성할 수 있습니다.

```java
RetryPolicy retryPolicy = RetryPolicy.builder()
        .maxRetries(3)
        .includes(Set.of(IllegalStateException.class))
        .delay(Duration.ofSeconds(3))
        .build();
```

이 설정은 재시도 사이에 3초의 대기 시간을 두는 방식입니다.

대기 시간은 외부 시스템의 부하나 장애 복구 특성을 고려하여 결정해야 합니다.

---

### noRollback()

Spring Batch 5.x의 기존 FaultTolerantStepBuilder에서는 특정 예외에 대해 Rollback을 방지하기 위한 noRollback() 설정을 제공합니다.

```java
.noRollback(ValidationException.class)
```

하지만 이 설정을 **예외가 발생해도 모든 데이터베이스 변경이 반드시 커밋된다는 의미로 이해해서는 안 됩니다.**

실제 Rollback 여부는 예외가 발생한 구간과 트랜잭션 상태에 영향을 받습니다.

특히 ItemWriter에서 발생한 예외는 이미 트랜잭션이나 데이터베이스 리소스를 정상적으로 사용할 수 없는 상태로 만들었을 수 있습니다.

따라서 Writer의 오류를 무조건 Rollback 없이 처리하는 것은 안전하지 않을 수 있습니다.

또한 Spring Batch 6.x의 새로운 ChunkOrientedStepBuilder에서는 기존 noRollback() API가 동일하게 제공되지 않습니다.

운영 환경에서는 Rollback을 피하는 것보다 **실패한 트랜잭션을 안전하게 종료하고, 재시도 또는 Skip을 통해 정합성을 유지하는 구조**를 우선 고려하는 것이 좋습니다.

---

### 구조

#### Spring Batch 5.x의 Fault Tolerance 내부 구조

Spring Batch 5.x의 기존 Chunk 기반 Step은 다음과 같은 클래스들을 중심으로 구성됩니다.

```text
SimpleStepBuilder

SimpleChunkProvider

SimpleChunkProcessor
```

Fault Tolerance를 활성화하면 다음과 같은 구현체가 사용됩니다.

```text
FaultTolerantStepBuilder

FaultTolerantChunkProvider

FaultTolerantChunkProcessor
```

이들 클래스는 기본적인 Chunk 처리 기능을 기반으로 Skip과 Retry 기능을 추가합니다.

#### 클래스 구조

```mermaid
classDiagram
    class SimpleStepBuilder
    class FaultTolerantStepBuilder

    class SimpleChunkProvider
    class FaultTolerantChunkProvider

    class SimpleChunkProcessor
    class FaultTolerantChunkProcessor

    SimpleStepBuilder <|-- FaultTolerantStepBuilder

    SimpleChunkProvider <|-- FaultTolerantChunkProvider

    SimpleChunkProcessor <|-- FaultTolerantChunkProcessor
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| SimpleStepBuilder | 일반적인 Chunk 기반 Step 구성 |
| FaultTolerantStepBuilder | Skip과 Retry 설정을 포함한 Step 구성 |
| SimpleChunkProvider | ItemReader를 이용하여 Chunk 생성 |
| FaultTolerantChunkProvider | Reader의 Skip 처리 지원 |
| SimpleChunkProcessor | Processor와 Writer 실행 |
| FaultTolerantChunkProcessor | Processor와 Writer의 Skip, Retry 처리 |

기본적인 Chunk 처리 구조를 확장하여 내결함성 기능을 제공하는 방식입니다.

---

### Spring Batch 6.x의 새로운 Chunk 처리 구조

Spring Batch 6.x에서는 새로운 Chunk 기반 Step 구현체인 `ChunkOrientedStep`이 정식으로 제공됩니다.

기존 ChunkOrientedTasklet과 TaskletStep 중심의 구조를 대체하기 위한 구현입니다.

따라서 Spring Batch 5.x의 FaultTolerantChunkProvider와 FaultTolerantChunkProcessor를 중심으로 설명한 내부 흐름을 Spring Batch 6.x에 그대로 적용해서는 안 됩니다.

새로운 구현에서는 ChunkOrientedStep이 Chunk 처리와 Fault Tolerance를 관리합니다.

```mermaid
flowchart TD
    A["StepBuilder"] --> B["ChunkOrientedStepBuilder"]

    B --> C["faultTolerant()"]

    C --> D["ChunkOrientedStep"]

    D --> E["ItemReader"]
    D --> F["ItemProcessor"]
    D --> G["ItemWriter"]

    E --> H["SkipPolicy"]

    F --> H
    F --> I["RetryPolicy"]

    G --> H
    G --> I
```

또한 Retry 구현 방식도 변경되었습니다.

Spring Batch 5.x에서는 Spring Retry 기반의 상태 유지 재시도 구조를 사용했습니다.

Spring Batch 6.x의 새로운 ChunkOrientedStep은 Spring Framework 7의 Retry 기능을 사용합니다.

이에 따라 Retry가 수행되는 방식과 트랜잭션 경계에도 차이가 발생할 수 있습니다.

따라서 내부 구조를 분석할 때는 사용 중인 Spring Batch 버전을 먼저 확인해야 합니다.

---

### Fault Tolerance의 전체 실행 흐름

이번에는 전통적인 Chunk 처리 구조를 기준으로 전체 동작을 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant Step as ChunkOrientedTasklet
    participant Provider as FaultTolerantChunkProvider
    participant Reader as ItemReader
    participant Processor as FaultTolerantChunkProcessor
    participant Retry as RetryTemplate
    participant ItemProcessor as ItemProcessor
    participant Writer as ItemWriter

    Step->>Provider: provide()

    loop Chunk 구성
        Provider->>Reader: read()

        alt Reader 예외 발생
            Reader-->>Provider: Exception
            Provider->>Provider: SkipPolicy 확인
        else 정상 읽기
            Reader-->>Provider: Item
        end
    end

    Provider-->>Step: Chunk

    Step->>Processor: process(Chunk)

    Processor->>Retry: execute()

    loop Item 처리
        Retry->>ItemProcessor: process(item)

        alt Processor 예외 발생
            ItemProcessor-->>Retry: Exception
            Retry->>Retry: RetryPolicy 확인
        else 정상 처리
            ItemProcessor-->>Retry: 결과 반환
        end
    end

    Retry->>Writer: write(Chunk)

    alt Writer 예외 발생
        Writer-->>Retry: Exception
        Retry->>Retry: Retry 또는 Skip 판단
    else 정상 완료
        Writer-->>Retry: 완료
    end
```

이 구조에서 중요한 부분은 다음과 같습니다.

**첫 번째는 ItemReader 처리 구간입니다.**

FaultTolerantChunkProvider가 데이터를 읽으면서 Skip 정책을 적용할 수 있습니다.

**두 번째는 ItemProcessor 처리 구간입니다.**

FaultTolerantChunkProcessor가 재시도와 Skip 정책을 적용합니다.

**세 번째는 ItemWriter 처리 구간입니다.**

Writer에서 오류가 발생하면 Retry 또는 Skip 정책에 따라 처리할 수 있습니다.

이 구조는 Spring Batch 5.x의 내부 흐름을 이해하는 데 적합합니다.

Spring Batch 6.x에서는 새로운 ChunkOrientedStep의 구현을 기준으로 분석해야 합니다.

---

### ItemReader에서 Skip이 발생하는 과정

이제 실제 데이터 처리 과정을 살펴보겠습니다.

다음과 같은 Reader가 있다고 가정하겠습니다.

```java
private int index = 0;

@Override
public String read() {

    int current = ++index;

    if (current == 1) {

        throw new IllegalArgumentException(
                "Reader Skip 대상"
        );
    }

    if (current > 3) {
        return null;
    }

    return "item" + current;
}
```

Reader는 다음과 같이 동작합니다.

| 호출 | 동작 |
|---:|---|
| 1 | IllegalArgumentException 발생 |
| 2 | item2 반환 |
| 3 | item3 반환 |
| 4 | null 반환 |

첫 번째 호출에서는 예외가 발생합니다.

이때 다음 Skip 정책이 설정되어 있다고 가정하겠습니다.

```java
.skip(IllegalArgumentException.class)
.skipLimit(2)
```

Spring Batch는 해당 예외가 Skip 대상인지 확인합니다.

Skip이 가능하다고 판단하면 해당 오류를 건너뛰고 다음 read()를 호출합니다.

```mermaid
flowchart TD
    A["Reader.read()"] --> B["index = 1"]

    B --> C["IllegalArgumentException"]

    C --> D["SkipPolicy 확인"]

    D --> E{"Skip 가능?"}

    E -->|"예"| F["ReadSkipCount 증가"]

    F --> G["다시 read()"]

    G --> H["item2 반환"]

    H --> I["item3 반환"]

    I --> J["Chunk 구성"]

    E -->|"아니요"| K["Step 실패"]
```

이렇게 하면 첫 번째 데이터의 오류 때문에 전체 Step이 즉시 종료되지 않습니다.

#### 주의사항

Reader에서 Skip을 적용할 때는 Reader가 내부 위치를 어떻게 관리하는지 중요합니다.

이번 예제에서는 예외가 발생하기 전에 index가 증가합니다.

따라서 다음 read() 호출에서는 다음 데이터로 이동합니다.

하지만 Reader가 예외 발생 후에도 같은 위치를 계속 읽는다면 같은 오류가 반복될 수 있습니다.

따라서 Reader의 Skip 처리에서는 **오류 발생 이후 읽기 위치가 어떻게 변경되는지** 반드시 확인해야 합니다.

---

### ItemProcessor에서 Retry가 발생하는 과정

이번에는 ItemProcessor에서 예외가 발생하는 상황을 살펴보겠습니다.

```java
@Override
public String process(String item) {

    throw new IllegalStateException(
            "Processor Retry 대상"
    );
}
```

이 Processor는 어떤 Item을 전달받더라도 IllegalStateException을 발생시킵니다.

다음 Retry 정책을 설정했다고 가정하겠습니다.

```java
.retry(IllegalStateException.class)
.retryLimit(1)
```

Spring Batch 6.x의 새로운 Chunk 구현에서는 최초 실행 이후 한 번 더 재시도할 수 있습니다.

따라서 일반적인 실행 흐름은 다음과 같습니다.

```text
item2 처리

최초 실행 → IllegalStateException

Retry 1회 → IllegalStateException

Retry 제한 초과
```

이후 해당 예외가 Skip 대상인지 확인합니다.

하지만 Skip 대상으로 등록한 예외는 다음과 같습니다.

```java
.skip(IllegalArgumentException.class)
```

Processor에서 발생한 예외는 IllegalStateException입니다.

따라서 Skip 대상이 아닙니다.

결과적으로 Step은 실패합니다.

```mermaid
flowchart TD
    A["ItemProcessor.process(item2)"] --> B["IllegalStateException"]

    B --> C["RetryPolicy 확인"]

    C --> D{"Retry 가능?"}

    D -->|"예"| E["process(item2) 재실행"]

    E --> F["다시 IllegalStateException"]

    F --> G["Retry 제한 초과"]

    G --> H["SkipPolicy 확인"]

    H --> I{"Skip 가능?"}

    I -->|"아니요"| J["Step FAILED"]

    I -->|"예"| K["Item Skip"]
```

이 사례는 Fault Tolerance를 활성화했다고 해서 모든 오류가 복구되는 것은 아니라는 사실을 보여줍니다.

설정된 Retry와 Skip 정책으로 해결할 수 없는 오류는 최종적으로 Step을 실패시킵니다.

---

### 예제

이번에는 실제 Spring Batch Job을 구현하겠습니다.

이번 예제에서는 다음과 같은 상황을 재현합니다.

#### 구현 요구사항

1. ItemReader가 문자열 데이터를 읽습니다.
2. 첫 번째 데이터에서 IllegalArgumentException을 발생시킵니다.
3. 해당 예외는 Skip하도록 설정합니다.
4. 이후 Reader는 item2와 item3을 반환합니다.
5. ItemProcessor에서는 IllegalStateException을 발생시킵니다.
6. 해당 예외는 Retry하도록 설정합니다.
7. Retry 제한을 초과하면 Step이 실패하도록 구성합니다.
8. ItemWriter는 정상 처리된 데이터를 출력하도록 구성합니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["item1 읽기"]

    B --> C["IllegalArgumentException"]

    C --> D["Skip"]

    D --> E["item2 읽기"]

    E --> F["ItemProcessor"]

    F --> G["IllegalStateException"]

    G --> H["Retry"]

    H --> I["재시도 실패"]

    I --> J["Skip 대상 아님"]

    J --> K["Step FAILED"]
```

이번 예제는 Java 21, Spring Boot 4.2, Spring Batch 6.1 환경을 기준으로 작성하겠습니다.

---

### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       │
     │       └── config
     │           └── FaultTolerantBatchConfig.java
     │
     └── resources
         └── application.yml
```

이번에는 오류 처리 구조를 이해하는 것이 목적이므로 별도의 도메인 클래스를 생성하지 않겠습니다.

String 타입의 데이터를 사용하겠습니다.

---

### 2. Gradle 설정

`build.gradle`을 다음과 같이 구성하겠습니다.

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

이번 예제에서는 H2를 Spring Batch 메타데이터 저장소로 사용하겠습니다.

---

### 3. ItemReader 구현

ItemReader는 첫 번째 데이터를 읽을 때 예외를 발생시키도록 구현하겠습니다.

```java
@Bean
@StepScope
public ItemReader<String> itemReader() {

    return new ItemReader<>() {

        private int index = 0;

        @Override
        public String read() {

            int current = ++index;

            if (current == 1) {

                throw new IllegalArgumentException(
                        "Reader Skip 대상"
                );
            }

            if (current > 3) {
                return null;
            }

            return "item" + current;
        }
    };
}
```

이 Reader는 첫 번째 호출에서 예외를 발생시킵니다.

```text
read() 1회

index = 1

IllegalArgumentException
```

이후 Skip 정책에 따라 다음 데이터를 읽을 수 있습니다.

```text
read() 2회 → item2

read() 3회 → item3

read() 4회 → null
```

따라서 정상적으로 반환되는 데이터는 두 건입니다.

---

### 4. ItemProcessor 구현

이번에는 모든 Item에 대해 IllegalStateException을 발생시키겠습니다.

```java
@Bean
public ItemProcessor<String, String> itemProcessor() {

    return item -> {

        System.out.println(
                "Processor 실행: " + item
        );

        throw new IllegalStateException(
                "Processor Retry 대상"
        );
    };
}
```

이 Processor는 어떤 Item이 전달되더라도 예외를 발생시킵니다.

따라서 Retry를 수행하더라도 정상적으로 처리되지 않습니다.

이러한 상황을 통해 Retry 제한 초과 이후의 동작을 확인하겠습니다.

---

### 5. ItemWriter 구현

ItemWriter는 정상적으로 처리된 데이터를 출력하도록 구성하겠습니다.

```java
@Bean
public ItemWriter<String> itemWriter() {

    return chunk -> {

        for (String item : chunk) {

            System.out.println(
                    "Writer 처리 결과: " + item
            );
        }
    };
}
```

다만 이번 예제에서는 Processor가 항상 실패하기 때문에 Writer까지 정상적으로 도달하지 못합니다.

---

### 6. Job과 Step 전체 구성

이제 Fault Tolerance 설정을 포함하여 Job과 Step을 구현하겠습니다.

`FaultTolerantBatchConfig.java`

```java
package com.example.batch.config;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class FaultTolerantBatchConfig {

    @Bean
    public Job faultTolerantJob(
            JobRepository jobRepository,
            Step faultTolerantStep
    ) {

        return new JobBuilder(
                "faultTolerantJob",
                jobRepository
        )
                .start(faultTolerantStep)
                .build();
    }

    @Bean
    public Step faultTolerantStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> itemReader,
            ItemProcessor<String, String> itemProcessor,
            ItemWriter<String> itemWriter
    ) {

        return new StepBuilder(
                "faultTolerantStep",
                jobRepository
        )
                .<String, String>chunk(3)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .faultTolerant()
                .skip(IllegalArgumentException.class)
                .skipLimit(2)
                .retry(IllegalStateException.class)
                .retryLimit(1)
                .build();
    }

    @Bean
    @StepScope
    public ItemReader<String> itemReader() {

        return new ItemReader<>() {

            private int index = 0;

            @Override
            public String read() {

                int current = ++index;

                if (current == 1) {

                    throw new IllegalArgumentException(
                            "Reader Skip 대상"
                    );
                }

                if (current > 3) {
                    return null;
                }

                return "item" + current;
            }
        };
    }

    @Bean
    public ItemProcessor<String, String> itemProcessor() {

        return item -> {

            System.out.println(
                    "Processor 실행: " + item
            );

            throw new IllegalStateException(
                    "Processor Retry 대상"
            );
        };
    }

    @Bean
    public ItemWriter<String> itemWriter() {

        return chunk -> {

            for (String item : chunk) {

                System.out.println(
                        "Writer 처리 결과: " + item
                );
            }
        };
    }
}
```

여기서 핵심 설정은 다음과 같습니다.

```java
.faultTolerant()
.skip(IllegalArgumentException.class)
.skipLimit(2)
.retry(IllegalStateException.class)
.retryLimit(1)
```

각 설정을 정리하면 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| faultTolerant() | 내결함성 처리 활성화 |
| skip(IllegalArgumentException.class) | Reader의 예외 Skip |
| skipLimit(2) | 최대 두 번의 Skip 허용 |
| retry(IllegalStateException.class) | Processor의 예외 Retry |
| retryLimit(1) | 최초 실행 이후 한 번 재시도 |

이렇게 하면 Reader의 IllegalArgumentException은 Skip할 수 있습니다.

반면 Processor의 IllegalStateException은 Retry하도록 설정됩니다.

---

### 7. Spring Boot 설정

`application.yml`을 작성하겠습니다.

```yaml
spring:
  application:
    name: spring-batch-fault-tolerance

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
    com.example.batch: INFO
```

H2는 Spring Batch의 실행 메타데이터를 저장하는 데 사용합니다.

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

이 명령은 Spring Boot 애플리케이션을 실행합니다.

등록된 Job이 실행되면서 Reader와 Processor의 예외가 발생합니다.

---

### 9. 실행 결과

이번 예제에서는 첫 번째 Reader 호출에서 IllegalArgumentException이 발생합니다.

하지만 해당 예외는 Skip 대상으로 등록되어 있습니다.

따라서 Reader는 다음 데이터로 진행합니다.

```text
Reader Skip 발생

IllegalArgumentException

다음 데이터 읽기
```

이후 item2가 반환됩니다.

```text
item2
```

ItemProcessor는 item2를 전달받습니다.

하지만 Processor는 IllegalStateException을 발생시킵니다.

```text
Processor 실행: item2

IllegalStateException
```

이 예외는 Retry 대상으로 등록되어 있습니다.

따라서 Retry 정책에 따라 다시 시도합니다.

```text
Processor 실행: item2

IllegalStateException
```

그러나 두 번째 실행에서도 동일한 예외가 발생합니다.

설정된 Retry 제한을 모두 소진했기 때문에 추가 재시도는 수행하지 않습니다.

이후 해당 예외가 Skip 대상인지 확인합니다.

현재 Skip 대상으로 등록된 예외는 IllegalArgumentException입니다.

하지만 실제 발생한 예외는 IllegalStateException입니다.

따라서 Skip할 수 없습니다.

결과적으로 Step은 실패합니다.

```text
Step Status = FAILED
```

이번 예제에서 중요한 점은 다음과 같습니다.

**Reader에서는 Skip이 성공했지만, Processor에서는 Retry가 실패하면서 최종적으로 Step이 실패했습니다.**

이러한 구조는 Fault Tolerance를 활성화하더라도 모든 예외를 무조건 복구하는 것은 아니라는 사실을 보여줍니다.

---

### 10. StepExecution의 처리 결과

Spring Batch는 StepExecution을 통해 처리 결과를 관리합니다.

대표적인 값은 다음과 같습니다.

| 항목 | 의미 |
|---|---|
| ReadCount | 정상적으로 읽은 Item 수 |
| WriteCount | 정상적으로 기록한 Item 수 |
| ReadSkipCount | Reader에서 Skip한 수 |
| ProcessSkipCount | Processor에서 Skip한 수 |
| WriteSkipCount | Writer에서 Skip한 수 |
| SkipCount | 전체 Skip 수 |
| RollbackCount | Rollback 발생 횟수 |
| Status | Step 실행 상태 |

이번 예제에서는 Reader에서 한 건의 Skip이 발생합니다.

Processor에서는 Retry를 수행하지만 최종적으로 오류가 해결되지 않습니다.

따라서 다음과 같은 결과를 예상할 수 있습니다.

```text
Reader Skip 발생

Processor Retry 발생

Processor Retry 제한 초과

Step FAILED
```

여기서 주의할 점은 Step이 실패하면서 Chunk 트랜잭션이 롤백될 수 있다는 것입니다.

따라서 StepExecution의 최종 ReadCount나 SkipCount가 단순히 메서드 호출 횟수와 정확히 일치한다고 가정해서는 안 됩니다.

특히 재처리나 Rollback이 발생하는 상황에서는 실제 메서드 호출 횟수와 최종 커밋된 처리 통계가 달라질 수 있습니다.

---

### Skip만 적용했을 때의 정상 처리

이번에는 Processor에서 예외를 발생시키지 않도록 변경해 보겠습니다.

```java
@Bean
public ItemProcessor<String, String> itemProcessor() {

    return String::toUpperCase;
}
```

Reader는 기존과 동일합니다.

따라서 첫 번째 데이터에서는 IllegalArgumentException이 발생합니다.

하지만 Skip 대상으로 등록되어 있으므로 건너뜁니다.

이후 item2와 item3을 정상적으로 읽습니다.

```text
item2

item3
```

Processor에서 대문자로 변환합니다.

```text
ITEM2

ITEM3
```

Writer에서는 다음 결과가 출력됩니다.

```text
Writer 처리 결과: ITEM2

Writer 처리 결과: ITEM3
```

이번에는 Processor에서 오류가 발생하지 않습니다.

따라서 Step이 정상적으로 완료될 수 있습니다.

예상 처리 결과는 다음과 같습니다.

| 항목 | 결과 |
|---|---:|
| ReadCount | 2 |
| WriteCount | 2 |
| ReadSkipCount | 1 |
| ProcessSkipCount | 0 |
| WriteSkipCount | 0 |
| SkipCount | 1 |
| Step Status | COMPLETED |

이처럼 Skip 기능은 일부 데이터를 처리 대상에서 제외하고 나머지 데이터를 정상적으로 처리하는 데 사용할 수 있습니다.

---

### Retry 후 정상 처리되는 경우

이번에는 Processor가 첫 번째 실행에서만 실패하고, 두 번째 실행에서는 정상 처리되도록 변경하겠습니다.

```java
@Bean
@StepScope
public ItemProcessor<String, String> itemProcessor() {

    AtomicInteger attempts = new AtomicInteger();

    return item -> {

        int currentAttempt =
                attempts.incrementAndGet();

        if ("item2".equals(item) && currentAttempt == 1) {

            throw new IllegalStateException(
                    "일시적인 오류"
            );
        }

        return item.toUpperCase();
    };
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.concurrent.atomic.AtomicInteger;
```

이 Processor는 item2를 처음 처리할 때만 예외를 발생시킵니다.

이후 같은 Item이 재시도되면 정상적으로 처리합니다.

```text
item2 최초 처리

IllegalStateException
```

```text
item2 재시도

ITEM2 반환
```

이렇게 하면 Retry를 통해 작업이 정상적으로 복구되는 상황을 확인할 수 있습니다.

다만 이 코드는 재시도 흐름을 확인하기 위한 예제입니다.

운영 환경에서는 단순한 AtomicInteger로 오류 발생 여부를 결정하는 방식보다, 실제 외부 시스템의 오류 유형을 기준으로 재시도하도록 설계해야 합니다.

---

### ItemWriter에서 Skip이 발생하는 과정

ItemWriter는 ItemReader나 ItemProcessor와 달리 Chunk 전체를 전달받습니다.

예를 들어 다음과 같습니다.

```text
Chunk<String>

[
    item1,
    item2,
    item3
]
```

Writer에서 item2 때문에 오류가 발생했다고 가정하겠습니다.

```java
@Override
public void write(Chunk<? extends String> chunk) {

    for (String item : chunk) {

        if ("item2".equals(item)) {

            throw new IllegalArgumentException(
                    "Writer 오류"
            );
        }

        save(item);
    }
}
```

이 경우 Spring Batch는 Chunk 전체를 Writer에 전달했기 때문에 어떤 Item이 실패 원인인지 추가적으로 확인해야 할 수 있습니다.

Spring Batch의 Fault Tolerance는 이러한 상황에서 **Chunk Scanning**과 같은 방식을 이용할 수 있습니다.

#### Chunk Scanning

Writer에서 Skip 가능한 예외가 발생하면 일반적으로 실패한 Chunk 트랜잭션을 롤백합니다.

이후 실패한 Chunk의 Item들을 개별적으로 다시 처리하면서 문제가 발생하는 Item을 확인합니다.

예를 들어 다음과 같습니다.

```mermaid
flowchart TD
    A["Chunk: item1, item2, item3"] --> B["ItemWriter.write()"]

    B --> C["item2에서 예외 발생"]

    C --> D["Chunk 트랜잭션 Rollback"]

    D --> E["Chunk Scanning"]

    E --> F["item1 개별 처리"]
    E --> G["item2 개별 처리"]
    E --> H["item3 개별 처리"]

    F --> I["정상 저장"]

    G --> J["Skip"]

    H --> K["정상 저장"]
```

이러한 방식은 Writer 오류가 발생하더라도 문제가 있는 Item만 제외하고 나머지 Item을 저장하는 데 도움이 됩니다.

다만 실제 처리 순서와 트랜잭션 경계는 Spring Batch 버전 및 Writer 구현에 따라 달라질 수 있습니다.

특히 JPA를 사용하는 경우에는 Flush 실패 이후 영속성 컨텍스트가 더 이상 정상적인 작업을 수행할 수 없는 상태가 될 수 있습니다.

따라서 실패한 트랜잭션을 정리하고 새로운 트랜잭션에서 Item을 다시 처리하는 것이 중요합니다.

---

### Retry와 트랜잭션의 관계

Fault Tolerance에서 가장 중요한 부분 중 하나는 Retry와 트랜잭션의 관계입니다.

일반적으로 Chunk 기반 Step에서는 Chunk 단위로 트랜잭션을 관리합니다.

예를 들어 Chunk Size가 3이라고 가정하겠습니다.

```text
Chunk

item1
item2
item3
```

정상적인 처리에서는 다음과 같은 흐름이 발생합니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant TX as TransactionManager
    participant Reader as ItemReader
    participant Processor as ItemProcessor
    participant Writer as ItemWriter
    participant DB as Database

    Step->>TX: 트랜잭션 시작

    loop Chunk Size
        Step->>Reader: read()
        Reader-->>Step: Item
    end

    loop 각 Item
        Step->>Processor: process(item)
        Processor-->>Step: 처리 결과
    end

    Step->>Writer: write(Chunk)

    Writer->>DB: 데이터 저장

    Step->>TX: Commit
```

하지만 처리 중 예외가 발생하면 Rollback이나 Retry가 필요할 수 있습니다.

여기서 Spring Batch 5.x와 6.x의 차이를 이해해야 합니다.

#### Spring Batch 5.x의 기존 Retry 구조

기존 구조에서는 처리 실패 후 Chunk 트랜잭션을 롤백하고, 새로운 트랜잭션에서 작업을 재시도하는 방식이 사용되었습니다.

이러한 상태 유지형 Retry는 트랜잭션 경계를 넘어서 재시도 상태를 관리할 수 있습니다.

#### Spring Batch 6.x의 새로운 Retry 구조

새로운 ChunkOrientedStep은 Spring Framework의 Retry 기능을 활용합니다.

이 구현에서는 실패한 Processor 또는 Writer 호출을 같은 Chunk 트랜잭션 안에서 다시 시도할 수 있습니다.

즉, 각 Retry 사이에 반드시 전체 Chunk 트랜잭션이 롤백되는 것은 아닙니다.

따라서 Retry를 수행하더라도 이미 트랜잭션이 Rollback-only 상태가 되었다면 정상적인 커밋이 불가능할 수 있습니다.

이러한 차이는 데이터베이스 장애를 처리할 때 중요합니다.

---

### 왜 일부 데이터베이스 오류는 Retry만으로 복구할 수 없을까?

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Chunk 트랜잭션 시작
    │
    ▼
INSERT 실행
    │
    ▼
데이터베이스 오류
    │
    ▼
트랜잭션 사용 불가능 상태
```

이때 동일한 트랜잭션 안에서 다시 INSERT를 실행한다고 해서 반드시 성공하는 것은 아닙니다.

데이터베이스가 이미 해당 트랜잭션을 실패 상태로 처리했을 수 있기 때문입니다.

특히 PostgreSQL에서는 트랜잭션 내부에서 특정 SQL 오류가 발생하면 이후 명령이 실패할 수 있습니다.

이런 상황에서는 단순히 같은 SQL을 다시 실행하기보다 트랜잭션을 롤백하고 새로운 트랜잭션에서 작업을 수행해야 할 수 있습니다.

따라서 Spring Batch 6.x의 새로운 Chunk 구현에서는 다음과 같은 사항을 고려해야 합니다.

| 오류 상황 | 검토할 처리 방식 |
|---|---|
| 외부 API의 일시적인 오류 | Retry |
| DB 트랜잭션이 정상적으로 유지되는 일시적 오류 | Retry 가능성 검토 |
| 트랜잭션이 실패 상태가 된 DB 오류 | Rollback 이후 재처리 필요 |
| 재처리해도 해결되지 않는 데이터 오류 | Skip 또는 실패 |
| 데이터 정합성을 위반하는 오류 | 실패 및 별도 조치 |

Retry를 설정할 때는 단순히 예외 클래스만 확인하는 것이 아니라 해당 오류가 트랜잭션에 미치는 영향까지 검토해야 합니다.

---

### Skip과 Retry를 함께 사용하는 경우

하나의 예외가 Retry와 Skip 대상 모두에 포함될 수도 있습니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
.faultTolerant()
.retry(IllegalStateException.class)
.retryLimit(2)
.skip(IllegalStateException.class)
.skipLimit(3)
```

이 경우 IllegalStateException은 Retry와 Skip 대상 모두에 해당합니다.

일반적으로 다음과 같은 처리를 기대할 수 있습니다.

```text
Item 처리
    │
    ▼
IllegalStateException
    │
    ▼
Retry 정책 확인
    │
    ▼
재시도
    │
    ▼
재시도 실패
    │
    ▼
Skip 정책 확인
    │
    ▼
Skip 가능 여부 판단
```

따라서 특정 오류에 대해 일정 횟수 재시도를 수행하고, 끝내 성공하지 못하면 해당 Item을 Skip하는 전략을 구성할 수 있습니다.

하지만 이러한 처리가 항상 적절한 것은 아닙니다.

예를 들어 결제 승인 작업에서는 Retry에 실패했다고 해서 해당 결제 데이터를 무조건 Skip하면 안 될 수 있습니다.

결제 승인 결과가 불확실한 상태에서 Skip하면 결제 상태와 내부 데이터가 불일치할 수 있기 때문입니다.

따라서 Skip과 Retry를 함께 설정할 때는 비즈니스적으로 오류를 무시해도 되는지 검토해야 합니다.

---

### Fault Tolerance에서 발생할 수 있는 주요 문제

#### 1. Retry가 중복 데이터 저장을 유발할 수 있다

다음과 같은 작업을 생각해 보겠습니다.

```text
외부 API 호출
    │
    ▼
처리 성공
    │
    ▼
응답 수신 실패
```

외부 API에서는 정상적으로 처리했지만, Spring Batch에서는 응답을 받지 못해 예외가 발생할 수 있습니다.

이때 동일한 요청을 Retry하면 외부 시스템에서는 중복 처리될 수 있습니다.

따라서 외부 API를 재시도할 때는 멱등성 키나 처리 이력을 함께 사용해야 합니다.

#### 2. Skip된 데이터가 누락될 수 있다

Skip은 오류가 발생한 데이터를 처리 대상에서 제외합니다.

따라서 Skip된 데이터가 실제 비즈니스적으로 중요한 데이터라면 결과에 문제가 발생할 수 있습니다.

예를 들어 정산 데이터 한 건을 Skip하면 전체 정산 금액이 달라질 수 있습니다.

따라서 Skip은 무조건 장애를 복구하는 기능이 아니라, **허용 가능한 데이터 제외 정책을 구현하는 기능**으로 이해해야 합니다.

#### 3. Retry 횟수가 과도하면 시스템 부하가 증가한다

외부 시스템에 오류가 발생했을 때 수천 건의 Item이 동시에 Retry를 수행하면 오히려 장애를 확대할 수 있습니다.

따라서 Retry에는 적절한 제한 횟수와 대기 시간이 필요합니다.

#### 4. Retry 대상 예외를 너무 넓게 설정하면 문제가 발생한다

다음과 같은 설정은 주의해야 합니다.

```java
.retry(Exception.class)
```

이 설정은 다양한 예외를 Retry 대상으로 포함할 수 있습니다.

하지만 모든 예외가 일시적인 오류는 아닙니다.

잘못된 데이터 형식이나 비즈니스 상태 오류처럼 재시도해도 해결되지 않는 오류는 Retry 대상에서 제외하는 것이 좋습니다.

---

### 실무에서의 활용

#### 1. 예외를 비즈니스 오류와 일시적 오류로 구분하자

Fault Tolerance를 설계할 때 가장 먼저 해야 할 일은 예외의 성격을 구분하는 것입니다.

예를 들어 다음과 같이 분류할 수 있습니다.

| 예외 유형 | 설명 | 권장 검토 |
|---|---|---|
| 데이터 형식 오류 | 입력 데이터 자체가 잘못됨 | Skip 또는 실패 |
| 필수값 누락 | 비즈니스 필수 데이터 부족 | Skip 또는 실패 |
| 일시적인 네트워크 오류 | 외부 시스템 연결 문제 | Retry |
| 일시적인 서비스 장애 | 외부 시스템 일시적 오류 | Retry |
| 인증 실패 | 인증 정보 오류 | 실패 |
| DB 제약 조건 위반 | 데이터 정합성 문제 | 실패 또는 별도 처리 |

예외를 무조건 Skip하거나 Retry하는 것보다 명확한 분류 정책을 적용하는 것이 중요합니다.

#### 2. Skip Limit은 비즈니스 정책에 따라 결정하자

Skip Limit을 지나치게 크게 설정하면 중요한 데이터가 대량으로 누락될 수 있습니다.

반면 지나치게 작게 설정하면 사소한 데이터 오류 때문에 전체 배치가 자주 실패할 수 있습니다.

따라서 데이터의 중요도와 허용 가능한 오류율을 기준으로 결정해야 합니다.

#### 3. Retry Limit은 외부 시스템의 특성을 고려하자

외부 API가 일시적인 오류를 반환할 때는 재시도가 효과적일 수 있습니다.

하지만 지속적인 장애 상황에서는 반복적인 Retry가 전체 처리 시간을 늘릴 수 있습니다.

따라서 최대 재시도 횟수와 대기 시간을 함께 설정하는 것이 좋습니다.

#### 4. Backoff와 Jitter를 고려하자

다수의 배치 작업이 동시에 재시도하면 특정 시점에 요청이 집중될 수 있습니다.

이를 방지하기 위해 재시도 사이에 대기 시간을 두고, 필요하다면 Jitter를 적용할 수 있습니다.

Jitter는 재시도 간격에 일정한 변동을 주는 방식입니다.

이러한 전략은 여러 시스템이 같은 시점에 재시도를 수행하면서 부하가 집중되는 현상을 줄이는 데 도움이 됩니다.

#### 5. Skip된 데이터는 별도로 추적하자

Skip된 데이터를 단순히 버리는 것은 위험할 수 있습니다.

운영 환경에서는 다음 정보를 남기는 것이 좋습니다.

```text
Job ID

Step ID

원본 데이터 식별자

오류 유형

오류 메시지

Skip 발생 시각
```

이러한 정보를 이용하면 이후 오류 데이터를 수정하거나 재처리할 수 있습니다.

#### 6. SkipListener를 활용하자

Spring Batch는 Skip 발생 시 호출되는 Listener를 제공합니다.

Spring Batch 6.x에서는 다음과 같은 인터페이스를 사용할 수 있습니다.

```java
public interface SkipListener<T, S> {

    default void onSkipInRead(Throwable t) {
    }

    default void onSkipInProcess(T item, Throwable t) {
    }

    default void onSkipInWrite(S item, Throwable t) {
    }
}
```

이를 구현하면 Skip된 데이터와 오류 정보를 추적할 수 있습니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
@Bean
public SkipListener<String, String> skipListener() {

    return new SkipListener<>() {

        @Override
        public void onSkipInRead(Throwable t) {

            System.out.println(
                    "Reader Skip: " + t.getMessage()
            );
        }

        @Override
        public void onSkipInProcess(
                String item,
                Throwable t
        ) {

            System.out.println(
                    "Processor Skip: " + item
            );
        }

        @Override
        public void onSkipInWrite(
                String item,
                Throwable t
        ) {

            System.out.println(
                    "Writer Skip: " + item
            );
        }
    };
}
```

Step에 다음과 같이 등록할 수 있습니다.

```java
.skipListener(skipListener)
```

다만 SkipListener는 Chunk의 트랜잭션 처리 과정과 연관되어 호출됩니다.

따라서 Listener 내부에서 별도의 데이터베이스에 Skip 이력을 저장하려면 트랜잭션 경계를 신중하게 설계해야 합니다.

특히 실패한 트랜잭션과 동일한 트랜잭션에 로그를 저장하면 해당 로그도 Rollback될 수 있습니다.

#### 7. RetryListener를 이용하여 재시도를 모니터링하자

RetryListener를 이용하면 재시도 발생 횟수와 실패 원인 등을 추적할 수 있습니다.

운영 환경에서는 다음과 같은 지표가 유용합니다.

```text
Retry 발생 횟수

Retry 성공 횟수

Retry 최종 실패 횟수

재시도 대상 예외

재시도 지연 시간
```

이러한 지표를 수집하면 특정 외부 시스템에서 반복적으로 오류가 발생하는지 확인할 수 있습니다.

#### 8. Reader의 상태 복원 가능성을 확인하자

Reader에서 예외가 발생한 이후 다시 read()를 호출하면 Reader 구현에 따라 다음 Item으로 이동할 수 있습니다.

따라서 Reader의 Skip 또는 Retry 정책을 적용하기 전에 읽기 위치가 어떻게 관리되는지 확인해야 합니다.

특히 Cursor 기반 Reader와 Paging 기반 Reader는 내부 상태 관리 방식이 다릅니다.

#### 9. Processor는 가능한 한 무상태로 설계하자

Retry 과정에서 Processor가 다시 실행될 수 있습니다.

따라서 Processor 내부에 변경 가능한 상태가 존재하면 동일한 Item을 처리할 때 다른 결과가 발생할 수 있습니다.

가능하면 동일한 입력에 대해 동일한 결과를 반환하도록 설계하는 것이 좋습니다.

#### 10. Writer의 외부 부작용을 고려하자

ItemWriter가 데이터베이스에 저장하는 작업만 수행한다면 Chunk 트랜잭션으로 변경 사항을 관리할 수 있습니다.

하지만 Writer가 외부 API 호출이나 메시지 발행을 수행한다면 데이터베이스 Rollback만으로는 이미 발생한 외부 부작용을 되돌릴 수 없습니다.

따라서 Outbox 패턴이나 멱등성 키를 활용하는 방식을 고려해야 합니다.

#### 11. 재시작 시 중복 처리를 방지하자

배치가 실패한 후 다시 실행되면 일부 Item이 재처리될 수 있습니다.

따라서 동일한 데이터가 여러 번 저장되지 않도록 고유 키나 처리 이력 등을 활용하는 것이 좋습니다.

특히 Retry와 Job 재시작은 서로 다른 개념이므로 두 상황 모두 고려해야 합니다.

#### 12. Skip과 Retry를 무조건 함께 사용하지 말자

Skip과 Retry를 함께 설정할 수 있지만 모든 예외에 두 기능을 모두 적용해야 하는 것은 아닙니다.

데이터 오류라면 Skip 또는 실패가 적절할 수 있습니다.

일시적인 시스템 오류라면 Retry가 적절할 수 있습니다.

오류의 성격에 따라 필요한 정책만 적용하는 것이 더 명확합니다.

---

### Spring Batch 5.x와 6.x의 주요 차이

Spring Batch 6.x에서는 Chunk 처리와 Fault Tolerance의 내부 구조가 크게 변경되었습니다.

| 항목 | Spring Batch 5.x 기존 구조 | Spring Batch 6.x 새로운 Chunk 구조 |
|---|---|---|
| Step 구성 | SimpleStepBuilder | ChunkOrientedStepBuilder |
| 내결함성 Builder | FaultTolerantStepBuilder | ChunkOrientedStepBuilder |
| Chunk 구현 | ChunkOrientedTasklet / TaskletStep | ChunkOrientedStep |
| Reader 처리 | FaultTolerantChunkProvider | ChunkOrientedStep |
| Processor/Writer 처리 | FaultTolerantChunkProcessor | ChunkOrientedStep |
| Retry 기반 | Spring Retry | Spring Framework Retry |
| Retry 방식 | 트랜잭션 간 상태 유지형 재시도 | 같은 Chunk 트랜잭션 내 재시도 가능 |
| retryLimit 의미 | 최초 실행 포함 전체 시도 횟수 | 최초 실행 이후 추가 재시도 횟수 |
| backOffPolicy() | 지원 | 새 Builder에서 동일 API 미지원 |
| noSkip() | 지원 | 새 Builder에서 동일 API 미지원 |
| noRetry() | 지원 | 새 Builder에서 동일 API 미지원 |
| noRollback() | 지원 | 새 Builder에서 동일 API 미지원 |

이 차이는 실제 배치 동작에 영향을 줄 수 있습니다.

따라서 기존 Spring Batch 5.x의 FaultTolerantStepBuilder를 사용하는 코드와 Spring Batch 6.x의 ChunkOrientedStepBuilder를 사용하는 코드를 동일하게 취급해서는 안 됩니다.

---

### 전체 구조

지금까지 살펴본 Fault Tolerance의 전체 처리 흐름을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Chunk Step"]

    B --> C["ItemReader"]

    C --> D{"Reader 예외?"}

    D -->|"예"| E["SkipPolicy 확인"]

    E -->|"Skip 가능"| F["다음 데이터 읽기"]

    E -->|"Skip 불가"| G["Step FAILED"]

    D -->|"아니요"| H["ItemProcessor"]

    F --> C

    H --> I{"Processor 예외?"}

    I -->|"예"| J["RetryPolicy 확인"]

    J -->|"Retry 가능"| K["Processor 재시도"]

    K --> I

    J -->|"Retry 불가"| L["SkipPolicy 확인"]

    L -->|"Skip 가능"| M["해당 Item 제외"]

    L -->|"Skip 불가"| G

    I -->|"아니요"| N["ItemWriter"]

    M --> N

    N --> O{"Writer 예외?"}

    O -->|"예"| P["Retry 또는 Skip 판단"]

    P --> Q["필요한 트랜잭션 처리"]

    Q --> R{"복구 가능?"}

    R -->|"아니요"| G

    R -->|"예"| S["처리 계속"]

    O -->|"아니요"| S

    S --> T["Chunk Commit"]

    T --> U["다음 Chunk"]
```

이 그림은 Fault Tolerance의 정책적 흐름을 설명하기 위한 개념도입니다.

실제 실행에서는 Retry와 Skip의 순서, Writer 재처리, 트랜잭션 Rollback 및 Commit 시점이 Spring Batch 버전과 내부 구현에 따라 달라질 수 있습니다.

특히 Spring Batch 6.x에서는 새로운 ChunkOrientedStep의 처리 방식을 기준으로 이해해야 합니다.

---

### 정리

Spring Batch의 Fault Tolerance는 배치 실행 중 오류가 발생했을 때 Skip과 Retry를 통해 가능한 범위에서 처리를 계속하도록 지원하는 기능입니다.

일반적인 Chunk 기반 Step에서는 ItemReader, ItemProcessor, ItemWriter가 순서대로 실행됩니다.

이 과정에서 예외가 발생하면 Step이 실패할 수 있습니다.

하지만 Fault Tolerance를 활성화하면 사전에 정의한 정책에 따라 오류를 처리할 수 있습니다.

Skip은 오류가 발생한 데이터를 건너뛰는 기능입니다.

ItemReader, ItemProcessor, ItemWriter에서 발생한 오류에 적용할 수 있습니다.

Retry는 일시적인 오류가 발생한 작업을 다시 시도하는 기능입니다.

재시도할 예외 유형과 최대 횟수를 설정할 수 있습니다.

또한 Spring Batch는 SkipPolicy와 RetryPolicy를 통해 보다 세밀한 정책을 제공하며, SkipListener와 RetryListener를 이용하여 오류 처리 과정을 추적할 수 있습니다.

이번 예제에서는 Reader가 첫 번째 데이터를 읽을 때 IllegalArgumentException을 발생시키도록 구현했습니다.

이 예외는 Skip 대상으로 등록되어 있었기 때문에 건너뛰고 다음 데이터를 읽을 수 있었습니다.

이후 Processor에서는 IllegalStateException을 발생시켰습니다.

이 예외는 Retry 대상으로 등록되어 있었기 때문에 재시도가 수행되었습니다.

하지만 Processor가 계속 예외를 발생시켰기 때문에 Retry 제한을 초과했습니다.

또한 해당 예외는 Skip 대상으로 등록되어 있지 않았습니다.

따라서 최종적으로 Step이 실패했습니다.

이러한 과정을 통해 **Fault Tolerance는 오류가 발생한 작업을 무조건 성공시키는 기능이 아니라, 설정한 정책에 따라 오류를 처리하는 기능**이라는 사실을 이해할 수 있습니다.

실무에서는 Fault Tolerance를 적용할 때 다음 사항을 함께 고려해야 합니다.

첫 번째는 오류의 성격입니다.

일시적인 오류인지, 데이터 자체의 오류인지 구분해야 합니다.

두 번째는 데이터 정합성입니다.

특정 데이터를 Skip해도 전체 비즈니스 결과에 문제가 없는지 검토해야 합니다.

세 번째는 트랜잭션 경계입니다.

Retry를 수행할 때 기존 트랜잭션이 여전히 정상적으로 사용 가능한지 확인해야 합니다.

네 번째는 멱등성입니다.

Retry나 Job 재시작 과정에서 동일한 작업이 여러 번 실행될 수 있기 때문에 중복 처리를 방지해야 합니다.

마지막으로 Spring Batch 버전에 따른 구현 차이를 확인해야 합니다.

Spring Batch 5.x와 6.x에서는 Chunk 기반 Step과 Retry의 내부 동작이 변경되었습니다.

특히 Spring Batch 6.x의 새로운 Chunk 구현에서는 Spring Framework Retry를 사용하며, retryLimit의 의미와 트랜잭션 처리 방식이 기존 구현과 다릅니다.

따라서 기존 코드를 새로운 버전으로 이전하거나 Fault Tolerance를 새롭게 구성할 때는 이러한 차이를 반드시 고려해야 합니다.

결국 Fault Tolerance를 안정적으로 활용하기 위해 가장 중요한 것은 **Skip과 Retry의 기능 자체보다 어떤 오류를 건너뛰고, 어떤 오류를 재시도하며, 어떤 오류에서 반드시 Step을 실패시켜야 하는지 명확한 정책을 설계하는 것**입니다.

#### 한 줄 요약

**Spring Batch Fault Tolerance는 Skip과 Retry를 이용하여 Chunk 처리 중 발생한 오류를 정책적으로 제어하는 내결함성 기능으로, 오류 유형별 처리 정책과 Skip·Retry 제한, 트랜잭션 Rollback, 멱등성 및 버전별 내부 동작 차이를 함께 고려해야 합니다.**

## Skip


### Spring Batch Skip의 동작 원리와 SkipPolicy 및 Reader·Processor·Writer 예외 처리 구현

Spring Batch는 대량의 데이터를 안정적으로 처리하기 위해 다양한 내결함성(Fault Tolerance) 기능을 제공합니다.

대표적인 기능은 `Skip`과 `Retry`입니다.

Retry가 실패한 작업을 다시 시도하는 기능이라면, Skip은 **특정 데이터에서 예외가 발생했을 때 해당 데이터의 처리를 건너뛰고 나머지 데이터를 계속 처리하도록 하는 기능**입니다.

예를 들어 다음과 같은 고객 데이터가 존재한다고 가정하겠습니다.

```text
Customer 1
Customer 2
Customer 3
Customer 4
Customer 5
```

데이터를 처리하는 과정에서 Customer 3에 잘못된 값이 존재한다면 어떻게 될까요?

별도의 예외 처리 정책이 없다면 Spring Batch는 예외를 전파하고 Step을 실패 처리할 수 있습니다.

```text
Customer 1 → 정상 처리
Customer 2 → 정상 처리
Customer 3 → 예외 발생
             │
             ▼
          Step FAILED
```

그러나 Customer 3의 오류가 비즈니스적으로 허용 가능한 오류라면 전체 작업을 중단할 필요가 없을 수 있습니다.

이 경우 Skip을 적용하면 다음과 같이 처리할 수 있습니다.

```text
Customer 1 → 정상 처리
Customer 2 → 정상 처리
Customer 3 → Skip
Customer 4 → 정상 처리
Customer 5 → 정상 처리
```

최종적으로 Customer 3을 제외한 나머지 데이터를 처리할 수 있습니다.

이러한 방식은 외부 데이터 수집, 대량 데이터 마이그레이션, 고객 정보 정제 등 일부 데이터 오류를 허용할 수 있는 배치에서 유용합니다.

하지만 Skip을 사용한다고 모든 오류를 무조건 무시할 수 있는 것은 아닙니다.

Spring Batch는 다음 두 가지 조건을 확인합니다.

1. 발생한 예외가 Skip 대상으로 등록되어 있는가?
2. 지금까지 Skip한 데이터의 개수가 허용된 제한을 초과하지 않았는가?

두 조건을 만족해야 해당 데이터를 건너뛸 수 있습니다.

이번에는 Skip의 기본 개념부터 `SkipPolicy`의 내부 구조, Reader·Processor·Writer별 처리 차이, 실제 실행 결과 및 버전별 API 차이까지 살펴보겠습니다.

---

### 개념

#### Skip이란?

`Skip`은 Chunk 기반 Step에서 데이터 처리 중 특정 예외가 발생했을 때 해당 데이터를 처리 대상에서 제외하고 작업을 이어갈 수 있도록 하는 기능입니다.

Spring Batch는 다음 세 가지 처리 구간에 Skip을 적용할 수 있습니다.

| 처리 구간 | Skip 가능 여부 | 주요 사례 |
|---|---|---|
| ItemReader | 가능 | 파일 파싱 오류, 데이터 읽기 오류 |
| ItemProcessor | 가능 | 데이터 검증 실패, 변환 오류 |
| ItemWriter | 가능 | 특정 데이터 저장 실패 |

Skip은 어떤 구간에서 예외가 발생하느냐에 따라 내부 동작 방식이 달라집니다.

특히 ItemWriter는 여러 Item을 하나의 Chunk로 전달받기 때문에 Reader나 Processor보다 복잡한 처리가 필요합니다.

#### Skip과 Filtering의 차이

Spring Batch에서는 ItemProcessor가 `null`을 반환하여 데이터를 제외할 수도 있습니다.

하지만 이것은 Skip과 다릅니다.

예를 들어 다음 코드를 살펴보겠습니다.

```java
@Override
public Customer process(Customer customer) {

    if (customer.isInactive()) {
        return null;
    }

    return customer;
}
```

이 코드는 비활성 고객을 처리 대상에서 제외합니다.

예외가 발생한 것은 아닙니다.

따라서 Skip이 아니라 Filtering입니다.

반면 다음 코드를 살펴보겠습니다.

```java
@Override
public Customer process(Customer customer) {

    if (customer.getEmail() == null) {
        throw new InvalidCustomerException(
                "이메일이 존재하지 않습니다."
        );
    }

    return customer;
}
```

이 코드는 잘못된 데이터를 발견하면 예외를 발생시킵니다.

해당 예외가 Skip 대상으로 등록되어 있다면 Skip이 수행될 수 있습니다.

두 기능을 비교하면 다음과 같습니다.

| 구분 | Filtering | Skip |
|---|---|---|
| 발생 조건 | Processor가 null 반환 | 예외 발생 |
| 주요 목적 | 정상적인 비즈니스 조건에 따라 제외 | 처리할 수 없는 데이터 제외 |
| 예외 발생 | 없음 | 있음 |
| 통계 | FilterCount | Read/Process/WriteSkipCount |
| Skip Limit 적용 | 적용되지 않음 | 적용됨 |
| 대표 사례 | 처리 대상이 아닌 고객 | 형식이 잘못된 고객 데이터 |

따라서 데이터를 제외해야 한다는 이유만으로 무조건 예외를 발생시키는 것은 적절하지 않습니다.

정상적인 제외 조건이라면 Filtering을, 예외적인 오류를 허용해야 한다면 Skip을 사용하는 것이 좋습니다.

---

### 왜 Skip을 사용하는가?

#### 1. 일부 데이터 오류 때문에 전체 배치가 중단되는 것을 방지하기 위해

100만 건의 데이터를 처리하는 배치에서 형식이 잘못된 데이터가 한 건 발생했다고 가정하겠습니다.

데이터의 중요도에 따라 해당 데이터만 제외하고 나머지를 처리하는 것이 적절할 수 있습니다.

Skip을 사용하면 이러한 정책을 구현할 수 있습니다.

#### 2. 데이터 오류와 시스템 오류를 구분하기 위해

모든 예외가 동일한 의미를 가지는 것은 아닙니다.

| 오류 | Skip 적합성 |
|---|---|
| 허용 가능한 파일 형식 오류 | 적합 |
| 처리 대상에서 제외할 수 있는 검증 오류 | 적합 |
| 잘못된 선택적 필드 값 | 적합할 수 있음 |
| 데이터베이스 연결 불가 | 일반적으로 부적합 |
| 필수 정산 데이터 누락 | 신중한 판단 필요 |
| 결제 금액 정합성 오류 | 일반적으로 부적합 |

특히 결제와 정산처럼 데이터 누락이 허용되지 않는 도메인에서는 Skip보다 전체 작업 실패가 더 안전할 수 있습니다.

#### 3. 허용 가능한 오류 수를 제한하기 위해

Skip은 단순히 특정 예외를 무시하는 기능이 아닙니다.

허용할 오류 개수를 제한할 수도 있습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
.skip(InvalidCustomerException.class)
.skipLimit(3)
```

이 설정은 특정 예외가 발생했을 때 최대 세 건의 데이터를 Skip하도록 허용합니다.

네 번째 Skip이 필요해지면 제한을 초과하여 Step이 실패합니다.

따라서 **Skip 대상 예외와 Skip Limit을 함께 설정하는 것이 중요합니다.**

---

### 주요 특징

### ItemReader에서 Skip이 동작하는 방식

ItemReader는 데이터를 한 건씩 반환합니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
item1
item2
item3
item4
item5
```

ItemReader가 item3을 읽는 과정에서 예외를 발생시킵니다.

```text
read() → item1
read() → item2
read() → Exception
read() → item4
read() → item5
```

해당 예외가 Skip 대상이라면 Spring Batch는 오류를 건너뛰고 읽기 작업을 이어갈 수 있습니다.

```mermaid
flowchart TD
    A["ItemReader.read()"] --> B{"예외 발생?"}

    B -->|"아니요"| C["Item 반환"]

    B -->|"예"| D["SkipPolicy 확인"]

    D --> E{"Skip 가능?"}

    E -->|"예"| F["ReadSkipCount 증가"]
    F --> G["다음 read() 호출"]

    E -->|"아니요"| H["Step 실패"]

    G --> A
```

여기서 중요한 부분이 있습니다.

**Reader에서 예외를 Skip한다고 해서 Spring Batch가 원본 데이터의 다음 위치로 자동 이동시켜 주는 것은 아닙니다.**

실제로 다음 데이터를 읽을 수 있는지는 Reader의 구현에 따라 달라집니다.

예를 들어 Reader가 내부 인덱스를 증가시킨 후 예외를 발생시키면 다음 호출에서 다음 데이터를 읽을 수 있습니다.

반면 Reader가 항상 같은 데이터에서 예외를 발생시킨다면 같은 오류가 반복될 수 있습니다.

따라서 사용자 정의 Reader를 구현할 때는 예외 발생 후 읽기 위치가 어떻게 관리되는지 확인해야 합니다.

---

### ItemProcessor에서 Skip이 동작하는 방식

ItemProcessor는 ItemReader가 읽은 데이터를 한 건씩 처리합니다.

예를 들어 Chunk에 다음 데이터가 포함되어 있다고 가정하겠습니다.

```text
Chunk
[
    item1,
    item2,
    item3,
    item4
]
```

ItemProcessor가 item2를 처리하다가 예외를 발생시킵니다.

```text
item1 → 성공
item2 → 예외 발생
```

이 예외가 Skip 대상이라면 최종 처리 결과에서 item2를 제외할 수 있습니다.

```text
item1 → 처리
item2 → Skip
item3 → 처리
item4 → 처리
```

여기서 버전별 내부 동작 차이를 이해해야 합니다.

#### Spring Batch 5.x의 기존 Chunk 처리 구조

기존 `FaultTolerantChunkProcessor` 중심 구조에서는 Processor 오류로 트랜잭션이 롤백되고, 이미 읽어 둔 Chunk를 재사용하여 처리하는 상황이 발생할 수 있습니다.

이 과정에서 앞서 처리한 Item이 다시 Processor를 통과하기도 합니다.

따라서 로그를 보면 동일한 Item이 여러 번 처리된 것처럼 보일 수 있습니다.

```text
첫 번째 처리

item1 → 성공
item2 → 예외
```

```text
재처리

item1 → 다시 처리될 수 있음
item2 → Skip
item3 → 처리
item4 → 처리
```

이때 Reader가 반드시 실제 파일이나 데이터베이스를 처음부터 다시 읽는 것은 아닙니다.

Spring Batch가 보관하고 있는 Chunk 데이터와 처리 상태를 사용하여 작업을 이어갈 수 있습니다.

#### Spring Batch 6.x의 새로운 Chunk 처리 구조

Spring Batch 6.x의 `ChunkOrientedStep`에서는 Reader와 Processor의 오류가 개별 Item에 영향을 주는 특성을 활용하여 Skip을 처리합니다.

따라서 Processor에서 Skip 가능한 예외가 발생했다고 해서 항상 기존 Chunk 전체를 처음부터 재처리한다고 이해해서는 안 됩니다.

**Processor의 재실행 여부와 재처리 범위는 Spring Batch 버전과 오류 발생 위치에 따라 달라집니다.**

특히 Writer 오류로 Chunk Scanning이 발생한 경우에는 Processor가 다시 호출될 수 있습니다.

이 부분은 Writer의 Skip에서 자세히 살펴보겠습니다.

---

### ItemWriter에서 Skip이 동작하는 방식

ItemWriter는 Reader나 Processor와 달리 Chunk 전체를 전달받습니다.

예를 들어 다음과 같습니다.

```text
Chunk
[
    item1,
    item2,
    item3,
    item4
]
```

Writer는 다음과 같이 호출됩니다.

```java
writer.write(chunk);
```

그런데 item3을 저장하는 과정에서 예외가 발생했다고 가정하겠습니다.

```text
item1 → 저장
item2 → 저장
item3 → 예외 발생
item4 → 처리되지 않음
```

이 상황에서는 문제가 있습니다.

Writer는 Chunk 전체를 전달받기 때문에 Spring Batch가 예외 정보만으로 어떤 Item이 실패 원인인지 항상 판단할 수 있는 것은 아닙니다.

따라서 Skip 가능한 Writer 오류가 발생하면 추가적인 처리 과정이 필요합니다.

이때 사용하는 대표적인 방식이 **Chunk Scanning**입니다.

#### Chunk Scanning

Chunk Scanning은 Writer에서 오류가 발생한 Chunk를 다시 처리하면서 실패한 Item을 식별하는 과정입니다.

Spring Batch 6.x의 새로운 Chunk 처리 모델에서는 Skip 가능한 Writer 오류가 발생하면 실패한 Chunk 트랜잭션을 롤백하고, 해당 Chunk의 Item들을 개별 트랜잭션에서 다시 시도합니다.

```mermaid
flowchart TD
    A["Chunk: item1, item2, item3, item4"] --> B["ItemWriter.write()"]

    B --> C["item3에서 예외 발생"]

    C --> D["Chunk 트랜잭션 Rollback"]

    D --> E["Chunk Scanning"]

    E --> F["item1 개별 저장"]
    F --> G["item2 개별 저장"]
    G --> H["item3 개별 저장 시도"]

    H --> I{"예외 발생?"}

    I -->|"예"| J["SkipPolicy 확인"]
    J --> K["item3 Skip"]

    K --> L["item4 개별 저장"]
    L --> M["처리 완료"]
```

이러한 방식은 문제가 있는 Item만 제외하고 나머지 데이터를 저장하는 데 도움이 됩니다.

다만 몇 가지 주의사항이 있습니다.

첫째, Writer가 처음 Chunk를 저장하다가 실패한 경우 기존 트랜잭션에서 수행한 변경 사항이 정상적으로 롤백되어야 합니다.

둘째, Chunk Scanning에서는 Writer가 여러 번 호출될 수 있습니다.

셋째, 외부 API 호출이나 메시지 발행처럼 데이터베이스 트랜잭션으로 되돌릴 수 없는 작업은 중복 처리될 수 있습니다.

따라서 Writer에서 Skip을 사용하려면 트랜잭션과 멱등성을 반드시 고려해야 합니다.

---

### SkipPolicy

Skip의 핵심은 `SkipPolicy`입니다.

SkipPolicy는 발생한 예외를 건너뛰어도 되는지 판단하는 인터페이스입니다.

Spring Batch 6.x에서는 다음과 같은 메서드를 제공합니다.

```java
public interface SkipPolicy {

    boolean shouldSkip(
            Throwable throwable,
            long skipCount
    ) throws SkipLimitExceededException;
}
```

각 인자의 의미는 다음과 같습니다.

| 인자 | 의미 |
|---|---|
| throwable | 발생한 예외 |
| skipCount | 현재까지 Skip한 개수 |
| 반환값 true | Skip 허용 |
| 반환값 false | Skip 불허 |
| SkipLimitExceededException | Skip 제한 초과 |

Spring Batch 5.x에서는 `skipCount`가 `int` 타입이지만, 새로운 6.x API에서는 `long` 타입을 사용합니다.

#### SkipPolicy의 판단 기준

SkipPolicy는 일반적으로 다음 두 가지를 확인합니다.

```text
1. 발생한 예외가 Skip 가능한 예외인가?

2. Skip Count가 Skip Limit보다 작은가?
```

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
.skip(InvalidCustomerException.class)
.skipLimit(2)
```

현재 Skip Count는 0입니다.

첫 번째 InvalidCustomerException이 발생했습니다.

```text
현재 Skip Count = 0

Skip Limit = 2

예외 타입 = InvalidCustomerException
```

예외 타입이 Skip 대상이고, 아직 제한에 도달하지 않았으므로 첫 번째 Skip을 허용합니다.

두 번째 예외가 발생할 때는 다음과 같습니다.

```text
현재 Skip Count = 1

Skip Limit = 2
```

여전히 Skip이 가능합니다.

세 번째 예외가 발생하면 다음과 같습니다.

```text
현재 Skip Count = 2

Skip Limit = 2
```

이미 허용된 두 건의 Skip을 사용했습니다.

따라서 세 번째 Skip은 허용되지 않습니다.

즉, 일반적인 제한 정책에서 핵심 조건은 다음과 같습니다.

```text
skippableException
        &&
skipCount < skipLimit
```

여기서 `skipCount`는 **현재 오류를 Skip하기 전까지 누적된 횟수**입니다.

따라서 `skipLimit(2)`는 두 번째 오류까지 허용하고 세 번째 오류에서 실패하도록 합니다.

---

### Skip Limit은 Reader·Processor·Writer의 합계로 계산한다

이번 내용에서 특히 중요한 부분입니다.

Skip Limit은 Reader, Processor, Writer에 각각 별도로 적용되지 않습니다.

**Step에서 발생한 전체 Skip 횟수에 적용됩니다.**

Spring Batch는 다음과 같은 통계를 관리합니다.

```text
ReadSkipCount

ProcessSkipCount

WriteSkipCount
```

전체 Skip Count는 다음과 같습니다.

```text
SkipCount
    =
ReadSkipCount
    +
ProcessSkipCount
    +
WriteSkipCount
```

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

| 구간 | Skip 횟수 |
|---|---:|
| ItemReader | 1 |
| ItemProcessor | 2 |
| ItemWriter | 1 |
| 합계 | 4 |

이 경우 전체 Skip Count는 4입니다.

따라서 `skipLimit(4)`로 설정했다면 네 건까지 건너뛸 수 있습니다.

하지만 다섯 번째 Skip이 필요해지면 제한을 초과하여 Step이 실패합니다.

이렇게 전체 Skip Count를 기준으로 제한하는 이유는 배치 결과에서 허용할 데이터 누락의 총량을 관리하기 위해서입니다.

---

### SkipPolicy의 주요 구현체

Spring Batch는 여러 SkipPolicy 구현체를 제공합니다.

대표적인 구현체는 다음과 같습니다.

| 구현체 | 역할 |
|---|---|
| `AlwaysSkipItemSkipPolicy` | 모든 예외를 Skip 대상으로 판단 |
| `NeverSkipItemSkipPolicy` | 어떤 예외도 Skip하지 않음 |
| `ExceptionClassifierSkipPolicy` | 예외 유형에 따라 다른 SkipPolicy 선택 |
| `CompositeSkipPolicy` | 여러 SkipPolicy 조합 |
| `LimitCheckingItemSkipPolicy` | 예외 타입과 Skip Count를 검사하는 기존 구현체 |
| `LimitCheckingExceptionHierarchySkipPolicy` | Spring Batch 6.x의 권장 제한 검사 구현체 |

각 구현체의 역할을 살펴보겠습니다.

#### AlwaysSkipItemSkipPolicy

모든 예외에 대해 Skip을 허용하는 정책입니다.

```java
SkipPolicy policy =
        new AlwaysSkipItemSkipPolicy();
```

내부적으로는 전달된 예외와 관계없이 Skip을 허용합니다.

하지만 운영 환경에서 무조건적인 Skip은 위험합니다.

예를 들어 데이터베이스 연결 장애로 모든 읽기 작업이 실패하는 상황에서도 계속 Skip을 시도할 수 있습니다.

또한 사용자 정의 SkipPolicy를 지정하면 기존의 Skip Limit 설정이 예상대로 적용되지 않을 수 있습니다.

따라서 이 정책은 제한적인 상황에서만 사용하는 것이 좋습니다.

#### NeverSkipItemSkipPolicy

모든 예외에 대해 Skip을 허용하지 않는 정책입니다.

```java
SkipPolicy policy =
        new NeverSkipItemSkipPolicy();
```

어떤 예외가 발생하더라도 해당 예외를 Skip하지 않습니다.

안전하게 오류를 전파해야 하는 상황에서 사용할 수 있습니다.

#### ExceptionClassifierSkipPolicy

예외 종류에 따라 다른 SkipPolicy를 선택하는 구현체입니다.

예를 들어 다음과 같은 정책을 구성할 수 있습니다.

```text
ValidationException
        │
        ▼
데이터 검증용 SkipPolicy
```

```text
BusinessException
        │
        ▼
비즈니스 오류용 SkipPolicy
```

이 구현체는 단순히 예외를 `true` 또는 `false`로 분류하는 것뿐 아니라, **예외 종류에 따라 실제 SkipPolicy 구현체를 선택하도록 구성할 수 있다는 점**이 특징입니다.

#### CompositeSkipPolicy

여러 SkipPolicy를 조합할 수 있습니다.

```java
SkipPolicy policy1 = ...;

SkipPolicy policy2 = ...;

CompositeSkipPolicy composite =
        new CompositeSkipPolicy(
                new SkipPolicy[] {
                        policy1,
                        policy2
                }
        );
```

여러 정책 중 하나라도 Skip을 허용하면 Skip 가능한 결과가 될 수 있습니다.

하지만 이 방식은 주의해야 합니다.

예를 들어 한 정책은 Skip Limit을 검사하고 다른 정책은 모든 예외를 허용한다면, 제한 정책을 우회할 위험이 있습니다.

따라서 여러 정책을 조합할 때는 어느 정책이 우선적으로 적용되고 어떤 결과를 반환하는지 명확히 검증해야 합니다.

---

### LimitCheckingItemSkipPolicy와 Spring Batch 6.x의 차이

기존 Spring Batch에서는 `LimitCheckingItemSkipPolicy`가 대표적인 SkipPolicy 구현체였습니다.

이 클래스는 Skip할 예외 타입과 최대 Skip 횟수를 검사합니다.

기존에는 다음과 같은 방식으로 구성할 수 있었습니다.

```java
Map<Class<? extends Throwable>, Boolean> skippableExceptions =
        new HashMap<>();

skippableExceptions.put(
        InvalidCustomerException.class,
        true
);

LimitCheckingItemSkipPolicy skipPolicy =
        new LimitCheckingItemSkipPolicy(
                3,
                skippableExceptions
        );
```

이 정책은 예외 유형과 제한 횟수를 함께 확인합니다.

그러나 Spring Batch 6.x에서는 해당 클래스가 Deprecated 처리되었습니다.

새로운 버전에서는 `LimitCheckingExceptionHierarchySkipPolicy`를 사용하는 것이 권장됩니다.

```java
SkipPolicy skipPolicy =
        new LimitCheckingExceptionHierarchySkipPolicy(
                Set.of(InvalidCustomerException.class),
                3
        );
```

Spring Batch 6.x에서 필요한 import는 다음과 같습니다.

```java
import java.util.Set;

import org.springframework.batch.core.step.skip.SkipPolicy;

import org.springframework.batch.core.step.skip.LimitCheckingExceptionHierarchySkipPolicy;
```

두 구현체를 비교하면 다음과 같습니다.

| 구분 | 기존 구현 | 새로운 구현 |
|---|---|---|
| 클래스 | LimitCheckingItemSkipPolicy | LimitCheckingExceptionHierarchySkipPolicy |
| 주요 사용 버전 | Spring Batch 5.x | Spring Batch 6.x |
| 예외 등록 | Map 기반 | Set 기반 |
| 예외 계층 검사 | 지원 | 지원 |
| Skip 제한 | 지원 | 지원 |
| Spring Batch 6.x 권장 여부 | Deprecated | 권장 |

따라서 Spring Batch 6.x 프로젝트라면 새로운 구현체를 사용하는 것이 좋습니다.

---

### 예제

이번에는 Reader, Processor, Writer에서 각각 예외가 발생하는 Spring Batch Job을 구현하겠습니다.

예제는 앞서 살펴본 세 가지 Skip 처리 방식과 Skip Limit의 관계를 확인하는 데 초점을 맞추겠습니다.

#### 구현 요구사항

다음과 같이 구성합니다.

1. ItemReader에서 1부터 16까지 문자열 데이터를 읽습니다.
2. Reader가 3을 읽을 때 예외를 발생시킵니다.
3. Processor는 6과 7을 처리할 때 예외를 발생시킵니다.
4. 정상 데이터는 음수로 변환합니다.
5. Writer는 -12를 저장할 때 예외를 발생시킵니다.
6. Skip 가능한 예외는 하나의 사용자 정의 예외로 통일합니다.
7. Chunk Size는 5로 설정합니다.
8. Skip Limit을 2, 3, 4로 변경하며 결과를 비교합니다.
9. 정상 처리한 데이터는 H2 데이터베이스에 저장합니다.
10. SkipListener를 통해 어떤 구간에서 데이터가 제외되었는지 확인합니다.

전체 처리 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader: 1~16"] --> B{"값 = 3?"}

    B -->|"예"| C["Read Skip"]
    B -->|"아니요"| D["ItemProcessor"]

    D --> E{"값 = 6 또는 7?"}

    E -->|"예"| F["Process Skip"]
    E -->|"아니요"| G["음수 변환"]

    G --> H["ItemWriter"]

    H --> I{"값 = -12?"}

    I -->|"예"| J["Write Skip"]
    I -->|"아니요"| K["H2 데이터베이스 저장"]

    C --> L["전체 Skip Count"]
    F --> L
    J --> L

    L --> M{"Skip Limit 초과?"}

    M -->|"예"| N["Step FAILED"]
    M -->|"아니요"| O["나머지 데이터 처리"]
```

이번 예제에서 중요한 점은 데이터베이스에 실제로 저장하도록 구성한다는 것입니다.

Writer에서 오류가 발생하면 트랜잭션 Rollback과 Chunk Scanning이 필요할 수 있기 때문입니다.

단순히 List에 데이터를 추가하는 방식으로 구현하면 데이터베이스 트랜잭션과 다른 결과가 나올 수 있습니다.

---

#### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── config
     │       │   └── SkipBatchConfig.java
     │       └── exception
     │           └── DemoSkippableException.java
     │
     └── resources
         ├── application.yml
         └── schema.sql
```

---

#### 2. Gradle 설정

Java 21과 Spring Boot 4.2, Spring Batch 6.1을 기준으로 구성합니다.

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
    testImplementation 'org.springframework.batch:spring-batch-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

이번 예제에서는 JDBC를 이용하여 데이터를 저장합니다.

H2는 Spring Batch 메타데이터와 실제 처리 결과를 저장하는 용도로 사용합니다.

---

#### 3. 예외 클래스 생성

Reader, Processor, Writer에서 사용할 예외를 생성합니다.

`DemoSkippableException.java`

```java
package com.example.batch.exception;

public class DemoSkippableException extends RuntimeException {

    public DemoSkippableException(String message) {
        super(message);
    }
}
```

이번에는 세 구간에서 동일한 예외 타입을 사용합니다.

따라서 Spring Batch의 Skip 설정도 간단하게 구성할 수 있습니다.

```java
.skip(DemoSkippableException.class)
```

---

#### 4. ItemReader 구현

ItemReader에서는 1부터 16까지 문자열 데이터를 반환하겠습니다.

단, 숫자 3을 읽을 때 예외를 발생시키겠습니다.

```java
@Bean
@StepScope
public ItemReader<String> itemReader() {

    return new ItemReader<>() {

        private int index = 0;

        @Override
        public String read() {

            int current = ++index;

            if (current > 16) {
                return null;
            }

            if (current == 3) {

                throw new DemoSkippableException(
                        "Reader에서 3번 데이터 오류"
                );
            }

            return String.valueOf(current);
        }
    };
}
```

이 Reader는 다음과 같이 동작합니다.

```text
read() → "1"

read() → "2"

read() → Exception

read() → "4"

read() → "5"

read() → "6"

...
```

세 번째 호출에서는 예외가 발생합니다.

하지만 인덱스가 이미 증가했기 때문에 다음 호출에서는 4를 반환합니다.

해당 예외가 Skip 대상으로 등록되어 있다면 Reader는 데이터를 계속 읽을 수 있습니다.

---

#### 5. ItemProcessor 구현

ItemProcessor에서는 6과 7을 처리할 때 예외를 발생시키겠습니다.

정상적인 데이터는 Integer로 변환한 후 음수로 변경합니다.

```java
@Bean
public ItemProcessor<String, Integer> itemProcessor() {

    return item -> {

        int value = Integer.parseInt(item);

        if (value == 6 || value == 7) {

            throw new DemoSkippableException(
                    "Processor에서 " + value + "번 데이터 오류"
            );
        }

        return -value;
    };
}
```

각 데이터의 처리 결과는 다음과 같습니다.

| 입력 | 처리 결과 |
|---:|---|
| 1 | -1 |
| 2 | -2 |
| 3 | Reader에서 제외 |
| 4 | -4 |
| 5 | -5 |
| 6 | Processor에서 제외 |
| 7 | Processor에서 제외 |
| 8 | -8 |

따라서 Processor에서 정상적으로 변환한 데이터만 Writer로 전달됩니다.

---

#### 6. 데이터베이스 테이블 생성

Writer에서 정상적으로 처리된 데이터를 저장할 테이블을 생성하겠습니다.

`schema.sql`

```sql
CREATE TABLE IF NOT EXISTS processed_items (
    processed_value INTEGER PRIMARY KEY
);
```

이번에는 단순히 음수로 변환한 결과만 저장하겠습니다.

PRIMARY KEY를 설정하여 동일한 값이 중복 저장되지 않도록 구성합니다.

---

#### 7. ItemWriter 구현

ItemWriter는 JDBC를 이용하여 데이터를 저장하겠습니다.

단, -12가 전달되면 예외를 발생시키겠습니다.

```java
@Bean
public ItemWriter<Integer> itemWriter(
        JdbcTemplate jdbcTemplate
) {

    return chunk -> {

        for (Integer item : chunk) {

            if (item == -12) {

                throw new DemoSkippableException(
                        "Writer에서 -12 데이터 오류"
                );
            }

            jdbcTemplate.update(
                    """
                    INSERT INTO processed_items (
                        processed_value
                    )
                    VALUES (?)
                    """,
                    item
            );
        }
    };
}
```

Writer가 -12를 만나면 예외가 발생합니다.

Spring Batch는 해당 예외가 Skip 가능한 예외인지 확인합니다.

Skip 가능하다면 실패한 Chunk를 롤백하고 Chunk Scanning을 통해 문제가 있는 Item을 제외할 수 있습니다.

이때 정상적으로 저장한 데이터는 실제 데이터베이스 트랜잭션을 사용하므로 롤백과 커밋의 영향을 받습니다.

---

#### 8. SkipListener 구현

이번에는 Skip 발생 위치를 확인하기 위해 SkipListener를 추가하겠습니다.

```java
@Bean
public SkipListener<String, Integer> skipListener() {

    return new SkipListener<>() {

        @Override
        public void onSkipInRead(Throwable throwable) {

            System.out.println(
                    "[READ SKIP] " + throwable.getMessage()
            );
        }

        @Override
        public void onSkipInProcess(
                String item,
                Throwable throwable
        ) {

            System.out.println(
                    "[PROCESS SKIP] item=" + item
            );
        }

        @Override
        public void onSkipInWrite(
                Integer item,
                Throwable throwable
        ) {

            System.out.println(
                    "[WRITE SKIP] item=" + item
            );
        }
    };
}
```

SkipListener는 다음 세 가지 메서드를 제공합니다.

| 메서드 | 역할 |
|---|---|
| onSkipInRead() | Reader에서 Skip 발생 |
| onSkipInProcess() | Processor에서 Skip 발생 |
| onSkipInWrite() | Writer에서 Skip 발생 |

주의할 점은 Listener가 예외 발생 즉시 호출된다고 보장되지 않는다는 것입니다.

Spring Batch는 Chunk의 트랜잭션 처리 상태를 고려하여 적절한 시점에 SkipListener를 호출합니다.

따라서 Listener 로그의 출력 시점과 실제 예외가 발생한 시점이 완전히 동일하지 않을 수 있습니다.

---

### Job과 Step 구성

이제 Reader, Processor, Writer를 연결하겠습니다.

`SkipBatchConfig.java`

```java
package com.example.batch.config;

import com.example.batch.exception.DemoSkippableException;

import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.core.listener.SkipListener;

import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.jdbc.core.JdbcTemplate;

import org.springframework.transaction.PlatformTransactionManager;

import org.springframework.beans.factory.annotation.Value;

@Configuration
public class SkipBatchConfig {

    @Bean
    public Job skipJob(
            JobRepository jobRepository,
            Step skipStep
    ) {

        return new JobBuilder("skipJob", jobRepository)
                .start(skipStep)
                .build();
    }

    @Bean
    public Step skipStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> itemReader,
            ItemProcessor<String, Integer> itemProcessor,
            ItemWriter<Integer> itemWriter,
            SkipListener<String, Integer> skipListener,
            @Value("${demo.skip-limit:4}") long skipLimit
    ) {

        return new StepBuilder("skipStep", jobRepository)
                .<String, Integer>chunk(5)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .faultTolerant()
                .skip(DemoSkippableException.class)
                .skipLimit(skipLimit)
                .skipListener(skipListener)
                .build();
    }

    @Bean
    @StepScope
    public ItemReader<String> itemReader() {

        return new ItemReader<>() {

            private int index = 0;

            @Override
            public String read() {

                int current = ++index;

                if (current > 16) {
                    return null;
                }

                if (current == 3) {
                    throw new DemoSkippableException(
                            "Reader에서 3번 데이터 오류"
                    );
                }

                return String.valueOf(current);
            }
        };
    }

    @Bean
    public ItemProcessor<String, Integer> itemProcessor() {

        return item -> {

            int value = Integer.parseInt(item);

            if (value == 6 || value == 7) {
                throw new DemoSkippableException(
                        "Processor에서 " + value + "번 데이터 오류"
                );
            }

            return -value;
        };
    }

    @Bean
    public ItemWriter<Integer> itemWriter(
            JdbcTemplate jdbcTemplate
    ) {

        return chunk -> {

            for (Integer item : chunk) {

                if (item == -12) {
                    throw new DemoSkippableException(
                            "Writer에서 -12 데이터 오류"
                    );
                }

                jdbcTemplate.update(
                        """
                        INSERT INTO processed_items (
                            processed_value
                        )
                        VALUES (?)
                        """,
                        item
                );
            }
        };
    }

    @Bean
    public SkipListener<String, Integer> skipListener() {

        return new SkipListener<>() {

            @Override
            public void onSkipInRead(Throwable throwable) {

                System.out.println(
                        "[READ SKIP] " + throwable.getMessage()
                );
            }

            @Override
            public void onSkipInProcess(
                    String item,
                    Throwable throwable
            ) {

                System.out.println(
                        "[PROCESS SKIP] item=" + item
                );
            }

            @Override
            public void onSkipInWrite(
                    Integer item,
                    Throwable throwable
            ) {

                System.out.println(
                        "[WRITE SKIP] item=" + item
                );
            }
        };
    }
}
```

여기서 중요한 설정은 다음과 같습니다.

```java
.faultTolerant()
.skip(DemoSkippableException.class)
.skipLimit(skipLimit)
.skipListener(skipListener)
```

`faultTolerant()`는 내결함성 처리를 활성화합니다.

`skip()`은 Skip할 예외 타입을 등록합니다.

`skipLimit()`은 Step 전체에서 허용할 최대 Skip 횟수를 설정합니다.

`skipListener()`는 Skip 발생 정보를 기록합니다.

---

### Spring Boot 설정

`application.yml`

```yaml
spring:
  application:
    name: spring-batch-skip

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

demo:
  skip-limit: 4
```

이번에는 Skip Limit을 설정 파일에서 변경할 수 있도록 구성했습니다.

따라서 Java 코드를 수정하지 않고 제한 횟수를 변경할 수 있습니다.

---

### Spring Boot 실행 클래스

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

실행 시 등록된 Job이 시작됩니다.

---

### Skip Limit에 따른 실행 결과

이제 Skip Limit을 2, 3, 4로 변경하면서 결과를 살펴보겠습니다.

#### skipLimit(2)

```yaml
demo:
  skip-limit: 2
```

예외는 다음 순서로 발생합니다.

```text
Reader → 3번 데이터 오류

Processor → 6번 데이터 오류

Processor → 7번 데이터 오류

Writer → -12 데이터 오류
```

첫 번째 Skip은 Reader에서 발생합니다.

```text
3 → READ SKIP
```

두 번째 Skip은 Processor에서 발생합니다.

```text
6 → PROCESS SKIP
```

이제 전체 Skip Count는 2입니다.

세 번째 오류는 Processor에서 발생합니다.

```text
7 → PROCESS ERROR
```

하지만 Skip Limit이 2이므로 세 번째 데이터는 Skip할 수 없습니다.

따라서 Step이 실패합니다.

```text
ReadSkipCount    = 1
ProcessSkipCount = 1
WriteSkipCount   = 0

Step Status = FAILED
```

위 카운트는 오류가 발생한 위치를 기준으로 설명한 결과입니다. 실제 최종 메타데이터 값은 트랜잭션 롤백과 실행 상태에 영향을 받을 수 있습니다.

---

#### skipLimit(3)

```yaml
demo:
  skip-limit: 3
```

이제 세 건의 Skip을 허용합니다.

첫 번째는 Reader입니다.

```text
3 → READ SKIP
```

두 번째는 Processor입니다.

```text
6 → PROCESS SKIP
```

세 번째 역시 Processor입니다.

```text
7 → PROCESS SKIP
```

여기까지는 정상적으로 건너뛸 수 있습니다.

이후 데이터 처리가 계속 진행됩니다.

그런데 Writer에서 -12를 저장하려고 하면 예외가 발생합니다.

```text
-12 → WRITE ERROR
```

네 번째 Skip이 필요하지만 Skip Limit은 3입니다.

따라서 Step이 실패합니다.

```text
ReadSkipCount    = 1
ProcessSkipCount = 2
WriteSkipCount   = 0

Step Status = FAILED
```

Writer에서 예외가 발생했더라도 Skip이 확정되지 않으면 성공적인 Write Skip으로 집계되지 않을 수 있습니다.

---

#### skipLimit(4)

```yaml
demo:
  skip-limit: 4
```

이번에는 네 건까지 Skip할 수 있습니다.

따라서 다음과 같이 처리됩니다.

```text
3   → READ SKIP

6   → PROCESS SKIP

7   → PROCESS SKIP

-12 → WRITE SKIP
```

이후 나머지 데이터는 정상적으로 처리됩니다.

최종적으로 다음 데이터가 저장됩니다.

```text
-1
-2
-4
-5
-8
-9
-10
-11
-13
-14
-15
-16
```

총 12건입니다.

처음 입력 데이터는 16건입니다.

이 중 네 건이 제외되었습니다.

```text
전체 데이터 = 16건

Skip 데이터 = 4건

최종 저장 데이터 = 12건
```

정상 완료되었다면 Step의 주요 처리 통계는 다음과 같습니다.

| 항목 | 건수 |
|---|---:|
| ReadCount | 15 |
| ReadSkipCount | 1 |
| ProcessSkipCount | 2 |
| WriteSkipCount | 1 |
| SkipCount | 4 |
| WriteCount | 12 |
| Step Status | COMPLETED |

ReadCount가 16이 아니라 15인 이유는 Reader에서 숫자 3을 정상 Item으로 반환하지 못했기 때문입니다.

최종 저장 데이터를 확인하려면 다음 SQL을 사용할 수 있습니다.

```sql
SELECT processed_value
FROM processed_items
ORDER BY processed_value DESC;
```

결과는 다음과 같습니다.

```text
-1
-2
-4
-5
-8
-9
-10
-11
-13
-14
-15
-16
```

이처럼 Skip Limit에 따라 동일한 배치에서도 실행 결과가 달라집니다.

---

### Skip Limit에 따른 결과 비교

세 가지 설정을 비교하면 다음과 같습니다.

| Skip Limit | Reader Skip | Processor Skip | Writer Skip | 최종 상태 |
|---:|---:|---:|---:|---|
| 2 | 1 | 1 | 0 | FAILED |
| 3 | 1 | 2 | 0 | FAILED |
| 4 | 1 | 2 | 1 | COMPLETED |

중요한 점은 다음과 같습니다.

**Skip Limit은 발생한 예외의 총횟수에 적용되는 것이 아니라 실제로 허용된 Skip의 누적 횟수를 기준으로 관리됩니다.**

따라서 같은 Item이 재처리 과정에서 여러 번 예외를 발생시키더라도 단순히 예외 발생 횟수만 세어 Skip Count로 계산하면 안 됩니다.

---

### 사용자 정의 SkipPolicy

지금까지는 `skip()`과 `skipLimit()`을 사용했습니다.

이번에는 SkipPolicy를 직접 생성하여 동일한 기능을 구현하겠습니다.

Spring Batch 6.x에서는 다음과 같이 작성할 수 있습니다.

```java
@Bean
public SkipPolicy customSkipPolicy() {

    return new LimitCheckingExceptionHierarchySkipPolicy(
            Set.of(DemoSkippableException.class),
            4
    );
}
```

그리고 Step에 다음과 같이 설정합니다.

```java
.faultTolerant()
.skipPolicy(customSkipPolicy)
```

이 방식은 다음 설정과 유사한 목적을 가집니다.

```java
.faultTolerant()
.skip(DemoSkippableException.class)
.skipLimit(4)
```

차이점은 SkipPolicy 객체를 직접 생성하여 전달한다는 것입니다.

#### skipPolicy() 사용 시 주의사항

사용자 정의 SkipPolicy를 설정하면 Builder가 기본적으로 구성하는 제한 검사 방식이 그대로 적용된다고 가정해서는 안 됩니다.

따라서 사용자 정의 정책에서는 Skip Count 제한을 직접 처리해야 합니다.

예를 들어 다음 정책을 살펴보겠습니다.

```java
SkipPolicy customPolicy = (throwable, skipCount) -> {

    return throwable instanceof DemoSkippableException;
};
```

이 코드는 예외 타입만 확인합니다.

Skip Count를 확인하지 않습니다.

따라서 설정한 다른 제한값과 무관하게 Skip이 계속 허용될 수 있습니다.

운영 환경에서는 반드시 제한 횟수도 함께 검사해야 합니다.

---

### SkipPolicy 직접 구현하기

이번에는 인터페이스를 직접 구현하겠습니다.

다음 정책을 구성한다고 가정하겠습니다.

- DemoSkippableException만 Skip한다.
- 최대 네 건까지 Skip한다.
- 그 외 예외는 Skip하지 않는다.

코드는 다음과 같습니다.

```java
public class CustomSkipPolicy implements SkipPolicy {

    private static final long SKIP_LIMIT = 4;

    @Override
    public boolean shouldSkip(
            Throwable throwable,
            long skipCount
    ) {

        if (!(throwable instanceof DemoSkippableException)) {
            return false;
        }

        if (skipCount < 0) {
            return true;
        }

        return skipCount < SKIP_LIMIT;
    }
}
```

여기서 중요한 부분은 다음과 같습니다.

```java
if (skipCount < 0) {
    return true;
}
```

Spring Batch는 특정 예외가 Skip 가능한지 확인하기 위해 음수의 skipCount를 전달할 수 있습니다.

따라서 사용자 정의 SkipPolicy에서는 음수값이 전달되는 경우도 고려하는 것이 좋습니다.

이 정책은 예외 유형을 검사한 후 Skip Count가 제한값보다 작은 경우에만 Skip을 허용합니다.

이제 Step에 다음과 같이 적용할 수 있습니다.

```java
.faultTolerant()
.skipPolicy(new CustomSkipPolicy())
```

이처럼 SkipPolicy를 직접 구현하면 복잡한 비즈니스 규칙도 적용할 수 있습니다.

---

### SkipPolicy 단위 테스트

이번에는 제한 정책이 의도대로 동작하는지 테스트하겠습니다.

```java
import java.util.Set;

import org.junit.jupiter.api.Test;

import org.springframework.batch.core.step.skip.SkipPolicy;
import org.springframework.batch.core.step.skip.SkipLimitExceededException;
import org.springframework.batch.core.step.skip.LimitCheckingExceptionHierarchySkipPolicy;

import static org.junit.jupiter.api.Assertions.*;

class SkipPolicyTest {

    @Test
    void SkipLimit이_2이면_두_건까지만_허용한다() {

        SkipPolicy policy =
                new LimitCheckingExceptionHierarchySkipPolicy(
                        Set.of(IllegalArgumentException.class),
                        2
                );

        IllegalArgumentException exception =
                new IllegalArgumentException("데이터 오류");

        assertTrue(
                policy.shouldSkip(exception, 0)
        );

        assertTrue(
                policy.shouldSkip(exception, 1)
        );

        assertThrows(
                SkipLimitExceededException.class,
                () -> policy.shouldSkip(exception, 2)
        );
    }

    @Test
    void 등록되지_않은_예외는_Skip하지_않는다() {

        SkipPolicy policy =
                new LimitCheckingExceptionHierarchySkipPolicy(
                        Set.of(IllegalArgumentException.class),
                        2
                );

        assertFalse(
                policy.shouldSkip(
                        new IllegalStateException("시스템 오류"),
                        0
                )
        );
    }
}
```

첫 번째 테스트는 Skip Limit을 초과하는 경우를 검증합니다.

두 번째 테스트는 등록되지 않은 예외가 Skip되지 않는지 확인합니다.

이러한 단위 테스트를 통해 실제 Job을 실행하기 전에 SkipPolicy의 동작을 검증할 수 있습니다.

---

### 실무에서의 활용

#### 1. Skip 가능한 예외를 명확하게 구분하자

가장 중요한 것은 어떤 예외를 Skip할지 결정하는 것입니다.

일반적인 Exception 전체를 Skip 대상으로 등록하는 것은 위험합니다.

```java
.skip(Exception.class)
```

이렇게 설정하면 의도하지 않은 시스템 오류까지 Skip 대상에 포함될 수 있습니다.

따라서 가능한 한 구체적인 예외 클래스를 지정하는 것이 좋습니다.

#### 2. Skip Limit을 데이터 중요도에 맞게 설정하자

고객 정보 정제 배치와 정산 배치는 허용 가능한 오류 수준이 다릅니다.

따라서 동일한 Skip Limit을 일괄적으로 적용하기보다 데이터 특성에 맞게 결정해야 합니다.

#### 3. Skip된 데이터는 반드시 추적하자

Skip된 데이터를 단순히 버리면 나중에 오류 원인을 확인하기 어렵습니다.

운영 환경에서는 다음 정보를 남기는 것이 좋습니다.

```text
JobExecutionId
StepExecutionId
원본 데이터 식별자
오류 구간
예외 클래스
오류 메시지
Skip 발생 시각
```

Reader에서 오류가 발생해 Item 객체를 생성하지 못한 경우에는 파일명과 줄 번호, 원본 레코드 식별자 등으로 오류 대상을 추적하는 방법을 고려할 수 있습니다.

#### 4. Writer의 트랜잭션을 확인하자

Writer가 데이터베이스에 데이터를 저장한다면 Spring Batch의 Chunk 트랜잭션에 정상적으로 참여하는지 확인해야 합니다.

특히 Writer가 여러 건의 데이터를 저장하다가 오류를 발생시키는 경우 기존 변경사항이 롤백되어야 합니다.

#### 5. Writer의 외부 부작용을 방지하자

Writer가 외부 API 호출이나 메시지 발행을 수행한다면 Chunk Rollback만으로 이전 작업을 취소할 수 없습니다.

따라서 멱등성 키, 중복 처리 방지 및 Outbox 패턴 등을 고려해야 합니다.

#### 6. Processor를 가능한 한 무상태로 설계하자

Processor는 Retry 또는 Chunk Scanning 과정에서 다시 실행될 수 있습니다.

따라서 Processor 내부에서 카운터를 증가시키거나 외부 시스템을 변경하면 예상하지 못한 결과가 발생할 수 있습니다.

#### 7. Reader의 오류 발생 위치를 관리하자

Reader가 같은 데이터에서 계속 예외를 발생시키면 정상적으로 다음 데이터로 진행하지 못할 수 있습니다.

사용자 정의 Reader에서는 예외 발생 후 읽기 위치가 어떻게 변경되는지 반드시 확인해야 합니다.

#### 8. SkipListener와 트랜잭션의 관계를 고려하자

SkipListener에서 데이터베이스에 오류 이력을 저장한다면 해당 저장 작업이 어떤 트랜잭션에 참여하는지 확인해야 합니다.

실패한 Chunk와 동일한 트랜잭션에 저장하면 오류 이력도 함께 롤백될 수 있습니다.

#### 9. Skip Count와 예외 발생 횟수를 구분하자

동일한 Item이 여러 번 처리되면서 예외가 여러 번 발생할 수 있습니다.

하지만 Skip Count는 단순한 메서드 예외 발생 횟수가 아닙니다.

따라서 로그에 오류가 여러 번 출력되더라도 실제 Skip Count와 동일하다고 판단해서는 안 됩니다.

#### 10. Chunk Scanning에 따른 성능 저하를 고려하자

Writer에서 Skip 가능한 오류가 발생하면 실패한 Chunk를 개별적으로 다시 처리할 수 있습니다.

따라서 Writer 오류가 자주 발생하면 처리 시간이 증가할 수 있습니다.

특히 Chunk Size가 큰 경우 재처리 비용이 상당할 수 있습니다.

#### 11. 사용자 정의 SkipPolicy에는 제한 조건을 포함하자

사용자 정의 SkipPolicy는 개발자가 직접 Skip 여부를 결정합니다.

따라서 기본 Skip Limit이 자동으로 보장된다고 가정해서는 안 됩니다.

예외 타입과 제한 횟수를 모두 검증하도록 구성하는 것이 안전합니다.

#### 12. Skip 결과가 비즈니스 정합성에 미치는 영향을 검토하자

정산이나 결제와 같이 데이터의 완전성이 중요한 시스템에서는 한 건을 Skip하는 것만으로도 최종 결과가 잘못될 수 있습니다.

따라서 이런 도메인에서는 Skip보다 전체 작업을 실패시키고 재처리하는 전략이 더 적절할 수 있습니다.

---

### Spring Batch 5.x와 6.x의 차이

Skip의 개념은 유지되지만 내부 구현과 일부 API가 변경되었습니다.

| 항목 | Spring Batch 5.x | Spring Batch 6.x |
|---|---|---|
| 주요 Step 구현 | TaskletStep 기반 Chunk 처리 | 새로운 ChunkOrientedStep 제공 |
| Fault Tolerance | FaultTolerantStepBuilder | ChunkOrientedStepBuilder에서 구성 가능 |
| SkipPolicy | 지원 | 지원 |
| SkipPolicy의 skipCount | int | long |
| LimitCheckingItemSkipPolicy | 사용 | Deprecated |
| LimitCheckingExceptionHierarchySkipPolicy | 미지원 | 지원 |
| skip() | 지원 | 지원 |
| skipLimit() | 지원 | 지원 |
| skipPolicy() | 지원 | 지원 |
| noSkip() | 지원 | 새로운 Chunk Builder에 동일 API 없음 |
| Writer Chunk Scanning | 지원 | 지원 |

Spring Batch 6.x에서는 다음과 같이 구성할 수 있습니다.

```java
return new StepBuilder("skipStep", jobRepository)
        .<String, Integer>chunk(5)
        .transactionManager(transactionManager)
        .reader(reader)
        .processor(processor)
        .writer(writer)
        .faultTolerant()
        .skip(DemoSkippableException.class)
        .skipLimit(4)
        .build();
```

기존 Spring Batch 5.x 코드에서는 다음과 같은 구성을 사용했습니다.

```java
return new StepBuilder("skipStep", jobRepository)
        .<String, Integer>chunk(5, transactionManager)
        .reader(reader)
        .processor(processor)
        .writer(writer)
        .faultTolerant()
        .skip(DemoSkippableException.class)
        .skipLimit(4)
        .build();
```

두 코드는 유사하지만 사용되는 Chunk 처리 구현체와 내부 예외 처리 흐름이 달라질 수 있습니다.

따라서 기존 코드를 새로운 버전으로 이전할 때는 API뿐 아니라 트랜잭션과 재처리 동작도 검증해야 합니다.

---

### 전체 구조

지금까지 살펴본 Skip의 전체 처리 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Chunk Step"]

    B --> C["ItemReader"]

    C --> D{"Reader 예외?"}

    D -->|"예"| E["SkipPolicy"]
    E --> F{"Skip 가능?"}

    F -->|"예"| G["Read Skip"]
    G --> C

    F -->|"아니요"| Z["Step FAILED"]

    D -->|"아니요"| H["ItemProcessor"]

    H --> I{"Processor 예외?"}

    I -->|"예"| J["SkipPolicy"]
    J --> K{"Skip 가능?"}

    K -->|"예"| L["Process Skip"]
    L --> M["다음 Item 처리"]

    K -->|"아니요"| Z

    I -->|"아니요"| N["ItemWriter"]

    M --> N

    N --> O{"Writer 예외?"}

    O -->|"예"| P["Chunk Rollback"]

    P --> Q["Chunk Scanning"]

    Q --> R{"개별 Item Skip 가능?"}

    R -->|"예"| S["Write Skip"]
    R -->|"아니요"| Z

    O -->|"아니요"| T["Chunk Commit"]

    S --> T

    T --> U["다음 Chunk"]
```

이 그림은 Skip의 주요 판단 흐름을 표현한 것입니다.

실제 처리에서는 SkipPolicy와 트랜잭션 관리자, 예외 발생 위치, Spring Batch 버전에 따라 세부 실행 순서가 달라질 수 있습니다.

---

### 정리

Spring Batch의 Skip은 데이터 처리 중 특정 예외가 발생했을 때 해당 데이터를 건너뛰고 나머지 데이터를 계속 처리할 수 있도록 지원하는 기능입니다.

Skip은 ItemReader, ItemProcessor, ItemWriter에서 모두 사용할 수 있습니다.

ItemReader에서는 읽기 과정에서 발생한 오류를 건너뛰고 다음 데이터를 읽을 수 있습니다.

ItemProcessor에서는 데이터 가공 중 발생한 오류를 Skip하여 해당 Item을 최종 결과에서 제외할 수 있습니다.

ItemWriter에서는 Chunk 전체를 전달받기 때문에 오류가 발생하면 문제가 있는 Item을 식별하기 위한 Chunk Scanning 과정이 필요할 수 있습니다.

이러한 Skip 여부를 결정하는 핵심 구성 요소가 SkipPolicy입니다.

SkipPolicy는 발생한 예외가 Skip 가능한 유형인지, 지금까지의 Skip 횟수가 제한을 초과하지 않았는지 확인합니다.

또한 Skip Limit은 Reader, Processor, Writer에서 발생한 Skip 횟수의 합계를 기준으로 적용됩니다.

예를 들어 Skip Limit을 4로 설정했다면 Reader에서 한 번, Processor에서 두 번, Writer에서 한 번의 Skip을 허용할 수 있습니다.

하지만 다섯 번째 Skip이 필요해지면 Step은 실패합니다.

이번 예제에서는 1부터 16까지의 데이터를 처리하면서 Reader에서 3, Processor에서 6과 7, Writer에서 -12를 오류 데이터로 설정했습니다.

Skip Limit을 2로 설정하면 Processor의 세 번째 오류에서 작업이 실패합니다.

Skip Limit을 3으로 설정하면 Writer의 네 번째 오류에서 작업이 실패합니다.

Skip Limit을 4로 설정하면 네 건의 오류를 건너뛰고 나머지 12건의 데이터를 정상적으로 처리할 수 있습니다.

이러한 결과는 Skip Limit이 구간별로 적용되는 것이 아니라 Step 전체에서 누적된 Skip 횟수에 적용된다는 사실을 보여줍니다.

또한 Spring Batch는 다양한 SkipPolicy 구현체를 제공합니다.

`AlwaysSkipItemSkipPolicy`, `NeverSkipItemSkipPolicy`, `ExceptionClassifierSkipPolicy`, `CompositeSkipPolicy` 등을 이용하여 여러 형태의 Skip 정책을 구성할 수 있습니다.

Spring Batch 6.x에서는 기존 LimitCheckingItemSkipPolicy 대신 LimitCheckingExceptionHierarchySkipPolicy를 사용하는 것이 권장됩니다.

마지막으로 Skip은 단순히 오류를 무시하는 기능으로 이해해서는 안 됩니다.

데이터의 중요도와 허용 가능한 오류 수준을 고려하여 적용해야 합니다.

특히 결제·정산·주문과 같이 데이터 정합성이 중요한 영역에서는 Skip으로 인해 일부 데이터가 누락되면 더 큰 문제가 발생할 수 있습니다.

따라서 Skip을 안정적으로 사용하려면 예외 유형 분류, Skip Limit, 트랜잭션, 재처리, 멱등성 및 오류 이력 관리까지 함께 고려해야 합니다.

#### 한 줄 요약

**Spring Batch Skip은 Reader·Processor·Writer에서 발생한 특정 예외를 SkipPolicy에 따라 건너뛰는 내결함성 기능으로, 예외 유형과 Step 전체의 누적 Skip Count를 기준으로 처리 여부를 결정하며 특히 Writer 오류에서는 Chunk Rollback과 Chunk Scanning에 따른 트랜잭션 및 재처리 특성을 이해하는 것이 중요합니다.**

## Retry (1)


### Spring Batch Retry의 개념과 RetryTemplate, RetryPolicy 및 BackOffPolicy의 내부 동작

Spring Batch는 대량의 데이터를 안정적으로 처리하기 위해 다양한 내결함성(Fault Tolerance) 기능을 제공합니다.

대표적인 기능은 `Skip`과 `Retry`입니다.

Skip은 특정 데이터에서 오류가 발생했을 때 해당 데이터를 건너뛰고 다음 데이터를 처리하는 기능입니다.

반면 Retry는 **데이터 처리 중 예외가 발생했을 때 설정된 정책에 따라 동일한 작업을 다시 실행하는 기능**입니다.

예를 들어 외부 API에서 고객 정보를 조회하는 작업이 있다고 가정하겠습니다.

```text
고객 정보 조회
    │
    ▼
외부 API 호출
    │
    ▼
네트워크 연결 오류
    │
    ▼
작업 실패
```

일반적으로 별도의 예외 처리 정책이 없다면 Spring Batch는 발생한 예외를 전파하고 Step을 실패 처리할 수 있습니다.

하지만 네트워크 장애가 일시적인 문제라면 어떻게 될까요?

잠시 후 동일한 API를 다시 호출하면 정상적인 응답을 받을 수도 있습니다.

```text
첫 번째 API 호출
    │
    ▼
네트워크 오류
    │
    ▼
1초 대기
    │
    ▼
두 번째 API 호출
    │
    ▼
정상 응답
```

이처럼 일시적인 오류를 복구하기 위해 Retry를 사용할 수 있습니다.

Spring Batch에서는 Retry를 적용할 예외 유형과 최대 재시도 횟수를 설정할 수 있습니다.

또한 재시도 사이에 대기 시간을 설정하거나, 모든 재시도가 실패했을 때 후속 처리를 수행하도록 구성할 수도 있습니다.

이러한 기능을 이해하기 위해서는 다음 구성 요소를 알아야 합니다.

| 구성 요소 | 역할 |
|---|---|
| Retry | 실패한 작업 재시도 |
| RetryOperations | 재시도 실행을 추상화한 인터페이스 |
| RetryTemplate | 재시도 실행을 담당하는 구현체 |
| RetryCallback | 재시도할 비즈니스 로직 |
| RetryPolicy | 재시도 가능 여부와 횟수 결정 |
| RetryContext | 재시도 실행 상태 관리 |
| RetryState | 상태 유지형 Retry의 작업 식별 |
| BackOffPolicy | 재시도 사이의 대기 시간 제어 |
| RecoveryCallback | 재시도 소진 이후의 복구 작업 |

여기서 주의해야 할 점이 있습니다.

위 구성 요소 중 `RetryCallback`, `RetryState`, `RecoveryCallback` 등은 기존 Spring Retry의 구조를 설명할 때 사용하는 개념입니다.

Spring Batch 6.x의 새로운 Chunk 처리 모델에서는 Spring Framework 7의 Retry 기능을 사용합니다.

따라서 두 구현 방식을 구분하여 이해해야 합니다.

---

### 개념

#### Retry란?

Retry는 특정 작업이 실패했을 때 동일한 작업을 다시 시도하는 것을 의미합니다.

일반적인 Java 코드에서는 다음과 같이 구현할 수 있습니다.

```java
public String executeWithRetry() {

    int maxAttempts = 3;

    for (int attempt = 1; attempt <= maxAttempts; attempt++) {

        try {

            return callExternalApi();

        } catch (TransientApiException exception) {

            if (attempt == maxAttempts) {
                throw exception;
            }
        }
    }

    throw new IllegalStateException("도달할 수 없는 상태");
}
```

이 코드는 외부 API 호출이 실패하면 최대 세 번까지 실행합니다.

```text
1차 실행 → 실패

2차 실행 → 실패

3차 실행 → 성공
```

세 번째 실행에서 성공하면 결과를 반환합니다.

하지만 세 번 모두 실패하면 마지막 예외를 전파합니다.

이러한 구조는 단순한 요구사항에서는 충분합니다.

그러나 실제 운영 환경에서는 추가적인 조건이 필요할 수 있습니다.

- 어떤 예외를 재시도할 것인가?
- 최대 몇 번까지 재시도할 것인가?
- 재시도 사이에 얼마나 대기할 것인가?
- 시간이 일정 수준을 초과하면 중단할 것인가?
- 모든 재시도가 실패하면 어떤 작업을 수행할 것인가?
- 동일한 작업을 다시 수행해도 데이터 정합성이 유지되는가?

이러한 정책을 매번 직접 구현하면 중복 코드가 증가합니다.

Spring은 이러한 문제를 해결하기 위해 Retry 관련 추상화와 구현체를 제공합니다.

---

### 왜 Retry를 사용하는가?

#### 1. 일시적인 장애를 복구하기 위해

시스템에서 발생하는 오류는 크게 일시적인 오류와 지속적인 오류로 구분할 수 있습니다.

| 구분 | 예시 | Retry 적합성 |
|---|---|---|
| 일시적인 오류 | 네트워크 연결 실패 | 높음 |
| 일시적인 오류 | 외부 API의 HTTP 503 | 높음 |
| 일시적인 오류 | 일시적인 서비스 과부하 | 높음 |
| 상황에 따라 다름 | DB Deadlock | 트랜잭션 구조 확인 필요 |
| 지속적인 오류 | 잘못된 데이터 형식 | 낮음 |
| 지속적인 오류 | 필수값 누락 | 낮음 |
| 지속적인 오류 | 잘못된 인증 정보 | 낮음 |
| 지속적인 오류 | 비즈니스 규칙 위반 | 낮음 |

Retry를 적용할 때 가장 중요한 기준은 다음과 같습니다.

**동일한 작업을 다시 실행했을 때 정상적으로 성공할 가능성이 있는가?**

단순히 예외가 발생했다는 이유만으로 Retry를 적용해서는 안 됩니다.

#### 2. 일시적인 오류 때문에 전체 Step이 실패하는 것을 방지하기 위해

예를 들어 10만 건의 데이터를 처리하는 과정에서 일시적인 API 오류가 발생했다고 가정하겠습니다.

해당 오류가 잠시 후 복구 가능한 문제라면 전체 Step을 실패시키고 처음부터 다시 실행하는 것보다 문제의 작업을 재시도하는 것이 효율적일 수 있습니다.

#### 3. 재시도 정책을 비즈니스 로직과 분리하기 위해

일반적으로 재시도할 비즈니스 로직은 다음과 같습니다.

```java
paymentClient.requestPayment(payment);
```

하지만 재시도 횟수나 대기 시간은 별도의 정책입니다.

```text
최대 재시도 횟수: 3회

재시도 간격: 1초

재시도 대상: 일시적인 네트워크 오류
```

RetryTemplate과 RetryPolicy를 사용하면 실제 작업과 재시도 정책을 분리할 수 있습니다.

이러한 구조는 동일한 비즈니스 로직에 서로 다른 재시도 정책을 적용할 때 유용합니다.

---

### 주요 특징

#### Retry와 Skip의 차이

앞서 살펴본 Skip과 Retry는 모두 내결함성 기능입니다.

하지만 처리 방식에는 명확한 차이가 있습니다.

| 구분 | Skip | Retry |
|---|---|---|
| 목적 | 오류 데이터 제외 | 실패한 작업 복구 |
| 처리 방식 | 해당 Item을 건너뜀 | 동일한 작업을 다시 실행 |
| 주요 정책 | SkipPolicy | RetryPolicy |
| 제한 설정 | skipLimit | retryLimit |
| 최종 결과 | Item이 제외될 수 있음 | 성공하면 정상 결과 반환 |
| 대표 사례 | 잘못된 데이터 형식 | 일시적인 API 오류 |
| 데이터 처리 | 해당 데이터의 결과가 제외됨 | 같은 입력을 재사용하여 재실행 |

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
item1
item2
item3
item4
```

item2에서 오류가 발생했습니다.

Skip을 사용한다면 다음과 같이 처리됩니다.

```text
item1 → 성공

item2 → Skip

item3 → 성공

item4 → 성공
```

반면 Retry를 사용한다면 다음과 같습니다.

```text
item1 → 성공

item2 → 실패
item2 → 재시도
item2 → 성공

item3 → 성공

item4 → 성공
```

Retry는 성공할 경우 item2를 처리 결과에 포함할 수 있습니다.

이것이 Skip과의 가장 중요한 차이입니다.

---

### Spring Batch의 Retry 적용 범위

Retry가 적용되는 위치는 Spring Batch 버전에 따라 구분해야 합니다.

#### Spring Batch 5.x의 기존 Chunk 구현

기존 Spring Batch에서는 일반적으로 다음 영역에 Retry 기능을 적용했습니다.

- ItemProcessor
- ItemWriter

ItemReader에서 발생한 오류는 주로 Skip을 이용해 처리했습니다.

#### Spring Batch 6.x의 새로운 Chunk 구현

Spring Batch 6.x의 `ChunkOrientedStep`에서는 Reader에 대한 Retry도 지원합니다.

따라서 다음 영역에 재시도 정책을 적용할 수 있습니다.

- ItemReader
- ItemProcessor
- ItemWriter

하지만 Reader의 재시도에는 주의해야 합니다.

Reader는 데이터를 생성하는 역할을 하므로, 실패한 read()를 다시 호출했을 때 동일한 데이터를 읽는다는 보장이 없습니다.

예를 들어 다음과 같은 Reader가 있다고 가정하겠습니다.

```java
private int index = 0;

@Override
public String read() {

    int current = ++index;

    if (current == 3) {
        throw new TransientBatchException("읽기 실패");
    }

    return "item" + current;
}
```

세 번째 호출에서 예외가 발생하면 index는 이미 3으로 증가한 상태입니다.

이후 Retry로 read()를 다시 호출하면 index가 4로 증가합니다.

즉, 같은 Item을 다시 읽는 것이 아닙니다.

```text
read() 호출 1 → item1

read() 호출 2 → item2

read() 호출 3 → 예외

Retry read() → item4
```

따라서 Reader에 Retry를 적용하려면 **실패 시 읽기 위치가 어떻게 변경되는지** 반드시 확인해야 합니다.

반면 Processor와 Writer는 이미 읽어 둔 Item을 전달받기 때문에 동일한 입력으로 다시 호출할 수 있습니다.

---

### RetryOperations

기존 Spring Retry는 재시도 실행을 추상화하기 위해 `RetryOperations` 인터페이스를 제공합니다.

대표적인 구현체가 `RetryTemplate`입니다.

전체 관계는 다음과 같습니다.

```mermaid
classDiagram
    class RetryOperations {
        <<interface>>
        +execute(RetryCallback)
        +execute(RetryCallback, RecoveryCallback)
    }

    class RetryTemplate {
        +setRetryPolicy(RetryPolicy)
        +setBackOffPolicy(BackOffPolicy)
        +execute(RetryCallback)
        +execute(RetryCallback, RecoveryCallback)
    }

    RetryOperations <|.. RetryTemplate
```

RetryOperations는 재시도 작업을 실행하기 위한 공통 인터페이스입니다.

RetryTemplate은 실제로 재시도 정책을 검사하고 반복 실행하는 역할을 담당합니다.

기존 Spring Retry의 대표적인 메서드는 다음과 같습니다.

```java
<T, E extends Throwable> T execute(
        RetryCallback<T, E> retryCallback
) throws E;
```

또한 재시도가 모두 실패했을 때 후속 작업을 실행하기 위한 메서드도 제공합니다.

```java
<T, E extends Throwable> T execute(
        RetryCallback<T, E> retryCallback,
        RecoveryCallback<T> recoveryCallback
) throws E;
```

두 메서드의 차이를 살펴보겠습니다.

#### RetryCallback만 사용하는 경우

```text
RetryCallback 실행
        │
        ▼
예외 발생
        │
        ▼
RetryPolicy 검사
        │
        ▼
재시도
        │
        ▼
모든 재시도 실패
        │
        ▼
예외 전파
```

별도의 RecoveryCallback이 없다면 재시도 종료 후 예외가 호출자에게 전달될 수 있습니다.

#### RecoveryCallback을 함께 사용하는 경우

```text
RetryCallback 실행
        │
        ▼
예외 발생
        │
        ▼
RetryPolicy 검사
        │
        ▼
재시도
        │
        ▼
모든 재시도 실패
        │
        ▼
RecoveryCallback 실행
        │
        ▼
후속 처리
```

RecoveryCallback을 사용하면 재시도 이후의 복구 로직을 별도로 작성할 수 있습니다.

다만 **RecoveryCallback이 실행된다는 사실만으로 Spring Batch의 해당 Item이 자동으로 Skip되거나 Step이 정상 완료되는 것은 아닙니다.**

복구 결과가 어떻게 처리되는지는 해당 RetryTemplate을 호출한 계층의 구현에 따라 달라집니다.

---

### RetryCallback

`RetryCallback`은 실제로 재시도할 작업을 정의하는 인터페이스입니다.

기존 Spring Retry의 핵심 메서드는 다음과 같습니다.

```java
T doWithRetry(RetryContext context) throws E;
```

RetryTemplate은 RetryCallback을 실행합니다.

작업에 실패하면 RetryPolicy를 확인하고, 재시도가 가능하다면 동일한 Callback을 다시 실행합니다.

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
RetryCallback<String, RuntimeException> retryCallback =
        context -> {

            System.out.println("작업 실행");

            return externalService.call();
        };
```

RetryTemplate은 이 Callback을 반복해서 실행할 수 있습니다.

```text
RetryCallback.doWithRetry()

        │
        ▼

externalService.call()

        │
        ▼

예외 발생

        │
        ▼

RetryPolicy 확인

        │
        ▼

RetryCallback.doWithRetry() 재실행
```

이처럼 RetryCallback은 재시도할 비즈니스 로직을 담는 역할을 합니다.

---

### RetryPolicy

`RetryPolicy`는 재시도 가능 여부를 결정하는 핵심 구성 요소입니다.

기존 Spring Retry의 RetryPolicy 인터페이스는 다음과 같은 주요 메서드를 제공합니다.

```java
public interface RetryPolicy {

    boolean canRetry(RetryContext context);

    RetryContext open(RetryContext parent);

    void close(RetryContext context);

    void registerThrowable(
            RetryContext context,
            Throwable throwable
    );
}
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | 새로운 RetryContext 생성 |
| canRetry() | 재시도 가능 여부 판단 |
| registerThrowable() | 발생한 예외와 재시도 상태 기록 |
| close() | 재시도 실행 종료 처리 |

가장 중요한 메서드는 `canRetry()`입니다.

#### canRetry()

```java
boolean canRetry(RetryContext context);
```

이 메서드는 현재 RetryContext를 확인하여 재시도할 수 있는지 판단합니다.

일반적으로 다음 조건을 확인합니다.

**첫 번째는 발생한 예외가 재시도 대상인지 여부입니다.**

```text
예외 = TransientBatchException

등록된 Retry 예외 = TransientBatchException

결과 = 재시도 대상
```

**두 번째는 허용된 재시도 횟수를 초과했는지 여부입니다.**

```text
현재 시도 횟수 = 2

최대 시도 횟수 = 3

결과 = 재시도 가능
```

두 조건을 모두 만족하면 다시 실행할 수 있습니다.

개념적으로 다음과 같습니다.

```java
boolean retryableException =
        isRetryable(context.getLastThrowable());

boolean withinLimit =
        context.getRetryCount() < maxAttempts;

return retryableException && withinLimit;
```

위 코드는 판단 기준을 설명하기 위한 의사 코드입니다.

실제 구현에서는 최초 실행 여부와 예외 분류 등의 조건을 추가로 처리합니다.

---

### SimpleRetryPolicy

`SimpleRetryPolicy`는 기존 Spring Retry에서 가장 대표적인 RetryPolicy 구현체입니다.

예외 유형과 최대 실행 횟수를 기준으로 재시도 여부를 결정합니다.

다음과 같이 설정할 수 있습니다.

```java
SimpleRetryPolicy retryPolicy =
        new SimpleRetryPolicy();

retryPolicy.setMaxAttempts(3);
```

여기서 중요한 점은 `maxAttempts`의 의미입니다.

**기존 Spring Retry의 maxAttempts는 최초 실행을 포함한 전체 시도 횟수입니다.**

따라서 다음과 같이 동작합니다.

```text
maxAttempts = 3

최초 실행 = 1회

추가 재시도 = 최대 2회

전체 실행 = 최대 3회
```

예를 들어 다음과 같은 상황입니다.

```text
1차 실행 → 실패

2차 실행 → 실패

3차 실행 → 실패

Retry 종료
```

세 번 모두 실패했다면 더 이상 재시도하지 않습니다.

반면 두 번째 실행에서 성공했다면 추가 재시도를 수행하지 않습니다.

```text
1차 실행 → 실패

2차 실행 → 성공

Retry 종료
```

이처럼 Retry는 지정된 횟수만큼 무조건 실행하는 기능이 아닙니다.

**작업이 성공하면 즉시 재시도를 종료합니다.**

---

### RetryPolicy의 주요 구현체

기존 Spring Retry는 다양한 정책 구현체를 제공합니다.

| 구현체 | 역할 |
|---|---|
| AlwaysRetryPolicy | 재시도를 계속 허용 |
| NeverRetryPolicy | 최초 실행 이후 재시도하지 않음 |
| SimpleRetryPolicy | 예외 유형과 최대 시도 횟수 검사 |
| ExceptionClassifierRetryPolicy | 예외 유형에 따라 다른 RetryPolicy 선택 |
| CompositeRetryPolicy | 여러 RetryPolicy 조합 |
| MaxAttemptsRetryPolicy | 최대 실행 횟수 기준 |
| TimeoutRetryPolicy | 제한 시간 기준 |

#### AlwaysRetryPolicy

재시도를 계속 허용하는 정책입니다.

```java
RetryPolicy policy =
        new AlwaysRetryPolicy();
```

하지만 별도의 종료 조건이 없다면 실패하는 작업을 계속 재시도할 위험이 있습니다.

따라서 운영 환경에서 단독으로 사용하는 것은 신중해야 합니다.

#### NeverRetryPolicy

최초 실행은 허용하지만 실패 이후 재시도는 허용하지 않는 정책입니다.

```java
RetryPolicy policy =
        new NeverRetryPolicy();
```

이 정책을 사용하더라도 비즈니스 로직은 최초 한 번 실행됩니다.

다만 예외가 발생해도 추가 재시도를 수행하지 않습니다.

#### ExceptionClassifierRetryPolicy

예외 유형에 따라 서로 다른 RetryPolicy를 선택합니다.

예를 들어 다음과 같은 구성이 가능합니다.

```text
TimeoutException
        │
        ▼
최대 3회 재시도 정책
```

```text
RateLimitException
        │
        ▼
대기 시간을 포함한 재시도 정책
```

이러한 구조는 오류 유형별로 서로 다른 재시도 전략이 필요할 때 유용합니다.

#### CompositeRetryPolicy

여러 RetryPolicy를 조합합니다.

예를 들어 다음 두 조건을 함께 적용할 수 있습니다.

```text
최대 5회 실행

AND

전체 재시도 시간 10초 이내
```

여기서 중요한 점은 CompositeRetryPolicy의 설정 방식에 따라 정책 조합의 판단 기준이 달라질 수 있다는 사실입니다.

따라서 여러 정책을 조합할 때는 AND 또는 OR 중 어떤 조건을 적용하는지 명확하게 확인해야 합니다.

---

### RetryContext

`RetryContext`는 RetryTemplate이 재시도를 수행하는 동안 필요한 상태 정보를 보관하는 객체입니다.

대표적으로 다음 정보를 관리할 수 있습니다.

| 정보 | 의미 |
|---|---|
| Retry Count | 현재까지의 재시도 상태 |
| Last Throwable | 가장 최근에 발생한 예외 |
| Parent Context | 상위 RetryContext |
| 사용자 정의 속성 | 재시도 실행 중 필요한 추가 정보 |

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
최초 실행
    │
    ▼
Retry Count = 0
```

작업이 실패하면 예외가 등록됩니다.

```text
예외 발생
    │
    ▼
registerThrowable()
    │
    ▼
Retry Count 갱신
```

이후 RetryPolicy는 갱신된 Context를 이용하여 추가 실행이 가능한지 판단합니다.

```text
RetryContext
    │
    ├── Retry Count
    │
    └── Last Exception
    │
    ▼
RetryPolicy.canRetry()
```

이 구조에서 중요한 점은 **RetryContext가 JobRepository의 ExecutionContext와 같은 객체가 아니라는 사실**입니다.

RetryContext는 재시도 실행 중의 상태를 관리합니다.

반면 ExecutionContext는 배치의 재시작에 필요한 상태를 저장하는 데 사용합니다.

| 구분 | RetryContext | ExecutionContext |
|---|---|---|
| 목적 | 재시도 실행 상태 관리 | Job·Step 실행 상태 관리 |
| 주요 정보 | 재시도 횟수, 마지막 예외 | 읽기 위치, 재시작 정보 |
| 사용 범위 | Retry 실행 | JobExecution·StepExecution |
| 영속화 | 기본적으로 영속화되지 않음 | JobRepository에 저장 가능 |
| 주요 용도 | 재시도 정책 판단 | 배치 재시작 |

---

### RetryState와 Stateful Retry

기존 Spring Retry에는 `RetryState`라는 개념이 존재합니다.

RetryState는 **동일한 작업에 대한 재시도 상태를 여러 실행 사이에서 식별하고 재사용하기 위한 객체**입니다.

이 개념을 이해하려면 Stateless Retry와 Stateful Retry의 차이를 알아야 합니다.

#### Stateless Retry

Stateless Retry는 하나의 RetryTemplate 실행 안에서 동일한 작업을 재시도하는 방식입니다.

```text
RetryTemplate.execute()
        │
        ├── 첫 번째 실행
        │       └── 실패
        │
        ├── 두 번째 실행
        │       └── 실패
        │
        └── 세 번째 실행
                └── 성공
```

이 방식에서는 하나의 execute() 호출 안에서 재시도가 이루어집니다.

#### Stateful Retry

Stateful Retry는 재시도 상태를 별도로 보관합니다.

작업이 실패하면 예외를 호출자에게 전파하여 트랜잭션을 롤백할 수 있습니다.

이후 같은 작업이 다시 전달되면 이전 RetryContext를 찾아 재시도를 이어갑니다.

```mermaid
flowchart TD
    A["Item 처리"] --> B["예외 발생"]

    B --> C["RetryState의 Key 확인"]

    C --> D["RetryContextCache에 상태 저장"]

    D --> E["트랜잭션 Rollback"]

    E --> F["동일한 Item 재실행"]

    F --> G["RetryState의 Key 조회"]

    G --> H["이전 RetryContext 복원"]

    H --> I["RetryPolicy 확인"]

    I --> J{"재시도 가능?"}

    J -->|"예"| K["Item 재처리"]
    J -->|"아니요"| L["Recovery 또는 예외 처리"]
```

여기서 중요한 구성 요소는 다음과 같습니다.

**RetryState**

현재 재시도 중인 작업을 식별하는 Key를 관리합니다.

**RetryContextCache**

해당 Key를 기준으로 RetryContext를 저장하고 조회합니다.

**RetryContext**

재시도 횟수와 마지막 예외 등의 상태를 보관합니다.

이러한 구조는 트랜잭션 롤백 이후에도 동일한 작업의 재시도 상태를 유지해야 할 때 사용합니다.

다만 이 방식은 Spring Batch 5.x의 기존 Stateful Retry를 이해하기 위한 구조입니다.

Spring Batch 6.x의 새로운 Chunk 처리 모델에서는 다른 방식의 Retry를 사용합니다.

---

### RetryTemplate의 내부 실행 과정

기존 Spring Retry의 RetryTemplate은 내부적으로 반복문을 사용하여 RetryCallback을 실행합니다.

전체 동작을 단순화하면 다음과 같습니다.

```java
// 실행 원리를 이해하기 위한 의사 코드

RetryContext context = retryPolicy.open(null);

while (retryPolicy.canRetry(context)) {

    try {

        return retryCallback.doWithRetry(context);

    } catch (Exception exception) {

        retryPolicy.registerThrowable(
                context,
                exception
        );

        if (retryPolicy.canRetry(context)) {

            backOffPolicy.backOff(backOffContext);
        }
    }
}

// 모든 재시도 소진

if (recoveryCallback != null) {

    return recoveryCallback.recover(context);
}

throw lastException;
```

실제 구현에는 Listener, 상태 유지형 Retry, Context Cache, 예외 분류 등 추가적인 기능이 존재합니다.

여기서는 주요 동작 순서를 이해하는 데 집중하겠습니다.

#### 1. RetryContext 생성

먼저 RetryPolicy가 새로운 RetryContext를 생성합니다.

```java
retryPolicy.open(null);
```

#### 2. 최초 실행

RetryTemplate은 RetryCallback을 실행합니다.

```java
retryCallback.doWithRetry(context);
```

이 시점에서는 아직 예외가 발생하지 않았습니다.

따라서 최초 실행이 수행됩니다.

#### 3. 예외 발생

RetryCallback 내부에서 예외가 발생합니다.

```java
throw new TransientBatchException(
        "일시적인 오류"
);
```

#### 4. 예외 등록

RetryPolicy에 발생한 예외를 등록합니다.

```java
retryPolicy.registerThrowable(
        context,
        exception
);
```

이 과정에서 RetryContext의 재시도 상태가 갱신됩니다.

#### 5. 재시도 가능 여부 확인

```java
retryPolicy.canRetry(context);
```

예외가 재시도 대상이고 횟수 제한을 초과하지 않았다면 다시 실행할 수 있습니다.

#### 6. BackOffPolicy 적용

대기 시간이 설정되어 있다면 다음 실행 전에 기다립니다.

#### 7. RetryCallback 재실행

```java
retryCallback.doWithRetry(context);
```

동일한 작업을 다시 수행합니다.

#### 8. RecoveryCallback 또는 예외 처리

모든 시도가 실패했다면 RecoveryCallback을 호출하거나 예외를 전파합니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["RetryTemplate.execute()"] --> B["RetryContext 생성"]

    B --> C["RetryPolicy.canRetry()"]

    C --> D{"실행 가능?"}

    D -->|"예"| E["RetryCallback.doWithRetry()"]

    E --> F{"정상 실행?"}

    F -->|"예"| G["결과 반환"]

    F -->|"아니요"| H["예외 등록"]

    H --> I{"재시도 가능?"}

    I -->|"예"| J["BackOffPolicy"]
    J --> C

    I -->|"아니요"| K{"RecoveryCallback 존재?"}

    D -->|"아니요"| K

    K -->|"예"| L["RecoveryCallback.recover()"]
    K -->|"아니요"| M["예외 전파"]
```

---

### RecoveryCallback

`RecoveryCallback`은 모든 재시도가 실패했을 때 실행할 후속 작업을 정의합니다.

기존 Spring Retry의 핵심 메서드는 다음과 같습니다.

```java
T recover(RetryContext context);
```

예를 들어 외부 API 요청이 모든 재시도에서 실패했다고 가정하겠습니다.

```text
첫 번째 요청 → 실패

두 번째 요청 → 실패

세 번째 요청 → 실패
```

RecoveryCallback에서는 다음과 같은 작업을 수행할 수 있습니다.

- 실패 이력 기록
- 후속 처리 대상 등록
- 운영 알림 발생
- 대체 결과 반환
- 별도 오류 상태 생성

하지만 중요한 주의사항이 있습니다.

RecoveryCallback에서 대체 값을 반환하면 호출자는 해당 작업이 정상적으로 끝난 것처럼 처리할 수 있습니다.

따라서 실제 저장이나 결제가 실패했는데도 무조건 성공값을 반환하는 것은 위험합니다.

RecoveryCallback은 **실패한 비즈니스 작업을 성공한 것으로 위장하기 위한 기능이 아니라, 실패 이후의 처리 정책을 구현하는 수단**으로 사용해야 합니다.

---

### BackOffPolicy

Retry를 사용할 때 중요한 기능 중 하나가 BackOff입니다.

BackOff는 재시도 사이에 대기 시간을 두는 것을 의미합니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
첫 번째 API 호출 → 실패

즉시 재시도 → 실패

즉시 재시도 → 실패
```

외부 API가 과부하 상태라면 즉시 재시도하는 것이 오히려 장애를 악화시킬 수 있습니다.

이때 일정 시간 대기한 후 재시도하면 복구 가능성이 높아질 수 있습니다.

```text
첫 번째 API 호출 → 실패

1초 대기

두 번째 API 호출 → 실패

2초 대기

세 번째 API 호출 → 성공
```

#### BackOff의 주요 방식

| 방식 | 설명 |
|---|---|
| No BackOff | 대기 없이 즉시 재시도 |
| Fixed BackOff | 항상 일정 시간 대기 |
| Exponential BackOff | 재시도할 때마다 대기 시간 증가 |
| Random BackOff | 대기 시간에 무작위 요소 적용 |
| Exponential BackOff + Jitter | 지수 증가와 무작위 지연 결합 |

특히 여러 배치 인스턴스가 동시에 외부 API를 호출하는 환경에서는 Jitter가 유용할 수 있습니다.

Jitter는 재시도 시간이 특정 순간에 집중되는 현상을 줄이기 위해 무작위 지연을 추가하는 방식입니다.

---

### 예제 1. Spring Batch의 Retry 기능 구현

이번에는 Spring Batch 6.x의 새로운 Chunk 처리 모델을 기준으로 Retry 예제를 구현하겠습니다.

#### 구현 요구사항

1. ItemReader에서 0부터 9까지 문자열 데이터를 읽습니다.
2. ItemProcessor에서 숫자 2를 처리할 때 일시적인 오류를 발생시킵니다.
3. 해당 오류가 발생하면 최대 두 번 재시도합니다.
4. 세 번째 실행에서는 정상적으로 처리합니다.
5. 나머지 Item은 한 번에 처리합니다.
6. Chunk Size는 5로 설정합니다.
7. ItemWriter에서 최종 결과를 출력합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["item 0~9"]

    B --> C["ItemProcessor"]

    C --> D{"Item = 2?"}

    D -->|"아니요"| E["정상 처리"]

    D -->|"예"| F["TransientBatchException"]

    F --> G["RetryPolicy"]

    G --> H{"재시도 가능?"}

    H -->|"예"| C
    H -->|"아니요"| I["Step 실패 또는 후속 정책"]

    E --> J["ItemWriter"]
```

---

### 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── config
     │       │   └── RetryBatchConfig.java
     │       └── exception
     │           └── TransientBatchException.java
     └── resources
         └── application.yml
```

---

### Gradle 설정

Java 21, Spring Boot 4.2, Spring Batch 6.1을 기준으로 구성합니다.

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
    testImplementation 'org.springframework.batch:spring-batch-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

이번 예제에서는 실제 비즈니스 데이터를 데이터베이스에 저장하지 않습니다.

H2는 Spring Batch의 실행 메타데이터를 저장하는 용도로 사용합니다.

---

### 사용자 정의 예외 생성

재시도할 예외를 생성하겠습니다.

`TransientBatchException.java`

```java
package com.example.batch.exception;

public class TransientBatchException extends RuntimeException {

    public TransientBatchException(String message) {
        super(message);
    }
}
```

이번에는 이 예외가 발생했을 때만 Retry하도록 설정하겠습니다.

---

### ItemReader 구현

ItemReader에서는 0부터 9까지 문자열 데이터를 반환하겠습니다.

```java
@Bean
@StepScope
public ItemReader<String> itemReader() {

    List<String> items = IntStream.range(0, 10)
            .mapToObj(String::valueOf)
            .toList();

    return new ListItemReader<>(items);
}
```

반환되는 데이터는 다음과 같습니다.

```text
0
1
2
3
4
5
6
7
8
9
```

---

### ItemProcessor 구현

ItemProcessor에서는 숫자 2에 대해 처음 두 번만 예외를 발생시키겠습니다.

세 번째 실행에서는 정상적인 결과를 반환하도록 구현합니다.

```java
@Bean
@StepScope
public ItemProcessor<String, String> itemProcessor() {

    Map<String, Integer> attempts = new HashMap<>();

    return item -> {

        int attempt = attempts.merge(
                item,
                1,
                Integer::sum
        );

        System.out.printf(
                "Processor 실행 - item=%s, attempt=%d%n",
                item,
                attempt
        );

        if ("2".equals(item) && attempt <= 2) {

            throw new TransientBatchException(
                    "일시적인 처리 오류"
            );
        }

        return "PROCESSED-" + item;
    };
}
```

여기서 중요한 부분은 다음 코드입니다.

```java
int attempt = attempts.merge(
        item,
        1,
        Integer::sum
);
```

각 Item의 처리 횟수를 관리합니다.

숫자 2는 처음 두 번 실패하도록 설정했습니다.

```java
if ("2".equals(item) && attempt <= 2) {

    throw new TransientBatchException(
            "일시적인 처리 오류"
    );
}
```

따라서 숫자 2의 처리 과정은 다음과 같습니다.

```text
첫 번째 실행
    │
    ▼
attempt = 1
    │
    ▼
Exception
```

```text
두 번째 실행
    │
    ▼
attempt = 2
    │
    ▼
Exception
```

```text
세 번째 실행
    │
    ▼
attempt = 3
    │
    ▼
PROCESSED-2 반환
```

이 카운터는 Retry 동작을 확인하기 위한 예제용 상태입니다.

운영 환경에서는 변경 가능한 공유 카운터로 재시도 여부를 결정하지 않는 것이 좋습니다.

---

### ItemWriter 구현

```java
@Bean
public ItemWriter<String> itemWriter() {

    return chunk -> {

        System.out.println(
                "Writer 호출 - Chunk Size: " + chunk.size()
        );

        for (String item : chunk) {

            System.out.println(
                    "Writer 처리 결과: " + item
            );
        }
    };
}
```

이번 예제에서는 정상적으로 처리된 데이터를 출력합니다.

---

### Job과 Step 전체 구성

`RetryBatchConfig.java`

```java
package com.example.batch.config;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import com.example.batch.exception.TransientBatchException;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.support.ListItemReader;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class RetryBatchConfig {

    @Bean
    public Job retryJob(
            JobRepository jobRepository,
            Step retryStep
    ) {

        return new JobBuilder(
                "retryJob",
                jobRepository
        )
                .start(retryStep)
                .build();
    }

    @Bean
    public Step retryStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> itemReader,
            ItemProcessor<String, String> itemProcessor,
            ItemWriter<String> itemWriter
    ) {

        return new StepBuilder(
                "retryStep",
                jobRepository
        )
                .<String, String>chunk(5)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .faultTolerant()
                .retry(TransientBatchException.class)
                .retryLimit(2)
                .build();
    }

    @Bean
    @StepScope
    public ItemReader<String> itemReader() {

        List<String> items = IntStream.range(0, 10)
                .mapToObj(String::valueOf)
                .toList();

        return new ListItemReader<>(items);
    }

    @Bean
    @StepScope
    public ItemProcessor<String, String> itemProcessor() {

        Map<String, Integer> attempts = new HashMap<>();

        return item -> {

            int attempt = attempts.merge(
                    item,
                    1,
                    Integer::sum
            );

            System.out.printf(
                    "Processor 실행 - item=%s, attempt=%d%n",
                    item,
                    attempt
            );

            if ("2".equals(item) && attempt <= 2) {

                throw new TransientBatchException(
                        "일시적인 처리 오류"
                );
            }

            return "PROCESSED-" + item;
        };
    }

    @Bean
    public ItemWriter<String> itemWriter() {

        return chunk -> {

            System.out.println(
                    "Writer 호출 - Chunk Size: " + chunk.size()
            );

            for (String item : chunk) {

                System.out.println(
                        "Writer 처리 결과: " + item
                );
            }
        };
    }
}
```

여기서 핵심적인 설정은 다음과 같습니다.

```java
.faultTolerant()
.retry(TransientBatchException.class)
.retryLimit(2)
```

각 설정의 의미는 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| faultTolerant() | 내결함성 처리 활성화 |
| retry() | 재시도할 예외 유형 |
| retryLimit(2) | 최초 실행 이후 최대 두 번 재시도 |

여기서 `retryLimit(2)`는 Spring Batch 6.x의 새로운 Chunk 구현을 기준으로 합니다.

따라서 최대 전체 실행 횟수는 다음과 같습니다.

```text
최초 실행 1회

추가 재시도 2회

전체 실행 3회
```

---

### Spring Boot 설정

`application.yml`

```yaml
spring:
  application:
    name: spring-batch-retry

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
    com.example.batch: INFO
```

---

### Spring Boot 실행 클래스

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

애플리케이션을 실행하겠습니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

등록된 Spring Batch Job이 시작되면 Reader, Processor, Writer가 순서대로 실행됩니다.

---

### 실행 결과

정상적으로 실행되면 다음과 같은 흐름을 확인할 수 있습니다.

```text
Processor 실행 - item=0, attempt=1

Processor 실행 - item=1, attempt=1

Processor 실행 - item=2, attempt=1

TransientBatchException 발생
```

숫자 2에서 첫 번째 오류가 발생했습니다.

RetryPolicy는 해당 예외가 재시도 대상인지 확인합니다.

현재 예외는 다음과 같습니다.

```text
TransientBatchException
```

재시도 대상으로 등록되어 있으므로 다시 실행합니다.

```text
Processor 실행 - item=2, attempt=2

TransientBatchException 발생
```

두 번째 실행에서도 오류가 발생합니다.

하지만 아직 추가 재시도 횟수가 남아 있습니다.

다시 실행합니다.

```text
Processor 실행 - item=2, attempt=3
```

이번에는 정상적으로 결과를 반환합니다.

```text
PROCESSED-2
```

이후 나머지 Item이 처리됩니다.

첫 번째 Chunk에는 다음 결과가 포함됩니다.

```text
PROCESSED-0
PROCESSED-1
PROCESSED-2
PROCESSED-3
PROCESSED-4
```

두 번째 Chunk에는 다음 결과가 포함됩니다.

```text
PROCESSED-5
PROCESSED-6
PROCESSED-7
PROCESSED-8
PROCESSED-9
```

최종적으로 10건의 데이터를 정상적으로 처리합니다.

#### 호출 횟수

| 항목 | 횟수 |
|---|---:|
| 정상적으로 읽은 Item | 10건 |
| ItemProcessor 최초 호출 | 10회 |
| 추가 Retry 호출 | 2회 |
| ItemProcessor 전체 호출 | 12회 |
| ItemWriter.write() | 2회 |
| 최종 Writer 처리 건수 | 10건 |

즉, Processor 호출 횟수와 최종 저장 건수는 서로 다를 수 있습니다.

Retry가 발생하면 같은 Item에 대해 process()가 여러 번 호출되기 때문입니다.

---

### 예제 2. 기존 Spring Retry의 RetryTemplate 직접 사용하기

이번에는 기존 Spring Retry의 RetryTemplate을 직접 사용해 보겠습니다.

이 예제는 `RetryCallback`, `RecoveryCallback`, `SimpleRetryPolicy`, `FixedBackOffPolicy`의 관계를 이해하기 위한 것입니다.

Spring Batch 6.x의 새로운 Chunk Step 내부 구현과는 구분해야 합니다.

#### 의존성 추가

기존 Spring Retry API를 사용하려면 다음 의존성을 별도로 추가할 수 있습니다.

```gradle
implementation 'org.springframework.retry:spring-retry:2.0.13'
```

이번 예제에서 사용되는 주요 클래스는 다음과 같습니다.

```java
import org.springframework.retry.support.RetryTemplate;

import org.springframework.retry.policy.SimpleRetryPolicy;

import org.springframework.retry.backoff.FixedBackOffPolicy;
```

#### 전체 코드

```java
package com.example.batch.retry;

import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.retry.support.RetryTemplate;

import org.springframework.retry.policy.SimpleRetryPolicy;

import org.springframework.retry.backoff.FixedBackOffPolicy;

public class LegacyRetryTemplateExample {

    public static void main(String[] args) {

        SimpleRetryPolicy retryPolicy =
                new SimpleRetryPolicy(
                        2,
                        Map.of(
                                TransientException.class,
                                true
                        )
                );

        FixedBackOffPolicy backOffPolicy =
                new FixedBackOffPolicy();

        backOffPolicy.setBackOffPeriod(1000);

        RetryTemplate retryTemplate =
                new RetryTemplate();

        retryTemplate.setRetryPolicy(retryPolicy);
        retryTemplate.setBackOffPolicy(backOffPolicy);

        AtomicInteger attempts =
                new AtomicInteger();

        String result = retryTemplate.execute(

                context -> {

                    int attempt =
                            attempts.incrementAndGet();

                    System.out.println(
                            "RetryCallback 실행: " + attempt
                    );

                    throw new TransientException(
                            "일시적인 오류"
                    );
                },

                context -> {

                    System.out.println(
                            "RecoveryCallback 실행"
                    );

                    return "RECOVERED";
                }
        );

        System.out.println("최종 결과: " + result);
    }

    public static class TransientException
            extends RuntimeException {

        public TransientException(String message) {
            super(message);
        }
    }
}
```

이 코드에는 네 가지 중요한 설정이 있습니다.

#### 1. SimpleRetryPolicy

```java
new SimpleRetryPolicy(
        2,
        Map.of(
                TransientException.class,
                true
        )
);
```

TransientException이 발생하면 최대 두 번 실행합니다.

여기서 두 번은 최초 실행을 포함합니다.

#### 2. FixedBackOffPolicy

```java
backOffPolicy.setBackOffPeriod(1000);
```

재시도 사이에 1초의 대기 시간을 적용합니다.

#### 3. RetryCallback

```java
context -> {

    int attempt = attempts.incrementAndGet();

    System.out.println(
            "RetryCallback 실행: " + attempt
    );

    throw new TransientException(
            "일시적인 오류"
    );
}
```

실제로 재시도할 작업입니다.

이번 예제에서는 항상 예외를 발생시키도록 구성했습니다.

#### 4. RecoveryCallback

```java
context -> {

    System.out.println(
            "RecoveryCallback 실행"
    );

    return "RECOVERED";
}
```

재시도 기회를 모두 사용하면 실행됩니다.

#### 실행 결과

```text
RetryCallback 실행: 1

1초 대기

RetryCallback 실행: 2

RecoveryCallback 실행

최종 결과: RECOVERED
```

이 예제에서는 RetryCallback이 두 번 실행됩니다.

두 번 모두 실패했기 때문에 RecoveryCallback이 실행됩니다.

그리고 최종적으로 RECOVERED라는 문자열을 반환합니다.

중요한 점은 **RecoveryCallback이 반환한 결과를 호출자가 정상적인 결과로 취급할 수 있다는 사실**입니다.

따라서 실제 비즈니스에서는 실패한 작업에 대한 복구 정책을 명확하게 정의해야 합니다.

---

### Spring Framework 7의 RetryTemplate

Spring Batch 6.x에서는 새로운 Spring Framework Retry 기능을 사용합니다.

Spring Framework 7에서는 다음 패키지를 제공합니다.

```java
import org.springframework.core.retry.RetryTemplate;

import org.springframework.core.retry.RetryPolicy;
```

기존 Spring Retry와 패키지가 다릅니다.

```text
기존 Spring Retry

org.springframework.retry.support.RetryTemplate
```

```text
Spring Framework 7

org.springframework.core.retry.RetryTemplate
```

이름은 같지만 내부 구조와 제공되는 API에는 차이가 있습니다.

#### Spring Framework 7 예제

```java
package com.example.batch.retry;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.core.retry.RetryException;
import org.springframework.core.retry.RetryPolicy;
import org.springframework.core.retry.RetryTemplate;

public class FrameworkRetryExample {

    public static void main(String[] args) {

        RetryPolicy policy = RetryPolicy.builder()
                .includes(TransientException.class)
                .maxRetries(2)
                .delay(Duration.ofMillis(100))
                .build();

        RetryTemplate template =
                new RetryTemplate(policy);

        AtomicInteger attempts =
                new AtomicInteger();

        String result;

        try {

            result = template.execute(() -> {

                int attempt =
                        attempts.incrementAndGet();

                System.out.println(
                        "작업 실행: " + attempt
                );

                throw new TransientException(
                        "일시적인 오류"
                );
            });

        } catch (RetryException exception) {

            System.out.println(
                    "모든 재시도 실패"
            );

            result = "RECOVERED";
        }

        System.out.println("최종 결과: " + result);
    }

    public static class TransientException
            extends RuntimeException {

        public TransientException(String message) {
            super(message);
        }
    }
}
```

이 예제에서는 Spring Framework 7의 RetryTemplate을 직접 사용합니다.

```java
RetryPolicy.builder()
        .includes(TransientException.class)
        .maxRetries(2)
        .delay(Duration.ofMillis(100))
        .build();
```

설정의 의미는 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| includes() | Retry 대상 예외 |
| maxRetries(2) | 최초 실행 이후 추가 재시도 2회 |
| delay() | 재시도 사이의 대기 시간 |
| build() | RetryPolicy 생성 |

따라서 전체 실행 횟수는 최대 세 번입니다.

```text
최초 실행 1회

Retry 1회

Retry 2회

총 3회
```

기존 Spring Retry와 달리 Spring Framework 7의 RetryTemplate에는 동일한 형태의 RecoveryCallback API가 없습니다.

대신 재시도 종료 시 발생하는 예외를 호출자가 처리하는 방식으로 복구 로직을 작성할 수 있습니다.

이처럼 기존 구현과 새로운 구현은 비슷한 개념을 제공하지만 API가 완전히 동일하지는 않습니다.

---

### Spring Batch 5.x와 6.x의 Retry 횟수 차이

이번 내용에서 반드시 기억해야 하는 부분입니다.

Spring Batch의 기존 Chunk 구현과 새로운 Chunk 구현은 Retry Limit의 의미가 다릅니다.

#### Spring Batch 5.x

기존 FaultTolerantStepBuilder에서는 retryLimit을 최초 실행을 포함한 전체 실행 횟수로 계산합니다.

```java
.retryLimit(3)
```

최대 실행 횟수는 다음과 같습니다.

```text
최초 실행 1회

추가 Retry 2회

총 3회
```

#### Spring Batch 6.x의 새로운 Chunk 모델

새로운 ChunkOrientedStepBuilder에서는 retryLimit이 최초 실행 이후의 추가 재시도 횟수를 의미합니다.

```java
.retryLimit(3)
```

최대 실행 횟수는 다음과 같습니다.

```text
최초 실행 1회

추가 Retry 3회

총 4회
```

#### 비교

| 설정 | 기존 Chunk 구현 | 새로운 Chunk 구현 |
|---|---:|---:|
| retryLimit(1) | 총 1회 | 총 2회 |
| retryLimit(2) | 총 2회 | 총 3회 |
| retryLimit(3) | 총 3회 | 총 4회 |
| retryLimit(5) | 총 5회 | 총 6회 |

여기서 중요한 점은 Spring Batch 6.x에서도 Deprecated된 기존 Chunk Builder를 사용할 수 있다는 사실입니다.

따라서 버전만으로 판단하는 것보다 **어떤 Step Builder와 Chunk 구현을 사용하는지** 확인하는 것이 정확합니다.

---

### Spring Batch 5.x와 6.x의 내부 구조 차이

#### 기존 Stateful Retry

Spring Batch 5.x의 기존 FaultTolerantChunkProcessor는 Spring Retry를 기반으로 재시도를 수행했습니다.

처리 실패가 발생하면 Chunk 트랜잭션을 롤백하고, 상태 유지형 Retry를 이용하여 동일한 작업을 다시 처리할 수 있었습니다.

```text
Chunk 트랜잭션 시작
        │
        ▼
ItemProcessor 또는 ItemWriter
        │
        ▼
예외 발생
        │
        ▼
RetryContext 상태 저장
        │
        ▼
트랜잭션 Rollback
        │
        ▼
새로운 트랜잭션
        │
        ▼
동일한 작업 재시도
```

이 구조에서는 RetryState와 RetryContextCache가 중요한 역할을 했습니다.

#### 새로운 Stateless Retry

Spring Batch 6.x의 새로운 ChunkOrientedStep은 Spring Framework Retry를 사용합니다.

이 구현에서는 실패한 Processor 또는 Writer 호출을 **동일한 Chunk 트랜잭션 안에서 다시 실행할 수 있습니다.**

```text
Chunk 트랜잭션 시작
        │
        ▼
ItemProcessor 또는 ItemWriter
        │
        ▼
예외 발생
        │
        ▼
RetryPolicy 확인
        │
        ▼
동일한 트랜잭션에서 재시도
        │
        ▼
성공하면 처리 계속
```

따라서 새로운 구현에서는 이전처럼 모든 재시도 사이에 트랜잭션이 롤백되는 것이 아닙니다.

이 차이는 데이터베이스 오류를 처리할 때 매우 중요합니다.

---

### Retry와 Rollback의 관계

Retry를 적용할 때 가장 중요한 문제 중 하나가 트랜잭션입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
트랜잭션 시작
    │
    ▼
데이터베이스 INSERT
    │
    ▼
예외 발생
    │
    ▼
Retry
```

이때 예외가 발생하더라도 트랜잭션이 정상적으로 유지된다면 재시도가 성공할 가능성이 있습니다.

하지만 데이터베이스가 이미 해당 트랜잭션을 실패 상태로 변경했다면 문제가 달라집니다.

예를 들어 PostgreSQL에서는 특정 SQL 오류 이후 현재 트랜잭션을 더 이상 정상적으로 사용할 수 없는 상태가 될 수 있습니다.

이런 상황에서 같은 트랜잭션으로 Retry를 반복해도 문제가 해결되지 않습니다.

또한 JPA에서 flush()가 실패하면 EntityManager의 상태가 불안정해질 수 있습니다.

따라서 다음과 같이 구분해야 합니다.

| 오류 상황 | 검토 방향 |
|---|---|
| 외부 API의 일시적인 오류 | Retry 고려 |
| 트랜잭션 상태에 영향을 주지 않는 오류 | Retry 고려 |
| JPA flush 실패 | Rollback 이후 재처리 검토 |
| PostgreSQL 트랜잭션 실패 상태 | 새로운 트랜잭션 필요 |
| 데이터 형식 오류 | Skip 또는 실패 |
| 정합성 위반 | 실패 또는 별도 복구 |

**Retry를 적용했다고 해서 실패한 트랜잭션이 자동으로 정상 상태로 복구되는 것은 아닙니다.**

이 점을 반드시 기억해야 합니다.

---

### Retry와 ItemWriter의 부작용

ItemWriter에서 Retry를 사용할 때는 더욱 주의해야 합니다.

예를 들어 다음 Chunk가 있다고 가정하겠습니다.

```text
Chunk
[
    item1,
    item2,
    item3
]
```

Writer가 다음과 같이 동작합니다.

```text
item1 → INSERT 성공

item2 → INSERT 성공

item3 → 예외 발생
```

이때 동일한 트랜잭션 안에서 Writer를 다시 실행한다고 가정하겠습니다.

```text
Retry

item1 → INSERT 재실행

item2 → INSERT 재실행

item3 → INSERT 재실행
```

첫 번째 시도에서 발생한 부작용이 제거되지 않았다면 중복 INSERT가 발생할 수 있습니다.

따라서 Writer를 재시도할 때는 다음 사항을 확인해야 합니다.

- 실패한 시도의 변경 사항이 남아 있는가?
- Writer가 동일한 Chunk를 여러 번 처리해도 안전한가?
- 데이터베이스에 Unique Key가 존재하는가?
- 외부 API가 멱등성 키를 지원하는가?
- 트랜잭션이 여전히 정상적인 상태인가?

특히 외부 시스템에 요청하는 Writer에서는 다음과 같은 상황이 발생할 수 있습니다.

```text
외부 결제 요청
    │
    ▼
결제 승인 성공
    │
    ▼
응답 수신 Timeout
    │
    ▼
Spring Batch에서 예외 발생
    │
    ▼
Retry
    │
    ▼
동일한 결제 요청 재전송
```

외부 시스템에서는 이미 결제가 승인되었지만 내부에서는 실패로 판단한 상황입니다.

이때 같은 요청을 다시 보내면 중복 결제가 발생할 수 있습니다.

따라서 결제나 정산과 같은 도메인에서는 무조건 재시도하기보다 먼저 외부 시스템의 처리 결과를 확인하는 전략이 필요할 수 있습니다.

---

### RetryTemplate 단위 테스트

이번에는 Spring Framework 7의 RetryTemplate을 테스트하겠습니다.

#### 1. 두 번 실패하고 세 번째 성공하는 테스트

```java
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

import org.springframework.core.retry.RetryPolicy;
import org.springframework.core.retry.RetryTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RetryTemplateTest {

    @Test
    void 두_번_실패한_후_세_번째_실행에서_성공한다() {

        RetryPolicy policy = RetryPolicy.builder()
                .includes(TransientBatchException.class)
                .maxRetries(2)
                .delay(Duration.ZERO)
                .build();

        RetryTemplate template =
                new RetryTemplate(policy);

        AtomicInteger attempts =
                new AtomicInteger();

        String result = template.invoke(() -> {

            int attempt =
                    attempts.incrementAndGet();

            if (attempt <= 2) {

                throw new TransientBatchException(
                        "일시적인 오류"
                );
            }

            return "SUCCESS";
        });

        assertEquals("SUCCESS", result);

        assertEquals(3, attempts.get());
    }

    static class TransientBatchException
            extends RuntimeException {

        public TransientBatchException(String message) {
            super(message);
        }
    }
}
```

이 테스트에서는 RetryPolicy를 다음과 같이 설정했습니다.

```java
.maxRetries(2)
```

따라서 최초 실행 이후 최대 두 번의 재시도가 가능합니다.

총 세 번째 실행에서 성공하므로 최종 결과는 SUCCESS입니다.

#### 2. 재시도 대상이 아닌 예외 테스트

```java
@Test
void 등록되지_않은_예외는_추가_재시도하지_않는다() {

    RetryPolicy policy = RetryPolicy.builder()
            .includes(TransientBatchException.class)
            .maxRetries(3)
            .delay(Duration.ZERO)
            .build();

    RetryTemplate template =
            new RetryTemplate(policy);

    AtomicInteger attempts =
            new AtomicInteger();

    assertThrows(
            IllegalArgumentException.class,
            () -> template.invoke(() -> {

                attempts.incrementAndGet();

                throw new IllegalArgumentException(
                        "재시도 대상이 아닌 오류"
                );
            })
    );

    assertEquals(1, attempts.get());
}
```

필요한 import는 다음과 같습니다.

```java
import static org.junit.jupiter.api.Assertions.assertThrows;
```

이 테스트에서는 IllegalArgumentException을 발생시킵니다.

하지만 RetryPolicy에는 TransientBatchException만 등록되어 있습니다.

따라서 추가 재시도가 수행되지 않습니다.

---

### 실무에서의 활용

#### 1. Retry 대상 예외를 구체적으로 지정하자

다음과 같은 설정은 신중해야 합니다.

```java
.retry(Exception.class)
```

모든 Exception을 재시도 대상으로 등록하면 재시도해도 해결되지 않는 오류까지 반복해서 실행할 수 있습니다.

가능하면 다음과 같이 구체적인 예외를 지정하는 것이 좋습니다.

```java
.retry(TransientBatchException.class)
```

#### 2. Retry 횟수는 외부 시스템의 특성에 따라 결정하자

외부 API의 평균 응답 시간과 장애 복구 특성을 고려해야 합니다.

재시도 횟수가 많다고 항상 안정성이 높아지는 것은 아닙니다.

오히려 전체 배치 실행 시간이 증가하고 외부 시스템에 부하가 집중될 수 있습니다.

#### 3. BackOff를 함께 적용하자

일시적인 장애에서는 즉시 재시도하는 것보다 일정 시간 기다리는 것이 유리할 수 있습니다.

특히 외부 API의 Rate Limit이나 일시적인 과부하에 대응할 때 유용합니다.

#### 4. Exponential BackOff와 Jitter를 고려하자

대량의 요청이 동시에 실패하면 모든 요청이 같은 시점에 재시도할 수 있습니다.

이 경우 특정 순간에 요청이 집중될 수 있습니다.

따라서 재시도 간격을 점진적으로 증가시키고 Jitter를 적용하는 방식을 고려할 수 있습니다.

#### 5. 데이터 오류에는 Retry를 사용하지 말자

잘못된 데이터 형식이나 필수값 누락처럼 입력 데이터 자체에 문제가 있다면 재시도해도 성공할 가능성이 낮습니다.

이러한 오류에는 Skip이나 명시적인 실패 정책이 더 적절할 수 있습니다.

#### 6. Retry와 Skip을 함께 사용할 때 처리 순서를 확인하자

특정 예외를 Retry와 Skip 대상으로 모두 등록할 수 있습니다.

이 경우 재시도를 모두 소진한 후 해당 Item을 Skip할 수 있습니다.

하지만 이러한 정책이 모든 비즈니스 상황에 적합한 것은 아닙니다.

특히 결제나 정산처럼 처리 결과가 불확실한 작업에서는 Skip으로 데이터를 제외하는 것이 위험할 수 있습니다.

#### 7. RetryContext와 ExecutionContext를 혼동하지 말자

RetryContext는 재시도 중의 상태를 관리합니다.

ExecutionContext는 배치 재시작에 필요한 상태를 관리합니다.

두 객체는 목적과 생명주기가 다릅니다.

#### 8. Stateful Retry의 Key를 안정적으로 설계하자

기존 Stateful Retry에서는 작업을 식별하기 위한 Key가 중요합니다.

동일한 작업은 동일한 Key를 사용해야 이전 RetryContext를 찾을 수 있습니다.

반대로 서로 다른 작업에 같은 Key를 사용하면 상태가 충돌할 수 있습니다.

따라서 비즈니스 ID나 안정적인 고유 식별자를 사용하는 것이 좋습니다.

#### 9. RecoveryCallback에서 무조건 성공을 반환하지 말자

실제 작업이 실패했는데 RecoveryCallback에서 성공값을 반환하면 데이터 정합성 문제가 발생할 수 있습니다.

복구 작업에서는 실패 이력을 기록하거나 별도 재처리 대상으로 등록하는 등의 명확한 정책이 필요합니다.

#### 10. Retry와 트랜잭션 경계를 함께 설계하자

Spring Batch 6.x의 새로운 Chunk 구현에서는 같은 트랜잭션 안에서 재시도할 수 있습니다.

따라서 트랜잭션이 실패 상태가 된 경우에는 Retry가 효과적으로 동작하지 않을 수 있습니다.

DB 오류를 재시도 대상으로 등록하기 전에 실제 트랜잭션 동작을 확인해야 합니다.

#### 11. 외부 API 호출에는 멱등성을 확보하자

외부 API 호출 이후 응답 수신에 실패하면 동일한 요청이 다시 전달될 수 있습니다.

이러한 상황에서는 멱등성 키나 처리 상태 조회 API를 활용하는 것이 좋습니다.

특히 결제, 포인트 지급, 쿠폰 발급, 알림 발송과 같은 작업에서는 중복 실행을 방지해야 합니다.

#### 12. Retry 횟수와 최종 성공 여부를 모니터링하자

Retry가 발생하더라도 최종적으로 성공한다면 Step은 정상 완료될 수 있습니다.

하지만 Retry가 반복적으로 발생한다는 것은 외부 시스템이나 내부 처리 구조에 문제가 존재한다는 신호일 수 있습니다.

따라서 다음 지표를 수집하는 것이 좋습니다.

```text
Retry 발생 횟수

최초 실행 성공 비율

Retry 이후 성공 비율

Retry 최종 실패 횟수

재시도 대상 예외 유형

재시도 대기 시간
```

이러한 지표는 장애 징후를 조기에 발견하는 데 도움이 됩니다.

---

### Retry와 Repeat의 차이

앞서 살펴본 RepeatTemplate과 이번 RetryTemplate을 비교하겠습니다.

두 구현체 모두 반복 실행을 수행하지만 목적은 다릅니다.

| 구분 | RepeatTemplate | RetryTemplate |
|---|---|---|
| 목적 | 일반적인 작업 반복 | 실패한 작업 재시도 |
| 반복 조건 | CompletionPolicy | RetryPolicy |
| 실행 대상 | RepeatCallback | RetryCallback 또는 Retryable |
| 반복 원인 | 작업 자체의 반복 | 예외 또는 실패 |
| 상태 관리 | RepeatContext | RetryContext 또는 RetryState |
| 대기 시간 | 직접 구현 또는 별도 제어 | BackOff 정책 |
| 대표 사용 사례 | 일정 횟수 작업 실행 | 일시적인 오류 복구 |

Repeat는 정상적인 작업을 반복하는 기능입니다.

Retry는 실패한 작업을 복구하기 위해 다시 실행하는 기능입니다.

따라서 다음과 같이 이해할 수 있습니다.

```text
Repeat

작업 실행 → 작업 실행 → 작업 실행
```

```text
Retry

작업 실행 → 실패 → 재시도 → 성공
```

두 개념을 구분하면 Spring Batch의 반복 처리와 내결함성 구조를 더 명확하게 이해할 수 있습니다.

---

### 전체 구조

지금까지 살펴본 Retry의 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["Chunk 처리"]

    C --> D["ItemReader"]

    D --> E["ItemProcessor"]

    E --> F{"예외 발생?"}

    F -->|"아니요"| G["ItemWriter"]

    F -->|"예"| H["RetryPolicy"]

    H --> I{"재시도 대상 예외?"}

    I -->|"아니요"| J["후속 오류 정책"]

    I -->|"예"| K{"Retry Limit 초과?"}

    K -->|"아니요"| L["BackOff"]

    L --> M["동일한 작업 재실행"]

    M --> E

    K -->|"예"| J

    G --> N{"Writer 예외?"}

    N -->|"아니요"| O["Chunk 처리 완료"]

    N -->|"예"| P["Writer RetryPolicy"]

    P --> Q{"Retry 가능?"}

    Q -->|"예"| R["Writer 재실행"]
    R --> G

    Q -->|"아니요"| J

    J --> S{"Skip 또는 복구 가능?"}

    S -->|"예"| T["정책에 따른 후속 처리"]
    S -->|"아니요"| U["Step FAILED"]
```

이 그림은 Retry의 정책적 실행 흐름을 나타낸 것입니다.

실제 Spring Batch 내부에서는 RetryPolicy의 실행 방식, 트랜잭션 경계, Reader의 상태 관리 및 Writer의 부작용에 따라 세부 동작이 달라질 수 있습니다.

특히 Spring Batch 5.x의 기존 Stateful Retry와 Spring Batch 6.x의 새로운 Stateless Retry는 반드시 구분해야 합니다.

---

### 정리

Spring Batch의 Retry는 ItemReader, ItemProcessor, ItemWriter에서 발생할 수 있는 일시적인 오류에 대해 동일한 작업을 다시 실행하도록 지원하는 내결함성 기능입니다.

기존 Spring Batch에서는 Spring Retry 기반의 RetryTemplate과 RetryPolicy를 이용하여 이러한 기능을 구현했습니다.

RetryTemplate은 RetryCallback을 반복 실행합니다.

RetryPolicy는 재시도할 예외 유형과 최대 실행 횟수를 결정합니다.

RetryContext는 재시도 횟수와 마지막 예외 등의 상태를 관리합니다.

BackOffPolicy는 재시도 사이의 대기 시간을 제어합니다.

RecoveryCallback은 모든 재시도가 실패했을 때 후속 작업을 수행할 수 있도록 합니다.

또한 기존 Stateful Retry에서는 RetryState와 RetryContextCache를 이용하여 트랜잭션 롤백 이후에도 이전 재시도 상태를 이어갈 수 있었습니다.

하지만 Spring Batch 6.x에서는 새로운 ChunkOrientedStep을 도입하면서 Retry 구현 방식이 변경되었습니다.

Spring Framework 7의 Retry 기능을 사용하며, 같은 Chunk 트랜잭션 안에서 실패한 작업을 다시 실행할 수 있습니다.

따라서 기존 Stateful Retry와 새로운 Stateless Retry는 트랜잭션 처리 측면에서 차이가 있습니다.

또한 retryLimit의 의미도 다릅니다.

기존 Spring Batch에서는 최초 실행을 포함한 전체 시도 횟수를 의미했지만, 새로운 Chunk 모델에서는 최초 실행 이후의 추가 재시도 횟수를 의미합니다.

이번 예제에서는 ItemProcessor가 숫자 2를 처리하면서 처음 두 번 실패하고 세 번째 실행에서 성공하도록 구성했습니다.

Spring Batch는 설정된 RetryPolicy에 따라 동일한 Item을 재처리했으며, 최종적으로 모든 Item을 정상적으로 처리할 수 있었습니다.

이러한 동작을 통해 Retry는 단순히 동일한 메서드를 여러 번 호출하는 기능이 아니라, 예외 유형과 재시도 횟수, 대기 시간, 트랜잭션 및 복구 정책을 함께 관리하는 기능이라는 사실을 이해할 수 있습니다.

실무에서는 다음 사항을 반드시 고려해야 합니다.

첫 번째는 재시도 대상 예외를 명확하게 구분하는 것입니다.

두 번째는 적절한 재시도 횟수와 BackOff를 설정하는 것입니다.

세 번째는 트랜잭션 상태가 재시도 가능한 상태인지 확인하는 것입니다.

네 번째는 동일한 작업을 여러 번 실행해도 데이터 정합성이 유지되도록 멱등성을 확보하는 것입니다.

마지막으로 재시도를 모두 소진했을 때의 처리 정책을 명확하게 정의해야 합니다.

결국 Retry를 안정적으로 사용하기 위해 가장 중요한 것은 **실패한 작업을 무조건 다시 실행하는 것이 아니라, 재시도했을 때 복구 가능하고 중복 실행에도 안전한 작업에 적절한 정책을 적용하는 것**입니다.

#### 한 줄 요약

**Spring Batch Retry는 설정된 예외와 RetryPolicy에 따라 실패한 작업을 재실행하는 내결함성 기능으로, RetryTemplate·RetryContext·BackOff 및 복구 정책을 통해 재시도를 제어하며 Spring Batch 5.x와 6.x의 트랜잭션 및 재시도 횟수 차이를 이해하는 것이 중요합니다.**

## Retry (2)


### Spring Batch Retry와 Skip의 조합 및 RetryPolicy의 내부 동작 원리

Spring Batch는 대량의 데이터를 처리하는 과정에서 발생하는 오류에 대응하기 위해 `Retry`와 `Skip` 기능을 제공합니다.

두 기능은 모두 Fault Tolerance에 속하지만 목적은 다릅니다.

Retry는 실패한 작업을 다시 실행하는 기능입니다.

반면 Skip은 특정 Item의 처리를 건너뛰고 다음 Item으로 진행하는 기능입니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
0
1
2
3
4
5
6
7
8
9
```

ItemProcessor는 각 데이터를 전달받아 처리합니다.

그런데 데이터 2와 3을 처리할 때 예외가 발생하도록 구현했다고 가정하겠습니다.

```java
@Override
public String process(String item) {

    if ("2".equals(item) || "3".equals(item)) {

        throw new RetryableItemException(
                "처리할 수 없는 데이터: " + item
        );
    }

    return item;
}
```

이 상태에서 Retry를 활성화하면 어떻게 될까요?

처음에는 다음과 같이 예상할 수 있습니다.

```text
item 0 → 성공

item 1 → 성공

item 2 → 예외 발생

Retry 실행

item 3 → 예외 발생

Retry 실행

item 4 → 성공
```

즉, Retry가 두 번 실행되었으므로 데이터 2와 3을 지나 다음 데이터로 이동한다고 생각할 수 있습니다.

하지만 **Retry는 실패한 Item을 건너뛰는 기능이 아닙니다.**

Retry는 동일한 작업을 다시 실행하는 기능입니다.

따라서 실제로는 다음과 같은 상황이 발생합니다.

```text
item 0 → 성공

item 1 → 성공

item 2 → 예외 발생

Retry

item 2 → 다시 예외 발생

Retry 횟수 소진

Step FAILED
```

데이터 2에서 계속 예외가 발생한다면 Retry를 몇 번 수행하더라도 데이터 3으로 이동하지 못합니다.

이러한 상황에서 필요한 기능이 Skip입니다.

Retry와 Skip을 함께 설정하면 **일정 횟수 재시도한 후에도 실패하는 Item을 건너뛰고 다음 Item을 처리하도록 구성**할 수 있습니다.

이번에는 이 과정이 실제로 어떻게 이루어지는지 자세히 살펴보겠습니다.

---

### 개념

#### Retry와 Skip은 서로 다른 문제를 해결한다

Retry와 Skip의 차이를 이해하려면 먼저 다음 두 가지 상황을 구분해야 합니다.

**첫 번째는 일시적인 오류입니다.**

예를 들어 외부 API에서 일시적인 네트워크 오류가 발생했습니다.

```text
첫 번째 요청 → 실패

두 번째 요청 → 실패

세 번째 요청 → 성공
```

이러한 오류는 동일한 요청을 다시 실행하면 정상적으로 처리될 가능성이 있습니다.

따라서 Retry가 적합할 수 있습니다.

**두 번째는 입력 데이터 자체의 오류입니다.**

예를 들어 특정 고객의 필수 정보가 존재하지 않는 상황입니다.

```text
Customer 2

email = null
```

같은 고객 데이터를 반복해서 처리해도 이메일은 계속 null입니다.

따라서 Retry를 수행해도 오류가 해결되지 않습니다.

이 경우 비즈니스적으로 해당 데이터를 제외할 수 있다면 Skip이 적합합니다.

두 기능을 비교하면 다음과 같습니다.

| 구분 | Retry | Skip |
|---|---|---|
| 목적 | 실패한 작업 복구 | 오류 데이터 제외 |
| 처리 방식 | 동일한 작업 재실행 | 현재 Item을 건너뜀 |
| 입력 데이터 | 동일한 Item 재사용 | 해당 Item을 처리 대상에서 제외 |
| 주요 정책 | RetryPolicy | SkipPolicy |
| 제한값 | retryLimit | skipLimit |
| 대표 상황 | 일시적인 네트워크 오류 | 복구 불가능한 데이터 오류 |
| 결과 | 성공하면 정상 처리 | 해당 Item을 제외하고 계속 진행 |

실무에서는 두 기능을 조합할 수 있습니다.

```text
Item 처리
    │
    ▼
예외 발생
    │
    ▼
Retry
    │
    ▼
계속 실패
    │
    ▼
Retry 횟수 소진
    │
    ▼
Skip 가능 여부 확인
    │
    ├── 가능 → 해당 Item 제외
    │
    └── 불가능 → Step 실패
```

이 구조는 Retry와 Skip의 역할을 결합한 것입니다.

---

### 왜 Retry와 Skip을 함께 사용하는가?

#### Retry만으로는 해결되지 않는 오류가 존재하기 때문

다음과 같은 ItemProcessor가 있다고 가정하겠습니다.

```java
public class RetryItemProcessor
        implements ItemProcessor<String, String> {

    @Override
    public String process(String item) {

        if ("2".equals(item) || "3".equals(item)) {

            throw new RetryableItemException(
                    "Item 처리 실패: " + item
            );
        }

        return item;
    }
}
```

여기서는 데이터 2와 3을 처리할 때 항상 예외가 발생합니다.

이 예외는 일시적인 오류가 아닙니다.

입력값에 따라 결정적으로 발생하는 오류입니다.

따라서 아무리 Retry를 수행해도 정상적으로 처리되지 않습니다.

그런데 다음과 같이 Retry만 설정했다고 가정하겠습니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
```

Spring Batch 5.x의 기존 Chunk 처리 방식에서는 `retryLimit(2)`가 **최초 실행을 포함한 최대 두 번의 실행**을 의미합니다.

따라서 데이터 2는 다음과 같이 처리됩니다.

```text
첫 번째 실행

item = 2

RetryableItemException 발생
```

```text
두 번째 실행

item = 2

RetryableItemException 발생
```

이제 Retry 기회를 모두 사용했습니다.

하지만 데이터 2는 여전히 정상적으로 처리되지 않았습니다.

Skip이 설정되어 있지 않다면 최종적으로 예외가 전파되어 Step이 실패합니다.

반면 다음과 같이 Skip을 함께 설정하면 결과가 달라집니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
.skip(RetryableItemException.class)
.skipLimit(2)
```

이제 데이터 2는 Retry를 모두 소진한 후 Skip할 수 있습니다.

데이터 3도 동일하게 처리됩니다.

따라서 다음 데이터인 4부터는 정상적으로 처리를 이어갈 수 있습니다.

---

### 주요 특징

#### Retry와 Skip을 함께 사용했을 때의 실행 결과

먼저 데이터가 다음과 같이 존재한다고 가정하겠습니다.

```text
0
1
2
3
4
5
6
7
8
9
```

Chunk Size는 5입니다.

따라서 첫 번째 Chunk는 다음과 같이 구성됩니다.

```text
Chunk 1

[
    0,
    1,
    2,
    3,
    4
]
```

두 번째 Chunk는 다음과 같습니다.

```text
Chunk 2

[
    5,
    6,
    7,
    8,
    9
]
```

이때 데이터 2와 3에서 예외가 발생하도록 구성하겠습니다.

Retry와 Skip의 제한값은 다음과 같습니다.

```java
.retryLimit(2)
.skipLimit(2)
```

Spring Batch 5.x의 기존 구현을 기준으로 예상되는 결과는 다음과 같습니다.

| Item | 처리 결과 | Retry | Skip |
|---:|---|---|---|
| 0 | 정상 처리 | 없음 | 없음 |
| 1 | 정상 처리 | 없음 | 없음 |
| 2 | 계속 실패 | 최대 2회 실행 | Skip |
| 3 | 계속 실패 | 최대 2회 실행 | Skip |
| 4 | 정상 처리 | 없음 | 없음 |
| 5 | 정상 처리 | 없음 | 없음 |
| 6 | 정상 처리 | 없음 | 없음 |
| 7 | 정상 처리 | 없음 | 없음 |
| 8 | 정상 처리 | 없음 | 없음 |
| 9 | 정상 처리 | 없음 | 없음 |

결과적으로 Writer에는 다음 데이터가 전달됩니다.

```text
0
1
4
5
6
7
8
9
```

총 10건 중 2건이 Skip되었습니다.

따라서 정상적으로 처리되는 데이터는 8건입니다.

이제 이러한 결과가 발생하는 내부 동작을 살펴보겠습니다.

---

### Spring Batch 5.x의 Stateful Retry 구조

Spring Batch 5.x의 기존 Chunk 처리에서는 `FaultTolerantChunkProcessor`와 Spring Retry의 Stateful Retry를 활용하여 재시도를 처리합니다.

Stateful Retry의 핵심은 **실패한 Item의 재시도 상태를 보관하고, 트랜잭션이 롤백된 후에도 동일한 Item의 Retry 횟수를 이어서 관리하는 것**입니다.

예를 들어 다음과 같은 Chunk가 있다고 가정하겠습니다.

```text
[
    0,
    1,
    2,
    3,
    4
]
```

ItemProcessor는 순서대로 Item을 처리합니다.

처음에는 다음과 같이 진행됩니다.

```text
item 0 → 정상

item 1 → 정상

item 2 → 예외 발생
```

예외가 발생하면 기존 Chunk 트랜잭션이 롤백될 수 있습니다.

이후 Spring Batch는 보관하고 있는 Chunk 데이터를 이용하여 처리 작업을 다시 수행할 수 있습니다.

```text
Chunk 재처리

item 0
item 1
item 2
item 3
item 4
```

이때 중요한 점이 있습니다.

**Chunk를 다시 처리한다고 해서 ItemReader가 원본 데이터베이스나 파일에서 반드시 동일한 데이터를 다시 읽는 것은 아닙니다.**

일반적인 비트랜잭션 Reader에서는 이미 읽은 Item이 Chunk 버퍼에 보관되어 있을 수 있습니다.

따라서 이후 처리에서는 보관된 Item을 재사용합니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["Input Chunk 생성"]

    B --> C["0, 1, 2, 3, 4"]

    C --> D["ItemProcessor"]

    D --> E{"예외 발생?"}

    E -->|"아니요"| F["다음 Item"]

    E -->|"예"| G["RetryContext에 실패 상태 기록"]

    G --> H["트랜잭션 Rollback"]

    H --> I["Chunk 재처리"]

    I --> C
```

이것이 기존 Stateful Retry의 주요 특징입니다.

다만 이 구조는 Spring Batch 5.x의 기존 Chunk 처리 방식에 해당합니다.

Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Processor나 Writer의 실패한 호출을 해당 위치에서 재시도할 수 있으므로 동일한 흐름을 그대로 적용해서는 안 됩니다.

---

### Retry가 발생해도 다음 Item으로 이동하지 않는 이유

이번 내용에서 가장 중요한 부분입니다.

다음 조건을 살펴보겠습니다.

```java
if ("2".equals(item) || "3".equals(item)) {

    throw new RetryableItemException();
}
```

최초 실행에서 데이터 2가 전달되었습니다.

```text
item = 2
```

조건에 해당하기 때문에 예외가 발생합니다.

```text
RetryableItemException
```

이후 Retry가 진행됩니다.

그런데 Retry는 **현재 작업을 다시 실행하는 기능**입니다.

따라서 재시도 대상은 데이터 3이 아닙니다.

여전히 데이터 2입니다.

```text
Retry 1회

item = 2
```

조건이 동일하기 때문에 다시 예외가 발생합니다.

```text
RetryableItemException
```

따라서 다음과 같은 흐름은 발생하지 않습니다.

```text
item 2 → 실패

Retry

item 3 → 실패

Retry

item 4 → 성공
```

실제 흐름은 다음과 같습니다.

```text
item 2 → 실패

Retry

item 2 → 실패

Retry 기회 소진
```

여기서 데이터 2를 제외해야만 다음 데이터로 진행할 수 있습니다.

이 작업을 수행하는 기능이 Skip입니다.

즉, Retry와 Skip의 관계는 다음과 같습니다.

**Retry는 동일한 Item을 다시 처리합니다.**

**Skip은 문제가 있는 Item을 처리 대상에서 제외합니다.**

---

### RetryContext의 역할

Stateful Retry에서는 실패한 Item마다 재시도 상태를 관리해야 합니다.

예를 들어 다음 두 데이터에서 오류가 발생한다고 가정하겠습니다.

```text
item 2

item 3
```

두 데이터는 서로 다른 Item입니다.

따라서 각각의 재시도 상태를 구분해야 합니다.

이를 위해 사용하는 핵심 객체가 `RetryContext`입니다.

RetryContext는 다음과 같은 정보를 관리합니다.

| 정보 | 설명 |
|---|---|
| Retry Count | 실패한 시도의 누적 상태 |
| Last Throwable | 가장 최근에 발생한 예외 |
| Parent Context | 상위 RetryContext |
| 사용자 정의 속성 | 실행 중 필요한 추가 상태 |

Stateful Retry에서는 이러한 상태를 Item별로 구분하여 관리할 수 있습니다.

예를 들어 다음과 같이 생각할 수 있습니다.

```text
item 2
    │
    ▼
RetryContext
    │
    ├── retryCount = 1
    └── lastException = RetryableItemException
```

반면 item 3은 아직 처리하지 않았습니다.

따라서 item 3의 재시도 상태는 item 2와 독립적입니다.

```text
item 3
    │
    ▼
RetryContext
    │
    ├── retryCount = 0
    └── lastException = null
```

여기서 중요한 점은 Retry Count가 Step 전체의 하나의 공통 카운터가 아니라는 사실입니다.

**Stateful Retry에서는 동일한 작업을 식별하여 해당 작업의 재시도 상태를 관리합니다.**

따라서 데이터 2가 Retry를 모두 소진하더라도 데이터 3은 자신의 재시도 정책에 따라 별도로 처리할 수 있습니다.

---

### RetryState와 RetryContextCache

Stateful Retry에서는 트랜잭션이 롤백된 후에도 이전 재시도 상태를 찾을 수 있어야 합니다.

이를 위해 다음 두 구성 요소를 사용합니다.

`RetryState`

현재 처리 중인 작업을 식별하는 역할입니다.

`RetryContextCache`

작업 식별자를 기준으로 RetryContext를 보관하는 역할입니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemProcessor"] --> B["item 2 처리"]

    B --> C["예외 발생"]

    C --> D["RetryState"]

    D --> E["Key = item 2"]

    E --> F["RetryContextCache"]

    F --> G["RetryContext 저장"]

    G --> H["트랜잭션 Rollback"]

    H --> I["Chunk 재처리"]

    I --> J["item 2 다시 처리"]

    J --> K["RetryState의 Key 조회"]

    K --> F

    F --> L["이전 RetryContext 반환"]

    L --> M["Retry Count 확인"]
```

이 구조에서 중요한 것은 Item의 식별자입니다.

예를 들어 데이터 2를 처리하다가 예외가 발생했습니다.

```text
RetryState Key = "2"
```

RetryContextCache는 해당 Key에 대한 RetryContext를 저장합니다.

```text
"2" → RetryContext(retryCount=1)
```

이후 트랜잭션이 롤백되고 Chunk가 다시 처리됩니다.

다시 데이터 2가 전달되면 동일한 Key를 사용하여 이전 Context를 조회합니다.

```text
"2" → RetryContext(retryCount=1)
```

따라서 Spring Batch는 데이터 2가 이미 한 번 실패했다는 사실을 알 수 있습니다.

이렇게 동일한 Item의 Retry 상태를 이어서 관리할 수 있습니다.

#### Item의 Key가 중요한 이유

Stateful Retry에서는 같은 논리적 Item을 동일한 Key로 식별할 수 있어야 합니다.

단순한 문자열 예제에서는 다음과 같이 사용할 수 있습니다.

```text
"2"
```

하지만 실제 도메인에서는 다음과 같은 정보를 사용하는 것이 적절합니다.

```text
orderId

paymentId

customerId

shipmentId
```

예를 들어 주문 데이터를 처리한다면 다음과 같은 Key를 사용할 수 있습니다.

```text
orderId = 10001
```

동일한 주문 데이터가 재처리되더라도 같은 Key를 반환해야 합니다.

반대로 서로 다른 주문이 같은 Key를 사용하면 Retry 상태가 충돌할 수 있습니다.

따라서 Stateful Retry에서는 안정적인 비즈니스 식별자를 사용하는 것이 중요합니다.

---

### Retry 횟수 소진 이후의 내부 흐름

이번에는 데이터 2가 두 번 모두 실패했다고 가정하겠습니다.

설정은 다음과 같습니다.

```java
.retryLimit(2)
```

Spring Batch 5.x의 기존 Chunk 구현에서는 최초 실행을 포함하여 총 두 번 시도합니다.

```text
item 2

1차 실행 → 실패

2차 실행 → 실패
```

RetryContext에는 실패 상태가 기록됩니다.

```text
RetryContext

retryCount = 2
```

이제 RetryPolicy는 더 이상 재시도할 수 없다고 판단합니다.

개념적으로 다음과 같습니다.

```java
boolean canRetry =
        retryCount < maxAttempts;
```

현재 값은 다음과 같습니다.

```text
retryCount = 2

maxAttempts = 2
```

따라서 추가 실행이 허용되지 않습니다.

```text
canRetry = false
```

RetryTemplate은 더 이상 RetryCallback을 실행하지 않습니다.

이후 재시도 소진 상태에 대한 후속 처리가 진행됩니다.

기존 Stateful Retry에서는 이 과정에서 RecoveryCallback을 사용할 수 있습니다.

---

### RecoveryCallback과 Skip의 관계

Retry를 모두 소진한 후에는 어떤 작업을 수행해야 할까요?

기본적으로 다음과 같은 선택지가 존재합니다.

| 상황 | 결과 |
|---|---|
| Retry 성공 | 정상 처리 |
| Retry 실패, Skip 불가 | Step 실패 |
| Retry 실패, Skip 가능 | 해당 Item 제외 |
| 별도 복구 정책 존재 | 복구 정책에 따라 처리 |

기존 Spring Batch의 FaultTolerantChunkProcessor는 Retry를 모두 소진한 후 Recovery 경로에서 Skip 여부를 확인할 수 있습니다.

이때 핵심적인 것은 SkipPolicy입니다.

```java
.skip(RetryableItemException.class)
.skipLimit(2)
```

이 설정이 존재한다면 RetryableItemException은 Skip 대상입니다.

그리고 아직 Skip Limit을 초과하지 않았다면 해당 Item을 건너뛸 수 있습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["item 2 처리"] --> B["RetryableItemException"]

    B --> C["RetryPolicy 확인"]

    C --> D{"Retry 가능?"}

    D -->|"예"| E["동일한 Item 재실행"]

    E --> B

    D -->|"아니요"| F["Recovery 경로"]

    F --> G["SkipPolicy.shouldSkip()"]

    G --> H{"Skip 가능?"}

    H -->|"예"| I["item 2 제외"]

    I --> J["다음 Item 처리"]

    H -->|"아니요"| K["예외 전파"]

    K --> L["Step FAILED"]
```

이때 RecoveryCallback이 실행되었다고 해서 무조건 Skip되는 것은 아닙니다.

SkipPolicy가 해당 예외를 허용해야 합니다.

또한 Skip Count가 제한값을 초과하지 않아야 합니다.

따라서 Retry와 Skip은 별도의 정책이지만 함께 적용할 수 있습니다.

---

### Chunk 내부에서 Skip이 수행되는 과정

이제 실제 Chunk를 기준으로 살펴보겠습니다.

최초 입력 Chunk는 다음과 같습니다.

```text
[
    0,
    1,
    2,
    3,
    4
]
```

데이터 2가 예외를 발생시킵니다.

Retry를 수행하지만 계속 실패합니다.

이후 Retry를 모두 소진하고 Skip이 허용되었다고 가정하겠습니다.

그러면 데이터 2는 이후의 처리 대상에서 제외됩니다.

```text
[
    0,
    1,
    3,
    4
]
```

이제 데이터 3을 처리합니다.

데이터 3도 예외를 발생시킵니다.

하지만 데이터 3은 데이터 2와 다른 Item입니다.

따라서 데이터 3의 Retry 상태는 별도로 관리됩니다.

데이터 3도 Retry를 모두 소진한 후 Skip됩니다.

```text
[
    0,
    1,
    4
]
```

이제 남은 데이터는 다음과 같습니다.

```text
0
1
4
```

이 데이터들은 정상적으로 처리할 수 있습니다.

따라서 Writer에 전달되는 첫 번째 Chunk의 최종 결과는 다음과 같습니다.

```text
[
    0,
    1,
    4
]
```

다음 Chunk부터는 정상적인 처리가 이어집니다.

```text
[
    5,
    6,
    7,
    8,
    9
]
```

여기서 중요한 사실이 있습니다.

**Skip은 ItemReader의 다음 위치로 단순히 이동하는 기능이 아니라, 실패한 Item을 Chunk 처리 결과에서 제외하는 기능입니다.**

Spring Batch 5.x에서는 트랜잭션 Rollback과 Chunk 재처리 과정이 함께 발생할 수 있습니다.

반면 Spring Batch 6.x에서는 새로운 Chunk 처리 구현에 따라 Processor에서 발생한 Skip 가능한 오류를 해당 Item 단위로 처리할 수 있습니다.

따라서 모든 버전에서 반드시 같은 반복문과 동일한 내부 객체가 사용된다고 이해해서는 안 됩니다.

---

### Retry와 Skip의 실행 순서

지금까지 살펴본 내용을 정리하면 다음과 같습니다.

| 단계 | Item | 동작 | 결과 |
|---:|---:|---|---|
| 1 | 0 | Processor 실행 | 성공 |
| 2 | 1 | Processor 실행 | 성공 |
| 3 | 2 | 첫 번째 실행 | 실패 |
| 4 | 2 | 재시도 | 실패 |
| 5 | 2 | Retry 소진 후 Skip | 제외 |
| 6 | 3 | 첫 번째 실행 | 실패 |
| 7 | 3 | 재시도 | 실패 |
| 8 | 3 | Retry 소진 후 Skip | 제외 |
| 9 | 4 | Processor 실행 | 성공 |
| 10 | 5 이후 | Processor 실행 | 정상 처리 |

이 표는 각 Item에 대한 핵심 처리 결과를 나타냅니다.

실제 Spring Batch 5.x에서는 Chunk Rollback과 재처리 때문에 데이터 0이나 1의 process()가 추가로 호출될 수 있습니다.

따라서 표의 단계가 실제 전체 메서드 호출 순서와 완전히 일치하는 것은 아닙니다.

중요한 것은 다음 두 가지입니다.

첫 번째는 데이터 2와 3이 각각 자신의 Retry Limit을 소진한다는 점입니다.

두 번째는 두 데이터가 Skip된 후 나머지 데이터를 처리할 수 있다는 점입니다.

---

### 예제

이번에는 Spring Batch에서 Retry와 Skip을 함께 사용하는 Job을 구현하겠습니다.

먼저 **Spring Batch 5.2.x의 기존 Stateful Retry**를 기준으로 작성하겠습니다.

이유는 앞에서 살펴본 RetryContextCache, RetryState, Chunk Rollback 및 RecoveryCallback의 동작을 그대로 이해하기에 적합하기 때문입니다.

이후 Spring Batch 6.x의 새로운 API를 별도로 비교하겠습니다.

#### 구현 요구사항

이번 예제는 다음과 같이 구성합니다.

1. ItemReader에서 문자열 0부터 29까지 총 30건을 반환합니다.
2. Chunk Size를 5로 설정합니다.
3. ItemProcessor는 데이터 2와 3에서 항상 예외를 발생시킵니다.
4. RetryableItemException을 Retry 대상으로 등록합니다.
5. 최초 실행을 포함하여 최대 두 번 실행하도록 설정합니다.
6. Retry가 모두 실패하면 해당 Item을 Skip합니다.
7. Skip은 최대 두 건까지 허용합니다.
8. ItemWriter는 정상 처리된 데이터를 로그로 출력합니다.
9. SkipListener를 이용하여 제외된 Item을 확인합니다.
10. 최종적으로 Job이 COMPLETED 상태가 되는지 확인합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader 0~29"] --> B["Chunk Size 5"]

    B --> C["ItemProcessor"]

    C --> D{"item = 2 또는 3?"}

    D -->|"아니요"| E["정상 처리"]

    D -->|"예"| F["RetryableItemException"]

    F --> G["RetryPolicy"]

    G --> H{"Retry 가능?"}

    H -->|"예"| C

    H -->|"아니요"| I["SkipPolicy"]

    I --> J{"Skip 가능?"}

    J -->|"예"| K["해당 Item 제외"]

    J -->|"아니요"| L["Step FAILED"]

    K --> M["다음 Item 처리"]

    E --> N["ItemWriter"]

    M --> N
```

---

#### 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── config
     │       │   └── RetrySkipBatchConfig.java
     │       └── exception
     │           └── RetryableItemException.java
     └── resources
         └── application.yml
```

---

#### Gradle 설정

Spring Boot 3.5.x와 Spring Batch 5.2.x 환경을 기준으로 구성하겠습니다.

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '3.5.0'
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
    implementation 'org.springframework.boot:spring-boot-starter-batch'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
    testImplementation 'org.springframework.batch:spring-batch-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

Spring Batch 5.x는 기존 Spring Retry 기반의 Fault Tolerance 기능을 사용합니다.

따라서 RetryPolicy를 직접 구현할 때는 다음 패키지를 사용합니다.

```java
import org.springframework.retry.RetryPolicy;
import org.springframework.retry.policy.SimpleRetryPolicy;
```

---

#### 1. 사용자 정의 예외 생성

먼저 Retry와 Skip에 사용할 예외 클래스를 생성하겠습니다.

`RetryableItemException.java`

```java
package com.example.batch.exception;

public class RetryableItemException extends RuntimeException {

    public RetryableItemException(String message) {
        super(message);
    }
}
```

이번 예제에서는 데이터 2와 3을 처리할 때 이 예외를 발생시키겠습니다.

---

#### 2. ItemReader 생성

ItemReader는 0부터 29까지의 문자열을 반환합니다.

```java
@Bean
@StepScope
public ItemReader<String> itemReader() {

    List<String> items = IntStream.range(0, 30)
            .mapToObj(String::valueOf)
            .toList();

    return new ListItemReader<>(items);
}
```

생성되는 데이터는 다음과 같습니다.

```text
0
1
2
3
4
...
28
29
```

총 30건입니다.

이번 예제에서는 Reader의 재시작 기능보다 Retry와 Skip의 내부 동작을 확인하는 데 집중하겠습니다.

따라서 단순한 ListItemReader를 사용합니다.

다만 ListItemReader는 ExecutionContext를 이용해 읽기 위치를 저장하는 구현체가 아니므로 운영 배치의 정확한 재시작 처리가 필요하다면 다른 Reader를 검토해야 합니다.

---

#### 3. ItemProcessor 생성

ItemProcessor에서는 데이터 2와 3을 처리할 때 예외를 발생시키겠습니다.

```java
@Bean
public ItemProcessor<String, String> itemProcessor() {

    return item -> {

        System.out.println(
                "Processor 실행: " + item
        );

        if ("2".equals(item) || "3".equals(item)) {

            throw new RetryableItemException(
                    "Processor 처리 실패: " + item
            );
        }

        return item;
    };
}
```

데이터 2와 3에서는 항상 예외가 발생합니다.

따라서 Retry를 수행해도 성공하지 않습니다.

이러한 상황을 통해 Retry를 모두 소진한 후 Skip으로 처리하는 과정을 확인하겠습니다.

---

#### 4. ItemWriter 생성

ItemWriter에서는 정상적으로 처리된 데이터를 출력하겠습니다.

```java
@Bean
public ItemWriter<String> itemWriter() {

    return chunk -> {

        System.out.println(
                "Writer Chunk Size: " + chunk.size()
        );

        for (String item : chunk) {

            System.out.println(
                    "Writer 처리 결과: " + item
            );
        }
    };
}
```

첫 번째 Chunk는 원래 다음 다섯 건으로 구성됩니다.

```text
0
1
2
3
4
```

하지만 2와 3이 Skip됩니다.

따라서 최종적으로 Writer에 전달되는 데이터는 다음과 같습니다.

```text
0
1
4
```

이후 Chunk는 정상적으로 처리됩니다.

---

#### 5. SkipListener 생성

이번에는 실제로 어떤 데이터가 Skip되었는지 확인하겠습니다.

```java
@Bean
public SkipListener<String, String> skipListener() {

    return new SkipListener<>() {

        @Override
        public void onSkipInProcess(
                String item,
                Throwable throwable
        ) {

            System.out.println(
                    "[PROCESS SKIP] item=" + item
                            + ", error=" + throwable.getMessage()
            );
        }
    };
}
```

이 Listener는 ItemProcessor에서 Skip된 데이터가 존재할 때 호출됩니다.

이번 예제에서는 다음 두 건이 대상입니다.

```text
2

3
```

따라서 최종적으로 다음과 같은 로그를 확인할 수 있습니다.

```text
[PROCESS SKIP] item=2, error=Processor 처리 실패: 2

[PROCESS SKIP] item=3, error=Processor 처리 실패: 3
```

다만 SkipListener의 호출 시점은 예외가 실제로 발생한 순간과 다를 수 있습니다.

Spring Batch 5.x에서는 Chunk 트랜잭션과 Skip 확정 시점을 고려하여 Listener를 호출하기 때문입니다.

---

#### 6. Job과 Step 전체 구성

이제 모든 구성 요소를 연결하겠습니다.

`RetrySkipBatchConfig.java`

```java
package com.example.batch.config;

import java.util.List;
import java.util.stream.IntStream;

import com.example.batch.exception.RetryableItemException;

import org.springframework.batch.core.Job;
import org.springframework.batch.core.Step;
import org.springframework.batch.core.SkipListener;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.item.ItemProcessor;
import org.springframework.batch.item.ItemReader;
import org.springframework.batch.item.ItemWriter;

import org.springframework.batch.item.support.ListItemReader;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class RetrySkipBatchConfig {

    @Bean
    public Job retrySkipJob(
            JobRepository jobRepository,
            Step retrySkipStep
    ) {

        return new JobBuilder(
                "retrySkipJob",
                jobRepository
        )
                .start(retrySkipStep)
                .build();
    }

    @Bean
    public Step retrySkipStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> itemReader,
            ItemProcessor<String, String> itemProcessor,
            ItemWriter<String> itemWriter,
            SkipListener<String, String> skipListener
    ) {

        return new StepBuilder(
                "retrySkipStep",
                jobRepository
        )
                .<String, String>chunk(
                        5,
                        transactionManager
                )
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .faultTolerant()
                .retry(RetryableItemException.class)
                .retryLimit(2)
                .skip(RetryableItemException.class)
                .skipLimit(2)
                .listener(skipListener)
                .build();
    }

    @Bean
    @StepScope
    public ItemReader<String> itemReader() {

        List<String> items = IntStream.range(0, 30)
                .mapToObj(String::valueOf)
                .toList();

        return new ListItemReader<>(items);
    }

    @Bean
    public ItemProcessor<String, String> itemProcessor() {

        return item -> {

            System.out.println(
                    "Processor 실행: " + item
            );

            if ("2".equals(item) || "3".equals(item)) {

                throw new RetryableItemException(
                        "Processor 처리 실패: " + item
                );
            }

            return item;
        };
    }

    @Bean
    public ItemWriter<String> itemWriter() {

        return chunk -> {

            System.out.println(
                    "Writer Chunk Size: " + chunk.size()
            );

            for (String item : chunk) {

                System.out.println(
                        "Writer 처리 결과: " + item
                );
            }
        };
    }

    @Bean
    public SkipListener<String, String> skipListener() {

        return new SkipListener<>() {

            @Override
            public void onSkipInProcess(
                    String item,
                    Throwable throwable
            ) {

                System.out.println(
                        "[PROCESS SKIP] item=" + item
                                + ", error=" + throwable.getMessage()
                );
            }
        };
    }
}
```

여기서 핵심은 다음 설정입니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
.skip(RetryableItemException.class)
.skipLimit(2)
```

각 설정의 의미를 정리하면 다음과 같습니다.

| API | 역할 |
|---|---|
| faultTolerant() | 내결함성 처리 활성화 |
| retry() | 재시도할 예외 등록 |
| retryLimit(2) | 최초 실행을 포함하여 최대 두 번 실행 |
| skip() | 건너뛸 예외 등록 |
| skipLimit(2) | 최대 두 건의 Item을 Skip |

중요한 점은 Retry Limit과 Skip Limit의 계산 단위가 다르다는 사실입니다.

Retry Limit은 실패한 작업의 재시도 횟수를 제어합니다.

Skip Limit은 Step 전체에서 허용할 데이터 제외 건수를 제한합니다.

---

#### 7. Spring Boot 설정

`application.yml`

```yaml
spring:
  application:
    name: spring-batch-retry-skip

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
```

H2는 JobRepository의 실행 메타데이터를 저장하는 용도로 사용합니다.

---

#### 8. Spring Boot 실행 클래스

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

애플리케이션을 실행하겠습니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

등록된 Spring Batch Job이 시작되면 Reader가 데이터를 읽고 Processor에서 Retry 및 Skip이 수행됩니다.

---

### 실행 결과

이번 예제에서는 총 30건의 데이터를 처리합니다.

정상적으로 설정된 경우 첫 번째 Chunk에서 2와 3이 Skip됩니다.

따라서 Writer에는 다음 데이터가 전달됩니다.

```text
Writer Chunk Size: 3

Writer 처리 결과: 0
Writer 처리 결과: 1
Writer 처리 결과: 4
```

그리고 다음과 같은 Skip 로그를 확인할 수 있습니다.

```text
[PROCESS SKIP] item=2, error=Processor 처리 실패: 2

[PROCESS SKIP] item=3, error=Processor 처리 실패: 3
```

이후 데이터는 정상적으로 처리됩니다.

```text
Writer 처리 결과: 5
Writer 처리 결과: 6
Writer 처리 결과: 7
Writer 처리 결과: 8
Writer 처리 결과: 9
...
Writer 처리 결과: 29
```

최종적으로 Writer에 전달되는 데이터는 다음과 같습니다.

```text
0
1
4
5
6
7
8
9
10
11
12
13
14
15
16
17
18
19
20
21
22
23
24
25
26
27
28
29
```

총 28건입니다.

처리 결과를 정리하면 다음과 같습니다.

| 항목 | 결과 |
|---|---:|
| 전체 입력 데이터 | 30건 |
| Read Count | 30 |
| Process Skip Count | 2 |
| Write Skip Count | 0 |
| 최종 Write Count | 28 |
| Step Status | COMPLETED |

여기서 한 가지 주의해야 할 점이 있습니다.

**최종 Write Count는 28건이지만 ItemProcessor.process()의 전체 호출 횟수는 반드시 30회가 아닙니다.**

Spring Batch 5.x의 Stateful Retry는 Rollback과 Chunk 재처리 과정에서 일부 ItemProcessor를 다시 실행할 수 있습니다.

따라서 실제 process() 호출 횟수는 최초 입력 데이터 수보다 많을 수 있습니다.

---

### Retry만 설정했을 때와 비교

이번에는 Skip 설정을 제거해 보겠습니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
```

이 경우 데이터 2에서 예외가 발생합니다.

Retry를 수행하더라도 데이터 2는 계속 예외를 발생시킵니다.

따라서 Retry를 모두 소진하면 Step이 실패합니다.

```text
item 0 → 성공

item 1 → 성공

item 2 → 실패

item 2 → Retry 실패

Step FAILED
```

반면 Skip을 추가하면 다음과 같이 처리됩니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
.skip(RetryableItemException.class)
.skipLimit(2)
```

```text
item 0 → 성공

item 1 → 성공

item 2 → Retry 실패 → Skip

item 3 → Retry 실패 → Skip

item 4 → 성공

...

item 29 → 성공

Step COMPLETED
```

이 두 결과의 차이를 이해하는 것이 중요합니다.

---

### RetryPolicy를 직접 설정하는 방법

지금까지는 다음과 같이 API를 사용하여 Retry를 구성했습니다.

```java
.retry(RetryableItemException.class)
.retryLimit(2)
```

하지만 Spring Batch는 RetryPolicy를 직접 생성하여 전달하는 방법도 제공합니다.

기존 Spring Batch 5.x에서는 Spring Retry의 `SimpleRetryPolicy`를 사용할 수 있습니다.

#### SimpleRetryPolicy 생성

```java
@Bean
public RetryPolicy retryPolicy() {

    Map<Class<? extends Throwable>, Boolean> retryableExceptions =
            new HashMap<>();

    retryableExceptions.put(
            RetryableItemException.class,
            true
    );

    return new SimpleRetryPolicy(
            2,
            retryableExceptions
    );
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.Map;
import java.util.HashMap;

import org.springframework.retry.RetryPolicy;
import org.springframework.retry.policy.SimpleRetryPolicy;
```

이 코드에서는 두 가지 정보를 설정합니다.

첫 번째는 예외 유형입니다.

```java
retryableExceptions.put(
        RetryableItemException.class,
        true
);
```

RetryableItemException이 발생하면 재시도하도록 지정합니다.

두 번째는 최대 실행 횟수입니다.

```java
new SimpleRetryPolicy(
        2,
        retryableExceptions
);
```

최초 실행을 포함하여 최대 두 번 실행하도록 지정합니다.

따라서 다음과 같은 설정과 동일한 목적을 가집니다.

```java
.retry(RetryableItemException.class)
.retryLimit(2)
```

---

### RetryPolicy를 Step에 적용하기

직접 생성한 RetryPolicy는 다음과 같이 Step에 등록할 수 있습니다.

```java
@Bean
public Step retrySkipStep(
        JobRepository jobRepository,
        PlatformTransactionManager transactionManager,
        ItemReader<String> itemReader,
        ItemProcessor<String, String> itemProcessor,
        ItemWriter<String> itemWriter,
        RetryPolicy retryPolicy
) {

    return new StepBuilder(
            "retrySkipStep",
            jobRepository
    )
            .<String, String>chunk(
                    5,
                    transactionManager
            )
            .reader(itemReader)
            .processor(itemProcessor)
            .writer(itemWriter)
            .faultTolerant()
            .retryPolicy(retryPolicy)
            .skip(RetryableItemException.class)
            .skipLimit(2)
            .build();
}
```

여기서 중요한 부분은 다음과 같습니다.

```java
.retryPolicy(retryPolicy)
```

직접 생성한 RetryPolicy를 사용합니다.

따라서 기존의 다음 설정은 제거할 수 있습니다.

```java
.retry(RetryableItemException.class)
.retryLimit(2)
```

**Spring Batch 5.x에서 명시적인 retryPolicy()를 설정하면 기존 retry() 및 retryLimit()으로 구성하는 기본 정책 대신 해당 RetryPolicy가 사용됩니다.**

따라서 RetryPolicy를 직접 구성할 때는 예외 대상과 최대 실행 횟수를 정책 내부에 모두 포함하는 것이 좋습니다.

Skip은 별도의 정책입니다.

따라서 다음 설정은 유지해야 합니다.

```java
.skip(RetryableItemException.class)
.skipLimit(2)
```

이렇게 하면 직접 생성한 RetryPolicy를 사용하면서 기존과 동일한 Retry 및 Skip 동작을 구성할 수 있습니다.

---

### SimpleRetryPolicy의 내부 동작

SimpleRetryPolicy는 크게 두 가지 조건을 확인합니다.

첫 번째는 현재 예외가 재시도 대상인지 여부입니다.

두 번째는 최대 실행 횟수를 초과하지 않았는지 여부입니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
new SimpleRetryPolicy(
        2,
        Map.of(
                RetryableItemException.class,
                true
        )
);
```

이제 RetryableItemException이 발생했습니다.

첫 번째 실패 이후 RetryContext의 상태는 개념적으로 다음과 같습니다.

```text
retryCount = 1

maxAttempts = 2

lastException = RetryableItemException
```

재시도 여부를 판단합니다.

```text
retryableException = true

retryCount < maxAttempts

1 < 2
```

두 조건을 만족하므로 재시도할 수 있습니다.

두 번째 실행에서도 예외가 발생했습니다.

RetryContext는 다음과 같이 갱신됩니다.

```text
retryCount = 2

maxAttempts = 2
```

이제 다시 확인합니다.

```text
2 < 2
```

결과는 false입니다.

따라서 추가 Retry를 수행하지 않습니다.

이후 해당 예외가 Skip 대상인지 확인할 수 있습니다.

```mermaid
flowchart TD
    A["예외 발생"] --> B["SimpleRetryPolicy"]

    B --> C["예외 타입 확인"]

    C --> D{"Retry 대상?"}

    D -->|"아니요"| E["Retry 종료"]

    D -->|"예"| F["Retry Count 확인"]

    F --> G{"Count < MaxAttempts?"}

    G -->|"예"| H["Retry 실행"]

    H --> A

    G -->|"아니요"| I["Retry 소진"]

    I --> J["SkipPolicy 확인"]

    J --> K{"Skip 가능?"}

    K -->|"예"| L["Item 제외"]

    K -->|"아니요"| M["Step 실패"]
```

이 구조를 이해하면 RetryPolicy와 SkipPolicy가 어떤 관계로 동작하는지 파악할 수 있습니다.

---

### RetryPolicy와 SkipPolicy를 직접 구현하는 경우

RetryPolicy와 SkipPolicy는 모두 정책을 추상화한 인터페이스입니다.

하지만 역할과 제공하는 메서드는 다릅니다.

| 구분 | RetryPolicy | SkipPolicy |
|---|---|---|
| 목적 | 재시도 가능 여부 판단 | Skip 가능 여부 판단 |
| 핵심 메서드 | canRetry() | shouldSkip() |
| 상태 관리 | RetryContext | Skip Count |
| 대표 구현체 | SimpleRetryPolicy | LimitCheckingItemSkipPolicy |
| 사용자 정의 구현 | 가능 | 가능 |

기존 Spring Retry의 RetryPolicy는 다음 메서드를 제공합니다.

```java
boolean canRetry(RetryContext context);
```

현재 RetryContext를 확인하여 재시도 가능 여부를 판단합니다.

반면 Spring Batch 5.x의 SkipPolicy는 다음 메서드를 제공합니다.

```java
boolean shouldSkip(
        Throwable throwable,
        int skipCount
);
```

발생한 예외와 현재 Skip Count를 확인하여 해당 Item을 Skip할지 결정합니다.

RetryPolicy는 재시도 실행 자체를 제어합니다.

SkipPolicy는 최종적으로 데이터 처리를 제외할지 결정합니다.

두 정책은 서로 다른 책임을 가지므로 함께 사용할 수 있습니다.

---

### Spring Batch 6.x에서의 Retry와 Skip

지금까지는 Spring Batch 5.x의 기존 Stateful Retry를 기준으로 살펴봤습니다.

하지만 Spring Batch 6.x에서는 새로운 Chunk 처리 구현체를 제공합니다.

대표적으로 `ChunkOrientedStep`과 `ChunkOrientedStepBuilder`가 있습니다.

이 구현에서는 Spring Framework Retry를 사용합니다.

따라서 기존 Spring Retry의 Stateful Retry와 내부 동작이 다릅니다.

#### Spring Batch 5.x

```java
return new StepBuilder(
        "retrySkipStep",
        jobRepository
)
        .<String, String>chunk(
                5,
                transactionManager
        )
        .reader(reader)
        .processor(processor)
        .writer(writer)
        .faultTolerant()
        .retry(RetryableItemException.class)
        .retryLimit(2)
        .skip(RetryableItemException.class)
        .skipLimit(2)
        .build();
```

이 코드에서는 기존 Stateful Retry가 사용됩니다.

`retryLimit(2)`는 최초 실행을 포함하여 최대 두 번 실행한다는 의미입니다.

#### Spring Batch 6.x의 새로운 Chunk 구현

```java
return new StepBuilder(
        "retrySkipStep",
        jobRepository
)
        .<String, String>chunk(5)
        .transactionManager(transactionManager)
        .reader(reader)
        .processor(processor)
        .writer(writer)
        .faultTolerant()
        .retry(RetryableItemException.class)
        .retryLimit(1)
        .skip(RetryableItemException.class)
        .skipLimit(2)
        .build();
```

이 코드는 Spring Batch 6.x의 새로운 Chunk 처리 모델입니다.

여기서는 `retryLimit(1)`이 최초 실행 이후 추가 재시도 1회를 의미합니다.

따라서 최대 전체 실행 횟수는 두 번입니다.

즉, Spring Batch 5.x의 `retryLimit(2)`와 동일한 최대 실행 횟수를 의도한다면 Spring Batch 6.x의 새로운 Chunk 모델에서는 `retryLimit(1)`을 사용할 수 있습니다.

두 방식의 차이를 정리하면 다음과 같습니다.

| 구분 | Spring Batch 5.x 기존 구현 | Spring Batch 6.x 새로운 구현 |
|---|---|---|
| 주요 Step 구조 | TaskletStep 기반 Chunk 처리 | ChunkOrientedStep |
| Retry 구현 | Spring Retry | Spring Framework Retry |
| Retry 방식 | Stateful Retry | Stateless Retry |
| 재시도 시점 | 트랜잭션 롤백 이후 재처리 가능 | 실패한 호출 위치에서 재시도 가능 |
| Retry 상태 | RetryContextCache 사용 가능 | 기존 Stateful Retry 구조 사용하지 않음 |
| retryLimit(2) | 전체 최대 2회 | 전체 최대 3회 |
| Retry 소진 후 Skip | 지원 | 지원 |
| Skip Count | Step 전체 누적 | Step 전체 누적 |

따라서 두 버전에서 Retry와 Skip을 함께 사용할 수 있다는 점은 동일하지만, 내부 실행 방식은 다릅니다.

---

### Spring Batch 6.x의 RetryPolicy 설정

Spring Batch 6.x의 새로운 Chunk 모델에서는 Spring Framework의 RetryPolicy를 사용할 수 있습니다.

다음과 같이 구성할 수 있습니다.

```java
import java.time.Duration;
import java.util.Set;

import org.springframework.core.retry.RetryPolicy;
```

```java
@Bean
public RetryPolicy retryPolicy() {

    return RetryPolicy.builder()
            .includes(
                    Set.of(RetryableItemException.class)
            )
            .maxRetries(1)
            .delay(Duration.ofMillis(100))
            .build();
}
```

이 정책은 다음과 같이 동작합니다.

```text
최초 실행 = 1회

추가 재시도 = 1회

총 실행 = 최대 2회
```

또한 재시도 사이에 100ms의 대기 시간을 적용합니다.

Step에는 다음과 같이 연결할 수 있습니다.

```java
.faultTolerant()
.retryPolicy(retryPolicy)
.skip(RetryableItemException.class)
.skipLimit(2)
```

여기서 중요한 점은 Spring Batch 5.x의 RetryPolicy와 패키지가 다르다는 사실입니다.

```text
Spring Batch 5.x

org.springframework.retry.RetryPolicy
```

```text
Spring Batch 6.x 새로운 Chunk 구현

org.springframework.core.retry.RetryPolicy
```

따라서 버전을 변경할 때는 import뿐 아니라 Retry Limit의 의미와 내부 동작까지 확인해야 합니다.

---

### Retry와 Skip의 조합을 검증하는 테스트

이번에는 Retry와 Skip을 함께 사용했을 때 실제로 두 건의 데이터가 제외되는지 확인하겠습니다.

Spring Batch 5.2.x 기반으로 작성한 Job을 대상으로 테스트합니다.

#### 검증할 내용

다음 항목을 검증하겠습니다.

| 검증 항목 | 예상 결과 |
|---|---|
| Job Status | COMPLETED |
| Read Count | 30 |
| Write Count | 28 |
| Process Skip Count | 2 |
| 전체 Skip Count | 2 |

테스트 코드는 다음과 같습니다.

```java
package com.example.batch;

import com.example.batch.config.RetrySkipBatchConfig;

import org.junit.jupiter.api.Test;

import org.springframework.batch.core.BatchStatus;
import org.springframework.batch.core.Job;
import org.springframework.batch.core.JobExecution;
import org.springframework.batch.core.JobParametersBuilder;
import org.springframework.batch.core.StepExecution;

import org.springframework.batch.core.launch.JobLauncher;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;

import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest(
        properties = {
                "spring.batch.job.enabled=false"
        }
)
class RetrySkipBatchTest {

    @Autowired
    private JobLauncher jobLauncher;

    @Autowired
    @Qualifier("retrySkipJob")
    private Job retrySkipJob;

    @Test
    void Retry를_소진한_두_건의_Item을_Skip한다()
            throws Exception {

        JobExecution execution = jobLauncher.run(
                retrySkipJob,
                new JobParametersBuilder()
                        .addLong(
                                "run.id",
                                System.nanoTime()
                        )
                        .toJobParameters()
        );

        assertEquals(
                BatchStatus.COMPLETED,
                execution.getStatus()
        );

        StepExecution stepExecution =
                execution.getStepExecutions()
                        .iterator()
                        .next();

        assertEquals(
                30,
                stepExecution.getReadCount()
        );

        assertEquals(
                28,
                stepExecution.getWriteCount()
        );

        assertEquals(
                2,
                stepExecution.getProcessSkipCount()
        );

        assertEquals(
                2,
                stepExecution.getSkipCount()
        );
    }
}
```

이 테스트에서는 Job이 정상 완료되었는지 확인합니다.

또한 30건을 읽었지만 28건만 Writer에 전달되었는지 검증합니다.

그리고 Process Skip Count가 정확히 2인지 확인합니다.

이러한 테스트는 단순히 Job이 성공했는지만 확인하는 것보다 더 정확하게 Retry와 Skip의 동작을 검증할 수 있습니다.

---

### Retry 후 성공하는 경우와 Skip되는 경우의 차이

이번에는 다음 두 상황을 비교하겠습니다.

**첫 번째는 Retry 후 성공하는 경우입니다.**

```text
item 2

1차 실행 → 실패

2차 실행 → 성공
```

이 경우 item 2는 정상적으로 처리됩니다.

따라서 Skip Count가 증가하지 않습니다.

**두 번째는 모든 Retry가 실패하는 경우입니다.**

```text
item 2

1차 실행 → 실패

2차 실행 → 실패

Retry 횟수 소진

Skip
```

이 경우 item 2는 최종 처리 결과에서 제외됩니다.

따라서 Process Skip Count가 증가합니다.

이를 비교하면 다음과 같습니다.

| 구분 | Retry 후 성공 | Retry 소진 후 Skip |
|---|---|---|
| 초기 처리 | 실패 | 실패 |
| 재시도 | 수행 | 수행 |
| 최종 Retry 결과 | 성공 | 실패 |
| SkipPolicy 확인 | 불필요 | 필요 |
| Writer 전달 | 포함 | 제외 |
| Skip Count 증가 | 없음 | 있음 |
| Step 결과 | 정상 완료 가능 | Skip Limit 이내라면 정상 완료 가능 |

이 차이는 운영 모니터링에서 중요합니다.

Retry가 발생했다고 해서 반드시 데이터가 누락된 것은 아닙니다.

반대로 Retry가 모두 실패한 후 Skip되었다면 해당 데이터는 최종 처리 결과에서 제외됩니다.

따라서 Retry 횟수와 Skip Count를 구분해서 관리해야 합니다.

---

### 구조

#### Retry와 Skip이 함께 동작하는 전체 흐름

지금까지 살펴본 내용을 하나의 구조로 정리하겠습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Chunk as Chunk Processing
    participant Retry as RetryPolicy
    participant Processor as ItemProcessor
    participant Skip as SkipPolicy
    participant Writer as ItemWriter

    Step->>Chunk: Chunk 실행

    Chunk->>Processor: process(item2)

    Processor-->>Chunk: RetryableItemException

    Chunk->>Retry: 재시도 가능 여부 확인

    Retry-->>Chunk: Retry 허용

    Chunk->>Processor: process(item2) 재실행

    Processor-->>Chunk: RetryableItemException

    Chunk->>Retry: 재시도 가능 여부 확인

    Retry-->>Chunk: Retry 소진

    Chunk->>Skip: shouldSkip(exception)

    Skip-->>Chunk: true

    Chunk->>Chunk: item2 제외

    Chunk->>Processor: process(item3)

    Processor-->>Chunk: RetryableItemException

    Chunk->>Retry: Retry 판단

    Retry-->>Chunk: 재시도 후 소진

    Chunk->>Skip: shouldSkip(exception)

    Skip-->>Chunk: true

    Chunk->>Chunk: item3 제외

    Chunk->>Processor: process(item4)

    Processor-->>Chunk: 정상 결과

    Chunk->>Writer: 정상 Item 전달
```

이 그림은 Retry와 Skip을 조합했을 때의 정책적 흐름을 보여줍니다.

Spring Batch 5.x에서는 이 과정에서 Chunk Rollback과 Stateful Retry가 개입할 수 있습니다.

Spring Batch 6.x의 새로운 Chunk 처리 방식에서는 실패한 Processor 호출을 해당 위치에서 재시도할 수 있습니다.

따라서 실제 메서드 호출 순서와 트랜잭션 경계는 버전에 따라 달라집니다.

---

### 실무에서의 활용

#### 1. 재시도 가능한 예외와 Skip 가능한 예외를 구분하자

이번 예제에서는 동일한 예외를 Retry와 Skip에 모두 등록했습니다.

하지만 실제 운영 환경에서는 모든 예외에 두 정책을 함께 적용할 필요가 없습니다.

예를 들어 다음과 같은 정책을 구성할 수 있습니다.

| 예외 | Retry | Skip |
|---|---|---|
| 일시적인 API Timeout | 허용 | 비즈니스 정책에 따라 결정 |
| 잘못된 데이터 형식 | 불필요 | 허용 가능 |
| 필수값 누락 | 불필요 | 허용 여부 검토 |
| DB 연결 장애 | 허용 여부 검토 | 일반적으로 불허 |
| 결제 정합성 오류 | 일반적으로 불필요 | 일반적으로 불허 |

Retry는 다시 실행했을 때 성공할 가능성이 있는 오류에 적용하는 것이 좋습니다.

Skip은 해당 데이터를 처리하지 않아도 전체 비즈니스 결과가 허용 가능한 경우에만 적용해야 합니다.

#### 2. 결정적인 오류에는 Retry를 남용하지 말자

다음 코드를 다시 살펴보겠습니다.

```java
if ("2".equals(item) || "3".equals(item)) {

    throw new RetryableItemException();
}
```

이 코드는 입력 데이터에 따라 항상 같은 오류를 발생시킵니다.

따라서 Retry를 여러 번 수행해도 성공할 가능성이 없습니다.

이런 경우 실제 운영에서는 처음부터 Skip하거나 Step을 실패시키는 정책이 더 효율적일 수 있습니다.

이번 예제는 Retry와 Skip의 조합을 이해하기 위해 두 기능을 함께 사용한 것입니다.

#### 3. Retry 횟수와 Skip Limit을 별도로 관리하자

Retry Limit과 Skip Limit은 서로 다른 정책입니다.

예를 들어 다음과 같습니다.

```java
.retryLimit(3)
.skipLimit(10)
```

이 설정은 각 Item의 재시도 횟수와 Step 전체에서 제외할 수 있는 Item 수를 각각 제한합니다.

따라서 재시도 횟수가 많다고 Skip Limit이 증가하지 않습니다.

반대로 Skip Limit이 크다고 재시도 횟수가 늘어나지도 않습니다.

#### 4. RetryContext의 Key를 안정적으로 설계하자

Stateful Retry에서 Item을 식별하는 Key가 불안정하면 이전 RetryContext를 정상적으로 찾지 못할 수 있습니다.

예를 들어 동일한 주문을 다시 처리하는데 매번 새로운 UUID를 Key로 사용한다면 이전 재시도 상태와 연결되지 않을 수 있습니다.

따라서 주문 ID나 결제 ID처럼 안정적인 식별자를 사용하는 것이 적절합니다.

#### 5. 재처리 시 Processor의 중복 실행을 고려하자

Spring Batch 5.x에서는 트랜잭션 Rollback과 Chunk 재처리 과정에서 이전에 정상 처리한 ItemProcessor가 다시 실행될 수 있습니다.

따라서 Processor 내부에서 외부 API 호출이나 데이터베이스 변경을 수행한다면 중복 실행 문제가 발생할 수 있습니다.

가능하면 Processor는 데이터 변환과 검증에 집중하도록 설계하는 것이 좋습니다.

#### 6. Skip된 데이터는 반드시 기록하자

Skip된 Item은 최종 Writer에 전달되지 않습니다.

따라서 운영 환경에서는 어떤 데이터가 제외되었는지 확인할 수 있어야 합니다.

다음과 같은 정보를 기록하는 것이 좋습니다.

```text
JobExecutionId

StepExecutionId

원본 데이터 ID

예외 유형

Retry 소진 여부

Skip 발생 여부

오류 메시지

처리 시각
```

이러한 정보는 이후 데이터 수정과 재처리에 활용할 수 있습니다.

#### 7. Retry가 성공한 Item과 Skip된 Item을 구분하여 모니터링하자

Retry는 최종적으로 성공할 수 있습니다.

반면 Skip은 데이터를 제외합니다.

따라서 두 결과를 동일한 오류 건수로만 관리하면 실제 배치의 처리 상태를 파악하기 어렵습니다.

운영 환경에서는 Retry 발생 횟수와 최종 Skip Count를 구분해서 관찰하는 것이 좋습니다.

#### 8. Retry와 Rollback의 관계를 확인하자

Spring Batch 5.x의 기존 Stateful Retry는 트랜잭션 롤백 이후 재처리하는 구조를 활용합니다.

반면 Spring Batch 6.x의 새로운 Chunk 구현에서는 동일한 트랜잭션 안에서 실패한 Processor나 Writer 호출을 다시 실행할 수 있습니다.

따라서 DB 트랜잭션이 이미 실패 상태라면 동일 트랜잭션 안에서 Retry를 수행해도 성공하지 못할 수 있습니다.

특히 JPA flush 실패나 일부 PostgreSQL 오류에서는 새로운 트랜잭션이 필요할 수 있습니다.

#### 9. Writer의 외부 부작용을 고려하자

Writer가 외부 API를 호출하거나 메시지를 발행한다면 Retry에 의해 같은 작업이 여러 번 실행될 수 있습니다.

데이터베이스 트랜잭션을 롤백하더라도 이미 전송한 외부 요청은 취소되지 않을 수 있습니다.

따라서 멱등성 키나 Outbox 패턴 등을 고려해야 합니다.

#### 10. Skip Limit을 초과하면 Step이 실패해야 한다

Skip을 설정했다고 해서 무조건 Job이 성공하는 것은 아닙니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
.skipLimit(2)
```

이미 두 건을 Skip한 상황에서 세 번째 Item도 Skip해야 한다면 제한을 초과합니다.

따라서 Step이 실패합니다.

이러한 제한은 허용할 수 있는 데이터 누락 범위를 제어하는 중요한 안전장치입니다.

#### 11. 배치 재시작과 Retry를 구분하자

Retry는 현재 실행 중인 작업을 다시 시도하는 기능입니다.

반면 Job 재시작은 실패한 JobExecution 이후 새로운 실행을 시작하는 기능입니다.

따라서 RetryContext와 ExecutionContext는 서로 다른 역할을 가집니다.

RetryContext는 재시도 상태를 관리합니다.

ExecutionContext는 Job 또는 Step의 재시작에 필요한 상태를 관리합니다.

두 기능을 혼동하지 않아야 합니다.

#### 12. 실제 데이터 저장 결과까지 검증하자

로그에 정상 처리 결과가 출력되었다고 해서 모든 데이터가 성공적으로 저장되었다는 의미는 아닙니다.

특히 Writer에서 데이터베이스 저장이나 외부 API 호출을 수행한다면 실제 저장 결과를 확인해야 합니다.

따라서 통합 테스트에서는 다음 사항을 함께 검증하는 것이 좋습니다.

- Step의 최종 상태
- Read Count
- Write Count
- Process Skip Count
- 실제 데이터베이스 저장 건수
- 중복 데이터 발생 여부

이러한 검증을 통해 Retry와 Skip이 의도한 대로 동작하는지 확인할 수 있습니다.

---

### 정리

Spring Batch의 Retry와 Skip은 서로 다른 목적을 가진 내결함성 기능입니다.

Retry는 예외가 발생한 작업을 다시 실행하는 기능입니다.

Skip은 처리할 수 없는 Item을 건너뛰고 다음 Item으로 진행하는 기능입니다.

이번 예제에서는 데이터 2와 3을 처리할 때 항상 예외가 발생하도록 구현했습니다.

처음에는 Retry만 설정했습니다.

하지만 데이터 2에서 예외가 발생한 후 Retry를 수행하더라도 동일한 데이터 2가 다시 처리되었습니다.

따라서 예외가 계속 발생하고 Retry Limit을 소진하여 Step이 실패했습니다.

이 문제를 해결하기 위해 Skip을 함께 설정했습니다.

Retry가 모두 실패한 후 SkipPolicy가 해당 예외를 허용하면 실패한 Item을 처리 대상에서 제외할 수 있습니다.

이후 다음 Item으로 이동하여 작업을 이어갈 수 있습니다.

따라서 데이터 2와 3이 Skip되고 나머지 데이터가 정상적으로 처리되었습니다.

총 30건의 데이터 중 2건이 Skip되었으므로 최종적으로 28건이 Writer에 전달됩니다.

또한 Spring Batch 5.x의 Stateful Retry에서는 RetryContext, RetryState, RetryContextCache가 중요한 역할을 합니다.

RetryContext는 재시도 횟수와 마지막 예외 등의 상태를 관리합니다.

RetryState는 동일한 작업을 식별하기 위한 Key를 제공합니다.

RetryContextCache는 해당 Key에 대한 RetryContext를 저장하고 조회합니다.

이러한 구조를 통해 트랜잭션이 롤백된 후에도 동일한 Item의 재시도 상태를 이어서 관리할 수 있습니다.

반면 Spring Batch 6.x의 새로운 Chunk 처리 모델에서는 Spring Framework Retry 기반의 Stateless Retry를 사용합니다.

따라서 Retry 실행 위치와 트랜잭션 처리 방식이 기존 구조와 다릅니다.

또한 Retry Limit의 의미도 다릅니다.

Spring Batch 5.x의 기존 구현에서는 최초 실행을 포함한 최대 실행 횟수를 의미합니다.

Spring Batch 6.x의 새로운 Chunk 구현에서는 최초 실행 이후의 추가 재시도 횟수를 의미합니다.

따라서 버전을 변경할 때는 관련 API와 최대 실행 횟수를 함께 검토해야 합니다.

실무에서는 Retry와 Skip을 무조건 함께 사용하는 것보다 오류의 성격에 따라 정책을 결정하는 것이 중요합니다.

일시적인 오류라면 Retry가 적합할 수 있습니다.

재시도해도 해결되지 않는 데이터 오류라면 Skip 또는 명시적인 실패 처리가 적합할 수 있습니다.

특히 결제나 정산과 같이 데이터 누락이 허용되지 않는 작업에서는 Retry 실패 이후 자동으로 Skip하는 것이 위험할 수 있습니다.

결국 안정적인 배치를 구현하기 위해서는 **재시도 가능한 오류와 제외 가능한 오류를 명확히 구분하고, RetryPolicy와 SkipPolicy를 함께 설계하는 것**이 중요합니다.

#### 한 줄 요약

**Spring Batch의 Retry와 Skip은 각각 실패한 작업의 재실행과 오류 데이터의 제외를 담당하는 내결함성 기능으로, Retry를 모두 소진한 후 SkipPolicy가 허용하는 Item을 제외하여 작업을 계속할 수 있으며 Spring Batch 5.x의 Stateful Retry에서는 RetryContext·RetryState·RetryContextCache를 통한 재시도 상태 관리가 핵심입니다.**

## Retry (3)


### Spring Batch RetryTemplate을 직접 활용한 재시도와 RecoveryCallback 및 Stateful Retry 구현

Spring Batch는 데이터 처리 중 발생하는 일시적인 오류를 복구하기 위해 Retry 기능을 제공합니다.

일반적으로 Chunk 기반 Step에서는 다음과 같이 Retry를 설정합니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
```

이 설정은 특정 예외가 발생했을 때 정해진 횟수만큼 재시도하도록 구성합니다.

하지만 재시도가 모두 실패하면 어떻게 될까요?

Spring Batch는 설정된 SkipPolicy 등에 따라 후속 처리를 진행하거나, 예외를 전파하여 Step을 실패시킵니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
item0
item1
item2
item3
item4
```

이 중 item1과 item2를 처리할 때 항상 예외가 발생하도록 구성했습니다.

```java
if ("item1".equals(item) || "item2".equals(item)) {

    throw new RetryableItemException(
            "Item 처리 실패: " + item
    );
}
```

이 상태에서 Retry를 활성화하면 동일한 Item을 다시 처리합니다.

```text
item1
    │
    ▼
첫 번째 실행 → 실패
    │
    ▼
두 번째 실행 → 실패
    │
    ▼
Retry 횟수 소진
```

Retry만 설정되어 있고 별도의 복구 전략이 없다면 최종적으로 Step이 실패할 수 있습니다.

물론 Skip을 함께 설정하면 실패한 Item을 제외하고 다음 Item으로 진행할 수 있습니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
.skip(RetryableItemException.class)
.skipLimit(2)
```

하지만 실제 비즈니스에서는 실패한 데이터를 무조건 Skip하는 것이 적절하지 않을 수 있습니다.

예를 들어 다음과 같은 요구사항을 생각할 수 있습니다.

- 외부 API 호출에 실패하면 기본 정보를 대신 저장한다.
- 환율 조회에 실패하면 허용된 캐시 데이터를 사용한다.
- 고객 등급 조회에 실패하면 검토가 필요한 상태로 저장한다.
- 데이터 변환에 실패하면 원본 데이터와 오류 정보를 함께 보관한다.
- 외부 연동에 실패하면 후속 재처리 대상으로 등록한다.

이처럼 **재시도가 모두 실패했을 때 단순히 Skip하는 것이 아니라 직접 정의한 복구 로직을 실행해야 하는 경우**가 있습니다.

이러한 상황에서 사용할 수 있는 기능이 `RetryTemplate`과 `RecoveryCallback`입니다.

---

### 개념

#### RetryTemplate이란?

`RetryTemplate`은 특정 작업을 재시도 정책에 따라 반복 실행하고, 재시도 결과에 따라 후속 처리를 수행할 수 있도록 하는 구현체입니다.

Spring Retry의 RetryTemplate은 다음 인터페이스를 구현합니다.

```java
public class RetryTemplate implements RetryOperations {
    // ...
}
```

RetryOperations는 재시도 실행을 위한 추상화입니다.

RetryTemplate은 실제로 RetryCallback을 실행하고, RetryPolicy를 확인하여 재시도 여부를 결정합니다.

대표적인 사용 방법은 다음과 같습니다.

```java
retryTemplate.execute(
        retryCallback,
        recoveryCallback
);
```

첫 번째 인자인 RetryCallback은 실제로 실행할 작업입니다.

두 번째 인자인 RecoveryCallback은 재시도가 모두 실패했을 때 실행할 복구 작업입니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["RetryTemplate.execute()"] --> B["RetryCallback"]

    B --> C["비즈니스 로직 실행"]

    C --> D{"정상 실행?"}

    D -->|"예"| E["정상 결과 반환"]

    D -->|"아니요"| F["RetryPolicy 확인"]

    F --> G{"재시도 가능?"}

    G -->|"예"| H["BackOffPolicy"]
    H --> B

    G -->|"아니요"| I["RecoveryCallback"]

    I --> J["사용자 정의 복구 로직"]

    J --> K["복구 결과 반환"]
```

여기서 중요한 점은 RetryTemplate이 단순히 동일한 작업을 여러 번 호출하는 기능만 제공하지 않는다는 것입니다.

RetryTemplate은 다음 세 가지 책임을 분리할 수 있도록 합니다.

| 구성 요소 | 역할 |
|---|---|
| RetryCallback | 재시도할 작업 |
| RetryPolicy | 재시도 가능 여부와 최대 횟수 결정 |
| RecoveryCallback | 재시도 소진 이후의 복구 작업 |

추가적으로 BackOffPolicy를 이용하여 재시도 간격을 설정할 수도 있습니다.

---

### 왜 RetryTemplate을 직접 사용하는가?

#### 1. 기본 Retry 설정만으로 표현하기 어려운 복구 로직을 구현하기 위해

Spring Batch는 다음과 같은 Retry 설정을 제공합니다.

```java
.retry(RetryableItemException.class)
.retryLimit(2)
```

이 설정은 실패한 작업을 재시도하기에는 충분합니다.

하지만 모든 재시도가 실패했을 때 다음과 같은 처리를 직접 지정하고 싶다면 추가적인 구현이 필요합니다.

```text
외부 API 호출 실패
    │
    ▼
재시도 2회
    │
    ▼
계속 실패
    │
    ▼
기본 데이터 생성
    │
    ▼
복구 상태 기록
    │
    ▼
다음 처리 진행
```

이 경우 RetryTemplate을 이용하여 복구 로직을 명시적으로 구현할 수 있습니다.

#### 2. 실패한 Item을 반드시 제외할 필요는 없기 때문

Skip을 사용하면 실패한 Item이 Writer에 전달되지 않습니다.

반면 RecoveryCallback에서 적절한 대체 객체를 반환하면 해당 객체를 Writer로 전달할 수 있습니다.

예를 들어 다음과 같습니다.

**Skip을 사용한 경우**

```text
item1
    │
    ▼
Retry 실패
    │
    ▼
Skip
    │
    ▼
ItemWriter 전달 제외
```

**RecoveryCallback을 사용한 경우**

```text
item1
    │
    ▼
Retry 실패
    │
    ▼
RecoveryCallback
    │
    ▼
Customer(item1, RECOVERED)
    │
    ▼
ItemWriter
```

두 방식은 비즈니스적으로 전혀 다른 결과를 만들 수 있습니다.

따라서 Skip과 RecoveryCallback은 동일한 기능이 아닙니다.

#### 3. 재시도 정책을 특정 비즈니스 로직에만 적용하기 위해

Step 전체에 Fault Tolerance를 설정하는 대신 ItemProcessor 내부의 일부 작업에만 RetryTemplate을 적용할 수도 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
ItemProcessor
    │
    ├── 데이터 검증
    │
    ├── 외부 API 호출
    │       │
    │       └── RetryTemplate
    │
    └── 최종 DTO 생성
```

외부 API 호출에만 재시도 정책을 적용하면 데이터 검증이나 DTO 생성까지 불필요하게 반복하지 않도록 구성할 수 있습니다.

다만 재시도 대상 작업의 부작용과 트랜잭션 경계를 함께 고려해야 합니다.

---

### 주요 특징

#### RetryTemplate.execute()의 주요 오버로드

기존 Spring Retry는 여러 형태의 execute() 메서드를 제공합니다.

대표적으로 다음 네 가지가 있습니다.

```java
execute(RetryCallback<T, E> retryCallback);
```

```java
execute(
        RetryCallback<T, E> retryCallback,
        RecoveryCallback<T> recoveryCallback
);
```

```java
execute(
        RetryCallback<T, E> retryCallback,
        RetryState retryState
);
```

```java
execute(
        RetryCallback<T, E> retryCallback,
        RecoveryCallback<T> recoveryCallback,
        RetryState retryState
);
```

각 메서드의 차이는 다음과 같습니다.

| 메서드 | Retry | Recovery | Stateful Retry |
|---|---|---|---|
| execute(callback) | 지원 | 미설정 | 아니요 |
| execute(callback, recovery) | 지원 | 지원 | 아니요 |
| execute(callback, state) | 지원 | 미설정 | 지원 |
| execute(callback, recovery, state) | 지원 | 지원 | 지원 |

여기서 중요한 차이는 `RetryState`의 유무입니다.

RetryState를 전달하지 않으면 일반적으로 Stateless Retry로 실행됩니다.

RetryState를 전달하면 같은 논리적 작업을 식별하여 재시도 상태를 여러 실행 사이에서 유지하는 Stateful Retry를 구성할 수 있습니다.

이 차이는 예외 발생 시 RetryTemplate이 어떻게 동작하는지에 직접적인 영향을 줍니다.

---

### RetryCallback

RetryCallback은 실제 재시도할 비즈니스 로직을 구현하는 인터페이스입니다.

핵심 메서드는 다음과 같습니다.

```java
T doWithRetry(RetryContext context) throws E;
```

예를 들어 외부 API를 호출하는 경우 다음과 같이 구현할 수 있습니다.

```java
RetryCallback<Customer, RuntimeException> retryCallback =
        context -> {

            return customerClient.getCustomer(customerId);
        };
```

이 코드에서 customerClient.getCustomer()가 예외를 발생시키면 RetryTemplate은 RetryPolicy를 확인합니다.

재시도 가능하다면 동일한 RetryCallback을 다시 호출합니다.

반면 정상적인 결과를 반환하면 추가적인 재시도를 수행하지 않습니다.

#### RetryContext

RetryCallback에는 RetryContext가 전달됩니다.

```java
context -> {
    // ...
}
```

RetryContext는 현재 재시도 실행의 상태를 관리합니다.

대표적인 메서드는 다음과 같습니다.

```java
context.getRetryCount();
```

```java
context.getLastThrowable();
```

각 메서드의 의미는 다음과 같습니다.

| 메서드 | 설명 |
|---|---|
| getRetryCount() | 현재까지 기록된 실패 횟수 |
| getLastThrowable() | 마지막으로 발생한 예외 |

예를 들어 다음과 같이 로그를 출력할 수 있습니다.

```java
RetryCallback<Customer, RuntimeException> retryCallback =
        context -> {

            System.out.println(
                    "현재 Retry Count: "
                            + context.getRetryCount()
            );

            return customerService.process();
        };
```

일반적인 Stateless Retry에서 최초 실행 시 Retry Count는 0입니다.

첫 번째 실행이 실패하고 다시 호출되면 Retry Count는 1이 됩니다.

```text
최초 실행

retryCount = 0
```

```text
첫 번째 실패 이후 재시도

retryCount = 1
```

따라서 Retry Count와 전체 메서드 호출 횟수를 혼동해서는 안 됩니다.

---

### RecoveryCallback

`RecoveryCallback`은 재시도가 모두 실패했을 때 실행하는 복구 로직입니다.

핵심 메서드는 다음과 같습니다.

```java
T recover(RetryContext context);
```

예를 들어 다음과 같이 구현할 수 있습니다.

```java
RecoveryCallback<Customer> recoveryCallback =
        context -> {

            return new Customer(
                    "item1",
                    "RECOVERED"
            );
        };
```

이 코드에서는 재시도가 모두 실패하면 새로운 Customer 객체를 생성하여 반환합니다.

중요한 점은 **RecoveryCallback이 반환하는 객체의 타입이 RetryCallback의 정상 반환 타입과 호환되어야 한다는 것**입니다.

예를 들어 다음과 같이 선언했다면 다음 두 콜백 모두 Customer 객체를 반환해야 합니다.

```java
RetryCallback<Customer, RuntimeException>
```

```java
RecoveryCallback<Customer>
```

이렇게 하면 RetryTemplate의 최종 반환 타입을 Customer로 유지할 수 있습니다.

#### RecoveryCallback이 호출되는 조건

RecoveryCallback은 기본적으로 다음과 같은 상황에서 호출됩니다.

1. RetryCallback이 예외를 발생시킵니다.
2. RetryPolicy가 재시도 여부를 판단합니다.
3. 추가적인 재시도가 불가능한 상태가 됩니다.
4. RecoveryCallback이 제공되어 있다면 해당 복구 로직을 실행합니다.

다만 Stateful Retry에서는 예외를 즉시 호출자에게 전파하고, 이후 동일한 작업이 다시 제출되었을 때 복구 단계로 진입할 수 있습니다.

따라서 **RecoveryCallback을 설정했다고 해서 Stateful Retry에서 첫 번째 실패 직후 바로 복구 로직이 실행되는 것은 아닙니다.**

---

### RetryTemplate과 Spring Batch 내부 Retry의 관계

이번 내용에서 반드시 이해해야 하는 부분입니다.

Spring Batch 5.x에서 `faultTolerant()`를 사용하면 내부적으로 Spring Retry 기반의 재시도 처리가 구성됩니다.

그런데 개발자가 ItemProcessor 내부에서 별도의 RetryTemplate을 생성할 수도 있습니다.

이 경우 다음과 같은 중첩 구조가 만들어집니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["FaultTolerantChunkProcessor"]

    B --> C["Spring Batch 내부 RetryTemplate"]

    C --> D["ItemProcessor.process()"]

    D --> E["사용자 정의 RetryTemplate"]

    E --> F["RetryCallback"]

    F --> G{"실행 성공?"}

    G -->|"예"| H["정상 결과 반환"]

    G -->|"아니요"| I["사용자 정의 RetryPolicy"]

    I --> J{"추가 재시도 가능?"}

    J -->|"예"| F

    J -->|"아니요"| K["사용자 정의 RecoveryCallback"]

    K --> L["대체 결과 반환"]

    L --> M["ItemProcessor 정상 반환"]
```

여기서 두 개의 RetryTemplate은 서로 다른 책임을 가집니다.

**첫 번째는 Spring Batch가 내부적으로 사용하는 RetryTemplate입니다.**

이 RetryTemplate은 Step의 Fault Tolerance 설정과 연계됩니다.

**두 번째는 개발자가 직접 생성한 RetryTemplate입니다.**

이 RetryTemplate은 ItemProcessor 내부에서 사용자 정의 재시도와 복구 로직을 실행합니다.

따라서 두 RetryTemplate을 동일한 객체로 이해해서는 안 됩니다.

또한 두 RetryTemplate의 RetryPolicy와 RetryContext도 별도로 관리됩니다.

#### 왜 사용자 정의 RecoveryCallback이 성공하면 Step이 계속 진행될까?

다음과 같은 상황을 생각해 보겠습니다.

```java
return retryTemplate.execute(
        retryCallback,
        recoveryCallback
);
```

RetryCallback은 예외를 발생시킵니다.

하지만 모든 재시도가 실패한 후 RecoveryCallback이 정상적인 Customer 객체를 반환합니다.

```java
return new Customer(
        item,
        "RECOVERED"
);
```

그러면 ItemProcessor의 최종 반환값은 Customer입니다.

즉, ItemProcessor 외부로 예외가 전파되지 않습니다.

Spring Batch 입장에서는 ItemProcessor가 정상적으로 결과를 반환한 것입니다.

따라서 해당 Customer를 Writer에 전달할 수 있습니다.

이때 Step의 Skip Count는 증가하지 않습니다.

왜냐하면 해당 Item이 Skip된 것이 아니라 **대체 결과를 반환하여 정상적인 Processor 결과로 처리되었기 때문**입니다.

단, 비즈니스 작업 자체가 성공한 것은 아닐 수 있습니다. 따라서 대체 결과에는 복구 상태를 명확하게 표현하는 것이 안전합니다.

---

### 예제

이번에는 실제 Spring Batch Job에서 RetryTemplate을 직접 사용하겠습니다.

예제는 Spring Boot 3.5.x와 Spring Batch 5.x, Spring Retry 2.x를 기준으로 작성하겠습니다.

Spring Batch 6.x에서는 새로운 Retry 구현을 사용하므로 뒤에서 별도로 비교하겠습니다.

#### 구현 요구사항

이번 예제에서는 다음과 같이 구성합니다.

1. ItemReader가 item0부터 item9까지 문자열 10건을 반환합니다.
2. ItemProcessor의 입력 타입은 String입니다.
3. ItemProcessor의 출력 타입은 Customer입니다.
4. item1과 item2를 처리할 때 항상 예외를 발생시킵니다.
5. 사용자 정의 RetryTemplate을 사용합니다.
6. SimpleRetryPolicy로 최대 실행 횟수를 2회로 설정합니다.
7. 모든 재시도가 실패하면 RecoveryCallback을 실행합니다.
8. RecoveryCallback은 RECOVERED 상태의 Customer를 반환합니다.
9. ItemWriter는 최종 Customer 객체를 출력합니다.
10. Skip을 설정하지 않고도 Step이 정상 완료되는지 확인합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["String: item0 ~ item9"]

    B --> C["ItemProcessor"]

    C --> D["RetryTemplate.execute()"]

    D --> E["RetryCallback"]

    E --> F{"item1 또는 item2?"}

    F -->|"아니요"| G["Customer NORMAL 반환"]

    F -->|"예"| H["RetryableItemException"]

    H --> I["SimpleRetryPolicy"]

    I --> J{"Retry 가능?"}

    J -->|"예"| E

    J -->|"아니요"| K["RecoveryCallback"]

    K --> L["Customer RECOVERED 반환"]

    G --> M["ItemWriter"]
    L --> M
```

---

#### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── config
     │       │   └── RetryTemplateBatchConfig.java
     │       ├── domain
     │       │   └── Customer.java
     │       └── exception
     │           └── RetryableItemException.java
     │
     └── resources
         └── application.yml
```

---

#### 2. Gradle 설정

`build.gradle`

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '3.5.0'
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
    implementation 'org.springframework.boot:spring-boot-starter-batch'

    implementation 'org.springframework.retry:spring-retry'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
    testImplementation 'org.springframework.batch:spring-batch-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

여기서 중요한 의존성은 Spring Retry입니다.

```gradle
implementation 'org.springframework.retry:spring-retry'
```

이번 예제에서는 기존 Spring Retry의 RetryTemplate, RetryCallback, RecoveryCallback, SimpleRetryPolicy 및 FixedBackOffPolicy를 직접 사용합니다.

Spring Boot의 의존성 관리 기능을 통해 호환되는 Spring Retry 버전을 적용하도록 구성했습니다.

---

#### 3. Customer 클래스 생성

ItemProcessor에서 최종적으로 반환할 Customer 클래스를 생성하겠습니다.

이번에는 Java Record를 사용하겠습니다.

`Customer.java`

```java
package com.example.batch.domain;

public record Customer(
        String item,
        String status
) {
}
```

Customer는 두 개의 필드를 가집니다.

| 필드 | 설명 |
|---|---|
| item | 원본 데이터 |
| status | 처리 상태 |

정상적으로 처리한 데이터는 다음과 같이 생성합니다.

```java
new Customer(
        item,
        "NORMAL"
);
```

복구 로직을 통해 생성한 데이터는 다음과 같이 구분합니다.

```java
new Customer(
        item,
        "RECOVERED"
);
```

이렇게 하면 Writer에서 정상 처리 데이터와 복구 데이터를 구분할 수 있습니다.

---

#### 4. 사용자 정의 예외 생성

`RetryableItemException.java`

```java
package com.example.batch.exception;

public class RetryableItemException extends RuntimeException {

    public RetryableItemException(String message) {
        super(message);
    }
}
```

이번에는 item1과 item2를 처리할 때 이 예외를 발생시키겠습니다.

---

### RetryTemplate Bean 생성

이번 예제에서 가장 중요한 부분입니다.

RetryTemplate을 Spring Bean으로 생성하겠습니다.

먼저 재시도 대상 예외를 설정합니다.

```java
Map<Class<? extends Throwable>, Boolean> retryableExceptions =
        new HashMap<>();

retryableExceptions.put(
        RetryableItemException.class,
        true
);
```

여기서 Boolean 값은 해당 예외를 재시도할지 결정합니다.

| 값 | 의미 |
|---|---|
| true | Retry 허용 |
| false | Retry 불허 |

이제 SimpleRetryPolicy를 생성합니다.

```java
SimpleRetryPolicy retryPolicy =
        new SimpleRetryPolicy(
                2,
                retryableExceptions
        );
```

첫 번째 인자 2는 최대 실행 횟수입니다.

기존 Spring Retry의 SimpleRetryPolicy에서는 **최초 실행을 포함한 전체 시도 횟수**를 의미합니다.

따라서 다음과 같이 동작합니다.

```text
첫 번째 실행 → 실패

두 번째 실행 → 실패

Retry 횟수 소진
```

정확히 표현하면 최초 실행 1회와 추가 재시도 1회입니다.

이제 RetryTemplate을 생성합니다.

```java
RetryTemplate template = new RetryTemplate();

template.setRetryPolicy(retryPolicy);
```

여기까지 설정하면 RetryTemplate이 RetryableItemException을 최대 두 번까지 처리하도록 구성됩니다.

#### FixedBackOffPolicy 설정

추가적으로 재시도 사이에 대기 시간을 설정하겠습니다.

```java
FixedBackOffPolicy backOffPolicy =
        new FixedBackOffPolicy();

backOffPolicy.setBackOffPeriod(2000);
```

단위는 밀리초입니다.

따라서 2초를 의미합니다.

이 정책을 RetryTemplate에 적용합니다.

```java
template.setBackOffPolicy(backOffPolicy);
```

최종적인 RetryTemplate Bean은 다음과 같습니다.

```java
@Bean
public RetryTemplate retryTemplate() {

    Map<Class<? extends Throwable>, Boolean> retryableExceptions =
            new HashMap<>();

    retryableExceptions.put(
            RetryableItemException.class,
            true
    );

    SimpleRetryPolicy retryPolicy =
            new SimpleRetryPolicy(
                    2,
                    retryableExceptions
            );

    FixedBackOffPolicy backOffPolicy =
            new FixedBackOffPolicy();

    backOffPolicy.setBackOffPeriod(2000);

    RetryTemplate template = new RetryTemplate();

    template.setRetryPolicy(retryPolicy);
    template.setBackOffPolicy(backOffPolicy);

    return template;
}
```

이 설정은 다음과 같은 의미를 가집니다.

| 설정 | 값 | 설명 |
|---|---|---|
| Retry 대상 | RetryableItemException | 해당 예외에 Retry 적용 |
| Max Attempts | 2 | 최초 실행 포함 최대 두 번 |
| BackOff | 2000ms | 재시도 전 2초 대기 |
| Recovery | 별도 Callback | 모든 재시도 실패 시 실행 |

---

### ItemReader 구현

ItemReader에서는 item0부터 item9까지 총 10개의 문자열을 반환하겠습니다.

```java
@Bean
@StepScope
public ItemReader<String> itemReader() {

    List<String> items = IntStream.range(0, 10)
            .mapToObj(index -> "item" + index)
            .toList();

    return new ListItemReader<>(items);
}
```

생성되는 데이터는 다음과 같습니다.

```text
item0
item1
item2
item3
item4
item5
item6
item7
item8
item9
```

Chunk Size는 5로 설정할 예정이므로 첫 번째 Chunk에는 item0부터 item4까지 포함됩니다.

두 번째 Chunk에는 item5부터 item9까지 포함됩니다.

---

### ItemProcessor 구현

이번 예제의 핵심입니다.

ItemProcessor 내부에서 직접 RetryTemplate을 실행하겠습니다.

```java
@Bean
public ItemProcessor<String, Customer> itemProcessor(
        RetryTemplate retryTemplate
) {

    return item -> {

        RetryCallback<Customer, RetryableItemException> retryCallback =
                context -> {

                    System.out.printf(
                            "[RETRY] item=%s, retryCount=%d%n",
                            item,
                            context.getRetryCount()
                    );

                    if ("item1".equals(item) || "item2".equals(item)) {

                        throw new RetryableItemException(
                                "Item 처리 실패: " + item
                        );
                    }

                    return new Customer(
                            item,
                            "NORMAL"
                    );
                };

        RecoveryCallback<Customer> recoveryCallback =
                context -> {

                    System.out.printf(
                            "[RECOVERY] item=%s, retryCount=%d, error=%s%n",
                            item,
                            context.getRetryCount(),
                            context.getLastThrowable().getMessage()
                    );

                    return new Customer(
                            item,
                            "RECOVERED"
                    );
                };

        return retryTemplate.execute(
                retryCallback,
                recoveryCallback
        );
    };
}
```

이 코드를 단계적으로 살펴보겠습니다.

#### 1. ItemProcessor의 입력과 출력 타입

```java
ItemProcessor<String, Customer>
```

입력 타입은 String입니다.

출력 타입은 Customer입니다.

즉, ItemReader에서 문자열을 전달받아 Customer 객체를 생성하는 구조입니다.

#### 2. RetryCallback 실행

```java
RetryCallback<Customer, RetryableItemException> retryCallback =
        context -> {
            // ...
        };
```

RetryCallback에서 실제 데이터 처리 로직을 실행합니다.

item1이나 item2라면 예외를 발생시킵니다.

```java
if ("item1".equals(item) || "item2".equals(item)) {

    throw new RetryableItemException(
            "Item 처리 실패: " + item
    );
}
```

그 외의 데이터는 정상적인 Customer 객체를 반환합니다.

```java
return new Customer(
        item,
        "NORMAL"
);
```

#### 3. RecoveryCallback 실행

```java
RecoveryCallback<Customer> recoveryCallback =
        context -> {
            // ...
        };
```

재시도가 모두 실패하면 실행됩니다.

이번 예제에서는 원본 Item을 유지하면서 status를 RECOVERED로 설정합니다.

```java
return new Customer(
        item,
        "RECOVERED"
);
```

따라서 실패한 Item을 제외하지 않고 복구 상태의 객체로 전달할 수 있습니다.

#### 4. RetryTemplate 실행

```java
return retryTemplate.execute(
        retryCallback,
        recoveryCallback
);
```

여기서는 RetryState를 전달하지 않았습니다.

따라서 Stateless Retry 방식으로 실행됩니다.

재시도 중 예외가 발생하면 같은 execute() 호출 안에서 RetryCallback을 다시 실행합니다.

모든 재시도가 실패하면 RecoveryCallback을 실행하여 Customer 객체를 반환합니다.

---

### ItemWriter 구현

ItemWriter에서는 최종 Customer 객체를 출력하도록 구성하겠습니다.

```java
@Bean
public ItemWriter<Customer> itemWriter() {

    return chunk -> {

        for (Customer customer : chunk) {

            System.out.printf(
                    "[WRITER] item=%s, status=%s%n",
                    customer.item(),
                    customer.status()
            );
        }
    };
}
```

여기서 중요한 점은 정상적으로 처리한 Item뿐 아니라 RecoveryCallback에서 생성한 Item도 전달받는다는 사실입니다.

따라서 다음과 같은 결과가 가능합니다.

```text
[WRITER] item=item0, status=NORMAL

[WRITER] item=item1, status=RECOVERED

[WRITER] item=item2, status=RECOVERED

[WRITER] item=item3, status=NORMAL

[WRITER] item=item4, status=NORMAL
```

이번 예제에서는 item1과 item2를 Skip하지 않았습니다.

따라서 Writer는 해당 Item을 포함한 모든 데이터를 전달받습니다.

---

### Job과 Step 전체 구성

이제 모든 구성 요소를 연결하겠습니다.

`RetryTemplateBatchConfig.java`

```java
package com.example.batch.config;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import com.example.batch.domain.Customer;
import com.example.batch.exception.RetryableItemException;

import org.springframework.batch.core.Job;
import org.springframework.batch.core.Step;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.item.ItemProcessor;
import org.springframework.batch.item.ItemReader;
import org.springframework.batch.item.ItemWriter;

import org.springframework.batch.item.support.ListItemReader;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.retry.RecoveryCallback;
import org.springframework.retry.RetryCallback;

import org.springframework.retry.backoff.FixedBackOffPolicy;
import org.springframework.retry.policy.SimpleRetryPolicy;
import org.springframework.retry.support.RetryTemplate;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class RetryTemplateBatchConfig {

    @Bean
    public Job retryTemplateJob(
            JobRepository jobRepository,
            Step retryTemplateStep
    ) {

        return new JobBuilder(
                "retryTemplateJob",
                jobRepository
        )
                .start(retryTemplateStep)
                .build();
    }

    @Bean
    public Step retryTemplateStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> itemReader,
            ItemProcessor<String, Customer> itemProcessor,
            ItemWriter<Customer> itemWriter
    ) {

        return new StepBuilder(
                "retryTemplateStep",
                jobRepository
        )
                .<String, Customer>chunk(
                        5,
                        transactionManager
                )
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .build();
    }

    @Bean
    public RetryTemplate retryTemplate() {

        Map<Class<? extends Throwable>, Boolean> retryableExceptions =
                new HashMap<>();

        retryableExceptions.put(
                RetryableItemException.class,
                true
        );

        SimpleRetryPolicy retryPolicy =
                new SimpleRetryPolicy(
                        2,
                        retryableExceptions
                );

        FixedBackOffPolicy backOffPolicy =
                new FixedBackOffPolicy();

        backOffPolicy.setBackOffPeriod(2000);

        RetryTemplate template = new RetryTemplate();

        template.setRetryPolicy(retryPolicy);
        template.setBackOffPolicy(backOffPolicy);

        return template;
    }

    @Bean
    @StepScope
    public ItemReader<String> itemReader() {

        List<String> items = IntStream.range(0, 10)
                .mapToObj(index -> "item" + index)
                .toList();

        return new ListItemReader<>(items);
    }

    @Bean
    public ItemProcessor<String, Customer> itemProcessor(
            RetryTemplate retryTemplate
    ) {

        return item -> {

            RetryCallback<Customer, RetryableItemException> retryCallback =
                    context -> {

                        System.out.printf(
                                "[RETRY] item=%s, retryCount=%d%n",
                                item,
                                context.getRetryCount()
                        );

                        if ("item1".equals(item) || "item2".equals(item)) {

                            throw new RetryableItemException(
                                    "Item 처리 실패: " + item
                            );
                        }

                        return new Customer(
                                item,
                                "NORMAL"
                        );
                    };

            RecoveryCallback<Customer> recoveryCallback =
                    context -> {

                        System.out.printf(
                                "[RECOVERY] item=%s, retryCount=%d%n",
                                item,
                                context.getRetryCount()
                        );

                        return new Customer(
                                item,
                                "RECOVERED"
                        );
                    };

            return retryTemplate.execute(
                    retryCallback,
                    recoveryCallback
            );
        };
    }

    @Bean
    public ItemWriter<Customer> itemWriter() {

        return chunk -> {

            for (Customer customer : chunk) {

                System.out.printf(
                        "[WRITER] item=%s, status=%s%n",
                        customer.item(),
                        customer.status()
                );
            }
        };
    }
}
```

여기서 주목할 부분은 Step에 `faultTolerant()`를 설정하지 않았다는 것입니다.

```java
.reader(itemReader)
.processor(itemProcessor)
.writer(itemWriter)
.build();
```

이번 예제에서는 ItemProcessor 내부에서 직접 RetryTemplate을 실행합니다.

그리고 RecoveryCallback이 정상적인 Customer 객체를 반환합니다.

따라서 복구에 성공한 경우에는 ItemProcessor 외부로 예외가 전파되지 않습니다.

Spring Batch의 Step 수준 Retry나 Skip을 별도로 설정하지 않아도 해당 Item의 처리를 계속 진행할 수 있습니다.

다만 **RecoveryCallback이 다시 예외를 발생시키거나 Writer에서 오류가 발생하면 Step은 실패할 수 있습니다.**

---

### Spring Boot 설정

`application.yml`

```yaml
spring:
  application:
    name: spring-batch-retry-template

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
    com.example.batch: INFO
```

이번 예제에서는 H2를 Spring Batch의 실행 메타데이터 저장소로 사용합니다.

비즈니스 데이터는 실제 DB에 저장하지 않고 Writer에서 출력합니다.

---

### Spring Boot 실행 클래스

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

실행 명령은 다음과 같습니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

등록된 Spring Batch Job이 실행되면서 Reader, Processor, Writer가 순서대로 동작합니다.

---

### 실행 결과

#### 정상 Item 처리

먼저 item0이 전달됩니다.

```text
[RETRY] item=item0, retryCount=0
```

item0은 예외 발생 조건에 해당하지 않습니다.

따라서 정상적인 Customer 객체를 반환합니다.

```text
Customer(
    item=item0,
    status=NORMAL
)
```

추가 재시도는 발생하지 않습니다.

#### item1 처리

이번에는 item1이 전달됩니다.

```text
[RETRY] item=item1, retryCount=0
```

예외 발생 조건에 해당하므로 RetryableItemException이 발생합니다.

RetryPolicy는 해당 예외가 Retry 대상인지 확인합니다.

현재 Retry Limit은 최초 실행을 포함한 2회입니다.

따라서 한 번 더 실행할 수 있습니다.

```text
2초 대기
```

이후 같은 RetryCallback이 다시 호출됩니다.

```text
[RETRY] item=item1, retryCount=1
```

이번에도 item1이 전달됩니다.

따라서 같은 예외가 발생합니다.

이제 모든 시도 횟수를 소진했습니다.

RetryTemplate은 RecoveryCallback을 실행합니다.

```text
[RECOVERY] item=item1, retryCount=2
```

RecoveryCallback은 새로운 Customer 객체를 반환합니다.

```text
Customer(
    item=item1,
    status=RECOVERED
)
```

여기서 중요한 점은 RecoveryCallback이 예외를 다시 발생시키지 않았다는 사실입니다.

따라서 ItemProcessor는 정상적으로 Customer 객체를 반환합니다.

#### item2 처리

item2 역시 동일하게 동작합니다.

```text
[RETRY] item=item2, retryCount=0
```

```text
2초 대기
```

```text
[RETRY] item=item2, retryCount=1
```

```text
[RECOVERY] item=item2, retryCount=2
```

그리고 다음 객체를 반환합니다.

```text
Customer(
    item=item2,
    status=RECOVERED
)
```

#### item3 이후 처리

item3부터는 예외 발생 조건에 해당하지 않습니다.

따라서 정상적으로 처리됩니다.

```text
[RETRY] item=item3, retryCount=0

[RETRY] item=item4, retryCount=0

[RETRY] item=item5, retryCount=0
```

나머지 데이터도 동일하게 처리됩니다.

---

### 최종 Writer 결과

최종적으로 Writer에는 다음과 같은 데이터가 전달됩니다.

```text
[WRITER] item=item0, status=NORMAL
[WRITER] item=item1, status=RECOVERED
[WRITER] item=item2, status=RECOVERED
[WRITER] item=item3, status=NORMAL
[WRITER] item=item4, status=NORMAL

[WRITER] item=item5, status=NORMAL
[WRITER] item=item6, status=NORMAL
[WRITER] item=item7, status=NORMAL
[WRITER] item=item8, status=NORMAL
[WRITER] item=item9, status=NORMAL
```

전체 입력 데이터는 10건입니다.

그중 2건이 RecoveryCallback에서 처리되었습니다.

하지만 두 건 모두 Customer 객체를 반환했습니다.

따라서 Writer에는 총 10건이 전달됩니다.

| 항목 | 예상 결과 |
|---|---:|
| Read Count | 10 |
| Write Count | 10 |
| Process Skip Count | 0 |
| 정상 결과 | 8건 |
| 복구 결과 | 2건 |
| Step Status | COMPLETED |

여기서 가장 중요한 점은 **복구 결과 2건이 Skip Count에 포함되지 않는다는 사실**입니다.

두 건은 Spring Batch가 Skip한 데이터가 아닙니다.

RecoveryCallback에서 대체 객체를 반환하여 정상적인 Processor 결과로 전달한 데이터입니다.

따라서 Step은 정상 완료될 수 있습니다.

---

### FixedBackOffPolicy의 실제 동작

이번 예제에서는 다음과 같이 설정했습니다.

```java
backOffPolicy.setBackOffPeriod(2000);
```

이 설정은 재시도 사이에 2초의 대기 시간을 적용합니다.

하지만 여기서 주의해야 할 점이 있습니다.

**FixedBackOffPolicy는 최초 실행 전에 대기하는 것이 아닙니다.**

실패한 작업을 다시 시도하기 전에 대기합니다.

예를 들어 다음과 같습니다.

```text
item1 최초 실행
    │
    ▼
예외 발생
    │
    ▼
2초 대기
    │
    ▼
item1 재시도
    │
    ▼
예외 발생
    │
    ▼
RecoveryCallback
```

이번 예제에서는 maxAttempts를 2로 설정했습니다.

따라서 각 실패 Item은 총 두 번 실행됩니다.

그 사이에는 한 번의 BackOff가 발생합니다.

item1과 item2에서 각각 한 번씩 2초 대기가 발생하므로 전체 대기 시간은 다음과 같습니다.

```text
item1 BackOff = 2초

item2 BackOff = 2초

총 BackOff = 약 4초
```

이 값은 순수한 BackOff 대기 시간입니다.

실제 전체 Job 실행 시간에는 Reader, Processor, Writer와 Spring Batch 메타데이터 처리 시간이 추가됩니다.

#### maxAttempts가 3인 경우

다음과 같이 변경했다고 가정하겠습니다.

```java
new SimpleRetryPolicy(
        3,
        retryableExceptions
);
```

이 경우 최대 세 번 실행합니다.

```text
최초 실행 → 실패

2초 대기

두 번째 실행 → 실패

2초 대기

세 번째 실행 → 실패

RecoveryCallback
```

하나의 Item에서 총 4초의 BackOff가 발생합니다.

item1과 item2가 모두 실패한다면 총 BackOff 시간은 약 8초입니다.

따라서 BackOff는 단순히 한 번 설정한 시간만큼 전체 Job을 지연시키는 것이 아닙니다.

**재시도 대상 Item의 개수와 실제 재시도 횟수에 따라 전체 실행 시간이 증가합니다.**

---

### RetryState를 추가하면 무엇이 달라질까?

지금까지는 다음과 같이 RetryTemplate을 실행했습니다.

```java
retryTemplate.execute(
        retryCallback,
        recoveryCallback
);
```

이 메서드에는 RetryState가 없습니다.

따라서 Stateless Retry로 실행됩니다.

예외가 발생해도 RetryTemplate은 같은 execute() 호출 안에서 다시 실행합니다.

하지만 다음과 같이 RetryState를 전달하면 어떻게 될까요?

```java
retryTemplate.execute(
        retryCallback,
        recoveryCallback,
        retryState
);
```

이 경우 Stateful Retry를 구성할 수 있습니다.

Stateful Retry는 실패한 작업을 식별하고, 재시도 상태를 다음 실행까지 유지할 수 있도록 지원합니다.

또한 예외 발생 시 즉시 호출자에게 예외를 전파하여 외부 트랜잭션이 롤백되도록 하는 구조를 구성할 수 있습니다.

이것이 두 방식의 핵심적인 차이입니다.

---

### DefaultRetryState

Spring Retry는 RetryState의 대표적인 구현체로 `DefaultRetryState`를 제공합니다.

DefaultRetryState는 다음과 같은 정보를 관리합니다.

| 정보 | 역할 |
|---|---|
| Key | 재시도할 작업 식별 |
| Force Refresh | 기존 RetryContext를 새로 생성할지 여부 |
| Rollback Classifier | 예외 발생 시 즉시 예외를 전파할지 판단하는 데 사용 |

기본적인 생성 방법은 다음과 같습니다.

```java
RetryState retryState =
        new DefaultRetryState(item);
```

여기서 item은 재시도할 작업을 식별하는 Key입니다.

예를 들어 다음과 같습니다.

```text
item1 → RetryState Key = item1

item2 → RetryState Key = item2
```

Stateful Retry에서는 이러한 Key를 이용하여 이전 RetryContext를 조회할 수 있습니다.

#### Rollback Classifier 지정

추가적으로 다음과 같이 구성할 수 있습니다.

```java
Classifier<Throwable, Boolean> rollbackClassifier =
        new BinaryExceptionClassifier(true);
```

이 Classifier는 기본적으로 예외에 대해 true를 반환하도록 구성됩니다.

이를 DefaultRetryState에 전달할 수 있습니다.

```java
RetryState retryState =
        new DefaultRetryState(
                item,
                rollbackClassifier
        );
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.classify.Classifier;
import org.springframework.classify.BinaryExceptionClassifier;

import org.springframework.retry.RetryState;
import org.springframework.retry.support.DefaultRetryState;
```

이 설정에서는 재시도 가능한 예외가 발생하면 예외를 호출자에게 전파하는 Stateful Retry 경로로 진행할 수 있습니다.

다만 여기서 중요한 사실이 있습니다.

**DefaultRetryState나 BinaryExceptionClassifier가 직접 데이터베이스 트랜잭션을 롤백하는 것은 아닙니다.**

RetryTemplate이 예외를 호출자에게 전파하면, 그 예외를 전달받은 Spring Batch Step이나 트랜잭션 관리자가 트랜잭션을 롤백할 수 있는 것입니다.

즉, RetryState의 rollbackFor() 판단과 실제 트랜잭션 Rollback은 서로 구분해야 합니다.

---

### Stateless Retry와 Stateful Retry 비교

두 방식의 차이를 정리하면 다음과 같습니다.

| 구분 | Stateless Retry | Stateful Retry |
|---|---|---|
| RetryState | 사용하지 않음 | 사용 |
| 실행 범위 | 하나의 execute() 안에서 재시도 | 여러 execute() 호출 사이에 상태 유지 가능 |
| 실패 상태 | 현재 실행의 RetryContext | Key 기반 RetryContextCache |
| 예외 발생 | 내부에서 재시도 가능 | 예외를 즉시 전파할 수 있음 |
| 트랜잭션 Rollback | 자동으로 요구하지 않음 | Rollback을 위해 예외 전파 가능 |
| 복구 시점 | 재시도 소진 후 같은 호출에서 가능 | 이후 동일 작업이 재제출될 때 가능 |
| 적합한 상황 | 짧고 독립적인 작업 재시도 | 트랜잭션 경계를 넘는 재시도 상태 관리 |

여기서 두 가지 오해를 주의해야 합니다.

첫째, RetryState를 사용하지 않아도 RetryContext는 생성됩니다.

Stateless Retry에서도 현재 execute() 안에서 재시도 횟수를 관리해야 하기 때문입니다.

따라서 `RetryState == null`이라고 해서 `RetryContext == null`인 것은 아닙니다.

둘째, RetryState를 지정한다고 무조건 트랜잭션이 롤백되는 것은 아닙니다.

RetryTemplate은 예외를 전파할 뿐이며, 실제 Rollback은 외부 트랜잭션 처리 구조에 따라 결정됩니다.

---

### RetryState를 적용한 예제

앞서 작성한 ItemProcessor에서 다음 부분을 변경하겠습니다.

기존 코드입니다.

```java
return retryTemplate.execute(
        retryCallback,
        recoveryCallback
);
```

이제 RetryState를 추가합니다.

```java
Classifier<Throwable, Boolean> rollbackClassifier =
        new BinaryExceptionClassifier(true);

RetryState retryState =
        new DefaultRetryState(
                item,
                rollbackClassifier
        );

return retryTemplate.execute(
        retryCallback,
        recoveryCallback,
        retryState
);
```

이제 item1에서 예외가 발생하면 어떻게 될까요?

Stateless Retry에서는 같은 execute() 호출 안에서 추가적인 재시도를 진행할 수 있었습니다.

반면 Stateful Retry에서는 RetryState의 rollbackFor() 결과에 따라 예외를 호출자에게 즉시 전파할 수 있습니다.

```mermaid
flowchart TD
    A["ItemProcessor"] --> B["RetryTemplate.execute()"]

    B --> C["RetryCallback"]

    C --> D["item1에서 예외 발생"]

    D --> E["RetryState.rollbackFor()"]

    E --> F{"결과 = true?"}

    F -->|"예"| G["예외를 호출자에게 전파"]

    G --> H["Spring Batch Step"]

    H --> I["트랜잭션 Rollback 가능"]

    F -->|"아니요"| J["같은 execute() 안에서 재시도 가능"]
```

이번 예제에서는 Rollback Classifier가 true를 반환하도록 설정했습니다.

따라서 item1에서 발생한 예외가 ItemProcessor 밖으로 전파될 수 있습니다.

그런데 현재 Step에는 다음 설정이 없습니다.

```java
.faultTolerant()
.retry(...)
.skip(...)
```

즉, Spring Batch가 해당 예외를 다시 처리하도록 별도의 정책을 구성하지 않았습니다.

따라서 **Step이 실패할 수 있습니다.**

이것이 앞서 Stateless Retry에서는 정상 완료되던 Job이 Stateful Retry 설정을 추가한 이후 실패할 수 있는 이유입니다.

---

### Stateful Retry에서 RecoveryCallback이 바로 실행되지 않는 이유

이 부분은 내부 동작을 이해할 때 매우 중요합니다.

Stateless Retry에서는 다음과 같은 흐름이 가능합니다.

```text
RetryTemplate.execute()
    │
    ▼
첫 번째 실패
    │
    ▼
두 번째 실패
    │
    ▼
RecoveryCallback
```

하지만 Stateful Retry에서는 다음과 같이 동작할 수 있습니다.

```text
RetryTemplate.execute()
    │
    ▼
첫 번째 실패
    │
    ▼
RetryContext 저장
    │
    ▼
예외 전파
    │
    ▼
트랜잭션 Rollback
```

이후 외부 실행 주체가 동일한 작업을 다시 전달해야 합니다.

```text
다음 RetryTemplate.execute()
    │
    ▼
동일한 RetryState Key 조회
    │
    ▼
이전 RetryContext 복원
    │
    ▼
RetryPolicy 확인
```

재시도 기회가 모두 소진되고 복구 가능한 경로에 진입했을 때 RecoveryCallback을 실행할 수 있습니다.

따라서 **Stateful Retry는 RetryTemplate 내부에서 모든 재시도를 연속 실행하는 구조와 다릅니다.**

이러한 차이가 Spring Batch 5.x의 Chunk Rollback과 재처리 구조에서 중요한 역할을 합니다.

---

### Spring Batch 내부 Retry와 사용자 정의 RetryTemplate이 중첩되는 경우

이번에는 조금 더 복잡한 상황을 살펴보겠습니다.

Step에 Fault Tolerance를 설정했다고 가정하겠습니다.

```java
.faultTolerant()
```

그리고 ItemProcessor 내부에서는 별도의 RetryTemplate을 사용합니다.

```java
retryTemplate.execute(
        retryCallback,
        recoveryCallback,
        retryState
);
```

이 경우 두 개의 Retry 계층이 존재할 수 있습니다.

```text
Spring Batch Step
    │
    ▼
Spring Batch 내부 Retry
    │
    ▼
ItemProcessor
    │
    ▼
사용자 정의 RetryTemplate
    │
    ▼
RetryCallback
```

사용자 정의 RetryTemplate에서 예외가 발생하여 외부로 전파되면 Spring Batch 내부 Retry 계층이 해당 예외를 전달받습니다.

이때 Spring Batch에 다음과 같은 정책이 없다면 문제가 발생합니다.

```java
.retry(RetryableItemException.class)
```

또는 다음과 같은 정책이 없다면 해당 Item을 제외하지 못합니다.

```java
.skip(RetryableItemException.class)
```

따라서 Spring Batch 내부의 재시도 및 Skip 정책으로 해결할 수 없는 예외는 최종적으로 Step을 실패시킵니다.

여기서 중요한 것은 **두 RetryTemplate의 Retry 횟수가 자동으로 공유되지 않는다는 사실**입니다.

사용자 정의 RetryTemplate은 자신의 RetryPolicy와 RetryContext를 사용합니다.

Spring Batch 내부 RetryTemplate 역시 별도의 정책과 상태를 사용합니다.

따라서 두 계층을 함께 사용할 경우 다음 사항을 검토해야 합니다.

- 어느 계층에서 예외를 처리할 것인가?
- 어느 계층이 재시도 횟수를 관리할 것인가?
- Retry를 모두 소진한 후 어떤 계층에서 복구할 것인가?
- 동일한 작업이 중복 실행되지 않는가?
- 어떤 예외가 트랜잭션 Rollback을 발생시키는가?

이러한 기준이 없으면 예상보다 많은 재시도가 발생하거나, 의도하지 않은 Step 실패가 발생할 수 있습니다.

---

### RetryTemplate 단위 테스트

이번에는 RetryTemplate의 동작을 독립적으로 검증하겠습니다.

#### Stateless Retry에서 RecoveryCallback 실행

먼저 RetryTemplate이 두 번 실패한 후 RecoveryCallback을 실행하는지 확인하겠습니다.

```java
import java.util.Map;
import java.util.HashMap;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

import org.springframework.retry.RecoveryCallback;
import org.springframework.retry.RetryCallback;

import org.springframework.retry.backoff.NoBackOffPolicy;
import org.springframework.retry.policy.SimpleRetryPolicy;
import org.springframework.retry.support.RetryTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RetryTemplateTest {

    @Test
    void 재시도를_소진하면_RecoveryCallback을_실행한다() {

        Map<Class<? extends Throwable>, Boolean> exceptions =
                new HashMap<>();

        exceptions.put(
                IllegalStateException.class,
                true
        );

        RetryTemplate template = new RetryTemplate();

        template.setRetryPolicy(
                new SimpleRetryPolicy(2, exceptions)
        );

        template.setBackOffPolicy(
                new NoBackOffPolicy()
        );

        AtomicInteger retryAttempts = new AtomicInteger();
        AtomicInteger recoveryCount = new AtomicInteger();

        RetryCallback<String, IllegalStateException> retryCallback =
                context -> {

                    retryAttempts.incrementAndGet();

                    throw new IllegalStateException(
                            "계속 실패하는 작업"
                    );
                };

        RecoveryCallback<String> recoveryCallback =
                context -> {

                    recoveryCount.incrementAndGet();

                    return "RECOVERED";
                };

        String result = template.execute(
                retryCallback,
                recoveryCallback
        );

        assertEquals(
                "RECOVERED",
                result
        );

        assertEquals(
                2,
                retryAttempts.get()
        );

        assertEquals(
                1,
                recoveryCount.get()
        );
    }
}
```

이 테스트에서는 RetryCallback이 항상 예외를 발생시킵니다.

SimpleRetryPolicy는 최대 두 번 실행하도록 설정했습니다.

따라서 RetryCallback은 두 번 호출됩니다.

그 이후 RecoveryCallback이 한 번 실행됩니다.

최종 반환값은 RECOVERED입니다.

---

### Stateful Retry에서 예외 전파 검증

이번에는 RetryState를 사용하여 예외가 호출자에게 전파되는지 확인하겠습니다.

```java
@Test
void StatefulRetry는_예외를_호출자에게_전파할_수_있다() {

    RetryTemplate template = new RetryTemplate();

    Map<Class<? extends Throwable>, Boolean> exceptions =
            new HashMap<>();

    exceptions.put(
            IllegalStateException.class,
            true
    );

    template.setRetryPolicy(
            new SimpleRetryPolicy(2, exceptions)
    );

    AtomicInteger attempts = new AtomicInteger();
    AtomicInteger recoveryCount = new AtomicInteger();

    RetryCallback<String, IllegalStateException> retryCallback =
            context -> {

                attempts.incrementAndGet();

                throw new IllegalStateException(
                        "Stateful Retry 실패"
                );
            };

    RecoveryCallback<String> recoveryCallback =
            context -> {

                recoveryCount.incrementAndGet();

                return "RECOVERED";
            };

    RetryState retryState =
            new DefaultRetryState(
                    "item1",
                    new BinaryExceptionClassifier(true)
            );

    assertThrows(
            IllegalStateException.class,
            () -> template.execute(
                    retryCallback,
                    recoveryCallback,
                    retryState
            )
    );

    assertEquals(
            1,
            attempts.get()
    );

    assertEquals(
            0,
            recoveryCount.get()
    );
}
```

필요한 import는 다음과 같습니다.

```java
import org.springframework.retry.RetryState;
import org.springframework.retry.support.DefaultRetryState;

import org.springframework.classify.BinaryExceptionClassifier;

import static org.junit.jupiter.api.Assertions.assertThrows;
```

이 테스트에서는 동일한 RetryTemplate을 사용하지만 RetryState를 전달했습니다.

Rollback Classifier는 true를 반환합니다.

따라서 첫 번째 실패 시 예외가 호출자에게 전파됩니다.

RecoveryCallback은 아직 실행되지 않습니다.

이 차이를 통해 Stateless Retry와 Stateful Retry의 실행 방식이 다르다는 사실을 확인할 수 있습니다.

---

### Spring Batch 5.x와 6.x의 차이

지금까지 설명한 RetryTemplate은 기존 Spring Retry의 구현체입니다.

Spring Batch 6.x에서는 새로운 Chunk 처리 모델을 도입하면서 Spring Framework Retry를 사용합니다.

따라서 기존 RetryTemplate과 새로운 RetryTemplate의 차이를 구분해야 합니다.

| 구분 | Spring Batch 5.x | Spring Batch 6.x 새로운 Chunk 구현 |
|---|---|---|
| Retry 기반 | Spring Retry | Spring Framework Retry |
| RetryTemplate 패키지 | `org.springframework.retry.support` | `org.springframework.core.retry` |
| RetryPolicy | Spring Retry RetryPolicy | Spring Framework RetryPolicy |
| RetryCallback | 지원 | 새로운 Retryable API 사용 |
| RecoveryCallback | 지원 | 동일한 형태의 API 없음 |
| RetryState | 지원 | 기존 Stateful Retry 구조와 다름 |
| Retry 방식 | Stateful Retry 가능 | Stateless Retry |
| 재시도 트랜잭션 | 롤백 후 재처리 가능 | 같은 Chunk 트랜잭션 내 재시도 가능 |
| BackOff | BackOffPolicy | RetryPolicy 기반 BackOff 설정 |

Spring Batch 5.x에서는 다음과 같이 사용합니다.

```java
import org.springframework.retry.support.RetryTemplate;
```

반면 Spring Framework 7에서는 다음과 같이 사용합니다.

```java
import org.springframework.core.retry.RetryTemplate;
```

클래스 이름은 같지만 패키지와 API가 다릅니다.

---

### Spring Framework 7의 RetryTemplate

Spring Framework 7에서는 RetryPolicy를 Builder 방식으로 생성할 수 있습니다.

예를 들어 다음과 같습니다.

```java
RetryPolicy retryPolicy =
        RetryPolicy.builder()
                .includes(RetryableItemException.class)
                .maxRetries(1)
                .delay(Duration.ofSeconds(2))
                .build();
```

이 설정은 최초 실행 이후 최대 한 번의 추가 재시도를 허용합니다.

즉, 전체 실행 횟수는 최대 두 번입니다.

```text
최초 실행 = 1회

추가 Retry = 1회

총 실행 = 2회
```

기존 Spring Retry의 SimpleRetryPolicy와 비교하면 다음과 같습니다.

| 목적 | Spring Retry | Spring Framework 7 |
|---|---|---|
| 전체 최대 2회 실행 | maxAttempts = 2 | maxRetries = 1 |
| 전체 최대 3회 실행 | maxAttempts = 3 | maxRetries = 2 |
| 전체 최대 4회 실행 | maxAttempts = 4 | maxRetries = 3 |

이 차이는 버전 이전 과정에서 중요합니다.

#### Spring Framework 7에서 사용자 정의 복구 처리

새로운 RetryTemplate은 다음과 같이 사용할 수 있습니다.

```java
RetryPolicy retryPolicy =
        RetryPolicy.builder()
                .includes(RetryableItemException.class)
                .maxRetries(1)
                .delay(Duration.ofSeconds(2))
                .build();

RetryTemplate retryTemplate =
        new RetryTemplate(retryPolicy);
```

그리고 다음과 같이 호출합니다.

```java
Customer customer;

try {

    customer = retryTemplate.invoke(() -> {

        return customerService.process(item);
    });

} catch (RetryableItemException exception) {

    customer = new Customer(
            item,
            "RECOVERED"
    );
}
```

이 예제는 호출자에게 원본 예외가 그대로 전파되는 `invoke()` 형태를 기준으로 합니다.

Spring Framework 7에서는 기존 Spring Retry의 RecoveryCallback과 동일한 형태의 API 대신 호출자 측에서 복구 로직을 구성할 수 있습니다.

재시도 횟수나 오류 처리 방식은 Spring Framework 7의 RetryPolicy와 RetryTemplate API에 맞게 구현해야 합니다.

---

### 구조

#### Stateless Retry의 전체 처리 흐름

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Processor as ItemProcessor
    participant Template as RetryTemplate
    participant Policy as RetryPolicy
    participant Callback as RetryCallback
    participant Recovery as RecoveryCallback
    participant Writer as ItemWriter

    Step->>Processor: process(item1)

    Processor->>Template: execute()

    Template->>Callback: doWithRetry()

    Callback-->>Template: RetryableItemException

    Template->>Policy: canRetry()

    Policy-->>Template: true

    Template->>Template: BackOff 2초

    Template->>Callback: doWithRetry()

    Callback-->>Template: RetryableItemException

    Template->>Policy: canRetry()

    Policy-->>Template: false

    Template->>Recovery: recover()

    Recovery-->>Template: Customer RECOVERED

    Template-->>Processor: Customer

    Processor-->>Step: Customer

    Step->>Writer: write(Chunk)
```

이 구조에서는 RecoveryCallback이 정상적인 Customer를 반환합니다.

따라서 ItemProcessor 밖으로 예외가 전파되지 않습니다.

Step은 해당 데이터를 정상적인 Processor 결과로 취급할 수 있습니다.

---

#### Stateful Retry의 전체 처리 흐름

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Processor as ItemProcessor
    participant Template as RetryTemplate
    participant State as RetryState
    participant Cache as RetryContextCache
    participant Callback as RetryCallback
    participant TX as TransactionManager

    Step->>TX: Chunk 트랜잭션 시작

    Step->>Processor: process(item1)

    Processor->>Template: execute(callback, recovery, state)

    Template->>State: getKey()

    State-->>Template: item1

    Template->>Callback: doWithRetry()

    Callback-->>Template: RetryableItemException

    Template->>Cache: RetryContext 저장

    Template->>State: rollbackFor(exception)

    State-->>Template: true

    Template-->>Processor: 예외 전파

    Processor-->>Step: 예외 전파

    Step->>TX: Rollback

    Note over Step,Cache: 동일 Item을 다시 제출하는 외부 구조가 필요함
```

여기서 중요한 점은 Stateful Retry가 트랜잭션을 직접 관리하지 않는다는 사실입니다.

RetryTemplate은 예외를 전파할 수 있습니다.

실제 Rollback은 트랜잭션 관리자가 수행합니다.

그리고 동일한 Item이 다시 제출되면 RetryContextCache를 통해 이전 상태를 이어갈 수 있습니다.

---

### 실무에서의 활용

#### 1. RecoveryCallback에서 비즈니스 실패를 성공으로 위장하지 말자

RecoveryCallback에서 정상적인 객체를 반환하면 Spring Batch는 해당 Item을 정상 처리된 결과로 취급할 수 있습니다.

하지만 실제 비즈니스 작업이 성공한 것은 아닐 수 있습니다.

예를 들어 결제 요청이 모두 실패했는데 다음과 같이 처리하면 위험합니다.

```java
return new PaymentResult(
        paymentId,
        "SUCCESS"
);
```

실제 결제는 완료되지 않았지만 성공 상태로 저장될 수 있기 때문입니다.

따라서 복구 결과는 실제 상태를 표현해야 합니다.

```java
return new PaymentResult(
        paymentId,
        "PENDING_RECONCILIATION"
);
```

이렇게 하면 후속 대사나 상태 확인 대상으로 관리할 수 있습니다.

#### 2. RecoveryCallback에서 실패 이력을 남기자

재시도가 모두 소진된 경우에는 다음 정보를 남기는 것이 좋습니다.

```text
원본 Item ID

최종 예외 유형

Retry Count

최종 실패 시각

복구 결과

후속 재처리 필요 여부
```

이러한 정보를 통해 운영 환경에서 재시도 실패 원인을 추적할 수 있습니다.

#### 3. RetryTemplate은 필요한 작업에만 적용하자

ItemProcessor 전체를 Retry하는 대신 외부 API 호출처럼 실패 가능성이 높은 일부 작업에만 적용하는 것이 유리할 수 있습니다.

이렇게 하면 불필요한 검증이나 데이터 변환을 반복하지 않을 수 있습니다.

#### 4. RetryState의 Key는 안정적으로 생성하자

Stateful Retry에서는 동일한 작업을 식별할 수 있어야 합니다.

따라서 새로운 UUID를 매번 생성하기보다 주문 ID, 결제 ID, 고객 ID와 같은 안정적인 식별자를 사용하는 것이 좋습니다.

#### 5. RetryState를 사용한다고 무조건 Rollback되는 것은 아니다

RetryState는 Rollback이 필요한 예외인지를 판단하는 정보를 제공합니다.

하지만 실제 트랜잭션 Rollback은 외부 트랜잭션 관리자에 의해 수행됩니다.

따라서 트랜잭션이 없는 환경에서 RetryState만 사용한다고 데이터베이스 변경 사항이 자동으로 되돌려지는 것은 아닙니다.

#### 6. Stateless Retry와 Stateful Retry를 상황에 맞게 선택하자

외부 API 조회처럼 실패 후 같은 작업을 즉시 재시도해도 안전하다면 Stateless Retry가 적합할 수 있습니다.

반면 실패한 트랜잭션을 종료한 후 새로운 트랜잭션에서 동일한 작업을 다시 실행해야 한다면 Stateful Retry가 필요할 수 있습니다.

다만 Spring Batch 6.x의 새로운 Chunk 처리 모델에서는 기존 Stateful Retry를 동일하게 사용하지 않으므로 버전에 맞는 구조를 선택해야 합니다.

#### 7. BackOff와 전체 처리 시간을 함께 고려하자

재시도 간격이 증가하면 전체 Job 실행 시간도 증가합니다.

예를 들어 1,000건의 데이터가 각각 두 번 실패하고 재시도 전 2초씩 대기한다면 BackOff만으로 상당한 시간이 필요할 수 있습니다.

따라서 재시도 대상 데이터의 수와 예상 장애 빈도를 고려해야 합니다.

#### 8. 외부 API 호출에는 멱등성을 확보하자

외부 API가 실제로 요청을 처리했지만 응답을 반환하지 못한 경우가 있습니다.

이때 Retry를 수행하면 같은 요청이 다시 전달될 수 있습니다.

따라서 결제, 포인트 지급, 쿠폰 발급처럼 중복 처리에 민감한 작업에서는 멱등성 키와 처리 상태 조회 기능을 함께 고려해야 합니다.

#### 9. 중첩 Retry를 무분별하게 구성하지 말자

Spring Batch Step에 Retry를 설정하고, ItemProcessor 내부에서도 RetryTemplate을 사용하면 두 개의 재시도 계층이 존재할 수 있습니다.

이 경우 예상보다 많은 작업이 실행될 수 있습니다.

따라서 어느 계층에서 재시도와 복구를 담당할지 명확하게 결정해야 합니다.

#### 10. Retry 횟수와 복구 결과를 구분해서 모니터링하자

Retry 횟수가 증가하는 것과 RecoveryCallback이 실행되는 것은 서로 다른 의미입니다.

따라서 다음 지표를 구분해서 수집하는 것이 좋습니다.

| 지표 | 의미 |
|---|---|
| Retry Attempt | 재시도 실행 횟수 |
| Retry Success | 재시도 이후 정상 성공 |
| Retry Exhausted | 재시도 기회 소진 |
| Recovery Success | 복구 로직 정상 완료 |
| Recovery Failure | 복구 로직에서도 실패 |

이러한 지표를 통해 실제 장애 상황을 더 정확하게 파악할 수 있습니다.

#### 11. RecoveryCallback의 트랜잭션 경계를 확인하자

RecoveryCallback에서 데이터베이스에 복구 정보를 저장한다면 현재 어떤 트랜잭션에서 실행되는지 확인해야 합니다.

특히 외부 트랜잭션이 이미 Rollback-only 상태라면 RecoveryCallback에서 정상적으로 데이터를 저장하더라도 최종적으로 커밋되지 않을 수 있습니다.

따라서 복구 작업을 어떤 트랜잭션에서 수행할지 명확하게 설계해야 합니다.

#### 12. 단위 테스트에서 Retry와 Recovery를 각각 검증하자

RetryTemplate을 사용할 때는 정상 처리뿐 아니라 다음 상황을 테스트해야 합니다.

| 테스트 상황 | 검증 내용 |
|---|---|
| 최초 실행 성공 | Retry 없이 정상 반환 |
| 한 번 실패 후 성공 | Retry 동작 확인 |
| 모든 재시도 실패 | RecoveryCallback 실행 |
| Retry 대상이 아닌 예외 | 추가 재시도 여부 확인 |
| Stateful Retry | 예외 전파 여부 확인 |
| BackOff 설정 | 재시도 사이의 대기 정책 확인 |
| RecoveryCallback 실패 | 예외 처리 결과 확인 |

특히 RecoveryCallback이 반환한 대체 결과를 실제 비즈니스에서 사용할 수 있는지 검증하는 것이 중요합니다.

---

### 정리

Spring Batch의 Retry 기능은 Step의 Fault Tolerance API를 통해 간단하게 구성할 수 있습니다.

```java
.faultTolerant()
.retry(RetryableItemException.class)
.retryLimit(2)
```

하지만 재시도가 모두 실패한 후 사용자 정의 복구 로직을 실행해야 하는 경우에는 RetryTemplate을 직접 사용할 수 있습니다.

RetryTemplate은 RetryCallback, RetryPolicy, RecoveryCallback 등의 구성 요소를 이용하여 재시도와 복구 작업을 제어합니다.

RetryCallback은 실제로 재시도할 작업을 정의합니다.

RetryPolicy는 재시도 대상 예외와 최대 실행 횟수를 결정합니다.

BackOffPolicy는 재시도 사이의 대기 시간을 조절합니다.

RecoveryCallback은 모든 재시도가 실패했을 때 후속 복구 로직을 실행합니다.

이번 예제에서는 item1과 item2에서 예외를 발생시키도록 구현했습니다.

SimpleRetryPolicy는 최초 실행을 포함하여 최대 두 번 실행하도록 설정했습니다.

따라서 item1과 item2는 각각 두 번의 실행을 시도합니다.

두 번 모두 실패하면 RecoveryCallback이 호출됩니다.

RecoveryCallback은 새로운 Customer 객체를 생성하고 status를 RECOVERED로 설정합니다.

이렇게 생성한 Customer 객체는 ItemProcessor의 반환값으로 전달됩니다.

따라서 Spring Batch는 해당 데이터를 Skip하지 않고 Writer에 전달할 수 있습니다.

결과적으로 전체 10건의 데이터가 Writer에 전달되며, 두 건은 복구 상태로 구분됩니다.

또한 RetryTemplate은 RetryState의 유무에 따라 동작 방식이 달라집니다.

RetryState를 전달하지 않으면 Stateless Retry로 실행됩니다.

이 경우 같은 execute() 호출 안에서 여러 번 재시도하고, 기회를 모두 사용하면 RecoveryCallback을 실행할 수 있습니다.

반면 RetryState를 전달하면 Stateful Retry를 구성할 수 있습니다.

Stateful Retry는 Key를 이용하여 동일한 작업을 식별하고 RetryContextCache에 재시도 상태를 보관합니다.

또한 Rollback Classifier 설정에 따라 예외를 호출자에게 즉시 전파할 수 있습니다.

이러한 구조는 트랜잭션을 롤백한 후 동일한 작업을 다시 제출해야 하는 환경에서 사용합니다.

다만 RetryState 자체가 트랜잭션을 직접 롤백하는 것은 아닙니다.

실제 Rollback은 외부 트랜잭션 관리자에 의해 수행됩니다.

마지막으로 Spring Batch 5.x와 6.x의 Retry 구현 차이를 이해해야 합니다.

Spring Batch 5.x의 기존 Fault Tolerance는 Spring Retry 기반의 Stateful Retry를 사용합니다.

반면 Spring Batch 6.x의 새로운 Chunk 처리 모델은 Spring Framework Retry를 사용하며 Stateless Retry 방식으로 동작합니다.

따라서 두 버전에서는 RetryTemplate의 패키지와 API뿐 아니라 재시도 횟수 및 트랜잭션 처리 방식도 달라집니다.

결국 RetryTemplate을 직접 사용할 때 가장 중요한 것은 **재시도 대상 작업과 실패 이후의 복구 정책을 명확하게 분리하고, 트랜잭션과 데이터 정합성을 고려하여 안전한 대체 결과를 생성하는 것**입니다.

#### 한 줄 요약

**RetryTemplate은 RetryCallback과 RetryPolicy를 통해 실패한 작업을 재시도하고, 모든 재시도가 실패하면 RecoveryCallback으로 사용자 정의 복구 로직을 실행할 수 있는 구현체로, RetryState의 유무에 따라 Stateless Retry와 Stateful Retry의 예외 전파 및 상태 관리 방식이 달라진다.**

## Skip & Retry 아키텍처


### Spring Batch Skip & Retry Architecture의 내부 구조와 Reader·Processor·Writer별 장애 처리 흐름

Spring Batch는 대량의 데이터를 안정적으로 처리하기 위해 Chunk 기반 처리 모델을 제공합니다.

Chunk 기반 처리에서는 ItemReader가 데이터를 읽고, ItemProcessor가 데이터를 가공한 다음, ItemWriter가 최종 결과를 저장합니다.

일반적인 실행 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Job 실행"] --> B["Step 실행"]
    B --> C["ItemReader"]
    C --> D["ItemProcessor"]
    D --> E["ItemWriter"]
    E --> F["Chunk Commit"]
    F --> G{"처리할 데이터 존재?"}
    G -->|"예"| C
    G -->|"아니요"| H["Step 종료"]
```

데이터가 정상적이라면 이러한 구조만으로 충분합니다.

하지만 실제 운영 환경에서는 다양한 오류가 발생할 수 있습니다.

예를 들어 고객 데이터 10만 건을 처리하는 과정에서 특정 데이터의 형식이 잘못되었거나, 데이터베이스에 일시적인 장애가 발생할 수 있습니다.

이러한 오류가 발생할 때마다 전체 Step을 실패시키는 것은 비효율적일 수 있습니다.

반면 모든 오류를 무시하고 작업을 계속하는 것도 위험합니다.

따라서 Spring Batch는 오류 유형과 발생 위치에 따라 서로 다른 처리 정책을 적용할 수 있도록 **Fault Tolerance(내결함성)** 기능을 제공합니다.

대표적인 기능이 Skip과 Retry입니다.

**Skip은 처리할 수 없는 Item을 건너뛰는 기능이고, Retry는 실패한 작업을 다시 실행하는 기능입니다.**

그런데 두 기능은 ItemReader, ItemProcessor, ItemWriter에서 동일하게 동작하지 않습니다.

이유는 각 구성 요소의 역할과 처리 단위가 다르기 때문입니다.

ItemReader는 데이터를 한 건씩 읽습니다.

ItemProcessor는 전달받은 Item을 한 건씩 가공합니다.

반면 ItemWriter는 여러 Item이 포함된 Chunk를 전달받아 처리합니다.

따라서 같은 예외가 발생하더라도 어느 단계에서 발생했는지에 따라 복구 과정이 달라집니다.

이번에는 Spring Batch의 Skip과 Retry가 실제 내부에서 어떤 과정을 거쳐 실행되는지 살펴보겠습니다.

---

### 개념

#### Skip과 Retry의 역할

Skip과 Retry는 모두 Spring Batch의 내결함성 기능이지만, 해결하려는 문제가 다릅니다.

| 구분 | Skip | Retry |
|---|---|---|
| 목적 | 오류가 발생한 데이터 제외 | 실패한 작업 재실행 |
| 주요 판단 기준 | SkipPolicy | RetryPolicy |
| 제한 설정 | skipLimit | retryLimit |
| 처리 대상 | 제외 가능한 Item | 재시도 가능한 작업 |
| 정상 종료 조건 | 오류 데이터가 허용 범위 내에서 제외됨 | 재시도 중 작업 성공 |
| 한계 | 데이터 누락 가능성 | 중복 실행 및 처리 시간 증가 |
| 대표 사례 | 잘못된 데이터 형식 | 일시적인 네트워크 오류 |

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
item1
item2
item3
item4
item5
```

item3에서 예외가 발생했습니다.

Skip을 적용하면 다음과 같이 처리할 수 있습니다.

```text
item1 → 정상 처리
item2 → 정상 처리
item3 → Skip
item4 → 정상 처리
item5 → 정상 처리
```

반면 Retry를 적용하면 다음과 같습니다.

```text
item1 → 정상 처리
item2 → 정상 처리
item3 → 첫 번째 실행 실패
item3 → 재시도
item3 → 정상 처리
item4 → 정상 처리
item5 → 정상 처리
```

Skip은 해당 Item을 제외합니다.

Retry는 동일한 Item의 처리를 다시 시도합니다.

따라서 두 기능은 서로 다른 책임을 가지고 있으며 함께 사용할 수도 있습니다.

---

### 왜 Skip과 Retry의 내부 구조를 이해해야 하는가?

#### 같은 예외라도 발생 위치에 따라 복구 과정이 달라지기 때문

다음과 같은 상황을 가정하겠습니다.

```text
Chunk Size = 5

Input Chunk = [1, 2, 3, 4, 5]
```

첫 번째 상황에서는 Reader가 세 번째 데이터를 읽는 과정에서 예외를 발생시킵니다.

```text
read() → 1
read() → 2
read() → Exception
```

이때는 데이터를 정상적으로 반환하지 못했습니다.

따라서 문제가 발생한 Item을 Chunk에 추가할 수 없습니다.

두 번째 상황에서는 Processor가 세 번째 데이터를 처리하다가 예외를 발생시킵니다.

```text
Input Chunk = [1, 2, 3, 4, 5]

process(1) → 성공
process(2) → 성공
process(3) → Exception
```

이 경우에는 이미 데이터 3이 Chunk에 포함되어 있습니다.

따라서 Processor에서 해당 Item을 제외하거나 다시 처리할 수 있습니다.

세 번째 상황에서는 Writer가 데이터를 저장하다가 예외를 발생시킵니다.

```text
write([1, 2, 3, 4, 5])
    │
    ▼
Exception
```

이때 Spring Batch는 Writer의 예외 정보만으로 어느 Item이 실제 실패 원인인지 항상 판단할 수 있는 것은 아닙니다.

따라서 Writer에서는 실패한 Chunk를 다시 검사하는 별도의 복구 작업이 필요합니다.

결국 **Reader, Processor, Writer의 입력 단위와 상태 관리 방식이 다르기 때문에 Skip과 Retry도 서로 다른 방식으로 구현됩니다.**

---

### 주요 특징

#### Spring Batch 버전에 따른 아키텍처 차이

먼저 두 가지 구현 구조를 구분해야 합니다.

Spring Batch 5.x에서는 다음과 같은 클래스들이 Chunk 처리와 Fault Tolerance를 담당합니다.

| 구성 요소 | Spring Batch 5.x 기존 구현 |
|---|---|
| Step 실행 | TaskletStep |
| Step 반복 처리 | RepeatTemplate |
| Chunk 처리 | ChunkOrientedTasklet |
| 기본 Chunk 데이터 제공 | SimpleChunkProvider |
| Fault Tolerance Reader 처리 | FaultTolerantChunkProvider |
| 기본 Chunk 데이터 가공 및 저장 | SimpleChunkProcessor |
| Fault Tolerance Processor/Writer 처리 | FaultTolerantChunkProcessor |
| 재시도 | Spring Retry의 RetryTemplate |
| 재시도 상태 관리 | RetryContext, RetryState, RetryContextCache |
| Skip 정책 | SkipPolicy |
| Retry 정책 | RetryPolicy |

이 구조에서는 RepeatTemplate과 RetryTemplate이 중요한 역할을 합니다.

반면 Spring Batch 6.x에서는 새로운 `ChunkOrientedStep`이 도입되었습니다.

새로운 구현은 기존 ChunkOrientedTasklet 중심의 구조를 대체하기 위한 것입니다.

또한 Spring Framework의 Retry 기능을 이용하면서 재시도 방식에도 변화가 생겼습니다.

| 구분 | Spring Batch 5.x 기존 구현 | Spring Batch 6.x 새로운 구현 |
|---|---|---|
| 핵심 Chunk 구현 | ChunkOrientedTasklet | ChunkOrientedStep |
| Fault Tolerance 처리 | Provider와 Processor 확장 | ChunkOrientedStep 중심 |
| Retry 기반 | Spring Retry | Spring Framework Retry |
| Retry 상태 | Stateful Retry | Stateless Retry |
| Processor 재시도 | 트랜잭션 롤백 후 재처리 가능 | 실패한 호출 위치에서 재시도 |
| Writer 재시도 | Chunk 롤백 후 재처리 가능 | 동일 Chunk 트랜잭션 안에서 재시도 가능 |
| Reader Retry | 기존 구조에서 일반적인 Step Retry 대상으로 사용하지 않음 | 지원 |
| Writer Skip | 실패 Chunk 복구 처리 | Chunk Scanning |

Spring Batch 6.x에서도 기존 Chunk 처리 API가 남아 있는 버전이 있으므로, 정확한 동작은 **라이브러리 버전뿐 아니라 실제 사용하는 Step Builder와 구현체**를 기준으로 판단해야 합니다.

이제 먼저 기존 Spring Batch 5.x 구조를 살펴보고, 이후 새로운 구현과 비교하겠습니다.

---

### ItemReader의 Skip Architecture

#### ItemReader의 기본 역할

ItemReader는 데이터를 한 건씩 읽어 반환합니다.

다음과 같은 Reader가 있다고 가정하겠습니다.

```java
public class CustomerItemReader implements ItemReader<Customer> {

    @Override
    public Customer read() throws Exception {

        return customerRepository.findNextCustomer();
    }
}
```

Spring Batch는 Reader를 반복적으로 호출하여 Chunk를 구성합니다.

예를 들어 Chunk Size가 5라면 다음과 같이 동작합니다.

```text
read() → customer1
read() → customer2
read() → customer3
read() → customer4
read() → customer5
```

이렇게 읽은 데이터는 하나의 Chunk에 담깁니다.

```text
Chunk<Customer>

[
    customer1,
    customer2,
    customer3,
    customer4,
    customer5
]
```

일반적인 Reader에서는 데이터가 더 이상 존재하지 않으면 null을 반환합니다.

```java
return null;
```

Spring Batch는 이 반환값을 통해 입력 데이터의 종료 여부를 판단합니다.

---

#### Spring Batch 5.x의 Reader 내부 구조

기존 Spring Batch의 Reader 처리 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["TaskletStep"] --> B["RepeatTemplate"]
    B --> C["ChunkOrientedTasklet"]
    C --> D["FaultTolerantChunkProvider"]

    D --> E["SimpleChunkProvider 기반 읽기"]
    E --> F["RepeatTemplate"]
    F --> G["ItemReader.read()"]

    G --> H{"예외 발생?"}

    H -->|"아니요"| I["Item을 Chunk에 추가"]
    I --> J{"Chunk 완료?"}

    J -->|"아니요"| F
    J -->|"예"| K["Chunk 반환"]

    H -->|"예"| L["SkipPolicy 확인"]

    L --> M{"Skip 가능?"}

    M -->|"예"| N["Read Skip 처리"]
    N --> F

    M -->|"아니요"| O["예외 전파"]
    O --> P["Step 실패"]
```

이 구조에서 중요한 클래스는 `FaultTolerantChunkProvider`입니다.

`FaultTolerantChunkProvider`는 `SimpleChunkProvider`를 확장한 구현체입니다.

기본적인 데이터 읽기 기능에 오류 처리 정책을 추가합니다.

```mermaid
classDiagram
    class SimpleChunkProvider {
        +provide()
        +read()
    }

    class FaultTolerantChunkProvider {
        +read()
        +setSkipPolicy()
        +setRollbackClassifier()
    }

    SimpleChunkProvider <|-- FaultTolerantChunkProvider
```

정상적인 데이터라면 ItemReader가 반환한 Item을 Chunk에 추가합니다.

반면 예외가 발생하면 SkipPolicy를 이용해 해당 오류를 건너뛸 수 있는지 판단합니다.

Spring Batch 5.2의 공식 API에서도 `FaultTolerantChunkProvider`가 SimpleChunkProvider를 확장하고, Reader의 Skip 정책을 처리하도록 구성되어 있음을 확인할 수 있습니다.

---

### Reader에서 Skip이 발생하는 과정

다음과 같은 데이터를 읽는다고 가정하겠습니다.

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
```

Chunk Size는 5입니다.

그런데 네 번째 데이터를 읽는 과정에서 예외가 발생하도록 구성하겠습니다.

```java
public class NumberItemReader implements ItemReader<Integer> {

    private int index = 0;

    @Override
    public Integer read() {

        int current = ++index;

        if (current > 10) {
            return null;
        }

        if (current == 4) {

            throw new InvalidRecordException(
                    "4번 데이터 오류"
            );
        }

        return current;
    }
}
```

이 Reader는 다음과 같이 동작합니다.

```text
read() → 1

read() → 2

read() → 3

read() → Exception

read() → 5

read() → 6
```

네 번째 호출에서 예외가 발생합니다.

이때 다음과 같은 Skip 설정이 존재한다고 가정하겠습니다.

```java
.faultTolerant()
.skip(InvalidRecordException.class)
.skipLimit(1)
```

Spring Batch는 예외 유형과 Skip Limit을 확인합니다.

해당 예외가 Skip 가능한 유형이고 제한을 초과하지 않았다면 Read Skip으로 처리합니다.

이후 Reader를 다시 호출합니다.

이번 예제에서는 예외가 발생하기 전에 내부 index가 증가했기 때문에 다음 호출에서 5를 반환합니다.

따라서 첫 번째 Chunk에는 다음 데이터가 포함될 수 있습니다.

```text
Chunk Size = 5

Input Chunk = [1, 2, 3, 5, 6]
```

여기서 중요한 사실이 있습니다.

**Reader에서 한 건이 Skip되었다고 해서 반드시 해당 Chunk의 Item 수가 하나 줄어드는 것은 아닙니다.**

Reader는 설정된 Chunk Size만큼 정상적인 데이터를 수집하려고 계속 읽을 수 있습니다.

따라서 오류가 발생한 데이터를 제외하더라도 이후 데이터가 충분하다면 Chunk Size를 채울 수 있습니다.

반면 입력 데이터가 종료되었다면 Chunk Size보다 적은 데이터가 포함될 수 있습니다.

---

### Reader Skip에서 주의해야 할 점

앞선 예제에서는 네 번째 데이터에서 예외가 발생한 후 다음 호출에서 다섯 번째 데이터를 읽었습니다.

하지만 이러한 동작이 모든 Reader에서 보장되는 것은 아닙니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
@Override
public Customer read() {

    Customer customer = repository.findNext();

    validate(customer);

    return customer;
}
```

repository.findNext()가 내부 조회 위치를 이미 이동시킨 다음 validate()에서 예외가 발생했다면, 다음 read() 호출에서 다른 데이터가 반환될 수 있습니다.

반면 내부 위치가 이동하지 않았다면 같은 데이터에서 다시 예외가 발생할 수 있습니다.

따라서 Reader의 Skip이나 Retry를 설계할 때는 다음 세 가지를 구분해야 합니다.

| 상황 | 다음 read() 결과 |
|---|---|
| 예외 발생 전에 읽기 위치가 이동함 | 다음 데이터가 반환될 수 있음 |
| 예외가 발생해도 읽기 위치를 유지함 | 동일 데이터에 다시 접근할 수 있음 |
| Reader 상태가 손상됨 | 재호출 자체가 실패할 수 있음 |

특히 **SkipPolicy는 Reader의 내부 커서를 직접 이동시키는 기능이 아닙니다.**

Skip은 예외를 허용하고 처리를 이어가도록 결정할 뿐입니다.

실제 데이터 위치는 Reader 구현체가 관리합니다.

Spring Batch 공식 문서도 Reader의 재시도 결과가 Reader 자체의 상태 관리 방식에 따라 달라진다는 점을 명시합니다.

---

### ItemReader의 Retry 지원 여부

이 부분은 Spring Batch 버전을 구분해서 이해해야 합니다.

기존 Spring Batch 5.x의 FaultTolerantChunkProvider 중심 구조에서는 Reader의 Skip 처리가 핵심이었습니다.

기존 Stateful Retry는 주로 Processor와 Writer의 재시도를 관리하는 데 사용되었습니다.

하지만 Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Reader의 Retry도 지원합니다.

다음과 같이 설정할 수 있습니다.

```java
return new StepBuilder("step", jobRepository)
        .<Customer, Customer>chunk(10)
        .transactionManager(transactionManager)
        .reader(reader)
        .processor(processor)
        .writer(writer)
        .faultTolerant()
        .retry(TransientReadException.class)
        .retryLimit(2)
        .build();
```

새로운 Chunk 처리 모델에서는 Reader에서 예외가 발생하면 설정된 RetryPolicy에 따라 read()를 다시 호출할 수 있습니다.

하지만 이때도 Reader의 내부 위치가 중요합니다.

예를 들어 네트워크 오류로 데이터 조회 자체가 실패한 경우에는 Retry가 효과적일 수 있습니다.

반면 데이터가 이미 소비된 상태에서 예외가 발생했다면 다음 read()가 원래 데이터를 다시 반환하지 않을 수 있습니다.

따라서 최신 Spring Batch에서 Reader Retry를 지원한다고 해서 모든 Reader가 안전하게 재시도할 수 있는 것은 아닙니다.

---

### ItemProcessor의 Skip & Retry Architecture

#### ItemProcessor의 기본 역할

ItemProcessor는 Reader가 전달한 데이터를 가공하거나 검증합니다.

대표적인 메서드는 다음과 같습니다.

```java
O process(I item) throws Exception;
```

Input과 Output 타입은 서로 다를 수 있습니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
public class CustomerItemProcessor
        implements ItemProcessor<Customer, CustomerDto> {

    @Override
    public CustomerDto process(Customer customer) {

        return new CustomerDto(
                customer.getId(),
                customer.getName()
        );
    }
}
```

ItemProcessor는 한 번의 process() 호출에서 하나의 Item을 처리합니다.

따라서 특정 Item에서 예외가 발생하면 어떤 Item의 처리에 실패했는지 식별하기가 상대적으로 쉽습니다.

---

### Spring Batch 5.x의 Processor 내부 구조

기존 Spring Batch에서는 `FaultTolerantChunkProcessor`가 Processor와 Writer의 Fault Tolerance를 담당합니다.

`FaultTolerantChunkProcessor`는 `SimpleChunkProcessor`를 확장한 구현체입니다.

```mermaid
classDiagram
    class SimpleChunkProcessor {
        +process()
        +transform()
        +write()
    }

    class FaultTolerantChunkProcessor {
        +transform()
        +write()
        +setProcessSkipPolicy()
        +setWriteSkipPolicy()
        +setRollbackClassifier()
    }

    SimpleChunkProcessor <|-- FaultTolerantChunkProcessor
```

여기서 주목할 부분은 `transform()`과 `write()`입니다.

Processor의 처리와 Writer의 처리는 서로 다른 메서드로 나뉘며, 각 과정에서 발생하는 예외에 대해 서로 다른 정책을 적용할 수 있습니다.

기존 구현에서는 Spring Retry 기반의 재시도 기능을 활용하여 Processor를 다시 실행합니다.

Spring Batch 5.2 API에서도 `FaultTolerantChunkProcessor`가 Processor와 Writer의 Fault Tolerance 기능을 제공하는 구현체로 설명됩니다.

---

### Processor의 Retry 실행 흐름

다음 Chunk를 가정하겠습니다.

```text
Input Chunk

[0, 1, 2, 3, 4]
```

Processor는 데이터를 순서대로 처리합니다.

```text
process(0) → 성공

process(1) → 성공

process(2) → 예외 발생
```

이때 Retry가 설정되어 있다고 가정하겠습니다.

```java
.retry(RetryableItemException.class)
.retryLimit(2)
```

Spring Batch 5.x의 기존 Chunk 구현에서 `retryLimit(2)`는 최초 실행을 포함한 최대 두 번의 시도를 의미합니다.

Processor에서 예외가 발생하면 재시도 가능 여부를 확인합니다.

```mermaid
flowchart TD
    A["FaultTolerantChunkProcessor"] --> B["ItemProcessor.process(item)"]

    B --> C{"예외 발생?"}

    C -->|"아니요"| D["다음 Item 처리"]

    C -->|"예"| E["RetryPolicy 확인"]

    E --> F{"재시도 가능?"}

    F -->|"예"| G["Retry 상태 기록"]
    G --> H["기존 Stateful Retry 처리"]
    H --> I["트랜잭션 Rollback"]
    I --> J["Chunk 재처리"]
    J --> B

    F -->|"아니요"| K["Recovery 경로"]
    K --> L["SkipPolicy 확인"]
```

여기서 중요한 부분은 예외 발생 이후의 재처리 범위입니다.

기존 Stateful Retry에서는 예외를 외부로 전파하여 Chunk 트랜잭션을 롤백하고, 다음 트랜잭션에서 같은 Chunk를 다시 처리할 수 있습니다.

이때 앞서 정상 처리한 Item의 Processor도 다시 호출될 수 있습니다.

예를 들어 다음과 같은 흐름입니다.

```text
첫 번째 실행

process(0) → 성공
process(1) → 성공
process(2) → 실패
```

롤백 이후 다음과 같이 다시 실행될 수 있습니다.

```text
두 번째 실행

process(0) → 성공
process(1) → 성공
process(2) → 실패
```

중요한 점은 **ItemReader가 반드시 0부터 다시 읽는다는 의미가 아니라는 사실**입니다.

일반적인 비트랜잭션 Reader에서는 이미 읽어 둔 Chunk를 보관하고 재사용할 수 있습니다.

즉, Reader의 데이터 조회와 Processor의 재실행은 서로 다른 개념입니다.

---

### Processor Retry에서 RetryContext의 역할

Stateful Retry에서는 동일한 Item이 여러 번 처리되더라도 이전 재시도 상태를 유지할 수 있어야 합니다.

이를 위해 RetryContext, RetryState, RetryContextCache를 사용합니다.

예를 들어 다음과 같은 상황입니다.

```text
item2

첫 번째 실행 → 실패
```

이때 RetryContext에 실패 상태가 기록됩니다.

```text
RetryState Key = item2

RetryContext
    retryCount = 1
    lastThrowable = RetryableItemException
```

Chunk 트랜잭션이 롤백되어 다시 처리되더라도 해당 Item의 Key를 이용하여 이전 RetryContext를 조회할 수 있습니다.

```text
item2 재처리

RetryState Key = item2

기존 RetryContext 조회

retryCount = 1
```

이러한 구조를 통해 Spring Batch는 동일한 Item이 이미 실패한 이력이 있다는 사실을 확인할 수 있습니다.

다른 Item은 별도의 재시도 상태를 가질 수 있습니다.

```text
item0 → Retry Count 0

item1 → Retry Count 0

item2 → Retry Count 1

item3 → 아직 처리하지 않음
```

따라서 Retry Limit은 Step 전체의 단일 실패 횟수로 관리되는 것이 아니라 해당 재시도 작업의 상태를 기준으로 판단합니다.

---

### Processor에서 Retry Limit을 초과한 경우

이번에는 item2가 두 번 모두 실패했다고 가정하겠습니다.

```text
item2

1차 실행 → 실패

2차 실행 → 실패

Retry Limit 소진
```

이제 더 이상 RetryCallback을 실행할 수 없습니다.

기존 Spring Retry의 RetryTemplate은 재시도 소진에 대한 후속 처리 경로로 진행합니다.

Spring Batch의 기존 FaultTolerantChunkProcessor에서는 이 과정에서 SkipPolicy를 확인할 수 있습니다.

```mermaid
flowchart TD
    A["ItemProcessor 예외"] --> B["RetryPolicy 확인"]

    B --> C{"Retry 가능?"}

    C -->|"예"| D["Item 재시도"]
    D --> A

    C -->|"아니요"| E["RecoveryCallback"]

    E --> F["SkipPolicy.shouldSkip()"]

    F --> G{"Skip 가능?"}

    G -->|"예"| H["해당 Item 제외"]

    H --> I["다음 Item 처리"]

    G -->|"아니요"| J["예외 전파"]
    J --> K["Step 실패"]
```

여기서 SkipPolicy가 true를 반환하면 해당 Item을 최종 처리 대상에서 제외할 수 있습니다.

반면 Skip 대상이 아니거나 Skip Limit을 초과했다면 예외가 전파되어 Step이 실패할 수 있습니다.

---

### Processor에서 Skip된 Item은 어떻게 처리되는가?

다음과 같은 Chunk를 생각해 보겠습니다.

```text
[0, 1, 2, 3, 4]
```

item2를 처리할 때 계속 예외가 발생합니다.

Retry를 모두 소진한 후 Skip이 허용되었다고 가정하겠습니다.

이 경우 item2는 이후의 처리 대상에서 제외됩니다.

```text
[0, 1, 3, 4]
```

그리고 다음 Item을 처리합니다.

```text
process(3)
```

여기서 item3도 예외를 발생시킨다고 가정하겠습니다.

item3 역시 Retry를 모두 소진한 후 Skip할 수 있습니다.

결과적으로 다음 데이터가 남습니다.

```text
[0, 1, 4]
```

이 데이터가 최종적으로 Writer에 전달됩니다.

```text
ItemWriter.write()

[0, 1, 4]
```

이러한 방식으로 Retry를 모두 소진한 Item을 Skip하여 전체 Step을 계속 진행할 수 있습니다.

다만 **Skip이 허용되었다는 사실과 트랜잭션이 정상적으로 Commit되었다는 사실은 구분해야 합니다.**

이후 Writer에서 오류가 발생하거나 다른 예외가 발생한다면 해당 Chunk가 롤백될 수 있습니다.

---

### Spring Batch 6.x에서 Processor Retry는 어떻게 달라졌는가?

Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Stateless Retry를 사용합니다.

이 방식에서는 실패한 Processor 호출을 현재 위치에서 다시 실행할 수 있습니다.

예를 들어 다음과 같습니다.

```text
process(0) → 성공

process(1) → 성공

process(2) → 실패

process(2) → 재시도

process(2) → 성공

process(3) → 성공
```

Processor가 실패하더라도 모든 경우에 Chunk의 첫 번째 Item부터 다시 처리하지 않습니다.

동일한 Chunk 트랜잭션 안에서 실패한 Processor 호출을 재시도할 수 있기 때문입니다.

이 차이는 매우 중요합니다.

| 상황 | 기존 Stateful Retry | 새로운 Stateless Retry |
|---|---|---|
| Processor 예외 | Chunk 롤백 및 재처리 가능 | 실패한 호출 위치에서 재시도 |
| 정상 처리한 앞선 Item | 재처리될 수 있음 | 일반적인 Retry에서는 다시 호출할 필요 없음 |
| Retry 상태 | Key 기반 상태 유지 | 현재 호출의 재시도 상태 |
| 트랜잭션 | 재시도 사이 Rollback 가능 | 같은 Chunk 트랜잭션에서 재시도 가능 |

다만 새로운 구현에서도 Writer 오류로 Chunk Scanning이 발생하면 Processor가 다시 호출될 수 있습니다.

따라서 **Spring Batch 6.x에서도 Processor가 항상 한 번만 실행된다고 가정해서는 안 됩니다.**

---

### ItemWriter의 Skip & Retry Architecture

#### ItemWriter의 기본 역할

ItemWriter는 Processor가 반환한 결과를 저장합니다.

일반적으로 하나의 Chunk를 전달받아 처리합니다.

Spring Batch 5.x와 6.x의 ItemWriter는 모두 Chunk 기반 데이터를 처리하지만, 사용하는 내부 패키지와 구현 방식에는 차이가 있습니다.

예를 들어 다음과 같은 데이터가 전달되었다고 가정하겠습니다.

```text
Output Chunk

[
    item1,
    item2,
    item3,
    item4,
    item5
]
```

Writer는 이 데이터를 저장합니다.

```java
@Override
public void write(Chunk<? extends Customer> chunk) {

    for (Customer customer : chunk) {

        customerRepository.save(customer);
    }
}
```

그런데 item3을 저장하는 과정에서 예외가 발생한다면 어떻게 될까요?

```text
item1 → 저장 성공

item2 → 저장 성공

item3 → 예외 발생

item4 → 처리되지 않음

item5 → 처리되지 않음
```

이 경우 Writer가 여러 Item을 저장하는 도중 예외가 발생했습니다.

따라서 Processor보다 복구 과정이 복잡해집니다.

---

### Writer에서 Retry가 발생하는 과정

먼저 Writer에 Retry를 적용한 상황을 살펴보겠습니다.

```java
.faultTolerant()
.retry(TransientWriteException.class)
.retryLimit(2)
```

Writer가 Chunk를 저장하다가 예외를 발생시켰습니다.

이때 RetryPolicy가 해당 예외를 재시도할 수 있다고 판단하면 Writer를 다시 실행합니다.

```mermaid
flowchart TD
    A["ItemWriter.write(Chunk)"] --> B{"예외 발생?"}

    B -->|"아니요"| C["Chunk 처리 완료"]

    B -->|"예"| D["RetryPolicy 확인"]

    D --> E{"Retry 가능?"}

    E -->|"예"| F["ItemWriter 재실행"]
    F --> A

    E -->|"아니요"| G["SkipPolicy 확인"]

    G --> H{"Skip 가능?"}

    H -->|"예"| I["Chunk 복구 처리"]
    H -->|"아니요"| J["Step 실패"]
```

여기서 중요한 차이가 있습니다.

Processor는 Item 하나를 전달받습니다.

반면 Writer는 Chunk 전체를 전달받습니다.

따라서 Writer의 Retry는 기본적으로 실패한 Writer 호출을 다시 실행하는 것이며, 해당 호출에 전달된 Chunk가 재시도 대상이 됩니다.

Spring Batch 6.x의 새로운 Chunk 처리 모델에서는 Writer의 Retry Limit도 개별 Item이 아니라 Writer에 전달된 Chunk 단위로 관리됩니다.

---

### Writer에서 Skip이 복잡한 이유

Processor에서는 다음과 같이 Item 하나씩 처리합니다.

```text
process(item1)

process(item2)

process(item3)
```

따라서 item2에서 예외가 발생하면 실패한 Item을 알 수 있습니다.

하지만 Writer에서는 다음과 같이 호출됩니다.

```text
write([item1, item2, item3])
```

이 경우 예외가 발생했다는 사실만으로 어떤 Item이 실패했는지 항상 판단할 수 있는 것은 아닙니다.

예를 들어 다음과 같은 Writer를 생각해 보겠습니다.

```java
@Override
public void write(Chunk<? extends Integer> chunk) {

    for (Integer item : chunk) {

        jdbcTemplate.update(
                "INSERT INTO processed_items(value) VALUES (?)",
                item
        );
    }
}
```

중간에 데이터베이스 제약 조건 오류가 발생했다고 가정하겠습니다.

Writer는 하나의 Chunk를 전달받았지만 내부에서는 여러 INSERT가 수행될 수 있습니다.

이때 Spring Batch가 예외를 받은 것만으로 실패한 Item을 항상 정확하게 식별할 수는 없습니다.

이 문제를 해결하기 위한 대표적인 방식이 **Chunk Scanning**입니다.

---

### Chunk Scanning이란?

Chunk Scanning은 Writer에서 실패한 Chunk를 다시 처리하면서 문제가 있는 Item을 식별하는 복구 방식입니다.

예를 들어 다음과 같은 Chunk가 있다고 가정하겠습니다.

```text
[1, 2, 3, 4, 5]
```

Writer가 전체 Chunk를 저장하는 과정에서 예외가 발생했습니다.

```text
write([1, 2, 3, 4, 5])

→ Exception
```

해당 예외가 Skip 대상이라면 Spring Batch는 실패한 Chunk 트랜잭션을 롤백하고 복구 작업을 수행할 수 있습니다.

Spring Batch 6.x에서는 Chunk Scanning을 통해 각 Item을 별도의 트랜잭션에서 다시 처리합니다.

```text
write([1]) → 성공 → Commit

write([2]) → 성공 → Commit

write([3]) → 실패 → Rollback → Skip

write([4]) → 성공 → Commit

write([5]) → 성공 → Commit
```

이렇게 하면 문제가 있는 item3만 제외하고 나머지를 저장할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["write([1,2,3,4,5])"] --> B["예외 발생"]

    B --> C["Chunk 트랜잭션 Rollback"]

    C --> D["Chunk Scanning 시작"]

    D --> E["write([1])"]
    E --> F["Commit"]

    F --> G["write([2])"]
    G --> H["Commit"]

    H --> I["write([3])"]

    I --> J{"예외 발생?"}

    J -->|"예"| K["Rollback"]
    K --> L["SkipPolicy 확인"]

    L --> M{"Skip 가능?"}

    M -->|"예"| N["item3 Skip"]

    M -->|"아니요"| O["Step 실패"]

    N --> P["write([4])"]
    P --> Q["Commit"]

    Q --> R["write([5])"]
    R --> S["Commit"]
```

Spring Batch 공식 문서에서는 Writer 오류가 Skip 가능한 경우 Chunk 트랜잭션을 롤백한 뒤 각 Item을 개별 트랜잭션에서 재처리하는 방식을 설명하고 있습니다.

---

### 기존 doScan()과 새로운 Chunk Scanning의 차이

Spring Batch 5.x의 기존 FaultTolerantChunkProcessor에서는 Writer 오류 이후 `doScan()`을 통한 복구 흐름을 이해하는 것이 중요합니다.

기존 구현의 주요 흐름은 다음과 같습니다.

```text
FaultTolerantChunkProcessor
    │
    ▼
ItemWriter
    │
    ▼
예외 발생
    │
    ▼
RetryTemplate
    │
    ▼
Retry 소진
    │
    ▼
RecoveryCallback
    │
    ▼
doScan()
    │
    ▼
실패한 Item 확인
    │
    ▼
Skip 또는 예외 전파
```

이러한 구조는 기존 Stateful Retry와 결합됩니다.

반면 새로운 ChunkOrientedStep은 동일한 클래스 구조에 의존하지 않습니다.

따라서 Spring Batch 6.x에서 반드시 기존 `FaultTolerantChunkProcessor.doScan()`이 호출된다고 이해하면 안 됩니다.

**두 구현 모두 실패한 Chunk에서 문제 Item을 분리하여 처리할 수 있지만, 내부 클래스를 구성하는 방식과 재시도·트랜잭션 처리 구조에는 차이가 있습니다.**

---

### Writer의 Retry와 트랜잭션 문제

Writer의 Retry를 이해할 때 가장 중요한 부분은 트랜잭션입니다.

다음과 같은 상황을 가정하겠습니다.

```text
Chunk Size = 3

Input Chunk = [1, 2, 3]
```

Writer가 데이터를 저장합니다.

```text
INSERT 1 → 성공

INSERT 2 → 성공

INSERT 3 → 예외 발생
```

이때 동일한 트랜잭션 안에서 Writer를 다시 호출하면 어떻게 될까요?

```text
Retry

INSERT 1 → 다시 실행

INSERT 2 → 다시 실행

INSERT 3 → 다시 실행
```

만약 앞선 INSERT의 결과가 트랜잭션 안에 남아 있다면 중복 INSERT가 발생할 수 있습니다.

반대로 데이터베이스가 SQL 오류로 현재 트랜잭션을 실패 상태로 만들었다면 Retry를 수행해도 성공하지 못할 수 있습니다.

특히 PostgreSQL이나 JPA를 사용하는 경우 이러한 문제가 중요합니다.

Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Processor와 Writer의 Retry가 동일한 Chunk 트랜잭션 안에서 수행될 수 있습니다.

따라서 트랜잭션이 이미 사용할 수 없는 상태라면 재시도를 반복해도 복구할 수 없습니다.

공식 문서에서도 이러한 상황에서는 실패한 트랜잭션을 롤백하고 새로운 트랜잭션에서 처리하는 Skip 및 Chunk Scanning 구조를 검토하도록 설명합니다.

#### Retry와 Skip을 선택하는 기준

| 오류 상황 | 우선 검토할 방식 | 이유 |
|---|---|---|
| 외부 API 일시적 Timeout | Retry | 재시도 시 성공 가능성 |
| Processor의 일시적 오류 | Retry | 동일 입력 재처리 가능 |
| 데이터 형식 오류 | Skip 또는 실패 | 재시도로 해결되지 않음 |
| Writer의 영구적 데이터 오류 | Skip 또는 실패 | 문제 Item 제외 필요 |
| JPA flush 실패 | Rollback 및 새 트랜잭션에서 재처리 검토 | 영속성 컨텍스트 상태 문제 |
| PostgreSQL에서 트랜잭션을 실패 상태로 만드는 오류 | Rollback 및 새 트랜잭션에서 재처리 검토 | 동일 트랜잭션의 재시도 불가 |
| 외부 시스템에 이미 반영된 요청 | 멱등성 확인 후 처리 | 중복 실행 위험 |

---

### Skip Limit과 Retry Limit의 관계

Skip Limit과 Retry Limit은 서로 다른 범위를 관리합니다.

#### Skip Limit

Skip Limit은 Step 전체에서 허용할 Skip 횟수를 제한합니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
.skipLimit(3)
```

이 설정에서는 최대 세 건의 Item을 Skip할 수 있습니다.

네 번째 Skip이 필요해지면 제한을 초과합니다.

Reader, Processor, Writer의 Skip 횟수는 합산됩니다.

```text
ReadSkipCount    = 1
ProcessSkipCount = 1
WriteSkipCount   = 1

Total SkipCount  = 3
```

전체 Skip Count는 3입니다.

이 상태에서 추가 Skip이 필요하면 Step이 실패할 수 있습니다.

#### Retry Limit

Retry Limit은 실패한 작업을 추가로 실행할 수 있는 횟수를 제한합니다.

Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 다음과 같이 설정합니다.

```java
.retryLimit(2)
```

이 설정은 최초 실행 이후 최대 두 번의 추가 재시도를 의미합니다.

```text
최초 실행 1회

추가 Retry 2회

총 실행 최대 3회
```

반면 Spring Batch 5.x의 기존 Chunk 구현에서는 최초 실행을 포함한 전체 시도 횟수로 해석했습니다.

따라서 두 버전에서 같은 값을 지정해도 실행 횟수가 달라질 수 있습니다.

또한 새로운 ChunkOrientedStep에서는 Reader와 Processor의 Retry가 개별 호출을 기준으로 적용되는 반면, Writer의 Retry는 Chunk를 전달받은 Writer 호출에 적용됩니다.

---

### 예제

이번에는 Reader, Processor, Writer에서 각각 서로 다른 오류를 발생시키고 Skip과 Retry가 어떻게 동작하는지 확인하겠습니다.

**실행 환경은 Spring Boot 4.2와 Spring Batch 6.1을 기준으로 구성합니다.**

기존 Stateful Retry의 내부 구조는 앞에서 설명한 방식으로 이해하고, 실제 구현에서는 새로운 ChunkOrientedStep을 사용하겠습니다.

#### 구현 요구사항

이번 예제는 다음과 같이 구성합니다.

| 구간 | 조건 | 처리 정책 |
|---|---|---|
| ItemReader | 숫자 3에서 예외 발생 | Skip |
| ItemProcessor | 숫자 6을 처음 처리할 때 일시적 예외 | Retry 후 성공 |
| ItemProcessor | 숫자 7에서 항상 예외 | Skip |
| ItemWriter | 숫자 9를 저장할 때 항상 예외 | Skip 및 Chunk Scanning |
| 정상 데이터 | 오류 없음 | H2 데이터베이스 저장 |

전체 입력은 1부터 10까지 총 10건입니다.

Chunk Size는 4로 설정합니다.

Skip Limit은 3입니다.

Retry Limit은 최초 실행 이후 추가 재시도 1회입니다.

최종적으로 정상 저장되는 데이터는 다음과 같습니다.

```text
1
2
4
5
6
8
10
```

숫자 3, 7, 9는 Skip됩니다.

숫자 6은 Retry를 통해 정상 처리됩니다.

---

#### 1. 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── config
     │       │   └── FaultToleranceConfig.java
     │       └── exception
     │           ├── BadRecordException.java
     │           └── TransientProcessException.java
     └── resources
         ├── application.yml
         └── schema.sql
```

---

#### 2. Gradle 설정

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

Spring Boot 4.2.0은 Spring Batch 6.1.0을 관리합니다.

따라서 별도로 Spring Batch 버전을 지정하지 않고 Spring Boot의 의존성 관리 기능을 사용하겠습니다.

---

#### 3. 예외 클래스 생성

먼저 데이터 오류를 나타내는 예외를 생성하겠습니다.

`BadRecordException.java`

```java
package com.example.batch.exception;

public class BadRecordException extends RuntimeException {

    public BadRecordException(String message) {
        super(message);
    }
}
```

이 예외는 Skip 대상으로 사용합니다.

다음으로 일시적인 처리 오류를 나타내는 예외를 생성합니다.

`TransientProcessException.java`

```java
package com.example.batch.exception;

public class TransientProcessException extends RuntimeException {

    public TransientProcessException(String message) {
        super(message);
    }
}
```

이 예외는 Retry 대상으로 사용하겠습니다.

이처럼 예외를 구분하면 어떤 오류를 Skip하고 어떤 오류를 Retry할지 명확하게 결정할 수 있습니다.

---

#### 4. 데이터베이스 테이블 생성

정상 처리된 데이터를 저장할 테이블을 생성하겠습니다.

`schema.sql`

```sql
CREATE TABLE IF NOT EXISTS processed_items (
    item_value INTEGER PRIMARY KEY
);
```

이번 예제에서는 처리한 숫자를 그대로 저장하겠습니다.

PRIMARY KEY를 설정하여 중복 데이터를 방지합니다.

단, PRIMARY KEY는 중복 저장을 감지하는 장치이지, 모든 재시도 상황을 자동으로 안전하게 만드는 기능은 아닙니다.

Writer가 여러 번 호출될 수 있다는 사실을 고려하여 트랜잭션과 멱등성을 함께 설계해야 합니다.

---

### ItemReader 구현

Reader에서는 1부터 10까지 데이터를 반환하겠습니다.

숫자 3을 읽을 때는 예외를 발생시키겠습니다.

```java
@Bean
@StepScope
public ItemReader<Integer> itemReader() {

    return new ItemReader<>() {

        private int index = 0;

        @Override
        public Integer read() {

            int current = ++index;

            if (current > 10) {
                return null;
            }

            if (current == 3) {

                throw new BadRecordException(
                        "Reader 오류: " + current
                );
            }

            return current;
        }
    };
}
```

이 Reader는 다음과 같이 동작합니다.

```text
read() → 1

read() → 2

read() → Exception

read() → 4

read() → 5
```

숫자 3에서 예외가 발생합니다.

하지만 Skip 대상으로 설정했기 때문에 해당 오류를 건너뛰고 다음 데이터를 읽을 수 있습니다.

이번 구현에서는 index를 먼저 증가시키므로 다음 호출에서 4를 반환합니다.

따라서 첫 번째 Chunk에는 다음 네 건이 포함됩니다.

```text
Chunk 1

[1, 2, 4, 5]
```

여기서 숫자 3은 Chunk에 포함되지 않습니다.

이 Reader는 동작 구조를 확인하기 위한 단순 구현입니다.

실제 운영 환경에서 재시작 기능이 필요한 경우에는 읽기 위치를 ExecutionContext에 저장할 수 있는 ItemStream 기반 Reader 등을 사용하는 것이 적절합니다.

---

### ItemProcessor 구현

이번에는 숫자 6에서 처음 한 번만 예외를 발생시키겠습니다.

두 번째 실행에서는 정상적으로 처리합니다.

반면 숫자 7은 항상 예외를 발생시키겠습니다.

```java
@Bean
@StepScope
public ItemProcessor<Integer, Integer> itemProcessor() {

    AtomicBoolean firstFailure =
            new AtomicBoolean(true);

    return item -> {

        if (item == 6
                && firstFailure.compareAndSet(true, false)) {

            throw new TransientProcessException(
                    "Processor 일시적 오류: " + item
            );
        }

        if (item == 7) {

            throw new BadRecordException(
                    "Processor 데이터 오류: " + item
            );
        }

        return item;
    };
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.concurrent.atomic.AtomicBoolean;
```

이 Processor는 다음과 같이 동작합니다.

**숫자 6**

```text
process(6)
    │
    ▼
TransientProcessException
    │
    ▼
Retry
    │
    ▼
process(6)
    │
    ▼
정상 반환
```

**숫자 7**

```text
process(7)
    │
    ▼
BadRecordException
    │
    ▼
SkipPolicy 확인
    │
    ▼
Process Skip
```

숫자 6은 일시적인 예외이기 때문에 재시도 후 성공합니다.

숫자 7은 동일한 입력에서 항상 예외를 발생시키므로 Skip하도록 구성했습니다.

이번에 사용한 AtomicBoolean은 재시도 동작을 확인하기 위한 예제용 상태입니다.

실제 운영에서는 외부 시스템의 오류 응답이나 예외 유형을 기준으로 재시도해야 합니다.

---

### ItemWriter 구현

이번에는 H2 데이터베이스에 데이터를 저장하겠습니다.

단, 숫자 9를 저장하려고 하면 예외를 발생시키겠습니다.

```java
@Bean
public ItemWriter<Integer> itemWriter(
        JdbcTemplate jdbcTemplate
) {

    return chunk -> {

        for (Integer item : chunk) {

            if (item == 9) {

                throw new BadRecordException(
                        "Writer 데이터 오류: " + item
                );
            }

            jdbcTemplate.update(
                    """
                    INSERT INTO processed_items (
                        item_value
                    )
                    VALUES (?)
                    """,
                    item
            );
        }
    };
}
```

이번 Writer에서 중요한 부분은 데이터베이스 트랜잭션입니다.

예를 들어 두 번째 Chunk에 다음 데이터가 포함될 수 있습니다.

```text
[6, 7, 8, 9]
```

Processor에서는 7이 Skip됩니다.

따라서 Writer에는 다음 데이터가 전달됩니다.

```text
[6, 8, 9]
```

Writer는 6과 8을 저장합니다.

그런데 9를 처리할 때 예외가 발생합니다.

```text
INSERT 6 → 성공

INSERT 8 → 성공

9 → 예외 발생
```

이때 Writer가 Chunk 트랜잭션에 정상적으로 참여하고 있다면 앞서 수행한 INSERT도 롤백됩니다.

따라서 6과 8이 이미 최종 저장되었다고 이해해서는 안 됩니다.

이후 Chunk Scanning에서 개별 Item을 다시 처리하면서 정상적인 데이터를 저장합니다.

---

### SkipListener 구현

이번에는 실제 Skip 발생 위치를 확인하도록 Listener를 구성하겠습니다.

```java
@Bean
public SkipListener<Integer, Integer> skipListener() {

    return new SkipListener<>() {

        @Override
        public void onSkipInRead(Throwable throwable) {

            System.out.println(
                    "[READ SKIP] " + throwable.getMessage()
            );
        }

        @Override
        public void onSkipInProcess(
                Integer item,
                Throwable throwable
        ) {

            System.out.println(
                    "[PROCESS SKIP] item=" + item
            );
        }

        @Override
        public void onSkipInWrite(
                Integer item,
                Throwable throwable
        ) {

            System.out.println(
                    "[WRITE SKIP] item=" + item
            );
        }
    };
}
```

Spring Batch 6.x에서는 다음 import를 사용합니다.

```java
import org.springframework.batch.core.listener.SkipListener;
```

SkipListener는 각 단계에서 Skip이 확정될 때 관련 정보를 전달받습니다.

다만 Listener는 예외가 발생한 바로 그 순간에 호출된다고 보장되지 않습니다.

특히 Writer의 SkipListener는 Chunk Scanning과 트랜잭션 처리 과정에서 호출됩니다.

따라서 Listener 내부에서 별도의 오류 이력을 저장할 때는 트랜잭션 경계를 확인해야 합니다.

---

### Job과 Step 전체 구성

이제 모든 구성 요소를 연결하겠습니다.

`FaultToleranceConfig.java`

```java
package com.example.batch.config;

import java.util.concurrent.atomic.AtomicBoolean;

import com.example.batch.exception.BadRecordException;
import com.example.batch.exception.TransientProcessException;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.core.listener.SkipListener;

import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.jdbc.core.JdbcTemplate;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class FaultToleranceConfig {

    @Bean
    public Job faultToleranceJob(
            JobRepository jobRepository,
            Step faultToleranceStep
    ) {

        return new JobBuilder(
                "faultToleranceJob",
                jobRepository
        )
                .start(faultToleranceStep)
                .build();
    }

    @Bean
    public Step faultToleranceStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<Integer> itemReader,
            ItemProcessor<Integer, Integer> itemProcessor,
            ItemWriter<Integer> itemWriter,
            SkipListener<Integer, Integer> skipListener
    ) {

        return new StepBuilder(
                "faultToleranceStep",
                jobRepository
        )
                .<Integer, Integer>chunk(4)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .processor(itemProcessor)
                .writer(itemWriter)
                .faultTolerant()
                .retry(TransientProcessException.class)
                .retryLimit(1)
                .skip(BadRecordException.class)
                .skipLimit(3)
                .skipListener(skipListener)
                .build();
    }

    @Bean
    @StepScope
    public ItemReader<Integer> itemReader() {

        return new ItemReader<>() {

            private int index = 0;

            @Override
            public Integer read() {

                int current = ++index;

                if (current > 10) {
                    return null;
                }

                if (current == 3) {

                    throw new BadRecordException(
                            "Reader 오류: " + current
                    );
                }

                return current;
            }
        };
    }

    @Bean
    @StepScope
    public ItemProcessor<Integer, Integer> itemProcessor() {

        AtomicBoolean firstFailure =
                new AtomicBoolean(true);

        return item -> {

            if (item == 6
                    && firstFailure.compareAndSet(true, false)) {

                throw new TransientProcessException(
                        "Processor 일시적 오류: " + item
                );
            }

            if (item == 7) {

                throw new BadRecordException(
                        "Processor 데이터 오류: " + item
                );
            }

            return item;
        };
    }

    @Bean
    public ItemWriter<Integer> itemWriter(
            JdbcTemplate jdbcTemplate
    ) {

        return chunk -> {

            for (Integer item : chunk) {

                if (item == 9) {

                    throw new BadRecordException(
                            "Writer 데이터 오류: " + item
                    );
                }

                jdbcTemplate.update(
                        """
                        INSERT INTO processed_items (
                            item_value
                        )
                        VALUES (?)
                        """,
                        item
                );
            }
        };
    }

    @Bean
    public SkipListener<Integer, Integer> skipListener() {

        return new SkipListener<>() {

            @Override
            public void onSkipInRead(Throwable throwable) {

                System.out.println(
                        "[READ SKIP] " + throwable.getMessage()
                );
            }

            @Override
            public void onSkipInProcess(
                    Integer item,
                    Throwable throwable
            ) {

                System.out.println(
                        "[PROCESS SKIP] item=" + item
                );
            }

            @Override
            public void onSkipInWrite(
                    Integer item,
                    Throwable throwable
            ) {

                System.out.println(
                        "[WRITE SKIP] item=" + item
                );
            }
        };
    }
}
```

여기서 핵심 설정은 다음과 같습니다.

```java
.faultTolerant()
.retry(TransientProcessException.class)
.retryLimit(1)
.skip(BadRecordException.class)
.skipLimit(3)
.skipListener(skipListener)
```

각 설정의 의미는 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| faultTolerant() | 내결함성 처리 활성화 |
| retry(TransientProcessException.class) | 일시적인 Processor 오류 재시도 |
| retryLimit(1) | 최초 실행 이후 추가 재시도 1회 |
| skip(BadRecordException.class) | 데이터 오류 Skip |
| skipLimit(3) | 전체 Skip 최대 3건 |
| skipListener() | Skip 발생 구간 기록 |

이번 예제에서는 예외 유형을 명확하게 구분했습니다.

TransientProcessException은 Retry 대상입니다.

BadRecordException은 Skip 대상입니다.

따라서 데이터 자체가 잘못된 경우에는 불필요한 Retry를 수행하지 않도록 구성했습니다.

---

### Spring Boot 설정

`application.yml`

```yaml
spring:
  application:
    name: spring-batch-fault-tolerance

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
```

이번 예제에서는 하나의 H2 데이터베이스를 사용합니다.

Spring Batch의 메타데이터와 비즈니스 데이터가 동일한 DataSource를 사용하도록 구성했습니다.

실제 운영에서는 별도의 데이터베이스를 사용하는 경우도 있지만, 이 예제에서는 트랜잭션과 Chunk Scanning을 확인하기 위해 구성을 단순화했습니다.

---

### Spring Boot 실행 클래스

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

등록된 Job이 시작되면 Reader, Processor, Writer 순서로 데이터를 처리합니다.

---

### 실행 과정 분석

#### 첫 번째 Chunk

Chunk Size는 4입니다.

Reader는 다음과 같이 동작합니다.

```text
read() → 1

read() → 2

read() → 3에서 예외

read() → 4

read() → 5
```

숫자 3에서 Read Skip이 발생합니다.

따라서 첫 번째 Chunk는 다음과 같습니다.

```text
[1, 2, 4, 5]
```

Processor에서는 모두 정상 처리됩니다.

```text
process(1) → 성공

process(2) → 성공

process(4) → 성공

process(5) → 성공
```

Writer가 네 건을 저장합니다.

```text
write([1, 2, 4, 5])
```

정상적으로 저장되었다면 해당 Chunk의 트랜잭션이 Commit됩니다.

---

#### 두 번째 Chunk

이제 Reader는 다음 데이터를 읽습니다.

```text
6
7
8
9
```

두 번째 Chunk는 다음과 같습니다.

```text
[6, 7, 8, 9]
```

Processor는 숫자 6을 처리할 때 처음 한 번 예외를 발생시킵니다.

```text
process(6)

TransientProcessException
```

이 예외는 Retry 대상입니다.

따라서 RetryPolicy가 추가 실행을 허용합니다.

```text
process(6)

Retry

process(6)

정상 처리
```

숫자 6은 최종적으로 정상 처리됩니다.

이후 숫자 7에서 예외가 발생합니다.

```text
process(7)

BadRecordException
```

이 예외는 Skip 대상입니다.

따라서 숫자 7은 처리 결과에서 제외됩니다.

숫자 8과 9는 Processor를 정상적으로 통과합니다.

결과적으로 Writer에는 다음 Chunk가 전달됩니다.

```text
[6, 8, 9]
```

---

#### Writer에서 오류 발생

Writer는 데이터를 순서대로 저장합니다.

```text
INSERT 6 → 성공

INSERT 8 → 성공

9 → BadRecordException
```

숫자 9에서 예외가 발생합니다.

이 예외는 Skip 대상으로 등록되어 있습니다.

따라서 Spring Batch는 실패한 Chunk 트랜잭션을 롤백하고 Chunk Scanning을 수행할 수 있습니다.

```text
Chunk Transaction Rollback

기존 INSERT 6 → 롤백

기존 INSERT 8 → 롤백
```

이후 개별 Item을 다시 처리합니다.

```text
write([6]) → Commit

write([8]) → Commit

write([9]) → 실패 → Rollback → Skip
```

이 과정에서 Writer가 처음 저장한 6과 8의 결과는 롤백되었기 때문에 최종적으로 중복 저장되지 않습니다.

단, 이 결과는 Writer가 Spring Batch의 Chunk 트랜잭션에 정상적으로 참여한다는 전제에서 성립합니다.

---

#### 세 번째 Chunk

이제 남은 데이터는 숫자 10입니다.

```text
read() → 10

read() → null
```

세 번째 Chunk에는 한 건이 포함됩니다.

```text
[10]
```

Processor에서 정상 처리됩니다.

Writer에서도 정상 저장됩니다.

따라서 마지막 Chunk가 Commit됩니다.

입력 데이터가 모두 소진되었으므로 Step이 종료됩니다.

---

### 최종 실행 결과

정상적으로 실행되었다면 다음과 같은 Skip 로그를 확인할 수 있습니다.

```text
[READ SKIP] Reader 오류: 3

[PROCESS SKIP] item=7

[WRITE SKIP] item=9
```

최종적으로 데이터베이스에 저장되는 데이터는 다음과 같습니다.

```text
1
2
4
5
6
8
10
```

실제 저장 결과를 조회하려면 다음 SQL을 실행합니다.

```sql
SELECT item_value
FROM processed_items
ORDER BY item_value;
```

예상 결과는 다음과 같습니다.

```text
ITEM_VALUE
----------
1
2
4
5
6
8
10
```

정상적으로 완료된 경우 주요 StepExecution 통계는 다음과 같습니다.

| 항목 | 결과 |
|---|---:|
| 전체 원본 데이터 | 10 |
| Read Count | 9 |
| Read Skip Count | 1 |
| Process Skip Count | 1 |
| Write Skip Count | 1 |
| 전체 Skip Count | 3 |
| Write Count | 7 |
| Step Status | COMPLETED |

Read Count가 9인 이유는 숫자 3을 Reader가 정상적인 Item으로 반환하지 않았기 때문입니다.

Write Count는 최종적으로 정상 저장된 7건입니다.

Retry에 성공한 숫자 6은 Skip Count에 포함되지 않습니다.

또한 Writer의 Chunk Scanning 과정에서는 일부 Processor나 Writer가 다시 호출될 수 있습니다.

따라서 메서드 호출 횟수와 최종 Read Count 또는 Write Count는 서로 다를 수 있습니다.

---

### Skip Limit을 초과하면 어떻게 될까?

이번에는 Skip Limit을 2로 변경하겠습니다.

```java
.skipLimit(2)
```

예외는 다음 세 구간에서 발생합니다.

```text
Reader → 숫자 3

Processor → 숫자 7

Writer → 숫자 9
```

첫 번째 Skip은 Reader에서 발생합니다.

```text
ReadSkipCount = 1
```

두 번째 Skip은 Processor에서 발생합니다.

```text
ProcessSkipCount = 1
```

현재 전체 Skip Count는 2입니다.

```text
Total SkipCount = 2
```

이제 Writer에서 숫자 9를 Skip해야 합니다.

하지만 이미 Skip Limit에 도달했습니다.

따라서 세 번째 Skip이 허용되지 않습니다.

결과적으로 Step이 실패합니다.

```text
Step Status = FAILED
```

여기서 중요한 점은 다음과 같습니다.

**Skip Limit은 각 처리 구간에 개별적으로 적용되는 것이 아니라 Step 전체의 Skip 횟수에 적용됩니다.**

따라서 Reader에서 한 건, Processor에서 한 건을 Skip했다면 Writer에서는 이미 두 건의 Skip이 발생한 상태를 기준으로 판단합니다.

---

### Retry Limit을 초과하면 어떻게 될까?

이번에는 Processor의 숫자 6에서 예외가 계속 발생하도록 변경하겠습니다.

```java
@Bean
public ItemProcessor<Integer, Integer> itemProcessor() {

    return item -> {

        if (item == 6) {

            throw new TransientProcessException(
                    "Processor 오류: " + item
            );
        }

        return item;
    };
}
```

Retry Limit은 다음과 같습니다.

```java
.retryLimit(1)
```

Spring Batch 6.x의 새로운 Chunk 구현에서는 최초 실행 이후 한 번 더 재시도합니다.

따라서 숫자 6의 처리 흐름은 다음과 같습니다.

```text
process(6) → 실패

process(6) → Retry 실패

Retry Limit 소진
```

그런데 TransientProcessException은 Skip 대상으로 등록하지 않았습니다.

따라서 더 이상 처리할 수 없습니다.

결국 Step이 실패합니다.

반면 다음과 같이 해당 예외도 Skip 대상으로 등록했다면 결과가 달라질 수 있습니다.

```java
.retry(TransientProcessException.class)
.retryLimit(1)
.skip(
        BadRecordException.class,
        TransientProcessException.class
)
.skipLimit(3)
```

이 경우 숫자 6을 재시도한 후에도 실패하면 Skip할 수 있습니다.

다만 실제 비즈니스에서 이러한 설정이 적절한지는 별도로 판단해야 합니다.

예를 들어 외부 API가 장애 상태인데 모든 Item을 Skip하도록 설정하면 대량의 데이터 누락이 발생할 수 있습니다.

따라서 일시적인 시스템 오류를 무조건 Skip 대상으로 등록하는 것은 위험합니다.

---

### 전체 아키텍처

지금까지 살펴본 Reader, Processor, Writer의 Skip과 Retry 흐름을 통합하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Chunk Step"]

    B --> C["ItemReader"]

    C --> D{"Reader 예외?"}

    D -->|"예"| E["Retry 또는 Skip 정책"]
    E --> F{"복구 가능?"}

    F -->|"예"| C
    F -->|"아니요"| Z["Step FAILED"]

    D -->|"아니요"| G["ItemProcessor"]

    G --> H{"Processor 예외?"}

    H -->|"예"| I["RetryPolicy"]

    I --> J{"Retry 가능?"}

    J -->|"예"| G

    J -->|"아니요"| K["SkipPolicy"]

    K --> L{"Skip 가능?"}

    L -->|"예"| M["문제 Item 제외"]
    L -->|"아니요"| Z

    H -->|"아니요"| N["ItemWriter"]
    M --> N

    N --> O{"Writer 예외?"}

    O -->|"예"| P["RetryPolicy"]

    P --> Q{"Retry 가능?"}

    Q -->|"예"| N

    Q -->|"아니요"| R["SkipPolicy 확인"]

    R --> S{"Skip 가능?"}

    S -->|"예"| T["Chunk Rollback"]
    T --> U["Chunk Scanning"]
    U --> V["개별 Item 저장 및 Skip"]

    S -->|"아니요"| Z

    O -->|"아니요"| W["Chunk Commit"]
    V --> X["후속 Chunk 처리"]
    W --> X

    X --> Y{"남은 데이터?"}

    Y -->|"예"| C
    Y -->|"아니요"| AA["Step COMPLETED"]
```

이 그림은 Spring Batch 6.x의 주요 오류 처리 흐름을 개념적으로 나타낸 것입니다.

기존 Spring Batch 5.x에서는 Processor와 Writer의 Retry가 Stateful Retry를 기반으로 수행되므로 일부 처리 경로에서 Chunk 롤백과 재실행이 추가됩니다.

따라서 실제 내부 호출 순서를 분석할 때는 버전에 맞는 구현체를 기준으로 확인해야 합니다.

---

### 실무에서의 활용

#### 1. Reader의 Skip이 반드시 다음 데이터를 보장한다고 가정하지 말자

Reader는 내부적으로 읽기 위치를 관리합니다.

따라서 예외가 발생한 이후 어떤 데이터를 반환하는지는 Reader 구현에 따라 달라집니다.

특히 파일, Cursor, Paging 방식의 Reader는 내부 구조가 다릅니다.

Reader Skip을 사용하기 전에 예외 발생 이후의 읽기 위치를 반드시 확인하는 것이 좋습니다.

#### 2. Processor의 Retry는 입력 데이터의 멱등성을 고려하자

Processor는 동일한 Item을 다시 처리할 수 있습니다.

따라서 동일한 입력에 대해 같은 결과를 반환하도록 설계하는 것이 좋습니다.

가능하면 Processor에서는 데이터 변환과 검증에 집중하고, 외부 시스템 변경은 별도의 계층으로 분리하는 것이 안전합니다.

#### 3. Writer의 Retry는 데이터베이스 트랜잭션을 확인하자

Writer가 데이터베이스에 데이터를 저장하는 경우 Retry가 동일한 트랜잭션에서 이루어지는지 확인해야 합니다.

특히 데이터베이스가 트랜잭션을 실패 상태로 변경한 경우에는 동일 트랜잭션의 Retry가 성공하지 못할 수 있습니다.

따라서 Writer 오류에서는 Retry뿐 아니라 Rollback과 Chunk Scanning까지 함께 고려해야 합니다.

#### 4. Writer에서 외부 API를 호출할 때는 멱등성을 확보하자

Writer가 외부 API를 호출한다면 데이터베이스 트랜잭션으로 외부 부작용을 되돌릴 수 없습니다.

예를 들어 결제 API 호출에 성공했지만 응답 수신이 실패한 상황에서 Retry가 발생하면 중복 요청이 전달될 수 있습니다.

따라서 결제, 포인트 지급, 쿠폰 발급과 같은 작업에서는 멱등성 키와 처리 상태 확인 기능을 함께 고려해야 합니다.

#### 5. Skip 대상 예외를 지나치게 넓게 설정하지 말자

다음과 같은 설정은 위험할 수 있습니다.

```java
.skip(Exception.class)
```

모든 Exception을 Skip 대상으로 등록하면 비즈니스적으로 중요한 오류까지 무시할 수 있습니다.

가능하면 구체적인 예외를 지정해야 합니다.

```java
.skip(BadRecordException.class)
```

이렇게 하면 데이터 오류만 Skip하고 시스템 오류는 실패하도록 구성할 수 있습니다.

#### 6. Retry 대상 예외도 구체적으로 지정하자

모든 오류를 재시도한다고 해서 복구 가능성이 높아지는 것은 아닙니다.

잘못된 입력 데이터나 비즈니스 검증 오류는 같은 요청을 반복하더라도 계속 실패할 가능성이 높습니다.

따라서 Retry는 일시적인 장애에 우선 적용해야 합니다.

#### 7. Retry Limit과 Skip Limit을 별도로 관리하자

Retry Limit은 실패한 작업을 다시 실행할 수 있는 횟수를 제어합니다.

Skip Limit은 Step 전체에서 허용할 데이터 제외 건수를 제한합니다.

두 설정은 목적이 다릅니다.

따라서 Retry 횟수가 많다고 Skip Limit이 증가하지 않으며, Skip Limit이 크다고 Retry 횟수가 증가하지도 않습니다.

#### 8. Chunk Scanning의 성능 영향을 고려하자

Writer에서 예외가 발생하면 Chunk Scanning으로 인해 Writer 호출 횟수가 증가할 수 있습니다.

Chunk Size가 클수록 문제가 발생한 Chunk를 다시 처리하는 비용이 커질 수 있습니다.

따라서 Writer 오류가 자주 발생하는 배치에서는 Chunk Size와 실제 오류 빈도를 함께 고려해야 합니다.

#### 9. SkipListener로 오류 데이터를 추적하자

Skip된 데이터는 최종 저장 대상에서 제외될 수 있습니다.

따라서 어떤 데이터가 왜 Skip되었는지 확인할 수 있어야 합니다.

운영 환경에서는 원본 데이터 식별자, JobExecutionId, StepExecutionId, 오류 유형, 발생 시각 등을 기록하는 것이 좋습니다.

#### 10. Reader의 재시작 가능성을 검증하자

Reader가 데이터를 읽는 과정에서 실패한 후 Job을 재시작할 수 있습니다.

이때 마지막으로 읽은 위치가 올바르게 복원되지 않으면 데이터가 중복 처리되거나 누락될 수 있습니다.

따라서 실제 운영에서는 ExecutionContext를 사용하는 Reader의 재시작 동작을 검증해야 합니다.

#### 11. Retry가 성공한 데이터와 Skip된 데이터를 구분하자

Retry가 발생하더라도 최종적으로 성공한 데이터는 정상 처리 결과에 포함됩니다.

반면 Skip된 데이터는 결과에서 제외됩니다.

따라서 단순한 예외 발생 횟수만으로 배치의 최종 성공 여부를 판단해서는 안 됩니다.

Retry 횟수, Skip Count, 최종 Write Count를 함께 확인하는 것이 좋습니다.

#### 12. 데이터 정합성이 중요한 작업에서는 Skip을 신중하게 사용하자

결제, 정산, 주문과 같이 데이터의 완전성이 중요한 작업에서는 일부 Item이 누락되는 것만으로도 최종 결과가 잘못될 수 있습니다.

이러한 경우에는 해당 Item을 Skip하기보다 Step을 실패시키고 별도의 복구 작업을 수행하는 것이 더 안전할 수 있습니다.

---

### 정리

Spring Batch의 Skip과 Retry는 데이터 처리 과정에서 발생하는 오류를 정책적으로 제어하기 위한 핵심 기능입니다.

하지만 ItemReader, ItemProcessor, ItemWriter에서 동일한 방식으로 동작하는 것은 아닙니다.

ItemReader는 데이터를 한 건씩 읽습니다.

따라서 오류가 발생한 경우 SkipPolicy를 통해 해당 예외를 허용하고 다음 read() 호출로 진행할 수 있습니다.

다만 실제로 다음 데이터가 반환되는지는 Reader의 내부 상태 관리 방식에 따라 달라집니다.

ItemProcessor는 이미 읽은 Item을 한 건씩 처리합니다.

따라서 특정 Item에서 오류가 발생하면 동일한 Item을 다시 실행하거나 해당 Item을 Skip할 수 있습니다.

Spring Batch 5.x의 기존 구현에서는 Stateful Retry를 통해 Chunk 롤백 이후에도 RetryContext를 유지하면서 작업을 다시 처리할 수 있었습니다.

반면 Spring Batch 6.x의 새로운 ChunkOrientedStep에서는 Stateless Retry를 통해 실패한 Processor 호출을 해당 위치에서 재시도할 수 있습니다.

ItemWriter는 여러 Item이 포함된 Chunk를 전달받습니다.

따라서 Writer에서 예외가 발생하면 실패한 Item을 식별하기 위한 추가 작업이 필요할 수 있습니다.

이때 사용하는 대표적인 기능이 Chunk Scanning입니다.

Writer에서 Skip 가능한 오류가 발생하면 실패한 Chunk 트랜잭션을 롤백하고, 각 Item을 개별적으로 재처리하여 문제가 있는 Item을 제외할 수 있습니다.

또한 Retry와 Skip은 서로 다른 정책을 사용합니다.

RetryPolicy는 재시도할 예외와 최대 재시도 횟수를 결정합니다.

SkipPolicy는 특정 예외를 Skip할 수 있는지 판단합니다.

Retry Limit은 재시도 횟수를 제한합니다.

Skip Limit은 Step 전체에서 제외할 수 있는 데이터 수를 제한합니다.

이번 예제에서는 Reader에서 숫자 3을 Skip하고, Processor에서 숫자 6을 Retry하여 정상 처리했습니다.

Processor에서 숫자 7은 Skip했고, Writer에서 숫자 9는 Chunk Scanning을 통해 Skip했습니다.

따라서 총 10건의 입력 중 3건이 제외되고 최종적으로 7건의 데이터가 저장됩니다.

이러한 과정은 Spring Batch가 오류를 무조건 무시하거나 재시도하는 것이 아니라, 오류의 발생 위치와 예외 유형에 따라 서로 다른 복구 전략을 적용한다는 사실을 보여줍니다.

실무에서는 각 처리 단계의 입력 단위, Reader의 상태 관리, Processor의 멱등성, Writer의 트랜잭션, Chunk Scanning의 성능, Skip Limit 및 Retry Limit을 함께 고려해야 합니다.

특히 최신 Spring Batch에서는 기존 Stateful Retry와 새로운 Stateless Retry의 차이를 이해해야 합니다.

두 구현은 동일한 Skip과 Retry 개념을 제공하지만, 예외 발생 이후의 재처리 위치와 트랜잭션 경계가 다를 수 있습니다.

결국 Spring Batch의 Skip & Retry Architecture를 이해하는 핵심은 **어떤 단계에서 오류가 발생했는지, 그 오류를 재시도할 수 있는지, 실패한 데이터를 제외해도 되는지, 그리고 트랜잭션을 안전하게 복구할 수 있는지를 함께 판단하는 것**입니다.

#### 한 줄 요약

**Spring Batch의 Skip & Retry Architecture는 Reader·Processor·Writer의 처리 특성에 따라 오류를 다르게 제어하는 내결함성 구조로, Reader는 읽기 상태를 고려한 Skip과 Retry, Processor는 Item 단위의 재시도와 제외, Writer는 Chunk 단위의 재시도 및 Chunk Scanning을 활용하며, Spring Batch 5.x와 6.x의 내부 구현 및 트랜잭션 차이를 이해하는 것이 중요합니다.**
