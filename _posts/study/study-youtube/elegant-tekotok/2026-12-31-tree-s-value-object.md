---
layout: post
bigtitle: '우아한테크코스 테코톡'
subtitle: 나무의 Value Object
date: '2026-12-31 00:00:00 +0900'
categories:
    - elegant-tekotok
comments: true

---

# 나무의 Value Object
[https://youtu.be/p5QjTzlkZ7g?si=fEOD6MckmWRFXgNo](https://youtu.be/p5QjTzlkZ7g?si=fEOD6MckmWRFXgNo)

# 나무의 Value Object
* toc
{:toc}

---


### Value Object(VO) 완벽 이해 - DDD에서 값 객체가 필요한 이유와 Java 실무 적용

객체지향 프로그래밍에서 클래스를 설계하다 보면 다음과 같은 코드를 자주 작성하게 됩니다.

```java
public class Rectangle {

    private int width;
    private int height;

    public Rectangle(int width, int height) {
        if (width <= 0 || height <= 0) {
            throw new IllegalArgumentException(
                    "가로와 세로는 0보다 커야 합니다."
            );
        }

        this.width = width;
        this.height = height;
    }
}
```

이 코드는 사각형을 표현하는 클래스입니다.

가로와 세로의 길이를 `int` 타입으로 선언하고, 생성자에서 유효성을 검증하고 있습니다.

특별히 잘못된 코드처럼 보이지 않습니다.

그런데 같은 프로젝트에서 삼각형을 표현해야 한다면 어떻게 될까요?

```java
public class Triangle {

    private int base;
    private int height;

    public Triangle(int base, int height) {
        if (base <= 0 || height <= 0) {
            throw new IllegalArgumentException(
                    "밑변과 높이는 0보다 커야 합니다."
            );
        }

        this.base = base;
        this.height = height;
    }
}
```

이번에도 동일한 검증 로직이 등장합니다.

```java
if (base <= 0 || height <= 0) {
    throw new IllegalArgumentException();
}
```

두 클래스는 서로 다른 도형을 표현하고 있지만 공통적인 규칙을 가지고 있습니다.

바로 **길이는 0보다 커야 한다**는 규칙입니다.

그런데 이 규칙은 사각형이나 삼각형 자체의 특성일까요?

조금 더 생각해 보면 이 규칙은 도형보다 **길이(Length)** 라는 개념에 가깝습니다.

길이가 유효한지 판단하는 책임을 도형 클래스가 가지고 있는 것입니다.

이처럼 하나의 도메인 개념이 다른 객체의 내부에 흩어져 있으면 다음과 같은 문제가 발생할 수 있습니다.

첫째, 같은 검증 로직이 여러 클래스에서 반복됩니다.

둘째, 검증 기준이 변경되면 관련된 모든 클래스를 수정해야 합니다.

셋째, `int`라는 타입만으로는 해당 값이 길이인지, 나이인지, 수량인지 구분하기 어렵습니다.

넷째, 도형 객체가 자신의 책임뿐 아니라 길이라는 개념의 규칙까지 관리하게 됩니다.

이 문제를 해결하는 방법 중 하나가 **Value Object(값 객체)**입니다.

Value Object를 도입하면 길이를 단순한 숫자가 아니라 하나의 도메인 개념으로 표현할 수 있습니다.

```java
public record Length(int value) {

    public Length {
        if (value <= 0) {
            throw new IllegalArgumentException(
                    "길이는 0보다 커야 합니다."
            );
        }
    }
}
```

이제 도형은 다음과 같이 표현할 수 있습니다.

```java
public record Rectangle(
        Length width,
        Length height
) {
}
```

```java
public record Triangle(
        Length base,
        Length height
) {
}
```

코드에서 다음과 같은 변화가 발생했습니다.

```java
private int width;
```

대신 다음과 같이 작성합니다.

```java
private Length width;
```

단순히 자료형이 바뀐 것처럼 보일 수도 있습니다.

하지만 실제로는 중요한 설계 변화가 일어났습니다.

**길이의 유효성은 Length가 책임지고, 도형은 유효한 길이를 조합하여 자신의 규칙을 표현하는 구조로 바뀐 것입니다.**

이것이 Value Object가 제공하는 중요한 가치입니다.

---

### 개념

#### Value Object란?

Value Object는 객체의 개별적인 식별성이 아니라 **객체가 표현하는 값과 속성에 의해 의미가 결정되는 도메인 객체**입니다.

도메인 주도 설계(Domain-Driven Design, DDD)에서는 객체를 크게 Entity와 Value Object 등의 개념으로 구분합니다.

Entity는 개별적인 식별성을 가집니다.

반면 Value Object는 동일한 값을 가진 객체들을 동등한 것으로 취급할 수 있습니다.

Martin Fowler는 Eric Evans의 DDD 객체 분류를 설명하면서 Value Object를 구성 속성의 조합이 중요한 객체로 소개합니다.

예를 들어 다음 두 객체를 생각해 보겠습니다.

```java
Length width = new Length(10);

Length height = new Length(10);
```

두 객체는 서로 다른 시점에 생성되었습니다.

따라서 서로 다른 객체 인스턴스일 수 있습니다.

하지만 우리가 관심을 가지는 것은 인스턴스가 생성된 위치나 시점이 아닙니다.

두 객체가 표현하는 길이입니다.

```text
width  = 10cm

height = 10cm
```

두 객체는 같은 길이를 표현합니다.

따라서 도메인 관점에서는 동일한 값으로 취급할 수 있어야 합니다.

이것이 Value Object의 핵심입니다.

#### Value Object의 주요 특성

| 특성 | 의미 |
|---|---|
| 개념적 식별성이 없음 | 객체 자체의 고유한 정체성을 추적하지 않음 |
| 값 기반 동등성 | 값이 같으면 동등한 객체로 판단 |
| 불변성 | 생성 이후 관찰 가능한 상태가 변경되지 않도록 설계 |
| 자기 검증 | 자신이 표현하는 값의 유효성을 검증 |
| 도메인 행위 | 값과 관련된 연산이나 판단을 제공할 수 있음 |
| 부작용 없는 연산 지향 | 기존 상태나 외부 상태를 변경하지 않는 연산을 우선 사용 |
| 대체 가능성 | 같은 의미의 값을 가진 객체를 서로 교체해도 도메인 동작이 달라지지 않음 |

여기서 중요한 사실이 있습니다.

**Value Object는 단순히 데이터를 저장하는 객체가 아닙니다.**

도메인에서 사용하는 개념과 해당 개념의 규칙을 함께 표현하는 객체입니다.

---

### Entity와 Value Object의 차이

Value Object를 이해하려면 Entity와 비교하는 것이 좋습니다.

예를 들어 구독 결제 서비스를 생각해 보겠습니다.

두 사용자가 각각 동일한 금액의 구독 상품을 이용하고 있다고 가정하겠습니다.

```text
구독 A

구독 ID : 1001
월 구독료 : 9,900원
```

```text
구독 B

구독 ID : 1002
월 구독료 : 9,900원
```

두 구독의 월 구독료는 같습니다.

하지만 두 구독은 서로 다른 구독입니다.

구독 A를 해지하더라도 구독 B가 해지되어서는 안 됩니다.

구독 A와 구독 B는 서로 다른 식별성을 가지고 있기 때문입니다.

따라서 구독은 Entity로 표현하는 것이 자연스럽습니다.

반면 다음 두 금액은 어떨까요?

```text
금액 A

9,900 KRW
```

```text
금액 B

9,900 KRW
```

동일한 통화와 금액이라면 두 값을 구분할 이유가 없습니다.

이러한 금액은 Value Object로 표현하기 적절합니다.

| 구분 | Entity | Value Object |
|---|---|---|
| 핵심 기준 | 식별성 | 값 |
| 동등성 판단 | 도메인 식별자 중심 | 도메인 값을 구성하는 속성 중심 |
| 상태 변경 | 생명주기 동안 변경될 수 있음 | 일반적으로 새 객체로 교체 |
| 독립적인 생명주기 | 가질 수 있음 | 보통 소유 객체에 종속 |
| 대표 예시 | User, Order, Subscription | Money, Length, Address |
| 주요 관심사 | 동일한 개체를 계속 추적 | 동일한 의미의 값 표현 |

예를 들어 구독의 월 이용료가 변경되더라도 구독 자체가 새로운 구독으로 바뀌는 것은 아닙니다.

```text
Subscription ID: 1001

월 이용료: 9,900원
        |
        v
월 이용료: 12,900원
```

구독의 식별성은 유지됩니다.

반면 기존 금액 객체를 변경하는 대신 새로운 금액 객체로 교체할 수 있습니다.

```text
Subscription
    |
    v
Money(9,900 KRW)
```

변경 이후에는 다음과 같습니다.

```text
Subscription
    |
    v
Money(12,900 KRW)
```

이것이 Entity와 Value Object의 관계를 이해하는 좋은 예시입니다.

---

### 왜 사용하는가?

### 1. 원시 타입만으로 표현할 수 없는 도메인 개념을 나타내기 위해

Java에서는 다음과 같은 원시 타입을 사용할 수 있습니다.

```java
int
long
double
boolean
```

또한 다음과 같은 타입도 자주 사용합니다.

```java
String
BigDecimal
LocalDate
```

이러한 타입은 범용적으로 사용할 수 있다는 장점이 있습니다.

하지만 도메인의 의미를 충분히 표현하지 못할 수 있습니다.

예를 들어 다음 코드를 살펴보겠습니다.

```java
public void createProduct(
        String name,
        int price,
        int quantity
) {
}
```

이 메서드에는 세 개의 매개변수가 있습니다.

그런데 `price`에는 어떤 값이 전달될 수 있을까요?

```java
createProduct("상품A", -1000, 10);
```

Java의 `int` 타입으로는 `-1000`이라는 값이 정상적입니다.

하지만 상품 가격이 음수가 될 수 있는지는 비즈니스 규칙에 따라 판단해야 합니다.

마찬가지로 다음 코드도 컴파일됩니다.

```java
createProduct("상품A", 1000, -10);
```

그러나 수량이 음수인 것이 적절한지는 별도의 검증이 필요합니다.

이처럼 범용 타입이 표현할 수 있는 값의 범위와 도메인에서 허용하는 값의 범위가 다를 수 있습니다.

이를 해결하기 위해 다음과 같은 객체를 정의할 수 있습니다.

```java
public record ProductPrice(long amount) {

    public ProductPrice {
        if (amount < 0) {
            throw new IllegalArgumentException(
                    "상품 가격은 음수가 될 수 없습니다."
            );
        }
    }
}
```

```java
public record Quantity(int value) {

    public Quantity {
        if (value <= 0) {
            throw new IllegalArgumentException(
                    "수량은 0보다 커야 합니다."
            );
        }
    }
}
```

이제 메서드를 다음과 같이 변경할 수 있습니다.

```java
public void createProduct(
        String name,
        ProductPrice price,
        Quantity quantity
) {
}
```

이 구조는 다음과 같은 의미를 가집니다.

```text
String

상품 이름
```

```text
ProductPrice

도메인 규칙을 통과한 상품 가격
```

```text
Quantity

도메인 규칙을 통과한 수량
```

객체를 생성하는 시점에 검증을 수행하므로 이후 로직에서는 해당 값이 유효하다는 전제를 사용할 수 있습니다.

단, 이것은 모든 생성 경로에서 불변식을 지키도록 설계했다는 조건이 필요합니다.

역직렬화, ORM 매핑, 리플렉션 등의 경로에서도 도메인 불변식이 유지되는지 확인해야 합니다.

이처럼 범용 타입을 도메인 의미에 맞는 타입으로 바꾸는 접근은 **Primitive Obsession을 개선하는 방법** 중 하나입니다.

---

### 2. 중복된 검증 로직을 제거하기 위해

다시 도형 예제로 돌아가 보겠습니다.

기존 코드에서는 Rectangle과 Triangle이 각각 길이를 검증했습니다.

```java
if (width <= 0 || height <= 0) {
    throw new IllegalArgumentException();
}
```

```java
if (base <= 0 || height <= 0) {
    throw new IllegalArgumentException();
}
```

그런데 길이에 대한 규칙이 변경되었다고 가정하겠습니다.

예를 들어 해당 서비스에서는 길이의 최댓값을 10,000cm로 제한해야 합니다.

기존 구조에서는 길이를 사용하는 모든 도형의 검증 로직을 수정해야 할 수 있습니다.

반면 Length라는 Value Object를 사용한다면 검증 로직을 한곳에서 관리할 수 있습니다.

```java
public record Length(int centimeters) {

    private static final int MAX_LENGTH = 10_000;

    public Length {
        if (centimeters <= 0) {
            throw new IllegalArgumentException(
                    "길이는 0보다 커야 합니다."
            );
        }

        if (centimeters > MAX_LENGTH) {
            throw new IllegalArgumentException(
                    "길이는 10,000cm를 초과할 수 없습니다."
            );
        }
    }
}
```

이제 Length를 사용하는 객체는 해당 검증을 다시 구현할 필요가 없습니다.

```java
Length width = new Length(100);

Length height = new Length(200);
```

하지만 다음 코드는 예외가 발생합니다.

```java
Length invalid = new Length(20_000);
```

예상 결과는 다음과 같습니다.

```text
IllegalArgumentException:
길이는 10,000cm를 초과할 수 없습니다.
```

검증 책임이 Length에 집중되었습니다.

다만 모든 도메인에서 길이의 최댓값이 10,000cm인 것은 아닙니다.

따라서 이러한 제한은 해당 서비스의 실제 도메인 규칙일 때만 Length에 포함해야 합니다.

---

### 3. 잘못된 상태를 표현하기 어렵게 만들기 위해

Value Object는 유효하지 않은 상태가 만들어지는 것을 제한할 수 있습니다.

다음 코드를 생각해 보겠습니다.

```java
int amount = -5000;
```

Java에서는 정상적인 코드입니다.

하지만 어떤 도메인에서 결제 금액이 반드시 양수여야 한다면 이 값은 유효하지 않습니다.

이를 Value Object로 표현할 수 있습니다.

```java
public record ChargeAmount(long value) {

    public ChargeAmount {
        if (value <= 0) {
            throw new IllegalArgumentException(
                    "청구 금액은 0보다 커야 합니다."
            );
        }
    }
}
```

이제 다음과 같은 객체를 만들 수 없습니다.

```java
new ChargeAmount(-5000);
```

핵심은 객체를 생성한 이후 매번 검증할 필요가 줄어든다는 점입니다.

```text
외부 입력
    |
    v
Value Object 생성
    |
    v
도메인 규칙 검증
    |
    +-- 유효하지 않음 --> 예외
    |
    +-- 유효함
            |
            v
        도메인 로직 수행
```

이 구조는 다음과 같은 설계 원칙과 연결됩니다.

**Make Invalid States Unrepresentable**

즉, 잘못된 상태를 표현하기 어렵도록 타입과 객체를 설계하는 것입니다.

물론 모든 비즈니스 규칙을 하나의 Value Object 생성자에서 검증할 수 있는 것은 아닙니다.

예를 들어 결제 한도가 초과되었는지, 구독이 활성 상태인지 등은 다른 도메인 상태를 확인해야 할 수 있습니다.

이러한 규칙은 해당 도메인의 Entity, Aggregate 또는 Domain Service에서 판단하는 것이 적절할 수 있습니다.

---

### 주요 특징

### 1. 값 기반 동등성(Value Equality)

Value Object의 가장 중요한 특성 중 하나는 값 기반 동등성입니다.

다음 코드를 살펴보겠습니다.

```java
public class Length {

    private final int value;

    public Length(int value) {
        if (value <= 0) {
            throw new IllegalArgumentException();
        }

        this.value = value;
    }
}
```

이제 동일한 길이를 표현하는 두 객체를 생성합니다.

```java
Length width = new Length(10);

Length height = new Length(10);
```

두 객체를 비교하겠습니다.

```java
System.out.println(width == height);
```

결과는 다음과 같습니다.

```text
false
```

서로 다른 인스턴스이기 때문입니다.

그렇다면 `equals()`로 비교하면 어떻게 될까요?

```java
System.out.println(width.equals(height));
```

이 클래스는 `equals()`를 재정의하지 않았습니다.

따라서 `Object.equals()`의 기본 구현이 사용됩니다.

결과는 다음과 같습니다.

```text
false
```

하지만 도메인 관점에서 두 객체가 표현하는 값은 같습니다.

```text
Length(10)

Length(10)
```

따라서 Value Object에서는 값을 기준으로 동등성을 판단하도록 구현해야 합니다.

---

### equals()와 hashCode() 재정의하기

기존 Length 클래스에 `equals()`와 `hashCode()`를 추가하겠습니다.

```java
import java.util.Objects;

public final class Length {

    private final int value;

    public Length(int value) {
        if (value <= 0) {
            throw new IllegalArgumentException(
                    "길이는 0보다 커야 합니다."
            );
        }

        this.value = value;
    }

    public int value() {
        return value;
    }

    @Override
    public boolean equals(Object object) {

        if (this == object) {
            return true;
        }

        if (!(object instanceof Length other)) {
            return false;
        }

        return value == other.value;
    }

    @Override
    public int hashCode() {
        return Objects.hash(value);
    }
}
```

이제 다시 비교하겠습니다.

```java
Length width = new Length(10);

Length height = new Length(10);

System.out.println(width == height);

System.out.println(width.equals(height));
```

실행 결과는 다음과 같습니다.

```text
false
true
```

두 객체는 서로 다른 인스턴스이지만 같은 값을 표현하므로 동등하다고 판단됩니다.

여기서 중요한 차이는 다음과 같습니다.

| 비교 | 기준 | 결과 |
|---|---|---|
| `width == height` | 동일한 참조인지 확인 | false |
| `width.equals(height)` | 값 기반 동등성 확인 | true |

Java에서 참조 타입에 `==`를 사용하면 일반적으로 참조 동일성을 비교합니다.

반면 `equals()`는 클래스가 정의한 동등성 규칙을 따릅니다.

Value Object에서는 도메인이 정의한 값의 동등성을 `equals()`로 표현해야 합니다.

---

### hashCode()도 재정의해야 하는 이유

Value Object에서 `equals()`만 재정의하고 `hashCode()`를 재정의하지 않으면 문제가 발생할 수 있습니다.

예를 들어 다음 코드를 생각해 보겠습니다.

```java
Set<Length> lengths = new HashSet<>();

lengths.add(new Length(10));

lengths.add(new Length(10));
```

도메인 관점에서는 동일한 값이므로 하나만 존재해야 한다고 기대할 수 있습니다.

```java
System.out.println(lengths.size());
```

`equals()`와 `hashCode()`를 올바르게 구현했다면 결과는 다음과 같습니다.

```text
1
```

HashSet은 `hashCode()`와 `equals()`를 활용하여 원소를 관리합니다.

따라서 다음 계약을 반드시 만족해야 합니다.

**`equals()`가 true인 두 객체는 동일한 `hashCode()`를 반환해야 합니다.**

반대로 서로 다른 객체가 동일한 해시코드를 반환할 수는 있습니다.

해시 충돌이 가능하기 때문입니다.

Java의 `Object` 공식 문서에서도 `equals()`를 재정의한다면 일반적으로 `hashCode()`도 함께 재정의해야 한다고 명시합니다.

---

### 2. 불변성(Immutability)

Value Object의 또 다른 중요한 특성은 불변성입니다.

불변 객체는 생성 이후 외부에서 관찰할 수 있는 상태가 변경되지 않는 객체를 의미합니다.

다음 코드를 생각해 보겠습니다.

```java
public class Length {

    private int value;

    public Length(int value) {
        this.value = value;
    }

    public void add(int amount) {
        this.value += amount;
    }
}
```

객체를 생성합니다.

```java
Length length = new Length(10);
```

이후 다음 메서드를 호출합니다.

```java
length.add(5);
```

그러면 Length 객체의 값이 변경됩니다.

```text
Length(10)
    |
    v
Length(15)
```

이 구조는 단순한 클래스에서는 문제가 아닐 수 있습니다.

하지만 Value Object로서는 바람직하지 않습니다.

그 이유를 이해하려면 객체의 식별성과 값의 의미를 구분해야 합니다.

---

### Value Object는 왜 불변이어야 할까?

Value Object는 객체의 고유한 식별성이 아니라 값을 중심으로 의미가 결정됩니다.

예를 들어 다음 객체를 생각해 보겠습니다.

```java
Length length = new Length(10);
```

이 객체는 10이라는 길이를 표현합니다.

그런데 기존 객체의 값을 15로 변경한다면 어떻게 될까요?

```text
기존 객체

10cm
```

```text
값 변경 이후

15cm
```

객체의 참조는 같지만 표현하는 값은 달라졌습니다.

값을 기준으로 동등성을 판단하는 객체가 스스로 자신의 값을 변경하는 것은 여러 문제를 유발할 수 있습니다.

특히 같은 객체를 여러 곳에서 공유하는 경우가 문제입니다.

---

### 공유 참조와 Aliasing 문제

다음 코드를 살펴보겠습니다.

```java
Length width = new Length(10);

Length height = width;
```

두 변수는 동일한 인스턴스를 참조합니다.

```text
width ───┐
         |
         v
      Length(10)
         ^
         |
height ──┘
```

이때 Length가 변경 가능한 객체라면 다음 코드로 문제가 발생할 수 있습니다.

```java
width.add(5);
```

`width`를 통해 객체를 변경했지만 `height` 역시 동일한 객체를 참조하고 있습니다.

따라서 `height`가 표현하는 값까지 변경됩니다.

```text
width ───┐
         |
         v
      Length(15)
         ^
         |
height ──┘
```

이 문제는 Aliasing으로 인해 예상하지 못한 상태 변경이 발생하는 사례입니다.

Value Object를 불변으로 만들면 이러한 위험을 줄일 수 있습니다.

Martin Fowler 역시 Value Object의 불변성이 공유 참조로 인한 예상치 못한 변경 문제를 방지하는 데 중요하다고 설명합니다.

---

### 값을 변경하지 말고 새로운 객체를 반환하기

기존 메서드를 다시 살펴보겠습니다.

```java
public void add(int amount) {
    this.value += amount;
}
```

이 메서드는 기존 객체의 상태를 변경합니다.

Value Object에서는 다음과 같이 설계할 수 있습니다.

```java
public Length add(int amount) {
    return new Length(
            Math.addExact(this.value, amount)
    );
}
```

이제 호출 결과를 확인하겠습니다.

```java
Length original = new Length(10);

Length updated = original.add(5);
```

두 객체는 다음 값을 가집니다.

```text
original = Length(10)

updated  = Length(15)
```

기존 Length는 변경되지 않습니다.

새로운 Length 객체가 만들어집니다.

```text
Length(10)
    |
    | add(5)
    v
Length(15)
```

이러한 구조는 불변성을 유지하면서 값에 대한 연산을 제공할 수 있습니다.

여기서 `Math.addExact()`를 사용하는 이유는 정수 오버플로를 감지하기 위해서입니다.

예를 들어 `int` 범위를 초과하는 연산이 발생하면 `ArithmeticException`이 발생합니다.

다만 오버플로를 감지하는 것과 도메인 최대 길이를 검증하는 것은 별개의 문제입니다.

도메인 상한이 존재한다면 생성자에서 별도로 검증해야 합니다.

---

### 3. final만 사용하면 불변 객체가 될까?

Java에서 불변 객체를 만들 때 `final`을 자주 사용합니다.

```java
public final class Length {

    private final int value;

    public Length(int value) {
        this.value = value;
    }
}
```

이 코드에서 다음 필드는 생성 이후 다시 할당할 수 없습니다.

```java
private final int value;
```

따라서 `int`처럼 원시 타입만 가진 단순한 구조에서는 불변성을 확보하기 쉽습니다.

하지만 참조 타입을 사용하는 경우에는 다릅니다.

다음 코드를 살펴보겠습니다.

```java
public final class Tags {

    private final List<String> values;

    public Tags(List<String> values) {
        this.values = values;
    }

    public List<String> values() {
        return values;
    }
}
```

`values` 필드는 final입니다.

하지만 참조하는 List 객체 자체가 변경될 수 있습니다.

```java
List<String> source = new ArrayList<>();

source.add("Java");

Tags tags = new Tags(source);

source.add("Spring");
```

이제 Tags의 값도 변경되었습니다.

```text
처음

[Java]
```

```text
변경 이후

[Java, Spring]
```

`final`은 참조가 다른 객체로 재할당되는 것을 막을 뿐, 참조 대상 객체의 내부 상태 변경까지 자동으로 막지는 않습니다.

따라서 불변 객체를 설계할 때는 참조하는 객체까지 고려해야 합니다.

---

### 방어적 복사(Defensive Copy)

이 문제는 방어적 복사로 해결할 수 있습니다.

Java의 `record`를 사용해 보겠습니다.

```java
import java.util.List;
import java.util.Objects;

public record Tags(List<String> values) {

    public Tags {
        Objects.requireNonNull(values);

        values = List.copyOf(values);
    }
}
```

이제 원본 리스트를 변경해도 Tags의 값이 함께 변경되지 않습니다.

```java
List<String> source = new ArrayList<>();

source.add("Java");

Tags tags = new Tags(source);

source.add("Spring");

System.out.println(tags.values());
```

실행 결과는 다음과 같습니다.

```text
[Java]
```

`List.copyOf()`는 변경할 수 없는 List를 반환합니다.

또한 원본 List가 이후 변경되더라도 복사된 List에는 영향을 주지 않습니다.

하지만 주의할 점이 있습니다.

**`List.copyOf()`는 깊은 복사를 수행하지 않습니다.**

List의 원소가 변경 가능한 객체라면 원소의 내부 상태가 변경될 수 있습니다.

따라서 깊은 불변성이 필요하다면 원소도 불변 객체로 만들거나 별도의 복사 전략을 사용해야 합니다.

이처럼 Value Object의 불변성은 단순히 필드에 `final`을 붙이는 것보다 넓은 개념입니다.

---

### 4. Value Object는 행위를 가질 수 있을까?

Value Object를 단순히 값을 저장하는 객체로 이해하면 다음과 같이 작성하기 쉽습니다.

```java
public record Length(int value) {
}
```

그리고 값에 대한 연산은 별도의 Service에서 처리합니다.

```java
public class LengthService {

    public int add(Length first, Length second) {
        return first.value() + second.value();
    }
}
```

그런데 길이의 덧셈은 Length 자체가 제공할 수 있는 행위 아닐까요?

다음과 같이 작성할 수 있습니다.

```java
public record Length(int value) {

    public Length {
        if (value <= 0) {
            throw new IllegalArgumentException();
        }
    }

    public Length add(Length other) {
        return new Length(
                Math.addExact(value, other.value)
        );
    }
}
```

이제 다음과 같이 사용할 수 있습니다.

```java
Length first = new Length(10);

Length second = new Length(20);

Length result = first.add(second);
```

결과는 다음과 같습니다.

```text
Length(30)
```

Length는 자신의 값을 더하는 행위를 제공합니다.

이것은 객체지향 설계의 중요한 원칙과 연결됩니다.

**데이터와 그 데이터를 사용하는 도메인 행위를 가능한 한 함께 배치하는 것입니다.**

Value Object는 단순한 데이터 컨테이너가 아닙니다.

자신이 표현하는 도메인 개념에 필요한 행위를 제공할 수 있습니다.

---

### 5. 부작용 없는 행위(Side-Effect-Free Operation)

Value Object의 행위는 가능하면 부작용 없이 설계하는 것이 좋습니다.

부작용이란 메서드 실행이 외부에서 관찰 가능한 상태를 변경하는 것을 의미합니다.

예를 들어 다음 코드를 생각해 보겠습니다.

```java
public Length add(Length other) {

    return new Length(
            Math.addExact(value, other.value)
    );
}
```

이 메서드는 새로운 Length를 반환합니다.

기존 Length 객체를 변경하지 않습니다.

전달받은 다른 Length 객체도 변경하지 않습니다.

외부 저장소나 전역 상태 역시 변경하지 않습니다.

따라서 부작용 없는 연산의 예시로 볼 수 있습니다.

반면 다음 메서드는 다릅니다.

```java
public void addToCounter(AtomicInteger counter) {
    counter.addAndGet(value);
}
```

이 메서드는 Length 자신의 값은 변경하지 않습니다.

하지만 외부에서 전달된 `AtomicInteger`의 상태를 변경합니다.

따라서 부작용이 존재합니다.

두 메서드를 비교하면 다음과 같습니다.

| 메서드 | 자신의 상태 변경 | 외부 상태 변경 | 부작용 없는 연산 |
|---|---|---|---|
| `add()`가 새 객체 반환 | 없음 | 없음 | 해당 |
| `isLongerThan()` | 없음 | 없음 | 해당 |
| `addToCounter()` | 없음 | 있음 | 해당하지 않음 |
| `saveToDatabase()` | 없음 | DB 변경 | 해당하지 않음 |
| `writeToFile()` | 없음 | 파일 변경 | 해당하지 않음 |
| `updateGlobalValue()` | 없음 | 전역 상태 변경 | 해당하지 않음 |

여기서 불변성과 부작용 없는 행위는 구분해야 합니다.

**불변성은 객체 자신의 상태를 변경할 수 없도록 하는 특성입니다.**

**부작용 없는 행위는 객체 자신뿐 아니라 외부의 관찰 가능한 상태도 변경하지 않는 연산을 의미합니다.**

따라서 불변 객체라고 해서 모든 메서드가 자동으로 부작용 없는 것은 아닙니다.

---

### 부작용 없는 행위와 순수 함수의 차이

부작용 없는 행위와 순수 함수는 밀접한 개념이지만 완전히 동일한 것은 아닙니다.

순수 함수는 일반적으로 다음 두 조건을 만족합니다.

첫째, 동일한 입력에 대해 동일한 결과를 반환합니다.

둘째, 외부에서 관찰 가능한 상태를 변경하지 않습니다.

예를 들어 다음 메서드를 생각해 보겠습니다.

```java
public boolean isLongerThan(Length other) {
    return this.value > other.value;
}
```

이 메서드는 현재 객체와 전달받은 객체의 값만 사용합니다.

값이 동일하다면 결과도 동일합니다.

또한 외부 상태를 변경하지 않습니다.

따라서 순수한 연산으로 볼 수 있습니다.

반면 다음 메서드는 어떨까요?

```java
public boolean isExpired() {
    return LocalDate.now().isAfter(expirationDate);
}
```

이 메서드는 객체의 상태를 변경하지 않습니다.

하지만 현재 날짜에 의존합니다.

따라서 호출 시점에 따라 결과가 달라질 수 있습니다.

`LocalDate.now()`를 호출한다고 반드시 상태 변경이라는 부작용이 발생하는 것은 아니지만, 결과가 외부 시간에 의존하기 때문에 순수 함수라고 보기는 어렵습니다.

이런 경우에는 현재 날짜를 외부에서 전달받도록 설계할 수 있습니다.

```java
public boolean isExpired(LocalDate today) {
    return today.isAfter(expirationDate);
}
```

이 방식은 테스트하기도 쉽습니다.

특히 시간과 관련된 도메인 규칙에서는 `Clock` 등을 활용하여 현재 시각에 대한 의존성을 명시적으로 관리하는 것이 좋습니다.

---

### 예제

### 1. Length를 완전한 Value Object로 구현하기

지금까지 살펴본 원칙을 적용해 Length를 구현하겠습니다.

Java 21의 `record`를 사용하겠습니다.

```java
import java.util.Objects;

public record Length(int centimeters) {

    public Length {
        if (centimeters <= 0) {
            throw new IllegalArgumentException(
                    "길이는 0보다 커야 합니다."
            );
        }
    }

    public Length add(Length other) {
        Objects.requireNonNull(other, "other");

        return new Length(
                Math.addExact(
                        this.centimeters,
                        other.centimeters
                )
        );
    }

    public boolean isLongerThan(Length other) {
        Objects.requireNonNull(other, "other");

        return this.centimeters > other.centimeters;
    }

    public boolean isShorterThan(Length other) {
        Objects.requireNonNull(other, "other");

        return this.centimeters < other.centimeters;
    }
}
```

이 객체가 제공하는 특성을 확인해 보겠습니다.

#### 첫 번째 - 자신의 유효성을 검증한다

```java
new Length(-10);
```

예외가 발생합니다.

```text
IllegalArgumentException:
길이는 0보다 커야 합니다.
```

#### 두 번째 - 값 기반 동등성을 제공한다

```java
Length first = new Length(10);

Length second = new Length(10);

System.out.println(first.equals(second));
```

결과는 다음과 같습니다.

```text
true
```

`record`가 값 기반 `equals()`와 `hashCode()`를 생성하기 때문입니다.

#### 세 번째 - 불변성을 유지한다

```java
Length original = new Length(10);

Length result = original.add(new Length(5));
```

기존 객체와 새로운 객체는 다음과 같습니다.

```text
original = Length[centimeters=10]

result   = Length[centimeters=15]
```

기존 객체의 값은 변경되지 않습니다.

#### 네 번째 - 도메인 행위를 제공한다

```java
Length first = new Length(10);

Length second = new Length(20);

System.out.println(first.isShorterThan(second));
```

결과는 다음과 같습니다.

```text
true
```

이 메서드는 다음 코드보다 도메인 의도를 명확하게 표현합니다.

```java
first.centimeters() < second.centimeters()
```

특히 복잡한 도메인에서는 의미 있는 메서드 이름이 코드의 의도를 이해하는 데 도움이 됩니다.

---

### 2. Rectangle과 Triangle에 적용하기

이제 Length를 도형에 적용하겠습니다.

#### Rectangle

```java
import java.util.Objects;

public record Rectangle(
        Length width,
        Length height
) {

    public Rectangle {
        Objects.requireNonNull(width, "width");
        Objects.requireNonNull(height, "height");
    }

    public long areaInSquareCentimeters() {
        return (long) width.centimeters()
                * height.centimeters();
    }
}
```

#### Triangle

```java
import java.util.Objects;

public record Triangle(
        Length base,
        Length height
) {

    public Triangle {
        Objects.requireNonNull(base, "base");
        Objects.requireNonNull(height, "height");
    }

    public double areaInSquareCentimeters() {
        return (double) base.centimeters()
                * height.centimeters()
                / 2;
    }
}
```

이제 다음과 같이 사용할 수 있습니다.

```java
Rectangle rectangle = new Rectangle(
        new Length(10),
        new Length(20)
);

Triangle triangle = new Triangle(
        new Length(10),
        new Length(20)
);
```

각 도형은 자신의 책임에 집중합니다.

Rectangle은 사각형의 면적을 계산합니다.

Triangle은 삼각형의 면적을 계산합니다.

Length는 길이의 유효성과 비교 연산을 담당합니다.

```mermaid
classDiagram
    class Length {
        +int centimeters
        +add(Length) Length
        +isLongerThan(Length) boolean
        +isShorterThan(Length) boolean
    }

    class Rectangle {
        +Length width
        +Length height
        +areaInSquareCentimeters() long
    }

    class Triangle {
        +Length base
        +Length height
        +areaInSquareCentimeters() double
    }

    Rectangle --> Length
    Triangle --> Length
```

이 구조는 단순히 중복 검증을 제거하는 것 이상의 의미가 있습니다.

각 객체가 자신에게 적절한 도메인 책임을 가지도록 설계되었습니다.

---

### 3. Java record는 Value Object일까?

Java에서는 `record`를 사용하여 간결하게 데이터를 표현할 수 있습니다.

예를 들어 다음 코드가 있습니다.

```java
public record Length(int value) {
}
```

Java는 `record`에 대해 다음 요소를 자동으로 생성합니다.

| 구성요소 | 설명 |
|---|---|
| 필드 | 각 컴포넌트에 대응하는 private final 필드 |
| 생성자 | 모든 컴포넌트를 초기화하는 생성자 |
| 접근자 | `value()` 등의 접근 메서드 |
| equals() | 컴포넌트 값 기반 동등성 |
| hashCode() | 컴포넌트에 기반한 해시코드 |
| toString() | 컴포넌트 정보를 표현하는 문자열 |

또한 record 클래스는 암묵적으로 final입니다.

Oracle의 Java 21 공식 문서에서도 record가 생성자와 접근자, `equals()`, `hashCode()` 등을 자동 생성한다고 설명합니다.

따라서 record는 Value Object를 구현하기 좋은 문법입니다.

하지만 다음 문장은 정확하지 않습니다.

> Java record는 모두 Value Object다.

왜 그럴까요?

다음 코드를 살펴보겠습니다.

```java
public record UserResponse(
        Long id,
        String name,
        String email
) {
}
```

이 객체는 API 응답 데이터를 표현하는 DTO입니다.

`record`를 사용했다고 해서 자동으로 DDD의 Value Object가 되는 것은 아닙니다.

반대로 다음 코드를 생각해 보겠습니다.

```java
public record Money(
        BigDecimal amount,
        Currency currency
) {
}
```

이 객체가 금액이라는 도메인 개념을 표현하고, 동등성·불변식·연산 규칙을 적절하게 구현한다면 Value Object로 볼 수 있습니다.

정리하면 다음과 같습니다.

**record는 Java 언어의 구현 수단입니다.**

**Value Object는 도메인 모델링 개념입니다.**

두 개념은 서로 다른 계층에 있습니다.

---

### 4. record도 완전한 불변 객체를 보장하지 않는다

다음 코드를 생각해 보겠습니다.

```java
public record UserTags(List<String> tags) {
}
```

record의 필드는 final입니다.

하지만 다음 코드를 실행할 수 있습니다.

```java
List<String> tags = new ArrayList<>();

tags.add("Java");

UserTags userTags = new UserTags(tags);

tags.add("Spring");
```

record 내부에서 참조하는 List의 내용이 변경됩니다.

따라서 다음 값이 출력됩니다.

```java
System.out.println(userTags.tags());
```

```text
[Java, Spring]
```

이 객체는 깊은 불변성을 가지지 않습니다.

Value Object로 사용하려면 다음과 같이 방어적 복사를 고려해야 합니다.

```java
public record UserTags(List<String> tags) {

    public UserTags {
        Objects.requireNonNull(tags);

        tags = List.copyOf(tags);
    }
}
```

따라서 record를 사용하더라도 다음 사항은 개발자가 직접 설계해야 합니다.

| 항목 | record가 자동으로 해결하는가? |
|---|---|
| 필드의 재할당 방지 | 예 |
| equals/hashCode 생성 | 예 |
| 도메인 유효성 검증 | 아니요 |
| 참조 객체의 깊은 불변성 | 아니요 |
| 도메인 규칙 구현 | 아니요 |
| 부작용 없는 메서드 보장 | 아니요 |

**record는 Value Object의 구현 부담을 줄여주지만, 올바른 도메인 설계를 대신해 주지는 않습니다.**

---

### 5. Java의 LocalDate는 왜 좋은 Value Object 예시일까?

Java의 `LocalDate`는 불변 객체입니다.

다음 코드를 살펴보겠습니다.

```java
LocalDate date = LocalDate.of(
        2026,
        12,
        31
);
```

이후 다음 메서드를 호출하겠습니다.

```java
LocalDate nextDay = date.plusDays(1);
```

결과는 다음과 같습니다.

```text
date    = 2026-12-31

nextDay = 2027-01-01
```

기존 객체는 변경되지 않습니다.

새로운 날짜 객체가 반환됩니다.

또한 동일한 날짜를 표현하는 객체는 값으로 비교할 수 있습니다.

```java
LocalDate first = LocalDate.of(2026, 12, 31);

LocalDate second = LocalDate.of(2026, 12, 31);

System.out.println(first.equals(second));
```

실행 결과는 다음과 같습니다.

```text
true
```

여기서 `LocalDate`는 날짜라는 값을 표현합니다.

각 인스턴스의 개별적인 식별성을 추적하지 않습니다.

동일한 날짜라면 서로 대체할 수 있습니다.

Oracle의 Java 21 API 문서에서도 `LocalDate`를 불변이면서 스레드 안전한 **value-based class**로 명시합니다.

---

### Java의 value-based class와 DDD의 Value Object는 같을까?

두 개념은 상당히 유사하지만 완전히 같은 것은 아닙니다.

Java의 value-based class는 Java API에서 값 중심으로 취급해야 하는 클래스를 설명하는 용어입니다.

주요 특징은 다음과 같습니다.

동등한 값을 가진 인스턴스는 서로 대체할 수 있어야 합니다.

객체의 참조 동일성에 의존해서는 안 됩니다.

`equals()`를 통해 값의 동등성을 비교해야 합니다.

동일한 값을 가진 객체를 동기화 락으로 사용하는 등의 식별성 의존 동작을 피해야 합니다.

Oracle의 공식 문서에서도 value-based 객체의 참조 동일성에 의존하는 사용을 피하도록 안내합니다.

반면 DDD의 Value Object는 도메인 모델링 관점에서 정의됩니다.

예를 들어 다음과 같은 개념입니다.

```text
Money

Length

Address

DateRange

EmailAddress
```

이들은 각각 도메인에서 의미를 가진 값을 표현합니다.

따라서 Java의 value-based class는 Value Object를 이해하는 좋은 참고 사례이지만, 두 용어를 완전히 같은 개념으로 취급하는 것은 적절하지 않습니다.

---

### 6. BigDecimal은 왜 주의해야 할까?

금융이나 결제 도메인에서는 `BigDecimal`을 자주 사용합니다.

그런데 `BigDecimal`에는 주의해야 할 동등성 문제가 있습니다.

다음 코드를 살펴보겠습니다.

```java
BigDecimal first = new BigDecimal("10.0");

BigDecimal second = new BigDecimal("10.00");
```

두 값은 수학적으로 같습니다.

하지만 다음 결과를 확인해 보겠습니다.

```java
System.out.println(first.equals(second));
```

```text
false
```

왜 그럴까요?

`BigDecimal.equals()`는 숫자의 값뿐 아니라 `scale`까지 고려하기 때문입니다.

```text
10.0

scale = 1
```

```text
10.00

scale = 2
```

반면 다음 비교는 다르게 동작합니다.

```java
System.out.println(
        first.compareTo(second)
);
```

결과는 다음과 같습니다.

```text
0
```

수치상 동일하기 때문입니다.

Oracle의 `BigDecimal` 공식 문서에서도 `equals()`와 `compareTo()`의 차이를 명시적으로 설명합니다.

| 비교 | 결과 | 이유 |
|---|---|---|
| `new BigDecimal("10.0").equals(new BigDecimal("10.00"))` | false | scale이 다름 |
| `new BigDecimal("10.0").compareTo(new BigDecimal("10.00"))` | 0 | 수치상 동일 |
| `BigDecimal.valueOf(10).equals(BigDecimal.valueOf(10))` | true | 값과 scale이 동일 |

이 차이는 Money Value Object를 설계할 때 중요합니다.

---

### 7. Money Value Object 설계하기

이번에는 실제 결제 도메인에서 사용할 수 있는 Money를 구현하겠습니다.

금액은 단순한 숫자가 아닙니다.

다음 두 금액을 생각해 보겠습니다.

```text
100 USD

100 KRW
```

숫자는 같습니다.

하지만 서로 다른 금액입니다.

통화가 다르기 때문입니다.

따라서 Money는 금액과 통화를 함께 표현할 수 있어야 합니다.

또한 금액 계산 시 같은 통화인지 확인해야 합니다.

```java
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Currency;
import java.util.Objects;

public record Money(
        BigDecimal amount,
        Currency currency
) {

    public Money {
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(currency, "currency");

        int scale = currency.getDefaultFractionDigits();

        if (scale < 0) {
            throw new IllegalArgumentException(
                    "지원하지 않는 통화 단위입니다."
            );
        }

        amount = amount.setScale(
                scale,
                RoundingMode.UNNECESSARY
        );
    }

    public Money add(Money other) {
        validateSameCurrency(other);

        return new Money(
                this.amount.add(other.amount),
                this.currency
        );
    }

    public Money subtract(Money other) {
        validateSameCurrency(other);

        return new Money(
                this.amount.subtract(other.amount),
                this.currency
        );
    }

    public boolean isGreaterThan(Money other) {
        validateSameCurrency(other);

        return this.amount.compareTo(other.amount) > 0;
    }

    private void validateSameCurrency(Money other) {
        Objects.requireNonNull(other, "other");

        if (!this.currency.equals(other.currency)) {
            throw new IllegalArgumentException(
                    "서로 다른 통화는 직접 계산할 수 없습니다."
            );
        }
    }
}
```

이 객체는 여러 도메인 규칙을 표현합니다.

첫째, 금액과 통화는 함께 존재해야 합니다.

둘째, 통화의 기본 소수 자릿수를 기준으로 값을 정규화합니다.

셋째, 서로 다른 통화의 금액을 직접 더하거나 뺄 수 없습니다.

넷째, 기존 Money를 변경하지 않고 새로운 Money를 반환합니다.

다섯째, 값 기반 동등성을 제공합니다.

다만 이 예제는 통화의 기본 소수 자릿수를 그대로 사용하는 단순한 금액 모델입니다.

실제 금융 시스템에서는 통화별 최소 거래 단위, 결제 사업자의 소수점 정책, 정산 정밀도, 환율 계산 정밀도 등이 다를 수 있습니다.

따라서 통화의 기본 소수 자릿수가 곧 모든 금융 계산의 정밀도라고 가정해서는 안 됩니다.

---

### Money의 값 기반 동등성

다음 두 객체를 생성하겠습니다.

```java
Money first = new Money(
        new BigDecimal("10.0"),
        Currency.getInstance("USD")
);

Money second = new Money(
        new BigDecimal("10.00"),
        Currency.getInstance("USD")
);
```

두 객체의 금액은 생성 과정에서 같은 소수 자릿수로 정규화됩니다.

따라서 다음 결과를 확인할 수 있습니다.

```java
System.out.println(first.equals(second));
```

```text
true
```

하지만 서로 다른 통화라면 결과가 달라집니다.

```java
Money usd = new Money(
        new BigDecimal("100"),
        Currency.getInstance("USD")
);

Money krw = new Money(
        new BigDecimal("100"),
        Currency.getInstance("KRW")
);
```

```java
System.out.println(usd.equals(krw));
```

```text
false
```

같은 숫자라도 통화가 다르기 때문입니다.

이것이 도메인에서 정의한 값 기반 동등성입니다.

---

### Money의 연산

다음 코드를 살펴보겠습니다.

```java
Money first = new Money(
        new BigDecimal("10.00"),
        Currency.getInstance("USD")
);

Money second = new Money(
        new BigDecimal("5.00"),
        Currency.getInstance("USD")
);

Money result = first.add(second);
```

결과는 다음과 같습니다.

```text
Money[amount=15.00, currency=USD]
```

기존 객체는 변경되지 않습니다.

```text
first  = 10.00 USD

second = 5.00 USD

result = 15.00 USD
```

반면 서로 다른 통화를 더하려고 하면 예외가 발생합니다.

```java
Money usd = new Money(
        new BigDecimal("10"),
        Currency.getInstance("USD")
);

Money krw = new Money(
        new BigDecimal("1000"),
        Currency.getInstance("KRW")
);

usd.add(krw);
```

예상 결과는 다음과 같습니다.

```text
IllegalArgumentException:
서로 다른 통화는 직접 계산할 수 없습니다.
```

이 검증이 없었다면 서로 다른 통화의 숫자를 단순히 더하는 오류가 발생할 수 있습니다.

Value Object가 이러한 규칙을 책임지도록 하면 도메인 모델의 안전성을 높일 수 있습니다.

---

### 금액은 반드시 양수여야 할까?

여기서 한 가지 중요한 설계 판단이 필요합니다.

다음과 같은 Money가 있다고 가정하겠습니다.

```text
Money(-1000 KRW)
```

이 값은 잘못된 값일까요?

상황에 따라 다릅니다.

상품 가격이나 결제 청구 금액이라면 음수를 허용하지 않을 수 있습니다.

하지만 환불 금액, 정산 조정 금액, 회계상의 차감액이라면 음수도 의미 있는 값일 수 있습니다.

따라서 Money 자체에 무조건 양수 검증을 추가하는 것은 적절하지 않을 수 있습니다.

이 경우 다음과 같이 구분할 수 있습니다.

```text
Money

양수와 음수를 모두 표현할 수 있는 금액
```

```text
ChargeAmount

실제 청구에 사용할 양수 금액
```

```text
RefundAmount

환불 정책에 맞는 금액
```

중요한 것은 모든 숫자를 Value Object로 만드는 것이 아닙니다.

**도메인에서 서로 다른 의미와 규칙을 가진 값을 구분하는 것입니다.**

---

### 구조

### Value Object는 도메인 모델에서 어디에 위치할까?

Value Object는 보통 Entity 또는 Aggregate 내부에서 사용됩니다.

예를 들어 구독 결제 도메인을 생각해 보겠습니다.

```mermaid
classDiagram
    class Subscription {
        +SubscriptionId id
        +Money monthlyFee
        +SubscriptionStatus status
        +changeMonthlyFee(Money)
        +cancel()
    }

    class SubscriptionId {
        +Long value
    }

    class Money {
        +BigDecimal amount
        +Currency currency
        +add(Money) Money
        +subtract(Money) Money
    }

    class SubscriptionStatus {
        <<enumeration>>
        ACTIVE
        CANCELED
    }

    Subscription --> SubscriptionId
    Subscription --> Money
    Subscription --> SubscriptionStatus
```

여기서 Subscription은 Entity입니다.

SubscriptionId는 구독을 식별하기 위한 값을 표현하는 Value Object로 설계할 수 있습니다.

Money는 월 구독료를 표현하는 Value Object입니다.

SubscriptionStatus는 구독 상태를 표현하는 Enum입니다.

이 구조를 Java 코드로 표현하면 다음과 같습니다.

```java
public final class Subscription {

    private final SubscriptionId id;

    private Money monthlyFee;

    private SubscriptionStatus status;

    public Subscription(
            SubscriptionId id,
            Money monthlyFee
    ) {
        this.id = Objects.requireNonNull(id);
        this.monthlyFee = Objects.requireNonNull(monthlyFee);
        this.status = SubscriptionStatus.ACTIVE;
    }

    public void changeMonthlyFee(Money newFee) {
        if (status != SubscriptionStatus.ACTIVE) {
            throw new IllegalStateException(
                    "활성 구독만 요금을 변경할 수 있습니다."
            );
        }

        this.monthlyFee = Objects.requireNonNull(newFee);
    }

    public void cancel() {
        this.status = SubscriptionStatus.CANCELED;
    }
}
```

여기서 중요한 차이가 있습니다.

Subscription은 상태가 변경될 수 있습니다.

```java
subscription.changeMonthlyFee(newFee);
```

하지만 Money의 값은 변경되지 않습니다.

기존 Money를 새로운 Money로 교체합니다.

```text
Subscription
    |
    v
Money(9,900 KRW)
```

변경 이후에는 다음과 같습니다.

```text
Subscription
    |
    v
Money(12,900 KRW)
```

Subscription은 동일한 Entity로 유지됩니다.

반면 월 구독료는 새로운 Value Object로 변경됩니다.

이처럼 Entity의 상태 변경과 Value Object의 불변성은 서로 충돌하지 않습니다.

---

### Value Object가 많아지면 성능 문제가 발생할까?

Value Object는 불변성을 유지하기 위해 새로운 인스턴스를 생성하는 경우가 많습니다.

따라서 객체 생성이 증가할 수 있습니다.

예를 들어 다음 코드가 있습니다.

```java
Money result = first.add(second);
```

기존 Money를 변경하지 않고 새로운 Money 객체를 생성합니다.

하지만 객체를 생성한다는 이유만으로 Value Object 사용을 피할 필요는 없습니다.

현대 JVM은 짧은 생명주기를 가진 객체를 효율적으로 관리할 수 있으며, JIT 컴파일러의 최적화가 적용되는 경우도 있습니다.

다만 모든 객체 생성이 비용 없이 제거되는 것은 아닙니다.

특히 대규모 데이터 처리에서 많은 객체를 생성한다면 실제 성능을 측정할 필요가 있습니다.

중요한 설계 기준은 다음과 같습니다.

**먼저 도메인 규칙과 코드의 정확성을 확보하고, 성능 문제가 실제로 확인되면 측정 결과를 바탕으로 최적화합니다.**

---

### 실무에서의 활용

### 1. Value Object와 DTO의 차이

실무에서는 VO와 DTO라는 용어가 혼용되는 경우가 있습니다.

하지만 DDD 관점에서는 구분하는 것이 좋습니다.

DTO(Data Transfer Object)는 계층이나 시스템 사이에서 데이터를 전달하기 위한 객체입니다.

반면 Value Object는 도메인의 개념과 규칙을 표현하는 객체입니다.

예를 들어 다음 코드를 생각해 보겠습니다.

```java
public record CreateSubscriptionRequest(
        Long userId,
        String planCode,
        BigDecimal amount
) {
}
```

이 객체는 API 요청 데이터를 전달하기 위한 DTO입니다.

반면 다음 객체는 도메인 Value Object입니다.

```java
public record Money(
        BigDecimal amount,
        Currency currency
) {
}
```

두 객체 모두 record를 사용할 수 있습니다.

하지만 역할이 다릅니다.

| 구분 | DTO | Value Object |
|---|---|---|
| 주요 목적 | 데이터 전달 | 도메인 개념 표현 |
| 주요 관심사 | 직렬화, API 계약, 계층 간 전달 | 값의 의미, 불변식, 동등성 |
| 도메인 행위 | 일반적으로 최소화 | 포함할 수 있음 |
| 유효성 검증 | 입력 형식 검증 중심 | 도메인 규칙 보장 |
| 동등성 | 요구사항에 따라 결정 | 값 기반 동등성 |
| 대표 예시 | CreateOrderRequest | Money, Quantity |

DTO에서도 유효성 검증을 수행할 수 있습니다.

예를 들어 다음과 같이 작성할 수 있습니다.

```java
public record CreateSubscriptionRequest(

        @NotNull
        Long userId,

        @NotBlank
        String planCode,

        @NotNull
        @DecimalMin("0.01")
        BigDecimal amount

) {
}
```

이것은 외부 요청의 형식을 검증하는 역할을 합니다.

반면 도메인 Value Object는 자신의 불변식을 보장합니다.

두 검증은 서로 대체 관계가 아닙니다.

**외부 입력 검증과 도메인 불변식 검증은 함께 사용할 수 있습니다.**

---

### 2. Value Object와 JavaBean의 차이

JavaBean은 Java에서 특정한 관례를 따르는 객체를 의미합니다.

일반적으로 다음과 같은 특징을 가집니다.

- 기본 생성자
- Getter
- Setter
- 프로퍼티 접근 규칙

예를 들어 다음과 같습니다.

```java
public class UserBean {

    private String name;

    public UserBean() {
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }
}
```

JavaBean은 데이터 바인딩이나 프레임워크 연동 등에 유용합니다.

하지만 일반적인 Setter 기반 객체는 변경 가능한 구조를 가집니다.

반면 Value Object는 불변성을 지향합니다.

따라서 JavaBean과 Value Object는 서로 다른 목적의 개념입니다.

다만 JavaBean 스타일의 접근자를 제공하면서도 외부에서 변경할 수 없는 객체를 설계하는 것은 가능합니다.

핵심은 명명 관례가 아니라 도메인에서 객체가 어떤 의미를 가지는지입니다.

---

### 3. JPA의 @Embeddable과 Value Object

Spring Boot에서 JPA를 사용하는 경우 Value Object를 어떻게 저장해야 할까요?

예를 들어 다음 도메인 구조가 있다고 가정하겠습니다.

```text
Subscription

ID

MonthlyFee
```

월 구독료는 Money라는 Value Object입니다.

```java
public record Money(
        BigDecimal amount,
        Currency currency
) {
}
```

그런데 DB 테이블은 일반적으로 다음과 같이 구성될 수 있습니다.

```text
subscription

id

monthly_fee_amount

monthly_fee_currency
```

즉, Money가 하나의 객체이더라도 DB에서는 여러 컬럼으로 저장될 수 있습니다.

이때 JPA의 `@Embeddable`을 활용할 수 있습니다.

---

### @Embeddable을 이용한 매핑

다음 코드를 생각해 보겠습니다.

```java
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.math.BigDecimal;
import java.util.Currency;

@Embeddable
public class MoneyEmbeddable {

    @Column(precision = 19, scale = 2)
    private BigDecimal amount;

    @Column(length = 3)
    private String currency;

    protected MoneyEmbeddable() {
    }

    public MoneyEmbeddable(Money money) {
        this.amount = money.amount();
        this.currency = money.currency().getCurrencyCode();
    }

    public Money toDomain() {
        return new Money(
                amount,
                Currency.getInstance(currency)
        );
    }
}
```

이 객체는 도메인 Money와 DB 매핑 사이의 변환을 담당합니다.

Entity에서는 다음과 같이 사용할 수 있습니다.

```java
import jakarta.persistence.*;

@Entity
@Table(name = "subscription")
public class SubscriptionJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Embedded
    @AttributeOverrides({
            @AttributeOverride(
                    name = "amount",
                    column = @Column(
                            name = "monthly_fee_amount",
                            precision = 19,
                            scale = 2
                    )
            ),
            @AttributeOverride(
                    name = "currency",
                    column = @Column(
                            name = "monthly_fee_currency",
                            length = 3
                    )
            )
    })
    private MoneyEmbeddable monthlyFee;

    protected SubscriptionJpaEntity() {
    }

    public SubscriptionJpaEntity(Money money) {
        this.monthlyFee = new MoneyEmbeddable(money);
    }

    public Money monthlyFee() {
        return monthlyFee.toDomain();
    }
}
```

개념적인 저장 구조는 다음과 같습니다.

```text
Java

SubscriptionJpaEntity
        |
        v
MoneyEmbeddable
        |
        +-- amount
        |
        +-- currency
```

```text
Database

subscription
----------------------------
id
monthly_fee_amount
monthly_fee_currency
```

여기서 중요한 점은 `MoneyEmbeddable`이 JPA 매핑을 위한 객체라는 것입니다.

이 예제에서는 도메인의 불변 Value Object와 ORM 매핑 객체를 구분했습니다.

일반적인 JPA 클래스 기반 Embeddable은 기본 생성자와 ORM의 필드 접근을 고려해야 합니다.

따라서 도메인의 불변성을 엄격하게 유지하려는 경우 영속성 모델과 도메인 모델을 분리하는 전략도 고려할 수 있습니다.

---

### JPA의 Embeddable은 모두 Value Object일까?

그렇지는 않습니다.

`@Embeddable`은 JPA의 영속성 매핑 기능입니다.

반면 DDD Value Object는 도메인 모델링 개념입니다.

두 개념은 잘 어울리지만 반드시 동일하지는 않습니다.

예를 들어 단순히 여러 DB 컬럼을 묶기 위해 `@Embeddable`을 사용할 수도 있습니다.

그 객체가 도메인에서 특별한 의미를 가지지 않는다면 DDD Value Object라고 부를 필요는 없습니다.

반대로 도메인 Value Object가 반드시 `@Embeddable`이어야 하는 것도 아닙니다.

Value Object는 다음과 같은 방식으로도 저장할 수 있습니다.

| 저장 방식 | 특징 |
|---|---|
| `@Embeddable` | 여러 컬럼을 하나의 객체로 매핑 |
| `AttributeConverter` | 객체를 단일 DB 컬럼과 변환 |
| 별도 영속성 모델 | 도메인과 DB 매핑을 분리 |
| JSON 컬럼 | 복합 값을 JSON 형태로 저장 |
| 직접 JDBC 매핑 | SQL 결과를 도메인 객체로 변환 |

어떤 방식을 사용할지는 값의 구조와 조회 패턴, 도메인 모델의 독립성, ORM 제약에 따라 결정해야 합니다.

---

### JPA에서 record를 @Embeddable로 사용할 수 있을까?

이 부분은 버전에 따라 차이가 있습니다.

기존 JPA 환경에서는 기본 생성자와 변경 가능한 필드 등의 제약 때문에 record를 Embeddable로 직접 사용하기 어려웠습니다.

하지만 **Jakarta Persistence 3.2에서는 Java record를 Embeddable로 사용할 수 있도록 명세에 추가했습니다.**

Hibernate 역시 관련 지원을 제공해 왔습니다.

다만 실제 사용 가능 여부와 매핑 방식은 Jakarta Persistence 버전과 Hibernate 버전에 영향을 받습니다.

따라서 Spring Boot 프로젝트에서 record 기반 Embeddable을 사용하려면 실제 프로젝트의 ORM 버전을 확인해야 합니다.

여기서도 중요한 점은 같습니다.

**Java record로 ORM 매핑이 가능하다는 사실과 해당 객체가 DDD Value Object로 적절하게 설계되었다는 사실은 별개입니다.**

---

### 4. Value Object를 캐시 키로 사용할 때의 장점

Value Object는 값 기반 동등성과 불변성을 제공하므로 캐시 키로 사용하기 적절한 경우가 많습니다.

예를 들어 다음과 같은 코드를 생각해 보겠습니다.

```java
Map<Money, String> cache = new HashMap<>();
```

값을 저장합니다.

```java
Money key = new Money(
        new BigDecimal("10.00"),
        Currency.getInstance("USD")
);

cache.put(key, "cached-value");
```

이후 동일한 값을 가진 다른 Money를 생성합니다.

```java
Money anotherKey = new Money(
        new BigDecimal("10.0"),
        Currency.getInstance("USD")
);
```

두 객체는 동등합니다.

따라서 다음 코드로 같은 값을 조회할 수 있습니다.

```java
System.out.println(cache.get(anotherKey));
```

결과는 다음과 같습니다.

```text
cached-value
```

이는 Money의 값 기반 동등성이 올바르게 구현되었기 때문입니다.

하지만 다음과 같은 점도 중요합니다.

캐시 키에 사용하는 객체의 값이 변경되면 해시 기반 컬렉션에서 문제가 발생할 수 있습니다.

따라서 불변 Value Object는 이러한 문제를 줄이는 데 도움이 됩니다.

다만 분산 캐시인 Redis에서는 Java 객체의 `hashCode()`만으로 캐시 키를 구성해서는 안 됩니다.

서비스 간 일관되게 사용할 수 있는 명시적인 직렬화 규칙을 설계해야 합니다.

예를 들어 다음과 같습니다.

```text
money:USD:10.00
```

즉, Java 내부의 값 기반 동등성과 분산 시스템의 키 표현은 서로 구분해야 합니다.

---

### 5. Value Object를 도입하면 동시성 문제도 해결될까?

불변 객체는 공유 상태 변경 문제를 줄이는 데 도움이 됩니다.

예를 들어 여러 스레드가 동일한 Length를 참조하더라도 Length 자체를 변경할 수 없다면 해당 객체의 상태 변경으로 인한 경쟁 조건은 발생하지 않습니다.

```text
Thread A ───┐
            |
            v
         Length(10)
            ^
            |
Thread B ───┘
```

하지만 Value Object가 불변이라는 이유만으로 모든 동시성 문제가 해결되는 것은 아닙니다.

예를 들어 다음 작업을 생각해 보겠습니다.

```text
구독 요금 조회

새로운 Money 생성

Subscription의 monthlyFee 변경
```

여러 스레드가 동시에 Subscription의 금액을 변경한다면 Entity의 상태에 대한 동시성 문제가 발생할 수 있습니다.

따라서 다음을 구분해야 합니다.

**Value Object의 불변성은 값 객체 자체의 변경 위험을 줄입니다.**

**Entity의 동시성 제어는 별도의 트랜잭션, 락, 버전 관리 등이 필요할 수 있습니다.**

Spring Boot와 JPA 환경이라면 다음과 같은 방법을 고려할 수 있습니다.

```java
@Version
private Long version;
```

낙관적 락을 활용하여 동시 변경을 감지할 수 있습니다.

따라서 Value Object는 동시성 문제를 줄이는 데 도움이 되지만 트랜잭션이나 락을 대체하는 기술은 아닙니다.

---

### 6. Value Object의 테스트는 어떻게 작성할까?

Value Object는 일반적으로 외부 인프라 의존성이 적습니다.

따라서 단위 테스트를 작성하기 좋습니다.

다음 Length를 기준으로 테스트하겠습니다.

```java
public record Length(int centimeters) {

    public Length {
        if (centimeters <= 0) {
            throw new IllegalArgumentException();
        }
    }

    public Length add(Length other) {
        return new Length(
                Math.addExact(
                        centimeters,
                        other.centimeters
                )
        );
    }

    public boolean isLongerThan(Length other) {
        return centimeters > other.centimeters;
    }
}
```

JUnit 5와 AssertJ를 사용하겠습니다.

```java
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

class LengthTest {

    @Test
    void 같은_값을_가진_Length는_동등하다() {

        Length first = new Length(10);

        Length second = new Length(10);

        assertThat(first).isEqualTo(second);
        assertThat(first.hashCode())
                .isEqualTo(second.hashCode());
    }

    @Test
    void 길이는_0보다_커야_한다() {

        assertThatThrownBy(() -> new Length(0))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> new Length(-1))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void 길이를_더하면_새로운_객체를_반환한다() {

        Length first = new Length(10);

        Length second = new Length(5);

        Length result = first.add(second);

        assertThat(result).isEqualTo(new Length(15));

        assertThat(first).isEqualTo(new Length(10));

        assertThat(second).isEqualTo(new Length(5));
    }

    @Test
    void 다른_Length보다_긴지_판단할_수_있다() {

        Length first = new Length(20);

        Length second = new Length(10);

        assertThat(first.isLongerThan(second)).isTrue();
    }

    @Test
    void 정수_오버플로가_발생하면_예외를_던진다() {

        Length first = new Length(Integer.MAX_VALUE);

        Length second = new Length(1);

        assertThatThrownBy(() -> first.add(second))
                .isInstanceOf(ArithmeticException.class);
    }
}
```

이 테스트는 다음을 검증합니다.

| 검증 항목 | 목적 |
|---|---|
| 동등성 | 값 기반 equals/hashCode 확인 |
| 생성자 검증 | 도메인 불변식 확인 |
| 새로운 객체 반환 | 불변성 확인 |
| 비교 메서드 | 도메인 행위 확인 |
| 오버플로 | 잘못된 산술 결과 방지 |

Value Object는 이러한 규칙을 한곳에서 검증할 수 있다는 장점이 있습니다.

---

### 7. Value Object 설계에서 주의해야 할 12가지

실무에서 Value Object를 도입할 때는 단순히 모든 원시 타입을 클래스로 변경하는 것보다 다음 사항을 고려하는 것이 좋습니다.

#### 첫 번째 - 도메인에서 실제로 의미 있는 개념인지 확인한다

모든 `String`과 `int`를 Value Object로 만들 필요는 없습니다.

별도의 규칙과 의미가 있는 개념부터 Value Object로 분리하는 것이 좋습니다.

예를 들어 EmailAddress, Money, Quantity는 좋은 후보가 될 수 있습니다.

하지만 단순히 메서드 내부에서 사용하는 반복 횟수까지 Value Object로 만들 필요는 없을 수 있습니다.

#### 두 번째 - 생성 시점에 불변식을 검증한다

Value Object는 가능한 한 유효하지 않은 상태로 생성되지 않도록 설계합니다.

```java
public record Quantity(int value) {

    public Quantity {
        if (value <= 0) {
            throw new IllegalArgumentException();
        }
    }
}
```

검증 책임이 객체 내부에 있으므로 다른 계층에서 동일한 검증을 반복할 필요가 줄어듭니다.

#### 세 번째 - 값의 동등성 기준을 명확하게 정의한다

Money에서는 금액뿐 아니라 통화도 동등성에 포함되어야 합니다.

Address에서는 어떤 속성을 기준으로 같은 주소라고 판단할지 정해야 합니다.

단순히 모든 필드를 비교하는 것이 항상 올바른 것은 아닙니다.

도메인에서 어떤 값들이 동일한 의미를 가지는지 먼저 결정해야 합니다.

#### 네 번째 - equals()와 hashCode()의 계약을 지킨다

같은 값을 가진 객체는 같은 해시코드를 가져야 합니다.

특히 HashMap이나 HashSet에서 사용한다면 중요합니다.

#### 다섯 번째 - 참조 타입의 깊은 불변성을 고려한다

`final` 필드만으로 완전한 불변성이 보장되지 않습니다.

List, Map, 배열 및 변경 가능한 객체를 포함한다면 방어적 복사 등을 고려해야 합니다.

#### 여섯 번째 - 기존 값을 변경하지 않고 새로운 값을 반환한다

다음과 같은 형태를 지향합니다.

```java
Money result = first.add(second);
```

기존 객체를 변경하지 않고 새로운 객체를 반환합니다.

#### 일곱 번째 - 값과 관련된 도메인 행위를 포함한다

Value Object는 단순히 Getter만 제공하는 객체일 필요가 없습니다.

다음과 같은 메서드를 포함할 수 있습니다.

```java
money.add(other)
```

```java
length.isLongerThan(other)
```

```java
dateRange.contains(date)
```

이러한 메서드는 도메인의 의미를 명확하게 표현합니다.

#### 여덟 번째 - 외부 시스템 접근 책임을 넣지 않는다

Value Object가 직접 Repository나 외부 API를 호출하도록 만드는 것은 일반적으로 바람직하지 않습니다.

Value Object의 책임은 자신이 표현하는 값과 관련된 규칙에 집중하는 것이 좋습니다.

#### 아홉 번째 - 도메인 규칙과 입력 형식 검증을 구분한다

DTO의 Bean Validation과 Value Object의 불변식 검증은 서로 다른 목적을 가집니다.

외부 요청 형식은 Controller와 DTO에서 검증하고, 도메인 값의 유효성은 Value Object가 보장하도록 구성할 수 있습니다.

#### 열 번째 - ORM의 제약을 도메인 모델에 무조건 반영하지 않는다

JPA가 기본 생성자를 요구한다고 해서 모든 도메인 Value Object에 변경 가능한 필드를 추가할 필요는 없습니다.

필요하다면 별도의 영속성 모델이나 Converter를 사용하여 도메인의 불변성을 유지할 수 있습니다.

#### 열한 번째 - 데이터 직렬화 규칙을 고려한다

Money 같은 객체는 API와 DB, 메시징 시스템에서 서로 다른 방식으로 표현될 수 있습니다.

예를 들어 다음 정보가 필요할 수 있습니다.

```text
amount

currency
```

분산 시스템에서는 값의 정규화와 직렬화 형식을 일관되게 유지해야 합니다.

#### 열두 번째 - 모든 도메인 개념에 Value Object를 적용하려 하지 않는다

Value Object는 효과적인 설계 도구이지만 모든 문제의 해결책은 아닙니다.

객체가 독립적인 식별성을 가지고 생명주기 동안 추적되어야 한다면 Entity가 적절할 수 있습니다.

외부 시스템에 데이터를 전달하는 것이 목적이라면 DTO가 적절할 수 있습니다.

따라서 **어떤 패턴을 적용할 것인지보다 먼저 해당 객체가 어떤 도메인 개념을 표현하는지 이해해야 합니다.**

---

### Value Object 설계 시 자주 발생하는 오해

| 오해 | 정확한 이해 |
|---|---|
| VO는 데이터를 저장하는 객체다 | 도메인 개념과 규칙을 표현하는 객체다 |
| VO는 메서드가 없어야 한다 | 값과 관련된 행위를 가질 수 있다 |
| VO는 반드시 record여야 한다 | 일반 클래스로도 구현할 수 있다 |
| record는 모두 VO다 | record는 Java 언어 기능이며 VO는 도메인 개념이다 |
| final 필드만 있으면 완전히 불변이다 | 참조 객체의 내부 상태까지 고려해야 한다 |
| 값이 같으면 `==`가 true다 | 참조 타입에서 `==`는 참조 동일성을 비교한다 |
| equals()만 재정의하면 충분하다 | hashCode()도 일관되게 구현해야 한다 |
| VO는 부작용이 절대 발생할 수 없다 | 개발자가 부작용 없는 행위를 설계해야 한다 |
| VO는 반드시 DB 테이블을 가져야 한다 | 일반적으로 독립적인 영속성 식별성이 필요하지 않다 |
| @Embeddable은 모두 VO다 | ORM 매핑 개념과 도메인 모델링 개념은 다르다 |
| VO를 사용하면 동시성 문제가 모두 해결된다 | 값 객체의 변경 위험은 줄이지만 Entity의 동시성 문제는 별개다 |
| 모든 원시 타입을 VO로 바꿔야 한다 | 의미 있는 규칙과 개념을 중심으로 선택해야 한다 |
| Money는 반드시 양수여야 한다 | 환불·정산 등 도메인에 따라 음수가 의미 있을 수 있다 |
| BigDecimal의 숫자가 같으면 equals()도 true다 | scale 차이로 false가 될 수 있다 |
| VO는 항상 불변식을 생성자에서 모두 검증할 수 있다 | 외부 상태에 의존하는 규칙은 다른 도메인 객체에서 검증해야 할 수 있다 |

---

### 정리

Value Object는 DDD에서 중요한 도메인 모델링 개념입니다.

일반적인 Entity가 식별성을 중심으로 정의된다면 Value Object는 값을 중심으로 정의됩니다.

예를 들어 동일한 값을 가진 두 Length 객체는 서로 다른 인스턴스이더라도 동등한 값으로 취급할 수 있습니다.

```java
Length first = new Length(10);

Length second = new Length(10);
```

이때 중요한 것은 두 객체가 서로 다른 메모리 주소에 존재한다는 사실이 아닙니다.

둘 다 길이 10이라는 동일한 도메인 값을 표현한다는 점입니다.

따라서 Value Object는 값 기반 동등성을 제공해야 합니다.

Java에서는 `equals()`와 `hashCode()`를 올바르게 구현하여 이를 표현할 수 있습니다.

또한 Value Object는 불변성을 유지하도록 설계하는 것이 좋습니다.

값을 변경해야 한다면 기존 객체의 상태를 수정하는 대신 새로운 Value Object를 생성합니다.

```java
Length original = new Length(10);

Length result = original.add(new Length(5));
```

이후 두 객체는 다음과 같습니다.

```text
original = 10

result = 15
```

이러한 구조는 공유 참조로 인한 예상치 못한 상태 변경 문제를 줄여줍니다.

Value Object는 행위를 가질 수도 있습니다.

대표적으로 다음과 같은 메서드를 제공할 수 있습니다.

```java
length.add(other)
```

```java
length.isLongerThan(other)
```

```java
money.subtract(other)
```

이러한 행위는 해당 값이 표현하는 도메인 개념과 밀접한 관련이 있습니다.

다만 가능한 한 부작용 없는 연산으로 설계하는 것이 좋습니다.

외부 데이터베이스를 수정하거나 전역 상태를 변경하는 등의 책임은 Value Object에 두지 않는 것이 일반적입니다.

Java에서는 record를 활용하여 Value Object를 간결하게 구현할 수 있습니다.

record는 필드와 생성자, `equals()`, `hashCode()` 등을 자동으로 생성합니다.

하지만 record가 자동으로 도메인 불변식을 검증하거나 깊은 불변성을 보장하는 것은 아닙니다.

따라서 Value Object를 설계할 때는 객체가 표현하는 의미와 규칙을 먼저 정의해야 합니다.

특히 Spring Boot와 JPA 환경에서는 DDD Value Object와 ORM 매핑 객체를 구분하는 것이 중요합니다.

JPA의 `@Embeddable`은 복합 값을 DB 컬럼에 매핑하는 기술입니다.

반면 Value Object는 도메인 개념을 표현하는 설계 방식입니다.

두 개념은 함께 사용할 수 있지만 반드시 동일하지는 않습니다.

필요하다면 별도의 영속성 객체를 두어 도메인의 불변성을 유지할 수 있습니다.

실무에서 Value Object가 제공하는 가장 큰 가치는 단순히 중복 검증을 제거하거나 클래스의 가독성을 높이는 것에 그치지 않습니다.

**도메인의 의미와 규칙을 객체 자체에 담아 잘못된 값이 시스템 내부로 전달되는 것을 줄이고, 비즈니스 로직이 더욱 명확한 언어로 표현되도록 만든다는 점입니다.**

예를 들어 다음 두 코드를 비교해 보겠습니다.

```java
if (amount1.compareTo(amount2) > 0) {
    // ...
}
```

```java
if (money.isGreaterThan(otherMoney)) {
    // ...
}
```

두 코드가 동일한 결과를 반환할 수 있습니다.

하지만 두 번째 코드는 금액이라는 도메인 개념을 직접 표현합니다.

또한 통화가 다른 경우 비교할 수 없다는 규칙까지 객체 내부에서 보장할 수 있습니다.

이러한 설계는 시스템의 복잡성이 증가할수록 더욱 큰 가치를 제공합니다.

결국 Value Object는 단순히 값 하나를 클래스로 감싸는 것이 아닙니다.

**도메인에서 의미 있는 값을 독립적인 개념으로 만들고, 그 개념의 동등성·불변성·유효성·행위를 하나의 객체에 응집시키는 설계 방식입니다.**

#### 한 줄 요약

**Value Object(VO)는 개별적인 식별성이 아닌 값으로 의미가 결정되는 도메인 객체이며, 값 기반 동등성, 불변성, 도메인 불변식과 부작용 없는 행위를 중심으로 설계한다. Java에서는 record를 활용해 간결하게 구현할 수 있지만 record 자체가 VO를 의미하는 것은 아니며, 실제 도메인의 규칙과 의미를 올바르게 표현하는 것이 가장 중요하다.**

---

### 참고 문서

이번 내용과 관련된 주요 공식 문서와 참고 문헌은 다음과 같습니다.

| 문서 | 주요 내용 |
|---|---|
| Martin Fowler - Value Object | 값 기반 동등성과 불변성 |
| Martin Fowler - Evans Classification | DDD Entity와 Value Object 구분 |
| Oracle Java 21 - Record Classes | record 생성자, equals, hashCode |
| Oracle Java 21 - Value-based Classes | Java의 값 기반 클래스 정의 |
| Oracle Java 21 - LocalDate | 불변성과 value-based class |
| Oracle Java 21 - BigDecimal | equals와 compareTo의 차이 |
| Oracle Java 21 - Object | equals와 hashCode의 계약 |
| Jakarta Persistence 3.2 | Embeddable과 Java record 지원 |
| Hibernate ORM User Guide | Embeddable 매핑 및 영속성 모델 |

관련 문서:

[Martin Fowler - Value Object](https://martinfowler.com/bliki/ValueObject.html?utm_source=chatgpt.com)

[Martin Fowler - Evans Classification](https://martinfowler.com/bliki/EvansClassification.html?utm_source=chatgpt.com)

[Oracle Java 21 - Record Classes](https://docs.oracle.com/en/java/javase/21/language/records.html?utm_source=chatgpt.com)

[Oracle Java 21 - Value-based Classes](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/doc-files/ValueBased.html?utm_source=chatgpt.com)

[Oracle Java 21 - LocalDate](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/LocalDate.html?utm_source=chatgpt.com)

[Oracle Java 21 - BigDecimal](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html?utm_source=chatgpt.com)

[Jakarta Persistence 3.2](https://jakarta.ee/specifications/persistence/3.2/?utm_source=chatgpt.com)

[Hibernate ORM User Guide](https://docs.hibernate.org/stable/orm/userguide/html_single/?utm_source=chatgpt.com)
