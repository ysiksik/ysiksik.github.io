---
layout: post
bigtitle: '스프링 OAuth2 클라이언트 JWT'
subtitle: 스프링 OAuth2 클라이언트 JWT - 11. 유저 정보 DB 저장
date: '2026-12-02 00:00:05 +0900'
categories:
    - spring-oauth2-client-jwt
comments: true


---

# 스프링 OAuth2 클라이언트 JWT - 11. 유저 정보 DB 저장
[https://youtu.be/ItDxZn3SrNE?si=TaCgxsAHyB9SaRU5](https://youtu.be/ItDxZn3SrNE?si=TaCgxsAHyB9SaRU5)

# 스프링 OAuth2 클라이언트 JWT - 11. 유저 정보 DB 저장
{:toc}

---

### Spring Security OAuth2 Client - 소셜 로그인 사용자 정보 DB 저장 및 관리

Spring Security OAuth2 Client를 활용하면 네이버와 구글 같은 외부 인증 서비스를 통해 사용자를 인증할 수 있습니다.

앞서 `CustomOAuth2UserService`를 구현하여 외부 서비스에서 제공하는 사용자 정보를 조회하고, `OAuth2Response` 인터페이스를 통해 서로 다른 응답 구조를 공통된 형태로 변환했습니다.

이후 `UserDTO`와 `CustomOAuth2User`를 생성하여 Spring Security가 인증된 사용자의 정보와 권한을 활용할 수 있도록 구성했습니다.

하지만 현재 구조에는 한 가지 중요한 문제가 있습니다.

**외부 소셜 로그인에 성공한 사용자 정보가 자체 데이터베이스에 저장되지 않는다는 점입니다.**

기존 구현에서는 로그인할 때마다 외부 서비스로부터 사용자 정보를 가져온 뒤 새로운 `UserDTO`를 생성합니다.

이 과정에서 사용자가 기존 회원인지, 신규 회원인지 판단하지 않습니다.

또한 사용자에게 `ROLE_USER`라는 기본 권한만 부여하기 때문에 이미 가입한 회원의 권한이나 상태를 반영하기 어렵습니다.

실제 서비스를 운영하려면 외부 인증에 성공한 사용자를 자체 회원 시스템과 연결해야 합니다.

이를 위해 다음과 같은 과정이 필요합니다.

```text
소셜 로그인 성공
      |
      v
외부 사용자 정보 조회
      |
      v
자체 회원 식별자 생성
      |
      v
데이터베이스에서 회원 조회
      |
      +---- 기존 회원 ----> 회원 정보 확인 및 갱신
      |
      +---- 신규 회원 ----> 새로운 회원 정보 저장
      |
      v
UserDTO 생성
      |
      v
CustomOAuth2User 생성
      |
      v
Spring Security 인증 완료
```

이번에는 Spring Data JPA를 활용하여 소셜 로그인 사용자 정보를 데이터베이스에 저장하고 관리하는 구조를 구현하겠습니다.

특히 **최초 로그인 시 회원을 등록하고, 재로그인 시 기존 회원 정보를 재사용하는 과정**을 중심으로 살펴보겠습니다.

---

### 개념

#### 1. OAuth2 인증과 자체 회원 관리는 서로 다른 책임이다

OAuth2 소셜 로그인을 구현할 때 가장 먼저 구분해야 하는 개념은 외부 인증과 자체 회원 관리입니다.

네이버나 구글은 사용자가 해당 서비스에서 인증을 완료했는지 확인하는 역할을 수행합니다.

하지만 자체 애플리케이션에서 해당 사용자가 어떤 권한을 가지고 있는지, 언제 가입했는지, 어떤 서비스를 이용할 수 있는지는 알지 못합니다.

예를 들어 구글 로그인에 성공한 사용자가 있다고 가정하겠습니다.

구글에서는 다음과 같은 사용자 정보를 제공할 수 있습니다.

```json
{
  "sub": "987654321",
  "name": "홍길동",
  "email": "user@gmail.com"
}
```

이 정보로 사용자가 어떤 구글 계정으로 인증했는지 식별할 수 있습니다.

하지만 자체 서비스에서는 다음과 같은 정보도 관리해야 할 수 있습니다.

| 정보 | 설명 |
|---|---|
| userId | 자체 회원 시스템의 고유 식별자 |
| provider | 소셜 로그인 제공자 |
| providerId | 제공자가 발급한 사용자 식별자 |
| name | 사용자 이름 |
| role | 자체 서비스에서 부여한 권한 |
| status | 계정 상태 |
| createdAt | 최초 가입 일시 |
| updatedAt | 회원 정보 변경 일시 |
| lastLoginAt | 마지막 로그인 일시 |

이러한 정보는 외부 인증 서버가 아니라 자체 회원 시스템에서 관리해야 합니다.

따라서 소셜 로그인은 크게 두 과정으로 나눌 수 있습니다.

**첫 번째는 외부 인증입니다.**

사용자가 네이버나 구글에서 인증을 완료하고, Spring Security OAuth2 Client가 해당 사용자의 정보를 가져오는 과정입니다.

**두 번째는 내부 회원 식별입니다.**

외부에서 전달받은 사용자 정보를 바탕으로 자체 데이터베이스에서 회원을 조회하고, 필요한 경우 신규 회원을 생성하는 과정입니다.

이 두 과정을 분리하면 외부 인증 제공자가 변경되더라도 자체 회원 시스템의 구조를 유지할 수 있습니다.

#### 2. 소셜 로그인 사용자 정보가 DB에 필요한 이유

단순한 인증 구현에서는 외부 서비스에서 사용자 정보를 가져올 때마다 새로운 인증 객체를 생성할 수 있습니다.

하지만 이러한 방식은 서비스가 복잡해질수록 한계를 드러냅니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
사용자 A

첫 번째 로그인
    |
    v
Google 인증 성공
    |
    v
ROLE_USER 부여
```

이후 관리자가 사용자 A에게 관리자 권한을 부여했다고 가정하겠습니다.

```text
관리자 권한 부여

ROLE_USER → ROLE_ADMIN
```

그런데 다음 로그인에서도 외부 사용자 정보를 받아 무조건 `ROLE_USER`를 부여한다면 어떻게 될까요?

```text
두 번째 로그인
    |
    v
Google 인증 성공
    |
    v
ROLE_USER 다시 부여
```

자체 서비스에서 부여한 관리자 권한을 반영할 수 없습니다.

따라서 **사용자 권한과 회원 상태를 관리하려면 자체 데이터베이스를 기준으로 인증 정보를 구성해야 합니다.**

#### 3. 최초 로그인과 재로그인의 차이

소셜 로그인으로 들어온 모든 요청을 회원가입 요청으로 처리해서는 안 됩니다.

이미 가입한 사용자가 다시 로그인할 수 있기 때문입니다.

따라서 다음 두 가지 상황을 구분해야 합니다.

| 구분 | 최초 로그인 | 재로그인 |
|---|---|---|
| DB에 회원 존재 | 없음 | 있음 |
| 회원 조회 | 조회 결과 없음 | 기존 회원 반환 |
| 회원 저장 | INSERT | 필요 시 UPDATE |
| 권한 | 신규 회원 기본 권한 | DB에 저장된 기존 권한 |
| 자체 회원 식별자 | 새로 생성 | 기존 식별자 재사용 |

이러한 처리를 구현하기 위해 Spring Data JPA를 사용하겠습니다.

---

### 왜 사용하는가?

#### 1. 자체 회원 시스템과 소셜 로그인 연동

외부 인증 서비스가 제공하는 사용자 정보만으로는 자체 회원 시스템을 운영하기 어렵습니다.

서비스에서는 회원마다 서로 다른 권한, 가입 상태, 이용 이력 등을 관리해야 하기 때문입니다.

DB에 소셜 로그인 정보를 저장하면 동일한 사용자의 재로그인을 식별하고 기존 회원 정보를 활용할 수 있습니다.

#### 2. 로그인 제공자와 회원 정보의 분리

네이버와 구글은 서로 다른 사용자 식별자를 제공합니다.

따라서 특정 제공자의 사용자 ID를 자체 서비스의 회원 PK로 직접 사용하는 것보다는 별도로 관리하는 것이 좋습니다.

이러한 구조는 향후 카카오 로그인이나 자체 계정 로그인을 추가할 때도 확장하기 편리합니다.

#### 3. 회원 권한의 지속적인 관리

소셜 로그인을 완료했다고 해서 모든 사용자에게 동일한 권한을 부여하는 것은 적절하지 않습니다.

기존 회원이라면 데이터베이스에 저장된 권한을 조회하여 사용해야 합니다.

이렇게 하면 서비스 관리자가 변경한 사용자 권한도 다음 로그인부터 반영할 수 있습니다.

#### 4. JWT 인증과 연결

OAuth2 로그인 완료 후 자체 JWT를 발급하는 시스템에서는 JWT에 포함할 사용자 식별자와 권한 정보가 필요합니다.

이때 외부 서비스에서 전달한 정보를 그대로 사용하는 것보다 자체 DB에서 확인한 회원 정보를 바탕으로 JWT를 생성하는 것이 적절합니다.

예를 들어 다음과 같은 구조입니다.

```text
OAuth2 인증 성공
      |
      v
DB 회원 조회
      |
      v
자체 회원 ID와 권한 확인
      |
      v
Spring Security 인증 완료
      |
      v
JWT 발급
```

다만 이번 단계에서는 사용자 정보를 DB에 저장하고 인증 객체를 생성하는 작업까지 구현합니다.

자체 JWT 발급은 로그인 성공 후 별도의 처리 과정으로 구성할 수 있습니다.

---

### 주요 특징

#### 1. Spring Data JPA를 활용한 회원 관리

Spring Data JPA는 JPA 기반 데이터 접근 계층을 간편하게 구현할 수 있도록 지원합니다.

직접 SQL을 작성하지 않아도 엔티티를 저장하거나 조회하는 기본 기능을 사용할 수 있습니다.

대표적으로 다음 메서드를 제공합니다.

| 메서드 | 역할 |
|---|---|
| save() | 엔티티 저장 또는 병합 |
| findById() | 기본키 기반 엔티티 조회 |
| findAll() | 전체 엔티티 조회 |
| delete() | 엔티티 삭제 |
| existsById() | 기본키 존재 여부 확인 |

또한 Repository 인터페이스에 메서드를 선언하여 조건에 따른 조회 기능을 구현할 수 있습니다.

예를 들어 다음과 같습니다.

```java
Optional<UserEntity> findByUsername(String username);
```

Spring Data JPA는 메서드 이름을 분석하여 `username`을 조건으로 조회하는 쿼리를 생성할 수 있습니다.

#### 2. UserEntity를 통한 영속성 관리

`UserEntity`는 데이터베이스에 저장할 회원 정보를 표현하는 JPA 엔티티입니다.

기존 `UserDTO`와는 역할이 다릅니다.

| 구분 | UserEntity | UserDTO |
|---|---|---|
| 주요 목적 | 데이터베이스 영속성 관리 | 인증 처리에 필요한 데이터 전달 |
| JPA 관리 | 대상 | 대상 아님 |
| 주요 어노테이션 | @Entity, @Id | 필요에 따라 Getter 등 |
| 사용 계층 | Repository 및 회원 서비스 | OAuth2 인증 처리 |
| 생명주기 | 영속성 컨텍스트와 연관 | 일반 객체 |

데이터베이스 엔티티와 인증용 DTO를 분리하면 인증 객체가 데이터베이스 구조에 직접 의존하는 문제를 줄일 수 있습니다.

#### 3. UserRepository를 통한 회원 조회

`UserRepository`는 회원 엔티티의 데이터 접근 기능을 담당합니다.

기본적인 CRUD 기능은 `JpaRepository`를 상속하여 사용할 수 있습니다.

추가로 자체 사용자 식별자인 `username`을 통해 회원을 조회하는 기능을 정의하겠습니다.

#### 4. CustomOAuth2UserService에서 회원 저장 처리

기존 `CustomOAuth2UserService`는 외부 사용자 정보를 조회하고 공통 응답 객체로 변환하는 역할을 수행했습니다.

이번에는 여기에 DB 조회 및 저장 과정을 추가합니다.

핵심적인 흐름은 다음과 같습니다.

```text
super.loadUser()
      |
      v
OAuth2Response 생성
      |
      v
username 생성
      |
      v
UserRepository 조회
      |
      +---- null 또는 empty ----> 신규 회원 저장
      |
      +---- 기존 회원 ----------> 기존 정보 활용
      |
      v
UserDTO 생성
      |
      v
CustomOAuth2User 반환
```

---

### 예제

#### 1. 프로젝트 구조

지금까지 구현한 OAuth2 로그인 구조에 DB 관련 클래스를 추가하겠습니다.

```text
src/main/java/com/example/oauth2/
│
├── config/
│   └── SecurityConfig.java
│
├── dto/
│   ├── OAuth2Response.java
│   ├── NaverResponse.java
│   ├── GoogleResponse.java
│   ├── UserDTO.java
│   └── CustomOAuth2User.java
│
├── entity/
│   └── UserEntity.java
│
├── repository/
│   └── UserRepository.java
│
└── service/
    └── CustomOAuth2UserService.java
```

새로 추가하는 클래스는 다음과 같습니다.

| 클래스 | 역할 |
|---|---|
| UserEntity | DB에 저장할 회원 정보 |
| UserRepository | 회원 조회 및 저장 |
| CustomOAuth2UserService | 외부 사용자 정보 처리 및 DB 연동 |

기존에 구현했던 `OAuth2Response`, `NaverResponse`, `GoogleResponse`, `UserDTO`, `CustomOAuth2User`는 그대로 활용하겠습니다.

---

#### 2. Gradle 의존성 설정

Spring Data JPA와 MySQL을 사용하기 위해 관련 의존성을 추가합니다.

`build.gradle` 파일에 다음과 같이 작성할 수 있습니다.

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'

    implementation 'org.springframework.boot:spring-boot-starter-security'

    implementation 'org.springframework.boot:spring-boot-starter-oauth2-client'

    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'

    runtimeOnly 'com.mysql:mysql-connector-j'

    compileOnly 'org.projectlombok:lombok'
    annotationProcessor 'org.projectlombok:lombok'

    testImplementation 'org.springframework.boot:spring-boot-starter-test'
}
```

위 구성은 Spring Boot 3.x 계열을 기준으로 한 예시입니다.

각 의존성의 역할은 다음과 같습니다.

| 의존성 | 설명 |
|---|---|
| spring-boot-starter-web | 웹 애플리케이션 기능 |
| spring-boot-starter-security | 인증 및 인가 기능 |
| spring-boot-starter-oauth2-client | 외부 OAuth2 로그인 기능 |
| spring-boot-starter-data-jpa | JPA 및 Repository 기능 |
| mysql-connector-j | MySQL JDBC 드라이버 |
| lombok | 반복적인 Getter, 생성자 코드 등 자동 생성 |

여기에서 가장 중요한 의존성은 다음 두 가지입니다.

```gradle
implementation 'org.springframework.boot:spring-boot-starter-data-jpa'

runtimeOnly 'com.mysql:mysql-connector-j'
```

첫 번째 의존성은 Spring Data JPA 기능을 제공합니다.

두 번째 의존성은 Java 애플리케이션이 MySQL 데이터베이스와 JDBC 통신을 수행할 수 있도록 합니다.

기존에 해당 의존성을 주석 처리해 두었다면 주석을 해제하여 사용하면 됩니다.

---

#### 3. 데이터베이스 생성

먼저 MySQL에 회원 정보를 저장할 데이터베이스를 생성합니다.

```sql
CREATE DATABASE oauth2
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;
```

여기에서 `utf8mb4`는 한글을 비롯한 다양한 유니코드 문자를 저장할 수 있는 문자 집합입니다.

생성된 데이터베이스를 확인합니다.

```sql
SHOW DATABASES;
```

이후 다음 명령어로 데이터베이스를 선택합니다.

```sql
USE oauth2;
```

아직 회원 테이블을 생성하지 않았다면 테이블은 존재하지 않습니다.

회원 테이블은 이후 JPA 엔티티를 기반으로 생성할 수 있습니다.

---

#### 4. application.properties DB 연결 설정

이제 Spring Boot 애플리케이션에서 MySQL에 접근할 수 있도록 설정합니다.

```properties
# MySQL DataSource

spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver

spring.datasource.url=jdbc:mysql://localhost:3306/oauth2?serverTimezone=Asia/Seoul

spring.datasource.username=${DB_USERNAME}

spring.datasource.password=${DB_PASSWORD}


# JPA

spring.jpa.hibernate.ddl-auto=update

spring.jpa.show-sql=true

spring.jpa.properties.hibernate.format_sql=true
```

위 설정은 로컬 개발 환경을 위한 예시입니다.

각 항목을 살펴보겠습니다.

##### driver-class-name

```properties
spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver
```

MySQL JDBC 드라이버를 지정합니다.

Spring Boot는 이 드라이버를 이용하여 MySQL 서버와 연결할 수 있습니다.

##### url

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/oauth2?serverTimezone=Asia/Seoul
```

데이터베이스 접속 주소를 지정합니다.

URL을 구성하는 요소는 다음과 같습니다.

| 요소 | 의미 |
|---|---|
| jdbc:mysql | MySQL JDBC 연결 |
| localhost | 데이터베이스 서버 주소 |
| 3306 | MySQL 기본 포트 |
| oauth2 | 사용할 데이터베이스 이름 |
| serverTimezone | JDBC 연결의 시간대 설정 |

실제 운영 환경에서는 로컬 주소가 아닌 데이터베이스 서버의 주소를 사용합니다.

##### username과 password

```properties
spring.datasource.username=${DB_USERNAME}

spring.datasource.password=${DB_PASSWORD}
```

DB 계정 정보는 환경 변수로 전달받도록 설정했습니다.

운영 환경에서는 접속 비밀번호를 소스 코드에 직접 작성하지 않는 것이 좋습니다.

##### ddl-auto

```properties
spring.jpa.hibernate.ddl-auto=update
```

Hibernate가 엔티티와 DB 스키마를 비교하여 필요한 변경을 시도하도록 설정합니다.

대표적인 옵션은 다음과 같습니다.

| 옵션 | 설명 |
|---|---|
| none | 자동 스키마 생성 및 변경을 수행하지 않음 |
| validate | 엔티티와 DB 스키마의 일치 여부 검증 |
| update | 엔티티 변경 사항을 DB에 반영하려고 시도 |
| create | 시작할 때 스키마를 다시 생성 |
| create-drop | 시작 시 생성하고 종료 시 삭제 |

개발 환경에서는 `update`를 사용하면 편리할 수 있습니다.

하지만 운영 환경에서 자동 스키마 변경을 사용하는 것은 위험할 수 있습니다.

특히 기존 테이블 구조가 변경되거나 대량 데이터가 존재하는 환경에서는 스키마 변경을 별도 배포 작업으로 관리하는 것이 좋습니다.

따라서 운영 환경에서는 Flyway나 Liquibase 등을 활용한 명시적인 마이그레이션 방식이 적절합니다.

---

#### 5. UserEntity 구현

이제 사용자 정보를 저장할 `UserEntity`를 생성합니다.

```java
package com.example.oauth2.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@Table(
    name = "users",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_users_username",
            columnNames = "username"
        )
    }
)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String username;

    @Column(length = 100)
    private String name;

    @Column(nullable = false, length = 30)
    private String role;

    public UserEntity(
            String username,
            String name,
            String role
    ) {
        this.username = username;
        this.name = name;
        this.role = role;
    }

    public void updateProfile(String name) {
        this.name = name;
    }
}
```

Spring Boot 3.x에서는 JPA 어노테이션에 `jakarta.persistence` 패키지를 사용합니다.

Spring Boot 2.x 기반의 예제에서는 `javax.persistence`가 등장할 수 있으므로 버전에 따른 차이를 구분해야 합니다.

##### @Entity

```java
@Entity
```

해당 클래스가 JPA 엔티티임을 나타냅니다.

JPA는 엔티티를 데이터베이스 테이블과 매핑하여 관리합니다.

##### @Table

```java
@Table(name = "users")
```

엔티티와 연결할 테이블 이름을 지정합니다.

이번에는 `users`라는 테이블을 사용합니다.

##### @Id

```java
@Id
```

엔티티의 기본키를 지정합니다.

기본키는 데이터베이스에서 각 회원을 고유하게 구분하는 데 사용됩니다.

##### @GeneratedValue

```java
@GeneratedValue(strategy = GenerationType.IDENTITY)
```

기본키 생성을 데이터베이스의 자동 증가 기능에 위임합니다.

MySQL에서는 일반적으로 `AUTO_INCREMENT` 기반의 기본키 생성 방식과 연결됩니다.

##### username

```java
@Column(nullable = false, length = 255)
private String username;
```

자체 서비스에서 사용하는 사용자 식별자입니다.

기존 구현에서는 다음과 같은 방식으로 생성했습니다.

```java
String username =
        oAuth2Response.getProvider()
        + "_"
        + oAuth2Response.getProviderId();
