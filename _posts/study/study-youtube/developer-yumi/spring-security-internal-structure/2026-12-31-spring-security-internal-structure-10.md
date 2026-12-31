---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 10. WebAsyncManagerIntegrationFilter
date: '2026-12-31 00:00:01 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 10. WebAsyncManagerIntegrationFilter
[https://youtu.be/vGdQ-RJsVSY?si=xSe3KLwsQqfwcXGu](https://youtu.be/vGdQ-RJsVSY?si=xSe3KLwsQqfwcXGu)

# 스프링 시큐리티 내부 구조 - 10. WebAsyncManagerIntegrationFilter
{:toc}

---



### Spring Security 내부 구조 - WebAsyncManagerIntegrationFilter와 비동기 SecurityContext 전파 원리

Spring Security는 Servlet Filter를 기반으로 HTTP 요청에 대한 인증(Authentication)과 인가(Authorization)를 처리합니다.

클라이언트가 HTTP 요청을 보내면 Servlet Container가 요청을 수신하고, Spring Security의 `FilterChainProxy`가 현재 요청에 적합한 `SecurityFilterChain`을 선택합니다.

이후 SecurityFilterChain에 등록된 여러 보안 필터가 순서대로 실행됩니다.

대표적인 필터 구성은 다음과 같습니다.

```text
SecurityFilterChain
       |
       v
DisableEncodeUrlFilter
       |
       v
WebAsyncManagerIntegrationFilter
       |
       v
SecurityContextHolderFilter
       |
       v
HeaderWriterFilter
       |
       v
CsrfFilter
       |
       v
LogoutFilter
       |
       v
Authentication Filter
       |
       v
AnonymousAuthenticationFilter
       |
       v
ExceptionTranslationFilter
       |
       v
AuthorizationFilter
       |
       v
DispatcherServlet
       |
       v
Controller
```

실제 필터의 종류와 순서는 Spring Security 버전 및 설정에 따라 달라질 수 있습니다.

이번에 살펴볼 필터는 다음과 같습니다.

```java
WebAsyncManagerIntegrationFilter
```

이 필터는 일반적인 Spring Security 6.x Servlet 기반 구성에서 앞부분에 배치됩니다.

대표적인 기본 구성에서는 `DisableEncodeUrlFilter` 다음에 위치합니다.

그렇다면 이 필터는 어떤 역할을 수행할까요?

**WebAsyncManagerIntegrationFilter는 Spring MVC에서 Callable 기반 비동기 작업을 실행할 때, 원래 요청 스레드의 SecurityContext를 비동기 작업 스레드에서도 사용할 수 있도록 연결하는 역할을 수행합니다.**

이를 이해하려면 먼저 Spring Security의 인증 정보 저장 방식과 Spring MVC의 비동기 요청 처리 구조를 함께 살펴봐야 합니다.

---

### 개념

#### 1. SecurityContextHolder와 ThreadLocal

Spring Security는 현재 사용자의 인증 정보를 `SecurityContext`를 통해 관리합니다.

SecurityContext에는 `Authentication` 객체가 포함될 수 있습니다.

Authentication은 현재 사용자의 신원과 권한 등의 정보를 표현합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["SecurityContextHolder"]
    B["SecurityContextHolderStrategy"]
    C["ThreadLocal"]
    D["SecurityContext"]
    E["Authentication"]

    F["Principal"]
    G["Credentials"]
    H["Authorities"]

    A --> B
    B --> C
    C --> D
    D --> E

    E --> F
    E --> G
    E --> H
```

현재 사용자의 인증 정보는 다음과 같이 조회할 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

사용자 이름은 다음과 같이 조회할 수 있습니다.

```java
String username = authentication.getName();
```

권한 목록도 확인할 수 있습니다.

```java
Collection<? extends GrantedAuthority> authorities =
        authentication.getAuthorities();
```

여기서 중요한 것은 SecurityContextHolder의 기본 저장 전략입니다.

Spring Security는 일반적인 Servlet 기반 환경에서 `MODE_THREADLOCAL`을 기본 전략으로 사용합니다.

```java
SecurityContextHolder.MODE_THREADLOCAL
```

이 전략에서는 현재 스레드에 연결된 SecurityContext를 조회합니다.

따라서 여러 스레드가 동일한 코드를 실행하더라도 서로 다른 SecurityContext를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Thread A
    |
    v
SecurityContext A
    |
    v
Authentication: user01
```

```text
Thread B
    |
    v
SecurityContext B
    |
    v
Authentication: user02
```

이 구조는 여러 사용자의 HTTP 요청이 동시에 처리되는 환경에서 인증 정보를 구분하는 데 유용합니다.

하지만 한 가지 제약이 존재합니다.

**ThreadLocal에 저장한 값은 기본적으로 다른 스레드에 자동으로 전달되지 않습니다.**

이 특징 때문에 비동기 요청 처리에서 문제가 발생할 수 있습니다.

---

### ThreadLocal과 비동기 처리의 문제

#### 1. 동기 방식에서는 동일한 스레드가 요청을 처리한다

일반적인 Spring MVC의 동기 요청을 생각해 보겠습니다.

```java
@GetMapping("/users/me")
public String me() {

    Authentication authentication =
            SecurityContextHolder.getContext()
                    .getAuthentication();

    return authentication.getName();
}
```

클라이언트가 다음 요청을 보냈습니다.

```http
GET /users/me HTTP/1.1
Host: localhost:8080
```

일반적인 동기 처리에서는 Servlet Container의 요청 처리 스레드가 Controller를 실행합니다.

예를 들어 다음과 같습니다.

```text
http-nio-8080-exec-1
        |
        v
SecurityFilterChain
        |
        v
사용자 인증
        |
        v
SecurityContextHolder
        |
        v
Controller
        |
        v
HTTP 응답
```

인증 필터와 Controller가 동일한 스레드에서 실행된다면 Controller에서도 현재 SecurityContext를 조회할 수 있습니다.

```java
SecurityContextHolder.getContext();
```

이때 ThreadLocal 기반 저장 전략이 정상적으로 동작합니다.

그렇다면 Controller의 작업을 별도 스레드에서 처리하면 어떻게 될까요?

---

#### 2. 비동기 방식에서는 실행 스레드가 변경된다

다음과 같은 API가 있다고 가정하겠습니다.

```java
@GetMapping("/async")
public Callable<String> async() {

    return () -> {

        Thread.sleep(4000);

        return "async response";
    };
}
```

이 Controller는 일반적인 문자열 대신 `Callable<String>`을 반환합니다.

`Callable`은 다음 인터페이스입니다.

```java
java.util.concurrent.Callable<V>
```

Callable은 작업을 수행하고 결과를 반환할 수 있도록 정의된 인터페이스입니다.

핵심 메서드는 다음과 같습니다.

```java
V call() throws Exception;
```

Spring MVC에서 Controller가 Callable을 반환하면, Spring MVC는 해당 작업을 별도의 실행 스레드에 전달할 수 있습니다.

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"]
    B["Servlet 요청 스레드"]
    C["SecurityFilterChain"]
    D["Controller 실행"]
    E["Callable 반환"]
    F["Spring MVC 비동기 처리"]
    G["비동기 작업 스레드"]
    H["Callable.call 실행"]
    I["비동기 결과 생성"]
    J["ASYNC Dispatch"]
    K["HTTP 응답 완료"]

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
```

이 과정에서 기존 요청 스레드와 비동기 작업 스레드는 서로 다를 수 있습니다.

예를 들어 다음과 같습니다.

```text
요청 처리 스레드

http-nio-8080-exec-1
```

```text
비동기 작업 스레드

mvc-async-1
```

문제는 Spring Security의 기본 SecurityContextHolder가 ThreadLocal을 사용한다는 것입니다.

기존 요청 스레드에 인증 정보를 저장했더라도 다른 스레드에서는 해당 값이 자동으로 조회되지 않습니다.

```text
Servlet Thread
      |
      v
SecurityContextHolder
      |
      v
Authentication 존재
```

```text
Worker Thread
      |
      v
SecurityContextHolder
      |
      v
Authentication 없음
```

따라서 별도의 처리 없이 다음 코드를 실행하면 인증 정보가 존재하지 않을 수 있습니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

이 문제가 WebAsyncManagerIntegrationFilter가 필요한 이유입니다.

---

### 왜 사용하는가?

#### 1. Callable 작업에서도 기존 인증 정보를 사용하기 위해

다음 Controller를 생각해 보겠습니다.

```java
@GetMapping("/async")
public Callable<String> async() {

    Authentication authentication =
            SecurityContextHolder.getContext()
                    .getAuthentication();

    System.out.println(
            "Request Thread User: "
                    + authentication.getName()
    );

    return () -> {

        Authentication asyncAuthentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        System.out.println(
                "Worker Thread User: "
                        + asyncAuthentication.getName()
        );

        return "async";
    };
}
```

이 코드는 두 위치에서 인증 정보를 조회합니다.

첫 번째는 Controller 메서드 내부입니다.

```java
Authentication authentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

두 번째는 Callable 내부입니다.

```java
Authentication asyncAuthentication =
        SecurityContextHolder.getContext()
                .getAuthentication();
```

두 코드가 서로 다른 스레드에서 실행된다면 기본 ThreadLocal 전략만으로는 동일한 인증 정보에 접근할 수 없습니다.

하지만 Spring Security와 Spring MVC가 정상적으로 통합된 환경이라면 Callable 내부에서도 기존 SecurityContext를 사용할 수 있습니다.

Spring Security가 제공하는 비동기 연동 기능 덕분입니다.

이 과정에서 중요한 역할을 하는 구성요소가 다음 세 가지입니다.

| 구성요소 | 역할 |
|---|---|
| WebAsyncManagerIntegrationFilter | 비동기 인증 컨텍스트 전파를 위한 인터셉터 등록 |
| WebAsyncManager | Spring MVC 비동기 요청 처리 관리 |
| SecurityContextCallableProcessingInterceptor | SecurityContext 포착, 작업 스레드 설정 및 정리 |

이 세 가지가 협력하여 Callable 기반 비동기 요청에서도 인증 정보를 사용할 수 있도록 지원합니다.

Spring Security 공식 문서에서도 Spring MVC의 Callable 반환값에 대한 SecurityContext 자동 연동을 설명합니다.

---

### WebAsyncManagerIntegrationFilter란?

#### 1. 클래스 구조

WebAsyncManagerIntegrationFilter는 Spring Security가 제공하는 보안 필터입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.web.context.request.async
```

전체 클래스 이름은 다음과 같습니다.

```java
org.springframework.security.web.context.request.async
        .WebAsyncManagerIntegrationFilter
```

실제 상속 관계는 다음과 같습니다.

```java
public final class WebAsyncManagerIntegrationFilter
        extends OncePerRequestFilter {
}
```

따라서 다음과 같은 구조를 가집니다.

```mermaid
flowchart TD
    A["jakarta.servlet.Filter"]
    B["GenericFilterBean"]
    C["OncePerRequestFilter"]
    D["WebAsyncManagerIntegrationFilter"]

    A --> B
    B --> C
    C --> D
```

앞서 살펴본 `OncePerRequestFilter`를 상속한다는 점이 중요합니다.

OncePerRequestFilter는 Servlet 요청의 중복 필터링을 제어하는 기능을 제공합니다.

WebAsyncManagerIntegrationFilter는 이 구조를 기반으로 비동기 요청과 SecurityContext를 연결하기 위한 작업을 수행합니다.

---

#### 2. 실제 역할

이 필터는 비동기 작업을 직접 수행하지 않습니다.

또한 새로운 비동기 스레드를 직접 생성하지 않습니다.

Spring MVC의 Callable을 실행하는 역할도 수행하지 않습니다.

그렇다면 무엇을 수행할까요?

**현재 HTTP 요청에 연결된 WebAsyncManager에 SecurityContextCallableProcessingInterceptor를 등록합니다.**

전체 구조는 다음과 같습니다.

```text
WebAsyncManagerIntegrationFilter
              |
              v
WebAsyncManager 조회
              |
              v
SecurityContextCallableProcessingInterceptor 확인
              |
              v
인터셉터가 없다면 등록
              |
              v
filterChain.doFilter()
              |
              v
후속 Security Filter 실행
```

이 필터의 직접적인 역할은 여기까지입니다.

실제로 SecurityContext를 비동기 작업 스레드에 설정하는 작업은 등록된 인터셉터가 수행합니다.

이러한 책임 분리가 중요한 설계 특징입니다.

---

### WebAsyncManagerIntegrationFilter 내부 구현

#### 1. doFilterInternal()

Spring Security 6.2.x에서 확인할 수 있는 핵심 구현을 살펴보겠습니다.

다음 코드는 실제 동작을 이해하기 쉽도록 일부 선언과 부수적인 처리를 정리한 형태입니다.

```java
public final class WebAsyncManagerIntegrationFilter
        extends OncePerRequestFilter {

    private static final Object CALLABLE_INTERCEPTOR_KEY =
            new Object();

    private SecurityContextHolderStrategy
            securityContextHolderStrategy =
            SecurityContextHolder.getContextHolderStrategy();

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        WebAsyncManager asyncManager =
                WebAsyncUtils.getAsyncManager(request);

        SecurityContextCallableProcessingInterceptor interceptor =
                (SecurityContextCallableProcessingInterceptor)
                        asyncManager.getCallableInterceptor(
                                CALLABLE_INTERCEPTOR_KEY
                        );

        if (interceptor == null) {

            interceptor =
                    new SecurityContextCallableProcessingInterceptor();

            interceptor.setSecurityContextHolderStrategy(
                    this.securityContextHolderStrategy
            );

            asyncManager.registerCallableInterceptor(
                    CALLABLE_INTERCEPTOR_KEY,
                    interceptor
            );
        }

        filterChain.doFilter(request, response);
    }
}
```

이 코드에서 중요한 부분은 세 가지입니다.

첫 번째는 WebAsyncManager를 조회하는 부분입니다.

```java
WebAsyncManager asyncManager =
        WebAsyncUtils.getAsyncManager(request);
