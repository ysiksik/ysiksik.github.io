---
layout: post
bigtitle: '스프링 배치'
subtitle: 9. 스프링 배치 청크 프로세스 활용 - ItemReader 
date: '2026-11-30 00:00:00 +0900'
categories:
- spring-placement
comments: true

---

# 9. 스프링 배치 청크 프로세스 활용 - ItemReader

# 9. 스프링 배치 청크 프로세스 활용 - ItemReader

* toc
{:toc}

---

## FlatFlieItemReader - 개념 및 API 소개


### Spring Batch FlatFileItemReader의 개념과 내부 구조 및 CSV 파일 처리 방법

Spring Batch는 데이터베이스뿐 아니라 CSV, TXT, XML, JSON 등 다양한 형식의 파일을 읽고 처리할 수 있도록 여러 ItemReader 구현체를 제공합니다.

그중 `FlatFileItemReader`는 CSV나 TXT처럼 일정한 규칙에 따라 데이터가 기록된 파일을 읽을 때 사용하는 대표적인 ItemReader입니다.

예를 들어 다음과 같은 CSV 파일이 있다고 가정하겠습니다.

```csv
name,age,year
user1,30,2001
user2,29,2002
user3,28,2003
```

CSV 파일은 하나의 행에 여러 데이터가 기록되어 있고, 각 데이터는 쉼표와 같은 구분자로 구분됩니다.

하지만 Spring Batch가 CSV 파일의 한 줄을 읽었다고 해서 해당 데이터가 자동으로 Java 객체로 변환되는 것은 아닙니다.

먼저 파일에서 한 줄의 문자열을 읽고, 구분자를 기준으로 데이터를 분리한 다음, 각각의 값을 Java 객체의 필드에 매핑하는 과정이 필요합니다.

FlatFileItemReader는 이러한 작업을 수행하기 위해 여러 구성 요소를 사용합니다.

대표적인 구성 요소는 다음과 같습니다.

- `Resource`: 읽어야 할 파일의 위치와 리소스를 표현합니다.
- `LineMapper`: 파일에서 읽은 한 줄의 문자열을 Java 객체로 변환합니다.
- `LineTokenizer`: 문자열을 구분자 또는 고정 길이를 기준으로 분리합니다.
- `FieldSet`: 분리된 필드 값을 보관하고 타입별 조회 기능을 제공합니다.
- `FieldSetMapper`: FieldSet의 데이터를 Java 객체에 매핑합니다.

이러한 구성 요소가 협력하여 하나의 문자열을 Java 객체로 변환합니다.

이번에는 FlatFileItemReader의 기본 개념부터 내부 아키텍처, 각 구성 요소의 역할, 데이터 변환 과정, 주요 설정 API, 실제 CSV 파일 처리 방법까지 자세히 살펴보겠습니다.

---

### FlatFileItemReader란?

#### 기본 개념

`FlatFileItemReader`는 일정한 규칙에 따라 작성된 텍스트 파일을 읽고, 각 레코드를 Java 객체로 변환하여 반환하는 ItemReader 구현체입니다.

여기서 Flat File은 일반적으로 행과 열로 표현할 수 있는 데이터를 담은 파일을 의미합니다.

대표적인 형식은 다음과 같습니다.

| 파일 형식 | 데이터 구분 방식 | 예시 |
|---|---|---|
| CSV | 쉼표 | `user1,30,2001` |
| TSV | 탭 | `user1\t30\t2001` |
| 구분자 기반 TXT | 특정 문자 | `user1\|30\|2001` |
| Fixed-Length | 고정된 문자 위치 | `USER010302001` |

FlatFileItemReader는 이러한 파일에서 데이터를 읽어 Java 객체로 변환할 수 있습니다.

예를 들어 CSV 파일의 다음 데이터를 읽는다고 가정하겠습니다.

```csv
user1,30,2001
```

이를 다음과 같은 Customer 객체로 변환할 수 있습니다.

```java
Customer customer = new Customer(
        "user1",
        30,
        "2001"
);
```

변환된 Customer 객체는 ItemReader의 `read()` 메서드를 통해 반환됩니다.

```text
CSV 파일
   │
   ▼
FlatFileItemReader
   │
   │ 한 줄 읽기
   ▼
"user1,30,2001"
   │
   │ 문자열 분석
   ▼
Customer(
    name = "user1",
    age = 30,
    year = "2001"
)
```

이렇게 변환된 객체는 Chunk에 저장되고 이후 ItemProcessor와 ItemWriter에서 처리됩니다.

#### 주요 특징

| 구분 | 설명 |
|---|---|
| 구현 인터페이스 | ItemReader |
| 상태 관리 | ItemStream 기반 |
| 데이터 소스 | CSV, TXT 등 텍스트 파일 |
| 처리 단위 | 논리적 레코드 한 건 |
| 기본 변환 구조 | LineMapper |
| 필수 구성 요소 | Resource, LineMapper |
| 구분자 기반 처리 | DelimitedLineTokenizer |
| 고정 길이 기반 처리 | FixedLengthTokenizer |
| 재시작 지원 | ExecutionContext에 읽기 위치 저장 가능 |
| 종료 조건 | 더 이상 데이터가 없으면 `null` 반환 |

FlatFileItemReader도 ItemReader의 구현체이므로 `read()`가 호출될 때마다 하나의 Item을 반환합니다.

다만 하나의 Item이 반드시 물리적인 파일 한 줄과 일치하는 것은 아닙니다.

일반적인 CSV 파일에서는 한 줄이 하나의 레코드이지만, 따옴표로 묶인 필드 내부에 줄바꿈이 포함된 경우에는 여러 물리적 줄이 하나의 논리적 레코드가 될 수 있습니다.

이러한 경우에는 RecordSeparatorPolicy 등을 이용하여 레코드의 경계를 처리할 수 있습니다.

---

### 왜 FlatFileItemReader를 사용하는가?

#### 1. 파일을 Java 객체로 변환하기 위해

일반적인 Java 프로그램에서 CSV 파일을 읽으려면 다음과 같은 작업이 필요합니다.

```java
BufferedReader reader = new BufferedReader(
        new FileReader("customers.csv")
);

String line;

while ((line = reader.readLine()) != null) {

    String[] values = line.split(",");

    String name = values[0];
    int age = Integer.parseInt(values[1]);
    String year = values[2];

    Customer customer = new Customer(
            name,
            age,
            year
    );
}
```

위 코드는 단순한 CSV 데이터를 읽는 데 사용할 수 있습니다.

하지만 실제 운영 환경에서는 더 많은 사항을 고려해야 합니다.

예를 들어 다음과 같은 문제가 발생할 수 있습니다.

- 파일이 존재하지 않는 경우
- CSV의 컬럼 개수가 일치하지 않는 경우
- 숫자 컬럼에 문자열이 들어 있는 경우
- 특정 행의 형식이 잘못된 경우
- 파일 인코딩이 예상과 다른 경우
- 배치 처리 중 장애가 발생한 경우
- 실패한 지점부터 다시 읽어야 하는 경우

이러한 기능을 직접 구현하면 코드가 복잡해질 수 있습니다.

FlatFileItemReader는 파일 읽기와 데이터 매핑을 위한 표준화된 구조를 제공하여 이러한 복잡성을 줄이는 데 도움이 됩니다.

#### 2. 데이터 형식과 비즈니스 로직을 분리하기 위해

CSV 파일의 형식은 외부 시스템에 의해 결정될 수 있습니다.

예를 들어 다음과 같은 데이터가 전달될 수 있습니다.

```csv
user1,30,2001
```

또 다른 시스템에서는 다음과 같은 형식으로 전달할 수 있습니다.

```text
user1|30|2001
```

두 파일은 구분자가 다르지만 실제 데이터의 의미는 같습니다.

FlatFileItemReader에서는 LineTokenizer를 변경하는 방식으로 이러한 차이에 대응할 수 있습니다.

```text
CSV 형식
    │
    ▼
DelimitedLineTokenizer(",")
    │
    ▼
Customer
```

```text
구분자 기반 TXT
    │
    ▼
DelimitedLineTokenizer("|")
    │
    ▼
Customer
```

따라서 파일 형식이 변경되어도 이후의 ItemProcessor와 ItemWriter는 동일한 객체를 전달받도록 구성할 수 있습니다.

#### 3. Chunk 기반 처리와 연결하기 위해

FlatFileItemReader는 Spring Batch의 Chunk 처리 구조와 함께 사용할 수 있습니다.

예를 들어 파일에 10건의 데이터가 있고 Chunk Size를 5로 설정했다고 가정하겠습니다.

```text
customers.csv

10건의 데이터
      │
      ▼
FlatFileItemReader
      │
      ├── Customer 1
      ├── Customer 2
      ├── Customer 3
      ├── Customer 4
      └── Customer 5
      │
      ▼
Input Chunk 1
      │
      ▼
ItemWriter
      │
      ▼
COMMIT
```

이후 나머지 5건도 같은 방식으로 처리합니다.

이러한 구조를 활용하면 파일의 데이터를 일정한 단위로 처리하고, 트랜잭션과 실행 상태를 관리할 수 있습니다.

---

### FlatFileItemReader의 내부 아키텍처

FlatFileItemReader를 이해하려면 먼저 내부 구성 요소의 관계를 알아야 합니다.

#### 전체 구조

```mermaid
flowchart TD
    A["CSV / TXT 파일"] --> B["Resource"]
    B --> C["FlatFileItemReader"]

    C --> D["한 줄 읽기"]
    D --> E["LineMapper"]

    E --> F["LineTokenizer"]
    F --> G["FieldSet"]

    G --> H["FieldSetMapper"]
    H --> I["Java 객체"]

    I --> J["FlatFileItemReader.read()"]
    J --> K["Chunk Processing"]
```

실제 처리 순서는 다음과 같습니다.

1. FlatFileItemReader가 Resource에 지정된 파일을 엽니다.
2. 파일에서 하나의 논리적 레코드를 문자열로 읽습니다.
3. 읽은 문자열을 LineMapper에 전달합니다.
4. LineMapper가 LineTokenizer를 호출합니다.
5. LineTokenizer가 문자열을 토큰화하여 FieldSet을 반환합니다.
6. LineMapper가 FieldSet을 FieldSetMapper에 전달합니다.
7. FieldSetMapper가 Java 객체를 생성합니다.
8. 생성한 객체가 FlatFileItemReader로 반환됩니다.
9. FlatFileItemReader가 해당 객체를 하나의 Item으로 반환합니다.

여기서 핵심은 **LineMapper가 LineTokenizer와 FieldSetMapper를 순서대로 호출한다는 것**입니다.

두 구성 요소는 서로 직접 호출하는 관계가 아닙니다.

LineMapper가 전체 변환 과정을 조정합니다.

---

### Resource의 개념과 역할

`Resource`는 Spring Framework에서 파일이나 클래스패스 리소스 등 다양한 리소스에 접근하기 위해 제공하는 인터페이스입니다.

FlatFileItemReader는 Resource를 통해 읽어야 할 파일의 위치를 지정합니다.

대표적으로 다음 두 가지 구현체를 사용할 수 있습니다.

#### 1. ClassPathResource

ClassPathResource는 클래스패스에 포함된 파일을 읽을 때 사용합니다.

예를 들어 프로젝트 구조가 다음과 같다고 가정하겠습니다.

```text
src
 └── main
     └── resources
         └── customers.csv
```

이 경우 다음과 같이 파일을 지정할 수 있습니다.

```java
Resource resource = new ClassPathResource(
        "customers.csv"
);
```

Spring Boot 애플리케이션에서는 `src/main/resources`에 있는 파일이 빌드 과정에서 클래스패스 리소스로 포함됩니다.

따라서 실행 환경에서도 해당 리소스를 읽을 수 있습니다.

다만 클래스패스 리소스는 애플리케이션 JAR 내부에 포함될 수 있으므로, 일반적인 파일 시스템 경로로 취급하거나 쓰기 가능한 파일이라고 가정해서는 안 됩니다.

#### 2. FileSystemResource

FileSystemResource는 실제 파일 시스템에 존재하는 파일을 지정할 때 사용합니다.

```java
Resource resource = new FileSystemResource(
        "/data/batch/customers.csv"
);
```

이 방식은 외부 시스템에서 전달받은 파일이나 운영 서버의 특정 디렉터리에 저장된 파일을 처리할 때 유용합니다.

예를 들어 다음과 같은 디렉터리 구조를 사용할 수 있습니다.

```text
/data/batch/
    │
    ├── incoming/
    │   └── customers.csv
    │
    ├── processing/
    │
    └── completed/
```

외부 시스템에서 수신한 파일을 `incoming` 디렉터리에 저장하고, 배치 작업에서 해당 파일을 읽도록 구성할 수 있습니다.

#### Resource 구현체 비교

| 구분 | ClassPathResource | FileSystemResource |
|---|---|---|
| 파일 위치 | 클래스패스 | 실제 파일 시스템 |
| 주요 용도 | 정적 파일, 테스트 데이터 | 운영 데이터, 외부 수신 파일 |
| JAR 내부 리소스 | 지원 | 직접적인 파일 경로 접근과 다름 |
| 파일 변경 | 배포에 종속 | 외부에서 교체 가능 |
| 대표 사용 사례 | 개발 및 테스트 | 실무 배치 파일 처리 |

운영 환경에서 외부 시스템이 전달하는 파일을 처리한다면 FileSystemResource가 적합한 경우가 많습니다.

반면 애플리케이션에 포함된 고정된 데이터를 읽는 경우에는 ClassPathResource를 사용할 수 있습니다.

---

### LineMapper의 개념과 역할

`LineMapper`는 파일에서 읽은 하나의 문자열을 Java 객체로 변환하는 인터페이스입니다.

FlatFileItemReader의 핵심적인 구성 요소입니다.

#### LineMapper 인터페이스

```java
public interface LineMapper<T> {

    T mapLine(
            String line,
            int lineNumber
    ) throws Exception;
}
```

`mapLine()`은 두 가지 값을 전달받습니다.

| 매개변수 | 의미 |
|---|---|
| `line` | 파일에서 읽은 문자열 |
| `lineNumber` | 현재 레코드의 파일 내 위치를 나타내는 번호 |

예를 들어 다음과 같은 값이 전달될 수 있습니다.

```java
line = "user1,30,2001";

lineNumber = 2;
```

이 문자열을 Customer 객체로 변환하는 것이 LineMapper의 역할입니다.

#### LineMapper를 직접 구현한다면?

단순한 형식의 파일이라면 다음과 같이 직접 구현할 수 있습니다.

```java
public class CustomerLineMapper
        implements LineMapper<Customer> {

    @Override
    public Customer mapLine(
            String line,
            int lineNumber
    ) {

        String[] values = line.split(",");

        return new Customer(
                values[0],
                Integer.parseInt(values[1]),
                values[2]
        );
    }
}
```

이 방식은 간단하지만 여러 한계가 있습니다.

예를 들어 다음과 같은 CSV 데이터가 있다면 문제가 발생할 수 있습니다.

```csv
"Kim, Minsoo",30,2001
```

단순히 `split(",")`을 사용하면 따옴표 내부의 쉼표까지 구분자로 인식할 수 있습니다.

따라서 실제 CSV 형식을 처리할 때는 파일의 인용부호와 구분자 규칙을 이해하는 Tokenizer를 사용하는 것이 적절합니다.

Spring Batch는 이러한 처리를 위한 기본 구현체를 제공합니다.

바로 `DefaultLineMapper`입니다.

---

### DefaultLineMapper의 내부 구조

`DefaultLineMapper`는 LineMapper의 기본 구현체입니다.

내부적으로 다음 두 가지 구성 요소를 사용합니다.

```java
LineTokenizer tokenizer;

FieldSetMapper<T> fieldSetMapper;
```

두 구성 요소는 서로 다른 역할을 담당합니다.

LineTokenizer는 문자열을 필드별로 분리합니다.

FieldSetMapper는 분리된 필드 값을 Java 객체로 변환합니다.

#### DefaultLineMapper의 핵심 구현

핵심적인 처리 구조는 다음과 같습니다.

```java
public T mapLine(
        String line,
        int lineNumber
) throws Exception {

    return fieldSetMapper.mapFieldSet(
            tokenizer.tokenize(line)
    );
}
```

이 코드는 매우 중요합니다.

한 줄의 문자열을 Java 객체로 변환하는 전체 과정이 포함되어 있기 때문입니다.

먼저 다음 코드가 실행됩니다.

```java
tokenizer.tokenize(line);
```

LineTokenizer가 문자열을 분리하여 FieldSet을 생성합니다.

이후 다음 코드가 실행됩니다.

```java
fieldSetMapper.mapFieldSet(fieldSet);
```

FieldSetMapper는 FieldSet을 이용하여 Java 객체를 생성합니다.

따라서 실제 호출 순서는 다음과 같습니다.

```text
DefaultLineMapper.mapLine()
          │
          ▼
LineTokenizer.tokenize()
          │
          ▼
FieldSet 생성
          │
          ▼
FieldSetMapper.mapFieldSet()
          │
          ▼
Java 객체 반환
```

이러한 구조는 변환 책임을 분리하기 위한 설계입니다.

파일의 구분 방식이 변경되면 LineTokenizer를 교체할 수 있습니다.

반면 Java 객체의 구조가 변경되면 FieldSetMapper를 수정할 수 있습니다.

---

### LineTokenizer의 개념과 역할

LineTokenizer는 하나의 문자열을 일정한 규칙에 따라 분리하여 FieldSet으로 변환하는 인터페이스입니다.

#### LineTokenizer 인터페이스

```java
public interface LineTokenizer {

    FieldSet tokenize(String line);
}
```

예를 들어 다음 문자열이 있다고 가정하겠습니다.

```text
user1,30,2001
```

쉼표를 기준으로 문자열을 분리하면 다음과 같은 데이터가 만들어집니다.

```text
["user1", "30", "2001"]
```

LineTokenizer는 이러한 토큰들을 FieldSet에 담아 반환합니다.

#### 주요 구현체

| 구현체 | 역할 |
|---|---|
| DelimitedLineTokenizer | 특정 구분자를 기준으로 필드 분리 |
| FixedLengthTokenizer | 고정된 문자 위치를 기준으로 필드 분리 |
| PatternMatchingCompositeLineTokenizer | 레코드 패턴에 따라 다른 Tokenizer 선택 |

이 중 대표적인 두 가지 구현체를 살펴보겠습니다.

---

### DelimitedLineTokenizer

`DelimitedLineTokenizer`는 구분자를 기준으로 문자열을 분리하는 구현체입니다.

CSV나 구분자 기반 TXT 파일을 처리할 때 사용합니다.

#### CSV 데이터 예제

```csv
user1,30,2001
```

이 문자열을 쉼표를 기준으로 분리하면 다음과 같습니다.

```text
원본 문자열

"user1,30,2001"

       ↓

DelimitedLineTokenizer

       ↓

FieldSet

[0] = "user1"
[1] = "30"
[2] = "2001"
```

#### DelimitedLineTokenizer 설정

```java
DelimitedLineTokenizer tokenizer =
        new DelimitedLineTokenizer();

tokenizer.setDelimiter(",");

tokenizer.setNames(
        "name",
        "age",
        "year"
);
```

`setDelimiter()`는 필드를 분리할 구분자를 지정합니다.

```java
tokenizer.setDelimiter(",");
```

`setNames()`는 분리된 필드에 이름을 부여합니다.

```java
tokenizer.setNames(
        "name",
        "age",
        "year"
);
```

이렇게 이름을 지정하면 FieldSet에서 인덱스뿐 아니라 필드명으로 값을 조회할 수 있습니다.

```java
fieldSet.readString("name");

fieldSet.readInt("age");

fieldSet.readString("year");
```

이 방식은 인덱스를 직접 사용하는 것보다 필드의 의미가 명확합니다.

#### 구분자가 다른 경우

예를 들어 파일이 다음과 같은 형식이라면 다음과 같이 설정할 수 있습니다.

```text
user1|30|2001
```

```java
tokenizer.setDelimiter("|");
```

세미콜론으로 구분된 파일이라면 다음과 같이 설정합니다.

```java
tokenizer.setDelimiter(";");
```

이렇게 구분자를 변경하는 것만으로 다양한 형식의 데이터를 처리할 수 있습니다.

---

### FixedLengthTokenizer

`FixedLengthTokenizer`는 문자열의 각 필드가 고정된 위치에 존재할 때 사용하는 구현체입니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
0000A100002016
```

이 데이터는 다음과 같이 구성되어 있습니다.

| 필드 | 길이 | 값 |
|---|---:|---|
| 상품 코드 | 5자 | 0000A |
| 가격 | 5자 | 10000 |
| 연도 | 4자 | 2016 |

각 필드의 위치가 고정되어 있기 때문에 구분자 없이도 데이터를 분리할 수 있습니다.

#### FixedLengthTokenizer 설정

```java
FixedLengthTokenizer tokenizer =
        new FixedLengthTokenizer();

tokenizer.setColumns(
        new Range(1, 5),
        new Range(6, 10),
        new Range(11, 14)
);

tokenizer.setNames(
        "productCode",
        "price",
        "year"
);
```

여기서 Range는 각 필드의 위치를 지정합니다.

Spring Batch의 Range는 1부터 시작하는 위치를 사용합니다.

따라서 `new Range(1, 5)`는 첫 번째 문자부터 다섯 번째 문자까지를 의미합니다.

#### 처리 결과

```text
원본

0000A100002016

        ↓

FixedLengthTokenizer

        ↓

FieldSet

productCode = "0000A"
price       = "10000"
year        = "2016"
```

이러한 방식은 고정 길이 전문이나 레거시 시스템의 파일 인터페이스에서 유용합니다.

---

### FieldSet의 개념과 역할

`FieldSet`은 LineTokenizer가 분리한 필드 값을 저장하고, 각 값을 원하는 타입으로 조회할 수 있도록 제공하는 인터페이스입니다.

JDBC에서 사용하는 ResultSet과 유사한 역할을 합니다.

#### FieldSet의 내부 개념

다음 문자열을 생각해 보겠습니다.

```text
user1,30,2001
```

LineTokenizer가 문자열을 분리하면 다음과 같은 값이 생성됩니다.

```text
[0] = "user1"
[1] = "30"
[2] = "2001"
```

FieldSet은 이러한 값을 보관합니다.

이후 각 값을 다음과 같이 조회할 수 있습니다.

```java
String name = fieldSet.readString(0);

