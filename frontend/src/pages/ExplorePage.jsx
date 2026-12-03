import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import InputAdornment from '@mui/material/InputAdornment';
import CircularProgress from '@mui/material/CircularProgress';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import { DEFAULT_PRIORITY, PRIORITY_LABELS, PRIORITY_ORDERS } from '../features/explore/data/priority';
import ExploreProjectCard from '../features/explore/components/ExploreProjectCard';
import ExploreDetailDialog from '../features/explore/components/ExploreDetailDialog';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import { useProjects } from '../context/ProjectsContext';
import { keepDecimal } from '../utils/validators';
import { formatMeasurement, formatPeso } from '../utils/formatNumbers';
import { colors } from '../theme/palette';

const EMPTY_SEARCH = { area: '', storeys: '', budget: '' };

// The three lists: everyone's shared projects, the user's own shared ones,
// and other users' projects the user saved.
const VIEWS = {
  all: { label: 'All shared', count: 'shared project', emptyTitle: 'No shared projects yet', emptyText: 'Open one of your Complete projects and turn on "Share in Explore" on its Results or Material Estimation page.' },
  mine: { label: 'My shared', count: 'project you shared', emptyTitle: 'You have not shared a project yet', emptyText: 'Open one of your Complete projects and turn on "Share in Explore" on its Results or Material Estimation page.' },
  saved: { label: 'Saved', count: 'saved project', emptyTitle: 'No saved projects', emptyText: 'Tap Save on a shared project to keep it here. A saved project shows only while its owner keeps sharing it.' },
};

function buildQuery({ search, order, view, similarTo }, page) {
  const params = new URLSearchParams({ view, order: order.join(','), page: String(page) });
  if (similarTo) params.set('similarTo', similarTo);
  else Object.entries(search).forEach(([key, value]) => { if (value !== '' && value !== '.') params.set(key, value); });
  return params.toString();
}

// What a search was for, e.g. "50 m² · 1 storey · ₱1,000,000.00".
function searchSummary({ area, storeys, budget }) {
  return [
    area && formatMeasurement(Number(area), ' m²'),
    storeys && `${storeys} storey${storeys === '1' ? '' : 's'}`,
    budget && formatPeso(Number(budget)),
  ].filter(Boolean).join(' · ');
}

/**
 * Explore Projects: browse houses other users chose to share, to see what a
 * house of a given floor area and number of storeys costs. Layout, top to
 * bottom: tabs (All shared, My shared, Saved), one search row (floor area,
 * storeys, budget), then the results line with the priority ("Ranked by"),
 * shown only after a search since it only changes the match order (Nov 3 2026
 * defense recommendation). ?similarTo=<project id> (Find similar projects on
 * the Results page) searches with that project's own specs. Owners and
 * locations are never shown.
 */
