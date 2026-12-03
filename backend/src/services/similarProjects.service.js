import { query } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import { getStoreOptimization } from './optimization.service.js';
import { runPreviewEngine } from './engine.service.js';

// Explore Projects (panel recommendation, Nov 3 2026 defense): find shared
// projects most like a given size, by floor area, storeys and budget ceiling,
// ranked by the user. Rule-based: a weighted closeness score, no AI. A project
// only appears if its owner shared it (migration 046) and it is Complete
// (brand selection saved). The project name is shown, never the owner or location.
export const SIMILARITY_PARAMS = ['area', 'storeys', 'budget'];
const RANK_WEIGHTS = [3, 2, 1]; // 1st, 2nd and 3rd most important
export const EXPLORE_PAGE_SIZE = 10;
// Shown with each project so the user can compare sizes at a glance.
const KEY_MATERIALS = ['hollowBlocks', 'cement', 'steelRebar'];

// 1 when equal, lower the further apart: 100 vs 80 gives 0.8.
export function closeness(a, b) {
  const x = Number(a), y = Number(b);
  if (!(x > 0) || !(y > 0)) return 0;
  return 1 - Math.abs(x - y) / Math.max(x, y);
}

// "area,storeys,budget" -> the same as an array. Must name all 3 once.
export function parseOrder(raw) {
  if (raw == null || raw === '') return [...SIMILARITY_PARAMS];
  const order = String(raw).split(',').map((p) => p.trim());
  const valid = order.length === 3 && SIMILARITY_PARAMS.every((p) => order.includes(p));
  if (!valid) throw new HttpError(400, 'order must list area, storeys and budget once each, most important first.');
  return order;
}

const VALUE_OF = { area: 'floorArea', storeys: 'storeys', budget: 'budgetCeiling' };

// Match score from 0 to 100 and the closeness of each parameter. A parameter
// the target leaves out (null) is skipped and its weight not counted.
export function matchScore(target, other, order) {
  const parts = {
    area: closeness(target.floorArea, other.floorArea),
    storeys: Number(target.storeys) === Number(other.storeys) ? 1 : 0,
    budget: closeness(target.budgetCeiling, other.budgetCeiling),
  };
  let total = 0, weightSum = 0;
  order.forEach((param, i) => {
    if (target[VALUE_OF[param]] == null) return;
    total += RANK_WEIGHTS[i] * parts[param];
    weightSum += RANK_WEIGHTS[i];
  });
  return { score: weightSum ? Math.round((total / weightSum) * 1000) / 10 : 0, parts };
}

const LATEST_CURRENT = `er.id = (SELECT e.id FROM estimation_results e WHERE e.project_id = p.id AND e.is_current = 1
                                 ORDER BY e.computed_at DESC, e.id DESC LIMIT 1)`;
// Same as the Complete tag on the Projects page: a brand selection was saved.
const COMPLETE = 'EXISTS(SELECT 1 FROM project_brand_selections b WHERE b.project_id = p.id)';

export const EXPLORE_VIEWS = ['all', 'mine', 'saved'];

// Shared Complete projects with a current estimate. view 'mine' keeps the
// viewer's own, 'saved' the ones the viewer saved.
async function sharedProjects(viewerId, view = 'all') {
  const extra = { all: '', mine: 'AND p.user_id = ?', saved: 'AND EXISTS(SELECT 1 FROM explore_saves s WHERE s.project_id = p.id AND s.user_id = ?)' }[view];
  return query(
    `SELECT p.id, p.user_id, p.project_name, p.storeys, p.budget_ceiling, p.share_floor_plan, p.shared_at,
            er.id AS estimation_id, er.floor_area
     FROM projects p JOIN estimation_results er ON er.project_id = p.id
     WHERE p.status = 'parsed' AND p.share_in_explore = 1 AND er.floor_area > 0 AND ${COMPLETE} AND ${LATEST_CURRENT} ${extra}`,
    view === 'all' ? [] : [viewerId],
  );
}