int age = fieldSet.readInt(1);

String year = fieldSet.readString(2);
```

결과는 다음과 같습니다.

```text
name = "user1"
age  = 30
year = "2001"
```

#### 인덱스 기반 조회

```java
fieldSet.readString(0);
fieldSet.readInt(1);
fieldSet.readString(2);
```

인덱스 기반 조회는 단순하지만 컬럼 순서가 변경되면 잘못된 데이터를 참조할 수 있습니다.

#### 필드명 기반 조회

Tokenizer에 필드명을 지정했다면 다음과 같이 사용할 수 있습니다.

```java
fieldSet.readString("name");
fieldSet.readInt("age");
fieldSet.readString("year");
```

필드명을 사용하는 방식은 코드의 의미가 더 명확합니다.

또한 필드 순서가 변경되더라도 Tokenizer에서 이름을 올바르게 설정하면 FieldSetMapper의 코드를 수정하지 않고 사용할 수 있는 경우가 있습니다.

#### FieldSet의 주요 메서드

| 메서드 | 역할 |
|---|---|
| `readString()` | 문자열 조회 |
| `readInt()` | 정수 조회 |
| `readLong()` | Long 조회 |
| `readDouble()` | Double 조회 |
| `readBigDecimal()` | BigDecimal 조회 |
| `readDate()` | 날짜 조회 |
| `readBoolean()` | Boolean 조회 |

FieldSet은 단순히 문자열을 저장하는 것뿐 아니라 기본적인 타입 변환 기능도 제공합니다.

예를 들어 다음 코드를 실행한다고 가정하겠습니다.

```java
int age = fieldSet.readInt("age");
```

`age`에 저장된 문자열이 `"30"`이라면 정수 30으로 변환할 수 있습니다.

반면 해당 값이 `"ABC"`라면 정수 변환 과정에서 예외가 발생할 수 있습니다.

이러한 특성은 데이터 형식 검증과 오류 처리에서 중요한 의미를 가집니다.

---

### FieldSetMapper의 개념과 역할

`FieldSetMapper`는 FieldSet에 저장된 데이터를 Java 객체로 변환하는 인터페이스입니다.

JDBC의 RowMapper와 유사한 역할을 합니다.

#### FieldSetMapper 인터페이스

```java
public interface FieldSetMapper<T> {

    T mapFieldSet(FieldSet fieldSet)
            throws BindException;
}
```

FieldSetMapper는 FieldSet을 전달받아 원하는 타입의 객체를 반환합니다.

예를 들어 Customer 객체를 생성할 수 있습니다.

```java
public class CustomerFieldSetMapper
        implements FieldSetMapper<Customer> {

    @Override
    public Customer mapFieldSet(
            FieldSet fieldSet
    ) {

        return new Customer(
                fieldSet.readString("name"),
                fieldSet.readInt("age"),
                fieldSet.readString("year")
        );
    }
}
```

위 코드는 세 개의 필드를 Customer 객체에 매핑합니다.

```text
FieldSet

name = "user1"
age  = "30"
year = "2001"

       ↓

CustomerFieldSetMapper

       ↓

Customer(
    name = "user1",
    age = 30,
    year = "2001"
)
```

이렇게 생성한 객체는 DefaultLineMapper를 통해 FlatFileItemReader에 반환됩니다.

#### JDBC RowMapper와의 비교

| 구분 | FieldSetMapper | RowMapper |
|---|---|---|
| 사용 대상 | 파일 데이터 | JDBC ResultSet |
| 입력 객체 | FieldSet | ResultSet |
| 주요 역할 | 파일 필드를 Java 객체로 변환 | DB Row를 Java 객체로 변환 |
| 값 조회 | `readString()`, `readInt()` | `getString()`, `getInt()` |
| 반환 결과 | Java 객체 | Java 객체 |

두 인터페이스는 입력 데이터의 표현 방식이 다르지만, 원본 데이터를 도메인 객체로 변환한다는 공통점을 가집니다.

---

### BeanWrapperFieldSetMapper

Spring Batch는 FieldSetMapper를 직접 구현하지 않아도 필드명과 JavaBean의 속성을 매핑할 수 있는 구현체를 제공합니다.

바로 `BeanWrapperFieldSetMapper`입니다.

#### 기본 개념

BeanWrapperFieldSetMapper는 FieldSet의 필드명과 Java 객체의 속성명을 비교하여 자동으로 데이터를 매핑합니다.

예를 들어 다음과 같은 CSV 데이터가 있다고 가정하겠습니다.

```csv
name,age,year
user1,30,2001
```

다음과 같은 JavaBean 객체가 있다면 필드명을 기준으로 값을 설정할 수 있습니다.

```java
public class CustomerBean {

    private String name;
    private int age;
    private String year;

    public CustomerBean() {
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public int getAge() {
        return age;
    }

    public void setAge(int age) {
        this.age = age;
    }

    public String getYear() {
        return year;
    }

    public void setYear(String year) {
        this.year = year;
    }
}
```

BeanWrapperFieldSetMapper는 JavaBean의 Setter를 이용하여 값을 설정할 수 있습니다.

```java
BeanWrapperFieldSetMapper<CustomerBean> mapper =
        new BeanWrapperFieldSetMapper<>();

mapper.setTargetType(CustomerBean.class);
```

이 방식을 사용하면 필드마다 직접 다음 코드를 작성할 필요가 줄어듭니다.

```java
customer.setName(fieldSet.readString("name"));
customer.setAge(fieldSet.readInt("age"));
customer.setYear(fieldSet.readString("year"));
```

다만 자동 매핑을 사용하려면 필드명과 객체의 속성명이 적절하게 대응해야 합니다.

또한 일반적인 JavaBean 매핑 방식은 생성자와 Setter를 사용하는 구조이므로, 불변 Record 객체처럼 Setter가 없는 타입은 별도의 매핑 전략을 사용하는 것이 더 명확합니다.

복잡한 검증이나 데이터 변환이 필요한 경우에는 FieldSetMapper를 직접 구현하는 방식이 적합합니다.

---

### FlatFileItemReader의 전체 실행 과정

지금까지 살펴본 구성 요소들이 실제로 어떤 순서로 호출되는지 정리하겠습니다.

#### CSV 데이터

```csv
name,age,year
user1,30,2001
```

#### 전체 호출 흐름

```mermaid
sequenceDiagram
    participant Step
    participant Reader as FlatFileItemReader
    participant Resource
    participant LM as DefaultLineMapper
    participant LT as DelimitedLineTokenizer
    participant FS as FieldSet
    participant FM as CustomerFieldSetMapper

    Step->>Reader: read()
    Reader->>Resource: 파일에서 한 줄 읽기
    Resource-->>Reader: "user1,30,2001"

    Reader->>LM: mapLine(line, lineNumber)

    LM->>LT: tokenize(line)
    LT->>LT: 구분자를 기준으로 문자열 분리
    LT-->>LM: FieldSet

    LM->>FM: mapFieldSet(fieldSet)

    FM->>FS: readString("name")
    FM->>FS: readInt("age")
    FM->>FS: readString("year")

    FM-->>LM: Customer 객체
    LM-->>Reader: Customer 객체

    Reader-->>Step: Customer Item
```

이 과정에서 주목해야 할 부분은 다음과 같습니다.

첫 번째로 FlatFileItemReader는 파일에서 한 줄을 읽습니다.

두 번째로 DefaultLineMapper가 문자열을 전달받습니다.

세 번째로 DefaultLineMapper는 LineTokenizer를 호출하여 FieldSet을 생성합니다.

네 번째로 FieldSetMapper가 FieldSet을 Java 객체로 변환합니다.

마지막으로 FlatFileItemReader가 생성된 객체를 반환합니다.

따라서 **FlatFileItemReader는 파일 읽기를 담당하고, 실제 문자열의 분석과 객체 변환은 LineMapper와 그 하위 구성 요소가 담당합니다.**

---

### FlatFileItemReader의 주요 설정 API

FlatFileItemReader를 구성할 때 사용하는 대표적인 설정을 살펴보겠습니다.

| 설정 | 역할 |
|---|---|
| `name()` | Reader 이름 설정 |
| `resource()` | 읽을 파일 지정 |
| `encoding()` | 파일 인코딩 지정 |
| `linesToSkip()` | 파일 상단에서 건너뛸 줄 수 지정 |
| `skippedLinesCallback()` | 초기 건너뛴 줄에 대한 콜백 |
| `addComment()` | 주석으로 처리할 줄의 접두어 지정 |
| `delimited()` | 구분자 기반 Tokenizer 설정 |
| `fixedLength()` | 고정 길이 Tokenizer 설정 |
| `names()` | 필드명 지정 |
| `targetType()` | 자동 매핑할 대상 타입 지정 |
| `fieldSetMapper()` | 직접 구현한 FieldSetMapper 설정 |
| `lineTokenizer()` | 직접 구성한 LineTokenizer 설정 |
| `lineMapper()` | 직접 구성한 LineMapper 설정 |
| `strict()` | 파일 리소스의 존재 여부 검사 정책 |
| `saveState()` | ExecutionContext에 읽기 상태 저장 여부 |

각 설정의 특징을 살펴보겠습니다.

#### name()

```java
.name("customerReader")
```

Reader의 이름을 지정합니다.

이 이름은 ExecutionContext에 상태를 저장할 때 키를 구분하는 데 활용됩니다.

예를 들어 다음과 같은 상태 키를 관리할 수 있습니다.

```text
customerReader.read.count
```

Spring Batch 6.1에서는 상태 저장을 사용하는 Builder에서 이름을 명시적으로 지정하지 않아도 기본 이름을 사용할 수 있도록 개선되었습니다.

하지만 동일한 Step에서 여러 Reader를 사용하는 경우에는 상태 키가 충돌하지 않도록 고유한 이름을 지정하는 것이 좋습니다.

#### resource()

```java
.resource(
        new ClassPathResource("customers.csv")
)
```

읽어야 할 파일을 지정합니다.

#### encoding()

```java
.encoding("UTF-8")
```

파일을 읽을 때 사용할 문자 인코딩을 지정합니다.

운영 환경에서 외부 파일을 수신할 때는 파일을 생성한 시스템과 동일한 인코딩을 사용하는 것이 중요합니다.

#### linesToSkip()

```java
.linesToSkip(1)
```

파일 상단에서 건너뛸 줄 수를 지정합니다.

예를 들어 다음과 같은 CSV 파일이라면 첫 번째 줄은 컬럼명입니다.

```csv
name,age,year
user1,30,2001
user2,29,2002
```

`linesToSkip(1)`을 설정하면 첫 번째 헤더 줄을 건너뛰고 실제 데이터부터 읽습니다.

#### addComment()

```java
.addComment("#")
```

특정 접두어로 시작하는 줄을 주석으로 처리할 수 있습니다.

예를 들어 다음과 같은 파일이 있다고 가정하겠습니다.

```text
# 고객 데이터
user1,30,2001
user2,29,2002
```

`#`로 시작하는 줄을 주석으로 처리하도록 설정하면 해당 줄은 일반 데이터로 매핑되지 않습니다.

이 기능은 파일 상단의 헤더를 일정 개수 건너뛰는 `linesToSkip()`과 목적이 다릅니다.

#### skippedLinesCallback()

```java
.skippedLinesCallback(line -> {
    System.out.println("SKIPPED HEADER: " + line);
})
```

파일 상단에서 건너뛴 줄의 내용을 확인할 수 있습니다.

예를 들어 `linesToSkip(1)`로 헤더를 건너뛴다면 해당 헤더 문자열을 전달받을 수 있습니다.

이 기능은 파일 헤더를 검사하거나 외부 파일의 메타데이터를 확인하는 데 활용할 수 있습니다.

#### saveState()

```java
.saveState(true)
```

Reader가 현재 읽기 상태를 ExecutionContext에 저장할지 지정합니다.

일반적으로 재시작 가능한 배치 작업에서는 상태 저장 기능을 활성화하는 것이 좋습니다.

다만 입력 파일이 변경되었다면 이전 읽기 위치를 그대로 복원하는 것이 안전하지 않을 수 있습니다.

따라서 파일의 변경 가능성도 함께 고려해야 합니다.

---

### strict 설정의 정확한 의미

FlatFileItemReader를 사용할 때 특히 주의해야 할 설정이 있습니다.

바로 `strict`입니다.

Spring Batch에는 서로 다른 목적을 가진 두 가지 strict 설정이 존재합니다.

#### 1. FlatFileItemReader의 strict

```java
reader.setStrict(true);
```

FlatFileItemReader의 strict는 **입력 파일 리소스가 존재하는지 검사하는 설정**입니다.

기본값은 true입니다.

예를 들어 지정한 파일이 존재하지 않는다면 strict가 true일 때 예외가 발생할 수 있습니다.

```text
customers.csv 없음
        │
        ▼
FlatFileItemReader.open()
        │
        ▼
파일 존재 여부 검사
        │
        ▼
예외 발생
```

반면 false로 설정하면 파일이 없는 상황을 허용하고 읽을 데이터가 없는 것으로 처리할 수 있습니다.

```java
reader.setStrict(false);
```

하지만 이 설정이 잘못된 CSV 형식을 자동으로 무시하거나 모든 파싱 예외를 방지하는 것은 아닙니다.

#### 2. LineTokenizer의 strict

LineTokenizer에도 strict 설정이 존재합니다.

```java
tokenizer.setStrict(true);
```

이 설정은 필드 개수나 고정 길이와 같은 토큰화 규칙을 엄격하게 검사할지 결정합니다.

예를 들어 세 개의 컬럼을 예상하는 CSV가 있다고 가정하겠습니다.

```csv
name,age,year
```

그런데 실제 데이터가 다음과 같다면 문제가 발생할 수 있습니다.

```csv
user1,30
```

세 개의 컬럼을 예상하지만 두 개의 값만 존재하기 때문입니다.

이러한 경우 strict 설정에 따라 토큰 개수 불일치 예외가 발생할 수 있습니다.

#### 두 strict 설정 비교

| 구분 | FlatFileItemReader.strict | LineTokenizer.strict |
|---|---|---|
| 적용 대상 | 파일 리소스 | 데이터 형식 |
| 주요 검사 | 파일 존재 및 읽기 가능 여부 | 토큰 개수 또는 길이 |
| 기본값 | true | true |
| false 설정 시 | 리소스 부재 허용 | 일부 토큰 형식 검증 완화 |
| 모든 파싱 오류 방지 | 아니요 | 아니요 |

특히 `LineTokenizer.strict(false)`를 설정하더라도 `FieldSet.readInt()`와 같은 타입 변환에서 예외가 발생할 수 있습니다.

따라서 strict를 false로 설정하는 것이 모든 잘못된 데이터를 자동으로 건너뛴다는 의미는 아닙니다.

---

### 예제: CSV 파일을 Customer 객체로 변환하기

이번에는 FlatFileItemReader를 이용하여 실제 CSV 파일을 읽고 Customer 객체로 변환하는 예제를 살펴보겠습니다.

예제는 Spring Batch 6.1 기준으로 작성합니다.

#### 요구사항

다음과 같은 작업을 구현하겠습니다.

1. CSV 파일에 Customer 데이터 10건을 저장합니다.
2. FlatFileItemReader를 이용하여 파일을 읽습니다.
3. DelimitedLineTokenizer로 각 줄의 값을 분리합니다.
4. FieldSetMapper로 Customer 객체를 생성합니다.
5. Chunk Size를 5로 설정합니다.
6. ItemWriter에서 Customer 객체를 출력합니다.

#### 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── Customer.java
     │       ├── CustomerFieldSetMapper.java
     │       └── CustomerBatchConfig.java
     │
     └── resources
         └── customers.csv
```

---

#### 1. CSV 파일 생성

`src/main/resources/customers.csv` 파일을 생성합니다.

```csv
name,age,year
user1,30,2001
user2,29,2002
user3,28,2003
user4,27,2004
user5,26,2005
user6,25,2006
user7,24,2007
user8,23,2008
user9,22,2009
user10,21,2010
```

파일에는 헤더를 제외하고 총 10건의 데이터가 존재합니다.

각 필드는 쉼표를 기준으로 구분됩니다.

#### 2. Customer 객체 생성

CSV 데이터를 매핑할 Customer 객체를 생성합니다.

```java
package com.example.batch;

public record Customer(
        String name,
        int age,
        String year
) {
}
```

예제에서는 Java Record를 사용했습니다.

Record는 불변 데이터를 표현하기에 적합하며, 생성자를 통해 값을 전달할 수 있습니다.

따라서 FieldSetMapper에서 새로운 Customer 객체를 생성하여 반환하도록 구성하겠습니다.

---

#### 3. CustomerFieldSetMapper 구현

이번에는 FieldSetMapper를 직접 구현하겠습니다.

```java
package com.example.batch;

import org.springframework.batch.infrastructure.item.file.mapping.FieldSetMapper;
import org.springframework.batch.infrastructure.item.file.transform.FieldSet;

public class CustomerFieldSetMapper
        implements FieldSetMapper<Customer> {

    @Override
    public Customer mapFieldSet(FieldSet fieldSet) {

        String name = fieldSet.readString("name");

        int age = fieldSet.readInt("age");

        String year = fieldSet.readString("year");

        return new Customer(
                name,
                age,
                year
        );
    }
}
```

이 클래스는 FieldSet을 전달받아 Customer 객체를 생성합니다.

주요 코드를 살펴보겠습니다.

```java
String name = fieldSet.readString("name");
```

name 필드의 문자열을 조회합니다.

```java
int age = fieldSet.readInt("age");
```

age 필드의 값을 정수로 변환합니다.

```java
String year = fieldSet.readString("year");
```

year 필드의 문자열을 조회합니다.

마지막으로 Customer 객체를 생성합니다.

```java
return new Customer(
        name,
        age,
        year
);
```

이렇게 생성한 객체는 DefaultLineMapper로 반환됩니다.

---

#### 4. DefaultLineMapper 구성

이번에는 LineTokenizer와 FieldSetMapper를 연결하는 DefaultLineMapper를 생성하겠습니다.

```java
DelimitedLineTokenizer tokenizer =
        new DelimitedLineTokenizer();

tokenizer.setDelimiter(",");

tokenizer.setNames(
        "name",
        "age",
        "year"
);

DefaultLineMapper<Customer> lineMapper =
        new DefaultLineMapper<>();

lineMapper.setLineTokenizer(tokenizer);

lineMapper.setFieldSetMapper(
        new CustomerFieldSetMapper()
);

lineMapper.afterPropertiesSet();
```

여기서 각 구성 요소의 역할은 다음과 같습니다.

DelimitedLineTokenizer는 쉼표를 기준으로 문자열을 분리합니다.

DefaultLineMapper는 Tokenizer와 FieldSetMapper를 연결합니다.

CustomerFieldSetMapper는 FieldSet을 Customer 객체로 변환합니다.

결과적으로 다음과 같은 흐름이 완성됩니다.

```text
"user1,30,2001"
        │
        ▼
DelimitedLineTokenizer
        │
        ▼
FieldSet
        │
        ▼
CustomerFieldSetMapper
        │
        ▼
Customer(
    name = "user1",
    age = 30,
    year = "2001"
)
```

---

#### 5. FlatFileItemReader 생성

Spring Batch 6.1에서는 Resource와 LineMapper를 생성자로 전달하여 FlatFileItemReader를 구성할 수 있습니다.

```java
FlatFileItemReader<Customer> reader =
        new FlatFileItemReader<>(
                new ClassPathResource("customers.csv"),
                lineMapper
        );

reader.setName("customerReader");

reader.setLinesToSkip(1);

reader.setEncoding("UTF-8");

reader.setSaveState(true);
```

여기서 `setLinesToSkip(1)`은 CSV 파일의 헤더를 건너뛰기 위한 설정입니다.

`setName()`은 상태 저장 시 사용하는 Reader의 이름을 지정합니다.

`setSaveState(true)`는 재시작을 위한 읽기 상태 저장을 활성화합니다.

---

#### 6. 전체 Job 및 Step 설정

지금까지 작성한 코드를 하나의 Spring Batch 설정으로 구성하겠습니다.

```java
package com.example.batch;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.infrastructure.item.ItemWriter;
import org.springframework.batch.infrastructure.item.file.FlatFileItemReader;
import org.springframework.batch.infrastructure.item.file.mapping.DefaultLineMapper;
import org.springframework.batch.infrastructure.item.file.transform.DelimitedLineTokenizer;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder("customerJob", jobRepository)
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            FlatFileItemReader<Customer> customerReader,
            ItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder("customerStep", jobRepository)
                .<Customer, Customer>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public FlatFileItemReader<Customer> customerReader()
            throws Exception {

        DelimitedLineTokenizer tokenizer =
                new DelimitedLineTokenizer();

        tokenizer.setDelimiter(",");

        tokenizer.setNames(
                "name",
                "age",
                "year"
        );

        DefaultLineMapper<Customer> lineMapper =
                new DefaultLineMapper<>();

        lineMapper.setLineTokenizer(tokenizer);

        lineMapper.setFieldSetMapper(
                new CustomerFieldSetMapper()
        );

        lineMapper.afterPropertiesSet();

        FlatFileItemReader<Customer> reader =
                new FlatFileItemReader<>(
                        new ClassPathResource("customers.csv"),
                        lineMapper
                );

        reader.setName("customerReader");

        reader.setLinesToSkip(1);

        reader.setEncoding("UTF-8");

        reader.setSaveState(true);

        return reader;
    }

