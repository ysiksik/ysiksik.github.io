---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 정콩이의 왜 Spring Boot에서 .env를수정하면 앱을 다시 띄워야 할까?
date: '2026-12-11 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 정콩이의 왜 Spring Boot에서 .env를수정하면 앱을 다시 띄워야 할까?
[https://youtu.be/arRGTTcOxKc?si=ObsOXUpTiVS2rgz0](https://youtu.be/arRGTTcOxKc?si=ObsOXUpTiVS2rgz0)

# 정콩이의 왜 Spring Boot에서 .env를수정하면 앱을 다시 띄워야 할까?
* toc
{:toc}

---


### Spring Boot에서 .env를 수정하면 왜 재시작해야 할까? - OS 환경 변수, JVM, PropertySource, Docker와 동적 설정 갱신

Spring Boot 애플리케이션을 개발하다 보면 환경 변수를 변경해야 하는 상황이 자주 발생합니다.

예를 들어 카카오 로그인을 구현하고 있다고 가정하겠습니다.

OAuth2 로그인 과정에서는 인증이 완료된 후 사용자를 다시 애플리케이션으로 이동시키기 위한 Redirect URI가 사용됩니다.

그런데 카카오 개발자 설정에 등록된 Redirect URI와 백엔드 애플리케이션에서 사용하는 Redirect URI가 다르다면 로그인이 실패할 수 있습니다.

이 문제를 해결하기 위해 다음과 같은 환경 설정을 변경했다고 가정하겠습니다.

```dotenv
KAKAO_REDIRECT_URI=http://localhost:8080/login/oauth2/code/kakao
```

기존 Redirect URI가 잘못되어 있었다면 새로운 값으로 수정하면 됩니다.

하지만 `.env` 파일을 수정하는 것만으로는 실행 중인 Spring Boot 애플리케이션에 변경 사항이 반영되지 않을 수 있습니다.

개발자는 결국 다음 작업을 수행하게 됩니다.

```text
.env 수정
    |
    v
Spring Boot 종료
    |
    v
Spring Boot 재실행
    |
    v
변경된 설정 적용
```

그런데 여기서 의문이 생깁니다.

**왜 `.env` 파일의 값만 변경했는데 애플리케이션을 다시 실행해야 할까요?**

파일은 이미 수정했습니다.

애플리케이션이 해당 파일을 다시 읽으면 되는 것 아닐까요?

더 나아가 다음과 같은 질문도 생각해 볼 수 있습니다.

**Spring Boot는 `.env` 파일을 언제 읽을까요?**

**Docker 컨테이너에서 실행하고 있다면 `docker restart`만으로 변경 사항을 적용할 수 있을까요?**

**이미 실행 중인 JVM의 환경 변수는 변경할 수 없을까요?**

**운영 환경에서 설정이 변경될 때마다 애플리케이션을 중단해야 할까요?**

이 질문에 답하려면 `.env` 파일과 운영체제 환경 변수, JVM, Spring Boot의 설정 관리 방식을 구분해야 합니다.

특히 다음 네 가지 개념을 이해하는 것이 중요합니다.

| 개념 | 역할 |
|---|---|
| `.env` 파일 | 환경 설정을 텍스트로 저장하는 파일 |
| OS Environment Variable | 프로세스에 전달되는 환경 변수 |
| JVM `System.getenv()` | Java에서 프로세스 환경 변수에 접근하는 API |
| Spring `Environment` | 여러 설정 소스를 통합하여 프로퍼티를 제공하는 추상화 |

여기에 Docker를 사용한다면 한 가지가 더 추가됩니다.

**컨테이너를 생성할 때 환경 설정이 어떻게 전달되는가?**

이번 글에서는 이러한 과정을 운영체제부터 Docker, Spring Boot 내부 구조까지 순서대로 살펴보겠습니다.

---

### 개념

#### .env 파일이란?

`.env` 파일은 환경 설정을 `KEY=VALUE` 형태로 저장하는 텍스트 파일입니다.

예를 들어 다음과 같습니다.

```dotenv
DB_URL=jdbc:mysql://localhost:3306/example
DB_USERNAME=app_user
DB_PASSWORD=example-password

KAKAO_CLIENT_ID=example-client-id
KAKAO_REDIRECT_URI=http://localhost:8080/login/oauth2/code/kakao

APP_MESSAGE=hello
```

이 파일은 애플리케이션의 실행 환경에 따라 달라지는 값을 관리하는 데 사용할 수 있습니다.

예를 들어 개발 환경과 운영 환경에서는 다음 설정이 다를 수 있습니다.

| 설정 | 개발 환경 | 운영 환경 |
|---|---|---|
| DB 주소 | localhost | 운영 DB 주소 |
| 로그 레벨 | DEBUG | INFO |
| OAuth Redirect URI | localhost | 실제 서비스 도메인 |
| 외부 API 주소 | 테스트 서버 | 운영 서버 |
| 기능 활성화 | 개발용 설정 | 운영 정책 |

이러한 값을 코드에 직접 작성하면 환경이 변경될 때마다 소스 코드를 수정해야 할 수 있습니다.

따라서 실행 환경별 설정을 코드와 분리해서 관리하는 것이 일반적입니다.

하지만 여기서 중요한 사실이 있습니다.

**`.env`는 특별한 운영체제 파일 형식이 아닙니다.**

운영체제가 `.env`라는 파일을 자동으로 찾아 읽어 주는 것은 아닙니다.

또한 Java나 Spring Boot가 언제나 `.env`를 자동으로 읽는 것도 아닙니다.

어떤 프로그램이 해당 파일을 읽고, 어떤 방식으로 애플리케이션에 전달하는지에 따라 동작이 결정됩니다.

---

### Spring Boot는 .env 파일을 자동으로 읽을까?

먼저 가장 많이 혼동하는 부분부터 살펴보겠습니다.

**기본적인 Spring Boot 애플리케이션은 프로젝트 루트에 있는 `.env` 파일을 자동으로 읽지 않습니다.**

Spring Boot는 기본적으로 다음과 같은 설정 소스를 지원합니다.

```text
application.properties

application.yml

OS 환경 변수

Java System Properties

Command-line Arguments

외부 설정 파일
```

여기에 추가 라이브러리나 IDE 설정을 사용하면 `.env` 파일을 읽도록 구성할 수 있습니다.

예를 들어 다음과 같은 경우입니다.

| 실행 방식 | `.env` 처리 방식 |
|---|---|
| 기본 Spring Boot 실행 | `.env` 자동 로딩 없음 |
| IntelliJ 환경 변수 설정 | IDE가 환경 변수를 프로세스에 전달 |
| dotenv 관련 라이브러리 사용 | 라이브러리가 `.env`를 읽어 설정 제공 |
| Shell에서 `.env` 로딩 | Shell이 값을 읽어 자식 프로세스에 전달 |
| Docker `--env-file` | Docker가 파일을 읽어 컨테이너 환경 변수 구성 |
| Docker Compose `env_file` | Compose가 파일 내용을 컨테이너 환경 변수로 전달 |
| Spring Boot `spring.config.import` | 지정한 파일을 설정 소스로 읽을 수 있음 |

따라서 다음 두 문장은 구분해야 합니다.

> Spring Boot는 환경 변수를 읽을 수 있다.

이 문장은 맞습니다.

반면 다음 문장은 일반적으로 맞지 않습니다.

> Spring Boot는 프로젝트의 `.env` 파일을 항상 자동으로 읽는다.

이 차이를 이해하면 설정이 어디에서 고정되는지도 더 정확하게 파악할 수 있습니다.

---

### 왜 사용하는가?

#### 환경 설정을 코드와 분리하기 위해

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
public class KakaoOAuthService {

    private static final String REDIRECT_URI =
            "http://localhost:8080/login/oauth2/code/kakao";
}
```

이 구조에서는 Redirect URI가 코드에 직접 작성되어 있습니다.

운영 환경에서는 다른 Redirect URI를 사용해야 할 수 있습니다.

이러한 값을 변경하기 위해 코드를 수정하고 다시 빌드하는 것은 번거롭습니다.

대신 다음처럼 설정을 분리할 수 있습니다.

```yaml
oauth:
  kakao:
    redirect-uri: ${KAKAO_REDIRECT_URI}
```

이제 애플리케이션은 `KAKAO_REDIRECT_URI`라는 설정을 외부에서 주입받을 수 있습니다.

개발 환경에서는 다음 값을 사용할 수 있습니다.

```dotenv
KAKAO_REDIRECT_URI=http://localhost:8080/login/oauth2/code/kakao
```

운영 환경에서는 다음 값을 사용할 수 있습니다.

```dotenv
KAKAO_REDIRECT_URI=https://example.com/login/oauth2/code/kakao
```

이렇게 하면 동일한 애플리케이션 코드를 서로 다른 환경에서 실행할 수 있습니다.

중요한 것은 설정 변경이 **애플리케이션을 다시 빌드해야 한다는 의미는 아니라는 점**입니다.

이미 빌드된 JAR 파일이나 Docker 이미지를 새로운 환경 설정과 함께 실행할 수 있습니다.

다만 새로운 설정을 실행 중인 애플리케이션에 반영하려면 별도의 과정이 필요합니다.

---

### 구조

#### 환경 변수가 Spring Boot까지 전달되는 전체 과정

먼저 전체 구조를 살펴보겠습니다.

Shell에서 환경 변수를 전달하여 Spring Boot 애플리케이션을 실행하는 상황입니다.

```mermaid
flowchart TD
    A[".env 파일"]

    B["Shell"]

    C["환경 변수 Export"]

    D["운영체제의 프로세스 실행"]

    E["Java 프로세스 환경"]

    F["JVM System.getenv"]

    G["Spring Environment"]

    H["PropertySource"]

    I["@Value / @ConfigurationProperties"]

    J["Spring Bean"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
    I --> J
```

이 과정을 크게 네 단계로 나눌 수 있습니다.

| 단계 | 동작 |
|---|---|
| 1 | Shell이 `.env` 파일을 읽고 변수를 설정 |
| 2 | 새로운 Java 프로세스를 실행하면서 환경 변수를 전달 |
| 3 | JVM이 프로세스 환경 변수에 접근할 수 있도록 초기화 |
| 4 | Spring Boot가 환경 변수를 PropertySource에 포함하고 Bean을 구성 |

핵심은 이 과정이 일반적으로 **애플리케이션 시작 시점에 이루어진다는 점**입니다.

이제 각각의 단계를 자세히 살펴보겠습니다.

---

### 1. Shell은 .env 파일을 어떻게 읽을까?

먼저 다음과 같은 파일을 생성하겠습니다.

#### .env

```dotenv
APP_MESSAGE=db-a
```

이제 Shell에서 해당 파일을 읽어 환경 변수를 설정해 보겠습니다.

```bash
set -a
source ./.env
set +a
```

각 명령어의 의미는 다음과 같습니다.

| 명령어 | 의미 |
|---|---|
| `set -a` | 이후 설정되는 Shell 변수를 자동으로 Export |
| `source ./.env` | 현재 Shell에서 `.env` 파일의 내용을 실행 |
| `set +a` | 자동 Export 설정 해제 |

이렇게 하면 `.env`의 `APP_MESSAGE`가 현재 Shell에서 환경 변수로 설정됩니다.

다음 명령어로 확인할 수 있습니다.

```bash
echo "$APP_MESSAGE"
```

실행 결과는 다음과 같습니다.

```text
db-a
```

여기서 중요한 것은 `source`만 사용한다고 모든 변수가 반드시 자식 프로세스로 전달되는 것은 아니라는 점입니다.

Shell 변수와 환경 변수는 구분됩니다.

예를 들어 다음 코드는 일반적인 Shell 변수를 설정합니다.

```bash
APP_MESSAGE=db-a
```

반면 다음 코드는 변수를 자식 프로세스에 전달할 수 있도록 Export합니다.

```bash
export APP_MESSAGE=db-a
```

따라서 `.env` 파일을 읽어 Java 애플리케이션에 전달하려면 환경 변수로 Export하는 과정이 필요할 수 있습니다.

또한 `source`는 단순한 텍스트 파서가 아니라 Shell 명령을 실행합니다.

따라서 신뢰할 수 없는 `.env` 파일을 무분별하게 `source`하는 것은 위험할 수 있습니다.

Docker의 `--env-file`과 Shell의 `source`는 파일을 처리하는 방식도 완전히 같지 않습니다.

---

### 2. Java 프로세스가 실행될 때 환경 변수는 어떻게 전달될까?

이제 환경 변수를 설정한 상태에서 Java 애플리케이션을 실행한다고 가정하겠습니다.

```bash
java -jar app.jar
```

운영체제는 새로운 프로그램이 실행될 때 해당 프로세스에 필요한 실행 환경을 구성합니다.

Linux에서는 이 과정과 관련된 대표적인 시스템 콜이 `execve()`입니다.

시그니처는 다음과 같습니다.

```c
int execve(
    const char *pathname,
    char *const argv[],
    char *const envp[]
);
```

각 인자의 의미를 살펴보겠습니다.

| 인자 | 의미 |
|---|---|
| `pathname` | 실행할 프로그램의 경로 |
| `argv` | 프로그램에 전달할 명령행 인자 |
| `envp` | 프로그램에 전달할 환경 변수 목록 |

여기서 가장 중요한 인자는 `envp`입니다.

`envp`는 새로운 프로그램에 전달되는 환경 변수 목록입니다.

개념적으로 다음과 같은 값이 포함될 수 있습니다.

```text
APP_MESSAGE=db-a

JAVA_HOME=/usr/lib/jvm/...

PATH=/usr/bin:/bin
```

부모 프로세스가 이러한 환경을 준비하고 새로운 프로그램을 실행하면 운영체제는 전달받은 환경 변수 정보를 새 프로그램의 실행 환경에 구성합니다.

여기서 중요한 부분이 있습니다.

**`execve()`가 `.env` 파일의 위치를 전달받아 직접 읽는 것은 아닙니다.**

`execve()`는 호출자가 전달한 `envp`를 사용합니다.

즉, 다음 두 과정은 서로 다릅니다.

```text
.env 파일 읽기

→ Shell 또는 Docker 등의 책임
```

```text
새 프로그램에 환경 변수 전달

→ 프로세스 실행 과정의 책임
```

이 구분을 이해해야 `.env` 파일을 수정해도 실행 중인 프로세스의 환경 변수가 변경되지 않는 이유를 정확히 이해할 수 있습니다.

---

### 3. 실행 중인 프로세스의 환경 변수는 왜 변경되지 않을까?

다음 상황을 생각해 보겠습니다.

처음 `.env` 파일에는 다음 값이 있습니다.

```dotenv
APP_MESSAGE=db-a
```

Shell이 해당 값을 읽고 Java 프로세스를 실행했습니다.

```text
Java Process

PID = 1000

APP_MESSAGE = db-a
```

이제 `.env` 파일을 수정하겠습니다.

```dotenv
APP_MESSAGE=db-b
```

파일의 내용은 변경되었습니다.

하지만 이미 실행 중인 Java 프로세스는 어떻게 될까요?

```text
Java Process

PID = 1000

APP_MESSAGE = db-a
```

여전히 기존 값을 가지고 있습니다.

왜 그럴까요?

새로운 프로세스를 실행할 때 전달한 환경 변수와 디스크에 저장된 `.env` 파일은 별개이기 때문입니다.

```mermaid
flowchart TD
    A[".env 파일: db-a"]

    B["Java Process 생성"]

    C["프로세스 환경 변수: db-a"]

    D[".env 파일 수정: db-b"]

    E["실행 중인 Java Process"]

    F["여전히 db-a 사용"]

    A --> B
    B --> C

    C --> E

    D --> E
    E --> F
```

운영체제는 `.env` 파일을 지속적으로 감시하면서 실행 중인 모든 프로세스의 환경 변수를 자동으로 수정하지 않습니다.

따라서 `.env` 파일을 변경했다고 해서 기존 프로세스의 환경 변수가 자동으로 바뀌지는 않습니다.

이것이 첫 번째 핵심 원리입니다.

**실행 중인 프로세스가 사용하는 환경 변수와 원본 `.env` 파일은 지속적으로 동기화되는 관계가 아닙니다.**

---

### 4. 프로세스 환경 변수는 메모리 어디에 저장될까?

Linux에서 프로그램이 실행될 때 환경 변수 문자열은 초기 프로세스 메모리 구성에 포함됩니다.

일반적인 Linux 프로세스의 초기 스택에는 다음과 같은 정보가 배치될 수 있습니다.

```text
프로세스 초기 메모리
        |
        v
명령행 인자 정보
        |
        v
환경 변수 정보
        |
        v
Auxiliary Vector
        |
        v
프로그램 실행
```

다만 환경 변수의 정확한 메모리 위치와 내부 구조는 운영체제 및 런타임 구현에 따라 달라질 수 있습니다.

따라서 환경 변수가 항상 스택의 특정 위치에 고정되어 있다고 일반화해서는 안 됩니다.

여기서 중요한 것은 물리적인 메모리 주소가 아닙니다.

**프로그램 실행 시점에 전달된 환경 변수 정보가 해당 프로세스의 실행 환경으로 구성된다는 점**입니다.

또한 프로세스가 자신의 환경을 변경할 수 있는 운영체제 API가 존재한다는 사실과, 디스크의 `.env` 파일 변경이 자동으로 반영된다는 것은 별개의 문제입니다.

일반적인 Java 애플리케이션에서는 환경 변수를 실행 시점에 전달되는 외부 설정으로 취급하는 것이 적절합니다.

---

### 5. JVM은 환경 변수를 어떻게 읽을까?

이제 운영체제에서 Java 프로세스를 실행했습니다.

그렇다면 Java 애플리케이션은 환경 변수를 어떻게 읽을까요?

대표적인 방법은 `System.getenv()`입니다.

예를 들어 다음과 같습니다.

```java
public class EnvironmentExample {

    public static void main(String[] args) {

        String message =
                System.getenv("APP_MESSAGE");

        System.out.println(message);
    }
}
```

`APP_MESSAGE=db-a`라는 환경 변수가 전달되었다면 다음 결과가 출력됩니다.

```text
db-a
```

Java에서는 다음 메서드를 통해 특정 환경 변수에 접근할 수 있습니다.

```java
System.getenv("APP_MESSAGE");
```

전체 환경 변수 목록이 필요하다면 다음 메서드를 사용할 수도 있습니다.

```java
Map<String, String> environment =
        System.getenv();
```

Java의 `System.getenv()`는 수정할 수 없는 Map 형태의 환경 변수 뷰를 제공합니다.

일반적인 OpenJDK 구현에서는 프로세스 환경 정보를 내부 구조로 관리하고 이를 Java에서 조회할 수 있도록 제공합니다.

여기서 중요한 것은 다음과 같습니다.

**`System.getenv()`를 호출할 때마다 `.env` 파일을 다시 읽는 것이 아닙니다.**

`System.getenv()`는 Java 프로세스에서 사용할 수 있도록 구성된 환경 변수 정보를 조회합니다.

따라서 파일을 수정했다고 해서 다음 코드의 결과가 자동으로 변경되지 않습니다.

```java
System.getenv("APP_MESSAGE");
```

---

### 6. System.getenv()와 System.getProperty()는 다르다

Java에서 설정을 조회하는 방법은 `System.getenv()`만 있는 것이 아닙니다.

다음 메서드도 자주 사용합니다.

```java
System.getProperty("app.message");
```

하지만 두 메서드는 서로 다른 설정을 조회합니다.

| 구분 | `System.getenv()` | `System.getProperty()` |
|---|---|---|
| 조회 대상 | 프로세스 환경 변수 | Java System Property |
| 일반적인 설정 방식 | Shell, Docker, 운영체제 환경 | `-D` JVM 옵션 |
| 대표적인 예 | `APP_MESSAGE=db-a` | `-Dapp.message=db-a` |
| Java에서 조회 | `System.getenv("APP_MESSAGE")` | `System.getProperty("app.message")` |
| 일반적인 변경 방식 | 실행 시 전달 | `System.setProperty()`로 런타임 변경 가능 |

예를 들어 다음 명령어를 실행한다고 가정하겠습니다.

```bash
APP_MESSAGE=db-a java -Dapp.message=db-b -jar app.jar
```

이때 다음 코드의 결과는 서로 다릅니다.

```java
System.getenv("APP_MESSAGE");
```

실행 결과는 다음과 같습니다.

```text
db-a
```

반면 다음 코드는 Java System Property를 조회합니다.

```java
System.getProperty("app.message");
```

실행 결과는 다음과 같습니다.

```text
db-b
```

이러한 차이는 Spring Boot의 PropertySource 구조를 이해할 때도 중요합니다.

---

### 7. 실제 Java 코드로 환경 변수 변경 실험하기

이제 환경 변수가 실행 시점에 전달된다는 사실을 직접 확인해 보겠습니다.

다음 Java 코드를 작성합니다.

#### EnvironmentSnapshotExample.java

```java
public class EnvironmentSnapshotExample {

    public static void main(String[] args)
            throws InterruptedException {

        long pid = ProcessHandle.current().pid();

        while (true) {

            String message =
                    System.getenv("APP_MESSAGE");

            System.out.printf(
                    "PID=%d, APP_MESSAGE=%s%n",
                    pid,
                    message
            );

            Thread.sleep(3000);
        }
    }
}
```

이 코드는 3초마다 다음 두 정보를 출력합니다.

```text
현재 프로세스 PID

APP_MESSAGE 환경 변수
```

먼저 `.env` 파일을 생성합니다.

```bash
printf 'APP_MESSAGE=db-a\n' > .env
```

다음으로 환경 변수를 적용합니다.

```bash
set -a
source ./.env
set +a
```

Java 코드를 컴파일합니다.

```bash
javac EnvironmentSnapshotExample.java
```

이제 실행합니다.

```bash
java EnvironmentSnapshotExample
```

실행 결과는 다음과 유사합니다.

```text
PID=87469, APP_MESSAGE=db-a
PID=87469, APP_MESSAGE=db-a
PID=87469, APP_MESSAGE=db-a
```

여기서 PID는 실행 환경에 따라 달라집니다.

이제 애플리케이션이 실행 중인 상태에서 다른 터미널을 열어 `.env` 파일을 수정하겠습니다.

```bash
printf 'APP_MESSAGE=db-b\n' > .env
```

변경된 파일을 확인합니다.

```bash
cat .env
```

실행 결과는 다음과 같습니다.

```text
APP_MESSAGE=db-b
```

분명히 `.env` 파일의 값이 변경되었습니다.

그런데 기존 Java 프로세스는 어떻게 될까요?

```text
PID=87469, APP_MESSAGE=db-a
PID=87469, APP_MESSAGE=db-a
PID=87469, APP_MESSAGE=db-a
```

여전히 기존 값을 출력합니다.

왜 그럴까요?

Java 프로세스가 새 `.env` 파일을 읽는 것이 아니라 처음 전달받은 환경 변수를 조회하기 때문입니다.

이제 Java 애플리케이션을 종료합니다.

다음으로 원래 터미널에서 변경된 `.env` 파일을 다시 읽습니다.

```bash
set -a
source ./.env
set +a
```

그리고 Java 애플리케이션을 다시 실행합니다.

```bash
java EnvironmentSnapshotExample
```

이제 다음과 같은 결과가 출력됩니다.

```text
PID=88232, APP_MESSAGE=db-b
PID=88232, APP_MESSAGE=db-b
PID=88232, APP_MESSAGE=db-b
```

프로세스가 새롭게 생성되면서 변경된 환경 변수를 전달받았습니다.

여기서 중요한 점은 **기존 프로세스를 종료하기만 해서는 충분하지 않다는 것**입니다.

새로운 Java 프로세스를 실행하는 쪽에서도 변경된 환경 변수를 전달해야 합니다.

예를 들어 기존 Shell이 여전히 `APP_MESSAGE=db-a`를 가지고 있다면 단순히 `java` 명령을 다시 실행해도 `db-a`가 전달될 수 있습니다.

따라서 환경 변수를 전달하는 주체가 누구인지 항상 확인해야 합니다.

---

### 8. Spring Boot는 환경 변수를 어떻게 관리할까?

이제 운영체제와 JVM의 동작을 이해했습니다.

그렇다면 Spring Boot는 이러한 환경 변수를 어떻게 사용할까요?

Spring Boot는 외부 설정을 통합해서 관리하기 위해 `Environment`라는 추상화를 사용합니다.

`Environment`는 여러 `PropertySource`로부터 설정을 조회할 수 있도록 제공합니다.

대표적인 설정 소스는 다음과 같습니다.

```text
OS Environment Variables

Java System Properties

application.yml

application.properties

Command-line Arguments

외부 설정 소스
```

이러한 설정 소스는 Spring의 `Environment`를 통해 조회할 수 있습니다.

```mermaid
flowchart TD
    A["OS Environment Variables"]
    B["Java System Properties"]
    C["application.yml"]
    D["Command-line Arguments"]

    E["PropertySource"]

    F["Spring Environment"]

    G["@Value"]

    H["@ConfigurationProperties"]

    I["Spring Bean"]

    A --> E
    B --> E
    C --> E
    D --> E

    E --> F

    F --> G
    F --> H

    G --> I
    H --> I
```

여기서 중요한 것은 Spring Boot가 운영체제 환경 변수만 사용하는 것이 아니라는 점입니다.

여러 설정 소스를 조합하고 우선순위에 따라 프로퍼티를 결정합니다.

따라서 동일한 설정 키가 여러 곳에 존재한다면 어떤 PropertySource가 우선하는지도 확인해야 합니다.

---

### 9. PropertySource란?

`PropertySource`는 설정값을 제공하는 소스를 추상화한 개념입니다.

예를 들어 다음과 같은 환경 변수가 있습니다.

```dotenv
APP_MESSAGE=db-a
```

그리고 `application.yml`에는 다음 설정이 있습니다.

```yaml
demo:
  message: ${APP_MESSAGE:default-message}
```

여기서 다음 부분을 살펴보겠습니다.

```yaml
${APP_MESSAGE:default-message}
```

이 표현은 `APP_MESSAGE` 설정을 조회하되 값이 없다면 `default-message`를 사용한다는 의미입니다.

Spring Boot는 프로퍼티를 조회할 때 등록된 PropertySource를 활용합니다.

예를 들어 다음과 같은 코드를 작성할 수 있습니다.

```java
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

@Service
public class ConfigService {

    private final Environment environment;

    public ConfigService(Environment environment) {
        this.environment = environment;
    }

    public String getMessage() {

        return environment.getProperty(
                "demo.message",
                "default-message"
        );
    }
}
```

이 코드는 Spring `Environment`에서 `demo.message`를 조회합니다.

환경 변수 `APP_MESSAGE=db-a`가 전달된 상태라면 `application.yml`의 플레이스홀더를 통해 `db-a`가 사용될 수 있습니다.

그런데 여기서 중요한 질문이 있습니다.

**`Environment.getProperty()`를 호출할 때마다 운영체제의 `.env` 파일을 다시 읽을까요?**

그렇지 않습니다.

일반적인 OS 환경 변수 기반 PropertySource는 프로세스에 전달된 환경 변수 정보를 사용합니다.

따라서 `.env` 파일이 변경되었다고 해서 기존 환경 변수 PropertySource가 자동으로 변경되는 것은 아닙니다.

---

### 10. @Value는 언제 값이 결정될까?

Spring Boot에서는 `@Value`를 이용해 설정값을 Bean에 주입할 수 있습니다.

예를 들어 다음과 같습니다.

```java
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class AppMessageProvider {

    private final String message;

    public AppMessageProvider(
            @Value("${demo.message}") String message
    ) {
        this.message = message;
    }

    public String getMessage() {
        return message;
    }
}
```

Spring은 Bean을 생성할 때 `demo.message`의 값을 해석하고 생성자에 전달합니다.

예를 들어 애플리케이션 시작 시점에 다음 값이 있었다고 가정하겠습니다.

```text
demo.message = db-a
```

그러면 Bean은 다음 값으로 생성됩니다.

```text
AppMessageProvider

message = db-a
```

이제 외부 설정 파일을 수정합니다.

```text
demo.message = db-b
```

이때 이미 생성된 Bean의 필드가 자동으로 변경될까요?

일반적인 Spring Bean에서는 그렇지 않습니다.

생성자에 전달한 `String` 값은 이미 객체의 필드에 저장되어 있기 때문입니다.

```text
Bean 생성 시점
    |
    v
message = db-a
    |
    v
외부 파일 변경
    |
    v
기존 Bean의 message는 그대로 db-a
```

따라서 다음 두 개념을 구분해야 합니다.

**PropertySource의 값 변경**

설정 소스가 새로운 값을 제공하도록 바뀌는 것입니다.

**Bean의 값 변경**

이미 생성된 Bean이 새로운 설정값을 사용하도록 변경되는 것입니다.

두 과정은 반드시 동시에 발생하는 것이 아닙니다.

이 구분은 이후 설명할 `@RefreshScope`를 이해할 때 중요합니다.

---

### 11. @ConfigurationProperties도 시작할 때 바인딩된다

Spring Boot에서는 여러 설정을 하나의 객체로 관리하기 위해 `@ConfigurationProperties`를 사용할 수 있습니다.

예를 들어 다음 설정이 있다고 가정하겠습니다.

```yaml
oauth:
  kakao:
    client-id: ${KAKAO_CLIENT_ID}
    redirect-uri: ${KAKAO_REDIRECT_URI}
```

이를 다음과 같은 객체에 바인딩할 수 있습니다.

```java
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "oauth.kakao")
public record KakaoProperties(
        String clientId,
        String redirectUri
) {
}
```

그리고 다음과 같이 설정 프로퍼티 스캔을 활성화할 수 있습니다.

```java
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class Application {

    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
```

애플리케이션이 시작되면 Spring Boot는 설정값을 바인딩하여 `KakaoProperties` 객체를 생성합니다.

```text
KakaoProperties

clientId = example-client-id

redirectUri = http://localhost:8080/...
```

이 객체를 사용하는 서비스는 다음과 같이 구현할 수 있습니다.

```java
import org.springframework.stereotype.Service;

@Service
public class KakaoOAuthService {

    private final KakaoProperties properties;

    public KakaoOAuthService(KakaoProperties properties) {
        this.properties = properties;
    }

    public String getRedirectUri() {
        return properties.redirectUri();
    }
}
```

그런데 `.env` 파일을 수정해도 기존 `KakaoProperties` 객체가 자동으로 새롭게 생성되지는 않습니다.

일반적인 Bean 바인딩은 애플리케이션 시작 과정에서 이루어지기 때문입니다.

또한 불변 객체로 구성된 설정 프로퍼티는 런타임 갱신 시 추가적인 제약이 있을 수 있습니다.

따라서 설정을 동적으로 변경하려면 단순히 외부 파일을 수정하는 것 이상의 메커니즘이 필요합니다.

---

### 12. Spring Boot의 설정 초기화 흐름

Spring Boot 애플리케이션이 시작되는 과정을 조금 더 구체적으로 살펴보겠습니다.

일반적으로 `SpringApplication.run()`이 실행되면 애플리케이션 컨텍스트가 준비되고 설정 소스들이 로딩됩니다.

Spring Boot는 Config Data 기능 등을 통해 설정 파일과 외부 설정을 처리합니다.

이후 Bean을 생성하는 과정에서 프로퍼티 바인딩이 이루어집니다.

개념적인 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["SpringApplication.run"]

    B["Environment 준비"]

    C["외부 설정 및 Config Data 처리"]

    D["PropertySource 구성"]

    E["ApplicationContext 준비"]

    F["Bean 정의 처리"]

    G["@Value 값 해석"]

    H["@ConfigurationProperties 바인딩"]

    I["Bean 초기화"]

    J["애플리케이션 실행"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F

    F --> G
    F --> H

    G --> I
    H --> I

    I --> J
```

실제 Spring Boot 내부의 초기화 과정은 버전과 설정 방식에 따라 더 복잡합니다.

예를 들어 일부 PropertySource는 초기 Environment 준비 과정에서 제공되고, 설정 파일은 Config Data 처리 과정에서 추가됩니다.

하지만 여기서 이해해야 할 핵심은 다음과 같습니다.

**Spring Boot는 애플리케이션 시작 과정에서 외부 설정을 구성하고, 그 설정을 기반으로 Bean을 생성합니다.**

따라서 이미 생성된 Bean이 외부 파일 변경만으로 자동 갱신된다고 가정해서는 안 됩니다.

---

### 예제 - Spring Boot에서 실제 설정값 확인하기

이제 Spring Boot에서 세 가지 값을 비교해 보겠습니다.

첫 번째는 Java의 `System.getenv()`입니다.

두 번째는 Spring의 `Environment`입니다.

세 번째는 Bean 생성 시 주입된 `@Value`입니다.

#### application.yml

```yaml
server:
  port: 8080

demo:
  message: ${APP_MESSAGE:unset}
```

#### ConfigCheckController.java

```java
import java.util.Map;
import java.util.Objects;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ConfigCheckController {

    private final Environment environment;
    private final String boundMessage;

    public ConfigCheckController(
            Environment environment,
            @Value("${demo.message:unset}") String boundMessage
    ) {
        this.environment = environment;
        this.boundMessage = boundMessage;
    }

    @GetMapping("/config-check")
    public Map<String, String> check() {

        String osEnvironment =
                Objects.toString(
                        System.getenv("APP_MESSAGE"),
                        "unset"
                );

        String springEnvironment =
                Objects.toString(
                        environment.getProperty("demo.message"),
                        "unset"
                );

        return Map.of(
                "osEnvironment", osEnvironment,
                "springEnvironment", springEnvironment,
                "beanValue", boundMessage
        );
    }
}
```

이 코드는 세 가지 경로로 설정값을 확인합니다.

| 항목 | 확인 대상 |
|---|---|
| `osEnvironment` | JVM이 조회하는 OS 환경 변수 |
| `springEnvironment` | Spring Environment의 프로퍼티 |
| `beanValue` | Bean 생성 시 주입된 값 |

먼저 다음 환경 변수로 실행하겠습니다.

```bash
APP_MESSAGE=db-a java -jar app.jar
```

이후 API를 호출합니다.

```bash
curl http://localhost:8080/config-check
```

실행 결과는 다음과 유사합니다.

```json
{
  "osEnvironment": "db-a",
  "springEnvironment": "db-a",
  "beanValue": "db-a"
}
```

세 값이 모두 같습니다.

이제 서버가 실행 중인 상태에서 디스크의 `.env` 파일만 수정한다고 가정하겠습니다.

```dotenv
APP_MESSAGE=db-b
```

동일한 API를 다시 호출합니다.

```bash
curl http://localhost:8080/config-check
```

일반적인 실행 환경에서는 여전히 다음 결과가 나타납니다.

```json
{
  "osEnvironment": "db-a",
  "springEnvironment": "db-a",
  "beanValue": "db-a"
}
```

파일은 변경되었지만 현재 프로세스에 전달된 환경 변수와 이미 생성된 Bean은 변경되지 않았기 때문입니다.

이제 변경된 환경 변수를 전달하여 새 Java 프로세스를 실행하면 `db-b`가 반영됩니다.

이 예제에서는 단순한 문자열을 사용했지만, 동일한 원리를 OAuth Redirect URI나 외부 API 주소에도 적용할 수 있습니다.

다만 실제 운영 환경에서 이러한 진단 API를 만들 때는 비밀번호, 토큰 등 민감한 설정을 응답에 노출하지 않도록 주의해야 합니다.

---

### 13. Spring Boot에서 .env를 직접 읽도록 설정할 수도 있다

지금까지는 Shell 또는 Docker가 `.env`를 읽고 환경 변수로 전달하는 방식을 살펴보았습니다.

그런데 Spring Boot가 파일을 직접 읽도록 만들 수도 있습니다.

예를 들어 Spring Boot의 `spring.config.import` 기능을 사용할 수 있습니다.

#### application.yml

```yaml
spring:
  config:
    import: "optional:file:./.env[.properties]"

demo:
  message: ${APP_MESSAGE:unset}
```

여기서 중요한 설정은 다음과 같습니다.

```yaml
spring:
  config:
    import: "optional:file:./.env[.properties]"
```

각 부분의 의미는 다음과 같습니다.

| 설정 | 의미 |
|---|---|
| `optional:` | 파일이 없어도 시작할 수 있도록 허용 |
| `file:./.env` | 현재 작업 디렉터리의 `.env` 파일 |
| `[.properties]` | 확장자가 없는 파일을 Properties 형식으로 해석하도록 힌트 제공 |

`.env` 파일이 다음과 같이 구성되어 있다고 가정하겠습니다.

```dotenv
APP_MESSAGE=db-a
```

이 경우 Spring Boot는 해당 파일을 설정 소스로 가져올 수 있습니다.

하지만 주의해야 할 점이 있습니다.

**이 방식은 `.env` 파일을 Spring 설정으로 읽는 것이지, OS 환경 변수를 변경하는 것이 아닙니다.**

따라서 다음 값이 서로 다를 수 있습니다.

```java
System.getenv("APP_MESSAGE");
```

```java
environment.getProperty("APP_MESSAGE");
```

예를 들어 `.env`를 Spring Config Data로만 읽었다면 `System.getenv()`에서는 해당 변수가 존재하지 않을 수 있습니다.

반면 Spring `Environment`에서는 값을 조회할 수 있습니다.

또한 이러한 방식도 기본적으로 애플리케이션 시작 시점에 파일을 로딩합니다.

따라서 파일을 변경했다고 해서 기존 Bean이 자동으로 갱신되는 것은 아닙니다.

더불어 일반적인 `.env` 문법과 Java Properties 문법은 완전히 동일하지 않을 수 있습니다.

단순한 `KEY=VALUE` 형식에는 적합하지만 복잡한 따옴표 처리나 변수 치환이 필요한 경우에는 사용하는 로더의 문법을 확인해야 합니다.

---

### Docker를 사용하면 어떻게 달라질까?

지금까지는 Java 프로세스를 직접 실행하는 상황을 살펴보았습니다.

하지만 실제 운영 환경에서는 Docker를 사용하는 경우가 많습니다.

그렇다면 Docker 컨테이너 안에서 실행되는 Spring Boot는 환경 변수를 어떻게 전달받을까요?

먼저 일반적인 Docker 실행 명령어를 살펴보겠습니다.

```bash
docker run \
  --name spring-app \
  --env-file backend.env \
  -p 8080:8080 \
  my-spring-app:latest
```

여기서 중요한 옵션은 다음과 같습니다.

```bash
--env-file backend.env
```

Docker는 컨테이너를 생성할 때 지정한 파일을 읽고 환경 변수를 컨테이너 설정에 포함합니다.

그다음 컨테이너 안에서 애플리케이션 프로세스가 실행될 때 해당 환경 변수가 전달됩니다.

따라서 전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["backend.env"]

    B["docker run --env-file"]

    C["Docker 컨테이너 생성"]

    D["컨테이너 환경 설정 Config.Env"]

    E["컨테이너 시작"]

    F["Java 프로세스 실행"]

    G["JVM System.getenv"]

    H["Spring Environment"]

    I["Spring Bean"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
```

일반 Java 프로세스 실행과 비교하면 **컨테이너 생성 단계가 추가되었다는 점**이 다릅니다.

이 차이 때문에 Docker에서는 일반적인 Java 프로세스 재시작과 컨테이너 재시작을 구분해야 합니다.

---

### 14. docker run은 어떤 과정을 수행할까?

Docker에서 다음 명령어를 실행한다고 가정하겠습니다.

```bash
docker run \
  --env-file backend.env \
  my-spring-app:latest
```

이 명령은 개념적으로 다음 두 작업을 수행합니다.

```text
Container Create

+

Container Start
```

먼저 컨테이너를 생성합니다.

컨테이너를 생성할 때 환경 변수와 네트워크, 볼륨, 실행 명령 등의 설정이 결정됩니다.

그다음 컨테이너를 시작합니다.

컨테이너 안에서 설정된 프로그램이 실행됩니다.

이를 다음처럼 분리해서 생각할 수 있습니다.

```text
docker create
    |
    v
컨테이너 설정 생성
    |
    v
docker start
    |
    v
애플리케이션 프로세스 실행
```

이때 중요한 부분은 환경 변수입니다.

Docker는 컨테이너 생성 과정에서 전달받은 환경 변수 정보를 컨테이너 설정에 저장합니다.

이 설정은 Docker Inspect에서 `Config.Env` 항목으로 확인할 수 있습니다.

따라서 실행 중인 컨테이너 바깥의 `.env` 파일을 수정하더라도 이미 생성된 컨테이너의 환경 설정이 자동으로 변경되는 것은 아닙니다.

---

### 15. Docker 컨테이너의 Config.Env란?

다음과 같은 환경 변수 파일이 있다고 가정하겠습니다.

#### backend.env

```dotenv
APP_MESSAGE=db-a
```

이제 Docker 컨테이너를 생성하겠습니다.

```bash
docker run -d \
  --name spring-app \
  --env-file backend.env \
  -p 8080:8080 \
  my-spring-app:latest
```

다음 명령어로 컨테이너의 환경 설정을 확인할 수 있습니다.

```bash
docker inspect \
  --format '{{range .Config.Env}}{{println .}}{{end}}' \
  spring-app
```

출력되는 값 중에는 다음과 같은 항목이 포함될 수 있습니다.

```text
APP_MESSAGE=db-a
```

여기서 `Config.Env`는 컨테이너 생성 시 설정된 환경 변수 목록입니다.

운영체제 프로세스의 현재 상태를 실시간으로 분석해서 다시 작성되는 값이 아닙니다.

컨테이너 생성 설정을 나타냅니다.

따라서 `.env` 파일을 수정하더라도 기존 `Config.Env`가 자동으로 변경되는 것은 아닙니다.

---

### 16. docker restart를 실행하면 환경 변수가 변경될까?

이제 가장 중요한 부분입니다.

처음 Docker 컨테이너를 생성할 때 다음 값을 사용했다고 가정하겠습니다.

```dotenv
APP_MESSAGE=db-a
```

컨테이너 설정은 다음과 같습니다.

```text
Config.Env

APP_MESSAGE=db-a
```

이제 호스트의 `backend.env` 파일을 변경하겠습니다.

```dotenv
APP_MESSAGE=db-b
```

그다음 다음 명령어를 실행합니다.

```bash
docker restart spring-app
```

환경 변수가 변경될까요?

**변경되지 않습니다.**

왜 그럴까요?

`docker restart`는 기존 컨테이너를 중지한 뒤 다시 시작하는 명령이기 때문입니다.

즉, 새로운 컨테이너를 생성하는 것이 아닙니다.

```text
기존 Container
    |
    v
Stop
    |
    v
Start
```

반면 우리가 기대한 동작은 다음과 같습니다.

```text
새로운 backend.env 읽기
    |
    v
새로운 Container 생성
    |
    v
Start
```

두 과정은 다릅니다.

`docker restart`는 기존 컨테이너의 설정을 유지합니다.

따라서 다음 값이 그대로 사용됩니다.

```text
Config.Env

APP_MESSAGE=db-a
```

컨테이너 안의 Java 프로세스는 다시 실행되지만, 새로 실행된 프로세스에도 기존 컨테이너 설정이 전달됩니다.

즉, 다음과 같은 결과가 발생합니다.

```mermaid
flowchart TD
    A["backend.env: db-a"]

    B["Container 생성"]

    C["Config.Env: db-a"]

    D["Java Process: db-a"]

    E["backend.env 수정: db-b"]

    F["docker restart"]

    G["기존 Config.Env: db-a"]

    H["새 Java Process: db-a"]

    A --> B
    B --> C
    C --> D

    E --> F
    F --> G
    G --> H
```

여기서 중요한 사실은 다음과 같습니다.

**Docker에서는 Java 프로세스를 다시 실행하는 것과 새로운 환경 변수를 가진 컨테이너를 생성하는 것이 서로 다른 작업입니다.**

---

### 17. Docker에서 변경된 환경 변수를 적용하는 방법

그렇다면 변경된 `.env` 파일을 적용하려면 어떻게 해야 할까요?

일반적인 방법은 새로운 환경 설정으로 컨테이너를 다시 생성하는 것입니다.

예를 들어 다음과 같이 실행할 수 있습니다.

```bash
docker stop spring-app
```

기존 컨테이너를 중지합니다.

```bash
docker rm spring-app
```

기존 컨테이너를 삭제합니다.

그다음 변경된 환경 변수 파일을 사용하여 다시 실행합니다.

```bash
docker run -d \
  --name spring-app \
  --env-file backend.env \
  -p 8080:8080 \
  my-spring-app:latest
```

이제 Docker는 변경된 환경 변수 파일을 다시 읽습니다.

새롭게 생성된 컨테이너에는 다음 값이 설정됩니다.

```text
Config.Env

APP_MESSAGE=db-b
```

컨테이너 내부의 Java 프로세스에도 새로운 값이 전달됩니다.

```text
Java Process

APP_MESSAGE=db-b
```

Spring Boot는 해당 환경 변수로 설정을 구성하고 Bean을 생성합니다.

따라서 변경된 설정을 사용할 수 있습니다.

다만 위 방식은 컨테이너를 삭제한 뒤 다시 생성하는 단순한 예제입니다.

실제 운영 환경에서 `docker rm`을 수행할 때는 볼륨과 데이터 저장 위치, 서비스 중단 여부를 반드시 고려해야 합니다.

---

### 18. Docker Compose의 .env와 env_file은 다르다

Docker Compose를 사용할 때 특히 혼동하기 쉬운 개념이 있습니다.

바로 다음 두 가지입니다.

```text
.env
```

```yaml
env_file:
```

두 기능은 이름이 비슷하지만 역할이 다릅니다.

#### Compose의 .env

Docker Compose는 `.env` 파일을 변수 치환(Interpolation)에 활용할 수 있습니다.

예를 들어 다음 파일이 있다고 가정하겠습니다.

```dotenv
APP_MESSAGE=db-a
```

그리고 `compose.yaml`이 다음과 같다고 가정하겠습니다.

```yaml
services:
  app:
    image: my-spring-app:latest

    environment:
      APP_MESSAGE: ${APP_MESSAGE}
```

Compose는 `.env`에서 `APP_MESSAGE` 값을 읽어 Compose 설정에 대입할 수 있습니다.

그 결과 컨테이너에 다음 환경 변수가 전달됩니다.

```text
APP_MESSAGE=db-a
```

하지만 다음과 같이 작성한다면 어떨까요?

```yaml
services:
  app:
    image: my-spring-app:latest
```

Compose 프로젝트에 `.env` 파일이 존재한다는 사실만으로 그 안의 모든 변수가 자동으로 컨테이너에 전달되는 것은 아닙니다.

`.env`는 기본적으로 Compose 설정의 변수 치환에 사용됩니다.

따라서 필요한 값을 `environment` 등에 연결해야 합니다.

#### Compose의 env_file

반면 다음 설정을 살펴보겠습니다.

```yaml
services:
  app:
    image: my-spring-app:latest

    env_file:
      - ./backend.env
```

이 경우 Compose는 `backend.env`의 내용을 컨테이너 환경 변수로 전달할 수 있습니다.

예를 들어 다음 파일이 있습니다.

```dotenv
APP_MESSAGE=db-a
```

그러면 컨테이너에는 다음 값이 전달됩니다.

```text
APP_MESSAGE=db-a
```

두 방식을 비교하면 다음과 같습니다.

| 구분 | `.env` | `env_file` |
|---|---|---|
| 주요 목적 | Compose 변수 치환 | 컨테이너 환경 변수 설정 |
| 적용 위치 | Compose 실행 환경 | 서비스 정의 내부 |
| 컨테이너 자동 전달 | 그 자체만으로는 아님 | 지정한 파일 내용 전달 |
| 대표적인 사용 | `${APP_MESSAGE}` | `env_file: ./backend.env` |

이 차이는 Docker Compose에서 환경 변수가 전달되지 않는 문제를 분석할 때 중요합니다.

---

### 19. Docker Compose 전체 예제 구성하기

이제 Docker Compose를 사용해 Spring Boot 애플리케이션의 환경 변수를 변경하고 반영하는 과정을 직접 확인해 보겠습니다.

예제 프로젝트의 구조는 다음과 같습니다.

```text
config-snapshot-demo/
    |
    |-- Dockerfile
    |
    |-- compose.yaml
    |
    |-- .env
    |
    |-- app.jar
    |
    └-- src/
         └-- main/
              └-- resources/
                   └-- application.yml
```

여기서는 앞서 작성한 `/config-check` API가 포함된 Spring Boot JAR 파일이 준비되어 있다고 가정하겠습니다.

#### .env

```dotenv
APP_MESSAGE=db-a
```

#### application.yml

```yaml
server:
  port: 8080

demo:
  message: ${APP_MESSAGE:unset}
```

#### Dockerfile

```dockerfile
FROM eclipse-temurin:21-jre

WORKDIR /app

COPY app.jar /app/app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

이 Dockerfile은 Java 21 런타임을 사용합니다.

이미 빌드된 Spring Boot JAR 파일을 이미지에 포함합니다.

여기서 중요한 부분은 다음과 같습니다.

```dockerfile
COPY app.jar /app/app.jar
```

애플리케이션 실행 파일을 이미지에 포함하지만 `.env` 파일을 이미지에 포함하지는 않습니다.

환경 변수는 컨테이너를 생성할 때 전달하도록 구성할 것입니다.

#### compose.yaml

```yaml
services:
  app:
    build:
      context: .
      dockerfile: Dockerfile

    image: config-snapshot-demo:local

    container_name: config-snapshot-demo

    ports:
      - "8080:8080"

    environment:
      APP_MESSAGE: ${APP_MESSAGE:?APP_MESSAGE is required}

    restart: unless-stopped
```

이 파일은 하나의 Spring Boot 애플리케이션을 실행하는 전체 Compose 설정입니다.

각 옵션의 의미는 다음과 같습니다.

| 옵션 | 의미 |
|---|---|
| `services` | 실행할 서비스 정의 |
| `build.context` | Docker 이미지 빌드 경로 |
| `build.dockerfile` | 사용할 Dockerfile |
| `image` | 생성할 이미지 이름 |
| `container_name` | 컨테이너 이름 |
| `ports` | 호스트와 컨테이너의 포트 연결 |
| `environment` | 컨테이너에 전달할 환경 변수 |
| `restart` | 컨테이너 재시작 정책 |

여기서 핵심은 다음 설정입니다.

```yaml
environment:
  APP_MESSAGE: ${APP_MESSAGE:?APP_MESSAGE is required}
```

Compose는 `APP_MESSAGE` 값을 변수 치환에 사용합니다.

환경 변수가 설정되지 않았다면 오류를 발생시키도록 구성했습니다.

이렇게 하면 필요한 설정이 누락된 상태로 컨테이너가 실행되는 문제를 방지하는 데 도움이 됩니다.

---

### 20. Docker Compose 실행 및 환경 변수 검증

먼저 Spring Boot 애플리케이션을 빌드합니다.

```bash
./gradlew bootJar
```

이 명령은 Spring Boot 실행 가능한 JAR 파일을 생성합니다.

실행 결과로 `build/libs` 아래에 JAR 파일이 만들어집니다.

생성된 파일을 확인합니다.

```bash
ls build/libs
```

이제 실제 생성된 실행용 JAR 파일을 `app.jar`로 복사합니다.

예를 들어 생성된 파일 이름이 `config-snapshot-demo-0.0.1-SNAPSHOT.jar`라면 다음과 같습니다.

```bash
cp \
  build/libs/config-snapshot-demo-0.0.1-SNAPSHOT.jar \
  app.jar
```

JAR 파일 이름은 프로젝트 설정에 따라 달라질 수 있습니다.

이제 Docker 이미지를 빌드하고 컨테이너를 실행합니다.

```bash
docker compose up -d --build
```

이 명령은 필요한 이미지를 빌드하고 컨테이너를 백그라운드에서 실행합니다.

실행 중인 컨테이너를 확인합니다.

```bash
docker compose ps
```

정상적으로 실행되었다면 `app` 서비스가 실행 중인 상태로 표시됩니다.

이제 API를 호출합니다.

```bash
curl http://localhost:8080/config-check
```

실행 결과는 다음과 유사합니다.

```json
{
  "osEnvironment": "db-a",
  "springEnvironment": "db-a",
  "beanValue": "db-a"
}
```

이제 컨테이너 내부의 환경 변수를 확인하겠습니다.

```bash
docker compose exec app printenv APP_MESSAGE
```

실행 결과는 다음과 같습니다.

```text
db-a
```

Docker에 저장된 컨테이너 설정도 확인할 수 있습니다.

```bash
docker inspect \
  --format '{{range .Config.Env}}{{println .}}{{end}}' \
  config-snapshot-demo
```

출력에는 다음 값이 포함됩니다.

```text
APP_MESSAGE=db-a
```

이제 변경 전 상태를 확인했습니다.

---

### 21. .env 변경 후 docker compose restart 실행

이제 `.env` 파일을 변경하겠습니다.

```dotenv
APP_MESSAGE=db-b
```

다음 명령어를 실행합니다.

```bash
docker compose restart app
```

컨테이너가 재시작됩니다.

하지만 기존 컨테이너를 그대로 사용합니다.

이제 다시 확인하겠습니다.

```bash
docker compose exec app printenv APP_MESSAGE
```

예상 결과는 다음과 같습니다.

```text
db-a
```

환경 변수가 변경되지 않았습니다.

API를 호출해 보겠습니다.

```bash
curl http://localhost:8080/config-check
```

다음과 같은 결과가 나타납니다.

```json
{
  "osEnvironment": "db-a",
  "springEnvironment": "db-a",
  "beanValue": "db-a"
}
```

왜 그럴까요?

`docker compose restart`는 기존 컨테이너를 다시 시작할 뿐, 변경된 Compose 설정이나 환경 변수 파일을 기준으로 컨테이너를 새로 만들지 않기 때문입니다.

따라서 컨테이너의 기존 `Config.Env`가 유지됩니다.

---

### 22. docker compose up으로 변경 사항 반영하기

이번에는 컨테이너를 재생성하겠습니다.

Docker Compose는 서비스의 설정이나 이미지가 변경되었다면 `up` 실행 시 기존 컨테이너를 재생성할 수 있습니다.

하지만 실제로 어떤 변경이 감지되는지는 Compose 설정과 사용한 환경 변수 전달 방식에 따라 확인해야 합니다.

따라서 환경 변수 변경을 확실하게 적용하려면 다음 옵션을 사용할 수 있습니다.

```bash
docker compose up -d \
  --no-build \
  --force-recreate app
```

각 옵션의 의미는 다음과 같습니다.

| 옵션 | 의미 |
|---|---|
| `up` | 서비스를 생성하거나 실행 |
| `-d` | 백그라운드 실행 |
| `--no-build` | 이미지를 다시 빌드하지 않음 |
| `--force-recreate` | 기존 컨테이너를 강제로 재생성 |
| `app` | 대상 서비스 |

여기서 중요한 부분은 다음 두 옵션입니다.

```bash
--no-build
```

애플리케이션 코드는 변경하지 않았으므로 이미지를 다시 빌드할 필요가 없습니다.

```bash
--force-recreate
```

새로운 환경 설정으로 컨테이너를 다시 생성합니다.

이제 환경 변수를 확인하겠습니다.

```bash
docker compose exec app printenv APP_MESSAGE
```

실행 결과는 다음과 같습니다.

```text
db-b
```

API를 다시 호출하겠습니다.

```bash
curl http://localhost:8080/config-check
```

실행 결과는 다음과 같습니다.

```json
{
  "osEnvironment": "db-b",
  "springEnvironment": "db-b",
  "beanValue": "db-b"
}
```

새로운 컨테이너가 생성되면서 변경된 환경 변수가 전달되었습니다.

그리고 Spring Boot도 해당 환경 변수로 새롭게 초기화되었습니다.

이 과정을 통해 다음 사실을 확인할 수 있습니다.

**환경 변수만 변경했다면 애플리케이션 이미지를 다시 빌드하지 않아도 됩니다.**

**다만 Docker 컨테이너에 전달되는 환경 변수를 변경하려면 새로운 설정으로 컨테이너를 생성해야 합니다.**

---

### 23. Docker 명령어에 따른 환경 변수 반영 차이

지금까지 살펴본 내용을 표로 정리해 보겠습니다.

| 명령어 | 기존 컨테이너 재사용 | 컨테이너 재생성 | 변경된 환경 변수 반영 |
|---|---|---|---|
| `docker restart` | O | X | X |
| `docker compose restart` | O | X | X |
| `docker start` | O | X | X |
| `docker compose up -d` | 상황에 따라 다름 | 변경 감지 시 재생성 | 새 컨테이너 생성 시 반영 |
| `docker compose up -d --force-recreate` | X | O | O |
| `docker rm` 후 `docker run` | X | O | O |
| `docker update` | O | X | 일반 환경 변수 변경 기능 아님 |

여기서 `docker update`는 이름만 보면 환경 변수를 변경할 수 있을 것처럼 보일 수 있습니다.

하지만 이 명령은 주로 컨테이너의 리소스 제한이나 재시작 정책 등 지원되는 런타임 설정을 변경하는 데 사용합니다.

이미 실행 중인 컨테이너의 일반적인 환경 변수를 새 값으로 교체하는 용도로 사용하는 명령은 아닙니다.

또한 다음 명령어는 환경 변수 변경을 자동으로 보장하는 명령이 아닙니다.

```bash
docker compose restart
```

변경된 설정을 적용하려면 컨테이너 재생성 여부를 확인해야 합니다.

---

### 24. Docker에서 빌드와 실행을 구분해야 한다

Spring Boot와 Docker를 함께 사용할 때 혼동하기 쉬운 부분이 있습니다.

바로 빌드와 실행입니다.

#### Spring Boot JAR 실행

```text
Java Source
    |
    v
Gradle Build
    |
    v
app.jar
    |
    v
java -jar app.jar
```

Gradle은 애플리케이션을 빌드합니다.

그 결과 실행 가능한 JAR 파일이 생성됩니다.

환경 변수는 일반적으로 실행할 때 전달할 수 있습니다.

예를 들어 다음과 같습니다.

```bash
APP_MESSAGE=db-a java -jar app.jar
```

동일한 JAR 파일을 다른 환경 변수로 실행할 수도 있습니다.

```bash
APP_MESSAGE=db-b java -jar app.jar
```

따라서 환경 변수만 변경했다면 반드시 JAR 파일을 다시 빌드할 필요는 없습니다.

#### Docker 이미지 실행

```text
Java Source
    |
    v
Gradle Build
    |
    v
app.jar
    |
    v
Docker Build
    |
    v
Docker Image
    |
    v
Docker Container Create
    |
    v
Docker Container Start
```

Docker에서는 애플리케이션을 이미지로 패키징합니다.

그다음 이미지를 기반으로 컨테이너를 생성합니다.

이때 환경 변수를 전달할 수 있습니다.

따라서 다음 두 작업을 구분해야 합니다.

```text
Docker Image Build

애플리케이션과 실행 환경 패키징
```

```text
Docker Container Create

환경 변수 등 실행 설정 결정
```

일반적인 런타임 환경 변수를 변경하려는 경우에는 이미지를 다시 빌드할 필요가 없습니다.

새로운 환경 설정으로 컨테이너를 생성하면 됩니다.

다만 Dockerfile의 `ENV`에 값을 고정하거나 애플리케이션 빌드 과정에서 특정 설정을 코드에 포함했다면 이야기가 달라질 수 있습니다.

따라서 설정이 빌드 시점에 결정되는 값인지, 실행 시점에 결정되는 값인지 구분해야 합니다.

---

### 왜 환경 변수를 시작 시점에 고정할까?

지금까지 환경 변수가 어떻게 전달되고 사용되는지 살펴보았습니다.

그런데 한 가지 의문이 남습니다.

**왜 이렇게 번거로운 구조를 사용하는 것일까요?**

파일을 변경하면 모든 애플리케이션이 즉시 새로운 값을 사용하도록 만들면 편리하지 않을까요?

이 질문은 단순히 운영체제나 Spring Boot의 구현 문제를 넘어 설정의 일관성과 배포 전략으로 연결됩니다.

다만 먼저 구분해야 할 사실이 있습니다.

**운영체제가 환경 변수를 프로세스 시작 시 전달하는 주된 이유를 애플리케이션 설정의 일관성만으로 설명할 수는 없습니다.**

프로세스 환경은 프로그램 실행 시 전달되는 실행 문맥의 일부입니다.

운영체제는 이를 새로운 프로그램의 초기 환경으로 구성합니다.

그 위에서 애플리케이션 배포 구조는 설정을 고정하여 실행하는 방식을 활용할 수 있습니다.

즉, 프로세스 환경 변수가 자동 갱신되지 않는 구조와, 안정적인 설정 스냅샷을 유지하려는 설계 목적은 관련되어 있지만 동일한 개념은 아닙니다.

그렇다면 설정을 고정하는 구조가 어떤 장점을 제공하는지 살펴보겠습니다.

---

### 25. 요청마다 서로 다른 설정을 사용하면 어떤 문제가 발생할까?

다시 카카오 로그인 예제로 돌아가 보겠습니다.

현재 애플리케이션의 Redirect URI는 다음과 같습니다.

```text
https://example.com/login/oauth2/code/kakao
```

사용자 A가 로그인을 요청했습니다.

애플리케이션은 기존 Redirect URI를 사용해 카카오 인증 요청을 생성합니다.

그런데 사용자가 인증을 진행하는 도중 Redirect URI 설정이 변경되었다고 가정하겠습니다.

```text
기존 Redirect URI

https://example.com/login/oauth2/code/kakao
```

```text
변경된 Redirect URI

https://example.com/auth/kakao/callback
```

만약 애플리케이션이 실행 중인 모든 설정을 즉시 변경하도록 구성되어 있다면 로그인 요청의 앞부분과 뒷부분에서 서로 다른 설정을 사용할 가능성이 생깁니다.

```mermaid
sequenceDiagram
    participant U as User
    participant A as Application
    participant K as Kakao
    participant C as Config

    U->>A: 로그인 요청

    A->>C: Redirect URI 조회

    C-->>A: 기존 URI

    A->>K: OAuth 인증 요청

    Note over C: Redirect URI 변경

    K-->>A: OAuth Callback

    A->>C: Redirect URI 조회

    C-->>A: 새로운 URI

    Note over A: 설정이 변경되어<br/>기존 흐름과 불일치 가능
```

이러한 상황은 설정 사용 방식에 따라 문제를 발생시킬 수 있습니다.

OAuth2에서는 요청에 사용한 Redirect URI와 토큰 교환 시 사용하는 Redirect URI, 등록된 Redirect URI의 일치 여부 등이 중요할 수 있기 때문입니다.

물론 런타임 설정 변경이 항상 로그인 실패로 이어지는 것은 아닙니다.

이전 요청과 새로운 요청이 각각 독립적인 설정 버전을 사용하도록 설계하거나, 기존 설정을 일정 기간 함께 허용할 수도 있습니다.

하지만 중요한 점은 다음과 같습니다.

**동적으로 설정을 변경한다면 요청 처리 중 설정의 일관성을 어떻게 유지할지 추가로 설계해야 합니다.**

반면 하나의 애플리케이션 인스턴스가 실행되는 동안 동일한 설정을 유지하도록 구성하면 이러한 문제를 단순화할 수 있습니다.

---

### 26. 설정 스냅샷의 장점

실행 중인 애플리케이션이 일정한 설정을 유지하면 몇 가지 장점이 있습니다.

#### 첫 번째: 동작을 예측하기 쉽다

동일한 애플리케이션 버전과 설정으로 실행한 인스턴스는 동일한 초기 설정을 사용합니다.

따라서 장애가 발생했을 때 어떤 설정이 사용되었는지 추적하기 쉽습니다.

다만 동일한 이미지와 환경 변수를 사용한다고 모든 실행 결과가 반드시 동일해지는 것은 아닙니다.

데이터베이스 상태, 외부 API 응답, 네트워크 상태 등의 영향은 별도로 존재합니다.

#### 두 번째: 설정 변경 시점을 관리하기 쉽다

설정 변경을 배포 과정에 포함하면 언제 어떤 설정이 적용되었는지 기록할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Release A

Application Version = 1.0

Redirect URI = old
```

```text
Release B

Application Version = 1.0

Redirect URI = new
```

애플리케이션 코드는 동일하지만 설정이 다릅니다.

이 경우 두 실행 환경을 서로 다른 릴리스로 관리할 수 있습니다.

#### 세 번째: 롤백하기 쉽다

새로운 환경 설정으로 배포한 뒤 문제가 발생했다고 가정하겠습니다.

이전 설정이 보관되어 있다면 이전 릴리스로 되돌릴 수 있습니다.

예를 들어 다음과 같습니다.

```text
Release B

문제 발생
    |
    v
이전 설정 복원
    |
    v
Release A 재배포
```

다만 롤백을 수행하려면 이전 설정의 버전과 배포 이력을 관리해야 합니다.

`.env` 파일을 단순히 덮어쓰기만 하고 이전 값을 기록하지 않았다면 자동으로 롤백할 수는 없습니다.

따라서 실제 운영 환경에서는 설정 변경 이력을 관리하는 것이 중요합니다.

---

### 27. The Twelve-Factor App과 설정 관리

클라우드 환경에서 애플리케이션을 설계할 때 자주 참고하는 방법론이 있습니다.

바로 The Twelve-Factor App입니다.

이 방법론에는 설정 관리와 관련된 중요한 원칙이 있습니다.

대표적으로 다음 두 가지를 살펴볼 수 있습니다.

#### Config - 설정을 환경에 저장

애플리케이션 코드를 실행 환경별 설정과 분리합니다.

예를 들어 다음과 같은 값은 배포 환경에 따라 달라질 수 있습니다.

```text
Database URL

External API Credentials

OAuth Redirect URI

Message Broker Address
```

이러한 값은 코드에 직접 포함하는 대신 외부 설정으로 관리할 수 있습니다.

Twelve-Factor App은 이러한 설정을 환경 변수로 관리하는 방식을 강조합니다.

#### Build, Release, Run - 빌드와 릴리스, 실행의 분리

이 원칙에서는 다음 세 단계를 구분합니다.

```text
Build
    |
    v
Release
    |
    v
Run
```

Build는 소스 코드를 실행 가능한 아티팩트로 만드는 과정입니다.

Release는 빌드 결과와 실행 설정을 결합하는 과정입니다.

Run은 해당 릴리스를 실제 프로세스로 실행하는 과정입니다.

여기서 중요한 부분은 다음과 같습니다.

**애플리케이션 코드가 변경되지 않더라도 설정이 변경되면 새로운 릴리스로 관리할 수 있다는 점**입니다.

예를 들어 다음과 같습니다.

```text
Build Artifact

app.jar
```

```text
Release A

app.jar + DB_URL=db-a
```

```text
Release B

app.jar + DB_URL=db-b
```

이 구조에서는 실행 설정을 변경하기 위해 반드시 빌드 결과를 변경할 필요가 없습니다.

따라서 빌드와 설정 변경을 분리하여 관리할 수 있습니다.

다만 Twelve-Factor App이 모든 애플리케이션 설정을 반드시 런타임에 변경할 수 없도록 해야 한다고 규정하는 것은 아닙니다.

핵심은 코드와 설정을 분리하고, 릴리스와 실행 과정을 명확하게 관리하는 것입니다.

---

### 운영 환경에서는 어떻게 해야 할까?

지금까지 살펴본 방식에서는 환경 변수 변경 시 애플리케이션을 다시 실행해야 합니다.

그런데 운영 중인 서비스에서 애플리케이션을 종료하면 문제가 발생할 수 있습니다.

예를 들어 다음과 같습니다.

```text
사용자 요청
    |
    v
Spring Boot 종료
    |
    v
새 설정 적용
    |
    v
Spring Boot 시작
```

애플리케이션이 종료되어 있는 동안에는 요청을 정상적으로 처리하지 못할 수 있습니다.

그렇다면 운영 환경에서는 어떻게 설정을 변경해야 할까요?

대표적으로 다음 두 가지 방법을 사용할 수 있습니다.

```text
Rolling Deployment
```

```text
Blue-Green Deployment
```

두 방식 모두 기존 애플리케이션을 한꺼번에 종료하지 않고 새로운 인스턴스를 준비하여 요청을 전환하는 전략으로 활용할 수 있습니다.

---

### 28. Rolling Deployment란?

Rolling Deployment는 애플리케이션 인스턴스를 순차적으로 교체하는 배포 방식입니다.

예를 들어 Spring Boot 애플리케이션이 세 개의 인스턴스로 실행 중이라고 가정하겠습니다.

```text
Instance A - 기존 설정

Instance B - 기존 설정

Instance C - 기존 설정
```

새로운 환경 변수를 적용해야 한다면 다음과 같이 교체할 수 있습니다.

```text
1단계

A: 새로운 설정
B: 기존 설정
C: 기존 설정
```

```text
2단계

A: 새로운 설정
B: 새로운 설정
C: 기존 설정
```

```text
3단계

A: 새로운 설정
B: 새로운 설정
C: 새로운 설정
```

이렇게 하면 모든 인스턴스를 동시에 종료하지 않고도 설정을 변경할 수 있습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Client"]

    B["Load Balancer"]

    C["Instance A - New Config"]

    D["Instance B - Old Config"]

    E["Instance C - Old Config"]

    A --> B

    B --> C
    B --> D
    B --> E
```

중요한 것은 새로운 인스턴스가 실제로 요청을 처리할 준비가 되었는지 확인한 다음 트래픽을 전달해야 한다는 점입니다.

따라서 Health Check와 Readiness Probe가 중요합니다.

또한 기존 인스턴스가 처리 중인 요청을 완료할 시간을 제공하는 Graceful Shutdown도 고려해야 합니다.

다만 Rolling Deployment 도중에는 이전 설정과 새로운 설정을 사용하는 인스턴스가 동시에 존재할 수 있습니다.

따라서 두 설정 사이의 호환성을 고려해야 합니다.

특히 데이터베이스 스키마나 인증 설정처럼 여러 인스턴스가 함께 사용하는 자원에 영향을 주는 변경이라면 더욱 주의해야 합니다.

---

### 29. Blue-Green Deployment란?

Blue-Green Deployment는 두 개의 실행 환경을 준비하고 요청을 전달할 대상을 전환하는 배포 방식입니다.

예를 들어 다음과 같은 구조가 있다고 가정하겠습니다.

```text
Blue

기존 설정
```

```text
Green

새로운 설정
```

현재는 Blue 환경에서 사용자 요청을 처리하고 있습니다.

```mermaid
flowchart TD
    A["Client"]

    B["Load Balancer"]

    C["Blue - Old Config"]

    D["Green - New Config"]

    A --> B

    B -->|"현재 트래픽"| C
    B -.->|"준비 중"| D
```

새로운 설정을 적용한 Green 환경을 실행합니다.

그리고 Health Check를 통해 정상적으로 동작하는지 확인합니다.

이후 Load Balancer가 Green으로 요청을 전달하도록 변경합니다.

```mermaid
flowchart TD
    A["Client"]

    B["Load Balancer"]

    C["Blue - Old Config"]

    D["Green - New Config"]

    A --> B

    B -.->|"대기 또는 롤백용"| C
    B -->|"현재 트래픽"| D
```

이 방식의 장점은 새로운 환경을 미리 준비할 수 있다는 점입니다.

또한 문제가 발생하면 이전 환경으로 트래픽을 다시 전환하는 방식으로 대응할 수 있습니다.

하지만 실제로 무중단에 가깝게 배포하려면 다음 조건이 필요합니다.

| 항목 | 고려할 내용 |
|---|---|
| Load Balancer | 새 인스턴스가 준비된 뒤 트래픽 전환 |
| Health Check | 애플리케이션의 준비 상태 확인 |
| Graceful Shutdown | 기존 요청 처리 완료 |
| 세션 관리 | 인스턴스 변경에 따른 세션 문제 |
| 데이터베이스 | 기존·신규 인스턴스의 스키마 호환성 |
| 롤백 | 이전 환경과 설정 보관 |

즉, Rolling Deployment나 Blue-Green Deployment라는 이름만 적용했다고 무조건 무중단 배포가 보장되는 것은 아닙니다.

트래픽 전환과 인스턴스 준비 상태, 기존 요청 처리까지 함께 설계해야 합니다.

---

### 30. Spring Boot의 Graceful Shutdown

Spring Boot에서는 애플리케이션 종료 시 진행 중인 요청을 처리할 시간을 제공하도록 Graceful Shutdown을 설정할 수 있습니다.

예를 들어 다음과 같습니다.

```yaml
server:
  shutdown: graceful

spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

여기서 중요한 부분은 다음과 같습니다.

```yaml
server:
  shutdown: graceful
```

Graceful Shutdown을 활성화합니다.

다음 설정은 종료 단계의 Timeout을 지정합니다.

```yaml
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

애플리케이션 종료 시점에 진행 중인 작업을 정리할 수 있는 시간을 설정합니다.

다만 실제 동작은 사용 중인 웹 서버와 요청 처리 방식에 따라 달라질 수 있습니다.

또한 Graceful Shutdown만으로 무중단 배포가 완성되는 것은 아닙니다.

새로운 인스턴스가 준비되기 전에 기존 인스턴스를 모두 종료하면 서비스 중단이 발생할 수 있습니다.

따라서 Load Balancer와 배포 시스템의 상태 확인 및 트래픽 전환 정책을 함께 구성해야 합니다.

---

### 런타임에 환경 설정을 변경할 수는 없을까?

지금까지는 설정을 변경할 때 애플리케이션을 다시 실행하는 방법을 살펴보았습니다.

하지만 모든 설정을 변경할 때마다 애플리케이션을 재배포하는 것이 적절한 것은 아닙니다.

예를 들어 쇼핑 서비스에서 할인율을 관리한다고 가정하겠습니다.

```text
기존 할인율

30%
```

운영 정책이 변경되어 할인율을 낮춰야 합니다.

```text
새 할인율

10%
```

할인율이 자주 변경되는 비즈니스 정책이라면 매번 Spring Boot 애플리케이션을 재배포하는 방식은 비효율적일 수 있습니다.

이러한 경우에는 설정을 런타임에 변경할 수 있는 구조를 고려할 수 있습니다.

대표적인 기술 중 하나가 Spring Cloud Config입니다.

---

### 31. Spring Cloud Config란?

Spring Cloud Config는 애플리케이션의 외부 설정을 중앙에서 관리할 수 있도록 지원하는 기술입니다.

대표적으로 다음과 같은 구조를 생각할 수 있습니다.

```mermaid
flowchart TD
    A["Git Configuration Repository"]

    B["Spring Cloud Config Server"]

    C["Spring Boot Instance A"]

    D["Spring Boot Instance B"]

    E["Spring Boot Instance C"]

    A --> B

    B --> C
    B --> D
    B --> E
```

설정값을 Config Server에서 제공하고 여러 Spring Boot 애플리케이션이 이를 조회할 수 있습니다.

예를 들어 다음과 같은 설정을 관리한다고 가정하겠습니다.

```yaml
feature:
  discount-rate: 0.30
```

이후 정책이 변경됩니다.

```yaml
feature:
  discount-rate: 0.10
```

Spring Cloud Config를 사용하면 이러한 설정을 중앙에서 관리할 수 있습니다.

하지만 여기서 중요한 점이 있습니다.

**Config Server에 저장된 설정이 변경되었다고 해서 모든 Spring Bean이 자동으로 즉시 변경되는 것은 아닙니다.**

설정 변경을 애플리케이션에 반영하기 위한 별도의 갱신 메커니즘이 필요합니다.

---

### 32. @RefreshScope란?

Spring Cloud에서는 설정 변경을 반영하는 데 사용할 수 있는 `@RefreshScope`를 제공합니다.

예를 들어 다음과 같은 Bean이 있다고 가정하겠습니다.

```java
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.context.config.annotation.RefreshScope;
import org.springframework.stereotype.Component;

@Component
@RefreshScope
public class DiscountPolicy {

    private final double discountRate;

    public DiscountPolicy(
            @Value("${feature.discount-rate}") double discountRate
    ) {
        this.discountRate = discountRate;
    }

    public long calculateDiscount(long price) {
        return Math.round(price * discountRate);
    }
}
```

이 Bean은 할인율을 설정값으로 주입받습니다.

```java
@Value("${feature.discount-rate}")
```

처음에는 다음 값을 사용합니다.

```text
discountRate = 0.30
```

설정이 변경되었다고 가정하겠습니다.

```text
discountRate = 0.10
```

적절한 설정 갱신 절차가 수행되면 `@RefreshScope`가 적용된 Bean은 기존 인스턴스의 캐시를 무효화하고 이후 사용 시 새로운 설정을 기반으로 다시 생성될 수 있습니다.

따라서 애플리케이션 전체를 종료하지 않고 일부 설정을 변경할 수 있습니다.

하지만 모든 Bean이 자동으로 갱신되는 것은 아닙니다.

또한 환경 변수 자체가 변경되는 것도 아닙니다.

정확하게는 다음 과정에 가깝습니다.

```text
Config Server 설정 변경
    |
    v
Spring 설정 소스 갱신
    |
    v
RefreshScope 대상 Bean 무효화
    |
    v
다음 사용 시 Bean 재생성
    |
    v
새로운 설정 사용
```

이 과정에서 중요한 것은 `@RefreshScope` 대상과 설정값의 갱신 방식입니다.

Spring Cloud의 버전과 사용 중인 설정 소스, Bean 구성에 따라 실제 동작이 달라질 수 있습니다.

---

### 33. Spring Cloud Config 설정 예제

Spring Cloud Config Client에서는 Config Server를 설정 소스로 가져오도록 구성할 수 있습니다.

예를 들어 다음과 같습니다.

```yaml
spring:
  application:
    name: shopping-service

  config:
    import: "optional:configserver:http://config-server:8888"
```

이 설정은 `shopping-service`라는 애플리케이션이 Config Server의 설정을 가져오도록 구성하는 예제입니다.

`optional:`이 있으므로 Config Server에 연결할 수 없는 경우에도 애플리케이션이 계속 시작될 수 있습니다.

실제 운영 환경에서는 설정을 반드시 가져와야 하는지에 따라 실패 정책을 결정해야 합니다.

필수 설정이 누락되어도 애플리케이션이 정상 시작되는 것이 오히려 위험할 수 있기 때문입니다.

또한 이 설정을 사용하려면 Spring Boot와 호환되는 Spring Cloud Config Client 의존성이 필요합니다.

Spring Boot와 Spring Cloud는 버전별 호환 관계가 있으므로 적절한 Spring Cloud Release Train을 선택해야 합니다.

---

### 34. Refresh Endpoint로 설정 갱신하기

Spring Cloud Context를 사용하는 애플리케이션에서는 설정에 따라 Refresh Endpoint를 사용할 수 있습니다.

예를 들어 다음과 같이 노출할 수 있습니다.

```yaml
management:
  endpoints:
    web:
      exposure:
        include:
          - health
          - info
          - refresh
```

이후 적절하게 구성된 내부 관리 환경에서 다음과 같은 요청으로 갱신을 트리거할 수 있습니다.

```bash
curl -X POST \
  http://localhost:8080/actuator/refresh
```

이 요청은 설정 소스를 다시 확인하고 RefreshScope 대상 Bean의 갱신을 유도하는 데 사용할 수 있습니다.

하지만 주의해야 할 점이 있습니다.

**Refresh Endpoint를 외부 인터넷에 인증 없이 공개해서는 안 됩니다.**

해당 엔드포인트는 애플리케이션의 런타임 설정에 영향을 줄 수 있습니다.

따라서 접근 제어와 인증, 감사 기록 등의 운영 정책이 필요합니다.

또한 단순히 `/actuator/refresh`를 호출한다고 모든 설정값과 리소스가 새롭게 생성되는 것은 아닙니다.

어떤 설정 소스가 다시 조회되는지, 어떤 Bean이 갱신되는지 확인해야 합니다.

---

### 35. 동적 설정 갱신과 OS 환경 변수 변경은 다르다

지금까지 살펴본 내용을 다시 구분해 보겠습니다.

예를 들어 다음 환경 변수가 있다고 가정하겠습니다.

```text
APP_MESSAGE=db-a
```

Java에서는 다음과 같이 조회합니다.

```java
System.getenv("APP_MESSAGE");
```

Spring Cloud Config에서 다른 설정을 새로 가져왔다고 해서 이 메서드의 결과가 자동으로 바뀌는 것은 아닙니다.

```text
System.getenv("APP_MESSAGE")

여전히 db-a
```

반면 Spring Cloud가 관리하는 PropertySource에 새 값이 반영되었다면 다음 설정은 달라질 수 있습니다.

```java
environment.getProperty("feature.discount-rate");
```

따라서 다음 세 가지를 구분해야 합니다.

| 변경 대상 | 의미 |
|---|---|
| OS 환경 변수 | 프로세스 실행 시 전달되는 환경 |
| Spring PropertySource | Spring이 조회하는 설정 소스 |
| Spring Bean | 설정값을 사용하도록 생성된 객체 |

Spring Cloud Config는 Spring 설정 소스와 Bean의 갱신을 지원하는 기술입니다.

기존 OS 환경 변수 자체를 변경하는 기술은 아닙니다.

이 차이를 이해해야 동적 설정 변경 기능을 올바르게 설계할 수 있습니다.

---

### 36. HikariCP는 왜 단순한 Refresh로 변경하기 어려울까?

Spring Boot에서 데이터베이스를 사용한다면 HikariCP를 사용하는 경우가 많습니다.

HikariCP는 데이터베이스 커넥션을 관리하는 Connection Pool입니다.

예를 들어 다음과 같은 설정이 있다고 가정하겠습니다.

```yaml
spring:
  datasource:
    url: ${DB_URL}
    username: ${DB_USERNAME}
    password: ${DB_PASSWORD}

    hikari:
      maximum-pool-size: 10
```

애플리케이션이 시작되면 이 설정을 바탕으로 DataSource와 Connection Pool이 구성됩니다.

```text
DB_URL
    |
    v
HikariDataSource 생성
    |
    v
Connection Pool 초기화
    |
    v
Database Connection 관리
```

그런데 데이터베이스 주소가 변경되었다고 가정하겠습니다.

```text
기존 DB

db-a
```

```text
새로운 DB

db-b
```

단순히 Spring Environment의 `DB_URL` 값을 변경하면 기존 Connection Pool도 새로운 DB를 바라볼까요?

그렇지 않습니다.

기존 HikariDataSource는 이미 데이터베이스 연결을 관리하고 있습니다.

따라서 새로운 주소를 실제 연결에 적용하려면 DataSource와 커넥션의 생명주기를 함께 고려해야 합니다.

Spring Cloud Context의 공식 문서에서도 `HikariDataSource`는 일반적인 Refresh 대상으로 취급하지 않으며, 기본적으로 `never-refreshable` 대상에 포함된다고 설명합니다.

하지만 여기서 추가로 구분해야 할 점이 있습니다.

**HikariCP의 모든 설정이 런타임에 변경 불가능하다는 의미는 아닙니다.**

예를 들어 HikariCP는 일부 풀 설정을 런타임에 조정할 수 있는 관리 기능을 제공합니다.

반면 JDBC URL이나 인증 정보처럼 연결 자체와 관련된 변경은 단순한 프로퍼티 갱신만으로 처리할 수 없습니다.

따라서 DB 주소나 인증 정보를 변경하는 경우에는 안전한 DataSource 교체 전략 또는 애플리케이션 재배포를 고려하는 것이 일반적으로 더 명확합니다.

특히 운영 중인 트랜잭션과 기존 커넥션의 처리까지 함께 고려해야 합니다.

---

### 37. Kubernetes에서도 같은 문제가 발생할까?

Docker뿐 아니라 Kubernetes에서도 비슷한 문제가 발생할 수 있습니다.

예를 들어 ConfigMap의 값을 환경 변수로 전달한다고 가정하겠습니다.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_MESSAGE: db-a
```

이 설정을 Pod의 환경 변수로 사용하는 경우 새로운 Pod를 생성할 때 해당 값이 전달됩니다.

그런데 ConfigMap의 값을 다음과 같이 변경하면 어떨까요?

```yaml
data:
  APP_MESSAGE: db-b
```

기존 Pod의 환경 변수가 자동으로 변경될까요?

일반적으로 그렇지 않습니다.

ConfigMap에서 환경 변수로 주입한 값은 기존 컨테이너에 자동 반영되지 않습니다.

따라서 새로운 Pod를 생성해야 변경된 환경 변수를 전달받을 수 있습니다.

예를 들어 다음 명령을 사용할 수 있습니다.

```bash
kubectl rollout restart deployment/my-app
```

이 명령은 Deployment의 Pod를 순차적으로 다시 생성하도록 유도합니다.

다만 실제 무중단에 가까운 배포를 위해서는 Replica 수와 Readiness Probe, Rolling Update 전략 등을 함께 구성해야 합니다.

또한 ConfigMap을 볼륨으로 마운트하는 경우에는 동작이 다릅니다.

볼륨으로 마운트된 ConfigMap의 파일 내용은 조건에 따라 갱신될 수 있습니다.

하지만 파일이 갱신되었다고 해서 Spring Boot Bean이 자동으로 다시 바인딩되는 것은 아닙니다.

즉, 다음 세 단계를 구분해야 합니다.

```text
ConfigMap 변경

마운트된 파일 변경

Spring Bean 설정 변경
```

각 단계가 자동으로 연결되는 것은 아닙니다.

---

### 38. 런타임 설정 변경이 반드시 더 좋은 설계일까?

지금까지 Spring Cloud Config와 RefreshScope를 살펴보았습니다.

그렇다면 모든 환경 변수를 동적으로 변경할 수 있도록 설계하는 것이 좋을까요?

반드시 그렇지는 않습니다.

설정의 성격에 따라 적절한 전략이 다릅니다.

예를 들어 다음과 같은 설정이 있습니다.

```text
Database URL

OAuth Redirect URI

Server Port

Thread Pool Size

할인율

Feature Flag

추천 알고리즘 가중치
```

이 설정들은 변경 빈도와 변경 영향 범위가 다릅니다.

따라서 하나의 방식으로 관리하기보다 성격에 따라 분류하는 것이 좋습니다.

| 설정 | 변경 빈도 | 권장 접근 |
|---|---|---|
| DB URL | 낮음 | 배포 또는 명시적 리소스 교체 |
| OAuth Redirect URI | 낮음 | 설정 검증 후 배포 |
| Server Port | 낮음 | 프로세스 재시작 |
| Connection Pool 크기 | 상황에 따라 다름 | 지원되는 런타임 변경 범위 확인 |
| 할인율 | 높을 수 있음 | DB·동적 설정 관리 검토 |
| Feature Flag | 높을 수 있음 | Feature Flag 시스템 |
| 추천 정책 | 높을 수 있음 | 동적 정책 저장소 및 버전 관리 |

여기서 중요한 원칙은 다음과 같습니다.

**자주 변경되는 비즈니스 정책과 애플리케이션 실행 환경을 구성하는 설정을 구분해야 합니다.**

예를 들어 DB URL은 애플리케이션이 연결할 인프라를 결정합니다.

반면 할인율은 비즈니스 정책입니다.

할인율이 자주 변경된다면 반드시 환경 변수로 관리해야 할 이유는 없습니다.

오히려 데이터베이스나 별도의 설정 관리 시스템에서 정책을 관리하는 것이 더 적절할 수 있습니다.

---

### 39. 비즈니스 정책은 DB에서 동적으로 관리할 수도 있다

예를 들어 쇼핑 서비스의 할인율을 자주 변경해야 한다고 가정하겠습니다.

이 값을 환경 변수로 관리하는 대신 데이터베이스에서 관리할 수 있습니다.

```text
discount_policy
    |
    |-- policy_id
    |
    |-- discount_rate
    |
    |-- enabled
    |
    |-- version
```

예를 들어 다음과 같은 데이터가 있습니다.

| policy_id | discount_rate | enabled | version |
|---|---:|---|---:|
| DEFAULT | 0.30 | true | 1 |

이후 운영자가 할인율을 변경합니다.

```text
discount_rate = 0.10
```

애플리케이션은 필요에 따라 최신 정책을 조회하거나 캐시를 갱신할 수 있습니다.

이때도 중요한 문제가 있습니다.

**요청 처리 중 할인율이 변경되면 어떻게 해야 할까요?**

예를 들어 주문 생성 과정에서 다음 작업을 수행한다고 가정하겠습니다.

```text
상품 금액 조회
    |
    v
할인율 조회
    |
    v
할인 금액 계산
    |
    v
주문 생성
```

이 과정에서 할인율이 변경되면 같은 주문 안에서 서로 다른 할인율을 사용할 가능성이 있습니다.

따라서 비즈니스 정책을 동적으로 변경하더라도 요청 단위의 일관성을 유지해야 합니다.

예를 들어 주문 시작 시점에 정책 버전을 결정하고 해당 주문에서는 동일한 정책을 사용하는 방법을 고려할 수 있습니다.

```text
Order

Discount Policy Version = 1
```

이렇게 하면 정책 변경 이후에도 과거 주문에 어떤 할인 정책이 적용되었는지 추적할 수 있습니다.

이처럼 동적 설정은 단순한 기술 문제가 아니라 데이터 일관성과 비즈니스 정책 설계 문제로 연결됩니다.

---

### 실무에서의 활용

#### 1. 설정이 어디에서 로딩되는지 먼저 확인하기

환경 변수 변경이 반영되지 않는다면 가장 먼저 다음 질문을 해야 합니다.

**이 설정값은 어디에서 읽고 있는가?**

예를 들어 다음과 같은 경우가 있습니다.

```text
Shell에서 Export

Docker Compose의 environment

Docker Compose의 env_file

Spring application.yml

Spring config.import

Spring Cloud Config

별도 dotenv 라이브러리
```

설정 소스가 다르면 변경 사항을 반영하는 방법도 다릅니다.

따라서 `.env` 파일을 수정했는데 적용되지 않는다고 해서 무조건 Spring Boot의 문제라고 판단해서는 안 됩니다.

#### 2. Spring Environment의 우선순위를 확인하기

Spring Boot에서는 동일한 설정 키가 여러 설정 소스에 존재할 수 있습니다.

예를 들어 다음과 같습니다.

```yaml
demo:
  message: local
```

그런데 실행 환경에서는 다음 변수를 전달했습니다.

```bash
DEMO_MESSAGE=production java -jar app.jar
```

Spring Boot의 설정 우선순위에 따라 환경 변수 값이 설정 파일의 값을 덮어쓸 수 있습니다.

따라서 외부 설정 파일을 수정했는데도 값이 변경되지 않는다면 더 높은 우선순위의 PropertySource가 존재하는지 확인해야 합니다.

예를 들어 다음 항목을 점검할 수 있습니다.

| 설정 소스 | 확인할 내용 |
|---|---|
| Command-line Arguments | 실행 명령에 설정값이 포함되어 있는가? |
| Java System Properties | `-D` 옵션으로 값이 지정되어 있는가? |
| OS 환경 변수 | 기존 값이 Export되어 있는가? |
| `application.yml` | 다른 프로파일에서 값을 덮어쓰는가? |
| Config Server | 원격 설정이 적용되고 있는가? |

설정 변경 문제는 파일 로딩 문제가 아니라 프로퍼티 우선순위 문제일 수도 있습니다.

#### 3. Docker 컨테이너의 환경 변수를 직접 확인하기

Docker에서 문제가 발생했다면 컨테이너가 어떤 환경 변수로 생성되었는지 확인해야 합니다.

다음 명령어를 사용할 수 있습니다.

```bash
docker inspect \
  --format '{{range .Config.Env}}{{println .}}{{end}}' \
  spring-app
```

컨테이너 내부에서도 확인할 수 있습니다.

```bash
docker exec spring-app printenv APP_MESSAGE
```

이 두 값을 비교하면 환경 변수가 컨테이너에 어떻게 전달되었는지 확인할 수 있습니다.

다만 실제 운영 환경에서 전체 환경 변수를 출력하면 민감한 값이 노출될 수 있습니다.

따라서 비밀번호나 API Key 등이 포함된 환경 변수 목록을 로그나 외부 시스템에 그대로 저장하지 않도록 주의해야 합니다.

#### 4. Docker Compose 설정을 검증하기

Compose 설정에 어떤 값이 적용되는지 확인하려면 다음 명령을 사용할 수 있습니다.

```bash
docker compose config
```

이 명령은 Compose 구성을 해석한 결과를 확인하는 데 사용합니다.

예를 들어 다음과 같은 설정이 있습니다.

```yaml
environment:
  APP_MESSAGE: ${APP_MESSAGE}
```

`.env` 파일에 다음 값이 있다면 다음과 같이 해석될 수 있습니다.

```text
APP_MESSAGE=db-a
```

다만 `docker compose config`의 출력에는 민감한 설정값이 포함될 수 있습니다.

따라서 출력 결과를 외부에 공유하거나 CI 로그에 남길 때 주의해야 합니다.

#### 5. 설정 변경과 이미지 변경을 구분하기

환경 변수만 수정했다면 애플리케이션 이미지를 다시 빌드할 필요가 없는 경우가 많습니다.

예를 들어 다음과 같은 상황입니다.

```text
애플리케이션 코드 변경 없음

Docker 이미지 변경 없음

환경 변수만 변경
```

이 경우 다음처럼 컨테이너만 재생성할 수 있습니다.

```bash
docker compose up -d \
  --no-build \
  --force-recreate app
```

반면 Java 코드가 변경되었다면 새로운 JAR와 이미지가 필요할 수 있습니다.

따라서 변경 대상에 따라 배포 단계를 구분해야 합니다.

#### 6. 설정 누락을 조기에 감지하기

설정이 존재하지 않는 상태로 애플리케이션을 실행하면 런타임에 오류가 발생할 수 있습니다.

예를 들어 다음과 같은 설정입니다.

```yaml
oauth:
  kakao:
    redirect-uri: ${KAKAO_REDIRECT_URI}
```

필수 설정이 존재하지 않는다면 시작 과정에서 오류가 발생하도록 구성할 수 있습니다.

또는 `@ConfigurationProperties`와 Bean Validation을 이용해 설정값을 검증할 수 있습니다.

예를 들어 Redirect URI가 비어 있지 않아야 한다는 조건을 설정할 수 있습니다.

이렇게 하면 잘못된 환경 설정이 운영 환경에 배포되는 문제를 줄이는 데 도움이 됩니다.

#### 7. 설정 변경 이력을 관리하기

설정을 변경한 뒤 문제가 발생했을 때는 다음 정보를 확인할 수 있어야 합니다.

```text
언제 변경되었는가?

누가 변경했는가?

어떤 값이 변경되었는가?

어떤 애플리케이션 버전에 적용되었는가?

어떤 인스턴스에 반영되었는가?
```

따라서 설정도 버전과 변경 이력을 관리하는 것이 좋습니다.

다만 비밀번호나 인증 토큰의 실제 값을 일반적인 Git 저장소에 저장해서는 안 됩니다.

민감한 설정은 적절한 Secret 관리 시스템을 활용하고, 변경 이력에는 필요한 메타데이터를 기록하는 방식이 적절합니다.

#### 8. 설정 변경 시 여러 인스턴스의 일관성을 고려하기

애플리케이션이 여러 인스턴스로 실행 중이라면 일부 인스턴스만 새로운 설정을 사용할 수 있습니다.

```text
Instance A

Discount Rate = 30%
```

```text
Instance B

Discount Rate = 10%
```

이 상태에서 Load Balancer가 요청을 분산한다면 사용자가 어떤 인스턴스로 요청하는지에 따라 다른 결과를 받을 수 있습니다.

따라서 중요한 비즈니스 정책을 동적으로 변경할 때는 인스턴스별 설정 버전을 관리하거나 일관된 정책 적용 시점을 정의하는 것이 좋습니다.

#### 9. RefreshScope를 모든 Bean에 적용하지 않기

`@RefreshScope`를 사용하면 일부 Bean의 설정 갱신을 지원할 수 있습니다.

하지만 모든 Bean에 무조건 적용하는 것은 적절하지 않습니다.

예를 들어 다음과 같은 Bean은 주의해야 합니다.

```text
DataSource

Connection Pool

Thread Pool

외부 시스템 Client

상태를 가진 Singleton Bean
```

이러한 Bean은 생성 시점에 외부 리소스를 확보하거나 내부 상태를 유지할 수 있습니다.

따라서 설정을 변경하려면 기존 리소스의 정리와 새로운 리소스의 생성까지 고려해야 합니다.

단순히 Bean을 다시 생성하는 것만으로 안전한 설정 변경이 보장되는 것은 아닙니다.

#### 10. 운영 설정과 비즈니스 설정을 구분하기

다음 두 설정을 비교해 보겠습니다.

```text
DB_URL
```

```text
DISCOUNT_RATE
```

`DB_URL`은 애플리케이션이 연결할 데이터베이스를 결정하는 실행 환경 설정입니다.

반면 `DISCOUNT_RATE`는 비즈니스 정책입니다.

두 값을 동일하게 `.env`로 관리해야 할 필요는 없습니다.

설정의 변경 빈도와 영향 범위에 따라 다른 저장소와 갱신 방식을 적용할 수 있습니다.

#### 11. 설정 변경이 필요한 경우와 배포가 필요한 경우를 구분하기

환경 변수를 변경할 때마다 반드시 애플리케이션을 다시 빌드해야 하는 것은 아닙니다.

하지만 런타임 변경이 가능한 설정이라고 해서 반드시 재배포 없이 변경해야 하는 것도 아닙니다.

예를 들어 OAuth Redirect URI나 DB 연결 정보는 변경 영향이 크기 때문에 새로운 배포를 통해 반영하는 편이 운영상 명확할 수 있습니다.

반면 할인 정책이나 Feature Flag는 런타임 갱신이 더 적절할 수 있습니다.

따라서 설정 변경 전략은 기술적 가능성뿐 아니라 운영 안정성을 기준으로 결정해야 합니다.

#### 12. 설정 갱신 자체도 테스트해야 한다

동적 설정 변경 기능을 구현했다면 다음 상황을 테스트해야 합니다.

```text
설정이 정상적으로 갱신되는가?

기존 요청은 올바르게 처리되는가?

새로운 요청은 새 설정을 사용하는가?

여러 인스턴스에서 동일한 설정이 적용되는가?

잘못된 설정을 적용했을 때 롤백할 수 있는가?

설정 서버에 장애가 발생하면 어떻게 동작하는가?
```

설정 변경 기능도 애플리케이션의 중요한 동작입니다.

따라서 단순히 설정값이 변경되는지만 확인하는 것이 아니라 실제 서비스 동작과 데이터 일관성까지 검증해야 합니다.

---

### .env 변경 시 발생하는 문제를 해결하는 순서

설정 변경이 반영되지 않는 문제가 발생했다면 다음 순서로 확인할 수 있습니다.

```mermaid
flowchart TD
    A["설정 변경이 반영되지 않음"]

    B["설정 소스 확인"]

    C{"OS 환경 변수인가?"}

    D["프로세스 실행 환경 확인"]

    E["Spring Config Data 확인"]

    F{"Docker 사용?"}

    G["Container Config.Env 확인"]

    H["PropertySource 우선순위 확인"]

    I["Bean 바인딩 방식 확인"]

    J{"런타임 갱신 구조 존재?"}

    K["새 프로세스 또는 컨테이너 생성"]

    L["Refresh 메커니즘 검증"]

    A --> B
    B --> C

    C -->|"YES"| D
    C -->|"NO"| E

    D --> F
    F -->|"YES"| G
    F -->|"NO"| H

    E --> H
    G --> H

    H --> I
    I --> J

    J -->|"NO"| K
    J -->|"YES"| L
```

이 흐름에서 가장 중요한 것은 **설정 파일이 변경되었다는 사실과 실행 중인 애플리케이션의 설정이 변경되었다는 사실을 구분하는 것**입니다.

---

### 정리

Spring Boot에서 `.env` 파일을 수정했는데도 변경된 값이 적용되지 않는 이유를 이해하려면 운영체제와 JVM, Spring Boot, Docker의 설정 전달 과정을 함께 살펴봐야 합니다.

먼저 `.env` 파일은 환경 설정을 저장한 일반적인 텍스트 파일입니다.

운영체제는 `.env` 파일을 자동으로 찾아 읽지 않습니다.

또한 기본적인 Spring Boot 애플리케이션도 `.env`를 반드시 자동으로 읽는 것은 아닙니다.

Shell이나 Docker, 별도의 라이브러리 또는 Spring Boot의 Config Data 기능 등을 통해 설정을 전달하거나 로딩해야 합니다.

Shell에서 환경 변수를 전달하여 Java 애플리케이션을 실행하는 경우에는 다음과 같은 흐름으로 동작합니다.

```text
.env 파일
    |
    v
Shell에서 설정 로딩
    |
    v
환경 변수 Export
    |
    v
Java 프로세스 실행
    |
    v
JVM에서 환경 변수 조회
    |
    v
Spring Environment 구성
    |
    v
Bean 생성 및 설정 바인딩
```

이 과정에서 가장 중요한 점은 **실행 중인 Java 프로세스가 `.env` 파일을 지속적으로 감시하지 않는다는 것**입니다.

따라서 파일을 수정했다고 해서 `System.getenv()`의 결과가 자동으로 변경되지 않습니다.

또한 Spring Boot의 일반적인 Bean은 생성 시점에 설정값을 주입받기 때문에 외부 파일 변경만으로 기존 필드가 자동 갱신되지 않습니다.

Docker를 사용하는 경우에는 한 단계가 더 추가됩니다.

```text
.env 파일
    |
    v
Docker 컨테이너 생성
    |
    v
Container Config.Env
    |
    v
컨테이너 시작
    |
    v
Java 프로세스 실행
    |
    v
Spring Boot 초기화
```

Docker는 컨테이너를 생성할 때 환경 변수를 설정합니다.

따라서 호스트의 환경 변수 파일을 수정해도 기존 컨테이너의 `Config.Env`는 자동으로 변경되지 않습니다.

특히 다음 명령어는 기존 컨테이너를 다시 시작하는 작업입니다.

```bash
docker compose restart
```

새로운 컨테이너를 생성하지 않으므로 변경된 환경 변수를 자동으로 적용하지 않습니다.

반면 다음 명령어는 새로운 환경 설정으로 컨테이너를 재생성할 수 있습니다.

```bash
docker compose up -d \
  --no-build \
  --force-recreate app
```

이 경우 새로운 환경 변수가 전달되고 Spring Boot가 해당 값으로 초기화됩니다.

여기서 중요한 것은 **환경 변수만 변경했다면 반드시 애플리케이션을 다시 빌드할 필요는 없다는 점**입니다.

동일한 JAR나 Docker 이미지를 새로운 환경 설정으로 실행할 수 있습니다.

다만 실제 운영 환경에서는 재시작 과정에서 서비스 중단이 발생할 수 있습니다.

이를 해결하기 위해 Rolling Deployment나 Blue-Green Deployment를 활용할 수 있습니다.

새로운 설정을 적용한 인스턴스를 먼저 준비하고, 정상적으로 동작하는 것을 확인한 뒤 트래픽을 전환하는 방식입니다.

또한 모든 설정이 반드시 재시작을 통해 변경되어야 하는 것은 아닙니다.

Spring Cloud Config와 `@RefreshScope`를 활용하면 일부 설정을 런타임에 갱신할 수 있습니다.

하지만 이 방식은 OS 환경 변수를 직접 변경하는 것이 아닙니다.

Spring이 관리하는 설정 소스를 갱신하고 필요한 Bean을 다시 구성하는 방식입니다.

따라서 이미 생성된 HikariCP와 같은 리소스의 설정이 자동으로 변경된다고 가정해서는 안 됩니다.

결국 설정 변경 전략은 다음과 같이 구분할 수 있습니다.

| 설정 종류 | 적절한 변경 방식 |
|---|---|
| OS 환경 변수 | 새로운 프로세스 실행 |
| Docker 환경 변수 | 새로운 컨테이너 생성 |
| 일반적인 Spring Bean 설정 | Bean 재생성 또는 애플리케이션 재시작 |
| Spring Cloud 동적 설정 | 지원되는 Refresh 메커니즘 |
| DB 연결 설정 | 안전한 리소스 교체 또는 재배포 |
| 자주 변경되는 비즈니스 정책 | DB·설정 서버·Feature Flag 시스템 |

이러한 구분을 통해 설정이 반영되지 않는 이유를 파악하고, 불필요한 빌드와 배포를 줄이며, 운영 환경에서 안전한 변경 전략을 선택할 수 있습니다.

#### 한 줄 요약

**`.env` 파일을 변경해도 실행 중인 Spring Boot 애플리케이션의 설정이 자동으로 변경되지 않는 이유는 프로세스 환경 변수와 Spring Bean의 설정이 일반적으로 실행·초기화 시점에 결정되기 때문이다. Docker에서는 환경 변수가 컨테이너 생성 시점에 설정되므로 변경 사항을 적용하려면 컨테이너를 재생성해야 하며, 런타임 설정 갱신이 필요한 경우에는 Spring Cloud Config 등의 별도 메커니즘을 설계해야 한다.**
