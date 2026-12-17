"""Simula un día de movimientos en la bodega.

Lee data/catalogo.json (productos reales) y data/inventario.csv (estado actual).
Escribe el nuevo estado en data/inventario.csv y agrega el día a data/movimientos.csv.
Uso: python scripts/simular_dia.py [AAAA-MM-DD]
"""
import csv, json, math, random, sys
from datetime import date
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
# Parámetros por categoría: (unidades por pallet, demanda diaria promedio, días de cobertura mín, máx)
PARAMS = {"pastas": (960, 140, 4, 12), "sodas": (504, 90, 3, 10), "yogurts": (720, 160, 2, 5)}
CAMPOS = ["codigo", "producto", "marca", "zona", "stock", "min", "max", "demanda", "unid_pallet", "pendiente"]


def inicializar(catalogo, rnd):
    filas = []
    for p in catalogo["productos"]:
        unid, dem, dmin, dmax = PARAMS[p["categoria"]]
        demanda = round(dem * rnd.uniform(0.6, 1.4))
        filas.append({
            "codigo": p["codigo"], "producto": p["nombre"], "marca": p["marca"], "zona": p["zona"],
            "stock": round(demanda * rnd.uniform(dmin, dmax)), "min": demanda * dmin,
            "max": demanda * dmax, "demanda": demanda, "unid_pallet": unid, "pendiente": 0,
        })
    return filas


def simular(filas, dia, rnd):
    movimientos = []
    for f in filas:
        for k in ("stock", "min", "max", "demanda", "unid_pallet", "pendiente"):
            f[k] = int(f[k])
        entrada = f["pendiente"]  # lo pedido ayer llega hoy
        f["pendiente"] = 0
        salida = min(f["stock"] + entrada, max(0, round(rnd.gauss(f["demanda"], f["demanda"] * 0.35))))
        f["stock"] += entrada - salida
        # Reposición imperfecta: a veces se pide tarde (quiebre) o de más (exceso)
        if f["stock"] < f["min"] and rnd.random() < 0.7:
            f["pendiente"] = round((f["max"] - f["stock"]) * rnd.uniform(0.8, 1.3))
        movimientos.append({"fecha": dia, "codigo": f["codigo"], "zona": f["zona"],
                            "entrada": entrada, "salida": salida, "stock": f["stock"],
                            "pallets": math.ceil(f["stock"] / f["unid_pallet"])})
    return movimientos


def main():
    dia = sys.argv[1] if len(sys.argv) > 1 else date.today().isoformat()
    rnd = random.Random(dia)  # misma fecha = mismo resultado
    catalogo = json.loads((DATA / "catalogo.json").read_text(encoding="utf-8"))
    inv_path, mov_path = DATA / "inventario.csv", DATA / "movimientos.csv"

    if mov_path.exists() and any(r["fecha"] == dia for r in csv.DictReader(mov_path.open(encoding="utf-8"))):
        print(f"{dia} ya está simulado, no hago nada.")
        return

    if inv_path.exists():
        filas = list(csv.DictReader(inv_path.open(encoding="utf-8")))
    else:
        filas = inicializar(catalogo, rnd)

    movimientos = simular(filas, dia, rnd)

    with inv_path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=CAMPOS, lineterminator="\n")
        w.writeheader()
        w.writerows(filas)

    nuevo = not mov_path.exists()
    with mov_path.open("a", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(movimientos[0]), lineterminator="\n")
        if nuevo:
            w.writeheader()
        w.writerows(movimientos)
    print(f"{dia}: {len(movimientos)} productos simulados.")


if __name__ == "__main__":
    main()