    @Bean
    public ItemWriter<Customer> customerWriter() {

        return chunk -> {

            System.out.println(
                    "WRITE CHUNK SIZE: " + chunk.size()
            );

            for (Customer customer : chunk) {

                System.out.println(
                        "WRITE: " + customer
                );
            }
        };
    }
}
```

위 예제는 Spring Batch의 JobRepository와 TransactionManager가 이미 구성된 환경을 전제로 합니다.

또한 실제 데이터베이스 저장 대신 로그를 출력하여 처리 흐름을 확인하도록 구성했습니다.

운영 환경에서는 JdbcBatchItemWriter 등 실제 저장 목적에 맞는 Writer를 사용해야 합니다.

---

### 실행 결과

전체 데이터는 10건이고 Chunk Size는 5입니다.

따라서 실제 데이터를 포함하는 Chunk는 2개입니다.

#### 첫 번째 Chunk

FlatFileItemReader는 처음 5건을 읽습니다.

```text
Customer[name=user1, age=30, year=2001]
Customer[name=user2, age=29, year=2002]
Customer[name=user3, age=28, year=2003]
Customer[name=user4, age=27, year=2004]
Customer[name=user5, age=26, year=2005]
```

이후 ItemWriter가 호출됩니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer[name=user1, age=30, year=2001]
WRITE: Customer[name=user2, age=29, year=2002]
WRITE: Customer[name=user3, age=28, year=2003]
WRITE: Customer[name=user4, age=27, year=2004]
WRITE: Customer[name=user5, age=26, year=2005]
```

#### 두 번째 Chunk

다음 5건을 읽습니다.

```text
Customer[name=user6, age=25, year=2006]
Customer[name=user7, age=24, year=2007]
Customer[name=user8, age=23, year=2008]
Customer[name=user9, age=22, year=2009]
Customer[name=user10, age=21, year=2010]
```

이후 ItemWriter가 다시 호출됩니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer[name=user6, age=25, year=2006]
WRITE: Customer[name=user7, age=24, year=2007]
WRITE: Customer[name=user8, age=23, year=2008]
WRITE: Customer[name=user9, age=22, year=2009]
WRITE: Customer[name=user10, age=21, year=2010]
```

이후 더 이상 읽을 데이터가 없으면 FlatFileItemReader가 `null`을 반환합니다.

Spring Batch는 입력 종료를 확인한 뒤 Step을 완료합니다.

#### Chunk별 처리 결과

| Chunk | 읽은 데이터 | Writer 호출 | 처리 건수 |
|---|---|---|---:|
| Chunk 1 | user1 ~ user5 | 1회 | 5 |
| Chunk 2 | user6 ~ user10 | 1회 | 5 |
| 입력 종료 확인 | EOF | 실제 데이터 쓰기 없음 | 0 |

여기서 중요한 것은 FlatFileItemReader가 Customer 객체를 한 건씩 반환하지만, ItemWriter는 Chunk 단위로 데이터를 전달받는다는 점입니다.

---

### FlatFileItemReaderBuilder를 활용한 설정

앞에서는 내부 구조를 이해하기 위해 LineTokenizer와 FieldSetMapper를 직접 구성했습니다.

하지만 Spring Batch는 이러한 설정을 간단하게 작성할 수 있도록 `FlatFileItemReaderBuilder`를 제공합니다.

Spring Batch 6.1에서는 다음과 같이 구성할 수 있습니다.

```java
@Bean
@StepScope
public FlatFileItemReader<Customer> customerReader() {

    DelimitedLineTokenizer tokenizer =
            new DelimitedLineTokenizer();

    tokenizer.setDelimiter(",");

    tokenizer.setNames(
            "name",
            "age",
            "year"
    );

    return new FlatFileItemReaderBuilder<Customer>()
            .name("customerReader")
            .resource(
                    new ClassPathResource("customers.csv")
            )
            .encoding("UTF-8")
            .linesToSkip(1)
            .lineTokenizer(tokenizer)
            .fieldSetMapper(
                    new CustomerFieldSetMapper()
            )
            .saveState(true)
            .build();
}
```

이 방식에서는 DefaultLineMapper를 직접 생성하지 않아도 됩니다.

Builder가 설정된 LineTokenizer와 FieldSetMapper를 이용해 필요한 매핑 구조를 구성합니다.

따라서 일반적인 파일 처리에서는 Builder를 사용하는 것이 코드의 간결성과 유지보수성 측면에서 유리할 수 있습니다.

다만 내부 동작을 이해하거나 특별한 매핑 전략이 필요한 경우에는 LineMapper를 직접 구성할 수도 있습니다.

---

### Spring Batch 5.x와 6.x의 차이점

Spring Batch 6.x에서는 Item 관련 API가 Infrastructure 모듈로 이동하면서 패키지 경로가 변경되었습니다.

또한 Spring Batch 6.1에서는 FlatFileItemReader의 생성 방식과 Builder API가 일부 개선되었습니다.

#### 주요 변경 사항

| 구분 | Spring Batch 5.x | Spring Batch 6.1 |
|---|---|---|
| FlatFileItemReader 패키지 | `org.springframework.batch.item.file` | `org.springframework.batch.infrastructure.item.file` |
| LineMapper 패키지 | `org.springframework.batch.item.file.mapping` | `org.springframework.batch.infrastructure.item.file.mapping` |
| LineTokenizer 패키지 | `org.springframework.batch.item.file.transform` | `org.springframework.batch.infrastructure.item.file.transform` |
| Reader 구성 | 기본 생성자 및 Setter | 생성자 주입 방식 사용 가능 |
| Builder 이름 | 상태 저장 시 명시적 이름 필요 | 기본 이름 사용 가능 |
| Builder 매핑 전략 | 실행 시 조합 검증 | 일부 잘못된 조합을 컴파일 시점에 제한 |
| Chunk 처리 엔진 | ChunkOrientedTasklet | ChunkOrientedStep |

#### Spring Batch 5.x 방식

기존에는 다음과 같이 기본 생성자와 Setter를 이용하여 구성할 수 있었습니다.

```java
FlatFileItemReader<Customer> reader =
        new FlatFileItemReader<>();

reader.setResource(
        new ClassPathResource("customers.csv")
);

reader.setLineMapper(lineMapper);

reader.setLinesToSkip(1);
```

#### Spring Batch 6.1 방식

Spring Batch 6.1에서는 다음과 같이 Resource와 LineMapper를 생성자에 전달할 수 있습니다.

```java
FlatFileItemReader<Customer> reader =
        new FlatFileItemReader<>(
                new ClassPathResource("customers.csv"),
                lineMapper
        );
```

또한 Spring Batch 6.1에서는 Builder가 `targetType()`과 `fieldSetMapper()`를 동시에 설정하는 것과 같은 잘못된 조합을 컴파일 시점에 제한하도록 개선되었습니다.

따라서 기존 코드의 패키지 변경뿐 아니라 Builder의 메서드 반환 타입과 설정 조합도 확인해야 합니다.

---

### FlatFileItemReader의 예외 처리

파일 기반 배치에서는 외부 시스템이 생성한 데이터의 형식이 잘못되었을 가능성을 고려해야 합니다.

대표적인 오류는 다음과 같습니다.

#### 1. 컬럼 개수가 일치하지 않는 경우

정상적인 데이터는 다음과 같습니다.

```csv
user1,30,2001
```

하지만 다음과 같은 데이터가 존재할 수 있습니다.

```csv
user2,29
```

세 개의 컬럼을 예상했지만 실제로는 두 개의 값만 존재합니다.

DelimitedLineTokenizer가 엄격한 검증을 수행하도록 설정되어 있다면 이러한 상황에서 `IncorrectTokenCountException`이 발생할 수 있습니다.

#### 2. 고정 길이가 일치하지 않는 경우

FixedLengthTokenizer를 사용한다고 가정하겠습니다.

예상하는 문자열 길이는 14자입니다.

```text
0000A100002016
```

하지만 실제 데이터가 다음과 같다면 문제가 발생할 수 있습니다.

```text
0000A10000
```

설정된 길이보다 짧기 때문에 `IncorrectLineLengthException`이 발생할 수 있습니다.

#### 3. 데이터 타입 변환 오류

다음과 같은 CSV 데이터가 있다고 가정하겠습니다.

```csv
user1,ABC,2001
```

age는 정수 타입이어야 하지만 문자열이 전달되었습니다.

FieldSetMapper에서 다음 코드를 실행하면 타입 변환 예외가 발생할 수 있습니다.

```java
int age = fieldSet.readInt("age");
```

이 경우 단순히 Tokenizer의 strict 설정을 false로 변경하는 것만으로 문제를 해결할 수는 없습니다.

#### 예외 종류 정리

| 예외 | 발생 상황 |
|---|---|
| `FlatFileParseException` | 파일의 특정 레코드 매핑 과정에서 발생한 오류를 감쌈 |
| `FlatFileFormatException` | 토큰화 과정에서 형식 오류 발생 |
| `IncorrectTokenCountException` | 구분자 기반 데이터의 토큰 개수 불일치 |
| `IncorrectLineLengthException` | 고정 길이 기반 데이터의 길이 불일치 |
| 타입 변환 관련 예외 | 문자열을 숫자나 날짜 등으로 변환할 수 없는 경우 |

Spring Batch는 이러한 예외를 이용하여 파일 처리 중 발생한 문제를 구분할 수 있도록 지원합니다.

실제 배치에서는 오류가 발생한 줄 번호와 원본 데이터를 기록하여 원인을 분석하는 것이 중요합니다.

---

### 실무에서의 활용

FlatFileItemReader를 실무에 적용할 때는 단순히 CSV 파일을 읽는 기능뿐 아니라 파일의 안정성, 데이터 정합성, 재시작 가능성, 성능 등을 함께 고려해야 합니다.

#### 1. 외부 시스템의 파일 명세를 먼저 정의

외부 시스템에서 전달하는 CSV 파일은 컬럼명과 순서, 구분자, 문자 인코딩 등을 명확하게 정의해야 합니다.

예를 들어 다음과 같은 명세를 사용할 수 있습니다.

| 항목 | 설정 |
|---|---|
| 파일명 | customers_YYYYMMDD.csv |
| 인코딩 | UTF-8 |
| 구분자 | 쉼표 |
| 헤더 | 1줄 |
| 컬럼 순서 | name, age, year |
| 빈 값 허용 | 명세에 따라 정의 |
| 날짜 및 숫자 형식 | 명세에 따라 정의 |

파일 형식이 명확하지 않다면 시스템마다 데이터를 서로 다르게 해석할 가능성이 있습니다.

따라서 파일 처리 로직을 개발하기 전에 데이터 계약을 명확하게 정의하는 것이 중요합니다.

#### 2. 파일 인코딩을 명시적으로 설정

외부 시스템에서 생성한 파일의 인코딩이 서로 다를 수 있습니다.

특히 한글이 포함된 CSV 파일을 처리한다면 인코딩 설정이 중요합니다.

예를 들어 UTF-8 파일이라면 다음과 같이 설정합니다.

```java
reader.setEncoding("UTF-8");
```

Spring Batch의 현재 FlatFileItemReader 문서에서는 기본 인코딩을 UTF-8로 안내하지만, 운영 환경에서는 파일 명세에 맞는 인코딩을 명시적으로 지정하는 것이 좋습니다.

#### 3. 파일 헤더 검증

단순히 `linesToSkip(1)`로 헤더를 건너뛰는 것만으로 파일의 구조가 올바르다고 보장할 수는 없습니다.

예를 들어 원래 예상한 헤더는 다음과 같습니다.

```csv
name,age,year
```

하지만 실제 파일이 다음과 같이 전달될 수 있습니다.

```csv
name,year,age
```

이러한 경우 컬럼 순서가 달라져 잘못된 데이터 매핑이 발생할 수 있습니다.

따라서 파일 헤더를 검사하여 예상한 컬럼명과 순서가 일치하는지 확인하는 것이 좋습니다.

`skippedLinesCallback()` 등을 활용하면 초기 헤더를 검사하는 로직을 구성할 수 있습니다.

#### 4. 파일이 완전히 생성된 이후 처리

외부 시스템이 CSV 파일을 생성하는 도중 배치가 파일을 읽기 시작하면 일부 데이터만 처리할 가능성이 있습니다.

따라서 파일 생성이 완료되었음을 확인한 후 배치를 실행하는 것이 좋습니다.

예를 들어 다음과 같은 방식을 사용할 수 있습니다.

- 임시 확장자로 파일 생성 후 최종 파일명으로 변경
- 별도의 완료 표시 파일 생성
- 파일 크기와 수정 시각을 기준으로 안정성 확인

이러한 방법을 통해 아직 작성 중인 파일을 읽는 문제를 줄일 수 있습니다.

#### 5. 잘못된 데이터를 무조건 무시하지 않기

외부 파일에 잘못된 데이터가 포함되어 있다고 해서 모든 오류를 무조건 건너뛰는 것은 위험합니다.

특히 결제, 정산, 금융 데이터처럼 정합성이 중요한 파일에서는 일부 데이터가 누락되면 비즈니스 문제가 발생할 수 있습니다.

따라서 오류의 중요도에 따라 처리 정책을 구분해야 합니다.

예를 들어 필수 컬럼이 누락된 경우에는 전체 파일 처리를 실패시키고, 허용 가능한 일부 데이터 오류에 대해서만 Skip을 적용하는 방식이 있습니다.

#### 6. 잘못된 레코드의 원본 데이터 보관

파일 처리 중 오류가 발생하면 단순히 예외 메시지만 기록하는 것보다 실제 문제가 발생한 데이터의 원본을 함께 확인할 수 있어야 합니다.

예를 들어 다음과 같은 정보를 기록할 수 있습니다.

```text
파일명: customers.csv

오류 라인: 125

원본 데이터:
user125,INVALID,2001

오류 원인:
age 필드를 정수로 변환할 수 없음
```

이러한 정보는 외부 시스템과 데이터 오류를 확인하거나 재처리할 때 유용합니다.

단, 고객 정보 등 민감한 데이터가 포함된 경우에는 로그에 원문을 그대로 남기지 않도록 마스킹과 접근 제어를 적용해야 합니다.

#### 7. 재시작 시 동일한 파일을 읽도록 보장

FlatFileItemReader는 ItemStream을 이용하여 현재 읽기 위치를 저장하고 복원할 수 있습니다.

하지만 재시작 과정에서 파일 내용이 변경되었다면 문제가 발생할 수 있습니다.

예를 들어 이전 실행에서 500번째 레코드까지 처리했다고 가정하겠습니다.

재시작 전에 파일의 중간에 새로운 데이터가 추가되거나 기존 데이터가 삭제되면 이전에 저장한 읽기 위치가 더 이상 올바른 위치를 가리키지 않을 수 있습니다.

따라서 파일의 이름뿐 아니라 크기, 수정 시각, 체크섬 등을 활용하여 동일한 파일인지 검증하는 것이 좋습니다.

#### 8. Reader 인스턴스의 실행 범위 관리

FlatFileItemReader는 내부적으로 현재 읽기 위치와 파일 스트림의 상태를 관리합니다.

따라서 여러 Step이나 여러 Job 실행에서 하나의 Reader 인스턴스를 무분별하게 공유하면 상태가 충돌할 수 있습니다.

이러한 문제를 방지하기 위해 StepScope를 사용할 수 있습니다.

```java
@Bean
@StepScope
public FlatFileItemReader<Customer> customerReader() {
    // Reader 생성
}
```

StepScope를 사용하면 Step 실행마다 필요한 Reader 인스턴스를 생성할 수 있습니다.

또한 Job Parameter나 StepExecutionContext의 값을 이용하여 파일 경로를 동적으로 지정하는 것도 가능합니다.

#### 9. Chunk Size와 파일 읽기 방식 구분

FlatFileItemReader는 `read()`가 호출될 때마다 하나의 Item을 반환합니다.

반면 Chunk Size는 Spring Batch가 몇 개의 Item을 하나의 처리 단위로 묶을지 결정합니다.

따라서 Chunk Size를 100으로 설정했다고 해서 FlatFileItemReader가 파일에서 반드시 100줄을 한 번에 읽는다는 의미는 아닙니다.

일반적으로 Reader가 개별 Item을 반환하고, Chunk 처리 엔진이 해당 Item들을 모아 하나의 Chunk를 구성합니다.

이 차이를 이해해야 실제 파일 읽기와 Chunk 처리의 관계를 정확하게 파악할 수 있습니다.

#### 10. 파일 처리 결과의 정합성 검증

배치가 정상적으로 완료되었다고 해서 입력 파일의 모든 데이터가 의도한 대로 저장되었다고 단정할 수는 없습니다.

ItemProcessor에서 일부 데이터가 필터링되거나 Skip 정책에 의해 일부 레코드가 제외될 수 있기 때문입니다.

따라서 다음과 같은 실행 통계를 확인하는 것이 좋습니다.

```text
Read Count: 10000

Write Count: 9950

Filter Count: 30

Read Skip Count: 20
```

이러한 정보를 이용하면 읽은 데이터와 실제 저장한 데이터의 차이를 분석할 수 있습니다.

다만 Writer가 Upsert를 수행하거나 중복 데이터를 제외한다면 Write Count와 실제 신규 INSERT 건수가 다를 수 있습니다.

따라서 중요한 업무에서는 데이터베이스의 최종 저장 결과까지 함께 검증해야 합니다.

#### 11. 대용량 CSV 파일의 메모리 사용량 관리

FlatFileItemReader는 파일을 순차적으로 읽는 구조이므로 모든 레코드를 한꺼번에 메모리에 적재하는 방식보다 대용량 파일 처리에 유리할 수 있습니다.

하지만 실제 메모리 사용량은 Chunk Size와 이후 처리 구성에 따라 달라집니다.

예를 들어 ItemProcessor가 대용량 객체를 생성하거나 ItemWriter가 데이터를 내부적으로 누적한다면 메모리 사용량이 증가할 수 있습니다.

따라서 대용량 파일을 처리할 때는 Reader뿐 아니라 전체 Chunk 처리 흐름을 함께 분석해야 합니다.

#### 12. 파일 처리 이력과 중복 실행 방지

외부에서 동일한 파일이 여러 번 전달되는 상황을 고려해야 합니다.

예를 들어 동일한 정산 파일이 중복 수신되면 같은 거래가 반복 처리될 수 있습니다.

이를 방지하기 위해 파일 처리 이력을 별도로 관리할 수 있습니다.

```text
파일명

파일 체크섬

수신 시각

처리 시작 시각

처리 완료 시각

처리 상태
```

파일명만으로 중복 여부를 판단하기 어렵다면 체크섬이나 외부 시스템이 제공하는 파일 식별자를 활용할 수 있습니다.

또한 파일 단위 중복 실행 방지와 개별 거래의 멱등성은 별도로 고려하는 것이 좋습니다.

---

### FlatFileItemReader 사용 시 핵심 정리

지금까지 살펴본 전체 구조를 다시 정리하면 다음과 같습니다.

```text
CSV 파일
   │
   ▼
Resource
   │
   ▼
FlatFileItemReader
   │
   │ read()
   ▼
한 줄의 문자열
   │
   ▼
DefaultLineMapper
   │
   ├── LineTokenizer
   │       │
   │       ▼
   │     FieldSet
   │
   └── FieldSetMapper
           │
           ▼
       Customer 객체
           │
           ▼
FlatFileItemReader
           │
           ▼
Input Chunk
           │
           ▼
ItemProcessor
           │
           ▼
Output Chunk
           │
           ▼
ItemWriter
           │
           ▼
Database / File
```

이 과정에서 가장 중요한 것은 각 구성 요소의 역할입니다.

FlatFileItemReader는 파일에서 데이터를 읽습니다.

LineMapper는 읽은 문자열을 Java 객체로 변환하는 전체 흐름을 담당합니다.

LineTokenizer는 문자열을 분리하여 FieldSet을 생성합니다.

FieldSet은 분리된 데이터를 보관하고 타입별 조회 기능을 제공합니다.

FieldSetMapper는 FieldSet을 Java 객체로 변환합니다.

이렇게 생성된 객체는 Spring Batch의 Chunk 처리 구조로 전달됩니다.

---

### 정리

Spring Batch의 FlatFileItemReader는 CSV나 TXT처럼 일정한 규칙에 따라 작성된 텍스트 파일을 읽기 위한 ItemReader 구현체입니다.

FlatFileItemReader는 Resource를 통해 파일에 접근하고, LineMapper를 사용하여 파일의 각 레코드를 Java 객체로 변환합니다.

LineMapper는 내부적으로 LineTokenizer와 FieldSetMapper를 사용합니다.

LineTokenizer는 구분자 또는 고정된 길이를 기준으로 문자열을 분리하고 FieldSet을 생성합니다.

FieldSetMapper는 FieldSet에 저장된 값을 Java 객체에 매핑합니다.

이러한 구조를 이해하면 단순한 CSV 파일뿐 아니라 다양한 구분자 기반 파일이나 고정 길이 형식의 파일도 처리할 수 있습니다.

또한 FlatFileItemReader는 ItemStream을 이용한 상태 관리 기능을 제공하므로, 실패한 배치의 재시작에도 활용할 수 있습니다.

실무에서는 파일 인코딩, 헤더 검증, 잘못된 데이터 처리, 파일 변경 여부, 중복 실행 방지, Chunk 처리 성능 등을 함께 고려해야 합니다.

특히 중요한 점은 **FlatFileItemReader가 파일 읽기를 담당하고, LineMapper와 하위 구성 요소들이 실제 데이터의 분석과 객체 변환을 담당한다는 것**입니다.

이러한 역할 분리를 이해하면 파일 형식이 변경되거나 새로운 데이터 변환 요구사항이 발생했을 때도 전체 구조를 크게 수정하지 않고 대응할 수 있습니다.

#### 한 줄 요약

**FlatFileItemReader는 Resource를 통해 파일에서 데이터를 읽고, LineMapper가 LineTokenizer와 FieldSetMapper를 이용하여 문자열을 Java 객체로 변환한 뒤, 해당 객체를 Spring Batch의 Chunk 처리 과정에 전달하는 핵심 ItemReader 구현체입니다.**|


## FlatFileItemReader - DelimitedLineTokenizer

### Spring Batch DelimitedLineTokenizer와 FlatFileItemReaderBuilder를 이용한 CSV 파일 처리

Spring Batch는 CSV, TXT와 같이 일정한 규칙으로 작성된 텍스트 파일을 읽기 위해 `FlatFileItemReader`를 제공합니다.

FlatFileItemReader는 파일에서 하나의 레코드를 읽고, 해당 데이터를 Java 객체로 변환하여 반환하는 ItemReader 구현체입니다.

이러한 과정에서 핵심적인 역할을 하는 구성 요소가 `LineMapper`, `LineTokenizer`, `FieldSetMapper`입니다.

일반적으로 파일에서 읽은 문자열은 다음과 같은 과정을 거쳐 Java 객체로 변환됩니다.

```text
CSV 파일
   │
   ▼
