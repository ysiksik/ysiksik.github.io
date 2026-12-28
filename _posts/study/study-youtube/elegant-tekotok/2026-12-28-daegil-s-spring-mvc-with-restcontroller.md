---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 대길의 @RestController로 알아보는 Spring MVC 동작 원리
date: '2026-12-28 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 대길의 @RestController로 알아보는 Spring MVC 동작 원리
[https://youtu.be/APAaduADd0A?si=B_9k7jCMj8B6zxL9](https://youtu.be/APAaduADd0A?si=B_9k7jCMj8B6zxL9)

# 대길의 @RestController로 알아보는 Spring MVC 동작 원리 
* toc
{:toc}

---


### Spring MVC 동작 원리 완벽 이해 - @RestController, DispatcherServlet, HandlerMapping, HandlerAdapter와 HttpMessageConverter

Spring Boot로 REST API를 개발할 때 가장 자주 사용하는 어노테이션 중 하나는 `@RestController`입니다.

예를 들어 예약을 생성하는 API를 구현한다고 가정하겠습니다.

```java
@RestController
@RequestMapping("/reservations")
public class ReservationController {

    @PostMapping
    public ReservationResponse createReservation(
            @RequestBody ReservationCreateRequest request
    ) {
        return new ReservationResponse(
                1L,
                request.guestName(),
                request.partySize()
        );
    }
}
```

이 코드를 작성하면 클라이언트가 JSON 데이터를 전송했을 때 Spring MVC가 자동으로 Java 객체를 생성해 줍니다.

클라이언트의 요청은 다음과 같습니다.

```http
POST /reservations HTTP/1.1
Host: localhost:8080
Content-Type: application/json
Accept: application/json

{
  "guestName": "Kim",
  "partySize": 2
}
```

그런데 Controller에서는 JSON 문자열을 직접 처리하지 않습니다.

```java
@RequestBody ReservationCreateRequest request
```

이미 `ReservationCreateRequest`라는 Java 객체를 전달받습니다.

응답도 마찬가지입니다.

Controller에서는 Java 객체를 반환합니다.

```java
return new ReservationResponse(
        1L,
        request.guestName(),
        request.partySize()
);
```

하지만 실제 클라이언트는 다음과 같은 JSON 응답을 받습니다.

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": 1,
  "guestName": "Kim",
  "partySize": 2
}
```

여기서 두 가지 질문이 생깁니다.

**첫 번째, HTTP 요청의 JSON 문자열은 언제 Java 객체로 변환되는 것일까요?**

**두 번째, Controller가 반환한 Java 객체는 어떻게 JSON 응답으로 변환되는 것일까요?**

개발자가 직접 JSON을 파싱하거나 직렬화하는 코드를 작성하지 않았는데도 이러한 변환이 자동으로 처리됩니다.

그 이유는 Spring MVC 내부의 여러 컴포넌트가 역할을 나누어 협력하기 때문입니다.

이번 글에서는 HTTP 요청이 들어오는 순간부터 Controller 실행, JSON 응답 반환까지의 전체 과정을 살펴보겠습니다.

특히 다음 컴포넌트의 역할을 중심으로 설명하겠습니다.

| 컴포넌트 | 핵심 역할 |
|---|---|
| DispatcherServlet | HTTP 요청 처리 흐름 조율 |
| HandlerMapping | 요청을 처리할 Handler 검색 |
| HandlerAdapter | Handler를 실행할 수 있도록 연결 |
| ArgumentResolver | Controller 메서드의 매개변수 준비 |
| HttpMessageConverter | HTTP 본문과 Java 객체 간 변환 |
| ReturnValueHandler | Controller 메서드의 반환값 처리 |
| HandlerExceptionResolver | 요청 처리 중 발생한 예외 처리 |

이 구조를 이해하면 단순히 어노테이션을 사용하는 수준을 넘어, Spring MVC가 내부적으로 어떻게 동작하는지 이해할 수 있습니다.

또한 JSON 변환 오류, HTTP 400·415·406 오류, Controller 매핑 실패 등의 문제를 더 정확하게 분석할 수 있습니다.

---

### 개념

#### Spring MVC란?

Spring MVC는 Spring Framework에서 제공하는 Servlet 기반 웹 애플리케이션 프레임워크입니다.

웹 요청을 Controller와 연결하고, 요청 데이터를 Java 객체로 변환하며, Controller의 실행 결과를 HTTP 응답으로 반환하는 기능을 제공합니다.

여기서 MVC는 다음 세 가지 개념을 의미합니다.

| 구성요소 | 역할 |
|---|---|
| Model | 애플리케이션의 데이터와 상태 |
| View | 데이터를 사용자에게 표현하는 부분 |
| Controller | 요청을 받아 적절한 처리를 수행하는 부분 |

전통적인 Spring MVC에서는 Controller가 Model에 데이터를 담고 View의 이름을 반환하는 방식이 자주 사용되었습니다.

예를 들어 다음과 같습니다.

```java
@Controller
public class HomeController {

    @GetMapping("/home")
    public String home(Model model) {

        model.addAttribute("message", "Hello Spring");

        return "home";
    }
}
```

여기서 `"home"`은 일반적으로 HTTP 응답에 그대로 출력할 문자열이 아니라 **View 이름**으로 해석됩니다.

Spring MVC는 `ViewResolver`를 이용해 해당 이름에 대응하는 View를 찾습니다.

반면 REST API에서는 서버가 HTML 화면을 생성하기보다 JSON 형태의 데이터를 반환하는 경우가 많습니다.

이때 사용하는 것이 `@RestController`입니다.

```java
@RestController
public class HomeController {

    @GetMapping("/home")
    public MessageResponse home() {
        return new MessageResponse("Hello Spring");
    }
}
```

```java
public record MessageResponse(
        String message
) {
}
```

Controller는 Java 객체를 반환합니다.

Spring MVC는 이를 JSON으로 직렬화하여 HTTP 응답 본문에 작성할 수 있습니다.

```json
{
  "message": "Hello Spring"
}
```

이러한 처리가 가능한 이유를 이해하려면 Spring MVC의 중심에 있는 `DispatcherServlet`부터 살펴봐야 합니다.

---

### 왜 사용하는가?

#### Controller가 HTTP 요청의 모든 세부사항을 직접 처리하지 않도록 하기 위해

Spring MVC가 없다고 가정하겠습니다.

개발자가 예약 생성 API를 구현하려면 다음 작업을 직접 처리해야 할 수 있습니다.

1. HTTP 요청 경로 확인
2. HTTP 메서드 확인
3. 요청 헤더 분석
4. 요청 본문 읽기
5. JSON 문자열 파싱
6. Java 객체 생성
7. 데이터 유효성 검증
8. 비즈니스 로직 실행
9. 응답 객체를 JSON으로 변환
10. 응답 상태 코드와 헤더 설정
11. HTTP 응답 본문 작성
12. 오류 발생 시 적절한 응답 반환

이러한 기능을 모든 API에서 직접 구현한다면 중복 코드가 많아질 것입니다.

예를 들어 다음과 같은 API가 있다고 가정하겠습니다.

```text
POST /reservations

GET /reservations/{id}

DELETE /reservations/{id}

GET /users

POST /payments
```

각 API에서 HTTP 요청을 분석하고 JSON을 변환하는 작업을 반복적으로 구현해야 합니다.

Spring MVC는 이러한 공통 작업을 프레임워크 내부로 분리했습니다.

개발자는 Controller를 통해 어떤 요청을 처리하고 어떤 데이터를 반환할지만 정의할 수 있습니다.

```java
@PostMapping("/reservations")
public ReservationResponse create(
        @RequestBody ReservationCreateRequest request
) {
    return reservationService.create(request);
}
```

나머지 요청 및 응답 처리 작업은 Spring MVC가 담당합니다.

이는 단순한 편의 기능이 아닙니다.

**HTTP 요청 처리와 비즈니스 로직을 분리하여 각 컴포넌트가 자신의 책임에 집중하도록 만드는 설계입니다.**

---

### Spring MVC의 전체 요청 처리 구조

먼저 전체 흐름을 살펴보겠습니다.

```mermaid
flowchart TD
    CLIENT["HTTP Client"]

    TOMCAT["Servlet Container<br/>Tomcat"]

    FILTER["Servlet Filter Chain"]

    DISPATCHER["DispatcherServlet"]

    MAPPING["HandlerMapping"]

    ADAPTER["HandlerAdapter"]

    ARGUMENT["ArgumentResolver"]

    CONVERTER_IN["HttpMessageConverter<br/>JSON → Java Object"]

    CONTROLLER["RestController"]

    SERVICE["Application Service"]

    RETURN["ReturnValueHandler"]

    CONVERTER_OUT["HttpMessageConverter<br/>Java Object → JSON"]

    RESPONSE["HTTP Response"]

    CLIENT --> TOMCAT
    TOMCAT --> FILTER
    FILTER --> DISPATCHER

    DISPATCHER --> MAPPING
    MAPPING --> DISPATCHER

    DISPATCHER --> ADAPTER

    ADAPTER --> ARGUMENT
    ARGUMENT --> CONVERTER_IN
    CONVERTER_IN --> CONTROLLER

    CONTROLLER --> SERVICE
    SERVICE --> CONTROLLER

    CONTROLLER --> RETURN
    RETURN --> CONVERTER_OUT

    CONVERTER_OUT --> RESPONSE
    RESPONSE --> CLIENT
```

이 그림에서는 이해를 위해 요청과 응답의 주요 경로를 단순화했습니다.

실제 실행에서는 `HandlerAdapter`가 메서드 인자 해석과 반환값 처리를 조율합니다.

또한 응답은 `HttpServletResponse`에 작성되고, Servlet Container를 통해 클라이언트로 전달됩니다.

중요한 것은 **Controller에 요청이 직접 전달되는 것이 아니라 Spring MVC의 여러 컴포넌트를 거쳐 실행된다는 점**입니다.

이제 각 단계를 자세히 살펴보겠습니다.

---

### 주요 특징

### 1. HTTP 요청은 먼저 Servlet Container에 도착한다

Spring Boot 애플리케이션에서 `spring-boot-starter-web`을 사용하면 일반적으로 Spring MVC와 내장 Tomcat을 함께 사용합니다.

클라이언트가 다음 요청을 전송했다고 가정하겠습니다.

```http
POST /reservations HTTP/1.1
Host: localhost:8080
Content-Type: application/json

{
  "guestName": "Kim",
  "partySize": 2
}
```

이 요청이 처음부터 `ReservationController`로 전달되는 것은 아닙니다.

먼저 Tomcat이 HTTP 요청을 받습니다.

Tomcat은 HTTP 프로토콜을 처리하고 Servlet API에서 사용할 수 있는 요청 및 응답 객체를 제공합니다.

대표적으로 다음 인터페이스를 사용합니다.

```java
jakarta.servlet.http.HttpServletRequest
```

```java
jakarta.servlet.http.HttpServletResponse
```

Spring Boot 3.x 이상에서는 Jakarta Servlet API를 사용합니다.

이전 Spring Boot 2.x에서는 `javax.servlet` 패키지를 사용했습니다.

예를 들어 다음과 같은 차이가 있습니다.

| 구분 | Spring Boot 2.x | Spring Boot 3.x 이상 |
|---|---|---|
| Servlet Request | `javax.servlet.http.HttpServletRequest` | `jakarta.servlet.http.HttpServletRequest` |
| Servlet Response | `javax.servlet.http.HttpServletResponse` | `jakarta.servlet.http.HttpServletResponse` |

이 패키지 변경은 Spring Boot 3 이상으로 마이그레이션할 때 중요한 사항 중 하나입니다.

#### Tomcat이 JSON을 Java DTO로 변환할까?

그렇지 않습니다.

Tomcat이 요청을 받은 시점에는 HTTP 요청 본문에 다음과 같은 JSON 데이터가 존재합니다.

```json
{
  "guestName": "Kim",
  "partySize": 2
}
```

하지만 아직 다음 객체로 변환되었다고 볼 수는 없습니다.

```java
ReservationCreateRequest
```

Tomcat은 Servlet 기반 HTTP 요청 처리 환경을 제공하지만, 특정 Controller의 매개변수 타입에 맞게 JSON을 역직렬화하는 작업은 일반적으로 Spring MVC의 메시지 변환 과정에서 이루어집니다.

따라서 다음 두 단계를 구분해야 합니다.

**HTTP 요청을 Servlet API로 표현하는 과정**

**HTTP 요청 본문을 Java DTO로 변환하는 과정**

첫 번째는 Servlet Container의 역할입니다.

두 번째는 Spring MVC의 역할입니다.

Spring Boot는 Servlet 기반 웹 애플리케이션에서 내장 Tomcat을 기본적으로 사용할 수 있도록 지원합니다.

---

### 2. DispatcherServlet에 도착하기 전에 Filter를 거칠 수 있다

Tomcat이 요청을 처리하기 시작하면 요청은 등록된 Servlet Filter들을 거칠 수 있습니다.

예를 들어 다음과 같은 Filter가 존재할 수 있습니다.

```text
CharacterEncodingFilter

CorsFilter

Spring Security Filter Chain

