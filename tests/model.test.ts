import { describe, expect, it } from "vitest";
import { dailyFinancialQuote } from "../source/src/constants";
import {
  addDebtPayment,
  allocateToGoal,
  createAppData,
  createYear,
  dailySpendingProjection,
  debtProjection,
  debtStrategies,
  goalPlan,
  periodTotals,
  removeExpense,
  startNextYear,
  upcomingCommitments,
  withdrawSavings,
  yearTotals,
} from "../source/src/model";
import {
  createPinRecord,
  decryptBackup,
  encryptBackup,
  verifyPin,
} from "../source/src/security";
import { createBackup, parseBackup } from "../source/src/storage";

describe("cálculos de quincena", () => {
  it("calcula ingresos, gastos, ahorro y disponible", () => {
    const totals = periodTotals({
      salary: 1000,
      extras: [{ id: "i1", concept: "Venta", amount: 200, date: "2026-08-09" }],
      expenses: [
        {
          id: "e1",
          concept: "Mercado",
          amount: 300,
          categoryId: "food",
          date: "2026-08-09",
        },
        {
          id: "e2",
          concept: "Cena",
          amount: 50,
          categoryId: "food",
          date: "2026-08-09",
          shared: { total: 100, percent: 50 },
        },
      ],
      savings: 100,
    });
    expect(totals).toMatchObject({
      income: 1200,
      expenses: 350,
      savings: 100,
      available: 750,
    });
  });
});

describe("pagos de deuda", () => {
  it("reduce la deuda y crea un gasto vinculado", () => {
    const year = createYear(2026);
    year.debts.push({
      id: "d1",
      name: "Visa",
      type: "Tarjeta",
      balance: 500,
      minimumPayment: 50,
      annualRate: 0,
      payments: [],
    });
    const paid = addDebtPayment(year, "d1", 100, "2026-08-09", 7, "q1");
    expect(paid.debts[0].balance).toBe(400);
    expect(paid.months[7].q1.expenses[0]).toMatchObject({
      amount: 100,
      categoryId: "debt",
      debtId: "d1",
    });
    expect(periodTotals(paid.months[7].q1).available).toBe(-100);
  });

  it("restaura la deuda al eliminar el gasto vinculado", () => {
    const year = createYear(2026);
    year.debts.push({
      id: "d1",
      name: "Visa",
      type: "Tarjeta",
      balance: 500,
      minimumPayment: 50,
      annualRate: 0,
      payments: [],
    });
    const paid = addDebtPayment(year, "d1", 100, "2026-08-09", 7, "q1");
    const restored = removeExpense(
      paid,
      7,
      "q1",
      paid.months[7].q1.expenses[0].id,
    );
    expect(restored.debts[0].balance).toBe(500);
    expect(restored.debts[0].payments).toHaveLength(0);
  });
});

describe("metas y retiros", () => {
  it("no permite retirar ahorro comprometido sin elegir una meta", () => {
    const year = createYear(2026);
    year.months[0].q1.savings = 100;
    year.goals.push({ id: "g1", name: "Viaje", target: 100, allocated: 100 });
    expect(() => withdrawSavings(year, "Retiro", 100, "2026-01-10")).toThrow(
      /asignado a metas/i,
    );
  });

  it("reduce la asignación cuando el retiro sale de una meta", () => {
    const year = createYear(2026);
    year.months[0].q1.savings = 100;
    year.goals.push({ id: "g1", name: "Viaje", target: 100, allocated: 100 });
    const withdrawn = withdrawSavings(year, "Viaje", 100, "2026-01-10", "g1");
    expect(withdrawn.goals[0].allocated).toBe(0);
    expect(yearTotals(withdrawn).savings).toBe(0);
    expect(yearTotals(withdrawn).unallocatedSavings).toBe(0);
  });

  it("impide asignar más ahorro del disponible", () => {
    const year = createYear(2026);
    year.months[0].q1.savings = 50;
    year.goals.push({ id: "g1", name: "Viaje", target: 100, allocated: 0 });
    expect(() => allocateToGoal(year, "g1", 60)).toThrow(/suficiente ahorro/i);
  });
});

