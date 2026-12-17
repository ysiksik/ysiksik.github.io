---
layout: post
bigtitle: '스프링 시큐리티 내부 구조'
subtitle: 스프링 시큐리티 내부 구조 - 3. DelegatingFilterProxy, FilterChainProxy
date: '2026-12-17 00:00:03 +0900'
categories:
    - spring-security-internal-structure
comments: true


---

# 스프링 시큐리티 내부 구조 - 3. DelegatingFilterProxy, FilterChainProxy
[https://youtu.be/f4uNwHd3kUw?si=w-apVaNG7aagX5DI](https://youtu.be/f4uNwHd3kUw?si=w-apVaNG7aagX5DI)

# 스프링 시큐리티 내부 구조 - 3. DelegatingFilterProxy, FilterChainProxy
{:toc}

---


### Spring Security 내부 구조 - DelegatingFilterProxy와 FilterChainProxy의 소스 코드 및 디버깅 분석

Spring Security는 Servlet Filter 기반으로 동작하는 보안 프레임워크입니다.

클라이언트가 HTTP 요청을 보내면 해당 요청은 Servlet Container에서 관리하는 Filter들을 통과하고, Spring MVC의 DispatcherServlet에 도달합니다.

Spring Security를 적용한 애플리케이션에서는 이 과정에 Spring Security의 보안 필터들이 추가됩니다.

이때 중요한 역할을 수행하는 구성요소가 다음 두 클래스입니다.

**`DelegatingFilterProxy`와 `FilterChainProxy`입니다.**

두 클래스는 이름이 비슷하지만 서로 다른 책임을 수행합니다.

`DelegatingFilterProxy`는 Servlet Container가 실행하는 Filter와 Spring ApplicationContext에서 관리하는 Filter Bean을 연결합니다.

반면 `FilterChainProxy`는 여러 `SecurityFilterChain` 중 현재 HTTP 요청에 적합한 체인을 선택하고, 해당 체인에 포함된 보안 필터를 실행하도록 관리합니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["Client"] --> B["Servlet Container"]

    B --> C["Servlet FilterChain"]

    C --> D["DelegatingFilterProxy"]

    D --> E["FilterChainProxy"]

    E --> F{"SecurityFilterChain 선택"}

    F --> G["SecurityFilterChain A"]
    F --> H["SecurityFilterChain B"]
    F --> I["SecurityFilterChain C"]

    G --> J["선택된 체인의 Security Filters"]
    H --> J
    I --> J

    J --> K["DispatcherServlet"]

    K --> L["Controller"]
```

이 구조에서 반드시 이해해야 할 부분이 있습니다.

**DelegatingFilterProxy는 어떤 SecurityFilterChain을 실행할지 직접 결정하지 않습니다.**

**FilterChainProxy 역시 사용자 인증을 위한 모든 비즈니스 로직을 직접 구현하지 않습니다.**

두 객체는 서로 다른 책임을 가지고 협력합니다.

DelegatingFilterProxy는 Spring이 관리하는 Filter에 요청 처리를 위임합니다.

FilterChainProxy는 요청에 적합한 SecurityFilterChain을 선택합니다.

실제 JWT 검증, 로그인 처리, CSRF 검증, 인가 등의 작업은 선택된 체인에 포함된 개별 Security Filter에서 수행됩니다.

이 관계를 이해하면 Spring Security가 HTTP 요청을 가로채는 시점부터 Controller에 도달하기까지의 과정을 더욱 정확하게 파악할 수 있습니다.

---

### 개념

#### 1. Spring Security의 Servlet 기반 요청 처리 구조

Spring Security를 사용하지 않는 일반적인 Spring MVC 애플리케이션에서는 다음과 같이 HTTP 요청이 처리됩니다.

```text
Client
   |
   v
Servlet Container
   |
   v
Servlet FilterChain
   |
   v
DispatcherServlet
   |
   v
Controller
```

Servlet Container는 Tomcat과 같은 WAS를 의미합니다.

Servlet Container는 HTTP 요청을 수신하고 등록된 Servlet Filter들을 실행합니다.

이후 DispatcherServlet을 통해 Spring MVC의 Controller가 호출됩니다.

Spring Security를 적용하면 기존 Servlet FilterChain에 Spring Security로 연결되는 진입점이 등록됩니다.

```text
Client
   |
   v
Servlet Container
   |
   v
Servlet FilterChain
   |
   v
DelegatingFilterProxy
   |
   v
FilterChainProxy
   |
   v
SecurityFilterChain
   |
   v
Security Filters
   |
   v
DispatcherServlet
   |
   v
Controller
```

이때 Spring Security의 보안 필터들은 일반적으로 Servlet Container에 각각 직접 등록되는 것이 아닙니다.

Servlet Container에는 Spring Security로 연결되는 `DelegatingFilterProxy`가 등록됩니다.

그리고 해당 프록시는 Spring ApplicationContext에 존재하는 `FilterChainProxy`에 요청 처리를 위임합니다.

FilterChainProxy는 다시 등록된 SecurityFilterChain을 이용해 실제 보안 필터들을 실행합니다.

이처럼 Servlet Container의 필터 실행 구조와 Spring Security 내부의 필터 관리 구조가 분리되어 있습니다.

#### 2. 두 개의 FilterChain을 구분해야 한다

Spring Security를 이해할 때 혼동하기 쉬운 부분은 FilterChain이라는 용어입니다.

다음 두 개념은 서로 다릅니다.

**첫 번째는 Servlet Container의 FilterChain입니다.**

```java
jakarta.servlet.FilterChain
```

Servlet Container가 관리하는 Filter들의 실행 흐름을 나타냅니다.

대표적인 메서드는 다음과 같습니다.

```java
filterChain.doFilter(request, response);
```

이 메서드를 호출하면 다음 Servlet Filter 또는 최종 Servlet으로 처리를 전달합니다.

**두 번째는 Spring Security의 SecurityFilterChain입니다.**

```java
org.springframework.security.web.SecurityFilterChain
```

이 인터페이스는 특정 HTTP 요청에 적용할 보안 필터 목록을 제공합니다.

대표적인 메서드는 다음과 같습니다.

```java
boolean matches(HttpServletRequest request);
```

```java
List<Filter> getFilters();
```

두 개념을 비교하면 다음과 같습니다.

| 구분 | Servlet FilterChain | SecurityFilterChain |
|---|---|---|
| 소속 | Jakarta Servlet API | Spring Security |
| 주요 역할 | Servlet Filter 실행 연결 | 보안 필터 목록 제공 |
| 관리 주체 | Servlet Container | FilterChainProxy |
| 주요 메서드 | `doFilter()` | `matches()`, `getFilters()` |
| 적용 범위 | Servlet 요청 처리 | Spring Security 인증·인가 |
| 요청별 선택 | Servlet Filter 매핑에 따름 | RequestMatcher에 따름 |

이 차이를 이해하면 Spring Security의 내부 요청 흐름을 더욱 명확하게 분석할 수 있습니다.

---

### 왜 사용하는가?

#### 1. Servlet Container와 Spring Container의 관리 체계가 다르기 때문

Servlet Container와 Spring Container는 서로 다른 책임을 가집니다.

Servlet Container는 Servlet과 Filter를 실행하고 생명주기를 관리합니다.

Spring Container는 Spring Bean의 생성, 의존성 주입, 초기화 등을 관리합니다.

예를 들어 다음과 같은 Spring Bean이 존재한다고 가정하겠습니다.

```java
@Service
public class AuthenticationService {

    public boolean authenticate(
            String username,
            String password
    ) {

        // 사용자 인증 처리
        return true;
    }
}
```

이 클래스는 Spring ApplicationContext에서 관리합니다.

반면 Servlet Filter는 Servlet Container의 실행 구조에 속합니다.

그렇다면 Servlet Container에서 실행되는 Filter가 Spring Bean을 이용하려면 어떻게 해야 할까요?

이 두 영역을 연결하기 위한 방법이 필요합니다.

Spring Security에서는 이러한 연결을 위해 `DelegatingFilterProxy`를 사용합니다.

```mermaid
flowchart LR
    subgraph WAS["Servlet Container"]
        A["Servlet FilterChain"]
        B["DelegatingFilterProxy"]

        A --> B
    end

    subgraph SPRING["Spring ApplicationContext"]
        C["FilterChainProxy"]
        D["SecurityFilterChain"]
        E["Security Filters"]

        C --> D
        D --> E
    end

    B --> C
```

DelegatingFilterProxy는 Servlet Container에 등록되는 Filter입니다.

하지만 실제 처리 대상은 Spring이 관리하는 Filter Bean입니다.

이러한 구조를 이용하면 Servlet 표준을 유지하면서도 Spring의 Bean 관리 기능을 활용할 수 있습니다.

#### 2. 보안 필터를 독립적으로 관리하기 위해

Spring Security에서는 다양한 보안 기능이 필요합니다.

예를 들어 다음과 같습니다.

```text
SecurityContext 관리

CSRF 검증

로그아웃

로그인 인증

JWT 검증

익명 사용자 처리

인가 처리
```

이러한 기능을 하나의 거대한 Filter에 구현하면 유지보수가 어려워질 수 있습니다.

따라서 Spring Security는 보안 기능별로 필터를 분리합니다.

```text
SecurityContextHolderFilter

CsrfFilter

LogoutFilter

UsernamePasswordAuthenticationFilter

AnonymousAuthenticationFilter

AuthorizationFilter
```

그리고 이러한 필터들을 SecurityFilterChain으로 구성합니다.

FilterChainProxy는 등록된 SecurityFilterChain을 관리하고, 현재 요청에 맞는 체인을 실행합니다.

이러한 역할 분리 덕분에 Spring Security는 여러 인증 방식을 지원하면서도 공통적인 요청 처리 구조를 유지할 수 있습니다.

---

### DelegatingFilterProxy

#### 1. DelegatingFilterProxy란?

`DelegatingFilterProxy`는 Spring Framework가 제공하는 클래스입니다.

패키지는 다음과 같습니다.

```java
org.springframework.web.filter.DelegatingFilterProxy
```

이 클래스의 핵심 역할은 Servlet Filter로 실행되면서 실제 작업을 Spring Bean에 위임하는 것입니다.

예를 들어 Servlet Container에서 다음과 같은 Filter가 호출되었다고 가정하겠습니다.

```java
DelegatingFilterProxy
```

DelegatingFilterProxy는 Spring ApplicationContext에서 대상 Filter Bean을 찾습니다.

그리고 해당 Bean의 `doFilter()`를 호출합니다.

Spring Security에서는 일반적으로 다음 이름의 Bean이 위임 대상입니다.

```text
springSecurityFilterChain
```

이 Bean은 일반적으로 `FilterChainProxy`입니다.

전체 구조는 다음과 같습니다.

```text
Servlet Container
        |
        v
DelegatingFilterProxy
        |
        v
targetBeanName
        |
        v
springSecurityFilterChain
        |
        v
FilterChainProxy
```

여기서 중요한 점은 `springSecurityFilterChain`이 **클래스 이름이 아니라 Spring Bean의 이름**이라는 사실입니다.

그리고 해당 Bean이 보유한 여러 SecurityFilterChain 중 하나가 현재 HTTP 요청에 적용됩니다.

#### 2. DelegatingFilterProxy의 핵심 책임

DelegatingFilterProxy가 수행하는 작업을 정리하면 다음과 같습니다.

| 단계 | 수행 작업 |
|---|---|
| 1 | Servlet Container에서 Filter 실행 |
| 2 | 위임 대상 Spring Bean 확인 |
| 3 | 대상 Filter Bean 조회 |
| 4 | 대상 Filter의 `doFilter()` 호출 |
| 5 | 대상 Filter의 처리 결과 반환 |

이를 단순화한 의사 코드로 표현하면 다음과 같습니다.

```java
public void doFilter(
        ServletRequest request,
        ServletResponse response,
        FilterChain filterChain
) throws IOException, ServletException {

    // Spring ApplicationContext에서
    // 위임 대상 Filter Bean 조회
    Filter delegate = resolveDelegate();

    // 실제 Filter에 요청 처리 위임
    delegate.doFilter(
            request,
            response,
            filterChain
    );
}
```

이 코드는 내부 구조를 이해하기 위한 의사 코드입니다.

실제 DelegatingFilterProxy에서는 WebApplicationContext 확인, 대상 Bean 초기화, 위임 객체 관리 등 추가적인 작업이 수행됩니다.

하지만 핵심 원리는 동일합니다.

**DelegatingFilterProxy는 직접 인증을 수행하는 것이 아니라 인증을 수행할 수 있는 Spring Security 필터 구조에 요청 처리를 위임합니다.**

---

### SecurityFilterAutoConfiguration

#### 1. DelegatingFilterProxy는 어떻게 등록될까?

Spring Boot에서 Spring Security 의존성을 추가하면 일반적으로 별도의 Servlet Filter 등록 코드를 작성하지 않아도 Spring Security가 동작합니다.

예를 들어 다음 의존성을 추가했다고 가정하겠습니다.

```groovy
dependencies {

    implementation(
        'org.springframework.boot:spring-boot-starter-security'
    )
}
```

그런데 개발자가 다음 코드를 직접 작성하지 않았다고 가정하겠습니다.

```java
@Bean
public FilterRegistrationBean<?> registration() {

    // Spring Security Filter 등록
}
```

그럼에도 Spring Security의 보안 필터가 실행됩니다.

왜 그럴까요?

Spring Boot가 제공하는 **자동 설정(Auto-configuration)** 기능 때문입니다.

Spring Boot 3.2.x에서는 다음 클래스를 통해 Spring Security의 Servlet Filter 등록 과정을 확인할 수 있습니다.

```java
SecurityFilterAutoConfiguration
```

해당 클래스의 패키지는 다음과 같습니다.

```java
org.springframework.boot.autoconfigure.security.servlet
```

이 클래스는 Spring Security의 필터 진입점을 Servlet Container에 등록하는 자동 설정을 담당합니다.

#### 2. SecurityFilterAutoConfiguration의 역할

Spring Boot 3.2.x의 핵심적인 구현 형태를 단순화하면 다음과 같습니다.

```java
@AutoConfiguration(
        after = SecurityAutoConfiguration.class
)
@ConditionalOnWebApplication(
        type = ConditionalOnWebApplication.Type.SERVLET
)
public class SecurityFilterAutoConfiguration {

    private static final String DEFAULT_FILTER_NAME =
            "springSecurityFilterChain";

    @Bean
    @ConditionalOnBean(
            name = DEFAULT_FILTER_NAME
    )
    public DelegatingFilterProxyRegistrationBean
            securityFilterChainRegistration(
                    SecurityProperties securityProperties
            ) {

        DelegatingFilterProxyRegistrationBean registration =
                new DelegatingFilterProxyRegistrationBean(
                        DEFAULT_FILTER_NAME
                );

        registration.setOrder(
                securityProperties.getFilter().getOrder()
        );

        return registration;
    }
}
```

위 코드는 주요 역할을 이해하기 위해 일부 조건과 설정을 생략한 형태입니다.

실제 구현에는 Servlet 관련 클래스 존재 여부, DispatcherType 설정 등의 조건과 추가 설정이 포함됩니다.

여기서 중요한 부분은 다음 코드입니다.

```java
new DelegatingFilterProxyRegistrationBean(
        DEFAULT_FILTER_NAME
);
```

이 코드는 Spring Bean의 이름을 지정하여 DelegatingFilterProxy를 등록할 수 있도록 구성합니다.

이때 지정되는 이름은 다음과 같습니다.

```text
springSecurityFilterChain
```

즉, 다음 관계가 형성됩니다.

```text
SecurityFilterAutoConfiguration
           |
           v
DelegatingFilterProxyRegistrationBean
           |
           v
DelegatingFilterProxy 등록
           |
           v
springSecurityFilterChain Bean에 위임
```

#### 3. DelegatingFilterProxyRegistrationBean이란?

`DelegatingFilterProxyRegistrationBean`은 Spring Boot에서 제공하는 Servlet Filter 등록용 클래스입니다.

Spring Boot 3.2.x에서는 다음 패키지에 위치합니다.

```java
org.springframework.boot.web.servlet.DelegatingFilterProxyRegistrationBean
```

이 클래스는 Spring Bean을 대상으로 하는 DelegatingFilterProxy를 Servlet Container에 등록하기 위한 기능을 제공합니다.

일반적인 Servlet Filter 등록에서는 다음과 같은 구성을 사용할 수 있습니다.

```java
FilterRegistrationBean<MyFilter>
```

반면 DelegatingFilterProxy를 등록할 때는 다음 클래스를 사용할 수 있습니다.

```java
DelegatingFilterProxyRegistrationBean
```

두 클래스의 차이는 다음과 같습니다.

| 구분 | FilterRegistrationBean | DelegatingFilterProxyRegistrationBean |
|---|---|---|
| 목적 | 일반 Servlet Filter 등록 | Spring Bean에 위임하는 Filter 등록 |
| 등록 대상 | Filter 인스턴스 | 위임할 Filter Bean의 이름 |
| 대표적인 활용 | 로깅, 요청 전처리 | Spring Security 진입점 |
| Spring Bean 연결 | 구성 방식에 따라 다름 | 이름을 기준으로 위임 |

Spring Security에서 이러한 구성을 사용하는 이유는 Servlet Container의 Filter 실행 구조와 Spring의 Bean 관리 구조를 연결하기 위해서입니다.

#### 4. DEFAULT_FILTER_NAME의 의미

자동 설정 클래스에서는 다음 상수를 사용합니다.

```java
DEFAULT_FILTER_NAME
```

이 상수는 일반적으로 다음 값을 가리킵니다.

```text
springSecurityFilterChain
```

이 이름이 중요한 이유는 DelegatingFilterProxy가 위임할 Spring Bean을 식별하기 때문입니다.

예를 들어 다음과 같은 관계입니다.

```text
DelegatingFilterProxy
    |
    +-- targetBeanName
            |
            v
    springSecurityFilterChain
            |
            v
    FilterChainProxy
```

여기서 한 가지 더 구분해야 할 부분이 있습니다.

`springSecurityFilterChain`이라는 이름은 개별 `SecurityFilterChain` Bean의 이름이 아닙니다.

**여러 SecurityFilterChain을 관리하는 Spring Security 진입 Filter Bean의 이름**입니다.

일반적인 Servlet 환경에서 해당 Bean의 실제 객체는 FilterChainProxy입니다.

---

### SecurityFilterAutoConfiguration과 WebSecurityConfiguration의 차이

Spring Security 내부 구조를 분석할 때 다음 두 클래스를 구분해야 합니다.

```java
SecurityFilterAutoConfiguration
```

```java
WebSecurityConfiguration
```

이름이 비슷하지만 책임이 다릅니다.

`SecurityFilterAutoConfiguration`은 Spring Boot가 제공하는 자동 설정으로, Spring Security Filter를 Servlet Container에 등록하는 역할을 담당합니다.

반면 `WebSecurityConfiguration`은 Spring Security 자체의 보안 설정을 구성하고 `springSecurityFilterChain` Bean을 생성하는 과정에 관여합니다.

이를 다음과 같이 표현할 수 있습니다.

```mermaid
flowchart TD
    A["Spring Security 설정"]

    A --> B["WebSecurityConfiguration"]

    B --> C["springSecurityFilterChain Bean"]

    C --> D["FilterChainProxy"]

    E["Spring Boot 자동 설정"]

    E --> F["SecurityFilterAutoConfiguration"]

    F --> G["DelegatingFilterProxyRegistrationBean"]

    G --> H["Servlet Container에 DelegatingFilterProxy 등록"]

    H --> I["Bean 이름으로 위임"]

    I --> C
```

두 클래스의 책임을 비교하면 다음과 같습니다.

| 구분 | SecurityFilterAutoConfiguration | WebSecurityConfiguration |
|---|---|---|
| 소속 | Spring Boot | Spring Security |
| 주요 목적 | Servlet Filter 등록 | Spring Security 웹 보안 구성 |
| 핵심 대상 | DelegatingFilterProxy | FilterChainProxy |
| Bean 연결 | 이름으로 위임 대상 지정 | Spring Security 필터 체인 구성 |
| 중요한 결과 | Servlet 요청 진입점 등록 | `springSecurityFilterChain` Bean 제공 |

이러한 역할 분리는 Spring Boot의 자동 설정 구조와 Spring Security의 실제 실행 구조를 구분하는 데 도움이 됩니다.

---

### DelegatingFilterProxy의 내부 동작 분석

#### 1. DelegatingFilterProxy의 doFilter()

DelegatingFilterProxy의 내부에서 가장 중요한 메서드는 `doFilter()`입니다.

이 메서드는 Servlet Container가 HTTP 요청을 처리할 때 호출합니다.

Spring Framework 6.1.x의 구조를 기준으로 설명하면 내부 흐름은 다음과 같습니다.

```text
doFilter()
    |
    v
위임 대상 Filter 확인
    |
    v
delegate가 초기화되었는가?
    |
    +-- No
    |     |
    |     v
    |   WebApplicationContext 조회
    |     |
    |     v
    |   대상 Filter Bean 조회
    |     |
    |     v
    |   delegate 설정
    |
    +-- Yes
          |
          v
invokeDelegate()
          |
          v
delegate.doFilter()
```

여기서 중요한 객체는 다음과 같습니다.

```java
Filter delegate
```

이 객체는 실제 요청 처리를 수행할 Spring Bean입니다.

Spring Security 환경에서는 일반적으로 FilterChainProxy가 됩니다.

#### 2. invokeDelegate()란?

`DelegatingFilterProxy`에는 다음과 같은 메서드가 존재합니다.

```java
invokeDelegate()
```

이 메서드는 실제 위임 대상 Filter의 `doFilter()`를 호출하는 역할을 담당합니다.

핵심 구조는 다음과 같습니다.

```java
protected void invokeDelegate(
        Filter delegate,
        ServletRequest request,
        ServletResponse response,
        FilterChain filterChain
) throws ServletException, IOException {

    delegate.doFilter(
            request,
            response,
            filterChain
    );
}
```

위 코드는 Spring Framework 6.1.x의 핵심 동작을 보여줍니다.

여기서 주목해야 할 부분은 다음과 같습니다.

```java
delegate.doFilter(
        request,
        response,
        filterChain
);
```

이 한 줄에서 Servlet Container로부터 전달받은 HTTP 요청의 처리가 실제 Spring Bean으로 위임됩니다.

Spring Security 환경이라면 이 `delegate`가 일반적으로 FilterChainProxy입니다.

따라서 호출 관계는 다음과 같습니다.

```mermaid
sequenceDiagram
    participant T as Tomcat
    participant D as DelegatingFilterProxy
    participant S as Spring ApplicationContext
    participant P as FilterChainProxy

    T->>D: doFilter(request, response, chain)

    D->>D: delegate 확인

    alt delegate 미초기화
        D->>S: 대상 Filter Bean 조회
        S-->>D: FilterChainProxy
    end

    D->>P: invokeDelegate 내부에서 doFilter 호출

    P->>P: SecurityFilterChain 선택 및 실행
```

이 구조를 이해하면 Spring Security가 Servlet Container와 연결되는 실제 메서드 호출 지점을 확인할 수 있습니다.

---

### IntelliJ에서 DelegatingFilterProxy 디버깅

실제 실행 과정에서 DelegatingFilterProxy와 FilterChainProxy가 연결되는지 확인해 보겠습니다.

#### 1. Spring Security 의존성이 포함된 프로젝트 준비

먼저 Spring Boot 프로젝트에 Spring Security 의존성이 있어야 합니다.

```groovy
dependencies {

    implementation 'org.springframework.boot:spring-boot-starter-web'

    implementation 'org.springframework.boot:spring-boot-starter-security'
}
```

Spring Security가 기본 보안 설정으로 동작하는 환경을 사용하면 됩니다.

별도의 사용자 정의 JWTFilter나 복잡한 인증 기능이 없어도 됩니다.

오히려 초기에는 기본적인 보안 설정만 존재하는 환경에서 내부 객체를 확인하는 편이 이해하기 쉽습니다.

#### 2. SecurityFilterAutoConfiguration 검색

IntelliJ에서 클래스 검색 기능을 사용합니다.

일반적으로 Shift 키를 두 번 누르면 Search Everywhere를 실행할 수 있습니다.

검색창에 다음 클래스 이름을 입력합니다.

```text
SecurityFilterAutoConfiguration
```

클래스를 열면 Spring Boot가 제공하는 자동 설정 코드를 확인할 수 있습니다.

여기서 다음 메서드를 찾습니다.

```java
securityFilterChainRegistration()
```

해당 메서드에서는 DelegatingFilterProxyRegistrationBean을 생성합니다.

```java
new DelegatingFilterProxyRegistrationBean(
        DEFAULT_FILTER_NAME
);
```

그리고 등록할 Filter의 실행 순서 등도 설정합니다.

이 과정을 통해 Spring Security의 진입 Filter가 어떤 자동 설정에 의해 등록되는지 확인할 수 있습니다.

#### 3. DelegatingFilterProxy 검색

다시 다음 클래스를 검색합니다.

```text
DelegatingFilterProxy
```

이 클래스는 Spring Framework에서 제공하는 클래스입니다.

클래스를 열면 다음 메서드를 찾을 수 있습니다.

```java
doFilter()
```

Spring Framework 6.1.x에서는 이 메서드 내부에서 위임 대상 Filter를 확인한 뒤 다음 메서드를 호출하는 부분을 확인할 수 있습니다.

```java
invokeDelegate(
        delegateToUse,
        request,
        response,
        filterChain
);
```

이 부분이 중요한 디버깅 지점입니다.

#### 4. Breakpoint 설정

`invokeDelegate()`가 호출되는 위치에 Breakpoint를 설정합니다.

예를 들어 다음 코드입니다.

```java
invokeDelegate(
        delegateToUse,
        request,
        response,
        filterChain
);
```

IntelliJ에서 해당 코드 줄의 왼쪽 여백을 클릭하면 Breakpoint를 설정할 수 있습니다.

이후 Spring Boot 애플리케이션을 Debug 모드로 실행합니다.

#### 5. HTTP 요청 전송

애플리케이션이 실행되었다면 브라우저 또는 HTTP 클라이언트에서 다음 주소로 요청을 보냅니다.

```text
http://localhost:8080
```

Spring Security가 활성화되어 있다면 해당 요청은 DelegatingFilterProxy를 통과할 수 있습니다.

Breakpoint가 설정된 위치에 도달하면 실행이 일시 중단됩니다.

이제 IntelliJ의 Variables 영역에서 실제 객체를 확인할 수 있습니다.

#### 6. delegate 객체 확인

디버거에서 다음 변수를 확인합니다.

```java
delegateToUse
```

이 변수에는 위임 대상 Filter가 들어 있습니다.

Spring Security 환경에서는 일반적으로 다음 클래스의 인스턴스를 확인할 수 있습니다.

```java
FilterChainProxy
```

다음과 같은 관계를 디버거에서 직접 확인하는 것입니다.

```text
DelegatingFilterProxy
        |
        v
delegateToUse
        |
        v
FilterChainProxy
```

이를 통해 DelegatingFilterProxy가 실제로 Spring Security의 FilterChainProxy에 요청 처리를 위임한다는 사실을 확인할 수 있습니다.

#### 7. Spring Bean 이름 확인

DelegatingFilterProxy 내부에서는 위임 대상 Bean의 이름도 확인할 수 있습니다.

일반적으로 다음 값입니다.

```text
springSecurityFilterChain
```

따라서 디버깅 과정에서 다음 세 요소를 연결하여 확인할 수 있습니다.

```text
targetBeanName

springSecurityFilterChain

FilterChainProxy
```

이 세 가지가 연결되는 과정을 이해하면 Spring Boot의 자동 설정에서 시작된 Servlet Filter 등록이 실제 Spring Security 객체 호출로 이어지는 구조를 확인할 수 있습니다.

---

### FilterChainProxy

#### 1. FilterChainProxy란?

`FilterChainProxy`는 Spring Security가 제공하는 핵심 Servlet Filter입니다.

패키지는 다음과 같습니다.

```java
org.springframework.security.web.FilterChainProxy
```

FilterChainProxy의 주요 역할은 등록된 SecurityFilterChain을 관리하고, 현재 요청과 일치하는 체인을 선택하여 실행하는 것입니다.

FilterChainProxy는 하나 이상의 SecurityFilterChain을 보유할 수 있습니다.

```text
FilterChainProxy
       |
       +-- SecurityFilterChain 1
       |
       +-- SecurityFilterChain 2
       |
       +-- SecurityFilterChain 3
```

각 SecurityFilterChain은 자신에게 적용할 RequestMatcher와 Security Filter 목록을 가집니다.

```text
SecurityFilterChain
       |
       +-- RequestMatcher
       |
       +-- Security Filter 1
       |
       +-- Security Filter 2
       |
       +-- Security Filter 3
```

이때 FilterChainProxy는 모든 SecurityFilterChain을 실행하지 않습니다.

현재 요청에 일치하는 체인을 선택합니다.

#### 2. FilterChainProxy의 주요 필드

Spring Security 6.2.x의 FilterChainProxy 내부에는 다음과 같은 필드가 존재합니다.

```java
private List<SecurityFilterChain> filterChains;
```

실제 선언에는 추가적인 수식어나 구현상의 세부사항이 포함될 수 있지만, 핵심 자료구조는 `List<SecurityFilterChain>`입니다.

이 필드에는 Spring Security가 구성한 SecurityFilterChain들이 저장됩니다.

예를 들어 다음과 같습니다.

```text
filterChains
    |
    +-- [0] SecurityFilterChain A
    |
    +-- [1] SecurityFilterChain B
    |
    +-- [2] SecurityFilterChain C
```

요청이 들어오면 FilterChainProxy는 이 목록을 순서대로 확인합니다.

그리고 현재 HTTP 요청과 일치하는 SecurityFilterChain을 찾습니다.

#### 3. SecurityFilterChain 내부 구조

SecurityFilterChain은 다음 두 가지 요소를 중심으로 구성됩니다.

첫 번째는 요청에 대한 매칭 조건입니다.

```java
RequestMatcher
```

두 번째는 요청에 적용할 보안 필터 목록입니다.

```java
List<Filter>
```

이 구조를 인터페이스 수준에서 보면 다음과 같습니다.

```java
public interface SecurityFilterChain {

    boolean matches(
            HttpServletRequest request
    );

    List<Filter> getFilters();
}
```

`matches()`는 해당 SecurityFilterChain이 현재 요청에 적용되는지 판단합니다.

`getFilters()`는 해당 체인에 포함된 보안 필터 목록을 반환합니다.

따라서 FilterChainProxy는 두 메서드를 이용하여 보안 필터를 선택할 수 있습니다.

---

### FilterChainProxy의 getFilters() 분석

#### 1. getFilters()의 역할

FilterChainProxy에서는 현재 요청에 적용할 보안 필터 목록을 결정하는 과정이 필요합니다.

이를 위해 내부적으로 다음 메서드를 사용할 수 있습니다.

```java
getFilters(HttpServletRequest request)
```

이 메서드는 현재 HTTP 요청과 일치하는 SecurityFilterChain을 찾고 해당 체인의 필터 목록을 반환합니다.

Spring Security 6.2.x의 핵심 동작을 이해하기 쉽게 표현하면 다음과 같습니다.

```java
private List<Filter> getFilters(
        HttpServletRequest request
) {

    for (SecurityFilterChain chain : filterChains) {

        if (chain.matches(request)) {

            return chain.getFilters();
        }
    }

    return null;
}
```

이 코드는 주요 동작을 보여주는 형태입니다.

실제 내부 구현에는 로깅 등의 추가 코드가 존재할 수 있습니다.

중요한 부분은 다음 두 가지입니다.

```java
chain.matches(request)
```

```java
return chain.getFilters();
```

첫 번째 코드는 현재 요청이 해당 SecurityFilterChain에 적용되는지 확인합니다.

두 번째 코드는 일치하는 체인의 필터 목록을 반환합니다.

#### 2. 처음 일치하는 체인만 선택한다

다음과 같은 SecurityFilterChain이 등록되어 있다고 가정하겠습니다.

```text
SecurityFilterChain A

/api/**
```

```text
SecurityFilterChain B

/admin/**
```

```text
SecurityFilterChain C

/**
```

이제 다음 요청이 들어옵니다.

```http
GET /api/users HTTP/1.1
Host: localhost:8080
```

FilterChainProxy는 등록된 체인을 순서대로 확인합니다.

```text
SecurityFilterChain A

/api/**

→ 일치
```

첫 번째 체인이 일치했으므로 다음 코드를 실행합니다.

```java
return chain.getFilters();
```

이후 다른 SecurityFilterChain은 추가로 확인하지 않습니다.

따라서 SecurityFilterChain B와 C는 현재 요청에서 실행되지 않습니다.

이를 다음과 같이 표현할 수 있습니다.

```mermaid
flowchart TD
    A["GET /api/users"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain A 확인"]

    C --> D{"요청 일치?"}

    D -->|Yes| E["A.getFilters() 반환"]

    D -->|No| F["SecurityFilterChain B 확인"]

    F --> G{"요청 일치?"}

    G -->|Yes| H["B.getFilters() 반환"]

    G -->|No| I["다음 SecurityFilterChain 확인"]

    E --> J["선택된 보안 필터 실행"]
    H --> J
```

이 구조에서 중요한 점은 SecurityFilterChain의 등록 순서입니다.

보다 구체적인 요청 경로를 처리하는 체인이 모든 요청을 처리하는 체인보다 앞에 위치하도록 구성해야 할 수 있습니다.

예를 들어 다음과 같습니다.

```text
1순위: /api/**

2순위: /admin/**

3순위: /**
```

만약 모든 요청에 일치하는 `/**` 체인이 가장 먼저 배치되면 이후의 체인은 선택되지 않을 수 있습니다.

---

### FilterChainProxy가 선택한 필터는 어떻게 실행될까?

#### 1. 필터 목록 반환 이후의 과정

FilterChainProxy가 SecurityFilterChain을 선택했다고 가정하겠습니다.

선택된 체인에는 다음과 같은 필터들이 있습니다.

```text
SecurityContextHolderFilter

CsrfFilter

LogoutFilter

UsernamePasswordAuthenticationFilter

AnonymousAuthenticationFilter

ExceptionTranslationFilter

AuthorizationFilter
```

실제 필터의 종류는 설정에 따라 달라집니다.

FilterChainProxy는 선택된 목록을 이용하여 각 보안 필터를 순서대로 실행합니다.

개념적으로 다음과 같습니다.

```text
FilterChainProxy
       |
       v
getFilters(request)
       |
       v
List<Filter>
       |
       v
Security Filter 1
       |
       v
Security Filter 2
       |
       v
Security Filter 3
       |
       v
기존 Servlet FilterChain
       |
       v
DispatcherServlet
```

Spring Security 6.2.x에서는 `FilterChainDecorator`를 통해 선택된 필터 목록과 기존 Servlet FilterChain을 연결하는 구조를 확인할 수 있습니다.

핵심 개념은 다음과 같습니다.

```java
filterChainDecorator
        .decorate(originalChain, filters)
        .doFilter(request, response);
```

이 코드는 동작 원리를 표현한 것입니다.

실제 구현에서는 HttpFirewall로 감싼 요청과 응답, 체인 종료 처리 등 추가적인 작업이 수행됩니다.

중요한 점은 FilterChainProxy가 선택된 보안 필터들을 실행한 뒤 기존 Servlet FilterChain의 후속 처리가 진행되도록 연결한다는 것입니다.

#### 2. SecurityFilterChain과 FilterChainProxy의 관계

두 객체의 책임을 다시 비교하면 다음과 같습니다.

| 구성요소 | 주요 책임 |
|---|---|
| FilterChainProxy | 요청에 맞는 SecurityFilterChain 선택 |
| SecurityFilterChain | 적용 대상 및 보안 필터 목록 제공 |
| 개별 Security Filter | 인증·인가 등의 실제 보안 작업 수행 |

예를 들어 JWT 인증이 필요한 요청을 생각해 보겠습니다.

FilterChainProxy는 해당 요청에 적합한 SecurityFilterChain을 선택합니다.

해당 체인에 JWTFilter가 등록되어 있다면 JWTFilter가 실행됩니다.

JWTFilter는 Access Token을 검증합니다.

그리고 인증에 성공하면 Authentication 객체를 생성할 수 있습니다.

이후 인가 필터에서 해당 인증 정보를 이용하여 접근 권한을 판단할 수 있습니다.

```mermaid
flowchart TD
    A["API 요청"] --> B["FilterChainProxy"]

    B --> C["SecurityFilterChain 선택"]

    C --> D["JWTFilter"]

    D --> E["Access Token 검증"]

    E --> F["Authentication 생성"]

    F --> G["SecurityContext 등록"]

    G --> H["AuthorizationFilter"]

    H --> I{"접근 권한 존재?"}

    I -->|Yes| J["Controller 실행"]

    I -->|No| K["접근 거부"]
```

이러한 구조를 통해 Spring Security는 다양한 인증 방식을 동일한 필터 아키텍처 안에서 처리할 수 있습니다.

---

### IntelliJ에서 FilterChainProxy 디버깅

이번에는 실제 FilterChainProxy 내부에 등록된 SecurityFilterChain을 확인하겠습니다.

#### 1. FilterChainProxy 클래스 검색

IntelliJ에서 다음 클래스를 검색합니다.

```text
FilterChainProxy
```

패키지는 다음과 같습니다.

```java
org.springframework.security.web.FilterChainProxy
```

클래스를 열면 SecurityFilterChain을 관리하는 필드를 찾을 수 있습니다.

```java
filterChains
```

이 필드에는 등록된 SecurityFilterChain들이 저장되어 있습니다.

#### 2. getFilters() 메서드 확인

이후 다음 메서드를 찾습니다.

```java
getFilters(HttpServletRequest request)
```

Spring Security 6.2.x에서는 이 메서드 내부에서 SecurityFilterChain 목록을 순회하며 요청 매칭을 수행하는 부분을 확인할 수 있습니다.

다음과 같은 코드입니다.

```java
for (SecurityFilterChain chain : filterChains) {

    if (chain.matches(request)) {

        return chain.getFilters();
    }
}
```

해당 위치에 Breakpoint를 설정합니다.

#### 3. Debug 모드로 애플리케이션 실행

Spring Boot 애플리케이션을 Debug 모드로 실행합니다.

이후 다음 요청을 보냅니다.

```text
http://localhost:8080
```

HTTP 요청이 Spring Security에 도달하면 FilterChainProxy에서 실행이 일시 중단될 수 있습니다.

이제 Variables 영역을 확인합니다.

#### 4. filterChains 필드 확인

디버거에서 다음 필드를 확인합니다.

```java
filterChains
```

Spring Security 기본 설정만 존재하는 환경이라면 일반적으로 하나의 SecurityFilterChain이 등록된 모습을 확인할 수 있습니다.

예를 들어 다음과 같습니다.

```text
filterChains

size = 1
```

이 값은 FilterChainProxy 내부의 SecurityFilterChain 목록에 하나의 체인이 존재한다는 의미입니다.

**여기서 `size = 1`은 Security Filter가 한 개라는 뜻이 아닙니다.**

SecurityFilterChain 객체가 한 개라는 의미입니다.

해당 SecurityFilterChain 내부에는 여러 Security Filter가 등록되어 있을 수 있습니다.

이 차이를 반드시 구분해야 합니다.

#### 5. 첫 번째 SecurityFilterChain 확인

이제 `filterChains`의 첫 번째 요소를 확인합니다.

```text
filterChains[0]
```

기본 설정에서는 다음과 같은 객체를 확인할 수 있습니다.

```java
DefaultSecurityFilterChain
```

이 객체는 SecurityFilterChain의 대표적인 구현체입니다.

내부에는 다음 정보가 포함됩니다.

```text
requestMatcher

filters
```

`requestMatcher`는 어떤 요청에 적용되는지 결정합니다.

`filters`는 해당 체인에 등록된 보안 필터 목록입니다.

#### 6. RequestMatcher 확인

기본 보안 설정에서는 모든 요청에 일치하는 RequestMatcher가 등록된 모습을 확인할 수 있습니다.

개념적으로 다음과 같습니다.

```text
requestMatcher

AnyRequestMatcher
```

이 경우 해당 SecurityFilterChain은 일반적인 모든 HTTP 요청에 적용될 수 있습니다.

따라서 다음 요청이 들어와도 매칭될 수 있습니다.

```http
GET / HTTP/1.1
```

```http
GET /api/users HTTP/1.1
```

```http
POST /login HTTP/1.1
```

다만 실제 요청의 최종 처리 결과는 체인 내부에 등록된 보안 필터와 인가 정책에 따라 결정됩니다.

#### 7. Security Filter 목록 확인

이제 첫 번째 SecurityFilterChain의 필터 목록을 확인합니다.

```text
filterChains[0].filters
```

기본 설정에서는 여러 Security Filter가 등록되어 있을 수 있습니다.

예를 들어 다음과 같습니다.

```text
DisableEncodeUrlFilter

WebAsyncManagerIntegrationFilter

SecurityContextHolderFilter

HeaderWriterFilter

CsrfFilter

LogoutFilter

UsernamePasswordAuthenticationFilter

DefaultLoginPageGeneratingFilter

DefaultLogoutPageGeneratingFilter

BasicAuthenticationFilter

RequestCacheAwareFilter

SecurityContextHolderAwareRequestFilter

AnonymousAuthenticationFilter

ExceptionTranslationFilter

AuthorizationFilter
```

이 목록은 일반적인 기본 보안 설정에서 확인할 수 있는 예시입니다.

실제 목록은 Spring Security 버전과 활성화한 보안 기능에 따라 달라질 수 있습니다.

여기서 중요한 점은 필터 목록을 확인하면 현재 애플리케이션에 어떤 보안 기능이 활성화되어 있는지 파악할 수 있다는 것입니다.

예를 들어 `UsernamePasswordAuthenticationFilter`가 있다면 Form Login 관련 처리가 구성되어 있을 가능성이 있습니다.

`BasicAuthenticationFilter`가 있다면 HTTP Basic 인증 관련 처리가 구성되어 있음을 확인할 수 있습니다.

`AuthorizationFilter`는 요청의 접근 권한을 검사하는 역할을 담당합니다.

이처럼 런타임에 등록된 필터 목록을 확인하면 Spring Security 설정이 실제로 어떻게 반영되었는지 검증할 수 있습니다.

---

### 코드로 등록된 SecurityFilterChain 확인하기

디버거 외에도 Spring Security의 런타임 객체를 직접 확인하는 방법이 있습니다.

예를 들어 `FilterChainProxy`를 주입받아 등록된 SecurityFilterChain 목록을 출력할 수 있습니다.

다음 코드는 Spring Boot 3.x와 Spring Security 6.x의 일반적인 Servlet 기반 구성을 전제로 한 개발 환경용 예제입니다.

```java
package com.example.demo.config;

import jakarta.servlet.Filter;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.security.web.FilterChainProxy;
import org.springframework.security.web.SecurityFilterChain;

import java.util.List;

@Configuration
public class SecurityFilterInspector {

    @Bean
    public ApplicationRunner inspectSecurityFilterChains(
            @Qualifier("springSecurityFilterChain")
            FilterChainProxy filterChainProxy
    ) {

        return new ApplicationRunner() {

            @Override
            public void run(
                    ApplicationArguments args
            ) {

                List<SecurityFilterChain> chains =
                        filterChainProxy.getFilterChains();

                System.out.println(
                        "SecurityFilterChain count: "
                                + chains.size()
                );

                for (int i = 0; i < chains.size(); i++) {

                    SecurityFilterChain chain =
                            chains.get(i);

                    System.out.println(
                            "Chain [" + i + "]"
                    );

                    System.out.println(
                            "Matcher and chain: " + chain
                    );

                    for (Filter filter : chain.getFilters()) {

                        System.out.println(
                                "  - "
                                        + filter.getClass()
                                                .getSimpleName()
                        );
                    }
                }
            }
        };
    }
}
```

이 코드는 ApplicationRunner를 이용하여 애플리케이션 시작 이후 등록된 보안 필터 체인을 확인합니다.

실행 결과는 다음과 같은 형태가 될 수 있습니다.

```text
SecurityFilterChain count: 1

Chain [0]

Matcher and chain: DefaultSecurityFilterChain [...]

  - DisableEncodeUrlFilter
  - WebAsyncManagerIntegrationFilter
  - SecurityContextHolderFilter
  - HeaderWriterFilter
  - CsrfFilter
  - LogoutFilter
  - UsernamePasswordAuthenticationFilter
  - AnonymousAuthenticationFilter
  - ExceptionTranslationFilter
  - AuthorizationFilter
```

실제 결과는 보안 설정에 따라 달라집니다.

예를 들어 Form Login을 비활성화했다면 관련 필터가 포함되지 않을 수 있습니다.

또한 여러 SecurityFilterChain을 등록했다면 출력되는 체인 개수도 증가할 수 있습니다.

여기서 주의할 점이 있습니다.

이 코드는 디버깅과 구조 확인을 위한 예제입니다.

실제 운영 환경에서는 내부 필터 목록을 불필요하게 외부로 노출하지 않도록 관리해야 합니다.

---

### FilterChainProxy의 내부 실행 구조

#### 1. 전체 호출 관계

지금까지 확인한 내용을 실제 메서드 호출 관점에서 정리해 보겠습니다.

```text
Tomcat
   |
   v
DelegatingFilterProxy.doFilter()
   |
   v
DelegatingFilterProxy.invokeDelegate()
   |
   v
FilterChainProxy.doFilter()
   |
   v
FilterChainProxy 내부 요청 처리
   |
   v
getFilters(request)
   |
   v
SecurityFilterChain.matches(request)
   |
   v
SecurityFilterChain.getFilters()
   |
   v
선택된 Security Filter 실행
   |
   v
기존 Servlet FilterChain
   |
   v
DispatcherServlet
   |
   v
Controller
```

이 흐름에서 중요한 메서드는 다음 네 가지입니다.

| 메서드 | 주요 역할 |
|---|---|
| `DelegatingFilterProxy.doFilter()` | Servlet Filter 요청 수신 |
| `DelegatingFilterProxy.invokeDelegate()` | Spring Filter Bean 호출 |
| `FilterChainProxy.doFilter()` | Spring Security 필터 처리 진입 |
| `FilterChainProxy.getFilters()` | 현재 요청에 적용할 보안 필터 목록 선택 |

이 네 가지 메서드를 중심으로 디버깅하면 Spring Security의 외부 진입부터 내부 필터 선택까지의 흐름을 파악할 수 있습니다.

#### 2. Spring Container로 요청을 전달한다는 의미

이 구조를 이해할 때 자주 발생하는 오해가 있습니다.

다음과 같은 설명입니다.

```text
WAS
   |
   v
Spring Container
   |
   v
WAS
```

이 설명은 역할을 이해하기 위한 논리적인 표현입니다.

실제로 HTTP 요청이 별도의 서버로 전송되는 것은 아닙니다.

일반적인 Spring Boot Servlet 애플리케이션에서는 Tomcat과 Spring ApplicationContext가 같은 프로세스 안에서 동작합니다.

DelegatingFilterProxy는 Spring이 관리하는 객체의 메서드를 호출합니다.

즉, 실제로는 다음과 같은 Java 메서드 호출이 이루어지는 것입니다.

```java
delegate.doFilter(
        request,
        response,
        filterChain
);
```

따라서 요청이 다른 프로세스로 이동하거나 네트워크 통신이 발생하는 것은 아닙니다.

**Servlet Container가 호출한 Filter가 Spring Bean으로 관리되는 다른 Filter를 호출하는 구조**입니다.

이러한 차이를 이해하면 Spring Security의 아키텍처를 더욱 정확하게 설명할 수 있습니다.

---

### 구조

#### 1. Spring Security 자동 등록부터 요청 처리까지

Spring Boot 애플리케이션이 시작되면 Spring Security의 설정이 구성됩니다.

일반적인 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["Spring Boot Application 시작"]

    A --> B["Spring Security 관련 자동 설정"]

    B --> C["SecurityFilterAutoConfiguration"]

    C --> D["DelegatingFilterProxyRegistrationBean"]

    D --> E["Servlet Container에 DelegatingFilterProxy 등록"]

    B --> F["Spring Security 웹 보안 구성"]

    F --> G["springSecurityFilterChain Bean"]

    G --> H["FilterChainProxy"]

    I["HTTP 요청"] --> E

    E --> H

    H --> J["SecurityFilterChain 선택"]

    J --> K["Security Filters 실행"]

    K --> L["DispatcherServlet"]

    L --> M["Controller"]
```

여기서 Spring Boot의 자동 설정은 Servlet Filter 등록을 담당합니다.

Spring Security의 웹 보안 구성은 실제 보안 필터 체인을 생성합니다.

DelegatingFilterProxy는 두 영역을 연결합니다.

#### 2. HTTP 요청 처리 시퀀스

```mermaid
sequenceDiagram
    participant C as Client
    participant T as Tomcat
    participant D as DelegatingFilterProxy
    participant P as FilterChainProxy
    participant S as SecurityFilterChain
    participant F as Security Filters
    participant M as DispatcherServlet

    C->>T: HTTP Request

    T->>D: doFilter()

    D->>D: delegate 확인

    D->>P: invokeDelegate()에서 doFilter 호출

    P->>P: getFilters(request)

    loop 일치하는 체인 탐색
        P->>S: matches(request)
        S-->>P: true 또는 false
    end

    P->>S: 선택된 체인의 getFilters()

    S-->>P: List<Filter>

    P->>F: 보안 필터 실행

    alt 보안 검사 통과
        F->>M: 후속 처리
        M-->>F: 응답
        F-->>P: 처리 반환
        P-->>D: 처리 반환
        D-->>T: 처리 반환
        T-->>C: HTTP Response
    else 인증 또는 인가 실패
        F-->>P: 오류 처리
        P-->>D: 처리 반환
        D-->>T: 처리 반환
        T-->>C: HTTP Error Response
    end
```

이 구조에서 FilterChainProxy가 SecurityFilterChain을 선택한 뒤 실제 보안 필터를 실행한다는 점을 확인할 수 있습니다.

또한 정상적인 요청이라면 이후 Servlet FilterChain으로 실행이 이어지고 DispatcherServlet에 도달합니다.

반면 보안 처리 과정에서 요청을 거부하면 Controller가 실행되지 않을 수 있습니다.

---

### 실무에서의 활용

#### 1. Spring Security 의존성을 추가했는데 어떤 보안 필터가 등록되는지 확인한다

Spring Security 의존성을 추가하면 기본 보안 설정이 자동으로 적용될 수 있습니다.

하지만 어떤 필터가 실제로 등록되는지 확인하지 않으면 인증 오류가 발생했을 때 원인을 파악하기 어렵습니다.

따라서 다음 순서로 확인하는 것이 좋습니다.

```text
SecurityFilterAutoConfiguration
          |
          v
DelegatingFilterProxy 등록 여부
          |
          v
springSecurityFilterChain Bean 존재 여부
          |
          v
FilterChainProxy 확인
          |
          v
SecurityFilterChain 목록 확인
          |
          v
개별 Security Filter 확인
```

이 과정을 통해 보안 설정이 실제 런타임 구조에 어떻게 반영되었는지 파악할 수 있습니다.

#### 2. SecurityFilterChain 개수와 Security Filter 개수를 구분한다

디버거에서 다음 값이 표시되었다고 가정하겠습니다.

```text
filterChains.size() = 1
```

이것은 SecurityFilterChain이 하나 등록되었다는 의미입니다.

해당 체인 내부에는 여러 Security Filter가 존재할 수 있습니다.

```text
FilterChainProxy

filterChains.size() = 1
       |
       v
SecurityFilterChain [0]
       |
       +-- Filter A
       |
       +-- Filter B
       |
       +-- Filter C
       |
       +-- Filter D
```

따라서 체인 개수와 필터 개수를 혼동해서는 안 됩니다.

이 차이는 여러 SecurityFilterChain을 등록하는 구조를 분석할 때 특히 중요합니다.

#### 3. 사용자 정의 JWTFilter가 실행되지 않는 문제를 분석한다

JWTFilter를 구현하고 다음과 같이 등록했다고 가정하겠습니다.

```java
http.addFilterBefore(
        jwtFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

그런데 특정 API에서 JWTFilter가 실행되지 않습니다.

이때 JWTFilter에 Breakpoint를 설정하는 것만으로는 충분하지 않을 수 있습니다.

요청이 해당 필터가 등록된 SecurityFilterChain 자체를 통과하지 않을 수 있기 때문입니다.

따라서 FilterChainProxy에서 다음 사항을 확인해야 합니다.

```text
현재 요청 경로
       |
       v
어떤 SecurityFilterChain이 선택되었는가?
       |
       v
해당 체인의 filters 목록에 JWTFilter가 있는가?
       |
       v
실제 JWTFilter가 실행되었는가?
```

이러한 순서로 확인하면 사용자 정의 필터가 실행되지 않는 원인을 좁힐 수 있습니다.

#### 4. permitAll()과 SecurityFilterChain 매칭을 구분한다

다음과 같은 설정이 있다고 가정하겠습니다.

```java
.authorizeHttpRequests(auth -> auth
        .requestMatchers("/public/**").permitAll()
        .anyRequest().authenticated()
)
```

여기서 `permitAll()`은 해당 경로에 대한 인가 정책을 지정합니다.

하지만 이 설정이 해당 요청을 Spring Security의 모든 필터에서 제외하는 것은 아닙니다.

FilterChainProxy는 먼저 SecurityFilterChain을 선택합니다.

그 후 선택된 체인의 보안 필터들이 실행됩니다.

따라서 `/public/**` 요청도 사용자 정의 JWTFilter를 통과할 수 있습니다.

이를 구분하면 다음과 같습니다.

```text
SecurityFilterChain 매칭

→ 요청에 적용할 보안 체인 결정
```

```text
permitAll()

→ 해당 체인 내부에서 접근 허용 정책 적용
```

이 두 설정의 역할을 혼동하지 않는 것이 중요합니다.

#### 5. 모든 요청에 일치하는 체인의 우선순위를 확인한다

SecurityFilterChain이 여러 개 등록되어 있다고 가정하겠습니다.

```text
SecurityFilterChain A

/**
```

```text
SecurityFilterChain B

/api/**
```

FilterChainProxy는 처음 일치하는 체인을 선택합니다.

따라서 모든 요청에 일치하는 체인이 먼저 등록되면 API 전용 체인이 선택되지 않을 수 있습니다.

실무에서는 다음과 같이 요청 범위와 우선순위를 설계할 수 있습니다.

```text
@Order(1)

/api/**
```

```text
기본 우선순위

/**
```

다만 단순히 `@Order` 숫자만 확인하는 것으로 충분하지 않습니다.

각 SecurityFilterChain의 `securityMatcher()` 설정과 실제 요청 경로를 함께 검증해야 합니다.

#### 6. Spring Boot 자동 설정과 사용자 정의 SecurityFilterChain을 구분한다

Spring Boot는 기본 보안 구성을 제공할 수 있습니다.

하지만 개발자가 직접 SecurityFilterChain Bean을 등록하면 Spring Boot의 기본 웹 보안 정책이 대체될 수 있습니다.

예를 들어 다음과 같이 사용자 정의 체인을 등록합니다.

```java
@Bean
public SecurityFilterChain securityFilterChain(
        HttpSecurity http
) throws Exception {

    http.authorizeHttpRequests(auth -> auth
            .anyRequest().authenticated()
    );

    return http.build();
}
```

이 경우 기본 SecurityFilterChain을 자동 생성하는 설정은 조건에 따라 적용되지 않을 수 있습니다.

하지만 Spring Security의 Servlet Filter 진입점을 등록하는 자동 설정까지 반드시 비활성화되는 것은 아닙니다.

즉, 다음 두 가지는 별개입니다.

```text
기본 SecurityFilterChain 자동 생성
```

```text
DelegatingFilterProxy Servlet 등록
```

사용자 정의 SecurityFilterChain을 사용하더라도 Spring Security의 FilterChainProxy 구조는 계속 활용됩니다.

이러한 차이를 이해하면 사용자 정의 보안 설정을 추가한 이후에도 Spring Security가 정상적으로 동작하는 이유를 설명할 수 있습니다.

#### 7. SecurityFilterChain에 포함되지 않은 요청을 고려한다

FilterChainProxy는 요청에 일치하는 SecurityFilterChain을 찾습니다.

하지만 어떠한 SecurityFilterChain에도 일치하지 않는 요청이 있다면 어떻게 될까요?

이 경우 해당 요청은 Spring Security의 보안 필터를 적용받지 않고 후속 Servlet 처리로 전달될 수 있습니다.

따라서 의도하지 않은 보안 누락이 발생하지 않도록 주의해야 합니다.

일반적으로 다음과 같은 기본 체인을 두는 방식을 고려할 수 있습니다.

```java
@Bean
public SecurityFilterChain defaultSecurityFilterChain(
        HttpSecurity http
) throws Exception {

    http.authorizeHttpRequests(auth -> auth
            .anyRequest().denyAll()
    );

    return http.build();
}
```

이 설정은 별도로 허용하지 않은 요청에 대한 접근을 거부하는 기본 정책입니다.

여러 SecurityFilterChain을 사용하는 시스템에서는 이러한 기본 정책이 보안 누락을 방지하는 데 도움이 될 수 있습니다.

#### 8. HttpFirewall의 역할을 이해한다

FilterChainProxy는 SecurityFilterChain을 선택하는 역할 외에도 공통적인 보안 처리 기능을 제공합니다.

대표적인 기능이 `HttpFirewall`입니다.

HttpFirewall은 HTTP 요청을 검사하고 보안 필터의 요청 매칭이 일관되게 이루어질 수 있도록 돕습니다.

예를 들어 비정상적인 요청 경로나 특정 위험 요청 형식을 검사할 수 있습니다.

개념적으로 다음과 같습니다.

```text
HTTP Request
      |
      v
FilterChainProxy
      |
      v
HttpFirewall
      |
      v
SecurityFilterChain 매칭
      |
      v
Security Filters 실행
```

따라서 보안 필터를 일반 Servlet Filter로 각각 등록하는 방식과 FilterChainProxy를 통해 관리하는 방식은 동일하지 않습니다.

Spring Security의 개별 보안 필터를 FilterChainProxy를 통해 실행하면 이러한 공통 보안 기능도 함께 활용할 수 있습니다.

#### 9. 필터의 실행 순서를 직접 확인한다

Spring Security에서 사용자 정의 필터를 추가할 때는 실행 순서가 중요합니다.

예를 들어 인증 정보를 생성하는 JWTFilter가 AuthorizationFilter보다 뒤에서 실행된다면 인가 처리 시점에 필요한 인증 정보가 준비되지 않을 수 있습니다.

따라서 실제 필터 목록을 확인해야 합니다.

```text
SecurityFilterChain
       |
       v
JWTFilter
       |
       v
Authentication 생성
       |
       v
AuthorizationFilter
       |
       v
Controller
```

여기서 중요한 것은 클래스 이름만 확인하는 것이 아니라 실제 필터 목록에서 실행 위치를 확인하는 것입니다.

Spring Security의 보안 설정에 따라 필터 구성은 달라질 수 있기 때문입니다.

#### 10. DelegatingFilterProxy와 FilterChainProxy의 Breakpoint를 함께 활용한다

Spring Security 요청 흐름이 복잡할 때는 하나의 필터에만 Breakpoint를 설정하는 것보다 여러 진입점을 확인하는 것이 효과적입니다.

예를 들어 다음 위치를 사용할 수 있습니다.

```text
DelegatingFilterProxy.doFilter()
```

```text
DelegatingFilterProxy.invokeDelegate()
```

```text
FilterChainProxy.doFilter()
```

```text
FilterChainProxy.getFilters()
```

이 순서로 확인하면 다음 내용을 파악할 수 있습니다.

| 위치 | 확인할 사항 |
|---|---|
| DelegatingFilterProxy | Servlet 요청이 Spring Security에 전달되는가? |
| invokeDelegate | 어떤 Spring Filter Bean이 호출되는가? |
| FilterChainProxy | Spring Security의 요청 처리가 시작되는가? |
| getFilters | 어떤 SecurityFilterChain이 선택되는가? |

이러한 방식은 사용자 정의 인증 필터가 실행되지 않는 장애를 분석할 때 유용합니다.

#### 11. Spring Security의 DEBUG 로그를 활용한다

디버거를 사용하기 어려운 환경에서는 Spring Security의 로그를 활용할 수 있습니다.

다음과 같이 설정할 수 있습니다.

```yaml
logging:
  level:
    org.springframework.security: DEBUG
```

더 자세한 실행 정보를 확인하려면 개발 환경에서 TRACE 로그를 사용할 수 있습니다.

```yaml
logging:
  level:
    org.springframework.security: TRACE
```

보안 설정에 따라 애플리케이션 시작 시 다음과 같은 로그를 확인할 수 있습니다.

```text
Will secure any request with [
    SecurityContextHolderFilter,
    CsrfFilter,
    LogoutFilter,
    UsernamePasswordAuthenticationFilter,
    AnonymousAuthenticationFilter,
    ExceptionTranslationFilter,
    AuthorizationFilter
]
```

이 로그를 통해 현재 SecurityFilterChain에 어떤 필터가 등록되었는지 확인할 수 있습니다.

실제 로그 형식과 필터 목록은 Spring Security 버전에 따라 달라질 수 있습니다.

또한 TRACE 로그는 많은 정보를 출력하므로 운영 환경에서 장기간 활성화하는 것은 신중하게 결정해야 합니다.

#### 12. Servlet Filter와 Spring Security Filter의 중복 등록을 주의한다

Spring Boot에서는 사용자 정의 Filter를 Spring Bean으로 등록할 수 있습니다.

예를 들어 다음과 같습니다.

```java
@Component
public class CustomJwtFilter
        extends OncePerRequestFilter {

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

그런데 SecurityConfig에서도 같은 Filter를 직접 추가했다고 가정하겠습니다.

```java
http.addFilterBefore(
        customJwtFilter,
        UsernamePasswordAuthenticationFilter.class
);
```

이 경우 Servlet Container의 자동 등록과 Spring Security 내부 등록이 겹칠 수 있습니다.

따라서 필터가 예상과 다른 위치에서 실행되거나 중복 등록 문제가 발생할 수 있습니다.

이를 방지하려면 Servlet Filter 등록과 SecurityFilterChain 등록을 구분해야 합니다.

Spring Security의 사용자 정의 인증 필터라면 SecurityFilterChain에 포함되도록 관리하는 방식을 우선 고려할 수 있습니다.

#### 13. 디버깅할 때 클래스 버전을 확인한다

Spring Security와 Spring Framework는 버전에 따라 내부 코드가 변경될 수 있습니다.

예를 들어 다음 메서드는 동일한 이름으로 존재하더라도 내부 구현이나 소스 코드의 줄 번호가 달라질 수 있습니다.

```java
DelegatingFilterProxy.doFilter()
```

```java
FilterChainProxy.getFilters()
```

따라서 특정 줄 번호를 기준으로 Breakpoint를 설정하기보다 메서드 이름과 핵심 호출 구문을 기준으로 찾아야 합니다.

또한 Spring Boot 3.2.x에서는 Spring Framework 6.1.x와 Spring Security 6.2.x 계열을 사용합니다.

현재 사용하는 Spring Boot 버전이 다르다면 관련 클래스의 패키지와 내부 구현이 달라질 수 있습니다.

중요한 것은 줄 번호를 암기하는 것이 아니라 다음 호출 구조를 이해하는 것입니다.

```text
DelegatingFilterProxy
       |
       v
FilterChainProxy
       |
       v
SecurityFilterChain
       |
       v
Security Filters
```

#### 14. FilterChainProxy의 체인 선택을 보안 경계로 이해한다

여러 SecurityFilterChain을 구성하는 것은 단순히 코드를 보기 좋게 분리하는 작업이 아닙니다.

어떤 요청에 어떤 보안 정책을 적용할지 결정하는 중요한 보안 설정입니다.

예를 들어 관리자 API에 별도의 인증 정책을 적용했다고 가정하겠습니다.

```text
/admin/**
    |
    v
관리자 인증 정책
```

그런데 SecurityFilterChain의 순서나 매칭 조건을 잘못 설정하면 관리자 API가 다른 체인에서 처리될 수 있습니다.

따라서 다음 항목을 함께 검증해야 합니다.

```text
요청 URL

HTTP Method

SecurityFilterChain 매칭 조건

SecurityFilterChain 우선순위

선택된 Security Filter 목록

최종 인가 정책
```

이러한 검증을 자동화하면 보안 설정 변경으로 인한 예상하지 못한 접근 허용 문제를 줄일 수 있습니다.

---

### 전체 구조 비교

지금까지 살펴본 주요 구성요소를 정리하면 다음과 같습니다.

| 구성요소 | 소속 | 주요 역할 | 핵심 확인 지점 |
|---|---|---|---|
| SecurityFilterAutoConfiguration | Spring Boot | Servlet Filter 자동 등록 | `securityFilterChainRegistration()` |
| DelegatingFilterProxyRegistrationBean | Spring Boot | DelegatingFilterProxy 등록 | 대상 Bean 이름 |
| DelegatingFilterProxy | Spring Framework | Spring Filter Bean에 위임 | `invokeDelegate()` |
| WebSecurityConfiguration | Spring Security | 웹 보안 구성 | FilterChainProxy Bean 구성 |
| FilterChainProxy | Spring Security | 보안 체인 선택 및 실행 | `getFilters()` |
| SecurityFilterChain | Spring Security | 보안 필터 목록 제공 | `matches()`, `getFilters()` |
| DefaultSecurityFilterChain | Spring Security | SecurityFilterChain 구현 | RequestMatcher, filters |
| Security Filter | Spring Security | 실제 인증·인가 수행 | 각 Filter의 `doFilter()` |

이처럼 Spring Security의 Servlet 기반 보안 처리는 여러 구성요소가 서로 다른 책임을 수행하도록 설계되어 있습니다.

---

### 정리

Spring Security는 Servlet Filter 기반으로 동작합니다.

클라이언트의 HTTP 요청은 먼저 Servlet Container에 도달합니다.

그리고 Servlet FilterChain을 통과하면서 Spring Security의 DelegatingFilterProxy가 실행됩니다.

DelegatingFilterProxy는 Spring ApplicationContext에서 관리하는 Filter Bean에 요청 처리를 위임합니다.

Spring Security 환경에서 해당 Bean은 일반적으로 `springSecurityFilterChain`이라는 이름을 가지며, 실제 객체는 FilterChainProxy입니다.

이때 Spring Boot의 `SecurityFilterAutoConfiguration`은 DelegatingFilterProxy를 Servlet Container에 등록하는 역할을 담당합니다.

핵심적인 등록 구조는 다음과 같습니다.

```text
SecurityFilterAutoConfiguration
          |
          v
DelegatingFilterProxyRegistrationBean
          |
          v
DelegatingFilterProxy
          |
          v
springSecurityFilterChain
          |
          v
FilterChainProxy
```

DelegatingFilterProxy에서는 다음 메서드를 통해 실제 Filter에 요청 처리를 위임합니다.

```java
invokeDelegate(
        delegateToUse,
        request,
        response,
        filterChain
);
```

그리고 내부적으로 대상 Filter의 `doFilter()`를 호출합니다.

```java
delegate.doFilter(
        request,
        response,
        filterChain
);
```

이후 FilterChainProxy가 실행됩니다.

FilterChainProxy는 여러 SecurityFilterChain을 다음과 같은 자료구조로 관리합니다.

```java
List<SecurityFilterChain>
```

요청이 들어오면 각 SecurityFilterChain을 순서대로 확인합니다.

```java
for (SecurityFilterChain chain : filterChains) {

    if (chain.matches(request)) {

        return chain.getFilters();
    }
}
```

현재 요청에 처음 일치한 SecurityFilterChain이 선택됩니다.

그리고 해당 체인에 포함된 Security Filter들이 실행됩니다.

중요한 점은 SecurityFilterChain을 여러 개 등록하더라도 하나의 요청이 모든 체인을 순서대로 실행하는 것은 아니라는 것입니다.

FilterChainProxy는 요청에 맞는 하나의 체인을 선택합니다.

따라서 SecurityFilterChain의 우선순위와 RequestMatcher의 매칭 조건을 올바르게 설정해야 합니다.

실제 런타임에서는 IntelliJ의 Breakpoint를 이용하여 다음 사항을 직접 확인할 수 있습니다.

```text
DelegatingFilterProxy의 delegate

FilterChainProxy의 filterChains

SecurityFilterChain의 RequestMatcher

SecurityFilterChain의 filters 목록
```

이러한 과정을 통해 Spring Security의 자동 설정과 실제 요청 처리 구조가 어떻게 연결되는지 검증할 수 있습니다.

최종적인 호출 흐름은 다음과 같습니다.

```mermaid
flowchart TD
    A["HTTP Request"] --> B["Servlet Container"]

    B --> C["DelegatingFilterProxy"]

    C --> D["invokeDelegate()"]

    D --> E["FilterChainProxy"]

    E --> F["getFilters(request)"]

    F --> G["SecurityFilterChain.matches()"]

    G --> H["SecurityFilterChain.getFilters()"]

    H --> I["Security Filters 실행"]

    I --> J{"보안 검증 결과"}

    J -->|성공| K["기존 Servlet FilterChain"]

    K --> L["DispatcherServlet"]

    L --> M["Controller"]

    J -->|실패| N["인증 또는 인가 오류 처리"]
```

결국 Spring Security의 내부 구조를 이해할 때 가장 중요한 것은 세 객체의 역할을 구분하는 것입니다.

**DelegatingFilterProxy는 Servlet Container와 Spring Bean을 연결합니다.**

**FilterChainProxy는 현재 요청에 적용할 SecurityFilterChain을 선택합니다.**

**SecurityFilterChain은 실제 보안 처리를 수행하는 필터 목록을 제공합니다.**

이 관계를 이해하면 사용자 정의 JWTFilter의 실행 위치를 확인하거나, 여러 SecurityFilterChain의 매칭 문제를 해결하거나, Spring Security 인증 관련 장애를 분석할 때 더욱 체계적으로 접근할 수 있습니다.

#### 한 줄 요약

**Spring Security는 SecurityFilterAutoConfiguration을 통해 DelegatingFilterProxy를 Servlet Container에 등록하고, DelegatingFilterProxy는 `springSecurityFilterChain` Bean인 FilterChainProxy에 요청 처리를 위임한다. FilterChainProxy는 등록된 SecurityFilterChain 중 처음 일치하는 체인을 선택하여 해당 체인의 보안 필터들을 실행한다.**
