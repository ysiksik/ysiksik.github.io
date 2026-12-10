---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 코코의 락을 걸었는데 왜 뚫릴까
date: '2026-12-10 00:00:00 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 코코의 락을 걸었는데 왜 뚫릴까
[https://youtu.be/FOaelgc0hIc?si=E52EPm84GH-xE15f](https://youtu.be/FOaelgc0hIc?si=E52EPm84GH-xE15f)

# 코코의 락을 걸었는데 왜 뚫릴까
* toc
{:toc}

---


### 락을 걸었는데 왜 동시성 문제가 발생할까? - MySQL InnoDB, JPA 낙관적·비관적 락, MVCC와 조건부 UPDATE

백엔드 서비스를 개발하다 보면 특정 자원의 개수를 제한해야 하는 기능을 구현하게 됩니다.

대표적으로 다음과 같은 기능이 있습니다.

- 선착순 쿠폰 발급
- 스터디 모집 정원 관리
- 콘서트 좌석 예약
- 한정 수량 상품 판매
- 이벤트 참여 인원 제한
- 강의 수강 신청
- 재고 차감

이러한 기능에는 공통적인 요구사항이 있습니다.

**동시에 여러 요청이 들어오더라도 정해진 수량을 초과해서는 안 됩니다.**

예를 들어 최대 10명까지 가입할 수 있는 스터디가 있다고 가정하겠습니다.

현재 가입 인원은 9명입니다.

사용자 A와 사용자 B가 거의 동시에 가입을 요청합니다.

```text
스터디 정원: 10명

현재 가입 인원: 9명

남은 자리: 1명
```

일반적인 가입 로직은 다음과 같이 구현할 수 있습니다.

```java
@Transactional
public void join(Long studyId, Long memberId) {

    Study study = studyRepository.findById(studyId)
            .orElseThrow();

    long count = studyMemberRepository.countByStudyId(studyId);

    if (count >= 10) {
        throw new StudyFullException();
    }

    StudyMember studyMember =
            new StudyMember(studyId, memberId);

    studyMemberRepository.save(studyMember);
}
```

코드만 보면 문제가 없어 보입니다.

먼저 스터디 정보를 조회합니다.

이후 현재 가입 인원을 확인합니다.

정원보다 적다면 새로운 회원을 등록합니다.

하지만 두 요청이 동시에 처리되면 예상하지 못한 문제가 발생할 수 있습니다.

```text
현재 가입 인원: 9명

Transaction A           Transaction B
     |                       |
     | SELECT COUNT(*)       |
     |------> 9              |
     |                       |
     |                  SELECT COUNT(*)
     |                       |
     |                       9
     |                       |
     | 정원 미달             | 정원 미달
     |                       |
     | INSERT Member A       |
     |                       |
     |                  INSERT Member B
     |                       |
     | COMMIT                |
     |                       |
     |                  COMMIT
     |                       |
     v                       v

최종 가입 인원: 11명
```

두 트랜잭션 모두 9명이라는 값을 확인했습니다.

각자 한 명씩 추가했기 때문에 최종 가입 인원은 11명이 됩니다.

스터디의 정원은 10명이지만 실제 가입 인원은 이를 초과했습니다.

이러한 문제는 전형적인 동시성 문제입니다.

그런데 여기서 중요한 질문이 있습니다.

**이 문제를 해결하기 위해 락을 적용했는데도 정원이 초과된다면 무엇이 잘못된 것일까요?**

낙관적 락을 사용했지만 충돌이 감지되지 않을 수 있습니다.

비관적 락을 사용했지만 특정 가입 경로에서 이를 우회할 수도 있습니다.

심지어 다른 트랜잭션의 락 때문에 기다렸는데도 정원이 초과될 수 있습니다.

이러한 문제를 이해하려면 단순히 락의 종류를 암기하는 것으로는 부족합니다.

다음 세 가지를 함께 이해해야 합니다.

1. 어떤 비즈니스 규칙을 보호해야 하는가?
2. 해당 규칙에 영향을 주는 데이터와 작업은 무엇인가?
3. 모든 작업이 동일한 동시성 제어 방식을 따르고 있는가?

이번 글에서는 스터디 정원 관리 기능을 예시로 낙관적 락과 비관적 락의 한계를 살펴보고, MySQL InnoDB의 MVCC와 외래키 잠금 원리를 분석한 뒤 안정적인 동시성 제어 구조를 설계해 보겠습니다.

---

### 개념

#### 동시성 문제란?

동시성 문제는 여러 작업이 같은 데이터에 동시에 접근하거나 변경하면서 예상하지 못한 결과가 발생하는 문제입니다.

예를 들어 다음과 같은 코드가 있다고 가정하겠습니다.

```java
int count = study.getMemberCount();

if (count < 10) {
    study.setMemberCount(count + 1);
}
```

단일 스레드에서 실행한다면 문제가 없어 보입니다.

하지만 여러 스레드가 동시에 실행한다면 다음과 같은 상황이 발생할 수 있습니다.

```text
초기 값: 9

Thread A                   Thread B
   |                          |
   | count = 9                |
   |                          |
   |                     count = 9
   |                          |
   | count + 1                |
   |                          |
   |                     count + 1
   |                          |
   | UPDATE count = 10        |
   |                          |
   |                     UPDATE count = 10
   |                          |
   v                          v

최종 값: 10
```

실제로는 두 번의 증가 요청이 처리되었지만 최종 값은 10입니다.

이러한 문제를 **Lost Update(갱신 손실)**라고 합니다.

반면 스터디 정원 문제에서는 다른 현상이 발생합니다.

```text
현재 인원: 9명

A: 현재 인원 9명 확인

B: 현재 인원 9명 확인

A: 회원 추가

B: 회원 추가

최종 인원: 11명
```

두 트랜잭션이 서로 다른 회원 행을 추가했기 때문에 동일한 행을 덮어쓰는 문제는 아닙니다.

대신 여러 행에 걸친 비즈니스 제약이 깨지는 문제입니다.

이러한 유형은 넓은 의미에서 **Check-Then-Act 경쟁 상태(Race Condition)**로 이해할 수 있습니다.

즉, 다음 두 작업이 원자적으로 처리되지 않는 것이 문제입니다.

```text
현재 인원 확인

+

회원 등록
```

이 두 작업이 별도의 동시성 제어 없이 수행되면 다른 요청이 중간에 끼어들 수 있습니다.

---

### 비즈니스 불변식(Invariant)이란?

동시성 문제를 해결하기 전에 알아야 할 개념이 있습니다.

바로 **비즈니스 불변식(Business Invariant)**입니다.

불변식은 시스템이 어떤 상황에서도 유지해야 하는 조건입니다.

스터디 정원 관리에서는 다음과 같은 불변식이 존재합니다.

```text
현재 가입 인원 <= 최대 모집 인원
```

수식으로 표현하면 다음과 같습니다.

\[
0 \leq \text{memberCount} \leq \text{capacity}
\]

예를 들어 다음 상태는 유효합니다.

```text
memberCount = 9

capacity = 10
```

하지만 다음 상태는 허용해서는 안 됩니다.

```text
memberCount = 11

capacity = 10
```

중요한 것은 이 불변식이 `studies` 테이블의 특정 컬럼 하나에만 적용되는 규칙이 아니라는 사실입니다.

실제 가입 인원이 `study_members` 테이블의 행 개수로 결정된다면 두 테이블이 함께 이 규칙에 관여합니다.

따라서 어떤 테이블에 락을 걸어야 하는지 결정하기 전에 먼저 불변식을 정의해야 합니다.

**락은 데이터 자체를 보호하기 위한 목적만으로 사용하는 것이 아니라, 데이터에 적용되는 비즈니스 불변식을 보호하기 위한 수단입니다.**

---

### 왜 사용하는가?

#### 1. 동시에 들어오는 요청을 올바르게 처리하기 위해

사용자가 한 명씩 가입한다면 간단한 인원 확인 로직만으로도 정상적으로 동작할 수 있습니다.

하지만 실제 서비스에서는 요청이 거의 같은 순간에 들어올 수 있습니다.

예를 들어 인기 강의가 개설되거나 선착순 이벤트가 시작되면 짧은 시간에 수많은 요청이 발생할 수 있습니다.

```text
             사용자 A
                |
             사용자 B
                |
             사용자 C
                |
             사용자 D
                |
                v

           Spring Boot
                |
                v

             Database
```

각 요청은 서로 다른 스레드 또는 서버 인스턴스에서 처리될 수 있습니다.

따라서 단순히 Java 메서드 내부에서 순서대로 코드를 작성했다고 해서 전체 요청이 순차적으로 처리되는 것은 아닙니다.

#### 2. 데이터베이스의 일관성을 유지하기 위해

데이터베이스에 저장된 값이 비즈니스 규칙을 위반하면 이후 기능에서도 문제가 발생할 수 있습니다.

예를 들어 정원이 초과된 스터디에서는 다음과 같은 문제가 발생할 수 있습니다.

- 실제 모집 인원과 화면에 표시되는 인원이 다름
- 추가 가입 요청 처리 기준이 모호해짐
- 정원 제한 정책 위반
- 관리자 승인 처리에서 잘못된 결과 발생
- 정원 변경 시 데이터 정합성 문제 발생

따라서 동시성 제어는 단순히 특정 API가 정상 동작하도록 만드는 작업이 아닙니다.

시스템 전체에서 데이터의 일관성을 유지하기 위한 설계입니다.

#### 3. 여러 서버 인스턴스에서도 동일한 규칙을 보장하기 위해

Spring Boot 애플리케이션이 여러 인스턴스로 실행되는 상황을 생각해 보겠습니다.

```mermaid
flowchart TD
    A["Client A"]
    B["Client B"]

    LB["Load Balancer"]

    S1["Spring Boot Instance 1"]
    S2["Spring Boot Instance 2"]

    DB["MySQL"]

    A --> LB
    B --> LB

    LB --> S1
    LB --> S2

    S1 --> DB
    S2 --> DB
```

이 경우 각 서버 인스턴스는 독립적인 JVM 메모리를 사용합니다.

따라서 Java의 `synchronized`만으로는 여러 인스턴스 사이의 동시성을 제어할 수 없습니다.

예를 들어 다음과 같은 코드는 하나의 JVM 내부에서만 동기화를 제공합니다.

```java
public synchronized void join(
        Long studyId,
        Long memberId
) {
    // 가입 처리
}
```

서버 인스턴스가 두 개라면 서로 다른 인스턴스에서 실행되는 메서드 사이에는 동일한 Java 모니터 락이 적용되지 않습니다.

따라서 여러 서버 인스턴스에서 공유하는 데이터베이스의 동시성 제어 기능을 활용할 필요가 있습니다.

---

### 예제 - 스터디 가입 시스템

이제 실제 데이터 구조를 정의해 보겠습니다.

정원이 10명인 스터디가 있습니다.

스터디 정보는 `studies` 테이블에 저장됩니다.

가입한 회원 정보는 `study_members` 테이블에 저장됩니다.

#### studies 테이블

```sql
CREATE TABLE studies (
    id BIGINT PRIMARY KEY,
    title VARCHAR(100) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
) ENGINE = InnoDB;
```

각 컬럼의 의미는 다음과 같습니다.

| 컬럼 | 의미 |
|---|---|
| `id` | 스터디 식별자 |
| `title` | 스터디 이름 |
| `version` | 낙관적 락을 위한 버전 |

#### study_members 테이블

```sql
CREATE TABLE study_members (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    study_id BIGINT NOT NULL,
    member_id BIGINT NOT NULL,

    CONSTRAINT fk_study_member_study
        FOREIGN KEY (study_id)
        REFERENCES studies(id),

    CONSTRAINT uk_study_member
        UNIQUE (study_id, member_id)
) ENGINE = InnoDB;
```

여기서 `study_id`는 `studies` 테이블을 참조하는 외래키입니다.

또한 다음 제약조건을 추가했습니다.

```sql
UNIQUE (study_id, member_id)
```

이는 하나의 회원이 동일한 스터디에 중복 가입하는 것을 방지하기 위한 제약조건입니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

**studies**

| id | title | version |
|---|---|---|
| 1 | 알고리즘 스터디 | 0 |

**study_members**

| id | member_id | study_id |
|---|---|---|
| 1 | 101 | 1 |
| 2 | 102 | 1 |
| 3 | 103 | 1 |
| ... | ... | ... |
| 9 | 109 | 1 |

현재 가입 인원은 다음 SQL로 확인할 수 있습니다.

```sql
SELECT COUNT(*)
FROM study_members
WHERE study_id = 1;
```

조회 결과는 다음과 같습니다.

```text
9
```

이제 두 사용자가 동시에 가입하는 상황을 살펴보겠습니다.

---

### 첫 번째 문제 - 일반적인 SELECT와 INSERT

가장 단순한 가입 로직은 현재 인원을 확인하고 정원이 남아 있다면 회원을 추가하는 것입니다.

```java
@Transactional
public void join(Long studyId, Long memberId) {

    long count = studyMemberRepository.countByStudyId(studyId);

    if (count >= 10) {
        throw new StudyFullException();
    }

    studyMemberRepository.save(
            new StudyMember(studyId, memberId)
    );
}
```

이 코드의 문제는 다음 두 작업이 분리되어 있다는 점입니다.

```text
SELECT COUNT(*)

INSERT INTO study_members
```

두 트랜잭션이 같은 순간에 실행되면 모두 정원이 남아 있다고 판단할 수 있습니다.

#### Transaction A

```sql
START TRANSACTION;

SELECT COUNT(*)
FROM study_members
WHERE study_id = 1;

-- 결과: 9
```

#### Transaction B

```sql
START TRANSACTION;

SELECT COUNT(*)
FROM study_members
WHERE study_id = 1;

-- 결과: 9
```

A가 회원을 추가합니다.

```sql
INSERT INTO study_members(study_id, member_id)
VALUES (1, 110);
```

아직 커밋하지 않았다면 다른 트랜잭션의 일반 조회에서는 이 행이 보이지 않을 수 있습니다.

B도 가입 가능한 상태라고 판단하고 회원을 추가합니다.

```sql
INSERT INTO study_members(study_id, member_id)
VALUES (1, 111);
```

두 트랜잭션이 모두 커밋하면 최종 가입 인원은 11명이 됩니다.

여기서 중요한 개념이 MySQL InnoDB의 MVCC입니다.

---

### MVCC(Multi-Version Concurrency Control)란?

MVCC는 Multi-Version Concurrency Control의 약자입니다.

데이터의 여러 버전을 관리하여 트랜잭션이 일관된 데이터를 읽을 수 있도록 지원하는 동시성 제어 방식입니다.

MySQL InnoDB에서는 일반적인 `SELECT`가 MVCC 기반의 일관된 읽기(Consistent Read)를 수행할 수 있습니다.

예를 들어 다음 상황을 생각해 보겠습니다.

```text
Transaction A

회원 1명 INSERT

아직 COMMIT하지 않음
```

다른 트랜잭션에서는 A가 아직 커밋하지 않은 데이터를 일반적으로 조회할 수 없습니다.

```text
Transaction B

SELECT COUNT(*)

결과: 9
```

이러한 동작은 다른 트랜잭션에서 커밋하지 않은 데이터를 읽지 않도록 보호합니다.

하지만 비즈니스 로직에서는 문제가 될 수 있습니다.

B는 현재 조회한 9명이라는 값만을 기준으로 가입 가능 여부를 판단하기 때문입니다.

따라서 다음 두 가지를 구분해야 합니다.

**데이터베이스 관점**

> 다른 트랜잭션의 미커밋 데이터를 읽지 않는 것은 정상적인 격리 동작입니다.

**비즈니스 관점**

> 여러 트랜잭션이 같은 과거 상태를 기준으로 가입 여부를 판단하면 정원 제한이 깨질 수 있습니다.

이 문제를 해결하려면 단순한 조회와 추가 작업 사이의 경쟁 상태를 제어해야 합니다.

---

### MySQL REPEATABLE READ란?

MySQL InnoDB의 기본 트랜잭션 격리 수준은 `REPEATABLE READ`입니다.

이 격리 수준에서는 일반적인 일관된 읽기가 하나의 트랜잭션 내에서 동일한 스냅샷을 기준으로 수행됩니다.

중요한 것은 스냅샷이 생성되는 시점입니다.

일반적인 `REPEATABLE READ` 트랜잭션에서는 최초의 일관된 읽기 시점에 Read View가 생성됩니다.

그 이후 일반적인 일관된 읽기는 같은 Read View를 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Transaction B
    |
    v
SELECT COUNT(*)
    |
    v
Read View 생성
    |
    v
결과: 9
    |
    v
다른 트랜잭션 COMMIT
    |
    v
SELECT COUNT(*)
    |
    v
같은 Read View 사용
    |
    v
결과: 9
```

단, 자신의 트랜잭션에서 직접 변경한 데이터는 이러한 일반적인 스냅샷 읽기에서도 반영되어 보일 수 있습니다.

여기서 중요한 것은 **다른 트랜잭션이 커밋했다는 사실만으로 기존 Read View가 자동으로 최신 상태로 변경되지는 않는다는 점**입니다.

이 개념은 뒤에서 설명할 비관적 락의 문제를 이해하는 데 중요합니다.

---

### 두 번째 시도 - @Version을 이용한 낙관적 락

동시성 문제를 해결하기 위해 먼저 낙관적 락을 적용해 보겠습니다.

낙관적 락은 여러 트랜잭션이 동시에 작업하더라도 충돌이 자주 발생하지 않을 것이라고 가정하고, 데이터 변경 시점에 충돌을 감지하는 방식입니다.

JPA에서는 `@Version`을 이용해 구현할 수 있습니다.

#### Study 엔티티

```java
@Entity
@Table(name = "studies")
public class Study {

    @Id
    private Long id;

    private String title;

    @Version
    private Long version;
}
```

이제 `Study` 엔티티에 버전 정보가 추가되었습니다.

그렇다면 두 사람이 동시에 가입할 때 충돌을 감지할 수 있을까요?

**현재 가입 로직에서는 그렇지 않을 수 있습니다.**

이유를 이해하려면 `@Version`이 어떻게 동작하는지 알아야 합니다.

---

### @Version의 동작 원리

JPA의 `@Version`은 엔티티의 버전 정보를 이용해 동시 변경 충돌을 감지하는 기능입니다.

예를 들어 다음 데이터가 있다고 가정하겠습니다.

```text
Study ID = 1

Title = 알고리즘 스터디

Version = 0
```

두 트랜잭션이 같은 스터디를 조회합니다.

```text
Transaction A: version = 0

Transaction B: version = 0
```

A가 스터디 이름을 수정합니다.

```java
study.changeTitle("Java 스터디");
```

Hibernate는 버전 정보를 포함한 `UPDATE`를 실행할 수 있습니다.

개념적으로 다음과 같습니다.

```sql
UPDATE studies
SET title = 'Java 스터디',
    version = 1
WHERE id = 1
  AND version = 0;
```

A의 변경이 성공하면 버전이 증가합니다.

```text
Version = 1
```

이제 B가 자신이 조회했던 버전 0을 기준으로 수정한다고 가정하겠습니다.

```sql
UPDATE studies
SET title = 'Spring 스터디',
    version = 1
WHERE id = 1
  AND version = 0;
```

하지만 A가 이미 커밋했다면 현재 버전은 1입니다.

따라서 해당 조건을 만족하는 행이 존재하지 않습니다.

```text
Affected Rows = 0
```

Hibernate는 이를 낙관적 락 충돌로 판단하고 예외를 발생시킬 수 있습니다.

대표적으로 다음과 같은 예외 계열이 사용됩니다.

```text
OptimisticLockException

ObjectOptimisticLockingFailureException
```

핵심은 다음과 같습니다.

**@Version은 엔티티 변경 과정에서 버전 검사를 수행하여 충돌을 감지합니다.**

---

### 그런데 왜 정원은 여전히 초과될까?

앞서 작성한 가입 로직을 다시 살펴보겠습니다.

```java
@Transactional
public void join(Long studyId, Long memberId) {

    Study study = studyRepository.findById(studyId)
            .orElseThrow();

    long count = studyMemberRepository.countByStudyId(studyId);

    if (count >= 10) {
        throw new StudyFullException();
    }

    studyMemberRepository.save(
            new StudyMember(studyId, memberId)
    );
}
```

이 코드에서 변경되는 데이터는 무엇일까요?

```text
studies

SELECT만 수행
```

```text
study_members

INSERT 수행
```

스터디 엔티티에는 `@Version`이 존재합니다.

하지만 가입 처리에서는 스터디 엔티티 자체를 수정하지 않습니다.

따라서 `studies` 테이블에 버전 증가를 위한 `UPDATE`가 실행되지 않을 수 있습니다.

```text
Transaction A

SELECT studies

SELECT COUNT(*)

INSERT study_members
```

```text
Transaction B

SELECT studies

SELECT COUNT(*)

INSERT study_members
```

두 트랜잭션 모두 `study_members`에 서로 다른 행을 추가합니다.

반면 `studies.version`은 변경되지 않습니다.

따라서 버전 충돌을 확인할 기회가 없습니다.

결과적으로 두 트랜잭션이 모두 성공할 수 있습니다.

```text
studies.version = 0

study_members.count = 11
```

여기서 중요한 사실을 확인할 수 있습니다.

**@Version을 선언했다고 해서 해당 엔티티와 관련된 모든 작업에 자동으로 동시성 제어가 적용되는 것은 아닙니다.**

`Study`의 버전이 변경되지 않는다면 회원 추가 작업 사이의 충돌을 감지하지 못할 수 있습니다.

물론 엔티티의 연관관계 매핑과 컬렉션 변경 방식, Hibernate 설정에 따라 버전 증가 동작이 달라지는 경우도 있습니다.

하지만 현재 예제처럼 별도 Repository를 통해 회원 행만 추가하고 `Study` 엔티티를 변경하지 않는 구조라면 `@Version`만으로 정원 불변식을 보호할 수 없습니다.

---

### 세 번째 시도 - PESSIMISTIC_WRITE를 이용한 비관적 락

이번에는 비관적 락을 사용해 보겠습니다.

비관적 락은 다른 트랜잭션과의 충돌 가능성을 고려하여 데이터를 읽거나 수정하는 과정에서 실제 데이터베이스 락을 획득하는 방식입니다.

JPA에서는 다음 락 모드를 사용할 수 있습니다.

```java
LockModeType.PESSIMISTIC_WRITE
```

Spring Data JPA에서는 `@Lock`을 이용해 적용할 수 있습니다.

#### StudyRepository

```java
public interface StudyRepository
        extends JpaRepository<Study, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT s
        FROM Study s
        WHERE s.id = :studyId
    """)
    Optional<Study> findByIdForUpdate(
            @Param("studyId") Long studyId
    );
}
```

이제 가입 로직을 변경하겠습니다.

```java
@Transactional
public void join(Long studyId, Long memberId) {

    Study study = studyRepository
            .findByIdForUpdate(studyId)
            .orElseThrow();

    long count = studyMemberRepository
            .countByStudyId(studyId);

    if (count >= 10) {
        throw new StudyFullException();
    }

    studyMemberRepository.save(
            new StudyMember(studyId, memberId)
    );
}
```

중요한 부분은 다음과 같습니다.

```java
studyRepository.findByIdForUpdate(studyId);
```

MySQL InnoDB 환경에서 이 조회는 일반적으로 다음 SQL과 같은 잠금 읽기로 처리됩니다.

```sql
SELECT *
FROM studies
WHERE id = 1
FOR UPDATE;
```

`FOR UPDATE`는 해당 행에 배타적 잠금을 획득하는 잠금 읽기입니다.

---

### SELECT FOR UPDATE는 어떻게 동작할까?

현재 스터디에 9명이 가입한 상태라고 가정하겠습니다.

Transaction A가 먼저 실행됩니다.

```sql
START TRANSACTION;

SELECT *
FROM studies
WHERE id = 1
FOR UPDATE;
```

A는 스터디 행에 배타적 잠금을 획득합니다.

이 상태에서 Transaction B가 같은 행을 잠금 조회합니다.

```sql
START TRANSACTION;

SELECT *
FROM studies
WHERE id = 1
FOR UPDATE;
```

A가 해당 행의 배타적 잠금을 유지하고 있으므로 B는 락을 획득할 때까지 기다립니다.

```mermaid
sequenceDiagram
    participant A as Transaction A
    participant DB as MySQL
    participant B as Transaction B

    A->>DB: SELECT studies FOR UPDATE

    DB-->>A: X Lock 획득

    B->>DB: SELECT studies FOR UPDATE

    Note over B: Lock 대기

    A->>DB: COUNT = 9

    A->>DB: INSERT Member A

    A->>DB: COMMIT

    Note over DB: X Lock 해제

    DB-->>B: X Lock 획득

    B->>DB: COUNT = 10

    B->>B: 정원 초과로 가입 거절

    B->>DB: ROLLBACK
```

이 구조에서는 두 가입 요청이 같은 스터디 행을 먼저 잠그도록 만들었습니다.

따라서 A가 가입 처리를 완료한 뒤 B가 인원을 확인할 수 있습니다.

A가 커밋하여 가입 인원이 10명이 되었다면 B는 정원이 가득 찼다고 판단합니다.

이렇게 하면 정원 초과를 방지할 수 있습니다.

다만 중요한 전제조건이 있습니다.

**정원에 영향을 주는 모든 가입 경로가 같은 잠금 규칙을 따라야 합니다.**

이 조건을 만족하지 못하면 문제가 다시 발생할 수 있습니다.

---

### 비관적 락을 걸었는데도 문제가 발생하는 이유

처음에는 스터디에 직접 가입하는 기능만 존재했다고 가정하겠습니다.

```text
사용자 가입 요청
    |
    v
스터디 행 잠금
    |
    v
정원 확인
    |
    v
회원 추가
```

이후 새로운 요구사항이 생겼습니다.

스터디장이 가입 신청서를 승인하면 회원으로 등록되는 기능입니다.

이제 가입 경로는 두 개가 됩니다.

```mermaid
flowchart TD
    A["스터디 가입"]

    A --> B["직접 가입"]
    A --> C["가입 신청 승인"]

    B --> D["Study 조회"]
    C --> E["StudyApplication 조회"]

    D --> F["StudyMember INSERT"]
    E --> F
```

두 경로 모두 최종적으로 회원을 추가합니다.

따라서 같은 정원 제한 규칙을 적용해야 합니다.

하지만 승인 경로를 구현하면서 비관적 락을 누락했다고 가정하겠습니다.

#### 가입 신청 승인 코드

```java
@Transactional
public void approve(Long applicationId) {

    StudyApplication application =
            studyApplicationRepository.findById(applicationId)
                    .orElseThrow();

    Study study = application.getStudy();

    long count = studyMemberRepository
            .countByStudyId(study.getId());

    if (count >= 10) {
        throw new StudyFullException();
    }

    studyMemberRepository.save(
            new StudyMember(
                    study.getId(),
                    application.getMemberId()
            )
    );

    application.approve();
}
```

코드만 보면 자연스러운 구현입니다.

가입 신청서를 조회합니다.

신청서에 연결된 스터디를 가져옵니다.

현재 가입 인원을 확인합니다.

정원이 남아 있다면 회원을 추가하고 신청서를 승인 상태로 변경합니다.

하지만 다음 코드에는 문제가 있습니다.

```java
Study study = application.getStudy();
```

단순히 연관관계로 스터디 엔티티에 접근했다고 해서 `PESSIMISTIC_WRITE`가 자동으로 적용되는 것은 아닙니다.

즉, 직접 가입 경로에서는 다음과 같이 잠금 조회를 수행합니다.

```java
studyRepository.findByIdForUpdate(studyId);
```

반면 승인 경로에서는 잠금 조회를 수행하지 않습니다.

따라서 두 작업이 같은 정원 제한 규칙을 가지고 있으면서도 서로 다른 동시성 제어 방식을 사용하게 됩니다.

---

### 일반 SELECT는 다른 트랜잭션의 락을 기다릴까?

이 문제를 이해하려면 InnoDB의 읽기 방식을 구분해야 합니다.

MySQL InnoDB에는 대표적으로 다음 두 가지 읽기 방식이 있습니다.

1. Consistent Read
2. Locking Read

#### Consistent Read

일반적인 `SELECT`는 MVCC 기반의 일관된 읽기를 수행할 수 있습니다.

```sql
SELECT COUNT(*)
FROM study_members
WHERE study_id = 1;
```

`REPEATABLE READ`에서는 기존 Read View를 기준으로 데이터를 조회할 수 있습니다.

중요한 특징은 일반적인 일관된 읽기가 다른 트랜잭션의 행 잠금을 반드시 기다리는 방식으로 동작하지 않는다는 점입니다.

#### Locking Read

반면 다음과 같은 SQL은 잠금 읽기입니다.

```sql
SELECT *
FROM studies
WHERE id = 1
FOR UPDATE;
```

잠금 읽기는 데이터에 락을 획득하는 과정이 포함됩니다.

따라서 다른 트랜잭션이 충돌하는 락을 보유하고 있다면 기다려야 할 수 있습니다.

두 방식을 비교하면 다음과 같습니다.

| 구분 | Consistent Read | Locking Read |
|---|---|---|
| 대표 SQL | 일반 `SELECT` | `SELECT FOR UPDATE` |
| 주요 목적 | 일관된 데이터 조회 | 잠금을 동반한 데이터 조회 |
| MVCC 스냅샷 | 사용 | 일반적인 스냅샷 조회와 다름 |
| 다른 트랜잭션의 X Lock | 일반적으로 기다리지 않음 | 충돌하면 대기 |
| 조회 기준 | Read View | 잠금 읽기 시점의 현재 상태를 기반으로 처리 |

따라서 다음 두 SQL은 같은 테이블을 조회하더라도 다르게 동작할 수 있습니다.

```sql
SELECT *
FROM studies
WHERE id = 1;
```

```sql
SELECT *
FROM studies
WHERE id = 1
FOR UPDATE;
```

이 차이가 정원 초과 문제의 원인이 됩니다.

---

### 외래키 때문에 INSERT에서 기다리는 현상

이제 두 트랜잭션이 동시에 실행되는 상황을 살펴보겠습니다.

Transaction A는 직접 가입 요청입니다.

Transaction B는 가입 신청 승인 요청입니다.

현재 가입 인원은 9명입니다.

#### Transaction A

A는 스터디 행에 비관적 락을 획득합니다.

```sql
SELECT *
FROM studies
WHERE id = 1
FOR UPDATE;
```

이후 현재 인원을 확인합니다.

```sql
SELECT COUNT(*)
FROM study_members
WHERE study_id = 1;
```

결과는 9명입니다.

A는 회원을 추가합니다.

```sql
INSERT INTO study_members(study_id, member_id)
VALUES (1, 110);
```

아직 커밋하지 않았다고 가정하겠습니다.

#### Transaction B

B는 가입 신청서를 조회합니다.

이후 현재 인원을 확인합니다.

```sql
SELECT COUNT(*)
FROM study_members
WHERE study_id = 1;
```

B는 일반적인 `SELECT`를 사용합니다.

따라서 A가 보유한 `studies` 행의 배타적 잠금 때문에 반드시 기다리지는 않습니다.

또한 A의 회원 추가가 아직 커밋되지 않았다면 B의 일반 조회에서는 해당 회원이 보이지 않습니다.

결과는 9명입니다.

```text
Transaction B

현재 가입 인원 = 9

정원 미달로 판단
```

B도 회원을 추가하려고 합니다.

```sql
INSERT INTO study_members(study_id, member_id)
VALUES (1, 111);
```

그런데 여기서 예상하지 못한 일이 발생합니다.

**B가 INSERT를 실행하면서 기다리기 시작합니다.**

일반 조회에서는 기다리지 않았지만 INSERT에서는 락 대기가 발생할 수 있습니다.

왜 이런 일이 발생할까요?

바로 외래키 검사 때문입니다.

---

### InnoDB의 외래키 검사와 Shared Lock

앞서 `study_members` 테이블에는 다음 외래키가 존재했습니다.

```sql
FOREIGN KEY (study_id)
REFERENCES studies(id)
```

이 외래키는 회원을 추가할 때 해당 스터디가 실제로 존재하는지 확인하도록 합니다.

예를 들어 다음 SQL을 실행합니다.

```sql
INSERT INTO study_members(study_id, member_id)
VALUES (1, 111);
```

InnoDB는 `study_id = 1`인 부모 행이 존재하는지 검사합니다.

이 과정에서 참조하는 부모 행에 공유 잠금(Shared Lock)을 획득하려고 할 수 있습니다.

그런데 Transaction A는 이미 같은 부모 행에 배타적 잠금(Exclusive Lock)을 보유하고 있습니다.

```text
Transaction A

studies.id = 1

Exclusive Lock 보유
```

```text
Transaction B

studies.id = 1

Foreign Key 검사를 위한 Shared Lock 요청
```

배타적 잠금과 공유 잠금은 충돌할 수 있습니다.

따라서 B는 A가 락을 해제할 때까지 기다립니다.

```mermaid
sequenceDiagram
    participant A as Transaction A
    participant DB as MySQL
    participant B as Transaction B

    A->>DB: SELECT studies FOR UPDATE

    Note over DB: studies.id = 1<br/>Exclusive Lock

    A->>DB: INSERT Member A

    B->>DB: SELECT COUNT(*)

    DB-->>B: 9명

    Note over B: 정원 미달로 판단

    B->>DB: INSERT Member B

    Note over DB: FK 검사를 위해<br/>부모 행 Shared Lock 요청

    Note over B: Lock 대기

    A->>DB: COMMIT

    Note over DB: Exclusive Lock 해제

    DB-->>B: Shared Lock 획득 가능

    B->>DB: INSERT 진행

    B->>DB: COMMIT
```

중요한 것은 **B가 어느 시점에 기다렸는가**입니다.

B는 이미 정원 확인을 완료한 뒤 INSERT 단계에서 기다렸습니다.

따라서 A가 커밋하면서 가입 인원이 10명이 되더라도 B가 가입 가능 여부를 자동으로 다시 검사하는 것은 아닙니다.

---

### 락을 기다렸는데 왜 정원은 초과될까?

B는 정원 확인 단계에서 다음 결론을 내렸습니다.

```text
현재 인원 = 9

정원 = 10

가입 가능
```

그다음 INSERT를 실행했습니다.

외래키 검사 과정에서 잠시 기다렸습니다.

A가 커밋했습니다.

이제 B가 INSERT를 계속 진행합니다.

그런데 외래키 검사는 무엇을 확인할까요?

다음 조건입니다.

```text
study_id = 1인 스터디가 존재하는가?
```

반면 우리가 보호하려는 비즈니스 규칙은 다음과 같습니다.

```text
스터디 가입 인원이 10명을 초과하지 않는가?
```

두 조건은 완전히 다릅니다.

외래키 검사는 부모 행의 존재와 참조 무결성을 검증합니다.

하지만 스터디의 최대 정원을 검증하지는 않습니다.

따라서 B의 INSERT가 계속 진행될 수 있습니다.

```text
Transaction A

가입 인원 9 → 10

COMMIT
```

```text
Transaction B

이미 9명을 확인하고 가입 가능 판단

FK 잠금 대기

대기 해제

INSERT 성공
```

최종 결과는 다음과 같습니다.

```text
최종 가입 인원 = 11
```

즉, **락 대기가 발생했다는 사실만으로 비즈니스 불변식이 보호되는 것은 아닙니다.**

락은 특정 데이터에 대한 동시 접근을 제어합니다.

하지만 그 락이 어떤 비즈니스 조건을 보호해야 하는지까지 자동으로 이해하지는 못합니다.

---

### 두 번의 실패에서 발견할 수 있는 공통 원인

지금까지 두 가지 문제를 살펴보았습니다.

#### 첫 번째 실패

`@Version`을 적용했지만 정원이 초과되었습니다.

원인은 `Study` 엔티티의 버전이 변경되지 않았기 때문입니다.

#### 두 번째 실패

`PESSIMISTIC_WRITE`를 적용했지만 정원이 초과되었습니다.

원인은 승인 가입 경로에서 동일한 잠금 규칙을 사용하지 않았기 때문입니다.

두 문제는 다른 기술을 사용했지만 공통점이 있습니다.

**정원 제한이라는 동일한 비즈니스 규칙에 영향을 주는 작업들이 하나의 동시성 제어 기준으로 묶여 있지 않았다는 점입니다.**

이 개념을 이해하기 위해 보호 범위라는 관점에서 다시 생각해 보겠습니다.

---

### 동시성 제어의 핵심 - 무엇을 함께 보호해야 하는가?

스터디 정원 제한 규칙을 다시 살펴보겠습니다.

```text
현재 가입 인원 <= 최대 정원
```

이 규칙에 영향을 주는 작업은 무엇일까요?

단순히 직접 가입 기능만 존재하는 것은 아닙니다.

예를 들어 다음 작업들이 있습니다.

```text
직접 가입

가입 신청 승인

관리자의 회원 추가

회원 탈퇴

관리자의 회원 강제 탈퇴

스터디 정원 변경
```

이러한 작업은 모두 현재 가입 인원이나 최대 정원을 변경할 수 있습니다.

따라서 같은 정원 제한 규칙과 연결됩니다.

```mermaid
flowchart TD
    A["정원 제한 불변식"]

    B["직접 가입"]
    C["신청 승인"]
    D["관리자 회원 추가"]
    E["회원 탈퇴"]
    F["정원 변경"]

    A --> B
    A --> C
    A --> D
    A --> E
    A --> F

    B --> G["공통 동시성 제어"]
    C --> G
    D --> G
    E --> G
    F --> G
```

이처럼 하나의 비즈니스 규칙을 보호하기 위해 함께 동기화해야 하는 데이터와 작업의 범위를 생각할 수 있습니다.

여기서는 이를 편의상 **동시성 제어 범위**라고 부르겠습니다.

이는 특정한 데이터베이스 락 이름이 아니라 설계 관점에서 사용하는 표현입니다.

동시성 제어 범위는 너무 좁아도 문제이고, 너무 넓어도 문제입니다.

#### 범위가 너무 좁다면?

직접 가입만 보호하고 승인 가입은 보호하지 않을 수 있습니다.

그 결과 정원 제한이 깨집니다.

#### 범위가 너무 넓다면?

정원과 관계없는 스터디 이름 수정까지 가입 처리와 충돌할 수 있습니다.

그 결과 불필요한 락 대기와 트랜잭션 실패가 증가합니다.

따라서 목표는 다음과 같습니다.

**비즈니스 불변식을 보호하는 데 필요한 작업은 모두 포함하면서, 관계없는 작업과의 충돌은 최소화해야 합니다.**

---

### 네 번째 시도 - OPTIMISTIC_FORCE_INCREMENT

앞서 일반적인 `@Version`이 실패한 이유는 무엇이었을까요?

회원 가입 과정에서 `Study` 엔티티의 버전이 변경되지 않았기 때문입니다.

그렇다면 스터디의 다른 필드를 수정하지 않아도 버전을 증가시키는 방법은 없을까요?

JPA에서는 다음 락 모드를 제공합니다.

```java
LockModeType.OPTIMISTIC_FORCE_INCREMENT
```

이 락 모드는 낙관적 락을 적용하면서 버전 증가를 요청할 수 있도록 지원합니다.

#### StudyRepository

```java
public interface StudyRepository
        extends JpaRepository<Study, Long> {

    @Lock(LockModeType.OPTIMISTIC_FORCE_INCREMENT)
    @Query("""
        SELECT s
        FROM Study s
        WHERE s.id = :studyId
    """)
    Optional<Study> findWithForceIncrement(
            @Param("studyId") Long studyId
    );
}
```

이제 직접 가입과 승인 가입에서 모두 해당 조회를 사용한다고 가정하겠습니다.

```java
@Transactional
public void join(Long studyId, Long memberId) {

    Study study = studyRepository
            .findWithForceIncrement(studyId)
            .orElseThrow();

    long count = studyMemberRepository
            .countByStudyId(studyId);

    if (count >= 10) {
        throw new StudyFullException();
    }

    studyMemberRepository.save(
            new StudyMember(studyId, memberId)
    );
}
```

핵심은 다음 메서드입니다.

```java
studyRepository.findWithForceIncrement(studyId);
```

이제 `Study`의 다른 필드를 변경하지 않더라도 버전 증가가 요청됩니다.

---

### OPTIMISTIC_FORCE_INCREMENT의 내부 동작

현재 스터디의 버전이 0이라고 가정하겠습니다.

```text
Study ID = 1

Version = 0
```

A와 B가 같은 스터디를 조회합니다.

```text
Transaction A: version = 0

Transaction B: version = 0
```

두 트랜잭션 모두 회원 추가 작업을 수행합니다.

그리고 `Study`의 버전을 증가시키려고 합니다.

개념적으로 다음과 같은 SQL이 실행될 수 있습니다.

```sql
UPDATE studies
SET version = 1
WHERE id = 1
  AND version = 0;
```

A가 먼저 성공하고 커밋합니다.

이제 데이터베이스의 버전은 1입니다.

B는 자신이 조회한 버전 0을 기준으로 업데이트하려고 합니다.

하지만 조건을 만족하는 행이 없습니다.

따라서 낙관적 락 충돌이 발생합니다.

B의 트랜잭션이 롤백되면 같은 트랜잭션에서 수행한 회원 추가도 함께 롤백됩니다.

결과적으로 정원은 유지됩니다.

```text
Transaction A

회원 INSERT

Study Version 0 → 1

COMMIT
```

```text
Transaction B

회원 INSERT 시도

Study Version 0 → 1 시도

낙관적 락 충돌

ROLLBACK
```

다만 Hibernate가 버전 증가를 실제로 실행하는 시점은 구현과 실행 상황에 따라 달라질 수 있습니다.

따라서 `OPTIMISTIC_FORCE_INCREMENT`를 사용했다고 해서 조회 시점에 반드시 즉시 `UPDATE`가 실행된다고 가정해서는 안 됩니다.

또한 충돌 과정에서 잠금 대기나 데드락이 발생할 가능성도 있으므로 실제 데이터베이스 환경에서 검증해야 합니다.

---

### OPTIMISTIC_FORCE_INCREMENT의 한계

이 방식은 회원 가입 간 충돌을 감지하는 데 도움이 됩니다.

하지만 새로운 문제가 발생할 수 있습니다.

스터디 이름을 수정하는 기능을 생각해 보겠습니다.

```java
@Transactional
public void changeTitle(Long studyId, String title) {

    Study study = studyRepository.findById(studyId)
            .orElseThrow();

    study.changeTitle(title);
}
```

`Study` 엔티티에는 `@Version`이 존재합니다.

따라서 스터디 이름이 변경되면 버전도 증가할 수 있습니다.

그런데 가입 요청에서도 `OPTIMISTIC_FORCE_INCREMENT`를 사용해 같은 버전을 증가시킵니다.

즉, 다음 두 작업이 같은 버전 정보를 공유합니다.

```text
회원 가입

studies.version 증가
```

```text
스터디 이름 수정

studies.version 증가
```

이제 두 작업이 동시에 실행되면 어떻게 될까요?

```text
Transaction A

스터디 이름 수정

version = 0
```

```text
Transaction B

스터디 회원 가입

version = 0
```

두 작업은 서로 다른 비즈니스 기능입니다.

이름을 수정하는 것과 회원을 가입시키는 것은 정원 제한이라는 관점에서 반드시 충돌해야 하는 작업이 아닙니다.

하지만 동일한 버전을 사용하기 때문에 낙관적 락 충돌이 발생할 수 있습니다.

이러한 충돌은 데이터 정합성을 보호하는 데 필요한 충돌이 아니라 **동시성 제어 범위가 지나치게 넓어서 발생하는 충돌**일 수 있습니다.

| 작업 | 실제 변경 대상 | 공유 버전 |
|---|---|---|
| 회원 가입 | `study_members` | `studies.version` |
| 스터디 이름 변경 | `studies.title` | `studies.version` |

이 구조에서는 정원과 관계없는 작업까지 같은 버전 경쟁에 참여합니다.

따라서 불필요한 충돌과 재시도가 발생할 수 있습니다.

---

### 다섯 번째 시도 - 조건부 UPDATE

이번에는 접근 방식을 바꿔보겠습니다.

지금까지는 다음 두 단계를 분리하여 처리했습니다.

```text
현재 인원 조회
    |
    v
정원 미달 여부 확인
    |
    v
인원 증가
```

그런데 이 두 작업을 하나의 SQL로 처리한다면 어떨까요?

예를 들어 `studies` 테이블에 현재 회원 수를 저장하는 컬럼을 추가한다고 가정하겠습니다.

```sql
ALTER TABLE studies
ADD COLUMN capacity INT NOT NULL DEFAULT 10,
ADD COLUMN member_count INT NOT NULL DEFAULT 0;
```

이제 다음과 같은 데이터 구조가 됩니다.

| id | title | capacity | member_count |
|---|---|---:|---:|
| 1 | 알고리즘 스터디 | 10 | 9 |

그다음 다음 SQL을 실행합니다.

```sql
UPDATE studies
SET member_count = member_count + 1
WHERE id = 1
  AND member_count < capacity;
```

이 SQL의 의미는 다음과 같습니다.

> 현재 회원 수가 정원보다 적을 때만 회원 수를 1 증가시킨다.

핵심은 **조건 검사와 값 변경을 하나의 UPDATE 문으로 처리한다는 점**입니다.

---

### 조건부 UPDATE가 동시성 문제를 해결하는 원리

현재 회원 수는 9명입니다.

정원은 10명입니다.

두 트랜잭션이 동시에 다음 SQL을 실행한다고 가정하겠습니다.

```sql
UPDATE studies
SET member_count = member_count + 1
WHERE id = 1
  AND member_count < capacity;
```

Transaction A가 먼저 행의 업데이트에 필요한 락을 획득합니다.

A는 다음 조건을 확인합니다.

```text
9 < 10

TRUE
```

따라서 회원 수를 10으로 증가시킵니다.

```text
member_count = 10
```

A가 아직 커밋하지 않았다면 B는 같은 행을 업데이트하기 위해 기다릴 수 있습니다.

A가 커밋하면 B가 업데이트를 계속 진행합니다.

이때 B는 A가 변경한 값을 바탕으로 업데이트 조건을 판단합니다.

```text
10 < 10

FALSE
```

따라서 B의 업데이트는 실패합니다.

정확하게는 조건을 만족하는 행이 없어 변경된 행 수가 0이 됩니다.

```text
Affected Rows = 0
```

전체 흐름은 다음과 같습니다.

```mermaid
sequenceDiagram
    participant A as Transaction A
    participant DB as MySQL
    participant B as Transaction B

    A->>DB: UPDATE member_count + 1

    Note over DB: member_count = 9<br/>조건 만족

    DB-->>A: Affected Rows = 1

    B->>DB: UPDATE member_count + 1

    Note over B: 동일 행의 락 대기

    A->>DB: COMMIT

    Note over DB: member_count = 10

    DB-->>B: 조건 재평가

    Note over DB: 10 < 10 = FALSE

    DB-->>B: Affected Rows = 0

    B->>DB: ROLLBACK
```

이 방식의 중요한 특징은 다음과 같습니다.

**현재 인원을 먼저 읽고 Java 코드에서 판단한 다음 UPDATE하는 것이 아니라, 데이터베이스가 UPDATE 조건을 기준으로 원자적으로 판단한다는 점**입니다.

따라서 여러 트랜잭션이 같은 과거 값을 읽고 각각 증가시키는 문제를 방지할 수 있습니다.

---

### 조건부 UPDATE에서 반드시 확인해야 하는 값

조건부 UPDATE에서는 영향을 받은 행 수를 확인해야 합니다.

```text
Affected Rows = 1

증가 성공
```

```text
Affected Rows = 0

정원이 가득 찼거나 대상 행이 없음
```

예를 들어 다음과 같은 코드로 처리할 수 있습니다.

```java
int updatedRows = studyRepository.increaseMemberCount(studyId);

if (updatedRows == 0) {
    throw new StudyFullException();
}
```

다만 `0`이 반환되었다고 해서 반드시 정원 초과만 의미하는 것은 아닙니다.

해당 스터디가 존재하지 않는 경우에도 0이 반환될 수 있습니다.

따라서 API의 예외 정책에 따라 스터디 미존재와 정원 초과를 구분할 필요가 있습니다.

---

### 조건부 UPDATE의 한계 - 같은 행을 수정하는 문제

조건부 UPDATE는 정원 제한을 보호하는 데 효과적입니다.

하지만 회원 수를 `studies` 테이블에 저장하는 구조에는 고려해야 할 문제가 있습니다.

스터디 이름 수정과 회원 가입이 같은 행을 업데이트한다는 점입니다.

```text
studies

id
title
version
capacity
member_count
```

회원 가입은 다음 컬럼을 변경합니다.

```text
member_count
```

스터디 이름 수정은 다음 컬럼을 변경합니다.

```text
title
```

하지만 두 작업은 같은 행을 수정합니다.

따라서 데이터베이스에서는 같은 행의 쓰기 락을 두고 경쟁할 수 있습니다.

정원 변경과 회원 가입은 서로 동기화되어야 하지만, 스터디 이름 변경까지 반드시 같은 락 경합에 참여해야 하는 것은 아닙니다.

또한 JPA를 사용한다면 추가적인 문제를 고려해야 합니다.

---

### JPA의 UPDATE와 Lost Update 문제

Hibernate는 일반적인 엔티티 업데이트 과정에서 변경된 필드만 반드시 SQL에 포함하는 것은 아닙니다.

기본적인 정적 UPDATE SQL에는 여러 업데이트 가능 컬럼이 함께 포함될 수 있습니다.

예를 들어 다음과 같은 상황을 생각해 보겠습니다.

```text
Transaction A

Study 조회

member_count = 9
```

```text
Transaction B

조건부 UPDATE 실행

member_count = 10
```

이제 A가 스터디 이름을 수정합니다.

```java
study.changeTitle("Spring 스터디");
```

Hibernate 설정과 엔티티의 버전 관리 방식에 따라 생성되는 SQL을 확인해야 합니다.

`@Version`과 버전 증가 정책이 정상적으로 작동하는 경우에는 충돌을 감지할 수 있습니다.

하지만 버전 검사 없이 전체 컬럼을 업데이트하는 구조라면 다음과 같은 위험이 생길 수 있습니다.

```sql
UPDATE studies
SET title = 'Spring 스터디',
    member_count = 9
WHERE id = 1;
```

회원 수가 10으로 증가했는데 오래된 값인 9로 덮어쓸 수 있는 것입니다.

이러한 문제를 Lost Update라고 합니다.

Hibernate에는 변경된 필드 중심의 UPDATE를 생성하도록 지원하는 다음 애노테이션이 있습니다.

```java
@DynamicUpdate
```

하지만 `@DynamicUpdate`를 사용한다고 모든 동시성 문제가 해결되는 것은 아닙니다.

예를 들어 같은 필드를 여러 트랜잭션이 동시에 변경하는 문제는 여전히 고려해야 합니다.

또한 버전 검사를 우회하는 JPQL Bulk Update나 Native Query를 사용한다면 `@Version`의 자동 동작과 별도로 충돌 제어를 설계해야 합니다.

따라서 가장 중요한 것은 다음과 같습니다.

**같은 엔티티의 여러 필드를 서로 다른 동시성 제어 방식으로 변경한다면 실제 생성되는 SQL과 버전 검사 여부를 확인해야 합니다.**

---

### 여섯 번째 시도 - 정원 테이블 분리

앞서 조건부 UPDATE로 정원 제한 문제를 해결했습니다.

하지만 `studies` 테이블에 회원 수를 저장하면 스터디 이름 수정과 회원 가입이 같은 행에서 경쟁할 수 있습니다.

그렇다면 정원 정보를 별도 테이블로 분리하면 어떨까요?

예를 들어 다음과 같이 설계할 수 있습니다.

```text
studies
    |
    | id
    | title
    | version
```

```text
study_capacity
    |
    | study_id
    | capacity
    | member_count
```

이제 스터디 이름 수정은 `studies` 테이블을 업데이트합니다.

회원 가입은 `study_capacity` 테이블을 업데이트합니다.

즉, 두 작업의 핵심 변경 대상이 분리됩니다.

---

### 정원 테이블 설계

다음과 같은 테이블을 생성하겠습니다.

```sql
CREATE TABLE study_capacity (
    study_id BIGINT PRIMARY KEY,

    capacity INT NOT NULL,

    member_count INT NOT NULL DEFAULT 0,

    CONSTRAINT fk_capacity_study
        FOREIGN KEY (study_id)
        REFERENCES studies(id),

    CONSTRAINT chk_capacity_positive
        CHECK (capacity > 0),

    CONSTRAINT chk_member_count_range
        CHECK (
            member_count >= 0
            AND member_count <= capacity
        )
) ENGINE = InnoDB;
```

컬럼의 의미는 다음과 같습니다.

| 컬럼 | 의미 |
|---|---|
| `study_id` | 스터디 식별자 |
| `capacity` | 최대 모집 인원 |
| `member_count` | 현재 가입 인원 |

여기서는 데이터베이스의 `CHECK` 제약조건도 사용했습니다.

```sql
CHECK (
    member_count >= 0
    AND member_count <= capacity
)
```

이 제약조건은 회원 수가 음수가 되거나 정원을 초과하는 값을 저장하지 못하도록 보호합니다.

다만 이는 **저장된 카운터 값 자체에 대한 제약조건**입니다.

실제 `study_members` 테이블의 행 개수와 `member_count`가 항상 일치한다는 사실까지 자동으로 보장하지는 않습니다.

따라서 카운터와 회원 데이터의 정합성을 유지하는 구조도 함께 필요합니다.

---

### 정원 테이블을 이용한 조건부 UPDATE

이제 정원 증가 SQL을 다음과 같이 변경할 수 있습니다.

```sql
UPDATE study_capacity
SET member_count = member_count + 1
WHERE study_id = 1
  AND member_count < capacity;
```

기존과 비교하면 중요한 차이가 있습니다.

**기존 방식**

```sql
UPDATE studies
SET member_count = member_count + 1
WHERE id = 1
  AND member_count < capacity;
```

**변경 방식**

```sql
UPDATE study_capacity
SET member_count = member_count + 1
WHERE study_id = 1
  AND member_count < capacity;
```

정원 관련 데이터의 변경 대상이 별도 테이블로 분리되었습니다.

전체 구조는 다음과 같습니다.

```mermaid
flowchart TD
    A["스터디 관련 요청"]

    A --> B["스터디 정보 변경"]
    A --> C["정원 관련 변경"]

    B --> D["studies"]

    C --> E["study_capacity"]

    E --> F["조건부 UPDATE"]

    F --> G["study_members INSERT"]
```

이 구조의 장점은 스터디의 일반 정보와 정원 관리에 필요한 쓰기 데이터를 분리한다는 점입니다.

따라서 스터디 이름 수정과 정원 증가가 같은 카운터 행을 업데이트할 필요가 없어집니다.

단, 완전히 모든 락 경합이 사라지는 것은 아닙니다.

예를 들어 `study_members`가 `studies`를 외래키로 참조하고 있다면 회원 INSERT 과정에서 부모 행에 대한 외래키 검사용 공유 잠금이 필요할 수 있습니다.

동시에 다른 트랜잭션이 `studies` 행을 업데이트하고 배타적 잠금을 보유하고 있다면 INSERT 과정에서 잠시 대기할 가능성은 남아 있습니다.

따라서 정원 테이블 분리의 효과는 다음처럼 이해하는 것이 정확합니다.

**정원 변경과 스터디 일반 정보 변경의 핵심 쓰기 경합을 분리할 수 있지만, 전체 트랜잭션의 모든 잠금 대기를 완전히 제거하는 것은 아닙니다.**

---

### Spring Boot에서 조건부 UPDATE 구현하기

이제 실제 Spring Data JPA에서 구현해 보겠습니다.

여기서는 다음 구조를 사용합니다.

```text
Study

StudyCapacity

StudyMember

StudyApplication
```

중요한 설계 원칙은 다음과 같습니다.

**회원 추가와 정원 증가를 반드시 하나의 트랜잭션에서 처리합니다.**

그리고 직접 가입과 신청 승인 모두 같은 공통 가입 로직을 사용하도록 구성합니다.

---

### 1. StudyCapacity 엔티티

```java
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "study_capacity")
public class StudyCapacity {

    @Id
    @Column(name = "study_id")
    private Long studyId;

    @Column(nullable = false)
    private int capacity;

    @Column(name = "member_count", nullable = false)
    private int memberCount;

    protected StudyCapacity() {
    }

    public Long getStudyId() {
        return studyId;
    }

    public int getCapacity() {
        return capacity;
    }

    public int getMemberCount() {
        return memberCount;
    }
}
```

이 엔티티는 정원 정보를 표현합니다.

여기서 중요한 부분은 `memberCount`를 Java에서 조회하고 증가시키는 방식이 아니라는 점입니다.

다음과 같이 구현하지 않습니다.

```java
StudyCapacity capacity = repository.findById(studyId)
        .orElseThrow();

capacity.increase();
```

이렇게 조회한 값을 Java에서 변경하는 방식은 별도의 동시성 제어 없이 사용하면 경쟁 상태가 발생할 수 있습니다.

이번에는 데이터베이스의 조건부 UPDATE를 사용합니다.

---

### 2. StudyCapacityRepository

```java
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StudyCapacityRepository
        extends JpaRepository<StudyCapacity, Long> {

    @Modifying
    @Query(
        value = """
            UPDATE study_capacity
            SET member_count = member_count + 1
            WHERE study_id = :studyId
              AND member_count < capacity
            """,
        nativeQuery = true
    )
    int tryIncreaseMemberCount(
            @Param("studyId") Long studyId
    );
}
```

핵심은 다음 SQL입니다.

```sql
UPDATE study_capacity
SET member_count = member_count + 1
WHERE study_id = :studyId
  AND member_count < capacity;
```

그리고 반환값입니다.

```java
int updatedRows;
```

Spring Data JPA의 수정 쿼리는 영향을 받은 행 수를 반환할 수 있습니다.

따라서 다음과 같이 처리할 수 있습니다.

```java
int updatedRows =
        studyCapacityRepository.tryIncreaseMemberCount(studyId);

if (updatedRows != 1) {
    throw new StudyFullException();
}
```

이 구현은 DB의 조건부 업데이트 결과로 가입 가능 여부를 판단합니다.

다만 대상 스터디가 존재하지 않는 경우도 고려해야 하므로 실제 서비스에서는 예외를 구분할 수 있는 정책이 필요합니다.

또한 JPQL Bulk Update나 Native Update를 실행한 뒤에는 JPA 영속성 컨텍스트에 이전 상태의 엔티티가 남아 있을 수 있습니다.

따라서 같은 트랜잭션에서 `StudyCapacity`를 이미 로딩했다면 값이 오래된 상태인지 확인해야 합니다.

예를 들어 `@Modifying(clearAutomatically = true)`를 사용할 수도 있지만, 이는 영속성 컨텍스트의 다른 변경사항에도 영향을 줄 수 있으므로 무조건 적용하는 것은 적절하지 않습니다.

이번 구조에서는 정원 변경을 전용 Repository 메서드로 처리하고, 같은 트랜잭션에서 오래된 카운터 엔티티를 변경하지 않도록 설계하는 것이 중요합니다.

---

### 3. StudyMember 엔티티

```java
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(
    name = "study_members",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_study_member",
            columnNames = {"study_id", "member_id"}
        )
    }
)
public class StudyMember {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "study_id", nullable = false)
    private Long studyId;

    @Column(name = "member_id", nullable = false)
    private Long memberId;

    protected StudyMember() {
    }

    public StudyMember(Long studyId, Long memberId) {
        this.studyId = studyId;
        this.memberId = memberId;
    }
}
```

회원과 스터디의 관계를 표현하는 엔티티입니다.

동일한 사용자가 같은 스터디에 중복 가입하지 못하도록 데이터베이스의 유니크 제약조건을 함께 적용했습니다.

이것은 정원 제한과는 별개의 불변식입니다.

```text
정원 제한

member_count <= capacity
```

```text
중복 가입 방지

UNIQUE(study_id, member_id)
```

두 규칙은 모두 중요하지만 서로 다른 문제를 해결합니다.

---

### 4. 공통 가입 로직 구현

이제 가장 중요한 부분입니다.

직접 가입과 승인 가입이 모두 사용할 공통 로직을 구현하겠습니다.

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StudyEnrollmentWriter {

    private final StudyCapacityRepository capacityRepository;
    private final StudyMemberRepository memberRepository;

    public StudyEnrollmentWriter(
            StudyCapacityRepository capacityRepository,
            StudyMemberRepository memberRepository
    ) {
        this.capacityRepository = capacityRepository;
        this.memberRepository = memberRepository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void enroll(Long studyId, Long memberId) {

        int updatedRows =
                capacityRepository.tryIncreaseMemberCount(studyId);

        if (updatedRows != 1) {
            throw new StudyFullException();
        }

        memberRepository.saveAndFlush(
                new StudyMember(studyId, memberId)
        );
    }
}
```

여기서 중요한 설계 요소는 세 가지입니다.

#### 첫 번째: 공통 가입 로직

```java
public void enroll(Long studyId, Long memberId)
```

회원 추가 기능을 하나의 메서드로 모았습니다.

따라서 직접 가입과 승인 가입에서 별도의 정원 검사 로직을 구현하지 않아도 됩니다.

#### 두 번째: 조건부 UPDATE

```java
int updatedRows =
        capacityRepository.tryIncreaseMemberCount(studyId);
```

현재 인원이 정원보다 적을 때만 증가합니다.

따라서 Java 코드에서 조회한 과거 값을 기준으로 판단하지 않습니다.

#### 세 번째: 하나의 트랜잭션에서 처리

```java
@Transactional(propagation = Propagation.MANDATORY)
```

`MANDATORY`는 이 메서드가 기존 트랜잭션 안에서 호출되어야 한다는 의미입니다.

따라서 트랜잭션이 없는 상태에서 실행하려고 하면 예외가 발생합니다.

여기서는 정원 증가와 회원 INSERT가 같은 트랜잭션에서 실행되어야 하므로 이를 명확하게 표현했습니다.

다만 Spring의 선언적 트랜잭션은 일반적으로 프록시를 통해 적용되므로, 다른 Spring Bean에서 이 메서드를 호출하는 구조를 전제로 합니다.

---

### 5. 직접 가입 서비스

이제 직접 가입 기능을 구현해 보겠습니다.

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DirectStudyJoinService {

    private final StudyEnrollmentWriter enrollmentWriter;

    public DirectStudyJoinService(
            StudyEnrollmentWriter enrollmentWriter
    ) {
        this.enrollmentWriter = enrollmentWriter;
    }

    @Transactional
    public void join(Long studyId, Long memberId) {

        enrollmentWriter.enroll(studyId, memberId);
    }
}
```

직접 가입 서비스에서는 정원 확인과 회원 추가 로직을 직접 구현하지 않습니다.

공통 가입 서비스를 호출합니다.

```java
enrollmentWriter.enroll(studyId, memberId);
```

이렇게 하면 직접 가입 경로에만 별도의 동시성 제어를 적용하는 문제를 방지할 수 있습니다.

---

### 6. 가입 신청 승인 서비스

이제 가입 신청 승인 기능을 구현하겠습니다.

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StudyApplicationApprovalService {

    private final StudyApplicationRepository applicationRepository;
    private final StudyEnrollmentWriter enrollmentWriter;

    public StudyApplicationApprovalService(
            StudyApplicationRepository applicationRepository,
            StudyEnrollmentWriter enrollmentWriter
    ) {
        this.applicationRepository = applicationRepository;
        this.enrollmentWriter = enrollmentWriter;
    }

    @Transactional
    public void approve(Long applicationId) {

        StudyApplication application =
                applicationRepository.findByIdForUpdate(applicationId)
                        .orElseThrow();

        application.validatePending();

        enrollmentWriter.enroll(
                application.getStudyId(),
                application.getMemberId()
        );

        application.approve();
    }
}
```

이 코드에서도 실제 회원 추가는 공통 서비스에서 처리합니다.

```java
enrollmentWriter.enroll(
        application.getStudyId(),
        application.getMemberId()
);
```

따라서 직접 가입과 승인 가입 모두 동일한 조건부 UPDATE를 사용합니다.

여기서 추가로 적용한 부분이 있습니다.

```java
applicationRepository.findByIdForUpdate(applicationId);
```

가입 신청서 자체에도 비관적 락을 사용했습니다.

이것은 정원 제한과 다른 문제를 해결하기 위한 것입니다.

예를 들어 같은 신청서에 대해 두 관리자가 동시에 승인 버튼을 누를 수 있습니다.

그 경우 신청서 상태를 중복으로 처리하지 않도록 별도의 제어가 필요합니다.

따라서 다음 두 가지 불변식을 구분해야 합니다.

**스터디 정원 불변식**

```text
member_count <= capacity
```

**가입 신청 상태 불변식**

```text
하나의 신청서는 중복 승인되지 않는다.
```

두 규칙을 보호하기 위해 서로 다른 데이터에 대한 잠금이 필요할 수 있습니다.

이 예제는 정원 관리에 초점을 맞추고 있으므로 `StudyApplication` 엔티티와 Repository의 나머지 구현은 생략했습니다.

실제 구현에서는 신청서 상태와 승인 권한 검증도 포함해야 합니다.

---

### 정원 증가와 회원 INSERT는 왜 같은 트랜잭션이어야 할까?

다음 상황을 생각해 보겠습니다.

먼저 정원 카운터를 증가시킵니다.

```sql
UPDATE study_capacity
SET member_count = member_count + 1
WHERE study_id = 1
  AND member_count < capacity;
```

이후 회원을 추가합니다.

```sql
INSERT INTO study_members(study_id, member_id)
VALUES (1, 110);
```

그런데 회원 INSERT에서 오류가 발생했다고 가정하겠습니다.

예를 들어 이미 가입한 회원이어서 유니크 제약조건 위반이 발생할 수 있습니다.

```text
정원 카운터 증가 성공

회원 INSERT 실패
```

두 작업이 서로 다른 트랜잭션에서 커밋된다면 어떻게 될까요?

```text
study_capacity.member_count = 10
```

하지만 실제 회원 수는 여전히 9명일 수 있습니다.

즉, 카운터와 실제 회원 데이터 사이에 불일치가 발생합니다.

이를 방지하려면 다음 두 작업을 하나의 트랜잭션에서 수행해야 합니다.

```text
BEGIN TRANSACTION
    |
    v
조건부 UPDATE
    |
    v
회원 INSERT
    |
    v
COMMIT
```

회원 INSERT가 실패하면 전체 트랜잭션을 롤백해야 합니다.

```text
조건부 UPDATE 성공
    |
    v
회원 INSERT 실패
    |
    v
ROLLBACK
    |
    v
카운터 증가도 취소
```

이것이 **정원 카운터와 실제 회원 데이터를 같은 트랜잭션으로 묶어야 하는 이유**입니다.

단, 이 보장은 같은 트랜잭션으로 관리되는 데이터베이스 작업에 적용됩니다.

외부 메시지 브로커나 다른 서비스의 데이터베이스까지 자동으로 함께 롤백되는 것은 아닙니다.

---

### 회원 탈퇴도 같은 기준으로 처리해야 한다

지금까지는 회원 가입만 살펴보았습니다.

하지만 회원 탈퇴도 정원 정보에 영향을 줍니다.

예를 들어 현재 회원 수가 10명이라고 가정하겠습니다.

회원 한 명이 탈퇴하면 다음과 같이 변경되어야 합니다.

```text
member_count = 10
    |
    v
회원 탈퇴
    |
    v
member_count = 9
```

이때 회원 행만 삭제하고 정원 카운터를 감소시키지 않는다면 데이터가 불일치하게 됩니다.

따라서 회원 탈퇴 역시 같은 정원 관리 경계를 통해 처리해야 합니다.

예를 들어 다음과 같은 SQL을 사용할 수 있습니다.

```sql
UPDATE study_capacity
SET member_count = member_count - 1
WHERE study_id = 1
  AND member_count > 0;
```

하지만 단순히 카운터만 감소시키는 것은 충분하지 않습니다.

실제로 해당 회원이 가입되어 있는지 확인하고 회원 삭제와 카운터 감소를 같은 트랜잭션에서 처리해야 합니다.

예를 들어 다음과 같은 순서로 구성할 수 있습니다.

```text
회원 가입 여부 확인
    |
    v
회원 삭제
    |
    v
정원 카운터 감소
    |
    v
COMMIT
```

여기서도 중복 탈퇴 요청을 고려해야 합니다.

이미 탈퇴한 회원에 대해 다시 감소 연산을 수행하면 카운터가 잘못될 수 있습니다.

따라서 실제 삭제된 행 수를 확인하거나 회원 상태를 별도로 관리하는 방식이 필요합니다.

**가입과 탈퇴, 관리자 추가, 강제 탈퇴, 정원 변경은 모두 같은 불변식에 영향을 주는 작업입니다.**

이 중 하나라도 정원 관리 규칙을 우회하면 데이터 정합성이 깨질 수 있습니다.

---

### 정원 변경도 조건부 UPDATE로 보호하기

스터디장이 정원을 10명에서 8명으로 줄이려고 한다고 가정하겠습니다.

현재 가입 인원은 9명입니다.

```text
현재 인원 = 9

변경하려는 정원 = 8
```

이 변경을 그대로 허용하면 불변식이 깨집니다.

```text
member_count = 9

capacity = 8
```

따라서 정원을 변경할 때도 다음 조건을 확인해야 합니다.

```text
새로운 정원 >= 현재 가입 인원
```

이를 조건부 UPDATE로 표현할 수 있습니다.

```sql
UPDATE study_capacity
SET capacity = :newCapacity
WHERE study_id = :studyId
  AND member_count <= :newCapacity;
```

이 SQL은 현재 가입 인원보다 작은 정원으로 변경하는 것을 방지합니다.

회원 가입과 정원 변경은 같은 `study_capacity` 행을 수정합니다.

따라서 동일한 행을 기준으로 경쟁 상태를 제어할 수 있습니다.

이처럼 보호해야 할 불변식을 중심으로 동시성 제어 범위를 설계하면 가입과 정원 변경을 일관된 방식으로 처리할 수 있습니다.

---

### REPEATABLE READ에서 락을 획득하는 순서가 중요한 이유

비관적 락을 사용할 때 추가로 주의해야 할 문제가 있습니다.

바로 일반 조회와 잠금 조회의 실행 순서입니다.

다음과 같은 코드를 생각해 보겠습니다.

```java
@Transactional
public void join(Long studyId, Long memberId) {

    long count = studyMemberRepository
            .countByStudyId(studyId);

    Study study = studyRepository
            .findByIdForUpdate(studyId)
            .orElseThrow();

    if (count >= 10) {
        throw new StudyFullException();
    }

    studyMemberRepository.save(
            new StudyMember(studyId, memberId)
    );
}
```

이 코드는 비관적 락을 사용합니다.

하지만 순서에 문제가 있습니다.

```text
1. 현재 인원 조회

2. 스터디 락 획득
```

현재 인원을 먼저 조회한 뒤 락을 획득하고 있습니다.

따라서 이미 오래된 인원을 기준으로 가입 가능 여부를 판단했을 수 있습니다.

그렇다면 다음과 같이 순서를 변경하면 어떨까요?

```java
@Transactional
public void join(Long studyId, Long memberId) {

    Study study = studyRepository
            .findByIdForUpdate(studyId)
            .orElseThrow();

    long count = studyMemberRepository
            .countByStudyId(studyId);

    if (count >= 10) {
        throw new StudyFullException();
    }

    studyMemberRepository.save(
            new StudyMember(studyId, memberId)
    );
}
```

이 방식은 모든 가입 경로가 같은 잠금을 따르고, 이전에 일관된 읽기 스냅샷이 만들어지지 않았다는 조건에서 올바르게 동작할 수 있습니다.

하지만 중요한 주의사항이 남아 있습니다.

**같은 트랜잭션에서 이미 다른 일반 SELECT가 실행되어 Read View가 생성되었다면, 이후에 락을 획득하더라도 기존 Read View가 그대로 사용될 수 있습니다.**

예를 들어 다음과 같은 흐름입니다.

```text
Transaction B
    |
    v
일반 SELECT 실행
    |
    v
Read View 생성
    |
    v
다른 트랜잭션의 락 대기
    |
    v
SELECT FOR UPDATE 완료
    |
    v
COUNT 조회
    |
    v
기존 Read View 사용 가능
```

따라서 `REPEATABLE READ` 환경에서 비관적 락과 일반 조회를 혼합하는 경우에는 트랜잭션 전체의 실행 흐름을 분석해야 합니다.

특히 서비스 메서드에 진입하기 전에 이미 조회가 수행되었는지도 확인해야 합니다.

이는 단순히 `FOR UPDATE`를 사용하는 것보다 더 중요한 설계 요소일 수 있습니다.

---

### 네 가지 해결 방식 비교

지금까지 살펴본 방법을 비교해 보겠습니다.

| 방식 | 정원 보호 | 장점 | 주요 한계 |
|---|---|---|---|
| 단순 `@Version` | 현재 구조에서는 실패 가능 | 구현이 간단함 | Study가 변경되지 않으면 버전 검사 없음 |
| `PESSIMISTIC_WRITE` | 모든 경로가 동일한 락을 사용하면 가능 | 처리 흐름이 직관적 | 잠금 순서와 모든 경로의 참여가 중요 |
| `OPTIMISTIC_FORCE_INCREMENT` | 동일한 버전을 공유하면 가능 | 충돌 감지 가능 | 정원과 무관한 Study 변경과도 충돌 |
| 조건부 UPDATE | 원자적 정원 증가 가능 | DB에서 조건과 변경을 함께 처리 | 카운터 정합성 관리 필요 |
| 정원 테이블 분리 + 조건부 UPDATE | 원자적 정원 관리 가능 | 핵심 쓰기 경합 범위를 분리 | 별도 데이터와 트랜잭션 관리 필요 |

여기서 가장 중요한 점은 모든 상황에 적용할 수 있는 하나의 정답이 존재하지 않는다는 것입니다.

예를 들어 가입 요청이 매우 적고 구조가 단순하다면 비관적 락만으로 충분할 수 있습니다.

반면 정원과 관련된 여러 기능이 존재하고 트래픽이 많다면 별도 카운터 테이블과 조건부 UPDATE가 더 적절할 수 있습니다.

선택 기준은 사용하는 기술보다 비즈니스 규칙과 접근 경로, 예상 트래픽, 데이터 구조에 따라 결정해야 합니다.

---

### 구조 - 최종 동시성 제어 아키텍처

앞서 살펴본 내용을 바탕으로 전체 구조를 정리해 보겠습니다.

```mermaid
flowchart TD
    A["직접 가입 요청"]
    B["신청 승인 요청"]
    C["관리자 회원 추가"]

    D["공통 Enrollment Service"]

    E["StudyCapacityRepository"]

    F["조건부 UPDATE"]

    G{"Affected Rows = 1?"}

    H["StudyMember INSERT"]

    I["COMMIT"]

    J["ROLLBACK"]

    A --> D
    B --> D
    C --> D

    D --> E

    E --> F

    F --> G

    G -->|"YES"| H
    G -->|"NO"| J

    H --> I
```

이 구조에서 중요한 설계 원칙은 다음과 같습니다.

#### 첫 번째: 정원 변경은 하나의 공통 진입점에서 처리

직접 가입, 신청 승인, 관리자 추가가 같은 정원 증가 로직을 사용합니다.

#### 두 번째: 정원 검사와 증가를 원자적으로 처리

Java 코드에서 `COUNT`를 조회한 뒤 판단하는 대신 조건부 UPDATE를 사용합니다.

#### 세 번째: 정원 카운터와 실제 회원 데이터를 같은 트랜잭션에서 관리

회원 INSERT에 실패하면 카운터 증가도 롤백합니다.

#### 네 번째: 정원과 관계없는 데이터의 변경 범위를 분리

스터디 이름과 정원 카운터를 별도 행에서 관리하여 불필요한 쓰기 경합을 줄입니다.

#### 다섯 번째: 데이터베이스 제약조건을 함께 사용

중복 가입 방지를 위한 UNIQUE 제약조건과 카운터 범위를 제한하는 CHECK 제약조건을 적용합니다.

이러한 설계를 통해 애플리케이션의 동시성 제어와 데이터베이스의 무결성 제약을 함께 활용할 수 있습니다.

---

### 실무에서의 활용

지금까지의 내용을 실제 백엔드 시스템에 적용할 때 고려해야 할 사항을 살펴보겠습니다.

#### 1. 동시성 문제를 테스트로 재현하기

동시성 문제는 일반적인 단위 테스트에서 발견되지 않을 수 있습니다.

예를 들어 다음과 같은 테스트는 정상적으로 통과할 수 있습니다.

```java
@Test
void joinSuccess() {

    studyJoinService.join(studyId, memberId);

    assertEquals(
            1,
            studyMemberRepository.countByStudyId(studyId)
    );
}
```

하지만 이 테스트는 하나의 요청만 실행합니다.

따라서 동시에 여러 요청이 들어오는 상황을 검증하지 않습니다.

동시성 문제를 검증하려면 여러 스레드에서 같은 작업을 실행해야 합니다.

---

### 2. ExecutorService를 이용한 동시성 테스트

Java에서는 `ExecutorService`를 이용해 여러 작업을 동시에 실행할 수 있습니다.

예를 들어 현재 인원이 9명이고 정원이 10명인 스터디에 두 명이 동시에 가입하는 테스트를 작성할 수 있습니다.

```java
@Test
void concurrentJoinShouldNotExceedCapacity() throws Exception {

    int threadCount = 2;

    ExecutorService executor =
            Executors.newFixedThreadPool(threadCount);

    CountDownLatch readyLatch =
            new CountDownLatch(threadCount);

    CountDownLatch startLatch =
            new CountDownLatch(1);

    try {

        List<Future<Boolean>> futures = new ArrayList<>();

        for (int i = 0; i < threadCount; i++) {

            long memberId = 200L + i;

            futures.add(executor.submit(() -> {

                readyLatch.countDown();

                startLatch.await();

                try {

                    studyJoinService.join(
                            1L,
                            memberId
                    );

                    return true;

                } catch (StudyFullException e) {

                    return false;
                }
            }));
        }

        assertTrue(
                readyLatch.await(5, TimeUnit.SECONDS)
        );

        startLatch.countDown();

        int successCount = 0;

        for (Future<Boolean> future : futures) {

            if (future.get(10, TimeUnit.SECONDS)) {
                successCount++;
            }
        }

        assertEquals(1, successCount);

        long count =
                studyMemberRepository.countByStudyId(1L);

        assertEquals(10, count);

    } finally {

        executor.shutdownNow();
    }
}
```

이 테스트는 다음 초기 상태를 전제로 합니다.

```text
studyId = 1

capacity = 10

member_count = 9

실제 가입 회원 = 9명
```

테스트의 핵심은 다음과 같습니다.

```java
CountDownLatch startLatch =
        new CountDownLatch(1);
```

두 스레드가 준비될 때까지 기다린 뒤 같은 시점에 작업을 시작하도록 합니다.

```java
startLatch.countDown();
```

그리고 최종적으로 다음 두 가지를 검증합니다.

```text
성공한 가입 요청 = 1개

최종 가입 인원 = 10명
```

단, `CountDownLatch`를 사용한다고 데이터베이스의 특정 SQL이 반드시 정확히 같은 순간에 실행되는 것은 아닙니다.

따라서 실제 동시성 문제를 안정적으로 검증하려면 테스트를 반복하거나 특정 실행 시점에 동기화 장치를 추가할 수 있습니다.

또한 테스트 메서드 전체에 `@Transactional`을 적용하면 테스트 스레드와 트랜잭션 경계가 예상과 다르게 동작할 수 있으므로 주의해야 합니다.

이러한 테스트는 실제 MySQL InnoDB 환경에서 실행하는 것이 적절합니다.

H2와 MySQL은 잠금과 격리 수준의 세부 동작이 다를 수 있기 때문입니다.

---

### 3. 실제 데이터베이스 상태도 함께 검증하기

조건부 UPDATE가 성공했다고 해서 모든 검증이 끝나는 것은 아닙니다.

다음 두 값을 함께 확인해야 합니다.

```text
study_capacity.member_count
```

```text
SELECT COUNT(*)
FROM study_members
WHERE study_id = 1;
```

두 값이 일치해야 합니다.

예를 들어 다음과 같은 SQL을 사용할 수 있습니다.

```sql
SELECT
    sc.study_id,
    sc.member_count,
    sc.capacity,
    COUNT(sm.id) AS actual_member_count
FROM study_capacity sc
LEFT JOIN study_members sm
    ON sc.study_id = sm.study_id
GROUP BY
    sc.study_id,
    sc.member_count,
    sc.capacity;
```

이 SQL로 저장된 카운터와 실제 회원 수를 비교할 수 있습니다.

다만 운영 중 동시 변경이 발생하는 상황에서는 조회 시점과 트랜잭션 격리 수준에 따라 결과 해석에 주의해야 합니다.

정합성 검증용 배치나 관리자 도구에서는 필요한 일관성 수준을 고려해 실행하는 것이 좋습니다.

---

### 4. 락 대기 시간과 데드락을 모니터링하기

비관적 락이나 조건부 UPDATE를 사용하면 여러 요청이 같은 행을 수정하려고 할 때 락 대기가 발생할 수 있습니다.

이는 반드시 오류는 아닙니다.

정합성을 유지하기 위한 정상적인 동작일 수도 있습니다.

하지만 요청이 지나치게 집중되면 응답 시간이 증가할 수 있습니다.

따라서 다음 지표를 모니터링하는 것이 좋습니다.

- Lock Wait Time
- Deadlock 발생 횟수
- Transaction 처리 시간
- DB Connection Pool 사용량
- 가입 요청 성공률
- 정원 초과로 거절된 요청 수
- 데이터베이스 Timeout 발생 횟수

MySQL에서는 다음 명령을 이용해 InnoDB 상태를 확인할 수 있습니다.

```sql
SHOW ENGINE INNODB STATUS;
```

또한 Performance Schema의 다음 테이블을 활용할 수 있습니다.

```sql
SELECT *
FROM performance_schema.data_locks;
```

```sql
SELECT *
FROM performance_schema.data_lock_waits;
```

`data_locks`는 현재 데이터 잠금 정보를 확인하는 데 사용할 수 있습니다.

`data_lock_waits`는 어떤 잠금 요청이 다른 잠금에 의해 대기하고 있는지 분석하는 데 사용할 수 있습니다.

이를 통해 특정 스터디에 가입 요청이 집중되면서 발생하는 락 경합을 분석할 수 있습니다.

---

### 5. 데드락과 락 대기를 구분하기

락 대기와 데드락은 다릅니다.

#### 락 대기

Transaction A가 락을 보유하고 있습니다.

Transaction B는 A가 락을 해제할 때까지 기다립니다.

```text
Transaction A

Lock 보유
```

```text
Transaction B

Lock 대기
```

A가 커밋하면 B가 계속 진행할 수 있습니다.

#### 데드락

두 트랜잭션이 서로 상대방이 보유한 락을 기다리는 상황입니다.

```text
Transaction A

Lock X 보유

Lock Y 대기
```

```text
Transaction B

Lock Y 보유

Lock X 대기
```

이 경우 서로 기다리기만 해서는 작업을 완료할 수 없습니다.

InnoDB는 데드락을 감지하면 일반적으로 한쪽 트랜잭션을 희생자로 선택하여 롤백합니다.

따라서 동시성 제어를 설계할 때는 데드락 발생 가능성도 고려해야 합니다.

특히 여러 테이블을 잠그는 경우에는 가능한 한 일관된 순서로 접근하는 것이 좋습니다.

---

### 6. 재시도는 트랜잭션 전체를 기준으로 수행하기

낙관적 락 충돌이나 데드락이 발생한 경우 재시도를 고려할 수 있습니다.

하지만 재시도할 때 주의해야 할 점이 있습니다.

실패한 SQL 하나만 다시 실행하는 것이 아니라 **필요한 경우 새로운 트랜잭션에서 전체 비즈니스 작업을 다시 수행해야 한다는 점**입니다.

예를 들어 다음과 같은 작업입니다.

```text
정원 증가
    |
    v
회원 INSERT
    |
    v
신청서 상태 변경
```

중간에 실패했다면 전체 트랜잭션이 롤백되어야 합니다.

그리고 새로운 트랜잭션에서 현재 상태를 다시 확인하고 작업해야 합니다.

또한 무조건 재시도하는 것은 적절하지 않습니다.

예를 들어 정원이 가득 찼기 때문에 조건부 UPDATE가 0건을 반환한 경우에는 일반적으로 재시도할 이유가 없습니다.

반면 일시적인 데드락이 발생했다면 제한된 횟수의 재시도를 고려할 수 있습니다.

재시도 정책은 실패 원인에 따라 구분해야 합니다.

---

### 7. 중복 요청과 동시성 문제를 구분하기

동일한 사용자가 가입 버튼을 빠르게 두 번 누르는 상황을 생각해 보겠습니다.

```text
사용자 A

가입 요청 1

가입 요청 2
```

이 경우 정원 초과 문제와 별개로 중복 가입 문제가 발생할 수 있습니다.

이를 방지하려면 다음과 같은 유니크 제약조건이 필요합니다.

```sql
UNIQUE (study_id, member_id)
```

조건부 UPDATE가 먼저 성공했더라도 이후 회원 INSERT에서 유니크 제약조건을 위반하면 전체 트랜잭션이 롤백되어야 합니다.

따라서 중복 가입 문제와 정원 제한 문제를 함께 고려해야 합니다.

**동시성 제어는 하나의 락으로 모든 문제를 해결하는 것이 아니라, 각각의 불변식에 적절한 보호 장치를 적용하는 과정입니다.**

---

### 8. 트랜잭션 경계를 지나치게 길게 유지하지 않기

비관적 락이나 조건부 UPDATE에서 획득한 잠금은 트랜잭션이 종료될 때까지 유지될 수 있습니다.

그런데 트랜잭션 안에서 외부 API를 호출한다면 어떻게 될까요?

```java
@Transactional
public void join(Long studyId, Long memberId) {

    increaseMemberCount(studyId);

    memberRepository.save(
            new StudyMember(studyId, memberId)
    );

    notificationClient.sendMessage(memberId);
}
```

여기서는 정원 증가와 회원 INSERT 이후 외부 알림 API를 호출합니다.

만약 알림 API가 3초 동안 응답하지 않는다면 트랜잭션이 그 시간 동안 유지될 수 있습니다.

이에 따라 락 보유 시간도 증가할 수 있습니다.

따라서 가능한 한 데이터베이스 트랜잭션을 짧게 유지하는 것이 좋습니다.

알림 발송처럼 핵심 데이터 변경과 분리할 수 있는 작업은 트랜잭션 커밋 이후 처리하는 방식을 고려할 수 있습니다.

다만 알림의 전달 보장이 중요하다면 Transactional Outbox 등의 설계도 함께 검토해야 합니다.

---

### 9. Redis 분산 락을 사용하면 해결될까?

여러 서버 인스턴스에서 동작하는 서비스라면 Redis 분산 락을 고려할 수 있습니다.

예를 들어 다음과 같습니다.

```text
Spring Boot A
    |
    v
Redis Lock
    |
    v
Database
```

```text
Spring Boot B
    |
    v
Redis Lock
    |
    v
Database
```

하지만 Redis 분산 락을 추가한다고 모든 문제가 자동으로 해결되는 것은 아닙니다.

예를 들어 다음 상황을 고려해야 합니다.

- 어떤 키를 기준으로 락을 획득할 것인가?
- 락의 유효 시간이 작업 시간보다 짧으면 어떻게 할 것인가?
- 락을 획득하지 못하면 어떻게 처리할 것인가?
- Redis 장애가 발생하면 어떻게 할 것인가?
- 다른 가입 경로가 Redis 락을 사용하지 않으면 어떻게 할 것인가?
- 락이 만료된 이전 작업이 나중에 DB를 변경하면 어떻게 할 것인가?

따라서 Redis 분산 락을 사용하더라도 모든 작업이 동일한 동시성 제어 규칙을 따라야 합니다.

또한 최종 데이터 정합성은 데이터베이스의 원자적 연산과 제약조건으로 보호하는 것이 유리한 경우가 많습니다.

특히 단일 MySQL 데이터베이스에서 한 행의 카운터를 증가시키는 문제라면 먼저 조건부 UPDATE와 트랜잭션으로 해결할 수 있는지 검토하는 것이 좋습니다.

---

### 10. 정원 테이블 분리에도 한계가 있다

정원 테이블을 분리하면 불필요한 쓰기 경합을 줄일 수 있습니다.

하지만 모든 동시성 문제를 해결하는 것은 아닙니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
studies

study_capacity

study_members
```

애플리케이션의 모든 가입 경로가 `StudyEnrollmentWriter`를 사용한다면 정원 관리가 일관되게 수행될 수 있습니다.

그런데 다른 배치 프로그램이 직접 다음 SQL을 실행한다면 어떻게 될까요?

```sql
INSERT INTO study_members(study_id, member_id)
VALUES (1, 999);
```

이 SQL은 `study_capacity`의 카운터를 증가시키지 않습니다.

따라서 두 데이터가 불일치할 수 있습니다.

이 문제를 방지하려면 다음과 같은 설계가 필요합니다.

- 회원 추가 경로를 공통 서비스로 통합
- DB 직접 쓰기 권한 제한
- 다른 배치 프로그램의 접근 방식 통일
- 데이터 정합성 검증
- 필요에 따라 데이터베이스 트리거 또는 저장 프로시저 검토

단순히 서비스 코드에 공통 메서드를 만들었다는 사실만으로 모든 데이터 변경 경로가 통제되는 것은 아닙니다.

**실제로 데이터를 변경할 수 있는 모든 경로를 식별하고 같은 불변식 보호 체계에 포함해야 합니다.**

---

### 11. 락의 범위는 비즈니스 규칙과 일치해야 한다

스터디 정원 관리에서 가장 중요한 것은 `Study` 엔티티 자체가 아닙니다.

다음 규칙입니다.

```text
현재 가입 인원은 정원을 초과할 수 없다.
```

이 규칙을 보호하기 위해 정원 변경과 회원 추가는 서로 동기화되어야 합니다.

반면 스터디 이름 변경은 같은 정원 제한 규칙과 직접적인 관계가 없습니다.

따라서 불필요한 충돌을 줄일 수 있도록 데이터 구조를 분리할 수 있습니다.

이러한 사고방식은 다른 도메인에도 적용할 수 있습니다.

#### 쿠폰 발급

```text
발급된 쿠폰 수 <= 발급 한도
```

#### 상품 재고

```text
남은 재고 >= 0
```

#### 이벤트 모집

```text
참여 인원 <= 최대 참여 인원
```

#### 예약 시스템

```text
예약된 좌석 수 <= 전체 좌석 수
```

각 도메인에서 보호해야 하는 불변식을 먼저 정의하고, 해당 불변식을 변경하는 모든 경로를 찾아야 합니다.

그다음 어떤 데이터를 기준으로 동시성을 제어할지 결정하는 것이 좋습니다.

---

### 12. 락을 적용하기 전에 확인할 세 가지 질문

동시성 문제가 발생했을 때는 어떤 락을 사용할지부터 고민하기 쉽습니다.

하지만 그보다 먼저 다음 질문을 해야 합니다.

#### 첫 번째: 어떤 비즈니스 규칙을 보호해야 하는가?

예를 들어 다음과 같습니다.

```text
스터디 가입 인원은 최대 정원을 초과할 수 없다.
```

규칙이 명확해야 어떤 상태가 잘못된 상태인지 판단할 수 있습니다.

#### 두 번째: 어떤 데이터와 작업이 이 규칙에 영향을 주는가?

예를 들어 다음과 같습니다.

```text
StudyCapacity

StudyMember

직접 가입

신청 승인

관리자 추가

회원 탈퇴

정원 변경
```

단순히 하나의 엔티티만 살펴보는 것으로는 충분하지 않습니다.

#### 세 번째: 모든 작업이 같은 기준으로 동시성 제어를 수행하는가?

예를 들어 다음과 같이 확인할 수 있습니다.

```text
직접 가입

조건부 UPDATE 사용
```

```text
신청 승인

조건부 UPDATE 사용
```

```text
관리자 회원 추가

조건부 UPDATE 사용
```

```text
회원 탈퇴

정원 카운터 감소
```

```text
정원 변경

현재 인원을 고려한 조건부 UPDATE
```

이처럼 모든 변경 경로가 동일한 불변식 보호 체계 안에 있는지 확인해야 합니다.

---

### 추가로 알아두면 좋은 동시성 제어 개념

#### 낙관적 락과 비관적 락의 선택 기준

낙관적 락과 비관적 락은 서로 다른 특성을 가지고 있습니다.

| 구분 | 낙관적 락 | 비관적 락 |
|---|---|---|
| 기본 가정 | 충돌이 드물다고 가정 | 충돌 가능성을 고려 |
| 대표적인 방법 | `@Version` | `SELECT FOR UPDATE` |
| 충돌 처리 | 버전 충돌 감지 | 락 대기 또는 실패 |
| 장점 | 락 대기를 줄일 수 있음 | 직관적인 순서 제어 가능 |
| 단점 | 충돌 시 재시도 필요 | 락 대기 및 데드락 가능 |
| 적합한 상황 | 충돌이 적은 데이터 수정 | 경쟁이 빈번한 데이터 변경 |

하지만 단순히 트래픽이 많으면 비관적 락, 적으면 낙관적 락이라고 일반화해서는 안 됩니다.

실제 충돌 빈도와 작업 시간, 트랜잭션 범위, 데이터 구조 등을 함께 고려해야 합니다.

#### 조건부 UPDATE는 무엇이 다른가?

조건부 UPDATE는 DB의 원자적 변경 연산을 이용해 비즈니스 조건을 함께 검증합니다.

```sql
UPDATE study_capacity
SET member_count = member_count + 1
WHERE study_id = 1
  AND member_count < capacity;
```

이 방식은 버전 충돌 감지나 별도의 잠금 조회와는 다른 접근입니다.

작업의 성공 여부를 데이터베이스에서 직접 결정합니다.

따라서 수량 제한처럼 조건과 변경을 하나의 SQL로 표현할 수 있는 문제에서 유용합니다.

---

### 정리

동시성 문제를 해결하기 위해 락을 적용했는데도 비즈니스 규칙이 깨지는 경우가 있습니다.

이러한 문제는 단순히 락의 종류를 잘못 선택했기 때문에 발생하는 것만은 아닙니다.

더 근본적인 원인은 **하나의 비즈니스 불변식에 영향을 주는 작업들이 동일한 동시성 제어 기준을 따르지 않는 것**일 수 있습니다.

스터디 정원 관리 기능을 예로 들어 살펴보았습니다.

정원이 10명이고 현재 가입 인원이 9명인 상황에서 두 요청이 동시에 들어오면 모두 정원이 남아 있다고 판단할 수 있습니다.

그 결과 최종 가입 인원이 11명이 되는 문제가 발생합니다.

이를 해결하기 위해 먼저 `@Version`을 적용했습니다.

하지만 회원 가입 과정에서 `Study` 엔티티를 변경하지 않는다면 버전 검사가 실행되지 않을 수 있습니다.

따라서 `@Version`이 존재하더라도 정원 제한을 보호하지 못할 수 있습니다.

다음으로 `PESSIMISTIC_WRITE`를 사용했습니다.

직접 가입 경로에서 스터디 행을 잠그면 여러 요청을 순차적으로 처리할 수 있습니다.

하지만 가입 신청 승인처럼 다른 경로에서 같은 잠금을 사용하지 않는다면 정원 초과 문제가 다시 발생할 수 있습니다.

이 과정에서는 MySQL InnoDB의 MVCC와 외래키 검사가 중요한 역할을 합니다.

일반적인 `SELECT`는 `REPEATABLE READ` 환경에서 스냅샷을 기준으로 데이터를 조회할 수 있습니다.

따라서 다른 트랜잭션이 스터디 행에 배타적 잠금을 보유하고 있어도 일반적인 조회가 반드시 기다리는 것은 아닙니다.

반면 회원 INSERT에서는 외래키를 검사하는 과정에서 부모 행에 대한 공유 잠금을 요청할 수 있습니다.

이때 기존 배타적 잠금과 충돌하면 대기가 발생합니다.

하지만 이미 정원이 남아 있다고 판단한 뒤 INSERT에서 기다렸다면, 대기가 끝난 후 정원 조건을 자동으로 다시 검사하지 않습니다.

따라서 **락을 기다렸다는 사실과 비즈니스 불변식이 보호되었다는 사실은 구분해야 합니다.**

다음으로 `OPTIMISTIC_FORCE_INCREMENT`를 살펴보았습니다.

이 방식은 엔티티의 다른 필드를 수정하지 않아도 버전 증가를 요청할 수 있습니다.

따라서 직접 가입과 승인 가입이 동일한 버전을 갱신하도록 만들면 충돌을 감지할 수 있습니다.

하지만 스터디 이름 수정처럼 정원과 무관한 작업도 같은 버전을 사용한다면 불필요한 충돌이 발생할 수 있습니다.

이를 개선하기 위해 조건부 UPDATE를 사용했습니다.

```sql
UPDATE study_capacity
SET member_count = member_count + 1
WHERE study_id = :studyId
  AND member_count < capacity;
```

이 SQL은 현재 인원 확인과 증가를 하나의 데이터베이스 연산으로 수행합니다.

따라서 두 트랜잭션이 같은 과거 값을 확인하고 모두 가입을 허용하는 문제를 방지할 수 있습니다.

또한 `study_capacity` 테이블을 별도로 분리하면 정원 관련 변경과 스터디 일반 정보 변경의 핵심 쓰기 경합을 줄일 수 있습니다.

다만 이 구조에도 전제조건이 있습니다.

회원 추가와 카운터 증가는 같은 트랜잭션에서 처리해야 합니다.

또한 직접 가입, 신청 승인, 관리자 추가 등 실제 회원 데이터를 변경하는 모든 경로가 같은 공통 로직을 사용해야 합니다.

그렇지 않으면 카운터와 실제 회원 수 사이에 불일치가 발생하거나 정원 제한이 깨질 수 있습니다.

따라서 동시성 제어를 설계할 때는 다음 순서를 권장합니다.

```text
1. 비즈니스 불변식 정의
        |
        v
2. 불변식에 영향을 주는 데이터 식별
        |
        v
3. 모든 변경 경로 확인
        |
        v
4. 공통 동시성 제어 기준 결정
        |
        v
5. 트랜잭션과 DB 제약조건 적용
        |
        v
6. 동시성 테스트로 검증
        |
        v
7. 락 경합과 성능 모니터링
```

결국 중요한 것은 어떤 락을 사용했는지가 아닙니다.

**무엇을 보호하기 위해 락을 사용하고 있으며, 해당 규칙에 영향을 주는 모든 작업이 같은 기준으로 제어되고 있는지를 이해하는 것**입니다.

#### 한 줄 요약

**동시성 문제는 단순히 락의 유무가 아니라 비즈니스 불변식에 영향을 주는 작업들의 동기화 범위가 일치하지 않을 때 발생할 수 있으며, MySQL의 MVCC·락·외래키 동작을 이해하고 조건부 UPDATE와 일관된 트랜잭션 경계를 적용해야 안정적으로 해결할 수 있습니다.**
