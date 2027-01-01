import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EmailDetail, EmailListItem, EmailListResponse, GraphResponse, ProcessingStatus } from '@mri/shared';
import {
  addEmailFile,
  addEmailText,
  fetchEmailDetail,
  fetchEmails,
  fetchGraph,
  reanalyzeEmail,
} from './client.ts';

export const emailKeys = {
  all: ['emails'] as const,
  list: () => [...emailKeys.all, 'list'] as const,
  detail: (id: string) => [...emailKeys.all, 'detail', id] as const,
};

export const graphKeys = {
  all: ['graph'] as const,
};

export function useEmailList() {
  return useQuery<EmailListResponse>({
    queryKey: emailKeys.list(),
    queryFn: fetchEmails,
    refetchInterval: (query) => {
      const pending = query.state.data?.progress.pending ?? 0;
      return pending > 0 ? 2000 : false;
    },
  });
}

export function useGraph() {
  const emailListQuery = useEmailList();
  return useQuery<GraphResponse>({
    queryKey: graphKeys.all,
    queryFn: fetchGraph,
    refetchInterval: emailListQuery.data?.progress.pending ? 2000 : false,
  });
}

export function useEmailDetail(id: string | undefined) {
  const queryClient = useQueryClient();
  const listQuery = useEmailList();
  const listStatus: ProcessingStatus | undefined = id
    ? listQuery.data?.emails.find((email) => email.id === id)?.status
    : undefined;

  const prevStatusRef = useRef<{ id: string | undefined; status: ProcessingStatus | undefined }>({
    id,
    status: listStatus,
  });

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = { id, status: listStatus };
    if (
      id &&
      prev.id === id &&
      prev.status !== undefined &&
      listStatus !== undefined &&
      prev.status !== listStatus
    ) {
      void queryClient.invalidateQueries({ queryKey: emailKeys.detail(id) });
    }
  }, [id, listStatus, queryClient]);

  return useQuery<EmailDetail>({
    queryKey: emailKeys.detail(id ?? ''),
    queryFn: () => fetchEmailDetail(id!),
    enabled: Boolean(id),
  });
}

function useInsertIntoList(queryClient: ReturnType<typeof useQueryClient>) {
  return (created: EmailListItem) => {
    queryClient.setQueryData<EmailListResponse>(emailKeys.list(), (prev) => {
      if (!prev) return prev;
      const exists = prev.emails.some((e) => e.id === created.id);
      if (exists) return prev;
      return {
        ...prev,
        emails: [created, ...prev.emails],
        progress: {
          total: prev.progress.total + 1,
          pending: prev.progress.pending + 1,
        },
      };
    });
    void queryClient.invalidateQueries({ queryKey: emailKeys.list() });
  };
}

export function useAddEmailText() {
  const queryClient = useQueryClient();
  const insertIntoList = useInsertIntoList(queryClient);
  return useMutation({
    mutationFn: (text: string) => addEmailText(text),
    onSuccess: insertIntoList,
  });
}

export function useAddEmailFile() {
  const queryClient = useQueryClient();
  const insertIntoList = useInsertIntoList(queryClient);
  return useMutation({
    mutationFn: (file: File) => addEmailFile(file),
    onSuccess: insertIntoList,
  });
}

export function useReanalyzeEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reanalyzeEmail(id),
    onSuccess: (updated) => {
      queryClient.setQueryData<EmailListResponse>(emailKeys.list(), (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          emails: prev.emails.map((item) => (item.id === updated.id ? updated : item)),
          progress: {
            ...prev.progress,
            pending: Math.max(prev.progress.pending, 1),
          },
        };
      });
      void queryClient.invalidateQueries({ queryKey: emailKeys.list() });
      void queryClient.invalidateQueries({ queryKey: emailKeys.detail(updated.id) });
    },
  });
}
