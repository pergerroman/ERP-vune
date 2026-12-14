export const COL_SPAN_OPTIONS = [
  [3, '1/4'], [4, '1/3'], [5, 'Medio'], [6, '1/2'], [8, '2/3'], [12, 'Ancho'],
];

export const COL_SPAN_CLASSES = {
  3: 'lg:col-span-3', 4: 'lg:col-span-4', 5: 'lg:col-span-5',
  6: 'lg:col-span-6', 8: 'lg:col-span-8', 12: 'lg:col-span-12',
};

export const BASE_INICIO_BLOCKS = [
  ['kpi_hours_today', 'KPI', 'Horas registradas hoy', 4],
  ['kpi_weekly_balance', 'KPI', 'Balance semanal', 4],
  ['kpi_monthly_billable', 'KPI', 'Monto facturable mes total', 4],
  ['tasks_today', 'Operación', 'Tareas para hoy', 5],
  ['calendar_mini', 'Agenda', 'Calendario reducción', 3],
  ['projects_progress', 'Proyectos', 'Proyecto avance', 4],
  ['team_assignments', 'Equipo', 'Total de asignaciones', 5],
  ['overdue_tasks', 'Alertas', 'Tareas vencidas / urgentes', 3],
  ['client_dependencies', 'Clientes', 'Dependencias cliente', 4],
].map(([id, category, title, colSpan], order) => ({ id, category, title, colSpan, visible: true, order }));

export function resolveInicioLayout(savedLayout, customKpis = []) {
  const base = [...BASE_INICIO_BLOCKS];
  const activeKpis = customKpis.filter((kpi) => kpi.is_active).map((kpi, index) => ({
    id: `custom_kpi:${kpi.id}`, category: 'KPI propio', title: kpi.name,
    colSpan: 4, visible: true, order: base.length + index, kpi,
  }));
  const all = [...base, ...activeKpis];
  const saved = new Map((savedLayout?.blocks || []).map((block) => [block.id, block]));
  const blocks = all.map((block) => {
    const override = saved.get(block.id);
    return override ? { ...block, ...override, title: block.title, category: block.category } : block;
  });
  if (savedLayout?.blocks?.length) {
    for (const block of savedLayout.blocks) {
      if (!blocks.some((candidate) => candidate.id === block.id)) blocks.push({ ...block, category: 'KPI propio', title: block.title || 'Indicador propio', colSpan: block.colSpan || 4 });
    }
  }
  blocks.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return { isCustom: Boolean(savedLayout?.blocks?.length), blocks };
}

export function serializeInicioLayout(blocks) {
  return { version: 1, blocks: blocks.map((b, index) => ({ id: b.id, visible: b.visible !== false, colSpan: b.colSpan, order: index })) };
}
