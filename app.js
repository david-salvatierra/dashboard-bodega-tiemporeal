// Dashboard de bodega: productos reales (Open Food Facts) + movimientos simulados día a día.

const COLOR = {
  texto: '#e6e9ef', suave: '#9aa6b8', grilla: 'rgba(255,255,255,.06)', tarjeta: '#243044',
  azul: '#338ced', quiebre: '#c95a4a', exceso: '#a9963c',
  categorias: { pastas: '#338ced', sodas: '#e76624', yogurts: '#00a888' },  // orden fijo, validado
};
const NOMBRE_CATEGORIA = { pastas: 'Pastas', sodas: 'Bebidas', yogurts: 'Yogures' };
const fmt = n => Math.round(n).toLocaleString('es-CL');

// ---------- Datos ----------
function leerCsv(texto) {
  const [cabecera, ...filas] = texto.trim().split(/\r?\n/);
  const campos = cabecera.split(',');
  return filas.map(f => {
    const v = f.split(',');
    const fila = Object.fromEntries(campos.map((c, i) => [c, v[i]]));
    for (const k in fila) if (k !== 'codigo' && fila[k] !== '' && !isNaN(fila[k])) fila[k] = Number(fila[k]);
    return fila;
  });
}

async function cargarDatos() {
  const [layout, catalogo, notas, inv, mov] = await Promise.all([
    fetch('data/layout.json').then(r => r.json()),
    fetch('data/catalogo.json').then(r => r.json()),
    fetch('data/notas.json').then(r => r.json()),
    fetch('data/inventario.csv').then(r => r.text()),
    fetch('data/movimientos.csv').then(r => r.text()),
  ]);
  const categoria = Object.fromEntries(catalogo.productos.map(p => [p.codigo, p.categoria]));
  const inventario = leerCsv(inv).map(i => ({ ...i, categoria: categoria[i.codigo], pallets: Math.ceil(i.stock / i.unid_pallet) }));
  return { layout, catalogo, notas, inventario, movimientos: leerCsv(mov) };
}

// ---------- Filtros ----------
const filtro = { marcas: new Set(), zona: '', dias: 30 };

function aplicarFiltros(d) {
  const productos = d.inventario.filter(i =>
    (filtro.marcas.size === 0 || filtro.marcas.has(i.marca)) && (!filtro.zona || i.zona === filtro.zona));
  const codigos = new Set(productos.map(p => p.codigo));
  const todasFechas = [...new Set(d.movimientos.map(m => m.fecha))].sort();
  const fechas = todasFechas.slice(-filtro.dias);
  const desde = fechas[0];
  const movimientos = d.movimientos.filter(m => codigos.has(m.codigo) && m.fecha >= desde);
  return { productos, movimientos, fechas, hoy: fechas.at(-1) };
}

