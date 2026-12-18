# Shared UI kit

Small, dependency-free (MUI only) building blocks reused across screens. The same folder lives in
`manzilflow-frontend` and `manzilflow-go-frontend`; keep both copies identical (a future step is to
publish it as one private package).

- `DataTable` sortable, paginated table with loading and empty states
- `LoadingBlock`, `SkeletonList` loading placeholders
- `EmptyState`, `ErrorState` (with retry)
- `StatCard`, `ConfirmDialog`
- `useAsync` load/error/reload with stale-call protection; `useDebounce`
