import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { listExploreProjects, getExploreProject, getExploreFloorPlan, saveProject, unsaveProject } from '../controllers/explore.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', listExploreProjects);
router.get('/:id', getExploreProject);
router.get('/:id/floor-plan', getExploreFloorPlan);
router.post('/:id/save', saveProject);
router.delete('/:id/save', unsaveProject);

export default router;
