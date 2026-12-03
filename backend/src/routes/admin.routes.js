import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadQuotation } from '../middleware/upload.js';
import {
  listUsers, createUser, updateUser, setUserActive, deleteUser,
  sendUserResetCode, setTemporaryPassword,
  listMaterials, createMaterial, updateMaterial, deleteMaterial,
  createStore, updateStore, deleteStore, setStoreActive,
  getStoreCatalog, upsertStoreMaterialPrice, removeStoreMaterialPrice, downloadQuotation,
  getGlobalConstants, updateGlobalConstants,
  getGlobalDesignOverrides, updateGlobalDesignOverrides,
  listAdminActivity,
  listSharedProjects, removeSharedProject,
} from '../controllers/admin.controller.js';
import { listStores } from '../controllers/stores.controller.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/users', listUsers);
router.post('/users', createUser);
router.put('/users/:id', updateUser);
router.patch('/users/:id/status', setUserActive);
router.post('/users/:id/send-reset-code', sendUserResetCode);
router.post('/users/:id/temporary-password', setTemporaryPassword);
router.delete('/users/:id', deleteUser);

// Read-only, no create/update/delete route for this. Entries only get
// written as a side effect of the admin actions above.
router.get('/activity-log', listAdminActivity);

router.get('/shared-projects', listSharedProjects);
router.post('/shared-projects/:id/remove', removeSharedProject);

router.get('/materials', listMaterials);
router.post('/materials', createMaterial);
router.put('/materials/:id', updateMaterial);
router.delete('/materials/:id', deleteMaterial);

router.get('/stores', listStores);
router.post('/stores', createStore);
router.put('/stores/:id', updateStore);
router.patch('/stores/:id/status', setStoreActive);
router.delete('/stores/:id', deleteStore);
router.get('/stores/:id/catalog', getStoreCatalog);
router.put('/stores/:storeId/materials/:materialBrandId', uploadQuotation, upsertStoreMaterialPrice);
router.delete('/stores/:storeId/materials/:materialBrandId', removeStoreMaterialPrice);
router.get('/quotations/:storedName', downloadQuotation);

router.get('/estimation-constants', getGlobalConstants);
router.put('/estimation-constants', updateGlobalConstants);

router.get('/design-overrides', getGlobalDesignOverrides);
router.put('/design-overrides', updateGlobalDesignOverrides);

export default router;
