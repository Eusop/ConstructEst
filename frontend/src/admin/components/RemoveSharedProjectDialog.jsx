import { useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { colors } from '../../theme/palette';

// Common reasons; the admin can pick one and edit it, or type their own.
const QUICK_REASONS = ['Inappropriate project name', 'Test or placeholder project', 'Unrealistic budget or values'];

/**
 * Asks for the reason before an admin removes a project from Explore. The
 * owner sees the reason, so it is required (3 to 255 characters, same as the
 * backend).
 *
 * @param {object} props
 * @param {{ id: number, projectName: string, ownerName: string } | null} props.project Null keeps it closed.
 * @param {boolean} props.busy
 * @param {() => void} props.onCancel
 * @param {(reason: string) => void} props.onConfirm
 */
function RemoveSharedProjectDialog({ project, busy, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  const valid = trimmed.length >= 3 && trimmed.length <= 255;

  return (
    <Dialog open={Boolean(project)} onClose={busy ? undefined : onCancel} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Remove from Explore</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: '0.88rem', mb: 1.5, overflowWrap: 'anywhere' }}>
          &quot;{project?.projectName}&quot; by {project?.ownerName} will stop showing in Explore. The owner sees your reason
          on their Dashboard and on the project, and can share it again after fixing it.
        </Typography>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
          {QUICK_REASONS.map((text) => (
            <Chip key={text} label={text} size="small" onClick={() => setReason(text)} variant={reason === text ? 'filled' : 'outlined'} />
          ))}
        </Stack>
        <TextField
          label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} fullWidth multiline minRows={2}
          slotProps={{ htmlInput: { maxLength: 255 } }}
          helperText={`${trimmed.length}/255. Required, the owner will see this.`}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button
          variant="contained" disableElevation disabled={!valid || busy} onClick={() => onConfirm(trimmed)}
          sx={{ bgcolor: colors.iconRedFg, '&:hover': { bgcolor: colors.iconRedFg } }}
        >
          Remove from Explore
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default RemoveSharedProjectDialog;