FlatFileItemReader
   │
   │ 한 줄 읽기
   ▼
LineMapper
   │
   ├── LineTokenizer
   │       │
   │       │ 문자열을 필드별로 분리
   │       ▼
   │     FieldSet
   │
   └── FieldSetMapper
           │
           │ 필드를 객체에 매핑
           ▼
       Java 객체
```

이러한 구성 요소는 직접 생성하고 연결할 수 있습니다.

하지만 일반적인 CSV 파일을 처리할 때마다 LineMapper와 Tokenizer, FieldSetMapper를 모두 직접 구성한다면 반복적인 설정 코드가 많아질 수 있습니다.

Spring Batch는 이러한 문제를 해결하기 위해 `FlatFileItemReaderBuilder`를 제공합니다.

FlatFileItemReaderBuilder를 사용하면 파일의 구분자, 필드명, 매핑 대상 객체 등을 선언적인 API로 설정할 수 있습니다.

특히 `DelimitedLineTokenizer`와 `BeanWrapperFieldSetMapper`를 함께 사용하면 별도의 매핑 클래스를 작성하지 않고도 CSV 데이터를 Java 객체로 변환할 수 있습니다.

이번에는 다음 내용을 중심으로 살펴보겠습니다.

- DelimitedLineTokenizer의 기본 개념과 내부 구조
- AbstractLineTokenizer의 주요 속성
- 구분자를 이용한 문자열 토큰화
- FieldSet의 인덱스 및 필드명 기반 데이터 조회
- FlatFileItemReaderBuilder의 내부 구성 방식
- Custom FieldSetMapper를 이용한 수동 매핑
- BeanWrapperFieldSetMapper를 이용한 자동 매핑
- Chunk 기반 CSV 파일 처리 과정
- Spring Batch 버전별 API 차이와 실무 고려사항

---

### 개념

#### DelimitedLineTokenizer란?

`DelimitedLineTokenizer`는 하나의 문자열을 특정 구분자를 기준으로 분리하여 `FieldSet`으로 변환하는 클래스입니다.

예를 들어 다음과 같은 문자열이 있다고 가정하겠습니다.

```text
user1,30,2001
```

이 문자열은 쉼표를 기준으로 세 개의 데이터가 구분되어 있습니다.

| 필드 | 값 |
|---|---|
| name | user1 |
| age | 30 |
| year | 2001 |

DelimitedLineTokenizer는 문자열을 쉼표 기준으로 분리합니다.

```text
원본 문자열

"user1,30,2001"
        │
        ▼
DelimitedLineTokenizer
        │
        ▼
문자열 토큰화

["user1", "30", "2001"]
        │
        ▼
FieldSet
```

이렇게 생성한 FieldSet은 각 필드의 값을 보관합니다.

FieldSet은 인덱스나 필드명을 기준으로 값을 조회할 수 있도록 지원합니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
fieldSet.readString(0);
fieldSet.readInt(1);
fieldSet.readString(2);
```

각각 다음 값을 반환합니다.

```text
readString(0) → "user1"

readInt(1)    → 30

readString(2) → "2001"
```

DelimitedLineTokenizer는 **구분자 기반 문자열을 Java 객체로 변환하는 과정에서 문자열 분석을 담당하는 핵심 구성 요소**입니다.

다만 Tokenizer 자체가 Customer 같은 도메인 객체를 만드는 것은 아닙니다.

DelimitedLineTokenizer는 문자열을 FieldSet으로 변환하고, 이후 FieldSetMapper가 해당 데이터를 Java 객체로 변환합니다.

---

### 왜 DelimitedLineTokenizer를 사용하는가?

#### 문자열의 구조와 객체 매핑을 분리하기 위해

CSV 파일은 일반적으로 구분자를 이용하여 여러 값을 하나의 문자열로 표현합니다.

예를 들어 다음과 같은 데이터가 있습니다.

```csv
user1,30,2001
user2,29,2002
user3,28,2003
```

일반적인 Java 코드에서는 `String.split()`을 이용해 값을 분리할 수 있습니다.

```java
String line = "user1,30,2001";

String[] values = line.split(",");
```

하지만 실제 CSV 파일은 단순한 문자열 분리만으로 처리하기 어려운 경우가 있습니다.

예를 들어 다음과 같은 데이터입니다.

```csv
"Kim, Minsoo",30,2001
```

첫 번째 필드는 `Kim, Minsoo`라는 하나의 문자열입니다.

그런데 단순히 쉼표를 기준으로 분리하면 다음과 같은 결과가 발생할 수 있습니다.

```text
[0] = "Kim
[1] =  Minsoo"
[2] = 30
[3] = 2001
```

원래 세 개의 필드가 존재하지만 네 개로 분리되는 문제가 발생합니다.

DelimitedLineTokenizer는 이러한 CSV의 인용부호 처리와 구분자 규칙을 지원합니다.

또한 구분자가 변경되더라도 Tokenizer의 설정만 변경하면 됩니다.

예를 들어 다음과 같은 데이터가 있다면 다음과 같이 사용할 수 있습니다.

```text
user1|30|2001
```

```java
tokenizer.setDelimiter("|");
```

세미콜론으로 구분된 데이터라면 다음과 같습니다.

```text
user1;30;2001
```

```java
tokenizer.setDelimiter(";");
```

즉, DelimitedLineTokenizer를 사용하면 **파일 형식에 따른 문자열 분석 로직을 비즈니스 객체 매핑 로직과 분리할 수 있습니다.**

---

### DelimitedLineTokenizer의 클래스 구조

DelimitedLineTokenizer의 상속 구조는 다음과 같습니다.

```mermaid
classDiagram
    class LineTokenizer {
        <<interface>>
        +tokenize(String line) FieldSet
    }

    class AbstractLineTokenizer {
        -String[] names
        -boolean strict
        -FieldSetFactory fieldSetFactory
        +setNames(String[] names)
        +setStrict(boolean strict)
        +tokenize(String line) FieldSet
    }

    class DelimitedLineTokenizer {
        -String delimiter
        -char quoteCharacter
        +setDelimiter(String delimiter)
        +setQuoteCharacter(char quoteCharacter)
    }

    class FieldSet {
        <<interface>>
        +readString(int index) String
        +readString(String name) String
        +readInt(int index) int
        +readInt(String name) int
    }

    LineTokenizer <|.. AbstractLineTokenizer
    AbstractLineTokenizer <|-- DelimitedLineTokenizer
    LineTokenizer --> FieldSet
```

DelimitedLineTokenizer는 `AbstractLineTokenizer`를 상속합니다.

AbstractLineTokenizer는 여러 Tokenizer가 공통으로 사용하는 기능을 제공합니다.

대표적인 기능은 다음과 같습니다.

| 속성 | 설명 |
|---|---|
| `names` | 토큰에 부여할 필드명 |
| `strict` | 토큰 개수 등의 형식 검증 여부 |
| `fieldSetFactory` | FieldSet 생성에 사용하는 팩토리 |
| `delimiter` | 문자열을 구분하는 문자 |
| `quoteCharacter` | 인용부호로 사용할 문자 |

각 속성을 자세히 살펴보겠습니다.

---

### AbstractLineTokenizer의 주요 속성

#### 1. names

`names`는 토큰화된 데이터에 필드명을 지정하는 속성입니다.

예를 들어 다음과 같은 문자열이 있다고 가정하겠습니다.

```text
user1,30,2001
```

문자열을 토큰화하면 다음과 같은 배열이 생성됩니다.

```text
[0] = "user1"
[1] = "30"
[2] = "2001"
```

기본적으로 각 필드는 인덱스를 이용하여 접근할 수 있습니다.

```java
fieldSet.readString(0);

fieldSet.readInt(1);

fieldSet.readString(2);
```

하지만 인덱스만 사용하면 각각의 값이 무엇을 의미하는지 코드만으로 이해하기 어려울 수 있습니다.

또한 컬럼 순서가 변경되면 잘못된 필드를 참조할 가능성이 있습니다.

이러한 문제를 줄이기 위해 필드명을 지정할 수 있습니다.

```java
tokenizer.setNames(
        "name",
        "age",
        "year"
);
```

이렇게 설정하면 각 토큰에 다음과 같은 이름이 부여됩니다.

```text
[0] = "user1" → name

[1] = "30"   → age

[2] = "2001" → year
```

따라서 FieldSet에서 이름으로 값을 조회할 수 있습니다.

```java
String name = fieldSet.readString("name");

int age = fieldSet.readInt("age");

String year = fieldSet.readString("year");
```

이 방식은 코드의 의미를 명확하게 표현할 수 있다는 장점이 있습니다.

#### names를 설정하면 인덱스 조회는 사용할 수 없을까?

여기서 중요한 점이 있습니다.

`names()`를 설정했다고 해서 인덱스를 이용한 조회가 불가능해지는 것은 아닙니다.

FieldSet은 이름 기반 조회와 인덱스 기반 조회를 모두 지원합니다.

따라서 다음 코드는 모두 사용할 수 있습니다.

```java
fieldSet.readString(0);

fieldSet.readString("name");
```

두 코드가 동일한 필드를 참조하도록 Tokenizer가 구성되어 있다면 같은 값을 반환합니다.

다만 이름 기반으로 매핑하도록 설계했다면 코드의 일관성과 가독성을 위해 이름을 사용하는 것이 좋습니다.

---

#### 2. strict

`strict`는 토큰화 과정에서 형식 검증을 엄격하게 수행할지 결정하는 속성입니다.

기본값은 `true`입니다.

```java
tokenizer.setStrict(true);
```

예를 들어 세 개의 필드를 예상한다고 가정하겠습니다.

```java
tokenizer.setNames(
        "name",
        "age",
        "year"
);
```

정상적인 데이터는 다음과 같습니다.

```text
user1,30,2001
```

토큰 개수가 세 개이므로 정상적으로 처리할 수 있습니다.

하지만 다음 데이터는 어떨까요?

```text
user2,29
```

실제 토큰 개수는 두 개입니다.

반면 예상하는 토큰 개수는 세 개입니다.

이러한 상황에서 strict가 true라면 `IncorrectTokenCountException`이 발생할 수 있습니다.

```text
예상 토큰 개수: 3

실제 토큰 개수: 2

        ↓

IncorrectTokenCountException
```

strict를 false로 설정하면 토큰 개수 불일치를 일부 허용할 수 있습니다.

```java
tokenizer.setStrict(false);
```

예상보다 토큰이 적으면 부족한 필드를 빈 문자열로 보완할 수 있습니다.

반대로 예상보다 토큰이 많다면 초과한 토큰을 제외할 수 있습니다.

하지만 strict를 false로 설정한다고 해서 모든 파싱 오류가 발생하지 않는 것은 아닙니다.

예를 들어 정수 타입의 필드에 문자열이 전달된다면 FieldSetMapper의 타입 변환 과정에서 오류가 발생할 수 있습니다.

```text
user1,ABC,2001
```

```java
int age = fieldSet.readInt("age");
```

위 코드는 정수 변환에 실패할 수 있습니다.

따라서 strict는 토큰 형식 검증을 제어하는 설정이지, 모든 데이터 오류를 무시하는 설정은 아닙니다.

---

#### 3. fieldSetFactory

`fieldSetFactory`는 토큰화된 데이터를 이용해 FieldSet 객체를 생성하는 역할을 담당합니다.

DelimitedLineTokenizer는 문자열을 분리한 뒤 FieldSet을 생성합니다.

```text
원본 문자열
    │
    ▼
DelimitedLineTokenizer
    │
    ▼
문자열 토큰 배열 생성
    │
    ▼
FieldSetFactory
    │
    ▼
FieldSet 생성
```

일반적인 상황에서는 기본으로 제공되는 FieldSetFactory를 사용하면 됩니다.

특별한 변환 정책이나 확장 기능이 필요한 경우에는 FieldSetFactory를 직접 지정할 수 있습니다.

---

### DelimitedLineTokenizer의 주요 기능

DelimitedLineTokenizer는 AbstractLineTokenizer의 공통 기능 외에 구분자 기반 처리에 필요한 기능을 제공합니다.

#### delimiter

`delimiter`는 필드를 구분하는 문자열을 지정합니다.

```java
DelimitedLineTokenizer tokenizer =
        new DelimitedLineTokenizer();

tokenizer.setDelimiter(",");
```

기본 구분자는 쉼표입니다.

따라서 쉼표로 구분된 일반적인 CSV 파일에서는 별도로 지정하지 않아도 됩니다.

하지만 파일 명세를 명확하게 표현하기 위해 구분자를 직접 지정하는 것이 좋습니다.

#### quoteCharacter

`quoteCharacter`는 구분자나 줄바꿈 등이 포함된 필드를 처리할 때 사용하는 인용부호를 설정합니다.

예를 들어 다음과 같은 데이터가 있습니다.

```csv
"Kim, Minsoo",30,2001
```

첫 번째 필드에는 쉼표가 포함되어 있지만 하나의 값으로 처리해야 합니다.

이러한 상황에서 인용부호 규칙을 이용하면 첫 번째 값을 하나의 필드로 처리할 수 있습니다.

```java
tokenizer.setQuoteCharacter('"');
```

기본 인용부호는 큰따옴표입니다.

따라서 일반적인 CSV 형식에서는 별도의 설정 없이도 사용할 수 있습니다.

다만 복잡한 CSV 형식이나 여러 줄에 걸친 레코드를 처리해야 한다면 RecordSeparatorPolicy 등 추가적인 설정이 필요할 수 있습니다.

---

### DelimitedLineTokenizer의 내부 동작

DelimitedLineTokenizer가 실제로 문자열을 FieldSet으로 변환하는 과정을 살펴보겠습니다.

#### 입력 문자열

```text
user1,30,2001
```

#### Tokenizer 설정

```java
DelimitedLineTokenizer tokenizer =
        new DelimitedLineTokenizer();

tokenizer.setDelimiter(",");

tokenizer.setNames(
        "name",
        "age",
        "year"
);
```

#### tokenize() 호출

```java
FieldSet fieldSet = tokenizer.tokenize(
        "user1,30,2001"
);
```

내부에서는 다음과 같은 과정이 이루어집니다.

```mermaid
sequenceDiagram
    participant Client
    participant Tokenizer as DelimitedLineTokenizer
    participant Abstract as AbstractLineTokenizer
    participant Factory as FieldSetFactory
    participant FieldSet

    Client->>Tokenizer: tokenize("user1,30,2001")

    Tokenizer->>Abstract: tokenize()
    Abstract->>Tokenizer: 문자열 토큰화 요청

    Tokenizer-->>Abstract: ["user1", "30", "2001"]

    Abstract->>Abstract: 토큰 개수 검증

    Abstract->>Factory: create(values, names)

    Factory-->>Abstract: FieldSet

    Abstract-->>Client: FieldSet
```

이 과정에서 중요한 역할은 다음과 같습니다.

DelimitedLineTokenizer는 구분자를 기준으로 문자열을 분리합니다.

AbstractLineTokenizer는 필드명과 토큰 개수 검증 등 공통 처리를 담당합니다.

FieldSetFactory는 최종적으로 FieldSet 객체를 생성합니다.

생성된 FieldSet은 다음과 같은 데이터를 가지고 있습니다.

```text
FieldSet

name = "user1"

age  = "30"

year = "2001"
```

FieldSetMapper는 이 객체를 전달받아 Java 객체로 변환할 수 있습니다.

---

### FlatFileItemReaderBuilder란?

`FlatFileItemReaderBuilder`는 FlatFileItemReader를 생성하기 위한 Builder 클래스입니다.

FlatFileItemReader를 직접 생성하는 경우 다음과 같은 설정이 필요합니다.

```java
DelimitedLineTokenizer tokenizer =
        new DelimitedLineTokenizer();

tokenizer.setDelimiter(",");

tokenizer.setNames(
        "name",
        "age",
        "year"
);

DefaultLineMapper<Customer> lineMapper =
        new DefaultLineMapper<>();

lineMapper.setLineTokenizer(tokenizer);

lineMapper.setFieldSetMapper(
        new CustomerFieldSetMapper()
);

lineMapper.afterPropertiesSet();

FlatFileItemReader<Customer> reader =
        new FlatFileItemReader<>();

reader.setName("customerReader");

reader.setResource(
        new ClassPathResource("customers.csv")
);

reader.setLineMapper(lineMapper);

reader.setLinesToSkip(1);
```

이 코드는 각 구성 요소를 직접 생성하고 연결하기 때문에 내부 구조를 이해하는 데 유용합니다.

하지만 일반적인 CSV 파일을 처리할 때는 반복적인 설정이 많아질 수 있습니다.

FlatFileItemReaderBuilder를 사용하면 이러한 설정을 간소화할 수 있습니다.

```java
return new FlatFileItemReaderBuilder<Customer>()
        .name("customerReader")
        .resource(
                new ClassPathResource("customers.csv")
        )
        .linesToSkip(1)
        .delimited()
        .delimiter(",")
        .names(
                "name",
                "age",
                "year"
        )
        .fieldSetMapper(
                new CustomerFieldSetMapper()
        )
        .build();
```

위 코드는 Spring Batch가 제공하는 Builder API를 이용하여 FlatFileItemReader를 생성합니다.

직접 DefaultLineMapper를 구성하지 않아도 Builder가 필요한 매핑 구조를 생성할 수 있습니다.

---

### FlatFileItemReaderBuilder의 주요 API

| 메서드 | 설명 |
|---|---|
| `name()` | Reader 이름 설정 |
| `resource()` | 읽을 파일 지정 |
| `encoding()` | 파일 인코딩 지정 |
| `linesToSkip()` | 파일 상단에서 건너뛸 줄 수 지정 |
| `delimited()` | 구분자 기반 파일 처리 설정 |
| `delimiter()` | 구분자 지정 |
| `names()` | 토큰에 부여할 필드명 지정 |
| `fieldSetMapper()` | 직접 구현한 FieldSetMapper 등록 |
| `targetType()` | 자동으로 매핑할 객체 타입 지정 |
| `lineTokenizer()` | 별도 구성한 Tokenizer 등록 |
| `lineMapper()` | 별도 구성한 LineMapper 등록 |
| `strict()` | 설정 대상에 따른 검증 정책 |
| `saveState()` | ExecutionContext에 Reader 상태 저장 |
| `build()` | FlatFileItemReader 생성 |

여기서 `fieldSetMapper()`와 `targetType()`의 차이가 중요합니다.

두 메서드는 모두 Java 객체로 데이터를 변환하기 위한 설정이지만 사용 목적이 다릅니다.

`fieldSetMapper()`는 직접 구현한 매핑 로직을 사용합니다.

`targetType()`은 Spring Batch가 제공하는 기본 FieldSetMapper를 사용하여 객체를 자동으로 매핑합니다.

이 차이를 실제 코드로 살펴보겠습니다.

---

### 예제 1. Custom FieldSetMapper를 이용한 수동 매핑

먼저 직접 구현한 FieldSetMapper를 FlatFileItemReaderBuilder에 등록하는 방법입니다.

#### 1. CSV 파일 생성

`src/main/resources/customers.csv` 파일을 생성하겠습니다.

```csv
name,age,year
user1,30,2001
user2,29,2002
user3,28,2003
user4,27,2004
user5,26,2005
user6,25,2006
user7,24,2007
user8,23,2008
user9,22,2009
user10,21,2010
```

파일에는 헤더를 제외하고 총 10건의 데이터가 존재합니다.

각 필드는 쉼표로 구분되어 있습니다.

#### 2. Customer 객체 생성

먼저 데이터를 매핑할 Customer 객체를 생성합니다.

```java
package com.example.batch;

public class Customer {

    private String name;

    private int age;

    private String year;

    public Customer() {
    }

    public Customer(
            String name,
            int age,
            String year
    ) {
        this.name = name;
        this.age = age;
        this.year = year;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public int getAge() {
        return age;
    }

    public void setAge(int age) {
        this.age = age;
    }

    public String getYear() {
        return year;
    }

    public void setYear(String year) {
        this.year = year;
    }

    @Override
    public String toString() {

        return "Customer{" +
                "name='" + name + '\'' +
                ", age=" + age +
                ", year='" + year + '\'' +
                '}';
    }
}
```

Customer는 CSV 파일의 세 가지 데이터를 저장합니다.

```text
name
age
year
```

매핑 대상 객체의 필드명은 CSV 파일에 정의한 컬럼명과 동일하게 구성했습니다.

---

#### 3. CustomerFieldSetMapper 구현

다음으로 FieldSetMapper를 직접 구현합니다.

Spring Batch 6.x 기준으로 Item 관련 패키지는 `org.springframework.batch.infrastructure.item` 아래에 위치합니다.

```java
package com.example.batch;

import org.springframework.batch.infrastructure.item.file.mapping.FieldSetMapper;
import org.springframework.batch.infrastructure.item.file.transform.FieldSet;

public class CustomerFieldSetMapper
        implements FieldSetMapper<Customer> {

    @Override
    public Customer mapFieldSet(FieldSet fieldSet) {

        String name = fieldSet.readString("name");

        int age = fieldSet.readInt("age");

        String year = fieldSet.readString("year");

        return new Customer(
                name,
                age,
                year
        );
    }
}
```

여기서는 각 필드를 이름으로 조회합니다.

```java
fieldSet.readString("name");
```

```java
fieldSet.readInt("age");
```

```java
fieldSet.readString("year");
```

이러한 방식은 숫자 인덱스를 사용하는 것보다 각 필드의 의미가 명확합니다.

또한 직접 구현한 FieldSetMapper에서는 단순한 값 매핑 외에도 추가적인 변환 작업을 수행할 수 있습니다.

예를 들어 다음과 같은 작업입니다.

```java
String name = fieldSet.readString("name")
        .trim()
        .toUpperCase();
```

이름에서 앞뒤 공백을 제거하고 대문자로 변환할 수 있습니다.

또는 특정 값을 다른 형식으로 변환하는 로직을 추가할 수도 있습니다.

다만 복잡한 비즈니스 규칙은 가능하면 ItemProcessor에 분리하고, FieldSetMapper는 파일 데이터를 객체로 매핑하는 역할에 집중하도록 설계하는 것이 좋습니다.

---

