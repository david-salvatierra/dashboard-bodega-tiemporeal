# Sesión (1:30 h): dashboard con datos que se alimentan solos

## 0:00 – 0:15 · Verlo funcionando
1. Descomprime `proyecto-1-bodega.zip` y abre la carpeta en VS Code.
2. Instala **Live Server** → clic derecho en `index.html` → *Open with Live Server*.
3. Baja con el scroll por cada sección, prueba los filtros de marca, zona y período, y haz clic en un KPI para saltar a su sección.

## 0:15 – 0:40 · Entender los datos
1. `data/catalogo.json`: 16 productos reales (Carozzi, Coca-Cola, Soprole…) sacados de Open Food Facts.
2. `scripts/simular_dia.py`: por cada producto calcula las salidas del día, recibe lo pedido ayer y, si queda bajo el mínimo, a veces pide reposición (por eso aparecen quiebres y excesos).
3. Prueba: `python scripts/simular_dia.py 2026-12-18` y recarga el dashboard. Cambió la fecha y los números.
4. Edita un texto de `data/notas.json` y mira cómo cambia la nota del KPI.

## 0:40 – 1:05 · Subir a GitHub
1. Crea el repo público `dashboard-bodega` (sin README).
2. Sube **todo**, incluida la carpeta oculta `.github` (con *Upload files* arrastra la carpeta completa, o usa `git`).
3. *Settings → Pages* → `Deploy from a branch`, rama `main`, carpeta `/ (root)`.

## 1:05 – 1:30 · Activar la alimentación diaria
1. Pestaña **Actions** → si pide habilitar workflows, acepta.
2. Abre *Simular día de bodega* → **Run workflow**. En 1 minuto debería aparecer un commit "Datos del …".
3. Abre `https://david-salvatierra.github.io/dashboard-bodega/` y verifica que la fecha de arriba sea la de hoy.
4. Desde mañana se actualiza solo a las 08:00 (hora de Chile en verano).

## Al terminar
- [ ] Dashboard corre local
- [ ] Repo publicado en GitHub Pages
- [ ] La Action corrió una vez y dejó un commit
