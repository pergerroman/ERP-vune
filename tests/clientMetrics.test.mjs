import test from 'node:test';
import assert from 'node:assert/strict';

import { computeClientMetrics } from '../src/utils/clientMetrics.js';

function hours(n) {
  return n * 3600 * 1000;
}

test('computeClientMetrics distingue horas reales vs ponderadas por usage_factor y calcula umbrales 50% / 75%', () => {
  const now = new Date(2026, 11, 17, 15, 0, 0); // 2026-12-17 15:00 local
  const baseStart = new Date(2026, 11, 10, 9, 0, 0);

  const client = { id: 'cli-1', monthly_hour_limit: 10 };
  const projects = [
    { id: 'p-2x', client_id: 'cli-1', billing_type: 'hourly', hourly_rate: 1000, currency: 'ARS', usage_factor: 2 },
    { id: 'p-15x', client_id: 'cli-1', billing_type: 'hourly', hourly_rate: 1000, currency: 'ARS', usage_factor: 1.5 },
  ];

  // p-2x: 3h * 2 = 6h ponderadas; p-15x: 2h * 1.5 = 3h ponderadas => raw = 5h, weighted = 9h (90% -> danger)
  const entriesDanger = [
    {
      id: 'e1',
      project_id: 'p-2x',
      started_at: baseStart.toISOString(),
      ended_at: new Date(baseStart.getTime() + hours(3)).toISOString(),
      is_billable: true,
    },
    {
      id: 'e2',
      project_id: 'p-15x',
      started_at: baseStart.toISOString(),
      ended_at: new Date(baseStart.getTime() + hours(2)).toISOString(),
      is_billable: true,
    },
  ];

  const danger = computeClientMetrics({ client, projects, timeEntries: entriesDanger, now });
  assert.equal(danger.rawMonthHours, 5);
  assert.equal(danger.weightedMonthHours, 9);
  assert.equal(danger.monthlyLimit, 10);
  assert.equal(danger.limitPct, 90);
  assert.equal(danger.alertLevel, 'danger');

  // Exactamente 75% (7.5h ponderadas sobre límite 10h) -> danger
  const exact75 = computeClientMetrics({
    client,
    projects: [projects[1]],
    timeEntries: [
      {
        id: 'e-75',
        project_id: 'p-15x',
        started_at: baseStart.toISOString(),
        ended_at: new Date(baseStart.getTime() + hours(5)).toISOString(),
        is_billable: true,
      },
    ],
    now,
  });
  assert.equal(exact75.rawMonthHours, 5);
  assert.equal(exact75.weightedMonthHours, 7.5);
  assert.equal(exact75.limitPct, 75);
  assert.equal(exact75.alertLevel, 'danger');

  // Exactamente 50% (2.5h * 2 = 5h ponderadas sobre límite 10h) -> warn
  const exact50 = computeClientMetrics({
    client,
    projects: [projects[0]],
    timeEntries: [
      {
        id: 'e-50',
        project_id: 'p-2x',
        started_at: baseStart.toISOString(),
        ended_at: new Date(baseStart.getTime() + hours(2.5)).toISOString(),
        is_billable: true,
      },
    ],
    now,
  });
  assert.equal(exact50.rawMonthHours, 2.5);
  assert.equal(exact50.weightedMonthHours, 5);
  assert.equal(exact50.limitPct, 50);
  assert.equal(exact50.alertLevel, 'warn');

  // Debajo de 50% (2h * 2 = 4h ponderadas = 40%) -> ok
  const okMetrics = computeClientMetrics({
    client,
    projects: [projects[0]],
    timeEntries: [
      {
        id: 'e-40',
        project_id: 'p-2x',
        started_at: baseStart.toISOString(),
        ended_at: new Date(baseStart.getTime() + hours(2)).toISOString(),
        is_billable: true,
      },
    ],
    now,
  });
  assert.equal(okMetrics.limitPct, 40);
  assert.equal(okMetrics.alertLevel, 'ok');

  // Sin límite mensual configurado -> none
  const noLimit = computeClientMetrics({
    client: { id: 'cli-1', monthly_hour_limit: null },
    projects: [projects[0]],
    timeEntries: entriesDanger,
    now,
  });
  assert.equal(noLimit.monthlyLimit, null);
  assert.equal(noLimit.limitPct, null);
  assert.equal(noLimit.alertLevel, 'none');
});

test('computeClientMetrics evita doble conteo sumando directamente timeEntries', () => {
  const now = new Date(2026, 11, 17, 15, 0, 0);
  const start = new Date(2026, 11, 12, 10, 0, 0);

  const client = { id: 'cli-anti-dc', monthly_hour_limit: 20 };
  // Incluso si el proyecto trae tareas con elapsedSeconds acumulados (madre + subtareas), solo se suman timeEntries.
  const projects = [
    {
      id: 'p1',
      client_id: 'cli-anti-dc',
      billing_type: 'hourly',
      hourly_rate: 5000,
      currency: 'ARS',
      usage_factor: 1,
      tasks: [
        { id: 'mother', is_stage: true, elapsedSeconds: 36000 },
        { id: 'sub1', parent_task_id: 'mother', elapsedSeconds: 18000 },
      ],
    },
  ];
  const timeEntries = [
    {
      id: 'te1',
      project_id: 'p1',
      task_id: 'sub1',
      started_at: start.toISOString(),
      ended_at: new Date(start.getTime() + hours(2)).toISOString(),
      is_billable: true,
    },
    {
      id: 'te2',
      project_id: 'p1',
      task_id: 'mother',
      started_at: new Date(start.getTime() + hours(3)).toISOString(),
      ended_at: new Date(start.getTime() + hours(4)).toISOString(),
      is_billable: true,
    },
  ];

  const metrics = computeClientMetrics({ client, projects, timeEntries, now });
  assert.equal(metrics.rawMonthHours, 3);
  assert.equal(metrics.weightedMonthHours, 3);
  assert.equal(metrics.totalBillingArs, 15000);
});

