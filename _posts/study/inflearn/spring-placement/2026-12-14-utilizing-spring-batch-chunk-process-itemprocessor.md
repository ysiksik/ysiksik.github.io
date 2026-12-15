---
layout: post
bigtitle: '스프링 배치'
subtitle: 11. 스프링 배치 청크 프로세스 활용 - ItemProcessor 
date: '2026-12-14 00:00:00 +0900'
categories:
- spring-placement
comments: true

---

# 11. 스프링 배치 청크 프로세스 활용 - ItemProcessor

# 11. 스프링 배치 청크 프로세스 활용 - ItemProcessor  

* toc
{:toc}

---

## CompositeItemProcessor


### Spring Batch CompositeItemProcessor의 개념과 내부 동작 및 ItemProcessor 체이닝 구현 방법

Spring Batch는 데이터를 읽고, 가공하고, 저장하기 위한 세 가지 핵심 인터페이스를 제공합니다.

| 인터페이스 | 역할 |
|---|---|
| `ItemReader` | 데이터를 하나씩 읽어 반환 |
| `ItemProcessor` | 읽은 데이터를 가공하거나 변환 |
| `ItemWriter` | 처리된 데이터를 Chunk 단위로 저장 |

이 중 `ItemProcessor`는 ItemReader가 반환한 데이터를 가공하고, ItemWriter에 전달할 최종 데이터를 생성하는 역할을 담당합니다.

예를 들어 다음과 같은 문자열이 있다고 가정하겠습니다.

```text
item0
```

이 문자열을 다음과 같이 변경하고 싶다고 가정하겠습니다.

첫 번째로 소문자를 대문자로 변경합니다.

```text
item0
  │
  ▼
ITEM0
```

두 번째로 문자열 뒤에 처리 상태를 추가합니다.

```text
ITEM0
  │
  ▼
ITEM0-PROCESSED
```

마지막으로 특정 조건에 해당하는 데이터는 저장하지 않도록 필터링할 수도 있습니다.

이러한 작업을 하나의 ItemProcessor에서 모두 구현할 수 있습니다.

```java
public class CustomItemProcessor
        implements ItemProcessor<String, String> {

    @Override
    public String process(String item) {

        String uppercase = item.toUpperCase();

        String result = uppercase + "-PROCESSED";

        if (result.startsWith("A")) {
            return null;
        }

        return result;
    }
}
```

이 방식은 간단한 작업에서는 문제가 없습니다.

하지만 실제 서비스에서는 데이터 가공 로직이 점점 복잡해질 수 있습니다.

예를 들어 다음과 같은 요구사항이 존재할 수 있습니다.

- 문자열 정규화
- 데이터 형식 검증
- 도메인 객체 변환
- 중복 데이터 필터링
- 상태값 변경
- 금액 계산
- 외부 시스템 전송용 DTO 생성

이러한 작업을 하나의 ItemProcessor에 모두 구현한다면 코드가 복잡해지고, 개별 로직을 테스트하거나 재사용하기 어려워질 수 있습니다.

이 문제를 해결하기 위해 Spring Batch는 `CompositeItemProcessor`를 제공합니다.

CompositeItemProcessor는 **여러 ItemProcessor를 순서대로 연결하고, 앞선 ItemProcessor가 반환한 결과를 다음 ItemProcessor에 전달하는 구현체**입니다.

이를 통해 여러 개의 ItemProcessor를 하나의 처리 파이프라인처럼 구성할 수 있습니다.

```mermaid
flowchart LR
    A["ItemReader"] --> B["CompositeItemProcessor"]

    subgraph Pipeline["Processor Chain"]
        direction LR
        C["Processor 1<br/>대문자 변환"]
        D["Processor 2<br/>문자열 추가"]
        E["Processor 3<br/>필터링"]

        C --> D --> E
    end

    B --> C
    E --> F["ItemWriter"]
```

이번에는 CompositeItemProcessor의 기본 개념부터 내부 동작, 주요 API, 실제 구현 방법 및 운영 환경에서 고려해야 할 사항까지 자세히 살펴보겠습니다.

---

### 개념

#### CompositeItemProcessor란?

`CompositeItemProcessor<I, O>`는 여러 ItemProcessor를 연결하여 하나의 ItemProcessor처럼 동작하도록 만드는 구현체입니다.

여기서 `Composite`는 여러 객체를 조합하여 하나의 객체처럼 다루는 구조를 의미합니다.

CompositeItemProcessor는 여러 ItemProcessor를 내부에 보관하고, 설정된 순서대로 각 ItemProcessor의 `process()` 메서드를 호출합니다.

가장 중요한 특징은 다음과 같습니다.

**이전 ItemProcessor의 반환값이 다음 ItemProcessor의 입력값이 됩니다.**

예를 들어 다음과 같은 세 개의 Processor가 있다고 가정하겠습니다.

| Processor | 역할 | 입력 | 출력 |
|---|---|---|---|
| Processor 1 | 대문자 변환 | `item0` | `ITEM0` |
| Processor 2 | 문자열 추가 | `ITEM0` | `ITEM0-PROCESSED` |
| Processor 3 | 필터링 | `ITEM0-PROCESSED` | 결과 또는 null |

CompositeItemProcessor는 각 Processor를 순서대로 실행합니다.

첫 번째 Processor의 결과는 두 번째 Processor에 전달됩니다.

두 번째 Processor의 결과는 세 번째 Processor에 전달됩니다.

마지막 Processor가 반환한 값이 CompositeItemProcessor의 최종 반환값이 됩니다.

따라서 Spring Batch의 Step에서는 여러 Processor를 개별적으로 관리할 필요 없이 하나의 CompositeItemProcessor만 연결하면 됩니다.

#### 주요 특징

| 특징 | 설명 |
|---|---|
| 구현체 | CompositeItemProcessor |
| 핵심 인터페이스 | ItemProcessor |
| 설계 방식 | Composite 패턴 및 위임 |
| 주요 기능 | 여러 Processor의 체이닝 |
| 처리 순서 | delegates에 등록한 순서 |
| 입력 데이터 | Item 하나 |
| 중간 결과 | 다음 Processor의 입력 |
| 최종 결과 | 마지막 Processor의 반환값 |
| 필터링 | 중간에 null이 반환되면 체인 종료 |
| 예외 처리 | 하위 Processor의 예외가 전파될 수 있음 |
| Builder | CompositeItemProcessorBuilder |

여기서 주의해야 할 점이 있습니다.

**CompositeItemProcessor가 Chunk 전체를 하나의 Processor에 전달하는 것은 아닙니다.**

Spring Batch는 Item을 하나씩 ItemProcessor에 전달합니다.

CompositeItemProcessor 역시 Item 하나에 대해 여러 Processor를 순차적으로 실행합니다.

모든 Item의 가공이 완료되면 Spring Batch가 그 결과를 Chunk에 모아 ItemWriter에 전달합니다.

---

### 왜 CompositeItemProcessor를 사용하는가?

#### 1. 복잡한 데이터 가공 로직을 분리하기 위해

하나의 ItemProcessor에 모든 비즈니스 로직을 구현했다고 가정하겠습니다.

```java
@Override
public Customer process(Customer customer) {

    // 이름 정규화

    // 이메일 검증

    // 고객 상태 변경

    // 금액 계산

    // 중복 데이터 필터링

    // 저장용 객체 변환

    return customer;
}
```

이러한 구조에서는 여러 책임이 하나의 클래스에 집중됩니다.

특정 로직을 변경하거나 테스트할 때 다른 로직까지 함께 고려해야 할 수 있습니다.

반면 CompositeItemProcessor를 사용하면 각 작업을 별도의 ItemProcessor로 분리할 수 있습니다.

```text
Customer
    │
    ▼
NameNormalizeProcessor
    │
    ▼
EmailValidationProcessor
    │
    ▼
CustomerStatusProcessor
    │
    ▼
DuplicateFilterProcessor
    │
    ▼
CustomerEntityConvertProcessor
    │
    ▼
ItemWriter
```

각 Processor는 하나의 명확한 역할을 담당합니다.

이러한 방식은 단일 책임 원칙(SRP)을 적용하는 데 도움이 됩니다.

#### 2. 기존 ItemProcessor를 재사용하기 위해

이미 이름을 정규화하는 Processor가 존재한다고 가정하겠습니다.

```java
public class NameNormalizeProcessor
        implements ItemProcessor<Customer, Customer> {

    @Override
    public Customer process(Customer customer) {

        // 이름 정규화

        return customer;
    }
}
```

이 Processor를 다른 배치에서도 재사용할 수 있습니다.

예를 들어 고객 데이터 마이그레이션 Job에서도 사용하고, 고객 정보 정합성 검증 Job에서도 사용할 수 있습니다.

CompositeItemProcessor는 이러한 Processor들을 필요한 순서대로 조합할 수 있도록 합니다.

따라서 새로운 Job을 구현할 때 기존 Processor의 비즈니스 로직을 중복 작성할 필요가 줄어듭니다.

#### 3. 데이터 변환 과정을 단계별로 검증하기 위해

복잡한 변환 로직을 하나의 Processor에 작성하면 어떤 단계에서 잘못된 데이터가 생성되었는지 확인하기 어려울 수 있습니다.

반면 CompositeItemProcessor에서는 각 Processor를 독립적으로 테스트할 수 있습니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```text
Raw Data
    │
    ▼
Processor 1
    │
    ▼
정규화된 데이터
    │
    ▼
Processor 2
    │
    ▼
검증된 데이터
    │
    ▼
Processor 3
    │
    ▼
저장용 데이터
```

각 단계의 입력과 출력이 명확하기 때문에 문제가 발생한 위치를 추적하기 쉽습니다.

---

### 주요 특징

#### CompositeItemProcessor의 클래스 구조

CompositeItemProcessor는 ItemProcessor 인터페이스와 Spring의 InitializingBean 인터페이스를 구현합니다.

```mermaid
classDiagram
    class ItemProcessor {
        <<interface>>
        +process(I item) O
    }

    class InitializingBean {
        <<interface>>
        +afterPropertiesSet() void
    }

    class CompositeItemProcessor {
        -List delegates
        +process(I item) O
        +setDelegates(List delegates) void
        +afterPropertiesSet() void
    }

    class UppercaseItemProcessor {
        +process(String item) String
    }

    class SuffixItemProcessor {
        +process(String item) String
    }

    ItemProcessor <|.. CompositeItemProcessor
    InitializingBean <|.. CompositeItemProcessor

    ItemProcessor <|.. UppercaseItemProcessor
    ItemProcessor <|.. SuffixItemProcessor

    CompositeItemProcessor --> UppercaseItemProcessor
    CompositeItemProcessor --> SuffixItemProcessor
```

CompositeItemProcessor는 여러 ItemProcessor를 내부에 보관합니다.

이때 사용되는 설정이 `delegates`입니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
List<ItemProcessor<?, ?>> processors = List.of(
        new UppercaseItemProcessor(),
        new SuffixItemProcessor()
);
```

이 List에는 실행할 ItemProcessor가 순서대로 저장됩니다.

CompositeItemProcessor는 해당 순서에 따라 각 Processor를 실행합니다.

---

### CompositeItemProcessorBuilder

Spring Batch는 CompositeItemProcessor를 생성하기 위한 Builder를 제공합니다.

클래스 이름은 다음과 같습니다.

```java
CompositeItemProcessorBuilder<I, O>
```

대표적인 사용 방법은 다음과 같습니다.

```java
@Bean
public CompositeItemProcessor<String, String>
compositeItemProcessor() {

    return new CompositeItemProcessorBuilder<String, String>()
            .delegates(
                    new UppercaseItemProcessor(),
                    new SuffixItemProcessor()
            )
            .build();
}
```

여기서 중요한 API는 `delegates()`입니다.

#### delegates()

`delegates()`는 연결할 ItemProcessor들을 설정합니다.

다음 두 가지 방식으로 사용할 수 있습니다.

**첫 번째는 가변 인자 방식입니다.**

```java
return new CompositeItemProcessorBuilder<String, String>()
        .delegates(
                processor1,
                processor2,
                processor3
        )
        .build();
```

**두 번째는 List 방식입니다.**

```java
List<ItemProcessor<?, ?>> processors = List.of(
        processor1,
        processor2,
        processor3
);

return new CompositeItemProcessorBuilder<String, String>()
        .delegates(processors)
        .build();
```

두 방식 모두 설정된 순서대로 ItemProcessor를 실행합니다.

따라서 다음과 같이 구성했다면

```java
.delegates(
        processor1,
        processor2,
        processor3
)
```

실행 순서는 다음과 같습니다.

```text
processor1
    │
    ▼
processor2
    │
    ▼
processor3
```

이 순서는 CompositeItemProcessor의 동작에 직접적인 영향을 줍니다.

---

### ItemProcessor 체이닝의 동작 원리

CompositeItemProcessor의 동작을 이해하기 위해 간단한 예제를 살펴보겠습니다.

다음과 같은 문자열이 입력되었다고 가정하겠습니다.

```text
item0
```

첫 번째 Processor는 대문자로 변환합니다.

```java
public String process(String item) {

    return item.toUpperCase(Locale.ROOT);
}
```

반환값은 다음과 같습니다.

```text
ITEM0
```

두 번째 Processor는 문자열 뒤에 `-PROCESSED`를 추가합니다.

```java
public String process(String item) {

    return item + "-PROCESSED";
}
```

최종 반환값은 다음과 같습니다.

```text
ITEM0-PROCESSED
```

전체 과정을 표현하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Composite as CompositeItemProcessor
    participant P1 as UppercaseItemProcessor
    participant P2 as SuffixItemProcessor
    participant Writer as ItemWriter

    Step->>Composite: process("item0")

    Composite->>P1: process("item0")

    P1-->>Composite: "ITEM0"

    Composite->>P2: process("ITEM0")

    P2-->>Composite: "ITEM0-PROCESSED"

    Composite-->>Step: "ITEM0-PROCESSED"

    Step->>Writer: 처리 결과를 Chunk로 전달
```

여기서 핵심은 CompositeItemProcessor가 이전 결과를 계속 전달한다는 점입니다.

첫 번째 Processor가 반환한 값이 원본 Item과 다르더라도 다음 Processor는 변경된 값을 전달받습니다.

따라서 여러 Processor를 연결하면 데이터를 단계적으로 변환할 수 있습니다.

---

### CompositeItemProcessor의 내부 동작

CompositeItemProcessor의 핵심 메서드는 다음과 같습니다.

```java
public O process(I item) throws Exception
```

이 메서드는 전달받은 Item을 내부에 등록된 Processor들에 순차적으로 전달합니다.

내부 동작을 단순화하면 다음과 같습니다.

```java
@Override
@SuppressWarnings("unchecked")
public O process(I item) throws Exception {

    Object result = item;

    for (ItemProcessor<?, ?> delegate : delegates) {

        if (result == null) {
            return null;
        }

        ItemProcessor<Object, Object> processor =
                (ItemProcessor<Object, Object>) delegate;

        result = processor.process(result);
    }

    return (O) result;
}
```

이 코드는 처리 원리를 이해하기 위한 단순화된 코드입니다.

실제 구현에서는 내부 타입 처리 및 설정 검증 등의 코드가 포함됩니다.

중요한 부분을 하나씩 살펴보겠습니다.

#### 1. 최초 Item을 result에 저장

```java
Object result = item;
```

ItemReader에서 전달받은 Item을 result에 저장합니다.

예를 들어 다음과 같습니다.

```text
result = "item0"
```

#### 2. 등록된 Processor를 순회

```java
for (ItemProcessor<?, ?> delegate : delegates) {
    // ...
}
```

delegates에 등록된 Processor를 순서대로 순회합니다.

#### 3. 현재 result를 Processor에 전달

```java
result = processor.process(result);
```

첫 번째 Processor가 실행됩니다.

```text
입력  = item0
출력  = ITEM0
```

반환된 값이 result에 다시 저장됩니다.

```text
result = "ITEM0"
```

#### 4. 다음 Processor 실행

두 번째 Processor는 변경된 result를 전달받습니다.

```text
입력  = ITEM0
출력  = ITEM0-PROCESSED
```

다시 result가 변경됩니다.

```text
result = "ITEM0-PROCESSED"
```

#### 5. 최종 결과 반환

모든 Processor의 실행이 끝나면 마지막 result를 반환합니다.

```java
return (O) result;
```

따라서 최종 결과는 다음과 같습니다.

```text
ITEM0-PROCESSED
```

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["process(item)"] --> B["result = item"]

    B --> C["delegates 순회"]

    C --> D{"result == null?"}

    D -->|"예"| E["null 반환"]

    D -->|"아니요"| F["현재 Processor.process(result)"]

    F --> G["result에 반환값 저장"]

    G --> H{"다음 Processor 존재?"}

    H -->|"예"| C

    H -->|"아니요"| I["최종 result 반환"]
```

이 구조에서 주목할 부분은 result가 null인지 확인하는 과정입니다.

이는 ItemProcessor의 필터링 기능과 연결됩니다.

---

### null 반환과 필터링

CompositeItemProcessor는 중간 Processor가 null을 반환하면 이후 Processor를 실행하지 않습니다.

Spring Batch에서 ItemProcessor가 null을 반환한다는 것은 해당 Item을 필터링한다는 의미입니다.

예를 들어 다음과 같은 Processor가 있다고 가정하겠습니다.

```java
public class FilterItemProcessor
        implements ItemProcessor<String, String> {

    @Override
    public String process(String item) {

        if (item.startsWith("A")) {
            return null;
        }

        return item;
    }
}
```

이 Processor는 A로 시작하는 문자열을 필터링합니다.

다음과 같은 데이터가 있다고 가정하겠습니다.

```text
alpha
beta
apple
cherry
```

첫 번째 Processor에서 대문자로 변환합니다.

```text
ALPHA
BETA
APPLE
CHERRY
```

두 번째 Processor에서 문자열을 추가합니다.

```text
ALPHA-PROCESSED
BETA-PROCESSED
APPLE-PROCESSED
CHERRY-PROCESSED
```

세 번째 Processor에서 A로 시작하는 데이터를 필터링합니다.

```text
ALPHA-PROCESSED  → null

BETA-PROCESSED   → BETA-PROCESSED

APPLE-PROCESSED  → null