describe("cambio de año", () => {
  it("conserva ahorro, metas y deuda pendiente sin borrar el año anterior", () => {
    const data = createAppData(2026);
    const year = data.years["2026"];
    year.months[0].q1.savings = 200;
    year.goals.push({ id: "g1", name: "Fondo", target: 500, allocated: 150 });
    year.debts.push({
      id: "d1",
      name: "Visa",
      type: "Tarjeta",
      balance: 300,
      minimumPayment: 40,
      annualRate: 0,
      payments: [],
    });
    const next = startNextYear(data, true);
    expect(next.activeYear).toBe(2027);
    expect(next.years["2026"]).toBe(year);
    expect(next.years["2027"].openingSavings).toBe(200);
    expect(next.years["2027"].goals[0].allocated).toBe(150);
    expect(next.years["2027"].debts[0].balance).toBe(300);
  });
});

describe("respaldo completo", () => {
  it("exporta e importa todos los años sin perder información", () => {
    const data = createAppData(2026);
    data.years["2026"].months[0].q1.salary = 1250;
    const restored = parseBackup(JSON.stringify(createBackup(data)));
    expect(restored).toEqual(data);
  });

  it("rechaza respaldos estructuralmente incompletos", () => {
    const data = createAppData(2026);
    data.years["2026"].months.pop();
    expect(() => parseBackup(JSON.stringify(createBackup(data)))).toThrow(
      /12 meses/i,
    );
  });
});

describe("PIN local", () => {
  it("guarda un derivado seguro y valida únicamente el PIN correcto", async () => {
    const record = await createPinRecord("123456");
    expect(record.hash).not.toContain("123456");
    await expect(verifyPin("123456", record)).resolves.toBe(true);
    await expect(verifyPin("654321", record)).resolves.toBe(false);
  });
});

describe("planificación financiera", () => {
  it("calcula un gasto diario seguro hasta el fin de la quincena", () => {
    const year = createYear(2026);
    year.months[0].q1.salary = 750;
    const projection = dailySpendingProjection(
      year,
      0,
      "q1",
      new Date(2026, 0, 11),
    );
    expect(projection.daysRemaining).toBe(5);
    expect(projection.perDay).toBe(150);
  });

  it("recomienda un aporte quincenal para una meta con fecha", () => {
    const plan = goalPlan(
      {
        id: "g1",
        name: "Viaje",
        target: 600,
        allocated: 300,
        deadline: "2026-02-15",
      },
      "2026-01-01",
    );
    expect(plan.fortnights).toBe(3);
    expect(plan.recommended).toBe(100);
  });

  it("proyecta deudas y ordena bola de nieve y avalancha", () => {
    const lowBalance = {
      id: "d1",
      name: "Pequeña",
      type: "Tarjeta",
      balance: 300,
      minimumPayment: 60,
      annualRate: 10,
      payments: [],
    };
    const highRate = {
      id: "d2",
      name: "Costosa",
      type: "Tarjeta",
      balance: 1000,
      minimumPayment: 100,
      annualRate: 24,
      payments: [],
    };
    expect(debtProjection(highRate).months).toBeGreaterThan(0);
    const strategies = debtStrategies([highRate, lowBalance]);
    expect(strategies.snowball[0].id).toBe("d1");
    expect(strategies.avalanche[0].id).toBe("d2");
  });

  it("crea una agenda con pagos fijos y vencimientos", () => {
    const year = createYear(2026);
    year.recurring.push({
      id: "r1",
      kind: "expense",
      concept: "Internet",
      amount: 45,
      categoryId: "services",
      dueDay: 12,
    });
    year.debts.push({
      id: "d1",
      name: "Visa",
      type: "Tarjeta",
      balance: 500,
      minimumPayment: 50,
      annualRate: 20,
      dueDay: 20,
      payments: [],
    });
    const agenda = upcomingCommitments(year, new Date(2026, 0, 10), 30);
    expect(agenda.map((item) => item.name)).toEqual(["Internet", "Visa"]);
  });
});

describe("respaldo cifrado", () => {
  it("cifra y descifra un respaldo únicamente con la contraseña correcta", async () => {
    const plain = JSON.stringify(createBackup(createAppData(2026)));
    const encrypted = await encryptBackup(plain, "clave-segura");
    expect(encrypted.ciphertext).not.toContain("quinci-2");
    await expect(
      decryptBackup(JSON.stringify(encrypted), "clave-segura"),
    ).resolves.toBe(plain);
    await expect(
      decryptBackup(JSON.stringify(encrypted), "incorrecta"),
    ).rejects.toThrow(/incorrecta|dañado/i);
  });
});

describe("frase financiera diaria", () => {
  it("no repite la frase durante un año completo", () => {
    const quotes = Array.from({ length: 365 }, (_, offset) =>
      dailyFinancialQuote(new Date(2026, 0, 1 + offset)),
    );
    expect(new Set(quotes).size).toBe(365);
  });
});
