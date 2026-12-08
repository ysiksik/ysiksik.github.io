---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 땡이의 SpringBoot 알아보기
date: '2026-12-08 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 땡이의 SpringBoot 알아보기
[https://youtu.be/XRyt-2BOkAI?si=8AsbUyJGA6lBoIF5](https://youtu.be/XRyt-2BOkAI?si=8AsbUyJGA6lBoIF5)

# 땡이의 SpringBoot 알아보기  
* toc
{:toc}

---


### Spring Boot 완벽 이해 - Standalone, Opinionated, Starter와 Auto-Configuration 내부 동작 원리

Spring Framework를 이용해 웹 애플리케이션을 개발한다고 가정해 보겠습니다.

우리가 만들려는 기능은 간단합니다.

사용자가 HTTP 요청을 보내면 서버에서 데이터를 조회하여 JSON 형태로 응답하는 REST API입니다.

예를 들어 다음과 같은 API를 구현할 수 있습니다.

```http
GET /api/members/1 HTTP/1.1
Host: localhost:8080
```

서버는 다음과 같이 응답합니다.

```json
{
  "id": 1,
  "name": "홍길동"
}
```

기능 자체는 복잡하지 않습니다.

하지만 실제 웹 애플리케이션을 개발하려면 비즈니스 로직 외에도 여러 구성요소가 필요합니다.

대표적으로 다음과 같습니다.

- HTTP 요청을 처리할 웹 서버
- Servlet 기반 웹 애플리케이션 실행 환경
- HTTP 요청과 컨트롤러를 연결하는 Spring MVC
- JSON 직렬화 및 역직렬화
- 애플리케이션 설정
- 의존성 라이브러리 관리
- 로깅
- 데이터베이스 연결
- Spring Bean 등록 및 초기화

이러한 구성요소를 모두 직접 선택하고 설정해야 한다면 간단한 기능을 개발하기 전부터 많은 작업이 필요합니다.

예를 들어 웹 애플리케이션을 개발하기 위해 Tomcat을 설치하고, Spring MVC를 설정하고, JSON 변환 라이브러리를 선택하고, 각 라이브러리의 버전 호환성까지 확인해야 할 수 있습니다.

Spring Framework는 이러한 기술들을 유연하게 조합할 수 있다는 장점이 있습니다.

하지만 선택의 자유가 크다는 것은 개발자가 결정해야 할 사항도 많다는 의미입니다.

**Spring Boot는 이러한 반복적인 설정과 의사결정의 부담을 줄이기 위해 등장했습니다.**

Spring Boot를 사용하면 개발자는 최소한의 설정으로 Spring 기반 애플리케이션을 개발하고 실행할 수 있습니다.

그렇다면 Spring Boot는 어떻게 이러한 편의성을 제공하는 것일까요?

단순히 Spring Framework에 몇 가지 기능을 추가한 것일까요?

이를 이해하려면 Spring Boot의 세 가지 핵심 특징을 살펴봐야 합니다.

1. **Standalone:** 독립적으로 실행할 수 있는 애플리케이션
2. **Opinionated:** 검증된 기본 선택지를 제공하는 설계 철학
3. **Auto-Configuration:** 실행 환경에 맞는 Spring 구성을 자동으로 적용하는 기능

세 가지 특징은 서로 독립적인 기능처럼 보이지만 실제로는 긴밀하게 연결되어 있습니다.

Spring Boot는 Starter를 통해 필요한 라이브러리를 제공하고, 의존성 버전을 관리하며, 자동 구성을 통해 적절한 Spring Bean을 등록합니다.

그리고 내장 웹 서버와 실행 가능한 JAR 구조를 이용해 애플리케이션을 독립적으로 실행할 수 있도록 지원합니다.

이번 글에서는 이러한 동작을 실제 코드와 내부 구현을 중심으로 살펴보겠습니다.

---

### 개념

#### Spring Framework란?

Spring Framework는 Java 애플리케이션을 개발하기 위한 다양한 기능을 제공하는 프레임워크입니다.

대표적으로 다음과 같은 기능을 제공합니다.

| 기능 | 주요 역할 |
|---|---|
| IoC Container | 객체의 생성과 의존성 관리 |
| Dependency Injection | 객체 간 의존성 주입 |
| Spring MVC | HTTP 요청과 응답 처리 |
| Transaction Management | 트랜잭션 관리 |
| Spring AOP | 공통 관심사 분리 |
| Validation | 데이터 검증 |
| Data Access | 데이터 접근 기술과 통합 |

예를 들어 다음과 같은 Service 클래스가 있다고 가정하겠습니다.

```java
@Service
public class MemberService {

    public String findMemberName(Long memberId) {
        return "홍길동";
    }
}
```

Spring은 `@Service`가 적용된 클래스를 Bean으로 등록할 수 있습니다.

그리고 다른 객체에서 해당 Bean을 사용할 수 있도록 의존성을 주입합니다.

```java
@RestController
@RequestMapping("/api/members")
public class MemberController {

    private final MemberService memberService;

    public MemberController(MemberService memberService) {
        this.memberService = memberService;
    }

    @GetMapping("/{memberId}")
    public String findMember(
            @PathVariable Long memberId
    ) {
        return memberService.findMemberName(memberId);
    }
}
```

이처럼 Spring Framework는 웹 애플리케이션을 개발하는 데 필요한 다양한 기능을 제공합니다.

하지만 Spring Framework와 Spring Boot는 동일한 개념이 아닙니다.

#### Spring Boot란?

Spring Boot는 Spring Framework를 기반으로 애플리케이션을 더 빠르고 편리하게 구성하고 실행하도록 지원하는 프로젝트입니다.

Spring Boot가 Spring Framework를 대체하는 것은 아닙니다.

Spring Boot는 Spring Framework 위에서 동작하면서 반복적인 설정을 자동화하고 적절한 기본값을 제공합니다.

두 기술의 관계를 단순화하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Boot Application"]

    B["Spring Boot"]
    C["Spring Framework"]
    D["JVM"]

    A --> B
    B --> C
    C --> D
```

각각의 역할은 다음과 같습니다.

| 구분 | Spring Framework | Spring Boot |
|---|---|---|
| 주요 목적 | 애플리케이션 개발을 위한 핵심 기능 제공 | Spring 애플리케이션의 설정과 실행 간소화 |
| IoC / DI | 제공 | Spring Framework 기능 활용 |
| 웹 개발 | Spring MVC 등 제공 | 관련 라이브러리와 자동 설정 제공 |
| 라이브러리 구성 | 개발자가 조합 가능 | Starter로 기본 조합 제공 |
| 버전 관리 | 별도 구성 필요 | BOM 기반 버전 관리 지원 |
| Bean 설정 | 명시적 설정 및 컴포넌트 스캔 | 조건부 자동 구성 지원 |
| 실행 | 별도 실행 환경 구성 가능 | 실행 가능한 JAR 및 내장 서버 지원 |

즉, **Spring Framework가 애플리케이션을 개발하기 위한 기반이라면 Spring Boot는 그 기반을 더 쉽게 사용할 수 있도록 지원하는 도구**입니다.

---

### 왜 사용하는가?

Spring Boot의 필요성을 이해하려면 Spring Boot가 제공하는 주요 편의 기능이 어떤 문제를 해결하는지 살펴봐야 합니다.

대표적인 문제는 다음 세 가지입니다.

**첫 번째는 실행 환경의 복잡성입니다.**

웹 애플리케이션을 실행하기 위해 별도의 WAS를 설치하고 배포하는 과정이 필요할 수 있습니다.

**두 번째는 라이브러리 선택과 버전 관리입니다.**

웹 개발에 필요한 라이브러리를 하나씩 선택하고 호환성을 확인해야 합니다.

**세 번째는 Spring 설정의 복잡성입니다.**

필요한 Bean과 설정 클래스를 직접 등록하고 구성해야 합니다.

Spring Boot는 이러한 문제를 다음과 같이 해결합니다.

| 기존의 부담 | Spring Boot의 접근 |
|---|---|
| 외부 WAS 설치 및 배포 관리 | 내장 웹 서버와 실행 가능한 JAR |
| 라이브러리 조합 선택 | Starter |
| 라이브러리 버전 호환성 관리 | Dependency Management 및 BOM |
| 반복적인 Bean 설정 | Auto-Configuration |

이제 각각의 동작 원리를 자세히 살펴보겠습니다.

---

### Standalone - 독립 실행형 애플리케이션

#### Standalone이란?

Standalone은 애플리케이션을 독립적으로 실행할 수 있다는 의미입니다.

Spring Boot에서는 필요한 실행 구성요소를 애플리케이션과 함께 패키징하여 실행 가능한 JAR 파일을 생성할 수 있습니다.

예를 들어 다음과 같은 명령으로 애플리케이션을 실행할 수 있습니다.

```bash
java -jar application.jar
```

이때 별도로 설치한 Tomcat에 WAR 파일을 배포하지 않아도 웹 애플리케이션을 실행할 수 있습니다.

어떻게 이러한 구조가 가능해졌을까요?

먼저 기존 웹 애플리케이션의 배포 구조부터 살펴보겠습니다.

---

### Spring Boot 이전의 전통적인 배포 방식

전통적인 Java 웹 애플리케이션에서는 WAR 파일을 외부 WAS에 배포하는 방식을 많이 사용했습니다.

예를 들어 Tomcat을 이용하는 경우 다음과 같은 절차를 거칠 수 있습니다.

1. 서버에 Java 실행 환경을 준비합니다.
2. Tomcat을 설치합니다.
3. Tomcat의 설정을 구성합니다.
4. 애플리케이션을 WAR 파일로 패키징합니다.
5. WAR 파일을 Tomcat에 배포합니다.
6. Tomcat을 실행합니다.

구조를 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["Java Web Application"]

    B["WAR Packaging"]

    C["External Tomcat"]

    D["Application Deployment"]

    E["Application Running"]

    A --> B
    B --> D
    C --> D
    D --> E
```

#### WAR란?

WAR는 Web Application Archive의 약자입니다.

Java 웹 애플리케이션을 배포하기 위한 아카이브 형식입니다.

일반적인 WAR 파일은 다음과 같은 구조를 가질 수 있습니다.

```text
application.war
│
├── META-INF/
│
├── WEB-INF/
│   ├── classes/
│   ├── lib/
│   └── web.xml
│
└── static/
```

여기서 중요한 디렉터리는 `WEB-INF`입니다.

| 디렉터리 | 역할 |
|---|---|
| `WEB-INF/classes` | 컴파일된 애플리케이션 클래스 |
| `WEB-INF/lib` | 애플리케이션에서 사용하는 라이브러리 |
| `WEB-INF/web.xml` | 전통적인 Servlet 애플리케이션 배포 설정 |

`web.xml`은 전통적인 배포 방식의 설정 파일이며, 최신 Servlet 애플리케이션에서 항상 필요한 것은 아닙니다.

이러한 WAR 파일은 일반적으로 외부 Servlet Container에서 실행됩니다.

대표적인 Servlet Container가 Tomcat입니다.

#### WAS란?

WAS는 Web Application Server의 약자입니다.

Java 웹 애플리케이션을 실행하는 서버 환경을 의미할 때 사용됩니다.

Tomcat은 정확하게는 Servlet Container이며, Java 웹 애플리케이션을 실행하는 데 널리 사용됩니다.

Tomcat은 HTTP 요청을 수신하고 Servlet을 실행하며, Spring MVC의 `DispatcherServlet`과 같은 구성요소가 동작할 수 있는 환경을 제공합니다.

개념적으로 다음과 같습니다.

```text
External Tomcat
    |
    └── Web Application
          |
          ├── DispatcherServlet
          |
          ├── Controller
          |
          ├── Service
          |
          └── Repository
```

Spring Boot를 사용하지 않는다고 해서 반드시 이러한 배포 방식만 사용할 수 있는 것은 아닙니다.

하지만 Spring Boot가 보편화되기 전에는 외부 Servlet Container에 WAR를 배포하는 방식이 흔하게 사용되었습니다.

---

### Spring Boot의 내장 웹 서버

Spring Boot에서는 Tomcat과 같은 웹 서버를 애플리케이션의 의존성으로 포함할 수 있습니다.

별도로 설치된 Tomcat을 사용하는 대신 애플리케이션이 시작될 때 내장 Tomcat을 초기화하고 실행하는 방식입니다.

```mermaid
flowchart TD
    A["Spring Boot Application"]

    subgraph JAR["Executable JAR"]
        B["Application Classes"]
        C["Spring Framework"]
        D["Embedded Tomcat"]
        E["Other Dependencies"]
    end

    A --> JAR

    JAR --> F["java -jar"]

    F --> G["Embedded Tomcat Start"]

    G --> H["HTTP Request Handling"]
```

이 구조에서는 애플리케이션과 웹 서버가 함께 실행됩니다.

예를 들어 다음과 같은 Spring Boot 애플리케이션이 있다고 가정하겠습니다.

```java
package com.example.demo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class DemoApplication {

    public static void main(String[] args) {

        SpringApplication.run(
                DemoApplication.class,
                args
        );
    }
}
```

일반적인 Spring Boot 웹 애플리케이션에서는 `SpringApplication.run()`을 호출하면 다음 과정이 진행됩니다.

```text
main() 실행
    |
    v
SpringApplication.run()
    |
    v
ApplicationContext 생성
    |
    v
설정 및 Bean 등록
    |
    v
내장 웹 서버 초기화
    |
    v
HTTP 요청 대기
```

여기서 중요한 것은 개발자가 Tomcat을 직접 생성하고 실행하는 코드를 작성하지 않았다는 사실입니다.

Spring Boot가 관련 설정을 분석하고 적절한 웹 서버를 구성하기 때문입니다.

#### 내장 웹 서버의 장점

내장 웹 서버 방식은 다음과 같은 장점을 제공합니다.

| 장점 | 설명 |
|---|---|
| 실행 환경 단순화 | 별도의 외부 WAS 설치 과정 감소 |
| 배포 편의성 | 실행 가능한 JAR를 이용한 배포 |
| 환경 일관성 | 애플리케이션과 서버 라이브러리 버전을 함께 관리 |
| 컨테이너 배포 | Docker와 같은 환경에 적용하기 편리 |
| 실행 자동화 | 명령어 기반 실행 및 종료 관리 |

다만 Standalone이 운영 환경 관리가 완전히 필요 없다는 의미는 아닙니다.

JVM, 메모리, CPU, 포트, 네트워크, 로그, TLS 등의 운영 요소는 여전히 관리해야 합니다.

또한 Spring Boot는 내장 웹 서버 방식뿐 아니라 외부 Servlet Container에 배포하는 WAR 방식도 지원합니다.

---

### 실행 가능한 JAR의 내부 구조

Spring Boot의 실행 가능한 JAR는 일반적인 라이브러리 JAR와 다른 구조를 가집니다.

대표적으로 다음과 같습니다.

```text
application.jar
│
├── META-INF/
│   └── MANIFEST.MF
│
├── BOOT-INF/
│   ├── classes/
│   │   └── com/example/demo/
│   │
│   └── lib/
│       ├── spring-boot-*.jar
│       ├── spring-context-*.jar
│       ├── spring-webmvc-*.jar
│       ├── tomcat-embed-*.jar
│       └── ...
│
└── org/springframework/boot/loader/
    └── ...
```

여기서 중요한 디렉터리는 다음 두 가지입니다.

**BOOT-INF/classes**

애플리케이션에서 작성한 클래스와 리소스가 포함됩니다.

**BOOT-INF/lib**

실행에 필요한 의존성 라이브러리가 포함됩니다.

Spring Boot는 실행 가능한 JAR에 포함된 라이브러리를 로딩할 수 있도록 별도의 Launcher를 제공합니다.

일반적인 Java의 클래스 로딩 방식만으로는 JAR 내부에 포함된 또 다른 JAR를 일반적인 클래스패스처럼 사용하는 데 제약이 있기 때문입니다.

Spring Boot의 Launcher는 이러한 구조를 지원합니다.

따라서 다음 명령으로 애플리케이션을 실행할 수 있습니다.

```bash
java -jar application.jar
```

이때 `java -jar`를 실행하면 Spring Boot의 Launcher가 애플리케이션 실행에 필요한 클래스와 의존성을 로딩하고 실제 애플리케이션의 시작 클래스를 실행합니다.

즉, **Standalone의 핵심은 WAS가 사라진 것이 아니라 애플리케이션 실행 구성에 내장되었다는 점**입니다.

---

### Opinionated - Spring Boot가 제공하는 기본 선택

Spring Boot의 두 번째 특징은 Opinionated입니다.

Opinionated는 특정한 설계 철학이나 기본 선택을 제공한다는 의미입니다.

Spring Framework는 매우 유연합니다.

예를 들어 웹 애플리케이션을 개발할 때 다양한 라이브러리와 구현 방식을 선택할 수 있습니다.

하지만 선택지가 많으면 개발자가 결정해야 할 항목도 증가합니다.

```text
웹 애플리케이션 개발
    |
    ├── 어떤 웹 서버를 사용할까?
    |
    ├── 어떤 JSON 라이브러리를 사용할까?
    |
    ├── 어떤 로깅 라이브러리를 사용할까?
    |
    ├── 어떤 라이브러리 버전을 사용할까?
    |
    └── 어떻게 설정을 구성할까?
```

모든 프로젝트에서 이러한 의사결정을 처음부터 수행한다면 개발 시작까지 많은 시간이 필요할 수 있습니다.

Spring Boot는 이에 대한 기본 선택을 제공합니다.

예를 들어 일반적인 Servlet 기반 웹 애플리케이션을 개발한다면 다음과 같은 구성을 제공할 수 있습니다.

```text
Spring MVC

Embedded Tomcat

JSON Serialization

Logging
```

이러한 기본 선택을 통해 개발자는 일반적인 환경에서 필요한 구성을 일일이 선택하지 않고도 개발을 시작할 수 있습니다.

중요한 것은 **Spring Boot가 특정 기술만 사용하도록 강제하는 것이 아니라 합리적인 기본값을 제공한다는 점**입니다.

필요하다면 기본 구성을 변경할 수 있습니다.

이러한 철학을 구현하는 대표적인 기능이 Starter입니다.

---

### Starter란?

Starter는 특정 기능을 개발하는 데 필요한 의존성들을 미리 조합해 제공하는 의존성 묶음입니다.

예를 들어 웹 애플리케이션을 개발할 때 다음 라이브러리들이 필요하다고 가정하겠습니다.

```text
Spring MVC

Spring Web

Embedded Tomcat

JSON Library

Logging
```

개발자가 각 라이브러리를 직접 추가할 수도 있습니다.

하지만 Spring Boot Starter를 사용하면 관련 의존성을 함께 가져올 수 있습니다.

#### Spring Boot 3.x의 웹 Starter

Spring Boot 3.x에서는 일반적으로 다음 의존성을 사용했습니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
}
```

이 Starter는 Spring MVC 기반 웹 애플리케이션을 개발하는 데 필요한 주요 의존성을 제공합니다.

#### Spring Boot 4.x의 웹 Starter

Spring Boot 4.x에서는 보다 구체적인 이름의 Starter가 권장됩니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
}
```

