import test from 'node:test';
import assert from 'node:assert/strict';

import { clearRuntimeData, replaceRuntimeData } from '../src/data/mock-data.js';
import { renderInicio } from '../src/pages/Inicio.js';
import { renderProyectos } from '../src/pages/Proyectos.js';
import { renderTiempoDia } from '../src/pages/TiempoDia.js';
import { renderTiquetera } from '../src/pages/Tiquetera.js';

test('Inicio no filtra puntos de color de clientes ajenos en asignaciones ni en calendario mini', () => {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  try {
    replaceRuntimeData({
      clients: [
        { id: 'c-own', name: 'Cliente Propio', owner_id: 'user-a' },
        { id: 'c-other', name: 'Cliente Ajeno', owner_id: 'user-b' },
      ],
      projects: [
        { id: 'p-own', client_id: 'c-own', name: 'Proyecto Propio', client: 'Cliente Propio', billing_type: 'hourly', hourly_rate: 100 },
        { id: 'p-other', client_id: 'c-other', name: 'Proyecto Ajeno', client: 'Cliente Ajeno', billing_type: 'hourly', hourly_rate: 100 },
      ],
      tasks: [
        {
          id: 't-other-secret',
          project_id: 'p-other',
          clientId: 'c-other',
          title: 'Tarea Ajena',
          name: 'Tarea Ajena',
          assignee_id: 'user-b',
          color_hex: '#A1315B',
          start_date: iso,
          due_date: iso,
          status: 'todo',
          done: false,
        },
      ],
      users: [
        { id: 'user-a', name: 'Usuaria A', initials: 'UA' },
        { id: 'user-b', name: 'Usuario B', initials: 'UB' },
      ],
      assignments: [
        { id: 'user-a', name: 'Usuaria A', hours: 4, capacity: 35 },
        { id: 'user-b', name: 'Usuario B', hours: 8, capacity: 35 },
      ],
      userTaskColorDots: {
        byUser: { 'user-b': ['#A1315B'] },
        byDate: { [iso]: { 'user-b': ['#A1315B'] } },
      },
      timeEntries: [],
    });

    const html = renderInicio({
      selectedClient: 'all',
      currentUserId: 'user-a',
      userTaskColorDots: {
        byUser: { 'user-b': ['#A1315B'] },
        byDate: { [iso]: { 'user-b': ['#A1315B'] } },
      },
    });

    assert.equal(
      html.includes('#A1315B'),
      false,
      'Inicio no debe mostrar puntos de color de tareas pertenecientes a clientes de otro responsable'
    );
  } finally {
    clearRuntimeData();
  }
});

test('Inicio excluye registros de tiempo sin proyecto activo cuyo clientId pertenece a otro responsable', () => {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 10, 0, 0);
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0);

  try {
    replaceRuntimeData({
      clients: [
        { id: 'c-own', name: 'Cliente Propio', owner_id: 'user-a' },
        { id: 'c-other', name: 'Cliente Ajeno', owner_id: 'user-b' },
      ],
      projects: [
        { id: 'p-own', client_id: 'c-own', name: 'Proyecto Propio', client: 'Cliente Propio', billing_type: 'hourly', hourly_rate: 100 },
      ],
      tasks: [],
      users: [{ id: 'user-a', name: 'Usuaria A', initials: 'UA' }],
      timeEntries: [
        {
          id: 'e-hidden-client',
          project_id: 'p-missing-other',
          clientId: 'c-other',
          started_at: start.toISOString(),
          ended_at: end.toISOString(),
          is_billable: true,
        },
      ],
    });

    const html = renderInicio({
      selectedClient: 'all',
      currentUserId: 'user-a',
    });

    assert.match(html, /id="inicio-hours-today"[^>]*>00:00 hs</);
  } finally {
    clearRuntimeData();
  }
});