```

따라서 실제 저장되는 값은 다음과 같은 형태가 됩니다.

```text
naver_123456789

google_987654321
```

이번에는 해당 값에 유니크 제약조건을 적용했습니다.

```java
@UniqueConstraint(
    name = "uk_users_username",
    columnNames = "username"
)
```

이를 통해 동일한 사용자 식별자로 여러 회원이 등록되는 상황을 데이터베이스 수준에서 방지할 수 있습니다.

##### name

```java
@Column(length = 100)
private String name;
```

사용자의 표시 이름을 저장합니다.

네이버나 구글에서 전달받은 사용자 이름을 저장할 수 있습니다.

다만 사용자 이름은 변경될 수 있으므로 회원 식별의 기준으로 사용하지 않습니다.

##### role

```java
@Column(nullable = false, length = 30)
private String role;
```

자체 서비스에서 부여한 사용자 권한입니다.

예를 들어 다음 값을 사용할 수 있습니다.

```text
ROLE_USER
ROLE_ADMIN
```

권한은 외부 소셜 로그인 제공자가 결정하는 것이 아니라 자체 서비스에서 관리해야 합니다.

---

#### 6. UserRepository 구현

이제 회원 정보를 조회하고 저장하기 위한 Repository를 생성합니다.

```java
package com.example.oauth2.repository;