Custom Logging Filter
```

Filter는 Servlet 기반 웹 애플리케이션에서 요청과 응답을 가로채어 공통 작업을 수행할 수 있는 구성요소입니다.

대표적인 활용 사례는 다음과 같습니다.

| 활용 | 설명 |
|---|---|
| 인코딩 설정 | 요청과 응답의 문자 인코딩 처리 |
| CORS | 교차 출처 요청 관련 정책 처리 |
| 인증·보안 | Spring Security 필터 체인 |
| 로깅 | 요청에 대한 공통 로그 |
| 요청 식별 | Trace ID 또는 Request ID 설정 |
| 요청 래핑 | 요청 및 응답 객체를 감싸 기능 확장 |

개념적으로 다음과 같습니다.

```text
HTTP Request
      |
      v
Tomcat
      |
      v
Filter A
      |
      v
Filter B
      |
      v
Spring Security Filter Chain
      |
      v
DispatcherServlet
```

여기서 중요한 점은 **Filter가 DispatcherServlet보다 앞에서 요청을 처리할 수 있다는 사실**입니다.

따라서 인증 실패나 CORS 관련 처리처럼 특정 요청은 Controller에 도달하지 않고 Filter 단계에서 종료될 수도 있습니다.

이후 Filter Chain이 요청을 계속 전달하면 Spring MVC의 `DispatcherServlet`에 도착합니다.

---

### 3. DispatcherServlet이란?

`DispatcherServlet`은 Spring MVC의 중심이 되는 Servlet입니다.

Spring MVC에서는 이를 **Front Controller 패턴**의 핵심 구성요소로 볼 수 있습니다.

Front Controller 패턴은 여러 HTTP 요청을 공통 진입점에서 받아 적절한 처리 구성요소로 전달하는 방식입니다.

일반적인 Controller마다 HTTP 처리 흐름을 직접 구현하는 대신 하나의 공통 진입점을 사용하는 것입니다.

```text
GET /users
      |
      |
POST /reservations
      |
      |
DELETE /payments
      |
      v
DispatcherServlet
```

여기서 DispatcherServlet이 모든 비즈니스 로직을 직접 수행하는 것은 아닙니다.

주요 역할은 요청 처리를 조율하는 것입니다.

예를 들어 다음과 같은 작업을 담당합니다.

- 요청을 처리할 Handler 검색
- Handler를 실행할 Adapter 검색
- Handler 실행 흐름 조율
- Interceptor 처리
- 반환값에 따른 응답 처리
- 예외 발생 시 적절한 ExceptionResolver 호출
- 필요한 경우 View 렌더링

Spring 공식 문서에서도 DispatcherServlet이 요청을 처리할 Handler를 찾고, 관련 실행 체인을 호출하며, 예외 처리나 View 렌더링을 조율한다고 설명합니다.

#### DispatcherServlet이 직접 Controller 메서드를 호출할까?

일반적으로 그렇지 않습니다.

DispatcherServlet은 Handler의 구체적인 실행 방법을 모두 알고 있지 않습니다.

요청을 처리할 대상을 찾는 작업은 `HandlerMapping`에 위임합니다.

이후 해당 Handler를 실행하는 작업은 `HandlerAdapter`에 위임합니다.

```mermaid
flowchart TD
    DISPATCHER["DispatcherServlet"]

    MAPPING["HandlerMapping"]

    HANDLER["Handler"]

    ADAPTER["HandlerAdapter"]

    DISPATCHER -->|"Handler 검색"| MAPPING
    MAPPING -->|"Handler 반환"| DISPATCHER

    DISPATCHER -->|"Adapter 검색 및 실행 위임"| ADAPTER
    ADAPTER -->|"실제 Handler 실행"| HANDLER
```

이 구조는 DispatcherServlet이 특정 Controller 구현 방식에 강하게 결합되지 않도록 합니다.

---

### 4. HandlerMapping이란?

`HandlerMapping`은 HTTP 요청을 처리할 Handler를 찾는 역할을 수행합니다.

Spring MVC에서는 여러 종류의 HandlerMapping을 사용할 수 있습니다.

대표적인 구현체는 다음과 같습니다.

```java
RequestMappingHandlerMapping
```

이 구현체는 `@RequestMapping`, `@GetMapping`, `@PostMapping` 등의 어노테이션으로 선언한 Controller 메서드를 관리합니다.

예를 들어 다음 코드가 있습니다.

```java
@RestController
@RequestMapping("/reservations")
public class ReservationController {

    @PostMapping
    public ReservationResponse createReservation(
            @RequestBody ReservationCreateRequest request
    ) {
        // ...
    }
}
```

클래스에 선언된 경로는 다음과 같습니다.

```java
@RequestMapping("/reservations")
```

메서드에 선언된 HTTP 메서드는 다음과 같습니다.

```java
@PostMapping
```

따라서 이 Controller 메서드는 다음 요청을 처리할 수 있습니다.

```http
POST /reservations
```

Spring MVC는 애플리케이션 초기화 과정에서 이러한 매핑 정보를 등록합니다.

그리고 요청이 들어오면 등록된 정보를 이용해 적절한 Handler를 찾습니다.

#### HandlerMapping은 URL만 확인할까?

아닙니다.

Spring MVC의 요청 매핑은 URL과 HTTP 메서드뿐 아니라 다음 조건도 고려할 수 있습니다.

| 조건 | 예시 |
|---|---|
| URL Path | `/reservations` |
| HTTP Method | `POST` |
| Request Parameters | `params = "type=normal"` |
| Request Headers | `headers = "X-API-Version=1"` |
| Consumes | `application/json` |
| Produces | `application/json` |

예를 들어 다음과 같이 선언할 수 있습니다.

```java
@PostMapping(
        path = "/reservations",
        consumes = MediaType.APPLICATION_JSON_VALUE,
        produces = MediaType.APPLICATION_JSON_VALUE
)
```

이 경우 다음 조건을 명시한 것입니다.

- `/reservations` 경로
- HTTP POST 요청
- JSON 요청 본문을 소비하는 매핑
- JSON 응답을 생성하는 매핑

Spring MVC의 `RequestMappingHandlerMapping`은 이러한 조건을 바탕으로 Handler를 선택합니다.

---

### Handler는 정확히 무엇일까?

Handler는 HTTP 요청을 실제로 처리하는 대상을 의미합니다.

어노테이션 기반 Controller에서는 일반적으로 Controller 객체와 해당 메서드 정보를 포함하는 `HandlerMethod`가 사용됩니다.

예를 들어 다음 메서드가 있습니다.

```java
public ReservationResponse createReservation(
        ReservationCreateRequest request
)
```

Spring MVC는 이 메서드를 요청 처리 대상으로 관리할 수 있습니다.

개념적으로 다음 정보가 필요합니다.

```text
Controller Bean

ReservationController
```

```text
Method

createReservation(...)
```

하지만 Spring MVC가 지원하는 Handler가 모두 어노테이션 기반 Controller 메서드인 것은 아닙니다.

다른 방식의 요청 처리 객체도 존재할 수 있습니다.

따라서 DispatcherServlet은 Handler를 찾는 역할과 실행하는 역할을 구분합니다.

이때 등장하는 것이 HandlerAdapter입니다.

---

### 5. HandlerAdapter란?

`HandlerAdapter`는 Handler의 구체적인 실행 방법을 추상화하는 컴포넌트입니다.

DispatcherServlet은 Handler가 어떤 방식으로 구현되어 있는지 모두 알 필요가 없습니다.

대신 해당 Handler를 처리할 수 있는 HandlerAdapter를 찾아 실행을 위임합니다.

예를 들어 다음과 같은 관계입니다.

```text
DispatcherServlet
       |
       v
HandlerMapping
       |
       v
HandlerMethod 검색
       |
       v
HandlerAdapter 선택
       |
       v
Controller Method 실행
```

`@PostMapping` 같은 어노테이션 기반 Controller 메서드를 실행할 때는 일반적으로 다음 구현체가 사용됩니다.

```java
RequestMappingHandlerAdapter
```

#### HandlerMapping과 HandlerAdapter의 차이

| 구분 | HandlerMapping | HandlerAdapter |
|---|---|---|
| 역할 | 요청을 처리할 대상 검색 | 검색된 대상을 실행 |
| 핵심 질문 | 누가 처리해야 하는가? | 어떻게 실행해야 하는가? |
| 대표 구현체 | `RequestMappingHandlerMapping` | `RequestMappingHandlerAdapter` |
| 처리 결과 | Handler와 실행 체인 | Handler 실행 결과 |

이러한 분리는 Spring MVC의 확장성을 높입니다.

DispatcherServlet이 Controller의 모든 실행 방식을 직접 구현할 필요가 없기 때문입니다.

Spring Framework 공식 문서도 HandlerAdapter의 목적을 DispatcherServlet이 Handler의 구체적인 호출 방식으로부터 분리되도록 하는 것이라고 설명합니다.

---

### 6. HandlerAdapter가 Controller를 실행하기 전에 해야 하는 일

이제 다음 상황을 생각해 보겠습니다.

HandlerMapping이 다음 메서드를 찾았습니다.

```java
@PostMapping("/reservations")
public ReservationResponse createReservation(
        @RequestBody ReservationCreateRequest request
) {
    // ...
}
```

HandlerAdapter는 이 메서드를 실행해야 합니다.

그런데 문제가 있습니다.

현재 HTTP 요청 본문에는 JSON 데이터가 존재합니다.

```json
{
  "guestName": "Kim",
  "partySize": 2
}
```

반면 Controller 메서드는 Java 객체를 요구합니다.

```java
ReservationCreateRequest request
```

즉, 다음 변환이 필요합니다.

```text
HTTP Request Body
        |
        v
JSON
        |
        v
ReservationCreateRequest
```

이 작업을 처리하기 위해 Spring MVC는 두 가지 중요한 구성요소를 사용합니다.

**HandlerMethodArgumentResolver**

**HttpMessageConverter**

두 컴포넌트는 역할이 다릅니다.

ArgumentResolver는 Controller 메서드의 매개변수를 어떻게 준비할지 결정합니다.

HttpMessageConverter는 실제 HTTP 본문과 Java 객체 사이의 데이터 변환을 처리합니다.

---

### 7. ArgumentResolver란?

`HandlerMethodArgumentResolver`는 Controller 메서드의 매개변수를 해석하고 필요한 값을 준비하는 인터페이스입니다.

예를 들어 다음 Controller를 생각해 보겠습니다.

```java
@GetMapping("/reservations/{id}")
public ReservationResponse findReservation(
        @PathVariable Long id,
        @RequestParam(defaultValue = "false") boolean detail
) {
    // ...
}
```

이 메서드에는 두 개의 매개변수가 있습니다.

```java
@PathVariable Long id
```

```java
@RequestParam boolean detail
```

두 매개변수의 값은 서로 다른 위치에서 가져옵니다.

다음 요청을 생각해 보겠습니다.

```http
GET /reservations/10?detail=true
```

Spring MVC는 다음과 같이 값을 준비해야 합니다.

```text
URL Path

/reservations/10

→ id = 10
```

```text
Query Parameter

detail=true

→ detail = true
```

이처럼 매개변수마다 값을 준비하는 방식이 다릅니다.

Spring MVC는 여러 ArgumentResolver를 제공하여 이러한 차이를 처리합니다.

#### 대표적인 ArgumentResolver

| 대상 | 대표 Resolver |
|---|---|
| `@RequestParam` | `RequestParamMethodArgumentResolver` |
| `@PathVariable` | `PathVariableMethodArgumentResolver` |
| `@RequestHeader` | `RequestHeaderMethodArgumentResolver` |
| `@RequestBody` | `RequestResponseBodyMethodProcessor` |
| `@ModelAttribute` | `ServletModelAttributeMethodProcessor` |
| `HttpServletRequest` 등 | `ServletRequestMethodArgumentResolver` |

중요한 것은 Resolver가 어노테이션 이름만 단순 비교하는 구조는 아니라는 점입니다.

Resolver는 `supportsParameter()`를 통해 해당 매개변수를 처리할 수 있는지 판단하고, 지원하는 경우 `resolveArgument()`를 통해 값을 준비합니다.

---

### HandlerMethodArgumentResolver 인터페이스

핵심 구조를 단순화하면 다음과 같습니다.

```java
public interface HandlerMethodArgumentResolver {

    boolean supportsParameter(MethodParameter parameter);

    Object resolveArgument(
            MethodParameter parameter,
            ModelAndViewContainer mavContainer,
            NativeWebRequest webRequest,
            WebDataBinderFactory binderFactory
    ) throws Exception;
}
```

실제 메서드에는 버전별로 Nullability 관련 어노테이션 등의 차이가 있을 수 있습니다.

핵심 메서드는 두 가지입니다.

#### supportsParameter()

해당 Resolver가 특정 매개변수를 처리할 수 있는지 판단합니다.

```java
boolean supportsParameter(MethodParameter parameter);
```

#### resolveArgument()

실제로 Controller 메서드에 전달할 값을 생성합니다.

```java
Object resolveArgument(...);
```

예를 들어 `@RequestBody`가 붙은 매개변수라면 `RequestResponseBodyMethodProcessor`가 사용될 수 있습니다.

---

### 8. RequestResponseBodyMethodProcessor란?

이번 주제에서 특히 중요한 클래스입니다.

`RequestResponseBodyMethodProcessor`는 이름에서 알 수 있듯이 HTTP Request Body와 Response Body를 처리하는 역할을 수행합니다.

이 클래스는 다음 두 기능에 모두 관여합니다.

**요청**

`@RequestBody`가 선언된 매개변수를 처리합니다.

**응답**

`@ResponseBody`가 적용된 Controller 메서드의 반환값을 처리합니다.

즉, 하나의 클래스가 다음 두 인터페이스의 역할을 수행합니다.

```java
HandlerMethodArgumentResolver
```

```java
HandlerMethodReturnValueHandler
```

이를 구조로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    PROCESSOR["RequestResponseBodyMethodProcessor"]

    ARGUMENT["HandlerMethodArgumentResolver"]

    RETURN["HandlerMethodReturnValueHandler"]

    REQUEST["@RequestBody"]

    RESPONSE["@ResponseBody"]

    PROCESSOR --> ARGUMENT
    PROCESSOR --> RETURN

    ARGUMENT --> REQUEST
    RETURN --> RESPONSE
```