Spring Boot 4.2 기준으로 `spring-boot-starter-web`도 호환성을 위해 제공되지만 `spring-boot-starter-webmvc` 사용이 권장됩니다.

이러한 차이를 알고 있어야 기존 Spring Boot 3.x 프로젝트와 최신 Spring Boot 4.x 프로젝트의 설정을 혼동하지 않을 수 있습니다.

#### Starter를 추가하면 어떤 일이 발생할까?

Gradle에 다음 의존성을 추가했다고 가정하겠습니다.

```gradle
implementation 'org.springframework.boot:spring-boot-starter-webmvc'
```

Gradle은 해당 Starter가 선언한 전이 의존성(Transitive Dependencies)을 함께 해결합니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["spring-boot-starter-webmvc"]

    A --> B["Spring MVC"]
    A --> C["Spring Web"]
    A --> D["Embedded Tomcat"]
    A --> E["JSON Support"]
    A --> F["Logging Support"]
```

위 그림은 주요 기능을 중심으로 단순화한 것입니다.

실제 의존성 그래프에는 더 많은 라이브러리와 중간 의존성이 포함됩니다.

여기서 반드시 구분해야 할 점이 있습니다.

**Starter는 의존성을 제공하는 기능이고, Auto-Configuration은 해당 의존성을 바탕으로 Spring 설정을 구성하는 기능입니다.**

Starter가 Tomcat 라이브러리를 가져오는 것과 Spring Boot가 Tomcat을 초기화하는 것은 서로 다른 단계입니다.

```text
Gradle
    |
    | Starter 의존성 해결
    v
Tomcat 라이브러리 확보
    |
    v
Spring Boot 실행
    |
    | Auto-Configuration
    v
Tomcat 관련 설정 적용
    |
    v
내장 Tomcat 실행
```

즉, 라이브러리의 다운로드는 Gradle과 같은 빌드 도구가 담당합니다.

Spring Boot의 자동 구성은 확보된 라이브러리와 실행 환경을 확인하여 관련 설정을 적용합니다.

---

### Starter와 Auto-Configuration의 차이

두 개념은 함께 등장하기 때문에 혼동하기 쉽습니다.

하지만 역할을 구분하면 명확합니다.

| 구분 | Starter | Auto-Configuration |
|---|---|---|
| 주요 목적 | 필요한 라이브러리 제공 | 필요한 Spring 설정 자동 적용 |
| 동작 시점 | 빌드의 의존성 해결 단계 | 애플리케이션 컨텍스트 구성 단계 |
| 주요 대상 | JAR 라이브러리 | Configuration과 Bean |
| 예시 | Tomcat 라이브러리 추가 | 내장 Tomcat 초기화 설정 |
| 주요 구성 | Gradle/Maven 의존성 메타데이터 | `@AutoConfiguration`, `@Conditional` |

따라서 Starter를 추가했다고 해서 모든 관련 Bean이 반드시 등록되는 것은 아닙니다.

자동 구성에는 조건이 존재하기 때문입니다.

이 부분은 Auto-Configuration에서 자세히 살펴보겠습니다.

---

### Dependency Management - 의존성 버전 관리

Starter를 이용하면 여러 라이브러리를 한 번에 가져올 수 있습니다.

하지만 또 다른 문제가 남아 있습니다.

**라이브러리 간 버전 호환성은 어떻게 관리할까요?**

예를 들어 다음과 같은 라이브러리를 사용한다고 가정하겠습니다.

```text
Spring Framework

