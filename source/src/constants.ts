import type { Category } from "./types";

export const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "food", name: "Comida", color: "#f97316" },
  { id: "transport", name: "Transporte", color: "#2563eb" },
  { id: "services", name: "Servicios", color: "#0891b2" },
  { id: "housing", name: "Vivienda", color: "#7c3aed" },
  { id: "health", name: "Salud", color: "#db2777" },
  { id: "fun", name: "Entretenimiento", color: "#0f9f8f" },
  { id: "debt", name: "Pago de deuda", color: "#b42318" },
  { id: "unexpected", name: "Imprevisto", color: "#dc2626" },
  { id: "other", name: "Otro", color: "#667085" },
];

export const CURRENCIES = [
  "$",
  "B/.",
  "€",
  "£",
  "Q",
  "L",
  "S/",
  "R$",
  "₡",
  "RD$",
];

export const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
export const currentPeriod = (): "q1" | "q2" =>
  new Date().getDate() <= 15 ? "q1" : "q2";

const FINANCIAL_QUOTES = [
  "Cada decisión pequeña le da dirección a tu dinero.",
  "Ahorrar no es dejar de vivir; es preparar la vida que quieres.",
  "Un presupuesto es permiso para gastar con intención.",
  "La tranquilidad financiera comienza al mirar los números con honestidad.",
  "Tu progreso vale más que la perfección.",
  "Dale un propósito a cada moneda antes de que desaparezca.",
  "La constancia convierte cantidades pequeñas en grandes oportunidades.",
  "Controlar tu dinero es recuperar tiempo y opciones.",
  "Lo importante no es cuánto entra, sino cuánto conservas con intención.",
  "Una quincena ordenada construye un año más tranquilo.",
  "Antes de comprar, recuerda qué meta estás financiando.",
  "Tu yo del futuro agradecerá la decisión consciente de hoy.",
  "El ahorro crece cuando deja de depender de lo que sobra.",
  "Cada deuda reducida es una preocupación menos.",
  "Registrar un gasto es entenderlo, no juzgarlo.",
  "La libertad financiera se practica antes de alcanzarse.",
  "Un buen plan transforma la incertidumbre en próximos pasos.",
  "El dinero bien dirigido puede trabajar para tus prioridades.",
  "Celebra cada avance sin perder de vista el siguiente.",
  "Comprar menos por impulso deja más espacio para elegir.",
  "La claridad de hoy evita el estrés de mañana.",
  "Tus metas necesitan aportes, fechas y paciencia.",
  "Revisar tus finanzas también es una forma de cuidarte.",
  "No necesitas empezar con mucho; necesitas empezar con intención.",
  "El mejor presupuesto es el que puedes mantener.",
  "Ajustar el plan no es fracasar: es responder a la realidad.",
  "Cada pago puntual protege tu próxima oportunidad.",
  "La disciplina financiera amplía tus opciones futuras.",
  "Haz que tu dinero refleje lo que realmente valoras.",
  "Una reserva pequeña puede evitar una deuda grande.",
  "Compararte contigo mismo muestra el progreso que sí importa.",
  "Los números claros permiten decisiones más calmadas.",
  "Planificar una compra también es disfrutarla sin culpa.",
  "Tu fondo de emergencia compra tranquilidad, no cosas.",
  "Gastar conscientemente es tan valioso como ahorrar.",
  "El interés puede trabajar para ti o contra ti: elige la dirección.",
  "Una meta con fecha deja de ser un deseo y se vuelve un plan.",
  "Cada quincena es una nueva oportunidad para corregir el rumbo.",
  "Tu presupuesto debe servirte a ti, no al revés.",
  "La estabilidad se construye con decisiones repetidas, no con suerte.",
  "Reservar primero para tus metas cambia lo que parece posible.",
  "El progreso financiero también se mide en preocupaciones que desaparecen.",
  "Saber cuánto puedes gastar hoy protege lo que quieres mañana.",
  "Un respaldo protege tus datos; un plan protege tus decisiones.",
  "La paciencia también genera rendimiento.",
];

const DAILY_FOCUS = [
  "Enfoque de hoy: claridad.",
  "Enfoque de hoy: constancia.",
  "Enfoque de hoy: intención.",
  "Enfoque de hoy: tranquilidad.",
  "Enfoque de hoy: progreso.",
  "Enfoque de hoy: paciencia.",
  "Enfoque de hoy: prioridades.",
  "Enfoque de hoy: equilibrio.",
  "Enfoque de hoy: futuro.",
];

export function dailyFinancialQuote(date = new Date()) {
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  const safeDay = Math.abs(dayNumber);
  const quote = FINANCIAL_QUOTES[safeDay % FINANCIAL_QUOTES.length];
  const focus =
    DAILY_FOCUS[
      Math.floor(safeDay / FINANCIAL_QUOTES.length) % DAILY_FOCUS.length
    ];
  return `${quote} ${focus}`;
}