import com.example.oauth2.entity.UserEntity;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository
        extends JpaRepository<UserEntity, Long> {

    Optional<UserEntity> findByUsername(String username);
}
```

여기서 중요한 부분은 다음과 같습니다.

```java
public interface UserRepository
        extends JpaRepository<UserEntity, Long>
```

`JpaRepository`의 첫 번째 제네릭 타입은 관리할 엔티티입니다.

두 번째 제네릭 타입은 엔티티의 기본키 타입입니다.

이번에는 다음과 같이 설정했습니다.

```text
Entity Type = UserEntity

ID Type = Long
```

따라서 Spring Data JPA에서 제공하는 기본적인 저장 및 조회 기능을 사용할 수 있습니다.

##### findByUsername()

```java
Optional<UserEntity> findByUsername(String username);
```

사용자 식별자를 기준으로 회원을 조회하는 메서드입니다.

Spring Data JPA는 메서드 이름을 분석하여 조회 조건을 구성합니다.

개념적으로 다음 SQL과 같은 조회를 수행합니다.

```sql
SELECT
    id,
    username,
    name,
    role
FROM users
WHERE username = ?;
```

실제로 생성되는 SQL의 컬럼 순서와 표현 방식은 Hibernate 및 설정에 따라 달라질 수 있습니다.

조회 결과가 존재하면 `Optional` 내부에 `UserEntity`가 포함됩니다.

반대로 회원이 존재하지 않으면 `Optional.empty()`가 반환됩니다.

이 결과를 활용하여 최초 로그인과 재로그인을 구분할 수 있습니다.

---

#### 7. 기존 CustomOAuth2UserService 구조

기존에는 외부 사용자 정보를 조회한 후 다음과 같이 처리했습니다.

```java
OAuth2User oAuth2User = super.loadUser(userRequest);

