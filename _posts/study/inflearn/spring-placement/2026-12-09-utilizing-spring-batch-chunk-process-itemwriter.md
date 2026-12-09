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
