import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnose } from './diagnose.js';

test('devuelve las causas de un código, de la más a la menos probable', () => {
  const r = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0301'] });
  assert.deepEqual(r.causes.map((c) => c.id), ['bobina-cil1', 'bujias', 'inyector-cil1']);
});

test('respeta el formato de la respuesta', () => {
  const r = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0301'] });
  assert.equal(r.vehicle, 'Chery Tiggo 4 Pro 1.5T');
  assert.deepEqual(r.codes, [{ code: 'P0301', description: 'Fallo de encendido en el cilindro 1' }]);
  assert.deepEqual(r.notFound, []);
  assert.deepEqual(r.causes[0], {
    id: 'bobina-cil1',
    title: 'Bobina de encendido del cilindro 1 averiada',
    component: 'Bobina de encendido cil. 1',
    probability: 0.45,
    codes: ['P0301'],
    steps: [
      { text: 'Intercambiar la bobina del cilindro 1 con la del 2 y borrar los códigos', expected: 'Si la bobina es la causa, el fallo pasa a P0302' },
      { text: 'Medir la resistencia del primario', expected: '0,5–0,8 Ω' },
    ],
  });
});

test('un vehículo que no existe es un error', () => {
  assert.throws(() => diagnose({ vehicleId: 'no-existe', codes: ['P0300'] }));
});

// --- Casos que no están en los ejemplos ---

const ids = (r) => r.causes.map((c) => c.id);
const permutations = (xs) =>
  xs.length <= 1 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));

test('el error dice qué vehículo no existe, y codes inválido es un TypeError', () => {
  assert.throws(() => diagnose({ vehicleId: 'no-existe', codes: ['P0300'] }), /no-existe/);
  assert.throws(() => diagnose({ vehicleId: 'tiggo4-15t' }), TypeError);
  assert.throws(() => diagnose({ vehicleId: 'tiggo4-15t', codes: [null] }), TypeError);
});

test('los códigos que no están en el manual del vehículo van a notFound', () => {
  const r = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0301', 'P9999', 'P0171'] }); // P0171 existe, pero solo en el Golf
  assert.deepEqual(r.codes.map((c) => c.code), ['P0301']);
  assert.deepEqual(r.notFound, ['P0171', 'P9999']);
  assert.deepEqual(ids(r), ['bobina-cil1', 'bujias', 'inyector-cil1']);
});

test('sin códigos conocidos devuelve un diagnóstico vacío, no un error', () => {
  assert.deepEqual(diagnose({ vehicleId: 'clio4-15dci', codes: [] }), { vehicle: 'Renault Clio IV 1.5 dCi', codes: [], notFound: [], causes: [] });
  assert.deepEqual(diagnose({ vehicleId: 'clio4-15dci', codes: ['P0300'] }).notFound, ['P0300']);
});

test('encuentra P0420 en el Golf aunque el manual lo tenga como "P0420 "', () => {
  const r = diagnose({ vehicleId: 'golf7-14tsi', codes: ['P0420'] });
  assert.deepEqual(r.codes, [{ code: 'P0420', description: 'Eficiencia del catalizador por debajo del umbral (banco 1)' }]);
  assert.deepEqual(r.notFound, []);
  assert.deepEqual(ids(r), ['catalizador', 'sonda-posterior']);
  assert.deepEqual(r.causes[0].codes, ['P0420']);
});

test('normaliza la entrada: minúsculas, espacios y repetidos', () => {
  assert.deepEqual(
    diagnose({ vehicleId: 'tiggo4-15t', codes: [' p0301', 'P0301 ', 'p0301'] }),
    diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0301'] }),
  );
});

test('las causas son las del vehículo, aunque otro coche use el mismo id', () => {
  const golf = diagnose({ vehicleId: 'golf7-14tsi', codes: ['P0171'] }).causes.find((c) => c.id === 'toma-aire');
  const tiggo = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0300'] }).causes.find((c) => c.id === 'toma-aire');
  assert.equal(golf.title, 'Fuga de vacío en el tubo de la válvula PCV');
  assert.equal(tiggo.title, 'Entrada de aire no medido después del caudalímetro');
  const presionGolf = diagnose({ vehicleId: 'golf7-14tsi', codes: ['P0171'] }).causes.find((c) => c.id === 'presion-combustible');
  assert.equal(presionGolf.steps[0].expected, '5,5–6,5 bar'); // en el Tiggo es 3,5–4,0 bar
});

test('una causa compartida sale una vez, con sus dos códigos y 1 − ∏(1 − p)', () => {
  const r = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0300', 'P0301'] });
  const bujias = r.causes.filter((c) => c.id === 'bujias');
  assert.equal(bujias.length, 1);
  assert.deepEqual(bujias[0].codes, ['P0300', 'P0301']);
  assert.equal(bujias[0].probability, 0.58); // 1 − (1 − 0,4) · (1 − 0,3)
  // inyector-cil1 y toma-aire empatan en 0,25: se desempata por id.
  assert.deepEqual(ids(r), ['bujias', 'bobina-cil1', 'inyector-cil1', 'toma-aire', 'presion-combustible']);
  assert.deepEqual(r.causes.map((c) => c.probability), [0.58, 0.45, 0.25, 0.25, 0.2]);
});

test('el resultado no depende del orden de los códigos', () => {
  const codes = ['P0300', 'P0301', 'P0420', 'P9999'];
  const expected = diagnose({ vehicleId: 'tiggo4-15t', codes });
  for (const order of permutations(codes)) {
    assert.deepEqual(diagnose({ vehicleId: 'tiggo4-15t', codes: order }), expected, order.join(','));
  }
});

test('una causa citada sin ficha en el manual se muestra, pero sin pasos', () => {
  const r = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0420'] });
  assert.deepEqual(ids(r), ['catalizador', 'sonda-posterior', 'sonda-anterior']);
  assert.deepEqual(r.causes[2], { id: 'sonda-anterior', title: 'sonda-anterior', component: '', probability: 0.15, codes: ['P0420'], steps: [] });
});

test('dos causas con el mismo componente no se fusionan', () => {
  const r = diagnose({ vehicleId: 'clio4-15dci', codes: ['P0401'] });
  assert.deepEqual(ids(r), ['egr-obstruida', 'sensor-egr']); // ambas son «Válvula EGR»
});

test('modificar un resultado no altera el manual para la próxima consulta', () => {
  const r = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0301'] });
  r.causes[0].steps[0].text = 'cambiado';
  r.causes[0].codes.push('P0000');
  const again = diagnose({ vehicleId: 'tiggo4-15t', codes: ['P0301'] });
  assert.equal(again.causes[0].steps[0].text, 'Intercambiar la bobina del cilindro 1 con la del 2 y borrar los códigos');
  assert.deepEqual(again.causes[0].codes, ['P0301']);
});
