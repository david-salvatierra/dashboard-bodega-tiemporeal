# Dashboard de bodega
🔗 **[Ver demo en vivo](https://david-salvatierra.github.io/dashboard-bodega-tiemporeal/)**Dashboard web de una bodega con **productos reales** del mercado chileno y **movimientos de stock que se generan solos cada día**.

## Problema
El inventario no tiene visibilidad: nadie sabe de un vistazo qué zonas están llenas ni qué productos están por quebrarse.

## Solución
Un recorrido por secciones que se revelan al hacer scroll (y se ocultan al subir), para mostrar una idea a la vez:
1. **Resumen:** 5 KPIs. Al hacer clic en uno, la página baja a su sección.
2. **Ocupación:** barras por zona con límite de 85% y un plano.
3. **Cobertura:** días que aguanta cada producto sin reponer.
4. **Alertas:** histórico diario de quiebres (stock < mínimo) y excesos (stock > máximo) desde que parte la data, más la tabla de hoy.
5. **Tendencia:** stock por categoría en el tiempo.
6. **Despachos:** unidades por día y productos más despachados.

Cada sección trae dos notas: **por qué se mide así** y **cómo mejorarlo**. Los filtros de marca, zona y período (7 o 30 días) quedan fijos arriba y actualizan todo.

## De dónde salen los datos
| Dato | Origen |
|---|---|
| Productos (nombre, marca, código de barras) | Reales, de [Open Food Facts](https://world.openfoodfacts.org) (licencia ODbL) |
| Stock, mínimos, máximos, movimientos | Simulados con `scripts/simular_dia.py` |

Una GitHub Action (`.github/workflows/simular-dia.yml`) corre la simulación todos los días y guarda el resultado en `data/`, así que el historial crece solo.

## Estructura
```
index.html, styles.css, app.js   → dashboard (JS sin frameworks)
lib/chart.umd.min.js             → Chart.js 4.6.3 (MIT), incluido para no depender de un CDN
data/catalogo.json               → productos reales
data/layout.json                 → zonas y capacidad en pallets
data/inventario.csv              → estado actual del stock
data/movimientos.csv             → historial diario (entradas, salidas, stock)
data/notas.json                  → textos "por qué / cómo mejorar" de cada KPI
scripts/simular_dia.py           → simula un día
scripts/actualizar_catalogo.py   → refresca productos desde Open Food Facts
```

## Cómo correrlo
1. Abrir la carpeta en VS Code y usar **Live Server** (con doble clic el navegador bloquea la carga de datos).
2. Simular un día a mano: `python scripts/simular_dia.py`

## Próximos pasos
- Vista 3D del plano con Three.js.
