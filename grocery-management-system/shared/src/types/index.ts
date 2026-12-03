export type ApiResponse<T> = {
  data: T;
};

export type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type PaginatedResponse<T> = {
  data: T[];
  meta: PaginationMeta;
};

export type ApiErrorDetail = {
  path: (string | number)[];
  message: string;
};

export type ApiError = {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
};

export type HealthStatus = {
  status: "ok";
  timestamp: string;
};

export type ReadinessStatus = {
  status: "ready" | "unavailable";
  database: "up" | "down";
  timestamp: string;
};

export type Category = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
};

export type CategoryInput = {
  name: string;
  description?: string | null;
  isActive?: boolean;
};