CHERRY-PROCESSED → CHERRY-PROCESSED
```

따라서 최종적으로 Writer에 전달되는 데이터는 다음과 같습니다.

```text
BETA-PROCESSED
CHERRY-PROCESSED
```

이처럼 CompositeItemProcessor는 데이터 변환뿐 아니라 필터링 로직도 체이닝할 수 있습니다.

#### 필터링과 Skip의 차이

여기서 중요한 개념이 있습니다.

**필터링과 Skip은 서로 다른 처리입니다.**

| 구분 | Filtering | Skip |
|---|---|---|
| 발생 원인 | Processor에서 null 반환 | 예외 발생 및 Skip 정책 적용 |
| 주요 목적 | 불필요한 데이터 제외 | 처리할 수 없는 데이터 제외 |
| 대표 상황 | 조건에 맞지 않는 데이터 | 잘못된 형식, 검증 오류 |
| Step 통계 | Filter Count 증가 | Skip Count 증가 |
| 예외 필요 여부 | 불필요 | 일반적으로 필요 |
| Writer 전달 | 제외 | 제외 |

예를 들어 특정 고객이 배치 처리 대상이 아니라면 필터링할 수 있습니다.

반면 처리 대상이지만 필수 정보가 누락되어 정상적으로 처리할 수 없다면 예외와 Skip 정책을 고려할 수 있습니다.

---

### 예제

이번에는 CompositeItemProcessor를 사용하여 실제 Spring Batch Job을 구현하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구성하겠습니다.

1. ItemReader에서 item0부터 item9까지 총 10개의 문자열을 반환합니다.
2. 첫 번째 ItemProcessor에서 문자열을 대문자로 변환합니다.
3. 두 번째 ItemProcessor에서 문자열 뒤에 `-PROCESSED`를 추가합니다.
4. CompositeItemProcessor를 이용하여 두 Processor를 연결합니다.
5. Chunk Size를 4로 설정합니다.
6. ItemWriter에서 최종 결과를 로그로 출력합니다.
7. Processor의 실행 순서와 결과를 확인합니다.

전체 처리 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ListItemReader<br/>item0 ~ item9"] --> B["CompositeItemProcessor"]

    B --> C["UppercaseItemProcessor"]

    C --> D["SuffixItemProcessor"]

    D --> E["Chunk"]

    E --> F["ItemWriter"]

    F --> G["최종 결과 로그 출력"]
```

이번 예제는 Java 21, Spring Boot 4.2, Spring Batch 6.1 환경을 기준으로 작성하겠습니다.

---

#### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       │
     │       ├── config
     │       │   └── CompositeProcessorConfig.java
     │       │
     │       └── processor
     │           ├── UppercaseItemProcessor.java
     │           └── SuffixItemProcessor.java
     │
     └── resources
         └── application.yml
```

두 개의 ItemProcessor를 별도의 클래스로 작성하겠습니다.

이후 CompositeItemProcessor에서 두 구현체를 연결하겠습니다.

---

#### 2. Gradle 설정

Spring Boot 4.2 프로젝트의 `build.gradle`을 다음과 같이 구성하겠습니다.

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

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch 및 JDBC 기반 JobRepository |
| H2 | Batch 실행 메타데이터 저장 |
| spring-boot-starter-test | 단위 테스트 및 통합 테스트 지원 |

이번 예제에서는 실제 비즈니스 데이터를 데이터베이스에 저장하지 않습니다.

H2는 JobRepository에서 Job과 Step의 실행 상태를 저장하기 위해 사용합니다.

---

#### 3. 첫 번째 Processor 구현

첫 번째 Processor는 문자열을 대문자로 변환합니다.

`UppercaseItemProcessor.java`

```java
package com.example.batch.processor;

import java.util.Locale;

import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.stereotype.Component;

@Component
public class UppercaseItemProcessor
        implements ItemProcessor<String, String> {

    @Override
    public String process(String item) {

        return item.toUpperCase(Locale.ROOT);
    }
}
```

이 Processor의 입력과 출력 타입은 모두 String입니다.

```java
ItemProcessor<String, String>
```

하지만 반환되는 문자열의 값은 변경됩니다.

예를 들어 다음과 같습니다.

| 입력 | 출력 |
|---|---|
| item0 | ITEM0 |
| item1 | ITEM1 |
| item2 | ITEM2 |

이처럼 첫 번째 Processor는 문자열의 대문자 변환만 담당합니다.

`Locale.ROOT`를 사용하는 이유는 특정 국가나 언어의 대소문자 변환 규칙에 의존하지 않고 일관된 변환을 수행하기 위해서입니다.

---

#### 4. 두 번째 Processor 구현

두 번째 Processor는 첫 번째 Processor의 반환값 뒤에 문자열을 추가합니다.

`SuffixItemProcessor.java`

```java
package com.example.batch.processor;

import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.stereotype.Component;

@Component
public class SuffixItemProcessor
        implements ItemProcessor<String, String> {

    @Override
    public String process(String item) {

        return item + "-PROCESSED";
    }
}
```

이 Processor 역시 입력과 출력 타입은 String입니다.

예를 들어 다음과 같이 동작합니다.

| 입력 | 출력 |
|---|---|
| ITEM0 | ITEM0-PROCESSED |
| ITEM1 | ITEM1-PROCESSED |
| ITEM2 | ITEM2-PROCESSED |

여기서 중요한 점은 두 번째 Processor가 원본 문자열을 전달받는 것이 아니라는 사실입니다.

두 번째 Processor는 **첫 번째 Processor가 대문자로 변환한 문자열을 전달받습니다.**

즉, 다음과 같은 흐름입니다.

```text
item0
    │
    ▼
UppercaseItemProcessor
    │
    ▼
ITEM0
    │
    ▼
SuffixItemProcessor
    │
    ▼
ITEM0-PROCESSED
```

이것이 Processor 체이닝의 핵심입니다.

---

#### 5. CompositeItemProcessor Bean 생성

이제 두 개의 ItemProcessor를 하나로 연결하겠습니다.

```java
@Bean
public CompositeItemProcessor<String, String>
compositeItemProcessor(
        UppercaseItemProcessor uppercaseProcessor,
        SuffixItemProcessor suffixProcessor
) {

    return new CompositeItemProcessorBuilder<String, String>()
            .delegates(
                    uppercaseProcessor,
                    suffixProcessor
            )
            .build();
}
```

여기서 핵심은 다음 부분입니다.

```java
.delegates(
        uppercaseProcessor,
        suffixProcessor
)
```

두 Processor를 순서대로 등록합니다.

따라서 실행 순서는 다음과 같습니다.

```text
1. UppercaseItemProcessor