String registrationId =
        userRequest.getClientRegistration().getRegistrationId();

OAuth2Response oAuth2Response;

if ("naver".equals(registrationId)) {

    oAuth2Response =
            new NaverResponse(oAuth2User.getAttributes());

} else if ("google".equals(registrationId)) {

    oAuth2Response =
            new GoogleResponse(oAuth2User.getAttributes());

} else {

    throw new OAuth2AuthenticationException(
        new OAuth2Error("unsupported_provider")
    );
}
```

이후 사용자 식별자를 생성했습니다.

```java
String username =
        oAuth2Response.getProvider()
        + "_"
        + oAuth2Response.getProviderId();
```

그리고 다음과 같이 DTO를 생성했습니다.

```java
UserDTO userDTO = new UserDTO();

userDTO.setUsername(username);

userDTO.setName(oAuth2Response.getName());

userDTO.setRole("ROLE_USER");
```

이 구조에서는 회원의 기존 정보가 존재하는지 확인하지 않습니다.

또한 모든 로그인에서 기본 권한을 직접 설정합니다.

이 문제를 해결하기 위해 `UserRepository`를 활용하겠습니다.

---

#### 8. CustomOAuth2UserService에 DB 연동 추가

먼저 전체 코드입니다.

```java
package com.example.oauth2.service;

import com.example.oauth2.dto.CustomOAuth2User;
import com.example.oauth2.dto.GoogleResponse;
import com.example.oauth2.dto.NaverResponse;
import com.example.oauth2.dto.OAuth2Response;
import com.example.oauth2.dto.UserDTO;

import com.example.oauth2.entity.UserEntity;
import com.example.oauth2.repository.UserRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.user.OAuth2User;

