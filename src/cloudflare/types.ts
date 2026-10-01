export interface CloudflareMessage {
  code?: number;
  message: string;
}

export interface CloudflareResultInfo {
  page: number;
  per_page: number;
  count: number;
  total_count: number;
  total_pages?: number;
}

export interface CloudflareEnvelope<T> {
  success: boolean;
  errors: CloudflareMessage[];
  messages: CloudflareMessage[];
  result: T;
  result_info?: CloudflareResultInfo;
}

export interface RawPagesProject {
  name: string;
  production_branch?: string;
  subdomain?: string;
}

export interface RawPagesStage {
  name: string;
  status: string;
  started_on: string | null;
  ended_on: string | null;
}

export interface RawPagesDeployment {
  id: string;
  short_id?: string;
  project_name?: string;
  environment?: string;
  url?: string;
  created_on: string;
  modified_on?: string;
  is_skipped?: boolean;
  latest_stage?: RawPagesStage | null;
  stages?: RawPagesStage[];
  deployment_trigger?: {
    type?: string;
    metadata?: {
      branch?: string;
      commit_hash?: string;
      commit_message?: string;
      commit_dirty?: boolean;
    };
  };
}

export interface RawWorkerScript {
  id: string;
  created_on?: string;
  modified_on?: string;
}

export interface RawWorkerDeployment {
  id: string;
  created_on: string;
  source?: string;
  strategy?: string;
  author_email?: string;
  annotations?: Record<string, string>;
  versions: { version_id: string; percentage: number }[];
}

export interface RawWorkerDeploymentList {
  deployments: RawWorkerDeployment[];
}
