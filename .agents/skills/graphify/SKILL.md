---
name: graphify
description: >-
  Consulta y actualiza el grafo de conocimiento AST local de ERP-vune (graphify-out/graph.json)
  para mapear relaciones entre src/pages/, src/services/, src/components/, src/utils/ y tests/ antes
  de hacer búsquedas extensas o cambios transversales. Usar cuando se explore arquitectura, impacto
  de un refactor, llamadores de una función o estructura completa del repositorio. No usar para
  ediciones triviales de 1 línea en un archivo ya conocido.
---

# Graphify — Grafo de Conocimiento AST (`ERP-vune`)

Skill local adaptada de `Graphify-Labs/graphify` (MIT / Apache-2.0) para navegar `ERP-vune` con bajo consumo de tokens usando el índice determinístico generado en `graphify-out/`.

## Cuándo consultarlo

- Antes de refactorizar un servicio en `src/services/` (`workspace.js`, `clients.js`, `projects.js`, `tasks.js`, `tickets.js`) o utilidades centrales (`formatters.js`, `errors.js`, `colors.js`).
- Al analizar impacto transversal entre rutas (`src/main.js`), componentes (`Shell.js`, `TaskModal.js`, `OnboardingGuide.js`) y páginas (`src/pages/*.js`).
- Al incorporar un agente o sesión nueva para orientarse sin leer decenas de archivos enteros.

## Comandos rápidos (solo lectura sobre el grafo existente)

```sh
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"

# 1. Consultar vecindario de un símbolo o módulo (BFS con tope de tokens)
graphify query "requireSupabase" --budget 600

# 2. Explicar un nodo y sus conexiones directas
graphify explain "loadWorkspaceData"

# 3. Trazar camino más corto entre dos nodos
graphify path "renderClientes" "clients.js"
```

Si `graphify-out/graph.json` no existe o el código cambió mucho, regenerá el grafo AST local (sin costo de tokens LLM):

```sh
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
uv tool run --from graphifyy python -c '
from pathlib import Path
from graphify.detect import detect
from graphify.extract import extract
from graphify.build import build_from_json
from graphify.cluster import cluster, score_all
from graphify.analyze import god_nodes, surprising_connections, suggest_questions
from graphify.report import generate
from graphify.export import to_json, to_html

root = Path("."); out = Path("graphify-out"); out.mkdir(exist_ok=True)
det = detect(root)
code_files = [Path(f) for f in det.get("files", {}).get("code", [])]
G = build_from_json(extract(code_files))
communities = cluster(G); cohesion = score_all(G, communities)
gods = god_nodes(G); surprises = surprising_connections(G, communities)
labels = {cid: f"Comunidad {cid}" for cid in communities}
report = generate(G, communities, cohesion, labels, gods, surprises, det, {"input": 0, "output": 0}, ".", suggested_questions=suggest_questions(G, communities, labels))
(out / "GRAPH_REPORT.md").write_text(report, encoding="utf-8")
to_json(G, communities, str(out / "graph.json"))
to_html(G, communities, str(out / "graph.html"), community_labels=labels)
'
```

## Límites en `ERP-vune`

- **Nunca** indexar ni exponer `docs/credenciales-correos.local.md`, `.env`, `.env.local` ni secretos de Supabase/cPanel.
- `graphify-out/` está excluido en `.gitignore` porque es un artefacto local regenerable.
- Si el grafo devuelve resultados truncados o desactualizados, verificar siempre contra los archivos reales en `src/` antes de editar.
