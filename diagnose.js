import { readFileSync } from 'node:fs';

const manual = JSON.parse(readFileSync(new URL('./data/manual.json', import.meta.url), 'utf8'));

// El manual sale de procesar PDFs y trae claves sucias: en el Golf, P0420 está guardado como "P0420 ".
// Códigos e ids se normalizan igual en el manual y en la entrada; \p{Cf} cubre invisibles como el espacio de ancho cero.
const normalizeCode = (code) => code.replace(/[\s\p{Cf}]/gu, '').toUpperCase();
const normalizeId = (id) => String(id).trim().toLowerCase();

// Las causas se buscan siempre dentro de su vehículo: el mismo id (p. ej. "toma-aire")
// tiene otro título, otro componente y otros pasos en cada coche.
const vehicles = new Map(
  manual.vehicles.map((v) => [
    normalizeId(v.id),
    {
      name: v.name,
      codes: new Map(Object.entries(v.codes ?? {}).map(([code, entry]) => [normalizeCode(code), entry])),
      causes: new Map(Object.entries(v.causes ?? {}).map(([id, cause]) => [normalizeId(id), cause])),
    },
  ]),
);

// Regla 5 (ver DECISIONES.md): si varios códigos apuntan a la misma causa, su probabilidad es la de
// estar detrás de al menos uno de ellos, 1 − ∏(1 − p). Con un solo código queda el valor del manual.
// Se redondea a 4 decimales para quitar el ruido de coma flotante (1 − 0,6 · 0,7 = 0,5800000000000001).
const atLeastOneOf = (probabilities) =>
  Math.round((1 - probabilities.reduce((acc, p) => acc * (1 - p), 1)) * 1e4) / 1e4;

// Comparación por unidades de código, igual en cualquier máquina (localeCompare depende de la configuración regional).
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * @param {{ vehicleId: string, codes: string[] }} input
 * @returns {{
 *   vehicle: string,
 *   codes: { code: string, description: string }[],
 *   notFound: string[],
 *   causes: {
 *     id: string, title: string, component: string, probability: number,
 *     codes: string[], steps: { text: string, expected: string }[]
 *   }[]
 * }}
 * @throws {Error} si el vehículo no existe.
 * @throws {TypeError} si `codes` no es un array de strings.
 */
export function diagnose({ vehicleId, codes } = {}) {
  const vehicle = vehicles.get(normalizeId(vehicleId));
  if (!vehicle) throw new Error(`Vehículo desconocido: ${vehicleId}`);
  if (!Array.isArray(codes) || codes.some((code) => typeof code !== 'string')) {
    throw new TypeError('codes tiene que ser un array de códigos OBD (strings)');
  }

  // Regla 4: sin duplicados y en un orden fijo. Así el orden de entrada no cambia nada,
  // ni siquiera el último decimal de una probabilidad combinada.
  const requested = [...new Set(codes.map(normalizeCode))].filter(Boolean).sort(byText);

  const found = [];
  const notFound = []; // Regla 2: lo que no está en el manual de este vehículo se informa, no se descarta.
  const evidence = new Map(); // id de causa -> Map(código -> probabilidad), en el orden de `requested`

  for (const code of requested) {
    const entry = vehicle.codes.get(code);
    if (!entry) {
      notFound.push(code);
      continue;
    }
    found.push({ code, description: entry.description });
    for (const { cause, probability } of entry.causes ?? []) {
      const id = normalizeId(cause);
      if (!evidence.has(id)) evidence.set(id, new Map());
      evidence.get(id).set(code, probability);
    }
  }

  const causes = [...evidence].map(([id, byCode]) => {
    // Una causa citada pero sin ficha (p. ej. "sonda-anterior" en el Tiggo) se muestra igual:
    // el mecánico tiene que saber que existe aunque el manual no diga cómo comprobarla.
    const detail = vehicle.causes.get(id);
    return {
      id,
      title: detail?.title ?? id,
      component: detail?.component ?? '',
      probability: atLeastOneOf([...byCode.values()]),
      codes: [...byCode.keys()],
      steps: (detail?.steps ?? []).map(({ text, expected }) => ({ text, expected })), // copia: el manual no se toca
    };
  });
  // Regla 1, con desempate por id para que dos causas con la misma probabilidad salgan siempre igual.
  causes.sort((a, b) => b.probability - a.probability || byText(a.id, b.id));

  return { vehicle: vehicle.name, codes: found, notFound, causes };
}
