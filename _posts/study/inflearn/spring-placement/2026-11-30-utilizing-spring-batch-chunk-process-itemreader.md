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

**FlatFileItemReader는 Resource를 통해 파일에서 데이터를 읽고, LineMapper가 LineTokenizer와 FieldSetMapper를 이용하여 문자열을 Java 객체로 변환한 뒤, 해당 객체를 Spring Batch의 Chunk 처리 과정에 전달하는 핵심 ItemReader 구현체입니다.**