function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const { updateProjectById } = useProjects();
  const [search, setSearch] = useState(EMPTY_SEARCH);
  // What the feed was last loaded with; the form can change before Search.
  const [applied, setApplied] = useState(() => ({
    search: EMPTY_SEARCH, order: DEFAULT_PRIORITY, view: 'all', similarTo: searchParams.get('similarTo') || '',
  }));
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, searching: false, similarTo: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [savingId, setSavingId] = useState(null);

  const load = useCallback((page) => {
    setLoading(true);
    return apiRequest(`/explore?${buildQuery(applied, page)}`)
      .then((data) => {
        setItems((prev) => (page === 1 ? data.items : [...prev, ...data.items]));
        setMeta({ total: data.total, page: data.page, searching: data.searching, similarTo: data.similarTo });
        // Show the project's own numbers in the form, so the user can adjust them.
        if (page === 1 && data.similarTo) {
          setSearch({
            area: String(Math.round(data.similarTo.floorArea * 100) / 100),
            storeys: String(data.similarTo.storeys),
            budget: String(data.similarTo.budgetCeiling),
          });
        }
        setError('');
      })
      .catch((err) => setError(err.message || 'Could not load shared projects.'))
      .finally(() => setLoading(false));
  }, [applied]);

  useEffect(() => {
    // First page each time a search is applied; the request sets the state.
    Promise.resolve().then(() => load(1));
  }, [load]);

  // A typed search replaces "similar to my project", so drop it from the URL too.
  const dropSimilar = () => { if (searchParams.has('similarTo')) setSearchParams({}, { replace: true }); };

  const setField = (name) => (event) => {
    const value = name === 'storeys' ? event.target.value : keepDecimal(event.target.value);
    setSearch((prev) => ({ ...prev, [name]: value }));
  };
  const clearSearch = () => {
    dropSimilar();
    setSearch(EMPTY_SEARCH);
    setApplied((prev) => ({ ...prev, search: EMPTY_SEARCH, order: DEFAULT_PRIORITY, similarTo: '' }));
  };
  const runSearch = (event) => {
    event.preventDefault(); // a form, so Enter also searches
    dropSimilar();
    setApplied((prev) => ({ ...prev, search, similarTo: '' }));
  };
  // The priority re-ranks the current results right away.
  const changeOrder = (event) => setApplied((prev) => ({ ...prev, order: event.target.value.split(',') }));

  const toggleSave = async (project) => {
    setSavingId(project.id);
    try {
      const { saved } = await apiRequest(`/explore/${project.id}/save`, { method: project.isSaved ? 'DELETE' : 'POST' });
      if (applied.view === 'saved' && !saved) {
        // Unsaved from the Saved tab: it leaves the list.
        setItems((prev) => prev.filter((p) => p.id !== project.id));
        setMeta((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
      } else {
        setItems((prev) => prev.map((p) => (p.id === project.id ? { ...p, isSaved: saved } : p)));
      }
    } catch (err) {
      showToast(err.message || 'Could not save this project. Please try again.');
    } finally {
      setSavingId(null);
    }
  };

  // Stop sharing one of the user's own projects. It can be shared again from
  // its Results or Material Estimation page.
  const unshare = async (id) => {
    setSavingId(id);
    try {
      const { project } = await apiRequest(`/projects/${id}/sharing`, { method: 'PATCH', body: { shareInExplore: false } });
      // Keep the project's switches on its own pages in step.
      updateProjectById(id, { shareInExplore: project.shareInExplore, shareFloorPlan: project.shareFloorPlan });
      setItems((prev) => prev.filter((p) => p.id !== id));
      setMeta((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
      setOpenId(null);
      showToast('Stopped sharing. You can share it again from its Results page.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not stop sharing. Please try again.');
    } finally {
      setSavingId(null);
    }
  };

  const viewInfo = VIEWS[applied.view];
  const countText = `${meta.total} ${viewInfo.count}${meta.total === 1 ? '' : 's'}`;
  const similarName = applied.similarTo && meta.similarTo ? meta.similarTo.projectName : null;
  const appliedSummary = searchSummary(applied.search);

  return (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Box>
        <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.15rem', sm: '1.4rem' }, color: 'text.primary' }}>Explore projects</Typography>
        <Typography sx={{ color: 'text.secondary', fontSize: { xs: '0.8rem', sm: '0.9rem' } }}>
          See what houses like yours cost, at today&apos;s prices. Owners and locations stay hidden.
        </Typography>
      </Box>

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tabs value={applied.view} onChange={(event, view) => setApplied((prev) => ({ ...prev, view }))} variant="scrollable" scrollButtons={false}>
          {Object.entries(VIEWS).map(([key, v]) => <Tab key={key} value={key} label={v.label} sx={{ textTransform: 'none', fontWeight: 700 }} />)}
        </Tabs>
      </Box>

      <Paper
        component="form" onSubmit={runSearch} elevation={0}
        sx={{ borderRadius: 3, bgcolor: 'common.white', boxShadow: '0 2px 10px rgba(20, 30, 60, 0.06)', p: { xs: 1.5, md: 2 } }}
      >
        {/* Phones: stacked with a full-width Search. Wider: one row. */}
        <Box sx={{ display: 'grid', gap: 1.25, alignItems: 'center', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr)) auto' } }}>
          <TextField
            size="small" label="Floor area" value={search.area} onChange={setField('area')} fullWidth
            slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { endAdornment: <InputAdornment position="end">m²</InputAdornment> } }}
          />
          <TextField size="small" select label="Storeys" value={search.storeys} onChange={setField('storeys')} fullWidth>
            <MenuItem value="">Any</MenuItem>
            <MenuItem value="1">1 storey</MenuItem>
            <MenuItem value="2">2 storeys</MenuItem>
          </TextField>
          <TextField
            size="small" label="Budget ceiling" value={search.budget} onChange={setField('budget')} fullWidth
            slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { startAdornment: <InputAdornment position="start">₱</InputAdornment> } }}
          />
          <Button
            type="submit" variant="contained" disableElevation
            sx={{ bgcolor: colors.accentBlue, '&:hover': { bgcolor: colors.accentBlueDark }, minHeight: 40, px: 3 }}
          >
            Search
          </Button>
        </Box>
      </Paper>

      {/* Results line: what was searched, the count, and the priority. */}
      <Stack spacing={1}>
        {(similarName || appliedSummary) && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', flexWrap: 'wrap', rowGap: 0.25 }}>
            <Typography sx={{ fontSize: '0.88rem', fontWeight: 600, color: 'text.primary', overflowWrap: 'anywhere' }}>
              {similarName ? <>Projects like your &quot;{similarName}&quot;</> : <>Results for {appliedSummary}</>}
            </Typography>
            <Button size="small" onClick={clearSearch} sx={{ minWidth: 0, p: 0, fontWeight: 700, color: colors.accentBlue }}>✕ Clear</Button>
          </Stack>
        )}
        {!(meta.total === 0 && !loading) && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 1.5 }} sx={{ alignItems: { sm: 'center' } }}>
            <Typography sx={{ fontSize: '0.85rem', color: 'text.secondary' }}>
              {countText}{meta.searching ? ', best match first' : ', newest first'}
            </Typography>
            {meta.searching && (
              <TextField
                size="small" select label="Ranked by" value={applied.order.join(',')} onChange={changeOrder}
                sx={{ minWidth: { sm: 290 } }}
              >
                {PRIORITY_ORDERS.map((o) => (
                  <MenuItem key={o.join(',')} value={o.join(',')}>{o.map((key) => PRIORITY_LABELS[key]).join(' › ')}</MenuItem>
                ))}
              </TextField>
            )}
          </Stack>
        )}
      </Stack>

      {error && <Typography sx={{ color: colors.iconRedFg, fontSize: '0.9rem' }}>{error}</Typography>}
      {!error && !loading && items.length === 0 && (
        <Paper elevation={0} sx={{ borderRadius: 3, bgcolor: 'common.white', p: 4, textAlign: 'center' }}>
          <Typography sx={{ fontWeight: 700 }}>{meta.searching ? 'No matches' : viewInfo.emptyTitle}</Typography>
          <Typography sx={{ fontSize: '0.85rem', color: 'text.secondary', mt: 0.5 }}>
            {meta.searching ? 'Nothing in this list matches the search yet.' : viewInfo.emptyText}
          </Typography>
        </Paper>
      )}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {items.map((project) => (
          <ExploreProjectCard
            key={project.id}
            project={project}
            onOpen={() => setOpenId(project.id)}
            onToggleSave={() => toggleSave(project)}
            onUnshare={() => unshare(project.id)}
            saving={savingId === project.id}
          />
        ))}
      </Box>

      {loading && <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}><CircularProgress size={26} /></Box>}
      {!loading && items.length < meta.total && (
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Button variant="outlined" onClick={() => load(meta.page + 1)}>Load more</Button>
        </Box>
      )}

      <ExploreDetailDialog projectId={openId} onClose={() => setOpenId(null)} onUnshare={unshare} busy={savingId === openId} />
    </Stack>
  );
}

export default ExplorePage;
