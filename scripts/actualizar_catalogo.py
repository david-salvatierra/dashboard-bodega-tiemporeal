"""Actualiza data/catalogo.json con productos reales de Open Food Facts (Chile).

Córrelo a mano de vez en cuando, no a diario: la API limita a 10 búsquedas por minuto
y a veces bloquea el acceso anónimo. Si falla, el catálogo actual se mantiene.
Uso: python scripts/actualizar_catalogo.py
"""
import json, time, urllib.request
from datetime import date
from pathlib import Path

ARCHIVO = Path(__file__).resolve().parent.parent / "data" / "catalogo.json"
# Cambia el correo por el tuyo: Open Food Facts pide identificar la app
USER_AGENT = "DashboardBodega/1.0 (tu-correo@ejemplo.com)"
CATEGORIAS = {"pastas": "A", "sodas": "B", "yogurts": "C"}
POR_CATEGORIA = 6
URL = ("https://world.openfoodfacts.org/api/v2/search?countries_tags_en=chile"
       "&categories_tags={}&fields=code,product_name,brands&page_size=20")


def buscar(categoria):
    req = urllib.request.Request(URL.format(categoria), headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)["products"]


def main():
    productos, vistos = [], set()
    for categoria, zona in CATEGORIAS.items():
        try:
            resultados = buscar(categoria)
        except Exception as e:  # bloqueo anónimo, límite de uso o sin red
            print(f"No se pudo leer '{categoria}': {e}. Se mantiene el catálogo actual.")
            return
        elegidos = 0
        for p in resultados:
            nombre = (p.get("product_name") or "").strip()
            if not nombre or nombre.lower() in vistos or elegidos == POR_CATEGORIA:
                continue
            vistos.add(nombre.lower())
            marca = (p.get("brands") or "").split(",")[0].strip().title()
            productos.append({"codigo": p["code"], "nombre": nombre, "marca": marca,
                              "categoria": categoria, "zona": zona})
            elegidos += 1
        time.sleep(7)  # respeta el límite de 10 búsquedas por minuto

    ARCHIVO.write_text(json.dumps({
        "fuente": "Open Food Facts (https://world.openfoodfacts.org), licencia ODbL",
        "obtenido": date.today().isoformat(),
        "productos": productos,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Catálogo actualizado: {len(productos)} productos.")
    print("Ojo: si cambian los productos, borra data/inventario.csv y data/movimientos.csv para partir de cero.")


if __name__ == "__main__":
    main()
