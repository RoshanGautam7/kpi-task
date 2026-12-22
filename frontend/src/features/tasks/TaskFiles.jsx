import { Download, Trash2 } from 'lucide-react';
import * as api from '@/api/work';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { FilePicker } from '@/features/work/FilePicker';
import { fileProblem, formatSize, saveBlob } from '@/features/work/files';
import { toFormMessage } from '@/lib/formErrors';

/** `save` runs a change that returns the updated task. */
export function TaskFiles({ task, save, busy, frozen }) {
  const toast = useToast();
  const fail = (title, description) => toast({ title, description, tone: 'danger' });

  const upload = (files) => {
    const good = files.filter((file) => {
      const problem = fileProblem(file);
      if (problem) fail(`${file.name} was not uploaded`, problem);
      return !problem;
    });
    if (!good.length) return;
    // One at a time; each reply replaces the task on screen.
    save(async (id) => {
      let updated;
      for (const file of good) updated = await api.uploadFile(id, file);
      return updated;
    });
  };

  const download = async (file) => {
    try {
      saveBlob(await api.downloadFile(task.id, file.id), file.name);
    } catch (error) {
      fail('Could not download the file', toFormMessage(error));
    }
  };

  return (
    <>
      <ul className="grid grid-cols-1 gap-1">
        {task.attachments.map((file) => (
          <li key={file.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{file.name}</p>
              <p className="text-muted text-xs">
                {formatSize(file.size)} · {file.uploadedBy.fullName}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Download ${file.name}`}
              onClick={() => download(file)}
            >
              <Download className="size-4" aria-hidden="true" />
            </Button>
            {!frozen && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete file ${file.name}`}
                onClick={() => save((id) => api.removeFile(id, file.id))}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!frozen && (
        <>
          <FilePicker onPick={upload} disabled={busy} label={busy ? 'Saving…' : 'Add files'} />
          <p className="text-muted text-xs">Documents, images and zip files up to 10 MB each.</p>
        </>
      )}
    </>
  );
}