Jackson

Tomcat

HikariCP

Hibernate

H2 Database
```

이러한 라이브러리는 각각 독립적으로 버전이 변경됩니다.

모든 라이브러리의 최신 버전을 무조건 조합한다고 해서 안정적으로 동작하는 것은 아닙니다.

예를 들어 특정 라이브러리에서 메서드의 시그니처가 변경되거나 다른 라이브러리와의 호환성이 달라질 수 있습니다.

이 경우 다음과 같은 문제가 발생할 수 있습니다.

```text
NoSuchMethodError

ClassNotFoundException

NoClassDefFoundError
```

따라서 의존성 버전을 적절하게 관리해야 합니다.

Spring Boot는 이를 위해 BOM을 제공합니다.

---

### BOM(Bill of Materials)이란?

BOM은 여러 라이브러리의 버전을 일관되게 관리하기 위한 메타데이터입니다.

Spring Boot에서는 `spring-boot-dependencies`라는 BOM을 제공합니다.

예를 들어 다음과 같은 의존성 버전 정보를 관리할 수 있습니다.

```text
spring-boot-dependencies
    |
    ├── Spring Framework 버전
    |
    ├── Jackson 버전
    |
    ├── Tomcat 버전
    |
    ├── HikariCP 버전
    |
    ├── Hibernate 버전
    |
    └── H2 Database 버전
```

BOM은 라이브러리의 버전 선택을 관리하는 역할을 합니다.

중요한 것은 BOM을 사용한다고 해당 라이브러리가 모두 프로젝트에 추가되는 것은 아니라는 점입니다.

예를 들어 BOM에 H2의 버전 정보가 존재하더라도 H2 의존성을 선언하지 않았다면 H2가 자동으로 추가되는 것은 아닙니다.

이를 구분하면 다음과 같습니다.

**Starter**

> 어떤 라이브러리를 사용할 것인가?

**BOM**

> 해당 라이브러리의 어떤 버전을 사용할 것인가?

---

### Spring Boot의 의존성 버전 관리 예제

다음은 Spring Boot 4.2.0을 기준으로 구성한 Gradle 예제입니다.

#### build.gradle

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.0'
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

    implementation platform(
        org.springframework.boot.gradle.plugin.SpringBootPlugin.BOM_COORDINATES
    )

    implementation 'org.springframework.boot:spring-boot-starter-webmvc'

    implementation 'org.springframework.boot:spring-boot-starter-jdbc'

    runtimeOnly 'com.h2database:h2'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

여기서는 Spring Boot의 BOM을 Gradle의 `platform()` 기능으로 가져오도록 설정했습니다.

핵심 코드는 다음과 같습니다.

```gradle
implementation platform(
    org.springframework.boot.gradle.plugin.SpringBootPlugin.BOM_COORDINATES
)
```

Spring Boot Gradle Plugin이 제공하는 `BOM_COORDINATES`를 이용하면 Spring Boot Plugin의 버전과 일치하는 BOM을 사용할 수 있습니다.

그리고 H2 데이터베이스를 다음과 같이 추가했습니다.

```gradle
runtimeOnly 'com.h2database:h2'
```

잘 살펴보면 H2 버전을 직접 작성하지 않았습니다.

```gradle
// 별도 버전 지정 없음
runtimeOnly 'com.h2database:h2'
```

이것이 가능한 이유는 BOM이 H2의 관리 대상 버전 정보를 제공하기 때문입니다.

#### Dependency Management Plugin을 사용하는 방식

Spring Boot 프로젝트에서는 다음과 같은 방식도 사용할 수 있습니다.

```gradle
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.0'
    id 'io.spring.dependency-management' version '1.1.7'
}
```

Spring Boot Plugin과 Dependency Management Plugin을 함께 사용하면 Spring Boot의 BOM을 자동으로 가져올 수 있습니다.

따라서 두 가지 방식 중 프로젝트에 적절한 방식을 선택할 수 있습니다.

| 방식 | 특징 |
|---|---|
| `io.spring.dependency-management` | Spring Boot Plugin과 연동하여 BOM 관리 |
| Gradle `platform()` | Gradle 기본 BOM 지원 기능 활용 |

중요한 점은 Spring Boot Plugin을 추가했다는 사실만으로 Gradle의 모든 의존성 버전이 자동으로 관리되는 것은 아니라는 것입니다.

실제로 BOM을 적용하는 구성이 필요합니다.

---

### 실제 적용된 의존성 버전 확인하기

Gradle에서는 다음 명령으로 의존성 그래프를 확인할 수 있습니다.

```bash
./gradlew dependencies --configuration runtimeClasspath
```

이 명령은 애플리케이션 실행 시 사용하는 의존성 목록을 출력합니다.

Windows PowerShell에서는 다음과 같이 실행합니다.

```powershell
.\gradlew.bat dependencies --configuration runtimeClasspath
```

출력 결과에는 실제로 선택된 라이브러리 버전이 표시됩니다.

예를 들어 특정 라이브러리의 버전만 확인하고 싶다면 `dependencyInsight`를 사용할 수 있습니다.

```bash
./gradlew dependencyInsight \
    --dependency h2 \
    --configuration runtimeClasspath
```

PowerShell에서는 다음과 같습니다.

```powershell
.\gradlew.bat dependencyInsight --dependency h2 --configuration runtimeClasspath
```

이 명령은 H2 라이브러리의 버전이 어떻게 선택되었는지 확인하는 데 도움이 됩니다.

특히 다음과 같은 상황에서 유용합니다.

- 의도하지 않은 라이브러리 버전이 선택된 경우
- 전이 의존성 간 충돌이 발생한 경우
- Spring Boot 버전 변경 이후 의존성이 달라진 경우
- 보안 취약점이 있는 라이브러리의 버전을 확인해야 하는 경우

실무에서는 단순히 `build.gradle`에 선언된 버전뿐 아니라 실제 해결된 의존성 버전을 확인하는 것이 중요합니다.

---

### Spring Boot의 Opinionated 철학은 강제가 아니다

여기서 한 가지 오해를 정리할 필요가 있습니다.

Spring Boot가 기본 선택을 제공한다고 해서 개발자가 다른 선택을 할 수 없는 것은 아닙니다.

예를 들어 기본적으로 Tomcat을 사용하는 프로젝트에서 다른 Servlet Container가 필요하다면 의존성을 변경할 수 있습니다.

마찬가지로 Spring Boot가 자동으로 등록하는 Bean이 적절하지 않다면 직접 Bean을 정의하여 기본 구성을 대체할 수 있는 경우도 있습니다.

Spring Boot의 중요한 설계 철학은 다음과 같습니다.

**일반적인 상황에서는 편리한 기본값을 제공하되, 특별한 요구사항이 존재하면 개발자가 변경할 수 있도록 한다.**

이 특징은 Auto-Configuration의 조건부 Bean 등록 방식과 연결됩니다.

---

### Auto-Configuration - 자동 구성

Spring Boot의 세 번째 핵심 특징은 Auto-Configuration입니다.

Auto-Configuration은 클래스패스와 설정 정보, 기존 Bean의 존재 여부 등을 확인하여 적절한 Spring 구성을 자동으로 적용하는 기능입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Spring MVC 라이브러리 존재

Tomcat 라이브러리 존재

Servlet 웹 애플리케이션 환경
```

Spring Boot는 이러한 조건을 바탕으로 Spring MVC와 웹 서버에 필요한 구성을 적용할 수 있습니다.

또 다른 예를 생각해 보겠습니다.

```text
JDBC 라이브러리 존재

HikariCP 라이브러리 존재

H2 Database 존재
```

Spring Boot는 적절한 조건을 만족한다면 `DataSource` 등을 자동으로 구성할 수 있습니다.

개발자가 모든 설정 클래스를 직접 작성하지 않아도 되는 것입니다.

---

### 일반적인 Spring Bean 등록 과정

자동 구성을 이해하기 전에 먼저 일반적인 Bean 등록 방식을 살펴보겠습니다.

Spring에서는 `@Configuration`과 `@Bean`을 이용해 객체를 등록할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Configuration
public class MemberConfig {

    @Bean
    public MemberService memberService() {

        return new MemberService();
    }
}
```

Spring은 해당 설정 클래스를 처리하면서 `@Bean` 메서드의 반환값을 Spring Bean으로 등록할 수 있습니다.

개념적으로 다음과 같습니다.

```mermaid
flowchart TD
    A["ApplicationContext 생성"]

    A --> B["@Configuration 처리"]

    B --> C["@Bean 메서드 확인"]

    C --> D["Bean Definition 등록"]

    D --> E["Bean 생성 및 초기화"]

    E --> F["Spring Container"]
```

여기서 주의해야 할 점이 있습니다.

Spring이 `@Bean` 메서드를 발견하면 반드시 그 즉시 실행하는 것은 아닙니다.

일반적으로 먼저 Bean Definition을 등록하고, Bean의 스코프와 초기화 정책에 따라 실제 객체를 생성합니다.

예를 들어 일반적인 Singleton Bean은 컨텍스트 초기화 과정에서 미리 생성될 수 있습니다.

반면 Lazy Bean은 실제 필요한 시점에 생성될 수 있습니다.

따라서 Bean Definition 등록과 객체 생성을 구분하면 Spring의 내부 동작을 더 정확하게 이해할 수 있습니다.

---

### Auto-Configuration의 기본 동작

Spring Boot의 자동 구성은 미리 준비된 설정 클래스를 활용합니다.

다만 해당 설정이 무조건 적용되는 것은 아닙니다.

설정 클래스와 Bean 등록 메서드에는 여러 조건을 적용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@AutoConfiguration
@ConditionalOnClass(DataSource.class)
public class ExampleAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public ExampleService exampleService() {

        return new ExampleService();
    }
}
```

위 코드는 자동 구성의 원리를 설명하기 위한 간단한 예제입니다.

각 애노테이션의 역할은 다음과 같습니다.

| 애노테이션 | 역할 |
|---|---|
| `@AutoConfiguration` | 자동 구성 클래스 선언 |
| `@ConditionalOnClass` | 특정 클래스가 존재할 때 적용 |
| `@ConditionalOnMissingBean` | 해당 Bean이 존재하지 않을 때 적용 |

이처럼 Spring Boot는 조건을 확인하여 어떤 자동 구성을 적용할지 결정합니다.

전체 과정을 단순화하면 다음과 같습니다.

```text
애플리케이션 시작
    |
    v
Auto-Configuration 후보 탐색
    |
    v
자동 구성 제외 및 조건 평가
    |
    v
적용할 설정 클래스 결정
    |
    v
Bean Definition 등록
    |
    v
필요한 Bean 생성 및 초기화
```