function calcular(d, f) {
  const porCodigo = Object.fromEntries(d.inventario.map(i => [i.codigo, i]));
  const movHoy = f.movimientos.filter(m => m.fecha === f.hoy);

  const zonas = d.layout.zonas
    .filter(z => !filtro.zona || z.id === filtro.zona || z.id === 'D')
    .map(z => {
      const usados = z.id === 'D'
        ? movHoy.reduce((s, m) => s + Math.ceil(m.salida / porCodigo[m.codigo].unid_pallet), 0)
        : f.productos.filter(p => p.zona === z.id).reduce((s, p) => s + p.pallets, 0);
      return { ...z, usados, pct: Math.round(usados / z.capacidad * 100) };
    });
  const almacen = zonas.filter(z => z.id !== 'D');
  const ocupacion = Math.round(almacen.reduce((s, z) => s + z.usados, 0) / (almacen.reduce((s, z) => s + z.capacidad, 0) || 1) * 100);

  const alertasHoy = f.productos
    .filter(p => p.stock < p.min || p.stock > p.max)
    .map(p => ({ ...p, tipo: p.stock < p.min ? 'quiebre' : 'exceso' }));

  // Histórico: por cada día, cuántos productos quedaron bajo el mínimo o sobre el máximo
  const historico = f.fechas.map(fecha => {
    const dia = f.movimientos.filter(m => m.fecha === fecha);
    return {
      quiebres: dia.filter(m => m.stock < porCodigo[m.codigo].min).length,
      excesos: dia.filter(m => m.stock > porCodigo[m.codigo].max).length,
    };
  });

  const stockCategoria = Object.keys(COLOR.categorias).map(cat => ({
    cat, valores: f.fechas.map(fecha => f.movimientos
      .filter(m => m.fecha === fecha && porCodigo[m.codigo].categoria === cat).reduce((s, m) => s + m.stock, 0)),
  })).filter(s => s.valores.some(v => v > 0));

  const salidasDia = f.fechas.map(fecha => f.movimientos.filter(m => m.fecha === fecha).reduce((s, m) => s + m.salida, 0));
  const totalPorProducto = {};
  f.movimientos.forEach(m => totalPorProducto[m.codigo] = (totalPorProducto[m.codigo] || 0) + m.salida);
  const top = Object.entries(totalPorProducto).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([codigo, total]) => ({ nombre: porCodigo[codigo].producto, marca: porCodigo[codigo].marca, total }));

  const cobertura = f.productos.map(p => ({ nombre: p.producto, marca: p.marca, dias: p.stock / p.demanda }))
    .sort((a, b) => a.dias - b.dias);

  return { zonas, ocupacion, alertasHoy, historico, stockCategoria, salidasDia, top, cobertura,
           despachoHoy: movHoy.reduce((s, m) => s + m.salida, 0) };
}

// ---------- Gráficos ----------
Chart.defaults.color = COLOR.suave;
Chart.defaults.font.family = 'system-ui, sans-serif';
Chart.defaults.borderColor = COLOR.grilla;
Chart.defaults.maintainAspectRatio = false;
Chart.defaults.plugins.legend.labels.usePointStyle = true;
Chart.defaults.plugins.tooltip.backgroundColor = '#0f1622';
Chart.defaults.plugins.tooltip.padding = 10;
Chart.defaults.animation.duration = 900;

const fechaCorta = f => f.slice(8, 10) + '/' + f.slice(5, 7);
const recortar = t => t.length > 24 ? t.slice(0, 23) + '…' : t;

// Línea punteada de referencia en 85% para el gráfico de ocupación
const lineaMeta = {
  id: 'lineaMeta',
  afterDatasetsDraw(chart) {
    const x = chart.scales.x.getPixelForValue(85), { top, bottom } = chart.chartArea, ctx = chart.ctx;
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = COLOR.suave; ctx.beginPath();
    ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = COLOR.suave; ctx.font = '11px system-ui'; ctx.fillText('85% límite', x + 4, top + 10);
    ctx.restore();
  },
};

