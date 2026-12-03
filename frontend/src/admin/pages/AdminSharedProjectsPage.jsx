import { useCallback, useEffect, useState } from 'react';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import EmptyState from '../components/EmptyState';
import ExploreSummaryCard from '../components/ExploreSummaryCard';
import RemoveSharedProjectDialog from '../components/RemoveSharedProjectDialog';
import ExploreDetailDialog from '../../features/explore/components/ExploreDetailDialog';
import { listSharedProjects, removeSharedProject } from '../services/adminService';
import { useAdminActivity } from '../context/AdminActivityContext';
import { useAdminToast } from '../context/AdminToastContext';
import { formatMeasurement, formatPeso } from '../../utils/formatNumbers';
import { colors } from '../../theme/palette';

const HEAD_SX = { fontWeight: 700, color: 'text.secondary', fontSize: '0.75rem', textTransform: 'uppercase' };

const sharedDate = (value) => (value ? new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '–');
const sizeText = (p) => `${p.storeys}-storey · ${p.floorArea != null ? formatMeasurement(p.floorArea, ' m²') : 'no estimate'}`;
const savesText = (n) => `${n} save${n === 1 ? '' : 's'}`;

// Shared but not Complete: the owner shared it, but Explore hides it for now.
function HiddenNote({ project }) {
  if (project.listed) return null;
  return <Typography sx={{ fontSize: '0.72rem', color: colors.iconOrangeFg, fontWeight: 600 }}>Hidden in Explore until Complete</Typography>;
}

/**
 * Shared Projects (admin): every project users shared in Explore, with its
 * owner (shown to admins only), size, budget, date shared, floor plan and
 * saves. View opens the same details users see; Remove from Explore unshares
 * it with a reason the owner sees (see removeSharedProject in
 * admin.controller.js). Removals are logged under Activity Log > Shared Projects.
 */
function AdminSharedProjectsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [viewId, setViewId] = useState(null);
  const [pendingRemove, setPendingRemove] = useState(null);
  const [busy, setBusy] = useState(false);
  const { showToast } = useAdminToast();
  const { logActivity } = useAdminActivity();

  const load = useCallback(() => listSharedProjects()
    .then((result) => { setData(result); setError(''); })
    .catch((err) => setError(err.message || 'Could not load shared projects.')), []);

  useEffect(() => {
    // Deferred a tick so it isn't a synchronous setState in the effect body.
    Promise.resolve().then(load);
  }, [load]);

  const handleRemove = async (reason) => {
    const project = pendingRemove;
    setBusy(true);
    try {
      await removeSharedProject(project.id, reason);
      logActivity({ message: `Removed "${project.projectName}" from Explore: ${reason}`, icon: BlockRoundedIcon, iconBg: colors.iconRedBg, iconFg: colors.iconRedFg });
      showToast(`"${project.projectName}" was removed from Explore.`, 'success');
      setPendingRemove(null);
      await load();
    } catch (err) {
      showToast(err.message || 'Could not remove this project. Try again.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const projects = data?.projects ?? [];
  const actions = (project) => (
    <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
      <Button size="small" onClick={() => setViewId(project.id)} disabled={!project.listed}>View</Button>
      <Button size="small" onClick={() => setPendingRemove(project)} sx={{ color: colors.iconRedFg }}>Remove</Button>
    </Stack>
  );

  return (
    <Stack spacing={2.5} sx={{ width: '100%', flex: 1, minHeight: 0 }}>
      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.15rem', sm: '1.4rem' }, color: 'text.primary' }}>Shared Projects</Typography>
        <Typography sx={{ color: 'text.secondary', fontSize: { xs: '0.8rem', sm: '0.9rem' } }}>
          Projects users shared in Explore. Users never see the owner or location; admins see the owner here to follow up.
          Remove a project that should not be public, with a reason the owner will see.
        </Typography>
      </Box>

      <ExploreSummaryCard summary={data?.summary ?? null} />

      {error && <Typography sx={{ color: colors.iconRedFg, fontSize: '0.9rem' }}>{error}</Typography>}
      {!data && !error && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={28} /></Box>
      )}
      {data && projects.length === 0 && (
        <EmptyState
          icon={SearchRoundedIcon} iconBg={colors.iconPurpleBg} iconFg={colors.iconPurpleFg}
          title="No shared projects."
          description="Projects users share in Explore will show up here."
          minHeight={240}
        />
      )}

      {projects.length > 0 && (
        <Paper elevation={0} sx={{ borderRadius: 3, bgcolor: 'common.white', boxShadow: '0 2px 10px rgba(20, 30, 60, 0.06)', p: { xs: 1.5, md: 1 }, minHeight: 0 }}>
          {/* Phones and tablets: one card per project. */}
          <Stack spacing={1} sx={{ display: { xs: 'flex', md: 'none' } }}>
            {projects.map((project) => (
              <Box key={project.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                <Typography sx={{ fontWeight: 700, fontSize: '0.92rem', overflowWrap: 'anywhere' }}>{project.projectName}</Typography>
                <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>
                  {project.ownerName} ({project.ownerUserId}) · {sizeText(project)}
                </Typography>
                <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>
                  Budget {formatPeso(project.budgetCeiling)} · Shared {sharedDate(project.sharedAt)} · Floor plan {project.hasFloorPlan ? 'yes' : 'no'} · {savesText(project.saves)}
                </Typography>
                <HiddenNote project={project} />
                <Box sx={{ mt: 0.5 }}>{actions(project)}</Box>
              </Box>
            ))}
          </Stack>

          <Box sx={{ display: { xs: 'none', md: 'block' }, overflow: 'auto' }}>
            <Table sx={{ minWidth: 820 }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={HEAD_SX}>Project</TableCell>
                  <TableCell sx={HEAD_SX}>Owner</TableCell>
                  <TableCell sx={HEAD_SX}>Budget</TableCell>
                  <TableCell sx={HEAD_SX}>Shared</TableCell>
                  <TableCell sx={HEAD_SX}>Floor plan</TableCell>
                  <TableCell sx={HEAD_SX}>Saves</TableCell>
                  <TableCell align="right" sx={HEAD_SX}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {projects.map((project) => (
                  <TableRow key={project.id} hover>
                    <TableCell sx={{ maxWidth: 260 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: '0.88rem', overflowWrap: 'anywhere' }}>{project.projectName}</Typography>
                      <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>{sizeText(project)}</Typography>
                      <HiddenNote project={project} />
                    </TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: '0.85rem' }}>{project.ownerName}</Typography>
                      <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>{project.ownerUserId}</Typography>
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.85rem' }}>{formatPeso(project.budgetCeiling)}</TableCell>
                    <TableCell sx={{ fontSize: '0.85rem' }}>{sharedDate(project.sharedAt)}</TableCell>
                    <TableCell sx={{ fontSize: '0.85rem' }}>{project.hasFloorPlan ? 'Yes' : 'No'}</TableCell>
                    <TableCell sx={{ fontSize: '0.85rem' }}>{project.saves}</TableCell>
                    <TableCell align="right">{actions(project)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Paper>
      )}

      <ExploreDetailDialog projectId={viewId} onClose={() => setViewId(null)} onUnshare={() => {}} />
      <RemoveSharedProjectDialog
        // A new key per project so the reason field starts empty each time.
        key={pendingRemove ? `remove-${pendingRemove.id}` : 'remove-closed'}
        project={pendingRemove}
        busy={busy}
        onCancel={() => setPendingRemove(null)}
        onConfirm={handleRemove}
      />
    </Stack>
  );
}

export default AdminSharedProjectsPage;