```

두 번째는 SecurityContextCallableProcessingInterceptor를 등록하는 부분입니다.

```java
asyncManager.registerCallableInterceptor(
        CALLABLE_INTERCEPTOR_KEY,
        interceptor
);
```

세 번째는 후속 필터로 요청을 전달하는 부분입니다.

```java
filterChain.doFilter(request, response);
```

이제 각 부분을 자세히 살펴보겠습니다.

---

### 1. WebAsyncUtils.getAsyncManager()

다음 코드를 살펴보겠습니다.

```java
WebAsyncManager asyncManager =
        WebAsyncUtils.getAsyncManager(request);
```

`WebAsyncUtils`는 Spring Framework에서 제공하는 유틸리티 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.web.context.request.async
```

이 클래스의 `getAsyncManager()`는 현재 HTTP 요청과 연결된 WebAsyncManager를 조회합니다.

해당 요청에 WebAsyncManager가 존재하지 않는다면 생성하여 요청과 연결할 수 있습니다.

여기서 중요한 점은 WebAsyncManager의 관리 범위입니다.

**WebAsyncManager는 모든 사용자가 공유하는 하나의 전역 비동기 관리 객체가 아닙니다.**

현재 HTTP 요청의 비동기 처리 상태를 관리하기 위한 객체입니다.

개념적으로 다음과 같습니다.

```text
HTTP Request A
       |
       v
WebAsyncManager A
```

```text
HTTP Request B
       |
       v
WebAsyncManager B
```

각 요청의 비동기 작업을 구분하여 처리할 수 있습니다.

---

### 2. getCallableInterceptor()

다음 코드는 이미 등록된 인터셉터를 조회합니다.

```java
asyncManager.getCallableInterceptor(
        CALLABLE_INTERCEPTOR_KEY
);
```

여기서 사용되는 값은 다음과 같습니다.

```java
private static final Object CALLABLE_INTERCEPTOR_KEY =
        new Object();
```

이 키는 WebAsyncManager에 등록된 인터셉터를 식별하는 데 사용됩니다.

필터는 해당 키를 이용해 SecurityContextCallableProcessingInterceptor가 이미 등록되어 있는지 확인합니다.

```java
if (interceptor == null) {

    // 인터셉터 등록
}
```

이러한 확인 작업이 필요한 이유는 동일 요청 처리 과정에서 불필요하게 인터셉터를 중복 등록하지 않기 위해서입니다.

---

### 3. registerCallableInterceptor()

가장 중요한 부분입니다.

```java
asyncManager.registerCallableInterceptor(
        CALLABLE_INTERCEPTOR_KEY,
        interceptor
);
```

이 메서드는 Callable 비동기 처리 과정에 참여할 인터셉터를 WebAsyncManager에 등록합니다.

여기서 등록하는 객체는 다음과 같습니다.

```java
SecurityContextCallableProcessingInterceptor
```

이 인터셉터는 Spring MVC의 비동기 처리 생명주기에 맞춰 SecurityContext를 관리합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["WebAsyncManagerIntegrationFilter"]
    B["WebAsyncManager"]
    C["SecurityContextCallableProcessingInterceptor"]
    D["Callable 비동기 실행"]

    A -->|"registerCallableInterceptor"| B
    B --> C
    C --> D
```

하지만 반드시 구분해야 할 부분이 있습니다.

**registerCallableInterceptor()를 호출하는 순간 사용자 인증 정보가 즉시 다른 스레드로 전달되는 것은 아닙니다.**

이 시점에는 비동기 작업에 사용할 인터셉터를 등록하는 것입니다.

실제 SecurityContext를 확보하고 작업 스레드에 설정하는 과정은 이후 Spring MVC의 비동기 처리 단계에서 발생합니다.

---

### SecurityContextCallableProcessingInterceptor

#### 1. 인터셉터의 역할

`SecurityContextCallableProcessingInterceptor`는 Spring Security에서 제공하는 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.web.context.request.async
```

이 클래스는 Spring Framework의 다음 인터페이스를 구현합니다.

```java
CallableProcessingInterceptor
```

따라서 다음과 같은 구조입니다.

```mermaid
flowchart TD
    A["CallableProcessingInterceptor"]
    B["SecurityContextCallableProcessingInterceptor"]

    A --> B
```

이 인터셉터는 Callable의 실행 전후에 개입할 수 있습니다.

대표적인 메서드는 다음과 같습니다.

```java
beforeConcurrentHandling()
```

```java
preProcess()
```

```java
postProcess()
```

각 메서드는 서로 다른 시점에 실행됩니다.

| 메서드 | 실행 시점 | 역할 |
|---|---|---|
| `beforeConcurrentHandling()` | 비동기 작업 시작 전, 기존 요청 스레드 | SecurityContext 확보 |
| `preProcess()` | Callable 실행 직전, 작업 스레드 | SecurityContext 설정 |
| `postProcess()` | Callable 실행 후, 작업 스레드 | SecurityContext 정리 |

이 세 메서드가 비동기 환경에서 SecurityContext를 전달하는 핵심 구조입니다.

Spring Security의 공식 API에서도 `preProcess()`에서 SecurityContext를 설정하고 `postProcess()`에서 정리하는 동작을 확인할 수 있습니다.

