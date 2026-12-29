---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 8. GenericFilterBean, OncePerRequestFilter
date: '2026-12-29 00:00:03 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 8. GenericFilterBean, OncePerRequestFilter
[https://youtu.be/7v6lsEmpeRg?si=Mc9hYPqmRMrAGew-](https://youtu.be/7v6lsEmpeRg?si=Mc9hYPqmRMrAGew-)

# 스프링 시큐리티 내부 구조 - 8. GenericFilterBean, OncePerRequestFilter
{:toc}

---



### Spring Security 내부 구조 - GenericFilterBean과 OncePerRequestFilter의 차이 및 Forward와 Redirect 동작 원리

Spring Security는 Servlet Filter 기반으로 인증과 인가를 처리합니다.

HTTP 요청이 들어오면 `FilterChainProxy`가 요청에 적합한 `SecurityFilterChain`을 선택하고, 해당 체인에 포함된 보안 필터들이 순서대로 실행됩니다.

Spring Security에서 사용하는 여러 필터는 `GenericFilterBean` 또는 이를 상속한 `OncePerRequestFilter`를 기반으로 구현되어 있습니다.

개발자가 직접 JWT 인증 필터를 만들 때도 다음과 같은 코드를 자주 사용합니다.

```java
public class JwtAuthenticationFilter
        extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        // JWT 검증

        filterChain.doFilter(request, response);
    }
}
```

그런데 여기서 중요한 질문이 있습니다.

**왜 단순히 `Filter`나 `GenericFilterBean`을 구현하지 않고 `OncePerRequestFilter`를 사용하는 것일까요?**

일반적으로 다음과 같이 설명합니다.

> OncePerRequestFilter는 하나의 요청에서 한 번만 실행되는 필터입니다.

방향은 맞지만 정확한 동작을 이해하기에는 부족한 설명입니다.

예를 들어 클라이언트가 한 번 요청했는데 서버 내부에서 다른 URL로 Forward가 발생하면 어떻게 될까요?

반대로 서버에서 HTTP 302 응답을 반환하고 클라이언트가 Redirect를 따라가면 어떻게 될까요?

두 상황 모두 처음에는 하나의 URL에 접근했지만, 실제 HTTP 요청 처리 방식은 다릅니다.

이 차이를 이해해야 GenericFilterBean과 OncePerRequestFilter의 동작을 정확하게 설명할 수 있습니다.

이번에는 다음 순서로 살펴보겠습니다.

1. GenericFilterBean과 OncePerRequestFilter의 기본 구조
2. Forward와 Redirect의 차이
3. OncePerRequestFilter의 중복 실행 방지 원리
4. 두 필터를 이용한 실제 동작 재현
5. FilterChain과 DispatcherType이 실행 횟수에 미치는 영향
6. Spring Security에서 사용자 정의 필터를 구현할 때 고려해야 할 사항

---

### 개념

#### 1. GenericFilterBean이란?

`GenericFilterBean`은 Spring Framework에서 제공하는 Servlet Filter의 추상 기반 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.web.filter.GenericFilterBean
```

GenericFilterBean은 Servlet Filter를 Spring 환경에서 사용하기 위한 공통 기능을 제공합니다.

기본적인 상속 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["jakarta.servlet.Filter"]
    B["GenericFilterBean"]

    A --> B
```

GenericFilterBean을 상속하여 사용자 정의 필터를 작성한다면 다음과 같이 구현할 수 있습니다.

```java
public class CustomGenericFilter extends GenericFilterBean {

    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException {

        System.out.println("CustomGenericFilter");

        chain.doFilter(request, response);
    }
}
```

이 필터는 Servlet Container 또는 Spring Security의 필터 체인에서 호출될 때 `doFilter()`를 실행합니다.

GenericFilterBean 자체에는 현재 요청에서 동일한 필터가 이미 실행되었는지를 판단하여 중복 호출을 건너뛰는 기능이 없습니다.

따라서 다음과 같은 상황을 생각할 수 있습니다.

```text
HTTP 요청
    |
    v
CustomGenericFilter
    |
    v
Controller A
    |
    v
서버 내부 Forward
    |
    v
CustomGenericFilter
    |
    v
Controller B
```

이때 해당 필터가 REQUEST와 FORWARD 양쪽에 등록되어 있다면 두 번 호출될 수 있습니다.

```text
CustomGenericFilter
CustomGenericFilter
```

즉, **GenericFilterBean은 필터가 호출될 때마다 개발자가 작성한 doFilter() 로직을 실행합니다.**

다만 동일 요청에서 반드시 여러 번 실행된다는 뜻은 아닙니다.

실제 호출 횟수는 Servlet Filter의 등록 범위와 요청 전달 과정에 따라 결정됩니다.

---

#### 2. OncePerRequestFilter란?

`OncePerRequestFilter` 역시 Spring Framework에서 제공하는 추상 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.web.filter.OncePerRequestFilter
```

OncePerRequestFilter는 GenericFilterBean을 상속합니다.

```mermaid
flowchart TD
    A["jakarta.servlet.Filter"]
    B["GenericFilterBean"]
    C["OncePerRequestFilter"]

    A --> B
    B --> C
```

개발자가 OncePerRequestFilter를 사용하는 경우에는 일반적으로 `doFilter()`를 직접 구현하지 않습니다.

대신 다음 메서드를 구현합니다.

```java
@Override
protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {

    // 필터 내부 로직
}
```

예를 들어 다음과 같습니다.

```java
public class CustomOnceFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        System.out.println("CustomOnceFilter");

        filterChain.doFilter(request, response);
    }
}
```

GenericFilterBean과 비교하면 실제 필터링 로직을 구현하는 메서드가 다릅니다.

| 구분 | GenericFilterBean | OncePerRequestFilter |
|---|---|---|
| 기반 인터페이스 | Filter | Filter |
| 상속 관계 | Filter 구현 | GenericFilterBean 상속 |
| 주요 구현 메서드 | `doFilter()` | `doFilterInternal()` |
| HTTP 요청 타입 | ServletRequest | HttpServletRequest |
| 중복 실행 제어 | 기본 제공하지 않음 | 요청 Attribute 기반으로 제공 |
| Forward 처리 | 재호출 시 로직 재실행 | 동일한 필터 실행 범위에서는 재실행 방지 |
| Redirect 처리 | 새로운 요청마다 실행 | 새로운 요청마다 실행 |
| 주요 활용 | 일반적인 Servlet Filter | JWT 인증, 요청별 검증 등 |

여기서 가장 중요한 차이는 **OncePerRequestFilter가 내부적으로 이미 필터링한 요청인지 확인하는 기능을 제공한다는 점**입니다.

이 차이를 이해하기 위해서는 먼저 Forward와 Redirect를 구분해야 합니다.

---

### Forward와 Redirect의 차이

#### 1. Forward란?

Forward는 **서버 내부에서 현재 요청을 다른 리소스로 전달하는 방식**입니다.

예를 들어 클라이언트가 다음 요청을 보냈다고 가정하겠습니다.

```http
GET /test/filter/before HTTP/1.1
Host: localhost:8080
```

서버에는 두 개의 Controller가 존재합니다.

```text
Controller A

/test/filter/before
```

```text
Controller B

/test/filter/after
```

Controller A에서 다음과 같이 처리합니다.

```java
return "forward:/test/filter/after";
```

그러면 서버는 기존 요청을 내부적으로 다른 경로에 전달합니다.

전체 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant F as Servlet FilterChain
    participant A as Controller A
    participant B as Controller B

    C->>F: GET /test/filter/before

    F->>A: 요청 전달

    A->>B: 내부 Forward

    B-->>F: 처리 결과

    F-->>C: HTTP 200 응답
```

여기서 중요한 점은 **클라이언트가 두 번째 HTTP 요청을 보내지 않았다는 사실**입니다.

