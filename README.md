# QuinciAPP 2.0

QuinciAPP 2.0 es una PWA privada para planificar ingresos, gastos, ahorro, metas, pagos y deudas por quincena. Los datos permanecen en el dispositivo y la aplicación funciona sin conexión después de la primera visita.

## Funciones principales

- Cálculo quincenal de ingresos, gastos, ahorro y disponible.
- Proyección de gasto diario seguro y comparación con la quincena anterior.
- Calendario de pagos recurrentes y vencimientos de deuda.
- Metas con fecha, aporte recomendado y estado de progreso.
- Proyección de deudas con interés, tiempo estimado y estrategias bola de nieve y avalancha.
- Historial por años y creación automática del nuevo año.
- Categorías, límites y movimientos recurrentes configurables.
- Respaldo JSON restaurable y respaldo opcional cifrado con AES-GCM.
- PIN local derivado con PBKDF2, búsqueda global, modo demostración y acciones deshacer.
- Frase financiera diaria discreta y diferente cada día.

## Desarrollo

Requisitos: Node.js 24 o compatible.

```bash
npm install
npm run dev
```

Validación completa:

```bash
npm run check
```

Compilar y copiar la versión estática a la raíz:

```bash
npm run publish:root
```

## Datos y compatibilidad

La estructura actual usa `schemaVersion: 3`. Los respaldos de Quinci anteriores con `schemaVersion: 2` pueden importarse y se migran durante la lectura.

El respaldo JSON contiene todos los datos y ajustes. El CSV es únicamente un reporte. Los respaldos cifrados requieren la contraseña original; Quinci no puede recuperarla.

## Privacidad

QuinciAPP 2.0 no requiere cuenta ni envía información financiera a un servidor. El PIN evita miradas casuales, pero no sustituye el bloqueo o cifrado del dispositivo.

## Publicación

El workflow `.github/workflows/pages.yml` ejecuta las pruebas, genera la PWA y publica `dist` en GitHub Pages al actualizar `main`.