---

### 2. beforeConcurrentHandling()

첫 번째 단계는 SecurityContext를 확보하는 과정입니다.

`beforeConcurrentHandling()`은 Callable의 비동기 실행이 시작되기 전에 호출됩니다.

이때 기존 요청 스레드의 SecurityContext를 조회합니다.

핵심 동작을 단순화하면 다음과 같습니다.

```java
@Override
public <T> void beforeConcurrentHandling(
        NativeWebRequest request,
        Callable<T> task
) {

    this.securityContext =
            this.securityContextHolderStrategy.getContext();
}
```

여기서 중요한 부분은 다음 코드입니다.

```java
securityContextHolderStrategy.getContext();
```

현재 요청 스레드에서 사용 중인 SecurityContext를 가져옵니다.

예를 들어 다음과 같은 인증 정보가 있다고 가정하겠습니다.

```text
SecurityContext
       |
       v
Authentication
       |
       +-- username: user01
       |
       +-- authorities: ROLE_USER
```

인터셉터는 해당 SecurityContext를 보관합니다.

이후 Callable을 실행할 다른 스레드에서 사용할 수 있도록 준비합니다.

**주의할 점은 이 작업이 SecurityContext 객체를 반드시 깊은 복사한다는 의미는 아니라는 사실입니다.**

실제 구현은 SecurityContext 참조를 전달할 수 있습니다.

따라서 서로 다른 스레드에 컨텍스트를 전달한다는 것과 완전히 독립적인 객체를 복제한다는 것은 구분해야 합니다.

---

### 3. preProcess()

두 번째 단계는 비동기 작업 스레드에 SecurityContext를 설정하는 과정입니다.

`preProcess()`는 Callable의 실제 실행 직전에 비동기 작업 스레드에서 호출됩니다.

핵심 동작을 단순화하면 다음과 같습니다.

```java
@Override
public <T> void preProcess(
        NativeWebRequest request,
        Callable<T> task
) {

    this.securityContextHolderStrategy.setContext(
            this.securityContext
    );
}
```

가장 중요한 부분은 다음 코드입니다.

```java
securityContextHolderStrategy.setContext(
        securityContext
);
```

이 코드를 통해 현재 비동기 작업 스레드에서도 기존 SecurityContext를 조회할 수 있게 됩니다.

예를 들어 다음과 같습니다.

```text
Servlet Thread
       |
       v
SecurityContext A
       |
       v
Authentication: user01
```

이후 비동기 작업을 실행할 때 다음과 같은 상태가 만들어집니다.

```text
Worker Thread
       |
       v
SecurityContext A
       |
       v
Authentication: user01
```

두 스레드는 서로 다른 ThreadLocal 저장 공간을 사용하지만, 필요한 SecurityContext를 각각 연결받을 수 있습니다.

따라서 Callable 내부에서도 다음 코드가 정상적으로 동작할 수 있습니다.

```java
SecurityContextHolder.getContext()
        .getAuthentication()
        .getName();
```

이것이 WebAsyncManagerIntegrationFilter가 제공하는 핵심적인 효과입니다.

---

### 4. postProcess()

세 번째 단계는 비동기 작업 스레드의 SecurityContext를 정리하는 과정입니다.

Callable의 실행이 완료되면 인터셉터는 `postProcess()`를 통해 현재 스레드의 인증 컨텍스트를 정리합니다.

핵심 동작은 다음과 같습니다.

```java
@Override
public <T> void postProcess(
        NativeWebRequest request,
        Callable<T> task,
        Object concurrentResult
) {

    this.securityContextHolderStrategy.clearContext();
}
```

여기서 중요한 부분은 다음 코드입니다.

```java
securityContextHolderStrategy.clearContext();
```

왜 비동기 작업이 끝난 뒤 SecurityContext를 정리해야 할까요?

Servlet Container와 Executor는 일반적으로 스레드를 재사용할 수 있기 때문입니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Worker Thread 1
       |
       +-- 사용자 A의 비동기 작업
       |
       +-- 사용자 B의 비동기 작업
       |
       +-- 사용자 C의 비동기 작업
```

만약 사용자 A의 SecurityContext가 제거되지 않는다면 이후 사용자 B의 작업에서 이전 인증 정보를 잘못 참조할 위험이 있습니다.

따라서 작업 종료 시 SecurityContext를 정리해야 합니다.

**비동기 환경에서 SecurityContext를 전달하는 것만큼 중요한 작업이 작업 종료 이후의 정리입니다.**

---

### WebAsyncManagerIntegrationFilter와 인터셉터의 역할 차이

지금까지 살펴본 두 구성요소의 역할을 비교해 보겠습니다.

| 구분 | WebAsyncManagerIntegrationFilter | SecurityContextCallableProcessingInterceptor |
|---|---|---|
| 실행 위치 | Spring Security FilterChain | Spring MVC 비동기 처리 과정 |
| 주요 역할 | 인터셉터 등록 | SecurityContext 전달 및 정리 |
| 현재 SecurityContext 확보 | 직접 수행하지 않음 | `beforeConcurrentHandling()` |
| 작업 스레드에 설정 | 직접 수행하지 않음 | `preProcess()` |
| 작업 종료 후 정리 | 직접 수행하지 않음 | `postProcess()` |
| Callable 실행 | 수행하지 않음 | 실행 전후에 개입 |
| 연동 대상 | WebAsyncManager | CallableProcessingInterceptor 생명주기 |

이 관계를 한 문장으로 정리하면 다음과 같습니다.

**WebAsyncManagerIntegrationFilter는 비동기 인증 정보 전파를 위한 준비 작업을 수행하고, 실제 SecurityContext 전파는 SecurityContextCallableProcessingInterceptor가 담당합니다.**

---

### WebAsyncManager는 어떤 역할을 수행할까?

#### 1. WebAsyncManager의 개념

`WebAsyncManager`는 Spring Framework에서 제공하는 비동기 요청 처리 관리 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.web.context.request.async.WebAsyncManager
```

Spring MVC에서 Controller가 Callable을 반환하면 해당 비동기 작업의 실행과 결과 처리 과정에 WebAsyncManager가 관여합니다.

대표적으로 다음과 같은 기능을 제공합니다.

- Callable 비동기 처리 시작
- 비동기 작업 실행기와 연동
- CallableProcessingInterceptor 관리
- 비동기 결과 관리
- Servlet Async Dispatch와 연동
- 비동기 요청의 완료 및 예외 처리 지원

여기서 중요한 점은 WebAsyncManager가 Spring Security 전용 클래스가 아니라는 사실입니다.

Spring MVC의 비동기 처리를 지원하는 구성요소입니다.

Spring Security는 이러한 기존 구조에 인터셉터를 등록하여 인증 정보 전파 기능을 연결합니다.

---

### DispatcherServlet과 Callable의 관계

#### 1. Controller는 Callable 객체를 반환한다

다음 코드를 살펴보겠습니다.

```java
@GetMapping("/async")
public Callable<String> async() {

    return () -> {

        Thread.sleep(4000);

        return "async";
    };
}
```

이 Controller를 실행하면 반환되는 것은 즉시 완성된 문자열이 아닙니다.

다음 객체입니다.

```java
Callable<String>
```

Spring MVC는 이 반환값을 비동기 작업으로 처리합니다.

이때 중요한 작업 흐름은 다음과 같습니다.

```text
HTTP 요청
    |
    v
DispatcherServlet
    |
    v
Controller 실행
    |
    v
Callable 반환
    |
    v
Callable 반환값 처리
    |
    v
WebAsyncManager
    |
    v
비동기 작업 실행
    |
    v
Callable.call()
```

여기서 `DispatcherServlet`이 Callable의 `call()` 메서드를 직접 실행하는 것은 아닙니다.

Spring MVC가 WebAsyncManager와 AsyncTaskExecutor를 이용하여 비동기 작업을 처리하도록 연결합니다.

---

### 2. CallableMethodReturnValueHandler

Spring MVC는 Controller의 반환 타입에 따라 적절한 처리기를 선택합니다.

Callable을 반환하는 경우 다음 클래스가 관여합니다.

```java
CallableMethodReturnValueHandler
```

이 클래스는 Callable 반환값을 Spring MVC의 비동기 처리 구조로 연결합니다.

핵심적인 처리 흐름은 다음과 같습니다.

```text
Controller
    |
    v
Callable 반환
    |
    v
CallableMethodReturnValueHandler
    |
    v
WebAsyncManager
    |
    v
startCallableProcessing()
```

그리고 `startCallableProcessing()` 과정에서 등록된 CallableProcessingInterceptor가 실행됩니다.

이때 앞서 등록한 `SecurityContextCallableProcessingInterceptor`도 함께 동작할 수 있습니다.

따라서 다음 연결 관계가 형성됩니다.

```mermaid
flowchart TD
    A["WebAsyncManagerIntegrationFilter"]
    B["WebAsyncManager"]
    C["SecurityContextCallableProcessingInterceptor"]

    D["DispatcherServlet"]
    E["Controller"]
    F["CallableMethodReturnValueHandler"]
    G["startCallableProcessing()"]
    H["Callable 작업 스레드"]

    A -->|"인터셉터 등록"| B
    B --> C

    D --> E
    E -->|"Callable 반환"| F
    F --> G
    G --> B

    B -->|"SecurityContext 전달"| H
```

이것이 Spring Security와 Spring MVC의 비동기 처리 구조가 연결되는 핵심입니다.

---

### 필터가 먼저 실행되는데 어떻게 나중의 인증 정보를 전달할 수 있을까?

이번 주제에서 가장 중요한 질문입니다.

