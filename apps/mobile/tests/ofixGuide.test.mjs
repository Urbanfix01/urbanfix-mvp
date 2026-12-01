import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const { assistantActions, guideAnswer, ofixStarters } = await loadMobile('src/assistant/ofixGuide.ts');

test('OFI-X guide suggestions open real routes for the current workspace', () => {
  const cases = {
    tecnico: ['Quotes', 'Main', 'Catalogo', 'CashWorkspace'],
    cliente: ['ClientMain', 'ClientMain', 'ClientMain', 'RequestMessages'],
  };
  for (const [audience, destinations] of Object.entries(cases)) {
    assert.deepEqual(ofixStarters(audience).map(question => guideAnswer(question, [], audience).actions[0].screen), destinations);
  }
  const labor = guideAnswer('¿Dónde veo el valor de mano de obra?', [], 'tecnico');
  assert.equal(labor.actions[0].screen, 'Catalogo');
});

test('OFI-X provides immediate safety guidance, including follow-up questions', () => {
  const initial = 'Hay olor a gas en mi casa';
  assert.ok(guideAnswer(initial, [], 'cliente').urgent);
  assert.ok(guideAnswer('¿Qué hago ahora?', [initial], 'cliente').urgent);
  const negated = guideAnswer('No hay olor a gas, quiero publicar una solicitud', [], 'cliente');
  assert.equal(negated.urgent, undefined);
  assert.equal(negated.actions[0].params.screen, 'Publicar');
});

test('model references can only suggest app destinations for the signed-in workspace', () => {
  const sources = ['help-quotes', 'help-requests-list', 'help-community', '//unapproved.invalid'];
  assert.deepEqual(assistantActions(sources, 'cliente').map(action => action.params?.screen || action.screen), ['Solicitudes', 'Community']);
  assert.deepEqual(assistantActions(sources, 'tecnico').map(action => action.screen), ['Quotes', 'Community']);
});
