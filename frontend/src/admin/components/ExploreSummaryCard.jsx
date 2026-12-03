import { Link as RouterLink } from 'react-router-dom';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import { ADMIN_ROUTES } from '../../routes/paths';
import { colors } from '../../theme/palette';

function Figure({ label, value, detail }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: 'text.secondary' }}>{label}</Typography>
      <Typography sx={{ fontSize: '1.35rem', fontWeight: 800, color: 'text.primary', lineHeight: 1.3, overflowWrap: 'anywhere' }}>{value}</Typography>
      {detail && <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>{detail}</Typography>}
    </Box>
  );
}

/**
 * Explore numbers for the admin: how many projects are shared, how many saves
 * they have, and the most saved one. Used on the Dashboard and on the Shared
 * Projects page (GET /api/admin/shared-projects -> summary).
 *
 * @param {object} props
 * @param {{ sharedCount: number, totalSaves: number, mostSaved: { projectName: string, saves: number } | null } | null} props.summary Null while loading.
 * @param {boolean} [props.showLink] Adds "View all" to the Shared Projects page.
 */
function ExploreSummaryCard({ summary, showLink = false }) {
  const most = summary?.mostSaved;
  return (
    <Paper elevation={0} sx={{ borderRadius: 3, bgcolor: 'common.white', boxShadow: '0 2px 10px rgba(20, 30, 60, 0.06)', p: { xs: 2, md: 2.5 } }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 1.25 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '0.95rem', color: 'text.primary' }}>Explore</Typography>
        {showLink && (
          <Link component={RouterLink} to={ADMIN_ROUTES.SHARED_PROJECTS} underline="hover" sx={{ fontSize: '0.85rem', fontWeight: 600, color: colors.accentBlue }}>
            View all
          </Link>
        )}
      </Stack>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', sm: '1fr 1fr 2fr' } }}>
        <Figure label="Shared projects" value={summary ? summary.sharedCount : '–'} />
        <Figure label="Total saves" value={summary ? summary.totalSaves : '–'} />
        <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' }, minWidth: 0 }}>
          <Figure
            label="Most saved"
            value={most ? most.projectName : (summary ? 'None yet' : '–')}
            detail={most ? `${most.saves} save${most.saves === 1 ? '' : 's'}` : null}
          />
        </Box>
      </Box>
    </Paper>
  );
}

export default ExploreSummaryCard;