여기서 중요한 부분은 **자동 구성을 위한 후보 클래스들을 Spring Boot가 어떻게 발견하는가**입니다.

이를 이해하려면 `AutoConfiguration.imports` 파일을 알아야 합니다.

---

### AutoConfiguration.imports란?

Spring Boot는 자동 구성 후보 클래스를 찾기 위해 특별한 리소스 파일을 사용합니다.

파일의 정확한 이름은 다음과 같습니다.

```text
org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

이 파일은 다음 디렉터리에 위치합니다.

```text
META-INF/spring/
```

따라서 전체 경로는 다음과 같습니다.

```text
META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

이 파일에는 자동 구성에 사용할 클래스의 전체 이름이 기록됩니다.

예를 들어 다음과 같습니다.

```text
com.example.config.DatabaseAutoConfiguration
com.example.config.CacheAutoConfiguration
com.example.config.MessagingAutoConfiguration
```

각 줄에는 자동 구성 클래스의 FQCN(Fully Qualified Class Name)을 작성합니다.

여기서 중요한 점이 있습니다.

**이 파일에 등록된 클래스가 모두 실제 Bean을 등록하는 것은 아닙니다.**

이 파일은 어디까지나 자동 구성의 후보 목록을 제공하는 역할입니다.

실제로 어떤 설정이 적용될지는 조건 평가 결과에 따라 달라집니다.

---

### AutoConfiguration.imports가 필요한 이유

Spring Boot에서 자동 구성 후보를 찾아야 한다고 가정하겠습니다.

가능한 방법 중 하나는 클래스패스에 존재하는 모든 클래스를 분석하면서 자동 구성 클래스를 찾는 것입니다.

하지만 이러한 방식은 비효율적일 수 있습니다.

대신 Spring Boot는 미리 정의한 메타데이터를 활용합니다.

```text
Library JAR
    |
    └── META-INF/
          |
          └── spring/
                |
                └── AutoConfiguration.imports
```

이 파일에 자동 구성 클래스의 이름이 기록되어 있다면 해당 파일을 읽어 후보를 확보할 수 있습니다.

즉, 모든 클래스를 하나씩 로딩해 `@AutoConfiguration`이 존재하는지 확인할 필요는 없습니다.

클래스패스에서 해당 이름의 리소스를 찾고, 그 리소스에 기록된 클래스 이름을 읽는 방식입니다.

이 차이는 중요합니다.

**자동 구성은 모든 라이브러리의 모든 클래스를 무조건 탐색하는 구조가 아니라, 클래스패스에서 자동 구성 후보를 선언한 리소스를 찾아 활용하는 구조입니다.**

---

### AutoConfiguration.imports의 버전별 변화

Spring Boot의 자동 구성 등록 방식은 버전에 따라 달라졌습니다.

과거에는 `spring.factories` 파일을 사용했습니다.

예를 들어 다음과 같은 구조입니다.

```text
META-INF/
    └── spring.factories
```

Spring Boot 2.x의 일부 버전에서는 다음과 같이 자동 구성 클래스를 등록했습니다.

```properties
org.springframework.boot.autoconfigure.EnableAutoConfiguration=\
com.example.config.DatabaseAutoConfiguration,\
com.example.config.CacheAutoConfiguration
```

Spring Boot 2.7부터는 새로운 `AutoConfiguration.imports` 방식이 도입되었습니다.

이후 Spring Boot 3.x부터는 자동 구성 등록에 새로운 파일 방식이 사용됩니다.

버전별 차이를 정리하면 다음과 같습니다.

| Spring Boot 버전 | 자동 구성 등록 방식 |
|---|---|
| 초기 2.x 계열 | `spring.factories` |
| 2.7 | `AutoConfiguration.imports` 도입 및 기존 방식 호환 |
| 3.x | `AutoConfiguration.imports` |
| 4.x | `AutoConfiguration.imports` |

따라서 최신 Spring Boot 프로젝트에서 커스텀 자동 구성을 만들 때는 `AutoConfiguration.imports`를 사용해야 합니다.

---

### Auto-Configuration은 어떻게 시작될까?

자동 구성의 내부 동작을 이해하려면 다음 애노테이션부터 살펴봐야 합니다.

```java
@SpringBootApplication
```

일반적인 Spring Boot 애플리케이션의 시작 클래스에는 이 애노테이션이 적용되어 있습니다.

```java
@SpringBootApplication
public class DemoApplication {

    public static void main(String[] args) {

        SpringApplication.run(
                DemoApplication.class,
                args
        );
    }
}
```

그렇다면 `@SpringBootApplication`은 어떤 역할을 할까요?

#### @SpringBootApplication의 내부 구조

`@SpringBootApplication`은 여러 기능을 결합한 편의 애노테이션입니다.

주요 구성은 다음과 같습니다.

```text
@SpringBootApplication
    |
    ├── @SpringBootConfiguration
    |
    ├── @EnableAutoConfiguration
    |
    └── @ComponentScan
```

각각의 역할을 살펴보겠습니다.

| 애노테이션 | 역할 |
|---|---|
| `@SpringBootConfiguration` | Spring Boot 애플리케이션의 설정 클래스 표시 |
| `@EnableAutoConfiguration` | 자동 구성 활성화 |
| `@ComponentScan` | 지정된 범위의 컴포넌트 탐색 |

여기서 자동 구성과 직접 연결되는 애노테이션은 다음과 같습니다.

```java
@EnableAutoConfiguration
```

`@EnableAutoConfiguration`은 Spring Boot의 자동 구성 기능을 활성화합니다.

이 애노테이션의 내부에는 `@Import`를 이용한 자동 구성 선택 구조가 연결되어 있습니다.

개념적으로 다음과 같습니다.

```java
@Import(AutoConfigurationImportSelector.class)
public @interface EnableAutoConfiguration {
}
```

위 코드는 핵심 관계만 표현한 것으로 실제 애노테이션에는 추가 설정과 메타데이터가 존재합니다.

중요한 것은 `@Import`입니다.

---

### @Import와 ImportSelector

Spring의 `@Import`는 다른 설정 클래스나 등록 로직을 가져올 수 있도록 지원합니다.

예를 들어 다음과 같이 사용할 수 있습니다.

```java
@Configuration
@Import(DatabaseConfig.class)
public class ApplicationConfig {
}
```

이 경우 `DatabaseConfig`에 정의된 설정을 함께 처리할 수 있습니다.

그런데 가져올 설정 클래스가 실행 환경에 따라 달라져야 한다면 어떻게 해야 할까요?

이때 `ImportSelector`를 사용할 수 있습니다.

#### ImportSelector란?

`ImportSelector`는 가져올 설정 클래스의 이름을 동적으로 선택할 수 있도록 지원하는 인터페이스입니다.

핵심 메서드는 다음과 같습니다.

```java
String[] selectImports(
        AnnotationMetadata importingClassMetadata
);
```

이 메서드는 사용할 설정 클래스의 전체 이름이 담긴 배열을 반환합니다.

예를 들어 다음과 같이 구현할 수 있습니다.

```java
public class ExampleImportSelector
        implements ImportSelector {

    @Override
    public String[] selectImports(
            AnnotationMetadata importingClassMetadata
    ) {

        return new String[] {
                "com.example.config.DatabaseConfig",
                "com.example.config.CacheConfig"
        };
    }
}
```

이를 `@Import`로 연결할 수 있습니다.

```java
@Configuration
@Import(ExampleImportSelector.class)
public class ApplicationConfig {
}
```

이제 Spring은 `ExampleImportSelector`가 반환한 설정 클래스를 가져올 수 있습니다.

여기서 핵심은 다음과 같습니다.

**ImportSelector는 설정 클래스를 직접 생성하는 객체가 아니라, Spring이 가져올 설정 클래스의 이름을 선택하는 역할을 합니다.**

이 원리를 Spring Boot 자동 구성에 적용한 것이 `AutoConfigurationImportSelector`입니다.

---

### AutoConfigurationImportSelector란?

`AutoConfigurationImportSelector`는 Spring Boot의 자동 구성 후보를 선택하는 핵심 구성요소입니다.

이 클래스는 `DeferredImportSelector`를 구현합니다.

`DeferredImportSelector`는 일반적인 설정 처리 과정에서 다른 설정들을 고려한 뒤 가져올 구성을 선택할 수 있도록 지원하는 인터페이스입니다.

Spring Boot의 자동 구성이 사용자 정의 설정을 고려하여 적용될 수 있는 중요한 기반입니다.

전체 관계를 살펴보겠습니다.

```mermaid
flowchart TD
    A["@SpringBootApplication"]

    A --> B["@EnableAutoConfiguration"]

    B --> C["@Import"]

    C --> D["AutoConfigurationImportSelector"]

    D --> E["자동 구성 후보 조회"]

    E --> F["후보 필터링 및 정렬"]

    F --> G["적용할 설정 클래스"]

    G --> H["Spring Bean 등록"]
```

이제 실제로 어떤 과정을 통해 자동 구성 후보를 가져오는지 살펴보겠습니다.

---

### AutoConfigurationImportSelector의 내부 동작

Spring Boot의 내부 동작을 이해하기 위해 다음 메서드를 중심으로 살펴보겠습니다.

```java
selectImports()
```

```java
getAutoConfigurationEntry()
```

```java
getCandidateConfigurations()
```

이 메서드들은 자동 구성 후보 조회와 선택 과정에 관여합니다.

다만 실제 구현에서는 `DeferredImportSelector.Group`을 통한 그룹 처리도 활용되므로 단순히 `selectImports()` 하나만 순차적으로 실행한다고 이해해서는 안 됩니다.

#### 1. 자동 구성 메타데이터 확인

Spring Boot는 자동 구성을 활성화한 애노테이션과 관련 설정 정보를 확인합니다.

이 과정에서 제외할 자동 구성 등의 정보도 고려할 수 있습니다.

예를 들어 다음과 같은 설정이 존재할 수 있습니다.

```java
@SpringBootApplication(
        exclude = {
                ExampleAutoConfiguration.class
        }
)
```

이처럼 개발자는 특정 자동 구성을 제외하도록 설정할 수 있습니다.

#### 2. 자동 구성 후보 조회

다음 단계에서는 자동 구성 후보를 조회합니다.

핵심 역할을 수행하는 메서드가 다음과 같습니다.

```java
getCandidateConfigurations()
```

Spring Boot는 이 과정에서 `ImportCandidates`를 활용할 수 있습니다.

핵심 관계를 단순화하면 다음과 같습니다.

```java
ImportCandidates.load(
        AutoConfiguration.class,
        classLoader
);
```

이 코드는 내부 동작의 핵심 개념을 설명하기 위해 단순화한 형태입니다.

여기서 중요한 것은 `AutoConfiguration.class`입니다.

Spring Boot는 해당 애노테이션에 대응하는 자동 구성 후보 목록을 읽습니다.

`ImportCandidates`는 정해진 규칙에 따라 리소스 경로를 결정합니다.

이 경우 최종 리소스 경로는 다음과 같습니다.

```text
META-INF/spring/
org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

실제 파일 이름은 위 두 줄을 이어 붙인 하나의 경로입니다.

```text
META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

