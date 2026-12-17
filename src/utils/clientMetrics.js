import { toArs } from './formatters.js';

function getEntryDurationSeconds(entry, refMs, windowEndMs = null) {
  if (entry.started_at) {
    const startMs = new Date(entry.started_at).getTime();
    if (Number.isNaN(startMs)) return 0;
    const rawEndMs = entry.ended_at ? new Date(entry.ended_at).getTime() : refMs;
    if (Number.isNaN(rawEndMs)) return 0;
    const effectiveEndMs = windowEndMs != null ? Math.min(rawEndMs, windowEndMs) : rawEndMs;
    return Math.max(0, (effectiveEndMs - startMs) / 1000);
  }
  return Math.max(0, Number(entry.duration_seconds) || 0);
}

export function computeClientMetrics({
  client,
  projects = [],
  timeEntries = [],
  exchangeRate = null,
  now = new Date(),
} = {}) {
  const refDate = now instanceof Date ? now : new Date(now);
  const refMs = refDate.getTime();
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  const monthStart = new Date(year, month, 1, 0, 0, 0, 0);
  const monthEnd = new Date(year, month + 1, 1, 0, 0, 0, 0);
  const lastMonthStart = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const lastMonthEnd = monthStart;

  const clientId = client?.id ?? null;
  const linkedProjects = (projects || []).filter(
    (project) => (project.client_id ?? project.clientId ?? project.client?.id) === clientId && !project.deleted_at
  );
  const projectMap = new Map(linkedProjects.map((project) => [project.id, project]));

  let rawMonthHours = 0;
  let weightedMonthHours = 0;

  // Sumamos siempre directamente desde timeEntries (nunca desde tasks.elapsedSeconds) para evitar doble conteo.
  const entriesByProject = new Map();
  for (const entry of timeEntries || []) {
    const project = projectMap.get(entry.project_id);
    if (!project) continue;
    if (!entriesByProject.has(project.id)) entriesByProject.set(project.id, []);
    entriesByProject.get(project.id).push(entry);

    const startedAt = entry.started_at ? new Date(entry.started_at) : null;
    const inCurrentMonth = startedAt
      ? startedAt >= monthStart && startedAt < monthEnd
      : entry.duration_seconds != null;

    if (inCurrentMonth) {
      const hours = getEntryDurationSeconds(entry, refMs, monthEnd.getTime()) / 3600;
      const rawFactor = Number(project.usage_factor ?? 1);
      const factor = Number.isFinite(rawFactor) && rawFactor > 0 ? rawFactor : 1;
      rawMonthHours += hours;
      weightedMonthHours += hours * factor;
    }
  }

  const rawLimit = client?.monthly_hour_limit != null && client.monthly_hour_limit !== ''
    ? Number(client.monthly_hour_limit)
    : null;
  const monthlyLimit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : null;
  const limitPct = monthlyLimit ? (weightedMonthHours / monthlyLimit) * 100 : null;
  const alertLevel = limitPct === null
    ? 'none'
    : limitPct >= 75
      ? 'danger'
      : limitPct >= 50
        ? 'warn'
        : 'ok';

  let totalBillingArs = 0;
  let lastMonthBillingArs = 0;
  let totalAllHours = 0;
  let hasUnconvertedUsd = false;
  const hourlyRatesArs = [];

  for (const project of linkedProjects) {
    const currency = project.currency || 'ARS';
    const isUsd = ['USD', 'U$D'].includes(String(currency).trim().toUpperCase());
    if (isUsd && !(Number(exchangeRate) > 0)) hasUnconvertedUsd = true;

    const projectEntries = entriesByProject.get(project.id) || [];
    let projectAllHours = 0;
    let projectBillableHours = 0;
    let projectLastMonthHours = 0;
    let projectLastMonthBillableHours = 0;

    for (const entry of projectEntries) {
      const hours = getEntryDurationSeconds(entry, refMs) / 3600;
      projectAllHours += hours;
      if (entry.is_billable) projectBillableHours += hours;

      if (entry.started_at) {
        const started = new Date(entry.started_at);
        if (started >= lastMonthStart && started < lastMonthEnd) {
          const lmHours = getEntryDurationSeconds(entry, refMs, lastMonthEnd.getTime()) / 3600;
          projectLastMonthHours += lmHours;
          if (entry.is_billable) projectLastMonthBillableHours += lmHours;
        }
      }
    }

    totalAllHours += projectAllHours;

    if (project.billing_type === 'fixed') {
      const fixedArs = toArs(Number(project.fixed_amount || 0), currency, exchangeRate) ?? 0;
      totalBillingArs += fixedArs;
      if (projectAllHours > 0 && projectLastMonthHours > 0) {
        lastMonthBillingArs += fixedArs * (projectLastMonthHours / projectAllHours);
      } else if (projectAllHours === 0 && project.created_at) {
        const createdAt = new Date(project.created_at);
        if (createdAt >= lastMonthStart && createdAt < lastMonthEnd) {
          lastMonthBillingArs += fixedArs;
        }
      }
    } else {
      const rateArs = toArs(Number(project.hourly_rate || 0), currency, exchangeRate) ?? 0;
      if (rateArs > 0) hourlyRatesArs.push(rateArs);
      totalBillingArs += projectBillableHours * rateArs;
      lastMonthBillingArs += projectLastMonthBillableHours * rateArs;
    }
  }

  const avgHourlyRateArs = totalAllHours > 0
    ? totalBillingArs / totalAllHours
    : (hourlyRatesArs.length
      ? hourlyRatesArs.reduce((sum, rate) => sum + rate, 0) / hourlyRatesArs.length
      : 0);

  return {
    linkedProjects,
    rawMonthHours,
    weightedMonthHours,
    monthlyLimit,
    limitPct,
    alertLevel,
    totalBillingArs,
    lastMonthBillingArs,
    avgHourlyRateArs,
    hasUnconvertedUsd,
  };
}
