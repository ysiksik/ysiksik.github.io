---
layout: post
bigtitle: '스프링 배치'
subtitle: 10. 스프링 배치 청크 프로세스 활용 - ItemWriter 
date: '2026-12-09 00:00:00 +0900'
categories:
- spring-placement
comments: true

---

# 10. 스프링 배치 청크 프로세스 활용 - ItemWriter

# 10. 스프링 배치 청크 프로세스 활용 - ItemWriter  

* toc
{:toc}

---

## FlatFlieItemWriter - 개념 및 API 소개

### Spring Batch FlatFileItemWriter의 개념과 내부 구조 및 LineAggregator, FieldExtractor 활용 방법

Spring Batch는 데이터를 읽고 처리하는 기능뿐 아니라, 처리한 데이터를 다양한 저장소에 기록하기 위한 `ItemWriter` 구현체도 제공합니다.

앞서 살펴본 `ItemReader`는 파일이나 데이터베이스에서 데이터를 읽어 Java 객체로 변환하는 역할을 담당했습니다.

반면 `ItemWriter`는 Java 객체를 전달받아 파일이나 데이터베이스와 같은 저장소에 기록하는 역할을 담당합니다.

예를 들어 고객 데이터를 조회하여 CSV 파일로 내보내는 작업을 생각해 보겠습니다.

```text
Database
    │
    ▼
ItemReader
    │
    ▼
Customer 객체
    │
    ▼
ItemProcessor
    │
    ▼
Customer 객체
    │
    ▼
ItemWriter
    │
    ▼
customers.csv
```

이러한 작업은 고객 정보 내보내기, 정산 파일 생성, 외부 시스템 연동, 통계 데이터 추출 등 다양한 배치 시스템에서 사용됩니다.

Spring Batch는 출력 데이터의 형태에 따라 여러 ItemWriter 구현체를 제공합니다.

| 데이터 유형 | 대표 ItemReader | 대표 ItemWriter |
|---|---|---|
| Flat File | FlatFileItemReader | FlatFileItemWriter |
| XML | StaxEventItemReader | StaxEventItemWriter |
| JSON | JsonItemReader | JsonFileItemWriter |
| JDBC | JdbcCursorItemReader, JdbcPagingItemReader | JdbcBatchItemWriter |
| JPA | JpaCursorItemReader, JpaPagingItemReader | JpaItemWriter |

여기서 중요한 점은 Reader와 Writer가 반드시 같은 유형이어야 하는 것은 아니라는 사실입니다.

예를 들어 JDBC로 데이터를 읽고 CSV 파일로 저장할 수도 있습니다.

반대로 CSV 파일에서 데이터를 읽고 JPA를 통해 데이터베이스에 저장할 수도 있습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["Java Object"]

    B --> C["ItemProcessor"]

    C --> D["ItemWriter"]

    E["CSV / XML / JSON / Database"] --> A

    D --> F["CSV"]
    D --> G["XML"]
    D --> H["JSON"]
    D --> I["Database"]
```

이 중 `FlatFileItemWriter`는 Java 객체를 구분자 기반 또는 고정 길이 기반의 텍스트 파일로 기록하는 구현체입니다.

이번에는 FlatFileItemWriter의 기본 개념과 내부 구조를 이해하고, `LineAggregator`와 `FieldExtractor`가 객체를 문자열로 변환하는 과정을 자세히 살펴보겠습니다.

---

### 개념

#### ItemWriter란?

`ItemWriter<T>`는 Spring Batch에서 데이터를 기록하는 역할을 담당하는 인터페이스입니다.

Spring Batch 6.x 기준으로 핵심 메서드는 다음과 같습니다.

```java
public interface ItemWriter<T> {

    void write(Chunk<? extends T> chunk) throws Exception;
}
```

ItemReader와 비교하면 다음과 같은 차이가 있습니다.

**ItemReader**

```java
T read() throws Exception;
```

ItemReader는 호출될 때마다 하나의 Item을 반환합니다.

**ItemWriter**

```java
void write(Chunk<? extends T> chunk) throws Exception;
```

ItemWriter는 여러 Item이 포함된 Chunk를 전달받아 처리합니다.

예를 들어 Chunk Size를 3으로 설정했다고 가정하겠습니다.

```text
ItemReader.read()
    │
    ├── Customer 1
    ├── Customer 2
    └── Customer 3
    │
    ▼
Chunk<Customer>
    │
    ▼
ItemWriter.write()
```

ItemReader는 데이터를 하나씩 반환하지만, ItemWriter는 일반적으로 Chunk에 포함된 여러 데이터를 전달받습니다.

따라서 다음 두 개념을 구분해야 합니다.

| 구분 | ItemReader | ItemWriter |
|---|---|---|
| 핵심 역할 | 데이터 읽기 | 데이터 쓰기 |
| 주요 메서드 | read() | write() |
| 처리 단위 | Item 하나 | Chunk |
| 반환값 | Item 또는 null | void |
| 주요 동작 | 데이터를 객체로 변환 | 객체를 저장소에 기록 |

**ItemWriter가 Chunk를 전달받는다는 사실은 중요한 특징입니다.**

다만 FlatFileItemWriter는 전달받은 Chunk를 파일에 기록할 때 각 Item을 하나의 문자열로 변환하는 과정을 반복합니다.

---

### FlatFileItemWriter란?

`FlatFileItemWriter<T>`는 Java 객체를 텍스트 파일에 기록하는 ItemWriter 구현체입니다.

일반적으로 다음과 같은 파일을 생성할 때 사용합니다.

- CSV 파일
- TSV 파일
- 구분자 기반 TXT 파일
- 고정 길이 기반 텍스트 파일
- 외부 시스템 연동용 데이터 파일

예를 들어 다음과 같은 Customer 객체가 있다고 가정하겠습니다.

```java
public class Customer {

    private Long id;

    private String firstName;

    private String lastName;

    private LocalDate birthDate;
}
```

객체의 실제 값은 다음과 같습니다.

```text
Customer

id        = 1
firstName = hong
lastName  = kildong
birthDate = 2000-01-01
```

FlatFileItemWriter를 이용하면 다음과 같은 문자열로 변환하여 파일에 기록할 수 있습니다.

```text
1|hong|kildong|2000-01-01
```

또는 쉼표를 구분자로 사용할 수도 있습니다.

```text
1,hong,kildong,2000-01-01
```

고정 길이 형식으로 기록하는 것도 가능합니다.

```text
00001hong      kildong   2000-01-01
```

이처럼 동일한 Java 객체라도 어떤 방식으로 문자열을 구성하는지에 따라 서로 다른 파일 형식으로 기록할 수 있습니다.

#### FlatFileItemWriter의 주요 특징

| 특징 | 설명 |
|---|---|
| 처리 대상 | Java 객체 |
| 출력 대상 | 텍스트 파일 |
| 주요 설정 | Resource, LineAggregator |
| 데이터 변환 | 객체를 문자열로 변환 |
| 구분자 방식 | DelimitedLineAggregator |
| 고정 길이 방식 | FormatterLineAggregator |
| Header | FlatFileHeaderCallback |
| Footer | FlatFileFooterCallback |
| 파일 추가 쓰기 | append |
| 기존 파일 관리 | shouldDeleteIfExists |
| 빈 파일 관리 | shouldDeleteIfEmpty |
| 재시작 | ExecutionContext 기반 상태 관리 |
| 트랜잭션 | 트랜잭션 연계 버퍼링 지원 |

FlatFileItemWriter를 이해하는 데 가장 중요한 요소는 `Resource`와 `LineAggregator`입니다.

---

### FlatFileItemWriter의 핵심 구성 요소

FlatFileItemWriter는 크게 두 가지 요소를 중심으로 동작합니다.

첫 번째는 **어디에 기록할 것인가**를 결정하는 Resource입니다.

두 번째는 **어떤 문자열로 기록할 것인가**를 결정하는 LineAggregator입니다.

```mermaid
flowchart TD
    A["FlatFileItemWriter"] --> B["Resource"]

    A --> C["LineAggregator"]

    B --> D["출력 파일 경로"]

    C --> E["Item을 문자열로 변환"]

    E --> F["문자열 생성"]

    F --> D
```

각 구성 요소를 구체적으로 살펴보겠습니다.

---

### Resource

#### Resource란?

`Resource`는 데이터를 기록할 대상 파일의 위치를 나타냅니다.

예를 들어 다음과 같은 경로에 파일을 생성할 수 있습니다.

```text
/var/batch/output/customers.txt
```

Spring에서는 Resource 추상화를 제공하며 파일 시스템의 리소스를 표현하기 위해 `FileSystemResource`를 사용할 수 있습니다.

```java
Resource resource =
        new FileSystemResource(
                "/var/batch/output/customers.txt"
        );
```

FlatFileItemWriterBuilder에서는 다음과 같이 설정합니다.

```java
.resource(
        new FileSystemResource(
                "/var/batch/output/customers.txt"
        )
)
```

Spring Batch 6.x의 Builder API에서 출력 대상은 `WritableResource`로 지정합니다.

따라서 실제로 쓰기가 가능한 리소스를 사용해야 합니다.

대표적인 예는 다음과 같습니다.

```java
new FileSystemResource(
        "/var/batch/output/customers.txt"
);
```

#### 출력 경로 설정 시 주의사항

출력 파일이 생성될 디렉터리는 미리 준비하는 것이 좋습니다.

예를 들어 다음 경로에 기록한다고 가정하겠습니다.

```text
build/output/customers.txt
```

`build/output` 디렉터리가 존재하지 않는다면 파일 생성 과정에서 문제가 발생할 수 있습니다.

따라서 다음과 같이 디렉터리를 생성할 수 있습니다.

```java
Files.createDirectories(
        Path.of("build/output")
);
```

실무에서는 파일 쓰기 권한, 디스크 사용량, 출력 디렉터리의 존재 여부도 함께 확인해야 합니다.

---

### LineAggregator

#### 기본 개념

`LineAggregator<T>`는 전달받은 Item을 하나의 문자열로 변환하는 인터페이스입니다.

인터페이스의 구조는 다음과 같습니다.

```java
public interface LineAggregator<T> {

    String aggregate(T item);
}
```

핵심 메서드는 `aggregate()`입니다.

```java
String aggregate(T item);
```

하나의 객체를 전달받아 문자열을 반환합니다.

예를 들어 Customer 객체가 전달되면 다음과 같이 변환할 수 있습니다.

```text
Customer 객체

id        = 1
firstName = hong
lastName  = kildong
birthDate = 2000-01-01

        │
        ▼

LineAggregator.aggregate()

        │
        ▼

"1|hong|kildong|2000-01-01"
```

이렇게 만들어진 문자열을 FlatFileItemWriter가 파일에 기록합니다.

#### LineAggregator의 역할

LineAggregator가 직접 파일을 생성하거나 기록하는 것은 아닙니다.

LineAggregator는 객체를 문자열로 변환하는 역할만 담당합니다.

실제 파일 기록은 FlatFileItemWriter가 수행합니다.

```mermaid
flowchart TD
    A["Customer 객체"] --> B["LineAggregator"]

    B --> C["aggregate()"]

    C --> D["문자열 반환"]

    D --> E["FlatFileItemWriter"]

    E --> F["파일 기록"]
```

이러한 역할 분리는 중요한 설계 특징입니다.

객체를 문자열로 변환하는 규칙과 파일을 기록하는 기능이 서로 분리되어 있기 때문입니다.

예를 들어 구분자를 쉼표에서 파이프로 변경하더라도 파일 기록 기능 자체를 수정할 필요는 없습니다.

LineAggregator의 설정만 변경하면 됩니다.

---

### FlatFileItemReader와 FlatFileItemWriter의 관계

앞서 살펴본 FlatFileItemReader에서는 `LineTokenizer`를 사용했습니다.

LineTokenizer는 하나의 문자열을 여러 필드로 분리합니다.

반면 FlatFileItemWriter의 LineAggregator는 여러 필드 값을 하나의 문자열로 결합합니다.

두 인터페이스는 개념적으로 반대 방향으로 동작합니다.

#### FlatFileItemReader

```text
"1|hong|kildong|2000-01-01"

        │
        ▼

LineTokenizer

        │
        ▼

FieldSet

[1, hong, kildong, 2000-01-01]

        │
        ▼

FieldSetMapper

        │
        ▼

Customer 객체
```

#### FlatFileItemWriter

```text
Customer 객체

        │
        ▼

FieldExtractor

        │
        ▼

Object[]

[1, hong, kildong, 2000-01-01]

        │
        ▼

LineAggregator

        │
        ▼

"1|hong|kildong|2000-01-01"
```

두 처리 과정을 비교하면 다음과 같습니다.

| 구분 | FlatFileItemReader | FlatFileItemWriter |
|---|---|---|
| 처리 방향 | 문자열 → 객체 | 객체 → 문자열 |
| 필드 분리·추출 | LineTokenizer | FieldExtractor |
| 객체 매핑·문자열 결합 | FieldSetMapper | LineAggregator |
| 주요 처리 | tokenize() | extract(), aggregate() |
| 최종 결과 | Java 객체 | 문자열 |

특히 LineTokenizer와 LineAggregator의 역할을 정확히 구분하는 것이 중요합니다.

LineTokenizer는 문자열을 여러 값으로 분리합니다.

LineAggregator는 여러 값을 하나의 문자열로 결합합니다.

---

### LineAggregator의 구현체

Spring Batch는 대표적으로 세 가지 LineAggregator 구현체를 제공합니다.

| 구현체 | 역할 |
|---|---|
| PassThroughLineAggregator | 전달받은 객체의 문자열 표현 사용 |
| DelimitedLineAggregator | 구분자로 필드 결합 |
| FormatterLineAggregator | 지정한 포맷으로 필드 결합 |

각 구현체를 자세히 살펴보겠습니다.

---

### PassThroughLineAggregator

#### 기본 개념

`PassThroughLineAggregator`는 전달받은 Item의 문자열 표현을 그대로 사용하는 구현체입니다.

객체를 특정 구분자나 고정 길이 형식으로 변환하지 않습니다.

대상 객체의 `toString()` 결과를 사용합니다.

개념적으로 다음과 같습니다.

```java
public class PassThroughLineAggregator<T>
        implements LineAggregator<T> {

    @Override
    public String aggregate(T item) {

        return item.toString();
    }
}
```

예를 들어 다음 문자열을 전달한다고 가정하겠습니다.

```java
String item = "hello spring batch";
```

PassThroughLineAggregator를 사용하면 다음 문자열이 반환됩니다.

```text
hello spring batch
```

#### 사용 예제

```java
PassThroughLineAggregator<String> aggregator =
        new PassThroughLineAggregator<>();

String result = aggregator.aggregate(
        "hello spring batch"
);

System.out.println(result);
```

실행 결과는 다음과 같습니다.

```text
hello spring batch
```

#### 객체를 전달한다면?

Customer 객체를 전달할 수도 있습니다.

```java
Customer customer = new Customer(
        1L,
        "hong",
        "kildong",
        LocalDate.of(2000, 1, 1)
);
```

하지만 이 경우 Customer 클래스의 `toString()` 구현에 따라 결과가 달라집니다.

예를 들어 다음과 같이 구현되어 있다면

```java
@Override
public String toString() {

    return id + "|" +
            firstName + "|" +
            lastName + "|" +
            birthDate;
}
```

최종 결과는 다음과 같습니다.

```text
1|hong|kildong|2000-01-01
```

이처럼 객체의 문자열 표현이 이미 원하는 파일 형식이라면 PassThroughLineAggregator를 사용할 수 있습니다.

다만 파일 출력 형식을 도메인 객체의 `toString()`에 의존시키면 출력 요구사항이 변경될 때 도메인 객체까지 수정해야 할 수 있습니다.

따라서 구조화된 파일을 생성하는 경우에는 DelimitedLineAggregator나 FormatterLineAggregator를 사용하는 것이 일반적으로 더 명확합니다.

---

### DelimitedLineAggregator

#### 기본 개념

`DelimitedLineAggregator`는 객체의 필드 값을 지정한 구분자로 연결하여 하나의 문자열로 만드는 구현체입니다.

예를 들어 다음과 같은 필드가 있다고 가정하겠습니다.

```text
id        = 1
firstName = hong
lastName  = kildong
birthDate = 2000-01-01
```

구분자를 쉼표로 지정하면 다음과 같이 변환합니다.

```text
1,hong,kildong,2000-01-01
```

구분자를 파이프로 지정하면 다음과 같이 변환합니다.

```text
1|hong|kildong|2000-01-01
```

구분자를 탭으로 설정하면 TSV 형식을 생성할 수도 있습니다.

#### 기본 처리 구조

DelimitedLineAggregator는 FieldExtractor와 함께 사용됩니다.

```mermaid
flowchart TD
    A["Customer 객체"] --> B["FieldExtractor"]

    B --> C["Object[]"]

    C --> D["DelimitedLineAggregator"]

    D --> E["구분자 삽입"]

    E --> F["문자열 반환"]
```

예를 들어 FieldExtractor가 다음 배열을 반환했다고 가정하겠습니다.

```java
Object[] fields = {
        1L,
        "hong",
        "kildong",
        "2000-01-01"
};
```

Delimiter를 `|`로 설정하면 각 필드 사이에 파이프 문자를 삽입합니다.

최종 결과는 다음과 같습니다.

```text
1|hong|kildong|2000-01-01
```

#### 주요 설정

```java
DelimitedLineAggregator<Customer> aggregator =
        new DelimitedLineAggregator<>();

aggregator.setDelimiter("|");
```

여기서 `setDelimiter()`는 필드 사이에 삽입할 구분자를 설정합니다.

기본 구분자는 쉼표입니다.

Spring Batch 5.1부터는 각 필드를 감싸는 Quote Character를 설정하는 기능도 제공됩니다.

```java
aggregator.setQuoteCharacter("\"");
```

다만 단순히 Quote Character를 설정했다고 해서 복잡한 CSV 이스케이프 규칙까지 모두 충족한다고 가정해서는 안 됩니다.

필드에 구분자, 따옴표, 줄바꿈이 포함될 수 있다면 실제 생성 결과가 연동 시스템의 CSV 규격에 맞는지 검증해야 합니다.

---

### FormatterLineAggregator

#### 기본 개념

`FormatterLineAggregator`는 지정된 포맷에 따라 객체의 필드 값을 문자열로 변환합니다.

주로 고정 길이 기반의 텍스트 파일을 생성할 때 사용합니다.

예를 들어 다음과 같은 고객 정보가 있다고 가정하겠습니다.

```text
id        = 1
firstName = hong
lastName  = kildong
```

출력 형식을 다음과 같이 정의할 수 있습니다.

| 필드 | 출력 너비 | 정렬 |
|---|---:|---|
| id | 5 | 오른쪽 |
| firstName | 10 | 왼쪽 |
| lastName | 10 | 왼쪽 |

이 경우 다음과 같은 문자열을 생성할 수 있습니다.

```text
    1hong      kildong   
```

각 필드는 지정된 너비에 따라 공백을 채워 출력됩니다.

#### 주요 설정

```java
FormatterLineAggregator<Customer> aggregator =
        new FormatterLineAggregator<>();

aggregator.setFormat(
        "%5s%-10s%-10s"
);
```

포맷 문자열의 의미는 다음과 같습니다.

| 포맷 | 의미 |
|---|---|
| `%5s` | 최소 5칸, 오른쪽 정렬 |
| `%-10s` | 최소 10칸, 왼쪽 정렬 |
| `%05d` | 5칸, 부족한 자리를 0으로 채우는 정수 |
| `%.2f` | 소수점 아래 두 자리 출력 |
| `%10.10s` | 문자열을 최대 10자까지 출력하고 최소 10칸 확보 |

FormatterLineAggregator는 Java의 `Formatter` 문법을 활용합니다.

여기서 중요한 점이 있습니다.

**포맷의 너비는 기본적으로 최소 너비를 의미하며, 반드시 최대 길이를 제한하는 것은 아닙니다.**

예를 들어 `%10s`로 설정했더라도 실제 문자열이 15자라면 15자가 그대로 출력될 수 있습니다.

따라서 엄격한 고정 길이 파일을 생성해야 한다면 필드의 길이를 별도로 검증해야 합니다.

또한 한글처럼 UTF-8에서 여러 바이트로 인코딩되는 문자가 포함된다면 문자 수와 바이트 수를 구분해야 합니다.

외부 시스템이 바이트 단위의 고정 길이를 요구한다면 단순한 FormatterLineAggregator 설정만으로는 충분하지 않을 수 있습니다.

---

### FieldExtractor

#### 기본 개념

`FieldExtractor<T>`는 전달받은 Item에서 필요한 필드 값을 추출하여 Object 배열로 반환하는 인터페이스입니다.

인터페이스의 구조는 다음과 같습니다.

```java
public interface FieldExtractor<T> {

    Object[] extract(T item);
}
```

핵심 메서드는 `extract()`입니다.

```java
Object[] extract(T item);
```

예를 들어 다음 Customer 객체가 있다고 가정하겠습니다.

```text
Customer

id        = 1
firstName = hong
lastName  = kildong
birthDate = 2000-01-01
```

FieldExtractor는 다음과 같은 배열을 생성합니다.

```java
Object[] fields = {
        1L,
        "hong",
        "kildong",
        LocalDate.of(2000, 1, 1)
};
```

여기서 중요한 것은 **FieldExtractor 자체가 최종 문자열을 생성하지는 않는다는 점**입니다.

FieldExtractor는 객체에서 필요한 값만 추출합니다.

이후 LineAggregator가 추출된 값을 하나의 문자열로 결합합니다.

#### FieldExtractor의 처리 과정

```mermaid
flowchart TD
    A["Customer 객체"] --> B["FieldExtractor.extract()"]

    B --> C["Object 배열 생성"]

    C --> D["id"]
    C --> E["firstName"]
    C --> F["lastName"]
    C --> G["birthDate"]

    D --> H["LineAggregator"]
    E --> H
    F --> H
    G --> H

    H --> I["하나의 문자열 생성"]
```

FieldExtractor에는 대표적으로 두 가지 구현체가 있습니다.

| 구현체 | 역할 |
|---|---|
| BeanWrapperFieldExtractor | JavaBean 프로퍼티 값 추출 |
| PassThroughFieldExtractor | 배열이나 Collection 등의 값을 전달 |

---

### BeanWrapperFieldExtractor

#### 기본 개념

`BeanWrapperFieldExtractor`는 Java 객체의 프로퍼티에서 필요한 값을 추출하는 구현체입니다.

예를 들어 다음과 같은 Customer 클래스가 있다고 가정하겠습니다.

```java
public class Customer {

    private Long id;
    private String firstName;
    private String lastName;
    private LocalDate birthDate;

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

이 객체에서 필요한 프로퍼티를 추출할 수 있습니다.

#### 사용 예제

```java
BeanWrapperFieldExtractor<Customer> extractor =
        new BeanWrapperFieldExtractor<>();

extractor.setNames(
        new String[]{
                "id",
                "firstName",
                "lastName",
                "birthDate"
        }
);

extractor.afterPropertiesSet();
```

여기서 중요한 메서드는 `setNames()`입니다.

```java
extractor.setNames(
        new String[]{
                "id",
                "firstName",
                "lastName",
                "birthDate"
        }
);
```

이 설정은 어떤 프로퍼티를 어떤 순서로 추출할지 결정합니다.

예를 들어 다음과 같이 설정할 수도 있습니다.

```java
extractor.setNames(
        new String[]{
                "lastName",
                "firstName",
                "id"
        }
);
```

이 경우 추출 순서는 다음과 같습니다.

```text
lastName
firstName
id
```

즉, **BeanWrapperFieldExtractor에서는 프로퍼티 이름의 순서가 파일 컬럼의 순서를 결정합니다.**

이 기능은 실무에서 중요합니다.

파일의 컬럼 순서는 외부 시스템과 약속한 인터페이스 규격일 수 있기 때문입니다.

#### 내부 동작

BeanWrapperFieldExtractor는 Spring의 BeanWrapper 기능을 이용하여 JavaBean 프로퍼티 값을 읽습니다.

따라서 단순히 private 필드에 직접 접근하는 기능과는 차이가 있습니다.

일반적인 JavaBean에서는 Getter를 통해 프로퍼티를 읽을 수 있도록 구성하는 것이 적합합니다.

---

### PassThroughFieldExtractor

#### 기본 개념

`PassThroughFieldExtractor`는 전달받은 데이터를 별도의 JavaBean 프로퍼티 추출 과정 없이 배열로 변환하는 구현체입니다.

주로 다음과 같은 데이터를 처리할 때 유용합니다.

- Object 배열
- List
- Collection
- Map의 값

예를 들어 다음과 같은 List가 있다고 가정하겠습니다.

```java
List<String> values = List.of(
        "1",
        "hong",
        "kildong",
        "2000-01-01"
);
```

PassThroughFieldExtractor를 이용하면 이러한 값을 Object 배열로 변환할 수 있습니다.

```java
PassThroughFieldExtractor<List<String>> extractor =
        new PassThroughFieldExtractor<>();

Object[] fields = extractor.extract(values);
```

결과는 개념적으로 다음과 같습니다.

```text
Object[]

[0] = 1
[1] = hong
[2] = kildong
[3] = 2000-01-01
```

이후 DelimitedLineAggregator에서 구분자를 적용하면 다음과 같은 문자열을 만들 수 있습니다.

```text
1|hong|kildong|2000-01-01
```

#### Map을 사용할 때의 주의사항

Map을 사용하는 경우에는 값의 순서가 중요합니다.

예를 들어 다음과 같이 LinkedHashMap을 사용할 수 있습니다.

```java
Map<String, Object> values =
        new LinkedHashMap<>();

values.put("id", 1L);
values.put("firstName", "hong");
values.put("lastName", "kildong");
values.put("birthDate", "2000-01-01");
```

LinkedHashMap은 삽입 순서를 유지합니다.

반면 순서가 보장되지 않는 Map을 전달하면 파일의 컬럼 순서가 예상과 달라질 수 있습니다.

따라서 파일 컬럼 순서가 중요한 경우에는 순서가 보장되는 자료구조를 사용하거나 BeanWrapperFieldExtractor처럼 명시적으로 프로퍼티 순서를 지정하는 방식이 적합합니다.

또한 Collection이나 배열이 아닌 일반 객체를 전달하면 객체 자체를 하나의 요소로 포함하는 배열이 반환될 수 있습니다.

---

### LineAggregator와 FieldExtractor의 관계

지금까지 살펴본 두 인터페이스를 연결해 보겠습니다.

LineAggregator는 객체를 문자열로 변환하는 역할을 담당합니다.

FieldExtractor는 객체에서 필요한 필드를 추출합니다.

두 인터페이스를 함께 사용하는 대표적인 구현체가 DelimitedLineAggregator와 FormatterLineAggregator입니다.

상속 관계를 단순화하면 다음과 같습니다.

```mermaid
classDiagram
    class LineAggregator {
        <<interface>>
        +aggregate(T item) String
    }

    class FieldExtractor {
        <<interface>>
        +extract(T item) Object[]
    }

    class ExtractorLineAggregator {
        -FieldExtractor fieldExtractor
        +aggregate(T item) String
        +doAggregate(Object[] fields) String
    }

    class PassThroughLineAggregator {
        +aggregate(T item) String
    }

    class DelimitedLineAggregator {
        -String delimiter
        +doAggregate(Object[] fields) String
    }

    class FormatterLineAggregator {
        -String format
        +doAggregate(Object[] fields) String
    }

    class BeanWrapperFieldExtractor {
        +extract(T item) Object[]
    }

    class PassThroughFieldExtractor {
        +extract(T item) Object[]
    }

    LineAggregator <|.. PassThroughLineAggregator
    LineAggregator <|.. ExtractorLineAggregator

    ExtractorLineAggregator <|-- DelimitedLineAggregator
    ExtractorLineAggregator <|-- FormatterLineAggregator

    FieldExtractor <|.. BeanWrapperFieldExtractor
    FieldExtractor <|.. PassThroughFieldExtractor

    ExtractorLineAggregator --> FieldExtractor
```

핵심은 `ExtractorLineAggregator`입니다.

DelimitedLineAggregator와 FormatterLineAggregator는 ExtractorLineAggregator를 상속합니다.

ExtractorLineAggregator는 FieldExtractor를 이용하여 객체의 필드를 추출하고, 하위 클래스의 `doAggregate()`에 전달합니다.

따라서 다음과 같은 흐름이 만들어집니다.

```text
Customer 객체
    │
    ▼
ExtractorLineAggregator.aggregate()
    │
    ▼
FieldExtractor.extract()
    │
    ▼
Object[]
    │
    ▼
DelimitedLineAggregator.doAggregate()
    │
    ▼
String
```

FormatterLineAggregator를 사용한다면 마지막 단계가 포맷 기반 문자열 변환으로 변경됩니다.

반면 PassThroughLineAggregator는 이러한 필드 추출 구조를 사용하지 않고 객체의 문자열 표현을 직접 반환합니다.

---

### FlatFileItemWriter의 내부 처리 과정

이제 Spring Batch의 Step에서 FlatFileItemWriter가 호출되는 전체 과정을 살펴보겠습니다.

예를 들어 Chunk Size가 3이라고 가정하겠습니다.

ItemReader는 다음 세 개의 Customer 객체를 반환합니다.

```text
Customer 1
Customer 2
Customer 3
```

Spring Batch는 세 개의 객체를 하나의 Chunk로 구성합니다.

```text
Chunk<Customer>

[Customer 1, Customer 2, Customer 3]
```

이후 FlatFileItemWriter의 `write()`를 호출합니다.

```java
writer.write(chunk);
```

여기서 중요한 점은 `write()`가 Chunk를 전달받지만, 실제 문자열 변환은 각 Item을 대상으로 수행된다는 것입니다.

#### 전체 처리 구조

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Writer as FlatFileItemWriter
    participant Aggregator as LineAggregator
    participant Extractor as FieldExtractor
    participant File as Output File

    Step->>Writer: write(Chunk<Customer>)

    loop Chunk에 포함된 각 Customer
        Writer->>Aggregator: aggregate(Customer)

        Aggregator->>Extractor: extract(Customer)

        Extractor-->>Aggregator: Object[]

        Aggregator->>Aggregator: 구분자 또는 포맷 적용

        Aggregator-->>Writer: String
    end

    Writer->>Writer: 문자열과 줄바꿈 구성

    Writer->>File: 파일 기록
```

세부적으로 나누어 살펴보겠습니다.

#### 1. Step에서 Chunk 전달

Spring Batch는 Chunk에 포함된 데이터를 ItemWriter에 전달합니다.

```text
Chunk<Customer>

Customer 1
Customer 2
Customer 3
```

#### 2. LineAggregator 호출

FlatFileItemWriter는 각 Customer 객체를 LineAggregator에 전달합니다.

```java
String line =
        lineAggregator.aggregate(customer);
```

#### 3. FieldExtractor 호출

DelimitedLineAggregator 또는 FormatterLineAggregator에서는 FieldExtractor를 이용하여 객체의 값을 추출합니다.

```java
Object[] fields =
        fieldExtractor.extract(customer);
```

예를 들어 다음 배열이 반환됩니다.

```java
Object[] fields = {
        1L,
        "hong",
        "kildong",
        "2000-01-01"
};
```

#### 4. 문자열 생성

DelimitedLineAggregator는 구분자를 삽입합니다.

```text
1|hong|kildong|2000-01-01
```

FormatterLineAggregator는 지정된 포맷으로 문자열을 생성합니다.

```text
    1hong      kildong   2000-01-01
```

#### 5. 파일 기록

최종적으로 FlatFileItemWriter가 문자열을 파일에 기록합니다.

```text
1|hong|kildong|2000-01-01
2|kim|chulsoo|1998-05-10
3|lee|younghee|2001-09-20
```

여기서 LineAggregator는 일반적으로 한 Item에 대한 문자열만 반환합니다.

줄바꿈은 FlatFileItemWriter의 파일 기록 과정에서 처리합니다.

따라서 LineAggregator의 반환 문자열에 줄바꿈을 임의로 추가하면 의도하지 않은 빈 줄이 발생할 수 있습니다.

---

### FlatFileItemWriterBuilder의 주요 API

Spring Batch는 FlatFileItemWriter를 생성하기 위한 Builder를 제공합니다.

대표적인 구성은 다음과 같습니다.

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerFlatFileWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customers.txt"
                )
        )
        .encoding("UTF-8")
        .lineAggregator(lineAggregator)
        .shouldDeleteIfExists(true)
        .shouldDeleteIfEmpty(true)
        .build();
```

주요 API는 다음과 같습니다.

| API | 역할 |
|---|---|
| name() | Writer 이름 지정 |
| resource() | 출력 파일 지정 |
| encoding() | 문자 인코딩 설정 |
| lineAggregator() | Item을 문자열로 변환 |
| append() | 기존 파일에 이어 쓰기 |
| headerCallback() | Header 기록 |
| footerCallback() | Footer 기록 |
| shouldDeleteIfExists() | 기존 파일 삭제 여부 |
| shouldDeleteIfEmpty() | 데이터가 없는 출력 파일 삭제 여부 |
| delimited() | 구분자 기반 LineAggregator 구성 |
| formatted() | 포맷 기반 LineAggregator 구성 |
| lineSeparator() | 줄바꿈 문자열 지정 |
| saveState() | 재시작 상태 저장 여부 |
| transactional() | 트랜잭션 연계 버퍼링 설정 |
| forceSync() | 파일 변경 내용의 디스크 동기화 설정 |
| build() | FlatFileItemWriter 생성 |

각 API의 역할을 구체적으로 살펴보겠습니다.

---

### name()

`name()`은 FlatFileItemWriter의 이름을 설정합니다.

```java
.name("customerFlatFileWriter")
```

FlatFileItemWriter는 ItemStream 기능을 제공하며 ExecutionContext를 통해 파일 쓰기 상태를 관리할 수 있습니다.

이때 Writer 이름은 상태 정보를 식별하는 데 사용됩니다.

따라서 재시작을 지원하는 배치에서는 고유한 이름을 지정하는 것이 좋습니다.

---

### encoding()

`encoding()`은 파일을 기록할 때 사용할 문자 인코딩을 설정합니다.

```java
.encoding("UTF-8")
```

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
홍길동
김철수
이영희
```

문자 인코딩이 올바르게 설정되지 않으면 파일을 읽는 시스템에서 한글이 깨질 수 있습니다.

따라서 운영 환경에서는 기본 문자 인코딩에만 의존하기보다 명시적으로 인코딩을 지정하는 것이 좋습니다.

대표적인 문자 인코딩은 다음과 같습니다.

| 인코딩 | 특징 |
|---|---|
| UTF-8 | 다양한 언어를 지원하는 범용 인코딩 |
| EUC-KR | 기존 한글 시스템에서 사용 |
| MS949 | 일부 국내 레거시 시스템에서 사용 |
| ISO-8859-1 | 서유럽 언어 기반 인코딩 |

외부 시스템과 파일을 주고받는 경우에는 양쪽 시스템이 동일한 인코딩을 사용하도록 합의해야 합니다.

---

### append()

`append()`는 출력 대상 파일이 이미 존재할 때 기존 내용에 이어서 기록할지 결정합니다.

기본값은 false입니다.

#### append(false)

```java
.append(false)
```

일반적인 새 실행에서는 기존 파일에 이어 쓰지 않습니다.

기본적인 `shouldDeleteIfExists(true)` 설정과 함께 사용하면 기존 파일을 삭제하고 새롭게 생성합니다.

예를 들어 기존 파일이 다음과 같다고 가정하겠습니다.

```text
item1
item2
item3
```

새로운 Job 실행에서 다음 데이터를 기록합니다.

```text
item4
item5
```

기존 파일을 삭제하고 다시 생성하도록 설정했다면 최종 결과는 다음과 같습니다.

```text
item4
item5
```

#### append(true)

```java
.append(true)
```

출력 파일이 이미 존재한다면 기존 내용 뒤에 새로운 데이터를 추가합니다.

```text
기존 파일

item1
item2
item3
```

새로운 데이터는 다음과 같습니다.

```text
item4
item5
```

최종 결과는 다음과 같습니다.

```text
item1
item2
item3
item4
item5
```

여기서 중요한 것은 **append 기능과 Spring Batch의 재시작 기능은 서로 다른 개념**이라는 점입니다.

append는 기존 파일의 마지막 위치에 새로운 데이터를 추가하는 기능입니다.

반면 재시작은 ExecutionContext에 저장된 마지막 정상 처리 위치를 기준으로 파일 상태를 복원하는 기능입니다.

따라서 재시작을 구현하기 위해 무조건 append(true)를 설정하는 것은 적절하지 않습니다.

---

### shouldDeleteIfExists()

`shouldDeleteIfExists()`는 출력 파일이 이미 존재할 때 삭제할지 결정합니다.

기본값은 true입니다.

```java
.shouldDeleteIfExists(true)
```

새로운 실행에서 동일한 파일이 존재한다면 파일을 삭제하고 다시 생성하는 데 사용합니다.

반대로 다음과 같이 설정할 수도 있습니다.

```java
.shouldDeleteIfExists(false)
```

하지만 append도 false라면 기존 파일을 보호하기 위해 Writer를 여는 과정에서 예외가 발생할 수 있습니다.

이 차이를 정리하면 다음과 같습니다.

| append | shouldDeleteIfExists | 일반적인 신규 실행 동작 |
|---|---|---|
| false | true | 기존 파일 삭제 후 새로 생성 |
| false | false | 기존 파일이 있으면 예외 발생 가능 |
| true | false | 기존 파일 뒤에 추가 |
| true | true | 설정 의도 충돌, 조합하지 않는 것이 좋음 |

Spring Batch에서는 append를 활성화하면 기존 파일을 삭제하지 않도록 관련 설정을 조정합니다.

따라서 두 API를 독립적으로 생각하기보다 서로 연관된 파일 생성 정책으로 이해해야 합니다.

또한 재시작 중인 Job은 일반적인 신규 실행과 파일 처리 방식이 다릅니다.

Writer는 저장된 상태 정보를 바탕으로 이전에 정상 처리한 위치를 복원하려고 시도합니다.

---

### shouldDeleteIfEmpty()

`shouldDeleteIfEmpty()`는 출력할 실제 데이터가 없는 경우 파일을 삭제하도록 설정하는 API입니다.

기본값은 false입니다.

```java
.shouldDeleteIfEmpty(true)
```

예를 들어 배치가 실행되었지만 조회 대상 데이터가 없다고 가정하겠습니다.

```text
ItemReader

조회 데이터 없음
```

이 경우 FlatFileItemWriter가 실제 데이터 행을 기록하지 않았다면 종료 시 파일을 삭제하도록 설정할 수 있습니다.

여기서 빈 파일의 의미를 주의해야 합니다.

**단순히 파일 크기가 0바이트인 경우만을 의미하지는 않습니다.**

Spring Batch는 Header나 Footer를 제외하고 실제 데이터 행이 기록되지 않은 경우를 기준으로 빈 파일 삭제 여부를 판단합니다.

따라서 Header만 존재하더라도 실제 데이터가 없다면 삭제 대상이 될 수 있습니다.

이 기능은 정산 파일이나 외부 전송 파일처럼 실제 데이터가 존재할 때만 파일을 생성해야 하는 작업에서 유용합니다.

---

### HeaderCallback

#### 기본 개념

`FlatFileHeaderCallback`은 파일의 Header를 기록하기 위한 인터페이스입니다.

예를 들어 다음과 같은 CSV 파일을 생성한다고 가정하겠습니다.

```text
id,firstName,lastName,birthDate
1,hong,kildong,2000-01-01
2,kim,chulsoo,1998-05-10
```

첫 번째 행은 실제 고객 데이터가 아닙니다.

각 컬럼의 이름을 설명하는 Header입니다.

FlatFileItemWriter는 HeaderCallback을 이용하여 이러한 내용을 기록할 수 있습니다.

#### 사용 예제

```java
.headerCallback(
        writer -> writer.write(
                "id,firstName,lastName,birthDate"
        )
)
```

이 설정은 파일의 Header를 생성합니다.

최종적으로 다음과 같은 구조의 파일을 만들 수 있습니다.

```text
id,firstName,lastName,birthDate
1,hong,kildong,2000-01-01
2,kim,chulsoo,1998-05-10
```

HeaderCallback에는 다음과 같은 정보도 포함할 수 있습니다.

- 파일 유형
- 데이터 생성일
- 시스템 식별자
- 컬럼 이름
- 파일 포맷 버전

예를 들어 다음과 같은 Header를 기록할 수 있습니다.

```text
FILE_TYPE|CUSTOMER_EXPORT
VERSION|1.0
CREATED_AT|2026-12-09
```

다만 이러한 형식을 사용한다면 파일을 읽는 시스템도 해당 Header 구조를 이해해야 합니다.

---

### FooterCallback

#### 기본 개념

`FlatFileFooterCallback`은 파일의 마지막 부분에 Footer를 기록하기 위한 인터페이스입니다.

예를 들어 다음과 같은 파일을 생성한다고 가정하겠습니다.

```text
id,firstName,lastName
1,hong,kildong
2,kim,chulsoo
END
```

마지막 `END`가 Footer입니다.

Footer는 파일의 종료를 나타내거나 데이터 개수, 합계 등을 기록하는 용도로 사용할 수 있습니다.

#### 사용 예제

```java
.footerCallback(
        writer -> writer.write("END")
)
```

이 설정을 사용하면 파일 종료 시 Footer를 기록할 수 있습니다.

정산 파일에서는 Footer에 전체 처리 건수나 금액 합계를 기록하는 경우도 있습니다.

예를 들어 다음과 같습니다.

```text
HEADER|SETTLEMENT|2026-12-09

DETAIL|1001|15000
DETAIL|1002|25000
DETAIL|1003|30000

TRAILER|3|70000
```

여기서 `TRAILER`는 데이터 건수와 합계를 나타냅니다.

다만 데이터 건수와 합계를 기록하려면 해당 값을 안정적으로 집계하고 FooterCallback에 전달하는 구조가 필요합니다.

또한 FooterCallback은 Writer 종료 과정과 연결되므로, 실패한 Job에서도 호출될 수 있다는 점에 주의해야 합니다.

따라서 Footer가 기록되었다는 사실만으로 전체 Job이 성공했다고 판단해서는 안 됩니다.

실무에서는 Job 성공 여부를 확인한 뒤 최종 파일을 외부에 공개하는 정책을 함께 적용하는 것이 좋습니다.

---

### delimited()

`delimited()`는 구분자 기반의 파일을 생성하기 위한 Builder API입니다.

이 API를 이용하면 BeanWrapperFieldExtractor와 DelimitedLineAggregator를 간단하게 구성할 수 있습니다.

예를 들어 다음과 같습니다.

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customers.txt"
                )
        )
        .delimited()
        .delimiter("|")
        .names(
                "id",
                "firstName",
                "lastName",
                "birthDate"
        )
        .build();
```

여기서 중요한 부분은 다음과 같습니다.

```java
.delimited()
.delimiter("|")
.names(
        "id",
        "firstName",
        "lastName",
        "birthDate"
)
```

이 설정은 내부적으로 다음 작업을 구성합니다.

```text
Customer 객체
    │
    ▼
BeanWrapperFieldExtractor
    │
    ▼
id, firstName, lastName, birthDate 추출
    │
    ▼
DelimitedLineAggregator
    │
    ▼
파이프 문자로 결합
    │
    ▼
String
```

따라서 직접 FieldExtractor와 LineAggregator 객체를 생성하지 않아도 됩니다.

---

### formatted()

`formatted()`는 포맷 기반의 고정 길이 파일을 생성하기 위한 Builder API입니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerFixedWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customers-fixed.txt"
                )
        )
        .formatted()
        .format("%5s%-10s%-10s%-10s")
        .names(
                "id",
                "firstName",
                "lastName",
                "birthDate"
        )
        .build();
```

이 설정은 내부적으로 BeanWrapperFieldExtractor와 FormatterLineAggregator를 구성합니다.

```text
Customer 객체
    │
    ▼
BeanWrapperFieldExtractor
    │
    ▼
Object[]
    │
    ▼
FormatterLineAggregator
    │
    ▼
지정한 포맷 적용
    │
    ▼
String
```

Delimited와 Formatted의 차이는 최종 문자열을 만드는 방식입니다.

| 구분 | delimited() | formatted() |
|---|---|---|
| 구현체 | DelimitedLineAggregator | FormatterLineAggregator |
| 필드 구분 | 구분자 | 지정한 포맷 |
| 대표 파일 | CSV, TSV | 고정 길이 TXT |
| 주요 설정 | delimiter | format |
| 컬럼 추출 | FieldExtractor | FieldExtractor |

---

### 예제: Customer 객체를 구분자 기반 파일로 변환하기

이번에는 지금까지 살펴본 개념을 연결하는 간단한 예제를 작성하겠습니다.

#### Customer 클래스

먼저 다음과 같은 Customer 클래스를 사용하겠습니다.

```java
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

이제 Customer 객체를 생성합니다.

```java
Customer customer = new Customer(
        1L,
        "hong",
        "kildong",
        LocalDate.of(2000, 1, 1)
);
```

#### BeanWrapperFieldExtractor 설정

Customer의 필드를 추출하기 위해 BeanWrapperFieldExtractor를 생성합니다.

```java
BeanWrapperFieldExtractor<Customer> extractor =
        new BeanWrapperFieldExtractor<>();

extractor.setNames(
        new String[]{
                "id",
                "firstName",
                "lastName",
                "birthDate"
        }
);

extractor.afterPropertiesSet();
```

이제 extract()를 호출합니다.

```java
Object[] fields =
        extractor.extract(customer);
```

추출된 값은 다음과 같습니다.

```text
Object[]

[0] = 1
[1] = hong
[2] = kildong
[3] = 2000-01-01
```

#### DelimitedLineAggregator 설정

다음으로 DelimitedLineAggregator를 생성합니다.

```java
DelimitedLineAggregator<Customer> aggregator =
        new DelimitedLineAggregator<>();

aggregator.setDelimiter("|");

aggregator.setFieldExtractor(extractor);
```

FieldExtractor를 연결했습니다.

이제 aggregate()를 호출합니다.

```java
String line =
        aggregator.aggregate(customer);
```

결과는 다음과 같습니다.

```text
1|hong|kildong|2000-01-01
```

이 과정을 하나의 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Customer 객체"] --> B["BeanWrapperFieldExtractor"]

    B --> C["extract()"]

    C --> D["Object 배열"]

    D --> E["DelimitedLineAggregator"]

    E --> F["aggregate()"]

    F --> G["1|hong|kildong|2000-01-01"]
```

이제 생성된 LineAggregator를 FlatFileItemWriter에 전달하면 됩니다.

#### FlatFileItemWriter 설정

```java
@Bean
public FlatFileItemWriter<Customer> customerWriter()
        throws IOException {

    Files.createDirectories(
            Path.of("build/output")
    );

    return new FlatFileItemWriterBuilder<Customer>()
            .name("customerFlatFileWriter")
            .resource(
                    new FileSystemResource(
                            "build/output/customers.txt"
                    )
            )
            .encoding("UTF-8")
            .shouldDeleteIfExists(true)
            .shouldDeleteIfEmpty(true)
            .headerCallback(
                    writer -> writer.write(
                            "id|firstName|lastName|birthDate"
                    )
            )
            .delimited()
            .delimiter("|")
            .names(
                    "id",
                    "firstName",
                    "lastName",
                    "birthDate"
            )
            .build();
}
```

위 코드는 Builder를 이용한 간결한 구성입니다.

실제 Bean 정의에서는 다음과 같은 import를 사용할 수 있습니다.

```java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.springframework.batch.infrastructure.item.file.FlatFileItemWriter;
import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemWriterBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.core.io.FileSystemResource;
```

Spring Batch 6.x에서는 `org.springframework.batch.infrastructure.item` 패키지 체계를 사용합니다.

해당 Builder가 내부적으로 FieldExtractor와 LineAggregator를 생성하므로 직접 객체를 구성할 필요가 없습니다.

#### 예상 파일 내용

다음 세 개의 Customer 객체가 전달되었다고 가정하겠습니다.

```java
List<Customer> customers = List.of(
        new Customer(
                1L,
                "hong",
                "kildong",
                LocalDate.of(2000, 1, 1)
        ),
        new Customer(
                2L,
                "kim",
                "chulsoo",
                LocalDate.of(1998, 5, 10)
        ),
        new Customer(
                3L,
                "lee",
                "younghee",
                LocalDate.of(2001, 9, 20)
        )
);
```

FlatFileItemWriter를 통해 기록되는 파일은 다음과 같습니다.

```text
id|firstName|lastName|birthDate
1|hong|kildong|2000-01-01
2|kim|chulsoo|1998-05-10
3|lee|younghee|2001-09-20
```

이처럼 Java 객체를 텍스트 파일로 변환할 수 있습니다.

---

### FlatFileItemWriter와 ItemStream

FlatFileItemWriter는 ItemWriter 기능뿐 아니라 ItemStream 기능도 제공합니다.

따라서 다음 메서드를 통해 리소스와 상태 정보를 관리할 수 있습니다.

```java
open(ExecutionContext executionContext);

update(ExecutionContext executionContext);

close();
```

각 메서드는 다음 역할을 담당합니다.

| 메서드 | 역할 |
|---|---|
| open() | 출력 파일 준비 및 상태 복원 |
| write() | Chunk에 포함된 Item 기록 |
| update() | 현재 출력 상태 저장 |
| close() | 파일 리소스 정리 |

실행 흐름을 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Writer as FlatFileItemWriter
    participant Aggregator as LineAggregator
    participant File as Output File
    participant Context as ExecutionContext

    Step->>Writer: open(ExecutionContext)

    Writer->>File: 출력 파일 준비

    loop Chunk 처리
        Step->>Writer: write(Chunk)

        Writer->>Aggregator: aggregate(Item)

        Aggregator-->>Writer: String

        Writer->>File: 출력 내용 기록

        Step->>Writer: update(ExecutionContext)

        Writer->>Context: 출력 상태 저장
    end

    Step->>Writer: close()

    Writer->>File: 리소스 정리
```

일반적인 Chunk 기반 Step에서는 Spring Batch가 Writer의 생명주기를 관리합니다.

따라서 개발자가 매번 open(), update(), close()를 직접 호출할 필요는 없습니다.

다만 ItemStream은 Writer의 재시작 기능과 밀접한 관계가 있으므로 내부 역할을 이해하는 것이 중요합니다.

---

### FlatFileItemWriter의 트랜잭션 처리

FlatFileItemWriter는 트랜잭션과 연계하여 파일 출력을 버퍼링할 수 있습니다.

기본적으로 `transactional` 설정은 true입니다.

```java
.transactional(true)
```

이 설정은 트랜잭션이 활성화된 경우 출력 버퍼의 반영 시점을 트랜잭션 처리와 연계하도록 합니다.

예를 들어 Chunk Size가 3이라고 가정하겠습니다.

```text
Chunk 1

Customer 1
Customer 2
Customer 3
```

이 Chunk를 처리하는 동안 예외가 발생할 수 있습니다.

따라서 아직 정상적으로 커밋되지 않은 데이터를 파일에 무조건 확정적으로 기록하는 것은 문제가 될 수 있습니다.

FlatFileItemWriter는 트랜잭션 연계 버퍼링을 통해 이러한 상황에 대응합니다.

```mermaid
flowchart TD
    A["Chunk 시작"] --> B["ItemWriter.write()"]

    B --> C["파일 출력 버퍼"]

    C --> D{"트랜잭션 결과"}

    D -->|"Commit"| E["버퍼 내용 반영"]

    D -->|"Rollback"| F["미커밋 출력 처리 취소"]
```

하지만 여기서 주의해야 할 점이 있습니다.

**파일 시스템은 일반적인 관계형 데이터베이스처럼 트랜잭션을 직접 지원하지 않습니다.**

따라서 FlatFileItemWriter의 트랜잭션 연계 버퍼링을 데이터베이스의 ACID 트랜잭션과 완전히 동일하게 이해해서는 안 됩니다.

예를 들어 이미 외부 시스템으로 전송한 파일이나 다른 프로세스가 읽어간 데이터까지 트랜잭션 롤백으로 되돌릴 수는 없습니다.

따라서 중요한 배치에서는 파일 기록과 외부 공개 과정을 분리하는 방식이 필요할 수 있습니다.

---

### FlatFileItemWriter의 재시작 처리

FlatFileItemWriter는 ExecutionContext를 통해 파일 쓰기 상태를 저장할 수 있습니다.

기본적으로 `saveState`는 true입니다.

```java
.saveState(true)
```

예를 들어 Chunk Size가 3이고 총 9개의 데이터를 기록해야 한다고 가정하겠습니다.

```text
Chunk 1

Customer 1
Customer 2
Customer 3

COMMIT
```

첫 번째 Chunk가 정상적으로 완료되었습니다.

다음 Chunk를 처리합니다.

```text
Chunk 2

Customer 4
Customer 5
Customer 6

COMMIT
```

이후 세 번째 Chunk에서 오류가 발생했다고 가정하겠습니다.

```text
Chunk 3

Customer 7
Customer 8
Customer 9

ERROR
```

이 경우 FlatFileItemWriter는 저장된 파일 출력 위치를 기반으로 재시작할 수 있습니다.

```text
ExecutionContext
        │
        ▼
마지막 정상 기록 위치
        │
        ▼
Job 재시작
        │
        ▼
파일 위치 복원
        │
        ▼
남은 데이터 기록
```

여기서 중요한 것은 `append(true)`를 사용하는 것과 다르다는 점입니다.

FlatFileItemWriter는 단순히 파일 끝에 새로운 데이터를 추가하는 것이 아니라, 저장된 상태와 마지막 정상 처리 위치를 기준으로 복원합니다.

따라서 정상적인 재시작을 위해서는 Writer의 상태 저장뿐 아니라 Reader의 재시작 상태와 Chunk 커밋 정보도 함께 일관성을 유지해야 합니다.

---

### 실무에서의 활용

#### 1. 외부 시스템의 파일 인터페이스 규격을 명확히 정의

FlatFileItemWriter는 원하는 형식으로 문자열을 생성할 수 있습니다.

하지만 실제 운영에서는 파일 형식이 외부 시스템과의 계약일 수 있습니다.

예를 들어 다음 항목을 미리 정의해야 합니다.

- 컬럼 순서
- 구분자
- 문자 인코딩
- 날짜 형식
- 숫자 형식
- Null 표현
- Header/Footer 유무
- 줄바꿈 형식
- 파일 이름 규칙

예를 들어 날짜를 다음과 같이 기록해야 한다고 가정하겠습니다.

```text
20261209
```

하지만 LocalDate의 기본 문자열 표현은 다음과 같습니다.

```text
2026-12-09
```

따라서 기본 toString()에만 의존하면 외부 시스템의 요구사항을 충족하지 못할 수 있습니다.

이러한 경우 ItemProcessor에서 출력용 DTO로 변환하거나 직접 FieldExtractor를 구현하여 날짜 형식을 제어할 수 있습니다.

#### 2. DelimitedLineAggregator에서 특수 문자 처리 확인

CSV와 같은 구분자 기반 파일에서는 필드 값 안에 구분자가 포함될 수 있습니다.

예를 들어 고객 이름이 다음과 같다고 가정하겠습니다.

```text
Kim, John
```

구분자가 쉼표라면 단순 결합 결과는 다음과 같을 수 있습니다.

```text
1,Kim, John,Seoul
```

이 문자열은 데이터를 읽는 시스템에서 네 개의 필드로 해석될 수 있습니다.

하지만 실제 의도는 세 개의 필드입니다.

이러한 경우 CSV의 Quote 및 Escape 규칙을 적용해야 합니다.

Spring Batch의 DelimitedLineAggregator는 Quote Character 설정을 지원하지만, 실제 데이터에 포함된 따옴표와 줄바꿈까지 원하는 CSV 규격대로 처리되는지 검증해야 합니다.

복잡한 CSV 규격을 준수해야 한다면 전용 CSV 라이브러리를 활용한 LineAggregator 구현도 고려할 수 있습니다.

#### 3. 고정 길이 파일은 문자 수와 바이트 수를 구분

외부 시스템이 고정 길이 파일을 요구하는 경우가 있습니다.

예를 들어 다음과 같은 규격입니다.

```text
고객 ID: 10바이트

고객 이름: 20바이트

거래 금액: 15바이트
```

이때 단순히 Java Formatter의 문자열 너비를 이용하면 문제가 발생할 수 있습니다.

UTF-8에서는 한글 한 글자가 일반적으로 3바이트로 인코딩되기 때문입니다.

예를 들어 다음 문자열을 생각해 보겠습니다.

```text
홍길동
```

문자 수는 3개이지만 UTF-8 인코딩 시 바이트 수는 일반적으로 9바이트입니다.

따라서 바이트 단위의 엄격한 고정 길이를 요구한다면 인코딩 후 길이를 검증하는 별도의 로직이 필요합니다.

#### 4. 파일 덮어쓰기 정책을 명확하게 설정

FlatFileItemWriter의 기본 설정에서는 새로운 실행 시 기존 파일을 삭제하고 생성할 수 있습니다.

따라서 동일한 파일명을 사용하는 여러 Job이 동시에 실행되면 충돌이 발생할 수 있습니다.

실무에서는 다음과 같이 Job 실행 단위로 고유한 파일명을 생성하는 방법을 고려할 수 있습니다.

```text
customers_20261209_001.txt

customers_20261209_002.txt

customers_20261210_001.txt
```

Job Parameters를 이용하여 파일명을 동적으로 구성하는 방식도 유용합니다.

이러한 방법은 서로 다른 Job 실행이 동일한 출력 파일을 덮어쓰는 문제를 줄이는 데 도움이 됩니다.

#### 5. 파일을 기록하는 동안 외부 시스템에서 읽지 않도록 구성

FlatFileItemWriter는 파일을 생성하면서 내용을 점진적으로 기록할 수 있습니다.

따라서 다른 시스템이 파일 생성 중에 해당 파일을 읽으면 일부 데이터만 전달될 수 있습니다.

예를 들어 다음과 같은 구조는 위험할 수 있습니다.

```text
Spring Batch
    │
    ▼
customers.csv 생성 중
    │
    ▼
외부 시스템이 파일 조회
```

이 경우 아직 모든 데이터가 기록되지 않았을 수 있습니다.

따라서 실무에서는 임시 파일에 기록한 뒤 Job이 정상적으로 완료되면 최종 파일명으로 변경하는 구조를 고려할 수 있습니다.

```mermaid
flowchart TD
    A["Spring Batch 실행"] --> B["임시 파일 생성"]

    B --> C["데이터 기록"]

    C --> D{"Job 성공 여부"}

    D -->|"성공"| E["최종 파일로 변경"]

    D -->|"실패"| F["임시 파일 유지 또는 정리"]

    E --> G["외부 시스템 공개"]
```

동일한 파일 시스템 내에서 Atomic Move를 지원하는 환경이라면 파일 이름 변경을 원자적으로 처리하는 방법도 고려할 수 있습니다.

#### 6. Header와 Footer의 정합성 검증

정산이나 대사 파일에서는 Footer에 데이터 건수와 합계를 기록할 수 있습니다.

예를 들어 다음과 같습니다.

```text
HEADER|SETTLEMENT|20261209
DETAIL|1001|15000
DETAIL|1002|25000
DETAIL|1003|30000
TRAILER|3|70000
```

이때 Footer의 데이터 건수와 합계는 실제 기록된 데이터와 일치해야 합니다.

특히 Job이 실패한 뒤 재시작되는 경우에는 중복 기록이나 집계값 중복 증가가 발생하지 않도록 주의해야 합니다.

따라서 Footer 생성 로직은 단순한 메모리 카운터가 아니라 배치의 재시작 정책과 함께 설계하는 것이 좋습니다.

#### 7. FlatFileItemWriter를 여러 스레드에서 공유하지 않도록 주의

FlatFileItemWriter는 기본적으로 스레드 안전성을 보장하지 않습니다.

여러 스레드가 하나의 Writer에 동시에 접근하면 출력 순서와 파일 상태 관리에 문제가 발생할 수 있습니다.

특히 파일 기록은 데이터 순서가 중요한 경우가 많습니다.

예를 들어 정산 파일에서는 거래 순서나 정렬 기준이 외부 시스템과의 계약일 수 있습니다.

따라서 멀티스레드 환경에서는 단일 Writer를 공유하는 방식보다 각 Partition이 별도의 파일을 생성하고 마지막 단계에서 병합하는 구조도 고려할 수 있습니다.

#### 8. 인코딩과 줄바꿈 형식을 함께 관리

서로 다른 운영체제에서는 기본 줄바꿈 문자가 다를 수 있습니다.

일반적으로 Linux에서는 LF를 사용하고 Windows에서는 CRLF를 사용하는 경우가 많습니다.

따라서 외부 시스템에서 특정 줄바꿈 형식을 요구한다면 명시적으로 설정할 수 있습니다.

```java
.lineSeparator("\n")
```

또는 다음과 같이 설정할 수 있습니다.

```java
.lineSeparator("\r\n")
```

이러한 설정은 파일을 읽는 시스템과 동일하게 맞춰야 합니다.

#### 9. 파일 기록 실패 시 예외 처리 정책 설계

파일 기록 과정에서는 다양한 오류가 발생할 수 있습니다.

대표적인 예는 다음과 같습니다.

- 디스크 공간 부족
- 파일 쓰기 권한 부족
- 출력 디렉터리 없음
- 파일 잠금 또는 접근 충돌
- 문자 인코딩 문제
- 객체 필드 추출 실패
- LineAggregator 변환 실패

예를 들어 BeanWrapperFieldExtractor에 존재하지 않는 프로퍼티를 지정했다면 객체의 필드를 읽는 과정에서 오류가 발생할 수 있습니다.

```java
.names(
        "id",
        "unknownField"
)
```

Customer 클래스에 unknownField라는 프로퍼티가 존재하지 않는다면 정상적인 값 추출이 어렵습니다.

따라서 파일 기록 오류를 모두 동일하게 처리하기보다 변환 오류와 실제 파일 I/O 오류를 구분하는 것이 좋습니다.

변환 오류는 데이터 정합성 문제일 수 있습니다.

반면 파일 I/O 오류는 디스크나 권한 등 실행 환경의 문제일 수 있습니다.

#### 10. 재시작 시 파일 중복 기록을 방지

배치 재시작을 지원하려면 파일 출력 위치를 올바르게 복원해야 합니다.

예를 들어 1,000건을 정상적으로 기록한 뒤 오류가 발생했다고 가정하겠습니다.

재시작 시 처음부터 파일 끝에 데이터를 다시 추가하면 중복 기록이 발생할 수 있습니다.

따라서 단순히 append(true)를 설정하는 방식은 재시작을 해결하는 방법이 아닙니다.

FlatFileItemWriter의 ExecutionContext 상태 관리와 JobRepository의 실행 정보를 함께 이용해야 합니다.

특히 Writer가 사용한 파일이 실행 중 외부 시스템에 의해 수정되거나 삭제되지 않도록 관리해야 합니다.

#### 11. 대량 출력에서는 메모리와 디스크 I/O를 함께 측정

FlatFileItemWriter는 데이터를 하나씩 파일에 기록하는 방식으로 동작하지만 실제 성능은 다양한 요소에 영향을 받습니다.

예를 들어 다음 요소를 고려할 수 있습니다.

| 요소 | 성능 영향 |
|---|---|
| Chunk Size | Writer 호출 및 트랜잭션 처리 횟수 |
| LineAggregator | 문자열 변환 비용 |
| FieldExtractor | 객체 필드 추출 비용 |
| 문자열 크기 | 메모리와 파일 크기 |
| 문자 인코딩 | 인코딩 처리 비용 |
| 디스크 성능 | 파일 쓰기 속도 |
| 파일 동기화 | 내구성과 성능의 균형 |

따라서 파일 생성 속도가 느리다고 해서 Chunk Size만 늘리는 것이 항상 해결책은 아닙니다.

문자열 변환이나 디스크 I/O가 실제 병목인지 구분하여 측정하는 것이 좋습니다.

#### 12. 파일의 생성 완료와 전달 완료를 구분

FlatFileItemWriter가 파일 생성을 완료했다고 해서 외부 시스템으로의 전달까지 완료된 것은 아닙니다.

실무에서는 다음 단계를 분리하는 것이 좋습니다.

```text
데이터 조회
    │
    ▼
파일 생성
    │
    ▼
파일 검증
    │
    ▼
최종 파일 확정
    │
    ▼
외부 시스템 전송
    │
    ▼
전송 결과 확인
```

이렇게 구분하면 파일 생성 실패와 전송 실패를 별도로 처리할 수 있습니다.

특히 외부 시스템이 SFTP나 공유 스토리지를 통해 파일을 수신하는 경우에는 파일 생성과 전송을 독립적인 Step으로 분리하는 방식도 유용합니다.

---

### FlatFileItemWriter의 전체 구조

지금까지 살펴본 FlatFileItemWriter의 동작 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ItemReader"]

    C --> D["ItemProcessor"]

    D --> E["Chunk"]

    E --> F["FlatFileItemWriter"]

    F --> G["LineAggregator"]

    G --> H{"Aggregator 유형"}

    H --> I["PassThroughLineAggregator"]
    H --> J["DelimitedLineAggregator"]
    H --> K["FormatterLineAggregator"]

    J --> L["FieldExtractor"]
    K --> L

    L --> M["Object 배열"]

    M --> N["문자열 변환"]

    I --> O["최종 문자열"]
    N --> O

    O --> P["Resource"]

    P --> Q["출력 파일"]
```

주요 구성 요소의 역할을 다시 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| FlatFileItemWriter | Chunk를 파일에 기록 |
| Resource | 출력 파일 위치 |
| LineAggregator | Item을 문자열로 변환 |
| PassThroughLineAggregator | 문자열 표현 그대로 반환 |
| DelimitedLineAggregator | 구분자로 필드 결합 |
| FormatterLineAggregator | 포맷에 따라 필드 결합 |
| FieldExtractor | Item에서 필드 값 추출 |
| BeanWrapperFieldExtractor | JavaBean 프로퍼티 추출 |
| PassThroughFieldExtractor | 배열·Collection 등의 값 추출 |
| HeaderCallback | 파일 Header 기록 |
| FooterCallback | 파일 Footer 기록 |
| ExecutionContext | 재시작 상태 관리 |

이 구조에서 중요한 것은 파일에 기록할 문자열을 만드는 과정과 실제 파일에 기록하는 과정이 분리되어 있다는 점입니다.

FieldExtractor는 객체에서 값을 추출합니다.

LineAggregator는 추출된 값을 문자열로 결합합니다.

FlatFileItemWriter는 생성된 문자열을 Resource가 가리키는 파일에 기록합니다.

이러한 역할 분리 덕분에 동일한 FlatFileItemWriter를 사용하면서도 여러 파일 형식을 생성할 수 있습니다.

---

### 정리

Spring Batch의 `ItemWriter`는 데이터를 저장소에 기록하는 역할을 담당하는 인터페이스입니다.

ItemReader가 데이터를 읽어 Java 객체로 변환한다면, ItemWriter는 Java 객체를 전달받아 파일이나 데이터베이스 등에 기록합니다.

Spring Batch는 Flat File, XML, JSON, JDBC, JPA 등 다양한 출력 방식을 지원하는 ItemWriter 구현체를 제공합니다.

이 중 `FlatFileItemWriter`는 Java 객체를 텍스트 파일에 기록하는 구현체입니다.

FlatFileItemWriter의 핵심 구성 요소는 Resource와 LineAggregator입니다.

Resource는 데이터를 기록할 파일의 위치를 나타냅니다.

LineAggregator는 전달받은 Item을 문자열로 변환합니다.

LineAggregator에는 PassThroughLineAggregator, DelimitedLineAggregator, FormatterLineAggregator가 있습니다.

PassThroughLineAggregator는 객체의 문자열 표현을 그대로 반환합니다.

DelimitedLineAggregator는 필드 값 사이에 구분자를 삽입하여 하나의 문자열을 생성합니다.

FormatterLineAggregator는 지정된 포맷을 이용하여 필드를 정렬하고 문자열을 생성합니다.

DelimitedLineAggregator와 FormatterLineAggregator는 FieldExtractor를 활용하여 객체의 필드 값을 추출합니다.

FieldExtractor에는 BeanWrapperFieldExtractor와 PassThroughFieldExtractor가 있습니다.

BeanWrapperFieldExtractor는 JavaBean 프로퍼티에서 필요한 값을 추출합니다.

PassThroughFieldExtractor는 배열이나 Collection 등의 값을 Object 배열로 변환합니다.

따라서 FlatFileItemWriter의 처리 과정을 다음과 같이 이해할 수 있습니다.

```text
Java 객체
    │
    ▼
FieldExtractor
    │
    ▼
Object 배열
    │
    ▼
LineAggregator
    │
    ▼
String
    │
    ▼
FlatFileItemWriter
    │
    ▼
출력 파일
```

또한 FlatFileItemWriter는 append, shouldDeleteIfExists, shouldDeleteIfEmpty 등의 설정을 통해 출력 파일의 생성과 삭제 정책을 관리할 수 있습니다.

HeaderCallback과 FooterCallback을 이용하면 파일의 시작과 끝에 필요한 정보를 기록할 수 있습니다.

그리고 ItemStream 기능을 통해 ExecutionContext에 파일 출력 상태를 저장하여 재시작을 지원합니다.

하지만 실제 파일 시스템은 데이터베이스와 동일한 트랜잭션을 제공하지 않으므로, 파일 기록과 외부 공개 시점은 별도로 설계하는 것이 좋습니다.

실무에서 FlatFileItemWriter를 사용할 때는 단순히 문자열을 파일에 기록하는 기능뿐 아니라 **파일 포맷, 필드 순서, 인코딩, 줄바꿈, 덮어쓰기 정책, 재시작, 트랜잭션, 파일의 최종 전달 과정까지 함께 고려해야 합니다.**

#### 한 줄 요약

**FlatFileItemWriter는 Chunk에 포함된 Java 객체를 LineAggregator를 통해 문자열로 변환하고 Resource가 지정한 파일에 기록하는 Spring Batch의 ItemWriter로, FieldExtractor를 이용한 필드 추출과 구분자·고정 길이 출력, 파일 생성 정책 및 재시작 기능을 함께 제공합니다.**

## FlatFileItemWriter - delimeted


### Spring Batch DelimitedLineAggregator의 내부 구조와 FlatFileItemWriter 구분자 방식 구현

Spring Batch의 `FlatFileItemWriter`는 Java 객체를 텍스트 파일로 기록하는 ItemWriter 구현체입니다.

Java 객체를 파일에 기록하려면 먼저 객체가 가지고 있는 필드 값을 추출해야 합니다. 이후 추출한 값을 지정된 형식의 문자열로 변환하고, 최종적으로 파일에 기록해야 합니다.

Spring Batch는 이러한 문자열 변환 작업을 위해 `LineAggregator`를 제공합니다.

대표적인 구현체는 다음과 같습니다.

| 구현체 | 역할 | 대표적인 출력 형식 |
|---|---|---|
| `PassThroughLineAggregator` | 객체의 문자열 표현을 그대로 반환 | `hello spring batch` |
| `DelimitedLineAggregator` | 필드 사이에 구분자를 삽입하여 문자열 생성 | `1,홍길동,45` |
| `FormatterLineAggregator` | 지정한 포맷에 따라 문자열 생성 | `00001홍길동    045` |

이 중 `DelimitedLineAggregator`는 CSV, TSV, 파이프 구분 텍스트 파일 등에서 사용되는 구분자 기반 문자열 변환 구현체입니다.

예를 들어 다음과 같은 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "홍길동",
        45
);
```

Customer 객체는 다음 세 가지 값을 가지고 있습니다.

| 필드 | 값 |
|---|---|
| id | 1 |
| name | 홍길동 |
| age | 45 |

이 객체를 쉼표로 구분하면 다음 문자열이 만들어집니다.

```text
1,홍길동,45
```

파이프 문자로 구분하면 다음과 같습니다.

```text
1|홍길동|45
```

백슬래시를 구분자로 사용하면 다음과 같습니다.

```text
1\홍길동\45
```

이러한 변환을 수행하는 구현체가 바로 `DelimitedLineAggregator`입니다.

이번에는 DelimitedLineAggregator의 기본 개념부터 내부 클래스 구조, FieldExtractor와의 관계, 실제 Spring Batch Job 실행 및 파일 생성 결과까지 살펴보겠습니다.

---

### 개념

#### DelimitedLineAggregator란?

`DelimitedLineAggregator<T>`는 Java 객체에서 추출한 여러 필드 값을 지정한 구분자로 연결하여 하나의 문자열로 반환하는 `LineAggregator` 구현체입니다.

기본 구분자는 쉼표(`,`)입니다.

예를 들어 다음과 같은 필드 배열이 있다고 가정하겠습니다.

```java
Object[] fields = {
        1L,
        "홍길동",
        45
};
```

DelimitedLineAggregator는 해당 배열의 각 값 사이에 구분자를 삽입합니다.

구분자가 쉼표라면 다음 문자열이 만들어집니다.

```text
1,홍길동,45
```

구분자가 파이프라면 다음과 같습니다.

```text
1|홍길동|45
```

중요한 점은 **DelimitedLineAggregator가 Java 객체의 필드를 직접 하나씩 찾아서 처리하는 것이 아니라, FieldExtractor를 통해 필드 값을 추출한다는 사실**입니다.

전체적인 처리 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["Customer 객체"] --> B["FieldExtractor"]

    B --> C["extract()"]

    C --> D["Object 배열"]

    D --> E["DelimitedLineAggregator"]

    E --> F["doAggregate()"]

    F --> G["구분자 적용"]

    G --> H["String 반환"]

    H --> I["FlatFileItemWriter"]

    I --> J["텍스트 파일 기록"]
```

이 과정에서 각각의 구성 요소는 명확한 역할을 담당합니다.

| 구성 요소 | 역할 |
|---|---|
| `Customer` | 파일에 기록할 Java 객체 |
| `FieldExtractor` | 객체의 프로퍼티 값을 추출 |
| `Object[]` | 추출된 필드 값 배열 |
| `DelimitedLineAggregator` | 배열의 값 사이에 구분자 삽입 |
| `FlatFileItemWriter` | 생성된 문자열을 파일에 기록 |

따라서 구분자 방식의 파일 출력을 이해하려면 `FieldExtractor`와 `LineAggregator`의 관계를 먼저 이해해야 합니다.

---

### 왜 DelimitedLineAggregator를 사용하는가?

#### 1. 객체를 파일 형식에 맞는 문자열로 변환하기 위해

Java 객체는 일반적으로 여러 필드와 메서드로 구성됩니다.

예를 들어 다음과 같은 Customer 클래스가 있다고 가정하겠습니다.

```java
public class Customer {

    private Long id;

    private String name;

    private Integer age;
}
```

이 객체를 파일에 기록하려면 다음과 같은 작업이 필요합니다.

1. id 값을 추출합니다.
2. name 값을 추출합니다.
3. age 값을 추출합니다.
4. 각 값 사이에 구분자를 삽입합니다.
5. 하나의 문자열로 변환합니다.
6. 파일에 기록합니다.

이러한 작업을 직접 구현할 수도 있습니다.

```java
String line =
        customer.getId() + "," +
        customer.getName() + "," +
        customer.getAge();
```

하지만 출력할 컬럼이 많아지면 문자열 결합 코드도 복잡해집니다.

또한 구분자나 컬럼 순서가 변경될 때마다 해당 코드를 수정해야 합니다.

DelimitedLineAggregator를 사용하면 객체에서 값을 추출하는 과정과 문자열을 결합하는 과정을 분리할 수 있습니다.

#### 2. 출력 형식의 변경을 쉽게 관리하기 위해

예를 들어 처음에는 쉼표를 구분자로 사용한다고 가정하겠습니다.

```java
aggregator.setDelimiter(",");
```

출력 결과는 다음과 같습니다.

```text
1,홍길동,45
```

이후 외부 시스템에서 파이프 구분자를 요구한다면 다음과 같이 변경하면 됩니다.

```java
aggregator.setDelimiter("|");
```

결과는 다음과 같습니다.

```text
1|홍길동|45
```

객체의 조회 로직이나 파일 기록 로직을 변경할 필요가 없습니다.

#### 3. 파일 컬럼의 순서를 명확하게 관리하기 위해

외부 시스템에 전달하는 파일은 컬럼 순서가 중요한 경우가 많습니다.

예를 들어 다음과 같은 규격을 사용한다고 가정하겠습니다.

```text
고객번호|고객이름|나이
```

이때 필드 순서가 달라지면 데이터를 읽는 시스템에서 잘못된 값으로 해석할 수 있습니다.

DelimitedLineAggregator는 FieldExtractor를 이용하여 추출할 필드와 순서를 명시적으로 설정할 수 있습니다.

```java
.names(
        "id",
        "name",
        "age"
)
```

따라서 파일 출력 규격을 코드에서 명확하게 표현할 수 있습니다.

---

### DelimitedLineAggregator의 클래스 구조

DelimitedLineAggregator의 내부 구조를 이해하려면 상위 클래스인 `ExtractorLineAggregator`를 살펴봐야 합니다.

전체적인 상속 관계는 다음과 같습니다.

```mermaid
classDiagram
    class LineAggregator {
        <<interface>>
        +aggregate(T item) String
    }

    class ExtractorLineAggregator {
        -FieldExtractor fieldExtractor
        +aggregate(T item) String
        +doAggregate(Object[] fields) String
    }

    class DelimitedLineAggregator {
        -String delimiter
        +setDelimiter(String)
        +doAggregate(Object[] fields) String
    }

    class FormatterLineAggregator {
        -String format
        +setFormat(String)
        +doAggregate(Object[] fields) String
    }

    class FieldExtractor {
        <<interface>>
        +extract(T item) Object[]
    }

    class BeanWrapperFieldExtractor {
        -String[] names
        +setNames(String[])
        +extract(T item) Object[]
    }

    LineAggregator <|.. ExtractorLineAggregator

    ExtractorLineAggregator <|-- DelimitedLineAggregator
    ExtractorLineAggregator <|-- FormatterLineAggregator

    FieldExtractor <|.. BeanWrapperFieldExtractor

    ExtractorLineAggregator --> FieldExtractor
```

여기서 핵심적인 클래스는 세 가지입니다.

**첫 번째는 `ExtractorLineAggregator`입니다.**

객체를 전달받아 FieldExtractor를 실행하고, 추출된 필드 배열을 문자열 변환 메서드에 전달합니다.

**두 번째는 `DelimitedLineAggregator`입니다.**

전달받은 필드 배열에 구분자를 적용하여 문자열로 변환합니다.

**세 번째는 `BeanWrapperFieldExtractor`입니다.**

Java 객체에서 지정한 프로퍼티의 값을 추출하여 Object 배열로 반환합니다.

각각의 내부 동작을 살펴보겠습니다.

---

### ExtractorLineAggregator

#### 기본 개념

`ExtractorLineAggregator<T>`는 `LineAggregator<T>`의 공통 구현을 제공하는 추상 클래스입니다.

DelimitedLineAggregator와 FormatterLineAggregator는 이 클래스를 상속합니다.

핵심적인 역할은 다음과 같습니다.

1. Item 객체를 전달받습니다.
2. FieldExtractor를 호출합니다.
3. 객체의 프로퍼티 값을 Object 배열로 추출합니다.
4. 추출된 배열을 `doAggregate()`에 전달합니다.
5. 반환된 문자열을 최종 결과로 반환합니다.

개념적으로 단순화하면 다음과 같은 구조입니다.

```java
public abstract class ExtractorLineAggregator<T>
        implements LineAggregator<T> {

    private FieldExtractor<T> fieldExtractor;

    @Override
    public String aggregate(T item) {

        Object[] fields =
                fieldExtractor.extract(item);

        return doAggregate(fields);
    }

    protected abstract String doAggregate(
            Object[] fields
    );
}
```

이 코드는 핵심 동작을 이해하기 위해 단순화한 형태입니다.

여기서 중요한 메서드는 두 가지입니다.

#### aggregate()

```java
public String aggregate(T item)
```

Java 객체를 입력받습니다.

예를 들어 Customer 객체가 전달됩니다.

```text
Customer {
    id = 1,
    name = "홍길동",
    age = 45
}
```

이후 FieldExtractor를 통해 객체의 필드를 추출합니다.

```java
Object[] fields =
        fieldExtractor.extract(item);
```

추출된 배열은 다음과 같습니다.

```java
Object[] fields = {
        1L,
        "홍길동",
        45
};
```

마지막으로 `doAggregate()`를 호출합니다.

```java
return doAggregate(fields);
```

#### doAggregate()

`doAggregate()`는 필드 배열을 실제 문자열로 변환하는 메서드입니다.

```java
protected abstract String doAggregate(
        Object[] fields
);
```

이 메서드의 구현은 하위 클래스가 담당합니다.

DelimitedLineAggregator에서는 구분자를 적용합니다.

FormatterLineAggregator에서는 포맷 문자열을 적용합니다.

즉, **ExtractorLineAggregator는 객체의 필드를 추출하는 공통 흐름을 담당하고, 하위 클래스는 실제 문자열 변환 방식을 결정합니다.**

---

### DelimitedLineAggregator의 내부 동작

DelimitedLineAggregator는 ExtractorLineAggregator를 상속합니다.

따라서 객체의 필드를 추출하는 공통 기능을 사용할 수 있습니다.

하지만 최종 문자열을 생성할 때는 구분자를 적용합니다.

예를 들어 다음과 같은 필드 배열이 있다고 가정하겠습니다.

```java
Object[] fields = {
        1L,
        "홍길동",
        45
};
```

구분자를 쉼표로 지정합니다.

```java
aggregator.setDelimiter(",");
```

이후 다음 메서드가 실행됩니다.

```java
doAggregate(fields);
```

DelimitedLineAggregator는 배열의 각 값을 문자열로 변환한 뒤 구분자로 연결합니다.

개념적으로 다음과 같습니다.

```java
String result = Arrays.stream(fields)
        .map(String::valueOf)
        .collect(Collectors.joining(","));
```

위 코드는 구분자 결합 동작을 설명하기 위한 단순화된 예시입니다. 실제 구현에는 구분자 및 따옴표 관련 처리가 포함될 수 있습니다.

최종 반환값은 다음과 같습니다.

```text
1,홍길동,45
```

구분자를 백슬래시로 변경한다면 다음과 같이 설정합니다.

```java
aggregator.setDelimiter("\\");
```

Java에서는 백슬래시가 이스케이프 문자이므로 실제 백슬래시 한 개를 표현하려면 문자열에 `\\`를 작성해야 합니다.

최종 결과는 다음과 같습니다.

```text
1\홍길동\45
```

---

### BeanWrapperFieldExtractor

#### 기본 개념

`BeanWrapperFieldExtractor<T>`는 Java 객체의 프로퍼티 값을 추출하여 Object 배열로 반환하는 구현체입니다.

FieldExtractor 인터페이스는 다음과 같은 메서드를 제공합니다.

```java
public interface FieldExtractor<T> {

    Object[] extract(T item);
}
```

BeanWrapperFieldExtractor는 Spring의 BeanWrapper 기능을 이용하여 객체의 프로퍼티 값을 읽습니다.

예를 들어 다음과 같은 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "홍길동",
        45
);
```

BeanWrapperFieldExtractor에 다음 프로퍼티 이름을 지정합니다.

```java
BeanWrapperFieldExtractor<Customer> extractor =
        new BeanWrapperFieldExtractor<>();

extractor.setNames(
        new String[]{
                "id",
                "name",
                "age"
        }
);

extractor.afterPropertiesSet();
```

여기서 중요한 것은 `setNames()`입니다.

```java
extractor.setNames(
        new String[]{
                "id",
                "name",
                "age"
        }
);
```

이 설정은 객체에서 어떤 프로퍼티를 어떤 순서로 읽어올지 결정합니다.

실제 추출 과정에서는 Spring의 BeanWrapper를 통해 프로퍼티 값을 읽습니다.

개념적으로 다음과 같습니다.

```java
Object[] values = {
        customer.getId(),
        customer.getName(),
        customer.getAge()
};
```

반환된 값은 다음과 같습니다.

```text
Object[]

[0] = 1
[1] = 홍길동
[2] = 45
```

#### names()의 순서가 중요한 이유

다음과 같이 설정했다고 가정하겠습니다.

```java
.names(
        "age",
        "name",
        "id"
)
```

이 경우 필드 추출 순서는 다음과 같습니다.

```text
45
홍길동
1
```

따라서 구분자 방식으로 변환하면 다음 문자열이 생성됩니다.

```text
45,홍길동,1
```

반면 다음과 같이 설정하면

```java
.names(
        "id",
        "name",
        "age"
)
```

출력 결과는 다음과 같습니다.

```text
1,홍길동,45
```

즉, **names()에 지정한 프로퍼티 이름의 순서가 실제 파일의 컬럼 순서를 결정합니다.**

또한 BeanWrapperFieldExtractor는 일반적인 JavaBean 프로퍼티 접근 방식을 사용하므로, 해당 프로퍼티를 읽을 수 있는 Getter가 필요합니다.

---

### FieldExtractor와 LineAggregator의 역할 구분

두 구성 요소는 서로 다른 작업을 수행합니다.

| 구분 | FieldExtractor | LineAggregator |
|---|---|---|
| 입력 | Java 객체 | Java 객체 또는 추출된 필드 배열 |
| 주요 역할 | 프로퍼티 값 추출 | 문자열 생성 |
| 핵심 메서드 | extract() | aggregate() |
| 반환값 | Object[] | String |
| 대표 구현체 | BeanWrapperFieldExtractor | DelimitedLineAggregator |
| 처리 예시 | Customer → `[1, 홍길동, 45]` | 배열 → `1,홍길동,45` |

실제 내부 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Writer as FlatFileItemWriter
    participant Aggregator as DelimitedLineAggregator
    participant Extractor as BeanWrapperFieldExtractor

    Writer->>Aggregator: aggregate(Customer)

    Aggregator->>Extractor: extract(Customer)

    Extractor->>Extractor: id 프로퍼티 조회

    Extractor->>Extractor: name 프로퍼티 조회

    Extractor->>Extractor: age 프로퍼티 조회

    Extractor-->>Aggregator: Object[] 반환

    Aggregator->>Aggregator: doAggregate(fields)

    Aggregator->>Aggregator: 구분자 적용

    Aggregator-->>Writer: "1,홍길동,45"
```

이 과정을 정확하게 이해하면 FlatFileItemWriter의 데이터 변환 구조를 쉽게 파악할 수 있습니다.

---

### FormatterLineAggregator와의 차이

구분자 방식과 고정 길이 방식은 객체에서 필드를 추출한다는 점에서는 같습니다.

하지만 문자열을 만드는 방식이 다릅니다.

#### DelimitedLineAggregator

```java
aggregator.setDelimiter(",");
```

결과는 다음과 같습니다.

```text
1,홍길동,45
```

#### FormatterLineAggregator

```java
aggregator.setFormat(
        "%05d%-10s%03d"
);
```

필드 타입과 포맷이 일치하는 경우 다음과 같이 정해진 형식의 문자열을 생성할 수 있습니다.

```text
00001홍길동       045
```

두 구현체를 비교하면 다음과 같습니다.

| 구분 | DelimitedLineAggregator | FormatterLineAggregator |
|---|---|---|
| 문자열 생성 | 구분자로 필드 결합 | 포맷을 이용하여 필드 결합 |
| 주요 설정 | delimiter | format |
| 필드 추출 | FieldExtractor | FieldExtractor |
| 대표 파일 | CSV, TSV | 고정 길이 TXT |
| 필드 길이 | 값에 따라 달라짐 | 포맷에 따라 제어 |
| 주요 활용 | 일반적인 데이터 교환 | 고정 길이 인터페이스 |

FormatterLineAggregator에서도 FieldExtractor를 사용하는 방식은 동일합니다.

다만 `doAggregate()`에서 구분자를 적용하는 대신 지정된 포맷을 적용합니다.

---

### 예제: FlatFileItemWriter로 구분자 기반 파일 생성하기

이제 실제 Spring Batch Job을 구성하겠습니다.

이번에는 `ListItemReader`를 통해 Customer 객체를 읽고, `FlatFileItemWriter`로 텍스트 파일을 생성하겠습니다.

#### 구현 요구사항

- Customer 객체 3개를 생성합니다.
- ListItemReader를 이용하여 Customer 객체를 읽습니다.
- Chunk Size를 10으로 설정합니다.
- FlatFileItemWriter를 이용하여 파일을 생성합니다.
- DelimitedLineAggregator를 사용합니다.
- 구분자는 백슬래시(`\`)를 사용합니다.
- 출력 컬럼은 id, name, age 순서로 지정합니다.
- 파일은 `build/output/customer.txt`에 생성합니다.

예제는 Spring Boot 4.x와 Spring Batch 6.x의 패키지 구조를 기준으로 작성합니다.

---

### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── Customer.java
     │       └── FlatFileWriterConfig.java
     │
     └── resources
         └── application.properties

build
 └── output
     └── customer.txt
```

출력 파일은 `src/main/resources`가 아니라 `build/output` 아래에 생성합니다.

`src/main/resources`는 일반적으로 애플리케이션의 입력 리소스를 보관하는 디렉터리입니다.

또한 애플리케이션을 JAR로 패키징하면 Classpath 내부 파일을 일반적인 파일처럼 수정하기 어렵습니다.

따라서 운영 환경에서는 별도의 출력 디렉터리를 사용하는 것이 좋습니다.

---

### 2. Gradle 의존성 설정

Spring Batch와 Spring Boot를 사용하기 위한 의존성을 추가합니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-batch-jdbc'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch 및 JDBC 기반 JobRepository |
| h2 | 배치 실행 메타데이터 저장 |
| spring-boot-starter-test | 테스트 환경 구성 |

이번 예제에서는 Customer 데이터를 데이터베이스에서 조회하지 않습니다.

하지만 Spring Batch의 JobRepository 메타데이터를 저장하기 위해 H2를 사용합니다.

---

### 3. Customer 클래스 생성

Customer 클래스를 생성하겠습니다.

```java
package com.example.batch;

public class Customer {

    private Long id;

    private String name;

    private Integer age;

    public Customer() {
    }

    public Customer(
            Long id,
            String name,
            Integer age
    ) {
        this.id = id;
        this.name = name;
        this.age = age;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Integer getAge() {
        return age;
    }

    public void setAge(Integer age) {
        this.age = age;
    }

    @Override
    public String toString() {
        return "Customer{" +
                "id=" + id +
                ", name='" + name + '\'' +
                ", age=" + age +
                '}';
    }
}
```

이번 예제에서 사용하는 필드는 다음과 같습니다.

| 필드 | 타입 |
|---|---|
| id | Long |
| name | String |
| age | Integer |

BeanWrapperFieldExtractor가 프로퍼티 값을 읽을 수 있도록 Getter를 제공합니다.

---

### 4. ListItemReader 생성

이번에는 데이터베이스나 파일에서 데이터를 읽지 않고 메모리에 생성한 Customer 객체를 사용하겠습니다.

Spring Batch의 `ListItemReader`는 List에 포함된 객체를 하나씩 반환합니다.

다음과 같이 Reader를 생성합니다.

```java
@Bean
@StepScope
public ListItemReader<Customer> customerReader() {

    List<Customer> customers = List.of(
            new Customer(1L, "홍길동", 45),
            new Customer(2L, "김철수", 32),
            new Customer(3L, "이영희", 28)
    );

    return new ListItemReader<>(customers);
}
```

여기서 생성한 Customer 객체는 세 개입니다.

```text
Customer 1

id = 1
name = 홍길동
age = 45


Customer 2

id = 2
name = 김철수
age = 32


Customer 3

id = 3
name = 이영희
age = 28
```

ListItemReader의 read()를 호출하면 다음과 같이 동작합니다.

```text
read() → Customer 1

read() → Customer 2

read() → Customer 3

read() → null
```

마지막에는 null을 반환하여 입력 데이터가 종료되었음을 알립니다.

이번 예제에서는 Step 실행마다 새로운 Reader를 생성하도록 `@StepScope`를 적용했습니다.

다만 ListItemReader 자체는 ExecutionContext 기반의 재시작 상태를 제공하지 않으므로, 실제 재시작 가능한 배치를 구성할 때는 이 점을 별도로 고려해야 합니다.

---

### 5. FlatFileItemWriter 생성

이제 핵심인 FlatFileItemWriter를 생성하겠습니다.

```java
@Bean
public FlatFileItemWriter<Customer> customerWriter()
        throws IOException {

    Files.createDirectories(
            Path.of("build/output")
    );

    return new FlatFileItemWriterBuilder<Customer>()
            .name("customerFlatFileWriter")
            .resource(
                    new FileSystemResource(
                            "build/output/customer.txt"
                    )
            )
            .encoding("UTF-8")
            .shouldDeleteIfExists(true)
            .delimited()
            .delimiter("\\")
            .names(
                    "id",
                    "name",
                    "age"
            )
            .build();
}
```

여기서 중요한 설정은 다음과 같습니다.

#### name()

```java
.name("customerFlatFileWriter")
```

Writer의 이름을 지정합니다.

이 이름은 ExecutionContext의 상태 관리에도 사용됩니다.

#### resource()

```java
.resource(
        new FileSystemResource(
                "build/output/customer.txt"
        )
)
```

출력 파일의 위치를 지정합니다.

이번 예제에서는 프로젝트의 `build/output` 디렉터리에 `customer.txt`를 생성합니다.

#### delimited()

```java
.delimited()
```

구분자 기반의 문자열 변환 방식을 선택합니다.

이 설정을 사용하면 Builder는 내부적으로 DelimitedLineAggregator를 구성합니다.

#### delimiter()

```java
.delimiter("\\")
```

구분자를 백슬래시로 지정합니다.

Java 문자열에서는 백슬래시를 이스케이프해야 하므로 `"\\"`로 작성합니다.

실제로 파일에 기록되는 구분자는 백슬래시 한 개입니다.

#### names()

```java
.names(
        "id",
        "name",
        "age"
)
```

Customer 객체에서 추출할 프로퍼티 이름을 지정합니다.

이 값들은 내부적으로 BeanWrapperFieldExtractor에서 사용됩니다.

따라서 Customer의 필드 값은 다음 순서로 추출됩니다.

```text
id
name
age
```

이후 DelimitedLineAggregator에서 구분자를 적용합니다.

---

### 6. Builder가 내부적으로 생성하는 객체

앞에서 다음과 같이 설정했습니다.

```java
.delimited()
.delimiter("\\")
.names(
        "id",
        "name",
        "age"
)
```

개발자는 세 가지 API만 호출했지만 내부적으로는 다음 구성이 필요합니다.

```text
FlatFileItemWriter
        │
        ▼
DelimitedLineAggregator
        │
        ▼
BeanWrapperFieldExtractor
```

이를 직접 생성한다면 다음과 같은 코드가 됩니다.

```java
BeanWrapperFieldExtractor<Customer> extractor =
        new BeanWrapperFieldExtractor<>();

extractor.setNames(
        new String[]{
                "id",
                "name",
                "age"
        }
);

extractor.afterPropertiesSet();

DelimitedLineAggregator<Customer> aggregator =
        new DelimitedLineAggregator<>();

aggregator.setDelimiter("\\");

aggregator.setFieldExtractor(extractor);
```

그리고 FlatFileItemWriter에 전달합니다.

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerFlatFileWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer.txt"
                )
        )
        .lineAggregator(aggregator)
        .build();
```

즉, Builder의 `delimited()` 방식은 내부 구성 객체를 더 간결하게 생성하기 위한 기능입니다.

두 방식은 다음과 같이 비교할 수 있습니다.

| 구분 | Builder의 delimited() | 직접 객체 생성 |
|---|---|---|
| BeanWrapperFieldExtractor | 내부 생성 | 직접 생성 |
| DelimitedLineAggregator | 내부 생성 | 직접 생성 |
| 프로퍼티 설정 | names() | setNames() |
| 구분자 설정 | delimiter() | setDelimiter() |
| 설정 코드 | 간결함 | 상대적으로 많음 |
| 커스터마이징 | Builder API 범위 | 직접 세밀한 설정 가능 |

간단한 구분자 기반 파일 생성이라면 Builder API를 사용하는 것이 편리합니다.

반면 필드별 변환 규칙이 복잡하거나 커스텀 FieldExtractor를 사용해야 한다면 직접 LineAggregator를 생성하는 방법이 유용합니다.

---

### 7. Job과 Step 구성

이제 ListItemReader와 FlatFileItemWriter를 연결하겠습니다.

전체 설정 코드는 다음과 같습니다.

```java
package com.example.batch;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.file.FlatFileItemWriter;
import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemWriterBuilder;
import org.springframework.batch.infrastructure.item.support.ListItemReader;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class FlatFileWriterConfig {

    @Bean
    public Job customerFileJob(
            JobRepository jobRepository,
            Step customerFileStep
    ) {

        return new JobBuilder(
                "customerFileJob",
                jobRepository
        )
                .start(customerFileStep)
                .build();
    }

    @Bean
    public Step customerFileStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ListItemReader<Customer> customerReader,
            FlatFileItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder(
                "customerFileStep",
                jobRepository
        )
                .<Customer, Customer>chunk(10)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public ListItemReader<Customer> customerReader() {

        List<Customer> customers = List.of(
                new Customer(1L, "홍길동", 45),
                new Customer(2L, "김철수", 32),
                new Customer(3L, "이영희", 28)
        );

        return new ListItemReader<>(customers);
    }

    @Bean
    public FlatFileItemWriter<Customer> customerWriter()
            throws IOException {

        Files.createDirectories(
                Path.of("build/output")
        );

        return new FlatFileItemWriterBuilder<Customer>()
                .name("customerFlatFileWriter")
                .resource(
                        new FileSystemResource(
                                "build/output/customer.txt"
                        )
                )
                .encoding("UTF-8")
                .shouldDeleteIfExists(true)
                .delimited()
                .delimiter("\\")
                .names(
                        "id",
                        "name",
                        "age"
                )
                .build();
    }
}
```

이번 예제의 Chunk Size는 10입니다.

```java
.<Customer, Customer>chunk(10)
```

하지만 실제 Customer 객체는 3개뿐입니다.

따라서 Spring Batch는 다음 세 개의 객체를 읽습니다.

```text
Customer 1
Customer 2
Customer 3
```

이후 Reader가 null을 반환합니다.

읽은 객체가 Chunk Size보다 적더라도 마지막 Chunk는 정상적으로 Writer에 전달됩니다.

따라서 다음과 같은 형태로 처리됩니다.

```text
Chunk<Customer>

[Customer 1, Customer 2, Customer 3]

        │
        ▼

FlatFileItemWriter.write()
```

---

### 8. Spring Boot 설정

`application.properties` 파일을 생성합니다.

```properties
spring.application.name=spring-batch-flat-file-writer

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.batch.jdbc.initialize-schema=always
spring.batch.job.enabled=true
```

이번 예제에서는 H2를 Spring Batch의 실행 메타데이터 저장소로 사용합니다.

실제 Customer 데이터는 ListItemReader가 제공하므로 별도의 Customer 테이블이 필요하지 않습니다.

#### 실행 클래스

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

#### 실행 명령어

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

Spring Boot가 구성한 Batch Job이 시작되면 ListItemReader에서 Customer 객체를 읽고 FlatFileItemWriter에서 파일을 생성합니다.

---

### 9. 실행 결과

정상적으로 Job이 완료되면 다음 파일이 생성됩니다.

```text
build/output/customer.txt
```

생성된 파일의 내용은 다음과 같습니다.

```text
1\홍길동\45
2\김철수\32
3\이영희\28
```

Customer 객체 세 개가 각각 하나의 문자열로 변환되어 파일에 기록되었습니다.

여기서 중요한 점은 각 Item이 하나의 라인으로 변환되었다는 것입니다.

| Customer | FieldExtractor 결과 | LineAggregator 결과 |
|---|---|---|
| Customer 1 | `[1, 홍길동, 45]` | `1\홍길동\45` |
| Customer 2 | `[2, 김철수, 32]` | `2\김철수\32` |
| Customer 3 | `[3, 이영희, 28]` | `3\이영희\28` |

각각의 데이터가 다음 순서로 처리된 것입니다.

```mermaid
flowchart TD
    A["ListItemReader"] --> B["Customer 1"]
    A --> C["Customer 2"]
    A --> D["Customer 3"]

    B --> E["Chunk<Customer>"]
    C --> E
    D --> E

    E --> F["FlatFileItemWriter"]

    F --> G["BeanWrapperFieldExtractor"]

    G --> H["Object 배열"]

    H --> I["DelimitedLineAggregator"]

    I --> J["구분자 적용"]

    J --> K["customer.txt"]
```

#### 파일 내용 확인

다음 명령으로 파일 내용을 확인할 수 있습니다.

```bash
cat build/output/customer.txt
```

예상 출력은 다음과 같습니다.

```text
1\홍길동\45
2\김철수\32
3\이영희\28
```

파일의 줄 수를 확인할 수도 있습니다.

```bash
wc -l build/output/customer.txt
```

일반적인 Unix 환경에서 파일이 각 데이터 행의 끝에 줄바꿈을 포함한다면 다음과 같은 결과가 나옵니다.

```text
3 build/output/customer.txt
```

총 세 개의 데이터가 정상적으로 기록되었음을 확인할 수 있습니다.

---

### FlatFileItemWriter의 내부 실행 과정

이제 실제로 파일이 기록되는 내부 처리 과정을 자세히 살펴보겠습니다.

Spring Batch는 Chunk에 포함된 데이터를 FlatFileItemWriter에 전달합니다.

```java
writer.write(chunk);
```

이번 예제에서 Chunk에는 다음 객체가 포함되어 있습니다.

```text
Chunk<Customer>

Customer 1
Customer 2
Customer 3
```

FlatFileItemWriter는 각 Customer 객체를 순차적으로 처리합니다.

#### 1. LineAggregator 호출

첫 번째 Customer를 LineAggregator에 전달합니다.

```java
String line =
        lineAggregator.aggregate(customer);
```

여기서 LineAggregator는 DelimitedLineAggregator입니다.

#### 2. ExtractorLineAggregator 실행

DelimitedLineAggregator는 ExtractorLineAggregator를 상속하므로 `aggregate()`에서 필드 추출 작업이 수행됩니다.

```java
Object[] fields =
        fieldExtractor.extract(customer);
```

#### 3. BeanWrapperFieldExtractor 실행

BeanWrapperFieldExtractor는 names 설정에 따라 객체의 프로퍼티를 읽습니다.

```text
names = ["id", "name", "age"]
```

첫 번째 Customer에 대해 다음 값을 추출합니다.

```text
id   = 1
name = 홍길동
age  = 45
```

결과는 Object 배열입니다.

```java
Object[] fields = {
        1L,
        "홍길동",
        45
};
```

#### 4. DelimitedLineAggregator 실행

추출된 배열이 DelimitedLineAggregator의 `doAggregate()`에 전달됩니다.

```java
doAggregate(fields);
```

이후 설정한 구분자를 적용합니다.

```java
delimiter = "\\";
```

최종 문자열은 다음과 같습니다.

```text
1\홍길동\45
```

#### 5. FlatFileItemWriter에 반환

DelimitedLineAggregator는 완성된 문자열을 반환합니다.

```java
return line;
```

FlatFileItemWriter는 이 문자열을 파일 출력 내용에 추가합니다.

이러한 과정이 두 번째, 세 번째 Customer에도 반복됩니다.

#### 6. 파일 기록

최종적으로 다음 문자열들이 파일에 기록됩니다.

```text
1\홍길동\45
2\김철수\32
3\이영희\28
```

이 과정에서 중요한 점은 **LineAggregator가 파일에 직접 기록하는 것은 아니라는 사실**입니다.

LineAggregator는 문자열을 생성하는 역할을 담당합니다.

실제 파일 기록은 FlatFileItemWriter가 수행합니다.

---

### append()를 이용한 기존 파일에 데이터 추가

FlatFileItemWriter는 기존 파일에 새로운 내용을 이어서 기록할 수 있습니다.

이 기능을 설정하는 API가 `append()`입니다.

기본값은 false입니다.

#### append(false)

```java
.append(false)
```

새로운 실행에서 기존 파일의 내용을 이어 쓰지 않도록 설정합니다.

일반적으로 `shouldDeleteIfExists(true)`와 함께 사용하면 기존 파일을 삭제하고 새로 생성합니다.

예를 들어 기존 파일에 다음 데이터가 존재한다고 가정하겠습니다.

```text
1\홍길동\45
2\김철수\32
3\이영희\28
```

동일한 데이터를 다시 기록하더라도 기존 파일이 삭제된 뒤 다시 생성되므로 파일 내용은 동일하게 유지됩니다.

#### append(true)

```java
.append(true)
```

기존 파일이 존재한다면 해당 파일의 마지막 위치에 새로운 내용을 추가합니다.

예를 들어 기존 파일은 다음과 같습니다.

```text
1\홍길동\45
2\김철수\32
3\이영희\28
```

이 상태에서 새로운 Job 실행이 다음 세 개의 Item을 기록한다고 가정하겠습니다.

```text
1\홍길동\45
2\김철수\32
3\이영희\28
```

append가 true라면 최종 결과는 다음과 같이 될 수 있습니다.

```text
1\홍길동\45
2\김철수\32
3\이영희\28
1\홍길동\45
2\김철수\32
3\이영희\28
```

기존 내용을 유지하면서 새로운 데이터가 추가되었기 때문입니다.

#### append(true) 설정 예제

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerFlatFileWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer.txt"
                )
        )
        .encoding("UTF-8")
        .append(true)
        .delimited()
        .delimiter("\\")
        .names(
                "id",
                "name",
                "age"
        )
        .build();
```

여기서 주의할 점이 있습니다.

**append(true)는 기존 파일에 데이터를 추가하는 기능이지, Spring Batch의 재시작 기능을 의미하지 않습니다.**

이 차이는 실무에서 중요합니다.

또한 JDBC JobRepository를 사용하는 환경에서 같은 Job Parameters로 이미 성공한 Job을 다시 실행하려 하면 JobInstance 완료 상태 때문에 재실행이 거부될 수 있습니다.

따라서 append 동작을 비교하려면 별도의 JobInstance를 생성하거나 독립적인 Writer 실행을 통해 확인해야 합니다.

---

### shouldDeleteIfEmpty()를 이용한 빈 파일 삭제

FlatFileItemWriter는 기록할 데이터가 없는 경우 생성된 파일을 삭제하도록 설정할 수 있습니다.

이 기능을 제공하는 API가 `shouldDeleteIfEmpty()`입니다.

기본값은 false입니다.

#### shouldDeleteIfEmpty(false)

```java
.shouldDeleteIfEmpty(false)
```

이 설정에서는 데이터가 없더라도 생성된 빈 출력 파일을 유지할 수 있습니다.

#### shouldDeleteIfEmpty(true)

```java
.shouldDeleteIfEmpty(true)
```

실제 데이터 행이 기록되지 않았다면 Writer가 종료될 때 출력 파일을 삭제하도록 설정합니다.

예를 들어 다음과 같은 Reader가 있다고 가정하겠습니다.

```java
@Bean
@StepScope
public ListItemReader<Customer> customerReader() {

    return new ListItemReader<>(
            List.of()
    );
}
```

List에 Customer 객체가 존재하지 않습니다.

따라서 read() 호출 결과는 다음과 같습니다.

```text
read() → null
```

Spring Batch는 더 이상 읽을 데이터가 없다고 판단합니다.

이 경우 FlatFileItemWriter의 write()가 호출되지 않을 수 있습니다.

하지만 Writer는 일반적인 Step 생명주기에 따라 초기화되고 종료됩니다.

`shouldDeleteIfEmpty(true)`를 설정하면 종료 시점에 실제 데이터 행이 기록되지 않았는지 확인하여 빈 파일을 삭제할 수 있습니다.

#### 설정 예제

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerFlatFileWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer.txt"
                )
        )
        .shouldDeleteIfExists(true)
        .shouldDeleteIfEmpty(true)
        .delimited()
        .delimiter("\\")
        .names(
                "id",
                "name",
                "age"
        )
        .build();
```

이 설정에서 새로운 실행이 시작되면 기존 파일은 삭제되고 새 출력 파일이 준비될 수 있습니다.

그런데 Reader에서 아무 데이터도 반환하지 않으면 실제 데이터 행이 기록되지 않습니다.

따라서 Writer가 종료될 때 파일이 삭제됩니다.

#### 처리 흐름

```mermaid
flowchart TD
    A["Step 시작"] --> B["FlatFileItemWriter.open()"]

    B --> C["출력 파일 준비"]

    C --> D["ItemReader.read()"]

    D --> E{"읽을 데이터 존재?"}

    E -->|"예"| F["FlatFileItemWriter.write()"]

    F --> G["파일에 데이터 기록"]

    E -->|"아니요"| H["Step 종료"]

    G --> H

    H --> I["FlatFileItemWriter.close()"]

    I --> J{"실제 데이터 행이 없는가?"}

    J -->|"예"| K["파일 삭제"]

    J -->|"아니요"| L["파일 유지"]
```

이 기능은 실제 데이터가 있을 때만 외부 전달 파일을 생성해야 하는 시스템에서 유용합니다.

예를 들어 정산 대상이 없는 날에는 빈 정산 파일을 생성하지 않도록 처리할 수 있습니다.

---

### shouldDeleteIfExists()와 shouldDeleteIfEmpty()의 차이

두 API는 이름이 비슷하지만 역할이 다릅니다.

| API | 실행 시점 | 역할 |
|---|---|---|
| shouldDeleteIfExists() | 주로 Writer 초기화 시점 | 기존 출력 파일 삭제 여부 |
| shouldDeleteIfEmpty() | Writer 종료 시점 | 실제 데이터 행이 없는 파일 삭제 여부 |

예를 들어 다음과 같이 설정할 수 있습니다.

```java
.shouldDeleteIfExists(true)
.shouldDeleteIfEmpty(true)
```

이 설정은 다음 의미를 가집니다.

1. 새로운 실행에서 기존 파일이 있다면 삭제합니다.
2. 새로운 출력 파일을 준비합니다.
3. 데이터를 파일에 기록합니다.
4. 실제 데이터 행이 없었다면 종료 시 파일을 삭제합니다.
5. 데이터가 정상적으로 기록되었다면 파일을 유지합니다.

다만 **Job 재시작 시에는 기존 출력 상태를 복원하는 동작이 적용되므로 일반적인 신규 실행과 동일하게 파일을 삭제한다고 이해해서는 안 됩니다.**

---

### FlatFileItemWriter와 ExecutionContext

FlatFileItemWriter는 ItemStream 기능을 제공합니다.

따라서 다음과 같은 생명주기를 가집니다.

```text
open()
   │
   ▼
write()
   │
   ▼
update()
   │
   ▼
close()
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | 출력 파일 초기화 및 재시작 상태 복원 |
| write() | Chunk에 포함된 데이터를 파일에 기록 |
| update() | 현재 파일 출력 상태 저장 |
| close() | 출력 리소스 정리 |

여기서 중요한 점은 FlatFileItemWriter가 ExecutionContext를 통해 마지막으로 정상 처리한 출력 상태를 관리할 수 있다는 것입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Chunk 1

Customer 1 ~ 10

COMMIT
```

첫 번째 Chunk가 정상적으로 완료되었습니다.

다음 Chunk를 처리하다가 오류가 발생합니다.

```text
Chunk 2

Customer 11 ~ 20

ERROR
```

이 경우 Spring Batch는 마지막으로 정상 커밋된 상태를 기준으로 재시작할 수 있습니다.

FlatFileItemWriter 역시 저장된 출력 상태를 이용하여 파일 위치를 복원합니다.

단순하게 파일 마지막에 다시 쓰는 것이 아니라 체크포인트에 저장된 출력 위치를 고려합니다.

다만 이번 예제에서 사용한 ListItemReader는 자체적인 재시작 상태를 저장하지 않습니다.

따라서 실제 운영에서 안정적인 재시작을 구현하려면 Reader와 Writer 양쪽의 상태 복원 전략을 함께 고려해야 합니다.

---

### DelimitedLineAggregator의 데이터 변환 테스트

이번에는 전체 Batch Job을 실행하지 않고 DelimitedLineAggregator만 테스트하겠습니다.

이를 통해 객체에서 필드가 추출되고 최종 문자열이 생성되는 과정을 검증할 수 있습니다.

#### 테스트 코드

```java
package com.example.batch;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.file.transform.BeanWrapperFieldExtractor;
import org.springframework.batch.infrastructure.item.file.transform.DelimitedLineAggregator;

import static org.junit.jupiter.api.Assertions.assertEquals;

class DelimitedLineAggregatorTest {

    @Test
    void Customer_객체를_구분자_문자열로_변환한다()
            throws Exception {

        Customer customer = new Customer(
                1L,
                "홍길동",
                45
        );

        BeanWrapperFieldExtractor<Customer> extractor =
                new BeanWrapperFieldExtractor<>();

        extractor.setNames(
                new String[]{
                        "id",
                        "name",
                        "age"
                }
        );

        extractor.afterPropertiesSet();

        DelimitedLineAggregator<Customer> aggregator =
                new DelimitedLineAggregator<>();

        aggregator.setDelimiter("\\");

        aggregator.setFieldExtractor(extractor);

        String result =
                aggregator.aggregate(customer);

        assertEquals(
                "1\\홍길동\\45",
                result
        );
    }
}
```

테스트에서는 다음 작업을 수행합니다.

첫 번째로 Customer 객체를 생성합니다.

```java
Customer customer = new Customer(
        1L,
        "홍길동",
        45
);
```

두 번째로 BeanWrapperFieldExtractor를 생성하여 프로퍼티 이름을 지정합니다.

```java
extractor.setNames(
        new String[]{
                "id",
                "name",
                "age"
        }
);
```

세 번째로 DelimitedLineAggregator를 생성합니다.

```java
DelimitedLineAggregator<Customer> aggregator =
        new DelimitedLineAggregator<>();
```

네 번째로 구분자를 설정합니다.

```java
aggregator.setDelimiter("\\");
```

다섯 번째로 FieldExtractor를 연결합니다.

```java
aggregator.setFieldExtractor(extractor);
```

마지막으로 Customer 객체를 문자열로 변환합니다.

```java
String result =
        aggregator.aggregate(customer);
```

최종 결과는 다음과 같습니다.

```text
1\홍길동\45
```

이 테스트를 통해 BeanWrapperFieldExtractor와 DelimitedLineAggregator의 역할을 각각 확인할 수 있습니다.

---

### 실무에서의 활용

#### 1. 객체의 프로퍼티 이름과 names() 설정을 일치시켜야 한다

BeanWrapperFieldExtractor는 names()에 지정된 프로퍼티 이름을 기준으로 값을 추출합니다.

따라서 Customer 클래스에 존재하지 않는 프로퍼티를 지정하면 오류가 발생할 수 있습니다.

예를 들어 다음 설정은 잘못된 예입니다.

```java
.names(
        "id",
        "username",
        "age"
)
```

Customer 클래스에는 `username`이 아니라 `name` 프로퍼티가 존재하기 때문입니다.

따라서 다음과 같이 정확한 이름을 지정해야 합니다.

```java
.names(
        "id",
        "name",
        "age"
)
```

또한 Getter를 통해 값을 읽을 수 있어야 합니다.

#### 2. 컬럼 순서를 명시적으로 관리해야 한다

파일을 외부 시스템과 주고받는 경우 컬럼 순서는 중요한 인터페이스 규격입니다.

예를 들어 다음 형식으로 파일을 전달해야 한다고 가정하겠습니다.

```text
고객번호|고객이름|나이
```

그런데 names()의 순서를 다음과 같이 변경했다면

```java
.names(
        "name",
        "id",
        "age"
)
```

출력 결과는 다음과 같이 달라집니다.

```text
홍길동|1|45
```

외부 시스템이 첫 번째 값을 고객번호로 해석한다면 잘못된 데이터 처리가 발생할 수 있습니다.

따라서 컬럼 순서는 테스트를 통해 검증하는 것이 좋습니다.

#### 3. 구분자와 실제 데이터의 충돌을 고려해야 한다

DelimitedLineAggregator는 필드 사이에 지정한 구분자를 삽입합니다.

하지만 실제 데이터에 동일한 구분자가 포함될 수 있습니다.

예를 들어 다음 이름을 생각해 보겠습니다.

```text
홍길동|김철수
```

구분자가 파이프인 경우 단순 결합 결과는 다음과 같을 수 있습니다.

```text
1|홍길동|김철수|45
```

원래는 세 개의 컬럼이지만 구분자가 데이터 안에 포함되어 있으므로 네 개의 컬럼처럼 해석될 수 있습니다.

따라서 외부 시스템에서 요구하는 Quote 또는 Escape 규칙을 확인해야 합니다.

복잡한 CSV 규격이 필요하다면 해당 규격을 정확하게 처리할 수 있는 문자열 변환 전략을 사용해야 합니다.

#### 4. Null 값의 표현 규칙을 정의해야 한다

Customer 객체의 age 값이 null이라고 가정하겠습니다.

```java
new Customer(
        1L,
        "홍길동",
        null
);
```

이 경우 어떤 문자열로 기록해야 할지 정책이 필요합니다.

가능한 형식은 다음과 같습니다.

```text
1,홍길동,
```

또는 다음과 같습니다.

```text
1,홍길동,NULL
```

어떤 형식을 사용해야 하는지는 파일을 읽는 시스템의 요구사항에 따라 달라집니다.

따라서 Null을 빈 문자열로 처리할지, 특정 문자열로 표현할지 명확한 정책을 정의하는 것이 좋습니다.

#### 5. 데이터 타입별 문자열 변환을 검증해야 한다

이번 예제에서는 Long, String, Integer 타입을 사용했습니다.

하지만 실제 서비스에서는 다음과 같은 데이터 타입을 사용할 수 있습니다.

- LocalDate
- LocalDateTime
- BigDecimal
- Boolean
- Enum

이러한 값들은 문자열로 변환할 때 출력 형식에 주의해야 합니다.

예를 들어 LocalDate는 기본적으로 다음과 같이 표현될 수 있습니다.

```text
2026-12-10
```

하지만 외부 시스템이 다음 형식을 요구할 수도 있습니다.

```text
20261210
```

이러한 경우에는 ItemProcessor에서 출력 전용 DTO로 변환하거나 커스텀 FieldExtractor를 사용하는 방법이 적합합니다.

#### 6. append(true)는 중복 데이터 발생 가능성을 고려해야 한다

append(true)는 기존 파일에 데이터를 추가하는 기능입니다.

따라서 동일한 데이터를 여러 번 기록하면 파일에 중복된 행이 생성될 수 있습니다.

특히 Job이 실패한 뒤 다시 실행되는 상황에서는 기존 파일의 상태를 반드시 고려해야 합니다.

**append는 파일 추가 기능이고, 재시작은 체크포인트를 이용한 복원 기능입니다.**

두 개념을 구분하여 설계해야 합니다.

#### 7. shouldDeleteIfEmpty(true)는 빈 결과 파일을 방지하는 데 유용하다

정산이나 통계 파일은 실제 데이터가 존재할 때만 생성해야 하는 경우가 있습니다.

예를 들어 특정 날짜에 정산 대상이 없다면 외부 시스템으로 빈 정산 파일을 전달할 필요가 없을 수 있습니다.

이러한 경우 다음 설정을 사용할 수 있습니다.

```java
.shouldDeleteIfEmpty(true)
```

다만 Header나 Footer만 존재하는 파일도 실제 데이터 행이 없다면 삭제될 수 있으므로 파일 생성 정책을 함께 고려해야 합니다.

#### 8. 출력 파일은 애플리케이션 실행 환경과 분리하는 것이 좋다

개발 환경에서는 다음 경로에 파일을 생성할 수 있습니다.

```text
build/output/customer.txt
```

하지만 운영 환경에서는 별도의 출력 디렉터리를 사용하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```text
/var/batch/output/customer.txt
```

이러한 방식은 애플리케이션 배포와 출력 파일을 분리할 수 있다는 장점이 있습니다.

또한 파일 권한이나 디스크 사용량 등을 관리하기 쉽습니다.

#### 9. Job 실행마다 출력 파일명을 구분하는 방법을 고려해야 한다

여러 Job이 동시에 실행되면서 같은 파일에 기록하면 충돌이 발생할 수 있습니다.

예를 들어 두 Job이 모두 다음 파일을 사용한다고 가정하겠습니다.

```text
customer.txt
```

한쪽 Job이 파일을 삭제하거나 다시 생성하면 다른 Job의 데이터가 손상될 수 있습니다.

따라서 실행일이나 Job Parameters를 이용하여 파일명을 구분하는 것이 좋습니다.

```text
customer_20261210_001.txt
customer_20261210_002.txt
```

이러한 구조는 파일 덮어쓰기와 동시 실행 문제를 줄이는 데 도움이 됩니다.

#### 10. 파일 생성과 외부 전송을 분리해야 한다

FlatFileItemWriter가 파일을 기록하는 중에 외부 시스템에서 해당 파일을 읽으면 일부 데이터만 전달될 수 있습니다.

따라서 실무에서는 다음과 같은 구조를 고려할 수 있습니다.

```text
임시 파일 생성
       │
       ▼
데이터 기록
       │
       ▼
파일 내용 검증
       │
       ▼
Job 성공 확인
       │
       ▼
최종 파일명으로 변경
       │
       ▼
외부 시스템 전달
```

이렇게 하면 파일이 완전히 생성된 이후에 외부 시스템에서 읽을 수 있도록 제어할 수 있습니다.

---

### 전체 구조

지금까지 살펴본 DelimitedLineAggregator의 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ListItemReader"]

    C --> D["Customer 객체"]

    D --> E["Chunk<Customer>"]

    E --> F["FlatFileItemWriter"]

    F --> G["DelimitedLineAggregator"]

    G --> H["ExtractorLineAggregator.aggregate()"]

    H --> I["BeanWrapperFieldExtractor"]

    I --> J["extract(Customer)"]

    J --> K["Object[]"]

    K --> L["DelimitedLineAggregator.doAggregate()"]

    L --> M["구분자 적용"]

    M --> N["String 반환"]

    N --> O["FlatFileItemWriter 파일 기록"]

    O --> P["customer.txt"]
```

구성 요소별 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| ListItemReader | List에서 Customer 객체를 하나씩 반환 |
| FlatFileItemWriter | Chunk의 객체를 파일에 기록 |
| ExtractorLineAggregator | 객체 필드 추출과 문자열 변환 흐름 관리 |
| BeanWrapperFieldExtractor | 지정된 프로퍼티 값 추출 |
| Object[] | 추출된 필드 값 저장 |
| DelimitedLineAggregator | 구분자 기반 문자열 생성 |
| Resource | 출력 파일 위치 지정 |
| append | 기존 파일에 이어 쓰기 |
| shouldDeleteIfExists | 기존 파일 삭제 여부 |
| shouldDeleteIfEmpty | 데이터가 없는 출력 파일 삭제 여부 |
| ExecutionContext | 파일 출력 상태 및 재시작 관리 |

핵심은 객체에서 값을 추출하는 과정과 문자열을 생성하는 과정이 분리되어 있다는 점입니다.

BeanWrapperFieldExtractor는 Customer의 필드를 Object 배열로 변환합니다.

DelimitedLineAggregator는 추출된 배열에 구분자를 적용하여 하나의 문자열을 생성합니다.

FlatFileItemWriter는 최종 문자열을 지정된 파일에 기록합니다.

---

### 정리

Spring Batch의 `DelimitedLineAggregator`는 Java 객체의 필드 값을 구분자로 연결하여 하나의 문자열로 변환하는 LineAggregator 구현체입니다.

DelimitedLineAggregator는 ExtractorLineAggregator를 상속하며, 객체의 필드를 추출하는 공통 흐름을 활용합니다.

ExtractorLineAggregator는 FieldExtractor를 호출하여 객체의 프로퍼티 값을 Object 배열로 추출합니다.

이후 DelimitedLineAggregator의 doAggregate()가 호출되어 해당 배열을 구분자 기반 문자열로 변환합니다.

예를 들어 다음과 같은 Customer 객체가 있다면

```text
Customer {
    id = 1,
    name = "홍길동",
    age = 45
}
```

BeanWrapperFieldExtractor는 다음 배열을 반환합니다.

```text
[1, 홍길동, 45]
```

DelimitedLineAggregator는 해당 배열에 구분자를 적용합니다.

```text
1\홍길동\45
```

최종적으로 FlatFileItemWriter가 이 문자열을 파일에 기록합니다.

Spring Batch에서는 FlatFileItemWriterBuilder의 delimited(), delimiter(), names() API를 제공하므로 개발자가 FieldExtractor와 LineAggregator를 직접 생성하지 않아도 됩니다.

또한 append()를 이용하여 기존 파일에 내용을 추가할 수 있으며, shouldDeleteIfEmpty()를 통해 기록할 데이터가 없는 경우 파일을 삭제하도록 설정할 수 있습니다.

하지만 실제 운영 환경에서는 컬럼 순서, 구분자 충돌, 데이터 타입 변환, Null 표현 방식, 파일 덮어쓰기와 재시작 정책까지 함께 고려해야 합니다.

특히 append(true)를 사용하는 경우 동일한 데이터가 중복 기록되지 않도록 주의해야 합니다.

따라서 안정적인 구분자 기반 파일 처리를 구현하려면 **FieldExtractor와 LineAggregator의 역할을 이해하고, 출력 파일의 형식과 생명주기를 명확하게 관리하는 것이 중요합니다.**

#### 한 줄 요약

**DelimitedLineAggregator는 BeanWrapperFieldExtractor를 통해 Java 객체의 필드 값을 Object 배열로 추출하고, 지정된 구분자로 연결하여 하나의 문자열로 반환하는 Spring Batch의 LineAggregator 구현체이며, FlatFileItemWriter와 결합하여 CSV·TSV 등의 구분자 기반 파일을 생성하는 데 사용됩니다.**

## FlatFileItemWriter - format


### Spring Batch FormatterLineAggregator의 개념과 고정 길이 파일 생성 방법

Spring Batch의 `FlatFileItemWriter`는 Java 객체를 텍스트 파일로 변환하여 저장하는 ItemWriter 구현체입니다.

FlatFileItemWriter는 객체를 문자열로 변환하기 위해 `LineAggregator` 인터페이스를 사용합니다.

대표적으로 다음과 같은 구현체를 제공합니다.

| 구현체 | 역할 | 출력 예시 |
|---|---|---|
| PassThroughLineAggregator | 객체의 문자열 표현을 그대로 반환 | `hello` |
| DelimitedLineAggregator | 필드 사이에 구분자를 삽입 | `1,홍길동,45` |
| FormatterLineAggregator | 지정한 포맷에 따라 필드의 너비와 정렬 방식 적용 | `00001홍길동    045` |

앞서 살펴본 `DelimitedLineAggregator`는 객체의 필드 값을 쉼표나 파이프 같은 구분자로 연결했습니다.

예를 들어 다음과 같은 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "홍길동",
        45
);
```

구분자로 쉼표를 사용하면 다음과 같은 문자열이 생성됩니다.

```text
1,홍길동,45
```

반면 `FormatterLineAggregator`는 구분자를 사용하지 않고 각 필드의 너비를 지정하여 문자열을 생성합니다.

예를 들어 다음 포맷을 사용한다고 가정하겠습니다.

```java
"%2d%-15s%-2d"
```

각 필드의 너비는 다음과 같습니다.

| 필드 | 포맷 | 너비 |
|---|---|---:|
| id | `%2d` | 최소 2자 |
| name | `%-15s` | 최소 15자 |
| age | `%-2d` | 최소 2자 |

이 포맷에 Customer 객체를 적용하면 다음과 같이 문자열을 만들 수 있습니다.

```text
 1홍길동            45
```

여기서 첫 번째 숫자 앞에는 공백이 하나 존재하며, 이름 뒤에는 12개의 공백이 존재합니다.

각 필드는 별도의 구분자를 사용하지 않고 지정한 너비와 정렬 방식에 따라 배치됩니다.

이러한 방식은 외부 시스템에서 각 필드의 위치와 길이를 기준으로 데이터를 읽는 경우 유용합니다.

이번에는 FormatterLineAggregator의 내부 구조와 포맷 문법을 살펴보고, 실제 Spring Batch Job을 통해 고정 길이 형식의 텍스트 파일을 생성해 보겠습니다.

---

### 개념

#### FormatterLineAggregator란?

`FormatterLineAggregator<T>`는 Java 객체에서 추출한 필드 값을 지정된 포맷 문자열에 따라 하나의 문자열로 변환하는 `LineAggregator` 구현체입니다.

Java의 `Formatter` 기능을 활용하며, 다음과 같은 요소를 설정할 수 있습니다.

- 필드의 출력 타입
- 최소 출력 너비
- 왼쪽 또는 오른쪽 정렬
- 공백 또는 0으로 채우기
- 숫자의 소수점 자리
- 문자열의 최대 출력 길이
- 전체 문자열의 최소 및 최대 길이

예를 들어 다음과 같은 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "홍길동",
        45
);
```

객체의 필드는 다음과 같습니다.

```text
Customer

id   = 1
name = 홍길동
age  = 45
```

FormatterLineAggregator는 먼저 객체의 필드 값을 배열로 추출합니다.

```java
Object[] fields = {
        1L,
        "홍길동",
        45
};
```

이후 포맷을 적용하여 하나의 문자열로 변환합니다.

```java
String format = "%2d%-15s%-2d";
```

전체적인 처리 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["Customer 객체"] --> B["FieldExtractor"]

    B --> C["Object 배열"]

    C --> D["FormatterLineAggregator"]

    D --> E["Java Formatter"]

    E --> F["포맷에 따라 필드 정렬"]

    F --> G["String 반환"]

    G --> H["FlatFileItemWriter"]

    H --> I["텍스트 파일 생성"]
```

여기서 중요한 점은 FormatterLineAggregator가 객체의 필드를 직접 읽는 것이 아니라 FieldExtractor를 이용한다는 사실입니다.

FieldExtractor는 객체에서 값을 추출하고, FormatterLineAggregator는 추출된 값에 포맷을 적용합니다.

---

### 왜 FormatterLineAggregator를 사용하는가?

#### 1. 구분자 없이 데이터의 위치를 구별하기 위해

구분자 기반 파일에서는 각 필드 사이에 구분자를 삽입합니다.

```text
1,홍길동,45
```

이러한 파일은 쉼표를 기준으로 문자열을 분리하면 각 필드의 값을 얻을 수 있습니다.

반면 고정 길이 형식에서는 구분자가 필요하지 않습니다.

각 필드가 차지하는 위치가 정해져 있기 때문입니다.

예를 들어 다음과 같은 파일 규격을 정의했다고 가정하겠습니다.

| 필드 | 시작 위치 | 끝 위치 | 길이 |
|---|---:|---:|---:|
| id | 1 | 2 | 2 |
| name | 3 | 17 | 15 |
| age | 18 | 19 | 2 |

이 규격에 따라 문자열을 생성하면 각 위치를 기준으로 데이터를 분리할 수 있습니다.

```text
 1홍길동            45
```

다만 이 위치는 Java 문자열의 문자 단위를 기준으로 설명한 것입니다.

외부 시스템에서 바이트 단위로 필드 위치를 해석한다면 문자 인코딩을 추가로 고려해야 합니다.

#### 2. 기존 시스템의 파일 인터페이스 규격을 맞추기 위해

일부 외부 시스템은 CSV보다 고정 길이 형식의 텍스트 파일을 요구합니다.

예를 들어 다음과 같은 규격이 존재할 수 있습니다.

| 필드 | 타입 | 길이 | 정렬 | 채움 문자 |
|---|---|---:|---|---|
| 고객 ID | 숫자 | 5 | 오른쪽 | 0 |
| 고객 이름 | 문자열 | 20 | 왼쪽 | 공백 |
| 고객 나이 | 숫자 | 3 | 오른쪽 | 0 |

이러한 규격은 포맷 문자열로 표현할 수 있습니다.

```java
"%05d%-20s%03d"
```

각 필드는 다음과 같이 출력됩니다.

```text
00001홍길동                 045
```

이처럼 FormatterLineAggregator를 이용하면 특정 파일 인터페이스 규격에 맞춰 객체를 문자열로 변환할 수 있습니다.

#### 3. 파일 출력 규칙과 데이터 조회 로직을 분리하기 위해

FlatFileItemWriter는 ItemWriter로서 파일 기록을 담당합니다.

하지만 출력 문자열의 형식은 LineAggregator에 위임합니다.

```text
ItemReader
    │
    ▼
Customer 객체
    │
    ▼
FlatFileItemWriter
    │
    ▼
FormatterLineAggregator
    │
    ▼
포맷 적용
    │
    ▼
출력 파일
```

따라서 파일의 포맷을 변경하더라도 ItemReader나 ItemProcessor의 코드를 변경할 필요가 없습니다.

이러한 구조는 출력 형식이 자주 변경되는 파일 연동 시스템에서 유용합니다.

---

### 주요 특징

#### FormatterLineAggregator의 클래스 구조

FormatterLineAggregator는 `ExtractorLineAggregator`를 상속합니다.

ExtractorLineAggregator는 객체의 필드를 추출하고 문자열 변환 기능을 호출하는 공통 구조를 제공합니다.

전체적인 클래스 관계는 다음과 같습니다.

```mermaid
classDiagram
    class LineAggregator {
        <<interface>>
        +aggregate(T item) String
    }

    class ExtractorLineAggregator {
        -FieldExtractor fieldExtractor
        +aggregate(T item) String
        +doAggregate(Object[] fields) String
    }

    class DelimitedLineAggregator {
        -String delimiter
        +doAggregate(Object[] fields) String
    }

    class FormatterLineAggregator {
        -String format
        -int minimumLength
        -int maximumLength
        -Locale locale
        +doAggregate(Object[] fields) String
    }

    class FieldExtractor {
        <<interface>>
        +extract(T item) Object[]
    }

    class BeanWrapperFieldExtractor {
        -String[] names
        +extract(T item) Object[]
    }

    LineAggregator <|.. ExtractorLineAggregator

    ExtractorLineAggregator <|-- DelimitedLineAggregator
    ExtractorLineAggregator <|-- FormatterLineAggregator

    FieldExtractor <|.. BeanWrapperFieldExtractor

    ExtractorLineAggregator --> FieldExtractor
```

DelimitedLineAggregator와 FormatterLineAggregator는 같은 상위 클래스를 사용합니다.

따라서 객체의 필드를 추출하는 과정은 동일합니다.

차이가 발생하는 부분은 `doAggregate()`입니다.

DelimitedLineAggregator는 구분자를 적용합니다.

FormatterLineAggregator는 포맷 문자열을 적용합니다.

---

### ExtractorLineAggregator의 역할

`ExtractorLineAggregator`는 FieldExtractor와 실제 문자열 변환 구현체를 연결합니다.

핵심 동작을 단순화하면 다음과 같습니다.

```java
public abstract class ExtractorLineAggregator<T>
        implements LineAggregator<T> {

    private FieldExtractor<T> fieldExtractor;

    @Override
    public String aggregate(T item) {

        Object[] fields =
                fieldExtractor.extract(item);

        return doAggregate(fields);
    }

    protected abstract String doAggregate(
            Object[] fields
    );
}
```

실제 내부 구조를 이해하기 위한 코드입니다.

여기서 가장 중요한 부분은 다음 두 가지입니다.

```java
Object[] fields =
        fieldExtractor.extract(item);
```

객체에서 필드 값을 추출합니다.

그리고 다음 메서드를 호출합니다.

```java
return doAggregate(fields);
```

이 메서드는 하위 클래스에서 구현합니다.

FormatterLineAggregator에서는 Java Formatter를 이용하여 문자열을 생성합니다.

개념적으로 다음과 같습니다.

```java
@Override
protected String doAggregate(Object[] fields) {

    return String.format(
            format,
            fields
    );
}
```

실제 구현에서는 Locale 설정 및 최소·최대 길이 검증도 수행합니다.

---

### BeanWrapperFieldExtractor의 역할

BeanWrapperFieldExtractor는 객체의 프로퍼티를 읽어 Object 배열로 반환합니다.

예를 들어 Customer 클래스가 다음과 같다고 가정하겠습니다.

```java
public class Customer {

    private Long id;

    private String name;

    private Integer age;

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public Integer getAge() {
        return age;
    }
}
```

FieldExtractor에 다음 프로퍼티를 지정합니다.

```java
BeanWrapperFieldExtractor<Customer> extractor =
        new BeanWrapperFieldExtractor<>();

extractor.setNames(
        new String[]{
                "id",
                "name",
                "age"
        }
);

extractor.afterPropertiesSet();
```

이제 Customer 객체가 전달되면 해당 프로퍼티의 값을 추출합니다.

```java
Object[] fields =
        extractor.extract(customer);
```

반환 결과는 다음과 같습니다.

```text
Object[]

[0] = 1
[1] = 홍길동
[2] = 45
```

이 배열이 FormatterLineAggregator에 전달됩니다.

따라서 `names()`로 지정한 필드의 순서와 `format()`에 지정한 포맷의 순서가 정확하게 일치해야 합니다.

---

### Java Formatter의 포맷 문법

FormatterLineAggregator를 사용하려면 Java Formatter의 기본 문법을 이해해야 합니다.

포맷 문자열은 일반적으로 다음 구조를 가집니다.

```text
%[flags][width][.precision]conversion
```

각 요소의 역할은 다음과 같습니다.

| 구성 요소 | 설명 | 예시 |
|---|---|---|
| `%` | 포맷 지정 시작 | `%d` |
| flags | 정렬이나 채움 방식 | `-`, `0` |
| width | 최소 출력 너비 | `15` |
| precision | 문자열 최대 길이 또는 숫자 정밀도 | `.10` |
| conversion | 출력 타입 | `s`, `d`, `f` |

대표적인 포맷 문법을 살펴보겠습니다.

| 포맷 | 의미 | 예시 |
|---|---|---|
| `%s` | 문자열 출력 | `홍길동` |
| `%d` | 정수 출력 | `45` |
| `%f` | 실수 출력 | `45.000000` |
| `%2d` | 최소 2칸, 오른쪽 정렬 | ` 1` |
| `%-2d` | 최소 2칸, 왼쪽 정렬 | `1 ` |
| `%05d` | 최소 5칸, 0으로 채움 | `00001` |
| `%15s` | 최소 15칸, 오른쪽 정렬 | 이름 앞에 공백 |
| `%-15s` | 최소 15칸, 왼쪽 정렬 | 이름 뒤에 공백 |
| `%-15.14s` | 문자열을 최대 14자로 제한하고 최소 15칸 확보 | 최대 14자 + 공백 |
| `%.2f` | 소수점 아래 2자리 | `45.12` |

여기서 중요한 것은 **width가 고정된 최대 길이가 아니라 최소 너비라는 점**입니다.

예를 들어 `%2d`를 사용했더라도 실제 숫자가 123이라면 숫자가 잘리는 것이 아닙니다.

```java
String.format("%2d", 123);
```

결과는 다음과 같습니다.

```text
123
```

숫자가 2자보다 길기 때문에 그대로 출력됩니다.

따라서 엄격한 고정 길이 파일을 생성해야 한다면 포맷 설정뿐 아니라 데이터 길이 검증도 필요합니다.

---

### %2d의 동작

다음 포맷을 살펴보겠습니다.

```java
"%2d"
```

`%d`는 정수를 문자열로 변환합니다.

`2`는 최소 출력 너비를 의미합니다.

기본적으로 오른쪽 정렬을 적용합니다.

```java
String result = String.format(
        "%2d",
        1
);
```

결과는 다음과 같습니다.

```text
 1
```

문자열의 앞에 공백 하나가 추가되었습니다.

다른 값을 적용하면 다음과 같습니다.

| 값 | 결과 | 길이 |
|---:|---|---:|
| 1 | `" 1"` | 2 |
| 12 | `"12"` | 2 |
| 123 | `"123"` | 3 |

따라서 `%2d`는 항상 2자를 만드는 포맷이 아닙니다.

2자보다 짧은 경우에만 공백을 추가합니다.

---

### %-15s의 동작

다음 포맷을 살펴보겠습니다.

```java
"%-15s"
```

각 요소의 의미는 다음과 같습니다.

| 요소 | 의미 |
|---|---|
| `%` | 포맷 시작 |
| `-` | 왼쪽 정렬 |
| `15` | 최소 15자 |
| `s` | 문자열 |

예를 들어 다음 문자열을 전달하겠습니다.

```java
String result = String.format(
        "%-15s",
        "홍길동"
);
```

홍길동은 Java 문자열 기준으로 3자입니다.

따라서 나머지 12자에 공백이 추가됩니다.

결과는 다음과 같습니다.

```text
홍길동            
```

공백이 보이지 않을 수 있으므로 다음과 같이 출력하면 구분하기 쉽습니다.

```java
System.out.println(
        "[" + result + "]"
);
```

출력 결과는 다음과 같습니다.

```text
[홍길동            ]
```

왼쪽 정렬이기 때문에 이름 뒤에 공백이 추가되었습니다.

반대로 `%15s`를 사용하면 오른쪽 정렬이 적용되어 이름 앞에 공백이 추가됩니다.

---

### %-2d의 동작

다음 포맷을 살펴보겠습니다.

```java
"%-2d"
```

이 포맷은 정수를 최소 2칸으로 출력하고 왼쪽 정렬합니다.

```java
String result = String.format(
        "%-2d",
        7
);
```

결과는 다음과 같습니다.

```text
7 
```

숫자 뒤에 공백이 하나 추가되었습니다.

45처럼 이미 2자리인 숫자는 다음과 같이 출력됩니다.

```text
45
```

이러한 차이는 고정 길이 파일의 마지막 필드에서 중요합니다.

마지막 필드 뒤에 공백이 존재하면 단순히 파일 내용을 화면에서 확인할 때는 차이를 발견하기 어려울 수 있습니다.

따라서 실제 문자열 길이를 검증하는 것이 좋습니다.

---

### 포맷 문자열 전체 분석

이번 예제에서는 다음 포맷을 사용하겠습니다.

```java
"%2d%-15s%-2d"
```

각 필드의 규칙은 다음과 같습니다.

| 순서 | 필드 | 포맷 | 설명 |
|---:|---|---|---|
| 1 | id | `%2d` | 최소 2칸, 오른쪽 정렬 |
| 2 | name | `%-15s` | 최소 15칸, 왼쪽 정렬 |
| 3 | age | `%-2d` | 최소 2칸, 왼쪽 정렬 |

Customer 객체가 다음과 같다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "홍길동",
        45
);
```

각 필드의 변환 결과는 다음과 같습니다.

```text
id
" 1"

name
"홍길동            "

age
"45"
```

최종적으로 세 문자열을 연결합니다.

```text
 1홍길동            45
```

최소 너비의 합은 다음과 같습니다.

```text
id   = 2
name = 15
age  = 2

합계 = 19
```

따라서 각 필드의 실제 값이 지정된 너비를 초과하지 않는다면 전체 문자열의 길이는 19자가 됩니다.

---

### 이름 필드의 너비를 14자에서 15자로 변경하는 이유

처음에는 다음과 같이 설정할 수도 있습니다.

```java
"%2d%-14s%-2d"
```

이 경우 이름 필드에 최소 14칸이 할당됩니다.

그런데 이름이 정확히 14자라면 이름 바로 뒤에 나이가 붙게 됩니다.

예를 들어 이름 필드와 나이 필드 사이에 항상 최소 한 칸의 공백이 있어야 한다면 14칸만 확보하는 것으로는 충분하지 않습니다.

이때 다음과 같이 변경할 수 있습니다.

```java
"%2d%-15s%-2d"
```

이름이 최대 14자라는 전제가 있다면 이름 뒤에 최소 한 칸의 공백이 남게 됩니다.

하지만 이름이 15자 이상이라면 공백이 반드시 생성되는 것은 아닙니다.

따라서 **이름 필드와 나이 필드 사이에 공백이 반드시 존재해야 한다면 이름의 최대 길이를 검증하거나 포맷 문자열에 명시적인 공백을 포함해야 합니다.**

예를 들어 다음처럼 작성할 수도 있습니다.

```java
"%2d%-14s %-2d"
```

이 포맷은 이름 필드와 나이 필드 사이에 공백 문자 하나를 명시적으로 삽입합니다.

다만 외부 시스템이 구분자 없이 정해진 위치만을 기준으로 데이터를 읽는 경우에는 이러한 공백도 파일 규격의 일부가 됩니다.

따라서 단순히 보기 좋게 만드는 것이 아니라 파일 인터페이스 규격을 기준으로 결정해야 합니다.

---

### 예제

이번에는 Spring Batch Job을 구성하여 Customer 객체를 고정 길이 형식의 파일로 저장하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구현합니다.

1. Customer 객체 세 개를 생성합니다.
2. ListItemReader를 이용하여 객체를 읽습니다.
3. Chunk Size를 10으로 설정합니다.
4. FlatFileItemWriter를 생성합니다.
5. formatted()를 이용하여 FormatterLineAggregator를 구성합니다.
6. 이름 필드의 최소 너비를 15자로 설정합니다.
7. Customer 객체를 `customer-fixed.txt`에 기록합니다.
8. 생성된 파일의 내용과 문자열 길이를 확인합니다.

예제는 Spring Boot 4.x와 Spring Batch 6.x를 기준으로 작성합니다.

---

#### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── Customer.java
     │       └── FixedWidthWriterConfig.java
     │
     └── resources
         └── application.properties

build
 └── output
     └── customer-fixed.txt
```

출력 파일은 `src/main/resources`가 아니라 `build/output`에 생성합니다.

`src/main/resources`는 일반적으로 애플리케이션에 포함할 정적 리소스를 보관하는 디렉터리입니다.

운영 환경에서는 JAR 내부의 Classpath 리소스에 파일을 직접 기록하기 어렵기 때문에 별도의 출력 디렉터리를 사용하는 것이 적절합니다.

---

#### 2. Gradle 설정

Spring Boot 4.x 프로젝트에서는 다음과 같이 의존성을 구성할 수 있습니다.

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.0.7'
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

이번 예제에서는 실제 Customer 데이터를 DB에서 조회하지 않습니다.

Customer 객체는 ListItemReader에서 생성합니다.

H2는 Spring Batch의 JobRepository 메타데이터를 관리하기 위해 사용합니다.

---

#### 3. Customer 클래스 생성

다음과 같이 Customer 클래스를 생성하겠습니다.

```java
package com.example.batch;

public class Customer {

    private Long id;

    private String name;

    private Integer age;

    public Customer() {
    }

    public Customer(
            Long id,
            String name,
            Integer age
    ) {
        this.id = id;
        this.name = name;
        this.age = age;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Integer getAge() {
        return age;
    }

    public void setAge(Integer age) {
        this.age = age;
    }

    @Override
    public String toString() {
        return "Customer{" +
                "id=" + id +
                ", name='" + name + '\'' +
                ", age=" + age +
                '}';
    }
}
```

이 클래스는 세 가지 필드를 가지고 있습니다.

| 필드 | 타입 | 역할 |
|---|---|---|
| id | Long | 고객 식별자 |
| name | String | 고객 이름 |
| age | Integer | 고객 나이 |

BeanWrapperFieldExtractor는 JavaBean 프로퍼티를 읽기 때문에 Getter가 필요합니다.

---

#### 4. ListItemReader 생성

이번에는 ListItemReader를 사용하여 세 개의 Customer 객체를 반환하겠습니다.

```java
@Bean
@StepScope
public ListItemReader<Customer> customerReader() {

    List<Customer> customers = List.of(
            new Customer(1L, "홍길동", 45),
            new Customer(2L, "김철수", 32),
            new Customer(3L, "이영희", 28)
    );

    return new ListItemReader<>(customers);
}
```

ListItemReader는 다음과 같이 동작합니다.

```text
read() → Customer 1

read() → Customer 2

read() → Customer 3

read() → null
```

마지막에는 null을 반환하여 입력이 종료되었음을 알립니다.

Reader가 반환하는 Customer 객체들은 Chunk에 저장됩니다.

---

#### 5. FlatFileItemWriter 생성

이제 핵심인 FlatFileItemWriter를 생성하겠습니다.

```java
@Bean
public FlatFileItemWriter<Customer> customerWriter()
        throws IOException {

    Files.createDirectories(
            Path.of("build/output")
    );

    return new FlatFileItemWriterBuilder<Customer>()
            .name("customerFixedWidthWriter")
            .resource(
                    new FileSystemResource(
                            "build/output/customer-fixed.txt"
                    )
            )
            .encoding("UTF-8")
            .shouldDeleteIfExists(true)
            .formatted()
            .format("%2d%-15s%-2d")
            .names(
                    "id",
                    "name",
                    "age"
            )
            .build();
}
```

앞서 살펴본 DelimitedLineAggregator 방식과 비교하면 다음 부분만 달라집니다.

**구분자 방식**

```java
.delimited()
.delimiter("\\")
.names(
        "id",
        "name",
        "age"
)
```

**포맷 방식**

```java
.formatted()
.format("%2d%-15s%-2d")
.names(
        "id",
        "name",
        "age"
)
```

구분자 방식에서는 `delimited()`를 사용합니다.

포맷 방식에서는 `formatted()`를 사용합니다.

그리고 구분자를 지정하는 대신 출력 포맷을 지정합니다.

나머지 Resource, Name, Encoding, 파일 생성 정책 등의 설정은 동일하게 사용할 수 있습니다.

---

#### 6. Writer API 상세 분석

이번 예제에서 중요한 설정을 하나씩 살펴보겠습니다.

**name()**

```java
.name("customerFixedWidthWriter")
```

Writer의 이름을 설정합니다.

Spring Batch는 이 이름을 ExecutionContext의 상태 정보 식별에 활용할 수 있습니다.

**resource()**

```java
.resource(
        new FileSystemResource(
                "build/output/customer-fixed.txt"
        )
)
```

출력 대상 파일을 지정합니다.

**formatted()**

```java
.formatted()
```

FormatterLineAggregator를 사용하는 포맷 기반 출력 방식을 선택합니다.

**format()**

```java
.format("%2d%-15s%-2d")
```

객체에서 추출한 필드 값을 어떤 형식의 문자열로 변환할지 지정합니다.

**names()**

```java
.names(
        "id",
        "name",
        "age"
)
```

Customer 객체에서 추출할 프로퍼티 이름을 설정합니다.

여기서 names()의 순서와 format()의 변환 순서가 일치해야 합니다.

| names() 순서 | 프로퍼티 | format() |
|---:|---|---|
| 1 | id | `%2d` |
| 2 | name | `%-15s` |
| 3 | age | `%-2d` |

만약 names()의 순서를 다음과 같이 변경한다면

```java
.names(
        "name",
        "id",
        "age"
)
```

첫 번째로 추출되는 값은 String이 됩니다.

하지만 포맷은 첫 번째 값에 `%d`를 적용하도록 설정되어 있습니다.

따라서 문자열을 정수 포맷으로 출력하려고 시도하면서 `IllegalFormatConversionException`이 발생할 수 있습니다.

**names()에 지정한 필드의 순서와 format()의 타입을 반드시 일치시켜야 합니다.**

---

#### 7. Job과 Step 전체 구성

이제 Reader와 Writer를 연결하는 Spring Batch Job을 작성하겠습니다.

```java
package com.example.batch;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.support.ListItemReader;

import org.springframework.batch.infrastructure.item.file.FlatFileItemWriter;
import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemWriterBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.FileSystemResource;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class FixedWidthWriterConfig {

    @Bean
    public Job customerExportJob(
            JobRepository jobRepository,
            Step customerExportStep
    ) {

        return new JobBuilder(
                "customerExportJob",
                jobRepository
        )
                .start(customerExportStep)
                .build();
    }

    @Bean
    public Step customerExportStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ListItemReader<Customer> customerReader,
            FlatFileItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder(
                "customerExportStep",
                jobRepository
        )
                .<Customer, Customer>chunk(10)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public ListItemReader<Customer> customerReader() {

        List<Customer> customers = List.of(
                new Customer(1L, "홍길동", 45),
                new Customer(2L, "김철수", 32),
                new Customer(3L, "이영희", 28)
        );

        return new ListItemReader<>(customers);
    }

    @Bean
    public FlatFileItemWriter<Customer> customerWriter()
            throws IOException {

        Files.createDirectories(
                Path.of("build/output")
        );

        return new FlatFileItemWriterBuilder<Customer>()
                .name("customerFixedWidthWriter")
                .resource(
                        new FileSystemResource(
                                "build/output/customer-fixed.txt"
                        )
                )
                .encoding("UTF-8")
                .shouldDeleteIfExists(true)
                .formatted()
                .format("%2d%-15s%-2d")
                .names(
                        "id",
                        "name",
                        "age"
                )
                .build();
    }
}
```

이번 예제의 Chunk Size는 10입니다.

```java
.<Customer, Customer>chunk(10)
```

하지만 Reader가 반환하는 객체는 세 개입니다.

따라서 Spring Batch는 세 개의 Customer 객체를 하나의 Chunk로 구성하여 Writer에 전달합니다.

```text
Chunk<Customer>

[Customer 1, Customer 2, Customer 3]

        │
        ▼

FlatFileItemWriter.write()
```

이후 FlatFileItemWriter가 각 Customer 객체를 문자열로 변환합니다.

---

#### 8. Spring Boot 설정

`application.properties` 파일을 작성하겠습니다.

```properties
spring.application.name=spring-batch-fixed-width-writer

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.batch.jdbc.initialize-schema=always

spring.batch.job.enabled=true
```

이번 예제에서는 H2를 Spring Batch의 메타데이터 저장소로 사용합니다.

Customer 객체는 ListItemReader에서 제공하므로 별도의 Customer 테이블은 필요하지 않습니다.

---

#### 9. Spring Boot 실행 클래스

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

이제 애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

Spring Boot가 시작되면 등록된 Job이 실행됩니다.

---

#### 10. 실행 결과

Job이 정상적으로 완료되면 다음 위치에 파일이 생성됩니다.

```text
build/output/customer-fixed.txt
```

파일 내용은 다음과 같습니다.

```text
 1홍길동            45
 2김철수            32
 3이영희            28
```

각 문자열은 다음 포맷에 따라 생성되었습니다.

```java
"%2d%-15s%-2d"
```

각 Customer의 필드 값과 포맷 결과를 비교하면 다음과 같습니다.

| Customer | id | name | age | 결과 |
|---|---:|---|---:|---|
| 1 | 1 | 홍길동 | 45 | 19자 문자열 |
| 2 | 2 | 김철수 | 32 | 19자 문자열 |
| 3 | 3 | 이영희 | 28 | 19자 문자열 |

현재 데이터에서는 모든 필드가 지정한 최소 너비를 초과하지 않습니다.

따라서 각 줄은 Java 문자열 길이를 기준으로 19자가 됩니다.

#### 파일 내용 확인

다음 명령으로 파일 내용을 확인할 수 있습니다.

```bash
cat build/output/customer-fixed.txt
```

하지만 고정 길이 파일에서는 공백도 중요한 데이터입니다.

따라서 단순히 cat 명령으로 확인하는 것보다 필드의 경계를 함께 표시하면 이해하기 쉽습니다.

다음 명령을 사용할 수 있습니다.

```bash
awk '{ print "[" $0 "]" }' build/output/customer-fixed.txt
```

출력은 다음과 같습니다.

```text
[ 1홍길동            45]
[ 2김철수            32]
[ 3이영희            28]
```

대괄호는 파일에 실제로 존재하는 문자가 아닙니다.

문자열의 시작과 끝을 쉽게 확인하기 위해 출력한 표시입니다.

---

### 구조

#### FormatterLineAggregator의 내부 처리 과정

이제 실제 FlatFileItemWriter가 데이터를 기록하는 과정을 살펴보겠습니다.

Step은 세 개의 Customer 객체를 FlatFileItemWriter에 전달합니다.

```text
Customer 1
Customer 2
Customer 3
```

FlatFileItemWriter는 각 Item을 LineAggregator에 전달합니다.

첫 번째 Customer를 기준으로 살펴보겠습니다.

**1. FlatFileItemWriter에서 aggregate() 호출**

```java
String line =
        lineAggregator.aggregate(customer);
```

여기서 LineAggregator는 FormatterLineAggregator입니다.

**2. ExtractorLineAggregator에서 필드 추출**

```java
Object[] fields =
        fieldExtractor.extract(customer);
```

FieldExtractor는 BeanWrapperFieldExtractor입니다.

**3. BeanWrapperFieldExtractor에서 프로퍼티 조회**

다음 설정에 따라 필드를 추출합니다.

```java
.names(
        "id",
        "name",
        "age"
)
```

추출된 배열은 다음과 같습니다.

```java
Object[] fields = {
        1L,
        "홍길동",
        45
};
```

**4. FormatterLineAggregator에서 doAggregate() 실행**

이후 필드 배열을 포맷 문자열에 적용합니다.

```java
String result = String.format(
        "%2d%-15s%-2d",
        fields
);
```

이 코드는 핵심 동작을 표현한 예시입니다.

**5. String 반환**

최종 문자열은 다음과 같습니다.

```text
 1홍길동            45
```

**6. FlatFileItemWriter에서 파일 기록**

완성된 문자열을 출력 파일에 기록합니다.

이러한 과정이 나머지 Customer 객체에도 반복됩니다.

전체 호출 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Writer as FlatFileItemWriter
    participant Aggregator as FormatterLineAggregator
    participant Extractor as BeanWrapperFieldExtractor
    participant Formatter as Java Formatter
    participant File as Output File

    Step->>Writer: write(Chunk<Customer>)

    loop Customer 객체마다 반복
        Writer->>Aggregator: aggregate(Customer)

        Aggregator->>Extractor: extract(Customer)

        Extractor-->>Aggregator: Object[]

        Aggregator->>Formatter: format(format, fields)

        Formatter-->>Aggregator: String

        Aggregator-->>Writer: 변환된 문자열
    end

    Writer->>File: 문자열 기록
```

여기서 중요한 것은 BeanWrapperFieldExtractor와 FormatterLineAggregator의 역할입니다.

BeanWrapperFieldExtractor는 객체에서 프로퍼티 값을 추출합니다.

FormatterLineAggregator는 추출한 값을 포맷 문자열에 적용합니다.

FlatFileItemWriter는 변환된 문자열을 실제 파일에 기록합니다.

---

### FormatterLineAggregator를 직접 생성하는 방법

앞에서는 FlatFileItemWriterBuilder의 formatted()를 이용했습니다.

```java
.formatted()
.format("%2d%-15s%-2d")
.names(
        "id",
        "name",
        "age"
)
```

이 방식은 내부적으로 FieldExtractor와 FormatterLineAggregator를 구성합니다.

하지만 직접 객체를 생성할 수도 있습니다.

#### BeanWrapperFieldExtractor 생성

```java
BeanWrapperFieldExtractor<Customer> extractor =
        new BeanWrapperFieldExtractor<>();

extractor.setNames(
        new String[]{
                "id",
                "name",
                "age"
        }
);

extractor.afterPropertiesSet();
```

#### FormatterLineAggregator 생성

Spring Batch 6.x에서는 포맷 문자열을 생성자에 전달하는 방식을 사용할 수 있습니다.

```java
FormatterLineAggregator<Customer> aggregator =
        new FormatterLineAggregator<>(
                "%2d%-15s%-2d"
        );

aggregator.setFieldExtractor(extractor);
```

이후 FlatFileItemWriter에 전달합니다.

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerFixedWidthWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer-fixed.txt"
                )
        )
        .lineAggregator(aggregator)
        .build();
```

두 방식의 차이는 다음과 같습니다.

| 구분 | formatted() 사용 | 직접 생성 |
|---|---|---|
| FieldExtractor | Builder가 구성 | 직접 구성 |
| FormatterLineAggregator | Builder가 구성 | 직접 구성 |
| 포맷 설정 | format() | 생성자 또는 setFormat() |
| 필드 설정 | names() | setNames() |
| 코드 길이 | 짧음 | 상대적으로 김 |
| 커스터마이징 | Builder API 범위 | 세부 설정 가능 |

간단한 고정 길이 파일은 Builder API를 사용하는 것이 편리합니다.

반면 필드별 변환 로직이 복잡하거나 별도의 FieldExtractor가 필요하다면 직접 구성하는 방법을 사용할 수 있습니다.

---

### minimumLength()와 maximumLength()

FormatterLineAggregator는 생성한 문자열 전체의 길이를 검증할 수 있는 기능을 제공합니다.

대표적인 설정은 다음과 같습니다.

| API | 역할 |
|---|---|
| minimumLength() | 전체 문자열의 최소 길이 검증 |
| maximumLength() | 전체 문자열의 최대 길이 검증 |

이번 예제의 포맷은 다음과 같습니다.

```java
"%2d%-15s%-2d"
```

각 필드가 지정한 너비를 초과하지 않는다면 전체 길이는 19자입니다.

따라서 다음과 같이 검증 조건을 추가할 수 있습니다.

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerFixedWidthWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer-fixed.txt"
                )
        )
        .formatted()
        .format("%2d%-15s%-2d")
        .minimumLength(19)
        .maximumLength(19)
        .names(
                "id",
                "name",
                "age"
        )
        .build();
```

이 설정은 최종 문자열의 길이가 정확히 19자인지 확인하는 데 사용할 수 있습니다.

#### maximumLength()의 동작

예를 들어 이름이 너무 길어서 최종 문자열이 19자를 초과했다고 가정하겠습니다.

```text
결과 문자열 길이 = 23
```

그런데 maximumLength가 다음과 같이 설정되어 있습니다.

```java
.maximumLength(19)
```

이 경우 길이 검증에 실패하여 예외가 발생합니다.

중요한 점은 **maximumLength()가 문자열을 자동으로 잘라 주는 기능이 아니라는 사실**입니다.

너무 긴 문자열을 잘라내는 대신 허용된 길이를 초과했음을 감지합니다.

따라서 잘못된 길이의 파일이 생성되는 것을 방지하는 데 도움이 됩니다.

#### minimumLength()의 동작

반대로 문자열 길이가 최소 길이보다 짧다면 검증에 실패할 수 있습니다.

```java
.minimumLength(19)
```

이 설정 역시 문자열에 공백을 자동으로 추가하여 19자로 만드는 기능이 아닙니다.

최종 문자열이 지정한 최소 길이를 만족하는지 확인하는 기능입니다.

공백을 추가하는 작업은 포맷 문자열의 width 설정에서 수행합니다.

---

### FormatterLineAggregator 단위 테스트

이제 FormatterLineAggregator를 직접 테스트하여 문자열 변환 결과를 검증하겠습니다.

이번에는 다음 세 가지를 확인합니다.

1. 객체의 필드가 지정한 순서로 추출되는가?
2. FormatterLineAggregator가 포맷을 올바르게 적용하는가?
3. 최종 문자열의 길이가 19자인가?

#### 테스트 코드

```java
package com.example.batch;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.file.transform.BeanWrapperFieldExtractor;
import org.springframework.batch.infrastructure.item.file.transform.FormatterLineAggregator;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FormatterLineAggregatorTest {

    @Test
    void Customer_객체를_고정_길이_문자열로_변환한다()
            throws Exception {

        Customer customer = new Customer(
                1L,
                "홍길동",
                45
        );

        BeanWrapperFieldExtractor<Customer> extractor =
                new BeanWrapperFieldExtractor<>();

        extractor.setNames(
                new String[]{
                        "id",
                        "name",
                        "age"
                }
        );

        extractor.afterPropertiesSet();

        FormatterLineAggregator<Customer> aggregator =
                new FormatterLineAggregator<>(
                        "%2d%-15s%-2d"
                );

        aggregator.setFieldExtractor(extractor);

        aggregator.setMinimumLength(19);
        aggregator.setMaximumLength(19);

        String result =
                aggregator.aggregate(customer);

        String expected =
                " 1홍길동" + " ".repeat(12) + "45";

        assertEquals(expected, result);

        assertEquals(19, result.length());

        assertEquals(
                25,
                result.getBytes(
                        StandardCharsets.UTF_8
                ).length
        );
    }
}
```

여기서 마지막 두 검증이 중요합니다.

```java
assertEquals(19, result.length());
```

Java 문자열의 길이는 19입니다.

하지만 UTF-8로 인코딩한 바이트 길이는 다음과 같습니다.

```java
assertEquals(
        25,
        result.getBytes(
                StandardCharsets.UTF_8
        ).length
);
```

결과는 25바이트입니다.

이 차이가 발생하는 이유를 살펴보겠습니다.

---

### 실무에서의 활용

#### 1. 고정 길이와 최소 너비는 서로 다른 개념이다

FormatterLineAggregator에서 사용하는 `%15s`는 최소 15칸을 의미합니다.

문자열이 15자보다 짧으면 공백을 추가합니다.

하지만 문자열이 15자보다 길면 문자열을 자동으로 잘라내지 않습니다.

예를 들어 다음과 같은 값을 전달했다고 가정하겠습니다.

```java
String name = "abcdefghijklmnop";
```

이 문자열의 길이는 16입니다.

그런데 포맷은 다음과 같습니다.

```java
"%-15s"
```

이 경우 결과는 16자입니다.

```text
abcdefghijklmnop
```

따라서 엄격하게 15자의 필드만 허용해야 한다면 입력값의 길이를 검증해야 합니다.

또는 문자열 precision을 사용해 최대 출력 길이를 제한할 수 있지만, 데이터가 잘리는 방식이므로 원본 손실을 허용하는 규격인지 먼저 확인해야 합니다.

---

#### 2. 한글은 문자 수와 바이트 수가 다르다

고정 길이 파일에서 가장 주의해야 하는 부분입니다.

이번 예제의 이름은 다음과 같습니다.

```text
홍길동
```

Java 문자열에서 길이를 확인하면 다음과 같습니다.

```java
String name = "홍길동";

System.out.println(name.length());
```

결과는 다음과 같습니다.

```text
3
```

하지만 UTF-8 바이트 길이를 확인하면 다음과 같습니다.

```java
byte[] bytes =
        name.getBytes(
                StandardCharsets.UTF_8
        );

System.out.println(bytes.length);
```

결과는 다음과 같습니다.

```text
9
```

이번 문자열의 경우 한글 한 글자가 UTF-8에서 3바이트로 인코딩되기 때문입니다.

따라서 다음과 같이 구분해야 합니다.

| 구분 | 길이 |
|---|---:|
| Java 문자열 길이 | 3 |
| UTF-8 바이트 길이 | 9 |

이러한 차이는 전체 레코드에도 적용됩니다.

이번 예제의 출력은 다음과 같습니다.

```text
 1홍길동            45
```

이 문자열은 Java 문자열 기준으로 19자입니다.

하지만 UTF-8로 인코딩하면 25바이트입니다.

| 구분 | 길이 |
|---|---:|
| Java 문자열 | 19 |
| UTF-8 바이트 | 25 |

따라서 외부 시스템이 19바이트의 고정 길이 레코드를 요구한다면 현재 포맷은 해당 규격을 만족하지 않습니다.

**FormatterLineAggregator의 width는 바이트 길이를 직접 제어하는 기능이 아닙니다.**

바이트 단위 고정 길이가 필요하다면 인코딩과 필드별 바이트 길이를 고려하는 별도의 변환 로직이 필요합니다.

---

#### 3. 고정 길이 파일에서는 인코딩이 중요하다

이번 예제에서는 UTF-8을 사용했습니다.

```java
.encoding("UTF-8")
```

하지만 일부 외부 시스템은 다른 문자 인코딩을 사용합니다.

예를 들어 다음과 같습니다.

| 인코딩 | 특징 |
|---|---|
| UTF-8 | 다국어 지원 |
| EUC-KR | 기존 한글 시스템에서 사용 |
| MS949 | 일부 국내 레거시 시스템에서 사용 |
| ISO-8859-1 | 서유럽 언어 기반 인코딩 |

같은 문자열이라도 인코딩에 따라 바이트 길이가 달라질 수 있습니다.

따라서 고정 길이 파일을 생성할 때는 다음 두 가지를 반드시 확인해야 합니다.

첫 번째는 파일의 각 필드를 문자 단위로 정의하는지, 바이트 단위로 정의하는지입니다.

두 번째는 실제 파일의 문자 인코딩입니다.

이 두 가지가 명확해야 외부 시스템과 동일한 규격의 파일을 생성할 수 있습니다.

---

#### 4. 포맷에 지정한 타입과 실제 객체의 타입이 일치해야 한다

이번 예제에서는 다음 포맷을 사용합니다.

```java
"%2d%-15s%-2d"
```

각 필드의 실제 타입은 다음과 같습니다.

| 필드 | Java 타입 | 포맷 |
|---|---|---|
| id | Long | `%d` |
| name | String | `%s` |
| age | Integer | `%d` |

Long과 Integer는 정수 포맷인 `%d`를 사용할 수 있습니다.

String은 문자열 포맷인 `%s`를 사용할 수 있습니다.

하지만 타입이 맞지 않는 포맷을 지정하면 예외가 발생할 수 있습니다.

예를 들어 다음과 같은 코드는 문제가 됩니다.

```java
String.format(
        "%d",
        "홍길동"
);
```

문자열을 정수 포맷으로 출력하려고 했기 때문입니다.

따라서 FieldExtractor에서 추출하는 필드 순서와 FormatterLineAggregator의 포맷 타입을 정확하게 일치시켜야 합니다.

---

#### 5. 숫자 필드는 0으로 채우는 방식을 고려할 수 있다

고정 길이 파일에서는 숫자 앞의 빈자리를 공백 대신 0으로 채워야 하는 경우가 있습니다.

예를 들어 고객 ID를 5자리로 출력해야 한다고 가정하겠습니다.

다음과 같은 포맷을 사용할 수 있습니다.

```java
"%05d"
```

결과는 다음과 같습니다.

| 값 | 결과 |
|---:|---|
| 1 | `00001` |
| 12 | `00012` |
| 123 | `00123` |
| 1234 | `01234` |
| 12345 | `12345` |

이처럼 `%05d`를 사용하면 최소 5칸을 확보하고 숫자 앞의 빈자리를 0으로 채울 수 있습니다.

하지만 숫자가 5자리보다 길면 자동으로 잘리지 않습니다.

따라서 숫자의 최대 자릿수도 검증해야 합니다.

---

#### 6. 이름 필드가 너무 길면 전체 레코드 길이가 증가할 수 있다

다음 포맷을 사용한다고 가정하겠습니다.

```java
"%-15s"
```

이름이 3자라면 공백을 추가하여 15자로 출력합니다.

하지만 이름이 20자라면 결과도 20자입니다.

따라서 고정 길이 파일을 생성하려면 다음과 같은 정책을 고려할 수 있습니다.

| 정책 | 설명 |
|---|---|
| 오류 처리 | 최대 길이를 초과하면 배치 실패 |
| 사전 검증 | ItemProcessor에서 길이 검증 |
| 잘라내기 | 허용된 길이까지만 출력 |
| 별도 파일 | 규격을 초과한 데이터 분리 |
| 변환 규칙 | 이름 축약 등 명시된 비즈니스 규칙 적용 |

고객 이름이나 주소처럼 중요한 데이터는 무조건 잘라내기보다 검증 후 오류로 처리하는 것이 더 안전할 수 있습니다.

---

#### 7. minimumLength()와 maximumLength()로 레코드 길이를 검증하자

엄격한 문자 길이 규격을 가진 파일을 생성한다면 전체 문자열 길이를 검증하는 것이 좋습니다.

예를 들어 이번 예제에서는 다음과 같이 설정할 수 있습니다.

```java
.formatted()
.format("%2d%-15s%-2d")
.minimumLength(19)
.maximumLength(19)
.names(
        "id",
        "name",
        "age"
)
```

이 설정은 최종 문자열 길이가 19자인지 검증합니다.

다만 검증 대상은 Java 문자열의 길이입니다.

따라서 바이트 단위 길이 검증까지 필요한 경우에는 별도의 로직을 추가해야 합니다.

---

#### 8. append(true)를 사용할 때 중복 기록에 주의해야 한다

FlatFileItemWriter는 기존 파일 뒤에 내용을 추가하는 기능을 제공합니다.

```java
.append(true)
```

예를 들어 기존 파일이 다음과 같다고 가정하겠습니다.

```text
 1홍길동            45
 2김철수            32
 3이영희            28
```

동일한 데이터를 다시 기록하면 다음과 같이 중복될 수 있습니다.

```text
 1홍길동            45
 2김철수            32
 3이영희            28
 1홍길동            45
 2김철수            32
 3이영희            28
```

따라서 append(true)를 사용할 때는 중복 데이터 발생 가능성을 고려해야 합니다.

특히 **append(true)는 배치 재시작 기능이 아니라 기존 파일에 내용을 추가하는 기능**이라는 점을 구분해야 합니다.

Spring Batch의 재시작은 ExecutionContext에 저장된 마지막 정상 처리 상태를 이용합니다.

---

#### 9. 고정 길이 파일의 컬럼 순서는 반드시 유지되어야 한다

이번 예제에서는 다음과 같이 필드를 추출합니다.

```java
.names(
        "id",
        "name",
        "age"
)
```

이 순서는 포맷 문자열과 연결됩니다.

```java
.format("%2d%-15s%-2d")
```

따라서 첫 번째 값은 숫자, 두 번째 값은 문자열, 세 번째 값은 숫자여야 합니다.

외부 시스템에서 정해진 위치로 데이터를 읽는다면 컬럼 순서가 달라지는 것은 파일 규격 변경을 의미합니다.

따라서 출력 컬럼을 변경할 때는 단순히 names()만 수정하지 말고 해당 파일을 사용하는 시스템의 인터페이스 규격도 함께 검토해야 합니다.

---

#### 10. 파일 출력 결과를 자동화 테스트로 검증하자

고정 길이 파일은 육안으로 확인하기 어렵습니다.

특히 공백이 중요한 데이터이기 때문에 다음과 같은 검증이 필요합니다.

```java
assertEquals(19, result.length());
```

문자열의 전체 길이를 확인합니다.

```java
assertEquals(
        " 1홍길동" + " ".repeat(12) + "45",
        result
);
```

필드의 위치와 공백 개수를 확인합니다.

```java
assertEquals(
        25,
        result.getBytes(
                StandardCharsets.UTF_8
        ).length
);
```

실제 UTF-8 바이트 길이를 확인합니다.

이러한 테스트를 작성하면 포맷이 변경되거나 데이터 타입이 변경될 때 발생할 수 있는 문제를 사전에 발견할 수 있습니다.

---

#### 11. 파일 생성과 외부 전달을 분리하자

고정 길이 파일은 외부 시스템 연동에 사용되는 경우가 많습니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
Spring Batch
    │
    ▼
고정 길이 파일 생성
    │
    ▼
외부 시스템 파일 수신
```

그런데 Spring Batch가 파일을 생성하는 도중 외부 시스템이 해당 파일을 읽는다면 일부 데이터만 전달될 수 있습니다.

따라서 다음과 같이 처리 단계를 분리하는 것이 좋습니다.

```mermaid
flowchart TD
    A["Spring Batch 실행"] --> B["임시 파일 생성"]

    B --> C["데이터 기록"]

    C --> D["파일 길이 및 건수 검증"]

    D --> E{"정상 생성 여부"}

    E -->|"성공"| F["최종 파일명으로 변경"]

    E -->|"실패"| G["오류 처리"]

    F --> H["외부 시스템 전달"]
```

이러한 구조를 사용하면 파일이 완성되기 전에 다른 시스템에서 읽는 문제를 줄일 수 있습니다.

---

#### 12. 대용량 파일에서는 메모리와 디스크 I/O를 함께 고려하자

FlatFileItemWriter는 Chunk에 포함된 데이터를 문자열로 변환하여 파일에 기록합니다.

따라서 전체 처리 성능은 다음 요소에 영향을 받습니다.

| 요소 | 영향 |
|---|---|
| Chunk Size | Writer 호출 및 트랜잭션 처리 단위 |
| FieldExtractor | 객체 프로퍼티 추출 비용 |
| FormatterLineAggregator | 문자열 포맷 변환 비용 |
| 문자열 크기 | 메모리 및 파일 크기 |
| 인코딩 | 문자열을 바이트로 변환하는 비용 |
| 디스크 성능 | 파일 기록 속도 |
| 파일 동기화 | 내구성 및 I/O 성능 |

예를 들어 수백만 건의 데이터를 고정 길이 파일로 생성한다면 문자열 변환 비용도 무시할 수 없습니다.

특히 복잡한 객체의 프로퍼티를 추출하거나 여러 문자열 변환 작업이 수행되는 경우에는 CPU 사용량이 증가할 수 있습니다.

따라서 대량 데이터 처리에서는 단순히 Chunk Size를 변경하기보다 실제 병목을 측정하는 것이 좋습니다.

---

### DelimitedLineAggregator와 FormatterLineAggregator 비교

지금까지 살펴본 두 구현체를 정리하겠습니다.

| 구분 | DelimitedLineAggregator | FormatterLineAggregator |
|---|---|---|
| 출력 방식 | 구분자 기반 | 포맷 기반 |
| 주요 설정 | delimiter | format |
| 필드 추출 | FieldExtractor | FieldExtractor |
| 객체 변환 | 객체 → 배열 → 문자열 | 객체 → 배열 → 포맷 문자열 |
| 필드 구분 | 쉼표, 파이프, 탭 등 | 지정한 너비와 위치 |
| 출력 예시 | `1,홍길동,45` | ` 1홍길동            45` |
| 대표 활용 | CSV, TSV | 고정 길이 TXT |
| 주요 주의사항 | 데이터에 구분자가 포함되는 문제 | 길이 초과 및 인코딩 문제 |

두 구현체 모두 ExtractorLineAggregator를 상속합니다.

따라서 FieldExtractor를 통한 객체 필드 추출 과정은 동일합니다.

최종 문자열을 생성하는 방식만 다릅니다.

**DelimitedLineAggregator는 구분자를 통해 필드를 구별하고, FormatterLineAggregator는 필드의 위치와 너비를 통해 데이터를 구별합니다.**

---

### 전체 구조

지금까지 살펴본 FormatterLineAggregator의 동작 구조를 하나로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ListItemReader"]

    C --> D["Customer 객체"]

    D --> E["Chunk<Customer>"]

    E --> F["FlatFileItemWriter"]

    F --> G["FormatterLineAggregator"]

    G --> H["ExtractorLineAggregator.aggregate()"]

    H --> I["BeanWrapperFieldExtractor"]

    I --> J["extract(Customer)"]

    J --> K["Object 배열"]

    K --> L["FormatterLineAggregator.doAggregate()"]

    L --> M["Java Formatter"]

    M --> N["포맷 문자열 적용"]

    N --> O["전체 문자열 길이 검증"]

    O --> P["String 반환"]

    P --> Q["FlatFileItemWriter 파일 기록"]

    Q --> R["customer-fixed.txt"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| ListItemReader | Customer 객체를 하나씩 반환 |
| Chunk | 읽은 객체를 처리 단위로 구성 |
| FlatFileItemWriter | 객체를 문자열로 변환하여 파일에 기록 |
| ExtractorLineAggregator | 필드 추출 및 변환 흐름 관리 |
| BeanWrapperFieldExtractor | Customer 프로퍼티 값 추출 |
| Object[] | 추출된 필드 값 보관 |
| FormatterLineAggregator | 지정한 포맷으로 문자열 생성 |
| Java Formatter | 정렬, 너비, 타입 변환 수행 |
| minimumLength | 최종 문자열 최소 길이 검증 |
| maximumLength | 최종 문자열 최대 길이 검증 |
| Resource | 출력 파일 위치 지정 |

여기서 중요한 점은 문자열 변환 과정과 파일 기록 과정이 분리되어 있다는 것입니다.

BeanWrapperFieldExtractor는 객체의 필드를 추출합니다.

FormatterLineAggregator는 추출한 필드에 포맷을 적용합니다.

FlatFileItemWriter는 완성된 문자열을 출력 파일에 기록합니다.

---

### 정리

Spring Batch의 `FormatterLineAggregator`는 Java 객체의 필드 값을 지정한 포맷에 따라 하나의 문자열로 변환하는 LineAggregator 구현체입니다.

FormatterLineAggregator는 ExtractorLineAggregator를 상속하며 FieldExtractor를 통해 객체의 프로퍼티 값을 추출합니다.

이후 추출된 값을 Object 배열로 전달받아 Java Formatter 문법에 따라 문자열로 변환합니다.

주요 포맷 문법은 다음과 같습니다.

| 포맷 | 설명 |
|---|---|
| `%d` | 정수 |
| `%s` | 문자열 |
| `%2d` | 최소 2칸, 오른쪽 정렬 |
| `%-15s` | 최소 15칸, 왼쪽 정렬 |
| `%05d` | 최소 5칸, 0으로 채움 |
| `%.2f` | 소수점 2자리 |

예를 들어 다음과 같은 Customer 객체가 있다고 가정하겠습니다.

```text
Customer {
    id = 1,
    name = "홍길동",
    age = 45
}
```

FormatterLineAggregator에 다음 포맷을 지정합니다.

```java
"%2d%-15s%-2d"
```

그러면 다음과 같은 문자열을 생성할 수 있습니다.

```text
 1홍길동            45
```

최종적으로 FlatFileItemWriter가 해당 문자열을 파일에 기록합니다.

Spring Batch에서는 `FlatFileItemWriterBuilder`의 formatted(), format(), names() API를 이용하여 FormatterLineAggregator와 BeanWrapperFieldExtractor를 간편하게 구성할 수 있습니다.

또한 minimumLength()와 maximumLength()를 사용하면 최종 문자열의 길이를 검증할 수 있습니다.

하지만 포맷 문자열에 지정한 width는 기본적으로 최소 출력 너비입니다.

따라서 값이 지정한 너비를 초과하면 문자열 길이가 증가할 수 있습니다.

또한 한글처럼 여러 바이트로 인코딩되는 문자가 포함된 경우에는 Java 문자열 길이와 실제 파일의 바이트 길이가 다를 수 있습니다.

따라서 운영 환경에서 고정 길이 파일을 생성한다면 **필드 순서, 포맷 타입, 문자 길이, 바이트 길이, 문자 인코딩, 파일 생성 정책, 재시작 안정성까지 함께 고려해야 합니다.**

#### 한 줄 요약

**FormatterLineAggregator는 BeanWrapperFieldExtractor를 통해 Java 객체의 필드 값을 추출하고, Java Formatter 문법에 따라 각 필드의 너비와 정렬 방식을 적용하여 하나의 문자열로 변환하는 Spring Batch의 LineAggregator 구현체로, 고정 길이 파일 생성 시 문자 길이와 바이트 길이의 차이를 반드시 고려해야 합니다.**

## XML StaxEventItemWriter


### Spring Batch StaxEventItemWriter의 개념과 내부 구조 및 XML 파일 생성 방법

Spring Batch는 다양한 데이터 소스에서 데이터를 읽어 Java 객체로 변환하는 `ItemReader`와, Java 객체를 전달받아 외부 저장소에 기록하는 `ItemWriter`를 제공합니다.

앞서 살펴본 `FlatFileItemWriter`는 Java 객체를 CSV나 고정 길이 형식의 텍스트 파일로 변환하는 역할을 담당했습니다.

반면 `StaxEventItemWriter`는 Java 객체를 XML 문서로 변환하여 파일에 기록하는 구현체입니다.

예를 들어 데이터베이스에 다음과 같은 Customer 데이터가 존재한다고 가정하겠습니다.

| ID | FIRST_NAME | LAST_NAME | BIRTH_DATE |
|---:|---|---|---|
| 1 | Alice | Kim | 1990-01-01 |
| 2 | Andrew | Lee | 1992-05-10 |
| 3 | Amy | Park | 1995-09-20 |

Spring Batch는 `JdbcPagingItemReader`를 이용하여 이러한 데이터를 Customer 객체로 변환할 수 있습니다.

```java
Customer customer = new Customer(
        1L,
        "Alice",
        "Kim",
        LocalDate.of(1990, 1, 1)
);
```

이 객체를 XML 파일로 출력하려면 다음과 같은 구조로 변환해야 합니다.

```xml
<customer>
    <id>1</id>
    <firstName>Alice</firstName>
    <lastName>Kim</lastName>
    <birthDate>1990-01-01</birthDate>
</customer>
```

여러 Customer 객체가 존재한다면 각각의 객체를 XML 요소로 변환하고, 하나의 XML 문서로 구성해야 합니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<customers>
    <customer>
        <id>1</id>
        <firstName>Alice</firstName>
        <lastName>Kim</lastName>
        <birthDate>1990-01-01</birthDate>
    </customer>
    <customer>
        <id>2</id>
        <firstName>Andrew</firstName>
        <lastName>Lee</lastName>
        <birthDate>1992-05-10</birthDate>
    </customer>
</customers>
```

이러한 변환을 개발자가 직접 구현할 수도 있습니다.

하지만 XML 태그 생성, 객체 필드 매핑, 특수 문자 처리, 문서 구조 관리, 파일 기록 등을 모두 직접 구현하려면 상당한 코드가 필요합니다.

Spring Batch는 이러한 작업을 단순화하기 위해 `StaxEventItemWriter`를 제공합니다.

전체적인 처리 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["Database"] --> B["JdbcPagingItemReader"]

    B --> C["Customer 객체"]

    C --> D["Chunk"]

    D --> E["StaxEventItemWriter"]

    E --> F["Marshaller"]

    F --> G["객체를 XML로 직렬화"]

    G --> H["XMLEventWriter"]

    H --> I["customer.xml"]
```

이번에는 StaxEventItemWriter의 기본 개념부터 내부 구조, 주요 API, XStreamMarshaller 설정, 실제 XML 파일 생성까지 살펴보겠습니다.

---

### 개념

#### StaxEventItemWriter란?

`StaxEventItemWriter<T>`는 Java 객체를 XML로 직렬화하고, StAX API를 이용하여 XML 문서에 기록하는 Spring Batch의 ItemWriter 구현체입니다.

StAX는 **Streaming API for XML**의 약자입니다.

XML 문서를 이벤트 기반으로 읽거나 쓸 수 있도록 제공하는 Java API입니다.

StaxEventItemWriter는 Spring의 OXM(Object-XML Mapping) 기능을 활용하여 객체를 XML로 변환합니다.

이때 실제 객체와 XML 사이의 변환은 `Marshaller`가 담당합니다.

StaxEventItemWriter의 핵심 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| `StaxEventItemWriter` | XML 파일에 Item을 기록 |
| `Resource` | XML 출력 파일 지정 |
| `Marshaller` | Java 객체를 XML로 직렬화 |
| `XStreamMarshaller` | XStream 기반 객체·XML 매핑 |
| `XMLEventWriter` | XML 이벤트를 실제 출력 스트림에 기록 |
| `rootTagName` | XML 문서 전체의 최상위 태그 이름 |
| `overwriteOutput` | 기존 출력 파일 덮어쓰기 여부 |
| `headerCallback` | XML 문서의 추가 Header 요소 기록 |
| `footerCallback` | XML 문서의 추가 Footer 요소 기록 |
| `ExecutionContext` | XML 출력 상태 및 재시작 정보 관리 |

여기서 가장 중요한 요소는 다음 세 가지입니다.

**Resource, Marshaller, rootTagName**

Resource는 XML을 어디에 기록할지 결정합니다.

Marshaller는 객체를 어떤 XML 구조로 변환할지 결정합니다.

rootTagName은 여러 Item을 하나의 XML 문서로 감싸는 최상위 요소의 이름을 결정합니다.

---

### StaxEventItemReader와 StaxEventItemWriter의 관계

앞서 살펴본 `StaxEventItemReader`는 XML을 Java 객체로 변환했습니다.

반면 `StaxEventItemWriter`는 Java 객체를 XML로 변환합니다.

두 구현체는 서로 반대 방향으로 동작합니다.

#### StaxEventItemReader

```text
XML 문서
    │
    ▼
XML Fragment
    │
    ▼
Unmarshaller
    │
    ▼
Customer 객체
```

#### StaxEventItemWriter

```text
Customer 객체
    │
    ▼
Marshaller
    │
    ▼
XML Fragment
    │
    ▼
XML 문서
```

두 구현체의 차이를 정리하면 다음과 같습니다.

| 구분 | StaxEventItemReader | StaxEventItemWriter |
|---|---|---|
| 처리 방향 | XML → 객체 | 객체 → XML |
| 주요 역할 | XML 읽기 | XML 쓰기 |
| 변환 과정 | Unmarshalling | Marshalling |
| 핵심 인터페이스 | Unmarshaller | Marshaller |
| 대표 구현체 | XStreamMarshaller | XStreamMarshaller |
| 데이터 처리 단위 | XML Fragment | XML Fragment |
| 주요 설정 | fragmentRootElementName | rootTagName |
| 파일 관리 | 입력 Resource | 출력 Resource |
| 핵심 메서드 | read() | write() |

여기서 주목할 점은 `XStreamMarshaller`입니다.

XStreamMarshaller는 Marshaller와 Unmarshaller 기능을 함께 제공합니다.

따라서 동일한 객체 매핑 설정을 XML 읽기와 쓰기에 활용할 수 있습니다.

하지만 XML을 읽는 과정과 XML을 쓰는 과정에서 사용하는 메서드와 실행 흐름은 다릅니다.

---

### Marshalling과 Unmarshalling

XML 처리에서 가장 중요한 개념은 Marshalling과 Unmarshalling입니다.

#### Marshalling

Marshalling은 Java 객체를 XML로 직렬화하는 과정입니다.

예를 들어 다음과 같은 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "Alice",
        "Kim",
        LocalDate.of(1990, 1, 1)
);
```

Marshaller는 이 객체를 다음과 같은 XML로 변환할 수 있습니다.

```xml
<customer>
    <id>1</id>
    <firstName>Alice</firstName>
    <lastName>Kim</lastName>
    <birthDate>1990-01-01</birthDate>
</customer>
```

이 과정을 Marshalling이라고 합니다.

```mermaid
flowchart LR
    A["Java Object"] --> B["Marshaller"]

    B --> C["XML"]
```

#### Unmarshalling

반대로 XML을 Java 객체로 변환하는 과정을 Unmarshalling이라고 합니다.

```mermaid
flowchart LR
    A["XML"] --> B["Unmarshaller"]

    B --> C["Java Object"]
```

두 개념의 차이를 정리하면 다음과 같습니다.

| 구분 | Marshalling | Unmarshalling |
|---|---|---|
| 입력 | Java 객체 | XML |
| 출력 | XML | Java 객체 |
| 주요 목적 | 직렬화 | 역직렬화 |
| 사용 위치 | ItemWriter | ItemReader |

Spring Batch의 StaxEventItemWriter는 Marshalling 과정에 해당합니다.

---

### XML Fragment란?

StaxEventItemWriter를 이해하려면 XML Fragment 개념이 필요합니다.

XML Fragment는 하나의 XML 문서에서 독립적으로 처리할 수 있는 XML 요소 단위를 의미합니다.

예를 들어 다음과 같은 XML 문서가 있다고 가정하겠습니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<customers>
    <customer>
        <id>1</id>
        <firstName>Alice</firstName>
    </customer>
    <customer>
        <id>2</id>
        <firstName>Andrew</firstName>
    </customer>
</customers>
```

이 문서에서 각각의 `<customer>` 요소는 하나의 Fragment가 됩니다.

첫 번째 Fragment는 다음과 같습니다.

```xml
<customer>
    <id>1</id>
    <firstName>Alice</firstName>
</customer>
```

두 번째 Fragment는 다음과 같습니다.

```xml
<customer>
    <id>2</id>
    <firstName>Andrew</firstName>
</customer>
```

StaxEventItemWriter는 하나의 Item을 하나의 XML Fragment로 변환하는 방식으로 동작합니다.

```text
Customer 1
    │
    ▼
<customer>...</customer>

Customer 2
    │
    ▼
<customer>...</customer>

Customer 3
    │
    ▼
<customer>...</customer>
```

이렇게 생성한 여러 Fragment를 하나의 최상위 요소 안에 기록합니다.

```xml
<customers>
    <customer>...</customer>
    <customer>...</customer>
    <customer>...</customer>
</customers>
```

이러한 방식으로 여러 Java 객체를 하나의 XML 문서로 만들 수 있습니다.

---

### rootTagName의 정확한 역할

`rootTagName()`은 StaxEventItemWriter에서 중요한 설정입니다.

```java
.rootTagName("customers")
```

이 설정은 **XML 문서 전체를 감싸는 최상위 요소의 이름**을 지정합니다.

따라서 다음과 같은 XML이 만들어집니다.

```xml
<customers>
    ...
</customers>
```

반면 각각의 Customer 객체를 나타내는 `<customer>` 요소의 이름은 Marshaller의 객체 매핑 설정으로 결정됩니다.

예를 들어 XStreamMarshaller에서 다음과 같이 설정할 수 있습니다.

```java
marshaller.setAliases(
        Map.of(
                "customer",
                Customer.class
        )
);
```

이 설정은 Customer 객체를 `<customer>`라는 XML 요소로 직렬화하도록 지정합니다.

두 설정을 함께 사용하면 다음과 같은 구조가 됩니다.

```xml
<customers>
    <customer>
        <id>1</id>
        <firstName>Alice</firstName>
    </customer>
    <customer>
        <id>2</id>
        <firstName>Andrew</firstName>
    </customer>
</customers>
```

각 설정을 비교하면 다음과 같습니다.

| 설정 | 역할 | XML 요소 |
|---|---|---|
| `rootTagName("customers")` | 문서 전체의 최상위 요소 | `<customers>` |
| `setAliases(Map.of("customer", Customer.class))` | Customer 객체의 요소 이름 | `<customer>` |
| Customer의 `id` 필드 | 객체의 속성값 | `<id>` |
| Customer의 `firstName` 필드 | 객체의 속성값 | `<firstName>` |

이러한 차이를 이해하면 XML 전체 구조와 개별 Item의 XML 구조를 명확하게 분리하여 관리할 수 있습니다.

---

### 왜 StaxEventItemWriter를 사용하는가?

#### 1. Java 객체를 XML 파일로 변환하기 위해

Java 객체를 XML 문서로 변환하려면 여러 작업이 필요합니다.

예를 들어 다음과 같은 작업을 직접 구현해야 할 수 있습니다.

- XML 선언 생성
- 최상위 요소 생성
- 각 Item의 요소 생성
- 객체 필드를 XML 요소로 매핑
- 특수 문자 이스케이프 처리
- XML 요소의 시작과 종료 처리
- 파일 출력 스트림 관리

StaxEventItemWriter를 이용하면 이러한 XML 출력 구조를 Spring Batch의 Chunk 처리 과정에 연결할 수 있습니다.

개발자는 주로 객체의 XML 매핑 방식과 출력 파일의 위치를 설정하면 됩니다.

#### 2. 대량 데이터를 하나의 XML 문서로 기록하기 위해

예를 들어 고객 데이터가 100만 건 존재한다고 가정하겠습니다.

모든 Customer 객체를 하나의 List로 만든 뒤 전체 XML 문서를 생성하면 많은 메모리가 필요할 수 있습니다.

하지만 Spring Batch에서는 데이터를 일정한 크기로 나누어 처리할 수 있습니다.

```text
Database
    │
    ▼
Customer 100건 조회
    │
    ▼
Chunk 100건
    │
    ▼
StaxEventItemWriter
    │
    ▼
XML Fragment 100개 기록
```

이러한 작업을 반복하면 전체 Customer 데이터를 하나의 XML 문서로 생성할 수 있습니다.

StaxEventItemWriter는 Chunk에 포함된 Item을 순차적으로 직렬화하고 기록하므로, 전체 XML 문서를 DOM 트리로 메모리에 보관하는 방식을 피할 수 있습니다.

다만 한 번에 처리하는 Chunk 크기와 Marshaller가 생성하는 객체 구조에 따라 메모리 사용량이 달라질 수 있습니다.

#### 3. 기존 Spring Batch의 Chunk 구조를 재사용하기 위해

StaxEventItemWriter는 ItemWriter 인터페이스를 구현합니다.

따라서 기존의 Chunk 기반 Step에서 사용할 수 있습니다.

```text
ItemReader
    │
    ▼
ItemProcessor
    │
    ▼
StaxEventItemWriter
```

ItemReader의 구현체는 어떤 것이든 사용할 수 있습니다.

예를 들어 다음과 같은 구성이 가능합니다.

| ItemReader | ItemWriter | 활용 |
|---|---|---|
| JdbcPagingItemReader | StaxEventItemWriter | DB 데이터를 XML로 내보내기 |
| JpaPagingItemReader | StaxEventItemWriter | JPA 엔티티를 XML로 변환 |
| FlatFileItemReader | StaxEventItemWriter | CSV를 XML로 변환 |
| JsonItemReader | StaxEventItemWriter | JSON을 XML로 변환 |
| StaxEventItemReader | StaxEventItemWriter | XML 구조 변환 |

이번 예제에서는 JdbcPagingItemReader와 StaxEventItemWriter를 연결하겠습니다.

---

### 주요 특징

#### StaxEventItemWriterBuilder

Spring Batch는 StaxEventItemWriter를 간편하게 생성하기 위한 Builder를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new StaxEventItemWriterBuilder<Customer>()
        .name("customerXmlWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer.xml"
                )
        )
        .marshaller(customerMarshaller)
        .rootTagName("customers")
        .overwriteOutput(true)
        .encoding("UTF-8")
        .saveState(true)
        .build();
```

주요 API는 다음과 같습니다.

| API | 역할 |
|---|---|
| `name()` | Writer 이름 지정 |
| `resource()` | 출력 XML 파일 지정 |
| `marshaller()` | 객체를 XML로 변환할 Marshaller 지정 |
| `rootTagName()` | XML 문서의 최상위 요소 이름 지정 |
| `overwriteOutput()` | 기존 파일 덮어쓰기 여부 |
| `headerCallback()` | 추가 Header 요소 기록 |
| `footerCallback()` | 추가 Footer 요소 기록 |
| `encoding()` | XML 파일의 문자 인코딩 설정 |
| `version()` | XML 버전 설정 |
| `standalone()` | XML 선언의 standalone 속성 설정 |
| `rootElementAttributes()` | 최상위 요소의 속성 지정 |
| `shouldDeleteIfEmpty()` | 데이터가 없는 출력 파일 삭제 여부 |
| `saveState()` | 재시작을 위한 상태 저장 여부 |
| `transactional()` | 트랜잭션과 연계한 출력 지연 여부 |
| `forceSync()` | 파일 변경 내용의 디스크 동기화 여부 |
| `build()` | StaxEventItemWriter 생성 |

가장 중요한 설정은 Resource, Marshaller, rootTagName입니다.

---

### Resource

Resource는 XML 파일을 기록할 위치를 나타냅니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
.resource(
        new FileSystemResource(
                "build/output/customer.xml"
        )
)
```

이 설정은 다음 위치에 파일을 생성하도록 지정합니다.

```text
build/output/customer.xml
```

Spring Batch 6.x에서는 쓰기 가능한 리소스를 의미하는 `WritableResource`를 사용합니다.

일반적인 파일 시스템 경로에는 `FileSystemResource`를 사용할 수 있습니다.

```java
FileSystemResource resource =
        new FileSystemResource(
                "build/output/customer.xml"
        );
```

여기서 주의할 점은 출력 디렉터리입니다.

파일을 생성할 디렉터리는 미리 준비하는 것이 좋습니다.

```java
Files.createDirectories(
        Path.of("build/output")
);
```

실무에서는 애플리케이션의 Classpath 내부보다 별도의 출력 디렉터리를 사용하는 것이 적절합니다.

특히 애플리케이션을 실행 가능한 JAR로 패키징하면 `src/main/resources`의 파일을 일반 파일처럼 수정하는 구조가 아닙니다.

따라서 출력 파일은 애플리케이션 배포 리소스와 분리하여 관리하는 것이 좋습니다.

---

### Marshaller

Marshaller는 Java 객체를 XML로 변환하는 역할을 담당합니다.

Spring Framework는 `Marshaller` 인터페이스를 제공합니다.

핵심 메서드는 다음과 같습니다.

```java
void marshal(
        Object graph,
        Result result
) throws IOException, XmlMappingException;
```

여기서 graph는 XML로 변환할 객체입니다.

result는 변환된 XML을 기록할 대상입니다.

예를 들어 다음 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "Alice",
        "Kim",
        LocalDate.of(1990, 1, 1)
);
```

Marshaller는 이 객체를 XML 구조로 변환합니다.

```xml
<customer>
    <id>1</id>
    <firstName>Alice</firstName>
    <lastName>Kim</lastName>
    <birthDate>1990-01-01</birthDate>
</customer>
```

StaxEventItemWriter는 Marshaller의 결과를 이용하여 XML Fragment를 기록합니다.

---

### XStreamMarshaller

#### 기본 개념

`XStreamMarshaller`는 Spring Framework에서 제공하는 XStream 기반 OXM 구현체입니다.

XStream은 Java 객체를 XML로 직렬화하거나 XML을 Java 객체로 역직렬화할 수 있는 라이브러리입니다.

Spring의 XStreamMarshaller는 이러한 기능을 Marshaller와 Unmarshaller 인터페이스로 제공합니다.

따라서 XML 읽기와 쓰기에 모두 사용할 수 있습니다.

#### XStreamMarshaller의 주요 설정

대표적인 설정은 다음과 같습니다.

```java
@Bean
public XStreamMarshaller customerMarshaller() {

    XStreamMarshaller marshaller =
            new XStreamMarshaller();

    marshaller.setAliases(
            Map.of(
                    "customer",
                    Customer.class
            )
    );

    marshaller.setSupportedClasses(
            Customer.class
    );

    return marshaller;
}
```

여기서 가장 중요한 설정은 `setAliases()`입니다.

```java
marshaller.setAliases(
        Map.of(
                "customer",
                Customer.class
        )
);
```

이 설정은 Customer 객체의 XML 요소 이름을 `customer`로 지정합니다.

```xml
<customer>
    ...
</customer>
```

Customer 객체의 id, firstName, lastName, birthDate와 같은 필드는 기본적인 매핑 규칙에 따라 하위 XML 요소로 표현할 수 있습니다.

따라서 단순한 Customer 객체를 직렬화하기 위해 모든 String, Long 필드의 타입을 aliases Map에 등록해야 하는 것은 아닙니다.

필드의 XML 태그 이름을 변경해야 한다면 별도의 Field Alias 설정이나 XML 매핑 전략을 적용할 수 있습니다.

---

### XStreamMarshaller의 보안 설정

XStreamMarshaller는 직렬화뿐 아니라 역직렬화 기능도 제공합니다.

하지만 외부에서 전달받은 XML을 역직렬화하는 경우에는 주의가 필요합니다.

XML 역직렬화 과정에서 허용하지 않은 객체 타입이 생성되지 않도록 제한해야 하기 때문입니다.

따라서 이번 예제에서는 다음과 같이 지원할 클래스를 명시하겠습니다.

```java
marshaller.setSupportedClasses(
        Customer.class
);
```

이 설정은 XStreamMarshaller가 처리할 수 있는 객체 타입을 제한하는 데 사용됩니다.

이번 예제는 객체를 XML로 출력하는 작업이므로 외부 XML을 역직렬화하지 않습니다.

하지만 같은 Marshaller를 XML 입력에도 재사용한다면 허용 타입, Converter, 외부 엔티티 처리 정책 등을 별도로 검토해야 합니다.

특히 외부에서 제공한 XML을 역직렬화할 때는 객체 생성 권한을 제한하는 것이 중요합니다.

---

### XMLEventWriter

#### 기본 개념

`XMLEventWriter`는 Java StAX API에서 XML 이벤트를 기록하는 인터페이스입니다.

XML 문서는 여러 이벤트로 구성됩니다.

대표적인 이벤트는 다음과 같습니다.

| 이벤트 | 역할 |
|---|---|
| StartDocument | XML 문서 시작 |
| StartElement | XML 요소 시작 |
| Characters | 요소의 텍스트 내용 |
| EndElement | XML 요소 종료 |
| EndDocument | XML 문서 종료 |

예를 들어 다음 XML이 있다고 가정하겠습니다.

```xml
<customer>
    <id>1</id>
</customer>
```

이 XML은 개념적으로 다음 이벤트로 표현할 수 있습니다.

```text
StartElement(customer)
    │
    ▼
StartElement(id)
    │
    ▼
Characters("1")
    │
    ▼
EndElement(id)
    │
    ▼
EndElement(customer)
```

StaxEventItemWriter는 이러한 XML 이벤트를 이용하여 파일을 기록합니다.

---

### StartDocument와 EndDocument 이벤트를 필터링하는 이유

StaxEventItemWriter의 내부 동작에서 중요한 부분입니다.

일반적으로 하나의 XML 문서는 하나의 최상위 요소를 가져야 합니다.

예를 들어 다음 구조는 정상적인 XML 문서입니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<customers>
    <customer>
        <id>1</id>
    </customer>
    <customer>
        <id>2</id>
    </customer>
</customers>
```

하지만 각각의 Customer를 독립적인 XML 문서로 직렬화한 결과를 단순히 연결하면 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<customer>
    <id>1</id>
</customer>

<?xml version="1.0" encoding="UTF-8"?>
<customer>
    <id>2</id>
</customer>
```

이 구조에는 XML 선언과 최상위 요소가 여러 번 등장합니다.

따라서 하나의 정상적인 XML 문서가 아닙니다.

StaxEventItemWriter는 이러한 문제를 방지하기 위해 각 Item의 직렬화 과정에서 발생하는 문서 시작·종료 이벤트를 필터링합니다.

그리고 문서 전체에 대한 XML 선언과 최상위 요소는 Writer가 관리합니다.

```mermaid
flowchart TD
    A["Customer 1"] --> B["Marshaller"]

    B --> C["XML 이벤트 생성"]

    C --> D["StartDocument / EndDocument 필터링"]

    D --> E["customer Fragment"]

    F["Customer 2"] --> G["Marshaller"]

    G --> H["XML 이벤트 생성"]

    H --> I["StartDocument / EndDocument 필터링"]

    I --> J["customer Fragment"]

    E --> K["StaxEventItemWriter"]

    J --> K

    K --> L["customers 최상위 요소"]

    L --> M["하나의 XML 문서"]
```

이것이 StaxEventItemWriter가 여러 객체를 하나의 XML 문서로 안전하게 구성할 수 있는 중요한 이유입니다.

---

### StaxEventItemWriter의 내부 처리 과정

이제 Spring Batch에서 StaxEventItemWriter가 호출되는 전체 과정을 살펴보겠습니다.

Spring Batch는 Chunk에 포함된 Customer 객체를 StaxEventItemWriter에 전달합니다.

예를 들어 다음과 같은 Chunk가 있다고 가정하겠습니다.

```text
Chunk<Customer>

Customer 1
Customer 2
Customer 3
```

StaxEventItemWriter는 각 Customer 객체를 순차적으로 처리합니다.

전체 호출 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Writer as StaxEventItemWriter
    participant Marshaller as XStreamMarshaller
    participant EventWriter as XMLEventWriter
    participant File as customer.xml

    Step->>Writer: open(ExecutionContext)

    Writer->>EventWriter: XML 출력 준비

    Writer->>EventWriter: XML 선언 및 최상위 요소 시작

    Step->>Writer: write(Chunk<Customer>)

    loop Customer 객체마다 반복
        Writer->>Marshaller: marshal(Customer, Result)

        Marshaller->>EventWriter: XML 이벤트 생성

        EventWriter->>EventWriter: 문서 시작·종료 이벤트 필터링

        EventWriter->>File: customer Fragment 기록
    end

    Step->>Writer: update(ExecutionContext)

    Step->>Writer: close()

    Writer->>EventWriter: 최상위 요소 종료

    EventWriter->>File: XML 문서 마무리
```

여기서 핵심적인 동작을 구분하면 다음과 같습니다.

#### 1. open()

Writer가 XML 파일을 기록할 수 있도록 준비합니다.

기존 출력 파일의 존재 여부를 확인하고, 새로운 문서 생성 또는 재시작에 필요한 상태를 준비합니다.

새로운 문서를 생성하는 경우 XML 선언과 최상위 요소의 시작을 기록합니다.

#### 2. write()

Chunk에 포함된 Item을 전달받습니다.

각 Item을 Marshaller에 전달하여 XML로 변환합니다.

#### 3. marshal()

Marshaller가 Java 객체를 XML 이벤트로 변환합니다.

#### 4. XMLEventWriter

생성된 XML 이벤트를 실제 출력 파일에 기록합니다.

각 Item의 독립적인 문서 시작·종료 이벤트는 필터링합니다.

#### 5. update()

ExecutionContext에 XML 출력 상태를 저장합니다.

#### 6. close()

XML 문서의 최상위 요소를 닫고 출력 리소스를 정리합니다.

이 과정을 통해 여러 Customer 객체가 하나의 XML 문서로 저장됩니다.

---

### 예제

이번에는 실제 데이터베이스에서 Customer 데이터를 조회하여 XML 파일로 기록하는 Spring Batch Job을 구성하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구현합니다.

1. Customer 테이블을 생성합니다.
2. Customer 데이터를 110건 입력합니다.
3. 이름이 대문자 A로 시작하는 고객만 조회합니다.
4. JdbcPagingItemReader를 이용하여 데이터를 읽습니다.
5. RowMapper로 조회 결과를 Customer 객체로 변환합니다.
6. XStreamMarshaller를 이용하여 Customer 객체를 XML로 직렬화합니다.
7. StaxEventItemWriter를 이용하여 XML 파일을 생성합니다.
8. XML 문서의 최상위 요소는 `<customers>`로 설정합니다.
9. 개별 고객 데이터는 `<customer>` 요소로 생성합니다.
10. 생성된 XML 파일의 구조와 데이터 개수를 검증합니다.

예제의 주요 구성은 다음과 같습니다.

```text
Customer Table
       │
       ▼
JdbcPagingItemReader
       │
       ▼
Customer 객체
       │
       ▼
Chunk<Customer>
       │
       ▼
StaxEventItemWriter
       │
       ▼
XStreamMarshaller
       │
       ▼
customer.xml
```

이번 예제는 Spring Boot 4.x와 Spring Batch 6.x 환경을 기준으로 작성합니다.

---

#### 1. 프로젝트 구조

프로젝트 구조는 다음과 같습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── domain
     │       │   └── Customer.java
     │       └── config
     │           └── XmlWriterBatchConfig.java
     │
     └── resources
         ├── application.properties
         ├── schema.sql
         └── data.sql

build
 └── output
     └── customer.xml
```

XML 출력 파일은 `build/output`에 생성하겠습니다.

---

#### 2. Gradle 의존성 설정

이번 예제에서는 Spring Batch, JDBC, Spring OXM, XStream을 사용합니다.

기존 Spring Boot 4.x 프로젝트에 다음 의존성을 추가합니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-batch-jdbc'

    implementation 'org.springframework:spring-oxm'

    implementation 'com.thoughtworks.xstream:xstream:1.4.21'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch와 JDBC 기반 JobRepository |
| spring-oxm | Marshaller, Unmarshaller 인터페이스 및 XML 매핑 지원 |
| xstream | Java 객체와 XML 사이의 직렬화 및 역직렬화 |
| h2 | 예제 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 구성 |

Spring OXM은 XML 매핑 기능을 추상화합니다.

XStream은 실제 객체 직렬화를 수행합니다.

따라서 XStreamMarshaller를 사용하려면 XStream 라이브러리가 필요합니다.

이번 예제는 XStream 1.4.21을 사용합니다.

실제 프로젝트에서는 의존성 관리 정책과 보안 업데이트 상태를 함께 확인해야 합니다.

---

#### 3. Customer 테이블 생성

먼저 Customer 테이블을 생성하겠습니다.

`schema.sql`을 작성합니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE NOT NULL
);
```

Customer 테이블은 네 개의 컬럼으로 구성됩니다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | BIGINT | 고객 식별자 |
| first_name | VARCHAR | 이름 |
| last_name | VARCHAR | 성 |
| birth_date | DATE | 생년월일 |

이번 예제에서는 ID를 Primary Key로 사용하겠습니다.

---

#### 4. Customer 데이터 110건 생성

H2 데이터베이스의 `SYSTEM_RANGE` 기능을 이용하여 고객 데이터를 생성하겠습니다.

`data.sql`을 작성합니다.

```sql
INSERT INTO customer (
    id,
    first_name,
    last_name,
    birth_date
)
SELECT
    X,
    CASE
        WHEN X IN (7, 23, 44, 81, 105)
        THEN CONCAT('Alice', X)
        ELSE CONCAT('User', X)
    END,
    CONCAT('Family', X),
    DATEADD('DAY', X, DATE '1990-01-01')
FROM SYSTEM_RANGE(1, 110);
```

이 SQL은 총 110건의 Customer 데이터를 생성합니다.

그중 다섯 건은 이름이 Alice로 시작하도록 설정했습니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 7 | Alice7 | Family7 |
| 23 | Alice23 | Family23 |
| 44 | Alice44 | Family44 |
| 81 | Alice81 | Family81 |
| 105 | Alice105 | Family105 |

이후 다음 SQL로 조회하면 다섯 건이 반환됩니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
WHERE first_name LIKE 'A%'
ORDER BY id;
```

이 데이터를 Spring Batch로 읽어 XML 파일로 변환하겠습니다.

---

#### 5. Customer 클래스 생성

조회 결과를 매핑할 Customer 클래스를 생성합니다.

```java
package com.example.batch.domain;

import java.time.LocalDate;

public class Customer {

    private Long id;

    private String firstName;

    private String lastName;

    private LocalDate birthDate;

    public Customer() {
    }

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

    public void setId(Long id) {
        this.id = id;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public LocalDate getBirthDate() {
        return birthDate;
    }

    public void setBirthDate(LocalDate birthDate) {
        this.birthDate = birthDate;
    }
}
```

Customer 객체는 다음 네 가지 필드를 가지고 있습니다.

```text
Customer
    │
    ├── id
    ├── firstName
    ├── lastName
    └── birthDate
```

XStreamMarshaller는 이러한 필드를 XML 요소로 변환합니다.

---

#### 6. JdbcPagingItemReader 생성

이번에는 JdbcPagingItemReader를 이용하여 Customer 데이터를 읽겠습니다.

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> customerReader(
        DataSource dataSource
) throws Exception {

    return new JdbcPagingItemReaderBuilder<Customer>()
            .name("customerJdbcPagingReader")
            .dataSource(dataSource)
            .pageSize(10)
            .selectClause("""
                    SELECT
                        id,
                        first_name,
                        last_name,
                        birth_date
                    """)
            .fromClause("""
                    FROM customer
                    """)
            .whereClause("""
                    WHERE first_name LIKE :firstName
                    """)
            .sortKeys(
                    Map.of(
                            "id",
                            Order.ASCENDING
                    )
            )
            .parameterValues(
                    Map.of(
                            "firstName",
                            "A%"
                    )
            )
            .rowMapper(
                    (rs, rowNum) -> new Customer(
                            rs.getLong("id"),
                            rs.getString("first_name"),
                            rs.getString("last_name"),
                            rs.getDate("birth_date").toLocalDate()
                    )
            )
            .saveState(true)
            .build();
}
```

이번 설정에서 중요한 부분은 다음과 같습니다.

**Page Size**

```java
.pageSize(10)
```

한 번의 조회에서 최대 10건의 Customer 데이터를 가져옵니다.

**조회 조건**

```java
.whereClause("""
        WHERE first_name LIKE :firstName
        """)
```

고객 이름을 기준으로 조회 조건을 설정합니다.

**Query Parameter**

```java
.parameterValues(
        Map.of(
                "firstName",
                "A%"
        )
)
```

이름이 대문자 A로 시작하는 데이터를 조회합니다.

**정렬 기준**

```java
.sortKeys(
        Map.of(
                "id",
                Order.ASCENDING
        )
)
```

ID를 기준으로 정렬합니다.

JdbcPagingItemReader는 고유한 Sort Key를 사용하는 것이 중요합니다.

**RowMapper**

```java
.rowMapper(
        (rs, rowNum) -> new Customer(
                rs.getLong("id"),
                rs.getString("first_name"),
                rs.getString("last_name"),
                rs.getDate("birth_date").toLocalDate()
        )
)
```

SQL 조회 결과를 Customer 객체로 변환합니다.

이 Reader는 최종적으로 다섯 개의 Customer 객체를 반환합니다.

---

#### 7. XStreamMarshaller Bean 생성

이제 Customer 객체를 XML로 변환할 Marshaller를 생성하겠습니다.

```java
@Bean
public XStreamMarshaller customerMarshaller() {

    XStreamMarshaller marshaller =
            new XStreamMarshaller();

    marshaller.setAliases(
            Map.of(
                    "customer",
                    Customer.class
            )
    );

    marshaller.setSupportedClasses(
            Customer.class
    );

    return marshaller;
}
```

여기서 중요한 설정은 다음과 같습니다.

```java
marshaller.setAliases(
        Map.of(
                "customer",
                Customer.class
        )
);
```

이 설정은 Customer 객체를 `<customer>` 요소로 변환하도록 지정합니다.

예를 들어 다음 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        7L,
        "Alice7",
        "Family7",
        LocalDate.of(1990, 1, 8)
);
```

XStreamMarshaller는 개념적으로 다음과 같은 XML을 생성합니다.

```xml
<customer>
    <id>7</id>
    <firstName>Alice7</firstName>
    <lastName>Family7</lastName>
    <birthDate>1990-01-08</birthDate>
</customer>
```

XStream은 `LocalDate`와 같은 java.time 타입을 위한 Converter를 제공합니다.

다만 실제 XML의 세부 표현은 XStream 버전과 Converter 설정에 영향을 받을 수 있습니다.

외부 시스템과 XML 구조를 계약한 경우에는 최종 직렬화 결과를 테스트하여 검증하는 것이 좋습니다.

---

#### 8. StaxEventItemWriter 생성

이제 StaxEventItemWriter를 생성하겠습니다.

```java
@Bean
public StaxEventItemWriter<Customer> customerXmlWriter(
        XStreamMarshaller customerMarshaller
) throws IOException {

    Files.createDirectories(
            Path.of("build/output")
    );

    return new StaxEventItemWriterBuilder<Customer>()
            .name("customerXmlWriter")
            .resource(
                    new FileSystemResource(
                            "build/output/customer.xml"
                    )
            )
            .marshaller(customerMarshaller)
            .rootTagName("customers")
            .overwriteOutput(true)
            .encoding("UTF-8")
            .version("1.0")
            .saveState(true)
            .transactional(true)
            .build();
}
```

각 설정을 살펴보겠습니다.

**name()**

```java
.name("customerXmlWriter")
```

Writer의 이름을 설정합니다.

ExecutionContext에 상태 정보를 저장할 때 식별자로 활용됩니다.

**resource()**

```java
.resource(
        new FileSystemResource(
                "build/output/customer.xml"
        )
)
```

XML을 기록할 파일을 지정합니다.

**marshaller()**

```java
.marshaller(customerMarshaller)
```

Customer 객체를 XML로 직렬화할 Marshaller를 설정합니다.

**rootTagName()**

```java
.rootTagName("customers")
```

XML 문서의 최상위 요소를 설정합니다.

```xml
<customers>
    ...
</customers>
```

**overwriteOutput()**

```java
.overwriteOutput(true)
```

새로운 실행에서 출력 파일이 이미 존재하는 경우 덮어쓸 수 있도록 설정합니다.

**encoding()**

```java
.encoding("UTF-8")
```

XML 파일의 인코딩을 UTF-8로 지정합니다.

**version()**

```java
.version("1.0")
```

XML 문서의 버전을 설정합니다.

**saveState()**

```java
.saveState(true)
```

XML 출력 상태를 ExecutionContext에 저장합니다.

**transactional()**

```java
.transactional(true)
```

트랜잭션이 존재할 때 출력 버퍼의 반영 시점을 트랜잭션 처리와 연계합니다.

이 설정은 파일 시스템 자체에 데이터베이스와 동일한 ACID 트랜잭션을 부여하는 것은 아닙니다.

---

#### 9. Job과 Step 구성

이제 Reader와 Writer를 연결하겠습니다.

이번 예제에서는 Chunk Size를 5로 설정합니다.

```java
.<Customer, Customer>chunk(5)
```

조회 대상 Customer가 다섯 건이므로 하나의 Chunk에서 처리할 수 있습니다.

다음은 전체 Batch 설정입니다.

```java
package com.example.batch.config;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import javax.sql.DataSource;

import com.example.batch.domain.Customer;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.Order;
import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;

import org.springframework.batch.infrastructure.item.xml.StaxEventItemWriter;
import org.springframework.batch.infrastructure.item.xml.builder.StaxEventItemWriterBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.FileSystemResource;

import org.springframework.oxm.xstream.XStreamMarshaller;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class XmlWriterBatchConfig {

    @Bean
    public Job customerXmlJob(
            JobRepository jobRepository,
            Step customerXmlStep
    ) {

        return new JobBuilder(
                "customerXmlJob",
                jobRepository
        )
                .start(customerXmlStep)
                .build();
    }

    @Bean
    public Step customerXmlStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            JdbcPagingItemReader<Customer> customerReader,
            StaxEventItemWriter<Customer> customerXmlWriter
    ) {

        return new StepBuilder(
                "customerXmlStep",
                jobRepository
        )
                .<Customer, Customer>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerXmlWriter)
                .build();
    }

    @Bean
    @StepScope
    public JdbcPagingItemReader<Customer> customerReader(
            DataSource dataSource
    ) throws Exception {

        return new JdbcPagingItemReaderBuilder<Customer>()
                .name("customerJdbcPagingReader")
                .dataSource(dataSource)
                .pageSize(10)
                .selectClause("""
                        SELECT
                            id,
                            first_name,
                            last_name,
                            birth_date
                        """)
                .fromClause("""
                        FROM customer
                        """)
                .whereClause("""
                        WHERE first_name LIKE :firstName
                        """)
                .sortKeys(
                        Map.of(
                                "id",
                                Order.ASCENDING
                        )
                )
                .parameterValues(
                        Map.of(
                                "firstName",
                                "A%"
                        )
                )
                .rowMapper(
                        (rs, rowNum) -> new Customer(
                                rs.getLong("id"),
                                rs.getString("first_name"),
                                rs.getString("last_name"),
                                rs.getDate("birth_date").toLocalDate()
                        )
                )
                .saveState(true)
                .build();
    }

    @Bean
    public XStreamMarshaller customerMarshaller() {

        XStreamMarshaller marshaller =
                new XStreamMarshaller();

        marshaller.setAliases(
                Map.of(
                        "customer",
                        Customer.class
                )
        );

        marshaller.setSupportedClasses(
                Customer.class
        );

        return marshaller;
    }

    @Bean
    public StaxEventItemWriter<Customer> customerXmlWriter(
            XStreamMarshaller customerMarshaller
    ) throws IOException {

        Files.createDirectories(
                Path.of("build/output")
        );

        return new StaxEventItemWriterBuilder<Customer>()
                .name("customerXmlWriter")
                .resource(
                        new FileSystemResource(
                                "build/output/customer.xml"
                        )
                )
                .marshaller(customerMarshaller)
                .rootTagName("customers")
                .overwriteOutput(true)
                .encoding("UTF-8")
                .version("1.0")
                .saveState(true)
                .transactional(true)
                .build();
    }
}
```

이번 설정의 실행 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["customerXmlJob"] --> B["customerXmlStep"]

    B --> C["JdbcPagingItemReader"]

    C --> D["Customer 5건 조회"]

    D --> E["Chunk 5건"]

    E --> F["StaxEventItemWriter"]

    F --> G["XStreamMarshaller"]

    G --> H["Customer별 XML Fragment 생성"]

    H --> I["customers 최상위 요소에 기록"]

    I --> J["customer.xml"]
```

---

#### 10. Spring Boot 설정

`application.properties`를 작성합니다.

```properties
spring.application.name=spring-batch-xml-writer

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.sql.init.mode=always

spring.batch.jdbc.initialize-schema=always
spring.batch.job.enabled=true
```

각 설정은 다음과 같은 역할을 합니다.

| 설정 | 역할 |
|---|---|
| spring.datasource.url | H2 데이터베이스 연결 |
| spring.sql.init.mode | schema.sql, data.sql 초기화 |
| spring.batch.jdbc.initialize-schema | Spring Batch 메타데이터 테이블 초기화 |
| spring.batch.job.enabled | 애플리케이션 시작 시 Job 실행 |

이번 예제에서는 H2 데이터베이스를 사용합니다.

운영 환경에서는 실제 사용하는 DBMS의 JDBC 드라이버와 연결 정보를 적용하면 됩니다.

---

#### 11. Spring Boot 실행 클래스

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

이제 애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

정상적으로 Job이 시작되면 JdbcPagingItemReader가 Customer 데이터를 조회합니다.

조회 결과는 Customer 객체로 변환되어 Chunk에 전달됩니다.

StaxEventItemWriter는 해당 객체를 XML로 직렬화하여 파일에 기록합니다.

---

#### 12. 예상 실행 결과

이번 예제에서는 110건 중 이름이 A로 시작하는 다섯 건만 조회합니다.

따라서 다음 다섯 개의 Customer 객체가 Writer로 전달됩니다.

```text
Customer 7
Customer 23
Customer 44
Customer 81
Customer 105
```

Chunk Size는 5입니다.

따라서 다음과 같은 Chunk가 구성됩니다.

```text
Chunk<Customer>

[
    Customer 7,
    Customer 23,
    Customer 44,
    Customer 81,
    Customer 105
]
```

StaxEventItemWriter는 각 Customer를 XML Fragment로 변환합니다.

최종적으로 `build/output/customer.xml` 파일이 생성됩니다.

XML 파일의 예상 구조는 다음과 같습니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<customers>
    <customer>
        <id>7</id>
        <firstName>Alice7</firstName>
        <lastName>Family7</lastName>
        <birthDate>1990-01-08</birthDate>
    </customer>
    <customer>
        <id>23</id>
        <firstName>Alice23</firstName>
        <lastName>Family23</lastName>
        <birthDate>1990-01-24</birthDate>
    </customer>
    <customer>
        <id>44</id>
        <firstName>Alice44</firstName>
        <lastName>Family44</lastName>
        <birthDate>1990-02-14</birthDate>
    </customer>
    <customer>
        <id>81</id>
        <firstName>Alice81</firstName>
        <lastName>Family81</lastName>
        <birthDate>1990-03-23</birthDate>
    </customer>
    <customer>
        <id>105</id>
        <firstName>Alice105</firstName>
        <lastName>Family105</lastName>
        <birthDate>1990-04-16</birthDate>
    </customer>
</customers>
```

위 XML은 이해하기 쉽도록 들여쓰기를 적용한 예상 구조입니다.

실제 생성되는 XML의 공백과 줄바꿈은 Marshaller와 XMLEventWriter의 설정에 따라 달라질 수 있습니다.

이러한 차이가 존재하더라도 XML 요소와 값이 동일하다면 논리적으로 같은 XML 문서입니다.

---

### XML 파일의 구조 확인

XML은 단순한 문자열 파일과 달리 문서 구조가 중요합니다.

따라서 파일이 생성되었다는 사실만으로 작업이 정상적으로 완료되었다고 판단해서는 안 됩니다.

다음과 같은 사항을 확인해야 합니다.

1. XML 선언이 존재하는가?
2. 최상위 요소가 하나인가?
3. 최상위 요소가 정상적으로 닫혔는가?
4. Customer 요소의 개수가 일치하는가?
5. 각 Customer의 필드 값이 정확한가?
6. XML 특수 문자가 올바르게 처리되었는가?

예를 들어 이번 예제에서는 `<customer>` 요소가 다섯 개 존재해야 합니다.

```text
customers
    │
    ├── customer 7
    ├── customer 23
    ├── customer 44
    ├── customer 81
    └── customer 105
```

이러한 구조를 자동으로 검증하는 테스트를 작성할 수 있습니다.

---

### XML 생성 결과 테스트

생성된 XML 파일을 XML Parser로 읽고, 예상한 구조가 존재하는지 확인하겠습니다.

```java
package com.example.batch;

import java.io.File;

import javax.xml.parsers.DocumentBuilderFactory;

import org.junit.jupiter.api.Test;

import org.w3c.dom.Document;
import org.w3c.dom.NodeList;

import static org.junit.jupiter.api.Assertions.assertEquals;

class CustomerXmlFileTest {

    @Test
    void 생성된_XML_파일의_구조를_검증한다()
            throws Exception {

        File file = new File(
                "build/output/customer.xml"
        );

        DocumentBuilderFactory factory =
                DocumentBuilderFactory.newInstance();

        factory.setFeature(
                "http://apache.org/xml/features/disallow-doctype-decl",
                true
        );

        factory.setFeature(
                "http://xml.org/sax/features/external-general-entities",
                false
        );

        factory.setFeature(
                "http://xml.org/sax/features/external-parameter-entities",
                false
        );

        factory.setXIncludeAware(false);

        factory.setExpandEntityReferences(false);

        Document document =
                factory.newDocumentBuilder().parse(file);

        assertEquals(
                "customers",
                document.getDocumentElement().getTagName()
        );

        NodeList customers =
                document.getElementsByTagName("customer");

        assertEquals(
                5,
                customers.getLength()
        );

        NodeList firstNames =
                document.getElementsByTagName("firstName");

        assertEquals(
                "Alice7",
                firstNames.item(0).getTextContent()
        );
    }
}
```

이 테스트는 생성된 XML 파일을 대상으로 실행하는 검증 코드입니다.

따라서 테스트 실행 전에 Batch Job을 통해 출력 파일이 생성되어 있어야 합니다.

실제 통합 테스트에서는 Job 실행과 XML 검증을 하나의 테스트 흐름으로 구성하는 것이 좋습니다.

이번 예제에서 검증하는 항목은 다음과 같습니다.

| 검증 항목 | 예상 결과 |
|---|---|
| 최상위 요소 | customers |
| customer 요소 개수 | 5 |
| 첫 번째 firstName | Alice7 |

또한 XML Parser에서 외부 엔티티와 DTD 처리를 제한하여 불필요한 외부 리소스 접근을 방지하도록 설정했습니다.

---

### StaxEventItemWriter의 XML 출력 구조

지금까지 작성한 내용을 내부 동작과 연결해 보겠습니다.

Step은 StaxEventItemWriter에 Chunk를 전달합니다.

```java
writer.write(chunk);
```

이때 Chunk에는 Customer 객체 다섯 개가 존재합니다.

StaxEventItemWriter는 각 Item을 반복적으로 처리합니다.

내부 동작을 단순화하면 다음과 같습니다.

```java
// 실제 내부 호출 관계를 설명하기 위한 의사 코드

public void write(Chunk<? extends Customer> items)
        throws Exception {

    for (Customer customer : items) {

        marshaller.marshal(
                customer,
                xmlResult
        );
    }

    // 출력 버퍼 처리
}
```

실제 구현에서는 XML 이벤트 필터링, 파일 출력 상태, 예외 처리, 트랜잭션 연계 버퍼링 등이 추가로 수행됩니다.

핵심은 Item마다 Marshaller의 marshal()을 호출한다는 점입니다.

```text
Customer 7
    │
    ▼
marshal()
    │
    ▼
<customer>...</customer>
```

이 과정이 다섯 번 반복됩니다.

그리고 StaxEventItemWriter가 관리하는 `<customers>` 요소 내부에 기록됩니다.

---

### headerCallback()과 footerCallback()

StaxEventItemWriter는 XML 문서에 추가적인 내용을 기록하기 위한 Callback을 제공합니다.

대표적으로 다음 두 가지가 있습니다.

```java
.headerCallback(...)
```

```java
.footerCallback(...)
```

FlatFileItemWriter에서도 비슷한 개념의 Callback을 제공했습니다.

다만 XML에서는 단순히 문자열을 추가하는 것이 아니라 정상적인 XML 문서 구조를 유지해야 합니다.

#### HeaderCallback

HeaderCallback은 Item을 기록하기 전에 추가적인 XML 이벤트를 생성하는 데 사용할 수 있습니다.

예를 들어 XML 문서에 생성 시스템 정보를 추가한다고 가정하겠습니다.

```xml
<customers>
    <exportInfo>
        <system>batch-system</system>
    </exportInfo>

    <customer>
        ...
    </customer>
</customers>
```

HeaderCallback을 이용하여 이러한 XML 요소를 추가할 수 있습니다.

예를 들어 다음과 같이 XML 주석을 기록할 수도 있습니다.

```java
.headerCallback(
        writer -> writer.add(
                XMLEventFactory.newInstance()
                        .createComment("Customer export")
        )
)
```

이 코드는 XML 출력 이벤트에 주석을 추가합니다.

필요한 import는 다음과 같습니다.

```java
import javax.xml.stream.XMLEventFactory;
```

#### FooterCallback

FooterCallback은 모든 Item을 기록한 후 추가적인 XML 이벤트를 생성하는 데 사용할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```xml
<customers>
    <customer>...</customer>
    <customer>...</customer>

    <exportSummary>
        <count>2</count>
    </exportSummary>
</customers>
```

이러한 구조를 구현하려면 실제 기록 건수를 정확하게 계산해야 합니다.

특히 Job 재시작이나 Chunk 재처리가 발생할 수 있으므로 단순한 메모리 카운터에 의존하지 않는 것이 좋습니다.

또한 Header와 Footer에서 생성한 요소는 XML 문서 구조를 훼손하지 않도록 설계해야 합니다.

---

### overwriteOutput()

`overwriteOutput()`은 기존 XML 파일이 존재할 때 덮어쓸지 결정하는 설정입니다.

```java
.overwriteOutput(true)
```

기본값은 true입니다.

#### overwriteOutput(true)

새로운 실행에서 출력 파일이 이미 존재한다면 기존 내용을 덮어쓸 수 있습니다.

예를 들어 기존 파일에 다음 데이터가 있다고 가정하겠습니다.

```xml
<customers>
    <customer>
        <id>1</id>
    </customer>
</customers>
```

새로운 Job 실행에서 ID가 2인 고객을 출력한다면 새 XML 문서로 교체할 수 있습니다.

```xml
<customers>
    <customer>
        <id>2</id>
    </customer>
</customers>
```

#### overwriteOutput(false)

```java
.overwriteOutput(false)
```

기존 출력 파일을 덮어쓰지 않도록 설정합니다.

기존 파일이 존재하는 상황에서는 새로운 실행의 파일 초기화가 실패할 수 있습니다.

여기서 중요한 점은 **overwriteOutput(false)가 기존 XML 문서의 마지막에 데이터를 추가하는 기능은 아니라는 사실**입니다.

XML은 문서 전체의 최상위 요소를 하나로 유지해야 합니다.

따라서 기존 XML 문서 끝에 단순히 새로운 XML 문서를 추가하면 정상적인 XML이 되지 않을 수 있습니다.

예를 들어 다음 구조는 잘못된 XML입니다.

```xml
<customers>
    <customer>
        <id>1</id>
    </customer>
</customers>

<customers>
    <customer>
        <id>2</id>
    </customer>
</customers>
```

최상위 요소가 두 개이기 때문입니다.

따라서 XML 파일에 새로운 데이터를 추가해야 한다면 기존 문서를 읽어 다시 생성하거나, 별도의 XML 병합 처리를 설계하는 것이 적절합니다.

---

### saveState()와 ExecutionContext

StaxEventItemWriter는 ItemStream 기능을 제공합니다.

따라서 다음과 같은 생명주기를 가집니다.

```text
open()
   │
   ▼
write()
   │
   ▼
update()
   │
   ▼
close()
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | XML 출력 리소스 준비 및 상태 복원 |
| write() | Chunk의 Item을 XML로 직렬화 |
| update() | 출력 상태를 ExecutionContext에 저장 |
| close() | XML 문서를 마무리하고 리소스 정리 |

여기서 중요한 설정은 다음과 같습니다.

```java
.saveState(true)
```

이 설정은 XML 출력 상태를 ExecutionContext에 저장하도록 합니다.

#### 재시작 상황

예를 들어 전체 고객 데이터가 100건이라고 가정하겠습니다.

Chunk Size는 10입니다.

```text
Chunk 1

Customer 1 ~ 10

COMMIT
```

첫 번째 Chunk는 정상적으로 완료되었습니다.

```text
Chunk 2

Customer 11 ~ 20

COMMIT
```

두 번째 Chunk도 정상적으로 완료되었습니다.

이후 세 번째 Chunk에서 오류가 발생했습니다.

```text
Chunk 3

Customer 21 ~ 30

ERROR
```

이 경우 Spring Batch는 마지막으로 정상 커밋된 실행 상태를 기준으로 재시작을 시도할 수 있습니다.

StaxEventItemWriter는 ExecutionContext에 저장된 출력 상태를 이용하여 기존 파일의 기록 위치를 복원합니다.

단순히 XML 문서 끝에 내용을 추가하는 것이 아니라 이전 실행의 체크포인트 정보를 활용합니다.

다만 실제 재시작이 성공하려면 다음 조건도 함께 충족해야 합니다.

- 출력 파일이 이전 실행 이후 임의로 변경되지 않아야 합니다.
- Reader도 재시작 가능한 상태를 유지해야 합니다.
- JobRepository의 메타데이터가 보존되어야 합니다.
- 동일한 JobInstance의 정상적인 재시작이어야 합니다.
- 파일 출력 상태와 Chunk 커밋 상태가 일관성을 유지해야 합니다.

따라서 saveState(true)만 설정했다고 모든 장애 상황에서 재시작이 보장되는 것은 아닙니다.

---

### transactional() 설정과 XML 파일 쓰기

StaxEventItemWriter는 다음 설정을 제공합니다.

```java
.transactional(true)
```

이 설정은 Writer가 트랜잭션에 참여하여 출력 내용을 가능한 한 늦게 반영하도록 하는 기능입니다.

Spring Batch 6.x의 Builder API에서 `transactional()`의 기본값은 false입니다.

따라서 이번 예제에서는 의도를 명확하게 하기 위해 true를 지정했습니다.

#### transactional(false)

```java
.transactional(false)
```

별도의 트랜잭션 연계 출력 지연 기능을 활성화하지 않습니다.

#### transactional(true)

```java
.transactional(true)
```

트랜잭션이 활성화된 경우 출력 버퍼의 반영 시점을 트랜잭션 완료 과정과 연계합니다.

이러한 기능은 Chunk 처리 중 발생하는 예외에 대응하는 데 도움이 될 수 있습니다.

다만 파일 시스템에는 데이터베이스와 동일한 트랜잭션 기능이 존재하지 않습니다.

따라서 다음과 같은 상황은 별도로 고려해야 합니다.

```text
Chunk 처리
    │
    ▼
XML 데이터 기록
    │
    ▼
예상하지 못한 프로세스 종료
    │
    ▼
XML 문서가 완성되지 않았을 가능성
```

특히 XML 문서의 최상위 요소는 Writer가 정상적으로 종료되어야 닫힐 수 있습니다.

따라서 프로세스가 비정상적으로 종료되면 출력 파일이 완전한 XML 문서가 아닐 수 있습니다.

이러한 위험을 줄이려면 임시 파일에 출력한 뒤 Job 완료 후 최종 파일로 변경하는 방식을 고려할 수 있습니다.

---

### StaxEventItemWriter와 FlatFileItemWriter 비교

앞서 살펴본 FlatFileItemWriter와 비교하면 다음과 같습니다.

| 구분 | FlatFileItemWriter | StaxEventItemWriter |
|---|---|---|
| 출력 형식 | 텍스트 | XML |
| 객체 변환 | LineAggregator | Marshaller |
| 필드 추출 | FieldExtractor | XML 매핑 규칙 |
| 파일 기록 | 텍스트 기반 출력 | StAX 이벤트 기반 출력 |
| 주요 설정 | resource, lineAggregator | resource, marshaller, rootTagName |
| 최상위 구조 | 일반적으로 없음 | XML 최상위 요소 필요 |
| Header/Footer | 지원 | 지원 |
| 재시작 | 지원 | 지원 |
| 기존 파일 정책 | append, shouldDeleteIfExists | overwriteOutput |
| 주요 주의사항 | 구분자 및 인코딩 | XML 구조 및 직렬화 |

두 구현체 모두 Java 객체를 파일에 기록하는 역할을 담당합니다.

하지만 객체를 문자열로 변환하는 방식은 다릅니다.

FlatFileItemWriter는 LineAggregator를 사용합니다.

StaxEventItemWriter는 Marshaller를 사용합니다.

이 차이를 이해하면 파일 출력 구현체들의 구조를 쉽게 비교할 수 있습니다.

---

### 실무에서의 활용

#### 1. XML 전체의 최상위 요소와 Item 요소를 명확하게 구분

XML을 생성할 때 가장 먼저 결정해야 하는 것은 문서 구조입니다.

예를 들어 다음과 같은 구조를 요구한다고 가정하겠습니다.

```xml
<customers>
    <customer>
        ...
    </customer>
</customers>
```

여기서 customers는 문서 전체를 감싸는 요소입니다.

customer는 개별 Item을 나타내는 요소입니다.

따라서 각각 다른 설정으로 관리해야 합니다.

```java
.rootTagName("customers")
```

```java
marshaller.setAliases(
        Map.of(
                "customer",
                Customer.class
        )
);
```

두 설정을 혼동하면 의도하지 않은 XML 구조가 생성될 수 있습니다.

---

#### 2. XML 직렬화 라이브러리와 객체 모델을 분리

실무에서는 데이터베이스 엔티티를 XML로 직접 직렬화하는 것보다 출력 전용 DTO를 사용하는 것이 유리할 수 있습니다.

예를 들어 JPA 엔티티에 복잡한 연관관계가 존재한다면 객체 그래프 전체가 직렬화 대상이 될 수 있습니다.

이 경우 다음과 같은 문제가 발생할 수 있습니다.

- 불필요한 필드 출력
- 순환 참조
- 민감한 정보 노출
- 연관 객체에 따른 출력 크기 증가
- 외부 XML 규격과 도메인 모델의 결합

따라서 XML 출력 전용 객체를 정의할 수 있습니다.

```java
public record CustomerXmlDto(
        Long id,
        String firstName,
        String lastName,
        String birthDate
) {
}
```

ItemProcessor에서 도메인 객체를 출력 DTO로 변환하면 데이터 조회 구조와 XML 출력 규격을 분리할 수 있습니다.

---

#### 3. XML 특수 문자를 올바르게 처리

XML에서는 일부 문자가 특별한 의미를 가집니다.

대표적인 문자는 다음과 같습니다.

| 문자 | XML 표현 |
|---|---|
| `&` | `&amp;` |
| `<` | `&lt;` |
| `>` | `&gt;` |
| `"` | `&quot;` |

예를 들어 고객 이름에 다음 문자열이 포함되어 있다고 가정하겠습니다.

```text
Tom & Jerry
```

이를 XML 요소에 그대로 삽입하면 문제가 발생할 수 있습니다.

```xml
<firstName>Tom & Jerry</firstName>
```

정상적인 XML에서는 다음과 같이 표현해야 합니다.

```xml
<firstName>Tom &amp; Jerry</firstName>
```

Marshaller는 이러한 XML 문자 처리 기능을 제공합니다.

하지만 커스텀 XML 문자열을 직접 생성한다면 특수 문자 이스케이프를 개발자가 직접 처리해야 할 수 있습니다.

따라서 가능한 한 표준 Marshaller를 활용하는 것이 좋습니다.

---

#### 4. 대량 XML 출력 시 전체 문서를 메모리에 보관하지 않도록 설계

XML을 생성할 때 DOM 기반으로 전체 문서를 메모리에 구성할 수도 있습니다.

하지만 데이터량이 많아지면 메모리 사용량이 증가할 수 있습니다.

StaxEventItemWriter는 StAX 기반의 이벤트 기록 방식을 사용합니다.

따라서 모든 Customer 객체를 하나의 DOM 트리로 구성하지 않고 XML을 생성할 수 있습니다.

```text
Customer 1
    │
    ▼
XML 기록

Customer 2
    │
    ▼
XML 기록

Customer 3
    │
    ▼
XML 기록
```

다만 Chunk에 포함된 Item과 Marshaller가 사용하는 임시 객체는 여전히 메모리를 사용합니다.

따라서 대용량 데이터 처리에서는 Chunk Size와 객체 크기를 함께 고려해야 합니다.

---

#### 5. XML 파일 생성과 외부 시스템 공개를 분리

XML 문서는 최상위 요소가 정상적으로 닫혀야 유효한 문서가 됩니다.

하지만 배치가 실행되는 동안에는 해당 요소가 아직 닫히지 않았을 수 있습니다.

이때 다른 시스템이 파일을 읽으면 불완전한 XML을 전달받을 가능성이 있습니다.

따라서 다음과 같은 구조를 고려할 수 있습니다.

```mermaid
flowchart TD
    A["Spring Batch 시작"] --> B["customer.xml.tmp 생성"]

    B --> C["XML Fragment 기록"]

    C --> D["XML 문서 종료"]

    D --> E["XML 구조 검증"]

    E --> F{"Job 정상 완료?"}

    F -->|"예"| G["customer.xml로 변경"]

    F -->|"아니요"| H["임시 파일 유지 또는 정리"]

    G --> I["외부 시스템 공개"]
```

이러한 방식은 불완전한 XML 문서가 외부 시스템으로 전달되는 문제를 줄일 수 있습니다.

---

#### 6. XML 스키마 검증을 고려

외부 시스템이 XML Schema Definition(XSD)을 제공하는 경우가 있습니다.

예를 들어 XML 구조가 다음과 같이 정의되어 있다고 가정하겠습니다.

```xml
<customers>
    <customer>
        <id>...</id>
        <firstName>...</firstName>
        <lastName>...</lastName>
        <birthDate>...</birthDate>
    </customer>
</customers>
```

이때 실제 출력 XML이 XSD의 규칙을 만족하는지 검증할 수 있습니다.

검증 대상에는 다음과 같은 요소가 포함될 수 있습니다.

- 필수 요소 존재 여부
- 요소 순서
- 데이터 타입
- 문자열 최대 길이
- 날짜 형식
- 요소의 반복 횟수
- 네임스페이스

이러한 검증은 단순히 XML을 생성하는 것보다 더 중요한 품질 보증 단계가 될 수 있습니다.

---

#### 7. XML 생성 결과의 건수를 검증

이번 예제에서는 Customer 다섯 건을 조회했습니다.

따라서 XML에도 `<customer>` 요소가 다섯 개 존재해야 합니다.

```text
Read Count  = 5

Write Count = 5

XML customer 요소 = 5
```

이 세 값이 일치하는지 확인하면 데이터 누락 여부를 검증하는 데 도움이 됩니다.

다만 ItemProcessor가 특정 데이터를 필터링하는 구조라면 Read Count와 Write Count가 다를 수 있습니다.

따라서 실제 처리 정책을 기준으로 검증해야 합니다.

---

#### 8. XML 생성 실패 원인을 구분

StaxEventItemWriter에서 발생할 수 있는 오류는 크게 세 가지로 구분할 수 있습니다.

| 오류 유형 | 예시 |
|---|---|
| 객체 매핑 오류 | 지원하지 않는 객체 타입, Converter 오류 |
| XML 생성 오류 | 유효하지 않은 XML 구조 |
| 파일 I/O 오류 | 쓰기 권한 부족, 디스크 공간 부족 |

이러한 오류를 모두 동일하게 처리하기보다 원인을 구분하여 기록하는 것이 좋습니다.

특히 외부 시스템으로 파일을 전송하는 작업에서는 데이터 변환 오류와 실제 파일 기록 오류를 별도로 모니터링하는 것이 유용합니다.

---

#### 9. XML 파일의 덮어쓰기 정책을 명확하게 관리

StaxEventItemWriter는 overwriteOutput을 제공합니다.

하지만 여러 Job 실행이 동일한 출력 파일을 사용한다면 파일 충돌이 발생할 수 있습니다.

예를 들어 두 Job이 모두 다음 경로를 사용한다고 가정하겠습니다.

```text
build/output/customer.xml
```

동시에 실행되면 한 Job이 다른 Job의 출력 파일을 덮어쓸 가능성이 있습니다.

따라서 실무에서는 실행일이나 Job Parameters를 이용하여 출력 파일명을 구분할 수 있습니다.

```text
customer_20261210_001.xml

customer_20261210_002.xml

customer_20261211_001.xml
```

이러한 방식은 파일 덮어쓰기와 동시 실행 문제를 줄이는 데 도움이 됩니다.

---

#### 10. 멀티스레드 환경에서 Writer 공유에 주의

StaxEventItemWriter는 기본적으로 스레드 안전성을 보장하지 않습니다.

여러 스레드가 하나의 Writer를 공유하여 XML 이벤트를 동시에 기록하면 출력 순서와 문서 구조에 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 문제가 발생할 수 있습니다.

```xml
<customer>
    <id>1</id>
<customer>
    <id>2</id>
</customer>
</customer>
```

이러한 구조는 의도하지 않은 XML 중첩을 발생시킵니다.

따라서 여러 스레드가 동시에 XML을 생성해야 한다면 각 Partition이 독립적인 파일을 생성하도록 구성하는 방식을 고려할 수 있습니다.

이후 별도의 단계에서 XML을 병합하는 방법도 가능합니다.

다만 XML 병합 시에는 각 파일의 XML 선언과 최상위 요소를 그대로 연결하지 않도록 주의해야 합니다.

---

#### 11. 파일 생성 과정의 트랜잭션과 재시작 정책을 함께 설계

StaxEventItemWriter는 ExecutionContext를 이용한 재시작 기능을 제공합니다.

하지만 XML 파일은 데이터베이스 테이블과 다르게 관리됩니다.

예를 들어 데이터베이스 트랜잭션이 롤백되더라도 이미 외부로 전송된 XML 파일은 자동으로 회수되지 않습니다.

따라서 다음 세 가지를 구분해야 합니다.

| 구분 | 의미 |
|---|---|
| Chunk Commit | Spring Batch의 처리 단위 확정 |
| XML 파일 기록 | 파일 시스템에 출력 데이터 반영 |
| 외부 시스템 전송 | 생성된 파일을 외부에 전달 |

이러한 단계를 명확하게 분리해야 장애가 발생했을 때 어느 작업을 재시도해야 하는지 판단하기 쉽습니다.

---

#### 12. XML 생성용 Marshaller의 보안 설정 확인

XStreamMarshaller는 편리하지만 역직렬화 기능을 함께 제공합니다.

특히 외부에서 받은 XML을 객체로 변환하는 경우에는 허용하지 않은 타입이 생성되지 않도록 제한해야 합니다.

따라서 다음과 같은 설정을 고려할 수 있습니다.

```java
marshaller.setSupportedClasses(
        Customer.class
);
```

하지만 이 설정 하나만으로 모든 역직렬화 보안 문제가 해결되는 것은 아닙니다.

외부 XML을 역직렬화하는 경우에는 실제 허용 타입과 Converter, XML Parser의 외부 엔티티 설정 등을 함께 검토해야 합니다.

단순한 출력 전용 XML 변환이라면 복잡한 역직렬화 기능을 사용하지 않는 구조도 고려할 수 있습니다.

---

### StaxEventItemWriter와 다른 ItemWriter 비교

지금까지 살펴본 주요 ItemWriter 구현체를 비교하겠습니다.

| 구분 | FlatFileItemWriter | StaxEventItemWriter | JsonFileItemWriter |
|---|---|---|---|
| 출력 형식 | CSV, TXT | XML | JSON |
| 변환 도구 | LineAggregator | Marshaller | JsonObjectMarshaller |
| 데이터 구조 | 행 기반 | 계층형 | 객체·배열 기반 |
| 복잡한 중첩 구조 | 제한적 | 지원 | 지원 |
| 주요 설정 | delimiter, format | marshaller, rootTagName | jsonObjectMarshaller |
| 출력 특성 | 단순한 데이터 교환 | 구조화된 XML 문서 | JSON 문서 |
| 대표 활용 | 정산·대사 파일 | XML 기반 외부 연동 | API·데이터 교환 |

FlatFileItemWriter는 행과 컬럼으로 표현되는 데이터를 기록하는 데 적합합니다.

StaxEventItemWriter는 계층 구조를 가지는 XML 문서를 생성하는 데 적합합니다.

JsonFileItemWriter는 JSON 형식의 데이터를 생성하는 데 적합합니다.

어떤 Writer를 사용할지는 외부 시스템이 요구하는 파일 형식과 데이터 구조에 따라 결정해야 합니다.

---

### 전체 구조

지금까지 살펴본 StaxEventItemWriter의 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["JdbcPagingItemReader"]

    C --> D["Database 조회"]

    D --> E["RowMapper"]

    E --> F["Customer 객체"]

    F --> G["Chunk<Customer>"]

    G --> H["StaxEventItemWriter"]

    H --> I["XStreamMarshaller"]

    I --> J["marshal(Customer)"]

    J --> K["XML 이벤트 생성"]

    K --> L["StartDocument / EndDocument 필터링"]

    L --> M["XMLEventWriter"]

    M --> N["XML Fragment 기록"]

    N --> O["customers 최상위 요소"]

    O --> P["customer.xml"]

    H --> Q["ExecutionContext"]

    Q --> R["재시작 상태 관리"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JdbcPagingItemReader | 데이터베이스에서 고객 데이터 조회 |
| RowMapper | 조회 결과를 Customer 객체로 변환 |
| Chunk | 여러 Customer 객체를 처리 단위로 구성 |
| StaxEventItemWriter | XML 파일 기록 |
| Marshaller | Java 객체를 XML로 직렬화 |
| XStreamMarshaller | XStream 기반 직렬화 수행 |
| XMLEventWriter | XML 이벤트를 출력 스트림에 기록 |
| Resource | 출력 파일 지정 |
| rootTagName | XML 문서의 최상위 요소 지정 |
| overwriteOutput | 기존 출력 파일 덮어쓰기 정책 |
| ExecutionContext | XML 출력 상태 저장 및 재시작 |

핵심은 StaxEventItemWriter가 직접 Java 객체의 필드를 하나씩 XML 문자열로 결합하지 않는다는 점입니다.

객체를 XML로 변환하는 작업은 Marshaller에 위임합니다.

Marshaller가 생성한 XML 이벤트는 XMLEventWriter를 통해 실제 출력 파일에 기록됩니다.

StaxEventItemWriter는 XML 문서 전체의 구조와 출력 리소스를 관리합니다.

---

### 정리

Spring Batch의 `StaxEventItemWriter`는 Java 객체를 XML 파일로 변환하고 기록하는 ItemWriter 구현체입니다.

StaxEventItemReader가 XML을 읽어 Java 객체로 변환한다면, StaxEventItemWriter는 Java 객체를 전달받아 XML 문서로 변환합니다.

이 과정에서 가장 중요한 요소는 Resource, Marshaller, rootTagName입니다.

Resource는 XML 파일의 출력 위치를 결정합니다.

Marshaller는 Java 객체를 XML로 직렬화합니다.

rootTagName은 XML 문서 전체의 최상위 요소를 지정합니다.

이번 예제에서는 Customer 객체를 XML로 변환하기 위해 XStreamMarshaller를 사용했습니다.

```java
marshaller.setAliases(
        Map.of(
                "customer",
                Customer.class
        )
);
```

이 설정은 Customer 객체를 `<customer>`라는 XML 요소로 변환하도록 지정합니다.

반면 다음 설정은 XML 문서 전체를 감싸는 요소를 지정합니다.

```java
.rootTagName("customers")
```

따라서 최종 XML은 다음과 같은 구조를 가집니다.

```xml
<customers>
    <customer>...</customer>
    <customer>...</customer>
    <customer>...</customer>
</customers>
```

StaxEventItemWriter는 Chunk에 포함된 Item을 하나씩 Marshaller에 전달합니다.

Marshaller는 각 Item을 XML로 직렬화합니다.

이때 각 Item의 StartDocument와 EndDocument 이벤트는 필터링하여 하나의 XML 문서 안에 여러 Fragment를 구성할 수 있도록 처리합니다.

또한 StaxEventItemWriter는 ItemStream 기능을 제공하므로 open(), update(), close()를 통해 파일 출력 리소스와 재시작 상태를 관리할 수 있습니다.

하지만 XML 파일은 데이터베이스와 동일한 트랜잭션 기능을 제공하지 않습니다.

따라서 실제 운영 환경에서는 파일 기록과 Job 성공 여부, 외부 시스템 공개 시점을 분리하는 것이 중요합니다.

또한 StaxEventItemWriter는 기본적으로 스레드 안전성을 보장하지 않으므로 멀티스레드 환경에서 하나의 Writer를 공유하는 방식에는 주의해야 합니다.

대용량 XML 파일을 안정적으로 생성하려면 **객체 직렬화 방식, XML 문서 구조, Chunk 처리, 재시작 상태, 파일 덮어쓰기 정책, 트랜잭션, 출력 파일 검증 및 외부 전송 과정까지 함께 고려해야 합니다.**

#### 한 줄 요약

**StaxEventItemWriter는 Spring OXM의 Marshaller를 이용하여 Java 객체를 XML Fragment로 직렬화하고, XMLEventWriter를 통해 여러 Fragment를 하나의 XML 문서에 기록하는 Spring Batch의 XML 기반 ItemWriter로, Resource·Marshaller·rootTagName 설정과 재시작 및 파일 출력 정책을 함께 관리해야 합니다.**

## JsonFlieItemWriter


### Spring Batch JsonFileItemWriter의 개념과 내부 동작 및 JSON 파일 생성 방법

Spring Batch는 다양한 데이터 소스에서 데이터를 읽고 처리한 후, 파일이나 데이터베이스 등의 저장소에 기록하기 위한 여러 ItemWriter 구현체를 제공합니다.

앞서 살펴본 `FlatFileItemWriter`는 Java 객체를 CSV나 고정 길이 텍스트 파일로 변환하는 역할을 담당했습니다.

또한 `StaxEventItemWriter`는 Java 객체를 XML 문서로 직렬화하여 파일에 기록하는 역할을 담당했습니다.

이번에 살펴볼 `JsonFileItemWriter`는 **Java 객체를 JSON 형식의 문자열로 직렬화하고, 여러 객체를 하나의 JSON 파일에 기록하는 ItemWriter 구현체**입니다.

예를 들어 다음과 같은 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "Alice",
        "Kim",
        "1990-01-01"
);
```

이 객체는 다음과 같은 속성을 가지고 있습니다.

| 필드 | 값 |
|---|---|
| id | 1 |
| firstName | Alice |
| lastName | Kim |
| birthDate | 1990-01-01 |

JsonFileItemWriter는 이 객체를 다음과 같은 JSON 형식으로 변환할 수 있습니다.

```json
{
  "id": 1,
  "firstName": "Alice",
  "lastName": "Kim",
  "birthDate": "1990-01-01"
}
```

여러 Customer 객체가 존재한다면 각 객체를 JSON으로 직렬화하고, 하나의 JSON 배열에 기록합니다.

```json
[
  {
    "id": 1,
    "firstName": "Alice",
    "lastName": "Kim",
    "birthDate": "1990-01-01"
  },
  {
    "id": 2,
    "firstName": "Andrew",
    "lastName": "Lee",
    "birthDate": "1992-05-10"
  }
]
```

이러한 처리를 직접 구현하려면 JSON 문자열 생성뿐 아니라 객체 사이의 쉼표 처리, 배열 시작과 종료, 문자 이스케이프, 파일 리소스 관리 등의 작업이 필요합니다.

Spring Batch는 이러한 작업을 `JsonFileItemWriter`를 통해 제공하며, 실제 객체의 JSON 직렬화는 `JsonObjectMarshaller`에 위임합니다.

전체적인 처리 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["Database"] --> B["JdbcPagingItemReader"]

    B --> C["Customer 객체"]

    C --> D["Chunk<Customer>"]

    D --> E["JsonFileItemWriter"]

    E --> F["JsonObjectMarshaller"]

    F --> G["JacksonJsonObjectMarshaller"]

    G --> H["JsonMapper"]

    H --> I["JSON String"]

    I --> J["JSON 배열 구성"]

    J --> K["customer.json"]
```

이번에는 JsonFileItemWriter의 개념, 내부 구조, 주요 API, Jackson 기반 직렬화, 전체 Job 구현 및 실제 운영 환경에서 고려해야 할 사항까지 자세히 살펴보겠습니다.

---

### 개념

#### JsonFileItemWriter란?

`JsonFileItemWriter<T>`는 Java 객체를 JSON 문자열로 직렬화하여 파일에 기록하는 Spring Batch의 ItemWriter 구현체입니다.

객체를 JSON 문자열로 변환하는 과정에서는 `JsonObjectMarshaller<T>`를 사용합니다.

그리고 실제 파일 기록과 출력 상태 관리는 `AbstractFileItemWriter`의 기능을 활용합니다.

대표적인 특징은 다음과 같습니다.

| 구분 | 설명 |
|---|---|
| 구현체 | JsonFileItemWriter |
| 인터페이스 | ItemWriter, ItemStream |
| 입력 데이터 | Java 객체 |
| 출력 데이터 | JSON 파일 |
| 출력 구조 | JSON 배열 |
| 직렬화 인터페이스 | JsonObjectMarshaller |
| Jackson 구현체 | JacksonJsonObjectMarshaller |
| Gson 구현체 | GsonJsonObjectMarshaller |
| 출력 리소스 | WritableResource |
| 기본 파일 생성 정책 | 신규 실행 시 기존 파일 삭제 |
| 추가 쓰기 | append 지원 |
| 재시작 | ExecutionContext 기반 지원 |
| 스레드 안전성 | 보장하지 않음 |

JsonFileItemWriter는 Spring Batch 4.1부터 제공되었습니다.

Spring Batch 5.x와 6.x에서도 사용할 수 있지만, 패키지 및 Jackson 의존성에는 차이가 있습니다.

Spring Batch 6.x에서는 JSON 관련 구현체가 다음 패키지에 위치합니다.

```java
org.springframework.batch.infrastructure.item.json
```

그리고 Spring Batch 6.x는 기본 JSON 처리 기술로 Jackson 3를 사용합니다.

---

### ItemReader와 ItemWriter의 처리 방향

Spring Batch의 Reader와 Writer는 데이터 변환 방향이 다릅니다.

#### JsonItemReader

`JsonItemReader`는 JSON 문서를 읽어 Java 객체로 변환합니다.

```text
JSON
    │
    ▼
JacksonJsonObjectReader
    │
    ▼
Customer 객체
```

예를 들어 다음 JSON 데이터를 읽습니다.

```json
{
  "id": 1,
  "firstName": "Alice"
}
```

그리고 다음과 같은 객체로 변환합니다.

```java
Customer customer = ...;
```

#### JsonFileItemWriter

반대로 JsonFileItemWriter는 Java 객체를 JSON 문자열로 변환합니다.

```text
Customer 객체
    │
    ▼
JacksonJsonObjectMarshaller
    │
    ▼
JSON String
    │
    ▼
customer.json
```

두 구현체를 비교하면 다음과 같습니다.

| 구분 | JsonItemReader | JsonFileItemWriter |
|---|---|---|
| 처리 방향 | JSON → Java 객체 | Java 객체 → JSON |
| 주요 작업 | 역직렬화 | 직렬화 |
| 핵심 구현체 | JsonObjectReader | JsonObjectMarshaller |
| Jackson 구현체 | JacksonJsonObjectReader | JacksonJsonObjectMarshaller |
| 최종 결과 | Java 객체 | JSON 파일 |
| 핵심 메서드 | read() | write() |

이처럼 동일한 JSON 데이터를 다루더라도 읽기와 쓰기에서는 서로 다른 객체 변환 기능을 사용합니다.

---

### 왜 JsonFileItemWriter를 사용하는가?

#### 1. 객체를 JSON 파일로 손쉽게 변환하기 위해

일반적으로 Java 객체를 JSON 문자열로 변환하려면 Jackson의 JSON 매핑 기능을 사용할 수 있습니다.

Spring Batch 6.x에서 사용하는 Jackson 3에서는 `JsonMapper`를 이용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
JsonMapper jsonMapper =
        new JsonMapper();

String json =
        jsonMapper.writeValueAsString(customer);
```

이러한 방식으로 객체를 JSON 문자열로 변환할 수 있습니다.

하지만 JSON 파일에는 여러 객체가 들어갈 수 있습니다.

따라서 직접 파일을 생성한다면 다음 작업도 필요합니다.

- 출력 파일 생성
- JSON 배열 시작
- Item별 JSON 직렬화
- 객체 사이의 쉼표 삽입
- JSON 배열 종료
- 출력 리소스 정리
- 장애 발생 시 출력 상태 복원

JsonFileItemWriter는 이러한 파일 기록 과정을 관리합니다.

개발자는 어떤 객체를 어떤 파일에 기록할지 설정하면 됩니다.

#### 2. 대량 데이터를 Chunk 단위로 기록하기 위해

예를 들어 데이터베이스에 100만 건의 Customer 데이터가 있다고 가정하겠습니다.

모든 데이터를 조회하여 List로 만든 후 JSON으로 변환하면 메모리 사용량이 증가할 수 있습니다.

반면 Spring Batch에서는 일정한 크기로 나누어 처리할 수 있습니다.

```text
Database
    │
    ▼
Customer 100건 조회
    │
    ▼
Chunk<Customer>
    │
    ▼
JsonFileItemWriter
    │
    ▼
JSON 파일에 기록
```

이러한 작업을 반복하여 하나의 JSON 파일을 생성할 수 있습니다.

JsonFileItemWriter는 전체 Customer 객체를 하나의 List에 모아 최종 JSON 문자열을 생성하는 방식이 아니라, Chunk에 포함된 Item을 순차적으로 직렬화하여 기록합니다.

따라서 대량 데이터를 파일로 출력하는 작업에 활용할 수 있습니다.

#### 3. 다양한 데이터 소스를 JSON으로 변환하기 위해

JsonFileItemWriter는 특정 ItemReader와 결합되어 있지 않습니다.

따라서 다양한 데이터 소스를 JSON 파일로 변환할 수 있습니다.

| ItemReader | ItemWriter | 활용 |
|---|---|---|
| JdbcPagingItemReader | JsonFileItemWriter | DB → JSON |
| JpaPagingItemReader | JsonFileItemWriter | JPA → JSON |
| FlatFileItemReader | JsonFileItemWriter | CSV → JSON |
| StaxEventItemReader | JsonFileItemWriter | XML → JSON |
| JsonItemReader | JsonFileItemWriter | JSON 구조 변환 |

이번 예제에서는 `JdbcPagingItemReader`를 사용하겠습니다.

---

### JsonFileItemWriter의 클래스 구조

JsonFileItemWriter는 `AbstractFileItemWriter<T>`를 상속합니다.

AbstractFileItemWriter는 파일 기반 ItemWriter에서 공통적으로 필요한 기능을 제공합니다.

대표적으로 다음 기능을 관리합니다.

- Resource
- Encoding
- 파일 추가 쓰기
- 기존 파일 삭제 여부
- 빈 파일 삭제 여부
- Header 및 Footer
- 출력 상태 저장
- 파일 리소스 초기화 및 종료

JsonFileItemWriter는 이러한 기능을 활용하면서 JSON 형식에 필요한 처리 로직을 추가합니다.

전체적인 상속 관계는 다음과 같습니다.

```mermaid
classDiagram
    class ItemWriter {
        <<interface>>
        +write(Chunk) void
    }

    class ItemStream {
        <<interface>>
        +open(ExecutionContext)
        +update(ExecutionContext)
        +close()
    }

    class AbstractFileItemWriter {
        -WritableResource resource
        -String encoding
        -boolean append
        -boolean saveState
        +open(ExecutionContext)
        +write(Chunk)
        +update(ExecutionContext)
        +close()
        +doWrite(Chunk) String
    }

    class JsonFileItemWriter {
        -JsonObjectMarshaller jsonObjectMarshaller
        +doWrite(Chunk) String
    }

    class JsonObjectMarshaller {
        <<interface>>
        +marshal(T item) String
    }

    class JacksonJsonObjectMarshaller {
        -JsonMapper jsonMapper
        +marshal(T item) String
    }

    ItemWriter <|.. AbstractFileItemWriter
    ItemStream <|.. AbstractFileItemWriter

    AbstractFileItemWriter <|-- JsonFileItemWriter

    JsonFileItemWriter --> JsonObjectMarshaller

    JsonObjectMarshaller <|.. JacksonJsonObjectMarshaller
```

여기서 핵심적인 클래스는 세 가지입니다.

첫 번째는 **JsonFileItemWriter**입니다.

Chunk에 포함된 Item을 전달받고, JSON 파일의 전체 출력 구조를 관리합니다.

두 번째는 **JsonObjectMarshaller**입니다.

Java 객체를 JSON 문자열로 변환하기 위한 인터페이스입니다.

세 번째는 **JacksonJsonObjectMarshaller**입니다.

Jackson의 JSON 매핑 기능을 이용하여 객체를 JSON 문자열로 변환합니다.

각각의 역할을 자세히 살펴보겠습니다.

---

### JsonObjectMarshaller

#### 기본 개념

`JsonObjectMarshaller<T>`는 Java 객체를 JSON 문자열로 변환하기 위한 전략 인터페이스입니다.

핵심 메서드는 다음과 같습니다.

```java
public interface JsonObjectMarshaller<T> {

    String marshal(T item);
}
```

객체 하나를 입력받고 JSON 문자열을 반환합니다.

예를 들어 다음 Customer 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "Alice",
        "Kim",
        "1990-01-01"
);
```

JsonObjectMarshaller의 marshal()을 호출합니다.

```java
String json =
        jsonObjectMarshaller.marshal(customer);
```

반환 결과는 다음과 같은 JSON 문자열입니다.

```json
{"id":1,"firstName":"Alice","lastName":"Kim","birthDate":"1990-01-01"}
```

여기서 중요한 것은 **JsonObjectMarshaller가 실제 파일에 데이터를 기록하지 않는다는 사실**입니다.

JsonObjectMarshaller는 객체를 JSON 문자열로 변환하는 역할만 담당합니다.

실제 파일 기록은 JsonFileItemWriter가 수행합니다.

#### 처리 구조

```mermaid
flowchart TD
    A["Customer 객체"] --> B["JsonObjectMarshaller"]

    B --> C["marshal(Customer)"]

    C --> D["JSON String"]

    D --> E["JsonFileItemWriter"]

    E --> F["customer.json"]
```

이러한 구조는 객체 직렬화 방식과 파일 기록 기능을 분리하기 위한 설계입니다.

따라서 다른 JSON 직렬화 라이브러리를 사용하더라도 JsonFileItemWriter의 파일 출력 기능을 그대로 활용할 수 있습니다.

---

### JacksonJsonObjectMarshaller

#### 기본 개념

`JacksonJsonObjectMarshaller<T>`는 JsonObjectMarshaller 인터페이스의 Jackson 기반 구현체입니다.

Jackson은 Java 객체를 JSON으로 직렬화하거나, JSON을 Java 객체로 역직렬화하는 기능을 제공합니다.

Spring Batch 6.x에서는 Jackson 3 기반 구현체를 사용합니다.

대표적인 사용 방법은 다음과 같습니다.

```java
JacksonJsonObjectMarshaller<Customer> marshaller =
        new JacksonJsonObjectMarshaller<>();
```

이 객체는 내부적으로 Jackson의 JsonMapper를 이용하여 Customer 객체를 JSON 문자열로 변환합니다.

```java
String json =
        marshaller.marshal(customer);
```

#### JsonMapper의 역할

Jackson 3에서 JsonMapper는 Java 객체를 JSON 형식으로 변환하는 기능을 제공합니다.

대표적인 메서드는 다음과 같습니다.

```java
jsonMapper.writeValueAsString(object);
```

예를 들어 다음과 같이 사용할 수 있습니다.

```java
Customer customer = new Customer(
        1L,
        "Alice",
        "Kim",
        "1990-01-01"
);

JsonMapper jsonMapper =
        new JsonMapper();

String json =
        jsonMapper.writeValueAsString(customer);
```

결과는 다음과 같습니다.

```json
{"id":1,"firstName":"Alice","lastName":"Kim","birthDate":"1990-01-01"}
```

이러한 객체 직렬화 기능을 Spring Batch의 ItemWriter 구조에 연결하는 구현체가 JacksonJsonObjectMarshaller입니다.

#### 내부 동작

JacksonJsonObjectMarshaller의 핵심 동작을 단순화하면 다음과 같습니다.

```java
// 핵심 동작을 설명하기 위한 의사 코드

public String marshal(Customer customer) {

    return jsonMapper.writeValueAsString(customer);
}
```

실제 구현에서는 Jackson의 예외 처리와 설정된 JsonMapper의 동작이 적용됩니다.

핵심은 Java 객체 하나를 JSON 문자열 하나로 변환한다는 것입니다.

---

### JsonFileItemWriter의 내부 처리 과정

이제 Spring Batch의 Step에서 JsonFileItemWriter가 호출되는 과정을 살펴보겠습니다.

예를 들어 다음과 같은 Chunk가 있다고 가정하겠습니다.

```text
Chunk<Customer>

Customer 1
Customer 2
Customer 3
```

Spring Batch는 JsonFileItemWriter의 write()를 호출합니다.

```java
writer.write(chunk);
```

JsonFileItemWriter는 Chunk에 포함된 Item을 하나씩 처리합니다.

각 Item을 JacksonJsonObjectMarshaller에 전달합니다.

```text
Customer 1
    │
    ▼
marshal()
    │
    ▼
JSON String 1

Customer 2
    │
    ▼
marshal()
    │
    ▼
JSON String 2

Customer 3
    │
    ▼
marshal()
    │
    ▼
JSON String 3
```

이후 생성된 JSON 문자열들을 하나의 JSON 배열에 기록합니다.

#### 전체 실행 흐름

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Writer as JsonFileItemWriter
    participant Marshaller as JacksonJsonObjectMarshaller
    participant Mapper as JsonMapper
    participant File as customer.json

    Step->>Writer: open(ExecutionContext)

    Writer->>File: JSON 출력 파일 준비

    Step->>Writer: write(Chunk<Customer>)

    loop Chunk에 포함된 Customer
        Writer->>Marshaller: marshal(Customer)

        Marshaller->>Mapper: writeValueAsString(Customer)

        Mapper-->>Marshaller: JSON String

        Marshaller-->>Writer: JSON String

        Writer->>Writer: JSON 배열 형식 구성
    end

    Writer->>File: JSON 데이터 기록

    Step->>Writer: update(ExecutionContext)

    Step->>Writer: close()

    Writer->>File: 출력 리소스 정리
```

이 과정에서 중요한 것은 JsonFileItemWriter가 Item을 하나씩 JSON 문자열로 직렬화하면서도 최종적으로는 하나의 JSON 배열을 만든다는 사실입니다.

---

### JsonFileItemWriter의 출력 구조

JsonFileItemWriter는 여러 Item을 JSON 배열 형태로 기록합니다.

예를 들어 다음 세 개의 Customer 객체가 있다고 가정하겠습니다.

```text
Customer 1
Customer 2
Customer 3
```

최종 JSON 파일은 개념적으로 다음 구조를 가집니다.

```json
[
  {
    "id": 1,
    "firstName": "Alice"
  },
  {
    "id": 2,
    "firstName": "Andrew"
  },
  {
    "id": 3,
    "firstName": "Amy"
  }
]
```

여기서 `[`와 `]`는 JSON 배열의 시작과 끝을 나타냅니다.

각 Customer 객체는 `{}`로 표현됩니다.

각 객체 사이에는 쉼표가 필요합니다.

#### JSON 배열과 JSON Lines의 차이

여기서 한 가지 구분해야 할 점이 있습니다.

일반적인 JSON 배열과 JSON Lines는 서로 다른 출력 형식입니다.

**JSON 배열**

```json
[
  {"id":1,"name":"Alice"},
  {"id":2,"name":"Andrew"},
  {"id":3,"name":"Amy"}
]
```

**JSON Lines**

```jsonl
{"id":1,"name":"Alice"}
{"id":2,"name":"Andrew"}
{"id":3,"name":"Amy"}
```

JSON Lines는 각 줄에 독립적인 JSON 객체를 기록하는 형식입니다.

반면 JsonFileItemWriter는 하나의 JSON 배열을 생성합니다.

따라서 외부 시스템이 JSON Lines를 요구한다면 JsonFileItemWriter와 다른 출력 전략이 필요합니다.

Spring Batch 6.1에서는 `JsonLineAggregator`가 추가되어 `FlatFileItemWriter`로 JSON Lines 형식을 생성할 수 있습니다.

이 차이는 이후 실무 활용에서 다시 살펴보겠습니다.

---

### JsonFileItemWriterBuilder의 주요 API

Spring Batch는 JsonFileItemWriter를 생성하기 위한 Builder를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new JsonFileItemWriterBuilder<Customer>()
        .name("customerJsonWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer.json"
                )
        )
        .jsonObjectMarshaller(
                new JacksonJsonObjectMarshaller<>()
        )
        .encoding("UTF-8")
        .shouldDeleteIfExists(true)
        .shouldDeleteIfEmpty(true)
        .saveState(true)
        .build();
```

주요 API는 다음과 같습니다.

| API | 역할 |
|---|---|
| `name()` | Writer 이름 지정 |
| `resource()` | 출력 파일 지정 |
| `jsonObjectMarshaller()` | JSON 직렬화 구현체 지정 |
| `append()` | 기존 파일에 내용 추가 여부 |
| `headerCallback()` | 파일 Header 처리 |
| `footerCallback()` | 파일 Footer 처리 |
| `shouldDeleteIfExists()` | 기존 파일 삭제 여부 |
| `shouldDeleteIfEmpty()` | 데이터가 없는 출력 파일 삭제 여부 |
| `encoding()` | 문자 인코딩 설정 |
| `lineSeparator()` | 줄바꿈 문자 지정 |
| `saveState()` | ExecutionContext 상태 저장 여부 |
| `transactional()` | 트랜잭션 연계 출력 처리 |
| `forceSync()` | 파일 변경 내용의 디스크 동기화 |
| `build()` | JsonFileItemWriter 생성 |

이 중 가장 중요한 설정은 Resource와 JsonObjectMarshaller입니다.

---

### resource()

`resource()`는 데이터를 기록할 JSON 파일의 위치를 지정합니다.

```java
.resource(
        new FileSystemResource(
                "build/output/customer.json"
        )
)
```

이번 예제에서는 다음 위치에 파일을 생성합니다.

```text
build/output/customer.json
```

JsonFileItemWriter는 쓰기 가능한 Resource를 필요로 합니다.

따라서 실제 파일 시스템에 기록하는 경우 `FileSystemResource`를 사용할 수 있습니다.

출력 디렉터리는 미리 생성하는 것이 좋습니다.

```java
Files.createDirectories(
        Path.of("build/output")
);
```

실무에서는 출력 파일을 `src/main/resources`보다 별도의 디렉터리에 생성하는 것이 적합합니다.

애플리케이션을 실행 가능한 JAR로 패키징하면 Classpath에 포함된 리소스를 일반적인 파일처럼 수정하기 어렵기 때문입니다.

---

### jsonObjectMarshaller()

`jsonObjectMarshaller()`는 객체를 JSON으로 변환할 Marshaller를 지정합니다.

```java
.jsonObjectMarshaller(
        new JacksonJsonObjectMarshaller<>()
)
```

이 설정을 통해 Spring Batch는 Jackson을 이용하여 객체를 JSON 문자열로 변환합니다.

다른 JSON 직렬화 구현체를 사용할 수도 있습니다.

예를 들어 Gson 기반 구현체를 사용할 수 있습니다.

```java
.jsonObjectMarshaller(
        new GsonJsonObjectMarshaller<>()
)
```

따라서 JSON 변환에 사용할 라이브러리를 선택할 수 있습니다.

다만 사용하는 라이브러리에 따라 날짜, null, Enum, 숫자 등의 직렬화 결과가 달라질 수 있습니다.

외부 시스템과 파일 구조를 계약했다면 실제 생성 결과를 테스트해야 합니다.

---

### append()

`append()`는 기존 파일에 내용을 추가할지 결정하는 설정입니다.

기본값은 false입니다.

```java
.append(false)
```

새로운 Job 실행에서 기존 파일에 이어 쓰지 않도록 설정합니다.

반면 다음과 같이 설정할 수 있습니다.

```java
.append(true)
```

이 설정은 기존 파일의 내용을 유지하면서 새로운 출력을 추가하는 기능을 활성화합니다.

하지만 JSON에서는 주의해야 합니다.

기존 JSON 파일이 다음과 같다고 가정하겠습니다.

```json
[
  {"id":1},
  {"id":2}
]
```

이 파일의 마지막에 새로운 JSON 객체를 단순히 추가한다면 다음과 같은 잘못된 구조가 만들어질 수 있습니다.

```text
[
  {"id":1},
  {"id":2}
]
{"id":3}
```

이것은 정상적인 하나의 JSON 문서가 아닙니다.

JsonFileItemWriter는 JSON 배열을 구성하는 구현체이므로, 단순한 텍스트 추가와 JSON 배열의 논리적인 확장을 동일하게 이해해서는 안 됩니다.

따라서 기존 JSON 파일에 데이터를 추가해야 한다면 실제 Writer의 추가 쓰기 동작을 검증하고, 최종 파일이 유효한 JSON인지 확인해야 합니다.

운영 환경에서 안정성이 중요하다면 **기존 JSON을 직접 수정하기보다 새로운 JSON 파일을 생성한 뒤 교체하는 방식**도 고려할 수 있습니다.

---

### shouldDeleteIfExists()

`shouldDeleteIfExists()`는 기존 파일의 삭제 여부를 결정합니다.

기본값은 true입니다.

```java
.shouldDeleteIfExists(true)
```

새로운 Job 실행에서 동일한 파일이 존재하면 기존 파일을 삭제하고 다시 생성하도록 설정합니다.

예를 들어 기존 파일이 다음과 같다고 가정하겠습니다.

```json
[
  {"id":1}
]
```

새로운 실행에서 ID가 2인 Customer를 기록한다면 기존 파일을 교체할 수 있습니다.

```json
[
  {"id":2}
]
```

이 설정은 매번 새로운 결과 파일을 생성하는 배치에서 유용합니다.

반면 기존 파일을 보호해야 한다면 다음과 같이 설정할 수 있습니다.

```java
.shouldDeleteIfExists(false)
```

다만 append도 false라면 기존 파일이 존재하는 경우 Writer 초기화 과정에서 예외가 발생할 수 있습니다.

따라서 shouldDeleteIfExists와 append는 함께 고려해야 합니다.

---

### shouldDeleteIfEmpty()

`shouldDeleteIfEmpty()`는 실제로 기록할 데이터가 없는 경우 출력 파일을 삭제할지 결정합니다.

기본값은 false입니다.

```java
.shouldDeleteIfEmpty(true)
```

예를 들어 Customer 조회 결과가 0건이라고 가정하겠습니다.

```text
JdbcPagingItemReader
        │
        ▼
조회 결과 0건
        │
        ▼
read() → null
```

이 경우 Writer에 기록할 Customer 객체가 존재하지 않습니다.

따라서 shouldDeleteIfEmpty(true)를 설정하면 실제 데이터 행이 기록되지 않은 출력 파일을 종료 시 삭제할 수 있습니다.

이 기능은 데이터가 존재할 때만 외부 시스템에 파일을 전달해야 하는 작업에서 유용합니다.

예를 들어 특정 날짜의 정산 대상이 없다면 JSON 파일 자체를 생성하지 않도록 구성할 수 있습니다.

---

### headerCallback()과 footerCallback()

JsonFileItemWriter는 Header 및 Footer Callback을 제공합니다.

```java
.headerCallback(...)
```

```java
.footerCallback(...)
```

이 기능은 파일의 시작 또는 종료 시 추가적인 내용을 기록하기 위한 기능입니다.

하지만 JSON은 구조가 정해진 데이터 형식입니다.

따라서 임의의 문자열을 Header나 Footer에 삽입하면 유효하지 않은 JSON이 만들어질 수 있습니다.

예를 들어 다음 구조는 정상적인 JSON이 아닙니다.

```text
CUSTOMER EXPORT

[
  {"id":1},
  {"id":2}
]
```

JSON 문서 앞에 별도의 문자열이 존재하기 때문입니다.

만약 JSON 파일에 생성일, 시스템명, 처리 건수 등의 메타데이터가 필요하다면 다음과 같은 구조를 고려할 수 있습니다.

```json
{
  "metadata": {
    "system": "batch-system",
    "count": 2
  },
  "customers": [
    {
      "id": 1
    },
    {
      "id": 2
    }
  ]
}
```

다만 JsonFileItemWriter는 기본적으로 JSON 배열을 생성합니다.

따라서 위와 같은 객체 형태의 최상위 구조를 만들려면 별도의 JSON 출력 전략을 설계해야 합니다.

Header/Footer Callback에 문자열만 추가해서 자동으로 이러한 구조가 만들어지는 것은 아닙니다.

---

### 예제: 데이터베이스의 Customer 데이터를 JSON 파일로 변환하기

이번에는 실제 Spring Batch Job을 구현하겠습니다.

이전에 살펴본 XML 출력과 동일하게 JdbcPagingItemReader를 사용하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구현합니다.

1. Customer 테이블을 생성합니다.
2. Customer 데이터 110건을 입력합니다.
3. firstName이 대문자 A로 시작하는 고객만 조회합니다.
4. JdbcPagingItemReader로 데이터를 읽습니다.
5. RowMapper로 Customer 객체를 생성합니다.
6. JsonFileItemWriter로 JSON 파일을 생성합니다.
7. JacksonJsonObjectMarshaller를 사용합니다.
8. 출력 파일은 `build/output/customer.json`에 생성합니다.
9. 생성된 JSON 배열의 데이터 개수를 확인합니다.

이번 예제는 Spring Boot 4.0.x와 Spring Batch 6.0.x를 기준으로 작성합니다.

Spring Batch 6.1에서 추가된 JSON Lines 기능은 뒤에서 별도로 설명하겠습니다.

---

#### 1. 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       │
     │       ├── domain
     │       │   └── Customer.java
     │       │
     │       └── config
     │           └── JsonWriterBatchConfig.java
     │
     └── resources
         ├── application.yml
         ├── schema.sql
         └── data.sql

build
 └── output
     └── customer.json
```

---

#### 2. Gradle 의존성 설정

Spring Batch와 Jackson을 사용하기 위한 의존성을 추가합니다.

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.0.10'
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

    implementation 'org.springframework.boot:spring-boot-starter-jackson'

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
| spring-boot-starter-jackson | Jackson 3 기반 JSON 처리 |
| h2 | 예제 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 |

Spring Batch 6.x는 기본적으로 Jackson 3를 지원합니다.

따라서 이전 Spring Batch 5.x에서 사용한 Jackson 2의 ObjectMapper와 구분해야 합니다.

---

#### 3. Customer 테이블 생성

`schema.sql` 파일을 작성합니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE NOT NULL
);
```

이번 예제에서 사용하는 컬럼은 다음과 같습니다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | BIGINT | 고객 ID |
| first_name | VARCHAR | 이름 |
| last_name | VARCHAR | 성 |
| birth_date | DATE | 생년월일 |

---

#### 4. Customer 데이터 생성

H2의 SYSTEM_RANGE를 이용하여 Customer 데이터 110건을 생성하겠습니다.

`data.sql` 파일을 작성합니다.

```sql
INSERT INTO customer (
    id,
    first_name,
    last_name,
    birth_date
)
SELECT
    X,
    CASE
        WHEN X IN (7, 23, 44, 81, 105)
        THEN CONCAT('Alice', X)
        ELSE CONCAT('User', X)
    END,
    CONCAT('Family', X),
    DATEADD('DAY', X, DATE '1990-01-01')
FROM SYSTEM_RANGE(1, 110);
```

이 SQL은 110건의 데이터를 생성합니다.

그중 다섯 건은 이름이 Alice로 시작하도록 구성했습니다.

다음 SQL로 조회할 수 있습니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
WHERE first_name LIKE 'A%'
ORDER BY id;
```

예상 조회 결과는 다음과 같습니다.

| ID | FIRST_NAME | LAST_NAME | BIRTH_DATE |
|---:|---|---|---|
| 7 | Alice7 | Family7 | 1990-01-08 |
| 23 | Alice23 | Family23 | 1990-01-24 |
| 44 | Alice44 | Family44 | 1990-02-14 |
| 81 | Alice81 | Family81 | 1990-03-23 |
| 105 | Alice105 | Family105 | 1990-04-16 |

이 다섯 건을 JSON 파일에 기록하겠습니다.

---

#### 5. Customer 클래스 생성

Customer 클래스를 생성합니다.

이번 예제에서는 JSON으로 내보낼 날짜 형식을 명확하게 유지하기 위해 birthDate를 문자열로 정의하겠습니다.

```java
package com.example.batch.domain;

public record Customer(
        Long id,
        String firstName,
        String lastName,
        String birthDate
) {
}
```

Java Record를 이용하여 불변 데이터 객체를 정의했습니다.

이 구조는 JSON 출력 전용 DTO로 활용하기 좋습니다.

고객 데이터는 다음과 같이 생성됩니다.

```java
Customer customer = new Customer(
        7L,
        "Alice7",
        "Family7",
        "1990-01-08"
);
```

Jackson은 Record의 구성 요소를 JSON 프로퍼티로 변환할 수 있습니다.

따라서 다음 JSON으로 직렬화할 수 있습니다.

```json
{
  "id": 7,
  "firstName": "Alice7",
  "lastName": "Family7",
  "birthDate": "1990-01-08"
}
```

실제 도메인 모델에서는 LocalDate를 유지하면서 JSON 출력 단계에서 날짜 형식을 변환하는 방법도 사용할 수 있습니다.

이번에는 JSON 파일 생성 흐름에 집중하기 위해 문자열을 사용하겠습니다.

---

#### 6. JdbcPagingItemReader 생성

이제 데이터베이스에서 Customer 데이터를 조회할 Reader를 생성하겠습니다.

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> customerReader(
        DataSource dataSource
) throws Exception {

    return new JdbcPagingItemReaderBuilder<Customer>()
            .name("customerJdbcPagingReader")
            .dataSource(dataSource)
            .pageSize(10)
            .selectClause("""
                    SELECT
                        id,
                        first_name,
                        last_name,
                        birth_date
                    """)
            .fromClause("""
                    FROM customer
                    """)
            .whereClause("""
                    WHERE first_name LIKE :firstName
                    """)
            .sortKeys(
                    Map.of(
                            "id",
                            Order.ASCENDING
                    )
            )
            .parameterValues(
                    Map.of(
                            "firstName",
                            "A%"
                    )
            )
            .rowMapper(
                    (rs, rowNum) -> new Customer(
                            rs.getLong("id"),
                            rs.getString("first_name"),
                            rs.getString("last_name"),
                            rs.getDate("birth_date")
                                    .toLocalDate()
                                    .toString()
                    )
            )
            .saveState(true)
            .build();
}
```

여기서 중요한 설정은 다음과 같습니다.

**Page Size**

```java
.pageSize(10)
```

데이터를 페이지 단위로 조회합니다.

**조회 조건**

```java
.whereClause("""
        WHERE first_name LIKE :firstName
        """)
```

**파라미터 설정**

```java
.parameterValues(
        Map.of(
                "firstName",
                "A%"
        )
)
```

이름이 대문자 A로 시작하는 Customer만 조회합니다.

**정렬 기준**

```java
.sortKeys(
        Map.of(
                "id",
                Order.ASCENDING
        )
)
```

JdbcPagingItemReader에서는 안정적인 페이징을 위해 고유한 Sort Key를 지정하는 것이 중요합니다.

**RowMapper**

```java
.rowMapper(
        (rs, rowNum) -> new Customer(
                rs.getLong("id"),
                rs.getString("first_name"),
                rs.getString("last_name"),
                rs.getDate("birth_date")
                        .toLocalDate()
                        .toString()
        )
)
```

ResultSet의 값을 Customer 객체로 변환합니다.

날짜는 ISO-8601 형식의 문자열로 변환합니다.

예를 들어 다음과 같습니다.

```text
1990-01-08
```

이제 Reader는 다섯 개의 Customer 객체를 반환합니다.

---

#### 7. JacksonJsonObjectMarshaller 생성

이번에는 JsonObjectMarshaller를 생성하겠습니다.

```java
@Bean
public JacksonJsonObjectMarshaller<Customer>
customerJsonMarshaller() {

    return new JacksonJsonObjectMarshaller<>();
}
```

JacksonJsonObjectMarshaller는 Jackson의 JSON 직렬화 기능을 사용합니다.

따라서 Customer 객체를 JSON 문자열로 변환할 수 있습니다.

예를 들어 다음과 같은 객체가 전달되었다고 가정하겠습니다.

```java
Customer customer = new Customer(
        7L,
        "Alice7",
        "Family7",
        "1990-01-08"
);
```

Marshaller는 이 객체를 다음과 같은 문자열로 변환할 수 있습니다.

```json
{"id":7,"firstName":"Alice7","lastName":"Family7","birthDate":"1990-01-08"}
```

이 문자열이 JsonFileItemWriter에 전달됩니다.

---

#### 8. JsonFileItemWriter 생성

이제 핵심인 JsonFileItemWriter를 생성하겠습니다.

```java
@Bean
public JsonFileItemWriter<Customer> customerJsonWriter(
        JacksonJsonObjectMarshaller<Customer> marshaller
) throws IOException {

    Files.createDirectories(
            Path.of("build/output")
    );

    return new JsonFileItemWriterBuilder<Customer>()
            .name("customerJsonWriter")
            .resource(
                    new FileSystemResource(
                            "build/output/customer.json"
                    )
            )
            .jsonObjectMarshaller(marshaller)
            .encoding("UTF-8")
            .shouldDeleteIfExists(true)
            .shouldDeleteIfEmpty(true)
            .saveState(true)
            .build();
}
```

각 설정의 의미를 살펴보겠습니다.

**name()**

```java
.name("customerJsonWriter")
```

Writer의 이름을 지정합니다.

**resource()**

```java
.resource(
        new FileSystemResource(
                "build/output/customer.json"
        )
)
```

JSON 출력 파일의 경로를 지정합니다.

**jsonObjectMarshaller()**

```java
.jsonObjectMarshaller(marshaller)
```

Customer 객체를 JSON으로 직렬화할 Marshaller를 설정합니다.

**encoding()**

```java
.encoding("UTF-8")
```

JSON 파일의 문자 인코딩을 UTF-8로 지정합니다.

**shouldDeleteIfExists()**

```java
.shouldDeleteIfExists(true)
```

새로운 Job 실행에서 기존 파일을 삭제하고 새로 생성할 수 있도록 설정합니다.

**shouldDeleteIfEmpty()**

```java
.shouldDeleteIfEmpty(true)
```

실제 기록할 데이터가 없는 경우 출력 파일을 삭제하도록 설정합니다.

**saveState()**

```java
.saveState(true)
```

재시작을 위해 Writer의 출력 상태를 ExecutionContext에 저장합니다.

---

#### 9. Job과 Step 전체 구성

이제 JdbcPagingItemReader와 JsonFileItemWriter를 하나의 Step으로 연결하겠습니다.

Chunk Size는 5로 설정합니다.

```java
.<Customer, Customer>chunk(5)
```

다음은 전체 설정 코드입니다.

```java
package com.example.batch.config;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import javax.sql.DataSource;

import com.example.batch.domain.Customer;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.Order;
import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;

import org.springframework.batch.infrastructure.item.json.JacksonJsonObjectMarshaller;
import org.springframework.batch.infrastructure.item.json.JsonFileItemWriter;
import org.springframework.batch.infrastructure.item.json.builder.JsonFileItemWriterBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.FileSystemResource;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class JsonWriterBatchConfig {

    @Bean
    public Job customerJsonJob(
            JobRepository jobRepository,
            Step customerJsonStep
    ) {

        return new JobBuilder(
                "customerJsonJob",
                jobRepository
        )
                .start(customerJsonStep)
                .build();
    }

    @Bean
    public Step customerJsonStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            JdbcPagingItemReader<Customer> customerReader,
            JsonFileItemWriter<Customer> customerJsonWriter
    ) {

        return new StepBuilder(
                "customerJsonStep",
                jobRepository
        )
                .<Customer, Customer>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerJsonWriter)
                .build();
    }

    @Bean
    @StepScope
    public JdbcPagingItemReader<Customer> customerReader(
            DataSource dataSource
    ) throws Exception {

        return new JdbcPagingItemReaderBuilder<Customer>()
                .name("customerJdbcPagingReader")
                .dataSource(dataSource)
                .pageSize(10)
                .selectClause("""
                        SELECT
                            id,
                            first_name,
                            last_name,
                            birth_date
                        """)
                .fromClause("""
                        FROM customer
                        """)
                .whereClause("""
                        WHERE first_name LIKE :firstName
                        """)
                .sortKeys(
                        Map.of(
                                "id",
                                Order.ASCENDING
                        )
                )
                .parameterValues(
                        Map.of(
                                "firstName",
                                "A%"
                        )
                )
                .rowMapper(
                        (rs, rowNum) -> new Customer(
                                rs.getLong("id"),
                                rs.getString("first_name"),
                                rs.getString("last_name"),
                                rs.getDate("birth_date")
                                        .toLocalDate()
                                        .toString()
                        )
                )
                .saveState(true)
                .build();
    }

    @Bean
    public JacksonJsonObjectMarshaller<Customer>
    customerJsonMarshaller() {

        return new JacksonJsonObjectMarshaller<>();
    }

    @Bean
    public JsonFileItemWriter<Customer> customerJsonWriter(
            JacksonJsonObjectMarshaller<Customer> marshaller
    ) throws IOException {

        Files.createDirectories(
                Path.of("build/output")
        );

        return new JsonFileItemWriterBuilder<Customer>()
                .name("customerJsonWriter")
                .resource(
                        new FileSystemResource(
                                "build/output/customer.json"
                        )
                )
                .jsonObjectMarshaller(marshaller)
                .encoding("UTF-8")
                .shouldDeleteIfExists(true)
                .shouldDeleteIfEmpty(true)
                .saveState(true)
                .build();
    }
}
```

전체 구조를 살펴보면 다음과 같습니다.

```mermaid
flowchart TD
    A["customerJsonJob"] --> B["customerJsonStep"]

    B --> C["JdbcPagingItemReader"]

    C --> D["Customer 데이터 조회"]

    D --> E["RowMapper"]

    E --> F["Customer 객체 5건"]

    F --> G["Chunk<Customer>"]

    G --> H["JsonFileItemWriter"]

    H --> I["JacksonJsonObjectMarshaller"]

    I --> J["JsonMapper"]

    J --> K["JSON String"]

    K --> L["JSON 배열 구성"]

    L --> M["customer.json"]
```

---

#### 10. Spring Boot 설정

`application.yml` 파일을 작성합니다.

```yaml
spring:
  application:
    name: spring-batch-json-writer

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

이번 예제에서는 H2를 사용합니다.

`schema.sql`과 `data.sql`을 이용하여 Customer 테이블과 데이터를 생성합니다.

Spring Batch의 JobRepository는 별도의 Batch 메타데이터 테이블을 사용합니다.

따라서 다음 설정을 추가했습니다.

```yaml
spring:
  batch:
    jdbc:
      initialize-schema: always
```

이 설정은 예제 환경에서 Spring Batch 메타데이터 스키마를 초기화하기 위한 것입니다.

실제 운영 환경에서는 JobRepository의 메타데이터가 재시작과 실행 이력 관리에 사용되므로, 애플리케이션을 시작할 때마다 스키마를 무조건 초기화하는 정책은 적절하지 않을 수 있습니다.

---

#### 11. Spring Boot 실행 클래스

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

이제 애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

애플리케이션이 시작되면 등록된 Batch Job이 실행됩니다.

JdbcPagingItemReader는 Customer 테이블에서 데이터를 조회합니다.

조회한 데이터는 Customer 객체로 변환됩니다.

그리고 JsonFileItemWriter가 해당 객체를 JSON으로 직렬화하여 파일에 기록합니다.

---

#### 12. 예상 실행 결과

이번 예제에서는 Customer 테이블에 110건의 데이터가 존재합니다.

하지만 조회 조건은 다음과 같습니다.

```sql
WHERE first_name LIKE 'A%'
```

따라서 다음 다섯 건이 조회됩니다.

```text
Customer 7
Customer 23
Customer 44
Customer 81
Customer 105
```

Chunk Size가 5이므로 다섯 개의 Customer가 하나의 Chunk로 구성됩니다.

```text
Chunk<Customer>

[
    Customer 7,
    Customer 23,
    Customer 44,
    Customer 81,
    Customer 105
]
```

이후 JsonFileItemWriter의 write()가 호출됩니다.

```java
writer.write(chunk);
```

각 Customer 객체는 JSON 문자열로 변환됩니다.

최종적으로 다음 파일이 생성됩니다.

```text
build/output/customer.json
```

예상 파일 내용은 다음과 같습니다.

```json
[
  {
    "id": 7,
    "firstName": "Alice7",
    "lastName": "Family7",
    "birthDate": "1990-01-08"
  },
  {
    "id": 23,
    "firstName": "Alice23",
    "lastName": "Family23",
    "birthDate": "1990-01-24"
  },
  {
    "id": 44,
    "firstName": "Alice44",
    "lastName": "Family44",
    "birthDate": "1990-02-14"
  },
  {
    "id": 81,
    "firstName": "Alice81",
    "lastName": "Family81",
    "birthDate": "1990-03-23"
  },
  {
    "id": 105,
    "firstName": "Alice105",
    "lastName": "Family105",
    "birthDate": "1990-04-16"
  }
]
```

위 JSON은 가독성을 위해 들여쓰기를 적용한 결과입니다.

기본 Marshaller는 일반적으로 각 객체를 압축된 형태의 JSON 문자열로 생성하므로 실제 파일의 공백과 줄바꿈은 다를 수 있습니다.

하지만 JSON 구조와 값은 동일합니다.

---

### JSON 파일의 데이터 개수 확인

파일을 생성한 뒤에는 JSON 구조가 정상인지 확인하는 것이 좋습니다.

예를 들어 다음 명령을 사용할 수 있습니다.

```bash
python3 -m json.tool build/output/customer.json
```

이 명령은 JSON 파일을 파싱하고 보기 좋은 형태로 출력합니다.

JSON 문법에 문제가 있다면 파싱 오류가 발생합니다.

따라서 파일이 정상적인 JSON인지 확인하는 용도로 사용할 수 있습니다.

데이터 개수도 확인할 수 있습니다.

```bash
python3 -c "import json; print(len(json.load(open('build/output/customer.json'))))"
```

예상 결과는 다음과 같습니다.

```text
5
```

JSON 배열에 다섯 개의 Customer 객체가 존재한다는 의미입니다.

운영 환경에서는 이러한 검증을 자동화하여 실제 조회 건수와 출력 파일의 데이터 개수가 일치하는지 확인할 수 있습니다.

---

### JsonFileItemWriter의 내부 소스 구조

이번에는 JsonFileItemWriter가 실제로 어떤 방식으로 데이터를 기록하는지 살펴보겠습니다.

핵심 메서드는 다음과 같습니다.

```java
write(Chunk<? extends T> items)
```

JsonFileItemWriter는 AbstractFileItemWriter를 상속합니다.

따라서 공통적인 파일 쓰기 기능은 AbstractFileItemWriter에서 처리합니다.

JsonFileItemWriter는 JSON 형식에 필요한 문자열 변환을 담당합니다.

이때 핵심적인 메서드가 `doWrite()`입니다.

#### doWrite()

JsonFileItemWriter의 내부 동작을 단순화하면 다음과 같습니다.

```java
// 실제 구현을 설명하기 위한 의사 코드

public String doWrite(
        Chunk<? extends Customer> items
) {

    StringBuilder result =
            new StringBuilder();

    for (Customer customer : items) {

        String json =
                jsonObjectMarshaller.marshal(customer);

        // JSON 배열의 요소 구분 규칙 적용
        // 이전 요소가 존재하면 쉼표 처리

        result.append(json);
    }

    return result.toString();
}
```

실제 구현에서는 다음과 같은 작업이 추가로 수행됩니다.

- JSON 배열 구성
- Item 사이의 쉼표 처리
- 줄바꿈 문자 적용
- 출력 상태 관리
- 파일 쓰기 과정의 예외 처리

핵심은 각 Item에 대해 JsonObjectMarshaller의 marshal()을 호출한다는 점입니다.

---

### JSON 객체가 배열로 구성되는 과정

예를 들어 다음 세 개의 Customer 객체가 있다고 가정하겠습니다.

```text
Customer 1
Customer 2
Customer 3
```

Marshaller는 각각의 객체를 JSON 문자열로 변환합니다.

```json
{"id":1,"name":"Alice"}
```

```json
{"id":2,"name":"Andrew"}
```

```json
{"id":3,"name":"Amy"}
```

하지만 이러한 문자열을 단순히 이어 붙이면 정상적인 JSON 배열이 아닙니다.

따라서 JsonFileItemWriter는 배열 구분자와 객체 사이의 쉼표를 관리합니다.

최종 결과는 다음과 같습니다.

```json
[
  {"id":1,"name":"Alice"},
  {"id":2,"name":"Andrew"},
  {"id":3,"name":"Amy"}
]
```

이 과정에서 JsonObjectMarshaller는 객체 하나의 직렬화만 담당합니다.

JSON 배열 전체의 파일 구조는 JsonFileItemWriter가 담당합니다.

이러한 역할 분리가 중요한 설계 특징입니다.

---

### JsonFileItemWriter와 ItemStream

JsonFileItemWriter는 ItemStream 기능을 지원합니다.

따라서 다음과 같은 생명주기를 가집니다.

```text
open()
    │
    ▼
write()
    │
    ▼
update()
    │
    ▼
close()
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | 출력 파일 준비 및 재시작 상태 복원 |
| write() | Chunk의 Item을 JSON으로 변환하여 기록 |
| update() | 출력 상태를 ExecutionContext에 저장 |
| close() | 출력 리소스 정리 |

이를 전체 실행 흐름으로 나타내면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Writer as JsonFileItemWriter
    participant Context as ExecutionContext
    participant File as JSON File

    Step->>Writer: open(ExecutionContext)

    Writer->>File: 출력 파일 준비

    loop Chunk 처리
        Step->>Writer: write(Chunk)

        Writer->>Writer: JSON 직렬화

        Writer->>File: JSON 기록

        Step->>Writer: update(ExecutionContext)

        Writer->>Context: 출력 상태 저장
    end

    Step->>Writer: close()

    Writer->>File: 리소스 정리
```

이 구조는 이전에 살펴본 FlatFileItemWriter와 비슷합니다.

실제로 두 구현체 모두 AbstractFileItemWriter의 공통 기능을 사용하기 때문입니다.

---

### JsonFileItemWriter의 재시작 처리

JsonFileItemWriter는 ExecutionContext를 통해 파일 쓰기 상태를 저장할 수 있습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

총 100건의 Customer 데이터를 처리해야 합니다.

Chunk Size는 10입니다.

```text
Chunk 1

Customer 1 ~ 10

COMMIT
```

첫 번째 Chunk는 정상적으로 완료되었습니다.

```text
Chunk 2

Customer 11 ~ 20

COMMIT
```

두 번째 Chunk도 정상적으로 완료되었습니다.

이후 세 번째 Chunk에서 오류가 발생했습니다.

```text
Chunk 3

Customer 21 ~ 30

ERROR
```

이 경우 Spring Batch는 마지막으로 정상 커밋된 상태를 기준으로 재시작할 수 있습니다.

JsonFileItemWriter는 저장된 파일 출력 위치를 이용하여 이전 상태를 복원합니다.

```mermaid
flowchart TD
    A["Job 실행"] --> B["Chunk 1 COMMIT"]

    B --> C["Chunk 2 COMMIT"]

    C --> D["Chunk 3 ERROR"]

    D --> E["Job 실패"]

    E --> F["ExecutionContext 확인"]

    F --> G["마지막 정상 출력 위치 복원"]

    G --> H["Job 재시작"]

    H --> I["남은 데이터 기록"]
```

다만 재시작 시 다음 조건을 함께 고려해야 합니다.

- Reader가 재시작 가능한 상태를 제공해야 합니다.
- Writer의 출력 상태가 ExecutionContext에 저장되어야 합니다.
- 출력 파일이 임의로 수정되거나 삭제되지 않아야 합니다.
- JobRepository의 메타데이터가 유지되어야 합니다.
- 이전에 정상 커밋한 Chunk와 재시작 위치가 일치해야 합니다.

특히 JSON은 배열 구조를 유지해야 하므로 단순히 파일 마지막에 객체를 다시 추가하는 방식으로 재시작을 구현해서는 안 됩니다.

---

### JSON 파일과 트랜잭션

JsonFileItemWriter는 파일 기반 Writer입니다.

따라서 일반적인 관계형 데이터베이스와 동일한 트랜잭션을 제공하지는 않습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Chunk 시작
    │
    ▼
Customer 10건 읽기
    │
    ▼
JSON 직렬화
    │
    ▼
파일 기록
    │
    ▼
장애 발생
```

여기서 중요한 것은 파일 시스템의 기록 상태와 데이터베이스 트랜잭션의 상태가 항상 동일한 것은 아니라는 사실입니다.

Spring Batch는 파일 기반 Writer에서 트랜잭션 연계 버퍼링과 ExecutionContext 기반 상태 복원을 지원합니다.

하지만 이미 다른 시스템에서 읽어간 파일을 트랜잭션 롤백으로 회수할 수는 없습니다.

따라서 실무에서는 파일 생성과 외부 시스템 공개를 분리하는 방식이 유용합니다.

```mermaid
flowchart TD
    A["Batch Job 시작"] --> B["임시 JSON 파일 생성"]

    B --> C["데이터 기록"]

    C --> D["JSON 구조 검증"]

    D --> E{"Job 성공 여부"}

    E -->|"성공"| F["최종 JSON 파일로 변경"]

    E -->|"실패"| G["임시 파일 유지 또는 정리"]

    F --> H["외부 시스템 공개"]
```

이러한 방식은 파일이 완성되기 전에 외부 시스템에서 읽는 문제를 줄이는 데 도움이 됩니다.

---

### JsonFileItemWriter와 JSON Lines

이제 중요한 차이를 살펴보겠습니다.

JsonFileItemWriter는 JSON 배열 형식을 생성합니다.

```json
[
  {"id":1},
  {"id":2},
  {"id":3}
]
```

반면 JSON Lines는 각 줄에 JSON 객체를 하나씩 기록합니다.

```jsonl
{"id":1}
{"id":2}
{"id":3}
```

두 형식을 비교하면 다음과 같습니다.

| 구분 | JSON 배열 | JSON Lines |
|---|---|---|
| 전체 구조 | 하나의 JSON 배열 | 각 줄이 독립적인 JSON |
| 배열 구분자 | 필요 | 불필요 |
| 객체 사이 쉼표 | 필요 | 불필요 |
| 파일 확장자 | .json | .jsonl |
| 처리 방식 | 배열 요소 처리 | 줄 단위 처리 |
| 파일 추가 처리 | 배열 구조 고려 필요 | 줄 단위 추가에 적합 |
| 대표 구현 | JsonFileItemWriter | FlatFileItemWriter + JsonLineAggregator |

JSON Lines는 로그나 대용량 데이터 교환에서 활용하기 좋은 형식입니다.

특히 파일을 한 줄씩 읽어 처리하는 시스템에서는 JSON Lines가 유용할 수 있습니다.

#### Spring Batch 6.1의 JsonLineAggregator

Spring Batch 6.1에서는 `JsonLineAggregator`가 추가되었습니다.

JsonLineAggregator는 Java 객체를 JSON 문자열로 변환하여 FlatFileItemWriter에서 한 줄씩 기록할 수 있도록 합니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
return new FlatFileItemWriterBuilder<Customer>()
        .name("customerJsonLinesWriter")
        .resource(
                new FileSystemResource(
                        "build/output/customer.jsonl"
                )
        )
        .lineAggregator(
                new JsonLineAggregator<>(
                        new JacksonJsonObjectMarshaller<>()
                )
        )
        .build();
```

이 경우 각 Customer 객체를 한 줄의 JSON 문자열로 변환합니다.

```jsonl
{"id":1,"firstName":"Alice"}
{"id":2,"firstName":"Andrew"}
{"id":3,"firstName":"Amy"}
```

이 기능은 JsonFileItemWriter와 목적이 다릅니다.

JsonFileItemWriter는 하나의 JSON 배열 문서를 생성합니다.

JsonLineAggregator는 FlatFileItemWriter에서 JSON Lines 형식의 파일을 생성하도록 지원합니다.

특히 JSON Lines를 생성하려면 각 Item이 하나의 줄에 표현되도록 직렬화 설정을 유지하는 것이 중요합니다.

Spring Batch 6.1의 공식 변경사항에서도 JsonLineAggregator가 새롭게 추가되었음을 확인할 수 있습니다.

---

### 실무에서의 활용

#### 1. JSON 배열과 JSON Lines의 요구사항을 먼저 구분해야 한다

외부 시스템에서 JSON 파일을 요구한다고 해서 반드시 JSON 배열 형식을 의미하는 것은 아닙니다.

예를 들어 다음 두 가지 형식은 서로 다릅니다.

**JSON 배열**

```json
[
  {"id":1},
  {"id":2}
]
```

**JSON Lines**

```jsonl
{"id":1}
{"id":2}
```

따라서 파일을 생성하기 전에 외부 시스템이 어떤 형식을 요구하는지 확인해야 합니다.

JSON 배열을 요구한다면 JsonFileItemWriter를 사용할 수 있습니다.

JSON Lines를 요구한다면 Spring Batch 6.1의 JsonLineAggregator를 고려할 수 있습니다.

---

#### 2. JSON 출력용 DTO를 사용하는 것이 유리할 수 있다

데이터베이스에서 조회한 엔티티를 그대로 JSON으로 직렬화하면 의도하지 않은 정보가 포함될 수 있습니다.

예를 들어 다음과 같은 Customer 엔티티가 있다고 가정하겠습니다.

```java
public class Customer {

    private Long id;

    private String name;

    private String password;

    private String email;
}
```

이 객체를 별도의 설정 없이 직렬화하면 민감한 정보가 JSON에 포함될 위험이 있습니다.

따라서 외부로 전달할 데이터만 포함하는 DTO를 사용하는 것이 좋습니다.

```java
public record CustomerExportDto(
        Long id,
        String name,
        String email
) {
}
```

이렇게 하면 출력 대상 필드를 명시적으로 관리할 수 있습니다.

특히 결제, 정산, 고객 데이터 등 민감한 정보를 다루는 시스템에서는 중요합니다.

---

#### 3. 날짜와 시간의 직렬화 형식을 명확하게 정의해야 한다

Java에서는 LocalDate, LocalDateTime, Instant 등 다양한 날짜·시간 타입을 사용합니다.

하지만 JSON 자체에는 별도의 날짜 타입이 존재하지 않습니다.

따라서 날짜와 시간은 문자열 또는 숫자 등의 형태로 표현해야 합니다.

예를 들어 다음과 같은 형식이 가능합니다.

```json
{
  "birthDate": "1990-01-01"
}
```

또는 날짜와 시간이 포함된 경우 다음과 같습니다.

```json
{
  "createdAt": "2026-12-11T09:00:00+09:00"
}
```

외부 시스템과 연동한다면 다음 사항을 명확하게 정의해야 합니다.

- 날짜 형식
- 시간대
- UTC 변환 여부
- 밀리초 포함 여부
- null 허용 여부

특히 글로벌 서비스에서는 시간대와 날짜 표현 방식이 데이터 정합성에 직접적인 영향을 줄 수 있습니다.

---

#### 4. null 값의 직렬화 정책을 관리해야 한다

Java 객체의 필드 값이 null인 경우 JSON에 어떻게 표현할지 결정해야 합니다.

예를 들어 다음과 같은 객체가 있다고 가정하겠습니다.

```java
Customer customer = new Customer(
        1L,
        "Alice",
        null,
        null
);
```

JSON에는 다음과 같이 null을 포함할 수 있습니다.

```json
{
  "id": 1,
  "firstName": "Alice",
  "lastName": null,
  "birthDate": null
}
```

반면 null인 필드를 제외하도록 직렬화 정책을 설정할 수도 있습니다.

```json
{
  "id": 1,
  "firstName": "Alice"
}
```

두 형식은 의미가 다를 수 있습니다.

일부 외부 시스템은 null을 명시적으로 전달하는 경우와 필드 자체가 없는 경우를 다르게 처리합니다.

따라서 JSON 직렬화 정책은 외부 인터페이스 규격에 맞게 설정해야 합니다.

---

#### 5. JSON 문자열 크기를 고려해야 한다

JSON은 사람이 읽기 쉬운 구조를 가지지만, 필드 이름이 반복되기 때문에 데이터 크기가 증가할 수 있습니다.

예를 들어 다음과 같은 JSON 객체가 100만 건 존재한다고 가정하겠습니다.

```json
{
  "id": 1,
  "firstName": "Alice",
  "lastName": "Kim",
  "birthDate": "1990-01-01"
}
```

각 객체에 동일한 필드 이름이 반복됩니다.

따라서 대량의 데이터를 JSON으로 생성한다면 파일 크기가 상당히 커질 수 있습니다.

이러한 경우 다음과 같은 방법을 고려할 수 있습니다.

- 불필요한 필드 제거
- 출력용 DTO 사용
- 파일 압축
- 날짜 및 숫자 표현 최적화
- JSON Lines 또는 다른 파일 형식 검토

다만 압축을 적용한다면 파일 생성과 전송 단계를 어떻게 분리할지도 함께 고려해야 합니다.

---

#### 6. 파일 생성 중에는 외부 시스템에서 읽지 않도록 해야 한다

JsonFileItemWriter는 JSON 배열 형식의 파일을 생성합니다.

배치가 실행되는 중에는 모든 데이터가 기록되지 않았을 수 있습니다.

따라서 외부 시스템이 파일을 생성하는 도중 읽으면 불완전한 JSON을 전달받을 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
[
  {"id":1},
  {"id":2},
```

이 상태에서는 JSON 배열이 완성되지 않았습니다.

따라서 임시 파일에 데이터를 기록하고, Job이 정상적으로 완료된 뒤 최종 파일명으로 변경하는 구조가 유용합니다.

---

#### 7. append(true)를 사용할 때 JSON 문서 구조를 검증해야 한다

기존 파일에 데이터를 추가하는 경우에는 중복 데이터뿐 아니라 JSON 배열의 유효성도 확인해야 합니다.

특히 동일한 Job을 여러 번 실행하면 동일한 Customer가 반복해서 기록될 가능성이 있습니다.

따라서 다음 사항을 검증하는 것이 좋습니다.

- JSON 배열이 정상적으로 닫혔는가?
- 객체 사이의 쉼표가 정확한가?
- 중복 데이터가 발생하지 않았는가?
- 최종 객체 개수가 예상과 일치하는가?
- 파일이 정상적으로 파싱되는가?

이러한 검증은 파일을 외부로 전달하기 전에 수행하는 것이 좋습니다.

---

#### 8. shouldDeleteIfEmpty(true)를 활용하여 빈 결과 파일을 제거하자

배치 작업에 따라 조회 결과가 없는 경우가 존재할 수 있습니다.

예를 들어 특정 날짜에 결제 데이터가 없다면 JSON 파일을 생성하지 않아도 될 수 있습니다.

이 경우 다음 설정을 사용할 수 있습니다.

```java
.shouldDeleteIfEmpty(true)
```

실제 기록할 데이터가 없다면 출력 파일을 삭제하도록 설정합니다.

다만 외부 시스템이 빈 JSON 배열을 정상적인 결과로 요구하는 경우에는 이 설정을 사용하지 않는 것이 적절할 수 있습니다.

예를 들어 다음과 같은 파일을 요구할 수도 있습니다.

```json
[]
```

따라서 빈 결과를 파일 삭제로 처리할지, 빈 JSON 배열로 처리할지는 비즈니스 요구사항에 따라 결정해야 합니다.

---

#### 9. JSON 직렬화 오류를 구분하여 처리해야 한다

Jackson을 이용한 직렬화 과정에서도 오류가 발생할 수 있습니다.

대표적인 원인은 다음과 같습니다.

- 지원하지 않는 객체 타입
- 잘못된 Jackson 설정
- 순환 참조
- 직렬화할 수 없는 프로퍼티
- 커스텀 Serializer 오류
- 예상하지 못한 객체 구조

예를 들어 양방향 연관관계가 있는 JPA 엔티티를 그대로 직렬화하면 순환 참조 문제가 발생할 수 있습니다.

```text
Customer
    │
    ▼
Order
    │
    ▼
Customer
    │
    ▼
Order
```

이러한 구조에서는 JSON 직렬화 과정이 복잡해질 수 있습니다.

따라서 출력용 DTO를 사용하거나 직렬화 대상을 명시적으로 제한하는 것이 좋습니다.

---

#### 10. JsonFileItemWriter의 스레드 안전성을 고려해야 한다

JsonFileItemWriter는 내부적으로 파일 출력 상태를 관리합니다.

또한 JSON 배열에 객체를 기록할 때 요소 사이의 구분 상태도 관리해야 합니다.

따라서 여러 스레드가 하나의 Writer를 동시에 사용하면 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
Thread 1 → Customer 1 기록

Thread 2 → Customer 2 기록

Thread 3 → Customer 3 기록
```

동시에 파일에 접근하면 출력 순서나 JSON 배열의 구조가 잘못될 수 있습니다.

따라서 멀티스레드 환경에서는 하나의 JsonFileItemWriter를 여러 스레드에서 공유하지 않도록 주의해야 합니다.

병렬 처리가 필요하다면 Partition마다 별도의 파일을 생성하고 이후 병합하는 방법을 고려할 수 있습니다.

---

#### 11. Reader와 Writer의 재시작 상태를 함께 관리해야 한다

JsonFileItemWriter가 ExecutionContext에 출력 상태를 저장하더라도 Reader의 상태가 올바르게 복원되지 않으면 중복이나 누락이 발생할 수 있습니다.

예를 들어 Writer는 Customer 100번까지 기록한 상태를 복원했지만 Reader는 처음부터 조회한다고 가정하겠습니다.

이 경우 기존 데이터가 중복 처리될 수 있습니다.

따라서 재시작 가능한 배치에서는 Reader와 Writer가 동일한 체크포인트를 기준으로 복원되는지 확인해야 합니다.

특히 데이터베이스에서 페이징 방식으로 데이터를 조회한다면 조회 대상 데이터의 변경 여부도 함께 고려해야 합니다.

---

#### 12. JSON 파일 생성 결과를 자동화 테스트로 검증하자

JSON 파일은 단순히 문자열을 비교하는 것보다 JSON Parser를 이용하여 구조를 검증하는 것이 좋습니다.

예를 들어 다음과 같은 JSON이 있다고 가정하겠습니다.

```json
[
  {
    "id": 7,
    "firstName": "Alice7"
  }
]
```

다음과 같은 사항을 검증할 수 있습니다.

- 최상위 요소가 배열인가?
- 배열에 필요한 객체가 포함되어 있는가?
- 각 객체의 필드가 정확한가?
- 데이터 타입이 일치하는가?
- JSON 문법에 오류가 없는가?

JSON에서는 필드의 출력 순서가 달라지더라도 논리적으로 동일한 객체일 수 있습니다.

따라서 전체 문자열을 단순 비교하는 대신 JSON 구조를 기준으로 테스트하는 방법이 적합합니다.

---

### JSON 파일의 구조를 검증하는 테스트

이번에는 Jackson의 JsonMapper를 이용하여 생성된 JSON 파일의 내용을 검증하겠습니다.

다음 테스트는 **Batch Job이 먼저 실행되어 `build/output/customer.json` 파일이 생성된 상태**를 전제로 합니다.

```java
package com.example.batch;

import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CustomerJsonFileTest {

    @Test
    void JSON_파일의_구조와_데이터를_검증한다()
            throws Exception {

        Path file =
                Path.of("build/output/customer.json");

        String json =
                Files.readString(file);

        JsonMapper jsonMapper =
                new JsonMapper();

        JsonNode root =
                jsonMapper.readTree(json);

        assertTrue(root.isArray());

        assertEquals(
                5,
                root.size()
        );

        JsonNode firstCustomer =
                root.get(0);

        assertEquals(
                7L,
                firstCustomer.get("id").asLong()
        );

        assertEquals(
                "Alice7",
                firstCustomer.get("firstName").asText()
        );

        assertEquals(
                "Family7",
                firstCustomer.get("lastName").asText()
        );

        assertEquals(
                "1990-01-08",
                firstCustomer.get("birthDate").asText()
        );
    }
}
```

이 테스트에서는 다음 사항을 검증합니다.

첫 번째로 JSON 파일이 배열 형태인지 확인합니다.

```java
assertTrue(root.isArray());
```

두 번째로 배열에 다섯 개의 Customer 객체가 존재하는지 확인합니다.

```java
assertEquals(
        5,
        root.size()
);
```

세 번째로 첫 번째 Customer의 필드 값을 확인합니다.

```java
assertEquals(
        "Alice7",
        firstCustomer.get("firstName").asText()
);
```

이러한 방식으로 생성된 JSON 파일의 구조와 데이터 정합성을 검증할 수 있습니다.

---

### JsonFileItemWriter와 다른 ItemWriter 비교

지금까지 살펴본 주요 파일 기반 Writer를 비교하겠습니다.

| 구분 | FlatFileItemWriter | StaxEventItemWriter | JsonFileItemWriter |
|---|---|---|---|
| 출력 형식 | CSV, TXT | XML | JSON |
| 객체 변환 | LineAggregator | Marshaller | JsonObjectMarshaller |
| 대표 구현체 | DelimitedLineAggregator | XStreamMarshaller | JacksonJsonObjectMarshaller |
| 출력 구조 | 행 기반 | XML 요소 기반 | JSON 배열 |
| 객체 처리 | Item → 문자열 | Item → XML Fragment | Item → JSON String |
| 주요 설정 | delimiter, format | marshaller, rootTagName | jsonObjectMarshaller |
| 출력 리소스 | Resource | Resource | Resource |
| 재시작 | 지원 | 지원 | 지원 |
| 대표 활용 | 정산·대사 파일 | XML 기반 외부 연동 | JSON 기반 데이터 교환 |

FlatFileItemWriter는 단순한 행 기반 데이터를 기록하는 데 적합합니다.

StaxEventItemWriter는 복잡한 계층 구조를 가진 XML 문서를 생성하는 데 적합합니다.

JsonFileItemWriter는 JSON 배열 형식으로 객체 데이터를 기록하는 데 적합합니다.

세 구현체는 최종 파일 형식은 다르지만 Spring Batch의 Chunk 처리 구조를 동일하게 활용할 수 있습니다.

---

### 전체 구조

지금까지 살펴본 JsonFileItemWriter의 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["JdbcPagingItemReader"]

    C --> D["Customer 테이블 조회"]

    D --> E["RowMapper"]

    E --> F["Customer 객체"]

    F --> G["Chunk<Customer>"]

    G --> H["JsonFileItemWriter"]

    H --> I["JsonObjectMarshaller"]

    I --> J["JacksonJsonObjectMarshaller"]

    J --> K["JsonMapper"]

    K --> L["writeValueAsString()"]

    L --> M["JSON String"]

    M --> N["JSON 배열 구성"]

    N --> O["Resource"]

    O --> P["customer.json"]

    H --> Q["ExecutionContext"]

    Q --> R["출력 상태 저장 및 재시작"]
```

각 구성 요소의 역할을 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JdbcPagingItemReader | 데이터베이스에서 Customer 조회 |
| RowMapper | ResultSet을 Customer 객체로 변환 |
| Chunk | 여러 Item을 처리 단위로 구성 |
| JsonFileItemWriter | JSON 파일 출력 및 구조 관리 |
| JsonObjectMarshaller | 객체를 JSON 문자열로 변환 |
| JacksonJsonObjectMarshaller | Jackson 기반 직렬화 |
| JsonMapper | Java 객체를 JSON으로 변환 |
| Resource | 출력 파일 위치 |
| ExecutionContext | 재시작을 위한 출력 상태 저장 |
| append | 기존 파일 추가 쓰기 |
| shouldDeleteIfExists | 기존 파일 삭제 정책 |
| shouldDeleteIfEmpty | 빈 출력 파일 삭제 정책 |

이 구조에서 가장 중요한 점은 JsonFileItemWriter와 JsonObjectMarshaller의 역할이 분리되어 있다는 것입니다.

JsonObjectMarshaller는 Java 객체 하나를 JSON 문자열 하나로 변환합니다.

JsonFileItemWriter는 이러한 문자열을 이용하여 JSON 배열 파일을 생성하고 출력 상태를 관리합니다.

---

### 정리

Spring Batch의 `JsonFileItemWriter`는 Java 객체를 JSON 형식으로 변환하여 파일에 기록하는 ItemWriter 구현체입니다.

JsonFileItemWriter는 `AbstractFileItemWriter`를 상속하므로 파일 기록과 관련된 공통 기능을 사용할 수 있습니다.

대표적으로 Resource, Encoding, Append, Header/Footer, ExecutionContext 기반 상태 관리 등의 기능을 제공합니다.

JSON 직렬화 작업은 `JsonObjectMarshaller`에 위임합니다.

Spring Batch는 JacksonJsonObjectMarshaller와 GsonJsonObjectMarshaller를 제공합니다.

이번 예제에서는 JacksonJsonObjectMarshaller를 사용했습니다.

JacksonJsonObjectMarshaller는 내부적으로 Jackson의 JsonMapper를 이용하여 Java 객체를 JSON 문자열로 변환합니다.

예를 들어 다음과 같은 Customer 객체가 있다면

```java
Customer customer = new Customer(
        1L,
        "Alice",
        "Kim",
        "1990-01-01"
);
```

다음 JSON 문자열로 변환할 수 있습니다.

```json
{
  "id": 1,
  "firstName": "Alice",
  "lastName": "Kim",
  "birthDate": "1990-01-01"
}
```

여러 Customer 객체가 존재한다면 JsonFileItemWriter는 각 객체를 직렬화하여 하나의 JSON 배열을 생성합니다.

```json
[
  {
    "id": 1,
    "firstName": "Alice"
  },
  {
    "id": 2,
    "firstName": "Andrew"
  }
]
```

여기서 중요한 점은 JsonFileItemWriter가 JSON Lines가 아니라 JSON 배열 형식의 파일을 생성한다는 사실입니다.

JSON Lines가 필요한 경우에는 Spring Batch 6.1의 JsonLineAggregator와 FlatFileItemWriter를 활용할 수 있습니다.

또한 JsonFileItemWriter는 ItemStream 기능을 제공하므로 ExecutionContext를 이용하여 출력 상태를 저장하고 재시작을 지원합니다.

하지만 파일 시스템은 데이터베이스와 동일한 트랜잭션을 제공하지 않으므로, 파일 생성과 외부 시스템 공개 시점을 분리하는 것이 좋습니다.

실무에서 안정적인 JSON 출력 배치를 구현하려면 **JSON 직렬화 규칙, 파일 형식, 민감한 정보 제외, 날짜와 null 처리, 파일 덮어쓰기, 재시작, 동시성, 생성된 JSON의 구조 검증까지 함께 고려해야 합니다.**

#### 한 줄 요약

**JsonFileItemWriter는 JsonObjectMarshaller를 통해 Java 객체를 JSON 문자열로 직렬화하고, 여러 객체를 하나의 JSON 배열 파일에 기록하는 Spring Batch의 ItemWriter로, Jackson 기반 직렬화와 파일 출력 상태 관리, 재시작 및 JSON 구조 검증 기능을 함께 활용할 수 있습니다.**

## DB - JdbcBatchItemWriter


### Spring Batch JdbcBatchItemWriter의 개념과 내부 동작 및 JDBC Batch를 이용한 대량 데이터 저장

Spring Batch는 데이터베이스에서 데이터를 읽기 위한 다양한 ItemReader 구현체를 제공합니다.

대표적으로 `JdbcCursorItemReader`와 `JdbcPagingItemReader`가 있습니다.

두 구현체는 JDBC를 이용하여 데이터베이스의 데이터를 조회하지만, 처리 방식에는 차이가 있습니다.

JdbcCursorItemReader는 Cursor를 이용하여 ResultSet의 데이터를 순차적으로 읽습니다.

JdbcPagingItemReader는 데이터를 페이지 단위로 조회합니다.

반면 데이터베이스에 데이터를 저장할 때 사용하는 대표적인 JDBC 기반 ItemWriter는 `JdbcBatchItemWriter`입니다.

JdbcBatchItemWriter는 Spring Batch의 Chunk 처리 구조와 JDBC의 Batch 실행 기능을 결합하여 여러 Item을 효율적으로 데이터베이스에 기록하는 역할을 담당합니다.

예를 들어 다음과 같은 Customer 테이블이 있다고 가정하겠습니다.

| ID | FIRST_NAME | LAST_NAME | BIRTH_DATE |
|---:|---|---|---|
| 1 | Alice | Kim | 1990-01-01 |
| 2 | Andrew | Lee | 1992-05-10 |
| 3 | Amy | Park | 1995-09-20 |

이 데이터를 조회하여 다른 테이블에 저장해야 한다면 다음과 같은 구조를 구성할 수 있습니다.

```mermaid
flowchart TD
    A["Customer 테이블"] --> B["JdbcPagingItemReader"]

    B --> C["Customer 객체"]

    C --> D["Chunk<Customer>"]

    D --> E["JdbcBatchItemWriter"]

    E --> F["JDBC Batch"]

    F --> G["Customer2 테이블"]
```

JdbcPagingItemReader는 Customer 테이블에서 데이터를 읽습니다.

RowMapper는 조회한 데이터를 Customer 객체로 변환합니다.

Spring Batch는 읽은 Customer 객체들을 Chunk로 구성합니다.

마지막으로 JdbcBatchItemWriter는 Chunk에 포함된 여러 Customer 객체를 JDBC Batch 방식으로 저장합니다.

이러한 구조는 데이터 마이그레이션, 정산 데이터 저장, 대량 상태 변경, 외부 시스템의 데이터 적재 등 다양한 배치 작업에 활용할 수 있습니다.

---

### 개념

#### JdbcBatchItemWriter란?

`JdbcBatchItemWriter<T>`는 Spring JDBC의 Batch 실행 기능을 이용하여 여러 Item에 대한 SQL을 일괄 처리하는 ItemWriter 구현체입니다.

기본적으로 다음과 같은 작업을 지원합니다.

- INSERT
- UPDATE
- DELETE

또한 데이터베이스가 지원하는 SQL과 적절한 파라미터 매핑을 구성하면 다른 DML 작업에도 활용할 수 있습니다.

JdbcBatchItemWriter의 핵심 특징은 **Chunk에 포함된 여러 Item에 대해 SQL 파라미터를 구성하고, JDBC의 Batch 실행 API를 통해 데이터베이스 작업을 수행한다는 점**입니다.

예를 들어 다음과 같은 Customer 객체 세 개가 있다고 가정하겠습니다.

```java
Customer customer1 =
        new Customer(1L, "Alice", "Kim");

Customer customer2 =
        new Customer(2L, "Andrew", "Lee");

Customer customer3 =
        new Customer(3L, "Amy", "Park");
```

JdbcBatchItemWriter는 다음과 같은 SQL을 사용할 수 있습니다.

```sql
INSERT INTO customer2 (
    id,
    first_name,
    last_name
)
VALUES (
    :id,
    :firstName,
    :lastName
);
```

이 SQL에 각 Customer 객체의 값을 바인딩하여 Batch 실행을 수행합니다.

개념적으로 다음과 같습니다.

```text
Chunk<Customer>
    │
    ├── Customer 1
    ├── Customer 2
    └── Customer 3
    │
    ▼
JdbcBatchItemWriter
    │
    ▼
SQL 파라미터 구성
    │
    ├── [1, Alice, Kim]
    ├── [2, Andrew, Lee]
    └── [3, Amy, Park]
    │
    ▼
JDBC Batch 실행
    │
    ▼
Customer2 테이블
```

이때 JdbcBatchItemWriter는 SQL을 매번 새롭게 작성하는 대신 동일한 SQL과 여러 파라미터 집합을 이용합니다.

#### 주요 특징

| 특징 | 설명 |
|---|---|
| 구현체 | JdbcBatchItemWriter |
| 핵심 인터페이스 | ItemWriter |
| 입력 데이터 | Chunk |
| 데이터베이스 접근 | Spring JDBC |
| SQL 실행 | JDBC Batch |
| 지원 작업 | INSERT, UPDATE, DELETE |
| 주요 설정 | DataSource, SQL |
| POJO 매핑 | beanMapped() |
| Map 매핑 | columnMapped() |
| Named Parameter | `:parameterName` |
| Positional Parameter | `?` |
| 영향 행 검증 | assertUpdates() |
| 트랜잭션 | 일반적으로 Chunk 트랜잭션에 참여 |
| 재시작 | 자체 커서 상태 없이 JobRepository와 Reader의 상태를 활용 |

JdbcBatchItemWriter는 `ItemReader`와 달리 데이터를 읽은 위치를 직접 관리할 필요가 없습니다.

따라서 ItemStream을 직접 구현하지 않으며, 일반적으로 별도의 open(), update(), close() 메서드를 제공하지 않습니다.

대신 데이터베이스 트랜잭션을 통해 쓰기 작업의 성공과 실패를 관리합니다.

---

### 왜 JdbcBatchItemWriter를 사용하는가?

#### 1. 반복적인 데이터베이스 작업을 효율적으로 수행하기 위해

데이터베이스에 1,000건의 데이터를 저장해야 한다고 가정하겠습니다.

가장 단순한 방법은 데이터를 하나씩 INSERT하는 것입니다.

```java
for (Customer customer : customers) {

    jdbcTemplate.update(
            """
            INSERT INTO customer2 (
                id,
                first_name,
                last_name
            )
            VALUES (?, ?, ?)
            """,
            customer.getId(),
            customer.getFirstName(),
            customer.getLastName()
    );
}
```

이 코드는 Customer 객체마다 update()를 호출합니다.

따라서 1,000건의 데이터가 있다면 update()도 1,000번 호출됩니다.

다만 update()를 호출할 때마다 반드시 새로운 데이터베이스 커넥션을 생성하는 것은 아닙니다.

Spring의 트랜잭션 관리와 커넥션 풀을 사용한다면 하나의 트랜잭션에서 동일한 Connection을 재사용할 수 있기 때문입니다.

그럼에도 SQL 실행 요청과 결과 처리 과정이 반복되므로 데이터베이스와의 통신 비용이 증가할 수 있습니다.

JdbcBatchItemWriter는 이러한 문제를 줄이기 위해 JDBC Batch 기능을 활용합니다.

#### 2. Chunk 단위로 SQL을 일괄 실행하기 위해

Chunk Size가 100이라고 가정하겠습니다.

Spring Batch는 최대 100개의 Item을 읽고, 하나의 Chunk로 구성합니다.

```text
Chunk Size = 100

Chunk 1 → 100건
Chunk 2 → 100건
Chunk 3 → 100건
...
```

JdbcBatchItemWriter는 각 Chunk에 포함된 Item을 JDBC Batch 방식으로 처리합니다.

1,000건을 처리한다면 일반적으로 다음과 같이 구성할 수 있습니다.

```text
전체 데이터 = 1,000건

Chunk Size = 100

Chunk 수 = 10개

Chunk별 JDBC Batch 실행
```

이 경우 JdbcBatchItemWriter의 `write()`는 데이터가 정상적으로 처리되는 일반적인 흐름에서 10번 호출됩니다.

각 write()에서는 최대 100개의 Item을 Batch로 실행합니다.

이러한 방식은 단건 SQL 실행보다 효율적일 수 있습니다.

다만 성능 개선 정도는 JDBC Driver, DBMS, SQL 종류, 인덱스, 트랜잭션, 네트워크 환경에 영향을 받습니다.

---

### JDBC Batch와 Bulk Insert의 차이

JdbcBatchItemWriter를 이해할 때 가장 중요한 부분입니다.

JDBC Batch와 Bulk Insert는 비슷한 목적으로 사용하지만 정확하게 동일한 개념은 아닙니다.

#### 일반적인 단건 INSERT

다음과 같은 SQL을 실행한다고 가정하겠습니다.

```sql
INSERT INTO customer2 (id, first_name)
VALUES (1, 'Alice');

INSERT INTO customer2 (id, first_name)
VALUES (2, 'Andrew');

INSERT INTO customer2 (id, first_name)
VALUES (3, 'Amy');
```

각 SQL이 독립적으로 실행됩니다.

#### JDBC Batch

JDBC Batch는 하나의 PreparedStatement에 여러 파라미터 집합을 등록한 뒤 일괄 실행합니다.

```java
PreparedStatement ps = connection.prepareStatement(
        """
        INSERT INTO customer2 (
            id,
            first_name
        )
        VALUES (?, ?)
        """
);

ps.setLong(1, 1L);
ps.setString(2, "Alice");
ps.addBatch();

ps.setLong(1, 2L);
ps.setString(2, "Andrew");
ps.addBatch();

ps.setLong(1, 3L);
ps.setString(2, "Amy");
ps.addBatch();

int[] results = ps.executeBatch();
```

핵심 메서드는 다음 두 가지입니다.

```java
ps.addBatch();
```

Batch에 실행할 파라미터 집합을 추가합니다.

```java
ps.executeBatch();
```

등록한 Batch를 실행합니다.

이러한 방식은 동일한 SQL에 여러 파라미터를 적용하는 작업에 적합합니다.

#### 다중 VALUES 기반 Bulk Insert

반면 다음과 같이 하나의 SQL에 여러 VALUES를 포함하는 방식도 있습니다.

```sql
INSERT INTO customer2 (
    id,
    first_name
)
VALUES
    (1, 'Alice'),
    (2, 'Andrew'),
    (3, 'Amy');
```

이것은 하나의 INSERT SQL에 여러 행을 포함하는 방식입니다.

#### 비교

| 구분 | JDBC Batch | 다중 VALUES INSERT |
|---|---|---|
| 실행 방식 | PreparedStatement Batch | 하나의 SQL에 여러 VALUES |
| SQL 형태 | 동일 SQL + 여러 파라미터 집합 | 여러 행을 포함한 SQL |
| JDBC API | addBatch(), executeBatch() | executeUpdate() 등 |
| SQL 크기 | 일반적으로 일정 | 데이터 건수에 따라 증가 |
| 드라이버 최적화 | 가능 | DBMS가 직접 처리 |
| Spring Batch | JdbcBatchItemWriter | 커스텀 SQL 생성 등 |

**JdbcBatchItemWriter를 사용한다고 해서 반드시 하나의 다중 VALUES INSERT SQL이 생성되는 것은 아닙니다.**

JdbcBatchItemWriter의 기본 개념은 JDBC Batch 실행입니다.

실제 JDBC Driver가 Batch를 어떤 방식으로 데이터베이스에 전달하는지는 드라이버 구현과 설정에 따라 달라질 수 있습니다.

일부 드라이버는 Batch INSERT를 다중 VALUES 형태로 재작성하는 최적화를 지원하기도 합니다.

---

### JdbcBatchItemWriter의 클래스 구조

JdbcBatchItemWriter는 ItemWriter 인터페이스를 구현합니다.

또한 Spring의 InitializingBean 인터페이스를 구현하여 필수 설정을 검증합니다.

```mermaid
classDiagram
    class ItemWriter {
        <<interface>>
        +write(Chunk) void
    }

    class InitializingBean {
        <<interface>>
        +afterPropertiesSet() void
    }

    class JdbcBatchItemWriter {
        -String sql
        -boolean assertUpdates
        -boolean usingNamedParameters
        -ItemPreparedStatementSetter setter
        -ItemSqlParameterSourceProvider provider
        +write(Chunk) void
        +afterPropertiesSet() void
        +processUpdateCounts(int[]) void
    }

    class ItemPreparedStatementSetter {
        <<interface>>
        +setValues(T, PreparedStatement)
    }

    class ItemSqlParameterSourceProvider {
        <<interface>>
        +createSqlParameterSource(T)
    }

    class BeanPropertyItemSqlParameterSourceProvider {
        +createSqlParameterSource(T)
    }

    class ColumnMapItemPreparedStatementSetter {
        +setValues(Map, PreparedStatement)
    }

    ItemWriter <|.. JdbcBatchItemWriter
    InitializingBean <|.. JdbcBatchItemWriter

    JdbcBatchItemWriter --> ItemPreparedStatementSetter
    JdbcBatchItemWriter --> ItemSqlParameterSourceProvider

    ItemPreparedStatementSetter <|.. ColumnMapItemPreparedStatementSetter
    ItemSqlParameterSourceProvider <|.. BeanPropertyItemSqlParameterSourceProvider
```

여기서 중요한 구성 요소는 두 가지입니다.

첫 번째는 `ItemSqlParameterSourceProvider`입니다.

주로 Named Parameter를 사용하는 SQL에서 Item의 값을 바인딩하기 위한 파라미터 소스를 생성합니다.

두 번째는 `ItemPreparedStatementSetter`입니다.

주로 `?`를 사용하는 SQL에서 PreparedStatement의 파라미터 값을 설정합니다.

이러한 구조를 통해 JdbcBatchItemWriter는 서로 다른 데이터 매핑 방식을 지원합니다.

---

### JdbcBatchItemWriterBuilder의 주요 API

Spring Batch는 JdbcBatchItemWriter를 생성하기 위한 Builder를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new JdbcBatchItemWriterBuilder<Customer>()
        .dataSource(dataSource)
        .sql("""
                INSERT INTO customer2 (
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
        .assertUpdates(true)
        .build();
```

주요 API는 다음과 같습니다.

| API | 역할 |
|---|---|
| dataSource() | 데이터베이스 연결 정보 설정 |
| namedParametersJdbcTemplate() | NamedParameterJdbcOperations 지정 |
| sql() | 실행할 SQL 설정 |
| beanMapped() | JavaBean 프로퍼티 기반 매핑 |
| columnMapped() | Map 기반 PreparedStatement 매핑 |
| itemSqlParameterSourceProvider() | Named Parameter 매핑 전략 지정 |
| itemPreparedStatementSetter() | Positional Parameter 매핑 전략 지정 |
| assertUpdates() | 각 Item의 영향 행 수 검증 |
| build() | JdbcBatchItemWriter 생성 |

여기서 주의할 점이 있습니다.

**JdbcBatchItemWriterBuilder에는 일반적인 파일 Writer의 Builder와 달리 `name()` 설정이 없습니다.**

JdbcBatchItemWriter는 ItemStream 기반의 파일 Writer처럼 별도 출력 상태를 저장하지 않기 때문입니다.

이제 핵심 API를 하나씩 살펴보겠습니다.

---

### dataSource()

`dataSource()`는 JdbcBatchItemWriter가 사용할 DataSource를 설정합니다.

```java
.dataSource(dataSource)
```

DataSource는 데이터베이스 연결을 얻기 위한 객체입니다.

일반적으로 Spring Boot에서는 DataSource가 자동 구성됩니다.

따라서 다음과 같이 의존성 주입을 받을 수 있습니다.

```java
@Bean
public JdbcBatchItemWriter<Customer> customerWriter(
        DataSource dataSource
) {
    // Writer 생성
}
```

여기서 중요한 것은 커넥션 관리입니다.

JdbcBatchItemWriter가 Customer 객체마다 새로운 Connection을 생성하는 것은 아닙니다.

Spring JDBC는 트랜잭션에 연결된 Connection을 재사용할 수 있습니다.

따라서 일반적인 Chunk 트랜잭션에서는 동일한 트랜잭션에 참여하여 SQL을 실행합니다.

---

### sql()

`sql()`은 ItemWriter가 실행할 SQL을 설정합니다.

```java
.sql("""
        INSERT INTO customer2 (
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
```

여기서는 Customer2 테이블에 데이터를 INSERT하도록 설정했습니다.

JdbcBatchItemWriter는 SQL의 종류에 따라 INSERT뿐 아니라 UPDATE와 DELETE도 수행할 수 있습니다.

#### INSERT

```sql
INSERT INTO customer2 (
    id,
    first_name
)
VALUES (
    :id,
    :firstName
);
```

#### UPDATE

```sql
UPDATE customer2
SET first_name = :firstName
WHERE id = :id;
```

#### DELETE

```sql
DELETE FROM customer2
WHERE id = :id;
```

여기서 `:id`, `:firstName`은 Named Parameter입니다.

이러한 파라미터는 Item의 프로퍼티 또는 별도로 제공한 파라미터 소스에서 값을 가져옵니다.

---

### Named Parameter와 Positional Parameter

JdbcBatchItemWriter는 크게 두 가지 파라미터 바인딩 방식을 지원합니다.

#### Named Parameter

Named Parameter는 SQL에서 파라미터 이름을 지정하는 방식입니다.

```sql
INSERT INTO customer2 (
    id,
    first_name,
    last_name
)
VALUES (
    :id,
    :firstName,
    :lastName
);
```

각 파라미터는 이름으로 식별합니다.

| 파라미터 | 객체 프로퍼티 |
|---|---|
| :id | getId() |
| :firstName | getFirstName() |
| :lastName | getLastName() |

이 방식은 SQL에서 어떤 데이터가 바인딩되는지 명확하게 확인할 수 있다는 장점이 있습니다.

#### Positional Parameter

Positional Parameter는 `?`를 사용하는 방식입니다.

```sql
INSERT INTO customer2 (
    id,
    first_name,
    last_name
)
VALUES (?, ?, ?);
```

각 파라미터는 위치로 식별합니다.

| 위치 | 값 |
|---:|---|
| 1 | id |
| 2 | firstName |
| 3 | lastName |

이 방식에서는 파라미터의 순서가 중요합니다.

예를 들어 첫 번째 파라미터에 이름을 넣고 두 번째 파라미터에 ID를 넣으면 SQL의 컬럼 타입과 일치하지 않아 오류가 발생할 수 있습니다.

두 방식을 비교하면 다음과 같습니다.

| 구분 | Named Parameter | Positional Parameter |
|---|---|---|
| 표현 | `:id` | `?` |
| 바인딩 기준 | 이름 | 위치 |
| 대표 인터페이스 | ItemSqlParameterSourceProvider | ItemPreparedStatementSetter |
| SQL 가독성 | 높음 | 상대적으로 낮음 |
| 파라미터 순서 | 이름으로 식별 | 정확한 순서 필요 |

---

### beanMapped()

`beanMapped()`는 일반적인 JavaBean 객체의 프로퍼티를 SQL 파라미터와 연결하는 기능입니다.

예를 들어 다음과 같은 Customer 클래스가 있다고 가정하겠습니다.

```java
public class Customer {

    private Long id;
    private String firstName;
    private String lastName;

    public Long getId() {
        return id;
    }

    public String getFirstName() {
        return firstName;
    }

    public String getLastName() {
        return lastName;
    }
}
```

SQL은 다음과 같습니다.

```sql
INSERT INTO customer2 (
    id,
    first_name,
    last_name
)
VALUES (
    :id,
    :firstName,
    :lastName
);
```

여기서 다음과 같이 설정합니다.

```java
.beanMapped()
```

그러면 Spring Batch는 내부적으로 `BeanPropertyItemSqlParameterSourceProvider`를 구성합니다.

이 구현체는 JavaBean 프로퍼티를 읽어 SQL 파라미터 소스를 생성합니다.

#### 내부 동작

```mermaid
flowchart TD
    A["Customer 객체"] --> B["BeanPropertyItemSqlParameterSourceProvider"]

    B --> C["BeanPropertySqlParameterSource"]

    C --> D["id = 1"]

    C --> E["firstName = Alice"]

    C --> F["lastName = Kim"]

    D --> G["NamedParameterJdbcTemplate"]
    E --> G
    F --> G

    G --> H["SQL 바인딩"]
```

개념적으로 다음과 같이 동작합니다.

```java
Customer customer =
        new Customer(
                1L,
                "Alice",
                "Kim"
        );

BeanPropertySqlParameterSource parameterSource =
        new BeanPropertySqlParameterSource(customer);
```

이 객체는 Customer의 프로퍼티를 이용하여 SQL 파라미터를 제공합니다.

```text
:id        → 1
:firstName → Alice
:lastName  → Kim
```

따라서 개발자가 각 프로퍼티를 수동으로 PreparedStatement에 설정하지 않아도 됩니다.

#### beanMapped() 사용 시 주의사항

SQL의 Named Parameter와 JavaBean의 프로퍼티 이름이 일치해야 합니다.

예를 들어 다음 SQL은 정상적으로 바인딩할 수 있습니다.

```sql
VALUES (:id, :firstName, :lastName)
```

하지만 Customer에 `customerName` 프로퍼티가 없는데 다음과 같이 작성하면 문제가 발생할 수 있습니다.

```sql
VALUES (:id, :customerName, :lastName)
```

따라서 **DB 컬럼명과 Java 프로퍼티 이름을 구분해야 합니다.**

DB 컬럼명은 `first_name`일 수 있지만, Java 프로퍼티 이름은 `firstName`일 수 있습니다.

SQL의 Named Parameter는 Java 프로퍼티를 기준으로 설정해야 합니다.

---

### columnMapped()

`columnMapped()`는 Map 기반 Item을 PreparedStatement에 바인딩하기 위한 설정입니다.

```java
.columnMapped()
```

이 API를 사용하면 Spring Batch는 내부적으로 다음 구현체를 구성합니다.

```java
ColumnMapItemPreparedStatementSetter
```

이 구현체는 Item이 `Map<String, Object>` 형태라고 가정합니다.

여기서 반드시 알아야 할 중요한 차이가 있습니다.

**columnMapped()는 Map의 키를 Named Parameter와 직접 연결하는 방식이 아니라, Map의 순회 순서를 이용해 `?` 파라미터에 값을 설정하는 방식입니다.**

따라서 다음과 같은 SQL과 함께 사용합니다.

```sql
INSERT INTO customer2 (
    id,
    first_name,
    last_name,
    birth_date
)
VALUES (?, ?, ?, ?);
```

Map을 생성하겠습니다.

```java
Map<String, Object> customer =
        new LinkedHashMap<>();

customer.put("id", 1L);
customer.put("firstName", "Alice");
customer.put("lastName", "Kim");
customer.put("birthDate", LocalDate.of(1990, 1, 1));
```

LinkedHashMap을 사용한 이유는 삽입 순서를 유지하기 위해서입니다.

ColumnMapItemPreparedStatementSetter는 Map의 Entry를 순회하는 순서가 PreparedStatement의 파라미터 순서와 일치한다고 가정합니다.

따라서 일반적인 HashMap을 사용하면 파라미터 순서가 의도와 달라질 수 있습니다.

#### columnMapped() 설정 예제

```java
@Bean
public JdbcBatchItemWriter<Map<String, Object>> mapWriter(
        DataSource dataSource
) {

    return new JdbcBatchItemWriterBuilder<Map<String, Object>>()
            .dataSource(dataSource)
            .sql("""
                    INSERT INTO customer2 (
                        id,
                        first_name,
                        last_name,
                        birth_date
                    )
                    VALUES (?, ?, ?, ?)
                    """)
            .columnMapped()
            .build();
}
```

이 방식에서는 SQL 파라미터의 순서를 정확하게 관리해야 합니다.

---

### Map을 Named Parameter로 사용하는 방법

Map 타입 데이터를 사용하더라도 Named Parameter를 활용할 수 있습니다.

다만 이 경우에는 `columnMapped()` 대신 명시적인 파라미터 소스를 구성하는 것이 좋습니다.

예를 들어 다음과 같이 작성할 수 있습니다.

```java
@Bean
public JdbcBatchItemWriter<Map<String, Object>> mapWriter(
        DataSource dataSource
) {

    return new JdbcBatchItemWriterBuilder<Map<String, Object>>()
            .dataSource(dataSource)
            .sql("""
                    INSERT INTO customer2 (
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
            .itemSqlParameterSourceProvider(
                    MapSqlParameterSource::new
            )
            .build();
}
```

이 방식에서는 Map의 키를 Named Parameter와 연결합니다.

예를 들어 다음과 같은 Map이 있다고 가정하겠습니다.

```java
Map<String, Object> customer = Map.of(
        "id", 1L,
        "firstName", "Alice",
        "lastName", "Kim",
        "birthDate", LocalDate.of(1990, 1, 1)
);
```

SQL 파라미터는 다음과 같이 연결됩니다.

```text
:id        → 1
:firstName → Alice
:lastName  → Kim
:birthDate → 1990-01-01
```

이 경우 Map의 순서에 의존하지 않습니다.

따라서 Map 데이터에 Named Parameter를 사용하고 싶다면 이 방식을 고려할 수 있습니다.

---

### beanMapped()와 columnMapped() 비교

두 API의 차이를 정리하면 다음과 같습니다.

| 구분 | beanMapped() | columnMapped() |
|---|---|---|
| 대상 Item | JavaBean | Map<String, Object> |
| SQL 파라미터 | Named Parameter | Positional Parameter |
| SQL 예시 | `:firstName` | `?` |
| 내부 구현체 | BeanPropertyItemSqlParameterSourceProvider | ColumnMapItemPreparedStatementSetter |
| 매핑 기준 | 프로퍼티 이름 | Map의 순회 순서 |
| 순서 관리 | 상대적으로 자유로움 | 중요 |
| 주요 활용 | 일반적인 도메인 객체 | Map 기반 데이터 |

실무에서 JavaBean을 사용하는 경우에는 `beanMapped()`를 사용하는 것이 편리합니다.

반면 Map 기반 데이터의 경우에는 SQL의 파라미터 표현 방식에 따라 적절한 매핑 전략을 선택해야 합니다.

---

### assertUpdates()

`assertUpdates()`는 각 Item에 대한 SQL 실행 결과에서 영향을 받은 행이 존재하는지 검증하는 기능입니다.

기본값은 true입니다.

```java
.assertUpdates(true)
```

이 설정은 특히 UPDATE와 DELETE에서 중요합니다.

예를 들어 다음 SQL을 실행한다고 가정하겠습니다.

```sql
UPDATE customer2
SET first_name = :firstName
WHERE id = :id;
```

그런데 Customer2 테이블에 해당 ID가 존재하지 않는다면 UPDATE 결과는 0건이 될 수 있습니다.

```text
UPDATE 실행

영향받은 행 = 0
```

이때 assertUpdates가 true라면 Spring Batch는 예상한 데이터 변경이 발생하지 않았다고 판단하여 예외를 발생시킬 수 있습니다.

#### assertUpdates(true)

```java
.assertUpdates(true)
```

각 Item의 SQL 실행 결과가 0건이면 예외가 발생하도록 검증합니다.

#### assertUpdates(false)

```java
.assertUpdates(false)
```

영향받은 행이 0건이더라도 해당 조건만으로 예외를 발생시키지 않습니다.

#### 비교

| 상황 | assertUpdates(true) | assertUpdates(false) |
|---|---|---|
| UPDATE 1건 | 정상 | 정상 |
| DELETE 1건 | 정상 | 정상 |
| UPDATE 0건 | 예외 발생 가능 | 허용 |
| DELETE 0건 | 예외 발생 가능 | 허용 |
| INSERT 성공 | 정상 | 정상 |

여기서 중요한 점은 assertUpdates가 영향을 받은 행의 수를 검증하는 기능이지, 모든 비즈니스 데이터의 정합성을 검증하는 기능은 아니라는 사실입니다.

예를 들어 UPDATE가 1건 발생했더라도 잘못된 값이 저장되었다면 assertUpdates만으로 발견할 수 없습니다.

따라서 중요한 배치에서는 SQL 실행 결과 검증과 별도의 데이터 검증을 함께 사용해야 합니다.

---

### JdbcBatchItemWriter의 내부 동작

이제 실제로 JdbcBatchItemWriter가 데이터를 처리하는 과정을 살펴보겠습니다.

Spring Batch는 Chunk에 포함된 Item을 전달합니다.

```java
writer.write(chunk);
```

JdbcBatchItemWriter는 SQL에 어떤 파라미터 표현 방식이 사용되었는지 확인합니다.

대표적으로 다음 두 가지 경로로 나뉩니다.

1. Named Parameter
2. Positional Parameter

#### Named Parameter 경로

SQL이 다음과 같다고 가정하겠습니다.

```sql
INSERT INTO customer2 (
    id,
    first_name
)
VALUES (
    :id,
    :firstName
);
```

이 경우 JdbcBatchItemWriter는 ItemSqlParameterSourceProvider를 이용하여 각 Item의 값을 바인딩합니다.

```mermaid
flowchart TD
    A["Chunk<Customer>"] --> B["JdbcBatchItemWriter"]

    B --> C["Named Parameter 확인"]

    C --> D["BeanPropertyItemSqlParameterSourceProvider"]

    D --> E["SqlParameterSource 배열"]

    E --> F["NamedParameterJdbcTemplate"]

    F --> G["batchUpdate()"]

    G --> H["Database"]
```

핵심적인 처리 과정은 다음과 같습니다.

```java
// 내부 동작을 단순화한 의사 코드

SqlParameterSource[] parameters =
        new SqlParameterSource[items.size()];

for (int i = 0; i < items.size(); i++) {

    parameters[i] =
            parameterSourceProvider
                    .createSqlParameterSource(
                            items.get(i)
                    );
}

namedParameterJdbcTemplate.batchUpdate(
        sql,
        parameters
);
```

이 코드는 실제 메서드의 호출 관계를 이해하기 위한 형태입니다.

핵심은 Item마다 SqlParameterSource를 생성한 뒤, 해당 배열을 batchUpdate()에 전달한다는 것입니다.

---

### Positional Parameter 경로

이번에는 SQL에서 `?`를 사용한다고 가정하겠습니다.

```sql
INSERT INTO customer2 (
    id,
    first_name
)
VALUES (?, ?);
```

이 경우에는 ItemPreparedStatementSetter를 이용하여 각 Item의 값을 PreparedStatement에 바인딩합니다.

```mermaid
flowchart TD
    A["Chunk<Customer>"] --> B["JdbcBatchItemWriter"]

    B --> C["Positional Parameter 확인"]

    C --> D["ItemPreparedStatementSetter"]

    D --> E["PreparedStatement 값 설정"]

    E --> F["JdbcTemplate"]

    F --> G["batchUpdate()"]

    G --> H["Database"]
```

예를 들어 다음과 같은 Setter를 사용할 수 있습니다.

```java
ItemPreparedStatementSetter<Customer> setter =
        (customer, ps) -> {

            ps.setLong(
                    1,
                    customer.getId()
            );

            ps.setString(
                    2,
                    customer.getFirstName()
            );
        };
```

이 Setter를 Writer에 연결할 수 있습니다.

```java
return new JdbcBatchItemWriterBuilder<Customer>()
        .dataSource(dataSource)
        .sql("""
                INSERT INTO customer2 (
                    id,
                    first_name
                )
                VALUES (?, ?)
                """)
        .itemPreparedStatementSetter(setter)
        .build();
```

이 방식에서는 PreparedStatement의 파라미터 순서와 Setter의 인덱스가 일치해야 합니다.

---

### JdbcBatchItemWriter의 전체 실행 구조

지금까지 살펴본 두 가지 처리 경로를 하나로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Step"] --> B["Chunk<Customer>"]

    B --> C["JdbcBatchItemWriter.write()"]

    C --> D{"SQL 파라미터 방식"}

    D -->|"Named Parameter"| E["ItemSqlParameterSourceProvider"]

    D -->|"Positional Parameter"| F["ItemPreparedStatementSetter"]

    E --> G["SqlParameterSource 배열"]

    F --> H["PreparedStatement 파라미터 설정"]

    G --> I["NamedParameterJdbcTemplate"]

    H --> J["JdbcTemplate"]

    I --> K["batchUpdate()"]

    J --> K

    K --> L["JDBC Batch 실행"]

    L --> M["영향 행 수 확인"]

    M --> N{"정상 실행?"}

    N -->|"예"| O["Chunk Commit"]

    N -->|"아니요"| P["예외 및 Rollback"]
```

이 구조를 이해하면 JdbcBatchItemWriter의 내부 동작을 크게 세 단계로 나눌 수 있습니다.

첫 번째는 파라미터 매핑입니다.

두 번째는 JDBC Batch 실행입니다.

세 번째는 실행 결과 확인과 트랜잭션 처리입니다.

---

### 예제: Customer 테이블의 데이터를 Customer2 테이블로 저장하기

이제 실제 Spring Batch Job을 구현하겠습니다.

이번에는 `JdbcPagingItemReader`를 이용하여 Customer 테이블의 데이터를 읽고, `JdbcBatchItemWriter`를 이용하여 Customer2 테이블에 저장하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구현합니다.

1. Customer 테이블을 생성합니다.
2. Customer2 테이블을 생성합니다.
3. Customer 테이블에 110건의 데이터를 입력합니다.
4. 이름이 대문자 A로 시작하는 Customer를 조회합니다.
5. JdbcPagingItemReader를 이용하여 데이터를 읽습니다.
6. CustomerRowMapper로 조회 결과를 객체로 변환합니다.
7. Chunk Size를 5로 설정합니다.
8. JdbcBatchItemWriter를 이용하여 Customer2 테이블에 저장합니다.
9. beanMapped()를 이용하여 SQL 파라미터를 매핑합니다.
10. Customer2 테이블에 다섯 건이 저장되었는지 확인합니다.

전체 구조는 다음과 같습니다.

```text
Customer Table
       │
       ▼
JdbcPagingItemReader
       │
       ▼
CustomerRowMapper
       │
       ▼
Customer 객체
       │
       ▼
Chunk<Customer>
       │
       ▼
JdbcBatchItemWriter
       │
       ▼
Customer2 Table
```

이번 예제는 Spring Boot 4.x와 Spring Batch 6.x를 기준으로 작성합니다.

---

### 1. 프로젝트 구조

프로젝트 구조는 다음과 같습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       │
     │       ├── domain
     │       │   └── Customer.java
     │       │
     │       └── config
     │           └── JdbcBatchWriterConfig.java
     │
     └── resources
         ├── application.yml
         ├── schema.sql
         └── data.sql
```

이번 예제에서는 H2 데이터베이스를 사용하겠습니다.

---

### 2. Gradle 의존성 설정

Spring Batch와 JDBC를 사용하기 위한 의존성을 추가합니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-batch-jdbc'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch 및 JDBC 기반 JobRepository |
| h2 | 예제 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 |

Spring Boot 버전 및 Java 버전은 프로젝트에서 사용하는 Spring Batch 6.x와 호환되도록 설정합니다.

---

### 3. 데이터베이스 테이블 생성

`schema.sql`을 작성하겠습니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE NOT NULL
);

CREATE TABLE customer2 (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE NOT NULL
);
```

두 테이블의 구조는 동일합니다.

하지만 역할이 다릅니다.

| 테이블 | 역할 |
|---|---|
| customer | 원본 데이터 |
| customer2 | 배치 결과 저장 |

이번 예제에서는 Customer 테이블의 데이터를 읽어 Customer2 테이블에 저장하겠습니다.

---

### 4. Customer 데이터 생성

`data.sql`을 작성하겠습니다.

H2의 SYSTEM_RANGE를 이용하여 총 110건의 데이터를 생성합니다.

```sql
INSERT INTO customer (
    id,
    first_name,
    last_name,
    birth_date
)
SELECT
    X,
    CASE
        WHEN X IN (7, 23, 44, 81, 105)
        THEN CONCAT('Alice', X)
        ELSE CONCAT('User', X)
    END,
    CONCAT('Family', X),
    DATEADD('DAY', X, DATE '1990-01-01')
FROM SYSTEM_RANGE(1, 110);
```

이 SQL은 110건의 Customer 데이터를 생성합니다.

그중 다섯 건은 이름이 Alice로 시작합니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 7 | Alice7 | Family7 |
| 23 | Alice23 | Family23 |
| 44 | Alice44 | Family44 |
| 81 | Alice81 | Family81 |
| 105 | Alice105 | Family105 |

다음 SQL로 조회할 수 있습니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
WHERE first_name LIKE 'A%'
ORDER BY id;
```

예상 조회 결과는 다섯 건입니다.

---

### 5. Customer 클래스 생성

Customer 클래스를 생성하겠습니다.

```java
package com.example.batch.domain;

import java.time.LocalDate;

public class Customer {

    private Long id;
    private String firstName;
    private String lastName;
    private LocalDate birthDate;

    public Customer() {
    }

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

    public void setId(Long id) {
        this.id = id;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public LocalDate getBirthDate() {
        return birthDate;
    }

    public void setBirthDate(LocalDate birthDate) {
        this.birthDate = birthDate;
    }
}
```

이번 예제에서는 JavaBean 형태로 작성했습니다.

JdbcBatchItemWriter의 beanMapped()가 JavaBean 프로퍼티를 이용하기 때문입니다.

---

### 6. JdbcPagingItemReader 생성

이제 Customer 테이블에서 데이터를 조회하겠습니다.

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> customerReader(
        DataSource dataSource
) {

    return new JdbcPagingItemReaderBuilder<Customer>()
            .name("customerJdbcPagingReader")
            .dataSource(dataSource)
            .pageSize(5)
            .selectClause("""
                    SELECT
                        id,
                        first_name,
                        last_name,
                        birth_date
                    """)
            .fromClause("""
                    FROM customer
                    """)
            .whereClause("""
                    WHERE first_name LIKE :firstName
                    """)
            .sortKeys(
                    Map.of(
                            "id",
                            Order.ASCENDING
                    )
            )
            .parameterValues(
                    Map.of(
                            "firstName",
                            "A%"
                    )
            )
            .rowMapper(
                    (rs, rowNum) -> new Customer(
                            rs.getLong("id"),
                            rs.getString("first_name"),
                            rs.getString("last_name"),
                            rs.getDate("birth_date").toLocalDate()
                    )
            )
            .saveState(true)
            .build();
}
```

이 Reader는 이름이 A로 시작하는 Customer 다섯 건을 조회합니다.

각 레코드는 Customer 객체로 변환됩니다.

---

### 7. JdbcBatchItemWriter 생성

이제 핵심인 JdbcBatchItemWriter를 생성하겠습니다.

```java
@Bean
public JdbcBatchItemWriter<Customer> customerWriter(
        DataSource dataSource
) {

    return new JdbcBatchItemWriterBuilder<Customer>()
            .dataSource(dataSource)
            .sql("""
                    INSERT INTO customer2 (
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
            .assertUpdates(true)
            .build();
}
```

설정이 비교적 단순합니다.

하지만 내부적으로는 여러 작업이 수행됩니다.

#### dataSource 설정

```java
.dataSource(dataSource)
```

데이터베이스 연결 정보를 설정합니다.

#### SQL 설정

```java
.sql("""
        INSERT INTO customer2 (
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
```

Customer2 테이블에 데이터를 INSERT합니다.

#### beanMapped 설정

```java
.beanMapped()
```

Customer 객체의 JavaBean 프로퍼티를 SQL Named Parameter와 연결합니다.

#### assertUpdates 설정

```java
.assertUpdates(true)
```

각 Item의 실행 결과에서 영향을 받은 행이 존재하는지 검증합니다.

이 설정은 기본값이 true이므로 생략할 수도 있습니다.

---

### 8. Job과 Step 전체 구성

이제 JdbcPagingItemReader와 JdbcBatchItemWriter를 연결하겠습니다.

전체 설정 코드는 다음과 같습니다.

```java
package com.example.batch.config;

import java.util.Map;

import javax.sql.DataSource;

import com.example.batch.domain.Customer;

import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.database.JdbcBatchItemWriter;
import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.Order;
import org.springframework.batch.infrastructure.item.database.builder.JdbcBatchItemWriterBuilder;
import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class JdbcBatchWriterConfig {

    @Bean
    public Job customerCopyJob(
            JobRepository jobRepository,
            Step customerCopyStep
    ) {

        return new JobBuilder(
                "customerCopyJob",
                jobRepository
        )
                .start(customerCopyStep)
                .build();
    }

    @Bean
    public Step customerCopyStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            JdbcPagingItemReader<Customer> customerReader,
            JdbcBatchItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder(
                "customerCopyStep",
                jobRepository
        )
                .<Customer, Customer>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public JdbcPagingItemReader<Customer> customerReader(
            DataSource dataSource
    ) {

        return new JdbcPagingItemReaderBuilder<Customer>()
                .name("customerJdbcPagingReader")
                .dataSource(dataSource)
                .pageSize(5)
                .selectClause("""
                        SELECT
                            id,
                            first_name,
                            last_name,
                            birth_date
                        """)
                .fromClause("""
                        FROM customer
                        """)
                .whereClause("""
                        WHERE first_name LIKE :firstName
                        """)
                .sortKeys(
                        Map.of(
                                "id",
                                Order.ASCENDING
                        )
                )
                .parameterValues(
                        Map.of(
                                "firstName",
                                "A%"
                        )
                )
                .rowMapper(
                        (rs, rowNum) -> new Customer(
                                rs.getLong("id"),
                                rs.getString("first_name"),
                                rs.getString("last_name"),
                                rs.getDate("birth_date").toLocalDate()
                        )
                )
                .saveState(true)
                .build();
    }

    @Bean
    public JdbcBatchItemWriter<Customer> customerWriter(
            DataSource dataSource
    ) {

        return new JdbcBatchItemWriterBuilder<Customer>()
                .dataSource(dataSource)
                .sql("""
                        INSERT INTO customer2 (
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
                .assertUpdates(true)
                .build();
    }
}
```

이번 예제에서는 Chunk Size를 5로 설정했습니다.

```java
.<Customer, Customer>chunk(5)
```

따라서 Customer 객체 다섯 개가 하나의 Chunk로 구성됩니다.

```text
Chunk<Customer>

Customer 7
Customer 23
Customer 44
Customer 81
Customer 105
```

이후 JdbcBatchItemWriter가 해당 Chunk를 받아 JDBC Batch로 처리합니다.

---

### 9. Spring Boot 설정

`application.yml` 파일을 작성하겠습니다.

```yaml
spring:
  application:
    name: spring-batch-jdbc-writer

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

이번 예제에서는 H2를 사용합니다.

Customer와 Customer2 테이블은 schema.sql에서 생성합니다.

Customer 데이터는 data.sql에서 생성합니다.

Spring Batch의 실행 메타데이터 테이블은 Batch 스키마 초기화 기능을 이용합니다.

---

### 10. Spring Boot 실행 클래스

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

이제 애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

Spring Boot가 시작되면 Job이 실행됩니다.

Customer 테이블에서 데이터를 조회하고 Customer2 테이블에 저장합니다.

---

### 11. 실행 결과

이번 예제에서는 이름이 A로 시작하는 Customer 다섯 건을 조회합니다.

따라서 JdbcPagingItemReader는 다음 데이터를 반환합니다.

```text
Customer 7
Customer 23
Customer 44
Customer 81
Customer 105
```

JdbcBatchItemWriter는 해당 데이터를 Customer2 테이블에 저장합니다.

정상적으로 Job이 완료된 후 다음 SQL을 실행합니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer2
ORDER BY id;
```

예상 결과는 다음과 같습니다.

| ID | FIRST_NAME | LAST_NAME | BIRTH_DATE |
|---:|---|---|---|
| 7 | Alice7 | Family7 | 1990-01-08 |
| 23 | Alice23 | Family23 | 1990-01-24 |
| 44 | Alice44 | Family44 | 1990-02-14 |
| 81 | Alice81 | Family81 | 1990-03-23 |
| 105 | Alice105 | Family105 | 1990-04-16 |

총 다섯 건의 데이터가 저장됩니다.

건수를 확인하겠습니다.

```sql
SELECT COUNT(*)
FROM customer2;
```

예상 결과는 다음과 같습니다.

```text
5
```

이렇게 JdbcPagingItemReader와 JdbcBatchItemWriter를 연결하여 원본 테이블의 데이터를 다른 테이블로 저장할 수 있습니다.

---

### JdbcBatchItemWriter의 실제 Batch 처리 과정

이제 방금 구현한 예제에서 JdbcBatchItemWriter가 어떻게 동작하는지 살펴보겠습니다.

Step은 JdbcBatchItemWriter에 다섯 개의 Customer 객체를 전달합니다.

```text
Chunk Size = 5

Chunk<Customer>

[Customer 7]
[Customer 23]
[Customer 44]
[Customer 81]
[Customer 105]
```

JdbcBatchItemWriter는 다음 SQL을 사용합니다.

```sql
INSERT INTO customer2 (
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
);
```

각 Customer 객체에서 프로퍼티 값을 추출합니다.

```text
Customer 7

id        = 7
firstName = Alice7
lastName  = Family7
birthDate = 1990-01-08
```

같은 작업을 다섯 개의 Customer에 반복합니다.

그 결과 다섯 개의 파라미터 집합이 만들어집니다.

```text
Parameter 1

[7, Alice7, Family7, 1990-01-08]

Parameter 2

[23, Alice23, Family23, 1990-01-24]

Parameter 3

[44, Alice44, Family44, 1990-02-14]

Parameter 4

[81, Alice81, Family81, 1990-03-23]

Parameter 5

[105, Alice105, Family105, 1990-04-16]
```

이후 JdbcBatchItemWriter는 해당 파라미터 집합을 batchUpdate()에 전달합니다.

```java
namedParameterJdbcTemplate.batchUpdate(
        sql,
        parameters
);
```

이것이 JdbcBatchItemWriter의 핵심적인 동작입니다.

여기서 알아야 할 점은 **Batch 실행이 Writer의 write() 내부에서 수행된다는 것**입니다.

모든 데이터를 메모리에 보관했다가 트랜잭션의 commit() 메서드에서 처음으로 SQL을 실행하는 구조는 아닙니다.

일반적인 흐름에서는 write() 내부에서 batchUpdate()를 호출하여 SQL을 실행하고, 이후 Chunk 트랜잭션이 정상적으로 완료되면 commit합니다.

---

### 트랜잭션 처리

JdbcBatchItemWriter의 중요한 특징은 데이터베이스 트랜잭션에 참여한다는 것입니다.

예를 들어 Chunk Size가 5라고 가정하겠습니다.

```text
Chunk<Customer>

Customer 1
Customer 2
Customer 3
Customer 4
Customer 5
```

Spring Batch는 일반적으로 다음과 같은 흐름으로 처리합니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant TX as Transaction Manager
    participant Writer as JdbcBatchItemWriter
    participant DB as Database

    Step->>TX: 트랜잭션 시작

    Step->>Writer: write(Chunk)

    Writer->>DB: JDBC Batch 실행

    DB-->>Writer: 실행 결과

    Writer-->>Step: write 완료

    Step->>TX: Commit 요청

    TX->>DB: Commit
```

SQL 실행에 실패하면 다음과 같이 처리할 수 있습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant TX as Transaction Manager
    participant Writer as JdbcBatchItemWriter
    participant DB as Database

    Step->>TX: 트랜잭션 시작

    Step->>Writer: write(Chunk)

    Writer->>DB: JDBC Batch 실행

    DB-->>Writer: SQL 오류

    Writer-->>Step: Exception

    Step->>TX: Rollback 요청

    TX->>DB: Rollback
```

예를 들어 다섯 개의 데이터를 INSERT하는 과정에서 세 번째 Item이 Primary Key 중복으로 실패했다고 가정하겠습니다.

```text
Customer 1 → 정상

Customer 2 → 정상

Customer 3 → PK 중복 오류

Customer 4 → 실행 여부는 드라이버에 따라 다를 수 있음

Customer 5 → 실행 여부는 드라이버에 따라 다를 수 있음
```

정상적인 단일 트랜잭션에서 예외가 전파되어 Chunk가 롤백된다면 해당 트랜잭션의 데이터베이스 변경은 롤백됩니다.

다만 JDBC Batch에서 오류 발생 후 나머지 명령을 계속 처리하는지, 실행을 중단하는지는 드라이버에 따라 달라질 수 있습니다.

따라서 Batch 실패 시 개별 SQL의 실행 결과와 최종 트랜잭션 결과는 구분하여 이해해야 합니다.

---

### JDBC Batch의 실행 결과

JDBC의 executeBatch()는 일반적으로 각 Batch 명령의 실행 결과를 나타내는 int 배열을 반환합니다.

예를 들어 다음과 같습니다.

```java
int[] updateCounts =
        preparedStatement.executeBatch();
```

다섯 개의 INSERT가 정상적으로 실행되고 각각 한 행을 변경했다면 다음과 같은 결과가 나올 수 있습니다.

```text
[1, 1, 1, 1, 1]
```

하지만 JDBC Driver와 DBMS에 따라 다른 값이 반환될 수도 있습니다.

대표적인 결과는 다음과 같습니다.

| 결과값 | 의미 |
|---|---|
| 0 | 영향받은 행 없음 |
| 양수 | 영향받은 행 수 |
| SUCCESS_NO_INFO | 성공했지만 영향 행 수를 알 수 없음 |
| EXECUTE_FAILED | Batch 명령 실행 실패 |

`SUCCESS_NO_INFO`와 `EXECUTE_FAILED`는 JDBC에서 정의한 상수입니다.

```java
Statement.SUCCESS_NO_INFO
```

```java
Statement.EXECUTE_FAILED
```

따라서 Batch 실행 결과가 항상 `[1, 1, 1]` 형태로 반환되는 것은 아닙니다.

JdbcBatchItemWriter의 assertUpdates는 이러한 실행 결과를 기반으로 영향 행 수를 검증합니다.

---

### JdbcBatchItemWriter의 성능 최적화

JdbcBatchItemWriter를 사용하는 가장 중요한 이유 중 하나는 성능입니다.

하지만 JDBC Batch를 사용한다고 해서 항상 최적의 성능을 얻는 것은 아닙니다.

실제 성능은 여러 요소에 영향을 받습니다.

#### 1. Chunk Size

Chunk Size는 한 번에 처리하는 Item의 개수를 의미합니다.

예를 들어 전체 데이터가 10,000건이라고 가정하겠습니다.

| Chunk Size | 예상 Chunk 수 |
|---:|---:|
| 10 | 1,000 |
| 100 | 100 |
| 500 | 20 |
| 1,000 | 10 |

Chunk Size가 커지면 트랜잭션 횟수와 Writer 호출 횟수를 줄일 수 있습니다.

하지만 동시에 다음과 같은 비용이 증가할 수 있습니다.

- 메모리 사용량
- 트랜잭션 유지 시간
- 데이터베이스 잠금 유지 시간
- 실패 시 재처리 범위
- 큰 Batch의 실행 시간

따라서 Chunk Size를 무조건 크게 설정하는 것은 적절하지 않습니다.

실무에서는 100, 500, 1,000 등의 크기를 후보로 두고 실제 데이터와 SQL을 기준으로 성능을 측정하는 것이 좋습니다.

#### 2. JDBC Driver

JDBC Batch의 성능은 Driver 구현에 영향을 받습니다.

일부 JDBC Driver는 Batch INSERT를 다중 VALUES SQL로 재작성하는 기능을 제공합니다.

예를 들어 MySQL Connector/J에서는 다음과 같은 설정을 사용할 수 있습니다.

```properties
rewriteBatchedStatements=true
```

이 설정은 드라이버가 지원하는 Batch SQL 재작성 최적화에 사용됩니다.

하지만 모든 JDBC Driver에서 동일한 설정을 제공하는 것은 아닙니다.

따라서 실제 사용하는 DBMS와 Driver의 Batch 처리 특성을 확인해야 합니다.

#### 3. 인덱스

대량 INSERT에서는 인덱스 유지 비용도 중요합니다.

테이블에 인덱스가 많을수록 데이터를 저장할 때 인덱스도 함께 갱신해야 합니다.

특히 수백만 건 이상의 데이터를 적재하는 경우에는 인덱스 구조가 성능에 큰 영향을 줄 수 있습니다.

다만 인덱스를 무조건 제거하는 것이 좋은 방법은 아닙니다.

서비스가 데이터를 조회하는 방식과 데이터 적재 시점, 인덱스 생성 비용 등을 함께 고려해야 합니다.

#### 4. 트랜잭션 크기

하나의 Chunk가 하나의 트랜잭션으로 처리되는 일반적인 구조에서는 Chunk Size가 트랜잭션 크기에 영향을 줍니다.

Chunk Size가 크면 Commit 횟수를 줄일 수 있습니다.

하지만 실패했을 때 롤백해야 하는 범위도 커질 수 있습니다.

따라서 데이터베이스의 Undo/Redo Log, WAL, Lock 등의 비용을 함께 고려해야 합니다.

---

### 재시작과 중복 데이터 처리

JdbcBatchItemWriter 자체는 데이터를 읽은 위치를 저장하지 않습니다.

Reader가 데이터를 읽고 Writer가 SQL을 실행하는 구조이기 때문입니다.

재시작 시 중요한 것은 다음 두 가지입니다.

첫 번째는 Reader의 읽기 위치가 정상적으로 복원되는가입니다.

두 번째는 이미 처리한 데이터가 중복 저장되지 않도록 하는가입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Chunk 1

Customer 1 ~ 100

COMMIT
```

첫 번째 Chunk가 정상적으로 완료되었습니다.

이후 두 번째 Chunk에서 오류가 발생합니다.

```text
Chunk 2

Customer 101 ~ 200

ERROR
```

정상적인 재시작에서는 마지막 커밋 상태를 기준으로 처리를 이어가야 합니다.

하지만 Reader가 처음부터 데이터를 다시 조회하거나, 별도의 새로운 Job 실행에서 동일한 데이터를 처리한다면 기존 데이터를 다시 INSERT할 수 있습니다.

이 경우 Primary Key 중복 오류가 발생할 수 있습니다.

따라서 실무에서는 멱등성을 고려해야 합니다.

---

### 멱등성을 고려한 JDBC Batch 처리

멱등성이란 동일한 작업을 여러 번 수행하더라도 의도한 최종 결과가 유지되는 성질입니다.

예를 들어 다음 INSERT는 동일한 ID의 데이터가 이미 존재한다면 실패할 수 있습니다.

```sql
INSERT INTO customer2 (
    id,
    first_name
)
VALUES (
    :id,
    :firstName
);
```

반면 데이터베이스가 지원하는 UPSERT 기능을 이용하면 동일한 ID가 존재하는 경우 UPDATE하도록 구성할 수 있습니다.

예를 들어 PostgreSQL에서는 다음과 같이 작성할 수 있습니다.

```sql
INSERT INTO customer2 (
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
ON CONFLICT (id)
DO UPDATE SET
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    birth_date = EXCLUDED.birth_date;
```

이 SQL은 같은 ID가 이미 존재하면 데이터를 UPDATE합니다.

따라서 동일한 데이터를 다시 처리하더라도 Primary Key 중복 오류가 발생하지 않도록 구성할 수 있습니다.

하지만 UPSERT가 항상 완전한 멱등성을 보장하는 것은 아닙니다.

예를 들어 UPDATE 과정에서 수정 시간이 변경되거나 Trigger가 실행된다면 반복 실행에 따른 부작용이 발생할 수 있습니다.

따라서 멱등성은 SQL 문법뿐 아니라 비즈니스 처리 결과를 기준으로 검증해야 합니다.

---

### JdbcBatchItemWriter에서 자주 발생하는 문제

#### 1. Named Parameter 이름 불일치

SQL에서 다음과 같이 설정했다고 가정하겠습니다.

```sql
VALUES (
    :id,
    :customerName
);
```

하지만 Customer 클래스에는 customerName 프로퍼티가 존재하지 않습니다.

이 경우 SQL 파라미터 매핑 과정에서 오류가 발생할 수 있습니다.

따라서 프로퍼티 이름과 Named Parameter를 정확하게 일치시켜야 합니다.

#### 2. SQL 파라미터 순서 불일치

Positional Parameter를 사용하는 경우 다음과 같은 SQL이 있다고 가정하겠습니다.

```sql
VALUES (?, ?);
```

첫 번째 값은 id입니다.

두 번째 값은 firstName입니다.

그런데 Setter에서 순서를 반대로 지정하면 데이터 타입 오류 또는 잘못된 데이터 저장이 발생할 수 있습니다.

#### 3. Primary Key 중복

이미 존재하는 ID를 INSERT하면 Primary Key 중복 오류가 발생할 수 있습니다.

이러한 경우에는 재시작 정책과 중복 처리 정책을 함께 검토해야 합니다.

#### 4. Batch Size가 지나치게 큼

Chunk Size가 지나치게 크면 데이터베이스의 트랜잭션 비용과 메모리 사용량이 증가할 수 있습니다.

따라서 성능 측정을 통해 적절한 크기를 결정해야 합니다.

#### 5. UPDATE 0건 처리

UPDATE나 DELETE의 대상 데이터가 존재하지 않을 수 있습니다.

이러한 경우 assertUpdates(true)가 예외를 발생시킬 수 있습니다.

하지만 모든 UPDATE 0건이 오류를 의미하는 것은 아닙니다.

예를 들어 이미 삭제된 데이터를 다시 삭제하는 작업이라면 DELETE 0건을 정상적인 결과로 간주할 수도 있습니다.

따라서 assertUpdates의 설정은 비즈니스 요구사항에 따라 결정해야 합니다.

---

### 실무에서의 활용

#### 1. Reader와 Writer의 Chunk 크기를 고려해야 한다

JdbcPagingItemReader의 Page Size와 Step의 Chunk Size는 서로 다른 개념입니다.

Page Size는 데이터베이스에서 한 번에 조회할 데이터 수입니다.

Chunk Size는 하나의 트랜잭션에서 처리할 Item 수입니다.

따라서 다음과 같이 설정할 수 있습니다.

```java
.pageSize(100)
```

```java
.<Customer, Customer>chunk(500)
```

이 경우 Reader는 100건씩 조회하지만, Writer는 최대 500건을 하나의 Chunk로 처리합니다.

두 값이 반드시 같아야 하는 것은 아닙니다.

다만 메모리 사용량과 데이터베이스 처리 효율을 고려하여 적절하게 조정해야 합니다.

#### 2. 대량 INSERT와 UPDATE의 처리 전략을 구분해야 한다

INSERT는 새로운 데이터를 생성합니다.

UPDATE는 기존 데이터를 변경합니다.

따라서 동일한 JdbcBatchItemWriter를 사용하더라도 성능 특성은 달라질 수 있습니다.

특히 UPDATE는 WHERE 조건에 사용하는 컬럼의 인덱스가 중요합니다.

예를 들어 다음 SQL을 생각해 보겠습니다.

```sql
UPDATE customer2
SET first_name = :firstName
WHERE id = :id;
```

ID가 Primary Key라면 일반적으로 인덱스를 이용하여 대상 행을 찾을 수 있습니다.

반면 적절한 인덱스가 없는 조건으로 대량 UPDATE를 수행하면 성능 문제가 발생할 수 있습니다.

#### 3. SQL 실행 결과를 모니터링해야 한다

배치 작업에서는 단순히 Job이 성공했는지뿐 아니라 실제로 몇 건의 데이터를 처리했는지도 중요합니다.

예를 들어 다음과 같은 지표를 수집할 수 있습니다.

```text
Read Count  = 10,000

Write Count = 10,000

Commit Count = 100

Rollback Count = 0
```

다만 Write Count는 Spring Batch가 Writer에 전달하여 처리한 Item 수를 의미하며, 데이터베이스의 실제 변경 행 수와 항상 동일하지는 않습니다.

예를 들어 하나의 Item이 여러 행을 UPDATE하는 SQL을 실행할 수도 있기 때문입니다.

따라서 정산이나 대사 작업에서는 실제 데이터베이스의 변경 건수도 별도로 검증하는 것이 좋습니다.

#### 4. 데이터베이스별 Batch 최적화 기능을 확인해야 한다

JDBC Batch의 성능은 DBMS와 Driver에 따라 달라질 수 있습니다.

예를 들어 MySQL, PostgreSQL, Oracle, SQL Server 등은 각각 Batch 처리와 SQL 최적화 방식이 다릅니다.

따라서 특정 환경에서 빠르게 동작하는 설정이 다른 환경에서도 동일한 성능을 보장하지는 않습니다.

실무에서는 실제 운영 DBMS와 유사한 환경에서 성능 테스트를 수행하는 것이 중요합니다.

#### 5. 데이터 변경 작업의 트랜잭션 범위를 명확히 해야 한다

JdbcBatchItemWriter는 일반적으로 Step의 Chunk 트랜잭션에 참여합니다.

따라서 같은 Chunk에서 오류가 발생하면 해당 트랜잭션의 변경 작업이 롤백될 수 있습니다.

하지만 Reader와 Writer가 서로 다른 DataSource를 사용하거나 별도의 트랜잭션 관리자가 적용되어 있다면 동작이 달라질 수 있습니다.

따라서 여러 데이터베이스를 사용하는 시스템에서는 트랜잭션 경계를 명확하게 설계해야 합니다.

#### 6. 재시작 가능한 배치에서는 멱등성을 함께 고려해야 한다

정상적인 재시작에서는 Spring Batch가 이전 실행 상태를 복원합니다.

하지만 실제 운영에서는 재시작뿐 아니라 동일 데이터를 처리하는 새로운 Job 실행, 수동 재처리, 장애 복구 등의 상황도 존재합니다.

따라서 중요한 데이터 저장 작업에서는 중복 실행을 고려해야 합니다.

대표적인 방법은 다음과 같습니다.

- Primary Key 또는 Unique Key 활용
- UPSERT
- 처리 이력 테이블
- 비즈니스 키 기반 중복 검증
- Job 실행 식별자 관리

이러한 방법을 적절하게 조합하면 중복 처리 위험을 줄일 수 있습니다.

#### 7. JDBC Batch와 JPA Batch의 차이를 이해해야 한다

JdbcBatchItemWriter는 JDBC Batch 기능을 직접 사용합니다.

반면 JpaItemWriter는 EntityManager를 이용하여 엔티티의 persist() 또는 merge()를 수행합니다.

따라서 두 구현체의 처리 방식은 다릅니다.

| 구분 | JdbcBatchItemWriter | JpaItemWriter |
|---|---|---|
| 주요 기술 | JDBC | JPA |
| 입력 데이터 | POJO, Map 등 | JPA Entity |
| SQL 설정 | 개발자가 직접 작성 | JPA가 SQL 생성 |
| Batch 실행 | JDBC Batch | JPA Provider 설정에 영향 |
| 객체 상태 관리 | 없음 | 영속성 컨텍스트 사용 |
| 주요 활용 | 대량 SQL 처리 | 엔티티 중심 데이터 처리 |

대량 데이터를 빠르게 저장해야 하고 SQL을 직접 제어해야 한다면 JdbcBatchItemWriter가 적합할 수 있습니다.

반면 엔티티 중심의 비즈니스 로직과 JPA 매핑 기능이 중요하다면 JpaItemWriter를 고려할 수 있습니다.

#### 8. 데이터 저장 전 검증 단계를 구성할 수 있다

JdbcBatchItemWriter는 전달받은 데이터를 SQL에 바인딩하여 실행합니다.

하지만 데이터의 비즈니스 유효성을 자동으로 검증하지는 않습니다.

따라서 ItemProcessor를 이용하여 저장 전 데이터를 검증할 수 있습니다.

예를 들어 다음과 같은 검증이 필요할 수 있습니다.

```java
public Customer process(Customer customer) {

    if (customer.getId() == null) {
        throw new IllegalArgumentException(
                "Customer ID는 필수입니다."
        );
    }

    if (customer.getFirstName() == null) {
        throw new IllegalArgumentException(
                "Customer 이름은 필수입니다."
        );
    }

    return customer;
}
```

이러한 검증을 통해 데이터베이스 제약 조건 오류를 사전에 발견할 수 있습니다.

다만 데이터베이스의 제약 조건도 최종적인 데이터 정합성 보호 수단으로 유지해야 합니다.

#### 9. Batch 오류와 데이터 오류를 구분해야 한다

JdbcBatchItemWriter에서 발생하는 오류는 크게 두 가지로 구분할 수 있습니다.

첫 번째는 데이터 자체의 문제입니다.

예를 들어 Primary Key 중복, NOT NULL 위반, 타입 불일치 등이 있습니다.

두 번째는 데이터베이스 환경의 문제입니다.

예를 들어 Connection 오류, Lock Timeout, Deadlock 등이 있습니다.

이 두 유형은 처리 전략이 다를 수 있습니다.

데이터 오류는 재시도해도 동일하게 실패할 수 있습니다.

반면 일시적인 Lock Timeout이나 Deadlock은 재시도로 해결될 수 있습니다.

따라서 실제 운영에서는 예외 유형에 따라 Retry 또는 Skip 정책을 구분해야 합니다.

#### 10. Batch 성능은 실제 실행 시간으로 검증해야 한다

JDBC Batch를 사용한다고 해서 모든 환경에서 동일한 성능 개선이 발생하는 것은 아닙니다.

성능은 다음 요소에 영향을 받습니다.

| 요소 | 영향 |
|---|---|
| Chunk Size | 트랜잭션 크기 및 호출 횟수 |
| JDBC Driver | Batch 실행 및 SQL 재작성 |
| DBMS | SQL 실행 계획 및 내부 처리 |
| 인덱스 | INSERT·UPDATE 비용 |
| 네트워크 | 요청과 응답 비용 |
| 데이터 크기 | 파라미터 및 I/O 비용 |
| 트랜잭션 | Commit 및 Rollback 비용 |
| 동시 실행 | 잠금과 자원 경합 |

따라서 단건 INSERT와 JDBC Batch의 실행 시간을 비교하고, Chunk Size별 성능도 측정하는 것이 좋습니다.

---

### JdbcBatchItemWriter와 다른 DB Writer 비교

지금까지 살펴본 주요 DB 기반 Writer를 비교하겠습니다.

| 구현체 | 주요 역할 | 특징 |
|---|---|---|
| JdbcBatchItemWriter | JDBC Batch로 SQL 실행 | 직접 SQL 제어 가능 |
| JpaItemWriter | JPA Entity 저장 | 영속성 컨텍스트 활용 |
| ItemWriterAdapter | 기존 Service/DAO에 위임 | 기존 코드 재사용 |

JdbcBatchItemWriter는 SQL을 직접 작성하고 일괄 실행하는 데 적합합니다.

JpaItemWriter는 JPA 엔티티의 상태를 관리하면서 데이터를 저장하는 데 적합합니다.

ItemWriterAdapter는 이미 존재하는 Service나 DAO의 메서드를 ItemWriter와 연결할 때 유용합니다.

각 구현체는 비슷한 목적을 가지고 있지만 내부 처리 방식과 적용 상황에 차이가 있습니다.

---

### 전체 구조

지금까지 살펴본 JdbcBatchItemWriter의 전체 처리 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["JdbcPagingItemReader"]

    C --> D["Customer 테이블 조회"]

    D --> E["RowMapper"]

    E --> F["Customer 객체"]

    F --> G["Chunk<Customer>"]

    G --> H["JdbcBatchItemWriter"]

    H --> I{"파라미터 방식"}

    I -->|"Named Parameter"| J["BeanPropertyItemSqlParameterSourceProvider"]

    I -->|"Positional Parameter"| K["ItemPreparedStatementSetter"]

    J --> L["SqlParameterSource 배열"]

    K --> M["PreparedStatement 파라미터"]

    L --> N["batchUpdate()"]

    M --> N

    N --> O["JDBC Batch"]

    O --> P["Customer2 테이블"]

    P --> Q["영향 행 수 확인"]

    Q --> R{"정상 실행?"}

    R -->|"예"| S["Chunk Commit"]

    R -->|"아니요"| T["Rollback"]
```

각 구성 요소의 역할을 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JdbcPagingItemReader | 데이터베이스에서 데이터 조회 |
| RowMapper | ResultSet을 Customer 객체로 변환 |
| Chunk | 여러 Item을 처리 단위로 구성 |
| JdbcBatchItemWriter | JDBC Batch 방식으로 데이터 저장 |
| BeanPropertyItemSqlParameterSourceProvider | JavaBean 프로퍼티를 SQL 파라미터로 변환 |
| ColumnMapItemPreparedStatementSetter | Map의 값을 PreparedStatement에 설정 |
| ItemPreparedStatementSetter | Positional Parameter 매핑 |
| NamedParameterJdbcTemplate | Named Parameter 기반 Batch 처리 |
| JdbcTemplate | JDBC SQL 실행 |
| batchUpdate() | 여러 파라미터 집합을 Batch로 실행 |
| assertUpdates | 영향 행 수 검증 |
| TransactionManager | Chunk 트랜잭션 관리 |

이 구조에서 핵심은 Spring Batch의 Chunk 처리와 JDBC Batch 실행이 결합된다는 점입니다.

JdbcPagingItemReader는 데이터를 조회합니다.

RowMapper는 조회 결과를 Customer 객체로 변환합니다.

Spring Batch는 Customer 객체들을 Chunk에 저장합니다.

JdbcBatchItemWriter는 Chunk에 포함된 Item의 값을 SQL 파라미터와 매핑합니다.

마지막으로 JDBC Batch를 이용하여 여러 SQL 실행을 효율적으로 처리합니다.

---

### 정리

Spring Batch의 `JdbcBatchItemWriter`는 JDBC Batch 기능을 이용하여 여러 Item의 SQL을 일괄 실행하는 ItemWriter 구현체입니다.

일반적으로 INSERT, UPDATE, DELETE 작업에 사용됩니다.

JdbcBatchItemWriter는 DataSource와 SQL을 설정하고, SQL에 사용할 파라미터 매핑 방식을 지정하여 생성할 수 있습니다.

대표적인 매핑 방식은 beanMapped()와 columnMapped()입니다.

beanMapped()는 JavaBean 객체의 프로퍼티를 Named Parameter와 연결합니다.

이 과정에서는 BeanPropertyItemSqlParameterSourceProvider가 사용됩니다.

columnMapped()는 Map 형태의 Item을 PreparedStatement의 Positional Parameter와 연결합니다.

이 과정에서는 ColumnMapItemPreparedStatementSetter가 사용됩니다.

또한 직접 ItemSqlParameterSourceProvider 또는 ItemPreparedStatementSetter를 구현하여 매핑 방식을 제어할 수도 있습니다.

JdbcBatchItemWriter는 각 Item에 대한 SQL 파라미터를 구성한 뒤 batchUpdate()를 이용하여 JDBC Batch를 실행합니다.

이러한 방식은 반복적인 단건 SQL 실행보다 성능상 이점을 제공할 수 있습니다.

하지만 JDBC Batch가 반드시 하나의 다중 VALUES SQL을 실행하는 것은 아닙니다.

실제 SQL 전달 방식은 JDBC Driver와 DBMS의 구현에 따라 달라질 수 있습니다.

또한 JdbcBatchItemWriter는 일반적으로 Chunk 트랜잭션에 참여합니다.

따라서 같은 Chunk에서 SQL 실행 오류가 발생하면 트랜잭션 롤백을 통해 데이터베이스 변경 작업을 되돌릴 수 있습니다.

다만 안정적인 재시작을 위해서는 Reader의 상태 복원과 중복 데이터 처리 정책도 함께 설계해야 합니다.

대량 데이터 처리에서는 Chunk Size, JDBC Driver, 인덱스, 트랜잭션 크기, 데이터베이스 성능 등을 함께 고려해야 합니다.

특히 실제 운영 환경에서는 **JDBC Batch의 실행 방식, Named Parameter와 Positional Parameter의 차이, 영향 행 수 검증, 트랜잭션 처리, 멱등성 및 성능 최적화 전략을 정확하게 이해하는 것이 중요합니다.**

#### 한 줄 요약

**JdbcBatchItemWriter는 Chunk에 포함된 여러 Item을 SQL 파라미터와 매핑하고 JDBC의 batchUpdate()를 통해 INSERT·UPDATE·DELETE를 일괄 실행하는 Spring Batch의 ItemWriter로, beanMapped()와 columnMapped()를 이용한 파라미터 매핑과 Chunk 트랜잭션, 영향 행 수 검증 및 재시작 안정성을 함께 고려해야 합니다.**

## DB - JpaItemWriter


### Spring Batch JpaItemWriter의 개념과 내부 동작 및 JPA Entity 저장 방법

Spring Batch는 데이터베이스에 데이터를 기록하기 위한 여러 ItemWriter 구현체를 제공합니다.

대표적인 구현체는 `JdbcBatchItemWriter`와 `JpaItemWriter`입니다.

두 구현체 모두 데이터베이스에 데이터를 저장한다는 공통점이 있지만, 내부 처리 방식에는 중요한 차이가 있습니다.

`JdbcBatchItemWriter`는 개발자가 작성한 SQL을 JDBC Batch 방식으로 실행합니다.

반면 `JpaItemWriter`는 JPA의 `EntityManager`를 이용하여 Entity를 영속성 컨텍스트에 저장하고 데이터베이스에 반영합니다.

예를 들어 다음과 같은 Customer 테이블이 있다고 가정하겠습니다.

| ID | FIRST_NAME | LAST_NAME | BIRTH_DATE |
|---:|---|---|---|
| 1 | Alice | Kim | 1990-01-01 |
| 2 | Andrew | Lee | 1992-05-10 |
| 3 | Amy | Park | 1995-09-20 |

이 데이터를 다른 테이블로 복사해야 한다면 다음과 같은 구조를 구성할 수 있습니다.

```mermaid
flowchart TD
    A["Customer 테이블"] --> B["JdbcPagingItemReader"]
    B --> C["Customer 객체"]
    C --> D["ItemProcessor"]
    D --> E["Customer2Entity"]
    E --> F["Chunk"]
    F --> G["JpaItemWriter"]
    G --> H["EntityManager"]
    H --> I["영속성 컨텍스트"]
    I --> J["Customer2 테이블"]
```

처리 과정은 다음과 같습니다.

1. JdbcPagingItemReader가 Customer 테이블에서 데이터를 조회합니다.
2. RowMapper가 조회한 데이터를 Customer 객체로 변환합니다.
3. ItemProcessor가 Customer 객체를 JPA Entity인 Customer2Entity로 변환합니다.
4. Spring Batch가 변환된 Entity를 Chunk로 구성합니다.
5. JpaItemWriter가 EntityManager를 통해 Entity를 영속화합니다.
6. EntityManager가 `flush()`를 호출하여 변경 내용을 데이터베이스에 반영합니다.
7. Chunk 트랜잭션이 정상적으로 완료되면 커밋합니다.

이러한 구조는 데이터 마이그레이션, 대량 데이터 적재, 도메인 데이터 변환, 정산 결과 저장 등의 작업에서 활용할 수 있습니다.

이번에는 JpaItemWriter의 기본 개념부터 내부 처리 과정, JPA Entity의 상태 변화, 실제 Job 구현 및 성능 최적화까지 살펴보겠습니다.

---

### 개념

#### JpaItemWriter란?

`JpaItemWriter<T>`는 JPA EntityManager를 이용하여 전달받은 Entity를 데이터베이스에 저장하는 Spring Batch의 ItemWriter 구현체입니다.

Spring Batch의 ItemWriter 인터페이스는 다음과 같은 메서드를 제공합니다.

```java
public interface ItemWriter<T> {

    void write(Chunk<? extends T> chunk) throws Exception;
}
```

JpaItemWriter 역시 이 인터페이스를 구현합니다.

Spring Batch는 ItemReader와 ItemProcessor에서 처리한 데이터를 Chunk로 구성하고 JpaItemWriter에 전달합니다.

예를 들어 Chunk Size를 5로 설정했다고 가정하겠습니다.

```text
Chunk<Customer2Entity>

[
    Customer2Entity 1,
    Customer2Entity 2,
    Customer2Entity 3,
    Customer2Entity 4,
    Customer2Entity 5
]
```

JpaItemWriter는 이 Chunk에 포함된 Entity를 순회하면서 EntityManager의 `persist()` 또는 `merge()`를 호출합니다.

그리고 마지막에 `flush()`를 수행합니다.

Spring Batch 5.1 이상에서는 기본적으로 영속성 컨텍스트를 `clear()`하는 동작도 수행합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Chunk<Entity>"] --> B["JpaItemWriter.write()"]
    B --> C["EntityManager"]
    C --> D{"usePersist"}

    D -->|"true"| E["persist()"]
    D -->|"false"| F["merge()"]

    E --> G["flush()"]
    F --> G

    G --> H{"clearPersistenceContext"}

    H -->|"true"| I["clear()"]
    H -->|"false"| J["영속성 컨텍스트 유지"]

    I --> K["트랜잭션 커밋"]
    J --> K
```

여기서 중요한 점은 `flush()`가 곧 트랜잭션 커밋을 의미하지 않는다는 것입니다.

이 부분은 뒤에서 자세히 살펴보겠습니다.

#### JpaItemWriter의 주요 특징

| 특징 | 설명 |
|---|---|
| 구현체 | JpaItemWriter |
| 주요 기술 | JPA |
| 입력 데이터 | JPA Entity |
| 필수 설정 | EntityManagerFactory |
| 기본 저장 방식 | merge() |
| 선택적 저장 방식 | persist() |
| 영속성 컨텍스트 | 사용 |
| SQL 작성 | 별도의 INSERT SQL 불필요 |
| Flush | Chunk의 Entity 처리 후 실행 |
| Clear | 기본적으로 Flush 후 실행 |
| 트랜잭션 | Spring 관리 트랜잭션 필요 |
| 성능 최적화 | JPA Provider의 JDBC Batch 설정 활용 |

JdbcBatchItemWriter와 가장 큰 차이는 SQL을 직접 작성하지 않는다는 점입니다.

JpaItemWriter에서는 EntityManager가 Entity의 매핑 정보를 이용하여 필요한 SQL을 생성합니다.

---

### 왜 JpaItemWriter를 사용하는가?

#### 1. SQL을 직접 작성하지 않고 Entity를 저장하기 위해

JdbcBatchItemWriter에서는 다음과 같은 SQL을 작성해야 합니다.

```sql
INSERT INTO customer2 (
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
);
```

그리고 Java 객체의 프로퍼티를 SQL 파라미터와 연결해야 합니다.

반면 JpaItemWriter는 별도의 INSERT SQL을 작성하지 않습니다.

다음과 같이 EntityManagerFactory와 저장 방식을 설정하면 됩니다.

```java
return new JpaItemWriterBuilder<Customer2Entity>()
        .entityManagerFactory(entityManagerFactory)
        .usePersist(true)
        .build();
```

JPA는 Entity의 매핑 정보를 이용하여 필요한 SQL을 생성합니다.

#### 2. JPA의 영속성 컨텍스트를 활용하기 위해

JpaItemWriter는 EntityManager를 통해 데이터를 저장합니다.

따라서 JPA의 영속성 컨텍스트와 엔티티 상태 관리 기능을 활용할 수 있습니다.

대표적인 Entity 상태는 다음과 같습니다.

| 상태 | 설명 |
|---|---|
| 비영속(Transient) | 영속성 컨텍스트에서 관리하지 않는 새로운 객체 |
| 영속(Managed) | 영속성 컨텍스트에서 관리하는 객체 |
| 준영속(Detached) | 과거에 관리되었지만 현재는 영속성 컨텍스트에서 분리된 객체 |
| 삭제(Removed) | 삭제 예정 상태의 객체 |

JpaItemWriter에서 사용하는 persist()와 merge()는 Entity의 상태에 영향을 줍니다.

따라서 두 메서드의 차이를 이해하는 것이 중요합니다.

#### 3. 도메인 모델과 데이터 저장 구조를 연결하기 위해

일반적인 배치에서는 ItemReader가 항상 JPA Entity를 반환하는 것은 아닙니다.

예를 들어 JdbcPagingItemReader는 SQL 조회 결과를 일반 Java 객체로 변환할 수 있습니다.

이 객체는 JPA Entity가 아닐 수 있습니다.

따라서 ItemProcessor에서 일반 객체를 Entity로 변환한 후 JpaItemWriter에 전달하는 구조를 사용할 수 있습니다.

```text
JdbcPagingItemReader
        │
        ▼
Customer 일반 객체
        │
        ▼
ItemProcessor
        │
        ▼
Customer2Entity
        │
        ▼
JpaItemWriter
        │
        ▼
Database
```

이러한 방식은 데이터 조회 모델과 저장 모델을 분리하는 데 유용합니다.

---

### JpaItemWriter의 주요 API

Spring Batch는 JpaItemWriter를 생성하기 위한 Builder를 제공합니다.

```java
return new JpaItemWriterBuilder<Customer2Entity>()
        .entityManagerFactory(entityManagerFactory)
        .usePersist(true)
        .clearPersistenceContext(true)
        .build();
```

대표적인 API는 다음과 같습니다.

| API | 역할 | 기본값 |
|---|---|---|
| entityManagerFactory() | EntityManagerFactory 설정 | 필수 |
| usePersist() | persist() 사용 여부 | false |
| clearPersistenceContext() | 처리 후 영속성 컨텍스트 초기화 여부 | true |
| build() | JpaItemWriter 생성 | - |

여기서 두 가지 기본값을 정확하게 이해해야 합니다.

**첫 번째는 usePersist입니다.**

```java
.usePersist(false)
```

기본값은 false입니다.

따라서 별도로 설정하지 않으면 merge()를 사용합니다.

**두 번째는 clearPersistenceContext입니다.**

```java
.clearPersistenceContext(true)
```

기본값은 true입니다.

따라서 영속성 컨텍스트를 Flush한 이후 Clear합니다.

이 설정은 Spring Batch 5.1부터 제공됩니다.

---

### entityManagerFactory()

`entityManagerFactory()`는 JpaItemWriter가 사용할 EntityManagerFactory를 지정합니다.

```java
.entityManagerFactory(entityManagerFactory)
```

EntityManagerFactory는 EntityManager를 제공하는 JPA의 핵심 구성 요소입니다.

EntityManager는 다음과 같은 기능을 수행합니다.

- Entity 영속화
- Entity 조회
- Entity 상태 관리
- 변경 감지
- 영속성 컨텍스트 Flush
- 영속성 컨텍스트 Clear

JpaItemWriter는 EntityManagerFactory를 이용하여 Spring 관리 트랜잭션에 참여하는 EntityManager에 접근합니다.

여기서 중요한 점은 JpaItemWriter가 별도의 독립적인 트랜잭션을 마음대로 시작하는 것이 아니라는 사실입니다.

**JpaItemWriter는 Spring이 관리하는 트랜잭션 안에서 호출되어야 합니다.**

따라서 Step의 TransactionManager 설정이 중요합니다.

---

### usePersist()

`usePersist()`는 JpaItemWriter가 EntityManager의 persist()와 merge() 중 어떤 메서드를 사용할지 결정합니다.

#### usePersist(true)

```java
.usePersist(true)
```

이 설정에서는 persist()를 사용합니다.

개념적으로 다음과 같습니다.

```java
entityManager.persist(entity);
```

주로 새로운 Entity를 저장할 때 사용합니다.

#### usePersist(false)

```java
.usePersist(false)
```

이 설정에서는 merge()를 사용합니다.

```java
entityManager.merge(entity);
```

기본값은 false입니다.

따라서 JpaItemWriter에서 usePersist를 설정하지 않으면 merge()가 사용됩니다.

두 방식은 목적과 내부 처리 방식이 다릅니다.

---

### persist()란?

`persist()`는 새로운 Entity를 영속성 컨텍스트에 등록하는 메서드입니다.

예를 들어 다음과 같은 Entity가 있다고 가정하겠습니다.

```java
Customer2Entity entity =
        new Customer2Entity(
                1L,
                "Alice",
                "Kim",
                LocalDate.of(1990, 1, 1)
        );
```

이 객체는 아직 EntityManager에서 관리하지 않는 새로운 객체입니다.

따라서 비영속 상태입니다.

```text
Customer2Entity

상태 = 비영속
```

이때 persist()를 호출합니다.

```java
entityManager.persist(entity);
```

Entity는 영속성 컨텍스트의 관리 대상이 됩니다.

```mermaid
flowchart LR
    A["비영속 Entity"] -->|"persist()"| B["영속 Entity"]
    B -->|"flush()"| C["SQL 실행"]
    C -->|"commit()"| D["트랜잭션 커밋"]
```

여기서 중요한 점은 persist()를 호출하는 순간 반드시 INSERT SQL이 실행되는 것은 아니라는 사실입니다.

일반적인 경우 JPA는 Entity를 영속성 컨텍스트에 등록하고, Flush 시점에 SQL을 실행할 수 있습니다.

다만 IDENTITY 식별자 생성 전략처럼 데이터베이스에서 ID를 즉시 받아야 하는 경우에는 INSERT가 더 일찍 실행될 수 있습니다.

따라서 persist()와 INSERT SQL 실행 시점은 항상 같지 않습니다.

#### persist()의 특징

| 특징 | 설명 |
|---|---|
| 주요 대상 | 새로운 Entity |
| 반환값 | void |
| Entity 상태 | 영속 상태로 전환 |
| INSERT 시점 | Flush 또는 식별자 생성 전략 등에 따라 달라짐 |
| 기존 데이터 처리 | 적합하지 않을 수 있음 |
| 중복 ID | 예외 발생 가능 |

따라서 **이번 예제처럼 존재하지 않는 Customer2 데이터를 새로 생성하는 작업에서는 usePersist(true)를 사용하는 것이 적절합니다.**

---

### merge()란?

`merge()`는 전달받은 Entity의 상태를 영속성 컨텍스트에서 관리되는 Entity에 병합하는 메서드입니다.

예를 들어 다음 Entity가 있다고 가정하겠습니다.

```java
Customer2Entity entity =
        new Customer2Entity(
                1L,
                "Alice",
                "Kim",
                LocalDate.of(1990, 1, 1)
        );
```

이때 merge()를 호출합니다.

```java
Customer2Entity managedEntity =
        entityManager.merge(entity);
```

merge()는 영속성 컨텍스트에서 관리되는 Entity를 반환합니다.

여기서 중요한 점은 **merge()에 전달한 객체와 반환된 객체가 반드시 동일한 인스턴스는 아니라는 사실**입니다.

예를 들어 다음과 같이 동작할 수 있습니다.

```text
전달한 Entity
    │
    ▼
merge()
    │
    ▼
관리 대상 Entity 반환
```

따라서 다음 두 객체는 서로 다른 인스턴스일 수 있습니다.

```java
Customer2Entity detachedEntity = ...;

Customer2Entity managedEntity =
        entityManager.merge(detachedEntity);
```

merge()에 전달된 detachedEntity 자체가 영속 상태로 전환된다고 이해해서는 안 됩니다.

대신 병합된 상태를 가진 관리 대상 Entity가 반환됩니다.

#### merge()의 특징

| 특징 | 설명 |
|---|---|
| 주요 대상 | 준영속 Entity 또는 병합 대상 Entity |
| 반환값 | 영속 상태의 Entity |
| 기존 데이터 | UPDATE 가능 |
| 신규 데이터 | INSERT 가능 |
| 추가 조회 | Entity 상태 및 ID 전략에 따라 SELECT 발생 가능 |
| 주의사항 | 반환 객체와 전달 객체가 다를 수 있음 |

merge()는 UPDATE 전용 메서드가 아닙니다.

대상 데이터가 존재하지 않는 경우 INSERT가 발생할 수도 있습니다.

따라서 merge()를 단순히 UPDATE와 동일한 개념으로 이해해서는 안 됩니다.

---

### persist()와 merge()의 차이

두 메서드의 차이를 정리하면 다음과 같습니다.

| 구분 | persist() | merge() |
|---|---|---|
| 주요 목적 | 새로운 Entity 영속화 | Entity 상태 병합 |
| 일반적인 대상 | 비영속 Entity | 준영속 Entity 등 |
| 반환값 | void | 관리 대상 Entity |
| 새로운 데이터 | INSERT 가능 | INSERT 가능 |
| 기존 데이터 | 중복 오류 가능 | UPDATE 가능 |
| SELECT 발생 | 일반적으로 불필요 | 상황에 따라 발생 |
| Entity 인스턴스 | 전달 객체가 관리 대상이 됨 | 별도의 관리 객체를 반환할 수 있음 |
| JpaItemWriter 설정 | usePersist(true) | usePersist(false) |
| JpaItemWriter 기본값 | 아니요 | 예 |

이번 예제에서는 Customer 테이블의 데이터를 새로 생성되는 Customer2 테이블에 저장합니다.

따라서 명시적으로 persist()를 사용하겠습니다.

```java
.usePersist(true)
```

반면 이미 존재하는 Customer2 데이터를 수정하는 작업이라면 merge()를 고려할 수 있습니다.

다만 실제로 INSERT와 UPDATE 중 어떤 SQL이 생성되는지는 Entity의 식별자, 상태, JPA Provider의 동작에 따라 달라집니다.

---

### flush()란?

`flush()`는 영속성 컨텍스트의 변경 내용을 데이터베이스에 동기화하는 메서드입니다.

JpaItemWriter는 Chunk에 포함된 Entity를 처리한 뒤 flush()를 호출합니다.

예를 들어 Chunk에 다섯 개의 Entity가 있다고 가정하겠습니다.

```text
Chunk<Customer2Entity>

Entity 1
Entity 2
Entity 3
Entity 4
Entity 5
```

JpaItemWriter는 각 Entity에 대해 persist()를 호출합니다.

```java
entityManager.persist(entity1);
entityManager.persist(entity2);
entityManager.persist(entity3);
entityManager.persist(entity4);
entityManager.persist(entity5);
```

이후 다음 메서드를 호출합니다.

```java
entityManager.flush();
```

Flush 과정에서는 영속성 컨텍스트의 변경 내용을 데이터베이스에 반영하기 위한 SQL이 실행됩니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["Entity 5개"] --> B["persist() 반복"]
    B --> C["영속성 컨텍스트"]
    C --> D["flush()"]
    D --> E["SQL 실행"]
    E --> F["Database"]
```

다만 Flush가 반드시 다섯 개의 개별 INSERT를 실행한다는 의미는 아닙니다.

Hibernate의 JDBC Batch 설정과 식별자 생성 전략에 따라 SQL을 Batch로 묶어 실행할 수 있습니다.

또한 Flush 이전에도 식별자 생성이나 쿼리 실행 등의 이유로 SQL이 발생할 수 있습니다.

---

### flush()와 commit()의 차이

JPA를 사용하는 배치에서 반드시 이해해야 하는 부분입니다.

flush()와 commit()은 서로 다른 작업입니다.

#### flush()

Flush는 영속성 컨텍스트의 변경 사항을 데이터베이스에 반영합니다.

```java
entityManager.flush();
```

하지만 트랜잭션이 종료되는 것은 아닙니다.

따라서 Flush 이후에도 트랜잭션이 롤백될 수 있습니다.

#### commit()

Commit은 트랜잭션의 변경 사항을 확정합니다.

일반적인 Spring Batch에서는 Step의 TransactionManager가 Chunk 트랜잭션을 커밋합니다.

따라서 다음과 같은 순서로 이해할 수 있습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant TX as TransactionManager
    participant Writer as JpaItemWriter
    participant EM as EntityManager
    participant DB as Database

    Step->>TX: 트랜잭션 시작
    Step->>Writer: write(Chunk)

    loop Chunk의 각 Entity
        Writer->>EM: persist() 또는 merge()
    end

    Writer->>EM: flush()
    EM->>DB: SQL 실행

    Writer->>EM: clear()

    Writer-->>Step: write 완료

    Step->>TX: commit()
    TX->>DB: 트랜잭션 커밋
```

여기서 중요한 점은 **flush()가 성공했다고 해서 데이터베이스 트랜잭션까지 성공한 것은 아니라는 사실**입니다.

예를 들어 flush()가 성공했더라도 이후 트랜잭션 커밋 과정에서 오류가 발생할 수 있습니다.

반대로 Flush 과정에서 데이터베이스 제약 조건 위반이 발생하면 예외가 발생하고 트랜잭션이 롤백될 수 있습니다.

---

### clear()란?

`clear()`는 영속성 컨텍스트에서 관리하고 있는 Entity를 분리하는 메서드입니다.

```java
entityManager.clear();
```

이 메서드를 호출하면 영속성 컨텍스트가 관리하던 Entity들이 준영속 상태가 됩니다.

예를 들어 다음과 같은 Entity들이 영속성 컨텍스트에 있다고 가정하겠습니다.

```text
Persistence Context

Customer2Entity 1
Customer2Entity 2
Customer2Entity 3
Customer2Entity 4
Customer2Entity 5
```

이때 clear()를 호출하면 해당 Entity들이 영속성 컨텍스트에서 분리됩니다.

```mermaid
flowchart LR
    A["영속성 컨텍스트"] --> B["clear()"]
    B --> C["관리 Entity 분리"]
```

여기서 중요한 점은 clear()가 데이터베이스의 행을 삭제하는 기능은 아니라는 사실입니다.

clear()는 영속성 컨텍스트의 관리 상태를 초기화합니다.

---

### clearPersistenceContext()

Spring Batch 5.1부터 JpaItemWriter는 `clearPersistenceContext()` 설정을 제공합니다.

```java
.clearPersistenceContext(true)
```

기본값은 true입니다.

이 설정에서는 Flush 이후 EntityManager의 clear()를 호출합니다.

반대로 다음과 같이 설정할 수 있습니다.

```java
.clearPersistenceContext(false)
```

이 경우 JpaItemWriter가 Chunk 처리 이후 영속성 컨텍스트를 명시적으로 Clear하지 않습니다.

#### 왜 Clear가 필요한가?

대량 데이터를 처리할 때 영속성 컨텍스트에 Entity가 계속 누적되면 메모리 사용량이 증가할 수 있습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Chunk 1 → Entity 1,000개

Chunk 2 → Entity 1,000개

Chunk 3 → Entity 1,000개
```

동일한 영속성 컨텍스트가 유지되면서 Entity가 계속 관리된다면 메모리 사용량이 증가할 수 있습니다.

따라서 Flush와 Clear를 적절하게 수행하여 영속성 컨텍스트의 크기를 관리하는 것이 중요합니다.

다만 일반적인 Chunk 트랜잭션에서는 트랜잭션마다 EntityManager의 생명주기가 관리되므로 모든 Step에서 Entity가 무한정 누적되는 것은 아닙니다.

그럼에도 JpaItemWriter의 Clear 기능은 대량 처리 중 영속성 컨텍스트의 상태를 명확하게 관리하는 데 도움이 됩니다.

#### 주의사항

clear()가 실행되면 해당 영속성 컨텍스트에서 관리하던 Entity들이 준영속 상태가 됩니다.

따라서 Writer 실행 이후에도 동일한 Entity가 계속 영속 상태라고 가정하는 코드는 주의해야 합니다.

또한 Clear는 JpaItemWriter가 전달받은 Entity뿐 아니라 같은 EntityManager가 관리하는 다른 Entity에도 영향을 줄 수 있습니다.

---

### JpaItemWriter의 내부 동작

이제 JpaItemWriter의 내부 처리 구조를 살펴보겠습니다.

핵심 메서드는 다음과 같습니다.

```java
write(Chunk<? extends T> items)
```

JpaItemWriter는 Spring 관리 트랜잭션에 연결된 EntityManager를 이용합니다.

이후 `doWrite()`에서 실제 Entity 저장 작업을 수행합니다.

#### doWrite()의 핵심 구조

내부 처리 과정을 단순화하면 다음과 같습니다.

```java
protected void doWrite(
        EntityManager entityManager,
        Chunk<? extends T> items
) {

    for (T item : items) {

        if (!entityManager.contains(item)) {

            if (usePersist) {
                entityManager.persist(item);
            } else {
                entityManager.merge(item);
            }
        }
    }

    entityManager.flush();

    if (clearPersistenceContext) {
        entityManager.clear();
    }
}
```

이 코드는 핵심 동작을 설명하기 위해 단순화한 형태입니다.

실제 구현에는 빈 Chunk 처리, 트랜잭션 검증, 예외 처리 등의 로직이 포함됩니다.

여기서 중요한 부분을 하나씩 살펴보겠습니다.

#### 1. Entity가 이미 영속성 컨텍스트에 존재하는지 확인

```java
entityManager.contains(item)
```

이 메서드는 전달받은 Entity가 현재 영속성 컨텍스트에서 관리되고 있는지 확인합니다.

이미 관리 중인 Entity라면 별도의 persist()나 merge()가 필요하지 않을 수 있습니다.

#### 2. usePersist 설정 확인

```java
if (usePersist) {
    entityManager.persist(item);
} else {
    entityManager.merge(item);
}
```

usePersist가 true라면 persist()를 호출합니다.

false라면 merge()를 호출합니다.

기본값은 false입니다.

#### 3. Flush 실행

```java
entityManager.flush();
```

Chunk에 포함된 Entity의 변경 내용을 데이터베이스에 반영합니다.

#### 4. 영속성 컨텍스트 Clear

```java
if (clearPersistenceContext) {
    entityManager.clear();
}
```

clearPersistenceContext가 true라면 영속성 컨텍스트를 초기화합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["JpaItemWriter.write()"] --> B["트랜잭션 EntityManager 확보"]
    B --> C["doWrite()"]
    C --> D["Chunk의 Entity 순회"]
    D --> E{"이미 관리 중인 Entity?"}

    E -->|"예"| H["다음 Entity"]
    E -->|"아니요"| F{"usePersist"}

    F -->|"true"| G["persist()"]
    F -->|"false"| I["merge()"]

    G --> H
    I --> H

    H --> J{"다음 Entity 존재?"}

    J -->|"예"| D
    J -->|"아니요"| K["flush()"]

    K --> L{"clearPersistenceContext"}

    L -->|"true"| M["clear()"]
    L -->|"false"| N["관리 상태 유지"]

    M --> O["write 완료"]
    N --> O
```

---

### JpaItemWriter에 전달하는 객체의 타입

JpaItemWriter에서 중요한 조건은 최종적으로 전달되는 Item이 JPA Entity여야 한다는 것입니다.

일반적인 POJO나 Map 객체를 그대로 전달한다고 해서 JPA가 자동으로 Entity로 변환하는 것은 아닙니다.

예를 들어 다음과 같은 Customer 클래스가 있다고 가정하겠습니다.

```java
public class Customer {

    private Long id;
    private String firstName;
    private String lastName;
}
```

이 클래스에는 `@Entity`가 없습니다.

따라서 JPA Entity가 아닙니다.

그런데 JpaItemWriter에 다음 객체를 전달한다면 문제가 발생할 수 있습니다.

```java
Customer customer = new Customer();
```

JpaItemWriter는 EntityManager의 persist() 또는 merge()를 호출하려고 시도합니다.

하지만 Customer는 JPA에서 관리하는 Entity 타입이 아닙니다.

따라서 JPA Provider에서 매핑되지 않은 객체라는 예외가 발생할 수 있습니다.

#### 해결 방법

ItemProcessor에서 일반 객체를 Entity로 변환하면 됩니다.

```mermaid
flowchart LR
    A["Customer POJO"] --> B["ItemProcessor"]
    B --> C["Customer2Entity"]
    C --> D["JpaItemWriter"]
```

이때 Step의 타입은 다음과 같이 구성합니다.

```java
.<Customer, Customer2Entity>chunk(5)
```

첫 번째 타입은 ItemReader가 반환하는 타입입니다.

두 번째 타입은 ItemProcessor가 반환하고 ItemWriter가 전달받는 타입입니다.

따라서 이번 예제에서는 다음 구조를 사용하겠습니다.

```text
Input Type  = Customer

Output Type = Customer2Entity
```

---

### 예제: Customer 테이블의 데이터를 Customer2 Entity로 변환하여 저장하기

이번에는 실제 Spring Batch Job을 구현하겠습니다.

앞서 살펴본 JdbcBatchItemWriter와 동일하게 Customer 테이블에서 데이터를 조회합니다.

하지만 이번에는 JDBC SQL로 저장하지 않고, JPA Entity를 생성하여 JpaItemWriter로 저장하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구성합니다.

1. Customer 테이블을 생성합니다.
2. Customer 테이블에 110건의 데이터를 입력합니다.
3. firstName이 대문자 A로 시작하는 고객 9건을 조회합니다.
4. JdbcPagingItemReader로 Customer 객체를 생성합니다.
5. ItemProcessor에서 Customer2Entity로 변환합니다.
6. JpaItemWriter를 이용하여 Customer2 테이블에 저장합니다.
7. usePersist(true)를 사용하여 새로운 Entity를 저장합니다.
8. Chunk Size를 5로 설정합니다.
9. Customer2 테이블에 9건이 정상적으로 저장되었는지 확인합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Customer 테이블 110건"] --> B["JdbcPagingItemReader"]
    B --> C["A로 시작하는 고객 9건"]
    C --> D["Customer 객체"]
    D --> E["CustomerItemProcessor"]
    E --> F["Customer2Entity"]
    F --> G["JpaItemWriter"]
    G --> H["EntityManager.persist()"]
    H --> I["flush()"]
    I --> J["Customer2 테이블"]
```

예제는 Spring Boot 4.x 및 Spring Batch 6.x를 기준으로 작성합니다.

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
     │       ├── domain
     │       │   ├── Customer.java
     │       │   └── Customer2Entity.java
     │       │
     │       ├── processor
     │       │   └── CustomerItemProcessor.java
     │       │
     │       └── config
     │           └── JpaWriterBatchConfig.java
     │
     └── resources
         ├── application.yml
         ├── schema.sql
         └── data.sql
```

Customer는 일반 Java 객체입니다.

Customer2Entity는 JPA Entity입니다.

JdbcPagingItemReader는 Customer 객체를 반환합니다.

ItemProcessor는 Customer 객체를 Customer2Entity로 변환합니다.

JpaItemWriter는 Customer2Entity를 데이터베이스에 저장합니다.

---

### 2. Gradle 의존성 설정

이번 예제에서는 Spring Batch, JDBC, JPA, Hibernate, H2를 사용합니다.

Spring Boot 4.x 프로젝트의 `build.gradle`에 다음 의존성을 추가합니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-batch-jdbc'

    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch 및 JDBC 기반 JobRepository |
| spring-boot-starter-data-jpa | Spring Data JPA와 Hibernate |
| h2 | 예제 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 |

JPA는 EntityManager를 이용한 객체 영속화 기능을 제공합니다.

Hibernate는 JPA의 대표적인 구현체입니다.

이번 예제에서는 Hibernate를 이용하여 Customer2 테이블을 생성하고 Entity를 저장하겠습니다.

---

### 3. Customer 테이블 생성

먼저 데이터를 읽을 원본 Customer 테이블을 생성하겠습니다.

`schema.sql`을 작성합니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE NOT NULL
);
```

Customer 테이블은 네 개의 컬럼으로 구성됩니다.

| 컬럼 | 타입 | 역할 |
|---|---|---|
| id | BIGINT | 고객 ID |
| first_name | VARCHAR | 이름 |
| last_name | VARCHAR | 성 |
| birth_date | DATE | 생년월일 |

Customer2 테이블은 JPA Entity를 기준으로 생성하겠습니다.

따라서 schema.sql에서는 Customer2 테이블을 직접 생성하지 않습니다.

---

### 4. Customer 데이터 생성

H2 데이터베이스에 110건의 Customer 데이터를 생성하겠습니다.

`data.sql`을 작성합니다.

```sql
INSERT INTO customer (
    id,
    first_name,
    last_name,
    birth_date
)
SELECT
    X,
    CASE
        WHEN X IN (
            7, 13, 23, 31, 44,
            60, 81, 92, 105
        )
        THEN CONCAT('Alice', X)
        ELSE CONCAT('User', X)
    END,
    CONCAT('Family', X),
    DATEADD('DAY', X, DATE '1990-01-01')
FROM SYSTEM_RANGE(1, 110);
```

이 SQL은 총 110건의 Customer 데이터를 생성합니다.

그중 9건은 이름이 Alice로 시작하도록 설정했습니다.

다음 SQL로 조회할 수 있습니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
WHERE first_name LIKE 'A%'
ORDER BY id;
```

예상 조회 결과는 다음과 같습니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 7 | Alice7 | Family7 |
| 13 | Alice13 | Family13 |
| 23 | Alice23 | Family23 |
| 31 | Alice31 | Family31 |
| 44 | Alice44 | Family44 |
| 60 | Alice60 | Family60 |
| 81 | Alice81 | Family81 |
| 92 | Alice92 | Family92 |
| 105 | Alice105 | Family105 |

이 9건을 JpaItemWriter를 이용하여 Customer2 테이블에 저장하겠습니다.

---

### 5. Customer 클래스 생성

먼저 JdbcPagingItemReader가 사용할 Customer 클래스를 생성하겠습니다.

```java
package com.example.batch.domain;

import java.time.LocalDate;

public class Customer {

    private Long id;
    private String firstName;
    private String lastName;
    private LocalDate birthDate;

    public Customer() {
    }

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

이 클래스는 일반적인 Java 객체입니다.

`@Entity`가 선언되어 있지 않기 때문에 JPA가 관리하는 Entity는 아닙니다.

따라서 이 객체를 JpaItemWriter에 그대로 전달하는 대신 ItemProcessor에서 Entity로 변환하겠습니다.

---

### 6. Customer2Entity 클래스 생성

이번에는 JpaItemWriter가 저장할 Entity를 생성하겠습니다.

```java
package com.example.batch.domain;

import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "customer2")
public class Customer2Entity {

    @Id
    private Long id;

    @Column(
            name = "first_name",
            nullable = false
    )
    private String firstName;

    @Column(
            name = "last_name",
            nullable = false
    )
    private String lastName;

    @Column(
            name = "birth_date",
            nullable = false
    )
    private LocalDate birthDate;

    protected Customer2Entity() {
    }

    public Customer2Entity(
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

여기서 중요한 부분은 다음과 같습니다.

```java
@Entity
@Table(name = "customer2")
```

Customer2Entity가 JPA Entity라는 사실을 나타냅니다.

그리고 데이터베이스 테이블 이름을 customer2로 지정합니다.

#### @Id

```java
@Id
private Long id;
```

ID를 Primary Key로 사용합니다.

이번 예제에서는 원본 Customer의 ID를 그대로 복사하기 때문에 별도의 `@GeneratedValue`를 사용하지 않았습니다.

예를 들어 원본 Customer의 ID가 7이라면 Customer2Entity의 ID도 7이 됩니다.

이러한 방식은 원본 데이터의 식별자를 유지해야 하는 마이그레이션 작업에 활용할 수 있습니다.

다만 원본 ID를 유지할 필요가 없다면 별도의 식별자 생성 전략을 선택할 수도 있습니다.

---

### 7. ItemProcessor에서 일반 객체를 Entity로 변환

이제 Customer 객체를 Customer2Entity로 변환하겠습니다.

Spring Batch의 ItemProcessor는 입력과 출력 타입을 다르게 지정할 수 있습니다.

```java
ItemProcessor<I, O>
```

여기서 I는 입력 타입입니다.

O는 출력 타입입니다.

이번 예제에서는 다음과 같이 설정합니다.

```java
ItemProcessor<Customer, Customer2Entity>
```

#### CustomerItemProcessor 구현

```java
package com.example.batch.processor;

import com.example.batch.domain.Customer;
import com.example.batch.domain.Customer2Entity;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.stereotype.Component;

@Component
public class CustomerItemProcessor
        implements ItemProcessor<Customer, Customer2Entity> {

    @Override
    public Customer2Entity process(Customer customer) {

        return new Customer2Entity(
                customer.getId(),
                customer.getFirstName(),
                customer.getLastName(),
                customer.getBirthDate()
        );
    }
}
```

이 코드는 Customer 객체의 값을 Customer2Entity로 전달합니다.

예를 들어 다음 객체가 입력되었다고 가정하겠습니다.

```text
Customer

id        = 7
firstName = Alice7
lastName  = Family7
birthDate = 1990-01-08
```

ItemProcessor는 새로운 Customer2Entity를 생성합니다.

```text
Customer2Entity

id        = 7
firstName = Alice7
lastName  = Family7
birthDate = 1990-01-08
```

최종적으로 JPA Entity를 반환합니다.

#### 처리 구조

```mermaid
flowchart TD
    A["Customer 객체"] --> B["CustomerItemProcessor.process()"]
    B --> C["Customer2Entity 생성"]
    C --> D["필드 값 복사"]
    D --> E["Customer2Entity 반환"]
    E --> F["JpaItemWriter"]
```

이렇게 하면 Reader와 Writer가 서로 다른 데이터 타입을 사용하더라도 하나의 Step으로 연결할 수 있습니다.

---

### 8. ModelMapper를 이용한 객체 변환

앞에서는 각 필드를 명시적으로 복사했습니다.

하지만 객체의 필드가 많다면 매핑 라이브러리를 사용할 수도 있습니다.

대표적인 라이브러리가 `ModelMapper`입니다.

ModelMapper는 이름과 타입이 일치하는 프로퍼티를 기준으로 객체 간 매핑을 수행할 수 있습니다.

#### Gradle 의존성

ModelMapper를 사용하려면 다음 의존성을 추가합니다.

```gradle
implementation 'org.modelmapper:modelmapper:3.2.6'
```

#### ModelMapper Bean 생성

```java
@Bean
public ModelMapper modelMapper() {

    return new ModelMapper();
}
```

필요한 import는 다음과 같습니다.

```java
import org.modelmapper.ModelMapper;
```

#### ItemProcessor에서 사용

앞서 작성한 CustomerItemProcessor 대신 다음과 같이 구현할 수 있습니다.

```java
package com.example.batch.processor;

import com.example.batch.domain.Customer;
import com.example.batch.domain.Customer2Entity;

import org.modelmapper.ModelMapper;

import org.springframework.batch.infrastructure.item.ItemProcessor;

import org.springframework.stereotype.Component;

@Component
public class CustomerItemProcessor
        implements ItemProcessor<Customer, Customer2Entity> {

    private final ModelMapper modelMapper;

    public CustomerItemProcessor(
            ModelMapper modelMapper
    ) {
        this.modelMapper = modelMapper;
    }

    @Override
    public Customer2Entity process(Customer customer) {

        return modelMapper.map(
                customer,
                Customer2Entity.class
        );
    }
}
```

이 코드는 다음과 같은 작업을 수행합니다.

```java
modelMapper.map(
        customer,
        Customer2Entity.class
);
```

Customer 객체의 프로퍼티 값을 Customer2Entity로 매핑합니다.

다만 ModelMapper를 사용하는 경우에는 대상 클래스에 생성 가능한 생성자와 매핑 가능한 프로퍼티 접근 방법이 필요합니다.

예를 들어 Setter를 통한 매핑을 사용한다면 Customer2Entity에 다음과 같은 메서드를 추가할 수 있습니다.

```java
public void setId(Long id) {
    this.id = id;
}

public void setFirstName(String firstName) {
    this.firstName = firstName;
}

public void setLastName(String lastName) {
    this.lastName = lastName;
}

public void setBirthDate(LocalDate birthDate) {
    this.birthDate = birthDate;
}
```

또한 ModelMapper는 이름과 타입이 유사한 프로퍼티를 자동으로 연결하지만, 모든 매핑이 비즈니스 의도와 정확히 일치하는 것은 아닙니다.

따라서 실제 운영에서는 매핑 결과를 테스트해야 합니다.

#### 직접 매핑과 ModelMapper 비교

| 구분 | 직접 매핑 | ModelMapper |
|---|---|---|
| 구현 방식 | 필드를 명시적으로 복사 | 자동 매핑 |
| 코드 길이 | 필드 수에 비례 | 상대적으로 짧음 |
| 매핑 규칙 | 코드에 명확하게 표현 | 설정에 따라 동작 |
| 성능 | 일반적으로 유리 | 매핑 처리 비용 존재 |
| 변경 감지 | 컴파일 및 코드 리뷰에서 확인 용이 | 런타임 검증 필요 |
| 주요 활용 | 명확한 도메인 변환 | 단순 DTO 간 매핑 |

이번 예제에서는 구조를 명확하게 이해하기 위해 직접 매핑 방식을 기본으로 사용하겠습니다.

---

### 9. JpaItemWriter 생성

이제 핵심인 JpaItemWriter를 생성하겠습니다.

```java
@Bean
public JpaItemWriter<Customer2Entity> customerWriter(
        EntityManagerFactory entityManagerFactory
) {

    return new JpaItemWriterBuilder<Customer2Entity>()
            .entityManagerFactory(entityManagerFactory)
            .usePersist(true)
            .clearPersistenceContext(true)
            .build();
}
```

설정이 비교적 단순합니다.

#### entityManagerFactory()

```java
.entityManagerFactory(entityManagerFactory)
```

JPA EntityManagerFactory를 지정합니다.

#### usePersist(true)

```java
.usePersist(true)
```

이번 예제에서는 새로운 Customer2Entity를 저장합니다.

따라서 persist()를 사용하도록 설정했습니다.

이 설정을 생략하면 기본적으로 merge()가 사용됩니다.

#### clearPersistenceContext(true)

```java
.clearPersistenceContext(true)
```

Flush 이후 영속성 컨텍스트를 Clear합니다.

기본값이 true이므로 생략할 수도 있습니다.

이번에는 내부 처리 의도를 명확하게 표현하기 위해 설정했습니다.

---

### 10. JpaTransactionManager 설정

이번 예제에서는 JDBC Reader와 JPA Writer를 함께 사용합니다.

따라서 Step의 트랜잭션 관리자를 올바르게 설정해야 합니다.

특히 JpaItemWriter는 Spring 관리 트랜잭션에 참여하는 EntityManager가 필요합니다.

이번 예제에서는 JpaTransactionManager를 명시적으로 구성하겠습니다.

```java
@Bean("jpaTransactionManager")
public JpaTransactionManager jpaTransactionManager(
        EntityManagerFactory entityManagerFactory,
        DataSource dataSource
) {

    JpaTransactionManager transactionManager =
            new JpaTransactionManager(
                    entityManagerFactory
            );

    transactionManager.setDataSource(dataSource);

    return transactionManager;
}
```

필요한 import는 다음과 같습니다.

```java
import jakarta.persistence.EntityManagerFactory;

import javax.sql.DataSource;

import org.springframework.orm.jpa.JpaTransactionManager;
```

이 설정은 EntityManagerFactory와 DataSource를 동일한 트랜잭션 관리 범위에서 사용할 수 있도록 구성합니다.

Spring의 JpaTransactionManager는 JPA 트랜잭션뿐 아니라 동일한 DataSource에 대한 JDBC 접근도 트랜잭션에 참여시킬 수 있습니다.

다만 실제 동작은 JPA Provider와 JpaDialect가 JDBC Connection을 노출하는 방식에 영향을 받습니다.

따라서 JDBC Reader와 JPA Writer를 결합하는 배치에서는 트랜잭션 관리자를 명확하게 지정하는 것이 중요합니다.

---

### 11. JdbcPagingItemReader 생성

이제 Customer 테이블에서 데이터를 조회하겠습니다.

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> customerReader(
        DataSource dataSource
) {

    return new JdbcPagingItemReaderBuilder<Customer>()
            .name("customerPagingReader")
            .dataSource(dataSource)
            .pageSize(5)
            .selectClause("""
                    SELECT
                        id,
                        first_name,
                        last_name,
                        birth_date
                    """)
            .fromClause("""
                    FROM customer
                    """)
            .whereClause("""
                    WHERE first_name LIKE :firstName
                    """)
            .sortKeys(
                    Map.of(
                            "id",
                            Order.ASCENDING
                    )
            )
            .parameterValues(
                    Map.of(
                            "firstName",
                            "A%"
                    )
            )
            .rowMapper(
                    (rs, rowNum) -> new Customer(
                            rs.getLong("id"),
                            rs.getString("first_name"),
                            rs.getString("last_name"),
                            rs.getDate("birth_date").toLocalDate()
                    )
            )
            .saveState(true)
            .build();
}
```

이번 Reader는 이름이 A로 시작하는 Customer 9건을 조회합니다.

Page Size는 5입니다.

```java
.pageSize(5)
```

따라서 조회는 다음과 같이 진행될 수 있습니다.

```text
첫 번째 페이지 → 5건

두 번째 페이지 → 4건

이후 조회 → 데이터 없음
```

조회된 각 레코드는 Customer 객체로 변환됩니다.

---

### 12. Job과 Step 전체 구성

이제 Reader, Processor, Writer를 하나의 Step으로 연결하겠습니다.

아래 코드는 전체 설정입니다.

```java
package com.example.batch.config;

import java.util.Map;

import javax.sql.DataSource;

import jakarta.persistence.EntityManagerFactory;

import com.example.batch.domain.Customer;
import com.example.batch.domain.Customer2Entity;
import com.example.batch.processor.CustomerItemProcessor;

import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.database.JpaItemWriter;
import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.Order;

import org.springframework.batch.infrastructure.item.database.builder.JpaItemWriterBuilder;
import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.orm.jpa.JpaTransactionManager;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class JpaWriterBatchConfig {

    @Bean
    public Job customerCopyJob(
            JobRepository jobRepository,
            Step customerCopyStep
    ) {

        return new JobBuilder(
                "customerCopyJob",
                jobRepository
        )
                .start(customerCopyStep)
                .build();
    }

    @Bean
    public Step customerCopyStep(
            JobRepository jobRepository,
            @Qualifier("jpaTransactionManager")
            PlatformTransactionManager transactionManager,
            JdbcPagingItemReader<Customer> customerReader,
            CustomerItemProcessor customerItemProcessor,
            JpaItemWriter<Customer2Entity> customerWriter
    ) {

        return new StepBuilder(
                "customerCopyStep",
                jobRepository
        )
                .<Customer, Customer2Entity>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .processor(customerItemProcessor)
                .writer(customerWriter)
                .build();
    }

    @Bean("jpaTransactionManager")
    public JpaTransactionManager jpaTransactionManager(
            EntityManagerFactory entityManagerFactory,
            DataSource dataSource
    ) {

        JpaTransactionManager transactionManager =
                new JpaTransactionManager(
                        entityManagerFactory
                );

        transactionManager.setDataSource(dataSource);

        return transactionManager;
    }

    @Bean
    @StepScope
    public JdbcPagingItemReader<Customer> customerReader(
            DataSource dataSource
    ) {

        return new JdbcPagingItemReaderBuilder<Customer>()
                .name("customerPagingReader")
                .dataSource(dataSource)
                .pageSize(5)
                .selectClause("""
                        SELECT
                            id,
                            first_name,
                            last_name,
                            birth_date
                        """)
                .fromClause("""
                        FROM customer
                        """)
                .whereClause("""
                        WHERE first_name LIKE :firstName
                        """)
                .sortKeys(
                        Map.of(
                                "id",
                                Order.ASCENDING
                        )
                )
                .parameterValues(
                        Map.of(
                                "firstName",
                                "A%"
                        )
                )
                .rowMapper(
                        (rs, rowNum) -> new Customer(
                                rs.getLong("id"),
                                rs.getString("first_name"),
                                rs.getString("last_name"),
                                rs.getDate("birth_date").toLocalDate()
                        )
                )
                .saveState(true)
                .build();
    }

    @Bean
    public JpaItemWriter<Customer2Entity> customerWriter(
            EntityManagerFactory entityManagerFactory
    ) {

        return new JpaItemWriterBuilder<Customer2Entity>()
                .entityManagerFactory(entityManagerFactory)
                .usePersist(true)
                .clearPersistenceContext(true)
                .build();
    }
}
```

이번 Step에서 가장 중요한 부분은 다음과 같습니다.

```java
.<Customer, Customer2Entity>chunk(5)
.transactionManager(transactionManager)
.reader(customerReader)
.processor(customerItemProcessor)
.writer(customerWriter)
```

Reader는 Customer 객체를 반환합니다.

Processor는 Customer2Entity를 생성합니다.

Writer는 Customer2Entity를 저장합니다.

또한 JpaTransactionManager를 명시적으로 지정했습니다.

---

### 13. Spring Boot 설정

`application.yml`을 작성하겠습니다.

```yaml
spring:
  application:
    name: spring-batch-jpa-writer

  datasource:
    url: jdbc:h2:mem:batchdb
    driver-class-name: org.h2.Driver
    username: sa
    password:

  sql:
    init:
      mode: always

  jpa:
    hibernate:
      ddl-auto: update

    defer-datasource-initialization: true

    show-sql: true

    properties:
      hibernate:
        format_sql: true

  batch:
    jdbc:
      initialize-schema: always

    job:
      enabled: true

logging:
  level:
    org.hibernate.SQL: DEBUG
    org.hibernate.orm.jdbc.bind: TRACE
```

여기서 중요한 설정을 살펴보겠습니다.

#### ddl-auto

```yaml
spring:
  jpa:
    hibernate:
      ddl-auto: update
```

Hibernate가 Entity 정보를 기준으로 데이터베이스 스키마를 갱신하도록 설정합니다.

이번 예제에서는 Customer2Entity를 기준으로 customer2 테이블을 생성할 수 있습니다.

다만 `ddl-auto: update`는 개발 환경에서 간단한 검증을 수행할 때 유용한 설정입니다.

운영 환경에서는 스키마 변경을 명확하게 관리하기 위해 Flyway나 Liquibase 같은 데이터베이스 마이그레이션 도구를 사용하는 것이 좋습니다.

#### defer-datasource-initialization

```yaml
spring:
  jpa:
    defer-datasource-initialization: true
```

JPA의 스키마 초기화 이후 schema.sql과 data.sql이 실행되도록 순서를 조정합니다.

이번 예제에서는 Hibernate가 Customer2 테이블을 생성하고, SQL 스크립트가 Customer 테이블과 데이터를 준비하도록 구성합니다.

#### show-sql

```yaml
spring:
  jpa:
    show-sql: true
```

Hibernate가 실행하는 SQL을 출력합니다.

#### JDBC Batch 설정

현재 예제에는 Hibernate JDBC Batch Size를 설정하지 않았습니다.

따라서 JpaItemWriter를 사용한다는 사실만으로 SQL이 JDBC Batch로 실행된다고 가정해서는 안 됩니다.

JPA의 JDBC Batch 최적화는 뒤에서 별도로 살펴보겠습니다.

---

### 14. Spring Boot 실행 클래스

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

이제 애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

정상적으로 실행되면 다음 작업이 수행됩니다.

```text
1. H2 데이터베이스 연결

2. JPA Entity 스캔

3. Customer2 테이블 생성

4. Customer 데이터 준비

5. Spring Batch Job 시작

6. Customer 데이터 9건 조회

7. Customer2Entity 변환

8. JpaItemWriter 저장

9. Job 완료
```

---

### 15. 실행 결과

이번 예제에서는 이름이 A로 시작하는 고객 9건을 조회합니다.

Chunk Size는 5입니다.

따라서 일반적인 처리 흐름은 다음과 같습니다.

```text
Chunk 1

Customer 7
Customer 13
Customer 23
Customer 31
Customer 44

→ Customer2Entity 변환
→ JpaItemWriter.write()
→ flush()
→ clear()
→ Commit
```

이후 나머지 4건을 처리합니다.

```text
Chunk 2

Customer 60
Customer 81
Customer 92
Customer 105

→ Customer2Entity 변환
→ JpaItemWriter.write()
→ flush()
→ clear()
→ Commit
```

따라서 전체적으로 다음과 같이 처리됩니다.

| 항목 | 결과 |
|---|---:|
| Read Count | 9 |
| Process Count | 9 |
| Write Count | 9 |
| Chunk Size | 5 |
| 데이터가 포함된 Chunk | 2 |

정상적으로 Job이 완료되면 Customer2 테이블에 9건의 데이터가 저장됩니다.

#### 데이터 확인

다음 SQL을 실행합니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer2
ORDER BY id;
```

예상 결과는 다음과 같습니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 7 | Alice7 | Family7 |
| 13 | Alice13 | Family13 |
| 23 | Alice23 | Family23 |
| 31 | Alice31 | Family31 |
| 44 | Alice44 | Family44 |
| 60 | Alice60 | Family60 |
| 81 | Alice81 | Family81 |
| 92 | Alice92 | Family92 |
| 105 | Alice105 | Family105 |

저장된 건수를 확인할 수도 있습니다.

```sql
SELECT COUNT(*)
FROM customer2;
```

예상 결과는 다음과 같습니다.

```text
9
```

이처럼 일반 Java 객체를 ItemProcessor에서 JPA Entity로 변환하고 JpaItemWriter를 통해 데이터베이스에 저장할 수 있습니다.

---

### JpaItemWriter의 실제 실행 과정

이제 지금까지 작성한 예제가 내부적으로 어떻게 실행되는지 살펴보겠습니다.

Step은 Reader와 Processor를 통해 Customer2Entity를 생성합니다.

```text
Chunk<Customer2Entity>

Entity 1
Entity 2
Entity 3
Entity 4
Entity 5
```

이후 JpaItemWriter의 write()를 호출합니다.

```java
writer.write(chunk);
```

JpaItemWriter는 Spring 트랜잭션에 참여하는 EntityManager를 얻습니다.

그리고 각 Entity의 상태를 확인합니다.

이번 예제에서는 usePersist(true)를 설정했으므로 persist()를 사용합니다.

```java
entityManager.persist(entity);
```

Chunk의 모든 Entity를 처리하면 flush()를 호출합니다.

```java
entityManager.flush();
```

이후 clearPersistenceContext가 true이므로 clear()를 호출합니다.

```java
entityManager.clear();
```

마지막으로 Step의 트랜잭션이 정상적으로 완료되면 커밋합니다.

전체 호출 구조는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Processor as CustomerItemProcessor
    participant Writer as JpaItemWriter
    participant EM as EntityManager
    participant DB as Database
    participant TX as JpaTransactionManager

    Step->>TX: 트랜잭션 시작

    loop Customer 5건
        Step->>Processor: process(Customer)
        Processor-->>Step: Customer2Entity
    end

    Step->>Writer: write(Chunk<Customer2Entity>)

    loop Entity마다 반복
        Writer->>EM: contains(Entity)
        EM-->>Writer: false
        Writer->>EM: persist(Entity)
    end

    Writer->>EM: flush()
    EM->>DB: INSERT SQL 실행

    Writer->>EM: clear()

    Writer-->>Step: write 완료

    Step->>TX: commit()
    TX->>DB: 트랜잭션 커밋
```

여기서 중요한 것은 JpaItemWriter가 SQL을 직접 작성하지 않는다는 점입니다.

EntityManager와 Hibernate가 Entity의 매핑 정보를 바탕으로 SQL을 생성하고 실행합니다.

---

### JpaItemWriter와 JdbcBatchItemWriter의 차이

두 구현체를 비교하면 내부 동작이 더 명확해집니다.

| 구분 | JdbcBatchItemWriter | JpaItemWriter |
|---|---|---|
| 주요 기술 | JDBC | JPA |
| 입력 데이터 | POJO, Map 등 | JPA Entity |
| SQL 작성 | 개발자가 직접 작성 | JPA Provider가 생성 |
| 주요 저장 API | batchUpdate() | persist(), merge() |
| 영속성 컨텍스트 | 사용하지 않음 | 사용 |
| Flush | JDBC Batch 실행 | EntityManager.flush() |
| 변경 감지 | 없음 | JPA 기능 활용 |
| JDBC Batch | 직접 활용 | Hibernate 설정에 따라 활용 가능 |
| 매핑 방식 | SQL 파라미터 바인딩 | Entity 매핑 |
| 성능 특성 | SQL 직접 제어 | 영속성 컨텍스트 관리 비용 존재 |

JdbcBatchItemWriter는 SQL을 직접 제어해야 하는 작업에 적합합니다.

JpaItemWriter는 Entity 매핑과 JPA의 영속성 관리 기능을 활용해야 하는 작업에 적합합니다.

다만 어떤 Writer가 더 빠른지는 실제 데이터와 SQL, DBMS, 설정에 따라 달라집니다.

---

### 실무에서의 활용

#### 1. JpaItemWriter를 사용한다고 JDBC Batch가 자동으로 적용되는 것은 아니다

JpaItemWriter는 Chunk에 포함된 Entity를 순회하면서 persist() 또는 merge()를 호출합니다.

하지만 이것만으로 Hibernate의 JDBC Batch 기능이 활성화되는 것은 아닙니다.

예를 들어 Chunk Size가 100이라고 가정하겠습니다.

```text
Chunk Size = 100
```

JpaItemWriter가 100개의 Entity를 처리하더라도 실제 INSERT SQL이 어떻게 실행되는지는 Hibernate 설정에 따라 달라집니다.

따라서 JDBC Batch 최적화가 필요하다면 다음 설정을 고려할 수 있습니다.

```yaml
spring:
  jpa:
    properties:
      hibernate:
        jdbc:
          batch_size: 50

        order_inserts: true
        order_updates: true
```

이 설정은 Hibernate가 JDBC Batch를 활용할 수 있도록 구성합니다.

다만 실제 Batch 실행 여부는 Entity의 식별자 생성 전략과 Hibernate의 내부 동작에도 영향을 받습니다.

---

#### 2. IDENTITY 식별자 생성 전략은 INSERT Batch에 영향을 준다

Hibernate에서 JDBC Batch를 사용할 때 중요한 부분입니다.

예를 들어 다음과 같은 Entity가 있다고 가정하겠습니다.

```java
@Id
@GeneratedValue(
        strategy = GenerationType.IDENTITY
)
private Long id;
```

IDENTITY 전략은 데이터베이스가 INSERT 과정에서 식별자를 생성하는 방식입니다.

따라서 Hibernate는 식별자를 얻기 위해 INSERT를 즉시 실행해야 할 수 있습니다.

이러한 특성 때문에 Hibernate는 IDENTITY 식별자 생성 전략을 사용하는 Entity의 INSERT에 대해 JDBC Batch를 적용하지 않습니다.

반면 Sequence 기반 전략이나 애플리케이션에서 ID를 할당하는 방식은 JDBC Batch에 더 유리할 수 있습니다.

다만 Sequence 기반 전략을 사용할 때도 ID 할당 방식과 allocationSize 등의 설정이 성능에 영향을 줄 수 있습니다.

따라서 대량 INSERT를 최적화하려면 다음 요소를 함께 확인해야 합니다.

| 요소 | 확인할 사항 |
|---|---|
| Chunk Size | 한 번에 처리하는 Entity 수 |
| Hibernate Batch Size | JDBC Batch에 포함할 명령 수 |
| ID 생성 전략 | IDENTITY, SEQUENCE, 직접 할당 |
| Entity 관계 | 연관 Entity의 Cascade 및 INSERT 순서 |
| SQL 실행 | 실제 Batch 실행 여부 |
| DBMS | Batch 지원 및 최적화 방식 |

---

#### 3. 신규 데이터를 저장할 때는 persist()를 명시적으로 고려하자

이번 예제처럼 Customer2 테이블이 비어 있고 새로운 Entity를 저장하는 작업에서는 persist()가 목적에 더 명확하게 부합합니다.

```java
.usePersist(true)
```

반면 기본값인 merge()를 사용하면 Entity의 상태와 식별자 전략에 따라 기존 데이터 존재 여부를 확인하는 SELECT가 발생할 수 있습니다.

대량 데이터 적재에서는 이러한 추가 SELECT가 성능에 영향을 줄 수 있습니다.

따라서 새로운 Entity만 저장하는 것이 확실하다면 persist()를 고려하는 것이 좋습니다.

다만 이미 존재하는 ID를 다시 저장하면 제약 조건 위반이 발생할 수 있으므로 중복 처리 정책을 함께 설계해야 합니다.

---

#### 4. merge()를 사용할 때는 반환 객체의 의미를 이해해야 한다

merge()는 관리 대상 Entity를 반환합니다.

```java
Customer2Entity managed =
        entityManager.merge(detached);
```

여기서 detached 객체 자체가 영속 상태가 되는 것은 아닙니다.

merge()는 전달받은 객체의 상태를 관리 대상 Entity에 병합합니다.

따라서 merge()를 호출한 이후에도 원래 객체를 수정하면서 변경 감지가 적용될 것이라고 가정하면 문제가 발생할 수 있습니다.

특히 JpaItemWriter는 EntityManager의 merge()를 호출하지만, 반환된 Entity를 별도의 출력으로 전달하지 않습니다.

따라서 Writer 이후에 원본 객체를 계속 사용하는 구조라면 객체 상태를 정확하게 이해해야 합니다.

---

#### 5. Flush와 Commit을 구분해야 한다

JpaItemWriter는 Entity를 처리한 뒤 flush()를 호출합니다.

하지만 Flush는 트랜잭션 커밋이 아닙니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Chunk 시작
    │
    ▼
persist() 5회
    │
    ▼
flush()
    │
    ▼
INSERT SQL 실행
    │
    ▼
예외 발생
    │
    ▼
Rollback
```

Flush를 통해 INSERT SQL이 실행되었더라도 트랜잭션이 롤백되면 해당 변경 사항은 되돌려질 수 있습니다.

따라서 SQL 로그에 INSERT가 출력되었다는 사실만으로 데이터가 최종 저장되었다고 판단해서는 안 됩니다.

---

#### 6. 영속성 컨텍스트의 크기를 관리해야 한다

JPA는 영속성 컨텍스트를 통해 Entity를 관리합니다.

따라서 많은 Entity가 하나의 영속성 컨텍스트에 누적되면 메모리 사용량이 증가할 수 있습니다.

JpaItemWriter는 기본적으로 Flush 이후 Clear를 수행합니다.

```java
.clearPersistenceContext(true)
```

이 설정은 대량 데이터를 처리할 때 관리 대상 Entity를 정리하는 데 도움이 됩니다.

다만 Clear 이후에는 Entity가 준영속 상태가 될 수 있으므로, 이후 로직에서 영속 상태를 전제로 객체를 사용하지 않도록 주의해야 합니다.

---

#### 7. Reader가 반환하는 객체와 Writer가 요구하는 객체를 구분해야 한다

JdbcPagingItemReader는 일반 Java 객체를 반환할 수 있습니다.

반면 JpaItemWriter는 JPA Entity를 저장하기 위한 구현체입니다.

따라서 다음과 같이 입력과 출력 타입을 명확하게 구분하는 것이 좋습니다.

```java
.<Customer, Customer2Entity>chunk(5)
```

그리고 ItemProcessor에서 객체를 변환합니다.

```java
@Override
public Customer2Entity process(Customer customer) {

    return new Customer2Entity(
            customer.getId(),
            customer.getFirstName(),
            customer.getLastName(),
            customer.getBirthDate()
    );
}
```

이러한 구조는 입력 데이터 모델과 저장 도메인 모델을 분리하는 데 도움이 됩니다.

---

#### 8. ModelMapper는 편리하지만 매핑 결과를 검증해야 한다

ModelMapper는 객체 간 프로퍼티를 자동으로 매핑할 수 있습니다.

하지만 필드 이름이 다르거나 타입이 다르면 예상과 다른 결과가 나올 수 있습니다.

예를 들어 다음 두 필드를 생각해 보겠습니다.

```text
Customer.customerName

Customer2Entity.name
```

이름이 다르기 때문에 별도의 매핑 설정이 필요할 수 있습니다.

따라서 자동 매핑을 사용하는 경우에는 실제 매핑된 Entity의 필드 값이 정확한지 테스트해야 합니다.

특히 결제 금액, 정산 상태, 고객 식별자 등 중요한 데이터는 명시적인 매핑이 더 안전할 수 있습니다.

---

#### 9. JpaTransactionManager를 명확하게 지정해야 한다

JpaItemWriter는 Spring 관리 트랜잭션에 참여하는 EntityManager가 필요합니다.

따라서 Step에서 사용하는 TransactionManager가 중요합니다.

예를 들어 다음과 같이 명시적으로 설정할 수 있습니다.

```java
.transactionManager(jpaTransactionManager)
```

이번 예제처럼 JDBC Reader와 JPA Writer를 함께 사용하는 경우에는 JDBC와 JPA가 동일한 데이터베이스 및 트랜잭션 관리 범위에 참여하는지 확인해야 합니다.

서로 다른 DataSource나 TransactionManager를 사용한다면 하나의 Chunk에서 모든 작업이 원자적으로 처리되지 않을 수 있습니다.

---

#### 10. 재시작 시 중복 Entity 저장을 고려해야 한다

배치가 실패한 뒤 재시작될 수 있습니다.

예를 들어 첫 번째 Chunk에서 100건이 정상적으로 저장되었다고 가정하겠습니다.

```text
Chunk 1

Entity 1 ~ 100

COMMIT
```

이후 두 번째 Chunk에서 오류가 발생합니다.

```text
Chunk 2

Entity 101 ~ 200

ERROR
```

정상적인 재시작에서는 마지막 커밋 상태를 기준으로 처리해야 합니다.

하지만 별도의 새로운 Job 실행에서 처음부터 같은 Entity를 저장하면 Primary Key 중복 오류가 발생할 수 있습니다.

특히 usePersist(true)를 사용하는 경우 이러한 문제가 발생할 가능성이 있습니다.

따라서 운영 환경에서는 멱등성 전략을 함께 고려해야 합니다.

대표적인 방법은 다음과 같습니다.

- Primary Key 또는 Unique Key 활용
- 처리 이력 관리
- 중복 데이터 사전 검증
- 비즈니스 키 기반 처리
- 필요에 따른 merge() 사용
- DBMS의 UPSERT 기능 활용

다만 merge()를 사용한다고 모든 중복 처리 문제가 해결되는 것은 아닙니다.

Entity의 상태와 연관관계, 비즈니스 로직에 따라 추가적인 검증이 필요할 수 있습니다.

---

#### 11. JpaItemWriter의 SQL 실행 개수를 확인해야 한다

JpaItemWriter는 JPA를 이용하므로 실제 실행되는 SQL을 확인하는 것이 중요합니다.

예를 들어 persist()를 100번 호출했다고 가정하겠습니다.

```text
persist() 100회
```

하지만 실제 SQL 실행 결과는 Hibernate 설정에 따라 달라질 수 있습니다.

```text
INSERT 100회
```

또는 JDBC Batch를 통해 묶어서 실행할 수 있습니다.

따라서 단순히 JpaItemWriter의 write() 호출 횟수만 확인하는 것으로는 실제 데이터베이스 처리 비용을 알 수 없습니다.

실무에서는 Hibernate의 SQL 로그와 통계 기능을 이용하여 실제 SQL 실행 및 JDBC Batch 동작을 확인하는 것이 좋습니다.

---

#### 12. 대량 데이터에서는 JDBC Batch와 JPA Batch의 성능을 비교해야 한다

JpaItemWriter는 Entity 매핑과 영속성 컨텍스트 관리 기능을 제공합니다.

하지만 이러한 기능에는 추가적인 비용이 존재합니다.

반면 JdbcBatchItemWriter는 SQL을 직접 작성하므로 JPA의 영속성 컨텍스트 관리 비용이 없습니다.

따라서 대량의 단순 INSERT에서는 JdbcBatchItemWriter가 유리할 수 있습니다.

반면 Entity의 연관관계와 JPA 매핑 기능을 활용해야 한다면 JpaItemWriter가 더 적합할 수 있습니다.

| 비교 항목 | JdbcBatchItemWriter | JpaItemWriter |
|---|---|---|
| SQL 직접 제어 | 가능 | 제한적 |
| 영속성 컨텍스트 | 없음 | 있음 |
| 변경 감지 | 없음 | 있음 |
| 객체 연관관계 | 직접 처리 | JPA 매핑 활용 |
| 대량 INSERT | 효율적일 수 있음 | 설정에 따라 최적화 가능 |
| 구현 복잡도 | SQL 작성 필요 | Entity 설정 필요 |

따라서 성능과 개발 편의성, 도메인 복잡도를 함께 고려하여 선택하는 것이 좋습니다.

---

### JpaItemWriter의 성능 최적화

JpaItemWriter를 사용하는 배치에서 가장 중요한 최적화 요소는 다음과 같습니다.

#### 1. Chunk Size

Chunk Size는 하나의 트랜잭션에서 처리하는 Item의 개수입니다.

```java
.<Customer, Customer2Entity>chunk(500)
```

Chunk Size가 커지면 트랜잭션 횟수를 줄일 수 있습니다.

하지만 한 번에 관리하는 Entity가 많아지므로 메모리 사용량과 트랜잭션 유지 시간이 증가할 수 있습니다.

따라서 Chunk Size는 실제 데이터 크기와 DBMS의 성능을 기준으로 결정해야 합니다.

#### 2. Hibernate JDBC Batch Size

Hibernate에서는 JDBC Batch Size를 설정할 수 있습니다.

```yaml
spring:
  jpa:
    properties:
      hibernate:
        jdbc:
          batch_size: 50
```

이 설정은 Hibernate가 가능한 SQL을 JDBC Batch로 묶어서 실행하도록 합니다.

하지만 JDBC Batch가 실제로 적용되는지는 식별자 생성 전략과 SQL 구조에 영향을 받습니다.

#### 3. INSERT 순서 최적화

Hibernate에서는 INSERT 순서를 조정하는 설정을 제공합니다.

```yaml
spring:
  jpa:
    properties:
      hibernate:
        order_inserts: true
```

이 설정은 동일한 Entity 타입의 INSERT를 묶기 쉬운 순서로 정렬하여 JDBC Batch 효율을 개선하는 데 도움이 될 수 있습니다.

다만 정렬에 따른 추가 비용도 존재하므로 실제 성능을 측정해야 합니다.

#### 4. UPDATE 순서 최적화

다음 설정은 UPDATE 순서를 조정하는 데 사용됩니다.

```yaml
spring:
  jpa:
    properties:
      hibernate:
        order_updates: true
```

대량 UPDATE에서 동일한 Entity 타입과 식별자 순서 등을 기준으로 SQL을 정렬하여 Batch 효율을 높이고 일부 잠금 경합을 줄이는 데 도움이 될 수 있습니다.

하지만 모든 환경에서 동일한 성능 개선이 발생하는 것은 아닙니다.

#### 5. 식별자 생성 전략

IDENTITY 전략은 Hibernate의 INSERT Batch를 제한할 수 있습니다.

따라서 대량 데이터 적재에서는 SEQUENCE 전략이나 직접 할당 방식도 고려할 수 있습니다.

다만 식별자 생성 전략은 데이터베이스와 도메인 모델의 특성을 함께 고려해야 합니다.

---

### JpaItemWriter에서 발생할 수 있는 예외

JpaItemWriter에서는 JPA와 데이터베이스 관련 예외가 발생할 수 있습니다.

대표적인 상황을 살펴보겠습니다.

#### Entity가 아닌 객체 전달

JpaItemWriter에 JPA Entity가 아닌 일반 객체를 전달하면 매핑되지 않은 타입이라는 예외가 발생할 수 있습니다.

#### Primary Key 중복

이미 존재하는 ID를 가진 Entity를 persist()하면 데이터베이스 제약 조건 위반이 발생할 수 있습니다.

#### NOT NULL 제약 조건 위반

Entity의 필수 필드가 null이라면 데이터베이스에서 오류가 발생할 수 있습니다.

#### 트랜잭션 부재

JpaItemWriter는 Spring 관리 트랜잭션 안에서 실행되어야 합니다.

적절한 트랜잭션이 없다면 Writer 실행 과정에서 예외가 발생할 수 있습니다.

#### Flush 실패

EntityManager의 flush() 과정에서 SQL이 실행되면서 제약 조건 위반이나 데이터베이스 오류가 발생할 수 있습니다.

이 경우 일반적으로 해당 트랜잭션을 롤백해야 합니다.

Flush 실패 이후에는 영속성 컨텍스트의 상태가 정상적이지 않을 수 있으므로, 같은 영속성 컨텍스트를 계속 사용하여 작업을 재시도하는 방식은 주의해야 합니다.

---

### 전체 구조

지금까지 살펴본 JpaItemWriter의 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["JdbcPagingItemReader"]

    C --> D["Customer 테이블 조회"]

    D --> E["Customer 객체"]

    E --> F["ItemProcessor"]

    F --> G["Customer2Entity"]

    G --> H["Chunk<Customer2Entity>"]

    H --> I["JpaItemWriter"]

    I --> J["EntityManager"]

    J --> K{"usePersist"}

    K -->|"true"| L["persist()"]
    K -->|"false"| M["merge()"]

    L --> N["영속성 컨텍스트"]
    M --> N

    N --> O["flush()"]

    O --> P["SQL 실행"]

    P --> Q["Customer2 테이블"]

    O --> R{"clearPersistenceContext"}

    R -->|"true"| S["clear()"]
    R -->|"false"| T["관리 상태 유지"]

    S --> U["Chunk Commit"]
    T --> U
```

각 구성 요소의 역할을 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JdbcPagingItemReader | Customer 테이블 데이터 조회 |
| RowMapper | ResultSet을 Customer 객체로 변환 |
| ItemProcessor | Customer를 Customer2Entity로 변환 |
| Chunk | 여러 Entity를 처리 단위로 구성 |
| JpaItemWriter | EntityManager를 이용하여 Entity 저장 |
| EntityManagerFactory | EntityManager 제공 |
| EntityManager | Entity 상태 관리 |
| persist() | 새로운 Entity 영속화 |
| merge() | Entity 상태 병합 |
| flush() | 영속성 컨텍스트의 변경 사항을 DB에 반영 |
| clear() | 영속성 컨텍스트의 관리 상태 초기화 |
| JpaTransactionManager | JPA 트랜잭션 관리 |
| Hibernate | JPA 구현 및 SQL 생성 |
| JDBC Batch | 여러 SQL 실행을 묶어 처리하는 최적화 기능 |

JpaItemWriter에서 가장 중요한 것은 SQL을 직접 실행하는 것이 아니라 JPA의 EntityManager를 통해 Entity를 저장한다는 사실입니다.

따라서 단순히 JpaItemWriter의 API를 사용하는 방법뿐 아니라 persist(), merge(), flush(), clear()의 동작을 함께 이해해야 합니다.

---

### 정리

Spring Batch의 `JpaItemWriter`는 JPA EntityManager를 이용하여 Entity를 데이터베이스에 저장하는 ItemWriter 구현체입니다.

JdbcBatchItemWriter가 개발자가 작성한 SQL을 JDBC Batch 방식으로 실행한다면, JpaItemWriter는 EntityManager를 통해 Entity의 영속성 상태를 관리하고 데이터베이스에 반영합니다.

JpaItemWriter는 EntityManagerFactory를 필수 설정으로 사용합니다.

또한 usePersist 설정에 따라 persist() 또는 merge()를 호출합니다.

여기서 중요한 점은 **usePersist의 기본값이 false라는 사실**입니다.

따라서 별도로 설정하지 않으면 merge()가 사용됩니다.

새로운 Entity만 저장해야 한다면 usePersist(true)를 명시적으로 설정할 수 있습니다.

JpaItemWriter는 Chunk에 포함된 Entity를 처리한 뒤 flush()를 호출합니다.

Flush는 영속성 컨텍스트의 변경 내용을 데이터베이스에 반영하는 작업입니다.

하지만 Flush가 트랜잭션 커밋을 의미하지는 않습니다.

실제 트랜잭션 커밋은 Step의 TransactionManager가 관리합니다.

또한 Spring Batch 5.1부터는 clearPersistenceContext 설정을 제공하며 기본값은 true입니다.

이 설정은 Flush 이후 EntityManager의 영속성 컨텍스트를 Clear하는 기능입니다.

이번 예제에서는 JdbcPagingItemReader로 Customer 데이터를 조회하고, ItemProcessor에서 Customer2Entity로 변환한 후, JpaItemWriter를 이용하여 Customer2 테이블에 저장했습니다.

이처럼 Reader가 반환하는 데이터가 JPA Entity가 아니더라도 ItemProcessor를 이용하여 Entity로 변환할 수 있습니다.

실무에서는 이러한 구조를 통해 데이터 조회 모델과 저장 모델을 분리할 수 있습니다.

다만 JpaItemWriter를 사용한다고 해서 JDBC Batch가 자동으로 적용되는 것은 아닙니다.

대량 데이터 적재 성능을 높이려면 Hibernate의 JDBC Batch Size, Entity 식별자 생성 전략, Chunk Size, INSERT 순서 등을 함께 고려해야 합니다.

또한 재시작 가능한 배치에서는 중복 Entity 저장과 멱등성 문제도 함께 설계해야 합니다.

따라서 JpaItemWriter를 안정적으로 사용하려면 **JPA Entity의 상태, persist와 merge의 차이, Flush와 Commit의 차이, 영속성 컨텍스트 관리, 트랜잭션 및 JDBC Batch 최적화 전략을 함께 이해하는 것이 중요합니다.**

#### 한 줄 요약

**JpaItemWriter는 Chunk에 포함된 JPA Entity를 EntityManager의 persist() 또는 merge()로 처리한 후 flush()를 수행하는 Spring Batch의 ItemWriter로, 기본 저장 방식은 merge()이며 Entity 상태 관리와 트랜잭션, 영속성 컨텍스트 Clear 및 Hibernate JDBC Batch 최적화를 함께 고려해야 합니다.**


## ItemWriterAdapter


### Spring Batch ItemWriterAdapter의 개념과 내부 동작 및 기존 Service 재사용 방법

Spring Batch는 데이터를 읽고 처리한 후 저장하기 위한 다양한 ItemWriter 구현체를 제공합니다.

대표적인 구현체는 다음과 같습니다.

| 구현체 | 역할 |
|---|---|
| `FlatFileItemWriter` | Java 객체를 텍스트 파일로 기록 |
| `StaxEventItemWriter` | Java 객체를 XML 파일로 기록 |
| `JsonFileItemWriter` | Java 객체를 JSON 파일로 기록 |
| `JdbcBatchItemWriter` | JDBC Batch를 이용하여 데이터베이스에 기록 |
| `JpaItemWriter` | JPA EntityManager를 이용하여 Entity 저장 |
| `ItemWriterAdapter` | 기존 Service나 DAO의 메서드에 쓰기 작업 위임 |

일반적인 ItemWriter는 Spring Batch에서 제공하는 구현체를 사용하거나, 개발자가 ItemWriter 인터페이스를 직접 구현하는 방식으로 구성합니다.

하지만 이미 운영 중인 애플리케이션에 데이터를 저장하는 Service나 DAO가 존재한다면 어떨까요?

예를 들어 다음과 같은 서비스가 있다고 가정하겠습니다.

```java
@Service
public class CustomService {

    public void customWrite(String item) {
        System.out.println("데이터 저장: " + item);
    }
}
```

이 서비스는 Spring Batch와 관계없이 기존 애플리케이션에서 사용하고 있는 서비스입니다.

이제 이 서비스를 Spring Batch에서도 사용하고 싶다고 가정하겠습니다.

가장 단순한 방법은 ItemWriter 인터페이스를 구현하고, 해당 서비스의 메서드를 직접 호출하는 것입니다.

```java
public class CustomItemWriter
        implements ItemWriter<String> {

    private final CustomService customService;

    public CustomItemWriter(CustomService customService) {
        this.customService = customService;
    }

    @Override
    public void write(Chunk<? extends String> chunk) {

        for (String item : chunk) {
            customService.customWrite(item);
        }
    }
}
```

이 방법도 정상적인 구현입니다.

하지만 단순히 기존 서비스의 메서드를 호출하는 것이 목적이라면, 별도의 ItemWriter 클래스를 작성하는 것이 불필요한 중복 코드가 될 수 있습니다.

Spring Batch는 이러한 문제를 해결하기 위해 `ItemWriterAdapter`를 제공합니다.

ItemWriterAdapter를 사용하면 다음과 같이 기존 서비스 객체와 호출할 메서드 이름만 설정하면 됩니다.

```java
@Bean
public ItemWriterAdapter<String> itemWriterAdapter(
        CustomService customService
) {

    ItemWriterAdapter<String> adapter =
            new ItemWriterAdapter<>();

    adapter.setTargetObject(customService);
    adapter.setTargetMethod("customWrite");

    return adapter;
}
```

이제 Spring Batch는 ItemWriterAdapter를 통해 CustomService의 customWrite()를 호출할 수 있습니다.

전체적인 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader"] --> B["Chunk"]
    B --> C["ItemWriterAdapter"]
    C --> D["CustomService"]
    D --> E["customWrite(item)"]
    E --> F["기존 비즈니스 로직 실행"]
```

이처럼 ItemWriterAdapter는 Spring Batch와 기존 서비스 사이에서 중간 연결 역할을 수행합니다.

---

### 개념

#### ItemWriterAdapter란?

`ItemWriterAdapter<T>`는 Spring Batch의 ItemWriter 인터페이스와 기존 Java 객체의 메서드를 연결하는 어댑터 구현체입니다.

기존 Service나 DAO가 ItemWriter 인터페이스를 구현하지 않아도 해당 객체의 메서드를 ItemWriter의 쓰기 작업으로 사용할 수 있도록 합니다.

여기서 핵심은 **위임(Delegation)**입니다.

위임은 어떤 객체가 직접 작업을 처리하지 않고, 다른 객체에 해당 작업을 맡기는 설계 방식입니다.

ItemWriterAdapter는 전달받은 Item을 직접 저장하지 않습니다.

대신 설정된 객체의 메서드를 호출합니다.

예를 들어 다음과 같은 서비스가 있다고 가정하겠습니다.

```java
public class CustomerService {

    public void saveCustomer(Customer customer) {

        // 기존 고객 저장 로직
    }
}
```

이 서비스는 Spring Batch의 ItemWriter를 구현하지 않습니다.

하지만 ItemWriterAdapter를 사용하면 다음과 같이 연결할 수 있습니다.

```java
ItemWriterAdapter<Customer> adapter =
        new ItemWriterAdapter<>();

adapter.setTargetObject(customerService);
adapter.setTargetMethod("saveCustomer");
```

이후 Spring Batch가 ItemWriterAdapter의 write()를 호출하면 CustomerService의 saveCustomer()가 실행됩니다.

#### 핵심 특징

| 특징 | 설명 |
|---|---|
| 구현체 | ItemWriterAdapter |
| 주요 인터페이스 | ItemWriter |
| 상위 클래스 | AbstractMethodInvokingDelegator |
| 대상 객체 | 기존 Service, DAO 등 |
| 호출 메서드 | targetMethod에 지정 |
| 호출 방식 | Reflection 기반 동적 메서드 호출 |
| 처리 단위 | Item 하나씩 위임 |
| 입력 데이터 | Chunk |
| 기존 코드 변경 | 일반적으로 불필요 |
| 주요 목적 | 기존 비즈니스 로직 재사용 |

여기서 중요한 점은 ItemWriterAdapter가 Chunk 전체를 기존 서비스에 전달하지 않는다는 사실입니다.

Chunk에 포함된 Item을 하나씩 꺼내 기존 서비스의 메서드에 전달합니다.

이 부분을 정확하게 이해해야 합니다.

---

### 왜 ItemWriterAdapter를 사용하는가?

#### 1. 기존 Service나 DAO를 재사용하기 위해

이미 운영 중인 시스템에는 다양한 비즈니스 로직이 존재합니다.

예를 들어 다음과 같은 서비스가 있다고 가정하겠습니다.

```java
@Service
public class OrderService {

    public void completeOrder(Order order) {

        // 주문 상태 변경
        // 결제 정보 확인
        // 주문 완료 처리
    }
}
```

이 서비스는 일반적인 API에서도 사용될 수 있습니다.

```text
REST API
    │
    ▼
OrderService.completeOrder()
```

그런데 특정 날짜에 완료되지 않은 주문을 일괄 처리하는 배치가 필요해졌다고 가정하겠습니다.

이때 Spring Batch에서 동일한 로직을 다시 구현하면 비즈니스 규칙이 중복됩니다.

```text
REST API
    │
    ▼
OrderService

Spring Batch
    │
    ▼
별도 주문 완료 로직
```

이렇게 두 개의 로직이 존재하면 한쪽만 수정되는 문제가 발생할 수 있습니다.

반면 ItemWriterAdapter를 사용하면 다음과 같은 구조가 가능합니다.

```mermaid
flowchart TD
    A["REST API"] --> C["OrderService"]
    B["Spring Batch"] --> D["ItemWriterAdapter"]
    D --> C
    C --> E["주문 완료 비즈니스 로직"]
```

기존 서비스의 비즈니스 로직을 유지하면서 Spring Batch에서도 재사용할 수 있습니다.

#### 2. 기존 코드의 변경을 최소화하기 위해

레거시 시스템에는 Spring Batch의 ItemWriter 인터페이스를 구현하지 않은 서비스가 많습니다.

예를 들어 다음과 같은 메서드가 있다고 가정하겠습니다.

```java
public void updateStatus(Long customerId) {

    // 상태 변경
}
```

Spring Batch를 도입하기 위해 기존 서비스가 ItemWriter 인터페이스를 구현하도록 변경할 필요는 없습니다.

ItemWriterAdapter를 이용하여 호출 대상 객체와 메서드를 지정하면 됩니다.

이러한 방식은 기존 시스템의 구조를 유지하면서 배치 기능을 추가할 때 유용합니다.

#### 3. Spring Batch와 비즈니스 로직의 결합을 줄이기 위해

기존 서비스가 Spring Batch를 직접 의존하지 않도록 할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
Spring Batch
    │
    ▼
ItemWriterAdapter
    │
    ▼
Business Service
    │
    ▼
Repository
```

Business Service는 Spring Batch의 Chunk나 ItemWriter 인터페이스를 알 필요가 없습니다.

단지 전달받은 객체를 처리하면 됩니다.

이러한 구조는 비즈니스 로직과 배치 실행 로직을 분리하는 데 도움이 됩니다.

---

### ItemWriterAdapter와 ItemReaderAdapter의 차이

ItemWriterAdapter는 앞서 살펴본 ItemReaderAdapter와 매우 유사한 구조를 가지고 있습니다.

두 구현체 모두 `AbstractMethodInvokingDelegator`를 상속합니다.

하지만 위임하는 작업의 방향은 다릅니다.

#### ItemReaderAdapter

ItemReaderAdapter는 기존 서비스에서 데이터를 하나씩 가져오는 역할을 합니다.

```text
Spring Batch
    │
    ▼
ItemReaderAdapter.read()
    │
    ▼
CustomService.read()
    │
    ▼
Item 반환
```

예를 들어 다음과 같은 서비스를 사용할 수 있습니다.

```java
public String read() {

    return "item";
}
```

ItemReaderAdapter는 해당 메서드를 호출하여 Item을 반환받습니다.

여기서 기존 서비스의 메서드는 데이터가 더 이상 존재하지 않을 때 null을 반환해야 합니다.

Spring Batch의 ItemReader가 null을 데이터 종료 신호로 사용하기 때문입니다.

#### ItemWriterAdapter

반대로 ItemWriterAdapter는 기존 서비스에 Item을 전달합니다.

```text
Spring Batch
    │
    ▼
ItemWriterAdapter.write(Chunk)
    │
    ▼
CustomService.customWrite(item)
    │
    ▼
데이터 처리
```

ItemWriterAdapter는 Chunk에 포함된 각 Item을 기존 서비스로 전달합니다.

#### 비교

| 구분 | ItemReaderAdapter | ItemWriterAdapter |
|---|---|---|
| 역할 | 기존 서비스에서 데이터 읽기 | 기존 서비스에 데이터 쓰기 |
| 핵심 메서드 | read() | write() |
| 위임 메서드의 입력 | 일반적으로 인자 없음 | Item 하나 |
| 위임 메서드의 반환 | Item 또는 null | 일반적으로 void |
| 데이터 방향 | Service → Spring Batch | Spring Batch → Service |
| 공통 상위 클래스 | AbstractMethodInvokingDelegator | AbstractMethodInvokingDelegator |
| 메서드 호출 | Reflection | Reflection |

두 구현체는 같은 위임 구조를 사용하지만, ItemReaderAdapter는 데이터를 가져오는 역할이고 ItemWriterAdapter는 데이터를 전달하는 역할이라는 차이가 있습니다.

---

### 주요 특징

#### ItemWriterAdapter의 클래스 구조

ItemWriterAdapter는 `AbstractMethodInvokingDelegator`를 상속합니다.

전체 구조는 다음과 같습니다.

```mermaid
classDiagram
    class ItemWriter {
        <<interface>>
        +write(Chunk) void
    }

    class InitializingBean {
        <<interface>>
        +afterPropertiesSet() void
    }

    class AbstractMethodInvokingDelegator {
        -Object targetObject
        -String targetMethod
        -Object[] arguments
        +setTargetObject(Object)
        +setTargetMethod(String)
        +setArguments(Object[])
        +invokeDelegateMethodWithArgument(Object)
    }

    class ItemWriterAdapter {
        +write(Chunk) void
    }

    class CustomService {
        +customWrite(String) void
    }

    ItemWriter <|.. ItemWriterAdapter
    InitializingBean <|.. AbstractMethodInvokingDelegator
    AbstractMethodInvokingDelegator <|-- ItemWriterAdapter

    ItemWriterAdapter --> CustomService
```

여기서 중요한 구성 요소는 다음 세 가지입니다.

**ItemWriterAdapter**

Spring Batch의 ItemWriter 인터페이스를 구현하고 Chunk의 Item을 하나씩 처리합니다.

**AbstractMethodInvokingDelegator**

호출 대상 객체와 메서드를 관리하며, 동적 메서드 호출을 수행합니다.

**CustomService**

실제 데이터 처리를 수행하는 기존 비즈니스 서비스입니다.

---

### AbstractMethodInvokingDelegator

#### 기본 개념

`AbstractMethodInvokingDelegator<T>`는 Spring Batch에서 기존 Java 객체의 메서드를 동적으로 호출하기 위한 공통 기능을 제공합니다.

대표적으로 다음과 같은 기능을 담당합니다.

- 호출할 대상 객체 관리
- 호출할 메서드 이름 관리
- 메서드 인자 구성
- Reflection 기반 메서드 호출
- 메서드 호출 과정의 예외 처리

ItemWriterAdapter와 ItemReaderAdapter는 이 클래스를 상속합니다.

#### targetObject

`targetObject`는 실제 메서드를 호출할 객체입니다.

예를 들어 다음 서비스가 있다고 가정하겠습니다.

```java
@Service
public class CustomService {

    public void customWrite(String item) {
        System.out.println(item);
    }
}
```

ItemWriterAdapter에서 다음과 같이 설정합니다.

```java
adapter.setTargetObject(customService);
```

이때 targetObject는 CustomService 객체를 참조합니다.

```text
targetObject = CustomService
```

#### targetMethod

`targetMethod`는 호출할 메서드 이름입니다.

```java
adapter.setTargetMethod("customWrite");
```

이 설정은 CustomService의 customWrite()를 호출하도록 지정합니다.

```text
targetObject = CustomService

targetMethod = "customWrite"
```

따라서 실제 호출 대상은 다음과 같습니다.

```java
customService.customWrite(item);
```

다만 개발자가 위 메서드를 직접 호출하는 코드를 작성하는 것은 아닙니다.

ItemWriterAdapter가 설정된 객체와 메서드 이름을 이용하여 동적으로 호출합니다.

---

### Reflection을 이용한 메서드 호출

Reflection은 실행 중인 Java 프로그램에서 클래스의 메서드나 필드 정보를 조회하고, 메서드를 동적으로 호출할 수 있도록 하는 기능입니다.

예를 들어 다음과 같은 클래스가 있다고 가정하겠습니다.

```java
public class CustomService {

    public void customWrite(String item) {
        System.out.println(item);
    }
}
```

일반적인 메서드 호출은 다음과 같습니다.

```java
CustomService service = new CustomService();

service.customWrite("item0");
```

반면 Reflection을 사용하면 메서드 이름을 문자열로 지정하여 실행할 수 있습니다.

```java
CustomService service = new CustomService();

Method method =
        CustomService.class.getMethod(
                "customWrite",
                String.class
        );

method.invoke(
        service,
        "item0"
);
```

필요한 import는 다음과 같습니다.

```java
import java.lang.reflect.Method;
```

이 코드는 메서드 이름을 문자열로 조회하고, 해당 메서드를 실행합니다.

ItemWriterAdapter 역시 이러한 동적 호출 방식을 활용합니다.

다만 실제 구현에서는 Spring의 메서드 호출 유틸리티를 이용하여 대상 메서드와 인자를 처리합니다.

#### 처리 구조

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Adapter as ItemWriterAdapter
    participant Delegator as AbstractMethodInvokingDelegator
    participant Invoker as MethodInvoker
    participant Service as CustomService

    Step->>Adapter: write(Chunk)

    loop Chunk의 각 Item
        Adapter->>Delegator: invokeDelegateMethodWithArgument(item)
        Delegator->>Invoker: 대상 객체와 메서드 설정
        Invoker->>Service: customWrite(item)
        Service-->>Invoker: 실행 완료
        Invoker-->>Delegator: 호출 결과
    end

    Adapter-->>Step: write 완료
```

여기서 중요한 점은 ItemWriterAdapter가 기존 Service의 내부 비즈니스 로직을 알 필요가 없다는 것입니다.

호출할 객체와 메서드만 알고 있으면 됩니다.

---

### ItemWriterAdapter의 write() 내부 동작

ItemWriterAdapter는 Spring Batch의 ItemWriter 인터페이스를 구현합니다.

따라서 다음 메서드를 제공합니다.

```java
void write(Chunk<? extends T> items) throws Exception;
```

Spring Batch는 여러 Item이 포함된 Chunk를 전달합니다.

예를 들어 다음과 같습니다.

```text
Chunk<String>

[
    item0,
    item1,
    item2,
    item3,
    item4
]
```

ItemWriterAdapter는 이 Chunk를 기존 서비스에 그대로 전달하지 않습니다.

Chunk에 포함된 Item을 하나씩 꺼내 위임합니다.

내부 동작을 단순화하면 다음과 같습니다.

```java
@Override
public void write(Chunk<? extends T> items) throws Exception {

    for (T item : items) {

        invokeDelegateMethodWithArgument(item);
    }
}
```

이 코드는 핵심 실행 과정을 설명하기 위한 단순화된 형태입니다.

여기서 중요한 부분은 다음 메서드입니다.

```java
invokeDelegateMethodWithArgument(item);
```

이 메서드는 AbstractMethodInvokingDelegator에서 제공하는 기능입니다.

현재 Item을 인자로 전달하여 설정된 메서드를 호출합니다.

예를 들어 다음과 같은 설정이 존재한다고 가정하겠습니다.

```java
adapter.setTargetObject(customService);

adapter.setTargetMethod("customWrite");
```

Spring Batch가 다음 Item을 전달합니다.

```text
item0
```

그러면 결과적으로 다음 메서드가 호출됩니다.

```java
customService.customWrite("item0");
```

다음 Item을 전달하면 동일한 메서드가 다시 호출됩니다.

```java
customService.customWrite("item1");
```

이러한 과정이 Chunk에 포함된 Item의 개수만큼 반복됩니다.

---

### Chunk Size와 실제 Service 호출 횟수

ItemWriterAdapter를 이해할 때 반드시 알아야 하는 부분입니다.

Spring Batch의 Chunk Size가 10이라고 가정하겠습니다.

```java
chunk(10)
```

ItemReader는 다음 데이터 10건을 반환합니다.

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

Spring Batch는 해당 데이터를 하나의 Chunk로 구성합니다.

```text
Chunk<String>

[
    item0,
    item1,
    item2,
    item3,
    item4,
    item5,
    item6,
    item7,
    item8,
    item9
]
```

이제 ItemWriterAdapter의 write()가 호출됩니다.

```java
writer.write(chunk);
```

이때 write()는 한 번 호출됩니다.

하지만 기존 서비스의 customWrite()는 10번 호출됩니다.

```text
ItemWriterAdapter.write() → 1회

CustomService.customWrite() → 10회
```

이를 표로 정리하면 다음과 같습니다.

| 항목 | 호출 횟수 |
|---|---:|
| ItemWriterAdapter.write() | 1회 |
| CustomService.customWrite() | 10회 |
| 전체 Item 수 | 10건 |
| Chunk Size | 10 |

이것이 ItemWriterAdapter의 가장 중요한 특징입니다.

**Spring Batch의 Writer 호출은 Chunk 단위지만, 기존 Service에 대한 위임 호출은 Item 단위입니다.**

따라서 ItemWriterAdapter를 사용한다고 해서 기존 서비스의 여러 호출이 자동으로 하나의 JDBC Batch나 Bulk API 요청으로 변환되는 것은 아닙니다.

---

### 예제

이번에는 ItemWriterAdapter를 이용하여 실제 Spring Batch Job을 구현하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구현합니다.

1. ItemReader에서 문자열 10개를 생성합니다.
2. 문자열은 item0부터 item9까지 생성합니다.
3. Chunk Size를 5로 설정합니다.
4. ItemWriterAdapter를 생성합니다.
5. targetObject에 CustomService를 지정합니다.
6. targetMethod에 customWrite를 지정합니다.
7. CustomService가 Item을 하나씩 전달받습니다.
8. 서비스에서 전달받은 Item을 로그로 출력합니다.
9. 전체 Item 10건이 처리되는지 확인합니다.

이번 예제는 Spring Boot 4.2와 Spring Batch 6.1을 기준으로 작성합니다.

---

#### 1. 프로젝트 구조

프로젝트는 다음과 같이 구성하겠습니다.

```text
src
 ├── main
 │   ├── java
 │   │   └── com/example/batch
 │   │       ├── BatchApplication.java
 │   │       │
 │   │       ├── config
 │   │       │   └── ItemWriterAdapterConfig.java
 │   │       │
 │   │       └── service
 │   │           └── CustomService.java
 │   │
 │   └── resources
 │       └── application.yml
 │
 └── test
     └── java
         └── com/example/batch
             └── ItemWriterAdapterTest.java
```

---

#### 2. Gradle 의존성 설정

Spring Batch와 Spring Boot를 사용하기 위한 의존성을 추가합니다.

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
| spring-boot-starter-batch-jdbc | Spring Batch 및 JDBC 기반 JobRepository 구성 |
| h2 | 배치 실행 메타데이터 저장 |
| spring-boot-starter-test | 테스트 환경 구성 |

이번 예제에서는 실제 비즈니스 데이터를 데이터베이스에 저장하지 않습니다.

CustomService에서 로그만 출력하기 때문입니다.

다만 JobRepository의 실행 이력과 Step 상태를 관리하기 위해 H2를 사용하겠습니다.

---

### 3. CustomService 생성

먼저 기존 서비스 역할을 담당하는 CustomService를 생성하겠습니다.

```java
package com.example.batch.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.stereotype.Service;

@Service
public class CustomService {

    private static final Logger log =
            LoggerFactory.getLogger(CustomService.class);

    public void customWrite(String item) {

        log.info("기존 서비스에서 처리한 데이터: {}", item);
    }
}
```

이 서비스는 Spring Batch의 ItemWriter 인터페이스를 구현하지 않습니다.

단지 문자열 하나를 전달받아 처리하는 메서드를 제공합니다.

```java
public void customWrite(String item)
```

이번에는 로그를 출력하도록 구성했습니다.

하지만 실제 운영에서는 이 메서드에 다음과 같은 비즈니스 로직이 존재할 수 있습니다.

```text
고객 상태 변경

주문 완료 처리

쿠폰 사용 이력 저장

정산 데이터 생성

외부 API 호출
```

ItemWriterAdapter는 이러한 기존 메서드를 Spring Batch에서 사용할 수 있도록 연결합니다.

---

### 4. ItemReader 생성

이번에는 ItemReader에서 문자열 10개를 생성하겠습니다.

Reader는 다음 데이터를 반환해야 합니다.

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

Spring Batch의 ItemReader는 더 이상 읽을 데이터가 없다면 null을 반환해야 합니다.

다음과 같이 구현하겠습니다.

```java
@Bean
@StepScope
public ItemReader<String> tenItemReader() {

    return new ItemReader<>() {

        private int index = 0;

        @Override
        public String read() {

            if (index >= 10) {
                return null;
            }

            return "item" + index++;
        }
    };
}
```

이 Reader는 내부적으로 index 값을 관리합니다.

초기값은 0입니다.

```java
private int index = 0;
```

read()가 호출될 때마다 현재 index를 이용해 문자열을 반환하고 값을 증가시킵니다.

```java
return "item" + index++;
```

index가 10 이상이 되면 null을 반환합니다.

```java
if (index >= 10) {
    return null;
}
```

따라서 다음과 같이 동작합니다.

| read() 호출 | 반환값 |
|---:|---|
| 1 | item0 |
| 2 | item1 |
| 3 | item2 |
| 4 | item3 |
| 5 | item4 |
| 6 | item5 |
| 7 | item6 |
| 8 | item7 |
| 9 | item8 |
| 10 | item9 |
| 11 | null |

여기서 `@StepScope`를 사용하는 이유는 Step 실행마다 새로운 Reader를 생성하기 위해서입니다.

이렇게 하면 서로 다른 Step 실행에서 index 상태가 불필요하게 공유되는 문제를 줄일 수 있습니다.

다만 이 Reader는 ItemStream을 구현하지 않으므로 **ExecutionContext에 현재 읽기 위치를 저장하지 않습니다.**

따라서 장애 후 재시작할 때 이전 읽기 위치를 자동으로 복원하지는 못합니다.

이번에는 ItemWriterAdapter의 동작을 확인하기 위한 간단한 Reader로 사용하겠습니다.

---

### 5. ItemWriterAdapter 생성

이제 핵심인 ItemWriterAdapter를 생성하겠습니다.

```java
@Bean
public ItemWriterAdapter<String> itemWriterAdapter(
        CustomService customService
) {

    ItemWriterAdapter<String> adapter =
            new ItemWriterAdapter<>();

    adapter.setTargetObject(customService);

    adapter.setTargetMethod("customWrite");

    return adapter;
}
```

설정은 간단합니다.

#### ItemWriterAdapter 생성

```java
ItemWriterAdapter<String> adapter =
        new ItemWriterAdapter<>();
```

String 타입의 Item을 처리하도록 설정합니다.

이번 예제에서는 ItemReader가 String을 반환하므로 Writer도 String 타입을 사용합니다.

#### setTargetObject()

```java
adapter.setTargetObject(customService);
```

실제 호출할 대상 객체를 지정합니다.

이번에는 CustomService를 전달합니다.

#### setTargetMethod()

```java
adapter.setTargetMethod("customWrite");
```

호출할 메서드 이름을 지정합니다.

따라서 ItemWriterAdapter는 다음 메서드를 호출합니다.

```java
customService.customWrite(item);
```

이것으로 ItemWriterAdapter 설정은 완료됩니다.

별도의 ItemWriter 구현 클래스를 작성하지 않아도 됩니다.

---

### 6. Job과 Step 구성

이제 Reader와 Writer를 연결하겠습니다.

Chunk Size는 5로 설정합니다.

```text
Chunk Size = 5
```

전체 Item은 10개이므로 데이터가 포함된 Chunk는 두 개가 됩니다.

```text
Chunk 1

item0
item1
item2
item3
item4
```

```text
Chunk 2

item5
item6
item7
item8
item9
```

Spring Batch 6.1에서는 `ChunkOrientedStepBuilder`를 이용하여 Chunk 기반 Step을 구성할 수 있습니다.

#### 전체 설정 코드

```java
package com.example.batch.config;

import com.example.batch.service.CustomService;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.ChunkOrientedStepBuilder;

import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.adapter.ItemWriterAdapter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class ItemWriterAdapterConfig {

    @Bean
    public Job itemWriterAdapterJob(
            JobRepository jobRepository,
            Step itemWriterAdapterStep
    ) {

        return new JobBuilder(
                "itemWriterAdapterJob",
                jobRepository
        )
                .start(itemWriterAdapterStep)
                .build();
    }

    @Bean
    public Step itemWriterAdapterStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<String> tenItemReader,
            ItemWriterAdapter<String> itemWriterAdapter
    ) {

        return new ChunkOrientedStepBuilder<String, String>(
                "itemWriterAdapterStep",
                jobRepository,
                5
        )
                .transactionManager(transactionManager)
                .reader(tenItemReader)
                .writer(itemWriterAdapter)
                .build();
    }

    @Bean
    @StepScope
    public ItemReader<String> tenItemReader() {

        return new ItemReader<>() {

            private int index = 0;

            @Override
            public String read() {

                if (index >= 10) {
                    return null;
                }

                return "item" + index++;
            }
        };
    }

    @Bean
    public ItemWriterAdapter<String> itemWriterAdapter(
            CustomService customService
    ) {

        ItemWriterAdapter<String> adapter =
                new ItemWriterAdapter<>();

        adapter.setTargetObject(customService);
        adapter.setTargetMethod("customWrite");

        return adapter;
    }
}
```

여기서 중요한 부분은 다음과 같습니다.

```java
new ChunkOrientedStepBuilder<String, String>(
        "itemWriterAdapterStep",
        jobRepository,
        5
)
```

String 타입의 데이터를 읽고 String 타입의 데이터를 쓰는 Step을 생성합니다.

Chunk Size는 5입니다.

```java
.reader(tenItemReader)
.writer(itemWriterAdapter)
```

Reader와 Writer를 연결합니다.

Writer는 ItemWriterAdapter입니다.

따라서 Spring Batch에서 write()를 호출하면 CustomService의 customWrite()가 실행됩니다.

---

### 7. Spring Boot 설정

`application.yml`을 작성하겠습니다.

```yaml
spring:
  application:
    name: spring-batch-item-writer-adapter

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

이번 예제에서는 H2를 사용합니다.

Spring Batch의 실행 메타데이터를 저장하기 위한 설정입니다.

```yaml
spring:
  batch:
    jdbc:
      initialize-schema: always
```

예제에서는 애플리케이션 시작 시 Batch 메타데이터 테이블을 준비하도록 설정했습니다.

실제 운영 환경에서는 실행 이력과 재시작 정보를 보존할 수 있도록 메타데이터 스키마 관리 정책을 별도로 구성해야 합니다.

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

Spring Boot가 구성한 Job이 시작되면 ItemReader에서 문자열을 생성하고, ItemWriterAdapter를 통해 CustomService로 전달합니다.

---

### 9. 실행 결과

정상적으로 실행되면 CustomService에서 다음과 같은 로그가 출력됩니다.

```text
기존 서비스에서 처리한 데이터: item0
기존 서비스에서 처리한 데이터: item1
기존 서비스에서 처리한 데이터: item2
기존 서비스에서 처리한 데이터: item3
기존 서비스에서 처리한 데이터: item4

기존 서비스에서 처리한 데이터: item5
기존 서비스에서 처리한 데이터: item6
기존 서비스에서 처리한 데이터: item7
기존 서비스에서 처리한 데이터: item8
기존 서비스에서 처리한 데이터: item9
```

총 10개의 Item이 전달되었습니다.

여기서 실제 호출 횟수를 비교해 보겠습니다.

| 구분 | 호출 횟수 |
|---|---:|
| 정상 Item 반환 | 10회 |
| 데이터 종료를 나타내는 null 반환 | 1회 |
| ItemWriterAdapter.write() | 2회 |
| CustomService.customWrite() | 10회 |
| 데이터가 포함된 Chunk | 2개 |

ItemWriterAdapter의 write()는 Chunk 단위로 호출됩니다.

하지만 CustomService의 customWrite()는 Item마다 호출됩니다.

이를 그림으로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["ItemReader - 10건"] --> B["Chunk 1 - 5건"]
    A --> C["Chunk 2 - 5건"]

    B --> D["ItemWriterAdapter.write() - 1회"]
    C --> E["ItemWriterAdapter.write() - 1회"]

    D --> F["CustomService.customWrite() - 5회"]
    E --> G["CustomService.customWrite() - 5회"]

    F --> H["총 10건 처리"]
    G --> H
```

이것이 ItemWriterAdapter의 핵심적인 동작입니다.

---

### ItemWriterAdapter의 내부 실행 과정

이번에는 실제 메서드 호출 흐름을 자세히 살펴보겠습니다.

#### 1. Step에서 write() 호출

Spring Batch는 Chunk를 생성한 후 ItemWriter의 write()를 호출합니다.

```java
writer.write(chunk);
```

전달되는 Chunk는 다음과 같습니다.

```text
Chunk<String>

[
    item0,
    item1,
    item2,
    item3,
    item4
]
```

#### 2. ItemWriterAdapter에서 Item 순회

ItemWriterAdapter는 Chunk에 포함된 Item을 반복합니다.

개념적으로 다음과 같습니다.

```java
for (String item : items) {

    invokeDelegateMethodWithArgument(item);
}
```

#### 3. AbstractMethodInvokingDelegator 호출

각 Item을 다음 메서드에 전달합니다.

```java
invokeDelegateMethodWithArgument(item);
```

이 메서드는 설정된 targetObject와 targetMethod를 이용하여 메서드를 실행합니다.

#### 4. Reflection 기반 호출

설정된 값은 다음과 같습니다.

```text
targetObject = CustomService

targetMethod = customWrite

argument = item0
```

따라서 결과적으로 다음 메서드가 실행됩니다.

```java
customService.customWrite("item0");
```

#### 5. 다음 Item 처리

첫 번째 Item의 처리가 끝나면 다음 Item을 전달합니다.

```java
customService.customWrite("item1");
```

이 과정이 Chunk에 포함된 Item 개수만큼 반복됩니다.

#### 6. Chunk 처리 종료

모든 Item의 처리가 완료되면 ItemWriterAdapter의 write()도 종료됩니다.

이후 Step은 정상적인 Chunk 트랜잭션 흐름에 따라 커밋을 진행합니다.

---

### ItemWriterAdapter의 호출 구조를 이해하는 예제

다음 코드가 있다고 가정하겠습니다.

```java
ItemWriterAdapter<String> adapter =
        new ItemWriterAdapter<>();

adapter.setTargetObject(customService);
adapter.setTargetMethod("customWrite");
```

그리고 다음 Chunk를 전달합니다.

```java
Chunk<String> chunk =
        new Chunk<>(
                List.of(
                        "item0",
                        "item1",
                        "item2"
                )
        );
```

ItemWriterAdapter의 write()를 호출합니다.

```java
adapter.write(chunk);
```

이때 실제로 발생하는 메서드 호출은 개념적으로 다음과 같습니다.

```java
customService.customWrite("item0");

customService.customWrite("item1");

customService.customWrite("item2");
```

즉, 다음과 같은 구조입니다.

```text
ItemWriterAdapter.write(chunk)
        │
        ├── CustomService.customWrite("item0")
        │
        ├── CustomService.customWrite("item1")
        │
        └── CustomService.customWrite("item2")
```

서비스가 Chunk 전체를 처리하는 것이 아니라 각 Item을 개별적으로 처리한다는 사실을 다시 확인할 수 있습니다.

---

### 단위 테스트

이번에는 실제 Spring Batch Job을 실행하지 않고 ItemWriterAdapter의 위임 기능을 검증하겠습니다.

핵심은 다음 두 가지입니다.

1. 설정된 서비스의 메서드가 정상적으로 호출되는가?
2. Chunk의 모든 Item이 하나씩 전달되는가?

#### 테스트 코드

```java
package com.example.batch;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.Chunk;
import org.springframework.batch.infrastructure.item.adapter.ItemWriterAdapter;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ItemWriterAdapterTest {

    @Test
    void Chunk의_각_Item을_기존_서비스에_위임한다()
            throws Exception {

        RecordingService service =
                new RecordingService();

        ItemWriterAdapter<String> adapter =
                new ItemWriterAdapter<>();

        adapter.setTargetObject(service);
        adapter.setTargetMethod("customWrite");

        adapter.afterPropertiesSet();

        Chunk<String> chunk =
                new Chunk<>(
                        List.of(
                                "item0",
                                "item1",
                                "item2"
                        )
                );

        adapter.write(chunk);

        assertEquals(
                List.of(
                        "item0",
                        "item1",
                        "item2"
                ),
                service.getWrittenItems()
        );
    }

    public static class RecordingService {

        private final List<String> writtenItems =
                new ArrayList<>();

        public void customWrite(String item) {

            writtenItems.add(item);
        }

        public List<String> getWrittenItems() {

            return writtenItems;
        }
    }
}
```

이 테스트에서는 실제 데이터베이스를 사용하지 않습니다.

대신 RecordingService가 전달받은 Item을 List에 저장하도록 구성했습니다.

ItemWriterAdapter의 write()를 한 번 호출합니다.

```java
adapter.write(chunk);
```

그리고 실제로 서비스가 전달받은 데이터를 검증합니다.

```java
assertEquals(
        List.of(
                "item0",
                "item1",
                "item2"
        ),
        service.getWrittenItems()
);
```

이 테스트가 성공한다면 Chunk에 포함된 세 개의 Item이 각각 CustomService에 전달되었다는 사실을 확인할 수 있습니다.

---

### ItemWriterAdapter의 예외 처리

ItemWriterAdapter는 위임 대상 메서드를 실행합니다.

따라서 실제 비즈니스 로직에서 예외가 발생할 수 있습니다.

예를 들어 다음과 같은 서비스가 있다고 가정하겠습니다.

```java
@Service
public class CustomService {

    public void customWrite(String item) {

        if ("item3".equals(item)) {

            throw new IllegalStateException(
                    "item3 처리 실패"
            );
        }

        System.out.println("처리 완료: " + item);
    }
}
```

이 서비스는 item3을 전달받으면 예외를 발생시킵니다.

Chunk에는 다음 데이터가 존재합니다.

```text
item0
item1
item2
item3
item4
```

ItemWriterAdapter는 다음과 같이 처리합니다.

```text
item0 → 성공

item1 → 성공

item2 → 성공

item3 → 예외 발생

item4 → 정상 흐름에서는 호출되지 않음
```

예외가 발생하면 ItemWriterAdapter의 write()도 정상적으로 완료되지 못합니다.

따라서 Spring Batch는 해당 Step의 예외 처리 정책에 따라 Rollback, Retry, Skip 등을 수행할 수 있습니다.

다만 여기서 중요한 점은 기존 서비스가 실제로 어떤 작업을 수행했는지입니다.

---

### 트랜잭션 처리

ItemWriterAdapter는 기존 서비스의 메서드를 호출하는 역할만 담당합니다.

**ItemWriterAdapter 자체가 기존 서비스에 데이터베이스 트랜잭션을 자동으로 제공하는 것은 아닙니다.**

일반적인 Chunk 기반 Step에서는 TransactionManager가 Chunk 트랜잭션을 관리합니다.

이때 기존 서비스가 동일한 트랜잭션에 참여하는 데이터베이스 작업을 수행한다면 해당 작업도 Chunk 트랜잭션에 포함될 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant TX as TransactionManager
    participant Adapter as ItemWriterAdapter
    participant Service as CustomService
    participant DB as Database

    Step->>TX: 트랜잭션 시작

    Step->>Adapter: write(Chunk)

    loop Chunk의 각 Item
        Adapter->>Service: customWrite(item)
        Service->>DB: 데이터 변경
    end

    Adapter-->>Step: write 완료

    Step->>TX: commit()

    TX->>DB: Commit
```

하지만 트랜잭션 중간에 예외가 발생하면 다음과 같이 동작할 수 있습니다.

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant TX as TransactionManager
    participant Adapter as ItemWriterAdapter
    participant Service as CustomService
    participant DB as Database

    Step->>TX: 트랜잭션 시작

    Step->>Adapter: write(Chunk)

    Adapter->>Service: customWrite(item0)
    Service->>DB: INSERT

    Adapter->>Service: customWrite(item1)
    Service->>DB: INSERT

    Adapter->>Service: customWrite(item2)
    Service-->>Adapter: Exception

    Adapter-->>Step: Exception

    Step->>TX: Rollback

    TX->>DB: Rollback
```

동일한 데이터베이스 트랜잭션에 정상적으로 참여했다면 해당 Chunk에서 수행한 데이터베이스 변경을 롤백할 수 있습니다.

그러나 기존 서비스가 별도의 트랜잭션을 사용하거나 외부 시스템에 요청을 전송한다면 결과가 달라질 수 있습니다.

---

### 기존 서비스의 @Transactional과 Chunk 트랜잭션

기존 서비스에 다음과 같은 코드가 있다고 가정하겠습니다.

```java
@Service
public class CustomerService {

    private final CustomerRepository customerRepository;

    public CustomerService(
            CustomerRepository customerRepository
    ) {
        this.customerRepository = customerRepository;
    }

    @Transactional
    public void saveCustomer(Customer customer) {

        customerRepository.save(customer);
    }
}
```

Spring Batch에서 이 메서드를 ItemWriterAdapter로 호출한다고 가정하겠습니다.

```java
adapter.setTargetObject(customerService);

adapter.setTargetMethod("saveCustomer");
```

일반적인 `@Transactional`의 전파 속성은 REQUIRED입니다.

따라서 동일한 TransactionManager와 트랜잭션 자원을 사용하고, 서비스의 트랜잭션 프록시를 통해 메서드가 호출된다면 기존 Chunk 트랜잭션에 참여할 수 있습니다.

반면 다음과 같이 설정되어 있다면 주의해야 합니다.

```java
@Transactional(
        propagation = Propagation.REQUIRES_NEW
)
public void saveCustomer(Customer customer) {

    customerRepository.save(customer);
}
```

REQUIRES_NEW는 별도의 트랜잭션을 시작합니다.

따라서 각 Item에 대한 서비스 호출이 독립적으로 커밋될 수 있습니다.

이 경우 이후 Item에서 오류가 발생하여 외부 Chunk 트랜잭션이 롤백되더라도 이미 커밋된 독립 트랜잭션까지 자동으로 롤백되는 것은 아닙니다.

따라서 ItemWriterAdapter를 사용하는 경우에는 다음 사항을 함께 확인해야 합니다.

| 항목 | 확인할 내용 |
|---|---|
| Step TransactionManager | 어떤 트랜잭션 관리자를 사용하는가? |
| Service TransactionManager | Step과 같은 자원을 관리하는가? |
| @Transactional | 서비스에 적용되어 있는가? |
| Propagation | REQUIRED, REQUIRES_NEW 등 |
| DataSource | 동일한 데이터베이스 연결 자원인가? |
| 외부 API | DB 트랜잭션으로 롤백할 수 있는가? |

특히 기존 서비스의 트랜잭션 전파 속성은 배치에 재사용하기 전에 반드시 확인해야 하는 요소입니다.

---

### 실무에서의 활용

#### 1. 기존 비즈니스 로직을 재사용할 때 적합하다

ItemWriterAdapter는 기존 서비스에 이미 필요한 기능이 구현되어 있을 때 유용합니다.

예를 들어 다음과 같은 서비스입니다.

```java
public void issueCoupon(CouponIssueRequest request) {

    // 쿠폰 발급 비즈니스 로직
}
```

API에서도 사용하는 이 메서드를 Spring Batch의 대량 쿠폰 발급 작업에서도 사용할 수 있습니다.

이를 통해 비즈니스 로직의 중복 구현을 줄일 수 있습니다.

다만 대량 호출에 적합한 서비스인지 확인해야 합니다.

---

#### 2. Chunk Size를 늘려도 서비스의 호출 횟수가 줄어들지 않는다

ItemWriterAdapter는 Chunk에 포함된 Item을 하나씩 위임합니다.

예를 들어 1,000건의 데이터를 처리한다고 가정하겠습니다.

Chunk Size를 10으로 설정하면 다음과 같습니다.

```text
Writer 호출 → 약 100회

Service 호출 → 1,000회
```

Chunk Size를 100으로 설정하면 다음과 같습니다.

```text
Writer 호출 → 약 10회

Service 호출 → 1,000회
```

Chunk Size를 500으로 설정하면 다음과 같습니다.

```text
Writer 호출 → 약 2회

Service 호출 → 1,000회
```

이를 표로 정리하면 다음과 같습니다.

| Chunk Size | Writer 호출 | Service 호출 |
|---:|---:|---:|
| 10 | 100 | 1,000 |
| 100 | 10 | 1,000 |
| 500 | 2 | 1,000 |

중요한 점은 **Chunk Size가 커져도 ItemWriterAdapter가 기존 서비스의 메서드를 호출하는 횟수는 동일하다는 사실**입니다.

따라서 대량 데이터를 처리할 때 기존 서비스가 건별 데이터베이스 I/O를 수행한다면 성능상의 이점이 제한될 수 있습니다.

---

#### 3. 대량 데이터 저장에는 전용 Batch Writer가 더 적합할 수 있다

예를 들어 기존 서비스가 다음과 같이 구현되어 있다고 가정하겠습니다.

```java
public void saveCustomer(Customer customer) {

    jdbcTemplate.update(
            """
            INSERT INTO customer (
                id,
                name
            )
            VALUES (?, ?)
            """,
            customer.getId(),
            customer.getName()
    );
}
```

ItemWriterAdapter를 이용하여 10,000건을 처리한다면 이 메서드도 10,000번 호출됩니다.

이 경우 JdbcBatchItemWriter를 사용하는 방식과 비교해야 합니다.

| 구분 | ItemWriterAdapter | JdbcBatchItemWriter |
|---|---|---|
| 주요 목적 | 기존 서비스 재사용 | JDBC Batch 실행 |
| Service 호출 | Item마다 1회 | 별도 Service 호출 불필요 |
| SQL 처리 | 기존 서비스 구현에 따름 | JDBC Batch |
| 비즈니스 로직 재사용 | 유리 | 별도 구성 필요 |
| 대량 INSERT 최적화 | 기존 서비스에 의존 | Batch 실행 기능 제공 |

따라서 단순한 대량 INSERT라면 JdbcBatchItemWriter가 더 적합할 수 있습니다.

반면 저장 과정에 복잡한 비즈니스 규칙이 존재한다면 ItemWriterAdapter를 이용한 기존 서비스 재사용이 유리할 수 있습니다.

---

#### 4. 메서드 이름을 문자열로 관리하기 때문에 리팩터링에 주의해야 한다

ItemWriterAdapter는 다음과 같이 메서드 이름을 문자열로 지정합니다.

```java
adapter.setTargetMethod("customWrite");
```

그런데 기존 서비스의 메서드 이름을 다음과 같이 변경했다고 가정하겠습니다.

```java
public void saveItem(String item) {
    // ...
}
```

ItemWriterAdapter의 설정을 수정하지 않았다면 호출 대상 메서드를 찾지 못할 수 있습니다.

```java
adapter.setTargetMethod("customWrite");
```

따라서 메서드 이름을 문자열로 관리하는 방식은 컴파일 단계에서 오류를 발견하기 어려울 수 있습니다.

특히 메서드 이름이 자주 변경되는 시스템에서는 이러한 단점이 중요합니다.

이 경우 ItemWriter를 직접 구현하여 메서드를 정적으로 호출하는 방식도 고려할 수 있습니다.

---

#### 5. 오버로딩된 메서드를 사용할 때는 타입을 명확하게 관리해야 한다

다음과 같은 서비스가 있다고 가정하겠습니다.

```java
public void save(Object item) {
    // ...
}

public void save(Customer customer) {
    // ...
}
```

두 메서드의 이름이 동일합니다.

```text
save
```

ItemWriterAdapter에서 다음과 같이 설정합니다.

```java
adapter.setTargetMethod("save");
```

Reflection을 이용하여 메서드를 선택하므로 전달된 인자와 메서드 시그니처가 중요합니다.

따라서 위임 대상 메서드는 가능한 한 이름과 인자 타입을 명확하게 정의하는 것이 좋습니다.

복잡한 오버로딩이 존재한다면 별도의 위임용 메서드를 만드는 것도 방법입니다.

---

#### 6. 기존 Service의 예외를 어떻게 처리할지 결정해야 한다

기존 서비스에서 예외가 발생하면 ItemWriterAdapter의 write()도 실패할 수 있습니다.

Spring Batch에서는 예외 처리 정책을 통해 Retry나 Skip을 적용할 수 있습니다.

하지만 어떤 예외를 재시도할지는 신중하게 결정해야 합니다.

예를 들어 다음과 같은 상황입니다.

| 예외 | 권장 검토 방향 |
|---|---|
| 일시적인 DB 연결 오류 | Retry 고려 |
| Deadlock | 제한된 Retry 고려 |
| 데이터 형식 오류 | 검증 또는 Skip 정책 |
| 필수 값 누락 | 데이터 오류 처리 |
| 외부 API Timeout | 멱등성 확인 후 Retry |
| 중복 처리 오류 | 중복 정책 검토 |

특히 기존 서비스가 여러 작업을 수행한다면 하나의 Item을 재시도하면서 일부 작업이 중복 실행될 수 있습니다.

따라서 Retry를 적용하기 전에 위임 대상 메서드의 멱등성을 확인해야 합니다.

---

#### 7. 외부 API 호출은 데이터베이스 트랜잭션으로 롤백할 수 없다

ItemWriterAdapter를 이용하여 다음과 같은 서비스를 호출한다고 가정하겠습니다.

```java
public void sendNotification(Notification notification) {

    notificationClient.send(notification);
}
```

이 서비스는 외부 알림 시스템에 요청을 전송합니다.

Chunk에 다음 Item이 존재한다고 가정하겠습니다.

```text
Notification 1

Notification 2

Notification 3
```

처리 과정에서 다음과 같은 상황이 발생할 수 있습니다.

```text
Notification 1 → 전송 성공

Notification 2 → 전송 성공

Notification 3 → 예외 발생
```

Spring Batch가 Chunk를 롤백하더라도 이미 전송된 알림이 자동으로 취소되는 것은 아닙니다.

따라서 재시작이나 Retry 과정에서 알림이 중복 전송될 수 있습니다.

이러한 작업에서는 다음과 같은 전략을 고려해야 합니다.

- 멱등성 키
- 발송 이력
- 중복 요청 검증
- Outbox 패턴
- 재시도 횟수 제한
- 실패 이벤트 추적

외부 시스템을 호출하는 Writer에서는 트랜잭션보다 멱등성 설계가 더 중요한 경우도 있습니다.

---

#### 8. ItemWriterAdapter 자체는 재시작 상태를 저장하지 않는다

ItemWriterAdapter는 ItemWriter 인터페이스를 구현하지만, 일반적으로 ItemStream을 구현하지 않습니다.

따라서 다음과 같은 메서드를 직접 제공하지 않습니다.

```java
open(ExecutionContext)
```

```java
update(ExecutionContext)
```

```java
close()
```

즉, ItemWriterAdapter 자체에는 별도의 파일 위치나 데이터 처리 위치를 저장하는 기능이 없습니다.

Spring Batch의 재시작은 JobRepository에 저장된 Step 상태와 Reader의 상태 복원 기능 등에 의존합니다.

따라서 재시작 가능한 배치를 구현할 때는 Reader의 상태 저장과 기존 서비스의 멱등성을 함께 고려해야 합니다.

---

#### 9. 기존 서비스의 상태 관리 방식을 확인해야 한다

ItemWriterAdapter는 기존 서비스 객체를 참조합니다.

따라서 해당 서비스가 내부 상태를 관리한다면 주의해야 합니다.

예를 들어 다음과 같은 서비스가 있다고 가정하겠습니다.

```java
@Service
public class CustomService {

    private int count = 0;

    public void customWrite(String item) {

        count++;

        System.out.println(item);
    }
}
```

이 서비스는 내부적으로 count 값을 변경합니다.

그런데 Spring의 Service Bean은 일반적으로 Singleton으로 생성됩니다.

따라서 여러 Job이나 Step에서 동일한 객체를 공유할 수 있습니다.

동시에 실행되는 배치가 존재한다면 count 값이 의도하지 않게 변경될 수 있습니다.

따라서 가능하면 기존 서비스를 무상태(Stateless)로 설계하는 것이 좋습니다.

---

#### 10. 멀티스레드 환경에서는 위임 대상 서비스의 스레드 안전성이 중요하다

ItemWriterAdapter의 스레드 안전성은 위임 대상 객체의 스레드 안전성에 영향을 받습니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
Thread 1
    │
    ▼
ItemWriterAdapter
    │
    ▼
CustomService

Thread 2
    │
    ▼
ItemWriterAdapter
    │
    ▼
CustomService
```

두 스레드가 같은 CustomService를 호출할 수 있습니다.

따라서 서비스 내부에 변경 가능한 공유 상태가 있다면 동시성 문제가 발생할 수 있습니다.

특히 다음과 같은 요소는 주의해야 합니다.

| 요소 | 위험 |
|---|---|
| 공유 List | 동시 수정 문제 |
| 일반 int 카운터 | Race Condition |
| 공유 커서 | 읽기·쓰기 위치 충돌 |
| 변경 가능한 캐시 | 데이터 정합성 문제 |
| Thread-unsafe 외부 클라이언트 | 요청 충돌 가능성 |

따라서 병렬 처리가 필요한 경우에는 서비스의 스레드 안전성과 트랜잭션 경계를 함께 검토해야 합니다.

---

#### 11. ItemWriterAdapter와 직접 구현한 ItemWriter 중 적절한 방법을 선택해야 한다

ItemWriterAdapter를 사용하지 않고 ItemWriter를 직접 구현할 수도 있습니다.

예를 들어 다음과 같습니다.

```java
@Component
public class CustomItemWriter
        implements ItemWriter<String> {

    private final CustomService customService;

    public CustomItemWriter(
            CustomService customService
    ) {
        this.customService = customService;
    }

    @Override
    public void write(Chunk<? extends String> chunk) {

        for (String item : chunk) {

            customService.customWrite(item);
        }
    }
}
```

두 방식은 결과적으로 비슷한 작업을 수행할 수 있습니다.

하지만 차이점이 있습니다.

| 구분 | ItemWriterAdapter | 직접 구현한 ItemWriter |
|---|---|---|
| 구현 코드 | 적음 | 별도 클래스 필요 |
| 메서드 호출 | Reflection 기반 | 직접 호출 |
| 메서드 이름 | 문자열로 설정 | 컴파일 시 확인 |
| 복잡한 변환 | 별도 처리 필요 | 직접 구현 가능 |
| Chunk 전체 처리 | 기본적으로 Item 단위 위임 | 자유롭게 구현 |
| 사용 목적 | 기존 서비스 단순 재사용 | 복잡한 Writer 로직 |

단순히 기존 서비스의 메서드를 호출하는 작업이라면 ItemWriterAdapter가 편리합니다.

반면 Chunk 전체를 대상으로 처리하거나 복잡한 변환과 검증이 필요하다면 ItemWriter를 직접 구현하는 것이 더 명확할 수 있습니다.

---

#### 12. Chunk 단위 처리가 필요하다면 기존 서비스의 API 구조를 검토해야 한다

ItemWriterAdapter는 Chunk에 포함된 Item을 하나씩 위임합니다.

하지만 기존 서비스에 다음과 같은 메서드가 있다고 가정하겠습니다.

```java
public void saveAll(List<Customer> customers) {

    // 여러 고객을 일괄 저장
}
```

이 메서드는 List를 전달받습니다.

그런데 ItemWriterAdapter는 Customer 하나씩 전달합니다.

따라서 ItemWriterAdapter를 연결하기만 해서는 Chunk 전체가 saveAll()에 전달되지 않습니다.

이러한 경우에는 ItemWriter를 직접 구현하여 Chunk를 List로 변환하고 서비스에 전달할 수 있습니다.

```java
@Component
public class CustomerBulkWriter
        implements ItemWriter<Customer> {

    private final CustomerService customerService;

    public CustomerBulkWriter(
            CustomerService customerService
    ) {
        this.customerService = customerService;
    }

    @Override
    public void write(Chunk<? extends Customer> chunk) {

        customerService.saveAll(
                new ArrayList<>(chunk.getItems())
        );
    }
}
```

필요한 import는 다음과 같습니다.

```java
import java.util.ArrayList;
```

이 경우 서비스 호출 횟수는 Item 개수가 아니라 Chunk 개수에 비례할 수 있습니다.

따라서 대량 데이터를 처리하는 서비스라면 Item 단위 위임과 Chunk 단위 위임 중 어떤 방식이 적합한지 검토해야 합니다.

---

### ItemWriterAdapter와 PropertyExtractingDelegatingItemWriter

Spring Batch는 ItemWriterAdapter 외에도 기존 서비스의 메서드에 위임하기 위한 구현체를 제공합니다.

대표적인 구현체가 `PropertyExtractingDelegatingItemWriter`입니다.

두 구현체는 비슷하지만 전달하는 인자의 형태가 다릅니다.

#### ItemWriterAdapter

ItemWriterAdapter는 Item 자체를 전달합니다.

예를 들어 다음과 같습니다.

```java
public void saveCustomer(Customer customer) {
    // ...
}
```

위임 과정은 다음과 같습니다.

```text
Customer 객체
    │
    ▼
saveCustomer(Customer)
```

#### PropertyExtractingDelegatingItemWriter

PropertyExtractingDelegatingItemWriter는 Item의 프로퍼티 값을 추출하여 메서드 인자로 전달합니다.

예를 들어 다음과 같은 메서드가 있다고 가정하겠습니다.

```java
public void saveCustomer(
        Long customerId,
        String customerName
) {
    // ...
}
```

이 경우 Item의 customerId와 customerName 프로퍼티를 추출하여 각각의 인자로 전달하는 구성을 사용할 수 있습니다.

```text
Customer 객체
    │
    ▼
프로퍼티 추출
    │
    ├── customerId
    └── customerName
    │
    ▼
saveCustomer(customerId, customerName)
```

두 구현체의 차이를 정리하면 다음과 같습니다.

| 구분 | ItemWriterAdapter | PropertyExtractingDelegatingItemWriter |
|---|---|---|
| 위임 방식 | Item 자체 전달 | Item 프로퍼티 추출 |
| 대상 메서드 | save(Customer) | save(id, name) |
| 활용 | 객체를 인자로 받는 서비스 | 여러 개의 개별 인자를 받는 서비스 |
| 공통점 | 기존 서비스 메서드 재사용 | 기존 서비스 메서드 재사용 |

기존 서비스의 메서드 시그니처에 따라 적절한 구현체를 선택할 수 있습니다.

---

### ItemWriterAdapter와 다른 ItemWriter 비교

지금까지 살펴본 주요 Writer를 비교하겠습니다.

| 구분 | JdbcBatchItemWriter | JpaItemWriter | ItemWriterAdapter |
|---|---|---|---|
| 주요 역할 | JDBC Batch 실행 | JPA Entity 저장 | 기존 서비스에 위임 |
| 데이터 처리 | SQL 기반 | Entity 기반 | 위임 대상에 따라 결정 |
| 주요 설정 | DataSource, SQL | EntityManagerFactory | targetObject, targetMethod |
| 기존 Service 재사용 | 직접적인 목적 아님 | 직접적인 목적 아님 | 주요 목적 |
| SQL 직접 작성 | 필요 | 일반적으로 불필요 | 서비스 구현에 따름 |
| 호출 단위 | Chunk 기반 Batch | Chunk의 Entity 처리 | Item별 서비스 호출 |
| 트랜잭션 | JDBC 트랜잭션 | JPA 트랜잭션 | 위임 대상과 Step 설정에 의존 |
| 주요 활용 | 대량 데이터 저장 | Entity 저장 | 레거시 서비스 연결 |

JdbcBatchItemWriter와 JpaItemWriter는 데이터를 저장하기 위한 구체적인 기술을 제공합니다.

반면 ItemWriterAdapter는 특정한 데이터 저장 기술을 제공하지 않습니다.

기존 서비스에 쓰기 작업을 위임하는 역할을 담당합니다.

따라서 위임 대상 서비스가 JDBC를 사용한다면 JDBC 기반 저장이 이루어질 수 있습니다.

JPA를 사용한다면 JPA 기반 저장이 이루어질 수 있습니다.

외부 API를 호출한다면 외부 API 요청이 수행될 수 있습니다.

이처럼 ItemWriterAdapter는 다양한 비즈니스 로직을 Spring Batch와 연결할 수 있습니다.

---

### 전체 구조

지금까지 살펴본 ItemWriterAdapter의 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ItemReader"]

    C --> D["Item 생성"]

    D --> E["Chunk"]

    E --> F["ItemWriterAdapter.write()"]

    F --> G["Chunk의 Item 순회"]

    G --> H["AbstractMethodInvokingDelegator"]

    H --> I["targetObject 확인"]

    I --> J["targetMethod 확인"]

    J --> K["Reflection 기반 호출"]

    K --> L["CustomService.customWrite(item)"]

    L --> M["기존 비즈니스 로직 실행"]

    M --> N{"다음 Item 존재?"}

    N -->|"예"| G

    N -->|"아니요"| O["write 완료"]

    O --> P["Chunk 트랜잭션 처리"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| ItemReader | 데이터를 하나씩 반환 |
| Chunk | 여러 Item을 하나의 처리 단위로 구성 |
| ItemWriterAdapter | 기존 서비스에 쓰기 작업 위임 |
| AbstractMethodInvokingDelegator | 동적 메서드 호출 공통 처리 |
| targetObject | 호출할 대상 객체 |
| targetMethod | 호출할 메서드 이름 |
| Reflection | 메서드 동적 호출 |
| CustomService | 실제 비즈니스 로직 수행 |
| TransactionManager | Chunk 트랜잭션 관리 |

ItemWriterAdapter의 핵심은 위임 구조입니다.

Spring Batch는 Chunk를 전달합니다.

ItemWriterAdapter는 Chunk에 포함된 Item을 하나씩 꺼냅니다.

AbstractMethodInvokingDelegator는 설정된 대상 객체와 메서드를 이용하여 실제 서비스 메서드를 호출합니다.

따라서 기존 서비스는 Spring Batch의 존재를 알 필요 없이 자신의 비즈니스 로직을 수행할 수 있습니다.

---

### 정리

Spring Batch의 `ItemWriterAdapter`는 기존 Service나 DAO의 메서드를 ItemWriter의 쓰기 작업으로 재사용할 수 있도록 제공하는 어댑터 구현체입니다.

ItemWriterAdapter는 ItemWriter 인터페이스를 구현하며 AbstractMethodInvokingDelegator를 상속합니다.

AbstractMethodInvokingDelegator는 Reflection 기반 메서드 호출 기능을 제공합니다.

따라서 ItemWriterAdapter에서는 다음 두 가지 설정이 핵심입니다.

```java
adapter.setTargetObject(customService);
```

호출할 대상 객체를 지정합니다.

```java
adapter.setTargetMethod("customWrite");
```

호출할 메서드 이름을 지정합니다.

Spring Batch가 ItemWriterAdapter의 write()를 호출하면 Chunk에 포함된 Item을 하나씩 순회합니다.

그리고 각 Item을 기존 서비스의 메서드에 전달합니다.

예를 들어 Chunk Size가 10이고 총 10개의 Item이 있다면 ItemWriterAdapter의 write()는 한 번 호출되지만, 기존 서비스의 메서드는 10번 호출됩니다.

따라서 ItemWriterAdapter는 Chunk 전체를 일괄 처리하는 구현체가 아니라 **Chunk의 Item을 하나씩 기존 서비스에 위임하는 구현체**라는 점을 기억해야 합니다.

이러한 구조는 기존 비즈니스 로직을 변경하지 않고 Spring Batch를 도입할 때 유용합니다.

특히 이미 운영 중인 Service나 DAO의 기능을 재사용할 수 있기 때문에 중복 구현을 줄이고 비즈니스 로직을 일관되게 유지할 수 있습니다.

하지만 다음과 같은 사항을 함께 고려해야 합니다.

- 기존 서비스의 메서드 시그니처
- Reflection 기반 메서드 호출
- Item별 서비스 호출 비용
- Chunk 트랜잭션과 서비스 트랜잭션의 관계
- 예외 발생 시 Retry와 Rollback
- 외부 API 호출의 멱등성
- 재시작 시 중복 처리
- 멀티스레드 환경에서의 스레드 안전성

특히 ItemWriterAdapter를 사용한다고 해서 기존 서비스의 여러 호출이 자동으로 JDBC Batch 처리로 변환되는 것은 아닙니다.

따라서 대량 데이터 저장이 필요한 경우에는 JdbcBatchItemWriter나 Chunk 단위의 커스텀 ItemWriter를 사용하는 방식과 비교하는 것이 좋습니다.

또한 기존 서비스가 외부 API를 호출한다면 데이터베이스 트랜잭션만으로는 중복 요청이나 부분 성공 문제를 해결할 수 없으므로 멱등성 설계가 필요합니다.

결국 ItemWriterAdapter를 사용할 때 가장 중요한 기준은 **기존 서비스의 재사용 가치와 Item 단위 위임에 따른 성능 및 트랜잭션 특성을 함께 고려하는 것**입니다.

#### 한 줄 요약

**ItemWriterAdapter는 Spring Batch의 Chunk에 포함된 Item을 하나씩 꺼내 Reflection 기반으로 기존 Service나 DAO의 메서드에 전달하는 ItemWriter 구현체로, 기존 비즈니스 로직을 변경하지 않고 배치에 재사용할 수 있지만 서비스 호출 비용·트랜잭션·멱등성·재시작 안정성을 함께 고려해야 합니다.**