이 클래스는 직접 JSON 파싱 알고리즘을 구현하는 것이 아니라 `HttpMessageConverter`를 이용해 HTTP 본문을 읽고 씁니다.

Spring Framework의 Javadoc에도 이 클래스가 `@RequestBody` 매개변수와 `@ResponseBody` 반환값을 HttpMessageConverter를 통해 처리한다고 명시되어 있습니다.

---

### 9. HttpMessageConverter란?

`HttpMessageConverter`는 HTTP 요청 및 응답 본문과 Java 객체 사이의 변환을 담당하는 인터페이스입니다.

예를 들어 다음 JSON이 있다고 가정하겠습니다.

```json
{
  "guestName": "Kim",
  "partySize": 2
}
```

Spring MVC는 이를 다음 Java 객체로 변환할 수 있습니다.

```java
public record ReservationCreateRequest(
        String guestName,
        int partySize
) {
}
```

반대로 다음 Java 객체를 JSON으로 변환할 수도 있습니다.

```java
new ReservationResponse(
        1L,
        "Kim",
        2
);
```

변환 결과는 다음과 같습니다.

```json
{
  "id": 1,
  "guestName": "Kim",
  "partySize": 2
}
```

이러한 변환을 지원하는 것이 HttpMessageConverter입니다.

```text
HTTP JSON
    |
    v
HttpMessageConverter
    |
    v
Java Object
```

반대 방향도 지원합니다.

```text
Java Object
    |
    v
HttpMessageConverter
    |
    v
HTTP JSON
```

#### HttpMessageConverter의 주요 메서드

핵심 인터페이스는 다음과 같은 메서드를 제공합니다.

```java
public interface HttpMessageConverter<T> {

    boolean canRead(
            Class<?> clazz,
            MediaType mediaType
    );

    boolean canWrite(
            Class<?> clazz,
            MediaType mediaType
    );

    T read(
            Class<? extends T> clazz,
            HttpInputMessage inputMessage
    ) throws IOException, HttpMessageNotReadableException;

    void write(
            T t,
            MediaType contentType,
            HttpOutputMessage outputMessage
    ) throws IOException, HttpMessageNotWritableException;
}
```

이 코드는 주요 메서드를 중심으로 나타낸 것입니다.

실제 인터페이스에는 지원하는 Media Type 조회 등 추가 메서드가 있습니다.

각 메서드를 살펴보겠습니다.

| 메서드 | 역할 |
|---|---|
| `canRead()` | 해당 타입과 Media Type을 읽을 수 있는지 판단 |
| `canWrite()` | 해당 타입과 Media Type을 쓸 수 있는지 판단 |
| `read()` | HTTP 본문을 Java 객체로 변환 |
| `write()` | Java 객체를 HTTP 본문으로 변환 |

핵심은 Converter를 하나만 사용하는 것이 아니라는 점입니다.

Spring MVC는 여러 종류의 Converter를 등록하고 요청 및 응답의 조건에 따라 적절한 구현체를 선택합니다.

---

### 대표적인 HttpMessageConverter

| Converter | 주요 역할 |
|---|---|
| `StringHttpMessageConverter` | 문자열 읽기 및 쓰기 |
| `ByteArrayHttpMessageConverter` | 바이트 배열 읽기 및 쓰기 |
| `FormHttpMessageConverter` | Form 데이터 처리 |
| `MappingJackson2HttpMessageConverter` | Jackson 2 기반 JSON 변환 |
| `JacksonJsonHttpMessageConverter` | Jackson 3 기반 JSON 변환 |
| `ResourceHttpMessageConverter` | Resource 기반 데이터 처리 |

여기서 버전 차이를 반드시 구분해야 합니다.

#### Spring Framework 6.x / Spring Boot 3.x

일반적인 Jackson 기반 JSON 변환에서는 다음 구현체가 널리 사용됩니다.

```java
MappingJackson2HttpMessageConverter
```

이 Converter는 Jackson 2의 `ObjectMapper`를 사용합니다.

#### Spring Framework 7.x / Spring Boot 4.x

Spring Framework 7부터는 Jackson 3 기반의 다음 구현체가 도입되었습니다.

```java
JacksonJsonHttpMessageConverter
```

Spring Framework 7의 공식 문서는 Jackson 3의 `JsonMapper`를 사용하는 `JacksonJsonHttpMessageConverter`를 설명합니다.

기존 `MappingJackson2HttpMessageConverter`는 Spring Framework 7에서 사용 중단 예정으로 표시되었습니다.

따라서 JSON 변환을 설명할 때 특정 Converter 이름만 외우기보다 다음 구조를 이해하는 것이 더 중요합니다.

**Spring MVC는 HttpMessageConverter를 통해 변환을 위임하고, 실제 JSON 직렬화·역직렬화는 Jackson 같은 라이브러리가 담당합니다.**

---

### Jackson은 어떤 역할을 할까?

Jackson은 Java 객체와 JSON 사이의 변환에 널리 사용되는 라이브러리입니다.

대표적으로 다음 기능을 제공합니다.

**Serialization**

Java 객체를 JSON으로 변환합니다.

**Deserialization**

JSON을 Java 객체로 변환합니다.

#### 직렬화(Serialization)

```text
Java Object
     |
     v
Jackson
     |
     v
JSON
```

예를 들어 Jackson 2에서는 다음과 같이 사용할 수 있습니다.

```java
ObjectMapper objectMapper = new ObjectMapper();

ReservationResponse response =
        new ReservationResponse(1L, "Kim", 2);

String json = objectMapper.writeValueAsString(response);
```

결과는 다음과 같습니다.

```json
{"id":1,"guestName":"Kim","partySize":2}
```

#### 역직렬화(Deserialization)

```text
JSON
  |
  v
Jackson
  |
  v
Java Object
```

다음 코드를 생각해 보겠습니다.

```java
String json = """
        {
          "guestName": "Kim",
          "partySize": 2
        }
        """;

ReservationCreateRequest request =
        objectMapper.readValue(
                json,
                ReservationCreateRequest.class
        );
```

Jackson은 JSON 필드를 읽고 Java 객체를 생성합니다.

Spring MVC에서는 개발자가 이러한 코드를 Controller마다 직접 작성할 필요가 없습니다.

HttpMessageConverter가 Jackson을 이용해 변환을 수행하기 때문입니다.

---

### 10. 요청 Content-Type은 어떤 역할을 할까?

클라이언트가 JSON 데이터를 전송할 때는 일반적으로 다음 헤더를 사용합니다.

```http
Content-Type: application/json
```

`Content-Type`은 **현재 요청 본문이 어떤 형식인지** 나타냅니다.

예를 들어 다음 요청을 생각해 보겠습니다.

```http
POST /reservations HTTP/1.1
Content-Type: application/json

{
  "guestName": "Kim",
  "partySize": 2
}
```

Spring MVC는 요청에 지정된 Content-Type과 Controller 매개변수의 타입 등을 고려하여 적절한 HttpMessageConverter를 선택합니다.

이 경우 JSON을 처리할 수 있는 Converter가 선택될 수 있습니다.

```text
Content-Type: application/json
            |
            v
RequestResponseBodyMethodProcessor
            |
            v
JSON을 읽을 수 있는 HttpMessageConverter
            |
            v
Jackson
            |
            v
ReservationCreateRequest
```

다만 정확하게는 **Content-Type 하나만으로 Converter가 결정되는 것은 아닙니다.**

다음 조건도 고려됩니다.

- 대상 Java 타입
- 등록된 Converter 목록
- Converter의 지원 Media Type
- 매핑의 `consumes` 조건
- 제네릭 타입 정보 등

예를 들어 `Content-Type`이 JSON이더라도 변환할 Java 타입을 지원하지 못하면 역직렬화에 실패할 수 있습니다.

Spring 공식 문서도 `@RequestBody`가 HttpMessageConverter를 이용해 본문을 읽고 Java 객체로 역직렬화한다고 설명합니다.

---

### 11. 요청 JSON이 Java 객체가 되기까지의 전체 흐름

앞서 살펴본 컴포넌트를 연결해 보겠습니다.

클라이언트가 다음 요청을 전송합니다.

```http
POST /reservations HTTP/1.1
Content-Type: application/json

{
  "guestName": "Kim",
  "partySize": 2
}
```

Spring MVC는 다음 순서로 요청을 처리합니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant T as Tomcat
    participant D as DispatcherServlet
    participant M as HandlerMapping
    participant A as HandlerAdapter
    participant R as ArgumentResolver
    participant H as HttpMessageConverter
    participant J as Jackson
    participant CT as Controller

    C->>T: POST /reservations + JSON
    T->>D: HttpServletRequest

    D->>M: 요청에 맞는 Handler 검색
    M-->>D: HandlerMethod

    D->>A: Handler 실행 위임

    A->>R: 매개변수 해석 요청
    R->>H: Request Body 변환 요청

    H->>J: JSON 역직렬화
    J-->>H: ReservationCreateRequest

    H-->>R: Java Object
    R-->>A: Controller Argument

    A->>CT: createReservation(request)
```

중요한 사실은 다음과 같습니다.

**Controller 메서드가 호출되는 시점에는 JSON 문자열이 이미 Java 객체로 변환되어 있습니다.**

따라서 Controller는 HTTP 본문의 세부 표현 방식보다 비즈니스 로직에 집중할 수 있습니다.

---

### 12. Controller는 언제 실행될까?

HandlerAdapter가 모든 매개변수를 준비하면 Controller 메서드를 호출할 수 있습니다.

```java
@PostMapping("/reservations")
public ReservationResponse createReservation(
        @RequestBody ReservationCreateRequest request
) {
    return reservationService.create(request);
}
```

이 시점에서 `request`는 JSON 문자열이 아닙니다.

다음과 같은 Java 객체입니다.

```java
ReservationCreateRequest(
        guestName = "Kim",
        partySize = 2
)
```

Controller는 해당 객체를 이용해 필요한 비즈니스 로직을 실행합니다.

```text
Controller
    |
    v
Application Service
    |
    v
Domain Logic
    |
    v
Repository
    |
    v
Database
```

이후 `ReservationResponse` 객체를 반환합니다.

이제 요청 처리 과정은 완료되었습니다.

하지만 아직 클라이언트가 받을 JSON 응답은 만들어지지 않았습니다.

Controller가 반환한 Java 객체를 HTTP 응답으로 변환해야 합니다.

이를 위해 ReturnValueHandler가 동작합니다.

---

### 13. @Controller와 @RestController의 차이

응답 처리 과정을 이해하기 전에 두 어노테이션의 차이를 살펴보겠습니다.

#### @Controller

```java
@Controller
public class ViewController {

    @GetMapping("/reservation")
    public String reservation() {
        return "reservation";
    }
}
```

이 코드에서 반환한 문자열은 일반적으로 View 이름으로 해석됩니다.

```text
"reservation"
       |
       v
ViewResolver
       |
       v
View
       |
       v
HTML Response
```

반면 다음 코드를 생각해 보겠습니다.

#### @RestController

```java
@RestController
public class ReservationController {

    @GetMapping("/reservation")
    public ReservationResponse reservation() {
        return new ReservationResponse(
                1L,
                "Kim",
                2
        );
    }
}
```

이 코드에서 반환한 객체는 HTTP 응답 본문으로 처리됩니다.

```text
ReservationResponse
        |
        v
HttpMessageConverter
        |
        v
JSON Response
```

이 차이가 발생하는 이유는 `@RestController`가 `@ResponseBody`의 의미를 포함하기 때문입니다.

---

### @RestController는 어떻게 구현되어 있을까?

핵심 구조는 다음과 같습니다.

```java
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Documented
@Controller
@ResponseBody
public @interface RestController {

    @AliasFor(annotation = Controller.class)
    String value() default "";
}
```

위 코드는 핵심 어노테이션 관계를 보여주는 형태입니다.

Spring Framework 버전에 따라 부가적인 메타데이터에는 차이가 있을 수 있습니다.

중요한 부분은 다음과 같습니다.

```java
@Controller
@ResponseBody
```

즉, `@RestController`는 개념적으로 다음 조합입니다.

```text
@RestController

=

@Controller + @ResponseBody
```

`@Controller`는 해당 클래스를 Spring MVC의 Controller로 인식하도록 합니다.

`@ResponseBody`는 메서드의 반환값을 View 이름이 아니라 HTTP 응답 본문으로 처리하도록 합니다.

Spring Framework 공식 문서에서도 `@RestController`가 `@Controller`와 `@ResponseBody`를 결합한 어노테이션임을 설명합니다.

---

### @ResponseBody가 정확히 하는 일

다음 두 Controller를 비교해 보겠습니다.

#### 일반적인 Controller

```java
@Controller
public class ExampleController {

    @GetMapping("/hello")
    public String hello() {
        return "hello";
    }
}
```

Spring MVC는 `"hello"`를 View 이름으로 해석할 수 있습니다.

반면 다음과 같이 `@ResponseBody`를 적용하면 동작이 달라집니다.

```java
@Controller
public class ExampleController {

