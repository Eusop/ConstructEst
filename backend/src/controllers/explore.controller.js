import { asyncHandler } from '../utils/asyncHandler.js';
import { exploreProjects, exploreProjectDetail, exploreFloorPlan, saveExploreProject, unsaveExploreProject } from '../services/similarProjects.service.js';

// Explore Projects: browse shared projects to see what a house of a given size
// costs. ?view=all|mine|saved&area=&storeys=&budget=&order=&page=, or
// ?similarTo=<own project id> to search with that project's specs.
export const listExploreProjects = asyncHandler(async (req, res) => {
  res.json(await exploreProjects(req.user.id, req.query));
});

export const getExploreProject = asyncHandler(async (req, res) => {
  res.json(await exploreProjectDetail(req.params.id, req.user.id));
});

export const getExploreFloorPlan = asyncHandler(async (req, res) => {
  res.json(await exploreFloorPlan(req.params.id, req.user.id));
});

export const saveProject = asyncHandler(async (req, res) => {
  res.json(await saveExploreProject(req.params.id, req.user.id));
});

export const unsaveProject = asyncHandler(async (req, res) => {
  res.json(await unsaveExploreProject(req.params.id, req.user.id));
});
