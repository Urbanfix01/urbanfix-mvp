import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const { createSurfaceMeasurement, readSurfaceMeasurements, summarizeSurfaceMeasurements } = await loadMobile('src/utils/surfaceMeasurements.ts');

const dimensions = (id, kind, length, width) => ({ ...createSurfaceMeasurement(id, kind), length, width });
const direct = (id, directArea) => ({ ...createSurfaceMeasurement(id), directArea, useDirectArea: true });

test('adds measured and direct surfaces and deducts each door and window', () => {
  const walls = [dimensions(1, 'surface', '4,2', '2,5'), direct(2, '9')];
  const door = dimensions(3, 'door', '2,1', '0,8');
  const window = dimensions(4, 'window', '1.2', '1');
  const summary = summarizeSurfaceMeasurements([...walls, door, window]);
  assert.equal(summary.gross, 19.5);
  assert.equal(summary.deductions, 2.88);
  assert.equal(summary.net, 16.62);
  assert.equal(summary.error, '');
  assert.deepEqual(summary.openings.map(row => row.area), [1.68, 1.2]);
  assert.equal(summarizeSurfaceMeasurements([...walls, door]).net, 17.82);
});

test('keeps the net area pending until every required measurement is valid', () => {
  const wall = direct(1, '10');
  const incompleteWall = dimensions(2, 'surface', '3', '');
  const invalidOpening = dimensions(3, 'window', '-1', '2');
  assert.equal(summarizeSurfaceMeasurements([wall, incompleteWall]).gross, null);
  assert.equal(summarizeSurfaceMeasurements([wall, incompleteWall]).net, null);
  assert.equal(summarizeSurfaceMeasurements([wall, invalidOpening]).deductions, null);
  assert.equal(summarizeSurfaceMeasurements([wall, invalidOpening]).net, null);
  assert.equal(summarizeSurfaceMeasurements([wall]).net, 10);
  assert.equal(summarizeSurfaceMeasurements([wall]).deductions, 0);
});

test('blocks deductions that exhaust the gross area, including decimal cancellation', () => {
  const walls = [direct(1, '0,1'), direct(2, '0,2')];
  for (const width of ['0,3', '0,4']) {
    const summary = summarizeSurfaceMeasurements([...walls, dimensions(3, 'door', '1', width)]);
    assert.equal(summary.gross, 0.3);
    assert.equal(summary.net, null);
    assert.match(summary.error, /menor que la superficie bruta/);
  }
});

test('restores each measured row from quote metadata and ignores legacy or invalid data', () => {
  const saved = [dimensions(1, 'surface', '4,2', '2,5'), direct(2, '9'), dimensions(3, 'door', '2.1', '0,8')];
  const stored = JSON.parse(JSON.stringify({ surfaceMeasurements: saved }));
  const restored = readSurfaceMeasurements(stored.surfaceMeasurements);
  assert.deepEqual(restored, saved);
  assert.equal(summarizeSurfaceMeasurements(restored).net, 17.82);
  assert.equal(readSurfaceMeasurements(undefined), undefined);
  assert.equal(readSurfaceMeasurements([saved[0], saved[0]]), undefined);
  assert.equal(readSurfaceMeasurements([saved[0], { ...saved[2], useDirectArea: true }]), undefined);
  assert.equal(readSurfaceMeasurements([saved[0], { ...saved[2], width: '' }]), undefined);
});