    @ResponseBody
    @GetMapping("/hello")
    public String hello() {
        return "hello";
    }
}
```

이 경우 `"hello"`는 응답 본문에 작성됩니다.

```text
hello
```

여기서 주의할 점이 있습니다.

**@ResponseBody가 붙었다고 모든 반환값이 반드시 JSON으로 변환되는 것은 아닙니다.**

반환 타입이 `String`이라면 `StringHttpMessageConverter`가 선택되어 일반 텍스트로 반환될 수 있습니다.

반면 Java 객체를 반환하고 JSON 변환기가 등록되어 있다면 JSON 응답을 생성할 수 있습니다.

따라서 `@RestController`를 다음처럼 단순하게 이해하면 안 됩니다.

> 모든 반환값을 무조건 JSON으로 변환하는 어노테이션이다.

보다 정확하게는 다음과 같습니다.

> Controller 메서드의 반환값을 HTTP 응답 본문으로 처리하도록 하는 어노테이션이다.

실제 표현 형식은 반환 타입, Content Negotiation, HttpMessageConverter 등의 영향을 받습니다.

---

### 14. ReturnValueHandler란?

Controller가 반환한 값을 어떤 방식으로 처리할지 결정하는 구성요소가 `HandlerMethodReturnValueHandler`입니다.

예를 들어 다음 반환값들을 생각해 보겠습니다.

```java
String
```

```java
ReservationResponse
```

```java
ResponseEntity<ReservationResponse>
```

```java
ModelAndView
```

모두 같은 방식으로 처리할 수는 없습니다.

`String`은 View 이름이 될 수도 있고, HTTP 응답 본문이 될 수도 있습니다.

`ResponseEntity`는 응답 상태 코드와 헤더, 본문을 함께 표현합니다.

`ModelAndView`는 View 렌더링에 필요한 정보를 포함합니다.

따라서 Spring MVC는 반환값의 타입과 메서드의 어노테이션에 맞는 ReturnValueHandler를 선택합니다.

#### 대표적인 ReturnValueHandler

| 반환값 또는 조건 | 대표 Handler |
|---|---|
| `@ResponseBody` 반환값 | `RequestResponseBodyMethodProcessor` |
| `ResponseEntity<T>` | `HttpEntityMethodProcessor` |
| `HttpEntity<T>` | `HttpEntityMethodProcessor` |
| View 이름으로 해석할 `String` | `ViewNameMethodReturnValueHandler` |
| `ModelAndView` | `ModelAndViewMethodReturnValueHandler` |

여기서 중요한 차이가 있습니다.

**일반 DTO 반환과 ResponseEntity 반환은 서로 다른 ReturnValueHandler가 처리할 수 있습니다.**

이 차이를 정확하게 이해해야 Spring MVC 내부 구조를 혼동하지 않을 수 있습니다.

---

### 15. 일반 DTO 반환과 ResponseEntity 반환의 차이

먼저 다음 Controller를 살펴보겠습니다.

```java
@RestController
public class ReservationController {

    @PostMapping("/reservations")
    public ReservationResponse create(
            @RequestBody ReservationCreateRequest request
    ) {
        return new ReservationResponse(
                1L,
                request.guestName(),
                request.partySize()
        );
    }
}
```

이 경우 `@RestController`에 포함된 `@ResponseBody`의 의미가 적용됩니다.

반환값은 일반적으로 다음 컴포넌트가 처리합니다.

```java
RequestResponseBodyMethodProcessor
```

반면 다음 코드는 어떨까요?

```java
@RestController
public class ReservationController {

    @PostMapping("/reservations")
    public ResponseEntity<ReservationResponse> create(
            @RequestBody ReservationCreateRequest request
    ) {

        ReservationResponse response =
                new ReservationResponse(
                        1L,
                        request.guestName(),
                        request.partySize()
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }
}
```

이 경우 반환 타입은 다음과 같습니다.

```java
ResponseEntity<ReservationResponse>
```

`ResponseEntity`는 응답 상태 코드와 헤더, 본문을 명시적으로 제어할 수 있는 타입입니다.

이 반환값은 일반적으로 다음 구현체가 처리합니다.

```java
HttpEntityMethodProcessor
```

`HttpEntityMethodProcessor` 역시 내부적으로 HttpMessageConverter를 이용해 본문을 작성할 수 있습니다.

Spring Framework의 Javadoc에서도 이 클래스가 `ResponseEntity` 등의 반환값을 처리한다고 설명합니다.

따라서 다음처럼 구분해야 합니다.

```text
일반 DTO 반환
      |
      v
RequestResponseBodyMethodProcessor
      |
      v
HttpMessageConverter
```

```text
ResponseEntity<DTO> 반환
      |
      v
HttpEntityMethodProcessor
      |
      v
HttpMessageConverter
```

두 경로 모두 최종적으로 JSON 응답을 생성할 수 있습니다.

하지만 반환값을 해석하는 구성요소에는 차이가 있습니다.

---

### 16. 응답 Accept 헤더는 어떤 역할을 할까?

HTTP 요청에는 다음 두 가지 헤더가 등장할 수 있습니다.

```http
Content-Type: application/json
```

```http
Accept: application/json
```

두 헤더는 서로 다른 의미를 가집니다.

#### Content-Type

현재 전송하는 요청 본문의 형식을 나타냅니다.

```text
내가 보내는 데이터는 JSON이다.
```

#### Accept

클라이언트가 응답으로 받아들일 수 있는 형식을 나타냅니다.

```text
나는 JSON 응답을 받을 수 있다.
```

따라서 다음과 같이 비교할 수 있습니다.

| 헤더 | 의미 | 주로 영향을 주는 처리 |
|---|---|---|
| Content-Type | 요청 본문의 형식 | 요청 본문 읽기 및 매핑 조건 |
| Accept | 클라이언트가 수용할 응답 형식 | 응답 형식 협상 및 매핑 조건 |

예를 들어 다음 요청이 있습니다.

```http
POST /reservations HTTP/1.1
Content-Type: application/json
Accept: application/json

{
  "guestName": "Kim",
  "partySize": 2
}
```

Spring MVC는 요청 본문을 JSON으로 읽을 수 있는 Converter를 사용합니다.

Controller가 Java 객체를 반환하면 JSON으로 쓸 수 있는 Converter를 선택할 수 있습니다.

이처럼 클라이언트와 서버가 응답 형식을 결정하는 과정을 **Content Negotiation**이라고 합니다.

다만 Accept 헤더 하나만으로 응답 Converter가 결정되는 것은 아닙니다.

다음 요소들이 함께 고려됩니다.

- Accept 헤더
- Controller의 반환 타입
- `produces` 조건
- 등록된 HttpMessageConverter
- Media Type 호환성

---

### 17. Java 객체가 JSON 응답이 되기까지의 전체 흐름

이제 응답 처리 과정을 연결해 보겠습니다.

Controller는 다음 객체를 반환합니다.

```java
new ReservationResponse(
        1L,
        "Kim",
        2
);
```

Spring MVC는 해당 반환값에 맞는 ReturnValueHandler를 선택합니다.

`@ResponseBody`가 적용된 일반 DTO 반환값이라면 `RequestResponseBodyMethodProcessor`가 사용됩니다.

그다음 응답을 작성할 수 있는 HttpMessageConverter를 선택합니다.

Jackson 기반 Converter가 선택되었다면 Java 객체를 JSON으로 직렬화합니다.

```mermaid
sequenceDiagram
    participant CT as Controller
    participant A as HandlerAdapter
    participant R as ReturnValueHandler
    participant H as HttpMessageConverter
    participant J as Jackson
    participant D as DispatcherServlet
    participant T as Tomcat
    participant C as Client

    CT-->>A: ReservationResponse 반환

    A->>R: 반환값 처리 요청

    R->>H: 응답 본문 작성 요청

    H->>J: Java 객체 직렬화

    J-->>H: JSON 데이터

    H-->>A: HttpServletResponse에 본문 작성

    A-->>D: 요청 처리 완료

    D-->>T: Servlet 처리 반환

