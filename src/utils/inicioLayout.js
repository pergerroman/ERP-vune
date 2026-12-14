export const TOP_SPAN_OPTIONS = [[3, '3/12 (1/4)'], [4, '4/12 (1/3)'], [6, '6/12 (1/2)'], [8, '8/12 (2/3)'], [12, '12/12 (Ancho)']];
export const COL_SPAN_OPTIONS = [[2, '2/12'], [3, '3/12'], [4, '4/12'], [5, '5/12'], [6, '6/12'], [8, '8/12'], [9, '9/12'], [12, '12/12']];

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
].map(([id, category, title, colSpan]) => ({ id, category, title, colSpan, visible: true }));

export function getBlockMeta(id, customKpis = []) {
  const base = BASE_INICIO_BLOCKS.find((block) => block.id === id);
  if (base) return { ...base };
  if (String(id).startsWith('custom_kpi:')) {
    const kpi = customKpis.find((item) => String(item.id) === String(id).slice('custom_kpi:'.length));
    return { id, category: 'KPI propio', title: kpi?.name || 'Indicador propio', colSpan: 4, kpi };
  }
  return { id, category: 'Bloque', title: String(id), colSpan: 4 };
}

const isKpi = (id) => String(id).startsWith('kpi_') || String(id).startsWith('custom_kpi:');
const safeSpan = (value, fallback = 4) => Math.max(1, Math.min(12, Number(value) || fallback));
const unique = (items) => [...new Set(items)];

function defaultLayout(customKpis) {
  const topBlocks = ['kpi_hours_today', 'kpi_weekly_balance', 'kpi_monthly_billable', ...customKpis.filter((kpi) => kpi.is_active).map((kpi) => `custom_kpi:${kpi.id}`)].map((id) => ({ id, colSpan: 4 }));
  return {
    version: 2,
    topBlocks,
    columns: [
      { id: 'col-1', title: 'Columna 1', colSpan: 5, blocks: ['tasks_today', 'team_assignments'] },
      { id: 'col-2', title: 'Columna 2', colSpan: 3, blocks: ['calendar_mini', 'overdue_tasks'] },
      { id: 'col-3', title: 'Columna 3', colSpan: 4, blocks: ['projects_progress', 'client_dependencies'] },
    ],
    hidden: [],
  };
}

function migrateV1(savedLayout, customKpis) {
  const layout = defaultLayout(customKpis);
  const blocks = savedLayout.blocks || [];
  if (!blocks.length) return layout;
  const visible = blocks.filter((block) => block.visible !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const byId = new Map(visible.map((block) => [block.id, block]));
  const topBlocks = visible.filter((block) => isKpi(block.id)).map((block) => ({ id: block.id, colSpan: safeSpan(block.colSpan) }));
  const operational = visible.filter((block) => !isKpi(block.id)).map((block) => block.id);
  const columns = layout.columns.map((column) => ({ ...column, blocks: [] }));
  operational.forEach((id, index) => columns[index % columns.length].blocks.push(id));
  const hidden = unique(blocks.filter((block) => block.visible === false).map((block) => block.id));
  const known = new Set([...topBlocks.map((block) => block.id), ...columns.flatMap((column) => column.blocks), ...hidden]);
  for (const block of blocks) if (!known.has(block.id) && byId.has(block.id)) columns[0].blocks.push(block.id);
  return { version: 2, topBlocks, columns, hidden };
}

export function resolveInicioLayout(savedLayout, customKpis = []) {
  const base = defaultLayout(customKpis);
  const isCustom = Boolean(savedLayout && (savedLayout.version === 1 ? savedLayout.blocks?.length : savedLayout.topBlocks || savedLayout.columns || savedLayout.hidden));
  let source = savedLayout?.version === 1 ? migrateV1(savedLayout, customKpis) : savedLayout?.version === 2 ? savedLayout : base;
  const allBlocksMap = new Map([...BASE_INICIO_BLOCKS, ...customKpis.filter((kpi) => kpi.is_active).map((kpi) => getBlockMeta(`custom_kpi:${kpi.id}`, customKpis))].map((block) => [block.id, block]));
  for (const block of savedLayout?.blocks || []) if (!allBlocksMap.has(block.id)) allBlocksMap.set(block.id, { ...getBlockMeta(block.id, customKpis), ...block });
  const hidden = unique((source.hidden || []).filter((id) => allBlocksMap.has(id)));
  const used = new Set(hidden);
  const topBlocks = (source.topBlocks || []).filter((block) => allBlocksMap.has(block.id) && !used.has(block.id)).map((block) => { used.add(block.id); return { ...allBlocksMap.get(block.id), ...block, colSpan: safeSpan(block.colSpan) }; });
  const columns = (source.columns || []).map((column, index) => ({ ...column, id: column.id || `col-${index + 1}`, title: column.title || `Columna ${index + 1}`, colSpan: safeSpan(column.colSpan, 4), blocks: unique(column.blocks || []).filter((id) => allBlocksMap.has(id) && !used.has(id)).map((id) => { used.add(id); return id; }) }));
  if (!columns.length) columns.push({ id: 'col-1', title: 'Columna 1', colSpan: 12, blocks: [] });
  for (const [id] of allBlocksMap) if (!used.has(id)) (isKpi(id) ? topBlocks : columns[0].blocks).push(isKpi(id) ? { ...allBlocksMap.get(id), colSpan: 4 } : id);
  return { isCustom, version: 2, topBlocks, columns, hidden, allBlocksMap };
}

export function serializeInicioLayout(layout) {
  return { version: 2, topBlocks: layout.topBlocks.map(({ id, colSpan }) => ({ id, colSpan: safeSpan(colSpan) })), columns: layout.columns.map(({ id, title, colSpan, blocks }) => ({ id, title, colSpan: safeSpan(colSpan), blocks: [...blocks] })), hidden: unique(layout.hidden) };
}