#### 4. FlatFileItemReaderBuilder 설정

이제 Builder를 이용하여 Reader를 생성합니다.

```java
package com.example.batch;

import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.infrastructure.item.file.FlatFileItemReader;
import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

@Configuration
public class CustomerReaderConfig {

    @Bean
    @StepScope
    public FlatFileItemReader<Customer> customerReader() {

        return new FlatFileItemReaderBuilder<Customer>()
                .name("customerReader")
                .resource(
                        new ClassPathResource("customers.csv")
                )
                .encoding("UTF-8")
                .linesToSkip(1)
                .delimited()
                .delimiter(",")
                .names(
                        "name",
                        "age",
                        "year"
                )
                .fieldSetMapper(
                        new CustomerFieldSetMapper()
                )
                .saveState(true)
                .build();
    }
}
```

여기서 각 설정의 역할을 살펴보겠습니다.

##### name()

```java
.name("customerReader")
```

Reader의 이름을 지정합니다.

이 이름은 ExecutionContext에 읽기 상태를 저장할 때 사용하는 키를 구분하는 데 활용됩니다.

Spring Batch 6.1부터는 Builder가 기본 이름을 사용할 수 있도록 개선되었지만, 운영 환경에서는 Reader의 역할을 나타내는 명확한 이름을 지정하는 것이 좋습니다.

##### resource()

```java
.resource(
        new ClassPathResource("customers.csv")
)
```

읽어야 할 파일을 지정합니다.

`ClassPathResource`는 클래스패스에 존재하는 파일을 읽을 때 사용합니다.

##### linesToSkip()

```java
.linesToSkip(1)
```

파일 상단의 첫 번째 줄을 건너뜁니다.

이번 CSV 파일의 첫 번째 줄은 다음과 같습니다.

```csv
name,age,year
```

이 줄은 실제 Customer 데이터가 아니라 컬럼명입니다.

따라서 첫 번째 줄을 건너뛰고 두 번째 줄부터 데이터를 읽습니다.

##### delimited()

```java
.delimited()
```

구분자 기반 토큰화 방식을 사용하도록 설정합니다.

내부적으로 DelimitedLineTokenizer를 사용하게 됩니다.

##### delimiter()

```java
.delimiter(",")
```

쉼표를 구분자로 설정합니다.

##### names()

```java
.names(
        "name",
        "age",
        "year"
)
```

토큰화된 필드에 이름을 지정합니다.

이 설정은 실제 CSV 파일의 헤더를 자동으로 읽어 필드명을 분석하는 기능이 아닙니다.

개발자가 지정한 이름을 **파일에 존재하는 컬럼 순서대로 매핑하는 설정**입니다.

따라서 파일의 컬럼 순서가 다음과 같다면 문제가 발생할 수 있습니다.

```csv
name,year,age
```

하지만 Reader에는 다음과 같이 설정한 경우입니다.

```java
.names(
        "name",
        "age",
        "year"
)
```

두 번째와 세 번째 컬럼의 의미가 달라지기 때문에 잘못된 값이 매핑될 수 있습니다.

따라서 실제 운영 환경에서는 파일의 헤더 구조를 검증하는 것이 좋습니다.

##### fieldSetMapper()

```java
.fieldSetMapper(
        new CustomerFieldSetMapper()
)
```

직접 구현한 FieldSetMapper를 등록합니다.

따라서 파일의 각 레코드를 Customer 객체로 변환할 때 우리가 작성한 매핑 로직이 실행됩니다.

---

### 실행 과정 분석

FlatFileItemReaderBuilder로 Reader를 구성하면 내부적으로 필요한 매핑 구조가 만들어집니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["FlatFileItemReaderBuilder"] --> B["FlatFileItemReader 생성"]

    A --> C["DelimitedLineTokenizer 구성"]
    A --> D["CustomerFieldSetMapper 등록"]

    C --> E["DefaultLineMapper"]
    D --> E

    E --> B

    B --> F["customers.csv 읽기"]
    F --> G["Customer 객체 반환"]
```

실제 데이터를 읽을 때의 호출 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as FlatFileItemReader
    participant Mapper as DefaultLineMapper
    participant Tokenizer as DelimitedLineTokenizer
    participant FieldMapper as CustomerFieldSetMapper

    Step->>Reader: read()

    Reader->>Reader: CSV 한 줄 읽기

    Reader->>Mapper: mapLine("user1,30,2001", lineNumber)

    Mapper->>Tokenizer: tokenize("user1,30,2001")

    Tokenizer-->>Mapper: FieldSet

    Mapper->>FieldMapper: mapFieldSet(fieldSet)

    FieldMapper-->>Mapper: Customer 객체

    Mapper-->>Reader: Customer 객체

    Reader-->>Step: Customer 객체
```

이 구조를 통해 알 수 있는 것은 Builder가 내부 동작 방식을 변경하는 것이 아니라, **기존에 직접 구성했던 객체들의 연결 과정을 간소화한다는 것**입니다.

---

### 예제 2. BeanWrapperFieldSetMapper를 이용한 자동 매핑

앞에서는 CustomerFieldSetMapper를 직접 구현했습니다.

하지만 CSV 파일의 필드명과 Java 객체의 속성명이 일치한다면 별도의 FieldSetMapper를 직접 구현하지 않고도 매핑할 수 있습니다.

Spring Batch는 이를 위해 `BeanWrapperFieldSetMapper`를 제공합니다.

#### BeanWrapperFieldSetMapper란?

BeanWrapperFieldSetMapper는 FieldSet에 저장된 필드명과 JavaBean의 속성명을 비교하여 자동으로 값을 설정하는 구현체입니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```csv
user1,30,2001
```

Tokenizer를 통해 다음과 같은 FieldSet이 생성됩니다.

```text
FieldSet

name = "user1"
age  = "30"
year = "2001"
```

BeanWrapperFieldSetMapper는 이 데이터를 Customer 객체에 매핑합니다.

```text
FieldSet
    │
    ├── name = "user1"
    ├── age  = "30"
    └── year = "2001"
    │
    ▼
BeanWrapperFieldSetMapper
    │
    ▼
Customer
    │
    ├── setName("user1")
    ├── setAge(30)
    └── setYear("2001")
```

이처럼 객체의 Setter를 이용하여 자동으로 데이터를 매핑할 수 있습니다.

#### 자동 매핑을 위한 조건

BeanWrapperFieldSetMapper를 사용하려면 일반적으로 다음 조건을 만족해야 합니다.

| 조건 | 설명 |
|---|---|
| 객체 생성 | 기본 생성자로 객체를 생성할 수 있어야 함 |
| 속성 접근 | Setter 또는 적절한 바인딩 방식 제공 |
| 필드명 | FieldSet의 이름과 객체 속성이 대응해야 함 |
| 타입 변환 | 문자열을 대상 속성의 타입으로 변환할 수 있어야 함 |
| 중복 필드 | 서로 다른 컬럼명이 동일한 속성으로 잘못 매핑되지 않아야 함 |

예제에서 작성한 Customer 클래스는 기본 생성자와 Setter를 가지고 있으므로 BeanWrapperFieldSetMapper를 사용하는 데 적합합니다.

반면 불변 객체나 Java Record는 일반적인 JavaBean과 생성 방식이 다릅니다.

이러한 경우에는 RecordFieldSetMapper 또는 직접 구현한 FieldSetMapper를 사용하는 것이 적절합니다.

---

### targetType()을 이용한 자동 매핑

FlatFileItemReaderBuilder에서는 `targetType()`을 이용하여 자동 매핑할 객체 타입을 지정할 수 있습니다.

기존 Reader 설정을 다음과 같이 간소화할 수 있습니다.

```java
@Bean
@StepScope
public FlatFileItemReader<Customer> customerReader() {

    return new FlatFileItemReaderBuilder<Customer>()
            .name("customerReader")
            .resource(
                    new ClassPathResource("customers.csv")
            )
            .encoding("UTF-8")
            .linesToSkip(1)
            .delimited()
            .delimiter(",")
            .names(
                    "name",
                    "age",
                    "year"
            )
            .targetType(Customer.class)
            .saveState(true)
            .build();
}
```

기존 코드와 비교해 보겠습니다.

#### Custom FieldSetMapper 사용

```java
.fieldSetMapper(
        new CustomerFieldSetMapper()
)
```

개발자가 직접 정의한 매핑 로직을 사용합니다.

#### targetType 사용

```java
.targetType(Customer.class)
```

Spring Batch가 대상 타입에 적합한 기본 FieldSetMapper를 구성합니다.

일반적인 JavaBean 타입이라면 BeanWrapperFieldSetMapper를 사용할 수 있습니다.

Java Record 타입이라면 RecordFieldSetMapper를 사용하는 방식이 지원됩니다.

즉, `targetType()`을 사용하면 단순한 필드 매핑을 위해 별도의 클래스를 작성할 필요가 줄어듭니다.

---

### fieldSetMapper()와 targetType()의 차이

두 메서드의 차이를 정리하면 다음과 같습니다.

| 구분 | fieldSetMapper() | targetType() |
|---|---|---|
| 매핑 방식 | 직접 구현한 Mapper | 기본 Mapper 자동 구성 |
| 매핑 로직 | 개발자가 정의 | Spring Batch가 처리 |
| 코드량 | 상대적으로 많음 | 상대적으로 적음 |
| 커스텀 변환 | 유연하게 구현 가능 | 기본 타입 변환 중심 |
| 복잡한 비즈니스 규칙 | 별도 구현 가능 | 별도의 Processor 사용 권장 |
| 주요 활용 | 복잡한 파일 형식 | 일반적인 CSV 및 JavaBean 매핑 |

일반적인 CSV 파일에서는 targetType을 사용하는 것이 간단합니다.

하지만 다음과 같은 상황에서는 직접 FieldSetMapper를 구현하는 것이 적절할 수 있습니다.

- CSV 컬럼명과 객체 속성명이 크게 다른 경우
- 여러 컬럼을 조합하여 하나의 필드를 생성해야 하는 경우
- 특정 컬럼의 값에 따라 서로 다른 객체를 생성해야 하는 경우
- 날짜 및 숫자 형식에 별도의 변환 정책이 필요한 경우
- 파일의 데이터 구조가 복잡한 경우

다만 객체 변환과 실제 비즈니스 로직은 가능한 한 구분하는 것이 좋습니다.

FieldSetMapper는 파일 데이터를 객체로 변환하는 데 집중하고, 비즈니스 조건 검증이나 계산은 ItemProcessor에서 수행하도록 설계하면 책임이 명확해집니다.

---

### Spring Batch 6.1에서 변경된 Builder API

Spring Batch 6.1에서는 FlatFileItemReaderBuilder의 잘못된 설정 조합을 제한하는 방식이 개선되었습니다.

기존에는 다음과 같은 설정이 가능했습니다.

```java
new FlatFileItemReaderBuilder<Customer>()
        .name("customerReader")
        .resource(resource)
        .lineTokenizer(tokenizer)
        .targetType(Customer.class)
        .fieldSetMapper(new CustomerFieldSetMapper())
        .build();
```

하지만 `targetType()`과 `fieldSetMapper()`는 서로 다른 매핑 전략을 선택하는 API입니다.

두 메서드를 동시에 사용하는 것은 의도한 매핑 방식이 불명확해질 수 있는 설정입니다.

Spring Batch 6.0에서는 이러한 잘못된 조합이 컴파일되더라도 Builder의 검증 과정에서 예외가 발생할 수 있었습니다.

Spring Batch 6.1에서는 Builder의 단계별 반환 타입을 개선하여 일부 잘못된 조합을 컴파일 시점에 제한합니다.

따라서 다음 두 가지 방식 중 하나를 선택해야 합니다.

**직접 매핑**

```java
return new FlatFileItemReaderBuilder<Customer>()
        .name("customerReader")
        .resource(resource)
        .delimited()
        .names("name", "age", "year")
        .fieldSetMapper(new CustomerFieldSetMapper())
        .build();
```

**자동 매핑**

```java
return new FlatFileItemReaderBuilder<Customer>()
        .name("customerReader")
        .resource(resource)
        .delimited()
        .names("name", "age", "year")
        .targetType(Customer.class)
        .build();
```

이러한 변화는 Builder의 설정 오류를 더 이른 시점에 발견하도록 돕습니다.

---

### 예제 3. Chunk 기반으로 CSV 데이터 처리하기

이번에는 FlatFileItemReaderBuilder를 이용하여 CSV 파일을 읽고, Chunk 단위로 데이터를 출력하는 전체 예제를 구성하겠습니다.

Spring Batch 6.1을 기준으로 작성합니다.

#### 전체 처리 요구사항

`customers.csv` 파일에는 10개의 Customer 데이터가 있습니다.

Chunk Size는 5로 설정합니다.

따라서 정상적인 처리 과정에서는 실제 데이터를 포함한 두 개의 Chunk가 생성됩니다.

```text
customers.csv
     │
     ▼
FlatFileItemReader
     │
     ▼
Customer 객체 10건
     │
     ▼
Chunk Size = 5
     │
     ├── Chunk 1
     │      └── user1 ~ user5
     │
     └── Chunk 2
            └── user6 ~ user10
```

이후 ItemWriter에서 Chunk에 포함된 데이터를 출력합니다.

#### 전체 Job 및 Step 설정

다음 코드는 `Customer` 클래스가 앞에서 정의되어 있고, `customers.csv` 파일이 클래스패스에 존재하는 환경을 기준으로 합니다.

```java
package com.example.batch;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.file.FlatFileItemReader;

import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.ClassPathResource;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder("customerJob", jobRepository)
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            FlatFileItemReader<Customer> customerReader,
            ItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder("customerStep", jobRepository)
                .<Customer, Customer>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public FlatFileItemReader<Customer> customerReader() {

        return new FlatFileItemReaderBuilder<Customer>()
                .name("customerReader")
                .resource(
                        new ClassPathResource("customers.csv")
                )
                .encoding("UTF-8")
                .linesToSkip(1)
                .delimited()
                .delimiter(",")
                .names(
                        "name",
                        "age",
                        "year"
                )
                .targetType(Customer.class)
                .saveState(true)
                .build();
    }

    @Bean
    public ItemWriter<Customer> customerWriter() {

        return chunk -> {

            System.out.println(
                    "WRITE CHUNK SIZE: " + chunk.size()
            );

            for (Customer customer : chunk) {

                System.out.println(
                        "WRITE: " + customer
                );
            }
        };
    }
}
```

여기서는 JobRepository와 PlatformTransactionManager가 이미 구성되어 있다고 가정합니다.

또한 ItemWriter는 데이터베이스에 저장하지 않고 로그만 출력합니다.

실제 운영 환경에서는 저장 목적에 맞는 ItemWriter를 사용해야 합니다.

---

### 실행 결과

전체 데이터는 10건이고 Chunk Size는 5입니다.

따라서 다음과 같은 흐름으로 처리됩니다.

#### 첫 번째 Chunk

FlatFileItemReader가 CSV 파일에서 5개의 데이터를 읽습니다.

```text
user1,30,2001
user2,29,2002
user3,28,2003
user4,27,2004
user5,26,2005
```

각 데이터는 Customer 객체로 변환됩니다.

```text
Customer{name='user1', age=30, year='2001'}

Customer{name='user2', age=29, year='2002'}

Customer{name='user3', age=28, year='2003'}

Customer{name='user4', age=27, year='2004'}

Customer{name='user5', age=26, year='2005'}
```

Chunk Size에 도달하면 ItemWriter가 호출됩니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer{name='user1', age=30, year='2001'}
WRITE: Customer{name='user2', age=29, year='2002'}
WRITE: Customer{name='user3', age=28, year='2003'}
WRITE: Customer{name='user4', age=27, year='2004'}
WRITE: Customer{name='user5', age=26, year='2005'}
```

첫 번째 Chunk의 처리가 완료됩니다.

#### 두 번째 Chunk

다음으로 6번째부터 10번째 데이터까지 읽습니다.

```text
user6,25,2006
user7,24,2007
user8,23,2008
user9,22,2009
user10,21,2010
```

이후 두 번째 Chunk가 생성됩니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer{name='user6', age=25, year='2006'}
WRITE: Customer{name='user7', age=24, year='2007'}
WRITE: Customer{name='user8', age=23, year='2008'}
WRITE: Customer{name='user9', age=22, year='2009'}
WRITE: Customer{name='user10', age=21, year='2010'}
```

이후 더 이상 읽을 데이터가 없으면 FlatFileItemReader가 `null`을 반환합니다.

Spring Batch는 입력 종료를 확인한 후 Step을 완료합니다.

#### 실행 결과 정리

| Chunk | 읽은 데이터 | Writer 호출 | 처리 건수 |
|---|---|---|---:|
| Chunk 1 | user1 ~ user5 | 1회 | 5 |
| Chunk 2 | user6 ~ user10 | 1회 | 5 |
| 입력 종료 확인 | EOF | 실제 데이터 쓰기 없음 | 0 |

이러한 처리 과정에서 FlatFileItemReader는 Customer 객체를 하나씩 반환합니다.

반면 ItemWriter는 여러 Customer 객체가 포함된 Chunk를 전달받습니다.

따라서 FlatFileItemReaderBuilder로 Reader를 구성하더라도 기존 Spring Batch의 Chunk 처리 개념은 동일하게 적용됩니다.

---

### 구조 비교: 직접 구성과 Builder API

FlatFileItemReader를 사용하는 방법은 크게 두 가지로 구분할 수 있습니다.

#### 직접 구성하는 방식

```text
DelimitedLineTokenizer 생성
        │
        ▼
FieldSetMapper 생성
        │
        ▼
DefaultLineMapper 생성
        │
        ▼
LineMapper에 Tokenizer 등록
        │
        ▼
LineMapper에 FieldSetMapper 등록
        │
        ▼
FlatFileItemReader 생성
        │
        ▼
Reader에 Resource와 LineMapper 등록
```

개별 구성 요소를 직접 제어할 수 있다는 장점이 있습니다.

반면 설정 코드가 길어질 수 있습니다.

#### Builder API를 사용하는 방식

```text
FlatFileItemReaderBuilder
        │
        ├── name()
        │
        ├── resource()
        │
        ├── linesToSkip()
        │
        ├── delimited()
        │
        ├── names()
        │
        └── targetType()
        │
        ▼
build()
        │
        ▼
FlatFileItemReader 생성
```

Builder API는 필요한 설정을 선언적으로 표현할 수 있습니다.

따라서 일반적인 CSV 파일 처리에서는 Builder API가 더 간결하고 읽기 쉬운 코드를 제공할 수 있습니다.

#### 두 방식 비교

| 구분 | 직접 구성 | Builder API |
|---|---|---|
| 코드량 | 상대적으로 많음 | 상대적으로 적음 |
| 내부 구성 요소 | 직접 생성 | Builder가 구성 |
| 커스터마이징 | 유연함 | 제공 API 범위 내에서 가능 |
| 기본 매핑 | 별도 Mapper 설정 | targetType으로 간소화 |
| 가독성 | 내부 구조를 자세히 표현 | 설정 목적을 간결하게 표현 |
| 주요 활용 | 복잡한 매핑 구조 | 일반적인 파일 처리 |

결국 두 방식의 차이는 데이터 처리 원리가 아니라 **구성 요소를 생성하고 연결하는 방법**입니다.

---

### 실무에서의 활용

DelimitedLineTokenizer와 FlatFileItemReaderBuilder를 운영 환경에 적용할 때는 단순한 CSV 파일 읽기뿐 아니라 데이터 형식, 정합성, 장애 복구, 유지보수성을 함께 고려해야 합니다.

#### 1. 파일 형식을 명확한 데이터 계약으로 관리

외부 시스템에서 전달하는 CSV 파일은 컬럼명과 순서, 구분자, 인코딩 등이 명확하게 정의되어 있어야 합니다.

예를 들어 다음과 같은 형식을 사용할 수 있습니다.

| 항목 | 설정 |
|---|---|
| 파일명 | customers_YYYYMMDD.csv |
| 인코딩 | UTF-8 |
| 구분자 | 쉼표 |
| 헤더 | 1줄 |
| 컬럼 순서 | name, age, year |
| 예상 컬럼 수 | 3 |
| 빈 값 허용 | 별도 정책 정의 |

이러한 명세가 없다면 파일을 생성하는 시스템과 읽는 시스템이 데이터를 서로 다르게 해석할 가능성이 있습니다.

따라서 파일 처리 로직을 개발하기 전에 입력 데이터의 형식을 명확하게 정의하는 것이 중요합니다.

#### 2. names()와 실제 파일의 컬럼 순서 일치 여부 검증

`names()`는 CSV 파일의 헤더를 자동으로 분석하는 기능이 아닙니다.

설정한 순서대로 토큰에 이름을 지정합니다.

따라서 다음과 같은 설정을 사용한다면 다음을 의미합니다.

```java
.names(
        "name",
        "age",
        "year"
)
```

첫 번째 토큰을 name으로 해석합니다.

두 번째 토큰을 age로 해석합니다.

세 번째 토큰을 year로 해석합니다.

만약 파일의 컬럼 순서가 변경되면 잘못된 데이터가 매핑될 수 있습니다.

따라서 파일 헤더를 검증하여 예상한 컬럼명과 순서가 일치하는지 확인하는 것이 좋습니다.

#### 3. 자동 매핑이 적합한 상황과 수동 매핑이 필요한 상황 구분

단순한 JavaBean과 CSV 컬럼명이 일치하는 경우에는 targetType을 사용하는 방식이 간단합니다.

하지만 파일 컬럼과 객체 속성 사이에 복잡한 변환이 필요한 경우에는 FieldSetMapper를 직접 구현하는 것이 적절할 수 있습니다.

예를 들어 다음과 같은 CSV 파일이 있다고 가정하겠습니다.

```csv
first_name,last_name,age
Kim,Minsoo,30
```

이 데이터를 다음 객체에 매핑해야 한다면 별도의 변환이 필요할 수 있습니다.

```java
public class Customer {

    private String fullName;

    private int age;
}
```

여기서는 first_name과 last_name을 조합해야 합니다.

이러한 경우 Custom FieldSetMapper를 사용하면 변환 정책을 명확하게 표현할 수 있습니다.

#### 4. 타입 변환 오류와 토큰 개수 오류를 구분