클라이언트 입장에서는 다음 요청을 한 번 보냈습니다.

```text
GET /test/filter/before
```

이후 서버 내부에서 다음 경로로 전달되었습니다.

```text
/test/filter/after
```

즉, 새로운 HTTP 요청을 만드는 것이 아니라 기존 요청을 서버 내부에서 전달하는 구조입니다.

Servlet 환경에서는 일반적으로 다음 API를 이용하여 Forward가 수행됩니다.

```java
RequestDispatcher.forward(
        ServletRequest request,
        ServletResponse response
);
```

Spring MVC의 `forward:` 접두어 역시 이러한 서버 내부 전달 구조를 활용합니다.

---

#### 2. Forward의 중요한 특징

Forward의 주요 특징은 다음과 같습니다.

| 항목 | Forward |
|---|---|
| 처리 위치 | 서버 내부 |
| 클라이언트의 추가 요청 | 필요 없음 |
| HTTP 요청 객체 | 기존 요청을 기반으로 전달 |
| Request Attribute | 유지 가능 |
| 브라우저 주소 | 일반적으로 변경되지 않음 |
| DispatcherType | FORWARD |
| 대표적인 사용 | 내부 리소스 전달 |

여기서 특히 중요한 것은 Request Attribute입니다.

예를 들어 첫 번째 처리 단계에서 다음 값을 저장했다고 가정하겠습니다.

```java
request.setAttribute(
        "requestId",
        "REQ-100"
);
```

이후 Forward된 요청에서 다음과 같이 조회할 수 있습니다.

```java
String requestId =
        (String) request.getAttribute("requestId");
```

일반적인 Forward에서는 기존 요청의 Attribute를 유지할 수 있습니다.

이 특징은 OncePerRequestFilter의 중복 실행 방지 원리와 직접적으로 연결됩니다.

---

#### 3. Redirect란?

Redirect는 **서버가 클라이언트에게 다른 URL로 다시 요청하도록 안내하는 방식**입니다.

예를 들어 다음 요청이 들어왔다고 가정하겠습니다.

```http
GET /test/filter/before HTTP/1.1
Host: localhost:8080
```

Controller A에서 다음과 같이 처리합니다.

```java
return "redirect:/test/filter/after";
```

그러면 서버는 일반적으로 HTTP 302 응답을 반환합니다.

```http
HTTP/1.1 302 Found
Location: /test/filter/after
```

이 응답을 받은 브라우저는 Location 헤더에 지정된 주소로 새로운 요청을 보낼 수 있습니다.

```http
GET /test/filter/after HTTP/1.1
Host: localhost:8080
```

전체 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant F as Servlet FilterChain
    participant A as Controller A
    participant B as Controller B

    C->>F: GET /test/filter/before

    F->>A: 요청 전달

    A-->>C: HTTP 302 + Location

    C->>F: GET /test/filter/after

    F->>B: 새로운 HTTP 요청 전달

    B-->>C: HTTP 200
```

Forward와 비교하면 가장 중요한 차이가 있습니다.

**Redirect에서는 두 번째 HTTP 요청이 새롭게 발생합니다.**

따라서 기존 요청에서 설정한 Request Attribute를 새로운 요청이 그대로 공유하지 않습니다.

---

#### 4. Redirect의 중요한 특징

| 항목 | Redirect |
|---|---|
| 처리 위치 | 서버와 클라이언트 |
| 클라이언트의 추가 요청 | Redirect를 따라가면 발생 |
| HTTP 요청 객체 | 새로운 요청 생성 |
| Request Attribute | 이전 요청의 Attribute를 직접 공유하지 않음 |
| 브라우저 주소 | 새 URL로 변경될 수 있음 |
| 대표적인 상태 코드 | 301, 302, 303, 307, 308 |
| 대표적인 사용 | 로그인 후 이동, URL 변경 |

여기서 하나 더 주의해야 합니다.

서버가 302 응답을 반환했다고 해서 모든 HTTP 클라이언트가 반드시 Redirect를 따라가는 것은 아닙니다.

브라우저는 일반적으로 Redirect를 처리하지만, HTTP 클라이언트의 설정에 따라 자동 이동이 비활성화되어 있을 수 있습니다.

따라서 Redirect로 인한 두 번째 필터 실행을 확인하려면 실제로 두 번째 요청이 발생했는지 확인해야 합니다.

---

### Forward와 Redirect의 핵심 비교

두 방식을 한 번에 비교하면 다음과 같습니다.

| 구분 | Forward | Redirect |
|---|---|---|
| 실행 주체 | 서버 | 클라이언트의 후속 요청 |
| HTTP 요청 횟수 | 일반적으로 1회 | 후속 이동 시 2회 |
| 요청 객체 | 기존 요청 기반 | 별도 요청 |
| Request Attribute 공유 | 가능 | 직접 공유하지 않음 |
| 브라우저 주소 변경 | 일반적으로 없음 | 가능 |
| HTTP 302 필요 여부 | 필요 없음 | 대표적으로 사용 |
| 필터 재진입 | FORWARD 매핑에 따라 가능 | 새로운 REQUEST로 진입 |
| OncePerRequestFilter의 동작 | 중첩 Forward에서는 중복 처리 방지 가능 | 각 요청에서 실행 |

이 차이를 이해하면 왜 OncePerRequestFilter가 Forward와 Redirect에서 다르게 동작하는지 설명할 수 있습니다.

---

### OncePerRequestFilter는 어떻게 중복 실행을 방지할까?

#### 1. 핵심은 Request Attribute

OncePerRequestFilter는 현재 요청에 특정 Attribute를 등록합니다.

예를 들어 다음과 같은 형태입니다.

```java
request.setAttribute(
        "customOnceFilter.FILTERED",
        Boolean.TRUE
);
```

이 값은 현재 요청에서 해당 필터가 이미 적용 중인지 확인하기 위한 표시입니다.

이후 동일 요청 처리 중 같은 필터로 다시 진입하면 해당 Attribute를 조회합니다.

```java
request.getAttribute(
        "customOnceFilter.FILTERED"
);
```

이미 실행 표시가 존재한다면 `doFilterInternal()`을 다시 실행하지 않고 후속 처리로 요청을 전달할 수 있습니다.

이를 그림으로 표현하면 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"] --> B["OncePerRequestFilter"]

    B --> C{"ALREADY_FILTERED 존재?"}

    C -->|No| D["요청 Attribute 등록"]

    D --> E["doFilterInternal 실행"]

    E --> F["filterChain.doFilter 호출"]

    F --> G["후속 처리 완료"]

    G --> H["요청 Attribute 정리"]

    C -->|Yes| I["doFilterInternal 생략"]

    I --> J["다음 Filter 실행"]
```

여기서 중요한 점이 있습니다.

**OncePerRequestFilter는 동일한 URL에 대한 요청을 한 번만 처리하는 것이 아닙니다.**

요청 Attribute를 기준으로 현재 요청 처리 과정에서 이미 해당 필터를 실행 중인지 판단합니다.

따라서 다른 URL로 Forward되더라도 동일한 요청 Attribute를 유지하는 중첩 처리라면 중복 실행을 방지할 수 있습니다.

---

#### 2. ALREADY_FILTERED_SUFFIX

OncePerRequestFilter에서는 다음 상수를 사용합니다.

```java
ALREADY_FILTERED_SUFFIX
```

값은 다음과 같습니다.

```java
".FILTERED"
```

필터는 이 접미사를 사용하여 현재 요청의 실행 표시 Attribute 이름을 구성합니다.

예를 들어 다음과 같은 필터가 있다고 가정하겠습니다.

```java
public class CustomOnceFilter extends OncePerRequestFilter {
}
```

해당 필터의 이름이나 클래스 이름을 기준으로 다음과 같은 Attribute가 구성될 수 있습니다.

```text
customOnceFilter.FILTERED
```