클래스패스에 존재하는 JAR에서 해당 리소스들을 찾아 읽고 자동 구성 후보 클래스 이름을 수집합니다.

#### 3. 중복된 후보 제거

여러 라이브러리에서 자동 구성 후보를 제공할 수 있습니다.

Spring Boot는 수집한 후보 목록을 처리하는 과정에서 중복 항목을 제거합니다.

#### 4. 제외 대상 처리

애플리케이션에서 명시적으로 제외한 자동 구성은 적용 대상에서 제거합니다.

예를 들어 다음 설정이 존재할 수 있습니다.

```properties
spring.autoconfigure.exclude=com.example.config.ExampleAutoConfiguration
```

이 경우 해당 자동 구성은 제외 대상이 됩니다.

#### 5. 후보 필터링 및 조건 평가

자동 구성 후보는 클래스패스의 존재 여부나 설정 조건 등을 기반으로 필터링될 수 있습니다.

또한 실제 Configuration 처리 과정에서도 다양한 `@Conditional` 조건이 평가됩니다.

#### 6. 자동 구성 적용

최종적으로 선택한 자동 구성 클래스들은 Spring의 Configuration 처리 과정에 전달됩니다.

이후 Bean Definition을 등록하고 필요한 Bean을 생성합니다.

이 전체 과정을 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["@EnableAutoConfiguration"]

    A --> B["AutoConfigurationImportSelector"]

    B --> C["ImportCandidates"]

    C --> D["AutoConfiguration.imports 조회"]

    D --> E["자동 구성 후보 수집"]

    E --> F["중복 제거"]

    F --> G["제외 대상 처리"]

    G --> H["후보 필터링 및 정렬"]

    H --> I["Configuration 처리"]

    I --> J["@Conditional 조건 평가"]

    J --> K{"조건 충족?"}

    K -->|"YES"| L["Bean Definition 등록"]

    K -->|"NO"| M["자동 구성 적용 제외"]

    L --> N["Bean 생성 및 초기화"]
```

여기서 가장 중요한 점은 **후보를 찾는 과정과 실제 Bean을 등록하는 과정이 구분된다는 사실**입니다.

자동 구성 후보 목록에 존재한다는 이유만으로 관련 Bean이 반드시 생성되는 것은 아닙니다.

---

### @Conditional - 자동 구성이 적용되는 조건

Spring Boot 자동 구성에서 중요한 기능 중 하나는 조건부 설정입니다.

대표적으로 다음과 같은 애노테이션을 사용합니다.

| 애노테이션 | 적용 조건 |
|---|---|
| `@ConditionalOnClass` | 특정 클래스가 클래스패스에 존재 |
| `@ConditionalOnMissingClass` | 특정 클래스가 존재하지 않음 |
| `@ConditionalOnBean` | 특정 Bean이 존재 |
| `@ConditionalOnMissingBean` | 특정 Bean이 존재하지 않음 |
| `@ConditionalOnProperty` | 특정 설정값이 조건을 만족 |
| `@ConditionalOnWebApplication` | 웹 애플리케이션 환경 |
| `@ConditionalOnResource` | 특정 리소스가 존재 |
| `@ConditionalOnExpression` | 지정한 표현식이 참 |

예를 들어 다음 설정을 생각해 보겠습니다.

```java
@AutoConfiguration
@ConditionalOnClass(DataSource.class)
public class ExampleDataSourceAutoConfiguration {
}
```

`DataSource` 클래스가 클래스패스에 존재할 때 해당 자동 구성을 적용할 수 있습니다.

반면 다음과 같은 조건을 추가하면 기존 Bean의 존재 여부도 확인할 수 있습니다.

```java
@Bean
@ConditionalOnMissingBean
public ExampleService exampleService() {

    return new ExampleService();
}
```

이 경우 같은 타입의 Bean이 이미 존재한다면 기본 Bean 등록을 건너뛸 수 있습니다.

이것이 Spring Boot 자동 구성의 중요한 설계 철학입니다.

**기본 Bean을 제공하지만 개발자가 직접 정의한 Bean이 있다면 그 설정을 우선하도록 설계할 수 있습니다.**

---

### @ConditionalOnClass와 @ConditionalOnMissingBean의 차이

두 애노테이션은 자주 함께 사용되지만 검사 대상이 다릅니다.

#### @ConditionalOnClass

```java
@ConditionalOnClass(ExampleService.class)
```

클래스패스에 `ExampleService`라는 클래스가 존재하는지 확인합니다.

여기서 클래스가 존재한다는 사실은 해당 클래스의 객체가 Spring Bean으로 등록되어 있다는 뜻이 아닙니다.

예를 들어 의존성 라이브러리를 추가했다면 특정 클래스가 클래스패스에 존재할 수 있습니다.

하지만 해당 타입의 Bean이 반드시 등록되는 것은 아닙니다.

#### @ConditionalOnMissingBean

```java
@ConditionalOnMissingBean(ExampleService.class)
```

Spring BeanFactory에 해당 조건에 맞는 Bean이 등록되어 있는지 확인합니다.

따라서 두 조건은 다음처럼 구분할 수 있습니다.

```text
@ConditionalOnClass

필요한 라이브러리 또는 클래스가 존재하는가?
```

```text
@ConditionalOnMissingBean

사용자가 이미 해당 기능의 Bean을 제공했는가?
```

이러한 조건을 조합하면 Spring Boot는 다양한 환경에서 필요한 기본 설정을 제공하면서도 사용자 정의 구성을 존중할 수 있습니다.

---

### 예제 - 직접 Auto-Configuration 구현하기

지금까지 설명한 내부 동작을 이해하기 위해 간단한 자동 구성을 직접 만들어 보겠습니다.

목표는 다음과 같습니다.

**애플리케이션에서 `GreetingService`를 직접 Bean으로 등록하지 않아도 자동으로 생성되도록 구성합니다.**

또한 사용자가 별도의 `GreetingService`를 등록하면 자동 구성의 기본 Bean은 등록되지 않도록 만들겠습니다.

Spring Boot 4.2.0과 Java 21을 기준으로 작성합니다.

#### 1. 프로젝트 구조

```text
demo/
│
├── build.gradle
├── settings.gradle
│
└── src/
    └── main/
        ├── java/
        │   └── com/example/
        │       ├── demo/
        │       │   ├── DemoApplication.java
        │       │   └── GreetingController.java
        │       │
        │       └── greeting/
        │           ├── GreetingService.java
        │           └── GreetingAutoConfiguration.java
        │
        └── resources/
            └── META-INF/
                └── spring/
                    └── org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

여기서 중요한 것은 패키지 구조입니다.

애플리케이션의 시작 클래스는 다음 패키지에 존재합니다.

```text
com.example.demo
```

자동 구성 클래스는 다음 패키지에 존재합니다.

```text
com.example.greeting
```

일반적인 `@ComponentScan` 범위와 구분되는 위치에 배치했습니다.

따라서 자동 구성을 등록하기 위해서는 `AutoConfiguration.imports`를 통한 import 과정이 필요합니다.

실제 라이브러리나 Starter를 개발할 때도 이러한 방식으로 애플리케이션의 일반적인 컴포넌트 스캔과 자동 구성을 구분할 수 있습니다.

---

### 1. GreetingService 정의

먼저 자동으로 등록할 서비스 인터페이스를 작성합니다.

**GreetingService.java**

```java
package com.example.greeting;

public interface GreetingService {

    String greet(String name);
}
```

간단한 인사 메시지를 생성하는 기능입니다.

---

### 2. GreetingAutoConfiguration 작성

이제 해당 서비스를 자동으로 등록하는 설정 클래스를 작성합니다.

**GreetingAutoConfiguration.java**

```java
package com.example.greeting;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;

import org.springframework.context.annotation.Bean;

@AutoConfiguration
@ConditionalOnClass(GreetingService.class)
public class GreetingAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean(GreetingService.class)
    public GreetingService greetingService() {

        return name -> "Hello, " + name;
    }
}
```

이 코드에서 중요한 부분을 살펴보겠습니다.

#### @AutoConfiguration

```java
@AutoConfiguration
```

자동 구성 클래스임을 나타냅니다.

일반적인 사용자 설정 클래스와 달리 Spring Boot의 자동 구성 시스템에서 활용할 수 있는 설정입니다.

#### @ConditionalOnClass

```java
@ConditionalOnClass(GreetingService.class)
```

`GreetingService` 클래스가 클래스패스에 존재하는 경우에 적용할 수 있도록 조건을 정의합니다.

#### @ConditionalOnMissingBean

```java
@ConditionalOnMissingBean(GreetingService.class)
```

이미 `GreetingService` Bean이 존재한다면 기본 Bean을 등록하지 않도록 합니다.

#### @Bean

```java
@Bean
public GreetingService greetingService() {

    return name -> "Hello, " + name;
}
```

조건을 만족하면 해당 Bean을 등록합니다.

이제 자동 구성 클래스를 만들었지만 아직 한 가지 작업이 남아 있습니다.

Spring Boot가 이 클래스를 자동 구성 후보로 발견할 수 있도록 등록해야 합니다.

---

### 3. AutoConfiguration.imports 등록

다음 파일을 생성합니다.

```text
src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

파일 내용은 다음과 같습니다.

```text
com.example.greeting.GreetingAutoConfiguration
```

이 파일에는 자동 구성 클래스의 전체 이름을 작성합니다.

Spring Boot는 애플리케이션 시작 시 자동 구성 후보를 찾으면서 이 파일을 읽을 수 있습니다.

따라서 `GreetingAutoConfiguration`이 자동 구성 후보로 등록됩니다.

---

### 4. Spring Boot 애플리케이션 작성

**DemoApplication.java**

```java
package com.example.demo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class DemoApplication {

    public static void main(String[] args) {

        SpringApplication.run(
                DemoApplication.class,
                args
        );
    }
}
```

여기에는 `GreetingAutoConfiguration`을 직접 import하는 코드가 없습니다.

```java
@Import(GreetingAutoConfiguration.class)
```

이러한 코드를 작성하지 않았다는 점이 중요합니다.

Spring Boot가 `AutoConfiguration.imports`를 통해 자동 구성 후보를 찾아 적용하기 때문입니다.

---

### 5. Controller에서 자동 구성 Bean 사용

이제 `GreetingService`를 사용하는 Controller를 작성합니다.

**GreetingController.java**

```java
package com.example.demo;

import com.example.greeting.GreetingService;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api")
public class GreetingController {

    private final GreetingService greetingService;

    public GreetingController(
            GreetingService greetingService
    ) {
        this.greetingService = greetingService;
    }

