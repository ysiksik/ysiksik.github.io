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

## FlatFlieItemReader - Exception Handling


### Spring Batch LineTokenizer의 예외 처리와 strict 설정의 동작 원리

Spring Batch는 CSV, TXT와 같은 파일을 읽고 Java 객체로 변환하기 위해 `FlatFileItemReader`를 제공합니다.

FlatFileItemReader는 파일에서 읽은 문자열을 `LineMapper`에 전달하고, LineMapper는 `LineTokenizer`와 `FieldSetMapper`를 이용하여 문자열을 Java 객체로 변환합니다.

이 과정에서 중요한 것은 **입력 파일의 데이터가 항상 올바른 형식으로 전달된다고 보장할 수 없다는 점**입니다.

예를 들어 CSV 파일에서 세 개의 컬럼을 예상했지만 실제로는 두 개의 컬럼만 존재할 수 있습니다.

```csv
name,age,year
user1,30,2001
user2,29
user3,28,2003
```

또는 고정 길이 파일에서 각 필드의 길이를 합산하면 11자여야 하지만 실제 데이터는 12자로 전달될 수 있습니다.

```text
정상 데이터: user1197448
잘못된 데이터: user1197448X
```

이러한 데이터가 전달되면 Spring Batch는 입력 문자열이 정의된 형식과 일치하는지 검증합니다.

그리고 검증에 실패하면 해당 오류에 맞는 예외를 발생시킵니다.

대표적인 예외는 다음과 같습니다.

- `IncorrectTokenCountException`
- `IncorrectLineLengthException`
- `FlatFileFormatException`
- `FlatFileParseException`

Spring Batch는 이러한 예외를 이용하여 어느 단계에서 어떤 오류가 발생했는지 구분할 수 있도록 지원합니다.

또한 `LineTokenizer`의 `strict` 속성을 이용하면 일부 형식 검증을 완화할 수 있습니다.

하지만 여기서 주의할 점이 있습니다.

**`strict(false)`를 설정하는 것은 잘못된 데이터를 건너뛰거나 모든 파싱 오류를 무시한다는 의미가 아닙니다.**

검증을 완화한 결과 일부 데이터가 잘리거나 비어 있는 상태로 다음 단계에 전달될 수 있기 때문입니다.

이번에는 LineTokenizer의 예외 계층부터 각 예외의 발생 조건, strict 설정에 따른 실제 동작, FlatFileItemReader의 예외 전달 구조, 실무에서의 예외 처리 전략까지 자세히 살펴보겠습니다.

---

### 개념

#### LineTokenizer란?

`LineTokenizer`는 하나의 문자열을 일정한 규칙에 따라 분리하여 `FieldSet`으로 변환하는 인터페이스입니다.

Spring Batch에서는 대표적으로 두 가지 Tokenizer를 사용합니다.

| 구현체 | 처리 기준 | 대표적인 파일 형식 |
|---|---|---|
| `DelimitedLineTokenizer` | 구분자 | CSV, TSV |
| `FixedLengthTokenizer` | 고정 길이 | 고정 길이 TXT, 금융 전문 |

예를 들어 DelimitedLineTokenizer는 다음 데이터를 쉼표 기준으로 분리합니다.

```text
user1,30,2001
```

```text
원본 문자열

"user1,30,2001"
       │
       ▼
DelimitedLineTokenizer
       │
       ▼
FieldSet

[0] = "user1"
[1] = "30"
[2] = "2001"
```

반면 FixedLengthTokenizer는 다음 데이터를 미리 정의한 문자 위치를 기준으로 분리합니다.

```text
user1197448
```

```text
원본 문자열

"user1197448"
       │
       ▼
FixedLengthTokenizer
       │
       ▼
FieldSet

[0] = "user1"
[1] = "1974"
[2] = "48"
```

두 Tokenizer는 데이터를 분리하는 방법은 다르지만 최종적으로 FieldSet을 반환한다는 공통점을 가집니다.

그러나 입력 문자열이 예상한 규칙과 다르다면 문제가 발생할 수 있습니다.

이러한 상황을 처리하기 위해 Spring Batch는 예외 계층과 strict 설정을 제공합니다.

---

### 왜 LineTokenizer의 예외 처리가 필요한가?

#### 1. 잘못된 데이터가 객체로 변환되는 것을 방지하기 위해

다음 CSV 데이터를 살펴보겠습니다.

```csv
user1,30,2001
```

각 필드는 다음과 같은 의미를 가집니다.

| 컬럼 | 값 |
|---|---|
| name | user1 |
| age | 30 |
| year | 2001 |

그런데 다음과 같은 데이터가 들어왔다고 가정하겠습니다.

```csv
user1,30
```

year 컬럼이 누락되었습니다.

만약 이러한 데이터가 검증 없이 처리된다면 year 필드는 비어 있는 상태로 Java 객체에 매핑될 수 있습니다.

이후 비즈니스 로직에서 year가 존재한다고 가정하고 처리하면 오류가 발생할 수 있습니다.

따라서 객체를 생성하기 전에 파일 형식을 검증하는 것이 중요합니다.

#### 2. 오류 원인을 구체적으로 구분하기 위해

파일 처리 중 오류가 발생했다고 해서 모든 오류의 원인이 동일한 것은 아닙니다.

예를 들어 다음과 같은 상황이 존재합니다.

| 오류 상황 | 주요 원인 |
|---|---|
| CSV 컬럼 개수 불일치 | 구분자 기반 파일 형식 오류 |
| 고정 길이 데이터의 길이 불일치 | 고정 길이 파일 형식 오류 |
| 숫자 컬럼에 문자열 입력 | 데이터 타입 변환 오류 |
| 파일 자체가 존재하지 않음 | 파일 리소스 오류 |
| 필수 필드가 비어 있음 | 데이터 유효성 오류 |

각 오류는 발생 위치와 처리 방법이 다릅니다.

따라서 오류를 구분할 수 있는 예외 계층이 필요합니다.

#### 3. 예외 발생 시 처리 정책을 선택하기 위해

실무에서는 잘못된 데이터가 발생했을 때 반드시 전체 배치를 중단해야 하는 것은 아닙니다.

업무 성격에 따라 다음과 같은 처리 정책을 선택할 수 있습니다.

| 처리 정책 | 설명 |
|---|---|
| Fail | 예외를 발생시키고 Step을 실패 처리 |
| Skip | 잘못된 레코드만 제외하고 나머지 처리 |
| Retry | 일시적인 오류라면 재시도 |
| Validation | 허용 가능한 데이터인지 별도로 검증 |
| Reject | 잘못된 데이터를 별도 저장소에 기록 |

예를 들어 단순 통계 파일이라면 일부 잘못된 데이터를 Skip할 수 있습니다.

하지만 결제 정산 파일에서 거래 금액이 누락되었다면 전체 파일을 실패 처리하는 것이 적절할 수 있습니다.

따라서 파일 형식 오류를 어떻게 처리할 것인지 명확한 정책이 필요합니다.

---

### Spring Batch의 파일 처리 예외 계층

Spring Batch는 파일 읽기와 토큰화 과정에서 발생하는 오류를 표현하기 위해 여러 예외를 제공합니다.

여기서 중요한 것은 **FlatFileParseException과 FlatFileFormatException이 직접적인 상속 관계가 아니라는 점**입니다.

두 예외는 서로 다른 역할을 담당합니다.

#### 예외 계층 구조

```mermaid
classDiagram
    class RuntimeException

    class ItemReaderException
    class ParseException
    class FlatFileParseException

    class FlatFileFormatException
    class IncorrectTokenCountException
    class IncorrectLineLengthException

    RuntimeException <|-- ItemReaderException
    ItemReaderException <|-- ParseException
    ParseException <|-- FlatFileParseException

    RuntimeException <|-- FlatFileFormatException
    FlatFileFormatException <|-- IncorrectTokenCountException
    FlatFileFormatException <|-- IncorrectLineLengthException
```

예외 계층은 크게 두 부분으로 구분됩니다.

첫 번째는 파일을 읽고 객체로 변환하는 과정에서 발생하는 오류를 표현하는 예외입니다.

```text
RuntimeException
       │
       ▼
ItemReaderException
       │
       ▼
ParseException
       │
       ▼
FlatFileParseException
```

두 번째는 Tokenizer의 문자열 분석 과정에서 발생하는 오류를 표현하는 예외입니다.

```text
RuntimeException
       │
       ▼
FlatFileFormatException
       │
       ├── IncorrectTokenCountException
       │
       └── IncorrectLineLengthException
```

이렇게 두 예외 계층은 서로 다른 역할을 담당합니다.

#### 예외별 역할

| 예외 | 역할 |
|---|---|
| `ItemReaderException` | ItemReader 처리 과정에서 발생하는 예외의 상위 유형 |
| `ParseException` | 입력 데이터를 해석하는 과정의 오류 |
| `FlatFileParseException` | FlatFileItemReader의 레코드 매핑 오류 |
| `FlatFileFormatException` | 문자열 토큰화 과정의 형식 오류 |
| `IncorrectTokenCountException` | 예상 토큰 개수와 실제 토큰 개수 불일치 |
| `IncorrectLineLengthException` | 예상 문자열 길이와 실제 길이 불일치 |

각 예외를 자세히 살펴보겠습니다.

---

### ItemReaderException

`ItemReaderException`은 ItemReader 처리 과정에서 발생하는 오류를 표현하는 상위 예외입니다.

ItemReader는 파일, 데이터베이스 등 다양한 데이터 소스에서 데이터를 읽습니다.

따라서 데이터를 읽는 과정에서는 여러 오류가 발생할 수 있습니다.

예를 들어 다음과 같은 상황입니다.

```text
ItemReader
    │
    ├── 파일 읽기 오류
    │
    ├── 데이터 파싱 오류
    │
    └── 리소스 접근 오류
```

다만 모든 오류가 반드시 ItemReaderException 계열로 변환되는 것은 아닙니다.

어떤 예외가 외부로 전달되는지는 해당 ItemReader 구현체와 예외가 발생한 위치에 따라 달라집니다.

FlatFileItemReader에서는 파싱 오류를 표현하기 위해 `FlatFileParseException`을 사용합니다.

---

### FlatFileParseException

#### 기본 개념

`FlatFileParseException`은 FlatFileItemReader가 파일의 레코드를 Java 객체로 매핑하는 과정에서 발생한 오류를 표현하는 예외입니다.

예를 들어 다음 CSV 파일이 있다고 가정하겠습니다.

```csv
name,age,year
user1,30,2001
user2,ABC,2002
```

age 필드는 정수여야 하지만 `ABC`라는 문자열이 존재합니다.

FieldSetMapper에서 다음 코드를 실행하면 예외가 발생할 수 있습니다.

```java
int age = fieldSet.readInt("age");
```

이러한 매핑 오류가 FlatFileItemReader까지 전달되면 해당 Reader는 원본 레코드와 줄 번호를 포함하는 `FlatFileParseException`으로 감싸서 전달할 수 있습니다.

#### FlatFileParseException의 주요 특징

FlatFileParseException은 다음 정보를 제공합니다.

| 메서드 | 설명 |
|---|---|
| `getInput()` | 오류가 발생한 원본 입력 문자열 |
| `getLineNumber()` | 오류가 발생한 파일의 줄 번호 |
| `getCause()` | 오류의 원인이 된 예외 |

예를 들어 다음과 같이 처리할 수 있습니다.

```java
try {
    reader.read();
} catch (FlatFileParseException e) {

    System.out.println(
            "오류 라인: " + e.getLineNumber()
    );

    System.out.println(
            "원본 데이터: " + e.getInput()
    );

    System.out.println(
            "원인: " + e.getCause()
    );
}
```

이렇게 하면 파일의 어느 위치에서 어떤 오류가 발생했는지 확인할 수 있습니다.

단, 실제 운영 환경에서는 개인정보나 금융 정보가 포함된 원본 데이터를 로그에 그대로 출력하지 않도록 주의해야 합니다.

---

### FlatFileFormatException

#### 기본 개념

`FlatFileFormatException`은 문자열을 토큰화하는 과정에서 형식 오류가 발생했음을 나타내는 예외입니다.

주로 LineTokenizer의 하위 구현체에서 사용됩니다.

대표적인 하위 예외는 다음과 같습니다.

```text
FlatFileFormatException
       │
       ├── IncorrectTokenCountException
       │
       └── IncorrectLineLengthException
```

두 예외는 각각 다른 형식 오류를 표현합니다.

IncorrectTokenCountException은 토큰의 개수가 예상과 다른 경우 발생합니다.

IncorrectLineLengthException은 고정 길이 파일의 문자열 길이가 예상과 다른 경우 발생합니다.

중요한 점은 두 예외 모두 Tokenizer에서 직접 발생할 수 있다는 것입니다.

하지만 FlatFileItemReader를 통해 파일을 읽는 경우에는 이러한 예외가 `FlatFileParseException`의 원인 예외로 포함될 수 있습니다.

따라서 예외를 처리할 때는 직접 Tokenizer를 호출한 상황과 FlatFileItemReader를 통해 호출한 상황을 구분해야 합니다.

---

### IncorrectTokenCountException

#### 기본 개념

`IncorrectTokenCountException`은 DelimitedLineTokenizer에서 설정한 필드 개수와 실제 토큰화한 필드 개수가 일치하지 않을 때 발생하는 예외입니다.

예를 들어 다음과 같은 Tokenizer를 설정했다고 가정하겠습니다.

```java
DelimitedLineTokenizer tokenizer =
        new DelimitedLineTokenizer();

tokenizer.setNames(
        "name",
        "age",
        "year",
        "gender"
);
```

여기서는 총 네 개의 필드를 예상하고 있습니다.

```text
예상 필드

name
age
year
gender

총 4개
```

그런데 실제 입력 데이터는 다음과 같습니다.

```text
user1,30,2001
```

쉼표를 기준으로 분리하면 총 세 개의 토큰이 생성됩니다.

```text
실제 토큰

[0] = "user1"
[1] = "30"
[2] = "2001"

총 3개
```

따라서 예상 토큰 개수와 실제 토큰 개수가 일치하지 않습니다.

```text
예상 토큰 개수: 4

실제 토큰 개수: 3

        │
        ▼
IncorrectTokenCountException
```

#### 예제 코드

```java
import org.springframework.batch.infrastructure.item.file.transform.DelimitedLineTokenizer;
import org.springframework.batch.infrastructure.item.file.transform.IncorrectTokenCountException;

public class DelimitedTokenizerExample {

    public static void main(String[] args) {

        DelimitedLineTokenizer tokenizer =
                new DelimitedLineTokenizer();

        tokenizer.setNames(
                "name",
                "age",
                "year",
                "gender"
        );

        try {

            tokenizer.tokenize(
                    "user1,30,2001"
            );

        } catch (IncorrectTokenCountException e) {

            System.out.println(
                    "예상 토큰 개수: " + e.getExpectedCount()
            );

            System.out.println(
                    "실제 토큰 개수: " + e.getActualCount()
            );
        }
    }
}
```

#### 실행 결과

```text
예상 토큰 개수: 4

실제 토큰 개수: 3
```

이처럼 IncorrectTokenCountException을 이용하면 어떤 컬럼 개수 불일치가 발생했는지 구체적으로 확인할 수 있습니다.

#### 예상보다 토큰이 많은 경우

반대로 다음과 같은 입력이 들어올 수도 있습니다.

```text
user1,30,2001,M,EXTRA
```

예상 토큰 개수는 4개이지만 실제 토큰 개수는 5개입니다.

이러한 경우에도 strict가 true라면 IncorrectTokenCountException이 발생할 수 있습니다.

즉, 예상보다 토큰이 적거나 많은 경우 모두 검증 대상입니다.

---

### IncorrectLineLengthException

#### 기본 개념

`IncorrectLineLengthException`은 FixedLengthTokenizer에서 설정한 문자열 길이와 실제 입력 문자열의 길이가 일치하지 않을 때 발생하는 예외입니다.

예를 들어 다음과 같이 Range를 설정했다고 가정하겠습니다.

```java
FixedLengthTokenizer tokenizer =
        new FixedLengthTokenizer();

tokenizer.setColumns(
        new Range(1, 5),
        new Range(6, 10),
        new Range(11, 15)
);
```

각 Range의 길이는 다음과 같습니다.

| Range | 길이 |
|---|---:|
| 1~5 | 5 |
| 6~10 | 5 |
| 11~15 | 5 |
| 전체 | 15 |

따라서 일반적인 고정 종료 범위에서는 전체 문자열 길이가 15자여야 합니다.

하지만 다음과 같은 입력이 전달되었다고 가정하겠습니다.

```text
12345
```

실제 문자열 길이는 5자입니다.

```text
예상 길이: 15

실제 길이: 5

        │
        ▼
IncorrectLineLengthException
```

#### 예제 코드

```java
import org.springframework.batch.infrastructure.item.file.transform.FixedLengthTokenizer;
import org.springframework.batch.infrastructure.item.file.transform.IncorrectLineLengthException;
import org.springframework.batch.infrastructure.item.file.transform.Range;

public class FixedLengthTokenizerExample {

    public static void main(String[] args) {

        FixedLengthTokenizer tokenizer =
                new FixedLengthTokenizer();

        tokenizer.setColumns(
                new Range(1, 5),
                new Range(6, 10),
                new Range(11, 15)
        );

        try {

            tokenizer.tokenize("12345");

        } catch (IncorrectLineLengthException e) {

            System.out.println(
                    "예상 길이: " + e.getExpectedLength()
            );

            System.out.println(
                    "실제 길이: " + e.getActualLength()
            );
        }
    }
}
```

#### 실행 결과

```text
예상 길이: 15

실제 길이: 5
```

IncorrectLineLengthException은 실제 데이터가 예상보다 짧은 경우뿐 아니라 더 긴 경우에도 발생할 수 있습니다.

예를 들어 예상 길이가 11자인데 실제 문자열 길이가 12자라면 길이 불일치 예외가 발생할 수 있습니다.

---

### strict 설정의 개념

#### strict란?

`strict`는 LineTokenizer가 입력 데이터의 형식 검증을 엄격하게 수행할지 결정하는 속성입니다.

기본값은 `true`입니다.

```java
tokenizer.setStrict(true);
```

strict가 true라면 예상한 형식과 다른 데이터가 전달되었을 때 예외를 발생시킬 수 있습니다.

반면 false로 설정하면 일부 형식 불일치를 허용합니다.

```java
tokenizer.setStrict(false);
```

여기서 중요한 점은 다음과 같습니다.

**strict가 false라고 해서 모든 오류를 무시하는 것은 아닙니다.**

Tokenizer가 수행하는 형식 검증만 완화하는 것이며, 이후 FieldSetMapper에서 발생하는 타입 변환 오류나 비즈니스 검증 오류까지 자동으로 무시하지는 않습니다.

#### strict 설정 비교

| 구분 | strict(true) | strict(false) |
|---|---|---|
| 기본값 | 기본 설정 | 직접 지정 |
| 토큰 개수 검증 | 엄격하게 수행 | 일부 불일치 허용 |
| 문자열 길이 검증 | 엄격하게 수행 | 일부 불일치 허용 |
| 부족한 필드 | 예외 발생 가능 | 빈 값으로 보완 가능 |
| 초과한 필드 | 예외 발생 가능 | 초과 데이터 제외 가능 |
| 타입 변환 오류 | 발생 가능 | 발생 가능 |
| 데이터 정합성 | 형식 오류를 조기에 발견 | 추가 검증 필요 |

이 차이를 실제 예제로 확인하겠습니다.

---

### 예제 1. FixedLengthTokenizer의 strict(true)

먼저 엄격한 검증을 적용하겠습니다.

#### 입력 데이터

```text
ABCDE
```

#### 예상 범위

```java
new Range(1, 5);

new Range(6, 10);
```

예상 문자열 길이는 10자입니다.

하지만 실제 입력은 5자입니다.

#### 테스트 코드

```java
import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.file.transform.FixedLengthTokenizer;
import org.springframework.batch.infrastructure.item.file.transform.IncorrectLineLengthException;
import org.springframework.batch.infrastructure.item.file.transform.Range;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class FixedLengthTokenizerStrictTest {

    @Test
    void strict가_true이면_길이_불일치_예외가_발생한다() {

        FixedLengthTokenizer tokenizer =
                new FixedLengthTokenizer();

        tokenizer.setColumns(
                new Range(1, 5),
                new Range(6, 10)
        );

        tokenizer.setStrict(true);

        IncorrectLineLengthException exception =
                assertThrows(
                        IncorrectLineLengthException.class,
                        () -> tokenizer.tokenize("ABCDE")
                );

        assertEquals(
                10,
                exception.getExpectedLength()
        );

        assertEquals(
                5,
                exception.getActualLength()
        );
    }
}
```

이 테스트는 예상 길이와 실제 길이가 일치하지 않을 때 IncorrectLineLengthException이 발생하는지 확인합니다.

strict가 true이므로 길이 검증이 수행됩니다.

```text
입력 데이터: ABCDE

설정된 Range:
1~5
6~10

예상 길이: 10
실제 길이: 5

        │
        ▼
IncorrectLineLengthException
```

이처럼 strict가 true라면 잘못된 길이의 레코드를 조기에 발견할 수 있습니다.

---

### 예제 2. FixedLengthTokenizer의 strict(false)

이번에는 동일한 조건에서 strict를 false로 설정하겠습니다.

#### 테스트 코드

```java
import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.file.transform.FieldSet;
import org.springframework.batch.infrastructure.item.file.transform.FixedLengthTokenizer;
import org.springframework.batch.infrastructure.item.file.transform.Range;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FixedLengthTokenizerNonStrictTest {

    @Test
    void strict가_false이면_부족한_필드를_빈_문자열로_처리한다() {

        FixedLengthTokenizer tokenizer =
                new FixedLengthTokenizer();

        tokenizer.setColumns(
                new Range(1, 5),
                new Range(6, 10)
        );

        tokenizer.setNames(
                "first",
                "second"
        );

        tokenizer.setStrict(false);

        FieldSet fieldSet =
                tokenizer.tokenize("ABCDE");

        assertEquals(
                "ABCDE",
                fieldSet.readString("first")
        );

        assertEquals(
                "",
                fieldSet.readString("second")
        );
    }
}
```

#### 처리 결과

```text
입력 데이터

ABCDE

       │
       ▼
FixedLengthTokenizer

strict(false)

       │
       ▼
FieldSet

first  = "ABCDE"

second = ""
```

입력 데이터는 5자뿐입니다.

첫 번째 Range는 1~5이므로 정상적으로 데이터를 추출합니다.

하지만 두 번째 Range는 6~10이므로 해당 위치에 데이터가 존재하지 않습니다.

strict가 false이므로 길이 불일치 예외를 발생시키지 않고 두 번째 필드를 빈 문자열로 처리할 수 있습니다.

여기서 중요한 것은 **빈 필드가 Java의 null로 반환되는 것이 아니라 빈 문자열로 표현될 수 있다는 점**입니다.

따라서 이후 매핑 로직에서 해당 필드를 어떻게 처리할 것인지 별도로 정의해야 합니다.

---

### 예제 3. 예상보다 긴 문자열이 전달된 경우

이번에는 예상한 문자열 길이보다 실제 문자열이 긴 상황을 살펴보겠습니다.

#### 예상 범위

```java
new Range(1, 5);

new Range(6, 10);
```

전체 예상 길이는 10자입니다.

하지만 입력 데이터는 다음과 같습니다.

```text
ABCDE12345XYZ
```

문자열 길이는 13자입니다.

#### strict(true)

strict가 true라면 길이 불일치 예외가 발생할 수 있습니다.

```text
예상 길이: 10

실제 길이: 13

        │
        ▼
IncorrectLineLengthException
```

#### strict(false)

strict를 false로 설정하면 초과한 문자열을 무시하고 설정된 범위만 읽을 수 있습니다.

```java
FixedLengthTokenizer tokenizer =
        new FixedLengthTokenizer();

tokenizer.setColumns(
        new Range(1, 5),
        new Range(6, 10)
);

tokenizer.setNames(
        "first",
        "second"
);

tokenizer.setStrict(false);

FieldSet fieldSet =
        tokenizer.tokenize("ABCDE12345XYZ");
```

결과는 다음과 같습니다.

```text
first  = "ABCDE"

second = "12345"
```

마지막의 `XYZ`는 지정된 Range에 포함되지 않으므로 추출되지 않습니다.

즉, **strict(false)는 데이터가 올바른 형식인지 보장하는 설정이 아니라 형식 불일치를 허용하는 설정**입니다.

예상하지 못한 데이터가 잘려 나갈 수 있으므로 중요한 업무에서는 주의해야 합니다.

---

### 예제 4. DelimitedLineTokenizer의 strict(false)

지금까지는 FixedLengthTokenizer를 중심으로 살펴보았습니다.

하지만 DelimitedLineTokenizer도 strict 설정을 지원합니다.

DelimitedLineTokenizer에서는 주로 토큰 개수 불일치를 처리하는 데 사용합니다.

#### 예상 컬럼

```java
tokenizer.setNames(
        "name",
        "age",
        "year"
);
```

예상 컬럼 개수는 3개입니다.

#### 실제 입력

```text
user1,30
```

실제 토큰 개수는 2개입니다.

strict가 true라면 IncorrectTokenCountException이 발생할 수 있습니다.

반면 strict가 false라면 부족한 필드를 빈 문자열로 보완할 수 있습니다.

#### 테스트 코드

```java
import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.file.transform.DelimitedLineTokenizer;
import org.springframework.batch.infrastructure.item.file.transform.FieldSet;

import static org.junit.jupiter.api.Assertions.assertEquals;

class DelimitedTokenizerStrictTest {

    @Test
    void strict가_false이면_부족한_컬럼을_허용한다() {

        DelimitedLineTokenizer tokenizer =
                new DelimitedLineTokenizer();

        tokenizer.setNames(
                "name",
                "age",
                "year"
        );

        tokenizer.setStrict(false);

        FieldSet fieldSet =
                tokenizer.tokenize("user1,30");

        assertEquals(
                "user1",
                fieldSet.readString("name")
        );

        assertEquals(
                30,
                fieldSet.readInt("age")
        );

        assertEquals(
                "",
                fieldSet.readString("year")
        );
    }
}
```

#### 실행 결과

```text
name = "user1"

age  = 30

year = ""
```

이처럼 부족한 컬럼이 빈 문자열로 채워질 수 있습니다.

반대로 예상보다 컬럼이 많은 경우에는 초과한 토큰이 제외될 수 있습니다.

예를 들어 다음과 같은 입력입니다.

```text
user1,30,2001,EXTRA
```

strict가 false라면 설정한 세 개의 필드만 사용하고 초과한 값은 제외할 수 있습니다.

하지만 이런 상황에서는 중요한 데이터가 누락될 가능성이 있으므로 추가적인 검증이 필요합니다.

---

### strict(false)로 해결할 수 없는 오류

strict를 false로 설정하면 일부 토큰화 형식 오류를 허용할 수 있습니다.

그러나 모든 오류가 해결되는 것은 아닙니다.

#### 1. 타입 변환 오류

다음과 같은 CSV 데이터가 있다고 가정하겠습니다.

```csv
user1,ABC,2001
```

세 개의 컬럼이 존재하므로 토큰 개수 자체에는 문제가 없습니다.

따라서 DelimitedLineTokenizer의 검증을 통과할 수 있습니다.

하지만 FieldSetMapper에서 다음 코드를 실행하면 오류가 발생할 수 있습니다.

```java
int age = fieldSet.readInt("age");
```

age 필드에는 `ABC`라는 문자열이 존재하기 때문입니다.

Tokenizer의 strict가 false이더라도 이 문자열을 정수로 변환할 수는 없습니다.

#### 2. 필수 필드 누락

다음과 같은 데이터가 있다고 가정하겠습니다.

```csv
user1,30,
```

컬럼 개수는 세 개입니다.

따라서 Tokenizer의 형식 검증을 통과할 수 있습니다.

하지만 year가 반드시 존재해야 하는 필드라면 비즈니스 요구사항에 맞지 않는 데이터입니다.

이러한 검증은 FieldSetMapper나 ItemProcessor 등 적절한 단계에서 별도로 처리해야 합니다.

#### 3. 비즈니스 유효성 오류

다음 데이터도 마찬가지입니다.

```csv
user1,-10,2001
```

age는 정수로 정상 변환할 수 있습니다.

하지만 나이가 음수인 것이 허용되는지는 별개의 문제입니다.

따라서 Tokenizer는 문자열의 구조를 검증하고, 이후 단계에서 데이터의 의미와 유효성을 검증해야 합니다.

---

### FlatFileItemReader의 예외 전달 구조

지금까지 살펴본 예제는 Tokenizer를 직접 호출하는 방식이었습니다.

하지만 실제 배치에서는 FlatFileItemReader를 통해 Tokenizer가 실행됩니다.

따라서 예외가 외부로 전달되는 과정이 달라질 수 있습니다.

#### 전체 호출 구조

```mermaid
sequenceDiagram
    participant Step
    participant Reader as FlatFileItemReader
    participant Mapper as DefaultLineMapper
    participant Tokenizer as FixedLengthTokenizer

    Step->>Reader: read()

    Reader->>Mapper: mapLine(line, lineNumber)

    Mapper->>Tokenizer: tokenize(line)

    Tokenizer--xMapper: IncorrectLineLengthException

    Mapper--xReader: 예외 전달

    Reader--xStep: FlatFileParseException
```

예를 들어 FixedLengthTokenizer에서 IncorrectLineLengthException이 발생했다고 가정하겠습니다.

해당 예외는 DefaultLineMapper를 거쳐 FlatFileItemReader에 전달됩니다.

FlatFileItemReader는 오류가 발생한 원본 문자열과 줄 번호를 추가하여 FlatFileParseException으로 감쌀 수 있습니다.

따라서 최종적인 예외 구조는 다음과 같을 수 있습니다.

```text
FlatFileParseException
        │
        └── cause
               │
               ▼
       IncorrectLineLengthException
```

이러한 구조는 예외 처리 시 매우 중요합니다.

Tokenizer를 직접 호출했다면 IncorrectLineLengthException을 잡을 수 있습니다.

반면 FlatFileItemReader를 통해 읽은 경우에는 FlatFileParseException을 잡고 내부 원인을 확인하는 방식이 필요할 수 있습니다.

---

### 예제 5. FlatFileItemReader에서 발생한 예외 확인

이번에는 실제 FlatFileItemReader를 이용하여 오류가 발생한 레코드의 정보를 확인하겠습니다.

예제는 Spring Batch 6.x의 패키지 구조를 사용합니다.

#### 입력 데이터

```csv
name,age,year
user1,30,2001
user2,29
```

첫 번째 줄은 헤더입니다.

두 번째 줄은 정상적인 데이터입니다.

세 번째 줄은 year 컬럼이 누락된 잘못된 데이터입니다.

#### 테스트 코드

```java
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.ExecutionContext;

import org.springframework.batch.infrastructure.item.file.FlatFileItemReader;
import org.springframework.batch.infrastructure.item.file.FlatFileParseException;
import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemReaderBuilder;

import org.springframework.batch.infrastructure.item.file.transform.FieldSet;
import org.springframework.batch.infrastructure.item.file.transform.IncorrectTokenCountException;

import org.springframework.core.io.ByteArrayResource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;

class FlatFileItemReaderExceptionTest {

    @Test
    void 파일_파싱_오류의_라인과_원본을_확인한다()
            throws Exception {

        String csv = """
                name,age,year
                user1,30,2001
                user2,29
                """;

        FlatFileItemReader<FieldSet> reader =
                new FlatFileItemReaderBuilder<FieldSet>()
                        .name("customerReader")
                        .resource(
                                new ByteArrayResource(
                                        csv.getBytes(
                                                StandardCharsets.UTF_8
                                        )
                                )
                        )
                        .linesToSkip(1)
                        .delimited()
                        .names(
                                "name",
                                "age",
                                "year"
                        )
                        .fieldSetMapper(fieldSet -> fieldSet)
                        .build();

        reader.open(new ExecutionContext());

        try {

            // 두 번째 줄: 정상 데이터
            reader.read();

            // 세 번째 줄: 컬럼 수 불일치
            FlatFileParseException exception =
                    assertThrows(
                            FlatFileParseException.class,
                            reader::read
                    );

            assertEquals(
                    3,
                    exception.getLineNumber()
            );

            assertEquals(
                    "user2,29",
                    exception.getInput()
            );

            assertInstanceOf(
                    IncorrectTokenCountException.class,
                    exception.getCause()
            );

        } finally {

            reader.close();
        }
    }
}
```

#### 예제 분석

먼저 정상적인 데이터가 읽힙니다.

```text
user1,30,2001
```

다음 `read()`에서는 잘못된 데이터가 전달됩니다.

```text
user2,29
```

DelimitedLineTokenizer는 세 개의 컬럼을 예상하지만 실제로는 두 개만 존재합니다.

따라서 IncorrectTokenCountException이 발생합니다.

이후 FlatFileItemReader는 해당 예외를 FlatFileParseException으로 감싸서 전달합니다.

최종적으로 다음 정보를 확인할 수 있습니다.

```text
FlatFileParseException

lineNumber = 3

input = "user2,29"

cause = IncorrectTokenCountException
```

이처럼 FlatFileParseException은 오류가 발생한 레코드의 원본 문자열과 줄 번호를 확인하는 데 유용합니다.

---

### FlatFileItemReader.strict와 LineTokenizer.strict의 차이

Spring Batch에서는 `strict`라는 이름의 설정이 서로 다른 위치에 존재합니다.

따라서 어떤 strict를 설정하는지 명확하게 구분해야 합니다.

#### FlatFileItemReader의 strict

```java
reader.setStrict(false);
```

이 설정은 입력 파일 리소스가 존재하는지 검사하는 정책과 관련됩니다.

예를 들어 지정한 파일이 존재하지 않을 때 예외를 발생시킬지 결정합니다.

#### LineTokenizer의 strict

```java
tokenizer.setStrict(false);
```

이 설정은 토큰 개수나 고정 길이와 같은 문자열 형식 검증에 사용됩니다.

#### 두 설정 비교

| 구분 | FlatFileItemReader.strict | LineTokenizer.strict |
|---|---|---|
| 적용 대상 | 입력 파일 | 입력 레코드 |
| 주요 목적 | 리소스 존재 여부 검증 | 토큰 개수 및 길이 검증 |
| 기본값 | true | true |
| false 설정 | 파일 부재 허용 | 일부 형식 불일치 허용 |
| 컬럼 개수 오류 처리 | 직접적인 영향 없음 | 영향 있음 |
| 고정 길이 오류 처리 | 직접적인 영향 없음 | 영향 있음 |

따라서 CSV 컬럼 개수나 고정 길이의 오류를 완화하려면 Reader의 strict가 아니라 Tokenizer의 strict를 설정해야 합니다.

---

### FlatFileItemReaderBuilder에서 strict 설정하기

실제 배치에서는 FlatFileItemReaderBuilder를 이용하여 Reader를 구성하는 경우가 많습니다.

이때 Builder API를 통해 Tokenizer의 strict 설정을 지정할 수 있습니다.

#### FixedLengthTokenizer 설정

```java
@Bean
@StepScope
public FlatFileItemReader<Customer> customerReader() {

    return new FlatFileItemReaderBuilder<Customer>()
            .name("customerReader")
            .resource(
                    new FileSystemResource(
                            "data/customers.txt"
                    )
            )
            .linesToSkip(1)
            .fixedLength()
            .addColumns(new Range(1, 5))
            .addColumns(new Range(6, 9))
            .addColumns(new Range(10, 11))
            .strict(false)
            .names(
                    "name",
                    "year",
                    "age"
            )
            .targetType(Customer.class)
            .build();
}
```

여기서는 다음 부분이 중요합니다.

```java
.fixedLength()
.addColumns(new Range(1, 5))
.addColumns(new Range(6, 9))
.addColumns(new Range(10, 11))
.strict(false)
```

`fixedLength()` 이후의 `strict(false)`는 FixedLengthTokenizer의 형식 검증을 완화하는 설정입니다.

반면 다음과 같이 Reader Builder 단계에서 설정하는 strict는 파일 리소스 검사와 관련됩니다.

```java
new FlatFileItemReaderBuilder<Customer>()
        .name("customerReader")
        .resource(resource)
        .strict(false);
```

동일한 메서드 이름이지만 적용되는 대상이 다릅니다.

이 차이를 이해하지 못하면 의도한 예외 처리 설정이 적용되지 않을 수 있습니다.

---

### strict(false)와 Skip의 차이

이제 실무에서 중요한 개념을 살펴보겠습니다.

바로 `strict(false)`와 `Skip`의 차이입니다.

두 기능은 모두 잘못된 데이터를 처리하는 상황에서 사용될 수 있지만 목적이 완전히 다릅니다.

#### strict(false)

strict(false)는 일부 형식 검증을 완화합니다.

예를 들어 다음 데이터가 있다고 가정하겠습니다.

```text
ABCDE
```

예상 길이는 10자이지만 실제 길이는 5자입니다.

strict(false)를 사용하면 다음과 같이 처리할 수 있습니다.

```text
first = "ABCDE"

second = ""
```

즉, 데이터를 버리는 것이 아니라 부족한 값을 보완하여 FieldSet을 생성할 수 있습니다.

#### Skip

Skip은 처리 중 특정 예외가 발생했을 때 해당 레코드를 제외하고 다음 레코드를 처리하도록 하는 정책입니다.

예를 들어 다음과 같은 파일이 있다고 가정하겠습니다.

```csv
user1,30,2001
user2,INVALID,2002
user3,28,2003
```

두 번째 데이터에서 오류가 발생했다고 가정하겠습니다.

Skip 정책이 해당 예외를 허용한다면 다음과 같이 처리할 수 있습니다.

```text
user1 → 정상 처리

user2 → 오류 발생 → Skip

user3 → 정상 처리
```

이처럼 Skip은 잘못된 레코드를 처리 대상에서 제외하는 역할을 합니다.

#### 비교

| 구분 | strict(false) | Skip |
|---|---|---|
| 목적 | 토큰화 형식 검증 완화 | 오류가 발생한 Item 제외 |
| 예외 발생 | 일부 형식 예외 방지 | 예외 발생 후 정책 판단 |
| 데이터 처리 | 변환을 계속 시도 | 해당 Item 제외 가능 |
| 누락 필드 | 빈 값으로 처리 가능 | 레코드 자체 제외 가능 |
| 실행 통계 | 일반 읽기 처리로 집계될 수 있음 | Skip Count 증가 |
| 주요 사용처 | 가변적인 입력 형식 허용 | 허용 가능한 오류 레코드 제외 |

따라서 strict(false)를 설정하는 것과 Skip 정책을 적용하는 것은 서로 다른 문제입니다.

실무에서는 데이터를 어떻게 처리할 것인지에 따라 두 기능을 구분하여 사용해야 합니다.

---

### 예외 처리와 Chunk 트랜잭션의 관계

FlatFileItemReader에서 파싱 오류가 발생하면 해당 오류는 Chunk 처리 과정에 영향을 미칩니다.

예를 들어 Chunk Size가 5이고 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
1번 데이터: 정상

2번 데이터: 정상

3번 데이터: 정상

4번 데이터: 형식 오류

5번 데이터: 정상
```

기본적인 Chunk 처리에서는 Reader가 데이터를 읽는 도중 오류가 발생할 수 있습니다.

이때 허용 가능한 Skip이나 Retry 정책이 없다면 예외가 전파되어 해당 Chunk의 트랜잭션이 롤백되고 Step이 실패할 수 있습니다.

```text
BEGIN TRANSACTION
        │
        ▼
READ 1 → 정상
        │
        ▼
READ 2 → 정상
        │
        ▼
READ 3 → 정상
        │
        ▼
READ 4 → 오류
        │
        ▼
ROLLBACK
        │
        ▼
STEP FAILED
```

반면 Skip 정책을 설정했다면 오류가 발생한 레코드를 제외하고 나머지 데이터를 처리할 수 있습니다.

다만 이러한 동작은 설정한 Skip Policy와 사용 중인 Spring Batch 버전, 예외 발생 위치에 따라 달라집니다.

특히 Spring Batch 6.x에서는 새로운 ChunkOrientedStep 기반 처리 구조가 도입되었으므로 기존 버전의 Fault-Tolerant 설정과 API가 다를 수 있습니다.

따라서 예외 처리는 단순히 strict 설정만 변경하는 것이 아니라 Step 수준에서 정책을 정의해야 합니다.

---

### 실무에서의 활용

LineTokenizer의 예외 처리 구조를 이해하면 실제 운영 환경에서 발생하는 파일 파싱 오류를 더 정확하게 분석할 수 있습니다.

또한 데이터를 무조건 허용하거나 제외하는 대신 업무 요구사항에 맞는 처리 정책을 설계할 수 있습니다.

#### 1. 파일 형식 오류와 비즈니스 오류 구분

외부 시스템에서 전달하는 파일의 오류는 크게 두 가지로 구분할 수 있습니다.

첫 번째는 파일 형식 자체가 잘못된 경우입니다.

예를 들어 CSV 컬럼 개수가 맞지 않거나 고정 길이 파일의 레코드 길이가 잘못된 상황입니다.

두 번째는 파일 형식은 정상이지만 데이터의 의미가 잘못된 경우입니다.

예를 들어 정산 금액이 음수이거나 거래 상태 코드가 허용되지 않은 값인 경우입니다.

이 두 오류는 서로 다른 단계에서 검증하는 것이 좋습니다.

```text
외부 파일
    │
    ▼
FlatFileItemReader
    │
    │ 파일 형식 검증
    ▼
ItemProcessor
    │
    │ 비즈니스 규칙 검증
    ▼
ItemWriter
    │
    │ 데이터 저장
    ▼
Database
```

이러한 구조를 사용하면 어떤 단계에서 오류가 발생했는지 구분하기 쉬워집니다.

#### 2. 정산 파일에서는 엄격한 검증 유지

결제나 정산 시스템에서는 입력 데이터의 정합성이 중요합니다.

예를 들어 거래 금액이 10자리로 정의되어 있는데 실제 데이터가 9자리만 전달되었다고 가정하겠습니다.

이때 strict(false)를 사용하여 부족한 필드를 허용하면 잘못된 금액이 처리될 가능성이 있습니다.

따라서 정산 파일처럼 필드의 길이와 개수가 명확하게 정의된 경우에는 strict(true)를 유지하는 것이 적절합니다.

#### 3. 잘못된 데이터의 원본과 오류 위치 관리

파일 처리 중 오류가 발생했다면 어떤 레코드에서 문제가 발생했는지 확인할 수 있어야 합니다.

예를 들어 다음과 같은 정보를 기록할 수 있습니다.

```text
파일명: settlement_20261201.txt

오류 라인: 152

오류 유형: IncorrectLineLengthException

예상 길이: 100

실제 길이: 98

처리 상태: REJECTED
```

이러한 정보를 별도의 오류 이력 테이블에 저장하면 외부 시스템과 데이터 오류를 확인하거나 재처리할 때 유용합니다.

단, 원본 전문에 개인정보나 결제 정보가 포함되어 있다면 원본 전체를 로그에 남기지 않도록 주의해야 합니다.

#### 4. 잘못된 데이터의 비율을 모니터링

외부 파일에서 일부 오류가 발생하는 것은 일시적인 현상일 수 있습니다.

하지만 오류 비율이 갑자기 증가했다면 외부 시스템의 파일 형식이 변경되었을 가능성이 있습니다.

예를 들어 다음과 같은 지표를 관리할 수 있습니다.

```text
전체 레코드: 100,000

정상 처리: 99,800

오류 레코드: 200

오류 비율: 0.2%
```

이러한 수치를 지속적으로 모니터링하면 외부 파일 생성 시스템의 변경이나 장애를 조기에 발견하는 데 도움이 됩니다.

#### 5. strict(false) 사용 시 데이터 손실 가능성 확인

strict(false)는 형식 검증을 완화하기 때문에 일부 입력 데이터가 잘리거나 빈 문자열로 처리될 수 있습니다.

예를 들어 예상 길이가 10자인데 12자의 데이터가 들어왔다면 마지막 2자가 제외될 수 있습니다.

이러한 상황에서 오류가 발생하지 않는다고 해서 정상적인 데이터라는 의미는 아닙니다.

따라서 strict(false)를 사용하는 경우에는 원본 데이터와 변환 결과를 비교하는 검증이 필요할 수 있습니다.

#### 6. 재처리 가능한 오류와 재처리해도 해결되지 않는 오류 구분

모든 오류에 Retry를 적용하는 것은 비효율적입니다.

예를 들어 네트워크 연결 오류는 시간이 지나면 해결될 수 있습니다.

하지만 CSV 컬럼 개수가 잘못된 문제는 동일한 데이터를 반복해서 읽어도 해결되지 않습니다.

따라서 다음과 같이 오류의 성격을 구분하는 것이 좋습니다.

| 오류 유형 | Retry 적합성 |
|---|---|
| 일시적인 네트워크 오류 | 상황에 따라 적합 |
| 데이터베이스 Deadlock | 상황에 따라 적합 |
| IncorrectTokenCountException | 일반적으로 부적합 |
| IncorrectLineLengthException | 일반적으로 부적합 |
| 데이터 타입 변환 오류 | 일반적으로 부적합 |

형식이 잘못된 데이터는 재시도보다는 입력 데이터 수정이나 Skip, Reject 처리 등이 적절할 수 있습니다.

#### 7. 입력 파일의 버전 관리

외부 시스템에서 전달하는 파일 형식은 변경될 수 있습니다.

예를 들어 기존에는 10개의 컬럼을 사용했지만 신규 버전에서 12개의 컬럼을 사용하는 경우입니다.

이때 기존 Tokenizer의 설정을 그대로 사용하면 IncorrectTokenCountException이 발생할 수 있습니다.

따라서 외부 파일의 버전을 관리하고, 버전에 따라 적절한 Tokenizer를 선택하는 구조를 고려할 수 있습니다.

#### 8. 오류가 발생한 레코드의 재처리 구조 설계

일부 데이터가 잘못되어 Skip이나 Reject 처리했다면 이후에 수정된 데이터를 재처리할 수 있어야 합니다.

예를 들어 다음과 같은 구조를 사용할 수 있습니다.

```text
입력 파일
    │
    ▼
FlatFileItemReader
    │
    ▼
데이터 검증
    │
    ├── 정상 데이터
    │       │
    │       ▼
    │   데이터베이스 저장
    │
    └── 오류 데이터
            │
            ▼
        Reject 저장소
            │
            ▼
        데이터 수정
            │
            ▼
        재처리
```

이러한 구조를 사용하면 전체 파일을 다시 처리하지 않고 오류 데이터만 재처리하는 기능을 구현할 수 있습니다.

다만 재처리 과정에서 동일한 데이터가 중복 저장되지 않도록 멱등성 있는 저장 구조가 필요합니다.

#### 9. 원본 데이터의 민감 정보 보호

FlatFileParseException은 오류가 발생한 원본 문자열을 제공할 수 있습니다.

이는 오류 분석에 유용하지만 원본 데이터에 민감한 정보가 포함된 경우 위험할 수 있습니다.

예를 들어 결제 전문이나 개인정보 파일이라면 카드 관련 식별 정보, 고객 식별 정보 등이 포함될 수 있습니다.

따라서 실제 운영 환경에서는 오류 라인과 오류 유형은 기록하되 민감한 데이터는 마스킹하거나 별도의 접근 제어가 적용된 저장소에 보관하는 것이 적절합니다.

#### 10. Tokenizer 설정에 대한 단위 테스트 작성

외부 파일의 형식이 정해져 있다면 Tokenizer 설정 자체를 테스트하는 것이 좋습니다.

예를 들어 다음과 같은 테스트를 구성할 수 있습니다.

```text
정상 길이 데이터 → 성공

예상보다 짧은 데이터 → 예외

예상보다 긴 데이터 → 예외

strict(false) → 부족한 필드 허용

잘못된 숫자 데이터 → 변환 오류
```

이러한 테스트를 작성하면 외부 파일 형식이 변경되거나 Tokenizer 설정을 수정했을 때 의도하지 않은 동작이 발생하는 것을 방지할 수 있습니다.

특히 고정 길이 파일은 Range 설정이 잘못되더라도 예외 없이 잘못된 데이터가 매핑될 수 있으므로 테스트의 중요성이 높습니다.

---

### LineTokenizer 예외 처리 구조 정리

지금까지 살펴본 내용을 전체 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["FlatFileItemReader"] --> B["LineMapper"]
    B --> C{"LineTokenizer 종류"}

    C --> D["DelimitedLineTokenizer"]
    C --> E["FixedLengthTokenizer"]

    D --> F{"토큰 개수 일치?"}
    E --> G{"문자열 길이 일치?"}

    F -->|"일치"| H["FieldSet 생성"]
    G -->|"일치"| H

    F -->|"불일치 + strict true"| I["IncorrectTokenCountException"]
    G -->|"불일치 + strict true"| J["IncorrectLineLengthException"]

    F -->|"불일치 + strict false"| K["부족한 토큰 보완 / 초과 토큰 제외"]
    G -->|"불일치 + strict false"| K

    K --> H

    I --> L["FlatFileParseException으로 감싸서 전달 가능"]
    J --> L

    H --> M["FieldSetMapper"]
    M --> N["Java 객체"]
```

이 구조에서 중요한 점은 세 가지입니다.

첫 번째로 DelimitedLineTokenizer와 FixedLengthTokenizer는 서로 다른 형식 오류를 검증합니다.

두 번째로 strict 설정을 false로 변경하면 일부 형식 오류를 허용할 수 있지만 모든 오류를 방지하는 것은 아닙니다.

세 번째로 실제 FlatFileItemReader를 통해 파일을 읽을 때는 Tokenizer의 예외가 FlatFileParseException으로 감싸져 전달될 수 있습니다.

따라서 파일 파싱 오류를 분석할 때는 예외의 발생 위치와 원인 예외를 함께 확인해야 합니다.

---

### 정리

Spring Batch는 파일을 읽고 문자열을 토큰화하는 과정에서 발생하는 오류를 구분하기 위해 여러 예외를 제공합니다.

`IncorrectTokenCountException`은 DelimitedLineTokenizer에서 예상한 토큰 개수와 실제 토큰 개수가 다를 때 발생합니다.

`IncorrectLineLengthException`은 FixedLengthTokenizer에서 설정한 문자열 길이와 실제 입력 문자열의 길이가 다를 때 발생합니다.

두 예외는 모두 `FlatFileFormatException`을 상속합니다.

반면 `FlatFileParseException`은 FlatFileItemReader의 레코드 매핑 과정에서 발생한 오류를 표현하며, ItemReaderException 계층에 속합니다.

따라서 Tokenizer에서 발생한 예외가 FlatFileItemReader를 거쳐 전달될 때는 FlatFileParseException으로 감싸질 수 있습니다.

또한 LineTokenizer는 strict 설정을 제공합니다.

strict의 기본값은 true이며, 설정한 데이터 형식에 맞지 않는 입력이 들어오면 예외를 발생시킬 수 있습니다.

반면 strict를 false로 설정하면 일부 형식 불일치를 허용할 수 있습니다.

하지만 strict(false)는 잘못된 데이터를 건너뛰는 기능이 아니며, 모든 파싱 오류를 방지하는 설정도 아닙니다.

부족한 필드가 빈 문자열로 처리되거나 초과 데이터가 제외될 수 있으므로 데이터 정합성이 중요한 업무에서는 주의해야 합니다.

특히 결제, 정산, 금융 데이터처럼 입력 형식이 명확하게 정의된 경우에는 엄격한 검증을 유지하고, 오류가 발생한 레코드를 별도로 관리하는 것이 적절합니다.

결국 LineTokenizer의 예외 처리를 이해한다는 것은 단순히 예외 클래스의 이름을 아는 것이 아닙니다.

**어떤 단계에서 어떤 오류가 발생하며, 해당 오류를 실패 처리할지, 허용할지, 제외할지 결정하는 정책까지 이해하는 것**입니다.

이러한 구조를 바탕으로 파일 기반 배치 시스템의 안정성과 데이터 정합성을 높일 수 있습니다.

#### 한 줄 요약

**Spring Batch의 LineTokenizer는 토큰 개수와 문자열 길이 불일치를 각각 IncorrectTokenCountException과 IncorrectLineLengthException으로 구분하며, strict 설정으로 일부 형식 검증을 완화할 수 있지만 안전한 오류 처리와 데이터 정합성 확보를 위해서는 FlatFileParseException의 원인 분석과 별도의 검증·Skip 정책이 필요합니다.**

## XML StaxEventItemReader - 개념 및 API 소개

### Spring Batch StaxEventItemReader의 개념과 XML 파싱 아키텍처 및 Spring OXM 동작 원리

Spring Batch는 다양한 데이터 소스에서 데이터를 읽어 처리할 수 있도록 여러 ItemReader 구현체를 제공합니다.

대표적으로 다음과 같은 구현체가 있습니다.

| 데이터 형식 | ItemReader |
|---|---|
| CSV, TXT | FlatFileItemReader |
| XML | StaxEventItemReader |
| JSON | JsonItemReader |
| JDBC | JdbcCursorItemReader, JdbcPagingItemReader |
| JPA | JpaCursorItemReader, JpaPagingItemReader |

이 중 `StaxEventItemReader`는 XML 문서에서 데이터를 읽어 Java 객체로 변환하는 ItemReader입니다.

XML은 JSON이나 CSV와 달리 태그를 이용하여 데이터의 구조와 계층 관계를 표현합니다.

예를 들어 다음과 같은 XML 문서가 있다고 가정하겠습니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<trades>
    <trade>
        <isin>KR000001</isin>
        <quantity>10</quantity>
        <price>15000.50</price>
        <customer>Customer1</customer>
    </trade>

    <trade>
        <isin>KR000002</isin>
        <quantity>20</quantity>
        <price>25000.00</price>
        <customer>Customer2</customer>
    </trade>
</trades>
```

이 문서에는 `trades`라는 최상위 요소가 존재합니다.

그리고 그 안에 두 개의 `trade` 요소가 포함되어 있습니다.

각 trade 요소는 하나의 거래 데이터를 표현합니다.

일반적인 Java 애플리케이션에서 이러한 XML 데이터를 처리하려면 다음 과정이 필요합니다.

1. XML 파일을 읽습니다.
2. XML 문서의 구조를 분석합니다.
3. 필요한 XML 요소를 추출합니다.
4. 추출한 요소의 데이터를 Java 객체에 매핑합니다.
5. 생성된 객체를 비즈니스 로직으로 전달합니다.

Spring Batch는 이러한 작업을 위해 `StaxEventItemReader`를 제공합니다.

StaxEventItemReader는 XML 문서 전체를 한 번에 Java 객체 목록으로 변환하지 않습니다.

대신 XML 문서에서 설정된 요소를 하나씩 찾아 **Fragment 단위로 읽고, 해당 Fragment를 하나의 Java 객체로 변환합니다.**

예를 들어 위의 XML에서는 다음과 같은 결과를 반환할 수 있습니다.

```text
첫 번째 read()

Trade {
    isin = "KR000001"
    quantity = 10
    price = 15000.50
    customer = "Customer1"
}

두 번째 read()

Trade {
    isin = "KR000002"
    quantity = 20
    price = 25000.00
    customer = "Customer2"
}

세 번째 read()

null
```

이렇게 생성한 Trade 객체는 Spring Batch의 Chunk 처리 구조로 전달됩니다.

이번에는 XML 파싱의 기본 개념부터 Java의 XML API, StAX의 내부 동작, Spring OXM, Fragment 기반 처리, StaxEventItemReader의 아키텍처와 실제 설정 방법까지 자세히 살펴보겠습니다.

---

### XML 처리의 기본 개념

#### XML이란?

XML은 eXtensible Markup Language의 약자로, 데이터를 구조화하여 표현하기 위한 마크업 언어입니다.

XML은 태그를 이용하여 데이터의 의미와 계층 구조를 표현합니다.

예를 들어 다음과 같습니다.

```xml
<customer>
    <name>user1</name>
    <age>30</age>
    <address>
        <city>Seoul</city>
        <zipcode>12345</zipcode>
    </address>
</customer>
```

여기서 `customer`는 최상위 요소입니다.

그 아래에는 name, age, address라는 하위 요소가 존재합니다.

address는 다시 city와 zipcode라는 하위 요소를 가지고 있습니다.

따라서 XML은 다음과 같은 트리 형태로 표현할 수 있습니다.

```mermaid
flowchart TD
    A["customer"] --> B["name"]
    A --> C["age"]
    A --> D["address"]

    B --> E["user1"]
    C --> F["30"]

    D --> G["city"]
    D --> H["zipcode"]

    G --> I["Seoul"]
    H --> J["12345"]
```

이러한 구조를 분석하기 위해 Java는 여러 XML 파싱 API를 제공합니다.

대표적인 방식은 다음 세 가지입니다.

- DOM
- SAX
- StAX

각 방식은 XML 데이터를 처리하는 방법과 메모리 사용 구조에 차이가 있습니다.

---

### Java에서 제공하는 XML 파싱 방식

### DOM(Document Object Model)

#### DOM이란?

DOM은 XML 문서 전체를 메모리에 로드한 뒤, 문서의 각 요소를 트리 형태의 객체로 구성하여 처리하는 방식입니다.

예를 들어 다음과 같은 XML 문서가 있다고 가정하겠습니다.

```xml
<customers>
    <customer>
        <name>user1</name>
        <age>30</age>
    </customer>

    <customer>
        <name>user2</name>
        <age>29</age>
    </customer>
</customers>
```

DOM 파서는 이 XML 문서를 읽고 다음과 같은 트리 구조를 생성합니다.

```mermaid
flowchart TD
    A["customers"] --> B["customer"]
    A --> C["customer"]

    B --> D["name: user1"]
    B --> E["age: 30"]

    C --> F["name: user2"]
    C --> G["age: 29"]
```

이렇게 생성한 DOM 트리는 메모리에 유지됩니다.

애플리케이션은 이 트리를 탐색하여 원하는 데이터를 조회하거나 수정할 수 있습니다.

#### DOM 처리 과정

```text
XML 파일
   │
   ▼
XML 문서 전체 읽기
   │
   ▼
DOM Parser
   │
   ▼
Document 객체 생성
   │
   ▼
Node Tree 생성
   │
   ▼
원하는 Node 탐색
   │
   ▼
데이터 처리
```

#### DOM의 장점

DOM의 가장 큰 장점은 XML 문서의 구조를 유연하게 탐색할 수 있다는 것입니다.

문서 전체가 메모리에 존재하기 때문에 특정 요소에 접근하거나 부모·자식 노드 사이를 이동하기 쉽습니다.

또한 XML 문서의 구조를 변경하거나 특정 요소를 추가하고 삭제하는 작업도 수행할 수 있습니다.

#### DOM의 단점

DOM은 XML 문서 전체를 메모리에 로드합니다.

따라서 XML 문서가 커질수록 메모리 사용량이 증가합니다.

예를 들어 수백 MB 또는 수 GB에 달하는 XML 파일을 DOM 방식으로 처리한다면 상당한 메모리가 필요할 수 있습니다.

또한 문서 전체를 파싱하고 객체 트리를 구성해야 하므로 첫 번째 데이터에 접근하기 전에 초기 처리 비용이 발생합니다.

#### DOM의 주요 특징

| 구분 | 설명 |
|---|---|
| 처리 방식 | 문서 전체를 트리로 구성 |
| 메모리 사용 | 상대적으로 많음 |
| 데이터 접근 | 임의 접근 및 탐색 가능 |
| 부모·자식 노드 이동 | 용이 |
| 문서 수정 | 지원 |
| 대용량 파일 처리 | 메모리 부담 발생 가능 |

DOM은 XML 문서 전체를 분석하거나 수정해야 하는 작업에 적합합니다.

반면 단순히 XML 레코드를 순차적으로 읽어 처리하는 대용량 배치에서는 상대적으로 비효율적일 수 있습니다.

---

### SAX(Simple API for XML)

#### SAX란?

SAX는 XML 문서를 순차적으로 읽으면서 요소가 등장할 때마다 이벤트를 발생시키는 방식입니다.

DOM처럼 문서 전체를 메모리에 로드하여 트리를 구성하지 않습니다.

대신 XML 문서를 읽는 과정에서 이벤트를 애플리케이션에 전달합니다.

예를 들어 다음과 같은 XML이 있다고 가정하겠습니다.

```xml
<customer>
    <name>user1</name>
    <age>30</age>
</customer>
```

SAX 파서는 문서를 읽으면서 다음과 같은 이벤트를 발생시킵니다.

```text
startElement("customer")

startElement("name")

characters("user1")

endElement("name")

startElement("age")

characters("30")

endElement("age")

endElement("customer")
```

애플리케이션은 미리 등록한 이벤트 핸들러를 통해 이러한 이벤트를 처리합니다.

#### SAX의 Push 방식

SAX는 일반적으로 Push 기반 파싱 방식으로 분류됩니다.

여기서 Push란 파서가 XML 문서를 읽으면서 이벤트를 애플리케이션에 전달한다는 의미입니다.

```mermaid
flowchart TD
    A["XML 파일"] --> B["SAX Parser"]

    B --> C["startElement 이벤트"]
    B --> D["characters 이벤트"]
    B --> E["endElement 이벤트"]

    C --> F["Application Handler"]
    D --> F
    E --> F
```

애플리케이션은 이벤트 핸들러를 등록합니다.

이후 XML 파서가 문서를 읽으면서 발생시키는 이벤트를 전달받습니다.

#### SAX의 장점

SAX는 문서 전체를 메모리에 로드하지 않습니다.

따라서 큰 XML 파일을 처리할 때 메모리 사용량을 줄일 수 있습니다.

또한 문서를 순차적으로 읽으면서 필요한 데이터를 처리할 수 있습니다.

#### SAX의 단점

SAX에서는 파서가 이벤트를 발생시키는 순서에 따라 데이터가 전달됩니다.

애플리케이션이 다음 데이터를 원하는 시점에 하나씩 요청하는 구조가 아닙니다.

또한 이전에 읽었던 요소로 다시 이동하거나 특정 위치를 임의로 탐색하는 작업이 어렵습니다.

필요한 데이터를 조합하려면 이벤트 사이의 상태를 직접 관리해야 하는 경우도 많습니다.

#### SAX의 주요 특징

| 구분 | 설명 |
|---|---|
| 처리 방식 | 이벤트 기반 |
| 이벤트 전달 | Push |
| 메모리 사용 | 상대적으로 적음 |
| 데이터 접근 | 순차 접근 |
| 이전 요소로 이동 | 어려움 |
| 이벤트 처리 | Handler 사용 |
| 대용량 파일 처리 | 적합 |

이러한 특징 때문에 SAX는 대용량 XML을 순차적으로 처리할 때 유리합니다.

하지만 애플리케이션이 XML 파싱 과정을 세밀하게 제어하기에는 불편한 부분이 있습니다.

---

### StAX(Streaming API for XML)

#### StAX란?

StAX는 XML 문서를 스트리밍 방식으로 처리하기 위한 Java API입니다.

StAX 역시 DOM처럼 XML 문서 전체를 메모리에 로드하지 않습니다.

하지만 SAX와 달리 애플리케이션이 직접 다음 XML 이벤트를 요청합니다.

따라서 StAX는 **Pull 기반 XML 파싱 API**입니다.

이 차이가 매우 중요합니다.

SAX에서는 파서가 이벤트를 애플리케이션에 전달합니다.

반면 StAX에서는 애플리케이션이 파서에 다음 이벤트를 요청합니다.

```text
SAX

XML Parser
    │
    │ 이벤트 전달
    ▼
Application
```

```text
StAX

Application
    │
    │ 다음 이벤트 요청
    ▼
XML Parser
    │
    │ 이벤트 반환
    ▼
Application
```

즉, StAX에서는 애플리케이션이 데이터 처리 흐름을 직접 제어할 수 있습니다.

#### StAX의 동작 방식

다음과 같은 XML 문서가 있다고 가정하겠습니다.

```xml
<customers>
    <customer>
        <name>user1</name>
    </customer>

    <customer>
        <name>user2</name>
    </customer>
</customers>
```

StAX는 XML 문서를 순차적으로 읽습니다.

애플리케이션이 다음 이벤트를 요청하면 XML 파서는 현재 위치에서 다음 이벤트를 반환합니다.

```text
Application
    │
    ▼
nextEvent()
    │
    ▼
<customers>
    │
    ▼
nextEvent()
    │
    ▼
<customer>
    │
    ▼
nextEvent()
    │
    ▼
<name>
    │
    ▼
nextEvent()
    │
    ▼
user1
```

이러한 방식으로 필요한 데이터를 순차적으로 처리합니다.

#### StAX의 장점

StAX는 스트리밍 방식으로 XML 문서를 처리하기 때문에 메모리 사용량을 줄일 수 있습니다.

또한 애플리케이션에서 다음 이벤트를 요청하는 시점을 제어할 수 있습니다.

따라서 XML 데이터를 한 건씩 읽어 처리하는 배치 시스템과 잘 맞습니다.

#### StAX의 한계

StAX는 순차적인 XML 파싱 방식입니다.

따라서 DOM처럼 전체 문서를 자유롭게 탐색하거나 임의 위치로 이동하는 기능을 기본적으로 제공하지 않습니다.

또한 XML 구조가 복잡하다면 이벤트를 분석하고 필요한 데이터를 조합하는 별도의 로직이 필요할 수 있습니다.

이러한 객체 변환 작업을 단순화하기 위해 Spring Batch는 Spring OXM과 연동합니다.

---

### DOM, SAX, StAX 비교

세 가지 XML 파싱 방식을 비교하면 다음과 같습니다.

| 구분 | DOM | SAX | StAX |
|---|---|---|---|
| 처리 모델 | 문서 트리 | 이벤트 기반 | 스트리밍 기반 |
| 데이터 제어 | 트리 탐색 | Push | Pull |
| 문서 전체 메모리 로드 | 일반적으로 수행 | 불필요 | 불필요 |
| 메모리 사용 | 상대적으로 많음 | 상대적으로 적음 | 상대적으로 적음 |
| 임의 접근 | 가능 | 어려움 | 어려움 |
| 순차 처리 | 가능 | 가능 | 가능 |
| 이벤트 제어 | 해당 없음 | 파서 중심 | 애플리케이션 중심 |
| 대용량 XML | 메모리 부담 가능 | 적합 | 적합 |
| 배치 처리 | 상황에 따라 사용 | 직접 구현 가능 | Spring Batch에서 활용 |

여기서 DOM을 엄밀하게 SAX나 StAX와 같은 Pull·Push 이벤트 파서로 구분하는 것은 적절하지 않습니다.

DOM은 문서를 트리 형태로 메모리에 구성하고 탐색하는 모델입니다.

SAX는 Push 방식의 이벤트 파서이고, StAX는 Pull 방식의 스트리밍 파서입니다.

따라서 세 기술은 XML을 처리하는 접근 방식 자체가 다릅니다.

---

### StAX의 두 가지 API

StAX는 XML을 읽기 위한 두 가지 대표적인 API를 제공합니다.

- Iterator API
- Cursor API

두 API 모두 Pull 기반이지만 데이터를 접근하는 방법에 차이가 있습니다.

---

### Iterator API

#### 기본 개념

Iterator API는 XML 이벤트를 객체 형태로 반환하는 방식입니다.

대표적인 인터페이스는 `XMLEventReader`입니다.

`XMLEventReader`는 다음과 같은 메서드를 제공합니다.

```java
XMLEvent nextEvent();
```

애플리케이션이 `nextEvent()`를 호출하면 XML 파서는 다음 이벤트를 반환합니다.

#### XMLEventReader의 동작

```java
while (eventReader.hasNext()) {

    XMLEvent event = eventReader.nextEvent();

    if (event.isStartElement()) {
        System.out.println("Start Element");
    }

    if (event.isEndElement()) {
        System.out.println("End Element");
    }
}
```

위 코드는 XML 이벤트를 순차적으로 읽습니다.

`XMLEvent`는 XML 문서의 다양한 정보를 표현합니다.

대표적으로 다음과 같은 이벤트가 있습니다.

| 이벤트 | 의미 |
|---|---|
| StartDocument | XML 문서 시작 |
| EndDocument | XML 문서 종료 |
| StartElement | 요소 시작 |
| EndElement | 요소 종료 |
| Characters | 문자 데이터 |
| Comment | XML 주석 |
| ProcessingInstruction | 처리 명령 |

예를 들어 다음 XML을 읽는다고 가정하겠습니다.

```xml
<name>user1</name>
```

다음과 같은 이벤트를 얻을 수 있습니다.

```text
StartElement(name)

Characters(user1)

EndElement(name)
```

#### Iterator API의 특징

Iterator API는 XML 이벤트를 객체 형태로 반환하므로 이벤트에 대한 정보를 명확하게 다룰 수 있습니다.

또한 이벤트 객체를 전달하거나 보관할 수 있습니다.

다만 이벤트 객체를 생성하기 때문에 Cursor API보다 객체 할당 비용이 발생할 수 있습니다.

---

### Cursor API

#### 기본 개념

Cursor API는 XML 문서의 현재 위치를 커서로 관리하는 방식입니다.

대표적인 인터페이스는 `XMLStreamReader`입니다.

이 방식은 JDBC의 ResultSet과 유사한 형태로 이해할 수 있습니다.

XMLStreamReader는 다음과 같은 메서드를 제공합니다.

```java
int next();
```

`next()`를 호출하면 다음 XML 이벤트 위치로 이동합니다.

현재 위치의 데이터는 별도의 메서드를 통해 조회합니다.

#### XMLStreamReader 예제

```java
while (xmlStreamReader.hasNext()) {

    int eventType = xmlStreamReader.next();

    if (eventType == XMLStreamConstants.START_ELEMENT) {

        String elementName =
                xmlStreamReader.getLocalName();

        System.out.println(elementName);
    }
}
```

여기서는 `next()`를 호출하여 다음 이벤트 위치로 이동합니다.

그리고 `getLocalName()`을 사용하여 현재 요소의 이름을 조회합니다.

#### Cursor API의 특징

Cursor API는 현재 커서가 가리키는 이벤트의 정보를 직접 조회합니다.

Iterator API처럼 모든 이벤트를 별도의 이벤트 객체로 반환할 필요가 없기 때문에 객체 생성 부담을 줄일 수 있는 경우가 있습니다.

하지만 이벤트 정보를 다음 단계로 전달하거나 보관해야 한다면 별도의 데이터를 추출하여 저장해야 합니다.

---

### Iterator API와 Cursor API 비교

| 구분 | Iterator API | Cursor API |
|---|---|---|
| 대표 인터페이스 | XMLEventReader | XMLStreamReader |
| 이동 메서드 | nextEvent() | next() |
| 반환값 | XMLEvent 객체 | 이벤트 타입 |
| 이벤트 접근 | 이벤트 객체 사용 | 현재 커서의 메서드 사용 |
| 객체 생성 | 이벤트 객체 생성 | 상대적으로 적음 |
| 상태 관리 | 이벤트 객체 중심 | 커서 위치 중심 |
| 처리 모델 | Pull | Pull |

Spring Batch의 `StaxEventItemReader`는 이름에서도 알 수 있듯이 StAX의 Event 기반 API를 활용합니다.

이후 XML Fragment를 추출하고 Spring OXM을 통해 Java 객체로 변환합니다.

---

### Spring OXM이란?

#### 기본 개념

Spring OXM은 Object/XML Mapping의 약자입니다.

Java 객체와 XML 문서 사이의 변환 작업을 추상화한 기술입니다.

Spring OXM은 XML 데이터를 Java 객체로 변환하거나, Java 객체를 XML로 변환하는 기능을 제공합니다.

```mermaid
flowchart LR
    A["Java Object"] --> B["Marshaller"]
    B --> C["XML"]

    C --> D["Unmarshaller"]
    D --> A
```

Spring OXM의 핵심 인터페이스는 다음 두 가지입니다.

- `Marshaller`
- `Unmarshaller`

이 두 인터페이스는 서로 반대 방향의 변환 작업을 담당합니다.

---

### Marshaller

#### Marshaller란?

Marshaller는 Java 객체를 XML로 변환하는 역할을 담당합니다.

이를 Marshalling이라고 합니다.

예를 들어 다음과 같은 Java 객체가 있다고 가정하겠습니다.

```java
Trade trade = new Trade();

trade.setIsin("KR000001");
trade.setQuantity(new BigDecimal("10"));
trade.setPrice(new BigDecimal("15000.50"));
trade.setCustomer("Customer1");
```

Marshaller는 해당 객체를 XML로 변환할 수 있습니다.

```xml
<trade>
    <isin>KR000001</isin>
    <quantity>10</quantity>
    <price>15000.50</price>
    <customer>Customer1</customer>
</trade>
```

변환 방향은 다음과 같습니다.

```text
Java Object
     │
     ▼
Marshaller
     │
     ▼
XML
```

Spring Batch에서 Java 객체를 XML 파일로 저장할 때는 `StaxEventItemWriter`와 Marshaller를 함께 사용할 수 있습니다.

---

### Unmarshaller

#### Unmarshaller란?

Unmarshaller는 XML 데이터를 Java 객체로 변환하는 역할을 담당합니다.

이를 Unmarshalling이라고 합니다.

예를 들어 다음과 같은 XML 데이터가 있다고 가정하겠습니다.

```xml
<trade>
    <isin>KR000001</isin>
    <quantity>10</quantity>
    <price>15000.50</price>
    <customer>Customer1</customer>
</trade>
```

Unmarshaller는 해당 XML을 다음과 같은 Java 객체로 변환합니다.

```text
Trade {
    isin = "KR000001"
    quantity = 10
    price = 15000.50
    customer = "Customer1"
}
```

변환 방향은 다음과 같습니다.

```text
XML
  │
  ▼
Unmarshaller
  │
  ▼
Java Object
```

Spring Batch의 `StaxEventItemReader`는 이 Unmarshaller를 사용합니다.

여기서 중요한 점은 **StaxEventItemReader가 XML의 각 필드를 직접 Java 객체에 매핑하는 것이 아니라, XML 객체 변환 작업을 Unmarshaller에 위임한다는 사실**입니다.

---

### Spring OXM의 주요 인터페이스

Spring OXM은 다음과 같은 인터페이스를 제공합니다.

#### Marshaller 인터페이스

```java
public interface Marshaller {

    boolean supports(Class<?> clazz);

    void marshal(
            Object graph,
            Result result
    ) throws XmlMappingException, IOException;
}
```

Marshaller는 Java 객체와 XML 출력 대상을 전달받아 XML로 변환합니다.

#### Unmarshaller 인터페이스

```java
public interface Unmarshaller {

    boolean supports(Class<?> clazz);

    Object unmarshal(Source source)
            throws XmlMappingException, IOException;
}
```

Unmarshaller는 XML 입력을 전달받아 Java 객체로 변환합니다.

이러한 인터페이스를 사용하면 Spring Batch가 특정 XML 바인딩 기술의 구현 방식에 직접 의존하지 않아도 됩니다.

---

### Spring OXM의 구현체

Spring OXM은 여러 XML 바인딩 기술과 연동할 수 있도록 추상화 계층을 제공합니다.

대표적으로 다음과 같은 구현체와 기술이 있습니다.

| 기술 | 특징 |
|---|---|
| JAXB | XML과 Java 객체를 매핑하는 표준적인 바인딩 방식 |
| XStream | Java 객체와 XML의 직렬화·역직렬화 지원 |
| Jackson XML | Jackson 기반 XML 데이터 바인딩 |
| XMLBeans | XML Schema 기반 객체 처리 |
| Castor | 과거 XML 객체 매핑에 사용된 기술 |

여기서 중요한 점은 Spring Batch가 특정 XML 바인딩 라이브러리를 강제하지 않는다는 것입니다.

StaxEventItemReader는 Spring OXM의 `Unmarshaller` 인터페이스를 사용합니다.

따라서 필요한 XML 바인딩 전략을 선택하여 사용할 수 있습니다.

다만 최신 Spring Framework에서 실제 지원하는 구현체와 필요한 의존성은 버전별로 확인해야 합니다.

또한 오래된 XML 바인딩 라이브러리는 유지보수 상태와 보안성을 검토해야 합니다.

---

### Spring Batch에서 XML을 처리하는 구조

이제 StAX와 Spring OXM이 어떻게 연결되는지 살펴보겠습니다.

Spring Batch의 StaxEventItemReader는 크게 두 가지 역할을 수행합니다.

첫 번째는 XML 문서에서 처리할 데이터를 Fragment 단위로 추출하는 작업입니다.

두 번째는 추출한 Fragment를 Unmarshaller에 전달하여 Java 객체로 변환하는 작업입니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["XML 파일"] --> B["Resource"]
    B --> C["StaxEventItemReader"]

    C --> D["XMLEventReader"]
    D --> E["Fragment 검색"]

    E --> F["XML Fragment 추출"]
    F --> G["Spring OXM"]

    G --> H["Unmarshaller"]
    H --> I["Java Object"]

    I --> J["Input Chunk"]
    J --> K["ItemProcessor"]
    K --> L["ItemWriter"]
```

여기서 FlatFileItemReader와 비교하면 다음과 같은 차이가 있습니다.

| 구분 | FlatFileItemReader | StaxEventItemReader |
|---|---|---|
| 입력 형식 | CSV, TXT | XML |
| 기본 처리 단위 | 논리적 레코드 | XML Fragment |
| 데이터 분석 | LineTokenizer | StAX |
| 객체 변환 | FieldSetMapper | Unmarshaller |
| 변환 추상화 | LineMapper | Spring OXM 등 |
| 최종 반환값 | Java 객체 | Java 객체 |
| Chunk 처리 | 지원 | 지원 |

두 Reader는 입력 데이터를 분석하는 방식이 다릅니다.

하지만 최종적으로 Java 객체를 반환한다는 점에서는 동일합니다.

따라서 이후 ItemProcessor와 ItemWriter의 처리 구조를 재사용할 수 있습니다.

---

### XML Fragment란?

#### Fragment의 개념

Fragment는 XML 문서 전체가 아니라 특정 요소를 기준으로 구분한 논리적인 XML 조각입니다.

예를 들어 다음 XML 문서가 있다고 가정하겠습니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<trades>
    <trade>
        <isin>KR000001</isin>
        <quantity>10</quantity>
        <price>15000.50</price>
        <customer>Customer1</customer>
    </trade>

    <trade>
        <isin>KR000002</isin>
        <quantity>20</quantity>
        <price>25000.00</price>
        <customer>Customer2</customer>
    </trade>

    <trade>
        <isin>KR000003</isin>
        <quantity>30</quantity>
        <price>35000.00</price>
        <customer>Customer3</customer>
    </trade>
</trades>
```

이 문서의 최상위 요소는 `trades`입니다.

하지만 실제로 처리하려는 데이터는 각각의 `trade` 요소입니다.

따라서 StaxEventItemReader에서 Fragment Root Element를 `trade`로 설정할 수 있습니다.

그러면 다음과 같이 세 개의 Fragment로 구분합니다.

```text
XML Document
    │
    ├── Fragment 1
    │     <trade>...</trade>
    │
    ├── Fragment 2
    │     <trade>...</trade>
    │
    └── Fragment 3
          <trade>...</trade>
```

각 Fragment는 하나의 독립적인 데이터 처리 단위가 됩니다.

#### Fragment Root Element

Fragment Root Element는 하나의 Fragment를 구분하기 위한 기준 요소입니다.

예를 들어 다음과 같은 설정을 사용합니다.

```java
.addFragmentRootElements("trade")
```

이는 XML 문서에서 `trade` 요소를 찾아 해당 요소 전체를 하나의 Fragment로 처리하겠다는 의미입니다.

```xml
<trade>
    <isin>KR000001</isin>
    <quantity>10</quantity>
    <price>15000.50</price>
    <customer>Customer1</customer>
</trade>
```

이 Fragment에는 trade 요소의 시작 태그, 하위 요소, 텍스트 데이터, 종료 태그가 포함됩니다.

따라서 `trade` 요소 하나가 Java의 Trade 객체 하나로 변환될 수 있습니다.

---

### Fragment 단위 처리가 중요한 이유

XML 파일에 수십만 개의 trade 요소가 있다고 가정하겠습니다.

DOM을 이용해 문서 전체를 메모리에 로드한다면 상당한 메모리가 필요할 수 있습니다.

반면 StaxEventItemReader는 XML 문서에서 필요한 Fragment를 순차적으로 추출합니다.

```text
trades.xml
    │
    ▼
Fragment 1 읽기
    │
    ▼
Trade 객체 반환
    │
    ▼
Fragment 2 읽기
    │
    ▼
Trade 객체 반환
    │
    ▼
Fragment 3 읽기
    │
    ▼
Trade 객체 반환
```

이 방식에서는 XML 문서 전체를 하나의 DOM 트리로 만들 필요가 없습니다.

따라서 큰 XML 파일을 처리할 때 메모리 사용량을 줄이는 데 도움이 됩니다.

다만 Fragment 내부의 XML을 객체로 변환하는 과정에서 메모리가 사용됩니다.

즉, **StaxEventItemReader가 XML 문서 전체를 메모리에 로드하지 않는다고 해서 메모리 사용량이 항상 일정하거나 무제한 크기의 Fragment를 안전하게 처리할 수 있다는 의미는 아닙니다.**

특히 하나의 Fragment 자체가 매우 크거나 복잡하다면 Unmarshaller의 구현 방식에 따라 상당한 메모리가 필요할 수 있습니다.

---

### StaxEventItemReader의 내부 처리 과정

StaxEventItemReader는 XML Fragment를 Java 객체로 변환하기 위해 다음과 같은 과정을 수행합니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as StaxEventItemReader
    participant EventReader as XMLEventReader
    participant FragmentReader as FragmentEventReader
    participant OXM as Spring OXM
    participant Unmarshaller

    Step->>Reader: read()

    Reader->>EventReader: 다음 XML 이벤트 탐색

    EventReader-->>Reader: trade 시작 요소 발견

    Reader->>FragmentReader: Fragment 시작 위치 지정

    FragmentReader->>FragmentReader: trade 요소 범위 읽기

    FragmentReader-->>Reader: XML Fragment

    Reader->>OXM: Fragment 전달

    OXM->>Unmarshaller: unmarshal(Fragment)

    Unmarshaller-->>OXM: Trade 객체

    OXM-->>Reader: Trade 객체

    Reader-->>Step: Trade 객체 반환
```

구체적인 실행 과정을 살펴보겠습니다.

#### 1. XML 파일 열기

StaxEventItemReader는 Resource를 이용하여 XML 파일에 접근합니다.

```java
.resource(
        new ClassPathResource("trades.xml")
)
```

파일이 열리면 StAX 기반 XML 이벤트 판독기를 생성합니다.

#### 2. Fragment Root Element 검색

설정된 Fragment Root Element를 찾습니다.

```java
.addFragmentRootElements("trade")
```

XML 문서에서 다음 요소를 찾습니다.

```xml
<trade>
```

#### 3. Fragment 추출

trade 요소의 시작부터 종료까지를 하나의 Fragment로 처리합니다.

```xml
<trade>
    <isin>KR000001</isin>
    <quantity>10</quantity>
    <price>15000.50</price>
    <customer>Customer1</customer>
</trade>
```

#### 4. Unmarshaller 호출

추출된 Fragment를 Unmarshaller에 전달합니다.

```text
XML Fragment
     │
     ▼
Unmarshaller
```

Unmarshaller는 XML과 Java 객체 사이의 매핑 규칙에 따라 객체를 생성합니다.

#### 5. Java 객체 반환

최종적으로 다음과 같은 Trade 객체가 생성됩니다.

```text
Trade {
    isin = "KR000001"
    quantity = 10
    price = 15000.50
    customer = "Customer1"
}
```

StaxEventItemReader는 해당 객체를 하나의 Item으로 반환합니다.

#### 6. 다음 Fragment 처리

다음 `read()` 호출에서는 이어지는 Fragment를 찾아 동일한 과정을 반복합니다.

더 이상 처리할 Fragment가 없다면 `null`을 반환합니다.

---

### FragmentEventReader의 역할

StaxEventItemReader의 내부 구조에는 `FragmentEventReader`라는 구성 요소가 있습니다.

FragmentEventReader는 XML Fragment를 독립적인 XML 문서처럼 처리할 수 있도록 지원합니다.

XML 문서는 일반적으로 하나의 최상위 요소를 가져야 합니다.

하지만 StaxEventItemReader가 읽는 데이터는 원본 XML 문서의 일부입니다.

예를 들어 다음과 같습니다.

```xml
<trades>
    <trade>
        <isin>KR000001</isin>
    </trade>
</trades>
```

전체 XML의 최상위 요소는 trades입니다.

하지만 실제로 객체로 변환하려는 대상은 trade입니다.

이때 FragmentEventReader는 trade 요소를 독립적인 XML 문서처럼 취급할 수 있도록 필요한 이벤트를 구성합니다.

개념적으로 다음과 같습니다.

```text
원본 XML 문서

<trades>
    <trade>
        <isin>KR000001</isin>
    </trade>
</trades>
```

```text
추출된 Fragment

<trade>
    <isin>KR000001</isin>
</trade>
```

```text
독립적인 XML 문서처럼 처리

StartDocument
    │
    ▼
<trade>
    │
    ▼
<isin>KR000001</isin>
    │
    ▼
</trade>
    │
    ▼
EndDocument
```

이렇게 하면 Unmarshaller는 하나의 Fragment를 독립적인 XML 입력으로 처리할 수 있습니다.

여기서 모든 Fragment가 반드시 DOM 트리로 생성된다는 의미는 아닙니다.

FragmentEventReader는 XML 이벤트 스트림을 다루며, 실제 객체 변환 과정은 사용한 Unmarshaller 구현체에 따라 달라집니다.

---

### StaxEventItemReader의 주요 구성 요소

StaxEventItemReader는 다음과 같은 구성 요소를 사용합니다.

| 구성 요소 | 역할 |
|---|---|
| Resource | XML 파일을 표현 |
| XMLEventReader | XML 이벤트를 순차적으로 읽음 |
| FragmentEventReader | XML Fragment를 독립적인 문서처럼 처리 |
| Unmarshaller | XML Fragment를 Java 객체로 변환 |
| Fragment Root Elements | Fragment를 구분할 요소 이름 |
| ExecutionContext | 재시작에 필요한 상태 정보 저장 |

이러한 구조는 FlatFileItemReader와 비교하면 이해하기 쉽습니다.

```text
FlatFileItemReader

Resource
    │
    ▼
한 줄 읽기
    │
    ▼
LineMapper
    │
    ▼
Java Object
```

```text
StaxEventItemReader

Resource
    │
    ▼
XML Fragment 읽기
    │
    ▼
Unmarshaller
    │
    ▼
Java Object
```

두 Reader는 입력 데이터의 표현 방식이 다르지만 결과적으로 Java 객체를 반환합니다.

따라서 Spring Batch의 Chunk 처리 구조에서는 동일한 ItemReader 인터페이스를 기반으로 사용할 수 있습니다.

---

### StaxEventItemReaderBuilder

Spring Batch는 StaxEventItemReader를 간단하게 생성할 수 있도록 `StaxEventItemReaderBuilder`를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new StaxEventItemReaderBuilder<Trade>()
        .name("tradeXmlReader")
        .resource(
                new ClassPathResource("trades.xml")
        )
        .addFragmentRootElements("trade")
        .unmarshaller(tradeUnmarshaller)
        .saveState(true)
        .build();
```

이 코드에서는 StaxEventItemReader를 생성하기 위한 주요 설정을 지정합니다.

각 API의 역할을 살펴보겠습니다.

#### name()

```java
.name("tradeXmlReader")
```

Reader의 이름을 지정합니다.

이 이름은 ExecutionContext에 저장되는 상태 정보를 구분하는 데 사용됩니다.

특히 재시작 가능한 배치에서는 Reader의 상태 정보를 명확하게 관리하는 것이 중요합니다.

#### resource()

```java
.resource(
        new ClassPathResource("trades.xml")
)
```

읽어야 할 XML 파일을 지정합니다.

CSV 파일을 읽을 때와 마찬가지로 Spring의 Resource 인터페이스를 사용합니다.

따라서 ClassPathResource, FileSystemResource 등 다양한 구현체를 사용할 수 있습니다.

#### addFragmentRootElements()

```java
.addFragmentRootElements("trade")
```

Fragment의 기준이 되는 XML 요소를 지정합니다.

예를 들어 XML 문서에 여러 trade 요소가 있다면 각 trade 요소가 하나의 Fragment로 처리됩니다.

여러 종류의 Fragment를 처리해야 한다면 여러 요소 이름을 등록할 수도 있습니다.

다만 실제 반환되는 객체의 타입과 Unmarshaller의 매핑 규칙이 일치해야 합니다.

#### unmarshaller()

```java
.unmarshaller(tradeUnmarshaller)
```

XML Fragment를 Java 객체로 변환할 Unmarshaller를 등록합니다.

이 설정이 객체 매핑 과정의 핵심입니다.

StaxEventItemReader는 XML을 직접 Java 객체에 매핑하지 않고 등록한 Unmarshaller에 변환을 위임합니다.

#### saveState()

```java
.saveState(true)
```

Reader의 상태 정보를 ExecutionContext에 저장할지 지정합니다.

기본적으로 재시작 가능한 배치에서는 상태 저장을 활성화하는 것이 유용합니다.

다만 상태 정보가 저장되더라도 입력 XML 파일이 변경되지 않아야 안전하게 재시작할 수 있습니다.

#### 주요 API 정리

| API | 역할 |
|---|---|
| `name()` | Reader 이름 지정 |
| `resource()` | XML 파일 지정 |
| `addFragmentRootElements()` | Fragment 기준 요소 지정 |
| `unmarshaller()` | XML을 객체로 변환할 구현체 등록 |
| `saveState()` | 재시작 상태 저장 여부 |
| `strict()` | 입력 리소스 존재 여부 검사 정책 |
| `xmlInputFactory()` | StAX XML 파서 팩토리 설정 |
| `build()` | StaxEventItemReader 생성 |

이 중 가장 중요한 설정은 `resource()`, `addFragmentRootElements()`, `unmarshaller()`입니다.

이 세 가지를 통해 어떤 XML 파일에서 어떤 요소를 읽고, 어떤 방식으로 Java 객체로 변환할지 결정합니다.

---

### 예제: StaxEventItemReader로 XML 파일 읽기

이번에는 실제 XML 파일을 읽어 Trade 객체로 변환하는 예제를 살펴보겠습니다.

Spring Batch 6.x의 패키지 구조를 기준으로 작성합니다.

XML과 객체 사이의 변환에는 JAXB 기반 `Jaxb2Marshaller`를 사용하겠습니다.

기존 XML 바인딩 기술로는 XStream도 사용할 수 있지만, 외부 XML을 처리하는 운영 환경에서는 보안과 유지보수성을 고려하여 바인딩 전략을 선택하는 것이 중요합니다.

#### 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── Trade.java
     │       └── TradeBatchConfig.java
     │
     └── resources
         └── trades.xml
```

#### 필요한 의존성

Spring Batch와 Spring OXM을 사용하려면 관련 의존성이 필요합니다.

Spring Boot에서 버전을 관리하는 Gradle 프로젝트라면 다음과 같이 구성할 수 있습니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-batch'

    implementation 'org.springframework:spring-oxm'

    implementation 'org.glassfish.jaxb:jaxb-runtime'
}
```

JAXB API와 구현체의 버전은 사용하는 Spring Boot 및 Spring Framework 버전과 호환되어야 합니다.

또한 Jakarta 기반의 최신 환경에서는 `jakarta.xml.bind` 패키지를 사용합니다.

---

#### 1. XML 파일 생성

`src/main/resources/trades.xml` 파일을 생성합니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<trades>
    <trade>
        <isin>KR000001</isin>
        <quantity>10</quantity>
        <price>15000.50</price>
        <customer>Customer1</customer>
    </trade>

    <trade>
        <isin>KR000002</isin>
        <quantity>20</quantity>
        <price>25000.00</price>
        <customer>Customer2</customer>
    </trade>

    <trade>
        <isin>KR000003</isin>
        <quantity>30</quantity>
        <price>35000.00</price>
        <customer>Customer3</customer>
    </trade>
</trades>
```

여기에는 세 개의 trade 요소가 존재합니다.

따라서 Fragment Root Element를 trade로 설정하면 세 개의 Trade 객체를 읽을 수 있습니다.

---

#### 2. Trade 객체 생성

XML 데이터를 매핑할 Trade 클래스를 생성합니다.

```java
package com.example.batch;

import java.math.BigDecimal;

import jakarta.xml.bind.annotation.XmlAccessType;
import jakarta.xml.bind.annotation.XmlAccessorType;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlRootElement;

@XmlRootElement(name = "trade")
@XmlAccessorType(XmlAccessType.FIELD)
public class Trade {

    @XmlElement
    private String isin;

    @XmlElement
    private BigDecimal quantity;

    @XmlElement
    private BigDecimal price;

    @XmlElement
    private String customer;

    public Trade() {
    }

    public String getIsin() {
        return isin;
    }

    public void setIsin(String isin) {
        this.isin = isin;
    }

    public BigDecimal getQuantity() {
        return quantity;
    }

    public void setQuantity(BigDecimal quantity) {
        this.quantity = quantity;
    }

    public BigDecimal getPrice() {
        return price;
    }

    public void setPrice(BigDecimal price) {
        this.price = price;
    }

    public String getCustomer() {
        return customer;
    }

    public void setCustomer(String customer) {
        this.customer = customer;
    }

    @Override
    public String toString() {
        return "Trade{" +
                "isin='" + isin + '\'' +
                ", quantity=" + quantity +
                ", price=" + price +
                ", customer='" + customer + '\'' +
                '}';
    }
}
```

여기서 중요한 부분은 JAXB 어노테이션입니다.

```java
@XmlRootElement(name = "trade")
```

이 설정은 Trade 클래스가 XML의 trade 요소와 매핑되도록 지정합니다.

```java
@XmlAccessorType(XmlAccessType.FIELD)
```

이 설정은 JAXB가 필드에 직접 접근하여 데이터를 바인딩하도록 지정합니다.

```java
@XmlElement
private String isin;
```

각 XML 요소와 객체의 필드를 연결합니다.

XML의 다음 요소는 다음과 같습니다.

```xml
<isin>KR000001</isin>
```

Trade 객체의 다음 필드에 매핑됩니다.

```java
private String isin;
```

이렇게 XML 요소와 Java 객체의 속성을 연결할 수 있습니다.

---

#### 3. Jaxb2Marshaller 생성

이번에는 XML Fragment를 Trade 객체로 변환하는 Unmarshaller를 구성합니다.

```java
@Bean
public Jaxb2Marshaller tradeMarshaller() {

    Jaxb2Marshaller marshaller =
            new Jaxb2Marshaller();

    marshaller.setClassesToBeBound(
            Trade.class
    );

    return marshaller;
}
```

Jaxb2Marshaller는 Spring OXM에서 제공하는 JAXB 기반 구현체입니다.

이 클래스는 Marshaller와 Unmarshaller 역할을 모두 수행할 수 있습니다.

`setClassesToBeBound()`는 바인딩할 Java 클래스를 지정합니다.

```java
marshaller.setClassesToBeBound(
        Trade.class
);
```

이렇게 설정하면 XML Fragment의 내용을 Trade 객체로 변환하는 데 사용할 수 있습니다.

---

#### 4. StaxEventItemReader 생성

이제 Reader를 생성합니다.

```java
@Bean
@StepScope
public StaxEventItemReader<Trade> tradeReader(
        Jaxb2Marshaller tradeMarshaller
) {

    return new StaxEventItemReaderBuilder<Trade>()
            .name("tradeXmlReader")
            .resource(
                    new ClassPathResource("trades.xml")
            )
            .addFragmentRootElements("trade")
            .unmarshaller(tradeMarshaller)
            .saveState(true)
            .build();
}
```

각 설정의 의미는 다음과 같습니다.

```java
.name("tradeXmlReader")
```

Reader의 이름을 지정합니다.

```java
.resource(
        new ClassPathResource("trades.xml")
)
```

읽을 XML 파일을 지정합니다.

```java
.addFragmentRootElements("trade")
```

trade 요소를 하나의 Fragment로 처리합니다.

```java
.unmarshaller(tradeMarshaller)
```

XML Fragment를 Trade 객체로 변환할 Unmarshaller를 지정합니다.

```java
.saveState(true)
```

배치 재시작에 필요한 Reader 상태 저장을 활성화합니다.

---

#### 5. Job과 Step 구성

이제 XML 파일을 읽고 Chunk 단위로 처리하는 Step을 구성하겠습니다.

```java
package com.example.batch;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.xml.StaxEventItemReader;

import org.springframework.batch.infrastructure.item.xml.builder.StaxEventItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.ClassPathResource;

import org.springframework.oxm.jaxb.Jaxb2Marshaller;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class TradeBatchConfig {

    @Bean
    public Job tradeJob(
            JobRepository jobRepository,
            Step tradeStep
    ) {

        return new JobBuilder("tradeJob", jobRepository)
                .start(tradeStep)
                .build();
    }

    @Bean
    public Step tradeStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            StaxEventItemReader<Trade> tradeReader,
            ItemWriter<Trade> tradeWriter
    ) {

        return new StepBuilder("tradeStep", jobRepository)
                .<Trade, Trade>chunk(2)
                .transactionManager(transactionManager)
                .reader(tradeReader)
                .writer(tradeWriter)
                .build();
    }

    @Bean
    public Jaxb2Marshaller tradeMarshaller() {

        Jaxb2Marshaller marshaller =
                new Jaxb2Marshaller();

        marshaller.setClassesToBeBound(
                Trade.class
        );

        return marshaller;
    }

    @Bean
    @StepScope
    public StaxEventItemReader<Trade> tradeReader(
            Jaxb2Marshaller tradeMarshaller
    ) {

        return new StaxEventItemReaderBuilder<Trade>()
                .name("tradeXmlReader")
                .resource(
                        new ClassPathResource("trades.xml")
                )
                .addFragmentRootElements("trade")
                .unmarshaller(tradeMarshaller)
                .saveState(true)
                .build();
    }

    @Bean
    public ItemWriter<Trade> tradeWriter() {

        return chunk -> {

            System.out.println(
                    "WRITE CHUNK SIZE: " + chunk.size()
            );

            for (Trade trade : chunk) {

                System.out.println(
                        "WRITE: " + trade
                );
            }
        };
    }
}
```

위 설정은 JobRepository와 PlatformTransactionManager가 구성된 Spring Batch 환경을 전제로 합니다.

또한 실제 데이터베이스에 저장하는 대신 로그를 통해 처리 결과를 확인하도록 구성했습니다.

운영 환경에서는 저장 목적에 맞는 ItemWriter를 사용해야 합니다.

---

### XML 파일 처리 결과

현재 XML 파일에는 세 개의 trade 요소가 존재합니다.

그리고 Chunk Size는 2입니다.

따라서 실제 데이터를 포함하는 Chunk는 두 개입니다.

#### 첫 번째 Chunk

첫 번째 `read()`에서 다음 객체가 반환됩니다.

```text
Trade {
    isin = "KR000001"
    quantity = 10
    price = 15000.50
    customer = "Customer1"
}
```

두 번째 `read()`에서 다음 객체가 반환됩니다.

```text
Trade {
    isin = "KR000002"
    quantity = 20
    price = 25000.00
    customer = "Customer2"
}
```

Chunk Size에 도달하면 ItemWriter가 호출됩니다.

```text
WRITE CHUNK SIZE: 2

WRITE: Trade{isin='KR000001', quantity=10, price=15000.50, customer='Customer1'}

WRITE: Trade{isin='KR000002', quantity=20, price=25000.00, customer='Customer2'}
```

#### 두 번째 Chunk

세 번째 `read()`에서 다음 객체가 반환됩니다.

```text
Trade {
    isin = "KR000003"
    quantity = 30
    price = 35000.00
    customer = "Customer3"
}
```

이후 더 이상 trade 요소가 없으면 StaxEventItemReader가 `null`을 반환합니다.

마지막 Chunk에는 하나의 Trade 객체만 존재합니다.

```text
WRITE CHUNK SIZE: 1

WRITE: Trade{isin='KR000003', quantity=30, price=35000.00, customer='Customer3'}
```

이후 Step이 종료됩니다.

#### 처리 결과 정리

| Chunk | Fragment | 반환 객체 수 | Writer 처리 건수 |
|---|---|---:|---:|
| Chunk 1 | trade 1, trade 2 | 2 | 2 |
| Chunk 2 | trade 3 | 1 | 1 |
| 합계 | 3개 Fragment | 3 | 3 |

여기서 중요한 점은 **XML의 Fragment 하나가 ItemReader에서 반환하는 Item 하나에 대응한다는 것**입니다.

따라서 Chunk Size는 XML 태그의 개수가 아니라 Java 객체의 개수를 기준으로 적용됩니다.

---

### XStreamMarshaller를 이용하는 방식

Spring OXM의 다른 구현체로 XStreamMarshaller를 사용할 수도 있습니다.

XStream은 Java 객체와 XML 사이의 직렬화·역직렬화를 지원하는 라이브러리입니다.

XStreamMarshaller는 XStream을 Spring OXM 인터페이스와 연결하는 구현체입니다.

#### XStream의 Alias

XStream에서는 XML 요소 이름과 Java 클래스의 관계를 Alias로 지정할 수 있습니다.

예를 들어 다음 XML 요소가 있다고 가정하겠습니다.

```xml
<trade>
    <isin>KR000001</isin>
    <quantity>10</quantity>
    <price>15000.50</price>
    <customer>Customer1</customer>
</trade>
```

여기서 XML의 `trade` 요소를 Java의 Trade 클래스와 연결할 수 있습니다.

```text
XML Element

<trade>
    ...
</trade>

       │
       ▼

Alias Mapping

"trade" → Trade.class

       │
       ▼

Trade Object
```

Spring OXM에서는 이러한 Alias 설정을 활용하는 XStreamMarshaller를 구성할 수 있습니다.

예를 들어 개념적으로 다음과 같은 매핑을 정의합니다.

```java
Map<String, Class<?>> aliases = Map.of(
        "trade",
        Trade.class
);
```

여기서 Key는 XML 요소 이름이고 Value는 연결할 Java 클래스입니다.

다만 XStream은 단순한 XML 데이터 바인딩 라이브러리라기보다 Java 객체 직렬화 기능을 제공하는 라이브러리입니다.

따라서 외부에서 전달받은 신뢰할 수 없는 XML을 역직렬화하는 경우 보안 위험을 고려해야 합니다.

실제 운영 환경에서는 허용할 클래스와 타입을 엄격하게 제한해야 하며, 외부 XML을 처리할 때는 JAXB 등 다른 바인딩 방식도 함께 검토하는 것이 좋습니다.

---

### StaxEventItemReader와 StaxEventItemWriter의 차이

Spring Batch는 XML 데이터를 읽는 기능뿐 아니라 XML로 저장하는 기능도 제공합니다.

대표적으로 다음 두 가지 구현체가 있습니다.

- StaxEventItemReader
- StaxEventItemWriter

두 구현체의 역할은 서로 반대입니다.

#### StaxEventItemReader

XML을 Java 객체로 변환합니다.

```text
XML File
    │
    ▼
StaxEventItemReader
    │
    ▼
Unmarshaller
    │
    ▼
Java Object
```

#### StaxEventItemWriter

Java 객체를 XML로 변환하여 저장합니다.

```text
Java Object
    │
    ▼
Marshaller
    │
    ▼
StaxEventItemWriter
    │
    ▼
XML File
```

이러한 구조를 이용하면 XML 파일을 읽어 데이터를 가공한 뒤 다른 XML 파일로 저장하는 배치도 구성할 수 있습니다.

```mermaid
flowchart TD
    A["Input XML"] --> B["StaxEventItemReader"]
    B --> C["Unmarshaller"]

    C --> D["Java Object"]
    D --> E["ItemProcessor"]

    E --> F["Processed Object"]
    F --> G["Marshaller"]

    G --> H["StaxEventItemWriter"]
    H --> I["Output XML"]
```

여기서 Spring OXM은 Reader와 Writer 양쪽에서 활용될 수 있습니다.

하지만 Reader와 Writer의 입출력 방향 및 트랜잭션 특성은 서로 다릅니다.

---

### StaxEventItemReader의 상태 관리와 재시작

StaxEventItemReader는 ItemStream을 기반으로 읽기 상태를 관리합니다.

따라서 배치 실행 중 장애가 발생하면 이전에 저장한 상태를 이용하여 재시작할 수 있습니다.

#### ItemStream의 주요 메서드

```java
void open(ExecutionContext executionContext);

void update(ExecutionContext executionContext);

void close();
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | XML 리소스 열기 및 상태 복원 |
| update() | 현재 처리 상태 저장 |
| close() | XML 리소스 정리 |

StaxEventItemReader는 Fragment를 순차적으로 읽으므로 현재까지 처리한 Item의 개수를 상태 정보로 관리할 수 있습니다.

#### 재시작 예제

XML에 다음과 같이 100개의 trade 요소가 있다고 가정하겠습니다.

```text
trade 1
trade 2
trade 3
...
trade 100
```

Chunk Size는 10입니다.

정상적인 처리 과정에서 trade 1부터 trade 30까지 커밋되었습니다.

이후 다음 Chunk 처리 중 오류가 발생했다고 가정하겠습니다.

```text
Chunk 1
trade 1 ~ 10
COMMIT

Chunk 2
trade 11 ~ 20
COMMIT

Chunk 3
trade 21 ~ 30
COMMIT

Chunk 4
trade 31 ~ 40
ERROR
```

재시작 가능한 Reader가 정상적으로 상태를 저장했다면, 재시작 시 마지막으로 커밋된 체크포인트를 기준으로 처리를 이어갈 수 있습니다.

```text
저장된 읽기 위치
      │
      ▼
trade 30
      │
      ▼
Job 재시작
      │
      ▼
trade 31부터 다시 처리
```

다만 StaxEventItemReader는 일반적으로 XML 파일을 다시 열고 저장된 위치까지 Fragment를 탐색하여 처리 위치를 복원할 수 있습니다.

따라서 파일이 매우 크고 재시작 위치가 뒤쪽이라면 상태 복원에도 일정한 비용이 발생할 수 있습니다.

또한 재시작 전에 XML 파일의 내용이나 Fragment 순서가 변경되었다면 이전 체크포인트가 올바르지 않을 수 있습니다.

따라서 재시작을 고려한 XML 배치에서는 입력 파일의 불변성을 보장하는 것이 중요합니다.

---

### StaxEventItemReader의 트랜잭션 특성

Spring Batch의 Chunk 기반 Step에서는 일반적으로 Chunk 단위로 트랜잭션이 관리됩니다.

하지만 **Chunk 트랜잭션이 XML 파일의 읽기 위치까지 데이터베이스 트랜잭션처럼 자동으로 롤백한다는 의미는 아닙니다.**

예를 들어 다음과 같은 처리 흐름이 있다고 가정하겠습니다.

```text
StaxEventItemReader
        │
        ▼
Trade 객체 읽기
        │
        ▼
ItemProcessor
        │
        ▼
ItemWriter
        │
        ▼
Database 저장
```

이때 데이터베이스에 저장하는 과정에서 예외가 발생한다면 해당 Chunk의 데이터베이스 트랜잭션이 롤백될 수 있습니다.

하지만 XML 파일의 스트림 자체는 데이터베이스 트랜잭션에 참여하는 자원이 아닙니다.

따라서 파일의 읽기 상태와 데이터베이스의 저장 결과를 일관되게 관리하기 위해 Spring Batch의 체크포인트와 재시작 기능을 사용합니다.

이 구조를 이해하지 못하면 다음과 같은 문제를 겪을 수 있습니다.

- 데이터베이스 저장은 롤백되었지만 Reader는 이미 다음 Fragment를 읽은 상황
- 실패한 Chunk의 데이터를 재처리해야 하는 상황
- 재시작 시 동일한 데이터를 다시 읽는 상황
- 외부 API 호출이 중복 실행되는 상황

따라서 XML 기반 배치에서도 ItemWriter의 멱등성과 재시작 가능성을 함께 고려해야 합니다.

---

### 실무에서의 활용

StaxEventItemReader는 단순히 XML 파일을 Java 객체로 변환하는 기능뿐 아니라 대용량 XML 처리, 외부 시스템 연동, 재시작, 보안 등 다양한 측면을 고려하여 활용할 수 있습니다.

#### 1. 대용량 XML 파일의 메모리 사용량 관리

대용량 XML을 처리할 때 DOM 방식으로 전체 문서를 메모리에 적재하면 많은 메모리가 필요할 수 있습니다.

반면 StaxEventItemReader는 StAX 기반으로 Fragment를 순차적으로 읽습니다.

따라서 전체 XML 문서를 하나의 DOM 트리로 생성하는 방식을 피할 수 있습니다.

하지만 하나의 Fragment가 지나치게 크면 객체 변환 과정에서 메모리 사용량이 증가할 수 있습니다.

따라서 XML 파일의 전체 크기뿐 아니라 각 Fragment의 크기도 함께 고려해야 합니다.

#### 2. XML Fragment의 단위를 업무 데이터와 일치시키기

Fragment Root Element는 단순히 XML 태그 이름을 지정하는 설정이 아닙니다.

어떤 XML 요소를 하나의 업무 데이터로 처리할 것인지 결정하는 기준입니다.

예를 들어 다음과 같은 XML 구조가 있다고 가정하겠습니다.

```xml
<orders>
    <order>
        <orderId>1001</orderId>
        <items>
            <item>
                <productId>A001</productId>
            </item>
        </items>
    </order>
</orders>
```

이때 Fragment Root Element를 order로 설정하면 주문 한 건을 하나의 Item으로 처리할 수 있습니다.

반면 item으로 설정하면 주문의 하위 상품을 개별 Item으로 처리하는 구조가 됩니다.

따라서 Fragment의 단위는 실제 배치가 처리하려는 비즈니스 단위와 일치하도록 설계해야 합니다.

#### 3. XML Namespace 처리

XML은 Namespace를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```xml
<trades xmlns="https://example.com/trade">
    <trade>
        <isin>KR000001</isin>
    </trade>
</trades>
```

이 경우 요소의 이름은 단순한 문자열 trade만으로 식별되는 것이 아닙니다.

Namespace URI와 로컬 이름을 함께 고려해야 합니다.

JAXB에서는 다음과 같이 Namespace를 지정할 수 있습니다.

```java
@XmlRootElement(
        name = "trade",
        namespace = "https://example.com/trade"
)
```

실무에서는 외부 시스템의 XML Namespace와 객체 매핑 설정이 일치하는지 확인해야 합니다.

Namespace가 일치하지 않으면 XML 요소를 찾았더라도 객체 매핑 과정에서 오류가 발생할 수 있습니다.

#### 4. XML Schema를 이용한 데이터 검증

XML은 XSD를 이용하여 문서의 구조를 정의할 수 있습니다.

예를 들어 다음과 같은 사항을 검증할 수 있습니다.

- 특정 요소의 존재 여부
- 요소의 순서
- 데이터 타입
- 필수 속성
- 숫자 및 문자열의 허용 범위

Spring OXM의 JAXB 구현체는 XML Schema를 이용한 검증 기능을 제공할 수 있습니다.

다만 Schema 검증을 활성화한다고 해서 모든 비즈니스 규칙이 검증되는 것은 아닙니다.

예를 들어 거래 금액이 양수인지 확인하는 것은 XML Schema로 표현할 수도 있지만, 복잡한 업무 규칙은 ItemProcessor에서 검증하는 것이 더 적절할 수 있습니다.

#### 5. XML 외부 엔티티 공격 방지

XML 파서에서는 외부 엔티티를 악용한 공격을 고려해야 합니다.

대표적인 문제가 XXE(XML External Entity)입니다.

XXE는 악의적인 XML 입력이 외부 파일이나 네트워크 리소스에 접근하도록 유도할 수 있는 보안 문제입니다.

Spring Batch의 현재 StaxEventItemReader는 기본적으로 DTD 처리와 외부 엔티티 해석을 비활성화하는 방어적인 XMLInputFactory 설정을 제공합니다.

하지만 별도의 XMLInputFactory를 직접 생성하여 등록하는 경우에는 이러한 보안 설정을 유지해야 합니다.

특히 외부 시스템이나 사용자로부터 전달받은 XML은 신뢰할 수 없는 입력으로 취급하는 것이 좋습니다.

#### 6. XML 역직렬화 라이브러리의 보안 검토

Unmarshaller는 XML 데이터를 Java 객체로 변환합니다.

그런데 사용하는 역직렬화 라이브러리가 임의의 클래스 생성을 허용하거나 지나치게 넓은 타입 매핑을 허용한다면 보안 문제가 발생할 수 있습니다.

따라서 외부 XML을 처리할 때는 허용할 객체 타입을 명확하게 제한하는 것이 좋습니다.

특히 XStream을 사용하는 기존 시스템에서는 허용 타입 설정과 라이브러리의 보안 업데이트 상태를 확인해야 합니다.

#### 7. 파일 처리 중 장애 발생 시 재시작 안정성 확보

StaxEventItemReader는 ExecutionContext를 이용하여 재시작 상태를 관리할 수 있습니다.

하지만 입력 XML 파일이 변경되면 이전에 저장한 Fragment 위치가 더 이상 유효하지 않을 수 있습니다.

따라서 다음과 같은 정보를 함께 관리하는 것이 좋습니다.

| 항목 | 목적 |
|---|---|
| 파일명 | 처리 대상 식별 |
| 파일 크기 | 파일 변경 여부 확인 |
| 수정 시각 | 파일 변경 여부 확인 |
| 체크섬 | 동일한 파일인지 검증 |
| 처리 상태 | 실행 결과 관리 |
| JobExecution ID | 배치 실행 이력 추적 |

이러한 정보를 관리하면 파일이 변경된 상태에서 잘못된 위치부터 재시작하는 문제를 줄일 수 있습니다.

#### 8. 동일한 XML 파일의 중복 처리 방지

외부 시스템이 동일한 XML 파일을 중복 전송하는 상황도 고려해야 합니다.

예를 들어 같은 거래 데이터가 포함된 XML 파일을 두 번 처리하면 동일한 거래가 중복 저장될 수 있습니다.

이를 방지하기 위해 파일의 체크섬이나 외부 시스템이 제공하는 고유 식별자를 사용할 수 있습니다.

또한 Trade 객체의 거래 식별자를 기준으로 데이터베이스에 Unique Key를 적용하거나 멱등성 있는 저장 로직을 구성할 수 있습니다.

파일 단위 중복 실행 방지와 거래 단위 멱등성은 별도로 관리하는 것이 좋습니다.

#### 9. XML 파싱 오류와 비즈니스 오류 구분

XML 파일을 처리하는 과정에서는 다양한 오류가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

| 오류 | 발생 위치 |
|---|---|
| XML 문법 오류 | StAX Parser |
| Fragment 요소 불일치 | Fragment 탐색 |
| XML과 객체의 매핑 오류 | Unmarshaller |
| 필수 필드 누락 | 객체 검증 |
| 거래 금액 오류 | ItemProcessor |
| 데이터베이스 제약 조건 오류 | ItemWriter |

이처럼 오류 발생 위치에 따라 처리 전략이 달라집니다.

XML 자체가 잘못된 경우에는 파일 전체를 실패 처리하는 것이 적절할 수 있습니다.

반면 특정 거래의 비즈니스 데이터만 잘못된 경우에는 별도의 오류 처리 정책을 적용할 수 있습니다.

#### 10. XML 파싱 오류에 무조건 Retry를 적용하지 않기

XML 파싱 오류는 동일한 입력을 다시 읽어도 해결되지 않는 경우가 많습니다.

예를 들어 XML 종료 태그가 누락된 경우입니다.

```xml
<trade>
    <isin>KR000001</isin>
```

이 데이터는 XML 문서 형식 자체가 잘못되어 있습니다.

따라서 동일한 데이터를 반복해서 읽더라도 오류가 해결되지 않습니다.

이러한 오류에는 무조건적인 Retry보다는 파일 검증과 오류 이력 관리가 더 적절할 수 있습니다.

반면 XML 파일을 가져오는 외부 저장소의 일시적인 연결 오류라면 재시도 정책을 고려할 수 있습니다.

#### 11. XML 파싱 성능과 객체 생성 비용 측정

StaxEventItemReader는 Fragment를 순차적으로 처리합니다.

하지만 실제 처리 성능은 StAX 파싱 속도뿐 아니라 Unmarshaller의 객체 변환 비용에도 영향을 받습니다.

예를 들어 다음과 같은 단계별 처리 시간을 측정할 수 있습니다.

```text
XML 파일 읽기 시간

Fragment 탐색 시간

Unmarshaller 처리 시간

ItemProcessor 처리 시간

ItemWriter 처리 시간
```

이러한 지표를 비교하면 실제 병목 지점을 확인할 수 있습니다.

단순히 XML 파일이 크다는 이유만으로 Reader가 병목이라고 판단하는 것은 적절하지 않습니다.

#### 12. XML 파일의 레코드 개수와 처리 결과 검증

XML 파일에는 여러 Fragment가 존재할 수 있습니다.

예를 들어 10만 개의 trade 요소가 포함되어 있다고 가정하겠습니다.

이때 실제로 처리한 Trade 객체 수가 10만 건인지 확인하는 것이 중요합니다.

Spring Batch의 Read Count, Write Count, Filter Count, Skip Count 등을 활용하여 처리 통계를 확인할 수 있습니다.

다만 ItemProcessor에서 일부 데이터를 필터링하거나 Skip 정책을 사용한 경우에는 읽은 건수와 저장한 건수가 달라질 수 있습니다.

따라서 업무적으로 중요한 데이터라면 XML의 Fragment 개수와 최종 저장 결과를 비교하는 검증 절차를 고려하는 것이 좋습니다.

---

### StaxEventItemReader의 전체 구조

지금까지 살펴본 처리 구조를 하나로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["XML Document"] --> B["Resource"]

    B --> C["StaxEventItemReader"]

    C --> D["XMLEventReader"]

    D --> E["Fragment Root Element 검색"]

    E --> F["FragmentEventReader"]

    F --> G["XML Fragment 추출"]

    G --> H["Spring OXM"]

    H --> I["Unmarshaller"]

    I --> J["Trade Object"]

    J --> K["Input Chunk"]

    K --> L["ItemProcessor"]

    L --> M["Output Chunk"]

    M --> N["ItemWriter"]

    N --> O["Database / File"]
```

이 구조에서 중요한 역할을 다시 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| Resource | XML 입력 리소스 지정 |
| StaxEventItemReader | XML Fragment 읽기 및 객체 반환 |
| XMLEventReader | XML 이벤트 순차 탐색 |
| FragmentEventReader | Fragment를 독립적인 XML 입력처럼 처리 |
| Fragment Root Element | 처리할 XML 요소의 기준 |
| Spring OXM | XML 객체 매핑 추상화 |
| Unmarshaller | XML Fragment를 Java 객체로 변환 |
| ItemProcessor | 비즈니스 로직 처리 |
| ItemWriter | 최종 데이터 저장 |

결국 StaxEventItemReader의 핵심은 **StAX를 이용하여 XML을 Fragment 단위로 읽고, Spring OXM의 Unmarshaller에 객체 변환을 위임하는 구조**입니다.

---

### 정리

Spring Batch의 `StaxEventItemReader`는 XML 파일을 읽고 Java 객체로 변환하기 위한 ItemReader 구현체입니다.

Java에서 XML을 처리하는 대표적인 방식에는 DOM, SAX, StAX가 있습니다.

DOM은 XML 문서 전체를 메모리에 로드하여 트리 형태로 처리합니다.

SAX는 XML을 순차적으로 읽으면서 이벤트를 애플리케이션에 전달하는 Push 기반 방식입니다.

반면 StAX는 애플리케이션이 직접 다음 XML 이벤트를 요청하는 Pull 기반 방식입니다.

StAX는 Iterator API와 Cursor API를 제공합니다.

Iterator API는 XMLEventReader를 사용하여 XML 이벤트 객체를 반환합니다.

Cursor API는 XMLStreamReader를 사용하여 현재 커서 위치의 이벤트 정보를 조회합니다.

Spring Batch의 StaxEventItemReader는 StAX의 Event 기반 API를 이용하여 XML 문서를 처리합니다.

이때 XML 문서 전체를 하나의 객체로 변환하는 것이 아니라, 설정된 Fragment Root Element를 기준으로 XML Fragment를 추출합니다.

각 Fragment는 Spring OXM의 Unmarshaller를 통해 Java 객체로 변환됩니다.

Spring OXM은 XML과 Java 객체 사이의 변환 기술을 추상화한 계층입니다.

Marshaller는 Java 객체를 XML로 변환하고, Unmarshaller는 XML을 Java 객체로 변환합니다.

StaxEventItemReader는 Unmarshaller를 사용하여 XML 데이터를 읽으며, StaxEventItemWriter는 Marshaller를 사용하여 Java 객체를 XML로 저장할 수 있습니다.

또한 StaxEventItemReader는 ItemStream을 기반으로 읽기 상태를 관리하므로 재시작 가능한 배치 작업을 구성할 수 있습니다.

실무에서는 XML Fragment의 크기, Namespace 처리, XML Schema 검증, 외부 엔티티 보안, 역직렬화 라이브러리의 안전성, 재시작 시 파일의 불변성 등을 함께 고려해야 합니다.

특히 XML 파일을 처리할 때 중요한 것은 **문서 전체를 어떤 방식으로 파싱할 것인지뿐 아니라, 어떤 XML 요소를 하나의 업무 데이터로 정의하고 어떤 객체로 변환할 것인지 결정하는 것**입니다.

이러한 구조를 이해하면 XML 기반의 외부 데이터 연동이나 대용량 파일 처리를 안정적으로 설계할 수 있습니다.

#### 한 줄 요약

**StaxEventItemReader는 StAX의 Pull 기반 XML 이벤트 처리 방식으로 XML 문서에서 Fragment를 순차적으로 추출하고, Spring OXM의 Unmarshaller를 통해 각 Fragment를 Java 객체로 변환하여 Chunk 처리 과정에 전달하는 Spring Batch의 XML 전용 ItemReader입니다.**


## XML StaxEventItemReader - 예제

### Spring Batch StaxEventItemReader와 XStreamMarshaller를 이용한 XML 파일 처리

Spring Batch는 XML 파일을 읽고 Java 객체로 변환하기 위해 `StaxEventItemReader`를 제공합니다.

이전까지 살펴본 `FlatFileItemReader`는 CSV나 TXT 파일의 한 줄을 읽어 Java 객체로 변환하는 역할을 담당했습니다.

반면 `StaxEventItemReader`는 XML 문서에서 특정 요소를 하나의 **Fragment**로 추출하고, 해당 Fragment를 Java 객체로 변환합니다.

예를 들어 다음과 같은 XML 파일이 있다고 가정하겠습니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<customers>
    <customer>
        <id>1</id>
        <name>user1</name>
        <age>30</age>
    </customer>

    <customer>
        <id>2</id>
        <name>user2</name>
        <age>29</age>
    </customer>

    <customer>
        <id>3</id>
        <name>user3</name>
        <age>28</age>
    </customer>
</customers>
```

XML 문서에는 `customers`라는 최상위 요소가 존재합니다.

그 안에는 세 개의 `customer` 요소가 있으며, 각 customer 요소는 하나의 고객 데이터를 표현합니다.

StaxEventItemReader를 사용하면 각각의 customer 요소를 독립적인 XML Fragment로 읽어 Java 객체로 변환할 수 있습니다.

```text
customers.xml
      │
      ▼
StaxEventItemReader
      │
      ├── <customer>...</customer>
      │          │
      │          ▼
      │      Customer 객체 1
      │
      ├── <customer>...</customer>
      │          │
      │          ▼
      │      Customer 객체 2
      │
      └── <customer>...</customer>
                 │
                 ▼
             Customer 객체 3
```

이 과정에서 중요한 역할을 담당하는 구성 요소가 `XStreamMarshaller`입니다.

StaxEventItemReader는 XML Fragment를 추출하고, XStreamMarshaller는 해당 XML을 Java 객체로 변환합니다.

두 구성 요소의 역할은 서로 다릅니다.

또한 Spring Batch는 특정 XML 매핑 기술을 직접 구현하지 않고 Spring OXM의 `Unmarshaller` 인터페이스를 활용합니다.

이러한 설계 덕분에 XML 파싱과 객체 변환을 분리할 수 있습니다.

이번에는 StaxEventItemReader의 내부 구조부터 XStreamMarshaller의 Alias 설정, XML Fragment 처리 과정, 실제 Spring Batch Job 구현과 실행 결과까지 자세히 살펴보겠습니다.

---

### 개념

#### StaxEventItemReader란?

`StaxEventItemReader`는 StAX(Streaming API for XML)를 이용하여 XML 문서의 데이터를 읽는 ItemReader 구현체입니다.

StAX는 XML 문서를 순차적으로 읽으면서 필요한 이벤트를 가져오는 Pull 기반 API입니다.

Spring Batch는 이러한 특성을 활용하여 XML 문서 전체를 하나의 객체로 변환하지 않고 특정 XML 요소를 Fragment 단위로 처리합니다.

예를 들어 다음 XML을 살펴보겠습니다.

```xml
<customers>
    <customer>
        <id>1</id>
        <name>user1</name>
        <age>30</age>
    </customer>

    <customer>
        <id>2</id>
        <name>user2</name>
        <age>29</age>
    </customer>
</customers>
```

StaxEventItemReader에서 다음과 같이 설정할 수 있습니다.

```java
.addFragmentRootElements("customer")
```

이 설정은 `customer` 요소를 하나의 Fragment로 처리하겠다는 의미입니다.

따라서 각각의 customer 요소는 독립적인 처리 단위가 됩니다.

```text
XML Document
     │
     ▼
<customers>
     │
     ├── Fragment 1
     │
     │   <customer>
     │       <id>1</id>
     │       <name>user1</name>
     │       <age>30</age>
     │   </customer>
     │
     └── Fragment 2
     
         <customer>
             <id>2</id>
             <name>user2</name>
             <age>29</age>
         </customer>
```

StaxEventItemReader는 이러한 Fragment를 읽고 Java 객체로 변환한 뒤 하나의 Item으로 반환합니다.

#### StaxEventItemReader의 특징

| 구분 | 설명 |
|---|---|
| 구현 인터페이스 | ItemReader, ItemStream |
| 입력 데이터 | XML |
| 처리 단위 | XML Fragment |
| XML 파싱 | StAX |
| 이벤트 처리 | XMLEventReader |
| 객체 변환 | Spring OXM Unmarshaller |
| Fragment 지정 | Fragment Root Element |
| 리소스 접근 | Resource |
| 상태 관리 | ExecutionContext |
| Chunk 처리 | 지원 |
| 재시작 기능 | 지원 |
| 스레드 안전성 | Thread-Safe하지 않음 |

특히 StaxEventItemReader는 하나의 XML Fragment를 Java 객체 하나로 변환하여 반환한다는 특징이 있습니다.

따라서 Chunk Size가 10이라면 일반적인 처리에서는 최대 10개의 XML Fragment를 읽어 하나의 Chunk를 구성합니다.

---

### 왜 StaxEventItemReader를 사용하는가?

#### 1. XML 문서 전체를 메모리에 적재하지 않기 위해

XML 데이터를 처리하는 대표적인 방법 중 하나는 DOM(Document Object Model)입니다.

DOM은 XML 문서 전체를 메모리에 적재한 뒤 노드 트리를 구성합니다.

```text
XML Document
      │
      ▼
전체 XML 읽기
      │
      ▼
DOM Tree 생성
      │
      ▼
메모리에 전체 노드 유지
      │
      ▼
데이터 처리
```

이 방식은 문서 전체를 탐색하기 쉽지만, XML 파일이 커지면 메모리 사용량이 증가합니다.

반면 StAX는 XML 문서를 순차적으로 읽습니다.

따라서 문서 전체를 DOM 트리로 구성하지 않고도 필요한 데이터를 처리할 수 있습니다.

```text
XML Document
      │
      ▼
StAX Parser
      │
      ▼
Fragment 1
      │
      ▼
Java Object 1
      │
      ▼
Fragment 2
      │
      ▼
Java Object 2
```

이러한 방식은 많은 XML 레코드를 순차적으로 처리하는 배치 시스템에 적합합니다.

다만 **StaxEventItemReader가 XML 전체를 메모리에 적재하지 않는다는 사실과 Unmarshaller가 Fragment를 처리할 때 메모리를 사용하지 않는다는 것은 서로 다른 이야기**입니다.

사용하는 XML 바인딩 기술에 따라 하나의 Fragment를 처리하는 과정에서 추가적인 메모리가 사용될 수 있습니다.

#### 2. XML 파싱과 객체 변환을 분리하기 위해

XML 데이터를 처리하려면 두 가지 작업이 필요합니다.

먼저 XML에서 필요한 데이터의 범위를 찾아야 합니다.

그다음 해당 데이터를 Java 객체로 변환해야 합니다.

Spring Batch는 이 책임을 분리합니다.

```mermaid
flowchart TD
    A["XML 파일"] --> B["StaxEventItemReader"]
    B --> C["XML Fragment 추출"]
    C --> D["Spring OXM"]
    D --> E["Unmarshaller"]
    E --> F["Customer 객체"]
```

StaxEventItemReader는 XML Fragment를 찾고 추출합니다.

Unmarshaller는 XML Fragment를 Java 객체로 변환합니다.

따라서 XML 객체 변환에 사용하는 기술을 교체하더라도 ItemReader의 기본적인 처리 구조는 유지할 수 있습니다.

#### 3. Chunk 기반 처리와 연결하기 위해

StaxEventItemReader는 XML Fragment를 하나씩 읽어 Item으로 반환합니다.

Spring Batch는 반환된 Item들을 Chunk로 묶어 처리합니다.

예를 들어 XML에 100개의 customer 요소가 있고 Chunk Size를 10으로 설정했다고 가정하겠습니다.

```text
XML File
   │
   ▼
StaxEventItemReader
   │
   ├── Customer 1
   ├── Customer 2
   ├── Customer 3
   │
   ...
   │
   └── Customer 10
   │
   ▼
Chunk 1
   │
   ▼
ItemWriter
   │
   ▼
COMMIT
```

이후 다음 10개의 Customer 객체를 읽어 새로운 Chunk를 구성합니다.

이러한 방식으로 XML 파일을 대량으로 처리할 수 있습니다.

---

### StaxEventItemReader의 내부 구조

StaxEventItemReader는 XML을 처리하기 위해 여러 구성 요소를 사용합니다.

대표적인 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| `Resource` | 읽어야 할 XML 파일 지정 |
| `XMLEventReader` | XML 이벤트를 순차적으로 읽음 |
| `FragmentEventReader` | Fragment를 독립적인 XML 입력처럼 처리 |
| `Unmarshaller` | XML Fragment를 Java 객체로 변환 |
| `fragmentRootElementNames` | Fragment 기준 요소의 이름 관리 |
| `ExecutionContext` | 재시작을 위한 상태 정보 관리 |

각 구성 요소의 관계는 다음과 같습니다.

```mermaid
flowchart TD
    XML["customers.xml"] --> RESOURCE["Resource"]

    RESOURCE --> READER["StaxEventItemReader"]

    READER --> EVENT["XMLEventReader"]

    EVENT --> FRAGMENT["FragmentEventReader"]

    FRAGMENT --> OXM["Spring OXM"]

    OXM --> UNMARSHALLER["Unmarshaller"]

    UNMARSHALLER --> CUSTOMER["Customer 객체"]

    CUSTOMER --> CHUNK["Input Chunk"]
```

여기서 핵심적인 역할을 하는 구성 요소는 `XMLEventReader`와 `Unmarshaller`입니다.

XMLEventReader는 XML의 이벤트를 읽습니다.

Unmarshaller는 XML 데이터를 Java 객체로 변환합니다.

FragmentEventReader는 두 구성 요소 사이에서 XML Fragment를 독립적으로 처리할 수 있도록 지원합니다.

---

### XMLEventReader의 역할

#### XMLEventReader란?

`XMLEventReader`는 StAX의 Iterator API에서 제공하는 인터페이스입니다.

XML 문서에서 다음 이벤트를 읽을 때 사용합니다.

대표적인 메서드는 다음과 같습니다.

```java
XMLEvent nextEvent();
```

이 메서드를 호출하면 XML 문서의 다음 이벤트를 반환합니다.

예를 들어 다음과 같은 XML이 있다고 가정하겠습니다.

```xml
<customer>
    <id>1</id>
    <name>user1</name>
</customer>
```

XML 파서는 다음과 같은 이벤트를 순차적으로 처리할 수 있습니다.

```text
StartElement(customer)

StartElement(id)

Characters(1)

EndElement(id)

StartElement(name)

Characters(user1)

EndElement(name)

EndElement(customer)
```

XMLEventReader는 이러한 이벤트를 애플리케이션이 필요한 시점에 가져올 수 있도록 지원합니다.

#### XMLEventReader 예제

```java
import javax.xml.stream.XMLEventReader;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.events.XMLEvent;

import java.io.FileInputStream;

public class StaxExample {

    public static void main(String[] args) throws Exception {

        XMLInputFactory factory =
                XMLInputFactory.newFactory();

        // 신뢰할 수 없는 XML의 외부 리소스 접근 방지
        factory.setProperty(
                XMLInputFactory.SUPPORT_DTD,
                false
        );

        factory.setProperty(
                XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES,
                false
        );

        try (FileInputStream inputStream =
                     new FileInputStream("customers.xml")) {

            XMLEventReader reader =
                    factory.createXMLEventReader(inputStream);

            try {

                while (reader.hasNext()) {

                    XMLEvent event = reader.nextEvent();

                    if (event.isStartElement()) {

                        System.out.println(
                                event.asStartElement()
                                        .getName()
                        );
                    }
                }

            } finally {
                reader.close();
            }
        }
    }
}
```

이 코드는 XML 문서의 시작 요소를 순차적으로 출력합니다.

다만 StaxEventItemReader를 사용할 때 개발자가 이러한 이벤트 탐색 로직을 직접 작성할 필요는 없습니다.

Spring Batch가 내부적으로 처리하기 때문입니다.

---

### FragmentEventReader의 역할

#### FragmentEventReader란?

`FragmentEventReader`는 XML 문서의 일부를 독립적인 XML 문서처럼 처리할 수 있도록 지원하는 구성 요소입니다.

일반적으로 XML 문서는 하나의 최상위 요소를 가집니다.

예를 들어 다음과 같습니다.

```xml
<customers>
    <customer>
        <id>1</id>
        <name>user1</name>
    </customer>
</customers>
```

여기서 최상위 요소는 customers입니다.

하지만 StaxEventItemReader가 실제로 객체로 변환하려는 대상은 customer입니다.

따라서 다음 부분을 하나의 Fragment로 처리합니다.

```xml
<customer>
    <id>1</id>
    <name>user1</name>
</customer>
```

이 Fragment는 원본 XML 문서의 일부입니다.

FragmentEventReader는 이 부분을 Unmarshaller가 독립적인 XML 문서처럼 처리할 수 있도록 지원합니다.

개념적으로 다음과 같은 이벤트 구조를 제공합니다.

```text
StartDocument
      │
      ▼
StartElement(customer)
      │
      ▼
StartElement(id)
      │
      ▼
Characters(1)
      │
      ▼
EndElement(id)
      │
      ▼
StartElement(name)
      │
      ▼
Characters(user1)
      │
      ▼
EndElement(name)
      │
      ▼
EndElement(customer)
      │
      ▼
EndDocument
```

이렇게 하면 Unmarshaller는 customer 요소 하나를 독립적인 XML 입력으로 처리할 수 있습니다.

#### FragmentEventReader가 반드시 DOM Tree를 생성할까?

여기서 한 가지 개념을 정확하게 구분해야 합니다.

**FragmentEventReader 자체가 항상 DOM Tree를 생성하는 것은 아닙니다.**

FragmentEventReader의 핵심 역할은 XML 이벤트 스트림을 Fragment 단위로 제공하는 것입니다.

이후 Fragment를 처리하는 Unmarshaller가 내부적으로 어떤 방식으로 XML을 분석하는지는 사용하는 구현체에 따라 달라집니다.

예를 들어 XStreamMarshaller는 설정된 XML Driver에 따라 DOM 기반 처리를 사용할 수 있습니다.

실제로 Spring Framework 6.0 이후 XStreamMarshaller의 기본 `HierarchicalStreamDriver`는 `DomDriver`입니다.

따라서 XStreamMarshaller 내부에서 DOM 구조가 사용될 수 있지만, 이것을 StaxEventItemReader의 모든 XML 처리에 적용되는 규칙으로 이해해서는 안 됩니다.

이 차이를 구분하면 StAX의 스트리밍 구조와 XML 바인딩 기술의 내부 구현을 정확하게 이해할 수 있습니다.

---

### Spring OXM과 XStreamMarshaller

#### Spring OXM이란?

Spring OXM은 Object/XML Mapping을 추상화한 기술입니다.

Java 객체와 XML 사이의 변환 작업을 공통 인터페이스로 제공합니다.

핵심적인 인터페이스는 두 가지입니다.

| 인터페이스 | 역할 |
|---|---|
| Marshaller | Java 객체를 XML로 변환 |
| Unmarshaller | XML을 Java 객체로 변환 |

변환 방향은 다음과 같습니다.

```mermaid
flowchart LR
    A["Java Object"] --> B["Marshaller"]
    B --> C["XML"]

    C --> D["Unmarshaller"]
    D --> E["Java Object"]
```

StaxEventItemReader는 XML 데이터를 읽는 구현체이므로 Unmarshaller가 필요합니다.

반대로 XML 파일을 생성하는 StaxEventItemWriter에서는 Marshaller를 사용합니다.

#### XStreamMarshaller란?

`XStreamMarshaller`는 XStream 라이브러리를 Spring OXM의 Marshaller 및 Unmarshaller 인터페이스와 연결하는 구현체입니다.

즉, 하나의 XStreamMarshaller 객체가 XML 직렬화와 역직렬화 기능을 모두 제공할 수 있습니다.

```text
XStreamMarshaller
        │
        ├── marshal()
        │       │
        │       ▼
        │   Java Object → XML
        │
        └── unmarshal()
                │
                ▼
            XML → Java Object
```

이번에는 XML을 Java 객체로 변환하는 기능을 사용하겠습니다.

---

### XStreamMarshaller의 Alias

#### Alias란?

XStream에서 Alias는 XML의 요소 이름과 Java 클래스 사이의 매핑 관계를 정의하는 기능입니다.

예를 들어 다음과 같은 XML이 있다고 가정하겠습니다.

```xml
<customer>
    <id>1</id>
    <name>user1</name>
    <age>30</age>
</customer>
```

이 XML의 최상위 요소는 customer입니다.

하지만 Java 클래스의 이름은 다음과 같을 수 있습니다.

```java
package com.example.batch.domain;

public class Customer {

    private long id;

    private String name;

    private int age;
}
```

Java 클래스는 `com.example.batch.domain.Customer`라는 이름을 가지고 있습니다.

XStream은 Alias를 통해 XML의 customer 요소를 Customer 클래스로 매핑할 수 있습니다.

```text
XML Element

<customer>
    ...
</customer>

       │
       ▼

Alias Mapping

"customer" → Customer.class

       │
       ▼

Java Object

Customer
```

#### Alias 설정

```java
Map<String, Class<?>> aliases = new HashMap<>();

aliases.put(
        "customer",
        Customer.class
);
```

이렇게 설정한 Alias를 XStreamMarshaller에 전달합니다.

```java
XStreamMarshaller marshaller =
        new XStreamMarshaller();

marshaller.setAliases(aliases);
```

이후 XML의 customer 요소를 Customer 객체로 변환할 수 있습니다.

#### 하위 요소도 Alias가 필요할까?

XML에는 다음과 같은 하위 요소가 존재합니다.

```xml
<id>1</id>
<name>user1</name>
<age>30</age>
```

Customer 클래스에는 다음 필드가 있습니다.

```java
private long id;

private String name;

private int age;
```

이처럼 XML 요소 이름과 Java 객체의 필드명이 일치한다면 XStream은 기본적인 필드 매핑 규칙과 타입 변환 기능을 이용하여 값을 설정할 수 있습니다.

따라서 일반적인 상황에서는 `id`, `name`, `age` 각각에 대해 별도의 Alias를 반드시 지정할 필요는 없습니다.

다만 XML 요소 이름과 Java 클래스의 이름이 다르거나, 중첩 객체를 별도의 타입으로 매핑해야 하는 경우에는 추가적인 Alias 또는 매핑 설정이 필요할 수 있습니다.

예를 들어 다음과 같은 중첩 객체가 존재한다면 추가적인 매핑을 고려할 수 있습니다.

```xml
<customer>
    <id>1</id>
    <name>user1</name>
    <address>
        <city>Seoul</city>
    </address>
</customer>
```

중첩 객체의 구조와 타입이 단순한 필드 매핑만으로 표현되지 않는다면 별도의 매핑 규칙을 적용할 수 있습니다.

**Alias는 XML의 요소 이름과 타입을 연결하는 설정이지, 모든 필드의 데이터 타입을 일일이 등록해야만 객체가 생성되는 구조는 아닙니다.**

---

### StaxEventItemReader의 내부 실행 순서

이제 StaxEventItemReader가 XML Fragment를 Java 객체로 변환하는 전체 과정을 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as StaxEventItemReader
    participant EventReader as XMLEventReader
    participant Fragment as FragmentEventReader
    participant OXM as XStreamMarshaller

    Step->>Reader: read()

    Reader->>EventReader: 다음 Fragment 탐색

    EventReader-->>Reader: StartElement(customer)

    Reader->>Fragment: Fragment 이벤트 구성

    Reader->>OXM: unmarshal(Fragment Source)

    OXM->>Fragment: XML 이벤트 읽기

    Fragment-->>OXM: customer Fragment 이벤트

    OXM->>OXM: XML과 Customer 타입 매핑

    OXM-->>Reader: Customer 객체

    Reader-->>Step: Customer 객체 반환
```

이 과정을 단계별로 분석하겠습니다.

#### 1. Step에서 ItemReader 호출

Spring Batch의 Chunk 처리 엔진은 Reader를 호출합니다.

```java
Customer customer = customerReader.read();
```

StaxEventItemReader는 하나의 Customer 객체를 반환해야 합니다.

#### 2. XML Fragment 검색

StaxEventItemReader는 XML 이벤트를 읽으면서 설정한 Fragment Root Element를 찾습니다.

```java
.addFragmentRootElements("customer")
```

XML 문서에서 customer 요소의 시작을 찾습니다.

```xml
<customer>
```

#### 3. FragmentEventReader 생성

customer 요소를 발견하면 해당 요소를 하나의 Fragment로 처리할 수 있도록 이벤트 판독기를 구성합니다.

FragmentEventReader는 customer의 시작 요소부터 종료 요소까지의 이벤트를 제공합니다.

#### 4. Unmarshaller 호출

StaxEventItemReader는 Fragment를 Unmarshaller에 전달합니다.

내부 흐름을 단순화하면 다음과 같습니다.

```java
Source source = createFragmentSource();

Customer customer =
        (Customer) unmarshaller.unmarshal(source);

return customer;
```

위 코드는 동작 구조를 설명하기 위한 의사 코드입니다.

실제 구현에서는 FragmentEventReader와 StAXSource 등을 이용하여 XML 이벤트를 Unmarshaller에 전달합니다.

#### 5. XStreamMarshaller의 객체 변환

XStreamMarshaller는 Alias와 필드 매핑 규칙을 이용하여 XML을 Java 객체로 변환합니다.

```text
XML Fragment
      │
      ▼
XStreamMarshaller
      │
      ▼
Alias 조회

"customer" → Customer.class
      │
      ▼
Customer 객체 생성
      │
      ├── id = 1
      ├── name = "user1"
      └── age = 30
```

#### 6. Customer 객체 반환

생성된 Customer 객체가 StaxEventItemReader로 반환됩니다.

StaxEventItemReader는 이 객체를 하나의 Item으로 반환합니다.

#### 7. 다음 Fragment 처리

이후 Spring Batch가 다시 `read()`를 호출하면 다음 customer 요소를 읽습니다.

더 이상 Fragment가 존재하지 않으면 `null`을 반환합니다.

---

### 예제: StaxEventItemReader와 XStreamMarshaller로 XML 파일 읽기

이번에는 StaxEventItemReader와 XStreamMarshaller를 이용하여 실제 XML 파일을 Java 객체로 변환하겠습니다.

예제는 Spring Batch 6.0.x 및 Spring Framework 7.x의 패키지 구조를 기준으로 작성합니다.

Spring Batch 5.x에서는 ItemReader 관련 패키지 경로가 다르므로 별도로 구분하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 구현하겠습니다.

1. `customers.xml` 파일에 고객 데이터 3건을 저장합니다.
2. `StaxEventItemReader`를 이용하여 XML을 읽습니다.
3. customer 요소를 Fragment Root Element로 지정합니다.
4. `XStreamMarshaller`에 Customer 타입의 Alias를 설정합니다.
5. XML Fragment를 Customer 객체로 변환합니다.
6. Chunk Size를 2로 설정합니다.
7. ItemWriter에서 변환된 Customer 객체를 출력합니다.

---

### 1. 프로젝트 구조

프로젝트 구조는 다음과 같습니다.

```text
spring-batch-xml
│
├── pom.xml
│
└── src
    └── main
        ├── java
        │   └── com/example/batch
        │       ├── BatchApplication.java
        │       ├── config
        │       │   └── CustomerBatchConfig.java
        │       └── domain
        │           └── Customer.java
        │
        └── resources
            ├── application.properties
            └── customers.xml
```

---

### 2. Maven 의존성 설정

XML 파일을 처리하려면 Spring OXM과 XML 바인딩 구현체가 필요합니다.

이번 예제에서는 XStream을 사용하므로 다음 의존성을 추가합니다.

`pom.xml`은 다음과 같이 구성할 수 있습니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="
             http://maven.apache.org/POM/4.0.0
             https://maven.apache.org/xsd/maven-4.0.0.xsd">

    <modelVersion>4.0.0</modelVersion>

    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.1.3</version>
        <relativePath/>
    </parent>

    <groupId>com.example</groupId>
    <artifactId>spring-batch-xml</artifactId>
    <version>0.0.1-SNAPSHOT</version>

    <properties>
        <java.version>21</java.version>
    </properties>

    <dependencies>

        <!-- Spring Batch + JDBC JobRepository -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-batch-jdbc</artifactId>
        </dependency>

        <!-- Spring OXM -->
        <dependency>
            <groupId>org.springframework</groupId>
            <artifactId>spring-oxm</artifactId>
        </dependency>

        <!-- XStream -->
        <dependency>
            <groupId>com.thoughtworks.xstream</groupId>
            <artifactId>xstream</artifactId>
            <version>1.4.21</version>
        </dependency>

        <!-- 예제용 메타데이터 데이터베이스 -->
        <dependency>
            <groupId>com.h2database</groupId>
            <artifactId>h2</artifactId>
            <scope>runtime</scope>
        </dependency>

        <!-- Test -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-test</artifactId>
            <scope>test</scope>
        </dependency>

    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>

</project>
```

주요 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch와 JDBC 기반 JobRepository 구성 |
| spring-oxm | Marshaller, Unmarshaller 추상화 제공 |
| xstream | XML과 Java 객체의 직렬화·역직렬화 |
| h2 | 배치 메타데이터 저장을 위한 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 구성 |

여기서 Spring OXM과 XStream은 서로 다른 역할을 담당합니다.

Spring OXM은 객체 변환 인터페이스를 정의합니다.

XStream은 실제 XML 직렬화와 역직렬화 기능을 제공합니다.

StaxEventItemReader는 Spring OXM의 Unmarshaller 인터페이스를 사용하므로 특정 구현체에 직접 의존하지 않습니다.

---

### 3. XML 파일 생성

`src/main/resources/customers.xml` 파일을 생성합니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<customers>

    <customer>
        <id>1</id>
        <name>user1</name>
        <age>30</age>
    </customer>

    <customer>
        <id>2</id>
        <name>user2</name>
        <age>29</age>
    </customer>

    <customer>
        <id>3</id>
        <name>user3</name>
        <age>28</age>
    </customer>

</customers>
```

XML 문서에는 세 개의 customer 요소가 존재합니다.

각 customer 요소는 하나의 Customer 객체에 대응합니다.

Fragment Root Element는 다음과 같이 설정할 예정입니다.

```java
.addFragmentRootElements("customer")
```

따라서 customers 요소 전체를 하나의 객체로 변환하는 것이 아니라, 각 customer 요소를 독립적으로 처리합니다.

---

### 4. Customer 클래스 생성

XML 데이터를 매핑할 Customer 클래스를 생성합니다.

```java
package com.example.batch.domain;

public class Customer {

    private long id;

    private String name;

    private int age;

    public Customer() {
    }

    public Customer(
            long id,
            String name,
            int age
    ) {
        this.id = id;
        this.name = name;
        this.age = age;
    }

    public long getId() {
        return id;
    }

    public void setId(long id) {
        this.id = id;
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

Customer는 세 개의 필드를 가지고 있습니다.

| 필드 | 타입 | XML 요소 |
|---|---|---|
| id | long | id |
| name | String | name |
| age | int | age |

XStream은 XML 요소 이름과 객체의 필드명을 기준으로 데이터를 매핑할 수 있습니다.

이번 예제에서는 XML 요소 이름과 객체의 필드명을 동일하게 구성했습니다.

---

### 5. XStreamMarshaller 설정

이번 예제에서 가장 중요한 부분입니다.

XStreamMarshaller는 Spring OXM의 Marshaller와 Unmarshaller 역할을 수행합니다.

먼저 XML 요소 이름과 Java 클래스 사이의 Alias를 정의합니다.

```java
Map<String, Class<?>> aliases = new HashMap<>();

aliases.put(
        "customer",
        Customer.class
);
```

이 설정의 의미는 다음과 같습니다.

```text
XML

<customer>
    ...
</customer>

       │
       ▼

Alias

customer → Customer.class

       │
       ▼

Java

Customer 객체
```

이후 XStreamMarshaller를 생성합니다.

```java
XStreamMarshaller marshaller =
        new XStreamMarshaller();

marshaller.setAliases(aliases);
```

하지만 이 설정만으로 외부 XML을 안전하게 역직렬화할 수 있다고 판단해서는 안 됩니다.

XStream은 Java 객체의 역직렬화를 지원하는 라이브러리이므로 허용할 타입을 명시적으로 제한해야 합니다.

이번 예제에서는 Customer 타입만 허용하도록 설정하겠습니다.

```java
marshaller.setSupportedClasses(
        Customer.class
);
```

또한 XStream의 타입 권한을 명시적으로 설정합니다.

```java
marshaller.setTypePermissions(
        new ExplicitTypePermission(
                new String[]{
                        Customer.class.getName()
                }
        )
);
```

이 설정은 XStream이 역직렬화할 수 있는 사용자 정의 타입의 범위를 제한하기 위한 것입니다.

기본적인 문자열과 숫자 타입은 XStream의 기본 변환 기능을 이용할 수 있습니다.

다만 실제 운영 환경에서 중첩 객체나 컬렉션을 처리해야 한다면 필요한 타입만 추가로 허용하도록 구성해야 합니다.

#### XStreamMarshaller Bean 생성

최종적으로 다음과 같이 작성합니다.

```java
@Bean
public XStreamMarshaller itemUnmarshaller() {

    Map<String, Class<?>> aliases =
            new HashMap<>();

    aliases.put(
            "customer",
            Customer.class
    );

    XStreamMarshaller marshaller =
            new XStreamMarshaller();

    marshaller.setAliases(aliases);

    marshaller.setSupportedClasses(
            Customer.class
    );

    marshaller.setTypePermissions(
            new ExplicitTypePermission(
                    new String[]{
                            Customer.class.getName()
                    }
            )
    );

    return marshaller;
}
```

여기서 중요한 설정은 세 가지입니다.

`setAliases()`는 XML 요소 이름과 Java 클래스를 연결합니다.

`setSupportedClasses()`는 Spring OXM 계층에서 지원할 타입을 제한합니다.

`setTypePermissions()`는 XStream의 역직렬화 타입 권한을 제한합니다.

이러한 설정은 특히 외부 시스템에서 전달받은 XML을 처리할 때 중요합니다.

---

### 6. StaxEventItemReader 생성

이제 XStreamMarshaller를 이용하여 XML 데이터를 읽는 Reader를 생성하겠습니다.

Spring Batch는 `StaxEventItemReaderBuilder`를 제공합니다.

```java
@Bean
@StepScope
public StaxEventItemReader<Customer> customerItemReader(
        XStreamMarshaller itemUnmarshaller
) {

    return new StaxEventItemReaderBuilder<Customer>()
            .name("customerXmlReader")
            .resource(
                    new ClassPathResource("customers.xml")
            )
            .addFragmentRootElements("customer")
            .unmarshaller(itemUnmarshaller)
            .saveState(true)
            .build();
}
```

각 API의 역할을 살펴보겠습니다.

#### name()

```java
.name("customerXmlReader")
```

Reader의 이름을 지정합니다.

이 이름은 ExecutionContext에 저장되는 상태 정보의 키를 구분하는 데 사용됩니다.

#### resource()

```java
.resource(
        new ClassPathResource("customers.xml")
)
```

읽어야 할 XML 파일을 지정합니다.

ClassPathResource는 클래스패스에 존재하는 리소스를 읽을 때 사용합니다.

운영 환경에서 외부 시스템이 전달하는 파일을 읽는다면 FileSystemResource를 사용할 수 있습니다.

#### addFragmentRootElements()

```java
.addFragmentRootElements("customer")
```

XML Fragment를 구분하는 기준 요소를 지정합니다.

이 설정에 따라 StaxEventItemReader는 customer 요소를 찾아 하나의 Fragment로 처리합니다.

#### unmarshaller()

```java
.unmarshaller(itemUnmarshaller)
```

XML Fragment를 Java 객체로 변환할 Unmarshaller를 등록합니다.

이번 예제에서는 XStreamMarshaller를 사용합니다.

#### saveState()

```java
.saveState(true)
```

Reader의 상태 정보를 ExecutionContext에 저장하도록 설정합니다.

배치가 중단된 뒤 재시작할 때 이전에 처리한 위치를 복원하는 데 활용할 수 있습니다.

---

### 7. Job과 Step 구성

이제 XML 파일을 읽고 Chunk 단위로 처리하는 전체 Job을 구성하겠습니다.

```java
package com.example.batch.config;

import java.util.HashMap;
import java.util.Map;

import com.example.batch.domain.Customer;

import com.thoughtworks.xstream.security.ExplicitTypePermission;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.xml.StaxEventItemReader;
import org.springframework.batch.infrastructure.item.xml.builder.StaxEventItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.ClassPathResource;

import org.springframework.oxm.xstream.XStreamMarshaller;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder(
                "customerJob",
                jobRepository
        )
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            StaxEventItemReader<Customer> customerItemReader,
            ItemWriter<Customer> customerItemWriter
    ) {

        return new StepBuilder(
                "customerStep",
                jobRepository
        )
                .<Customer, Customer>chunk(2)
                .transactionManager(transactionManager)
                .reader(customerItemReader)
                .writer(customerItemWriter)
                .build();
    }

    @Bean
    public XStreamMarshaller itemUnmarshaller() {

        Map<String, Class<?>> aliases =
                new HashMap<>();

        aliases.put(
                "customer",
                Customer.class
        );

        XStreamMarshaller marshaller =
                new XStreamMarshaller();

        marshaller.setAliases(aliases);

        marshaller.setSupportedClasses(
                Customer.class
        );

        marshaller.setTypePermissions(
                new ExplicitTypePermission(
                        new String[]{
                                Customer.class.getName()
                        }
                )
        );

        return marshaller;
    }

    @Bean
    @StepScope
    public StaxEventItemReader<Customer> customerItemReader(
            XStreamMarshaller itemUnmarshaller
    ) {

        return new StaxEventItemReaderBuilder<Customer>()
                .name("customerXmlReader")
                .resource(
                        new ClassPathResource(
                                "customers.xml"
                        )
                )
                .addFragmentRootElements("customer")
                .unmarshaller(itemUnmarshaller)
                .saveState(true)
                .build();
    }

    @Bean
    public ItemWriter<Customer> customerItemWriter() {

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

이 설정은 하나의 XML 파일을 읽고 Customer 객체로 변환하여 출력하는 배치 작업입니다.

Step에서는 Chunk Size를 2로 설정했습니다.

```java
.<Customer, Customer>chunk(2)
```

따라서 Customer 객체를 최대 2개씩 읽어 ItemWriter에 전달합니다.

---

### 8. Spring Boot 실행 설정

애플리케이션 실행 클래스를 생성합니다.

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

그리고 `application.properties`를 작성합니다.

```properties
spring.application.name=spring-batch-xml

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.batch.jdbc.initialize-schema=always

spring.batch.job.enabled=true
```

이 예제에서는 H2 데이터베이스를 사용하여 Spring Batch의 실행 메타데이터를 관리합니다.

Reader가 XML을 읽고 Writer가 로그를 출력하므로, 실제 Customer 데이터는 데이터베이스에 저장하지 않습니다.

실제 운영 환경에서는 영속적인 데이터베이스를 이용하여 JobRepository를 구성하는 것이 좋습니다.

#### 애플리케이션 실행

Maven 프로젝트라면 다음 명령으로 실행할 수 있습니다.

```bash
mvn spring-boot:run
```

정상적으로 실행되면 Spring Boot가 시작되고, 구성된 Job이 실행됩니다.

---

### 9. 실행 결과

현재 XML에는 세 개의 customer 요소가 존재합니다.

```xml
<customers>
    <customer>...</customer>
    <customer>...</customer>
    <customer>...</customer>
</customers>
```

Chunk Size는 2입니다.

따라서 실제 데이터를 포함하는 Chunk는 두 개입니다.

#### 첫 번째 Chunk

첫 번째 `read()`가 호출됩니다.

```text
StaxEventItemReader.read()
        │
        ▼
첫 번째 customer Fragment
        │
        ▼
XStreamMarshaller.unmarshal()
        │
        ▼
Customer {
    id = 1,
    name = "user1",
    age = 30
}
```

두 번째 `read()`가 호출됩니다.

```text
StaxEventItemReader.read()
        │
        ▼
두 번째 customer Fragment
        │
        ▼
XStreamMarshaller.unmarshal()
        │
        ▼
Customer {
    id = 2,
    name = "user2",
    age = 29
}
```

Chunk Size가 2이므로 ItemWriter가 호출됩니다.

```text
WRITE CHUNK SIZE: 2

WRITE: Customer{id=1, name='user1', age=30}

WRITE: Customer{id=2, name='user2', age=29}
```

#### 두 번째 Chunk

이후 세 번째 customer 요소를 읽습니다.

```text
StaxEventItemReader.read()
        │
        ▼
세 번째 customer Fragment
        │
        ▼
Customer {
    id = 3,
    name = "user3",
    age = 28
}
```

이후 더 이상 customer Fragment가 없으므로 Reader가 `null`을 반환합니다.

마지막 Chunk에는 Customer 객체 하나만 존재합니다.

따라서 다음과 같이 출력됩니다.

```text
WRITE CHUNK SIZE: 1

WRITE: Customer{id=3, name='user3', age=28}
```

이후 Step이 종료됩니다.

#### 전체 실행 결과

| Chunk | Fragment | 변환된 객체 | Writer 호출 |
|---|---|---:|---:|
| Chunk 1 | customer 1, customer 2 | 2건 | 1회 |
| Chunk 2 | customer 3 | 1건 | 1회 |
| 합계 | 3개 Fragment | 3건 | 2회 |

여기서 중요한 점은 XML Fragment 하나가 ItemReader의 Item 하나에 대응한다는 것입니다.

따라서 Chunk Size는 XML 태그의 개수가 아니라 Reader가 반환한 Java 객체의 개수를 기준으로 적용됩니다.

---

### StaxEventItemReader의 실제 호출 흐름

지금까지 작성한 코드를 기준으로 전체 실행 흐름을 정리하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Job
    participant Step
    participant Reader as StaxEventItemReader
    participant Event as XMLEventReader
    participant Fragment as FragmentEventReader
    participant XStream as XStreamMarshaller
    participant Writer as ItemWriter

    Job->>Step: Step 실행

    loop Chunk Size만큼 반복
        Step->>Reader: read()

        Reader->>Event: Fragment Root Element 탐색

        Event-->>Reader: customer 시작 요소

        Reader->>Fragment: Fragment 구성

        Reader->>XStream: unmarshal()

        XStream->>Fragment: XML 이벤트 읽기

        Fragment-->>XStream: XML Fragment

        XStream->>XStream: Alias 및 필드 매핑

        XStream-->>Reader: Customer 객체

        Reader-->>Step: Customer 반환
    end

    Step->>Writer: write(Chunk<Customer>)

    Writer-->>Step: 처리 완료

    Step->>Step: 트랜잭션 Commit
```

전체 과정에서 중요한 역할은 다음과 같습니다.

StaxEventItemReader는 XML 문서에서 Fragment를 찾습니다.

FragmentEventReader는 해당 Fragment를 독립적인 XML 입력처럼 처리할 수 있도록 합니다.

XStreamMarshaller는 Alias와 필드 매핑 규칙에 따라 Fragment를 Customer 객체로 변환합니다.

이렇게 생성된 Customer 객체는 Chunk에 저장됩니다.

Chunk Size에 도달하면 ItemWriter가 호출됩니다.

---

### XStreamMarshaller 대신 Jaxb2Marshaller를 사용할 수 있을까?

Spring Batch는 특정한 XML 바인딩 기술을 강제하지 않습니다.

따라서 XStreamMarshaller 대신 `Jaxb2Marshaller`를 사용할 수도 있습니다.

두 구현체는 모두 Spring OXM의 Unmarshaller 인터페이스를 구현합니다.

```text
StaxEventItemReader
        │
        ▼
Unmarshaller
        │
        ├── XStreamMarshaller
        │
        └── Jaxb2Marshaller
```

Jaxb2Marshaller를 사용하는 경우에는 JAXB 어노테이션을 이용하여 XML과 객체의 관계를 정의할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@XmlRootElement(name = "customer")
@XmlAccessorType(XmlAccessType.FIELD)
public class Customer {

    @XmlElement
    private long id;

    @XmlElement
    private String name;

    @XmlElement
    private int age;

    public Customer() {
    }
}
```

Unmarshaller는 다음과 같이 구성할 수 있습니다.

```java
@Bean
public Jaxb2Marshaller itemUnmarshaller() {

    Jaxb2Marshaller marshaller =
            new Jaxb2Marshaller();

    marshaller.setClassesToBeBound(
            Customer.class
    );

    return marshaller;
}
```

이후 Reader에서는 동일하게 Unmarshaller를 등록하면 됩니다.

```java
.unmarshaller(itemUnmarshaller)
```

즉, XML 객체 변환 구현체를 변경하더라도 StaxEventItemReader의 기본적인 구조는 유지됩니다.

#### XStreamMarshaller와 Jaxb2Marshaller 비교

| 구분 | XStreamMarshaller | Jaxb2Marshaller |
|---|---|---|
| 기반 기술 | XStream | JAXB |
| 객체 매핑 | Alias 및 필드 매핑 | JAXB 어노테이션 |
| Spring OXM 연동 | 지원 | 지원 |
| XML Namespace | 제한적인 지원 | 상대적으로 적합 |
| XML Schema 기반 처리 | 목적에 따라 별도 구성 | 지원 |
| 역직렬화 보안 | 허용 타입 제한 필수 | XML 파서 및 바인딩 보안 설정 필요 |
| 주요 활용 | 단순한 XML 직렬화 구조, 기존 XStream 시스템 | 명확한 XML 계약 및 스키마 기반 시스템 |

외부 시스템과 XML Schema를 이용하여 데이터를 교환하는 경우에는 JAXB 기반 매핑이 적합한 경우가 많습니다.

반면 기존 시스템에서 XStream을 사용하고 있다면 XStreamMarshaller를 통해 같은 매핑 방식을 유지할 수 있습니다.

---

### Spring Batch 버전별 API 차이

Spring Batch 5.x와 6.x에서는 StaxEventItemReader의 기본적인 동작 원리는 유지되지만 패키지 구조가 변경되었습니다.

#### Spring Batch 5.x

```java
import org.springframework.batch.item.xml.StaxEventItemReader;

import org.springframework.batch.item.xml.builder.StaxEventItemReaderBuilder;
```

#### Spring Batch 6.x

```java
import org.springframework.batch.infrastructure.item.xml.StaxEventItemReader;

import org.springframework.batch.infrastructure.item.xml.builder.StaxEventItemReaderBuilder;
```

따라서 Spring Batch 5.x에서 6.x로 마이그레이션하는 경우에는 패키지 경로를 변경해야 합니다.

또한 Spring Batch 6.0부터 StaxEventItemReader는 Unmarshaller를 생성자로 전달하는 방식을 지원합니다.

예를 들어 다음과 같이 구성할 수 있습니다.

```java
StaxEventItemReader<Customer> reader =
        new StaxEventItemReader<>(
                itemUnmarshaller
        );
```

Spring Batch 6.1에서는 기존 `setUnmarshaller()` Setter가 Deprecated로 지정되었으며 생성자 주입을 권장합니다.

Builder를 사용할 때는 계속해서 다음과 같은 설정 방식을 사용할 수 있습니다.

```java
return new StaxEventItemReaderBuilder<Customer>()
        .name("customerXmlReader")
        .resource(
                new ClassPathResource("customers.xml")
        )
        .addFragmentRootElements("customer")
        .unmarshaller(itemUnmarshaller)
        .build();
```

따라서 직접 생성하는 방식과 Builder를 사용하는 방식을 구분하면 버전별 변경 사항을 이해하기 쉽습니다.

---

### 실무에서의 활용

StaxEventItemReader는 XML 파일을 읽는 기능뿐 아니라 외부 시스템 연동, 대용량 데이터 처리, 트랜잭션 관리, 재시작, 보안 등 다양한 측면에서 활용할 수 있습니다.

#### 1. 외부 시스템에서 수신한 XML 파일 처리

외부 시스템이 XML 파일을 전달하는 경우 StaxEventItemReader를 이용하여 데이터를 처리할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
외부 시스템
     │
     ▼
XML 파일 생성
     │
     ▼
파일 수신
     │
     ▼
StaxEventItemReader
     │
     ▼
Customer 객체
     │
     ▼
ItemProcessor
     │
     ▼
ItemWriter
     │
     ▼
Database
```

이러한 방식은 XML을 기반으로 데이터를 교환하는 외부 시스템과 연동할 때 유용합니다.

#### 2. XML Fragment의 기준을 비즈니스 단위와 일치시키기

Fragment Root Element는 어떤 XML 요소를 하나의 Item으로 처리할지 결정합니다.

예를 들어 다음과 같은 XML이 있다고 가정하겠습니다.

```xml
<orders>
    <order>
        <orderId>1001</orderId>
        <items>
            <item>
                <productId>A001</productId>
            </item>
            <item>
                <productId>A002</productId>
            </item>
        </items>
    </order>
</orders>
```

여기서 order를 Fragment 기준으로 설정하면 주문 한 건을 하나의 Item으로 처리합니다.

반면 item을 Fragment 기준으로 설정하면 주문에 포함된 상품 하나를 처리 단위로 삼는 구조를 고려할 수 있습니다.

다만 후자의 경우 부모 주문 정보가 필요한지, Fragment 자체가 독립적으로 역직렬화 가능한지 등을 추가로 검토해야 합니다.

따라서 Fragment 기준은 XML의 태그 구조뿐 아니라 실제 비즈니스 처리 단위까지 고려하여 결정해야 합니다.

#### 3. XStream의 역직렬화 타입 제한

XStream은 XML을 Java 객체로 역직렬화할 수 있습니다.

하지만 역직렬화할 수 있는 타입의 범위를 지나치게 넓게 허용하면 보안 문제가 발생할 수 있습니다.

따라서 외부 XML을 처리하는 경우에는 지원할 타입을 제한해야 합니다.

```java
marshaller.setSupportedClasses(
        Customer.class
);
```

그리고 XStream의 타입 권한도 제한할 수 있습니다.

```java
marshaller.setTypePermissions(
        new ExplicitTypePermission(
                new String[]{
                        Customer.class.getName()
                }
        )
);
```

운영 환경에서는 여기에 더해 실제로 필요한 Converter만 허용하는 전략까지 검토하는 것이 좋습니다.

특히 XStream을 외부에서 전달받은 신뢰할 수 없는 XML의 역직렬화에 사용하는 것은 신중하게 판단해야 합니다.

#### 4. XML 외부 엔티티 공격 방지

XML 파서에서는 XXE(XML External Entity) 공격을 고려해야 합니다.

예를 들어 XML이 외부 파일이나 네트워크 리소스를 참조하도록 악용될 수 있습니다.

따라서 XML 파서를 직접 구성한다면 DTD 및 외부 엔티티 처리 설정을 제한해야 합니다.

```java
XMLInputFactory factory =
        XMLInputFactory.newFactory();

factory.setProperty(
        XMLInputFactory.SUPPORT_DTD,
        false
);

factory.setProperty(
        XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES,
        false
);
```

Spring Batch에서 제공하는 기본 XML 파서 설정은 이러한 위험을 줄이기 위한 방어적인 설정을 포함합니다.

하지만 XMLInputFactory를 직접 교체하는 경우에는 보안 설정을 유지해야 합니다.

#### 5. XML Namespace와 객체 매핑 구분

XML은 Namespace를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```xml
<customers xmlns="https://example.com/customer">
    <customer>
        <id>1</id>
        <name>user1</name>
        <age>30</age>
    </customer>
</customers>
```

이 경우 요소의 이름은 단순한 문자열 customer만으로 완전히 표현되지 않습니다.

Namespace URI와 로컬 이름을 함께 고려해야 합니다.

XStream은 기본적으로 복잡한 XML Namespace 기반 데이터 바인딩에 적합하지 않을 수 있습니다.

따라서 Namespace가 중요한 XML 계약에서는 JAXB 기반 매핑을 사용하는 것이 더 적절할 수 있습니다.

#### 6. XML Fragment의 크기 제한

StaxEventItemReader는 XML 문서 전체를 메모리에 적재하지 않습니다.

하지만 하나의 Fragment가 지나치게 크다면 Unmarshaller에서 많은 메모리를 사용할 수 있습니다.

예를 들어 하나의 customer 요소에 수만 개의 하위 요소가 포함되어 있다면 해당 Fragment를 Java 객체로 변환하는 과정에서 메모리 사용량이 증가할 수 있습니다.

따라서 대용량 XML을 처리할 때는 전체 XML 파일의 크기뿐 아니라 각 Fragment의 크기도 확인해야 합니다.

#### 7. Chunk Size와 XML Fragment의 관계 이해

Chunk Size는 XML 문서의 태그 개수가 아니라 ItemReader가 반환한 객체의 개수를 기준으로 적용됩니다.

예를 들어 다음과 같은 XML이 있다고 가정하겠습니다.

```text
customer Fragment 1

customer Fragment 2

customer Fragment 3

customer Fragment 4

customer Fragment 5
```

Chunk Size가 2라면 다음과 같이 처리할 수 있습니다.

```text
Chunk 1
Customer 1
Customer 2

Chunk 2
Customer 3
Customer 4

Chunk 3
Customer 5
```

따라서 XML 문서에 포함된 Fragment 수와 Chunk Size를 함께 고려하여 처리 성능을 조정해야 합니다.

#### 8. XML Reader의 상태 관리와 재시작

StaxEventItemReader는 ItemStream을 구현하여 읽기 상태를 관리합니다.

따라서 ExecutionContext에 현재 처리 위치를 저장할 수 있습니다.

예를 들어 100개의 Customer Fragment가 존재하고 Chunk Size가 10이라고 가정하겠습니다.

```text
Chunk 1
Customer 1 ~ 10
COMMIT

Chunk 2
Customer 11 ~ 20
COMMIT

Chunk 3
Customer 21 ~ 30
ERROR
```

정상적으로 커밋된 위치가 저장되어 있다면 배치를 재시작할 때 해당 체크포인트를 기준으로 처리를 이어갈 수 있습니다.

다만 StaxEventItemReader의 읽기 위치는 XML 파일과 별도의 트랜잭션 자원으로 관리됩니다.

또한 XML 파일의 내용이 변경되면 이전에 저장한 위치가 더 이상 올바르지 않을 수 있습니다.

따라서 재시작 가능한 XML 배치에서는 입력 파일의 불변성을 보장하는 것이 중요합니다.

#### 9. 재시작 시 XML 재탐색 비용 고려

StaxEventItemReader는 이전에 저장된 Item 위치로 이동하기 위해 XML Fragment를 다시 탐색할 수 있습니다.

따라서 매우 큰 XML 파일의 후반부에서 재시작하는 경우 상태 복원에도 일정한 시간이 소요될 수 있습니다.

이러한 비용이 중요하다면 입력 XML을 여러 파일로 분리하거나, 사전에 데이터를 정규화된 저장소에 적재한 뒤 배치를 처리하는 구조도 고려할 수 있습니다.

다만 구조를 복잡하게 변경하기 전에 실제 재시작 시간을 측정하는 것이 좋습니다.

#### 10. 동일한 XML 파일의 중복 처리 방지

외부 시스템이 같은 XML 파일을 여러 번 전송할 수 있습니다.

이 경우 동일한 고객이나 거래 정보가 중복 처리될 수 있습니다.

따라서 파일 단위 식별자를 관리하는 것이 좋습니다.

예를 들어 다음과 같은 정보를 저장할 수 있습니다.

| 항목 | 목적 |
|---|---|
| 파일명 | 처리 대상 식별 |
| 체크섬 | 동일 파일 여부 확인 |
| 수신 시각 | 파일 수신 이력 |
| 처리 상태 | 처리 성공·실패 관리 |
| JobExecution ID | 배치 실행 이력 |
| 처리 건수 | 데이터 정합성 검증 |

또한 객체 단위에서도 중복 저장을 방지해야 합니다.

예를 들어 Customer ID를 기준으로 Unique Key를 설정하거나 멱등성 있는 저장 로직을 구성할 수 있습니다.

#### 11. XML 파싱 오류와 객체 변환 오류 구분

XML 처리 과정에서 발생하는 오류는 여러 단계로 구분됩니다.

| 오류 발생 단계 | 예시 |
|---|---|
| Resource | XML 파일이 존재하지 않음 |
| StAX Parser | XML 문법 오류 |
| Fragment 탐색 | 예상한 XML 요소가 없음 |
| Unmarshaller | XML과 객체의 매핑 실패 |
| ItemProcessor | 비즈니스 규칙 위반 |
| ItemWriter | 데이터베이스 저장 실패 |

이러한 오류를 구분하면 문제의 원인을 빠르게 파악할 수 있습니다.

예를 들어 XML의 종료 태그가 누락되었다면 StAX 파싱 단계에서 오류가 발생할 수 있습니다.

반면 XML 문법은 올바르지만 Customer 객체의 age 필드에 잘못된 값이 들어 있다면 객체 변환 단계에서 오류가 발생할 수 있습니다.

따라서 오류 메시지만 확인하는 것이 아니라 어느 단계에서 예외가 발생했는지 함께 분석해야 합니다.

#### 12. XML 처리에 무조건 Retry를 적용하지 않기

XML 문법이나 매핑 규칙이 잘못된 경우 동일한 파일을 다시 읽더라도 오류가 해결되지 않는 경우가 많습니다.

예를 들어 다음과 같은 XML이 있다고 가정하겠습니다.

```xml
<customer>
    <id>1</id>
    <name>user1</name>
```

종료 태그가 누락되어 있습니다.

이 경우 같은 XML을 반복해서 읽어도 문제가 해결되지 않습니다.

따라서 XML 형식 오류는 Retry보다는 파일 검증이나 오류 처리 정책을 적용하는 것이 적절할 수 있습니다.

반면 원격 저장소에서 XML 파일을 가져오는 과정에서 일시적인 네트워크 오류가 발생했다면 Retry를 고려할 수 있습니다.

---

### 전체 아키텍처 정리

지금까지 살펴본 StaxEventItemReader와 XStreamMarshaller의 처리 구조를 하나로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["customers.xml"] --> B["Resource"]

    B --> C["StaxEventItemReader"]

    C --> D["XMLEventReader"]

    D --> E["customer 요소 검색"]

    E --> F["FragmentEventReader"]

    F --> G["XML Fragment"]

    G --> H["Spring OXM"]

    H --> I["XStreamMarshaller"]

    I --> J["Alias Mapping"]

    J --> K["Customer 객체"]

    K --> L["Input Chunk"]

    L --> M["ItemProcessor"]

    M --> N["ItemWriter"]

    N --> O["Database / File"]
```

각 구성 요소의 역할을 다시 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| Resource | XML 파일 지정 |
| StaxEventItemReader | XML Fragment 추출 및 객체 반환 |
| XMLEventReader | XML 이벤트 순차 탐색 |
| FragmentEventReader | Fragment를 독립적인 XML 입력처럼 처리 |
| Spring OXM | XML 객체 매핑 추상화 |
| XStreamMarshaller | XML과 Java 객체 사이의 변환 |
| Alias | XML 요소 이름과 Java 타입 매핑 |
| Customer | 최종 변환된 Java 객체 |
| ItemWriter | Chunk 단위 데이터 처리 |

핵심은 StaxEventItemReader가 XML의 특정 요소를 Fragment로 추출하고, 해당 Fragment를 Unmarshaller에 전달한다는 것입니다.

Unmarshaller는 XML 바인딩 규칙에 따라 Java 객체를 생성합니다.

이렇게 생성된 객체는 Spring Batch의 Chunk 처리 구조로 전달됩니다.

---

### 정리

Spring Batch의 `StaxEventItemReader`는 StAX 기반으로 XML 문서를 읽고 Java 객체로 변환하는 ItemReader입니다.

XML 문서 전체를 하나의 객체로 변환하는 것이 아니라, 설정한 Fragment Root Element를 기준으로 XML 데이터를 구분합니다.

예를 들어 customer를 Fragment Root Element로 지정하면 각 customer 요소가 하나의 Fragment가 됩니다.

StaxEventItemReader는 XMLEventReader를 이용하여 XML 이벤트를 읽고, FragmentEventReader를 통해 해당 Fragment를 독립적인 XML 입력처럼 처리합니다.

이후 Spring OXM의 Unmarshaller를 이용하여 XML Fragment를 Java 객체로 변환합니다.

이번 예제에서는 XStreamMarshaller를 사용했습니다.

XStreamMarshaller는 Marshaller와 Unmarshaller 기능을 모두 제공하며, Alias를 통해 XML 요소 이름과 Java 클래스를 연결할 수 있습니다.

예를 들어 XML의 customer 요소를 Customer 클래스로 매핑할 수 있습니다.

이러한 기능을 활용하면 별도의 복잡한 XML 파싱 로직을 직접 구현하지 않고도 XML 데이터를 Java 객체로 변환할 수 있습니다.

또한 변환된 객체는 Spring Batch의 Chunk 처리 구조로 전달되므로 ItemProcessor와 ItemWriter를 이용한 후속 작업도 동일하게 구성할 수 있습니다.

다만 실제 운영 환경에서는 XStream의 역직렬화 보안, XML 외부 엔티티 처리, Fragment 크기, Namespace, 데이터 정합성, 재시작 안정성 등을 함께 고려해야 합니다.

특히 중요한 것은 **StaxEventItemReader가 XML Fragment를 읽는 역할을 담당하고, XStreamMarshaller가 해당 Fragment를 Java 객체로 변환하는 역할을 담당한다는 점**입니다.

두 구성 요소의 책임을 명확하게 구분하면 XML 기반 배치 시스템의 내부 동작을 이해하고 확장하는 데 도움이 됩니다.

#### 한 줄 요약

**StaxEventItemReader는 StAX를 이용하여 XML Fragment를 순차적으로 읽고, Spring OXM의 XStreamMarshaller가 Alias 및 필드 매핑 규칙에 따라 Fragment를 Java 객체로 변환하여 Spring Batch의 Chunk 처리 과정에 전달하는 XML 전용 ItemReader입니다.**

## JsonItemReader

### Spring Batch JsonItemReader의 개념과 내부 구조 및 JSON 파일 처리 방법

Spring Batch는 파일, 데이터베이스 등 다양한 데이터 소스로부터 데이터를 읽어 처리할 수 있도록 여러 ItemReader 구현체를 제공합니다.

대표적인 ItemReader는 다음과 같습니다.

| 데이터 형식 | ItemReader |
|---|---|
| CSV, TXT | FlatFileItemReader |
| XML | StaxEventItemReader |
| JSON | JsonItemReader |
| JDBC | JdbcCursorItemReader, JdbcPagingItemReader |
| JPA | JpaCursorItemReader, JpaPagingItemReader |

이 중 `JsonItemReader`는 JSON 형식으로 작성된 파일을 읽고, 각각의 JSON 객체를 Java 객체로 변환하는 ItemReader입니다.

예를 들어 다음과 같은 JSON 파일이 있다고 가정하겠습니다.

```json
[
  {
    "name": "user1",
    "year": 1974
  },
  {
    "name": "user2",
    "year": 1975
  },
  {
    "name": "user3",
    "year": 1976
  }
]
```

이 JSON 파일에는 세 개의 고객 데이터가 존재합니다.

JsonItemReader를 사용하면 각 JSON 객체를 하나씩 읽어 Java의 Customer 객체로 변환할 수 있습니다.

```text
customers.json
      │
      ▼
JsonItemReader
      │
      ├── JSON Object 1
      │       │
      │       ▼
      │   Customer 1
      │
      ├── JSON Object 2
      │       │
      │       ▼
      │   Customer 2
      │
      └── JSON Object 3
              │
              ▼
          Customer 3
```

이 과정에서 중요한 역할을 하는 구성 요소가 `JsonObjectReader`입니다.

JsonItemReader는 JSON 데이터를 직접 분석하여 Java 객체로 변환하는 모든 로직을 구현하지 않습니다.

실제 JSON 데이터의 파싱과 객체 매핑 작업을 JsonObjectReader에 위임합니다.

Spring Batch는 대표적으로 다음 두 가지 구현체를 제공합니다.

- `JacksonJsonObjectReader`
- `GsonJsonObjectReader`

두 구현체는 각각 Jackson과 Gson 라이브러리를 이용하여 JSON 데이터를 Java 객체로 변환합니다.

이러한 구조는 Spring Batch가 특정 JSON 라이브러리에 종속되지 않도록 설계된 것입니다.

이번에는 JsonItemReader의 기본 개념부터 내부 아키텍처, JsonObjectReader의 역할, Jackson과 Gson의 차이, Builder API, 실제 JSON 파일 처리 예제, Chunk 처리 과정까지 자세히 살펴보겠습니다.

---

### JsonItemReader란?

#### 기본 개념

`JsonItemReader`는 JSON 데이터를 포함하는 Resource에서 각 JSON 객체를 읽어 Java 객체로 변환하는 ItemReader 구현체입니다.

Spring Batch에서는 JSON의 파싱과 바인딩 작업을 `JsonObjectReader` 인터페이스에 위임합니다.

여기서 파싱과 바인딩은 서로 다른 작업입니다.

**파싱(Parsing)** 은 JSON 문자열의 문법과 구조를 분석하는 작업입니다.

**바인딩(Binding)** 은 분석한 JSON 데이터를 Java 객체의 필드와 연결하는 작업입니다.

예를 들어 다음 JSON 데이터를 생각해 보겠습니다.

```json
{
  "name": "user1",
  "year": 1974
}
```

먼저 JSON 파서는 데이터의 구조를 분석합니다.

```text
JSON Object
    │
    ├── name
    │     └── "user1"
    │
    └── year
          └── 1974
```

이후 JSON 바인딩 기능이 분석한 데이터를 Customer 객체로 변환합니다.

```java
Customer customer = new Customer();

customer.setName("user1");
customer.setYear(1974);
```

결과적으로 하나의 JSON 객체가 하나의 Java 객체로 변환됩니다.

이러한 작업을 JsonItemReader가 직접 수행하는 것이 아니라 JsonObjectReader 구현체에 위임합니다.

#### JsonItemReader의 주요 특징

| 구분 | 설명 |
|---|---|
| 구현 인터페이스 | ItemReader, ItemStream |
| 입력 데이터 | JSON |
| 기본 입력 형식 | JSON 객체 배열 |
| 처리 단위 | JSON 객체 하나 |
| 파싱 및 바인딩 | JsonObjectReader |
| 주요 구현체 | JacksonJsonObjectReader, GsonJsonObjectReader |
| 리소스 접근 | Spring Resource |
| 상태 관리 | ExecutionContext |
| 재시작 지원 | 지원 |
| Chunk 처리 | 지원 |
| 스레드 안전성 | 보장하지 않음 |

JsonItemReader는 일반적으로 다음과 같은 JSON 배열 형식을 처리합니다.

```json
[
  {
    "name": "user1",
    "year": 1974
  },
  {
    "name": "user2",
    "year": 1975
  }
]
```

여기서 최상위 요소는 배열입니다.

배열 안에 포함된 각각의 객체가 ItemReader에서 반환하는 하나의 Item이 됩니다.

따라서 JSON 배열에 객체가 100개 존재한다면 정상적인 경우 JsonItemReader는 100개의 Item을 순차적으로 반환합니다.

---

### 왜 JsonItemReader를 사용하는가?

#### 1. JSON 파일을 Java 객체로 간편하게 변환하기 위해

일반적인 Java 프로그램에서 JSON 파일을 처리하려면 Jackson이나 Gson과 같은 라이브러리를 사용할 수 있습니다.

예를 들어 Jackson을 이용하면 다음과 같이 JSON을 객체로 변환할 수 있습니다.

```java
Customer customer = jsonMapper.readValue(
        """
        {
          "name": "user1",
          "year": 1974
        }
        """,
        Customer.class
);
```

이러한 방식은 단일 JSON 객체를 처리하기에 적합합니다.

하지만 대량의 JSON 객체가 포함된 파일을 배치로 처리하려면 다음과 같은 사항을 고려해야 합니다.

- JSON 파일을 순차적으로 읽는 방법
- 각각의 JSON 객체를 분리하는 방법
- 읽은 객체를 Chunk 단위로 처리하는 방법
- 배치 처리 중 장애가 발생한 경우
- 재시작 시 이전 처리 위치를 복원하는 방법
- 입력 파일에 잘못된 데이터가 포함된 경우
- Reader의 상태와 리소스를 관리하는 방법

JsonItemReader는 이러한 작업을 Spring Batch의 ItemReader 및 ItemStream 구조와 연결합니다.

따라서 JSON 파일의 처리 과정을 표준적인 Spring Batch Job과 Step으로 구성할 수 있습니다.

#### 2. 대량의 JSON 데이터를 스트리밍 방식으로 처리하기 위해

JSON 배열에 수십만 개의 객체가 포함되어 있다고 가정하겠습니다.

일반적인 역직렬화 방법으로 JSON 배열 전체를 Java List로 변환하면 모든 객체를 메모리에 생성하게 될 수 있습니다.

```text
JSON 파일
    │
    ▼
JSON 배열 전체 읽기
    │
    ▼
List<Customer>
    │
    ├── Customer 1
    ├── Customer 2
    ├── Customer 3
    │
    ...
    │
    └── Customer 100000
```

이러한 방식은 JSON 파일의 크기에 따라 메모리 사용량이 증가할 수 있습니다.

반면 JsonItemReader는 스트리밍 기반 JsonObjectReader를 이용하여 객체를 하나씩 읽습니다.

```text
JSON 파일
    │
    ▼
JSON Streaming Parser
    │
    ▼
Customer 1 반환
    │
    ▼
Customer 2 반환
    │
    ▼
Customer 3 반환
    │
    ▼
...
```

이렇게 읽은 객체들은 Chunk 처리 엔진으로 전달됩니다.

따라서 전체 JSON 배열을 하나의 Java List로 변환하지 않고도 데이터를 처리할 수 있습니다.

다만 하나의 JSON 객체 자체가 매우 크다면 해당 객체를 역직렬화하는 과정에서 많은 메모리가 필요할 수 있습니다.

#### 3. JSON 라이브러리에 대한 의존성을 분리하기 위해

Spring Batch는 JSON 데이터를 처리할 때 특정한 JSON 라이브러리만 사용하도록 제한하지 않습니다.

실제 JSON 파싱과 바인딩은 JsonObjectReader가 담당합니다.

```mermaid
flowchart TD
    A["JsonItemReader"] --> B["JsonObjectReader 인터페이스"]

    B --> C["JacksonJsonObjectReader"]
    B --> D["GsonJsonObjectReader"]

    C --> E["Jackson"]
    D --> F["Gson"]

    E --> G["Java 객체"]
    F --> G
```

이러한 구조에서는 Jackson을 사용하는 구현체와 Gson을 사용하는 구현체를 선택할 수 있습니다.

또한 JsonObjectReader 인터페이스를 직접 구현하여 별도의 JSON 처리 전략을 적용하는 것도 가능합니다.

---

### JsonItemReader의 내부 아키텍처

JsonItemReader의 전체적인 구조를 살펴보겠습니다.

```mermaid
flowchart TD
    A["JSON 파일"] --> B["Resource"]

    B --> C["JsonItemReader"]

    C --> D["JsonObjectReader"]

    D --> E{"구현체 선택"}

    E --> F["JacksonJsonObjectReader"]
    E --> G["GsonJsonObjectReader"]

    F --> H["Jackson Streaming Parser"]
    G --> I["Gson Streaming Parser"]

    H --> J["JSON 객체 파싱 및 바인딩"]
    I --> J

    J --> K["Customer 객체"]

    K --> L["Input Chunk"]

    L --> M["ItemProcessor"]

    M --> N["ItemWriter"]
```

이 구조에서 중요한 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| Resource | JSON 파일을 표현 |
| JsonItemReader | JSON 객체를 하나씩 읽어 반환 |
| JsonObjectReader | JSON 파싱 및 바인딩 전략 |
| JacksonJsonObjectReader | Jackson 기반 구현체 |
| GsonJsonObjectReader | Gson 기반 구현체 |
| JsonParser | JSON의 구조를 분석 |
| JsonMapper | JSON 데이터를 Java 객체로 변환 |
| InputStream | JSON 파일의 데이터를 읽는 스트림 |

여기서 JsonParser와 JsonMapper는 Jackson 기반 구현체의 주요 구성 요소입니다.

Gson 기반 구현체는 Gson의 파서와 객체 매핑 기능을 사용하므로 Jackson의 JsonMapper를 사용하지 않습니다.

---

### JsonObjectReader의 개념과 역할

#### JsonObjectReader란?

`JsonObjectReader<T>`는 JSON 리소스에서 객체를 하나씩 읽고 Java 객체로 변환하기 위한 전략 인터페이스입니다.

JsonItemReader는 이 인터페이스를 통해 실제 JSON 처리 구현체를 사용합니다.

대표적인 메서드는 다음과 같습니다.

```java
public interface JsonObjectReader<T> {

    void open(Resource resource) throws Exception;

    T read() throws Exception;

    void close() throws Exception;

    void jumpToItem(int itemIndex) throws Exception;
}
```

위 코드는 주요 메서드를 이해하기 위해 단순화한 형태입니다.

현재 Spring Batch에서는 `open()`, `close()`, `jumpToItem()` 등에 기본 구현이 제공됩니다.

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | JSON 리소스 열기 및 파서 초기화 |
| read() | 다음 JSON 객체를 읽어 Java 객체로 변환 |
| close() | 입력 스트림 및 파서 정리 |
| jumpToItem() | 지정된 Item 위치로 이동 |

여기서 가장 중요한 메서드는 `read()`입니다.

```java
T read() throws Exception;
```

이 메서드는 JSON 객체 하나를 읽어 Java 객체 하나를 반환합니다.

더 이상 읽을 객체가 없으면 `null`을 반환합니다.

#### JsonItemReader와 JsonObjectReader의 관계

JsonItemReader는 외부에서 `read()` 호출을 받습니다.

이후 내부적으로 JsonObjectReader의 `read()`를 호출합니다.

```text
Spring Batch Step
        │
        ▼
JsonItemReader.read()
        │
        ▼
JsonObjectReader.read()
        │
        ▼
JSON 객체 파싱
        │
        ▼
Java 객체 변환
        │
        ▼
JsonItemReader
        │
        ▼
Step에 Item 반환
```

즉, JsonItemReader는 Spring Batch와 JSON 처리 구현체 사이의 연결 역할을 담당합니다.

실제 파싱과 객체 변환은 JsonObjectReader의 구현체가 수행합니다.

---

### JacksonJsonObjectReader

#### 기본 개념

`JacksonJsonObjectReader`는 Jackson 라이브러리를 이용하여 JSON 데이터를 Java 객체로 변환하는 JsonObjectReader 구현체입니다.

Jackson은 Java에서 널리 사용하는 JSON 처리 라이브러리입니다.

Spring Batch 6.x의 JacksonJsonObjectReader는 Jackson 3 기반으로 동작합니다.

주요 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| itemType | JSON을 매핑할 Java 클래스 |
| JsonParser | JSON 스트림 파싱 |
| JsonMapper | JSON 데이터를 객체로 변환 |
| InputStream | JSON 리소스 입력 |

#### JacksonJsonObjectReader의 처리 구조

```mermaid
flowchart TD
    A["customers.json"] --> B["InputStream"]

    B --> C["JsonParser"]

    C --> D["JSON Object 검색"]

    D --> E["JsonMapper"]

    E --> F["Customer.class"]

    F --> G["Customer 객체 반환"]
```

JacksonJsonObjectReader는 JSON 스트림을 순차적으로 읽습니다.

객체 하나를 읽을 때 Jackson의 데이터 바인딩 기능을 이용하여 Java 객체로 변환합니다.

핵심적인 처리 구조를 단순화하면 다음과 같습니다.

```java
Customer customer = jsonMapper.readValue(
        jsonParser,
        Customer.class
);
```

여기서 첫 번째 인자는 JSON Parser입니다.

```java
jsonParser
```

두 번째 인자는 변환할 Java 클래스입니다.

```java
Customer.class
```

JsonMapper는 JsonParser에서 제공하는 JSON 데이터를 읽고 Customer 객체로 변환합니다.

#### 실제 호출 과정

예를 들어 다음 JSON 파일이 있다고 가정하겠습니다.

```json
[
  {
    "name": "user1",
    "year": 1974
  },
  {
    "name": "user2",
    "year": 1975
  }
]
```

첫 번째 read() 호출에서 다음 객체가 생성됩니다.

```java
Customer customer = new Customer();

customer.setName("user1");
customer.setYear(1974);
```

두 번째 read() 호출에서는 다음 객체가 생성됩니다.

```java
Customer customer = new Customer();

customer.setName("user2");
customer.setYear(1975);
```

이처럼 JacksonJsonObjectReader는 JSON 배열의 각 객체를 순차적으로 읽어 하나씩 반환합니다.

---

### GsonJsonObjectReader

#### 기본 개념

`GsonJsonObjectReader`는 Google Gson 라이브러리를 이용하여 JSON 데이터를 Java 객체로 변환하는 구현체입니다.

JacksonJsonObjectReader와 동일한 JsonObjectReader 인터페이스를 구현합니다.

따라서 JsonItemReader 입장에서는 두 구현체의 사용 방식이 거의 동일합니다.

```java
JsonObjectReader<Customer> reader =
        new GsonJsonObjectReader<>(Customer.class);
```

이후 JsonItemReaderBuilder에 등록하여 사용할 수 있습니다.

```java
return new JsonItemReaderBuilder<Customer>()
        .name("customerJsonReader")
        .resource(
                new ClassPathResource("customers.json")
        )
        .jsonObjectReader(
                new GsonJsonObjectReader<>(Customer.class)
        )
        .build();
```

이 방식은 Jackson 대신 Gson을 이용하여 JSON 데이터를 처리합니다.

#### Jackson과 Gson 비교

| 구분 | JacksonJsonObjectReader | GsonJsonObjectReader |
|---|---|---|
| 기반 라이브러리 | Jackson | Gson |
| 객체 변환 | JsonMapper | Gson |
| 스트리밍 처리 | 지원 | 지원 |
| 대상 타입 지정 | Class | Class |
| Spring Batch 연동 | JsonObjectReader | JsonObjectReader |
| 커스텀 매핑 | Jackson 설정 활용 | Gson 설정 활용 |
| 주요 활용 | Spring Boot 기반 서비스 | Gson을 사용하는 시스템 |

두 구현체는 Spring Batch의 관점에서는 동일한 역할을 수행합니다.

하지만 사용하는 JSON 라이브러리의 타입 변환 규칙과 기본 설정이 다를 수 있습니다.

따라서 JSON 파일에 날짜, Enum, 중첩 객체, 알 수 없는 필드 등이 포함되어 있다면 실제 매핑 결과를 확인해야 합니다.

---

### JacksonJsonObjectReader와 GsonJsonObjectReader의 차이

두 구현체는 동일한 인터페이스를 구현하지만 내부 동작 방식에는 차이가 있습니다.

#### JacksonJsonObjectReader

Jackson을 사용하여 JSON을 파싱하고 바인딩합니다.

```text
JSON
 │
 ▼
Jackson JsonParser
 │
 ▼
Jackson JsonMapper
 │
 ▼
Customer 객체
```

#### GsonJsonObjectReader

Gson의 JSON 처리 기능을 사용합니다.

```text
JSON
 │
 ▼
Gson Streaming Parser
 │
 ▼
Gson
 │
 ▼
Customer 객체
```

따라서 JacksonJsonObjectReader의 내부 구조를 설명할 때 등장하는 JsonMapper가 GsonJsonObjectReader에도 동일하게 존재한다고 이해해서는 안 됩니다.

두 구현체는 같은 인터페이스를 따르지만 내부적으로 사용하는 라이브러리는 서로 다릅니다.

---

### JsonItemReader의 전체 실행 흐름

이제 Spring Batch의 Chunk 처리 과정에서 JsonItemReader가 어떤 순서로 실행되는지 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as JsonItemReader
    participant ObjectReader as JacksonJsonObjectReader
    participant Parser as JsonParser
    participant Mapper as JsonMapper

    Step->>Reader: read()

    Reader->>ObjectReader: read()

    ObjectReader->>Parser: 다음 JSON 객체 읽기

    Parser-->>ObjectReader: JSON 데이터

    ObjectReader->>Mapper: readValue(parser, Customer.class)

    Mapper-->>ObjectReader: Customer 객체

    ObjectReader-->>Reader: Customer 객체

    Reader-->>Step: Customer Item
```

처리 과정을 단계별로 살펴보겠습니다.

#### 1. Step에서 ItemReader 호출

Spring Batch의 Chunk 처리 엔진이 Reader를 호출합니다.

```java
Customer customer = jsonItemReader.read();
```

JsonItemReader는 JSON 객체 하나를 반환해야 합니다.

#### 2. JsonObjectReader 호출

JsonItemReader는 내부적으로 설정된 JsonObjectReader의 read()를 호출합니다.

```java
jsonObjectReader.read();
```

이때 실제 구현체가 JacksonJsonObjectReader라면 Jackson 기반 파싱이 수행됩니다.

#### 3. JSON Parser로 데이터 읽기

JacksonJsonObjectReader는 JsonParser를 이용하여 다음 JSON 객체를 읽습니다.

```json
{
  "name": "user1",
  "year": 1974
}
```

이때 JSON 배열 전체를 한 번에 Customer 목록으로 변환하지 않고 다음 객체를 순차적으로 처리합니다.

#### 4. JsonMapper를 이용한 객체 바인딩

JsonMapper는 JSON 데이터를 지정된 Java 타입으로 변환합니다.

```java
Customer.class
```

이렇게 생성된 Customer 객체는 다음과 같습니다.

```text
Customer
    │
    ├── name = "user1"
    └── year = 1974
```

#### 5. JsonItemReader로 객체 반환

JacksonJsonObjectReader는 생성한 Customer 객체를 JsonItemReader에 반환합니다.

JsonItemReader는 이 객체를 하나의 Item으로 반환합니다.

#### 6. Chunk Size만큼 반복

Spring Batch는 Chunk Size를 충족할 때까지 Reader의 read()를 반복 호출합니다.

읽은 객체는 Input Chunk에 추가됩니다.

이후 ItemProcessor와 ItemWriter에서 처리합니다.

---

### JsonItemReaderBuilder

Spring Batch는 JsonItemReader를 간편하게 생성할 수 있도록 `JsonItemReaderBuilder`를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new JsonItemReaderBuilder<Customer>()
        .name("customerJsonReader")
        .resource(
                new ClassPathResource("customers.json")
        )
        .jsonObjectReader(
                new JacksonJsonObjectReader<>(Customer.class)
        )
        .saveState(true)
        .build();
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| name() | Reader 이름 지정 |
| resource() | JSON 파일 지정 |
| jsonObjectReader() | JSON 파싱 및 바인딩 구현체 지정 |
| saveState() | Reader 상태 저장 여부 |
| strict() | 입력 리소스 존재 여부 검증 |
| currentItemCount() | 시작할 Item 위치 설정 |
| maxItemCount() | 읽을 최대 Item 수 설정 |
| build() | JsonItemReader 생성 |

특히 중요한 설정은 `resource()`와 `jsonObjectReader()`입니다.

resource()는 어떤 JSON 파일을 읽을 것인지 결정합니다.

jsonObjectReader()는 JSON 데이터를 어떤 방식으로 분석하고 Java 객체로 변환할지 결정합니다.

---

### JsonItemReaderBuilder의 주요 설정

#### name()

```java
.name("customerJsonReader")
```

Reader의 이름을 지정합니다.

이 이름은 ExecutionContext에서 상태 정보를 구분하는 키를 생성할 때 사용됩니다.

재시작 가능한 배치에서는 여러 Reader의 상태가 충돌하지 않도록 고유한 이름을 지정하는 것이 좋습니다.

#### resource()

```java
.resource(
        new ClassPathResource("customers.json")
)
```

JSON 파일의 위치를 지정합니다.

Spring Resource 인터페이스를 사용하므로 FileSystemResource 등 다른 구현체도 사용할 수 있습니다.

운영 환경에서 외부 시스템이 전달한 파일을 처리한다면 다음과 같이 설정할 수 있습니다.

```java
.resource(
        new FileSystemResource(
                "/data/batch/customers.json"
        )
)
```

#### jsonObjectReader()

```java
.jsonObjectReader(
        new JacksonJsonObjectReader<>(Customer.class)
)
```

JSON 데이터를 처리할 JsonObjectReader 구현체를 지정합니다.

여기서는 JacksonJsonObjectReader를 사용했습니다.

Gson을 사용하려면 다음과 같이 변경할 수 있습니다.

```java
.jsonObjectReader(
        new GsonJsonObjectReader<>(Customer.class)
)
```

#### saveState()

```java
.saveState(true)
```

Reader가 현재 읽기 상태를 ExecutionContext에 저장하도록 설정합니다.

재시작 가능한 배치에서는 상태 저장이 중요합니다.

다만 입력 JSON 파일의 내용이나 객체 순서가 변경되었다면 이전 처리 위치를 그대로 사용하는 것이 안전하지 않을 수 있습니다.

#### strict()

```java
.strict(true)
```

입력 파일이 존재하지 않는 경우 예외를 발생시킬지 결정합니다.

기본값은 true입니다.

여기서 strict는 **JSON 문법을 엄격하게 검증하는 옵션이 아닙니다.**

입력 리소스의 존재 여부를 확인하는 정책입니다.

따라서 strict(false)를 설정하더라도 잘못된 JSON 문법이 정상적으로 처리되는 것은 아닙니다.

---

### 예제: JsonItemReader로 JSON 파일을 Customer 객체로 변환하기

이번에는 JsonItemReader를 이용하여 실제 JSON 파일을 읽고 Customer 객체로 변환하는 예제를 살펴보겠습니다.

Spring Batch 6.x와 Spring Boot 4.x 환경을 기준으로 작성합니다.

#### 요구사항

다음과 같은 작업을 구현하겠습니다.

1. customers.json 파일에 고객 데이터 3건을 작성합니다.
2. JsonItemReader를 이용하여 JSON 파일을 읽습니다.
3. JacksonJsonObjectReader를 이용하여 Customer 객체로 변환합니다.
4. Chunk Size를 3으로 설정합니다.
5. ItemWriter에서 Customer 객체를 출력합니다.

#### 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── Customer.java
     │       └── CustomerBatchConfig.java
     │
     └── resources
         ├── application.properties
         └── customers.json
```

---

### 1. 의존성 설정

기존 Spring Boot 4.x 프로젝트에서 Gradle을 사용한다고 가정하겠습니다.

JSON 처리를 위해 Spring Batch와 Jackson 관련 의존성을 구성합니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-batch-jdbc'

    implementation 'org.springframework.boot:spring-boot-starter-json'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch 및 JDBC 기반 JobRepository |
| spring-boot-starter-json | Jackson 기반 JSON 처리 |
| h2 | 예제용 배치 메타데이터 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 구성 |

Spring Batch 6.x에서는 Jackson 3을 사용합니다.

Jackson 3에서는 JSON 바인딩 관련 주요 패키지가 기존 `com.fasterxml.jackson` 계열에서 `tools.jackson` 계열로 변경되었습니다.

따라서 Jackson의 매퍼를 직접 사용하는 코드는 버전별 패키지 차이를 확인해야 합니다.

다만 이번 예제처럼 다음 생성자를 사용하는 경우에는 직접 JsonMapper를 생성하지 않아도 됩니다.

```java
new JacksonJsonObjectReader<>(Customer.class)
```

---

### 2. JSON 파일 생성

`src/main/resources/customers.json` 파일을 생성합니다.

```json
[
  {
    "name": "user1",
    "year": 1974
  },
  {
    "name": "user2",
    "year": 1975
  },
  {
    "name": "user3",
    "year": 1976
  }
]
```

JSON 배열에는 세 개의 객체가 포함되어 있습니다.

각 객체는 다음 두 가지 속성을 가지고 있습니다.

| 속성 | 타입 |
|---|---|
| name | String |
| year | int |

JsonItemReader는 각 JSON 객체를 하나씩 읽어 Customer 객체로 변환합니다.

---

### 3. Customer 클래스 생성

JSON 데이터를 매핑할 Customer 클래스를 작성합니다.

```java
package com.example.batch;

public class Customer {

    private String name;

    private int year;

    public Customer() {
    }

    public Customer(String name, int year) {
        this.name = name;
        this.year = year;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public int getYear() {
        return year;
    }

    public void setYear(int year) {
        this.year = year;
    }

    @Override
    public String toString() {
        return "Customer{" +
                "name='" + name + '\'' +
                ", year=" + year +
                '}';
    }
}
```

Customer 클래스에는 name과 year 필드가 존재합니다.

JSON의 속성명과 Java 객체의 필드명이 일치하도록 구성했습니다.

따라서 Jackson이 기본적인 객체 매핑 기능을 통해 값을 설정할 수 있습니다.

---

### 4. JsonItemReader Bean 생성

이제 JsonItemReader를 생성하겠습니다.

```java
@Bean
@StepScope
public JsonItemReader<Customer> customerJsonReader() {

    return new JsonItemReaderBuilder<Customer>()
            .name("customerJsonReader")
            .resource(
                    new ClassPathResource("customers.json")
            )
            .jsonObjectReader(
                    new JacksonJsonObjectReader<>(Customer.class)
            )
            .saveState(true)
            .build();
}
```

각 설정의 역할을 살펴보겠습니다.

먼저 Reader의 이름을 지정합니다.

```java
.name("customerJsonReader")
```

다음으로 JSON 파일을 지정합니다.

```java
.resource(
        new ClassPathResource("customers.json")
)
```

그리고 JSON 파싱 및 객체 바인딩을 담당할 구현체를 지정합니다.

```java
.jsonObjectReader(
        new JacksonJsonObjectReader<>(Customer.class)
)
```

여기서 `Customer.class`는 JSON 데이터를 매핑할 Java 타입입니다.

즉, JacksonJsonObjectReader는 다음 JSON 데이터를 다음 객체로 변환합니다.

```json
{
  "name": "user1",
  "year": 1974
}
```

```java
Customer customer = new Customer(
        "user1",
        1974
);
```

마지막으로 `build()`를 호출하여 JsonItemReader를 생성합니다.

```java
.build();
```

---

### 5. Job과 Step 구성

이번에는 JSON 파일을 읽고 Chunk 단위로 데이터를 출력하는 Job을 구성하겠습니다.

```java
package com.example.batch;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.json.JsonItemReader;
import org.springframework.batch.infrastructure.item.json.JacksonJsonObjectReader;

import org.springframework.batch.infrastructure.item.json.builder.JsonItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.io.ClassPathResource;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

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
            JsonItemReader<Customer> customerJsonReader,
            ItemWriter<Customer> customerJsonWriter
    ) {

        return new StepBuilder(
                "customerJsonStep",
                jobRepository
        )
                .<Customer, Customer>chunk(3)
                .transactionManager(transactionManager)
                .reader(customerJsonReader)
                .writer(customerJsonWriter)
                .build();
    }

    @Bean
    @StepScope
    public JsonItemReader<Customer> customerJsonReader() {

        return new JsonItemReaderBuilder<Customer>()
                .name("customerJsonReader")
                .resource(
                        new ClassPathResource(
                                "customers.json"
                        )
                )
                .jsonObjectReader(
                        new JacksonJsonObjectReader<>(
                                Customer.class
                        )
                )
                .saveState(true)
                .build();
    }

    @Bean
    public ItemWriter<Customer> customerJsonWriter() {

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

위 예제에서는 JobRepository와 PlatformTransactionManager가 구성된 Spring Batch 환경을 전제로 합니다.

ItemWriter에서는 데이터베이스에 저장하지 않고 로그를 통해 결과를 확인하도록 구성했습니다.

실제 운영 환경에서는 JdbcBatchItemWriter 등 저장 목적에 적합한 Writer를 사용해야 합니다.

---

### 6. Spring Boot 설정

예제에서 H2를 이용해 JDBC 기반 배치 메타데이터 저장소를 구성한다면 다음과 같은 설정을 사용할 수 있습니다.

`application.properties`

```properties
spring.application.name=spring-batch-json

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.batch.jdbc.initialize-schema=always

spring.batch.job.enabled=true
```

Spring Batch의 JobRepository는 Job과 Step의 실행 상태를 관리합니다.

이 예제에서는 H2를 사용하지만 실제 운영 환경에서는 영속적인 데이터베이스를 사용하는 것이 일반적입니다.

Spring Boot 실행 클래스는 다음과 같습니다.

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

Gradle 프로젝트에서는 다음 명령으로 실행할 수 있습니다.

```bash
./gradlew bootRun
```

명령을 실행하면 애플리케이션이 시작되고 Spring Batch Job이 실행됩니다.

단, Spring Batch를 직접 구성하는 설정이나 다른 Job이 존재하는 경우에는 자동 실행 설정을 별도로 확인해야 합니다.

---

### 7. JsonItemReader 실행 결과

현재 JSON 파일에는 세 개의 Customer 객체가 존재합니다.

Chunk Size는 3입니다.

따라서 세 개의 객체가 하나의 Chunk에 포함됩니다.

#### 첫 번째 read()

JsonItemReader는 JSON 배열의 첫 번째 객체를 읽습니다.

```json
{
  "name": "user1",
  "year": 1974
}
```

JacksonJsonObjectReader는 이 데이터를 Customer 객체로 변환합니다.

```text
Customer {
    name = "user1"
    year = 1974
}
```

#### 두 번째 read()

두 번째 JSON 객체를 읽습니다.

```json
{
  "name": "user2",
  "year": 1975
}
```

변환 결과는 다음과 같습니다.

```text
Customer {
    name = "user2"
    year = 1975
}
```

#### 세 번째 read()

세 번째 JSON 객체를 읽습니다.

```json
{
  "name": "user3",
  "year": 1976
}
```

변환 결과는 다음과 같습니다.

```text
Customer {
    name = "user3"
    year = 1976
}
```

이렇게 세 개의 Customer 객체가 생성됩니다.

Chunk Size가 3이므로 세 개의 객체가 하나의 Chunk로 구성됩니다.

#### ItemWriter 호출

ItemWriter는 다음과 같은 데이터를 전달받습니다.

```text
Chunk<Customer>

[0] Customer{name='user1', year=1974}

[1] Customer{name='user2', year=1975}

[2] Customer{name='user3', year=1976}
```

최종 출력 결과는 다음과 같습니다.

```text
WRITE CHUNK SIZE: 3

WRITE: Customer{name='user1', year=1974}
WRITE: Customer{name='user2', year=1975}
WRITE: Customer{name='user3', year=1976}
```

이후 JsonItemReader는 입력 종료 여부를 확인합니다.

더 이상 읽을 객체가 없으면 `null`을 반환하고 Step이 완료됩니다.

#### 처리 결과

| Chunk | 읽은 JSON 객체 | Writer 호출 | 처리 건수 |
|---|---|---|---:|
| Chunk 1 | user1, user2, user3 | 1회 | 3 |
| 입력 종료 확인 | EOF | 실제 데이터 쓰기 없음 | 0 |
| 합계 | 3개 객체 | 1회 | 3 |

여기서 중요한 점은 JSON 배열의 요소 하나가 ItemReader에서 반환하는 하나의 Item이 된다는 것입니다.

따라서 Chunk Size는 JSON 파일의 줄 수가 아니라 Java 객체의 개수를 기준으로 적용됩니다.

---

### GsonJsonObjectReader로 변경하기

앞에서는 JacksonJsonObjectReader를 사용했습니다.

하지만 GsonJsonObjectReader로 변경하더라도 Spring Batch의 전체 처리 구조는 동일합니다.

먼저 Gson 의존성을 추가합니다.

```gradle
dependencies {
    implementation 'com.google.code.gson:gson'
}
```

이후 Reader 설정을 변경합니다.

```java
@Bean
@StepScope
public JsonItemReader<Customer> customerJsonReader() {

    return new JsonItemReaderBuilder<Customer>()
            .name("customerJsonReader")
            .resource(
                    new ClassPathResource("customers.json")
            )
            .jsonObjectReader(
                    new GsonJsonObjectReader<>(Customer.class)
            )
            .saveState(true)
            .build();
}
```

변경된 부분은 다음과 같습니다.

#### Jackson 방식

```java
.jsonObjectReader(
        new JacksonJsonObjectReader<>(Customer.class)
)
```

#### Gson 방식

```java
.jsonObjectReader(
        new GsonJsonObjectReader<>(Customer.class)
)
```

이렇게 JsonObjectReader 구현체만 변경하면 JSON 파싱에 사용하는 라이브러리를 교체할 수 있습니다.

단, Jackson과 Gson은 기본적인 타입 변환 및 누락된 필드 처리 규칙 등이 다를 수 있습니다.

따라서 실제 서비스에서는 동일한 JSON 데이터를 두 구현체가 동일하게 해석하는지 테스트하는 것이 좋습니다.

---

### JsonItemReader의 재시작 처리

JsonItemReader는 ItemStream을 구현하여 실행 상태를 관리합니다.

따라서 Spring Batch의 ExecutionContext를 통해 현재 읽기 위치를 저장할 수 있습니다.

예를 들어 JSON 배열에 10개의 객체가 있다고 가정하겠습니다.

```text
JSON Array

Customer 1
Customer 2
Customer 3
...
Customer 10
```

Chunk Size는 3입니다.

첫 번째 Chunk에는 Customer 1부터 Customer 3까지 포함됩니다.

두 번째 Chunk에는 Customer 4부터 Customer 6까지 포함됩니다.

```text
Chunk 1
Customer 1 ~ 3
COMMIT

Chunk 2
Customer 4 ~ 6
COMMIT
```

이후 세 번째 Chunk 처리 도중 예외가 발생했다고 가정하겠습니다.

```text
Chunk 3
Customer 7 ~ 9
ERROR
```

정상적으로 체크포인트가 저장되었다면 재시작 시 마지막으로 커밋된 위치를 기준으로 처리를 이어갈 수 있습니다.

```text
ExecutionContext

현재 처리 위치: 6
        │
        ▼
Job 재시작
        │
        ▼
Customer 7부터 재처리
```

단, JsonItemReader는 JSON 파일의 객체 순서와 개수를 기준으로 읽기 위치를 관리합니다.

따라서 재시작 전에 JSON 파일의 내용이 변경되었다면 이전에 저장한 읽기 위치가 올바르지 않을 수 있습니다.

또한 재시작 시 JsonObjectReader의 `jumpToItem()`을 통해 이전 위치까지 이동하는 과정이 필요할 수 있습니다.

구현체에 따라 이전 객체들을 다시 읽으면서 이동할 수 있으므로 큰 JSON 파일에서는 재시작 비용을 고려해야 합니다.

---

### JsonItemReader와 JSON Lines의 차이

JsonItemReader를 사용할 때 반드시 구분해야 할 데이터 형식이 있습니다.

바로 일반적인 JSON 배열과 JSON Lines입니다.

#### 일반적인 JSON 배열

JsonItemReader는 기본적으로 다음과 같은 JSON 배열 형식을 처리합니다.

```json
[
  {
    "name": "user1",
    "year": 1974
  },
  {
    "name": "user2",
    "year": 1975
  }
]
```

최상위 요소가 배열이며, 배열 내부에 여러 객체가 존재합니다.

#### JSON Lines

JSON Lines는 각 줄에 독립적인 JSON 객체를 기록하는 형식입니다.

```jsonl
{"name":"user1","year":1974}
{"name":"user2","year":1975}
{"name":"user3","year":1976}
```

이 형식은 일반적인 JSON 배열과 다릅니다.

최상위 배열을 사용하지 않고 각 줄을 독립적인 JSON 데이터로 표현합니다.

따라서 기본적인 JsonItemReader에서 사용하는 입력 형식과 동일하게 취급해서는 안 됩니다.

Spring Batch 6.1에서는 JSON Lines 처리를 위한 `JsonLineMapper`의 기능이 개선되었습니다.

JsonLineMapper는 JSON 문자열 한 줄을 Java 객체로 변환하는 역할을 담당합니다.

따라서 JSON Lines 파일은 FlatFileItemReader와 JsonLineMapper를 조합하여 처리할 수 있습니다.

#### 두 형식 비교

| 구분 | JSON 배열 | JSON Lines |
|---|---|---|
| 최상위 구조 | 배열 | 각 줄이 독립적인 JSON |
| 대표 확장자 | .json | .jsonl |
| Reader | JsonItemReader | FlatFileItemReader + JsonLineMapper |
| 데이터 단위 | 배열의 객체 | 한 줄의 JSON 객체 |
| 줄바꿈 기준 | 의미 없음 | 레코드 구분에 사용 |
| 주요 활용 | 일반 JSON 파일 | 로그, 이벤트, 데이터 파이프라인 |

이러한 차이를 이해해야 입력 파일의 구조에 적합한 Reader를 선택할 수 있습니다.

---

### JsonItemReader와 다른 파일 기반 Reader 비교

지금까지 살펴본 파일 기반 Reader를 비교하면 다음과 같습니다.

| 구분 | FlatFileItemReader | StaxEventItemReader | JsonItemReader |
|---|---|---|---|
| 파일 형식 | CSV, TXT | XML | JSON |
| 처리 단위 | 논리적 레코드 | XML Fragment | JSON 객체 |
| 파싱 전략 | LineTokenizer | StAX | JsonObjectReader |
| 객체 변환 | FieldSetMapper | Unmarshaller | Jackson 또는 Gson |
| 입력 리소스 | Resource | Resource | Resource |
| Chunk 처리 | 지원 | 지원 | 지원 |
| 상태 저장 | 지원 | 지원 | 지원 |
| 재시작 | 지원 | 지원 | 지원 |

세 Reader는 데이터 형식과 내부 파싱 방식에 차이가 있습니다.

하지만 최종적으로는 Java 객체를 하나씩 반환한다는 공통점을 가집니다.

```mermaid
flowchart TD
    A["파일 데이터"] --> B{"파일 형식"}

    B --> C["CSV / TXT"]
    B --> D["XML"]
    B --> E["JSON"]

    C --> F["FlatFileItemReader"]
    D --> G["StaxEventItemReader"]
    E --> H["JsonItemReader"]

    F --> I["Java 객체"]
    G --> I
    H --> I

    I --> J["Input Chunk"]

    J --> K["ItemProcessor"]

    K --> L["ItemWriter"]
```

이러한 구조는 Spring Batch가 데이터 형식과 비즈니스 처리 로직을 분리할 수 있도록 설계되었다는 것을 보여줍니다.

---

### 실무에서의 활용

JsonItemReader를 실무에 적용할 때는 단순히 JSON 데이터를 읽는 기능뿐 아니라 파일의 크기, 입력 형식, 데이터 정합성, 예외 처리, 재시작 가능성 등을 함께 고려해야 합니다.

#### 1. JSON 배열의 구조를 명확하게 정의

외부 시스템에서 전달하는 JSON 파일은 반드시 입력 구조를 명확하게 정의해야 합니다.

예를 들어 다음과 같은 구조를 기대한다고 가정하겠습니다.

```json
[
  {
    "name": "user1",
    "year": 1974
  }
]
```

하지만 실제로 다음과 같은 데이터가 전달될 수 있습니다.

```json
{
  "customers": [
    {
      "name": "user1",
      "year": 1974
    }
  ]
}
```

두 JSON은 구조가 다릅니다.

첫 번째는 최상위 요소가 배열입니다.

두 번째는 최상위 요소가 객체이며, 내부에 customers 배열이 존재합니다.

기본적인 JsonItemReader는 최상위 JSON 배열을 전제로 하므로 입력 구조가 다른 경우 별도의 변환 과정이나 JsonObjectReader 구현이 필요할 수 있습니다.

따라서 파일을 처리하기 전에 JSON의 최상위 구조를 명확하게 정의해야 합니다.

#### 2. JSON 파싱 오류와 비즈니스 오류 구분

JSON 처리 과정에서는 여러 유형의 오류가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

| 오류 | 발생 원인 |
|---|---|
| JSON 문법 오류 | 쉼표, 괄호, 따옴표 등의 문법 오류 |
| 타입 변환 오류 | 문자열을 숫자로 변환할 수 없음 |
| 필수 필드 누락 | 필요한 속성이 존재하지 않음 |
| 알 수 없는 필드 | 예상하지 않은 속성이 추가됨 |
| 비즈니스 오류 | 값은 정상적으로 변환되었지만 업무 규칙 위반 |

예를 들어 다음 JSON은 문법적으로 잘못된 데이터입니다.

```json
{
  "name": "user1",
  "year": 1974,
}
```

마지막 속성 뒤에 불필요한 쉼표가 존재합니다.

반면 다음 JSON은 문법적으로 올바르지만 타입 변환 과정에서 오류가 발생할 수 있습니다.

```json
{
  "name": "user1",
  "year": "INVALID"
}
```

year가 정수 타입으로 정의되어 있다면 문자열을 정수로 변환하는 과정에서 문제가 발생할 수 있습니다.

따라서 JSON 문법 오류와 객체 바인딩 오류를 구분해야 합니다.

#### 3. strict(false)를 JSON 문법 검증 해제로 이해하지 않기

JsonItemReaderBuilder는 strict 설정을 제공합니다.

```java
.strict(false)
```

하지만 이 설정은 JSON 문법 검증을 비활성화하는 옵션이 아닙니다.

입력 파일 리소스의 존재 여부를 검사하는 정책입니다.

따라서 strict(false)를 설정하더라도 잘못된 JSON 문법이나 타입 변환 오류가 자동으로 무시되지는 않습니다.

이러한 차이를 이해하지 못하면 의도하지 않은 예외 처리 정책을 적용할 수 있습니다.

#### 4. JSON 파일의 인코딩 관리

JSON 파일을 처리할 때는 문자 인코딩을 고려해야 합니다.

일반적으로 UTF-8을 사용하는 것이 적절합니다.

특히 한글이나 특수 문자가 포함된 JSON 파일은 인코딩이 잘못되면 정상적으로 해석되지 않을 수 있습니다.

따라서 외부 시스템과 파일을 교환한다면 인코딩 규칙을 명확하게 정의하는 것이 좋습니다.

#### 5. Jackson의 기본 타입 변환 정책 검증

Jackson은 JSON 데이터를 Java 객체로 변환할 때 다양한 타입 변환 기능을 제공합니다.

하지만 기본 설정이 모든 업무 요구사항에 적합하다고 보장할 수는 없습니다.

예를 들어 year가 int 타입인 경우 다음 데이터는 문제가 될 수 있습니다.

```json
{
  "name": "user1",
  "year": null
}
```

기본 매퍼 설정에 따라 null이 원시 타입의 기본값으로 처리될 수 있습니다.

이러한 상황이 허용되지 않는다면 Jackson의 역직렬화 정책을 명시적으로 설정하거나 ItemProcessor에서 검증해야 합니다.

특히 금액, 수량, 거래 상태 등 정합성이 중요한 데이터는 기본값 처리로 인해 잘못된 값이 저장되지 않도록 주의해야 합니다.

#### 6. JSON 필드명과 Java 객체 필드명 관리

JSON의 필드명과 Java 객체의 필드명이 다를 수 있습니다.

예를 들어 다음 JSON을 생각해 보겠습니다.

```json
{
  "customer_name": "user1",
  "join_year": 1974
}
```

하지만 Java 클래스는 다음과 같이 정의되어 있을 수 있습니다.

```java
private String customerName;

private int joinYear;
```

이 경우 Jackson의 필드명 매핑 규칙을 적용해야 합니다.

예를 들어 다음과 같이 어노테이션을 사용할 수 있습니다.

```java
@JsonProperty("customer_name")
private String customerName;

@JsonProperty("join_year")
private int joinYear;
```

JSON의 구조와 Java 객체의 구조가 다르다면 이러한 매핑 규칙을 명확하게 정의해야 합니다.

#### 7. 대용량 JSON 파일의 메모리 사용량 관리

JsonItemReader는 JSON 객체를 순차적으로 읽을 수 있습니다.

하지만 메모리 사용량은 Reader뿐 아니라 전체 Chunk 처리 구조에 영향을 받습니다.

예를 들어 다음과 같은 상황을 고려해야 합니다.

- JSON 객체 하나의 크기
- Chunk Size
- ItemProcessor에서 생성하는 객체
- ItemWriter가 내부적으로 누적하는 데이터
- JSON 파싱 과정에서 발생하는 임시 객체

따라서 대용량 JSON 파일을 처리할 때는 Reader만 분석하는 것이 아니라 전체 처리 과정의 메모리 사용량을 확인해야 합니다.

#### 8. Chunk Size와 JSON 객체 크기를 함께 고려

Chunk Size가 100이라고 해서 항상 동일한 메모리 사용량이 발생하는 것은 아닙니다.

JSON 객체 하나가 매우 크다면 100개의 객체를 Chunk로 구성하는 것만으로도 많은 메모리를 사용할 수 있습니다.

반면 각 객체가 작다면 더 큰 Chunk Size를 사용할 수도 있습니다.

따라서 Chunk Size는 단순히 레코드 개수만으로 결정하기보다 객체 크기와 Writer의 처리 성능을 함께 고려해야 합니다.

#### 9. 재시작 시 동일한 JSON 파일을 읽도록 보장

JsonItemReader는 ExecutionContext를 통해 현재 읽기 위치를 저장할 수 있습니다.

하지만 JSON 배열의 객체 순서가 변경되면 문제가 발생할 수 있습니다.

예를 들어 이전 실행에서 다섯 번째 객체까지 처리했다고 가정하겠습니다.

재시작 전에 JSON 배열의 앞부분에 새로운 객체가 추가되면 기존에 저장한 읽기 위치가 더 이상 동일한 데이터를 가리키지 않을 수 있습니다.

따라서 재시작 가능한 배치에서는 입력 파일이 변경되지 않도록 관리하는 것이 중요합니다.

파일 체크섬을 이용하여 동일한 파일인지 검증하는 방법을 고려할 수 있습니다.

#### 10. JSON 파일의 중복 처리 방지

외부 시스템에서 동일한 JSON 파일이 여러 번 전달될 수 있습니다.

이 경우 파일을 중복 처리하면 동일한 데이터가 여러 번 저장될 가능성이 있습니다.

따라서 파일 단위 중복 실행 방지와 객체 단위 멱등성을 함께 고려해야 합니다.

예를 들어 다음 정보를 관리할 수 있습니다.

| 항목 | 목적 |
|---|---|
| 파일명 | 처리 대상 식별 |
| 체크섬 | 파일 중복 여부 확인 |
| 수신 시각 | 외부 파일 수신 이력 |
| 처리 상태 | 배치 처리 상태 관리 |
| JobExecution ID | 실행 이력 추적 |
| 처리 건수 | 데이터 정합성 검증 |

또한 Customer ID나 거래 ID와 같은 업무 식별자를 기준으로 중복 저장을 방지할 수 있습니다.

#### 11. JSON 파싱 오류에 무조건 Retry를 적용하지 않기

JSON 문법 오류는 동일한 파일을 다시 읽어도 해결되지 않는 경우가 많습니다.

예를 들어 다음 데이터는 문법적으로 잘못되었습니다.

```json
[
  {
    "name": "user1",
    "year": 1974
  },
  {
    "name": "user2",
    "year": 1975
```

배열과 객체의 종료 괄호가 누락되어 있습니다.

이러한 오류는 동일한 데이터를 반복해서 읽더라도 해결되지 않습니다.

따라서 JSON 문법 오류에는 무조건적인 Retry보다 파일 검증과 오류 이력 관리가 적절할 수 있습니다.

반면 외부 저장소에서 JSON 파일을 가져오는 과정에서 일시적인 네트워크 오류가 발생했다면 재시도를 고려할 수 있습니다.

#### 12. JSON 데이터를 읽는 Reader와 비즈니스 처리 로직 분리

JsonItemReader는 JSON 데이터를 Java 객체로 변환하는 역할에 집중하는 것이 좋습니다.

예를 들어 JSON 파일에 거래 데이터가 포함되어 있다고 가정하겠습니다.

Reader는 JSON 데이터를 거래 객체로 변환합니다.

Processor는 거래 상태를 검증하고 필요한 금액을 계산합니다.

Writer는 최종 데이터를 저장합니다.

```mermaid
flowchart TD
    A["거래 JSON 파일"] --> B["JsonItemReader"]

    B --> C["Transaction 객체"]

    C --> D["ItemProcessor"]

    D --> E["비즈니스 검증"]
    E --> F["금액 및 상태 계산"]

    F --> G["ItemWriter"]

    G --> H["Database"]
```

이러한 구조에서는 JSON 파일의 형식이 변경되더라도 비즈니스 로직에 미치는 영향을 줄일 수 있습니다.

또한 Reader와 Processor를 각각 독립적으로 테스트하기 쉬워집니다.

---

### JsonItemReader의 전체 구조 정리

지금까지 살펴본 JsonItemReader의 전체 처리 구조를 다시 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["customers.json"] --> B["Resource"]

    B --> C["JsonItemReader"]

    C --> D["JsonObjectReader"]

    D --> E{"구현체 선택"}

    E --> F["JacksonJsonObjectReader"]
    E --> G["GsonJsonObjectReader"]

    F --> H["Jackson JsonParser"]
    G --> I["Gson Streaming Parser"]

    H --> J["JSON 데이터 바인딩"]
    I --> J

    J --> K["Customer 객체"]

    K --> L["Input Chunk"]

    L --> M["ItemProcessor"]

    M --> N["Output Chunk"]

    N --> O["ItemWriter"]

    O --> P["Database / File"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JsonItemReader | JSON 객체를 하나씩 읽어 반환 |
| Resource | JSON 파일 지정 |
| JsonObjectReader | JSON 파싱 및 바인딩 전략 |
| JacksonJsonObjectReader | Jackson 기반 JSON 처리 |
| GsonJsonObjectReader | Gson 기반 JSON 처리 |
| JsonParser | JSON 스트림 분석 |
| JsonMapper | JSON 데이터를 Java 객체로 변환 |
| Customer | 최종 변환된 Java 객체 |
| ItemProcessor | 비즈니스 로직 처리 |
| ItemWriter | 결과 데이터 저장 |

가장 중요한 점은 JsonItemReader가 JSON을 직접 파싱하는 것이 아니라 JsonObjectReader 구현체에 그 역할을 위임한다는 것입니다.

이렇게 생성한 Java 객체는 Spring Batch의 Chunk 처리 과정에 전달됩니다.

---

### 정리

Spring Batch의 `JsonItemReader`는 JSON 파일을 읽고 Java 객체로 변환하는 ItemReader 구현체입니다.

일반적으로 JSON 배열 형식의 파일을 입력으로 사용하며, 배열에 포함된 각각의 JSON 객체를 하나의 Item으로 반환합니다.

JsonItemReader는 실제 JSON의 파싱과 바인딩 작업을 `JsonObjectReader`에 위임합니다.

Spring Batch는 JacksonJsonObjectReader와 GsonJsonObjectReader라는 두 가지 대표적인 구현체를 제공합니다.

JacksonJsonObjectReader는 Jackson 라이브러리를 사용하여 JSON 데이터를 파싱하고 Java 객체로 변환합니다.

GsonJsonObjectReader는 Gson 라이브러리를 이용하여 동일한 역할을 수행합니다.

두 구현체는 모두 JsonObjectReader 인터페이스를 구현하므로 JsonItemReader에서 동일한 방식으로 사용할 수 있습니다.

또한 JsonItemReaderBuilder를 사용하면 Reader의 이름, JSON 파일, JsonObjectReader 구현체, 상태 저장 정책 등을 간단하게 설정할 수 있습니다.

실제 배치 실행에서는 JsonItemReader의 read()가 호출될 때마다 JsonObjectReader가 JSON 객체 하나를 읽어 Java 객체로 변환합니다.

이렇게 반환된 객체는 Chunk에 저장되고, Chunk Size에 도달하면 ItemProcessor와 ItemWriter에서 처리됩니다.

JsonItemReader는 ItemStream을 구현하므로 ExecutionContext에 읽기 상태를 저장하여 배치 재시작에도 활용할 수 있습니다.

다만 재시작 전에 JSON 파일의 내용이나 객체 순서가 변경되면 이전 읽기 위치가 올바르지 않을 수 있으므로 입력 파일의 불변성을 관리해야 합니다.

실무에서는 JSON 배열과 JSON Lines의 차이, 타입 변환 정책, 파일 인코딩, 예외 처리, 객체 크기, Chunk Size, 중복 처리 방지 등을 함께 고려해야 합니다.

특히 중요한 것은 **JSON 파일을 읽는 책임과 JSON 데이터를 Java 객체로 변환하는 책임을 분리한다는 점**입니다.

이러한 구조를 이해하면 Jackson과 Gson뿐 아니라 필요한 JSON 처리 전략을 직접 구현하여 Spring Batch에 연결할 수도 있습니다.

#### 한 줄 요약

**JsonItemReader는 JSON 배열에서 객체를 하나씩 읽고, JsonObjectReader의 구현체인 JacksonJsonObjectReader 또는 GsonJsonObjectReader에 파싱과 바인딩을 위임하여 Java 객체로 변환한 뒤 Spring Batch의 Chunk 처리 과정에 전달하는 JSON 전용 ItemReader입니다.**

## DB - Cursor & Paging 이해

### Spring Batch Cursor Based와 Paging Based의 개념 및 대용량 데이터 처리 방식 비교

Spring Batch는 대용량 데이터를 안정적이고 효율적으로 처리하기 위한 배치 프레임워크입니다.

일반적인 웹 애플리케이션은 사용자의 요청에 빠르게 응답하는 것이 중요한 반면, 배치 애플리케이션은 많은 양의 데이터를 정해진 시간 안에 안정적으로 처리하는 것이 중요합니다.

예를 들어 다음과 같은 작업이 있습니다.

- 수백만 건의 주문 데이터를 조회하여 매출 통계를 생성하는 작업
- 전날 발생한 결제 내역을 조회하여 정산 데이터를 생성하는 작업
- 일정 기간 동안 사용하지 않은 계정의 상태를 변경하는 작업
- 고객 데이터를 조회하여 대량의 알림을 발송하는 작업
- 데이터베이스에 저장된 데이터를 외부 시스템으로 전송하는 작업

이러한 작업에서는 데이터베이스에 저장된 데이터를 어떤 방식으로 읽어올 것인지가 중요합니다.

단순히 다음과 같은 코드를 실행한다고 가정하겠습니다.

```java
List<Customer> customers = jdbcTemplate.query(
        "SELECT * FROM customers",
        customerRowMapper
);
```

이 방식은 조회 결과를 List에 담아 반환합니다.

조회 결과가 수십 건이나 수백 건이라면 큰 문제가 없을 수 있습니다.

하지만 조회 결과가 수백만 건이라면 많은 Java 객체가 메모리에 생성될 수 있습니다.

이로 인해 Heap 사용량 증가, GC 부하, 응답 지연, OutOfMemoryError 등의 문제가 발생할 수 있습니다.

따라서 대용량 배치에서는 모든 데이터를 한 번에 읽어 메모리에 보관하기보다, **데이터를 순차적으로 읽거나 일정한 크기로 나누어 조회하는 방식**을 사용합니다.

Spring Batch는 이러한 요구사항을 처리하기 위해 대표적으로 두 가지 데이터 접근 방식을 제공합니다.

1. **Cursor Based**: 하나의 ResultSet에서 커서를 이동하며 데이터를 읽는 방식
2. **Paging Based**: 데이터를 일정한 크기로 나누어 여러 번 조회하는 방식

두 방식은 모두 대용량 데이터 처리를 위한 전략이지만, 데이터 조회 구조와 메모리 사용 방식, DB Connection 유지 시간, 재시작 특성 등이 다릅니다.

이번에는 Cursor와 Paging의 기본 개념부터 내부 동작 원리, Fetch Size와 Page Size의 차이, Spring Batch에서 제공하는 구현체, 실제 사용 시 주의사항까지 자세히 살펴보겠습니다.

---

### 개념

#### 데이터베이스 기반 ItemReader란?

Spring Batch에서 `ItemReader`는 데이터를 읽어 하나의 Item을 반환하는 인터페이스입니다.

기본적인 구조는 다음과 같습니다.

```java
public interface ItemReader<T> {

    T read() throws Exception;
}
```

`read()`를 호출하면 하나의 데이터를 반환합니다.

더 이상 읽을 데이터가 없다면 `null`을 반환합니다.

파일 기반 Reader에서는 파일의 레코드를 읽어 객체로 변환했습니다.

반면 데이터베이스 기반 Reader에서는 SQL을 실행하고 조회 결과를 Java 객체로 변환합니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["ItemReader.read()"]

    B --> C["Database"]

    C --> D["조회 결과"]

    D --> E["RowMapper 또는 ORM"]

    E --> F["Java Object"]

    F --> G["Input Chunk"]

    G --> H["ItemProcessor"]

    H --> I["ItemWriter"]
```

여기서 중요한 것은 `read()`가 하나의 Item을 반환한다는 사실과 데이터베이스에서 한 번에 하나의 행만 가져온다는 사실은 다르다는 점입니다.

예를 들어 Paging 방식에서는 데이터베이스에서 1,000건을 조회한 뒤, `read()`가 호출될 때마다 그중 하나의 Item을 반환할 수 있습니다.

Cursor 방식에서도 Fetch Size에 따라 데이터베이스에서 여러 행을 묶어 가져올 수 있습니다.

즉, **ItemReader의 반환 단위와 데이터베이스의 실제 조회·전송 단위는 서로 다를 수 있습니다.**

---

### 왜 Cursor와 Paging을 사용하는가?

#### 1. 대용량 데이터의 메모리 사용량을 줄이기 위해

데이터베이스에 100만 건의 고객 데이터가 있다고 가정하겠습니다.

전체 데이터를 List로 조회한다면 다음과 같은 구조가 됩니다.

```text
Database
    │
    │ SELECT *
    ▼
100만 건 조회
    │
    ▼
List<Customer>
    │
    ├── Customer 1
    ├── Customer 2
    ├── Customer 3
    │
    ...
    │
    └── Customer 1000000
```

조회한 모든 객체를 메모리에 유지하는 구조에서는 데이터량이 증가할수록 메모리 부담도 커집니다.

반면 Cursor와 Paging은 데이터를 점진적으로 소비할 수 있도록 지원합니다.

**Cursor 방식**

```text
Database
    │
    ▼
ResultSet
    │
    ▼
Cursor 이동
    │
    ▼
Customer 1
    │
    ▼
Customer 2
    │
    ▼
Customer 3
    │
    ▼
...
```

**Paging 방식**

```text
Database
    │
    ├── 1~1000건 조회
    │       │
    │       ▼
    │   Customer 객체 처리
    │
    ├── 1001~2000건 조회
    │       │
    │       ▼
    │   Customer 객체 처리
    │
    └── ...
```

두 방식 모두 전체 데이터가 아니라 일부 데이터만 메모리에 유지하도록 구성할 수 있습니다.

#### 2. DB I/O를 효율적으로 처리하기 위해

대량의 데이터를 처리할 때는 데이터베이스와 애플리케이션 사이의 통신 비용도 중요합니다.

예를 들어 100만 건의 데이터를 읽을 때 각 행을 가져오기 위해 매번 네트워크 요청을 발생시킨다면 통신 비용이 증가할 수 있습니다.

반대로 너무 많은 데이터를 한 번에 가져오면 메모리 사용량이 증가할 수 있습니다.

따라서 데이터 조회 단위를 적절하게 조절하는 것이 중요합니다.

Cursor 방식에서는 `fetchSize`를 사용합니다.

Paging 방식에서는 `pageSize`를 사용합니다.

두 설정은 비슷해 보이지만 동작 방식이 다릅니다.

#### 3. 데이터 처리 시간과 DB Connection 사용을 관리하기 위해

대용량 배치는 수분에서 수시간 이상 실행될 수 있습니다.

이때 Cursor 방식은 일반적으로 ResultSet과 Connection을 오래 유지합니다.

반면 Paging 방식은 각 페이지를 조회할 때 별도의 SQL을 실행합니다.

따라서 두 방식은 Connection 사용 특성과 데이터베이스에 미치는 영향이 다릅니다.

---

### Cursor Based 처리 방식

#### Cursor란?

Cursor는 SQL 조회 결과에서 현재 읽고 있는 행의 위치를 나타내는 개념입니다.

JDBC에서는 `ResultSet`을 이용하여 커서 기반으로 데이터를 읽을 수 있습니다.

예를 들어 다음 SQL을 실행했다고 가정하겠습니다.

```sql
SELECT
    id,
    name
FROM customers
ORDER BY id;
```

조회 결과는 다음과 같습니다.

| id | name |
|---:|---|
| 1 | user1 |
| 2 | user2 |
| 3 | user3 |
| 4 | user4 |
| 5 | user5 |
| 6 | user6 |
| 7 | user7 |
| 8 | user8 |

Cursor 방식에서는 ResultSet을 열고 현재 커서 위치를 이동하면서 데이터를 읽습니다.

```text
ResultSet

id  name
---------
1   user1  ← 현재 Cursor
2   user2
3   user3
4   user4
5   user5
6   user6
7   user7
8   user8
```

다음 데이터를 읽으려면 `ResultSet.next()`를 호출합니다.

```java
resultSet.next();
```

그러면 커서가 다음 행으로 이동합니다.

```text
ResultSet

id  name
---------
1   user1
2   user2  ← 현재 Cursor
3   user3
4   user4
5   user5
6   user6
7   user7
8   user8
```

이 과정을 반복하면서 데이터를 순차적으로 처리합니다.

#### Cursor의 기본 동작 과정

```mermaid
sequenceDiagram
    participant Step
    participant Reader as Cursor ItemReader
    participant JDBC as JDBC ResultSet
    participant DB as Database

    Step->>Reader: open()

    Reader->>DB: SQL 실행

    DB-->>Reader: ResultSet 생성

    loop 데이터가 존재하는 동안
        Step->>Reader: read()

        Reader->>JDBC: next()

        JDBC-->>Reader: 현재 행 데이터

        Reader->>Reader: RowMapper 실행

        Reader-->>Step: Java 객체 반환
    end

    Step->>Reader: close()

    Reader->>JDBC: ResultSet 종료

    Reader->>DB: Connection 반환
```

여기서 중요한 것은 Cursor Reader가 SQL을 처음 실행한 뒤 결과를 순차적으로 소비한다는 점입니다.

일반적인 Cursor 기반 처리에서는 각 Item을 읽을 때마다 동일한 SELECT 문을 다시 실행하지 않습니다.

---

### JDBC ResultSet의 동작

Cursor 기반 처리를 이해하려면 JDBC의 ResultSet을 먼저 이해해야 합니다.

일반적인 JDBC 코드는 다음과 같습니다.

```java
String sql = """
        SELECT id, name
        FROM customers
        ORDER BY id
        """;

try (
        Connection connection =
                dataSource.getConnection();

        PreparedStatement statement =
                connection.prepareStatement(sql);

        ResultSet resultSet =
                statement.executeQuery()
) {

    while (resultSet.next()) {

        long id = resultSet.getLong("id");

        String name = resultSet.getString("name");

        Customer customer =
                new Customer(id, name);

        System.out.println(customer);
    }
}
```

처리 과정을 살펴보겠습니다.

#### 1. Connection 획득

```java
Connection connection =
        dataSource.getConnection();
```

데이터베이스에 접근할 Connection을 획득합니다.

#### 2. PreparedStatement 생성

```java
PreparedStatement statement =
        connection.prepareStatement(sql);
```

실행할 SQL을 준비합니다.

#### 3. SQL 실행

```java
ResultSet resultSet =
        statement.executeQuery();
```

SQL을 실행하고 ResultSet을 획득합니다.

#### 4. Cursor 이동

```java
while (resultSet.next()) {
```

ResultSet의 다음 행으로 이동합니다.

#### 5. 데이터 조회

```java
long id = resultSet.getLong("id");
```

현재 커서가 가리키는 행의 데이터를 가져옵니다.

#### 6. 객체 변환

```java
Customer customer =
        new Customer(id, name);
```

조회한 데이터를 Java 객체로 변환합니다.

#### 7. 리소스 종료

모든 데이터를 읽은 뒤 ResultSet, PreparedStatement, Connection을 정리합니다.

Spring Batch의 `JdbcCursorItemReader`는 이러한 과정을 Spring Batch의 ItemReader 구조로 제공하는 구현체입니다.

---

### Cursor 방식의 Fetch Size

#### Fetch Size란?

`fetchSize`는 JDBC 드라이버가 ResultSet의 데이터를 가져올 때 참고하는 값입니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
statement.setFetchSize(100);
```

이 설정은 드라이버에 데이터를 가져올 때 약 100개 행 단위로 처리해 달라는 힌트를 전달합니다.

다만 중요한 점이 있습니다.

**Fetch Size는 JDBC 드라이버에 전달하는 힌트이며, 모든 데이터베이스에서 반드시 지정한 개수만큼 가져오는 것을 보장하지 않습니다.**

실제 동작은 JDBC 드라이버와 DBMS 설정에 따라 달라집니다.

#### Fetch Size가 4인 경우

데이터베이스에 8개의 데이터가 있다고 가정하겠습니다.

```text
Database

Item 1
Item 2
Item 3
Item 4
Item 5
Item 6
Item 7
Item 8
```

Fetch Size가 4이고 드라이버가 이를 지원한다면 개념적으로 다음과 같이 동작할 수 있습니다.

```text
Database
    │
    │ Fetch 4
    ▼
JDBC Buffer
    │
    ├── Item 1
    ├── Item 2
    ├── Item 3
    └── Item 4
    │
    ▼
ItemReader.read()
    │
    ├── Item 1 반환
    ├── Item 2 반환
    ├── Item 3 반환
    └── Item 4 반환
```

이후 추가 데이터가 필요해지면 다음 데이터를 가져옵니다.

```text
Database
    │
    │ Fetch 4
    ▼
JDBC Buffer
    │
    ├── Item 5
    ├── Item 6
    ├── Item 7
    └── Item 8
```

여기서 주의할 점은 `read()` 호출과 네트워크 Fetch가 반드시 1:1 관계가 아니라는 사실입니다.

```text
read() 호출 횟수 = 8회

네트워크 Fetch = 드라이버 동작에 따라 달라짐
```

드라이버가 네 개씩 가져오는 방식으로 동작한다면 여러 번의 read() 호출에서 이미 가져온 데이터를 사용할 수 있습니다.

---

### Cursor 방식은 모든 데이터를 메모리에 저장할까?

Cursor를 설명할 때 혼동하기 쉬운 부분입니다.

Cursor 방식은 개념적으로 스트리밍 처리를 지원합니다.

따라서 모든 조회 결과를 반드시 애플리케이션 메모리에 적재해야 하는 것은 아닙니다.

하지만 **JDBC ResultSet을 사용한다고 해서 자동으로 서버 측 스트리밍이 활성화되는 것도 아닙니다.**

일부 JDBC 드라이버는 별도 설정이 없다면 전체 결과를 클라이언트 측에 버퍼링할 수 있습니다.

따라서 실제 메모리 사용량은 다음 조건에 따라 달라집니다.

| 요소 | 영향 |
|---|---|
| JDBC 드라이버 | 서버 커서 지원 여부 |
| Fetch Size | 데이터를 가져오는 단위 |
| Auto Commit | 서버 커서 사용 조건에 영향 |
| ResultSet Type | 커서 이동 방식 |
| SQL 실행 방식 | PreparedStatement 등의 사용 방식 |
| DBMS | 커서 및 결과 전송 구현 |
| RowMapper | 행을 객체로 변환하는 비용 |

예를 들어 PostgreSQL JDBC 드라이버에서는 일반적인 서버 측 커서 기반 Fetch를 사용하기 위해 Auto Commit을 비활성화하는 등의 조건을 만족해야 합니다.

MySQL Connector/J에서는 `useCursorFetch` 설정과 양수의 Fetch Size를 이용하여 서버 측 커서 기반 조회를 활성화할 수 있습니다.

즉, Cursor 방식의 메모리 효율성을 확보하려면 **Spring Batch 설정뿐 아니라 사용하는 JDBC 드라이버의 실제 Fetch 동작까지 확인해야 합니다.**

---

### Cursor 방식의 DB Connection 관리

Cursor 기반 처리의 중요한 특징은 ResultSet을 유지하는 동안 데이터베이스 Connection이 필요하다는 점입니다.

일반적인 JdbcCursorItemReader는 Reader가 열릴 때 Connection을 확보하고, Reader가 종료될 때까지 커서를 유지합니다.

```text
Step 시작
    │
    ▼
Connection 획득
    │
    ▼
SQL 실행
    │
    ▼
ResultSet 생성
    │
    ├── Item 1 읽기
    │
    ├── Item 2 읽기
    │
    ├── Item 3 읽기
    │
    ├── ...
    │
    └── 마지막 Item 읽기
    │
    ▼
ResultSet 종료
    │
    ▼
Connection 반환
    │
    ▼
Step 종료
```

따라서 Cursor Reader를 사용하는 Step이 오래 실행된다면 Connection을 오랫동안 점유할 수 있습니다.

#### Connection 점유가 중요한 이유

예를 들어 DB Connection Pool의 최대 크기가 10이라고 가정하겠습니다.

동시에 10개의 Cursor 기반 Step이 실행되고 각각 별도의 Connection을 유지한다면 Connection Pool의 가용 Connection이 부족해질 수 있습니다.

물론 실제로 Connection이 몇 개 사용되는지는 Reader와 Writer의 Connection 공유 여부, 트랜잭션 설정, DataSource 구성 등에 따라 달라집니다.

특히 Spring Batch의 JdbcCursorItemReader는 기본적으로 **Step의 다른 트랜잭션 처리와 분리된 Connection을 사용하여 Cursor를 여는 구조**입니다.

따라서 Reader가 사용하는 Connection과 Writer가 사용하는 Connection이 서로 다를 수 있습니다.

이러한 특성은 데이터베이스 Connection Pool의 크기와 동시 실행 가능한 Job 수를 설계할 때 고려해야 합니다.

---

### Cursor 방식과 Timeout

Cursor Reader는 Connection을 오래 유지할 수 있으므로 Timeout 설정을 확인해야 합니다.

하지만 다음과 같이 이해하는 것은 정확하지 않습니다.

> Socket Timeout이 30초이고 전체 배치 실행이 40초라면 반드시 Timeout이 발생한다.

Socket Timeout은 일반적으로 네트워크 소켓의 읽기 작업이 얼마나 오랫동안 응답을 기다리는지에 영향을 줍니다.

따라서 **전체 배치 실행 시간이 Socket Timeout보다 길다는 이유만으로 반드시 Timeout이 발생하는 것은 아닙니다.**

예를 들어 데이터를 읽을 때마다 정상적으로 네트워크 응답이 전달된다면 배치 전체 실행 시간이 길더라도 문제가 없을 수 있습니다.

반대로 특정 DB 응답이 지연되어 Socket Timeout을 초과하면 전체 처리 시간이 짧더라도 오류가 발생할 수 있습니다.

또한 Timeout에는 여러 종류가 존재합니다.

| Timeout | 의미 |
|---|---|
| Connection Timeout | DB Connection을 획득하거나 연결할 때 허용하는 시간 |
| Socket Timeout | 네트워크 I/O 응답 대기 시간 |
| Query Timeout | SQL 실행에 허용하는 시간 |
| Transaction Timeout | 트랜잭션 실행에 허용하는 시간 |
| DB Idle Timeout | 유휴 Connection 또는 세션에 적용되는 제한 |

따라서 Cursor 방식에서는 단순히 Timeout 값을 크게 설정하는 것보다 **어느 단계에서 Connection이 유지되고 어떤 Timeout이 적용되는지 확인하는 것**이 중요합니다.

---

### Paging Based 처리 방식

#### Paging이란?

Paging은 전체 데이터를 일정한 크기로 나누어 여러 번 조회하는 방식입니다.

예를 들어 100만 건의 데이터를 한 번에 조회하는 대신 1,000건씩 나누어 조회할 수 있습니다.

```text
전체 데이터: 1,000,000건

Page Size: 1,000건

페이지 수: 1,000개
```

첫 번째 페이지에서 1~1,000번 데이터를 조회합니다.

두 번째 페이지에서 1,001~2,000번 데이터를 조회합니다.

이러한 과정을 반복하여 전체 데이터를 처리합니다.

#### Paging의 기본 구조

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["Paging ItemReader"]

    B --> C["첫 번째 페이지 조회"]

    C --> D["List<Item> 1000건"]

    D --> E["Item을 하나씩 반환"]

    E --> F{"현재 페이지 소진?"}

    F -->|"아니요"| E

    F -->|"예"| G["다음 페이지 조회"]

    G --> H["새로운 List<Item>"]

    H --> E
```

Paging 방식에서 중요한 점은 데이터베이스에서 페이지 단위로 조회하더라도 ItemReader는 하나의 객체를 반환한다는 사실입니다.

예를 들어 Page Size가 1,000이라면 첫 번째 페이지를 조회할 때 최대 1,000건의 데이터를 메모리에 가져옵니다.

이후 `read()`가 호출될 때마다 그중 하나를 반환합니다.

1,000건을 모두 소비하면 다음 페이지를 조회합니다.

---

### Offset과 Limit

Paging의 기본 개념을 이해하기 위해 먼저 SQL의 OFFSET과 LIMIT를 살펴보겠습니다.

#### LIMIT

LIMIT는 조회할 최대 행 수를 지정하는 데 사용합니다.

```sql
SELECT
    id,
    name
FROM customers
ORDER BY id
LIMIT 4;
```

이 SQL은 정렬된 결과에서 최대 4개의 행을 반환합니다.

#### OFFSET

OFFSET은 정렬된 조회 결과에서 앞부분의 몇 개 행을 건너뛸지 지정합니다.

```sql
SELECT
    id,
    name
FROM customers
ORDER BY id
LIMIT 4 OFFSET 4;
```

이 SQL은 앞의 4개 행을 건너뛰고 다음 4개 행을 조회합니다.

#### 8건의 데이터를 Paging하는 예제

다음과 같은 데이터가 있다고 가정하겠습니다.

| id | name |
|---:|---|
| 1 | user1 |
| 2 | user2 |
| 3 | user3 |
| 4 | user4 |
| 5 | user5 |
| 6 | user6 |
| 7 | user7 |
| 8 | user8 |

Page Size는 4입니다.

첫 번째 페이지는 다음 SQL로 조회할 수 있습니다.

```sql
SELECT
    id,
    name
FROM customers
ORDER BY id
LIMIT 4 OFFSET 0;
```

결과는 다음과 같습니다.

```text
Item 1
Item 2
Item 3
Item 4
```

두 번째 페이지는 다음 SQL로 조회합니다.

```sql
SELECT
    id,
    name
FROM customers
ORDER BY id
LIMIT 4 OFFSET 4;
```

결과는 다음과 같습니다.

```text
Item 5
Item 6
Item 7
Item 8
```

이렇게 두 번의 조회로 8건의 데이터를 처리할 수 있습니다.

#### Page Number와 OFFSET의 차이

여기서 중요한 점은 Page Number와 OFFSET이 다르다는 것입니다.

Page Number는 몇 번째 페이지인지를 나타내는 논리적인 번호입니다.

OFFSET은 조회 결과에서 앞부분의 몇 행을 건너뛸지를 나타냅니다.

0부터 시작하는 Page Number를 사용하는 경우 다음과 같이 계산할 수 있습니다.

```text
OFFSET = Page Number × Page Size
```

예를 들어 Page Size가 4라면 다음과 같습니다.

| Page Number | Page Size | OFFSET | 조회 대상 |
|---:|---:|---:|---|
| 0 | 4 | 0 | 1~4 |
| 1 | 4 | 4 | 5~8 |
| 2 | 4 | 8 | 9~12 |
| 3 | 4 | 12 | 13~16 |

따라서 OFFSET을 단순히 몇 번째 페이지인지 나타내는 값으로 이해해서는 안 됩니다.

---

### Paging 방식의 내부 처리 과정

Spring Batch에서 Paging Reader는 페이지 단위로 데이터를 조회하고, 조회한 결과를 하나씩 반환합니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as Paging ItemReader
    participant DB as Database

    Step->>Reader: read()

    Reader->>DB: 첫 번째 페이지 조회

    DB-->>Reader: Item 1~4

    Reader-->>Step: Item 1

    Step->>Reader: read()

    Reader-->>Step: Item 2

    Step->>Reader: read()

    Reader-->>Step: Item 3

    Step->>Reader: read()

    Reader-->>Step: Item 4

    Step->>Reader: read()

    Reader->>DB: 두 번째 페이지 조회

    DB-->>Reader: Item 5~8

    Reader-->>Step: Item 5
```

이 과정에서 첫 번째 페이지를 조회할 때는 데이터베이스에 SQL을 실행합니다.

하지만 이후 Item 2, Item 3, Item 4를 반환할 때는 새로운 SQL을 실행할 필요가 없습니다.

이미 조회한 페이지 결과를 메모리에 보관하고 있기 때문입니다.

현재 페이지의 데이터를 모두 소비하면 다음 SQL을 실행합니다.

이것이 Paging 방식의 핵심입니다.

---

### Paging 방식의 Connection 관리

Paging 방식에서는 페이지를 조회할 때마다 새로운 SQL을 실행합니다.

하지만 이것이 반드시 **매번 새로운 물리적 DB Connection을 생성한다는 의미는 아닙니다.**

일반적인 Spring 환경에서는 DataSource와 Connection Pool을 사용합니다.

예를 들어 다음과 같은 구조입니다.

```text
HikariCP Connection Pool
    │
    ├── Connection 1
    ├── Connection 2
    ├── Connection 3
    └── Connection 4
```

첫 번째 페이지를 조회할 때 Connection Pool에서 Connection을 빌려올 수 있습니다.

쿼리가 완료되면 트랜잭션 및 리소스 관리 방식에 따라 Connection을 반환할 수 있습니다.

이후 두 번째 페이지를 조회할 때 같은 물리적 Connection을 다시 사용할 수도 있습니다.

또한 하나의 트랜잭션이 여러 페이지 조회를 포함한다면 Connection이 해당 트랜잭션 동안 유지될 수도 있습니다.

따라서 Paging 방식의 특징은 다음과 같이 이해해야 합니다.

**Cursor 방식은 일반적으로 하나의 ResultSet을 장기간 유지하지만, Paging 방식은 페이지마다 별도의 조회 SQL을 실행합니다.**

Connection을 언제 획득하고 반환하는지는 DataSource, TransactionManager, Reader 구현체의 동작에 따라 달라집니다.

---

### Cursor와 Paging의 데이터 조회 구조 비교

두 방식의 차이를 전체 흐름으로 비교하면 다음과 같습니다.

```mermaid
flowchart LR
    subgraph CURSOR["Cursor Based"]
        A1["SQL 실행"] --> A2["ResultSet 생성"]
        A2 --> A3["next()"]
        A3 --> A4["Item 반환"]
        A4 --> A3
    end

    subgraph PAGING["Paging Based"]
        B1["첫 페이지 SQL"] --> B2["List<Item>"]
        B2 --> B3["Item 순차 반환"]
        B3 --> B4["다음 페이지 SQL"]
        B4 --> B5["다음 List<Item>"]
    end
```

Cursor 방식은 하나의 ResultSet을 유지하며 커서를 이동합니다.

Paging 방식은 여러 SQL을 실행하여 필요한 구간의 데이터를 반복 조회합니다.

따라서 두 방식의 가장 중요한 차이는 **SQL 실행과 결과 소비 방식**입니다.

---

### Spring Batch에서 제공하는 데이터베이스 ItemReader

Spring Batch는 Cursor와 Paging 방식의 데이터 조회를 위해 여러 구현체를 제공합니다.

대표적인 구현체는 다음과 같습니다.

| 구현체 | 접근 기술 | 처리 방식 |
|---|---|---|
| JdbcCursorItemReader | JDBC | Cursor |
| JdbcPagingItemReader | JDBC | Paging |
| JpaCursorItemReader | JPA | Cursor |
| JpaPagingItemReader | JPA | Paging |
| ItemReaderAdapter | 사용자 정의 객체 | 위임 방식 |

각 구현체의 역할을 간단하게 살펴보겠습니다.

#### JdbcCursorItemReader

JDBC의 ResultSet을 이용하여 데이터를 순차적으로 읽는 구현체입니다.

Reader가 열릴 때 SQL을 실행하고 ResultSet을 생성합니다.

이후 read()를 호출할 때마다 커서를 이동하여 하나의 객체를 반환합니다.

#### JdbcPagingItemReader

JDBC를 이용하여 데이터를 페이지 단위로 조회하는 구현체입니다.

설정한 Page Size에 따라 SQL을 실행하고 결과를 보관합니다.

이후 read()를 호출할 때마다 하나의 객체를 반환합니다.

#### JpaCursorItemReader

JPA 기반으로 데이터를 스트리밍 방식으로 조회하는 구현체입니다.

JPQL을 이용하여 데이터를 조회하고 JPA의 결과 스트림을 통해 Item을 반환합니다.

다만 실제 스트리밍 방식과 메모리 사용 특성은 JPA 구현체 및 JDBC 드라이버의 동작에 영향을 받습니다.

#### JpaPagingItemReader

JPA를 이용하여 데이터를 페이지 단위로 조회하는 구현체입니다.

JPQL과 EntityManager를 사용하며, Page Size를 기준으로 데이터를 가져옵니다.

각 페이지의 조회가 완료되면 영속성 컨텍스트를 정리하여 메모리 사용량을 관리하는 기능을 제공합니다.

#### ItemReaderAdapter

기존에 작성한 서비스 객체의 메서드를 ItemReader 인터페이스와 연결하는 구현체입니다.

Cursor나 Paging 방식 자체를 구현하는 Reader는 아닙니다.

기존 메서드를 Spring Batch의 ItemReader로 활용할 때 사용할 수 있습니다.

---

### 주요 특징: Fetch Size, Page Size, Chunk Size

Cursor와 Paging을 이해할 때 반드시 구분해야 하는 설정이 있습니다.

바로 다음 세 가지입니다.

- Fetch Size
- Page Size
- Chunk Size

이 세 값은 모두 데이터를 처리하는 크기와 관련되어 있지만 서로 다른 역할을 합니다.

#### Fetch Size

Fetch Size는 JDBC 드라이버가 데이터베이스에서 데이터를 가져올 때 참고하는 값입니다.

```java
.fetchSize(500)
```

주로 Cursor 방식의 데이터 전송 효율성에 영향을 줍니다.

#### Page Size

Page Size는 Paging Reader가 한 번의 페이지 조회에서 가져올 데이터 개수입니다.

```java
.pageSize(500)
```

예를 들어 Page Size가 500이면 한 번의 페이지 조회에서 최대 500건을 가져옵니다.

#### Chunk Size

Chunk Size는 Spring Batch가 몇 개의 Item을 하나의 처리 단위로 묶을지 결정하는 값입니다.

```java
.<Customer, Customer>chunk(100)
```

Chunk Size가 100이면 일반적인 Chunk 기반 Step은 최대 100개의 Item을 하나의 Chunk로 구성합니다.

#### 세 설정 비교

| 구분 | Fetch Size | Page Size | Chunk Size |
|---|---|---|---|
| 설정 대상 | JDBC 드라이버 | Paging Reader | Step |
| 의미 | JDBC 데이터 Fetch 힌트 | 페이지 조회 크기 | 처리 및 커밋 단위 |
| 관련 계층 | DB 통신 | 데이터 조회 | 배치 트랜잭션 |
| 대표 값 | 500 | 500 | 100 |
| 직접적인 역할 | DB 왕복 및 버퍼링에 영향 | 한 번에 조회하는 행 수 결정 | Chunk당 Item 수 결정 |

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```text
Fetch Size = 500

Page Size = 500

Chunk Size = 100
```

Cursor 방식에서는 JDBC 드라이버가 Fetch Size를 참고하여 데이터를 가져올 수 있습니다.

Paging 방식에서는 한 번의 SQL로 최대 500건을 조회합니다.

하지만 Step에서는 최대 100개의 Item을 하나의 Chunk로 처리합니다.

따라서 Page Size가 500이고 Chunk Size가 100이라면 다음과 같은 흐름이 가능합니다.

```text
Database
    │
    ▼
Page Size = 500
    │
    ▼
500건 조회
    │
    ├── Chunk 1: 100건
    ├── Chunk 2: 100건
    ├── Chunk 3: 100건
    ├── Chunk 4: 100건
    └── Chunk 5: 100건
```

즉, 하나의 페이지 조회 결과가 여러 Chunk에 걸쳐 처리될 수 있습니다.

반대로 Chunk Size가 Page Size보다 크다면 하나의 Chunk를 구성하는 동안 여러 페이지를 조회할 수도 있습니다.

이러한 차이는 성능과 트랜잭션 경계를 이해할 때 중요합니다.

---

### 예제: Cursor 방식과 Paging 방식 비교

이번에는 간단한 데이터로 두 방식의 차이를 살펴보겠습니다.

#### 테이블 생성

다음과 같은 고객 테이블이 있다고 가정하겠습니다.

```sql
CREATE TABLE customers (
    id BIGINT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL
);
```

데이터를 입력합니다.

```sql
INSERT INTO customers (id, name, status)
VALUES
    (1, 'user1', 'READY'),
    (2, 'user2', 'READY'),
    (3, 'user3', 'READY'),
    (4, 'user4', 'READY'),
    (5, 'user5', 'READY'),
    (6, 'user6', 'READY'),
    (7, 'user7', 'READY'),
    (8, 'user8', 'READY');
```

전체 데이터는 8건입니다.

---

#### Cursor 방식

Cursor 방식에서는 다음 SQL을 실행합니다.

```sql
SELECT
    id,
    name
FROM customers
WHERE status = 'READY'
ORDER BY id;
```

일반적인 흐름은 다음과 같습니다.

```text
Step 시작
    │
    ▼
SQL 실행
    │
    ▼
ResultSet 생성
    │
    ▼
read() → user1
    │
    ▼
read() → user2
    │
    ▼
read() → user3
    │
    ▼
...
    │
    ▼
read() → user8
    │
    ▼
read() → null
```

하나의 조회 결과를 순차적으로 읽습니다.

---

#### Paging 방식

이번에는 Page Size를 4로 설정합니다.

첫 번째 조회는 다음과 같습니다.

```sql
SELECT
    id,
    name
FROM customers
WHERE status = 'READY'
ORDER BY id
LIMIT 4 OFFSET 0;
```

결과는 다음과 같습니다.

```text
user1
user2
user3
user4
```

다음 조회는 다음과 같습니다.

```sql
SELECT
    id,
    name
FROM customers
WHERE status = 'READY'
ORDER BY id
LIMIT 4 OFFSET 4;
```

결과는 다음과 같습니다.

```text
user5
user6
user7
user8
```

두 번의 SQL 실행으로 전체 데이터를 읽습니다.

다만 이것은 **OFFSET 기반 Paging을 설명하기 위한 SQL 예제**입니다.

Spring Batch의 JdbcPagingItemReader가 모든 페이지를 항상 이와 동일한 OFFSET/LIMIT SQL로 조회하는 것은 아닙니다.

이 차이를 다음에서 살펴보겠습니다.

---

### Spring Batch JdbcPagingItemReader와 일반적인 OFFSET Paging의 차이

Spring Batch의 `JdbcPagingItemReader`는 일반적인 OFFSET Paging과 구분해야 합니다.

JdbcPagingItemReader는 `PagingQueryProvider`를 사용하여 데이터베이스에 적합한 Paging SQL을 생성합니다.

이때 정렬 기준이 되는 `sortKey`가 중요합니다.

예를 들어 다음과 같이 설정한다고 가정하겠습니다.

```text
sortKey = id

Page Size = 4
```

첫 번째 페이지는 정렬된 데이터에서 4건을 조회합니다.

이후에는 마지막으로 조회한 정렬 키를 기반으로 다음 데이터를 조회할 수 있습니다.

개념적으로 다음과 같습니다.

#### 첫 번째 페이지

```sql
SELECT
    id,
    name
FROM customers
WHERE status = 'READY'
ORDER BY id
LIMIT 4;
```

결과는 다음과 같습니다.

```text
id = 1
id = 2
id = 3
id = 4
```

마지막 정렬 키는 4입니다.

#### 다음 페이지

```sql
SELECT
    id,
    name
FROM customers
WHERE status = 'READY'
  AND id > 4
ORDER BY id
LIMIT 4;
```

결과는 다음과 같습니다.

```text
id = 5
id = 6
id = 7
id = 8
```

이 방식은 마지막으로 처리한 키를 기준으로 다음 데이터를 조회한다는 점에서 Keyset Paging과 유사한 특징을 가집니다.

실제 JdbcPagingItemReader는 DBMS별 PagingQueryProvider가 생성한 SQL을 사용하므로 구체적인 SQL은 데이터베이스에 따라 달라집니다.

또한 재시작할 때 마지막 정렬 키를 활용하여 이전 처리 위치를 찾을 수 있습니다.

따라서 **Spring Batch의 JdbcPagingItemReader를 단순히 OFFSET과 LIMIT를 반복 실행하는 구현체로 이해해서는 안 됩니다.**

---

### OFFSET Paging의 문제점

OFFSET Paging은 구현이 간단하지만 대량 데이터를 처리할 때 주의해야 할 문제가 있습니다.

#### 1. OFFSET이 커질수록 조회 비용이 증가할 수 있다

예를 들어 다음 SQL을 생각해 보겠습니다.

```sql
SELECT
    id,
    name
FROM customers
ORDER BY id
LIMIT 1000 OFFSET 900000;
```

이 SQL은 정렬 결과에서 앞의 90만 건을 건너뛰고 다음 1,000건을 조회합니다.

DBMS와 실행 계획에 따라 다르지만 OFFSET이 커질수록 앞부분의 데이터를 처리하는 비용이 증가할 수 있습니다.

반면 마지막으로 조회한 ID를 알고 있다면 다음과 같이 조회할 수 있습니다.

```sql
SELECT
    id,
    name
FROM customers
WHERE id > 900000
ORDER BY id
LIMIT 1000;
```

적절한 인덱스가 있다면 이러한 방식은 큰 OFFSET을 사용하는 조회보다 효율적일 수 있습니다.

#### 2. 처리 중 데이터가 변경되면 누락이 발생할 수 있다

다음 데이터를 조회한다고 가정하겠습니다.

| id | status |
|---:|---|
| 1 | READY |
| 2 | READY |
| 3 | READY |
| 4 | READY |
| 5 | READY |
| 6 | READY |
| 7 | READY |
| 8 | READY |

Page Size는 4입니다.

첫 번째 페이지를 조회합니다.

```sql
SELECT *
FROM customers
WHERE status = 'READY'
ORDER BY id
LIMIT 4 OFFSET 0;
```

1~4번 데이터를 가져옵니다.

이후 Writer가 처리한 데이터의 상태를 변경했다고 가정하겠습니다.

```sql
UPDATE customers
SET status = 'DONE'
WHERE id IN (1, 2, 3, 4);
```

이제 READY 상태인 데이터는 5~8번뿐입니다.

그런데 두 번째 페이지에서 다음 SQL을 실행하면 어떻게 될까요?

```sql
SELECT *
FROM customers
WHERE status = 'READY'
ORDER BY id
LIMIT 4 OFFSET 4;
```

현재 READY 데이터는 4건뿐이므로 앞의 4건을 건너뛰면 조회 결과가 없습니다.

따라서 5~8번 데이터가 처리되지 않는 문제가 발생할 수 있습니다.

#### 3. 정렬 기준이 불명확하면 중복과 누락이 발생할 수 있다

Paging 방식은 정렬 기준이 중요합니다.

예를 들어 다음 SQL을 사용한다고 가정하겠습니다.

```sql
SELECT *
FROM customers
WHERE status = 'READY'
LIMIT 1000 OFFSET 1000;
```

ORDER BY가 없습니다.

이 경우 데이터베이스가 결과 행의 순서를 항상 동일하게 반환한다고 보장할 수 없습니다.

따라서 서로 다른 페이지에서 동일한 행이 중복 조회되거나 일부 행이 누락될 수 있습니다.

실무에서는 정렬 기준을 명확하게 정의하는 것이 중요합니다.

---

### Cursor와 Paging의 동시 데이터 변경 문제

Cursor 방식과 Paging 방식은 데이터를 조회하는 과정에서 다른 트랜잭션에 의해 데이터가 변경될 수 있다는 공통적인 문제가 있습니다.

하지만 영향을 받는 방식은 다를 수 있습니다.

#### Cursor 방식

Cursor는 일반적으로 하나의 SQL 실행 결과를 순차적으로 소비합니다.

따라서 읽기 도중 데이터가 변경되더라도 기존 커서가 어떤 데이터를 반환할지는 데이터베이스의 트랜잭션 격리 수준과 커서 구현 방식에 영향을 받습니다.

Cursor 방식이라고 해서 전체 조회 결과가 항상 동일한 스냅샷으로 고정되는 것은 아닙니다.

#### Paging 방식

Paging은 여러 번의 SQL을 실행합니다.

따라서 첫 번째 페이지를 조회한 시점과 두 번째 페이지를 조회한 시점 사이에 데이터가 변경될 수 있습니다.

특히 OFFSET 기반 Paging은 데이터의 추가·삭제·상태 변경에 영향을 받을 수 있습니다.

반면 고유한 정렬 키를 사용하는 방식은 이러한 문제의 일부를 줄일 수 있습니다.

하지만 Keyset Paging을 사용하더라도 다음과 같은 문제는 여전히 고려해야 합니다.

- 조회 중 새 데이터가 추가되는 경우
- 정렬 키가 변경되는 경우
- 조회 조건에 포함된 값이 변경되는 경우
- 트랜잭션마다 서로 다른 데이터가 보이는 경우

따라서 데이터 정합성이 중요한 배치에서는 **Cursor와 Paging 중 하나를 선택하는 것만으로 일관성이 보장된다고 생각해서는 안 됩니다.**

필요하다면 처리 대상 데이터를 먼저 확정하거나, 기준 시각과 최대 ID를 고정하는 방식 등을 고려해야 합니다.

---

### Spring Batch 6.x에서 Cursor Reader 설정하기

Spring Batch 6.x에서는 `JdbcCursorItemReaderBuilder`를 이용하여 Cursor 기반 Reader를 구성할 수 있습니다.

다음은 Customer 테이블을 읽는 예제입니다.

```java
@Bean
@StepScope
public JdbcCursorItemReader<Customer> customerCursorReader(
        DataSource dataSource
) {

    return new JdbcCursorItemReaderBuilder<Customer>()
            .name("customerCursorReader")
            .dataSource(dataSource)
            .sql("""
                    SELECT
                        id,
                        name
                    FROM customers
                    WHERE status = 'READY'
                    ORDER BY id
                    """)
            .rowMapper((rs, rowNum) ->
                    new Customer(
                            rs.getLong("id"),
                            rs.getString("name")
                    )
            )
            .fetchSize(500)
            .saveState(true)
            .build();
}
```

여기서 Customer는 id와 name을 인자로 받는 생성자가 있다고 가정합니다.

주요 설정은 다음과 같습니다.

| 설정 | 역할 |
|---|---|
| name() | Reader 이름 |
| dataSource() | 데이터베이스 연결 |
| sql() | 실행할 SQL |
| rowMapper() | ResultSet을 객체로 변환 |
| fetchSize() | JDBC Fetch Size 힌트 |
| saveState() | 재시작 상태 저장 |

JdbcCursorItemReader는 SQL을 실행하여 ResultSet을 생성한 뒤, read()가 호출될 때마다 다음 행을 Customer 객체로 변환하여 반환합니다.

여기서 `fetchSize(500)`은 드라이버에 전달되는 설정입니다.

실제로 서버 측 Cursor Fetch가 활성화되는지 확인하려면 사용하는 JDBC 드라이버의 설정도 함께 확인해야 합니다.

---

### Spring Batch 6.x에서 Paging Reader 설정하기

이번에는 동일한 데이터를 Paging 방식으로 조회하겠습니다.

Spring Batch는 `JdbcPagingItemReaderBuilder`를 제공합니다.

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> customerPagingReader(
        DataSource dataSource
) {

    return new JdbcPagingItemReaderBuilder<Customer>()
            .name("customerPagingReader")
            .dataSource(dataSource)
            .selectClause("SELECT id, name")
            .fromClause("FROM customers")
            .whereClause("WHERE status = 'READY'")
            .sortKeys(
                    Map.of("id", Order.ASCENDING)
            )
            .pageSize(500)
            .rowMapper((rs, rowNum) ->
                    new Customer(
                            rs.getLong("id"),
                            rs.getString("name")
                    )
            )
            .saveState(true)
            .build();
}
```

이 예제에서는 다음 패키지의 타입을 사용합니다.

```java
import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.Order;
import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;
```

주요 설정은 다음과 같습니다.

| 설정 | 역할 |
|---|---|
| selectClause() | SELECT 절 |
| fromClause() | FROM 절 |
| whereClause() | WHERE 절 |
| sortKeys() | 정렬 키 지정 |
| pageSize() | 한 번에 조회할 데이터 개수 |
| rowMapper() | 조회 결과를 객체로 변환 |
| saveState() | 재시작 상태 저장 |

여기서는 정렬 키를 id로 지정했습니다.

```java
.sortKeys(
        Map.of("id", Order.ASCENDING)
)
```

이 설정이 중요한 이유는 JdbcPagingItemReader가 페이지 조회와 재시작에 정렬 키를 활용하기 때문입니다.

따라서 정렬 키는 가능한 한 고유한 값을 사용하는 것이 좋습니다.

예를 들어 Primary Key인 id를 사용하는 방식이 적절합니다.

---

### JdbcCursorItemReader와 JdbcPagingItemReader 비교

두 Reader를 비교하면 다음과 같습니다.

| 구분 | JdbcCursorItemReader | JdbcPagingItemReader |
|---|---|---|
| 접근 기술 | JDBC | JDBC |
| 기본 조회 방식 | ResultSet Cursor | 페이지 단위 SQL |
| SQL 실행 | 일반적으로 Cursor를 열 때 실행 | 페이지가 필요할 때 반복 실행 |
| 반환 단위 | Item 하나 | Item 하나 |
| JDBC 설정 | Fetch Size | Page Size |
| 정렬 기준 | 쿼리 목적에 따라 설정 | 고유한 Sort Key 중요 |
| Connection | Cursor 유지 동안 점유 | 쿼리 및 트랜잭션 범위에 따라 사용 |
| 메모리 사용 | JDBC 드라이버 및 Fetch 설정에 영향 | 페이지 크기에 영향 |
| 재시작 | 현재 읽기 위치 기반 | 정렬 키와 읽기 위치 활용 |
| 주요 주의사항 | 장시간 Connection 유지 | 조회 간 데이터 변경 |

두 방식 모두 장점과 단점이 있습니다.

Cursor 방식은 하나의 ResultSet을 순차적으로 소비하므로 여러 페이지 쿼리를 반복 생성하지 않아도 됩니다.

반면 Connection과 Cursor를 오래 유지해야 할 수 있습니다.

Paging 방식은 데이터를 일정한 크기로 나누어 조회할 수 있으므로 조회 단위를 제어하기 쉽습니다.

하지만 페이지마다 SQL이 반복 실행되며, 데이터 변경과 정렬 기준에 대한 고려가 필요합니다.

---

### JDBC와 JPA의 Cursor 및 Paging 방식

Spring Batch는 JDBC 외에도 JPA 기반 Reader를 제공합니다.

#### JpaCursorItemReader

JpaCursorItemReader는 JPA의 결과 스트림을 이용하여 데이터를 순차적으로 읽습니다.

개념적으로 다음과 같습니다.

```java
query.getResultStream();
```

JPA를 사용하므로 SQL 대신 JPQL을 이용할 수 있습니다.

하지만 실제 데이터베이스에서 데이터를 어떻게 가져오는지는 JPA 구현체와 JDBC 드라이버 설정에 영향을 받습니다.

따라서 JPA의 getResultStream()을 사용한다고 해서 항상 메모리 사용량이 최소화되는 것은 아닙니다.

#### JpaPagingItemReader

JpaPagingItemReader는 JPQL을 이용하여 데이터를 페이지 단위로 조회합니다.

JPA에서는 일반적으로 다음 메서드를 통해 Paging을 구현합니다.

```java
query.setFirstResult(offset);

query.setMaxResults(pageSize);
```

여기서 setFirstResult()는 조회를 시작할 위치를 나타냅니다.

setMaxResults()는 조회할 최대 결과 수를 지정합니다.

즉, JpaPagingItemReader는 JPA의 Paging 기능을 기반으로 데이터를 조회합니다.

#### JPA Paging의 영속성 컨텍스트

JPA를 사용하는 경우에는 데이터 조회뿐 아니라 영속성 컨텍스트도 고려해야 합니다.

예를 들어 JPA Entity를 대량으로 조회하면 EntityManager의 영속성 컨텍스트에 많은 객체가 관리될 수 있습니다.

이러한 구조는 메모리 사용량 증가로 이어질 수 있습니다.

Spring Batch의 JpaPagingItemReader는 페이지를 읽은 뒤 영속성 컨텍스트를 정리하여 메모리 사용량을 관리하도록 설계되어 있습니다.

따라서 반환된 Entity는 Detached 상태가 될 수 있습니다.

이후 Entity의 변경 사항을 데이터베이스에 반영해야 한다면 별도의 영속화 전략이 필요합니다.

---

### Cursor와 Paging의 전체 구조

지금까지 살펴본 내용을 하나의 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B{"데이터 조회 방식"}

    B --> C["Cursor Based"]
    B --> D["Paging Based"]

    C --> E{"접근 기술"}
    D --> F{"접근 기술"}

    E --> G["JdbcCursorItemReader"]
    E --> H["JpaCursorItemReader"]

    F --> I["JdbcPagingItemReader"]
    F --> J["JpaPagingItemReader"]

    G --> K["Java Object"]
    H --> K
    I --> K
    J --> K

    K --> L["Input Chunk"]

    L --> M["ItemProcessor"]

    M --> N["ItemWriter"]

    N --> O["Database / External System"]
```

여기서 중요한 것은 네 가지 Reader가 데이터를 조회하는 방식은 다르지만, 최종적으로 Java 객체를 하나씩 반환한다는 공통점을 가진다는 것입니다.

따라서 이후의 Chunk 처리 구조에서는 동일한 ItemReader 인터페이스를 기반으로 사용할 수 있습니다.

---

### 실무에서의 활용

Cursor와 Paging은 단순히 성능의 차이만으로 선택하는 것이 아닙니다.

실제 운영 환경에서는 데이터량, 동시 실행 Job 수, 데이터 변경 가능성, DBMS 특성, 재시작 요구사항, 메모리 제한 등을 함께 고려해야 합니다.

#### 1. Cursor 방식의 실제 스트리밍 여부 확인

Cursor 방식이라고 해서 항상 메모리 효율적인 스트리밍이 이루어지는 것은 아닙니다.

JDBC 드라이버가 전체 결과를 클라이언트 메모리에 적재한다면 Fetch Size를 설정하더라도 기대한 효과가 발생하지 않을 수 있습니다.

따라서 운영 환경에서는 다음 사항을 확인하는 것이 좋습니다.

- JDBC 드라이버가 서버 측 Cursor를 지원하는지
- Fetch Size가 실제로 적용되는지
- Auto Commit 설정이 스트리밍 동작에 영향을 주는지
- ResultSet의 데이터가 어떻게 버퍼링되는지

특히 PostgreSQL과 MySQL은 Cursor 기반 Fetch에 필요한 설정이 다릅니다.

#### 2. DB Connection Pool의 크기 고려

Cursor 방식에서는 Reader가 Connection을 오래 점유할 수 있습니다.

예를 들어 Connection Pool 크기가 20이고 동시에 15개의 Cursor 기반 Job이 실행된다면 Reader만으로 상당수의 Connection을 점유할 수 있습니다.

여기에 Writer나 다른 서비스의 DB 작업이 추가되면 Connection 부족 문제가 발생할 수 있습니다.

따라서 동시 실행할 Job 수와 Reader 및 Writer의 Connection 사용 구조를 함께 고려해야 합니다.

#### 3. Fetch Size와 Chunk Size를 독립적으로 조절

Fetch Size와 Chunk Size는 서로 다른 설정입니다.

Fetch Size는 JDBC 데이터 전송 방식에 영향을 줍니다.

Chunk Size는 Spring Batch의 처리 및 커밋 단위를 결정합니다.

따라서 두 값이 반드시 같아야 하는 것은 아닙니다.

예를 들어 다음과 같은 설정이 가능합니다.

```text
Fetch Size = 1000

Chunk Size = 100
```

이 경우 JDBC 드라이버는 Fetch Size를 참고하여 데이터를 가져오고, Spring Batch는 최대 100개의 Item을 하나의 Chunk로 처리합니다.

성능 최적화가 필요하다면 두 값을 독립적인 변수로 측정하는 것이 좋습니다.

#### 4. Paging의 Sort Key는 고유한 값을 사용

Spring Batch의 JdbcPagingItemReader에서는 Sort Key가 중요합니다.

특히 재시작 시 마지막으로 처리한 정렬 키를 기반으로 다음 데이터를 찾는 데 사용됩니다.

정렬 키가 중복된다면 일부 데이터가 누락되거나 중복 처리될 가능성이 있습니다.

따라서 가능하면 Primary Key 또는 고유성이 보장된 정렬 키를 사용해야 합니다.

#### 5. 처리 대상이 변경되는 배치에서는 OFFSET 주의

배치가 조회한 데이터의 상태를 변경하는 경우가 있습니다.

예를 들어 READY 상태인 데이터를 읽고 DONE 상태로 변경하는 작업입니다.

이때 다음 페이지에서도 READY 조건을 사용한다면 조회 대상 집합이 계속 변경됩니다.

단순 OFFSET Paging에서는 일부 데이터가 누락될 수 있습니다.

따라서 이러한 작업에서는 고유 정렬 키를 기반으로 조회하거나 처리 대상 데이터를 먼저 확정하는 전략을 고려해야 합니다.

#### 6. 데이터베이스의 인덱스 설계

Paging 방식에서는 정렬 조건과 조회 조건에 적절한 인덱스가 중요합니다.

예를 들어 다음 SQL을 사용한다고 가정하겠습니다.

```sql
SELECT
    id,
    name
FROM customers
WHERE status = 'READY'
ORDER BY id;
```

이 경우 status와 id를 고려한 인덱스가 도움이 될 수 있습니다.

```sql
CREATE INDEX idx_customers_status_id
ON customers(status, id);
```

다만 실제 인덱스의 효과는 데이터 분포와 선택도, 실행 계획에 따라 달라집니다.

따라서 인덱스를 추가한 뒤에는 실행 계획과 실제 조회 성능을 확인해야 합니다.

#### 7. 매우 큰 OFFSET은 피하는 것이 좋다

OFFSET 기반 Paging에서는 뒤쪽 데이터를 조회할수록 비용이 커질 수 있습니다.

예를 들어 다음과 같은 SQL입니다.

```sql
SELECT *
FROM customers
ORDER BY id
LIMIT 1000 OFFSET 900000;
```

적절한 인덱스가 있더라도 많은 행을 건너뛰는 과정에서 비용이 발생할 수 있습니다.

따라서 대용량 데이터를 순차적으로 조회할 때는 Keyset Paging과 같은 방식도 고려할 수 있습니다.

#### 8. JPA Paging의 영속성 컨텍스트 관리

JPA를 이용하여 대량의 Entity를 조회하면 영속성 컨텍스트가 메모리 사용량에 영향을 줄 수 있습니다.

JpaPagingItemReader는 페이지 처리 후 영속성 컨텍스트를 정리하여 이러한 문제를 완화합니다.

하지만 반환된 Entity가 Detached 상태가 될 수 있으므로 Lazy Loading이나 변경 감지에 의존하는 비즈니스 로직은 주의해야 합니다.

특히 조회한 Entity를 수정하여 저장하는 작업에서는 영속성 컨텍스트의 상태와 저장 전략을 함께 설계해야 합니다.

#### 9. 대량 데이터 처리 시 Reader와 Writer의 병목 구분

배치 처리 속도가 느리다고 해서 Reader가 반드시 병목인 것은 아닙니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Reader: 1,000건 조회에 0.2초

Processor: 1,000건 처리에 2초

Writer: 1,000건 저장에 5초
```

이 경우 실제 병목은 Writer일 가능성이 높습니다.

따라서 Reader의 Fetch Size나 Page Size만 조정하더라도 전체 처리 속도가 크게 개선되지 않을 수 있습니다.

실무에서는 Reader, Processor, Writer의 처리 시간을 각각 측정하는 것이 좋습니다.

#### 10. 대용량 배치의 트랜잭션 범위를 관리

Chunk Size가 너무 크다면 하나의 트랜잭션에서 많은 데이터를 처리하게 됩니다.

예를 들어 Chunk Size를 100,000으로 설정한다면 한 번의 Chunk에서 매우 많은 데이터를 읽고 처리할 수 있습니다.

이 경우 메모리 사용량 증가와 긴 트랜잭션 유지 시간이 문제가 될 수 있습니다.

반대로 Chunk Size가 지나치게 작다면 커밋 횟수가 증가하여 오버헤드가 커질 수 있습니다.

따라서 Chunk Size는 데이터의 크기와 DB 저장 비용, 트랜잭션 유지 시간 등을 고려하여 조절해야 합니다.

#### 11. 데이터 변경이 빈번한 테이블에서는 처리 대상 고정

배치 처리 중 다른 트랜잭션에서 데이터를 추가하거나 수정할 수 있습니다.

이 경우 Cursor와 Paging 모두 조회 일관성에 영향을 받을 수 있습니다.

따라서 정산이나 대량 데이터 이관과 같이 처리 대상이 명확해야 하는 작업에서는 다음과 같은 조건을 사용하는 방법을 고려할 수 있습니다.

```sql
SELECT
    id,
    name
FROM customers
WHERE id <= :maxId
ORDER BY id;
```

배치 시작 시점의 최대 ID를 확정하고 해당 범위까지만 처리하는 방식입니다.

이러한 방식은 배치 실행 중 새로 추가되는 데이터가 처리 대상에 포함되는 문제를 줄이는 데 도움이 됩니다.

다만 기존 데이터의 수정이나 삭제까지 막아주는 것은 아니므로 추가적인 정합성 정책이 필요할 수 있습니다.

#### 12. 재시작 시 동일한 데이터가 처리되는지 검증

Spring Batch는 ExecutionContext를 통해 Reader의 상태를 저장하고 복원할 수 있습니다.

하지만 저장된 읽기 위치만으로 모든 재시작 문제가 해결되는 것은 아닙니다.

특히 Paging 방식에서는 조회 대상의 정렬 순서가 변경되면 이전 위치가 가리키는 데이터가 달라질 수 있습니다.

따라서 재시작을 지원하는 배치에서는 다음 조건을 확인해야 합니다.

- 처리 대상 데이터가 변경되는지
- 정렬 키가 고유한지
- 정렬 키가 실행 도중 변경될 수 있는지
- Writer가 멱등성 있게 동작하는지
- 실패한 Chunk를 재처리해도 중복 저장되지 않는지

이러한 사항을 검증해야 안정적인 재시작 구조를 구성할 수 있습니다.

---

### Cursor와 Paging은 언제 선택해야 할까?

Cursor와 Paging 중 어떤 방식이 더 좋은지는 상황에 따라 달라집니다.

#### Cursor가 적합할 수 있는 경우

다음과 같은 상황에서는 Cursor 방식을 고려할 수 있습니다.

- 대량의 데이터를 순차적으로 읽어야 하는 경우
- JDBC 드라이버가 효율적인 스트리밍을 지원하는 경우
- 긴 Connection 점유가 허용되는 경우
- 반복적인 페이지 SQL 실행 비용을 줄이고 싶은 경우
- 하나의 ResultSet을 순차적으로 소비하는 구조가 적합한 경우

#### Paging이 적합할 수 있는 경우

다음과 같은 상황에서는 Paging 방식을 고려할 수 있습니다.

- 데이터를 일정한 크기로 나누어 조회해야 하는 경우
- 장시간 Cursor를 유지하기 어려운 경우
- 조회 범위를 명확하게 관리해야 하는 경우
- 적절한 정렬 키와 인덱스를 사용할 수 있는 경우
- 페이지별 조회 비용을 제어하고 싶은 경우

#### 선택 기준 비교

| 고려사항 | Cursor | Paging |
|---|---|---|
| 긴 Connection 유지 허용 | 적합할 수 있음 | 상대적으로 부담이 적을 수 있음 |
| 대량 순차 조회 | 적합 | 적합 |
| JDBC 스트리밍 지원 | 중요 | 상대적으로 영향이 적음 |
| 조회 대상 변경 가능성 | 격리 수준과 커서 동작 확인 | 정렬 및 조회 조건 주의 |
| DB Connection Pool 제약 | 장시간 점유 주의 | 트랜잭션 구조에 따라 유리할 수 있음 |
| 재시작 | 위치 복원 비용 고려 | 정렬 키의 안정성 중요 |
| 메모리 최적화 | 드라이버 설정 중요 | Page Size 설정 중요 |
| 쿼리 실행 횟수 | 상대적으로 적음 | 페이지마다 반복 |
| 인덱스 활용 | 조회 SQL에 따라 결정 | 정렬 및 조회 조건이 중요 |

중요한 것은 특정 방식을 무조건 선택하는 것이 아니라 실제 운영 환경에서 조회 시간, 메모리 사용량, Connection 사용량, 재시작 비용을 측정하여 결정하는 것입니다.

---

### 정리

Spring Batch는 대용량 데이터베이스 처리를 위해 Cursor 기반과 Paging 기반의 ItemReader를 제공합니다.

Cursor 방식은 JDBC ResultSet의 커서를 순차적으로 이동하면서 데이터를 읽는 방식입니다.

일반적으로 SQL을 실행하여 ResultSet을 생성한 뒤 read()를 호출할 때마다 다음 행을 Java 객체로 변환하여 반환합니다.

이때 Fetch Size를 설정하여 JDBC 드라이버의 데이터 전송 방식을 조절할 수 있습니다.

다만 Fetch Size는 드라이버에 전달되는 힌트이며, 실제 서버 측 스트리밍 여부는 JDBC 드라이버와 DBMS 설정에 따라 달라집니다.

또한 Cursor 방식은 ResultSet을 유지하는 동안 Connection을 점유할 수 있으므로 Connection Pool과 Timeout 설정을 함께 고려해야 합니다.

Paging 방식은 전체 데이터를 일정한 크기로 나누어 여러 번 조회하는 방식입니다.

설정한 Page Size만큼 데이터를 가져온 뒤 read()를 호출할 때마다 하나의 객체를 반환합니다.

현재 페이지의 데이터를 모두 소비하면 다음 페이지를 조회합니다.

이때 Page Size와 Chunk Size는 서로 다른 역할을 합니다.

Page Size는 한 번의 조회에서 가져올 데이터 개수를 의미하고, Chunk Size는 Spring Batch에서 데이터를 처리하고 커밋하는 단위를 의미합니다.

또한 일반적인 OFFSET Paging과 Spring Batch의 JdbcPagingItemReader는 구분해야 합니다.

JdbcPagingItemReader는 PagingQueryProvider를 이용하여 데이터베이스에 맞는 SQL을 생성하며, 정렬 키를 기반으로 후속 데이터와 재시작 위치를 관리합니다.

따라서 고유한 Sort Key를 지정하는 것이 중요합니다.

Spring Batch는 이러한 두 가지 데이터 조회 방식을 JDBC와 JPA 모두에서 사용할 수 있도록 다음 구현체를 제공합니다.

- JdbcCursorItemReader
- JdbcPagingItemReader
- JpaCursorItemReader
- JpaPagingItemReader

각 구현체는 데이터를 조회하는 기술과 방식은 다르지만 최종적으로 ItemReader 인터페이스를 통해 하나의 Java 객체를 반환합니다.

따라서 이후 ItemProcessor와 ItemWriter의 Chunk 처리 구조는 동일하게 적용할 수 있습니다.

실무에서는 Cursor와 Paging 중 하나가 항상 더 빠르거나 메모리 효율적이라고 판단해서는 안 됩니다.

**데이터베이스 종류, JDBC 드라이버, Fetch Size, Page Size, Chunk Size, 인덱스, Connection 유지 시간, 데이터 변경 가능성, 재시작 요구사항을 종합적으로 고려해야 합니다.**

#### 한 줄 요약

**Cursor Based는 ResultSet의 커서를 이동하며 데이터를 순차적으로 읽는 방식이고, Paging Based는 데이터를 일정한 크기로 나누어 여러 SQL로 조회하는 방식으로, Spring Batch에서는 데이터의 규모와 DB 환경, 메모리 사용량, Connection 관리, 정렬 키 및 재시작 요구사항에 따라 적절한 ItemReader를 선택해야 합니다.**

## DB - JdbcCursorItemReader 


### Spring Batch JdbcCursorItemReader의 개념과 내부 동작 및 Cursor 기반 데이터베이스 처리

Spring Batch는 데이터베이스에 저장된 데이터를 대량으로 읽고 처리하기 위해 다양한 ItemReader 구현체를 제공합니다.

대표적으로 다음 네 가지 구현체가 있습니다.

| 구현체 | 접근 기술 | 데이터 조회 방식 |
|---|---|---|
| JdbcCursorItemReader | JDBC | Cursor |
| JdbcPagingItemReader | JDBC | Paging |
| JpaCursorItemReader | JPA | Cursor |
| JpaPagingItemReader | JPA | Paging |

이 중 `JdbcCursorItemReader`는 JDBC의 `ResultSet`을 이용하여 데이터베이스의 조회 결과를 순차적으로 읽는 ItemReader입니다.

일반적인 웹 애플리케이션에서는 데이터베이스에서 조회한 결과를 List 형태로 반환하는 경우가 많습니다.

예를 들어 다음과 같습니다.

```java
List<Customer> customers = jdbcTemplate.query(
        "SELECT * FROM customer",
        customerRowMapper
);
```

이 방식은 조회 결과 전체를 List에 담아 반환합니다.

하지만 조회 결과가 수십만 건 또는 수백만 건이라면 많은 Java 객체가 메모리에 생성될 수 있습니다.

따라서 대량의 데이터를 처리할 때는 모든 결과를 한 번에 List로 반환하는 대신, 데이터를 순차적으로 읽는 방식이 필요합니다.

`JdbcCursorItemReader`는 이러한 요구사항을 해결하기 위해 JDBC Cursor를 활용합니다.

예를 들어 데이터베이스에 다음과 같은 데이터가 있다고 가정하겠습니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 1 | Alice | Kim |
| 2 | Bob | Lee |
| 3 | Charlie | Park |
| 4 | David | Choi |
| 5 | Emma | Jung |

JdbcCursorItemReader는 SQL을 실행하여 ResultSet을 생성합니다.

이후 `read()`가 호출될 때마다 ResultSet의 커서를 다음 행으로 이동시키고, 해당 데이터를 Java 객체로 변환합니다.

```text
Database
    │
    ▼
SQL 실행
    │
    ▼
ResultSet 생성
    │
    ▼
Cursor 이동
    │
    ├── read() → Customer 1
    │
    ├── read() → Customer 2
    │
    ├── read() → Customer 3
    │
    ├── read() → Customer 4
    │
    └── read() → Customer 5
```

이렇게 읽은 객체는 Spring Batch의 Chunk 처리 구조로 전달됩니다.

이번에는 JdbcCursorItemReader의 기본 개념부터 내부 클래스 구조, 주요 API, 실제 SQL 실행 과정, RowMapper를 이용한 객체 변환, Chunk 처리, Connection 관리와 재시작, 멀티스레드 환경에서의 주의사항까지 자세히 살펴보겠습니다.

---

### 개념

#### JdbcCursorItemReader란?

`JdbcCursorItemReader<T>`는 JDBC 기반 Cursor 방식으로 데이터베이스의 데이터를 읽어 Java 객체로 반환하는 ItemReader 구현체입니다.

일반적으로 다음과 같은 과정을 수행합니다.

1. DataSource에서 Connection을 획득합니다.
2. PreparedStatement를 생성합니다.
3. SQL을 실행합니다.
4. ResultSet을 생성합니다.
5. ResultSet의 커서를 이동하며 데이터를 읽습니다.
6. RowMapper를 이용하여 Java 객체로 변환합니다.
7. 변환한 객체를 하나씩 반환합니다.
8. 처리가 완료되면 JDBC 리소스를 정리합니다.

핵심은 **SQL을 한 번 실행하여 ResultSet을 생성한 다음, 해당 ResultSet을 유지하면서 데이터를 순차적으로 읽는다는 점**입니다.

Paging 방식처럼 데이터를 읽을 때마다 새로운 페이지 조회 SQL을 실행하는 구조와 다릅니다.

#### 주요 특징

| 특징 | 설명 |
|---|---|
| 처리 방식 | Cursor Based |
| 데이터 접근 | JDBC |
| 데이터 소스 | DataSource |
| SQL 실행 | PreparedStatement |
| 결과 관리 | ResultSet |
| 객체 변환 | RowMapper |
| 반환 단위 | Item 하나 |
| Fetch Size | JDBC 드라이버의 데이터 Fetch 힌트 |
| 상태 관리 | ExecutionContext |
| 재시작 지원 | 지원 |
| 스레드 안전성 | 보장하지 않음 |

JdbcCursorItemReader는 Cursor를 이용한 순차 처리를 지원하지만, **실제 데이터가 서버에서 스트리밍되는 방식과 메모리 사용량은 JDBC 드라이버 설정에 따라 달라질 수 있습니다.**

---

### 왜 JdbcCursorItemReader를 사용하는가?

#### 1. 대용량 데이터의 메모리 사용량을 관리하기 위해

일반적인 JDBC 조회에서는 모든 결과를 List로 변환할 수 있습니다.

```java
List<Customer> customers = jdbcTemplate.query(
        sql,
        rowMapper
);
```

이 경우 조회 결과가 100만 건이면 최대 100만 개의 Customer 객체가 List에 포함될 수 있습니다.

반면 JdbcCursorItemReader는 `read()`가 호출될 때마다 하나의 Customer 객체를 반환합니다.

```java
Customer customer = reader.read();
```

따라서 전체 조회 결과를 하나의 Java List로 구성하지 않고 순차적으로 처리할 수 있습니다.

다만 JDBC 드라이버가 ResultSet을 실제로 스트리밍하는지 여부는 별도로 확인해야 합니다.

#### 2. SQL 실행과 Item 소비를 분리하기 위해

JdbcCursorItemReader는 Reader가 열리는 단계에서 SQL을 실행합니다.

이후 `read()` 호출에서는 이미 생성된 ResultSet을 사용합니다.

```text
Reader.open()
    │
    ▼
SQL 실행
    │
    ▼
ResultSet 생성
    │
    ▼
Reader.read()
    │
    ▼
ResultSet.next()
    │
    ▼
Customer 반환
```

따라서 각 Item을 읽을 때마다 동일한 SQL을 다시 실행할 필요가 없습니다.

#### 3. JDBC 기반 데이터 접근을 Spring Batch와 통합하기 위해

JdbcCursorItemReader는 JDBC의 Connection, PreparedStatement, ResultSet 처리를 Spring Batch의 ItemReader 구조로 연결합니다.

개발자는 다음 설정에 집중할 수 있습니다.

- 어떤 DataSource를 사용할 것인가?
- 어떤 SQL을 실행할 것인가?
- 어떤 조건으로 데이터를 조회할 것인가?
- 조회 결과를 어떤 Java 객체에 매핑할 것인가?
- 몇 개의 데이터를 하나의 Chunk로 처리할 것인가?

이러한 설정을 통해 JDBC 기반 데이터 조회를 Spring Batch의 Chunk 처리 과정에 연결할 수 있습니다.

---

### JdbcCursorItemReader의 클래스 구조

JdbcCursorItemReader는 다음과 같은 상속 구조를 가집니다.

```mermaid
classDiagram
    class ItemReader {
        <<interface>>
        +read() T
    }

    class ItemStream {
        <<interface>>
        +open(ExecutionContext)
        +update(ExecutionContext)
        +close()
    }

    class AbstractItemCountingItemStreamItemReader {
        -int currentItemCount
        -int maxItemCount
        +read() T
        +open(ExecutionContext)
        +update(ExecutionContext)
        +close()
    }

    class AbstractCursorItemReader {
        -ResultSet rs
        +doOpen()
        +doRead() T
        +doClose()
        +initializeConnection()
        +applyStatementSettings()
    }

    class JdbcCursorItemReader {
        -String sql
        -RowMapper rowMapper
        +openCursor(Connection)
        +readCursor(ResultSet, int) T
    }

    ItemReader <|.. AbstractItemCountingItemStreamItemReader
    ItemStream <|.. AbstractItemCountingItemStreamItemReader

    AbstractItemCountingItemStreamItemReader <|-- AbstractCursorItemReader
    AbstractCursorItemReader <|-- JdbcCursorItemReader
```

여기서 중요한 상위 클래스는 두 가지입니다.

`AbstractItemCountingItemStreamItemReader`는 읽은 Item의 개수와 재시작 상태를 관리합니다.

`AbstractCursorItemReader`는 JDBC Cursor의 생성, 읽기, 종료와 같은 공통 기능을 제공합니다.

JdbcCursorItemReader는 이러한 기능을 상속받아 실제 SQL 실행과 RowMapper 기반 객체 변환을 수행합니다.

---

### JdbcCursorItemReader의 주요 API

Spring Batch는 JdbcCursorItemReader를 생성하기 위해 `JdbcCursorItemReaderBuilder`를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new JdbcCursorItemReaderBuilder<Customer>()
        .name("customerCursorReader")
        .dataSource(dataSource)
        .sql("""
                SELECT
                    id,
                    first_name,
                    last_name,
                    birth_date
                FROM customer
                WHERE first_name LIKE ?
                ORDER BY last_name, first_name, id
                """)
        .queryArguments("A%")
        .beanRowMapper(Customer.class)
        .fetchSize(10)
        .saveState(true)
        .build();
```

각 API의 역할은 다음과 같습니다.

| API | 설명 |
|---|---|
| `name()` | Reader 이름 지정 |
| `dataSource()` | DB 접근을 위한 DataSource 설정 |
| `sql()` | 실행할 SQL 지정 |
| `queryArguments()` | SQL 바인딩 파라미터 설정 |
| `rowMapper()` | RowMapper 직접 등록 |
| `beanRowMapper()` | BeanPropertyRowMapper 자동 생성 |
| `fetchSize()` | JDBC Fetch Size 설정 |
| `maxItemCount()` | Reader가 읽을 최대 Item 수 제한 |
| `currentItemCount()` | 읽기 시작 위치 지정 |
| `maxRows()` | JDBC Statement의 최대 반환 행 수 설정 |
| `queryTimeout()` | SQL 실행 대기 시간 설정 |
| `saveState()` | ExecutionContext 상태 저장 여부 |
| `verifyCursorPosition()` | RowMapper 실행 후 커서 위치 검증 |
| `driverSupportsAbsolute()` | ResultSet.absolute() 지원 여부 설정 |
| `useSharedExtendedConnection()` | Step 처리와 Cursor Connection 공유 여부 |
| `build()` | JdbcCursorItemReader 생성 |

각 설정을 구체적으로 살펴보겠습니다.

---

### name()

`name()`은 Reader의 이름을 지정하는 API입니다.

```java
.name("customerCursorReader")
```

이 이름은 ExecutionContext에 저장되는 상태 정보를 구분하는 데 사용됩니다.

예를 들어 배치가 50건을 읽은 뒤 중단되었다면 현재 읽기 위치를 저장할 수 있습니다.

```text
ExecutionContext

customerCursorReader.read.count = 50
```

Reader의 이름이 동일하면 상태 정보의 키가 충돌할 수 있습니다.

따라서 재시작 가능한 배치에서는 Reader마다 고유한 이름을 지정하는 것이 좋습니다.

---

### dataSource()

`dataSource()`는 데이터베이스에 접근할 DataSource를 설정합니다.

```java
.dataSource(dataSource)
```

JdbcCursorItemReader는 DataSource를 통해 Connection을 획득합니다.

일반적인 Spring Boot 환경에서는 HikariCP를 사용하여 Connection Pool을 구성할 수 있습니다.

```text
JdbcCursorItemReader
        │
        ▼
DataSource
        │
        ▼
HikariCP
        │
        ▼
Connection 획득
        │
        ▼
Database
```

이때 JdbcCursorItemReader가 사용하는 Connection은 기본적으로 Step의 다른 트랜잭션 처리와 분리되어 있습니다.

Connection 관리 방식은 이후 별도로 살펴보겠습니다.

---

### sql()

`sql()`은 Reader가 실행할 SQL을 지정하는 API입니다.

```java
.sql("""
        SELECT
            id,
            first_name,
            last_name,
            birth_date
        FROM customer
        WHERE first_name LIKE ?
        ORDER BY last_name, first_name, id
        """)
```

JdbcCursorItemReader는 이 SQL을 이용하여 PreparedStatement를 생성합니다.

그리고 SQL을 실행하여 ResultSet을 획득합니다.

여기서 `?`는 바인딩 파라미터입니다.

실제 값은 `queryArguments()`를 통해 전달할 수 있습니다.

---

### queryArguments()

`queryArguments()`는 SQL의 바인딩 파라미터를 설정합니다.

```java
.queryArguments("A%")
```

앞서 작성한 SQL에는 다음 조건이 있습니다.

```sql
WHERE first_name LIKE ?
```

여기에 다음 값을 전달합니다.

```text
A%
```

실제 SQL 실행에서는 다음과 같은 조건으로 조회하게 됩니다.

```sql
WHERE first_name LIKE 'A%'
```

즉, first_name이 A로 시작하는 고객을 조회합니다.

다만 실제 구현에서는 문자열을 SQL에 직접 이어 붙이는 것이 아니라 PreparedStatement의 바인딩 기능을 사용합니다.

조건이 여러 개라면 다음과 같이 작성할 수 있습니다.

```java
.sql("""
        SELECT
            id,
            first_name,
            last_name,
            birth_date
        FROM customer
        WHERE first_name LIKE ?
          AND id > ?
        ORDER BY id
        """)
.queryArguments("A%", 100L)
```

각 파라미터는 SQL의 물음표 순서에 맞게 전달됩니다.

복잡한 조건에서 명시적인 JDBC 타입 지정이 필요하다면 타입 배열을 함께 전달하는 오버로드를 사용할 수도 있습니다.

---

### rowMapper()

`rowMapper()`는 ResultSet의 한 행을 Java 객체로 변환할 RowMapper를 지정합니다.

RowMapper는 Spring JDBC에서 제공하는 인터페이스입니다.

```java
public interface RowMapper<T> {

    T mapRow(
            ResultSet rs,
            int rowNum
    ) throws SQLException;
}
```

여기서 ResultSet은 현재 행의 데이터를 제공합니다.

rowNum은 RowMapper에 전달되는 행 번호입니다.

예를 들어 다음과 같이 작성할 수 있습니다.

```java
.rowMapper((rs, rowNum) -> {

    Customer customer = new Customer();

    customer.setId(
            rs.getLong("id")
    );

    customer.setFirstName(
            rs.getString("first_name")
    );

    customer.setLastName(
            rs.getString("last_name")
    );

    customer.setBirthDate(
            rs.getDate("birth_date").toLocalDate()
    );

    return customer;
})
```

이렇게 하면 각 컬럼을 직접 읽어 객체의 필드에 설정할 수 있습니다.

#### RowMapper의 역할

```text
ResultSet 현재 행

ID = 20
FIRST_NAME = Alice20
LAST_NAME = Family020
BIRTH_DATE = 1990-01-01

        │
        ▼

RowMapper.mapRow()

        │
        ▼

Customer {
    id = 20
    firstName = "Alice20"
    lastName = "Family020"
    birthDate = 1990-01-01
}
```

RowMapper는 이미 생성된 ResultSet의 현재 행을 객체로 변환합니다.

**ResultSet을 생성하거나 커서를 이동하는 역할까지 RowMapper가 담당하는 것은 아닙니다.**

일반적인 JdbcCursorItemReader에서는 Reader가 `ResultSet.next()`를 호출하여 다음 행으로 이동한 후 RowMapper를 실행합니다.

---

### beanRowMapper()

`beanRowMapper()`는 직접 RowMapper를 작성하지 않고 Java 클래스만 지정하여 객체를 매핑하는 API입니다.

```java
.beanRowMapper(Customer.class)
```

내부적으로는 Spring JDBC의 `BeanPropertyRowMapper`를 사용합니다.

BeanPropertyRowMapper는 SQL 조회 결과의 컬럼명과 Java 객체의 프로퍼티 이름을 비교하여 값을 설정합니다.

예를 들어 다음과 같습니다.

| SQL 컬럼 | Java 프로퍼티 |
|---|---|
| id | id |
| first_name | firstName |
| last_name | lastName |
| birth_date | birthDate |

BeanPropertyRowMapper는 일반적인 밑줄 표기법과 Camel Case 프로퍼티 이름을 연결할 수 있습니다.

따라서 `first_name` 컬럼은 `firstName` 프로퍼티와 매핑될 수 있습니다.

#### 자동 매핑의 조건

자동 매핑을 사용하려면 일반적으로 다음 조건이 필요합니다.

- 객체를 생성할 수 있어야 합니다.
- 매핑할 프로퍼티가 존재해야 합니다.
- 필요한 Setter 또는 적절한 프로퍼티 접근 방법이 있어야 합니다.
- SQL 컬럼과 Java 프로퍼티의 이름이 대응해야 합니다.
- JDBC 값이 대상 Java 타입으로 변환 가능해야 합니다.

예를 들어 기본 생성자와 Setter를 가진 JavaBean은 이러한 자동 매핑에 적합합니다.

#### RowMapper와 BeanPropertyRowMapper 비교

| 구분 | RowMapper | BeanPropertyRowMapper |
|---|---|---|
| 객체 매핑 | 직접 구현 | 자동 매핑 |
| 설정 방식 | RowMapper 객체 전달 | 클래스 타입 전달 |
| 코드량 | 상대적으로 많음 | 상대적으로 적음 |
| 복잡한 변환 | 유연함 | 별도 변환 필요 가능 |
| 필드명 불일치 | 직접 처리 가능 | Alias 등으로 조정 |
| 타입 변환 | 직접 제어 가능 | 기본 변환 규칙 사용 |
| 주요 활용 | 복잡한 DTO 변환 | 단순한 JavaBean 매핑 |

단순한 조회 결과라면 beanRowMapper를 사용하는 것이 편리합니다.

하지만 금액 변환, 복잡한 날짜 처리, 여러 컬럼 조합, Null 처리 등의 규칙이 필요하다면 직접 RowMapper를 구현하는 것이 더 명확할 수 있습니다.

---

### fetchSize()

`fetchSize()`는 JDBC 드라이버에 데이터를 가져오는 크기를 알려주는 설정입니다.

```java
.fetchSize(10)
```

예를 들어 데이터베이스에 100개의 행이 있다고 가정하겠습니다.

Fetch Size가 10이고 JDBC 드라이버가 이를 지원한다면 데이터베이스에서 여러 행을 묶어 가져올 수 있습니다.

```text
Database

Item 1
Item 2
Item 3
...
Item 100

       │
       │ Fetch Size = 10
       ▼

JDBC Buffer

Item 1
Item 2
...
Item 10
```

이후 Reader는 ResultSet에서 하나씩 데이터를 읽습니다.

```text
read() → Item 1

read() → Item 2

read() → Item 3

...

read() → Item 10
```

추가 데이터가 필요하면 JDBC 드라이버가 다음 행들을 가져올 수 있습니다.

하지만 여기서 중요한 점이 있습니다.

**`fetchSize(10)`을 설정했다고 해서 반드시 10개의 행이 한 번의 네트워크 요청으로 전송되는 것은 아닙니다.**

Fetch Size는 JDBC 드라이버에 전달되는 힌트입니다.

실제 데이터 전송 방식은 DBMS와 JDBC 드라이버 설정에 따라 달라집니다.

#### Fetch Size와 Chunk Size는 같아야 할까?

Fetch Size와 Chunk Size를 동일하게 설정하는 예제도 있지만 반드시 같아야 하는 것은 아닙니다.

두 값의 역할이 다르기 때문입니다.

| 구분 | Fetch Size | Chunk Size |
|---|---|---|
| 설정 대상 | JDBC 드라이버 | Spring Batch Step |
| 주요 목적 | 데이터 전송 효율성 | 처리 및 커밋 단위 |
| 데이터 기준 | ResultSet Fetch | Item 개수 |
| 트랜잭션 커밋 | 직접 결정하지 않음 | Chunk 커밋에 영향 |
| 반드시 동일해야 하는가? | 아니요 | 아니요 |

예를 들어 다음과 같이 설정할 수 있습니다.

```text
Fetch Size = 100

Chunk Size = 10
```

JDBC 드라이버는 Fetch Size를 참고하여 데이터를 가져옵니다.

Spring Batch는 최대 10개의 Item을 하나의 Chunk로 처리합니다.

따라서 하나의 JDBC Fetch 구간에서 가져온 데이터가 여러 Chunk에 걸쳐 처리될 수 있습니다.

실무에서는 두 값을 무조건 동일하게 설정하기보다 실제 성능을 측정하여 결정하는 것이 좋습니다.

---

### maxItemCount(), currentItemCount(), maxRows()

세 API는 비슷해 보이지만 각각 다른 역할을 수행합니다.

#### maxItemCount()

Reader가 반환할 최대 Item 수를 설정합니다.

```java
.maxItemCount(50)
```

예를 들어 SQL 조회 결과가 100건이라고 가정하겠습니다.

maxItemCount를 50으로 설정하면 Reader의 읽기 개수를 제한할 수 있습니다.

이는 ItemReader의 읽기 상태를 기준으로 적용되는 설정입니다.

#### currentItemCount()

Reader의 현재 Item 위치를 설정합니다.

```java
.currentItemCount(20)
```

이 설정은 읽기 시작 위치 또는 재시작 위치와 관련됩니다.

중요한 것은 currentItemCount가 데이터베이스 테이블의 ID를 의미하지 않는다는 점입니다.

```text
currentItemCount = 20

≠

WHERE id > 20
```

currentItemCount는 Reader가 반환하는 Item의 순서를 기준으로 동작합니다.

따라서 SQL 결과의 정렬 순서와 데이터 변경 여부가 중요합니다.

#### maxRows()

JDBC Statement에 설정할 최대 조회 행 수를 지정합니다.

```java
.maxRows(50)
```

이는 JDBC의 `Statement.setMaxRows()` 설정과 연결됩니다.

따라서 ResultSet이 반환할 최대 행 수를 제한하기 위한 설정입니다.

#### 세 API 비교

| API | 적용 계층 | 의미 |
|---|---|---|
| maxItemCount | ItemReader | 읽을 최대 Item 수 |
| currentItemCount | ItemReader | 현재 읽기 위치 |
| maxRows | JDBC Statement | 반환할 최대 ResultSet 행 수 |

특히 `maxRows`는 Fetch Size와 다른 개념입니다.

Fetch Size는 데이터를 가져오는 방식에 대한 힌트입니다.

maxRows는 SQL 조회 결과의 행 수를 제한하는 설정입니다.

---

### JdbcCursorItemReader의 내부 동작 원리

이제 실제 Spring Batch가 JdbcCursorItemReader를 실행하는 과정을 살펴보겠습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Step 시작"] --> B["ItemStream.open()"]

    B --> C["JdbcCursorItemReader.doOpen()"]

    C --> D["DataSource에서 Connection 획득"]

    D --> E["PreparedStatement 생성"]

    E --> F["Fetch Size 등 Statement 설정"]

    F --> G["SQL 실행"]

    G --> H["ResultSet 생성"]

    H --> I["JdbcCursorItemReader.read()"]

    I --> J["doRead()"]

    J --> K["ResultSet.next()"]

    K --> L{"다음 행 존재?"}

    L -->|"예"| M["readCursor()"]

    M --> N["RowMapper.mapRow()"]

    N --> O["Customer 객체 반환"]

    O --> P["Chunk에 추가"]

    P --> Q{"Chunk 완료?"}

    Q -->|"아니요"| I
    Q -->|"예"| R["ItemWriter 실행"]

    R --> S["ExecutionContext 업데이트 및 Commit"]

    S --> I

    L -->|"아니요"| T["null 반환"]

    T --> U["남은 Chunk 처리"]

    U --> V["ItemStream.close()"]

    V --> W["JDBC 리소스 해제"]
```

이 과정에서 가장 중요한 메서드는 다음과 같습니다.

- `open()`
- `doOpen()`
- `read()`
- `doRead()`
- `readCursor()`
- `update()`
- `close()`

각 메서드의 역할을 자세히 살펴보겠습니다.

---

### 1. open(): Reader 초기화

Spring Batch는 Step이 시작되면 등록된 ItemStream의 `open()`을 호출합니다.

JdbcCursorItemReader는 상위 클래스에서 ItemStream 기능을 상속받습니다.

```java
reader.open(executionContext);
```

이때 내부적으로 `doOpen()`이 호출됩니다.

`doOpen()`에서는 JDBC Cursor를 사용하기 위한 초기화 작업을 수행합니다.

```text
open()
   │
   ▼
doOpen()
   │
   ├── initializeConnection()
   │
   └── openCursor()
```

주요 작업은 다음과 같습니다.

1. DataSource에서 Connection을 획득합니다.
2. 필요한 Connection 설정을 적용합니다.
3. PreparedStatement를 생성합니다.
4. SQL 파라미터를 설정합니다.
5. Fetch Size 등 JDBC 옵션을 적용합니다.
6. SQL을 실행하여 ResultSet을 생성합니다.

이 단계가 완료되면 데이터를 읽을 준비가 끝납니다.

여기서 주의할 부분은 **ItemStream의 open()이 read()보다 먼저 호출된다는 점**입니다.

일반적인 Spring Batch Step에서는 Reader가 정상적으로 열려야 데이터를 읽기 시작할 수 있습니다.

---

### 2. initializeConnection(): Connection 획득

JdbcCursorItemReader는 DataSource로부터 Connection을 획득합니다.

개념적으로 다음과 같습니다.

```java
Connection connection =
        dataSource.getConnection();
```

Spring Boot에서 HikariCP를 사용한다면 Connection Pool에서 사용 가능한 Connection을 가져옵니다.

```text
JdbcCursorItemReader
        │
        ▼
DataSource
        │
        ▼
HikariCP Connection Pool
        │
        ▼
Connection 획득
```

여기서 한 가지 주의해야 할 점이 있습니다.

JdbcCursorItemReader가 Connection을 획득할 때 Auto Commit을 항상 false로 설정하는 것은 아닙니다.

`connectionAutoCommit()`을 명시적으로 설정하지 않았다면 기본적으로 DataSource 또는 Connection의 기존 설정을 따릅니다.

따라서 특정 데이터베이스에서 서버 측 커서 스트리밍을 사용하기 위해 Auto Commit 변경이 필요하다면 명시적으로 설정해야 할 수 있습니다.

```java
.connectionAutoCommit(false)
```

다만 해당 설정이 실제로 필요한지는 JDBC 드라이버와 데이터베이스의 커서 동작 조건을 확인하여 결정해야 합니다.

---

### 3. openCursor(): PreparedStatement와 ResultSet 생성

Connection을 획득한 후에는 SQL 실행을 준비합니다.

```java
PreparedStatement statement =
        connection.prepareStatement(sql);
```

이후 SQL 파라미터를 바인딩합니다.

```java
statement.setString(
        1,
        "A%"
);
```

다음으로 Fetch Size와 같은 Statement 설정을 적용합니다.

```java
statement.setFetchSize(10);
```

SQL을 실행합니다.

```java
ResultSet rs =
        statement.executeQuery();
```

이렇게 하면 ResultSet을 획득합니다.

```text
Connection
    │
    ▼
PreparedStatement
    │
    ▼
SQL 실행
    │
    ▼
ResultSet
```

이후 Reader는 ResultSet의 커서를 이동하며 데이터를 읽습니다.

---

### 4. read(): Item 하나 읽기

초기화가 완료되면 Spring Batch는 Reader의 read()를 호출합니다.

```java
Customer customer = reader.read();
```

JdbcCursorItemReader는 상위 클래스의 읽기 기능을 이용하며 내부적으로 `doRead()`를 실행합니다.

```text
read()
   │
   ▼
doRead()
```

`doRead()`는 ResultSet에서 다음 데이터를 읽고 객체로 변환하는 과정을 담당합니다.

---

### 5. doRead(): ResultSet 커서 이동

ResultSet에서 다음 데이터를 읽을 때는 `next()`를 사용합니다.

```java
rs.next();
```

다음 행이 존재하면 true를 반환합니다.

더 이상 행이 없다면 false를 반환합니다.

예를 들어 다음과 같은 ResultSet이 있다고 가정하겠습니다.

```text
ResultSet

ID   FIRST_NAME
----------------
20   Alice20
40   Alice40
60   Alice60
80   Alice80
100  Alice100
```

첫 번째 next() 호출에서 첫 번째 행으로 이동합니다.

```text
ID   FIRST_NAME
----------------
20   Alice20    ← Cursor
40   Alice40
60   Alice60
80   Alice80
100  Alice100
```

두 번째 next() 호출에서는 다음 행으로 이동합니다.

```text
ID   FIRST_NAME
----------------
20   Alice20
40   Alice40    ← Cursor
60   Alice60
80   Alice80
100  Alice100
```

이러한 과정을 반복합니다.

마지막 행까지 읽은 뒤 next()가 false를 반환하면 Reader는 더 이상 읽을 데이터가 없다고 판단합니다.

최종적으로 `read()`가 null을 반환합니다.

---

### 6. readCursor(): ResultSet을 객체로 변환

커서가 다음 행으로 이동한 후에는 해당 데이터를 Java 객체로 변환해야 합니다.

이때 `readCursor()`가 사용됩니다.

JdbcCursorItemReader의 readCursor()는 RowMapper를 이용하여 현재 ResultSet의 행을 Java 객체로 변환합니다.

개념적으로 다음과 같습니다.

```java
Customer customer =
        rowMapper.mapRow(
                resultSet,
                rowNumber
        );
```

예를 들어 현재 ResultSet이 다음 값을 가지고 있다고 가정하겠습니다.

```text
ID = 20

FIRST_NAME = Alice20

LAST_NAME = Family020

BIRTH_DATE = 1990-01-01
```

RowMapper는 다음 Customer 객체를 생성합니다.

```java
Customer customer = new Customer();

customer.setId(20L);

customer.setFirstName("Alice20");

customer.setLastName("Family020");

customer.setBirthDate(
        LocalDate.of(1990, 1, 1)
);
```

이 객체는 JdbcCursorItemReader로 반환됩니다.

그리고 Reader는 Step에 하나의 Item을 반환합니다.

---

### 7. update(): ExecutionContext 상태 저장

JdbcCursorItemReader는 ItemStream을 구현하므로 읽기 상태를 ExecutionContext에 저장할 수 있습니다.

Spring Batch는 체크포인트를 저장하는 시점에 ItemStream의 update()를 호출합니다.

```java
reader.update(executionContext);
```

이때 Reader가 현재까지 읽은 Item의 개수 등을 저장합니다.

예를 들어 다음과 같습니다.

```text
ExecutionContext

customerCursorReader.read.count = 30
```

이 값은 재시작 시 이전에 처리한 위치를 복원하는 데 활용됩니다.

여기서 중요한 점은 `update()`가 호출된다고 해서 그 순간마다 즉시 데이터베이스에 독립적으로 커밋된다고 이해해서는 안 된다는 것입니다.

ExecutionContext의 상태 저장은 Spring Batch의 Step 실행 및 체크포인트 관리와 연결됩니다.

따라서 정상적으로 커밋된 상태를 기준으로 재시작 위치를 복원하게 됩니다.

---

### 8. close(): JDBC 리소스 정리

Step 실행이 종료되면 Spring Batch는 ItemStream의 close()를 호출합니다.

```java
reader.close();
```

이때 내부적으로 `doClose()`가 호출됩니다.

주요 작업은 다음과 같습니다.

```text
close()
   │
   ▼
doClose()
   │
   ├── ResultSet 종료
   │
   ├── PreparedStatement 종료
   │
   └── Connection 반환
```

여기서 Connection을 닫는다는 것은 Connection Pool 환경에서 반드시 물리적 DB 연결을 제거한다는 의미는 아닙니다.

HikariCP를 사용하는 경우 일반적으로 Connection이 Pool로 반환됩니다.

따라서 다른 작업에서 해당 Connection을 재사용할 수 있습니다.

---

### JdbcCursorItemReader의 전체 호출 순서

지금까지 살펴본 내부 실행 과정을 Sequence Diagram으로 정리하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as JdbcCursorItemReader
    participant DataSource
    participant Connection
    participant Statement as PreparedStatement
    participant ResultSet
    participant Mapper as RowMapper

    Step->>Reader: open(ExecutionContext)

    Reader->>DataSource: getConnection()
    DataSource-->>Reader: Connection

    Reader->>Connection: prepareStatement(SQL)
    Connection-->>Reader: PreparedStatement

    Reader->>Statement: queryArguments 바인딩

    Reader->>Statement: setFetchSize()

    Reader->>Statement: executeQuery()
    Statement-->>Reader: ResultSet

    loop 각 Item 읽기
        Step->>Reader: read()

        Reader->>ResultSet: next()

        ResultSet-->>Reader: true

        Reader->>Mapper: mapRow(ResultSet, rowNum)

        Mapper-->>Reader: Customer

        Reader-->>Step: Customer
    end

    Step->>Reader: update(ExecutionContext)

    Step->>Reader: close()

    Reader->>ResultSet: close()
    Reader->>Statement: close()
    Reader->>Connection: close()
```

실제 실행에서는 Chunk마다 읽기와 쓰기, 체크포인트 저장이 반복되므로 위 그림은 JDBC 초기화와 Item 읽기, 리소스 종료의 관계를 이해하기 위한 흐름입니다.

---

### 예제: JdbcCursorItemReader를 이용한 데이터베이스 조회

이번에는 JdbcCursorItemReader를 이용하여 Customer 테이블에서 데이터를 읽고 Chunk 단위로 출력하는 예제를 구현하겠습니다.

#### 구현 요구사항

다음과 같은 작업을 수행하겠습니다.

1. Customer 테이블을 생성합니다.
2. Customer 데이터를 100건 입력합니다.
3. firstName이 A로 시작하는 고객만 조회합니다.
4. lastName, firstName 순서로 정렬합니다.
5. JdbcCursorItemReader를 이용하여 데이터를 읽습니다.
6. BeanPropertyRowMapper로 Customer 객체를 생성합니다.
7. Fetch Size를 10으로 설정합니다.
8. Chunk Size를 10으로 설정합니다.
9. ItemWriter에서 조회 결과를 출력합니다.

예제는 Spring Batch 6.x와 Spring Boot 4.x의 패키지 구조를 기준으로 작성합니다.

#### 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── Customer.java
     │       └── CustomerBatchConfig.java
     │
     └── resources
         ├── application.properties
         ├── schema.sql
         └── data.sql
```

---

### 1. 의존성 설정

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
| spring-boot-starter-batch-jdbc | Spring Batch와 JDBC 기반 JobRepository |
| h2 | 예제용 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 구성 |

운영 환경에서는 H2 대신 PostgreSQL, MySQL, MSSQL 등 실제 사용하는 데이터베이스의 JDBC 드라이버를 적용하면 됩니다.

---

### 2. Customer 테이블 생성

`src/main/resources/schema.sql` 파일을 생성합니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE
);
```

Customer 테이블은 다음 필드를 가집니다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | BIGINT | 고객 식별자 |
| first_name | VARCHAR | 이름 |
| last_name | VARCHAR | 성 |
| birth_date | DATE | 생년월일 |

---

### 3. Customer 데이터 100건 생성

`src/main/resources/data.sql` 파일을 생성합니다.

100개의 INSERT 문을 직접 작성하는 대신 H2에서 제공하는 `SYSTEM_RANGE()`를 이용하겠습니다.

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
        WHEN MOD(X, 20) = 0
        THEN CONCAT('Alice', X)
        ELSE CONCAT('User', X)
    END,
    CONCAT(
        'Family',
        LPAD(CAST(X AS VARCHAR), 3, '0')
    ),
    DATE '1990-01-01'
FROM SYSTEM_RANGE(1, 100);
```

이 SQL은 1부터 100까지의 고객 데이터를 생성합니다.

20의 배수에 해당하는 고객은 이름이 Alice로 시작하도록 구성했습니다.

따라서 다음 5개의 고객이 조회 대상이 됩니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 20 | Alice20 | Family020 |
| 40 | Alice40 | Family040 |
| 60 | Alice60 | Family060 |
| 80 | Alice80 | Family080 |
| 100 | Alice100 | Family100 |

전체 데이터는 100건이지만 `A%` 조건을 만족하는 고객은 5건입니다.

---

### 4. Customer 클래스 생성

조회 결과를 매핑할 Customer 클래스를 생성합니다.

```java
package com.example.batch;

import java.time.LocalDate;

public class Customer {

    private Long id;

    private String firstName;

    private String lastName;

    private LocalDate birthDate;

    public Customer() {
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

    @Override
    public String toString() {
        return "Customer{" +
                "id=" + id +
                ", firstName='" + firstName + '\'' +
                ", lastName='" + lastName + '\'' +
                ", birthDate=" + birthDate +
                '}';
    }
}
```

Customer 클래스에는 기본 생성자와 Setter가 존재합니다.

따라서 BeanPropertyRowMapper를 이용하여 조회 결과를 자동으로 매핑할 수 있습니다.

다만 `LocalDate` 매핑은 Spring JDBC와 사용하는 JDBC 드라이버의 날짜 타입 지원에 영향을 받을 수 있습니다.

H2와 현대적인 Spring JDBC 환경에서는 일반적인 DATE → LocalDate 변환을 지원합니다.

---

### 5. JdbcCursorItemReader Bean 생성

이제 JdbcCursorItemReader를 생성하겠습니다.

```java
@Bean
@StepScope
public JdbcCursorItemReader<Customer> customerCursorReader(
        DataSource dataSource
) {

    return new JdbcCursorItemReaderBuilder<Customer>()
            .name("customerCursorReader")
            .dataSource(dataSource)
            .sql("""
                    SELECT
                        id,
                        first_name,
                        last_name,
                        birth_date
                    FROM customer
                    WHERE first_name LIKE ?
                    ORDER BY
                        last_name,
                        first_name,
                        id
                    """)
            .queryArguments("A%")
            .beanRowMapper(Customer.class)
            .fetchSize(10)
            .saveState(true)
            .build();
}
```

여기서 중요한 설정을 살펴보겠습니다.

#### DataSource 설정

```java
.dataSource(dataSource)
```

Spring Boot가 구성한 DataSource를 전달합니다.

#### SQL 설정

```java
.sql("""
        SELECT
            id,
            first_name,
            last_name,
            birth_date
        FROM customer
        WHERE first_name LIKE ?
        ORDER BY
            last_name,
            first_name,
            id
        """)
```

Customer 테이블에서 이름이 특정 문자열로 시작하는 고객을 조회합니다.

정렬 기준도 명확하게 지정했습니다.

#### 파라미터 설정

```java
.queryArguments("A%")
```

이름이 A로 시작하는 고객을 조회합니다.

#### BeanPropertyRowMapper 설정

```java
.beanRowMapper(Customer.class)
```

조회 결과의 컬럼을 Customer 객체의 프로퍼티에 자동으로 매핑합니다.

#### Fetch Size 설정

```java
.fetchSize(10)
```

JDBC 드라이버에 Fetch Size를 10으로 전달합니다.

#### 상태 저장 설정

```java
.saveState(true)
```

ExecutionContext에 읽기 상태를 저장합니다.

---

### 6. Job과 Step 구성

이제 Reader를 이용하여 Job과 Step을 구성하겠습니다.

```java
package com.example.batch;

import javax.sql.DataSource;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.database.JdbcCursorItemReader;

import org.springframework.batch.infrastructure.item.database.builder.JdbcCursorItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder(
                "customerJob",
                jobRepository
        )
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            JdbcCursorItemReader<Customer> customerCursorReader,
            ItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder(
                "customerStep",
                jobRepository
        )
                .<Customer, Customer>chunk(10)
                .transactionManager(transactionManager)
                .reader(customerCursorReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public JdbcCursorItemReader<Customer> customerCursorReader(
            DataSource dataSource
    ) {

        return new JdbcCursorItemReaderBuilder<Customer>()
                .name("customerCursorReader")
                .dataSource(dataSource)
                .sql("""
                        SELECT
                            id,
                            first_name,
                            last_name,
                            birth_date
                        FROM customer
                        WHERE first_name LIKE ?
                        ORDER BY
                            last_name,
                            first_name,
                            id
                        """)
                .queryArguments("A%")
                .beanRowMapper(Customer.class)
                .fetchSize(10)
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

여기서 Step의 Chunk Size는 10입니다.

```java
.<Customer, Customer>chunk(10)
```

Reader는 Item을 최대 10개씩 읽어 하나의 Chunk로 구성합니다.

ItemWriter는 Chunk에 포함된 Customer 객체를 출력합니다.

---

### 7. Spring Boot 설정

`application.properties` 파일을 생성합니다.

```properties
spring.application.name=spring-batch-jdbc-cursor

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.sql.init.mode=always

spring.batch.jdbc.initialize-schema=always
spring.batch.job.enabled=true
```

이 설정에서는 H2 데이터베이스를 사용합니다.

`spring.sql.init.mode=always`는 schema.sql과 data.sql을 실행하여 예제 테이블 및 데이터를 초기화하기 위한 설정입니다.

`spring.batch.jdbc.initialize-schema=always`는 Spring Batch가 사용하는 JDBC 메타데이터 테이블을 초기화하기 위한 설정입니다.

두 설정은 서로 다른 목적을 가집니다.

#### Spring Boot 실행 클래스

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

이 명령은 Gradle의 bootRun 작업을 실행합니다.

Spring Boot 애플리케이션이 시작되고 Job이 실행되면 Customer 데이터를 조회합니다.

---

### 8. 실행 결과

Customer 테이블에는 총 100건의 데이터가 존재합니다.

하지만 SQL 조건은 다음과 같습니다.

```sql
WHERE first_name LIKE 'A%'
```

따라서 조회 대상은 5건입니다.

예상 출력은 다음과 같습니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer{id=20, firstName='Alice20', lastName='Family020', birthDate=1990-01-01}

WRITE: Customer{id=40, firstName='Alice40', lastName='Family040', birthDate=1990-01-01}

WRITE: Customer{id=60, firstName='Alice60', lastName='Family060', birthDate=1990-01-01}

WRITE: Customer{id=80, firstName='Alice80', lastName='Family080', birthDate=1990-01-01}

WRITE: Customer{id=100, firstName='Alice100', lastName='Family100', birthDate=1990-01-01}
```

여기서 중요한 점이 있습니다.

Chunk Size는 10입니다.

하지만 실제 조회 결과는 5건뿐입니다.

따라서 마지막 Chunk는 5건으로 구성됩니다.

| 항목 | 값 |
|---|---:|
| 전체 Customer 데이터 | 100건 |
| SQL 조건에 일치하는 데이터 | 5건 |
| Fetch Size | 10 |
| Chunk Size | 10 |
| Writer 처리 건수 | 5건 |
| 데이터가 포함된 Chunk | 1개 |

**Chunk Size는 실제 조회한 데이터가 반드시 10건이어야 한다는 의미가 아닙니다.**

Chunk Size보다 적은 데이터가 남아 있더라도 마지막 Chunk를 처리할 수 있습니다.

---

### RowMapper를 직접 구현하는 방법

앞에서는 BeanPropertyRowMapper를 사용했습니다.

이번에는 직접 RowMapper를 구현하는 방법을 살펴보겠습니다.

#### CustomerRowMapper 생성

```java
package com.example.batch;

import java.sql.ResultSet;
import java.sql.SQLException;

import org.springframework.jdbc.core.RowMapper;

public class CustomerRowMapper
        implements RowMapper<Customer> {

    @Override
    public Customer mapRow(
            ResultSet rs,
            int rowNum
    ) throws SQLException {

        Customer customer = new Customer();

        customer.setId(
                rs.getLong("id")
        );

        customer.setFirstName(
                rs.getString("first_name")
        );

        customer.setLastName(
                rs.getString("last_name")
        );

        if (rs.getDate("birth_date") != null) {

            customer.setBirthDate(
                    rs.getDate("birth_date").toLocalDate()
            );
        }

        return customer;
    }
}
```

이제 Builder에서 다음과 같이 설정합니다.

```java
.rowMapper(
        new CustomerRowMapper()
)
```

BeanPropertyRowMapper를 사용하는 방식과 비교하면 다음과 같습니다.

#### 자동 매핑

```java
.beanRowMapper(Customer.class)
```

#### 직접 매핑

```java
.rowMapper(
        new CustomerRowMapper()
)
```

두 방식은 같은 역할을 수행하지만 매핑 규칙을 적용하는 방법이 다릅니다.

실무에서 특정 컬럼의 Null 처리나 타입 변환 규칙이 복잡하다면 직접 RowMapper를 구현하는 방식이 더 명확할 수 있습니다.

---

### JdbcCursorItemReader의 스레드 안전성

JdbcCursorItemReader는 **Thread-Safe하지 않습니다.**

이 특징은 멀티스레드 환경에서 중요한 문제가 될 수 있습니다.

#### 단일 스레드 환경

하나의 스레드만 Reader의 read()를 호출한다고 가정하겠습니다.

```text
Thread 1
    │
    ▼
read()
    │
    ▼
ResultSet.next()
    │
    ▼
Customer 1
    │
    ▼
read()
    │
    ▼
ResultSet.next()
    │
    ▼
Customer 2
```

이 경우 하나의 스레드가 Reader의 상태와 ResultSet의 커서 위치를 순차적으로 관리합니다.

따라서 동시에 여러 스레드가 커서에 접근하는 문제는 발생하지 않습니다.

#### 멀티스레드 환경

이번에는 여러 스레드가 동일한 Reader를 공유한다고 가정하겠습니다.

```mermaid
flowchart TD
    A["Thread 1"] --> C["JdbcCursorItemReader"]
    B["Thread 2"] --> C

    C --> D["공유 ResultSet"]

    D --> E["Cursor Position"]

    E --> F["데이터 중복 또는 누락 가능성"]
```

Thread 1과 Thread 2가 동시에 read()를 호출하면 공유된 Reader 상태와 ResultSet 커서에 경쟁적으로 접근할 수 있습니다.

그 결과 다음과 같은 문제가 발생할 수 있습니다.

- 동일한 데이터가 중복 처리되는 문제
- 일부 데이터가 누락되는 문제
- Reader의 현재 읽기 위치와 실제 Cursor 위치가 일치하지 않는 문제
- ResultSet 접근 과정에서 예외가 발생하는 문제
- ExecutionContext의 재시작 상태가 예상과 달라지는 문제

다만 경쟁 상태가 반드시 두 스레드가 동일한 첫 번째 행을 읽는 형태로 발생하는 것은 아닙니다.

실제 문제는 스레드 실행 순서와 JDBC 드라이버의 ResultSet 구현에 따라 달라질 수 있습니다.

핵심은 **JdbcCursorItemReader가 공유된 커서와 읽기 상태에 대한 동시 접근을 안전하게 보장하지 않는다는 점**입니다.

---

### SynchronizedItemStreamReader를 이용한 동기화

Spring Batch는 스레드 안전성이 보장되지 않는 Reader를 동기화하기 위해 `SynchronizedItemStreamReader`를 제공합니다.

이 클래스는 내부 Reader의 read() 호출을 동기화하는 역할을 담당합니다.

```text
Thread 1 ──┐
           │
           ▼
        synchronized
           │
           ▼
        Reader.read()
           ▲
           │
Thread 2 ──┘
```

한 스레드가 read()를 실행하는 동안 다른 스레드는 동일한 read()에 동시에 진입하지 않도록 제한합니다.

#### Builder를 이용한 설정

```java
@Bean
@StepScope
public SynchronizedItemStreamReader<Customer> synchronizedCustomerReader(
        JdbcCursorItemReader<Customer> customerCursorReader
) {

    return new SynchronizedItemStreamReaderBuilder<Customer>()
            .delegate(customerCursorReader)
            .build();
}
```

여기서 delegate는 실제 데이터를 읽는 JdbcCursorItemReader입니다.

SynchronizedItemStreamReader는 delegate의 read() 호출을 동기화합니다.

하지만 여기서 중요한 문제가 있습니다.

**read()만 동기화한다고 해서 멀티스레드 환경의 재시작 안정성과 전체 데이터 처리의 정확성이 자동으로 보장되는 것은 아닙니다.**

여러 스레드가 서로 다른 Item을 읽고 처리하는 과정에서 완료 순서가 달라질 수 있기 때문입니다.

특히 일부 Item의 재처리가 문제가 되는 배치에서는 SynchronizedItemStreamReader를 사용하더라도 재시작 가능성이 제한될 수 있습니다.

따라서 대용량 데이터를 병렬로 처리하려는 목적이라면 하나의 Cursor Reader를 공유하기보다 Partitioning 등을 이용하여 처리 범위를 분리하는 방법도 고려해야 합니다.

---

### JdbcCursorItemReader의 Connection과 트랜잭션

JdbcCursorItemReader는 기본적으로 Cursor를 위한 별도의 Connection을 사용합니다.

이는 중요한 특징입니다.

예를 들어 다음과 같은 Step이 있다고 가정하겠습니다.

```text
JdbcCursorItemReader
        │
        ▼
ItemProcessor
        │
        ▼
JdbcBatchItemWriter
```

Reader는 데이터를 조회합니다.

Writer는 데이터베이스에 데이터를 저장하거나 업데이트합니다.

이때 Reader와 Writer가 반드시 동일한 Connection을 사용하는 것은 아닙니다.

기본적인 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["JdbcCursorItemReader"]
    A --> C["ItemWriter"]

    B --> D["Cursor Connection"]

    C --> E["Chunk Transaction Connection"]

    D --> F["Database"]
    E --> F
```

Cursor Connection은 ResultSet을 유지하기 위해 사용됩니다.

반면 Writer는 Chunk 트랜잭션에 참여하는 Connection을 사용할 수 있습니다.

따라서 Writer의 트랜잭션이 롤백되더라도 Reader가 사용하던 Cursor 자체가 동일하게 롤백된다고 이해해서는 안 됩니다.

Spring Batch는 이러한 차이를 고려하여 Chunk의 버퍼링과 재시작 상태를 관리합니다.

---

### useSharedExtendedConnection()

JdbcCursorItemReader는 다음 옵션을 제공합니다.

```java
.useSharedExtendedConnection(false)
```

기본값은 false입니다.

false인 경우 Cursor는 기본적으로 별도의 Connection에서 열립니다.

반면 true로 설정하면 Cursor Connection을 Step의 다른 처리와 공유할 수 있습니다.

```java
.useSharedExtendedConnection(true)
```

하지만 이 옵션을 사용하려면 추가적인 조건이 필요합니다.

대표적으로 다음 사항을 고려해야 합니다.

- ExtendedConnectionDataSourceProxy 사용
- JDBC 드라이버의 HOLD_CURSORS_OVER_COMMIT 지원
- DBMS의 Cursor 유지 기능
- 트랜잭션 및 Connection 관리 정책

따라서 단순히 Connection을 하나만 사용하고 싶다는 이유로 true로 변경하는 것은 적절하지 않습니다.

특히 운영 환경에서는 DBMS와 JDBC 드라이버의 지원 여부를 확인해야 합니다.

---

### ExecutionContext를 이용한 재시작

JdbcCursorItemReader는 읽은 Item의 위치를 ExecutionContext에 저장할 수 있습니다.

예를 들어 총 100개의 데이터를 읽는다고 가정하겠습니다.

Chunk Size는 10입니다.

```text
Chunk 1
Item 1 ~ 10
COMMIT

Chunk 2
Item 11 ~ 20
COMMIT

Chunk 3
Item 21 ~ 30
ERROR
```

Chunk 1과 Chunk 2는 정상적으로 완료되었습니다.

따라서 마지막으로 커밋된 읽기 위치는 20입니다.

재시작 시 Reader는 이전 상태를 복원할 수 있습니다.

```text
ExecutionContext

read.count = 20
       │
       ▼
Reader 재시작
       │
       ▼
ResultSet 위치 복원
       │
       ▼
Item 21부터 다시 읽기
```

여기서 중요한 것은 **JdbcCursorItemReader의 재시작이 반드시 SQL에 OFFSET을 추가해서 실행되는 방식은 아니라는 점**입니다.

일반적으로 SQL을 다시 실행하여 ResultSet을 열고 저장된 읽기 위치까지 커서를 이동합니다.

JDBC 드라이버가 지원하는 경우 `ResultSet.absolute()`를 이용하여 이동할 수도 있습니다.

그렇지 않은 경우에는 ResultSet.next()를 반복하여 해당 위치로 이동할 수 있습니다.

---

### driverSupportsAbsolute()

JdbcCursorItemReader는 다음 옵션을 제공합니다.

```java
.driverSupportsAbsolute(true)
```

이 옵션은 JDBC 드라이버가 `ResultSet.absolute()`를 지원하는지 설정합니다.

`ResultSet.absolute()`는 지정된 행 번호로 커서를 이동시키는 기능입니다.

예를 들어 다음과 같습니다.

```java
resultSet.absolute(1000);
```

이를 지원하는 ResultSet에서는 특정 위치로 이동하는 작업이 효율적일 수 있습니다.

Spring Batch는 재시작 시 이러한 기능을 활용할 수 있습니다.

하지만 모든 JDBC 드라이버와 ResultSet 설정이 absolute()를 지원하는 것은 아닙니다.

따라서 사용 중인 JDBC 드라이버의 기능을 확인한 뒤 설정해야 합니다.

---

### JdbcCursorItemReader의 주요 설정 비교

지금까지 살펴본 API를 한 번 더 정리하겠습니다.

| API | 주요 목적 | 주의사항 |
|---|---|---|
| name | 상태 정보 식별 | 고유한 이름 권장 |
| dataSource | DB Connection 획득 | Pool 사용량 고려 |
| sql | 조회 SQL | 안정적인 정렬 필요 |
| queryArguments | 파라미터 바인딩 | 순서 및 타입 확인 |
| rowMapper | 직접 객체 변환 | Cursor 이동 금지 |
| beanRowMapper | 자동 객체 변환 | 프로퍼티 매핑 규칙 확인 |
| fetchSize | JDBC Fetch 힌트 | 드라이버마다 동작 다름 |
| maxItemCount | 읽기 개수 제한 | SQL LIMIT와 구분 |
| currentItemCount | 현재 읽기 위치 | 테이블 ID가 아님 |
| maxRows | ResultSet 행 수 제한 | Fetch Size와 구분 |
| queryTimeout | SQL 실행 시간 제한 | Socket Timeout과 구분 |
| saveState | 재시작 상태 저장 | 상태 정보 일관성 중요 |
| driverSupportsAbsolute | 커서 위치 복원 최적화 | 드라이버 지원 확인 |
| verifyCursorPosition | 커서 위치 검증 | RowMapper의 Cursor 변경 감지 |
| useSharedExtendedConnection | Connection 공유 | DBMS 및 Proxy 조건 필요 |

---

### 실무에서의 활용

JdbcCursorItemReader를 운영 환경에서 사용할 때는 단순히 Cursor로 데이터를 읽는 것뿐 아니라 Connection 사용량, SQL 정렬, Fetch Size, 재시작, 스레드 안전성 등을 함께 고려해야 합니다.

#### 1. Fetch Size와 Chunk Size를 독립적으로 최적화

Fetch Size와 Chunk Size는 목적이 다릅니다.

Fetch Size는 JDBC 데이터 전송에 영향을 줍니다.

Chunk Size는 처리 및 커밋 단위에 영향을 줍니다.

따라서 두 값을 무조건 동일하게 설정하기보다 각각의 성능을 측정하는 것이 좋습니다.

예를 들어 다음과 같은 조합을 비교할 수 있습니다.

| Fetch Size | Chunk Size |
|---:|---:|
| 100 | 100 |
| 500 | 100 |
| 1000 | 100 |
| 1000 | 500 |

이때 전체 처리 시간뿐 아니라 Heap 사용량, GC 횟수, DB Connection 점유 시간, Writer 처리 시간 등을 함께 비교하는 것이 좋습니다.

#### 2. JDBC 드라이버의 실제 Cursor 동작 확인

JdbcCursorItemReader를 사용한다고 해서 자동으로 서버 측 Cursor가 활성화되는 것은 아닙니다.

PostgreSQL과 MySQL 등은 JDBC 드라이버의 스트리밍 관련 설정이 다릅니다.

예를 들어 PostgreSQL에서는 서버 측 Cursor Fetch를 위해 Auto Commit 관련 조건을 고려해야 합니다.

MySQL에서는 드라이버의 Cursor Fetch 설정이 중요합니다.

따라서 사용하는 DBMS와 JDBC 드라이버에 맞는 설정을 적용해야 합니다.

#### 3. 장시간 Connection 점유에 따른 Pool 부족 방지

Cursor Reader는 ResultSet을 유지하는 동안 Connection을 점유할 수 있습니다.

예를 들어 HikariCP의 최대 Connection 수가 10개라고 가정하겠습니다.

동시에 여러 Cursor Reader가 실행된다면 Connection Pool의 가용 Connection이 감소할 수 있습니다.

이후 Writer나 다른 애플리케이션에서 Connection을 요청할 때 대기 시간이 증가할 수 있습니다.

따라서 다음 요소를 함께 고려해야 합니다.

- 동시에 실행하는 Job 수
- Cursor Reader가 점유하는 Connection 수
- Writer의 Connection 사용량
- HikariCP 최대 Pool 크기
- Connection 획득 대기 시간
- SQL 및 트랜잭션 실행 시간

#### 4. SQL의 정렬 순서를 안정적으로 유지

JdbcCursorItemReader는 재시작 시 저장된 읽기 위치를 이용할 수 있습니다.

하지만 이전 실행과 재시작 실행의 SQL 결과 순서가 달라지면 문제가 발생할 수 있습니다.

예를 들어 다음 SQL을 사용한다고 가정하겠습니다.

```sql
SELECT *
FROM customer;
```

ORDER BY가 없습니다.

이 경우 SQL 결과의 순서는 보장되지 않습니다.

따라서 재시작 시 이전에 읽었던 위치가 같은 Customer를 의미한다고 보장할 수 없습니다.

가능하다면 다음과 같이 고유한 정렬 기준을 지정하는 것이 좋습니다.

```sql
SELECT *
FROM customer
ORDER BY id;
```

다만 ORDER BY를 설정하더라도 실행 중 데이터가 추가되거나 삭제되면 위치 기반 재시작에 영향을 줄 수 있습니다.

#### 5. RowMapper에서 ResultSet.next()를 호출하지 않기

RowMapper는 현재 ResultSet의 행을 Java 객체로 변환하는 역할을 담당합니다.

따라서 RowMapper 내부에서 ResultSet.next()를 호출해서는 안 됩니다.

잘못된 예제는 다음과 같습니다.

```java
.rowMapper((rs, rowNum) -> {

    rs.next();

    Customer customer = new Customer();

    customer.setId(
            rs.getLong("id")
    );

    return customer;
})
```

이 경우 Reader가 관리하는 Cursor 위치와 실제 ResultSet 위치가 달라질 수 있습니다.

따라서 일부 데이터가 누락되거나 예외가 발생할 수 있습니다.

`verifyCursorPosition()`은 이러한 문제를 검증하는 데 도움이 됩니다.

#### 6. 재시작 시 데이터 정합성 검증

JdbcCursorItemReader는 현재 읽기 위치를 저장할 수 있지만 입력 데이터 자체를 고정하지는 않습니다.

예를 들어 READY 상태의 데이터를 조회한 뒤 DONE으로 변경하는 배치가 있다고 가정하겠습니다.

```sql
SELECT *
FROM customer
WHERE status = 'READY'
ORDER BY id;
```

이후 Writer가 다음과 같이 상태를 변경합니다.

```sql
UPDATE customer
SET status = 'DONE'
WHERE id = ?;
```

배치가 재시작될 때는 READY 상태의 데이터 집합이 이전 실행과 달라져 있을 수 있습니다.

이 경우 기존에 저장한 Item 위치를 그대로 적용하면 일부 데이터가 누락될 가능성이 있습니다.

따라서 조회 대상이 변경되는 배치에서는 단순한 위치 기반 재시작에 의존하지 않도록 주의해야 합니다.

#### 7. 처리 대상 데이터의 범위를 미리 확정

정산이나 데이터 이관처럼 처리 대상이 명확해야 하는 작업에서는 배치 시작 시 처리 범위를 확정하는 방법을 고려할 수 있습니다.

예를 들어 다음과 같습니다.

```sql
SELECT *
FROM customer
WHERE id <= ?
ORDER BY id;
```

여기서 최대 ID는 배치 시작 시점에 확정한 값입니다.

이렇게 하면 실행 중 새로 추가된 데이터가 처리 대상에 포함되는 문제를 줄일 수 있습니다.

다만 기존 행의 수정이나 삭제까지 방지하는 것은 아니므로 추가적인 데이터 정합성 정책이 필요할 수 있습니다.

#### 8. 멀티스레드 환경에서는 Reader 공유를 신중하게 결정

JdbcCursorItemReader는 Thread-Safe하지 않습니다.

따라서 여러 스레드가 하나의 Reader를 공유하도록 구성하면 Cursor 위치와 상태 정보에 경쟁 조건이 발생할 수 있습니다.

SynchronizedItemStreamReader를 이용하여 read()를 동기화할 수 있지만, 병렬 처리와 재시작 안정성을 모두 자동으로 해결하지는 않습니다.

대량 데이터의 병렬 처리가 필요하다면 Partitioning을 이용하여 각 Step이 독립적인 Reader와 조회 범위를 가지도록 설계하는 방법이 더 적합할 수 있습니다.

#### 9. SQL 조회 성능과 RowMapper 처리 성능을 분리하여 측정

배치 처리 속도가 느리다고 해서 SQL이 반드시 병목인 것은 아닙니다.

예를 들어 다음과 같은 상황이 있을 수 있습니다.

```text
SQL 실행: 0.5초

10000건 Fetch: 1초

RowMapper 변환: 3초

ItemProcessor: 5초

ItemWriter: 10초
```

이 경우 실제 병목은 Writer일 가능성이 높습니다.

따라서 Reader의 Fetch Size만 조정해도 전체 처리 시간이 크게 개선되지 않을 수 있습니다.

실무에서는 SQL 실행 시간, 데이터 Fetch 시간, 객체 매핑 시간, Processor 처리 시간, Writer 처리 시간을 구분하여 측정하는 것이 좋습니다.

#### 10. Connection Timeout과 Query Timeout 구분

Cursor Reader는 Connection을 오래 유지할 수 있으므로 Timeout 설정이 중요합니다.

하지만 다음 개념을 구분해야 합니다.

| Timeout | 설명 |
|---|---|
| Connection Timeout | Connection 획득 또는 연결 대기 |
| Socket Timeout | 네트워크 I/O 응답 대기 |
| Query Timeout | SQL 실행 대기 |
| Transaction Timeout | 트랜잭션 실행 시간 제한 |

예를 들어 다음 설정은 SQL 실행 시간 제한과 관련됩니다.

```java
.queryTimeout(60)
```

하지만 이 값을 60으로 설정한다고 해서 배치 전체 실행 시간이 60초로 제한되는 것은 아닙니다.

실제 동작은 JDBC 드라이버와 데이터베이스 설정에 따라 달라질 수 있습니다.

#### 11. Reader와 Writer의 Connection 공유 여부 확인

JdbcCursorItemReader는 기본적으로 Cursor를 별도의 Connection에서 열 수 있습니다.

따라서 Writer에서 데이터를 수정하더라도 Reader의 조회 결과와 항상 동일한 트랜잭션 관점을 공유하지는 않습니다.

이러한 차이는 다음과 같은 작업에서 중요할 수 있습니다.

- 조회한 주문의 상태를 변경하는 작업
- 정산 대상 거래를 처리 완료 상태로 변경하는 작업
- 조회 중 다른 트랜잭션에서 데이터를 수정하는 작업
- 실패한 Chunk를 재처리하는 작업

따라서 Reader와 Writer의 트랜잭션 경계와 DB 격리 수준을 함께 고려해야 합니다.

#### 12. 대용량 처리에서는 재시작 비용도 측정

Cursor Reader는 재시작 시 SQL을 다시 실행하고 이전 읽기 위치까지 이동해야 할 수 있습니다.

예를 들어 100만 건 중 90만 건까지 처리한 뒤 실패했다고 가정하겠습니다.

재시작할 때 이전 위치까지 커서를 이동해야 한다면 상당한 비용이 발생할 수 있습니다.

`driverSupportsAbsolute()`를 활용하면 일부 JDBC 드라이버에서 위치 이동을 최적화할 수 있습니다.

하지만 이 기능의 실제 성능과 지원 여부는 DBMS 및 JDBC 드라이버에 따라 달라집니다.

따라서 매우 큰 데이터 집합에서는 재시작 시간도 성능 측정 대상에 포함하는 것이 좋습니다.

---

### JdbcCursorItemReader와 JdbcPagingItemReader의 차이

두 Reader는 모두 JDBC 기반으로 데이터를 읽지만 조회 방식이 다릅니다.

| 구분 | JdbcCursorItemReader | JdbcPagingItemReader |
|---|---|---|
| 조회 방식 | Cursor | Paging |
| SQL 실행 | 일반적으로 Cursor를 열 때 실행 | 페이지마다 실행 |
| 결과 관리 | ResultSet | 페이지별 결과 |
| 데이터 반환 | Item 하나 | Item 하나 |
| 주요 설정 | Fetch Size | Page Size |
| Connection | Cursor 유지 동안 점유 | 페이지 조회 및 트랜잭션에 따라 사용 |
| 메모리 사용 | JDBC Fetch 구현에 영향 | Page Size에 영향 |
| 재시작 | 현재 읽기 위치 복원 | 정렬 키와 읽기 위치 활용 |
| 멀티스레드 | 공유 Reader 사용 주의 | 구성과 상태 관리에 따라 주의 |
| 주요 위험 | 긴 Connection 점유 | 조회 대상 변경 및 정렬 문제 |

Cursor 방식은 하나의 ResultSet을 순차적으로 소비하는 데 적합합니다.

Paging 방식은 데이터를 일정한 크기로 나누어 여러 번 조회하는 데 적합합니다.

어느 방식이 더 유리한지는 데이터량, SQL 실행 비용, DB Connection 제약, 데이터 변경 가능성, 재시작 요구사항에 따라 달라집니다.

---

### 전체 구조 정리

지금까지 살펴본 JdbcCursorItemReader의 처리 과정을 하나의 구조로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ItemStream.open()"]

    C --> D["JdbcCursorItemReader"]

    D --> E["DataSource"]

    E --> F["Connection"]

    F --> G["PreparedStatement"]

    G --> H["SQL 실행"]

    H --> I["ResultSet"]

    I --> J["ResultSet.next()"]

    J --> K["RowMapper"]

    K --> L["Customer 객체"]

    L --> M["Input Chunk"]

    M --> N["ItemProcessor"]

    N --> O["ItemWriter"]

    O --> P["Transaction Commit"]

    P --> Q["ExecutionContext 상태 저장"]

    Q --> R{"다음 Item 존재?"}

    R -->|"예"| J

    R -->|"아니요"| S["ItemStream.close()"]

    S --> T["JDBC 리소스 해제"]
```

이 구조에서 중요한 역할을 다시 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JdbcCursorItemReader | Cursor 기반 데이터 조회 |
| DataSource | DB Connection 제공 |
| Connection | 데이터베이스 연결 |
| PreparedStatement | SQL 실행 준비 |
| ResultSet | SQL 조회 결과 관리 |
| RowMapper | ResultSet의 행을 객체로 변환 |
| ItemStream | Reader의 열기, 상태 저장, 종료 |
| ExecutionContext | 재시작 상태 관리 |
| Chunk | Item 처리 및 트랜잭션 단위 |
| ItemWriter | 최종 데이터 처리 |

핵심은 JdbcCursorItemReader가 JDBC Cursor의 생성부터 종료까지 관리하면서, `read()` 호출마다 ResultSet의 다음 행을 Java 객체로 변환하여 반환한다는 점입니다.

---

### 정리

Spring Batch의 `JdbcCursorItemReader`는 JDBC의 ResultSet을 이용하여 데이터베이스 데이터를 Cursor 방식으로 읽는 ItemReader 구현체입니다.

JdbcCursorItemReader는 Reader가 열리는 과정에서 DataSource로부터 Connection을 획득하고 PreparedStatement를 생성합니다.

이후 SQL을 실행하여 ResultSet을 생성합니다.

Step에서 `read()`가 호출되면 ResultSet의 `next()`를 이용하여 다음 행으로 이동합니다.

그리고 RowMapper를 이용하여 현재 행을 Java 객체로 변환한 뒤 하나의 Item으로 반환합니다.

이러한 과정이 Chunk Size만큼 반복되면 ItemWriter에서 데이터를 처리합니다.

또한 JdbcCursorItemReader는 ItemStream을 기반으로 동작하므로 open(), update(), close()를 통해 리소스와 상태 정보를 관리할 수 있습니다.

ExecutionContext에는 현재 읽기 위치가 저장되며, 배치가 실패한 경우 저장된 위치를 이용하여 재시작할 수 있습니다.

JdbcCursorItemReader는 `JdbcCursorItemReaderBuilder`를 통해 간단하게 생성할 수 있습니다.

대표적인 설정에는 DataSource, SQL, Query Arguments, RowMapper, Fetch Size, Max Item Count, Current Item Count 등이 있습니다.

특히 BeanPropertyRowMapper를 사용하면 별도의 RowMapper를 직접 구현하지 않고도 SQL 조회 결과를 JavaBean에 자동으로 매핑할 수 있습니다.

하지만 실제 운영 환경에서는 몇 가지 중요한 사항을 고려해야 합니다.

첫 번째로 JdbcCursorItemReader는 Thread-Safe하지 않습니다.

따라서 여러 스레드가 동일한 Reader를 공유하는 경우 Cursor 상태에 대한 동시 접근 문제가 발생할 수 있습니다.

두 번째로 Fetch Size는 Chunk Size와 다른 개념입니다.

Fetch Size는 JDBC 드라이버의 데이터 전송에 영향을 주고, Chunk Size는 Spring Batch의 처리 및 커밋 단위를 결정합니다.

따라서 두 값이 반드시 같아야 하는 것은 아닙니다.

세 번째로 JdbcCursorItemReader는 기본적으로 Cursor를 위한 별도의 Connection을 사용하며, ResultSet을 유지하는 동안 Connection을 점유할 수 있습니다.

따라서 Connection Pool과 Timeout, 트랜잭션 관리 정책을 함께 고려해야 합니다.

네 번째로 재시작 시에는 SQL의 정렬 순서와 조회 대상 데이터의 안정성이 중요합니다.

ExecutionContext에 읽기 위치가 저장되어 있더라도 SQL 결과 순서가 변경되면 데이터가 중복 처리되거나 누락될 수 있습니다.

따라서 안정적인 대용량 배치를 구축하려면 단순히 JdbcCursorItemReader의 API를 설정하는 것뿐 아니라 **JDBC Cursor의 내부 동작, Connection 관리, Fetch Size, 트랜잭션 경계, 재시작 정책을 함께 이해해야 합니다.**

#### 한 줄 요약

**JdbcCursorItemReader는 DataSource에서 Connection을 획득하여 SQL을 실행하고 ResultSet의 Cursor를 순차적으로 이동하면서 RowMapper를 통해 각 행을 Java 객체로 변환하여 반환하는 Spring Batch의 JDBC 기반 ItemReader이며, 대용량 데이터 처리 시 Fetch Size, Connection 점유, 스레드 안전성, 재시작 정합성을 함께 고려해야 합니다.**

## JpaCursorItemReader


### Spring Batch JpaCursorItemReader의 개념과 내부 동작 및 JPA 기반 Cursor 처리

Spring Batch는 데이터베이스에 저장된 대량의 데이터를 읽고 처리하기 위해 다양한 ItemReader 구현체를 제공합니다.

대표적으로 JDBC 기반의 `JdbcCursorItemReader`, `JdbcPagingItemReader`와 JPA 기반의 `JpaCursorItemReader`, `JpaPagingItemReader`가 있습니다.

이 중 `JpaCursorItemReader`는 JPA의 `EntityManager`와 `Query.getResultStream()`을 이용하여 데이터베이스 조회 결과를 순차적으로 읽는 ItemReader입니다.

앞서 살펴본 `JdbcCursorItemReader`는 JDBC의 `Connection`, `PreparedStatement`, `ResultSet`을 이용하여 데이터를 읽었습니다.

반면 JpaCursorItemReader는 이러한 JDBC 구성 요소를 직접 다루지 않습니다.

대신 JPA의 EntityManager를 통해 JPQL을 실행하고, 조회 결과를 Stream으로 전달받아 처리합니다.

예를 들어 다음과 같은 고객 데이터가 있다고 가정하겠습니다.

| ID | FIRST_NAME | LAST_NAME | BIRTH_DATE |
|---:|---|---|---|
| 1 | Alice | Kim | 1990-01-01 |
| 2 | Brian | Lee | 1991-02-01 |
| 3 | Andrew | Park | 1992-03-01 |
| 4 | David | Choi | 1993-04-01 |
| 5 | Amy | Jung | 1994-05-01 |

JpaCursorItemReader는 다음과 같은 JPQL을 이용하여 데이터를 조회할 수 있습니다.

```java
String jpql = """
        SELECT c
        FROM Customer c
        WHERE c.firstName LIKE :firstName
        ORDER BY c.id
        """;
```

여기서 `Customer`는 데이터베이스 테이블 이름이 아니라 JPA 엔티티 이름입니다.

`firstName` 역시 데이터베이스 컬럼명이 아니라 Customer 엔티티의 프로퍼티 이름입니다.

그리고 `:firstName`은 JPQL에서 사용하는 이름 기반 바인딩 파라미터입니다.

해당 파라미터에 `"A%"`를 전달하면 이름이 A로 시작하는 고객을 조회할 수 있습니다.

조회 결과는 다음과 같이 처리됩니다.

```text
Database
    │
    ▼
EntityManager
    │
    ▼
JPQL 실행
    │
    ▼
Query.getResultStream()
    │
    ▼
Iterator
    │
    ├── read() → Customer 1
    │
    ├── read() → Customer 3
    │
    └── read() → Customer 5
```

이렇게 읽은 Customer 객체는 Spring Batch의 Chunk 처리 구조에 전달됩니다.

이번에는 JpaCursorItemReader의 기본 개념부터 내부 구조, 주요 API, EntityManager의 역할, JPQL 실행 과정, Stream 기반 조회, 실제 구현 예제, JdbcCursorItemReader와의 차이, 대용량 데이터 처리 시 주의사항까지 자세히 살펴보겠습니다.

---

### 개념

#### JpaCursorItemReader란?

`JpaCursorItemReader<T>`는 JPA의 `Query.getResultStream()`을 이용하여 조회 결과를 순차적으로 읽는 Spring Batch의 ItemReader 구현체입니다.

Spring Batch 4.3 버전부터 제공되었으며, 기존에 JDBC 기반으로 사용하던 Cursor 방식의 데이터 처리를 JPA 환경에서도 사용할 수 있도록 지원합니다.

기본적인 특징은 다음과 같습니다.

| 구분 | 설명 |
|---|---|
| 구현체 | JpaCursorItemReader |
| 최초 지원 | Spring Batch 4.3 |
| 데이터 접근 기술 | JPA |
| 쿼리 언어 | JPQL |
| 핵심 구성 요소 | EntityManagerFactory |
| 쿼리 실행 | EntityManager |
| 결과 조회 | Query.getResultStream() |
| 데이터 접근 | Iterator |
| 반환 타입 | Java 객체 |
| 상태 관리 | ExecutionContext |
| 재시작 | 지원 |
| 스레드 안전성 | 보장하지 않음 |

JpaCursorItemReader는 크게 세 단계로 동작합니다.

첫 번째로 EntityManager를 생성합니다.

두 번째로 EntityManager를 이용하여 JPQL을 실행하고 결과 Stream을 준비합니다.

세 번째로 Stream의 Iterator에서 데이터를 하나씩 가져와 반환합니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["JpaCursorItemReader"]

    B --> C["EntityManagerFactory"]

    C --> D["EntityManager 생성"]

    D --> E["JPQL Query 생성"]

    E --> F["Query.getResultStream()"]

    F --> G["Iterator"]

    G --> H["Customer 객체 반환"]

    H --> I["Input Chunk"]

    I --> J["ItemProcessor"]

    J --> K["ItemWriter"]
```

이러한 구조에서는 개발자가 JDBC의 ResultSet을 직접 다룰 필요가 없습니다.

JPA 구현체가 JPQL을 SQL로 변환하고 조회 결과를 엔티티 객체로 매핑하기 때문입니다.

---

### 왜 JpaCursorItemReader를 사용하는가?

#### 1. JPA 기반 애플리케이션에서 Cursor 방식을 사용하기 위해

JPA를 사용하는 애플리케이션에서는 일반적으로 EntityManager나 Spring Data JPA Repository를 통해 데이터를 조회합니다.

예를 들어 다음과 같은 코드를 사용할 수 있습니다.

```java
List<Customer> customers = entityManager
        .createQuery(
                "SELECT c FROM Customer c",
                Customer.class
        )
        .getResultList();
```

이 코드는 조회 결과를 List 형태로 반환합니다.

데이터가 적다면 편리하지만, 조회 결과가 수십만 건 이상이라면 많은 엔티티 객체가 메모리에 생성될 수 있습니다.

대량 데이터를 처리하는 배치에서는 이러한 구조가 문제가 될 수 있습니다.

JPA에서는 `getResultStream()`을 이용하여 조회 결과를 Stream 형태로 가져올 수 있습니다.

```java
Stream<Customer> stream = entityManager
        .createQuery(
                "SELECT c FROM Customer c",
                Customer.class
        )
        .getResultStream();
```

JpaCursorItemReader는 이러한 기능을 Spring Batch의 ItemReader 구조에 연결합니다.

다만 `getResultStream()`이 실제로 데이터를 점진적으로 가져오는지는 JPA 구현체에 따라 달라집니다.

#### 2. JDBC 코드를 직접 작성하지 않기 위해

JDBC 기반 조회에서는 다음 작업이 필요합니다.

```text
DataSource
    │
    ▼
Connection
    │
    ▼
PreparedStatement
    │
    ▼
ResultSet
    │
    ▼
RowMapper
    │
    ▼
Customer 객체
```

반면 JPA에서는 EntityManager가 이러한 작업을 추상화합니다.

```text
EntityManagerFactory
    │
    ▼
EntityManager
    │
    ▼
JPQL
    │
    ▼
Query
    │
    ▼
Customer 엔티티
```

따라서 객체와 데이터베이스 컬럼의 매핑 관계를 엔티티에 정의하면 별도의 RowMapper를 작성하지 않아도 됩니다.

#### 3. 기존 JPA 엔티티를 재사용하기 위해

이미 애플리케이션에서 Customer 엔티티를 사용하고 있다면 JpaCursorItemReader에서도 해당 엔티티를 활용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Entity
@Table(name = "customer")
public class Customer {

    @Id
    private Long id;

    @Column(name = "first_name")
    private String firstName;
}
```

이러한 매핑 정보가 존재한다면 JPQL을 통해 데이터를 조회할 수 있습니다.

```java
String jpql = """
        SELECT c
        FROM Customer c
        WHERE c.firstName LIKE :firstName
        """;
```

결과적으로 JPA 기반 도메인 모델을 배치 처리에서도 활용할 수 있습니다.

---

### JpaCursorItemReader와 JdbcCursorItemReader의 차이

두 Reader는 모두 Cursor 기반으로 데이터를 순차적으로 읽습니다.

하지만 데이터에 접근하는 기술과 객체를 생성하는 방식이 다릅니다.

#### JdbcCursorItemReader

```text
Spring Batch Step
       │
       ▼
JdbcCursorItemReader
       │
       ▼
DataSource
       │
       ▼
PreparedStatement
       │
       ▼
ResultSet.next()
       │
       ▼
RowMapper
       │
       ▼
Customer 객체
```

JdbcCursorItemReader는 JDBC의 ResultSet을 직접 사용합니다.

따라서 각 행을 Java 객체로 변환하기 위한 RowMapper가 필요합니다.

#### JpaCursorItemReader

```text
Spring Batch Step
       │
       ▼
JpaCursorItemReader
       │
       ▼
EntityManagerFactory
       │
       ▼
EntityManager
       │
       ▼
Query.getResultStream()
       │
       ▼
Iterator.next()
       │
       ▼
Customer 엔티티
```

JpaCursorItemReader는 JPA의 객체 매핑 기능을 이용합니다.

따라서 별도의 RowMapper가 필요하지 않습니다.

#### 비교

| 구분 | JdbcCursorItemReader | JpaCursorItemReader |
|---|---|---|
| 데이터 접근 | JDBC | JPA |
| 쿼리 | SQL | JPQL |
| 핵심 객체 | ResultSet | EntityManager, Query |
| 결과 조회 | ResultSet.next() | Iterator.next() |
| 객체 매핑 | RowMapper | JPA 구현체 |
| 설정 객체 | DataSource | EntityManagerFactory |
| Fetch Size | Reader API에서 설정 | JPA 구현체 및 Query Hint 등에 따라 설정 |
| 영속성 컨텍스트 | 없음 | 있음 |
| 재시작 | 지원 | 지원 |
| 스레드 안전성 | 보장하지 않음 | 보장하지 않음 |

두 Reader 모두 데이터를 순차적으로 처리하지만, JPA에서는 영속성 컨텍스트가 추가로 관여한다는 점이 중요합니다.

---

### JpaCursorItemReader의 내부 구조

JpaCursorItemReader의 주요 구성 요소는 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| EntityManagerFactory | EntityManager 생성 |
| EntityManager | JPA 쿼리 생성 및 엔티티 관리 |
| Query | JPQL 실행 |
| Result Stream | 조회 결과를 Stream 형태로 제공 |
| Iterator | Stream에서 다음 Item 조회 |
| ExecutionContext | Reader의 현재 읽기 위치 저장 |

이러한 구성 요소는 다음과 같이 연결됩니다.

```mermaid
flowchart TD
    A["JpaCursorItemReader"] --> B["EntityManagerFactory"]

    B --> C["EntityManager"]

    C --> D["createQuery()"]

    D --> E["JPQL Query"]

    E --> F["getResultStream()"]

    F --> G["Stream Iterator"]

    G --> H["hasNext()"]

    H --> I{"다음 데이터 존재?"}

    I -->|"예"| J["next()"]

    J --> K["Customer 반환"]

    I -->|"아니요"| L["null 반환"]
```

여기서 EntityManagerFactory와 EntityManager의 역할을 구분해야 합니다.

---

### EntityManagerFactory와 EntityManager

#### EntityManagerFactory란?

`EntityManagerFactory`는 EntityManager를 생성하는 팩토리입니다.

일반적으로 Spring Boot에서 JPA를 구성하면 EntityManagerFactory가 Bean으로 등록됩니다.

JpaCursorItemReader는 이 객체를 전달받아 사용합니다.

```java
.entityManagerFactory(entityManagerFactory)
```

EntityManagerFactory는 EntityManager를 생성하고 JPA의 메타데이터와 설정을 관리합니다.

일반적으로 애플리케이션 전체에서 재사용할 수 있도록 관리됩니다.

#### EntityManager란?

`EntityManager`는 JPA 엔티티의 조회와 상태 관리를 담당하는 객체입니다.

예를 들어 다음과 같이 생성할 수 있습니다.

```java
EntityManager entityManager =
        entityManagerFactory.createEntityManager();
```

EntityManager는 다음과 같은 기능을 제공합니다.

| 기능 | 설명 |
|---|---|
| persist() | 엔티티 영속화 |
| find() | 엔티티 조회 |
| merge() | 엔티티 상태 병합 |
| remove() | 엔티티 삭제 |
| createQuery() | JPQL Query 생성 |
| clear() | 영속성 컨텍스트 초기화 |
| close() | EntityManager 종료 |

JpaCursorItemReader는 EntityManager를 생성한 뒤 JPQL Query를 실행합니다.

```java
Query query = entityManager.createQuery(
        "SELECT c FROM Customer c"
);
```

이후 Query에서 Stream을 가져옵니다.

```java
Stream<?> stream = query.getResultStream();
```

이 Stream을 통해 조회 결과를 순차적으로 처리합니다.

---

### JPQL이란?

#### 기본 개념

JPQL은 Java Persistence Query Language의 약자입니다.

JPA 엔티티를 대상으로 작성하는 객체 지향 쿼리 언어입니다.

일반 SQL과 비슷한 문법을 사용하지만 조회 대상이 다릅니다.

SQL은 데이터베이스 테이블과 컬럼을 기준으로 작성합니다.

반면 JPQL은 엔티티와 엔티티의 프로퍼티를 기준으로 작성합니다.

#### SQL 예제

```sql
SELECT
    id,
    first_name,
    last_name
FROM customer
WHERE first_name LIKE 'A%';
```

여기서는 `customer` 테이블의 `first_name` 컬럼을 사용합니다.

#### JPQL 예제

```java
String jpql = """
        SELECT c
        FROM Customer c
        WHERE c.firstName LIKE :firstName
        """;
```

JPQL에서는 Customer 엔티티의 `firstName` 프로퍼티를 사용합니다.

| SQL | JPQL |
|---|---|
| customer | Customer |
| first_name | firstName |
| last_name | lastName |
| birth_date | birthDate |
| 테이블 기준 | 엔티티 기준 |
| 컬럼 기준 | 프로퍼티 기준 |

특히 JPQL에서 엔티티 프로퍼티 이름은 대소문자를 구분합니다.

예를 들어 Customer 클래스의 필드가 다음과 같다고 가정하겠습니다.

```java
private String firstName;
```

올바른 JPQL은 다음과 같습니다.

```java
WHERE c.firstName LIKE :firstName
```

반면 다음 코드는 올바르지 않습니다.

```java
WHERE c.FirstName LIKE :firstName
```

`FirstName`이라는 프로퍼티가 존재하지 않기 때문입니다.

이 경우 JPA 구현체가 JPQL을 분석하는 과정에서 오류가 발생할 수 있습니다.

따라서 JPQL을 작성할 때는 실제 엔티티의 필드명과 정확하게 일치하도록 작성해야 합니다.

---

### JpaCursorItemReaderBuilder

Spring Batch는 JpaCursorItemReader를 생성하기 위한 Builder를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new JpaCursorItemReaderBuilder<Customer>()
        .name("customerJpaCursorReader")
        .entityManagerFactory(entityManagerFactory)
        .queryString("""
                SELECT c
                FROM Customer c
                WHERE c.firstName LIKE :firstName
                ORDER BY c.id
                """)
        .parameterValues(
                Map.of("firstName", "A%")
        )
        .saveState(true)
        .build();
```

주요 API는 다음과 같습니다.

| API | 역할 |
|---|---|
| name() | Reader 이름 지정 |
| entityManagerFactory() | EntityManagerFactory 설정 |
| queryString() | JPQL 지정 |
| parameterValues() | JPQL 바인딩 파라미터 설정 |
| queryProvider() | JPQL을 생성하는 QueryProvider 설정 |
| hintValues() | JPA Query Hint 설정 |
| maxItemCount() | 읽을 최대 Item 수 제한 |
| currentItemCount() | 현재 읽기 위치 지정 |
| saveState() | ExecutionContext에 상태 저장 |
| build() | JpaCursorItemReader 생성 |

JdbcCursorItemReader에 비해 JDBC 관련 설정이 적습니다.

이는 Connection, PreparedStatement, ResultSet 등의 작업을 JPA 구현체에 위임하기 때문입니다.

---

### name()

`name()`은 Reader의 이름을 지정합니다.

```java
.name("customerJpaCursorReader")
```

이 이름은 ExecutionContext에서 상태 정보를 구분하는 데 사용됩니다.

예를 들어 Reader가 30개의 Item을 읽은 뒤 체크포인트가 저장되었다면 다음과 같은 정보를 관리할 수 있습니다.

```text
ExecutionContext

customerJpaCursorReader.read.count = 30
```

이 상태 정보는 배치 재시작 시 활용됩니다.

---

### entityManagerFactory()

`entityManagerFactory()`는 EntityManager를 생성하기 위한 팩토리를 지정합니다.

```java
.entityManagerFactory(entityManagerFactory)
```

Spring Boot에서 JPA를 구성하면 EntityManagerFactory를 의존성 주입받아 사용할 수 있습니다.

```java
@Bean
public JpaCursorItemReader<Customer> customerReader(
        EntityManagerFactory entityManagerFactory
) {
    // Reader 생성
}
```

JpaCursorItemReader는 전달받은 EntityManagerFactory를 이용하여 EntityManager를 생성합니다.

---

### queryString()

`queryString()`은 실행할 JPQL을 지정합니다.

```java
.queryString("""
        SELECT c
        FROM Customer c
        WHERE c.firstName LIKE :firstName
        ORDER BY c.id
        """)
```

여기서 `Customer`는 엔티티 이름입니다.

`c.firstName`은 엔티티의 프로퍼티입니다.

`:firstName`은 이름 기반 바인딩 파라미터입니다.

그리고 `ORDER BY c.id`는 조회 결과의 순서를 명확하게 정의합니다.

배치 재시작에서는 이전 실행과 재시작 실행의 데이터 순서가 중요할 수 있습니다.

따라서 가능하면 고유한 정렬 기준을 사용하는 것이 좋습니다.

---

### parameterValues()

`parameterValues()`는 JPQL에서 사용하는 바인딩 파라미터를 설정합니다.

```java
.parameterValues(
        Map.of("firstName", "A%")
)
```

JPQL의 다음 부분을 살펴보겠습니다.

```java
WHERE c.firstName LIKE :firstName
```

여기서 `:firstName`은 이름 기반 파라미터입니다.

Map의 Key에는 콜론을 제외한 파라미터 이름을 지정합니다.

```java
Map.of(
        "firstName",
        "A%"
)
```

따라서 JPA는 다음과 같이 값을 바인딩합니다.

```java
query.setParameter(
        "firstName",
        "A%"
);
```

이렇게 하면 이름이 A로 시작하는 데이터를 조회합니다.

여러 파라미터가 존재하는 경우에는 다음과 같이 설정할 수 있습니다.

```java
.parameterValues(
        Map.of(
                "firstName", "A%",
                "lastName", "K%"
        )
)
```

JPQL에서는 다음과 같이 사용할 수 있습니다.

```java
.queryString("""
        SELECT c
        FROM Customer c
        WHERE c.firstName LIKE :firstName
          AND c.lastName LIKE :lastName
        ORDER BY c.id
        """)
```

---

### maxItemCount()와 currentItemCount()

두 API는 Reader의 읽기 위치와 개수를 제어합니다.

#### maxItemCount()

```java
.maxItemCount(50)
```

Reader가 읽을 수 있는 Item의 최대 개수를 설정합니다.

기본 시작 위치가 0이라면 최대 50개의 Item을 읽도록 제한하는 데 사용할 수 있습니다.

이 설정은 JPQL에 직접 LIMIT를 추가하는 것과는 다릅니다.

Reader 수준에서 읽기 개수를 제한하는 설정입니다.

#### currentItemCount()

```java
.currentItemCount(20)
```

현재 읽기 위치를 지정합니다.

이는 데이터베이스의 ID를 의미하지 않습니다.

예를 들어 currentItemCount가 20이라고 해서 다음과 같은 SQL이 자동으로 실행되는 것은 아닙니다.

```sql
WHERE id > 20
```

currentItemCount는 Reader가 순차적으로 읽은 Item의 위치를 기준으로 관리됩니다.

따라서 조회 결과의 정렬 순서가 달라지면 같은 위치라도 다른 데이터가 반환될 수 있습니다.

---

### hintValues()

`hintValues()`는 JPA Query에 적용할 Hint를 지정합니다.

```java
.hintValues(
        Map.of(
                "jakarta.persistence.query.timeout",
                30000
        )
)
```

위 설정은 JPA Query Timeout에 대한 힌트를 전달합니다.

이 값의 단위는 밀리초입니다.

다만 실제 Timeout 적용 여부와 동작은 JPA 구현체와 JDBC 드라이버, 데이터베이스에 영향을 받을 수 있습니다.

또한 Hibernate와 같은 JPA 구현체는 읽기 전용 조회와 Fetch Size 등을 제어하기 위한 추가적인 Hint를 제공할 수 있습니다.

이러한 설정은 표준 JPA 설정과 구현체별 설정을 구분하여 적용해야 합니다.

---

### JpaCursorItemReader의 내부 동작 원리

이제 실제 JpaCursorItemReader가 어떤 순서로 실행되는지 살펴보겠습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Step 시작"] --> B["ItemStream.open()"]

    B --> C["JpaCursorItemReader.doOpen()"]

    C --> D["EntityManager 생성"]

    D --> E["JPQL Query 생성"]

    E --> F["파라미터 및 Hint 설정"]

    F --> G["getResultStream()"]

    G --> H["Iterator 준비"]

    H --> I["read()"]

    I --> J["doRead()"]

    J --> K["Iterator.hasNext()"]

    K --> L{"다음 Item 존재?"}

    L -->|"예"| M["Iterator.next()"]

    M --> N["Customer 객체 반환"]

    N --> O["Chunk에 추가"]

    O --> I

    L -->|"아니요"| P["null 반환"]

    P --> Q["ItemStream.close()"]

    Q --> R["EntityManager 및 관련 자원 정리"]
```

여기서 중요한 메서드는 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | Reader 초기화 |
| doOpen() | EntityManager와 결과 Iterator 준비 |
| read() | Item 하나 읽기 |
| doRead() | Iterator에서 다음 객체 조회 |
| update() | 읽기 상태 저장 |
| close() | Reader 종료 |
| doClose() | EntityManager 등의 자원 정리 |

각 메서드의 역할을 자세히 살펴보겠습니다.

---

### 1. open(): Reader 초기화

Spring Batch는 Step을 실행할 때 ItemStream의 open()을 호출합니다.

```java
reader.open(executionContext);
```

JpaCursorItemReader는 ItemStream 기능을 제공하므로 open()을 통해 초기화됩니다.

이때 내부적으로 `doOpen()`이 호출됩니다.

doOpen()에서는 데이터를 읽기 위한 EntityManager와 결과 Iterator를 준비합니다.

---

### 2. doOpen(): EntityManager 생성

doOpen()에서는 먼저 EntityManagerFactory를 이용하여 EntityManager를 생성합니다.

```java
EntityManager entityManager =
        entityManagerFactory.createEntityManager();
```

이후 EntityManager를 이용하여 Query를 생성합니다.

```java
Query query = entityManager.createQuery(
        """
        SELECT c
        FROM Customer c
        WHERE c.firstName LIKE :firstName
        ORDER BY c.id
        """
);
```

그리고 이름 기반 파라미터를 설정합니다.

```java
query.setParameter(
        "firstName",
        "A%"
);
```

이후 getResultStream()을 호출합니다.

```java
Stream<?> stream =
        query.getResultStream();
```

마지막으로 Stream에서 Iterator를 얻습니다.

```java
Iterator<?> iterator =
        stream.iterator();
```

여기까지가 초기화 과정의 핵심입니다.

---

### getResultStream()은 모든 데이터를 메모리에 가져올까?

JpaCursorItemReader를 이해할 때 가장 중요한 부분입니다.

다음 코드를 살펴보겠습니다.

```java
Stream<?> stream =
        query.getResultStream();
```

여기서 반환되는 타입은 Stream입니다.

하지만 Stream이라는 이름만으로 실제 데이터가 어떻게 조회되는지 단정할 수는 없습니다.

JPA의 Query 인터페이스는 getResultStream()의 기본 동작을 다음과 같은 형태로 정의합니다.

```java
default Stream<?> getResultStream() {

    return getResultList().stream();
}
```

이 기본 구현을 사용한다면 먼저 getResultList()를 실행하여 전체 조회 결과를 List로 가져옵니다.

이후 해당 List를 Stream으로 변환합니다.

```text
Query
  │
  ▼
getResultList()
  │
  ▼
List<Customer>
  │
  ▼
stream()
  │
  ▼
Iterator
```

이 경우 전체 데이터를 먼저 메모리에 적재할 수 있습니다.

하지만 JPA 구현체는 getResultStream()을 직접 구현할 수 있습니다.

예를 들어 Hibernate는 조회 결과를 점진적으로 읽을 수 있는 스트리밍 기능을 제공합니다.

이 경우 개념적으로 다음과 같은 구조가 가능합니다.

```text
Database
    │
    ▼
JDBC ResultSet
    │
    ▼
Hibernate Result Stream
    │
    ▼
Iterator
    │
    ▼
Customer 객체
```

따라서 **JpaCursorItemReader가 실제로 스트리밍 방식으로 동작하는지는 JPA 구현체와 JDBC 드라이버의 동작에 따라 달라집니다.**

이 차이는 대용량 데이터 처리에서 매우 중요합니다.

---

### 3. doRead(): Iterator에서 데이터 읽기

초기화가 완료되면 Spring Batch는 read()를 호출합니다.

```java
Customer customer = reader.read();
```

이때 내부적으로 doRead()가 호출됩니다.

doRead()는 Iterator에서 다음 객체를 가져옵니다.

핵심적인 구조를 단순화하면 다음과 같습니다.

```java
protected Customer doRead() {

    if (iterator.hasNext()) {

        return (Customer) iterator.next();
    }

    return null;
}
```

이 코드는 내부 동작을 설명하기 위한 단순화된 형태입니다.

먼저 hasNext()로 다음 객체의 존재 여부를 확인합니다.

```java
iterator.hasNext();
```

다음 객체가 존재한다면 next()를 호출합니다.

```java
iterator.next();
```

그리고 조회한 Customer 객체를 반환합니다.

더 이상 데이터가 없다면 null을 반환합니다.

---

### 4. read() 호출과 실제 DB 조회의 관계

여기서 한 가지 중요한 점을 살펴보겠습니다.

JpaCursorItemReader는 open()에서 Query.getResultStream()을 호출합니다.

하지만 실제 DB에서 모든 데이터가 언제 조회되는지는 JPA 구현체에 따라 달라집니다.

어떤 구현체에서는 getResultStream() 호출 시 전체 결과가 메모리에 적재될 수 있습니다.

반면 스트리밍을 지원하는 구현체에서는 결과를 점진적으로 가져올 수 있습니다.

따라서 다음과 같은 설명은 항상 성립하지 않습니다.

```text
open()에서 모든 데이터를 조회한다.

read()에서는 이미 메모리에 있는 데이터만 가져온다.
```

정확히는 다음과 같이 이해해야 합니다.

**open()에서는 Query와 결과 Stream을 준비하고, read()에서는 Iterator를 통해 다음 Item을 가져옵니다. 실제 데이터베이스 Fetch 시점과 메모리 적재 방식은 JPA 구현체에 따라 달라집니다.**

Hibernate 기반의 환경에서 JDBC Cursor 스트리밍이 활성화되어 있다면 read()에 의해 추가적인 데이터 Fetch가 발생할 수 있습니다.

---

### 5. update(): ExecutionContext 상태 저장

JpaCursorItemReader는 ItemStream을 기반으로 현재 읽기 상태를 관리합니다.

Spring Batch는 체크포인트를 저장하는 과정에서 update()를 호출합니다.

```java
reader.update(executionContext);
```

예를 들어 20개의 Item을 읽은 상태라면 다음과 같은 정보가 저장될 수 있습니다.

```text
ExecutionContext

customerJpaCursorReader.read.count = 20
```

이 값은 배치가 실패한 후 재시작할 때 사용됩니다.

다만 EntityManager나 Iterator 객체 자체를 ExecutionContext에 저장하는 것은 아닙니다.

읽은 Item의 위치를 저장하고, 재시작할 때 새로운 EntityManager와 Query를 생성하여 위치를 복원합니다.

---

### 6. close(): EntityManager 종료

Step 실행이 완료되면 Spring Batch는 ItemStream의 close()를 호출합니다.

```java
reader.close();
```

이 과정에서 doClose()가 실행됩니다.

JpaCursorItemReader는 자신이 생성한 EntityManager를 종료하고 관련 자원을 정리합니다.

```text
Step 종료
    │
    ▼
ItemStream.close()
    │
    ▼
JpaCursorItemReader.doClose()
    │
    ▼
EntityManager 종료
    │
    ▼
관련 JDBC 자원 정리
```

여기서 EntityManager를 종료한다는 것은 EntityManagerFactory를 종료한다는 의미가 아닙니다.

EntityManagerFactory는 일반적으로 애플리케이션 전체에서 재사용되며 별도로 관리됩니다.

---

### JpaCursorItemReader의 전체 실행 흐름

전체 호출 과정을 Sequence Diagram으로 표현하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant Step
    participant Reader as JpaCursorItemReader
    participant EMF as EntityManagerFactory
    participant EM as EntityManager
    participant Query
    participant Iterator

    Step->>Reader: open(ExecutionContext)

    Reader->>EMF: createEntityManager()

    EMF-->>Reader: EntityManager

    Reader->>EM: createQuery(JPQL)

    EM-->>Reader: Query

    Reader->>Query: setParameter()

    Reader->>Query: getResultStream()

    Query-->>Reader: Stream

    Reader->>Reader: iterator 준비

    loop Item 읽기
        Step->>Reader: read()

        Reader->>Iterator: hasNext()

        Iterator-->>Reader: true

        Reader->>Iterator: next()

        Iterator-->>Reader: Customer

        Reader-->>Step: Customer
    end

    Step->>Reader: update(ExecutionContext)

    Step->>Reader: close()

    Reader->>EM: close()
```

이 구조에서 중요한 것은 JpaCursorItemReader가 EntityManager와 Iterator의 생명주기를 관리한다는 점입니다.

Step은 Reader의 내부 구현을 알 필요 없이 read()를 호출하여 Item을 반환받습니다.

---

### 예제: JpaCursorItemReader를 이용한 고객 데이터 조회

이번에는 JpaCursorItemReader를 이용하여 데이터베이스에서 고객 정보를 읽는 예제를 구현하겠습니다.

예제는 Spring Boot 4.x와 Spring Batch 6.x를 기준으로 작성합니다.

#### 구현 요구사항

다음과 같은 작업을 구현하겠습니다.

1. Customer 테이블을 생성합니다.
2. 고객 데이터 100건을 입력합니다.
3. Customer 엔티티를 생성합니다.
4. 이름이 A로 시작하는 고객만 조회합니다.
5. JpaCursorItemReader를 이용하여 데이터를 읽습니다.
6. Chunk Size를 5로 설정합니다.
7. ItemWriter에서 조회한 고객 정보를 출력합니다.

#### 프로젝트 구조

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── Customer.java
     │       └── CustomerBatchConfig.java
     │
     └── resources
         ├── application.properties
         ├── schema.sql
         └── data.sql
```

---

### 1. JPA 의존성 추가

JPA 기반 Reader를 사용하려면 JPA 관련 의존성이 필요합니다.

Spring Boot 4.x 프로젝트에서는 다음과 같이 구성할 수 있습니다.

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
| spring-boot-starter-data-jpa | JPA, Hibernate, EntityManagerFactory 구성 |
| h2 | 예제용 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 구성 |

여기서 `spring-boot-starter-data-jpa`는 JPA 기능을 사용하기 위한 의존성입니다.

반면 `spring-boot-starter-batch-jdbc`는 Spring Batch의 실행 메타데이터를 JDBC 기반으로 관리하기 위해 사용합니다.

실제 운영 환경에서는 H2 대신 사용하는 데이터베이스의 JDBC 드라이버를 적용하면 됩니다.

---

### 2. Customer 테이블 생성

`schema.sql` 파일을 생성합니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE
);
```

Customer 테이블에는 다음 컬럼이 존재합니다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | BIGINT | 고객 식별자 |
| first_name | VARCHAR | 이름 |
| last_name | VARCHAR | 성 |
| birth_date | DATE | 생년월일 |

---

### 3. 고객 데이터 100건 생성

`data.sql` 파일을 생성합니다.

H2의 SYSTEM_RANGE를 이용하여 100건의 고객 데이터를 입력하겠습니다.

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
        WHEN MOD(X, 20) = 0
        THEN CONCAT('Alice', X)
        ELSE CONCAT('User', X)
    END,
    CONCAT(
        'Family',
        LPAD(CAST(X AS VARCHAR), 3, '0')
    ),
    DATE '1990-01-01'
FROM SYSTEM_RANGE(1, 100);
```

이 SQL은 1부터 100까지의 고객 데이터를 생성합니다.

20의 배수에 해당하는 고객은 이름이 Alice로 시작하도록 설정했습니다.

따라서 다음 5건이 조회 대상이 됩니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 20 | Alice20 | Family020 |
| 40 | Alice40 | Family040 |
| 60 | Alice60 | Family060 |
| 80 | Alice80 | Family080 |
| 100 | Alice100 | Family100 |

---

### 4. Customer 엔티티 생성

이제 Customer 클래스를 JPA 엔티티로 생성합니다.

```java
package com.example.batch;

import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "customer")
public class Customer {

    @Id
    private Long id;

    @Column(name = "first_name")
    private String firstName;

    @Column(name = "last_name")
    private String lastName;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    protected Customer() {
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

    @Override
    public String toString() {
        return "Customer{" +
                "id=" + id +
                ", firstName='" + firstName + '\'' +
                ", lastName='" + lastName + '\'' +
                ", birthDate=" + birthDate +
                '}';
    }
}
```

여기서 중요한 부분은 JPA 어노테이션입니다.

#### @Entity

```java
@Entity
```

Customer 클래스가 JPA 엔티티임을 나타냅니다.

#### @Table

```java
@Table(name = "customer")
```

Customer 엔티티를 데이터베이스의 customer 테이블과 연결합니다.

#### @Id

```java
@Id
private Long id;
```

엔티티의 식별자를 정의합니다.

JPA 엔티티에는 식별자가 필요합니다.

이번 예제에서는 SQL을 통해 ID가 이미 지정된 데이터를 조회하므로 `@GeneratedValue`를 사용하지 않았습니다.

JPA를 이용하여 새로운 Customer를 저장하면서 식별자를 자동 생성해야 한다면 별도의 ID 생성 전략을 적용할 수 있습니다.

#### @Column

```java
@Column(name = "first_name")
private String firstName;
```

데이터베이스 컬럼과 엔티티 필드를 매핑합니다.

이 설정에 따라 SQL 컬럼명과 Java 프로퍼티 이름이 서로 달라도 JPA가 올바르게 매핑할 수 있습니다.

---

### 5. JpaCursorItemReader Bean 생성

이제 JpaCursorItemReader를 생성하겠습니다.

```java
@Bean
@StepScope
public JpaCursorItemReader<Customer> customerJpaCursorReader(
        EntityManagerFactory entityManagerFactory
) {

    return new JpaCursorItemReaderBuilder<Customer>()
            .name("customerJpaCursorReader")
            .entityManagerFactory(entityManagerFactory)
            .queryString("""
                    SELECT c
                    FROM Customer c
                    WHERE c.firstName LIKE :firstName
                    ORDER BY c.id
                    """)
            .parameterValues(
                    Map.of("firstName", "A%")
            )
            .saveState(true)
            .build();
}
```

각 설정의 역할을 살펴보겠습니다.

#### EntityManagerFactory 설정

```java
.entityManagerFactory(entityManagerFactory)
```

JPA EntityManager를 생성하기 위한 팩토리를 전달합니다.

#### JPQL 설정

```java
.queryString("""
        SELECT c
        FROM Customer c
        WHERE c.firstName LIKE :firstName
        ORDER BY c.id
        """)
```

Customer 엔티티를 조회합니다.

firstName이 A로 시작하는 고객만 반환하도록 설정했습니다.

#### 바인딩 파라미터 설정

```java
.parameterValues(
        Map.of("firstName", "A%")
)
```

JPQL의 `:firstName` 파라미터에 `"A%"`를 전달합니다.

#### 상태 저장 설정

```java
.saveState(true)
```

읽기 상태를 ExecutionContext에 저장하도록 설정합니다.

---

### 6. Job과 Step 구성

이제 Reader를 이용하여 Job과 Step을 구성하겠습니다.

```java
package com.example.batch;

import java.util.Map;

import jakarta.persistence.EntityManagerFactory;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.database.JpaCursorItemReader;

import org.springframework.batch.infrastructure.item.database.builder.JpaCursorItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder(
                "customerJob",
                jobRepository
        )
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            JpaCursorItemReader<Customer> customerJpaCursorReader,
            ItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder(
                "customerStep",
                jobRepository
        )
                .<Customer, Customer>chunk(5)
                .transactionManager(transactionManager)
                .reader(customerJpaCursorReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    @StepScope
    public JpaCursorItemReader<Customer> customerJpaCursorReader(
            EntityManagerFactory entityManagerFactory
    ) {

        return new JpaCursorItemReaderBuilder<Customer>()
                .name("customerJpaCursorReader")
                .entityManagerFactory(entityManagerFactory)
                .queryString("""
                        SELECT c
                        FROM Customer c
                        WHERE c.firstName LIKE :firstName
                        ORDER BY c.id
                        """)
                .parameterValues(
                        Map.of("firstName", "A%")
                )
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

위 설정에서는 Chunk Size를 5로 지정했습니다.

```java
.<Customer, Customer>chunk(5)
```

따라서 Reader가 반환한 Customer 객체를 최대 5개씩 하나의 Chunk로 구성합니다.

이번 예제의 Writer는 데이터를 저장하지 않고 로그에 출력합니다.

실제 운영 환경에서는 비즈니스 요구사항에 맞는 ItemWriter를 사용하면 됩니다.

---

### 7. Spring Boot 설정

`application.properties` 파일을 생성합니다.

```properties
spring.application.name=spring-batch-jpa-cursor

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.sql.init.mode=always

spring.jpa.hibernate.ddl-auto=none
spring.jpa.show-sql=true

spring.batch.jdbc.initialize-schema=always
spring.batch.job.enabled=true
```

각 설정의 역할은 다음과 같습니다.

| 설정 | 역할 |
|---|---|
| spring.datasource.url | H2 데이터베이스 연결 |
| spring.sql.init.mode | schema.sql, data.sql 실행 |
| spring.jpa.hibernate.ddl-auto | Hibernate의 DDL 생성 정책 |
| spring.jpa.show-sql | Hibernate SQL 출력 |
| spring.batch.jdbc.initialize-schema | Spring Batch 메타데이터 테이블 초기화 |
| spring.batch.job.enabled | Job 자동 실행 설정 |

이번 예제에서는 schema.sql로 테이블을 직접 생성합니다.

따라서 Hibernate가 테이블을 다시 생성하지 않도록 `ddl-auto=none`으로 설정했습니다.

Spring Batch의 메타데이터 테이블은 별도로 초기화됩니다.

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

애플리케이션을 실행하면 Spring Boot가 DataSource와 EntityManagerFactory를 구성합니다.

이후 Job이 실행되면서 JpaCursorItemReader가 고객 데이터를 조회합니다.

#### 실행 명령어

```bash
./gradlew bootRun
```

이 명령은 Spring Boot 애플리케이션을 실행합니다.

---

### 9. 실행 결과

Customer 테이블에는 총 100건의 데이터가 존재합니다.

하지만 조회 조건은 다음과 같습니다.

```java
WHERE c.firstName LIKE :firstName
```

바인딩 값은 다음과 같습니다.

```java
Map.of("firstName", "A%")
```

따라서 이름이 A로 시작하는 5건의 고객이 조회됩니다.

예상 출력은 다음과 같습니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer{id=20, firstName='Alice20', lastName='Family020', birthDate=1990-01-01}

WRITE: Customer{id=40, firstName='Alice40', lastName='Family040', birthDate=1990-01-01}

WRITE: Customer{id=60, firstName='Alice60', lastName='Family060', birthDate=1990-01-01}

WRITE: Customer{id=80, firstName='Alice80', lastName='Family080', birthDate=1990-01-01}

WRITE: Customer{id=100, firstName='Alice100', lastName='Family100', birthDate=1990-01-01}
```

Chunk Size가 5이고 조회 결과도 5건이므로 하나의 Chunk에 모든 데이터가 포함됩니다.

| 항목 | 값 |
|---|---:|
| 전체 Customer | 100건 |
| 조건에 일치하는 Customer | 5건 |
| Chunk Size | 5 |
| Read Count | 5 |
| Write Count | 5 |
| 데이터가 포함된 Chunk | 1개 |

최종적으로 다섯 개의 Customer 객체가 정상적으로 반환됩니다.

---

### JpaCursorItemReader 단위 테스트

실제 Job을 실행하지 않고 Reader 자체의 동작을 검증할 수도 있습니다.

다음 예제에서는 EntityManagerFactory를 이용하여 JpaCursorItemReader를 직접 생성합니다.

```java
package com.example.batch;

import java.util.Map;

import jakarta.persistence.EntityManagerFactory;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.ExecutionContext;

import org.springframework.batch.infrastructure.item.database.JpaCursorItemReader;

import org.springframework.batch.infrastructure.item.database.builder.JpaCursorItemReaderBuilder;

import org.springframework.beans.factory.annotation.Autowired;

import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

@SpringBootTest(
        properties = "spring.batch.job.enabled=false"
)
class JpaCursorItemReaderTest {

    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @Test
    void 이름이_A로_시작하는_고객_5건을_조회한다()
            throws Exception {

        JpaCursorItemReader<Customer> reader =
                new JpaCursorItemReaderBuilder<Customer>()
                        .name("testJpaCursorReader")
                        .entityManagerFactory(entityManagerFactory)
                        .queryString("""
                                SELECT c
                                FROM Customer c
                                WHERE c.firstName LIKE :firstName
                                ORDER BY c.id
                                """)
                        .parameterValues(
                                Map.of("firstName", "A%")
                        )
                        .build();

        reader.open(new ExecutionContext());

        try {

            int count = 0;

            Customer customer;

            while ((customer = reader.read()) != null) {

                count++;

                System.out.println(customer);
            }

            assertEquals(5, count);

            assertNull(reader.read());

        } finally {

            reader.close();
        }
    }
}
```

이 코드는 Reader의 생명주기를 직접 관리합니다.

먼저 open()을 호출합니다.

```java
reader.open(new ExecutionContext());
```

이후 read()를 반복 호출합니다.

```java
while ((customer = reader.read()) != null) {
```

더 이상 조회할 데이터가 없으면 null을 반환합니다.

마지막으로 close()를 호출합니다.

```java
reader.close();
```

이 테스트를 통해 JpaCursorItemReader가 조건에 일치하는 고객 5건을 순차적으로 반환하는지 검증할 수 있습니다.

---

### JpaCursorItemReader와 영속성 컨텍스트

JPA 기반 Reader를 사용할 때는 반드시 영속성 컨텍스트를 이해해야 합니다.

#### 영속성 컨텍스트란?

영속성 컨텍스트는 EntityManager가 관리하는 엔티티의 상태와 동일성을 관리하는 영역입니다.

일반적인 JPA 조회에서는 엔티티가 영속성 컨텍스트에 등록될 수 있습니다.

예를 들어 다음과 같이 고객을 조회했다고 가정하겠습니다.

```java
Customer customer = entityManager.find(
        Customer.class,
        1L
);
```

조회한 Customer 엔티티는 일반적으로 EntityManager의 영속성 컨텍스트에서 관리됩니다.

이때 중요한 것은 EntityManager가 조회한 엔티티를 관리한다는 사실입니다.

#### 대용량 조회에서의 문제

예를 들어 JpaCursorItemReader로 100만 건의 Customer 엔티티를 읽는다고 가정하겠습니다.

JPA 구현체가 조회한 엔티티를 영속성 컨텍스트에 계속 유지한다면 메모리 사용량이 증가할 수 있습니다.

```text
JpaCursorItemReader
       │
       ▼
Customer 1 조회
       │
       ▼
영속성 컨텍스트
       │
       ├── Customer 1
       │
       ▼
Customer 2 조회
       │
       ▼
영속성 컨텍스트
       │
       ├── Customer 1
       └── Customer 2
       │
       ▼
...
```

실제 영속성 컨텍스트의 관리 방식은 JPA 구현체와 조회 설정에 따라 달라질 수 있습니다.

하지만 중요한 것은 **Stream으로 데이터를 읽는다고 해서 영속성 컨텍스트의 메모리 사용 문제까지 자동으로 해결되는 것은 아니라는 점**입니다.

따라서 대용량 JPA Cursor 처리에서는 다음 요소를 함께 고려해야 합니다.

| 항목 | 고려사항 |
|---|---|
| EntityManager | 조회 중 유지되는 범위 |
| 영속성 컨텍스트 | 엔티티 누적 가능성 |
| Query Hint | 읽기 전용 조회 설정 |
| DTO Projection | 엔티티 대신 DTO 반환 |
| JDBC Fetch Size | 실제 데이터 전송 단위 |
| Chunk Size | 배치 처리 및 커밋 단위 |
| 지연 로딩 | 추가 SQL 발생 가능성 |

---

### JpaCursorItemReader와 Fetch Size

앞서 JdbcCursorItemReader에서는 Fetch Size를 직접 설정했습니다.

```java
.fetchSize(100)
```

하지만 JpaCursorItemReaderBuilder는 JdbcCursorItemReaderBuilder와 동일한 방식의 `fetchSize()` API를 제공하지 않습니다.

대신 JPA 구현체에서 제공하는 Query Hint나 JDBC 설정을 이용할 수 있습니다.

예를 들어 Hibernate는 조회에 필요한 JDBC Fetch Size를 설정할 수 있는 기능을 제공합니다.

또한 읽기 전용 조회를 위한 옵션도 제공합니다.

이러한 설정은 JPA 구현체마다 다를 수 있습니다.

따라서 JpaCursorItemReader의 메모리 사용량과 데이터 Fetch 동작을 최적화하려면 사용하는 Hibernate 버전과 JDBC 드라이버의 동작을 함께 확인해야 합니다.

---

### JpaCursorItemReader와 JpaPagingItemReader의 차이

두 Reader는 모두 JPA를 이용하지만 조회 방식에 차이가 있습니다.

#### JpaCursorItemReader

JpaCursorItemReader는 Query.getResultStream()을 이용합니다.

```text
EntityManager
    │
    ▼
JPQL Query
    │
    ▼
getResultStream()
    │
    ▼
Iterator
    │
    ▼
Customer 객체
```

일반적으로 하나의 조회 결과를 순차적으로 소비하는 구조입니다.

#### JpaPagingItemReader

JpaPagingItemReader는 페이지 단위로 데이터를 조회합니다.

```text
EntityManager
    │
    ▼
JPQL Query
    │
    ▼
setFirstResult()
    │
    ▼
setMaxResults()
    │
    ▼
getResultList()
    │
    ▼
현재 페이지의 Customer 객체
```

페이지 단위로 SQL을 반복 실행합니다.

또한 JpaPagingItemReader는 페이지 처리 과정에서 영속성 컨텍스트를 정리하여 메모리 사용량을 관리하는 구조를 제공합니다.

#### 비교

| 구분 | JpaCursorItemReader | JpaPagingItemReader |
|---|---|---|
| 조회 방식 | Stream | Paging |
| 핵심 API | getResultStream() | getResultList() |
| 데이터 조회 | 순차적인 결과 소비 | 페이지 단위 조회 |
| JPQL 실행 | 일반적으로 하나의 Query 결과를 소비 | 페이지마다 조회 |
| 메모리 사용 | JPA 구현체와 영속성 컨텍스트에 영향 | Page Size에 영향 |
| Connection | Stream 및 커서 유지 조건에 영향 | 페이지 조회와 트랜잭션에 따라 사용 |
| 영속성 컨텍스트 | 누적 가능성 고려 | 페이지별 정리 구조 제공 |
| 재시작 | 읽기 위치 기반 | 페이지 및 읽기 위치 기반 |
| 주요 주의사항 | Stream과 EntityManager 생명주기 | Paging 시 데이터 변경과 정렬 |

어떤 방식이 더 유리한지는 조회 데이터의 크기와 JPA 구현체, 데이터베이스 특성, 재시작 요구사항에 따라 달라집니다.

---

### JpaCursorItemReader의 스레드 안전성

JpaCursorItemReader는 Thread-Safe하지 않습니다.

따라서 여러 스레드가 동일한 Reader를 동시에 사용하는 것은 안전하지 않습니다.

JpaCursorItemReader는 내부적으로 다음과 같은 상태를 관리합니다.

```text
JpaCursorItemReader
        │
        ├── EntityManager
        │
        ├── Query
        │
        ├── Iterator
        │
        └── CurrentItemCount
```

여러 스레드가 동일한 Reader의 read()를 동시에 호출하면 Iterator의 읽기 위치와 Reader의 상태 정보에 경쟁 조건이 발생할 수 있습니다.

또한 JPA EntityManager 자체도 여러 스레드에서 동시에 사용하도록 설계된 객체가 아닙니다.

따라서 멀티스레드 환경에서는 하나의 JpaCursorItemReader를 여러 스레드에서 공유하지 않도록 주의해야 합니다.

대량 데이터의 병렬 처리가 필요하다면 Partitioning 등을 통해 각 Step이 독립적인 Reader와 EntityManager를 사용하도록 구성하는 방법을 고려할 수 있습니다.

---

### JpaCursorItemReader의 재시작 처리

JpaCursorItemReader는 ExecutionContext에 읽기 상태를 저장하여 재시작을 지원합니다.

예를 들어 100개의 Customer를 처리한다고 가정하겠습니다.

Chunk Size는 10입니다.

```text
Chunk 1
Customer 1 ~ 10
COMMIT

Chunk 2
Customer 11 ~ 20
COMMIT

Chunk 3
Customer 21 ~ 30
ERROR
```

Chunk 1과 Chunk 2는 정상적으로 커밋되었습니다.

따라서 마지막으로 저장된 읽기 위치는 20입니다.

재시작 시 다음과 같은 과정이 수행될 수 있습니다.

```text
ExecutionContext
    │
    ▼
read.count = 20
    │
    ▼
EntityManager 재생성
    │
    ▼
JPQL 재실행
    │
    ▼
Result Stream 생성
    │
    ▼
이전 위치까지 이동
    │
    ▼
Customer 21부터 처리
```

여기서 중요한 것은 Reader가 재시작 시 데이터베이스 쿼리를 다시 실행한다는 점입니다.

즉, 이전에 사용하던 EntityManager나 Stream을 그대로 복원하는 구조가 아닙니다.

따라서 재시작 시 동일한 데이터 순서가 유지되어야 합니다.

JPQL에 안정적인 정렬 기준을 지정하는 것이 중요합니다.

```java
ORDER BY c.id
```

하지만 ORDER BY를 지정하더라도 조회 대상이 변경되면 문제가 발생할 수 있습니다.

예를 들어 앞부분의 데이터가 삭제되거나 조회 조건에 더 이상 포함되지 않는다면 이전 읽기 위치가 다른 데이터를 가리킬 수 있습니다.

따라서 재시작을 지원하는 배치에서는 처리 대상 데이터의 안정성과 Writer의 멱등성을 함께 고려해야 합니다.

---

### 실무에서의 활용

#### 1. JPA Stream이 실제로 스트리밍되는지 확인

JpaCursorItemReader를 사용하는 이유 중 하나는 대량 데이터를 순차적으로 처리하기 위해서입니다.

하지만 JPA의 getResultStream()은 구현체에 따라 전체 결과를 List로 가져올 수 있습니다.

따라서 실제 운영 환경에서는 조회한 데이터가 한꺼번에 메모리에 적재되는지 확인해야 합니다.

특히 수십만 건 이상의 데이터를 처리한다면 Heap 사용량과 GC 동작을 함께 확인하는 것이 좋습니다.

#### 2. 영속성 컨텍스트의 메모리 사용량 관리

Stream 기반으로 데이터를 읽더라도 JPA가 조회한 엔티티를 영속성 컨텍스트에 유지할 수 있습니다.

따라서 배치 실행 시간이 길어질수록 메모리 사용량이 증가할 가능성이 있습니다.

읽기 전용 조회 설정이나 DTO Projection 등을 활용하여 불필요한 엔티티 관리 비용을 줄이는 방법을 고려할 수 있습니다.

#### 3. 대량 조회에서는 DTO Projection 고려

배치에서 데이터를 읽기만 하고 엔티티 변경 감지가 필요하지 않다면 DTO Projection을 고려할 수 있습니다.

예를 들어 다음과 같은 JPQL을 사용할 수 있습니다.

```java
String jpql = """
        SELECT new com.example.batch.CustomerDto(
            c.id,
            c.firstName,
            c.lastName
        )
        FROM Customer c
        ORDER BY c.id
        """;
```

이 방식에서는 엔티티 전체 대신 필요한 필드만 DTO로 조회할 수 있습니다.

따라서 불필요한 컬럼 조회와 엔티티 관리 비용을 줄이는 데 도움이 될 수 있습니다.

다만 DTO Projection의 실제 성능은 사용하는 JPA 구현체와 데이터베이스 실행 계획에 따라 달라질 수 있습니다.

#### 4. JPQL 필드명의 대소문자 확인

JPQL은 데이터베이스 컬럼명이 아니라 엔티티 프로퍼티를 기준으로 작성합니다.

예를 들어 다음 필드가 존재한다고 가정하겠습니다.

```java
private String firstName;
```

올바른 JPQL은 다음과 같습니다.

```java
WHERE c.firstName LIKE :firstName
```

잘못된 JPQL은 다음과 같습니다.

```java
WHERE c.FirstName LIKE :firstName
```

이러한 차이로 인해 Query 생성 과정에서 예외가 발생할 수 있습니다.

따라서 JPA 엔티티와 JPQL의 프로퍼티 이름을 일치시키는 것이 중요합니다.

#### 5. Reader의 EntityManager 생명주기 이해

JpaCursorItemReader는 자체적으로 EntityManager를 생성하여 사용합니다.

따라서 Writer가 사용하는 트랜잭션과 Reader의 EntityManager가 항상 동일한 영속성 컨텍스트를 공유하는 것은 아닙니다.

이러한 차이는 조회한 엔티티를 수정하여 저장하는 작업에서 중요할 수 있습니다.

특히 변경 감지에 의존하는 처리 구조라면 Reader와 Writer의 EntityManager 및 트랜잭션 경계를 명확하게 이해해야 합니다.

#### 6. Lazy Loading에 주의

JPA 엔티티는 연관관계를 Lazy Loading으로 설정할 수 있습니다.

예를 들어 Customer 엔티티가 Order 엔티티 목록을 가지고 있다고 가정하겠습니다.

```java
@OneToMany(
        mappedBy = "customer",
        fetch = FetchType.LAZY
)
private List<Order> orders;
```

이때 ItemProcessor에서 다음 코드를 실행하면 추가 SQL이 발생할 수 있습니다.

```java
customer.getOrders().size();
```

따라서 대량 데이터를 읽는 과정에서 N+1 문제가 발생하지 않도록 주의해야 합니다.

필요한 데이터만 조회하는 DTO Projection이나 적절한 조회 전략을 고려할 수 있습니다.

#### 7. Reader와 Writer의 트랜잭션 경계 구분

Chunk 기반 배치에서는 일반적으로 Writer의 처리 결과가 Chunk 트랜잭션에 따라 커밋되거나 롤백됩니다.

하지만 Reader가 사용하는 EntityManager와 Stream은 별도로 유지될 수 있습니다.

따라서 Writer에서 예외가 발생했다고 해서 Reader의 Stream 위치까지 데이터베이스 트랜잭션처럼 되돌아가는 것은 아닙니다.

이러한 동작을 고려하여 재시작 및 재처리 정책을 설계해야 합니다.

#### 8. Connection Pool 사용량 고려

JPA 기반 Reader도 실제 데이터베이스 조회 과정에서는 JDBC Connection을 사용할 수 있습니다.

따라서 Stream이 유지되는 동안 Connection이 점유될 수 있습니다.

여러 Job이 동시에 실행된다면 Connection Pool의 가용 Connection이 감소할 수 있습니다.

특히 장시간 실행되는 배치에서는 HikariCP의 Connection Pool 크기와 DB의 세션 제한을 함께 고려해야 합니다.

#### 9. Batch Chunk Size와 JDBC Fetch Size 구분

JpaCursorItemReader에서도 Chunk Size와 실제 DB Fetch 단위는 서로 다른 개념입니다.

Chunk Size는 Spring Batch가 Item을 처리하고 커밋하는 단위입니다.

반면 JDBC Fetch Size는 데이터베이스에서 데이터를 가져오는 방식에 영향을 줍니다.

따라서 Chunk Size를 1,000으로 설정했다고 해서 JPA가 반드시 1,000건씩 데이터베이스에서 가져오는 것은 아닙니다.

#### 10. 배치 재시작 시 조회 결과의 순서 보장

JpaCursorItemReader는 현재 읽기 위치를 기반으로 재시작합니다.

따라서 JPQL의 정렬 순서가 중요합니다.

예를 들어 다음과 같은 JPQL을 사용하는 것이 좋습니다.

```java
SELECT c
FROM Customer c
ORDER BY c.id
```

고유한 정렬 키를 사용하면 같은 데이터 집합을 다시 조회할 때 순서를 안정적으로 유지하는 데 도움이 됩니다.

다만 실행 중 데이터가 변경될 수 있다면 별도의 처리 대상 확정 전략이 필요합니다.

#### 11. 멀티스레드 환경에서는 Reader 공유를 피하기

JpaCursorItemReader는 Thread-Safe하지 않습니다.

여러 스레드가 하나의 Reader를 공유하면 Iterator 상태와 EntityManager 접근에 문제가 발생할 수 있습니다.

따라서 병렬 처리가 필요하다면 Partitioning을 통해 독립적인 Reader와 조회 범위를 제공하는 구조를 고려하는 것이 좋습니다.

#### 12. 조회 성능과 객체 매핑 성능을 분리하여 측정

배치 처리 시간이 오래 걸린다고 해서 데이터베이스 조회가 반드시 병목인 것은 아닙니다.

예를 들어 다음과 같은 상황이 있을 수 있습니다.

```text
JPQL 실행: 0.5초

DB Fetch: 1초

엔티티 생성 및 매핑: 3초

ItemProcessor: 5초

ItemWriter: 10초
```

이 경우 Writer가 실제 병목일 가능성이 높습니다.

따라서 Reader의 설정만 변경하기보다 전체 처리 흐름을 측정하는 것이 중요합니다.

---

### JpaCursorItemReader의 전체 구조 정리

지금까지 살펴본 JpaCursorItemReader의 동작 구조를 하나로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ItemStream.open()"]

    C --> D["JpaCursorItemReader"]

    D --> E["EntityManagerFactory"]

    E --> F["EntityManager"]

    F --> G["JPQL Query 생성"]

    G --> H["파라미터 바인딩"]

    H --> I["getResultStream()"]

    I --> J["Iterator"]

    J --> K["Iterator.hasNext()"]

    K --> L{"다음 Item 존재?"}

    L -->|"예"| M["Iterator.next()"]

    M --> N["Customer 엔티티"]

    N --> O["Input Chunk"]

    O --> P["ItemProcessor"]

    P --> Q["ItemWriter"]

    Q --> R["Chunk Commit"]

    R --> S["ExecutionContext 상태 관리"]

    S --> K

    L -->|"아니요"| T["null 반환"]

    T --> U["ItemStream.close()"]

    U --> V["EntityManager 종료"]
```

이 구조에서 중요한 역할을 다시 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JpaCursorItemReader | JPA 기반 Cursor 데이터 조회 |
| EntityManagerFactory | EntityManager 생성 |
| EntityManager | JPQL 실행 및 엔티티 관리 |
| Query | JPQL 조회 객체 |
| getResultStream() | 조회 결과 Stream 제공 |
| Iterator | Stream에서 다음 Item 조회 |
| ExecutionContext | 재시작 상태 관리 |
| Input Chunk | 읽은 Item을 처리 단위로 구성 |
| ItemProcessor | 비즈니스 로직 처리 |
| ItemWriter | 최종 데이터 처리 |

가장 중요한 점은 JpaCursorItemReader가 EntityManager를 이용하여 JPQL을 실행하고, 결과 Stream의 Iterator를 통해 Item을 하나씩 반환한다는 것입니다.

---

### 정리

Spring Batch의 `JpaCursorItemReader`는 JPA 기반으로 데이터베이스의 데이터를 Cursor 방식으로 읽는 ItemReader 구현체입니다.

Spring Batch 4.3 버전부터 지원되었으며, 기존 JDBC 기반 Cursor 처리와 달리 JPA의 EntityManager와 JPQL을 이용합니다.

JpaCursorItemReader는 EntityManagerFactory를 통해 EntityManager를 생성합니다.

이후 JPQL Query를 생성하고 바인딩 파라미터를 설정합니다.

그리고 `Query.getResultStream()`을 호출하여 조회 결과 Stream을 준비합니다.

Step에서 read()가 호출되면 Stream의 Iterator를 이용하여 데이터를 하나씩 반환합니다.

이렇게 반환한 객체는 Spring Batch의 Chunk 처리 구조로 전달됩니다.

JpaCursorItemReader는 JdbcCursorItemReader와 달리 별도의 RowMapper를 사용하지 않습니다.

JPA 구현체가 엔티티 매핑 정보를 이용하여 조회 결과를 Java 객체로 변환하기 때문입니다.

또한 ItemStream을 구현하므로 open(), update(), close()를 통해 Reader의 초기화, 상태 저장, 종료를 관리할 수 있습니다.

ExecutionContext에는 현재 읽기 위치가 저장되며, 실패한 배치를 재시작할 때 활용할 수 있습니다.

하지만 실제 운영 환경에서는 몇 가지 중요한 사항을 고려해야 합니다.

첫 번째로 getResultStream()이 항상 메모리 효율적인 스트리밍을 보장하는 것은 아닙니다.

JPA 구현체에 따라 getResultList().stream()과 유사하게 동작할 수도 있으므로 실제 Fetch 동작을 확인해야 합니다.

두 번째로 JpaCursorItemReader는 JPA의 영속성 컨텍스트를 사용합니다.

따라서 조회한 엔티티가 영속성 컨텍스트에 누적될 수 있으며, 대량 데이터 처리에서는 메모리 사용량을 고려해야 합니다.

세 번째로 JpaCursorItemReader는 Thread-Safe하지 않습니다.

따라서 여러 스레드가 동일한 Reader를 공유하지 않도록 주의해야 합니다.

네 번째로 재시작 시에는 JPQL의 조회 결과 순서와 데이터 집합의 안정성이 중요합니다.

ExecutionContext에 읽기 위치를 저장하더라도 데이터가 변경되면 재시작 과정에서 중복이나 누락이 발생할 수 있습니다.

따라서 안정적인 JPA 기반 배치를 구축하려면 단순히 JpaCursorItemReader의 API를 설정하는 것뿐 아니라 **EntityManager의 생명주기, JPQL 실행 구조, 실제 스트리밍 동작, 영속성 컨텍스트, 트랜잭션 경계, 재시작 정책을 함께 이해해야 합니다.**

#### 한 줄 요약

**JpaCursorItemReader는 EntityManagerFactory를 이용하여 EntityManager를 생성하고 JPQL을 실행한 뒤, Query.getResultStream()의 Iterator를 통해 데이터를 하나씩 반환하는 Spring Batch의 JPA 기반 ItemReader이며, 대용량 처리 시 실제 스트리밍 여부와 영속성 컨텍스트, 트랜잭션, 재시작 안정성을 함께 고려해야 합니다.**

## JdbcPagingItemReader

### Spring Batch JdbcPagingItemReader의 개념과 내부 동작 및 PagingQueryProvider 활용 방법

Spring Batch는 데이터베이스에 저장된 대량의 데이터를 효율적으로 읽기 위해 Cursor와 Paging 기반의 ItemReader를 제공합니다.

앞서 살펴본 `JdbcCursorItemReader`는 JDBC의 `ResultSet`을 이용하여 데이터를 순차적으로 읽는 방식이었습니다.

반면 `JdbcPagingItemReader`는 전체 조회 결과를 일정한 크기로 나누어 여러 번 조회하는 Paging 방식으로 동작합니다.

예를 들어 데이터베이스에 100만 건의 고객 데이터가 존재한다고 가정하겠습니다.

일반적인 조회 방식으로 전체 데이터를 가져오면 많은 양의 데이터를 한 번에 처리해야 합니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
ORDER BY id;
```

조회 결과 전체를 List에 저장한다면 100만 개의 Customer 객체가 메모리에 생성될 수 있습니다.

이러한 구조에서는 메모리 사용량과 GC 부하가 증가할 수 있습니다.

따라서 대용량 배치에서는 한 번에 전체 데이터를 가져오는 대신 적절한 크기로 나누어 조회하는 것이 중요합니다.

`JdbcPagingItemReader`는 이러한 요구사항을 해결하기 위한 Spring Batch의 JDBC 기반 ItemReader입니다.

예를 들어 Page Size를 1,000으로 설정한다면 다음과 같은 구조로 동작합니다.

```text
Database
    │
    ├── 첫 번째 조회
    │       │
    │       ▼
    │   Customer 1 ~ 1000
    │       │
    │       ▼
    │   Item 단위 처리
    │
    ├── 두 번째 조회
    │       │
    │       ▼
    │   Customer 1001 ~ 2000
    │       │
    │       ▼
    │   Item 단위 처리
    │
    └── ...
```

이 과정에서 Spring Batch는 필요한 SQL을 자동으로 생성하고, 조회한 데이터를 Java 객체로 변환하여 Chunk 처리 과정에 전달합니다.

개발자는 데이터베이스 유형에 맞는 페이징 SQL을 직접 작성하지 않고도 `PagingQueryProvider`를 이용하여 조회 전략을 구성할 수 있습니다.

이번에는 다음 내용을 중심으로 JdbcPagingItemReader의 동작 원리를 살펴보겠습니다.

- JdbcPagingItemReader의 개념과 특징
- Cursor 방식과 Paging 방식의 차이
- PagingQueryProvider의 역할
- SqlPagingQueryProviderFactoryBean의 내부 동작
- JdbcPagingItemReaderBuilder의 주요 API
- 첫 번째 페이지와 이후 페이지의 SQL 생성 방식
- JdbcTemplate과 RowMapper를 이용한 객체 변환
- doRead(), doReadPage(), ExecutionContext의 동작
- 멀티스레드 환경에서의 스레드 안전성
- 실제 Spring Batch Job 구현
- Page Size와 Chunk Size의 관계
- 재시작 시 Sort Key를 활용하는 방법
- 대용량 데이터 처리 시 고려해야 할 실무 전략

---

### 개념

#### JdbcPagingItemReader란?

`JdbcPagingItemReader<T>`는 JDBC를 이용하여 데이터베이스의 데이터를 페이지 단위로 조회하는 ItemReader 구현체입니다.

데이터베이스에서 설정한 Page Size만큼 데이터를 조회하고, 조회한 결과를 내부에 보관한 뒤 `read()` 호출마다 하나씩 반환합니다.

현재 페이지의 데이터를 모두 소비하면 다음 페이지를 조회합니다.

이 과정은 더 이상 읽을 데이터가 없을 때까지 반복됩니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

| ID | FIRST_NAME |
|---:|---|
| 1 | user1 |
| 2 | user2 |
| 3 | user3 |
| 4 | user4 |
| 5 | user5 |
| 6 | user6 |
| 7 | user7 |
| 8 | user8 |

Page Size를 4로 설정하면 다음과 같이 데이터를 읽습니다.

```text
전체 데이터: 8건

Page Size: 4

첫 번째 페이지
    ├── user1
    ├── user2
    ├── user3
    └── user4

두 번째 페이지
    ├── user5
    ├── user6
    ├── user7
    └── user8
```

여기서 중요한 것은 데이터베이스에서 네 개의 행을 조회했다고 해서 `read()`가 네 개의 객체를 한 번에 반환하는 것은 아니라는 점입니다.

JdbcPagingItemReader는 내부적으로 네 개의 객체를 보관하더라도 `read()`가 호출될 때마다 하나의 객체를 반환합니다.

```java
Customer customer = reader.read();
```

즉, **데이터베이스 조회 단위는 Page Size이고, ItemReader의 반환 단위는 Item 하나입니다.**

#### 주요 특징

| 구분 | 설명 |
|---|---|
| 구현체 | JdbcPagingItemReader |
| 데이터 접근 | JDBC |
| 처리 방식 | Paging Based |
| SQL 생성 | PagingQueryProvider |
| 데이터베이스 접근 | DataSource |
| SQL 실행 | JdbcTemplate |
| 객체 변환 | RowMapper |
| 조회 단위 | Page Size |
| 반환 단위 | Item 하나 |
| 상태 관리 | ExecutionContext |
| 재시작 | 지원 |
| 스레드 안전성 | 읽기 처리 구간에서 지원 |
| 멀티스레드 상태 저장 | saveState(false) 권장 |

JdbcPagingItemReader는 기본적으로 `AbstractPagingItemReader`를 상속합니다.

따라서 페이지 번호, 페이지 크기, 현재 읽기 위치, 조회 결과 목록 등을 관리하는 공통 기능을 사용할 수 있습니다.

---

### 왜 JdbcPagingItemReader를 사용하는가?

#### 1. 대용량 데이터를 일정한 크기로 조회하기 위해

데이터베이스에서 100만 건을 한 번에 조회하면 많은 메모리를 사용할 수 있습니다.

반면 Paging 방식은 데이터를 일정한 크기로 나누어 조회할 수 있습니다.

```text
전체 데이터: 1,000,000건

Page Size: 1,000건

필요한 페이지 조회: 약 1,000회
```

한 번의 조회에서는 최대 1,000개의 데이터만 가져옵니다.

이후 해당 데이터를 처리한 뒤 다음 데이터를 조회합니다.

따라서 모든 데이터를 한 번에 List에 담는 방식보다 메모리 사용량을 제어하기 쉽습니다.

다만 Page Size가 지나치게 크면 그만큼 많은 객체가 메모리에 생성됩니다.

반대로 Page Size가 지나치게 작으면 SQL 실행 횟수가 증가할 수 있습니다.

따라서 적절한 Page Size를 설정해야 합니다.

#### 2. 데이터베이스별 Paging SQL을 직접 구현하지 않기 위해

데이터베이스는 종류에 따라 Paging을 구현하는 SQL 문법이 다를 수 있습니다.

예를 들어 다음과 같은 데이터베이스가 있습니다.

- MySQL
- PostgreSQL
- Oracle
- SQL Server
- H2
- MariaDB

MySQL과 PostgreSQL에서는 LIMIT, OFFSET을 사용할 수 있습니다.

Oracle과 SQL Server는 지원 버전과 SQL 문법에 따라 다른 형태의 Paging SQL을 사용합니다.

개발자가 모든 데이터베이스의 Paging SQL을 직접 작성하면 데이터베이스가 변경될 때 SQL도 수정해야 할 수 있습니다.

Spring Batch는 이러한 문제를 해결하기 위해 `PagingQueryProvider`를 제공합니다.

```mermaid
flowchart TD
    A["JdbcPagingItemReader"] --> B["PagingQueryProvider"]

    B --> C["MySqlPagingQueryProvider"]
    B --> D["PostgresPagingQueryProvider"]
    B --> E["OraclePagingQueryProvider"]
    B --> F["SqlServerPagingQueryProvider"]
    B --> G["H2PagingQueryProvider"]

    C --> H["DB별 Paging SQL"]
    D --> H
    E --> H
    F --> H
    G --> H
```

따라서 개발자는 SELECT, FROM, WHERE, 정렬 기준 등을 설정하고 실제 SQL 생성은 PagingQueryProvider에 위임할 수 있습니다.

#### 3. 페이지별 조회와 Chunk 처리를 분리하기 위해

Spring Batch에서는 데이터를 읽는 단위와 처리하는 단위가 다를 수 있습니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```text
Page Size = 100

Chunk Size = 20
```

JdbcPagingItemReader는 데이터베이스에서 최대 100개의 데이터를 조회합니다.

하지만 Spring Batch는 20개의 데이터를 하나의 Chunk로 구성합니다.

```text
Database
    │
    ▼
100건 조회
    │
    ▼
JdbcPagingItemReader
    │
    ├── Chunk 1: 20건
    ├── Chunk 2: 20건
    ├── Chunk 3: 20건
    ├── Chunk 4: 20건
    └── Chunk 5: 20건
```

이처럼 조회 단위와 트랜잭션 단위를 분리할 수 있습니다.

---

### Cursor 방식과 Paging 방식 비교

앞서 살펴본 JdbcCursorItemReader와 JdbcPagingItemReader의 차이를 살펴보겠습니다.

#### Cursor 방식

Cursor 방식은 일반적으로 SQL을 한 번 실행하여 ResultSet을 생성합니다.

이후 ResultSet의 커서를 이동하면서 데이터를 읽습니다.

```text
SQL 실행
   │
   ▼
ResultSet 생성
   │
   ▼
next()
   │
   ▼
Customer 1
   │
   ▼
next()
   │
   ▼
Customer 2
   │
   ▼
...
```

ResultSet을 유지하는 동안 데이터베이스 Connection이 필요할 수 있습니다.

#### Paging 방식

Paging 방식은 페이지가 필요할 때마다 새로운 SQL을 실행합니다.

```text
첫 번째 SQL 실행
      │
      ▼
Customer 1 ~ 10
      │
      ▼
Item 단위 반환
      │
      ▼
두 번째 SQL 실행
      │
      ▼
Customer 11 ~ 20
      │
      ▼
Item 단위 반환
```

Paging에서는 일반적으로 하나의 ResultSet을 Step 전체 실행 시간 동안 유지하지 않습니다.

각 페이지를 조회하기 위한 SQL이 별도로 실행됩니다.

다만 매번 새로운 물리적 Connection을 생성하는 것은 아닙니다.

Connection의 획득과 반환은 DataSource, Connection Pool, 트랜잭션 경계에 따라 결정됩니다.

#### 비교

| 구분 | JdbcCursorItemReader | JdbcPagingItemReader |
|---|---|---|
| 데이터 조회 | Cursor | Paging |
| SQL 실행 | 일반적으로 초기 1회 | 페이지마다 반복 |
| JDBC 결과 | ResultSet 유지 | 페이지 단위 결과 처리 |
| 반환값 | Item 하나 | Item 하나 |
| 주요 설정 | Fetch Size | Page Size |
| DB Connection | Cursor 유지 동안 점유 | 쿼리·트랜잭션에 따라 관리 |
| 메모리 관리 | JDBC 드라이버에 영향 | Page Size에 영향 |
| 재시작 | 읽은 Item 위치 기반 | 읽기 위치와 Sort Key 활용 |
| 스레드 안전성 | 보장하지 않음 | 제한적인 범위에서 지원 |

두 방식 중 어느 것이 항상 더 우수한 것은 아닙니다.

실제 데이터베이스 환경과 데이터 변경 가능성, SQL 실행 비용, 메모리 사용량을 기준으로 선택해야 합니다.

---

### PagingQueryProvider

#### PagingQueryProvider란?

`PagingQueryProvider`는 JdbcPagingItemReader가 페이지 단위로 데이터를 조회할 수 있도록 SQL을 생성하는 역할을 담당하는 인터페이스입니다.

JdbcPagingItemReader는 필요한 SQL을 직접 작성하지 않고 PagingQueryProvider에 SQL 생성을 위임합니다.

```mermaid
flowchart TD
    A["JdbcPagingItemReader"] --> B["PagingQueryProvider"]

    B --> C["SELECT 절"]
    B --> D["FROM 절"]
    B --> E["WHERE 절"]
    B --> F["SORT KEY"]

    C --> G["SQL 생성"]
    D --> G
    E --> G
    F --> G

    G --> H["JdbcTemplate"]

    H --> I["Database"]
```

PagingQueryProvider는 크게 두 종류의 SQL을 생성하는 기능을 제공합니다.

첫 번째는 최초 페이지를 조회하기 위한 SQL입니다.

두 번째는 이전 페이지의 마지막 정렬 키를 이용하여 후속 데이터를 조회하기 위한 SQL입니다.

이 차이가 JdbcPagingItemReader를 이해하는 핵심입니다.

#### PagingQueryProvider의 주요 역할

| 역할 | 설명 |
|---|---|
| 데이터베이스별 SQL 생성 | DBMS에 적합한 Paging SQL 생성 |
| 첫 페이지 조회 | 최초 조회용 SQL 생성 |
| 후속 페이지 조회 | 마지막 정렬 키를 이용한 SQL 생성 |
| 정렬 조건 생성 | Sort Key 기반 ORDER BY |
| 조회 조건 반영 | WHERE 조건 포함 |
| 데이터 정합성 지원 | 고유한 정렬 키 활용 |

---

### SqlPagingQueryProviderFactoryBean

#### 기본 개념

Spring Batch는 `SqlPagingQueryProviderFactoryBean`을 제공합니다.

이 클래스는 데이터베이스 유형에 맞는 PagingQueryProvider를 생성하는 FactoryBean입니다.

예를 들어 다음과 같은 데이터베이스를 사용한다고 가정하겠습니다.

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/batchdb
```

SqlPagingQueryProviderFactoryBean은 DataSource를 이용하여 데이터베이스 정보를 확인합니다.

이후 지원하는 데이터베이스 유형에 맞는 PagingQueryProvider를 선택할 수 있습니다.

```text
DataSource
    │
    ▼
DatabaseMetaData
    │
    ▼
DatabaseType 확인
    │
    ▼
SqlPagingQueryProviderFactoryBean
    │
    ▼
DBMS에 맞는 PagingQueryProvider 생성
```

여기서 데이터베이스 유형을 식별하는 작업은 단순히 JDBC URL 문자열에 `mysql`이라는 문자가 존재하는지 검사하는 과정으로 이해해서는 안 됩니다.

Spring Batch는 DataSource를 통해 JDBC 메타데이터를 확인하고 데이터베이스 유형을 판단할 수 있습니다.

#### SqlPagingQueryProviderFactoryBean 생성

다음과 같이 설정할 수 있습니다.

```java
@Bean
public PagingQueryProvider customerQueryProvider(
        DataSource dataSource
) throws Exception {

    SqlPagingQueryProviderFactoryBean factory =
            new SqlPagingQueryProviderFactoryBean();

    factory.setDataSource(dataSource);

    factory.setSelectClause("""
            SELECT
                id,
                first_name,
                last_name,
                birth_date
            """);

    factory.setFromClause("""
            FROM customer
            """);

    factory.setWhereClause("""
            WHERE first_name LIKE :firstName
            """);

    factory.setSortKeys(
            Map.of("id", Order.ASCENDING)
    );

    return factory.getObject();
}
```

이 설정은 다음과 같은 정보를 제공합니다.

| 설정 | 역할 |
|---|---|
| setDataSource() | 데이터베이스 정보 확인 |
| setSelectClause() | 조회할 컬럼 지정 |
| setFromClause() | 조회 대상 테이블 지정 |
| setWhereClause() | 조회 조건 지정 |
| setSortKeys() | 정렬 기준 지정 |
| getObject() | PagingQueryProvider 생성 |

이렇게 생성한 PagingQueryProvider를 JdbcPagingItemReader에 전달합니다.

```java
.queryProvider(customerQueryProvider)
```

---

### PagingQueryProvider의 필수 설정

PagingQueryProvider를 구성할 때 필수적인 설정과 선택적인 설정이 있습니다.

| 설정 | 필수 여부 | 설명 |
|---|---|---|
| SELECT | 필수 | 조회할 컬럼 |
| FROM | 필수 | 조회 대상 테이블 |
| Sort Key | 필수 | 정렬 기준 |
| WHERE | 선택 | 조회 조건 |
| GROUP BY | 선택 | 그룹화 조건 |

여기서 중요한 것은 Sort Key입니다.

PagingQueryProvider는 페이지 간에 데이터의 순서를 유지해야 합니다.

따라서 정렬 기준이 필요합니다.

일반적으로 Primary Key와 같이 고유성이 보장되는 컬럼을 사용하는 것이 좋습니다.

---

### Sort Key가 중요한 이유

#### Sort Key란?

Sort Key는 페이지 단위로 데이터를 조회할 때 정렬의 기준이 되는 컬럼입니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

| ID | FIRST_NAME |
|---:|---|
| 10 | Alice |
| 20 | Andrew |
| 30 | Amy |
| 40 | Alex |
| 50 | Anna |

Sort Key를 ID로 설정합니다.

```java
Map<String, Order> sortKeys =
        Map.of(
                "id",
                Order.ASCENDING
        );
```

이 경우 다음과 같은 정렬 기준이 적용됩니다.

```sql
ORDER BY id ASC
```

Spring Batch는 마지막으로 조회한 Sort Key를 이용하여 다음 데이터를 찾을 수 있습니다.

#### 첫 번째 페이지

Page Size가 2라고 가정하겠습니다.

최초 페이지에서는 다음과 같은 SQL을 사용할 수 있습니다.

```sql
SELECT
    id,
    first_name
FROM customer
ORDER BY id ASC
LIMIT 2;
```

결과는 다음과 같습니다.

```text
id = 10

id = 20
```

마지막 ID는 20입니다.

#### 두 번째 페이지

다음 페이지에서는 이전에 조회한 마지막 ID를 기준으로 후속 데이터를 조회할 수 있습니다.

개념적으로 다음과 같습니다.

```sql
SELECT
    id,
    first_name
FROM customer
WHERE id > 20
ORDER BY id ASC
LIMIT 2;
```

결과는 다음과 같습니다.

```text
id = 30

id = 40
```

#### 세 번째 페이지

마지막 ID는 40입니다.

따라서 다음과 같이 조회합니다.

```sql
SELECT
    id,
    first_name
FROM customer
WHERE id > 40
ORDER BY id ASC
LIMIT 2;
```

결과는 다음과 같습니다.

```text
id = 50
```

이러한 방식으로 마지막 정렬 키를 이용하여 다음 데이터를 조회할 수 있습니다.

**위 SQL은 동작 원리를 설명하기 위한 예시이며, 실제 생성되는 SQL은 DBMS별 PagingQueryProvider에 따라 달라집니다.**

---

### OFFSET Paging과 Spring Batch Paging의 차이

일반적인 OFFSET Paging에서는 다음과 같이 조회합니다.

```sql
SELECT *
FROM customer
ORDER BY id
LIMIT 100 OFFSET 10000;
```

이 SQL은 앞의 10,000건을 건너뛰고 다음 100건을 조회합니다.

하지만 OFFSET이 커질수록 건너뛰어야 할 데이터가 많아질 수 있습니다.

데이터베이스의 실행 계획에 따라 조회 비용도 증가할 수 있습니다.

반면 고유한 Sort Key를 기준으로 후속 데이터를 조회하면 다음과 같은 형태가 가능합니다.

```sql
SELECT *
FROM customer
WHERE id > 10000
ORDER BY id
LIMIT 100;
```

적절한 인덱스가 존재한다면 이러한 조회 방식은 큰 OFFSET을 사용하는 방식보다 효율적일 수 있습니다.

Spring Batch의 JdbcPagingItemReader는 첫 번째 페이지와 후속 페이지의 SQL을 구분하여 생성합니다.

따라서 모든 페이지를 단순히 OFFSET과 LIMIT만 증가시키는 구조로 이해해서는 안 됩니다.

특히 **후속 페이지의 마지막 정렬 키를 활용하는 구조는 데이터가 변경되는 상황에서 OFFSET 방식이 가지는 일부 문제를 완화하는 데 도움이 됩니다.**

하지만 Sort Key가 변경되거나 조회 조건 자체가 변경되는 경우에는 여전히 주의해야 합니다.

---

### JdbcPagingItemReaderBuilder

Spring Batch는 JdbcPagingItemReader를 생성하기 위한 Builder를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new JdbcPagingItemReaderBuilder<Customer>()
        .name("customerPagingReader")
        .dataSource(dataSource)
        .pageSize(10)
        .queryProvider(customerQueryProvider)
        .parameterValues(
                Map.of("firstName", "A%")
        )
        .beanRowMapper(Customer.class)
        .saveState(true)
        .build();
```

각 API의 역할은 다음과 같습니다.

| API | 설명 |
|---|---|
| name() | Reader 이름 지정 |
| dataSource() | DataSource 설정 |
| pageSize() | 페이지당 조회할 데이터 개수 |
| queryProvider() | Paging SQL 생성 전략 |
| rowMapper() | RowMapper 직접 설정 |
| beanRowMapper() | BeanPropertyRowMapper 자동 생성 |
| dataRowMapper() | DataClassRowMapper 생성 |
| selectClause() | SELECT 절 지정 |
| fromClause() | FROM 절 지정 |
| whereClause() | WHERE 절 지정 |
| groupClause() | GROUP BY 절 지정 |
| sortKeys() | 정렬 키 지정 |
| parameterValues() | SQL 바인딩 파라미터 설정 |
| fetchSize() | JDBC Fetch Size 힌트 |
| maxItemCount() | 최대 Item 수 제한 |
| currentItemCount() | 읽기 시작 위치 설정 |
| saveState() | 상태 저장 여부 |
| build() | JdbcPagingItemReader 생성 |

여기서 `queryProvider()`를 사용하는 방식과 SELECT, FROM, WHERE, SORT KEY를 Builder에서 직접 설정하는 방식은 구분해야 합니다.

---

### QueryProvider를 직접 설정하는 방법

JdbcPagingItemReaderBuilder는 크게 두 가지 방식으로 SQL을 구성할 수 있습니다.

#### 방법 1. PagingQueryProvider 직접 전달

```java
return new JdbcPagingItemReaderBuilder<Customer>()
        .name("customerPagingReader")
        .dataSource(dataSource)
        .pageSize(10)
        .queryProvider(customerQueryProvider)
        .parameterValues(
                Map.of("firstName", "A%")
        )
        .beanRowMapper(Customer.class)
        .build();
```

이 방식에서는 별도로 생성한 PagingQueryProvider를 전달합니다.

따라서 SELECT, FROM, WHERE, SORT KEY 등의 설정은 PagingQueryProvider에서 관리합니다.

#### 방법 2. Builder에서 SQL 구성 요소 직접 지정

```java
return new JdbcPagingItemReaderBuilder<Customer>()
        .name("customerPagingReader")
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
                Map.of("id", Order.ASCENDING)
        )
        .parameterValues(
                Map.of("firstName", "A%")
        )
        .beanRowMapper(Customer.class)
        .build();
```

이 방식에서는 Builder가 설정을 이용하여 적절한 PagingQueryProvider를 결정합니다.

두 방식 모두 JdbcPagingItemReader를 생성할 수 있습니다.

다만 `queryProvider()`를 명시적으로 전달하면 Builder에 설정한 SELECT, FROM, WHERE, GROUP BY, SORT KEY 관련 설정은 사용되지 않습니다.

따라서 QueryProvider를 직접 설정하는 방식과 Builder에서 SQL 구성 요소를 지정하는 방식을 혼합하지 않는 것이 좋습니다.

---

### parameterValues()

`parameterValues()`는 SQL의 바인딩 파라미터 값을 지정하는 API입니다.

예를 들어 다음 조건을 사용한다고 가정하겠습니다.

```sql
WHERE first_name LIKE :firstName
```

여기서 `:firstName`은 이름 기반 파라미터입니다.

따라서 다음과 같이 설정할 수 있습니다.

```java
.parameterValues(
        Map.of(
                "firstName",
                "A%"
        )
)
```

Map의 Key는 파라미터 이름입니다.

Map의 Value는 해당 파라미터에 전달할 값입니다.

실제 SQL은 PreparedStatement를 통해 바인딩됩니다.

따라서 문자열을 SQL에 직접 이어 붙일 필요가 없습니다.

#### 파라미터를 누락한 경우

다음과 같이 WHERE 조건을 지정했다고 가정하겠습니다.

```java
.whereClause("""
        WHERE first_name LIKE :firstName
        """)
```

하지만 parameterValues를 설정하지 않았습니다.

이 경우 SQL 실행 시 바인딩 파라미터에 필요한 값이 존재하지 않아 예외가 발생할 수 있습니다.

따라서 **WHERE 조건에서 이름 기반 파라미터를 사용했다면 반드시 대응하는 parameterValues를 설정해야 합니다.**

---

### pageSize()

`pageSize()`는 한 번의 페이지 조회에서 요청할 데이터의 개수를 설정합니다.

```java
.pageSize(10)
```

Page Size가 10이라면 한 번의 SQL 실행으로 최대 10건의 데이터를 조회합니다.

예를 들어 전체 조회 대상이 25건이라면 다음과 같이 처리할 수 있습니다.

```text
전체 데이터: 25건

Page Size: 10

첫 번째 조회
    └── 10건

두 번째 조회
    └── 10건

세 번째 조회
    └── 5건
```

중요한 점은 Page Size가 10이라고 해서 반드시 10개의 데이터를 조회한다는 의미는 아니라는 것입니다.

마지막 페이지에는 10개보다 적은 데이터가 포함될 수 있습니다.

또한 입력 데이터가 더 이상 존재하지 않는지 확인하는 과정에서 추가적인 빈 페이지 조회가 발생할 수도 있습니다.

---

### Page Size와 Chunk Size

Page Size와 Chunk Size는 서로 다른 역할을 합니다.

#### Page Size

Page Size는 데이터베이스에서 한 번에 조회할 데이터의 개수를 결정합니다.

```java
.pageSize(10)
```

#### Chunk Size

Chunk Size는 Spring Batch에서 몇 개의 Item을 하나의 처리 단위로 구성할지 결정합니다.

```java
.<Customer, Customer>chunk(10)
```

두 값이 같으면 페이지 단위와 Chunk 단위가 일치하기 때문에 이해하기 쉽습니다.

하지만 반드시 같아야 하는 것은 아닙니다.

#### 두 설정 비교

| 구분 | Page Size | Chunk Size |
|---|---|---|
| 설정 위치 | JdbcPagingItemReader | Step |
| 의미 | 페이지별 조회 크기 | Chunk당 처리 Item 수 |
| 관련 계층 | 데이터 조회 | Chunk 처리 및 트랜잭션 |
| SQL 실행 | 영향 있음 | 직접 결정하지 않음 |
| 커밋 단위 | 직접 결정하지 않음 | 영향 있음 |

예를 들어 다음과 같은 설정이 가능합니다.

```text
Page Size = 2

Chunk Size = 5
```

이 경우 JdbcPagingItemReader는 두 개씩 데이터를 조회합니다.

하지만 Spring Batch는 다섯 개의 Item을 하나의 Chunk로 구성합니다.

```text
첫 번째 조회
    ├── Item 1
    └── Item 2

두 번째 조회
    ├── Item 3
    └── Item 4

세 번째 조회
    └── Item 5

        │
        ▼

Chunk 1

Item 1
Item 2
Item 3
Item 4
Item 5
```

따라서 하나의 Chunk를 구성하는 동안 여러 번의 SQL이 실행될 수 있습니다.

실무에서는 Page Size와 Chunk Size를 독립적인 성능 조정 변수로 관리하는 것이 좋습니다.

---

### JdbcPagingItemReader의 내부 클래스 구조

JdbcPagingItemReader는 다음과 같은 상속 구조를 가집니다.

```mermaid
classDiagram
    class ItemReader {
        <<interface>>
        +read() T
    }

    class ItemStream {
        <<interface>>
        +open(ExecutionContext)
        +update(ExecutionContext)
        +close()
    }

    class AbstractItemCountingItemStreamItemReader {
        -int currentItemCount
        -int maxItemCount
        +read() T
        +open(ExecutionContext)
        +update(ExecutionContext)
        +close()
    }

    class AbstractPagingItemReader {
        -int page
        -int pageSize
        -List results
        +doRead() T
        +doReadPage()
        +jumpToItem(int)
    }

    class JdbcPagingItemReader {
        -DataSource dataSource
        -PagingQueryProvider queryProvider
        -RowMapper rowMapper
        +afterPropertiesSet()
        +doReadPage()
        +open(ExecutionContext)
        +update(ExecutionContext)
    }

    ItemReader <|.. AbstractItemCountingItemStreamItemReader
    ItemStream <|.. AbstractItemCountingItemStreamItemReader

    AbstractItemCountingItemStreamItemReader <|-- AbstractPagingItemReader
    AbstractPagingItemReader <|-- JdbcPagingItemReader
```

여기서 중요한 상위 클래스는 두 가지입니다.

`AbstractItemCountingItemStreamItemReader`는 읽은 Item의 개수와 재시작 상태를 관리합니다.

`AbstractPagingItemReader`는 페이지 번호, Page Size, 현재 페이지 결과와 다음 Item의 위치 등을 관리합니다.

JdbcPagingItemReader는 이러한 기능을 상속받아 실제 JDBC 기반 Paging SQL 실행과 객체 변환을 수행합니다.

---

### JdbcPagingItemReader의 내부 동작 원리

JdbcPagingItemReader의 내부 처리 과정은 다음과 같습니다.

```mermaid
flowchart TD
    A["Step 시작"] --> B["Reader 초기화"]

    B --> C["afterPropertiesSet()"]

    C --> D["JdbcTemplate 구성"]

    D --> E["PagingQueryProvider 초기화"]

    E --> F["ItemStream.open()"]

    F --> G["읽기 상태 복원"]

    G --> H["read()"]

    H --> I["doRead()"]

    I --> J{"현재 페이지 데이터 존재?"}

    J -->|"아니요"| K["doReadPage()"]

    K --> L["Paging SQL 실행"]

    L --> M["RowMapper"]

    M --> N["List<Customer> 생성"]

    N --> O["현재 페이지 결과 저장"]

    O --> P["Customer 하나 반환"]

    J -->|"예"| P

    P --> Q["Input Chunk"]

    Q --> R{"Chunk 완료?"}

    R -->|"아니요"| H

    R -->|"예"| S["ItemWriter"]

    S --> T["ExecutionContext 업데이트"]

    T --> U["트랜잭션 Commit"]

    U --> H
```

이 과정은 Cursor 방식과 차이가 있습니다.

JdbcCursorItemReader는 Reader를 열 때 ResultSet을 준비하고 커서를 유지합니다.

반면 JdbcPagingItemReader는 페이지가 필요할 때 SQL을 실행하여 데이터를 조회합니다.

핵심적인 메서드를 순서대로 살펴보겠습니다.

---

### 1. afterPropertiesSet(): Reader 초기화

JdbcPagingItemReader는 Spring의 InitializingBean을 구현합니다.

따라서 Bean 초기화 과정에서 `afterPropertiesSet()`을 통해 필수 설정을 검증하고 내부 객체를 준비할 수 있습니다.

주요 작업은 다음과 같습니다.

```text
afterPropertiesSet()
        │
        ▼
DataSource 검증
        │
        ▼
RowMapper 검증
        │
        ▼
PagingQueryProvider 검증
        │
        ▼
JdbcTemplate 구성
        │
        ▼
PagingQueryProvider 초기화
        │
        ▼
SQL 생성 준비
```

JdbcPagingItemReader는 JdbcTemplate을 이용하여 페이지별 SQL을 실행합니다.

또한 PagingQueryProvider를 이용하여 데이터베이스에 적합한 SQL을 생성합니다.

이때 최초 페이지 조회용 SQL과 후속 페이지 조회용 SQL을 구분하여 준비합니다.

---

### 2. open(): 읽기 상태 복원

Spring Batch는 Step 실행 시 ItemStream의 `open()`을 호출합니다.

```java
reader.open(executionContext);
```

이 과정에서는 ExecutionContext에 저장된 읽기 상태를 복원할 수 있습니다.

예를 들어 이전 실행에서 30건을 정상적으로 처리하고 커밋했다면 저장된 읽기 위치를 기반으로 재시작할 수 있습니다.

다만 JdbcPagingItemReader는 JdbcCursorItemReader처럼 Step 전체에서 유지할 ResultSet을 생성하는 구조가 아닙니다.

페이지 단위 조회에 필요한 상태를 준비하고, 실제 페이지 조회는 데이터가 필요해지는 시점에 수행합니다.

---

### 3. read(): Item 하나 읽기

Spring Batch의 Chunk 처리 엔진은 Reader의 read()를 호출합니다.

```java
Customer customer = reader.read();
```

JdbcPagingItemReader는 내부적으로 현재 페이지에서 반환할 Item이 존재하는지 확인합니다.

아직 조회한 페이지가 없다면 새로운 페이지를 조회합니다.

반면 현재 페이지에 남아 있는 데이터가 있다면 별도의 SQL 실행 없이 해당 객체를 반환합니다.

```text
read()
   │
   ▼
현재 페이지 확인
   │
   ├── 데이터 존재
   │       │
   │       ▼
   │   Customer 반환
   │
   └── 데이터 없음
           │
           ▼
       doReadPage()
           │
           ▼
       페이지 조회
           │
           ▼
       Customer 반환
```

이 과정에서 실제 데이터베이스 조회는 페이지가 필요할 때 수행됩니다.

---

### 4. doReadPage(): 페이지 데이터 조회

`doReadPage()`는 JdbcPagingItemReader에서 가장 중요한 메서드 중 하나입니다.

이 메서드는 현재 페이지에 필요한 데이터를 데이터베이스에서 조회합니다.

내부적으로 다음과 같은 작업을 수행합니다.

1. 현재 페이지 번호를 확인합니다.
2. 최초 페이지인지 후속 페이지인지 판단합니다.
3. PagingQueryProvider가 생성한 SQL을 사용합니다.
4. JdbcTemplate을 통해 SQL을 실행합니다.
5. RowMapper로 조회 결과를 Java 객체에 매핑합니다.
6. 변환된 객체를 현재 페이지 결과에 저장합니다.
7. 다음 페이지 조회에 사용할 정렬 키를 관리합니다.

개념적으로 다음과 같습니다.

```java
// 내부 구조를 이해하기 위한 의사 코드

void doReadPage() {

    String sql;

    if (page == 0) {
        sql = firstPageSql;
    } else {
        sql = remainingPagesSql;
    }

    List<Customer> pageResults =
            jdbcTemplate.query(
                    sql,
                    rowMapper
            );

    results = pageResults;
}
```

실제 구현에서는 바인딩 파라미터, 정렬 키, 재시작 상태, 조회 결과 등을 함께 처리합니다.

---

### 5. JdbcTemplate을 통한 SQL 실행

JdbcPagingItemReader는 JdbcTemplate을 사용하여 페이지 데이터를 조회합니다.

개념적으로 다음과 같습니다.

```java
List<Customer> customers =
        jdbcTemplate.query(
                sql,
                rowMapper
        );
```

여기서 JdbcTemplate은 JDBC 리소스 관리를 추상화합니다.

일반적으로 다음과 같은 작업을 수행합니다.

```text
JdbcTemplate
      │
      ▼
Connection 획득
      │
      ▼
PreparedStatement 생성
      │
      ▼
파라미터 바인딩
      │
      ▼
SQL 실행
      │
      ▼
ResultSet 처리
      │
      ▼
RowMapper 실행
      │
      ▼
List<Customer> 생성
```

따라서 JdbcPagingItemReader가 직접 Connection, PreparedStatement, ResultSet의 모든 처리를 구현할 필요는 없습니다.

JdbcTemplate이 이러한 작업을 담당합니다.

---

### 6. RowMapper를 이용한 객체 변환

JdbcPagingItemReader는 조회 결과를 Java 객체로 변환하기 위해 RowMapper를 사용합니다.

예를 들어 다음과 같은 SQL 결과가 있다고 가정하겠습니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 20 | Alice20 | Family020 |
| 40 | Alice40 | Family040 |

RowMapper는 각각의 행을 Customer 객체로 변환합니다.

```text
ResultSet
    │
    ▼
RowMapper
    │
    ├── Customer {
    │       id = 20
    │       firstName = "Alice20"
    │       lastName = "Family020"
    │   }
    │
    └── Customer {
            id = 40
            firstName = "Alice40"
            lastName = "Family040"
        }
```

JdbcPagingItemReader는 이러한 객체들을 내부 결과 목록에 저장합니다.

이후 read()가 호출될 때마다 하나의 객체를 반환합니다.

---

### 7. 현재 페이지의 데이터를 하나씩 반환

Page Size가 2라고 가정하겠습니다.

첫 번째 SQL 실행 결과는 다음과 같습니다.

```text
results

[0] Customer 20

[1] Customer 40
```

이제 read()가 호출됩니다.

```text
첫 번째 read()

results.get(0)

Customer 20 반환
```

두 번째 read()가 호출됩니다.

```text
두 번째 read()

results.get(1)

Customer 40 반환
```

세 번째 read()에서는 현재 페이지의 데이터가 모두 소비되었습니다.

따라서 다음 페이지를 조회합니다.

```text
세 번째 read()

현재 페이지 소진
      │
      ▼
doReadPage()
      │
      ▼
다음 SQL 실행
      │
      ▼
새로운 results
      │
      ▼
Customer 60 반환
```

이러한 방식으로 데이터를 처리합니다.

---

### 예제: JdbcPagingItemReader로 고객 데이터 조회하기

이번에는 실제 Spring Batch Job을 구성하여 고객 데이터를 Paging 방식으로 읽어보겠습니다.

Spring Boot 4.x와 Spring Batch 6.x의 패키지 구조를 기준으로 작성합니다.

#### 구현 요구사항

다음과 같은 기능을 구현하겠습니다.

1. Customer 테이블을 생성합니다.
2. Customer 데이터를 100건 입력합니다.
3. 이름이 A로 시작하는 고객을 조회합니다.
4. JdbcPagingItemReader로 데이터를 읽습니다.
5. PagingQueryProvider로 SQL을 생성합니다.
6. ID를 고유한 Sort Key로 설정합니다.
7. Page Size를 10으로 설정합니다.
8. Chunk Size를 10으로 설정합니다.
9. BeanPropertyRowMapper로 Customer 객체를 생성합니다.
10. ItemWriter에서 처리 결과를 출력합니다.

---

### 1. 프로젝트 구조

프로젝트 구조는 다음과 같습니다.

```text
src
 └── main
     ├── java
     │   └── com/example/batch
     │       ├── BatchApplication.java
     │       ├── Customer.java
     │       └── CustomerBatchConfig.java
     │
     └── resources
         ├── application.properties
         ├── schema.sql
         └── data.sql
```

---

### 2. 의존성 설정

Spring Boot 4.x 기반의 Gradle 프로젝트에서는 다음과 같은 의존성을 사용할 수 있습니다.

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
| h2 | 예제용 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 |

이번 예제에서는 H2 데이터베이스를 사용합니다.

실무에서는 PostgreSQL, MySQL, MSSQL 등 실제 사용하는 데이터베이스의 JDBC 드라이버를 적용하면 됩니다.

---

### 3. Customer 테이블 생성

`schema.sql` 파일을 생성합니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    birth_date DATE
);
```

Customer 테이블에는 다음 컬럼이 존재합니다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | BIGINT | 고객 식별자 |
| first_name | VARCHAR | 이름 |
| last_name | VARCHAR | 성 |
| birth_date | DATE | 생년월일 |

여기서 ID는 Primary Key입니다.

따라서 중복되지 않는 고유한 값을 가집니다.

이번 예제에서는 ID를 Paging의 Sort Key로 사용하겠습니다.

---

### 4. Customer 데이터 100건 생성

`data.sql` 파일을 생성합니다.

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
        WHEN MOD(X, 20) = 0
        THEN CONCAT('Alice', X)
        ELSE CONCAT('User', X)
    END,
    CONCAT(
        'Family',
        LPAD(CAST(X AS VARCHAR), 3, '0')
    ),
    DATE '1990-01-01'
FROM SYSTEM_RANGE(1, 100);
```

이 SQL은 H2의 SYSTEM_RANGE 기능을 사용하여 100건의 데이터를 생성합니다.

20의 배수인 고객은 이름이 Alice로 시작하도록 설정했습니다.

따라서 다음 5건이 조회 대상입니다.

| ID | FIRST_NAME | LAST_NAME |
|---:|---|---|
| 20 | Alice20 | Family020 |
| 40 | Alice40 | Family040 |
| 60 | Alice60 | Family060 |
| 80 | Alice80 | Family080 |
| 100 | Alice100 | Family100 |

---

### 5. Customer 클래스 생성

조회 결과를 매핑할 Customer 클래스를 생성합니다.

```java
package com.example.batch;

import java.time.LocalDate;

public class Customer {

    private Long id;

    private String firstName;

    private String lastName;

    private LocalDate birthDate;

    public Customer() {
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

    @Override
    public String toString() {

        return "Customer{" +
                "id=" + id +
                ", firstName='" + firstName + '\'' +
                ", lastName='" + lastName + '\'' +
                ", birthDate=" + birthDate +
                '}';
    }
}
```

이 클래스는 기본 생성자와 Setter를 가지고 있습니다.

따라서 BeanPropertyRowMapper를 이용하여 조회 결과를 자동으로 매핑할 수 있습니다.

예를 들어 다음과 같이 매핑됩니다.

| SQL 컬럼 | Java 필드 |
|---|---|
| id | id |
| first_name | firstName |
| last_name | lastName |
| birth_date | birthDate |

---

### 6. PagingQueryProvider Bean 생성

이번 예제에서 중요한 부분입니다.

JdbcPagingItemReader는 SQL을 생성하기 위해 PagingQueryProvider를 사용합니다.

먼저 PagingQueryProvider를 생성하겠습니다.

```java
@Bean
public PagingQueryProvider customerQueryProvider(
        DataSource dataSource
) throws Exception {

    SqlPagingQueryProviderFactoryBean factory =
            new SqlPagingQueryProviderFactoryBean();

    factory.setDataSource(dataSource);

    factory.setSelectClause("""
            SELECT
                id,
                first_name,
                last_name,
                birth_date
            """);

    factory.setFromClause("""
            FROM customer
            """);

    factory.setWhereClause("""
            WHERE first_name LIKE :firstName
            """);

    factory.setSortKeys(
            Map.of(
                    "id",
                    Order.ASCENDING
            )
    );

    return factory.getObject();
}
```

이 설정에서 중요한 부분은 다음과 같습니다.

#### DataSource 설정

```java
factory.setDataSource(dataSource);
```

DataSource를 이용하여 데이터베이스 유형을 확인합니다.

#### SELECT 설정

```java
factory.setSelectClause("""
        SELECT
            id,
            first_name,
            last_name,
            birth_date
        """);
```

조회할 컬럼을 지정합니다.

#### FROM 설정

```java
factory.setFromClause("""
        FROM customer
        """);
```

조회할 테이블을 지정합니다.

#### WHERE 설정

```java
factory.setWhereClause("""
        WHERE first_name LIKE :firstName
        """);
```

이름이 특정 문자열로 시작하는 고객을 조회하도록 설정합니다.

#### Sort Key 설정

```java
factory.setSortKeys(
        Map.of(
                "id",
                Order.ASCENDING
        )
);
```

고유한 ID를 오름차순으로 정렬합니다.

#### PagingQueryProvider 생성

```java
return factory.getObject();
```

설정한 내용을 기반으로 PagingQueryProvider를 생성합니다.

---

### 7. JdbcPagingItemReader Bean 생성

이제 JdbcPagingItemReader를 생성하겠습니다.

```java
@Bean
@StepScope
public JdbcPagingItemReader<Customer> customerPagingReader(
        DataSource dataSource,
        PagingQueryProvider customerQueryProvider
) throws Exception {

    return new JdbcPagingItemReaderBuilder<Customer>()
            .name("customerPagingReader")
            .dataSource(dataSource)
            .pageSize(10)
            .queryProvider(customerQueryProvider)
            .parameterValues(
                    Map.of(
                            "firstName",
                            "A%"
                    )
            )
            .beanRowMapper(Customer.class)
            .saveState(true)
            .build();
}
```

여기서 중요한 설정은 다음과 같습니다.

```java
.pageSize(10)
```

한 번의 조회에서 최대 10건의 데이터를 가져옵니다.

```java
.queryProvider(customerQueryProvider)
```

PagingQueryProvider를 이용하여 SQL을 생성합니다.

```java
.parameterValues(
        Map.of("firstName", "A%")
)
```

firstName이 A로 시작하는 데이터를 조회합니다.

```java
.beanRowMapper(Customer.class)
```

조회 결과를 Customer 객체로 변환합니다.

```java
.saveState(true)
```

배치 재시작을 위한 상태 저장을 활성화합니다.

---

### 8. Job과 Step 구성

전체 Batch 설정을 구성하겠습니다.

```java
package com.example.batch;

import java.util.Map;

import javax.sql.DataSource;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.database.JdbcPagingItemReader;
import org.springframework.batch.infrastructure.item.database.Order;
import org.springframework.batch.infrastructure.item.database.PagingQueryProvider;

import org.springframework.batch.infrastructure.item.database.builder.JdbcPagingItemReaderBuilder;

import org.springframework.batch.infrastructure.item.database.support.SqlPagingQueryProviderFactoryBean;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class CustomerBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder(
                "customerJob",
                jobRepository
        )
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            JdbcPagingItemReader<Customer> customerPagingReader,
            ItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder(
                "customerStep",
                jobRepository
        )
                .<Customer, Customer>chunk(10)
                .transactionManager(transactionManager)
                .reader(customerPagingReader)
                .writer(customerWriter)
                .build();
    }

    @Bean
    public PagingQueryProvider customerQueryProvider(
            DataSource dataSource
    ) throws Exception {

        SqlPagingQueryProviderFactoryBean factory =
                new SqlPagingQueryProviderFactoryBean();

        factory.setDataSource(dataSource);

        factory.setSelectClause("""
                SELECT
                    id,
                    first_name,
                    last_name,
                    birth_date
                """);

        factory.setFromClause("""
                FROM customer
                """);

        factory.setWhereClause("""
                WHERE first_name LIKE :firstName
                """);

        factory.setSortKeys(
                Map.of(
                        "id",
                        Order.ASCENDING
                )
        );

        return factory.getObject();
    }

    @Bean
    @StepScope
    public JdbcPagingItemReader<Customer> customerPagingReader(
            DataSource dataSource,
            PagingQueryProvider customerQueryProvider
    ) throws Exception {

        return new JdbcPagingItemReaderBuilder<Customer>()
                .name("customerPagingReader")
                .dataSource(dataSource)
                .pageSize(10)
                .queryProvider(customerQueryProvider)
                .parameterValues(
                        Map.of(
                                "firstName",
                                "A%"
                        )
                )
                .beanRowMapper(Customer.class)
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

위 설정은 하나의 Customer Job과 Step을 구성합니다.

Page Size와 Chunk Size는 모두 10입니다.

따라서 한 번의 페이지 조회에서 가져온 데이터를 하나의 Chunk로 처리할 수 있습니다.

다만 실제 조회 결과가 10건보다 적으면 마지막 Chunk는 남아 있는 데이터만 처리합니다.

---

### 9. Spring Boot 설정

`application.properties`를 작성합니다.

```properties
spring.application.name=spring-batch-jdbc-paging

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.sql.init.mode=always

spring.batch.jdbc.initialize-schema=always
spring.batch.job.enabled=true
```

이 설정에서는 H2 데이터베이스를 사용합니다.

`spring.sql.init.mode=always`는 schema.sql과 data.sql을 실행하는 데 사용됩니다.

`spring.batch.jdbc.initialize-schema=always`는 Spring Batch의 메타데이터 테이블을 초기화하는 데 사용됩니다.

두 설정은 서로 다른 목적입니다.

#### Spring Boot 실행 클래스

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

이 명령은 Gradle의 bootRun 작업을 실행하여 Spring Boot 애플리케이션을 시작합니다.

애플리케이션이 시작되면 Batch Job이 실행됩니다.

---

### 10. 실행 결과

Customer 테이블에는 총 100건의 데이터가 존재합니다.

하지만 WHERE 조건은 다음과 같습니다.

```sql
WHERE first_name LIKE 'A%'
```

따라서 조회 대상은 5건입니다.

Page Size는 10입니다.

그러므로 최초 페이지 조회에서 5건을 가져올 수 있습니다.

```text
Page 0

Customer 20
Customer 40
Customer 60
Customer 80
Customer 100
```

이후 read()가 호출될 때마다 하나의 Customer 객체를 반환합니다.

```text
read() → Customer 20

read() → Customer 40

read() → Customer 60

read() → Customer 80

read() → Customer 100
```

최종적으로 ItemWriter에 5건의 데이터가 전달됩니다.

예상 출력은 다음과 같습니다.

```text
WRITE CHUNK SIZE: 5

WRITE: Customer{id=20, firstName='Alice20', lastName='Family020', birthDate=1990-01-01}

WRITE: Customer{id=40, firstName='Alice40', lastName='Family040', birthDate=1990-01-01}

WRITE: Customer{id=60, firstName='Alice60', lastName='Family060', birthDate=1990-01-01}

WRITE: Customer{id=80, firstName='Alice80', lastName='Family080', birthDate=1990-01-01}

WRITE: Customer{id=100, firstName='Alice100', lastName='Family100', birthDate=1990-01-01}
```

Chunk Size는 10이지만 실제 조회 결과는 5건입니다.

따라서 하나의 Chunk에 5건이 포함됩니다.

| 항목 | 값 |
|---|---:|
| 전체 Customer | 100건 |
| 조회 조건에 일치하는 데이터 | 5건 |
| Page Size | 10 |
| Chunk Size | 10 |
| Read Count | 5 |
| Write Count | 5 |
| 데이터가 포함된 Chunk | 1개 |

이 과정에서 중요한 것은 Page Size가 실제 조회 건수보다 크더라도 정상적으로 데이터를 처리할 수 있다는 점입니다.

---

### Page Size를 변경하면 어떻게 동작할까?

이번에는 Page Size를 2로 변경하겠습니다.

```java
.pageSize(2)
```

Chunk Size는 10으로 유지합니다.

```java
.<Customer, Customer>chunk(10)
```

전체 조회 대상은 5건입니다.

따라서 실제 데이터를 포함하는 페이지는 다음과 같이 구성됩니다.

```text
Page 0
    ├── Customer 20
    └── Customer 40

Page 1
    ├── Customer 60
    └── Customer 80

Page 2
    └── Customer 100
```

각 페이지를 조회할 때마다 새로운 SQL이 실행됩니다.

#### 첫 번째 조회

Page 0에서는 첫 번째 SQL을 실행합니다.

개념적으로 다음과 같습니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
WHERE first_name LIKE 'A%'
ORDER BY id ASC
LIMIT 2;
```

결과는 다음과 같습니다.

```text
Customer 20
Customer 40
```

#### 두 번째 조회

Page 1에서는 마지막 Sort Key인 ID 40을 기준으로 다음 데이터를 조회합니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
WHERE first_name LIKE 'A%'
  AND id > 40
ORDER BY id ASC
LIMIT 2;
```

결과는 다음과 같습니다.

```text
Customer 60
Customer 80
```

#### 세 번째 조회

Page 2에서는 ID 80보다 큰 데이터를 조회합니다.

```sql
SELECT
    id,
    first_name,
    last_name,
    birth_date
FROM customer
WHERE first_name LIKE 'A%'
  AND id > 80
ORDER BY id ASC
LIMIT 2;
```

결과는 다음과 같습니다.

```text
Customer 100
```

이러한 방식으로 페이지 번호가 증가하면서 데이터를 조회합니다.

다만 실제 생성되는 SQL은 사용 중인 데이터베이스의 PagingQueryProvider 구현 방식에 따라 달라집니다.

#### 최종 결과

| Page | 조회한 데이터 | 조회 건수 |
|---:|---|---:|
| 0 | 20, 40 | 2 |
| 1 | 60, 80 | 2 |
| 2 | 100 | 1 |
| 합계 | 5건 | 5 |

실제 데이터를 포함하는 페이지는 세 개입니다.

하지만 Chunk Size가 10이므로 모든 데이터는 하나의 Chunk로 처리됩니다.

또한 입력 종료를 확인하기 위해 다음 빈 페이지를 조회할 수 있습니다.

따라서 실제 SQL 실행 횟수는 데이터가 포함된 페이지 수보다 많을 수 있습니다.

---

### doReadPage()의 결과 관리

JdbcPagingItemReader는 페이지 조회 결과를 내부적으로 보관합니다.

예를 들어 첫 번째 페이지를 조회하면 다음과 같은 결과가 생성됩니다.

```text
results

[0] Customer 20

[1] Customer 40
```

이후 read()를 호출하면 현재 위치의 객체를 반환합니다.

```text
read()

current = 0

return results.get(0)
```

다음 read()에서는 다음 객체를 반환합니다.

```text
read()

current = 1

return results.get(1)
```

현재 페이지의 모든 데이터를 읽으면 다음 페이지를 조회합니다.

이때 기존 페이지 결과를 교체하고 새로운 결과를 저장합니다.

```text
Page 0

results = [
    Customer 20,
    Customer 40
]
```

```text
Page 1

results = [
    Customer 60,
    Customer 80
]
```

```text
Page 2

results = [
    Customer 100
]
```

이러한 구조에서는 전체 100만 건을 하나의 List로 구성할 필요가 없습니다.

Page Size에 맞는 데이터만 조회하여 순차적으로 처리할 수 있습니다.

---

### JdbcPagingItemReader의 스레드 안전성

JdbcPagingItemReader는 JdbcCursorItemReader와 달리 읽기 처리에 대한 스레드 안전성을 지원합니다.

이 차이는 멀티스레드 기반 배치를 구성할 때 중요합니다.

#### JdbcCursorItemReader

JdbcCursorItemReader는 하나의 ResultSet을 유지합니다.

여러 스레드가 동일한 ResultSet과 읽기 상태에 동시에 접근하면 문제가 발생할 수 있습니다.

```text
Thread 1 ──┐
           │
           ▼
        ResultSet
           ▲
           │
Thread 2 ──┘
```

이 경우 Cursor 위치와 Reader 상태 정보에 경쟁 조건이 발생할 수 있습니다.

#### JdbcPagingItemReader

JdbcPagingItemReader는 페이지 결과와 현재 읽기 위치를 관리합니다.

구현체는 읽기 처리 구간에서 동기화를 적용하여 여러 스레드가 동시에 해당 상태를 변경하지 않도록 합니다.

개념적으로 다음과 같습니다.

```java
// 동작 원리를 설명하기 위한 의사 코드

public Customer doRead() {

    synchronized (lock) {

        if (currentPageIsExhausted()) {
            doReadPage();
        }

        return getNextItem();
    }
}
```

이러한 동기화는 여러 스레드가 동시에 페이지 결과나 현재 읽기 위치를 변경하는 문제를 방지하는 데 도움이 됩니다.

하지만 여기서 중요한 점이 있습니다.

**JdbcPagingItemReader의 읽기 처리 구간이 스레드 안전하다는 사실이 멀티스레드 Step 전체의 재시작 안정성과 데이터 처리 순서를 보장한다는 의미는 아닙니다.**

여러 스레드가 각각 Item을 읽은 뒤 Processor와 Writer를 실행한다면 실제 작업 완료 순서는 달라질 수 있습니다.

따라서 멀티스레드 환경에서는 Reader뿐 아니라 Processor와 Writer의 스레드 안전성도 함께 고려해야 합니다.

---

### 멀티스레드 환경에서 saveState(false)를 사용하는 이유

JdbcPagingItemReader는 ExecutionContext에 읽기 상태를 저장할 수 있습니다.

```java
.saveState(true)
```

하지만 여러 스레드가 동일한 Reader를 공유하는 환경에서는 읽기 완료 순서와 처리 완료 순서가 달라질 수 있습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Thread 1
    │
    ├── Item 1 읽기
    └── 처리 중

Thread 2
    │
    ├── Item 2 읽기
    └── 처리 완료

Thread 3
    │
    ├── Item 3 읽기
    └── 처리 완료
```

이때 Thread 1은 아직 Item 1을 처리하지 못했지만 다른 스레드는 이후 데이터를 처리했을 수 있습니다.

단순히 가장 마지막에 읽은 위치를 체크포인트로 저장하면 재시작 시 어떤 Item을 다시 처리해야 하는지 판단하기 어려워질 수 있습니다.

따라서 Spring Batch 공식 API에서는 멀티스레드 클라이언트에서 JdbcPagingItemReader를 사용할 경우 다음 설정을 권장합니다.

```java
.saveState(false)
```

이 설정은 Reader의 읽기 상태를 저장하지 않습니다.

따라서 Reader 자체의 체크포인트 기반 재시작 기능은 사용할 수 없습니다.

#### 단일 스레드 환경

```java
.saveState(true)
```

정상적인 읽기 상태를 저장하여 재시작에 활용할 수 있습니다.

#### 멀티스레드 환경

```java
.saveState(false)
```

읽기 상태 저장을 비활성화하여 동시 실행 중 체크포인트의 불일치 문제를 피하는 방향으로 구성합니다.

하지만 이 경우 배치가 실패했을 때 어디서부터 다시 읽어야 하는지 별도의 전략이 필요합니다.

따라서 재시작 안정성이 매우 중요한 배치에서는 Partitioning을 통해 각 작업 범위와 Reader를 분리하는 구조도 고려해야 합니다.

---

### ExecutionContext와 재시작

JdbcPagingItemReader는 단일 스레드 환경에서 ExecutionContext를 이용하여 재시작 상태를 관리할 수 있습니다.

예를 들어 다음과 같은 데이터를 처리한다고 가정하겠습니다.

```text
Customer 1
Customer 2
Customer 3
...
Customer 100
```

Page Size는 10입니다.

Chunk Size도 10입니다.

처리 과정은 다음과 같습니다.

```text
Chunk 1
Customer 1 ~ 10
COMMIT

Chunk 2
Customer 11 ~ 20
COMMIT

Chunk 3
Customer 21 ~ 30
ERROR
```

이 경우 Chunk 1과 Chunk 2가 정상적으로 커밋되었습니다.

따라서 마지막으로 정상 처리한 위치는 Customer 20입니다.

Spring Batch는 ExecutionContext에 읽기 위치와 Paging 복원에 필요한 상태를 저장할 수 있습니다.

재시작 시에는 해당 정보를 이용하여 처리 위치를 복원합니다.

```text
ExecutionContext
        │
        ▼
마지막 커밋된 읽기 상태
        │
        ▼
Job 재시작
        │
        ▼
PagingQueryProvider
        │
        ▼
후속 데이터 조회
```

JdbcPagingItemReader는 재시작 시 마지막 정렬 키를 활용하여 필요한 데이터를 조회할 수 있습니다.

따라서 성공적으로 처리된 데이터가 삭제되거나 변경된 경우에도 단순한 OFFSET 방식보다 안정적으로 처리 위치를 찾을 수 있습니다.

다만 Sort Key가 고유하고 안정적이어야 합니다.

또한 조회 조건이나 정렬 키 자체가 변경되는 경우에는 추가적인 검증이 필요합니다.

---

### Sort Key가 중복되면 발생하는 문제

Sort Key는 가능한 한 고유한 컬럼을 사용해야 합니다.

예를 들어 다음 데이터가 있다고 가정하겠습니다.

| ID | STATUS |
|---:|---|
| 1 | READY |
| 2 | READY |
| 3 | READY |
| 4 | READY |
| 5 | READY |

여기서 STATUS를 Sort Key로 사용한다고 가정하겠습니다.

```java
.sortKeys(
        Map.of(
                "status",
                Order.ASCENDING
        )
)
```

하지만 모든 데이터의 STATUS 값이 READY입니다.

따라서 고유한 정렬 순서를 만들 수 없습니다.

이러한 상황에서 마지막 Sort Key만을 이용하여 다음 데이터를 조회하면 일부 데이터가 누락될 가능성이 있습니다.

반면 ID를 Sort Key로 사용하면 다음과 같이 고유한 정렬 기준을 사용할 수 있습니다.

```java
.sortKeys(
        Map.of(
                "id",
                Order.ASCENDING
        )
)
```

ID는 Primary Key이므로 중복되지 않습니다.

따라서 Paging의 Sort Key로 사용하기에 적합합니다.

---

### 실무에서의 활용

#### 1. 고유한 Sort Key를 반드시 지정

JdbcPagingItemReader는 정렬 키를 이용하여 다음 데이터를 조회합니다.

따라서 Sort Key는 데이터가 중복되지 않는 고유한 값을 사용해야 합니다.

일반적으로 Primary Key를 사용하는 것이 좋습니다.

```java
.sortKeys(
        Map.of(
                "id",
                Order.ASCENDING
        )
)
```

정렬 키가 고유하지 않으면 데이터가 중복되거나 누락될 수 있습니다.

#### 2. Sort Key에 적절한 인덱스 생성

Paging 조회에서는 정렬 기준과 조회 조건이 중요합니다.

예를 들어 다음 SQL을 사용한다고 가정하겠습니다.

```sql
SELECT
    id,
    first_name,
    last_name
FROM customer
WHERE first_name LIKE 'A%'
ORDER BY id;
```

이 경우 인덱스 설계를 고려할 수 있습니다.

```sql
CREATE INDEX idx_customer_first_name_id
ON customer(first_name, id);
```

다만 인덱스의 효과는 실제 데이터 분포와 데이터베이스의 실행 계획에 따라 달라집니다.

따라서 단순히 인덱스를 추가하는 것보다 EXPLAIN 등을 이용하여 실제 조회 계획을 확인하는 것이 좋습니다.

#### 3. Page Size를 지나치게 크게 설정하지 않기

Page Size를 크게 설정하면 SQL 실행 횟수를 줄일 수 있습니다.

하지만 한 번의 조회에서 많은 데이터를 가져오므로 메모리 사용량이 증가할 수 있습니다.

예를 들어 다음과 같이 설정했다고 가정하겠습니다.

```java
.pageSize(50000)
```

한 페이지에서 최대 50,000개의 객체를 생성할 수 있습니다.

Customer 객체가 크거나 복잡하다면 상당한 메모리가 필요할 수 있습니다.

따라서 실제 데이터 크기와 Heap 사용량을 고려하여 Page Size를 조절해야 합니다.

#### 4. Page Size를 지나치게 작게 설정하지 않기

반대로 Page Size를 너무 작게 설정하면 SQL 실행 횟수가 증가할 수 있습니다.

예를 들어 전체 데이터가 100만 건이라고 가정하겠습니다.

| Page Size | 데이터를 포함하는 최소 페이지 수 |
|---:|---:|
| 10 | 100,000 |
| 100 | 10,000 |
| 1,000 | 1,000 |
| 10,000 | 100 |

Page Size가 작을수록 많은 SQL 실행이 필요합니다.

따라서 Page Size를 줄이면 메모리 사용량은 감소할 수 있지만 DB I/O 비용이 증가할 수 있습니다.

#### 5. Page Size와 Chunk Size를 분리하여 측정

Page Size와 Chunk Size는 서로 다른 역할을 합니다.

따라서 다음과 같은 조합을 비교할 수 있습니다.

| Page Size | Chunk Size |
|---:|---:|
| 100 | 100 |
| 500 | 100 |
| 1,000 | 100 |
| 1,000 | 500 |

이때 전체 처리 시간뿐 아니라 다음 지표를 함께 확인하는 것이 좋습니다.

- SQL 실행 횟수
- 평균 페이지 조회 시간
- Heap 사용량
- GC 발생 빈도
- Chunk 커밋 횟수
- ItemWriter 처리 시간

이러한 측정을 통해 실제 환경에 적합한 설정을 결정할 수 있습니다.

#### 6. 멀티스레드 환경에서는 saveState(false) 고려

JdbcPagingItemReader는 읽기 처리 구간에서 스레드 안전성을 제공합니다.

하지만 여러 스레드가 동일한 Reader를 공유하는 경우 재시작 상태를 안전하게 관리하기 어려울 수 있습니다.

따라서 공식적으로 권장되는 설정을 고려해야 합니다.

```java
.saveState(false)
```

이 경우 체크포인트 기반 재시작 기능을 사용할 수 없으므로 실패한 데이터를 다시 처리하는 별도의 전략이 필요합니다.

#### 7. 재시작이 중요하다면 Partitioning 고려

대량 데이터를 병렬로 처리하면서 재시작 안정성도 확보해야 한다면 Partitioning을 고려할 수 있습니다.

예를 들어 고객 데이터를 ID 범위로 나누겠습니다.

```text
Partition 1
ID 1 ~ 100000

Partition 2
ID 100001 ~ 200000

Partition 3
ID 200001 ~ 300000
```

각 Partition은 독립적인 Reader를 사용합니다.

따라서 각 Reader가 자신에게 할당된 범위만 조회하도록 구성할 수 있습니다.

이러한 구조는 하나의 Reader를 여러 스레드에서 공유하는 방식보다 읽기 상태와 실패 범위를 명확하게 관리하기 쉽습니다.

#### 8. 처리 중 데이터 변경에 주의

Paging은 여러 SQL을 실행하여 데이터를 조회합니다.

따라서 첫 번째 페이지와 두 번째 페이지를 조회하는 사이에 데이터가 변경될 수 있습니다.

특히 다음과 같은 상황을 고려해야 합니다.

```text
Page 0 조회
      │
      ▼
데이터 처리
      │
      ▼
다른 트랜잭션에서 데이터 변경
      │
      ▼
Page 1 조회
```

이때 조회 조건이나 Sort Key가 변경되면 페이지 간 데이터 정합성에 문제가 발생할 수 있습니다.

따라서 정산이나 데이터 이관과 같이 처리 대상이 명확해야 하는 작업에서는 배치 시작 시 처리 범위를 확정하는 방법을 고려할 수 있습니다.

#### 9. WHERE 조건이 변경되는 배치의 안정성 검토

예를 들어 READY 상태의 데이터를 조회한 뒤 DONE 상태로 변경하는 배치를 생각해 보겠습니다.

```sql
SELECT *
FROM customer
WHERE status = 'READY'
ORDER BY id;
```

ItemWriter에서는 다음과 같이 상태를 변경합니다.

```sql
UPDATE customer
SET status = 'DONE'
WHERE id = ?;
```

이 경우 조회 대상 집합이 실행 중 변경됩니다.

단순 OFFSET Paging에서는 앞부분의 데이터가 사라지면서 일부 데이터를 건너뛸 수 있습니다.

JdbcPagingItemReader의 정렬 키 기반 후속 조회는 이러한 문제의 일부를 완화할 수 있습니다.

하지만 조회 중 데이터가 추가되거나 Sort Key가 변경되는 경우에는 여전히 문제가 발생할 수 있습니다.

따라서 처리 대상의 안정성을 보장하는 것이 중요합니다.

#### 10. 조회 조건과 정렬 키를 함께 고려한 인덱스 설계

Paging 성능은 Page Size만으로 결정되지 않습니다.

SQL의 WHERE 조건과 ORDER BY 조건에 적절한 인덱스가 있는지도 중요합니다.

특히 Sort Key가 고유하더라도 실제 조회에 사용되는 WHERE 조건이 비효율적이라면 페이지 조회 시간이 길어질 수 있습니다.

따라서 실제 실행 계획을 확인하여 인덱스 사용 여부와 정렬 비용을 분석해야 합니다.

#### 11. Reader와 Writer의 병목 구분

배치 실행 시간이 길다고 해서 Reader가 반드시 병목인 것은 아닙니다.

예를 들어 다음과 같은 처리 시간이 측정되었다고 가정하겠습니다.

```text
Page 조회: 0.2초

RowMapper: 0.1초

ItemProcessor: 1초

ItemWriter: 5초
```

이 경우 실제 병목은 ItemWriter일 가능성이 높습니다.

따라서 Page Size만 조정해도 전체 처리 시간이 크게 개선되지 않을 수 있습니다.

실무에서는 Reader, Processor, Writer의 처리 시간을 구분하여 측정하는 것이 좋습니다.

#### 12. 재시작 시 동일한 데이터 집합을 유지

JdbcPagingItemReader는 ExecutionContext에 저장된 상태를 이용하여 재시작할 수 있습니다.

하지만 이전 실행과 재시작 실행 사이에 조회 대상이 크게 변경되었다면 문제가 발생할 수 있습니다.

따라서 다음과 같은 사항을 고려해야 합니다.

- Sort Key의 고유성
- Sort Key의 변경 가능성
- 조회 조건의 변경 여부
- 입력 데이터의 추가·삭제 여부
- ItemWriter의 멱등성
- 실패한 Chunk의 재처리 정책

이러한 사항을 검증해야 안정적인 재시작 구조를 구성할 수 있습니다.

---

### JdbcCursorItemReader와 JdbcPagingItemReader의 선택 기준

두 Reader의 차이를 정리하면 다음과 같습니다.

| 고려사항 | JdbcCursorItemReader | JdbcPagingItemReader |
|---|---|---|
| 데이터 접근 | Cursor 기반 | Paging 기반 |
| SQL 실행 횟수 | 상대적으로 적음 | 페이지마다 실행 |
| Connection 유지 | 장시간 점유 가능 | 조회·트랜잭션 범위에 따라 결정 |
| 메모리 사용 | JDBC Fetch 설정에 영향 | Page Size에 영향 |
| 정렬 기준 | 재시작을 위해 중요 | 고유한 Sort Key 필요 |
| 재시작 | 읽기 위치 기반 | 읽기 위치와 Sort Key 활용 |
| 동시성 | Reader 공유 시 주의 | 제한적인 읽기 스레드 안전성 제공 |
| 주요 성능 변수 | Fetch Size | Page Size |
| 주요 위험 | Connection 장기 점유 | 데이터 변경과 Paging 정합성 |

Cursor 방식은 데이터베이스의 ResultSet을 유지하며 순차적으로 읽는 작업에 적합합니다.

반면 Paging 방식은 데이터를 일정한 크기로 나누어 조회하고, 각 페이지의 처리 결과를 활용하는 구조에 적합합니다.

실무에서는 데이터량, 데이터베이스의 특성, SQL 실행 계획, 메모리 제한, Connection Pool, 재시작 요구사항 등을 고려하여 선택해야 합니다.

---

### 전체 구조

지금까지 살펴본 JdbcPagingItemReader의 전체 동작 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["JdbcPagingItemReader"]

    C --> D["PagingQueryProvider"]

    D --> E["DB별 Paging SQL 생성"]

    E --> F["JdbcTemplate"]

    F --> G["Database"]

    G --> H["ResultSet"]

    H --> I["RowMapper"]

    I --> J["List<Customer>"]

    J --> K["현재 페이지 결과 저장"]

    K --> L["read()"]

    L --> M["Customer 하나 반환"]

    M --> N["Input Chunk"]

    N --> O["ItemProcessor"]

    O --> P["ItemWriter"]

    P --> Q["ExecutionContext 업데이트"]

    Q --> R["Chunk Commit"]

    R --> S{"다음 데이터 존재?"}

    S -->|"예"| L

    S -->|"아니요"| T["Step 종료"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JdbcPagingItemReader | Paging 기반 데이터 조회 |
| PagingQueryProvider | 데이터베이스별 SQL 생성 |
| SqlPagingQueryProviderFactoryBean | DBMS 유형에 맞는 Provider 생성 |
| DataSource | DB Connection 제공 |
| JdbcTemplate | SQL 실행 및 JDBC 리소스 관리 |
| RowMapper | 조회 결과를 Java 객체로 변환 |
| Page Size | 페이지별 조회 크기 |
| Chunk Size | Chunk 처리 및 커밋 단위 |
| ExecutionContext | 재시작 상태 관리 |
| Sort Key | 정렬 및 후속 페이지 조회 기준 |

핵심은 JdbcPagingItemReader가 PagingQueryProvider를 이용하여 페이지별 SQL을 생성하고, JdbcTemplate을 통해 데이터를 조회한 뒤, RowMapper로 변환한 객체를 하나씩 반환한다는 것입니다.

---

### 정리

Spring Batch의 `JdbcPagingItemReader`는 JDBC를 이용하여 데이터베이스의 데이터를 페이지 단위로 조회하는 ItemReader 구현체입니다.

Cursor 방식과 달리 하나의 ResultSet을 Step 전체 실행 시간 동안 유지하지 않고, 페이지가 필요할 때마다 별도의 SQL을 실행합니다.

이때 Page Size를 이용하여 한 번에 조회할 데이터 개수를 지정합니다.

조회한 결과는 RowMapper를 통해 Java 객체로 변환되며, 현재 페이지 결과에 보관됩니다.

이후 read()가 호출될 때마다 하나의 객체를 반환합니다.

현재 페이지의 데이터를 모두 소비하면 다음 페이지를 조회합니다.

JdbcPagingItemReader는 `PagingQueryProvider`를 이용하여 SQL을 생성합니다.

PagingQueryProvider는 데이터베이스마다 다른 Paging SQL 문법을 추상화합니다.

또한 SqlPagingQueryProviderFactoryBean은 DataSource를 이용하여 데이터베이스 유형을 확인하고 적절한 PagingQueryProvider를 생성합니다.

개발자는 SELECT, FROM, WHERE, Sort Key 등의 정보를 설정하여 데이터베이스별 Paging SQL을 구성할 수 있습니다.

특히 중요한 것은 **Sort Key가 고유한 값을 가져야 한다는 점**입니다.

JdbcPagingItemReader는 첫 번째 페이지와 이후 페이지를 조회하는 SQL을 구분하며, 마지막 정렬 키를 이용하여 후속 데이터를 조회합니다.

따라서 Sort Key가 중복되면 일부 데이터가 누락되거나 중복 처리될 수 있습니다.

또한 Page Size와 Chunk Size는 서로 다른 역할을 수행합니다.

Page Size는 데이터베이스에서 조회할 데이터의 개수를 결정합니다.

Chunk Size는 Spring Batch에서 Item을 묶어 처리하고 커밋하는 단위를 결정합니다.

두 값은 반드시 동일할 필요는 없지만 실제 성능에 영향을 주므로 적절하게 조절해야 합니다.

JdbcPagingItemReader는 읽기 처리 구간에서 스레드 안전성을 제공한다는 특징도 있습니다.

하지만 멀티스레드 환경에서 읽기 상태 저장과 재시작 안정성까지 자동으로 보장되는 것은 아닙니다.

따라서 여러 스레드가 동일한 Reader를 공유하는 경우에는 saveState(false)를 고려해야 하며, 재시작이 중요한 배치에서는 Partitioning 등의 구조도 검토해야 합니다.

실무에서는 단순히 JdbcPagingItemReader의 API를 설정하는 것뿐 아니라 **PagingQueryProvider의 SQL 생성 방식, Sort Key의 고유성, Page Size와 Chunk Size, 인덱스, 멀티스레드 안전성, 재시작 정합성까지 함께 이해하는 것이 중요합니다.**

#### 한 줄 요약

**JdbcPagingItemReader는 PagingQueryProvider를 이용하여 데이터베이스별 Paging SQL을 생성하고, JdbcTemplate으로 페이지 단위의 데이터를 조회한 뒤 RowMapper를 통해 Java 객체로 변환하여 하나씩 반환하는 Spring Batch의 JDBC 기반 ItemReader로, 대용량 처리 시 고유한 Sort Key, Page Size, Chunk Size, 스레드 안전성, 재시작 정합성을 함께 고려해야 합니다.**

## JpaPagingItemReader


### Spring Batch JpaPagingItemReader의 개념과 내부 동작 및 JPA 페이징 처리

Spring Batch는 데이터베이스에 저장된 대량의 데이터를 효율적으로 읽기 위해 Cursor와 Paging 기반의 ItemReader를 제공합니다.

앞서 살펴본 `JpaCursorItemReader`는 JPA의 `Query.getResultStream()`을 이용하여 데이터를 순차적으로 읽는 구현체입니다.

반면 `JpaPagingItemReader`는 **JPA의 페이징 기능을 활용하여 데이터를 일정한 크기로 나누어 조회하는 ItemReader**입니다.

예를 들어 데이터베이스에 100만 건의 고객 데이터가 있다고 가정하겠습니다.

일반적인 JPA 조회 방식으로 전체 데이터를 가져온다면 다음과 같은 코드를 사용할 수 있습니다.

```java
List<Customer> customers = entityManager
        .createQuery(
                "SELECT c FROM Customer c",
                Customer.class
        )
        .getResultList();
```

이 방식은 조회 결과를 List 형태로 반환합니다.

조회 결과가 많아질수록 메모리에 생성되는 엔티티 객체의 수도 증가할 수 있습니다.

특히 JPA는 조회한 엔티티를 영속성 컨텍스트에서 관리하기 때문에 일반적인 Java 객체 조회와는 다른 메모리 사용 특성을 가집니다.

따라서 대용량 배치에서는 조회 결과 전체를 한꺼번에 가져오는 대신 일정한 크기로 나누어 처리하는 것이 유리할 수 있습니다.

`JpaPagingItemReader`는 이러한 요구사항을 해결하기 위해 페이징 방식을 제공합니다.

예를 들어 Page Size를 1,000으로 설정하면 다음과 같은 구조로 데이터를 조회할 수 있습니다.

```text
Database
    │
    ├── Page 0
    │      │
    │      ▼
    │   Customer 1 ~ 1000
    │      │
    │      ▼
    │   Item 단위 처리
    │
    ├── Page 1
    │      │
    │      ▼
    │   Customer 1001 ~ 2000
    │      │
    │      ▼
    │   Item 단위 처리
    │
    └── ...
```

각 페이지에서는 JPA를 이용하여 데이터를 조회합니다.

조회한 결과는 내부적으로 List에 저장되며, `read()`가 호출될 때마다 하나의 엔티티를 반환합니다.

이때 Spring Batch는 단순히 페이징 기능만 제공하는 것이 아닙니다.

JPA의 영속성 컨텍스트가 대량의 엔티티를 계속 관리하면서 메모리가 증가하지 않도록 페이지 단위로 영속성 컨텍스트를 정리하는 기능도 제공합니다.

이번에는 이러한 내부 동작을 중심으로 JpaPagingItemReader의 개념부터 실제 구현, 트랜잭션, 연관관계 조회, N+1 문제와 Fetch Join까지 자세히 살펴보겠습니다.

---

### 개념

#### JpaPagingItemReader란?

`JpaPagingItemReader<T>`는 JPA를 이용하여 데이터베이스의 데이터를 페이지 단위로 조회하는 Spring Batch의 ItemReader 구현체입니다.

JPA의 `EntityManager`를 사용하며 조회 쿼리는 JPQL로 작성할 수 있습니다.

대표적인 특징은 다음과 같습니다.

| 구분 | 설명 |
|---|---|
| 구현체 | JpaPagingItemReader |
| 데이터 접근 | JPA |
| 조회 방식 | Paging |
| 쿼리 언어 | JPQL |
| 핵심 객체 | EntityManagerFactory |
| 쿼리 실행 | EntityManager |
| 페이지 조회 | Query.getResultList() |
| 페이지 위치 | setFirstResult() |
| 페이지 크기 | setMaxResults() |
| 반환 단위 | Item 하나 |
| 상태 관리 | ExecutionContext |
| 재시작 | 지원 |
| 영속성 컨텍스트 | 페이지 단위로 정리 |
| 트랜잭션 | 기본적으로 페이지 조회마다 별도 트랜잭션 |

전체적인 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["JpaPagingItemReader"]

    B --> C["EntityManagerFactory"]

    C --> D["EntityManager 생성"]

    D --> E["JPQL Query 생성"]

    E --> F["setFirstResult()"]

    F --> G["setMaxResults()"]

    G --> H["getResultList()"]

    H --> I["List<Customer>"]

    I --> J["Customer 객체 하나 반환"]

    J --> K["Input Chunk"]

    K --> L["ItemProcessor"]

    L --> M["ItemWriter"]
```

여기서 중요한 부분은 `getResultList()`입니다.

JpaCursorItemReader는 결과 Stream을 이용하지만, JpaPagingItemReader는 페이지 단위로 조회한 결과를 List로 가져옵니다.

그렇다고 모든 데이터를 한꺼번에 가져오는 것은 아닙니다.

`setFirstResult()`와 `setMaxResults()`를 이용하여 한 번의 조회에서 가져올 데이터 범위를 제한하기 때문입니다.

---

### 왜 JpaPagingItemReader를 사용하는가?

#### 1. JPA 기반으로 대량 데이터를 나누어 조회하기 위해

JPA에서는 다음과 같은 방식으로 페이징을 구현할 수 있습니다.

```java
TypedQuery<Customer> query = entityManager.createQuery(
        "SELECT c FROM Customer c ORDER BY c.id",
        Customer.class
);

query.setFirstResult(0);
query.setMaxResults(100);

List<Customer> customers = query.getResultList();
```

이 코드는 첫 번째 페이지에서 최대 100개의 고객 데이터를 조회합니다.

다음 페이지는 다음과 같이 조회할 수 있습니다.

```java
query.setFirstResult(100);
query.setMaxResults(100);
```

이러한 방식을 직접 구현하려면 페이지 번호, 조회 결과, 다음 페이지로 이동하는 시점 등을 관리해야 합니다.

JpaPagingItemReader는 이러한 작업을 Spring Batch의 ItemReader 구조로 제공합니다.

#### 2. JPA 엔티티 매핑을 활용하기 위해

JDBC에서는 ResultSet을 Java 객체로 변환하기 위해 RowMapper를 사용합니다.

하지만 JPA는 엔티티 매핑 정보를 가지고 있습니다.

예를 들어 다음과 같은 엔티티가 존재한다고 가정하겠습니다.

```java
@Entity
@Table(name = "customer")
public class Customer {

    @Id
    private Long id;

    @Column(name = "username")
    private String username;
}
```

JPA는 엔티티의 매핑 정보를 이용하여 데이터베이스 조회 결과를 객체로 변환합니다.

따라서 별도의 RowMapper를 구현할 필요가 없습니다.

#### 3. 영속성 컨텍스트의 메모리 사용량을 관리하기 위해

JPA에서 일반적인 엔티티 조회는 영속성 컨텍스트와 밀접한 관계가 있습니다.

동일한 EntityManager로 많은 엔티티를 조회하면 관리 대상 엔티티가 누적될 수 있습니다.

```text
EntityManager
     │
     ▼
Persistence Context
     │
     ├── Customer 1
     ├── Customer 2
     ├── Customer 3
     │
     ...
     │
     └── Customer 100000
```

이러한 상황에서는 메모리 사용량이 증가할 수 있습니다.

JpaPagingItemReader는 페이지 단위로 영속성 컨텍스트를 정리하여 이러한 문제를 완화합니다.

다만 영속성 컨텍스트가 정리된다는 사실은 이후 객체의 상태에도 영향을 줍니다.

조회한 엔티티는 일반적으로 Detached 상태가 되므로 변경 감지나 지연 로딩을 사용할 때 주의해야 합니다.

---

### JpaPagingItemReader의 주요 API

Spring Batch는 `JpaPagingItemReaderBuilder`를 제공합니다.

대표적인 설정은 다음과 같습니다.

```java
return new JpaPagingItemReaderBuilder<Customer>()
        .name("customerJpaPagingReader")
        .entityManagerFactory(entityManagerFactory)
        .pageSize(10)
        .queryString("""
                SELECT c
                FROM Customer c
                ORDER BY c.id
                """)
        .saveState(true)
        .build();
```

각 API의 역할은 다음과 같습니다.

| API | 역할 |
|---|---|
| name() | Reader 이름 지정 |
| entityManagerFactory() | EntityManagerFactory 설정 |
| pageSize() | 페이지별 조회 크기 |
| queryString() | JPQL 설정 |
| parameterValues() | JPQL 파라미터 설정 |
| queryProvider() | JpaQueryProvider 지정 |
| hintValues() | JPA Query Hint 설정 |
| transacted() | Reader의 페이지 조회 트랜잭션 사용 여부 |
| maxItemCount() | 최대 Item 수 제한 |
| currentItemCount() | 현재 읽기 위치 지정 |
| saveState() | ExecutionContext 상태 저장 여부 |
| build() | JpaPagingItemReader 생성 |

핵심적인 API를 살펴보겠습니다.

#### name()

```java
.name("customerJpaPagingReader")
```

Reader의 이름을 설정합니다.

ExecutionContext에 읽기 상태를 저장할 때 사용되므로 고유한 이름을 지정하는 것이 좋습니다.

#### entityManagerFactory()

```java
.entityManagerFactory(entityManagerFactory)
```

JPA의 EntityManager를 생성하기 위한 EntityManagerFactory를 설정합니다.

JpaPagingItemReader는 이 객체를 이용하여 EntityManager를 생성합니다.

#### pageSize()

```java
.pageSize(10)
```

페이지당 조회할 데이터 개수를 지정합니다.

Page Size가 10이면 한 번의 조회에서 최대 10개의 엔티티를 가져옵니다.

#### queryString()

```java
.queryString("""
        SELECT c
        FROM Customer c
        ORDER BY c.id
        """)
```

조회할 JPQL을 지정합니다.

SQL과 달리 JPQL은 데이터베이스 테이블명이 아니라 엔티티 이름을 사용합니다.

#### parameterValues()

JPQL에 바인딩 파라미터가 존재한다면 다음과 같이 설정할 수 있습니다.

```java
.queryString("""
        SELECT c
        FROM Customer c
        WHERE c.username LIKE :username
        ORDER BY c.id
        """)
.parameterValues(
        Map.of("username", "user%")
)
```

여기서 Map의 Key는 JPQL에서 사용한 파라미터 이름입니다.

콜론을 제외한 `"username"`을 지정합니다.

#### transacted()

```java
.transacted(true)
```

페이지를 조회할 때 Reader 자체의 트랜잭션을 사용할지 설정합니다.

기본값은 `true`입니다.

이 설정의 의미는 이후 트랜잭션 구조에서 자세히 살펴보겠습니다.

#### saveState()

```java
.saveState(true)
```

Reader의 읽기 상태를 ExecutionContext에 저장하도록 설정합니다.

배치 재시작 시 이전에 처리한 위치를 복원하는 데 사용할 수 있습니다.

---

### JpaPagingItemReader의 내부 동작 원리

JpaPagingItemReader는 `AbstractPagingItemReader`를 상속합니다.

따라서 페이지 번호, 페이지 크기, 현재 조회 결과와 읽기 위치를 관리하는 기능을 사용할 수 있습니다.

상속 구조를 살펴보겠습니다.

```mermaid
classDiagram
    class ItemReader {
        <<interface>>
        +read() T
    }

    class ItemStream {
        <<interface>>
        +open(ExecutionContext)
        +update(ExecutionContext)
        +close()
    }

    class AbstractItemCountingItemStreamItemReader {
        -int currentItemCount
        -int maxItemCount
        +read() T
        +open()
        +update()
        +close()
    }

    class AbstractPagingItemReader {
        -int page
        -int pageSize
        -List results
        +doRead() T
        +doReadPage()
        +jumpToItem(int)
    }

    class JpaPagingItemReader {
        -EntityManagerFactory entityManagerFactory
        -EntityManager entityManager
        -String queryString
        +doOpen()
        +doReadPage()
        +doClose()
    }

    ItemReader <|.. AbstractItemCountingItemStreamItemReader
    ItemStream <|.. AbstractItemCountingItemStreamItemReader

    AbstractItemCountingItemStreamItemReader <|-- AbstractPagingItemReader
    AbstractPagingItemReader <|-- JpaPagingItemReader
```

여기서 중요한 메서드는 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| open() | Reader 초기화 |
| doOpen() | EntityManager 생성 |
| read() | Item 하나 읽기 |
| doRead() | 현재 페이지에서 Item 반환 |
| doReadPage() | 새로운 페이지 조회 |
| update() | ExecutionContext 상태 저장 |
| close() | Reader 종료 |
| doClose() | EntityManager 정리 |

각 메서드의 실행 과정을 살펴보겠습니다.

---

### 1. open(): Reader 초기화

Spring Batch는 Step 실행 시 ItemStream의 `open()`을 호출합니다.

```java
reader.open(executionContext);
```

JpaPagingItemReader는 ItemStream 기능을 상속받으므로 open()을 통해 초기화됩니다.

이때 내부적으로 `doOpen()`이 호출됩니다.

#### doOpen()

doOpen()에서는 EntityManagerFactory를 통해 EntityManager를 생성합니다.

```java
EntityManager entityManager =
        entityManagerFactory.createEntityManager();
```

이 단계에서는 데이터 조회에 사용할 EntityManager를 준비합니다.

여기서 한 가지 중요한 차이가 있습니다.

JpaCursorItemReader는 open()에서 결과 Stream과 Iterator까지 준비합니다.

반면 JpaPagingItemReader는 페이징에 사용할 EntityManager를 생성하며, 실제 페이지 조회는 데이터가 필요해지는 시점의 `doReadPage()`에서 수행됩니다.

---

### 2. read(): Item 하나 읽기

Step에서 Reader의 read()를 호출합니다.

```java
Customer customer = reader.read();
```

JpaPagingItemReader는 현재 페이지에 반환할 데이터가 있는지 확인합니다.

현재 페이지의 데이터를 이미 조회했다면 해당 List에서 객체를 하나 가져옵니다.

반면 현재 페이지가 비어 있거나 모든 데이터를 소비했다면 다음 페이지를 조회합니다.

```text
read()
   │
   ▼
현재 페이지 확인
   │
   ├── 읽지 않은 Item 존재
   │       │
   │       ▼
   │   Customer 반환
   │
   └── 새 페이지 필요
           │
           ▼
       doReadPage()
           │
           ▼
       새로운 List 조회
           │
           ▼
       Customer 반환
```

즉, read()를 호출할 때마다 SQL이 실행되는 것은 아닙니다.

페이지의 데이터가 모두 소비되었을 때 새로운 SQL이 실행됩니다.

---

### 3. doReadPage(): 새로운 페이지 조회

`doReadPage()`는 JpaPagingItemReader에서 가장 중요한 메서드입니다.

이 메서드는 EntityManager를 이용하여 JPQL을 실행하고 페이지 데이터를 조회합니다.

핵심적인 동작 구조를 단순화하면 다음과 같습니다.

```java
// 내부 동작을 이해하기 위한 의사 코드

void doReadPage() {

    EntityManager em = getEntityManager();

    EntityTransaction transaction =
            em.getTransaction();

    if (transacted) {
        transaction.begin();
    }

    // 영속성 컨텍스트와 이전 페이지 상태 관리
    managePersistenceContext(em);

    Query query = em.createQuery(queryString);

    query.setFirstResult(page * pageSize);

    query.setMaxResults(pageSize);

    List<Customer> pageResults =
            query.getResultList();

    results = pageResults;

    if (transacted) {
        transaction.commit();
    }

    // 페이지 경계에서 영속성 컨텍스트 정리
}
```

이 코드는 내부 호출 관계를 설명하기 위한 의사 코드입니다.

실제 구현에서는 트랜잭션 사용 여부에 따라 분기하고, 영속성 컨텍스트의 Flush/Clear, 예외 처리, 조회 결과 저장 등의 작업을 수행합니다.

핵심은 다음 세 가지입니다.

첫 번째로 `EntityManager.createQuery()`를 이용하여 JPQL Query를 생성합니다.

두 번째로 `setFirstResult()`와 `setMaxResults()`를 이용하여 조회 범위를 제한합니다.

세 번째로 `getResultList()`를 호출하여 현재 페이지의 데이터를 가져옵니다.

---

### setFirstResult()와 setMaxResults()

두 메서드는 JPA 페이징의 핵심입니다.

#### setFirstResult()

```java
query.setFirstResult(0);
```

조회 결과에서 시작할 위치를 지정합니다.

0부터 시작합니다.

#### setMaxResults()

```java
query.setMaxResults(10);
```

조회할 최대 데이터 개수를 지정합니다.

예를 들어 Page Size가 10인 경우 다음과 같습니다.

| Page Number | setFirstResult | setMaxResults | 조회 대상 |
|---:|---:|---:|---|
| 0 | 0 | 10 | 1~10 |
| 1 | 10 | 10 | 11~20 |
| 2 | 20 | 10 | 21~30 |
| 3 | 30 | 10 | 31~40 |

시작 위치는 다음과 같이 계산합니다.

```text
startPosition = pageNumber × pageSize
```

예를 들어 두 번째 페이지는 다음과 같습니다.

```java
query.setFirstResult(10);
query.setMaxResults(10);
```

JPA 구현체는 이러한 설정을 사용하여 데이터베이스에 적합한 페이징 SQL을 생성합니다.

MySQL에서는 개념적으로 다음과 같은 SQL이 실행될 수 있습니다.

```sql
SELECT
    c.id,
    c.username
FROM customer c
ORDER BY c.id
LIMIT 10 OFFSET 10;
```

실제 SQL 문법과 생성 방식은 JPA 구현체와 데이터베이스에 따라 달라집니다.

---

### JdbcPagingItemReader와의 중요한 차이

여기서 이전에 살펴본 JdbcPagingItemReader와 비교해 보겠습니다.

#### JdbcPagingItemReader

Spring Batch의 JdbcPagingItemReader는 PagingQueryProvider를 이용합니다.

특히 후속 페이지 조회에서는 마지막 Sort Key를 이용하는 방식이 사용됩니다.

예를 들어 다음과 같은 형태입니다.

```sql
SELECT
    id,
    username
FROM customer
WHERE id > 10
ORDER BY id
LIMIT 10;
```

이 방식은 마지막으로 조회한 정렬 키를 기준으로 다음 데이터를 찾습니다.

#### JpaPagingItemReader

반면 JpaPagingItemReader는 일반적으로 JPA의 setFirstResult()와 setMaxResults()를 이용합니다.

```java
query.setFirstResult(10);
query.setMaxResults(10);
```

이는 일반적인 OFFSET 기반 페이징에 해당합니다.

따라서 두 구현체는 모두 Paging 방식이지만 내부 조회 전략에는 차이가 있습니다.

| 구분 | JdbcPagingItemReader | JpaPagingItemReader |
|---|---|---|
| 접근 기술 | JDBC | JPA |
| SQL 작성 | PagingQueryProvider | JPQL |
| 페이징 방식 | Sort Key 기반 후속 조회 | 일반적으로 OFFSET 기반 |
| 정렬 기준 | Sort Key 설정 필요 | JPQL에 ORDER BY 작성 |
| 객체 변환 | RowMapper | JPA 엔티티 매핑 |
| 영속성 컨텍스트 | 없음 | 있음 |
| 재시작 | 마지막 정렬 키 활용 가능 | 읽기 위치 및 페이지 위치 기반 |
| 주요 주의사항 | Sort Key의 고유성 | OFFSET과 조회 대상 변경 |

이 차이는 재시작 안정성과 데이터 변경이 빈번한 환경에서 중요합니다.

---

### 4. getResultList(): 페이지 결과 조회

JPA Query에 페이징 설정을 적용한 뒤 다음 메서드를 호출합니다.

```java
List<Customer> customers =
        query.getResultList();
```

예를 들어 Page Size가 3이라면 최대 3개의 Customer 객체를 조회합니다.

```text
Page 0

List<Customer>

[0] Customer 1
[1] Customer 2
[2] Customer 3
```

이후 read()가 호출되면 현재 페이지의 List에서 하나씩 객체를 반환합니다.

```text
read() → Customer 1

read() → Customer 2

read() → Customer 3
```

세 번째 객체까지 모두 읽으면 다음 read()에서 새로운 페이지를 조회합니다.

```text
Page 1

List<Customer>

[0] Customer 4
[1] Customer 5
[2] Customer 6
```

이러한 방식으로 데이터를 처리합니다.

---

### 5. JpaPagingItemReader의 트랜잭션

JpaPagingItemReader에는 다음 설정이 있습니다.

```java
.transacted(true)
```

기본값은 true입니다.

이 설정은 페이지를 조회할 때 Reader가 자체적으로 트랜잭션을 시작할지 결정합니다.

여기서 중요한 것은 **Reader의 페이지 조회 트랜잭션과 Spring Batch의 Chunk 트랜잭션을 구분해야 한다는 점**입니다.

#### Chunk 트랜잭션

Spring Batch에서는 Chunk 단위로 트랜잭션을 관리합니다.

```text
Chunk 시작
    │
    ▼
Reader
    │
    ▼
Processor
    │
    ▼
Writer
    │
    ▼
COMMIT
```

#### JpaPagingItemReader의 조회 트랜잭션

JpaPagingItemReader는 페이지 데이터를 조회하기 위한 별도의 EntityManager와 트랜잭션을 사용할 수 있습니다.

```text
JpaPagingItemReader
        │
        ▼
Page 조회 트랜잭션 시작
        │
        ▼
JPQL 실행
        │
        ▼
getResultList()
        │
        ▼
Page 조회 트랜잭션 종료
```

따라서 Reader가 조회한 엔티티를 Writer에서 수정한다고 해서 자동으로 동일한 영속성 컨텍스트에서 변경 감지가 수행되는 것은 아닙니다.

이 부분은 실무에서 매우 중요합니다.

---

### Flush와 Clear의 의미

JpaPagingItemReader는 페이지 단위로 영속성 컨텍스트를 정리합니다.

이때 JPA의 Flush와 Clear 개념을 이해해야 합니다.

#### flush()

```java
entityManager.flush();
```

flush()는 영속성 컨텍스트에 누적된 변경 사항을 데이터베이스와 동기화하는 기능입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```java
customer.changeUsername("newUser");
```

영속 상태인 엔티티가 변경되었고 해당 변경 사항이 영속성 컨텍스트에서 관리되고 있다면 flush() 시점에 SQL이 실행될 수 있습니다.

하지만 flush() 자체가 트랜잭션을 커밋하는 것은 아닙니다.

실제 데이터의 최종 반영은 트랜잭션 커밋과 연결됩니다.

#### clear()

```java
entityManager.clear();
```

clear()는 영속성 컨텍스트에 등록된 모든 엔티티를 분리합니다.

따라서 기존에 관리하던 엔티티는 Detached 상태가 됩니다.

```text
Persistence Context

Customer 1
Customer 2
Customer 3

       │
       ▼

clear()

       │
       ▼

Persistence Context

비어 있음
```

이러한 처리는 대량의 엔티티를 조회하는 배치에서 영속성 컨텍스트가 계속 커지는 문제를 완화하는 데 도움이 됩니다.

#### JpaPagingItemReader에서 중요한 점

JpaPagingItemReader는 페이지 단위로 영속성 컨텍스트를 정리합니다.

따라서 조회한 엔티티는 일반적으로 Detached 상태로 반환됩니다.

이 사실은 다음 두 가지 의미를 가집니다.

첫 번째로 영속성 컨텍스트가 이전 페이지의 엔티티를 계속 관리하지 않아도 되므로 메모리 사용량을 줄이는 데 도움이 됩니다.

두 번째로 반환한 엔티티에서 지연 로딩이 필요한 연관 객체에 접근하면 문제가 발생할 수 있습니다.

따라서 연관 객체가 필요한 경우에는 조회 시점에 필요한 데이터를 함께 가져오는 전략을 고려해야 합니다.

---

### 예제: Customer와 Address의 일대일 연관관계

이번에는 실제 JPA 엔티티 두 개를 이용하여 JpaPagingItemReader를 구성하겠습니다.

예제에서는 Customer와 Address가 일대일 관계를 가집니다.

각 Customer에는 하나의 Address가 연결됩니다.

```text
Customer
    │
    │ 1 : 1
    ▼
Address
```

데이터베이스 구조는 다음과 같습니다.

```text
CUSTOMER

ID
USERNAME


ADDRESS

ID
CUSTOMER_ID
LOCATION
```

Address 테이블은 CUSTOMER_ID 외래 키를 가지고 Customer를 참조합니다.

따라서 Address가 연관관계의 주인입니다.

---

### Customer와 Address의 관계 설계

JPA에서 양방향 일대일 연관관계를 설정할 때는 연관관계의 주인을 명확하게 지정해야 합니다.

이번에는 Address가 외래 키를 가지고 있으므로 연관관계의 주인입니다.

```mermaid
erDiagram
    CUSTOMER ||--o| ADDRESS : has

    CUSTOMER {
        bigint id PK
        varchar username
    }

    ADDRESS {
        bigint id PK
        bigint customer_id FK
        varchar location
    }
```

Customer에서는 Address를 참조합니다.

Address에서는 Customer를 참조합니다.

다만 실제 외래 키는 Address 테이블에 존재합니다.

따라서 Address에 `@JoinColumn`을 설정하고, Customer에는 `mappedBy`를 지정합니다.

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
     │       │   └── Address.java
     │       │
     │       └── config
     │           └── JpaPagingBatchConfig.java
     │
     └── resources
         ├── application.yml
         ├── schema.sql
         └── data.sql
```

---

### 2. Gradle 의존성 설정

Spring Boot 4.x와 Spring Batch 6.x를 사용하는 프로젝트를 기준으로 설명하겠습니다.

필요한 의존성은 다음과 같습니다.

```gradle
dependencies {

    implementation 'org.springframework.boot:spring-boot-starter-batch-jdbc'

    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

각 의존성은 다음 역할을 담당합니다.

| 의존성 | 역할 |
|---|---|
| spring-boot-starter-batch-jdbc | Spring Batch와 JDBC 기반 JobRepository |
| spring-boot-starter-data-jpa | JPA 및 Hibernate |
| h2 | 예제 데이터베이스 |
| spring-boot-starter-test | 테스트 환경 |

이번 예제에서는 H2를 사용합니다.

MySQL을 사용하는 경우에는 MySQL JDBC 드라이버와 연결 정보를 적용하면 됩니다.

---

### 3. Customer 엔티티 생성

Customer 엔티티를 생성합니다.

```java
package com.example.batch.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "customer")
public class Customer {

    @Id
    private Long id;

    private String username;

    @OneToOne(
            mappedBy = "customer",
            fetch = FetchType.LAZY
    )
    private Address address;

    protected Customer() {
    }

    public Long getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }

    public Address getAddress() {
        return address;
    }

    @Override
    public String toString() {

        return "Customer{" +
                "id=" + id +
                ", username='" + username + '\'' +
                '}';
    }
}
```

여기서 중요한 부분은 다음 설정입니다.

```java
@OneToOne(
        mappedBy = "customer",
        fetch = FetchType.LAZY
)
private Address address;
```

`mappedBy = "customer"`는 Customer가 연관관계의 주인이 아니라는 의미입니다.

실제 외래 키는 Address 테이블에 존재합니다.

`FetchType.LAZY`는 연관 객체를 필요할 때 조회하도록 지정하는 설정입니다.

다만 **양방향 일대일 관계의 주인이 아닌 쪽에서는 Hibernate의 구현 방식과 바이트코드 향상 설정에 따라 지연 로딩이 기대대로 동작하지 않을 수 있습니다.**

따라서 이 설정만으로 N+1 문제가 완전히 방지된다고 판단해서는 안 됩니다.

이번 예제에서는 JPQL의 Fetch Join을 사용하여 Address를 함께 조회하겠습니다.

---

### 4. Address 엔티티 생성

Address 엔티티는 Customer를 참조합니다.

```java
package com.example.batch.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "address")
public class Address {

    @Id
    private Long id;

    @Column(nullable = false)
    private String location;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(
            name = "customer_id",
            nullable = false,
            unique = true
    )
    private Customer customer;

    protected Address() {
    }

    public Long getId() {
        return id;
    }

    public String getLocation() {
        return location;
    }

    public Customer getCustomer() {
        return customer;
    }
}
```

여기서 중요한 부분은 다음과 같습니다.

```java
@JoinColumn(
        name = "customer_id",
        nullable = false,
        unique = true
)
private Customer customer;
```

Address 테이블에 customer_id 외래 키가 생성되는 구조입니다.

unique 제약조건은 하나의 Customer에 여러 Address가 연결되지 않도록 제한합니다.

따라서 일대일 관계를 데이터베이스 수준에서도 보장할 수 있습니다.

이번 예제는 SQL로 식별자를 직접 입력하므로 `@GeneratedValue`는 사용하지 않았습니다.

실제 서비스에서 엔티티를 생성할 때 식별자를 자동으로 발급하려면 데이터베이스와 JPA 설정에 맞는 ID 생성 전략을 적용하면 됩니다.

---

### 5. 데이터베이스 테이블 생성

예제에서는 테이블 구조를 명확하게 확인하기 위해 schema.sql을 사용하겠습니다.

```sql
CREATE TABLE customer (
    id BIGINT PRIMARY KEY,
    username VARCHAR(100) NOT NULL
);

CREATE TABLE address (
    id BIGINT PRIMARY KEY,
    customer_id BIGINT NOT NULL UNIQUE,
    location VARCHAR(100) NOT NULL,

    CONSTRAINT fk_address_customer
        FOREIGN KEY (customer_id)
        REFERENCES customer(id)
);
```

이 SQL은 Customer와 Address 테이블을 생성합니다.

Address에는 Customer를 참조하는 customer_id 외래 키가 존재합니다.

---

### 6. Customer와 Address 데이터 생성

`data.sql` 파일을 생성하겠습니다.

먼저 10개의 Customer 데이터를 입력합니다.

```sql
INSERT INTO customer (id, username)
SELECT
    X,
    CONCAT('user', X)
FROM SYSTEM_RANGE(1, 10);
```

다음으로 Address 데이터를 입력합니다.

```sql
INSERT INTO address (
    id,
    customer_id,
    location
)
SELECT
    X,
    X,
    CONCAT('Seoul-', X)
FROM SYSTEM_RANGE(1, 10);
```

데이터는 다음과 같이 생성됩니다.

#### Customer

| ID | USERNAME |
|---:|---|
| 1 | user1 |
| 2 | user2 |
| 3 | user3 |
| ... | ... |
| 10 | user10 |

#### Address

| ID | CUSTOMER_ID | LOCATION |
|---:|---:|---|
| 1 | 1 | Seoul-1 |
| 2 | 2 | Seoul-2 |
| 3 | 3 | Seoul-3 |
| ... | ... | ... |
| 10 | 10 | Seoul-10 |

각 Customer는 자신의 ID에 대응하는 Address를 가집니다.

---

### 7. Spring Boot 설정

`application.yml` 파일을 생성합니다.

```yaml
spring:
  application:
    name: spring-batch-jpa-paging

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
      ddl-auto: none

    show-sql: true

    properties:
      hibernate:
        format_sql: true

  batch:
    jdbc:
      initialize-schema: always

    job:
      enabled: true
```

이 설정에서는 H2 데이터베이스를 사용합니다.

`spring.sql.init.mode=always`는 schema.sql과 data.sql을 실행하기 위한 설정입니다.

`spring.jpa.hibernate.ddl-auto=none`은 Hibernate가 테이블을 자동으로 생성하거나 변경하지 않도록 지정합니다.

이번 예제에서는 schema.sql로 직접 테이블을 생성하므로 none을 사용했습니다.

`spring.jpa.show-sql=true`는 Hibernate가 실행하는 SQL을 확인하기 위한 설정입니다.

`format_sql=true`는 SQL 로그의 가독성을 높입니다.

실제 운영 환경에서는 SQL 로그가 지나치게 많이 출력되지 않도록 설정을 조절하는 것이 좋습니다.

---

### 8. JpaPagingItemReader 생성

이제 JpaPagingItemReader를 생성하겠습니다.

이번에는 먼저 Customer만 조회하는 가장 단순한 형태를 살펴보겠습니다.

```java
@Bean
@StepScope
public JpaPagingItemReader<Customer> customerReader(
        EntityManagerFactory entityManagerFactory
) {

    return new JpaPagingItemReaderBuilder<Customer>()
            .name("customerJpaPagingReader")
            .entityManagerFactory(entityManagerFactory)
            .pageSize(10)
            .queryString("""
                    SELECT c
                    FROM Customer c
                    ORDER BY c.id
                    """)
            .saveState(true)
            .build();
}
```

설정은 매우 간단합니다.

EntityManagerFactory를 전달합니다.

Page Size를 10으로 지정합니다.

JPQL을 설정합니다.

마지막으로 build()를 호출하여 Reader를 생성합니다.

#### 조회 과정

현재 Customer 데이터는 10건입니다.

Page Size도 10입니다.

따라서 최초 페이지 조회에서 10건의 Customer를 가져옵니다.

```text
Page 0

Customer 1
Customer 2
Customer 3
Customer 4
Customer 5
Customer 6
Customer 7
Customer 8
Customer 9
Customer 10
```

이후 read()가 호출될 때마다 Customer 객체를 하나씩 반환합니다.

---

### 9. 전체 Job과 Step 구성

이제 JpaPagingItemReader를 사용하는 Job과 Step을 구성하겠습니다.

이번에는 Customer의 Address 정보까지 출력하겠습니다.

따라서 JPQL에서 Fetch Join을 사용하여 연관 객체를 함께 조회하도록 구성합니다.

```java
package com.example.batch.config;

import com.example.batch.domain.Customer;

import jakarta.persistence.EntityManagerFactory;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.database.JpaPagingItemReader;

import org.springframework.batch.infrastructure.item.database.builder.JpaPagingItemReaderBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class JpaPagingBatchConfig {

    @Bean
    public Job customerJob(
            JobRepository jobRepository,
            Step customerStep
    ) {

        return new JobBuilder(
                "customerJob",
                jobRepository
        )
                .start(customerStep)
                .build();
    }

    @Bean
    public Step customerStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            JpaPagingItemReader<Customer> customerReader,
            ItemWriter<Customer> customerWriter
    ) {

        return new StepBuilder(
                "customerStep",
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
    public JpaPagingItemReader<Customer> customerReader(
            EntityManagerFactory entityManagerFactory
    ) {

        return new JpaPagingItemReaderBuilder<Customer>()
                .name("customerJpaPagingReader")
                .entityManagerFactory(entityManagerFactory)
                .pageSize(10)
                .queryString("""
                        SELECT c
                        FROM Customer c
                        LEFT JOIN FETCH c.address
                        ORDER BY c.id
                        """)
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

                String location =
                        customer.getAddress() != null
                                ? customer.getAddress().getLocation()
                                : "NO_ADDRESS";

                System.out.println(
                        "Customer ID: " + customer.getId()
                                + ", username: "
                                + customer.getUsername()
                                + ", location: "
                                + location
                );
            }
        };
    }
}
```

이번 예제에서 가장 중요한 부분은 다음 JPQL입니다.

```java
.queryString("""
        SELECT c
        FROM Customer c
        LEFT JOIN FETCH c.address
        ORDER BY c.id
        """)
```

Customer와 Address를 Fetch Join으로 조회합니다.

따라서 Customer 객체를 반환할 때 Address 정보도 함께 초기화할 수 있습니다.

이후 Reader가 영속성 컨텍스트를 정리하더라도 이미 조회한 Address의 location 값을 사용할 수 있습니다.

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

이후 애플리케이션을 실행합니다.

```bash
./gradlew bootRun
```

명령을 실행하면 Spring Boot가 시작되고 Job이 실행됩니다.

---

### 11. 실행 결과

현재 Customer 테이블에는 10건의 데이터가 존재합니다.

Page Size와 Chunk Size는 모두 10입니다.

```text
Page Size = 10

Chunk Size = 10

Customer Count = 10
```

따라서 첫 번째 페이지에서 10건을 조회합니다.

이후 10개의 Customer 객체가 하나의 Chunk로 구성됩니다.

예상 출력은 다음과 같습니다.

```text
WRITE CHUNK SIZE: 10

Customer ID: 1, username: user1, location: Seoul-1
Customer ID: 2, username: user2, location: Seoul-2
Customer ID: 3, username: user3, location: Seoul-3
Customer ID: 4, username: user4, location: Seoul-4
Customer ID: 5, username: user5, location: Seoul-5
Customer ID: 6, username: user6, location: Seoul-6
Customer ID: 7, username: user7, location: Seoul-7
Customer ID: 8, username: user8, location: Seoul-8
Customer ID: 9, username: user9, location: Seoul-9
Customer ID: 10, username: user10, location: Seoul-10
```

여기서 Customer와 Address의 데이터가 정상적으로 연결된 것을 확인할 수 있습니다.

다만 **이러한 객체 그래프 탐색이 성공했다고 해서 Reader의 영속성 컨텍스트나 트랜잭션이 Writer까지 유지되고 있다고 단정해서는 안 됩니다.**

이번 예제는 Fetch Join을 통해 Address 객체를 미리 초기화했기 때문에 Reader의 영속성 컨텍스트가 정리된 이후에도 해당 값을 사용할 수 있는 구조입니다.

---

### 조회 SQL이 두 번 실행되는 이유

이번 예제에서는 Customer 데이터가 정확히 10건입니다.

Page Size도 10입니다.

이 경우 SQL이 두 번 실행될 수 있습니다.

첫 번째 SQL은 실제 데이터 10건을 조회하기 위한 것입니다.

```sql
SELECT
    c.id,
    c.username,
    a.id,
    a.customer_id,
    a.location
FROM customer c
LEFT JOIN address a
    ON c.id = a.customer_id
ORDER BY c.id
OFFSET 0 ROWS
FETCH FIRST 10 ROWS ONLY;
```

이 SQL은 동작을 설명하기 위한 예시이며 실제 생성 SQL은 Hibernate 버전과 DBMS에 따라 달라질 수 있습니다.

첫 번째 조회 결과는 10건입니다.

```text
Page 0

Customer 1 ~ 10
```

이후 Spring Batch는 더 이상 읽을 데이터가 존재하는지 확인해야 합니다.

현재 페이지에 정확히 10건이 존재했기 때문에 조회 대상이 모두 소진되었는지 아직 알 수 없습니다.

따라서 다음 페이지를 조회합니다.

```sql
SELECT
    c.id,
    c.username,
    a.id,
    a.customer_id,
    a.location
FROM customer c
LEFT JOIN address a
    ON c.id = a.customer_id
ORDER BY c.id
OFFSET 10 ROWS
FETCH FIRST 10 ROWS ONLY;
```

두 번째 조회 결과는 0건입니다.

```text
Page 1

조회 결과 없음
```

이때 Reader는 더 이상 읽을 데이터가 없다고 판단하고 null을 반환합니다.

따라서 **동일한 형태의 SQL이 두 번 실행되었다고 해서 동일한 데이터가 중복 처리된 것은 아닙니다.**

첫 번째 SQL은 실제 데이터를 조회하기 위한 것입니다.

두 번째 SQL은 추가 데이터가 존재하는지 확인하는 역할을 합니다.

---

### Page Size를 4로 변경하면 어떻게 될까?

이번에는 Page Size를 4로 변경하겠습니다.

```java
.pageSize(4)
```

Chunk Size는 10으로 유지합니다.

```java
.<Customer, Customer>chunk(10)
```

전체 Customer 데이터는 10건입니다.

따라서 다음과 같이 조회됩니다.

```text
Page 0
    ├── Customer 1
    ├── Customer 2
    ├── Customer 3
    └── Customer 4

Page 1
    ├── Customer 5
    ├── Customer 6
    ├── Customer 7
    └── Customer 8

Page 2
    ├── Customer 9
    └── Customer 10
```

실제 데이터를 포함하는 페이지는 세 개입니다.

하지만 Chunk Size는 10입니다.

따라서 세 번의 페이지 조회를 통해 읽은 Customer 객체 10개가 하나의 Chunk에 포함됩니다.

```text
Page 0: 4건

Page 1: 4건

Page 2: 2건

       │
       ▼

Chunk 1: 10건
```

여기서 중요한 것은 Page Size와 Chunk Size가 반드시 같아야 하는 것은 아니라는 점입니다.

Page Size는 데이터베이스 조회 크기를 결정합니다.

Chunk Size는 Spring Batch의 처리 및 커밋 단위를 결정합니다.

---

### JpaPagingItemReader에서 발생하는 N+1 문제

이제 이번 예제에서 중요한 JPA 연관관계 조회 문제를 살펴보겠습니다.

Customer와 Address는 일대일 관계입니다.

```text
Customer 1 ── Address 1

Customer 2 ── Address 2

Customer 3 ── Address 3
```

일반적인 JPQL로 Customer만 조회한다고 가정하겠습니다.

```java
.queryString("""
        SELECT c
        FROM Customer c
        ORDER BY c.id
        """)
```

이 쿼리는 Customer를 조회합니다.

하지만 JPA 구현체가 Address 연관관계를 추가로 조회해야 할 수 있습니다.

특히 일대일 연관관계에서 즉시 로딩이 적용되거나, 주인이 아닌 쪽의 연관 객체 존재 여부를 확인해야 한다면 추가 SQL이 발생할 수 있습니다.

예를 들어 Customer를 조회하기 위한 SQL이 한 번 실행됩니다.

```sql
SELECT
    c.id,
    c.username
FROM customer c
ORDER BY c.id;
```

이후 Address를 조회하기 위한 SQL이 각각 실행될 수 있습니다.

```sql
SELECT *
FROM address
WHERE customer_id = 1;
```

```sql
SELECT *
FROM address
WHERE customer_id = 2;
```

```sql
SELECT *
FROM address
WHERE customer_id = 3;
```

이러한 방식으로 SQL이 반복 실행된다면 N+1 문제가 발생할 수 있습니다.

---

### N+1 문제란?

N+1 문제는 연관된 데이터를 조회할 때 최초 조회 SQL 외에 각 데이터에 대한 추가 조회 SQL이 반복 실행되는 현상입니다.

예를 들어 Customer가 10건이라고 가정하겠습니다.

Customer 조회에 SQL 1회가 실행됩니다.

그리고 각 Customer의 Address를 조회하기 위해 10회의 SQL이 추가로 실행될 수 있습니다.

```text
Customer 조회
     │
     ▼
SELECT Customer

SQL 1회
     │
     ▼
Customer 10건
     │
     ├── Address 1 조회
     ├── Address 2 조회
     ├── Address 3 조회
     │
     ...
     │
     └── Address 10 조회

추가 SQL 10회
```

따라서 전체 SQL 실행 횟수는 다음과 같습니다.

```text
전체 SQL 실행 횟수

= 최초 조회 1회 + 연관 객체 조회 10회

= 11회
```

이것이 대표적인 N+1 문제입니다.

대량 데이터를 처리하는 배치에서는 이러한 문제가 처리 성능에 큰 영향을 줄 수 있습니다.

예를 들어 Customer가 10만 건이고 각 Customer의 Address 조회가 개별 SQL로 실행된다면 매우 많은 데이터베이스 요청이 발생할 수 있습니다.

다만 모든 일대일 연관관계에서 항상 N+1 문제가 발생하는 것은 아닙니다.

실제 추가 조회 여부는 연관관계의 방향, FetchType, Hibernate의 로딩 전략, 바이트코드 향상 설정, 캐시 상태 등에 따라 달라집니다.

---

### Fetch Join을 이용한 N+1 문제 개선

Fetch Join은 연관된 엔티티를 함께 조회하는 기능입니다.

이번 예제에서는 Customer와 Address가 일대일 관계이므로 Fetch Join을 적용할 수 있습니다.

```java
.queryString("""
        SELECT c
        FROM Customer c
        LEFT JOIN FETCH c.address
        ORDER BY c.id
        """)
```

여기서 중요한 부분은 다음과 같습니다.

```sql
LEFT JOIN FETCH c.address
```

이 설정은 Customer를 조회할 때 Address도 함께 가져오도록 지정합니다.

개념적으로 다음과 같은 SQL이 실행될 수 있습니다.

```sql
SELECT
    c.id,
    c.username,
    a.id,
    a.customer_id,
    a.location
FROM customer c
LEFT JOIN address a
    ON c.id = a.customer_id
ORDER BY c.id;
```

이렇게 하면 Customer와 Address를 하나의 SQL 결과로 가져올 수 있습니다.

```text
Database
    │
    ▼
Customer + Address JOIN
    │
    ▼
Customer 1 ── Address 1
Customer 2 ── Address 2
Customer 3 ── Address 3
    │
    ▼
Java 객체 매핑
```

따라서 별도의 Address 조회 SQL을 줄일 수 있습니다.

---

### Fetch Join과 일반 Join의 차이

일반 Join과 Fetch Join은 비슷해 보이지만 목적이 다릅니다.

#### 일반 Join

```java
SELECT c
FROM Customer c
JOIN c.address a
ORDER BY c.id
```

일반 Join은 연관 테이블을 이용하여 조회 조건을 구성할 수 있습니다.

하지만 일반 Join 자체가 Address 엔티티를 반드시 초기화한다는 의미는 아닙니다.

#### Fetch Join

```java
SELECT c
FROM Customer c
JOIN FETCH c.address
ORDER BY c.id
```

Fetch Join은 Customer와 함께 Address 엔티티도 조회하여 초기화하도록 요청합니다.

#### 비교

| 구분 | 일반 Join | Fetch Join |
|---|---|---|
| 주요 목적 | 조회 조건 및 데이터 결합 | 연관 엔티티 함께 조회 |
| 연관 객체 초기화 | 반드시 보장하지 않음 | 초기화 목적 |
| N+1 개선 | 조회 방식에 따라 다름 | 개선에 유용 |
| JPQL 문법 | JOIN | JOIN FETCH |
| 사용 시점 | 조건 검색, 결과 결합 | 연관 객체가 필요한 조회 |

이번 예제에서는 Customer의 Address.location을 출력해야 하므로 Fetch Join이 적합합니다.

---

### Fetch Join을 사용해도 페이징이 정상적으로 동작할까?

이 부분은 반드시 구분해야 합니다.

**일대일 관계의 Fetch Join과 일대다 컬렉션의 Fetch Join은 페이징 처리에서 서로 다른 특성을 가집니다.**

#### 일대일 관계

이번 예제의 구조는 다음과 같습니다.

```text
Customer 1 ── Address 1

Customer 2 ── Address 2

Customer 3 ── Address 3
```

Customer 한 건에 Address가 최대 한 건이므로 정상적인 일대일 관계에서는 Join으로 인해 Customer 행 수가 여러 배로 증가하지 않습니다.

따라서 일반적으로 일대일 연관관계의 Fetch Join은 페이징과 함께 사용할 수 있습니다.

#### 일대다 관계

반면 다음과 같은 구조를 생각해 보겠습니다.

```text
Customer 1
    │
    ├── Order 1
    ├── Order 2
    └── Order 3

Customer 2
    │
    ├── Order 4
    └── Order 5
```

Customer와 Order는 일대다 관계입니다.

이 관계를 Fetch Join하면 SQL 결과에서 Customer가 여러 행으로 중복될 수 있습니다.

```text
Customer 1 + Order 1

Customer 1 + Order 2

Customer 1 + Order 3

Customer 2 + Order 4

Customer 2 + Order 5
```

이 상태에서 단순하게 SQL 결과 행에 LIMIT를 적용하면 의도한 Customer 개수와 실제 조회 결과가 달라질 수 있습니다.

따라서 컬렉션 Fetch Join과 페이징을 함께 사용할 때는 Hibernate 버전 및 DBMS의 지원 방식을 확인해야 합니다.

일부 Hibernate 버전에서는 컬렉션 Fetch Join과 페이징을 함께 사용하면 SQL 수준에서 페이징을 적용하지 못하고 메모리에서 페이징하는 문제가 발생할 수 있습니다.

반면 Hibernate 7.4에서는 지원되는 DBMS에서 서브쿼리 기반 페이징을 이용하여 이러한 문제를 처리하는 기능이 개선되었습니다.

따라서 모든 Hibernate 버전에서 컬렉션 Fetch Join 페이징이 반드시 메모리 페이징으로 동작한다고 단정할 수는 없습니다.

실무에서는 실행되는 SQL과 실제 조회 행 수를 확인하는 것이 중요합니다.

---

### JpaPagingItemReader의 영속성 컨텍스트와 지연 로딩

이번에는 Fetch Join이 중요한 또 다른 이유를 살펴보겠습니다.

JpaPagingItemReader는 페이지를 조회한 뒤 영속성 컨텍스트를 정리합니다.

따라서 조회한 엔티티는 Detached 상태가 됩니다.

이 상태에서 초기화되지 않은 지연 로딩 연관관계에 접근하면 문제가 발생할 수 있습니다.

예를 들어 다음 코드가 있다고 가정하겠습니다.

```java
Customer customer = reader.read();

String location =
        customer.getAddress().getLocation();
```

만약 Address가 초기화되지 않았고 Customer가 이미 영속성 컨텍스트에서 분리된 상태라면 `LazyInitializationException`이 발생할 수 있습니다.

개념적으로 다음과 같습니다.

```text
Customer 조회
     │
     ▼
Customer 엔티티
     │
     ▼
영속성 컨텍스트 clear()
     │
     ▼
Customer Detached
     │
     ▼
초기화되지 않은 Address 접근
     │
     ▼
LazyInitializationException 가능
```

반면 Fetch Join을 사용하면 Address를 함께 초기화할 수 있습니다.

```java
SELECT c
FROM Customer c
LEFT JOIN FETCH c.address
ORDER BY c.id
```

이 경우 개념적으로 다음과 같습니다.

```text
Customer + Address 조회
        │
        ▼
두 객체 초기화
        │
        ▼
영속성 컨텍스트 clear()
        │
        ▼
Detached 상태
        │
        ▼
이미 초기화된 Address.location 접근
        │
        ▼
정상 처리
```

따라서 **JpaPagingItemReader에서 연관 객체의 값을 사용해야 한다면 해당 연관 객체가 Reader에서 반환되기 전에 초기화되는지 확인해야 합니다.**

이 점은 일반적인 웹 서비스의 JPA 처리와 구분하여 이해할 필요가 있습니다.

---

### JpaPagingItemReader의 재시작 처리

JpaPagingItemReader는 ExecutionContext에 읽기 상태를 저장하여 재시작을 지원합니다.

예를 들어 총 100건의 Customer가 존재한다고 가정하겠습니다.

Page Size와 Chunk Size는 모두 10입니다.

```text
Page 0
Customer 1 ~ 10
COMMIT

Page 1
Customer 11 ~ 20
COMMIT

Page 2
Customer 21 ~ 30
ERROR
```

Chunk 0과 Chunk 1은 정상적으로 커밋되었습니다.

따라서 마지막으로 저장된 읽기 위치는 20입니다.

배치가 재시작하면 Reader는 ExecutionContext를 통해 이전 읽기 위치를 복원할 수 있습니다.

이때 이전 EntityManager나 조회 결과 List를 그대로 복원하는 것은 아닙니다.

새로운 EntityManager와 Query를 이용하여 저장된 위치에 해당하는 데이터를 다시 조회합니다.

---

### 재시작 시 데이터가 변경되면 발생하는 문제

JpaPagingItemReader는 일반적으로 OFFSET 기반 페이징을 사용합니다.

따라서 조회 대상 데이터의 순서나 개수가 변경되면 재시작 시 문제가 발생할 수 있습니다.

예를 들어 다음 데이터가 있다고 가정하겠습니다.

```text
READY 데이터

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

Page Size는 5입니다.

첫 번째 페이지를 조회합니다.

```sql
SELECT *
FROM customer
WHERE status = 'READY'
ORDER BY id
LIMIT 5 OFFSET 0;
```

결과는 다음과 같습니다.

```text
1
2
3
4
5
```

이후 Writer가 처리한 데이터를 DONE으로 변경했다고 가정하겠습니다.

```sql
UPDATE customer
SET status = 'DONE'
WHERE id IN (1, 2, 3, 4, 5);
```

이제 READY 상태인 데이터는 다음과 같습니다.

```text
6
7
8
9
10
```

그런데 다음 페이지에서 OFFSET 5를 적용하면 어떻게 될까요?

```sql
SELECT *
FROM customer
WHERE status = 'READY'
ORDER BY id
LIMIT 5 OFFSET 5;
```

현재 READY 상태 데이터는 5건뿐입니다.

따라서 OFFSET 5를 적용하면 조회 결과가 없습니다.

이로 인해 아직 처리하지 않은 6~10번 데이터가 누락될 수 있습니다.

따라서 **JpaPagingItemReader에서 조회한 데이터의 상태를 변경하는 배치를 구성할 때는 조회 대상 집합의 변화에 특히 주의해야 합니다.**

단순히 ORDER BY를 지정하는 것만으로 해결되는 문제는 아닙니다.

---

### 실무에서의 활용

#### 1. Page Size와 Chunk Size를 반드시 동일하게 설정해야 할까?

두 값은 반드시 같아야 하는 것은 아닙니다.

Page Size는 JPA 조회 크기를 결정합니다.

Chunk Size는 Spring Batch의 처리 및 커밋 단위를 결정합니다.

다만 Page Size와 Chunk Size를 동일하게 설정하면 페이지 조회와 Chunk 처리의 경계가 맞아떨어져 운영과 성능 분석이 쉬울 수 있습니다.

예를 들어 다음과 같습니다.

```text
Page Size = 100

Chunk Size = 100
```

하지만 다음과 같은 설정도 가능합니다.

```text
Page Size = 500

Chunk Size = 100
```

이 경우 한 번의 페이지 조회로 가져온 500건을 여러 Chunk에 나누어 처리할 수 있습니다.

따라서 실제 성능을 측정하여 적절한 값을 결정하는 것이 좋습니다.

#### 2. 페이지 크기가 크면 영속성 컨텍스트의 메모리 사용량도 증가할 수 있다

JpaPagingItemReader는 페이지 단위로 영속성 컨텍스트를 정리합니다.

하지만 페이지 조회 도중에는 해당 페이지의 엔티티 객체를 생성해야 합니다.

따라서 Page Size가 지나치게 크면 많은 객체가 한꺼번에 생성될 수 있습니다.

예를 들어 다음과 같은 설정은 메모리 사용량을 증가시킬 수 있습니다.

```java
.pageSize(50000)
```

특히 Customer에 여러 연관 객체가 포함되어 있다면 객체 그래프의 크기가 더 커질 수 있습니다.

따라서 Page Size는 조회 건수뿐 아니라 실제 객체 크기까지 고려해야 합니다.

#### 3. 조회한 엔티티가 Detached 상태라는 점을 고려

JpaPagingItemReader는 페이지별로 영속성 컨텍스트를 정리합니다.

따라서 조회한 엔티티를 Writer에서 변경하더라도 자동 변경 감지가 적용되지 않을 수 있습니다.

예를 들어 다음과 같은 코드를 작성했다고 가정하겠습니다.

```java
customer.changeUsername("changed");
```

이 코드만으로 데이터베이스에 UPDATE SQL이 실행된다고 보장할 수 없습니다.

변경 내용을 저장해야 한다면 Writer에서 명시적인 영속화 전략을 적용해야 합니다.

예를 들어 EntityManager의 merge()를 이용하거나 별도의 UPDATE SQL을 실행하는 방식 등을 고려할 수 있습니다.

#### 4. Fetch Join은 필요한 연관관계에만 적용

Fetch Join은 N+1 문제를 개선하는 데 도움이 됩니다.

하지만 모든 연관관계를 무조건 Fetch Join하는 것은 적절하지 않을 수 있습니다.

연관 객체가 많아지면 조회 결과의 크기도 증가할 수 있기 때문입니다.

특히 컬렉션 Fetch Join은 페이징과 결합했을 때 주의가 필요합니다.

따라서 배치에서 실제로 필요한 데이터만 조회하는 것이 중요합니다.

#### 5. DTO Projection을 이용하여 조회 비용 줄이기

배치에서 엔티티를 수정할 필요가 없다면 DTO Projection을 고려할 수 있습니다.

예를 들어 다음과 같은 DTO가 있다고 가정하겠습니다.

```java
public record CustomerAddressDto(
        Long customerId,
        String username,
        String location
) {
}
```

JPQL에서는 다음과 같이 조회할 수 있습니다.

```java
SELECT new com.example.batch.dto.CustomerAddressDto(
    c.id,
    c.username,
    a.location
)
FROM Customer c
LEFT JOIN c.address a
ORDER BY c.id
```

이 방식은 Customer와 Address 엔티티 전체를 반환하지 않고 필요한 데이터만 DTO로 조회합니다.

따라서 엔티티 관리 비용과 불필요한 객체 그래프 생성을 줄이는 데 도움이 될 수 있습니다.

특히 조회 전용 배치에서는 유용한 방법입니다.

#### 6. 조회 결과에는 반드시 안정적인 정렬 기준을 지정

JpaPagingItemReader의 queryString에는 ORDER BY를 명시하는 것이 좋습니다.

```java
.queryString("""
        SELECT c
        FROM Customer c
        ORDER BY c.id
        """)
```

ORDER BY가 없다면 조회 결과의 순서가 보장되지 않습니다.

특히 페이지마다 새로운 SQL이 실행되므로 순서가 달라지면 중복이나 누락이 발생할 수 있습니다.

가능하다면 Primary Key와 같이 고유한 정렬 기준을 사용해야 합니다.

#### 7. 조회 대상 데이터가 변경되는 배치에서는 OFFSET에 주의

JpaPagingItemReader는 일반적으로 OFFSET 기반으로 페이지를 조회합니다.

따라서 Reader가 조회한 데이터의 상태를 변경하여 다음 조회에서 제외되는 구조에서는 데이터 누락 문제가 발생할 수 있습니다.

이러한 작업에서는 처리 대상의 ID를 먼저 확정하거나, 변경되지 않는 조회 조건을 사용하거나, 별도의 처리 상태 테이블을 관리하는 방식 등을 고려해야 합니다.

#### 8. 재시작 가능한 배치에서는 입력 데이터 집합을 안정적으로 유지

ExecutionContext는 읽기 위치를 저장하지만 데이터베이스의 조회 결과 자체를 저장하는 것은 아닙니다.

따라서 재시작 전에 데이터가 추가되거나 삭제되면 이전 위치와 실제 조회 결과가 달라질 수 있습니다.

정산이나 데이터 이관처럼 정확한 처리 건수가 중요한 작업에서는 배치 실행 시점의 처리 대상을 명확하게 정의해야 합니다.

#### 9. Reader의 트랜잭션과 Writer의 트랜잭션을 구분

JpaPagingItemReader는 기본적으로 페이지 조회를 위한 자체 트랜잭션을 사용합니다.

반면 Writer의 저장 작업은 Chunk 트랜잭션에서 수행될 수 있습니다.

따라서 Reader에서 조회한 엔티티를 Writer에서 수정한다고 해서 동일한 영속성 컨텍스트가 유지된다고 생각해서는 안 됩니다.

특히 EntityManager의 변경 감지에 의존하는 구조에서는 문제가 발생할 수 있습니다.

#### 10. Lazy Loading이 필요한 데이터를 미리 조회

JpaPagingItemReader는 페이지 조회 후 영속성 컨텍스트를 정리합니다.

따라서 초기화되지 않은 연관 객체를 Processor나 Writer에서 접근하면 예외가 발생할 수 있습니다.

이러한 경우 Fetch Join이나 EntityGraph, DTO Projection 등을 고려할 수 있습니다.

단, 각 방식은 조회 결과의 크기와 SQL 실행 방식에 영향을 줄 수 있으므로 실제 쿼리를 확인해야 합니다.

#### 11. Fetch Join과 페이징의 조합을 검증

일대일이나 다대일 연관관계의 Fetch Join은 일반적으로 페이징과 함께 사용하기 좋습니다.

반면 일대다 컬렉션의 Fetch Join은 Hibernate 버전과 DBMS에 따라 성능 특성이 달라질 수 있습니다.

특히 구버전 Hibernate에서는 컬렉션 Fetch Join과 페이징을 함께 사용하면 메모리에서 페이징하는 문제가 발생할 수 있습니다.

따라서 운영 환경에서 실제로 생성되는 SQL에 LIMIT 또는 OFFSET이 적용되는지 확인해야 합니다.

#### 12. 멀티스레드 환경에서는 Reader의 상태 관리에 주의

JpaPagingItemReader는 페이지 조회와 읽기 상태를 관리하는 내부 동기화 기능을 제공합니다.

하지만 멀티스레드 환경에서 여러 스레드가 하나의 Reader를 공유한다면 재시작 상태 관리에 문제가 발생할 수 있습니다.

따라서 여러 스레드에서 Reader를 공유하는 경우에는 다음 설정을 고려해야 합니다.

```java
.saveState(false)
```

이 설정은 Reader의 ExecutionContext 상태 저장을 비활성화합니다.

다만 체크포인트 기반 재시작 기능을 사용할 수 없으므로 별도의 재처리 전략이 필요합니다.

병렬 처리가 중요하다면 Partitioning을 이용하여 각 Step이 독립적인 Reader를 사용하도록 구성하는 방법도 고려할 수 있습니다.

#### 13. 대용량 처리에서는 Page Size에 따른 SQL 실행 횟수를 측정

예를 들어 100만 건의 데이터를 처리한다고 가정하겠습니다.

| Page Size | 데이터가 포함되는 최소 페이지 수 |
|---:|---:|
| 100 | 10,000 |
| 500 | 2,000 |
| 1,000 | 1,000 |
| 5,000 | 200 |
| 10,000 | 100 |

Page Size가 작으면 페이지 조회 SQL 실행 횟수가 증가합니다.

반대로 Page Size가 크면 한 번에 많은 엔티티 객체를 생성하게 됩니다.

따라서 SQL 실행 횟수와 메모리 사용량 사이의 균형을 고려해야 합니다.

#### 14. N+1 문제를 SQL 로그로 확인

JPA에서는 객체를 조회하는 코드만으로 실제 SQL 실행 횟수를 판단하기 어렵습니다.

따라서 다음 사항을 확인하는 것이 좋습니다.

- Customer 조회 SQL 실행 횟수
- Address 조회 SQL 실행 횟수
- Fetch Join 적용 전후 차이
- 페이지별 실제 조회 건수
- Page Size에 따른 SQL 실행 횟수
- 영속성 컨텍스트 및 Heap 사용량

특히 배치에서는 소량의 데이터로 실행했을 때 드러나지 않았던 N+1 문제가 대량 처리에서 심각한 병목으로 이어질 수 있습니다.

#### 15. JDBC Paging과 JPA Paging을 목적에 따라 선택

JDBC Paging과 JPA Paging은 서로 다른 장점을 가지고 있습니다.

JDBC Paging은 RowMapper를 이용하여 필요한 데이터를 직접 Java 객체로 변환할 수 있습니다.

JPA Paging은 엔티티 매핑과 연관관계 조회 기능을 활용할 수 있습니다.

따라서 단순한 대량 조회 작업이라면 JDBC 기반 처리가 유리할 수 있습니다.

반면 기존 도메인 모델과 JPA 엔티티의 연관관계를 활용해야 한다면 JpaPagingItemReader가 적합할 수 있습니다.

하지만 실제 성능은 SQL 실행 계획, 조회 건수, 객체 크기, 인덱스, JPA 구현체 등에 영향을 받으므로 측정을 통해 판단해야 합니다.

---

### JdbcCursorItemReader, JdbcPagingItemReader, JpaCursorItemReader, JpaPagingItemReader 비교

지금까지 살펴본 네 가지 데이터베이스 Reader를 비교하겠습니다.

| 구분 | JdbcCursorItemReader | JdbcPagingItemReader | JpaCursorItemReader | JpaPagingItemReader |
|---|---|---|---|---|
| 접근 기술 | JDBC | JDBC | JPA | JPA |
| 조회 방식 | Cursor | Paging | Cursor | Paging |
| 쿼리 | SQL | SQL 구성 요소 | JPQL | JPQL |
| 핵심 객체 | ResultSet | JdbcTemplate | EntityManager | EntityManager |
| 데이터 조회 | ResultSet.next() | 페이지별 SQL | getResultStream() | getResultList() |
| 객체 매핑 | RowMapper | RowMapper | JPA | JPA |
| Fetch Size | 설정 가능 | JDBC 설정에 영향 | JPA 구현체에 영향 | JPA 구현체에 영향 |
| Page Size | 사용하지 않음 | 사용 | 사용하지 않음 | 사용 |
| 영속성 컨텍스트 | 없음 | 없음 | 있음 | 있음 |
| 페이지별 Clear | 해당 없음 | 해당 없음 | 기본적인 페이지 처리 없음 | 지원 |
| 재시작 | 지원 | 지원 | 지원 | 지원 |
| 주요 주의사항 | Connection 점유 | Sort Key | Stream 및 영속성 컨텍스트 | OFFSET 및 연관관계 |

네 가지 Reader는 내부 조회 방식에 차이가 있습니다.

하지만 최종적으로는 Java 객체를 하나씩 반환한다는 공통점을 가집니다.

따라서 이후의 ItemProcessor와 ItemWriter는 동일한 Spring Batch Chunk 처리 구조를 사용할 수 있습니다.

---

### 전체 구조

지금까지 살펴본 JpaPagingItemReader의 전체 동작 구조를 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["ItemStream.open()"]

    C --> D["JpaPagingItemReader"]

    D --> E["EntityManagerFactory"]

    E --> F["EntityManager 생성"]

    F --> G["doReadPage()"]

    G --> H["페이지 조회 트랜잭션"]

    H --> I["JPQL Query 생성"]

    I --> J["setFirstResult()"]

    J --> K["setMaxResults()"]

    K --> L["getResultList()"]

    L --> M["List<Customer>"]

    M --> N["영속성 컨텍스트 정리"]

    N --> O["Customer 반환"]

    O --> P["Input Chunk"]

    P --> Q["ItemProcessor"]

    Q --> R["ItemWriter"]

    R --> S["ExecutionContext 업데이트 및 Chunk Commit"]

    S --> T{"다음 데이터 존재?"}

    T -->|"예"| U["다음 Item 또는 다음 페이지"]

    U --> G

    T -->|"아니요"| V["ItemStream.close()"]

    V --> W["EntityManager 종료"]
```

각 구성 요소의 역할을 정리하면 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| JpaPagingItemReader | JPA 기반 페이징 조회 |
| EntityManagerFactory | EntityManager 생성 |
| EntityManager | JPQL 실행 및 엔티티 관리 |
| Query | JPQL 조회 객체 |
| setFirstResult() | 조회 시작 위치 지정 |
| setMaxResults() | 페이지 조회 크기 설정 |
| getResultList() | 페이지 조회 결과 반환 |
| Persistence Context | 엔티티 상태 관리 |
| Flush/Clear | 영속성 컨텍스트 동기화 및 정리 |
| Fetch Join | 연관 엔티티를 함께 조회 |
| ExecutionContext | 재시작 상태 관리 |
| Chunk | 데이터 처리 및 커밋 단위 |

핵심은 JpaPagingItemReader가 EntityManager를 이용하여 페이지 단위로 데이터를 조회한 뒤, 조회한 결과를 Item 단위로 반환한다는 점입니다.

또한 페이지 경계에서 영속성 컨텍스트를 정리하여 대량의 엔티티가 계속 누적되는 문제를 완화합니다.

---

### 정리

Spring Batch의 `JpaPagingItemReader`는 JPA를 이용하여 데이터베이스의 데이터를 페이지 단위로 조회하는 ItemReader 구현체입니다.

JpaCursorItemReader와 동일하게 EntityManagerFactory를 사용하며 JPQL을 통해 데이터를 조회할 수 있습니다.

하지만 내부 조회 방식에는 차이가 있습니다.

JpaCursorItemReader는 Query.getResultStream()을 이용하여 결과를 순차적으로 소비합니다.

반면 JpaPagingItemReader는 setFirstResult()와 setMaxResults()를 이용하여 조회 범위를 지정한 뒤 getResultList()로 페이지 데이터를 가져옵니다.

이후 read()가 호출될 때마다 현재 페이지의 객체를 하나씩 반환합니다.

현재 페이지를 모두 소비하면 doReadPage()를 통해 다음 페이지를 조회합니다.

이러한 구조 덕분에 전체 조회 결과를 한꺼번에 List로 가져오는 대신 일정한 크기로 나누어 처리할 수 있습니다.

또한 JpaPagingItemReader는 페이지 단위로 영속성 컨텍스트를 정리합니다.

따라서 조회한 엔티티는 일반적으로 Detached 상태로 반환됩니다.

이 점은 대용량 처리에서 메모리 사용량을 줄이는 데 도움이 되지만, 변경 감지와 Lazy Loading을 사용하는 경우에는 주의해야 합니다.

특히 Customer와 Address처럼 연관관계가 존재하는 경우 필요한 데이터를 미리 조회하지 않으면 추가 SQL이 발생할 수 있습니다.

이러한 문제는 Fetch Join이나 DTO Projection 등을 이용하여 개선할 수 있습니다.

다만 Fetch Join은 연관관계의 종류에 따라 페이징 성능에 다른 영향을 줄 수 있습니다.

일대일이나 다대일 관계에서는 일반적으로 활용하기 좋지만, 일대다 컬렉션과 페이징을 함께 사용할 때는 Hibernate 버전과 DBMS의 동작을 확인해야 합니다.

또한 JpaPagingItemReader는 일반적으로 OFFSET 기반 페이징을 사용합니다.

따라서 조회 대상 데이터의 추가·삭제·상태 변경이 발생하면 페이지 조회 결과가 달라질 수 있습니다.

특히 조회한 데이터를 처리하면서 조회 조건에서 제외하는 작업에서는 데이터 누락 가능성을 검토해야 합니다.

실무에서 안정적인 JPA 기반 배치를 구축하려면 단순히 JpaPagingItemReader의 API를 설정하는 것뿐 아니라 **JPA 페이징 구조, 영속성 컨텍스트의 생명주기, Reader와 Writer의 트랜잭션 경계, Fetch Join, N+1 문제, 조회 데이터의 안정성, 재시작 정책까지 함께 이해해야 합니다.**

#### 한 줄 요약

**JpaPagingItemReader는 EntityManager를 이용하여 JPQL을 실행하고, setFirstResult()와 setMaxResults()로 페이지 범위를 지정한 뒤 getResultList()로 조회한 엔티티를 하나씩 반환하는 Spring Batch의 JPA 기반 ItemReader로, 대용량 처리 시 영속성 컨텍스트 초기화, Fetch Join, N+1 문제, OFFSET 기반 페이징의 정합성, 재시작 안정성을 함께 고려해야 합니다.**

## ItemReaderAdapter


### Spring Batch ItemReaderAdapter의 개념과 내부 구조 및 기존 Service 재사용 방법

Spring Batch는 다양한 데이터 소스에서 데이터를 읽기 위한 ItemReader 구현체를 제공합니다.

대표적인 구현체는 다음과 같습니다.

| ItemReader | 주요 역할 |
|---|---|
| FlatFileItemReader | CSV, TXT 등 텍스트 파일 읽기 |
| StaxEventItemReader | XML 파일 읽기 |
| JsonItemReader | JSON 파일 읽기 |
| JdbcCursorItemReader | JDBC Cursor 기반 데이터 조회 |
| JdbcPagingItemReader | JDBC Paging 기반 데이터 조회 |
| JpaCursorItemReader | JPA Cursor 기반 데이터 조회 |
| JpaPagingItemReader | JPA Paging 기반 데이터 조회 |
| ItemReaderAdapter | 기존 객체의 메서드를 ItemReader로 연결 |

이 중 `ItemReaderAdapter`는 앞서 살펴본 ItemReader들과 조금 다른 목적을 가지고 있습니다.

기존의 ItemReader들은 특정 데이터 소스에서 데이터를 읽는 기능을 직접 제공합니다.

반면 ItemReaderAdapter는 **이미 존재하는 Service나 DAO의 메서드를 호출하여 데이터를 읽는 역할을 위임합니다.**

예를 들어 기존 애플리케이션에 다음과 같은 서비스가 있다고 가정하겠습니다.

```java
@Service
public class CustomerService {

    public Customer readNextCustomer() {
        // 기존 시스템에서 고객 데이터를 하나 읽는 로직
        return ...;
    }
}
```

이 서비스는 Spring Batch와 무관하게 만들어진 일반적인 서비스입니다.

그런데 새로운 요구사항이 발생하여 기존 서비스의 데이터 조회 기능을 Spring Batch에서 사용해야 한다고 가정하겠습니다.

이때 가장 단순한 방법은 새로운 ItemReader를 직접 구현하는 것입니다.

```java
public class CustomerItemReader
        implements ItemReader<Customer> {

    private final CustomerService customerService;

    public CustomerItemReader(
            CustomerService customerService
    ) {
        this.customerService = customerService;
    }

    @Override
    public Customer read() {
        return customerService.readNextCustomer();
    }
}
```

이렇게 작성해도 기존 서비스를 Spring Batch에 연결할 수 있습니다.

하지만 단순히 기존 메서드를 호출하기 위해 새로운 ItemReader 클래스를 계속 생성하는 것은 불필요한 코드 중복을 발생시킬 수 있습니다.

Spring Batch는 이러한 문제를 해결하기 위해 `ItemReaderAdapter`를 제공합니다.

```java
ItemReaderAdapter<Customer> adapter =
        new ItemReaderAdapter<>();

adapter.setTargetObject(customerService);

adapter.setTargetMethod("readNextCustomer");
```

이 설정만으로 기존 CustomerService의 `readNextCustomer()` 메서드를 ItemReader의 `read()`와 연결할 수 있습니다.

즉, ItemReaderAdapter는 기존 서비스의 구현을 변경하지 않고 Spring Batch에서 재사용할 수 있도록 도와주는 어댑터입니다.

---

### 개념

#### ItemReaderAdapter란?

`ItemReaderAdapter<T>`는 기존 객체의 특정 메서드를 호출하여 하나의 Item을 반환하는 Spring Batch의 ItemReader 구현체입니다.

기존 서비스에 Spring Batch의 ItemReader 인터페이스를 직접 구현할 필요가 없습니다.

대신 호출할 객체와 메서드를 지정하면 ItemReaderAdapter가 해당 메서드를 호출합니다.

기본 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Step"] --> B["ItemReaderAdapter"]

    B --> C["targetObject"]
    B --> D["targetMethod"]

    C --> E["기존 CustomerService"]
    D --> F["readNextCustomer()"]

    E --> G["메서드 호출"]
    F --> G

    G --> H["Customer 객체 반환"]

    H --> I["Input Chunk"]

    I --> J["ItemProcessor"]

    J --> K["ItemWriter"]
```

여기서 중요한 설정은 두 가지입니다.

**targetObject**는 실제로 호출할 메서드를 가지고 있는 객체입니다.

**targetMethod**는 해당 객체에서 호출할 메서드의 이름입니다.

예를 들어 다음과 같이 설정할 수 있습니다.

```java
adapter.setTargetObject(customerService);

adapter.setTargetMethod("readNextCustomer");
```

이 경우 ItemReaderAdapter의 read()가 호출되면 내부적으로 다음 메서드를 실행합니다.

```java
customerService.readNextCustomer();
```

따라서 기존 서비스의 구현을 유지하면서 Spring Batch의 Chunk 처리 구조에 연결할 수 있습니다.

#### 주요 특징

| 구분 | 설명 |
|---|---|
| 구현체 | ItemReaderAdapter |
| 주요 목적 | 기존 Service 또는 DAO 재사용 |
| 구현 인터페이스 | ItemReader |
| 상위 클래스 | AbstractMethodInvokingDelegator |
| 메서드 호출 | Reflection 기반 동적 메서드 호출 |
| 대상 객체 | targetObject |
| 대상 메서드 | targetMethod |
| 메서드 인자 | setArguments() |
| 반환 단위 | Item 하나 |
| 종료 조건 | 대상 메서드가 null 반환 |
| Chunk 처리 | 지원 |
| ItemStream | 직접 구현하지 않음 |
| 재시작 상태 관리 | 별도 구현 필요 |
| 스레드 안전성 | 위임 대상 객체에 따라 달라짐 |

ItemReaderAdapter는 데이터 조회 방식 자체를 구현하는 클래스가 아닙니다.

따라서 JDBC Cursor나 Paging과 같은 기능을 자동으로 제공하지 않습니다.

실제 데이터 조회 방식은 위임받은 Service 또는 DAO가 결정합니다.

---

### 왜 ItemReaderAdapter를 사용하는가?

#### 1. 기존 서비스의 비즈니스 로직을 재사용하기 위해

이미 운영 중인 애플리케이션에는 다양한 서비스가 존재합니다.

예를 들어 다음과 같은 서비스가 있다고 가정하겠습니다.

```text
기존 시스템

CustomerController
       │
       ▼
CustomerService
       │
       ▼
CustomerRepository
       │
       ▼
Database
```

이후 고객 데이터를 대량으로 처리하는 Spring Batch Job을 추가해야 하는 상황입니다.

기존 서비스의 조회 로직을 다시 구현하면 다음과 같은 문제가 발생할 수 있습니다.

- 동일한 데이터 조회 로직이 여러 곳에 존재합니다.
- 기존 서비스의 조회 조건이 변경되면 배치 코드도 수정해야 합니다.
- 기존 서비스에서 처리하던 데이터 검증 로직이 누락될 수 있습니다.
- 중복된 코드의 유지보수 비용이 증가합니다.

ItemReaderAdapter를 이용하면 기존 서비스의 메서드를 그대로 재사용할 수 있습니다.

```text
기존 시스템

CustomerController
       │
       ▼
CustomerService
       │
       ▼
CustomerRepository


Spring Batch

Job
 │
 ▼
Step
 │
 ▼
ItemReaderAdapter
 │
 ▼
CustomerService
 │
 ▼
CustomerRepository
```

기존 서비스는 Spring Batch에 의존하지 않아도 됩니다.

Spring Batch는 ItemReaderAdapter를 통해 필요한 메서드를 호출합니다.

#### 2. 기존 코드의 변경을 최소화하기 위해

기존 서비스가 다음과 같이 구현되어 있다고 가정하겠습니다.

```java
public class LegacyCustomerService {

    public Customer fetchCustomer() {
        // 기존 고객 조회 로직
        return ...;
    }
}
```

이 서비스를 Spring Batch에 연결하기 위해 다음과 같이 수정할 수도 있습니다.

```java
public class LegacyCustomerService
        implements ItemReader<Customer> {

    @Override
    public Customer read() {
        return fetchCustomer();
    }
}
```

하지만 이 방식에서는 기존 서비스가 Spring Batch의 ItemReader 인터페이스에 직접 의존하게 됩니다.

기존 서비스가 웹 애플리케이션에서도 사용되고 있다면 불필요한 의존성이 발생할 수 있습니다.

ItemReaderAdapter를 이용하면 기존 서비스를 변경할 필요가 없습니다.

```java
ItemReaderAdapter<Customer> adapter =
        new ItemReaderAdapter<>();

adapter.setTargetObject(legacyCustomerService);

adapter.setTargetMethod("fetchCustomer");
```

이러한 구조는 기존 코드를 유지하면서 새로운 프레임워크와 연결하는 데 유용합니다.

#### 3. Adapter 패턴을 적용하기 위해

ItemReaderAdapter에는 객체지향 설계 패턴인 Adapter 패턴의 개념이 적용되어 있습니다.

Adapter 패턴은 서로 다른 인터페이스를 가진 두 객체를 연결하기 위한 패턴입니다.

여기서는 Spring Batch가 기대하는 인터페이스와 기존 서비스의 인터페이스가 다릅니다.

Spring Batch는 다음 메서드를 기대합니다.

```java
T read() throws Exception;
```

하지만 기존 서비스는 다음과 같은 메서드를 제공합니다.

```java
Customer fetchCustomer();
```

두 메서드의 이름과 인터페이스는 다릅니다.

ItemReaderAdapter는 이 차이를 연결합니다.

```mermaid
flowchart LR
    A["Spring Batch"] --> B["ItemReader.read()"]

    B --> C["ItemReaderAdapter"]

    C --> D["LegacyService.fetchCustomer()"]

    D --> E["Customer"]
```

결과적으로 Spring Batch는 기존 서비스가 ItemReader를 직접 구현한 것처럼 사용할 수 있습니다.

---

### ItemReaderAdapter의 클래스 구조

ItemReaderAdapter는 `AbstractMethodInvokingDelegator`를 상속합니다.

전체적인 상속 관계는 다음과 같습니다.

```mermaid
classDiagram
    class ItemReader {
        <<interface>>
        +read() T
    }

    class InitializingBean {
        <<interface>>
        +afterPropertiesSet()
    }

    class AbstractMethodInvokingDelegator {
        -Object targetObject
        -String targetMethod
        -Object[] arguments
        +setTargetObject(Object)
        +setTargetMethod(String)
        +setArguments(Object[])
        +invokeDelegateMethod() T
        +afterPropertiesSet()
    }

    class ItemReaderAdapter {
        +read() T
    }

    AbstractMethodInvokingDelegator <|-- ItemReaderAdapter
    ItemReader <|.. ItemReaderAdapter
    InitializingBean <|.. AbstractMethodInvokingDelegator
```

여기서 중요한 클래스는 두 가지입니다.

`ItemReaderAdapter`는 ItemReader 인터페이스를 구현하며 read() 메서드를 제공합니다.

`AbstractMethodInvokingDelegator`는 targetObject와 targetMethod를 이용하여 실제 메서드를 동적으로 호출하는 역할을 담당합니다.

각 클래스의 역할을 살펴보겠습니다.

---

### ItemReaderAdapter의 read()

ItemReaderAdapter의 가장 중요한 메서드는 read()입니다.

```java
@Override
public T read() throws Exception {
    return invokeDelegateMethod();
}
```

위 코드는 핵심 호출 관계를 보여주는 형태입니다.

ItemReaderAdapter는 실제 데이터를 조회하는 로직을 직접 실행하지 않습니다.

대신 상위 클래스의 `invokeDelegateMethod()`를 호출합니다.

```text
ItemReaderAdapter.read()
          │
          ▼
invokeDelegateMethod()
          │
          ▼
설정한 targetObject의 targetMethod 실행
          │
          ▼
데이터 반환
```

즉, ItemReaderAdapter가 담당하는 역할은 메서드 호출을 위임하는 것입니다.

실제 데이터 조회 로직은 targetObject에 존재합니다.

---

### AbstractMethodInvokingDelegator

#### 기본 개념

`AbstractMethodInvokingDelegator`는 설정된 객체의 메서드를 동적으로 호출하기 위한 공통 기능을 제공하는 클래스입니다.

ItemReaderAdapter뿐 아니라 다른 Adapter 구현체에서도 사용합니다.

대표적인 하위 클래스는 다음과 같습니다.

| 구현체 | 역할 |
|---|---|
| ItemReaderAdapter | 기존 메서드를 호출하여 Item 읽기 |
| ItemProcessorAdapter | 기존 메서드를 호출하여 Item 처리 |
| ItemWriterAdapter | 기존 메서드를 호출하여 Item 쓰기 |
| MethodInvokingTaskletAdapter | 기존 메서드를 Tasklet으로 실행 |

공통적으로 기존 객체의 메서드를 호출하는 기능이 필요합니다.

따라서 Spring Batch는 이러한 기능을 AbstractMethodInvokingDelegator에 구현하여 재사용합니다.

#### 주요 메서드

| 메서드 | 역할 |
|---|---|
| setTargetObject() | 호출 대상 객체 설정 |
| setTargetMethod() | 호출할 메서드 이름 설정 |
| setArguments() | 호출할 메서드의 인자 설정 |
| invokeDelegateMethod() | 설정된 메서드 실행 |
| invokeDelegateMethodWithArgument() | 인자 하나를 전달하여 실행 |
| invokeDelegateMethodWithArguments() | 여러 인자를 전달하여 실행 |
| afterPropertiesSet() | 초기화 시 설정 검증 |

여기서 가장 중요한 메서드는 `invokeDelegateMethod()`입니다.

---

### Reflection을 이용한 메서드 호출

ItemReaderAdapter는 Java의 Reflection 기반 메서드 호출 기능을 활용합니다.

#### Reflection이란?

Reflection은 실행 중에 객체의 클래스 정보를 확인하거나 메서드를 동적으로 호출할 수 있는 Java 기능입니다.

예를 들어 다음과 같은 서비스가 있다고 가정하겠습니다.

```java
public class CustomService {

    public String read() {
        return "item0";
    }
}
```

일반적인 Java 코드에서는 다음과 같이 메서드를 호출합니다.

```java
CustomService service = new CustomService();

String item = service.read();
```

하지만 Reflection을 사용하면 메서드 이름을 문자열로 지정하여 호출할 수도 있습니다.

```java
CustomService service = new CustomService();

Method method = service.getClass()
        .getMethod("read");

String item = (String) method.invoke(service);
```

이 코드는 다음 작업을 수행합니다.

1. CustomService 객체를 생성합니다.
2. Reflection으로 read 메서드를 검색합니다.
3. Method 객체를 획득합니다.
4. Method.invoke()로 read 메서드를 실행합니다.
5. 반환값을 String으로 변환합니다.

ItemReaderAdapter 역시 이러한 동적 메서드 호출 원리를 사용합니다.

다만 직접 Reflection API를 작성하는 대신 Spring이 제공하는 메서드 호출 기능을 이용합니다.

---

### MethodInvoker의 역할

Spring Framework는 메서드를 동적으로 호출하기 위한 `MethodInvoker`를 제공합니다.

MethodInvoker는 다음과 같은 정보를 이용합니다.

- 호출 대상 객체
- 호출 대상 메서드
- 메서드 인자

ItemReaderAdapter의 내부 흐름을 개념적으로 나타내면 다음과 같습니다.

```java
// 실제 구현을 단순화한 의사 코드

MethodInvoker invoker = new MethodInvoker();

invoker.setTargetObject(targetObject);

invoker.setTargetMethod(targetMethod);

invoker.setArguments(arguments);

invoker.prepare();

Object result = invoker.invoke();
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 역할 |
|---|---|
| setTargetObject() | 실제 호출할 객체 지정 |
| setTargetMethod() | 메서드 이름 지정 |
| setArguments() | 호출 인자 지정 |
| prepare() | 호출 대상 메서드 확인 및 준비 |
| invoke() | 메서드 실행 |

이러한 처리를 통해 기존 서비스의 메서드를 호출합니다.

#### 실제 호출 흐름

```mermaid
sequenceDiagram
    participant Step as Spring Batch Step
    participant Adapter as ItemReaderAdapter
    participant Delegator as AbstractMethodInvokingDelegator
    participant Invoker as MethodInvoker
    participant Service as CustomService

    Step->>Adapter: read()

    Adapter->>Delegator: invokeDelegateMethod()

    Delegator->>Invoker: targetObject 설정

    Delegator->>Invoker: targetMethod 설정

    Delegator->>Invoker: 인자 설정

    Delegator->>Invoker: prepare()

    Delegator->>Invoker: invoke()

    Invoker->>Service: read()

    Service-->>Invoker: "item0"

    Invoker-->>Delegator: "item0"

    Delegator-->>Adapter: "item0"

    Adapter-->>Step: "item0"
```

이 구조에서 중요한 것은 Spring Batch가 CustomService를 직접 호출하지 않는다는 점입니다.

Spring Batch는 ItemReader 인터페이스의 read()만 호출합니다.

ItemReaderAdapter는 설정된 targetObject의 targetMethod를 호출하여 그 결과를 반환합니다.

---

### ItemReaderAdapter의 주요 API

ItemReaderAdapter는 별도의 Builder를 사용하지 않고 객체를 직접 생성하여 설정할 수 있습니다.

대표적인 설정은 다음과 같습니다.

```java
ItemReaderAdapter<String> adapter =
        new ItemReaderAdapter<>();

adapter.setTargetObject(customService);

adapter.setTargetMethod("read");
```

각 설정을 살펴보겠습니다.

#### setTargetObject()

```java
adapter.setTargetObject(customService);
```

실제로 호출할 메서드를 가지고 있는 객체를 설정합니다.

예를 들어 다음과 같은 서비스가 존재한다고 가정하겠습니다.

```java
public class CustomService {

    public String read() {
        return "item0";
    }
}
```

이 객체를 targetObject로 지정합니다.

```java
adapter.setTargetObject(customService);
```

그러면 ItemReaderAdapter는 CustomService를 메서드 호출 대상으로 사용합니다.

#### setTargetMethod()

```java
adapter.setTargetMethod("read");
```

targetObject에서 호출할 메서드 이름을 지정합니다.

여기서는 CustomService의 read() 메서드를 호출하도록 설정했습니다.

메서드 이름은 문자열로 지정합니다.

따라서 메서드 이름이 잘못되었거나 적합한 메서드를 찾을 수 없다면 초기화 또는 호출 과정에서 오류가 발생할 수 있습니다.

#### setArguments()

호출할 메서드에 인자가 있다면 `setArguments()`를 사용할 수 있습니다.

예를 들어 다음과 같은 메서드가 있다고 가정하겠습니다.

```java
public String read(String prefix) {
    return prefix + "0";
}
```

ItemReaderAdapter에서는 다음과 같이 설정할 수 있습니다.

```java
ItemReaderAdapter<String> adapter =
        new ItemReaderAdapter<>();

adapter.setTargetObject(customService);

adapter.setTargetMethod("read");

adapter.setArguments(
        new Object[]{"customer"}
);
```

이 설정은 개념적으로 다음 메서드를 호출합니다.

```java
customService.read("customer");
```

다만 setArguments()로 지정한 값은 일반적으로 호출할 때마다 동일하게 전달되는 인자입니다.

매번 자동으로 증가하는 ID나 현재 Chunk 정보를 전달하는 기능은 아닙니다.

따라서 메서드가 호출될 때마다 다른 값을 사용해야 한다면 해당 값을 관리할 별도의 구조가 필요합니다.

---

### ItemReaderAdapter의 전체 실행 과정

이제 Spring Batch의 Chunk 처리 과정에서 ItemReaderAdapter가 어떻게 동작하는지 살펴보겠습니다.

```mermaid
flowchart TD
    A["Step 시작"] --> B["Chunk 처리 시작"]

    B --> C["ItemReaderAdapter.read()"]

    C --> D["invokeDelegateMethod()"]

    D --> E["CustomService.read()"]

    E --> F{"반환값이 null인가?"}

    F -->|"아니요"| G["Item 반환"]

    G --> H["Input Chunk에 추가"]

    H --> I{"Chunk Size 충족?"}

    I -->|"아니요"| C

    I -->|"예"| J["ItemProcessor"]

    J --> K["ItemWriter"]

    K --> L["Chunk Commit"]

    L --> C

    F -->|"예"| M["입력 종료 확인"]

    M --> N["남은 Item 처리"]

    N --> O["Step 종료"]
```

여기서 중요한 부분은 CustomService의 read()가 반환하는 값입니다.

ItemReaderAdapter는 대상 메서드가 반환한 값을 그대로 Item으로 사용합니다.

따라서 CustomService는 Spring Batch의 ItemReader가 기대하는 반환 규칙을 충족해야 합니다.

---

### ItemReaderAdapter의 종료 조건

ItemReaderAdapter를 사용할 때 반드시 이해해야 하는 부분입니다.

Spring Batch의 ItemReader는 더 이상 읽을 데이터가 없으면 `null`을 반환해야 합니다.

```java
T read() throws Exception;
```

이 메서드의 반환 규칙은 다음과 같습니다.

| 반환값 | 의미 |
|---|---|
| Item 객체 | 읽을 데이터가 존재함 |
| null | 더 이상 읽을 데이터가 없음 |
| Exception | 데이터를 읽는 과정에서 오류 발생 |

ItemReaderAdapter는 기존 서비스의 메서드를 호출합니다.

따라서 기존 서비스의 메서드 역시 동일한 규칙을 따라야 합니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
public class CustomService {

    private int count = 0;

    public String read() {
        return "item" + count++;
    }
}
```

이 메서드는 호출될 때마다 새로운 문자열을 반환합니다.

```text
read() → item0

read() → item1

read() → item2

read() → item3

...
```

하지만 종료 조건이 없습니다.

따라서 read()가 계속 호출되더라도 null을 반환하지 않습니다.

Spring Batch는 더 이상 읽을 데이터가 없다는 사실을 알 수 없습니다.

이 경우 Job이 정상적으로 종료되지 않고 계속해서 Item을 생성할 수 있습니다.

**ItemReaderAdapter가 자동으로 데이터의 개수를 확인하거나 종료 시점을 결정하는 것은 아닙니다.**

종료 조건은 위임 대상 서비스가 제공해야 합니다.

---

### 무한 반복을 방지하는 CustomService

이번에는 종료 조건을 추가하겠습니다.

```java
public class CustomService {

    private int count = 0;

    private static final int MAX_COUNT = 25;

    public String read() {

        if (count >= MAX_COUNT) {
            return null;
        }

        return "item" + count++;
    }
}
```

이제 read()는 최대 25개의 Item을 반환합니다.

```text
read() → item0

read() → item1

read() → item2

...

read() → item23

read() → item24

read() → null
```

최종적으로 null을 반환하므로 Spring Batch가 입력 종료를 확인할 수 있습니다.

Chunk Size가 10이라면 다음과 같이 처리할 수 있습니다.

```text
Chunk 1
    item0 ~ item9

Chunk 2
    item10 ~ item19

Chunk 3
    item20 ~ item24

입력 종료
    null 반환
```

즉, 세 개의 Chunk를 처리하고 Job이 정상적으로 종료됩니다.

---

### 예제: ItemReaderAdapter를 이용하여 기존 CustomService 연결하기

이번에는 실제 Spring Batch Job을 구성하여 ItemReaderAdapter를 사용하는 방법을 살펴보겠습니다.

Spring Boot 4.x와 Spring Batch 6.x 환경을 기준으로 작성합니다.

#### 구현 요구사항

다음과 같은 작업을 구현하겠습니다.

1. 기존 CustomService를 생성합니다.
2. CustomService에는 read() 메서드를 구현합니다.
3. read()는 item0부터 item24까지 반환합니다.
4. 모든 데이터를 반환하면 null을 반환합니다.
5. ItemReaderAdapter를 이용하여 CustomService.read()를 연결합니다.
6. Chunk Size를 10으로 설정합니다.
7. ItemWriter에서 각 Chunk의 데이터를 출력합니다.
8. 총 25개의 데이터가 정상적으로 처리되는지 확인합니다.

---

### 1. 프로젝트 구조

다음과 같은 구조로 프로젝트를 구성하겠습니다.

```text
src
 ├── main
 │   ├── java
 │   │   └── com/example/batch
 │   │       ├── BatchApplication.java
 │   │       │
 │   │       ├── service
 │   │       │   └── CustomService.java
 │   │       │
 │   │       └── config
 │   │           └── ItemReaderAdapterConfig.java
 │   │
 │   └── resources
 │       └── application.properties
 │
 └── test
     └── java
         └── com/example/batch
             └── ItemReaderAdapterTest.java
```

이번 예제에서는 데이터베이스에서 실제 데이터를 조회하지 않습니다.

CustomService가 문자열 데이터를 생성하도록 구성합니다.

다만 Spring Batch의 JobRepository 메타데이터를 관리하기 위해 H2 데이터베이스를 사용하겠습니다.

---

### 2. 의존성 설정

기존 Spring Boot 4.x 프로젝트에 다음 의존성을 추가합니다.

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
| spring-boot-starter-test | JUnit 기반 테스트 |

여기서 ItemReaderAdapter 자체를 사용하기 위해 특별한 외부 라이브러리가 필요한 것은 아닙니다.

Spring Batch에서 기본적으로 제공하는 구현체이기 때문입니다.

---

### 3. CustomService 생성

먼저 기존 시스템에 존재하는 서비스 역할을 하는 CustomService를 생성하겠습니다.

```java
package com.example.batch.service;

public class CustomService {

    private final int maxCount;

    private int count = 0;

    public CustomService(int maxCount) {
        this.maxCount = maxCount;
    }

    public String read() {

        if (count >= maxCount) {
            return null;
        }

        String item = "item" + count;

        count++;

        return item;
    }
}
```

이 서비스는 Spring Batch의 ItemReader 인터페이스를 구현하지 않습니다.

일반적인 Java 클래스입니다.

여기서 중요한 부분은 다음과 같습니다.

```java
private int count = 0;
```

현재까지 생성한 Item의 개수를 관리합니다.

```java
if (count >= maxCount) {
    return null;
}
```

모든 Item을 생성했다면 null을 반환합니다.

그리고 다음 코드에서 Item을 생성합니다.

```java
String item = "item" + count;

count++;

return item;
```

예를 들어 maxCount가 25라면 다음과 같이 동작합니다.

| 호출 | count | 반환값 |
|---:|---:|---|
| 1 | 0 | item0 |
| 2 | 1 | item1 |
| 3 | 2 | item2 |
| ... | ... | ... |
| 24 | 23 | item23 |
| 25 | 24 | item24 |
| 26 | 25 | null |

이러한 반환 규칙을 통해 Spring Batch가 입력 종료를 확인할 수 있습니다.

---

### 4. ItemReaderAdapter Bean 생성

이제 CustomService를 ItemReaderAdapter에 연결하겠습니다.

```java
@Bean
@StepScope
public ItemReaderAdapter<String> itemReader(
        CustomService customService
) {

    ItemReaderAdapter<String> adapter =
            new ItemReaderAdapter<>();

    adapter.setTargetObject(customService);

    adapter.setTargetMethod("read");

    return adapter;
}
```

각 설정을 살펴보겠습니다.

#### ItemReaderAdapter 생성

```java
ItemReaderAdapter<String> adapter =
        new ItemReaderAdapter<>();
```

String 타입의 Item을 읽는 Adapter를 생성합니다.

#### targetObject 설정

```java
adapter.setTargetObject(customService);
```

CustomService를 호출 대상 객체로 지정합니다.

#### targetMethod 설정

```java
adapter.setTargetMethod("read");
```

CustomService의 read() 메서드를 호출하도록 설정합니다.

이렇게 설정하면 Spring Batch의 다음 호출은

```java
itemReader.read();
```

개념적으로 다음 호출로 연결됩니다.

```java
customService.read();
```

ItemReaderAdapter가 두 메서드를 연결하는 역할을 담당합니다.

---

### 5. StepScope를 사용하는 이유

이번 예제의 CustomService에는 다음과 같은 상태가 존재합니다.

```java
private int count = 0;
```

즉, CustomService는 내부 상태를 가지고 있습니다.

만약 이 객체를 Singleton Bean으로 등록한다면 동일한 애플리케이션에서 여러 Job 실행이 해당 상태를 공유할 수 있습니다.

예를 들어 첫 번째 Job에서 25개의 Item을 모두 처리했다고 가정하겠습니다.

```text
첫 번째 Job 실행

count = 0
    │
    ▼
25개 처리
    │
    ▼
count = 25
```

동일한 서비스 객체를 재사용한다면 두 번째 실행에서도 count는 25일 수 있습니다.

```text
두 번째 Job 실행

count = 25
    │
    ▼
read()
    │
    ▼
null
```

이 경우 새로운 Job이 시작되더라도 데이터를 읽지 못할 수 있습니다.

따라서 이번 예제에서는 CustomService를 StepScope Bean으로 생성하겠습니다.

```java
@Bean
@StepScope
public CustomService customService() {

    return new CustomService(25);
}
```

StepScope를 이용하면 Step 실행마다 독립적인 CustomService 인스턴스를 사용할 수 있습니다.

```text
StepExecution 1
       │
       ▼
CustomService A
count = 0


StepExecution 2
       │
       ▼
CustomService B
count = 0
```

이렇게 하면 서로 다른 Step 실행이 동일한 count 상태를 공유하는 문제를 방지할 수 있습니다.

다만 **StepScope가 ExecutionContext를 통한 상태 저장과 복원을 자동으로 제공하는 것은 아닙니다.**

따라서 재시작 시 이전에 처리한 위치를 복원하려면 별도의 구현이 필요합니다.

---

### 6. Job과 Step 전체 구성

이번에는 ItemReaderAdapter를 사용하는 Spring Batch 설정을 작성하겠습니다.

```java
package com.example.batch.config;

import com.example.batch.service.CustomService;

import org.springframework.batch.core.configuration.annotation.StepScope;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;

import org.springframework.batch.core.repository.JobRepository;

import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;

import org.springframework.batch.infrastructure.item.ItemWriter;

import org.springframework.batch.infrastructure.item.adapter.ItemReaderAdapter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class ItemReaderAdapterConfig {

    @Bean
    public Job adapterJob(
            JobRepository jobRepository,
            Step adapterStep
    ) {

        return new JobBuilder(
                "adapterJob",
                jobRepository
        )
                .start(adapterStep)
                .build();
    }

    @Bean
    public Step adapterStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReaderAdapter<String> itemReader,
            ItemWriter<String> itemWriter
    ) {

        return new StepBuilder(
                "adapterStep",
                jobRepository
        )
                .<String, String>chunk(10)
                .transactionManager(transactionManager)
                .reader(itemReader)
                .writer(itemWriter)
                .build();
    }

    @Bean
    @StepScope
    public CustomService customService() {

        return new CustomService(25);
    }

    @Bean
    @StepScope
    public ItemReaderAdapter<String> itemReader(
            CustomService customService
    ) {

        ItemReaderAdapter<String> adapter =
                new ItemReaderAdapter<>();

        adapter.setTargetObject(customService);

        adapter.setTargetMethod("read");

        return adapter;
    }

    @Bean
    public ItemWriter<String> itemWriter() {

        return chunk -> {

            System.out.println(
                    "WRITE CHUNK SIZE: " + chunk.size()
            );

            for (String item : chunk) {

                System.out.println(
                        "WRITE: " + item
                );
            }
        };
    }
}
```

이 설정에서 가장 중요한 부분은 다음과 같습니다.

```java
.<String, String>chunk(10)
```

Chunk Size를 10으로 설정했습니다.

따라서 Spring Batch는 최대 10개의 Item을 하나의 Chunk로 구성합니다.

Reader는 다음과 같이 설정했습니다.

```java
.reader(itemReader)
```

여기에 전달되는 객체는 ItemReaderAdapter입니다.

따라서 Spring Batch는 ItemReaderAdapter의 read()를 호출합니다.

ItemReaderAdapter는 내부적으로 CustomService의 read()를 호출합니다.

---

### 7. Spring Boot 설정

`application.properties`를 작성합니다.

```properties
spring.application.name=spring-batch-item-reader-adapter

spring.datasource.url=jdbc:h2:mem:batchdb
spring.datasource.driver-class-name=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

spring.batch.jdbc.initialize-schema=always

spring.batch.job.enabled=true
```

이 설정에서는 H2 데이터베이스를 Spring Batch 메타데이터 저장소로 사용합니다.

Customer 데이터를 데이터베이스에서 직접 읽는 것은 아닙니다.

실제 Item은 CustomService가 생성합니다.

#### Spring Boot 실행 클래스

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

이 명령은 Gradle의 bootRun 작업을 실행합니다.

Spring Boot가 시작되면 등록된 Job이 실행됩니다.

---

### 8. 실행 결과

이번 예제의 설정은 다음과 같습니다.

```text
CustomService 최대 생성 개수 = 25

Chunk Size = 10
```

따라서 총 25개의 Item이 생성됩니다.

#### 첫 번째 Chunk

Spring Batch는 read()를 반복 호출합니다.

```text
read() → item0
read() → item1
read() → item2
read() → item3
read() → item4
read() → item5
read() → item6
read() → item7
read() → item8
read() → item9
```

10개의 Item이 생성되었습니다.

Chunk Size에 도달했으므로 ItemWriter가 실행됩니다.

예상 출력은 다음과 같습니다.

```text
WRITE CHUNK SIZE: 10

WRITE: item0
WRITE: item1
WRITE: item2
WRITE: item3
WRITE: item4
WRITE: item5
WRITE: item6
WRITE: item7
WRITE: item8
WRITE: item9
```

#### 두 번째 Chunk

이후 다음 Item을 읽습니다.

```text
read() → item10
read() → item11
read() → item12
read() → item13
read() → item14
read() → item15
read() → item16
read() → item17
read() → item18
read() → item19
```

다시 10개의 Item이 생성되었습니다.

ItemWriter에서 두 번째 Chunk를 처리합니다.

```text
WRITE CHUNK SIZE: 10

WRITE: item10
WRITE: item11
WRITE: item12
WRITE: item13
WRITE: item14
WRITE: item15
WRITE: item16
WRITE: item17
WRITE: item18
WRITE: item19
```

#### 세 번째 Chunk

마지막 데이터를 읽습니다.

```text
read() → item20
read() → item21
read() → item22
read() → item23
read() → item24
```

현재까지 25개의 데이터를 읽었습니다.

다음 read() 호출에서는 다음 코드가 실행됩니다.

```java
if (count >= maxCount) {
    return null;
}
```

따라서 null을 반환합니다.

```text
read() → null
```

Spring Batch는 더 이상 읽을 데이터가 없다고 판단합니다.

마지막 Chunk에는 5개의 Item이 존재합니다.

따라서 다음과 같이 출력됩니다.

```text
WRITE CHUNK SIZE: 5

WRITE: item20
WRITE: item21
WRITE: item22
WRITE: item23
WRITE: item24
```

이후 Job은 정상적으로 종료됩니다.

#### 최종 결과

| Chunk | 처리 데이터 | 처리 건수 |
|---|---|---:|
| Chunk 1 | item0 ~ item9 | 10 |
| Chunk 2 | item10 ~ item19 | 10 |
| Chunk 3 | item20 ~ item24 | 5 |
| 합계 | item0 ~ item24 | 25 |

정상 실행 시 데이터에 대한 read() 결과는 다음과 같습니다.

```text
유효한 Item 반환: 25회

입력 종료를 위한 null 반환: 1회

총 read() 호출: 26회
```

Chunk Size가 10이더라도 마지막 Chunk는 남은 5건으로 정상 처리됩니다.

이것이 ItemReaderAdapter를 이용한 Chunk 처리의 기본적인 동작 방식입니다.

---

### ItemReaderAdapter 단위 테스트

이번에는 Spring Batch Job을 실행하지 않고 ItemReaderAdapter 자체의 동작을 검증하겠습니다.

테스트에서 확인할 내용은 다음과 같습니다.

1. 첫 번째 read() 호출에서 item0을 반환하는가?
2. 두 번째 read() 호출에서 item1을 반환하는가?
3. 마지막 Item을 정상적으로 반환하는가?
4. 모든 Item을 반환하면 null을 반환하는가?

다음은 JUnit 기반 테스트 코드입니다.

```java
package com.example.batch;

import com.example.batch.service.CustomService;

import org.junit.jupiter.api.Test;

import org.springframework.batch.infrastructure.item.adapter.ItemReaderAdapter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ItemReaderAdapterTest {

    @Test
    void 기존_서비스의_메서드를_호출하여_Item을_읽는다()
            throws Exception {

        CustomService service =
                new CustomService(3);

        ItemReaderAdapter<String> adapter =
                new ItemReaderAdapter<>();

        adapter.setTargetObject(service);

        adapter.setTargetMethod("read");

        adapter.afterPropertiesSet();

        assertEquals("item0", adapter.read());

        assertEquals("item1", adapter.read());

        assertEquals("item2", adapter.read());

        assertNull(adapter.read());
    }
}
```

이 테스트에서는 CustomService가 최대 3개의 Item만 생성하도록 설정했습니다.

```java
CustomService service =
        new CustomService(3);
```

따라서 read()를 세 번 호출하면 다음 결과가 반환됩니다.

```text
item0

item1

item2
```

네 번째 호출에서는 null을 반환합니다.

이 테스트를 통해 ItemReaderAdapter가 기존 서비스의 메서드를 정상적으로 호출하는지 확인할 수 있습니다.

---

### ItemReaderAdapter와 ItemStream의 차이

지금까지 살펴본 다른 ItemReader들과 비교할 때 중요한 차이점이 있습니다.

`ItemReaderAdapter`는 ItemReader를 구현하지만 **ItemStream을 직접 구현하지 않습니다.**

앞서 살펴본 JdbcCursorItemReader와 JpaPagingItemReader는 ItemStream 기능을 제공합니다.

따라서 다음과 같은 메서드를 사용합니다.

```java
open(ExecutionContext executionContext);

update(ExecutionContext executionContext);

close();
```

이러한 메서드는 Reader의 초기화, 상태 저장, 리소스 종료를 담당합니다.

반면 ItemReaderAdapter는 기본적으로 다음 메서드를 제공합니다.

```java
read();
```

물론 상위 클래스에서 targetObject, targetMethod 설정과 메서드 호출 기능을 제공합니다.

하지만 자체적으로 현재 몇 번째 Item을 읽었는지 ExecutionContext에 저장하고 복원하는 기능은 제공하지 않습니다.

#### 비교

| 구분 | JdbcCursorItemReader | ItemReaderAdapter |
|---|---|---|
| ItemReader 구현 | 지원 | 지원 |
| ItemStream 구현 | 지원 | 직접 구현하지 않음 |
| open() | 지원 | 직접 제공하지 않음 |
| update() | 지원 | 직접 제공하지 않음 |
| close() | 지원 | 직접 제공하지 않음 |
| 재시작 위치 관리 | 지원 | 별도 구현 필요 |
| 데이터 조회 방식 | JDBC Cursor | 기존 메서드에 위임 |

이 차이는 실제 운영 환경에서 중요합니다.

---

### ItemReaderAdapter의 재시작 문제

이번 예제에서는 CustomService가 다음 상태를 가지고 있습니다.

```java
private int count = 0;
```

그리고 read()를 호출할 때마다 count가 증가합니다.

```java
count++;
```

문제는 이 count가 메모리에만 존재한다는 것입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Chunk 1

item0 ~ item9

COMMIT
```

첫 번째 Chunk가 정상적으로 완료되었습니다.

이후 두 번째 Chunk를 처리하는 과정에서 오류가 발생했다고 가정하겠습니다.

```text
Chunk 2

item10 ~ item19

ERROR
```

이때 Job이 실패했습니다.

Spring Batch의 JobRepository에는 첫 번째 Chunk의 실행 상태가 저장될 수 있습니다.

하지만 CustomService의 count는 ExecutionContext에 자동으로 저장되지 않습니다.

이후 Job을 재시작하면 StepScope에 따라 새로운 CustomService가 생성될 수 있습니다.

```text
Job 재시작
    │
    ▼
새로운 CustomService
    │
    ▼
count = 0
    │
    ▼
read() → item0
```

이 경우 이미 처리했던 item0부터 다시 반환할 수 있습니다.

따라서 중복 처리가 발생할 수 있습니다.

**StepScope는 객체의 생명주기를 분리하는 기능이지, Reader의 상태를 자동으로 저장하는 기능이 아닙니다.**

이러한 차이를 이해해야 합니다.

---

### 재시작 가능한 ItemReader를 구성하려면?

재시작이 중요한 작업이라면 다음과 같은 방법을 고려할 수 있습니다.

#### 방법 1. ItemStreamReader를 직접 구현

현재 읽기 위치를 ExecutionContext에 저장하고 복원해야 한다면 `ItemStreamReader`를 직접 구현할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```java
public class RestartableCustomerReader
        implements ItemStreamReader<Customer> {

    @Override
    public void open(ExecutionContext context) {
        // 이전 읽기 위치 복원
    }

    @Override
    public Customer read() {
        // 다음 Customer 반환
        return null;
    }

    @Override
    public void update(ExecutionContext context) {
        // 현재 읽기 위치 저장
    }

    @Override
    public void close() {
        // 리소스 정리
    }
}
```

이 코드는 구조를 설명하기 위한 예제입니다.

실제 구현에서는 CustomerService의 조회 로직과 현재 읽기 위치를 연결해야 합니다.

#### 방법 2. 처리 상태를 데이터베이스에 저장

기존 서비스가 데이터베이스에서 처리 대상을 조회하는 구조라면 별도의 처리 상태를 관리할 수 있습니다.

예를 들어 다음과 같은 컬럼을 사용할 수 있습니다.

```text
CUSTOMER

ID
NAME
STATUS
```

STATUS는 다음 상태를 가질 수 있습니다.

```text
READY

PROCESSING

DONE
```

이미 처리한 데이터는 DONE으로 관리하고, 다음 실행에서는 처리되지 않은 데이터를 조회하도록 구성할 수 있습니다.

다만 조회와 처리 상태 변경 사이에 동시성 문제가 발생하지 않도록 트랜잭션과 잠금 정책을 함께 설계해야 합니다.

#### 방법 3. 기존 서비스가 재시작 위치를 지원하도록 구성

기존 서비스가 다음과 같은 메서드를 지원한다고 가정하겠습니다.

```java
public Customer findNextCustomer(long lastProcessedId) {
    // 마지막 처리 ID 이후의 고객 조회
    return ...;
}
```

이 경우 마지막 처리 ID를 별도로 관리하고 재시작 시 해당 값을 복원하는 구조를 구성할 수 있습니다.

다만 ItemReaderAdapter의 setArguments()는 고정된 인자를 전달하는 기능이므로 매번 변경되는 lastProcessedId를 자동으로 관리하지 않습니다.

따라서 상태 관리가 복잡하다면 ItemReaderAdapter보다 전용 ItemStreamReader 구현체가 적합할 수 있습니다.

---

### ItemReaderAdapter의 스레드 안전성

ItemReaderAdapter 자체는 위임 대상 객체가 스레드 안전하다면 여러 스레드에서 사용할 수 있습니다.

하지만 위임 대상 서비스가 스레드 안전하지 않다면 ItemReaderAdapter를 사용해도 동시성 문제는 해결되지 않습니다.

이번 예제의 CustomService를 살펴보겠습니다.

```java
public class CustomService {

    private int count = 0;

    public String read() {

        return "item" + count++;
    }
}
```

count는 여러 스레드가 공유할 수 있는 상태입니다.

여러 스레드가 동시에 read()를 호출하면 count 증가 연산에 경쟁 조건이 발생할 수 있습니다.

```text
Thread 1
    │
    ▼
count 읽기
    │
    ▼
count 증가


Thread 2
    │
    ▼
count 읽기
    │
    ▼
count 증가
```

이때 두 스레드가 동일한 count 값을 읽을 가능성이 있습니다.

그 결과 중복된 Item이 반환되거나 일부 Item이 누락될 수 있습니다.

따라서 여러 스레드가 동일한 CustomService를 공유한다면 별도의 동기화 처리가 필요합니다.

예를 들어 다음과 같이 구현할 수 있습니다.

```java
public class CustomService {

    private int count = 0;

    private final int maxCount;

    public CustomService(int maxCount) {
        this.maxCount = maxCount;
    }

    public synchronized String read() {

        if (count >= maxCount) {
            return null;
        }

        return "item" + count++;
    }
}
```

이 코드는 read() 호출에 대한 동시 접근을 제한합니다.

하지만 동기화만으로 재시작 안정성이나 전체 Chunk 처리의 순서를 보장할 수는 없습니다.

멀티스레드 배치에서는 Reader뿐 아니라 Processor, Writer, 트랜잭션, 체크포인트 관리도 함께 고려해야 합니다.

---

### ItemReaderAdapter와 IteratorItemReader의 차이

기존 서비스가 데이터를 반환하는 방식에 따라 ItemReaderAdapter보다 다른 구현체가 더 적합할 수 있습니다.

예를 들어 기존 서비스가 다음과 같이 데이터를 반환한다고 가정하겠습니다.

```java
public List<String> findAllItems() {

    return List.of(
            "item0",
            "item1",
            "item2"
    );
}
```

이 메서드를 ItemReaderAdapter로 호출하면 어떻게 될까요?

```java
adapter.setTargetObject(service);

adapter.setTargetMethod("findAllItems");
```

이 경우 대상 메서드는 List를 반환합니다.

ItemReaderAdapter는 메서드의 반환값을 하나의 Item으로 취급합니다.

따라서 List에 포함된 문자열을 자동으로 하나씩 분리하여 반환하지 않습니다.

개념적으로 다음과 같습니다.

```text
read()
   │
   ▼
findAllItems()
   │
   ▼
List<String>
   │
   ▼
하나의 Item으로 반환
```

반면 `IteratorItemReader`는 Iterator 또는 Iterable에 포함된 데이터를 하나씩 반환하는 데 사용할 수 있습니다.

```java
IteratorItemReader<String> reader =
        new IteratorItemReader<>(
                List.of(
                        "item0",
                        "item1",
                        "item2"
                )
        );
```

이 경우 다음과 같이 동작합니다.

```text
read() → item0

read() → item1

read() → item2

read() → null
```

따라서 기존 서비스가 List나 Iterable 형태로 데이터를 제공한다면 IteratorItemReader를 고려할 수 있습니다.

다만 대량의 데이터를 한 번에 List로 가져오는 방식은 메모리 사용량이 증가할 수 있습니다.

따라서 대용량 데이터를 처리할 때는 IteratorItemReader의 사용 여부뿐 아니라 기존 서비스가 데이터를 어떤 방식으로 생성하는지도 함께 확인해야 합니다.

---

### ItemReaderAdapter와 직접 ItemReader 구현 비교

두 방식은 각각 장단점이 있습니다.

| 구분 | ItemReaderAdapter | 직접 ItemReader 구현 |
|---|---|---|
| 기존 메서드 재사용 | 간편함 | 직접 호출 코드 작성 |
| 초기 구현 코드 | 적음 | 상대적으로 많음 |
| 메서드 연결 | 문자열 기반 | Java 코드 기반 |
| 컴파일 시 메서드 검증 | 제한적 | 가능 |
| 종료 조건 | 기존 서비스가 제공 | 직접 구현 |
| 상태 관리 | 기본 제공하지 않음 | 직접 구현 가능 |
| ItemStream 지원 | 직접 구현하지 않음 | 구현 가능 |
| 리소스 관리 | 기존 서비스에 의존 | 직접 설계 가능 |
| 복잡한 조회 로직 | 기존 서비스에 의존 | 세밀하게 제어 가능 |

ItemReaderAdapter는 기존 메서드를 단순하게 연결할 때 유용합니다.

반면 읽기 위치 저장, 재시작, 리소스 관리, 복잡한 조회 상태가 중요하다면 직접 ItemReader를 구현하는 것이 더 적합할 수 있습니다.

---

### 실무에서의 활용

ItemReaderAdapter는 단순한 API를 제공하지만 운영 환경에서는 몇 가지 사항을 반드시 고려해야 합니다.

#### 1. 기존 Service의 반환 규칙 확인

ItemReaderAdapter는 대상 메서드가 반환한 값을 그대로 Item으로 사용합니다.

따라서 대상 메서드가 하나의 Item을 반환하는 구조인지 확인해야 합니다.

예를 들어 다음 메서드는 ItemReaderAdapter와 연결하기 적합합니다.

```java
public Customer readNextCustomer() {
    // 다음 고객 하나 반환
    return ...;
}
```

반면 다음 메서드는 List 전체를 반환합니다.

```java
public List<Customer> findAllCustomers() {
    return ...;
}
```

이 경우 List 자체가 하나의 Item으로 반환될 수 있으므로 의도한 처리 방식인지 확인해야 합니다.

#### 2. 반드시 종료 조건을 구현

대상 메서드는 더 이상 읽을 데이터가 없을 때 null을 반환해야 합니다.

예를 들어 다음 코드에는 문제가 있습니다.

```java
public String read() {
    return UUID.randomUUID().toString();
}
```

이 메서드는 호출될 때마다 새로운 값을 반환합니다.

따라서 ItemReaderAdapter를 통해 사용하면 종료 조건이 존재하지 않습니다.

이러한 구조에서는 Job이 계속 실행될 수 있습니다.

반드시 명확한 종료 조건을 정의해야 합니다.

#### 3. null은 유효한 데이터로 사용할 수 없다

Spring Batch에서 ItemReader의 null 반환은 입력 종료를 의미합니다.

따라서 기존 서비스가 유효한 데이터가 없다는 의미로 중간에 null을 반환한다면 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 데이터를 처리한다고 가정하겠습니다.

```text
item0

item1

null

item3

item4
```

세 번째 read()에서 null이 반환되면 Spring Batch는 입력이 종료되었다고 판단합니다.

따라서 이후의 item3과 item4는 읽지 않을 수 있습니다.

이러한 경우에는 유효한 데이터와 입력 종료를 구분할 수 있도록 서비스의 반환 규칙을 재설계해야 합니다.

#### 4. 기존 Service에 상태가 있다면 Scope를 고려

기존 서비스가 현재 읽기 위치를 필드로 관리한다면 여러 Job 실행 사이에 상태가 공유될 수 있습니다.

```java
private int currentIndex = 0;
```

이러한 경우 StepScope를 이용하여 실행마다 별도의 서비스 객체를 사용하는 방법을 고려할 수 있습니다.

하지만 Scope 설정만으로 재시작 상태 저장까지 해결되는 것은 아닙니다.

#### 5. 기존 Service의 트랜잭션 범위를 확인

ItemReaderAdapter는 기존 서비스의 메서드를 호출합니다.

따라서 대상 메서드에 `@Transactional`이 적용되어 있다면 Spring의 트랜잭션 정책에 따라 실행될 수 있습니다.

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
@Transactional(readOnly = true)
public Customer readNextCustomer() {
    return ...;
}
```

이 메서드를 호출할 때는 기존 트랜잭션 참여 여부와 propagation 설정 등을 고려해야 합니다.

특히 ItemReaderAdapter를 사용한다고 해서 기존 Service의 트랜잭션 정책이 자동으로 변경되는 것은 아닙니다.

#### 6. Reader에서 외부 시스템의 상태를 변경하지 않도록 주의

일반적으로 ItemReader는 데이터를 읽는 역할을 담당합니다.

하지만 기존 서비스에는 조회와 상태 변경이 함께 구현되어 있을 수 있습니다.

예를 들어 다음과 같은 메서드입니다.

```java
public Customer readAndMarkProcessed() {
    // 데이터를 조회하고 처리 상태까지 변경
    return ...;
}
```

이 메서드를 Reader에서 호출하면 Writer가 실행되기 전에 외부 시스템의 상태가 변경될 수 있습니다.

이후 Writer에서 오류가 발생하면 읽기 단계에서 수행한 상태 변경과 Chunk 트랜잭션의 결과가 일치하지 않을 수 있습니다.

따라서 가능하다면 Reader는 조회 역할에 집중하고, 실제 처리 상태 변경은 Processor나 Writer 또는 별도의 트랜잭션 처리 단계에서 수행하도록 설계하는 것이 좋습니다.

#### 7. Reflection 기반 메서드 호출의 특성 이해

ItemReaderAdapter는 메서드 이름을 문자열로 지정합니다.

```java
adapter.setTargetMethod("read");
```

따라서 메서드 이름을 변경하더라도 문자열 설정이 자동으로 수정되지 않을 수 있습니다.

또한 대상 객체의 메서드가 적합하지 않은 인자를 요구하거나 접근할 수 없는 메서드라면 호출 과정에서 오류가 발생할 수 있습니다.

따라서 ItemReaderAdapter를 사용하는 경우에는 실제 대상 메서드가 올바르게 호출되는지 테스트하는 것이 중요합니다.

#### 8. 예외 발생 시 Spring Batch의 실패 처리 정책 고려

위임 대상 서비스에서 예외가 발생하면 ItemReaderAdapter의 read() 호출도 실패할 수 있습니다.

예를 들어 다음과 같습니다.

```java
public String read() {

    throw new IllegalStateException(
            "데이터 조회 오류"
    );
}
```

이 경우 대상 메서드의 예외는 Adapter의 메서드 호출 경로를 통해 전달됩니다.

Spring Batch는 Reader에서 예외가 발생한 것으로 처리합니다.

Fault Tolerant Step으로 구성했다면 예외 유형에 따라 Retry나 Skip 정책을 적용할 수 있습니다.

다만 기존 서비스가 외부 API를 호출하거나 상태를 변경한다면 재시도 시 중복 요청이 발생할 수 있으므로 멱등성도 함께 고려해야 합니다.

#### 9. 기존 DAO가 페이지 단위로 데이터를 제공한다면 별도 Reader 고려

기존 DAO가 다음과 같은 메서드를 제공한다고 가정하겠습니다.

```java
public List<Customer> findCustomers(
        int offset,
        int limit
) {
    return ...;
}
```

이 경우 단순히 ItemReaderAdapter에 연결하는 것만으로 자동 페이징이 구현되지는 않습니다.

ItemReaderAdapter는 지정된 메서드를 호출하고 반환값을 하나의 Item으로 취급합니다.

페이지 번호 증가, 읽기 위치 저장, 현재 페이지의 Item 소비 등의 처리는 별도로 구현해야 합니다.

따라서 이런 경우에는 JdbcPagingItemReader, JpaPagingItemReader 또는 직접 구현한 ItemStreamReader가 더 적합할 수 있습니다.

#### 10. 여러 Step이 동일한 Service를 공유하는 경우 주의

기존 서비스가 Singleton으로 등록되어 있고 읽기 위치와 같은 상태를 관리한다면 여러 Step이 동일한 상태를 공유할 수 있습니다.

이 경우 서로 다른 Job이 동일한 데이터를 중복해서 읽거나 일부 데이터를 건너뛸 가능성이 있습니다.

따라서 상태를 가진 서비스는 실행 범위에 따라 분리하는 것이 좋습니다.

특히 동시에 여러 Job을 실행하는 환경에서는 이러한 문제를 사전에 검증해야 합니다.

#### 11. 기존 서비스의 데이터 조회 방식까지 검토

ItemReaderAdapter는 기존 서비스를 재사용할 수 있도록 연결하지만, 기존 서비스의 성능 문제를 해결해 주지는 않습니다.

예를 들어 기존 서비스가 read()를 호출할 때마다 전체 테이블을 조회한다면 ItemReaderAdapter를 사용하더라도 비효율적인 SQL이 반복 실행됩니다.

따라서 다음 사항을 함께 확인해야 합니다.

- read() 호출마다 SQL이 실행되는가?
- 동일한 데이터를 중복 조회하는가?
- 조회 결과를 메모리에 계속 누적하는가?
- 인덱스를 효율적으로 사용하는가?
- 외부 API 호출이 포함되어 있는가?
- 서비스의 내부 상태가 안전하게 관리되는가?

기존 메서드를 재사용하는 것과 해당 메서드가 대용량 배치에 적합한 것은 서로 다른 문제입니다.

#### 12. ItemReaderAdapter를 사용할지 직접 구현할지 판단

ItemReaderAdapter는 다음과 같은 상황에서 특히 유용합니다.

- 기존 Service나 DAO를 변경하기 어려운 경우
- 대상 메서드가 Item 하나를 반환하는 경우
- 종료 조건이 명확한 경우
- 별도의 복잡한 상태 관리가 필요하지 않은 경우
- 기존 코드 재사용이 중요한 경우

반면 다음과 같은 상황에서는 직접 ItemReader를 구현하는 방법이 더 적합할 수 있습니다.

- 읽기 위치를 ExecutionContext에 저장해야 하는 경우
- 재시작 시 정확한 위치 복원이 필요한 경우
- 데이터베이스 Cursor나 Paging을 직접 관리해야 하는 경우
- 외부 API의 페이지 토큰을 관리해야 하는 경우
- Reader의 리소스를 open(), close()에서 관리해야 하는 경우
- 복잡한 동시성 제어가 필요한 경우

따라서 ItemReaderAdapter를 모든 커스텀 Reader의 대체제로 이해하기보다는 기존 메서드를 재사용하기 위한 간단한 연결 도구로 이해하는 것이 좋습니다.

---

### ItemReaderAdapter와 다른 Adapter 구현체 비교

Spring Batch는 ItemReaderAdapter 외에도 기존 서비스의 메서드를 재사용할 수 있는 구현체를 제공합니다.

| 구현체 | 역할 | 메서드 호출 |
|---|---|---|
| ItemReaderAdapter | 데이터 읽기 | 대상 메서드 호출 후 Item 반환 |
| ItemProcessorAdapter | 데이터 처리 | Item을 전달하여 결과 반환 |
| ItemWriterAdapter | 데이터 쓰기 | Item을 전달하여 대상 메서드 실행 |
| MethodInvokingTaskletAdapter | Tasklet 실행 | 지정한 메서드 실행 |

예를 들어 기존 서비스가 다음과 같은 메서드를 가지고 있다고 가정하겠습니다.

```java
public class CustomerService {

    public Customer readNext() {
        return ...;
    }

    public Customer convert(Customer customer) {
        return ...;
    }

    public void save(Customer customer) {
        // 저장
    }
}
```

각 메서드를 다음과 같이 연결할 수 있습니다.

```text
ItemReaderAdapter
        │
        ▼
CustomerService.readNext()
        │
        ▼
Customer
        │
        ▼
ItemProcessorAdapter
        │
        ▼
CustomerService.convert()
        │
        ▼
Customer
        │
        ▼
ItemWriterAdapter
        │
        ▼
CustomerService.save()
```

이처럼 Adapter 계열의 구현체를 활용하면 기존 Service의 메서드를 Spring Batch의 Reader, Processor, Writer에 연결할 수 있습니다.

다만 각 Adapter는 서로 다른 인터페이스 계약을 따르므로 대상 메서드의 인자와 반환 규칙을 맞춰야 합니다.

---

### 전체 구조

지금까지 살펴본 ItemReaderAdapter의 전체 동작 과정을 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Batch Job"] --> B["Step"]

    B --> C["Chunk 처리 시작"]

    C --> D["ItemReaderAdapter.read()"]

    D --> E["AbstractMethodInvokingDelegator"]

    E --> F["invokeDelegateMethod()"]

    F --> G["MethodInvoker"]

    G --> H["targetObject"]

    G --> I["targetMethod"]

    H --> J["CustomService"]
    I --> K["read()"]

    J --> L["Reflection 기반 메서드 호출"]
    K --> L

    L --> M{"반환값 확인"}

    M -->|"Item"| N["Input Chunk"]

    N --> O{"Chunk Size 충족?"}

    O -->|"아니요"| D

    O -->|"예"| P["ItemProcessor"]

    P --> Q["ItemWriter"]

    Q --> R["Chunk Commit"]

    R --> D

    M -->|"null"| S["남은 Item 처리"]

    S --> T["Step 종료"]
```

각 구성 요소의 역할은 다음과 같습니다.

| 구성 요소 | 역할 |
|---|---|
| ItemReaderAdapter | ItemReader 인터페이스 제공 |
| AbstractMethodInvokingDelegator | 동적 메서드 호출 기능 제공 |
| MethodInvoker | 실제 메서드 호출 수행 |
| targetObject | 호출할 대상 객체 |
| targetMethod | 호출할 메서드 |
| CustomService | 실제 데이터 생성 및 조회 |
| ItemReader.read() | Item 하나 반환 |
| null | 입력 종료 신호 |
| Chunk | Item 처리 단위 |
| ItemProcessor | 비즈니스 로직 처리 |
| ItemWriter | 최종 데이터 처리 |

이 구조에서 핵심은 Spring Batch가 기존 Service를 직접 알 필요가 없다는 점입니다.

Spring Batch는 ItemReaderAdapter를 ItemReader로 사용합니다.

ItemReaderAdapter는 targetObject와 targetMethod를 이용하여 기존 Service의 메서드를 호출합니다.

그 결과를 하나의 Item으로 반환하고 Chunk 처리 과정에 전달합니다.

---

### 정리

Spring Batch의 `ItemReaderAdapter`는 이미 존재하는 Service나 DAO의 메서드를 ItemReader로 재사용하기 위한 구현체입니다.

기존 Service가 Spring Batch의 ItemReader 인터페이스를 직접 구현하지 않아도 됩니다.

대신 ItemReaderAdapter의 targetObject와 targetMethod를 설정하여 기존 메서드를 연결할 수 있습니다.

ItemReaderAdapter는 내부적으로 AbstractMethodInvokingDelegator를 상속합니다.

AbstractMethodInvokingDelegator는 Spring의 MethodInvoker를 활용하여 설정된 객체의 메서드를 동적으로 호출합니다.

이 과정에서 Reflection 기반의 메서드 호출 기능이 사용됩니다.

Spring Batch의 Chunk 처리 엔진이 ItemReaderAdapter의 read()를 호출하면, ItemReaderAdapter는 invokeDelegateMethod()를 실행합니다.

이후 targetObject에 설정한 객체의 targetMethod를 호출하여 반환값을 가져옵니다.

반환된 데이터는 하나의 Item으로 처리됩니다.

이 과정이 Chunk Size만큼 반복되면 ItemProcessor와 ItemWriter가 실행됩니다.

ItemReaderAdapter에서 가장 중요한 것은 대상 메서드의 반환 규칙입니다.

기존 Service는 데이터를 하나씩 반환해야 하며, 더 이상 읽을 데이터가 없을 때 반드시 null을 반환해야 합니다.

만약 종료 조건이 없다면 Job이 계속해서 Item을 읽는 문제가 발생할 수 있습니다.

또한 ItemReaderAdapter는 ItemStream을 직접 구현하지 않습니다.

따라서 ExecutionContext를 이용한 읽기 위치 저장과 복원 기능을 자동으로 제공하지 않습니다.

기존 Service가 내부 상태를 가지고 있다면 StepScope를 이용하여 실행 범위를 분리할 수 있지만, 이것만으로 재시작 안정성이 확보되는 것은 아닙니다.

멀티스레드 환경에서는 위임 대상 서비스의 스레드 안전성도 확인해야 합니다.

ItemReaderAdapter가 Thread-Safe한 방식으로 호출되더라도 실제 데이터를 생성하는 서비스가 공유 상태를 안전하게 관리하지 못한다면 중복이나 누락이 발생할 수 있습니다.

따라서 실무에서는 단순히 기존 Service를 연결하는 것뿐 아니라 **종료 조건, 상태 관리, 재시작, 동시성, 트랜잭션, 기존 메서드의 실제 데이터 조회 방식까지 함께 고려해야 합니다.**

ItemReaderAdapter는 기존 코드의 변경을 최소화하면서 Spring Batch의 Chunk 처리 구조에 연결할 수 있다는 장점을 가지고 있습니다.

특히 이미 운영 중인 시스템에 Spring Batch를 단계적으로 도입해야 하는 경우 유용하게 활용할 수 있습니다.

#### 한 줄 요약

**ItemReaderAdapter는 기존 Service나 DAO의 메서드를 targetObject와 targetMethod로 지정하고, Reflection 기반으로 해당 메서드를 호출하여 하나의 Item을 반환하는 Spring Batch의 Adapter 구현체로, 기존 코드 재사용에 유용하지만 종료 조건, 상태 관리, 재시작과 동시성은 별도로 고려해야 합니다.**