이 값은 현재 요청에 해당 필터가 적용 중임을 나타내기 위해 사용됩니다.

---

#### 3. getAlreadyFilteredAttributeName()

OncePerRequestFilter에는 다음 메서드가 존재합니다.

```java
getAlreadyFilteredAttributeName()
```

이 메서드는 중복 실행 여부를 판단할 때 사용할 Request Attribute의 이름을 결정합니다.

Spring Framework 6.1.x의 주요 동작을 단순화하면 다음과 같습니다.

```java
protected String getAlreadyFilteredAttributeName() {

    String name = getFilterName();

    if (name == null) {
        name = getClass().getName();
    }

    return name + ALREADY_FILTERED_SUFFIX;
}
```

이 코드는 필터의 이름을 우선 사용하고, 이름이 없으면 클래스 이름을 기준으로 Attribute 이름을 생성합니다.

따라서 OncePerRequestFilter는 필터별로 실행 여부를 판단할 수 있습니다.

다만 동일한 클래스로 여러 필터 인스턴스를 만들었는데 Attribute 이름이 겹친다면 예상하지 못한 중복 실행 생략이 발생할 가능성도 있습니다.

필터를 여러 위치에 등록하는 경우에는 이러한 이름 충돌 가능성도 고려해야 합니다.

---

#### 4. OncePerRequestFilter의 doFilter() 내부 구조

실제 핵심 로직을 단순화하면 다음과 같습니다.

```java
@Override
public final void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {

    HttpServletRequest httpRequest =
            (HttpServletRequest) request;

    HttpServletResponse httpResponse =
            (HttpServletResponse) response;

    String attributeName =
            getAlreadyFilteredAttributeName();

    boolean alreadyFiltered =
            httpRequest.getAttribute(attributeName) != null;

    if (alreadyFiltered) {

        filterChain.doFilter(request, response);

        return;
    }

    httpRequest.setAttribute(
            attributeName,
            Boolean.TRUE
    );

    try {

        doFilterInternal(
                httpRequest,
                httpResponse,
                filterChain
        );

    } finally {

        httpRequest.removeAttribute(attributeName);
    }
}
```

위 코드는 동작 원리를 이해하기 위한 의사 코드입니다.

실제 구현에는 다음과 같은 추가적인 조건이 포함됩니다.

- `shouldNotFilter()`
- `shouldNotFilterAsyncDispatch()`
- `shouldNotFilterErrorDispatch()`
- 중첩 ERROR Dispatch 처리
- HTTP 요청 및 응답 타입 확인

하지만 핵심적인 중복 실행 제어는 Request Attribute를 중심으로 이루어집니다.

여기서 특히 중요한 부분은 `finally`입니다.

```java
finally {

    httpRequest.removeAttribute(attributeName);
}
```

필터의 실행이 끝나면 현재 요청에 설정했던 표시를 제거합니다.

즉, OncePerRequestFilter가 한 번 실행되었다는 사실을 영구적으로 보관하는 것은 아닙니다.

**동일한 필터 실행 범위에서 중복으로 진입하는 것을 제어하는 구조**입니다.

---

### Forward에서 OncePerRequestFilter가 한 번 실행되는 이유

이제 Forward 상황을 조금 더 자세하게 살펴보겠습니다.

클라이언트가 다음 요청을 보냈습니다.

```http
GET /test/filter/before
```

서버에서는 GenericFilterBean과 OncePerRequestFilter를 모두 사용하고 있다고 가정하겠습니다.

또한 두 필터가 REQUEST와 FORWARD Dispatch에 적용되도록 등록되어 있습니다.

처리 흐름은 다음과 같습니다.

```text
REQUEST
   |
   v
GenericFilterBean
   |
   v
OncePerRequestFilter
   |
   +-- ALREADY_FILTERED 등록
   |
   v
Controller A
   |
   v
forward:/test/filter/after
   |
   v
FORWARD
   |
   v
GenericFilterBean
   |
   v
OncePerRequestFilter
   |
   +-- ALREADY_FILTERED 존재
   |
   +-- doFilterInternal 생략
   |
   v
Controller B
```

첫 번째 REQUEST에서 OncePerRequestFilter는 Request Attribute를 설정합니다.

이후 Controller A가 내부 Forward를 수행합니다.

Forward 과정에서 필터 체인이 다시 실행된다면 GenericFilterBean은 다시 `doFilter()`를 수행합니다.

그러나 OncePerRequestFilter는 기존 요청의 Attribute를 확인합니다.

이미 실행 표시가 존재하므로 두 번째 `doFilterInternal()` 실행을 생략합니다.

따라서 조건이 충족된 중첩 Forward에서는 다음과 같은 결과를 확인할 수 있습니다.

```text
CustomGenericFilter
CustomOnceFilter
CustomGenericFilter
```

GenericFilterBean의 내부 로직은 두 번 실행되었습니다.

반면 OncePerRequestFilter의 `doFilterInternal()`은 한 번 실행되었습니다.

**이 차이가 두 추상 클래스의 핵심적인 차이입니다.**

---

### Forward에서 반드시 두 번 필터를 통과하는 것은 아니다

여기서 실무적으로 중요한 조건이 하나 더 있습니다.

Servlet Filter는 `DispatcherType`에 따라 실행 여부가 결정될 수 있습니다.

대표적인 DispatcherType은 다음과 같습니다.

| DispatcherType | 의미 |
|---|---|
| REQUEST | 일반적인 HTTP 요청 |
| FORWARD | 서버 내부 Forward |
| INCLUDE | 다른 리소스 포함 |
| ASYNC | 비동기 요청 처리 |
| ERROR | 오류 처리 |

예를 들어 필터가 REQUEST에만 등록되어 있다고 가정하겠습니다.

```text
Filter 등록 범위

REQUEST
```

이 경우 일반 요청에서는 필터가 실행됩니다.

그러나 Forward된 요청에서는 같은 필터가 다시 호출되지 않을 수 있습니다.

```text
REQUEST
   |
   v
GenericFilterBean
   |
   v
OncePerRequestFilter
   |
   v
Controller A
   |
   v
FORWARD
   |
   v
Controller B
```

따라서 이 상황에서는 다음과 같은 결과가 발생할 수 있습니다.

```text
CustomGenericFilter
CustomOnceFilter
```

두 필터 모두 한 번 실행됩니다.

즉, 다음 설명은 정확하지 않습니다.

> GenericFilterBean은 Forward에서 무조건 두 번 실행된다.

실제로는 다음 조건을 확인해야 합니다.

**해당 필터가 FORWARD DispatcherType에도 등록되어 있는가?**

그리고 다음 조건도 중요합니다.

**Forward가 원래 필터의 실행 범위 안에서 중첩되어 발생했는가?**

일반적인 `RequestDispatcher.forward()`는 기존 요청 처리 중 수행되므로 OncePerRequestFilter의 실행 표시가 유지될 수 있습니다.

반면 필터의 실행 범위가 완전히 종료되어 Attribute가 제거된 이후 별도의 Dispatch가 발생한다면 결과가 달라질 수 있습니다.

따라서 실행 횟수는 Forward라는 단어 하나만으로 결정되지 않습니다.

---

### Redirect에서 OncePerRequestFilter가 두 번 실행되는 이유

이번에는 Redirect를 생각해 보겠습니다.

클라이언트가 다음 요청을 보냅니다.

```http
GET /test/filter/before
```

서버는 다음 응답을 반환합니다.

```http
HTTP/1.1 302 Found
Location: /test/filter/after
```

클라이언트는 새로운 HTTP 요청을 보냅니다.

```http
GET /test/filter/after
```

이 두 요청은 서로 다른 HTTP 요청입니다.

따라서 첫 번째 요청에서 설정한 OncePerRequestFilter의 Request Attribute가 두 번째 요청에 전달되지 않습니다.