import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CustomOAuth2UserService
        extends DefaultOAuth2UserService {

    private final UserRepository userRepository;

    @Override
    public OAuth2User loadUser(
            OAuth2UserRequest userRequest
    ) throws OAuth2AuthenticationException {

        // 1. 외부 OAuth2 사용자 정보 조회
        OAuth2User oAuth2User = super.loadUser(userRequest);

        // 2. 소셜 로그인 제공자 확인
        String registrationId =
                userRequest.getClientRegistration()
                        .getRegistrationId();

        // 3. 제공자별 사용자 정보 변환
        OAuth2Response oAuth2Response;

        if ("naver".equals(registrationId)) {

            oAuth2Response =
                    new NaverResponse(oAuth2User.getAttributes());

        } else if ("google".equals(registrationId)) {

            oAuth2Response =
                    new GoogleResponse(oAuth2User.getAttributes());

        } else {

            throw new OAuth2AuthenticationException(
                    new OAuth2Error("unsupported_provider")
            );
        }

        // 4. 외부 사용자 식별자 검증
        String providerId = oAuth2Response.getProviderId();

        if (providerId == null || providerId.isBlank()) {

            throw new OAuth2AuthenticationException(
                    new OAuth2Error("invalid_provider_user_id")
            );
        }

        // 5. 자체 사용자 식별자 생성
        String username =
                oAuth2Response.getProvider()
                + "_"
                + providerId;

        // 6. 기존 회원 조회
        UserEntity userEntity =
                userRepository.findByUsername(username)
                        .orElse(null);

        // 7. 최초 로그인 또는 재로그인 처리
        if (userEntity == null) {

            userEntity = new UserEntity(
                    username,
                    oAuth2Response.getName(),
                    "ROLE_USER"
            );

            userEntity = userRepository.save(userEntity);

        } else {

            // 기존 회원의 프로필 정보 갱신
            userEntity.updateProfile(oAuth2Response.getName());

            userEntity = userRepository.save(userEntity);
        }

        // 8. DB에 저장된 회원 정보로 DTO 생성
        UserDTO userDTO = new UserDTO();

        userDTO.setUsername(userEntity.getUsername());

        userDTO.setName(userEntity.getName());

        userDTO.setRole(userEntity.getRole());

        // 9. Spring Security 인증 사용자 객체 반환
        return new CustomOAuth2User(
                userDTO,
                oAuth2User.getAttributes()
        );
    }
}
```

위 코드는 앞서 구현한 `OAuth2Response`, `NaverResponse`, `GoogleResponse`, `CustomOAuth2User`를 재사용하는 구성입니다.

또한 `CustomOAuth2User`는 이전에 구현한 다음 생성자를 가진다고 가정합니다.

```java
public CustomOAuth2User(
        UserDTO userDTO,
        Map<String, Object> attributes
)
```

이제 핵심 코드를 단계별로 살펴보겠습니다.

---

#### 9. UserRepository 의존성 주입

```java
@Service
@RequiredArgsConstructor
public class CustomOAuth2UserService
        extends DefaultOAuth2UserService {

    private final UserRepository userRepository;
}
```

`UserRepository`를 생성자 주입 방식으로 전달받습니다.

`@RequiredArgsConstructor`는 Lombok에서 제공하는 어노테이션입니다.

`final` 필드를 초기화하는 생성자를 자동으로 생성합니다.

Spring은 해당 생성자를 통해 필요한 Bean을 주입합니다.

이제 `CustomOAuth2UserService`에서 회원 조회와 저장 기능을 사용할 수 있습니다.

#### 10. 기존 회원 조회

```java
UserEntity userEntity =
        userRepository.findByUsername(username)
                .orElse(null);
```

자체 사용자 식별자를 기준으로 회원 정보를 조회합니다.

예를 들어 다음 값으로 조회한다고 가정하겠습니다.

```text
username = google_987654321
```

데이터베이스에 해당 사용자가 존재한다면 기존 `UserEntity`가 반환됩니다.

존재하지 않는다면 `null`로 처리됩니다.

여기서는 기존 구현 흐름을 쉽게 이해하기 위해 `null`을 사용했지만, `Optional`을 그대로 활용해 분기하는 방식도 가능합니다.

#### 11. 신규 회원 저장

조회 결과 회원이 존재하지 않는다면 신규 회원을 등록합니다.

```java
if (userEntity == null) {

    userEntity = new UserEntity(
            username,
            oAuth2Response.getName(),
            "ROLE_USER"
    );

    userEntity = userRepository.save(userEntity);
}
```

먼저 `UserEntity`를 생성합니다.

이때 외부 제공자의 사용자 식별 정보와 이름을 사용합니다.

신규 회원이므로 기본 권한인 `ROLE_USER`를 부여합니다.

이후 다음 코드를 실행합니다.

```java
userRepository.save(userEntity);
```

Spring Data JPA는 엔티티의 상태를 확인하여 저장 작업을 수행합니다.

일반적으로 새로운 엔티티라면 JPA의 `persist()`를 활용하여 영속화합니다.

따라서 데이터베이스에는 새로운 회원이 등록됩니다.

개념적으로 다음과 같은 SQL이 실행될 수 있습니다.

```sql
INSERT INTO users (
    username,
    name,
    role
)
VALUES (
    'google_987654321',
    '홍길동',
    'ROLE_USER'
);
```

실제 SQL은 Hibernate가 생성하며, 컬럼 구성이나 INSERT 실행 시점은 매핑과 영속성 컨텍스트 상태에 따라 달라질 수 있습니다.

#### 12. 기존 회원 정보 갱신

기존 회원이 존재한다면 새로운 회원을 생성하지 않습니다.

```java
else {

    userEntity.updateProfile(oAuth2Response.getName());

    userEntity = userRepository.save(userEntity);
}
```

이 경우 기존 회원의 프로필 정보를 갱신합니다.

여기에서 중요한 점은 **기존 권한을 변경하지 않는다는 것**입니다.

다음과 같이 매번 기본 권한을 설정하지 않습니다.

```java
userEntity.setRole("ROLE_USER");
```

대신 DB에 저장된 기존 권한을 유지합니다.

예를 들어 다음과 같은 회원 정보가 있다고 가정하겠습니다.

```text
username = google_987654321
name     = 홍길동
role     = ROLE_ADMIN
```

사용자가 다시 로그인하더라도 다음 권한을 유지해야 합니다.

```text
ROLE_ADMIN
```

소셜 로그인에 성공했다는 이유로 기존 권한을 초기화하면 안 되기 때문입니다.

#### 13. DB 회원 정보로 UserDTO 생성

기존 구현에서는 외부 사용자 정보로 DTO를 직접 생성했습니다.

하지만 이제는 DB에서 조회하거나 저장한 회원 정보를 이용합니다.

```java
UserDTO userDTO = new UserDTO();

userDTO.setUsername(userEntity.getUsername());

userDTO.setName(userEntity.getName());

userDTO.setRole(userEntity.getRole());
```

이렇게 하면 데이터베이스에 저장된 권한을 인증 객체에 반영할 수 있습니다.

특히 다음 코드가 중요합니다.

```java
userDTO.setRole(userEntity.getRole());
```

기존에는 권한을 하드코딩했다면, 이제는 DB에 저장된 권한을 사용합니다.

따라서 사용자의 권한이 변경되더라도 다음 로그인에서 변경된 권한을 반영할 수 있습니다.

#### 14. CustomOAuth2User 반환

마지막으로 Spring Security가 사용할 인증 사용자 객체를 반환합니다.

```java
return new CustomOAuth2User(
        userDTO,
        oAuth2User.getAttributes()
);
```

`CustomOAuth2User`는 `OAuth2User`를 구현한 클래스입니다.

이 객체를 반환하면 Spring Security는 해당 사용자의 정보와 권한을 인증 과정에서 활용할 수 있습니다.

여기까지 진행하면 외부 인증 결과와 자체 회원 데이터베이스가 연결됩니다.

---

### 구조

#### 1. OAuth2 로그인과 DB 저장 전체 아키텍처

```mermaid
flowchart TD
    A["사용자"] --> B["네이버 또는 구글 로그인"]

    B --> C["OAuth2 인증 완료"]

    C --> D["사용자 정보 조회"]

    D --> E["CustomOAuth2UserService"]

    E --> F["OAuth2Response"]

    F --> G["자체 username 생성"]

    G --> H["UserRepository"]

    H --> I{"기존 회원 존재?"}

    I -->|No| J["UserEntity 생성"]
    J --> K["DB INSERT"]

    I -->|Yes| L["기존 UserEntity 조회"]
    L --> M["프로필 정보 갱신"]
    M --> N["DB UPDATE"]

    K --> O["저장된 회원 정보 반환"]
    N --> O

    O --> P["UserDTO 생성"]
    P --> Q["CustomOAuth2User 생성"]
    Q --> R["Spring Security 인증 완료"]
