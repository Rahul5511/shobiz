/** UI pages are zero-based at the API boundary. */
export interface ListQuery {
  page: number;
  size: number;
  search?: string;
  keyword?: string;
  status?: string;
}
export interface ListPage<T> {
  items: T[];
  totalElements: number;
  totalPages: number;
}
export interface ListPagination extends ListQuery {
  totalElements: number;
  totalPages: number;
}
