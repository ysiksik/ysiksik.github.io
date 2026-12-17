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