    @GetMapping("/greeting")
    public Map<String, String> greeting(
            @RequestParam(defaultValue = "Spring Boot") String name
    ) {

        return Map.of(
                "message",
                greetingService.greet(name)
        );
    }
}
```

여기서 Controller는 다음 Bean을 주입받습니다.

```java
private final GreetingService greetingService;
```

하지만 애플리케이션 코드에서는 `GreetingService` Bean을 직접 등록하지 않았습니다.

이 Bean은 자동 구성에서 제공됩니다.

---

### 6. 애플리케이션 실행

먼저 프로젝트의 이름을 지정합니다.

**settings.gradle**

```gradle
rootProject.name = 'demo'
```

앞서 작성한 `build.gradle`을 사용해 실행합니다.

```bash
./gradlew bootRun
```

Windows PowerShell에서는 다음과 같습니다.

```powershell
.\gradlew.bat bootRun
```

애플리케이션이 정상적으로 실행되면 다음 주소로 요청을 보냅니다.

```bash
curl "http://localhost:8080/api/greeting?name=Spring"
```

PowerShell에서는 다음과 같이 실행할 수 있습니다.

```powershell
curl.exe "http://localhost:8080/api/greeting?name=Spring"
```

응답은 다음과 같습니다.

```json
{
  "message": "Hello, Spring"
}
```

이 결과를 통해 `GreetingService` Bean이 정상적으로 등록되었음을 확인할 수 있습니다.

---

### 7. 자동 구성 Bean을 직접 정의한 Bean으로 대체하기

이제 Spring Boot가 제공하는 기본 구성을 사용하지 않고 직접 정의한 Bean을 사용해 보겠습니다.

다음 설정 클래스를 추가합니다.

```java
package com.example.demo;

import com.example.greeting.GreetingService;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class CustomGreetingConfiguration {

    @Bean
    public GreetingService customGreetingService() {

        return name -> "안녕하세요, " + name;
    }
}
```

이제 프로젝트에는 사용자가 직접 정의한 `GreetingService` Bean이 존재합니다.

따라서 자동 구성 클래스의 다음 조건이 더 이상 충족되지 않습니다.

```java
@ConditionalOnMissingBean(GreetingService.class)
```

Spring Boot는 기본 `GreetingService` Bean을 등록하지 않을 수 있습니다.

그 결과 Controller에는 사용자가 직접 정의한 Bean이 주입됩니다.

```bash
curl "http://localhost:8080/api/greeting?name=Spring"
```

응답은 다음과 같이 변경됩니다.

```json
{
  "message": "안녕하세요, Spring"
}
```

이 예제를 통해 Spring Boot 자동 구성의 중요한 특징을 확인할 수 있습니다.

**Spring Boot는 기본 구성을 제공하지만, 개발자가 직접 구성한 Bean이 존재하면 기본 Bean을 등록하지 않도록 설계할 수 있습니다.**

이를 자동 구성의 Back-off 동작이라고 부릅니다.

---

### Auto-Configuration 내부 흐름 다시 정리하기

앞서 작성한 예제의 전체 실행 흐름을 살펴보겠습니다.

```mermaid
sequenceDiagram
    participant APP as SpringApplication
    participant SPRING as Spring Container
    participant SELECTOR as AutoConfigurationImportSelector
    participant RESOURCE as AutoConfiguration.imports
    participant CONFIG as GreetingAutoConfiguration

    APP->>SPRING: ApplicationContext 초기화

    SPRING->>SELECTOR: 자동 구성 후보 선택

    SELECTOR->>RESOURCE: 설정 클래스 목록 조회

    RESOURCE-->>SELECTOR: GreetingAutoConfiguration

    SELECTOR-->>SPRING: 자동 구성 후보 전달

    SPRING->>CONFIG: 조건 평가

    Note over CONFIG: GreetingService 클래스 존재?
    Note over CONFIG: 기존 GreetingService Bean 존재?

    CONFIG-->>SPRING: 조건 충족 시 Bean Definition 등록

    SPRING->>SPRING: GreetingService Bean 생성

    SPRING->>SPRING: GreetingController에 의존성 주입
```

여기서 중요한 흐름은 다음과 같습니다.

**첫 번째:** Spring Boot가 시작됩니다.

**두 번째:** 자동 구성 후보를 탐색합니다.

**세 번째:** `AutoConfiguration.imports` 파일을 읽습니다.

**네 번째:** `GreetingAutoConfiguration`을 후보로 가져옵니다.

**다섯 번째:** `@Conditional` 조건을 평가합니다.

**여섯 번째:** 조건을 만족하는 Bean을 등록합니다.

**일곱 번째:** Controller에 해당 Bean을 주입합니다.

이처럼 Spring Boot의 자동 구성은 단순히 모든 Bean을 자동으로 생성하는 기능이 아닙니다.

클래스패스와 설정 상태를 분석하고 필요한 Bean을 조건부로 등록하는 기능입니다.

---

### Auto-Configuration 적용 여부 확인하기

Spring Boot에서는 어떤 자동 구성이 적용되었는지 확인할 수 있습니다.

자동 구성 문제를 분석할 때 특히 유용합니다.

#### 1. --debug 옵션

애플리케이션을 실행할 때 다음 옵션을 사용할 수 있습니다.

```bash
java -jar application.jar --debug
```

Gradle을 사용한다면 다음과 같이 실행할 수 있습니다.

```bash
./gradlew bootRun --args='--debug'
```

Windows PowerShell에서는 다음과 같습니다.

```powershell
.\gradlew.bat bootRun --args="--debug"
```

`--debug`를 사용하면 자동 구성 조건 평가 보고서가 로그에 포함됩니다.

대표적으로 다음과 같은 정보를 확인할 수 있습니다.

```text
CONDITIONS EVALUATION REPORT

Positive matches:

    ...

Negative matches:

    ...
```

위 출력은 구조를 설명하기 위한 예시입니다.

실제 자동 구성 클래스와 조건 정보는 프로젝트의 의존성과 설정에 따라 달라집니다.

#### Positive Matches

조건을 만족한 자동 구성 항목입니다.

예를 들어 특정 클래스가 클래스패스에 존재하여 조건이 충족될 수 있습니다.

#### Negative Matches

조건을 만족하지 못한 자동 구성 항목입니다.

예를 들어 특정 라이브러리가 존재하지 않거나 이미 같은 기능의 Bean이 등록되어 있다면 자동 구성이 적용되지 않을 수 있습니다.

이러한 정보를 활용하면 다음과 같은 문제를 분석할 수 있습니다.

- 왜 특정 Bean이 등록되지 않았는가?
- 왜 예상하지 않은 Bean이 등록되었는가?
- 어떤 자동 구성 조건이 만족되지 않았는가?
- 어떤 라이브러리가 자동 구성에 영향을 주었는가?

---

### 2. Actuator의 conditions 엔드포인트

Spring Boot Actuator를 사용하면 자동 구성의 조건 평가 결과를 확인할 수 있습니다.

관련 의존성을 추가합니다.

```gradle
implementation 'org.springframework.boot:spring-boot-starter-actuator'
```

필요한 환경에서는 다음과 같이 엔드포인트를 노출할 수 있습니다.

```yaml
management:
  endpoints:
    web:
      exposure:
        include:
          - health
          - info
          - conditions
```

그러면 설정된 관리 포트와 경로에서 다음 엔드포인트를 사용할 수 있습니다.

```text
/actuator/conditions
```

이 엔드포인트는 자동 구성 조건 평가 정보를 JSON으로 제공하는 데 활용할 수 있습니다.

다만 내부 라이브러리와 자동 구성 관련 정보가 노출될 수 있으므로 운영 환경에서 무분별하게 공개해서는 안 됩니다.

적절한 인증과 접근 제어를 적용해야 합니다.

---

### Spring Boot 4.x에서 Auto-Configuration의 구조 변화

Spring Boot 3.x와 4.x를 비교할 때 중요한 변화 중 하나는 자동 구성 모듈의 구성 방식입니다.

기존 Spring Boot 3.x에서는 `spring-boot-autoconfigure`가 여러 기술의 자동 구성을 폭넓게 포함했습니다.

예를 들어 다음과 같은 패키지에서 JDBC 자동 구성 클래스를 찾을 수 있었습니다.

```java
org.springframework.boot.autoconfigure.jdbc
```

반면 Spring Boot 4.x에서는 여러 자동 구성 기능이 관련 모듈로 분리되었습니다.

예를 들어 `DataSourceAutoConfiguration`은 다음 패키지에 존재합니다.

```java
org.springframework.boot.jdbc.autoconfigure
```

즉, Spring Boot 4.x에서는 관련 기술을 위한 별도의 모듈에서 자동 구성 기능을 제공할 수 있습니다.

이 차이는 라이브러리 내부 코드를 분석할 때 중요합니다.

예를 들어 Spring Boot 3.x의 내부 패키지 경로를 기준으로 Spring Boot 4.x 소스 코드를 찾으면 같은 클래스가 예상한 위치에 존재하지 않을 수 있습니다.

#### 버전별 비교

| 항목 | Spring Boot 3.x | Spring Boot 4.x |
|---|---|---|
| 웹 MVC Starter | `spring-boot-starter-web` | `spring-boot-starter-webmvc` 권장 |
| 자동 구성 등록 | `AutoConfiguration.imports` | 동일한 등록 방식 |
| JDBC 자동 구성 패키지 | `org.springframework.boot.autoconfigure.jdbc` | `org.springframework.boot.jdbc.autoconfigure` |
| 자동 구성 구조 | 상대적으로 집중된 구성 | 기능별 모듈 분리 확대 |
| 핵심 철학 | 조건부 기본 구성 제공 | 동일한 철학 유지 |

따라서 내부 동작 원리는 유사하더라도 실제 클래스의 패키지와 의존성 구조는 버전에 따라 확인해야 합니다.

---

### 구조

지금까지 설명한 Spring Boot의 세 가지 특징을 하나의 흐름으로 정리해 보겠습니다.

```mermaid
flowchart TD
    A["Spring Boot Application"]

    A --> B["Opinionated"]

    B --> C["Starter"]
    B --> D["Dependency Management"]

    C --> E["필요한 라이브러리 확보"]
    D --> F["라이브러리 버전 결정"]

    E --> G["Application Startup"]
    F --> G

    G --> H["Auto-Configuration"]

    H --> I["자동 구성 후보 탐색"]

    I --> J["조건 평가"]

    J --> K["Bean 등록"]

    K --> L["Embedded Server 초기화"]

    L --> M["Standalone Application"]
```

여기서 각 특징의 역할은 다음과 같습니다.

**Opinionated**

개발에 필요한 기본 구성과 라이브러리 조합을 제공합니다.

**Dependency Management**

선택한 라이브러리에 적용할 버전을 관리합니다.

**Auto-Configuration**

클래스패스와 설정 조건에 따라 필요한 Bean을 등록합니다.

**Standalone**

내장 서버와 의존성을 포함한 실행 가능한 애플리케이션을 구성합니다.

이러한 기능들이 함께 동작하여 Spring Boot의 개발 편의성을 제공합니다.

---

### 실무에서의 활용

Spring Boot의 내부 동작을 이해하면 단순히 프레임워크를 사용하는 수준을 넘어 운영 환경의 문제를 분석하고 적절한 설정을 선택하는 데 도움이 됩니다.

#### 1. Bean이 자동으로 등록되지 않는 원인 분석

Spring Boot를 사용하다 보면 다음과 같은 오류가 발생할 수 있습니다.

```text
No qualifying bean of type ...
```

이 경우 가장 먼저 확인해야 할 것은 해당 Bean이 어떤 방식으로 등록되는지입니다.

직접 등록하는 Bean인지, 컴포넌트 스캔 대상인지, 자동 구성으로 등록되는 Bean인지 구분해야 합니다.

특히 자동 구성 Bean이라면 다음 항목을 확인할 수 있습니다.

```text
관련 라이브러리가 존재하는가?