// How many users saved a project (shown to its owner only).
async function saveCount(projectId) {
  const [{ n }] = await query('SELECT COUNT(*) AS n FROM explore_saves WHERE project_id = ?', [projectId]);
  return Number(n);
}

// Ids of the projects the viewer saved, to mark each card.
async function savedIds(viewerId) {
  const rows = await query('SELECT project_id FROM explore_saves WHERE user_id = ?', [viewerId]);
  return new Set(rows.map((r) => r.project_id));
}

const specsOf = (row) => ({ floorArea: Number(row.floor_area), storeys: row.storeys, budgetCeiling: Number(row.budget_ceiling) });

// What a card shows: project name, size label, specs, cost at today's prices, key quantities.
async function describe(row, viewerId, saved = new Set()) {
  const specs = specsOf(row);
  const items = await query(
    'SELECT material_key, name, quantity, unit FROM estimation_line_items WHERE estimation_id = ? AND material_key IN (?)',
    [row.estimation_id, KEY_MATERIALS],
  );
  // Cheapest store that sells every material, at today's prices, so every
  // project is priced the same way.
  const stores = await getStoreOptimization(row.id);
  const best = stores.find((s) => s.isCheapest) ?? null;
  return {
    projectName: row.project_name,
    label: `${specs.storeys}-storey house · ${Math.round(specs.floorArea)} m²`,
    ...specs,
    estimatedTotal: best ? best.optimizedTotal : null,
    costPerSqm: best ? Math.round((best.optimizedTotal / specs.floorArea) * 100) / 100 : null,
    storeName: best ? best.name : null,
    quantities: KEY_MATERIALS
      .map((key) => items.find((it) => it.material_key === key))
      .filter(Boolean)
      .map((it) => ({ key: it.material_key, name: it.name, quantity: Number(it.quantity), unit: it.unit })),
    hasFloorPlan: Boolean(row.share_floor_plan),
    sharedAt: row.shared_at ?? null,
    isYours: row.user_id === viewerId,
    isSaved: saved.has(row.id),
    // Save count only for the owner; other users never see it.
    ...(row.user_id === viewerId ? { saves: await saveCount(row.id) } : {}),
  };
}

function rank(target, rows, order) {
  return rows
    .map((row) => ({ row, ...matchScore(target, specsOf(row), order) }))
    // Best score first; ties go to the closer floor area, then the newer project.
    .sort((a, b) => b.score - a.score || b.parts.area - a.parts.area || b.row.id - a.row.id);
}

// Search values from the query string. Blank means "not used".
function parseSearch(q) {
  const num = (v, name) => {
    if (v == null || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, `${name} must be a number above 0.`);
    return n;
  };
  const storeys = q.storeys == null || q.storeys === '' ? null : Number(q.storeys);
  if (storeys !== null && ![1, 2].includes(storeys)) throw new HttpError(400, 'storeys must be 1 or 2.');
  return { floorArea: num(q.area, 'area'), storeys, budgetCeiling: num(q.budget, 'budget') };
}

// ?similarTo=<id>: search with one of the viewer's own projects' specs
// (Find similar projects on the Results page). That project is left out.
async function similarTarget(id, viewerId) {
  const [row] = await query(
    `SELECT p.id, p.user_id, p.project_name, p.storeys, p.budget_ceiling, er.floor_area
     FROM projects p JOIN estimation_results er ON er.project_id = p.id
     WHERE p.id = ? AND p.status = 'parsed' AND ${LATEST_CURRENT}`,
    [id],
  );
  if (!row || row.user_id !== viewerId) throw new HttpError(404, 'Project not found.');
  return { id: row.id, projectName: row.project_name, ...specsOf(row) };
}

/**
 * Explore feed: shared projects. view = all (everyone's), mine (the viewer's
 * shared ones) or saved (ones the viewer saved). With a search, sorted by
 * match %; without one, newest shared first. 10 per page.
 */
