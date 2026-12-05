import { AI_API_PATHS } from '@under30ss/shared';

const withId = (template: string, id: string): string => template.replace(':id', encodeURIComponent(id));

export const aiApiUrl = {
  jobs: AI_API_PATHS.jobs,
  status: AI_API_PATHS.status,
  job: (id: string): string => withId(AI_API_PATHS.jobById, id),
  cancel: (id: string): string => withId(AI_API_PATHS.jobCancel, id),
  retry: (id: string): string => withId(AI_API_PATHS.jobRetry, id),
};
