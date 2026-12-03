/** DB user row -> the shape returned to the frontend (never includes password_hash). */
export function toPublicUser(row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    userName: `${row.first_name} ${row.last_name}`.trim(),
    userId: row.user_id,
    email: row.email,
    avatarUrl: row.avatar_url,
    accessRole: row.access_role,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    // True after signing in with an admin's temporary password, until a new one is set.
    mustChangePassword: Boolean(row.must_change_password),
  };
}

export function toPublicProject(row) {
  return {
    id: row.id,
    projectName: row.project_name,
    location: row.location,
    budgetCeiling: Number(row.budget_ceiling),
    storeys: row.storeys,
    includeRoofing: Boolean(row.include_roofing),
    hasSecondFloorFile: Boolean(row.second_floor_dxf_path),
    status: row.status,
    selectedStoreId: row.selected_store_id,
    // Explore Projects sharing (migration 046), off by default.
    shareInExplore: Boolean(row.share_in_explore),
    shareFloorPlan: Boolean(row.share_floor_plan),
    // Set when an admin took it out of Explore (migration 048); cleared on re-share.
    exploreRemovedReason: row.explore_removed_reason ?? null,
    createdAt: row.created_at,
    // Only the project list query selects this column.
    ...(row.has_brand_selection !== undefined && { hasBrandSelection: Boolean(row.has_brand_selection) }),
  };
}
