import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isClientVisibleOnInicio,
  isProjectVisibleOnInicio,
  isTaskVisibleOnInicio,
} from '../src/utils/visibility.js';

const USER_A = 'user-a';
const USER_B = 'user-b';

const clients = [
  { id: 'cli-own', owner_id: USER_A },
  { id: 'cli-other', owner_id: USER_B },
  { id: 'cli-unowned', owner_id: null },
];

const projects = [
  { id: 'prj-own', client_id: 'cli-own' },
  { id: 'prj-other', client_id: 'cli-other' },
  { id: 'prj-unowned', clientId: 'cli-unowned' },
  { id: 'prj-embedded-other', client: { id: 'cli-emb', owner_id: USER_B } },
];

test('isClientVisibleOnInicio muestra propios y sin asignar, oculta clientes ajenos', () => {
  assert.equal(isClientVisibleOnInicio({ id: 'c1', owner_id: USER_A }, USER_A), true);
  assert.equal(isClientVisibleOnInicio({ id: 'c2', owner_id: null }, USER_A), true);
  assert.equal(isClientVisibleOnInicio({ id: 'c3' }, USER_A), true);
  assert.equal(isClientVisibleOnInicio(null, USER_A), true);

  assert.equal(isClientVisibleOnInicio({ id: 'c4', owner_id: USER_B }, USER_A), false);
  assert.equal(isClientVisibleOnInicio({ id: 'c4', owner_id: USER_B }, null), false);
});

test('isProjectVisibleOnInicio resuelve visibilidad desde cliente o relación embebida', () => {
  assert.equal(isProjectVisibleOnInicio(projects[0], clients, USER_A), true);
  assert.equal(isProjectVisibleOnInicio(projects[1], clients, USER_A), false);
  assert.equal(isProjectVisibleOnInicio(projects[2], clients, USER_A), true);
  assert.equal(isProjectVisibleOnInicio(projects[3], [], USER_A), false);
  assert.equal(isProjectVisibleOnInicio(null, clients, USER_A), true);
  assert.equal(isProjectVisibleOnInicio({ id: 'prj-orphan', client_id: 'missing' }, clients, USER_A), true);
});

test('isTaskVisibleOnInicio resuelve visibilidad vía proyecto o client_id directo', () => {
  assert.equal(isTaskVisibleOnInicio({ id: 't1', project_id: 'prj-own' }, projects, clients, USER_A), true);
  assert.equal(isTaskVisibleOnInicio({ id: 't2', project_id: 'prj-other' }, projects, clients, USER_A), false);
  assert.equal(isTaskVisibleOnInicio({ id: 't3', projectId: 'prj-unowned' }, projects, clients, USER_A), true);
  assert.equal(
    isTaskVisibleOnInicio(
      { id: 't4', project: { id: 'px', client: { id: 'cx', owner_id: USER_B } } },
      [],
      [],
      USER_A
    ),
    false
  );

  // Fallback por client_id/clientId directo cuando no se encuentra el proyecto
  assert.equal(isTaskVisibleOnInicio({ id: 't5', client_id: 'cli-other' }, projects, clients, USER_A), false);
  assert.equal(isTaskVisibleOnInicio({ id: 't6', clientId: 'cli-own' }, projects, clients, USER_A), true);
  assert.equal(isTaskVisibleOnInicio(null, projects, clients, USER_A), true);
});