test('computeClientMetrics calcula facturación total, último mes, valor hora promedio y marca USD sin cotización', () => {
  const now = new Date(2026, 11, 17, 15, 0, 0); // Diciembre 2026 (último mes = Noviembre 2026)
  const novStart = new Date(2026, 10, 15, 10, 0, 0);
  const decStart = new Date(2026, 11, 5, 10, 0, 0);

  const client = { id: 'cli-bil' };
  const projects = [
    {
      id: 'p-ars-hourly',
      client_id: 'cli-bil',
      billing_type: 'hourly',
      hourly_rate: 10000,
      currency: 'ARS',
    },
    {
      id: 'p-usd-fixed',
      client_id: 'cli-bil',
      billing_type: 'fixed',
      fixed_amount: 500,
      currency: 'USD',
    },
  ];

  const timeEntries = [
    // p-ars-hourly: 2h facturables en Nov + 2h no facturables en Dic => totalBilling = 20.000, lastMonth = 20.000
    {
      id: 'e-nov',
      project_id: 'p-ars-hourly',
      started_at: novStart.toISOString(),
      ended_at: new Date(novStart.getTime() + hours(2)).toISOString(),
      is_billable: true,
    },
    {
      id: 'e-dec-nb',
      project_id: 'p-ars-hourly',
      started_at: decStart.toISOString(),
      ended_at: new Date(decStart.getTime() + hours(2)).toISOString(),
      is_billable: false,
    },
    // p-usd-fixed: 1h en Nov y 1h en Dic => 50% en Nov
    {
      id: 'e-usd-nov',
      project_id: 'p-usd-fixed',
      started_at: novStart.toISOString(),
      ended_at: new Date(novStart.getTime() + hours(1)).toISOString(),
      is_billable: true,
    },
    {
      id: 'e-usd-dec',
      project_id: 'p-usd-fixed',
      started_at: decStart.toISOString(),
      ended_at: new Date(decStart.getTime() + hours(1)).toISOString(),
      is_billable: true,
    },
  ];

  // Sin tipo de cambio: hasUnconvertedUsd === true, no inventa cotización
  const withoutRate = computeClientMetrics({ client, projects, timeEntries, exchangeRate: null, now });
  assert.equal(withoutRate.hasUnconvertedUsd, true);
  assert.equal(withoutRate.totalBillingArs, 20000);
  assert.equal(withoutRate.lastMonthBillingArs, 20000);
  assert.equal(withoutRate.avgHourlyRateArs, 20000 / 6); // 6h totales registradas

  // Con tipo de cambio 1200: 500 USD = 600.000 ARS (50% = 300.000 en Nov)
  const withRate = computeClientMetrics({ client, projects, timeEntries, exchangeRate: 1200, now });
  assert.equal(withRate.hasUnconvertedUsd, false);
  assert.equal(withRate.totalBillingArs, 620000);
  assert.equal(withRate.lastMonthBillingArs, 320000);
  assert.equal(withRate.avgHourlyRateArs, 620000 / 6);
});

test('computeClientMetrics excluye proyectos en papelera (deleted_at != null)', () => {
  const now = new Date(2026, 11, 17, 15, 0, 0);
  const decStart = new Date(2026, 11, 10, 10, 0, 0);

  const client = { id: 'cli-trash', monthly_hour_limit: 10 };
  const projects = [
    {
      id: 'p-active',
      client_id: 'cli-trash',
      billing_type: 'hourly',
      hourly_rate: 4000,
      currency: 'ARS',
      usage_factor: 1,
      deleted_at: null,
    },
    {
      id: 'p-trashed',
      client_id: 'cli-trash',
      billing_type: 'fixed',
      fixed_amount: 1000,
      currency: 'USD',
      usage_factor: 3,
      deleted_at: '2026-12-15T12:00:00.000Z',
    },
  ];

  const timeEntries = [
    {
      id: 'e-act',
      project_id: 'p-active',
      started_at: decStart.toISOString(),
      ended_at: new Date(decStart.getTime() + hours(2)).toISOString(),
      is_billable: true,
    },
    {
      id: 'e-del',
      project_id: 'p-trashed',
      started_at: decStart.toISOString(),
      ended_at: new Date(decStart.getTime() + hours(5)).toISOString(),
      is_billable: true,
    },
  ];

  const metrics = computeClientMetrics({ client, projects, timeEntries, exchangeRate: null, now });
  assert.equal(metrics.linkedProjects.length, 1);
  assert.equal(metrics.linkedProjects[0].id, 'p-active');
  assert.equal(metrics.rawMonthHours, 2);
  assert.equal(metrics.weightedMonthHours, 2);
  assert.equal(metrics.totalBillingArs, 8000);
  assert.equal(metrics.hasUnconvertedUsd, false);
});