일반적인 Spring Security 6.x 필터 체인에서 다음 순서를 생각해 보겠습니다.

```text
WebAsyncManagerIntegrationFilter
       |
       v
SecurityContextHolderFilter
       |
       v
Authentication Filter
       |
       v
AuthorizationFilter
       |
       v
DispatcherServlet
       |
       v
Controller
```

WebAsyncManagerIntegrationFilter는 인증을 처리하는 필터보다 먼저 실행됩니다.

그렇다면 이 시점에 사용자 인증 정보를 가져와 비동기 작업 스레드로 전달할 수 있을까요?

인증이 아직 완료되지 않았다면 올바른 Authentication이 준비되지 않았을 수 있습니다.

실제 구조에서는 이러한 문제가 발생하지 않도록 역할이 분리되어 있습니다.

**WebAsyncManagerIntegrationFilter는 필터가 실행되는 시점에 Authentication을 즉시 확보하지 않기 때문입니다.**

이 필터는 인터셉터만 등록합니다.

이후 인증 필터에서 Authentication을 생성하고 SecurityContext에 설정합니다.

```text
Authentication Filter
       |
       v
Authentication 생성
       |
       v
SecurityContextHolder 등록
```

그다음 Controller가 Callable을 반환합니다.

Spring MVC는 Callable 작업을 시작하기 위해 `startCallableProcessing()`을 호출합니다.

이 시점에 등록된 인터셉터의 `beforeConcurrentHandling()`이 호출됩니다.

```java
beforeConcurrentHandling()
```

여기서 현재 SecurityContext를 확보합니다.

따라서 실제 순서는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant F as WebAsyncManagerIntegrationFilter
    participant M as WebAsyncManager
    participant A as Authentication Filter
    participant C as Controller
    participant I as SecurityContextCallableProcessingInterceptor
    participant W as Worker Thread

    F->>M: Callable 인터셉터 등록

    F->>A: 후속 Filter 실행

    A->>A: 사용자 인증

    A->>A: SecurityContext 설정

    A->>C: Controller 실행

    C-->>M: Callable 반환

    M->>I: beforeConcurrentHandling()

    I->>I: 현재 SecurityContext 확보

    M->>W: Callable 작업 실행 요청

    W->>I: preProcess()

    I->>W: SecurityContext 설정

    W->>W: Callable.call()

    W->>I: postProcess()

    I->>W: SecurityContext 정리
```

핵심은 **인터셉터 등록 시점과 SecurityContext 확보 시점이 서로 다르다는 것**입니다.

이러한 구조 덕분에 필터는 Controller에서 앞으로 어떤 비동기 작업이 발생할지 미리 알 필요가 없습니다.

비동기 작업이 시작될 때 Spring MVC가 등록된 인터셉터를 호출하기 때문입니다.

---

### Servlet 비동기 처리의 실제 흐름

Spring MVC에서 Callable을 반환하면 요청 처리 과정은 크게 세 단계로 구분할 수 있습니다.

#### 1. 최초 요청 처리

첫 번째 단계에서는 Servlet Container의 요청 스레드가 HTTP 요청을 처리합니다.

```text
Servlet Thread 1
       |
       v
SecurityFilterChain
       |
       v
사용자 인증
       |
       v
DispatcherServlet
       |
       v
Controller
       |
       v
Callable 반환
```

이 시점에 Spring MVC는 비동기 처리를 시작합니다.

Servlet 요청은 비동기 모드로 전환되고, 기존 요청 처리 스레드는 필터 및 Servlet 호출에서 빠져나올 수 있습니다.

하지만 HTTP 응답은 아직 완료되지 않았습니다.

---

#### 2. Callable 작업 실행

두 번째 단계에서는 비동기 작업 스레드가 Callable을 실행합니다.

```text
Worker Thread
       |
       v
SecurityContext 설정
       |
       v
Callable.call()
       |
       v
비즈니스 로직 수행
       |
       v
결과 반환
       |
       v
SecurityContext 정리
```

이때 SecurityContextCallableProcessingInterceptor가 작업 실행 전후에 개입합니다.

따라서 Callable 내부에서 다음 코드를 사용할 수 있습니다.

```java
SecurityContextHolder.getContext()
        .getAuthentication();
```

---

#### 3. ASYNC Dispatch를 통한 응답 완료

Callable 작업이 완료되면 Spring MVC는 비동기 실행 결과를 이용해 요청 처리를 재개합니다.

이때 Servlet Container의 ASYNC Dispatch가 발생할 수 있습니다.

```text
Worker Thread
       |
       v
Callable 결과 반환
       |
       v
WebAsyncManager
       |
       v
ASYNC Dispatch
       |
       v
Servlet Thread
       |
       v
DispatcherServlet
       |
       v
비동기 결과를 HTTP 응답으로 변환
```

여기서 중요한 점은 최초 요청 스레드와 최종 응답 처리 스레드가 반드시 동일하지는 않다는 사실입니다.

따라서 실제로는 다음과 같이 세 가지 실행 단계가 존재할 수 있습니다.

| 단계 | 주요 역할 | 스레드 |
|---|---|---|
| 최초 REQUEST | 인증 및 Controller 실행 | Servlet Thread A |
| Callable 실행 | 비즈니스 작업 수행 | Worker Thread B |
| ASYNC Dispatch | 비동기 결과로 응답 완료 | Servlet Thread C |

Spring Framework 공식 문서도 Callable 실행 이후 ASYNC Dispatch를 통해 DispatcherServlet이 비동기 결과를 처리하는 구조를 설명합니다.

---

### 전체 구조

지금까지 살펴본 내용을 하나의 흐름으로 정리하겠습니다.

```mermaid
sequenceDiagram
    participant U as Client
    participant T1 as Servlet Thread
    participant S as SecurityFilterChain
    participant D as DispatcherServlet
    participant WAM as WebAsyncManager
    participant SCI as SecurityContextCallableProcessingInterceptor
    participant T2 as Worker Thread
    participant T3 as Async Dispatch Thread

    U->>T1: GET /async

    T1->>S: Security Filter 실행

    S->>WAM: Callable 인터셉터 등록

    S->>S: 사용자 인증 및 SecurityContext 설정

    S->>D: 요청 전달

    D->>D: Controller 실행

    D-->>WAM: Callable 반환

    WAM->>SCI: beforeConcurrentHandling()

    SCI->>SCI: SecurityContext 확보

    WAM->>T2: Callable 실행 요청

    T2->>SCI: preProcess()

    SCI->>T2: SecurityContext 설정

    T2->>T2: Callable.call()

    T2->>SCI: postProcess()

    SCI->>T2: SecurityContext 정리

    T2-->>WAM: 비동기 결과 반환

    WAM->>T3: ASYNC Dispatch

    T3->>D: 비동기 결과 처리 재개

    D-->>U: HTTP 응답