test('Gantt visual en Proyectos agrupa subtareas bajo tareas madre no marcadas como is_stage y suma sus horas', () => {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-10`;

  const html = renderProyectos({
    projects: [
      { id: 'prj-1', client_id: 'cli-1', name: 'Proyecto Uno', abbreviation: 'PR1', billing_type: 'hourly', hourly_rate: 1000 },
    ],
    clients: [{ id: 'cli-1', name: 'Cliente Uno' }],
    tasks: [
      {
        id: 'mother-regular',
        project_id: 'prj-1',
        is_stage: false,
        parent_task_id: null,
        name: 'Tarea Madre Normal',
        start_date: iso,
        due_date: iso,
        status: 'todo',
      },
      {
        id: 'sub-regular',
        project_id: 'prj-1',
        is_stage: false,
        parent_task_id: 'mother-regular',
        name: 'Subtarea Hija',
        start_date: iso,
        due_date: iso,
        status: 'todo',
      },
    ],
    timeEntries: [
      {
        id: 'te-sub',
        project_id: 'prj-1',
        task_id: 'sub-regular',
        started_at: `${iso}T10:00:00Z`,
        ended_at: `${iso}T12:00:00Z`,
      },
    ],
    activeTab: 'gantt',
  });

  // La tarea madre debe acumular las 02:00h de su subtarea y tener control de colapso
  assert.match(html, /data-stage-id="mother-regular"/);
  assert.match(html, /Tarea Madre Normal · 02:00h/);
});

test('TiempoDia incluye botón calendario rápido, vista mensual estilo TMetric y vista Tareas sin filtro de fecha (TIQ-0005)', () => {
  const sampleProjects = [
    { id: 'p1', client_id: 'c1', name: 'Web Vuné', abbreviation: 'WV', color_hex: '#32C8E1', default_billable: true },
  ];
  const sampleTasks = [
    {
      id: 't-nodate',
      task_code: 'TAR-0099',
      project_id: 'p1',
      name: 'Tarea sin fecha ni horas',
      status: 'todo',
      is_billable: true,
      tag: 'Diseño',
      start_date: null,
      due_date: null,
      elapsedLabel: '00:00',
    },
  ];
  const sampleEntries = [
    {
      id: 'e1',
      project_id: 'p1',
      task_id: null,
      description: 'Actualización web',
      tag: 'Programación',
      is_billable: true,
      started_at: '2026-12-02T13:00:00.000Z',
      ended_at: '2026-12-02T14:30:00.000Z',
    },
  ];

  const htmlMonth = renderTiempoDia({
    selectedDate: '2026-12-17',
    viewMode: 'month',
    projects: sampleProjects,
    tasks: sampleTasks,
    timeEntries: sampleEntries,
  });
  assert.match(htmlMonth, /id="date-picker-trigger"/);
  assert.match(htmlMonth, /id="date-picker-input"/);
  assert.match(htmlMonth, /id="tiempo-tab-month"/);
  assert.match(htmlMonth, /id="tiempo-tab-tasks"/);
  assert.match(htmlMonth, /Mis hojas de horas/);
  assert.match(htmlMonth, /Actualización web/);

  const htmlTasks = renderTiempoDia({
    selectedDate: '2026-12-17',
    viewMode: 'tasks',
    projects: sampleProjects,
    tasks: sampleTasks,
    timeEntries: sampleEntries,
  });
  assert.match(htmlTasks, /Todas las tareas/);
  assert.match(htmlTasks, /Tarea sin fecha ni horas/);
  assert.match(htmlTasks, /TAR-0099/);
  assert.match(htmlTasks, /class="[^"]*hidden[^"]*"[^>]*id="tiempo-date-controls"|id="tiempo-date-controls"[^>]*class="[^"]*hidden/);
});

test('Ticketera usa el nombre Ticketera y renderiza conversación interna con comentarios', () => {
  const html = renderTiquetera({
    tickets: [
      {
        id: 'tk-1',
        ticket_code: 'TIQ-0001',
        title: 'Ejemplo de ticket',
        description: 'Detalle',
        category: 'idea',
        status: 'open',
        priority: 'medium',
        created_by: 'u1',
        created_at: '2026-12-17T15:00:00.000Z',
        comments: [
          {
            id: 'cm-1',
            ticket_id: 'tk-1',
            body: 'Primer comentario del hilo interno',
            created_by: 'u1',
            created_at: '2026-12-17T15:10:00.000Z',
            author: { id: 'u1', full_name: 'Román', avatar_initials: 'RV' },
          },
        ],
      },
    ],
    currentUser: { id: 'u1', full_name: 'Román', role: 'designer', time_format: '24h' },
    openThreadId: 'tk-1',
  });
  assert.match(html, /Ticketera interna/);
  assert.doesNotMatch(html, /Tiquetera interna/);
  assert.match(html, /Conversación \(1\)/);
  assert.match(html, /Primer comentario del hilo interno/);
  assert.match(html, /class="ticket-comment-form/);
});