CSV 파일에서 발생하는 오류는 크게 두 가지로 구분할 수 있습니다.

첫 번째는 파일 형식 자체가 잘못된 경우입니다.

```text
user1,30
```

예상한 컬럼 개수와 실제 컬럼 개수가 다릅니다.

두 번째는 컬럼 개수는 맞지만 값의 타입이 잘못된 경우입니다.

```text
user1,ABC,2001
```

두 오류는 원인과 처리 방법이 다릅니다.

토큰 개수 오류는 DelimitedLineTokenizer의 strict 설정과 관련됩니다.

반면 타입 변환 오류는 FieldSetMapper 또는 BeanWrapperFieldSetMapper의 변환 과정에서 발생합니다.

따라서 오류를 처리할 때는 어느 단계에서 발생했는지 구분하는 것이 중요합니다.

#### 5. strict(false)를 무조건 사용하지 않기

strict를 false로 설정하면 일부 형식 오류를 허용할 수 있습니다.

하지만 중요한 업무 데이터를 처리할 때 모든 형식 검증을 완화하는 것은 위험할 수 있습니다.

예를 들어 정산 파일에서 거래 금액이나 거래 ID가 누락되었다면 해당 데이터를 단순히 빈 값으로 처리해서는 안 될 수 있습니다.

따라서 파일 형식이 잘못되었을 때 전체 배치를 실패시킬 것인지, 특정 레코드를 제외할 것인지, 운영자 확인을 요청할 것인지 명확한 정책이 필요합니다.

특히 결제나 정산과 같이 데이터 정합성이 중요한 업무에서는 필수 필드의 누락을 엄격하게 처리하는 것이 적절합니다.

#### 6. ItemReader의 상태 저장과 재시작 가능성 고려

FlatFileItemReader는 ItemStream을 구현하므로 현재 읽기 위치를 ExecutionContext에 저장할 수 있습니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
.saveState(true)
```

배치가 중단되었다가 재시작하면 이전에 저장한 읽기 위치를 복원할 수 있습니다.

다만 파일의 내용이 변경되었다면 이전 위치를 그대로 복원하는 것이 안전하지 않을 수 있습니다.

따라서 재시작을 지원하는 배치에서는 파일의 변경 여부를 확인하는 것이 좋습니다.

파일명, 크기, 수정 시각, 체크섬 등을 활용할 수 있습니다.

#### 7. Chunk Size와 Reader의 처리 단위 구분

FlatFileItemReader는 한 번의 `read()` 호출에서 하나의 Item을 반환합니다.

반면 Chunk Size는 여러 Item을 하나의 처리 단위로 묶는 기준입니다.

예를 들어 Chunk Size가 100이라면 일반적인 처리 흐름에서 Reader의 `read()`가 반복 호출되어 100개의 Item을 구성합니다.

이후 ItemWriter가 Chunk 단위로 데이터를 전달받습니다.

따라서 Chunk Size를 100으로 설정했다고 해서 FlatFileItemReader가 파일의 100줄을 한 번에 읽어 반환하는 것은 아닙니다.

이러한 차이를 이해해야 메모리 사용량과 처리 성능을 정확하게 분석할 수 있습니다.

#### 8. ItemReader와 ItemProcessor의 역할 분리

FlatFileItemReader는 파일 데이터를 Java 객체로 변환하는 역할에 집중하는 것이 좋습니다.

예를 들어 정산 파일을 읽는다고 가정하겠습니다.

Reader에서는 파일의 컬럼을 정산 대상 객체로 매핑합니다.

Processor에서는 해당 객체를 이용하여 정산 금액을 계산하거나 유효성 검사를 수행합니다.

Writer에서는 계산된 데이터를 데이터베이스에 저장합니다.

```text
정산 CSV 파일
      │
      ▼
FlatFileItemReader
      │
      │ 문자열 → Java 객체
      ▼
ItemProcessor
      │
      │ 정산 정책 적용
      │ 수수료 계산
      ▼
ItemWriter
      │
      │ 최종 정산 데이터 저장
      ▼
Database
```

이러한 구조는 책임을 명확하게 분리하여 코드의 유지보수성을 높이는 데 도움이 됩니다.

#### 9. BeanWrapperFieldSetMapper의 자동 변환에 대한 검증

BeanWrapperFieldSetMapper는 필드명과 객체 속성명을 비교하여 데이터를 자동으로 매핑합니다.

하지만 자동으로 매핑된다고 해서 모든 값이 비즈니스적으로 올바르다는 의미는 아닙니다.

예를 들어 age가 정수로 정상 변환되더라도 음수 값이 들어올 수 있습니다.

```csv
user1,-10,2001
```

이 값은 타입 변환에는 성공하지만 비즈니스 요구사항에는 맞지 않을 수 있습니다.

따라서 자동 매핑 이후 ItemProcessor나 Validator를 이용하여 별도의 데이터 검증을 수행하는 것이 좋습니다.

#### 10. 대량 CSV 파일 처리 시 객체 생성 비용 확인

CSV 파일의 각 레코드는 Java 객체로 변환됩니다.

따라서 수백만 건 이상의 파일을 처리하는 경우 상당한 수의 객체가 생성될 수 있습니다.

이 과정에서 객체 생성 및 GC 비용이 발생할 수 있습니다.

물론 단순한 DTO 생성 자체가 반드시 성능 병목이라는 의미는 아닙니다.

실제 병목은 파일 읽기, 문자열 변환, 비즈니스 로직, 데이터베이스 저장 등 다양한 지점에서 발생할 수 있습니다.

따라서 성능 최적화가 필요하다면 먼저 실제 처리 시간을 측정한 후 병목 지점을 확인하는 것이 좋습니다.

#### 11. 컬럼명과 객체 속성명의 명명 규칙 통일

CSV 파일은 snake_case를 사용하고 Java 객체는 camelCase를 사용하는 경우가 있습니다.

예를 들어 다음과 같습니다.

```csv
customer_name,customer_age,join_year
```

Java 객체는 다음과 같이 정의할 수 있습니다.

```java
private String customerName;

private int customerAge;

private String joinYear;
```

BeanWrapperFieldSetMapper는 일부 이름 차이를 허용하는 매핑 기능을 제공하지만, 모든 명명 규칙 차이를 자동으로 안전하게 처리한다고 가정해서는 안 됩니다.

특히 유사한 이름의 필드가 여러 개 존재한다면 의도하지 않은 속성에 매핑될 가능성을 확인해야 합니다.

따라서 명확한 컬럼 매핑이 필요하다면 FieldSetMapper를 직접 구현하는 것이 적절할 수 있습니다.

#### 12. 자동 매핑과 수동 매핑의 테스트 분리

자동 매핑은 설정 코드가 간단하다는 장점이 있지만 실제 값이 올바른 속성에 들어가는지 확인해야 합니다.

특히 컬럼 순서나 필드명이 변경되는 상황을 테스트하는 것이 좋습니다.

예를 들어 다음과 같은 테스트를 구성할 수 있습니다.

```java
@Test
void csv_데이터를_Customer로_변환한다() throws Exception {

    DelimitedLineTokenizer tokenizer =
            new DelimitedLineTokenizer();

    tokenizer.setNames(
            "name",
            "age",
            "year"
    );

    FieldSet fieldSet = tokenizer.tokenize(
            "user1,30,2001"
    );

    CustomerFieldSetMapper mapper =
            new CustomerFieldSetMapper();

    Customer customer = mapper.mapFieldSet(fieldSet);

    assertEquals("user1", customer.getName());

    assertEquals(30, customer.getAge());

    assertEquals("2001", customer.getYear());
}
```

이 테스트는 CSV 데이터의 토큰화 및 객체 매핑 결과를 확인합니다.

자동 매핑을 사용하는 경우에도 동일한 입력 데이터가 올바른 Customer 객체로 변환되는지 검증하는 것이 좋습니다.

---

### DelimitedLineTokenizer와 FlatFileItemReaderBuilder의 핵심 구조 정리

전체 처리 과정을 다시 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["customers.csv"] --> B["FlatFileItemReader"]

    B --> C["한 줄 읽기"]

    C --> D["DefaultLineMapper"]

    D --> E["DelimitedLineTokenizer"]

    E --> F["문자열 토큰화"]

    F --> G["FieldSet"]

    G --> H{"매핑 방식 선택"}

    H -->|"fieldSetMapper()"| I["Custom FieldSetMapper"]

    H -->|"targetType()"| J["기본 FieldSetMapper"]

    I --> K["Customer 객체"]

    J --> K

    K --> L["Input Chunk"]

    L --> M["Chunk Size 충족"]

    M --> N["ItemProcessor"]

    N --> O["ItemWriter"]

    O --> P["Database / File"]
```

이 구조에서 중요한 것은 `DelimitedLineTokenizer`와 `FieldSetMapper`의 역할이 분리되어 있다는 것입니다.

DelimitedLineTokenizer는 문자열을 구분자 기준으로 분리합니다.

FieldSetMapper는 분리된 값을 Java 객체로 변환합니다.

FlatFileItemReaderBuilder는 이러한 구성 요소들을 생성하고 연결하는 과정을 간소화합니다.

따라서 Builder API를 사용하더라도 내부적으로 이루어지는 문자열 분석과 객체 매핑 과정은 동일한 개념을 기반으로 합니다.

---

### 정리

Spring Batch의 `DelimitedLineTokenizer`는 구분자로 나뉜 문자열을 필드별로 분리하여 FieldSet으로 변환하는 클래스입니다.

CSV 파일을 읽을 때는 쉼표와 같은 구분자를 기준으로 데이터를 토큰화하고, 생성된 FieldSet을 통해 각 필드의 값을 조회할 수 있습니다.

FieldSet은 인덱스 기반 조회뿐 아니라 이름 기반 조회도 지원합니다.

`names()`를 이용하여 각 필드에 이름을 지정하면 `readString("name")`과 같이 의미 있는 이름으로 값을 조회할 수 있습니다.

또한 `FlatFileItemReaderBuilder`를 사용하면 DelimitedLineTokenizer와 FieldSetMapper를 직접 생성하고 연결하는 과정을 간소화할 수 있습니다.

`fieldSetMapper()`를 사용하면 개발자가 직접 구현한 매핑 로직을 적용할 수 있습니다.

반면 `targetType()`을 사용하면 Spring Batch가 제공하는 기본 FieldSetMapper를 활용하여 데이터를 자동으로 매핑할 수 있습니다.

일반적인 JavaBean 객체를 사용하는 경우에는 BeanWrapperFieldSetMapper를 활용할 수 있으며, Java Record와 같은 불변 객체에는 RecordFieldSetMapper를 사용할 수 있습니다.

다만 자동 매핑을 사용하더라도 파일의 컬럼 순서와 타입, 데이터의 유효성을 별도로 확인해야 합니다.

실무에서는 단순히 CSV 파일을 Java 객체로 변환하는 기능뿐 아니라 입력 파일의 형식 검증, 잘못된 데이터 처리, 재시작 가능성, 중복 처리 방지 등을 함께 고려해야 합니다.

결국 중요한 것은 **파일을 읽는 기능과 문자열을 분석하는 기능, 객체로 변환하는 기능을 명확하게 구분하고 각각의 책임에 맞는 구성 요소를 사용하는 것**입니다.

#### 한 줄 요약

**DelimitedLineTokenizer는 구분자 기반 문자열을 FieldSet으로 변환하고, FlatFileItemReaderBuilder는 Tokenizer와 FieldSetMapper의 구성을 간소화하며, targetType()을 사용하면 별도의 매핑 클래스를 작성하지 않고도 CSV 데이터를 Java 객체로 변환할 수 있습니다.**

## FlatFileItemReader - FixedLengthTokenizer


### Spring Batch FixedLengthTokenizer의 개념과 내부 구조 및 고정 길이 파일 처리 방법

Spring Batch는 CSV, TXT와 같은 텍스트 파일을 읽고 Java 객체로 변환하기 위해 `FlatFileItemReader`를 제공합니다.

FlatFileItemReader는 파일에서 하나의 레코드를 읽고, `LineMapper`를 통해 해당 데이터를 Java 객체로 변환하는 구조를 가지고 있습니다.

이때 파일의 각 레코드를 분석하는 방법은 데이터 형식에 따라 달라집니다.

대표적으로 다음 두 가지 방식이 있습니다.

1. 구분자 기반 처리: `DelimitedLineTokenizer`
2. 고정 길이 기반 처리: `FixedLengthTokenizer`

구분자 기반 처리는 쉼표나 세미콜론처럼 특정 문자를 기준으로 데이터를 분리합니다.

반면 고정 길이 기반 처리는 **각 필드가 차지하는 문자 위치를 미리 정의하고, 해당 위치를 기준으로 데이터를 분리합니다.**

예를 들어 다음과 같은 문자열이 있다고 가정하겠습니다.

```text
0000A100002016
```

문자열에는 별도의 구분자가 존재하지 않습니다.

하지만 다음과 같은 규칙을 알고 있다면 데이터를 분리할 수 있습니다.

| 필드 | 시작 위치 | 종료 위치 | 길이 | 데이터 |
|---|---:|---:|---:|---|
| productCode | 1 | 5 | 5 | 0000A |
| price | 6 | 10 | 5 | 10000 |
| year | 11 | 14 | 4 | 2016 |

각 필드의 위치가 고정되어 있으므로 구분자가 없어도 데이터를 추출할 수 있습니다.

Spring Batch는 이러한 작업을 수행하기 위해 `FixedLengthTokenizer`를 제공합니다.

이번에는 FixedLengthTokenizer의 내부 구조와 Range 설정 방식, 실제 파일 처리 과정, Builder API를 이용한 구현 방법, 열린 범위와 예외 처리까지 자세히 살펴보겠습니다.

---

### FixedLengthTokenizer란?

#### 기본 개념

`FixedLengthTokenizer`는 하나의 문자열을 사용자가 지정한 고정 길이 범위에 따라 분리하여 `FieldSet`으로 변환하는 클래스입니다.

예를 들어 다음과 같은 문자열이 있다고 가정하겠습니다.

```text
ABCDE
```

이 데이터를 다음 규칙으로 분리하려고 합니다.

- 첫 번째 필드: 1~3번째 문자
- 두 번째 필드: 4~5번째 문자

그러면 다음과 같은 결과가 만들어집니다.

```text
원본 문자열

ABCDE
│  │
ABC DE
 │   │
 ▼   ▼
첫 번째 필드: ABC
두 번째 필드: DE
```

Java 코드에서는 다음과 같이 범위를 지정할 수 있습니다.

```java
new Range(1, 3);

new Range(4, 5);
```

FixedLengthTokenizer는 해당 범위를 기준으로 문자열을 분리합니다.

결과적으로 다음과 같은 FieldSet이 생성됩니다.

```text
FieldSet

[0] = "ABC"
[1] = "DE"
```

이러한 방식은 별도의 구분자 없이 고정된 위치에 데이터를 저장하는 파일을 처리할 때 유용합니다.

#### 주요 특징

| 특징 | 설명 |
|---|---|
| 처리 대상 | 고정 길이 형식의 텍스트 파일 |
| 입력 데이터 | String |
| 출력 데이터 | FieldSet |
| 구분 기준 | Range에 정의된 문자 위치 |
| 필드명 지정 | `setNames()` |
| 범위 지정 | `setColumns()` |
| 열린 범위 지원 | `Range(min)` |
| 길이 검증 | `strict` 설정 |
| 주요 사용처 | 금융 전문, 정산 파일, 레거시 데이터 연동 |

FixedLengthTokenizer 역시 LineTokenizer 인터페이스를 구현하므로, DelimitedLineTokenizer와 동일하게 `FieldSet`을 반환합니다.

따라서 문자열을 분리하는 방법은 다르지만 이후의 객체 매핑 과정은 동일합니다.

---

### 왜 FixedLengthTokenizer를 사용하는가?

#### 1. 구분자가 없는 파일을 처리하기 위해

일반적인 CSV 파일은 다음과 같은 구조를 가집니다.

```csv
user1,1974,48
```

쉼표를 기준으로 각 필드를 구분할 수 있습니다.

하지만 다음과 같은 데이터에는 구분자가 없습니다.

```text
user1197448
```

이 데이터는 외부에서 정해진 형식을 알고 있지 않다면 각 값의 경계를 파악하기 어렵습니다.

그러나 다음 규칙이 정의되어 있다면 데이터를 구분할 수 있습니다.

| 필드 | 길이 |
|---|---:|
| name | 5 |
| year | 4 |
| age | 2 |

이러한 규칙을 적용하면 다음과 같이 분리할 수 있습니다.

```text
user1197448
│   │   │
user1 1974 48
```

FixedLengthTokenizer는 각 필드의 위치를 기준으로 문자열을 분리하므로 이러한 파일을 처리할 수 있습니다.

#### 2. 외부 시스템과 정해진 형식으로 데이터를 교환하기 위해

금융, 결제, 정산 및 레거시 시스템에서는 고정 길이 형식의 데이터를 사용하는 경우가 있습니다.

예를 들어 다음과 같은 전문 형식이 있다고 가정하겠습니다.

| 항목 | 길이 | 설명 |
|---|---:|---|
| 거래 ID | 12 | 거래 식별자 |
| 거래 금액 | 10 | 거래 금액 |
| 거래 일자 | 8 | YYYYMMDD |
| 거래 상태 | 2 | 상태 코드 |

각 필드의 길이가 고정되어 있다면 데이터는 다음과 같은 구조로 전달될 수 있습니다.

```text
00000001234500001000002026120100
```

이러한 데이터는 구분자를 사용하지 않기 때문에 일반적인 CSV 파서로 처리하기 어렵습니다.

FixedLengthTokenizer를 사용하면 미리 정의된 위치에 따라 각 값을 추출할 수 있습니다.

다만 실제 금융 전문에서는 문자 길이가 아니라 **바이트 길이**를 기준으로 필드 크기를 정하는 경우도 있으므로 파일 명세를 반드시 확인해야 합니다.

#### 3. 문자열 분리와 객체 매핑을 분리하기 위해

FixedLengthTokenizer는 데이터를 분리하는 작업만 담당합니다.

실제 Java 객체로 변환하는 작업은 FieldSetMapper가 수행합니다.

```text
고정 길이 문자열
       │
       ▼
FixedLengthTokenizer
       │
       ▼
FieldSet
       │
       ▼
FieldSetMapper
       │
       ▼
Java 객체
```

이러한 구조에서는 파일 형식에 대한 책임과 Java 객체 매핑에 대한 책임이 분리됩니다.

따라서 파일의 각 필드 길이가 변경되더라도 Range 설정을 수정하여 대응할 수 있습니다.

---

### FixedLengthTokenizer의 클래스 구조

FixedLengthTokenizer는 `AbstractLineTokenizer`를 상속하는 클래스입니다.

전체 구조는 다음과 같습니다.

```mermaid
classDiagram
    class LineTokenizer {
        <<interface>>
        +tokenize(String line) FieldSet
    }

    class AbstractLineTokenizer {
        -String[] names
        -boolean strict
        -FieldSetFactory fieldSetFactory
        +setNames(String[] names)
        +setStrict(boolean strict)
        +tokenize(String line) FieldSet
    }

    class FixedLengthTokenizer {
        -Range[] ranges
        -int maxRange
        -boolean open
        +setColumns(Range... ranges)
        +doTokenize(String line)
    }

    class Range {
        -int min
        -int max
        +getMin() int
        +getMax() int
        +hasMaxValue() boolean
    }

    LineTokenizer <|.. AbstractLineTokenizer
    AbstractLineTokenizer <|-- FixedLengthTokenizer
    FixedLengthTokenizer --> Range
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| LineTokenizer | 문자열을 FieldSet으로 변환하는 인터페이스 |
| AbstractLineTokenizer | 필드명, 검증, FieldSet 생성 등 공통 처리 |
| FixedLengthTokenizer | 고정 길이를 기준으로 문자열 분리 |
| Range | 각 필드의 시작 및 종료 위치 정의 |
| FieldSetFactory | 토큰화한 데이터로 FieldSet 생성 |
| FieldSet | 분리된 데이터 보관 및 조회 |

여기서 핵심은 `Range`입니다.

DelimitedLineTokenizer는 구분자 설정이 중요하지만 FixedLengthTokenizer는 **각 필드의 Range 설정이 가장 중요합니다.**

---

### Range 클래스의 개념과 역할

#### Range란?

`Range`는 데이터의 시작 위치와 종료 위치를 표현하는 클래스입니다.

FixedLengthTokenizer에서는 각 필드가 문자열의 어느 위치에 존재하는지 정의하는 데 사용합니다.

대표적인 생성자는 다음과 같습니다.

```java
new Range(int min, int max);
```

그리고 종료 위치가 없는 열린 범위를 나타내기 위해 다음 생성자도 제공합니다.

```java
new Range(int min);
```

두 생성자는 서로 다른 의미를 가집니다.

| 생성자 | 의미 |
|---|---|
| `new Range(1, 5)` | 1번째부터 5번째 문자까지 |
| `new Range(6, 9)` | 6번째부터 9번째 문자까지 |
| `new Range(10, 11)` | 10번째부터 11번째 문자까지 |
| `new Range(10)` | 10번째 문자부터 문자열 끝까지 |

#### Range는 1부터 시작한다

Java의 문자열 인덱스는 0부터 시작합니다.

하지만 Spring Batch의 Range는 **1부터 시작하는 위치**를 사용합니다.

예를 들어 다음과 같은 문자열이 있다고 가정하겠습니다.

```text
user1197448
```

문자의 위치를 표현하면 다음과 같습니다.

```text
문자 위치

 1 2 3 4 5 6 7 8 9 10 11
 │ │ │ │ │ │ │ │ │  │  │
 u s e r 1 1 9 7 4  4  8
```

각 필드의 범위는 다음과 같습니다.

```text
name : 1 ~ 5

year : 6 ~ 9

age  : 10 ~ 11
```

따라서 다음과 같이 설정합니다.

```java
new Range(1, 5);

new Range(6, 9);

new Range(10, 11);
```

이 설정을 적용하면 다음과 같이 데이터가 분리됩니다.

```text
원본

user1197448

       ↓

FixedLengthTokenizer

       ↓

name = "user1"

year = "1974"