```

이 구조에서 세 가지 중요한 사실을 확인할 수 있습니다.

첫째, WebAsyncManagerIntegrationFilter는 비동기 작업을 직접 실행하지 않습니다.

둘째, SecurityContextCallableProcessingInterceptor는 Callable 작업의 실행 전후에 SecurityContext를 관리합니다.

셋째, 비동기 작업이 완료된 이후 HTTP 응답 처리는 Servlet Container의 ASYNC Dispatch를 통해 이어질 수 있습니다.

---

### 예제

#### Spring Boot에서 Callable과 SecurityContextHolder 연동하기

이번에는 실제로 실행할 수 있는 Spring Boot 애플리케이션을 작성해 보겠습니다.

목표는 다음 두 가지입니다.

**첫 번째는 최초 요청 스레드에서 현재 인증 정보를 확인하는 것입니다.**

**두 번째는 Callable이 실행되는 별도 스레드에서 동일한 사용자 이름을 조회하는 것입니다.**

기준 환경은 다음과 같습니다.

| 항목 | 환경 |
|---|---|
| Java | 17 |
| Spring Boot | 3.2.x |
| Spring Security | 6.2.x |
| 웹 환경 | Spring MVC |
| Servlet Container | Tomcat |
| 인증 방식 | HTTP Basic |
| 비동기 방식 | Callable |

실제 원리를 확인하기 위해 간단한 HTTP Basic 인증을 사용하겠습니다.

JWT 인증을 사용하더라도 SecurityContext에 Authentication이 정상적으로 등록되어 있다면 Callable과의 연동 원리는 동일합니다.

---

### 1. build.gradle

```groovy
plugins {
    id 'java'
    id 'org.springframework.boot' version '3.2.12'
    id 'io.spring.dependency-management' version '1.1.6'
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
    implementation 'org.springframework.boot:spring-boot-starter-security'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
    testImplementation 'org.springframework.security:spring-security-test'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

여기서는 Spring Boot 3.2.x를 사용합니다.

해당 버전은 Spring Security 6.2.x 계열과 연결됩니다.

이후 버전에서도 동일한 개념을 사용할 수 있지만 내부 클래스의 세부 구현은 달라질 수 있습니다.

---

### 2. SecurityConfig 구현

HTTP Basic 인증을 사용하는 보안 설정을 작성하겠습니다.

#### SecurityConfig.java

```java
package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.config.Customizer;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;

import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;

import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;

import org.springframework.security.provisioning.InMemoryUserDetailsManager;

import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/async/**").authenticated()
                .anyRequest().denyAll()
            )

            .httpBasic(Customizer.withDefaults())

            .sessionManagement(session -> session
                .sessionCreationPolicy(
                    SessionCreationPolicy.STATELESS
                )
            );

        return http.build();
    }

    @Bean
    public UserDetailsService userDetailsService(
            PasswordEncoder passwordEncoder
    ) {

        UserDetails user = User.withUsername("user01")
                .password(
                    passwordEncoder.encode("dev-only-password")
                )
                .roles("USER")
                .build();

        return new InMemoryUserDetailsManager(user);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {

        return PasswordEncoderFactories
                .createDelegatingPasswordEncoder();
    }
}
```

이 설정에서는 `/async/**` 요청에 사용자 인증이 필요합니다.

인증 방식은 HTTP Basic입니다.

또한 다음 설정을 적용했습니다.

```java
SessionCreationPolicy.STATELESS
```

이는 Spring Security가 인증 상태를 유지하기 위해 HTTP 세션을 사용하지 않도록 구성하는 데 활용됩니다.

하지만 Stateless 인증이라고 해서 SecurityContextHolder를 사용하지 않는 것은 아닙니다.

현재 요청에 대한 인증 정보를 SecurityContextHolder에 등록하여 후속 보안 처리에서 사용할 수 있습니다.

테스트 계정과 비밀번호는 로컬 실행을 위한 예시이며, 운영 서비스에서는 별도의 계정 관리 정책을 사용해야 합니다.

---

### 3. Callable Controller 구현

이제 가장 중요한 Controller를 작성하겠습니다.

#### AsyncController.java

```java
package com.example.demo.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.Callable;

@RestController
@RequestMapping("/async")
public class AsyncController {

    private static final Logger log =
            LoggerFactory.getLogger(AsyncController.class);

    @GetMapping("/callable")
    public Callable<Map<String, String>> callable() {

        String requestThread =
                Thread.currentThread().getName();

        String requestUsername =
                currentUsername();

        log.info(
                "Request Thread: {}, Username: {}",
                requestThread,
                requestUsername
        );

        return () -> {

            String workerThread =
                    Thread.currentThread().getName();

            String workerUsername =
                    currentUsername();

            log.info(
                    "Worker Thread: {}, Username: {}",
                    workerThread,
                    workerUsername
            );

            Thread.sleep(1000);

            Map<String, String> result =
                    new LinkedHashMap<>();

            result.put(
                    "requestThread",
                    requestThread
            );

            result.put(
                    "requestUsername",
                    requestUsername
            );

            result.put(
                    "workerThread",
                    workerThread
            );

            result.put(
                    "workerUsername",
                    workerUsername
            );

            return result;
        };
    }

    private String currentUsername() {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        return authentication == null
                ? "NO_AUTHENTICATION"
                : authentication.getName();
    }
}
```

이 코드에서 중요한 부분을 살펴보겠습니다.

---

### 4. 최초 요청 스레드에서 인증 정보 조회

Controller가 호출되면 먼저 다음 코드가 실행됩니다.

```java
String requestThread =
        Thread.currentThread().getName();
```

현재 요청 스레드의 이름을 조회합니다.

이후 현재 사용자 이름을 조회합니다.

```java
String requestUsername =
        currentUsername();
```

내부적으로 다음 코드가 실행됩니다.

```java
SecurityContextHolder.getContext()
        .getAuthentication();
```

HTTP Basic 인증이 정상적으로 완료되었다면 인증된 사용자 정보를 조회할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Request Thread: http-nio-8080-exec-1
Username: user01
```

이때까지는 일반적인 동기 요청 처리와 동일합니다.

---

### 5. Callable 내부에서 인증 정보 조회

다음 부분을 살펴보겠습니다.

```java
return () -> {

    String workerThread =
            Thread.currentThread().getName();

    String workerUsername =
            currentUsername();

    // ...
};
```

이 코드는 Callable의 실제 작업을 정의합니다.

Spring MVC는 Callable을 별도의 스레드에서 실행할 수 있습니다.

따라서 다음 값은 최초 요청 스레드와 다를 수 있습니다.

```java
Thread.currentThread().getName();
```

하지만 다음 메서드는 동일한 사용자 이름을 반환할 수 있습니다.

```java
currentUsername();
```

이것이 WebAsyncManagerIntegrationFilter와 SecurityContextCallableProcessingInterceptor가 협력한 결과입니다.

---

### 6. HTTP 요청 실행

애플리케이션을 실행한 뒤 다음 명령어를 사용합니다.

```bash
curl -i \
  -u 'user01:dev-only-password' \
  http://localhost:8080/async/callable
```

이 명령어는 HTTP Basic 인증 정보를 포함하여 `/async/callable` API를 호출합니다.

정상적으로 실행되면 다음과 같은 응답을 받을 수 있습니다.

```json
{
  "requestThread": "http-nio-8080-exec-1",
  "requestUsername": "user01",
  "workerThread": "mvc-async-1",
  "workerUsername": "user01"
}
```

스레드 이름은 실행 환경에 따라 달라집니다.

여기서 중요한 부분은 다음 두 값입니다.

```json
{
  "requestUsername": "user01",
  "workerUsername": "user01"
}
```

서로 다른 스레드에서 동일한 인증 사용자 이름을 조회할 수 있습니다.

그렇다면 ThreadLocal 전략이 무효화된 것일까요?

그렇지 않습니다.

**각 스레드는 여전히 자신만의 ThreadLocal 저장 공간을 사용합니다.**

다만 Spring Security가 비동기 작업 실행 시점에 필요한 SecurityContext를 새로운 스레드에 설정해 주는 것입니다.

---

### 7. MockMvc로 비동기 인증 정보 전파 검증

수동으로 API를 호출하는 것뿐 아니라 테스트 코드에서도 동일한 동작을 검증할 수 있습니다.

Spring Security의 MockMvc 통합 기능을 이용하겠습니다.

#### AsyncControllerTest.java

```java
package com.example.demo.controller;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;

import org.springframework.mock.web.MockHttpServletResponse;

import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.springframework.security.test.web.servlet.request
        .SecurityMockMvcRequestPostProcessors.httpBasic;

import static org.springframework.test.web.servlet.request
        .MockMvcRequestBuilders.asyncDispatch;

import static org.springframework.test.web.servlet.request
        .MockMvcRequestBuilders.get;

import static org.springframework.test.web.servlet.result
        .MockMvcResultMatchers.jsonPath;

import static org.springframework.test.web.servlet.result
        .MockMvcResultMatchers.request;

import static org.springframework.test.web.servlet.result
        .MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AsyncControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void callableShouldPropagateSecurityContext()
            throws Exception {

        MvcResult mvcResult = mockMvc.perform(
                get("/async/callable")
                    .with(
                        httpBasic(
                            "user01",
                            "dev-only-password"
                        )
                    )
            )
            .andExpect(
                request().asyncStarted()
            )
            .andReturn();

        mvcResult.getAsyncResult(5000);

        mockMvc.perform(
                asyncDispatch(mvcResult)
            )
            .andExpect(
                status().isOk()
            )
            .andExpect(
                jsonPath("$.requestUsername")
                    .value("user01")
            )
            .andExpect(
                jsonPath("$.workerUsername")
                    .value("user01")
            );
    }
}
```

이 테스트에서는 다음 작업을 검증합니다.

첫 번째로 HTTP Basic 인증 요청을 수행합니다.

두 번째로 비동기 처리가 시작되었는지 확인합니다.

```java
request().asyncStarted()
```

세 번째로 비동기 결과가 생성될 때까지 기다립니다.

```java
mvcResult.getAsyncResult(5000);
```

네 번째로 ASYNC Dispatch를 수행합니다.

```java
asyncDispatch(mvcResult)
```

마지막으로 요청 스레드와 비동기 작업 스레드에서 조회한 사용자 이름이 동일한지 확인합니다.

```java
jsonPath("$.requestUsername").value("user01")
```

```java
jsonPath("$.workerUsername").value("user01")
```

이 테스트가 통과한다면 Callable 작업에서 기존 SecurityContext가 정상적으로 사용되었다는 사실을 확인할 수 있습니다.

---

### Callable에서는 자동으로 전달되지만 @Async에서는 왜 다를까?

이번 내용에서 반드시 구분해야 하는 부분입니다.

Spring에서 비동기 작업을 처리하는 방법은 Callable만 존재하지 않습니다.

대표적으로 다음과 같은 방식이 있습니다.

| 방식 | 주요 특징 |
|---|---|
| Callable | Spring MVC 비동기 반환값 |
| WebAsyncTask | Callable 실행 환경과 타임아웃 등 설정 |
| DeferredResult | 외부 작업의 결과를 나중에 설정 |
| @Async | Spring의 메서드 비동기 실행 |
| CompletableFuture | Java 비동기 작업 조합 |
| ExecutorService | Java의 명시적 작업 실행 |

이 방식들은 모두 비동기 처리에 사용할 수 있지만 실행 구조가 동일하지 않습니다.

따라서 SecurityContext 전파 방식도 다를 수 있습니다.

---

### 1. Callable

Spring MVC Controller가 Callable을 반환하는 경우 Spring Security는 WebAsyncManager와 통합하여 SecurityContext를 자동으로 전달할 수 있습니다.

```java
@GetMapping("/callable")
public Callable<String> callable() {

    return () -> SecurityContextHolder
            .getContext()
            .getAuthentication()
            .getName();
}
```

이 방식은 WebAsyncManagerIntegrationFilter가 직접 지원하는 대표적인 사용 사례입니다.

---

### 2. WebAsyncTask

Spring MVC에서는 `WebAsyncTask`도 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@GetMapping("/web-async-task")
public WebAsyncTask<String> webAsyncTask() {

    return new WebAsyncTask<>(
            5000L,
            () -> {

                Authentication authentication =
                        SecurityContextHolder.getContext()
                                .getAuthentication();

                return authentication.getName();
            }
    );
}
```