전체 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant C as Client
    participant G as GenericFilterBean
    participant O as OncePerRequestFilter
    participant A as Controller A
    participant B as Controller B

    C->>G: 첫 번째 HTTP 요청

    G->>O: 필터 실행

    O->>O: ALREADY_FILTERED 등록

    O->>A: 요청 전달

    A-->>C: HTTP 302 Redirect

    Note over O: 첫 번째 요청 처리 종료 및 Attribute 정리

    C->>G: 두 번째 HTTP 요청

    G->>O: 필터 실행

    O->>O: 새로운 요청이므로 Attribute 없음

    O->>B: 요청 전달

    B-->>C: HTTP 200
```

따라서 Redirect를 따라가며 두 HTTP 요청이 발생했다면 다음과 같은 결과를 확인할 수 있습니다.

```text
CustomGenericFilter
CustomOnceFilter

CustomGenericFilter
CustomOnceFilter
```

GenericFilterBean이 두 번 실행됩니다.

OncePerRequestFilter 역시 두 번 실행됩니다.

왜냐하면 **OncePerRequestFilter는 서로 다른 HTTP 요청 사이의 중복 실행을 막는 기술이 아니기 때문입니다.**

다음 두 요청은 각각 독립적인 요청입니다.

```text
HTTP 요청 1

→ OncePerRequestFilter 실행
```

```text
HTTP 요청 2

→ OncePerRequestFilter 실행
```

여기서 두 번째 요청이 실제로 발생했다면 OncePerRequestFilter가 다시 실행되는 것은 정상적인 동작입니다.

---

### 예제

### GenericFilterBean과 OncePerRequestFilter의 동작 재현

이제 두 필터의 차이를 직접 확인할 수 있는 Spring Boot 애플리케이션을 작성하겠습니다.

다음과 같은 환경을 사용합니다.

| 항목 | 환경 |
|---|---|
| Java | 17 |
| Spring Boot | 3.2.x |
| Spring Security | 6.2.x |
| Servlet Container | Tomcat |
| 테스트 대상 | GenericFilterBean, OncePerRequestFilter |
| 테스트 방식 | Forward, Redirect |
| 확인 방법 | 요청별 로그 출력 |

여기서는 Spring Security의 `SecurityFilterChain`에 두 필터를 등록하겠습니다.

단순한 HTTP GET 요청을 이용하므로 실제 사용자 인증은 수행하지 않습니다.

#### 1. 프로젝트 구조

```text
src/main/java/com/example/demo
│
├── DemoApplication.java
│
├── config
│   └── SecurityConfig.java
│
├── filter
│   ├── CustomGenericFilter.java
│   └── CustomOnceFilter.java
│
└── controller
    └── FilterTestController.java
```

각 클래스의 역할은 다음과 같습니다.

| 클래스 | 역할 |
|---|---|
| SecurityConfig | 두 필터를 SecurityFilterChain에 등록 |
| CustomGenericFilter | 필터 호출 로그 기록 |
| CustomOnceFilter | 중복 실행 제어 확인 |
| FilterTestController | Forward와 Redirect 발생 |

---

### 1. GenericFilterBean 구현

먼저 GenericFilterBean을 상속한 필터를 작성합니다.

```java
package com.example.demo.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;

import jakarta.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.web.filter.GenericFilterBean;

import java.io.IOException;
import java.util.UUID;

public class CustomGenericFilter extends GenericFilterBean {

    private static final Logger log =
            LoggerFactory.getLogger(CustomGenericFilter.class);

    @Override
    public void doFilter(
            ServletRequest request,
            ServletResponse response,
            FilterChain chain
    ) throws IOException, ServletException {

        HttpServletRequest httpRequest =
                (HttpServletRequest) request;

        String requestId =
                (String) httpRequest.getAttribute(
                        "demo.requestId"
                );

        if (requestId == null) {

            requestId = UUID.randomUUID().toString();

            httpRequest.setAttribute(
                    "demo.requestId",
                    requestId
            );
        }

        log.info(
                "[GenericFilterBean] requestId={}, dispatcher={}, uri={}",
                requestId,
                httpRequest.getDispatcherType(),
                httpRequest.getRequestURI()
        );

        chain.doFilter(request, response);
    }
}
```

이 코드에서는 다음 세 가지 정보를 출력합니다.

```text
requestId

dispatcherType

requestURI
```

`requestId`는 현재 HTTP 요청을 구분하기 위해 사용합니다.

Forward에서는 기존 요청의 Attribute를 공유할 수 있으므로 동일한 requestId를 확인할 수 있습니다.

반면 Redirect에서는 새로운 HTTP 요청이 생성되므로 다른 requestId가 생성됩니다.

이 차이를 이용하면 두 요청 방식이 실제로 어떻게 동작하는지 더욱 정확하게 검증할 수 있습니다.

---

### 2. OncePerRequestFilter 구현

이번에는 OncePerRequestFilter를 상속한 필터를 작성합니다.

```java
package com.example.demo.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

public class CustomOnceFilter extends OncePerRequestFilter {

    private static final Logger log =
            LoggerFactory.getLogger(CustomOnceFilter.class);

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String requestId =
                (String) request.getAttribute(
                        "demo.requestId"
                );

        log.info(
                "[OncePerRequestFilter] requestId={}, dispatcher={}, uri={}",
                requestId,
                request.getDispatcherType(),
                request.getRequestURI()
        );

        filterChain.doFilter(request, response);
    }
}
```

이 코드도 GenericFilterBean과 동일한 정보를 출력합니다.

하지만 중요한 차이가 있습니다.

GenericFilterBean에서는 다음 메서드를 구현했습니다.

```java
doFilter()
```

OncePerRequestFilter에서는 다음 메서드를 구현했습니다.

```java
doFilterInternal()
```

이후 Forward와 Redirect를 발생시켜 두 메서드가 몇 번 실행되는지 비교하겠습니다.

---

### 3. SecurityFilterChain 등록

두 필터를 Spring Security에 등록하겠습니다.

```java
package com.example.demo.config;

import com.example.demo.filter.CustomGenericFilter;
import com.example.demo.filter.CustomOnceFilter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;

import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.logout.LogoutFilter;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
                .authorizeHttpRequests(auth -> auth
                        .anyRequest().permitAll()
                )

                .logout(Customizer.withDefaults())

                .addFilterBefore(
                        new CustomGenericFilter(),
                        LogoutFilter.class
                )

                .addFilterAfter(
                        new CustomOnceFilter(),
                        LogoutFilter.class
                );

        return http.build();
    }
}
```

이 설정에서는 두 필터를 LogoutFilter의 앞뒤에 등록했습니다.

```text
SecurityFilterChain
       |
       v
CustomGenericFilter
       |
       v
LogoutFilter
       |
       v
CustomOnceFilter
       |
       v
후속 Security Filter
```

두 필터가 반드시 LogoutFilter를 기준으로 등록되어야 하는 것은 아닙니다.

여기서는 두 필터를 같은 SecurityFilterChain에 등록하고 실행 결과를 비교하기 위해 해당 위치를 사용했습니다.

실제 운영 환경에서는 각 필터의 역할에 맞는 위치를 선택해야 합니다.

또한 `new`를 이용하여 필터 객체를 직접 생성했기 때문에 Spring Boot의 Servlet Filter 자동 등록과 중복되는 상황을 피할 수 있습니다.

---

### 4. DispatcherType 설정

Forward에서 필터가 다시 호출되는지 확인하려면 Servlet Container가 `FORWARD` Dispatch에도 Spring Security 필터를 적용하도록 구성되어 있어야 합니다.

Spring Boot 3.2.x에서는 `spring.security.filter.dispatcher-types`의 기본 설정에 REQUEST와 FORWARD 등이 포함됩니다.

다만 실행 환경이나 프로젝트의 설정이 변경되어 있을 수 있으므로 다음과 같이 명시적으로 설정할 수 있습니다.

#### application.yml

```yaml
spring:
  security:
    filter:
      dispatcher-types:
        - request
        - forward
        - include
        - async
        - error

