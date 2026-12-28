---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 루디의 JVM과 컴파일러 - 자바는 어떻게 실행될까?
date: '2026-12-28 00:00:00 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 루디의 JVM과 컴파일러 - 자바는 어떻게 실행될까?
[https://youtu.be/HGCSxKkwSjM?si=RggC5S-oMcF8HR4e](https://youtu.be/HGCSxKkwSjM?si=RggC5S-oMcF8HR4e)

# 루디의 JVM과 컴파일러 - 자바는 어떻게 실행될까?
* toc
{:toc}

---


### JVM과 컴파일러 완벽 이해 - Java 실행 과정, 클래스 로더, Runtime Data Area, 인터프리터와 JIT 최적화

Java로 백엔드 애플리케이션을 개발할 때는 일반적으로 다음과 같은 과정을 거칩니다.

Java 코드를 작성하고, Gradle이나 Maven으로 빌드한 뒤, 생성된 JAR 파일을 실행합니다.

```bash
java -jar app.jar
```

Spring Boot 프로젝트에서도 익숙한 명령어입니다.

그런데 이 명령어를 실행하면 내부적으로 어떤 일이 발생할까요?

우리가 작성한 Java 코드를 CPU가 직접 이해하는 것일까요?

아니면 Java 코드를 실행하기 위해 별도의 번역 과정이 필요한 것일까요?

다음과 같은 간단한 코드가 있다고 가정하겠습니다.

```java
public class Calculator {

    public int add(int a, int b) {
        return a + b;
    }
}
```

개발자가 보기에는 단순한 덧셈 코드입니다.

하지만 CPU는 `public`, `class`, `return`과 같은 Java 문법을 직접 이해하지 못합니다.

CPU는 자신의 명령어 집합에 맞는 기계어를 실행합니다.

따라서 Java 코드가 실제로 실행되려면 중간에 여러 과정이 필요합니다.

대표적인 흐름은 다음과 같습니다.

```text
Java Source Code
        |
        v
Java Compiler (javac)
        |
        v
Java Bytecode (.class)
        |
        v
JVM
        |
        +-- Class Loader
        |
        +-- Runtime Data Area
        |
        +-- Execution Engine
                |
                +-- Interpreter
                |
                +-- JIT Compiler
                        |
                        v
                    Machine Code
                        |
                        v
                       CPU
```

이 과정에서 중요한 역할을 수행하는 소프트웨어가 **JVM(Java Virtual Machine)**입니다.

JVM은 단순히 Java 코드를 실행하는 프로그램이 아닙니다.

클래스를 로딩하고, 메모리를 관리하고, 바이트코드를 실행하며, 프로그램이 반복적으로 수행하는 작업을 최적화합니다.

또한 Garbage Collector를 통해 더 이상 도달할 수 없는 객체가 차지하는 메모리를 회수합니다.

이러한 내부 동작을 이해하면 Java 애플리케이션의 성능 문제를 더 정확하게 분석할 수 있습니다.

예를 들어 다음과 같은 상황에서 도움이 됩니다.

- Spring Boot 애플리케이션의 시작 시간이 긴 경우
- 애플리케이션 실행 직후와 일정 시간이 지난 뒤의 성능이 다른 경우
- 같은 Java 코드인데 실행 환경에 따라 성능 차이가 발생하는 경우
- CPU 사용률이 높은데 원인을 파악하기 어려운 경우
- Heap 메모리는 충분하지만 프로세스 메모리 사용량이 증가하는 경우
- 특정 메서드가 예상보다 느리게 실행되는 경우

이번 글에서는 Java 코드가 실행되는 전체 과정을 살펴보고, JVM의 구성 요소와 JIT 컴파일러의 최적화 원리를 실제 코드로 확인하겠습니다.

---

### 개념

#### JVM(Java Virtual Machine)이란?

JVM은 Java 바이트코드를 실행하기 위한 가상 머신입니다.

Java 프로그램을 실행하는 데 필요한 실행 환경을 제공하고, 바이트코드의 실행과 메모리 관리 등을 담당합니다.

여기서 중요한 것은 JVM이 추상적인 명세이면서 동시에 실제 구현체를 가진다는 점입니다.

Java Virtual Machine Specification은 JVM이 어떤 바이트코드 명령을 지원하고 어떤 실행 환경을 제공해야 하는지 정의합니다.

반면 실제 JVM 구현체는 이 명세를 바탕으로 프로그램을 실행하는 소프트웨어입니다.

대표적인 JVM 구현체로는 HotSpot이 있습니다.

HotSpot은 OpenJDK에서 널리 사용하는 JVM 구현체입니다.

JVM의 명세와 실제 구현은 구분해야 합니다.

| 구분 | 의미 |
|---|---|
| JVM Specification | JVM이 만족해야 하는 동작과 구조를 정의한 명세 |
| JVM Implementation | JVM 명세를 구현한 실제 소프트웨어 |
| HotSpot | 널리 사용되는 JVM 구현체 |
| Interpreter | 바이트코드를 실행하는 구성요소 |
| JIT Compiler | 실행 중 바이트코드를 기계어로 컴파일하는 구성요소 |
| Garbage Collector | 더 이상 도달할 수 없는 객체의 메모리를 회수하는 구성요소 |

JVM 명세는 모든 구현체가 동일한 메모리 배치나 Garbage Collector를 사용하도록 강제하지 않습니다.

따라서 **JVM의 표준적인 개념과 HotSpot의 구체적인 구현을 구분하는 것이 중요합니다.**

---

### Java, JVM, JRE, JDK의 차이

Java를 처음 공부할 때 가장 헷갈리기 쉬운 개념입니다.

Java 프로그램을 개발하고 실행하기 위해서는 서로 다른 역할을 가진 구성요소가 필요합니다.

#### JDK(Java Development Kit)

JDK는 Java 프로그램을 개발하기 위한 도구 모음입니다.

대표적으로 다음 도구를 포함합니다.

| 도구 | 역할 |
|---|---|
| `javac` | Java 소스 코드를 바이트코드로 컴파일 |
| `java` | Java 애플리케이션 실행 |
| `javap` | 클래스 파일의 바이트코드 분석 |
| `jcmd` | 실행 중인 JVM에 진단 명령 전달 |
| `jstack` | 스레드 상태 분석 |
| `jfr` | Java Flight Recorder 기록 분석 |
| `jar` | JAR 파일 생성 및 관리 |

여기서 `javac`는 Java 컴파일러입니다.

Java 소스 코드를 JVM이 실행할 수 있는 바이트코드로 변환합니다.

#### JRE(Java Runtime Environment)

JRE는 Java 애플리케이션의 실행에 필요한 런타임 환경을 의미합니다.

전통적으로 JVM과 Java 표준 라이브러리 등을 포함하는 구성으로 설명합니다.

다만 현대 JDK 배포에서는 과거처럼 JDK와 별도의 JRE를 항상 제공하는 것은 아닙니다.

필요한 Java 모듈을 포함하는 사용자 정의 런타임 이미지를 `jlink`로 생성할 수도 있습니다.

#### JVM(Java Virtual Machine)

JVM은 바이트코드를 실제로 실행하는 역할을 담당합니다.

세 가지 개념의 관계를 정리하면 다음과 같습니다.

```text
JDK
 |
 |-- 개발 도구
 |     |
 |     |-- javac
 |     |-- javap
 |     |-- jar
 |     |-- jcmd
 |     └-- jfr
 |
 └-- Java 실행 환경
       |
       |-- JVM
       |
       └-- Java Runtime Libraries
```

즉, Java 소스 코드를 컴파일하는 `javac`와 바이트코드를 실행하는 JVM은 서로 다른 역할을 수행합니다.

이 차이를 이해하면 Java의 컴파일 과정도 더 쉽게 이해할 수 있습니다.

---

### 왜 사용하는가?

### Java와 C++의 차이

JVM의 필요성을 이해하기 위해 Java와 C++의 실행 방식을 비교해 보겠습니다.

두 언어는 모두 객체지향 프로그래밍을 지원합니다.

하지만 일반적인 컴파일 및 실행 구조에는 차이가 있습니다.

#### C++의 실행 과정

일반적인 C++ 프로그램은 소스 코드를 대상 플랫폼에 맞는 기계어로 컴파일합니다.

```text
C++ Source Code
        |
        v
C++ Compiler
        |
        v
Native Executable
        |
        v
Operating System
        |
        v
CPU
```

예를 들어 Windows x86-64 환경을 대상으로 생성한 실행 파일은 일반적으로 Linux ARM64 환경에서 그대로 실행할 수 없습니다.

운영체제의 실행 파일 형식과 CPU 아키텍처 등이 다르기 때문입니다.

따라서 대상 환경에 맞는 컴파일이나 별도의 호환 계층이 필요할 수 있습니다.

#### Java의 실행 과정

Java는 소스 코드를 곧바로 특정 CPU용 기계어로 컴파일하지 않습니다.

일반적으로 다음과 같은 과정을 거칩니다.

```text
Java Source Code
        |
        v
javac
        |
        v
Java Bytecode
        |
        +---------------------+
        |                     |
        v                     v
   Windows JVM            Linux JVM
        |                     |
        v                     v
   Machine Code            Machine Code
        |                     |
        v                     v
    Windows CPU             Linux CPU
```

Java 컴파일러는 플랫폼에 독립적인 바이트코드를 생성합니다.

각 플랫폼에 설치된 JVM은 해당 바이트코드를 실행합니다.

이 구조 덕분에 Java는 소스 코드를 플랫폼별로 다시 컴파일하지 않고도 여러 환경에서 실행할 수 있습니다.

이를 흔히 다음과 같이 표현합니다.

**Write Once, Run Anywhere**

한 번 작성한 프로그램을 여러 플랫폼에서 실행할 수 있다는 의미입니다.

다만 완전히 아무런 제약이 없다는 뜻은 아닙니다.

예를 들어 다음 조건에 영향을 받을 수 있습니다.

- 실행 환경에 호환되는 Java 런타임이 존재해야 합니다.
- 클래스 파일의 Java 버전을 실행 환경이 지원해야 합니다.
- 네이티브 라이브러리는 운영체제와 CPU 아키텍처에 종속될 수 있습니다.
- 파일 시스템 경로나 문자 인코딩 등 플랫폼별 차이가 존재할 수 있습니다.

따라서 Java는 플랫폼 독립적인 실행 구조를 제공하지만, 모든 프로그램이 아무런 수정 없이 모든 환경에서 실행된다고 보장하지는 않습니다.

---

### C++은 메모리를 직접 관리하고 Java는 JVM이 관리할까?

Java와 C++을 비교할 때 자주 등장하는 설명입니다.

C++에서는 개발자가 메모리 관리에 더 직접적으로 관여할 수 있습니다.

예를 들어 다음과 같이 객체를 생성할 수 있습니다.

```cpp
class User {
public:
    int age;
};

int main() {
    User* user = new User();

    user->age = 20;

    delete user;

    return 0;
}
```

동적으로 생성한 객체의 메모리를 적절히 해제해야 합니다.

하지만 현대 C++에서 모든 객체를 반드시 `new`와 `delete`로 직접 관리해야 하는 것은 아닙니다.

C++은 RAII, 자동 저장 기간, 스마트 포인터 등을 이용하여 자원 관리를 자동화할 수 있습니다.

예를 들어 다음과 같습니다.

```cpp
#include <memory>

int main() {
    auto user = std::make_unique<User>();

    user->age = 20;

    return 0;
}
```

`std::unique_ptr`는 객체의 소유권을 관리하고 적절한 시점에 자원을 해제합니다.

반면 Java에서는 일반적인 객체 메모리를 명시적으로 해제하지 않습니다.

```java
public class User {

    private int age;

    public User(int age) {
        this.age = age;
    }
}
```

```java
User user = new User(20);
```

이 객체가 더 이상 도달할 수 없는 상태가 되면 Garbage Collector가 메모리를 회수할 수 있습니다.

하지만 Java에서도 모든 자원이 자동으로 정리되는 것은 아닙니다.

예를 들어 다음 자원은 별도의 정리 과정이 필요할 수 있습니다.

- 데이터베이스 연결
- 파일 핸들
- 네트워크 소켓
- 외부 시스템 세션

이러한 자원에는 `try-with-resources` 등을 사용할 수 있습니다.

```java
try (Connection connection = dataSource.getConnection()) {

    // 데이터베이스 작업 수행
}
```

따라서 정확한 차이는 다음과 같습니다.

| 비교 항목 | Java | C++ |
|---|---|---|
| 일반적인 객체 메모리 관리 | Garbage Collector | RAII, 수동 관리 등 다양한 방식 |
| 객체 생명주기 제어 | JVM과 GC의 관리에 영향받음 | 개발자가 더 직접적으로 제어 가능 |
| 실행 방식 | 바이트코드와 JVM 중심 | 일반적으로 네이티브 실행 파일 중심 |
| 런타임 최적화 | JIT 컴파일 등 활용 | 컴파일 시점 최적화 중심 |
| 플랫폼 의존성 | 바이트코드의 이식성 제공 | 대상 플랫폼별 빌드가 일반적 |
| 성능 특성 | JIT, GC, 런타임 상태에 영향 | 컴파일 옵션, 메모리 관리 등에 영향 |

한쪽이 모든 상황에서 더 빠르거나 더 좋다고 단정할 수는 없습니다.

Java는 런타임에서 실제 실행 패턴을 관찰하여 최적화할 수 있다는 장점이 있습니다.

반면 JIT 컴파일과 Garbage Collection에 따른 비용도 존재합니다.

**JVM의 동작을 이해해야 하는 이유는 Java가 무조건 느리기 때문이 아니라, Java의 성능이 런타임의 동작과 밀접하게 연결되어 있기 때문입니다.**

---

### 주요 특징

### Java 소스 코드가 실행되는 전체 과정

Java 프로그램이 실행되는 과정을 크게 구분하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Java Source Code (.java)"]

    B["javac Compiler"]

    C["Java Bytecode (.class)"]

    D["Class Loading"]

    E["Linking"]

    F["Initialization"]

    G["Execution Engine"]

    H["Interpreter"]

    I["JIT Compiler"]

    J["Native Machine Code"]

    K["CPU"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G

    G --> H
    G --> I

    I --> J
    J --> K

    H --> K
```

여기서 인터프리터 경로는 바이트코드를 해석하며 실행하는 것을 의미합니다.

JIT 경로는 바이트코드를 네이티브 기계어로 컴파일한 뒤 CPU가 실행하도록 하는 것을 의미합니다.

각 과정을 자세히 살펴보겠습니다.

---

### 1. Java 소스 코드 작성

다음 코드를 작성했다고 가정하겠습니다.

#### ExecutionDemo.java

```java
public class ExecutionDemo {

    public static int add(int a, int b) {
        return a + b;
    }

    public static void main(String[] args) {

        int result = add(3, 4);

        System.out.println(result);
    }
}
```

개발자가 이해하기에는 어렵지 않은 코드입니다.

`add()` 메서드에서 두 정수를 더하고 결과를 출력합니다.

하지만 JVM이 이 소스 코드를 그대로 실행하는 것은 아닙니다.

먼저 컴파일러가 Java 코드를 바이트코드로 변환해야 합니다.

---

### 2. javac를 이용한 컴파일

다음 명령어를 실행합니다.

```bash
javac -encoding UTF-8 ExecutionDemo.java
```

이 명령어의 의미는 다음과 같습니다.

| 명령 | 의미 |
|---|---|
| `javac` | Java 컴파일러 실행 |
| `-encoding UTF-8` | 소스 파일의 문자 인코딩 지정 |
| `ExecutionDemo.java` | 컴파일할 Java 소스 파일 |

컴파일이 성공하면 다음 파일이 생성됩니다.

```text
ExecutionDemo.java

ExecutionDemo.class
```

`.java` 파일은 Java 소스 코드입니다.

`.class` 파일은 JVM이 실행할 수 있는 클래스 파일입니다.

여기에는 Java 바이트코드와 클래스에 관한 다양한 메타데이터가 포함됩니다.

예를 들어 다음 정보가 들어 있습니다.

- 클래스 이름
- 부모 클래스 정보
- 필드 정보
- 메서드 정보
- 상수 풀
- 바이트코드 명령어
- 접근 제어 정보

중요한 점은 `.class` 파일이 단순한 텍스트 파일이 아니라 바이너리 형식이라는 것입니다.

16진수 형태로 확인할 수도 있지만, 실제로는 JVM 명세에서 정의한 클래스 파일 구조를 따릅니다.

---

### 3. Java Bytecode란?

Java Bytecode는 JVM이 이해하고 실행하도록 정의된 명령어 집합입니다.

CPU가 직접 실행하는 기계어와는 다른 개념입니다.

예를 들어 Java에서는 다음과 같이 작성합니다.

```java
public static int add(int a, int b) {
    return a + b;
}
```

이 메서드를 컴파일하면 다음과 같은 바이트코드 명령으로 표현됩니다.

```text
iload_0

iload_1

iadd

ireturn
```

각 명령어의 의미는 다음과 같습니다.

| 명령어 | 의미 |
|---|---|
| `iload_0` | 첫 번째 지역 변수의 정수값을 스택에 적재 |
| `iload_1` | 두 번째 지역 변수의 정수값을 스택에 적재 |
| `iadd` | 스택에서 두 정수를 꺼내 더한 뒤 결과를 적재 |
| `ireturn` | 정수 결과를 호출한 메서드에 반환 |

Java 바이트코드는 스택 기반의 명령어 구조를 사용합니다.

따라서 CPU 명령어를 이해하기 전에 JVM의 Operand Stack을 이해하면 실행 과정을 더 쉽게 파악할 수 있습니다.

---

### 4. javap로 바이트코드 직접 확인하기

컴파일된 클래스 파일은 `javap` 명령어로 분석할 수 있습니다.

다음 명령어를 실행합니다.

```bash
javap -c -p ExecutionDemo
```

옵션의 의미는 다음과 같습니다.

| 옵션 | 의미 |
|---|---|
| `-c` | 메서드의 바이트코드 명령어 출력 |
| `-p` | private 멤버를 포함한 모든 멤버 정보 출력 |

앞서 작성한 코드를 실제 OpenJDK 21 환경에서 컴파일하고 확인하면 다음과 같은 결과가 나옵니다.

```text
public static int add(int, int);
  Code:
     0: iload_0
     1: iload_1
     2: iadd
     3: ireturn
```

이제 각 명령어가 어떻게 실행되는지 살펴보겠습니다.

#### 첫 번째 - iload_0

```text
iload_0
```

첫 번째 매개변수 `a`의 값을 Operand Stack에 적재합니다.

현재 `a`는 3입니다.

```text
Operand Stack

┌────────┐
│   3    │
└────────┘
```

#### 두 번째 - iload_1

```text
iload_1
```

두 번째 매개변수 `b`의 값을 스택에 적재합니다.

```text
Operand Stack

┌────────┐
│   4    │
├────────┤
│   3    │
└────────┘
```

#### 세 번째 - iadd

```text
iadd
```

스택에서 두 값을 꺼내 더합니다.

```text
3 + 4 = 7
```

그리고 결과를 다시 스택에 적재합니다.

```text
Operand Stack

┌────────┐
│   7    │
└────────┘
```

#### 네 번째 - ireturn

```text
ireturn
```

스택에 저장된 정수 결과를 호출한 메서드로 반환합니다.

이것이 간단한 Java 바이트코드가 실행되는 방식입니다.

물론 실제 CPU 수준의 실행 과정은 JVM 구현과 최적화 상태에 따라 더 복잡할 수 있습니다.

---

### Java 바이트코드의 버전은 어떻게 확인할까?

클래스 파일에는 어떤 Java 버전을 대상으로 생성되었는지 나타내는 정보가 포함됩니다.

다음 명령어를 실행합니다.

```bash
javap -verbose ExecutionDemo
```

출력에는 다음과 같은 정보가 포함됩니다.

```text
major version: 65
```

위 결과는 Java 21로 컴파일한 클래스 파일의 예시입니다.

대표적인 클래스 파일 버전은 다음과 같습니다.

| Java 버전 | Class File Major Version |
|---|---:|
| Java 8 | 52 |
| Java 11 | 55 |
| Java 17 | 61 |
| Java 21 | 65 |
| Java 25 | 69 |

예를 들어 Java 21을 대상으로 컴파일한 클래스 파일을 Java 17 런타임에서 실행하려고 하면 `UnsupportedClassVersionError`가 발생할 수 있습니다.

따라서 플랫폼 독립성과 Java 버전 호환성은 구분해야 합니다.

다른 운영체제에서도 바이트코드를 실행할 수 있다는 사실이 오래된 JVM에서도 새로운 클래스 파일을 실행할 수 있다는 의미는 아닙니다.

이와 관련한 컴파일 및 역어셈블 옵션은 JDK 공식 도구 문서에서 확인할 수 있습니다.

---

### JVM의 주요 구성요소

이제 생성된 바이트코드를 JVM이 어떻게 실행하는지 살펴보겠습니다.

JVM의 전체 구조는 개념적으로 다음과 같이 구분할 수 있습니다.

```mermaid
flowchart TD
    A["Class Files"]

    B["Class Loader Subsystem"]

    C["Runtime Data Areas"]

    D["Execution Engine"]

    E["Heap"]

    F["Method Area"]

    G["JVM Stack"]

    H["PC Register"]

    I["Native Method Stack"]

    J["Interpreter"]

    K["JIT Compiler"]

    L["Garbage Collector"]

    A --> B
    B --> C

    C --> E
    C --> F
    C --> G
    C --> H
    C --> I

    C --> D
    D --> J
    D --> K
    D --> L
```

실제 구현에서는 구성요소들이 더욱 복잡하게 연결됩니다.

하지만 큰 흐름을 이해하려면 다음 세 가지를 먼저 기억하면 됩니다.

**Class Loader**

필요한 클래스를 JVM에 로딩합니다.

**Runtime Data Areas**

프로그램 실행에 필요한 데이터를 관리합니다.

**Execution Engine**

바이트코드를 실행하고 필요한 최적화를 수행합니다.

---

### 1. Class Loader란?

Class Loader는 클래스 파일을 읽고 JVM에서 사용할 수 있는 클래스나 인터페이스를 생성하는 역할을 수행합니다.

예를 들어 다음 코드가 있다고 가정하겠습니다.

```java
public class Main {

    public static void main(String[] args) {

        UserService service = new UserService();

        service.execute();
    }
}
```

이 프로그램을 실행하려면 `Main`과 `UserService` 등의 클래스 정보가 필요합니다.

JVM은 Class Loader를 통해 필요한 클래스를 로딩합니다.

여기서 중요한 점은 모든 클래스가 애플리케이션 시작 시점에 반드시 한꺼번에 로딩되는 것은 아니라는 것입니다.

실행 과정에서 필요해지는 클래스가 이후에 로딩될 수 있습니다.

---

### 클래스 로딩의 세 가지 과정

클래스가 JVM에서 사용되기까지의 과정을 크게 다음과 같이 구분할 수 있습니다.

```text
Loading
   |
   v
Linking
   |
   |-- Verification
   |
   |-- Preparation
   |
   └-- Resolution
   |
   v
Initialization
```

#### Loading

클래스 파일을 읽고 해당 클래스의 정보를 JVM에 생성합니다.

#### Linking

로딩된 클래스를 실행 가능한 상태로 연결하는 과정입니다.

주요 작업은 다음과 같습니다.

| 단계 | 역할 |
|---|---|
| Verification | 클래스 파일과 바이트코드의 유효성 검증 |
| Preparation | 클래스 변수에 필요한 저장 공간 준비 및 기본값 설정 |
| Resolution | 심볼릭 참조를 구체적인 참조로 해석 |

여기서 Resolution은 구현과 실제 사용 시점에 따라 지연될 수 있습니다.

따라서 모든 연결 작업이 반드시 한 번에 완료되는 것은 아닙니다.

#### Initialization

클래스 초기화 로직을 실행합니다.

예를 들어 다음 코드가 있다고 가정하겠습니다.

```java
public class Configuration {

    private static final int DEFAULT_PORT = 8080;

    static {
        System.out.println("Configuration initialized");
    }
}
```

클래스 초기화가 필요한 시점에 정적 초기화 블록이 실행됩니다.

중요한 점은 **클래스를 로딩했다는 사실과 클래스 초기화가 완료되었다는 사실은 다르다**는 것입니다.

이 과정은 JVM Specification의 Loading, Linking, Initializing 항목에 정의되어 있습니다.

---

### 2. Runtime Data Area란?

Runtime Data Area는 JVM이 프로그램을 실행하는 동안 필요한 데이터를 관리하는 메모리 영역입니다.

대표적으로 다음과 같은 영역이 있습니다.

| 영역 | 주요 역할 | 공유 범위 |
|---|---|---|
| Heap | 객체와 배열 저장 | JVM 스레드 간 공유 |
| Method Area | 클래스 관련 정보와 런타임 상수 풀 등 관리 | JVM 스레드 간 공유 |
| JVM Stack | 메서드 실행을 위한 프레임 저장 | 스레드별 |
| PC Register | 현재 실행 중인 JVM 명령 위치 관리 | 스레드별 |
| Native Method Stack | 네이티브 메서드 실행 지원 | 구현에 따라 스레드별 |

이 구분은 JVM 명세에서 정의한 개념입니다.

실제 HotSpot의 메모리 배치와 일대일로 대응하는 것은 아닙니다.

---

### Heap 영역

Heap은 객체와 배열을 저장하는 JVM 메모리 영역입니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
User user = new User("Kim");
```

일반적인 실행 모델에서는 생성된 `User` 객체가 Heap에 저장됩니다.

```text
JVM Stack                  Heap

┌─────────────┐           ┌──────────────┐
│             │           │              │
│ user ───────┼──────────>│ User Object  │
│             │           │ name = "Kim" │
└─────────────┘           └──────────────┘
```

여기서 `user`는 객체를 참조하는 지역 변수입니다.

실제 객체는 Heap에 존재합니다.

다만 HotSpot JIT의 최적화가 적용되면 이 설명과 물리적인 메모리 배치가 항상 일치하지 않을 수 있습니다.

예를 들어 Escape Analysis와 Scalar Replacement에 의해 객체 할당 자체가 제거될 수도 있습니다.

따라서 `new`를 사용했다고 해서 모든 객체가 반드시 실제 Heap 메모리에 독립적으로 할당된다고 단정해서는 안 됩니다.

중요한 것은 JVM 명세가 객체와 배열의 저장 영역을 Heap으로 정의하고, 실제 구현은 최적화를 수행할 수 있다는 점입니다.

---

### JVM Stack 영역

JVM Stack은 스레드마다 별도로 생성됩니다.

메서드가 호출되면 해당 메서드의 실행 상태를 관리하기 위한 Stack Frame이 생성됩니다.

예를 들어 다음 코드를 생각해 보겠습니다.

```java
public int calculate(int a, int b) {

    int result = a + b;

    return result;
}
```

이 메서드를 실행하면 프레임에 다음 정보가 포함될 수 있습니다.

```text
Stack Frame

┌─────────────────────┐
│ Local Variables     │
│                     │
│ a = 3               │
│ b = 4               │
│ result = 7          │
├─────────────────────┤
│ Operand Stack       │
├─────────────────────┤
│ Frame Metadata      │
└─────────────────────┘
```

주요 구성요소는 다음과 같습니다.

**Local Variables**

메서드 매개변수와 지역 변수 등을 저장합니다.

**Operand Stack**

바이트코드 연산에 필요한 값을 저장합니다.

**Frame Metadata**

메서드 반환과 동적 연결 등에 필요한 정보를 포함합니다.

메서드 호출이 종료되면 해당 프레임은 더 이상 필요하지 않게 됩니다.

다만 JVM 명세는 실제 프레임 구현에 일정한 자유를 허용하므로 물리적으로 모든 데이터가 반드시 연속된 스택 메모리에 존재해야 한다는 뜻은 아닙니다.

---

### Method Area란?

Method Area는 클래스 단위의 정보를 관리하는 논리적인 영역입니다.

대표적으로 다음 정보와 관련됩니다.

```text
Class Metadata

Field Information

Method Information

Runtime Constant Pool

Method Bytecode
```

여기서 자주 발생하는 오해가 있습니다.

> Method Area는 JVM에서 문자열 상수와 클래스 정보를 모두 저장하는 특정 메모리 공간이다.

이 설명은 너무 단순합니다.

JVM 명세의 Method Area와 실제 HotSpot 메모리 구현은 구분해야 합니다.

특히 현대 HotSpot에서는 클래스 메타데이터를 주로 **Metaspace**에서 관리합니다.

Metaspace는 일반적인 Java Heap이 아닌 네이티브 메모리를 사용합니다.

또한 Java의 `String` 객체는 Heap에 존재합니다.

따라서 문자열 리터럴과 런타임 상수 풀을 모두 같은 물리적인 Method Area에 저장한다고 이해하면 혼동이 발생할 수 있습니다.

#### Method Area와 Metaspace의 차이

| 구분 | Method Area | Metaspace |
|---|---|---|
| 개념 | JVM 명세의 논리적 영역 | HotSpot의 구체적인 구현 영역 |
| 주요 목적 | 클래스 관련 정보 관리 | 클래스 메타데이터 관리 |
| 메모리 위치 | 명세에서 특정 물리적 위치를 강제하지 않음 | 네이티브 메모리 |
| GC와의 관계 | 구현에 따라 관리 방식이 다를 수 있음 | 클래스 언로딩 등과 연결 |

Java 8부터 HotSpot에서는 기존 PermGen을 제거하고 Metaspace를 도입했습니다.

하지만 **Method Area 자체가 JVM 명세에서 사라진 것은 아닙니다.**

Method Area는 여전히 논리적인 개념으로 존재합니다.

---

### PC Register란?

PC Register는 각 스레드가 현재 실행 중인 JVM 명령의 위치를 관리하는 영역입니다.

예를 들어 다음과 같은 바이트코드가 있다고 가정하겠습니다.

```text
0: iload_0

1: iload_1

2: iadd

3: ireturn
```

JVM이 바이트코드를 실행하면서 현재 어느 명령을 수행하고 있는지 추적하는 데 사용됩니다.

스레드마다 독립적인 실행 흐름을 가지므로 PC Register 역시 스레드별로 존재합니다.

단, 네이티브 메서드를 실행 중인 경우에는 JVM 명세상 PC Register의 값이 정의되지 않습니다.

---

### Native Method Stack이란?

Java에서는 JNI 등을 통해 네이티브 코드를 호출할 수 있습니다.

예를 들어 Java 애플리케이션이 C 또는 C++로 작성된 라이브러리를 사용한다고 가정하겠습니다.

이 경우 JVM 구현은 네이티브 메서드 실행을 지원하기 위해 별도의 스택을 사용할 수 있습니다.

중요한 점은 모든 JVM 구현이 동일한 Native Method Stack 구조를 사용하도록 강제되는 것은 아니라는 것입니다.

---

### Runtime Data Area 전체 구조

앞서 살펴본 개념을 하나의 다이어그램으로 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    JVM["JVM Runtime"]

    subgraph SHARED["스레드 간 공유 영역"]
        HEAP["Heap"]
        METHOD["Method Area"]
    end

    subgraph THREAD_A["Thread A"]
        STACK_A["JVM Stack"]
        PC_A["PC Register"]
        NATIVE_A["Native Method Stack"]
    end

    subgraph THREAD_B["Thread B"]
        STACK_B["JVM Stack"]
        PC_B["PC Register"]
        NATIVE_B["Native Method Stack"]
    end

    JVM --> SHARED
    JVM --> THREAD_A
    JVM --> THREAD_B
```

여기서 중요한 것은 어떤 영역이 공유되고 어떤 영역이 스레드별로 관리되는지 구분하는 것입니다.

이 차이는 멀티스레드 애플리케이션을 이해하는 데에도 도움이 됩니다.

예를 들어 여러 스레드가 하나의 Heap 객체를 공유하면 동시성 문제가 발생할 수 있습니다.

반면 각 스레드의 지역 변수는 일반적으로 해당 스레드의 실행 프레임에서 관리됩니다.

물론 지역 변수가 참조하는 객체는 다른 스레드와 공유될 수 있습니다.

따라서 지역 변수라는 이유만으로 그 객체까지 스레드 안전하다고 볼 수는 없습니다.

---

### Execution Engine이란?

Execution Engine은 JVM에 로딩된 바이트코드를 실행하는 역할을 수행합니다.

이번 주제에서 중요한 구성요소는 다음과 같습니다.

```text
Execution Engine
       |
       |-- Interpreter
       |
       |-- JIT Compiler
       |
       └-- Garbage Collector
```

다만 Garbage Collector는 메모리 관리 기능이고, Interpreter와 JIT Compiler는 바이트코드 실행과 관련된 기능입니다.

실제 JVM에서는 이들이 서로 협력합니다.

이제 Interpreter와 JIT Compiler의 차이를 살펴보겠습니다.

---

### 컴파일러와 인터프리터의 차이

먼저 일반적인 개념을 비교해 보겠습니다.

#### 컴파일러(Compiler)

컴파일러는 입력 프로그램을 다른 형태의 코드로 변환하는 도구입니다.

예를 들어 다음과 같은 변환이 가능합니다.

```text
Java Source Code
       |
       v
javac
       |
       v
Java Bytecode
```

또는 다음과 같은 변환도 가능합니다.

```text
Java Bytecode
       |
       v
JIT Compiler
       |
       v
Native Machine Code
```

즉, 컴파일러가 반드시 소스 코드를 직접 CPU 기계어로 변환하는 것만을 의미하지는 않습니다.

#### 인터프리터(Interpreter)

인터프리터는 프로그램의 명령을 해석하면서 실행하는 방식입니다.

HotSpot의 인터프리터는 Java 소스 코드의 문장을 한 줄씩 읽는 것이 아닙니다.

**컴파일된 JVM 바이트코드 명령을 실행합니다.**

따라서 다음 표현은 정확하지 않습니다.

> Java 인터프리터가 Java 소스 코드를 한 줄씩 실행한다.

보다 정확하게는 다음과 같습니다.

> JVM 인터프리터는 바이트코드 명령을 해석하며 실행한다.

또한 JavaScript와 Python을 단순히 인터프리터 언어로만 구분하는 것도 현대 런타임의 동작을 설명하기에는 부족합니다.

JavaScript 엔진은 JIT 컴파일을 활용할 수 있고, Python 구현체도 바이트코드를 생성하거나 다양한 실행 최적화를 사용할 수 있습니다.

따라서 컴파일 방식과 인터프리터 방식은 반드시 서로 배타적인 관계가 아닙니다.

---

### Java는 컴파일 언어일까, 인터프리터 언어일까?

일반적인 HotSpot JVM을 기준으로 Java는 두 방식을 함께 사용합니다.

첫 번째 컴파일은 애플리케이션 실행 전에 수행됩니다.

```text
.java
  |
  v
javac
  |
  v
.class
```

두 번째 컴파일은 애플리케이션 실행 중에 수행될 수 있습니다.

```text
.class
  |
  v
JVM
  |
  |-- Interpreter
  |
  └-- JIT Compiler
          |
          v
       Machine Code
```

이 때문에 Java의 실행 구조를 하이브리드 방식이라고 설명하기도 합니다.

하지만 모든 바이트코드가 반드시 JIT 컴파일되는 것은 아닙니다.

일부 코드는 인터프리터로 실행될 수 있고, 자주 실행되는 코드는 최적화된 기계어로 컴파일될 수 있습니다.

이 구분이 Java의 성능 특성을 이해하는 핵심입니다.

---

### JIT Compiler란?

JIT는 Just-In-Time의 약자입니다.

프로그램 실행 중에 필요한 코드를 기계어로 컴파일하는 방식을 의미합니다.

일반적인 Java 실행에서는 다음 두 방식이 함께 사용될 수 있습니다.

**Interpreter**

바이트코드를 실행합니다.

**JIT Compiler**

바이트코드를 컴파일하여 CPU가 직접 실행할 수 있는 기계어를 생성합니다.

그런데 여기서 중요한 질문이 생깁니다.

**왜 모든 Java 코드를 처음부터 기계어로 컴파일하지 않을까요?**

---

### 왜 모든 바이트코드를 처음부터 JIT 컴파일하지 않을까?

컴파일에는 비용이 발생하기 때문입니다.

예를 들어 다음과 같은 메서드가 있다고 가정하겠습니다.

```java
public int calculate(int value) {
    return value * 2;
}
```

이 메서드가 프로그램 전체에서 한 번만 실행된다고 생각해 보겠습니다.

JIT 컴파일러가 이 메서드를 분석하고 최적화된 기계어를 생성하는 데 시간을 사용한다면 오히려 비효율적일 수 있습니다.

반면 이 메서드가 1억 번 실행된다면 어떨까요?

컴파일 비용이 발생하더라도 이후 반복 실행에서 최적화된 기계어를 사용하는 것이 유리할 수 있습니다.

따라서 HotSpot은 실제 실행 패턴을 관찰하여 어떤 코드를 컴파일할지 판단합니다.

이러한 관점에서 자주 실행되는 코드를 흔히 **Hot Code**라고 부릅니다.

```text
Java Bytecode
      |
      v
Interpreter / 초기 컴파일
      |
      v
실행 정보 수집
      |
      v
자주 실행되는 코드 식별
      |
      v
JIT Compilation
      |
      v
Optimized Machine Code
```

여기서 중요한 점은 Hot Code가 단순히 소스 코드에서 반복문이 많다는 뜻은 아니라는 것입니다.

실제 실행 과정에서 자주 호출되거나 많은 실행 시간을 소비하는 코드와 관련됩니다.

---

### HotSpot의 Tiered Compilation

현대 HotSpot은 일반적으로 Tiered Compilation을 사용합니다.

Tiered Compilation은 여러 실행 및 컴파일 수준을 활용하는 방식입니다.

대표적으로 다음 구성요소가 있습니다.

**Interpreter**

바이트코드를 실행합니다.

**C1 Compiler**

상대적으로 빠른 컴파일과 프로파일링을 지원합니다.

**C2 Compiler**

프로파일링 정보를 바탕으로 더 적극적인 최적화를 수행합니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["Java Bytecode"]

    B["Interpreter"]

    C["C1 Compiler"]

    D["Profile Information"]

    E["C2 Compiler"]

    F["Optimized Machine Code"]

    A --> B
    B --> C

    B --> D
    C --> D

    D --> E
    E --> F
```

이 그림은 흐름을 단순화한 것입니다.

실제 HotSpot에는 여러 컴파일 수준과 상태 전이가 존재합니다.

---

### Tiered Compilation의 실행 단계

일반적인 HotSpot의 컴파일 수준을 정리하면 다음과 같습니다.

| Level | 실행 방식 | 주요 특징 |
|---|---|---|
| 0 | Interpreter | 바이트코드 실행 |
| 1 | C1 | 제한적인 최적화, 프로파일링이 적은 형태 |
| 2 | C1 | 제한적인 프로파일링 |
| 3 | C1 | 상대적으로 풍부한 프로파일링 |
| 4 | C2 | 프로파일링 정보를 활용한 적극적인 최적화 |

여기서 주의할 점이 있습니다.

모든 메서드가 반드시 Level 0부터 4까지 순서대로 거치는 것은 아닙니다.

JVM은 코드의 특성과 실행 정보, 컴파일 정책에 따라 서로 다른 경로를 선택할 수 있습니다.

또한 JDK 버전과 JVM 구현에 따라 실제 동작이 달라질 수 있습니다.

HotSpot의 Tiered Compilation은 OpenJDK 관련 기술 문서에서도 자세히 설명합니다.

---

### JIT 컴파일 대상은 어떻게 결정할까?

HotSpot은 실행 중에 다양한 정보를 수집합니다.

대표적으로 다음 정보가 있습니다.

**메서드 호출 횟수**

해당 메서드가 얼마나 자주 호출되는지 확인합니다.

**반복문의 실행 횟수**

루프의 반복 실행과 관련된 정보를 수집합니다.

**호출 지점의 타입 정보**

특정 메서드 호출 위치에서 어떤 객체 타입이 등장하는지 분석합니다.

**분기 실행 정보**

어떤 조건이 자주 참이 되는지 등의 정보를 수집합니다.

이 정보를 이용하여 최적화할 가치가 있는 코드를 판단합니다.

예를 들어 다음 메서드가 있다고 가정하겠습니다.

```java
public int calculate(int value) {
    return value * 2;
}
```

이 메서드를 반복해서 호출합니다.

```java
for (int i = 0; i < 1_000_000; i++) {
    calculate(i);
}
```

이 경우 호출 횟수가 증가하면서 JIT 컴파일 대상이 될 수 있습니다.

하지만 다음과 같은 코드도 생각해 보겠습니다.

```java
public long calculate() {

    long sum = 0;

    for (int i = 0; i < 10_000_000; i++) {
        sum += i;
    }

    return sum;
}
```

이 메서드는 한 번만 호출되더라도 내부에서 많은 반복 작업을 수행할 수 있습니다.

따라서 메서드 호출 횟수만으로는 실행 비용을 충분히 설명할 수 없습니다.

이때 중요한 개념이 **OSR(On-Stack Replacement)**입니다.

---

### OSR(On-Stack Replacement)이란?

OSR은 실행 중인 메서드의 특정 지점에서 최적화된 코드로 전환할 수 있도록 지원하는 기술입니다.

예를 들어 다음 메서드가 있다고 가정하겠습니다.

```java
public static long sum() {

    long result = 0;

    for (int i = 0; i < 100_000_000; i++) {
        result += i;
    }

    return result;
}
```

이 메서드는 매우 긴 반복문을 포함합니다.

인터프리터가 이미 반복문을 실행하고 있다고 가정하겠습니다.

```text
Interpreter 실행
        |
        v
Loop 시작
        |
        v
반복 실행
        |
        v
JVM이 Hot Loop 감지
        |
        v
OSR Compilation
        |
        v
반복문 실행 중 최적화된 코드로 전환
```

일반적인 메서드 컴파일에서는 이후 메서드 호출부터 컴파일된 코드를 사용할 수 있습니다.

반면 OSR은 이미 실행 중인 긴 반복문에서도 최적화된 코드로 전환할 수 있도록 합니다.

이 때문에 메서드가 단 한 번 실행되더라도 내부 반복문이 충분히 길다면 JIT 최적화가 적용될 수 있습니다.

다만 다음과 같은 설명은 부정확합니다.

> 루프 반복 횟수가 메서드 호출 횟수보다 항상 더 높은 우선순위를 가진다.

실제 JIT 컴파일 정책은 메서드 호출 횟수, Backedge Count, 프로파일링 정보, 컴파일 큐와 JVM 상태 등을 함께 고려합니다.

따라서 단일한 고정 우선순위로 이해해서는 안 됩니다.

OSR은 HotSpot의 중요한 최적화 기술이며, 실제 컴파일 단계와 실행 조건은 OpenJDK 구현에 따라 달라질 수 있습니다.

---

### Code Cache란?

JIT 컴파일러가 생성한 기계어는 어디에 저장될까요?

HotSpot은 컴파일된 네이티브 코드를 **Code Cache**라는 영역에서 관리합니다.

일반적인 흐름은 다음과 같습니다.

```text
Java Bytecode
      |
      v
JIT Compiler
      |
      v
Native Machine Code
      |
      v
Code Cache
      |
      v
CPU Execution
```

Code Cache는 Java Heap과 구분되는 영역입니다.

여기서 중요한 점은 다음과 같습니다.

**Method Area, Metaspace, Code Cache는 완전히 같은 개념이 아닙니다.**

| 영역 | 주요 역할 |
|---|---|
| Method Area | JVM 명세에서 정의한 클래스 관련 논리적 영역 |
| Metaspace | HotSpot의 클래스 메타데이터 저장 |
| Code Cache | JIT 컴파일된 기계어 저장 |
| Heap | Java 객체와 배열 저장 |

HotSpot의 Code Cache는 컴파일된 코드를 관리하기 위한 별도의 구조를 사용하며, 버전에 따라 여러 영역으로 분할하여 관리할 수 있습니다.

---

### 메서드 캐시와 Code Cache는 같은 것일까?

JIT 실행 과정을 설명할 때 다음과 같이 표현하는 경우가 있습니다.

```text
Class Loader
     |
     v
Method Cache
     |
     v
Interpreter
     |
     v
JIT Compiler
     |
     v
Code Cache
```

이 그림은 바이트코드와 JIT 컴파일 결과를 구분하려는 개념적인 설명으로 이해할 수 있습니다.

하지만 JVM 명세에서 `Method Cache`라는 이름의 독립적인 필수 메모리 영역을 정의하는 것은 아닙니다.

JVM 명세에서 정의하는 것은 Method Area와 Runtime Constant Pool 등의 구조입니다.

HotSpot은 바이트코드와 클래스 메타데이터, 컴파일된 코드, 프로파일링 정보 등을 실제 구현에 맞는 영역에서 관리합니다.

따라서 정확하게 이해하려면 다음처럼 구분하는 편이 좋습니다.

```text
Class Metadata / Bytecode
            |
            v
      Interpreter
            |
            v
    Runtime Profiling
            |
            v
       JIT Compiler
            |
            v
        Code Cache
            |
            v
      Native Execution
```

이렇게 이해하면 JVM 명세의 메모리 영역과 HotSpot의 구체적인 메모리 구현을 혼동하지 않을 수 있습니다.

---

### JIT Compiler는 어떤 최적화를 수행할까?

JIT 컴파일러는 단순히 바이트코드를 기계어로 바꾸기만 하는 것이 아닙니다.

프로그램의 실제 실행 정보를 활용하여 다양한 최적화를 수행할 수 있습니다.

대표적인 최적화 기법은 다음과 같습니다.

| 최적화 | 목적 |
|---|---|
| Method Inlining | 메서드 호출 비용 감소 및 추가 최적화 가능성 확보 |
| Dead Code Elimination | 불필요한 코드 제거 |
| Constant Folding | 상수 연산을 미리 계산 |
| Escape Analysis | 객체의 사용 범위 분석 |
| Scalar Replacement | 객체 할당을 제거하고 값으로 대체 |
| Loop Optimization | 반복문 실행 비용 최적화 |
| Devirtualization | 가상 메서드 호출 비용 감소 |
| Deoptimization | 기존 최적화 가정이 깨질 때 안전하게 실행 경로 전환 |

이 중에서 가장 먼저 살펴볼 것은 Method Inlining입니다.

---

### Method Inlining이란?

Method Inlining은 메서드의 본문을 호출 위치에 삽입하여 메서드 호출 비용을 줄이거나 추가적인 최적화 기회를 제공하는 기법입니다.

예를 들어 다음 코드를 생각해 보겠습니다.

```java
public class Calculator {

    public int addOne(int value) {
        return value + 1;
    }

    public int calculate(int value) {
        return addOne(value);
    }
}
```

`calculate()`를 호출하면 내부에서 `addOne()`을 호출합니다.

```text
calculate(10)
       |
       v
addOne(10)
       |
       v
11
```

일반적인 메서드 호출에는 다음과 같은 작업이 필요할 수 있습니다.

- 호출 대상 확인
- 매개변수 전달
- 메서드 실행
- 반환값 처리

JIT 컴파일러가 `addOne()`을 인라이닝할 수 있다고 판단하면 개념적으로 다음과 같이 최적화할 수 있습니다.

```java
public int calculate(int value) {
    return value + 1;
}
```

즉, 호출할 메서드의 본문을 호출 위치에 삽입합니다.

이렇게 하면 별도의 메서드 호출이 필요하지 않을 수 있습니다.

하지만 인라이닝의 장점은 호출 비용 감소에만 있지 않습니다.

메서드 경계가 사라지면서 JIT 컴파일러가 더 넓은 범위에서 최적화를 수행할 수 있습니다.

예를 들어 다음과 같은 최적화가 가능해질 수 있습니다.

```text
Method Inlining
       |
       v
호출 경계 제거
       |
       v
상수 전달 관계 분석
       |
       v
Constant Folding
       |
       v
불필요한 연산 제거
```

따라서 인라이닝은 다른 최적화 기법과 함께 작동할 때 더 큰 효과를 낼 수 있습니다.

---

### 메서드를 분리하면 무조건 빨라질까?

여기서 반드시 구분해야 할 내용이 있습니다.

다음 두 코드를 비교해 보겠습니다.

#### 첫 번째 - 하나의 메서드에서 계산

```java
public static int calculate(int value) {
    return value * 3 + 1023;
}
```

#### 두 번째 - 여러 메서드로 분리

```java
public static int calculate(int value) {
    return addOffset(multiply(value));
}

private static int multiply(int value) {
    return value * 3;
}

private static int addOffset(int value) {
    return value + 1023;
}
```

두 코드는 동일한 결과를 반환합니다.

두 번째 코드는 메서드를 분리했습니다.

이 경우 JIT 컴파일러가 인라이닝을 수행할 수 있습니다.

하지만 다음과 같은 결론을 내려서는 안 됩니다.

> 메서드를 여러 개로 분리했기 때문에 무조건 성능이 좋아진다.

실제로는 다음 요소에 따라 결과가 달라집니다.

- 메서드의 크기
- 호출 빈도
- 호출 대상의 타입
- 컴파일 당시 수집된 프로파일링 정보
- 인라이닝 비용
- JIT 컴파일러의 최적화 정책
- JVM 버전
- CPU와 실행 환경

심지어 메서드를 여러 개로 분리하면 호출 비용이 증가하거나 코드 크기가 커져 오히려 불리할 수도 있습니다.

반대로 인라이닝이 적용되면 두 코드가 동일하거나 유사한 기계어로 최적화될 수도 있습니다.

**따라서 메서드 분리 자체를 성능 최적화 기법으로 일반화해서는 안 됩니다.**

메서드 분리는 우선적으로 책임 분리와 코드 가독성, 유지보수성을 기준으로 판단하는 것이 좋습니다.

성능이 중요한 경우에는 실제 실행 결과를 측정하여 검증해야 합니다.

---

### JIT 최적화가 잘된 코드와 그렇지 않은 코드를 어떻게 구분할까?

예를 들어 다음과 같은 측정 결과가 있다고 가정하겠습니다.

| 구현 | 실행 시간 |
|---|---:|
| 구현 A | 154ms |
| 구현 B | 66ms |

두 결과만 보면 B가 더 빠릅니다.

하지만 이 차이가 반드시 Method Inlining 때문이라고 결론 내릴 수는 없습니다.

다음 요인들이 영향을 미쳤을 수 있기 때문입니다.

```text
JIT Warm-up

GC 발생 여부

CPU 스케줄링

측정 순서

실행 당시 CPU 주파수

Dead Code Elimination

Constant Folding

JVM 내부 컴파일 상태
```

특히 JVM은 실행 중에 코드를 최적화하는 적응형 런타임입니다.

따라서 단순히 `System.nanoTime()`으로 한 번 측정하는 방식은 실제 성능을 잘못 보여줄 수 있습니다.

Oracle 역시 JVM 성능 측정에서 JIT 최적화와 Dead Code Elimination, 측정 순서 등으로 인해 잘못된 결과가 발생할 수 있다고 설명합니다.

그렇다면 어떻게 성능을 정확하게 측정할 수 있을까요?

이때 사용하는 도구가 **JMH(Java Microbenchmark Harness)**입니다.

---

### 예제

### Java 컴파일과 실행 과정을 직접 확인하기

지금까지 개념을 살펴보았습니다.

이제 실제 명령어를 사용해 Java의 실행 방식을 확인하겠습니다.

예제는 Java 17 이상에서 사용할 수 있습니다.

---

### 1. Java 소스 코드 작성

#### ExecutionDemo.java

```java
public class ExecutionDemo {

    public static int add(int a, int b) {
        return a + b;
    }

    public static void main(String[] args) {

        int result = add(3, 4);

        System.out.println(result);
    }
}
```

이 파일을 생성합니다.

---

### 2. javac로 컴파일

```bash
javac ExecutionDemo.java
```

컴파일이 완료되면 다음 파일이 생성됩니다.

```text
ExecutionDemo.class
```

---

### 3. 바이트코드 확인

```bash
javap -c ExecutionDemo
```

`add()` 메서드에 대한 출력은 다음과 같습니다.

```text
public static int add(int, int);
  Code:
     0: iload_0
     1: iload_1
     2: iadd
     3: ireturn
```

Java 소스 코드가 JVM 바이트코드로 변환되었음을 확인할 수 있습니다.

---

### 4. Java 프로그램 실행

```bash
java ExecutionDemo
```

실행 결과는 다음과 같습니다.

```text
7
```

JVM이 클래스 파일을 로딩하고 바이트코드를 실행한 결과입니다.

---

### 5. 인터프리터 모드로 실행하기

HotSpot에서는 다음 옵션을 사용하여 인터프리터 중심으로 실행할 수 있습니다.

```bash
java -Xint ExecutionDemo
```

실행 결과는 동일합니다.

```text
7
```

`-Xint`는 인터프리터 전용 실행 모드입니다.

일반적인 JIT 컴파일 경로를 사용하지 않고 바이트코드를 실행하도록 합니다.

하지만 다음 두 명령어의 결과가 같다고 해서 실행 성능까지 같다는 의미는 아닙니다.

```bash
java ExecutionDemo
```

```bash
java -Xint ExecutionDemo
```

반복적인 CPU 연산이 많은 프로그램에서는 JIT 컴파일의 효과가 크게 나타날 수 있습니다.

반면 매우 짧게 실행되는 프로그램에서는 JVM 시작 비용 등의 영향이 커서 차이를 쉽게 관찰하지 못할 수도 있습니다.

---

### JIT 컴파일 로그 확인하기

HotSpot에서는 다음 옵션으로 JIT 컴파일 로그를 확인할 수 있습니다.

```bash
java -XX:+PrintCompilation ExecutionDemo
```

이 옵션은 JVM이 어떤 메서드를 컴파일했는지 등의 정보를 출력합니다.

다만 앞서 작성한 프로그램은 실행 시간이 매우 짧습니다.

따라서 `add()` 메서드가 JIT 컴파일되기 전에 프로그램이 종료될 수 있습니다.

JIT 컴파일을 관찰하려면 반복적으로 연산을 수행하는 코드를 사용하는 것이 좋습니다.

#### JitDemo.java

```java
public class JitDemo {

    private static long calculate(int value) {
        return (long) value * value + 1;
    }

    public static void main(String[] args) {

        long sum = 0;

        for (int i = 0; i < 20_000_000; i++) {
            sum += calculate(i);
        }

        System.out.println(sum);
    }
}
```

이제 컴파일합니다.

```bash
javac JitDemo.java
```

다음 옵션으로 실행합니다.

```bash
java -XX:+PrintCompilation JitDemo
```

출력에는 환경에 따라 다음과 유사한 정보가 나타날 수 있습니다.

```text
...  3  JitDemo::calculate (10 bytes)

...  4  JitDemo::calculate (10 bytes)

...  4 % JitDemo::main @ 4 ...
```

위 내용은 로그의 핵심적인 형태를 단순화한 예시입니다.

실제 컴파일 ID, 시간, 순서, 컴파일 레벨은 JVM 버전과 실행 환경에 따라 달라집니다.

여기서 숫자 `3`, `4`는 Tiered Compilation의 컴파일 수준과 관련됩니다.

또한 `%`는 OSR 컴파일을 나타내는 표기로 사용됩니다.

---

### JIT 인라이닝 로그 확인하기

인라이닝이 실제로 적용되었는지 확인하려면 다음 옵션을 사용할 수 있습니다.

```bash
java \
  -XX:+UnlockDiagnosticVMOptions \
  -XX:+PrintCompilation \
  -XX:+PrintInlining \
  JitDemo
```

각 옵션의 의미는 다음과 같습니다.

| 옵션 | 의미 |
|---|---|
| `-XX:+UnlockDiagnosticVMOptions` | JVM 진단 옵션 활성화 |
| `-XX:+PrintCompilation` | JIT 컴파일 정보 출력 |
| `-XX:+PrintInlining` | 인라이닝 판단 정보 출력 |

환경에 따라 다음과 유사한 로그를 확인할 수 있습니다.

```text
JitDemo::main

    JitDemo::calculate

        inline (hot)
```

이 역시 출력 형식을 설명하기 위한 예시입니다.

실제로는 여러 JVM 내부 메서드와 다양한 인라이닝 판단 결과가 함께 출력될 수 있습니다.

대표적인 메시지는 다음과 같습니다.

| 메시지 | 의미 |
|---|---|
| `inline` | 인라이닝이 적용됨 |
| `inline (hot)` | 실행 정보에 따라 인라이닝이 적용됨 |
| `callee is too large` | 호출 대상 메서드가 너무 커서 인라이닝하지 않음 |
| `hot method too big` | 자주 실행되지만 인라이닝 비용이 큼 |

정확한 메시지는 HotSpot 버전에 따라 다를 수 있습니다.

이러한 로그를 통해 메서드를 분리한 코드가 실제로 인라이닝되었는지 확인할 수 있습니다.

---

### JIT 최적화 성능 측정 - JMH

이번에는 메서드를 하나로 작성한 코드와 여러 메서드로 분리한 코드를 비교해 보겠습니다.

단순한 시간 측정이 아니라 JMH를 사용하겠습니다.

JMH는 OpenJDK에서 제공하는 JVM 마이크로벤치마크 도구입니다.

JIT Warm-up, 반복 측정, 별도 JVM 실행 등을 지원합니다.

#### Gradle 의존성

`build.gradle`에 다음 의존성을 추가합니다.

```groovy
plugins {
    id 'java'
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.openjdk.jmh:jmh-core:1.37'

    annotationProcessor 'org.openjdk.jmh:jmh-generator-annprocess:1.37'
}
```

JMH 1.37은 예제의 재현을 위해 명시한 버전입니다.

JMH에서는 Annotation Processor를 이용해 벤치마크 실행에 필요한 코드를 생성합니다.

따라서 `jmh-core`뿐 아니라 Annotation Processor 설정도 필요합니다.

---

### JMH Benchmark 코드 작성

#### InliningBenchmark.java

```java
package com.example.benchmark;

import java.util.concurrent.TimeUnit;

import org.openjdk.jmh.annotations.Benchmark;
import org.openjdk.jmh.annotations.BenchmarkMode;
import org.openjdk.jmh.annotations.Fork;
import org.openjdk.jmh.annotations.Measurement;
import org.openjdk.jmh.annotations.Mode;
import org.openjdk.jmh.annotations.OutputTimeUnit;
import org.openjdk.jmh.annotations.Scope;
import org.openjdk.jmh.annotations.State;
import org.openjdk.jmh.annotations.Warmup;

@State(Scope.Thread)
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@Warmup(iterations = 3)
@Measurement(iterations = 5)
@Fork(2)
public class InliningBenchmark {

    private int value = 17;

    @Benchmark
    public int directCalculation() {
        return value * 3 + 1023;
    }

    @Benchmark
    public int separatedCalculation() {
        return addOffset(multiply(value));
    }

    private int multiply(int input) {
        return input * 3;
    }

    private int addOffset(int input) {
        return input + 1023;
    }
}
```

두 메서드는 같은 연산을 수행합니다.

#### directCalculation()

```java
return value * 3 + 1023;
```

하나의 메서드에서 계산합니다.

#### separatedCalculation()

```java
return addOffset(multiply(value));
```

여러 메서드로 분리하여 계산합니다.

여기서 중요한 부분은 결과를 반환한다는 것입니다.

JIT 컴파일러는 프로그램의 최종 결과에 영향을 주지 않는 연산을 제거할 수 있습니다.

따라서 벤치마크에서 연산 결과를 사용하지 않으면 측정하려던 코드 자체가 제거될 수 있습니다.

JMH는 이러한 문제를 줄이도록 설계되어 있지만, 벤치마크 작성자가 올바르게 측정 대상을 구성해야 합니다.

---

### JMH 실행 설정

다음 Gradle 작업을 추가할 수 있습니다.

```groovy
tasks.register('jmh', JavaExec) {
    group = 'benchmarking'

    description = 'Runs JMH benchmarks'

    classpath = sourceSets.main.runtimeClasspath

    mainClass = 'org.openjdk.jmh.Main'

    args = [
        'com.example.benchmark.InliningBenchmark'
    ]
}
```

이제 다음 명령어로 실행할 수 있습니다.

```bash
./gradlew jmh
```

JMH는 Warm-up과 측정 과정을 거쳐 결과를 출력합니다.

출력 형식은 다음과 유사합니다.

```text
Benchmark                              Mode  Cnt  Score  Error  Units

InliningBenchmark.directCalculation     avgt   10   ...    ...  ns/op

InliningBenchmark.separatedCalculation  avgt   10   ...    ...  ns/op
```

여기서 결과값은 실행 환경에 따라 달라지므로 특정 수치를 고정하지 않았습니다.

측정 결과가 유사하게 나타날 수도 있고 차이가 발생할 수도 있습니다.

중요한 것은 **메서드 분리가 성능 개선의 원인이라고 미리 가정하지 않는 것**입니다.

실제 인라이닝 로그와 측정 결과를 함께 확인해야 합니다.

또한 마이크로벤치마크 결과가 곧바로 실제 Spring Boot API의 성능 개선을 의미하지는 않습니다.

실제 서비스에서는 DB, 네트워크, 스레드 경합, GC 등 다른 요소도 영향을 미치기 때문입니다.

---

### JIT의 다른 주요 최적화 기법

### 1. Constant Folding

Constant Folding은 컴파일 시점에 결과를 알 수 있는 상수 연산을 미리 계산하는 최적화입니다.

예를 들어 다음 코드가 있습니다.

```java
public int calculate() {
    return 10 * 20;
}
```

결과는 항상 200입니다.

따라서 최적화 과정에서 개념적으로 다음과 같은 코드로 변환될 수 있습니다.

```java
public int calculate() {
    return 200;
}
```

불필요한 곱셈 연산을 수행하지 않아도 됩니다.

이러한 최적화는 Java 소스 컴파일 단계에서 이미 수행될 수도 있으며, 런타임 JIT 최적화에서도 활용됩니다.

---

### 2. Dead Code Elimination

Dead Code Elimination은 프로그램의 관측 가능한 결과에 영향을 주지 않는 코드를 제거하는 최적화입니다.

예를 들어 다음과 같습니다.

```java
public int calculate(int value) {

    int unused = value * 100;

    return value + 1;
}
```

`unused`는 이후에 사용되지 않습니다.

따라서 최적화 과정에서 불필요한 계산이 제거될 수 있습니다.

개념적으로 다음과 같습니다.

```java
public int calculate(int value) {
    return value + 1;
}
```

이 최적화는 마이크로벤치마크를 작성할 때 특히 주의해야 합니다.

측정하려는 연산 결과를 사용하지 않으면 실제 연산이 제거되어 비정상적으로 빠른 결과가 나타날 수 있습니다.

---

### 3. Escape Analysis

Escape Analysis는 객체가 생성된 범위를 벗어나 다른 곳에서 참조될 가능성이 있는지 분석하는 최적화입니다.

예를 들어 다음 코드를 생각해 보겠습니다.

```java
public int calculate(int x, int y) {

    Point point = new Point(x, y);

    return point.x() + point.y();
}
```

```java
public record Point(int x, int y) {
}
```

`Point` 객체는 `calculate()` 메서드 내부에서만 사용됩니다.

이 객체가 외부로 전달되거나 저장되지 않는다면 JIT 컴파일러가 객체의 실제 할당을 제거할 수 있습니다.

개념적으로 다음과 같은 연산으로 최적화될 수 있습니다.

```java
public int calculate(int x, int y) {
    return x + y;
}
```

이러한 최적화와 관련된 개념이 Scalar Replacement입니다.

객체의 필드값을 개별적인 값으로 다루어 객체 할당을 제거하는 방식입니다.

다만 모든 객체에 이러한 최적화가 적용되는 것은 아닙니다.

실제로 객체가 외부로 전달되거나 최적화 조건을 만족하지 못하면 일반적인 객체 할당이 필요할 수 있습니다.

---

### 4. Deoptimization

JIT 컴파일러는 실제 실행 정보를 바탕으로 최적화합니다.

예를 들어 다음 인터페이스가 있다고 가정하겠습니다.

```java
public interface PaymentProcessor {

    void process();
}
```

구현체가 하나만 사용되고 있다고 가정하겠습니다.

```java
public class CardPaymentProcessor
        implements PaymentProcessor {

    @Override
    public void process() {
        // 카드 결제 처리
    }
}
```

JIT 컴파일러는 특정 호출 지점에서 항상 `CardPaymentProcessor`가 등장한다는 실행 정보를 수집할 수 있습니다.

이 경우 가상 메서드 호출을 더 효율적으로 실행하도록 최적화할 수 있습니다.

그런데 이후 새로운 구현체가 등장합니다.

```java
public class AccountPaymentProcessor
        implements PaymentProcessor {

    @Override
    public void process() {
        // 계좌 결제 처리
    }
}
```

기존 최적화의 가정이 더 이상 유효하지 않을 수 있습니다.

이때 JVM은 최적화된 코드를 계속 잘못 실행하는 것이 아니라 안전한 실행 경로로 전환할 수 있습니다.

이러한 과정을 Deoptimization이라고 합니다.

```text
실행 정보 수집
       |
       v
JIT 최적화
       |
       v
최적화된 코드 실행
       |
       v
기존 가정이 깨짐
       |
       v
Deoptimization
       |
       v
안전한 실행 경로로 전환
```

따라서 JIT 최적화는 한 번 수행되면 영원히 유지되는 고정된 결과가 아닙니다.

실행 중에도 최적화 상태가 변경될 수 있습니다.

---

### 구조

### JVM은 어떻게 프로그램을 실행하는가?

지금까지 살펴본 내용을 전체 흐름으로 연결해 보겠습니다.

```mermaid
flowchart TD
    A["Java Source Code"]

    B["javac"]

    C["Class File"]

    D["Class Loader"]

    E["Loading / Linking / Initialization"]

    F["Runtime Data Areas"]

    G["Interpreter"]

    H["Runtime Profiling"]

    I["Tiered Compilation"]

    J["C1 Compiler"]

    K["C2 Compiler"]

    L["Code Cache"]

    M["CPU"]

    N["Garbage Collector"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F

    F --> G
    G --> H

    H --> I
    I --> J
    I --> K

    J --> L
    K --> L

    G --> M
    L --> M

    F --> N
```

핵심 과정은 다음과 같습니다.

**첫 번째**

Java 소스 코드가 `javac`를 통해 바이트코드로 컴파일됩니다.

**두 번째**

JVM의 Class Loader가 필요한 클래스를 로딩합니다.

**세 번째**

클래스의 연결과 초기화 과정을 수행합니다.

**네 번째**

JVM은 Runtime Data Area에서 실행에 필요한 데이터를 관리합니다.

**다섯 번째**

Interpreter가 바이트코드를 실행합니다.

**여섯 번째**

실행 과정에서 메서드 호출 횟수와 타입 정보 등 다양한 프로파일링 정보를 수집합니다.

**일곱 번째**

필요한 코드를 JIT 컴파일하여 최적화된 기계어를 생성합니다.

**여덟 번째**

생성된 기계어를 Code Cache에서 관리하고 이후 실행에 활용합니다.

**아홉 번째**

Garbage Collector는 더 이상 도달할 수 없는 객체가 차지하는 Heap 메모리를 회수합니다.

이 전체 과정이 Java 애플리케이션이 실행되는 핵심 구조입니다.

---

### Garbage Collector는 무엇을 기준으로 객체를 제거할까?

JVM을 이해할 때 Garbage Collector도 함께 살펴볼 필요가 있습니다.

Garbage Collector는 단순히 오랫동안 사용하지 않은 객체를 제거하는 것이 아닙니다.

중요한 기준은 **객체의 도달 가능성(Reachability)**입니다.

예를 들어 다음 코드가 있습니다.

```java
public void execute() {

    User user = new User("Kim");

    System.out.println(user.getName());
}
```

메서드 실행 중에는 `user` 변수가 객체를 참조합니다.

```text
Stack
  |
  v
user
  |
  v
User Object
```

메서드 실행이 종료되면 해당 지역 변수의 실행 범위도 종료됩니다.

다른 참조가 없다면 객체는 더 이상 도달할 수 없는 상태가 될 수 있습니다.

이 경우 Garbage Collector의 메모리 회수 대상이 됩니다.

반면 다음과 같은 코드를 생각해 보겠습니다.

```java
private static final List<User> USERS = new ArrayList<>();
```

```java
public void register(User user) {
    USERS.add(user);
}
```

`USERS`에 객체를 계속 추가한다면 객체는 계속 참조될 수 있습니다.

개발자가 더 이상 사용하지 않는다고 생각하더라도 참조 관계가 유지되면 GC가 회수하지 못할 수 있습니다.

이러한 상황은 Java에서도 메모리 누수로 이어질 수 있습니다.

따라서 Garbage Collector가 존재한다고 해서 메모리 문제가 완전히 사라지는 것은 아닙니다.

---

### 실무에서의 활용

### JVM을 이해하면 어떤 문제를 해결할 수 있을까?

지금까지 Java의 실행 구조를 살펴보았습니다.

하지만 백엔드 개발자에게 더 중요한 것은 이러한 지식을 실제 서비스 운영에 활용하는 것입니다.

대표적인 상황을 살펴보겠습니다.

---

#### 1. Spring Boot 애플리케이션의 시작 시간이 긴 경우

Spring Boot 애플리케이션을 실행할 때는 다양한 초기화 작업이 발생합니다.

예를 들어 다음과 같습니다.

```text
JVM 시작
   |
   v
클래스 로딩
   |
   v
Spring ApplicationContext 생성
   |
   v
Bean Definition 처리
   |
   v
Bean 생성 및 초기화
   |
   v
내장 웹 서버 시작
   |
   v
요청 처리 준비 완료
```

이 과정에서 JVM의 클래스 로딩과 초기화 비용이 발생합니다.

또한 Spring Framework의 Bean 생성과 의존성 주입, 프록시 생성 등의 비용도 발생합니다.

따라서 애플리케이션 시작 시간이 길다고 해서 JIT 컴파일러만 문제라고 판단해서는 안 됩니다.

다음 항목을 구분해 분석해야 합니다.

| 구분 | 확인할 내용 |
|---|---|
| JVM 시작 비용 | 런타임 초기화 |
| 클래스 로딩 비용 | 클래스 로딩과 초기화 |
| Spring 초기화 비용 | Bean 생성과 의존성 구성 |
| 외부 연결 비용 | DB 및 외부 서비스 연결 |
| JIT 비용 | 실행 중 컴파일과 최적화 |
| 애플리케이션 초기화 | 캐시 적재 및 데이터 준비 |

---

#### 2. 실행 직후와 일정 시간이 지난 뒤의 성능이 다른 경우

Java 애플리케이션에서는 실행 직후와 충분한 시간이 지난 뒤의 성능이 다를 수 있습니다.

대표적인 이유 중 하나가 JIT Warm-up입니다.

```text
애플리케이션 시작
       |
       v
초기 실행
       |
       v
프로파일링 정보 수집
       |
       v
JIT 컴파일
       |
       v
최적화된 코드 실행
```

이러한 이유로 부하 테스트를 수행할 때도 Warm-up 구간을 고려하는 것이 좋습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
첫 번째 요청

150ms
```

```text
반복 요청 후

30ms
```

이 차이가 발생했다고 해서 반드시 JIT 최적화 때문인 것은 아닙니다.

다음 요소들도 영향을 줄 수 있습니다.

- 데이터베이스 커넥션 풀 초기화
- Redis 캐시 적재
- 클래스 로딩
- JPA 관련 초기화
- OS 파일 캐시
- JIT Warm-up

따라서 성능 분석에서는 애플리케이션의 초기 상태와 충분히 실행된 상태를 구분해야 합니다.

---

#### 3. Java 메서드를 분리할 때 JIT 성능을 과도하게 걱정하지 않는다

다음 두 메서드를 생각해 보겠습니다.

```java
public int calculate(int value) {
    return value * 2 + 10;
}
```

```java
public int calculate(int value) {
    return addTen(multiplyTwo(value));
}
```

두 번째 코드가 도메인 의도와 책임을 더 명확하게 표현한다면 메서드를 분리할 수 있습니다.

JIT 컴파일러는 이러한 메서드를 인라이닝할 수 있기 때문입니다.

하지만 메서드를 분리했다고 반드시 더 빠르게 실행되는 것은 아닙니다.

따라서 실무에서는 다음 순서를 고려하는 것이 좋습니다.

```text
명확한 코드 작성
       |
       v
실제 성능 측정
       |
       v
병목 구간 식별
       |
       v
필요한 부분 최적화
       |
       v
성능 재검증
```

성능 문제가 발생하지 않은 코드까지 JIT 최적화를 이유로 복잡하게 만드는 것은 적절하지 않을 수 있습니다.

---

#### 4. Heap 사용량과 전체 프로세스 메모리 사용량을 구분한다

Spring Boot 애플리케이션을 컨테이너 환경에서 실행한다고 가정하겠습니다.

다음과 같이 Heap 크기를 설정했습니다.

```bash
java -Xms512m -Xmx2g -jar app.jar
```

여기서 `-Xmx2g`는 Java Heap의 최대 크기를 설정합니다.

하지만 JVM 프로세스 전체 메모리가 반드시 2GB 이하로 제한된다는 의미는 아닙니다.

JVM은 Heap 외에도 다양한 메모리를 사용합니다.

```text
JVM Process Memory
        |
        |-- Java Heap
        |
        |-- Metaspace
        |
        |-- Code Cache
        |
        |-- Thread Stacks
        |
        |-- GC 관련 메모리
        |
        └-- Native Memory
```

따라서 컨테이너의 메모리 사용량이 증가했을 때 Heap만 확인하면 원인을 놓칠 수 있습니다.

이때 Native Memory Tracking을 활용할 수 있습니다.

---

#### 5. Native Memory Tracking으로 JVM 메모리 확인하기

Native Memory Tracking은 HotSpot JVM의 네이티브 메모리 사용량을 추적하는 기능입니다.

다음 옵션으로 애플리케이션을 실행할 수 있습니다.

```bash
java \
  -XX:NativeMemoryTracking=summary \
  -jar app.jar
```

이 옵션은 JVM이 관리하는 네이티브 메모리 사용량을 추적하도록 설정합니다.

다만 NMT는 일부 성능과 메모리 오버헤드를 발생시킬 수 있습니다.

실행 중인 Java 프로세스의 PID를 확인한 후 다음 명령을 사용할 수 있습니다.

```bash
jcmd <PID> VM.native_memory summary
```

예를 들어 PID가 12345라면 다음과 같습니다.

```bash
jcmd 12345 VM.native_memory summary
```

출력에는 다음과 같은 영역의 정보가 포함될 수 있습니다.

```text
Java Heap

Class

Thread

Code

GC

Compiler
```

이 정보를 이용하면 Heap 외의 JVM 내부 메모리 사용량을 분석할 수 있습니다.

다만 NMT가 프로세스의 모든 네이티브 메모리 할당을 추적하는 것은 아닙니다.

JVM 외부의 네이티브 라이브러리에서 발생한 할당 등은 별도 분석이 필요할 수 있습니다.

---

#### 6. Code Cache 문제를 확인한다

JIT 컴파일된 코드는 Code Cache에서 관리됩니다.

따라서 Code Cache가 부족하면 JIT 컴파일 동작에 영향을 줄 수 있습니다.

대표적으로 다음과 같은 상황을 확인할 수 있습니다.

```text
Code Cache 사용량 증가
        |
        v
사용 가능한 Code Cache 부족
        |
        v
JIT 컴파일에 영향
        |
        v
성능 저하 가능성
```

다음 명령어로 관련 정보를 확인할 수 있습니다.

```bash
jcmd <PID> Compiler.codecache
```

이 명령은 실행 중인 HotSpot JVM의 Code Cache 정보를 확인하는 데 사용할 수 있습니다.

실제 지원되는 진단 명령은 JVM 버전에 따라 달라질 수 있습니다.

따라서 다음 명령으로 지원 목록을 확인할 수 있습니다.

```bash
jcmd <PID> help
```

Code Cache 문제가 발생했다고 무조건 크기부터 늘리기보다는 실제 사용량과 컴파일 상태를 확인하는 것이 좋습니다.

---

#### 7. CPU 사용률이 높을 때 JIT와 GC를 구분한다

CPU 사용률이 높다고 가정하겠습니다.

원인은 여러 가지일 수 있습니다.

```text
JIT Compilation

Garbage Collection

비즈니스 로직 연산

무한 루프

과도한 직렬화

암호화 연산

스레드 경합
```

따라서 CPU 사용률이라는 하나의 지표만으로 원인을 판단하기 어렵습니다.

예를 들어 JIT 컴파일러는 실행 중 코드 최적화를 위해 CPU 자원을 사용합니다.

Garbage Collector 역시 메모리 회수 과정에서 CPU를 사용할 수 있습니다.

반면 애플리케이션의 실제 계산 작업이 CPU를 많이 사용할 수도 있습니다.

이러한 문제를 구분하려면 Java Flight Recorder를 활용할 수 있습니다.

---

#### 8. Java Flight Recorder로 실행 정보 분석하기

Java Flight Recorder(JFR)는 Java 애플리케이션의 실행 정보를 기록하는 기능입니다.

예를 들어 다음과 같은 정보를 분석할 수 있습니다.

- CPU 사용량
- 메서드 실행 정보
- 객체 할당
- Garbage Collection
- 스레드 동작
- JVM 내부 이벤트

다음 옵션으로 애플리케이션을 실행할 수 있습니다.

```bash
java \
  -XX:StartFlightRecording=filename=recording.jfr,duration=60s,settings=profile \
  -jar app.jar
```

각 설정의 의미는 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| `filename=recording.jfr` | 기록 파일 경로 |
| `duration=60s` | 기록 시간 |
| `settings=profile` | 프로파일링 중심 설정 |

실행이 완료되면 JFR 파일이 생성됩니다.

이 파일은 JDK Mission Control 등의 도구로 분석할 수 있습니다.

운영 환경에서는 JFR 기록의 저장 공간과 성능 오버헤드, 민감정보 포함 가능성 등을 고려해야 합니다.

JFR은 특정 메서드가 실제로 CPU 시간을 많이 소비하는지, GC가 어느 정도 영향을 미치는지 분석하는 데 도움이 됩니다.

---

#### 9. JIT 최적화와 DB 병목을 구분한다

Spring Boot 서비스에서 API 응답 시간이 2초라고 가정하겠습니다.

그런데 해당 API의 내부 실행 시간을 분석해 보니 다음과 같았습니다.

```text
Controller

5ms
```

```text
Service

10ms
```

```text
Database Query

1,900ms
```

이 경우 Java 메서드를 인라이닝하거나 JIT 옵션을 조정하는 것이 주요 해결 방법은 아닐 가능성이 높습니다.

가장 큰 병목은 DB 쿼리입니다.

따라서 다음 사항을 먼저 확인하는 것이 좋습니다.

```text
실행 계획

인덱스

불필요한 테이블 스캔

N+1 문제

커넥션 풀 대기

락 경합
```

**JVM 최적화는 실제 병목이 JVM 내부 연산에 있을 때 검토해야 효과적입니다.**

모든 성능 문제를 JIT 컴파일러로 해결하려고 해서는 안 됩니다.

---

#### 10. JVM 버전 변경 시 성능을 다시 검증한다

같은 Java 코드라도 JVM 버전이 달라지면 실행 성능이 달라질 수 있습니다.

그 이유는 JVM 내부 구현이 지속적으로 개선되기 때문입니다.

예를 들어 다음과 같은 요소가 변경될 수 있습니다.

```text
JIT Compiler

Garbage Collector

Memory Management

Class Loading

Runtime Libraries
```

따라서 Java 17에서 Java 21 또는 더 높은 버전으로 변경할 때는 단순히 컴파일과 실행이 성공하는지만 확인해서는 충분하지 않을 수 있습니다.

실제 서비스의 응답 시간과 CPU 사용량, 메모리 사용량, GC 지표 등을 함께 비교하는 것이 좋습니다.

---

#### 11. 컨테이너 환경에서는 JVM과 OS의 메모리 관점을 함께 확인한다

Docker나 Kubernetes 환경에서는 JVM이 사용하는 메모리와 컨테이너의 메모리 제한이 서로 영향을 줍니다.

예를 들어 Heap을 다음과 같이 설정했다고 가정하겠습니다.

```bash
java -Xmx2g -jar app.jar
```

그런데 컨테이너의 메모리 제한도 2GB라면 어떻게 될까요?

Heap 외에도 Metaspace, Thread Stack, Code Cache 등의 메모리가 필요합니다.

따라서 프로세스 전체 메모리 사용량이 컨테이너 제한을 초과할 수 있습니다.

이 경우 Java Heap에서 `OutOfMemoryError`가 발생하기 전에 운영체제나 컨테이너 환경에서 프로세스를 종료할 수도 있습니다.

따라서 컨테이너 환경에서는 다음 값을 함께 확인해야 합니다.

```text
Heap Size

Native Memory

Thread Count

Metaspace

Code Cache

Container Memory Limit
```

Heap 크기만 크게 설정하는 것이 항상 좋은 선택은 아닙니다.

---

#### 12. JVM 성능 튜닝은 측정 결과를 기준으로 수행한다

JVM에는 다양한 옵션이 존재합니다.

예를 들어 다음과 같은 옵션입니다.

```bash
-Xms
```

```bash
-Xmx
```

```bash
-Xint
```

```bash
-XX:+PrintCompilation
```

```bash
-XX:TieredStopAtLevel=1
```

```bash
-XX:ReservedCodeCacheSize
```

이 옵션들은 서로 다른 목적을 가집니다.

| 옵션 | 목적 |
|---|---|
| `-Xms` | 초기 Heap 크기 설정 |
| `-Xmx` | 최대 Heap 크기 설정 |
| `-Xint` | 인터프리터 전용 실행 |
| `-XX:+PrintCompilation` | JIT 컴파일 로그 출력 |
| `-XX:TieredStopAtLevel=1` | HotSpot 컴파일 수준 제한 |
| `-XX:ReservedCodeCacheSize` | Code Cache 크기 설정 |

중요한 것은 옵션을 많이 사용하는 것이 아닙니다.

실제 문제가 무엇인지 확인하고 필요한 옵션을 선택해야 합니다.

특히 JIT 컴파일 수준을 제한하거나 인터프리터 모드로 실행하는 설정은 실험과 진단 목적으로 사용할 수 있지만, 일반적인 운영 환경에서 무조건 성능을 개선하는 옵션은 아닙니다.

---

### JVM을 이해할 때 자주 발생하는 오해

지금까지의 내용을 바탕으로 혼동하기 쉬운 개념을 정리하겠습니다.

| 오해 | 정확한 이해 |
|---|---|
| Java는 인터프리터 언어다 | Java는 바이트코드 컴파일과 인터프리터, JIT 컴파일을 함께 활용할 수 있다. |
| JVM은 메모리 관리만 담당한다 | JVM은 클래스 로딩, 실행, JIT 최적화, 메모리 관리 등을 수행한다. |
| 모든 Java 코드는 JIT 컴파일된다 | 일부 코드는 인터프리터로만 실행될 수 있다. |
| JIT는 메서드 호출 횟수만 확인한다 | 메서드 호출, 반복 실행, 프로파일링 정보 등 다양한 요소를 활용한다. |
| 반복문이 메서드 호출보다 항상 우선이다 | OSR과 컴파일 정책이 존재하지만 고정된 단일 우선순위로 설명할 수 없다. |
| 메서드를 분리하면 더 빠르다 | 실제 인라이닝과 최적화 결과에 따라 달라진다. |
| `new`를 사용하면 반드시 Heap에 객체가 생성된다 | JVM의 의미론적 모델에서는 Heap 객체지만 JIT가 할당을 제거할 수 있다. |
| Method Area와 Metaspace는 동일하다 | Method Area는 명세상의 논리적 개념이고 Metaspace는 HotSpot 구현 영역이다. |
| 모든 문자열 상수는 Method Area에 저장된다 | 런타임 상수 풀과 실제 `String` 객체의 저장 구조를 구분해야 한다. |
| GC가 있으므로 메모리 누수가 발생하지 않는다 | 참조가 유지되는 객체는 GC가 회수하지 못할 수 있다. |
| `-Xmx`는 JVM 프로세스 전체 메모리 제한이다 | Heap 최대 크기를 설정하며 다른 메모리 사용량은 별도로 존재한다. |
| 코드 실행 시간이 한 번 빨랐으면 최적화가 잘된 것이다 | 반복 측정과 JIT Warm-up, GC 등의 영향을 검증해야 한다. |

이러한 개념을 명확하게 구분하면 JVM 내부 동작을 더 정확하게 이해할 수 있습니다.

---

### 정리

Java 프로그램은 개발자가 작성한 소스 코드를 CPU가 직접 실행하는 구조가 아닙니다.

일반적으로 Java 컴파일러와 JVM을 거쳐 실행됩니다.

먼저 개발자는 `.java` 파일에 Java 코드를 작성합니다.

이 코드는 `javac` 컴파일러에 의해 `.class` 파일로 변환됩니다.

`.class` 파일에는 JVM이 실행할 수 있는 바이트코드와 클래스 메타데이터가 포함됩니다.

JVM은 Class Loader를 이용하여 필요한 클래스를 로딩합니다.

이후 클래스의 연결과 초기화 과정을 수행합니다.

프로그램 실행에 필요한 데이터는 Runtime Data Area에서 관리됩니다.

대표적으로 Heap, Method Area, JVM Stack, PC Register 등이 존재합니다.

여기서 Heap은 객체와 배열을 저장하는 영역입니다.

JVM Stack은 스레드별로 메서드 실행 프레임을 관리합니다.

Method Area는 클래스 관련 정보를 관리하는 논리적인 영역입니다.

실제 HotSpot에서는 Metaspace와 Code Cache 등의 구체적인 구현 영역을 사용합니다.

클래스 로딩과 초기화가 이루어진 뒤 바이트코드는 Execution Engine을 통해 실행됩니다.

HotSpot은 인터프리터와 JIT 컴파일러를 함께 활용할 수 있습니다.

인터프리터는 바이트코드를 실행합니다.

JIT 컴파일러는 실제 실행 정보를 바탕으로 일부 바이트코드를 최적화된 기계어로 컴파일합니다.

이 과정에서 메서드 호출 횟수와 반복문의 실행 정보, 호출 지점의 타입 정보 등이 활용될 수 있습니다.

대표적인 최적화 기법에는 다음과 같은 것들이 있습니다.

```text
Method Inlining

Constant Folding

Dead Code Elimination

Escape Analysis

Scalar Replacement

Loop Optimization
```

특히 Method Inlining은 메서드 호출 위치에 메서드 본문을 삽입하여 호출 비용을 줄이고 추가적인 최적화를 가능하게 하는 기법입니다.

하지만 메서드를 여러 개로 분리했다고 무조건 성능이 좋아지는 것은 아닙니다.

JIT 컴파일러가 실제로 인라이닝을 수행하는지, 어떤 기계어가 생성되는지, 실행 환경에서 어떤 결과가 나타나는지에 따라 달라집니다.

따라서 성능을 개선하려면 먼저 코드를 명확하게 작성하고 실제 병목을 측정해야 합니다.

그다음 필요한 부분에 최적화를 적용하고 다시 검증해야 합니다.

전체 과정을 다시 정리하면 다음과 같습니다.

```text
Java Source Code (.java)
          |
          v
     javac Compiler
          |
          v
Java Bytecode (.class)
          |
          v
      Class Loader
          |
          v
Loading / Linking / Initialization
          |
          v
     Runtime Data Area
          |
          v
     Execution Engine
          |
          +--------------------+
          |                    |
          v                    v
     Interpreter          JIT Compiler
          |                    |
          |                    v
          |              Native Machine Code
          |                    |
          |                    v
          |                Code Cache
          |                    |
          +----------+---------+
                     |
                     v
                    CPU
```

JVM을 이해하는 것은 단순히 Java의 실행 과정을 아는 것에서 끝나지 않습니다.

실제 백엔드 애플리케이션에서 발생하는 다양한 성능 문제를 분석할 수 있는 기반이 됩니다.

예를 들어 Spring Boot의 시작 시간이 긴 이유를 분석할 수 있습니다.

애플리케이션 실행 직후와 일정 시간이 지난 뒤의 성능 차이를 이해할 수 있습니다.

Heap 메모리와 전체 JVM 프로세스 메모리를 구분할 수 있습니다.

또한 JIT 컴파일 로그와 JFR을 이용해 실제 실행 상태를 분석할 수 있습니다.

결국 Java 개발자에게 중요한 것은 JVM의 모든 내부 구현을 암기하는 것이 아닙니다.

**작성한 Java 코드가 JVM에서 어떻게 실행되고, 어떤 조건에서 최적화되며, 실제 성능에 어떤 영향을 미치는지 이해하는 것입니다.**

이러한 이해를 바탕으로 코드를 작성하면 성능과 유지보수성을 함께 고려하는 설계를 할 수 있습니다.

#### 한 줄 요약

**Java는 `javac`로 소스 코드를 바이트코드로 컴파일하고, JVM은 Class Loader와 Runtime Data Area를 이용해 실행 환경을 구성한 뒤 Interpreter와 JIT Compiler로 코드를 실행한다. HotSpot의 JIT 컴파일러는 실제 실행 정보를 바탕으로 자주 실행되는 코드를 기계어로 컴파일하고 Inlining, Escape Analysis 등의 최적화를 수행하지만, 성능 개선 여부는 실제 실행 환경에서 측정하여 검증해야 한다.**

---

### 참고 문서

JVM의 실행 구조와 JIT 컴파일러의 내부 동작은 구현과 JDK 버전에 따라 달라질 수 있습니다. 다음 공식 문서를 기준으로 주요 개념을 확인할 수 있습니다.

| 문서 | 주요 내용 |
|---|---|
| JVM Specification Chapter 2 | JVM 구조, Runtime Data Area, Stack Frame |
| JVM Specification Chapter 5 | 클래스 로딩, 연결, 초기화 |
| Oracle javac | Java 소스 코드 컴파일 |
| Oracle javap | 클래스 파일과 바이트코드 분석 |
| OpenJDK Tiered Compilation | Interpreter, C1, C2, OSR |
| HotSpot Performance Enhancements | JIT 최적화와 Code Cache |
| OpenJDK JMH | Java 마이크로벤치마크 |
| Oracle JVM Benchmarking | 잘못된 성능 측정과 JIT 최적화의 영향 |

- [JVM Specification - JVM 구조](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html)
- [JVM Specification - 클래스 로딩과 초기화](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-5.html)
- [Oracle - javac](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html?utm_source=chatgpt.com)
- [Oracle - javap](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javap.html?utm_source=chatgpt.com)
- [Microsoft - HotSpot Tiered Compilation](https://devblogs.microsoft.com/java/how-tiered-compilation-works-in-openjdk/?utm_source=chatgpt.com)
- [Oracle - HotSpot Performance Enhancements](https://docs.oracle.com/en/java/javase/25/vm/java-hotspot-virtual-machine-performance-enhancements.html?utm_source=chatgpt.com)
- [OpenJDK - JMH](https://github.com/openjdk/jmh/?utm_source=chatgpt.com)
- [Oracle - JVM Benchmarking Pitfalls](https://www.oracle.com/technical-resources/articles/java/architect-benchmarking.html?utm_source=chatgpt.com)
