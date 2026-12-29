
from datetime import date, timedelta
from statistics import pstdev

LOW_BALANCE_LIMIT_PAISE = 50_000


class UnsortedTransactionsError(ValueError):
    """Raised when transactions are not listed oldest first."""


def compute_features(transactions: list[dict]) -> dict:
    """Turn bank transactions into the features the scoring model uses.

    Each transaction is a dict with date (YYYY-MM-DD), amountPaise (credits positive,
    debits negative), balancePaise and category. Money is always integer paise.

    Every credit (positive amount) counts as income, because Account Aggregator data
    has no reliable categories.

    lowBalanceDays counts every calendar day between the first and last transaction whose
    closing balance (carried forward on days with no transaction) is at or below Rs 500.

    Transactions must be listed oldest first. Dates may repeat (the last one listed for a
    date gives that day's closing balance) but must never go backwards.

    monthlyIncome lists income per calendar month with data (oldest first); a month is
    lean below 75% and peak above 125% of the mean monthly income (only with 3 or more months).
    """

    if not transactions:
        return {
            "avgMonthlyIncomePaise": 0,
            "incomeStability": 0.0,
            "surplusRatio": 0.0,
            "lowBalanceDays": 0,
            "monthlyIncome": [],
            "leanMonths": [],
            "peakMonths": [],
            "seasonalityIndex": 0.0,
        }

    monthly_income: dict[tuple[int, int], int] = {}
    end_of_day_balance: dict[date, int] = {}
    total_debits = 0

    previous_day = None

    for tx in transactions:
        day = date.fromisoformat(tx["date"])

        if previous_day is not None and day < previous_day:
            raise UnsortedTransactionsError(
                f"transactions must be listed oldest first: {day.isoformat()} "
                f"comes after {previous_day.isoformat()}"
            )

        previous_day = day
        month = (day.year, day.month)
        monthly_income.setdefault(month, 0)

        amount = tx["amountPaise"]

        if amount > 0:
            monthly_income[month] += amount
        elif amount < 0:
            total_debits += -amount

        # The last transaction listed for a date gives that day's closing balance.
        end_of_day_balance[day] = tx["balancePaise"]

    months = len(monthly_income)
    total_income = sum(monthly_income.values())
    mean_income = total_income / months

    if mean_income == 0:
        income_stability = 0.0
    else:
        spread = pstdev(list(monthly_income.values()))
        income_stability = 1 - min(1, spread / mean_income)

    if total_income == 0:
        surplus_ratio = 0.0
    else:
        surplus_ratio = max(
            -1.0,
            min(1.0, (total_income - total_debits) / total_income)
        )

    # Walk every calendar day from the first to the last transaction date.
    # A day with no transaction keeps the last known closing balance.
    low_balance_days = 0
    current_day = min(end_of_day_balance)
    last_day = max(end_of_day_balance)
    balance = end_of_day_balance[current_day]

    while current_day <= last_day:
        balance = end_of_day_balance.get(current_day, balance)

        if balance <= LOW_BALANCE_LIMIT_PAISE:
            low_balance_days += 1

        current_day += timedelta(days=1)

    # Seasonality. Sort to ensure the monthly list is oldest first.
    ordered = sorted(monthly_income.items())

    monthly_income_list = [
        {
            "month": f"{year:04d}-{month_number:02d}",
            "incomePaise": income,
        }
        for (year, month_number), income in ordered
    ]

    lean_months: list[str] = []
    peak_months: list[str] = []

    if months >= 3:
        for (year, month_number), income in ordered:
            label = f"{year:04d}-{month_number:02d}"

            # Integer comparisons avoid floating-point rounding.
            if income * months * 4 < total_income * 3:
                lean_months.append(label)
            elif income * months * 4 > total_income * 5:
                peak_months.append(label)

    if total_income == 0:
        seasonality_index = 0.0
    else:
        spread_income = (
            max(monthly_income.values()) - min(monthly_income.values())
        )
        seasonality_index = round(
            spread_income * months / total_income,
            3,
        )

    return {
        "avgMonthlyIncomePaise": total_income // months,
        "incomeStability": income_stability,
        "surplusRatio": surplus_ratio,
        "lowBalanceDays": low_balance_days,
        "monthlyIncome": monthly_income_list,
        "leanMonths": lean_months,
        "peakMonths": peak_months,
        "seasonalityIndex": seasonality_index,
    }