export async function exploreProjects(viewerId, q) {
  const view = q.view == null || q.view === '' ? 'all' : String(q.view);
  if (!EXPLORE_VIEWS.includes(view)) throw new HttpError(400, `view must be one of: ${EXPLORE_VIEWS.join(', ')}.`);
  const similarTo = q.similarTo ? await similarTarget(Number(q.similarTo), viewerId) : null;
  const target = similarTo
    ? { floorArea: similarTo.floorArea, storeys: similarTo.storeys, budgetCeiling: similarTo.budgetCeiling }
    : parseSearch(q);
  const order = parseOrder(q.order);
  const page = Math.max(1, Math.floor(Number(q.page) || 1));
  const searching = Object.values(target).some((v) => v != null);
  const rows = (await sharedProjects(viewerId, view)).filter((row) => row.id !== similarTo?.id);
  const saved = await savedIds(viewerId);
  const ranked = searching
    ? rank(target, rows, order)
    : rows.sort((a, b) => new Date(b.shared_at ?? 0) - new Date(a.shared_at ?? 0) || b.id - a.id).map((row) => ({ row }));
  const slice = ranked.slice((page - 1) * EXPLORE_PAGE_SIZE, page * EXPLORE_PAGE_SIZE);
  const items = [];
  for (const m of slice) {
    items.push({
      id: m.row.id,
      ...(searching ? { matchPercent: m.score } : {}),
      ...(await describe(m.row, viewerId, saved)),
    });
  }
  return { total: ranked.length, page, pageSize: EXPLORE_PAGE_SIZE, view, searching, order, similarTo, items };
}

// A shared Complete project (or the viewer's own), or 404 so others stay hidden.
async function loadVisible(id, viewerId) {
  const [row] = await query(
    `SELECT p.id, p.user_id, p.project_name, p.storeys, p.budget_ceiling, p.share_in_explore, ${COMPLETE} AS is_complete, p.share_floor_plan, p.shared_at,
            p.dxf_file_path, p.second_floor_dxf_path, p.floor_plan_preview, er.id AS estimation_id, er.floor_area
     FROM projects p JOIN estimation_results er ON er.project_id = p.id
     WHERE p.id = ? AND p.status = 'parsed' AND ${LATEST_CURRENT}`,
    [id],
  );
  if (!row || (row.user_id !== viewerId && !(row.share_in_explore && row.is_complete))) throw new HttpError(404, 'This project is not shared.');
  return row;
}

/** Explore detail: full material list and every store's total. */
export async function exploreProjectDetail(id, viewerId) {
  const row = await loadVisible(id, viewerId);
  const materials = await query(
    'SELECT material_key AS `key`, name, quantity, unit FROM estimation_line_items WHERE estimation_id = ? ORDER BY id',
    [row.estimation_id],
  );
  const stores = await getStoreOptimization(row.id);
  return {
    id: row.id,
    ...(await describe(row, viewerId, await savedIds(viewerId))),
    materials: materials.map((m) => ({ ...m, quantity: Number(m.quantity) })),
    stores: stores.map((s) => ({ name: s.name, total: s.optimizedTotal, complete: s.inStock, missing: s.missingMaterials.map((x) => x.name), recommended: s.isCheapest })),
  };
}

/**
 * Floor plan lines and shapes (no text), only if the owner shared the floor
 * plan. Built once from the saved DXF with engine/preview.py, then cached.
 */
export async function exploreFloorPlan(id, viewerId) {
  const row = await loadVisible(id, viewerId);
  if (!row.share_floor_plan && row.user_id !== viewerId) throw new HttpError(404, 'The owner did not share the floor plan.');
  const cached = typeof row.floor_plan_preview === 'string' ? JSON.parse(row.floor_plan_preview) : row.floor_plan_preview;
  if (cached) return cached;
  const preview = { ground: await runPreviewEngine({ dxfPath: row.dxf_file_path }) };
  if (row.second_floor_dxf_path) preview.second = await runPreviewEngine({ dxfPath: row.second_floor_dxf_path }).catch(() => null);
  await query('UPDATE projects SET floor_plan_preview = ? WHERE id = ?', [JSON.stringify(preview), row.id]);
  return preview;
}