age = "48"
```

#### Range의 종료 위치도 포함된다

`Range(1, 5)`는 첫 번째 문자부터 다섯 번째 문자까지 포함합니다.

즉, 총 5개의 문자를 읽습니다.

범위의 길이는 다음과 같이 계산할 수 있습니다.

```text
길이 = 종료 위치 - 시작 위치 + 1
```

예를 들어 다음과 같습니다.

```text
Range(1, 5)

5 - 1 + 1 = 5
```

```text
Range(6, 9)

9 - 6 + 1 = 4
```

```text
Range(10, 11)

11 - 10 + 1 = 2
```

따라서 전체 길이는 다음과 같습니다.

```text
5 + 4 + 2 = 11
```

이처럼 Range는 시작 위치와 종료 위치를 모두 포함하는 범위를 표현합니다.

---

### FixedLengthTokenizer의 주요 속성

FixedLengthTokenizer는 Range 설정을 바탕으로 문자열을 분석합니다.

대표적으로 다음과 같은 내부 상태를 관리합니다.

#### ranges

각 필드의 범위를 저장하는 배열입니다.

```java
Range[] ranges = {
        new Range(1, 5),
        new Range(6, 9),
        new Range(10, 11)
};
```

이 배열은 각 필드의 추출 위치를 정의합니다.

#### maxRange

설정된 Range를 분석하여 길이 검증에 사용하는 최대 범위 정보입니다.

예를 들어 다음과 같은 범위가 있다면 다음과 같습니다.

```java
new Range(1, 5);

new Range(6, 9);

new Range(10, 11);
```

가장 큰 종료 위치는 11입니다.

```text
maxRange = 11
```

FixedLengthTokenizer는 이러한 정보를 이용하여 입력 문자열의 길이가 예상한 형식과 일치하는지 검증할 수 있습니다.

단, 열린 범위가 존재한다면 일반적인 고정 종료 위치와 처리 방식이 달라집니다.

#### open

종료 위치가 정의되지 않은 범위가 존재하는지 판단하기 위한 내부 상태입니다.

예를 들어 다음과 같은 범위입니다.

```java
new Range(10);
```

이 경우에는 종료 위치가 정의되어 있지 않습니다.

따라서 10번째 문자부터 문자열 끝까지를 해당 필드로 읽습니다.

`open`과 `maxRange`는 일반적으로 개발자가 직접 설정하기보다, FixedLengthTokenizer가 Range 설정을 분석하면서 내부적으로 관리하는 값으로 이해하면 됩니다.

---

### FixedLengthTokenizer의 기본 사용 방법

먼저 FlatFileItemReader 없이 FixedLengthTokenizer만 사용하여 문자열을 분리해 보겠습니다.

#### 입력 데이터

```text
0000A100002016
```

이 데이터는 다음 세 가지 필드로 구성되어 있습니다.

| 필드명 | 범위 | 값 |
|---|---|---|
| productCode | 1~5 | 0000A |
| price | 6~10 | 10000 |
| year | 11~14 | 2016 |

#### Tokenizer 생성

```java
import org.springframework.batch.infrastructure.item.file.transform.FieldSet;
import org.springframework.batch.infrastructure.item.file.transform.FixedLengthTokenizer;
import org.springframework.batch.infrastructure.item.file.transform.Range;

public class FixedLengthTokenizerExample {

    public static void main(String[] args) {

        FixedLengthTokenizer tokenizer =
                new FixedLengthTokenizer();

        tokenizer.setColumns(
                new Range(1, 5),
                new Range(6, 10),
                new Range(11, 14)
        );

        tokenizer.setNames(
                "productCode",
                "price",
                "year"
        );

        FieldSet fieldSet = tokenizer.tokenize(
                "0000A100002016"
        );

        System.out.println(
                fieldSet.readString("productCode")
        );

        System.out.println(
                fieldSet.readInt("price")
        );

        System.out.println(
                fieldSet.readString("year")
        );
    }
}
```

#### 실행 결과

```text
0000A
10000
2016
```

코드를 단계별로 살펴보겠습니다.

#### 1. FixedLengthTokenizer 생성

```java
FixedLengthTokenizer tokenizer =
        new FixedLengthTokenizer();
```

고정 길이 방식으로 문자열을 토큰화하기 위한 객체를 생성합니다.

#### 2. Range 설정

```java
tokenizer.setColumns(
        new Range(1, 5),
        new Range(6, 10),
        new Range(11, 14)
);
```

각 필드의 위치를 정의합니다.

#### 3. 필드명 설정

```java
tokenizer.setNames(
        "productCode",
        "price",
        "year"
);
```

토큰화된 각 필드에 이름을 부여합니다.

이렇게 설정하면 FieldSet에서 숫자 인덱스 대신 필드명으로 값을 조회할 수 있습니다.

#### 4. 문자열 토큰화

```java
FieldSet fieldSet = tokenizer.tokenize(
        "0000A100002016"
);
```

설정한 Range에 따라 문자열을 분리하고 FieldSet을 반환합니다.

#### 5. FieldSet에서 데이터 조회

```java
fieldSet.readString("productCode");

fieldSet.readInt("price");

fieldSet.readString("year");
```

각 필드의 데이터를 조회합니다.

이처럼 FixedLengthTokenizer는 문자열을 고정된 위치 기준으로 분리하지만, 최종 결과는 DelimitedLineTokenizer와 동일한 FieldSet으로 표현됩니다.

---

### 열린 범위(Open-ended Range)란?

FixedLengthTokenizer의 중요한 특징 중 하나는 열린 범위를 지원한다는 점입니다.

열린 범위는 **시작 위치만 지정하고 종료 위치를 지정하지 않은 범위**입니다.

#### 일반적인 고정 범위

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
new Range(1, 5);

new Range(6, 9);

new Range(10, 11);
```

각 필드는 명확한 시작 위치와 종료 위치를 가집니다.

```text
1~5   → name

6~9   → year

10~11 → age
```

따라서 다음 문자열은 정상적으로 분리됩니다.

```text
user1197448
```

#### 마지막 범위를 열어두는 경우

이번에는 마지막 범위를 다음과 같이 변경하겠습니다.

```java
new Range(1, 5);

new Range(6, 9);

new Range(10);
```

마지막 범위에서 종료 위치를 제거했습니다.

이는 10번째 문자부터 문자열의 끝까지 읽겠다는 의미입니다.

예를 들어 다음과 같은 문자열이 있다면 다음과 같습니다.

```text
user1197448ABC
```

설정한 Range는 다음과 같습니다.

```text
name → 1~5

year → 6~9

age → 10~끝
```

따라서 토큰화 결과는 다음과 같습니다.

```text
name = "user1"

year = "1974"

age = "48ABC"
```

여기서 중요한 점이 있습니다.

**열린 범위는 남아 있는 문자열을 모두 읽기 때문에, 마지막 필드의 길이가 일정하지 않은 파일을 처리할 수 있습니다.**

하지만 원래 나이가 2자리여야 하는 파일이라면 이러한 설정은 잘못된 데이터를 허용할 수 있습니다.

예를 들어 age를 정수로 변환하려고 하면 다음과 같은 코드에서 문제가 발생할 수 있습니다.

```java
fieldSet.readInt("age");
```

`48ABC`는 정상적인 정수로 변환할 수 없기 때문입니다.

따라서 열린 범위는 파일 명세에서 마지막 필드의 길이가 가변적이라고 명시된 경우에 사용하는 것이 좋습니다.

---

### 열린 범위를 잘못 설정하면 발생하는 문제

열린 범위는 유용하지만 잘못 사용하면 데이터가 예상과 다르게 매핑될 수 있습니다.

예를 들어 다음 문자열을 생각해 보겠습니다.

```text
user1197448
```

정상적인 범위는 다음과 같습니다.

```java
new Range(1, 5);

new Range(6, 9);

new Range(10, 11);
```

하지만 다음과 같이 각 필드의 종료 위치를 모두 제거했다고 가정하겠습니다.

```java
new Range(1);

new Range(6);

new Range(10);
```

이 설정은 세 개의 필드가 각각 자신의 시작 위치부터 끝까지 읽도록 지정한 것입니다.

따라서 범위가 서로 겹칩니다.

```text
원본

user1197448

Range(1)

user1197448
───────────

Range(6)

197448
──────

Range(10)

48
──
```

이러한 범위 설정에서는 각 필드가 의도한 길이만큼 분리되지 않습니다.

예를 들어 다음과 같은 결과가 만들어질 수 있습니다.

```text
name = "user1197448"

year = "197448"

age = "48"
```

여기서 특히 주의해야 할 부분은 이러한 데이터가 모두 문자열로 처리되는 경우입니다.

숫자 변환 오류가 발생하지 않는다면 잘못된 값이 객체에 저장된 채 다음 처리 단계로 전달될 수 있습니다.

즉, **고정 길이 파일에서는 예외가 발생하지 않았다는 사실만으로 데이터가 올바르게 매핑되었다고 판단할 수 없습니다.**

따라서 각 Range의 시작 위치와 종료 위치를 정확하게 정의하고, 서로 겹치거나 누락된 영역이 없는지 검증해야 합니다.

---

### Range를 문자열 형식으로 표현하는 방법

Spring Batch는 Range를 문자열 형태로 표현하는 방식도 지원합니다.

대표적으로 다음과 같은 형식입니다.

```text
1-4
```

1번째부터 4번째 문자까지를 의미합니다.

```text
1-3,4-6,7
```

각 범위를 다음과 같이 정의합니다.

```text
1~3

4~6

7~끝
```

```text
1-2,4-5,7-10
```

범위를 다음과 같이 정의합니다.

```text
1~2

4~5

7~10
```

이러한 문자열 표현은 `RangeArrayPropertyEditor` 등을 통해 Range 배열로 변환할 수 있습니다.

다만 `FixedLengthTokenizer.setColumns()`에 문자열을 직접 전달하는 것은 아닙니다.

일반적인 Java 설정에서는 다음과 같이 Range 객체를 사용하는 것이 명확합니다.

```java
tokenizer.setColumns(
        new Range(1, 3),
        new Range(4, 6),
        new Range(7)
);
```

---

### FixedLengthTokenizer와 FlatFileItemReader의 관계

FixedLengthTokenizer는 독립적으로 사용할 수도 있지만, 실제 배치에서는 FlatFileItemReader와 함께 사용합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["고정 길이 TXT 파일"] --> B["FlatFileItemReader"]

    B --> C["파일에서 한 줄 읽기"]

    C --> D["DefaultLineMapper"]

    D --> E["FixedLengthTokenizer"]

    E --> F["Range를 기준으로 문자열 분리"]

    F --> G["FieldSet 생성"]

    G --> H["FieldSetMapper"]

    H --> I["Java 객체 생성"]

    I --> J["Input Chunk"]

    J --> K["ItemProcessor"]

    K --> L["ItemWriter"]
```

여기서 역할을 정확하게 구분해야 합니다.

FlatFileItemReader는 파일에서 데이터를 읽습니다.

DefaultLineMapper는 한 줄의 문자열을 Java 객체로 변환하는 과정을 조정합니다.

FixedLengthTokenizer는 지정한 범위를 기준으로 문자열을 분리합니다.

FieldSetMapper는 FieldSet을 Java 객체로 변환합니다.

따라서 FixedLengthTokenizer는 전체 파일 처리 과정 중 **문자열을 필드별로 분리하는 역할**을 담당합니다.

---

### 예제: 고정 길이 TXT 파일을 Customer 객체로 변환하기

이번에는 FlatFileItemReaderBuilder를 이용하여 고정 길이 파일을 처리하는 전체 예제를 살펴보겠습니다.

예제는 Spring Batch 6.1 기준으로 작성합니다.

#### 요구사항

다음과 같은 작업을 구현하겠습니다.

1. 고정 길이 형식의 TXT 파일을 생성합니다.
2. 파일에는 name, year, age 데이터가 포함됩니다.
3. 각 필드의 길이는 5자, 4자, 2자입니다.
4. FixedLengthTokenizer로 데이터를 분리합니다.
5. BeanWrapperFieldSetMapper를 이용하여 Customer 객체로 변환합니다.
6. Chunk Size를 5로 설정합니다.
7. ItemWriter에서 변환된 데이터를 출력합니다.

#### 프로젝트 구조

```text
project
 ├── data
 │   └── customers.txt
 │
 └── src
     └── main
         └── java
             └── com/example/batch
                 ├── Customer.java
                 └── CustomerBatchConfig.java
```

이번에는 ClassPathResource 대신 FileSystemResource를 사용하겠습니다.

따라서 `data/customers.txt` 파일은 애플리케이션의 실행 작업 디렉터리를 기준으로 접근합니다.

---

### 1. 고정 길이 TXT 파일 생성

먼저 `data/customers.txt` 파일을 생성합니다.

```text
NAME YEARAGE
user1197448
user2197547
user3197646
user4197745
user5197844
user6197943
user7198042
user8198141
user9198240
```

첫 번째 줄은 헤더입니다.

실제 데이터는 두 번째 줄부터 시작합니다.

고정 길이 데이터는 총 9건입니다.

각 데이터는 다음과 같은 구조로 구성되어 있습니다.

```text
user1197448
```

| 필드 | 길이 | 값 |
|---|---:|---|
| name | 5 | user1 |
| year | 4 | 1974 |
| age | 2 | 48 |

이후 나머지 데이터도 동일한 규칙을 따릅니다.

여기서 주의해야 할 점이 있습니다.

`user1`부터 `user9`까지는 모두 5자리 문자열입니다.

하지만 `user10`은 6자리 문자열입니다.

따라서 단순히 `user10`을 추가하면 고정 길이 형식이 깨집니다.

이러한 경우에는 파일 명세에 따라 이름을 잘라내거나 공백으로 채우는 등의 명확한 규칙이 필요합니다.

임의로 데이터를 잘라내면 원본 식별자가 손상될 수 있으므로 주의해야 합니다.

---

### 2. Customer 클래스 생성

TXT 파일에서 읽은 데이터를 저장할 Customer 객체를 생성합니다.

```java
package com.example.batch;

public class Customer {

    private String name;

    private String year;

    private int age;

    public Customer() {
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getYear() {
        return year;
    }

    public void setYear(String year) {
        this.year = year;
    }

    public int getAge() {
        return age;
    }

    public void setAge(int age) {
        this.age = age;
    }

    @Override
    public String toString() {

        return "Customer{" +
                "name='" + name + '\'' +
                ", year='" + year + '\'' +
                ", age=" + age +
                '}';
    }
}
```

이 클래스는 기본 생성자와 Setter를 가지고 있습니다.

따라서 BeanWrapperFieldSetMapper를 이용한 자동 매핑에 사용할 수 있습니다.

---

### 3. FlatFileItemReaderBuilder 설정

이번에는 Builder API를 이용하여 FixedLengthTokenizer를 설정하겠습니다.

```java
@Bean
@StepScope
public FlatFileItemReader<Customer> customerReader() {

    return new FlatFileItemReaderBuilder<Customer>()
            .name("customerFixedLengthReader")
            .resource(
                    new FileSystemResource(
                            "data/customers.txt"
                    )
            )
            .encoding("UTF-8")
            .linesToSkip(1)
            .fixedLength()
            .addColumns(new Range(1, 5))
            .addColumns(new Range(6, 9))
            .addColumns(new Range(10, 11))
            .names(
                    "name",
                    "year",
                    "age"
            )
            .targetType(Customer.class)
            .saveState(true)
            .build();
}
```

여기서 가장 중요한 부분은 다음 코드입니다.

```java
.fixedLength()
.addColumns(new Range(1, 5))
.addColumns(new Range(6, 9))
.addColumns(new Range(10, 11))
.names(
        "name",
        "year",
        "age"
)
```

각 메서드의 역할을 자세히 살펴보겠습니다.

#### fixedLength()

```java
.fixedLength()
```

고정 길이 방식으로 파일의 각 레코드를 분리하도록 설정합니다.

이 설정을 통해 FixedLengthTokenizer를 구성할 수 있는 Builder 단계로 이동합니다.

#### addColumns()

```java
.addColumns(new Range(1, 5))
```

첫 번째 필드의 범위를 설정합니다.

1번째부터 5번째 문자까지 읽습니다.

```java
.addColumns(new Range(6, 9))
```

두 번째 필드의 범위를 설정합니다.

6번째부터 9번째 문자까지 읽습니다.

```java
.addColumns(new Range(10, 11))
```

세 번째 필드의 범위를 설정합니다.

10번째부터 11번째 문자까지 읽습니다.

이렇게 세 번의 addColumns()를 호출하여 총 세 개의 범위를 등록했습니다.

#### columns()를 이용하는 방법

여러 범위를 한 번에 설정할 수도 있습니다.

```java
.fixedLength()
.columns(
        new Range(1, 5),
        new Range(6, 9),
        new Range(10, 11)
)
.names(
        "name",
        "year",
        "age"
)
```

`addColumns()`와 `columns()`는 모두 범위를 지정하기 위한 API입니다.

각 범위를 개별적으로 추가해야 한다면 addColumns()를 사용할 수 있습니다.

반면 전체 범위가 명확하게 정의되어 있다면 columns()를 이용하여 한 번에 설정할 수 있습니다.

#### names()

```java
.names(
        "name",
        "year",
        "age"
)
```

각 범위에 이름을 지정합니다.

첫 번째 Range는 name에 대응합니다.

두 번째 Range는 year에 대응합니다.

세 번째 Range는 age에 대응합니다.

따라서 FieldSet은 다음과 같은 데이터를 가지게 됩니다.

```text
FieldSet

name = "user1"

year = "1974"

age = "48"
```

#### targetType()

```java
.targetType(Customer.class)
```

FieldSet의 데이터를 Customer 객체로 자동 매핑하도록 설정합니다.

Customer 클래스의 필드명과 FieldSet의 이름이 대응하므로 BeanWrapperFieldSetMapper를 이용하여 값을 설정할 수 있습니다.

따라서 별도의 CustomerFieldSetMapper를 직접 구현하지 않아도 됩니다.

---

### 4. 전체 Job 및 Step 구성

지금까지 작성한 Reader를 이용하여 Job과 Step을 구성하겠습니다.

```java
package com.example.batch;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.file.FlatFileItemReader;
import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemReaderBuilder;
import org.springframework.batch.infrastructure.item.file.transform.Range;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.FileSystemResource;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder("customerJob", jobRepository)
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            FlatFileItemReader<Customer> customerReader,
            ItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder("customerStep", jobRepository)
                .<Customer, Customer>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public FlatFileItemReader<Customer> customerReader() {

        return new FlatFileItemReaderBuilder<Customer>()
                .name("customerFixedLengthReader")
                .resource(
                        new FileSystemResource(
                                "data/customers.txt"
                        )
                )
                .encoding("UTF-8")
                .linesToSkip(1)
                .fixedLength()
                .addColumns(new Range(1, 5))
                .addColumns(new Range(6, 9))
                .addColumns(new Range(10, 11))
                .names(
                        "name",
                        "year",
                        "age"
                )
                .targetType(Customer.class)
                .saveState(true)
                .build();
    }

    @Bean
    public ItemWriter<Customer> customerWriter() {

        return chunk -> {

            System.out.println(
                    "WRITE CHUNK SIZE: " + chunk.size()
            );

            for (Customer customer : chunk) {

                System.out.println(
                        "WRITE: " + customer
                );
            }
        };
    }
}
```

위 코드는 Spring Batch 6.x의 Item 관련 패키지를 사용합니다.

또한 JobRepository와 PlatformTransactionManager가 이미 구성되어 있다고 가정합니다.

이번 예제에서는 실제 데이터베이스 저장 대신 로그를 출력하도록 구성했습니다.

---

### 5. 실행 과정 분석

전체 데이터는 9건이고 Chunk Size는 5입니다.

따라서 실제 데이터를 포함하는 Chunk는 두 개입니다.

#### 첫 번째 Chunk

FlatFileItemReader는 파일에서 데이터를 한 건씩 읽습니다.

```text
user1197448
user2197547
user3197646
user4197745
user5197844
```

FixedLengthTokenizer는 각 레코드를 다음 범위로 분리합니다.

```text
1~5   → name

6~9   → year

10~11 → age
```

예를 들어 첫 번째 데이터는 다음과 같이 변환됩니다.

```text
원본

user1197448

       ↓

FixedLengthTokenizer

       ↓

FieldSet

name = "user1"
year = "1974"
age = "48"

       ↓

BeanWrapperFieldSetMapper

       ↓

Customer {
    name = "user1",
    year = "1974",
    age = 48
}
```

이 과정이 다섯 번 반복됩니다.

이후 Chunk Size에 도달하면 ItemWriter가 호출됩니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer{name='user1', year='1974', age=48}
WRITE: Customer{name='user2', year='1975', age=47}
WRITE: Customer{name='user3', year='1976', age=46}
WRITE: Customer{name='user4', year='1977', age=45}
WRITE: Customer{name='user5', year='1978', age=44}
```

첫 번째 Chunk의 처리가 완료됩니다.

#### 두 번째 Chunk

나머지 데이터는 4건입니다.

```text
user6197943
user7198042
user8198141
user9198240
```

이후 ItemWriter가 호출됩니다.

```text
WRITE CHUNK SIZE: 4

WRITE: Customer{name='user6', year='1979', age=43}
WRITE: Customer{name='user7', year='1980', age=42}
WRITE: Customer{name='user8', year='1981', age=41}
WRITE: Customer{name='user9', year='1982', age=40}
```

두 번째 Chunk는 Chunk Size인 5보다 작은 4건으로 구성됩니다.

이후 Reader가 더 이상 읽을 데이터가 없으면 `null`을 반환하고 Step이 종료됩니다.

#### 실행 결과 정리

| Chunk | 읽은 데이터 | Writer 처리 건수 |
|---|---|---:|
| Chunk 1 | user1 ~ user5 | 5 |
| Chunk 2 | user6 ~ user9 | 4 |
| 합계 | 전체 데이터 | 9 |

이렇게 고정 길이 형식의 데이터를 Java 객체로 변환한 뒤 Chunk 단위로 처리할 수 있습니다.

---

### FixedLengthTokenizer의 내부 실행 흐름