```

이 구조에서는 외부 인증과 회원 저장이 서로 연결되어 있지만 수행하는 책임은 다릅니다.

외부 OAuth2 인증 서버는 사용자 인증과 외부 사용자 정보 제공을 담당합니다.

`CustomOAuth2UserService`는 외부 사용자 정보를 자체 사용자 정보로 변환합니다.

`UserRepository`는 데이터베이스 조회 및 저장을 담당합니다.

`CustomOAuth2User`는 Spring Security가 사용할 인증 사용자 정보를 제공합니다.

#### 2. 최초 로그인 시퀀스

```mermaid
sequenceDiagram
    participant U as 사용자
    participant O as OAuth2 Provider
    participant S as CustomOAuth2UserService
    participant R as UserRepository
    participant DB as Database

    U->>O: 소셜 로그인
    O-->>S: 인증 완료 후 사용자 정보 제공

    S->>S: OAuth2Response 변환
    S->>S: username 생성

    S->>R: findByUsername(username)
    R->>DB: SELECT
    DB-->>R: 조회 결과 없음
    R-->>S: Optional.empty()

    S->>S: UserEntity 생성
    S->>R: save(userEntity)

    R->>DB: INSERT
    DB-->>R: 저장 완료
    R-->>S: 저장된 UserEntity

    S->>S: UserDTO 생성
    S->>S: CustomOAuth2User 생성
```

최초 로그인에서는 사용자가 존재하지 않으므로 새로운 회원을 등록합니다.

이때 등록된 회원 정보는 이후 로그인에서 재사용할 수 있습니다.

#### 3. 재로그인 시퀀스

```mermaid
sequenceDiagram
    participant U as 사용자
    participant O as OAuth2 Provider
    participant S as CustomOAuth2UserService
    participant R as UserRepository
    participant DB as Database

    U->>O: 소셜 로그인
    O-->>S: 인증 완료 후 사용자 정보 제공

    S->>S: username 생성

    S->>R: findByUsername(username)
    R->>DB: SELECT
    DB-->>R: 기존 회원
    R-->>S: UserEntity

    S->>S: 프로필 정보 갱신
    S->>R: save(userEntity)

    R->>DB: UPDATE
    DB-->>R: 저장 완료

    S->>S: DB에 저장된 권한 확인
    S->>S: CustomOAuth2User 생성
```

재로그인에서는 기존 회원을 사용합니다.

특히 기존 회원의 권한을 유지한다는 점이 중요합니다.

---

### 실무에서의 활용

#### 1. 회원 조회와 저장을 별도 서비스로 분리

현재는 `CustomOAuth2UserService` 내부에서 사용자 정보 조회와 DB 저장을 모두 처리합니다.

작은 애플리케이션에서는 이해하기 쉽지만, 실제 서비스에서는 인증 처리와 회원 관리의 책임이 혼합될 수 있습니다.

따라서 다음과 같은 구조를 고려할 수 있습니다.

```text
CustomOAuth2UserService
        |
        v
OAuth2Response 변환
        |
        v
SocialMemberService
        |
        +---- 회원 조회
        |
        +---- 신규 회원 저장
        |
        +---- 기존 회원 정보 갱신
        |
        v
UserDTO
        |
        v
CustomOAuth2User
```

`CustomOAuth2UserService`는 외부 인증 결과를 처리합니다.

반면 `SocialMemberService`는 자체 회원 관리 로직을 담당합니다.

이러한 구조에서는 신규 회원 등록 정책이나 권한 관리 정책이 변경되어도 외부 OAuth2 인증 처리 코드를 크게 수정하지 않아도 됩니다.

#### 2. DB 트랜잭션 범위를 명확하게 설정

회원 조회와 저장은 데이터베이스 작업입니다.

따라서 필요한 경우 하나의 트랜잭션으로 처리할 수 있습니다.

예를 들어 회원 저장 로직을 별도의 서비스로 분리한 뒤 `@Transactional`을 적용할 수 있습니다.

```java
@Service
@RequiredArgsConstructor
public class SocialMemberService {

    private final UserRepository userRepository;

    @Transactional
    public UserEntity saveOrUpdate(
            String username,
            String name
    ) {

        UserEntity userEntity =
                userRepository.findByUsername(username)
                        .orElse(null);

        if (userEntity == null) {

            return userRepository.save(
                    new UserEntity(
                            username,
                            name,
                            "ROLE_USER"
                    )
            );
        }

        userEntity.updateProfile(name);

        return userEntity;
    }
}
```

이 경우 기존 회원을 조회한 뒤 프로필 정보를 갱신하면 JPA의 변경 감지 기능을 활용할 수 있습니다.

트랜잭션 안에서 조회한 엔티티는 영속성 컨텍스트에 의해 관리됩니다.

따라서 필드가 변경되면 트랜잭션 종료 시점에 변경된 상태가 데이터베이스에 반영될 수 있습니다.

반면 별도의 트랜잭션 없이 조회와 변경을 수행하면 변경 감지의 적용 범위가 달라질 수 있으므로 주의해야 합니다.

여기에서 중요한 설계 원칙이 있습니다.

**외부 OAuth2 API 호출까지 DB 트랜잭션에 포함하지 않는 것이 좋습니다.**

예를 들어 다음과 같은 구조는 피하는 편이 좋습니다.

```text
DB 트랜잭션 시작
        |
        v
네이버 API 호출
        |
        v
사용자 정보 조회
        |
        v
DB 작업
        |
        v
트랜잭션 종료
```

외부 API의 응답이 지연되면 트랜잭션도 불필요하게 길어질 수 있기 때문입니다.

따라서 외부 사용자 정보를 먼저 확보하고, 이후 DB 작업 구간에만 트랜잭션을 적용하는 구조가 적절합니다.

#### 3. 조회 후 INSERT 과정의 동시성 문제

다음 로직을 살펴보겠습니다.

```java
UserEntity userEntity =
        userRepository.findByUsername(username)
                .orElse(null);

if (userEntity == null) {

    userRepository.save(
            new UserEntity(
                    username,
                    name,
                    "ROLE_USER"
            )
    );
}
```

겉으로 보기에는 문제가 없어 보입니다.

하지만 동일한 사용자가 거의 동시에 두 번의 로그인 요청을 보내면 어떻게 될까요?

```text
요청 A                       요청 B
   |                            |
   v                            v