/** Save another user's shared project, to find it again under Saved. */
export async function saveExploreProject(id, viewerId) {
  const row = await loadVisible(id, viewerId);
  if (row.user_id === viewerId) throw new HttpError(400, 'Your own shared projects are under My shared.');
  await query('INSERT IGNORE INTO explore_saves (user_id, project_id) VALUES (?, ?)', [viewerId, row.id]);
  return { saved: true };
}

/** Remove a save. Works even if the owner stopped sharing it. */
export async function unsaveExploreProject(id, viewerId) {
  await query('DELETE FROM explore_saves WHERE user_id = ? AND project_id = ?', [viewerId, Number(id)]);
  return { saved: false };
}

// --- Admin: Shared Projects page (migration 048) ---

/**
 * Every project currently shared in Explore, with its owner (admins only) and
 * how many users saved it, plus the numbers for the admin dashboard.
 */
export async function adminSharedProjects() {
  const rows = await query(
    `SELECT p.id, p.project_name, p.storeys, p.budget_ceiling, p.share_floor_plan, p.shared_at,
            ${COMPLETE} AS is_complete, er.floor_area,
            u.first_name, u.last_name, u.user_id AS owner_user_id,
            (SELECT COUNT(*) FROM explore_saves s WHERE s.project_id = p.id) AS saves
     FROM projects p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN estimation_results er ON er.project_id = p.id AND ${LATEST_CURRENT}
     WHERE p.share_in_explore = 1
     ORDER BY p.shared_at DESC, p.id DESC`,
  );
  const projects = rows.map((r) => ({
    id: r.id,
    projectName: r.project_name,
    ownerName: `${r.first_name} ${r.last_name}`.trim(),
    ownerUserId: r.owner_user_id,
    floorArea: r.floor_area == null ? null : Number(r.floor_area),
    storeys: r.storeys,
    budgetCeiling: Number(r.budget_ceiling),
    hasFloorPlan: Boolean(r.share_floor_plan),
    // Shared but not Complete: hidden from Explore until it is.
    listed: Boolean(r.is_complete) && r.floor_area > 0,
    sharedAt: r.shared_at,
    saves: Number(r.saves),
  }));
  const [{ totalSaves }] = await query(
    'SELECT COUNT(*) AS totalSaves FROM explore_saves s JOIN projects p ON p.id = s.project_id WHERE p.share_in_explore = 1',
  );
  const mostSaved = projects.filter((p) => p.saves > 0).sort((a, b) => b.saves - a.saves || a.id - b.id)[0] ?? null;
  return {
    summary: {
      sharedCount: projects.length,
      totalSaves: Number(totalSaves),
      mostSaved: mostSaved && { id: mostSaved.id, projectName: mostSaved.projectName, saves: mostSaved.saves },
    },
    projects,
  };
}

/**
 * Take a project out of Explore with a reason the owner will see. Turns off
 * sharing and the floor plan; saves stay, so it returns if shared again.
 */
export async function adminRemoveSharedProject(id, reason) {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length < 3 || text.length > 255) throw new HttpError(400, 'Give a reason of 3 to 255 characters.');
  const [row] = await query(
    `SELECT p.id, p.user_id, p.project_name, p.share_in_explore, u.first_name, u.last_name
     FROM projects p JOIN users u ON u.id = p.user_id WHERE p.id = ?`,
    [id],
  );
  if (!row) throw new HttpError(404, 'Project not found.');
  if (!row.share_in_explore) throw new HttpError(400, 'This project is no longer shared.');
  await query(
    `UPDATE projects SET share_in_explore = 0, share_floor_plan = 0, shared_at = NULL,
       explore_removed_reason = ?, explore_removed_at = NOW() WHERE id = ?`,
    [text, row.id],
  );
  return { id: row.id, ownerId: row.user_id, projectName: row.project_name, ownerName: `${row.first_name} ${row.last_name}`.trim(), reason: text };
}