이제 FlatFileItemReader에서 실제로 어떤 순서로 메서드가 호출되는지 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as FlatFileItemReader
    participant Mapper as DefaultLineMapper
    participant Tokenizer as FixedLengthTokenizer
    participant Factory as FieldSetFactory
    participant FieldMapper as BeanWrapperFieldSetMapper

    Step->>Reader: read()

    Reader->>Reader: 파일에서 한 줄 읽기

    Reader->>Mapper: mapLine("user1197448", lineNumber)

    Mapper->>Tokenizer: tokenize("user1197448")

    Tokenizer->>Tokenizer: Range 정보 조회

    Tokenizer->>Tokenizer: 고정 길이 기준으로 문자열 분리

    Tokenizer->>Factory: FieldSet 생성 요청

    Factory-->>Tokenizer: FieldSet

    Tokenizer-->>Mapper: FieldSet

    Mapper->>FieldMapper: mapFieldSet(fieldSet)

    FieldMapper-->>Mapper: Customer 객체

    Mapper-->>Reader: Customer 객체

    Reader-->>Step: Customer 객체 반환
```

이 구조는 DelimitedLineTokenizer와 매우 유사합니다.

차이점은 실제 문자열을 분리하는 기준입니다.

DelimitedLineTokenizer는 구분자를 기준으로 문자열을 분석합니다.

FixedLengthTokenizer는 Range에 지정된 위치를 기준으로 문자열을 분석합니다.

하지만 최종적으로 FieldSet을 생성하고 FieldSetMapper를 통해 Java 객체로 변환하는 방식은 동일합니다.

---

### FixedLengthTokenizer의 strict 설정

고정 길이 파일에서는 입력 문자열의 길이가 예상한 길이와 일치하는지 검증하는 것이 중요합니다.

이러한 검증을 위해 FixedLengthTokenizer는 `strict` 설정을 제공합니다.

#### strict(true)

기본값은 true입니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
FixedLengthTokenizer tokenizer =
        new FixedLengthTokenizer();

tokenizer.setColumns(
        new Range(1, 5),
        new Range(6, 9),
        new Range(10, 11)
);

tokenizer.setNames(
        "name",
        "year",
        "age"
);

tokenizer.setStrict(true);
```

설정한 전체 길이는 11자입니다.

그런데 다음과 같은 데이터가 전달되었다고 가정하겠습니다.

```text
user11974
```

문자열의 길이는 9자입니다.

예상한 길이보다 짧기 때문에 정상적인 고정 길이 데이터가 아닙니다.

이러한 경우 FixedLengthTokenizer는 `IncorrectLineLengthException`을 발생시킬 수 있습니다.

```text
예상 길이: 11

실제 길이: 9

       ↓

IncorrectLineLengthException
```

이처럼 strict가 true인 경우에는 데이터의 길이를 엄격하게 검사합니다.

#### strict(false)

이번에는 strict를 false로 설정하겠습니다.

```java
tokenizer.setStrict(false);
```

이 경우 예상한 길이보다 짧은 문자열도 토큰화할 수 있습니다.

예를 들어 다음과 같은 입력이 있다고 가정하겠습니다.

```text
user11974
```

설정한 범위는 다음과 같습니다.

```text
name → 1~5

year → 6~9

age → 10~11
```

이 경우 age 필드에 해당하는 문자가 존재하지 않습니다.

strict 검증을 완화하면 다음과 같은 FieldSet이 생성될 수 있습니다.

```text
name = "user1"

year = "1974"

age = ""
```

하지만 중요한 점이 있습니다.

`strict(false)`를 설정하더라도 FieldSetMapper에서 다음 코드를 실행하면 문제가 발생할 수 있습니다.

```java
fieldSet.readInt("age");
```

age 필드가 빈 문자열이므로 정수로 변환할 수 없기 때문입니다.

따라서 strict를 false로 설정하는 것이 모든 형식 오류를 무시한다는 의미는 아닙니다.

#### strict 설정 비교

| 구분 | strict(true) | strict(false) |
|---|---|---|
| 기본값 | 기본 설정 | 직접 지정 필요 |
| 길이 검증 | 엄격하게 수행 | 일부 검증 완화 |
| 짧은 문자열 | 길이 예외 발생 가능 | 부족한 필드를 빈 값으로 처리 가능 |
| 긴 문자열 | 길이 예외 발생 가능 | 초과 데이터 허용 가능 |
| 타입 변환 오류 | 발생 가능 | 발생 가능 |
| 권장 상황 | 엄격한 파일 명세 | 가변적인 데이터 허용이 필요한 경우 |

특히 금융이나 정산 파일처럼 필드의 위치와 길이가 명확하게 정의된 경우에는 strict를 true로 유지하는 것이 적절합니다.

---

### FlatFileItemReader.strict와 FixedLengthTokenizer.strict의 차이

Spring Batch에서는 `strict`라는 동일한 이름의 설정이 서로 다른 위치에 존재합니다.

따라서 두 설정을 구분해야 합니다.

#### FlatFileItemReader의 strict

```java
reader.setStrict(false);
```

이 설정은 파일 리소스의 존재 여부를 검사하는 정책과 관련됩니다.

파일이 존재하지 않는 경우 예외를 발생시킬지 결정합니다.

#### FixedLengthTokenizer의 strict

```java
tokenizer.setStrict(false);
```

이 설정은 고정 길이 문자열의 형식 검증 정책과 관련됩니다.

따라서 두 설정은 서로 다른 역할을 합니다.

| 구분 | FlatFileItemReader.strict | FixedLengthTokenizer.strict |
|---|---|---|
| 적용 대상 | 파일 리소스 | 파일의 각 레코드 |
| 주요 목적 | 리소스 존재 여부 검사 | 문자열 길이 검사 |
| false 설정 | 파일 부재 허용 | 길이 검증 완화 |
| 데이터 파싱 오류 방지 | 아니요 | 모든 오류를 방지하지 않음 |

운영 환경에서는 어떤 strict 설정을 변경하고 있는지 정확하게 확인해야 합니다.

---

### DelimitedLineTokenizer와 FixedLengthTokenizer 비교

두 Tokenizer는 모두 문자열을 FieldSet으로 변환하지만 데이터 분리 방식이 다릅니다.

| 구분 | DelimitedLineTokenizer | FixedLengthTokenizer |
|---|---|---|
| 분리 기준 | 구분자 | 문자 위치 |
| 주요 설정 | delimiter | Range |
| 대표 입력 | `user1,1974,48` | `user1197448` |
| 출력 | FieldSet | FieldSet |
| 필드명 설정 | names | names |
| strict 검증 | 토큰 개수 중심 | 문자열 길이 중심 |
| 주요 사용처 | CSV, TSV | 고정 길이 전문 및 TXT |
| 데이터 구조 변경 | 구분자 및 컬럼 구성 변경 | Range 변경 |
| 주요 위험 | 구분자 및 인용부호 오류 | 필드 위치 불일치 |

예를 들어 다음과 같은 CSV 데이터가 있다고 가정하겠습니다.

```csv
user1,1974,48
```

DelimitedLineTokenizer는 쉼표를 기준으로 구분합니다.

반면 다음과 같은 고정 길이 데이터는 다음과 같습니다.

```text
user1197448
```

FixedLengthTokenizer가 문자 위치를 기준으로 구분합니다.

결국 두 Tokenizer는 데이터를 분리하는 방식만 다를 뿐 동일한 LineTokenizer 인터페이스를 사용합니다.

따라서 이후의 FieldSetMapper와 객체 매핑 구조를 동일하게 사용할 수 있습니다.

---

### 실무에서의 활용

FixedLengthTokenizer를 실제 운영 환경에서 사용할 때는 단순히 문자열을 지정한 길이로 분리하는 기능뿐 아니라 파일의 형식 검증, 데이터 정합성, 인코딩, 재시작 가능성 등을 함께 고려해야 합니다.

#### 1. 고정 길이 파일 명세를 명확하게 정의

고정 길이 파일에서는 각 필드의 시작 위치와 종료 위치가 정확해야 합니다.

예를 들어 다음과 같은 명세를 사용할 수 있습니다.

| 필드명 | 시작 | 종료 | 길이 | 데이터 타입 |
|---|---:|---:|---:|---|
| transactionId | 1 | 12 | 12 | String |
| amount | 13 | 22 | 10 | Long |
| transactionDate | 23 | 30 | 8 | String |
| status | 31 | 32 | 2 | String |

이러한 명세는 데이터 처리의 기준이 됩니다.

따라서 외부 시스템과 파일을 교환한다면 필드의 위치, 길이, 타입, 패딩 규칙 등을 명확하게 정의해야 합니다.

특히 고정 길이 파일에서는 컬럼 순서를 변경하거나 필드 길이를 수정하면 이후 모든 필드의 위치에 영향을 줄 수 있습니다.

#### 2. 문자열 길이와 바이트 길이를 구분

고정 길이 파일을 처리할 때 중요한 문제 중 하나는 문자열 길이와 바이트 길이의 차이입니다.

Java의 String은 문자 데이터를 표현하지만, 파일의 실제 저장 크기는 인코딩에 따라 달라집니다.

예를 들어 UTF-8에서 한글은 일반적으로 3바이트로 인코딩됩니다.

반면 영문자는 일반적으로 1바이트입니다.

따라서 다음 문자열은 문자 개수와 바이트 길이가 다를 수 있습니다.

```text
홍길동
```

```text
문자 개수: 3

UTF-8 바이트 길이: 9
```

Java에서는 다음과 같이 확인할 수 있습니다.

```java
String name = "홍길동";

System.out.println(name.length());

System.out.println(
        name.getBytes(StandardCharsets.UTF_8).length
);
```

일반적인 결과는 다음과 같습니다.

```text
3
9
```

따라서 외부 파일의 필드 크기가 10바이트라고 정의되어 있다면 단순히 Range를 10자로 설정해서는 안 될 수 있습니다.

FixedLengthTokenizer는 Java 문자열의 위치를 기준으로 데이터를 분리하기 때문입니다.

바이트 길이 기반 전문을 처리해야 한다면 파일의 문자 인코딩과 바이트 단위 필드 규칙에 맞는 별도의 파싱 전략을 고려해야 합니다.

#### 3. 필드 패딩 규칙 정의

고정 길이 파일에서는 실제 데이터가 필드의 최대 길이보다 짧을 수 있습니다.

예를 들어 이름 필드의 길이가 10자로 정의되어 있다고 가정하겠습니다.

실제 이름은 다음과 같습니다.

```text
KIM
```

이 경우 남은 영역을 공백으로 채울 수 있습니다.

```text
KIM_______
```

위 표현에서 밑줄은 공백을 시각적으로 표시한 것입니다.

이러한 방식으로 필드의 길이를 일정하게 유지할 수 있습니다.

숫자 데이터라면 다음과 같이 0으로 채우는 방식도 사용할 수 있습니다.

```text
0000010000
```

다만 패딩 방식은 외부 파일 명세에 따라 달라집니다.

따라서 문자열을 왼쪽 또는 오른쪽으로 정렬할지, 남는 영역을 공백이나 0으로 채울지 명확하게 정의해야 합니다.

#### 4. 열린 범위를 사용할 때 데이터 검증

열린 범위는 마지막 필드의 길이가 가변적인 경우 유용합니다.

하지만 예상하지 못한 문자열까지 해당 필드에 포함될 수 있다는 문제가 있습니다.

따라서 열린 범위를 사용한다면 해당 필드의 형식과 허용 길이를 별도로 검증하는 것이 좋습니다.

예를 들어 마지막 필드가 숫자라면 정수 변환 여부를 확인할 수 있습니다.

또한 최대 길이가 정의되어 있다면 별도의 길이 검증 로직을 적용할 수 있습니다.

#### 5. 범위가 겹치지 않는지 확인

Range를 잘못 설정하면 여러 필드가 동일한 문자열 영역을 참조할 수 있습니다.

예를 들어 다음과 같은 설정입니다.

```java
new Range(1, 5);

new Range(5, 9);
```

첫 번째 Range와 두 번째 Range가 5번째 문자를 동시에 포함합니다.

이 경우 데이터가 중복되어 추출될 수 있습니다.

따라서 각 필드의 Range가 의도한 위치를 정확하게 가리키는지 확인해야 합니다.

특히 파일 명세가 자주 변경되는 환경이라면 Range 설정 자체를 테스트하는 것이 좋습니다.

#### 6. 필드 사이의 누락된 영역 확인

Range가 서로 겹치지 않더라도 필드 사이에 빈 영역이 존재할 수 있습니다.

예를 들어 다음과 같은 설정입니다.

```java
new Range(1, 5);

new Range(7, 10);
```

이 경우 6번째 문자가 어느 필드에도 포함되지 않습니다.

만약 6번째 문자가 실제 데이터라면 해당 값이 누락됩니다.

반대로 6번째 문자가 명세상 예약 영역이라면 의도적으로 건너뛸 수도 있습니다.

따라서 Range 사이의 공백이 의도한 것인지 확인해야 합니다.

#### 7. 숫자 필드의 타입 변환과 자리수 검증

고정 길이 파일에서는 숫자를 문자열 형태로 저장하는 경우가 많습니다.

예를 들어 다음과 같은 데이터입니다.

```text
0000010000
```

이 값을 정수로 변환하면 다음과 같습니다.

```text
10000
```

하지만 원본의 선행 0은 사라집니다.

금액이라면 숫자로 변환하는 것이 적절할 수 있습니다.

반면 상품 코드나 거래 식별자처럼 선행 0이 의미를 가지는 데이터라면 String으로 유지해야 합니다.

따라서 필드의 실제 의미에 따라 타입을 선택해야 합니다.

특히 거래 식별자, 카드 관련 식별자, 계좌 관련 식별자 등은 숫자처럼 보이더라도 문자열로 관리해야 하는 경우가 있습니다.

#### 8. 잘못된 파일 형식에 대한 예외 처리

고정 길이 파일은 각 레코드의 길이가 일정해야 하는 경우가 많습니다.

따라서 파일의 특정 레코드가 예상한 길이보다 짧거나 길다면 형식 오류로 처리할 수 있습니다.

예를 들어 예상 길이가 32자인데 실제 데이터가 30자라면 정상적으로 매핑하기 어렵습니다.

이러한 경우 FixedLengthTokenizer의 strict 설정을 이용하여 예외를 발생시킬 수 있습니다.

또한 오류가 발생한 파일명과 레코드 위치를 함께 기록하면 원인을 분석하는 데 도움이 됩니다.

#### 9. ItemProcessor에서 비즈니스 검증 수행

FixedLengthTokenizer는 데이터를 분리합니다.

하지만 분리된 데이터가 비즈니스 규칙에 맞는지는 별도로 검증해야 합니다.

예를 들어 정산 금액이 정상적인 숫자로 변환되었다고 해도 음수 금액이 허용되는지는 별개의 문제입니다.

따라서 Reader에서는 파일을 객체로 변환하고, Processor에서는 비즈니스 규칙을 검증하도록 역할을 분리하는 것이 좋습니다.

```text
고정 길이 파일
      │
      ▼
FlatFileItemReader
      │
      │ 문자열 분리 및 객체 변환
      ▼
ItemProcessor
      │
      │ 거래 상태 검증
      │ 금액 검증
      │ 정산 규칙 적용
      ▼
ItemWriter
      │
      │ 최종 데이터 저장
      ▼
Database
```

#### 10. 파일 형식 변경에 대응하는 구조 설계

외부 시스템의 파일 명세는 변경될 수 있습니다.

예를 들어 거래 ID의 길이가 12자에서 16자로 변경되면 이후 모든 필드의 위치가 달라질 수 있습니다.

이때 Range를 코드 곳곳에 분산해 놓았다면 수정 범위가 커질 수 있습니다.

따라서 파일 형식별 설정을 별도의 구성 요소로 분리하는 것이 좋습니다.

예를 들어 다음과 같은 방식입니다.

```java
public final class TransactionFileLayout {

    public static final Range TRANSACTION_ID =
            new Range(1, 12);

    public static final Range AMOUNT =
            new Range(13, 22);

    public static final Range TRANSACTION_DATE =
            new Range(23, 30);

    public static final Range STATUS =
            new Range(31, 32);

    private TransactionFileLayout() {
    }
}
```

이렇게 구성하면 파일 형식과 관련된 정보를 한곳에서 관리할 수 있습니다.

#### 11. 고정 길이 파일의 재시작 안정성 확보

FlatFileItemReader는 ItemStream을 구현하므로 ExecutionContext에 읽기 상태를 저장할 수 있습니다.

배치가 실패하면 이전에 정상적으로 처리한 위치를 기준으로 재시작할 수 있습니다.

하지만 재시작 전에 파일 내용이 변경되었다면 기존에 저장한 읽기 위치가 올바르지 않을 수 있습니다.

따라서 파일의 체크섬이나 크기, 수정 시각 등을 이용하여 동일한 파일인지 확인하는 것이 좋습니다.

특히 정산 파일과 같이 중복 처리가 문제가 되는 데이터라면 파일 단위 중복 실행 방지와 개별 거래의 멱등성을 함께 고려해야 합니다.

#### 12. 파일 형식 검증을 위한 단위 테스트 작성

FixedLengthTokenizer는 Range 설정에 따라 처리 결과가 달라집니다.

따라서 Range 설정을 검증하는 단위 테스트를 작성하는 것이 좋습니다.

다음 예제는 정상적인 데이터가 올바르게 분리되는지 확인합니다.

```java
import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.file.transform.FieldSet;
import org.springframework.batch.infrastructure.item.file.transform.FixedLengthTokenizer;
import org.springframework.batch.infrastructure.item.file.transform.Range;

class FixedLengthTokenizerTest {

    @Test
    void 고정_길이_문자열을_정상적으로_분리한다() {

        FixedLengthTokenizer tokenizer =
                new FixedLengthTokenizer();

        tokenizer.setColumns(
                new Range(1, 5),
                new Range(6, 9),
                new Range(10, 11)
        );

        tokenizer.setNames(
                "name",
                "year",
                "age"
        );

        FieldSet fieldSet = tokenizer.tokenize(
                "user1197448"
        );

        assertEquals(
                "user1",
                fieldSet.readString("name")
        );

        assertEquals(
                "1974",
                fieldSet.readString("year")
        );

        assertEquals(
                48,
                fieldSet.readInt("age")
        );
    }
}
```

이 테스트를 통해 다음 사항을 검증할 수 있습니다.

- 첫 번째 Range가 name을 정확하게 추출하는지
- 두 번째 Range가 year를 정확하게 추출하는지
- 세 번째 Range가 age를 정확하게 추출하는지
- 문자열을 숫자로 정상적으로 변환할 수 있는지

또한 범위를 잘못 설정한 상황이나 예상보다 짧은 문자열이 전달된 상황도 테스트하는 것이 좋습니다.

---

### FixedLengthTokenizer의 전체 구조 정리

지금까지 살펴본 전체 처리 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["고정 길이 TXT 파일"] --> B["FlatFileItemReader"]

    B --> C["파일에서 한 줄 읽기"]

    C --> D["DefaultLineMapper"]

    D --> E["FixedLengthTokenizer"]

    E --> F["Range 기준으로 문자열 분리"]

    F --> G["FieldSet"]

    G --> H["BeanWrapperFieldSetMapper"]

    H --> I["Customer 객체"]

    I --> J["Input Chunk"]

    J --> K["ItemProcessor"]

    K --> L["ItemWriter"]

    L --> M["Database / File"]
```

이 구조에서 가장 중요한 것은 문자열 분리와 객체 매핑의 책임이 서로 분리되어 있다는 점입니다.

FlatFileItemReader는 파일에서 데이터를 읽습니다.

FixedLengthTokenizer는 Range를 기준으로 문자열을 분리합니다.

FieldSet은 분리된 데이터를 보관합니다.

FieldSetMapper는 FieldSet의 데이터를 Java 객체로 변환합니다.

마지막으로 변환된 객체는 Spring Batch의 Chunk 처리 과정으로 전달됩니다.

---

### 정리

Spring Batch의 `FixedLengthTokenizer`는 구분자가 없는 고정 길이 형식의 문자열을 사용자가 지정한 범위에 따라 분리하는 클래스입니다.

DelimitedLineTokenizer가 쉼표나 세미콜론과 같은 구분자를 기준으로 데이터를 분리한다면, FixedLengthTokenizer는 `Range`에 정의된 문자 위치를 기준으로 데이터를 분리합니다.

Range는 시작 위치와 종료 위치를 정의하는 클래스이며, 1부터 시작하는 위치를 사용합니다.

예를 들어 `Range(1, 5)`는 첫 번째 문자부터 다섯 번째 문자까지 읽습니다.

또한 `Range(10)`과 같이 종료 위치를 지정하지 않으면 10번째 문자부터 문자열 끝까지 읽는 열린 범위를 설정할 수 있습니다.

이러한 열린 범위는 마지막 필드의 길이가 가변적인 파일을 처리할 때 유용하지만, 의도하지 않은 데이터까지 포함할 수 있으므로 주의해야 합니다.

FixedLengthTokenizer는 토큰화된 데이터를 FieldSet으로 반환합니다.

이후 FieldSetMapper를 통해 Java 객체로 변환하는 과정은 DelimitedLineTokenizer와 동일합니다.

또한 FlatFileItemReaderBuilder의 `fixedLength()`, `addColumns()`, `names()`, `targetType()` API를 사용하면 별도의 LineMapper와 FieldSetMapper를 직접 구현하지 않고도 고정 길이 파일을 Java 객체로 변환할 수 있습니다.

실무에서는 각 필드의 길이와 위치, 패딩 규칙, 문자 인코딩, 바이트 길이, 예외 처리, 재시작 가능성 등을 함께 고려해야 합니다.

특히 중요한 것은 **고정 길이 파일은 범위를 잘못 설정하더라도 오류 없이 잘못된 데이터가 매핑될 수 있으므로, 파일 명세와 Range 설정의 일치 여부를 반드시 검증해야 한다는 점**입니다.

#### 한 줄 요약

**FixedLengthTokenizer는 Range에 정의된 고정된 문자 위치를 기준으로 문자열을 분리하여 FieldSet으로 변환하며, FlatFileItemReaderBuilder와 FieldSetMapper를 이용하여 고정 길이 파일을 Java 객체로 매핑할 수 있도록 지원하는 Spring Batch의 핵심 Tokenizer 구현체입니다.**