WebAsyncTask는 Callable을 기반으로 하면서 타임아웃과 실행기 등의 설정을 추가할 수 있는 기능입니다.

따라서 Spring MVC의 Callable 처리 구조와 연결됩니다.

다만 실제 적용되는 TaskExecutor와 비동기 설정은 함께 확인해야 합니다.

---

### 3. @Async

다음과 같은 Service가 있다고 가정하겠습니다.

```java
@Service
public class NotificationService {

    @Async
    public void sendNotification() {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        // 알림 발송
    }
}
```

이 메서드는 Spring의 비동기 실행 기능을 사용합니다.

하지만 Controller가 Callable을 반환하는 구조와는 다릅니다.

`@Async`는 일반적으로 Spring의 비동기 실행기와 프록시 기반 메서드 호출 구조를 이용합니다.

따라서 WebAsyncManagerIntegrationFilter에 등록된 Callable 인터셉터가 해당 작업에 자동으로 적용된다고 보장할 수 없습니다.

즉, 다음과 같은 상황이 발생할 수 있습니다.

```text
Controller Thread
       |
       v
Authentication 존재
       |
       v
@Async Service 호출
       |
       v
Worker Thread
       |
       v
Authentication 없음
```

이러한 환경에서 SecurityContext 전파가 필요하다면 별도의 설정을 고려해야 합니다.

---

### 4. CompletableFuture

다음 코드를 살펴보겠습니다.

```java
CompletableFuture.supplyAsync(() -> {

    Authentication authentication =
            SecurityContextHolder.getContext()
                    .getAuthentication();

    return authentication;
});
```

`CompletableFuture.supplyAsync()`를 별도의 실행기 없이 호출하면 일반적으로 ForkJoinPool의 공통 풀을 이용할 수 있습니다.

이 작업은 Spring MVC의 Callable 인터셉터에 의해 실행되는 구조가 아닙니다.

따라서 SecurityContextHolder의 기본 ThreadLocal 값이 자동으로 전달되지 않을 수 있습니다.

이 경우에도 명시적인 SecurityContext 전파 정책이 필요합니다.

---

### 5. DeferredResult

`DeferredResult`는 결과가 생성되는 시점을 개발자가 제어할 수 있는 Spring MVC 비동기 처리 방식입니다.

예를 들어 다음과 같습니다.

```java
@GetMapping("/deferred")
public DeferredResult<String> deferredResult() {

    DeferredResult<String> result =
            new DeferredResult<>(5000L);

    executor.execute(() -> {

        result.setResult("completed");
    });

    return result;
}
```

이 방식에서는 결과를 생성하는 스레드를 애플리케이션이 직접 선택할 수 있습니다.

따라서 Spring Security가 어떤 작업 스레드에서 DeferredResult의 결과를 설정할지 자동으로 알 수 없습니다.

Spring Security 공식 문서도 Callable과 달리 DeferredResult의 작업 스레드에는 SecurityContext가 자동으로 통합되지 않는다고 설명합니다.

---

### 비동기 처리 방식별 SecurityContext 전파 비교

| 비동기 방식 | 자동 전파 여부 | 비고 |
|---|---|---|
| Spring MVC Callable | 지원 | WebAsyncManager와 연동 |
| Spring MVC WebAsyncTask | Callable 처리 구조 활용 | 실행기 및 설정 확인 |
| @Async | 기본적으로 보장되지 않음 | 실행기 설정 필요 |
| CompletableFuture.supplyAsync() | 기본적으로 보장되지 않음 | 별도 Executor 사용 권장 |
| DeferredResult | 자동 통합되지 않음 | 결과 생성 스레드에서 별도 처리 |
| ExecutorService | 기본적으로 보장되지 않음 | 명시적인 전파 필요 |
| new Thread() | 기본 ThreadLocal에서 전파되지 않음 | 별도의 전파 필요 |

여기서 중요한 점은 `WebAsyncManagerIntegrationFilter`가 모든 종류의 비동기 처리를 자동으로 지원하는 범용 필터가 아니라는 사실입니다.

**이 필터는 Spring MVC의 Callable 비동기 처리 구조와 SecurityContext를 연결하기 위한 기능입니다.**

---

### @Async에서 SecurityContext를 전달하는 방법

Callable 이외의 비동기 작업에서도 SecurityContext를 사용해야 한다면 어떻게 해야 할까요?

Spring Security는 다음과 같은 기능을 제공합니다.

```java
DelegatingSecurityContextAsyncTaskExecutor
```

이 클래스는 비동기 작업 실행 시 SecurityContext를 전달하도록 지원합니다.

예를 들어 다음과 같이 구성할 수 있습니다.

#### AsyncConfig.java

```java
package com.example.demo.config;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.core.task.AsyncTaskExecutor;

import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import org.springframework.security.task
        .DelegatingSecurityContextAsyncTaskExecutor;

@Configuration
@EnableAsync
public class AsyncConfig {

    @Bean("applicationTaskExecutor")
    public ThreadPoolTaskExecutor applicationTaskExecutor() {

        ThreadPoolTaskExecutor executor =
                new ThreadPoolTaskExecutor();

        executor.setCorePoolSize(4);
        executor.setMaxPoolSize(8);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("application-");

        executor.initialize();

        return executor;
    }

    @Bean("securityTaskExecutor")
    public AsyncTaskExecutor securityTaskExecutor(
            @Qualifier("applicationTaskExecutor")
            ThreadPoolTaskExecutor delegate
    ) {

        return new DelegatingSecurityContextAsyncTaskExecutor(
                delegate
        );
    }
}
```

이제 비동기 메서드에 해당 실행기를 지정합니다.

```java
@Service
public class AsyncUserService {

    @Async("securityTaskExecutor")
    public CompletableFuture<String> currentUsername() {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        String username = authentication == null
                ? "NO_AUTHENTICATION"
                : authentication.getName();

        return CompletableFuture.completedFuture(username);
    }
}
```

이 방식에서는 비동기 작업을 제출할 때 SecurityContext를 전달하고, 작업 실행 범위에 맞게 설정 및 정리하도록 지원받을 수 있습니다.

다만 이 구조를 사용한다고 해서 모든 비동기 작업이 자동으로 동일한 인증 정보를 갖는 것은 아닙니다.

실제로 어떤 Executor를 통해 작업을 제출하는지 확인해야 합니다.

또한 작업이 실행되는 동안 사용자 권한이 변경될 가능성도 고려해야 합니다.

Spring Security는 이러한 요구사항을 위해 DelegatingSecurityContextRunnable, DelegatingSecurityContextExecutor 등 다양한 동시성 지원 도구를 제공합니다.

---

### 실무에서의 활용

#### 1. Callable에서는 인증 정보를 명시적으로 전달하지 않아도 된다

Spring MVC의 Callable 기반 비동기 작업에서는 기본적인 Spring Security 통합을 활용할 수 있습니다.

예를 들어 인증된 사용자의 데이터를 조회하는 API가 있다고 가정하겠습니다.

```java
@GetMapping("/orders")
public Callable<List<OrderResponse>> orders() {

    return () -> {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        return orderService.findOrders(
                authentication.getName()
        );
    };
}
```

이 구조에서는 Callable 내부에서 현재 인증 정보를 조회할 수 있습니다.

다만 실제 서비스에서는 username보다 변경되지 않는 사용자 식별자를 활용하는 방식이 더 적절할 수 있습니다.

---

#### 2. WebAsyncManagerIntegrationFilter를 직접 구현할 필요는 없다

일반적인 Spring Security 환경에서는 해당 필터가 기본 보안 필터 체인에 포함됩니다.

따라서 Callable을 사용하기 위해 개발자가 WebAsyncManagerIntegrationFilter를 직접 구현하거나 등록할 필요는 없습니다.

하지만 특정 SecurityFilterChain이 관련 기능을 비활성화했거나, 요청이 Spring Security 필터 체인을 통과하지 않는다면 결과가 달라질 수 있습니다.

따라서 비동기 환경에서 인증 정보가 조회되지 않는다면 실제 필터 구성을 확인해야 합니다.

---

#### 3. 필터에서 인터셉터를 등록하는 시점과 인증 완료 시점을 구분한다

WebAsyncManagerIntegrationFilter는 인증 처리보다 먼저 실행될 수 있습니다.

하지만 이때 사용자 Authentication을 즉시 복사하지는 않습니다.

인터셉터만 등록합니다.

이후 인증 작업이 완료되고 Callable 비동기 처리가 시작되는 시점에 SecurityContext를 확보합니다.

따라서 다음 순서를 구분해야 합니다.

```text
인터셉터 등록
      |
      v
사용자 인증
      |
      v
SecurityContext 설정
      |
      v
Callable 반환
      |
      v
SecurityContext 확보
      |
      v
Worker Thread에 전달
```

이 순서를 이해하면 필터가 아직 발생하지 않은 비동기 작업의 인증 정보를 어떻게 전달할 수 있는지 설명할 수 있습니다.

---

#### 4. ThreadLocal 자체가 공유되는 것은 아니다

비동기 작업에서 동일한 SecurityContext를 조회할 수 있다고 해서 두 스레드가 하나의 ThreadLocal 저장 공간을 공유하는 것은 아닙니다.

각 스레드에는 별도의 ThreadLocal 저장 공간이 존재합니다.

Spring Security는 필요한 SecurityContext를 작업 스레드에 설정합니다.

또한 동일한 SecurityContext 객체를 참조할 수 있으므로, 여러 스레드에서 해당 객체의 인증 상태를 변경하는 작업은 신중하게 설계해야 합니다.

특히 Authentication을 변경하거나 SecurityContext를 공유하는 작업에서는 동시성 문제를 고려해야 합니다.