logging:
  level:
    com.example.demo.filter: INFO
```

이 설정은 Spring Security 필터 진입점이 어떤 DispatcherType에 적용되는지 결정합니다.

여기서 중요한 것은 다음 값입니다.

```yaml
- forward
```

이 값이 포함되어 있어야 서버 내부 Forward에서 Spring Security 필터 체인이 다시 호출될 수 있습니다.

만약 필터가 REQUEST에만 등록되어 있다면 Forward에서 GenericFilterBean과 OncePerRequestFilter가 모두 다시 호출되지 않을 수 있습니다.

따라서 예상한 실행 횟수가 나오지 않는다면 필터 내부 코드를 수정하기 전에 DispatcherType 설정을 먼저 확인해야 합니다.

이 설정은 실험 결과를 명확하게 확인하기 위한 것입니다. 실제 서비스에서는 보안 정책에 맞춰 어떤 Dispatch에 보안 필터를 적용할지 결정해야 합니다.

---

### 5. Forward와 Redirect Controller 구현

이제 Forward와 Redirect를 발생시키는 Controller를 작성하겠습니다.

```java
package com.example.demo.controller;

import org.springframework.stereotype.Controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

@Controller
public class FilterTestController {

    /**
     * Forward 테스트
     */
    @GetMapping("/test/filter/forward")
    public String forward() {

        return "forward:/test/filter/after";
    }

    /**
     * Redirect 테스트
     */
    @GetMapping("/test/filter/redirect")
    public String redirect() {

        return "redirect:/test/filter/after";
    }

    /**
     * 최종 요청 처리
     */
    @ResponseBody
    @GetMapping("/test/filter/after")
    public String after() {

        return "Filter Test Completed";
    }
}
```

이 Controller에는 세 개의 엔드포인트가 존재합니다.

| 엔드포인트 | 역할 |
|---|---|
| `/test/filter/forward` | 내부 Forward |
| `/test/filter/redirect` | HTTP Redirect |
| `/test/filter/after` | 최종 응답 생성 |

Forward와 Redirect의 차이는 반환 문자열에서 확인할 수 있습니다.

Forward는 다음과 같습니다.

```java
return "forward:/test/filter/after";
```

Redirect는 다음과 같습니다.

```java
return "redirect:/test/filter/after";
```

두 코드는 형태가 비슷하지만 실제 HTTP 요청 처리 과정은 다릅니다.

---

### Forward 테스트

#### 1. HTTP 요청

먼저 Forward 요청을 보내겠습니다.

```bash
curl -i http://localhost:8080/test/filter/forward
```

이 명령어는 `/test/filter/forward`에 GET 요청을 보내고 응답 헤더와 본문을 출력합니다.

Controller에서는 다음 코드가 실행됩니다.

```java
return "forward:/test/filter/after";
```

따라서 서버 내부에서 `/test/filter/after`로 요청이 전달됩니다.

정상적으로 처리되면 다음과 같은 응답을 받을 수 있습니다.

```http
HTTP/1.1 200 OK
Content-Type: text/plain;charset=UTF-8

Filter Test Completed
```

클라이언트는 한 번만 HTTP 요청을 보냈습니다.

그러나 서버 내부에서는 REQUEST와 FORWARD라는 두 처리 단계가 발생했습니다.

---

#### 2. 예상 로그

두 필터가 REQUEST와 FORWARD에 적용되고 Forward가 원래 필터 호출 안에서 중첩되어 수행되는 환경이라면 다음과 같은 로그가 출력될 수 있습니다.

```text
[GenericFilterBean]
requestId=abc123
dispatcher=REQUEST
uri=/test/filter/forward

[OncePerRequestFilter]
requestId=abc123
dispatcher=REQUEST
uri=/test/filter/forward

[GenericFilterBean]
requestId=abc123
dispatcher=FORWARD
uri=/test/filter/after
```

여기서 중요한 결과가 있습니다.

GenericFilterBean의 로그는 두 번 출력됩니다.

```text
[GenericFilterBean] REQUEST

[GenericFilterBean] FORWARD
```

반면 OncePerRequestFilter의 로그는 한 번만 출력됩니다.

```text
[OncePerRequestFilter] REQUEST
```

그 이유는 OncePerRequestFilter가 첫 번째 REQUEST에서 설정한 실행 표시 Attribute를 Forward된 요청에서도 확인할 수 있기 때문입니다.

또 하나 확인할 수 있는 부분은 requestId입니다.

```text
requestId=abc123
```

REQUEST와 FORWARD에서 같은 값이 유지됩니다.

이는 Forward가 서버 내부에서 기존 요청의 Attribute를 공유하면서 이루어졌다는 사실을 보여줍니다.

---

#### 3. Forward에서의 실행 횟수

| 필터 | 실행 횟수 |
|---|---:|
| CustomGenericFilter | 2회 |
| CustomOnceFilter | 1회 |

이 결과는 다음 조건을 전제로 합니다.

- 필터가 REQUEST와 FORWARD에 등록되어 있음
- Forward가 원래 요청의 필터 실행 범위에서 중첩되어 발생함
- OncePerRequestFilter의 실행 표시 Attribute가 유지됨
- 필터가 별도 인스턴스나 다른 이름으로 중복 등록되지 않음

이 조건을 충족한다면 GenericFilterBean과 OncePerRequestFilter의 동작 차이를 확인할 수 있습니다.

---

### Redirect 테스트

#### 1. HTTP 요청

이번에는 Redirect 요청을 보내겠습니다.

```bash
curl -i http://localhost:8080/test/filter/redirect
```

Controller에서는 다음 코드가 실행됩니다.

```java
return "redirect:/test/filter/after";
```

서버는 Redirect 응답을 반환합니다.

```http
HTTP/1.1 302 Found
Location: http://localhost:8080/test/filter/after
```

여기서 중요한 점이 있습니다.

**curl은 기본적으로 Redirect를 자동으로 따라가지 않습니다.**

따라서 위 명령어만 실행했다면 첫 번째 HTTP 요청만 처리되었을 수 있습니다.

이 경우 두 필터의 로그도 각각 한 번만 출력될 수 있습니다.

Redirect된 경로까지 자동으로 요청하려면 다음과 같이 실행합니다.

```bash
curl -i -L \
  http://localhost:8080/test/filter/redirect
```

`-L` 옵션은 Redirect 응답의 Location을 따라가도록 설정합니다.

따라서 다음과 같은 과정이 진행됩니다.

```text
GET /test/filter/redirect
          |
          v
HTTP 302 Found
          |
          v
GET /test/filter/after
          |
          v
HTTP 200 OK
```

---

#### 2. 예상 로그

Redirect를 따라가면 두 번의 HTTP 요청이 발생합니다.

따라서 다음과 같은 로그를 확인할 수 있습니다.

```text
[GenericFilterBean]
requestId=abc123
dispatcher=REQUEST
uri=/test/filter/redirect

[OncePerRequestFilter]
requestId=abc123
dispatcher=REQUEST
uri=/test/filter/redirect

[GenericFilterBean]
requestId=def456
dispatcher=REQUEST
uri=/test/filter/after

[OncePerRequestFilter]
requestId=def456
dispatcher=REQUEST
uri=/test/filter/after
```

이 결과에서는 두 필터 모두 두 번 실행됩니다.

GenericFilterBean은 다음과 같습니다.

```text
[GenericFilterBean] REQUEST

[GenericFilterBean] REQUEST
```

OncePerRequestFilter 역시 다음과 같습니다.

```text
[OncePerRequestFilter] REQUEST

[OncePerRequestFilter] REQUEST
```

여기서 requestId를 비교해 보겠습니다.

```text
첫 번째 요청

requestId=abc123
```

```text
두 번째 요청