2. SuffixItemProcessor
```

첫 번째 Processor의 결과가 두 번째 Processor의 입력으로 전달됩니다.

#### List를 사용하는 방법

Processor가 여러 개라면 List 형태로 전달할 수도 있습니다.

```java
@Bean
public CompositeItemProcessor<String, String>
compositeItemProcessor(
        UppercaseItemProcessor uppercaseProcessor,
        SuffixItemProcessor suffixProcessor
) {

    List<ItemProcessor<?, ?>> processors = List.of(
            uppercaseProcessor,
            suffixProcessor
    );

    return new CompositeItemProcessorBuilder<String, String>()
            .delegates(processors)
            .build();
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.List;

import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.support.CompositeItemProcessor;
import org.springframework.batch.infrastructure.item.support.builder.CompositeItemProcessorBuilder;
```

두 방식은 동일한 체이닝 구조를 구성합니다.

---

#### 6. ItemReader 생성

이번에는 ListItemReader를 사용하여 문자열 10개를 반환하겠습니다.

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

필요한 import는 다음과 같습니다.

```java
import java.util.List;
import java.util.stream.IntStream;

import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.support.ListItemReader;
```

이 Reader는 다음과 같이 동작합니다.

```text
read() → item0

read() → item1

read() → item2

...

read() → item9

read() → null
```

마지막에 null을 반환하여 더 이상 읽을 데이터가 없음을 알립니다.

이번에는 데이터 가공 흐름을 확인하는 것이 목적이므로 ListItemReader를 사용하겠습니다.

다만 ListItemReader는 ItemStream을 구현하지 않기 때문에 읽기 위치를 ExecutionContext에 저장하지 않습니다.

따라서 장애 후 정확한 재시작 위치가 필요한 운영 배치에서는 별도의 재시작 가능한 Reader를 사용하는 것이 적절합니다.

---

#### 7. ItemWriter 생성

ItemWriter는 최종적으로 전달받은 문자열을 로그로 출력하겠습니다.

```java
@Bean
public ItemWriter<String> itemWriter() {

    return chunk -> {

        log.info(
                "Writer가 전달받은 Item 수: {}",
                chunk.size()
        );

        for (String item : chunk) {

            log.info(
                    "최종 처리 결과: {}",
                    item
            );
        }
    };
}
```

여기서 ItemWriter는 Chunk 단위로 호출됩니다.

하지만 CompositeItemProcessor는 Item 단위로 실행됩니다.

이 차이를 이해하는 것이 중요합니다.

---

#### 8. Job과 Step 전체 구성

이제 모든 구성 요소를 하나로 연결하겠습니다.

`CompositeProcessorConfig.java`

```java
package com.example.batch.config;

import java.util.List;
import java.util.stream.IntStream;

import com.example.batch.processor.SuffixItemProcessor;
import com.example.batch.processor.UppercaseItemProcessor;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.support.ListItemReader;
import org.springframework.batch.infrastructure.item.support.CompositeItemProcessor;

import org.springframework.batch.infrastructure.item.support.builder.CompositeItemProcessorBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CompositeProcessorConfig {

    private static final Logger log =
            LoggerFactory.getLogger(
                    CompositeProcessorConfig.class
            );

    @Bean
    public Job compositeJob(
            JobRepository jobRepository,
            Step compositeStep
    ) {

        return new JobBuilder(
                "compositeJob",
                jobRepository
        )
                .start(compositeStep)
                .build();
    }

    @Bean
    public Step compositeStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> itemReader,
            CompositeItemProcessor<String, String> compositeItemProcessor,
            ItemWriter<String> itemWriter
    ) {

        return new StepBuilder(
                "compositeStep",
                jobRepository
        )
                .<String, String>chunk(4)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .processor(compositeItemProcessor)
                .writer(itemWriter)
                .build();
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
    public CompositeItemProcessor<String, String>
    compositeItemProcessor(
            UppercaseItemProcessor uppercaseProcessor,
            SuffixItemProcessor suffixProcessor
    ) {

        return new CompositeItemProcessorBuilder<String, String>()
                .delegates(
                        uppercaseProcessor,
                        suffixProcessor
                )
                .build();
    }

    @Bean
    public ItemWriter<String> itemWriter() {

        return chunk -> {

            log.info(
                    "Writer가 전달받은 Item 수: {}",
                    chunk.size()
            );

            for (String item : chunk) {

                log.info(
                        "최종 처리 결과: {}",
                        item
                );
            }
        };
    }
}
```

이번 구성에서 핵심은 다음과 같습니다.

```java
.<String, String>chunk(4)
```

Step의 입력과 출력 타입을 String으로 지정합니다.

Chunk Size는 4입니다.

```java
.processor(compositeItemProcessor)
```

CompositeItemProcessor를 Step에 연결합니다.

이제 Spring Batch는 CompositeItemProcessor를 하나의 ItemProcessor처럼 사용합니다.

하지만 내부에서는 등록된 두 개의 ItemProcessor가 순서대로 실행됩니다.

---

#### 9. Spring Boot 설정

`application.yml` 파일을 작성하겠습니다.

```yaml
spring:
  application:
    name: spring-batch-composite-processor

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

이번 예제에서는 H2 데이터베이스를 사용합니다.

실제 Item 데이터는 ListItemReader에서 제공하므로 별도의 비즈니스 테이블은 필요하지 않습니다.

H2는 Spring Batch의 실행 메타데이터를 저장하는 용도로 사용합니다.

---

#### 10. Spring Boot 실행 클래스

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

이제 애플리케이션을 실행하겠습니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

등록된 Job이 자동 실행되도록 설정되어 있으므로 CompositeItemProcessor를 사용하는 Step이 실행됩니다.

---

#### 11. 실행 결과

이번 예제에서는 총 10개의 Item을 처리합니다.

Chunk Size는 4입니다.

따라서 데이터가 포함된 Chunk는 다음과 같이 구성됩니다.

**첫 번째 Chunk**

```text
item0
item1
item2
item3
```

**두 번째 Chunk**

```text
item4
item5
item6
item7
```

**세 번째 Chunk**

```text
item8
item9
```

각 Item은 CompositeItemProcessor를 통과합니다.

첫 번째 Processor에서 대문자로 변경됩니다.

```text
item0 → ITEM0
item1 → ITEM1
item2 → ITEM2
```

두 번째 Processor에서 문자열이 추가됩니다.

```text
ITEM0 → ITEM0-PROCESSED
ITEM1 → ITEM1-PROCESSED
ITEM2 → ITEM2-PROCESSED
```

최종적으로 Writer에 다음과 같은 로그가 출력됩니다.

```text
Writer가 전달받은 Item 수: 4

최종 처리 결과: ITEM0-PROCESSED
최종 처리 결과: ITEM1-PROCESSED
최종 처리 결과: ITEM2-PROCESSED
최종 처리 결과: ITEM3-PROCESSED

Writer가 전달받은 Item 수: 4

최종 처리 결과: ITEM4-PROCESSED
최종 처리 결과: ITEM5-PROCESSED
최종 처리 결과: ITEM6-PROCESSED
최종 처리 결과: ITEM7-PROCESSED

Writer가 전달받은 Item 수: 2

최종 처리 결과: ITEM8-PROCESSED
최종 처리 결과: ITEM9-PROCESSED
```

총 10개의 Item이 정상적으로 처리되었습니다.

각 호출 횟수를 정리하면 다음과 같습니다.

| 구분 | 호출 횟수 |
|---|---:|
| ItemReader에서 정상 Item 반환 | 10회 |
| CompositeItemProcessor.process() | 10회 |
| UppercaseItemProcessor.process() | 10회 |
| SuffixItemProcessor.process() | 10회 |
| ItemWriter.write() | 3회 |
| 실제 Writer에 전달된 Item | 10건 |

여기서 중요한 점은 CompositeItemProcessor가 하나의 Chunk를 한 번에 처리하는 것이 아니라, 각 Item마다 내부 Processor들을 실행한다는 사실입니다.

---

### 숫자를 추가하는 방식으로 확장하기

앞에서는 문자열 뒤에 `-PROCESSED`를 추가했습니다.

이번에는 각 Processor가 호출될 때마다 숫자를 증가시켜 문자열에 추가하는 방식도 살펴보겠습니다.

#### 첫 번째 Processor

```java
public class FirstProcessor
        implements ItemProcessor<String, String> {

    private int count = 0;

    @Override
    public String process(String item) {

        count++;

        return item.toUpperCase(Locale.ROOT)
                + "-"
                + count;
    }
}
```

첫 번째 Processor는 대문자 변환과 숫자 추가를 수행합니다.

```text
item0 → ITEM0-1

item1 → ITEM1-2

item2 → ITEM2-3
```

#### 두 번째 Processor

```java
public class SecondProcessor
        implements ItemProcessor<String, String> {

    private int count = 0;

    @Override
    public String process(String item) {

        count++;

        return item + "-" + count;
    }
}
```

두 번째 Processor 역시 숫자를 추가합니다.

첫 번째 Processor에서 전달받은 문자열에 다시 숫자를 붙입니다.

따라서 순차적으로 각 Item이 한 번씩 처리된다는 조건에서 다음과 같은 결과가 나옵니다.

| 원본 | 첫 번째 Processor | 두 번째 Processor |
|---|---|---|
| item0 | ITEM0-1 | ITEM0-1-1 |
| item1 | ITEM1-2 | ITEM1-2-2 |
| item2 | ITEM2-3 | ITEM2-3-3 |
| item3 | ITEM3-4 | ITEM3-4-4 |
| item4 | ITEM4-5 | ITEM4-5-5 |
| item5 | ITEM5-6 | ITEM5-6-6 |
| item6 | ITEM6-7 | ITEM6-7-7 |
| item7 | ITEM7-8 | ITEM7-8-8 |
| item8 | ITEM8-9 | ITEM8-9-9 |
| item9 | ITEM9-10 | ITEM9-10-10 |

이 예제에서 숫자를 구분하기 위해 하이픈을 추가했습니다.

만약 하이픈 없이 단순히 문자열을 연결한다면 마지막 데이터는 다음과 같은 형태가 될 수 있습니다.

```text
ITEM91010
```

이러한 결과는 숫자를 계산한 것이 아니라 문자열을 연결했기 때문에 발생합니다.

다만 **Processor 내부에서 count를 증가시키는 방식은 배치의 재시작과 병렬 처리에 적합하지 않을 수 있습니다.**

예를 들어 Retry로 동일한 Item을 다시 처리하면 count가 추가로 증가할 수 있습니다.

또한 여러 스레드가 동일한 Processor를 공유하면 count 값이 예상과 달라질 수 있습니다.

따라서 운영 환경에서는 단순한 카운터보다 Item의 고유 ID나 비즈니스 키를 이용하는 방식이 더 안전합니다.

---

### 서로 다른 타입의 ItemProcessor 연결

CompositeItemProcessor는 반드시 모든 Processor의 입력과 출력 타입이 동일해야 하는 것은 아닙니다.

서로 다른 타입을 가진 ItemProcessor도 연결할 수 있습니다.

예를 들어 다음과 같은 데이터 처리 과정이 있다고 가정하겠습니다.

```text
String
    │
    ▼
Customer
    │
    ▼
CustomerExportDto
    │
    ▼
String
```

첫 번째 Processor는 문자열을 Customer 객체로 변환합니다.

두 번째 Processor는 Customer 객체를 출력용 DTO로 변환합니다.

세 번째 Processor는 DTO를 최종 문자열로 변환합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["String"] --> B["StringToCustomerProcessor"]

    B --> C["Customer"]

    C --> D["CustomerToDtoProcessor"]

    D --> E["CustomerExportDto"]

    E --> F["DtoToStringProcessor"]

    F --> G["String"]

    G --> H["ItemWriter"]
```

이처럼 체이닝을 통해 데이터 타입이 단계적으로 변경될 수 있습니다.

#### 예제 클래스

먼저 두 개의 Record를 정의하겠습니다.

```java
public record Customer(
        Long id,
        String name
) {
}
```

```java
public record CustomerExportDto(
        Long customerId,
        String customerName
) {
}
```

#### 첫 번째 Processor: String → Customer

```java
ItemProcessor<String, Customer> firstProcessor =
        item -> {

            String[] values = item.split(",", -1);

            return new Customer(
                    Long.parseLong(values[0]),
                    values[1]
            );
        };
```

입력 문자열은 다음과 같습니다.

```text
1,Alice
```

반환 결과는 Customer 객체입니다.

```text
Customer(
    id = 1,
    name = Alice
)
```

#### 두 번째 Processor: Customer → CustomerExportDto

```java
ItemProcessor<Customer, CustomerExportDto> secondProcessor =
        customer -> new CustomerExportDto(
                customer.id(),
                customer.name().toUpperCase(Locale.ROOT)
        );
```

반환 결과는 다음과 같습니다.

```text
CustomerExportDto(
    customerId = 1,
    customerName = ALICE
)
```

#### 세 번째 Processor: CustomerExportDto → String

```java
ItemProcessor<CustomerExportDto, String> thirdProcessor =
        dto -> dto.customerId()
                + ":"
                + dto.customerName();
```

최종 결과는 다음과 같습니다.

```text
1:ALICE
```

#### CompositeItemProcessor 연결

세 개의 Processor를 하나로 연결합니다.

```java
CompositeItemProcessor<String, String> compositeProcessor =
        new CompositeItemProcessorBuilder<String, String>()
                .delegates(
                        firstProcessor,
                        secondProcessor,
                        thirdProcessor
                )
                .build();
```

이제 다음 문자열을 처리할 수 있습니다.

```java
String result =
        compositeProcessor.process("1,Alice");
```

예상 결과는 다음과 같습니다.

```text
1:ALICE
```

이렇게 CompositeItemProcessor는 서로 다른 타입을 가진 Processor들을 하나의 파이프라인으로 연결할 수 있습니다.

---

### 제네릭 타입을 사용할 때 주의할 점

CompositeItemProcessor의 Builder는 다음과 같이 사용합니다.

```java
CompositeItemProcessorBuilder<I, O>
```

여기서 I는 CompositeItemProcessor의 최초 입력 타입입니다.

O는 마지막 Processor의 출력 타입입니다.

예를 들어 다음과 같은 체인이 있다고 가정하겠습니다.

```text
String
    │
    ▼
Customer
    │
    ▼
CustomerExportDto
```

CompositeItemProcessor의 타입은 다음과 같이 선언합니다.

```java
CompositeItemProcessor<String, CustomerExportDto>
```

반면 각 Processor의 타입은 다음과 같습니다.

```java
ItemProcessor<String, Customer>
```

```java
ItemProcessor<Customer, CustomerExportDto>
```

이처럼 이전 Processor의 출력 타입과 다음 Processor의 입력 타입이 연결되어야 합니다.

#### 잘못된 타입 연결

다음과 같은 구조를 생각해 보겠습니다.

```text
Processor 1

String → Customer
```

```text
Processor 2

Integer → String
```

첫 번째 Processor의 출력은 Customer입니다.

하지만 두 번째 Processor는 Integer를 입력받도록 선언되어 있습니다.

따라서 정상적인 체이닝이 불가능합니다.

문제는 CompositeItemProcessorBuilder의 `delegates()`가 다음과 같은 타입의 목록을 받는다는 점입니다.

```java
List<? extends ItemProcessor<?, ?>>
```

이러한 구조에서는 각 Processor 사이의 모든 타입 호환성이 컴파일 단계에서 검증되는 것은 아닙니다.

따라서 잘못된 타입을 연결하면 실행 중 `ClassCastException` 등의 오류가 발생할 수 있습니다.

**CompositeItemProcessor를 사용할 때는 전체 입력과 출력 타입뿐 아니라 인접한 Processor의 타입 호환성도 확인해야 합니다.**

---

### Processor의 순서가 중요한 이유

CompositeItemProcessor는 delegates에 등록된 순서대로 Processor를 실행합니다.

따라서 Processor의 순서를 변경하면 결과가 달라질 수 있습니다.

예를 들어 다음 두 Processor가 있다고 가정하겠습니다.

첫 번째는 문자열을 대문자로 변경합니다.

```java
ItemProcessor<String, String> uppercaseProcessor =
        item -> item.toUpperCase(Locale.ROOT);
```

두 번째는 소문자 `a`로 시작하는 문자열을 필터링합니다.

```java
ItemProcessor<String, String> filterProcessor =
        item -> item.startsWith("a") ? null : item;
```

이 두 Processor의 순서를 비교하겠습니다.

#### 필터링 후 대문자 변환

```text
alpha
    │
    ▼
filterProcessor
    │
    ▼
null
```

alpha는 소문자 a로 시작하므로 필터링됩니다.

따라서 대문자 변환은 수행되지 않습니다.

#### 대문자 변환 후 필터링

```text
alpha
    │
    ▼
uppercaseProcessor
    │
    ▼
ALPHA
    │
    ▼
filterProcessor
    │
    ▼
ALPHA
```

대문자로 변환한 이후에는 소문자 a로 시작하지 않습니다.

따라서 필터링되지 않습니다.

같은 Processor를 사용하더라도 실행 순서에 따라 결과가 달라지는 것입니다.

따라서 CompositeItemProcessor의 delegates 순서는 단순한 설정 순서가 아니라 비즈니스 처리 순서입니다.

---

### 필터링을 포함한 CompositeItemProcessor 구현

이번에는 세 개의 Processor를 연결하겠습니다.

처리 과정은 다음과 같습니다.

```text
문자열 입력
    │
    ▼
대문자 변환
    │
    ▼
문자열 추가
    │
    ▼
A로 시작하는 데이터 필터링
    │
    ▼
ItemWriter
```

예제 코드는 다음과 같습니다.

```java
ItemProcessor<String, String> uppercaseProcessor =
        item -> item.toUpperCase(Locale.ROOT);

ItemProcessor<String, String> suffixProcessor =
        item -> item + "-PROCESSED";

ItemProcessor<String, String> filterProcessor =
        item -> item.startsWith("A")
                ? null
                : item;

CompositeItemProcessor<String, String> compositeProcessor =
        new CompositeItemProcessorBuilder<String, String>()
                .delegates(
                        uppercaseProcessor,
                        suffixProcessor,
                        filterProcessor
                )
                .build();
```

이제 다음 데이터를 전달하겠습니다.

```text
alpha
beta
apple
cherry
```

각 데이터의 처리 결과는 다음과 같습니다.

| 입력 | 대문자 변환 | 문자열 추가 | 필터링 결과 |
|---|---|---|---|
| alpha | ALPHA | ALPHA-PROCESSED | null |
| beta | BETA | BETA-PROCESSED | BETA-PROCESSED |
| apple | APPLE | APPLE-PROCESSED | null |
| cherry | CHERRY | CHERRY-PROCESSED | CHERRY-PROCESSED |

따라서 Writer에는 다음 두 건만 전달됩니다.

```text
BETA-PROCESSED
CHERRY-PROCESSED
```

이때 Spring Batch의 처리 통계는 개념적으로 다음과 같습니다.

| 항목 | 건수 |
|---|---:|
| Read Count | 4 |
| Filter Count | 2 |
| Write Count | 2 |
| Processor 오류 | 0 |

필터링된 데이터는 오류가 아니므로 Skip Count가 증가하지 않습니다.

---

### 중간 Processor가 null을 반환하면 어떻게 될까?

이번에는 두 번째 Processor에서 필터링이 발생한다고 가정하겠습니다.

```text
Processor 1
    │
    ▼
Processor 2
    │
    ▼
null
    │
    ▼
Processor 3
```

이 경우 세 번째 Processor는 실행될까요?

**실행되지 않습니다.**

CompositeItemProcessor는 중간 Processor가 null을 반환하면 해당 Item의 나머지 처리를 중단합니다.

이를 코드로 확인해 보겠습니다.

```java
AtomicInteger thirdCallCount =
        new AtomicInteger();

ItemProcessor<String, String> first =
        item -> item.toUpperCase(Locale.ROOT);

ItemProcessor<String, String> second =
        item -> item.startsWith("A")
                ? null
                : item;

ItemProcessor<String, String> third =
        item -> {

            thirdCallCount.incrementAndGet();

            return item + "-DONE";
        };

CompositeItemProcessor<String, String> composite =
        new CompositeItemProcessorBuilder<String, String>()
                .delegates(
                        first,
                        second,
                        third
                )
                .build();
```

다음 데이터를 처리합니다.

```java
String result =
        composite.process("alpha");
```

첫 번째 Processor는 alpha를 ALPHA로 변경합니다.

두 번째 Processor는 A로 시작하는 문자열이므로 null을 반환합니다.

따라서 세 번째 Processor는 실행되지 않습니다.

```text
alpha
    │
    ▼
ALPHA
    │
    ▼
null
    │
    ▼
처리 종료
```

결과는 다음과 같습니다.

```java
result == null
```

그리고 세 번째 Processor의 호출 횟수는 0입니다.

```java
thirdCallCount.get() == 0
```

이러한 특성을 이용하면 불필요한 후속 데이터 처리 비용을 줄일 수 있습니다.

예를 들어 필터링 이후에 복잡한 계산이나 외부 API 호출이 존재한다면 필터링을 먼저 수행하는 것이 효율적일 수 있습니다.

단, 필터링 조건을 평가하는 데 필요한 데이터 변환은 먼저 수행해야 합니다.

---

### CompositeItemProcessor 단위 테스트

이제 CompositeItemProcessor의 처리 결과를 직접 검증하겠습니다.

이번에는 다음 사항을 확인합니다.

- 첫 번째 Processor의 결과가 두 번째 Processor에 전달되는가?
- Processor가 설정된 순서대로 실행되는가?
- 최종 반환값이 올바른가?
- 중간 Processor에서 null을 반환하면 이후 Processor가 실행되지 않는가?

#### 기본 체이닝 테스트

```java
package com.example.batch;

import java.util.Locale;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.batch.infrastructure.item.support.CompositeItemProcessor;

import org.springframework.batch.infrastructure.item.support.builder.CompositeItemProcessorBuilder;

import static org.junit.jupiter.api.Assertions.assertEquals;

class CompositeItemProcessorTest {

    @Test
    void 여러_Processor의_결과가_순서대로_연결된다()
            throws Exception {

        ItemProcessor<String, String> first =
                item -> item.toUpperCase(Locale.ROOT);

        ItemProcessor<String, String> second =
                item -> item + "-PROCESSED";

        CompositeItemProcessor<String, String> composite =
                new CompositeItemProcessorBuilder<String, String>()
                        .delegates(
                                first,
                                second
                        )
                        .build();

        String result =
                composite.process("item0");

        assertEquals(
                "ITEM0-PROCESSED",
                result
        );
    }
}
```

이 테스트에서는 Spring Batch Job을 실행하지 않습니다.

CompositeItemProcessor를 직접 생성하여 process() 결과만 확인합니다.

이러한 방식은 각 Processor의 가공 로직을 빠르게 검증하는 데 유용합니다.

#### 필터링 테스트

```java
@Test
void 중간_Processor가_null을_반환하면_이후_Processor를_실행하지_않는다()
        throws Exception {

    AtomicInteger callCount =
            new AtomicInteger();

    ItemProcessor<String, String> first =
            item -> item.toUpperCase(Locale.ROOT);

    ItemProcessor<String, String> filter =
            item -> item.startsWith("A")
                    ? null
                    : item;

    ItemProcessor<String, String> third =
            item -> {

                callCount.incrementAndGet();

                return item + "-DONE";
            };

    CompositeItemProcessor<String, String> composite =
            new CompositeItemProcessorBuilder<String, String>()
                    .delegates(
                            first,
                            filter,
                            third
                    )
                    .build();

    String result =
            composite.process("alpha");

    assertNull(result);

    assertEquals(
            0,
            callCount.get()
    );
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.batch.infrastructure.item.support.CompositeItemProcessor;

import org.springframework.batch.infrastructure.item.support.builder.CompositeItemProcessorBuilder;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
```

이 테스트를 통해 null이 반환된 이후에는 다음 Processor가 실행되지 않는다는 사실을 확인할 수 있습니다.

---

### 실무에서의 활용

#### 1. 데이터 정규화와 검증을 분리하자

실무에서는 원본 데이터를 검증하기 전에 정규화해야 하는 경우가 많습니다.

예를 들어 고객의 이메일 주소가 다음과 같이 전달되었다고 가정하겠습니다.

```text
  USER@EXAMPLE.COM
```

먼저 앞뒤 공백을 제거할 수 있습니다.

```text
USER@EXAMPLE.COM
```

이후 이메일 형식을 검증합니다.

그다음 필요한 비즈니스 정책에 따라 도메인 객체로 변환할 수 있습니다.

```mermaid
flowchart TD
    A["원본 이메일"] --> B["공백 제거"]

    B --> C["형식 검증"]

    C --> D["비즈니스 규칙 확인"]

    D --> E["Customer 객체 생성"]

    E --> F["ItemWriter"]
```

이러한 방식은 각 Processor가 하나의 책임만 담당하도록 구성하는 데 도움이 됩니다.

다만 이메일의 대소문자 처리와 같은 세부 규칙은 서비스 정책에 따라 결정해야 합니다.

---

#### 2. 데이터 검증 실패와 필터링을 구분하자

어떤 데이터는 정상적인 데이터이지만 배치 처리 대상이 아닐 수 있습니다.

예를 들어 특정 상태의 주문만 처리한다고 가정하겠습니다.

```text
READY
COMPLETED
CANCELED
```

이번 배치에서는 READY 상태의 주문만 처리한다고 가정하겠습니다.

COMPLETED나 CANCELED 상태는 처리 대상에서 제외할 수 있습니다.

이 경우 ItemProcessor에서 null을 반환하는 필터링을 사용할 수 있습니다.

반면 주문 데이터의 금액이 잘못되었거나 필수값이 누락된 경우에는 예외를 발생시키는 것이 적절할 수 있습니다.

이처럼 비즈니스 정책에 따른 제외와 데이터 오류를 구분하는 것이 중요합니다.

---

#### 3. Processor의 실행 순서를 명확하게 관리하자

CompositeItemProcessor는 등록 순서대로 실행됩니다.

따라서 Processor를 구성할 때는 처리 순서를 명확하게 정의해야 합니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
금액 검증
    │
    ▼
할인 계산
    │
    ▼
세금 계산
    │
    ▼
최종 금액 생성
```

이러한 구조에서는 할인 계산과 세금 계산의 순서가 비즈니스 결과에 영향을 줄 수 있습니다.

따라서 Processor의 순서를 변경한다면 단순한 리팩터링이 아니라 비즈니스 규칙 변경으로 이어질 수 있다는 점을 고려해야 합니다.

---

#### 4. 상태를 가지는 Processor는 신중하게 사용하자

앞서 살펴본 숫자 증가 예제는 내부적으로 count 값을 관리합니다.

```java
private int count = 0;
```

이러한 상태를 가진 Processor는 재시작이나 병렬 처리에서 문제가 발생할 수 있습니다.

예를 들어 같은 Item이 Retry로 다시 처리되면 count가 한 번 더 증가할 수 있습니다.

따라서 다음과 같은 형태의 Processor가 더 안전할 수 있습니다.

```java
@Override
public String process(String item) {

    return item.toUpperCase(Locale.ROOT);
}
```

동일한 입력에 대해 동일한 결과를 반환하기 때문입니다.

가능하면 Processor는 외부 상태에 의존하지 않는 순수 함수와 유사하게 설계하는 것이 좋습니다.

---

#### 5. ItemProcessor는 Retry 과정에서 다시 실행될 수 있다

Spring Batch는 예외 처리 정책에 따라 ItemProcessor를 다시 실행할 수 있습니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
Processor 1
    │
    ▼
Processor 2
    │
    ▼
Processor 3
```

세 번째 Processor에서 예외가 발생하면 Retry 과정에서 앞선 Processor의 작업이 다시 실행될 수 있습니다.

따라서 Processor 내부에서 외부 API 호출이나 데이터베이스 변경을 수행한다면 중복 실행 문제가 발생할 수 있습니다.

특히 다음과 같은 작업은 주의해야 합니다.

| 작업 | 위험 |
|---|---|
| 랜덤 UUID 생성 | Retry 시 다른 값 생성 |
| 현재 시간 사용 | Retry 시 결과 변경 |
| 외부 API 호출 | 중복 요청 |
| DB INSERT | 중복 저장 |
| 공유 카운터 증가 | 상태 불일치 |
| 파일 기록 | 중복 기록 |

가능하면 ItemProcessor는 데이터 변환과 검증에 집중하도록 설계하고, 실제 저장 작업은 ItemWriter에서 담당하도록 역할을 분리하는 것이 좋습니다.

---

#### 6. UUID 생성은 재처리 시점을 고려해야 한다

CompositeItemProcessor에서는 중간 Processor가 UUID를 생성할 수도 있습니다.

```java
ItemProcessor<String, String> uuidProcessor =
        item -> item + "-" + UUID.randomUUID();
```

하지만 동일한 Item이 재처리된다면 매번 다른 UUID가 생성됩니다.

예를 들어 다음과 같습니다.

```text
첫 번째 처리

ITEM0-UUID_A
```

```text
Retry 처리

ITEM0-UUID_B
```

이러한 특성이 허용되는 데이터라면 문제가 없을 수 있습니다.

하지만 UUID를 데이터베이스의 고유 식별자로 사용한다면 중복 데이터가 생성될 위험이 있습니다.

따라서 재시작과 Retry가 가능한 배치에서는 원본 데이터의 고유 키를 이용하거나, 한 번 생성한 식별자를 안정적으로 재사용하는 구조를 고려해야 합니다.

---

#### 7. 중간 타입을 명확하게 정의하자

CompositeItemProcessor를 이용하면 여러 타입을 연결할 수 있습니다.

하지만 타입이 너무 복잡하게 연결되면 유지보수가 어려워질 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
String
    │
    ▼
Map
    │
    ▼
Object
    │
    ▼
Customer
    │
    ▼
CustomerEntity
```

이러한 구조에서는 각 단계에서 어떤 데이터가 존재하는지 이해하기 어려울 수 있습니다.

따라서 가능하면 의미 있는 DTO나 Record를 정의하는 것이 좋습니다.

```text
RawCustomerRecord
    │
    ▼
ValidatedCustomer
    │
    ▼
CustomerEntity
```

이러한 방식은 데이터 변환의 목적과 타입을 명확하게 표현하는 데 도움이 됩니다.

---

#### 8. 불필요한 객체 생성을 줄이자

CompositeItemProcessor는 여러 Processor를 연결합니다.

그런데 각 Processor에서 매번 새로운 객체를 생성하면 객체 생성 비용이 증가할 수 있습니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
Processor 1 → DTO 생성

Processor 2 → 새로운 DTO 생성

Processor 3 → 또 다른 DTO 생성
```

대량 데이터 처리에서는 이러한 객체 생성 비용이 누적될 수 있습니다.

하지만 성능만을 이유로 모든 Processor에서 동일한 객체를 변경하는 방식이 항상 좋은 것은 아닙니다.

가변 객체를 공유하면 의도하지 않은 상태 변경 문제가 발생할 수 있기 때문입니다.

따라서 불변 객체를 사용하는 장점과 객체 생성 비용을 함께 고려해야 합니다.

---

#### 9. 대용량 배치에서는 Processor별 처리 시간을 측정하자

CompositeItemProcessor는 여러 Processor를 순차적으로 실행합니다.

따라서 전체 처리 시간은 각 Processor의 처리 비용에 영향을 받습니다.

예를 들어 다음과 같은 처리 시간이 발생한다고 가정하겠습니다.

| Processor | Item당 처리 시간 |
|---|---:|
| 문자열 정규화 | 1ms |
| 데이터 검증 | 2ms |
| 외부 API 조회 | 30ms |
| DTO 변환 | 1ms |

이 경우 전체 처리 시간에서 외부 API 조회가 가장 큰 비중을 차지합니다.

따라서 성능을 개선하려면 단순히 Chunk Size를 변경하는 것보다 어떤 Processor가 병목인지 먼저 확인하는 것이 좋습니다.

다만 위 숫자는 설명을 위한 가상의 예시입니다.

실제 처리 시간은 데이터 크기와 실행 환경에 따라 달라집니다.

---

#### 10. 필터링은 가능한 한 효율적인 위치에 배치하자

예를 들어 다음과 같은 Processor가 있다고 가정하겠습니다.

```text
Processor 1 → 데이터 검증

Processor 2 → 외부 API 호출

Processor 3 → 필터링
```

그런데 필터링 대상인지를 외부 API 호출 전에 판단할 수 있다면 다음과 같이 순서를 변경할 수 있습니다.

```text
Processor 1 → 데이터 검증

Processor 2 → 필터링

Processor 3 → 외부 API 호출
```

이렇게 하면 필터링된 Item에 대해서는 불필요한 외부 API 호출을 수행하지 않을 수 있습니다.

하지만 모든 필터링을 무조건 가장 앞에 배치하는 것이 좋은 것은 아닙니다.

필터링 조건을 판단하는 데 필요한 전처리나 검증은 먼저 수행해야 합니다.

따라서 Processor의 의존관계와 처리 비용을 함께 고려하여 순서를 결정해야 합니다.

---

#### 11. ItemStream이나 Listener를 구현한 Processor는 등록 방식을 확인하자

CompositeItemProcessor는 여러 Processor에 처리를 위임합니다.

그런데 내부 Processor가 ItemStream이나 StepListener를 구현한다면 추가적인 설정이 필요할 수 있습니다.

예를 들어 특정 Processor가 다음 인터페이스를 구현한다고 가정하겠습니다.

```java
public class StatefulProcessor
        implements ItemProcessor<String, String>, ItemStream {
    // ...
}
```

ItemStream은 다음과 같은 생명주기를 제공합니다.

```text
open()
    │
    ▼
update()
    │
    ▼
close()
```

하지만 CompositeItemProcessor 자체는 ItemStream을 구현하지 않습니다.

따라서 CompositeItemProcessor 내부에 등록된 Processor가 ItemStream을 구현하더라도 Step에서 자동으로 해당 Processor의 생명주기를 관리한다고 가정해서는 안 됩니다.

필요한 경우 다음과 같이 해당 Processor를 Step에 명시적으로 등록할 수 있습니다.

```java
return new StepBuilder(
        "compositeStep",
        jobRepository
)
        .<String, String>chunk(100)
        .transactionManager(transactionManager)
        .reader(reader)
        .processor(compositeProcessor)
        .writer(writer)
        .stream(statefulProcessor)
        .build();
```

이러한 설정을 통해 Step이 해당 ItemStream의 상태를 관리하도록 연결할 수 있습니다.

단, Listener 인터페이스를 구현한 경우에는 Listener로 별도 등록해야 합니다.

---

#### 12. Processor 단위 테스트와 전체 체인 테스트를 함께 작성하자

CompositeItemProcessor를 사용하는 경우 테스트는 두 가지 수준으로 구성하는 것이 좋습니다.

첫 번째는 개별 Processor의 단위 테스트입니다.

```text
UppercaseItemProcessorTest

SuffixItemProcessorTest

FilterItemProcessorTest
```

두 번째는 전체 체인의 동작을 검증하는 테스트입니다.

```text
CompositeItemProcessorTest
```

개별 테스트에서는 각 Processor가 자신의 역할을 올바르게 수행하는지 확인합니다.

전체 체인 테스트에서는 다음 사항을 확인합니다.

- 실행 순서가 정확한가?
- 이전 결과가 다음 Processor에 전달되는가?
- 중간 타입이 호환되는가?
- null 반환 시 후속 처리가 중단되는가?
- 최종 결과가 올바른가?

이렇게 테스트를 분리하면 특정 Processor를 수정했을 때 발생할 수 있는 문제를 빠르게 발견할 수 있습니다.

---

### CompositeItemProcessor와 ClassifierCompositeItemProcessor 비교

Spring Batch는 여러 Processor를 활용하기 위한 또 다른 구현체로 `ClassifierCompositeItemProcessor`를 제공합니다.

두 구현체는 모두 여러 ItemProcessor를 활용하지만 처리 방식은 다릅니다.

#### CompositeItemProcessor

CompositeItemProcessor는 등록된 Processor를 순서대로 실행합니다.

```text
Item
    │
    ▼
Processor 1
    │
    ▼
Processor 2
    │
    ▼
Processor 3
    │
    ▼
ItemWriter
```

모든 Item은 필터링으로 중간 종료되지 않는 한 동일한 Processor 체인을 통과합니다.

#### ClassifierCompositeItemProcessor

ClassifierCompositeItemProcessor는 Item의 조건에 따라 적절한 Processor 하나를 선택하여 실행합니다.

```mermaid
flowchart TD
    A["Item"] --> B["Classifier"]

    B --> C{"Item 분류"}

    C -->|"주문"| D["OrderItemProcessor"]

    C -->|"결제"| E["PaymentItemProcessor"]

    C -->|"환불"| F["RefundItemProcessor"]

    D --> G["ItemWriter"]
    E --> G
    F --> G
```

따라서 두 구현체의 목적은 다릅니다.

| 구분 | CompositeItemProcessor | ClassifierCompositeItemProcessor |
|---|---|---|
| 처리 방식 | 여러 Processor를 순서대로 실행 | 조건에 따라 Processor 선택 |
| 핵심 개념 | Chaining | Routing |
| Processor 실행 | 연결된 Processor 순차 실행 | 선택된 Processor 실행 |
| 주요 설정 | delegates | classifier |
| 사용 목적 | 단계별 데이터 변환 | 데이터 유형별 처리 분기 |
| 대표 예시 | 정규화 → 검증 → 변환 | 주문 → 주문 Processor, 결제 → 결제 Processor |

정리하면 다음과 같습니다.

**여러 Processor를 순서대로 연결해야 한다면 CompositeItemProcessor를 사용합니다.**

**Item의 유형이나 조건에 따라 서로 다른 Processor를 실행해야 한다면 ClassifierCompositeItemProcessor를 사용합니다.**

두 구현체는 대체 관계라기보다 서로 다른 처리 구조를 제공합니다.

---

### 버전별 주요 차이

Spring Batch 5.x와 6.x에서는 관련 클래스의 패키지가 변경되었습니다.

| 항목 | Spring Batch 5.x | Spring Batch 6.x |
|---|---|---|
| ItemProcessor | `org.springframework.batch.item` | `org.springframework.batch.infrastructure.item` |
| CompositeItemProcessor | `org.springframework.batch.item.support` | `org.springframework.batch.infrastructure.item.support` |
| CompositeItemProcessorBuilder | `org.springframework.batch.item.support.builder` | `org.springframework.batch.infrastructure.item.support.builder` |
| delegates() | 지원 | 지원 |
| Builder 기반 생성 | 지원 | 지원 |
| null 필터링 | 지원 | 지원 |
| Chunk 기반 Step | 지원 | 지원 |

Spring Batch 6.x에서는 다음 import를 사용합니다.

```java
import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.batch.infrastructure.item.support.CompositeItemProcessor;

import org.springframework.batch.infrastructure.item.support.builder.CompositeItemProcessorBuilder;
```

Spring Batch 5.x에서는 다음 import를 사용합니다.

```java
import org.springframework.batch.item.ItemProcessor;

import org.springframework.batch.item.support.CompositeItemProcessor;

import org.springframework.batch.item.support.builder.CompositeItemProcessorBuilder;
```

또한 Spring Batch 6.x에서는 다음과 같이 Chunk 기반 Step을 구성할 수 있습니다.

```java
return new StepBuilder(
        "compositeStep",
        jobRepository
)
        .<String, String>chunk(100)
        .transactionManager(transactionManager)
        .reader(reader)
        .processor(compositeProcessor)
        .writer(writer)
        .build();
```

기존 Spring Batch 5.x에서 사용하던 `chunk(int, transactionManager)` 방식은 Spring Batch 6.x에서 Deprecated 처리되었습니다.

따라서 Spring Batch 6.x에서는 `chunk(int)` 이후 `transactionManager()`를 명시적으로 설정하는 방식을 사용하는 것이 적절합니다.

---

### 전체 구조

지금까지 살펴본 CompositeItemProcessor의 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ItemReader"]

    C --> D["Item 반환"]

    D --> E["CompositeItemProcessor"]

    E --> F["Processor 1"]

    F --> G["첫 번째 변환 결과"]

    G --> H["Processor 2"]

    H --> I["두 번째 변환 결과"]

    I --> J["Processor N"]

    J --> K{"최종 결과"}

    K -->|"null"| L["필터링"]

    K -->|"정상 Item"| M["Chunk에 저장"]

    M --> N["ItemWriter"]

    L --> O["다음 Item 처리"]

    N --> P["데이터 저장"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| ItemReader | 데이터를 하나씩 반환 |
| CompositeItemProcessor | 여러 Processor의 실행 흐름 관리 |
| delegates | 연결할 Processor 목록 |
| ItemProcessor 1 | 첫 번째 데이터 가공 |
| ItemProcessor 2 | 두 번째 데이터 가공 |
| ItemProcessor N | 마지막 데이터 가공 |
| process() | Item을 전달받아 변환 |
| null 반환 | 해당 Item 필터링 |
| Chunk | 최종 처리된 Item을 모아 저장 |
| ItemWriter | 최종 데이터를 기록 |

CompositeItemProcessor에서 가장 중요한 것은 이전 Processor의 반환값을 다음 Processor의 입력값으로 연결한다는 사실입니다.

Spring Batch는 ItemReader가 반환한 Item을 CompositeItemProcessor에 전달합니다.

CompositeItemProcessor는 delegates에 등록된 ItemProcessor를 순서대로 실행합니다.

각 Processor는 이전 단계에서 반환된 Item을 가공합니다.

마지막 Processor의 반환값이 최종 결과가 됩니다.

중간에 null이 반환된다면 이후 Processor의 실행은 중단되고 해당 Item은 필터링됩니다.

모든 Item의 처리 결과는 Spring Batch의 Chunk 처리 구조에 따라 Writer로 전달됩니다.

---

### 정리

Spring Batch의 `CompositeItemProcessor`는 여러 ItemProcessor를 하나의 처리 흐름으로 연결하기 위한 구현체입니다.

CompositeItemProcessor는 ItemProcessor 인터페이스를 구현하며, 여러 ItemProcessor를 delegates에 등록하여 순차적으로 실행합니다.

이때 이전 Processor의 반환값이 다음 Processor의 입력값으로 전달됩니다.

예를 들어 다음과 같은 구조를 구성할 수 있습니다.

```text
item0
    │
    ▼
대문자 변환
    │
    ▼
ITEM0
    │
    ▼
문자열 추가
    │
    ▼
ITEM0-PROCESSED
    │
    ▼
ItemWriter
```

CompositeItemProcessor를 사용하면 여러 데이터 변환 작업을 개별 Processor로 분리하면서 하나의 파이프라인으로 실행할 수 있습니다.

또한 입력 타입과 출력 타입이 서로 다른 Processor도 연결할 수 있습니다.

예를 들어 다음과 같습니다.

```text
String → Customer → CustomerExportDto → String
```

다만 각 Processor의 입력과 출력 타입이 서로 호환되어야 합니다.

Builder는 중간 Processor 사이의 모든 타입 호환성을 컴파일 단계에서 보장하지 않으므로 실제 실행 결과를 테스트해야 합니다.

또한 중간 Processor가 null을 반환하면 해당 Item의 처리가 종료되며, 이후 Processor는 실행되지 않습니다.

이러한 기능을 이용하면 데이터 정규화, 검증, 변환, 필터링 작업을 하나의 처리 흐름으로 구성할 수 있습니다.

실무에서는 Processor를 가능한 한 무상태로 설계하는 것이 좋습니다.

내부 카운터, 랜덤 UUID, 현재 시간, 외부 API 호출처럼 실행할 때마다 결과가 달라질 수 있는 로직은 Retry나 재시작 과정에서 문제를 발생시킬 수 있기 때문입니다.

또한 Processor의 실행 순서는 비즈니스 결과에 직접적인 영향을 줄 수 있으므로 명확하게 관리해야 합니다.

마지막으로 CompositeItemProcessor와 ClassifierCompositeItemProcessor는 서로 다른 목적을 가지고 있습니다.

CompositeItemProcessor는 여러 Processor를 순서대로 실행하는 체이닝 구조입니다.

ClassifierCompositeItemProcessor는 Item의 조건에 따라 실행할 Processor를 선택하는 라우팅 구조입니다.

따라서 여러 단계의 데이터 가공이 필요하다면 CompositeItemProcessor가 적합하고, 데이터 유형에 따라 서로 다른 처리가 필요하다면 ClassifierCompositeItemProcessor를 고려할 수 있습니다.

#### 한 줄 요약

**CompositeItemProcessor는 여러 ItemProcessor를 delegates에 등록한 순서대로 실행하고, 이전 Processor의 반환값을 다음 Processor에 전달하는 Spring Batch의 체이닝 구현체로, 데이터 가공 로직을 단계별로 분리하여 재사용할 수 있으며 null 필터링, 타입 호환성, 실행 순서, 멱등성 및 재시작 안정성을 함께 고려해야 합니다.**

## ClassifierCompositeItemProcessor


### Spring Batch ClassifierCompositeItemProcessor의 개념과 내부 동작 및 조건별 ItemProcessor 라우팅 구현

Spring Batch는 ItemReader가 읽어온 데이터를 가공하거나 변환하기 위한 `ItemProcessor` 인터페이스를 제공합니다.

ItemProcessor는 데이터를 전달받아 필요한 처리를 수행하고, 그 결과를 ItemWriter에 전달하는 역할을 담당합니다.

일반적인 ItemProcessor는 다음과 같은 형태로 구현합니다.

```java
public class CustomItemProcessor
        implements ItemProcessor<String, String> {

    @Override
    public String process(String item) {

        return item.toUpperCase();
    }
}
```

이 구현체는 문자열을 전달받아 대문자로 변환합니다.

예를 들어 다음과 같이 동작합니다.

```text
입력: item1

처리: toUpperCase()

출력: ITEM1
```

그런데 실제 서비스에서는 모든 데이터에 동일한 처리를 수행하는 것이 아니라, **데이터의 종류나 상태에 따라 서로 다른 비즈니스 로직을 실행해야 하는 경우**가 있습니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

| ID | 데이터 유형 | 필요한 처리 |
|---:|---|---|
| 1 | 주문 | 주문 처리 |
| 2 | 결제 | 결제 처리 |
| 3 | 환불 | 환불 처리 |

각 데이터는 서로 다른 비즈니스 로직을 실행해야 합니다.

주문 데이터는 주문 처리 로직으로 전달하고, 결제 데이터는 결제 처리 로직으로 전달해야 합니다.

환불 데이터는 환불 처리 로직으로 전달해야 합니다.

가장 단순한 방법은 하나의 ItemProcessor에서 조건문을 사용하는 것입니다.

```java
@Override
public ProcessInfo process(ProcessInfo item) {

    if (item.id() == 1) {

        // 주문 처리

    } else if (item.id() == 2) {

        // 결제 처리

    } else if (item.id() == 3) {

        // 환불 처리
    }

    return item;
}
```

이 방식도 동작할 수 있습니다.

하지만 처리해야 할 데이터 종류가 증가하면 조건문도 계속 늘어납니다.

또한 하나의 ItemProcessor에서 여러 비즈니스 로직을 관리하기 때문에 클래스의 책임이 많아지고 유지보수가 어려워질 수 있습니다.

이러한 문제를 해결하기 위해 Spring Batch는 `ClassifierCompositeItemProcessor`를 제공합니다.

ClassifierCompositeItemProcessor는 **Classifier를 이용하여 데이터의 특성에 맞는 ItemProcessor를 선택하고, 선택된 ItemProcessor에 실제 데이터 처리를 위임하는 구현체**입니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["ClassifierCompositeItemProcessor"]

    B --> C["Classifier"]

    C --> D{"데이터 분류"}

    D -->|"ID = 1"| E["ItemProcessor 1"]
    D -->|"ID = 2"| F["ItemProcessor 2"]
    D -->|"ID = 3"| G["ItemProcessor 3"]

    E --> H["ItemWriter"]
    F --> H
    G --> H
```

이처럼 ClassifierCompositeItemProcessor는 여러 ItemProcessor를 준비해 두고, Item의 조건에 따라 적절한 구현체를 선택하여 실행합니다.

---

### 개념

#### ClassifierCompositeItemProcessor란?

`ClassifierCompositeItemProcessor<I, O>`는 여러 ItemProcessor 중에서 입력 데이터에 적합한 구현체 하나를 선택하여 실행하는 Spring Batch의 ItemProcessor입니다.

이때 어떤 ItemProcessor를 선택할지 결정하는 객체가 `Classifier`입니다.

Classifier는 분류자라는 의미를 가지고 있습니다.

즉, 전달받은 객체를 분석하여 적절한 처리 대상을 결정하는 역할을 합니다.

예를 들어 다음과 같이 세 개의 ItemProcessor가 있다고 가정하겠습니다.

```text
ItemProcessor 1

ItemProcessor 2

ItemProcessor 3
```

그리고 전달받은 데이터에 다음과 같은 ID가 존재합니다.

```text
ProcessInfo(id=1)

ProcessInfo(id=2)

ProcessInfo(id=3)
```

Classifier는 ID를 확인하여 적절한 ItemProcessor를 반환하도록 구현할 수 있습니다.

```text
ID = 1 → ItemProcessor 1

ID = 2 → ItemProcessor 2

ID = 3 → ItemProcessor 3
```

여기서 중요한 점은 **Classifier가 데이터 자체를 처리하는 것이 아니라, 데이터를 처리할 ItemProcessor를 선택한다는 사실**입니다.

데이터의 실제 가공이나 변환은 Classifier가 반환한 ItemProcessor에서 수행합니다.

#### 주요 특징

| 특징 | 설명 |
|---|---|
| 구현체 | ClassifierCompositeItemProcessor |
| 주요 인터페이스 | ItemProcessor |
| 핵심 구성 요소 | Classifier |
| 설계 방식 | Routing 패턴 |
| 주요 기능 | 조건별 ItemProcessor 선택 |
| 분류 기준 | ID, 상태, 유형, 금액 등 |
| 처리 단위 | Item 하나 |
| 실행 대상 | 선택된 ItemProcessor |
| Builder | ClassifierCompositeItemProcessorBuilder |
| 주요 API | classifier() |
| 최종 결과 | 선택된 ItemProcessor의 반환값 |
| 필터링 | 선택된 Processor가 null을 반환하면 해당 Item 제외 |

ClassifierCompositeItemProcessor의 가장 중요한 특징은 **여러 Processor를 모두 실행하지 않는다는 것**입니다.

Classifier가 선택한 Processor 하나만 실행합니다.

이 부분이 앞서 살펴본 CompositeItemProcessor와 가장 큰 차이입니다.

---

### CompositeItemProcessor와 ClassifierCompositeItemProcessor의 차이

두 구현체는 이름이 비슷하지만 동작 방식은 다릅니다.

#### CompositeItemProcessor

CompositeItemProcessor는 여러 ItemProcessor를 연결하고 순서대로 실행합니다.

```mermaid
flowchart LR
    A["Item"] --> B["Processor 1"]
    B --> C["Processor 2"]
    C --> D["Processor 3"]
    D --> E["ItemWriter"]
```

첫 번째 Processor의 반환값을 두 번째 Processor에 전달합니다.

두 번째 Processor의 반환값은 세 번째 Processor에 전달합니다.

따라서 여러 단계의 데이터 변환이 필요할 때 사용합니다.

예를 들어 다음과 같은 처리입니다.

```text
원본 데이터
    │
    ▼
문자열 정규화
    │
    ▼
데이터 검증
    │
    ▼
DTO 변환
    │
    ▼
ItemWriter
```

#### ClassifierCompositeItemProcessor

ClassifierCompositeItemProcessor는 데이터의 조건에 따라 하나의 Processor를 선택합니다.

```mermaid
flowchart TD
    A["Item"] --> B["Classifier"]

    B --> C{"조건 확인"}

    C -->|"조건 1"| D["Processor 1"]
    C -->|"조건 2"| E["Processor 2"]
    C -->|"조건 3"| F["Processor 3"]

    D --> G["ItemWriter"]
    E --> G
    F --> G
```

예를 들어 다음과 같은 처리입니다.

```text
주문 데이터
    │
    ▼
OrderItemProcessor
```

```text
결제 데이터
    │
    ▼
PaymentItemProcessor
```

```text
환불 데이터
    │
    ▼
RefundItemProcessor
```

두 구현체를 비교하면 다음과 같습니다.

| 구분 | CompositeItemProcessor | ClassifierCompositeItemProcessor |
|---|---|---|
| 핵심 패턴 | Chaining | Routing |
| 주요 목적 | 여러 처리 단계를 연결 | 조건별 처리 로직 선택 |
| 실행 방식 | Processor를 순서대로 실행 | 선택된 Processor 실행 |
| 설정 | delegates() | classifier() |
| 처리 기준 | 등록된 순서 | Classifier의 분류 결과 |
| 이전 결과 전달 | 다음 Processor에 전달 | 기본적으로 없음 |
| 대표 사례 | 정규화 → 검증 → 변환 | 주문·결제·환불 분기 |

따라서 여러 단계의 데이터 가공이 필요하다면 CompositeItemProcessor가 적합합니다.

반면 데이터의 종류에 따라 서로 다른 비즈니스 로직을 실행해야 한다면 ClassifierCompositeItemProcessor가 적합합니다.

---

### 왜 ClassifierCompositeItemProcessor를 사용하는가?

#### 1. 조건문이 복잡해지는 문제를 해결하기 위해

다음과 같은 ItemProcessor가 있다고 가정하겠습니다.

```java
@Override
public ProcessInfo process(ProcessInfo item) {

    if (item.id() == 1) {

        processOrder(item);

    } else if (item.id() == 2) {

        processPayment(item);

    } else if (item.id() == 3) {

        processRefund(item);

    } else if (item.id() == 4) {

        processCancel(item);

    } else if (item.id() == 5) {

        processSettlement(item);

    }

    return item;
}
```

처음에는 단순한 조건문이지만, 비즈니스 유형이 증가할수록 코드가 복잡해집니다.

이때 ClassifierCompositeItemProcessor를 사용하면 조건을 판단하는 책임과 실제 데이터를 처리하는 책임을 분리할 수 있습니다.

```text
Classifier
    │
    ├── OrderItemProcessor
    │
    ├── PaymentItemProcessor
    │
    ├── RefundItemProcessor
    │
    ├── CancelItemProcessor
    │
    └── SettlementItemProcessor
```

Classifier는 어떤 Processor를 사용할지 결정합니다.

각 Processor는 자신에게 주어진 비즈니스 로직만 수행합니다.

이러한 구조는 복잡한 조건문을 줄이고 개별 처리 로직을 독립적으로 관리하는 데 도움이 됩니다.

#### 2. 비즈니스 로직을 독립적으로 관리하기 위해

예를 들어 결제 처리 로직을 변경해야 한다고 가정하겠습니다.

모든 처리 로직이 하나의 ItemProcessor에 있다면 결제와 관계없는 주문, 환불 로직까지 함께 검토해야 할 수 있습니다.

반면 Processor를 분리하면 결제 관련 코드만 수정할 수 있습니다.

```text
PaymentItemProcessor
```

이렇게 하면 각 Processor를 독립적으로 테스트하거나 재사용하기도 수월해집니다.

#### 3. 처리 유형을 확장하기 위해

새로운 처리 유형이 추가되었다고 가정하겠습니다.

예를 들어 기존에는 주문, 결제, 환불만 처리했지만 정산 처리가 추가되었습니다.

이 경우 새로운 Processor를 구현합니다.

```java
public class SettlementItemProcessor
        implements ItemProcessor<ProcessInfo, ProcessInfo> {

    @Override
    public ProcessInfo process(ProcessInfo item) {

        // 정산 처리 로직

        return item;
    }
}
```

그리고 Classifier에 새로운 분류 규칙을 추가합니다.

기존 Processor의 내부 로직을 변경하지 않고 새로운 처리 유형을 확장할 수 있습니다.

---

### Classifier 인터페이스

ClassifierCompositeItemProcessor를 이해하려면 먼저 Classifier 인터페이스를 알아야 합니다.

Classifier는 Spring에서 제공하는 분류 인터페이스입니다.

핵심 구조는 다음과 같습니다.

```java
public interface Classifier<C, T> {

    T classify(C classifiable);
}
```

여기서 두 개의 제네릭 타입을 사용합니다.

| 타입 | 의미 |
|---|---|
| C | 분류할 입력 객체 |
| T | 분류 결과로 반환할 객체 |

예를 들어 다음과 같이 선언할 수 있습니다.

```java
Classifier<ProcessInfo, ItemProcessor<?, ? extends ProcessInfo>>
```

이 선언의 의미는 다음과 같습니다.

**C = ProcessInfo**

분류할 대상 데이터입니다.

**T = ItemProcessor**

분류 결과로 선택할 ItemProcessor입니다.

즉, ProcessInfo 객체를 전달받아 적절한 ItemProcessor를 반환합니다.

여기서 주의할 점은 C가 Classifier 객체를 의미하는 것이 아니라는 사실입니다.

C는 `classify()` 메서드에 전달되는 **분류 대상 입력 타입**입니다.

T는 **분류 결과로 반환되는 타입**입니다.

#### classify() 메서드

Classifier에서 가장 중요한 메서드는 다음과 같습니다.

```java
T classify(C classifiable);
```

예를 들어 다음과 같은 데이터가 전달되었다고 가정하겠습니다.

```text
ProcessInfo(id=1)
```

Classifier는 다음과 같이 동작하도록 구현할 수 있습니다.

```java
@Override
public ItemProcessor<?, ? extends ProcessInfo> classify(
        ProcessInfo item
) {

    return processorMap.get(item.id());
}
```

ProcessInfo의 ID가 1이라면 Map에서 1에 해당하는 Processor를 가져옵니다.

```text
processorMap.get(1)

→ CustomItemProcessor1
```

ID가 2라면 다음과 같습니다.

```text
processorMap.get(2)

→ CustomItemProcessor2
```

ID가 3이라면 다음과 같습니다.

```text
processorMap.get(3)

→ CustomItemProcessor3
```

이처럼 Classifier의 역할은 **입력 데이터를 기준으로 적절한 처리 객체를 선택하는 것**입니다.

---

### ClassifierCompositeItemProcessor의 클래스 구조

ClassifierCompositeItemProcessor는 ItemProcessor 인터페이스를 구현합니다.

그리고 내부적으로 Classifier를 참조합니다.

전체적인 구조는 다음과 같습니다.

```mermaid
classDiagram
    class ItemProcessor {
        <<interface>>
        +process(I item) O
    }

    class Classifier {
        <<interface>>
        +classify(C item) T
    }

    class ClassifierCompositeItemProcessor {
        -Classifier classifier
        +setClassifier(Classifier)
        +process(I item) O
    }

    class ProcessorClassifier {
        -Map processorMap
        +classify(ProcessInfo)
    }

    class CustomItemProcessor1 {
        +process(ProcessInfo)
    }

    class CustomItemProcessor2 {
        +process(ProcessInfo)
    }

    class CustomItemProcessor3 {
        +process(ProcessInfo)
    }

    ItemProcessor <|.. ClassifierCompositeItemProcessor

    Classifier <|.. ProcessorClassifier

    ClassifierCompositeItemProcessor --> Classifier

    ProcessorClassifier --> CustomItemProcessor1
    ProcessorClassifier --> CustomItemProcessor2
    ProcessorClassifier --> CustomItemProcessor3
```

이 구조에서 각 클래스는 서로 다른 역할을 담당합니다.

| 클래스 | 역할 |
|---|---|
| ClassifierCompositeItemProcessor | 분류와 실제 Processor 실행을 연결 |
| Classifier | 분류 규칙을 정의하는 인터페이스 |
| ProcessorClassifier | 분류 규칙의 실제 구현체 |
| CustomItemProcessor1 | 첫 번째 처리 로직 |
| CustomItemProcessor2 | 두 번째 처리 로직 |
| CustomItemProcessor3 | 세 번째 처리 로직 |

ClassifierCompositeItemProcessor가 직접 조건문을 실행하여 비즈니스 데이터를 가공하는 구조는 아닙니다.

분류 판단은 Classifier에 위임합니다.

그리고 Classifier가 선택한 ItemProcessor에 실제 데이터 처리를 위임합니다.

---

### ClassifierCompositeItemProcessorBuilder

Spring Batch는 ClassifierCompositeItemProcessor를 생성하기 위한 Builder를 제공합니다.

클래스 이름은 다음과 같습니다.

```java
ClassifierCompositeItemProcessorBuilder<I, O>
```

대표적인 사용 방법은 다음과 같습니다.

```java
@Bean
public ClassifierCompositeItemProcessor<ProcessInfo, ProcessInfo>
classifierCompositeItemProcessor(
        ProcessorClassifier processorClassifier
) {

    return new ClassifierCompositeItemProcessorBuilder<
            ProcessInfo,
            ProcessInfo
            >()
            .classifier(processorClassifier)
            .build();
}
```

여기서 핵심 API는 `classifier()`입니다.

#### classifier()

```java
.classifier(processorClassifier)
```

이 메서드는 ItemProcessor를 선택하기 위한 Classifier를 설정합니다.

ClassifierCompositeItemProcessorBuilder는 여러 Processor를 직접 등록하는 `delegates()` 방식이 아니라, 적절한 Processor를 반환하는 Classifier를 설정합니다.

따라서 각 Processor를 어떤 기준으로 선택할지는 Classifier의 구현에 따라 결정됩니다.

---

### ClassifierCompositeItemProcessor의 내부 처리 과정

이제 실제 내부 동작을 살펴보겠습니다.

Spring Batch는 ItemReader가 반환한 Item을 ItemProcessor에 전달합니다.

```java
processor.process(item);
```

현재 Step에 설정된 ItemProcessor는 ClassifierCompositeItemProcessor입니다.

따라서 다음 메서드가 실행됩니다.

```java
ClassifierCompositeItemProcessor.process(item);
```

이 메서드는 내부에 설정된 Classifier를 호출합니다.

```java
classifier.classify(item);
```

Classifier가 적절한 ItemProcessor를 반환하면 해당 Processor의 process()를 호출합니다.

전체 동작을 단순화하면 다음과 같습니다.

```java
// 핵심 실행 흐름을 설명하기 위한 의사 코드

@Override
@SuppressWarnings("unchecked")
public O process(I item) throws Exception {

    ItemProcessor<I, O> selectedProcessor =
            (ItemProcessor<I, O>) classifier.classify(item);

    return selectedProcessor.process(item);
}
```

핵심은 두 단계입니다.

첫 번째는 Processor 선택입니다.

```java
classifier.classify(item);
```

두 번째는 선택된 Processor 실행입니다.

```java
selectedProcessor.process(item);
```

즉, ClassifierCompositeItemProcessor는 직접 데이터를 변환하지 않습니다.

분류 결과로 선택된 ItemProcessor의 process()를 실행합니다.

#### 전체 호출 순서

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Composite as ClassifierCompositeItemProcessor
    participant Classifier as ProcessorClassifier
    participant Map as Processor Map
    participant Processor as Selected ItemProcessor

    Step->>Composite: process(ProcessInfo)

    Composite->>Classifier: classify(ProcessInfo)

    Classifier->>Classifier: getId()

    Classifier->>Map: get(id)

    Map-->>Classifier: ItemProcessor

    Classifier-->>Composite: 선택된 ItemProcessor

    Composite->>Processor: process(ProcessInfo)

    Processor-->>Composite: 처리 결과

    Composite-->>Step: 최종 Item
```

이 구조를 이해하면 ClassifierCompositeItemProcessor의 전체 동작을 쉽게 파악할 수 있습니다.

---

### Map을 이용한 Processor 라우팅

이번에는 실제로 Map을 활용하여 Processor를 선택하는 구조를 구현하겠습니다.

Map의 Key는 Integer입니다.

Map의 Value는 ItemProcessor입니다.

```java
Map<Integer, ItemProcessor<ProcessInfo, ProcessInfo>> processorMap;
```

이 Map에는 다음과 같은 데이터가 저장됩니다.

| Key | Value |
|---:|---|
| 1 | CustomItemProcessor1 |
| 2 | CustomItemProcessor2 |
| 3 | CustomItemProcessor3 |

예를 들어 다음과 같이 구성할 수 있습니다.

```java
Map<Integer, ItemProcessor<ProcessInfo, ProcessInfo>> processorMap =
        Map.of(
                1, processor1,
                2, processor2,
                3, processor3
        );
```

그리고 다음 데이터를 전달받았다고 가정하겠습니다.

```text
ProcessInfo(id=2)
```

Classifier는 다음과 같이 Processor를 조회합니다.

```java
processorMap.get(2);
```

결과는 다음과 같습니다.

```text
CustomItemProcessor2
```

따라서 두 번째 Processor가 선택됩니다.

이후 ClassifierCompositeItemProcessor는 해당 Processor의 process()를 실행합니다.

```text
ProcessInfo(id=2)
        │
        ▼
ProcessorClassifier
        │
        ▼
processorMap.get(2)
        │
        ▼
CustomItemProcessor2
        │
        ▼
process(ProcessInfo)
```

Map을 활용하면 복잡한 if-else 조건문 없이 Processor를 선택할 수 있습니다.

특히 분류 조건이 단순한 코드, 상태값, 유형값인 경우 활용하기 좋습니다.

---

### 예제

이번에는 실제 Spring Batch Job을 구현하겠습니다.

예제에서는 ProcessInfo라는 클래스를 생성하고, ID에 따라 세 개의 ItemProcessor 중 하나를 선택하도록 구성합니다.

#### 구현 요구사항

전체 처리 요구사항은 다음과 같습니다.

1. ItemReader에서 ProcessInfo 객체 3개를 생성합니다.
2. 각 ProcessInfo는 1, 2, 3의 ID를 가집니다.
3. 서로 다른 처리 로직을 가진 ItemProcessor 3개를 구현합니다.
4. ProcessorClassifier를 구현합니다.
5. ID와 ItemProcessor를 연결하는 Map을 생성합니다.
6. ClassifierCompositeItemProcessor를 생성합니다.
7. Classifier를 ClassifierCompositeItemProcessor에 설정합니다.
8. Chunk Size는 3으로 설정합니다.
9. ID에 맞는 Processor가 실제로 선택되는지 확인합니다.
10. 최종 결과를 ItemWriter에서 출력합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["ProcessInfo 3건"]

    B --> C["ClassifierCompositeItemProcessor"]

    C --> D["ProcessorClassifier"]

    D --> E{"ProcessInfo.id"}

    E -->|"1"| F["CustomItemProcessor1"]
    E -->|"2"| G["CustomItemProcessor2"]
    E -->|"3"| H["CustomItemProcessor3"]

    F --> I["ItemWriter"]
    G --> I
    H --> I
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
     │       │
     │       ├── config
     │       │   └── ClassifierProcessorBatchConfig.java
     │       │
     │       ├── domain
     │       │   └── ProcessInfo.java
     │       │
     │       ├── classifier
     │       │   └── ProcessorClassifier.java
     │       │
     │       └── processor
     │           ├── CustomItemProcessor1.java
     │           ├── CustomItemProcessor2.java
     │           └── CustomItemProcessor3.java
     │
     └── resources
         └── application.yml
```

각 Processor는 독립적인 클래스로 작성하겠습니다.

Classifier 역시 별도의 클래스로 작성하여 라우팅 로직을 분리하겠습니다.

---

#### 2. Gradle 설정

Spring Boot 4.2와 Spring Batch 6.1을 기준으로 의존성을 설정하겠습니다.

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

이번 예제에서는 데이터베이스에 실제 비즈니스 데이터를 저장하지 않습니다.

ItemWriter에서는 로그만 출력합니다.

H2는 Spring Batch의 JobRepository가 실행 메타데이터를 저장하는 용도로 사용하겠습니다.

---

#### 3. ProcessInfo 클래스 생성

먼저 ItemReader가 반환할 ProcessInfo 클래스를 생성하겠습니다.

```java
package com.example.batch.domain;

public record ProcessInfo(
        int id,
        String message,
        String processedBy
) {
}
```

이번 예제에서는 Java Record를 사용하겠습니다.

각 필드는 다음과 같은 역할을 담당합니다.

| 필드 | 역할 |
|---|---|
| id | Processor를 선택하기 위한 분류 기준 |
| message | 실제 처리할 데이터 |
| processedBy | 어떤 Processor가 처리했는지 기록 |

예를 들어 다음과 같은 객체를 생성할 수 있습니다.

```java
ProcessInfo item = new ProcessInfo(
        1,
        "item1",
        null
);
```

이 객체의 ID는 1입니다.

따라서 Classifier는 첫 번째 ItemProcessor를 선택해야 합니다.

처리 전에는 processedBy가 null입니다.

ItemProcessor가 실행되면 어떤 Processor가 처리했는지 기록하도록 하겠습니다.

---

#### 4. 첫 번째 ItemProcessor 구현

첫 번째 Processor는 ID가 1인 데이터를 처리합니다.

`CustomItemProcessor1.java`

```java
package com.example.batch.processor;

import com.example.batch.domain.ProcessInfo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.stereotype.Component;

@Component
public class CustomItemProcessor1
        implements ItemProcessor<ProcessInfo, ProcessInfo> {

    private static final Logger log =
            LoggerFactory.getLogger(CustomItemProcessor1.class);

    @Override
    public ProcessInfo process(ProcessInfo item) {

        log.info(
                "CustomItemProcessor1 실행 - ID: {}",
                item.id()
        );

        return new ProcessInfo(
                item.id(),
                item.message() + "-FIRST",
                "PROCESSOR_1"
        );
    }
}
```

이 Processor는 전달받은 Item의 message 뒤에 `-FIRST`를 추가합니다.

또한 processedBy에 PROCESSOR_1을 설정합니다.

예를 들어 다음과 같습니다.

**입력**

```text
ProcessInfo(
    id=1,
    message=item1,
    processedBy=null
)
```

**출력**

```text
ProcessInfo(
    id=1,
    message=item1-FIRST,
    processedBy=PROCESSOR_1
)
```

---

#### 5. 두 번째 ItemProcessor 구현

두 번째 Processor는 ID가 2인 데이터를 처리합니다.

`CustomItemProcessor2.java`

```java
package com.example.batch.processor;

import com.example.batch.domain.ProcessInfo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.stereotype.Component;

@Component
public class CustomItemProcessor2
        implements ItemProcessor<ProcessInfo, ProcessInfo> {

    private static final Logger log =
            LoggerFactory.getLogger(CustomItemProcessor2.class);

    @Override
    public ProcessInfo process(ProcessInfo item) {

        log.info(
                "CustomItemProcessor2 실행 - ID: {}",
                item.id()
        );

        return new ProcessInfo(
                item.id(),
                item.message() + "-SECOND",
                "PROCESSOR_2"
        );
    }
}
```

이 Processor는 message 뒤에 `-SECOND`를 추가합니다.

**입력**

```text
ProcessInfo(
    id=2,
    message=item2,
    processedBy=null
)
```

**출력**

```text
ProcessInfo(
    id=2,
    message=item2-SECOND,
    processedBy=PROCESSOR_2
)
```

---

#### 6. 세 번째 ItemProcessor 구현

세 번째 Processor는 ID가 3인 데이터를 처리합니다.

`CustomItemProcessor3.java`

```java
package com.example.batch.processor;

import com.example.batch.domain.ProcessInfo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.stereotype.Component;

@Component
public class CustomItemProcessor3
        implements ItemProcessor<ProcessInfo, ProcessInfo> {

    private static final Logger log =
            LoggerFactory.getLogger(CustomItemProcessor3.class);

    @Override
    public ProcessInfo process(ProcessInfo item) {

        log.info(
                "CustomItemProcessor3 실행 - ID: {}",
                item.id()
        );

        return new ProcessInfo(
                item.id(),
                item.message() + "-THIRD",
                "PROCESSOR_3"
        );
    }
}
```

이 Processor는 message 뒤에 `-THIRD`를 추가합니다.

**입력**

```text
ProcessInfo(
    id=3,
    message=item3,
    processedBy=null
)
```

**출력**

```text
ProcessInfo(
    id=3,
    message=item3-THIRD,
    processedBy=PROCESSOR_3
)
```

이제 세 개의 ItemProcessor를 준비했습니다.

다음으로 어떤 Processor를 실행할지 결정하는 Classifier를 구현하겠습니다.

---

### ProcessorClassifier 구현

이번 예제의 핵심 클래스입니다.

ProcessorClassifier는 `Classifier` 인터페이스를 구현합니다.

입력 타입은 ProcessInfo입니다.

반환 타입은 ItemProcessor입니다.

`ProcessorClassifier.java`

```java
package com.example.batch.classifier;

import java.util.Map;

import com.example.batch.domain.ProcessInfo;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.classify.Classifier;

public class ProcessorClassifier
        implements Classifier<
                ProcessInfo,
                ItemProcessor<?, ? extends ProcessInfo>
                > {

    private final Map<
            Integer,
            ItemProcessor<ProcessInfo, ProcessInfo>
            > processorMap;

    public ProcessorClassifier(
            Map<Integer, ItemProcessor<ProcessInfo, ProcessInfo>> processorMap
    ) {

        this.processorMap = Map.copyOf(processorMap);
    }

    @Override
    public ItemProcessor<?, ? extends ProcessInfo> classify(
            ProcessInfo item
    ) {

        ItemProcessor<ProcessInfo, ProcessInfo> processor =
                processorMap.get(item.id());

        if (processor == null) {

            throw new IllegalArgumentException(
                    "지원하지 않는 Processor ID: " + item.id()
            );
        }

        return processor;
    }
}
```

이 코드에서 중요한 부분을 하나씩 살펴보겠습니다.

#### 1. Classifier 인터페이스 구현

```java
implements Classifier<
        ProcessInfo,
        ItemProcessor<?, ? extends ProcessInfo>
        >
```

ProcessInfo를 전달받고 적절한 ItemProcessor를 반환합니다.

`Classifier<C, T>`의 관점에서 보면 다음과 같습니다.

```text
C = ProcessInfo

T = ItemProcessor
```

#### 2. Processor Map 선언

```java
private final Map<
        Integer,
        ItemProcessor<ProcessInfo, ProcessInfo>
        > processorMap;
```

Integer를 Key로 사용합니다.

ItemProcessor를 Value로 사용합니다.

이 Map에는 세 개의 Processor가 저장됩니다.

```text
1 → CustomItemProcessor1

2 → CustomItemProcessor2

3 → CustomItemProcessor3
```

#### 3. Classifier의 분류 로직

```java
ItemProcessor<ProcessInfo, ProcessInfo> processor =
        processorMap.get(item.id());
```

ProcessInfo의 ID를 조회합니다.

그리고 ID를 Key로 사용하여 Processor를 가져옵니다.

예를 들어 ID가 2라면 다음과 같이 실행됩니다.

```java
processorMap.get(2);
```

결과는 CustomItemProcessor2입니다.

따라서 두 번째 Processor가 반환됩니다.

#### 4. 지원하지 않는 ID 처리

```java
if (processor == null) {

    throw new IllegalArgumentException(
            "지원하지 않는 Processor ID: " + item.id()
    );
}
```

Map에 존재하지 않는 ID가 전달되면 예외를 발생시킵니다.

이 부분은 실제 운영에서 중요합니다.

Classifier가 null을 반환하면 ClassifierCompositeItemProcessor가 실행할 Processor를 찾지 못할 수 있습니다.

따라서 **지원하지 않는 분류값을 무조건 null로 반환하기보다 명확한 오류 정책을 정의하는 것이 좋습니다.**

---

### Classifier Bean 생성

이제 ProcessorClassifier를 Spring Bean으로 생성하겠습니다.

세 개의 ItemProcessor를 주입받고, ID와 Processor를 연결하는 Map을 구성합니다.

```java
@Bean
public ProcessorClassifier processorClassifier(
        CustomItemProcessor1 processor1,
        CustomItemProcessor2 processor2,
        CustomItemProcessor3 processor3
) {

    Map<Integer, ItemProcessor<ProcessInfo, ProcessInfo>> processorMap =
            Map.of(
                    1, processor1,
                    2, processor2,
                    3, processor3
            );

    return new ProcessorClassifier(processorMap);
}
```

Map의 구성은 다음과 같습니다.

| Key | Processor |
|---:|---|
| 1 | CustomItemProcessor1 |
| 2 | CustomItemProcessor2 |
| 3 | CustomItemProcessor3 |

따라서 다음과 같은 라우팅이 가능합니다.

```text
ProcessInfo(id=1)
        │
        ▼
CustomItemProcessor1
```

```text
ProcessInfo(id=2)
        │
        ▼
CustomItemProcessor2
```

```text
ProcessInfo(id=3)
        │
        ▼
CustomItemProcessor3
```

이제 ProcessorClassifier를 ClassifierCompositeItemProcessor에 연결하겠습니다.

---

### ClassifierCompositeItemProcessor 생성

다음과 같이 Builder를 이용하여 생성합니다.

```java
@Bean
public ClassifierCompositeItemProcessor<ProcessInfo, ProcessInfo>
classifierCompositeItemProcessor(
        ProcessorClassifier processorClassifier
) {

    return new ClassifierCompositeItemProcessorBuilder<
            ProcessInfo,
            ProcessInfo
            >()
            .classifier(processorClassifier)
            .build();
}
```

여기서 핵심은 다음 설정입니다.

```java
.classifier(processorClassifier)
```

이제 ClassifierCompositeItemProcessor는 ProcessorClassifier를 이용하여 실제 실행할 ItemProcessor를 선택할 수 있습니다.

전체적으로 다음과 같은 구조가 됩니다.

```mermaid
flowchart TD
    A["ClassifierCompositeItemProcessor"] --> B["ProcessorClassifier"]

    B --> C["processorMap"]

    C --> D["1 → CustomItemProcessor1"]
    C --> E["2 → CustomItemProcessor2"]
    C --> F["3 → CustomItemProcessor3"]
```

ClassifierCompositeItemProcessor는 실제 Processor 목록을 직접 순회하는 것이 아닙니다.

Classifier가 반환하는 Processor를 실행합니다.

---

### ItemReader 구현

이번에는 ProcessInfo 객체 세 개를 반환하는 ItemReader를 생성하겠습니다.

처리 대상은 다음과 같습니다.

```text
ProcessInfo(id=1)

ProcessInfo(id=2)

ProcessInfo(id=3)
```

ItemReader는 호출될 때마다 ID를 증가시켜 ProcessInfo 객체를 반환하도록 구현하겠습니다.

```java
@Bean
@StepScope
public ItemReader<ProcessInfo> processInfoReader() {

    return new ItemReader<>() {

        private int index = 0;

        @Override
        public ProcessInfo read() {

            if (index >= 3) {
                return null;
            }

            int id = ++index;

            return new ProcessInfo(
                    id,
                    "item" + id,
                    null
            );
        }
    };
}
```

이 Reader는 다음과 같이 동작합니다.

| read() 호출 | 반환값 |
|---:|---|
| 1 | ProcessInfo(id=1) |
| 2 | ProcessInfo(id=2) |
| 3 | ProcessInfo(id=3) |
| 4 | null |

index가 3 이상이 되면 null을 반환합니다.

Spring Batch의 ItemReader에서 null은 더 이상 읽을 데이터가 없다는 의미입니다.

따라서 세 개의 Item을 반환한 후 읽기 작업이 종료됩니다.

여기서 `@StepScope`를 사용한 이유는 Step 실행마다 Reader의 상태를 새롭게 생성하기 위해서입니다.

다만 이 Reader는 ItemStream을 구현하지 않으므로 읽기 위치를 ExecutionContext에 저장하지 않습니다.

따라서 장애 후 정확한 재시작 위치가 필요한 환경에서는 재시작 가능한 Reader 구현체를 사용해야 합니다.

---

### ItemWriter 구현

이번에는 ItemWriter가 전달받은 결과를 로그로 출력하도록 구성하겠습니다.

```java
@Bean
public ItemWriter<ProcessInfo> processInfoWriter() {

    return chunk -> {

        for (ProcessInfo item : chunk) {

            System.out.printf(
                    "ID=%d, MESSAGE=%s, PROCESSED_BY=%s%n",
                    item.id(),
                    item.message(),
                    item.processedBy()
            );
        }
    };
}
```

ItemWriter는 ClassifierCompositeItemProcessor가 처리한 최종 결과를 전달받습니다.

각 Item에는 어떤 Processor가 실행되었는지 기록되어 있습니다.

따라서 실제로 올바른 라우팅이 이루어졌는지 확인할 수 있습니다.

---

### Job과 Step 전체 구성

이제 Reader, Processor, Writer를 하나의 Step으로 연결하겠습니다.

이번에는 Chunk Size를 3으로 설정하겠습니다.

전체 데이터가 3건이므로 하나의 Chunk에 세 개의 Item이 포함됩니다.

`ClassifierProcessorBatchConfig.java`

```java
package com.example.batch.config;

import java.util.Map;

import com.example.batch.classifier.ProcessorClassifier;
import com.example.batch.domain.ProcessInfo;

import com.example.batch.processor.CustomItemProcessor1;
import com.example.batch.processor.CustomItemProcessor2;
import com.example.batch.processor.CustomItemProcessor3;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.support.ClassifierCompositeItemProcessor;

import org.springframework.batch.infrastructure.item.support.builder.ClassifierCompositeItemProcessorBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class ClassifierProcessorBatchConfig {

    @Bean
    public Job classifierJob(
            JobRepository jobRepository,
            Step classifierStep
    ) {

        return new JobBuilder(
                "classifierJob",
                jobRepository
        )
                .start(classifierStep)
                .build();
    }

    @Bean
    public Step classifierStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<ProcessInfo> processInfoReader,
            ClassifierCompositeItemProcessor<ProcessInfo, ProcessInfo> processor,
            ItemWriter<ProcessInfo> processInfoWriter
    ) {

        return new StepBuilder(
                "classifierStep",
                jobRepository
        )
                .<ProcessInfo, ProcessInfo>chunk(3)
                .transactionManager(transactionManager)
                .reader(processInfoReader)
                .processor(processor)
                .writer(processInfoWriter)
                .build();
    }

    @Bean
    @StepScope
    public ItemReader<ProcessInfo> processInfoReader() {

        return new ItemReader<>() {

            private int index = 0;

            @Override
            public ProcessInfo read() {

                if (index >= 3) {
                    return null;
                }

                int id = ++index;

                return new ProcessInfo(
                        id,
                        "item" + id,
                        null
                );
            }
        };
    }

    @Bean
    public ProcessorClassifier processorClassifier(
            CustomItemProcessor1 processor1,
            CustomItemProcessor2 processor2,
            CustomItemProcessor3 processor3
    ) {

        Map<Integer, ItemProcessor<ProcessInfo, ProcessInfo>> processorMap =
                Map.of(
                        1, processor1,
                        2, processor2,
                        3, processor3
                );

        return new ProcessorClassifier(processorMap);
    }

    @Bean
    public ClassifierCompositeItemProcessor<ProcessInfo, ProcessInfo>
    classifierCompositeItemProcessor(
            ProcessorClassifier processorClassifier
    ) {

        return new ClassifierCompositeItemProcessorBuilder<
                ProcessInfo,
                ProcessInfo
                >()
                .classifier(processorClassifier)
                .build();
    }

    @Bean
    public ItemWriter<ProcessInfo> processInfoWriter() {

        return chunk -> {

            for (ProcessInfo item : chunk) {

                System.out.printf(
                        "ID=%d, MESSAGE=%s, PROCESSED_BY=%s%n",
                        item.id(),
                        item.message(),
                        item.processedBy()
                );
            }
        };
    }
}
```

이 코드에서 중요한 부분은 다음과 같습니다.

#### Step의 입력과 출력 타입

```java
.<ProcessInfo, ProcessInfo>chunk(3)
```

입력 타입과 출력 타입 모두 ProcessInfo입니다.

Chunk Size는 3입니다.

#### Processor 설정

```java
.processor(processor)
```

여기에 설정하는 객체는 ClassifierCompositeItemProcessor입니다.

Spring Batch는 각 Item을 이 Processor에 전달합니다.

그리고 ClassifierCompositeItemProcessor는 내부 Classifier를 이용해 실제 Processor를 선택합니다.

---

### Spring Boot 설정

`application.yml` 파일을 작성하겠습니다.

```yaml
spring:
  application:
    name: spring-batch-classifier-processor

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

이번 예제에서 H2는 Spring Batch의 실행 메타데이터를 저장하는 용도로 사용합니다.

실제 Item 데이터는 ItemReader에서 생성합니다.

따라서 별도의 비즈니스 테이블은 필요하지 않습니다.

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

이제 애플리케이션을 실행하겠습니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

등록된 Spring Batch Job이 실행되면서 ProcessInfo 객체를 읽고, 조건에 따라 적절한 ItemProcessor를 선택합니다.

---

### 실행 결과

이번 예제에서는 총 3개의 ProcessInfo 객체가 생성됩니다.

```text
ProcessInfo(id=1)

ProcessInfo(id=2)

ProcessInfo(id=3)
```

각 Item은 ClassifierCompositeItemProcessor에 전달됩니다.

#### 첫 번째 Item

첫 번째 Item의 ID는 1입니다.

```text
ProcessInfo(id=1)
```

Classifier는 다음과 같이 실행됩니다.

```java
processorMap.get(1);
```

결과는 CustomItemProcessor1입니다.

따라서 첫 번째 Processor가 실행됩니다.

```text
CustomItemProcessor1 실행 - ID: 1
```

최종 결과는 다음과 같습니다.

```text
ProcessInfo(
    id=1,
    message=item1-FIRST,
    processedBy=PROCESSOR_1
)
```

#### 두 번째 Item

두 번째 Item의 ID는 2입니다.

```text
ProcessInfo(id=2)
```

Classifier는 다음과 같이 실행됩니다.

```java
processorMap.get(2);
```

결과는 CustomItemProcessor2입니다.

따라서 두 번째 Processor가 실행됩니다.

```text
CustomItemProcessor2 실행 - ID: 2
```

최종 결과는 다음과 같습니다.

```text
ProcessInfo(
    id=2,
    message=item2-SECOND,
    processedBy=PROCESSOR_2
)
```

#### 세 번째 Item

세 번째 Item의 ID는 3입니다.

```text
ProcessInfo(id=3)
```

Classifier는 다음과 같이 실행됩니다.

```java
processorMap.get(3);
```

결과는 CustomItemProcessor3입니다.

따라서 세 번째 Processor가 실행됩니다.

```text
CustomItemProcessor3 실행 - ID: 3
```

최종 결과는 다음과 같습니다.

```text
ProcessInfo(
    id=3,
    message=item3-THIRD,
    processedBy=PROCESSOR_3
)
```

#### 최종 Writer 결과

ItemWriter에서는 다음과 같은 결과가 출력됩니다.

```text
ID=1, MESSAGE=item1-FIRST, PROCESSED_BY=PROCESSOR_1

ID=2, MESSAGE=item2-SECOND, PROCESSED_BY=PROCESSOR_2

ID=3, MESSAGE=item3-THIRD, PROCESSED_BY=PROCESSOR_3
```

세 개의 데이터가 각각 다른 ItemProcessor에서 처리된 것을 확인할 수 있습니다.

결과를 표로 정리하면 다음과 같습니다.

| 입력 ID | 선택된 Processor | 최종 Message |
|---:|---|---|
| 1 | CustomItemProcessor1 | item1-FIRST |
| 2 | CustomItemProcessor2 | item2-SECOND |
| 3 | CustomItemProcessor3 | item3-THIRD |

여기서 중요한 점은 세 개의 Processor가 모두 각 Item을 처리한 것이 아니라는 사실입니다.

ID가 1인 Item은 첫 번째 Processor만 실행합니다.

ID가 2인 Item은 두 번째 Processor만 실행합니다.

ID가 3인 Item은 세 번째 Processor만 실행합니다.

---

### Chunk와 ItemProcessor의 실행 관계

이번 예제에서는 Chunk Size를 3으로 설정했습니다.

```java
.<ProcessInfo, ProcessInfo>chunk(3)
```

따라서 Spring Batch는 세 개의 Item을 하나의 Chunk로 구성합니다.

하지만 ClassifierCompositeItemProcessor는 Chunk 전체를 한 번에 전달받는 것은 아닙니다.

각 Item에 대해 `process()`가 호출됩니다.

전체 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Reader as ItemReader
    participant Step as Spring Batch Step
    participant Composite as ClassifierCompositeItemProcessor
    participant Classifier as ProcessorClassifier
    participant Writer as ItemWriter

    Reader-->>Step: ProcessInfo(1)

    Step->>Composite: process(ProcessInfo(1))
    Composite->>Classifier: classify(ProcessInfo(1))
    Classifier-->>Composite: Processor 1
    Composite->>Composite: Processor 1 실행
    Composite-->>Step: 처리 결과 1

    Reader-->>Step: ProcessInfo(2)

    Step->>Composite: process(ProcessInfo(2))
    Composite->>Classifier: classify(ProcessInfo(2))
    Classifier-->>Composite: Processor 2
    Composite->>Composite: Processor 2 실행
    Composite-->>Step: 처리 결과 2

    Reader-->>Step: ProcessInfo(3)

    Step->>Composite: process(ProcessInfo(3))
    Composite->>Classifier: classify(ProcessInfo(3))
    Classifier-->>Composite: Processor 3
    Composite->>Composite: Processor 3 실행
    Composite-->>Step: 처리 결과 3

    Step->>Writer: write(Chunk 3건)
```

이를 호출 횟수로 정리하면 다음과 같습니다.

| 구성 요소 | 호출 횟수 |
|---|---:|
| 정상 데이터를 반환하는 read() | 3회 |
| 종료를 알리는 read() | 1회 |
| ClassifierCompositeItemProcessor.process() | 3회 |
| ProcessorClassifier.classify() | 3회 |
| CustomItemProcessor1.process() | 1회 |
| CustomItemProcessor2.process() | 1회 |
| CustomItemProcessor3.process() | 1회 |
| ItemWriter.write() | 1회 |

이처럼 **Classifier는 Item마다 호출되며, 각 Item에 적합한 Processor 하나를 선택합니다.**

---

### ClassifierCompositeItemProcessor 단위 테스트

이번에는 실제 Job을 실행하지 않고 ClassifierCompositeItemProcessor의 분류 동작을 검증하겠습니다.

핵심은 다음과 같습니다.

1. ID가 1이면 첫 번째 Processor가 선택되는가?
2. ID가 2이면 두 번째 Processor가 선택되는가?
3. ID가 3이면 세 번째 Processor가 선택되는가?
4. 선택되지 않은 Processor는 실행되지 않는가?
5. 지원하지 않는 ID가 전달되면 예외가 발생하는가?

#### 분류 결과 검증

```java
package com.example.batch;

import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import com.example.batch.classifier.ProcessorClassifier;
import com.example.batch.domain.ProcessInfo;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.batch.infrastructure.item.support.ClassifierCompositeItemProcessor;

import org.springframework.batch.infrastructure.item.support.builder.ClassifierCompositeItemProcessorBuilder;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ClassifierCompositeItemProcessorTest {

    @Test
    void ID에_따라_서로_다른_Processor가_선택된다()
            throws Exception {

        AtomicInteger firstCount = new AtomicInteger();
        AtomicInteger secondCount = new AtomicInteger();
        AtomicInteger thirdCount = new AtomicInteger();

        ItemProcessor<ProcessInfo, ProcessInfo> processor1 =
                item -> {

                    firstCount.incrementAndGet();

                    return new ProcessInfo(
                            item.id(),
                            item.message() + "-FIRST",
                            "PROCESSOR_1"
                    );
                };

        ItemProcessor<ProcessInfo, ProcessInfo> processor2 =
                item -> {

                    secondCount.incrementAndGet();

                    return new ProcessInfo(
                            item.id(),
                            item.message() + "-SECOND",
                            "PROCESSOR_2"
                    );
                };

        ItemProcessor<ProcessInfo, ProcessInfo> processor3 =
                item -> {

                    thirdCount.incrementAndGet();

                    return new ProcessInfo(
                            item.id(),
                            item.message() + "-THIRD",
                            "PROCESSOR_3"
                    );
                };

        ProcessorClassifier classifier =
                new ProcessorClassifier(
                        Map.of(
                                1, processor1,
                                2, processor2,
                                3, processor3
                        )
                );

        ClassifierCompositeItemProcessor<ProcessInfo, ProcessInfo> composite =
                new ClassifierCompositeItemProcessorBuilder<
                        ProcessInfo,
                        ProcessInfo
                        >()
                        .classifier(classifier)
                        .build();

        ProcessInfo result1 =
                composite.process(
                        new ProcessInfo(1, "item1", null)
                );

        ProcessInfo result2 =
                composite.process(
                        new ProcessInfo(2, "item2", null)
                );

        ProcessInfo result3 =
                composite.process(
                        new ProcessInfo(3, "item3", null)
                );

        assertEquals(
                "PROCESSOR_1",
                result1.processedBy()
        );

        assertEquals(
                "PROCESSOR_2",
                result2.processedBy()
        );

        assertEquals(
                "PROCESSOR_3",
                result3.processedBy()
        );

        assertEquals(1, firstCount.get());
        assertEquals(1, secondCount.get());
        assertEquals(1, thirdCount.get());
    }
}
```

이 테스트는 세 개의 Item을 각각 다른 ID로 전달합니다.

각 ItemProcessor는 자신의 호출 횟수를 기록합니다.

최종적으로 모든 Processor가 정확히 한 번씩 실행되었는지 검증합니다.

이렇게 하면 분류 규칙이 의도대로 동작하는지 확인할 수 있습니다.

---

### 지원하지 않는 분류값에 대한 테스트

Classifier에서 중요한 부분 중 하나는 지원하지 않는 값에 대한 처리입니다.

예를 들어 다음과 같은 데이터가 전달되었다고 가정하겠습니다.

```text
ProcessInfo(id=99)
```

하지만 Processor Map에는 1, 2, 3만 존재합니다.

따라서 99에 해당하는 Processor가 없습니다.

이번 예제에서는 이 상황에서 IllegalArgumentException을 발생시키도록 구현했습니다.

```java
if (processor == null) {

    throw new IllegalArgumentException(
            "지원하지 않는 Processor ID: " + item.id()
    );
}
```

이를 테스트할 수 있습니다.

```java
@Test
void 지원하지_않는_ID는_예외를_발생시킨다()
        throws Exception {

    ItemProcessor<ProcessInfo, ProcessInfo> processor =
            item -> item;

    ProcessorClassifier classifier =
            new ProcessorClassifier(
                    Map.of(
                            1, processor
                    )
            );

    ClassifierCompositeItemProcessor<ProcessInfo, ProcessInfo> composite =
            new ClassifierCompositeItemProcessorBuilder<
                    ProcessInfo,
                    ProcessInfo
                    >()
                    .classifier(classifier)
                    .build();

    assertThrows(
            IllegalArgumentException.class,
            () -> composite.process(
                    new ProcessInfo(
                            99,
                            "unknown",
                            null
                    )
            )
    );
}
```

필요한 import는 다음과 같습니다.

```java
import static org.junit.jupiter.api.Assertions.assertThrows;
```

이러한 테스트는 새로운 데이터 유형이 추가되었는데 Classifier의 라우팅 설정이 누락된 경우를 발견하는 데 도움이 됩니다.

---

### 실무에서의 활용

ClassifierCompositeItemProcessor는 단순히 ID에 따라 다른 Processor를 실행하는 기능을 넘어, 다양한 비즈니스 요구사항에 활용할 수 있습니다.

#### 1. 주문·결제·환불 유형에 따라 다른 Processor 실행

전자상거래 시스템에서는 주문, 결제, 환불 데이터에 서로 다른 비즈니스 로직이 적용됩니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

| 이벤트 유형 | 처리 내용 |
|---|---|
| ORDER | 주문 상태 변경 |
| PAYMENT | 결제 정보 처리 |
| REFUND | 환불 처리 |

이 경우 각각의 Processor를 생성할 수 있습니다.

```text
OrderItemProcessor

PaymentItemProcessor

RefundItemProcessor
```

Classifier는 이벤트 유형에 따라 Processor를 선택합니다.

```mermaid
flowchart TD
    A["BusinessEvent"] --> B["EventClassifier"]

    B --> C{"EventType"}

    C -->|"ORDER"| D["OrderItemProcessor"]
    C -->|"PAYMENT"| E["PaymentItemProcessor"]
    C -->|"REFUND"| F["RefundItemProcessor"]

    D --> G["ItemWriter"]
    E --> G
    F --> G
```

이러한 방식은 하나의 데이터 소스에서 서로 다른 유형의 이벤트를 읽어 처리하는 배치에 유용합니다.

---

#### 2. 문자열보다 Enum을 이용해 분류 기준을 정의하자

단순한 예제에서는 ID가 1, 2, 3인 값을 사용했습니다.

하지만 실제 운영에서는 숫자만으로 비즈니스 의미를 파악하기 어려울 수 있습니다.

예를 들어 다음 코드가 있다고 가정하겠습니다.

```java
processorMap.get(2);
```

숫자 2가 무엇을 의미하는지 코드만 보고 이해하기 어렵습니다.

따라서 Enum을 이용하여 분류 기준을 명확하게 표현할 수 있습니다.

```java
public enum EventType {

    ORDER,
    PAYMENT,
    REFUND
}
```

이후 Map의 Key를 EventType으로 변경할 수 있습니다.

```java
Map<EventType, ItemProcessor<BusinessEvent, ProcessedEvent>>
```

이를 통해 다음과 같이 설정할 수 있습니다.

```java
Map.of(
        EventType.ORDER, orderProcessor,
        EventType.PAYMENT, paymentProcessor,
        EventType.REFUND, refundProcessor
);
```

이 방식은 코드의 의미를 명확하게 표현하고 잘못된 분류값을 줄이는 데 도움이 됩니다.

---

#### 3. Switch 표현식으로 Classifier를 구현할 수도 있다

Map을 사용하지 않고 Switch 표현식으로 Processor를 선택할 수도 있습니다.

예를 들어 다음과 같은 구조입니다.

```java
Classifier<BusinessEvent, ItemProcessor<?, ? extends ProcessedEvent>>
        classifier = event -> switch (event.type()) {

            case ORDER -> orderProcessor;

            case PAYMENT -> paymentProcessor;

            case REFUND -> refundProcessor;
        };
```

이 방식은 분류 기준이 명확한 Enum일 때 활용하기 좋습니다.

Map 방식과 Switch 방식을 비교하면 다음과 같습니다.

| 구분 | Map 방식 | Switch 방식 |
|---|---|---|
| 분류 기준 | Key | 조건 분기 |
| 확장 | Map에 항목 추가 | Case 추가 |
| 코드 가독성 | 단순한 Key 매핑에 유리 | 명확한 분기 표현에 유리 |
| 동적 구성 | 상대적으로 유리 | 상대적으로 제한적 |
| 주요 활용 | 코드별 Processor 매핑 | Enum 기반 처리 분기 |

정적인 Enum 기반 분류라면 Switch 표현식이 간결할 수 있습니다.

반면 설정에 따라 Processor를 동적으로 구성해야 한다면 Map 방식이 유용할 수 있습니다.

---

#### 4. 지원하지 않는 분류값에 대한 명확한 정책이 필요하다

실무에서는 예상하지 못한 데이터 유형이 전달될 수 있습니다.

예를 들어 새로운 결제 유형이 추가되었지만 배치에는 해당 Processor가 구현되지 않았다고 가정하겠습니다.

```text
EventType = NEW_PAYMENT
```

이 경우 어떻게 처리할지 결정해야 합니다.

대표적인 방법은 다음과 같습니다.

| 정책 | 설명 |
|---|---|
| 예외 발생 | 지원하지 않는 유형을 오류로 처리 |
| 기본 Processor | 기본 처리 로직 실행 |
| 별도 검증 | Processor 실행 전에 지원 여부 확인 |
| 필터링 Processor | 정상적인 제외 대상이면 null 반환 |

중요한 점은 Classifier가 반환하는 null과 ItemProcessor가 반환하는 null의 의미를 구분하는 것입니다.

Classifier는 실행할 Processor를 반환해야 합니다.

반면 ItemProcessor는 처리 결과로 null을 반환하여 Item을 필터링할 수 있습니다.

따라서 **데이터를 필터링하려는 목적이라면 Classifier에서 null을 반환하기보다, 필터링을 수행하는 ItemProcessor를 선택하는 방식이 명확합니다.**

---

#### 5. Classifier와 ItemProcessor의 책임을 분리하자

Classifier는 데이터를 분류하는 역할에 집중하는 것이 좋습니다.

예를 들어 다음과 같은 코드는 권장하기 어렵습니다.

```java
@Override
public ItemProcessor<?, ? extends ProcessInfo> classify(
        ProcessInfo item
) {

    // 데이터베이스 조회

    // 결제 처리

    // 외부 API 호출

    // Processor 선택

    return processor;
}
```

Classifier가 실제 비즈니스 로직까지 수행하면 책임이 많아집니다.

또한 데이터 분류 과정에서 외부 I/O가 발생하면 성능 문제가 발생할 수 있습니다.

따라서 다음과 같이 역할을 분리하는 것이 좋습니다.

```text
Classifier
    │
    ▼
Processor 선택
    │
    ▼
ItemProcessor
    │
    ▼
비즈니스 데이터 처리
```

Classifier는 가능한 한 빠르고 단순하게 실행되도록 설계하는 것이 유리합니다.

---

#### 6. Processor의 상태를 공유하지 않도록 주의하자

ClassifierCompositeItemProcessor는 여러 Processor를 참조합니다.

각 Processor가 Spring Singleton Bean이라면 여러 Item 처리에서 동일한 객체가 사용될 수 있습니다.

예를 들어 다음과 같은 Processor가 있다고 가정하겠습니다.

```java
@Component
public class PaymentItemProcessor
        implements ItemProcessor<ProcessInfo, ProcessInfo> {

    private int count = 0;

    @Override
    public ProcessInfo process(ProcessInfo item) {

        count++;

        return item;
    }
}
```

이 Processor는 내부적으로 count 상태를 변경합니다.

하지만 병렬 처리 환경에서는 여러 스레드가 동일한 객체를 사용할 수 있습니다.

따라서 동시성 문제가 발생할 수 있습니다.

또한 Retry 과정에서 동일한 Item이 다시 처리되면 count가 추가로 증가할 수 있습니다.

가능하면 Processor는 입력 데이터에 따라 결과를 반환하는 무상태 구조로 설계하는 것이 좋습니다.

---

#### 7. Retry와 재시작 시 라우팅 결과가 달라지지 않도록 하자

Spring Batch는 장애가 발생하면 Retry나 Job 재시작을 수행할 수 있습니다.

이때 같은 Item이 다시 처리될 수 있습니다.

예를 들어 첫 번째 실행에서는 다음과 같이 분류되었다고 가정하겠습니다.

```text
PaymentEvent
    │
    ▼
PaymentItemProcessor
```

그런데 두 번째 실행에서는 외부 상태가 변경되어 다른 Processor가 선택된다면 문제가 발생할 수 있습니다.

```text
PaymentEvent
    │
    ▼
RefundItemProcessor
```

동일한 Item에 대해 서로 다른 비즈니스 로직이 실행될 수 있기 때문입니다.

따라서 중요한 배치에서는 가능한 한 **Item에 포함된 안정적인 분류 정보**를 기준으로 Processor를 선택하는 것이 좋습니다.

외부 데이터베이스의 변경 가능한 상태를 기준으로 분류해야 한다면 재시작 시점의 일관성을 별도로 설계해야 합니다.

---

#### 8. ItemProcessor의 null 반환은 필터링을 의미한다

Classifier가 선택한 Processor는 일반적인 ItemProcessor와 동일하게 동작합니다.

따라서 처리 결과로 null을 반환할 수 있습니다.

예를 들어 다음과 같은 Processor가 있다고 가정하겠습니다.

```java
public class CancelledOrderProcessor
        implements ItemProcessor<ProcessInfo, ProcessInfo> {

    @Override
    public ProcessInfo process(ProcessInfo item) {

        return null;
    }
}
```

Classifier가 이 Processor를 선택하면 해당 Item은 필터링됩니다.

따라서 ItemWriter에는 전달되지 않습니다.

```text
Item
    │
    ▼
Classifier
    │
    ▼
CancelledOrderProcessor
    │
    ▼
null
    │
    ▼
ItemWriter 전달 제외
```

여기서 중요한 점은 **Classifier가 null을 반환하는 것과 선택된 Processor가 null을 반환하는 것은 다르다는 사실**입니다.

선택된 Processor의 null 반환은 정상적인 필터링 결과로 처리될 수 있습니다.

---

#### 9. 하나의 Writer가 여러 Processor의 결과를 처리할 수 있어야 한다

이번 예제에서는 세 개의 Processor가 모두 ProcessInfo 타입을 반환합니다.

따라서 하나의 ItemWriter에서 모든 결과를 처리할 수 있습니다.

하지만 실제 비즈니스에서는 다음과 같이 서로 다른 결과 타입이 존재할 수 있습니다.

```text
OrderItemProcessor → OrderResult

PaymentItemProcessor → PaymentResult

RefundItemProcessor → RefundResult
```

이 경우 ItemWriter가 어떤 타입을 처리해야 할지 고민해야 합니다.

대표적인 방법은 공통 인터페이스 또는 공통 출력 DTO를 사용하는 것입니다.

예를 들어 다음과 같이 정의할 수 있습니다.

```java
public interface ProcessedEvent {
}
```

그리고 각 결과 타입이 해당 인터페이스를 구현하도록 구성할 수 있습니다.

```java
public record OrderResult(
        Long orderId
) implements ProcessedEvent {
}
```

```java
public record PaymentResult(
        Long paymentId
) implements ProcessedEvent {
}
```

```java
public record RefundResult(
        Long refundId
) implements ProcessedEvent {
}
```

이 경우 ClassifierCompositeItemProcessor의 출력 타입을 ProcessedEvent로 구성할 수 있습니다.

```text
ClassifierCompositeItemProcessor<BusinessEvent, ProcessedEvent>
```

다만 실제 선택된 Processor의 입력 타입이 전달되는 BusinessEvent와 호환되어야 합니다.

또한 Writer가 각 결과 타입을 어떻게 저장할지 명확하게 정의해야 합니다.

---

#### 10. 조건별 처리와 다단계 처리를 함께 구성할 수 있다

ClassifierCompositeItemProcessor와 CompositeItemProcessor는 서로 다른 역할을 합니다.

하지만 두 구현체를 조합할 수도 있습니다.

예를 들어 주문 처리에는 다음 단계가 필요하다고 가정하겠습니다.

```text
주문 검증
    │
    ▼
주문 금액 계산
    │
    ▼
주문 상태 변경
```

반면 결제 처리에는 다음 단계가 필요하다고 가정하겠습니다.

```text
결제 정보 검증
    │
    ▼
결제 승인 결과 반영
    │
    ▼
결제 상태 변경
```

이 경우 ClassifierCompositeItemProcessor에서 각 비즈니스 유형에 맞는 CompositeItemProcessor를 선택하도록 구성할 수 있습니다.

```mermaid
flowchart TD
    A["BusinessEvent"] --> B["ClassifierCompositeItemProcessor"]

    B --> C{"EventType"}

    C -->|"ORDER"| D["OrderCompositeItemProcessor"]
    C -->|"PAYMENT"| E["PaymentCompositeItemProcessor"]

    D --> F["주문 검증"]
    F --> G["금액 계산"]
    G --> H["주문 상태 변경"]

    E --> I["결제 검증"]
    I --> J["승인 결과 반영"]
    J --> K["결제 상태 변경"]

    H --> L["ItemWriter"]
    K --> L
```

이러한 구조에서는 두 가지 패턴을 함께 활용합니다.

첫 번째는 Routing입니다.

데이터 유형에 따라 처리 파이프라인을 선택합니다.

두 번째는 Chaining입니다.

선택된 파이프라인 내부에서 여러 처리 단계를 순차적으로 실행합니다.

복잡한 배치 시스템에서는 이러한 조합이 유용할 수 있습니다.

---

#### 11. 처리 유형별 모니터링 지표를 수집하자

ClassifierCompositeItemProcessor는 서로 다른 Processor에 Item을 분배합니다.

따라서 운영 환경에서는 어떤 Processor가 얼마나 많은 데이터를 처리했는지 확인하는 것이 좋습니다.

예를 들어 다음과 같은 지표를 생각할 수 있습니다.

| Processor | 처리 건수 | 실패 건수 |
|---|---:|---:|
| OrderItemProcessor | 10,000 | 5 |
| PaymentItemProcessor | 8,000 | 2 |
| RefundItemProcessor | 1,000 | 1 |

이러한 지표는 특정 처리 유형에서 오류가 집중되는지 확인하는 데 도움이 됩니다.

다만 Processor 내부에서 호출 횟수를 단순히 증가시키는 방식은 Retry와 재처리로 인해 실제 최종 처리 건수와 차이가 발생할 수 있습니다.

따라서 정확한 처리 통계가 필요하다면 Step의 실행 결과와 처리 이력, 커밋 여부 등을 함께 고려해야 합니다.

---

#### 12. Classifier 자체도 테스트해야 한다

ClassifierCompositeItemProcessor를 사용하는 경우에는 두 가지 수준으로 테스트하는 것이 좋습니다.

첫 번째는 Classifier의 분류 규칙입니다.

예를 들어 다음과 같습니다.

```text
ID = 1 → Processor 1

ID = 2 → Processor 2

ID = 3 → Processor 3
```

두 번째는 선택된 Processor가 실제로 올바른 처리를 수행하는지입니다.

예를 들어 다음과 같습니다.

```text
Processor 1 → 주문 처리

Processor 2 → 결제 처리

Processor 3 → 환불 처리
```

이러한 테스트를 분리하면 오류가 Classifier의 라우팅 규칙에서 발생했는지, 실제 Processor의 비즈니스 로직에서 발생했는지 쉽게 구분할 수 있습니다.

특히 새로운 처리 유형이 추가되면 분류 규칙을 검증하는 테스트도 함께 추가하는 것이 좋습니다.

---

### ClassifierCompositeItemProcessor와 ClassifierCompositeItemWriter의 차이

Spring Batch는 ItemProcessor뿐 아니라 ItemWriter에도 Classifier를 활용하는 구현체를 제공합니다.

대표적으로 `ClassifierCompositeItemWriter`가 있습니다.

두 구현체는 조건에 따라 처리 대상을 선택한다는 공통점이 있습니다.

하지만 선택하는 대상이 다릅니다.

#### ClassifierCompositeItemProcessor

ItemProcessor를 선택합니다.

```text
Item
    │
    ▼
Classifier
    │
    ▼
선택된 ItemProcessor
    │
    ▼
ItemWriter
```

#### ClassifierCompositeItemWriter

ItemWriter를 선택합니다.

```text
Item
    │
    ▼
Classifier
    │
    ▼
선택된 ItemWriter
```

두 구현체를 비교하면 다음과 같습니다.

| 구분 | ClassifierCompositeItemProcessor | ClassifierCompositeItemWriter |
|---|---|---|
| 선택 대상 | ItemProcessor | ItemWriter |
| 주요 목적 | 조건별 데이터 가공 | 조건별 데이터 저장 |
| 실행 단계 | Processor | Writer |
| 대표 활용 | 주문·결제·환불 로직 분기 | 데이터 유형별 저장소 분기 |
| 분류 기준 | Item의 속성 | Item의 속성 |

예를 들어 주문 데이터는 주문 Processor에서 가공하고, 결제 데이터는 결제 Processor에서 가공하는 경우 ClassifierCompositeItemProcessor를 사용할 수 있습니다.

반면 특정 데이터는 데이터베이스에 저장하고, 다른 데이터는 파일에 기록해야 한다면 ClassifierCompositeItemWriter를 고려할 수 있습니다.

---

### Spring Batch 버전별 주요 차이

Spring Batch 5.x와 6.x에서는 주요 클래스의 패키지가 다릅니다.

| 항목 | Spring Batch 5.x | Spring Batch 6.x |
|---|---|---|
| ItemProcessor | `org.springframework.batch.item` | `org.springframework.batch.infrastructure.item` |
| ClassifierCompositeItemProcessor | `org.springframework.batch.item.support` | `org.springframework.batch.infrastructure.item.support` |
| ClassifierCompositeItemProcessorBuilder | `org.springframework.batch.item.support.builder` | `org.springframework.batch.infrastructure.item.support.builder` |
| Classifier | `org.springframework.classify` | `org.springframework.classify` |
| classifier() | 지원 | 지원 |
| Map 기반 분류 | 직접 구현 가능 | 직접 구현 가능 |
| Chunk 기반 처리 | 지원 | 지원 |

Spring Batch 6.x에서는 다음 import를 사용합니다.

```java
import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.batch.infrastructure.item.support.ClassifierCompositeItemProcessor;

import org.springframework.batch.infrastructure.item.support.builder.ClassifierCompositeItemProcessorBuilder;

import org.springframework.classify.Classifier;
```

Spring Batch 5.x에서는 다음 import를 사용합니다.

```java
import org.springframework.batch.item.ItemProcessor;

import org.springframework.batch.item.support.ClassifierCompositeItemProcessor;

import org.springframework.batch.item.support.builder.ClassifierCompositeItemProcessorBuilder;

import org.springframework.classify.Classifier;
```

Spring Batch 6.x에서는 Chunk 기반 Step을 다음과 같이 구성할 수 있습니다.

```java
return new StepBuilder(
        "classifierStep",
        jobRepository
)
        .<ProcessInfo, ProcessInfo>chunk(100)
        .transactionManager(transactionManager)
        .reader(reader)
        .processor(classifierCompositeItemProcessor)
        .writer(writer)
        .build();
```

Spring Batch 6.0부터 기존의 `chunk(int, transactionManager)` 방식은 Deprecated 처리되었습니다.

따라서 Spring Batch 6.x에서는 `chunk(int)`와 `transactionManager()`를 분리하여 설정하는 방식을 사용하는 것이 좋습니다.

---

### 전체 구조

지금까지 살펴본 ClassifierCompositeItemProcessor의 전체 처리 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ItemReader"]

    C --> D["ProcessInfo 반환"]

    D --> E["ClassifierCompositeItemProcessor"]

    E --> F["Classifier.classify(item)"]

    F --> G["ProcessInfo.id 확인"]

    G --> H["processorMap.get(id)"]

    H --> I{"선택된 Processor"}

    I -->|"ID = 1"| J["CustomItemProcessor1"]
    I -->|"ID = 2"| K["CustomItemProcessor2"]
    I -->|"ID = 3"| L["CustomItemProcessor3"]

    J --> M["process(item)"]
    K --> M
    L --> M

    M --> N{"처리 결과"}

    N -->|"정상 Item"| O["Chunk에 추가"]
    N -->|"null"| P["Item 필터링"]

    O --> Q["ItemWriter"]

    P --> R["다음 Item 처리"]

    Q --> S["최종 데이터 저장"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| ItemReader | 데이터를 하나씩 반환 |
| ClassifierCompositeItemProcessor | 분류와 Processor 실행 연결 |
| Classifier | 적절한 Processor 선택 |
| classify() | 분류 로직 실행 |
| ProcessInfo | 분류 대상 데이터 |
| processorMap | ID와 Processor의 매핑 정보 |
| CustomItemProcessor1 | 첫 번째 유형 처리 |
| CustomItemProcessor2 | 두 번째 유형 처리 |
| CustomItemProcessor3 | 세 번째 유형 처리 |
| process() | 선택된 Processor의 데이터 가공 |
| ItemWriter | 최종 처리 결과 저장 |

전체 과정을 요약하면 다음과 같습니다.

먼저 ItemReader가 데이터를 읽습니다.

Spring Batch는 읽은 Item을 ClassifierCompositeItemProcessor에 전달합니다.

ClassifierCompositeItemProcessor는 Classifier의 classify()를 호출합니다.

Classifier는 Item의 분류 기준을 확인하고 적절한 ItemProcessor를 반환합니다.

ClassifierCompositeItemProcessor는 반환된 ItemProcessor의 process()를 호출합니다.

선택된 Processor는 실제 데이터 가공을 수행합니다.

마지막으로 처리 결과가 Chunk에 추가되고 ItemWriter에 전달됩니다.

---

### 정리

Spring Batch의 `ClassifierCompositeItemProcessor`는 입력 데이터의 조건에 따라 여러 ItemProcessor 중 하나를 선택하여 실행하는 구현체입니다.

기존 CompositeItemProcessor가 여러 Processor를 순서대로 실행하는 Chaining 패턴을 사용한다면, ClassifierCompositeItemProcessor는 조건에 따라 하나의 Processor를 선택하는 Routing 패턴을 사용합니다.

ClassifierCompositeItemProcessor에서 가장 중요한 구성 요소는 Classifier입니다.

Classifier는 다음과 같은 인터페이스를 제공합니다.

```java
public interface Classifier<C, T> {

    T classify(C classifiable);
}
```

여기서 C는 분류 대상 데이터의 타입입니다.

T는 분류 결과로 반환할 객체의 타입입니다.

ClassifierCompositeItemProcessor에서는 일반적으로 ItemProcessor를 반환하도록 Classifier를 구성합니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```text
ProcessInfo(id=1)
    │
    ▼
CustomItemProcessor1
```

```text
ProcessInfo(id=2)
    │
    ▼
CustomItemProcessor2
```

```text
ProcessInfo(id=3)
    │
    ▼
CustomItemProcessor3
```

이번 예제에서는 Map을 이용하여 ID와 Processor를 연결했습니다.

Classifier는 ProcessInfo의 ID를 확인하고 processorMap에서 해당 Processor를 조회합니다.

그리고 선택된 Processor를 반환합니다.

ClassifierCompositeItemProcessor는 반환된 Processor의 process()를 실행합니다.

이 과정에서 중요한 점은 **Classifier가 Item을 직접 가공하는 것이 아니라 Item을 처리할 Processor를 선택한다는 사실**입니다.

또한 여러 Processor를 모두 실행하지 않고 선택된 Processor 하나를 실행합니다.

따라서 데이터 유형에 따라 서로 다른 비즈니스 로직을 적용해야 하는 경우 유용합니다.

실무에서는 주문·결제·환불 처리, 데이터 유형별 검증, 국가별 데이터 변환, 정산 유형별 처리 등 다양한 상황에서 활용할 수 있습니다.

다만 안정적인 배치 시스템을 구현하려면 다음 사항을 함께 고려해야 합니다.

Classifier의 분류 기준이 명확해야 합니다.

지원하지 않는 분류값에 대한 정책을 정의해야 합니다.

선택된 Processor의 입력과 출력 타입이 서로 호환되어야 합니다.

Retry와 재시작 시 동일한 데이터가 다른 Processor로 분류되지 않도록 주의해야 합니다.

또한 각 Processor가 상태를 공유하지 않도록 설계하고, 분류 규칙과 비즈니스 로직을 각각 테스트해야 합니다.

복잡한 처리 구조에서는 CompositeItemProcessor와 ClassifierCompositeItemProcessor를 조합할 수도 있습니다.

즉, ClassifierCompositeItemProcessor로 비즈니스 유형에 적합한 처리 파이프라인을 선택하고, 선택된 CompositeItemProcessor 내부에서 여러 데이터 가공 단계를 순차적으로 실행하도록 구성할 수 있습니다.

결국 ClassifierCompositeItemProcessor를 사용하는 핵심 목적은 **조건별 비즈니스 로직을 분리하고, 입력 데이터에 맞는 처리 전략을 유연하게 선택하는 것**입니다.

#### 한 줄 요약

**ClassifierCompositeItemProcessor는 Classifier의 classify()를 이용하여 입력 데이터의 조건에 맞는 ItemProcessor를 선택하고 실행하는 Spring Batch의 Routing 기반 ItemProcessor로, 여러 처리 로직을 독립적으로 관리하면서 조건별 데이터 가공을 유연하게 구현할 수 있습니다.**