const graficos = {};
function crearGraficos() {
  const barra = { borderRadius: 4, borderSkipped: false, maxBarThickness: 28 };
  graficos.ocupacion = new Chart('g-ocupacion', {
    type: 'bar', plugins: [lineaMeta],
    data: { labels: [], datasets: [{ label: 'Ocupación', data: [], backgroundColor: COLOR.azul, ...barra }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.raw}% ocupado` } } },
               scales: { x: { min: 0, suggestedMax: 100, ticks: { callback: v => v + '%' } }, y: { grid: { display: false } } } },
  });
  graficos.cobertura = new Chart('g-cobertura', {
    type: 'bar',
    data: { labels: [], datasets: [{ label: 'Días de cobertura', data: [], backgroundColor: COLOR.azul, ...barra, maxBarThickness: 18 }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.raw.toFixed(1)} días` } } },
               scales: { x: { title: { display: true, text: 'días' } }, y: { grid: { display: false } } } },
  });
  graficos.alertas = new Chart('g-alertas', {
    type: 'bar',
    data: { labels: [], datasets: [
      { label: 'Quiebres', data: [], backgroundColor: COLOR.quiebre, borderColor: COLOR.tarjeta, borderWidth: { top: 2 }, borderRadius: 4 },
      { label: 'Excesos', data: [], backgroundColor: COLOR.exceso, borderColor: COLOR.tarjeta, borderWidth: { top: 2 }, borderRadius: 4 },
    ] },
    options: { interaction: { mode: 'index', intersect: false },
               scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { precision: 0 }, title: { display: true, text: 'productos en alerta' } } } },
  });
  graficos.tendencia = new Chart('g-tendencia', {
    type: 'line', data: { labels: [], datasets: [] },
    options: { interaction: { mode: 'index', intersect: false }, elements: { point: { radius: 0, hoverRadius: 5 }, line: { borderWidth: 2, tension: .3 } },
               plugins: { tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${fmt(c.raw)}` } } },
               scales: { x: { grid: { display: false } }, y: { ticks: { callback: v => fmt(v) } } } },
  });
  graficos.salidas = new Chart('g-salidas', {
    type: 'line',
    data: { labels: [], datasets: [{ label: 'Unidades', data: [], borderColor: COLOR.azul, backgroundColor: 'rgba(51,140,237,.15)', fill: true }] },
    options: { interaction: { mode: 'index', intersect: false }, elements: { point: { radius: 0, hoverRadius: 5 }, line: { borderWidth: 2, tension: .3 } },
               plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${fmt(c.raw)} unidades` } } },
               scales: { x: { grid: { display: false } }, y: { ticks: { callback: v => fmt(v) } } } },
  });
  graficos.top = new Chart('g-top', {
    type: 'bar',
    data: { labels: [], datasets: [{ label: 'Unidades', data: [], backgroundColor: COLOR.azul, ...barra, maxBarThickness: 20 }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${fmt(c.raw)} unidades` } } },
               scales: { x: { ticks: { callback: v => fmt(v) } }, y: { grid: { display: false } } } },
  });
}

function actualizarGraficos(f, c) {
  const etiquetas = f.fechas.map(fechaCorta);
  const g = graficos;
  g.ocupacion.data.labels = c.zonas.map(z => `${z.id} · ${z.nombre}`);
  g.ocupacion.data.datasets[0].data = c.zonas.map(z => z.pct);
  g.cobertura.data.labels = c.cobertura.map(p => recortar(p.nombre));
  g.cobertura.data.datasets[0].data = c.cobertura.map(p => p.dias);
  g.alertas.data.labels = etiquetas;
  g.alertas.data.datasets[0].data = c.historico.map(h => h.quiebres);
  g.alertas.data.datasets[1].data = c.historico.map(h => h.excesos);
  g.tendencia.data.labels = etiquetas;
  g.tendencia.data.datasets = c.stockCategoria.map(s => ({
    label: NOMBRE_CATEGORIA[s.cat], data: s.valores, borderColor: COLOR.categorias[s.cat], backgroundColor: COLOR.categorias[s.cat] }));
  g.salidas.data.labels = etiquetas;
  g.salidas.data.datasets[0].data = c.salidasDia;
  g.top.data.labels = c.top.map(p => recortar(p.nombre));
  g.top.data.datasets[0].data = c.top.map(p => p.total);
  Object.values(g).forEach(ch => ch.update());
}

// ---------- Contenido HTML ----------
const FLECHA = '<svg viewBox="0 0 24 24"><path d="M4 12 H18 M13 7 L18 12 L13 17"/></svg>';

function textoSeccion(clave, eyebrow, titulo, cifra, cifraLabel, notas) {
  return `<p class="eyebrow">${eyebrow}</p><h2>${titulo}</h2>
    <p class="cifra">${cifra}</p><p class="cifra-label">${cifraLabel}</p>
    <div class="nota">${FLECHA}<b>Por qué lo medimos así</b>${notas[clave].porque}</div>
    <div class="nota">${FLECHA}<b>Cómo mejorarlo</b>${notas[clave].mejorar}</div>`;
}

function dibujarTextos(d, f, c) {
  const q = c.alertasHoy.filter(a => a.tipo === 'quiebre').length, e = c.alertasHoy.length - q;
  const totalAlertas = c.historico.reduce((s, h) => s + h.quiebres + h.excesos, 0);
  const textos = {
    's-ocupacion': textoSeccion('ocupacion', 'Espacio', 'Ocupación', c.ocupacion + '%', 'de las posiciones de almacenaje (zonas A–C)', d.notas),
    's-cobertura': textoSeccion('sku', 'Inventario', 'Cobertura', f.productos.length, 'productos activos con el filtro actual', d.notas),
    's-alertas': textoSeccion('alertas', 'Riesgo', 'Alertas', `${q} · ${e}`, `quiebres y excesos hoy · ${totalAlertas} alertas en ${f.fechas.length} días`, d.notas),
    's-tendencia': textoSeccion('tendencia', 'Evolución', 'Tendencia del stock', fmt(f.productos.reduce((s, p) => s + p.stock, 0)), 'unidades en bodega hoy', d.notas),
    's-despachos': textoSeccion('movimientos', 'Operación', 'Despachos', fmt(c.despachoHoy), `unidades despachadas el ${fechaCorta(f.hoy)}`, d.notas),
  };
  for (const [id, html] of Object.entries(textos)) document.querySelector(`#${id} .texto`).innerHTML = html;
}

function dibujarKpis(f, c) {
  const q = c.alertasHoy.filter(a => a.tipo === 'quiebre').length;
  const kpis = [
    ['s-ocupacion', c.ocupacion + '%', 'Ocupación de almacenaje', ''],
    ['s-cobertura', f.productos.length, 'Productos activos', ''],
    ['s-alertas', q, 'Quiebres de stock', COLOR.quiebre],
    ['s-alertas', c.alertasHoy.length - q, 'Excesos de stock', COLOR.exceso],
    ['s-despachos', fmt(c.despachoHoy), 'Unidades despachadas hoy', ''],
  ];
  document.getElementById('kpis').innerHTML = kpis.map(([destino, valor, nombre, color]) => `
    <button class="kpi" data-destino="${destino}"><b>${valor}</b>
      <span>${color ? `<i style="background:${color}"></i>` : ''}${nombre}</span><small>Ver detalle →</small></button>`).join('');
  document.querySelectorAll('.kpi').forEach(b =>
    b.addEventListener('click', () => document.getElementById(b.dataset.destino).scrollIntoView({ behavior: 'smooth' })));
}

function dibujarPlano(layout, zonas) {
  const svg = document.getElementById('plano');
  svg.setAttribute('viewBox', `0 0 ${layout.ancho} ${layout.alto}`);
  const visibles = new Set(zonas.map(z => z.id));
  svg.innerHTML = layout.zonas.map(z => {
    const dato = zonas.find(x => x.id === z.id);
    const opacidad = dato ? .12 + Math.min(dato.pct, 100) / 100 * .83 : .05;
    return `<g><title>${z.nombre}${dato ? `: ${dato.usados}/${z.capacidad} pallets` : ''}</title>
      <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="14" fill="${COLOR.azul}" fill-opacity="${opacidad}"></rect>
      <text x="${z.x + 18}" y="${z.y + 36}" font-size="26">${z.id} · ${z.nombre}</text>
      ${visibles.has(z.id) ? `<text x="${z.x + 18}" y="${z.y + z.h - 24}" font-size="56">${dato.pct}%</text>` : ''}</g>`;
  }).join('');
}

function dibujarTablaAlertas(alertas) {
  document.getElementById('tabla-alertas').innerHTML = alertas.length ? `
    <table class="tabla"><tr><th>Tipo</th><th>Producto</th><th>Zona</th><th class="num">Stock</th><th class="num">Mín</th><th class="num">Máx</th><th class="num">Pedido en camino</th></tr>
    ${alertas.map(a => `<tr>
      <td><span class="etiqueta"><i style="background:${a.tipo === 'quiebre' ? COLOR.quiebre : COLOR.exceso}"></i>${a.tipo === 'quiebre' ? 'Quiebre' : 'Exceso'}</span></td>
      <td>${a.producto} <span class="marca-chica">${a.marca}</span></td><td>${a.zona}</td>
      <td class="num">${fmt(a.stock)}</td><td class="num">${fmt(a.min)}</td><td class="num">${fmt(a.max)}</td>
      <td class="num">${a.pendiente ? fmt(a.pendiente) : '—'}</td></tr>`).join('')}
    </table>` : '<p class="marca-chica">Sin alertas con el filtro actual.</p>';
}

// ---------- Scroll: animación al entrar y salir de cada sección ----------
function activarScroll() {
  const secciones = [...document.querySelectorAll('.seccion')];
  const nav = document.getElementById('puntos');
  nav.innerHTML = secciones.map(s => `<a href="#${s.id}" aria-label="${s.dataset.nombre}"><span>${s.dataset.nombre}</span></a>`).join('');
  const puntos = [...nav.children];

  const observador = new IntersectionObserver(entradas => entradas.forEach(e => {
    e.target.classList.toggle('visible', e.isIntersecting);
    if (e.isIntersecting) {
      puntos.forEach((p, i) => p.classList.toggle('activo', secciones[i] === e.target));
      // Repite la animación de los gráficos de la sección cada vez que aparece
      e.target.querySelectorAll('canvas').forEach(cv => { const ch = Chart.getChart(cv); ch.reset(); ch.update(); });
    }
  }), { threshold: .35 });
  secciones.forEach(s => observador.observe(s));
}

// ---------- Inicio ----------
function render(d) {
  const f = aplicarFiltros(d), c = calcular(d, f);
  document.getElementById('actualizado').textContent = `Datos al ${f.hoy} · últimos ${f.fechas.length} días`;
  dibujarKpis(f, c);
  dibujarTextos(d, f, c);
  dibujarPlano(d.layout, c.zonas);
  dibujarTablaAlertas(c.alertasHoy);
  actualizarGraficos(f, c);
}

function montarFiltros(d) {
  const marcas = [...new Set(d.inventario.map(i => i.marca))].sort();
  const cont = document.getElementById('filtro-marcas');
  cont.innerHTML = marcas.map(m => `<button data-marca="${m}">${m}</button>`).join('');
  cont.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    filtro.marcas.has(b.dataset.marca) ? filtro.marcas.delete(b.dataset.marca) : filtro.marcas.add(b.dataset.marca);
    b.classList.toggle('activo');
    render(d);
  }));
  const zona = document.getElementById('filtro-zona');
  d.layout.zonas.filter(z => z.id !== 'D').forEach(z => zona.insertAdjacentHTML('beforeend', `<option value="${z.id}">${z.id} · ${z.nombre}</option>`));
  zona.addEventListener('change', () => { filtro.zona = zona.value; render(d); });
  document.querySelectorAll('#filtro-periodo button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#filtro-periodo button').forEach(x => x.classList.toggle('activo', x === b));
    filtro.dias = Number(b.dataset.dias);
    render(d);
  }));
}

cargarDatos().then(d => {
  document.getElementById('titulo').textContent = d.layout.bodega;
  document.getElementById('fuente').innerHTML =
    `Productos reales de <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> (ODbL). Stock y movimientos simulados.`;
  crearGraficos();
  montarFiltros(d);
  render(d);
  activarScroll();
});