requestId=def456
```

서로 다른 요청이기 때문에 requestId도 다릅니다.

이는 Redirect에서 새로운 HTTP 요청이 발생한다는 사실을 확인할 수 있는 중요한 근거입니다.

---

#### 3. Redirect에서의 실행 횟수

| 필터 | 실행 횟수 |
|---|---:|
| CustomGenericFilter | 2회 |
| CustomOnceFilter | 2회 |

여기서 중요한 점은 OncePerRequestFilter가 정상적으로 동작했다는 사실입니다.

한 번만 실행되어야 하는 필터가 두 번 실행되었으므로 오류가 발생한 것처럼 생각할 수 있습니다.

하지만 그렇지 않습니다.

두 요청은 서로 다른 HTTP 요청입니다.

따라서 OncePerRequestFilter는 각각의 요청에서 정상적으로 실행됩니다.

---

### 테스트 결과 비교

Forward와 Redirect의 결과를 비교하면 다음과 같습니다.

| 항목 | Forward | Redirect |
|---|---|---|
| 클라이언트 HTTP 요청 | 1회 | 2회 |
| 서버 내부 전달 | O | X |
| 새로운 HTTP 요청 생성 | X | O |
| Request Attribute 공유 | 가능 | X |
| 첫 번째 DispatcherType | REQUEST | REQUEST |
| 두 번째 DispatcherType | FORWARD | REQUEST |
| GenericFilterBean 실행 | 2회 | 2회 |
| OncePerRequestFilter 실행 | 1회 | 2회 |

이 표는 **REQUEST와 FORWARD에 필터가 등록된 일반적인 중첩 Forward 환경, 그리고 Redirect를 따라가는 클라이언트**를 전제로 합니다.

만약 DispatcherType 설정이 다르다면 결과도 달라집니다.

예를 들어 REQUEST에만 등록된 필터는 Forward에서 다시 호출되지 않을 수 있습니다.

따라서 다음과 같이 정리할 수 있습니다.

**Forward는 동일한 요청의 내부 전달이므로 OncePerRequestFilter의 중복 실행 제어가 적용될 수 있습니다.**

**Redirect는 새로운 HTTP 요청이므로 OncePerRequestFilter가 다시 실행됩니다.**

---

### GenericFilterBean과 OncePerRequestFilter의 실행 원리 비교

이제 내부 동작 관점에서 두 클래스를 비교해 보겠습니다.

#### GenericFilterBean

GenericFilterBean 기반 필터는 호출될 때마다 개발자가 구현한 `doFilter()`를 실행합니다.

```mermaid
flowchart TD
    A["Filter 호출"] --> B["doFilter 실행"]

    B --> C["사용자 정의 로직"]

    C --> D["filterChain.doFilter"]

    D --> E["다음 처리"]
```

별도의 실행 표시 Attribute를 관리하지 않습니다.

따라서 동일 요청에서 필터가 다시 호출되면 구현한 로직이 다시 실행될 수 있습니다.

---

#### OncePerRequestFilter

OncePerRequestFilter는 내부적으로 요청의 실행 표시 Attribute를 확인합니다.

```mermaid
flowchart TD
    A["Filter 호출"] --> B["Already Filtered 확인"]

    B --> C{"실행 표시 존재?"}

    C -->|Yes| D["doFilterInternal 생략"]

    D --> E["다음 Filter 실행"]

    C -->|No| F["실행 표시 등록"]

    F --> G["doFilterInternal 실행"]

    G --> H["후속 처리"]

    H --> I["실행 표시 정리"]
```

이러한 구조는 중첩된 요청 전달 과정에서 동일한 필터 로직이 불필요하게 반복 실행되는 것을 줄이는 데 도움이 됩니다.

---

### 실무에서의 활용

#### 1. JWT 인증 필터에서 중복 토큰 검증을 방지한다

JWT 인증 필터는 요청 헤더에서 Access Token을 추출하고 검증합니다.

예를 들어 다음과 같습니다.

```http
GET /api/users/me HTTP/1.1
Authorization: Bearer <ACCESS_TOKEN>
```

이때 인증 필터가 다음 작업을 수행한다고 가정하겠습니다.

```text
JWT 추출
   |
   v
서명 검증
   |
   v
만료 검증
   |
   v
Authentication 생성
   |
   v
SecurityContext 등록
```

동일한 요청에서 내부 Forward가 발생하고 인증 필터가 다시 호출된다면 불필요한 토큰 검증이 발생할 수 있습니다.

OncePerRequestFilter를 활용하면 중첩된 요청 처리에서 동일한 인증 필터 로직의 반복 실행을 줄일 수 있습니다.

다만 서로 다른 HTTP 요청에서는 정상적으로 토큰을 다시 검증해야 합니다.

따라서 OncePerRequestFilter를 사용한다고 해서 다음 요청의 JWT 검증을 생략하는 것은 아닙니다.

---

#### 2. Redirect 이후에는 JWT 인증이 다시 수행될 수 있다

JWT 인증이 필요한 API에서 Redirect가 발생했다고 가정하겠습니다.

```text
GET /api/start
      |
      v
HTTP 302
      |
      v
GET /api/target
```

이 경우 `/api/target`은 새로운 HTTP 요청입니다.

따라서 해당 요청에도 인증 정책이 적용됩니다.

클라이언트가 두 번째 요청에 Authorization 헤더를 다시 전달하는지도 확인해야 합니다.

HTTP 클라이언트는 Redirect 정책과 목적지 Origin에 따라 인증 헤더를 유지하거나 제거할 수 있습니다.

특히 외부 도메인으로 Redirect되는 상황에서 민감한 Authorization 헤더가 의도하지 않게 전달되지 않도록 주의해야 합니다.

---

#### 3. Forward를 통한 인가 우회 가능성을 확인한다

Forward는 서버 내부에서 기존 요청을 다른 경로로 전달하는 기능입니다.

그런데 Spring Security가 FORWARD DispatcherType에 적용되지 않도록 구성되어 있다면 문제가 발생할 수 있습니다.

예를 들어 다음과 같은 경로가 있다고 가정하겠습니다.

```text
/public/start

/admin/secret
```

공개 경로에서 관리자 경로로 내부 Forward가 발생하는 구조입니다.

이때 보안 필터가 FORWARD Dispatch를 처리하지 않는다면 전달된 경로에 대한 보안 정책이 예상과 다르게 적용될 위험이 있습니다.

따라서 다음 항목을 확인해야 합니다.

- Spring Security 필터 진입점에 FORWARD가 포함되어 있는가?
- Forward된 경로에서 인가 정책이 올바르게 평가되는가?
- 사용자 정의 인증 필터가 Forward를 생략하더라도 SecurityContext가 적절하게 유지되는가?
- 공개 경로를 통해 보호된 리소스에 우회 접근할 수 없는가?

**Forward에서 중복 인증을 줄이는 것과 Forward된 경로의 접근 권한을 검증하는 것은 서로 다른 문제입니다.**

---

#### 4. GenericFilterBean이 두 번 실행된다고 무조건 오류는 아니다

로그를 확인했더니 GenericFilterBean이 두 번 실행되었습니다.

```text
CustomGenericFilter
CustomGenericFilter
```

이 상황만으로 필터가 잘못 구현되었다고 단정할 수 없습니다.

다음 사항을 확인해야 합니다.

| 확인 항목 | 의미 |
|---|---|
| 요청 URI | 실제로 같은 경로를 처리하는가? |
| DispatcherType | REQUEST와 FORWARD인가? |
| Request Attribute | 동일 요청을 공유하는가? |
| Filter 등록 방식 | 중복 등록되었는가? |
| SecurityFilterChain | 동일 체인을 다시 통과했는가? |

예를 들어 REQUEST와 FORWARD에서 각각 한 번 실행된 것이라면 의도된 동작일 수 있습니다.

반면 Servlet Container와 Spring Security에 중복 등록되었다면 설정 오류일 수 있습니다.

따라서 실행 횟수뿐 아니라 **어떤 이유로 다시 호출되었는지** 확인하는 것이 중요합니다.

---

#### 5. OncePerRequestFilter가 두 번 실행된다고 무조건 오류는 아니다

OncePerRequestFilter 역시 마찬가지입니다.

다음 로그가 출력되었습니다.

```text
CustomOnceFilter
CustomOnceFilter
```

이 상황에서는 먼저 두 로그가 서로 다른 HTTP 요청에서 발생했는지 확인해야 합니다.

Redirect를 따라간 두 요청이라면 정상적인 동작입니다.

반면 하나의 REQUEST 처리에서 동일한 필터가 두 번 실행되었다면 다음 사항을 확인할 수 있습니다.

```text
필터 인스턴스가 중복 등록되었는가?