    T-->>C: HTTP Response
```

최종적으로 클라이언트는 다음 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": 1,
  "guestName": "Kim",
  "partySize": 2
}
```

따라서 처음 질문에 대한 답을 정리할 수 있습니다.

**JSON 요청을 Java 객체로 변환하는 것은 HttpMessageConverter입니다.**

**Java 객체를 JSON 응답으로 변환하는 것도 HttpMessageConverter입니다.**

다만 그 앞뒤에서 ArgumentResolver와 ReturnValueHandler가 변환 과정과 Controller 실행을 연결합니다.

---

### 구조

### Spring MVC 내부 메서드 호출 흐름

지금까지는 각 컴포넌트가 수행하는 역할을 중심으로 살펴보았습니다.

이번에는 실제 Spring Framework 내부에서 어떤 메서드들이 호출되는지 조금 더 자세히 살펴보겠습니다.

다음 요청을 기준으로 생각하겠습니다.

```http
POST /reservations
```

일반적인 Spring MVC 요청 처리 흐름의 주요 메서드는 다음과 같습니다.

```text
DispatcherServlet
    |
    v
doDispatch()
    |
    v
getHandler()
    |
    v
HandlerMapping
    |
    v
getHandlerAdapter()
    |
    v
RequestMappingHandlerAdapter
    |
    v
handleInternal()
    |
    v
invokeHandlerMethod()
    |
    v
ServletInvocableHandlerMethod
    |
    v
invokeAndHandle()
```

이 과정에서 Controller 메서드의 매개변수를 준비하고 반환값을 처리합니다.

---

### 1. DispatcherServlet.doDispatch()

Spring MVC의 요청 처리에서 중요한 내부 메서드는 다음과 같습니다.

```java
DispatcherServlet#doDispatch()
```

핵심적인 흐름을 단순화하면 다음과 같습니다.

```java
protected void doDispatch(
        HttpServletRequest request,
        HttpServletResponse response
) throws Exception {

    HandlerExecutionChain mappedHandler =
            getHandler(request);

    HandlerAdapter handlerAdapter =
            getHandlerAdapter(mappedHandler.getHandler());

    ModelAndView modelAndView =
            handlerAdapter.handle(
                    request,
                    response,
                    mappedHandler.getHandler()
            );

    // 이후 예외 처리와 응답 렌더링 등을 조율한다.
}
```

위 코드는 이해를 위한 의사 코드입니다.

실제 `doDispatch()`에는 Multipart 처리, Interceptor, 예외 처리, 비동기 요청 처리 등 추가 로직이 존재합니다.

여기서 중요한 메서드는 두 가지입니다.

```java
getHandler(request)
```

요청을 처리할 Handler를 찾습니다.

```java
getHandlerAdapter(handler)
```

Handler를 실행할 Adapter를 찾습니다.

이후 Adapter를 통해 실제 요청 처리를 수행합니다.

---

### 2. RequestMappingHandlerAdapter.invokeHandlerMethod()

어노테이션 기반 Controller 메서드를 처리할 때 다음 클래스가 사용됩니다.

```java
RequestMappingHandlerAdapter
```

이 클래스의 내부에서는 `ServletInvocableHandlerMethod`를 이용하여 Controller 메서드를 실행할 수 있습니다.

```text
RequestMappingHandlerAdapter
          |
          v
invokeHandlerMethod()
          |
          v
ServletInvocableHandlerMethod
          |
          v
invokeAndHandle()
```

`ServletInvocableHandlerMethod`는 HandlerMethodArgumentResolver와 HandlerMethodReturnValueHandler를 사용하여 매개변수와 반환값을 처리합니다.

Spring Framework의 Javadoc에서도 `invokeAndHandle()`이 메서드를 실행하고 등록된 ReturnValueHandler를 통해 반환값을 처리한다고 설명합니다.

---

### 3. HandlerMethodArgumentResolverComposite

실제 Spring MVC에서는 여러 ArgumentResolver를 등록하여 사용합니다.

그런데 Controller에 어떤 어노테이션이 선언되었는지에 따라 다른 Resolver가 필요합니다.

이를 위해 다음 구성요소를 사용합니다.

```java
HandlerMethodArgumentResolverComposite
```

이 클래스는 등록된 Resolver 중에서 해당 매개변수를 지원하는 Resolver를 선택합니다.

예를 들어 다음과 같습니다.

```text
Controller Parameter
        |
        v
HandlerMethodArgumentResolverComposite
        |
        +-- RequestParamMethodArgumentResolver
        |
        +-- PathVariableMethodArgumentResolver
        |
        +-- RequestResponseBodyMethodProcessor
        |
        +-- ServletRequestMethodArgumentResolver
        |
        └-- 기타 Resolver
```

`@RequestBody`가 선언된 매개변수라면 이를 지원하는 `RequestResponseBodyMethodProcessor`가 선택될 수 있습니다.

이후 HttpMessageConverter를 사용해 요청 본문을 Java 객체로 변환합니다.

---

### 4. HandlerMethodReturnValueHandlerComposite

반환값을 처리할 때도 비슷한 구조를 사용합니다.

다음 구성요소가 등록된 ReturnValueHandler 중 적절한 구현체를 선택합니다.

```java
HandlerMethodReturnValueHandlerComposite
```

개념적으로 다음과 같습니다.

```text
Controller Return Value
        |
        v
HandlerMethodReturnValueHandlerComposite
        |
        +-- RequestResponseBodyMethodProcessor
        |
        +-- HttpEntityMethodProcessor
        |
        +-- ViewNameMethodReturnValueHandler
        |
        +-- ModelAndViewMethodReturnValueHandler
        |
        └-- 기타 Handler
```

이 구조를 통해 Spring MVC는 다양한 반환 타입을 지원할 수 있습니다.

---

### 5. 내부 처리 흐름 최종 정리

전체 구조를 하나로 연결하면 다음과 같습니다.

```mermaid
flowchart TD
    A["DispatcherServlet.doDispatch()"]

    B["HandlerMapping.getHandler()"]

    C["RequestMappingHandlerAdapter"]

    D["ServletInvocableHandlerMethod"]

    E["HandlerMethodArgumentResolverComposite"]

    F["RequestResponseBodyMethodProcessor"]

    G["HttpMessageConverter.read()"]

    H["Jackson Deserialization"]

    I["Controller Method"]

    J["HandlerMethodReturnValueHandlerComposite"]

    K["RequestResponseBodyMethodProcessor"]

    L["HttpMessageConverter.write()"]

    M["Jackson Serialization"]

    N["HttpServletResponse"]

    A --> B
    B --> C
    C --> D

    D --> E
    E --> F
    F --> G
    G --> H

    H --> I

    I --> J
    J --> K
    K --> L
    L --> M
    M --> N
```

이 그림은 `@RequestBody`로 일반 DTO를 받고 `@ResponseBody`를 통해 일반 DTO를 반환하는 경우입니다.

반환 타입이 `ResponseEntity`라면 반환값 처리 단계에서 `HttpEntityMethodProcessor`가 사용될 수 있습니다.

---

### 예제

### Spring Boot로 예약 생성 API 구현하기

이번에는 실제 Spring Boot 애플리케이션을 구성해 보겠습니다.

목표는 다음과 같습니다.

**클라이언트가 JSON 요청을 전송합니다.**

**Spring MVC가 JSON을 Java 객체로 변환합니다.**

**Controller가 예약을 생성합니다.**

**Java 객체가 JSON으로 변환되어 응답됩니다.**

예제는 Java 17과 Spring Boot 3.5.0을 기준으로 작성하겠습니다.

Spring Boot 3.5는 Spring Framework 6.2 계열을 사용하므로 앞서 설명한 `MappingJackson2HttpMessageConverter` 구조를 이해하는 데 적합합니다.

Spring Boot 4.x에서는 Jackson 관련 구현과 일부 API가 달라질 수 있습니다.

---

### 프로젝트 구조

다음과 같은 구조로 작성하겠습니다.

```text
spring-mvc-example
│
├── build.gradle
│
├── settings.gradle
│
└── src
    ├── main
    │   └── java
    │       └── com.example.reservation
    │           ├── ReservationApplication.java
    │           ├── ReservationController.java
    │           ├── ReservationService.java
    │           ├── ReservationCreateRequest.java
    │           └── ReservationResponse.java
    │
    └── test
        └── java
            └── com.example.reservation
                └── ReservationControllerTest.java
```

이번 예제에서는 DB 없이 메모리에 예약 정보를 저장하겠습니다.

실제 프로젝트에서는 Repository와 DB를 연결할 수 있습니다.

---

### 1. build.gradle

```groovy
plugins {
    id 'java'
    id 'org.springframework.boot' version '3.5.0'
    id 'io.spring.dependency-management' version '1.1.7'
}

group = 'com.example'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(17)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
    implementation 'org.springframework.boot:spring-boot-starter-validation'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

주요 의존성을 살펴보겠습니다.

#### spring-boot-starter-web

Spring MVC 기반 REST API를 개발하는 데 필요한 구성요소를 제공합니다.

대표적으로 다음 기능을 포함합니다.

```text
Spring MVC

Embedded Tomcat

HTTP Message Conversion

Jackson JSON 처리
```

#### spring-boot-starter-validation

Bean Validation을 사용할 수 있도록 지원합니다.

예를 들어 다음 어노테이션을 사용할 수 있습니다.

```java
@NotBlank
```

```java
@Min
```

```java
@Valid
```

#### spring-boot-starter-test

JUnit과 MockMvc 등 Spring Boot 애플리케이션을 테스트하는 데 필요한 도구를 제공합니다.

---

### 2. settings.gradle

```groovy
rootProject.name = 'spring-mvc-example'
```

프로젝트 이름을 설정합니다.

---

### 3. ReservationApplication.java

```java
package com.example.reservation;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ReservationApplication {

    public static void main(String[] args) {
        SpringApplication.run(
                ReservationApplication.class,
                args
        );
    }
}
```

Spring Boot 애플리케이션의 시작점입니다.

`@SpringBootApplication`을 통해 컴포넌트 스캔과 자동 설정 등이 적용됩니다.

이 과정에서 Spring MVC 관련 Bean과 DispatcherServlet 등이 구성됩니다.

또한 Controller의 요청 매핑 정보를 등록합니다.

---

### 4. ReservationCreateRequest.java

```java
package com.example.reservation;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

public record ReservationCreateRequest(

        @NotBlank
        String guestName,

        @Min(1)
        int partySize

) {
}
```

클라이언트의 JSON 요청을 Java 객체로 받기 위한 DTO입니다.

다음 JSON을 생각해 보겠습니다.

```json
{
  "guestName": "Kim",
  "partySize": 2
}
```

Jackson은 이 데이터를 다음 객체로 역직렬화할 수 있습니다.

```java
ReservationCreateRequest(
        "Kim",
        2
)
```

여기서 `record`를 사용하면 불변 데이터 전달 객체를 간결하게 표현할 수 있습니다.

또한 `@NotBlank`와 `@Min(1)`은 요청 데이터의 검증 조건을 정의합니다.

---

### 5. ReservationResponse.java

```java
package com.example.reservation;

public record ReservationResponse(
        Long id,
        String guestName,
        int partySize
) {
}
```

예약 생성 결과를 반환하는 DTO입니다.

Controller가 이 객체를 반환하면 Jackson이 JSON으로 직렬화할 수 있습니다.

---

### 6. ReservationService.java

```java
package com.example.reservation;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReservationService {

    private final AtomicLong sequence =
            new AtomicLong(0);

    private final Map<Long, ReservationResponse> reservations =
            new ConcurrentHashMap<>();

    public ReservationResponse create(
            ReservationCreateRequest request
    ) {

        long id = sequence.incrementAndGet();

        ReservationResponse response =
                new ReservationResponse(
                        id,
                        request.guestName(),
                        request.partySize()
                );

        reservations.put(id, response);

        return response;
    }

    public ReservationResponse findById(Long id) {

        ReservationResponse response = reservations.get(id);

        if (response == null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Reservation not found"
            );
        }

        return response;
    }
}
```

이 서비스는 예약 정보를 메모리에 저장합니다.

`AtomicLong`을 이용해 예약 ID를 생성합니다.

`ConcurrentHashMap`을 이용해 여러 요청이 동시에 접근하는 상황을 처리합니다.

다만 이 구조는 동작 원리를 확인하기 위한 예제입니다.

실제 운영 서비스에서는 DB 트랜잭션과 고유 ID 생성 정책 등을 고려해야 합니다.

---

### 7. ReservationController.java

```java
package com.example.reservation;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/reservations")
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(
            ReservationService reservationService
    ) {
        this.reservationService = reservationService;
    }

    @PostMapping(
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse createReservation(
            @Valid @RequestBody ReservationCreateRequest request
    ) {
        return reservationService.create(request);
    }

    @GetMapping(
            path = "/{id}",
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<ReservationResponse> findReservation(
            @PathVariable Long id
    ) {

        ReservationResponse response =
                reservationService.findById(id);

        return ResponseEntity.ok(response);
    }
}
```

이번 예제에서는 두 가지 반환 방식을 사용했습니다.

#### 예약 생성

```java
public ReservationResponse createReservation(...)
```

일반 DTO를 반환합니다.

따라서 `@RestController`의 `@ResponseBody` 의미가 적용되고, `RequestResponseBodyMethodProcessor`가 반환값을 처리할 수 있습니다.

#### 예약 조회

```java
public ResponseEntity<ReservationResponse> findReservation(...)
```

`ResponseEntity`를 반환합니다.

따라서 `HttpEntityMethodProcessor`가 반환값을 처리할 수 있습니다.

두 경우 모두 Jackson 기반 HttpMessageConverter를 통해 JSON 응답이 만들어질 수 있습니다.

---

### 8. 애플리케이션 실행

다음 명령어를 실행합니다.

```bash
./gradlew bootRun
```

이 명령어는 Spring Boot 애플리케이션을 실행합니다.

정상적으로 실행되면 기본적으로 8080 포트에서 요청을 받을 수 있습니다.

---

### 9. 예약 생성 요청

이제 클라이언트에서 POST 요청을 전송하겠습니다.

```bash
curl -i \
  -X POST \
  http://localhost:8080/reservations \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "guestName": "Kim",
    "partySize": 2
  }'
```

명령어를 살펴보겠습니다.

| 옵션 | 의미 |
|---|---|
| `-i` | HTTP 응답 헤더까지 출력 |
| `-X POST` | POST 요청 전송 |
| `-H` | HTTP 요청 헤더 지정 |
| `-d` | 요청 본문 데이터 지정 |

응답은 다음과 같은 형태로 나타납니다.

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id":1,"guestName":"Kim","partySize":2}
```

여기서 HTTP 상태 코드가 201인 이유는 다음 어노테이션 때문입니다.

```java
@ResponseStatus(HttpStatus.CREATED)
```

`@ResponseStatus`를 생략했다면 일반적인 성공 응답 상태인 200이 반환될 수 있습니다.

---

### 10. 예약 조회 요청

앞서 생성한 예약을 조회합니다.

```bash
curl -i \
  http://localhost:8080/reservations/1 \
  -H "Accept: application/json"
```

응답은 다음과 같습니다.

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id":1,"guestName":"Kim","partySize":2}
```

이번 요청에서는 다음 경로 변수도 처리됩니다.

```text
/reservations/1
```

```java
@PathVariable Long id
```

Spring MVC는 `PathVariableMethodArgumentResolver`를 이용하여 `1`이라는 경로 값을 `Long` 타입의 매개변수로 준비할 수 있습니다.

그리고 Controller가 반환한 `ResponseEntity`를 `HttpEntityMethodProcessor`가 처리합니다.

---

### @RequestBody와 @ModelAttribute의 차이

Spring MVC에서는 두 어노테이션을 혼동하기 쉽습니다.

#### @RequestBody

HTTP 요청 본문을 HttpMessageConverter로 읽어 Java 객체로 변환합니다.

대표적인 예시는 JSON 요청입니다.

```java
@PostMapping("/reservations")
public void create(
        @RequestBody ReservationCreateRequest request
) {
}
```

#### @ModelAttribute

주로 요청 파라미터나 Form 데이터 등을 Java 객체에 바인딩할 때 사용합니다.

```java
@GetMapping("/reservations")
public void search(
        @ModelAttribute ReservationSearchCondition condition
) {
}
```

예를 들어 다음 요청이 있습니다.

```http
GET /reservations?guestName=Kim&page=1
```

이 요청에서는 URL의 Query Parameter를 객체에 바인딩할 수 있습니다.

두 어노테이션의 차이를 정리하면 다음과 같습니다.

| 구분 | @RequestBody | @ModelAttribute |
|---|---|---|
| 주요 입력 | HTTP Request Body | 요청 파라미터, Form 데이터 등 |
| 대표적인 활용 | JSON API | 검색 조건, Form 처리 |
| 핵심 처리 | HttpMessageConverter | Data Binding |
| 대표적인 내부 구성요소 | RequestResponseBodyMethodProcessor | ServletModelAttributeMethodProcessor |
| 변환 방식 | JSON 역직렬화 등 | 문자열 값의 타입 변환과 바인딩 |

여기서 중요한 것은 `@ModelAttribute` 역시 단순히 문자열을 복사하는 기능이 아니라 타입 변환과 데이터 바인딩 기능을 활용한다는 점입니다.

또한 `@ModelAttribute`는 잘못 사용하면 의도하지 않은 필드까지 바인딩될 수 있으므로 요청 전용 DTO를 사용하는 것이 좋습니다.

---

### @Valid는 어느 시점에 실행될까?

앞서 작성한 Controller에는 다음 코드가 있습니다.

```java
public ReservationResponse createReservation(
        @Valid @RequestBody ReservationCreateRequest request
)
```

`@Valid`는 요청 데이터가 검증 조건을 만족하는지 확인하는 역할을 합니다.

그렇다면 JSON이 Java 객체로 변환되기 전에 검증이 이루어질까요?

일반적인 처리 흐름은 다음과 같습니다.

```text
JSON Request Body
        |
        v
HttpMessageConverter
        |
        v
Jackson Deserialization
        |
        v
ReservationCreateRequest
        |
        v
Bean Validation
        |
        v
