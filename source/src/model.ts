import { MONTHS, todayIso } from "./constants";
import type {
  AppData,
  Debt,
  DebtPayment,
  Expense,
  MonthData,
  PeriodData,
  PeriodKey,
  SavingsGoal,
  Withdrawal,
  YearData,
} from "./types";

export const makeId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const emptyPeriod = (): PeriodData => ({
  salary: 0,
  extras: [],
  expenses: [],
  savings: 0,
});
export const emptyMonth = (): MonthData => ({
  q1: emptyPeriod(),
  q2: emptyPeriod(),
});

export function createYear(year: number, openingSavings = 0): YearData {
  return {
    year,
    openingSavings: finiteNonNegative(openingSavings),
    months: Array.from({ length: 12 }, emptyMonth),
    withdrawals: [],
    goals: [],
    debts: [],
    budgets: {},
    recurring: [],
  };
}

export function createAppData(year = new Date().getFullYear()): AppData {
  return {
    schemaVersion: 3,
    activeYear: year,
    years: { [year]: createYear(year) },
    customCategories: [],
    settings: {
      currency: "$",
      theme: "system",
      welcomeSeen: false,
      backupReminderDays: 15,
      autoCreateYear: true,
    },
    security: {},
  };
}

export function finiteNonNegative(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function money(value: number, currency = "$"): string {
  const formatted = finiteNonNegative(Math.abs(value)).toLocaleString("es-PA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${value < 0 ? "−" : ""}${currency}${formatted}`;
}

export function periodTotals(period: PeriodData) {
  const extras = period.extras.reduce(
    (sum, item) => sum + finiteNonNegative(item.amount),
    0,
  );
  const expenses = period.expenses.reduce(
    (sum, item) => sum + finiteNonNegative(item.amount),
    0,
  );
  const income = finiteNonNegative(period.salary) + extras;
  const savings = finiteNonNegative(period.savings);
  return {
    salary: finiteNonNegative(period.salary),
    extras,
    expenses,
    income,
    savings,
    available: income - expenses - savings,
  };
}

export function yearTotals(year: YearData) {
  let income = 0;
  let expenses = 0;
  let contributions = 0;
  const byMonth = year.months.map((month) => {
    const q1 = periodTotals(month.q1);
    const q2 = periodTotals(month.q2);
    income += q1.income + q2.income;
    expenses += q1.expenses + q2.expenses;
    contributions += q1.savings + q2.savings;
    return {
      income: q1.income + q2.income,
      expenses: q1.expenses + q2.expenses,
    };
  });
  const withdrawals = year.withdrawals.reduce(
    (sum, item) => sum + finiteNonNegative(item.amount),
    0,
  );
  const savings = Math.max(
    0,
    finiteNonNegative(year.openingSavings) + contributions - withdrawals,
  );
  const goalAllocations = year.goals.reduce(
    (sum, goal) => sum + finiteNonNegative(goal.allocated),
    0,
  );
  return {
    income,
    expenses,
    contributions,
    withdrawals,
    savings,
    available: income - expenses - contributions,
    goalAllocations,
    unallocatedSavings: Math.max(0, savings - goalAllocations),
    byMonth,
  };
}

export function categoryTotals(year: YearData): Record<string, number> {
  const totals: Record<string, number> = {};
  year.months.forEach((month) =>
    ([month.q1, month.q2] as PeriodData[]).forEach((period) => {
      period.expenses.forEach((expense) => {
        totals[expense.categoryId] =
          (totals[expense.categoryId] ?? 0) + finiteNonNegative(expense.amount);
      });
    }),
  );
  return totals;
}

export function periodComparison(
  year: YearData,
  monthIndex: number,
  period: PeriodKey,
) {
  const current = periodTotals(year.months[monthIndex][period]);
  const previousMonthIndex = period === "q1" ? monthIndex - 1 : monthIndex;
  const previousPeriod: PeriodKey = period === "q1" ? "q2" : "q1";
  const previous =
    previousMonthIndex >= 0
      ? periodTotals(year.months[previousMonthIndex][previousPeriod])
      : null;
  return {
    current,
    previous,
    incomeChange:
      previous && previous.income > 0
        ? ((current.income - previous.income) / previous.income) * 100
        : null,
    expenseChange:
      previous && previous.expenses > 0
        ? ((current.expenses - previous.expenses) / previous.expenses) * 100
        : null,
    savingsChange:
      previous && previous.savings > 0
        ? ((current.savings - previous.savings) / previous.savings) * 100
        : null,
  };
}

export function dailySpendingProjection(
  year: YearData,
  monthIndex: number,
  period: PeriodKey,
  now = new Date(),
) {
  const totals = periodTotals(year.months[monthIndex][period]);
  const lastDay = new Date(year.year, monthIndex + 1, 0).getDate();
  const periodStart = period === "q1" ? 1 : 16;
  const periodEnd = period === "q1" ? 15 : lastDay;
  const isCurrent =
    now.getFullYear() === year.year &&
    now.getMonth() === monthIndex &&
    now.getDate() >= periodStart &&
    now.getDate() <= periodEnd;
  const daysRemaining = Math.max(
    1,
    periodEnd - (isCurrent ? now.getDate() : periodStart) + 1,
  );
  return {
    daysRemaining,
    perDay: Math.max(0, totals.available) / daysRemaining,
    available: totals.available,
  };
}

export function goalPlan(goal: SavingsGoal, from = todayIso()) {
  const remaining = Math.max(0, goal.target - goal.allocated);
  if (!goal.deadline)
    return {
      remaining,
      fortnights: null,
      recommended: null,
      status: "Sin fecha límite",
    };
  const fromDate = new Date(`${from}T12:00:00`);
  const deadline = new Date(`${goal.deadline}T12:00:00`);
  const days = Math.ceil(
    (deadline.getTime() - fromDate.getTime()) / 86_400_000,
  );
  const fortnights = Math.max(1, Math.ceil(days / 15));
  const recommended = remaining / fortnights;
  const status =
    remaining <= 0
      ? "Completada"
      : days < 0
        ? "Fecha vencida"
        : days <= 30
          ? "Requiere atención"
          : "En camino";
  return { remaining, fortnights, recommended, status };
}

export function debtProjection(debt: Debt, paymentInput = debt.minimumPayment) {
  const payment = Math.max(0, paymentInput);
  if (debt.balance <= 0) return { months: 0, totalInterest: 0, payment };
  if (payment <= 0) return { months: null, totalInterest: null, payment };
  const monthlyRate = Math.max(0, debt.annualRate) / 1200;
  if (monthlyRate > 0 && payment <= debt.balance * monthlyRate)
    return { months: null, totalInterest: null, payment };
  let balance = debt.balance;
  let totalInterest = 0;
  let months = 0;
  while (balance > 0.005 && months < 600) {
    const interest = balance * monthlyRate;
    totalInterest += interest;
    balance = Math.max(0, balance + interest - payment);
    months += 1;
  }
  return {
    months: months >= 600 ? null : months,
    totalInterest: months >= 600 ? null : totalInterest,
    payment,
  };
}

export function debtStrategies(debts: Debt[]) {
  const active = debts.filter((debt) => debt.balance > 0);
  return {
    snowball: [...active].sort(
      (a, b) => a.balance - b.balance || b.annualRate - a.annualRate,
    ),
    avalanche: [...active].sort(
      (a, b) => b.annualRate - a.annualRate || a.balance - b.balance,
    ),
  };
}

export interface UpcomingCommitment {
  id: string;
  name: string;
  kind: "recurring" | "debt";
  amount: number;
  date: string;
  daysAway: number;
}

function nextOccurrence(dayInput: number, from: Date) {
  const day = Math.max(1, Math.min(31, Math.floor(dayInput)));
  const candidate = new Date(
    from.getFullYear(),
    from.getMonth(),
    Math.min(
      day,
      new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate(),
    ),
    12,
  );
  if (candidate < from) {
    const nextMonthLastDay = new Date(
      from.getFullYear(),
      from.getMonth() + 2,
      0,
    ).getDate();
    return new Date(
      from.getFullYear(),
      from.getMonth() + 1,
      Math.min(day, nextMonthLastDay),
      12,
    );
  }
  return candidate;
}

export function upcomingCommitments(
  year: YearData,
  from = new Date(),
  horizonDays = 30,
): UpcomingCommitment[] {
  const start = new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate(),
    12,
  );
  const items: UpcomingCommitment[] = [];
  year.recurring
    .filter((item) => item.kind === "expense" && item.dueDay)
    .forEach((item) => {
      const date = nextOccurrence(item.dueDay!, start);
      const daysAway = Math.round(
        (date.getTime() - start.getTime()) / 86_400_000,
      );
      if (daysAway <= horizonDays)
        items.push({
          id: item.id,
          name: item.concept,
          kind: "recurring",
          amount: item.amount,
          date: date.toISOString().slice(0, 10),
          daysAway,
        });
    });
  year.debts
    .filter((debt) => debt.balance > 0 && debt.dueDay)
    .forEach((debt) => {
      const date = nextOccurrence(debt.dueDay!, start);
      const daysAway = Math.round(
        (date.getTime() - start.getTime()) / 86_400_000,
      );
      if (daysAway <= horizonDays)
        items.push({
          id: debt.id,
          name: debt.name,
          kind: "debt",
          amount: Math.min(debt.minimumPayment || debt.balance, debt.balance),
          date: date.toISOString().slice(0, 10),
          daysAway,
        });
    });
  return items.sort(
    (a, b) => a.date.localeCompare(b.date) || b.amount - a.amount,
  );
}

export function createDemoData(yearNumber = new Date().getFullYear()): AppData {
  const data = createAppData(yearNumber);
  const year = data.years[String(yearNumber)];
  const month = new Date().getMonth();
  year.months[month].q1.salary = 1250;
  year.months[month].q1.extras.push({
    id: makeId(),
    concept: "Proyecto independiente",
    amount: 180,
    date: `${yearNumber}-${String(month + 1).padStart(2, "0")}-05`,
  });
  year.months[month].q1.expenses.push(
    {
      id: makeId(),
      concept: "Supermercado",
      amount: 215,
      categoryId: "food",
      date: `${yearNumber}-${String(month + 1).padStart(2, "0")}-03`,
    },
    {
      id: makeId(),
      concept: "Transporte",
      amount: 68,
      categoryId: "transport",
      date: `${yearNumber}-${String(month + 1).padStart(2, "0")}-06`,
    },
  );
  year.months[month].q1.savings = 200;
  year.goals.push({
    id: makeId(),
    name: "Fondo de emergencia",
    target: 3000,
    allocated: 800,
    deadline: `${yearNumber + 1}-06-30`,
  });
  year.debts.push({
    id: makeId(),
    name: "Tarjeta principal",
    type: "Tarjeta de crédito",
    balance: 780,
    minimumPayment: 90,
    annualRate: 22,
    dueDay: 20,
    payments: [],
  });
  year.recurring.push({
    id: makeId(),
    kind: "expense",
    concept: "Internet",
    amount: 45,
    categoryId: "services",
    dueDay: 12,
  });
  data.settings.welcomeSeen = true;
  return data;
}

export function addDebtPayment(
  year: YearData,
  debtId: string,
  amountInput: number,
  date: string,
  monthIndex: number,
  period: PeriodKey,
): YearData {
  const amount = finiteNonNegative(amountInput);
  const debt = year.debts.find((item) => item.id === debtId);
  if (!debt) throw new Error("No se encontró la deuda.");
  if (amount <= 0) throw new Error("El pago debe ser mayor que cero.");
  if (amount > debt.balance)
    throw new Error("El pago no puede superar el saldo pendiente.");
  if (monthIndex < 0 || monthIndex > 11)
    throw new Error("El mes del pago no es válido.");

  const paymentId = makeId();
  const expenseId = makeId();
  const payment: DebtPayment = {
    id: paymentId,
    amount,
    date,
    monthIndex,
    period,
    expenseId,
  };
  const expense: Expense = {
    id: expenseId,
    concept: `Pago · ${debt.name}`,
    amount,
    categoryId: "debt",
    date,
    debtId,
    debtPaymentId: paymentId,
  };
  const months = year.months.map((month, index) =>
    index === monthIndex
      ? {
          ...month,
          [period]: {
            ...month[period],
            expenses: [...month[period].expenses, expense],
          },
        }
      : month,
  );
  const debts = year.debts.map((item) =>
    item.id === debtId
      ? {
          ...item,
          balance: Math.max(0, item.balance - amount),
          payments: [...item.payments, payment],
        }
      : item,
  );
  return { ...year, months, debts };
}

export function removeExpense(
  year: YearData,
  monthIndex: number,
  period: PeriodKey,
  expenseId: string,
): YearData {
  const expense = year.months[monthIndex]?.[period].expenses.find(
    (item) => item.id === expenseId,
  );
  if (!expense) return year;
  let debts = year.debts;
  if (expense.debtPaymentId && expense.debtId) {
    debts = debts.map((debt) =>
      debt.id === expense.debtId
        ? {
            ...debt,
            balance: debt.balance + expense.amount,
            payments: debt.payments.filter(
              (payment) => payment.id !== expense.debtPaymentId,
            ),
          }
        : debt,
    );
  }
  const months = year.months.map((month, index) =>
    index === monthIndex
      ? {
          ...month,
          [period]: {
            ...month[period],
            expenses: month[period].expenses.filter(
              (item) => item.id !== expenseId,
            ),
          },
        }
      : month,
  );
  return { ...year, months, debts };
}

export function allocateToGoal(
  year: YearData,
  goalId: string,
  deltaInput: number,
): YearData {
  const goal = year.goals.find((item) => item.id === goalId);
  if (!goal) throw new Error("No se encontró la meta.");
  const delta = Number(deltaInput);
  if (!Number.isFinite(delta) || delta === 0)
    throw new Error("Indica un monto válido.");
  const totals = yearTotals(year);
  if (delta > totals.unallocatedSavings)
    throw new Error("No hay suficiente ahorro libre para esa asignación.");
  const nextAllocated = Math.max(0, goal.allocated + delta);
  return {
    ...year,
    goals: year.goals.map((item) =>
      item.id === goalId ? { ...item, allocated: nextAllocated } : item,
    ),
  };
}

export function withdrawSavings(
  year: YearData,
  concept: string,
  amountInput: number,
  date: string,
  goalId?: string,
): YearData {
  const amount = finiteNonNegative(amountInput);
  if (!concept.trim() || amount <= 0)
    throw new Error("Completa el concepto y el monto.");
  const totals = yearTotals(year);
  if (amount > totals.savings)
    throw new Error("No puedes retirar más de lo ahorrado.");

  let goals = year.goals;
  if (goalId) {
    const goal = goals.find((item) => item.id === goalId);
    if (!goal) throw new Error("No se encontró la meta seleccionada.");
    if (amount > goal.allocated)
      throw new Error("La meta no tiene suficiente dinero asignado.");
    goals = goals.map((item) =>
      item.id === goalId
        ? { ...item, allocated: item.allocated - amount }
        : item,
    );
  } else if (amount > totals.unallocatedSavings) {
    throw new Error(
      "Ese monto está asignado a metas. Elige una meta como origen.",
    );
  }

  const withdrawal: Withdrawal = {
    id: makeId(),
    concept: concept.trim(),
    amount,
    date,
    goalId,
  };
  return { ...year, goals, withdrawals: [...year.withdrawals, withdrawal] };
}

export function startNextYear(data: AppData, carrySavings: boolean): AppData {
  const current = data.years[String(data.activeYear)];
  const nextYearNumber = data.activeYear + 1;
  if (data.years[String(nextYearNumber)])
    return { ...data, activeYear: nextYearNumber };
  const totals = yearTotals(current);
  const next = createYear(nextYearNumber, carrySavings ? totals.savings : 0);
  next.budgets = { ...current.budgets };
  next.recurring = current.recurring.map((item) => ({ ...item }));
  next.goals = current.goals.map((goal) => ({
    ...goal,
    allocated: carrySavings ? goal.allocated : 0,
  }));
  next.debts = current.debts
    .filter((debt) => debt.balance > 0)
    .map((debt) => ({ ...debt, payments: [] }));
  return {
    ...data,
    activeYear: nextYearNumber,
    years: { ...data.years, [nextYearNumber]: next },
  };
}

export function normalizeGoal(goal: Partial<SavingsGoal>): SavingsGoal {
  return {
    id: String(goal.id || makeId()),
    name: String(goal.name || "Meta"),
    target: finiteNonNegative(goal.target),
    allocated: finiteNonNegative(goal.allocated),
    deadline: goal.deadline || undefined,
  };
}

export function monthLabel(index: number) {
  return MONTHS[index] ?? "Mes";
}

export function defaultDateForMonth(
  year: number,
  monthIndex: number,
  period: PeriodKey,
) {
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() === monthIndex)
    return todayIso();
  const day = period === "q1" ? 1 : 16;
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
