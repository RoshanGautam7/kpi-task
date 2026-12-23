import { useCallback } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { listMembers } from '@/api/auth';
import { getProject } from '@/api/work';
import { useToast } from '@/components/ui/Toast';
import { toFormMessage } from '@/lib/formErrors';

export const useMembers = () =>
  useQuery({ queryKey: ['team', 'members'], queryFn: listMembers, select: (data) => data.items });

export const useProject = (id) =>
  useQuery({
    queryKey: ['projects', 'detail', id],
    queryFn: () => getProject(id),
    enabled: Boolean(id),
  });

/** Counts, progress and lists all derive from tasks, so they are refreshed together. */
export function useRefreshWork() {
  const queryClient = useQueryClient();
  return useCallback(
    // `goneId` is something just deleted, which must not be asked for again.
    (goneId) =>
      Promise.all(
        ['tasks', 'projects', 'dashboard', 'kpi', 'meetings'].map((key) =>
          queryClient.invalidateQueries({
            queryKey: [key],
            predicate: (query) => !goneId || query.queryKey[2] !== goneId,
          }),
        ),
      ),
    [queryClient],
  );
}

/** A change that refreshes the work views and reports a failure. */
export function useWorkMutation(
  mutationFn,
  { onSuccess, deletes, failed = 'Could not save' } = {},
) {
  const toast = useToast();
  const refresh = useRefreshWork();
  return useMutation({
    mutationFn,
    onSuccess,
    onError: (error) =>
      toast({
        title: failed,
        description: error.errors?.[0]?.message ?? toFormMessage(error),
        tone: 'danger',
      }),
    onSettled: (data, error) => refresh(error ? undefined : deletes),
  });
}

/** A paged list that grows with "Load more". */
export function usePaged(key, fetcher, params) {
  const result = useInfiniteQuery({
    queryKey: [...key, params],
    queryFn: ({ pageParam }) => fetcher({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
  return {
    ...result,
    items: result.data?.pages.flatMap((page) => page.items) ?? [],
    total: result.data?.pages[0].total ?? 0,
  };
}

/** The open task lives in the address bar, so a task can be linked to and Back closes it. */
export function useTaskPanel() {
  const [params, setParams] = useSearchParams();
  const set = (id) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('task', id);
      else next.delete('task');
      return next;
    });
  return { taskId: params.get('task'), openTask: set, closeTask: () => set(null) };
}