---

#### 5. 작업 종료 후 SecurityContext 정리가 중요하다

Spring Security는 비동기 작업이 완료된 뒤 해당 스레드의 SecurityContext를 정리합니다.

이는 스레드 풀 환경에서 중요합니다.

예를 들어 다음과 같은 실행 구조를 생각할 수 있습니다.

```text
Worker Thread 1
       |
       +-- user01 작업
       |
       +-- user02 작업
       |
       +-- user03 작업
```

각 작업이 종료된 뒤 이전 사용자의 인증 정보가 남아 있다면 다른 사용자 요청에서 잘못된 Authentication을 참조할 위험이 있습니다.

따라서 작업마다 필요한 SecurityContext를 설정하고 정리하는 정책이 중요합니다.

이러한 이유로 비동기 환경에서 단순히 `SecurityContextHolder.setContext()`만 호출하는 코드를 작성하는 것은 신중해야 합니다.

직접 관리하는 경우에는 `try-finally`를 활용하여 정리하는 방식이 필요할 수 있습니다.

---

#### 6. Callable을 사용한다고 모든 성능 문제가 해결되지는 않는다

Callable을 사용하면 Servlet 요청 처리 스레드가 비동기 작업을 기다리는 동안 다른 요청을 처리할 수 있습니다.

하지만 실제 Callable 작업을 수행하는 Worker Thread도 서버의 자원입니다.

예를 들어 다음과 같은 작업이 있다고 가정하겠습니다.

```java
return () -> {

    Thread.sleep(10000);

    return "completed";
};
```

이 작업은 Servlet 요청 처리 스레드를 장시간 점유하지 않을 수 있습니다.

하지만 Callable을 실행하는 Worker Thread는 해당 시간 동안 점유될 수 있습니다.

따라서 Callable을 사용한다고 해서 모든 블로킹 작업이 논블로킹으로 전환되는 것은 아닙니다.

이를 비교하면 다음과 같습니다.

| 구분 | 동기 처리 | Callable 비동기 처리 |
|---|---|---|
| 요청 처리 스레드 | 작업 완료까지 점유 가능 | 비동기 작업 중 반환 가능 |
| 실제 비즈니스 작업 | 요청 스레드에서 수행 | 작업 스레드에서 수행 |
| 블로킹 작업 자체 | 블로킹 | 여전히 블로킹 가능 |
| HTTP 응답 | 동기적으로 생성 | 비동기 결과를 이용해 완료 |
| 주요 고려사항 | 요청 스레드 점유 | 작업 실행기 및 큐 관리 |

따라서 실제 운영 환경에서는 Worker Thread 수, 큐 크기, 작업 타임아웃 등을 함께 검토해야 합니다.

---

#### 7. 운영 환경에서는 AsyncTaskExecutor를 명확하게 구성한다

Spring MVC의 Callable 기반 작업은 AsyncTaskExecutor를 이용하여 실행됩니다.

실제 서비스에서는 실행기 설정을 명확하게 구성하는 것이 좋습니다.

예를 들어 다음과 같습니다.

```java
@Configuration
public class MvcAsyncConfig implements WebMvcConfigurer {

    private final AsyncTaskExecutor asyncTaskExecutor;

    public MvcAsyncConfig(
            @Qualifier("applicationTaskExecutor")
            AsyncTaskExecutor asyncTaskExecutor
    ) {

        this.asyncTaskExecutor = asyncTaskExecutor;
    }

    @Override
    public void configureAsyncSupport(
            AsyncSupportConfigurer configurer
    ) {

        configurer.setTaskExecutor(
                asyncTaskExecutor
        );

        configurer.setDefaultTimeout(
                10000L
        );
    }
}
```

필요한 주요 타입은 다음과 같습니다.

```java
org.springframework.core.task.AsyncTaskExecutor
```

```java
org.springframework.web.servlet.config.annotation.WebMvcConfigurer
```

```java
org.springframework.web.servlet.config.annotation.AsyncSupportConfigurer
```

이 구성에서는 Spring MVC 비동기 작업에 사용할 실행기와 타임아웃을 명시합니다.

실제 프로젝트에서는 Spring Boot가 자동으로 제공하는 실행기와 중복되지 않도록 구성을 확인해야 합니다.

또한 앞선 `DelegatingSecurityContextAsyncTaskExecutor`는 Spring MVC Callable에서 반드시 사용해야 하는 구성은 아닙니다.

Callable의 SecurityContext 자동 전파는 WebAsyncManager 통합으로 지원되기 때문입니다.

---

#### 8. @Async와 Callable은 비동기 실행 진입점이 다르다

두 방식은 모두 비동기 실행을 지원하지만 호출 구조가 다릅니다.

Callable은 Spring MVC가 Controller 반환값을 해석하여 비동기 처리를 시작합니다.

반면 @Async는 Spring의 메서드 실행 구조에서 비동기 작업을 제출합니다.

따라서 다음 두 코드는 동일한 내부 동작을 수행하지 않습니다.

```java
@GetMapping("/callable")
public Callable<String> callable() {

    return () -> "result";
}
```

```java
@Async
public CompletableFuture<String> execute() {

    return CompletableFuture.completedFuture(
            "result"
    );
}
```

이 차이 때문에 SecurityContext 전파 정책도 구분해야 합니다.

---

#### 9. DeferredResult에서는 필요한 정보만 명시적으로 전달할 수 있다

DeferredResult에서는 개발자가 작업 실행 스레드를 직접 관리할 수 있습니다.

이 경우 SecurityContext 전체를 전달하는 대신 필요한 사용자 식별자만 전달하는 방법도 고려할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@GetMapping("/deferred")
public DeferredResult<String> deferred() {

    Authentication authentication =
            SecurityContextHolder.getContext()
                    .getAuthentication();

    String userId = authentication.getName();

    DeferredResult<String> result =
            new DeferredResult<>(5000L);

    executor.execute(() -> {

        String response =
                orderService.processUserRequest(userId);

        result.setResult(response);
    });

    return result;
}
```

이 구조에서는 사용자 식별자를 최초 요청 스레드에서 확인하고, 비동기 작업에는 필요한 값만 전달합니다.

하지만 사용자 식별자를 전달했다고 해서 모든 인가 문제가 해결되는 것은 아닙니다.

비동기 작업에서 수행하는 작업이 민감한 데이터를 처리한다면 해당 작업의 권한 검증 정책도 명확하게 설계해야 합니다.

특히 비동기 메시지 기반 시스템에서는 SecurityContext 전체를 전달하는 것보다 필요한 식별자와 작업 정보를 명시적으로 전달하는 편이 적절할 수 있습니다.

---

#### 10. 비동기 작업의 타임아웃과 예외를 고려한다

Callable 작업이 오래 걸리거나 예외가 발생하는 상황도 고려해야 합니다.

예를 들어 다음과 같은 코드입니다.

```java
return () -> {

    Thread.sleep(30000);

    return "completed";
};
```

하지만 서버의 비동기 요청 타임아웃이 10초라면 작업이 완료되기 전에 HTTP 요청에 대한 타임아웃 처리가 시작될 수 있습니다.

이때 비동기 작업 스레드가 즉시 중단되는지 여부는 실행기와 작업의 취소 및 인터럽트 처리 방식 등에 따라 달라집니다.

또한 보안 컨텍스트의 정리 시점과 HTTP 요청의 완료 시점도 반드시 같지는 않습니다.

따라서 다음 항목을 함께 고려해야 합니다.

- 비동기 작업 타임아웃
- 작업 실행기의 스레드 및 큐 관리
- 작업 취소 및 인터럽트
- 예외 처리
- SecurityContext 정리
- 최종 HTTP 응답 상태

특히 외부 API 호출이나 DB 조회처럼 오래 걸릴 수 있는 작업에서는 각 작업 자체의 타임아웃도 별도로 설정하는 것이 좋습니다.

---

#### 11. SecurityContext가 전달되어도 사용자 권한이 자동으로 갱신되는 것은 아니다

예를 들어 사용자의 권한이 다음과 같다고 가정하겠습니다.

```text
username: user01
authority: ROLE_ADMIN
```

Callable 작업이 시작되기 전에 SecurityContext가 확보되었습니다.

그런데 비동기 작업이 실행되는 동안 해당 사용자의 관리자 권한이 서버에서 제거되었습니다.

이 경우 이미 확보한 Authentication에는 이전 권한 정보가 포함되어 있을 수 있습니다.

따라서 SecurityContext 전파는 현재 인증 상태를 다른 실행 스레드에서 사용할 수 있도록 하는 기능이지, 사용자 권한을 실시간으로 다시 조회하고 최신 상태로 갱신하는 기능은 아닙니다.

실시간 권한 변경 반영이 필요한 업무에서는 별도의 서버 측 권한 검증 정책이 필요할 수 있습니다.

---

#### 12. 비동기 작업에서 SecurityContext 전체가 필요하지 않을 수도 있다

모든 비동기 작업이 현재 사용자의 Authentication을 필요로 하는 것은 아닙니다.

예를 들어 다음과 같은 작업을 생각해 볼 수 있습니다.

```text
주문 완료 알림 발송

이메일 발송

통계 데이터 생성

파일 변환