Controller Method
```

먼저 JSON을 Java 객체로 변환합니다.

그다음 `@Valid`에 따라 검증을 수행할 수 있습니다.

검증이 성공하면 Controller 메서드가 실행됩니다.

반대로 검증에 실패하면 일반적으로 Controller 메서드가 호출되기 전에 예외가 발생합니다.

예를 들어 다음 요청을 생각해 보겠습니다.

```json
{
  "guestName": "",
  "partySize": 0
}
```

DTO에는 다음 조건이 존재합니다.

```java
@NotBlank
String guestName
```

```java
@Min(1)
int partySize
```

따라서 검증에 실패합니다.

이 경우 일반적인 `@RequestBody` 객체 검증에서는 `MethodArgumentNotValidException`이 발생할 수 있고 HTTP 400 응답으로 처리됩니다.

다만 메서드 수준 검증이 적용되는 방식에 따라 `HandlerMethodValidationException`이 발생할 수도 있습니다.

---

### Spring MVC에서 자주 발생하는 HTTP 오류

Spring MVC 내부 흐름을 이해하면 HTTP 오류의 원인을 더 쉽게 구분할 수 있습니다.

대표적인 상태 코드는 다음과 같습니다.

| 상태 코드 | 의미 | 대표적인 발생 상황 |
|---|---|---|
| 400 | Bad Request | 잘못된 JSON, 요청 데이터 검증 실패 |
| 404 | Not Found | 요청 경로에 해당하는 Handler가 없거나 리소스가 없음 |
| 405 | Method Not Allowed | 경로는 존재하지만 HTTP 메서드가 맞지 않음 |
| 415 | Unsupported Media Type | 요청 본문의 형식이 지원되지 않음 |
| 406 | Not Acceptable | 클라이언트가 요구한 응답 형식을 제공할 수 없음 |
| 500 | Internal Server Error | 처리되지 않은 서버 내부 예외 |

각 오류가 어느 단계에서 발생하는지 살펴보겠습니다.

---

### 400 Bad Request

다음 요청을 생각해 보겠습니다.

```http
POST /reservations
Content-Type: application/json

{
  "guestName": "Kim",
  "partySize":
}
```

이 JSON은 문법적으로 잘못되었습니다.

Jackson이 정상적으로 역직렬화할 수 없습니다.

따라서 Controller가 실행되기 전에 예외가 발생할 수 있습니다.

일반적으로 다음 예외와 관련됩니다.

```java
HttpMessageNotReadableException
```

요청 본문이 존재하지 않거나 JSON 구조가 잘못된 경우에도 발생할 수 있습니다.

다만 400 상태 코드의 원인이 모두 JSON 변환 실패인 것은 아닙니다.

요청 검증 실패나 타입 변환 실패 등도 400으로 처리될 수 있습니다.

---

### 405 Method Not Allowed

Controller에는 다음 매핑이 존재합니다.

```java
@PostMapping("/reservations")
```

그런데 클라이언트가 다음 요청을 전송했습니다.

```http
PUT /reservations
```

경로는 같지만 HTTP 메서드가 다릅니다.

이 경우 요청 매핑 조건이 맞지 않아 405 응답이 발생할 수 있습니다.

이는 JSON 변환 문제가 아닙니다.

**HandlerMapping 단계에서 요청 조건이 일치하지 않는 문제입니다.**

---

### 415 Unsupported Media Type

Controller에 다음 설정이 존재합니다.

```java
@PostMapping(
        consumes = MediaType.APPLICATION_JSON_VALUE
)
```

그런데 클라이언트가 다음 요청을 전송했습니다.

```http
POST /reservations
Content-Type: text/plain

hello
```

Controller는 JSON 요청을 소비하도록 선언되어 있습니다.

하지만 클라이언트는 일반 텍스트를 전송했습니다.

이 경우 HTTP 415 오류가 발생할 수 있습니다.

다음과 같이 구분해야 합니다.

```text
요청 본문 형식이 맞지 않음
        |
        v
415 Unsupported Media Type
```

---

### 406 Not Acceptable

이번에는 Controller에서 다음과 같이 선언했다고 가정하겠습니다.

```java
@PostMapping(
        produces = MediaType.APPLICATION_JSON_VALUE
)
```

클라이언트가 다음 요청을 전송합니다.

```http
POST /reservations
Content-Type: application/json
Accept: text/plain

{
  "guestName": "Kim",
  "partySize": 2
}
```

서버는 JSON 응답을 생성하도록 설정되어 있습니다.

하지만 클라이언트는 일반 텍스트 응답을 요구합니다.

이 경우 HTTP 406 오류가 발생할 수 있습니다.

다음과 같이 구분할 수 있습니다.

```text
서버가 제공할 응답 형식과
클라이언트가 수용할 형식이 맞지 않음
        |
        v
406 Not Acceptable
```

여기서 중요한 점은 415와 406이 다르다는 것입니다.

| 상태 코드 | 관련 헤더 | 문제 |
|---|---|---|
| 415 | Content-Type | 서버가 요청 본문의 형식을 지원하지 못함 |
| 406 | Accept | 서버가 클라이언트가 원하는 응답 형식을 제공하지 못함 |

이 차이를 이해하면 API 연동 과정에서 발생하는 오류를 더 빠르게 분석할 수 있습니다.

---

### HandlerExceptionResolver는 어떤 역할을 할까?

Spring MVC에서는 요청 처리 중 예외가 발생할 수 있습니다.

예를 들어 다음 상황입니다.

```text
잘못된 JSON

Bean Validation 실패

존재하지 않는 예약

비즈니스 규칙 위반

예상하지 못한 서버 오류
```

이러한 예외를 항상 Controller 메서드에서 직접 처리할 필요는 없습니다.

Spring MVC는 `HandlerExceptionResolver`를 통해 예외를 처리하는 전략을 제공합니다.

대표적인 구현체는 다음과 같습니다.

| 구현체 | 역할 |
|---|---|
| ExceptionHandlerExceptionResolver | `@ExceptionHandler` 처리 |
| ResponseStatusExceptionResolver | `@ResponseStatus`, `ResponseStatusException` 처리 |
| DefaultHandlerExceptionResolver | Spring MVC의 표준 예외 처리 |

예를 들어 다음과 같이 전역 예외 처리기를 작성할 수 있습니다.

```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handle(
            IllegalArgumentException exception
    ) {
        return ResponseEntity
                .badRequest()
                .body(
                        Map.of(
                                "message",
                                exception.getMessage()
                        )
                );
    }
}
```

이 코드는 `IllegalArgumentException`을 HTTP 400 응답으로 변환하는 예시입니다.

실제 서비스에서는 예상 가능한 비즈니스 예외와 프로그래밍 오류를 구분하는 것이 좋습니다.

모든 `IllegalArgumentException`을 동일한 클라이언트 오류로 처리하는 방식이 적절하지 않을 수도 있습니다.

또한 예외 응답에 내부 스택 트레이스나 민감정보가 노출되지 않도록 주의해야 합니다.

---

### 실무에서의 활용

### 1. Filter와 Interceptor의 차이 이해하기

Spring MVC를 사용하다 보면 Filter와 Interceptor를 모두 접하게 됩니다.

둘 다 요청 처리 과정에 개입할 수 있지만 실행 위치와 책임에 차이가 있습니다.

#### Filter

Servlet Container의 Filter Chain에서 동작합니다.

```text
Tomcat
   |
   v
Filter
   |
   v
DispatcherServlet
```

#### Interceptor

Spring MVC의 Handler 실행 흐름에 참여합니다.

```text
DispatcherServlet
       |
       v
HandlerMapping
       |
       v
HandlerInterceptor
       |
       v
HandlerAdapter
       |
       v
Controller
```

두 컴포넌트를 비교하면 다음과 같습니다.

| 구분 | Filter | HandlerInterceptor |
|---|---|---|
| 소속 | Servlet API | Spring MVC |
| 실행 위치 | DispatcherServlet 전후의 Filter Chain | Handler 실행 전후 |
| 주요 활용 | 보안, 인코딩, 공통 요청 처리 | Handler 기반 요청 검사 및 공통 처리 |
| Handler 정보 | 기본적으로 직접 제공되지 않음 | Handler 정보를 전달받을 수 있음 |
| 등록 방식 | FilterRegistrationBean 등 | WebMvcConfigurer 등 |

예를 들어 사용자 인증과 관련된 공통 기능은 Spring Security Filter Chain에서 수행할 수 있습니다.

반면 특정 Controller의 실행 시간을 측정하거나 Handler별 공통 정책을 적용할 때는 Interceptor를 사용할 수 있습니다.

다만 정확한 처리 위치와 예외 처리 경로는 등록 구성에 따라 달라질 수 있습니다.

---

### 2. HandlerInterceptor의 실행 순서

HandlerInterceptor는 대표적으로 다음 메서드를 제공합니다.

```java
preHandle()
```

```java
postHandle()
```

```java
afterCompletion()
```

각 메서드의 역할은 다음과 같습니다.

| 메서드 | 실행 시점 |
|---|---|
| preHandle | Handler 실행 전 |
| postHandle | Handler가 정상 실행된 뒤 |
| afterCompletion | 요청 처리 완료 후 |

예를 들어 다음과 같은 구조입니다.

```text
Request
   |
   v
preHandle()
   |
   v
Controller
   |
   v
postHandle()
   |
   v
afterCompletion()
```

다만 REST API에서는 반환값이 HandlerAdapter 내부에서 이미 HTTP 응답 본문으로 작성될 수 있습니다.

따라서 `postHandle()`을 이용해 JSON 응답 본문을 변경하려는 방식은 적절하지 않을 수 있습니다.

응답 본문 자체를 가공하려면 `ResponseBodyAdvice` 같은 기능을 검토할 수 있습니다.

---

### 3. ResponseBodyAdvice는 언제 사용할까?

`ResponseBodyAdvice`는 Controller 반환값을 HttpMessageConverter로 작성하기 전에 가로채어 처리할 수 있는 기능입니다.

예를 들어 다음과 같은 요구사항이 있다고 가정하겠습니다.

> 모든 API 응답을 공통 응답 객체로 감싸고 싶습니다.

기존 응답은 다음과 같습니다.

```json
{
  "id": 1,
  "guestName": "Kim",
  "partySize": 2
}
```

공통 응답 형식을 적용하면 다음과 같습니다.

```json
{
  "success": true,
  "data": {
    "id": 1,
    "guestName": "Kim",
    "partySize": 2
  }
}
```

이러한 요구사항에 `ResponseBodyAdvice`를 활용할 수 있습니다.

다만 모든 응답을 무조건 감싸는 방식은 주의해야 합니다.

예를 들어 다음 응답은 일반 JSON 응답과 다르게 처리해야 할 수 있습니다.

- 파일 다운로드
- 문자열 응답
- Streaming 응답
- 이미 공통 형식이 적용된 응답
- 오류 응답
- `ResponseEntity<Void>` 등 본문이 없는 응답

따라서 전역 응답 변환을 구현할 때는 실제 ReturnValueHandler와 HttpMessageConverter의 동작까지 고려해야 합니다.

---

### 4. RequestBodyAdvice는 언제 사용할까?

`RequestBodyAdvice`는 HttpMessageConverter를 이용한 요청 본문 읽기 과정에 개입할 수 있는 확장 지점입니다.

예를 들어 다음과 같은 상황을 생각해 볼 수 있습니다.

```text
HTTP Request Body
        |
        v
RequestBodyAdvice
        |
        v
HttpMessageConverter
        |
        v
Controller Argument
```

실제 적용 시점과 메서드는 `beforeBodyRead()`, `afterBodyRead()` 등의 계약에 따라 구분됩니다.

이를 이용해 요청 본문 처리에 공통 로직을 추가할 수 있습니다.

하지만 다음 문제를 주의해야 합니다.

**요청 본문을 무조건 로그에 출력하는 것은 위험할 수 있습니다.**

요청에는 다음 정보가 포함될 수 있기 때문입니다.

```text
비밀번호

인증 토큰

개인정보

결제 관련 정보
```

또한 요청 본문은 스트림 기반이므로 여러 번 읽으려면 별도 처리나 래핑이 필요할 수 있습니다.

따라서 요청 본문을 가공하거나 로깅하는 기능을 구현할 때는 HttpMessageConverter와 Servlet Request의 특성을 함께 고려해야 합니다.

---

### 5. JSON 필드 이름이 Java 필드와 다르면 어떻게 될까?

다음 DTO가 있다고 가정하겠습니다.

```java
public record ReservationCreateRequest(
        String guestName,
        int partySize
) {
}
```

클라이언트가 다음 JSON을 전송합니다.

```json
{
  "guest_name": "Kim",
  "party_size": 2
}
```

Java 필드 이름은 Camel Case입니다.

```text
guestName

partySize
```

JSON 필드 이름은 Snake Case입니다.

```text
guest_name

