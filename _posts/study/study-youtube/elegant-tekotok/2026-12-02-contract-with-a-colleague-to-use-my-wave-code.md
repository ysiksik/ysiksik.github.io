---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 파도의 내 코드를 쓸 동료와 '계약'하는 법 (feat. 좋은 코드, 나쁜 코드)
date: '2026-12-02 00:00:01 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 파도의 내 코드를 쓸 동료와 '계약'하는 법 (feat. 좋은 코드, 나쁜 코드)
[https://youtu.be/-mFusnB-9BU?si=1NHrjHIuBk_WivT_](https://youtu.be/-mFusnB-9BU?si=1NHrjHIuBk_WivT_)

# 파도의 내 코드를 쓸 동료와 '계약'하는 법 (feat. 좋은 코드, 나쁜 코드)  
* toc
{:toc}

---



### 좋은 코드는 동료와의 계약이다 - 명시적 인터페이스, 예외 처리, Optional, 정적 팩토리 메서드

좋은 코드는 무엇일까요?

일반적으로 좋은 코드를 이야기할 때 가독성, 유지보수성, 확장성, 테스트 용이성 등을 떠올립니다.

물론 모두 중요한 요소입니다.

하지만 코드를 작성하는 개발자의 관점에서 한 가지를 더 생각해 볼 필요가 있습니다.

**내가 작성한 코드를 다른 개발자가 내부 구현을 확인하지 않고도 안전하게 사용할 수 있을까요?**

예를 들어 다음과 같은 메서드가 있다고 가정하겠습니다.

```java
public int update(long wid, boolean flag) {
    // ...
}
```

이 코드를 처음 보는 개발자는 여러 가지 의문을 가질 수 있습니다.

`wid`는 어떤 식별자일까요?

`flag`가 `true`라면 어떤 작업을 수행할까요?

반환되는 정수는 무엇을 의미할까요?

성공한 데이터의 ID일까요? 변경된 행의 개수일까요? 아니면 성공 여부를 나타내는 상태 코드일까요?

메서드의 내부 구현을 확인하기 전까지는 정확한 동작을 이해하기 어렵습니다.

이러한 코드를 사용하는 개발자는 내부 구현을 직접 살펴보거나 작성자에게 물어봐야 합니다.

반면 다음과 같은 메서드는 어떨까요?

```java
public Reservation promoteWaitingReservation(
        WaitingReservation waitingReservation
) {
    // ...
}
```

이 코드는 훨씬 많은 정보를 전달합니다.

예약 대기 상태인 `WaitingReservation`을 전달하면 정식 예약인 `Reservation`으로 승격하는 작업이라는 것을 메서드 이름과 타입만으로 이해할 수 있습니다.

물론 이름과 타입만으로 모든 동작을 알 수 있는 것은 아닙니다.

하지만 적어도 메서드의 목적, 필요한 입력, 반환되는 결과가 명확해졌습니다.

Tom Long의 *Good Code, Bad Code*에서는 이러한 관점을 코드 계약(Code Contract)이라는 개념으로 설명합니다.

메서드의 이름, 파라미터, 반환 타입, 예외 처리 방식은 단순한 구현 요소가 아닙니다.

**해당 코드를 사용하는 다른 개발자와 맺는 일종의 약속입니다.**

이번 글에서는 코드 계약이라는 관점에서 두 가지 문제를 살펴보겠습니다.

첫 번째는 실패했지만 성공한 것처럼 처리하는 **침묵하는 실패(Silent Failure)**입니다.

두 번째는 서로 다른 생성 조건을 하나의 생성자에 몰아넣으면서 발생하는 **객체 생성 계약의 모호함**입니다.

이를 해결하기 위해 `Optional`, 계층별 책임 분리, 정적 팩토리 메서드, 불변식 검증 등을 활용하는 방법을 알아보겠습니다.

---

### 개념

#### 1. 코드 계약(Code Contract)이란?

코드 계약은 특정 메서드나 클래스가 호출자에게 제공하는 동작상의 약속을 의미합니다.

예를 들어 다음과 같은 메서드가 있다고 가정하겠습니다.

```java
public Reservation cancelReservation(long reservationId);
```

이 메서드를 호출하는 개발자는 다음과 같은 동작을 기대할 수 있습니다.

- 전달한 예약 ID에 해당하는 예약을 취소한다.
- 취소된 예약 정보를 반환한다.
- 예약이 존재하지 않으면 특정 방식으로 실패를 알려준다.
- 예약 취소에 실패했다면 취소된 것으로 처리하지 않는다.

이러한 기대를 코드 계약으로 구체화할 수 있습니다.

계약을 이해할 때는 다음 요소들을 구분하면 좋습니다.

| 구성 요소 | 의미 | 예시 |
|---|---|---|
| 사전 조건(Precondition) | 호출 전에 만족해야 하는 조건 | 예약 ID가 유효해야 한다 |
| 사후 조건(Postcondition) | 정상 종료 후 보장되는 결과 | 예약이 취소 상태가 된다 |
| 불변식(Invariant) | 객체가 유지해야 하는 규칙 | 예약에는 사용자와 슬롯이 반드시 존재한다 |
| 오류 계약(Error Contract) | 실패할 때 전달하는 결과 | 존재하지 않는 예약이면 예외 발생 |
| 반환 계약(Return Contract) | 호출자가 받는 결과의 의미 | 취소된 예약 정보를 반환 |

이러한 조건을 명확히 하면 메서드를 사용하는 개발자는 구현 내부를 전부 살펴보지 않아도 올바르게 사용할 수 있습니다.

#### 2. 명시적 계약과 암묵적 계약

코드 계약은 명시적인 형태와 암묵적인 형태로 나눠 생각할 수 있습니다.

암묵적인 계약은 개발자가 관례나 경험에 의존하여 동작을 추측하는 것입니다.

예를 들어 다음 메서드를 살펴보겠습니다.

```java
public Reservation findBySlotId(long slotId);
```

`find`라는 접두어를 보면 슬롯 ID에 해당하는 예약을 검색하는 메서드라고 예상할 수 있습니다.

하지만 데이터가 존재하지 않을 때는 어떻게 될까요?

```text
가능한 동작 A
    → null 반환

가능한 동작 B
    → 예외 발생

가능한 동작 C
    → 기본 객체 반환
```

반환 타입만 보면 어떤 동작을 수행하는지 알 수 없습니다.

메서드 이름도 데이터가 존재하지 않는 상황을 명확히 설명하지 않습니다.

개발자는 관례에 의존해 추측해야 합니다.

여기서 중요한 점은 `find`라는 이름 자체가 `null` 반환을 보장하는 것은 아니라는 것입니다.

실제로 Java와 Spring 생태계에서도 조회 메서드의 계약은 API마다 다릅니다.

반면 다음과 같이 작성하면 어떨까요?

```java
public Optional<Reservation> findBySlotId(long slotId);
```

이제 메서드의 반환 타입에 데이터가 존재하지 않을 가능성이 표현됩니다.

```text
Optional<Reservation>
        │
        ├── 값이 존재함
        │      → Reservation
        │
        └── 값이 없음
               → Optional.empty()
```

호출자는 데이터가 없는 상황을 고려할 수 있습니다.

이것이 명시적인 계약의 장점입니다.

---

### 왜 사용하는가?

#### 1. 동료가 구현을 몰라도 안전하게 사용할 수 있도록

서비스 개발에서는 여러 개발자가 서로 다른 기능을 구현합니다.

예를 들어 예약 서비스를 개발하는 팀이 있다고 가정하겠습니다.

```text
개발자 A
    → 예약 도메인 구현

개발자 B
    → 예약 대기 기능 구현

개발자 C
    → 예약 취소 API 구현

개발자 D
    → 관리자 기능 구현
```

각 개발자는 다른 사람이 작성한 메서드를 호출하게 됩니다.

만약 모든 메서드의 계약이 불명확하다면 호출자는 매번 내부 코드를 살펴봐야 합니다.

반대로 메서드 이름, 파라미터, 반환 타입, 예외 정책이 명확하다면 구현 내용을 자세히 몰라도 사용할 수 있습니다.

즉, 코드 계약은 개발자 사이의 의사소통 비용을 줄입니다.

#### 2. 잘못된 사용을 사전에 방지하기 위해

좋은 코드 계약은 사용법을 설명하는 것뿐 아니라 잘못된 사용 자체를 어렵게 만들어야 합니다.

예를 들어 다음과 같은 메서드를 생각해 보겠습니다.

```java
public Reservation create(
        Long id,
        String userName,
        Slot slot,
        boolean isNew
);
```

이 메서드는 다양한 방식으로 호출할 수 있습니다.

```java
Reservation.create(null, "kim", slot, true);

Reservation.create(10L, "kim", slot, true);

Reservation.create(null, "kim", slot, false);
```

하지만 이 중 어떤 조합이 올바른지 파라미터만으로는 알기 어렵습니다.

신규 예약이라면 ID가 없어야 하고, 기존 예약을 복원한다면 ID가 존재해야 한다는 규칙이 있을 수 있습니다.

그런데 메서드는 이러한 잘못된 조합을 허용합니다.

이처럼 호출자가 쉽게 잘못된 값을 전달할 수 있는 인터페이스는 위험합니다.

좋은 계약은 가능한 한 **잘못된 상태를 표현하거나 생성하기 어렵게 만드는 것**을 목표로 합니다.

#### 3. 실패를 숨기지 않기 위해

정상적인 결과뿐 아니라 실패도 계약의 일부입니다.

예를 들어 존재하지 않는 예약을 취소했는데 서버가 성공했다고 응답한다면 사용자는 실제 상황을 알 수 없습니다.

서버가 아무런 오류를 발생시키지 않았다는 이유만으로 비즈니스 작업이 성공했다고 볼 수는 없습니다.

따라서 성공과 실패의 기준을 명확하게 정의하는 것이 중요합니다.

---

### 주요 특징

#### 1. 메서드 이름은 동작의 의도를 표현해야 한다

다음 두 메서드를 비교해 보겠습니다.

```java
update(long wid, boolean flag);
```

```java
promoteWaitingReservation(WaitingReservation waiting);
```

첫 번째 메서드는 내부 구현을 확인해야 의미를 이해할 수 있습니다.

두 번째 메서드는 예약 대기를 정식 예약으로 승격한다는 목적을 표현합니다.

메서드 이름은 단순한 명칭이 아니라 호출자에게 제공하는 정보입니다.

특히 다음과 같은 이름은 주의해서 사용해야 합니다.

| 모호한 이름 | 문제점 | 개선 예시 |
|---|---|---|
| `update()` | 무엇을 변경하는지 불명확 | `changeReservationStatus()` |
| `process()` | 처리 내용이 드러나지 않음 | `approvePayment()` |
| `handle()` | 어떤 결과가 발생하는지 모호 | `cancelSubscription()` |
| `check()` | 무엇을 검증하는지 불명확 | `validateReservationAvailability()` |
| `execute()` | 수행하는 작업을 알기 어려움 | `issueCoupon()` |

다만 모든 메서드 이름을 길게 작성하는 것이 좋은 것은 아닙니다.

중요한 것은 메서드가 속한 클래스의 문맥까지 고려했을 때 의도가 명확한지입니다.

예를 들어 `ReservationService.cancel()`은 충분히 명확할 수 있습니다.

#### 2. 파라미터는 올바른 사용법을 유도해야 한다

다음 메서드를 살펴보겠습니다.

```java
public void changeStatus(long id, boolean flag);
```

호출자는 다음 코드가 무엇을 의미하는지 알기 어렵습니다.

```java
changeStatus(100L, true);
```

`true`가 예약 확정을 의미할까요?

아니면 취소를 의미할까요?

이처럼 의미를 이해하기 어려운 불리언 파라미터는 호출자가 실수하기 쉽습니다.

상황에 따라 의미 있는 타입으로 개선할 수 있습니다.

```java
public enum ReservationStatus {
    WAITING,
    CONFIRMED,
    CANCELLED
}
```

```java
public void changeStatus(
        long reservationId,
        ReservationStatus status
);
```

호출 코드도 더 명확해집니다.

```java
changeStatus(
        100L,
        ReservationStatus.CONFIRMED
);
```

하지만 상태 변경이 특정한 비즈니스 행위라면 다음과 같이 메서드 자체를 분리하는 방법이 더 명확할 수 있습니다.

```java
confirmReservation(100L);

cancelReservation(100L);
```

즉, 단순히 파라미터 타입을 변경하는 것보다 해당 작업의 의미를 정확하게 표현하는 것이 중요합니다.

#### 3. 반환 타입은 결과의 가능성을 표현해야 한다

다음 메서드를 살펴보겠습니다.

```java
public Reservation findById(long id);
```

반환 타입을 보면 예약 객체가 반환될 것이라고 예상할 수 있습니다.

하지만 예약이 존재하지 않을 수도 있습니다.

이때 `null`을 반환한다면 호출자가 `null` 검사를 누락할 수 있습니다.

```java
Reservation reservation = repository.findById(id);

reservation.cancel();
```

예약이 없다면 `NullPointerException`이 발생할 수 있습니다.

반면 반환 타입을 `Optional`로 변경하면 값이 없을 가능성을 드러낼 수 있습니다.

```java
public Optional<Reservation> findById(long id);
```

호출자는 상황에 맞게 처리할 수 있습니다.

```java
Reservation reservation = repository.findById(id)
        .orElseThrow(() ->
                new ReservationNotFoundException(id)
        );
```

중요한 것은 `Optional`이 반드시 모든 예외를 제거하는 것은 아니라는 점입니다.

`Optional`은 값의 존재 여부를 표현하는 도구입니다.

데이터가 없는 상황을 예외로 처리할지, 기본값을 사용할지, 작업을 종료할지는 호출자가 결정해야 합니다.

---

### 첫 번째 예제 - 침묵하는 실패(Silent Failure)

#### 1. 존재하지 않는 예약을 삭제하면 어떻게 될까?

예약 취소 기능을 생각해 보겠습니다.

사용자는 특정 예약을 취소하기 위해 다음 API를 호출합니다.

```http
DELETE /reservations/100
```

백엔드에서는 다음 SQL을 실행합니다.

```sql
DELETE FROM reservation
WHERE id = 100;
```

그런데 실제로 `id = 100`인 예약이 존재하지 않는다면 어떻게 될까요?

일반적인 관계형 데이터베이스에서는 삭제 대상이 존재하지 않는다는 이유만으로 SQL 오류를 발생시키지 않습니다.

대신 영향을 받은 행의 개수가 0개가 됩니다.

```text
DELETE 실행

삭제 대상 없음

영향받은 행: 0개
```

이것은 SQL 실행 자체가 실패했다는 의미가 아닙니다.

SQL은 정상적으로 실행되었지만 삭제 조건을 만족하는 레코드가 없었다는 의미입니다.

Spring의 `JdbcTemplate.update()` 역시 DELETE나 UPDATE로 영향을 받은 행의 개수를 반환할 수 있습니다.

#### 2. SQL 성공과 비즈니스 성공은 다르다

여기서 중요한 문제가 발생합니다.

다음과 같은 서비스 코드를 생각해 보겠습니다.

```java
@Transactional
public void cancelReservation(long reservationId) {

    reservationDao.deleteById(reservationId);
}
```

DAO에서는 다음 SQL을 실행합니다.

```java
public void deleteById(long reservationId) {

    jdbcTemplate.update(
            "DELETE FROM reservation WHERE id = ?",
            reservationId
    );
}
```

이 코드에서는 삭제 결과를 확인하지 않습니다.

예약이 존재하지 않더라도 예외가 발생하지 않으면 메서드가 정상적으로 종료됩니다.

그러면 Controller는 성공 응답을 반환할 수 있습니다.

```text
사용자
    ↓
예약 취소 요청
    ↓
서버에서 DELETE 실행
    ↓
영향받은 행 0개
    ↓
서버 정상 응답
    ↓
사용자에게 취소 완료 표시
```

하지만 실제로 삭제된 예약은 없습니다.

사용자는 자신이 의도한 예약이 정상적으로 취소되었다고 생각합니다.

서버가 수행한 결과와 사용자가 이해한 결과가 달라진 것입니다.

이렇게 비즈니스 관점에서 실패로 정의해야 하는 상황을 성공처럼 처리하는 것을 침묵하는 실패라고 설명할 수 있습니다.

#### 3. 모든 0건 삭제가 실패인 것은 아니다

여기서 중요한 점이 있습니다.

**삭제된 행이 0개라고 해서 항상 비즈니스 오류가 되는 것은 아닙니다.**

예를 들어 동일한 예약 취소 요청을 여러 번 보내더라도 최종적으로 예약이 존재하지 않는 상태만 보장하면 된다는 정책이 있을 수 있습니다.

이 경우 이미 삭제된 예약을 다시 삭제하더라도 성공으로 응답할 수 있습니다.

반면 다음과 같은 요구사항이 있을 수도 있습니다.

> 사용자가 요청한 예약이 실제로 존재해야 하며, 존재하지 않는 예약을 취소하려는 경우에는 이를 명확하게 알려야 한다.

이 경우 삭제 대상이 없는 상황은 비즈니스 실패입니다.

두 방식 모두 상황에 따라 적절할 수 있습니다.

| 상황 | 처리 정책 예시 |
|---|---|
| 이미 삭제된 예약을 다시 삭제 | 성공으로 처리 가능 |
| 존재하지 않는 예약 ID | 실패로 처리 가능 |
| 다른 사용자의 예약을 삭제하려는 요청 | 권한 검증 실패 |
| 이미 취소된 예약을 다시 취소 | 성공 또는 상태 충돌 |
| 취소할 수 없는 상태의 예약 | 비즈니스 예외 |

결국 중요한 것은 0이라는 숫자 자체가 아닙니다.

**서비스가 어떤 결과를 성공으로 정의했는지**입니다.

이 기준이 명확해야 DAO와 Service 사이의 계약도 올바르게 설계할 수 있습니다.

---

### DAO와 Service의 책임은 어떻게 나누어야 할까?

#### 1. DAO에서 직접 비즈니스 예외를 던지는 경우

처음에는 다음과 같이 구현할 수 있습니다.

```java
public Reservation findById(long id) {

    Reservation reservation = query(id);

    if (reservation == null) {
        throw new ReservationNotFoundException(id);
    }

    return reservation;
}
```

이 방식은 데이터가 없다는 사실을 호출자에게 알려준다는 점에서 의미가 있습니다.

하지만 책임 분리 관점에서는 다시 생각해 볼 필요가 있습니다.

DAO는 데이터베이스에 접근하는 계층입니다.

DAO가 관심을 가져야 하는 것은 다음과 같은 내용입니다.

- 지정된 조건으로 데이터를 조회할 수 있는가?
- 조회 결과가 존재하는가?
- SQL 실행에 실패했는가?
- 데이터를 저장하거나 삭제할 수 있는가?

반면 데이터가 존재하지 않는 것이 어떤 비즈니스 의미를 가지는지는 상위 계층에서 판단할 수 있습니다.

예를 들어 예약 조회 기능에서는 데이터가 없다는 것이 정상적인 결과일 수 있습니다.

하지만 예약 취소 기능에서는 실패일 수 있습니다.

DAO가 모든 호출 상황을 알고 있을 필요는 없습니다.

#### 2. Optional을 이용해 데이터 부재를 표현

이를 개선하면 DAO에서 다음과 같은 계약을 제공할 수 있습니다.

```java
public Optional<Reservation> findById(long id);
```

이 메서드는 다음 두 가지 결과를 표현합니다.

```text
조회 성공
    ↓
데이터 있음
    → Optional.of(reservation)


조회 성공
    ↓
데이터 없음
    → Optional.empty()
```

DAO는 단순히 조회 결과의 존재 여부를 전달합니다.

이후 Service에서 해당 결과의 비즈니스 의미를 판단합니다.

```java
@Service
@RequiredArgsConstructor
public class ReservationService {

    private final ReservationDao reservationDao;

    @Transactional
    public void cancel(long reservationId) {

        Reservation reservation = reservationDao
                .findById(reservationId)
                .orElseThrow(() ->
                        new ReservationNotFoundException(reservationId)
                );

        reservationDao.deleteById(reservation.id());
    }
}
```

이 구조에서는 조회 결과가 없을 때 예외를 발생시킬지 Service가 결정합니다.

#### 3. 계층별 책임 비교

| 구분 | DAO | Service |
|---|---|---|
| 주요 책임 | 데이터 접근 | 비즈니스 규칙 적용 |
| 관심사 | SQL과 조회 결과 | 사용자 요청의 의미 |
| 데이터 없음 | `Optional.empty()` | 예외 또는 정상 흐름 결정 |
| DB 연결 장애 | 기술적 예외 전달 | 필요에 따른 처리 및 전파 |
| 예약 취소 가능 여부 | 판단하지 않음 | 판단 |
| 트랜잭션 | 데이터 접근에 참여 | 업무 단위 트랜잭션 조정 |

여기서 한 가지 주의할 점은 DAO가 어떠한 예외도 던져서는 안 된다는 의미가 아니라는 것입니다.

데이터베이스 연결 실패, SQL 실행 오류, 유일성 제약조건 위반 등의 기술적 예외는 DAO나 영속성 프레임워크에서 발생할 수 있습니다.

핵심은 **데이터 접근 실패와 비즈니스 규칙 위반을 구분하는 것**입니다.

---

### 실제 Spring Boot 코드로 개선하기

#### 1. DAO 구현

먼저 DAO는 데이터 조회 결과를 `Optional`로 반환하도록 작성하겠습니다.

```java
@Repository
@RequiredArgsConstructor
public class ReservationDao {

    private final JdbcTemplate jdbcTemplate;

    public Optional<ReservationRow> findById(long id) {

        List<ReservationRow> results = jdbcTemplate.query(
                """
                SELECT id, user_name, slot_id
                FROM reservation
                WHERE id = ?
                """,
                (rs, rowNum) -> new ReservationRow(
                        rs.getLong("id"),
                        rs.getString("user_name"),
                        rs.getLong("slot_id")
                ),
                id
        );

        return results.stream().findFirst();
    }

    public int deleteById(long id) {

        return jdbcTemplate.update(
                """
                DELETE FROM reservation
                WHERE id = ?
                """,
                id
        );
    }
}
```

조회 결과를 표현할 타입은 다음과 같이 정의할 수 있습니다.

```java
public record ReservationRow(
        long id,
        String userName,
        long slotId
) {
}
```

이 구조에서 DAO는 데이터가 존재하지 않는다고 비즈니스 예외를 발생시키지 않습니다.

대신 `Optional.empty()`를 반환합니다.

또한 삭제된 행의 개수를 반환하도록 구현했습니다.

#### 2. Service 구현

Service는 데이터 부재가 실패인지 판단합니다.

```java
@Service
@RequiredArgsConstructor
public class ReservationService {

    private final ReservationDao reservationDao;

    @Transactional
    public void cancel(long reservationId) {

        ReservationRow reservation = reservationDao
                .findById(reservationId)
                .orElseThrow(() ->
                        new ReservationNotFoundException(reservationId)
                );

        reservationDao.deleteById(reservation.id());
    }
}
```

이렇게 하면 존재하지 않는 예약에 대해 명확한 예외를 발생시킬 수 있습니다.

하지만 이 구현에는 추가로 고려해야 할 문제가 있습니다.

---

### 조회 후 삭제 사이에서 발생하는 동시성 문제

#### 1. SELECT 이후 데이터가 변경될 수 있다

앞선 구현에서는 먼저 예약을 조회하고, 존재한다면 삭제합니다.

```text
SELECT
    ↓
데이터 존재 확인
    ↓
DELETE
```

그런데 여러 요청이 동시에 처리되면 다음과 같은 상황이 발생할 수 있습니다.

```mermaid
sequenceDiagram
    participant A as Transaction A
    participant B as Transaction B
    participant DB as Database

    A->>DB: SELECT reservation WHERE id = 100
    DB-->>A: 예약 존재

    B->>DB: DELETE reservation WHERE id = 100
    DB-->>B: 1건 삭제
    B->>DB: COMMIT

    A->>DB: DELETE reservation WHERE id = 100
    DB-->>A: 0건 삭제

    Note over A: 조회 시점과 삭제 시점의 상태가 다름
```

트랜잭션 A는 예약이 존재한다고 확인했습니다.

하지만 실제로 삭제하려는 시점에는 이미 다른 트랜잭션이 삭제했습니다.

따라서 처음 조회 결과만으로 삭제 성공을 보장할 수 없습니다.

이것은 조회 시점과 사용 시점 사이에 상태가 변경되는 TOCTOU(Time-of-Check to Time-of-Use) 문제의 한 사례입니다.

#### 2. 더 단순한 해결책은 삭제 결과를 확인하는 것

예약의 존재 여부를 확인하는 목적이 단순히 삭제 성공 여부를 판단하기 위한 것이라면, 반드시 사전 SELECT가 필요한 것은 아닙니다.

DELETE 자체의 결과를 확인할 수 있기 때문입니다.

DAO는 다음과 같이 구현합니다.

```java
@Repository
@RequiredArgsConstructor
public class ReservationDao {

    private final JdbcTemplate jdbcTemplate;

    public int deleteById(long id) {

        return jdbcTemplate.update(
                "DELETE FROM reservation WHERE id = ?",
                id
        );
    }
}
```

Service에서는 영향을 받은 행의 개수를 확인합니다.

```java
@Service
@RequiredArgsConstructor
public class ReservationService {

    private final ReservationDao reservationDao;

    @Transactional
    public void cancel(long reservationId) {

        int deletedRows = reservationDao.deleteById(reservationId);

        if (deletedRows == 0) {
            throw new ReservationNotFoundException(reservationId);
        }
    }
}
```

이 구조에서는 별도의 조회가 없어도 삭제 여부를 판단할 수 있습니다.

```text
DELETE 실행
    ↓
영향받은 행 확인
    ↓
0건
    → 비즈니스 예외

1건
    → 정상 처리
```

이 방식은 DB 왕복 횟수를 줄일 수 있고, 사전 조회 결과에 의존하지 않는다는 장점이 있습니다.

다만 예약의 현재 상태나 소유권 등을 확인해야 한다면 추가적인 조건이 필요합니다.

#### 3. 조건부 UPDATE로 비즈니스 상태를 검증할 수도 있다

실제 예약 서비스에서는 데이터를 물리적으로 삭제하지 않고 상태만 변경할 수도 있습니다.

예를 들어 예약 상태가 다음과 같다고 가정하겠습니다.

```java
public enum ReservationStatus {
    CONFIRMED,
    CANCELLED
}
```

예약 취소 시 다음 SQL을 사용할 수 있습니다.

```sql
UPDATE reservation
SET status = 'CANCELLED'
WHERE id = ?
  AND status = 'CONFIRMED';
```

이 SQL은 예약이 존재하면서 현재 상태가 `CONFIRMED`인 경우에만 변경됩니다.

결과를 해석하면 다음과 같습니다.

| 영향받은 행 | 의미 |
|---|---|
| 1건 | 조건을 만족한 예약이 취소됨 |
| 0건 | 예약이 없거나 취소 가능한 상태가 아님 |

이 경우 0건이라는 결과만으로 예약이 존재하지 않는지, 이미 취소되었는지까지 구분할 수는 없습니다.

따라서 서비스가 요구하는 오류 정책에 따라 추가 조회나 상태 확인이 필요할 수 있습니다.

**핵심은 데이터 접근 계층이 반환한 결과를 서비스의 비즈니스 계약에 맞게 해석하는 것**입니다.

---

### HTTP API에서도 실패 계약을 명확하게 정의해야 한다

메서드 계약은 Java 코드 내부에서만 중요한 개념이 아닙니다.

HTTP API도 클라이언트와 서버 사이의 계약입니다.

예약 취소 API를 생각해 보겠습니다.

```http
DELETE /reservations/100
```

서비스 정책에 따라 다음과 같이 응답을 설계할 수 있습니다.

| 상황 | 응답 예시 |
|---|---|
| 예약 취소 성공 | `204 No Content` |
| 존재하지 않는 예약 | `404 Not Found` |
| 취소할 수 없는 예약 상태 | `409 Conflict` |
| 다른 사용자의 예약 | `403 Forbidden` 또는 정책에 따른 `404` |

다만 이미 삭제된 예약을 다시 DELETE했을 때 반드시 `404`를 반환해야 하는 것은 아닙니다.

HTTP DELETE의 멱등성은 같은 요청을 여러 번 수행해도 의도된 서버 상태에 미치는 효과가 같다는 의미입니다.

이는 모든 요청에서 반드시 동일한 HTTP 상태 코드를 반환해야 한다는 뜻은 아닙니다.

따라서 다음 두 정책 모두 검토할 수 있습니다.

```text
정책 A

이미 삭제된 예약
    → 204 No Content

최종 상태가 삭제라면 성공
```

```text
정책 B

이미 삭제된 예약
    → 404 Not Found

취소 대상이 존재하지 않음을 명시
```

중요한 것은 어떤 정책이 정답인지보다 API 사용자와 합의된 계약이 존재하는지입니다.

---

### 두 번째 예제 - 서로 다른 생성 규칙을 가진 객체

#### 1. 신규 예약과 기존 예약의 차이

이번에는 예약 객체를 생성하는 상황을 생각해 보겠습니다.

예약 객체는 크게 두 가지 경로로 생성될 수 있습니다.

첫 번째는 사용자가 새로운 예약을 신청하는 경우입니다.

두 번째는 데이터베이스에 저장된 예약을 다시 조회하는 경우입니다.

두 경우 모두 `Reservation` 객체가 필요합니다.

하지만 생성 조건은 서로 다릅니다.

| 조건 | 신규 예약 | DB에서 복원한 예약 |
|---|---|---|
| 예약 ID | 아직 없음 | 반드시 존재 |
| 사용자 이름 | 필수 | 필수 |
| 예약 슬롯 | 필수 | 필수 |
| 예약 시간 | 미래여야 함 | 과거도 가능 |
| 생성 목적 | 새로운 예약 생성 | 저장된 예약 복원 |

공통 규칙도 존재합니다.

사용자 이름과 예약 슬롯은 `null`일 수 없습니다.

하지만 신규 예약과 기존 예약에는 서로 다른 규칙이 적용됩니다.

이런 상황에서 모든 생성 경로를 하나의 생성자로 처리하면 문제가 발생할 수 있습니다.

#### 2. 하나의 생성자로 모든 상황을 처리하는 문제

다음과 같은 생성자를 생각해 보겠습니다.

```java
public Reservation(
        Long id,
        String userName,
        Slot slot
) {
    this.id = id;
    this.userName = userName;
    this.slot = slot;
}
```

신규 예약을 생성할 때는 아직 ID가 없습니다.

따라서 다음과 같이 호출합니다.

```java
new Reservation(
        null,
        "kim",
        slot
);
```

반면 기존 예약을 복원할 때는 ID를 전달합니다.

```java
new Reservation(
        100L,
        "kim",
        slot
);
```

이 코드에는 여러 문제가 있습니다.

첫째, 호출자가 ID에 직접 `null`을 전달해야 합니다.

둘째, `null`이 정상적인 상태인지 실수인지 알기 어렵습니다.

셋째, 신규 예약에만 필요한 미래 시간 검증이 명확하지 않습니다.

넷째, 기존 예약 복원에만 필요한 ID 검증이 드러나지 않습니다.

즉, 생성자는 모든 경로를 허용하지만 각 경로의 올바른 사용법을 명확하게 표현하지 못합니다.

#### 3. 불리언 플래그로 구분하는 방법의 한계

다음과 같이 플래그를 추가할 수도 있습니다.

```java
public Reservation(
        Long id,
        String userName,
        Slot slot,
        boolean isNew
) {
    // ...
}
```

호출 코드는 다음과 같습니다.

```java
new Reservation(
        null,
        "kim",
        slot,
        true
);
```

이 방식은 생성 경로를 구분할 수 있지만 여전히 문제가 있습니다.

```java
new Reservation(
        100L,
        "kim",
        slot,
        true
);
```

신규 예약인데 ID가 존재합니다.

반대로 다음과 같은 호출도 가능합니다.

```java
new Reservation(
        null,
        "kim",
        slot,
        false
);
```

기존 예약을 복원하면서 ID가 없습니다.

호출자가 잘못된 조합을 전달할 수 있는 구조입니다.

이러한 문제를 해결하기 위해 정적 팩토리 메서드를 사용할 수 있습니다.

---

### 정적 팩토리 메서드(Static Factory Method)란?

#### 1. 정적 팩토리 메서드의 개념

정적 팩토리 메서드는 객체 생성을 담당하는 `static` 메서드입니다.

일반적인 생성자는 다음과 같이 사용합니다.

```java
Reservation reservation = new Reservation(...);
```

정적 팩토리 메서드를 사용하면 다음과 같이 생성할 수 있습니다.

```java
Reservation reservation = Reservation.create(...);
```

여기서 중요한 차이는 이름을 부여할 수 있다는 점입니다.

생성자는 클래스 이름을 사용해야 합니다.

반면 정적 팩토리 메서드는 생성 목적에 맞는 이름을 사용할 수 있습니다.

예를 들어 다음과 같습니다.

```java
Reservation.create(...);

Reservation.from(...);
```

`create()`는 새로운 객체를 생성하는 경로입니다.

`from()`은 이미 존재하는 데이터를 이용해 객체를 복원하는 경로입니다.

이름과 파라미터를 통해 서로 다른 의도를 표현할 수 있습니다.

#### 2. 생성 경로를 분리하면 무엇이 좋아질까?

기존 생성자는 다음과 같았습니다.

```java
new Reservation(null, "kim", slot);
```

정적 팩토리 메서드를 사용하면 다음과 같이 변경할 수 있습니다.

```java
Reservation.create("kim", slot, clock);
```

신규 예약 생성에서는 ID를 전달하지 않습니다.

반면 기존 예약을 복원할 때는 다음과 같이 호출합니다.

```java
Reservation.from(
        100L,
        "kim",
        slot
);
```

기존 예약 복원에서는 ID를 필수 파라미터로 받습니다.

이렇게 하면 호출자에게 필요한 정보를 명확하게 전달할 수 있습니다.

```text
Reservation.create()
    → 신규 예약

Reservation.from()
    → 기존 예약 복원
```

**객체를 생성하는 목적을 메서드 이름과 파라미터로 표현할 수 있다는 점이 핵심입니다.**

---

### 정적 팩토리 메서드로 생성 규칙 분리하기

#### 1. Slot 객체 정의

먼저 예약 시간을 표현하는 `Slot`을 정의하겠습니다.

```java
import java.time.Instant;
import java.util.Objects;

public record Slot(
        long id,
        Instant startsAt
) {

    public Slot {

        if (id <= 0) {
            throw new IllegalArgumentException(
                    "슬롯 ID는 양수여야 합니다."
            );
        }

        Objects.requireNonNull(
                startsAt,
                "예약 시작 시간은 필수입니다."
        );
    }
}
```

여기서는 Java의 `record`를 사용했습니다.

`Slot`은 예약 슬롯의 ID와 시작 시간을 표현합니다.

시간에는 `Instant`를 사용했습니다.

이는 서버의 기본 타임존과 관계없이 특정 시점을 비교하기 위해서입니다.

#### 2. Reservation 객체 정의

이제 예약 객체를 구현하겠습니다.

```java
import java.time.Clock;
import java.util.Objects;
import java.util.Optional;

public final class Reservation {

    private final Long id;

    private final String userName;

    private final Slot slot;

    private Reservation(
            Long id,
            String userName,
            Slot slot
    ) {
        this.id = id;

        this.userName = Objects.requireNonNull(
                userName,
                "사용자 이름은 필수입니다."
        );

        this.slot = Objects.requireNonNull(
                slot,
                "예약 슬롯은 필수입니다."
        );
    }

    public static Reservation create(
            String userName,
            Slot slot,
            Clock clock
    ) {
        validateFutureSlot(slot, clock);

        return new Reservation(
                null,
                userName,
                slot
        );
    }

    public static Reservation from(
            Long id,
            String userName,
            Slot slot
    ) {
        Objects.requireNonNull(
                id,
                "기존 예약 ID는 필수입니다."
        );

        if (id <= 0) {
            throw new IllegalArgumentException(
                    "예약 ID는 양수여야 합니다."
            );
        }

        return new Reservation(
                id,
                userName,
                slot
        );
    }

    private static void validateFutureSlot(
            Slot slot,
            Clock clock
    ) {
        Objects.requireNonNull(
                slot,
                "예약 슬롯은 필수입니다."
        );

        Objects.requireNonNull(
                clock,
                "Clock은 필수입니다."
        );

        if (!slot.startsAt().isAfter(clock.instant())) {
            throw new IllegalArgumentException(
                    "신규 예약은 미래 시간에만 가능합니다."
            );
        }
    }

    public Optional<Long> id() {
        return Optional.ofNullable(id);
    }

    public String userName() {
        return userName;
    }

    public Slot slot() {
        return slot;
    }
}
```

이 객체에는 두 가지 생성 경로가 존재합니다.

```text
Reservation
    │
    ├── create()
    │       → 신규 예약 생성
    │
    └── from()
            → 기존 예약 복원
```

각 생성 경로에서 서로 다른 규칙을 검증합니다.

#### 3. 신규 예약 생성 규칙

신규 예약은 ID가 없어야 하고 예약 시간은 미래여야 합니다.

따라서 `create()`에서는 ID를 파라미터로 받지 않습니다.

```java
public static Reservation create(
        String userName,
        Slot slot,
        Clock clock
) {
    validateFutureSlot(slot, clock);

    return new Reservation(
            null,
            userName,
            slot
    );
}
```

호출자는 다음과 같이 사용합니다.

```java
Reservation reservation = Reservation.create(
        "kim",
        slot,
        Clock.systemUTC()
);
```

이 코드는 신규 예약 생성이라는 의도를 명확하게 표현합니다.

또한 호출자는 ID에 직접 `null`을 전달하지 않아도 됩니다.

#### 4. 기존 예약 복원 규칙

데이터베이스에서 이미 저장된 예약을 조회할 때는 ID가 반드시 존재해야 합니다.

따라서 `from()`에서는 ID를 필수 파라미터로 받습니다.

```java
public static Reservation from(
        Long id,
        String userName,
        Slot slot
) {
    Objects.requireNonNull(id);

    if (id <= 0) {
        throw new IllegalArgumentException(
                "예약 ID는 양수여야 합니다."
        );
    }

    return new Reservation(
            id,
            userName,
            slot
    );
}
```

여기서 중요한 점은 과거 시간 검증을 수행하지 않는다는 것입니다.

이미 저장된 예약을 조회할 때 과거 예약이 존재하는 것은 정상적인 상황이기 때문입니다.

예를 들어 다음과 같은 데이터가 있다고 가정하겠습니다.

```text
예약 ID: 100

예약 시작 시간: 2025-01-01

현재 시점: 2026-12-02
```

이 예약은 과거 예약입니다.

하지만 사용자가 예약 이력을 조회하는 것은 정상적인 작업입니다.

따라서 다음 코드는 허용되어야 합니다.

```java
Reservation reservation = Reservation.from(
        100L,
        "kim",
        pastSlot
);
```

반대로 과거 시간을 가진 슬롯으로 새로운 예약을 생성하려 한다면 실패해야 합니다.

```java
Reservation.create(
        "kim",
        pastSlot,
        Clock.systemUTC()
);
```

이처럼 생성 경로에 따라 서로 다른 규칙을 적용할 수 있습니다.

---

### 공통 불변식과 생성 경로별 검증 분리

#### 1. 불변식(Invariant)이란?

불변식은 객체가 유효한 상태를 유지하기 위해 반드시 만족해야 하는 조건입니다.

예약 객체에서는 다음과 같은 규칙이 있을 수 있습니다.

```text
사용자 이름은 null일 수 없다.

예약 슬롯은 null일 수 없다.
```

이러한 규칙은 신규 예약과 기존 예약 모두에 적용됩니다.

따라서 private 생성자에서 공통적으로 검증할 수 있습니다.

```java
private Reservation(
        Long id,
        String userName,
        Slot slot
) {
    this.id = id;

    this.userName = Objects.requireNonNull(userName);

    this.slot = Objects.requireNonNull(slot);
}
```

반면 생성 경로에 따라 달라지는 규칙은 각 팩토리 메서드에서 검증합니다.

```text
공통 불변식
    → private 생성자


신규 예약 규칙
    → create()


기존 예약 복원 규칙
    → from()
```

#### 2. 객체 생성 흐름

```mermaid
flowchart TD
    A["객체 생성 요청"]

    A --> B{"생성 목적"}

    B -->|"신규 예약"| C["create()"]

    B -->|"기존 예약 복원"| D["from()"]

    C --> E["미래 시간 검증"]

    D --> F["예약 ID 검증"]

    E --> G["private 생성자"]

    F --> G

    G --> H["공통 불변식 검증"]

    H --> I["Reservation 객체 생성"]
```

이 구조에서는 유효하지 않은 객체가 정상적으로 생성되는 것을 방지할 수 있습니다.

또한 검증 규칙이 어디에 위치하는지도 명확합니다.

| 검증 조건 | 위치 |
|---|---|
| 사용자 이름이 null인지 | private 생성자 |
| 슬롯이 null인지 | private 생성자 |
| 신규 예약 시간이 미래인지 | `create()` |
| 기존 예약 ID가 존재하는지 | `from()` |

이렇게 분리하면 새로운 생성 경로를 추가할 때도 기존 규칙을 쉽게 이해할 수 있습니다.

---

### 생성자 오버로딩 대신 정적 팩토리 메서드를 사용하는 이유

#### 1. 생성자 오버로딩으로도 구현할 수 있다

정적 팩토리 메서드를 사용하지 않고 생성자 오버로딩으로 구현할 수도 있습니다.

```java
public Reservation(
        String userName,
        Slot slot
) {
    this(
            null,
            userName,
            slot
    );
}
```

```java
public Reservation(
        Long id,
        String userName,
        Slot slot
) {
    this.id = id;
    this.userName = userName;
    this.slot = slot;
}
```

하지만 생성자 이름은 모두 `Reservation`입니다.

따라서 생성 목적을 이름으로 구분하기 어렵습니다.

또한 생성 경로마다 다른 검증 규칙을 적용해야 한다면 구현이 복잡해질 수 있습니다.

#### 2. Java 17에서는 this()가 첫 번째 문장이어야 한다

Java 17을 기준으로 다음 코드를 생각해 보겠습니다.

```java
public Reservation(
        String userName,
        Slot slot
) {

    validateFutureSlot(slot);

    this(null, userName, slot);
}
```

이 코드는 Java 17에서 컴파일되지 않습니다.

명시적인 생성자 호출인 `this(...)`는 생성자 본문의 첫 번째 문장이어야 하기 때문입니다.

따라서 검증을 생성자 호출 이전에 독립적인 문장으로 배치할 수 없습니다.

물론 다음과 같이 생성자 인자 표현식에서 검증을 수행하는 우회적인 구현은 가능합니다.

```java
public Reservation(
        String userName,
        Slot slot
) {
    this(
            null,
            userName,
            validateAndReturn(slot)
    );
}
```

그러나 이러한 방식은 검증 로직을 생성자 인자 계산에 결합합니다.

정적 팩토리 메서드를 사용하면 생성 전에 필요한 검증을 더 자연스럽게 표현할 수 있습니다.

#### 3. Java 25에서는 생성자 호출 규칙이 변경되었다

여기서 Java 버전에 따른 중요한 차이가 있습니다.

**Java 25에서는 JEP 513: Flexible Constructor Bodies가 정식 기능으로 도입되었습니다.**

따라서 Java 25부터는 생성자의 초기 구간에서 생성 중인 객체를 부적절하게 참조하지 않는 범위 내에서 `this(...)`나 `super(...)` 이전에 문장을 작성할 수 있습니다.

예를 들어 다음과 같은 형태가 가능해졌습니다.

```java
public Reservation(
        String userName,
        Slot slot
) {
    validateFutureSlot(slot);

    this(null, userName, slot);
}
```

다만 `this(...)` 이전에는 생성 중인 인스턴스를 참조하는 작업에 제약이 있습니다.

따라서 모든 코드를 자유롭게 작성할 수 있다는 의미는 아닙니다.

이 기능은 Java 22에서 미리보기로 도입되었으며, Java 25에서 정식 기능이 되었습니다.

그렇다면 Java 25에서는 정적 팩토리 메서드가 필요 없어졌을까요?

그렇지 않습니다.

정적 팩토리 메서드의 핵심 장점은 단순히 생성자 이전에 검증을 수행할 수 있다는 점이 아닙니다.

**서로 다른 생성 목적을 명확한 이름과 파라미터로 표현할 수 있다는 점**입니다.

즉, Java 25에서도 다음 코드는 여전히 의미가 있습니다.

```java
Reservation.create(...);

Reservation.from(...);
```

생성자 호출 규칙의 변화와 코드 계약의 명확성은 서로 다른 문제이기 때문입니다.

---

### 객체 생성 검증을 테스트하기

#### 1. Clock을 주입한 이유

앞선 예제에서는 `Clock`을 파라미터로 전달했습니다.

```java
Reservation.create(
        "kim",
        slot,
        Clock.systemUTC()
);
```

단순히 현재 시간을 가져오려면 다음과 같이 작성할 수도 있습니다.

```java
Instant.now();
```

하지만 현재 시간에 의존하는 코드는 테스트가 어려울 수 있습니다.

테스트 실행 시점에 따라 결과가 달라질 수 있기 때문입니다.

반면 `Clock`을 사용하면 테스트에서 시간을 고정할 수 있습니다.

```java
Clock clock = Clock.fixed(
        Instant.parse("2026-01-01T00:00:00Z"),
        ZoneOffset.UTC
);
```

이렇게 하면 항상 동일한 시점을 기준으로 검증할 수 있습니다.

#### 2. 신규 예약은 미래 시간이어야 한다

JUnit 5를 이용하면 다음과 같이 검증할 수 있습니다.

```java
@Test
void 신규_예약은_미래_시간이어야_한다() {

    Clock clock = Clock.fixed(
            Instant.parse("2026-01-01T00:00:00Z"),
            ZoneOffset.UTC
    );

    Slot pastSlot = new Slot(
            1L,
            Instant.parse("2025-01-01T00:00:00Z")
    );

    assertThrows(
            IllegalArgumentException.class,
            () -> Reservation.create(
                    "kim",
                    pastSlot,
                    clock
            )
    );
}
```

이 테스트에서는 현재 시간을 2026년 1월 1일로 고정했습니다.

그리고 예약 시작 시간을 2025년 1월 1일로 설정했습니다.

따라서 신규 예약 생성은 실패해야 합니다.

#### 3. 기존 예약은 과거 시간도 허용한다

이번에는 동일한 과거 슬롯을 이용해 기존 예약을 복원합니다.

```java
@Test
void 기존_예약은_과거_시간도_복원할_수_있다() {

    Slot pastSlot = new Slot(
            1L,
            Instant.parse("2025-01-01T00:00:00Z")
    );

    Reservation reservation = Reservation.from(
            100L,
            "kim",
            pastSlot
    );

    assertEquals(
            100L,
            reservation.id().orElseThrow()
    );
}
```

기존 예약 복원에서는 과거 시간에 대한 예외가 발생하지 않아야 합니다.

#### 4. 기존 예약 복원에는 ID가 필요하다

```java
@Test
void 기존_예약_복원에는_ID가_필수다() {

    Slot slot = new Slot(
            1L,
            Instant.parse("2025-01-01T00:00:00Z")
    );

    assertThrows(
            NullPointerException.class,
            () -> Reservation.from(
                    null,
                    "kim",
                    slot
            )
    );
}
```

이 테스트는 `from()`의 계약을 검증합니다.

단순히 코드가 정상적으로 실행되는지 확인하는 것이 아닙니다.

**잘못된 사용을 허용하지 않는다는 계약 자체를 테스트하는 것**입니다.

---

### 구조

#### 코드 계약을 기준으로 계층 나누기

앞선 내용을 Spring Boot의 일반적인 계층 구조에 적용하면 다음과 같이 정리할 수 있습니다.

```mermaid
flowchart TD
    A["Client"]

    A --> B["Controller"]

    B --> C["Service"]

    C --> D["Domain"]

    C --> E["Repository / DAO"]

    E --> F[("Database")]

    B -.-> G["HTTP 응답 계약"]

    C -.-> H["비즈니스 계약"]

    D -.-> I["도메인 불변식"]

    E -.-> J["데이터 접근 계약"]
```

각 계층의 계약은 다음과 같습니다.

| 계층 | 주요 계약 |
|---|---|
| Controller | HTTP 요청과 응답의 의미 |
| Service | 비즈니스 성공 및 실패 조건 |
| Domain | 객체의 불변식과 상태 전이 |
| DAO / Repository | 데이터 조회와 변경 결과 |
| Database | 데이터 제약조건 및 트랜잭션 |

예를 들어 예약 취소 기능을 생각해 보겠습니다.

DAO에서는 영향을 받은 행의 개수를 반환합니다.

```java
int deleteById(long reservationId);
```

Service에서는 비즈니스 실패 여부를 판단합니다.

```java
void cancel(long reservationId);
```

Controller에서는 HTTP 응답으로 변환합니다.

```http
204 No Content
```

또는 서비스 정책에 따라 다음과 같이 반환할 수 있습니다.

```http
404 Not Found
```

이렇게 계층마다 책임을 분리하면 각 계층에서 무엇을 보장하는지 명확해집니다.

---

### 실무에서의 활용

#### 1. Optional은 값이 없을 가능성이 있는 반환 타입에 사용하기

`Optional`은 값이 존재하지 않을 수 있다는 가능성을 표현하는 데 유용합니다.

예를 들어 사용자 조회 메서드는 다음과 같이 작성할 수 있습니다.

```java
Optional<User> findByEmail(String email);
```

호출자는 값이 없는 경우를 명시적으로 처리할 수 있습니다.

다만 모든 반환 타입을 `Optional`로 감싸는 것이 좋은 것은 아닙니다.

반드시 존재해야 하는 값이라면 일반 타입을 사용하고, 계약 위반 시 명확한 예외를 발생시키는 것이 더 적절할 수 있습니다.

또한 `Optional`을 필드나 컬렉션 요소, 메서드 파라미터에 무분별하게 사용하는 것은 복잡성을 증가시킬 수 있습니다.

Java 공식 문서에서도 `Optional`은 주로 값이 없을 가능성을 표현해야 하는 메서드의 반환 타입을 위해 설계되었다고 설명합니다.

#### 2. 빈 컬렉션과 데이터 부재를 구분하기

여러 데이터를 조회하는 메서드는 일반적으로 빈 컬렉션을 반환하는 것이 자연스럽습니다.

```java
List<Reservation> findAllByUserId(long userId);
```

예약이 존재하지 않는다면 다음과 같이 반환할 수 있습니다.

```java
return List.of();
```

반면 단일 객체 조회에서는 `Optional`을 사용할 수 있습니다.

```java
Optional<Reservation> findById(long id);
```

이 둘은 다른 계약을 표현합니다.

| 반환 타입 | 의미 |
|---|---|
| `Optional<Reservation>` | 예약이 0개 또는 1개 |
| `List<Reservation>` | 예약이 0개 이상 |
| `Reservation` | 정상 반환 시 예약이 존재 |

반환 타입만으로도 결과의 개수와 부재 가능성을 어느 정도 전달할 수 있습니다.

#### 3. 메서드 이름에 결과의 의미를 표현하기

데이터베이스 작업에서도 메서드 이름은 중요합니다.

예를 들어 다음 메서드를 생각해 보겠습니다.

```java
int delete(long id);
```

이 메서드가 반환하는 정수가 무엇을 의미하는지 명확하지 않을 수 있습니다.

반면 다음과 같이 작성할 수도 있습니다.

```java
int deleteByIdReturningAffectedRows(long id);
```

이름이 다소 길어지지만 반환값이 영향을 받은 행의 개수라는 점이 드러납니다.

다만 이러한 이름을 모든 곳에서 사용해야 한다는 의미는 아닙니다.

DAO의 일관된 규약을 통해 `deleteById()`가 영향받은 행의 수를 반환한다는 사실이 명확하다면 짧은 이름도 적절할 수 있습니다.

#### 4. 비즈니스 예외와 기술 예외를 구분하기

다음 두 오류는 다릅니다.

```text
예약이 존재하지 않음
```

```text
데이터베이스 연결 실패
```

첫 번째는 비즈니스 정책과 관련된 상황입니다.

두 번째는 시스템의 기술적인 문제입니다.

따라서 다음과 같이 구분할 수 있습니다.

```java
ReservationNotFoundException
```

```java
DataAccessException
```

비즈니스 예외는 사용자에게 이해 가능한 오류로 변환할 수 있습니다.

반면 데이터베이스 연결 장애는 서버 내부 장애로 처리하는 것이 일반적입니다.

물론 모든 상황에서 예외 클래스를 무조건 세분화할 필요는 없습니다.

중요한 것은 오류의 의미를 잃지 않도록 하는 것입니다.

#### 5. 실패를 무조건 예외로 표현하지 않기

모든 실패 상황이 반드시 Java 예외로 표현되어야 하는 것은 아닙니다.

예를 들어 다음과 같은 메서드도 가능합니다.

```java
boolean tryCancel(long reservationId);
```

이 메서드는 취소에 성공하면 `true`, 취소하지 못하면 `false`를 반환할 수 있습니다.

또는 결과 타입을 정의할 수도 있습니다.

```java
public enum CancelResult {
    CANCELLED,
    ALREADY_CANCELLED,
    NOT_FOUND
}
```

```java
CancelResult cancel(long reservationId);
```

이 방식은 호출자가 예상 가능한 여러 결과를 명시적으로 처리하도록 유도합니다.

예외와 결과 타입 중 무엇을 선택할지는 실패가 얼마나 예상 가능한 상황인지, 호출자가 복구할 수 있는지 등을 고려해야 합니다.

#### 6. 생성 목적이 다르면 정적 팩토리 메서드로 분리하기

객체를 생성하는 방법이 여러 개라면 각각의 목적을 구분하는 것이 좋습니다.

예를 들어 주문 객체를 생각해 보겠습니다.

```java
Order.create(...);
```

```java
Order.restore(...);
```

신규 주문 생성과 기존 주문 복원은 서로 다른 규칙을 가질 수 있습니다.

신규 주문에서는 현재 판매 중인 상품만 선택할 수 있지만, 기존 주문 복원에서는 판매가 종료된 상품도 포함될 수 있습니다.

따라서 모든 객체 생성에 동일한 검증을 적용하면 기존 데이터를 정상적으로 조회하지 못할 수 있습니다.

#### 7. 객체의 공통 불변식은 한 곳에서 관리하기

여러 생성 경로가 있다고 해서 공통 검증 로직을 중복 작성할 필요는 없습니다.

다음과 같은 규칙이 있다고 가정하겠습니다.

```text
주문에는 사용자가 필요하다.

주문에는 최소 하나의 상품이 필요하다.
```

이러한 규칙은 신규 주문과 기존 주문 모두에 적용될 수 있습니다.

따라서 공통 생성 경로에서 검증하는 것이 좋습니다.

반대로 신규 생성에만 필요한 조건은 별도로 검증합니다.

```text
공통 불변식
    → 공통 생성 경로

신규 생성 규칙
    → create()

복원 규칙
    → restore()
```

이렇게 하면 새로운 생성 경로를 추가할 때도 규칙을 쉽게 재사용할 수 있습니다.

#### 8. 과거 데이터의 복원과 현재 정책을 구분하기

실제 서비스에서는 비즈니스 규칙이 시간이 지나면서 변경될 수 있습니다.

예를 들어 예전에는 사용자 이름의 길이가 20자까지 허용되었지만 현재는 10자까지만 허용한다고 가정하겠습니다.

만약 객체 생성자에서 현재 정책을 무조건 검증한다면 과거에 저장한 데이터가 복원되지 않을 수 있습니다.

따라서 다음 두 개념을 구분해야 합니다.

**현재 요청에 적용되는 신규 생성 정책**

**저장된 데이터가 객체로 복원되기 위해 반드시 만족해야 하는 불변식**

물론 과거 데이터라고 해서 모든 잘못된 상태를 허용해야 한다는 의미는 아닙니다.

새로운 정책과 데이터 복원에 필요한 기본 조건을 구분하는 것이 중요합니다.

#### 9. Clock을 이용해 시간 의존성을 분리하기

현재 시간에 따라 동작하는 로직은 테스트가 불안정해질 수 있습니다.

예를 들어 다음과 같은 코드입니다.

```java
if (slot.startsAt().isBefore(Instant.now())) {
    throw new IllegalArgumentException();
}
```

이를 개선하기 위해 `Clock`을 사용할 수 있습니다.

```java
if (!slot.startsAt().isAfter(clock.instant())) {
    throw new IllegalArgumentException();
}
```

이렇게 하면 실제 서비스에서는 시스템 시간을 사용하고, 테스트에서는 고정된 시간을 사용할 수 있습니다.

이는 테스트 용이성을 높일 뿐 아니라 시간에 대한 의존성을 명확하게 표현하는 방법이기도 합니다.

#### 10. API 응답에도 동일한 계약을 적용하기

백엔드 내부 코드가 명확해도 API 응답이 모호하면 클라이언트는 올바르게 처리하기 어렵습니다.

예를 들어 다음과 같은 응답은 문제가 될 수 있습니다.

```json
{
  "success": true,
  "data": null
}
```

실제로 성공한 작업인지, 데이터가 없어서 아무런 동작도 수행하지 않은 것인지 알기 어렵습니다.

따라서 API의 성공 기준과 오류 응답을 명확하게 정의해야 합니다.

예를 들어 예약 취소 API라면 다음 내용을 정할 수 있습니다.

- 예약이 없을 때 어떤 상태 코드를 반환하는가?
- 이미 취소된 예약은 어떻게 처리하는가?
- 다른 사용자의 예약은 어떻게 처리하는가?
- 취소에 성공하면 어떤 결과를 반환하는가?

이러한 규칙이 문서와 코드에 일관되게 반영되어야 합니다.

#### 11. 테스트는 정상 동작뿐 아니라 계약 위반도 확인하기

좋은 테스트는 정상적인 입력에 대한 결과뿐 아니라 잘못된 입력에 대한 동작도 확인합니다.

예를 들어 정적 팩토리 메서드를 테스트한다면 다음을 확인할 수 있습니다.

| 테스트 항목 | 기대 결과 |
|---|---|
| 미래 시간의 신규 예약 | 생성 성공 |
| 과거 시간의 신규 예약 | 생성 실패 |
| ID가 있는 기존 예약 | 복원 성공 |
| ID가 없는 기존 예약 | 복원 실패 |
| 사용자 이름이 null | 생성 실패 |
| 슬롯이 null | 생성 실패 |

이렇게 하면 코드 계약이 변경되었을 때 테스트를 통해 문제를 발견할 수 있습니다.

#### 12. 불필요한 유연성보다 명확한 사용법을 우선하기

하나의 메서드로 모든 상황을 처리할 수 있도록 만드는 것은 유연해 보일 수 있습니다.

하지만 지나치게 범용적인 인터페이스는 사용자가 많은 조합을 직접 이해해야 한다는 단점이 있습니다.

예를 들어 다음과 같은 메서드입니다.

```java
process(
        Object data,
        int type,
        boolean option1,
        boolean option2
);
```

이 메서드는 다양한 작업을 처리할 수 있을지 모릅니다.

하지만 올바른 파라미터 조합을 이해하기 어렵습니다.

반면 특정 목적에 맞는 메서드로 분리하면 잘못된 사용 가능성을 줄일 수 있습니다.

```java
approvePayment(...);

cancelPayment(...);

refundPayment(...);
```

중요한 것은 무조건 메서드를 많이 만드는 것이 아닙니다.

외부에 공개하는 기능의 목적과 제약조건이 명확해지도록 설계하는 것입니다.

---

### 좋은 코드 계약을 위한 설계 기준

지금까지의 내용을 정리하면 다음과 같은 기준을 도출할 수 있습니다.

| 설계 요소 | 고려해야 할 질문 |
|---|---|
| 메서드 이름 | 내부 구현을 보지 않아도 목적이 드러나는가? |
| 파라미터 | 불필요한 값이나 잘못된 조합을 허용하는가? |
| 반환 타입 | 데이터 부재와 결과의 의미가 드러나는가? |
| 예외 처리 | 어떤 상황이 실패인지 명확한가? |
| DAO | 데이터 접근 결과를 정확하게 전달하는가? |
| Service | 비즈니스 성공과 실패를 판단하는가? |
| 생성자 | 서로 다른 생성 목적을 혼동하게 만들지 않는가? |
| 정적 팩토리 | 생성 경로와 제약조건을 표현하는가? |
| 불변식 | 객체가 항상 유효한 상태를 유지하는가? |
| 테스트 | 계약을 위반하는 사용을 검증하는가? |
| 동시성 | 조회 결과와 실제 변경 결과가 달라질 수 있는가? |
| API | 클라이언트가 성공과 실패를 구분할 수 있는가? |

이러한 기준은 특정 프레임워크나 라이브러리에만 적용되는 원칙이 아닙니다.

Java와 Spring Boot뿐 아니라 다른 언어와 시스템에서도 활용할 수 있습니다.

---

### 정리

좋은 코드는 단순히 실행 결과가 올바른 코드가 아닙니다.

다른 개발자가 내부 구현을 자세히 확인하지 않아도 어떻게 사용해야 하는지 이해할 수 있어야 합니다.

메서드 이름과 파라미터, 반환 타입, 접근 제어자, 예외 처리 방식은 모두 코드의 사용법을 전달하는 수단입니다.

따라서 각각의 요소를 하나의 계약으로 생각할 필요가 있습니다.

이번 글에서는 두 가지 사례를 살펴보았습니다.

첫 번째는 침묵하는 실패입니다.

데이터베이스에서 DELETE를 실행했을 때 영향을 받은 행이 0개라고 해서 SQL 오류가 발생하는 것은 아닙니다.

하지만 서비스 정책에 따라 이는 비즈니스 실패일 수 있습니다.

따라서 DAO가 전달하는 데이터 접근 결과와 Service가 판단하는 비즈니스 성공 여부를 구분해야 합니다.

`Optional`은 데이터가 존재하지 않을 가능성을 표현하는 데 유용하며, Service는 그 결과를 바탕으로 예외 발생 여부를 결정할 수 있습니다.

또한 조회 후 삭제하는 과정에서는 동시성 문제가 발생할 수 있으므로 실제 변경 결과를 확인하거나 조건부 SQL을 사용하는 방법도 고려해야 합니다.

두 번째는 객체 생성 계약입니다.

신규 예약과 기존 예약은 동일한 객체를 사용하더라도 서로 다른 생성 규칙을 가질 수 있습니다.

이러한 경우 하나의 생성자에 모든 파라미터를 전달하도록 만들면 잘못된 조합을 허용하기 쉽습니다.

반면 정적 팩토리 메서드를 사용하면 생성 목적을 명확하게 구분할 수 있습니다.

```java
Reservation.create(...);

Reservation.from(...);
```

신규 예약 생성에서는 미래 시간이라는 규칙을 검증하고, 기존 예약 복원에서는 ID가 존재하는지 검증할 수 있습니다.

공통 불변식은 private 생성자에 모아 관리할 수 있습니다.

이를 통해 객체가 생성되는 경로와 각 경로의 계약을 명확하게 표현할 수 있습니다.

여기서 중요한 것은 특정 기법을 무조건 사용하는 것이 아닙니다.

모든 조회 메서드를 `Optional`로 변경하거나, 모든 생성자를 정적 팩토리 메서드로 대체해야 한다는 의미는 아닙니다.

**해당 코드를 사용하는 사람이 어떤 입력을 제공해야 하고, 어떤 결과를 기대할 수 있으며, 어떤 상황에서 실패하는지 명확하게 이해할 수 있어야 한다는 것**입니다.

결국 개발자가 작성하는 코드는 컴퓨터에 내리는 명령인 동시에 미래의 자신과 동료에게 전달하는 메시지입니다.

좋은 코드는 구현을 숨기는 것이 아니라 올바른 사용법을 드러냅니다.

그리고 잘못된 사용을 가능한 한 어렵게 만듭니다.

이러한 작은 계약들이 쌓일수록 시스템은 예측 가능해지고, 개발자는 서로의 코드를 더 안전하게 사용할 수 있게 됩니다.

#### 한 줄 요약

**좋은 코드는 메서드 이름, 파라미터, 반환 타입, 예외 처리, 객체 생성 경로를 통해 사용법과 실패 조건을 명확하게 표현하며, 동료가 내부 구현을 몰라도 안전하게 사용할 수 있도록 설계된 코드입니다.**