외부 시스템 전송
```

이러한 작업에서는 전체 SecurityContext보다 사용자 ID, 주문 ID, 작업 ID 등의 정보만 필요한 경우가 많습니다.

따라서 다음 두 방식을 구분해야 합니다.

**SecurityContext 전파**

현재 사용자의 인증 정보가 실제로 필요한 작업에 적합합니다.

**필요한 식별자 명시적 전달**

비즈니스 작업에 필요한 최소한의 데이터만 전달할 수 있습니다.

실무에서는 후자의 방식이 서비스 간 결합도를 줄이는 데 유리할 수 있습니다.

---

### 실무 디버깅 방법

비동기 작업에서 SecurityContext가 정상적으로 전달되지 않는 문제가 발생했다고 가정하겠습니다.

이때 다음 순서로 확인할 수 있습니다.

#### 1. 필터 등록 여부 확인

먼저 SecurityFilterChain에 다음 필터가 존재하는지 확인합니다.

```java
WebAsyncManagerIntegrationFilter
```

Spring Security DEBUG 로그나 `FilterChainProxy` 디버깅으로 확인할 수 있습니다.

---

#### 2. WebAsyncManagerIntegrationFilter.doFilterInternal() 확인

다음 메서드에 Breakpoint를 설정합니다.

```java
doFilterInternal()
```

그리고 다음 객체를 확인합니다.

```java
WebAsyncManager asyncManager
```

여기서 현재 HTTP 요청에 연결된 WebAsyncManager가 조회되는지 확인합니다.

---

#### 3. Callable 인터셉터 등록 여부 확인

다음 메서드가 호출되는지 확인합니다.

```java
registerCallableInterceptor()
```

그리고 등록된 객체가 다음 타입인지 확인합니다.

```java
SecurityContextCallableProcessingInterceptor
```

---

#### 4. beforeConcurrentHandling() 확인

이 메서드에서는 현재 요청 스레드의 SecurityContext를 확인합니다.

여기서 올바른 Authentication이 존재하는지 확인해야 합니다.

만약 인증 정보가 없다면 실제 비동기 작업 이전에 인증이 정상적으로 완료되었는지 검토해야 합니다.

---

#### 5. preProcess() 확인

비동기 작업 스레드에서 다음 메서드가 호출되는지 확인합니다.

```java
preProcess()
```

이 시점에 SecurityContext가 현재 작업 스레드에 설정되는지 확인할 수 있습니다.

---

#### 6. Callable.call() 확인

마지막으로 실제 Callable 내부에서 다음 코드를 실행합니다.

```java
SecurityContextHolder.getContext()
        .getAuthentication();
```

정상적인 인증 정보를 조회할 수 있는지 확인합니다.

또한 스레드 이름을 출력하면 실제 실행 스레드의 차이를 확인하기 쉽습니다.

```java
Thread.currentThread().getName();
```

---

### 디버깅 체크리스트

| 순서 | 확인 대상 | 핵심 확인 사항 |
|---|---|---|
| 1 | FilterChainProxy | 올바른 SecurityFilterChain 선택 여부 |
| 2 | WebAsyncManagerIntegrationFilter | 필터 등록 및 실행 여부 |
| 3 | WebAsyncManager | 현재 요청의 비동기 관리자 조회 |
| 4 | registerCallableInterceptor | 인터셉터 등록 여부 |
| 5 | Authentication Filter | Authentication 정상 생성 여부 |
| 6 | beforeConcurrentHandling | SecurityContext 확보 여부 |
| 7 | preProcess | 작업 스레드에 SecurityContext 설정 여부 |
| 8 | Callable.call | 인증 정보 조회 여부 |
| 9 | postProcess | 작업 스레드의 SecurityContext 정리 여부 |
| 10 | ASYNC Dispatch | 비동기 결과를 이용한 응답 완료 여부 |

이러한 순서로 확인하면 문제가 필터 등록 단계에서 발생했는지, 인증 단계에서 발생했는지, 비동기 컨텍스트 전파 단계에서 발생했는지 구분할 수 있습니다.

---

### 주요 개념 비교

이번에 살펴본 핵심 구성요소를 비교하겠습니다.

| 구성요소 | 주요 책임 |
|---|---|
| SecurityContextHolder | 현재 실행 흐름에서 SecurityContext 접근 |
| SecurityContextHolderStrategy | SecurityContext 저장 및 조회 방식 제공 |
| ThreadLocal | 스레드별 데이터 보관 |
| WebAsyncManagerIntegrationFilter | Callable 인터셉터 등록 |
| WebAsyncManager | Spring MVC 비동기 요청 처리 관리 |
| SecurityContextCallableProcessingInterceptor | SecurityContext 확보, 설정, 정리 |
| Callable | 비동기 실행할 작업 정의 |
| AsyncTaskExecutor | 비동기 작업 실행 |
| DispatcherServlet | HTTP 요청 처리 및 비동기 결과 처리 |
| DeferredResult | 나중에 생성되는 결과를 HTTP 응답에 연결 |

이 구성요소들은 서로 다른 책임을 수행하지만, Spring MVC의 Callable 기반 비동기 처리 과정에서 협력합니다.

---

### 정리

Spring Security는 기본적으로 ThreadLocal 전략을 사용하여 현재 실행 스레드의 SecurityContext를 관리합니다.

이러한 방식은 일반적인 Servlet 기반 동기 요청 처리에서 유용합니다.

하지만 Spring MVC에서 Callable을 반환하면 실제 비즈니스 로직이 별도의 스레드에서 실행될 수 있습니다.

이때 기본 ThreadLocal 전략만으로는 기존 요청 스레드의 SecurityContext를 새로운 스레드에서 자동으로 사용할 수 없습니다.

Spring Security는 이러한 문제를 해결하기 위해 WebAsyncManagerIntegrationFilter를 제공합니다.

이 필터는 다음 클래스를 상속합니다.

```java
OncePerRequestFilter
```

그리고 실제 `doFilterInternal()`에서 WebAsyncManager를 조회합니다.

```java
WebAsyncManager asyncManager =
        WebAsyncUtils.getAsyncManager(request);
```

이후 다음 인터셉터를 등록합니다.

```java
SecurityContextCallableProcessingInterceptor
```

등록 과정은 다음과 같습니다.

```java
asyncManager.registerCallableInterceptor(
        CALLABLE_INTERCEPTOR_KEY,
        interceptor
);
```

여기서 반드시 이해해야 할 점이 있습니다.

**WebAsyncManagerIntegrationFilter는 SecurityContext를 직접 다른 스레드로 복사하지 않습니다.**

비동기 인증 정보 전파를 담당할 인터셉터를 등록하는 역할을 수행합니다.

이후 Spring MVC가 Callable을 실행하는 과정에서 해당 인터셉터가 동작합니다.

핵심적인 메서드는 세 가지입니다.

```text
beforeConcurrentHandling()

→ 기존 요청 스레드의 SecurityContext 확보
```

```text
preProcess()

→ 비동기 작업 스레드에 SecurityContext 설정
```

```text
postProcess()

→ 비동기 작업 종료 후 SecurityContext 정리
```

전체 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP 요청"]
    B["WebAsyncManagerIntegrationFilter"]
    C["Callable 인터셉터 등록"]
    D["Authentication Filter"]
    E["SecurityContext 설정"]
    F["DispatcherServlet"]
    G["Controller에서 Callable 반환"]
    H["beforeConcurrentHandling"]
    I["SecurityContext 확보"]
    J["Worker Thread"]
    K["preProcess"]
    L["SecurityContext 설정"]
    M["Callable.call 실행"]
    N["postProcess"]
    O["SecurityContext 정리"]
    P["ASYNC Dispatch"]
    Q["HTTP 응답 완료"]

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
    N --> O
    O --> P
    P --> Q
```

이 과정에서 최초 요청 스레드와 Callable 작업 스레드는 서로 다를 수 있습니다.

하지만 Spring Security의 비동기 통합 기능 덕분에 동일한 사용자 인증 정보를 활용할 수 있습니다.

또한 작업 스레드에서 사용한 SecurityContext는 작업이 완료된 뒤 정리됩니다.

이러한 정리 작업은 스레드 풀을 사용하는 서버에서 인증 정보가 다른 요청에 영향을 주지 않도록 하는 데 중요합니다.

한편 WebAsyncManagerIntegrationFilter는 모든 비동기 실행을 자동으로 지원하는 기능은 아닙니다.

Spring MVC의 Callable을 중심으로 동작합니다.

따라서 다음과 같은 방식에서는 별도의 SecurityContext 전파 정책이 필요할 수 있습니다.

```text
@Async

CompletableFuture.supplyAsync()

ExecutorService

DeferredResult

new Thread()
```

이러한 작업에서는 DelegatingSecurityContext 계열의 실행 도구를 사용하거나, 필요한 사용자 식별자를 명시적으로 전달하는 방법을 고려할 수 있습니다.

마지막으로 비동기 처리를 도입할 때는 인증 정보 전달만 고려해서는 안 됩니다.

다음 요소를 함께 검토해야 합니다.

- 비동기 작업 실행기
- 스레드 풀 및 큐 크기
- 작업 타임아웃
- 예외 처리
- SecurityContext 정리
- 인증 정보의 공유 및 변경
- 사용자 권한 변경 반영 정책
- ASYNC Dispatch 과정
- HTTP 응답 완료 시점

이처럼 Spring Security의 비동기 통합 구조를 정확하게 이해하면 Callable 기반 API를 구현할 때 인증 정보가 사라지는 문제를 해결하고, 스레드 간 보안 컨텍스트를 보다 안전하게 관리할 수 있습니다.

#### 한 줄 요약

**WebAsyncManagerIntegrationFilter는 Spring MVC의 WebAsyncManager에 SecurityContextCallableProcessingInterceptor를 등록하는 필터이며, 인터셉터가 Callable 비동기 작업 실행 전후에 SecurityContext를 설정하고 정리함으로써 서로 다른 스레드에서도 기존 사용자 인증 정보를 사용할 수 있도록 지원한다.**