party_size
```

이 경우 Jackson 설정이나 어노테이션을 이용해 필드 이름을 매핑할 수 있습니다.

Spring Boot 3.x의 Jackson 2 환경에서는 다음과 같이 작성할 수 있습니다.

```java
public record ReservationCreateRequest(

        @JsonProperty("guest_name")
        String guestName,

        @JsonProperty("party_size")
        int partySize

) {
}
```

이때 `JsonProperty`는 다음 패키지에서 가져옵니다.

```java
import com.fasterxml.jackson.annotation.JsonProperty;
```

이러한 설정은 HttpMessageConverter가 직접 필드 매핑 규칙을 구현하는 것이 아니라 Jackson이 실제 직렬화·역직렬화 작업을 수행한다는 사실을 보여줍니다.

---

### 6. JSON 변환 실패와 Bean Validation 실패를 구분한다

실무에서 두 문제는 자주 혼동됩니다.

예를 들어 다음 JSON을 생각해 보겠습니다.

```json
{
  "guestName": "Kim",
  "partySize": "abc"
}
```

`partySize`는 정수여야 하지만 문자열이 전달되었습니다.

Jackson이 이를 정수로 변환할 수 없다면 역직렬화 과정에서 실패합니다.

반면 다음 JSON은 어떨까요?

```json
{
  "guestName": "",
  "partySize": 0
}
```

이 JSON은 문법적으로 올바릅니다.

Java 객체 생성도 가능합니다.

하지만 다음 검증 조건을 만족하지 못합니다.

```java
@NotBlank
```

```java
@Min(1)
```

따라서 두 문제는 서로 다른 단계에서 발생합니다.

| 구분 | JSON 변환 실패 | Bean Validation 실패 |
|---|---|---|
| 발생 단계 | 역직렬화 | 객체 생성 이후 검증 |
| 대표 원인 | 잘못된 JSON, 타입 변환 실패 | 비즈니스 입력 제약 위반 |
| 대표 예외 | HttpMessageNotReadableException | MethodArgumentNotValidException |
| 일반적인 응답 | 400 | 400 |

두 오류 모두 HTTP 400으로 처리될 수 있지만 내부 원인은 다릅니다.

이 차이를 이해하면 예외 처리 코드를 더 정확하게 작성할 수 있습니다.

---

### 7. Spring MVC에서 매개변수를 직접 생성하지 않는 이유

다음 Controller 메서드를 생각해 보겠습니다.

```java
@PostMapping("/reservations")
public ReservationResponse createReservation(
        @RequestBody ReservationCreateRequest request
) {
    // ...
}
```

개발자가 `ReservationCreateRequest`를 직접 생성하지 않았습니다.

Spring MVC가 메서드 매개변수를 준비했습니다.

이러한 구조는 다음과 같은 장점이 있습니다.

**첫 번째, Controller가 HTTP 파싱 로직을 직접 구현하지 않아도 됩니다.**

**두 번째, 어노테이션으로 매개변수의 출처를 표현할 수 있습니다.**

**세 번째, 여러 ArgumentResolver를 통해 새로운 매개변수 처리 방식을 확장할 수 있습니다.**

예를 들어 인증된 사용자 정보를 Controller 매개변수로 전달하는 기능도 커스텀 ArgumentResolver를 활용하여 구현할 수 있습니다.

```java
@GetMapping("/me")
public UserResponse me(
        @CurrentUser Long userId
) {
    return userService.find(userId);
}
```

여기서 `@CurrentUser`는 직접 정의하는 커스텀 어노테이션이라고 가정하겠습니다.

Spring MVC의 ArgumentResolver 확장 기능을 사용하면 특정 어노테이션이 선언된 매개변수에 사용자 ID를 전달하도록 만들 수 있습니다.

단, Spring Security가 이미 제공하는 인증 주체 접근 방식으로 충분한 경우에는 불필요한 커스텀 Resolver를 만들 필요가 없습니다.

---

### 8. HttpMessageConverter를 무조건 커스터마이징해야 할까?

대부분의 일반적인 JSON API에서는 Spring Boot가 제공하는 기본 설정만으로 충분합니다.

예를 들어 다음 요청과 응답이 정상적으로 처리된다면 별도의 Converter 구현이 필요하지 않을 수 있습니다.

```text
JSON Request
     |
     v
Java DTO
     |
     v
Controller
     |
     v
Java DTO
     |
     v
JSON Response
```

하지만 다음과 같은 경우에는 커스터마이징을 검토할 수 있습니다.

- 특정 Media Type 지원
- 특별한 JSON 직렬화 규칙
- 사용자 정의 데이터 형식 처리
- 공통 ObjectMapper 설정 변경
- 특정 응답 형식 추가

Spring Boot에서는 기본 MVC 자동 설정을 유지하면서 `WebMvcConfigurer`를 활용해 필요한 부분을 확장할 수 있습니다.

일반적인 Spring Boot 애플리케이션에서 별다른 이유 없이 `@EnableWebMvc`를 추가하면 기본 MVC 자동 설정에 영향을 줄 수 있으므로 주의해야 합니다.

---

### 9. Controller에서 HttpServletRequest를 직접 사용하는 것은 잘못일까?

그렇지 않습니다.

Spring MVC는 다음과 같이 Servlet API 객체를 Controller 매개변수로 전달할 수도 있습니다.

```java
@GetMapping("/request-info")
public String requestInfo(
        HttpServletRequest request
) {
    return request.getMethod();
}
```

이 경우에도 ArgumentResolver가 매개변수를 처리할 수 있습니다.

다만 모든 Controller에서 Servlet API를 직접 사용해야 하는 것은 아닙니다.

예를 들어 필요한 정보가 특정 HTTP Header라면 다음과 같이 선언할 수 있습니다.

```java
@GetMapping("/request-info")
public String requestInfo(
        @RequestHeader("User-Agent") String userAgent
) {
    return userAgent;
}
```

이 방식은 해당 메서드가 어떤 입력값을 필요로 하는지 더 명확하게 표현할 수 있습니다.

따라서 필요한 경우에 따라 적절한 추상화 수준을 선택하면 됩니다.

---

### 10. Spring MVC와 Spring WebFlux는 어떻게 다를까?

Spring MVC는 Servlet 기반 요청 처리 모델을 사용합니다.

반면 Spring WebFlux는 Reactive 기반 웹 프로그래밍 모델을 지원합니다.

특히 HTTP 본문을 처리하는 추상화에 차이가 있습니다.

| 구분 | Spring MVC | Spring WebFlux |
|---|---|---|
| 기본 실행 모델 | Servlet 기반 | Reactive 기반 |
| 주요 진입점 | DispatcherServlet | DispatcherHandler |
| 요청 및 응답 본문 처리 | HttpMessageConverter | HttpMessageReader / HttpMessageWriter |
| 대표적인 프로그래밍 모델 | 동기 Controller | Mono, Flux 등 Reactive 타입 |
| 일반적인 활용 | 전통적인 Spring Boot REST API | 비동기·논블로킹 처리 구조 |

여기서 중요한 점은 WebFlux가 모든 상황에서 Spring MVC보다 빠르다는 의미는 아니라는 것입니다.

실제 성능은 요청의 특성, 외부 I/O, 스레드 모델, 구현 방식 등에 따라 달라집니다.

또한 Spring MVC 역시 비동기 요청 처리 기능을 지원합니다.

따라서 단순히 비동기 처리가 필요하다는 이유만으로 반드시 WebFlux를 사용해야 하는 것은 아닙니다.

---

### 11. Spring MVC 요청 흐름을 디버깅하는 방법

Spring MVC의 내부 동작을 실제로 확인하려면 로그와 디버거를 활용할 수 있습니다.

예를 들어 다음 클래스에 중단점을 설정할 수 있습니다.

```text
DispatcherServlet
```

```text
RequestMappingHandlerMapping
```

```text
RequestMappingHandlerAdapter
```

```text
RequestResponseBodyMethodProcessor
```

```text
MappingJackson2HttpMessageConverter
```

단, 마지막 Converter는 Spring Framework 6.x와 Jackson 2 환경을 기준으로 합니다.

Spring Framework 7.x에서는 Jackson 3 기반 Converter를 확인해야 할 수 있습니다.

#### 추천하는 디버깅 순서

**첫 번째**

`DispatcherServlet.doDispatch()`에서 요청이 들어오는지 확인합니다.

**두 번째**

`HandlerMapping`이 어떤 Handler를 선택했는지 확인합니다.

**세 번째**

`RequestMappingHandlerAdapter`가 어떤 Controller 메서드를 실행하는지 확인합니다.

**네 번째**

`RequestResponseBodyMethodProcessor.resolveArgument()`에서 요청 DTO가 준비되는 과정을 확인합니다.

**다섯 번째**

HttpMessageConverter의 읽기 과정에서 Jackson이 JSON을 역직렬화하는지 확인합니다.

**여섯 번째**

Controller 메서드가 실행되는지 확인합니다.

**일곱 번째**

ReturnValueHandler가 어떤 방식으로 반환값을 처리하는지 확인합니다.

**여덟 번째**

HttpMessageConverter가 JSON 응답을 작성하는지 확인합니다.

이러한 과정을 따라가면 Spring MVC의 전체 요청 처리 구조를 실제 코드에서 확인할 수 있습니다.

---

### 12. Spring MVC 내부 로그 활성화하기

Spring MVC의 동작을 확인하기 위해 관련 로그를 활성화할 수 있습니다.

#### application.yml

```yaml
logging:
  level:
    org.springframework.web.servlet.DispatcherServlet: DEBUG
    org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping: TRACE
    org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerAdapter: TRACE
```

이 설정은 DispatcherServlet과 요청 매핑 및 HandlerAdapter 관련 로그의 상세 수준을 높입니다.

로그에서는 다음과 같은 정보를 확인할 수 있습니다.

```text
요청 경로

HTTP 메서드

선택된 Handler

매핑된 Controller 메서드
```

실제 출력 내용은 Spring Framework 버전과 로깅 설정에 따라 달라집니다.

또한 TRACE 로그는 운영 환경에서 과도한 로그를 생성할 수 있으므로 필요한 범위에서 제한적으로 사용하는 것이 좋습니다.

---

### 13. MockMvc로 Controller의 JSON 변환 과정 확인하기

Spring MVC의 동작을 검증할 때는 MockMvc를 사용할 수 있습니다.

MockMvc는 실제 HTTP 서버를 실행하지 않고도 Spring MVC의 요청 처리 기능을 테스트할 수 있도록 지원합니다.

다음은 예약 생성 API에 대한 테스트입니다.

#### ReservationControllerTest.java

```java
package com.example.reservation;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;

import org.springframework.http.MediaType;

import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(ReservationController.class)
@Import(ReservationService.class)
class ReservationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void JSON_요청을_객체로_변환하고_JSON_응답을_반환한다()
            throws Exception {

        mockMvc.perform(
                        post("/reservations")
                                .contentType(MediaType.APPLICATION_JSON)
                                .accept(MediaType.APPLICATION_JSON)
                                .content("""
                                        {
                                          "guestName": "Kim",
                                          "partySize": 2
                                        }
                                        """)
                )
                .andExpect(status().isCreated())
                .andExpect(content().contentTypeCompatibleWith(
                        MediaType.APPLICATION_JSON
                ))
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.guestName").value("Kim"))
                .andExpect(jsonPath("$.partySize").value(2));
    }
}
```

이 테스트는 다음 과정을 검증합니다.

```text
JSON Request
     |
     v
Spring MVC
     |
     v
ReservationCreateRequest
     |
     v
ReservationController
     |
     v
ReservationService
     |
     v
ReservationResponse
     |
     v
JSON Response
```

실제 Controller 메서드가 JSON 문자열을 직접 파싱하지 않더라도 요청 및 응답이 정상적으로 처리되는지 확인할 수 있습니다.

#### 실행 방법

```bash
./gradlew test
```

이 명령은 Gradle을 이용해 테스트를 실행합니다.

테스트가 정상적으로 통과하면 다음과 같은 메시지를 확인할 수 있습니다.

```text
BUILD SUCCESSFUL
```

---

### 14. 잘못된 JSON 요청도 테스트하기

이번에는 잘못된 JSON을 전송하겠습니다.

```java
@Test
void 잘못된_JSON을_전송하면_400을_반환한다()
        throws Exception {

    mockMvc.perform(
                    post("/reservations")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "guestName": "Kim",
                                      "partySize":
                                    }
                                    """)
            )
            .andExpect(status().isBadRequest());
}
```

이 테스트는 Controller의 비즈니스 로직보다 앞선 JSON 역직렬화 단계에서 오류가 발생하는 상황을 검증합니다.

즉, Spring MVC가 요청 본문을 Java 객체로 변환하지 못한 경우입니다.

---

### 15. Bean Validation 실패도 테스트하기

이번에는 JSON 문법은 올바르지만 검증 조건을 만족하지 못하는 요청을 전송합니다.

```java
@Test
void 검증에_실패하면_400을_반환한다()
        throws Exception {

    mockMvc.perform(
                    post("/reservations")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "guestName": "",
                                      "partySize": 0
                                    }
                                    """)
            )
            .andExpect(status().isBadRequest());
}
```

이 테스트의 요청은 Java 객체로 역직렬화할 수 있습니다.

하지만 `@Valid`를 통해 검증할 때 실패합니다.

따라서 앞선 JSON 문법 오류 테스트와 발생 원인이 다릅니다.

---

### 16. Spring MVC와 실제 Tomcat 요청 처리의 차이

MockMvc를 사용할 때 반드시 이해해야 할 점이 있습니다.

MockMvc는 Spring MVC의 요청 처리 로직을 테스트하는 데 유용하지만, 실제 Tomcat의 모든 네트워크 처리 과정을 재현하는 것은 아닙니다.

즉, 다음 단계들을 구분해야 합니다.

**실제 서버 실행**

```text
HTTP Client
    |
    v
TCP / HTTP
    |
    v
Tomcat
    |
    v
Servlet Filter
    |
    v
DispatcherServlet
```

**MockMvc 테스트**

```text
Mock HTTP Request
        |
        v
Spring MVC Test Infrastructure
        |
        v
DispatcherServlet
        |
        v
Controller
```

따라서 MockMvc는 다음 기능을 검증하는 데 유용합니다.

- HandlerMapping
- Controller 실행
- ArgumentResolver
- HttpMessageConverter
- Bean Validation
- ReturnValueHandler
- 예외 처리

반면 실제 네트워크, Servlet Container 설정, 커넥션 처리 등을 확인하려면 실제 서버를 실행하는 통합 테스트가 필요할 수 있습니다.

---

### 17. Spring MVC와 Spring Boot의 역할 구분하기

Spring MVC와 Spring Boot도 서로 다른 개념입니다.

Spring MVC는 HTTP 요청과 응답을 처리하는 웹 프레임워크입니다.

Spring Boot는 Spring 애플리케이션을 쉽게 구성하고 실행할 수 있도록 자동 설정과 실행 환경을 제공합니다.

예를 들어 Spring Boot에서는 `spring-boot-starter-web`을 추가하는 것만으로 일반적인 MVC 기반 웹 애플리케이션을 구성할 수 있습니다.

Spring Boot는 다음과 같은 설정을 자동으로 제공할 수 있습니다.

```text
Embedded Tomcat

