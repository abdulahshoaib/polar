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