자동 구성 후보가 등록되어 있는가?

조건을 만족하는가?

자동 구성에서 제외되었는가?

이미 다른 Bean이 등록되어 있는가?
```

이렇게 분석하면 단순히 `@Bean`을 추가해서 문제를 해결하려는 접근보다 정확한 원인을 찾기 쉽습니다.

#### 2. @SpringBootApplication의 위치를 신중하게 선택하기

`@SpringBootApplication`은 기본적으로 애플리케이션 클래스가 위치한 패키지를 기준으로 컴포넌트 스캔을 수행합니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
com.example
│
├── DemoApplication.java
│
├── member/
│
├── order/
│
└── payment/
```

이 경우 일반적으로 하위 패키지의 컴포넌트들을 탐색할 수 있습니다.

반면 다음과 같은 구조에서는 문제가 발생할 수 있습니다.

```text
com.example
│
├── application/
│   └── DemoApplication.java
│
└── member/
    └── MemberService.java
```

`DemoApplication`이 `com.example.application`에 존재한다면 기본 컴포넌트 스캔 범위에 `com.example.member`가 포함되지 않을 수 있습니다.

이 경우 `MemberService`가 Bean으로 등록되지 않을 수 있습니다.

따라서 애플리케이션 시작 클래스의 패키지 위치는 단순한 코드 정리 문제가 아닙니다.

Spring의 기본 스캔 범위에 영향을 주는 설정입니다.

#### 3. ComponentScan과 Auto-Configuration을 구분하기

다음 두 방식은 서로 다른 Bean 등록 메커니즘입니다.

**ComponentScan**

```java
@Service
public class MemberService {
}
```

일반적인 컴포넌트 스캔 대상입니다.

**Auto-Configuration**

```java
@AutoConfiguration
public class MemberAutoConfiguration {

    @Bean
    public MemberService memberService() {

        return new MemberService();
    }
}
```

자동 구성 메커니즘을 통해 적용할 수 있는 설정입니다.

두 방식은 모두 Bean 등록에 관여할 수 있지만 발견 방식과 적용 조건이 다릅니다.

특히 라이브러리나 Starter를 개발할 때는 자동 구성 클래스를 일반적인 컴포넌트 스캔에 의존하지 않도록 설계하는 것이 중요합니다.

#### 4. @ConditionalOnMissingBean으로 기본 구현을 제공하기

공통 라이브러리를 개발한다고 가정하겠습니다.

라이브러리는 기본 구현을 제공하지만 사용자가 필요하면 대체할 수 있도록 만들고 싶습니다.

이때 다음과 같이 설계할 수 있습니다.

```java
@Bean
@ConditionalOnMissingBean(CustomService.class)
public CustomService customService() {

    return new DefaultCustomService();
}
```

이 구조는 라이브러리 사용자에게 기본 설정의 편의성과 확장 가능성을 함께 제공합니다.

다만 Bean 등록 조건은 설정 처리 순서의 영향을 받을 수 있으므로 자동 구성 클래스의 처리 순서를 적절하게 설계해야 합니다.

#### 5. 의존성 버전 충돌을 분석하기

Spring Boot 프로젝트에서 특정 라이브러리만 임의로 업그레이드하는 경우가 있습니다.

예를 들어 다음과 같습니다.

```gradle
implementation 'com.fasterxml.jackson.core:jackson-databind:...'
```

이러한 설정은 Spring Boot BOM이 관리하는 기본 버전과 다른 라이브러리 조합을 만들 수 있습니다.

특정 버전을 직접 지정해야 할 이유가 있다면 호환성을 검증해야 합니다.

특히 Spring Boot 4.x에서는 Jackson 3과 관련된 변경 사항도 있으므로 기존 Spring Boot 3.x의 Jackson 2 설정과 혼동하지 않아야 합니다.

의존성 버전을 변경한 뒤에는 다음 명령으로 실제 결과를 확인할 수 있습니다.

```bash
./gradlew dependencies --configuration runtimeClasspath
```

또한 다음 명령으로 특정 라이브러리의 버전 선택 원인을 확인할 수 있습니다.

```bash
./gradlew dependencyInsight \
    --dependency jackson \
    --configuration runtimeClasspath
```

#### 6. 내장 Tomcat을 다른 서버로 변경하기

Spring Boot는 일반적인 Spring MVC 웹 애플리케이션에서 Tomcat을 기본 서버로 사용합니다.

하지만 요구사항에 따라 다른 Servlet Container를 사용할 수도 있습니다.

예를 들어 Jetty를 선택할 수 있습니다.

이러한 변경에서는 기존 Tomcat 관련 의존성을 제외하고 적절한 Jetty 런타임 의존성을 추가하는 방식 등을 사용합니다.

다만 구체적인 Starter 구조는 Spring Boot 버전에 따라 다르므로 프로젝트에서 사용하는 버전의 공식 의존성 구성을 확인해야 합니다.

중요한 것은 Spring Boot가 Tomcat 사용을 강제하지 않는다는 점입니다.

**Spring Boot의 Opinionated 설계는 기본 선택을 제공하지만 필요할 때 변경할 수 있도록 지원합니다.**

#### 7. 자동 구성의 순서 이해하기

자동 구성 클래스 사이에도 적용 순서가 중요할 수 있습니다.

예를 들어 특정 자동 구성이 다른 자동 구성에서 등록한 Bean에 의존한다면 순서를 고려해야 합니다.

Spring Boot에서는 다음과 같은 설정을 사용할 수 있습니다.

```java
@AutoConfiguration(
        after = OtherAutoConfiguration.class
)
public class ExampleAutoConfiguration {
}
```

이 설정은 다른 자동 구성과의 처리 순서를 정의하는 데 사용할 수 있습니다.

다만 자동 구성의 순서가 곧 모든 Bean의 실제 생성 순서를 보장하는 것은 아닙니다.

Bean 간 실제 초기화 순서가 중요하다면 Bean 의존성 관계를 적절하게 구성해야 합니다.

#### 8. 불필요한 자동 구성 제외하기

특정 환경에서 일부 자동 구성이 필요하지 않을 수 있습니다.

이 경우 자동 구성을 명시적으로 제외할 수 있습니다.

예를 들어 Spring Boot 4.x의 JDBC 자동 구성 클래스를 대상으로 다음과 같이 설정할 수 있습니다.

```java
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;

@SpringBootApplication(
        exclude = DataSourceAutoConfiguration.class
)
public class DemoApplication {
}
```

이렇게 하면 해당 자동 구성을 제외할 수 있습니다.

다만 DataSource를 실제로 사용하는 기능이 있다면 관련 Bean이 등록되지 않아 애플리케이션 시작에 실패할 수도 있습니다.

따라서 자동 구성을 제외하기 전에 해당 설정에 의존하는 다른 기능이 존재하는지 확인해야 합니다.

#### 9. 실행 가능한 JAR의 실제 구조 확인하기

Spring Boot 애플리케이션을 패키징한 뒤 실제 JAR 내부를 확인할 수 있습니다.

```bash
./gradlew clean bootJar
```

실행이 성공하면 다음과 같은 결과 파일을 얻을 수 있습니다.

```text
build/libs/demo-0.0.1-SNAPSHOT.jar
```

JAR 내부를 확인합니다.

```bash
jar tf build/libs/demo-0.0.1-SNAPSHOT.jar
```

출력 결과에는 다음과 같은 경로가 포함될 수 있습니다.

```text
BOOT-INF/classes/

BOOT-INF/lib/

META-INF/
```

이를 통해 애플리케이션 클래스와 의존성 라이브러리가 어떤 구조로 포함되었는지 확인할 수 있습니다.

또한 실제 내장 Tomcat 관련 라이브러리가 포함되어 있는지도 확인할 수 있습니다.

#### 10. Docker 환경에서 Standalone 구조 활용하기

Spring Boot의 실행 가능한 JAR는 Docker와 같은 컨테이너 환경에서도 활용할 수 있습니다.

예를 들어 다음과 같은 Dockerfile을 작성할 수 있습니다.

```dockerfile
FROM eclipse-temurin:21-jre

WORKDIR /app

COPY build/libs/demo-0.0.1-SNAPSHOT.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

이 Dockerfile은 Spring Boot 애플리케이션을 실행하는 간단한 예제입니다.

여기서는 실행 가능한 JAR 파일을 컨테이너 이미지에 포함하고 Java 명령으로 실행합니다.

이미지를 빌드합니다.

```bash
docker build -t spring-boot-demo .
```

컨테이너를 실행합니다.

```bash
docker run --rm -p 8080:8080 spring-boot-demo
```

애플리케이션이 정상적으로 실행되었다면 다음 요청을 보낼 수 있습니다.

```bash
curl http://localhost:8080/api/greeting
```

Docker 이미지를 만들기 전에 Gradle 빌드로 JAR 파일을 생성해야 합니다.

또한 실제 운영 환경에서는 컨테이너의 메모리 제한, JVM 옵션, 보안 권한 등을 함께 관리해야 합니다.

#### 11. 자동 구성과 직접 설정의 경계를 이해하기

Spring Boot는 다양한 기본 설정을 제공합니다.

하지만 모든 설정을 자동 구성에 맡기는 것이 항상 좋은 것은 아닙니다.

예를 들어 다음과 같은 설정은 서비스 요구사항에 따라 명시적으로 관리하는 것이 적절할 수 있습니다.

```text
데이터베이스 커넥션 풀 크기

HTTP Timeout

Redis Connection 설정

Kafka Consumer 처리 정책

트랜잭션 정책
```

자동 구성은 일반적인 환경에서 적절한 기본값을 제공하는 데 강점이 있습니다.

반면 실제 운영 요구사항에 따라 달라지는 값은 명시적으로 설정해야 할 수 있습니다.

따라서 다음과 같이 구분할 수 있습니다.

**프레임워크 기본 설정**

> 자동 구성을 적극적으로 활용합니다.

**비즈니스 및 운영 요구사항**

> 필요한 값을 명시적으로 관리합니다.

#### 12. Spring Boot 버전 업그레이드 시 자동 구성 변경 확인하기

Spring Boot의 버전을 업그레이드하면 자동 구성의 조건이나 기본값, 클래스 위치가 변경될 수 있습니다.

예를 들어 Spring Boot 3.x에서 4.x로 변경하는 경우 다음 항목을 확인할 수 있습니다.

```text
Starter 이름 변경

자동 구성 모듈 변경

패키지 경로 변경

기본 라이브러리 버전 변경

기본 설정값 변경

