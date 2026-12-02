---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 이든의 외래키와 데드락
date: '2026-12-02 00:00:00 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 이든의 외래키와 데드락
[https://youtu.be/AbdB9CRSMrI?si=QATEtF4oBPPs-ItI](https://youtu.be/AbdB9CRSMrI?si=QATEtF4oBPPs-ItI)

# 이든의 외래키와 데드락
* toc
{:toc}

---


### MySQL 외래키(Foreign Key)와 데드락(Deadlock) - INSERT와 UPDATE가 충돌하는 이유

데이터베이스에서 외래키(Foreign Key)는 테이블 간의 관계를 정의하고 참조 무결성을 보장하기 위해 사용합니다.

예를 들어 모임 서비스에서 사용자가 특정 모임에 참가하는 기능을 생각해 보겠습니다.

모임 정보는 `meeting` 테이블에 저장하고, 사용자 참가 정보는 `participant` 테이블에 저장합니다.

```text
meeting
----------------------
id | participant_count
----------------------
1  | 10
2  | 5


participant
-------------------------
id | meeting_id | user_id
-------------------------
1  | 1          | 100
2  | 1          | 101
3  | 2          | 102
```

여기서 `participant.meeting_id`는 `meeting.id`를 참조하는 외래키입니다.

외래키를 사용하면 존재하지 않는 모임에 사용자가 참가하는 것을 데이터베이스 차원에서 방지할 수 있습니다.

그런데 다음과 같은 상황을 생각해 보겠습니다.

서로 다른 두 사용자가 같은 모임에 거의 동시에 참가합니다.

각 사용자는 서로 다른 참가 신청 데이터를 생성하므로 문제가 없을 것처럼 보입니다.

하지만 두 요청이 동시에 처리되면 다음과 같은 오류가 발생할 수 있습니다.

```text
ERROR 1213 (40001):
Deadlock found when trying to get lock;
try restarting transaction
```

이는 MySQL에서 발생한 데드락 오류입니다.

두 사용자는 서로 다른 참가 신청을 생성했는데, 왜 데드락이 발생했을까요?

핵심은 **자식 테이블에 데이터를 INSERT할 때 외래키 검사를 위해 부모 테이블에도 잠금이 발생한다는 점**입니다.

이 잠금과 이후 부모 테이블을 UPDATE하기 위해 필요한 잠금이 서로 충돌하면 데드락이 발생할 수 있습니다.

이러한 현상은 모임 참가 기능뿐 아니라 쿠폰 발급, 좋아요, 댓글, 예약 등 다양한 서비스에서도 나타날 수 있습니다.

---

### 개념

#### 1. 외래키(Foreign Key)란?

외래키는 한 테이블의 컬럼이 다른 테이블의 특정 키를 참조하도록 정의하는 제약조건입니다.

일반적으로 참조하는 테이블을 자식 테이블(Child Table), 참조 대상이 되는 테이블을 부모 테이블(Parent Table)이라고 합니다.

예를 들어 다음과 같은 관계를 생각해 보겠습니다.

```mermaid
erDiagram
    MEETING ||--o{ PARTICIPANT : contains

    MEETING {
        BIGINT id PK
        INT participant_count
    }

    PARTICIPANT {
        BIGINT id PK
        BIGINT meeting_id FK
        BIGINT user_id
    }
```

`participant.meeting_id`는 `meeting.id`를 참조합니다.

따라서 다음과 같은 데이터는 정상적으로 저장할 수 있습니다.

```sql
INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);
```

`meeting` 테이블에 `id = 1`인 모임이 존재한다면 외래키 제약조건을 만족하기 때문입니다.

반면 다음과 같은 SQL은 실패합니다.

```sql
INSERT INTO participant (meeting_id, user_id)
VALUES (999, 100);
```

`meeting` 테이블에 `id = 999`인 모임이 존재하지 않는다면 참조 무결성 위반이 발생합니다.

MySQL에서는 일반적으로 다음과 같은 오류가 반환됩니다.

```text
ERROR 1452 (23000):
Cannot add or update a child row:
a foreign key constraint fails
```

즉, 외래키는 존재하지 않는 부모 데이터를 자식이 참조하지 못하도록 방지합니다.

#### 2. 참조 무결성(Referential Integrity)이란?

참조 무결성은 테이블 사이에 정의된 참조 관계가 올바르게 유지되는 것을 의미합니다.

예를 들어 다음과 같은 비즈니스 규칙이 있다고 가정하겠습니다.

> 사용자는 실제로 존재하는 모임에만 참가할 수 있다.

애플리케이션에서도 이를 검증할 수 있습니다.

```java
if (!meetingRepository.existsById(meetingId)) {
    throw new IllegalArgumentException("존재하지 않는 모임입니다.");
}
```

하지만 애플리케이션의 검증만으로 모든 문제를 방지할 수 있는 것은 아닙니다.

다음과 같은 상황이 발생할 수 있기 때문입니다.

```text
트랜잭션 A

모임 존재 확인
    ↓
모임이 존재함


트랜잭션 B

모임 삭제
    ↓
COMMIT


트랜잭션 A

참가 신청 INSERT
```

만약 데이터베이스에 외래키 제약조건이 없다면 존재하지 않는 모임을 참조하는 참가 신청이 저장될 수 있습니다.

반면 외래키가 있다면 데이터베이스가 참조 관계를 검증합니다.

즉, 애플리케이션의 검증과 별도로 데이터베이스가 무결성을 보장하는 것입니다.

MySQL InnoDB는 외래키 제약조건을 검사할 때 해당 참조 레코드에 잠금을 설정합니다.

이것이 이후 살펴볼 데드락과 연결됩니다.

#### 3. 데드락(Deadlock)이란?

데드락은 둘 이상의 트랜잭션이 서로 상대방이 보유한 자원의 해제를 기다리면서 더 이상 진행할 수 없는 상태입니다.

예를 들어 트랜잭션 A와 B가 있다고 가정하겠습니다.

```text
트랜잭션 A
    → 자원 X 보유
    → 자원 Y를 기다림

트랜잭션 B
    → 자원 Y 보유
    → 자원 X를 기다림
```

이를 그림으로 표현하면 다음과 같습니다.

```mermaid
flowchart LR
    A["Transaction A"] -->|"B가 보유한 자원 대기"| B["Transaction B"]

    B -->|"A가 보유한 자원 대기"| A
```

A는 B를 기다리고, B는 A를 기다립니다.

이러한 순환 대기(Circular Wait)가 발생하면 어느 트랜잭션도 스스로 작업을 완료할 수 없습니다.

MySQL InnoDB는 기본적으로 데드락을 감지하고, 관련 트랜잭션 중 하나를 선택하여 롤백합니다.

이를 통해 다른 트랜잭션이 작업을 계속 수행할 수 있도록 합니다.

---

### 왜 사용하는가?

#### 외래키는 무결성을 보장하지만 잠금에도 영향을 준다

외래키는 단순히 두 테이블을 연결하는 관계 정보가 아닙니다.

실제 데이터가 삽입되거나 변경될 때 참조 관계를 확인하는 제약조건입니다.

예를 들어 다음 SQL을 실행한다고 가정하겠습니다.

```sql
INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);
```

데이터베이스는 `participant` 테이블에 새로운 데이터를 저장하기 전에 `meeting_id = 1`에 해당하는 부모가 존재하는지 확인해야 합니다.

이 과정에서 고려해야 할 상황이 있습니다.

```text
트랜잭션 A
    → meeting_id = 1을 참조하는 참가 신청 INSERT

트랜잭션 B
    → meeting.id = 1 레코드 DELETE
```

만약 트랜잭션 A가 참조 관계를 확인한 직후 트랜잭션 B가 부모 데이터를 삭제한다면 참조 무결성이 깨질 수 있습니다.

이를 방지하기 위해 InnoDB는 외래키 검사 과정에서 참조 대상 레코드에 공유 잠금(Shared Lock)을 설정합니다.

중요한 것은 이 잠금이 자식 테이블에만 발생하는 것이 아니라 **부모 테이블의 참조 대상 인덱스 레코드에도 발생할 수 있다는 점**입니다.

MySQL 공식 문서에서도 외래키 제약조건 검사가 필요한 INSERT, UPDATE, DELETE 작업은 검사 대상 레코드에 공유 레코드 잠금을 설정한다고 설명합니다.

---

### 주요 특징

#### 1. InnoDB의 공유 잠금(S Lock)

공유 잠금은 Shared Lock을 의미하며 일반적으로 S Lock이라고 부릅니다.

공유 잠금은 여러 트랜잭션이 동일한 레코드를 읽기 위한 잠금을 함께 보유할 수 있도록 합니다.

예를 들어 트랜잭션 A가 특정 레코드에 S Lock을 보유하고 있다고 가정하겠습니다.

```text
Transaction A

meeting.id = 1

S Lock 획득
```

이 상황에서 트랜잭션 B도 동일한 레코드에 S Lock을 요청할 수 있습니다.

```text
Transaction A
    → S Lock

Transaction B
    → S Lock

결과
    → 함께 보유 가능
```

S Lock끼리는 서로 호환되기 때문입니다.

하지만 다른 트랜잭션이 해당 레코드를 수정하기 위해 X Lock을 요청한다면 충돌이 발생합니다.

공유 잠금이 존재하는 동안 다른 트랜잭션이 해당 레코드에 배타 잠금을 획득할 수 없기 때문입니다.

여기서 주의할 점은 일반적인 `SELECT`가 항상 S Lock을 획득한다는 의미는 아니라는 것입니다.

InnoDB의 일반적인 일관된 읽기(Consistent Read)는 MVCC를 활용하여 수행할 수 있습니다.

이번 사례에서 S Lock이 발생하는 이유는 일반 조회 때문이 아니라 **외래키 제약조건 검사** 때문입니다.

#### 2. 배타 잠금(X Lock)

배타 잠금은 Exclusive Lock을 의미하며 X Lock이라고 부릅니다.

레코드를 변경할 때 사용되는 잠금입니다.

예를 들어 다음 SQL을 실행한다고 가정하겠습니다.

```sql
UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;
```

InnoDB는 해당 레코드를 변경하기 위해 X Lock을 획득해야 합니다.

```text
meeting.id = 1

X Lock
```

X Lock은 다른 트랜잭션의 S Lock이나 X Lock과 호환되지 않습니다.

따라서 다른 트랜잭션이 이미 해당 레코드에 잠금을 보유하고 있다면 잠금이 해제될 때까지 기다려야 할 수 있습니다.

#### 3. S Lock과 X Lock의 호환 관계

잠금 호환성을 정리하면 다음과 같습니다.

| 기존 잠금 | 요청한 잠금 | 호환 여부 |
|---|---|---|
| S Lock | S Lock | 가능 |
| S Lock | X Lock | 불가능 |
| X Lock | S Lock | 불가능 |
| X Lock | X Lock | 불가능 |

예를 들어 다음 상황에서는 문제가 발생하지 않습니다.

```text
Transaction A
    → meeting.id = 1에 S Lock

Transaction B
    → meeting.id = 1에 S Lock

결과
    → 두 트랜잭션 모두 진행 가능
```

반면 다음 상황에서는 대기가 발생합니다.

```text
Transaction A
    → meeting.id = 1에 S Lock

Transaction B
    → meeting.id = 1에 X Lock 요청

결과
    → B는 A의 잠금 해제를 기다림
```

이러한 잠금의 호환 관계를 이해하면 외래키로 인한 데드락이 발생하는 원리를 설명할 수 있습니다.

#### 4. InnoDB의 잠금은 인덱스 레코드를 대상으로 한다

InnoDB의 레코드 잠금은 내부적으로 인덱스 레코드를 대상으로 설정됩니다.

예를 들어 다음과 같은 테이블이 있다고 가정하겠습니다.

```sql
CREATE TABLE meeting (
    id BIGINT PRIMARY KEY,
    participant_count INT NOT NULL DEFAULT 0
) ENGINE = InnoDB;
```

`id`는 기본키이므로 해당 컬럼에 인덱스가 존재합니다.

외래키 검사가 `meeting.id = 1`을 확인한다면 이 인덱스 레코드에 대한 잠금을 고려해야 합니다.

따라서 외래키로 인한 잠금을 분석할 때는 단순히 어떤 테이블이 사용되는지만 확인해서는 안 됩니다.

**어떤 인덱스의 어떤 레코드에 잠금이 설정되는지** 확인하는 것이 중요합니다.

---

### 예제

#### 1. 모임 참가 시스템의 테이블 구조

이제 실제로 데드락이 발생할 수 있는 데이터베이스 구조를 만들어 보겠습니다.

다음 예제는 MySQL 8.4와 InnoDB를 기준으로 합니다.

먼저 모임 정보를 저장할 테이블을 생성합니다.

```sql
CREATE TABLE meeting (
    id BIGINT NOT NULL,
    participant_count INT NOT NULL DEFAULT 0,

    PRIMARY KEY (id)

) ENGINE = InnoDB;
```

이어서 참가 신청을 저장할 테이블을 생성합니다.

```sql
CREATE TABLE participant (
    id BIGINT NOT NULL AUTO_INCREMENT,
    meeting_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,

    PRIMARY KEY (id),

    CONSTRAINT fk_participant_meeting
        FOREIGN KEY (meeting_id)
        REFERENCES meeting(id)

) ENGINE = InnoDB;
```

여기서 중요한 부분은 다음과 같습니다.

```sql
FOREIGN KEY (meeting_id)
REFERENCES meeting(id)
```

`participant.meeting_id`가 `meeting.id`를 참조하도록 설정했습니다.

따라서 존재하지 않는 모임에 대한 참가 신청은 저장할 수 없습니다.

이제 모임 데이터를 하나 생성합니다.

```sql
INSERT INTO meeting (id, participant_count)
VALUES (1, 0);
```

현재 데이터는 다음과 같습니다.

```text
meeting

id | participant_count
---|------------------
1  | 0
```

#### 2. 일반적인 모임 참가 트랜잭션

사용자가 모임에 참가하면 다음 두 작업을 수행한다고 가정하겠습니다.

첫 번째는 참가 신청 데이터 생성입니다.

```sql
INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);
```

두 번째는 모임의 현재 참가 인원 증가입니다.

```sql
UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;
```

두 SQL은 하나의 트랜잭션으로 묶습니다.

```sql
START TRANSACTION;

INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);

UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;

COMMIT;
```

이렇게 구현하면 참가 신청이 성공하고 참가 인원도 증가해야 합니다.

반대로 중간에 문제가 발생하면 두 작업 모두 롤백되어야 합니다.

여기까지는 일반적인 트랜잭션 처리입니다.

하지만 동시에 두 사용자가 참가하면 문제가 발생할 수 있습니다.

---

### 외래키로 인한 데드락 발생 과정

#### 1. 두 트랜잭션이 동시에 참가 요청

사용자 100과 사용자 200이 같은 모임에 참가한다고 가정하겠습니다.

두 요청은 서로 다른 트랜잭션에서 실행됩니다.

```text
Transaction A
    → user_id = 100
    → meeting_id = 1


Transaction B
    → user_id = 200
    → meeting_id = 1
```

두 트랜잭션은 서로 다른 참가 신청 데이터를 생성합니다.

따라서 자식 테이블에 저장되는 레코드는 서로 다릅니다.

하지만 두 트랜잭션 모두 동일한 부모 레코드인 `meeting.id = 1`을 참조합니다.

#### 2. Transaction A의 INSERT

먼저 트랜잭션 A가 참가 신청을 생성합니다.

```sql
START TRANSACTION;

INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);
```

이때 InnoDB는 다음 작업을 수행합니다.

```text
1. participant에 새로운 레코드 INSERT

2. meeting_id = 1에 해당하는 부모 존재 확인

3. meeting.id = 1 인덱스 레코드에 S Lock 획득

4. INSERT 완료

5. 트랜잭션은 아직 종료되지 않음
```

따라서 트랜잭션 A는 부모 레코드에 대한 S Lock을 계속 보유하고 있습니다.

```text
meeting.id = 1

Transaction A
    → S Lock 보유
```

#### 3. Transaction B의 INSERT

이번에는 트랜잭션 B가 참가 신청을 생성합니다.

```sql
START TRANSACTION;

INSERT INTO participant (meeting_id, user_id)
VALUES (1, 200);
```

트랜잭션 B도 동일한 부모 레코드의 존재를 확인해야 합니다.

따라서 다음 잠금을 요청합니다.

```text
meeting.id = 1

Transaction B
    → S Lock 요청
```

그런데 트랜잭션 A가 이미 S Lock을 보유하고 있습니다.

트랜잭션 B의 INSERT가 실패해야 할까요?

그렇지 않습니다.

S Lock과 S Lock은 서로 호환되므로 트랜잭션 B도 같은 레코드에 S Lock을 획득할 수 있습니다.

결과적으로 다음 상태가 됩니다.

```text
meeting.id = 1

Transaction A
    → S Lock 보유

Transaction B
    → S Lock 보유
```

이 시점까지는 두 INSERT가 모두 성공할 수 있습니다.

그러나 두 트랜잭션 모두 아직 COMMIT하지 않았습니다.

따라서 외래키 검사를 위해 획득한 잠금이 계속 유지됩니다.

#### 4. Transaction A의 UPDATE

이제 트랜잭션 A가 참가 인원을 증가시키려고 합니다.

```sql
UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;
```

UPDATE는 해당 레코드를 수정하는 작업입니다.

따라서 X Lock이 필요합니다.

문제는 트랜잭션 B가 같은 부모 레코드에 S Lock을 보유하고 있다는 점입니다.

```text
Transaction A
    → X Lock 필요

Transaction B
    → S Lock 보유
```

S Lock과 X Lock은 호환되지 않습니다.

따라서 트랜잭션 A는 트랜잭션 B의 잠금이 해제될 때까지 기다립니다.

```text
Transaction A
    ↓
Transaction B의 S Lock 해제 대기
```

이를 Wait-for 관계로 표현하면 다음과 같습니다.

```text
A → B
```

이 상태는 아직 데드락이 아닙니다.

트랜잭션 B가 작업을 완료하고 잠금을 해제하면 트랜잭션 A가 다시 진행할 수 있기 때문입니다.

#### 5. Transaction B의 UPDATE

이번에는 트랜잭션 B도 참가 인원을 증가시키려고 합니다.

```sql
UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;
```

트랜잭션 B도 X Lock을 요청합니다.

하지만 트랜잭션 A가 이미 같은 레코드에 S Lock을 보유하고 있습니다.

따라서 트랜잭션 B도 기다려야 합니다.

```text
Transaction B
    ↓
Transaction A의 S Lock 해제 대기
```

이를 Wait-for 관계로 표현하면 다음과 같습니다.

```text
B → A
```

이제 두 관계를 합쳐보겠습니다.

```mermaid
flowchart LR
    A["Transaction A<br/>S Lock 보유<br/>X Lock 요청"] -->|"B의 S Lock 대기"| B["Transaction B<br/>S Lock 보유<br/>X Lock 요청"]

    B -->|"A의 S Lock 대기"| A
```

A는 B를 기다리고, B는 A를 기다립니다.

순환 대기가 발생한 것입니다.

**이 상태가 데드락입니다.**

#### 6. 핵심은 S Lock에서 X Lock으로의 잠금 전환

두 트랜잭션은 처음부터 서로 충돌한 것이 아닙니다.

INSERT 단계에서는 모두 S Lock을 획득할 수 있었습니다.

문제는 이후 동일한 레코드를 수정하기 위해 X Lock을 요청했다는 점입니다.

```text
Transaction A

INSERT
    ↓
부모 S Lock 획득
    ↓
UPDATE
    ↓
부모 X Lock 요청
    ↓
B의 S Lock 때문에 대기


Transaction B

INSERT
    ↓
부모 S Lock 획득
    ↓
UPDATE
    ↓
부모 X Lock 요청
    ↓
A의 S Lock 때문에 대기
```

즉, 외래키 자체가 자동으로 데드락을 만드는 것은 아닙니다.

**외래키 검사를 위해 획득한 S Lock과 이후 부모 레코드를 수정하기 위해 요청한 X Lock이 서로 얽히면서 데드락이 발생하는 것입니다.**

이러한 구조는 S Lock을 보유한 상태에서 X Lock을 요청하는 잠금 전환 문제로 이해할 수 있습니다.

---

### MySQL에서 실제 데드락 재현하기

#### 1. 두 개의 데이터베이스 세션 준비

앞서 생성한 `meeting`, `participant` 테이블을 사용합니다.

데드락을 재현하기 위해 MySQL 연결을 두 개 준비합니다.

```text
Session A
    → Transaction A

Session B
    → Transaction B
```

두 세션은 서로 다른 데이터베이스 연결이어야 합니다.

#### 2. Session A에서 INSERT

먼저 세션 A에서 다음 SQL을 실행합니다.

```sql
START TRANSACTION;

INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);
```

이 시점에 트랜잭션 A는 부모 레코드에 대한 S Lock을 보유합니다.

아직 COMMIT하지 않습니다.

#### 3. Session B에서 INSERT

세션 B에서 다음 SQL을 실행합니다.

```sql
START TRANSACTION;

INSERT INTO participant (meeting_id, user_id)
VALUES (1, 200);
```

두 사용자 ID가 다르므로 서로 다른 참가 레코드가 생성됩니다.

이때 트랜잭션 B도 부모 레코드에 대한 S Lock을 획득할 수 있습니다.

아직 COMMIT하지 않습니다.

#### 4. Session A에서 UPDATE

세션 A에서 다음 SQL을 실행합니다.

```sql
UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;
```

트랜잭션 B의 S Lock 때문에 이 SQL은 잠금을 기다릴 수 있습니다.

#### 5. Session B에서 UPDATE

세션 A의 UPDATE가 대기 중인 상태에서 세션 B에서도 다음 SQL을 실행합니다.

```sql
UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;
```

이 시점에 두 트랜잭션 사이에 순환 대기가 만들어집니다.

InnoDB가 데드락을 감지하면 일반적으로 다음과 같은 오류가 발생합니다.

```text
ERROR 1213 (40001):
Deadlock found when trying to get lock;
try restarting transaction
```

InnoDB는 관련 트랜잭션 중 하나를 희생자로 선택해 롤백합니다.

어느 트랜잭션이 롤백되는지는 내부 판단에 따라 달라질 수 있으므로 반드시 나중에 실행한 트랜잭션이 롤백된다고 가정해서는 안 됩니다.

하나의 트랜잭션이 롤백되면 해당 트랜잭션이 보유한 잠금이 해제됩니다.

따라서 나머지 트랜잭션은 작업을 계속 수행할 수 있습니다.

단, 나머지 트랜잭션은 정상적인 COMMIT까지 완료해야 합니다.

---

### InnoDB는 데드락을 어떻게 처리할까?

#### 1. Wait-for Graph

InnoDB는 잠금 대기 관계를 분석해 데드락을 감지합니다.

이를 이해할 때 유용한 개념이 Wait-for Graph입니다.

각 트랜잭션을 노드로 표현하고, 다른 트랜잭션의 잠금을 기다리는 관계를 간선으로 표현합니다.

```text
A → B
```

이 관계는 A가 B의 잠금 해제를 기다린다는 의미입니다.

다음과 같이 순환 관계가 만들어지면 데드락이 발생한 것입니다.

```text
A → B → A
```

InnoDB는 기본적으로 데드락 감지 기능을 사용하며, 순환 대기가 확인되면 관련 트랜잭션 중 하나를 롤백합니다.

다만 `innodb_deadlock_detect`가 비활성화된 환경에서는 데드락을 즉시 감지하지 않고 잠금 대기 타임아웃에 의존할 수 있습니다.

#### 2. 데드락 희생자(Victim) 선택

InnoDB는 데드락이 발생했을 때 모든 트랜잭션을 롤백하지 않습니다.

일반적으로 하나의 트랜잭션을 희생자로 선택합니다.

이때 트랜잭션의 크기와 변경한 데이터 규모 등을 고려합니다.

따라서 다음과 같이 생각해서는 안 됩니다.

```text
나중에 실행한 트랜잭션이 항상 롤백된다.
```

실제로는 먼저 실행한 트랜잭션이 희생자가 될 수도 있습니다.

#### 3. UPDATE만 롤백되는 것이 아니다

여기서 매우 중요한 부분이 있습니다.

다음과 같은 트랜잭션을 생각해 보겠습니다.

```sql
START TRANSACTION;

INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);

UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;

COMMIT;
```

만약 UPDATE 과정에서 데드락이 발생했다면 무엇이 롤백될까요?

단순히 마지막 UPDATE만 롤백되는 것이 아닙니다.

**InnoDB는 데드락 희생자로 선택된 트랜잭션 전체를 롤백합니다.**

따라서 앞서 성공했던 INSERT도 함께 롤백됩니다.

```text
Transaction A

INSERT 성공
    ↓
UPDATE 실행
    ↓
Deadlock 발생
    ↓
Transaction A가 희생자로 선택
    ↓
전체 ROLLBACK
    ↓
INSERT도 취소
```

따라서 애플리케이션에서 데드락을 재시도할 때는 마지막 SQL만 다시 실행해서는 안 됩니다.

새로운 트랜잭션에서 INSERT와 UPDATE를 처음부터 다시 실행해야 합니다.

---

### 데드락 발생 가능성을 줄이는 방법

#### 1. SELECT FOR UPDATE로 부모를 먼저 잠그기

앞선 문제의 핵심은 두 트랜잭션이 부모 레코드에 S Lock을 획득한 뒤 X Lock을 요청했다는 점입니다.

이 문제를 줄이기 위한 방법 중 하나는 **부모 레코드에 대한 X Lock을 먼저 획득하는 것**입니다.

이를 위해 `SELECT FOR UPDATE`를 사용할 수 있습니다.

```sql
START TRANSACTION;

SELECT id
FROM meeting
WHERE id = 1
FOR UPDATE;

INSERT INTO participant (meeting_id, user_id)
VALUES (1, 100);

UPDATE meeting
SET participant_count = participant_count + 1
WHERE id = 1;

COMMIT;
```

중요한 것은 실행 순서입니다.

기존에는 다음과 같았습니다.

```text
INSERT
    ↓
부모 S Lock
    ↓
UPDATE
    ↓
부모 X Lock 요청
```

변경 후에는 다음과 같습니다.

```text
SELECT FOR UPDATE
    ↓
부모 X Lock 획득
    ↓
INSERT
    ↓
UPDATE
    ↓
COMMIT
```

#### 2. 두 트랜잭션이 같은 부모를 먼저 잠그면?

트랜잭션 A가 먼저 다음 SQL을 실행합니다.

```sql
SELECT id
FROM meeting
WHERE id = 1
FOR UPDATE;
```

트랜잭션 A가 해당 부모 레코드의 X Lock을 획득합니다.

이제 트랜잭션 B도 같은 SQL을 실행합니다.

```sql
SELECT id
FROM meeting
WHERE id = 1
FOR UPDATE;
```

트랜잭션 B는 해당 잠금을 획득할 수 없으므로 대기합니다.

```text
Transaction A
    → 부모 X Lock 획득
    → INSERT
    → UPDATE
    → COMMIT

Transaction B
    → 부모 X Lock 대기
    → A의 COMMIT 이후 진행
```

이를 그림으로 표현하면 다음과 같습니다.

```mermaid
sequenceDiagram
    participant A as Transaction A
    participant DB as meeting.id=1
    participant B as Transaction B

    A->>DB: SELECT FOR UPDATE
    DB-->>A: X Lock 획득

    B->>DB: SELECT FOR UPDATE
    Note over B,DB: A의 X Lock 해제 대기

    A->>DB: INSERT participant
    A->>DB: UPDATE meeting
    A->>DB: COMMIT

    Note over DB: X Lock 해제

    DB-->>B: X Lock 획득
    B->>DB: INSERT participant
    B->>DB: UPDATE meeting
    B->>DB: COMMIT
```

이 구조에서는 B가 부모 레코드에 S Lock을 먼저 보유한 상태에서 A의 UPDATE를 방해하는 상황을 피할 수 있습니다.

따라서 앞서 설명한 S Lock에서 X Lock으로의 잠금 전환에 의한 데드락 가능성을 줄일 수 있습니다.

다만 `SELECT FOR UPDATE`를 사용했다고 모든 종류의 데드락이 사라지는 것은 아닙니다.

다른 테이블이나 인덱스에서 잠금 순서가 달라지면 여전히 데드락이 발생할 수 있습니다.

#### 3. 잠금 순서를 통일하는 이유

예를 들어 다음 두 트랜잭션의 실행 순서가 다르다고 가정하겠습니다.

```text
Transaction A

participant INSERT
    ↓
meeting UPDATE
```

```text
Transaction B

meeting UPDATE
    ↓
participant INSERT
```

이처럼 같은 테이블에 서로 다른 순서로 접근하면 잠금 충돌이 복잡해질 수 있습니다.

따라서 여러 트랜잭션이 동일한 데이터에 접근한다면 가능한 한 잠금 획득 순서를 통일하는 것이 좋습니다.

예를 들어 다음과 같은 규칙입니다.

```text
1. meeting 잠금

2. participant 변경

3. meeting 상태 변경

4. COMMIT
```

이러한 규칙은 참가 신청뿐 아니라 참가 취소, 관리자 강제 퇴장 등 동일한 테이블에 접근하는 다른 기능에도 일관되게 적용해야 합니다.

---

### Spring Boot에서 외래키 데드락 대응하기

#### 1. 비관적 잠금(Pessimistic Lock)

Spring Data JPA에서는 `@Lock`을 이용해 비관적 잠금을 적용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
public interface MeetingRepository
        extends JpaRepository<Meeting, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT m
        FROM Meeting m
        WHERE m.id = :meetingId
        """)
    Optional<Meeting> findByIdForUpdate(
            @Param("meetingId") Long meetingId
    );
}
```

`PESSIMISTIC_WRITE`는 데이터베이스에서 쓰기 잠금을 획득하도록 요청하는 JPA 잠금 모드입니다.

MySQL InnoDB에서는 일반적으로 `SELECT ... FOR UPDATE`에 해당하는 SQL로 처리됩니다.

이제 서비스에서는 부모 데이터를 먼저 조회합니다.

```java
@Service
@RequiredArgsConstructor
public class MeetingJoinService {

    private final MeetingRepository meetingRepository;
    private final ParticipantRepository participantRepository;

    @Transactional
    public void join(Long meetingId, Long userId) {

        Meeting meeting = meetingRepository
                .findByIdForUpdate(meetingId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "존재하지 않는 모임입니다."
                        )
                );

        Participant participant =
                new Participant(meeting, userId);

        participantRepository.save(participant);

        meeting.increaseParticipantCount();
    }
}
```

핵심은 `findByIdForUpdate()`를 통해 부모 레코드를 먼저 잠근다는 점입니다.

이후 자식 데이터 생성과 부모 상태 변경을 같은 트랜잭션 안에서 수행합니다.

다만 JPA는 쓰기 지연을 사용하므로 `save()`를 호출한 즉시 INSERT SQL이 실행된다고 단정할 수 없습니다.

실제 SQL 실행 순서는 엔티티의 ID 생성 전략, Flush 시점 등에 따라 달라질 수 있습니다.

따라서 잠금 순서가 중요한 경우에는 Hibernate SQL 로그와 실제 데이터베이스 잠금 정보를 함께 확인하는 것이 좋습니다.

#### 2. 데드락 발생 시 트랜잭션 전체 재시도

`SELECT FOR UPDATE`로 잠금 순서를 통일하더라도 다른 경로에서 데드락이 발생할 수 있습니다.

따라서 데드락을 처리하기 위한 재시도 정책이 필요합니다.

중요한 것은 **실패한 SQL 하나가 아니라 트랜잭션 전체를 다시 시작해야 한다는 점**입니다.

다음과 같은 구조를 사용할 수 있습니다.

```text
API 요청
    ↓
Retry Service
    ↓
Transaction Service
    ↓
INSERT + UPDATE
    ↓
Deadlock 발생
    ↓
트랜잭션 전체 롤백
    ↓
새 트랜잭션에서 재시도
```

Spring Boot에서는 재시도 로직과 트랜잭션 로직을 분리하는 것이 좋습니다.

이렇게 하면 하나의 트랜잭션 안에서 재시도하는 실수를 방지할 수 있습니다.

#### 3. Transaction Service 구현

먼저 실제 데이터베이스 작업을 수행하는 서비스를 작성합니다.

다음 예제는 SQL 실행 순서를 명확하게 보여 주기 위해 `JdbcTemplate`을 사용합니다.

```java
@Service
@RequiredArgsConstructor
public class MeetingJoinTransactionService {

    private final JdbcTemplate jdbcTemplate;

    @Transactional
    public void join(long meetingId, long userId) {

        MeetingSnapshot meeting = jdbcTemplate.queryForObject(
                """
                SELECT participant_count
                FROM meeting
                WHERE id = ?
                FOR UPDATE
                """,
                (rs, rowNum) -> new MeetingSnapshot(
                        rs.getInt("participant_count")
                ),
                meetingId
        );

        if (meeting == null) {
            throw new IllegalArgumentException(
                    "존재하지 않는 모임입니다."
            );
        }

        jdbcTemplate.update(
                """
                INSERT INTO participant (meeting_id, user_id)
                VALUES (?, ?)
                """,
                meetingId,
                userId
        );

        jdbcTemplate.update(
                """
                UPDATE meeting
                SET participant_count = participant_count + 1
                WHERE id = ?
                """,
                meetingId
        );
    }

    private record MeetingSnapshot(int participantCount) {
    }
}
```

여기서는 `SELECT FOR UPDATE`가 먼저 실행됩니다.

이후 INSERT와 UPDATE가 실행됩니다.

`@Transactional`로 묶여 있으므로 중간에 런타임 예외가 발생하면 트랜잭션이 롤백됩니다.

Spring의 기본 트랜잭션 설정에서는 `RuntimeException`과 `Error`가 롤백 대상입니다.

#### 4. Retry Service 구현

다음으로 재시도를 담당하는 서비스를 분리합니다.

```java
@Service
@RequiredArgsConstructor
public class MeetingJoinRetryService {

    private static final int MAX_RETRIES = 3;

    private final MeetingJoinTransactionService transactionService;

    public void join(long meetingId, long userId) {

        for (int attempt = 1; attempt <= MAX_RETRIES; attempt++) {

            try {
                transactionService.join(meetingId, userId);
                return;

            } catch (DataAccessException exception) {

                if (!isDeadlock(exception) || attempt == MAX_RETRIES) {
                    throw exception;
                }

                backoff(attempt);
            }
        }
    }

    private boolean isDeadlock(Throwable throwable) {

        Throwable current = throwable;

        while (current != null) {

            if (current instanceof SQLException sqlException) {

                if (sqlException.getErrorCode() == 1213
                        && "40001".equals(sqlException.getSQLState())) {
                    return true;
                }
            }

            current = current.getCause();
        }

        return false;
    }

    private void backoff(int attempt) {

        long delayMillis =
                50L * attempt
                + ThreadLocalRandom.current().nextLong(25);

        try {
            Thread.sleep(delayMillis);

        } catch (InterruptedException exception) {

            Thread.currentThread().interrupt();

            throw new IllegalStateException(
                    "재시도 대기 중 인터럽트가 발생했습니다.",
                    exception
            );
        }
    }
}
```

이 코드는 다음 순서로 동작합니다.

```text
첫 번째 시도
    ↓
트랜잭션 시작
    ↓
데드락 발생
    ↓
트랜잭션 전체 롤백
    ↓
짧은 대기
    ↓
두 번째 시도
    ↓
새로운 트랜잭션 시작
```

이 예제에서 중요한 부분은 두 서비스가 분리되어 있다는 점입니다.

`MeetingJoinRetryService`는 트랜잭션 밖에서 재시도를 관리합니다.

`MeetingJoinTransactionService`는 매번 새로운 트랜잭션에서 데이터베이스 작업을 수행합니다.

이를 통해 이미 롤백된 트랜잭션을 재사용하지 않도록 합니다.

단, 이 코드는 `JdbcTemplate`의 예외 변환을 사용하는 예시입니다. 실제 JDBC 드라이버와 Spring 구성에서 데드락 예외가 어떻게 전달되는지 확인해야 합니다.

또한 `Thread.sleep()`을 사용하는 재시도 방식은 처리량이 높은 시스템에서 스레드를 점유할 수 있으므로 요청량과 실행 환경을 고려해 적용해야 합니다.

---

### 왜 단순히 @Transactional 내부에서 재시도하면 안 될까?

다음과 같은 구조를 생각해 보겠습니다.

```java
@Transactional
public void join(Long meetingId, Long userId) {

    for (int attempt = 0; attempt < 3; attempt++) {

        try {

            insertParticipant(meetingId, userId);

            increaseParticipantCount(meetingId);

            return;

        } catch (Exception exception) {

            // 다시 시도
        }
    }
}
```

이 방식은 위험합니다.

데드락으로 인해 트랜잭션이 이미 롤백되었거나 롤백 전용 상태가 되었을 수 있기 때문입니다.

그런데 같은 트랜잭션 안에서 SQL만 다시 실행하려고 합니다.

이는 트랜잭션 전체를 새로 시작해야 한다는 원칙과 맞지 않습니다.

따라서 다음과 같이 구분해야 합니다.

| 방식 | 적절성 |
|---|---|
| 같은 트랜잭션에서 마지막 UPDATE 재실행 | 부적절 |
| 같은 트랜잭션에서 INSERT와 UPDATE 재실행 | 부적절 |
| 실패한 트랜잭션 종료 후 새 트랜잭션 시작 | 적절 |
| 재시도 횟수 제한 | 필요 |
| 재시도 사이 Backoff | 권장 |
| 중복 요청 방지 | 필요 |

또한 Spring의 `@Transactional`은 일반적으로 프록시를 통해 적용됩니다.

따라서 같은 클래스 내부에서 `this.join()`처럼 호출하면 새로운 트랜잭션이 시작되지 않을 수 있습니다.

이러한 이유로 재시도 로직과 트랜잭션 로직을 별도 서비스로 분리하는 방식이 유용합니다.

---

### 재시도할 때 중복 데이터는 어떻게 방지할까?

#### 1. 재시도는 중복 실행 가능성을 고려해야 한다

데드락이 발생하면 데이터베이스는 희생자 트랜잭션을 롤백합니다.

따라서 해당 트랜잭션의 변경 내용은 취소됩니다.

하지만 실제 서비스에서는 다음과 같은 상황도 고려해야 합니다.

```text
클라이언트 요청
    ↓
서버 처리
    ↓
데이터베이스 COMMIT 성공
    ↓
응답 전달 실패
    ↓
클라이언트 재시도
```

이 경우 데이터베이스 트랜잭션은 성공했지만 클라이언트가 결과를 받지 못했습니다.

클라이언트가 다시 요청하면 동일한 참가 신청이 중복으로 생성될 수 있습니다.

따라서 데드락 재시도와 별개로 비즈니스 수준의 중복 방지 장치가 필요합니다.

#### 2. UNIQUE 제약조건 활용

예를 들어 한 사용자가 같은 모임에 한 번만 참가할 수 있다고 가정하겠습니다.

이 규칙을 데이터베이스 제약조건으로 표현할 수 있습니다.

```sql
ALTER TABLE participant
ADD CONSTRAINT uq_meeting_user
UNIQUE (meeting_id, user_id);
```

이렇게 하면 같은 사용자가 동일한 모임에 중복 참가하는 것을 방지할 수 있습니다.

```text
meeting_id = 1
user_id = 100

첫 번째 INSERT
    → 성공

두 번째 INSERT
    → UNIQUE 제약조건 위반
```

애플리케이션에서는 UNIQUE 제약조건 위반을 단순한 데이터베이스 장애가 아니라 중복 참가 요청으로 해석할 수 있습니다.

다만 중복 요청을 성공으로 처리할지, 사용자에게 이미 참가했다고 응답할지는 서비스 정책에 따라 결정해야 합니다.

#### 3. 데드락과 중복 키 오류는 구분해야 한다

두 오류는 성격이 다릅니다.

| 오류 | 의미 | 일반적인 처리 |
|---|---|---|
| Deadlock | 잠금의 순환 대기 | 전체 트랜잭션 재시도 |
| Duplicate Key | 유일성 제약조건 위반 | 비즈니스 정책에 따라 처리 |
| Foreign Key Violation | 존재하지 않는 부모 참조 | 입력 또는 상태 확인 |
| Lock Wait Timeout | 잠금 대기 시간 초과 | 트랜잭션 상태 확인 및 별도 정책 적용 |

모든 데이터베이스 오류를 동일하게 재시도하면 안 됩니다.

예를 들어 UNIQUE 제약조건 위반은 동일한 데이터를 다시 INSERT하더라도 해결되지 않을 수 있습니다.

따라서 재시도할 수 있는 오류를 명확하게 분류해야 합니다.

---

### 데드락을 확인하고 분석하는 방법

#### 1. SHOW ENGINE INNODB STATUS

MySQL에서는 다음 명령으로 InnoDB의 상태를 확인할 수 있습니다.

```sql
SHOW ENGINE INNODB STATUS;
```

이 명령은 InnoDB의 내부 상태를 출력합니다.

여기에는 최근 감지된 데드락 정보도 포함될 수 있습니다.

대표적으로 다음과 같은 항목을 확인할 수 있습니다.

```text
LATEST DETECTED DEADLOCK

TRANSACTION ...

WAITING FOR THIS LOCK TO BE GRANTED

HOLDS THE LOCK(S)

WE ROLL BACK TRANSACTION ...
```

각 항목의 의미는 다음과 같습니다.

| 항목 | 의미 |
|---|---|
| LATEST DETECTED DEADLOCK | 최근 감지된 데드락 |
| TRANSACTION | 관련 트랜잭션 |
| WAITING FOR THIS LOCK | 획득하려고 기다린 잠금 |
| HOLDS THE LOCK(S) | 이미 보유한 잠금 |
| WE ROLL BACK TRANSACTION | 롤백 대상으로 선택한 트랜잭션 |

예를 들어 다음과 같은 로그가 있다고 가정하겠습니다.

```text
RECORD LOCKS
index PRIMARY
of table `sample`.`meeting`

lock mode S
```

이는 특정 인덱스 레코드에 공유 잠금이 존재한다는 의미입니다.

반면 다음과 같은 내용은 배타 잠금을 기다리고 있다는 의미입니다.

```text
RECORD LOCKS
index PRIMARY
of table `sample`.`meeting`

lock_mode X
waiting
```

이처럼 데드락 로그에서는 어떤 트랜잭션이 어떤 인덱스 레코드에 잠금을 보유하고 있는지 확인해야 합니다.

#### 2. Performance Schema 활용

MySQL 8.4에서는 `performance_schema.data_locks` 테이블을 통해 데이터 잠금 정보를 조회할 수 있습니다.

```sql
SELECT
    ENGINE_TRANSACTION_ID,
    OBJECT_SCHEMA,
    OBJECT_NAME,
    INDEX_NAME,
    LOCK_TYPE,
    LOCK_MODE,
    LOCK_STATUS,
    LOCK_DATA
FROM performance_schema.data_locks;
```

주요 컬럼은 다음과 같습니다.

| 컬럼 | 의미 |
|---|---|
| ENGINE_TRANSACTION_ID | 트랜잭션 식별자 |
| OBJECT_NAME | 대상 테이블 |
| INDEX_NAME | 대상 인덱스 |
| LOCK_TYPE | 잠금 유형 |
| LOCK_MODE | 잠금 모드 |
| LOCK_STATUS | 잠금 획득 또는 대기 상태 |
| LOCK_DATA | 잠금 대상 데이터 |

잠금 대기 관계는 `performance_schema.data_lock_waits`에서도 확인할 수 있습니다.

```sql
SELECT
    requesting.ENGINE_TRANSACTION_ID AS waiting_transaction,
    requesting.OBJECT_NAME AS waiting_table,
    requesting.LOCK_MODE AS waiting_lock_mode,

    blocking.ENGINE_TRANSACTION_ID AS blocking_transaction,
    blocking.OBJECT_NAME AS blocking_table,
    blocking.LOCK_MODE AS blocking_lock_mode

FROM performance_schema.data_lock_waits waits

JOIN performance_schema.data_locks requesting
    ON waits.REQUESTING_ENGINE_LOCK_ID =
       requesting.ENGINE_LOCK_ID

JOIN performance_schema.data_locks blocking
    ON waits.BLOCKING_ENGINE_LOCK_ID =
       blocking.ENGINE_LOCK_ID;
```

이 SQL을 통해 잠금을 기다리는 트랜잭션과 잠금을 막고 있는 트랜잭션을 확인할 수 있습니다.

다만 데드락이 감지되어 하나의 트랜잭션이 이미 롤백되었다면 해당 잠금 대기 관계는 사라질 수 있습니다.

따라서 현재 잠금 상태와 과거 데드락 기록은 구분해서 확인해야 합니다.

#### 3. 모든 데드락 로그 기록하기

빈번하게 발생하는 데드락을 분석하려면 다음 설정을 활용할 수 있습니다.

```sql
SET GLOBAL innodb_print_all_deadlocks = ON;
```

이 설정을 활성화하면 감지된 데드락 정보를 MySQL 오류 로그에 기록할 수 있습니다.

문제 분석이 끝난 후에는 로그 증가량과 운영 정책을 고려해 다시 비활성화할 수 있습니다.

```sql
SET GLOBAL innodb_print_all_deadlocks = OFF;
```

운영 환경에서는 이러한 설정을 변경하기 전에 로그 저장 용량과 수집 체계를 고려해야 합니다.

---

### 실무에서의 활용

#### 1. 쿠폰 발급 시스템

사용자가 쿠폰을 발급받는다고 가정하겠습니다.

```text
coupon
    → 쿠폰 정보

coupon_issue
    → 쿠폰 발급 이력
```

발급 과정에서 다음 작업을 수행합니다.

```text
coupon_issue INSERT
    ↓
coupon.issued_count UPDATE
```

여러 사용자가 동시에 같은 쿠폰을 발급받으면 동일한 부모 쿠폰 레코드를 수정하려고 합니다.

자식 테이블에 외래키가 있다면 부모 존재 검사를 위한 잠금까지 고려해야 합니다.

따라서 부모 쿠폰을 먼저 잠그고 발급 가능 수량을 확인하는 구조를 검토할 수 있습니다.

#### 2. 댓글 작성 시스템

댓글 작성 시 게시글의 댓글 수를 증가시키는 구조도 유사합니다.

```text
comment INSERT
    ↓
post.comment_count UPDATE
```

서로 다른 사용자가 같은 게시글에 댓글을 작성할 수 있습니다.

자식 댓글 레코드는 다르지만 부모 게시글은 동일합니다.

따라서 동시 요청이 많다면 부모 레코드의 잠금 경합이 발생할 수 있습니다.

#### 3. 좋아요 시스템

좋아요 기능에서는 다음과 같은 구조를 사용할 수 있습니다.

```text
post_like INSERT
    ↓
post.like_count UPDATE
```

사용자는 서로 다른 좋아요 레코드를 생성하지만 동일한 게시글의 좋아요 수를 수정합니다.

따라서 외래키 검사와 카운트 갱신에 따른 잠금 경합을 고려해야 합니다.

#### 4. 영화 예약 시스템

영화 예약에서도 다음과 같은 구조가 나타날 수 있습니다.

```text
reservation INSERT
    ↓
screening.remaining_seats UPDATE
```

여러 사용자가 같은 상영 회차를 예약한다면 잔여 좌석 정보를 가진 부모 레코드에 동시 접근하게 됩니다.

이 경우에는 데드락 방지뿐 아니라 초과 예약 방지도 중요합니다.

따라서 잔여 좌석 수를 확인하고 예약을 생성하는 전체 과정의 동시성 제어가 필요합니다.

#### 5. 결제 시스템

결제 내역을 추가하면서 주문 상태를 변경하는 구조도 비슷한 문제가 발생할 수 있습니다.

```text
payment INSERT
    ↓
order.status UPDATE
```

단, 결제 시스템에서는 외부 PG API 호출이 포함될 수 있습니다.

외부 API 호출을 데이터베이스 트랜잭션 내부에 포함하면 잠금 보유 시간이 길어질 수 있습니다.

또한 데이터베이스 트랜잭션이 롤백되더라도 이미 외부 PG에서 처리된 결제가 자동으로 취소되는 것은 아닙니다.

따라서 결제 시스템에서는 잠금 순서뿐 아니라 외부 시스템과의 상태 정합성, 멱등성, 보상 처리 등을 함께 설계해야 합니다.

#### 6. 알림 시스템

알림 발송 이력을 저장하면서 사용자의 미확인 알림 수를 변경하는 구조에서도 유사한 경합이 발생할 수 있습니다.

```text
notification INSERT
    ↓
user.unread_count UPDATE
```

동일한 사용자에게 짧은 시간 동안 많은 알림이 발생한다면 해당 사용자 레코드가 잠금 경합 지점이 될 수 있습니다.

따라서 동시 요청량에 따라 카운트 집계 방식을 별도로 설계하는 방법도 고려할 수 있습니다.

#### 7. 부모 레코드가 Hot Row가 되는 문제

동시 요청이 특정 부모 레코드 하나에 집중되는 상황을 Hot Row라고 부를 수 있습니다.

예를 들어 인기 게시글 하나에 수천 개의 좋아요 요청이 동시에 들어온다고 가정하겠습니다.

```text
post.id = 100

요청 A → 좋아요 증가
요청 B → 좋아요 증가
요청 C → 좋아요 증가
요청 D → 좋아요 증가
...
```

모든 요청이 동일한 부모 레코드를 수정합니다.

이 경우 `SELECT FOR UPDATE`를 이용해 순환 대기를 줄이더라도 모든 요청이 같은 레코드의 잠금을 기다릴 수 있습니다.

즉, 데드락 가능성을 줄이는 것과 처리량을 높이는 것은 서로 다른 문제입니다.

특정 부모 레코드에 쓰기 요청이 과도하게 집중된다면 카운터 저장 방식이나 이벤트 기반 집계 구조를 재검토할 수 있습니다.

#### 8. 트랜잭션을 짧게 유지하기

데드락을 줄이는 중요한 방법 중 하나는 트랜잭션의 실행 시간을 줄이는 것입니다.

예를 들어 다음과 같은 구조를 생각해 보겠습니다.

```text
트랜잭션 시작
    ↓
부모 잠금 획득
    ↓
외부 API 호출
    ↓
복잡한 계산
    ↓
INSERT
    ↓
UPDATE
    ↓
COMMIT
```

부모 잠금을 획득한 이후 외부 API 호출과 복잡한 작업을 수행하면 잠금 보유 시간이 길어집니다.

이 경우 다른 트랜잭션이 기다리는 시간도 증가합니다.

따라서 가능한 한 트랜잭션 내부에서는 필요한 데이터베이스 작업만 수행하는 것이 좋습니다.

다만 무조건 트랜잭션을 여러 개로 나누면 데이터 정합성이 깨질 수 있습니다.

따라서 원자성을 유지해야 하는 작업은 하나의 트랜잭션으로 묶되 불필요한 작업을 줄여야 합니다.

#### 9. 잠금 순서를 팀의 공통 규칙으로 정하기

하나의 API에서만 잠금 순서를 변경했다고 모든 문제가 해결되는 것은 아닙니다.

예를 들어 참가 신청 API에서는 부모를 먼저 잠그지만 참가 취소 API에서는 자식을 먼저 변경한다면 서로 다른 순서의 잠금 획득이 발생할 수 있습니다.

따라서 같은 테이블을 수정하는 여러 기능이 있다면 공통된 접근 순서를 정하는 것이 좋습니다.

```text
meeting 잠금
    ↓
participant 변경
    ↓
meeting 상태 변경
```

이러한 규칙을 코드 리뷰와 설계 기준에 포함하면 새로운 기능이 추가될 때도 일관된 구조를 유지할 수 있습니다.

#### 10. 외래키를 제거하는 것이 해결책일까?

외래키 검사로 인해 추가 잠금이 발생한다면 외래키를 제거하는 방법을 생각할 수 있습니다.

외래키를 제거하면 외래키 검사를 위한 잠금은 사라질 수 있습니다.

하지만 그와 함께 데이터베이스가 보장하던 참조 무결성도 사라집니다.

예를 들어 외래키가 없다면 다음과 같은 데이터가 저장될 수 있습니다.

```text
participant

id | meeting_id | user_id
---|------------|--------
1  | 999        | 100
```

그런데 실제로는 `meeting.id = 999`가 존재하지 않을 수 있습니다.

이러한 데이터는 고아 레코드(Orphan Record)라고 부를 수 있습니다.

따라서 외래키를 제거한다면 애플리케이션에서 데이터 정합성을 보장하기 위한 추가 설계가 필요합니다.

또한 외래키를 제거하더라도 UPDATE나 다른 잠금 때문에 발생하는 데드락까지 모두 사라지는 것은 아닙니다.

**외래키 제거는 데드락을 해결하기 위한 첫 번째 선택지가 되어서는 안 됩니다.**

먼저 실제 잠금 관계를 분석하고 접근 순서를 개선하는 것이 중요합니다.

---

### 정리

외래키는 테이블 간의 참조 무결성을 보장하는 중요한 데이터베이스 제약조건입니다.

하지만 외래키를 사용하면 데이터 변경 과정에서 추가적인 잠금이 발생할 수 있습니다.

특히 MySQL InnoDB에서는 자식 테이블에 INSERT를 수행할 때 부모 레코드가 존재하는지 확인하기 위해 공유 잠금을 획득합니다.

이 잠금은 트랜잭션이 종료될 때까지 유지될 수 있습니다.

따라서 두 트랜잭션이 같은 부모를 참조하는 자식 데이터를 INSERT하면 동일한 부모 레코드에 S Lock을 함께 보유할 수 있습니다.

이후 두 트랜잭션이 동일한 부모 레코드를 UPDATE하려고 하면 X Lock이 필요합니다.

하지만 상대방이 보유한 S Lock 때문에 X Lock을 획득할 수 없습니다.

결국 다음과 같은 순환 대기가 발생합니다.

```text
Transaction A
    → B의 S Lock 해제 대기

Transaction B
    → A의 S Lock 해제 대기
```

이것이 외래키 검사와 관련된 대표적인 데드락 발생 구조입니다.

InnoDB는 이러한 데드락을 감지하면 하나의 트랜잭션을 희생자로 선택하고 롤백합니다.

여기서 롤백되는 것은 마지막 UPDATE만이 아닙니다.

같은 트랜잭션에서 앞서 성공했던 INSERT도 모두 롤백됩니다.

따라서 데드락이 발생하면 **새로운 트랜잭션에서 전체 작업을 다시 실행해야 합니다.**

또한 데드락 발생 가능성을 줄이기 위해 부모 레코드를 먼저 잠그는 `SELECT FOR UPDATE`를 사용할 수 있습니다.

이를 통해 두 트랜잭션이 S Lock을 보유한 상태에서 X Lock을 요청하는 상황을 피할 수 있습니다.

그러나 잠금 순서를 통일했다고 모든 데드락이 사라지는 것은 아닙니다.

따라서 다음 원칙을 함께 적용하는 것이 좋습니다.

1. 외래키 검사에서 발생하는 잠금을 이해한다.
2. 여러 트랜잭션의 잠금 획득 순서를 통일한다.
3. 트랜잭션을 가능한 한 짧게 유지한다.
4. 데드락 발생 시 전체 트랜잭션을 재시도한다.
5. 재시도 횟수와 Backoff를 적용한다.
6. UNIQUE 제약조건과 멱등성 장치로 중복 실행을 방지한다.
7. 실제 잠금 로그를 분석해 병목을 확인한다.
8. 동일한 부모 레코드에 요청이 집중되는 구조를 검토한다.
9. 외래키 제거에 따른 무결성 위험을 고려한다.
10. 동시성 문제와 처리량 문제를 구분해서 해결한다.

결국 외래키는 단순히 데이터의 관계를 정의하는 기능이 아닙니다.

**데이터 무결성을 보장하는 동시에 트랜잭션의 잠금 동작에도 영향을 주므로, 동시성 설계에서 반드시 고려해야 하는 요소입니다.**

#### 한 줄 요약

**MySQL InnoDB에서는 자식 INSERT 시 외래키 검사로 부모 레코드에 S Lock이 발생하고, 이후 동일한 부모를 UPDATE하면서 X Lock을 요청할 때 서로의 S Lock을 기다리는 데드락이 발생할 수 있습니다. 이를 줄이려면 잠금 순서를 통일하고, 데드락 발생 시 새로운 트랜잭션에서 전체 작업을 재시도해야 합니다.**