회원 조회                     회원 조회
   |                            |
   v                            v
회원 없음                     회원 없음
   |                            |
   v                            v
INSERT 시도                  INSERT 시도
```

두 요청 모두 회원이 없다고 판단할 수 있습니다.

이 경우 중복 회원 생성 문제가 발생할 수 있습니다.

따라서 애플리케이션 코드에서 조회 후 저장하는 것만으로는 충분하지 않습니다.

데이터베이스에도 유니크 제약조건을 설정해야 합니다.

```java
@UniqueConstraint(
    name = "uk_users_username",
    columnNames = "username"
)
```

유니크 제약조건이 있으면 동일한 username으로 두 개의 회원을 저장하려는 시도 중 하나는 제약조건 위반으로 실패할 수 있습니다.

다만 제약조건만으로 로그인 요청이 모두 정상 완료되는 것은 아닙니다.

실제 운영 환경에서는 중복 키 충돌이 발생했을 때 해당 트랜잭션을 종료하고 새로운 트랜잭션에서 기존 회원을 다시 조회하는 방식 등을 고려해야 합니다.

#### 4. 이메일을 회원 고유 식별자로 사용하지 않는다

네이버와 구글은 사용자 이메일 정보를 제공할 수 있습니다.

하지만 이메일은 사용자에 의해 변경될 수 있습니다.

또한 동일한 사용자가 서로 다른 소셜 로그인 계정을 사용할 수도 있습니다.

따라서 이메일이 같다는 이유만으로 두 소셜 계정을 동일한 회원으로 자동 연결하는 것은 위험합니다.

사용자 식별에는 제공자와 제공자 사용자 ID를 함께 사용하는 것이 적절합니다.

```text
provider = GOOGLE
providerId = 987654321
```

```text
provider = NAVER
providerId = 123456789
```

실무에서는 두 값을 별도 컬럼으로 저장하는 방식도 고려할 수 있습니다.

#### 5. 자체 회원 PK와 소셜 계정 ID를 분리

현재 구현에서는 `provider + providerId`를 조합하여 username을 생성했습니다.

간단한 프로젝트에서는 충분히 사용할 수 있는 방식입니다.

하지만 여러 소셜 계정을 하나의 회원에 연결하려면 별도의 소셜 계정 테이블을 사용하는 것이 더 유리합니다.

예를 들어 다음과 같은 구조를 고려할 수 있습니다.

```text
users
--------------------
id
name
role
status
created_at