더 이상 지원하지 않는 설정
```

특히 Spring Boot 4.x에서는 일부 라이브러리 및 자동 구성 모듈의 구조가 변경되었습니다.

따라서 버전 업그레이드 과정에서는 단순히 컴파일이 성공하는지만 확인해서는 안 됩니다.

자동 구성 조건 평가 결과와 실제 Bean 구성도 함께 확인하는 것이 좋습니다.

#### 13. Spring Boot의 자동 구성과 애플리케이션 성능을 구분하기

자동 구성이 많은 Bean을 제공한다고 해서 애플리케이션이 무조건 느리게 동작하는 것은 아닙니다.

또한 자동 구성 클래스를 제외한다고 해서 반드시 성능이 향상되는 것도 아닙니다.

실제 애플리케이션의 시작 시간과 메모리 사용량은 다음 요소의 영향을 받을 수 있습니다.

- 클래스패스에 존재하는 라이브러리
- 등록되는 Bean의 수
- Bean 초기화 과정
- 데이터베이스 연결
- 외부 서비스 연결
- 클래스 로딩
- JVM 설정

따라서 성능 문제를 분석할 때는 실제 측정 결과를 기준으로 판단해야 합니다.

예를 들어 Spring Boot Actuator의 애플리케이션 시작 관련 기능이나 JVM 프로파일링 도구를 활용할 수 있습니다.

자동 구성의 개수만으로 성능 문제를 단정해서는 안 됩니다.

#### 14. 공통 라이브러리를 Starter로 제공하기

여러 Spring Boot 서비스에서 동일한 설정을 반복한다고 가정하겠습니다.

예를 들어 다음과 같은 기능입니다.

```text
공통 API 로깅

공통 예외 처리

외부 API Client 설정

모니터링 설정
```

각 서비스에서 같은 설정 클래스를 복사하는 방식은 유지보수 비용을 증가시킬 수 있습니다.

이러한 경우 공통 기능을 라이브러리로 만들고 자동 구성을 제공할 수 있습니다.

예를 들어 다음과 같은 구조입니다.

```text
company-spring-boot-starter
    |
    ├── 공통 라이브러리 의존성
    |
    ├── AutoConfiguration
    |
    ├── Conditional 설정
    |
    └── 기본 Bean 제공
```

애플리케이션에서는 해당 Starter만 추가하여 공통 기능을 활용할 수 있습니다.

이는 Spring Boot의 Opinionated와 Auto-Configuration 철학을 조직 내부 라이브러리에도 적용하는 방법입니다.

#### 15. 자동 구성 문제를 로그와 조건 평가 보고서로 추적하기

개발 과정에서 특정 Bean이 왜 등록되었는지 이해하기 어려운 경우가 있습니다.

이때 가장 중요한 것은 추측으로 설정을 변경하지 않는 것입니다.

다음 순서로 분석할 수 있습니다.

```text
문제 발생
    |
    v
관련 Bean 타입 확인
    |
    v
자동 구성 클래스 확인
    |
    v
@Conditional 조건 확인
    |
    v
Condition Evaluation Report 분석
    |
    v
실제 적용된 설정 확인
```

이러한 접근은 Spring Boot의 내부 동작을 이해하고 있을 때 더욱 효과적입니다.

특히 복잡한 서비스에서 여러 Starter가 함께 사용되면 자동 구성 간 상호작용도 발생할 수 있습니다.

따라서 어떤 라이브러리가 어떤 자동 구성을 제공하는지 확인하는 능력이 중요합니다.

---

### Spring Boot를 이해할 때 자주 발생하는 오해

#### 1. Spring Boot와 Spring Framework는 같은 것이다

그렇지 않습니다.

Spring Framework는 애플리케이션 개발을 위한 핵심 기능을 제공합니다.

Spring Boot는 이를 기반으로 설정과 실행을 간소화합니다.

#### 2. Spring Boot는 WAS가 필요 없다

정확한 표현은 아닙니다.

Servlet 기반 웹 애플리케이션에는 Servlet Container가 필요합니다.

Spring Boot는 Tomcat과 같은 서버를 내장하여 별도의 외부 설치 없이 실행할 수 있도록 지원합니다.

#### 3. Starter를 추가하면 Bean이 무조건 생성된다

그렇지 않습니다.

Starter는 의존성을 제공합니다.

실제 Bean 등록은 자동 구성 조건과 Spring의 Bean 등록 과정에 따라 결정됩니다.

#### 4. Spring Boot Plugin만 추가하면 모든 라이브러리 버전이 관리된다

그렇지 않습니다.

Gradle에서는 Dependency Management Plugin이나 Gradle BOM 지원을 적절하게 사용해야 합니다.

#### 5. AutoConfiguration.imports에 있으면 반드시 적용된다

그렇지 않습니다.

해당 파일은 자동 구성 후보를 제공합니다.

실제 적용 여부는 자동 구성의 조건과 제외 설정 등에 따라 달라집니다.

#### 6. @ConditionalOnClass는 Bean의 존재 여부를 검사한다

그렇지 않습니다.

클래스패스에 특정 클래스가 존재하는지 검사합니다.

Bean의 존재 여부는 `@ConditionalOnBean`이나 `@ConditionalOnMissingBean` 등을 사용하여 판단합니다.

#### 7. @SpringBootApplication은 단순히 ComponentScan을 실행한다

그렇지 않습니다.

컴포넌트 스캔뿐 아니라 자동 구성 활성화와 애플리케이션 설정 기능도 포함합니다.

#### 8. Auto-Configuration은 개발자가 변경할 수 없다

그렇지 않습니다.

직접 Bean을 정의하거나 설정값을 변경하거나 일부 자동 구성을 제외할 수 있습니다.

#### 9. Spring Boot의 모든 자동 구성은 spring-boot-autoconfigure에만 있다

Spring Boot 4.x 기준으로 정확하지 않습니다.

여러 자동 구성 기능이 관련 기술별 모듈로 분리되어 있습니다.

#### 10. Standalone은 운영 환경 설정이 필요 없다는 의미다

그렇지 않습니다.

외부 WAS 설치가 필요하지 않을 수 있지만 JVM, 메모리, 네트워크, 모니터링 등 운영 환경 관리는 여전히 필요합니다.

---

### 정리

Spring Boot는 Spring Framework를 기반으로 애플리케이션을 더 빠르고 편리하게 개발하고 실행하도록 지원하는 프로젝트입니다.

Spring Boot의 핵심 특징은 크게 세 가지입니다.

**첫 번째는 Standalone입니다.**

Spring Boot는 내장 웹 서버를 활용하여 독립적으로 실행 가능한 애플리케이션을 만들 수 있습니다.

이를 통해 외부 Tomcat을 설치하고 WAR를 배포해야 하는 부담을 줄일 수 있습니다.

실행 가능한 JAR에는 애플리케이션 클래스와 필요한 의존성 라이브러리가 포함됩니다.

따라서 다음과 같은 명령으로 실행할 수 있습니다.

```bash
java -jar application.jar
```

이러한 방식은 Docker와 같은 컨테이너 환경에도 활용하기 편리합니다.

**두 번째는 Opinionated입니다.**

Spring Framework는 다양한 기술을 자유롭게 선택할 수 있도록 지원합니다.

하지만 선택지가 많으면 개발자가 결정해야 할 사항도 증가합니다.

Spring Boot는 일반적인 개발 환경에 필요한 기본 선택을 제공합니다.

대표적인 기능이 Starter입니다.

Starter를 사용하면 웹 개발이나 데이터베이스 접근 등에 필요한 라이브러리를 한 번에 가져올 수 있습니다.

또한 Spring Boot의 BOM을 이용하면 여러 라이브러리의 버전을 일관되게 관리할 수 있습니다.

다만 Starter와 BOM은 역할이 다릅니다.

Starter는 필요한 라이브러리를 제공하고, BOM은 선택된 라이브러리에 적용할 버전을 관리합니다.

**세 번째는 Auto-Configuration입니다.**

Spring Boot는 클래스패스에 존재하는 라이브러리와 애플리케이션 설정, 기존 Bean의 존재 여부 등을 확인하여 필요한 Spring 구성을 자동으로 적용합니다.

이 과정에서 중요한 역할을 수행하는 구성요소가 `AutoConfigurationImportSelector`입니다.

`@SpringBootApplication`에 포함된 `@EnableAutoConfiguration`을 통해 자동 구성이 활성화됩니다.

그리고 Spring Boot는 다음 파일을 활용하여 자동 구성 후보를 조회합니다.

```text
META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

이 파일에는 자동 구성 클래스의 이름이 기록되어 있습니다.

Spring Boot는 해당 후보들을 수집하고, 중복 제거와 제외 설정 처리, 조건 평가 등을 거쳐 실제로 적용할 구성을 결정합니다.

이후 Spring의 Configuration 처리 과정에서 Bean Definition을 등록하고 필요한 Bean을 생성합니다.

이러한 구조에서 중요한 점은 자동 구성 후보를 발견하는 것과 실제 Bean을 등록하는 것이 서로 다른 단계라는 사실입니다.

자동 구성 후보에 포함되었다고 해서 관련 Bean이 무조건 생성되는 것은 아닙니다.

또한 `@ConditionalOnMissingBean`을 이용하면 개발자가 직접 정의한 Bean이 존재할 때 기본 설정을 적용하지 않도록 설계할 수 있습니다.

따라서 Spring Boot는 기본 설정을 제공하면서도 개발자가 필요한 구성을 변경할 수 있는 유연성을 유지합니다.

세 가지 특징을 하나의 흐름으로 정리하면 다음과 같습니다.

```text
Spring Boot Application
    |
    v
Starter를 통한 라이브러리 구성
    |
    v
BOM을 통한 의존성 버전 관리
    |
    v
Auto-Configuration 후보 조회
    |
    v
자동 구성 조건 평가
    |
    v
Spring Bean 등록
    |
    v
내장 웹 서버 초기화
    |
    v
독립 실행형 애플리케이션
```

이러한 구조 덕분에 개발자는 복잡한 초기 설정보다 실제 비즈니스 로직에 집중할 수 있습니다.

하지만 Spring Boot가 많은 설정을 자동화한다고 해서 내부 동작 원리를 몰라도 되는 것은 아닙니다.

실제 서비스에서는 자동 구성이 적용되지 않거나, 예상하지 못한 Bean이 등록되거나, 의존성 충돌이 발생하는 문제가 생길 수 있습니다.

이러한 문제를 해결하려면 Starter와 BOM, Bean 등록, 자동 구성 조건, `AutoConfigurationImportSelector`의 역할을 구분해서 이해해야 합니다.

결국 Spring Boot를 깊이 있게 이해한다는 것은 단순히 `@SpringBootApplication`을 사용하는 방법을 아는 것이 아닙니다.

**애플리케이션 실행에 필요한 라이브러리가 어떻게 구성되고, 어떤 버전으로 관리되며, 어떤 조건에서 Spring Bean이 등록되고, 최종적으로 어떻게 실행되는지를 이해하는 것**입니다.

#### 한 줄 요약

**Spring Boot는 Standalone으로 독립 실행 환경을 제공하고, Opinionated 설계와 Starter·BOM으로 의존성 구성을 간소화하며, Auto-Configuration과 `AutoConfigurationImportSelector`를 통해 실행 환경에 적합한 Spring Bean을 조건부로 등록하는 프레임워크 기반 개발 도구입니다.**