DispatcherServlet

HandlerMapping

HandlerAdapter

HttpMessageConverter

ExceptionResolver
```

하지만 실제 요청 처리 구조는 Spring MVC가 담당합니다.

따라서 다음처럼 구분할 수 있습니다.

| 구분 | Spring MVC | Spring Boot |
|---|---|---|
| 주요 역할 | 웹 요청 처리 | 애플리케이션 구성 및 실행 |
| 중심 기능 | DispatcherServlet, Controller, Converter | 자동 설정, Starter, 내장 서버 |
| 관심사 | HTTP 요청 및 응답 | Spring 애플리케이션 실행 환경 |
| 관계 | 웹 프레임워크 | Spring MVC를 편리하게 사용할 수 있도록 지원 |

Spring Boot를 사용한다고 Spring MVC의 내부 구조가 사라지는 것은 아닙니다.

오히려 Spring Boot가 필요한 구성요소를 자동으로 등록하기 때문에 개발자가 직접 설정할 일이 줄어드는 것입니다.

---

### 실무에서 Spring MVC를 설계할 때 고려할 12가지 사항

#### 1. Controller는 HTTP 요청과 응답 처리에 집중한다

Controller에서 모든 비즈니스 로직을 구현하면 책임이 커질 수 있습니다.

따라서 Controller는 요청 DTO를 받아 Application Service에 전달하고 결과를 응답 DTO로 반환하는 역할에 집중하는 것이 좋습니다.

```text
Controller
    |
    v
Application Service
    |
    v
Domain Model
```

#### 2. 요청 DTO와 응답 DTO를 분리한다

요청과 응답은 서로 다른 목적을 가집니다.

요청에는 클라이언트가 제공하는 정보가 필요합니다.

응답에는 생성된 ID나 상태 등의 정보가 추가될 수 있습니다.

따라서 다음처럼 구분할 수 있습니다.

```text
ReservationCreateRequest
```

```text
ReservationResponse
```

#### 3. Entity를 그대로 JSON 응답으로 반환하지 않는다

JPA Entity를 HTTP 응답으로 직접 반환하면 불필요한 필드가 노출되거나 Lazy Loading과 관련된 문제가 발생할 수 있습니다.

따라서 응답 전용 DTO를 사용하는 것이 좋습니다.

#### 4. Content-Type과 Accept를 구분한다

요청 본문의 형식과 클라이언트가 원하는 응답 형식은 다른 개념입니다.

특히 외부 API 연동 중 415 또는 406 오류가 발생하면 두 헤더를 먼저 확인하는 것이 좋습니다.

#### 5. JSON 역직렬화 오류와 검증 오류를 구분한다

JSON 문법 오류와 Bean Validation 실패는 서로 다른 단계에서 발생합니다.

따라서 예외 처리와 오류 응답 정책을 구분하는 것이 좋습니다.

#### 6. 비즈니스 오류는 명확한 상태 코드로 반환한다

모든 실패를 HTTP 500으로 반환하지 않는 것이 좋습니다.

예를 들어 존재하지 않는 예약은 404로 처리할 수 있습니다.

입력값이 잘못된 경우에는 400을 사용할 수 있습니다.

#### 7. 공통 인증 처리는 Security Filter Chain을 우선 검토한다

인증과 인가 처리는 Spring Security가 제공하는 필터 기반 구조를 활용하는 것이 일반적입니다.

Controller마다 직접 인증 헤더를 파싱하는 방식을 반복할 필요는 없습니다.

#### 8. 공통 Handler 정책에는 Interceptor를 고려한다

특정 Controller 실행 전후의 공통 작업에는 HandlerInterceptor를 활용할 수 있습니다.

다만 실제 HTTP 응답 본문을 변환하는 작업과는 구분해야 합니다.

#### 9. 반환값 처리 구조를 이해하고 ResponseEntity를 사용한다

HTTP 상태 코드와 헤더를 명시적으로 제어해야 하는 경우 `ResponseEntity`를 사용할 수 있습니다.

단순 DTO 반환과 ResponseEntity 반환은 내부 ReturnValueHandler가 다를 수 있다는 점도 이해해야 합니다.

#### 10. HttpMessageConverter의 기본 설정을 먼저 이해한다

일반적인 JSON API에서는 기본 Jackson Converter로 충분한 경우가 많습니다.

특수한 요구사항이 없다면 불필요한 Converter 커스터마이징을 피하는 것이 좋습니다.

#### 11. MockMvc로 요청 매핑과 JSON 변환을 검증한다

Controller 테스트에서는 단순히 Service가 호출되는지뿐 아니라 다음 항목도 검증하는 것이 좋습니다.

```text
HTTP Status

Content-Type

JSON Request Binding

Bean Validation

JSON Response

Exception Handling
```

#### 12. Spring Framework 버전 차이를 확인한다

Spring Framework 6.x와 7.x에서는 일부 JSON 변환 구현과 관련 API가 달라졌습니다.

따라서 내부 클래스 이름을 기준으로 디버깅하거나 확장할 때는 실제 프로젝트가 사용하는 Spring Framework 버전을 확인해야 합니다.

---

### 정리

Spring MVC는 HTTP 요청을 Controller와 연결하고, 요청 데이터를 Java 객체로 변환하며, Controller의 반환값을 HTTP 응답으로 처리하는 웹 프레임워크입니다.

개발자는 `@RestController`, `@PostMapping`, `@RequestBody` 등의 어노테이션을 사용하여 REST API를 간단하게 구현할 수 있습니다.

하지만 내부에서는 여러 컴포넌트가 협력합니다.

먼저 클라이언트가 HTTP 요청을 전송하면 일반적인 Spring Boot Servlet 애플리케이션에서는 Tomcat이 요청을 받습니다.

Tomcat은 Servlet API 기반의 요청 및 응답 객체를 제공합니다.

요청은 Filter Chain을 거쳐 DispatcherServlet에 전달될 수 있습니다.

DispatcherServlet은 Spring MVC 요청 처리의 중심 역할을 수행합니다.

이때 DispatcherServlet이 Controller 메서드를 직접 실행하는 것은 아닙니다.

먼저 HandlerMapping에 요청을 처리할 Handler를 검색하도록 위임합니다.

어노테이션 기반 Controller에서는 `RequestMappingHandlerMapping`이 매핑 정보를 이용하여 Handler를 찾습니다.

그다음 DispatcherServlet은 해당 Handler를 실행할 수 있는 HandlerAdapter를 선택합니다.

일반적인 `@RestController` 메서드에서는 `RequestMappingHandlerAdapter`가 사용됩니다.

HandlerAdapter는 Controller 메서드를 실행하기 전에 필요한 매개변수를 준비해야 합니다.

이 과정에서 ArgumentResolver가 동작합니다.

예를 들어 다음 매개변수가 있다고 가정하겠습니다.

```java
@RequestBody ReservationCreateRequest request
```

Spring MVC는 `RequestResponseBodyMethodProcessor`를 이용하여 HTTP 요청 본문을 Java 객체로 변환하는 과정을 수행합니다.

이때 실제 변환은 HttpMessageConverter에 위임합니다.

JSON 요청이라면 Jackson 기반 HttpMessageConverter가 사용될 수 있습니다.

Jackson은 JSON 데이터를 Java 객체로 역직렬화합니다.

따라서 Controller 메서드가 실행되는 시점에는 다음과 같은 객체가 준비되어 있습니다.

```java
ReservationCreateRequest(
        guestName = "Kim",
        partySize = 2
)
```

이후 Controller는 필요한 비즈니스 로직을 수행하고 Java 객체를 반환합니다.

반환값은 ReturnValueHandler를 통해 처리됩니다.

`@ResponseBody`가 적용된 일반 DTO 반환값은 `RequestResponseBodyMethodProcessor`가 처리할 수 있습니다.

반면 `ResponseEntity` 반환값은 `HttpEntityMethodProcessor`가 처리할 수 있습니다.

이후 HttpMessageConverter가 Java 객체를 JSON으로 직렬화하고 HTTP 응답 본문에 작성합니다.

전체 과정을 다시 정리하면 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP Client"]

    B["Tomcat"]

    C["Servlet Filter Chain"]

    D["DispatcherServlet"]

    E["HandlerMapping"]

    F["HandlerAdapter"]

    G["ArgumentResolver"]

    H["HttpMessageConverter"]

    I["Jackson Deserialization"]

    J["Controller"]

    K["Service"]

    L["ReturnValueHandler"]

    M["HttpMessageConverter"]

    N["Jackson Serialization"]

    O["HTTP Response"]

    A --> B
    B --> C
    C --> D

    D --> E
    E --> F

    F --> G
    G --> H
    H --> I

    I --> J
    J --> K
    K --> J

    J --> L
    L --> M
    M --> N
    N --> O
```

이 구조에서 중요한 개념은 다음과 같습니다.

**DispatcherServlet은 요청 처리 흐름을 조율합니다.**

**HandlerMapping은 요청을 처리할 Handler를 찾습니다.**

**HandlerAdapter는 Handler를 실행합니다.**

**ArgumentResolver는 Controller 메서드에 필요한 매개변수를 준비합니다.**

**HttpMessageConverter는 HTTP 본문과 Java 객체 사이의 변환을 수행합니다.**

**ReturnValueHandler는 Controller의 반환값을 적절한 방식으로 처리합니다.**

**HandlerExceptionResolver는 요청 처리 중 발생한 예외를 처리할 수 있습니다.**

이렇게 각 컴포넌트가 자신의 역할을 수행하기 때문에 개발자는 복잡한 HTTP 처리 과정을 직접 구현하지 않고도 REST API를 개발할 수 있습니다.

Spring MVC를 깊이 이해하는 것은 단순히 프레임워크 내부 클래스를 외우는 것과 다릅니다.

어떤 요청이 들어왔을 때 어느 단계에서 어떤 일이 발생하는지 이해하는 것입니다.

예를 들어 HTTP 415 오류가 발생하면 Content-Type과 요청 매핑, Converter 설정을 확인할 수 있습니다.

HTTP 406 오류가 발생하면 Accept 헤더와 응답 Media Type을 확인할 수 있습니다.

JSON 역직렬화 오류가 발생하면 Jackson과 DTO의 구조를 확인할 수 있습니다.

Controller가 실행되지 않았다면 HandlerMapping이나 ArgumentResolver, Bean Validation 등의 단계를 확인할 수 있습니다.

결국 Spring MVC의 동작 원리를 이해하면 API 개발 과정에서 발생하는 문제를 더 정확하게 분석하고 해결할 수 있습니다.

#### 한 줄 요약

**Spring MVC는 DispatcherServlet을 중심으로 HandlerMapping이 요청을 처리할 Handler를 찾고, HandlerAdapter가 ArgumentResolver를 이용해 Controller 매개변수를 준비한 뒤 메서드를 실행한다. 이 과정에서 HttpMessageConverter가 JSON 요청을 Java 객체로 역직렬화하며, Controller 실행 후에는 ReturnValueHandler와 HttpMessageConverter가 Java 객체를 JSON 응답으로 직렬화하여 클라이언트에 전달한다.**

---

### 공식 참고 문서

이번 내용은 Spring Framework의 공식 MVC 문서와 내부 클래스 Javadoc을 기준으로 정리했습니다.

| 참고 문서 | 주요 내용 |
|---|---|
| Spring MVC DispatcherServlet | DispatcherServlet의 요청 처리 구조 |
| Spring MVC Special Bean Types | HandlerMapping, HandlerAdapter, ExceptionResolver |
| Spring MVC @RequestBody | 요청 본문을 Java 객체로 변환하는 과정 |
| Spring MVC @ResponseBody | Controller 반환값을 응답 본문으로 처리 |
| Spring MVC Message Converters | HttpMessageConverter 구현 및 사용 |
| RequestResponseBodyMethodProcessor | @RequestBody와 @ResponseBody의 내부 처리 |
| HttpEntityMethodProcessor | ResponseEntity 등의 반환값 처리 |
| Spring MVC Validation | 요청 DTO 검증과 예외 처리 |
| Spring Boot Servlet Web Applications | Spring Boot의 MVC 자동 설정과 내장 서버 |

공식 문서:

[Spring MVC DispatcherServlet](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html?utm_source=chatgpt.com)

[Spring MVC 요청 처리 과정](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/sequence.html?utm_source=chatgpt.com)

[Spring MVC 주요 컴포넌트](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/special-bean-types.html?utm_source=chatgpt.com)

[Spring MVC @RequestBody](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html?utm_source=chatgpt.com)

[Spring MVC @ResponseBody](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responsebody.html?utm_source=chatgpt.com)

[Spring MVC HttpMessageConverter](https://docs.spring.io/spring-framework/reference/web/webmvc/message-converters.html?utm_source=chatgpt.com)

[Spring MVC Controller 반환 타입](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/return-types.html?utm_source=chatgpt.com)

[Spring Boot Servlet Web Applications](https://docs.spring.io/spring-boot/reference/web/servlet.html?utm_source=chatgpt.com)