social_accounts
--------------------
id
user_id
provider
provider_user_id
created_at
```

관계를 표현하면 다음과 같습니다.

```mermaid
erDiagram
    USERS ||--o{ SOCIAL_ACCOUNTS : has

    USERS {
        bigint id PK
        varchar name
        varchar role
        varchar status
        datetime created_at
    }

    SOCIAL_ACCOUNTS {
        bigint id PK
        bigint user_id FK
        varchar provider
        varchar provider_user_id
        datetime created_at
    }
```

이 구조에서는 자체 회원과 외부 소셜 계정을 분리하여 관리합니다.

따라서 하나의 회원이 네이버와 구글 계정을 모두 연동하는 기능을 구현하기 편리합니다.

단, 서로 다른 소셜 계정을 연결할 때는 계정 소유권을 확인하는 별도의 절차가 필요합니다.

#### 6. 기존 회원의 권한을 초기화하지 않는다

신규 회원에게 다음과 같은 기본 권한을 부여할 수 있습니다.

```java
new UserEntity(
        username,
        name,
        "ROLE_USER"
);
```

하지만 기존 회원에게는 DB에 저장된 권한을 사용해야 합니다.

예를 들어 관리자의 권한이 다음과 같다고 가정하겠습니다.

```text
ROLE_ADMIN
```

재로그인 시 다음과 같이 덮어쓰면 안 됩니다.

```java
userDTO.setRole("ROLE_USER");
```

대신 다음과 같이 처리합니다.

```java
userDTO.setRole(userEntity.getRole());
```

이렇게 하면 회원별 권한 정책을 유지할 수 있습니다.

#### 7. 탈퇴 및 정지 회원 정책을 고려

소셜 로그인에 성공했다고 해서 반드시 자체 서비스 로그인을 허용해야 하는 것은 아닙니다.

예를 들어 다음과 같은 회원 상태를 관리할 수 있습니다.

```text
ACTIVE
SUSPENDED
WITHDRAWN
```

이미 정지된 회원이 구글 로그인에 성공했다고 가정하겠습니다.

구글에서는 해당 사용자의 인증에 성공할 수 있습니다.

하지만 자체 서비스에서는 회원 상태를 확인한 뒤 로그인 허용 여부를 결정해야 합니다.

따라서 회원 상태는 외부 인증 정보가 아니라 자체 데이터베이스에 저장된 정보를 기준으로 판단해야 합니다.

#### 8. Google OIDC 사용자 서비스의 차이

구글은 OpenID Connect를 지원합니다.

따라서 다음과 같이 `openid` Scope가 포함되어 있다면 일반 OAuth2 사용자 서비스와 다른 인증 경로가 사용될 수 있습니다.

```properties
spring.security.oauth2.client.registration.google.scope=openid,profile,email
```

Spring Security에서는 일반 OAuth2 사용자 정보 처리를 위해 `DefaultOAuth2UserService`를 사용합니다.

반면 OIDC 사용자 정보 처리를 위해서는 `OidcUserService`를 사용할 수 있습니다.

| 구분 | 네이버 일반 OAuth2 | 구글 OIDC |
|---|---|---|
| 대표 사용자 서비스 | DefaultOAuth2UserService | OidcUserService |
| 요청 객체 | OAuth2UserRequest | OidcUserRequest |
| 인증 사용자 인터페이스 | OAuth2User | OidcUser |
| 사용자 식별자 | id | sub |
| 설정 | userService() | oidcUserService() |

따라서 네이버에서는 `CustomOAuth2UserService`가 정상적으로 실행되더라도 구글에서는 동일한 서비스가 실행되지 않을 수 있습니다.

이 경우 다음과 같이 OIDC 사용자 서비스를 별도로 등록해야 합니다.

```java
.oauth2Login(oauth2 -> oauth2
    .userInfoEndpoint(userInfo -> userInfo
        .userService(customOAuth2UserService)
        .oidcUserService(customOidcUserService)
    )
)
```

여기서 `customOidcUserService`는 구글 사용자 정보를 처리하기 위한 OIDC 사용자 서비스입니다.

구글 OIDC 경로에서도 앞서 구성한 회원 조회 및 저장 로직을 재사용할 수 있도록 회원 관리 기능을 별도 서비스로 분리하는 것이 좋습니다.

또한 OIDC 사용자는 ID Token과 UserInfo 등 OIDC 인증 정보를 유지해야 하므로, 일반 OAuth2 사용자 객체로 단순 변환하지 않도록 주의해야 합니다.

#### 9. 회원 DB 저장과 OAuth2 Access Token 저장은 다르다

이번에 저장하는 정보는 자체 서비스의 회원 정보입니다.

```text
username
name
role
```

반면 외부 OAuth2 인증 서버에서 발급받은 Access Token은 별도의 인증 정보입니다.

따라서 회원 정보를 저장하는 `UserEntity`에 외부 Access Token을 반드시 저장해야 하는 것은 아닙니다.

외부 Access Token을 장기간 보관해야 하는 기능이 있다면 토큰의 저장 필요성, 암호화, 만료 및 갱신 정책을 별도로 검토해야 합니다.

회원 관리와 외부 OAuth2 토큰 관리는 서로 다른 책임이라는 점을 구분해야 합니다.

#### 10. 운영 환경에서는 스키마 변경을 자동화된 마이그레이션으로 관리

개발 환경에서는 다음 설정을 사용할 수 있습니다.

```properties
spring.jpa.hibernate.ddl-auto=update
```

하지만 운영 환경에서는 이 설정에만 의존하지 않는 것이 좋습니다.

특히 회원 데이터는 서비스의 핵심 데이터이기 때문에 스키마 변경을 신중하게 관리해야 합니다.

운영 환경에서는 다음과 같은 방식을 고려할 수 있습니다.

```text
Flyway 또는 Liquibase
          |
          v
마이그레이션 파일 관리
          |
          v
배포 과정에서 스키마 변경
          |
          v
애플리케이션 실행
```

애플리케이션에서는 다음과 같이 스키마 검증을 수행하도록 구성할 수 있습니다.

```properties
spring.jpa.hibernate.ddl-auto=validate
```

이를 통해 의도하지 않은 자동 스키마 변경을 줄일 수 있습니다.

#### 11. 로그인 성공 이후 JWT 발급 기준

OAuth2 로그인에 성공했다면 자체 JWT를 발급할 수 있습니다.

이때 외부 제공자가 전달한 이메일이나 이름보다는 DB에 저장된 회원 식별자와 권한 정보를 활용하는 것이 적절합니다.

예를 들어 다음과 같은 구조입니다.

```text
OAuth2 인증 성공
        |
        v
회원 DB 조회
        |
        v
자체 회원 ID 확인
        |
        v
회원 상태 및 권한 확인
        |
        v
JWT 발급
```

JWT의 사용자 식별자에는 외부 소셜 ID보다 자체 회원 PK를 사용하는 방식도 고려할 수 있습니다.

이렇게 하면 사용자가 여러 소셜 로그인 계정을 연동하더라도 자체 서비스에서는 동일한 회원으로 관리할 수 있습니다.

#### 12. 회원 저장 과정의 테스트

회원 저장 기능을 구현했다면 다음 상황을 검증해야 합니다.

| 테스트 상황 | 기대 결과 |
|---|---|
| 신규 구글 로그인 | 새로운 회원 INSERT |
| 동일 구글 계정 재로그인 | 기존 회원 재사용 |
| 신규 네이버 로그인 | 새로운 회원 INSERT |
| 서로 다른 제공자의 동일 ID | 서로 다른 계정으로 식별 |
| 기존 관리자 재로그인 | ROLE_ADMIN 유지 |
| 이름 변경 후 재로그인 | 프로필 갱신 정책에 따라 반영 |
| 사용자 식별자 누락 | 인증 실패 |
| 동일 계정 동시 최초 로그인 | 유니크 제약조건으로 중복 저장 방지 |
| 정지 회원 로그인 | 자체 회원 정책에 따라 거부 |
| DB 연결 장애 | 로그인 실패 및 장애 기록 |

특히 동일한 사용자가 여러 번 로그인하더라도 불필요하게 새로운 회원이 생성되지 않는지 확인해야 합니다.

---

### 정리

Spring Security OAuth2 Client를 활용하여 외부 인증 서버로부터 사용자 정보를 가져왔다면, 다음 단계에서는 자체 회원 데이터베이스와 연결해야 합니다.

이를 위해 Spring Data JPA를 활용하여 `UserEntity`와 `UserRepository`를 구현했습니다.

`UserEntity`는 자체 서비스에 저장할 회원 정보를 표현합니다.

`UserRepository`는 회원 조회 및 저장 기능을 제공합니다.

`CustomOAuth2UserService`에서는 외부 OAuth2 사용자 정보를 공통 형태로 변환하고, 데이터베이스에서 기존 회원을 조회합니다.

기존 회원이 존재하지 않으면 새로운 회원을 생성합니다.

이미 가입한 회원이라면 기존 회원 정보를 활용하고, 필요한 프로필 정보만 갱신합니다.

특히 기존 회원의 권한을 유지하는 것이 중요합니다.

전체 구조를 정리하면 다음과 같습니다.

```text
네이버 / 구글 로그인
        |
        v
OAuth2 사용자 정보 조회
        |
        v
OAuth2Response
        |
        v
provider + providerId
        |
        v
UserRepository
        |
        +---- 신규 회원 ----> INSERT
        |
        +---- 기존 회원 ----> UPDATE
        |
        v
UserEntity
        |
        v
UserDTO
        |
        v
CustomOAuth2User
        |
        v
Spring Security 인증 완료
```

이러한 방식은 외부 인증 시스템과 자체 회원 시스템을 연결하는 가장 기본적인 구조입니다.

다만 실제 운영 환경에서는 단순한 조회 후 저장 로직만으로 충분하지 않습니다.

동시 로그인 요청에 따른 중복 회원 생성 문제를 방지하기 위해 데이터베이스 유니크 제약조건이 필요합니다.

또한 DB 트랜잭션과 외부 API 호출의 책임을 분리하고, 회원 권한 및 계정 상태를 자체 데이터베이스 기준으로 관리해야 합니다.

여러 소셜 로그인 제공자를 지원하거나 하나의 회원에 여러 계정을 연동하려면 자체 회원과 소셜 계정 정보를 별도 테이블로 분리하는 방식도 고려할 수 있습니다.

특히 구글 OpenID Connect에서는 일반 OAuth2 사용자 서비스와 다른 `OidcUserService`가 사용될 수 있으므로, 회원 저장 로직을 공통 서비스로 분리해 재사용하는 것이 좋습니다.

이 과정을 통해 OAuth2 로그인으로 확보한 사용자 정보를 자체 서비스의 회원 데이터로 관리하고, 이후 JWT 기반 인증 시스템과 연결할 수 있습니다.

#### 한 줄 요약

**Spring Security OAuth2 Client에서 소셜 로그인 사용자 정보를 DB에 저장하려면 `UserEntity`와 `UserRepository`를 구성하고, `CustomOAuth2UserService`에서 기존 회원을 조회하여 최초 로그인 시 INSERT, 재로그인 시 기존 회원 정보를 활용하도록 구현해야 합니다.**