서로 다른 Filter Name을 사용하는가?

Request Attribute 이름이 변경되었는가?

별도의 Dispatch가 발생했는가?

기존 필터 호출이 종료된 이후 재진입했는가?
```

이러한 조건에 따라 OncePerRequestFilter의 중복 실행 제어가 기대와 다르게 보일 수 있습니다.

---

#### 6. Spring Security의 필터와 Servlet Filter 등록을 구분한다

Spring Boot에서 다음과 같이 Filter를 Bean으로 등록했다고 가정하겠습니다.

```java
@Component
public class CustomOnceFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        filterChain.doFilter(request, response);
    }
}
```

그리고 SecurityConfig에서 같은 필터를 등록합니다.

```java
http.addFilterBefore(
        customOnceFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

이 경우 Servlet Container의 자동 등록과 Spring Security 내부 등록이 중복될 수 있습니다.

필터가 두 번 호출되더라도 OncePerRequestFilter의 중복 실행 제어가 일부 호출을 생략할 수 있습니다.

그러나 이것이 올바른 필터 등록이라는 의미는 아닙니다.

중복 등록 자체를 방지하는 것이 중요합니다.

필터를 Spring Bean으로 관리하면서 SecurityFilterChain에서만 사용하려면 다음과 같이 Servlet Container 등록을 비활성화할 수 있습니다.

```java
@Bean
public FilterRegistrationBean<CustomOnceFilter> filterRegistration(
        CustomOnceFilter filter
) {

    FilterRegistrationBean<CustomOnceFilter> registration =
            new FilterRegistrationBean<>();

    registration.setFilter(filter);

    registration.setEnabled(false);

    return registration;
}
```

이렇게 하면 일반 Servlet Filter 자동 등록을 방지하고 Spring Security의 필터 체인에서 관리할 수 있습니다.

---

#### 7. OncePerRequestFilter는 비즈니스 멱등성을 보장하지 않는다

OncePerRequestFilter라는 이름 때문에 요청 중복 자체를 방지하는 기술로 오해할 수 있습니다.

하지만 다음 상황을 생각해 보겠습니다.

```text
클라이언트

POST /api/payments
```

결제 요청 이후 네트워크 문제가 발생하여 클라이언트가 같은 요청을 다시 보냅니다.

```text
첫 번째 HTTP 요청

POST /api/payments
```

```text
두 번째 HTTP 요청

POST /api/payments
```

두 요청은 서로 다른 HTTP 요청입니다.

따라서 OncePerRequestFilter는 두 요청 모두에서 실행될 수 있습니다.

즉, 다음과 같은 문제를 해결하지 않습니다.

```text
중복 결제

중복 주문

중복 쿠폰 발급

중복 메시지 처리
```

이러한 문제는 별도의 멱등성 제어가 필요합니다.

예를 들어 다음과 같은 방법을 사용할 수 있습니다.

| 방법 | 목적 |
|---|---|
| Idempotency Key | 동일한 비즈니스 요청 식별 |
| DB Unique Constraint | 중복 데이터 생성 제한 |
| 상태 전이 검증 | 중복 상태 변경 방지 |
| 분산 락 | 특정 작업의 동시 실행 제어 |
| 중복 메시지 처리 기록 | 메시지 재전달 대응 |

**필터의 중복 실행 방지와 비즈니스 요청의 중복 처리는 전혀 다른 문제입니다.**

---

#### 8. Async Dispatch에서는 실행 정책이 달라질 수 있다

OncePerRequestFilter에는 다음 메서드가 존재합니다.

```java
protected boolean shouldNotFilterAsyncDispatch() {

    return true;
}
```

기본적으로 후속 Async Dispatch에 대해 필터링을 생략하도록 구성됩니다.

하지만 필요하다면 다음과 같이 변경할 수 있습니다.

```java
@Override
protected boolean shouldNotFilterAsyncDispatch() {

    return false;
}
```

이 경우 Async Dispatch에서도 필터링 로직이 실행될 수 있습니다.

다만 필터의 Servlet 등록 범위에 ASYNC가 포함되어 있어야 실제 호출될 수 있습니다.

예를 들어 비동기 처리에 인증 컨텍스트나 추적 정보를 다시 설정해야 하는 경우에는 이러한 기능을 고려할 수 있습니다.

하지만 별도의 비동기 스레드에서 Authentication을 사용하는 문제를 OncePerRequestFilter 하나로 해결할 수 있는 것은 아닙니다.

SecurityContext의 스레드 간 전달 문제는 별도의 정책이 필요합니다.

---

#### 9. Error Dispatch도 구분해야 한다

Spring MVC에서 처리 중 오류가 발생하면 Servlet Container가 ERROR Dispatch를 수행할 수 있습니다.

OncePerRequestFilter는 다음 메서드를 제공합니다.

```java
protected boolean shouldNotFilterErrorDispatch() {

    return true;
}
```

기본적으로 Error Dispatch에 대한 필터링을 생략합니다.

필요하다면 다음과 같이 변경할 수 있습니다.

```java
@Override
protected boolean shouldNotFilterErrorDispatch() {

    return false;
}
```

하지만 오류 응답 과정에서 인증 필터를 다시 실행하는 것이 적절한지는 신중하게 판단해야 합니다.

예를 들어 JWT 인증 실패로 오류 응답을 생성했는데 ERROR Dispatch에서 같은 JWT를 다시 검증하면 불필요한 예외나 처리 충돌이 발생할 수 있습니다.

따라서 Error Dispatch의 목적에 따라 실행 여부를 결정해야 합니다.

---

#### 10. 필터의 실제 실행 횟수는 로그에 DispatcherType을 함께 출력한다

단순히 다음과 같이 로그를 작성하면 원인을 분석하기 어렵습니다.

```java
log.info("CustomFilter");
```

대신 다음 정보를 함께 출력하는 것이 좋습니다.

```java
log.info(
        "requestId={}, method={}, uri={}, dispatcher={}",
        requestId,
        request.getMethod(),
        request.getRequestURI(),
        request.getDispatcherType()
);
```

이렇게 하면 다음 사항을 확인할 수 있습니다.

```text
첫 번째 요청인가?

Forward된 요청인가?

Redirect로 생성된 새로운 요청인가?

Async Dispatch인가?

Error Dispatch인가?
```

특히 Request Attribute 기반 requestId를 사용하면 Forward와 Redirect의 차이를 더욱 쉽게 확인할 수 있습니다.

다만 실제 운영 환경에서 분산 추적을 구현한다면 Request Attribute뿐 아니라 추적 ID의 전파 범위와 HTTP 헤더를 통한 전달 정책도 함께 고려해야 합니다.

---

#### 11. Forward와 Redirect는 성능 특성도 다르다

Forward와 Redirect는 요청 전달 방식이 다르기 때문에 성능 특성도 다릅니다.

Forward는 서버 내부에서 처리됩니다.

```text
Client
   |
   v
Server
   |
   +-- Controller A
   |
   +-- Controller B
```

반면 Redirect는 클라이언트가 추가 HTTP 요청을 보낼 수 있습니다.

```text
Client
   |
   v
Server
   |
   v
HTTP 302
   |
   v
Client
   |
   v
Server
   |
   v
HTTP 200
```

따라서 Redirect에서는 네트워크 왕복과 추가 요청 처리가 발생할 수 있습니다.

다만 두 방식의 선택을 단순한 성능 문제로만 판단해서는 안 됩니다.

Forward와 Redirect는 목적도 다릅니다.

예를 들어 POST 요청 이후 새 URL로 이동하여 새로고침 시 중복 제출을 방지하고자 한다면 Redirect를 이용한 PRG(Post/Redirect/Get) 패턴을 고려할 수 있습니다.

반대로 서버 내부에서 다른 리소스로 처리를 위임하려는 경우에는 Forward가 적합할 수 있습니다.

---

#### 12. 필터 실행 횟수에 의존하는 비즈니스 로직을 작성하지 않는다

다음과 같은 코드를 생각해 보겠습니다.

```java
@Override
protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {

    paymentService.processPayment();

    filterChain.doFilter(request, response);
}
```

이처럼 필터의 실행 횟수에 따라 중요한 비즈니스 로직이 수행되는 구조는 신중하게 설계해야 합니다.

필터는 REQUEST, FORWARD, ERROR, ASYNC 등의 처리 과정에서 실행될 수 있기 때문입니다.

또한 클라이언트는 동일한 API를 여러 번 호출할 수 있습니다.

따라서 결제, 주문, 쿠폰 발급과 같은 중요한 상태 변경 작업은 명확한 비즈니스 계층에서 수행하고, 중복 실행 방지 정책도 별도로 구성하는 것이 적절합니다.

인증 필터는 인증 처리라는 자신의 책임에 집중하도록 설계하는 편이 좋습니다.

---

### 구조

### Forward와 Redirect에서의 전체 필터 실행 흐름

지금까지 살펴본 내용을 하나의 구조로 정리하겠습니다.

```mermaid
flowchart TD
    A["클라이언트 요청"]

    A --> B{"요청 처리 방식"}

    B -->|Forward| C["첫 번째 REQUEST"]

    C --> D["GenericFilterBean 실행"]

    D --> E["OncePerRequestFilter 실행"]

    E --> F["서버 내부 Forward"]

    F --> G["FORWARD Dispatch"]

    G --> H["GenericFilterBean 재실행"]

    H --> I["OncePerRequestFilter 중복 처리 생략"]

    B -->|Redirect| J["첫 번째 REQUEST"]

    J --> K["두 필터 실행"]

    K --> L["HTTP 302 반환"]

    L --> M["클라이언트가 새로운 요청"]

    M --> N["두 번째 REQUEST"]

    N --> O["GenericFilterBean 실행"]

    O --> P["OncePerRequestFilter 실행"]
```

이 구조에서 Forward는 기존 요청을 내부적으로 전달합니다.

반면 Redirect는 새로운 HTTP 요청을 발생시킵니다.

따라서 두 방식은 OncePerRequestFilter의 관점에서 다르게 처리됩니다.

단, Forward 경로는 관련 필터가 FORWARD Dispatch에도 등록되어 있는 환경을 전제로 합니다.

---

### 정리

Spring Security의 여러 보안 필터는 Servlet Filter를 기반으로 구현되어 있습니다.

Spring Framework는 이러한 필터를 구현하기 위해 `GenericFilterBean`과 `OncePerRequestFilter`라는 추상 클래스를 제공합니다.

GenericFilterBean은 Spring 환경에서 Servlet Filter를 구현하기 위한 공통 기능을 제공합니다.

반면 OncePerRequestFilter는 GenericFilterBean을 상속하고, Request Attribute를 이용하여 동일 요청 처리 중 중복 필터링을 제어합니다.

두 클래스를 비교하면 다음과 같습니다.

| 항목 | GenericFilterBean | OncePerRequestFilter |
|---|---|---|
| 주요 역할 | 일반적인 Filter 구현 기반 | 중복 필터링 제어 |
| 구현 메서드 | doFilter | doFilterInternal |
| 중복 실행 제어 | 제공하지 않음 | Request Attribute 기반 |
| 중첩 Forward | 재호출 시 로직 실행 | 기존 실행 표시가 있으면 생략 |
| 새로운 Redirect 요청 | 실행 | 실행 |
| DispatcherType 영향 | 받음 | 받음 |
| 대표적인 활용 | 일반 Filter | JWT 인증 Filter |

이번 주제에서 중요한 것은 **Forward와 Redirect의 차이를 정확하게 이해하는 것**입니다.

Forward는 서버 내부에서 기존 요청을 전달합니다.

```text
Client
   |
   v
REQUEST
   |
   v
Controller A
   |
   v
FORWARD
   |
   v
Controller B
```

이 과정에서는 기존 Request Attribute가 유지될 수 있습니다.

따라서 OncePerRequestFilter가 이미 실행 중인 요청임을 확인하고 중복 필터링을 생략할 수 있습니다.

반면 Redirect는 클라이언트가 새로운 HTTP 요청을 보냅니다.

```text
Client
   |
   v
REQUEST 1
   |
   v
HTTP 302
   |
   v
Client
   |
   v
REQUEST 2
```

이때 두 요청은 서로 다릅니다.

따라서 OncePerRequestFilter는 각 요청에서 실행됩니다.

이러한 차이는 다음과 같은 결과로 나타납니다.

| 상황 | GenericFilterBean | OncePerRequestFilter |
|---|---:|---:|
| 일반 REQUEST | 1회 | 1회 |
| 중첩 Forward | 2회 | 1회 |
| Redirect 후속 요청 포함 | 2회 | 2회 |

단, 중첩 Forward 결과는 REQUEST와 FORWARD 모두 필터 등록 대상이며 실행 표시 Attribute가 유지되는 조건을 전제로 합니다.

따라서 다음 두 가지 설명을 구분해야 합니다.

**GenericFilterBean은 동일 요청에서 재호출되면 구현한 로직을 다시 실행합니다.**

**OncePerRequestFilter는 동일 요청의 실행 표시를 이용하여 중복 필터링을 제어합니다.**

또한 OncePerRequestFilter는 하나의 클라이언트 요청에 대해 영구적인 실행 기록을 유지하는 기능이 아닙니다.

실행 표시 Attribute는 일반적으로 필터 호출 범위가 끝날 때 제거됩니다.

따라서 새로운 HTTP 요청이나 별도의 Dispatch 상황에서는 다시 필터링이 이루어질 수 있습니다.

마지막으로 실무에서는 다음 항목을 확인해야 합니다.

```text
Filter 등록 방식
       |
       v
DispatcherType 설정
       |
       v
REQUEST 또는 FORWARD 여부
       |
       v
Request Attribute 유지 여부
       |
       v
OncePerRequestFilter 실행 표시 확인
       |
       v
doFilterInternal 실행 여부
```

이러한 구조를 이해하면 JWT 인증 필터를 구현하거나 필터가 예상보다 여러 번 실행되는 문제를 분석할 때 원인을 정확하게 파악할 수 있습니다.

특히 필터 실행 횟수만 확인하기보다 **동일한 HTTP 요청인지, 새로운 HTTP 요청인지, 서버 내부 Dispatch인지**를 구분하는 것이 중요합니다.

#### 한 줄 요약

**GenericFilterBean은 필터가 호출될 때마다 내부 로직을 수행하지만, OncePerRequestFilter는 Request Attribute를 이용하여 동일한 요청 처리 중 중복 필터링을 방지한다. 따라서 중첩 Forward에서는 OncePerRequestFilter의 실행을 한 번으로 제한할 수 있지만, Redirect는 새로운 HTTP 요청을 발생시키므로 각 요청에서 필터가 다시 실행된다.**
